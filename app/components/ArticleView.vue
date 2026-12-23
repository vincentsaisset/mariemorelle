<script setup lang="ts">
import type { EnterContext, ViewKind } from '~/composables/useView'
import { SplitText, gsap } from '~/utils/gsap'
import { rectQuad, toClipPath } from '~/utils/geometry'
import type { Quad } from '~/utils/geometry'
import { isBelow } from '~/utils/breakpoints'

/** Page à deux colonnes : un visuel (slot) et un texte. Commune aux projets et à la page About. */
const props = defineProps<{
  variant: 'project' | 'page'
  title: string
  count?: number
  tags: string[]
  html: string
}>()
const emit = defineEmits<{ entered: [], leaving: [], browse: [event: WheelEvent] }>()

const root = useTemplateRef<HTMLElement>('root')
const visual = useTemplateRef<HTMLElement>('visual')
const veil = useTemplateRef<HTMLElement>('veil')
const closing = ref(false)
const drag = useArticleDrag(root)
const { scrolled } = drag

/** La molette change de visuel, sauf à la verticale au-dessus d'un texte plus long que l'écran */
function onTextWheel (event: WheelEvent) {
  if (!drag.onWheel(event)) { emit('browse', event) }
}

const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root.value)

// Voile gris qui découvre puis recouvre le visuel
let quad: Quad = rectQuad(0, 0, 0, 0)
let split: SplitText | undefined
let entered = false

function render () {
  veil.value!.style.clipPath = toClipPath(quad)
}

const paragraphs = () => all('.content > p')
const isPage = props.variant === 'page'

function enter (_: EnterContext) {
  const { offsetWidth: width, offsetHeight: height } = visual.value!
  quad = rectQuad(0, 0, width, height)
  split = new SplitText(all('.project-name'), { type: 'lines', linesClass: 'line', aria: 'none' })
  const contentAt = isPage ? 0.8 : 0.3
  const timeline = gsap.timeline({ paused: true, onUpdate: render })

  const overflow = (all('.column-text-inner')[0]!.offsetHeight - all('.column-text')[0]!.offsetHeight) / 2
  if (overflow > 0 && !isBelow('xtraSmall')) {
    timeline.to(all('.column-text-inner'), { y: overflow, duration: 0.8, ease: 'power1.out' }, contentAt)
  }
  timeline.from(all('.content-wrapper'), { height: 0, duration: 0.8, ease: 'power1.out', clearProps: 'height' }, contentAt)
  timeline.from(paragraphs(), { opacity: 0, duration: 0.5, ease: 'power4.out', stagger: 0.1, clearProps: 'opacity' }, contentAt)

  if (isPage) {
    timeline.from(split.lines, { paddingTop: 35, duration: 0.5, ease: 'power4.out' }, 0.3)
    timeline.from(all('.project-tags'), { opacity: 0, duration: 0.5, ease: 'power1.out' }, 0.6)
    timeline.to(quad.p1, { x: width, duration: 1, ease: 'power3.inOut' }, 0.6)
    timeline.to(quad.p4, { x: width, duration: 1, ease: 'power3.inOut' }, 0.5)
  } else {
    if (isBelow('xtraSmall')) {
      timeline.from(all('.article-header'), { paddingTop: 0, duration: 0.5, ease: 'power1.out', clearProps: 'paddingTop' }, 0.3)
    }
    timeline.to(quad.p3, { x: 0, duration: 1.2, ease: 'power3.inOut' }, 0.6)
    timeline.to(quad.p2, { x: 0, duration: 1.2, ease: 'power3.inOut' }, 0.5)
  }

  timeline.fromTo(all('.menu-trigger .bar'), { scaleX: 0, transformOrigin: '100% 50%' }, { scaleX: 1, duration: 0.5, ease: 'power4.out', stagger: 0.1 }, 0.7)
  if (isPage) {
    timeline.add(socialNav.enter(), 0.7)
    timeline.from(all('.social-nav'), { opacity: 0, duration: 0.5, ease: 'power1.out', clearProps: 'opacity' }, contentAt + 0.3)
  }
  timeline.add(() => {
    entered = true
    drag.check()
    emit('entered')
  })
  return timeline
}

