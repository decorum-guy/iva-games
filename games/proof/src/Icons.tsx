import type { Evidence } from './rules';
type IconName =
  | Evidence
  | 'press'
  | 'block'
  | 'wall'
  | 'rook'
  | 'knight'
  | 'paper'
  | 'back'
  | 'sound'
  | 'silent'
  | 'gear'
  | 'next'
  | 'treadle'
  | 'roller'
  | 'bridge'
  | 'pad';
const drawings: Record<IconName, React.ReactNode> = {
  treadle: (
    <>
      <path d="m3 18 14-9 8 3-13 11zM3 19v3l9 3 13-10v-3m-12 5 5-3" />
    </>
  ),
  roller: (
    <>
      <path d="M3 18 14 7m-2-2 2-2 10 10-2 2zM5 22l6-6m-8 4 3 3" />
    </>
  ),
  bridge: (
    <>
      <path d="M2 21h24M4 20c1-15 19-15 20 0M6 17c5-7 11-7 16 0M7 14v4m14-4v4" />
    </>
  ),
  pad: (
    <>
      <path d="m3 17 13-12 9 5-12 13zM4 20l9 5 12-11m-16 1 5 3" />
    </>
  ),
  thumb: (
    <>
      <path d="M5 18c0-6 2-12 9-12 6 0 9 5 9 10M5 23c3-2 2-10 6-13 4-3 9 0 9 5 0 3-1 6-3 9" />
      <path d="M9 22c3-3 1-10 5-10 4 0 4 6 0 11m0-7c0 1-.2 2-.4 3m-.8 2-.8 3" />
    </>
  ),
  laundry: (
    <>
      <path d="M2 7q12 6 24 0M5 9l2 11 7 1-1-10m3 0 1 8 6-1 1-9" />
    </>
  ),
  foundry: (
    <>
      <path d="M3 23V12l7 3v-5l7 4 1-10h4l2 19zM7 19h2m4 0h2m4 0h2" />
    </>
  ),
  seal: (
    <>
      <circle cx="14" cy="14" r="11" />
      <circle cx="14" cy="8" r="2" />
      <path d="M14 10v11m-5-8h10M6 16c1 6 6 6 8 5 4 0 7-2 8-5" />
    </>
  ),
  ada: (
    <>
      <path d="M3 21C9 10 16 2 17 4c1 2-4 14-1 16 2 2 5-2 8-3M5 16l15-3" />
    </>
  ),
  ruta: (
    <>
      <path d="M4 23 10 6c15-5 15 7-1 9 5 2 7 8 16 6" />
    </>
  ),
  press: (
    <>
      <path d="M3 23h22M5 19h18M7 17v-6h14v6zM12 11V7h4v4M6 6l17-3" />
      <circle cx="23" cy="3" r="1" />
    </>
  ),
  block: (
    <>
      <path
        fill="currentColor"
        strokeWidth="1"
        d="M13 2c2 6 5 7 8 11 2 3 2 7-1 10-4 3-11 2-14-2-2-3-1-7 1-10l4 4c1-3 3-8 2-13z"
      />
      <path stroke="#293232" d="M9 18q3 4 7 3" />
    </>
  ),
  wall: (
    <>
      <path d="m3 11 14-6 8 6-14 7zM3 11v6l8 6 14-7v-5M11 18v5M9 9l9 6m-4-9 8 6" />
    </>
  ),
  rook: (
    <>
      <path d="M5 24h18l-2-4H7zM8 19l2-8-3-3V4h3v3h3V4h3v3h3V4h3v4l-3 3 2 8z" />
    </>
  ),
  knight: (
    <>
      <path d="M4 24h20l-2-4H7zM7 19l4-7-5 2-3-3 7-6 1-4 3 3 3-2c3 2 6 9 5 17z" />
      <path d="m10 8 2-1" />
    </>
  ),
  paper: (
    <>
      <path d="M7 3h15v19H7zM4 7v18h14M10 8h9m-9 4h9m-9 4h6" />
    </>
  ),
  back: <path d="m13 5-9 9 9 9M5 14h20" />,
  next: <path d="m16 6 8 8-8 8M4 14h19" />,
  sound: (
    <>
      <path d="M3 10h5l6-6v20l-6-6H3zM18 9q6 5 0 10m3-14q10 9 0 18" />
    </>
  ),
  silent: (
    <>
      <path d="M3 10h5l6-6v20l-6-6H3zM18 10l7 8m0-8-7 8" />
    </>
  ),
  gear: (
    <>
      <circle cx="14" cy="14" r="4" />
      <path d="m11 3 6 0 1 3 4 2 3 4-2 3 0 4-5 3-1 3h-6l-1-3-4-2-3-4 2-3 0-4 5-3z" />
    </>
  ),
};
export function Icon({ id }: { id: IconName }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawings[id]}
    </svg>
  );
}
