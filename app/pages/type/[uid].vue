<script setup lang="ts">
const route = useRoute()
const { projects, types } = useSiteContent()
const type = types.find(({ uid }) => uid === route.params.uid)
if (!type) {
  throw createError({ statusCode: 404, statusMessage: 'Page non trouvée', fatal: true })
}
const typeProjects = projects.filter(project => project.types.includes(type.uid))
usePageSeo({ title: type.metaTitle || `Projets ${type.name} | Marie Morelle`, description: type.metaDescription, image: type.ogImage })
</script>

<template>
  <HomeView :projects="typeProjects" :heading="`Projets ${type!.name}`" />
</template>
