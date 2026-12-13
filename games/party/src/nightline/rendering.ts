// ANGLE may run all WebGL shaders on the CPU, even on a machine with a GPU.
// Keep the full resolution on hardware and redraw software scenes on demand.
export function softwareGL(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const name = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  return /swiftshader|llvmpipe|lavapipe|software|basic render|warp/i.test(name)
}

// WebKit on Windows can retain a full multisample canvas per navigation.
// Disposing Three resources alone leaves that drawing buffer allocated.
// Release it on final departure only. A hidden tab, a cached page or a
// renderer replaced on the same canvas must keep its original dimensions.
export function releaseOnExit(
  node: HTMLCanvasElement,
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  dispose: () => void,
) {
  let closed = false
  function close(leavingPage = false) {
    if (closed) return
    closed = true
    window.removeEventListener('pagehide', leaving)
    dispose()
    if (!leavingPage && node.isConnected) return
    if (gl.isContextLost() || (node.width === 1 && node.height === 1)) return
    node.width = 1
    node.height = 1
    gl.viewport(0, 0, 1, 1)
    gl.flush()
  }
  function leaving(e: PageTransitionEvent) {
    if (!e.persisted) close(true)
  }
  window.addEventListener('pagehide', leaving)
  return () => close()
}
