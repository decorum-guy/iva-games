import { connectSeat, createMatch, shiftReason, viewForSeat } from '../core/index';
import { pilotWaypoint } from '../bots/index';
import { TICK_RATE } from '../core/types';
import type { Difficulty, QueuedCommand, Role, RoomId, Seat, ShiftState, ShiftView } from '../core/types';
import type { Language } from './copy';
import { text } from './copy';
export interface Lesson { role: Role; step: number; startedTick: number; stepTick: number; shifted: boolean; selected: boolean; rejected: boolean; shiftsAtStepStart?: number; }
export function practiceRoster(role: Role, teamSize: 2 | 3, difficulty: Difficulty = 'normal'): Seat[] {
  return (['teal', 'amber'] as const).flatMap(team => Array.from({ length: teamSize }, (_, i): Seat => ({
    seatId: team === 'teal' && i === 0 ? 'self' : `${team}-${i}`, displayName: team === 'teal' && i === 0 ? 'Вы / You' : `${team === 'teal' ? 'T' : 'A'}-${i + 1}`,
    team, teamIndex: i, initialRole: i === (team === 'teal' && role === 'pilot' ? 1 : 0) ? 'navigator' : 'pilot', bot: !(team === 'teal' && i === 0), difficulty,
  })));
}
export function createLesson(role: Role): { state: ShiftState; lesson: Lesson } {
  const state = createMatch({ arena: 'foundry', teamSize: 2, rotateRoles: false, difficulty: 'easy' }, practiceRoster(role, 2), 14);
  // Lessons use the production core with explicit, isolated teaching positions.
  state.phase = 'active'; state.phaseEndsAtTick = 54_000; state.roundStartedAtTick = 0;
  for (const seat of state.seats) { seat.bot = false; connectSeat(state, seat.seatId); }
  if (role === 'pilot') {
    Object.assign(state.actors.self, { spaceId: 'A', x: 2.8, z: 0, shieldUntilTick: 0 });
    Object.assign(state.actors['amber-1'], { spaceId: 'O', x: 0, z: 2.5, shieldUntilTick: 0 });
  } else {
    Object.assign(state.actors['teal-1'], { spaceId: 'O', x: 0, z: 0, shieldUntilTick: 0 });
    Object.assign(state.battery, { mode: 'carried', carrierId: 'teal-1', spaceId: 'O' });
    Object.assign(state.actors['amber-1'], { spaceId: 'east', x: 0, z: 0 });
  }
  return { state, lesson: { role, step: 0, startedTick: 0, stepTick: 0, shifted: false, selected: false, rejected: false } };
}
export function lessonCommands(state: ShiftState, lesson: Lesson): QueuedCommand[] {
  const commands: QueuedCommand[] = [];
  if (lesson.role === 'pilot' && lesson.step === 3 && !lesson.shifted && state.tick - lesson.stepTick >= 20) {
    const navigator = state.actors['teal-1'];
    commands.push({ seatId: navigator.seatId, command: { type: 'shift', actionId: 'lesson-ride', roomId: 'O', expectedBoardRevision: state.boardRevision, controllerEpoch: navigator.controllerEpoch, roundId: state.round } });
    lesson.shifted = true;
  }
  if (lesson.role === 'navigator' && lesson.step === 2 && !state.motion) {
    const pilot = state.actors['teal-1'];
    // Follow the shared cover geometry to the west exit with ordinary pilot input.
    const waypoint = pilotWaypoint(viewForSeat(state, pilot.seatId), pilot, { spaceId: 'F', x: 0, z: 0 });
    const dx = waypoint.x - pilot.x, dz = waypoint.z - pilot.z, length = Math.hypot(dx, dz);
    commands.push({ seatId: pilot.seatId, command: { type: 'input', seq: pilot.lastAcceptedSeq + 1, controllerEpoch: pilot.controllerEpoch, roundId: state.round, moveX: length > 0.05 ? dx / length : 0, moveZ: length > 0.05 ? dz / length : 0, aim: Math.atan2(dz, dx), fireHeld: false } });
  }
  return commands;
}
export function advanceLesson(state: ShiftState, lesson: Lesson): void {
  const actor = state.actors.self;
  let next = false;
  if (lesson.role === 'pilot') {
    if (lesson.step === 0 && actor.spaceId === 'O') next = true;
    if (lesson.step === 1 && state.stats.self.hits >= 3) next = true;
    if (lesson.step === 2 && state.battery.carrierId === 'self') next = true;
    if (lesson.step === 3 && lesson.shifted && !state.motion && state.board[7] === 'O') next = true;
    if (lesson.step === 4 && state.stats.self.deliveries > 0) next = true;
  } else {
    // A selection can become stale after a detour or be accepted on the same tick as a slide.
    if (lesson.step === 0 && ((lesson.selected && !shiftReason(state, actor.team, 'O')) || state.stats.self.allyTransfers > 0)) next = true;
    if (lesson.step === 1 && state.stats.self.allyTransfers >= 1 && !state.motion) next = true;
    if (lesson.step === 2 && state.actors['teal-1'].spaceId !== 'O') next = true;
    if (lesson.step === 3 && state.stats.self.shifts > (lesson.shiftsAtStepStart ?? 1) && !state.motion) next = true;
    if (lesson.step === 4 && lesson.rejected) next = true;
  }
  if (next) {
    lesson.step++; lesson.stepTick = state.tick; lesson.shiftsAtStepStart = state.stats.self.shifts;
    // Keep the target safely down after the shooting exercise. It is a lesson target.
    if (lesson.role === 'pilot' && lesson.step === 2) state.actors['amber-1'].respawnAtTick = 54_000;
  }
}
// Moving the shaft towards O takes at most four slides, even after several detours.
// Use only the local player's visible options. The core owns timing and legality.
export function rescueRoom(view: ShiftView): RoomId | undefined {
  const pilot = view.board.indexOf('O');
  const distance = (pos: number) => Math.abs(pos % 3 - pilot % 3) + Math.abs(Math.floor(pos / 3) - Math.floor(pilot / 3));
  return view.shiftOptions.filter(o => o.allowed)
    .sort((a, b) => distance(view.board.indexOf(a.roomId)) - distance(view.board.indexOf(b.roomId))
      || Number(view.previousMotion?.roomId === b.roomId) - Number(view.previousMotion?.roomId === a.roomId))[0]?.roomId;
}

