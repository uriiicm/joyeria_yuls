// Lista de dinámicas del panel. Para sumar una: su página en /admin/dynamics/ y su entrada aquí.
import { listGoalRounds } from '../goal/goal.service';
import { getAdminHunt, listHuntRounds } from '../hunt/hunt.service';
import { listQuizRounds } from '../quiz/quiz.service';
import { listRoscaRounds } from '../rosca/rosca.service';

export interface Dynamic {
  href: string;
  title: string;
  description: string;
  active: boolean;
  /** Avance si está en curso; si no, cuándo fue la última. */
  status: string;
}

const launched = (times: number) => (times ? `Lanzada ${times === 1 ? '1 vez' : `${times} veces`}` : 'Aún no se ha lanzado');

async function huntDynamic(): Promise<Dynamic> {
  const [hunt, rounds] = await Promise.all([getAdminHunt(), listHuntRounds()]);
  return {
    href: '/admin/dynamics/hidden-icons',
    title: 'Íconos escondidos',
    description: 'Las clientas buscan un ícono en las fotos y ganan un cupón.',
    active: hunt.enabled,
    status: hunt.enabled ? `${hunt.claimed} de ${hunt.total} cupones entregados` : launched(rounds.length),
  };
}

async function goalDynamic(): Promise<Dynamic> {
  const rounds = await listGoalRounds();
  const active = rounds.find((r) => r.active);
  return {
    href: '/admin/dynamics/shared-goal',
    title: 'Meta entre todas',
    description: 'Las clientas se registran juntas; si llegan a la meta, todas ganan un cupón.',
    active: Boolean(active),
    status: active ? `${active.people.length} de ${active.target} registradas` : launched(rounds.length),
  };
}

async function quizDynamic(): Promise<Dynamic> {
  const rounds = await listQuizRounds();
  const active = rounds.find((r) => r.active);
  return {
    href: '/admin/dynamics/quiz',
    title: '¿Qué joya eres?',
    description: 'Un juego de 4 preguntas con cupón, y un extra para quien comparte su resultado en Instagram.',
    active: Boolean(active),
    status: active ? `${active.people.length} ${active.people.length === 1 ? 'participante' : 'participantes'}` : launched(rounds.length),
  };
}

async function roscaDynamic(): Promise<Dynamic> {
  const rounds = await listRoscaRounds();
  const active = rounds.find((r) => r.active);
  const people = active?.people.length ?? 0;
  return {
    href: '/admin/dynamics/rosca',
    title: 'Rosca de Reyes',
    description: 'Cada clienta parte una rebanada y le toca un descuento al azar. A pocas les sale el monito.',
    active: Boolean(active),
    status: !active ? launched(rounds.length) : active.startsAt > Date.now() ? 'Programada: aún no empieza' : `${people} ${people === 1 ? 'rebanada partida' : 'rebanadas partidas'}`,
  };
}

export const listDynamics = (): Promise<Dynamic[]> => Promise.all([huntDynamic(), goalDynamic(), quizDynamic(), roscaDynamic()]);
