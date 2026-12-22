import site from '~/data/site.json'
import type { SiteContent } from '~/types/content'

/** Point d'entrée unique des contenus : seul fichier à changer pour passer à Prismic. */
export const useSiteContent = (): SiteContent => site
