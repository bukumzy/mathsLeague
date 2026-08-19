export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { pin } = req.body || {};
  const ADMIN_PIN = process.env.ADMIN_PIN;

  if (!ADMIN_PIN) {
    return res.status(500).json({ error: 'Server not configured: ADMIN_PIN env var missing' });
  }
  if (!pin) {
    return res.status(400).json({ error: 'PIN required' });
  }

  if (pin === ADMIN_PIN) {
    return res.status(200).json({ ok: true });
  }
  return res.status(401).json({ ok: false, error: 'Wrong PIN' });
}
