const { withCompany } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');
export default withCompany(async (req, res, next) => {
  if (req.method === 'GET') return ctrl.getAIRootCause(req, res, next);
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
