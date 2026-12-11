import './style.css';
import { GROUPS, TRACKS } from './catalog';
import type { Track } from './catalog';
import { KnockAudio } from '../src/client/audio';
import { DEFAULT_SCENE_SETTINGS } from '../src/client/sceneTypes';
import type { SoundTestKind } from '../src/client/sceneTypes';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const audio = element<HTMLAudioElement>('audio'), search = element<HTMLInputElement>('search');
const volume = element<HTMLInputElement>('volume'), repeat = element<HTMLInputElement>('repeat'), seek = element<HTMLInputElement>('seek');
const pause = element<HTMLButtonElement>('pause'), stop = element<HTMLButtonElement>('stop');
const previous = element<HTMLButtonElement>('previous'), next = element<HTMLButtonElement>('next');
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
const seconds = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} с`;
const recordings = (value: number) => `${value} ${value % 100 >= 11 && value % 100 <= 14 ? 'записей' : value % 10 === 1 ? 'запись' : value % 10 >= 2 && value % 10 <= 4 ? 'записи' : 'записей'}`;
const playIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const heard = new Set<string>();
let group = 'all', playlist: Track[] = [], index = -1, autoNext = false, running = false, generation = 0;
let advance: ReturnType<typeof setTimeout> | undefined, spatialTimer: ReturnType<typeof setTimeout> | undefined;
let spatial: KnockAudio | null = null, spatialActive = false;
const current = () => playlist[index];
const visible = () => {
  const query = search.value.trim().toLocaleLowerCase('ru');
  return TRACKS.filter(track => (group === 'all' || track.group === group) && `${track.title} ${track.detail} ${track.file}`.toLocaleLowerCase('ru').includes(query));
};
const status = (text: string) => { element('status').textContent = text; };

function render() {
  const tracks = visible();
  element('file-count').textContent = String(TRACKS.length);
  element('played-count').textContent = `Воспроизведено ${heard.size} / ${TRACKS.length}`;
  element('section-title').textContent = group === 'all' ? 'Все звуки' : GROUPS.find(g => g.id === group)!.title;
  element<HTMLButtonElement>('play-all').textContent = group === 'all' && !search.value ? 'Слушать всё подряд' : `Слушать выбранные · ${tracks.length}`;
  element<HTMLButtonElement>('play-all').disabled = !tracks.length;
  element('queue-length').textContent = `${recordings(tracks.length)} · ${clock(Math.ceil(tracks.reduce((total, track) => total + track.duration, 0) + Math.max(0, tracks.length - 1) * .4))}`;
  element('categories').innerHTML = [{ id: 'all', title: 'Все звуки' }, ...GROUPS].map(category => `<button type="button" data-group="${category.id}" aria-pressed="${group === category.id}"><span>${category.title}</span><b>${category.id === 'all' ? TRACKS.length : TRACKS.filter(track => track.group === category.id).length}</b></button>`).join('');
  element('tracks').innerHTML = tracks.length ? GROUPS.map(category => {
    const members = tracks.filter(track => track.group === category.id);
    return members.length ? `<section class="track-group"><h3>${category.title}<span>${members.length}</span></h3><div class="track-grid">${members.map(track => `<article class="track" data-file="${track.file}"><button type="button" class="track-play" data-play="${track.file}" aria-label="Слушать: ${escape(track.title)}">${playIcon}</button><div class="track-copy"><h4>${escape(track.title)}</h4><p>${escape(track.detail)}</p><small>${track.file}</small></div><div class="track-meta"><span>${seconds(track.duration)}</span>${track.loop ? '<small>Фон</small>' : ''}<span class="heard" aria-label="Воспроизведён">✓</span></div></article>`).join('')}</div></section>` : '';
  }).join('') : '<p class="empty">Такого звука нет. Попробуйте другое слово.</p>';
  updateTransport();
}

function updateTransport() {
  pause.disabled = !current() || spatialActive; stop.disabled = !current() && !spatialActive;
  previous.disabled = spatialActive || index <= 0; next.disabled = spatialActive || index < 0 || index >= playlist.length - 1;
  pause.textContent = running ? 'Пауза' : 'Продолжить'; pause.setAttribute('aria-label', running ? 'Приостановить' : 'Продолжить');
  seek.disabled = !current() || spatialActive || !Number.isFinite(audio.duration);
  const duration = Number.isFinite(audio.duration) ? audio.duration : current()?.duration ?? 0;
  seek.max = String(duration || 1); seek.value = String(audio.currentTime || 0);
  element('elapsed').textContent = clock(audio.currentTime || 0); element('duration').textContent = clock(duration);
  element('played-count').textContent = `Воспроизведено ${heard.size} / ${TRACKS.length}`;
  for (const row of document.querySelectorAll<HTMLElement>('.track')) {
    row.classList.toggle('active', row.dataset.file === current()?.file);
    row.classList.toggle('was-played', heard.has(row.dataset.file!));
    row.dataset.playing = String(running && row.dataset.file === current()?.file);
  }
}

function silence(clear = false) {
  generation++; clearTimeout(advance); clearTimeout(spatialTimer); advance = undefined;
  audio.pause(); spatial?.dispose(); spatial = null; spatialActive = false; running = false;
  if (clear) { playlist = []; index = -1; audio.removeAttribute('src'); audio.load(); }
}

async function playAt(position: number) {
  silence(); index = position;
  const track = current(); if (!track) return;
  const token = generation;
  audio.src = `/knock-first/audio/${encodeURIComponent(track.file)}`; audio.loop = repeat.checked && !autoNext;
  element('now-title').textContent = track.title;
  element('now-kind').textContent = autoNext ? `ПОДРЯД · ${index + 1} / ${playlist.length}` : 'ВЫБРАННЫЙ ЗВУК';
  status(`Загружаем ${track.file}…`); running = true; updateTransport();
  try { await audio.play(); if (token === generation) { status(`${track.file}${audio.loop ? ' · на повторе' : ''}`); updateTransport(); } }
  catch { if (token === generation) { running = false; status(`Не удалось включить ${track.file}. Нажмите «Продолжить» ещё раз.`); updateTransport(); } }
}

function stopAll() {
  silence(true); autoNext = false;
  element('now-title').textContent = 'Выберите звук'; element('now-kind').textContent = 'ВОСПРОИЗВЕДЕНИЕ ОСТАНОВЛЕНО';
  status('Можно включить другой звук.'); updateTransport();
}

async function togglePause() {
  if (!current() || spatialActive) return;
  if (running) { clearTimeout(advance); advance = undefined; audio.pause(); running = false; status('Пауза'); }
  else if (audio.ended && autoNext && index < playlist.length - 1) { await playAt(index + 1); return; }
  else {
    const token = generation;
    try { await audio.play(); if (token === generation) { running = true; status(current().file); } }
    catch { if (token === generation) status('Браузер не включил звук. Нажмите кнопку ещё раз.'); }
  }
  updateTransport();
}

audio.addEventListener('ended', () => {
  if (!current()) return;
  heard.add(current().file);
  if (autoNext && index < playlist.length - 1) { advance = setTimeout(() => { void playAt(index + 1); }, 400); }
  else { running = false; status(autoNext ? 'Все выбранные звуки воспроизведены.' : `${current().file} · готово`); }
  updateTransport();
});
audio.addEventListener('timeupdate', updateTransport);
audio.addEventListener('loadedmetadata', updateTransport);
audio.addEventListener('error', () => { if (current()) { running = false; status(`Не удалось загрузить ${current().file}.`); updateTransport(); } });

element('play-all').addEventListener('click', () => { playlist = visible(); autoNext = true; repeat.checked = false; if (playlist.length) void playAt(0); });
element('tracks').addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-play]'); if (!button) return;
  playlist = visible(); autoNext = false; void playAt(playlist.findIndex(track => track.file === button.dataset.play));
});
element('categories').addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-group]'); if (button) { group = button.dataset.group!; render(); }
});
search.addEventListener('input', render);
pause.addEventListener('click', () => { void togglePause(); }); stop.addEventListener('click', stopAll);
previous.addEventListener('click', () => { if (index > 0) void playAt(index - 1); });
next.addEventListener('click', () => { if (index < playlist.length - 1) void playAt(index + 1); });
repeat.addEventListener('change', () => {
  clearTimeout(advance); advance = undefined; autoNext = false; audio.loop = repeat.checked;
  if (audio.ended) { running = false; status('Запись завершена. Нажмите «Продолжить», чтобы повторить.'); }
  updateTransport();
});
seek.addEventListener('input', () => { audio.currentTime = Number(seek.value); updateTransport(); });
function setVolume() {
  audio.volume = Number(volume.value) / 100; element<HTMLOutputElement>('volume-value').value = `${volume.value}%`; spatial?.updateSettings();
}
volume.addEventListener('input', setVolume);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-spatial]')) button.addEventListener('click', async () => {
  silence(true); autoNext = false; spatialActive = true;
  const token = generation, kind = button.dataset.spatial as SoundTestKind;
  element('now-title').textContent = button.childNodes[0].textContent!.trim(); element('now-kind').textContent = 'ИГРОВАЯ ПРОБА';
  status('Включаем сигнал…'); updateTransport();
  spatial = new KnockAudio(() => ({ ...DEFAULT_SCENE_SETTINGS, volume: Number(volume.value) / 100, muted: false, quietAudio: false }), caption => { if (token === generation) status(caption.label); });
  try {
    await spatial.test(kind);
    if (token !== generation) return;
    spatialTimer = setTimeout(() => { spatial?.dispose(); spatial = null; spatialActive = false; status('Сигнал завершён.'); updateTransport(); }, 2500);
  } catch { if (token === generation) { silence(true); status('Не удалось включить пробу. Нажмите ещё раз.'); updateTransport(); } }
});
document.addEventListener('keydown', event => {
  if (event.code === 'Escape') { event.preventDefault(); stopAll(); return; }
  if ((event.target as Element).closest('input,textarea,select,[contenteditable="true"]') || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.code === 'Space' && current()) { event.preventDefault(); if (!event.repeat) void togglePause(); }
  if (event.code === 'ArrowRight' && index >= 0 && index < playlist.length - 1) { event.preventDefault(); void playAt(index + 1); }
  if (event.code === 'ArrowLeft' && index > 0) { event.preventDefault(); void playAt(index - 1); }
});
window.addEventListener('pagehide', () => { silence(true); });
setVolume(); render();
