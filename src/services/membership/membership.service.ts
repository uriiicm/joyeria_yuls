// "Vende con nosotras": la administradora activa/desactiva la página y define los requisitos;
// las interesadas dejan nombre, apellido y WhatsApp para que ella las contacte.
// Todo pasa por el servidor (Admin SDK): no se abren reglas públicas en la base de datos.
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';

export interface MembershipSettings {
  enabled: boolean;
  requirements: string[];
  updatedAt: number | null;
}

export interface MembershipApplication {
  id: string;
  firstName: string;
  lastName: string;
  whatsapp: string;
  createdAt: number;
}

const SETTINGS = 'settings/membership';
const APPLICATIONS = 'membershipApplications';
const MAX_REQUIREMENTS = 30;

export async function getMembershipSettings(): Promise<MembershipSettings> {
  const v = ((await adminDb().ref(SETTINGS).get()).val() ?? {}) as Partial<MembershipSettings>;
  return {
    enabled: v.enabled === true,
    requirements: Array.isArray(v.requirements) ? v.requirements.filter((r) => typeof r === 'string') : [],
    updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : null,
  };
}

export async function saveMembershipSettings(input: unknown): Promise<MembershipSettings> {
  const body = (input ?? {}) as { enabled?: unknown; requirements?: unknown };
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si la página está activa.');
  if (!Array.isArray(body.requirements)) throw new ApiError(400, 'Los requisitos deben ser una lista.');
  const requirements = body.requirements
    .map((r) => (typeof r === 'string' ? r.trim().replace(/\s+/g, ' ') : ''))
    .filter(Boolean);
  if (requirements.length > MAX_REQUIREMENTS) throw new ApiError(400, `Máximo ${MAX_REQUIREMENTS} requisitos.`);
  if (requirements.some((r) => r.length > 200)) throw new ApiError(400, 'Cada requisito debe tener máximo 200 caracteres.');
  if (body.enabled && !requirements.length) throw new ApiError(400, 'Agrega al menos un requisito antes de activar la página.');

  const settings: MembershipSettings = { enabled: body.enabled, requirements, updatedAt: Date.now() };
  await adminDb().ref(SETTINGS).set(settings);
  return settings;
}

const cleanName = (v: unknown, label: string) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (s.length < 2 || s.length > 60 || !/^[\p{L}' .-]+$/u.test(s)) throw new ApiError(400, `Escribe un ${label} válido.`);
  return s;
};

/** Solo dígitos; 10 dígitos se toman como número de México (52). */
export function normalizeWhatsapp(v: unknown): string {
  let digits = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  if (digits.length === 10) digits = `52${digits}`;
  if (digits.length < 11 || digits.length > 15) throw new ApiError(400, 'Escribe un número de WhatsApp válido (10 dígitos).');
  return digits;
}

// shortcut: límite en memoria por IP; se reinicia con cada despliegue y no se comparte entre instancias. Basta con una sola instancia en Render.
const recent = new Map<string, number[]>();
function rateLimit(ip: string) {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  if (hits.length >= 5) throw new ApiError(429, 'Recibimos varias solicitudes desde tu conexión. Intenta más tarde.');
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
}

export async function createApplication(input: unknown, ip: string): Promise<void> {
  const body = (input ?? {}) as Record<string, unknown>;
  // Campo trampa invisible: los bots lo llenan, las personas no. Se responde "ok" sin guardar.
  if (typeof body.website === 'string' && body.website.trim()) return;
  if (!(await getMembershipSettings()).enabled) throw new ApiError(403, 'Por ahora no hay vacantes abiertas.');

  const application = {
    firstName: cleanName(body.firstName, 'nombre'),
    lastName: cleanName(body.lastName, 'apellido'),
    whatsapp: normalizeWhatsapp(body.whatsapp),
    createdAt: Date.now(),
  };
  rateLimit(ip);
  // La clave es el número: si la misma persona envía dos veces, se actualiza en lugar de duplicarse.
  await adminDb().ref(`${APPLICATIONS}/${application.whatsapp}`).set(application);
}

export async function listApplications(): Promise<MembershipApplication[]> {
  const all = ((await adminDb().ref(APPLICATIONS).get()).val() ?? {}) as Record<string, Omit<MembershipApplication, 'id'>>;
  return Object.entries(all)
    .map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteApplication(id: unknown): Promise<void> {
  if (typeof id !== 'string' || !/^\d{11,15}$/.test(id)) throw new ApiError(400, 'Solicitud inválida.');
  await adminDb().ref(`${APPLICATIONS}/${id}`).remove();
}
