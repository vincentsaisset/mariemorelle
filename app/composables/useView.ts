import type { RouteLocationNormalized } from 'vue-router'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'

export type ViewKind = 'home' | 'type' | 'project' | 'page' | 'other'

export interface EnterContext {
  /** Première page affichée : l'intro du site */
  first: boolean
  from: ViewKind | null
  fromPath: string | null
}

interface View {
  enter: (context: EnterContext) => gsap.core.Timeline
  leave: (to: ViewKind) => gsap.core.Timeline
}

export const viewKind = (path: string): ViewKind => {
  if (path === '/') { return 'home' }
  if (path.startsWith('/type/')) { return 'type' }
  if (path.startsWith('/projet/')) { return 'project' }
  if (path.startsWith('/about')) { return 'page' }
  return 'other'
}

// État du navigateur seulement : jamais lu ni écrit pendant le rendu serveur.
const state = {
  transitioning: true,
  introPlayed: false,
  previousPath: null as string | null,
  leaving: null as Promise<void> | null,
}

export const isTransitioning = () => state.transitioning

/** À appeler quand on quitte une vue hors du routeur (page d'erreur). */
export const markViewLeft = (path: string) => { state.previousPath = path }

const setTransitioning = (value: boolean) => {
  state.transitioning = value
  document.documentElement.classList.toggle('page-transitioning', value)
}

const play = (timeline: gsap.core.Timeline) => new Promise<void>((resolve) => {
  timeline.eventCallback('onComplete', () => resolve())
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    timeline.timeScale(1000)
  }
  timeline.play()
})

/**
 * Cycle de vie d'une page animée. L'animation de sortie retient la navigation (garde du routeur),
 * puis la page suivante se monte et joue son animation d'entrée : jamais deux pages à la fois.
 */
export function useView (view: View) {
  const router = useRouter()
  let alive = true

  const enter = async (context: EnterContext) => {
    setTransitioning(true)
    await play(view.enter(context))
    if (alive && !state.leaving) { setTransitioning(false) }
  }

  const leave = (to: RouteLocationNormalized, from: RouteLocationNormalized) => {
    if (to.path === from.path) { return }
    if (!state.leaving) {
      setTransitioning(true)
      state.leaving = play(view.leave(viewKind(to.path)))
    }
    state.previousPath = from.path
    return state.leaving
  }

  onBeforeRouteLeave(leave)
  onBeforeRouteUpdate(leave)

  // Navigation annulée pendant la sortie (retour à la page en cours) : on la rejoue.
  const removeAfterEach = router.afterEach((to, from, failure) => {
    if (state.leaving && isNavigationFailure(failure, NavigationFailureType.aborted | NavigationFailureType.duplicated)) {
      state.leaving = null
      enter({ first: false, from: viewKind(from.path), fromPath: from.path })
    }
  })

  onMounted(async () => {
    state.leaving = null
    const first = !state.introPlayed && state.previousPath === null
    if (first) { await document.fonts.ready }
    if (!alive) { return }
    state.introPlayed = true
    const done = enter({
      first,
      from: state.previousPath === null ? null : viewKind(state.previousPath),
      fromPath: state.previousPath,
    })
    document.documentElement.classList.remove('intro-loading')
    if (first) { window.dispatchEvent(new Event('site:intro')) }
    await done
  })

  onBeforeUnmount(() => {
    alive = false
    removeAfterEach()
  })
}
