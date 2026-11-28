// Прогоняет тесты логики времени в нескольких часовых поясах (Спринт 8).
// Запуск: npm run test:tz
import { spawnSync } from 'node:child_process'

const ZONES = ['Europe/Stockholm', 'Asia/Tokyo', 'America/New_York', 'Pacific/Auckland']
const vitest = process.platform === 'win32' ? 'vitest.cmd' : 'vitest'

let failed = false
for (const tz of ZONES) {
  console.log(`\n=== TZ=${tz} ===`)
  const res = spawnSync('npx', [vitest, 'run', 'utils'], {
    stdio: 'inherit',
    env: { ...process.env, MIMI_TEST_TZ: tz },
    shell: process.platform === 'win32',
  })
  if (res.status !== 0) failed = true
}
process.exit(failed ? 1 : 0)
