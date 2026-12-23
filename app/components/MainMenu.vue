<script setup lang="ts">
import { gsap } from '~/utils/gsap'

const { menu } = useSiteContent()
const route = useRoute()
const list = useTemplateRef<HTMLElement>('list')
/** Entrée cliquée : passe en gras dès le clic, et l'entrée active redevient maigre */
const clicked = ref<string | null>(null)

function onClick (event: MouseEvent, path: string) {
  // Ouverture dans un autre onglet : la page ne change pas
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return }
  clicked.value = path
}

// Navigation annulée : le menu retrouve son état
const removeAfterEach = useRouter().afterEach((_to, _from, failure) => {
  if (failure) { clicked.value = null }
})
onBeforeUnmount(removeAfterEach)

const items = computed(() => [
  { label: 'About', path: '/about' },
  ...menu.map(type => ({ label: type.name, path: `/type/${type.uid}` })),
].map((item) => {
  const current = route.path.replace(/\/$/, '') === item.path
  // L'entrée active ramène à l'accueil
  const bold = clicked.value === null ? current : clicked.value === item.path && !current
  return { ...item, current, bold, to: current ? '/' : item.path }
}))

const labels = () => gsap.utils.toArray<HTMLElement>('.label', list.value)

defineExpose({
  enter: () => gsap.timeline().from(labels(), { yPercent: -100, duration: 0.5, ease: 'power4.out', stagger: 0.1 }),
  leave: () => gsap.timeline().to(labels().reverse(), { yPercent: -100, duration: 0.5, ease: 'power4.out', stagger: 0.1 }),
})
</script>

<template>
  <nav class="main-menu" aria-label="Menu principal">
    <ul ref="list">
      <li v-for="item in items" :key="item.path">
        <NuxtLink
          :to="item.to"
          :aria-current="item.current ? 'page' : undefined"
          :class="{ bold: item.bold, out: clicked === item.path && item.current }"
          @click="onClick($event, item.path)"
        >
          <span class="mask">
            <span class="label">
              <span class="base">{{ item.label }}</span>
              <span class="default" aria-hidden="true">{{ item.label }}</span>
              <span class="hover" aria-hidden="true">{{ item.label }}</span>
            </span>
          </span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.main-menu {
  position: absolute;
  top: 0;
  left: 100%;
  z-index: 900;
  width: 100vh;
  width: 100svh;
  height: 120px;
  padding: 30px;
  font-size: 20px;
  line-height: 20px;
  transform: rotate(90deg);
  transform-origin: 0 0;
}

ul {
  display: flex;
}

a {
  display: block;
  height: 60px;
  padding: 20px;
}

.mask,
.label {
  position: relative;
  display: block;
  /* Le libellé gras est plus large que le maigre : on ne masque que verticalement */
  overflow-x: visible;
  overflow-y: clip;
}

.mask {
  /* Hauteur supplémentaire pour les accents des capitales, sans déplacer le texte */
  margin: -0.25em 0;
  line-height: 1.5;
}

.base,
.default,
.hover {
  display: block;
  letter-spacing: 0.05em;
  text-align: center;
}

.base {
  opacity: 0;
}

.default,
.hover {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transition: transform 0.5s var(--ease-out-quint);
}

.hover {
  top: -100%;
  right: -20px;
  left: -20px;
  width: auto;
  font-weight: 700;
}

a.bold .default,
a.bold .hover {
  transform: translateY(100%);
}

@media (hover: hover) {
  a:not(.out):hover .default,
  a:not(.out):hover .hover {
    transform: translateY(100%);
  }
}

@media only screen and (max-width: 1200px) {
  .main-menu {
    height: 60px;
    padding: 0 30px;
  }
}

@media only screen and (max-width: 690px) {
  .main-menu {
    padding: 0 10px;
  }
}

@media only screen and (max-height: 450px), only screen and (max-width: 400px) {
  .main-menu {
    padding: 0 5px;
    font-size: 14px;
    line-height: 14px;
  }

  a {
    height: 40px;
    padding: 12px 15px 13px;
  }
}

@media only screen and (max-height: 370px) {
  .main-menu {
    padding: 0;
  }

  a {
    padding: 12px 8px 13px 7px;
  }
}
</style>
