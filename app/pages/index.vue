<script setup lang="ts">
const { projects: published, home } = useSiteContent()
// En développement, `?projets=30` répète les projets pour essayer une longue liste
const count = import.meta.dev ? Number(useRoute().query.projets) || 0 : 0
const projects = Array.from({ length: Math.max(count, published.length) }, (_, i) => {
  const project = published[i % published.length]!
  return i < published.length ? project : { ...project, uid: `${project.uid}~${i}` }
})
usePageSeo({ title: home.metaTitle, description: home.metaDescription, image: home.ogImage })
</script>

<template>
  <HomeView :projects="projects" heading="Marie Morelle, illustratrice" />
</template>
