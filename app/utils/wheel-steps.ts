import { clamp } from '~/utils/geometry'

/** Distance de défilement (px) pour aller d'une étape à la suivante */
const STEP_DISTANCE = 500
/** Part de l'étape à dépasser pour y aller ; en dessous, on revient au départ */
const THRESHOLD = 0.15
/** Sans événement pendant ce temps (ms), le geste est terminé */
const IDLE = 150
/** Temps minimal (ms) entre l'arrivée sur une étape et le départ vers la suivante */
const COOLDOWN = 400
/** Lissage de la position vers sa cible, par image à 60 i/s */
const SMOOTHING = 0.14

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/**
 * Cible de défilement découplée de la page : la molette fait avancer une position continue, qui se
 * cale sur des étapes entières. Un geste avance d'une étape au plus, inertie du trackpad comprise.
 */
export function createWheelSteps () {
  let origin = 0
  let target = 0
  let position = 0
  /** Étape atteinte : la fin du geste (inertie) est ignorée */
  let locked = false
  let lockedAt = 0
  let lastEventAt = 0
  /** Temps écoulé (ms) sans événement, compté image par image */
  let idle = 0
  let deltas: number[] = []

  const lock = (now: number) => {
    locked = true
    lockedAt = now
  }
  const snap = () => {
    const progress = target - origin
    target = Math.abs(progress) >= THRESHOLD ? origin + Math.sign(progress) : origin
  }

  /** `now` : horodatage de l'événement, fiable même si la page a été bloquée un instant */
  function push (delta: number, now: number) {
    if (now - lastEventAt > IDLE) { deltas = [] }
    lastEventAt = now
    idle = 0
    const reversed = deltas.length > 0 && Math.sign(delta) !== Math.sign(deltas.at(-1)!)
    if (reversed) { deltas = [] }
    deltas = [...deltas.slice(-24), delta]
    // L'inertie ralentit toujours ; une vitesse stable ou en hausse vient de la main
    const recent = Math.abs(average(deltas.slice(-5)))
    const overall = Math.abs(average(deltas))

    if (locked) {
      const pushed = now - lockedAt > COOLDOWN && deltas.length >= 10 && recent >= overall && recent >= 4
      if (!pushed && !reversed) { return }
      locked = false
      origin = target
    }
    target = clamp(origin - 1, origin + 1, target + delta / STEP_DISTANCE)
    if (Math.abs(target - origin) === 1) {
      lock(now)
    } else if (recent < 8 && recent < overall * 0.6) {
      // Fin d'inertie : on n'attend pas le dernier événement pour se caler
      snap()
      lock(now)
    }
  }

  /** Avance d'une image d'animation. `deltaRatio` : durée de l'image rapportée à 60 i/s */
  function tick (deltaRatio: number) {
    // Une image très longue ne compte pas comme une pause : des événements attendent peut-être
    idle += Math.min(deltaRatio, 2) * 1000 / 60
    if (idle > IDLE) {
      snap()
      origin = target
      locked = false
    }
    position += (target - position) * (1 - (1 - SMOOTHING) ** deltaRatio)
    if (Math.abs(target - position) < 0.002) { position = target }
    return position
  }

  function reset () {
    origin = target = position = 0
    idle = 0
    locked = false
    deltas = []
  }

  /** Arrêté sur une étape, inertie du geste terminée */
  const isResting = () => idle > IDLE && position === target

  return { push, tick, reset, isResting }
}

type Axis = 'x' | 'y'
let axis: Axis = 'y'
let axisAt = -Infinity

/**
 * Axe du geste en cours. Il est choisi au départ puis conservé : un balayage n'est jamais parfaitement
 * droit. Il ne change en route que si l'autre direction l'emporte nettement.
 */
function wheelAxis ({ deltaX, deltaY, timeStamp }: WheelEvent): Axis {
  const x = Math.abs(deltaX)
  const y = Math.abs(deltaY)
  const [current, other] = axis === 'x' ? [x, y] : [y, x]
  if (timeStamp - axisAt > IDLE) {
    axis = x > y ? 'x' : 'y'
  } else if (other >= 8 && other > current * 2) {
    axis = axis === 'x' ? 'y' : 'x'
  }
  axisAt = timeStamp
  return axis
}

/** Axe et défilement en pixels d'un événement de molette. `delta` est nul pour un zoom */
export function readWheel (event: WheelEvent) {
  const axis = wheelAxis(event)
  const raw = axis === 'x' ? event.deltaX : event.deltaY
  const scale = event.ctrlKey ? 0 : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1
  return { axis, delta: raw * scale }
}
