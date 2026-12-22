export const BREAKPOINTS = { ultraSmall: 400, xtraSmall: 690, small: 1024, medium: 1200 } as const

const matches = (query: string) => window.matchMedia(query).matches

export const isBelow = (name: keyof typeof BREAKPOINTS) => matches(`(max-width: ${BREAKPOINTS[name]}px)`)

/** Taille d'image à utiliser dans un `ResponsiveImage`. */
export const responsiveImageIndex = () =>
  isBelow('ultraSmall') || matches('(max-height: 400px)') ? 2 : isBelow('medium') ? 1 : 0
