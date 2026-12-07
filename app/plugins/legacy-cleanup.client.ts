export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:mounted', () => void cleanUpRemovedSleep())
})
