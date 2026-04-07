const { withCompany, authorize } = require('../../lib/handler');
const ctrl = require('../../lib/controllers');
export default withCompany(async (req, res, next) => {
  if (req.method === 'GET') {
    if (!authorize(req, res, 'Admin')) return;
    return ctrl.getAuditLog(req, res, next);
  }
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
