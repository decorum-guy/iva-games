import assert from 'node:assert/strict'

// Measure the context that drew the real scene. CSS and canvas attributes alone
// cannot detect a clamped framebuffer or a viewport left at the old monitor's size.
export async function inspectCanvas(canvas, dpr) {
  const size = await canvas.evaluate(element => {
    const gl = element.getContext('webgl2')
    const bounds = element.getBoundingClientRect()
    return {
      css: [bounds.width, bounds.height],
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      viewport: Array.from(gl.getParameter(gl.VIEWPORT)).slice(2),
      samples: gl.getParameter(gl.SAMPLES),
      dpr: devicePixelRatio,
    }
  })
  assert.equal(size.dpr, dpr)
  assert.deepEqual(size.buffer, size.viewport)
  size.css.forEach((logical, axis) => assert.ok(size.buffer[axis] >= Math.floor(logical * dpr),
    'The WebGL scene has fewer samples than the physical screen on axis ' + axis))
  return size
}

/** Check the opaque painted pawn against its default 3D silhouette, in square widths. */
export async function checkPawnPortraits(grid, footprint) {
  const pieces = await grid.locator(':is([data-square="a2"], [data-square="a7"], [data-square="c1"], [data-square="c8"], [data-square="a1"], [data-square="a8"]) img').evaluateAll(images => {
    return Promise.all(images.map(async image => {
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      let left = canvas.width, right = -1, top = canvas.height, bottom = -1
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] < 96) continue
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y)
        }
      }
      const cell = image.closest('[data-square]')
      const cellWidth = cell.getBoundingClientRect().width
      const box = image.getBoundingClientRect()
      const scale = Math.min(box.width / canvas.width, box.height / canvas.height) / cellWidth
      return [cell.dataset.square, { width: (right - left + 1) * scale, height: (bottom - top + 1) * scale }]
    }))
  })
  assert.equal(pieces.length, 6, 'Expected a rook, a bishop and a pawn from each army')
  const bounds = Object.fromEntries(pieces)
  for (const [pawnSquare, bishopSquare] of [['a2', 'c1'], ['a7', 'c8']]) {
    const pawn = bounds[pawnSquare]
    assert.ok(bounds[bishopSquare].height >= footprint.minBishopHeight,
      'The bishop must retain its visible height next to a pawn')
    assert.ok(pawn.height < bounds[bishopSquare].height * footprint.maxBishopRatio,
      'The pawn and bishop must retain distinct heights in the same army')
    if (footprint.maxRookRatio) {
      const rook = bounds[pawnSquare === 'a2' ? 'a1' : 'a8']
      assert.ok(pawn.height < rook.height * footprint.maxRookRatio && pawn.width < rook.width * .82,
        'A broad pawn must stay visibly smaller than a low rook')
    }
    for (const axis of ['width', 'height']) {
      assert.ok(Math.abs(pawn[axis] - footprint[axis] * footprint.pawnScale) <= .055,
        `2D pawn ${axis} ${pawn[axis].toFixed(3)}, measured 3D ${footprint[axis]} squares`)
    }
  }
}
