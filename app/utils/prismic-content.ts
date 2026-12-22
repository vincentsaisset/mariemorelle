import { asHTML, asImageSrc, asLink, isFilled } from '@prismicio/client'
import type { Content, ImageField, KeyTextField } from '@prismicio/client'
import type { PageMeta, ProjectImage, ResponsiveImage, SiteContent } from '~/types/content'

type AnyDocument = Content.AllDocumentTypes

const src = (field: ImageField, width?: number) => asImageSrc(field, width ? { w: width } : {}) ?? ''
/** Du plus grand au plus petit écran, voir `ResponsiveImage` */
const responsive = (field: ImageField, widths = [2000, 1380, 800]): ResponsiveImage => widths.map(width => src(field, width))
const html = (field: Parameters<typeof asHTML>[0]) => asHTML(field) ?? ''

const meta = (data: { meta_title: KeyTextField, meta_description: KeyTextField, meta_image: ImageField }): PageMeta => ({
  metaTitle: data.meta_title ?? '',
  metaDescription: data.meta_description ?? '',
  ogImage: src(data.meta_image),
})

/** Un fichier image choisi par erreur dans le champ vidéo est ignoré */
const visual = ({ image, video, video_sound: sound }: Content.ProjectDocumentDataGalleryItem): ProjectImage => ({
  url: src(image),
  alt: image.alt ?? '',
  ...(isFilled.linkToMedia(video) && video.kind !== 'image' && { video: { url: video.url, sound } }),
})

/** Assemble les documents Prismic en contenus du site. */
export function toSiteContent (documents: AnyDocument[]): SiteContent {
  const single = <Type extends AnyDocument['type']>(type: Type) => {
    const document = documents.find(doc => doc.type === type)
    if (!document) { throw new Error(`Document Prismic « ${type} » introuvable : est-il publié ?`) }
    return document as Extract<AnyDocument, { type: Type }>
  }
  const byId = <Type extends 'category' | 'project'>(type: Type, id: string) =>
    documents.find(doc => doc.type === type && doc.id === id) as Extract<AnyDocument, { type: Type }> | undefined

  const settings = single('settings').data
  const home = single('home').data
  /** Sans document About publié, la page renvoie une 404 */
  const about = documents.find(doc => doc.type === 'about')?.data

  /** Les liens vers un document dépublié sont ignorés */
  const categories = (items: { category: Content.SettingsDocumentDataMenuItem['category'] }[]) =>
    items.flatMap(({ category }) => (isFilled.contentRelationship(category) && byId('category', category.id)) || [])
  const category = (doc: Content.CategoryDocument) => ({ uid: doc.uid, name: doc.data.name ?? '', ...meta(doc.data) })

  return {
    settings: {
      siteName: settings.site_name ?? '',
      email: settings.email ?? '',
      facebook: asLink(settings.facebook) ?? '',
      instagram: asLink(settings.instagram) ?? '',
      ogImage: src(settings.default_share_image),
    },
    home: meta(home),
    menu: categories(settings.menu).map(category),
    types: documents.filter(doc => doc.type === 'category').map(category),
    projects: home.projects.flatMap(({ project: link }) => {
      const doc = isFilled.contentRelationship(link) && byId('project', link.id)
      if (!doc) { return [] }
      const { data } = doc
      const name = data.name ?? ''
      const projectCategories = categories(data.categories)
      return [{
        uid: doc.uid,
        name,
        tags: projectCategories.map(({ data: { name: tag } }) => tag ?? ''),
        types: projectCategories.map(({ uid }) => uid),
        background: src(data.home_background),
        foreground: src(data.home_foreground),
        images: data.gallery.map(visual).filter(({ url, video }) => url || video).map((item, index) => ({
          ...item,
          alt: item.alt || `${name}, ${item.video ? 'vidéo' : 'illustration'} ${index + 1} de Marie Morelle`,
        })),
        html: html(data.text),
        metaTitle: data.meta_title ?? '',
        description: data.meta_description ?? '',
        ogImage: src(data.meta_image),
      }]
    }),
    about: about ? {
      title: about.title ?? '',
      subtitle: about.subtitle ?? '',
      html: html(about.text),
      visible: responsive(about.portrait),
      hidden: responsive(about.portrait_hidden),
      // En PNG : une compression avec perte ferait baver les bords du masque
      mask: asImageSrc(about.portrait_mask, { w: 1000, fm: 'png', auto: undefined }) ?? '',
      ...meta(about),
    } : null,
    notFound: { hidden: responsive(settings.not_found_image, [2000, 2000, 1600]) },
  }
}
