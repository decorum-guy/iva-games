import manifest from '../public/knock-first/audio/manifest.json';

export const GROUPS = [
  { id: 'steps', title: 'Шаги' }, { id: 'contact', title: 'Стук и двери' },
  { id: 'equipment', title: 'Батарея и снаряжение' }, { id: 'listener', title: 'Слушатель' },
  { id: 'events', title: 'События игры' }, { id: 'ambience', title: 'Фон помещений' },
] as const;
type Group = typeof GROUPS[number]['id'];
const names: Record<string, [string, string, Group]> = {
  'foot-concrete': ['Шаг по бетону', 'Сухой пол', 'steps'], 'foot-metal': ['Шаг по металлу', 'Стальная площадка', 'steps'],
  'foot-water': ['Шаг по воде', 'Мокрый пол', 'steps'], 'listener-step': ['Шаг Слушателя', 'Тяжёлый шаг противника', 'listener'],
  knock: ['Стук по стене', 'Удар ручным инструментом', 'contact'], resonator: ['Удар по трубе', 'Металлический звон и затухание', 'contact'],
  click: ['Щелчок', 'Короткий сигнал рядом с собой', 'contact'], door: ['Дверь', 'Механизм и защёлка', 'contact'],
  'door-push': ['Давление на дверь', 'Тяжёлая дверь под напором', 'contact'],
  drag: ['Волочение батареи', 'Корпус скребёт по полу', 'equipment'], carry: ['Переноска вдвоём', 'Одежда и рукояти под нагрузкой', 'equipment'],
  stop: ['Груз качнулся', 'Небольшой сдвиг корпуса', 'equipment'], drop: ['Батарея на полу', 'Тяжёлый контакт и дребезг', 'equipment'],
  timer: ['Шумовой таймер', 'Механическое отвлечение', 'equipment'], 'timer-arm': ['Включение таймера', 'Подготовка отвлечения', 'equipment'],
  call: ['Зов напарника', 'Короткое «эй»', 'equipment'], chase: ['Погоня', 'Быстрые тяжёлые шаги', 'listener'],
  'chase-end': ['Конец погони', 'Движение одежды после бега', 'listener'],
  'ui-start': ['Начало вылазки', 'Подтверждение спуска', 'events'], 'ui-warning': ['Мало времени', 'Предупреждающий звонок', 'events'],
  'ui-battery': ['Первая батарея', 'Груз установлен в гнездо', 'events'], 'ui-battery-2': ['Лифт запитан', 'Установлена вторая батарея', 'events'],
  'ui-revive': ['Помощь напарнику', 'Участник поднят', 'events'], 'ui-down': ['Игрок сбит', 'Падение и одежда', 'events'],
  'ui-lift': ['Успешный выход', 'Лифт уезжает с командой', 'events'], 'ui-defeat': ['Поражение', 'Вылазка прервана', 'events'],
  'ui-grab': ['Взятие рукояти', 'Собственные руки берутся за груз', 'events'], 'ui-ready': ['Готовность', 'Подтверждение перед спуском', 'events'],
  'ambience-archive': ['Фон архива', 'Далёкая вентиляция и вода', 'ambience'], 'ambience-pump': ['Фон насосной', 'Механизмы и вода', 'ambience'],
  'ambience-relay': ['Фон релейного крыла', 'Вентиляция и гул оборудования', 'ambience'],
};
export interface Track { file: string; title: string; detail: string; group: Group; duration: number; loop: boolean }
export const TRACKS: Track[] = manifest.files.map(file => {
  const stem = file.file.replace(/\.wav$/, ''), variant = /-(\d+)$/.exec(stem);
  const key = names[stem] ? stem : stem.replace(/-\d+$/, ''), info = names[key];
  return { file: file.file, title: (info?.[0] ?? stem) + (variant && !names[stem] ? ` · ${variant[1]}` : ''),
    detail: info?.[1] ?? file.purpose, group: info?.[2] ?? 'events', duration: file.durationSeconds,
    loop: Object.values(manifest.sounds).some(sound => sound.loop && (sound.files as string[]).includes(file.file)) };
}).sort((a, b) => GROUPS.findIndex(g => g.id === a.group) - GROUPS.findIndex(g => g.id === b.group) || a.file.localeCompare(b.file, 'ru', { numeric: true }));
