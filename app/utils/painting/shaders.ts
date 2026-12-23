/** Morceaux de shaders communs aux effets de peinture */

const VERTEX = `#version 300 es
in vec2 position;
out vec2 uv;
void main () {
  uv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`

/** Début de chaque fragment shader */
export const FRAGMENT_HEADER = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 uv;
out vec4 color;
`

/** Bruit continu, pour le grain du papier et les taches */
export const NOISE = `float hash (vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise (vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm (vec2 p) {
  float sum = 0.0;
  float gain = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += gain * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.0;
    gain *= 0.5;
  }
  return sum / 0.9375;
}
`

/** `name` sert aux messages d'erreur */
export function createProgram (gl: WebGL2RenderingContext, fragment: string, name: string) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'position')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(program)!.map(shader => gl.getShaderInfoLog(shader))
    throw new Error(`Shader « ${name} » invalide : ${logs.join('\n')}`)
  }
  const locations = new Map<string, WebGLUniformLocation | null>()
  return {
    program,
    uniform: (uniformName: string) => {
      if (!locations.has(uniformName)) { locations.set(uniformName, gl.getUniformLocation(program, uniformName)) }
      return locations.get(uniformName)!
    },
  }
}
