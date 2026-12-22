import { Draggable, gsap } from '~/utils/gsap'
import { clamp } from '~/utils/geometry'
import { isBelow } from '~/utils/breakpoints'

/**
 * Défilement au glisser d'une page à deux colonnes : la colonne de texte quand elle dépasse
 * l'écran, ou l'article entier sur mobile.
 */
export function useArticleDrag (article: Readonly<Ref<HTMLElement | null>>) {
  const scrolled = ref(false)
  const find = (selector: string) => article.value!.querySelector<HTMLElement>(selector)!
  const skewed = () => gsap.utils.toArray<HTMLElement>('.article-header, .content > p', article.value)

  let textDrag: Draggable | undefined
  let pageDrag: Draggable | undefined
  let textScrollable = false
  let currentY: number | null = null
  let previousY: number | null = null

  const reset = (drag: Draggable) => {
    gsap.set(drag.target, { y: 0 })
    drag.update()
    drag.disable()
  }

  function check () {
    textScrollable = false
    if (!textDrag || !pageDrag) { return }
    if (isBelow('xtraSmall')) {
      reset(textDrag)
      pageDrag.enable().applyBounds(article.value!)
      return
    }
    reset(pageDrag)
    if (find('.column-text').offsetHeight <= find('.column-text-inner').offsetHeight) {
      textScrollable = true
      textDrag.enable().applyBounds(find('.column-text'))
    } else {
      reset(textDrag)
    }
  }

  // Les paragraphes s'inclinent selon la vitesse de défilement
  function render () {
    if (pageDrag) { scrolled.value = Math.ceil(Number(gsap.getProperty(pageDrag.target, 'y'))) < -20 }
    if (isTransitioning() || !textScrollable) { return }
    if (previousY !== null && currentY !== null) {
      const skew = clamp(-30, 30, (previousY - currentY) / (window.innerHeight / 4) * 45)
      gsap.to(skewed(), { skewY: skew, duration: 0.3, ease: 'power1.out', overwrite: 'auto' })
    }
    previousY = currentY
  }

  function onWheel (event: WheelEvent) {
    if (!textScrollable || !textDrag) { return }
    event.preventDefault()
    const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
    currentY = clamp(textDrag.minY, textDrag.maxY, (currentY ?? textDrag.y) - delta)
    gsap.to(textDrag.target, { y: currentY, duration: 0.3, ease: 'power1.out', overwrite: 'auto', onUpdate: () => { textDrag?.update() } })
  }

  const slideTo = (y: number) => {
    if (!pageDrag?.enabled()) { return }
    gsap.to(pageDrag.target, { y, duration: 0.5, ease: 'power1.out', overwrite: 'auto', onComplete: () => { pageDrag?.update() } })
  }

  onMounted(() => {
    const onDrag = function (this: Draggable) { currentY = this.y }
    const options: Draggable.Vars = { type: 'y', zIndexBoost: false, edgeResistance: 0.85, inertia: true, dragClickables: true, allowContextMenu: true }
    textDrag = Draggable.create(find('.column-text-inner'), { ...options, bounds: find('.column-text'), onDrag, onThrowUpdate: onDrag, onThrowComplete: onDrag })[0]!
    pageDrag = Draggable.create(find('.inner-article'), { ...options, bounds: article.value! })[0]!
    textDrag.disable()
    pageDrag.disable()
    gsap.ticker.add(render)
    window.addEventListener('resize', check)
  })
  onBeforeUnmount(() => {
    gsap.ticker.remove(render)
    window.removeEventListener('resize', check)
    textDrag?.kill()
    pageDrag?.kill()
  })

  return {
    scrolled,
    check,
    onWheel,
    /** Bloque le glisser de la page, le temps d'une interaction avec l'image */
    pause: () => { pageDrag?.disable() },
    stop: () => {
      textDrag?.disable()
      pageDrag?.disable()
      textScrollable = false
      gsap.killTweensOf(skewed())
    },
    scrollDown: () => {
      if (pageDrag) { slideTo(-Math.min(0.8 * window.innerHeight, find('.inner-article').offsetHeight - window.innerHeight)) }
    },
    scrollUp: () => slideTo(0),
  }
}
