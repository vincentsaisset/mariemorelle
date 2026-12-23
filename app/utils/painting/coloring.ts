import { createProgram, NOISE, FRAGMENT_HEADER } from './shaders'

/** Durée de l'apparition, en secondes : le trait d'abord, puis la couleur */
const DURATION = 2
const INK_END = 0.5
const COLOR_START = 0.3

/**
 * Le trait est ce que le dessin a de plus sombre. Il apparaît seul, puis la couleur le rejoint :
 * un lavis flou, plus dense sur son bord, qui se condense en dessin net.
 */
const FRAGMENT = `${FRAGMENT_HEADER}${NOISE}
uniform sampler2D drawing;
/** Avancée du trait et de la couleur, de 0 à 1 */
uniform float ink;
uniform float wash;
uniform float seed;

vec4 soft (vec2 at, float level, float spread) {
  vec4 sum = textureLod(drawing, at, level) * 0.4;
  sum += textureLod(drawing, at + vec2(spread, spread * 0.4), level) * 0.15;
  sum += textureLod(drawing, at - vec2(spread, spread * 0.4), level) * 0.15;
  sum += textureLod(drawing, at + vec2(-spread * 0.4, spread), level) * 0.15;
  sum += textureLod(drawing, at - vec2(-spread * 0.4, spread), level) * 0.15;
  return sum;
}

void main () {
  vec2 at = vec2(uv.x, 1.0 - uv.y);
  vec2 paper = at * 1000.0 + seed;
  vec4 sharp = textureLod(drawing, at, 0.0);
  if (wash >= 1.0) { color = sharp; return; }
  float grain = fbm(paper * 0.05);
  float cloud = clamp((fbm(paper * 0.007) - 0.5) * 1.7 + 0.5, 0.0, 1.0);

  // Le trait se pose de gauche à droite, irrégulièrement
  float brightest = max(sharp.r, max(sharp.g, sharp.b)) / max(sharp.a, 0.001);
  float line = (1.0 - smoothstep(0.25, 0.6, brightest));
  float inkFront = at.x * 0.6 + cloud * 0.3 + grain * 0.1;
  line *= smoothstep(0.0, 0.12, ink * 1.12 - inkFront);
  vec4 drawn = sharp * line;

  // Moment où l'eau atteint ce point : par taches, depuis le milieu du dessin
  float arrival = 0.6 * cloud + 0.25 * min(length(at - 0.5) * 1.6, 1.0) + 0.15 * grain;
  float wet = wash * 1.75 - arrival;
  float cover = smoothstep(0.0, 0.09, wet);
  float blur = 1.0 - smoothstep(0.1, 0.7, wet);
  vec2 drift = (vec2(fbm(paper * 0.012), fbm(paper * 0.012 + 40.0)) - 0.5) * 0.05 * blur;
  vec4 tint = mix(sharp, soft(at + drift, blur * 3.6, blur * 0.008), smoothstep(0.0, 0.3, blur));

  // Le pigment s'accumule sur le bord du lavis. Le papier, blanc ou gris, garde sa teinte
  vec3 pigment = tint.rgb / max(tint.a, 0.001);
  float luma = dot(pigment, vec3(0.299, 0.587, 0.114));
  float saturation = max(pigment.r, max(pigment.g, pigment.b)) - min(pigment.r, min(pigment.g, pigment.b));
  float rim = 4.0 * cover * (1.0 - cover);
  pigment = clamp(mix(vec3(luma), pigment, 1.0 + 0.7 * blur), 0.0, 1.0);
  pigment = pow(pigment, vec3(1.0 + (0.8 * rim + (grain - 0.5) * blur) * smoothstep(0.02, 0.15, saturation)));
  vec4 painted = vec4(pigment * tint.a, tint.a) * cover;

  // Le trait reste net par-dessus la couleur
  color = drawn + painted * (1.0 - drawn.a);
}`

