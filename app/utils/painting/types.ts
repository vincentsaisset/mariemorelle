/** Moteur de rendu de `PaintingCanvas`. Les positions sont en pixels CSS depuis le coin haut gauche. */
export interface PaintRenderer {
  resize: (width: number, height: number, ratio: number) => void
  setImages: (hidden: string, visible?: string, mask?: string) => void
  /** Place le pointeur sans peindre le trajet qui l'y a mené */
  place: (x: number, y: number) => void
  move: (x: number, y: number) => void
  /** Le pointeur est levé ou sorti du visuel */
  release: () => void
  render: (time: number) => void
  dispose: () => void
}
