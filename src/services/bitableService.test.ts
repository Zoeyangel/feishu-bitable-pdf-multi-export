import { describe, expect, it, vi } from 'vitest';
import type { FieldValue, RecordData } from '../types';

vi.mock('@lark-base-open/js-sdk', () => ({
  bitable: { base: {} },
}));

import { bitableService } from './bitableService';

const field = (fieldId: string, fieldName: string, value: string): FieldValue => ({
  fieldId,
  fieldName,
  value,
});

const makeRow = (
  recordId: string,
  tag: string,
  product: string,
  qty: string,
  price: string,
  extras: FieldValue[] = [],
): RecordData => ({
  recordId,
  fields: [
    field('fldTag', 'Tag', tag),
    field('fldPi', 'PI号', 'AG-1794'),
    field('fldPo', 'PO number', 'PO-1'),
    field('fldProduct', 'PRODUCTS', product),
    field('fldQty', 'QTY', qty),
    field('fldPrice', 'UNIT PRICE', price),
    field('fldShipping', 'Shipping Cost', '$5.00'),
    ...extras,
  ],
});

const records: RecordData[] = [
  makeRow('r1', 'Revised', 'A', '10', '$2.00'),
  makeRow('r2', 'Void', 'B', '5', '$3.00'),
  makeRow('r3', 'revised', 'C', '2', '$4.00'),
];

describe('bitableService.aggregateOrder', () => {
  it('keeps all rows for the full aggregate and preserves row tags', () => {
    const full = bitableService.aggregateOrder(records);

    expect(full.items).toHaveLength(3);
    expect(full.items.map(item => item.tag)).toEqual(['Revised', 'Void', 'Revised']);
    expect(full.items[0].amount).toBe('$20.00');
    expect(full.subtotal).toBe('$43.00');
    expect(full.shippingCost).toBe('$5.00');
    expect(full.total).toBe('$48.00');
    expect(full.sourceRecordIds).toEqual(['r1', 'r2', 'r3']);
  });

  it('keeps Tag out of the order header and conflicts', () => {
    const full = bitableService.aggregateOrder(records);

    expect(full.header).not.toHaveProperty('Tag');
    expect(full.conflicts?.some(conflict => conflict.fieldName === 'Tag')).toBeFalsy();
  });

  it('drops Void rows from the Invoice aggregate and recomputes totals', () => {
    const invoice = bitableService.aggregateOrder(records, {
      tagFieldId: 'fldTag',
      excludeVoid: true,
    });

    expect(invoice.items.map(item => item.product)).toEqual(['A', 'C']);
    expect(invoice.subtotal).toBe('$28.00');
    expect(invoice.total).toBe('$33.00');
    expect(invoice.sourceRecordIds).toEqual(['r1', 'r3']);
  });

  it('returns an empty aggregate when every row is Void', () => {
    const allVoid = bitableService.aggregateOrder(
      [makeRow('r1', 'Void', 'A', '1', '$1.00')],
      { tagFieldId: 'fldTag', excludeVoid: true },
    );

    expect(allVoid.items).toHaveLength(0);
    expect(allVoid.subtotal).toBe('$0.00');
    expect(allVoid.shippingCost).toBe('');
    expect(allVoid.total).toBe('$0.00');
    expect(allVoid.sourceRecordIds).toEqual([]);
  });

  it('keeps a header value that only exists on a Void row in the full aggregate', () => {
    const voidRow: RecordData = {
      recordId: 'r1',
      fields: [
        field('fldTag', 'Tag', 'Void'),
        field('fldPi', 'PI号', 'AG-1794'),
        field('fldPo', 'PO number', 'PO-OLD'),
        field('fldProduct', 'PRODUCTS', 'Old'),
        field('fldQty', 'QTY', '1'),
        field('fldPrice', 'UNIT PRICE', '$1.00'),
      ],
    };
    const revisedRow: RecordData = {
      recordId: 'r2',
      fields: [
        field('fldTag', 'Tag', 'Revised'),
        field('fldPi', 'PI号', 'AG-1794'),
        field('fldProduct', 'PRODUCTS', 'New'),
        field('fldQty', 'QTY', '1'),
        field('fldPrice', 'UNIT PRICE', '$2.00'),
      ],
    };

    const full = bitableService.aggregateOrder([voidRow, revisedRow]);
    const invoice = bitableService.aggregateOrder([voidRow, revisedRow], {
      tagFieldId: 'fldTag',
      excludeVoid: true,
    });

    expect(full.header.poNumber).toBe('PO-OLD');
    expect(invoice.header.poNumber).toBe('');
    expect(invoice.items.map(item => item.product)).toEqual(['New']);
  });

  it('recognizes a Tag field by explicit field id even when the column name differs', () => {
    const customRow: RecordData = {
      recordId: 'r1',
      fields: [
        field('fldStatus', 'Status', 'Void'),
        field('fldPi', 'PI号', 'AG-1794'),
        field('fldProduct', 'PRODUCTS', 'A'),
        field('fldQty', 'QTY', '1'),
        field('fldPrice', 'UNIT PRICE', '$1.00'),
      ],
    };

    const invoice = bitableService.aggregateOrder([customRow], {
      tagFieldId: 'fldStatus',
      excludeVoid: true,
    });

    expect(invoice.items).toHaveLength(0);
    expect('Status' in invoice.header).toBe(false);
  });

  it('matches Tag values ignoring case and whitespace', () => {
    const invoice = bitableService.aggregateOrder(
      [makeRow('r1', '  vOiD  ', 'A', '1', '$1.00')],
      { tagFieldId: 'fldTag', excludeVoid: true },
    );

    expect(invoice.items).toHaveLength(0);
  });

  it('returns the default empty order for no records', () => {
    const empty = bitableService.aggregateOrder([]);

    expect(empty.items).toEqual([]);
    expect(empty.header).toEqual({ serialNo: '', poNumber: '', billTo: '', shipTo: '' });
    expect(empty.subtotal).toBe('');
    expect(empty.shippingCost).toBe('');
    expect(empty.total).toBe('');
    expect(empty.sourceRecordIds).toEqual([]);
  });
});
