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
let changing = false
let startX = 0
let quads: Quad[] = []
let releaseTimer: ReturnType<typeof setTimeout> | undefined
let trigger: HTMLElement | null = null

// Défilement à la molette : `base` est l'étape de l'image affichée, la partie restante révèle la suivante
const wheel = createWheelSteps()
let scrolling = false
let base = 0

const wrapperOf = (dir: Direction) => root.value!.querySelector<HTMLElement>(dir === 1 ? '.trigger-wrapper.next' : '.trigger-wrapper.previous')!
const border = () => isBelow('ultraSmall') ? 40 : 60
const size = () => ({ width: root.value!.offsetWidth, height: root.value!.offsetHeight })
const imageOf = (index: number) => slides.value![index]!.querySelector('img')!
const moveX = (target: Quad[keyof Quad][], x: number) => gsap.to(target, { x, duration: 0.3, ease: 'power1.out', overwrite: true })

const applyClip = (index: number) => { slides.value![index]!.style.clipPath = toClipPath(quads[index]!) }

function resetClips () {
  const { width, height } = size()
  for (const quad of quads) { gsap.killTweensOf(Object.values(quad)) }
  quads = props.images.map(() => rectQuad(0, 0, width + 1, height))
  quads.forEach((_, index) => applyClip(index))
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
  goNext = false
  prepare(dir)
  holding = true
  emit('pressed')
}

function release () {
  if (!holding) { return }
  goNext = (startX - pointer.x) * direction >= size().width * THRESHOLD
  settle()
  emit('released')
}

/** Termine le geste : va au bout, ou revient à l'image de départ */
function settle () {
  holding = false
  animated.value = true
  clearTimeout(releaseTimer)
  releaseTimer = setTimeout(() => goNext ? apply() : finish(), 350)
}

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
  changing = false
  trigger = null
}

function apply () {
  changing = true
  const wrapper = wrapperOf(direction)
  gsap.killTweensOf(trigger)
  active.value = next.value!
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

/** Place le bord entre l'image affichée et la suivante */
function splitAt (x: number, slant: number, width: number, move: Move) {
  const from = quads[active.value]!
  const to = quads[next.value!]!
  if (direction === 1) {
    move([from.p1, from.p4], 0)
    move([from.p2], x - 1 + slant)
    move([from.p3], x - 1 - slant)
    move([to.p1], x + 1 + slant)
    move([to.p4], x + 1 - slant)
    move([to.p2, to.p3], width + 1)
  } else {
    move([from.p2, from.p3], width + 1)
    move([from.p1], x + 1 - slant)
    move([from.p4], x + 1 + slant)
    move([to.p2], x - 1 - slant)
    move([to.p3], x - 1 + slant)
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

function renderSettle (width: number) {
  const from = quads[active.value]!
  const to = quads[next.value!]!
  if (goNext) {
    if (!changing) { gsap.to(trigger, { x: -direction * (width - 2 * border()), y: 0, duration: 0.5, ease: 'power1.out', overwrite: true }) }
    moveX(Object.values(from), direction === 1 ? -2 : width + 2)
    moveX([to.p1, to.p4], 0)
    moveX([to.p2, to.p3], width + 1)
    gsap.to(imageOf(next.value!), { x: 0, duration: 0.3, ease: 'power1.out', overwrite: true })
  } else {
    gsap.to(trigger, { x: 0, y: 0, duration: 0.5, ease: 'power1.out', overwrite: true })
    moveX([from.p1, from.p4], 0)
    moveX([from.p2, from.p3], width + 1)
    moveX(Object.values(to), direction === 1 ? width + 2 : -2)
    gsap.to(imageOf(next.value!), { x: direction * 0.25 * width, duration: 0.3, ease: 'power1.out', overwrite: true })
  }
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

/** La flèche traverse l'image en ligne droite, à sa hauteur de repos ; le bord garde l'angle correspondant */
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
  const y = clamp(edge, height - edge, wrapper.offsetTop + wrapper.offsetHeight / 2)
  const slant = slantAt(y, height)
  // Le bord incliné part et arrive juste hors de l'image
  const reach = Math.abs(slant)
  const travelled = progress * (width + 2 * reach) - reach
  splitAt(direction === 1 ? width - travelled : travelled, slant, width, setX)
  gsap.set(imageOf(next.value!), { x: 0.25 * width * direction * (1 - progress) })
  gsap.set(trigger, { x: -direction * progress * (width - 2 * edge), y: 0 })
  applyClip(active.value)
  applyClip(next.value!)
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
  if (holding) { renderHold(width, height) } else { renderSettle(width) }
  applyClip(active.value)
  applyClip(next.value)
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
  gsap.ticker.add(render)
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onResize)
})

function stop () {
  clearTimeout(releaseTimer)
  gsap.ticker.remove(render)
  window.removeEventListener('pointerup', release)
  window.removeEventListener('pointercancel', release)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onResize)
}
onBeforeUnmount(stop)

defineExpose({ stop, onWheel, preload: () => { loadAll.value = true } })
</script>

<template>
  <div ref="root" class="slider" :class="{ pressed, animated }" role="group" aria-roledescription="carrousel">
    <div
      v-for="(image, index) in images"
      :key="image.url"
      ref="slides"
      class="slide"
      :class="{ active: index === active, next: index === next }"
      :aria-hidden="index !== active"
    >
      <img :src="shouldLoad(index) ? image.url : undefined" :alt="image.alt" draggable="false">
    </div>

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
  touch-action: none;
}

.slider.animated * {
  pointer-events: none;
}

.slide {
  position: absolute;
  inset: 0;
  display: grid;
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

.slide img {
  width: min(100% - 120px, 800px);
  height: min(100% - 120px, 800px);
  object-fit: contain;
}

.slide img:not([src]) {
  visibility: hidden;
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
  .slide img {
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
