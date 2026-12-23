import { gsap } from '~/utils/gsap'
import { createProgram, FRAGMENT_HEADER, NOISE } from './shaders'

/** Lavis superposés au plus, quand on passe vite d'un projet à l'autre */
const MAX_WASHES = 8
/** Durées en secondes : la couleur se répand, puis s'efface quand on quitte le projet */
const SPREAD = 3.5
const FADE = 1.2

/** Chaque lavis part d'un point et se répand sur le gris. Le pigment se concentre sur son bord, puis s'égalise. */
const FRAGMENT = `${FRAGMENT_HEADER}${NOISE}
const vec3 PAPER = vec3(${(245 / 255).toFixed(5)});
uniform vec2 size;
uniform float strength;
uniform vec3 tints[${MAX_WASHES}];
/** Origine, avancée de 0 à 1 et graine du bruit */
uniform vec4 washes[${MAX_WASHES}];
uniform float opacities[${MAX_WASHES}];
uniform int count;

/** Le pigment se dépose inégalement : plus clair ici, plus dense là */
vec3 density (vec3 tint, float amount) {
  return pow(tint, vec3(amount));
}

void main () {
  vec2 point = vec2(uv.x, 1.0 - uv.y) * size;
  float grain = fbm(point * 0.09);
  float pools = fbm(point * 0.0045 + 30.0);
  float settled = 0.3 + 0.95 * pools + 0.25 * (grain - 0.5);
  color = vec4(PAPER, 1.0);

  for (int i = 0; i < count; i++) {
    vec4 wash = washes[i];
    vec2 away = (point - wash.xy) / size.x;
    // Le bord s'effiloche en langues, plus larges que le grain
    float tongues = fbm(point * 0.007 + wash.w) - fbm(wash.xy * 0.007 + wash.w);
    float reach = length(away * vec2(1.0, 1.4)) * 0.8 + tongues * 0.55 + (grain - 0.5) * 0.05;
    float wet = wash.z * 1.45 - reach;
    float cover = smoothstep(0.0, 0.035, wet);
    float rim = cover * (1.0 - smoothstep(0.0, 0.11, wet)) * (1.0 - smoothstep(0.75, 1.0, wash.z));
    // Encore mouillé derrière le bord, le lavis est plus dilué
    float dilution = 1.0 - 0.4 * (1.0 - smoothstep(0.05, 0.6, wet)) * (1.0 - wash.z);
    color.rgb = mix(color.rgb, density(tints[i], settled * dilution + 0.9 * rim), cover * opacities[i]);
  }
  color.rgb = mix(PAPER, color.rgb, strength);
}`

interface Wash {
  tint: number[]
  x: number
  y: number
  seed: number
  /** De 0 à 1, animés par GSAP */
  progress: number
  opacity: number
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

  let washes: Wash[] = []
  const fading = new WeakSet<Wash>()
  let dirty = true
  const invalidate = () => { dirty = true }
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
      if (washes.length === MAX_WASHES) { gsap.killTweensOf(washes.shift()!) }
      const wash: Wash = { tint: toRgb(hex), x, y, seed: Math.random() * 500, progress: 0, opacity: 1 }
      washes.push(wash)
      gsap.to(wash, { progress: 1, duration: instant ? 0 : SPREAD, ease: 'power2.inOut', onUpdate: invalidate })
    },
    /** Efface les couleurs présentes, même en cours de route : la bande revient au gris */
    fade () {
      for (const wash of washes) {
        if (fading.has(wash)) { continue }
        fading.add(wash)
        gsap.to(wash, {
          opacity: 0,
          duration: instant ? 0 : FADE,
          ease: 'power2.inOut',
          onUpdate: invalidate,
          onComplete: () => {
            gsap.killTweensOf(wash)
            washes = washes.filter(other => other !== wash)
            invalidate()
          },
        })
      }
    },
    render () {
      if (state.strength !== lastStrength) { dirty = true }
      if (!dirty || gl.isContextLost()) { return }
      lastStrength = state.strength
      dirty = false
      gl.uniform2f(uniform('size'), canvas.width, canvas.height)
      gl.uniform1f(uniform('strength'), state.strength)
      gl.uniform1i(uniform('count'), washes.length)
      if (washes.length) {
        gl.uniform3fv(uniform('tints'), washes.flatMap(({ tint }) => tint))
        gl.uniform4fv(uniform('washes'), washes.flatMap(({ x, y, progress, seed }) => [x, y, progress, seed]))
        gl.uniform1fv(uniform('opacities'), washes.map(({ opacity }) => opacity))
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose () {
      gsap.killTweensOf([...washes, state])
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