export function lessonCopy(lang: Language, lesson: Lesson, interactKey = 'E', view?: ShiftView, selected?: RoomId | null, touch = false) {
  const say = (title: string, enTitle: string, body: string, enBody: string, hint?: RoomId) =>
    ({ title: text(lang, title, enTitle), body: text(lang, body, enBody), hint });
  const step = lesson.step;
  if (lesson.role === 'pilot') {
    switch (step) {
      case 0: return say('Доставьте батарею к своим воротам', 'Bring the battery home',
        touch ? 'Левым стиком ведите дрон вправо через светлый проём.' : 'Летите вправо через светлый проём. Движение — WASD или стрелки.',
        touch ? 'Push the left stick right to fly through the lit doorway.' : 'Fly right through the lit doorway with WASD or the arrow keys.');
      case 1: return say('Путь к батарее перекрыт', 'Clear the way',
        touch ? 'Обойдите тумбу снизу. Правым стиком наведитесь на янтарный дрон и держите ⊕.' : 'Обойдите тумбу снизу. Наведите мышь на янтарный дрон и удерживайте огонь до трёх попаданий.',
        touch ? 'Go below the block. Aim at the amber drone with the right stick and hold ⊕.' : 'Go below the block. Aim at the amber drone with the mouse and hold fire for three hits.');
      case 2: return say('Заберите батарею', 'Collect the battery',
        `Подлетите к батарее в центре O и нажмите ${touch ? 'ϟ' : interactKey}.`,
        `Fly to the battery in the middle of O and press ${touch ? 'ϟ' : interactKey}.`);
      case 3: return say('Штурман везёт вас', 'Your room is moving', 'Двери откроются, когда комната встанет на место.', 'The doors will open when the room docks.');
      case 4: return view?.battery.mode !== 'carried'
        ? say('Батарея выпала', 'Battery dropped', `Вернитесь за ней и нажмите ${touch ? 'ϟ' : interactKey}.`, `Collect it again with ${touch ? 'ϟ' : interactKey}.`)
        : say('Ворота слева', 'Head left', 'Летите через F и задержитесь на бирюзовой площадке, пока кольцо не замкнётся.', 'Fly through F and stay on the teal pad until the ring closes.');
      default: return say('Батарея доставлена', 'Delivery complete', 'Теперь попробуйте перевезти пилота за штурмана.', 'Try moving a room with a pilot inside as the navigator.');
    }
  }

  if (step < 5 && view?.motion) return say('Комната едет', 'Room moving', 'Следите за дверями. Сейчас откроются новые проходы.', 'Watch the doors as the new routes open.');
  if (step < 2 && view) {
    const hint = rescueRoom(view);
    if (!hint) return say('Привод заряжается', 'Drive recharging', 'Нужна свободная шахта рядом с O. Рассмотрите план.', 'Find a way to bring the empty shaft next to O.');
    if (hint !== 'O') return say('Подведите шахту к пилоту', 'Bring the shaft closer',
      selected === hint ? `Сдвиньте ${hint}. Шахта станет на шаг ближе к O.` : `У O нет свободной стороны. Выберите ${hint}, чтобы приблизить шахту.`,
      selected === hint ? `Slide ${hint} to move the shaft one step closer to O.` : `O cannot move yet. Select ${hint} to bring the shaft closer.`, hint);
    if (step === 0 && !selected && view.tick - lesson.stepTick < 6 * TICK_RATE && view.battery.carrierId === 'teal-1')
      return say('Подвезите пилота к воротам', 'Bring the pilot home',
        'Напарник забрал батарею. Выберите комнату, в которой он летит.',
        'Your pilot has the battery. Select the room carrying your pilot.');
    if (step === 0 || selected !== 'O') return say('Подвезите пилота к воротам', 'Bring the pilot home', 'Ваш пилот в O. Выберите её на плане, чтобы увидеть, куда он поедет.', 'Your pilot is in O. Select it to see where the room will go.', 'O');
    return say('Перевезите пилота', 'Carry your pilot', touch ? 'Нажмите «Сдвинуть». Пилот поедет вместе с комнатой.' : 'Нажмите «Сдвинуть» или Enter. Пилот поедет вместе с комнатой.', touch ? 'Tap Shift room to take the pilot along.' : 'Press Shift room or Enter to take the pilot along.', 'O');
  }
  if (step === 2) return say('Путь открыт', 'The way is clear', 'Пилот летит к выходу. Посмотрите, какая комната теперь рядом с шахтой.', 'Your pilot is leaving. Which rooms now border the shaft?');
  if (step < 5 && view && view.cooldownUntilTick[view.self.team] > view.tick)
    return say('Привод заряжается', 'Drive recharging', 'После каждого сдвига есть шесть секунд на выбор следующего хода.', 'You have six seconds between moves to plan the next one.');
  if (step === 3) return say('Откройте второй путь', 'Open another route', 'Выберите любую комнату у шахты и сдвиньте её.', 'Pick any room beside the shaft and slide it.');
  if (step === 4) return say('Какая комната останется на месте?', 'Which room is stuck?', 'Выберите комнату, которая не касается шахты стороной.', 'Select a room that shares no edge with the shaft.');
  return say('Пилот выбрался', 'Pilot safe', 'В матче дождитесь, пока напарник войдёт в комнату, и увезите его вместе с батареей.', 'In a match, wait until your teammate is inside to move them with the battery.');
}
export const lessonView = (state: ShiftState) => viewForSeat(state, 'self');
