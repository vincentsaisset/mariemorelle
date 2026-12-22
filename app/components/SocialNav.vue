<script setup lang="ts">
import { gsap } from '~/utils/gsap'
import { SOCIAL_ICONS } from '~/utils/social-icons'

const { settings } = useSiteContent()
const root = useTemplateRef<HTMLElement>('root')
// L'adresse n'est ajoutée que dans le navigateur, pour ne pas l'exposer aux robots dans le HTML
const email = ref('')
onMounted(() => { email.value = `mailto:${settings.email}` })

const links = computed(() => [
  { icon: 'email' as const, label: 'Écrire un e-mail', href: email.value || undefined, target: undefined },
  { icon: 'facebook' as const, label: 'Facebook', href: settings.facebook, target: '_blank' },
  { icon: 'instagram' as const, label: 'Instagram', href: settings.instagram, target: '_blank' },
])

const icons = () => gsap.utils.toArray<HTMLElement>('svg', root.value)

defineExpose({
  enter: () => gsap.timeline().from(icons(), { x: 20, duration: 0.5, ease: 'power4.out', stagger: 0.1 }),
  leave: () => gsap.timeline().to(icons(), { x: 20, duration: 0.5, ease: 'power4.out', stagger: 0.1 }),
})
</script>

<template>
  <nav ref="root" class="social-nav" aria-label="Réseaux sociaux">
    <a v-for="link in links" :key="link.icon" :class="link.icon" :href="link.href" :target="link.target" rel="noopener" :aria-label="link.label">
      <span v-for="layer in ['base', 'hover']" :key="layer" class="inner" :class="layer" aria-hidden="true">
        <svg :viewBox="SOCIAL_ICONS[link.icon].viewBox">
          <path v-for="path in SOCIAL_ICONS[link.icon].paths" :key="path" :d="path" />
        </svg>
      </span>
    </a>
  </nav>
</template>

<style scoped>
.social-nav {
  position: fixed;
  right: 0;
  bottom: 0;
  z-index: 901;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: 120px;
  height: 150px;
  padding: 0 30px 45px;
}

a {
  position: relative;
  width: 60px;
  height: 35px;
}

.inner {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px;
  overflow: hidden;
}

svg {
  position: relative;
  left: 0;
  width: 16px;
  height: 16px;
  transition: left 0.3s var(--ease-out-quad);
}

.facebook svg {
  width: 8px;
}

.hover svg {
  left: 100%;
}

@media (hover: hover) {
  a:hover .base svg {
    left: -100%;
  }

  a:hover .hover svg {
    left: 0;
  }
}

@media only screen and (max-width: 1200px) {
  .social-nav {
    width: 60px;
    padding: 0 0 30px;
  }
}

@media only screen and (max-height: 450px), only screen and (max-width: 400px) {
  .social-nav {
    width: 40px;
    padding: 0 0 15px;
  }

  a {
    width: 40px;
  }

  .inner {
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
  }

  .facebook svg {
    width: 5px;
    height: 10px;
  }

  .instagram svg {
    width: 10px;
    height: 10px;
  }
}

@media only screen and (max-height: 370px) {
  .social-nav {
    padding: 0;
  }

  a {
    height: 30px;
  }
}
</style>
