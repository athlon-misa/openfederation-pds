import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { S3Client, S3Error, signRequest, encodeKeyPath } from '../../src/blob/s3-client.js';

// The worked examples from AWS's "Signature Calculations for the
// Authorization Header: Transferring Payload in a Single Chunk".
const CREDS = { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' };
const NOW = new Date('2013-05-24T00:00:00Z');
const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function signature(headers: Record<string, string>): string {
  return /Signature=([0-9a-f]{64})$/.exec(headers.authorization)![1];
}

describe('signRequest (AWS documentation examples)', () => {
  it('GET object with a Range header', () => {
    const headers = signRequest(
      { method: 'GET', url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'), headers: { Range: 'bytes=0-9' }, payloadHash: EMPTY },
      CREDS, 'us-east-1', NOW,
    );
    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
      'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
      'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
    );
    expect(headers['x-amz-date']).toBe('20130524T000000Z');
  });

  it('PUT object, with a key that needs encoding', () => {
    const body = 'Welcome to Amazon S3.';
    const url = new URL('https://examplebucket.s3.amazonaws.com');
    url.pathname = `/${encodeKeyPath('test$file.text')}`;
    const headers = signRequest(
      {
        method: 'PUT',
        url,
        headers: { Date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' },
        payloadHash: createHash('sha256').update(body).digest('hex'),
      },
      CREDS, 'us-east-1', NOW,
    );
    expect(url.pathname).toBe('/test%24file.text');
    expect(signature(headers)).toBe('98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd');
  });

  it('GET with a valueless query parameter', () => {
    const headers = signRequest(
      { method: 'GET', url: new URL('https://examplebucket.s3.amazonaws.com/?lifecycle'), headers: {}, payloadHash: EMPTY },
      CREDS, 'us-east-1', NOW,
    );
    expect(signature(headers)).toBe('fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543');
  });

  it('GET with query parameters, sorted', () => {
    const headers = signRequest(
      { method: 'GET', url: new URL('https://examplebucket.s3.amazonaws.com/?prefix=J&max-keys=2'), headers: {}, payloadHash: EMPTY },
      CREDS, 'us-east-1', NOW,
    );
    expect(signature(headers)).toBe('34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7');
  });
});

interface Call { url: string; method: string; headers: Record<string, string>; body?: Uint8Array }

function fakeFetch(answers: Array<Response | Error>) {
  const calls: Call[] = [];
  const fn = (async (input: URL | string, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers: init?.headers as Record<string, string>,
      body: init?.body as Uint8Array | undefined,
    });
    const next = answers.shift();
    if (!next) throw new Error('fakeFetch: no answer left');
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { fn, calls };
}

function client(answers: Array<Response | Error>, extra: Record<string, unknown> = {}) {
  const f = fakeFetch(answers);
  const s3 = new S3Client({
    bucket: 'blobs-bucket', region: 'eu-central-1', ...CREDS, fetch: f.fn, now: () => NOW, ...extra,
  });
  return { s3, calls: f.calls };
}

describe('S3Client addressing', () => {
  it('uses the bucket as the host name on AWS', () => {
    const { s3 } = client([]);
    expect(s3.urlFor('blobs/bafkreia/bafkreiabc').href).toBe('https://blobs-bucket.s3.eu-central-1.amazonaws.com/blobs/bafkreia/bafkreiabc');
  });

  it('puts a dotted bucket name in the path on AWS', () => {
    const { s3 } = client([], { bucket: 'media.example.org' });
    expect(s3.urlFor('k').href).toBe('https://s3.eu-central-1.amazonaws.com/media.example.org/k');
  });

  it('puts the bucket in the path for a custom endpoint, keeping its port and path', () => {
    expect(client([], { endpoint: 'http://minio:9000' }).s3.urlFor('a/b').href).toBe('http://minio:9000/blobs-bucket/a/b');
    expect(client([], { endpoint: 'https://store.example/s3/' }).s3.urlFor('a/b').href).toBe('https://store.example/s3/blobs-bucket/a/b');
  });

  it('refuses to start without a bucket', () => {
    expect(() => client([], { bucket: '' })).toThrow(/BLOB_S3_BUCKET/);
  });
});

describe('S3Client requests', () => {
  it('uploads the body with its type and hash, signed', async () => {
    const { s3, calls } = client([new Response(null, { status: 200 })]);
    const data = Buffer.from('hello blob');
    await s3.putObject('blobs/x/y', data, 'image/png');

    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call.method).toBe('PUT');
    expect(call.url).toBe('https://blobs-bucket.s3.eu-central-1.amazonaws.com/blobs/x/y');
    expect(Buffer.from(call.body!).toString()).toBe('hello blob');
    expect(call.headers['content-type']).toBe('image/png');
    expect(call.headers['x-amz-content-sha256']).toBe(createHash('sha256').update(data).digest('hex'));
    expect(call.headers.authorization).toContain('SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date');
    expect(call.headers.authorization).toContain('/20130524/eu-central-1/s3/aws4_request');
    // fetch derives Host from the URL; sending it as a header is refused.
    expect(call.headers.host).toBeUndefined();
  });

  it('returns the object and its content type', async () => {
    const { s3 } = client([new Response('payload', { status: 200, headers: { 'content-type': 'text/plain' } })]);
    const got = await s3.getObject('k');
    expect(got?.data.toString()).toBe('payload');
    expect(got?.contentType).toBe('text/plain');
  });

  it('returns null for a missing object', async () => {
    const { s3 } = client([new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 })]);
    expect(await s3.getObject('k')).toBeNull();
  });

  it('throws the S3 error code and message on a refusal, without retrying', async () => {
    const { s3, calls } = client([
      new Response('<?xml version="1.0"?><Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>', { status: 403 }),
    ]);
    const err = await s3.getObject('k').catch((e) => e);
    expect(err).toBeInstanceOf(S3Error);
    expect(err.status).toBe(403);
    expect(err.code).toBe('AccessDenied');
    expect(err.message).toContain('Access Denied');
    expect(calls).toHaveLength(1);
  });

  it('treats deleting a missing object as done', async () => {
    const { s3 } = client([new Response(null, { status: 204 }), new Response(null, { status: 404 })]);
    await s3.deleteObject('k');
    await s3.deleteObject('k');
  });

  it('answers whether an object exists', async () => {
    const { s3 } = client([new Response(null, { status: 200 }), new Response(null, { status: 404 }), new Response(null, { status: 403 })]);
    expect(await s3.headObject('k')).toBe(true);
    expect(await s3.headObject('k')).toBe(false);
    await expect(s3.headObject('k')).rejects.toBeInstanceOf(S3Error);
  });

  it('retries a transient failure and a network error, then succeeds', async () => {
    const { s3, calls } = client([
      new Response('slow down', { status: 503 }),
      new TypeError('fetch failed'),
      new Response('ok', { status: 200 }),
    ]);
    expect((await s3.getObject('k'))?.data.toString()).toBe('ok');
    expect(calls).toHaveLength(3);
  });

  it('gives up after the configured attempts', async () => {
    const { s3, calls } = client([new Response('', { status: 500 }), new Response('', { status: 500 })], { maxAttempts: 2 });
    await expect(s3.putObject('k', Buffer.from('x'), 'text/plain')).rejects.toMatchObject({ status: 500 });
    expect(calls).toHaveLength(2);
  });
});
