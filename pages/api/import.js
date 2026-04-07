const { withCompany, authorize } = require('../../lib/handler');
const { upload, runMiddleware }  = require('../../lib/multerMiddleware');
const ctrl = require('../../lib/controllers');

// Disable Next.js built-in body parser so multer can handle multipart
export const config = { api: { bodyParser: false } };

export default withCompany(async (req, res, next) => {
  if (req.method === 'POST') {
    if (!authorize(req, res, 'Admin', 'Manager')) return;
    try {
      await runMiddleware(req, res, upload);
    } catch (e) {
      return res.status(400).json({ success: false, message: e.message });
    }
    return ctrl.importData(req, res, next);
  }
  if (req.method === 'GET') return ctrl.getImports(req, res, next);
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
