import { describe, expect, it } from 'vitest';
import { matchesTagFieldName, parseInvoiceTag, TAG_VALUES } from './tagMatcher';

describe('matchesTagFieldName', () => {
  it('matches the Tag column ignoring case and surrounding whitespace', () => {
    expect(matchesTagFieldName('Tag')).toBe(true);
    expect(matchesTagFieldName('tag')).toBe(true);
    expect(matchesTagFieldName('  TAG  ')).toBe(true);
  });

  it('does not match similar column names', () => {
    expect(matchesTagFieldName('Tags')).toBe(false);
    expect(matchesTagFieldName('Tag Name')).toBe(false);
    expect(matchesTagFieldName('')).toBe(false);
  });
});

describe('parseInvoiceTag', () => {
  it('accepts Revised, Refund and Void ignoring case and whitespace', () => {
    expect(parseInvoiceTag('Revised')).toBe('Revised');
    expect(parseInvoiceTag(' refund ')).toBe('Refund');
    expect(parseInvoiceTag('VOID')).toBe('Void');
  });

  it('returns null for empty and unknown values', () => {
    expect(parseInvoiceTag('')).toBeNull();
    expect(parseInvoiceTag(null)).toBeNull();
    expect(parseInvoiceTag(undefined)).toBeNull();
    expect(parseInvoiceTag('Cancelled')).toBeNull();
    expect(parseInvoiceTag('Revised, Refund')).toBeNull();
  });

  it('exports the canonical tag list', () => {
    expect(TAG_VALUES).toEqual(['Revised', 'Refund', 'Void']);
  });
});
