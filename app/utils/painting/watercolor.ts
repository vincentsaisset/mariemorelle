import type { PaintRenderer } from './types'

/** Largeur du pinceau, en pixels d'une image affichée sur 1000 px */
const RADIUS = 74
/** Résolution de la simulation par rapport aux pixels CSS */
const SIM_SCALE = 0.5
const STEP = 1 / 60
const MAX_STEPS = 4
const MAX_SEGMENTS = 12
/** Taille des versions floues de l'image, une par groupe du masque */
const WASH_SIZE = 512
const GROUPS = 3
/** Au-delà, tout a séché et disparu : le rendu s'arrête */
const SETTLE_TIME = 7

const VERTEX = `#version 300 es
in vec2 position;
out vec2 uv;
void main () {
  uv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`

const COMMON = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 uv;
out vec4 color;

float hash (vec2 p) {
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

/** Ce que l'image cachée ajoute à l'image visible, ou au papier blanc : blanc là où les deux sont identiques. */
const PIGMENT = `${COMMON}
uniform sampler2D hiddenImage;
uniform sampler2D visibleImage;
void main () {
  vec3 added = (texture(hiddenImage, uv).rgb + 0.04) / (texture(visibleImage, uv).rgb + 0.04);
  color = vec4(min(added, 1.0), 1.0);
}`

/** Les trois groupes du masque. Le blanc et les gris comptent comme du rouge, le transparent comme du noir. */
const MASK = `
uniform sampler2D maskImage;
vec3 maskAt (vec2 at) {
  vec4 texel = texture(maskImage, at);
  vec3 groups = texel.rgb * texel.a;
  float grey = min(groups.r, min(groups.g, groups.b));
  return groups - vec3(0.0, grey, grey);
}
`

/** Les couleurs d'un seul groupe du masque, pour que leur flou ignore les bulles voisines. */
const WASH = `${COMMON}${MASK}
uniform sampler2D pigmentImage;
uniform vec3 group;
uniform float level;
void main () {
  float inside = dot(maskAt(uv), group);
  color = vec4(textureLod(pigmentImage, uv, level).rgb * inside, inside);
}`

/**
 * Un pas de la simulation. Rouge : pigment, vert : eau, bleu : netteté.
 * L'eau entraîne le pigment vers les pixels voisins, plus ou moins loin selon le grain du papier.
 */
const SIMULATION = `${COMMON}
uniform sampler2D state;
uniform vec2 size;
uniform float unit;
uniform vec4 segments[${MAX_SEGMENTS}];
uniform int segmentCount;

float segmentDistance (vec2 p, vec4 s) {
  vec2 pa = p - s.xy;
  vec2 ba = s.zw - s.xy;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0));
}

void main () {
  vec2 point = vec2(uv.x, 1.0 - uv.y) * size;
  vec2 paper = (point - size * 0.5) / unit;
  float grain = fbm(paper * 0.035);
  float veins = fbm(paper * 0.035 + 91.0);

  vec3 here = texture(state, uv).rgb;
  float reach = (0.6 + 6.0 * grain * grain) * unit;
  vec2 along = vec2(cos(veins * 6.283), sin(veins * 6.283)) * reach / size;
  vec2 across = vec2(-sin(veins * 6.283), cos(veins * 6.283)) * reach / size;
  vec3 near = texture(state, uv + along).rgb;
  near = max(near, texture(state, uv - along).rgb);
  near = max(near, texture(state, uv + across).rgb);
  near = max(near, texture(state, uv - across).rgb);

  float water = mix(here.g, near.g, 0.4) * 0.982 - 0.0015;
  // Le pigment se dilue en s'éloignant du trait, ce qui laisse un bord de lavis
  float pigment = mix(here.r, max(here.r, near.r * 0.955), 0.4 * smoothstep(0.08, 0.6, near.g));

  float brush = 0.0;
  for (int i = 0; i < segmentCount; i++) {
    float radius = ${RADIUS.toFixed(1)} * unit * (0.55 + 0.9 * grain);
    brush = max(brush, 1.0 - smoothstep(radius * 0.5, radius, segmentDistance(point, segments[i])));
  }
  water = clamp(max(water, brush), 0.0, 1.0);
  pigment = max(pigment, brush);

  // Une fois le papier sec, la couleur s'efface
  pigment = clamp(pigment - (1.0 - smoothstep(0.0, 0.2, water)) * ${(STEP / 1.8).toFixed(5)}, 0.0, 1.0);
  float focus = pigment > 0.02 ? min(here.b + smoothstep(0.2, 0.7, pigment) * ${(STEP / 0.8).toFixed(5)}, 1.0) : 0.0;
  color = vec4(pigment, water, focus, 1.0);
}`

/** Un lavis flou et coloré d'abord, qui se condense ensuite en dessin net. */
const DISPLAY = `${COMMON}${MASK}
uniform sampler2D state;
uniform sampler2D pigmentImage;
uniform sampler2DArray washImage;
uniform vec2 size;
uniform float unit;
uniform float imageSize;

vec4 washAt (vec2 at, float group, float level) {
  return textureLod(washImage, vec3(at, group), level);
}

void main () {
  color = vec4(1.0);
  vec3 cell = texture(state, uv).rgb;
  vec2 point = vec2(uv.x, 1.0 - uv.y) * size;
  vec2 imageUv = (point - size * 0.5) / imageSize + 0.5;
  vec3 mask = maskAt(imageUv);
  if (cell.r <= 0.002 || max(mask.r, max(mask.g, mask.b)) <= 0.004) { return; }
  vec2 paper = (point - size * 0.5) / unit;
  float grain = fbm(paper * 0.3);

  float cover = smoothstep(0.05, 0.55, cell.r + (grain - 0.5) * 0.16) * smoothstep(0.0, 0.1, cell.r);
  float focus = smoothstep(0.0, 1.0, cell.b) * smoothstep(0.35, 0.85, cell.r);
  float blur = 1.0 - focus;

  vec2 drift = (vec2(fbm(paper * 0.03), fbm(paper * 0.03 + 40.0)) - 0.5) * 0.05 * blur;
  float level = max(blur * 5.0 - 2.0, 0.0);
  float spread = blur * 0.012;
  vec3 sharp = textureLod(pigmentImage, imageUv + drift, min(blur * 5.0, 1.5)).rgb;
  float rim = 4.0 * cover * (1.0 - cover);

  for (int i = 0; i < ${GROUPS}; i++) {
    if (mask[i] <= 0.004) { continue; }
    float group = float(i);
    vec4 wash = washAt(imageUv + drift, group, level) * 0.4;
    wash += washAt(imageUv + drift + vec2(spread, spread * 0.4), group, level) * 0.15;
    wash += washAt(imageUv + drift - vec2(spread, spread * 0.4), group, level) * 0.15;
    wash += washAt(imageUv + drift + vec2(-spread * 0.4, spread), group, level) * 0.15;
    wash += washAt(imageUv + drift - vec2(-spread * 0.4, spread), group, level) * 0.15;
    // Divisé par la part de la bulle dans le flou, le lavis garde sa force jusqu'au contour
    vec3 blurred = wash.a > 0.01 ? wash.rgb / wash.a : vec3(1.0);
    vec3 tint = mix(sharp, blurred, smoothstep(0.1, 0.35, blur));

    // Le lavis reste vif, et le pigment s'accumule sur les bords comme en séchant
    float luma = dot(tint, vec3(0.299, 0.587, 0.114));
    tint = clamp(mix(vec3(luma), tint, 1.0 + 0.8 * blur), 0.0, 1.0);
    tint = pow(tint, vec3(1.0 + 0.8 * rim + (grain - 0.5) * blur));
    color.rgb *= mix(vec3(1.0), tint, cover * mask[i]);
  }
}`

/** La simulation demande WebGL 2 et des textures en virgule flottante. */
function supportsWatercolor () {
  const gl = document.createElement('canvas').getContext('webgl2')
  const supported = !!gl && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return supported
}

function createProgram (gl: WebGL2RenderingContext, fragment: string) {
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
    throw new Error(`Shader aquarelle invalide : ${logs.join('\n')}`)
  }
  const locations = new Map<string, WebGLUniformLocation | null>()
  return {
    program,
    uniform: (name: string) => {
      if (!locations.has(name)) { locations.set(name, gl.getUniformLocation(program, name)) }
      return locations.get(name)!
    },
  }
}

