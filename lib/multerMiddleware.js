/**
 * lib/multerMiddleware.js
 * Wraps multer into a promise for use in Next.js API routes (serverless).
 */
const multer = require('multer');
const path   = require('path');

const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const ok = ['.csv', '.xlsx', '.xls'].includes(
      path.extname(file.originalname).toLowerCase()
    );
    cb(ok ? null : new Error('Chỉ chấp nhận .csv .xlsx .xls'), ok);
  },
}).single('file');

function runMiddleware(req, res, fn) {
  return new Promise((resolve, reject) => {
    fn(req, res, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

module.exports = { upload, runMiddleware };
