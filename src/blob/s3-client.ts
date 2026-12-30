/**
 * The four S3 calls the blob store makes (put, get, delete, head), signed
 * with AWS Signature Version 4 and sent with fetch.
 *
 * This replaces @aws-sdk/client-s3, which brought about a hundred packages
 * for these four requests. It covers what the blob store needs and no more:
 * static credentials, whole-body uploads, one bucket. No multipart, no
 * session tokens, no checksum trailers (which several S3-compatible stores
 * reject).
 *
 * Addressing is the SDK's: with a custom endpoint (MinIO, R2, …) the bucket
 * is the first path segment; on AWS it is the host name, unless the bucket
 * name contains a dot, which no wildcard certificate covers.
 */

import { createHash, createHmac } from 'node:crypto';

export interface S3ClientOptions {
  bucket: string;
  region: string;
  /** Custom endpoint (S3-compatible stores). Empty or unset: AWS. */
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Injectable for tests. */
  fetch?: typeof fetch;
  /** Injectable for tests. */
  now?: () => Date;
  /** Attempts per request, the first included. Default 3. */
  maxAttempts?: number;
  /** Per-attempt time limit. Default 60 s. */
  timeoutMs?: number;
}

export interface SignableRequest {
  method: string;
  url: URL;
  /** Headers to send and sign, in any case. `host` is added from the URL. */
  headers: Record<string, string>;
  /** Hex SHA-256 of the body. */
  payloadHash: string;
}

export class S3Error extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'S3Error';
  }
}

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** RFC 3986 encoding as SigV4 wants it: everything but unreserved characters. */
function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** An object key as a URL path: each segment encoded, the slashes kept. */
export function encodeKeyPath(key: string): string {
  return key.split('/').map(encodeRfc3986).join('/');
}

/** `20130524T000000Z` */
function amzDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/**
 * Sign a request. Returns every header to send: the ones given, plus `host`,
 * `x-amz-date`, `x-amz-content-sha256` and `authorization`.
 *
 * The URL's path must already be encoded the way it will be sent (S3 signs
 * the path as is, without encoding it a second time).
 */
export function signRequest(
  req: SignableRequest,
  credentials: { accessKeyId: string; secretAccessKey: string },
  region: string,
  now: Date,
): Record<string, string> {
  const timestamp = amzDate(now);
  const day = timestamp.slice(0, 8);

  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(req.headers)) {
    headers[name.toLowerCase()] = value.trim().replace(/\s+/g, ' ');
  }
  headers.host = req.url.host;
  headers['x-amz-date'] = timestamp;
  headers['x-amz-content-sha256'] = req.payloadHash;

  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
  const signedHeaders = names.join(';');

  const canonicalQuery = [...req.url.searchParams.entries()]
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as const)
    .sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');

  const canonicalRequest = [
    req.method,
    req.url.pathname,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    req.payloadHash,
  ].join('\n');

  const scope = `${day}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', timestamp, scope, sha256Hex(canonicalRequest)].join('\n');

  const signingKey = hmac(hmac(hmac(hmac(`AWS4${credentials.secretAccessKey}`, day), region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  return {
    ...headers,
    authorization:
      `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** S3 answers errors as XML; the code and message are all that is needed. */
function parseErrorBody(body: string): { code: string; message: string } {
  const code = /<Code>([^<]*)<\/Code>/.exec(body)?.[1] ?? '';
  const message = /<Message>([^<]*)<\/Message>/.exec(body)?.[1] ?? '';
  return { code, message };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class S3Client {
  private readonly base: URL;
  private readonly pathPrefix: string;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => Date;
  private readonly maxAttempts: number;
  private readonly timeoutMs: number;

  constructor(private readonly opts: S3ClientOptions) {
    if (!opts.bucket) throw new Error('S3 blob storage: no bucket is configured (BLOB_S3_BUCKET)');
    if (opts.endpoint) {
      this.base = new URL(opts.endpoint);
      this.pathPrefix = `${this.base.pathname.replace(/\/+$/, '')}/${encodeRfc3986(opts.bucket)}`;
    } else if (opts.bucket.includes('.')) {
      this.base = new URL(`https://s3.${opts.region}.amazonaws.com`);
      this.pathPrefix = `/${encodeRfc3986(opts.bucket)}`;
    } else {
      this.base = new URL(`https://${opts.bucket}.s3.${opts.region}.amazonaws.com`);
      this.pathPrefix = '';
    }
    this.fetchFn = opts.fetch ?? fetch;
    this.now = opts.now ?? (() => new Date());
    this.maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
    this.timeoutMs = opts.timeoutMs ?? 60_000;
  }

  urlFor(key: string): URL {
    const url = new URL(this.base.origin);
    url.pathname = `${this.pathPrefix}/${encodeKeyPath(key)}`;
    return url;
  }

  /**
   * One signed request, retried on network errors and on the statuses S3
   * documents as transient. Each attempt is signed again, so a retry never
   * carries a stale date.
   */
  private async send(
    method: string,
    key: string,
    extraHeaders: Record<string, string> = {},
    body?: Buffer,
  ): Promise<Response> {
    const url = this.urlFor(key);
    const payloadHash = body ? sha256Hex(body) : EMPTY_SHA256;

    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      if (attempt > 1) await sleep(100 * 2 ** (attempt - 2) + Math.random() * 100);
      const headers = signRequest({ method, url, headers: extraHeaders, payloadHash }, this.opts, this.opts.region, this.now());
      // fetch sets Host itself, from the URL that was signed.
      delete headers.host;
      try {
        const res = await this.fetchFn(url, {
          method,
          headers,
          body: body ? new Uint8Array(body) : undefined,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (!RETRYABLE_STATUS.has(res.status) || attempt === this.maxAttempts) return res;
        await res.arrayBuffer().catch(() => undefined);
        lastError = new S3Error(res.status, '', `S3 ${method} answered ${res.status}`);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError;
  }

  private async fail(method: string, res: Response): Promise<never> {
    const { code, message } = parseErrorBody(await res.text().catch(() => ''));
    throw new S3Error(res.status, code, `S3 ${method} failed: ${res.status}${code ? ` ${code}` : ''}${message ? `: ${message}` : ''}`);
  }

  async putObject(key: string, data: Buffer, contentType: string): Promise<void> {
    const res = await this.send('PUT', key, { 'content-type': contentType }, data);
    if (!res.ok) await this.fail('PUT', res);
    await res.arrayBuffer().catch(() => undefined);
  }

  /** The object, or null when there is none under that key. */
  async getObject(key: string): Promise<{ data: Buffer; contentType: string | null } | null> {
    const res = await this.send('GET', key);
    if (res.status === 404) {
      await res.arrayBuffer().catch(() => undefined);
      return null;
    }
    if (!res.ok) await this.fail('GET', res);
    return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') };
  }

  /** Deleting a key that does not exist is not an error, as in S3 itself. */
  async deleteObject(key: string): Promise<void> {
    const res = await this.send('DELETE', key);
    if (!res.ok && res.status !== 404) await this.fail('DELETE', res);
    await res.arrayBuffer().catch(() => undefined);
  }

  /** True when the object exists; false on 404. Other answers throw. */
  async headObject(key: string): Promise<boolean> {
    const res = await this.send('HEAD', key);
    if (res.ok) return true;
    if (res.status === 404) return false;
    throw new S3Error(res.status, '', `S3 HEAD failed: ${res.status}`);
  }
}
