<script setup lang="ts">
import type { ProjectImage } from '~/types/content'
import { gsap } from '~/utils/gsap'
import { clamp, rectQuad, toClipPath } from '~/utils/geometry'
import type { Quad } from '~/utils/geometry'
import { isBelow } from '~/utils/breakpoints'
import { createWheelSteps, readWheel } from '~/utils/wheel-steps'

const props = defineProps<{ images: ProjectImage[] }>()
const emit = defineEmits<{ pressed: [], released: [] }>()

type Direction = 1 | -1
/** Rayon d'attraction des flèches, et part de la largeur à parcourir pour changer d'image */
const GRAB = 150
const THRESHOLD = 0.25
/** Opacité maximale du voile gris pendant un changement d'image */
const VEIL_OPACITY = 0.6
/** Luminosité (0 à 1) d'un fond blanc sous le voile : le gris du panneau de texte, `--grey` */
const VEIL_GREY = 245 / 255
/** Hauteur (part de l'écran) dont la flèche monte au milieu du trajet, au scroll */
const SCROLL_RISE = 0.1
/** Avance (part du scroll) du coin du bas sur celui du haut */
const CORNER_LAG = 0.1
/** Au-delà de ce déplacement (px) ou de cette durée (ms), un appui est un glissement et non un clic */
const TAP_DISTANCE = 6
const TAP_DURATION = 300

const root = useTemplateRef<HTMLElement>('root')
const slides = useTemplateRef<HTMLElement[]>('slides')
const active = ref(0)
const next = ref<number | null>(null)
const pressed = ref(false)
const animated = ref(false)
/** Images à charger : l'image affichée et ses voisines d'abord, les autres une fois la page entrée */
const loadAll = ref(false)
const wrap = (index: number) => (index + props.images.length) % props.images.length
const shouldLoad = (index: number) => loadAll.value || [active.value, wrap(active.value + 1), wrap(active.value - 1)].includes(index)

const pointer = usePointer()
let direction: Direction = 1
let holding = false
let goNext = false
let startX = 0
let startY = 0
let pressedAt = 0
let quads: Quad[] = []
let settling: gsap.core.Timeline | undefined
let trigger: HTMLElement | null = null

// Défilement à la molette : `base` est l'étape de l'image affichée, la partie restante révèle la suivante
const wheel = createWheelSteps()
let scrolling = false
let base = 0

const wrapperOf = (dir: Direction) => root.value!.querySelector<HTMLElement>(dir === 1 ? '.trigger-wrapper.next' : '.trigger-wrapper.previous')!
const border = () => isBelow('ultraSmall') ? 40 : 60
const size = () => ({ width: root.value!.offsetWidth, height: root.value!.offsetHeight })
const imageOf = (index: number) => slides.value![index]!.querySelector<HTMLElement>('.visual')!
const moveX = (target: Quad[keyof Quad][], x: number) => gsap.to(target, { x, duration: 0.3, ease: 'power1.out', overwrite: true })

const applyClip = (index: number) => { slides.value![index]!.style.clipPath = toClipPath(quads[index]!) }

/**
 * Voile gris, de 0 à 1. Le filtre rend comme un calque semi-transparent par-dessus, sans filet clair le
 * long de la découpe : il ramène le blanc à `white` et le noir à `black`.
 */
function applyVeil (index: number, amount: number) {
  const white = 1 - (1 - VEIL_GREY) * amount
  const black = white - (1 - VEIL_OPACITY * amount)
  const brightness = white + black
  slides.value![index]!.style.filter = amount
    ? `contrast(${((white - black) / brightness).toFixed(4)}) brightness(${brightness.toFixed(4)})`
    : ''
}

/** Découpe les deux images. Un voile gris monte sur celle qui part et s'estompe sur celle qui arrive */
function applyReveal () {
  applyClip(active.value)
  applyClip(next.value!)
  const { p1, p2, p3, p4 } = quads[next.value!]!
  const revealed = clamp(0, 1, (p2.x + p3.x - p1.x - p4.x) / 2 / size().width)
  applyVeil(active.value, revealed)
  applyVeil(next.value!, 1 - revealed)
}