function loadImage (src: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = src
  return image.decode().then(() => image)
}

/**
 * Aquarelle en WebGL : le canvas, posé en `multiply` sur l'image visible, y ajoute les couleurs de l'image cachée.
 * Renvoie `null` si le navigateur ne sait pas faire la simulation.
 */
export function createWatercolor (canvas: HTMLCanvasElement): PaintRenderer | null {
  if (!supportsWatercolor()) { return null }
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) { return null }
  gl.getExtension('EXT_color_buffer_float')
  gl.getExtension('EXT_color_buffer_half_float')

  const pigmentPass = createProgram(gl, PIGMENT)
  const washPass = createProgram(gl, WASH)
  const simulationPass = createProgram(gl, SIMULATION)
  const displayPass = createProgram(gl, DISPLAY)

  // Un seul triangle couvre tout le canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const createTexture = (minFilter: number = gl.LINEAR) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  const createTarget = (minFilter?: number) => ({ texture: createTexture(minFilter), framebuffer: gl.createFramebuffer() })
  const attach = ({ texture, framebuffer }: ReturnType<typeof createTarget>) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  }

  const pigment = createTarget(gl.LINEAR_MIPMAP_LINEAR)
  const mask = createTexture()
  const wash = gl.createTexture()
  const washFramebuffer = gl.createFramebuffer()
  let current = createTarget()
  let next = createTarget()

  const size = { width: 0, height: 0 }
  const simSize = { width: 0, height: 0 }
  let imageSize = 0
  let request = 0
  let disposed = false
  let pointer: { x: number, y: number } | null = null
  let segments: number[] = []
  let lastInput = -Infinity
  let lastTime = 0
  let pending = 0
  let blank = false

  const bind = (unit: number, texture: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
  }

  const clear = () => {
    gl.clearColor(1, 1, 1, 1)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.clearColor(0, 0, 0, 1)
    for (const { framebuffer } of [current, next]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    blank = true
  }

  /** Prépare le masque et une version floue de l'image par groupe */
  function renderWash (imageWidth: number, maskImage?: HTMLImageElement | null) {
    bind(1, mask)
    if (maskImage) {
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, gl!.RGBA, gl!.UNSIGNED_BYTE, maskImage)
    } else {
      // Sans masque, toute l'image forme un seul groupe
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, 1, 1, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, new Uint8Array([255, 0, 0, 255]))
    }
    bind(0, pigment.texture)
    gl!.activeTexture(gl!.TEXTURE3)
    gl!.bindTexture(gl!.TEXTURE_2D_ARRAY, wash)
    gl!.texImage3D(gl!.TEXTURE_2D_ARRAY, 0, gl!.RGBA8, WASH_SIZE, WASH_SIZE, GROUPS, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
    gl!.texParameteri(gl!.TEXTURE_2D_ARRAY, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR)
    gl!.texParameteri(gl!.TEXTURE_2D_ARRAY, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D_ARRAY, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    const { program, uniform } = washPass
    gl!.useProgram(program)
    gl!.uniform1i(uniform('pigmentImage'), 0)
    gl!.uniform1i(uniform('maskImage'), 1)
    gl!.uniform1f(uniform('level'), Math.max(0, Math.log2(imageWidth / WASH_SIZE)))
    gl!.viewport(0, 0, WASH_SIZE, WASH_SIZE)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, washFramebuffer)
    for (let group = 0; group < GROUPS; group++) {
      gl!.framebufferTextureLayer(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, wash, 0, group)
      gl!.uniform3f(uniform('group'), Number(group === 0), Number(group === 1), Number(group === 2))
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }
    gl!.generateMipmap(gl!.TEXTURE_2D_ARRAY)
  }

  function simulate () {
    const { program, uniform } = simulationPass
    gl!.useProgram(program)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, next.framebuffer)
    gl!.viewport(0, 0, simSize.width, simSize.height)
    bind(0, current.texture)
    gl!.uniform1i(uniform('state'), 0)
    gl!.uniform2f(uniform('size'), size.width, size.height)
    gl!.uniform1f(uniform('unit'), imageSize / 1000)
    // Sans mouvement, le pinceau posé continue de mouiller le papier
    const strokes = segments.length ? segments : pointer ? [pointer.x, pointer.y, pointer.x, pointer.y] : []
    const count = Math.min(strokes.length / 4, MAX_SEGMENTS)
    gl!.uniform1i(uniform('segmentCount'), count)
    if (count) { gl!.uniform4fv(uniform('segments'), strokes.slice(0, count * 4)) }
    segments = segments.slice(count * 4)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    ;[current, next] = [next, current]
  }

  function display () {
    const { program, uniform } = displayPass
    gl!.useProgram(program)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
    gl!.viewport(0, 0, canvas.width, canvas.height)
    bind(0, current.texture)
    bind(1, pigment.texture)
    bind(2, mask)
    gl!.activeTexture(gl!.TEXTURE3)
    gl!.bindTexture(gl!.TEXTURE_2D_ARRAY, wash)
    gl!.uniform1i(uniform('state'), 0)
    gl!.uniform1i(uniform('pigmentImage'), 1)
    gl!.uniform1i(uniform('maskImage'), 2)
    gl!.uniform1i(uniform('washImage'), 3)
    gl!.uniform2f(uniform('size'), size.width, size.height)
    gl!.uniform1f(uniform('unit'), imageSize / 1000)
    gl!.uniform1f(uniform('imageSize'), imageSize)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
  }

  return {
    resize (width, height, ratio) {
      size.width = width
      size.height = height
      canvas.width = width * ratio
      canvas.height = height * ratio
      simSize.width = Math.max(1, Math.round(width * SIM_SCALE))
      simSize.height = Math.max(1, Math.round(height * SIM_SCALE))
      for (const target of [current, next]) {
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, target.texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, simSize.width, simSize.height, 0, gl.RGBA, gl.HALF_FLOAT, null)
        attach(target)
      }
      clear()
    },
    async setImages (hiddenSrc, visibleSrc, maskSrc) {
      const id = ++request
      const [hidden, visible, maskImage] = await Promise.all([loadImage(hiddenSrc), visibleSrc ? loadImage(visibleSrc) : null, maskSrc ? loadImage(maskSrc) : null]).catch(() => [])
      if (!hidden || disposed || id !== request || gl.isContextLost()) { return }
      const { naturalWidth: width, naturalHeight: height } = hidden
      const sources = [hidden, visible].map((image, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        const texture = createTexture()
        if (image) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
        } else {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
        }
        return texture
      })
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, pigment.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      attach(pigment)
      gl.viewport(0, 0, width, height)
      gl.useProgram(pigmentPass.program)
      gl.uniform1i(pigmentPass.uniform('hiddenImage'), 0)
      gl.uniform1i(pigmentPass.uniform('visibleImage'), 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.generateMipmap(gl.TEXTURE_2D)
      sources.forEach(texture => gl.deleteTexture(texture))
      renderWash(width, maskImage)
      imageSize = width / 2
    },
    place (x, y) { pointer = { x, y } },
    move (x, y) {
      const from = pointer ?? { x, y }
      segments.push(from.x, from.y, x, y)
      pointer = { x, y }
    },
    release () { pointer = null },
    render (time) {
      const elapsed = Math.min(time - lastTime, 0.1)
      lastTime = time
      if (!imageSize || gl.isContextLost()) { segments = []; return }
      if (pointer || segments.length) { lastInput = time }
      if (time - lastInput > SETTLE_TIME) {
        if (!blank) { clear() }
        return
      }
      blank = false
      // Pas fixe : même vitesse à 60 et à 120 images par seconde
      pending = Math.min(pending + elapsed, STEP * MAX_STEPS)
      if (pending < STEP) { return }
      while (pending >= STEP) {
        simulate()
        pending -= STEP
      }
      display()
    },
    dispose () {
      disposed = true
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