function leave (to: ViewKind) {
  entered = false
  drag.stop()
  emit('leaving')
  const { offsetWidth: width, offsetHeight: height } = visual.value!
  const timeline = gsap.timeline({ paused: true, onUpdate: render })

  if (isPage) { timeline.to(all('.social-nav'), { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0) }
  timeline.to(paragraphs().reverse(), { opacity: 0, duration: 0.5, ease: 'power4.out', stagger: 0.1 }, 0)
  if (!isPage && isBelow('xtraSmall')) {
    timeline.to(all('.article-header'), { paddingTop: 0, duration: 0.5, ease: 'power1.out' }, 0)
  }
  timeline.set(all('.content-wrapper'), { overflow: 'hidden' }, 0)
  timeline.to(all('.content-wrapper'), { height: 0, duration: 0.5, ease: 'power1.out' }, 0.3)
  timeline.to(all('.column-text-inner, .inner-article'), { y: 0, duration: 0.5, ease: 'power1.out' }, 0.3)

  if (isPage) {
    timeline.to(all('.project-tags'), { opacity: 0, duration: 0.5, ease: 'power1.out' }, 0.3)
    timeline.to(split!.lines, { paddingTop: 35, duration: 0.5, ease: 'power4.out' }, 0.8)
    quad = rectQuad(0, 0, 0, height)
    timeline.to(quad.p2, { x: width, duration: 0.8, ease: 'power3.inOut' }, 0)
    timeline.to(quad.p3, { x: width, duration: 0.8, ease: 'power3.inOut' }, 0.1)
  } else {
    quad = rectQuad(width, 0, 0, height)
    timeline.to(quad.p4, { x: 0, duration: 0.8, ease: 'power3.inOut' }, 0)
    timeline.to(quad.p1, { x: 0, duration: 0.8, ease: 'power3.inOut' }, 0.1)
  }

  timeline.fromTo(all('.menu-trigger .bar').reverse(), { transformOrigin: '0 50%' }, { scaleX: 0, duration: 0.3, ease: 'power4.out', stagger: 0.05 }, 0)
  timeline.add(socialNav.leave(props.variant, to), 0)
  return timeline
}

useView({ enter, leave })
onBeforeUnmount(() => split?.revert())

defineExpose({
  pauseDrag: drag.pause,
  resumeDrag: () => { if (entered) { drag.check() } },
})
</script>

<template>
  <main ref="root" class="view article" :class="[variant, { scrolled }]">
    <article class="inner-article">
      <div ref="visual" class="column-image" @pointerdown="drag.scrollUp" @wheel="emit('browse', $event)">
        <slot />
        <div ref="veil" class="veil" />
      </div>

      <div class="column-text" @wheel="onTextWheel">
        <div class="column-text-inner">
          <header class="article-header">
            <div>
              <div class="project-title">
                <h1 class="project-name">{{ title }}</h1>
              </div>
              <p class="project-tags"><span v-for="tag in tags" :key="tag">{{ tag }}</span></p>
            </div>
            <button type="button" class="scroll-down" aria-label="Lire le texte" @click="drag.scrollDown">
              <span class="arrow" />
            </button>
          </header>
          <div class="content-wrapper">
            <div v-if="html" class="content" v-html="html" />
          </div>
        </div>
        <SocialNav v-if="isPage" footer />
      </div>
    </article>

    <NuxtLink to="/" class="menu-trigger" :class="{ clicked: closing }" aria-label="Retour à l'accueil" @click="closing = true">
      <span class="bars"><span class="bar" /><span class="bar" /><span class="bar" /></span>
    </NuxtLink>
  </main>
</template>

<style scoped>
.article {
  overflow: hidden;
  background: var(--grey);
}

.inner-article {
  display: flex;
  width: 100%;
  height: 100%;
}

.page .inner-article {
  flex-direction: row-reverse;
}

.column-image {
  position: relative;
  width: 61.1111%;
  height: 100%;
  overflow: hidden;
  background: var(--white);
}

.veil {
  position: absolute;
  inset: 0;
  z-index: 10;
  background: var(--grey);
  pointer-events: none;
}

.column-text {
  display: flex;
  align-items: center;
  width: 38.8889%;
  height: 100%;
  padding: 0 0 0 40px;
}

.page .column-text {
  justify-content: flex-end;
  padding: 60px 40px 60px 100px;
}

.column-text-inner {
  width: 100%;
  max-width: 360px;
  padding: 60px 20px;
}

/* Le titre arrive à la hauteur du projet actif de l'accueil : 11,5px au-dessus du centre (`OPTICAL_SHIFT` dans `HomeView.vue`) */
@media only screen and (min-width: 691px) {
  .project .column-text-inner {
    padding-top: 48.5px;
    padding-bottom: 71.5px;
  }
}

.article-header {
  position: relative;
  padding: 40px 0 5px;
}

.article-header,
.content :deep(> p) {
  transform-origin: 0 50%;
}

/* `flow-root` : la marge du dernier paragraphe compte dans la hauteur animée, sinon le texte saute de 10px à la fin */
.content-wrapper {
  position: relative;
  display: flow-root;
}

.content {
  padding: 10px 0 0;
}

.content :deep(p) {
  margin: 0 0 20px;
}

.content :deep(a) {
  font-weight: 700;
  background: linear-gradient(#000, #000) 0 100% / 0 1px no-repeat;
  transition: background-size 0.3s var(--ease-out-quad);
}

.content :deep(a:hover) {
  background-size: 100% 1px;
}

/* Le souligné s'arrête avant l'icône : on retire sa largeur (padding + margin du `::after`) */
.content :deep(a[target='_blank']:hover) {
  background-size: calc(100% - 1.15em) 1px;
}

/* Icône des liens externes. En `inline` et avec un gluon de mots (U+2060) : elle ne passe jamais seule à la ligne.
   Pas de `mask` : Safari le dessine mal sur un élément `inline` */
.content :deep(a[target='_blank']::after) {
  margin-right: 0.15em;
  padding-left: 1em;
  background: url('~/assets/images/external-link.svg') 100% 50% / 0.7em 0.7em no-repeat;
  content: '\2060';
}

.menu-trigger {
  position: fixed;
  top: 25px;
  right: 25px;
  z-index: 900;
  width: 80px;
  height: 80px;
}

.bars {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 30px;
  height: 21px;
  margin: -10px 0 0 -15px;
}

.bar {
  position: absolute;
  right: 0;
  height: 1px;
  background: var(--black);
  transition: left 0.3s var(--ease-out-quad), right 0.3s var(--ease-out-quad);
}

.bar:nth-child(1) { top: 0; left: 0; }
.bar:nth-child(2) { top: 10px; left: 10px; }
.bar:nth-child(3) { top: 20px; left: 20px; }

.clicked .bar { left: 0; }
.clicked .bar:nth-child(1) { right: 20px; }
.clicked .bar:nth-child(2) { right: 10px; }

@media (hover: hover) {
  .menu-trigger:hover .bar { left: 0; }
  .menu-trigger:hover .bar:nth-child(1) { right: 20px; }
  .menu-trigger:hover .bar:nth-child(2) { right: 10px; }
}

.scroll-down {
  position: absolute;
  inset: 0;
  display: none;
  transition: opacity 0.3s var(--ease-out-quad);
}

.scrolled .scroll-down {
  opacity: 0;
}

.arrow {
  position: absolute;
  top: calc(50% - 3px);
  right: 57px;
  width: 5px;
  height: 5px;
  border: solid var(--black);
  border-width: 0 1px 1px 0;
  rotate: 45deg;
}

@media only screen and (max-width: 1200px) {
  .page .column-text {
    padding: 60px 20px 60px 40px;
  }
}

@media only screen and (max-width: 690px) {
  .inner-article {
    position: relative;
    display: block;
    height: auto;
  }

  .inner-article::before {
    position: absolute;
    inset: auto 0 100%;
    height: 100vh;
    background: var(--white);
    content: '';
  }

  .column-image {
    width: 100%;
    height: 80vh;
    height: 80svh;
  }

  .column-text,
  .page .column-text {
    display: block;
    width: 100%;
    height: auto;
    padding: 0;
  }

  .column-text-inner {
    max-width: 100%;
    padding: 0;
  }

  .article-header {
    display: flex;
    align-items: flex-end;
    min-height: 20vh;
    min-height: 20svh;
    padding: 20px 50px 30px;
  }

  .scroll-down {
    display: block;
  }

  .content-wrapper {
    padding: 0 50px 60px;
  }
}

@media only screen and (max-height: 450px), only screen and (max-width: 400px) {
  .menu-trigger {
    top: 5px;
    right: 5px;
  }
}

@media only screen and (max-width: 400px) {
  .article-header,
  .content-wrapper {
    padding-right: 30px;
    padding-left: 30px;
  }

  .arrow {
    right: 37px;
  }
}
</style>
