import { requireLogin } from '../../auth.js';
try {
  await requireLogin('monitor');
  document.getElementById('page').hidden = false;
} catch (e) { document.getElementById('error').textContent = e.message; }
