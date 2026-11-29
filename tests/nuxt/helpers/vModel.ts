/**
 * Подставка для `v-model` в тестах компонентов: ведёт себя как родитель.
 * Компонент шлёт `update:modelValue`, «родитель» запоминает значение и отдаёт его обратно через `setProps`.
 *
 * Использование:
 *   const m = vModel(false)
 *   const wrapper = await mountSuspended(ToggleSwitch, { props: { ...m.props, label: 'Эмбиент' } })
 *   m.attach(wrapper)
 *   await wrapper.trigger('click')
 *   m.log // [true]
 */
export function vModel<T>(initial: T) {
  const log: T[] = []
  let target: { setProps: (props: Record<string, unknown>) => Promise<void> } | undefined
  return {
    /** Все значения, которые компонент отправил наверх, по порядку */
    log,
    props: {
      modelValue: initial,
      'onUpdate:modelValue': (value: T) => {
        log.push(value)
        void target?.setProps({ modelValue: value })
      },
    },
    attach(wrapper: { setProps: (props: Record<string, unknown>) => Promise<void> }) {
      target = wrapper
    },
  }
}
