<script setup lang="ts">
import type { Project } from '~/types/content'
import type { EnterContext, ViewKind } from '~/composables/useView'
import { Draggable, SplitText, gsap } from '~/utils/gsap'
import { clamp, rectQuad, toClipPath } from '~/utils/geometry'
import type { Quad } from '~/utils/geometry'
import { isBelow } from '~/utils/breakpoints'
import { createBandWash } from '~/utils/painting/band-wash'
import { cutPaper } from '~/utils/painting/cut-paper'
import { createDistanceField } from '~/utils/painting/distance-field'
import { projectColors } from '~/utils/project-colors'
import MainMenu from '~/components/MainMenu.vue'

const props = defineProps<{ projects: Project[], heading: string }>()

const root = useTemplateRef<HTMLElement>('root')
const shape = useTemplateRef<HTMLElement>('shape')
const washCanvas = useTemplateRef<HTMLCanvasElement>('washCanvas')
const wrapper = useTemplateRef<HTMLElement>('wrapper')
const menu = useTemplateRef<InstanceType<typeof MainMenu>>('menu')

/** Projet dont l'image est affichée */
const activeUid = ref<string | null>(null)
const clickedUid = ref<string | null>(null)
/** Titre survolé, et côté par lequel la souris y est entrée */
const hoveredTitle = ref<{ uid: string, side: 'top' | 'bottom' } | null>(null)
const projectPath = (uid: string) => `/projet/${uid}`

const all = (selector: string, scope: Element | null = root.value) => gsap.utils.toArray<HTMLElement>(selector, scope)
const item = (uid: string | null) => all('.project').find(el => el.dataset.uid === uid) ?? null
const group = (uid: string) => all('.image-group').find(el => el.dataset.uid === uid) ?? null

// Bande grise : le même polygone découpe le fond et l'arrière-plan des images
let quad: Quad = rectQuad(0, 0, 0, 0)
let rest: Quad = quad
let hovered: Quad = quad
let lastClip = ''

const band = (height: number, gap: number) =>
  rectQuad(gap, (window.innerHeight - height) / 2, window.innerWidth - 2 * gap, height)

function measure () {
  if (isBelow('xtraSmall')) {
    rest = band(90, 0)
    hovered = band(90, 0)
  } else if (isBelow('medium')) {
    rest = band(150, 60)
    hovered = band(180, 40)
  } else {
    rest = band(200, 120)
    hovered = band(240, 100)
  }
}

const fullscreen = () => rectQuad(0, 0, window.innerWidth, window.innerHeight)
const POINTS = ['p1', 'p2', 'p3', 'p4'] as const
const setQuad = ({ p1, p2, p3, p4 }: Quad) => { quad = { p1: { ...p1 }, p2: { ...p2 }, p3: { ...p3 }, p4: { ...p4 } } }

let hoverTimeline: gsap.core.Timeline | undefined
let imageTimeline: gsap.core.Timeline | undefined
let draggable: Draggable | undefined
let split: SplitText | undefined
let small = false
const pointer = usePointer()

/** Mode tactile : la liste se fait glisser au lieu de suivre la souris */
const isDragMode = () => small || pointer.isTouch

// Lavis de la bande, à la couleur du projet : au survol, ou celle du projet affiché au toucher
let wash: ReturnType<typeof createBandWash> = null
let leaving = false
const cuts = new Map<string, Promise<void>>()

const layerOf = (uid: string) => props.projects.findIndex(project => project.uid === uid)

/** Retire le fond gris du dessin d'arrière-plan, qui cacherait la couleur, et relève le contour du dessin entier */
async function prepareDrawing (uid: string) {
  const target = group(uid)!
  const background = target.querySelector('canvas')!
  const foreground = target.querySelector<HTMLImageElement>('.image-out')!
  await Promise.all([cutPaper(target.querySelector('img')!, background), foreground.decode()])
  if (leaving) { return }
  wash?.setShape(layerOf(uid), createDistanceField([background, foreground]))
  target.classList.add('cut')
}

function cut (uid: string) {
  if (!cuts.has(uid)) { cuts.set(uid, prepareDrawing(uid)) }
  return cuts.get(uid)!
}

