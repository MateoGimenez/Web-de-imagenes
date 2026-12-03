/**
 * Test del driver S3 contra un servidor real compatible (RustFS de docker-compose, o moto).
 * Solo corre si está definido S3_TEST_ENDPOINT. Ejemplo con RustFS:
 *   S3_TEST_ENDPOINT=http://localhost:9000 S3_TEST_ACCESS_KEY=rustfs S3_TEST_SECRET_KEY=rustfs12345 pnpm test
 */
import { randomUUID } from 'node:crypto';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { beforeAll, describe, expect, it } from 'vitest';
import { createS3Storage } from '../src/lib/storage/s3-storage.js';

const endpoint = process.env.S3_TEST_ENDPOINT;
const accessKeyId = process.env.S3_TEST_ACCESS_KEY ?? 'test';
const secretAccessKey = process.env.S3_TEST_SECRET_KEY ?? 'test';
const bucket = `test-${randomUUID().slice(0, 8)}`;

describe.skipIf(!endpoint)('driver S3', () => {
  const options = {
    endpoint: endpoint ?? '',
    region: 'us-east-1',
    bucket,
    accessKeyId,
    secretAccessKey,
    forcePathStyle: true,
  };
  const storage = createS3Storage(options);

  beforeAll(async () => {
    const client = new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  });

  it('sube, lee, firma URLs temporales y borra', async () => {
    const key = `originals/${randomUUID()}/${randomUUID()}.jpg`;
    const body = Buffer.from('contenido-de-prueba');

    await storage.put(key, body, 'image/jpeg');
    expect(await storage.get(key)).toEqual(body);

    const url = await storage.signedUrl(key, 120);
    expect(url).toContain('X-Amz-Expires=120');
    expect(url).toContain('X-Amz-Signature=');
    const download = await fetch(url);
    expect(download.status).toBe(200);
    expect(Buffer.from(await download.arrayBuffer())).toEqual(body);

    // Sin firma no se puede leer: el bucket es privado.
    const unsigned = await fetch(url.split('?')[0] ?? '');
    expect(unsigned.ok).toBe(false);

    await storage.delete([key]);
    await expect(storage.get(key)).rejects.toThrow();
    await storage.delete([key]); // borrar algo que ya no existe no falla
  });
});
