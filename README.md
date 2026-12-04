# Мими

Няшное приложение с часами, будильниками, таймером для медитации и напоминанием о сне. Героиня — зайка Мими, которая сонная утром, бодрая днём и зевает вечером.

Живёт на Nuxt 4 и Vue 3 (обычный SPA, `ssr: false`), работает как PWA и как Android-приложение через Capacitor. На Android будильник настоящий: свой нативный слой на Java звонит при закрытом приложении, на заблокированном экране и в режиме «Не беспокоить». В браузере и PWA будильник звонит, только пока открыта вкладка.

Экраны: «Часы», «Будильник» (список, редактор, экран звонка), «Покой» (настройки дыхания и сессия), «Сон» (время отбоя и напоминание). Версии для iPhone пока нет.

## Что нужно

- Node 22 (версия записана в `.nvmrc`, с nvm достаточно `nvm use`)
- Для сквозных тестов: браузеры Playwright (`npx playwright install chromium`, для WebKit ещё `npx playwright install webkit`)
- Для APK: Android Studio с JDK 21 и Android SDK, телефон с включённой отладкой по USB
- Для иконок и мелодии будильника: Python 3 (`pip install cairosvg pillow numpy`)

## Быстрый старт

```bash
npm install
npm run dev        # http://localhost:3000
```

В `npm run dev` в длительности сессии есть «1 мин»: так удобно проверять конец сессии. В сборке для телефона её нет.

## Команды

|Команда|Что делает|
|---|---|
|`npm run dev`|dev-сервер|
|`npm run generate`|собирает статический сайт в `.output/public`|
|`npm test`|все юнит-тесты (проекты `unit` и `nuxt`)|
|`npm run test:watch`|то же в режиме наблюдения|
|`npm run test:coverage`|тесты с отчётом покрытия (`coverage/`) и проверкой порогов|
|`npm run test:tz`|тесты логики времени ещё в Tokyo, New_York и Auckland|
|`npm run typecheck`|проверка типов (`nuxt typecheck`)|
|`npm run lint`|линтер|
|`npm run e2e`|собирает сайт и гоняет сквозные тесты Playwright|
|`npm run e2e:update`|собирает сайт и обновляет эталонные скриншоты (см. ниже, как правильно)|
|`npm run e2e:report`|открывает HTML-отчёт последнего прогона|
|`npm run cap:sync`|собирает сайт и копирует его в `android/`|
|`npm run android`|`cap:sync` и открывает Android Studio|
|`npm run android:push`|`cap:sync` и копирует `android/` в `/mnt/c/dev/mimi/android/` (для WSL, путь поменяй под себя в `package.json`)|

## Структура проекта

```
app/
  components/      переиспользуемые части экранов (Mimi, TimeWheel, ToggleSwitch, …)
  composables/     логика и состояние: useAlarms, useSleep, useSettings, useTimer, useRinger, useAlarmRuntime, …
  pages/           экраны: index (часы), alarm/, calm, session, sleep, ring
  plugins/         запуск рантайма будильников и напоминания о сне
  utils/           чистые функции (расписание, время, сон, настроение) и обёртки над нативным слоем
  assets/css/      цвета и шрифты (tokens.css)
android/           проект Android (Capacitor) и нативная часть будильника
tests/
  unit/            тесты чистых функций без окружения Nuxt
  nuxt/            тесты композаблов, компонентов и страниц в окружении Nuxt
  vectors/         общие векторы расписания для Vitest и JUnit
e2e/               сквозные тесты Playwright и эталонные скриншоты
scripts/           раздача сборки для e2e, прогон по часовым поясам, иконки, мелодия будильника
docs/              чек-лист релиза
public/            иконки и файлы PWA
```

## Нативные части (Android)

Весь код лежит в `android/app/src/main/java/app/mimi/clock/`:

|Файл|Что делает|
|---|---|
|`Schedule.java`|чистая логика расписания (без `android.*`): `nextTrigger`, пересчёт одноразовых будильников при смене пояса|
|`Alarm.java`|модель будильника и разбор из JSON|
|`AlarmStore.java`|хранит копию расписания, ставит следующий звонок через `setAlarmClock`|
|`AlarmReceiver.java`|срабатывание, перезагрузка телефона, смена часового пояса|
|`AlarmService.java`|звук на канале будильника, вибрация, уведомление с полноэкранным экраном и кнопками|
|`MimiAlarmPlugin.java`|мост между Capacitor и нативным слоем|
|`MainActivity.java`|показ поверх блокировки, пока звонит будильник|

Со стороны сайта мост описан в `app/utils/mimiAlarm.ts`, `alarmNative.ts` и `sleepNative.ts`. Расписание живёт в приложении (`useAlarms`), после каждого изменения весь список уходит в Android.

Алгоритм расписания написан дважды: `nextOccurrence` в `app/utils/alarms.ts` и `Schedule.nextTrigger` в Java. Синхронность держат общие векторы `tests/vectors/next-occurrence.json`: их читают и Vitest, и JUnit. Меняешь алгоритм: правь обе реализации и векторы, тесты обеих сторон должны остаться зелёными.