function resetClips () {
  const { width, height } = size()
  for (const quad of quads) { gsap.killTweensOf(Object.values(quad)) }
  quads = props.images.map(() => rectQuad(0, 0, width + 1, height))
  quads.forEach((_, index) => {
    applyClip(index)
    applyVeil(index, 0)
  })
}

function prepare (dir: Direction) {
  const { width, height } = size()
  direction = dir
  trigger = wrapperOf(dir).querySelector<HTMLElement>('.trigger')
  gsap.to(trigger!.querySelector('.background'), { x: 0, y: 0, duration: 0.3, ease: 'power1.out', overwrite: true })
  next.value = wrap(active.value + dir)
  quads[next.value] = rectQuad(dir === 1 ? width : 0, 0, 0, height)
  applyClip(next.value)
  gsap.set(imageOf(next.value), { x: dir * (30 + 0.25 * width) })
  pressed.value = true
}

function press (dir: Direction, event: PointerEvent) {
  if (event.button || animated.value || isRevealing() || props.images.length < 2) { return }
  stopScrolling()
  startX = pointer.x
  startY = pointer.y
  pressedAt = performance.now()
  goNext = false
  prepare(dir)
  holding = true
  emit('pressed')
}

function release () {
  if (!holding) { return }
  goNext = (startX - pointer.x) * direction >= size().width * THRESHOLD
  if (isTapOnVideo()) { held.value = !held.value }
  settle()
  emit('released')
}

/** Termine le geste : va au bout, ou revient à l'image de départ. L'état final n'est posé qu'à l'arrivée */
function settle () {
  holding = false
  animated.value = true
  const { width } = size()
  const from = quads[active.value]!
  const to = quads[next.value!]!
  const vars = { duration: 0.45, ease: 'power3.out', overwrite: true }
  settling?.kill()
  settling = gsap.timeline({ onComplete: goNext ? apply : finish })
  const moveTo = (points: Quad[keyof Quad][], x: number) => settling!.to(points, { ...vars, x }, 0)
  if (goNext) {
    moveTo(Object.values(from), direction === 1 ? -2 : width + 2)
    moveTo([to.p1, to.p4], 0)
    moveTo([to.p2, to.p3], width + 1)
  } else {
    moveTo([from.p1, from.p4], 0)
    moveTo([from.p2, from.p3], width + 1)
    moveTo(Object.values(to), direction === 1 ? width + 2 : -2)
  }
  settling.to(imageOf(next.value!), { ...vars, x: goNext ? 0 : direction * 0.25 * width }, 0)
  settling.to(trigger, { ...vars, x: goNext ? -direction * (width - 2 * border()) : 0, y: 0 }, 0)
}

// Vidéos : seule celle du visuel affiché joue, et seulement quand il est entièrement découvert
const entered = ref(false)
const onScreen = ref(true)
const pageVisible = ref(true)
/** En pause jusqu'au prochain clic : lecture refusée par le navigateur, ou arrêtée par le visiteur */
const held = ref(false)
/** Vidéos illisibles : il ne reste que leur image d'attente */
const broken = ref<number[]>([])
let observer: IntersectionObserver | undefined

const videoOf = (index: number) => slides.value?.[index]?.querySelector('video')
const activeVideo = computed(() => broken.value.includes(active.value) ? undefined : props.images[active.value]?.video)
const ready = computed(() => entered.value && next.value === null && !!activeVideo.value)
const playing = computed(() => ready.value && onScreen.value && pageVisible.value && !held.value)
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** La vidéo affichée se charge en entier, ses voisines juste assez pour montrer leur première image */
function preloadOf (index: number) {
  if (index === active.value && entered.value) { return 'auto' }
  return [active.value, wrap(active.value + 1), wrap(active.value - 1)].includes(index) ? 'metadata' : 'none'
}

/** Sans image d'attente, `#t` force Safari sur iPhone à dessiner la première image */
const videoSrc = (image: ProjectImage) => image.url ? image.video!.url : `${image.video!.url}#t=0.001`

function play () {
  const video = videoOf(active.value)
  if (!video) { return }
  video.muted = !activeVideo.value?.sound
  video.play().catch((error: DOMException) => {
    // Vidéo avec le son, ou iPhone en économie d'énergie : le navigateur attend un clic
    if (error.name === 'NotAllowedError' && playing.value && video === videoOf(active.value)) { held.value = true }
  })
}

