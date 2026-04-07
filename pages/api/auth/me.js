const { withAuth } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');

export default withAuth(async (req, res) => {
  if (req.method === 'GET') return ctrl.getMe(req, res);
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
