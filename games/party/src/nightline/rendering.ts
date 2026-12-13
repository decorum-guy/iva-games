// ANGLE may run all WebGL shaders on the CPU, even on a machine with a GPU.
// Keep the full resolution on hardware and redraw software scenes on demand.
export function softwareGL(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const name = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  return /swiftshader|llvmpipe|lavapipe|software|basic render|warp/i.test(name)
}