/** Dans le clic lui-même : sur iPhone, une lecture lancée plus tard serait refusée */
function togglePlay () {
  held.value = !held.value
  if (playing.value) { play() }
}

/** Pause venue du système : appel entrant, casque débranché… */
function onPause (index: number) {
  if (index === active.value && playing.value && videoOf(index)!.paused) { held.value = true }
}

function isTapOnVideo () {
  const rect = activeVideo.value && videoOf(active.value)?.getBoundingClientRect()
  return !!rect && performance.now() - pressedAt < TAP_DURATION
    && Math.hypot(pointer.x - startX, pointer.y - startY) < TAP_DISTANCE
    && pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom
}

const onVisibility = () => { pageVisible.value = !document.hidden }

watch([playing, active], ([shouldPlay, index], [, previous]) => {
  if (index !== previous) { videoOf(previous)?.pause() }
  if (shouldPlay) { play() } else { videoOf(index)?.pause() }
})

/** Changement direct, au clavier */
function go (dir: Direction) {
  if (animated.value || holding || isRevealing() || props.images.length < 2) { return }
  stopScrolling()
  prepare(dir)
  goNext = true
  settle()
}

function finish () {
  resetClips()
  if (next.value !== null) {
    const image = imageOf(next.value)
    gsap.killTweensOf(image)
    gsap.set(image, { x: 0 })
  }
  next.value = null
  pressed.value = false
  animated.value = false
  goNext = false
  trigger = null
}

