const { withAuth, withCompany, authorize } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');

export default withAuth(async (req, res, next) => {
  if (req.method === 'POST') return ctrl.createCompany(req, res, next);
  if (req.method === 'GET') {
    if (!req.companyId) return res.status(400).json({ success: false, message: 'Tài khoản chưa được gán vào công ty.' });
    return ctrl.getCompany(req, res, next);
  }
  if (req.method === 'PUT') {
    if (!req.companyId) return res.status(400).json({ success: false, message: 'Tài khoản chưa được gán vào công ty.' });
    if (!authorize(req, res, 'Admin')) return;
    return ctrl.updateCompany(req, res, next);
  }
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
