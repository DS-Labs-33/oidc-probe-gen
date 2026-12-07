import { FastifyRequest, FastifyReply } from 'fastify';
import { MediaRepository } from './media.repository';
import { AppError, ValidationError } from '../../errors/AppError';

const repository = new MediaRepository();

const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml'
];
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
];
const ALLOWED_VIDEO_EXTENSIONS = new Set(['.mp4', '.m4v', '.webm', '.mov']);
const MAX_VIDEO_FILE_SIZE = 50 * 1024 * 1024;

function isValidVideoSignature(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;
  if (mimetype === 'video/webm') {
    // EBML header: 0x1A 0x45 0xDF 0xA3
    return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
  }
  // ISO BMFF (MP4 / QuickTime MOV): 'ftyp' box at bytes 4..7
  return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
}

export class MediaController {
  static async upload(request: FastifyRequest<any>, reply: FastifyReply) {
    const query = (request.query || {}) as {
      folder?: string;
      type?: string;
      entityId?: string;
    };

    let parts: ReturnType<typeof request.parts>;
    try {
      parts = request.parts();
    } catch {
      throw new ValidationError('Request must be multipart/form-data with file attachments');
    }

    const results: Array<{ url: string; path: string; bucket: string }> = [];
    const errors: string[] = [];
    let fileCount = 0;

    for await (const part of parts) {
      if (part.type === 'file') {
        fileCount++;

        if (!ALLOWED_IMAGE_TYPES.includes(part.mimetype)) {
          errors.push(`File "${part.filename}" has unsupported type "${part.mimetype}". Allowed: ${ALLOWED_IMAGE_TYPES.join(', ')}`);
          await part.toBuffer();
          continue;
        }

        const buffer = await part.toBuffer();
        if (buffer.length > MAX_FILE_SIZE) {
          errors.push(`File "${part.filename}" exceeds maximum size of ${MAX_FILE_SIZE / 1024 / 1024}MB`);
          continue;
        }

        if (buffer.length === 0) {
          errors.push(`File "${part.filename}" is empty`);
          continue;
        }

        try {
          const uploaded = await repository.uploadFile(
            buffer,
            part.filename,
            {
              folder: query.folder || 'general',
              type: query.type || 'media',
              entityId: query.entityId,
            }
          );
          results.push(uploaded);
        } catch (err: any) {
          errors.push(`Failed to upload "${part.filename}": ${err.message}`);
        }
      }
    }

    if (fileCount === 0) {
      throw new ValidationError('No files were included in the upload.');
    }

    if (results.length === 0 && errors.length > 0) {
      throw new AppError({
        message: 'All file uploads failed',
        statusCode: 422,
        code: 'UPLOAD_FAILED',
        details: errors,
      });
    }

    const primaryUrl = results[0]?.url || '';
    const urls = results.map(r => r.url);

    return reply.status(201).send({
      data: {
        url: primaryUrl,
        urls,
        items: results,
      },
      ...(errors.length > 0 ? { warnings: errors } : {}),
    });
  }

  static async uploadVideo(request: FastifyRequest<any>, reply: FastifyReply) {
    let parts: ReturnType<typeof request.parts>;
    try {
      parts = request.parts();
    } catch {
      throw new ValidationError('Request must be multipart/form-data with video file attachments');
    }

    const results: Array<{ url: string; path: string; bucket: string }> = [];
    const errors: string[] = [];
    let fileCount = 0;

    for await (const part of parts) {
      if (part.type !== 'file') continue;
      fileCount++;

      const ext = (part.filename || '').slice((part.filename || '').lastIndexOf('.')).toLowerCase();
      if (!ALLOWED_VIDEO_TYPES.includes(part.mimetype) || !ALLOWED_VIDEO_EXTENSIONS.has(ext)) {
        errors.push(`File "${part.filename}" is not a supported mobile video (MP4, WebM, or MOV).`);
        await part.toBuffer();
        continue;
      }

      const buffer = await part.toBuffer();
      if (buffer.length > MAX_VIDEO_FILE_SIZE) {
        errors.push(`File "${part.filename}" exceeds maximum video size of ${MAX_VIDEO_FILE_SIZE / 1024 / 1024}MB.`);
        continue;
      }

      if (buffer.length === 0 || !isValidVideoSignature(buffer, part.mimetype)) {
        errors.push(`File "${part.filename}" failed video container validation.`);
        continue;
      }

      try {
        const uploaded = await repository.uploadFile(
          buffer,
          part.filename,
          {
            folder: 'reels',
            type: 'reel',
          }
        );
        results.push(uploaded);
      } catch (err: any) {
        errors.push(`Failed to upload "${part.filename}": ${err.message}`);
      }
    }

    if (fileCount === 0) {
      throw new ValidationError('No video files were included in the upload.');
    }

    if (results.length === 0 && errors.length > 0) {
      throw new AppError({
        message: errors[0] || 'All video uploads failed',
        statusCode: 422,
        code: 'UPLOAD_FAILED',
        details: errors,
      });
    }

    const primaryUrl = results[0]?.url || '';
    const urls = results.map((r) => r.url);

    return reply.status(201).send({
      data: {
        url: primaryUrl,
        urls,
        items: results,
      },
      ...(errors.length > 0 ? { warnings: errors } : {}),
    });
  }
}
