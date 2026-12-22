import brushUrl from '~/assets/images/brush.png'
import { gsap } from '~/utils/gsap'
import type { PaintRenderer } from './types'

const STEP = 5
const MAX_STEPS = 50
const GROW = 0.3
const HOLD = 1
const SHRINK = 0.5

interface Dab { x: number, y: number, born: number }

/** Pinceau en canvas 2D : des taches qui grandissent, tiennent, puis rétrécissent. */
export function createBrush (canvas: HTMLCanvasElement, zoom: number): PaintRenderer {
  const context = canvas.getContext('2d')!
  const brush = new Image()
  brush.src = brushUrl
  const hiddenImage = new Image()
  const easeOut = gsap.parseEase('power1.out')
  const easeIn = gsap.parseEase('power1.in')
  let ratio = 1
  let dabs: Dab[] = []
  let dirty = false
  let last: { x: number, y: number } | null = null

  const dabScale = (age: number) =>
    age < GROW ? easeOut(age / GROW) : age < HOLD ? 1 : 1 - easeIn((age - HOLD) / SHRINK)

  return {
    resize (width, height, pixelRatio) {
      ratio = pixelRatio
      canvas.width = width * ratio
      canvas.height = height * ratio
    },
    setImages (hidden) { hiddenImage.src = hidden },
    place (x, y) { last = { x, y } },
    move (x, y) {
      const born = gsap.ticker.time
      // Un geste rapide laisse un trait continu, pas des taches espacées
      if (last) {
        const distance = Math.hypot(x - last.x, y - last.y)
        const angle = Math.atan2(y - last.y, x - last.x)
        for (let i = 1; i * STEP <= distance && i <= MAX_STEPS; i++) {
          dabs.push({ x: last.x + Math.cos(angle) * i * STEP, y: last.y + Math.sin(angle) * i * STEP, born })
        }
      }
      dabs.push({ x, y, born })
      last = { x, y }
    },
    release () {},
    render (time) {
      dabs = dabs.filter(dab => time - dab.born < HOLD + SHRINK)
      if (!dabs.length && !dirty) { return }
      const { width, height } = canvas
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, width, height)
      dirty = dabs.length > 0
      if (!dirty || !brush.complete || !hiddenImage.complete || !hiddenImage.naturalWidth) { return }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.globalCompositeOperation = 'source-over'
      for (const dab of dabs) {
        const size = brush.naturalWidth * zoom * dabScale(time - dab.born)
        context.drawImage(brush, dab.x - size / 2, dab.y - size / 2, size, size)
      }
      // L'image cachée ne reste que là où le pinceau est passé
      context.globalCompositeOperation = 'source-in'
      const imageSize = hiddenImage.naturalWidth / 2
      context.drawImage(hiddenImage, (width / ratio - imageSize) / 2, (height / ratio - imageSize) / 2, imageSize, imageSize)
    },
    dispose () {},
  }
}
