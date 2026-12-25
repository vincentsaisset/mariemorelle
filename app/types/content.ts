/** Contenus du site, indépendants de Prismic (voir `utils/prismic-content.ts`). */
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
  /** Couleur de la bande de l'accueil */
  color: string
  background: string
  foreground: string
  images: ProjectImage[]
  html: string
  metaTitle: string
  description: string
  ogImage: string
}

/** Une même image en trois tailles : grand écran, ≤ 1200px, ≤ 400px. */
export type ResponsiveImage = string[]

export interface PageMeta {
  metaTitle: string
  metaDescription: string
  ogImage: string
}

export interface Category extends PageMeta {
  uid: string
  name: string
}

export interface SiteContent {
  settings: { siteName: string, email: string, facebook: string, instagram: string, ogImage: string }
  home: PageMeta
  /** Catégories affichées dans le menu */
  menu: Category[]
  /** Toutes les catégories : une page `/type/:uid` chacune */
  types: Category[]
  projects: Project[]
  /** `mask` limite l'aquarelle aux bulles, vide tant qu'il n'est pas fourni */
  about: { title: string, subtitle: string, html: string, visible: ResponsiveImage, hidden: ResponsiveImage, mask: string } & PageMeta | null
  notFound: { hidden: ResponsiveImage }
}
