<script setup lang="ts">
import { gsap } from '~/utils/gsap'
import { SOCIAL_ICONS } from '~/utils/social-icons'

/** `footer` : version en ligne du pied de page d'About, sur mobile, à la place du bloc fixe */
const props = defineProps<{ footer?: boolean }>()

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

// Le bloc vit hors des pages : il ne bouge pas de l'accueil à About
const route = useRoute()
const kind = computed(() => viewKind(route.path))
if (import.meta.client && !props.footer) {
  registerSocialNav(() => gsap.utils.toArray<HTMLElement>('svg', root.value))
}
</script>

<template>
  <nav v-show="footer || hasSocialNav(kind)" ref="root" class="social-nav" :class="{ footer, 'on-page': !footer && kind === 'page' }" aria-label="Réseaux sociaux">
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

.social-nav.footer {
  display: none;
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

@media only screen and (max-width: 690px) {
  .social-nav.on-page {
    display: none;
  }

  /* L'icône, centrée dans son lien, s'aligne sur le bord droit du texte */
  .social-nav.footer {
    position: static;
    display: flex;
    flex-direction: row;
    width: auto;
    height: auto;
    padding: 0 28px 30px;
  }
}

@media only screen and (max-width: 400px) {
  .social-nav.footer {
    padding: 0 17px 20px;
  }
}
</style>
