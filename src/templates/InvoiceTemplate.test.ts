import { describe, expect, it } from 'vitest';
import type { AggregatedOrder } from '../types';
import { generateInvoiceHTML } from './InvoiceTemplate';

const makeOrder = (): AggregatedOrder => ({
  serialNo: 'X-1001',
  header: {
    serialNo: 'X-1001',
    poNumber: 'PO-123',
    billTo: 'Buyer Inc',
    shipTo: 'Warehouse 1',
    'PI号': 'AG-1794',
    'PO number': 'PO-123',
    'Bill to': 'Buyer Inc',
    'Ship to': 'Warehouse 1',
    'Shipping method': 'UPS Ground',
    'In-hand Date': '2026-12-20',
    Firm: 'Yes',
    'Setup Charge': '$10.00',
    'Setup QTY': '1',
    'AMOUNT 2': '$22.00',
    Subtotal: '$999.00',
    'Shipping Cost': '$999.00',
    Total: '$999.00',
  },
  items: [
    {
      product: 'Widget',
      description: 'Red',
      qty: '2',
      unitPrice: '$10.00',
      amount: '$20.00',
      tag: 'Revised',
    },
  ],
  subtotal: '$20.00',
  shippingCost: '$5.00',
  total: '$25.00',
  sourceRecordIds: ['r1'],
});

describe('generateInvoiceHTML', () => {
  it('prints the display invoice number', () => {
    const html = generateInvoiceHTML(makeOrder(), undefined, 'AG-1794_Revised');

    expect(html).toContain('AG-1794_Revised');
  });

  it('falls back to AG-001 when no display number is supplied', () => {
    const html = generateInvoiceHTML(makeOrder());

    expect(html).toContain('AG-001');
  });

  it('uses edited values for the six editable header fields', () => {
    const html = generateInvoiceHTML(makeOrder(), {
      poNumber: 'PO-EDIT',
      billTo: 'BILL-EDIT',
      shipTo: 'SHIP-TO-EDIT',
      shippingMethod: 'SHIP-METHOD-EDIT',
      firm: 'FIRM-EDIT',
      inHandDate: 'INHAND-EDIT',
    }, 'AG-1794_Revised');

    for (const value of [
      'PO-EDIT',
      'BILL-EDIT',
      'SHIP-TO-EDIT',
      'SHIP-METHOD-EDIT',
      'FIRM-EDIT',
      'INHAND-EDIT',
    ]) {
      expect(html).toContain(value);
    }
  });

  it('uses filtered aggregate amounts instead of stale header or edited values', () => {
    const html = generateInvoiceHTML(makeOrder(), {
      subtotal: '$333.00',
      shippingCost: '$444.00',
      total: '$555.00',
      Subtotal: '$888.00',
      'Shipping Cost': '$777.00',
      Total: '$666.00',
    }, 'AG-1794_Revised');

    expect(html).toContain('$20.00');
    expect(html).toContain('$5.00');
    expect(html).toContain('$25.00');
    expect(html).not.toContain('$333.00');
    expect(html).not.toContain('$444.00');
    expect(html).not.toContain('$555.00');
    expect(html).not.toContain('$888.00');
    expect(html).not.toContain('$777.00');
    expect(html).not.toContain('$666.00');
    expect(html).not.toContain('$999.00');
  });

  it('reads non-editable headers from the order even when editedValues has the same key', () => {
    const html = generateInvoiceHTML(makeOrder(), {
      'Setup Charge': '$99.00',
      'Setup QTY': '99',
      'AMOUNT 2': '$99.00',
    }, 'AG-1794_Revised');

    expect(html).toContain('$10.00');
    expect(html).toContain('$22.00');
    expect(html).not.toContain('$99.00');
  });

  it('does not print the row Tag', () => {
    const html = generateInvoiceHTML(makeOrder(), undefined, 'AG-1794_Revised');

    expect(html).not.toMatch(/>\s*Tag\s*</);
  });
});
