import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { config } from '../config/env';

export interface UploadResult {
  url: string;
  path: string;
  bucket: string;
}

export async function uploadToStorage(
  filePath: string,
  buffer: Buffer,
  defaultBucket: string = 'media'
): Promise<UploadResult> {
  const bucket = defaultBucket === 'media' ? 'product-media' : defaultBucket;
  const storageRoot = path.resolve(config.MEDIA_STORAGE_DIR);
  const fileSegments = filePath.split(/[\\/]+/).filter(Boolean);
  const prefixSegments = config.MEDIA_URL_PREFIX.split(/[\\/]+/).filter(Boolean);
  const relativeSegments = [...prefixSegments, bucket, ...fileSegments];

  if (relativeSegments.some((segment) => segment === '.' || segment === '..' || segment.includes(':') || segment.includes('\0'))) {
    throw new Error('Media path contains an invalid path segment.');
  }

  const relativePath = path.join(...relativeSegments);
  const destination = path.resolve(storageRoot, relativePath);
  const pathFromRoot = path.relative(storageRoot, destination);

  if (!pathFromRoot || pathFromRoot.startsWith(`..${path.sep}`) || path.isAbsolute(pathFromRoot)) {
    throw new Error('Media path resolves outside the configured storage directory.');
  }

  await fs.mkdir(path.dirname(destination), { recursive: true });
  const temporaryPath = path.join(path.dirname(destination), `.${path.basename(destination)}.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporaryPath, buffer, { flag: 'wx' });
    await fs.rename(temporaryPath, destination);
  } catch (error) {
    await fs.rm(temporaryPath, { force: true });
    throw error;
  }

  const publicPath = relativeSegments.map(encodeURIComponent).join('/');
  const url = `${config.MEDIA_PUBLIC_URL.replace(/\/+$/, '')}/${publicPath}`;

  return {
    url,
    path: filePath,
    bucket,
  };
}