function apply () {
  const wrapper = wrapperOf(direction)
  gsap.killTweensOf(trigger)
  active.value = next.value!
  held.value = reducedMotion()
  gsap.set(trigger, { x: 0, y: 0 })
  gsap.fromTo(wrapper, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' })
  finish()
}

/** Une flèche proche de la souris attire son halo */
function renderMagnet (dir: Direction) {
  const wrapper = wrapperOf(dir)
  const rect = wrapper.getBoundingClientRect()
  const dx = pointer.x - rect.x - rect.width / 2
  const dy = pointer.y - rect.y - rect.height / 2
  const force = gsap.parseEase('power1.out')(1 - Math.min(GRAB, Math.hypot(dx, dy)) / GRAB)
  const near = force > 0 && !goNext && !pointer.isTouch && pointer.moved
  wrapper.querySelector('.trigger')!.classList.toggle('near', near)
  gsap.to(wrapper.querySelector('.background'), { x: near ? dx * force : 0, y: near ? dy * force : 0, duration: 0.5, ease: 'power1.out', overwrite: true })
}

type Move = (target: Quad[keyof Quad][], x: number) => void
const setX: Move = (points, x) => { for (const point of points) { point.x = x } }

/** Inclinaison du bord selon la hauteur de la flèche */
const slantAt = (y: number, height: number) => 200 * (y / height - 0.5)

/** Place le bord entre l'image affichée et la suivante, qui dépasse de 2px dessous pour ne pas laisser de trait clair */
function splitAt (x: number, slant: number, width: number, move: Move) {
  const from = quads[active.value]!
  const to = quads[next.value!]!
  if (direction === 1) {
    move([from.p1, from.p4], 0)
    move([from.p2], x + slant)
    move([from.p3], x - slant)
    move([to.p1], x - 2 + slant)
    move([to.p4], x - 2 - slant)
    move([to.p2, to.p3], width + 1)
  } else {
    move([from.p2, from.p3], width + 1)
    move([from.p1], x - slant)
    move([from.p4], x + slant)
    move([to.p2], x + 2 - slant)
    move([to.p3], x + 2 + slant)
    move([to.p1, to.p4], 0)
  }
}

/** Le bord entre les deux images suit le pointeur et s'incline selon sa hauteur */
function renderHold (width: number, height: number) {
  const rect = root.value!.getBoundingClientRect()
  const edge = border()
  const x = clamp(edge, width - edge, pointer.x - rect.x)
  const y = clamp(edge, height - edge, pointer.y - rect.y)
  const wrapper = wrapperOf(direction)
  gsap.to(trigger, {
    x: x - wrapper.offsetLeft - wrapper.offsetWidth / 2,
    y: y - wrapper.offsetTop - wrapper.offsetHeight / 2,
    duration: 0.3,
    ease: 'power1.out',
    overwrite: true,
  })
  const slant = slantAt(y, height)
  const progress = clamp(0, 1, (direction === 1 ? width - edge - x : x - edge) / (width - 2 * edge))
  splitAt(x, slant, width, moveX)
  gsap.to(imageOf(next.value!), { x: 0.25 * width * direction * (1 - progress), duration: 0.3, ease: 'power1.out', overwrite: true })
}

function onWheel (event: WheelEvent) {
  if (props.images.length < 2 || isBelow('xtraSmall')) { return }
  const { delta } = readWheel(event)
  if (!delta) { return }
  // Même quand le geste est ignoré : un balayage horizontal ferait revenir le navigateur en arrière
  event.preventDefault()
  if (isTransitioning() || holding || animated.value) { return }
  scrolling = true
  wheel.push(delta, event.timeStamp)
}

/** La molette découvre une image. Faux pendant la fin d'inertie, une fois calé */
const isRevealing = () => scrolling && next.value !== null

function stopScrolling () {
  if (!scrolling) { return }
  scrolling = false
  base = 0
  wheel.reset()
  putAway()
}

/** Range l'image en cours de découverte */
function putAway () {
  if (next.value === null) { return }
  gsap.set(trigger, { x: 0, y: 0 })
  finish()
}

/** Trajet (0 à 1) d'un coin du bord, qui part `delay` après le début du scroll et ralentit aux extrémités */
function cornerAt (progress: number, delay: number) {
  const t = clamp(0, 1, (progress - delay) / (1 - CORNER_LAG))
  return t - 0.3 * Math.sin(2 * Math.PI * t) / (2 * Math.PI)
}

/**
 * Le bord se déplie depuis le côté : le coin du bas part le premier, celui du haut le suit. Arrivé en face,
 * le coin du bas s'arrête et le bord se replie sur lui. La flèche suit le bord en décrivant une courbe.
 */
function renderScroll () {
  const position = wheel.tick(gsap.ticker.deltaRatio())
  while (Math.abs(position - base) >= 1) {
    const dir: Direction = position > base ? 1 : -1
    if (next.value === null || direction !== dir) { turn(dir) }
    base += dir
    apply()
  }
  const offset = position - base
  if (offset === 0) {
    putAway()
    if (wheel.isResting()) { stopScrolling() }
    return
  }
  const dir: Direction = offset > 0 ? 1 : -1
  if (next.value === null || direction !== dir) { turn(dir) }

  const { width, height } = size()
  const edge = border()
  const progress = Math.abs(offset)
  const wrapper = wrapperOf(direction)
  // Distances parcourues par les coins, comptées depuis le côté de départ
  const top = width * cornerAt(progress, CORNER_LAG)
  const bottom = width * cornerAt(progress, 0)
  const middle = (top + bottom) / 2
  splitAt(direction === 1 ? width - middle : middle, (bottom - top) / 2, width, setX)
  gsap.set(imageOf(next.value!), { x: 0.25 * width * direction * (1 - progress) })

  const riseAt = (t: number) => SCROLL_RISE * window.innerHeight * Math.sin(Math.PI * t)
  const restY = wrapper.offsetTop + wrapper.offsetHeight / 2
  const travel = width - 2 * edge
  const along = top + (bottom - top) * (restY - riseAt(progress)) / height
  const travelled = clamp(0, travel, along - edge)
  gsap.set(trigger, { x: -direction * travelled, y: -riseAt(travelled / travel) })
  applyReveal()
}

/** Prépare l'image du côté `dir`, après avoir rangé celle de l'autre côté */
function turn (dir: Direction) {
  putAway()
  prepare(dir)
  gsap.killTweensOf(trigger)
}

function render () {
  if (scrolling) {
    renderScroll()
    return
  }
  if (!holding && !animated.value) {
    if (!isTransitioning()) {
      renderMagnet(-1)
      renderMagnet(1)
    }
    return
  }
  if (next.value === null) { return }
  const { width, height } = size()
  if (holding) { renderHold(width, height) }
  applyReveal()
}

function onKeydown (event: KeyboardEvent) {
  if (isTransitioning()) { return }
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { go(1) }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { go(-1) }
}

function onResize () {
  stopScrolling()
  if (!holding && !animated.value) { resetClips() }
}

onMounted(() => {
  resetClips()
  held.value = reducedMotion()
  onVisibility()
  document.addEventListener('visibilitychange', onVisibility)
  // Sur mobile, le visuel sort de l'écran quand on descend lire le texte
  observer = new IntersectionObserver((entries) => { onScreen.value = entries.at(-1)!.isIntersecting })
  observer.observe(root.value!)
  gsap.ticker.add(render)
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onResize)
})

