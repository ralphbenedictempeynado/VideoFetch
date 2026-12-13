// S3 driver tests against a real S3Client whose network layer is replaced by an in-memory fake.
import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import { S3Client } from '@aws-sdk/client-s3';
import { createS3Driver } from '../src/services/storage/s3.driver.js';
import { newKey } from '../src/services/storage/keys.js';

function fakeClient() {
  const objects = new Map();
  const client = new S3Client({ region: 'auto', endpoint: 'http://s3.invalid', credentials: { accessKeyId: 'a', secretAccessKey: 'b' } });
  client.send = async (cmd) => {
    const { Bucket, Key, Body } = cmd.input;
    const id = `${Bucket}/${Key}`;
    switch (cmd.constructor.name) {
      case 'PutObjectCommand': {
        let body;
        if (Body instanceof Uint8Array) body = Buffer.from(Body);
        else {
          const chunks = [];
          for await (const c of Body) chunks.push(Buffer.from(c));
          body = Buffer.concat(chunks);
        }
        objects.set(id, { body, contentType: cmd.input.ContentType, sse: cmd.input.ServerSideEncryption });
        return {};
      }
      case 'GetObjectCommand':
        if (!objects.has(id)) throw Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' });
        return { Body: Readable.from(objects.get(id).body) };
      case 'HeadObjectCommand':
        if (!objects.has(id)) throw Object.assign(new Error('NotFound'), { name: 'NotFound' });
        return {};
      case 'DeleteObjectCommand':
        objects.delete(id);
        return {};
      default:
        throw new Error(`unexpected ${cmd.constructor.name}`);
    }
  };
  return { client, objects };
}

describe('S3 storage driver', () => {
  it('uploads with prefix, content type and encryption, then reads, checks and deletes', async () => {
    const { client, objects } = fakeClient();
    const driver = createS3Driver({ bucket: 'vf', prefix: 'uploads/', client });
    const key = newKey('mp4');
    const size = await driver.save(key, [Readable.from([Buffer.from('hello '), Buffer.from('world')])], { contentType: 'video/mp4' });
    expect(size).toBe(11);
    expect(objects.get(`vf/uploads/${key}`)).toMatchObject({ contentType: 'video/mp4', sse: 'AES256' });
    expect(await driver.exists(key)).toBe(true);
    const chunks = [];
    for await (const c of await driver.open(key)) chunks.push(c);
    expect(Buffer.concat(chunks).toString()).toBe('hello world');
    await driver.remove(key);
    expect(await driver.exists(key)).toBe(false);
  });

  it('removes the object when validation fails mid-stream', async () => {
    const { client, objects } = fakeClient();
    const driver = createS3Driver({ bucket: 'vf', client });
    const failing = new Readable({
      read() {
        this.destroy(new Error('File is too large.'));
      },
    });
    await expect(driver.save(newKey('mp4'), [failing])).rejects.toThrow('File is too large.');
    expect(objects.size).toBe(0);
  });

  it('refuses non-generated keys', async () => {
    const { client } = fakeClient();
    const driver = createS3Driver({ bucket: 'vf', client });
    await expect(driver.open('../../other-bucket/secret')).rejects.toThrow('Invalid storage key.');
  });
});
