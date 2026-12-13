import { distance, localPoint, V, worldPoint } from '../core/math';
import type { InteractionView, SocketView, TyagaView } from '../core/types';

type Copy = { ru: string; en: string };
type Guidance = { helperId?: string; command?: InteractionView; text: Copy; targetId: string; grip?: SocketView; approach?: { arrow: string; metres: string } };

export function carryLesson(view: TyagaView): Guidance | undefined {
  const lesson = view.tutorial;
  if (!lesson || lesson.completed || !lesson.targetId || ![1, 2, 3].includes(lesson.step)) return;
  const { targetId, step } = lesson;
  const player = view.participants.find(p => p.participantId === view.participantId);
  if (!player || player.controlling) return;
  if (player.holding && player.holding !== targetId) {
    return {
      targetId: player.holding,
      command: view.interactions.find(i => i.action.type === 'release'),
      text: { ru: 'Опустите груз и отпустите его. Понадобятся обе руки.', en: 'Lower the load and release it. You need both hands free.' },
    };
  }
  if (step === 3) return;
  if (player.holding) {
    const paired = view.participants.some(p => p !== player && p.holding === targetId);
    const command = view.interactions.find(i => i.action.type === 'release');
    if (step === 1) return { targetId, command,
      text: { ru: 'Поднимите балку (X или ↑) и перенесите её на метр.', en: 'Lift the beam (X or ↑) and carry it one metre.' } };
    if (paired) return { targetId, command,
      text: { ru: 'Напарник держит второй край. Поднимите настил (X или ↑) и пройдите вместе пару шагов.', en: 'Both sides are held. Lift (X or ↑) and walk a few steps together.' } };
    const bot = view.participants.find(p => p.controller === 'bot' && p !== player);
    if (!bot) return { targetId, command,
      text: { ru: 'Попросите напарника взяться за ручку на другой стороне.', en: 'Ask your partner to take the handle on the other side.' } };
    if (bot.task?.kind === 'carry' && bot.task.targetId === targetId && ['accepted', 'working', 'following', 'holding'].includes(bot.task.status)) {
      return { targetId, command, text: { ru: 'Держите настил. Напарник идёт к свободной ручке.', en: 'Hold still. Your partner is heading for the other handle.' } };
    }
    return { targetId, command, helperId: bot.participantId,
      text: { ru: 'Одному тяжело. Позовите напарника к другой ручке.', en: 'Too heavy to lift alone. Call your partner to the other handle.' } };
  }
  const command = view.interactions.find(i => i.action.type === 'grab' && i.action.itemId === targetId);
  const target = view.entities.find(e => e.id === targetId);
  const actor = view.entities.find(e => e.id === player.entityId);
  const free = target?.sockets.filter(s => s.role === 'handle' && !s.occupiedBy) ?? [];
  let grip = free.find(s => command?.action.type === 'grab' && command.action.handleId === s.id)
    ?? (actor && free.sort((a, b) => distance(a.world, actor.position) - distance(b.world, actor.position))[0]);
  const text = command?.enabled
    ? step === 1
      ? { ru: 'Ручка рядом. Возьмите балку.', en: 'The handle is in reach. Grab the beam.' }
      : { ru: 'Возьмитесь за этот край настила.', en: 'Take this side of the deck.' }
    : step === 1
      ? { ru: 'Подойдите к жёлтой метке в середине балки.', en: 'Walk to the yellow mark in the middle of the beam.' }
      : { ru: 'Подойдите к жёлтой метке на длинной стороне настила.', en: 'Walk to the yellow mark on the long side of the deck.' };
  if (!target || !grip || !actor || command?.enabled) return { targetId, text, command, grip };
  // The direct path from an end goes through the collider. Turn the corner first,
  // working in the object's frame so that a dropped or rotated load still works.
  const local = localPoint(target.position, target.rotation, actor.position);
  const end = target.size.x / 2;
  const edge = target.size.z / 2;
  const corner = (handle: SocketView) => worldPoint(target.position, target.rotation,
    V(Math.sign(local.x) * (end + .45), 0, Math.sign(handle.local.z) * (edge + .85)));
  const blocked = (handle: SocketView) => {
    const point = corner(handle);
    return view.entities.some(e => {
      if (!e.active || e.id === targetId || (e.kind !== 'beam' && e.kind !== 'deck')) return false;
      const p = localPoint(e.position, e.rotation, point);
      return Math.abs(p.x) < e.size.x / 2 + .4 && Math.abs(p.z) < e.size.z / 2 + .4 && Math.abs(p.y) < 1;
    });
  };
  const turn = Math.abs(local.x) >= end && local.z * Math.sign(grip.local.z) < edge + .38;
  // The deck starts next to the beam. The nearest corner can be inside it.
  if (turn && blocked(grip)) grip = free.find(handle => !blocked(handle)) ?? grip;
  const aim = turn ? corner(grip) : grip.world;
  const hint = turn
    ? { ru: 'Обойдите угол по стрелке. Ручка отмечена жёлтым.', en: 'Follow the arrow around the end. Look for the yellow handle.' }
    : text;
  // Project world space onto the same isometric axes as the movement stick.
  const dx = aim.x - actor.position.x, dz = aim.z - actor.position.z;
  const angle = Math.atan2(dx + dz, dx - dz);
  const arrow = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  const metres = Math.hypot(grip.world.x - actor.position.x, grip.world.z - actor.position.z).toFixed(1);
  return { targetId, command, grip, text: hint, approach: { arrow, metres } };
}
