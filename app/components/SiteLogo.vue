<script setup lang="ts">
import { gsap } from '~/utils/gsap'

const COLUMNS = 3
const LAST_FRAME = 50
const sprite = useTemplateRef<HTMLElement>('sprite')
const route = useRoute()
const { settings } = useSiteContent()
let tween: gsap.core.Tween | undefined

// 51 dessins de 160 × 80, affichés à la moitié de leur taille, joués à 60 images par seconde
function play (delay = 0) {
  if (tween?.isActive() || !sprite.value) { return }
  const state = { frame: 0 }
  const render = () => {
    const frame = Math.round(state.frame)
    sprite.value!.style.backgroundPosition = `${-80 * (frame % COLUMNS)}px ${-40 * Math.floor(frame / COLUMNS)}px`
  }
  tween = gsap.to(state, { frame: LAST_FRAME, duration: LAST_FRAME / 60, delay, ease: 'none', onStart: render, onUpdate: render })
}

const intro = () => play()

onMounted(() => window.addEventListener('site:intro', intro))
onBeforeUnmount(() => {
  window.removeEventListener('site:intro', intro)
  tween?.kill()
})
</script>

<template>
  <div class="site-logo">
    <NuxtLink to="/" :class="{ inert: route.path === '/' }" title="Retour à l'accueil" @pointerenter="play(0.1)">
      <span class="visually-hidden">{{ settings.siteName }}</span>
      <span ref="sprite" class="sprite" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>

<style scoped>
.site-logo {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 120px;
  height: 100%;
  pointer-events: none;
}

a {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 80px;
  overflow: hidden;
  pointer-events: auto;
}

a.inert {
  pointer-events: none;
}

.sprite {
  flex: none;
  width: 80px;
  height: 40px;
  background: url('~/assets/images/logo.png') 0 -640px / 240px 680px no-repeat;
  rotate: -90deg;
}

.intro-loading .sprite {
  background-position: 0 0;
}

@media only screen and (max-width: 1200px) {
  .site-logo {
    width: 60px;
  }
}

@media only screen and (max-height: 450px), only screen and (max-width: 400px) {
  .site-logo {
    z-index: 10000;
    width: 30px;
  }

  a {
    width: 30px;
    height: 60px;
  }

  .sprite {
    scale: 0.75;
  }
}
</style>
