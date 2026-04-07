const { withCompany, authorize } = require('../../../lib/handler');
const ctrl = require('../../../lib/controllers');

// Maps URL param to internal metric type key
const typeMap = { finance: 'finance', hr: 'hr', operations: 'ops', strategy: 'strategy' };

export default withCompany(async (req, res, next) => {
  const { type } = req.query;
  const internalType = typeMap[type];
  if (!internalType) return res.status(404).json({ success: false, message: `Metric type '${type}' không tồn tại.` });

  if (req.method === 'GET') return ctrl.getMetrics(internalType)(req, res, next);
  if (req.method === 'POST') {
    if (!authorize(req, res, 'Admin', 'Manager')) return;
    return ctrl.addMetric(internalType)(req, res, next);
  }
  res.status(405).json({ success: false, message: 'Method not allowed' });
});
