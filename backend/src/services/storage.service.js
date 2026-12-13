// Storage facade. Selects the driver from STORAGE_DRIVER (local | s3).
import { env } from '../config/environment.js';
import { createLocalDriver } from './storage/local.driver.js';
import { createS3Client, createS3Driver } from './storage/s3.driver.js';

export { newKey } from './storage/keys.js';

let driver;

export function getDriver() {
  if (!driver) {
    driver =
      env.storage.driver === 's3'
        ? createS3Driver({ bucket: env.storage.s3.bucket, prefix: env.storage.s3.prefix, client: createS3Client(env.storage.s3) })
        : createLocalDriver({ dir: env.storageDir });
  }
  return driver;
}

/** For tests: replace the active driver. */
export function setDriver(d) {
  driver = d;
}

export const save = (key, streams, opts) => getDriver().save(key, streams, opts);
export const open = (key) => getDriver().open(key);
export const exists = (key) => getDriver().exists(key);
export const remove = (key) => getDriver().remove(key);
