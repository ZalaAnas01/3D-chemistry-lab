const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const router = express.Router();
const upload = require('../middleware/upload');
const UploadedFile = require('../models/UploadedFile');
const { protect } = require('../middleware/auth');

const sanitizeExtension = (originalName = '') => {
  const ext = path.extname(originalName).toLowerCase();
  if (/^\.(jpg|jpeg|png|gif|webp|pdf|mp4|webm)$/.test(ext)) {
    return ext;
  }
  return '';
};

router.post('/', protect, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a file to upload.' });
    }

    const ext = sanitizeExtension(req.file.originalname);
    const filename = `file-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

    const savedFile = await UploadedFile.create({
      filename,
      originalName: req.file.originalname,
      contentType: req.file.mimetype,
      size: req.file.size,
      data: req.file.buffer,
      uploadedBy: req.user.id
    });

    const fileUrl = `/uploads/${savedFile.filename}`;
    res.status(201).json({
      success: true,
      fileUrl,
      filename: savedFile.filename,
      originalName: savedFile.originalName,
      size: savedFile.size
    });
  } catch (err) {
    next(err);
  }
});

const serveUploadedFile = async (req, res, next) => {
  try {
    const requestedName = path.basename(req.params.filename || '');
    if (!requestedName || requestedName.includes('..')) {
      return res.status(400).json({ success: false, message: 'Invalid filename.' });
    }

    const fileDoc = await UploadedFile.findOne({ filename: requestedName });
    if (fileDoc) {
      res.set('Content-Type', fileDoc.contentType);
      res.set('Content-Length', String(fileDoc.size));
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).send(fileDoc.data);
    }

    // Fallback for any legacy local disk uploads created before MongoDB file persistence
    if (!process.env.VERCEL && upload.uploadsDir) {
      const diskPath = path.join(upload.uploadsDir, requestedName);
      const resolved = path.resolve(diskPath);
      if (resolved.startsWith(path.resolve(upload.uploadsDir)) && fs.existsSync(resolved)) {
        return res.sendFile(resolved);
      }
    }

    return res.status(404).json({ success: false, message: 'Uploaded file not found.' });
  } catch (err) {
    next(err);
  }
};

router.get('/:filename', serveUploadedFile);

module.exports = router;
module.exports.serveUploadedFile = serveUploadedFile;
