const { withCompany, authorize } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');
export default withCompany(async (req, res, next) => {
  if (req.method === 'PATCH') {
    if (!authorize(req, res, 'Admin', 'Manager')) return;
    return ctrl.updateKpi(req, res, next);
  }
  if (req.method === 'DELETE') {
    if (!authorize(req, res, 'Admin')) return;
    return ctrl.deleteKpi(req, res, next);
  }
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
