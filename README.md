# Marie Morelle

Site de l'illustratrice Marie Morelle. Recréation à l'identique du site WordPress de 2018.

- **Nuxt 4** : site généré en statique
- **Prismic** : contenus et images, dépôt `marie-morelle`
- **GSAP** : animations, glisser (`Draggable`, `InertiaPlugin`) et découpage des titres (`SplitText`)
- **`clip-path: polygon()`** sur des éléments DOM : bande de l'accueil, carrousel, voiles entre les pages

```bash
npm install
npm run dev        # http://localhost:3000
npm run generate   # site statique dans .output/public
npm run test:e2e   # teste le site généré
```

## Mise en ligne

Cloudflare Pages publie la branche `deploy-production` à chaque mise à jour.

Les push directs y sont interdits : ouvrir une pull request de `main` vers `deploy-production`, puis la fusionner avec « Create a merge commit ». Un squash ou un rebase ferait diverger les deux branches.

| Réglage | Valeur |
|---|---|
| Framework preset | None |
| Build command | `npm run generate` |
| Build output directory | `dist` |
| Version de Node | lue dans `.node-version` |

Cloudflare est détecté pendant le build, qui écrit alors dans `dist` et génère `_redirects` et `_headers` en plus du site.

Une publication dans Prismic relance le build par un webhook vers un deploy hook Cloudflare. L'URL de ce deploy hook est secrète : ne pas la mettre dans le dépôt.

## Où trouver quoi

| Fichier | Rôle |
|---|---|
| `app/composables/useView.ts` | Transitions : la sortie retient la navigation, puis la page suivante joue son entrée |
| `app/components/HomeView.vue` | Accueil et pages `/type/:uid` |
| `app/components/ArticleView.vue` | Mise en page des projets et de la page About |
| `app/components/ImageSlider.vue` | Carrousel d'un projet |
| `app/components/PaintingCanvas.vue` | Image cachée révélée au passage du pointeur : aquarelle (About et 404), ou pinceau sans WebGL 2 |
| `app/utils/painting/` | Aquarelle : `watercolor.ts` en WebGL 2, `brush.ts` en canvas 2D (repli sans WebGL 2). Accueil : `scatter.ts` disperse la couleur du dessin sous la souris, `cut-paper.ts` détoure les arrière-plans |
| `app/utils/band-colors.ts` | Accueil : la bande prend la couleur du projet centré. Les couleurs sont dans `project-colors.ts` |
| `app/assets/images/about-bubbles.png` | Masque des bulles de l'About, utilisé tant que le champ « Masque des bulles » est vide dans Prismic |
| `customtypes/` | Modèles Prismic, envoyés avec `npx prismic@latest push` |
| `app/plugins/site-content.ts` | Chargement des contenus Prismic, à la génération et en prévisualisation |
| `app/utils/prismic-content.ts` | Conversion des documents Prismic en contenus du site |
