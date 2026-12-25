<script setup lang="ts">
import type { Project } from '~/types/content'
import type { EnterContext, ViewKind } from '~/composables/useView'
import { Draggable, SplitText, gsap } from '~/utils/gsap'
import { createBandColors } from '~/utils/band-colors'
import { BAND_GREY } from '~/utils/project-colors'
import { clamp, rectQuad, toClipPath } from '~/utils/geometry'
import type { Quad } from '~/utils/geometry'
import { isBelow } from '~/utils/breakpoints'
import { cutPaper } from '~/utils/painting/cut-paper'
import { createScatter } from '~/utils/painting/scatter'
import { createSnapScroll } from '~/utils/snap-scroll'
import { readWheel } from '~/utils/wheel-steps'
import MainMenu from '~/components/MainMenu.vue'

const props = defineProps<{ projects: Project[], heading: string }>()

const root = useTemplateRef<HTMLElement>('root')
const shape = useTemplateRef<HTMLElement>('shape')
const bandElement = useTemplateRef<HTMLElement>('bandElement')
const wrapper = useTemplateRef<HTMLElement>('wrapper')
const menu = useTemplateRef<InstanceType<typeof MainMenu>>('menu')

/** Projet dont l'image est affichée */
const activeUid = ref<string | null>(null)
const clickedUid = ref<string | null>(null)
type Side = 'top' | 'bottom'
/** Titres en semi-gras (au centre ou survolés), et côté par lequel leur copie arrive */
const rolledTitles = ref<Record<string, Side>>({})
/** Les projets répétés pour tester une longue liste (`?projets=30`, en développement) partagent leur page */
const projectPath = (uid: string) => `/projet/${uid.split('~')[0]}`

const all = (selector: string, scope: Element | null = root.value) => gsap.utils.toArray<HTMLElement>(selector, scope)
const item = (uid: string | null) => all('.project').find(el => el.dataset.uid === uid) ?? null
/** Les deux plans du dessin d'un projet, celui du fond d'abord */
const groups = (uid: string) => all('.image-group').filter(el => el.dataset.uid === uid)

// Bande : le même polygone découpe le fond et l'arrière-plan des images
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

// La bande prend la couleur du projet actif
let colors: ReturnType<typeof createBandColors> | undefined
const colorOf = (uid: string) => props.projects[indexOf(uid)]!.color

let hoverTimeline: gsap.core.Timeline | undefined
let imageTimeline: gsap.core.Timeline | undefined
let draggable: Draggable | undefined
let split: SplitText | undefined
let small = false
const pointer = usePointer()

/** Mode tactile : la liste se fait glisser au lieu de défiler à la molette */
const isDragMode = () => small || pointer.isTouch

// Le pointeur disperse le dessin affiché, comme de l'eau sur de l'encre
let scatter: ReturnType<typeof createScatter> = null
const imagesOf = (uid: string) => groups(uid).flatMap(el => all('img', el)) as HTMLImageElement[]

/** Projet dont le dessin réagit à la souris */
let scatteredUid: string | null = null

function scatterDrawing (uid: string) {
  scatteredUid = uid
  const targets = groups(uid)
  if (!scatter || !targets.length) { return }
  for (const el of targets) { el.classList.remove('scattered') }
  const canvases = targets.flatMap(el => all('canvas', el)) as HTMLCanvasElement[]
  scatter.setLayers(imagesOf(uid).map((image, i) => ({
    image,
    canvas: canvases[i]!,
    // L'arrière-plan est aplati sur un papier gris, tant qu'il n'est pas détouré
    get paperTone () { return i === 0 && !targets[0]!.classList.contains('cut') ? 245 / 255 : 1 },
    offset: () => ({ x: Number(gsap.getProperty(image, 'x')), y: Number(gsap.getProperty(image, 'y')) }),
  })), (wet) => { for (const el of targets) { el.classList.toggle('scattered', wet) } })
}

/** Détoure les arrière-plans, celui du projet affiché d'abord, puis prépare la dispersion */
async function prepareDrawings (first: string) {
  for (const uid of [first, ...props.projects.map(project => project.uid).filter(uid => uid !== first)]) {
    const [back] = groups(uid)
    const [image] = imagesOf(uid)
    if (!back || !image) { continue }
    // En cas d'échec, l'arrière-plan reste fondu dans la couleur (`.back` dans le CSS)
    await cutPaper(image).then(() => back.classList.add('cut'), () => {})
  }
  await scatter?.preload([...imagesOf(first), ...all('.image-group img') as HTMLImageElement[]])
}

