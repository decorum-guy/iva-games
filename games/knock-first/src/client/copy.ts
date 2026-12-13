import type { Difficulty, Locale, PlayerView, PublicBattery, RouteId } from '../core/types';
export const copy = (lang: Locale, ru: string, en: string): string => lang === 'ru' ? ru : en;
export function formatMissionTime(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.ceil(Math.max(0, seconds)) : 0;
  return `${Math.floor(whole / 60).toString().padStart(2, '0')}:${(whole % 60).toString().padStart(2, '0')}`;
}
export const KNOCK_ACTION_COPY: Record<PlayerView['knockKind'], [string, string]> = {
  resonator: ['Ударить по трубе', 'Strike the pipe'], knock: ['Постучать', 'Knock'],
  click: ['Щелчок', 'Click'], call: ['Позвать', 'Call'],
};
export const CARRY_FEEDBACK: Record<NonNullable<PublicBattery['obstruction']>, [string, string]> = {
  opposed: ['В одну сторону', 'Move in the same direction'],
  angle: ['Двигайтесь вместе', 'Move together'],
  blocked: ['Не проходит угол', 'Cargo is blocked'],
};
export const ROUTE_COPY: Record<RouteId, { name: [string, string]; note: [string, string]; detail: [string, string] }> = {
  archive: { name: ['Затопленный архив', 'Flooded Archive'], note: ['Тихие полки · мокрая галерея', 'Quiet shelves · wet gallery'], detail: ['Два пути к батареям. Вода выдаёт каждый шаг.', 'Two paths to the batteries. Water gives away every step.'] },
  pump: { name: ['Насосный узел', 'Pump Station'], note: ['Верхние площадки · запасной выход', 'Upper landings · alternate exit'], detail: ['Поднимитесь над насосами. Откройте короткий путь домой.', 'Climb above the pumps. Open a shorter route home.'] },
  relay: { name: ['Релейное крыло', 'Relay Wing'], note: ['Смотровой помост · звуковой канал', 'Observation deck · sound duct'], detail: ['Разведите пути шума и груза. Следите за вентиляцией.', 'Separate sound from cargo. Watch the ventilation.'] },
};
export const DIFFICULTY_COPY: Record<Difficulty, [string, string]> = { calm: ['Спокойно', 'Calm'], normal: ['Обычная', 'Normal'], tense: ['Напряжённо', 'Tense'] };
export const BOT_NAMES = ['Кедр', 'Сова', 'Маяк', 'Лён', 'Север'];
export const BOT_NAMES_EN = ['Cedar', 'Owl', 'Beacon', 'Linen', 'North'];
export const crewName = (member: { kind: 'human' | 'bot'; seatIndex: number; name: string }, language: Locale): string =>
  member.kind === 'bot' ? (language === 'ru' ? BOT_NAMES : BOT_NAMES_EN)[member.seatIndex] ?? member.name : member.name;
