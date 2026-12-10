export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  nuxtApp.hook('app:mounted', () => startHardwareBack(router))
})
