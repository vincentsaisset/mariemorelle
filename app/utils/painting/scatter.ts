import { createProgram, FRAGMENT_HEADER, NOISE } from './shaders'

/** Largeur du pinceau, en pixels d'un dessin affiché sur 560 px */
const RADIUS = 92
/** Le pigment chassé peut sortir du dessin : marge autour de lui, en part de son côté. Reprise dans le CSS (`--spill`) */
export const SPILL = 0.2
/** Résolution de la simulation par rapport aux pixels CSS */
const SIM_SCALE = 0.5
const STEP = 1 / 60
const MAX_STEPS = 4
const MAX_SEGMENTS = 12
/** Au-delà, tout est revenu en place : le rendu s'arrête */
const SETTLE_TIME = 4
/** Clarté sous laquelle un ton est du trait, et au-dessus de laquelle il est de la couleur */
const INK_DARK = 0.2
const INK_LIGHT = 0.36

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

  float water = mix(here.g, near.g, 0.35) * 0.96 - 0.003;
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
  chased = clamp(chased - dry * ${(STEP / 0.8).toFixed(5)}, 0.0, 1.0);
  shift *= mix(0.99, 0.93, dry);
  float limit = 70.0 * unit;
  shift *= min(1.0, limit / max(length(shift), 0.001));
  color = vec4(chased, water, shift);
}`

/** Teinte d'un point du dessin */
const TONE = `
uniform sampler2D drawing;

// Vue sur le papier : un noir transparent est un gris
float brightness (vec4 paint) {
  return max(paint.r, max(paint.g, paint.b)) + 1.0 - paint.a;
}

float toneAt (ivec2 at) {
  return brightness(texelFetch(drawing, clamp(at, ivec2(0), textureSize(drawing, 0) - 1), 0));
}
`

/** Réduction à laquelle se mesure la densité des points : 32 pixels */
const HALFTONE_LEVEL = 5
/** Nombre de zones de 32 pixels tramées à partir duquel un dessin l'est */
const HALFTONE_ZONES = 20

/** Repère les points noirs qui ressemblent à ceux d'une trame. */
const HALFTONE = `${FRAGMENT_HEADER}${TONE}
// Dans une trame, chaque point noir est isolé, et en a d'autres en diagonale, à 5 pixels.
// x : le point peut en faire partie, y : il en fait sûrement partie, avec ses quatre voisins et du blanc autour
vec2 halftoneAt (ivec2 here) {
  ivec2 dot = here;
  float darkest = 2.0;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      float value = toneAt(here + ivec2(x, y)) + 0.02 * float(x * x + y * y);
      if (value < darkest) { darkest = value; dot = here + ivec2(x, y); }
    }
  }
  // Le milieu du point, et non son pixel le plus sombre
  vec2 middle = vec2(0.0);
  float total = 0.001;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      float weight = max(0.8 - toneAt(dot + ivec2(x, y)), 0.0);
      middle += vec2(x, y) * weight;
      total += weight;
    }
  }
  dot += ivec2(round(middle / total));
  // Un trait voisin peut toucher le tour du point, mais un trait qui le traverse en ressort en face
  bool blocked[16];
  int touching = 0;
  float around = 1.0;
  for (int i = 0; i < 16; i++) {
    float angle = float(i) * 0.3927;
    float value = toneAt(dot + ivec2(round(vec2(cos(angle), sin(angle)) * 3.6)));
    around = min(around, value);
    blocked[i] = value < 0.5;
    if (blocked[i]) { touching++; }
  }
  if (touching > 7) { return vec2(0.0); }
  for (int i = 0; i < 8; i++) {
    if (blocked[i] && blocked[i + 8]) { return vec2(0.0); }
  }
  int others = 0;
  for (int corner = 0; corner < 4; corner++) {
    if (blocked[corner * 4 + 2]) { continue; }
    ivec2 other = dot + ivec2(corner == 0 || corner == 3 ? 5 : -5, corner < 2 ? 5 : -5);
    float nearest = 1.0;
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) { nearest = min(nearest, toneAt(other + ivec2(x, y))); }
    }
    if (nearest < 0.5) { others++; }
  }
  bool likely = others >= (touching > 0 ? 2 : 1);
  bool certain = others == 4 && around > 0.75 && toneAt(dot) < 0.5;
  return vec2(likely, certain);
}

void main () {
  ivec2 here = ivec2(gl_FragCoord.xy);
  color = vec4(toneAt(here) < 0.95 ? halftoneAt(here) : vec2(0.0), 0.0, 1.0);
}`

/**
 * La part d'encre noire d'un point du dessin. Au bord d'un trait, un ton est un mélange d'encre et de la couleur voisine :
 * il est comparé au ton le plus clair des environs. Le trait ne contient que du noir, tout le reste est de la couleur.
 */
const INK = `${FRAGMENT_HEADER}${TONE}
uniform sampler2D halftone;
/** 1 pour un dessin tramé */
uniform float part;