function stop () {
  entered.value = false
  observer?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
  settling?.kill()
  gsap.ticker.remove(render)
  window.removeEventListener('pointerup', release)
  window.removeEventListener('pointercancel', release)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onResize)
}
onBeforeUnmount(stop)

defineExpose({
  stop,
  onWheel,
  /** Page entrée : charge les autres images et lance la vidéo */
  start: () => {
    loadAll.value = true
    entered.value = true
  },
})
</script>

<template>
  <div ref="root" class="slider" :class="{ pressed, animated }" role="group" aria-roledescription="carrousel">
    <div
      v-for="(image, index) in images"
      :key="image.video?.url ?? image.url"
      ref="slides"
      class="slide"
      :class="{ active: index === active, next: index === next }"
      :aria-hidden="index !== active"
    >
      <video
        v-if="image.video"
        class="visual"
        :src="videoSrc(image)"
        :poster="(shouldLoad(index) && image.url) || undefined"
        :preload="preloadOf(index)"
        :aria-label="image.alt"
        :muted="!image.video.sound"
        loop
        playsinline
        disablepictureinpicture
        @pause="onPause(index)"
        @error="broken.push(index)"
      />
      <img v-else class="visual" :src="shouldLoad(index) ? image.url : undefined" :alt="image.alt" draggable="false">
    </div>

    <button
      v-if="activeVideo"
      type="button"
      class="play"
      :class="{ shown: ready && held, paused: held }"
      :aria-label="held ? 'Lire la vidéo' : 'Mettre la vidéo en pause'"
      @pointerdown.stop
      @click="togglePlay"
    />

    <template v-if="images.length > 1">
      <p class="pagination" aria-live="polite"><span class="current">{{ active + 1 }}</span> / {{ images.length }}</p>
      <div
        v-for="side in ([{ name: 'previous', dir: -1, label: 'Image précédente' }, { name: 'next', dir: 1, label: 'Image suivante' }] as const)"
        :key="side.name"
        class="trigger-wrapper"
        :class="side.name"
      >
        <button type="button" class="trigger" :aria-label="side.label" @pointerdown.stop="press(side.dir, $event)" @keydown.enter.prevent="go(side.dir)" @keydown.space.prevent="go(side.dir)">
          <span class="background"><span /></span>
          <span class="inner"><span /><span /></span>
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.slider {
  position: relative;
  width: 100%;
  height: 100%;
  /* `!important` : Draggable pose `pan-x` sur tous les éléments de la page, et le navigateur prendrait la main */
  touch-action: none !important;
}

.slider.animated * {
  pointer-events: none;
}

.slide {
  position: absolute;
  inset: 0;
  display: grid;
  /* Sans taille explicite, la rangée prend celle de l'image, qui déborde des fenêtres larges et peu hautes */
  grid-template: 100% / 100%;
  place-items: center;
  background: var(--white);
  visibility: hidden;
}

.slide.active,
.slide.next {
  visibility: visible;
}

.slide.active {
  z-index: 2;
}

.slide.next {
  z-index: 1;
}

.visual {
  display: block;
  width: min(100% - 120px, 800px);
  height: min(100% - 120px, 800px);
  object-fit: contain;
}

img.visual:not([src]) {
  visibility: hidden;
}

/* Invisible pendant la lecture, sauf au clavier : le visuel se glisse alors comme une image */
.play {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 6;
  width: 80px;
  height: 80px;
  margin: -40px 0 0 -40px;
  border-radius: 50%;
  background: var(--grey);
  opacity: 0;
  pointer-events: none;
  touch-action: manipulation !important;
  transition: opacity 0.3s var(--ease-out-quad), scale 0.3s var(--ease-out-quad);
}

.play.shown,
.play:focus-visible {
  opacity: 1;
}

.play.shown {
  pointer-events: auto;
}

