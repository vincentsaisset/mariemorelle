<script setup lang="ts">
const { projects, home } = useSiteContent()
usePageSeo({ title: home.metaTitle, description: home.metaDescription, ogTitle: 'Marie Morelle - Illustratrice', ogDescription: home.ogDescription })
</script>

<template>
  <HomeView :projects="projects" heading="Marie Morelle, illustratrice" />
</template>
