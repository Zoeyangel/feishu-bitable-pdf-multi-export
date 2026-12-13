/**
 * 创建日期列名精确匹配（忽略首尾空格）。
 */
export const matchesCreatedDateFieldName = (fieldName: string): boolean =>
  fieldName.trim() === '创建日期';

const DATE_TIME_PATTERN = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:\s*(Z|[+-]\d{2}:?\d{2}))?)?$/;

const pad = (value: number, length = 2): string =>
  String(value).padStart(length, '0');

/**
 * 将底表创建日期的字符串形式解析为时间戳。
 * 支持常见日期/日期时间格式、ISO 时区格式，以及秒/毫秒 Unix 时间戳。
 * 无法解析或日历日期无效时返回 null。
 */
export const parseCreatedDateTimestamp = (value: string | null | undefined): number | null => {
  const normalized = value?.trim() ?? '';
  if (!normalized) return null;

  if (/^\d{10}$/.test(normalized)) return Number(normalized) * 1000;
  if (/^\d{13}$/.test(normalized)) return Number(normalized);

  const match = normalized
    .replace(/年/g, '-')
    .replace(/月/g, '-')
    .replace(/日/g, '')
    .match(DATE_TIME_PATTERN);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4] ?? 0);
  const minute = Number(match[5] ?? 0);
  const second = Number(match[6] ?? 0);
  const millisecond = Number((match[7] ?? '0').padEnd(3, '0'));
  const timezone = match[8];

  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null;

  if (timezone) {
    const normalizedTimezone = timezone === 'Z'
      ? 'Z'
      : timezone.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
    const timestamp = Date.parse(
      `${pad(year, 4)}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}.${pad(millisecond, 3)}${normalizedTimezone}`,
    );
    return Number.isNaN(timestamp) ? null : timestamp;
  }

  const date = new Date(year, month - 1, day, hour, minute, second, millisecond);
  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
    || date.getHours() !== hour
    || date.getMinutes() !== minute
    || date.getSeconds() !== second
  ) {
    return null;
  }

  return date.getTime();
};
