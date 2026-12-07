import { describe, expect, it } from 'vitest';
import type { AggregatedOrder } from '../types';
import { DefaultTemplate } from './DefaultTemplate';

const makeOrder = (): AggregatedOrder => ({
  serialNo: 'X-1001',
  header: {
    serialNo: 'X-1001',
    poNumber: 'PO-123',
    billTo: 'Buyer',
    shipTo: 'Warehouse',
    'PI号': 'AG-1794',
    'PO number': 'PO-123',
  },
  items: [
    { product: 'Old Product', qty: '1', unitPrice: '$1.00', amount: '$1.00', tag: 'Void' },
    { product: 'New Product', qty: '2', unitPrice: '$2.00', amount: '$4.00', tag: 'Revised' },
  ],
  subtotal: '$5.00',
  shippingCost: '',
  total: '$5.00',
  sourceRecordIds: ['r1', 'r2'],
});

describe('DefaultTemplate', () => {
  it('shows the suffixed display number on the PI row', () => {
    const html = DefaultTemplate.generate(makeOrder(), undefined, 'AG-1794_Revised');

    expect(html).toContain('AG-1794_Revised');
    expect(html).not.toContain('>AG-1794</td>');
  });

  it('lists all rows, including Void rows', () => {
    const html = DefaultTemplate.generate(makeOrder(), undefined, 'AG-1794_Revised');

    expect(html).toContain('Old Product');
    expect(html).toContain('New Product');
  });

  it('does not print a Tag header', () => {
    const html = DefaultTemplate.generate(makeOrder(), undefined, 'AG-1794_Revised');

    expect(html).not.toMatch(/>\s*Tag\s*</);
  });

  it('uses edited values for non-PI header rows', () => {
    const html = DefaultTemplate.generate(
      makeOrder(),
      { 'PO number': 'PO-EDIT' },
      'AG-1794_Revised',
    );

    expect(html).toContain('PO-EDIT');
  });

  it('lets the display number win over an edited PI value', () => {
    const html = DefaultTemplate.generate(
      makeOrder(),
      { 'PI号': 'AG-EDIT' },
      'AG-1794_Revised',
    );

    expect(html).toContain('AG-1794_Revised');
    expect(html).not.toContain('AG-EDIT');
  });

  it('falls back to the order PI number when no display number is supplied', () => {
    const html = DefaultTemplate.generate(makeOrder());

    expect(html).toContain('>AG-1794</td>');
  });
});
