const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const { processProductImage } = require('../utils/imageStorage');

const router = express.Router();

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(new Error('Only JPG, PNG, WEBP, GIF images are allowed'));
    cb(null, true);
  },
});

router.post('/product-image', authenticate, (req, res) => {
  upload.single('image')(req, res, async (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 8MB or smaller' : (err.message || 'Upload failed');
      return res.status(400).json({ error: msg });
    }
    if (!req.file) return res.status(400).json({ error: 'Image file is required' });
    try {
      const out = await processProductImage(req.file.buffer, req.file.mimetype);
      return res.status(201).json({
        url: out.url,
        thumbnailUrl: out.thumbnailUrl,
        width: out.width,
        height: out.height,
        size: out.size,
        mimetype: out.mimetype,
      });
    } catch (e) {
      console.error('? Image processing error:', e.message);
      return res.status(500).json({ error: 'Failed to process image' });
    }
  });
});

module.exports = router;