Ноты мелодии тоже записаны в двух местах: `app/composables/useAlarmMelody.ts` и `scripts/make-alarm-sound.py` (он рисует `res/raw/morning_bell.wav`). Меняешь одно, меняй и другое.

## Тесты

|Слой|Где|Что проверяет|
|---|---|---|
|Юнит, чистая логика|`tests/unit/`|функции `app/utils/` без окружения Nuxt|
|Юнит, Nuxt|`tests/nuxt/`|композаблы, компоненты, страницы; `localStorage`, таймеры и звук подменены|
|Часовые пояса|`npm run test:tz`|тесты с `utils` в пути в четырёх поясах|
|Android, JUnit|`android/app/src/test/`|нативное расписание на тех же векторах|
|Сквозные|`e2e/`|настоящие сценарии в собранном приложении, адаптивность, доступность, офлайн, скриншоты|

Что не автоматизировано: как звучит мелодия и как выглядят реакции Мими (на слух и глазами), настоящий звонок Android в Doze, после перезагрузки и поверх блокировки (по `docs/RELEASE-CHECKLIST.md`), отступы под вырез экрана на реальных устройствах.

### Часовой пояс и покрытие

- Пояс тестов задаётся в `vitest.config.ts`: по умолчанию `Europe/Stockholm` (там есть переход на летнее время), переопределяется переменной `MIMI_TEST_TZ`. На приложение, сборку и APK это не влияет.
- Пороги покрытия: `app/utils/` не ниже 95%, `app/composables/` не ниже 85% (строки, операторы, ветки, функции). Страницы и компоненты не меряем. Сейчас реальные значения выше (`utils` 99-100%, композаблы 91-98%). Пороги стоят в `vitest.config.ts`, поднимай их по мере роста покрытия.

### Как запускать сквозные тесты

```bash
npx playwright install chromium     # один раз
npm run e2e                         # собрать сайт и прогнать всё
npx playwright test e2e/alarms.spec.ts --project=pixel-7   # один файл и проект
npx playwright test --ui            # окно с отладкой
npm run e2e:report                  # HTML-отчёт: картинки, trace по шагам, вложения axe
```

Сквозные тесты идут на собранном сайте (`.output/public`), а не на `nuxt dev`: service worker и PWA в dev ведут себя иначе. Проекты: `pixel-7`, `iphone-14`, `ipad-pro-11`, `desktop-chrome`, `narrow-320`. Переменные окружения:

|Переменная|Что делает|
|---|---|
|`MIMI_WEBKIT=1`|iPhone и iPad идут в настоящем WebKit (нужен `npx playwright install webkit`). Проекты называются `iphone-14-webkit` и `ipad-pro-11-webkit`|
|`MIMI_E2E_SCOPE`|`functional` (всё, кроме скриншотов) или `visual` (только скриншоты)|
|`MIMI_CHROMIUM`|путь к своему Chromium, если скачать браузеры Playwright нельзя|
|`MIMI_E2E_PORT`|порт раздачи сборки (по умолчанию 4173)|
|`MIMI_STRICT_A11Y=1`, `MIMI_STRICT_FONT=1`, `MIMI_STRICT_TAP=1`|превращают известные находки доступности, шрифта и области нажатия в ошибки (см. бэклог ROADMAP-01)|

### Как добавить новый тест

- **Чистая функция из `app/utils/`**: файл `tests/unit/utils/<имя>.test.ts`. Функция импортирует всё нужное сама, окружение Nuxt не нужно, алиас `~` работает. Раз в пути есть `utils`, тест подхватит и `test:tz`. Если логика зависит от пояса, привязывай случай к поясу и в чужих поясах помечай пропущенным (примеры в `nextOccurrence.vectors.test.ts`).
- **Композабл, компонент или страница**: файл в `tests/nuxt/composables|components|pages/`. Полезные приёмы:
  - модульное состояние сбрасывай через `vi.resetModules()` и динамический `import('~/composables/...')`; моки `@capacitor/core` создавай в `vi.hoisted`;
  - `localStorage` подменяй своим из `tests/nuxt/helpers/fakeStorage.ts` (спаи на настоящий `localStorage` в happy-dom протекают между тестами);
  - время «перематывай» через `vi.useFakeTimers()`, звук подменяй через `helpers/fakeAudio.ts` и `helpers/fakeSounds.ts`;
  - компоненты со ссылками монтируй через `helpers/mountWithRouter.ts` (в `mountSuspended` `RouterLink` заглушка);
  - страницы: `mountSuspended(Page, { route })`, фейковые таймеры включай после монтирования.
