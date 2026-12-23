import { gsap } from '~/utils/gsap'
import { FIELD_COLUMNS, FIELD_HEIGHT, FIELD_ROWS, FIELD_WIDTH } from './distance-field'
import { createProgram, FRAGMENT_HEADER, NOISE } from './shaders'

/** Lavis superposés au plus, quand on passe vite d'un projet à l'autre */
const MAX_WASHES = 8
/** Durées en secondes : la couleur se répand, puis s'efface quand on quitte le projet */
const SPREAD = 6
const FADE = 1.2

/** Chaque lavis part du contour d'un dessin et se répand sur le gris, comme s'il bavait. Le pigment se concentre sur son bord, puis s'égalise. */
const FRAGMENT = `${FRAGMENT_HEADER}${NOISE}
const vec3 PAPER = vec3(${(245 / 255).toFixed(5)});
uniform vec2 size;
uniform float strength;
uniform vec3 tints[${MAX_WASHES}];
uniform sampler2DArray fields;
/** Coin haut gauche et côté du dessin, puis distance à parcourir */
uniform vec4 boxes[${MAX_WASHES}];
/** Avancée de 0 à 1, graine du bruit et couche du champ de distance */
uniform vec3 washes[${MAX_WASHES}];
uniform float opacities[${MAX_WASHES}];
uniform int count;

/** Distance au dessin, en pixels. Au-delà du champ, on y ajoute le chemin restant */
float fromDrawing (vec2 point, vec4 box, float layer) {
  vec2 field = vec2(${FIELD_COLUMNS}.0, ${FIELD_ROWS}.0);
  vec2 at = ((point - box.xy) / box.z - 0.5) / field + 0.5;
  vec2 inside = clamp(at, 0.0, 1.0);
  return (texture(fields, vec3(inside, layer)).r + length((at - inside) * field)) * box.z;
}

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
    float progress = washes[i].x;
    float away = fromDrawing(point, boxes[i], washes[i].z) / boxes[i].w;
    // Le bord s'effiloche en langues, plus larges que le grain. Contre le dessin, il en suit le contour
    float tongues = fbm(point * 0.007 + washes[i].y) - 0.5;
    float ragged = smoothstep(0.0, 0.2, away);
    float reach = away * 0.85 + (tongues * 0.5 + (grain - 0.5) * 0.06) * ragged;
    float wet = progress * 1.45 - reach;
    float cover = smoothstep(0.0, 0.035, wet);
    float rim = cover * (1.0 - smoothstep(0.0, 0.11, wet)) * (1.0 - smoothstep(0.75, 1.0, progress));
    // Encore mouillé derrière le bord, le lavis est plus dilué
    float dilution = 1.0 - 0.4 * (1.0 - smoothstep(0.05, 0.6, wet)) * (1.0 - progress);
    color.rgb = mix(color.rgb, density(tints[i], settled * dilution + 0.9 * rim), cover * opacities[i]);
  }
  color.rgb = mix(PAPER, color.rgb, strength);
}`

/** Place du dessin dans la fenêtre */
export interface Box {
  x: number
  y: number
  size: number
}

interface Wash {
  tint: number[]
  layer: number
  place: () => Box
  box: Box
  seed: number
  /** De 0 à 1, animés par GSAP */
  progress: number
  opacity: number
}

const toRgb = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)

/** Lavis de couleur sur le fond de la bande de l'accueil, pour `count` dessins. Renvoie `null` sans WebGL 2 : la bande reste grise. */
export function createBandWash (canvas: HTMLCanvasElement, count: number, instant = false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) { return null }
  const { program, uniform } = createProgram(gl, FRAGMENT, 'lavis de la bande')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture())
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R16F, FIELD_WIDTH, FIELD_HEIGHT, Math.max(count, 1))
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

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
      for (const wash of washes) { wash.box = wash.place() }
      dirty = true
    },
    /** Enregistre le contour d'un dessin, calculé par `createDistanceField` */
    setShape (layer: number, field: Float32Array) {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, FIELD_WIDTH, FIELD_HEIGHT, 1, gl.RED, gl.FLOAT, field)
    },
    /** Répand une couleur depuis un dessin, après `delay` secondes */
    pour (hex: string, layer: number, place: () => Box, delay = 0) {
      if (washes.length === MAX_WASHES) { gsap.killTweensOf(washes.shift()!) }
      const wash: Wash = { tint: toRgb(hex), layer, place, box: place(), seed: Math.random() * 500, progress: 0, opacity: 1 }
      washes.push(wash)
      gsap.to(wash, { progress: 1, duration: instant ? 0 : SPREAD, delay: instant ? 0 : delay, ease: 'power2.out', onUpdate: invalidate })
    },
    /** Efface les couleurs présentes, même en cours de route : la bande revient au gris */
    fade () {
      for (const wash of washes) {
        if (fading.has(wash)) { continue }
        fading.add(wash)
        gsap.to(wash, {
          opacity: 0,
          duration: instant ? 0 : FADE,
          ease: 'power2.out',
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
        gl.uniform3fv(uniform('washes'), washes.flatMap(({ progress, seed, layer }) => [progress, seed, layer]))
        // La couleur a fini quand elle atteint le bout de la bande le plus éloigné du dessin
        gl.uniform4fv(uniform('boxes'), washes.flatMap(({ box: { x, y, size } }) => [x, y, size, Math.max(x + size / 4, canvas.width - x - size * 0.75)]))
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
