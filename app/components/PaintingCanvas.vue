<script setup lang="ts">
import type { ResponsiveImage } from '~/types/content'
import brushUrl from '~/assets/images/brush.png'
import { gsap } from '~/utils/gsap'
import { responsiveImageIndex } from '~/utils/breakpoints'

/** Le passage du pointeur peint, et découvre un instant l'image cachée. */
const props = withDefaults(defineProps<{
  visible?: ResponsiveImage
  hidden: ResponsiveImage
  alt?: string
  zoom?: number
  /** Écoute le pointeur dans toute la fenêtre au lieu du seul visuel */
  global?: boolean
}>(), { visible: undefined, alt: '', zoom: 1 })
const emit = defineEmits<{ pressed: [], released: [] }>()

const STEP = 5
const MAX_STEPS = 50
const GROW = 0.3
const HOLD = 1
const SHRINK = 0.5

const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const sizeIndex = ref(0)
const pointer = usePointer()

interface Dab { x: number, y: number, born: number }
let dabs: Dab[] = []
let enabled = false
let dirty = false
let last: { x: number, y: number } | null = null
let context: CanvasRenderingContext2D
let brush: HTMLImageElement
let hiddenImage: HTMLImageElement
let ratio = 1

const easeOut = gsap.parseEase('power1.out')
const easeIn = gsap.parseEase('power1.in')

function resize () {
  const { offsetWidth, offsetHeight } = root.value!
  ratio = Math.min(window.devicePixelRatio, 2)
  canvas.value!.width = offsetWidth * ratio
  canvas.value!.height = offsetHeight * ratio
  sizeIndex.value = responsiveImageIndex()
  hiddenImage.src = props.hidden[sizeIndex.value]!
}

function onMove (event: PointerEvent) {
  if (!enabled) { return }
  const rect = root.value!.getBoundingClientRect()
  const x = event.clientX - rect.x
  const y = event.clientY - rect.y
  const born = gsap.ticker.time
  // Un geste rapide laisse un trait continu, pas des taches espacées
  if (last) {
    const distance = Math.hypot(x - last.x, y - last.y)
    const angle = Math.atan2(y - last.y, x - last.x)
    for (let i = 1; i * STEP <= distance && i <= MAX_STEPS; i++) {
      dabs.push({ x: last.x + Math.cos(angle) * i * STEP, y: last.y + Math.sin(angle) * i * STEP, born })
    }
  }
  dabs.push({ x, y, born })
  last = { x, y }
}

function onDown (event: PointerEvent) {
  if (event.pointerType !== 'touch') { return }
  last = null
  onMove(event)
  emit('pressed')
}

const dabScale = (age: number) =>
  age < GROW ? easeOut(age / GROW) : age < HOLD ? 1 : 1 - easeIn((age - HOLD) / SHRINK)

function render (time: number) {
  dabs = dabs.filter(dab => time - dab.born < HOLD + SHRINK)
  if (!dabs.length && !dirty) { return }
  const { width, height } = canvas.value!
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  dirty = dabs.length > 0
  if (!dirty || !brush.complete || !hiddenImage.complete || !hiddenImage.naturalWidth) { return }
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.globalCompositeOperation = 'source-over'
  for (const dab of dabs) {
    const size = brush.naturalWidth * props.zoom * dabScale(time - dab.born)
    context.drawImage(brush, dab.x - size / 2, dab.y - size / 2, size, size)
  }
  // L'image cachée ne reste que là où le pinceau est passé
  context.globalCompositeOperation = 'source-in'
  const imageSize = hiddenImage.naturalWidth / 2
  context.drawImage(hiddenImage, (width / ratio - imageSize) / 2, (height / ratio - imageSize) / 2, imageSize, imageSize)
}

const onUp = () => emit('released')
let target: HTMLElement | Window

onMounted(() => {
  context = canvas.value!.getContext('2d')!
  brush = new Image()
  brush.src = brushUrl
  hiddenImage = new Image()
  resize()
  target = props.global ? window : root.value!
  target.addEventListener('pointermove', onMove as EventListener)
  target.addEventListener('pointerdown', onDown as EventListener)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  window.addEventListener('resize', resize)
  gsap.ticker.add(render)
})

onBeforeUnmount(() => {
  target.removeEventListener('pointermove', onMove as EventListener)
  target.removeEventListener('pointerdown', onDown as EventListener)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
  window.removeEventListener('resize', resize)
  gsap.ticker.remove(render)
})

defineExpose({
  start: () => {
    enabled = true
    if (pointer.moved) {
      const rect = root.value!.getBoundingClientRect()
      last = { x: pointer.x - rect.x, y: pointer.y - rect.y }
    }
  },
  stop: () => { enabled = false },
})
</script>

<template>
  <div ref="root" class="painting">
    <picture v-if="visible">
      <source :srcset="`${visible[2]} 2x`" media="(max-width: 400px), (max-height: 400px)">
      <source :srcset="`${visible[1]} 2x`" media="(max-width: 1200px)">
      <img :src="visible[0]" :srcset="`${visible[0]} 2x`" :alt="alt" draggable="false">
    </picture>
    <canvas ref="canvas" aria-hidden="true" />
  </div>
</template>

<style scoped>
.painting {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
}

img {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 1000px;
  max-width: none;
  translate: -50% -50%;
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

@media only screen and (max-width: 1200px) {
  img {
    width: 690px;
  }
}

@media only screen and (max-width: 400px), only screen and (max-height: 400px) {
  img {
    width: 400px;
  }
}
</style>