- **Нативное расписание**: JUnit в `android/app/src/test/java/app/mimi/clock/`, запуск `cd android && ./gradlew testDebugUnitTest`. На свежем клоне сначала выполни `npm run cap:sync`: часть файлов Android-проекта (`android/capacitor-cordova-android-plugins`, `app/src/main/assets`) в git не лежит, их создаёт Capacitor, и без них Gradle падает. Одного `cap update` недостаточно, ему нужен собранный сайт. Новый случай расписания проще всего добавить вектором в `tests/vectors/next-occurrence.json`: он попадёт в оба набора.
- **Сквозной сценарий**: `e2e/<имя>.spec.ts`. Приложение открывай через `openApp(page, path, { at, storage })` из `e2e/helpers/fixtures.ts`: он подменяет звук и `wakeLock`, задаёт время через `page.clock` и может заранее положить данные в `localStorage`. В `getByRole('button', { name: '5 мин' })` добавляй `exact: true`, иначе совпадёт и «15 мин».
- Нашёл баг по пути: сначала напиши тест, который на нём падает (`it.fails` или `test.fail`), потом чини отдельным коммитом и снимай пометку.

### Эталонные скриншоты

Скриншоты экранов лежат в `e2e/__screenshots__/<проект>/visual.spec.ts/<экран>.png` и коммитятся. При поломке вёрстки в отчёт попадают три картинки: «было» (эталон), «стало» и разница.

Картинки зависят от ОС и шрифтов, поэтому **источником истины служит окружение CI** (Ubuntu 24.04). Чтобы обновить эталоны после намеренной смены дизайна:

1. Запушь свою ветку.
2. На GitHub: Actions → «Обновить эталонные скриншоты» → Run workflow, выбери свою ветку (не `dev`).
3. Workflow сам закоммитит изменившиеся картинки в эту ветку. Коммит от имени бота CI не запускает, поэтому перезапусти проверки пулреквеста (Re-run all jobs).
4. Просмотри картинки в коммите: меняться должно только то, что ты менял.

`npm run e2e:update` снимает эталоны на твоей машине. Годится, чтобы быстро посмотреть результат, но в CI такие картинки могут не совпасть. Если проверка скриншотов в CI красная, а локально зелёная (или наоборот), скачай артефакт `playwright-report-chromium-visual` и посмотри разницу. Для WebKit эталонов пока нет, скриншоты в CI идут только в Chromium.

## Сборка APK

```bash
npm install
npm run android          # соберёт сайт, синхронизирует android/ и откроет Android Studio
```

В Android Studio выбери телефон и нажми Run. После правок кода достаточно `npm run cap:sync` и снова Run.

Отладочный APK без Android Studio: `cd android && ./gradlew assembleDebug`, файл появится в `android/app/build/outputs/apk/debug/`. Он ставится поверх сборки из Android Studio и сохраняет будильники и настройки. Релизный APK подписан другим ключом и поверх отладочного не встанет. Файл ключа и пароли храни: без них релиз не обновить. `applicationId` (`app.mimi.clock`) менять только до первой раздачи APK кому-то ещё.

Иконки, заставка и PWA-иконки рисуются скриптом: `python3 scripts/make-icons.py` (он перепишет все файлы). Перед каждым релизом пройди `docs/RELEASE-CHECKLIST.md`.

## Ветки и пулреквесты

Разработка идёт в отдельной ветке (например `sprint-17` или `fix/<что>`), а `dev` защищена: в неё попадает только то, что прошло проверки в пулреквесте.

CI (`.github/workflows/ci.yml`) запускается на каждый пулреквест и на каждый пуш в `dev` и `main`:

|Проверка|Что делает|
|---|---|
|Линтер, типы, тесты|`lint` (без предупреждений), `typecheck`, `test:coverage` с порогами, `test:tz`|
|Сборка|`npm run generate`, результат передаётся сквозным тестам|
|Сквозные, Chromium|пять проектов Playwright, отдельно функциональные тесты и скриншоты|
|Сквозные, WebKit|iPhone 14 и iPad Pro 11 в настоящем WebKit|
|Android, JUnit|`gradlew testDebugUnitTest` на общих векторах|
|**CI ok**|итог всех проверок: именно его делаем обязательным|

Отчёт Playwright (картинки «было / стало», trace) сохраняется артефактом каждого прогона, покрытие тоже.

Как включить защиту `dev` (один раз, нужны права администратора репозитория):

1. Settings → Rules → Rulesets → New ruleset → Import a ruleset, выбрать `.github/rulesets/protect-dev.json`.
2. Проверь, что ruleset включён (Enforcement: Active).

Он требует пулреквест и зелёную проверку `CI ok`, запрещает force-push и удаление `dev`. Если `CI ok` не находится в списке обязательных проверок, запусти CI один раз: GitHub предлагает только те проверки, что уже запускались. То же можно настроить руками: Settings → Rules → Rulesets (или Branches → Branch protection rule) для `dev`.

Принятый в проекте стиль коммитов: `feat|fix|refactor|test|docs|chore(область): что сделано`. Правка, меняющая поведение, идёт отдельным коммитом от рефакторинга.

## Документы проекта

- `ROADMAP-01.md`: спринты 8-16 (тесты, рефакторинг, автоматизация), находки и решения, бэклог.
- `changelog/ROADMAP-01.md`: история спринтов 0-7 (часы, будильники, покой, сон, установка на телефон). По смыслу это ROADMAP-00, по имени файла нет.
- `CHANGELOG.md`: что менялось в проекте по спринтам.
- `docs/RELEASE-CHECKLIST.md`: ручной чек-лист звонка и шаги перед релизом APK.