.pressed .play {
  opacity: 0;
  pointer-events: none;
}

/* Deux barres (pause), ou un triangle décalé pour paraître centré (lecture) */
.play::before {
  position: absolute;
  inset: 32px 33px;
  border: solid var(--black);
  border-width: 0 4px;
  content: '';
}

.play.paused::before {
  inset: 31px 30px 31px 34px;
  border: 0;
  background: var(--black);
  clip-path: polygon(0 0, 100% 50%, 0 100%);
}

@media (hover: hover) {
  .play:hover {
    scale: 1.1;
  }
}

.pagination {
  position: absolute;
  bottom: 55px;
  left: 49px;
  z-index: 6;
  font-size: 10px;
  line-height: 10px;
  pointer-events: none;
  user-select: none;
  transition: opacity 0.3s var(--ease-out-quad);
}

.pressed .pagination {
  opacity: 0;
}

.current {
  display: inline-block;
  min-width: 5px;
  font-weight: 700;
}

.trigger-wrapper {
  position: absolute;
  bottom: 30px;
  z-index: 5;
  width: 60px;
  height: 60px;
}

.previous { left: 30px; }
.next.trigger-wrapper { right: 30px; }

.trigger {
  position: absolute;
  inset: 0;
  display: block;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  touch-action: none;
}

/* Chaque flèche réagit sur toute une moitié de l'image */
.trigger::before {
  position: absolute;
  bottom: -30px;
  width: 30.55555vw;
  height: 100vh;
  content: '';
}

.previous .trigger::before { left: -30px; }
.next .trigger::before { right: -30px; }

.background {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 61px;
  height: 61px;
  margin: -31px 0 0 -31px;
  opacity: 0;
  transition: opacity 0.3s var(--ease-out-quad);
}

.background span {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: var(--grey);
  scale: 1.5;
  transition: scale 0.3s var(--ease-out-quad);
}

.inner {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition: opacity 0.3s var(--ease-out-quad);
}

.inner::before {
  position: absolute;
  top: 26px;
  left: 26px;
  width: 7px;
  height: 7px;
  background: var(--black);
  opacity: 0;
  content: '';
  rotate: 45deg;
}

.inner span {
  position: absolute;
  top: 27px;
  width: 5px;
  height: 5px;
  border: solid var(--black);
  transform: rotate(45deg);
  transition: transform 0.3s var(--ease-out-quad);
}

.inner span:first-child {
  left: 22px;
  border-width: 0 0 1px 1px;
}

.inner span:last-child {
  right: 23px;
  border-width: 1px 1px 0 0;
}

/* La flèche précédente, invisible au repos, n'apparaît que pressée */
.previous .inner {
  opacity: 0;
}

.trigger.near .background {
  opacity: 1;
}

.trigger.near .background span {
  scale: 1;
}

@media (hover: hover) {
  .trigger:hover .background {
    opacity: 1;
  }

  .trigger:hover .background span {
    scale: 1;
  }

  .trigger:hover .inner span:first-child {
    transform: rotate(45deg) translate(-2px, 2px);
  }

  .trigger:hover .inner span:last-child {
    transform: rotate(45deg) translate(2px, -2px);
  }
}

.pressed .trigger .background,
.pressed .trigger .inner {
  opacity: 1;
}

.pressed .trigger .background span {
  scale: 0.5;
}

.pressed .trigger .inner::before {
  opacity: 1;
  transition: opacity 0.2s cubic-bezier(0.55, 0.085, 0.68, 0.53) 0.2s;
}

.pressed .trigger .inner span:first-child {
  transform: rotate(45deg) translate(3px, -3px);
}

.pressed .trigger .inner span:last-child {
  transform: rotate(45deg) translate(-3px, 3px);
}

@media only screen and (max-width: 690px) {
  .visual {
    width: min(100% - 80px, 800px);
    height: min(100% - 80px, 800px);
  }

  .trigger::before {
    width: 50vw;
  }
}

@media only screen and (max-height: 450px), only screen and (max-width: 400px) {
  .pagination {
    bottom: 35px;
    left: 29px;
  }

  .trigger-wrapper {
    bottom: 10px;
  }

  .previous { left: 10px; }
  .next.trigger-wrapper { right: 10px; }
}
</style>
