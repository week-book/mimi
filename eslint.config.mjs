// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    ignores: ['android/**', 'dist/**', '.output/**', 'coverage/**', 'e2e/.report/**', 'e2e/.results/**'],
  },
  {
    // Мими — имя персонажа и приложения, а не «общее» слово. Переименование ради правила
    // задело бы импорты, тесты и снимки, поэтому исключение сделано для одного файла.
    files: ['app/components/Mimi.vue'],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
)
