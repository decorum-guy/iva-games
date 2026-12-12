const paths: Record<string, string> = {
  back: 'M19 12H4m7-7-7 7 7 7',
  close: 'm5 5 14 14M19 5 5 19',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6',
  music:
    'M9 17V5l12-2v12M9 9l12-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0',
  list: 'M4 5h16M4 12h16M4 19h12',
  '→': 'M4 12h16m-7-7 7 7-7 7',
  key: 'M13 8a5 5 0 1 1 5 5q-1 0-2-.5L7 22H3v-4h3v-3h3l4.5-4.5z',
  pen: 'M4 20 6 9l9-5 5 5-5 9zM4 20l7-7m0-2a1 1 0 1 0 .1 0M15 4l2-2 5 5-2 2',
  ring: 'M7 4h10l2 3-7 5-7-5zM5 7h14m-7 5-2-5 2-3 2 3-2 5m5-2a7 7 0 1 1-10 0',
  quill: 'M3 22 17 8M6 19C5 6 10 4 22 2l-2 7-5 2h4q-3 8-13 8Z',
  wolf: 'M3 3l6 4h6l6-4-1 9 2 3-10 7L2 15l2-3zM7 12l2 1m6 0 2-1M10 17h4l-2 2z',
  alpha: 'M2 8l5 2 5-2 5 2 5-2-2 8-8 6-8-6zM8 13l1 1m6 0 1-1m-5 4h2M7 6 5 2l4 2 3-3 3 3 4-2-2 4',
  fox: 'M2 3l10 5 10-5-3 8 3 2-10 9L2 13l3-2zM5 11l5 3 2 6 2-6 5-3',
  owl: 'M3 4l9 3 9-3-1 11-8 6-8-6zM11 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0m8 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0M11 16l1 1 1-1',
  hare: 'M8 11C0 0 10-3 12 10 15-3 24 0 16 11a6 5 0 1 1-8 0M10 15v1m4-1v1',
  bear: 'M4 10Q-1 1 8 5a8 7 0 0 1 8 0q9-4 4 5C25 25-1 25 4 10M8 12h1m6 0h1m-6 4h4l-2 2z',
  cat: 'M4 12 3 4l6 4h6l6-4-1 8a8 7 0 1 1-16 0M1 14h6m10 0h6M9 12l-1-1m7 1 1-1m-5 5h2',
  ram: 'M7 17C-1 16 0 2 11 6M17 17C25 16 24 2 13 6M8 8h8l2 5-6 9-6-9zM8 12h2m4 0h2',
  stag: 'M3 2v5l6 5m-2-9v7M21 2v5l-6 5m2-9v7M6 12h12l-6 10z',
  moth: 'M12 9C-1-3 0 10 7 14c-6 6 2 9 5 2 3 7 11 4 5-2 7-4 8-17-5-5V3v16',
  bat: 'M12 20Q9 13 4 17L1 6l8 5 1-5 2 3 2-3 1 5 8-5-3 11q-5-4-8 3z',
  crow: 'M3 21l5-12Q10 1 17 6l5 4h-5l-2 8-7-1zM14 8h.1M7 14l5-2',
  case: 'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM9 7V4h6v3m-8 0v13m10-13v13',
  crate: 'M3 6l9-4 9 4v12l-9 4-9-4ZM3 6l9 4 9-4m-9 4v12M7 4l10 4v4',
  piano: 'M3 5h18v14H3zM7 5v8h2V5m6 0v8h2V5M8 13v6m8-6v6',
  kvass: 'M4 6h12v15H4zM16 9h5v8h-5M4 4q0-4 5-1 5-2 7 1M8 10v7m4-7v7',
  coffee: 'M3 8h14v5a7 6 0 1 1-14 0zM17 9h3q5 3-3 6M3 21h16M8 2v3m5-3v3',
  lemon: 'M4 7h15l-2 15H7zM11 17l4-15h6M6 11h12',
  chair: 'M3 3h4l7 10h8l-1 3H8zM9 16l-2 5m10-5 2 5',
  ticket: 'M2 6h20v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4zM15 6v12',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  type: 'M4 8V5h16v3M12 5v14m-4 0h8',
  pin: 'M12 22S4 14 4 9a8 8 0 1 1 16 0q0 5-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  ad: 'M3 9h6l12-5v16L9 15H3zM9 15l2 6H7l-2-6',
  prop: 'M4 8h16v13H4zM2 5h20v3H2zM12 5v16M7 5q-4-7 5 0 9-7 5 0',
}
export function Glyph({ icon }: { icon: string }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[icon] || 'M2 6h20v13H2zM9 9l6 3-6 3zM7 2l5 4 5-4'} />
    </svg>
  )
}
