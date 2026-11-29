import { mount } from '@vue/test-utils'
import type { Component } from 'vue'

/**
 * Монтирует компонент с настоящим роутером Nuxt.
 *
 * Зачем: `mountSuspended` по умолчанию подменяет RouterLink заглушкой. Она рисует `<a href>`, но не ставит
 * `router-link-exact-active` и не переходит по клику, так что активную вкладку и навигацию через неё не проверить.
 * Здесь провайдеры и глобальные компоненты берутся у приложения Nuxt, поэтому NuxtLink работает как в браузере.
 * Компонент без асинхронного setup: для него `mountSuspended` не нужен.
 */
export function mountWithRouter(component: Component, props: Record<string, unknown> = {}) {
  const app = useNuxtApp().vueApp
  return mount(component, {
    props,
    global: {
      provide: app._context.provides,
      components: app._context.components as Record<string, Component>,
      config: { globalProperties: app.config.globalProperties },
    },
  })
}