void main () {
  ivec2 here = ivec2(gl_FragCoord.xy);
  ivec2 last = textureSize(drawing, 0) - 1;
  vec4 whole = texelFetch(drawing, here, 0);
  float tone = brightness(whole);
  float nearInk = 0.0;
  float deepest = 1.0;
  float light = 0.0;
  float total = 0.0;
  for (int x = -4; x <= 4; x++) {
    for (int y = -4; y <= 4; y++) {
      int away = x * x + y * y;
      if (away > 18) { continue; }
      vec4 other = texelFetch(drawing, clamp(here + ivec2(x, y), ivec2(0), last), 0);
      float value = brightness(other);
      if (away <= 5) { deepest = min(deepest, value); }
      if (away <= 5) { nearInk = max(nearInk, 1.0 - smoothstep(${INK_DARK}, ${INK_LIGHT}, value)); }
      float weight = pow(min(value, 1.0), 8.0) + 0.00001;
      light += value * weight;
      total += weight;
    }
  }
  light /= total;
  float mixed = clamp((light - tone) / max(light - ${INK_DARK}, 0.1), 0.0, 1.0) * nearInk;
  float ink = min(max(mixed, 1.0 - smoothstep(${INK_DARK}, ${INK_LIGHT}, tone)), whole.a);
  // Un dessin tramé est numérique : son trait est d'un noir pur, contrairement au grain de ses ombres et aux dessins scannés
  ink *= 1.0 - part * smoothstep(0.04, 0.1, deepest);
  // La trame reste en place avec le trait, jusqu'à ses points les plus clairs
  float dots = texelFetch(halftone, here, 0).r * smoothstep(0.01, 0.03, textureLod(halftone, uv, ${HALFTONE_LEVEL}.0).g);
  ink = min(max(ink, dots * (1.0 - tone)), whole.a);
  color = vec4(min(whole.rgb / max(whole.a, 0.001), 0.08) * ink, ink);
}`

/** Retire l'encre d'un dessin. `part` 0 : la couleur, là où elle se lit, 1 : où elle se lit. */
const MASK = `${FRAGMENT_HEADER}
uniform sampler2D drawing;
uniform sampler2D inks;
uniform float part;

void main () {
  vec4 ink = texture(inks, uv);
  // Sous un trait presque opaque, la couleur ne se lit plus
  float kept = 1.0 - smoothstep(0.5, 0.75, ink.a);
  vec4 paint = clamp((texture(drawing, uv) - ink) / max(1.0 - ink.a, 0.01), 0.0, 1.0);
  color = mix(paint * kept, vec4(kept), part);
}`

/** `part` 0 : la couleur, prolongée sous le trait par celle qui l'entoure. 1 : le trait, qui la complète pour retrouver le dessin. */
const SPLIT = `${FRAGMENT_HEADER}
uniform sampler2D drawing;
uniform sampler2D inks;
uniform sampler2D bare;
uniform sampler2D kept;
uniform float part;

void main () {
  vec4 paint = texture(bare, uv);
  float cover = texture(kept, uv).r;
  for (int level = 1; level <= 9; level++) {
    float weight = textureLod(kept, uv, float(level)).r;
    float share = (1.0 - cover) * min(weight * 2.0, 1.0);
    paint += textureLod(bare, uv, float(level)) / max(weight, 0.002) * share;
    cover += share;
  }
  paint = clamp(paint, 0.0, 1.0);
  vec4 whole = texture(drawing, uv);
  float ink = clamp(max(texture(inks, uv).a, (whole.a - paint.a) / max(1.0 - paint.a, 0.004)), 0.0, 1.0);
  color = part < 0.5 ? paint : vec4(max(whole.rgb - paint.rgb * (1.0 - ink), 0.0), ink);
}`

/** Le trait reste en place, la couleur s'ouvre sous l'eau : net au loin, en lavis flou et plus dense sur le bord, absent au passage du pointeur. */
const DISPLAY = `${FRAGMENT_HEADER}${NOISE}
uniform sampler2D state;
uniform sampler2D paints;
uniform sampler2D lines;
uniform vec2 size;
uniform float unit;
/** Décalage du plan affiché, qui suit la souris */
uniform vec2 offset;
/** Gris du papier déjà présent dans l'image, ou blanc si elle est détourée */
uniform float paperTone;
/** Plan posé devant celui-ci */
uniform sampler2D frontPaints;
uniform sampler2D frontLines;
uniform vec2 frontOffset;
uniform float hasFront;

