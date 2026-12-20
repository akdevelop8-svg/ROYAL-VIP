import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB

const MIME_EXT_MAP: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

function detectImageTypeFromBytes(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function saveValidatedImageUpload(input: {
  filename?: string;
  mimeType?: string;
  dataBase64: string;
}): { filename: string; url: string } {
  const rawBase64 = input.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!rawBase64) {
    throw new Error('Empty image upload payload.');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Image must be a valid file under 3 MB.');
  }

  const detectedMime = detectImageTypeFromBytes(buffer);
  if (!detectedMime || !MIME_EXT_MAP[detectedMime]) {
    throw new Error('Only valid PNG, JPEG, or WEBP image files are permitted.');
  }

  const ext = MIME_EXT_MAP[detectedMime];
  const storedFilename = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, storedFilename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload target path.');
  }

  fs.writeFileSync(targetPath, buffer);
  return {
    filename: input.filename ? String(input.filename).slice(0, 80) : storedFilename,
    url: `/api/uploads/${storedFilename}`,
  };
}

export function resolveSafeUploadPath(requestedFilename: string): { filePath: string; contentType: string } | null {
  if (!/^[0-9a-f-]+\.(png|jpg|webp)$/i.test(requestedFilename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, requestedFilename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return null;
  }
  const lower = requestedFilename.toLowerCase();
  const contentType = lower.endsWith('.png')
    ? 'image/png'
    : lower.endsWith('.webp')
    ? 'image/webp'
    : 'image/jpeg';
  return { filePath: resolved, contentType };
}
