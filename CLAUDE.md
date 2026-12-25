# Site de Marie Morelle

Portfolio de l'illustratrice Marie Morelle, https://www.marie-morelle.com. Recréation à l'identique du site WordPress de 2018 : en cas de doute sur un rendu ou une animation, la référence est le site d'origine, sauf évolution demandée depuis.

Nuxt 4 généré en statique, contenus dans Prismic, animations GSAP. Le [README](README.md) détaille les réglages de mise en ligne et le rôle des fichiers principaux.

## Commandes

```bash
npm run dev        # serveur de développement
npm run lint
npm run typecheck
npm run generate   # site statique dans .output/public
npm run test:e2e   # Playwright sur le site généré : lancer `generate` avant
```

Les tests e2e s'appuient sur les contenus réels de Prismic (nombre de projets, titres) : un échec peut venir d'un changement de contenu.

## Contenus

- Dépôt Prismic `marie-morelle`, sans slices : des champs fixes par type de document (`home`, `about`, `category`, `project`, `settings`). Les modèles sont dans `customtypes/`.
- `app/plugins/site-content.ts` charge tous les documents en une seule requête à la génération. Dans le navigateur, les contenus viennent de la page générée, sans appel à Prismic, sauf en prévisualisation.
- `app/utils/prismic-content.ts` les convertit en `SiteContent` (`app/types/content.ts`). Les composants lisent `useSiteContent()` et ne connaissent pas Prismic.
- Un document `category` donne une page `/type/:uid`. Les projets affichés et leur ordre viennent du document `home`.
- Générés par Prismic, à ne pas modifier à la main : `prismicio-types.d.ts`, `app/slices/index.ts`.

## Animations

- **Transitions** : chaque vue passe `enter` et `leave` (des timelines GSAP) à `useView`. La sortie retient la navigation, puis la page suivante se monte et joue son entrée : jamais deux pages à la fois. Ne pas ajouter de `<Transition>` Vue. Les interactions s'arrêtent tant que `isTransitioning()` est vrai.
- **Découpes** : `clip-path: polygon()` sur des éléments DOM, pas de SVG. Les formes sont des `Quad` (`app/utils/geometry.ts`) dont on anime les points.
- **GSAP** s'importe depuis `~/utils/gsap`, qui enregistre les plugins. Les boucles de rendu passent par `gsap.ticker` et se retirent dans `onBeforeUnmount`.
- **Défilement** : la page ne défile pas (`html` fixe, `overflow: hidden`). Listes et textes bougent par `Draggable`, à la molette ou selon la souris.
- **Liste de l'accueil** (`HomeView.vue`) : à la souris et au trackpad, la molette déplace une cible que la liste rejoint, et `app/utils/snap-scroll.ts` la cale toujours sur un projet centré dans la bande, qui devient le projet actif. Un clic sur un autre projet l'amène au centre, un clic sur l'actif l'ouvre. Au doigt et sous 690 px, `Draggable`. En développement, `/?projets=30` répète les projets pour essayer une longue liste.
- **Couleur de la bande** (`band-colors.ts`, accueil et types) : chaque projet a la sienne, dans `project-colors.ts`. La nouvelle recouvre l'ancienne avec le mouvement d'ouverture de la bande, vers la droite en descendant la liste, vers la gauche en remontant. Les autres pages restent grises : la bande y retourne en s'agrandissant. Les arrière-plans des dessins, aplatis sur du gris, sont détourés dans un worker (`cut-paper.ts`), à partir d'images sans perte ; sans lui, ils sont fondus dans la couleur (`.back:not(.cut)`).
- **Carrousel** (`ImageSlider.vue`) : glisser depuis les flèches à la souris ou au doigt, clavier, et molette au-dessus de 690 px. Au-dessus du texte d'un projet, la molette verticale fait défiler ce texte s'il dépasse l'écran ; sinon, et pour tout geste horizontal, elle change de visuel. `app/utils/wheel-steps.ts` limite un geste à une image, inertie du trackpad comprise.
- **Aquarelle** (`PaintingCanvas.vue`, About et 404) : WebGL 2, avec repli sur un pinceau en canvas 2D. Sur About, un masque fourni par Prismic la limite aux bulles.
- **Dispersion** (`scatter.ts`, accueil) : la souris chasse la couleur du dessin affiché, qui revient ensuite ; le trait ne bouge pas. Trait et couleur sont séparés au chargement de l'image, selon la noirceur de l'encre (`INK_DARK`, `INK_LIGHT`) ; les gris comptent comme de la couleur, sauf une trame régulière de points noirs, comme sur 28 Minutes, qui reste en place avec le trait. Le plan de devant cache celui du fond même sans sa couleur, pour que leurs traits ne se mêlent pas. WebGL 2 ; sans lui, sans carte graphique (cas des tests e2e), au doigt ou en animations réduites, le dessin reste intact. Des canvas remplacent les images le temps de l'effet (classe `scattered`) ; leur marge `--spill` doit suivre `SPILL`.
- Points de rupture : 400, 690, 1024 et 1200 px, dans `app/utils/breakpoints.ts` et repris en dur dans les media queries CSS. Modifier les deux ensemble.

## Hébergement et mise en ligne

- **Site** : Cloudflare Pages, qui publie la branche `deploy-production`.
- **Nom de domaine** : enregistré chez OVH. Le DNS passe d'OVH à Cloudflare fin décembre 2026 ; `dig NS marie-morelle.com` indique qui le gère actuellement.
- **Contenus** : une publication dans Prismic relance le build par un webhook, sans toucher au code.
- **Code** : `main` est la branche de travail. Pour mettre en ligne, ouvrir une pull request de `main` vers `deploy-production` et la fusionner avec « Create a merge commit », jamais en squash ni en rebase. Les push directs sur `deploy-production` sont interdits.

Le dépôt est public : n'y mettre ni secret, ni identifiant de compte, ni l'URL du deploy hook Cloudflare.

## Conventions

- Commentaires, textes et messages de commit en français. Commits préfixés par un [gitmoji](https://gitmoji.dev).
- TypeScript strict, sans point-virgule, guillemets simples.