function onPointerMove (event: PointerEvent) {
  if (!scatter || !scatteredUid) { return }
  if (event.pointerType === 'touch' || isTransitioning()) { scatter.release(); return }
  const canvas = groups(scatteredUid)[0]!.querySelector<HTMLElement>('canvas')!
  scatter.move(event.clientX - canvas.offsetLeft, event.clientY - canvas.offsetTop)
}

const releaseScatter = () => scatter?.release()
const renderScatter = (time: number) => scatter?.render(time)

function reveal (uid: string) {
  if (uid === activeUid.value) { return }
  imageTimeline?.kill()
  imageTimeline = gsap.timeline()
  const hadImage = activeUid.value !== null
  if (hadImage) {
    imageTimeline.to(all('.image-group').filter(el => el.dataset.uid !== uid), { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0)
  }
  imageTimeline.to(groups(uid), { opacity: 1, duration: 0.3, ease: 'power1.in' }, hadImage ? 0.2 : 0)
  // La couleur va dans le sens du défilement : vers la droite en descendant, vers la gauche en remontant
  colors?.sweep(colorOf(uid), indexOf(uid) > indexOf(activeUid.value))
  activeUid.value = uid
  if (isDragMode()) { scatterDrawing(uid) }
}

/** Côté d'entrée : `pointerenter` précède `pointermove`, `pointer` contient donc encore la position d'avant l'entrée */
function entrySide (event: PointerEvent) {
  const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const y = pointer.moved ? pointer.y : event.clientY
  return y < top + height / 2 ? 'top' : 'bottom'
}

// --- Défilement (souris et trackpad) : le projet arrêté au centre de la bande est le projet actif

const scroll = createSnapScroll()
/** Projet dont le titre est en semi-gras au centre, une fois la liste presque arrêtée */
let centeredUid: string | null = null
let hoveredUid: string | null = null
/** Projet actif survolé, liste arrêtée : la bande s'ouvre et un chevron invite à entrer */
const openUid = ref<string | null>(null)

const indexOf = (uid: string | null) => Math.max(0, props.projects.findIndex(project => project.uid === uid))
const resetScroll = () => scroll.reset(props.projects.map(({ uid }) => offsetOf(uid)), indexOf(activeUid.value))

function onWheel (event: WheelEvent) {
  if (isDragMode()) { return }
  const { axis, delta } = readWheel(event)
  if (axis !== 'y' || !delta) { return }
  event.preventDefault()
  if (!isTransitioning()) { scroll.push(delta, event.timeStamp) }
}

function onKeydown (event: KeyboardEvent) {
  if (isTransitioning() || isDragMode() || event.altKey || event.ctrlKey || event.metaKey) { return }
  const last = props.projects.length - 1
  const index = { ArrowDown: scroll.targetIndex() + 1, ArrowUp: scroll.targetIndex() - 1, Home: 0, End: last }[event.key]
  if (index === undefined) { return }
  event.preventDefault()
  scroll.goTo(index)
}

/** Au clavier, le projet qui prend le focus vient au centre */
function onProjectFocus (uid: string, event: FocusEvent) {
  if (isDragMode() || !(event.target as HTMLElement).matches(':focus-visible')) { return }
  // Le navigateur a pu faire défiler la vue pour montrer le lien
  root.value!.scrollTop = 0
  if (!isTransitioning()) { scroll.goTo(indexOf(uid)) }
}

function roll (uid: string, side: Side) {
  rolledTitles.value[uid] ??= side
}
function unroll (uid: string | null) {
  if (uid && uid !== centeredUid && uid !== hoveredUid) { Reflect.deleteProperty(rolledTitles.value, uid) }
}
function resetTitles () {
  centeredUid = hoveredUid = openUid.value = null
  rolledTitles.value = {}
}

/** La bande s'ouvre quand la souris est sur le titre centré, liste arrêtée */
function updateBand () {
  const open = scroll.isResting() && hoveredUid !== null && hoveredUid === activeUid.value
  if (open === (openUid.value !== null)) { return }
  openUid.value = open ? hoveredUid : null
  const { p1, p2, p3, p4 } = open ? hovered : rest
  const [first, second] = open ? ['power3.out', 'power3.in'] : ['power1.in', 'power1.out']
  hoverTimeline?.kill()
  hoverTimeline = gsap.timeline()
    .to(quad.p2, { ...p2, duration: 0.3, ease: first }, 0)
    .to(quad.p4, { ...p4, duration: 0.3, ease: second }, 0)
    .to(quad.p1, { ...p1, duration: 0.3, ease: first }, 0.1)
    .to(quad.p3, { ...p3, duration: 0.3, ease: second }, 0.1)
}

function renderScroll () {
  const before = scroll.index()
  const position = scroll.tick(gsap.ticker.deltaRatio())
  const index = scroll.index()
  const uid = props.projects[index]?.uid
  if (!uid) { return }
  gsap.set(wrapper.value, { y: -position })
  if (index !== before) { reveal(uid) }
  // Un défilement rapide ne réveille ni les titres ni la dispersion des projets traversés
  if (uid !== centeredUid && index === scroll.targetIndex()) {
    const previous = centeredUid
    centeredUid = uid
    roll(uid, indexOf(previous) > index ? 'top' : 'bottom')
    unroll(previous)
    if (scatteredUid !== uid) { scatterDrawing(uid) }
  }
  updateBand()
}

function onProjectEnter (uid: string, event: PointerEvent) {
  if (isTransitioning() || isDragMode() || event.pointerType === 'touch') { return }
  hoveredUid = uid
  // Les titres qui passent sous une souris immobile ne réagissent pas
  if (scroll.isResting()) { roll(uid, entrySide(event)) }
}

function onProjectLeave (uid: string) {
  if (hoveredUid === uid) { hoveredUid = null }
  if (!isTransitioning()) { unroll(uid) }
}

function onProjectClick (uid: string, event: MouseEvent) {
  // Un clic hors du projet actif l'amène au centre. Le clavier et l'ouverture dans un onglet suivent le lien
  const plain = event.detail > 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  if (plain && !isDragMode() && indexOf(uid) !== scroll.targetIndex()) {
    event.preventDefault()
    if (!isTransitioning()) { scroll.goTo(indexOf(uid)) }
    return
  }
  clickedUid.value = uid
  reveal(uid)
}

/** Inclinaison maximale de la liste pendant le défilement, en degrés */
const MAX_SKEW = 15

/** Décalages opposés des deux plans de l'image, selon la souris */
const parallax = () => {
  const { x, y } = pointerRatio()
  return { x: 20 * (x - 0.5), y: -7.5 * (y - 0.5) }
}

let follow: { skew: gsap.QuickToFunc[], front: gsap.QuickToFunc[], back: gsap.QuickToFunc[] } | undefined
function createFollow () {
  const to = (target: Element, property: string) => gsap.quickTo(target, property, { duration: 0.3, ease: 'power1.out' })
  const axes = (selector: string) => all(selector).flatMap(el => [to(el, 'x'), to(el, 'y')])
  return {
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
    if (!follow) {
      follow = createFollow()
      // Après un glissement au doigt, la liste repart d'où elle est
      resetScroll()
      scroll.moveFrom(-Number(gsap.getProperty(wrapper.value, 'y')))
    }
    renderScroll()
    const skew = clamp(-MAX_SKEW, MAX_SKEW, scroll.lag() / (window.innerHeight / 2) * 45)
    const offset = parallax()
    follow.skew.forEach(set => set(skew))
    follow.front.forEach((set, i) => set(i % 2 ? offset.y : offset.x))
    follow.back.forEach((set, i) => set(i % 2 ? -offset.y : -offset.x))
  }
  const clip = toClipPath(quad)
  if (clip !== lastClip) {
    lastClip = clip
    shape.value!.style.setProperty('--clip', clip)
  }
  colors?.render(quad)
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
    resetTitles()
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
  small = isBelow('xtraSmall')
  measure()
  if (!isTransitioning()) {
    hoverTimeline?.kill()
    openUid.value = null
    setQuad(rest)
    if (follow && !isDragMode()) { resetScroll() }
    if (small && activeUid.value) { gsap.set(wrapper.value, { y: -offsetOf(activeUid.value) }) }
  }
  draggable?.applyBounds(root.value!)
  checkDraggable()
  scatter?.resize()
}

/**
 * L'interligne des tags laisse plus de vide sous le texte qu'au-dessus : on descend le bloc d'autant (px).
 * La page projet place son titre à la même hauteur (`.project .column-text-inner` dans `ArticleView.vue`)
 */
const OPTICAL_SHIFT = 6

/** Défilement qui met un projet en place : son texte centré dans la bande ou, sur mobile, le projet en haut de l'écran */
function offsetOf (uid: string) {
  const el = item(uid)
  const first = all('.project')[0]
  if (!el || !first) { return 0 }
  if (small) { return el.offsetTop - first.offsetTop }
  // C'est le milieu du lien qui compte, sans la marge au-dessus. La liste commence 55 px au-dessus du centre
  const link = el.querySelector<HTMLElement>('a')!
  return el.offsetTop - first.offsetTop + link.offsetTop + link.offsetHeight / 2 - 55 - OPTICAL_SHIFT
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
  if (first) {
    colors?.set(colorOf(uid))
  } else {
    // La bande repart de la couleur de la liste précédente, ou du gris de la page qui se referme
    colors?.set(isList(from) ? colors.current() : BAND_GREY)
    timeline.add(() => colors?.sweep(colorOf(uid)), isList(from) ? 0 : 0.3)
  }
  if (!isDragMode()) {
    // Actif dès l'arrivée. Côté `top` : l'entrée décale la ligne vers le bas, rien ne doit se trouver au-dessus
    centeredUid = uid
    roll(uid, 'top')
    if (!fromUid) {
      // Le titre est encore masqué : sans transition, sinon on verrait sa copie grasse sortir puis revenir
      const rolls = all('.roll, .roll-hover', item(uid))
      for (const el of rolls) { el.style.transition = 'none' }
      timeline.add(() => { for (const el of rolls) { el.style.transition = '' } }, start + 0.3)
    }
  }
  scatterDrawing(uid)
  prepareDrawings(uid)
  // La liste est déjà à sa place, à la hauteur du titre de la page projet
  gsap.set(wrapper.value, { y: small && !fromUid ? 0 : -offsetOf(uid) })
  timeline.to(groups(uid), { opacity: 1, duration: 0.3, ease: 'power1.in' }, start + 0.4)

  if (!isList(from)) {
    timeline.add(menu.value!.enter(), start + 0.4)
  }
  timeline.add(socialNav.enter(), start + 0.7)

  const items = all('.project')
  if (!isDragMode()) {
    // L'image rejoint la position de la souris
    resetScroll()
    const at = start + (first ? 0.6 : 0.3)
    const duration = first ? 1.2 : 0.6
    const ease = first ? 'power1.inOut' : 'power1.out'
    timeline.add(() => {
      const offset = parallax()
      gsap.to(all('.image-out'), { ...offset, duration, ease })
      gsap.to(all('.image-in'), { x: -offset.x, y: -offset.y, duration, ease })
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
  for (const [index, el] of items.entries()) {
    if (el.dataset.uid === fromUid) { continue }
    timeline.from(all('.project-name .line', el), { paddingTop: lineHeight(), duration: 0.5, ease: 'power4.out', clearProps: 'paddingTop' }, at)
    timeline.from(all('.project-tags, .project-count', el), { opacity: 0, duration: 0.5, ease: 'power1.out' }, at)
    // Au-delà, les titres sont hors de l'écran : ils ne retardent pas la fin de l'intro
    if (first && index < 5) { at += 0.2 }
  }
  timeline.add(initDraggable)
  return timeline
}

function leave (to: ViewKind) {
  releaseScatter()
  hoverTimeline?.kill()
  resetTitles()
  stopFollow()
  draggable?.kill()
  draggable = undefined

  const timeline = gsap.timeline({ paused: true })
  const clicked = to === 'project' ? item(clickedUid.value) : null
  if (!small && clicked) {
    timeline.to(wrapper.value, { y: -offsetOf(clickedUid.value!), duration: 0.6, ease: 'power1.out' }, 0)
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

  const drawings = all('.image-group')
  timeline.to(drawings, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 1.1)
  timeline.to(drawings, { scale: to === 'project' ? 1.2 : 0.8, duration: 0.8, ease: 'power1.in' }, 0.9)

  if (!isList(to)) {
    const target = fullscreen()
    // Les autres pages sont grises
    timeline.add(() => colors?.sweep(BAND_GREY, true, 0.8), 0.8)
    for (const point of POINTS) {
      timeline.to(quad[point], { ...target[point], duration: 0.8, ease: 'power3.inOut' }, point === 'p1' || point === 'p3' ? 0.9 : 0.8)
    }
    timeline.add(menu.value!.leave(), 0.8)
    timeline.add(socialNav.leave('home', to), 1.1)
  }
  return timeline
}

onMounted(() => {
  colors = createBandColors(bandElement.value!)
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) { scatter = createScatter() }
  window.addEventListener('pointermove', onPointerMove)
  document.documentElement.addEventListener('pointerleave', releaseScatter)
  gsap.ticker.add(render)
  gsap.ticker.add(renderScatter)
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKeydown)
})
useView({ enter, leave })
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  document.documentElement.removeEventListener('pointerleave', releaseScatter)
  gsap.ticker.remove(render)
  gsap.ticker.remove(renderScatter)
  scatter?.dispose()
  colors?.dispose()
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKeydown)
  hoverTimeline?.kill()
  imageTimeline?.kill()
  draggable?.kill()
  split?.revert()
})
</script>

