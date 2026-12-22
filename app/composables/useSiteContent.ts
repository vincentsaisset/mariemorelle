import type { SiteContent } from '~/types/content'

export const SITE_CONTENT_KEY = 'site-content'

/** Contenus du site, chargés depuis Prismic par `plugins/site-content.ts`. */
export const useSiteContent = (): SiteContent => useNuxtData<SiteContent>(SITE_CONTENT_KEY).data.value!
