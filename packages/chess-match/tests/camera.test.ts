import { describe, expect, it } from 'vitest'
import { OrthographicCamera, Vector3 } from 'three'
import { cameraSides, fitChessCamera } from '@iva-games/chess-table/camera-geometry'

describe('playing views', () => {
  for (const [width, height] of [[768, 560], [768, 638], [374, 376], [610, 285]]) {
    it('centres the field, keeps depth, and fits both sides at ' + width + '×' + height, () => {
      for (const flipped of [false, true]) {
        const leans: number[] = []
        for (const side of cameraSides) {
          const camera = new OrthographicCamera()
          fitChessCamera(camera, width, height, side, { flipped })
          const pixel = (x: number, y: number, z: number) => {
            const p = new Vector3(x, y, z).project(camera)
            return [p.x * width / 2, p.y * height / 2]
          }
          const pitch = Math.asin(camera.position.clone().sub(new Vector3(0, .16, 0)).normalize().y) * 180 / Math.PI
          expect(pitch).toBeCloseTo((side === 'front' ? 51 : 48) + (width < 500 ? 2 : 0))
          const origin = pixel(0, 0, 0), sign = flipped ? -1 : 1
          expect(Math.abs(origin[0])).toBeLessThan(.01)
          expect(Math.abs(origin[1])).toBeLessThan(height * .025)
          const right = pixel(sign, 0, 0), near = pixel(0, 0, sign)
          const rankDepth = Math.hypot(near[0], near[1] - origin[1]) / Math.hypot(right[0], right[1] - origin[1])
          expect(rankDepth).toBeGreaterThan(.73)
          expect(rankDepth).toBeLessThan(.85)
          expect(right[0]).toBeGreaterThan(0)
          leans.push(-near[0] / camera.zoom)
          for (const x of [-1, 1]) for (const z of [-1, 1]) {
            for (const [span, y] of [[4.55, -.38], [3.9, 1.65]]) {
              const point = pixel(x * span, y, z * span)
              expect(Math.abs(point[0])).toBeLessThan(width / 2)
              expect(Math.abs(point[1])).toBeLessThan(height / 2)
            }
          }
        }
        expect(leans[0]).toBeCloseTo(0)
        expect(leans[1]).toBeGreaterThan(leans[0] + .08)
        expect(leans[2]).toBeGreaterThan(leans[1] + .10)
      }
    })
  }
})
