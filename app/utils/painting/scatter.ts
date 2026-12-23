import { createProgram, FRAGMENT_HEADER, NOISE } from './shaders'

/** Largeur du pinceau, en pixels d'un dessin affiché sur 560 px */
const RADIUS = 46
/** Le pigment chassé peut sortir du dessin : marge autour de lui, en part de son côté. Reprise dans le CSS (`--spill`) */
export const SPILL = 0.2
/** Résolution de la simulation par rapport aux pixels CSS */
const SIM_SCALE = 0.5
const STEP = 1 / 60
const MAX_STEPS = 4
const MAX_SEGMENTS = 12
/** Au-delà, tout est revenu en place : le rendu s'arrête */
const SETTLE_TIME = 7

/**
 * Un pas de la simulation, sur le modèle de celle d'About (`watercolor.ts`), mais l'eau y chasse le pigment.
 * Rouge : part du dessin chassée, vert : eau, bleu et alpha : déplacement du pigment, en pixels.
 */
const SIMULATION = `${FRAGMENT_HEADER}${NOISE}
uniform sampler2D state;
uniform vec2 size;
uniform float unit;
uniform vec4 segments[${MAX_SEGMENTS}];
uniform int segmentCount;

void main () {
  vec2 point = uv * size;
  vec2 paper = point / unit;
  float grain = fbm(paper * 0.05);
  float veins = fbm(paper * 0.05 + 91.0);

  vec4 here = texture(state, uv);
  float reach = (0.6 + 4.0 * grain * grain) * unit;
  vec2 along = vec2(cos(veins * 6.283), sin(veins * 6.283)) * reach / size;
  vec2 across = vec2(-along.y * size.y, along.x * size.x) / size;
  vec4 a = texture(state, uv + along);
  vec4 b = texture(state, uv - along);
  vec4 c = texture(state, uv + across);
  vec4 d = texture(state, uv - across);
  vec4 near = max(max(a, b), max(c, d));

  float water = mix(here.g, near.g, 0.35) * 0.98 - 0.0015;
  float chased = mix(here.r, max(here.r, near.r * 0.95), 0.35 * smoothstep(0.1, 0.6, near.g));
  vec2 shift = mix(here.ba, (a.ba + b.ba + c.ba + d.ba) * 0.25, 0.3);

  float brush = 0.0;
  for (int i = 0; i < segmentCount; i++) {
    vec4 s = segments[i];
    vec2 path = s.zw - s.xy;
    vec2 from = point - s.xy;
    vec2 away = from - path * clamp(dot(from, path) / max(dot(path, path), 0.0001), 0.0, 1.0);
    float distance = length(away);
    float radius = ${RADIUS}.0 * unit * (0.55 + 0.9 * grain);
    float touch = 1.0 - smoothstep(radius * 0.4, radius, distance);
    brush = max(brush, touch);
    // Le pigment part dans le sens du geste, et s'écarte de son passage
    float push = 1.0 - smoothstep(radius * 0.5, radius * 1.9, distance);
    shift += push * (path * 0.32 + away / max(distance, 0.001) * min(length(path), 12.0 * unit) * 0.22);
  }
  water = clamp(max(water, brush), 0.0, 1.0);
  chased = max(chased, brush);

  // Une fois le papier sec, le dessin revient en place
  float dry = 1.0 - smoothstep(0.0, 0.25, water);
  chased = clamp(chased - dry * ${(STEP / 1.6).toFixed(5)}, 0.0, 1.0);
  shift *= mix(0.995, 0.965, dry);
  float limit = 70.0 * unit;
  shift *= min(1.0, limit / max(length(shift), 0.001));
  color = vec4(chased, water, shift);
}`

