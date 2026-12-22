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

## Où trouver quoi

| Fichier | Rôle |
|---|---|
| `app/composables/useView.ts` | Transitions : la sortie retient la navigation, puis la page suivante joue son entrée |
| `app/components/HomeView.vue` | Accueil et pages `/type/:uid` |
| `app/components/ArticleView.vue` | Mise en page des projets et de la page About |
| `app/components/ImageSlider.vue` | Carrousel d'un projet |
| `app/components/PaintingCanvas.vue` | Image cachée révélée au pinceau (About et 404) |
| `customtypes/` | Modèles Prismic, envoyés avec `npx prismic@latest push` |
| `app/plugins/site-content.ts` | Chargement des contenus Prismic, à la génération et en prévisualisation |
| `app/utils/prismic-content.ts` | Conversion des documents Prismic en contenus du site |
