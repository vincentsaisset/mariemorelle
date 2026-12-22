<script setup lang="ts">
import ArticleView from '~/components/ArticleView.vue'
import PaintingCanvas from '~/components/PaintingCanvas.vue'

const { about } = useSiteContent()
usePageSeo({ title: 'Marie Morelle | À propos', description: 'Marie Morelle, illustratrice parisienne.' })

const article = useTemplateRef<InstanceType<typeof ArticleView>>('article')
const painting = useTemplateRef<InstanceType<typeof PaintingCanvas>>('painting')
</script>

<template>
  <ArticleView ref="article" variant="page" :title="about.title" :tags="[about.subtitle]" :html="about.html" @entered="painting?.start()" @leaving="painting?.stop()">
    <PaintingCanvas
      ref="painting"
      :visible="about.visible"
      :hidden="about.hidden"
      :zoom="1.1"
      alt="Autoportrait dessiné de Marie Morelle"
      @pressed="article?.pauseDrag()"
      @released="article?.resumeDrag()"
    />
  </ArticleView>
</template>
