<script setup lang="ts">
import type { ResponsiveImage } from '~/types/content'
import type { PaintRenderer } from '~/utils/painting/types'
import { createBrush } from '~/utils/painting/brush'
import { createWatercolor } from '~/utils/painting/watercolor'
import { gsap } from '~/utils/gsap'
import { responsiveImageIndex } from '~/utils/breakpoints'

/** Le passage du pointeur peint, et découvre un instant l'image cachée. */
const props = withDefaults(defineProps<{
  visible?: ResponsiveImage
  hidden: ResponsiveImage
  alt?: string
  /** `watercolor` demande WebGL 2, sinon le pinceau prend le relais. Sans image visible, il peint sur du blanc */
  effect?: 'brush' | 'watercolor'
  /**
   * Zones où l'aquarelle peut apparaître, cadrées comme l'image visible.
   * Le blanc suffit. Du rouge, du vert et du bleu donnés à des zones voisines évitent que leurs couleurs se mélangent.
   */
  mask?: string
  /** Taille du pinceau, sans effet sur l'aquarelle */
  zoom?: number
  /** Écoute le pointeur dans toute la fenêtre au lieu du seul visuel */
  global?: boolean
}>(), { visible: undefined, mask: undefined, alt: '', effect: 'brush', zoom: 1 })
const emit = defineEmits<{ pressed: [], released: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const watercolor = ref(false)
const pointer = usePointer()

let renderer: PaintRenderer
let enabled = false
let imageIndex = -1

function resize () {
  const { offsetWidth, offsetHeight } = root.value!
  renderer.resize(offsetWidth, offsetHeight, Math.min(window.devicePixelRatio, 2))
  const index = responsiveImageIndex()
  if (index === imageIndex) { return }
  imageIndex = index
  renderer.setImages(props.hidden[index]!, props.visible?.[index], props.mask)
}

const position = ({ x, y }: { x: number, y: number }) => {
  const rect = root.value!.getBoundingClientRect()
  return [x - rect.x, y - rect.y] as const
}

function onMove (event: PointerEvent) {
  if (enabled) { renderer.move(...position(event)) }
}

function onDown (event: PointerEvent) {
  if (event.pointerType !== 'touch') { return }
  if (enabled) { renderer.place(...position(event)) }
  onMove(event)
  emit('pressed')
}

function onUp (event: PointerEvent) {
  if (event.pointerType === 'touch') { renderer.release() }
  emit('released')
}

const onLeave = () => renderer.release()
const render = (time: number) => renderer.render(time)
let target: HTMLElement | Window

onMounted(() => {
  const painted = props.effect === 'watercolor' ? createWatercolor(canvas.value!) : null
  watercolor.value = !!painted
  renderer = painted ?? createBrush(canvas.value!, props.zoom)
  resize()
  target = props.global ? window : root.value!
  target.addEventListener('pointermove', onMove as EventListener)
  target.addEventListener('pointerdown', onDown as EventListener)
  root.value!.addEventListener('pointerleave', onLeave)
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
  renderer.dispose()
})

defineExpose({
  start: () => {
    enabled = true
    // Le visuel peut s'ouvrir sous un pointeur déjà posé
    if (pointer.moved && (props.global || root.value!.matches(':hover'))) { renderer.place(...position(pointer)) }
  },
  stop: () => {
    enabled = false
    renderer.release()
  },
})
</script>

<template>
  <div ref="root" class="painting" :class="{ watercolor }">
    <picture v-if="visible">
      <source :srcset="`${visible[2]} 2x`" media="(max-width: 400px), (max-height: 400px)">
      <source :srcset="`${visible[1]} 2x`" media="(max-width: 1200px)">
      <img :src="visible[0]" :srcset="`${visible[0]} 2x`" :alt="alt" :crossorigin="effect === 'watercolor' ? 'anonymous' : undefined" draggable="false">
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
}

/* Prioritaire sur le `pan-x` que Draggable pose sur tout l'article : le navigateur interromprait le geste */
.painting,
.painting * {
  touch-action: none !important;
}

.watercolor {
  isolation: isolate;
}

.watercolor canvas {
  mix-blend-mode: multiply;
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
