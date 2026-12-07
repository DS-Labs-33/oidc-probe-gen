import path from 'path';
import { randomUUID } from 'crypto';
import { uploadToStorage, UploadResult as StorageUploadResult } from '../../lib/storage';

export interface UploadOptions {
  folder?: string;
  type?: string;
  entityId?: string;
}

export type UploadResult = StorageUploadResult;

export class MediaRepository {
  async uploadFile(
    fileBuffer: Buffer,
    originalFilename: string,
    options: UploadOptions = {}
  ): Promise<UploadResult> {
    const rawExt = path.extname(originalFilename).toLowerCase();
    const ext = rawExt.replace(/[^a-z0-9.]/g, '') || '.jpg';
    const safeType = (options.type || 'media').replace(/[^a-z0-9_-]/g, '');
    const cleanFilename = `${safeType}-${Date.now()}-${randomUUID()}${ext}`;

    const folder = (options.folder || 'general')
      .split('/')
      .filter((segment) => segment && segment !== '.' && segment !== '..')
      .map((segment) => segment.replace(/[^a-z0-9_-]/gi, ''))
      .filter(Boolean)
      .join('/') || 'general';
    const entityId = options.entityId ? options.entityId.replace(/[^a-z0-9_-]/gi, '') : '';

    const defaultBucket = folder === 'products' ? 'product-media' : 'site-assets';
    const subPath = entityId ? `${folder}/${entityId}` : folder;
    const filePath = `${subPath}/${cleanFilename}`;

    return uploadToStorage(filePath, fileBuffer, defaultBucket);
  }
}
