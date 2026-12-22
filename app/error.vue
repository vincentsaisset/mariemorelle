<script setup lang="ts">
import PaintingCanvas from '~/components/PaintingCanvas.vue'
import { gsap } from '~/utils/gsap'
import { clamp } from '~/utils/geometry'

const FRAMES = 30
const COLUMNS = 6

const { notFound } = useSiteContent()
useHead({ title: 'Page non trouvée | Marie Morelle', meta: [{ name: 'robots', content: 'noindex' }] })

const root = useTemplateRef<HTMLElement>('root')
const link = useTemplateRef<HTMLElement>('link')
const curtain = useTemplateRef<HTMLElement>('curtain')
const painting = useTemplateRef<InstanceType<typeof PaintingCanvas>>('painting')
const pointer = usePointer()
const route = useRoute()

/** Trois chiffres dessinés image par image, décalés les uns des autres */
const digits = [
  { name: 'four', x: 0, offset: 0 },
  { name: 'zero', x: 125, offset: 40 },
  { name: 'four', x: 240, offset: 20 },
]
let ready = false
let leaving = false
let time = 0
let force = 0

const elements = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root.value)

function render (_: number, delta: number) {
  // Les chiffres s'écartent et se figent à l'approche du pointeur
  const rect = link.value!.getBoundingClientRect()
  const centered = (position: number, size: number) => clamp(0, 1, 1 - Math.abs(position / size - 0.5) * 2)
  const near = ready && pointer.moved ? centered(pointer.x - rect.x, rect.width) * centered(pointer.y - rect.y, rect.height) : 0
  if (near === 0) { time += delta / 1000 }
  elements('.sprite').forEach((sprite, i) => {
    const step = (Math.floor(time * 30) + digits[i]!.offset) % (FRAMES * 2)
    const frame = step < FRAMES ? step : FRAMES * 2 - 1 - step
    sprite.style.backgroundPosition = `${-150 * (frame % COLUMNS)}px ${-200 * Math.floor(frame / COLUMNS)}px`
  })
  if (near === force) { return }
  force = near
  const eased = gsap.parseEase('power3.out')(near)
  const [first, , last] = elements('.digit')
  const degrees = 0.3 * eased * 180 / Math.PI
  gsap.to(first!, { x: -60 * eased, y: 60 * eased, rotation: -degrees, duration: 0.3, overwrite: true })
  gsap.to(last!, { x: 70 * eased, y: 8 * eased, rotation: degrees, duration: 0.3, overwrite: true })
}

/** Un rideau rond part du pointeur, puis l'accueil s'ouvre */
async function backHome () {
  if (leaving) { return }
  leaving = true
  painting.value?.stop()
  const { x, y } = pointer
  const size = 2 * Math.hypot(Math.max(window.innerWidth - x, x), Math.max(window.innerHeight - y, y))
  const [black, grey] = Array.from(curtain.value!.children)
  gsap.set([black, grey], { left: x, top: y, width: size, height: size, xPercent: -50, yPercent: -50, scale: 0 })
  await gsap.timeline()
    .to(black!, { scale: 1, duration: 1.2, ease: 'power3.inOut' }, 0)
    .to(grey!, { scale: 1, duration: 1.2, ease: 'power3.inOut' }, 0.3)
  markViewLeft(route.path)
  await clearError({ redirect: '/' })
}

onMounted(() => {
  document.documentElement.classList.remove('intro-loading', 'page-transitioning')
  gsap.ticker.add(render)
  gsap.timeline({ onComplete: () => { ready = true; painting.value?.start() } })
    .fromTo(elements('.sprite'), { y: 200 }, { y: 0, duration: 0.7, ease: 'back.out', stagger: 0.2 })
    .to(link.value, { opacity: 1, duration: 0.3, ease: 'power1.out' }, '-=0.3')
})
onBeforeUnmount(() => gsap.ticker.remove(render))
</script>

<template>
  <div class="site">
    <main ref="root" class="not-found">
      <h1 class="visually-hidden">Page non trouvée</h1>
      <div class="painting-area">
        <PaintingCanvas ref="painting" :hidden="notFound.hidden" :zoom="0.75" global />
        <div class="digits" aria-hidden="true">
          <div v-for="(digit, i) in digits" :key="i" class="digit" :style="{ left: `${digit.x}px` }">
            <div class="sprite" :class="digit.name" />
          </div>
        </div>
      </div>
      <a ref="link" href="/" class="back" @click.prevent="backHome"><span>Retour au site</span></a>
      <div ref="curtain" class="curtain" aria-hidden="true"><span /><span /></div>
    </main>
    <AppCursor />
  </div>
</template>

<style scoped>
.not-found {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--white);
}

.painting-area {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 100%;
  max-width: 1000px;
  height: 100%;
  max-height: 1000px;
  translate: -50% -50%;
}

.digits {
  position: absolute;
  top: 50%;
  left: 48.5%;
  width: 390px;
  height: 200px;
  margin: -100px 0 0 -195px;
}

.digit {
  position: absolute;
  top: 0;
  width: 150px;
  height: 200px;
  clip-path: inset(-50px 0 0);
  transform-origin: 0 0;
}

.sprite {
  width: 150px;
  height: 200px;
  background-size: 900px 1000px;
}

.four { background-image: url('~/assets/images/404-four.png'); }
.zero { background-image: url('~/assets/images/404-zero.png'); }

.back {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 600px;
  height: 600px;
  overflow: hidden;
  border-radius: 50%;
  font-size: 18px;
  font-weight: 700;
  opacity: 0;
  translate: -50% -50%;
}

.back span {
  position: absolute;
  top: 69%;
  left: 50%;
  white-space: nowrap;
  translate: -50% -50%;
}

.curtain span {
  position: absolute;
  z-index: 2000;
  width: 0;
  height: 0;
  border-radius: 50%;
}

.curtain span:first-child { background: var(--black); }
.curtain span:last-child { background: var(--grey); }

@media only screen and (max-width: 690px) {
  .painting-area {
    max-width: 690px;
    max-height: 690px;
  }
}

@media only screen and (max-width: 400px), only screen and (max-height: 400px) {
  .digits {
    scale: 0.8;
  }
}
</style>
