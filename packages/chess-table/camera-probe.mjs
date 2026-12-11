// Inspect the view and projection matrices used by a visible board shader. This
// runs in Chromium, WebKit and native iOS WebDriver. It never writes GL state.
export function installCameraProbe(early = false) {
  // Native Safari can complete an on-demand draw before WebDriver gets control
  // back after a tap. Arm the new board while still in the menu.
  if (early) {
    const proto = WebGL2RenderingContext.prototype,
      draw = proto.drawElements
    proto.drawElements = function (...args) {
      if (!window.chessProbe?.canvas?.isConnected) installCameraProbe()
      return draw.apply(this, args)
    }
    window.chessDisarm = () => {
      proto.drawElements = draw
    }
    return true
  }
  const canvases = [...document.querySelectorAll('canvas')].filter((c) => c.getBoundingClientRect().width > 100)
  const area = (c) => c.clientWidth * c.clientHeight
  const canvas = canvases.sort((a, b) => area(b) - area(a))[0]
  if (!canvas) return false
  if (window.chessProbe?.canvas === canvas) return true
  window.chessProbe?.dispose()
  const gl = canvas.getContext('webgl2')
  if (!gl) return false
  const programs = new WeakMap(),
    history = []
  const methods = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']
  const originals = new Map()
  let sampled = false,
    project
  function record() {
    if (sampled) return
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    if (!program) return
    if (!programs.has(program)) {
      const view = gl.getUniformLocation(program, 'viewMatrix')
      const projection = gl.getUniformLocation(program, 'projectionMatrix')
      programs.set(program, view && projection ? [view, projection] : null)
    }
    const uniforms = programs.get(program)
    if (!uniforms) return
    const v = gl.getUniform(program, uniforms[0]),
      p = gl.getUniform(program, uniforms[1])
    const pitch = (Math.asin(Math.max(-1, Math.min(1, v[6]))) * 180) / Math.PI
    if (pitch < 25 || pitch > 70 || Math.abs(v[14]) < 4) return
    // Ignore shadow-map cameras, which draw into their own framebuffer.
    if (gl.getParameter(gl.FRAMEBUFFER_BINDING)) return
    sampled = true
    queueMicrotask(() => {
      sampled = false
    })
    const rawYaw = (Math.atan2(v[2], v[10]) * 180) / Math.PI
    const yaw = ((rawYaw + 270) % 180) - 90
    const rect = canvas.getBoundingClientRect()
    let left = Math.max(0, rect.left),
      right = Math.min(innerWidth, rect.right)
    let top = Math.max(0, rect.top),
      bottom = Math.min(innerHeight, rect.bottom)
    for (let el = canvas.parentElement; el; el = el.parentElement) {
      const css = getComputedStyle(el),
        clip = el.getBoundingClientRect()
      if (css.overflowX !== 'visible') {
        left = Math.max(left, clip.left)
        right = Math.min(right, clip.right)
      }
      if (css.overflowY !== 'visible') {
        top = Math.max(top, clip.top)
        bottom = Math.min(bottom, clip.bottom)
      }
    }
    const multiply = (m, a) =>
      [0, 1, 2, 3].map((i) => m[i] * a[0] + m[i + 4] * a[1] + m[i + 8] * a[2] + m[i + 12] * a[3])
    project = (x, y, z) => {
      const clip = multiply(p, multiply(v, [x, y, z, 1]))
      return [rect.x + ((1 + clip[0] / clip[3]) * rect.width) / 2, rect.y + ((1 - clip[1] / clip[3]) * rect.height) / 2]
    }
    // Width of one horizontal world unit through the centre. This is also
    // meaningful for a perspective board whose near and far ranks differ.
    const center = project(0, .30, 0)
    const across = project(v[0], .30, v[8])
    const cellScale = Math.hypot(across[0] - center[0], across[1] - center[1])
    const corners = []
    for (const x of [-4, 4]) for (const z of [-4, 4]) corners.push(project(x, 0, z))
    const margin = Math.min(...corners.flatMap(([x, y]) => [x - left, right - x, y - top, bottom - y]))
    const last = history.at(-1)
    if (
      !last ||
      Math.abs(last.rawYaw - rawYaw) > 0.00001 ||
      Math.abs(last.pitch - pitch) > 0.00001 ||
      Math.abs(last.margin - margin) > 0.02
    ) {
      history.push({
        rawYaw,
        yaw,
        pitch,
        margin,
        corners,
        cellScale,
        time: performance.now(),
        canvas: [rect.left, rect.top, rect.right, rect.bottom],
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        projectionAspect: Math.abs(p[5] / p[0]),
        devicePixelRatio,
        clip: [left, top, right, bottom],
        viewport: [innerWidth, innerHeight],
      })
    }
  }
  record()
  for (const name of methods) {
    const original = gl[name]
    originals.set(name, original)
    gl[name] = function (...args) {
      record()
      return original.apply(this, args)
    }
  }
  window.chessProbe = {
    canvas,
    history,
    project: (x, y, z) => project(x, y, z),
    reset() {
      history.length = 0
    },
    dispose() {
      for (const [name, original] of originals) gl[name] = original
    },
  }
  return true
}
