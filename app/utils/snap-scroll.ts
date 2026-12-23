import { clamp } from '~/utils/geometry'

/** Part du geste transmise à la liste */
const GAIN = 0.7
/** Part de l'écart entre deux arrêts à parcourir pour changer d'arrêt ; en dessous, on revient au départ */
const THRESHOLD = 0.12
/** Sans événement pendant ce temps (ms), le geste est terminé */
const IDLE = 150
/** Temps minimal (ms) entre le calage et la reprise du défilement dans le même geste */
const COOLDOWN = 250
/** Lissage de la position vers sa cible, par image à 60 i/s */
const SMOOTHING = 0.12

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/**
 * Défilement libre qui finit toujours sur un arrêt. La molette déplace une cible, que la position rejoint
 * en douceur. Quand le geste faiblit, la cible se cale sur l'arrêt le plus proche et la fin d'inertie est ignorée.
 */
export function createSnapScroll () {
  /** Positions d'arrêt, en pixels et dans l'ordre */
  let stops = [0]
  /** Arrêt d'où part le geste */
  let origin = 0
  let target = 0
  let position = 0
  let locked = false
  let lockedAt = 0
  let lastEventAt = 0
  /** Temps écoulé (ms) sans événement, compté image par image */
  let idle = Infinity
  let deltas: number[] = []

  const nearest = (value: number) =>
    stops.reduce((best, stop, index) => Math.abs(stop - value) < Math.abs(stops[best]! - value) ? index : best, 0)

  function goTo (index: number) {
    origin = clamp(0, stops.length - 1, index)
    target = stops[origin]!
  }

  /** Cale la cible. Un petit geste suffit pour avancer d'un arrêt */
  function snap () {
    const moved = target - stops[origin]!
    const index = nearest(target)
    const neighbour = clamp(0, stops.length - 1, origin + Math.sign(moved))
    const step = Math.abs(stops[neighbour]! - stops[origin]!)
    goTo(index === origin && Math.abs(moved) > step * THRESHOLD ? neighbour : index)
  }

  /** `now` : horodatage de l'événement, fiable même si la page a été bloquée un instant */
  function push (delta: number, now: number) {
    const reversed = deltas.length > 0 && Math.sign(delta) !== Math.sign(deltas.at(-1)!)
    if (now - lastEventAt > IDLE || reversed) {
      deltas = []
      locked = false
      origin = nearest(target)
    }
    lastEventAt = now
    idle = 0
    deltas = [...deltas.slice(-24), delta]
    // L'inertie ralentit toujours ; une vitesse stable ou en hausse vient de la main
    const recent = Math.abs(average(deltas.slice(-5)))
    const overall = Math.abs(average(deltas))

    if (locked) {
      if (now - lockedAt < COOLDOWN || recent < overall || recent < 4) { return }
      locked = false
    }
    target = clamp(stops[0]!, stops.at(-1)!, target + delta * GAIN)
    if (recent < 8 && recent < overall * 0.6) {
      snap()
      locked = true
      lockedAt = now
    }
  }

  /** Avance d'une image d'animation. `deltaRatio` : durée de l'image rapportée à 60 i/s */
  function tick (deltaRatio: number) {
    // Une image très longue ne compte pas comme une pause : des événements attendent peut-être
    const wasActive = idle <= IDLE
    idle += Math.min(deltaRatio, 2) * 1000 / 60
    if (wasActive && idle > IDLE && !locked) { snap() }
    position += (target - position) * (1 - (1 - SMOOTHING) ** deltaRatio)
    if (Math.abs(target - position) < 0.1) { position = target }
    return position
  }

  return {
    push,
    tick,
    goTo,
    /** Change les arrêts et se place sur l'un d'eux, sans animation */
    reset (values: number[], index: number) {
      stops = values.length ? values : [0]
      goTo(index)
      position = target
      idle = Infinity
      locked = false
      deltas = []
    },
    /** Reprend depuis une autre position, vers le même arrêt */
    moveFrom (value: number) { position = value },
    /** Retard de la position sur sa cible */
    lag: () => target - position,
    /** Arrêt le plus proche de la position affichée, et celui de la cible */
    index: () => nearest(position),
    targetIndex: () => nearest(target),
    /** Arrêté à l'œil : les derniers pixels ne comptent pas */
    isResting: () => Math.abs(target - position) < 2 && (idle > IDLE || locked),
  }
}