export const label = (tuple: readonly [string, string], lang: Locale): string => tuple[lang === 'ru' ? 0 : 1];
const notices: Record<string, [string, string]> = {
  NETWORK: ['Нет связи. Возвращаемся в вылазку…', 'Connection lost. Returning to the mission…'],
  BUSY: ['Дождитесь действия', 'Wait for the action'],
  STALE_CONTROLLER: ['Управление в другом окне', 'Control is in another window'],
  STALE_REVISION: ['Ситуация изменилась. Попробуйте ещё раз', 'Something changed. Try again'],
  INVALID_INPUT: ['Проверьте управление', 'Check your controls'],
  OUT_OF_RANGE: ['Подойдите ближе', 'Move closer'],
  TOO_FAR: ['Подойдите ближе', 'Move closer'],
  COOLDOWN: ['Дайте эху затихнуть', 'Let the echo fade'],
  HANDS_BUSY: ['Руки заняты. Можно позвать напарника', 'Hands full. You can call your partner'],
  NOT_VISIBLE: ['Нужна прямая видимость', 'You need a clear view'],
  BLOCKED: ['Проём занят', 'The doorway is blocked'],
  DOOR_BLOCKED: ['Проём занят. Закрытие отменено', 'Doorway occupied. Closing cancelled'],
  OPPOSING: ['В одну сторону', 'Move in the same direction'],
  NO_TIMER: ['Возьмите таймер у шкафа в лифте', 'Pick up a timer from the lift cabinet'],
  MATCH_FINISHED: ['Вылазка завершена', 'The mission has ended'],
  FORBIDDEN: ['Это действие сейчас недоступно', 'This action is unavailable'],
  INCOMPATIBLE_VERSION: ['Игра обновилась. Перезагрузите страницу', 'The game has updated. Reload the page'],
  MATCH_CHANGED: ['Началась новая вылазка. Откройте комнату заново', 'A new mission has started. Reopen the room'],
  MATCH_OWNED: ['Сервер восстанавливает вылазку. Подождите', 'The server is restoring the mission. Please wait'],
  STALE_ENTITY: ['Напарник уже изменил предмет. Попробуйте снова', 'Your partner has changed this object. Try again'],
  KNOCK_COOLDOWN: ['Дайте эху затихнуть', 'Let the echo fade'],
  HANDLE_TAKEN: ['Эту рукоять держит напарник', 'Your partner is holding this handle'],
  HANDLE_BLOCKED: ['У рукояти тесно. Подойдите с другой стороны', 'The handle is obstructed. Approach from the other side'],
  DOOR_MOVING: ['Дождитесь двери', 'Wait for the door'],
  NO_BATTERY: ['Сначала возьмите батарею за рукоять', 'Take a battery handle first'],
  SOCKET_FULL: ['Это гнездо уже занято', 'This socket is already occupied'],
  ALREADY_HAVE_TIMER: ['У вас уже есть таймер', 'You already have a timer'],
  CABINET_EMPTY: ['Оба таймера уже взяли', 'Both timers have been taken'],
  NOTHING_NEARBY: ['Подойдите к двери, рукояти или напарнику', 'Approach a door, handle, or teammate'],
  NOT_IN_REACH: ['Подойдите к поверхности ближе', 'Move closer to the surface'],
  NOT_ACTIVE: ['Дождитесь помощи или возврата в лифт', 'Wait for help or a return to the lift'],
  RETURNING: ['Маяк возвращает вас в лифт', 'The beacon is returning you to the lift'],
  NOT_DISCOVERED: ['Сначала осмотрите этот участок', 'Explore this area first'],
  MARK_LIMIT: ['Три метки за десять секунд. Подождите немного', 'Three marks per ten seconds. Wait a moment'],
  NOT_PRACTICE: ['Сетевая вылазка продолжается, пока открыто меню', 'The online mission continues while the menu is open'],
  NEW_MATCH_REQUIRED: ['Повторите урок через новую смену', 'Restart the lesson with another shift'],
  MISSION_FINISHED: ['Вылазка завершена', 'The mission has ended'],
  COMMAND_RATE: ['Слишком много действий сразу. Подождите', 'Too many actions at once. Please wait'],
  RATE_LIMITED: ['Слишком много действий сразу. Подождите', 'Too many actions at once. Please wait'],
  LIVE_SCOPE_MISMATCH: ['Соединение изменилось. Откройте комнату заново', 'The session has changed. Reopen the room'],
  GAME_TIMEOUT: ['Сервер не отвечает. Восстанавливаем связь', 'The server is not responding. Reconnecting'],
  CLOSED: ['', ''],
};
export function noticeText(code: string, lang: Locale): string { return label(notices[code.toUpperCase()] ?? ['Действие сейчас недоступно', 'That action is unavailable right now'], lang); }
export const PROMPTS: Record<string, [string, string]> = {
  door: ['Открыть / закрыть дверь', 'Open / close door'], takeHandle: ['Взять рукоять', 'Take the handle'],
  drop: ['Отпустить рукоять', 'Release the handle'], install: ['Установить батарею', 'Install the battery'],
  revive: ['Помочь напарнику', 'Help your partner'], takeTimer: ['Взять шумовой таймер', 'Take a noise timer'], none: ['Осмотритесь', 'Look around'],
};
export const TUTORIAL_COPY: [string, string, string, string][] = [
  ['Верните питание лифту', 'Power the lift', 'Батареи нужны лифту. E или пробел — начать безопасную практику.', 'The lift needs batteries. E or Space — start a safe practice.'],
  ['Двигайтесь тихо', 'Move quietly', 'Слушатель идёт на шум. Зажмите C и двигайтесь клавишей W.', 'Noise attracts the Listener. Hold C and move with W.'],
  ['Проявите путь звуком', 'Reveal the way with sound', 'Наведите прицел на круг и нажмите Q. Эхо показывает путь, шум привлекает Слушателя.', 'Aim at the round boss and press Q. Echo reveals the way; noise attracts the Listener.'],
  ['Откройте дверь', 'Open the door', 'Подойдите к двери и нажмите E.', 'Approach the door and press E.'],
  ['Найдите батарею', 'Find the battery', 'Идите через открытую дверь к батарее. Стрелка покажет путь.', 'Walk through the open door to the battery. Follow the arrow.'],
  ['Возьмите батарею вдвоём', 'Carry together', 'E — взять рукоять. G → «Возьми ручку».', 'E — take a handle. G → Take the handle.'],
  ['Положите батарею', 'Put the battery down', 'Вдвоём быстрее и тише. E — отпустить свою рукоять.', 'Two carriers move faster and quieter. E — release your handle.'],
  ['Поднимите напарника', 'Help your partner up', 'В вылазке его может сбить Слушатель. Рядом с ботом держите E две секунды.', 'The Listener can knock a teammate down. Stand beside the bot and hold E for two seconds.'],
  ['Попробуйте стук по стене', 'Try knocking on a wall', 'Подойдите к стене и нажмите Q. Это эхо слабее, чем от трубы.', 'Approach a wall and press Q. Its echo is weaker than a pipe strike.'],
  ['Сравните с трубой', 'Compare with the pipe', 'Q по трубе проявляет больше пути, но слышен дальше.', 'Q on the pipe reveals more of the way, but carries farther.'],
  ['Запитайте лифт', 'Power the lift', 'Принесите батарею в лифт. У гнезда удерживайте E.', 'Bring a battery to the lift. Hold E beside a socket.'],
];

