/** Gris d'origine de la bande, et des autres pages */
export const BAND_GREY = 'var(--grey)'

/**
 * Couleur de la bande de l'accueil pour chaque projet, choisie d'après ses dessins. Un projet absent d'ici garde la bande grise.
 * Pour la rendre modifiable, ajouter un champ couleur au projet dans Prismic et le lire dans `prismic-content.ts`.
 */
export const projectColors: Record<string, string> = {
  '28-minutes': '#f3eaca',
  'causette': '#ecd5da',
  'le-monde': '#cddbe6',
  'sine-madame': '#eed9c4',
  'elle': '#cfe0dc',
  'sarbacane': '#dfe5c3',
}
