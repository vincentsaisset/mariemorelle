import { cookie } from '@prismicio/client'
import type { SiteContent } from '~/types/content'
import { SITE_CONTENT_KEY } from '~/composables/useSiteContent'
import { toSiteContent } from '~/utils/prismic-content'

/** Une seule requête à Prismic pour toute la génération du site */
let generated: Promise<SiteContent> | undefined

/** Charge les contenus avant l'affichage. Dans le navigateur, ils viennent de la page générée, sans appel à Prismic. */
export default defineNuxtPlugin({
  name: 'site-content',
  dependsOn: ['prismic:setup'],
  async setup () {
    const { client } = usePrismic()
    const load = async () => toSiteContent(await client.dangerouslyGetAll())
    const previewing = import.meta.client && !!useCookie(cookie.preview).value

    const { data, error, refresh } = await useAsyncData(SITE_CONTENT_KEY, () => import.meta.prerender ? (generated ??= load()) : load())
    if (error.value) { throw error.value }

    if (previewing) {
      // Site statique : la page générée contient les contenus publiés, pas ceux de la prévisualisation
      await refresh()
      window.addEventListener('prismicPreviewUpdate', () => window.location.reload())
    }
    if (import.meta.prerender) {
      // Certaines catégories ne sont liées depuis aucune page
      prerenderRoutes(data.value!.types.map(({ uid }) => `/type/${uid}`))
    }
  },
})
