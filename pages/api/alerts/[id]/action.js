const { withCompany, authorize } = require('../../../../lib/handler');
const ctrl = require('../../../../lib/controllers');
export default withCompany(async (req, res, next) => {
  if (req.method === 'POST') {
    if (!authorize(req, res, 'Admin', 'Manager')) return;
    return ctrl.createActionFromAlert(req, res, next);
  }
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
