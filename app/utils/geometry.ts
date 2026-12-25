export interface Point { x: number, y: number }

/** Quadrilatère : haut gauche, haut droite, bas droite, bas gauche. */
export interface Quad { p1: Point, p2: Point, p3: Point, p4: Point }

export const rectQuad = (x: number, y: number, width: number, height: number): Quad => ({
  p1: { x, y },
  p2: { x: x + width, y },
  p3: { x: x + width, y: y + height },
  p4: { x, y: y + height },
})

const px = (n: number) => `${Math.round(n * 100) / 100}px`

/** `clip-path: polygon()` d'un quadrilatère, en pixels de l'élément. */
export const toClipPath = ({ p1, p2, p3, p4 }: Quad) =>
  `polygon(${[p1, p2, p3, p4].map(p => `${px(p.x)} ${px(p.y)}`).join(', ')})`

export const clamp = (min: number, max: number, value: number) => Math.max(min, Math.min(max, value))

export const mixPoint = (from: Point, to: Point, ratio: number): Point => ({
  x: from.x + (to.x - from.x) * ratio,
  y: from.y + (to.y - from.y) * ratio,
})
