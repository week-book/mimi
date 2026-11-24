// Лоу-фай и сигналы дыхания нужны сразу на двух экранах: на «Покое» (послушать)
// и в сессии. Сами useLofi и useBreathCue не закрывают свой AudioContext, поэтому
// если создавать их заново при каждом заходе на экран, контексты копились бы
// (в Safari и старых браузерах это приводит к тому, что звук пропадает вовсе).
// Решение: один экземпляр на всё приложение. Логика самих композаблов не тронута.
let lofi: ReturnType<typeof useLofi> | null = null
let cue: ReturnType<typeof useBreathCue> | null = null

export function useMeditationAudio() {
  lofi ??= useLofi()
  cue ??= useBreathCue()
  return { lofi, cue }
}
