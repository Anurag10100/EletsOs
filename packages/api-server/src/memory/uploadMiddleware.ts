import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import multer, { type FileFilterCallback } from 'multer';
import type { Request } from 'express';
import type { ApiServerEnv } from '../config/env.js';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  extensionForMime,
} from '../memory/memoryProcessingService.js';

export function ensureUploadDirectory(env: ApiServerEnv): void {
  mkdirSync(env.MEMORY_UPLOAD_DIR, { recursive: true });
}

export function createMemoryUploadMiddleware(env: ApiServerEnv) {
  ensureUploadDirectory(env);

  const storage = multer.diskStorage({
    destination: (_req: Request, _file: Express.Multer.File, callback) => {
      callback(null, env.MEMORY_UPLOAD_DIR);
    },
    filename: (_req: Request, file: Express.Multer.File, callback) => {
      const extension = extensionForMime(file.mimetype);
      callback(null, `${randomUUID()}${extension}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: env.MEMORY_MAX_UPLOAD_BYTES },
    fileFilter: (_req: Request, file: Express.Multer.File, callback: FileFilterCallback) => {
      if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype)) {
        callback(new Error(`Unsupported file type: ${file.mimetype}`));
        return;
      }
      callback(null, true);
    },
  }).single('file');
}

export function uploadedFilePath(env: ApiServerEnv, filename: string): string {
  return path.join(env.MEMORY_UPLOAD_DIR, filename);
}
