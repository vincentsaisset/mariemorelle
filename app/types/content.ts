/** Contenus du site, indépendants de leur source (JSON local aujourd'hui, Prismic ensuite). */
export interface ProjectImage {
  url: string
  alt: string
}

export interface Project {
  uid: string
  name: string
  tags: string[]
  /** uid des types (`/type/:uid`) auxquels le projet appartient */
  types: string[]
  background: string
  foreground: string
  images: ProjectImage[]
  html: string
  description: string
  ogImage: string
}

/** Une même image en trois tailles : grand écran, ≤ 1200px, ≤ 400px. */
export type ResponsiveImage = string[]

export interface SiteContent {
  settings: { siteName: string, email: string, facebook: string, instagram: string, ogImage: string }
  home: { metaTitle: string, metaDescription: string, ogDescription: string }
  types: { uid: string, name: string }[]
  projects: Project[]
  about: { title: string, subtitle: string, html: string, visible: ResponsiveImage, hidden: ResponsiveImage }
  notFound: { hidden: ResponsiveImage }
}
