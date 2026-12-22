import type { ViewKind } from '~/composables/useView'
import { isBelow } from '~/utils/breakpoints'
import { gsap } from '~/utils/gsap'

/** Vues qui affichent les réseaux sociaux : entre elles, le bloc reste en place (sauf About sur mobile) */
export const hasSocialNav = (kind: ViewKind) => kind === 'home' || kind === 'type' || kind === 'page'

// État du navigateur seulement : jamais lu ni écrit pendant le rendu serveur.
let icons: () => HTMLElement[] = () => []
let shown = false

/** À appeler par le composant, monté une seule fois hors des pages. */
export function registerSocialNav (getIcons: () => HTMLElement[]) {
  icons = getIcons
  shown = false
}

/** Animations jouées par les pages ; vides si le bloc est déjà dans l'état voulu. */
export const socialNav = {
  enter () {
    const timeline = gsap.timeline()
    if (shown) { return timeline }
    shown = true
    return timeline.fromTo(icons(), { x: 20 }, { x: 0, duration: 0.5, ease: 'power4.out', stagger: 0.1 })
  },
  leave (from: ViewKind, to: ViewKind) {
    const timeline = gsap.timeline()
    // Sur mobile, About a ses liens en pied de page : le bloc fixe sort avant, et rentre après
    const inFooter = isBelow('xtraSmall') && (from === 'page' || to === 'page')
    if (!shown || (hasSocialNav(to) && !inFooter)) { return timeline }
    shown = false
    return timeline.to(icons(), { x: 20, duration: 0.5, ease: 'power4.out', stagger: 0.1 })
  },
}
