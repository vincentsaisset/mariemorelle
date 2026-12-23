import { createProgram, FRAGMENT_HEADER, NOISE } from './shaders'

/** Lavis superposés au plus, quand on passe vite d'un projet à l'autre */
const MAX_WASHES = 4
/** Durée d'un lavis, en secondes */
const DURATION = 1.6

/** Chaque lavis part d'un point et recouvre le précédent. Le pigment se concentre sur son bord, puis s'égalise. */
const FRAGMENT = `${FRAGMENT_HEADER}${NOISE}
const vec3 PAPER = vec3(${(245 / 255).toFixed(5)});
uniform vec2 size;
uniform float strength;
uniform vec3 base;
uniform vec3 tints[${MAX_WASHES}];
/** Origine, avancée de 0 à 1 et graine du bruit */
uniform vec4 washes[${MAX_WASHES}];
uniform int count;

/** Le pigment se dépose inégalement : plus clair ici, plus dense là. Le gris de la bande, sans pigment, reste uni */
vec3 density (vec3 tint, float amount) {
  return tint == base && base.r == base.b ? base : pow(tint, vec3(amount));
}

void main () {
  vec2 point = vec2(uv.x, 1.0 - uv.y) * size;
  float grain = fbm(point * 0.09);
  float pools = fbm(point * 0.0045 + 30.0);
  float settled = 0.3 + 0.95 * pools + 0.25 * (grain - 0.5);
  color = vec4(density(base, settled), 1.0);

  for (int i = 0; i < count; i++) {
    vec4 wash = washes[i];
    vec2 away = (point - wash.xy) / size.x;
    // Le bord s'effiloche en langues, plus larges que le grain
    float tongues = fbm(point * 0.007 + wash.w);
    float reach = length(away * vec2(1.0, 1.4)) * 0.8 + (tongues - 0.5) * 0.55 + (grain - 0.5) * 0.05 + 0.2;
    float wet = wash.z * 1.45 - reach;
    float cover = smoothstep(0.0, 0.035, wet);
    float rim = cover * (1.0 - smoothstep(0.0, 0.11, wet)) * (1.0 - smoothstep(0.75, 1.0, wash.z));
    // Encore mouillé derrière le bord, le lavis est plus dilué
    float dilution = 1.0 - 0.4 * (1.0 - smoothstep(0.05, 0.6, wet)) * (1.0 - wash.z);
    color.rgb = mix(color.rgb, density(tints[i], settled * dilution + 0.9 * rim), cover);
  }
  color.rgb = mix(PAPER, color.rgb, strength);
}`

interface Wash {
  tint: number[]
  x: number
  y: number
  seed: number
  start: number | null
}

const toRgb = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)

/** Lavis de couleur sur le fond de la bande de l'accueil. Renvoie `null` sans WebGL 2 : la bande reste grise. */
export function createBandWash (canvas: HTMLCanvasElement, instant = false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) { return null }
  const { program, uniform } = createProgram(gl, FRAGMENT, 'lavis de la bande')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  let base = toRgb('#f5f5f5')
  let washes: Wash[] = []
  let dirty = true
  let lastStrength = 1
  /** Part de couleur, 0 pour revenir au gris. À animer avec GSAP */
  const state = { strength: 1 }

  return {
    state,
    resize (width: number, height: number) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
      dirty = true
    },
    /** Répand une couleur depuis un point de la fenêtre */
    pour (hex: string, x: number, y: number) {
      if (washes.length === MAX_WASHES) { base = washes.shift()!.tint }
      washes.push({ tint: toRgb(hex), x, y, seed: Math.random() * 500, start: null })
    },
    render (time: number) {
      if (state.strength !== lastStrength) { dirty = true }
      if ((!washes.length && !dirty) || gl.isContextLost()) { return }
      lastStrength = state.strength
      dirty = false
      const progress = washes.map((wash) => {
        wash.start ??= time
        const t = instant ? 1 : Math.min((time - wash.start) / DURATION, 1)
        // Part vite, puis ralentit en séchant
        return 1 - (1 - t) ** 2.2
      })
      gl.uniform2f(uniform('size'), canvas.width, canvas.height)
      gl.uniform1f(uniform('strength'), state.strength)
      gl.uniform3fv(uniform('base'), base)
      gl.uniform1i(uniform('count'), washes.length)
      if (washes.length) {
        gl.uniform3fv(uniform('tints'), washes.flatMap(({ tint }) => tint))
        gl.uniform4fv(uniform('washes'), washes.flatMap(({ x, y, seed }, i) => [x, y, progress[i]!, seed]))
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // Un lavis arrivé au bout recouvre tout ce qui le précède
      const done = progress.lastIndexOf(1)
      if (done >= 0) {
        base = washes[done]!.tint
        washes = washes.slice(done + 1)
        dirty = true
      }
    },
    dispose () { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
