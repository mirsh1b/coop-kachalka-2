/** Software WebGL allocates extra full-size color and depth buffers for multisampling.
 * Keep MSAA on hardware GPUs. Do not retain, log or transmit adapter identifiers. */
function softwareOnly(): boolean {
  const probe = document.createElement('canvas')
  probe.width = probe.height = 1
  const gl = probe.getContext('webgl2', { powerPreference:'high-performance' })
  if (!gl) return false
  try {
    const hint = gl.getExtension('WEBGL_debug_renderer_info')
    return !!hint && /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(hint.UNMASKED_RENDERER_WEBGL))
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export function gameContext(canvas:HTMLCanvasElement) {
  const options:WebGLContextAttributes = {powerPreference:'high-performance', alpha:false, antialias:!softwareOnly()}
  return canvas.getContext('webgl2',options)
}
