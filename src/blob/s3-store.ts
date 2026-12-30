import { config } from '../config.js';
import type { BlobStore } from './blob-store.js';
import { S3Client, type S3ClientOptions } from './s3-client.js';

export class S3BlobStore implements BlobStore {
  private client: S3Client;

  constructor(overrides: Partial<S3ClientOptions> = {}) {
    this.client = new S3Client({
      bucket: config.blob.s3Bucket,
      region: config.blob.s3Region,
      endpoint: config.blob.s3Endpoint || undefined,
      accessKeyId: config.blob.s3AccessKeyId,
      secretAccessKey: config.blob.s3SecretAccessKey,
      ...overrides,
    });
  }

  private keyFor(cid: string): string {
    const prefix = cid.slice(0, 8);
    return `blobs/${prefix}/${cid}`;
  }

  async put(cid: string, data: Buffer, mimeType: string): Promise<void> {
    await this.client.putObject(this.keyFor(cid), data, mimeType);
  }

  async get(cid: string): Promise<{ data: Buffer; mimeType: string } | null> {
    const object = await this.client.getObject(this.keyFor(cid));
    if (!object) return null;
    return { data: object.data, mimeType: object.contentType || 'application/octet-stream' };
  }

  async delete(cid: string): Promise<void> {
    await this.client.deleteObject(this.keyFor(cid));
  }

  async exists(cid: string): Promise<boolean> {
    // As before: anything other than a clear yes counts as "not there".
    try {
      return await this.client.headObject(this.keyFor(cid));
    } catch {
      return false;
    }
  }
}