export interface Layer {
  image: HTMLImageElement
  canvas: HTMLCanvasElement
}

export interface Coloring {
  /** Envoie les dessins à la carte graphique avant leur premier affichage */
  preload: (images: HTMLImageElement[]) => Promise<void>
  /** Reprend du début si `key` est déjà en cours. Faux si les dessins ne sont pas prêts */
  play: (key: string, layers: Layer[], onComplete: () => void) => boolean
  render: (time: number) => void
  dispose: () => void
}

/**
 * Met des dessins en couleur à leur apparition. Un seul contexte WebGL calcule tous les dessins,
 * recopiés dans le canvas de chacun. Renvoie `null` sans WebGL 2.
 */
export function createColoring (): Coloring | null {
  const source = document.createElement('canvas')
  const gl = source.getContext('webgl2', { antialias: false, depth: false })
  if (!gl) { return null }
  const { program, uniform } = createProgram(gl, FRAGMENT, 'mise en couleur')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const textures = new Map<HTMLImageElement, WebGLTexture>()
  let disposed = false
  const loading = new Map<HTMLImageElement, Promise<void>>()
  /** Un dessin quitté en cours de route finit de se colorer pendant qu'il disparaît */
  const jobs = new Map<string, { layers: Layer[], start: number | null, seed: number, onComplete: () => void }>()

  async function load (image: HTMLImageElement) {
    await image.decode()
    // Décodé hors du fil principal, pour ne pas saccader les animations en cours
    const bitmap = await createImageBitmap(image, { premultiplyAlpha: 'premultiply' })
    if (!disposed && !gl!.isContextLost()) {
      const texture = gl!.createTexture()
      gl!.bindTexture(gl!.TEXTURE_2D, texture)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, gl!.RGBA, gl!.UNSIGNED_BYTE, bitmap)
      gl!.generateMipmap(gl!.TEXTURE_2D)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
      textures.set(image, texture)
    }
    bitmap.close()
  }

  const loadOnce = (image: HTMLImageElement) => {
    if (!loading.has(image)) { loading.set(image, load(image).catch(() => {})) }
    return loading.get(image)!
  }

  const progress = (elapsed: number, from: number, to: number) => Math.min(Math.max((elapsed - from) / (to - from), 0), 1)

  function draw ({ image, canvas }: Layer) {
    const { width, height } = canvas
    if (!width || !height) { return }
    if (source.width !== width || source.height !== height) {
      source.width = width
      source.height = height
    }
    gl!.viewport(0, 0, width, height)
    gl!.bindTexture(gl!.TEXTURE_2D, textures.get(image)!)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, width, height)
    context.drawImage(source, 0, 0)
  }

  return {
    async preload (images) {
      for (const image of images) {
        if (disposed) { return }
        await loadOnce(image)
      }
    },
    play (key, layers, onComplete) {
      if (gl.isContextLost() || !layers.every(({ image }) => textures.has(image))) { return false }
      const ratio = Math.min(window.devicePixelRatio, 2)
      for (const { canvas } of layers) {
        // Vide aussi le canvas
        canvas.width = canvas.offsetWidth * ratio
        canvas.height = canvas.offsetHeight * ratio
      }
      jobs.set(key, { layers, start: null, seed: Math.random() * 500, onComplete })
      return true
    },
    render (time) {
      for (const [key, job] of jobs) {
        job.start ??= time
        const elapsed = time - job.start
        if (elapsed >= DURATION || gl.isContextLost()) {
          jobs.delete(key)
          job.onComplete()
          continue
        }
        const wash = progress(elapsed, COLOR_START, DURATION)
        gl.uniform1f(uniform('ink'), progress(elapsed, 0, INK_END))
        gl.uniform1f(uniform('wash'), 1 - (1 - wash) ** 1.6)
        gl.uniform1f(uniform('seed'), job.seed)
        job.layers.forEach(draw)
      }
    },
    dispose () {
      disposed = true
      jobs.clear()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
