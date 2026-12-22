import withNuxt from './.nuxt/eslint.config.mjs'

// Fichiers générés par la CLI Prismic
export default withNuxt({ ignores: ['app/slices/index.ts', 'app/pages/slice-simulator.vue', 'prismicio-types.d.ts'] }, {
  rules: {
    'vue/no-v-html': 'off',
    'vue/multi-word-component-names': 'off',
  },
})
