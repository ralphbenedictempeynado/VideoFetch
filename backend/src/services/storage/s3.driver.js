// S3-compatible object storage driver (AWS S3, Cloudflare R2, Backblaze B2, MinIO, ...).
// Objects are private; the API streams them to authorized users, so no public bucket access is needed.
import { PassThrough, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { assertKey } from './keys.js';

export function createS3Client(cfg) {
  return new S3Client({
    region: cfg.region || 'auto',
    ...(cfg.endpoint ? { endpoint: cfg.endpoint } : {}),
    forcePathStyle: Boolean(cfg.forcePathStyle),
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  });
}

export function createS3Driver({ bucket, prefix = '', client }) {
  const objectKey = (key) => `${prefix}${assertKey(key)}`;

  return {
    name: 's3',
    async save(key, streams, { contentType } = {}) {
      let size = 0;
      const counter = new Transform({
        transform(chunk, enc, cb) {
          size += chunk.length;
          cb(null, chunk);
        },
      });
      const body = new PassThrough();
      const upload = new Upload({
        client,
        params: { Bucket: bucket, Key: objectKey(key), Body: body, ContentType: contentType, ServerSideEncryption: 'AES256' },
      });
      const done = upload.done();
      try {
        await Promise.all([pipeline(...streams, counter, body), done]);
      } catch (err) {
        done.catch(() => {});
        await upload.abort().catch(() => {});
        await this.remove(key);
        throw err;
      }
      return size;
    },
    async open(key) {
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey(key) }));
      return res.Body;
    },
    async exists(key) {
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey(key) }));
        return true;
      } catch {
        return false;
      }
    },
    async remove(key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey(key) }));
      } catch {
        // Best effort; cleanup retries on the next run only for DB rows, so log upstream if needed.
      }
    },
  };
}
