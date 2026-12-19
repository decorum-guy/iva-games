import * as T from 'three';
import { canvasTexture } from './artPalette';
import { type Kind } from './engine';
const icons: Record<Kind, string> = {
  theatre: 'M -16 -4 L 0 -14 L 16 -4 Z M -12 1 V 10 M -4 1 V 10 M 4 1 V 10 M 12 1 V 10 M -15 14 H 15',
  square:
    'M -14 9 H 14 M -12 14 H 12 M -12 4 Q -22 -12 -3 -5 M 12 4 Q 22 -12 3 -5 M 0 8 V -10 M -4 -12 Q 0 -19 4 -12',
  wardrobe:
    'M -6 -13 L -17 -7 L -13 1 L -9 -1 L -9 13 H 9 L 9 -1 L 13 1 L 17 -7 L 6 -13 A 6 6 0 0 1 -6 -13 Z',
  song: 'M -7 8 V -9 L 11 -14 V 4 M -7 -3 L 11 -8 M -7 8 a 5 4 0 1 1 -10 0 a 5 4 0 1 1 10 0 M 11 4 a 5 4 0 1 1 -10 0 a 5 4 0 1 1 10 0',
  artist: 'M 0 -16 L 5 -6 L 16 -5 L 8 3 L 10 15 L 0 9 L -10 15 L -8 3 L -16 -5 L -5 -6 Z',
  workshop:
    'M -15 -3 L -4 -14 L 2 -8 L -9 3 Z M -2 -5 L 14 11 L 10 15 L -6 -1 M 4 -13 L 12 -5 L 5 2 M -4 10 L -10 16',
};
export class Medallion {
  readonly sprite: T.Sprite;
  readonly texture: T.CanvasTexture;
  private last = '';
  private readonly brush: CanvasRenderingContext2D;
  constructor(scene: T.Scene) {
    this.texture = canvasTexture(224, 108, () => {});
    this.brush = this.texture.image.getContext('2d')!;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = T.LinearFilter;
    this.sprite = new T.Sprite(
      new T.SpriteMaterial({ map: this.texture, depthTest: false, depthWrite: false, transparent: true }),
    );
    this.sprite.frustumCulled = false;
    scene.add(this.sprite);
  }
  send(
    x: number,
    y: number,
    width: number,
    colour: string,
    kind: Kind | 'player',
    fans: number,
    focus: boolean,
    address = '',
  ) {
    const actor = kind === 'player';
    const id = colour + kind + fans + focus + address;
    this.sprite.visible = true;
    this.sprite.renderOrder = actor ? 3 : focus ? 2 : 1;
    this.sprite.position.set(x, -y, 0);
    this.sprite.scale.set(width, (width * 108) / 224, 1);
    if (this.last === id) return;
    this.last = id;
    const c = this.brush;
    c.clearRect(0, 0, 224, 108);
    c.save();
    c.translate(112, 47);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.shadowColor = '#08041f';
    c.shadowBlur = 6;
    c.shadowOffsetY = 3;
    c.strokeStyle = focus ? '#fffadb' : colour;
    c.lineWidth = focus ? 6 : 4;
    c.beginPath();
    c.roundRect(-91, -34, 182, 68, 34);
    c.fillStyle = focus || actor ? colour : '#140f26ef';
    c.fill();
    c.stroke();
    c.shadowColor = 'transparent';
    c.beginPath();
    if (actor) {
      c.moveTo(-14, 33);
      c.lineTo(0, 53);
      c.lineTo(14, 33);
    } else {
      c.moveTo(-14, -33);
      c.lineTo(0, -47);
      c.lineTo(14, -33);
    }
    c.fillStyle = focus ? '#fffadb' : colour;
    c.fill();
    c.strokeStyle = c.fillStyle = focus || actor ? '#190f26' : colour;
    c.translate(-48, 0);
    c.lineWidth = 3.35;
    c.scale(1.34, 1.34);
    if (actor) {
      c.beginPath();
      c.arc(0, -7, 7, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(0, 12, 12, Math.PI, 0);
      c.fill();
    } else c.stroke(new Path2D(icons[kind]));
    c.restore();
    c.font = '800 44px Arial,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = focus || actor ? '#190f26' : '#fff4d8';
    if (address) {
      c.font = '800 39px Arial,sans-serif';
      c.fillText(address, 143, 49);
    } else c.fillText(String(fans), 142, 49);
    this.texture.needsUpdate = true;
  }
}
