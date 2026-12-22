import type * as prismic from "@prismicio/client";

type Simplify<T> = { [KeyType in keyof T]: T[KeyType] };


type PickContentRelationshipFieldData<
	TRelationship extends prismic.CustomTypeModelFetchCustomTypeLevel1 | prismic.CustomTypeModelFetchCustomTypeLevel2 | prismic.CustomTypeModelFetchGroupLevel1 | prismic.CustomTypeModelFetchGroupLevel2,
	TData extends Record<string, prismic.AnyRegularField | prismic.GroupField | prismic.NestedGroupField | prismic.SliceZone>,
	TLang extends string
> = |
	// Content relationship fields
	{
		[TSubRelationship in Extract<
			TRelationship["fields"][number], prismic.CustomTypeModelFetchContentRelationshipLevel1
		> as TSubRelationship["id"]]:
			ContentRelationshipFieldWithData<TSubRelationship["customtypes"], TLang>;
	} &
	// Group
	{
		[TGroup in Extract<
			TRelationship["fields"][number], prismic.CustomTypeModelFetchGroupLevel1 | prismic.CustomTypeModelFetchGroupLevel2
		> as TGroup["id"]]:
			TData[TGroup["id"]] extends prismic.GroupField<infer TGroupData>
				? prismic.GroupField<PickContentRelationshipFieldData<TGroup, TGroupData, TLang>>
				: never
	} &
	// Other fields
	{
		[TFieldKey in Extract<TRelationship["fields"][number], string>]:
			TFieldKey extends keyof TData ? TData[TFieldKey] : never;
	};

type ContentRelationshipFieldWithData<
	TCustomType extends readonly (prismic.CustomTypeModelFetchCustomTypeLevel1 | string)[] | readonly (prismic.CustomTypeModelFetchCustomTypeLevel2 | string)[],
	TLang extends string = string
> = {
	[ID in Exclude<TCustomType[number], string>["id"]]:
		prismic.ContentRelationshipField<
			ID,
			TLang,
			PickContentRelationshipFieldData<
				Extract<TCustomType[number], { id: ID }>,
				Extract<prismic.Content.AllDocumentTypes, { type: ID }>["data"],
				TLang
			>
		>
}[Exclude<TCustomType[number], string>["id"]];

/**
 * Content for About documents
 */
