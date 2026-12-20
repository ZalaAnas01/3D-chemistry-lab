const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');

const resolveUploadsDir = () => {
  const candidates = process.env.VERCEL
    ? [path.join(os.tmpdir(), '3dchem-uploads')]
    : [path.join(__dirname, '..', 'uploads'), path.join(os.tmpdir(), '3dchem-uploads')];

  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch (_) {
      // Try next writable fallback directory
    }
  }
  return os.tmpdir();
};

const uploadsDir = resolveUploadsDir();

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.pdf',
  '.mp4',
  '.webm'
]);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'video/mp4',
  'video/webm'
]);

// Use memory storage so files can be persisted in MongoDB (works reliably across Vercel serverless containers)
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIME_TYPES.has(mime)) {
    return cb(null, true);
  }

  const err = new Error('Only JPG, PNG, GIF, WEBP images, PDFs, and MP4/WEBM videos are allowed.');
  err.statusCode = 400;
  err.expose = true;
  return cb(err);
};

// Keep max upload size at 4 MB so requests fit safely inside Vercel's 4.5 MB serverless body limit
const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter
});

upload.uploadsDir = uploadsDir;
module.exports = upload;