/** Le dessin s'ouvre sous l'eau : net au loin, en lavis flou et plus dense sur le bord, absent au passage du pointeur. */
const DISPLAY = `${FRAGMENT_HEADER}${NOISE}
uniform sampler2D state;
uniform sampler2D drawing;
uniform vec2 size;
uniform float unit;
/** Décalage du plan affiché, qui suit la souris */
uniform vec2 offset;
/** Gris du papier déjà présent dans l'image, ou blanc si elle est détourée */
uniform float paperTone;

vec4 drawingAt (vec2 at, float level) {
  vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
  return textureLod(drawing, at, level) * inside.x * inside.y;
}

void main () {
  // Le canvas est affiché à l'endroit, WebGL compte depuis le bas
  vec2 local = vec2(uv.x, 1.0 - uv.y) * size;
  vec2 point = local + offset;
  vec4 cell = texture(state, point / size);
  float box = size.x / ${(1 + 2 * SPILL).toFixed(2)};
  float loose = smoothstep(0.03, 0.55, cell.r);
  // Dessin intact ici : rien d'autre à calculer
  if (loose == 0.0) {
    color = drawingAt((local - cell.ba) / box - ${SPILL.toFixed(2)}, 0.0);
    return;
  }
  vec2 paper = point / unit;
  float grain = fbm(paper * 0.3);
  float blotch = fbm(paper * 0.06 + 12.0);

  vec2 drift = (vec2(fbm(paper * 0.03), fbm(paper * 0.03 + 40.0)) - 0.5) * 40.0 * unit * loose;
  vec2 at = (local - cell.ba - drift) / box - ${SPILL.toFixed(2)};

  float level = loose * 4.6;
  float spread = loose * 0.014;
  vec4 paint = drawingAt(at, level) * 0.4;
  paint += drawingAt(at + vec2(spread, spread * 0.4), level) * 0.15;
  paint += drawingAt(at - vec2(spread, spread * 0.4), level) * 0.15;
  paint += drawingAt(at + vec2(-spread * 0.4, spread), level) * 0.15;
  paint += drawingAt(at - vec2(-spread * 0.4, spread), level) * 0.15;

  float gone = smoothstep(0.4, 0.8, cell.r + (grain - 0.5) * 0.14 + (blotch - 0.5) * 0.3 * loose);
  float rim = loose * (1.0 - gone);

  // Le pigment chassé s'accumule sur le bord. Le papier garde sa teinte
  vec3 pigment = paint.rgb / max(paint.a, 0.001) / paperTone;
  float luma = dot(pigment, vec3(0.299, 0.587, 0.114));
  pigment = max(mix(vec3(luma), pigment, 1.0 + 0.6 * rim), 0.0);
  pigment = pow(pigment, vec3(1.0 + rim * (0.7 + (grain - 0.5) * 0.8)));
  float alpha = paint.a * (1.0 - gone);
  color = vec4(min(pigment * paperTone, 1.0) * alpha, alpha);
}`

/** Un plan du dessin, et le canvas qui le remplace tant qu'il est dispersé */
export interface Layer {
  image: HTMLImageElement
  canvas: HTMLCanvasElement
  paperTone: number
  offset: () => { x: number, y: number }
}