interface AboutDocumentData {
	/**
	 * Titre field in *About*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.title
	 * - **Tab**: About
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	title: prismic.KeyTextField;
	
	/**
	 * Sous-titre field in *About*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.subtitle
	 * - **Tab**: About
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	subtitle: prismic.KeyTextField;
	
	/**
	 * Texte field in *About*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.text
	 * - **Tab**: About
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	text: prismic.RichTextField;
	
	/**
	 * Portrait field in *About*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.portrait
	 * - **Tab**: About
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	portrait: prismic.ImageField<never>;
	
	/**
	 * Portrait révélé au pinceau field in *About*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.portrait_hidden
	 * - **Tab**: About
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	portrait_hidden: prismic.ImageField<never>;
	
	/**
	 * Masque des bulles (PNG cadré comme le portrait : bulles en blanc, reste en noir) field in *About*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.portrait_mask
	 * - **Tab**: About
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	portrait_mask: prismic.ImageField<never>;/**
	 * Titre (SEO) field in *About*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Titre affiché dans les moteurs de recherche et les partages
	 * - **API ID Path**: about.meta_title
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Description (SEO) field in *About*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Résumé de la page en une ou deux phrases
	 * - **API ID Path**: about.meta_description
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
	
	/**
	 * Image de partage field in *About*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: about.meta_image
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	meta_image: prismic.ImageField<never>;
}

/**
 * About document from Prismic
 *
 * - **API ID**: `about`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type AboutDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<AboutDocumentData>, "about", Lang>;

/**
 * Content for Catégorie documents
 */
interface CategoryDocumentData {
	/**
	 * Nom field in *Catégorie*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: category.name
	 * - **Tab**: Catégorie
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	name: prismic.KeyTextField;/**
	 * Titre (SEO) field in *Catégorie*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Titre affiché dans les moteurs de recherche et les partages
	 * - **API ID Path**: category.meta_title
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Description (SEO) field in *Catégorie*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Résumé de la page en une ou deux phrases
	 * - **API ID Path**: category.meta_description
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
	
	/**
	 * Image de partage field in *Catégorie*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: category.meta_image
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	meta_image: prismic.ImageField<never>;
}

/**
 * Catégorie document from Prismic
 *
 * - **API ID**: `category`
 * - **Repeatable**: `true`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type CategoryDocument<Lang extends string = string> = prismic.PrismicDocumentWithUID<Simplify<CategoryDocumentData>, "category", Lang>;

/**
 * Item in *Accueil → Projets, dans l'ordre d'affichage*
 */
export interface HomeDocumentDataProjectsItem {
	/**
	 * Projet field in *Accueil → Projets, dans l'ordre d'affichage*
	 *
	 * - **Field Type**: Content Relationship
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.projects[].project
	 * - **Documentation**: https://prismic.io/docs/fields/content-relationship
	 */
	project: prismic.ContentRelationshipField<"project">;
}

/**
 * Content for Accueil documents
 */
interface HomeDocumentData {
	/**
	 * Projets, dans l'ordre d'affichage field in *Accueil*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.projects[]
	 * - **Tab**: Accueil
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	projects: prismic.GroupField<Simplify<HomeDocumentDataProjectsItem>>;/**
	 * Titre (SEO) field in *Accueil*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Titre affiché dans les moteurs de recherche et les partages
	 * - **API ID Path**: home.meta_title
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Description (SEO) field in *Accueil*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Résumé de la page en une ou deux phrases
	 * - **API ID Path**: home.meta_description
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
	
	/**
	 * Image de partage field in *Accueil*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.meta_image
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	meta_image: prismic.ImageField<never>;
}

/**
 * Accueil document from Prismic
 *
 * - **API ID**: `home`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type HomeDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<HomeDocumentData>, "home", Lang>;

/**
 * Item in *Projet → Catégories*
 */
export interface ProjectDocumentDataCategoriesItem {
	/**
	 * Catégorie field in *Projet → Catégories*
	 *
	 * - **Field Type**: Content Relationship
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.categories[].category
	 * - **Documentation**: https://prismic.io/docs/fields/content-relationship
	 */
	category: prismic.ContentRelationshipField<"category">;
}

/**
 * Item in *Projet → Visuels du projet*
 */
export interface ProjectDocumentDataGalleryItem {
	/**
	 * Image (ou image d'attente de la vidéo) field in *Projet → Visuels du projet*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.gallery[].image
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	image: prismic.ImageField<never>;
	
	/**
	 * Vidéo (facultatif, MP4) field in *Projet → Visuels du projet*
	 *
	 * - **Field Type**: Link to Media
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.gallery[].video
	 * - **Documentation**: https://prismic.io/docs/fields/link-to-media
	 */
	video: prismic.LinkToMediaField<prismic.FieldState, never>;
	