// Une couleur plus forte que son opacité donnerait des pixels parasites dans Safari
vec4 over (vec4 line, vec4 paint) {
  vec4 both = line + paint * (1.0 - line.a);
  return vec4(min(both.rgb, both.a), both.a);
}

vec4 paintAt (vec2 at, float level) {
  vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
  return textureLod(paints, at, level) * inside.x * inside.y;
}

// Le plan de devant cache celui-ci même sans sa couleur, sinon leurs traits se mêlent.
// Dessin intact, rien n'est retiré : les bords et les ombres du plan de devant restent exacts
float visible (vec2 point, float box, vec4 cell) {
  vec2 rest = (point - frontOffset) / box - ${SPILL.toFixed(2)};
  vec2 within = step(vec2(0.0), rest) * step(rest, vec2(1.0));
  float front = over(textureLod(frontLines, rest, 0.0), textureLod(frontPaints, rest, 0.0)).a;
  float moved = smoothstep(0.0, 0.1, cell.r + length(cell.ba) / (20.0 * unit));
  return 1.0 - hasFront * within.x * within.y * smoothstep(0.5, 0.9, front) * moved;
}

void main () {
  // Le canvas est affiché à l'endroit, WebGL compte depuis le bas
  vec2 local = vec2(uv.x, 1.0 - uv.y) * size;
  vec2 point = local + offset;
  vec4 cell = texture(state, point / size);
  float box = size.x / ${(1 + 2 * SPILL).toFixed(2)};
  float loose = smoothstep(0.03, 0.55, cell.r);
  vec2 rest = local / box - ${SPILL.toFixed(2)};
  vec2 within = step(vec2(0.0), rest) * step(rest, vec2(1.0));
  vec4 line = textureLod(lines, rest, 0.0) * within.x * within.y;
  float seen = visible(point, box, cell);
  // Couleur intacte ici : rien d'autre à calculer
  if (loose == 0.0) {
    vec4 still = paintAt((local - cell.ba) / box - ${SPILL.toFixed(2)}, 0.0);
    color = over(line, still) * seen;
    return;
  }
  vec2 paper = point / unit;
  float grain = fbm(paper * 0.3);
  float blotch = fbm(paper * 0.06 + 12.0);

  vec2 drift = (vec2(fbm(paper * 0.03), fbm(paper * 0.03 + 40.0)) - 0.5) * 40.0 * unit * loose;
  vec2 at = (local - cell.ba - drift) / box - ${SPILL.toFixed(2)};

  float level = loose * 4.6;
  float spread = loose * 0.014;
  vec4 paint = paintAt(at, level) * 0.4;
  paint += paintAt(at + vec2(spread, spread * 0.4), level) * 0.15;
  paint += paintAt(at - vec2(spread, spread * 0.4), level) * 0.15;
  paint += paintAt(at + vec2(-spread * 0.4, spread), level) * 0.15;
  paint += paintAt(at - vec2(-spread * 0.4, spread), level) * 0.15;

  float gone = smoothstep(0.4, 0.8, cell.r + (grain - 0.5) * 0.14 + (blotch - 0.5) * 0.3 * loose);
  float rim = loose * (1.0 - gone);

  // Le pigment chassé s'accumule sur le bord. Le papier garde sa teinte
  vec3 pigment = paint.rgb / max(paint.a, 0.001) / paperTone;
  float luma = dot(pigment, vec3(0.299, 0.587, 0.114));
  pigment = max(mix(vec3(luma), pigment, 1.0 + 0.6 * rim), 0.0);
  pigment = pow(pigment, vec3(1.0 + rim * (0.7 + (grain - 0.5) * 0.8)));
  float alpha = paint.a * (1.0 - gone);
  color = over(line, vec4(min(pigment * paperTone, 1.0) * alpha, alpha)) * seen;
}`

/** Un plan du dessin, et le canvas qui le remplace tant qu'il est dispersé */
export interface Layer {
  image: HTMLImageElement
  canvas: HTMLCanvasElement
  paperTone: number
  offset: () => { x: number, y: number }
}

/** L'eau disperse la couleur d'un dessin sous le pointeur, puis elle revient. Renvoie `null` sans WebGL 2 ni textures flottantes. */
export function createScatter () {
  const source = document.createElement('canvas')
  // Sans carte graphique, l'effet ralentirait toute la page : on s'en passe
  const gl = source.getContext('webgl2', { antialias: false, depth: false, failIfMajorPerformanceCaveat: true })
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) { return null }
  const simulation = createProgram(gl, SIMULATION, 'dispersion')
  const display = createProgram(gl, DISPLAY, 'dessin dispersé')
  const halftone = createProgram(gl, HALFTONE, 'repérage des trames')
  const ink = createProgram(gl, INK, 'repérage du trait')
  const mask = createProgram(gl, MASK, 'retrait du trait')
  const split = createProgram(gl, SPLIT, 'séparation du trait')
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

  const textures = new Map<HTMLImageElement, { paints: WebGLTexture, lines: WebGLTexture }>()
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

  /** Dessine dans une nouvelle texture de la taille du dessin */
  function bake ({ program, uniform }: typeof mask, inputs: Record<string, WebGLTexture>, part: number, width: number, height: number) {
    const texture = createTexture(gl!.LINEAR_MIPMAP_LINEAR)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, width, height, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
    const framebuffer = gl!.createFramebuffer()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer)
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, 0)
    gl!.viewport(0, 0, width, height)
    gl!.useProgram(program)
    Object.entries(inputs).forEach(([name, input], unit) => {
      gl!.activeTexture(gl!.TEXTURE0 + unit)
      gl!.bindTexture(gl!.TEXTURE_2D, input)
      gl!.uniform1i(uniform(name), unit)
    })
    gl!.uniform1f(uniform('part'), part)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    gl!.deleteFramebuffer(framebuffer)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, texture)
    gl!.generateMipmap(gl!.TEXTURE_2D)
    return texture
  }

  /** Nombre de zones couvertes par une trame */
  function countHalftone (texture: WebGLTexture, width: number, height: number) {
    const columns = Math.max(1, width >> HALFTONE_LEVEL)
    const rows = Math.max(1, height >> HALFTONE_LEVEL)
    const pixels = new Uint8Array(columns * rows * 4)
    const framebuffer = gl!.createFramebuffer()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer)
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, HALFTONE_LEVEL)
    gl!.readPixels(0, 0, columns, rows, gl!.RGBA, gl!.UNSIGNED_BYTE, pixels)
    gl!.deleteFramebuffer(framebuffer)
    return pixels.filter((value, i) => i % 4 === 1 && value > 0.09 * 255).length
  }

  async function load (image: HTMLImageElement) {
    await image.decode()
    // Décodé hors du fil principal, pour ne pas saccader les animations en cours
    const bitmap = await createImageBitmap(image, { premultiplyAlpha: 'premultiply' })
    if (!disposed && !gl!.isContextLost()) {
      const { width, height } = bitmap
      gl!.activeTexture(gl!.TEXTURE0)
      const drawing = createTexture(gl!.LINEAR)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, gl!.RGBA, gl!.UNSIGNED_BYTE, bitmap)
      const dots = bake(halftone, { drawing }, 0, width, height)
      const halftoned = countHalftone(dots, width, height) >= HALFTONE_ZONES
      const inks = bake(ink, { drawing, halftone: dots }, halftoned ? 1 : 0, width, height)
      const bare = bake(mask, { drawing, inks }, 0, width, height)
      const kept = bake(mask, { drawing, inks }, 1, width, height)
      textures.set(image, {
        paints: bake(split, { drawing, inks, bare, kept }, 0, width, height),
        lines: bake(split, { drawing, inks, bare, kept }, 1, width, height),
      })
      for (const texture of [drawing, dots, inks, bare, kept]) { gl!.deleteTexture(texture) }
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

  function draw ({ image, canvas, paperTone, offset }: Layer, index: number) {
    const { program, uniform } = display
    const { x, y } = offset()
    gl!.useProgram(program)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
    gl!.viewport(0, 0, source.width, source.height)
    const drawing = textures.get(image)
    const front = layers[index + 1]
    const cover = front && textures.get(front.image)
    const shift = front?.offset() ?? { x: 0, y: 0 }
    gl!.activeTexture(gl!.TEXTURE3)
    gl!.bindTexture(gl!.TEXTURE_2D, cover?.paints ?? null)
    gl!.activeTexture(gl!.TEXTURE4)
    gl!.bindTexture(gl!.TEXTURE_2D, cover?.lines ?? null)
    gl!.uniform1i(uniform('frontPaints'), 3)
    gl!.uniform1i(uniform('frontLines'), 4)
    gl!.uniform2f(uniform('frontOffset'), shift.x, shift.y)
    gl!.uniform1f(uniform('hasFront'), cover ? 1 : 0)
    gl!.activeTexture(gl!.TEXTURE1)
    gl!.bindTexture(gl!.TEXTURE_2D, drawing?.paints ?? null)
    gl!.activeTexture(gl!.TEXTURE2)
    gl!.bindTexture(gl!.TEXTURE_2D, drawing?.lines ?? null)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, current.texture)
    gl!.uniform1i(uniform('paints'), 1)
    gl!.uniform1i(uniform('lines'), 2)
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
        // Laisse respirer les animations entre deux dessins
        await new Promise(resolve => setTimeout(resolve, 60))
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
