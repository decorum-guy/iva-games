/** Cut-paper signs echo the three roof silhouettes. No external icon font. */
export type Language = 'ru' | 'en';
export const tr = (lang: Language) => (ru: string, en: string) => lang === 'ru' ? ru : en;
export function quantity(lang:Language,n:number,kind:'house'|'set'){
  if(lang==='en')return n+' '+kind+(n===1?'':'s');
  const forms=kind==='house'?['дом','дома','домов']:['тройка','тройки','троек'];
  const last=n%10,teens=n%100>=11&&n%100<=14;
  return n+' '+forms[teens?2:last===1?0:last>=2&&last<=4?1:2];
}
export const colors = ['#ee4027', '#145fdf', '#038345', '#b334ce'];
export const flags = ['M4 3H28L20 12L28 21H4Z', 'M4 3L29 12L4 22Z', 'M4 3H27V13Q25 23 14 26L4 20Z', 'M4 3H29L22 10L28 16L20 18L15 25L4 21Z'];
export function banner(i: number) {
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 30V2" stroke="currentColor" stroke-width="3"/><path d="' + flags[i] + '" fill="' + colors[i] + '" stroke="#fff1bc" stroke-width="1.4"/><path d="M10 7L15 12L10 17L6 12Z" fill="#ffefb5"/></svg>';
}
export const icons = {
  crown:'<path d="M4 10L10 15L16 5L22 15L28 10L25 24H7Z" fill="#ffc34e" stroke="#7e3b18" stroke-width="2"/><path d="M7 23H25V27H7Z" fill="#ffdd6e" stroke="#853a18" stroke-width="1.8"/><path d="M16 12L19 17L16 21L13 17Z" fill="#d53a34"/><path d="M7 14L10 20L11 17Z" fill="#fff5a2"/><g fill="#ffdf61" stroke="#853a18" stroke-width="1.5"><circle cx="4" cy="9" r="2.4"/><circle cx="28" cy="9" r="2.4"/><circle cx="16" cy="5" r="2.4"/></g>',
  coin:'<circle cx="16" cy="17" r="13" fill="#c36b21" stroke="#843e1c" stroke-width="1.5"/><circle cx="16" cy="15" r="12.5" fill="#ffca43" stroke="#fff09f" stroke-width="2"/><circle cx="16" cy="15" r="9" fill="#f3a133" stroke="#c57826" stroke-width="1.4"/><path d="M16 6Q16 14 24 15Q16 16 16 24Q16 16 8 15Q16 14 16 6" fill="#fff8b6"/>',
  bakery:'<path d="M8 16C-6 7 11 0 16 13C21 0 38 7 24 16L17 24Q13 28 8 23Q3 18 9 15Q14 12 23 15Q29 18 24 23Q19 27 15 24Z" fill="none" stroke="#873824" stroke-width="6"/><path d="M8 16C-6 7 11 0 16 13C21 0 38 7 24 16L17 24Q13 28 8 23Q3 18 9 15Q14 12 23 15Q29 18 24 23Q19 27 15 24Z" fill="none" stroke="#f59d36" stroke-width="3.1"/><path d="M6 8L9 7M22 8L25 8M9 22L11 24M22 20L24 19" stroke="#fff1bc" stroke-width="2"/>',
  mill:'<g fill="#a2e8c8" stroke="#135053" stroke-width="1.7"><path d="M15 16L2 8L8 2L17 15ZM16 15L24 2L30 8L17 17ZM17 16L30 24L24 30L15 17ZM16 17L8 30L2 24L15 15Z"/></g><path d="M5 5L27 27M27 5L5 27" stroke="#237874" stroke-width="1.6"/><circle cx="16" cy="16" r="4" fill="#ffb432" stroke="#90471c" stroke-width="2"/>',
  stars:'<path d="M18 2A14 14 0 1 0 30 21Q10 26 18 2Z" fill="#6758b1" stroke="#342e68" stroke-width="1.8"/><path d="M23 3L25 9L30 11L25 13L23 19L21 13L16 11L21 9Z" fill="#ffc542" stroke="#c57318" stroke-width="1.4"/><path d="M9 13L11 17L9 21L7 17Z" fill="#fff4af"/>',
  pause:'<rect x="7" y="5" width="6" height="22" rx="2"/><rect x="19" y="5" width="6" height="22" rx="2"/>',
  sound:'<path d="M3 11H9L16 5V27L9 21H3Z"/><path d="M20 10Q26 16 20 22M24 5Q35 16 24 27" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  mute:'<path d="M2 11H8L15 5V27L8 21H2Z"/><path d="M20 11L29 21M20 21L29 11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  gate:'<path d="M4 28V4H9V8H13V4H19V8H23V4H28V28H21V20A5 5 0 0 0 11 20V28Z" stroke="#733b26" stroke-width="1.8" fill="#ffc852"/>',
  turn:'<path d="M4 13A12 12 0 0 1 26 9M28 19A12 12 0 0 1 6 23" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M29 3V14L18 11ZM3 29V18L14 21Z"/>',
  check:'<path d="M4 15L13 24L28 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>',
  close:'<path d="M6 6L26 26M6 26L26 6" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>',
  lock:'<path d="M8 13V9A8 8 0 0 1 24 9V13" fill="none" stroke="currentColor" stroke-width="3"/><path d="M5 12H27V29H5Z"/><circle cx="16" cy="20" r="3" fill="#56352a"/>',
  play:'<path d="M7 3L29 16L7 29Z"/>',
  map:'<path d="M3 8L12 3L21 8L29 3V24L21 29L12 24L3 29Z" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M12 3V24M21 8V29" stroke="currentColor" stroke-width="2.3"/>',
} as const;
export type Icon = keyof typeof icons;
export function icon(name: Icon) {
  return '<svg viewBox="0 0 32 32" fill="currentColor" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
}
export const families: Icon[] = ['bakery', 'mill', 'stars'];
export function words(lang: Language) {
  const t = tr(lang);
  return {
    places: lang === 'ru' ? ['Яблочные берега','Сливовые острова','Абрикосовый край']
      : ['Apple Banks','Plum Islands','Apricot Vale'],
    titles: lang === 'ru' ? ['Воскресный рынок','Прилив варенья','Ветряная ярмарка','Ночь фонарей','Королевский парад']
      : ['Sunday market','Jam tide','Wind fair','Lantern night','Royal parade'],
    names: lang === 'ru' ? ['Пекарня','Мельница','Обсерватория'] : ['Bakery','Mill','Observatory'],
    me: t('Вы','You'),
    bot: t('Бот','Bot'),
    game: t('Королевство на вынос','Crowns on the Run'),
    king: t('Король','King'),
    delivered: t('В город','Delivered'),
    flip: t('Перевернуть улицу','Reverse the street'),
    ready: t('Готов','Ready'),
    menu: t('Меню','Menu'),
  };
}
export function crowned(lang: Language, family: number) {
  return words(lang).names[family] + tr(lang)(' под короной', ' crowned');
}
export function timeText(secs: number) {
  const n = Math.max(0, Math.ceil(secs));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}
