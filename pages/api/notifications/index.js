const { withAuth } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');
export default withAuth(async (req, res, next) => {
  if (req.method === 'GET') return ctrl.getNotifications(req, res, next);
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
