const paths = {
  left: 'M15.5 5l-7 7 7 7',
  right: 'M8.5 5l7 7-7 7',
  back: 'M21 12H3m7-7-7 7 7 7',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  reset: 'M4 10a8.3 8.3 0 1 1 1.8 7.7M4 4v6h6',
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
  silent: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  options:
    'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  rev: 'M2 11v2m4-6v10m4-15v20m4-15v10m4-12v14m4-9v4',
  map: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15',
  pause: 'M8 5v14m8-14v14',
  road: 'M4 20 9 4m11 16L15 4m-3 1v2m0 4v2m0 4v3',
  book: 'M12 6C8 3 5 4 2 4v14q6-1 10 2 4-3 10-2V4q-6-1-10 2v14',
  track: 'M4 20V4m1 1q4-3 8 0t8 0v9q-4 3-8 0t-8 0',
  switch: 'M4 9l4-4H20m-4 14H4m12-4 4 4-4 4',
  gear: 'M4 7h16M4 17h16m-6-6 4-4-4-4m-4 10-4 4 4 4',
  handbrake: 'M4.5 4.5q-7 7.5 0 15m15-15q7 7.5 0 15M12 5a7 7 0 1 0 .01 0M12 9v4m0 2v.1',
  boost: 'M14 2 4 14h7l-1 8 10-13h-7z',
  down: 'M4 12h16',
  up: 'M4 12h16m-8-8v16',
};
export function Icon({ id }: { id: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={id === 'pause' ? 3 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[id]} />
    </svg>
  );
}
