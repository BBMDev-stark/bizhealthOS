export default function handler(_, res) {
  res.json({ success: true, status: 'healthy', version: '6.0.0', ts: new Date() });
}
