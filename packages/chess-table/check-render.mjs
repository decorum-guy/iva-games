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