<template>
  <main ref="root" class="view home" @pointerdown="onPointerDown" @wheel="onWheel">
    <h1 class="visually-hidden">{{ heading }}</h1>

    <div ref="shape" class="shape" aria-hidden="true">
      <div ref="bandElement" class="shape-background" />
      <div v-for="project in projects" :key="project.uid" class="image-group back" :data-uid="project.uid">
        <div class="image-mask">
          <img class="image image-in" :src="project.background" alt="" width="560" height="560" crossorigin="anonymous">
          <canvas class="image image-in spill" />
        </div>
      </div>
      <div v-for="project in projects" :key="project.uid" class="image-group" :data-uid="project.uid">
        <img class="image image-out" :src="project.foreground" alt="" width="560" height="560" crossorigin="anonymous">
        <canvas class="image image-out spill" />
      </div>
    </div>

    <nav ref="wrapper" class="projects-wrapper" aria-label="Projets">
      <ul class="projects">
        <li v-for="project in projects" :key="project.uid" class="project" :class="{ open: project.uid === openUid }" :data-uid="project.uid">
          <NuxtLink
            :to="projectPath(project.uid)"
            @pointerenter="onProjectEnter(project.uid, $event)"
            @pointerleave="onProjectLeave(project.uid)"
            @focus="onProjectFocus(project.uid, $event)"
            @click.capture="onProjectClick(project.uid, $event)"
          >
            <div>
              <div class="project-title" :class="rolledTitles[project.uid] && `from-${rolledTitles[project.uid]}`">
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
  isolation: isolate;
  --clip: polygon(0 0, 0 0, 0 0, 0 0);
}

