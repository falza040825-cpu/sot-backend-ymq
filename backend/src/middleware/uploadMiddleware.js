import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import env from '../config/env.js';
import AppError from '../utils/appError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOAD_ROOT_DIR = path.isAbsolute(env.uploadDir)
  ? env.uploadDir
  : path.resolve(__dirname, '../../', env.uploadDir);

fs.mkdirSync(UPLOAD_ROOT_DIR, { recursive: true });

export const ALLOWED_EXTENSIONS = new Map([
  ['.mp4', 'Video'],
  ['.mov', 'Video'],
  ['.webm', 'Video'],
  ['.jpg', 'Gambar / Desain'],
  ['.jpeg', 'Gambar / Desain'],
  ['.png', 'Gambar / Desain'],
  ['.webp', 'Gambar / Desain'],
  ['.psd', 'Gambar / Desain'],
  ['.ai', 'Gambar / Desain'],
  ['.mp3', 'Audio / Backsound'],
  ['.wav', 'Audio / Backsound'],
  ['.m4a', 'Audio / Backsound'],
  ['.pdf', 'Dokumen'],
  ['.docx', 'Dokumen'],
]);

const MAX_FILE_SIZE_BYTES = 250 * 1024 * 1024; // 250 MB per workspace_configs

export function resolveAssetCategory(fileName, mimeType = '') {
  const ext = path.extname(fileName || '').toLowerCase();
  if (ALLOWED_EXTENSIONS.has(ext)) {
    return ALLOWED_EXTENSIONS.get(ext);
  }
  if (mimeType.startsWith('video/')) return 'Video';
  if (mimeType.startsWith('image/')) return 'Gambar / Desain';
  if (mimeType.startsWith('audio/')) return 'Audio / Backsound';
  return 'Dokumen';
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_ROOT_DIR, { recursive: true });
    cb(null, UPLOAD_ROOT_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const baseName = path
      .basename(file.originalname || 'file', ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80);
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    cb(null, `${uniqueSuffix}-${baseName}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new AppError(
        422,
        `Ekstensi berkas "${ext || '(kosong)'}" tidak didukung. Format yang diizinkan: ${[...ALLOWED_EXTENSIONS.keys()].join(', ')}.`,
        'UNSUPPORTED_FILE_TYPE',
      ),
    );
  }
  return cb(null, true);
}

const multerUploader = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

/**
 * Menerima multi-file upload tanpa batas jumlah tetap pada field `files` atau `files[]`.
 */
export function uploadMultiFiles(req, res, next) {
  const handler = multerUploader.any();
  handler(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new AppError(
              422,
              'Ukuran berkas melebihi batas maksimum 250 MB per file.',
              'FILE_TOO_LARGE',
            ),
          );
        }
        return next(
          new AppError(400, `Gagal memproses unggahan berkas: ${err.message}`, 'UPLOAD_ERROR'),
        );
      }
      return next(err);
    }

    const uploadedFiles = Array.isArray(req.files)
      ? req.files.filter(
          (file) => file.fieldname === 'files' || file.fieldname === 'files[]' || file.fieldname === 'file',
        )
      : [];

    // Bersihkan file dari field tak dikenal bila ada
    if (Array.isArray(req.files)) {
      for (const file of req.files) {
        if (!uploadedFiles.includes(file) && file.path) {
          fs.promises.unlink(file.path).catch(() => {});
        }
      }
    }

    req.files = uploadedFiles;
    return next();
  });
}

export default uploadMultiFiles;

