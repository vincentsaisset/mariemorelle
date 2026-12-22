<script setup lang="ts">
const { projects, home } = useSiteContent()
usePageSeo({ title: home.metaTitle, description: home.metaDescription, image: home.ogImage })
</script>

<template>
  <HomeView :projects="projects" heading="Marie Morelle, illustratrice" />
</template>
