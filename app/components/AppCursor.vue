<script setup lang="ts">
import { gsap } from '~/utils/gsap'
import { clamp } from '~/utils/geometry'

const root = useTemplateRef<HTMLElement>('root')
const stretch = useTemplateRef<HTMLElement>('stretch')
const visible = ref(false)
const hovering = ref(false)
const route = useRoute()

let previous = { x: 0, y: 0 }

onMounted(() => {
  const pointer = usePointer()

  // Le point s'étire dans le sens du mouvement
  const render = () => {
    if (!pointer.moved || pointer.isTouch) { return }
    const dx = previous.x - pointer.x
    const dy = previous.y - pointer.y
    gsap.set(root.value, { x: pointer.x, y: pointer.y })
    gsap.set(stretch.value, {
      scaleX: clamp(1, hovering.value ? 1.5 : 3, Math.hypot(dx, dy) / 10),
      rotation: Math.atan2(dy, dx) * 180 / Math.PI,
    })
    previous = { x: pointer.x, y: pointer.y }
  }
  const move = (event: PointerEvent) => {
    visible.value = event.pointerType !== 'touch'
    hovering.value = event.target instanceof Element && !!event.target.closest('a, button')
  }
  const hide = () => { visible.value = false }

  gsap.ticker.add(render)
  document.addEventListener('pointermove', move)
  document.documentElement.addEventListener('pointerleave', hide)
  onBeforeUnmount(() => {
    gsap.ticker.remove(render)
    document.removeEventListener('pointermove', move)
    document.documentElement.removeEventListener('pointerleave', hide)
  })
})

watch(() => route.path, () => { hovering.value = false })
</script>

<template>
  <span ref="root" class="cursor" :class="{ visible, hovering }" aria-hidden="true">
    <span ref="stretch"><span /></span>
  </span>
</template>

<style scoped>
.cursor {
  position: fixed;
  top: -10px;
  left: -10px;
  z-index: 20000;
  width: 20px;
  height: 20px;
  pointer-events: none;
  opacity: 0;
  mix-blend-mode: difference;
}

.cursor.visible {
  opacity: 1;
  transition: opacity 0.3s var(--ease-out-quad);
}

.cursor span {
  display: block;
  width: 100%;
  height: 100%;
}

.cursor > span > span {
  border-radius: 50%;
  background: var(--white);
  scale: 0.4;
  transition: scale 0.6s var(--ease-out-quint);
}

.cursor.hovering > span > span {
  scale: 1;
}

@media only screen and (max-width: 1024px), (hover: none) {
  .cursor {
    display: none;
  }
}
</style>
