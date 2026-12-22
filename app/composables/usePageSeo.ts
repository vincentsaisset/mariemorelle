interface PageSeo {
  title: string
  description?: string
  image?: string
}

export function usePageSeo (seo: PageSeo) {
  const { settings } = useSiteContent()
  const route = useRoute()
  // Sans barre finale, comme les adresses servies par Cloudflare
  const url = `https://www.marie-morelle.com${route.path.replace(/\/+$/, '')}`
  useSeoMeta({
    title: seo.title,
    description: seo.description || undefined,
    ogType: 'website',
    ogSiteName: settings.siteName,
    ogLocale: 'fr_FR',
    ogTitle: seo.title,
    ogDescription: seo.description,
    ogUrl: url,
    ogImage: seo.image || settings.ogImage,
    twitterCard: 'summary_large_image',
  })
  useHead({ link: [{ rel: 'canonical', href: url }] })
}