.shape-background,
.image-mask {
  clip-path: var(--clip);
}

.shape-background {
  background: var(--grey);
}

.shape-background :deep(span) {
  position: absolute;
  inset: 0;
}

.image-group {
  opacity: 0;
  transform-origin: calc(var(--image-left) + var(--image) / 2) 50%;
}

/* Les arrière-plans sont aplatis sur un papier gris (#f5f5f5). Avant leur détourage, ou s'il échoue, ce gris éclairci
   jusqu'au blanc laisse voir la couleur de la bande */
.back:not(.cut) {
  mix-blend-mode: multiply;
}

.back:not(.cut) .image {
  filter: brightness(1.05);
}

.image {
  position: absolute;
  top: var(--image-top);
  left: var(--image-left);
  width: var(--image);
  height: var(--image);
}

/* Remplace le dessin tant qu'il est dispersé. Il déborde, comme le pigment (`SPILL` dans `scatter.ts`) */
.spill {
  --spill: calc(var(--image) * 0.2);

  top: calc(var(--image-top) - var(--spill));
  left: calc(var(--image-left) - var(--spill));
  width: calc(var(--image) + 2 * var(--spill));
  height: calc(var(--image) + 2 * var(--spill));
}

.image-group:not(.scattered) canvas,
.scattered img {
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

/* Chevron du projet actif survolé, à hauteur de la première ligne du titre. Il s'approche en apparaissant */
.project a::before {
  position: absolute;
  top: 13px;
  left: -30px;
  width: 10px;
  height: 10px;
  border: solid var(--black);
  border-width: 2px 2px 0 0;
  opacity: 0;
  content: '';
  pointer-events: none;
  transform: translateX(-14px) rotate(45deg);
  transition: opacity 0.3s var(--ease-out-quad), transform 0.5s var(--ease-out-quint);
}

.project.open a::before {
  opacity: 1;
  transform: rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
  .project a::before {
    transform: rotate(45deg);
  }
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

  .project a::before {
    top: 10px;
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
