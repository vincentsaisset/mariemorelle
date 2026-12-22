<script setup lang="ts">
import bubblesMask from '~/assets/images/about-bubbles.png'
import ArticleView from '~/components/ArticleView.vue'
import PaintingCanvas from '~/components/PaintingCanvas.vue'

const about = useSiteContent().about!
if (!about) {
  throw createError({ statusCode: 404, statusMessage: 'Page non trouvée', fatal: true })
}
usePageSeo({ title: about.metaTitle, description: about.metaDescription, image: about.ogImage })

const article = useTemplateRef<InstanceType<typeof ArticleView>>('article')
const painting = useTemplateRef<InstanceType<typeof PaintingCanvas>>('painting')
</script>

<template>
  <ArticleView ref="article" variant="page" :title="about.title" :tags="[about.subtitle]" :html="about.html" @entered="painting?.start()" @leaving="painting?.stop()">
    <PaintingCanvas
      ref="painting"
      :visible="about.visible"
      :hidden="about.hidden"
      effect="watercolor"
      :mask="bubblesMask"
      :zoom="1.1"
      alt="Autoportrait dessiné de Marie Morelle"
      @pressed="article?.pauseDrag()"
      @released="article?.resumeDrag()"
    />
  </ArticleView>
</template>
