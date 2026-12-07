import { describe, expect, it } from 'vitest';
import {
  appendInvoiceSuffix,
  buildInvoiceFileName,
  normalizeInvoiceNumberForKey,
  stripInvoiceSuffix,
} from './invoiceNumber';

describe('stripInvoiceSuffix', () => {
  it('strips known suffixes ignoring case', () => {
    expect(stripInvoiceSuffix('AG-1794_Revised')).toBe('AG-1794');
    expect(stripInvoiceSuffix('AG-1794_refund')).toBe('AG-1794');
    expect(stripInvoiceSuffix('AG-1794_Void')).toBe('AG-1794');
  });

  it('trims whitespace and leaves plain numbers alone', () => {
    expect(stripInvoiceSuffix('  AG-1794  ')).toBe('AG-1794');
    expect(stripInvoiceSuffix('AG-1794')).toBe('AG-1794');
  });

  it('returns an empty string for nullish or empty input', () => {
    expect(stripInvoiceSuffix(null)).toBe('');
    expect(stripInvoiceSuffix(undefined)).toBe('');
    expect(stripInvoiceSuffix('')).toBe('');
  });
});

describe('normalizeInvoiceNumberForKey', () => {
  it('strips suffixes and uppercases for comparison', () => {
    expect(normalizeInvoiceNumberForKey('ag-1794_Revised')).toBe('AG-1794');
    expect(normalizeInvoiceNumberForKey('AG-1794_refund')).toBe('AG-1794');
    expect(normalizeInvoiceNumberForKey('AG-1794')).toBe('AG-1794');
  });
});

describe('appendInvoiceSuffix', () => {
  it('appends the suffix only when there is a base number', () => {
    expect(appendInvoiceSuffix('AG-1794', '_Revised')).toBe('AG-1794_Revised');
    expect(appendInvoiceSuffix('AG-1794', '_Refund')).toBe('AG-1794_Refund');
    expect(appendInvoiceSuffix('AG-1794', '')).toBe('AG-1794');
    expect(appendInvoiceSuffix('', '_Revised')).toBe('');
  });
});

describe('buildInvoiceFileName', () => {
  it('uses the display number in the Invoice filename', () => {
    expect(buildInvoiceFileName('AG-1794_Revised')).toBe('Invoice_AG-1794_Revised.pdf');
    expect(buildInvoiceFileName('AG-1794_Refund')).toBe('Invoice_AG-1794_Refund.pdf');
    expect(buildInvoiceFileName('AG-1794')).toBe('Invoice_AG-1794.pdf');
  });

  it('returns an empty string when there is no display number', () => {
    expect(buildInvoiceFileName('')).toBe('');
  });
});