/** Le dessin bave dans la bande, dès qu'il apparaît */
async function pour (uid: string) {
  const touch = isDragMode()
  const target = group(uid)!
  const visible = Number(gsap.getProperty(target, 'opacity')) > 0.5
  wash?.fade()
  try { await cut(uid) } catch { return }
  // Entre-temps, on a pu quitter la page ou passer à un autre projet
  if (leaving || (touch ? activeUid.value : hoveredTitle.value?.uid) !== uid) { return }
  const color = projectColors[uid]
  if (!color) { return }
  const image = target.querySelector<HTMLElement>('.image-out')!
  wash?.pour(color, layerOf(uid), () => ({ x: image.offsetLeft, y: image.offsetTop, size: image.offsetWidth }), visible ? 0 : 0.4)
}

async function cutAll (first: string) {
  for (const uid of [first, ...props.projects.map(project => project.uid)]) {
    if (leaving) { return }
    await cut(uid).catch(() => {})
  }
}

const renderWash = () => wash?.render()

function reveal (uid: string) {
  if (uid === activeUid.value) { return }
  imageTimeline?.kill()
  imageTimeline = gsap.timeline()
  const hadImage = activeUid.value !== null
  if (hadImage) {
    imageTimeline.to(all('.image-group').filter(el => el.dataset.uid !== uid), { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0)
  }
  imageTimeline.to(group(uid), { opacity: 1, duration: 0.3, ease: 'power1.in' }, hadImage ? 0.2 : 0)
  activeUid.value = uid
  if (wash && isDragMode()) { pour(uid) }
}

/** Côté d'entrée : `pointerenter` précède `pointermove`, `pointer` contient donc encore la position d'avant l'entrée */
function entrySide (event: PointerEvent) {
  const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const y = pointer.moved ? pointer.y : event.clientY
  return y < top + height / 2 ? 'top' : 'bottom'
}

function onProjectEnter (uid: string, event: PointerEvent) {
  if (isTransitioning() || isDragMode() || event.pointerType === 'touch') { return }
  hoveredTitle.value = { uid, side: entrySide(event) }
  hoverTimeline?.kill()
  hoverTimeline = gsap.timeline()
    .to(quad.p2, { ...hovered.p2, duration: 0.3, ease: 'power3.out' }, 0)
    .to(quad.p4, { ...hovered.p4, duration: 0.3, ease: 'power3.in' }, 0)
    .to(quad.p1, { ...hovered.p1, duration: 0.3, ease: 'power3.out' }, 0.1)
    .to(quad.p3, { ...hovered.p3, duration: 0.3, ease: 'power3.in' }, 0.1)
  reveal(uid)
  if (wash) { pour(uid) }
}

function onProjectLeave () {
  hoveredTitle.value = null
  if (isTransitioning() || isDragMode()) { return }
  wash?.fade()
  hoverTimeline?.kill()
  hoverTimeline = gsap.timeline()
    .to(quad.p2, { ...rest.p2, duration: 0.3, ease: 'power1.in' }, 0)
    .to(quad.p4, { ...rest.p4, duration: 0.3, ease: 'power1.out' }, 0)
    .to(quad.p1, { ...rest.p1, duration: 0.3, ease: 'power1.in' }, 0.1)
    .to(quad.p3, { ...rest.p3, duration: 0.3, ease: 'power1.out' }, 0.1)
}

function onProjectClick (uid: string) {
  clickedUid.value = uid
  if (isDragMode()) { reveal(uid) }
}

/** Position de la liste correspondant à la hauteur de la souris */
const listTarget = () => -(wrapper.value!.offsetHeight - window.innerHeight) * pointerRatio().y

/** Décalages opposés des deux plans de l'image, selon la souris */
const parallax = () => {
  const { x, y } = pointerRatio()
  return { x: 20 * (x - 0.5), y: -7.5 * (y - 0.5) }
}

let follow: { list: gsap.QuickToFunc, skew: gsap.QuickToFunc[], front: gsap.QuickToFunc[], back: gsap.QuickToFunc[] } | undefined
function createFollow () {
  const to = (target: Element, property: string) => gsap.quickTo(target, property, { duration: 0.3, ease: 'power1.out' })
  const axes = (selector: string) => all(selector).flatMap(el => [to(el, 'x'), to(el, 'y')])
  return {
    list: to(wrapper.value!, 'y'),
    skew: all('.project').map(el => to(el, 'skewY')),
    front: axes('.image-out'),
    back: axes('.image-in'),
  }
}
function stopFollow () {
  follow = undefined
  gsap.killTweensOf([wrapper.value, ...all('.project'), ...all('.image')])
}

function render () {
  if (!isTransitioning() && !isDragMode()) {
    follow ??= createFollow()
    const target = listTarget()
    const skew = clamp(-30, 30, (wrapper.value!.getBoundingClientRect().top - target) / (window.innerHeight / 2) * 45)
    const offset = parallax()
    follow.list(target)
    follow.skew.forEach(set => set(skew))
    follow.front.forEach((set, i) => set(i % 2 ? offset.y : offset.x))
    follow.back.forEach((set, i) => set(i % 2 ? -offset.y : -offset.x))
  }
  const clip = toClipPath(quad)
  if (clip !== lastClip) {
    lastClip = clip
    shape.value!.style.setProperty('--clip', clip)
  }
}

// --- Glisser (mobile et écrans tactiles)

/** Position d'arrêt la plus proche, et projet qui s'y trouve */
function nearest (y: number) {
  const items = all('.project')
  if (small) {
    const height = items[0]!.offsetHeight
    const index = clamp(0, items.length - 1, Math.round(-y / height))
    return { y: -index * height, uid: items[index]!.dataset.uid! }
  }
  let top = 0
  for (const el of items) {
    if (-y - top <= el.offsetHeight / 2 || el === items.at(-1)) { return { y: -top, uid: el.dataset.uid! } }
    top += el.offsetHeight
  }
  return { y: 0, uid: items[0]!.dataset.uid! }
}

function checkDraggable () {
  if (!draggable) { return }
  if (isDragMode()) {
    stopFollow()
    draggable.enable()
  } else {
    draggable.disable()
  }
}

function initDraggable () {
  let lastY: number | null = null
  const straighten = () => gsap.to(all('.project'), { skewY: 0, duration: 0.3, ease: 'power1.out', overwrite: 'auto' })
  draggable = Draggable.create(wrapper.value, {
    type: 'y',
    zIndexBoost: false,
    edgeResistance: 0.85,
    bounds: root.value!,
    inertia: true,
    dragClickables: true,
    allowContextMenu: true,
    snap: {
      y: (value: number) => {
        const target = nearest(value)
        reveal(target.uid)
        return target.y
      },
    },
    onDrag () {
      if (lastY !== null) {
        const skew = clamp(-30, 30, (lastY - this.y) / (window.innerHeight / 8) * 45)
        gsap.to(all('.project'), { skewY: skew, duration: 0.3, ease: 'power1.out', overwrite: 'auto' })
      }
      lastY = this.y
    },
    onDragEnd () {
      lastY = null
      straighten()
    },
    onThrowComplete () { reveal(nearest(this.y).uid) },
  })[0]
  checkDraggable()
}

function onPointerDown (event: PointerEvent) {
  if (event.pointerType === 'touch') { checkDraggable() }
}

function onResize () {
  wash?.resize(window.innerWidth, window.innerHeight)
  small = isBelow('xtraSmall')
  measure()
  if (!isTransitioning()) {
    hoverTimeline?.kill()
    setQuad(rest)
    if (small && activeUid.value) { gsap.set(wrapper.value, { y: -offsetOf(activeUid.value) }) }
  }
  draggable?.applyBounds(root.value!)
  checkDraggable()
}

/** Distance entre le haut de la liste et un projet */
function offsetOf (uid: string) {
  const el = item(uid)
  const first = all('.project')[0]
  if (!el || !first) { return 0 }
  if (small) { return el.offsetTop - first.offsetTop }
  return el.offsetTop - first.offsetTop + el.offsetHeight / 2 - 55
}

// --- Transitions

const lineHeight = () => isBelow('small') ? 30 : 35
const isList = (kind: ViewKind | null) => kind === 'home' || kind === 'type'

/** Encadre chaque ligne des titres de deux copies semi-grasses, l'une au-dessus, l'autre en dessous */
function buildTitleRolls (lines: Element[]) {
  for (const line of lines) {
    const roll = document.createElement('span')
    roll.className = 'roll'
    roll.append(...line.childNodes)
    const copies = ['top', 'bottom'].map((side) => {
      const copy = document.createElement('span')
      copy.className = `roll-hover ${side}`
      copy.setAttribute('aria-hidden', 'true')
      copy.append(...[...roll.childNodes].map(node => node.cloneNode(true)))
      return copy
    })
    roll.append(...copies)
    line.append(roll)
  }
}

function enter ({ first, from, fromPath }: EnterContext) {
  small = isBelow('xtraSmall')
  measure()
  split = new SplitText(all('.project-name'), { type: 'lines', linesClass: 'line', aria: 'none' })
  buildTitleRolls(split.lines)

  const timeline = gsap.timeline({ paused: true })
  const background = first ? 1.2 : 0
  const start = first ? 2.2 : 0

  if (first) {
    // La bande s'ouvre de gauche à droite
    setQuad({ p1: rest.p1, p2: rest.p1, p3: rest.p4, p4: rest.p4 })
    timeline.to(quad.p2, { ...rest.p2, duration: 1.6, ease: 'power3.inOut' }, background)
    timeline.to(quad.p3, { ...rest.p3, duration: 1.6, ease: 'power3.inOut' }, background + 0.1)
  } else if (isList(from)) {
    setQuad(rest)
  } else {
    // Le plein écran gris laissé par la page précédente se referme en bande
    setQuad(fullscreen())
    timeline.to(quad.p2, { ...rest.p2, duration: 1.2, ease: 'power3.inOut' }, background)
    timeline.to(quad.p4, { ...rest.p4, duration: 1.2, ease: 'power3.inOut' }, background)
    timeline.to(quad.p1, { ...rest.p1, duration: 1.2, ease: 'power3.inOut' }, background + 0.1)
    timeline.to(quad.p3, { ...rest.p3, duration: 1.2, ease: 'power3.inOut' }, background + 0.1)
  }

  // Au retour d'un projet, la liste reprend sur lui
  const fromUid = from === 'project' ? props.projects.find(p => projectPath(p.uid) === fromPath?.replace(/\/$/, ''))?.uid : undefined
  const uid = fromUid ?? props.projects[0]?.uid
  if (!uid) { return timeline }
  activeUid.value = uid
  gsap.set(wrapper.value, { y: small && !fromUid ? 0 : -Math.round(offsetOf(uid)) })
  timeline.to(group(uid), { opacity: 1, duration: 0.3, ease: 'power1.in' }, start + 0.4)
  if (wash) {
    if (isDragMode()) { timeline.add(() => { pour(uid) }, start + 0.4) }
    cutAll(uid)
  }

  if (!isList(from)) {
    timeline.add(menu.value!.enter(), start + 0.4)
  }
  timeline.add(socialNav.enter(), start + 0.7)

  const items = all('.project')
  if (!isDragMode()) {
    // La liste et l'image rejoignent la position de la souris
    const at = start + (first ? 0.6 : 0.3)
    const duration = first ? 1.2 : 0.6
    const ease = first ? 'power1.inOut' : 'power1.out'
    timeline.add(() => {
      const offset = parallax()
      gsap.to(wrapper.value, { y: listTarget(), duration, ease })
      gsap.to(all('.image-out'), { ...offset, duration, ease })
      gsap.to(all('.image-in'), { x: -offset.x, y: -offset.y, duration, ease })
      if (first && items.length > 1) {
        gsap.timeline()
          .to(items, { skewY: 5, duration: 0.6, ease: 'power1.in' })
          .to(items, { skewY: 0, duration: 0.6, ease: 'power1.in' })
      }
    }, at)
    timeline.to({}, { duration }, at)
  }

  if (small && !fromUid) {
    // Mobile : les titres se déploient sous l'image
    const at = start + 0.8
    const links = all('.project a')
    timeline.set(links, { paddingTop: 40, height: 0.25 * window.innerHeight }, 0)
    timeline.from(all('.projects'), { paddingTop: 0, duration: 1.2, ease: 'power1.out' }, at)
    timeline.fromTo(links[0]!, { paddingTop: 40, height: 0.25 * window.innerHeight }, { paddingTop: 0, height: 0.75 * window.innerHeight, duration: 1.2, ease: 'power1.out' }, at)
    timeline.set(links, { clearProps: 'paddingTop,height' }, at + 1.2)
    timeline.set(all('.projects'), { clearProps: 'paddingTop' }, at + 1.2)
    if (items.length > 1) {
      timeline.to(items, { skewY: -10, duration: 0.6, ease: 'power1.out' }, at)
      timeline.to(items, { skewY: 0, duration: 0.6, ease: 'power1.in' }, at + 0.6)
    }
  }

  let at = start + (first ? 0 : 0.3)
  if (fromUid) {
    timeline.from(all('.project-count', item(fromUid)), { opacity: 0, duration: 0.5, ease: 'power1.out' }, at)
  }
  for (const el of items) {
    if (el.dataset.uid === fromUid) { continue }
    timeline.from(all('.project-name .line', el), { paddingTop: lineHeight(), duration: 0.5, ease: 'power4.out', clearProps: 'paddingTop' }, at)
    timeline.from(all('.project-tags, .project-count', el), { opacity: 0, duration: 0.5, ease: 'power1.out' }, at)
    if (first) { at += 0.2 }
  }
  timeline.add(initDraggable)
  return timeline
}

function leave (to: ViewKind) {
  leaving = true
  hoverTimeline?.kill()
  hoveredTitle.value = null
  stopFollow()
  draggable?.kill()
  draggable = undefined

  const timeline = gsap.timeline({ paused: true })
  const clicked = to === 'project' ? item(clickedUid.value) : null
  if (!small && clicked) {
    timeline.to(wrapper.value, { y: -Math.round(offsetOf(clickedUid.value!)), duration: 0.6, ease: 'power1.out' }, 0)
  }
  timeline.to(all('.project'), { skewY: 0, duration: 0.3, ease: 'power1.out' }, 0)
  timeline.to(all('.image'), { x: 0, y: 0, duration: 0.6, ease: 'power1.out' }, 0)

  if (clicked) {
    timeline.to(all('.project-count', clicked), { opacity: 0, duration: 0.5, ease: 'power1.out' }, 0.3)
  }
  const others = all('.project').filter(el => el !== clicked)
  if (others.length) {
    timeline.to(others.flatMap(el => all('.project-name .line', el)), { paddingTop: lineHeight(), duration: 0.5, ease: 'power4.in' }, 0.3)
    timeline.to(others.flatMap(el => all('.project-tags, .project-count', el)), { opacity: 0, duration: 0.5, ease: 'power1.out' }, 0.3)
  }

  // La couleur s'étend avec la bande, puis se rince : la page suivante part du gris
  if (wash) { timeline.to(wash.state, { strength: 0, duration: 0.6, ease: 'power1.inOut' }, 1.1) }

  const groups = all('.image-group')
  timeline.to(groups, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 1.1)
  timeline.to(groups, { scale: to === 'project' ? 1.2 : 0.8, duration: 0.8, ease: 'power1.in' }, 0.9)

  if (!isList(to)) {
    const target = fullscreen()
    for (const point of POINTS) {
      timeline.to(quad[point], { ...target[point], duration: 0.8, ease: 'power3.inOut' }, point === 'p1' || point === 'p3' ? 0.9 : 0.8)
    }
    timeline.add(menu.value!.leave(), 0.8)
    timeline.add(socialNav.leave('home', to), 1.1)
  }
  return timeline
}

onMounted(() => {
  wash = createBandWash(washCanvas.value!, props.projects.length, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  wash?.resize(window.innerWidth, window.innerHeight)
  gsap.ticker.add(renderWash)
  gsap.ticker.add(render)
  window.addEventListener('resize', onResize)
})
useView({ enter, leave })
onBeforeUnmount(() => {
  gsap.ticker.remove(render)
  gsap.ticker.remove(renderWash)
  wash?.dispose()
  window.removeEventListener('resize', onResize)
  hoverTimeline?.kill()
  imageTimeline?.kill()
  draggable?.kill()
  split?.revert()
})
</script>

<template>
  <main ref="root" class="view home" @pointerdown="onPointerDown">
    <h1 class="visually-hidden">{{ heading }}</h1>

    <div ref="shape" class="shape" aria-hidden="true">
      <div class="shape-background">
        <canvas ref="washCanvas" class="wash" />
      </div>
      <div v-for="project in projects" :key="project.uid" class="image-group" :data-uid="project.uid">
        <div class="image-mask">
          <img class="image image-in" :src="project.background" alt="" width="560" height="560" crossorigin="anonymous">
          <canvas class="image image-in" />
        </div>
        <img class="image image-out" :src="project.foreground" alt="" width="560" height="560" crossorigin="anonymous">
      </div>
    </div>

    <nav ref="wrapper" class="projects-wrapper" aria-label="Projets">
      <ul class="projects">
        <li v-for="project in projects" :key="project.uid" class="project" :data-uid="project.uid">
          <NuxtLink
            :to="projectPath(project.uid)"
            @pointerenter="onProjectEnter(project.uid, $event)"
            @pointerleave="onProjectLeave"
            @click="onProjectClick(project.uid)"
          >
            <div>
              <div class="project-title" :class="hoveredTitle?.uid === project.uid && `from-${hoveredTitle.side}`">
                <h2 class="project-name">{{ project.name }} <span class="project-count">({{ project.images.length }})</span></h2>
              </div>
              <p class="project-tags"><span v-for="tag in project.tags" :key="tag">{{ tag }}</span></p>
            </div>
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <NuxtLink v-if="activeUid" class="big-link" :to="projectPath(activeUid)" tabindex="-1" aria-hidden="true" @click="clickedUid = activeUid" />

    <MainMenu ref="menu" />
  </main>
</template>

<style scoped>
.home {
  --image: 560px;
  --image-left: calc((61.1111% - var(--image) + 120px) / 2);
  --image-top: calc(50% - var(--image) / 2);

  background: var(--white);
}

.shape,
.shape-background,
.image-group,
.image-mask {
  position: absolute;
  inset: 0;
}

.shape {
  --clip: polygon(0 0, 0 0, 0 0, 0 0);
}

.shape-background,
.image-mask {
  clip-path: var(--clip);
}

.shape-background {
  background: var(--grey);
}

.image-group {
  opacity: 0;
  transform-origin: calc(var(--image-left) + var(--image) / 2) 50%;
}

.image {
  position: absolute;
  top: var(--image-top);
  left: var(--image-left);
  width: var(--image);
  height: var(--image);
}

.wash {
  display: block;
  width: 100%;
  height: 100%;
}

/* Le dessin sans son fond gris remplace l'image dès qu'il est prêt */
.image-group:not(.cut) canvas,
.cut .image-mask img {
  visibility: hidden;
}

.projects-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
}

.projects {
  position: relative;
  left: 61.1111%;
  max-width: 400px;
  padding: calc(50vh - 55px) 60px;
  padding-block: calc(50svh - 55px);
}

.project {
  position: relative;
  padding: 40px 0 5px;
  user-select: none;
  transform-origin: 0 50%;
}

.project a {
  position: relative;
  display: block;
}

/* Le semi-gras déborde à droite du maigre : la ligne s'élargit sans changer la mise en page */
.project-title :deep(.line) {
  margin-right: -60px;
  padding-right: 60px;
}

.project-title :deep(.roll) {
  position: relative;
  display: block;
  white-space: nowrap;
  transition: transform 0.5s var(--ease-out-quint);
}

.project-title :deep(.roll-hover) {
  position: absolute;
  left: 0;
  font-weight: 600;
  /* Masqué hors survol, sinon les transitions de page, qui décalent la ligne, le découvrent */
  visibility: hidden;
  transition: visibility 0s 0.5s;
}

.project-title:is(.from-top, .from-bottom) :deep(.roll-hover) {
  visibility: visible;
  transition-delay: 0s;
}

.project-title :deep(.roll-hover.top) {
  bottom: 100%;
}

.project-title :deep(.roll-hover.bottom) {
  top: 100%;
}

.project-title.from-top :deep(.roll) {
  transform: translateY(100%);
}

.project-title.from-bottom :deep(.roll) {
  transform: translateY(-100%);
}

.big-link {
  position: absolute;
  top: 50%;
  left: calc(30.5555% - 240px);
  width: 100%;
  max-width: 600px;
  height: 100%;
  max-height: 200px;
  translate: 0 -50%;
}

@media only screen and (max-width: 1200px) {
  .home {
    --image: 420px;
  }

  .big-link {
    left: calc(30.5555% - 170px);
    max-width: 460px;
    max-height: 460px;
  }
}

@media only screen and (max-width: 1024px) {
  .projects {
    width: 38.8889%;
  }
}

@media only screen and (max-width: 690px) {
  .home {
    --image: 320px;
    --image-left: calc(50% - var(--image) / 2);
  }

  .big-link {
    display: none;
  }

  .projects-wrapper {
    padding: 0 50px;
  }

  .projects {
    left: 0;
    width: 100%;
    max-width: 400px;
    padding: 25vh 0 0;
    padding-top: 25svh;
  }

  .project {
    padding: 0;
  }

  .project a {
    display: flex;
    align-items: flex-end;
    height: 75vh;
    height: 75svh;
    padding: 0 0 30px;
  }
}

@media only screen and (max-height: 450px), only screen and (max-width: 400px) {
  .home {
    --image: 250px;
  }

  .projects-wrapper {
    padding: 0 30px;
  }
}
</style>
