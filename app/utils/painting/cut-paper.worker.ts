/** Gris du papier (`--grey`), sur lequel les arrière-plans de l'accueil sont aplatis */
const PAPER = 245
/** Écart admis autour de ce gris */
const TOLERANCE = 1
/** Distance au papier, en pixels de l'image, sous laquelle un pixel peut être un bord adouci */
const EDGE = 2

/**
 * Retire le fond gris d'un dessin, pour laisser voir la couleur de la bande derrière lui.
 * Les blancs du dessin, plus clairs que le fond, restent blancs. Une image déjà détourée ne change pas.
 */
async function cut (bitmap: ImageBitmap) {
  const { width, height } = bitmap
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const picture = context.getImageData(0, 0, width, height)
  const { data } = picture

  // 1 pour le papier, puis étendu aux pixels voisins, en ligne puis en colonne
  const near = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < near.length; i++, p += 4) {
    near[i] = Number(data[p + 3] === 255 && Math.abs(data[p]! - PAPER) <= TOLERANCE && Math.abs(data[p + 1]! - PAPER) <= TOLERANCE && Math.abs(data[p + 2]! - PAPER) <= TOLERANCE)
  }
  const spread = (source: Uint8Array, stride: number) => {
    const result = source.slice()
    for (let i = 0; i < source.length; i++) {
      if (!source[i]) { continue }
      for (let d = -EDGE; d <= EDGE; d++) {
        const at = i + d * stride
        if (at >= 0 && at < result.length) { result[at] = 1 }
      }
    }
    return result
  }
  const edge = spread(spread(near, 1), width)

  for (let i = 0, p = 0; i < near.length; i++, p += 4) {
    if (near[i]) { data[p + 3] = 0; continue }
    if (!edge[i]) { continue }
    // Part du dessin dans un bord adouci : la plus petite qui explique la couleur du pixel
    let alpha = 0
    for (let c = 0; c < 3; c++) {
      const value = data[p + c]!
      alpha = Math.max(alpha, value < PAPER ? (PAPER - value) / PAPER : (value - PAPER) / (255 - PAPER))
    }
    for (let c = 0; c < 3; c++) { data[p + c] = PAPER + (data[p + c]! - PAPER) / alpha }
    data[p + 3] = 255 * alpha
  }
  context.putImageData(picture, 0, 0)
  return canvas.convertToBlob()
}

self.onmessage = async ({ data: { url, bitmap } }: MessageEvent<{ url: string, bitmap: ImageBitmap }>) => {
  self.postMessage({ url, blob: await cut(bitmap).catch(() => null) })
}
