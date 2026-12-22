interface PageSeo {
  title: string
  description?: string
  ogTitle?: string
  ogDescription?: string
  image?: string
}

export function usePageSeo (seo: PageSeo) {
  const { settings } = useSiteContent()
  const route = useRoute()
  const url = `https://www.marie-morelle.com${route.path.replace(/\/?$/, '/')}`
  const image = `https://www.marie-morelle.com${seo.image ?? settings.ogImage}`
  useSeoMeta({
    title: seo.title,
    description: seo.description,
    ogType: 'website',
    ogSiteName: settings.siteName,
    ogLocale: 'fr_FR',
    ogTitle: seo.ogTitle ?? seo.title,
    ogDescription: seo.ogDescription ?? seo.description,
    ogUrl: url,
    ogImage: image,
    twitterCard: 'summary_large_image',
  })
  useHead({ link: [{ rel: 'canonical', href: url }] })
}
