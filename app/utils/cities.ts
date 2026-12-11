import type { City } from './appSettings'

/** Города, из которых можно собрать свой список */
export const CITY_CATALOG: City[] = (
  [
    ['Амстердам', 'Europe/Amsterdam'], ['Алматы', 'Asia/Almaty'], ['Афины', 'Europe/Athens'],
    ['Бангкок', 'Asia/Bangkok'], ['Берлин', 'Europe/Berlin'], ['Буэнос-Айрес', 'America/Argentina/Buenos_Aires'],
    ['Варшава', 'Europe/Warsaw'], ['Владивосток', 'Asia/Vladivostok'], ['Гонконг', 'Asia/Hong_Kong'],
    ['Дели', 'Asia/Kolkata'], ['Дубай', 'Asia/Dubai'], ['Екатеринбург', 'Asia/Yekaterinburg'],
    ['Ереван', 'Asia/Yerevan'], ['Каир', 'Africa/Cairo'], ['Киев', 'Europe/Kyiv'],
    ['Лиссабон', 'Europe/Lisbon'], ['Лондон', 'Europe/London'], ['Лос-Анджелес', 'America/Los_Angeles'],
    ['Мадрид', 'Europe/Madrid'], ['Мехико', 'America/Mexico_City'], ['Москва', 'Europe/Moscow'],
    ['Новосибирск', 'Asia/Novosibirsk'], ['Нью-Йорк', 'America/New_York'], ['Париж', 'Europe/Paris'],
    ['Пекин', 'Asia/Shanghai'], ['Прага', 'Europe/Prague'], ['Рим', 'Europe/Rome'],
    ['Сан-Паулу', 'America/Sao_Paulo'], ['Сеул', 'Asia/Seoul'], ['Сидней', 'Australia/Sydney'],
    ['Сингапур', 'Asia/Singapore'], ['Стамбул', 'Europe/Istanbul'], ['Тбилиси', 'Asia/Tbilisi'],
    ['Токио', 'Asia/Tokyo'], ['Торонто', 'America/Toronto'], ['Чикаго', 'America/Chicago'],
  ] as const
).map(([name, tz]) => ({ name, tz }))