	/**
	 * Son de la vidéo field in *Projet → Visuels du projet*
	 *
	 * - **Field Type**: Boolean
	 * - **Placeholder**: *None*
	 * - **Default Value**: false
	 * - **API ID Path**: project.gallery[].video_sound
	 * - **Documentation**: https://prismic.io/docs/fields/boolean
	 */
	video_sound: prismic.BooleanField;
}

/**
 * Content for Projet documents
 */
interface ProjectDocumentData {
	/**
	 * Nom field in *Projet*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.name
	 * - **Tab**: Projet
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	name: prismic.KeyTextField;
	
	/**
	 * Catégories field in *Projet*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.categories[]
	 * - **Tab**: Projet
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	categories: prismic.GroupField<Simplify<ProjectDocumentDataCategoriesItem>>;
	
	/**
	 * Texte field in *Projet*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.text
	 * - **Tab**: Projet
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	text: prismic.RichTextField;
	
	/**
	 * Visuels du projet field in *Projet*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.gallery[]
	 * - **Tab**: Projet
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	gallery: prismic.GroupField<Simplify<ProjectDocumentDataGalleryItem>>;/**
	 * Image d'arrière-plan (dans la bande grise) field in *Projet*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.home_background
	 * - **Tab**: Accueil
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	home_background: prismic.ImageField<never>;
	
	/**
	 * Image de premier plan (par-dessus la bande) field in *Projet*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.home_foreground
	 * - **Tab**: Accueil
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	home_foreground: prismic.ImageField<never>;/**
	 * Titre (SEO) field in *Projet*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Titre affiché dans les moteurs de recherche et les partages
	 * - **API ID Path**: project.meta_title
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Description (SEO) field in *Projet*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Résumé de la page en une ou deux phrases
	 * - **API ID Path**: project.meta_description
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
	
	/**
	 * Image de partage field in *Projet*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: project.meta_image
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	meta_image: prismic.ImageField<never>;
}

/**
 * Projet document from Prismic
 *
 * - **API ID**: `project`
 * - **Repeatable**: `true`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type ProjectDocument<Lang extends string = string> = prismic.PrismicDocumentWithUID<Simplify<ProjectDocumentData>, "project", Lang>;

/**
 * Item in *Réglages → Catégories du menu*
 */
export interface SettingsDocumentDataMenuItem {
	/**
	 * Catégorie field in *Réglages → Catégories du menu*
	 *
	 * - **Field Type**: Content Relationship
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.menu[].category
	 * - **Documentation**: https://prismic.io/docs/fields/content-relationship
	 */
	category: prismic.ContentRelationshipField<"category">;
}

/**
 * Content for Réglages documents
 */
interface SettingsDocumentData {
	/**
	 * Nom du site field in *Réglages*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.site_name
	 * - **Tab**: Site
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	site_name: prismic.KeyTextField;
	
	/**
	 * Catégories du menu field in *Réglages*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.menu[]
	 * - **Tab**: Site
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	menu: prismic.GroupField<Simplify<SettingsDocumentDataMenuItem>>;
	
	/**
	 * Image de partage par défaut field in *Réglages*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.default_share_image
	 * - **Tab**: Site
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	default_share_image: prismic.ImageField<never>;
	
	/**
	 * Image révélée sur la page 404 field in *Réglages*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.not_found_image
	 * - **Tab**: Site
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	not_found_image: prismic.ImageField<never>;/**
	 * E-mail field in *Réglages*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.email
	 * - **Tab**: Contact
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	email: prismic.KeyTextField;
	
	/**
	 * Facebook field in *Réglages*
	 *
	 * - **Field Type**: Link
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.facebook
	 * - **Tab**: Contact
	 * - **Documentation**: https://prismic.io/docs/fields/link
	 */
	facebook: prismic.LinkField<string, string, unknown, prismic.FieldState, never>;
	
	/**
	 * Instagram field in *Réglages*
	 *
	 * - **Field Type**: Link
	 * - **Placeholder**: *None*
	 * - **API ID Path**: settings.instagram
	 * - **Tab**: Contact
	 * - **Documentation**: https://prismic.io/docs/fields/link
	 */
	instagram: prismic.LinkField<string, string, unknown, prismic.FieldState, never>;
}

/**
 * Réglages document from Prismic
 *
 * - **API ID**: `settings`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type SettingsDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<SettingsDocumentData>, "settings", Lang>;

export type AllDocumentTypes = AboutDocument | CategoryDocument | HomeDocument | ProjectDocument | SettingsDocument;

declare module "@prismicio/client" {
	interface CreateClient {
		(repositoryNameOrEndpoint: string, options?: prismic.ClientConfig): prismic.Client<AllDocumentTypes>;
	}
	
	interface CreateWriteClient {
		(repositoryNameOrEndpoint: string, options: prismic.WriteClientConfig): prismic.WriteClient<AllDocumentTypes>;
	}
	
	interface CreateMigration {
		(): prismic.Migration<AllDocumentTypes>;
	}
	
	namespace Content {
		export type {
			AboutDocument,
			AboutDocumentData,
			CategoryDocument,
			CategoryDocumentData,
			HomeDocument,
			HomeDocumentData,
			HomeDocumentDataProjectsItem,
			ProjectDocument,
			ProjectDocumentData,
			ProjectDocumentDataCategoriesItem,
			ProjectDocumentDataGalleryItem,
			SettingsDocument,
			SettingsDocumentData,
			SettingsDocumentDataMenuItem,
			AllDocumentTypes
		}
	}
}