/** New courses replace the redundant pipe repeat with a real battery delivery. */
export function lessonCopy(view: PlayerView, snag = false): [string, string, string, string] {
  const course = view.tutorial, step = course?.step ?? 0;
  const { prompt, knockKind, self } = view;
  if (step === 2 || step === 9) {
    if (self.knockReadyIn > 0) return ['Прислушайтесь', 'Listen', 'Дождитесь следующего удара. Посмотрите, где гаснет эхо.', 'Wait for the next strike. Watch where the echo fades.'];
    if (knockKind === 'resonator') return ['Ударьте по трубе', 'Strike the pipe', 'Следите за эхом. Удар по трубе проявит коридор.', 'Press Q. Watch the echo reveal the corridor.'];
    return ['Найдите трубу', 'Find the pipe', 'Подойдите к круглой метке. Наведите прицел, пока не появится «Ударить по трубе».', 'Approach the round mark. Aim until you see “Strike the pipe”.'];
  }
  if (step === 3) {
    if (prompt.label === 'doorMoving') return ['Дверь движется', 'Door moving', 'Дайте ей открыться.', 'Wait for the door to open.'];
    if (prompt.type === 'door' && prompt.label === 'openDoor')
      return ['Откройте дверь', 'Open the door', 'Запомните путь обратно. По нему понесёте батарею.', 'Press E. Remember the way back to the lift.'];
    return ['Подойдите к двери', 'Approach the door', 'Встаньте перед серединой двери. У края проёма до ручки не дотянуться.', 'Stand in front of the centre of the door to reach the handle.'];
  }
  if (step === 4 && prompt.label === 'openDoor') return ['Дверь закрыта', 'Door closed', 'Нажмите E и пройдите внутрь.', 'Press E and walk through.'];
  if ((step === 5 || step === 10) && !self.carrying && prompt.type !== 'takeHandle') {
    if (!view.batteries.some(b => !b.installed))
      return ['Найдите батарею', 'Find the battery', 'Нажмите Q для щелчка или стука по стене. Эхо покажет очертания груза.', 'Click or knock on a wall. The echo will reveal the load.'];
    return ['Подойдите к торцу', 'Approach the end', 'Рукояти на коротких сторонах батареи. Подойдите к свободной.', 'Walk up to a free handle on either short end of the battery.'];
  }
  if (step === 7 && prompt.type !== 'revive') return ['Помогите напарнику', 'Reach your partner', 'Обойдите батарею и встаньте рядом с напарником.', 'Walk around the battery and stand next to your partner.'];
  if (step === 8 && (knockKind !== 'knock' || self.knockReadyIn > 0)) return ['Найдите стену', 'Find a wall', 'Подойдите вплотную. Наведите прицел на стену, пока не появится «Постучать».', 'Move closer. Aim at the wall until “Knock” appears.'];
  const carried = view.batteries.find(b => b.id === self.carrying);
  const caught = step === 10 && prompt.type !== 'install' && carried && (snag || carried.obstruction === 'blocked');
  if (caught && self.zoneId === 'L')
    return ['Освободите проход', 'Clear the obstruction', 'Оттяните батарею от стены. За трубой можно повернуть к свободному гнезду.', 'Pull the battery clear of the wall. Turn towards a free socket once past the pipe.'];
  if (caught)
    return ['Груз зацепился', 'Load caught', 'Вернитесь на два шага. Выровняйте батарею по центру прохода и попробуйте снова.', 'Back up two steps. Line the battery up with the middle of the opening and try again.'];
  if (step === 10 && self.carrying && prompt.type !== 'install') return ['Вернитесь в лифт', 'Return to the lift', 'Подтащите саму батарею к гнезду. Держите рукоять до появления команды установки.', 'Drag the battery itself up to the socket. Keep holding it until you can install it.'];
  if (step === 5 && course?.soloDistance !== undefined) {
    if (!view.self.carrying) return ['Возьмите рукоять', 'Take a handle', 'E — взять батарею. Её можно волочить одному.', 'E — take the battery. You can drag it alone.'];
    if (course.soloDistance < 1.5) return ['Попробуйте тащить одному', 'Try dragging alone', 'Удерживайте S и протащите батарею пару шагов.', 'Hold S and drag the battery a few steps.'];
    if (!course.helpRequested) return ['Позовите напарника', 'Call your partner', 'G, затем 4 — «Возьми ручку». Напарник подойдёт к свободной рукояти.', 'G, then 4 — Take the handle. Your partner will take the free handle.'];
    return ['Дождитесь второй рукояти', 'Wait for the other grip', 'Напарник подходит. Когда он возьмётся, нести станет быстрее.', 'Your partner is coming. Once they take the other grip, carrying is faster.'];
  }
  if (step === 10 && !view.self.carrying) return ['Возьмите батарею для лифта', 'Take a battery for the lift', 'E — взять рукоять. Можно тянуть одному или позвать напарника через G.', 'E — take a handle. Drag alone or call your partner with G.'];
  return TUTORIAL_COPY[Math.min(step, TUTORIAL_COPY.length - 1)];
}
