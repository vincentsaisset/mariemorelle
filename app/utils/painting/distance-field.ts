/** Cases sur le côté du dessin */
const CELLS = 64
/** Largeur et hauteur du champ, en côtés de dessin : il déborde autour, là où la couleur se répand */
export const FIELD_COLUMNS = 5
export const FIELD_ROWS = 3
export const FIELD_WIDTH = CELLS * FIELD_COLUMNS
export const FIELD_HEIGHT = CELLS * FIELD_ROWS
/** Opacité à partir de laquelle une case fait partie du dessin */
const SOLID = 0.12 * 255
const FAR = 1e9

/** Distance au carré au plus proche point d'une ligne (Felzenszwalb et Huttenlocher) */
function transform (line: Float32Array) {
  const length = line.length
  const result = new Float32Array(length)
  const parabolas = new Int32Array(length)
  const bounds = new Float32Array(length + 1)
  const meet = (a: number, b: number) => ((line[a]! + a * a) - (line[b]! + b * b)) / (2 * (a - b))
  let last = 0
  bounds[0] = -Infinity
  bounds[1] = Infinity
  for (let q = 1; q < length; q++) {
    let at = meet(q, parabolas[last]!)
    while (at <= bounds[last]!) { at = meet(q, parabolas[--last]!) }
    parabolas[++last] = q
    bounds[last] = at
    bounds[last + 1] = Infinity
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (bounds[k + 1]! < q) { k++ }
    result[q] = (q - parabolas[k]!) ** 2 + line[parabolas[k]!]!
  }
  return result
}

/** Distance au dessin en chaque point autour de lui, comptée en côtés de dessin. Le dessin est au centre du champ. */
export function createDistanceField (layers: CanvasImageSource[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = CELLS
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  for (const layer of layers) { context.drawImage(layer, 0, 0, CELLS, CELLS) }
  const { data } = context.getImageData(0, 0, CELLS, CELLS)

  const field = new Float32Array(FIELD_WIDTH * FIELD_HEIGHT).fill(FAR)
  const left = (FIELD_WIDTH - CELLS) / 2
  const top = (FIELD_HEIGHT - CELLS) / 2
  for (let y = 0; y < CELLS; y++) {
    for (let x = 0; x < CELLS; x++) {
      if (data[(y * CELLS + x) * 4 + 3]! > SOLID) { field[(y + top) * FIELD_WIDTH + x + left] = 0 }
    }
  }
  for (let y = 0; y < FIELD_HEIGHT; y++) {
    field.set(transform(field.slice(y * FIELD_WIDTH, (y + 1) * FIELD_WIDTH)), y * FIELD_WIDTH)
  }
  const column = new Float32Array(FIELD_HEIGHT)
  for (let x = 0; x < FIELD_WIDTH; x++) {
    for (let y = 0; y < FIELD_HEIGHT; y++) { column[y] = field[y * FIELD_WIDTH + x]! }
    transform(column).forEach((value, y) => { field[y * FIELD_WIDTH + x] = Math.sqrt(value) / CELLS })
  }
  return field
}
