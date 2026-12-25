/** Dessins déjà détourés, par adresse d'origine : gardés d'une page à l'autre */
const cuts = new Map<string, Promise<string>>()
const waiting = new Map<string, { resolve: (url: string) => void, reject: () => void }>()
let worker: Worker | undefined

function startWorker () {
  const started = new Worker(new URL('./cut-paper.worker.ts', import.meta.url), { type: 'module' })
  started.onmessage = ({ data: { url, blob } }: MessageEvent<{ url: string, blob: Blob | null }>) => {
    if (blob) { waiting.get(url)?.resolve(URL.createObjectURL(blob)) } else { waiting.get(url)?.reject() }
    waiting.delete(url)
  }
  started.onerror = () => {
    for (const { reject } of waiting.values()) { reject() }
    waiting.clear()
  }
  return started
}

async function cut (image: HTMLImageElement, url: string) {
  await image.decode()
  const bitmap = await createImageBitmap(image)
  worker ??= startWorker()
  return new Promise<string>((resolve, reject) => {
    waiting.set(url, { resolve, reject })
    worker!.postMessage({ url, bitmap }, [bitmap])
  })
}

/** Remplace un dessin par sa version sans fond gris, calculée hors du fil principal. Échoue si le navigateur ne le permet pas. */
export async function cutPaper (image: HTMLImageElement) {
  const url = image.src
  if (!cuts.has(url)) { cuts.set(url, cut(image, url)) }
  image.src = await cuts.get(url)!
  await image.decode()
}
