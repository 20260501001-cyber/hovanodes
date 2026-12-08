'use strict';

function requireUser(req, res) {
  if (req.user) return;
  if (req.path.startsWith('/api/')) return res.json({ error: 'auth' }, 401);
  res.redirect(`/login?next=${encodeURIComponent(req.path)}`);
}

function requireAdmin(req, res) {
  if (req.user && req.user.role === 'admin') return;
  if (req.path.startsWith('/api/')) return res.json({ error: 'forbidden' }, 403);
  res.redirect(req.user ? '/dashboard' : '/login');
}

module.exports = { requireUser, requireAdmin };
