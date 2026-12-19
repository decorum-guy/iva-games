import { bottle, specs, type Car } from './race';
const start = 2.385,
  sweep = Math.PI * 2 - 2 * (start - Math.PI / 2),
  tau = Math.PI * 2;
const xy = (a: number, r: number) => [r * Math.cos(a), r * Math.sin(a)] as const;
const ice = '#98efff',
  amber = '#ffc36c',
  red = '#ff5538';
type Pen = CanvasRenderingContext2D;
function circle(c: Pen, r: number, color: string | CanvasGradient) {
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}
function arc(c: Pen, r: number, a: number, b: number, width: number, col: string | CanvasGradient) {
  c.beginPath();
  c.arc(0, 0, r, a, b);
  c.lineWidth = width;
  c.strokeStyle = col;
  c.stroke();
}
function finish(c: Pen, stops: [number, string][], angle = 0) {
  const g = c.createConicGradient(angle, 0, 0);
  for (const [t, col] of stops) g.addColorStop(t, col);
  return g;
}
function face(limit: number, compact: boolean) {
  // Bake the knurling, enamel and the calibrated scale. Only the needle,
  // current gear, speed and bottle levels need to move.
  const out = document.createElement('canvas');
  out.width = out.height = 648;
  const c = out.getContext('2d')!;
  c.translate(324, 324);
  c.scale(3, 3);
  const rim = finish(
    c,
    [
      [0, '#777c7d'],
      [0.065, '#34393b'],
      [0.225, '#c7c7bf'],
      [0.3, '#3f4240'],
      [0.45, '#191b1d'],
      [0.59, '#858d90'],
      [0.645, '#e1e3df'],
      [0.7, '#5d6164'],
      [0.82, '#a3aaaf'],
      [0.91, '#23292c'],
      [1, '#777c7d'],
    ],
    0.24,
  );
  c.shadowBlur = 22;
  c.shadowOffsetY = 6;
  c.shadowColor = '#080a0da1';
  circle(c, 101, '#11161b');
  c.shadowColor = 'transparent';
  circle(c, 100, rim);
  circle(c, 98, '#111317');
  circle(c, 96.9, '#30353a');
  const enamel = c.createRadialGradient(0, -29, 9, 0, 0, 96);
  enamel.addColorStop(0, '#23282d');
  enamel.addColorStop(0.83, '#10151a');
  enamel.addColorStop(1, '#07090c');
  circle(c, 96, enamel);
  for (let j = 35; j < 96; j += 1.35) arc(c, j, 0, tau, 0.35, '#d7e3ed0b');
  const top = Math.ceil(limit / 1000);
  const warning = start + sweep * ((limit * 0.906) / (top * 1000));
  arc(c, 90, start, start + sweep, 1.1, '#e5e8e7ad');
  arc(c, 88, warning, start + sweep, 5.3, '#a522147a');
  for (let i = 0; i <= top * 10; i++) {
    const a = start + (sweep * i) / (top * 10),
      big = !(i % 10),
      mid = !(i % 5);
    if (compact && !mid && i % 2) continue;
    c.lineWidth = big ? 2.45 : mid ? 1.55 : 0.88;
    c.strokeStyle = a > warning ? red : big ? '#fcfcf7' : mid ? '#e7e8e2' : '#9da6ad';
    c.beginPath();
    c.moveTo(...xy(a, 89.8));
    c.lineTo(...xy(a, big ? 79 : mid ? 82.5 : 86));
    c.stroke();
    if (big) {
      c.fillStyle = a > warning ? '#ff7755' : '#e6eced';
      c.font = '500 ' + (compact ? 18 : 13) + 'px "Roboto Condensed",sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(i / 10), ...xy(a, 68.7));
    }
  }
  const light = c.createLinearGradient(-18, -110, 10, 10);
  light.addColorStop(0, '#eff7ff35');
  light.addColorStop(0.9, '#bbc7db00');
  circle(c, 95, light);
  return out;
}
export function cluster() {
  const plates = new Map<number, HTMLCanvasElement>();
  return (c: Pen, q: Car, x: number, y: number, r: number, en: boolean) => {
    c.save();
    c.translate(x, y);
    c.scale(r / 100, r / 100);
    const compact = r < 81,
      id = q.model + (compact ? 3 : 0);
    const { limit } = specs[q.model];
    if (!plates.has(id)) plates.set(id, face(limit, compact));
    c.drawImage(plates.get(id)!, -108, -108, 216, 216);
    const a = start + (sweep * q.rpm) / (1000 * Math.ceil(limit / 1000));
    const high = q.rpm > limit * 0.903;
    const col = high ? red : q.boost ? ice : amber;
    arc(c, 93, start, a, 1.95, col);
    c.save();
    c.rotate(a);
    c.beginPath();
    c.moveTo(94, 0);
    c.lineTo(53, -3.1);
    c.lineTo(45, 0);
    c.lineTo(53, 3.1);
    c.closePath();
    c.shadowBlur = 6;
    c.shadowColor = '#ff542bc9';
    c.fillStyle = '#ff5a37';
    c.fill();
    c.shadowBlur = 0;
    c.beginPath();
    c.moveTo(94, 0);
    c.lineTo(50, -1.8);
    c.lineTo(50, 0);
    c.fillStyle = '#ffe2c4';
    c.fill();
    c.restore();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const label = (value: string, y: number, size: number, color: string, weight = '500', x = 0) => {
      c.font = weight + ' ' + size + 'px "Roboto Condensed", sans-serif';
      c.fillStyle = color;
      c.fillText(value, x, y);
    };
    if (!compact) label('RPM × 1000', -50, 9, '#aab0b4');
    const manual = q.gearHold > 0;
    label(manual ? 'M' : 'D', compact ? -33 : -30, compact ? 17 : 13, manual ? amber : '#bcc3c9', '700', -10);
    label(
      String(q.gear),
      compact ? -34 : -30,
      compact ? 30 : 24,
      high ? red : manual ? amber : '#faf7ed',
      'italic 800',
      7,
    );
    const speed = String(Math.round(q.v * 3.6));
    label(speed, 5, compact ? 59 : 54, '#ffffff', 'italic 900', -2);
    label(en ? 'km/h' : 'км/ч', 35, compact ? 17 : 12, '#b7bfc6');
    const partial = (q.boost || q.reserve) / bottle;
    for (let i = 0; i < 3; i++) {
      const left = -48 + i * 33;
      c.fillStyle = '#070a0c';
      c.fillRect(left - 1, 49, 32, 8);
      c.fillStyle = '#363e42';
      c.fillRect(left, 50, 30, 6);
      const fill = i < q.charge ? 1 : i === q.charge ? partial : 0;
      if (fill > 0) {
        c.fillStyle = q.boost && i === q.charge ? '#c3fcff' : ice;
        if (q.boost) {
          c.shadowColor = ice;
          c.shadowBlur = 6;
        }
        c.fillRect(left, 50, 30 * fill, 6);
        c.shadowBlur = 0;
      }
    }
    label(
      q.boost ? 'N₂O  ON' : 'N₂O',
      70,
      compact ? 16 : 12,
      q.boost ? ice : partial || q.charge ? '#b7dfec' : '#92999c',
      '700',
    );
    c.restore();
  };
}
