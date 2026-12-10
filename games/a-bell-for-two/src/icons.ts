const paths: Record<string, string> = {
  mark: '<path d="M5 22V10L16 3l11 7v12l-11 7z"/><path d="m8 19 8-11 8 11M11 20l5-7 5 7m-5-7v11"/>',
  bell: '<path d="M4 17c3-2 3-5 3-8a5 5 0 0 1 10 0c0 3 0 6 3 8l1 1H3zM10 21q2 2 4 0M12 2V1"/>',
  play: '<path d="m8 4 12 8-12 8z"/>',
  book: '<path d="M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15"/>',
  settings:
    '<circle cx="12" cy="12" r="3.1"/><path d="m10 3 .6-1h2.8l.6 1 .6 2 2 .9 2-.8 2 2-.8 2 .9 2 1.3.8v2.2l-1.6.7-.7 2 .8 2-2 2-2-.9-2 .9-.6 2h-3l-.6-2-2-.9-2 .9-2-2 .8-2-.8-2-1.6-.7v-2.2l1.5-.8.8-2-.8-2 2-2 2 .8 2-.9z" transform="translate(0 -.6) scale(.98)"/>',
  note: '<path d="M9 17V5l11-2v12M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l4 2"/>',
  chess: '<path d="M5 3h3v3h3V3h3v3h3V3h3v5l-3 3 1 7H7l1-7-3-3zM5 21h15"/>',
  arrow: '<path d="M3 12h16m-6-6 6 6-6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  pause: '<path d="M8 5v14m8-14v14"/>',
  rewind: '<path d="M5 11a7 7 0 1 1 2 7M5 5v6h6"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  lamp: '<path d="M8 6q0-7 8 0m-9 1h10l2 12H5zM4 21h16M12 10l-2 5 2 2 2-2z"/>',
  move: '<path d="M12 3v18M3 12h18m-12-6 3-3 3 3m3 3 3 3-3 3m-9 3 3 3 3-3M6 9l-3 3 3 3"/>',
  flag: '<path d="M5 22V4m1 1q4-3 8 0t7 0v9q-4 3-7 0t-8 0"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q5 4 0 8m3-11q8 7 0 14"/>',
  snow: '<path d="M12 2v20M3 7l18 10M3 17 21 7m-12-3 3 3 3-3m-6 16 3-3 3 3"/>',
  hit: '<path d="m15 2-9 12h6l-2 8 10-13h-7z"/>',
  save: '<path d="M5 3h12l3 3v15H4V3zM8 3v6h8V3M8 21v-7h9v7"/>',
  thread: '<path d="M3 18q3-10 7-7t4 2 7-8M2 19h4m12-15 4 1-1 4"/>',
};
export const icon = (name: string, size = 22) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 ' +
  (name === "mark" ? "32 32" : "24 24") +
  '" class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[name] || "") +
  "</svg>";
