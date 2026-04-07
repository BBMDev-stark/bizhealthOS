const { withDB, withAuth } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');

export default withDB(async (req, res, next) => {
  if (req.method === 'POST') return ctrl.refreshToken(req, res, next);
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