/** L'eau disperse un dessin sous le pointeur, puis il se reforme. Renvoie `null` sans WebGL 2 ni textures flottantes. */
export function createScatter () {
  const source = document.createElement('canvas')
  const gl = source.getContext('webgl2', { antialias: false, depth: false })
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) { return null }
  const simulation = createProgram(gl, SIMULATION, 'dispersion')
  const display = createProgram(gl, DISPLAY, 'dessin dispersé')
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const createTexture = (minFilter: number) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  const createTarget = () => ({ texture: createTexture(gl.LINEAR), framebuffer: gl.createFramebuffer() })
  let current = createTarget()
  let next = createTarget()

  const textures = new Map<HTMLImageElement, WebGLTexture>()
  const loading = new Map<HTMLImageElement, Promise<void>>()
  let disposed = false
  let layers: Layer[] = []
  let onChange: (wet: boolean) => void = () => {}
  /** Côté de la zone simulée, marge comprise */
  let side = 0
  let simSide = 0
  let pointer: { x: number, y: number } | null = null
  let segments: number[] = []
  let lastInput = -Infinity
  let lastTime = 0
  let pending = 0
  let wet = false
  let warm = false

  async function load (image: HTMLImageElement) {
    await image.decode()
    // Décodé hors du fil principal, pour ne pas saccader les animations en cours
    const bitmap = await createImageBitmap(image, { premultiplyAlpha: 'premultiply' })
    if (!disposed && !gl!.isContextLost()) {
      const texture = createTexture(gl!.LINEAR_MIPMAP_LINEAR)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, gl!.RGBA, gl!.UNSIGNED_BYTE, bitmap)
      gl!.generateMipmap(gl!.TEXTURE_2D)
      textures.set(image, texture)
    }
    bitmap.close()
  }

  function clear () {
    gl!.clearColor(0, 0, 0, 0)
    for (const { framebuffer } of [current, next]) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer)
      gl!.clear(gl!.COLOR_BUFFER_BIT)
    }
    pointer = null
    segments = []
    pending = 0
    lastInput = -Infinity
    wet = false
  }

  function resize () {
    const canvas = layers[0]?.canvas
    if (!canvas) { return }
    side = canvas.offsetWidth
    simSide = Math.max(1, Math.round(side * SIM_SCALE))
    const pixels = Math.round(side * Math.min(window.devicePixelRatio, 2))
    source.width = source.height = pixels
    for (const layer of layers) { layer.canvas.width = layer.canvas.height = pixels }
    gl!.activeTexture(gl!.TEXTURE0)
    for (const { texture, framebuffer } of [current, next]) {
      gl!.bindTexture(gl!.TEXTURE_2D, texture)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, simSide, simSide, 0, gl!.RGBA, gl!.HALF_FLOAT, null)
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer)
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, 0)
    }
    if (wet) { onChange(false) }
    clear()
  }

  const unit = () => side / (1 + 2 * SPILL) / 560

  function simulate () {
    const { program, uniform } = simulation
    gl!.useProgram(program)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, next.framebuffer)
    gl!.viewport(0, 0, simSide, simSide)
    gl!.bindTexture(gl!.TEXTURE_2D, current.texture)
    gl!.uniform2f(uniform('size'), side, side)
    gl!.uniform1f(uniform('unit'), unit())
    // Sans mouvement, le pointeur posé garde le dessin ouvert
    const strokes = segments.length ? segments : pointer ? [pointer.x, pointer.y, pointer.x, pointer.y] : []
    const count = Math.min(strokes.length / 4, MAX_SEGMENTS)
    gl!.uniform1i(uniform('segmentCount'), count)
    if (count) { gl!.uniform4fv(uniform('segments'), strokes.slice(0, count * 4)) }
    segments = segments.slice(count * 4)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    ;[current, next] = [next, current]
  }

  function draw ({ image, canvas, paperTone, offset }: Layer) {
    const { program, uniform } = display
    const { x, y } = offset()
    gl!.useProgram(program)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
    gl!.viewport(0, 0, source.width, source.height)
    gl!.activeTexture(gl!.TEXTURE1)
    gl!.bindTexture(gl!.TEXTURE_2D, textures.get(image) ?? null)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, current.texture)
    gl!.uniform1i(uniform('drawing'), 1)
    gl!.uniform2f(uniform('size'), side, side)
    gl!.uniform1f(uniform('unit'), unit())
    gl!.uniform2f(uniform('offset'), x, y)
    gl!.uniform1f(uniform('paperTone'), paperTone)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.drawImage(source, 0, 0)
  }

  return {
    /** Envoie les dessins à la carte graphique, un par un */
    async preload (images: HTMLImageElement[]) {
      for (const image of images) {
        if (disposed) { return }
        if (!loading.has(image)) { loading.set(image, load(image).catch(() => {})) }
        await loading.get(image)
      }
    },
    /** Change de dessin. `change` dit quand les canvas remplacent les images. Le dessin quitté reste tel quel */
    setLayers (value: Layer[], change: (wet: boolean) => void) {
      layers = value
      onChange = change
      wet = false
      resize()
      // La carte graphique prépare les shaders au premier dessin : autant le faire avant que la souris n'arrive
      if (!warm && side) {
        warm = true
        simulate()
        layers.forEach(draw)
        clear()
      }
    },
    resize,
    /** Position du pointeur dans la zone simulée */
    move (x: number, y: number) {
      const reach = 2 * RADIUS * unit()
      if (x < -reach || y < -reach || x > side + reach || y > side + reach) { pointer = null; return }
      if (pointer) { segments.push(pointer.x, pointer.y, x, y) }
      pointer = { x, y }
    },
    release () { pointer = null },
    render (time: number) {
      const elapsed = Math.min(time - lastTime, 0.1)
      lastTime = time
      if (!layers.length || gl.isContextLost() || !layers.every(({ image }) => textures.has(image))) { segments = []; return }
      if (pointer || segments.length) { lastInput = time }
      if (time - lastInput > SETTLE_TIME) {
        if (wet) {
          onChange(false)
          clear()
        }
        return
      }
      // Pas fixe : même vitesse à 60 et à 120 images par seconde
      pending = Math.min(pending + elapsed, STEP * MAX_STEPS)
      while (pending >= STEP) {
        simulate()
        pending -= STEP
      }
      layers.forEach(draw)
      if (!wet) {
        wet = true
        onChange(true)
      }
    },
    dispose () {
      disposed = true
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
