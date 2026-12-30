// Lista de dinámicas del panel. Para sumar una: su página en /admin/dynamics/ y su entrada aquí.
import { getAdminHunt, listHuntRounds } from '../hunt/hunt.service';

export interface Dynamic {
  href: string;
  title: string;
  description: string;
  active: boolean;
  /** Avance si está en curso; si no, cuándo fue la última. */
  status: string;
}

async function huntDynamic(): Promise<Dynamic> {
  const [hunt, rounds] = await Promise.all([getAdminHunt(), listHuntRounds()]);
  const times = rounds.length === 1 ? '1 vez' : `${rounds.length} veces`;
  return {
    href: '/admin/dynamics/hidden-icons',
    title: 'Íconos escondidos',
    description: 'Las clientas buscan un ícono en las fotos y ganan un cupón.',
    active: hunt.enabled,
    status: hunt.enabled ? `${hunt.claimed} de ${hunt.total} cupones entregados` : rounds.length ? `Lanzada ${times}` : 'Aún no se ha lanzado',
  };
}

export const listDynamics = (): Promise<Dynamic[]> => Promise.all([huntDynamic()]);
