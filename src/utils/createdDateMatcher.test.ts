import { describe, expect, it } from 'vitest';
import { matchesCreatedDateFieldName, parseCreatedDateTimestamp } from './createdDateMatcher';

describe('matchesCreatedDateFieldName', () => {
  it('matches only the exact 创建日期 column, ignoring surrounding whitespace', () => {
    expect(matchesCreatedDateFieldName('创建日期')).toBe(true);
    expect(matchesCreatedDateFieldName('  创建日期  ')).toBe(true);
    expect(matchesCreatedDateFieldName('创建时间')).toBe(false);
    expect(matchesCreatedDateFieldName('创建日期备注')).toBe(false);
    expect(matchesCreatedDateFieldName('')).toBe(false);
  });
});

describe('parseCreatedDateTimestamp', () => {
  it('parses second-precision date strings in local time', () => {
    const expected = new Date(2026, 11, 7, 17, 2, 30).getTime();

    expect(parseCreatedDateTimestamp('2026-12-07 17:02:30')).toBe(expected);
    expect(parseCreatedDateTimestamp('2026/12/7 17:02:30')).toBe(expected);
    expect(parseCreatedDateTimestamp('2026年12月7日 17:02:30')).toBe(expected);
  });

  it('parses date-only values', () => {
    expect(parseCreatedDateTimestamp('2026-12-07')).toBe(
      new Date(2026, 11, 7).getTime(),
    );
  });

  it('parses ISO values with an explicit timezone', () => {
    expect(parseCreatedDateTimestamp('2026-12-07T17:02:30+08:00')).toBe(
      Date.parse('2026-12-07T17:02:30+08:00'),
    );
    expect(parseCreatedDateTimestamp('2026-12-07T09:02:30Z')).toBe(
      Date.parse('2026-12-07T09:02:30Z'),
    );
  });

  it('parses Unix timestamps in seconds or milliseconds', () => {
    expect(parseCreatedDateTimestamp('1765095750')).toBe(1765095750000);
    expect(parseCreatedDateTimestamp('1765095750000')).toBe(1765095750000);
  });

  it('rejects empty, malformed and impossible dates', () => {
    expect(parseCreatedDateTimestamp('')).toBeNull();
    expect(parseCreatedDateTimestamp('not-a-date')).toBeNull();
    expect(parseCreatedDateTimestamp('2026-02-30 10:00:00')).toBeNull();
    expect(parseCreatedDateTimestamp('2026-12-07 25:00:00')).toBeNull();
    expect(parseCreatedDateTimestamp('123')).toBeNull();
  });
});
