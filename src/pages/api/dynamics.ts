// Dinámicas del panel (solo administradora).   GET → { dynamics }
import { handler, json } from '../../lib/http';
import { requireAdmin } from '../../services/auth/auth.service';
import { listDynamics } from '../../services/dynamics/dynamics.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ dynamics: await listDynamics() });
});
