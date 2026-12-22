<script setup lang="ts">
import ArticleView from '~/components/ArticleView.vue'
import ImageSlider from '~/components/ImageSlider.vue'

const route = useRoute()
const { projects } = useSiteContent()
const project = projects.find(({ uid }) => uid === route.params.uid)!
if (!project) {
  throw createError({ statusCode: 404, statusMessage: 'Page non trouvée', fatal: true })
}
usePageSeo({ title: project.metaTitle || `${project.name} | Marie Morelle`, description: project.description, image: project.ogImage })

const article = useTemplateRef<InstanceType<typeof ArticleView>>('article')
const slider = useTemplateRef<InstanceType<typeof ImageSlider>>('slider')
</script>

<template>
  <ArticleView
    ref="article"
    variant="project"
    :title="project.name"
    :tags="project.tags"
    :html="project.html"
    @entered="slider?.preload()"
    @leaving="slider?.stop()"
    @browse="slider?.onWheel($event)"
  >
    <ImageSlider ref="slider" :images="project.images" @pressed="article?.pauseDrag()" @released="article?.resumeDrag()" />
  </ArticleView>
</template>
