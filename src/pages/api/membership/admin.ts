// Ajustes de "Vende con nosotras" (solo administradora).
//   GET    → { settings, applications }
//   PUT    { enabled, requirements[] } → guarda los ajustes
//   DELETE { id } → borra una solicitud ya atendida
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import {
  deleteApplication,
  getMembershipSettings,
  listApplications,
  saveMembershipSettings,
} from '../../../services/membership/membership.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  const [settings, applications] = await Promise.all([getMembershipSettings(), listApplications()]);
  return json({ settings, applications });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ settings: await saveMembershipSettings(await readJson(request)) });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  const { id } = await readJson<{ id?: unknown }>(request);
  await deleteApplication(id);
  return json({ ok: true });
});
