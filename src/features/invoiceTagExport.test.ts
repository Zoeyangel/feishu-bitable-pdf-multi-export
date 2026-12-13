import { describe, expect, it, vi } from 'vitest';
import type { FieldValue, RecordData } from '../types';

vi.mock('@lark-base-open/js-sdk', () => ({
  bitable: { base: {} },
}));

import { bitableService } from '../services/bitableService';
import { DefaultTemplate } from '../templates/DefaultTemplate';
import { generateInvoiceHTML } from '../templates/InvoiceTemplate';
import { analyzeInvoiceTags } from '../utils/invoiceTagAnalysis';
import { appendInvoiceSuffix, buildInvoiceFileName, stripInvoiceSuffix } from '../utils/invoiceNumber';
import { buildWatermarkHTML } from '../utils/watermark';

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
  options: { pi?: string; shipping?: string; createdAt?: string } = {},
): RecordData => ({
  recordId,
  fields: [
    field('fldTag', 'Tag', tag),
    field('fldPi', 'PI号', options.pi ?? 'AG-1794'),
    field('fldCreated', '创建日期', options.createdAt ?? '2026-12-07 12:00:00'),
    field('fldPo', 'PO number', 'PO-1'),
    field('fldBill', 'Bill to', 'Buyer'),
    field('fldShipTo', 'Ship to', 'Warehouse'),
    field('fldProduct', 'PRODUCTS', product),
    field('fldQty', 'QTY', qty),
    field('fldPrice', 'UNIT PRICE', price),
    field('fldShipping', 'Shipping Cost', options.shipping ?? '$5.00'),
  ],
});

const buildInvoice = (records: RecordData[]) => {
  const analysis = analyzeInvoiceTags(records);
  const full = bitableService.aggregateOrder(records);
  const invoice = bitableService.aggregateOrder(records, {
    tagFieldId: 'fldTag',
    excludeVoid: true,
  });
  const displayNumber = appendInvoiceSuffix(
    analysis.baseInvoiceNumber,
    analysis.suffix,
  );

  return { analysis, full, invoice, displayNumber };
};

describe('Invoice Tag export end to end', () => {
  it('adds _Revised, hides Void rows and leaves the base PI number unchanged', () => {
    const records = [
      makeRow('r1', 'Revised', 'Existing Widget', '1', '$10.00'),
      makeRow('r2', 'Revised', 'New Widget', '2', '$20.00'),
      makeRow('r3', 'Void', 'Removed Widget', '1', '$99.00'),
    ];

    const { analysis, full, invoice, displayNumber } = buildInvoice(records);

    expect(analysis.errors).toEqual([]);
    expect(analysis.suffix).toBe('_Revised');
    expect(analysis.watermark).toBe('Revised');
    expect(analysis.baseInvoiceNumber).toBe('AG-1794');
    expect(displayNumber).toBe('AG-1794_Revised');

    expect(full.items).toHaveLength(3);
    expect(full.subtotal).toBe('$149.00');
    expect(full.total).toBe('$154.00');

    expect(invoice.items.map(item => item.product)).toEqual([
      'Existing Widget',
      'New Widget',
    ]);
    expect(invoice.subtotal).toBe('$50.00');
    expect(invoice.total).toBe('$55.00');

    const html = generateInvoiceHTML(invoice, undefined, displayNumber);
    expect(html).toContain('Existing Widget');
    expect(html).toContain('New Widget');
    expect(html).not.toContain('Removed Widget');
    expect(html).toContain('AG-1794_Revised');
    expect(html).toContain('$50.00');
    expect(html).toContain('$55.00');
    expect(html).not.toContain('$149.00');
    expect(html).not.toContain('$154.00');

    expect(buildWatermarkHTML(analysis.watermark).match(/REVISED/g)).toHaveLength(1);
    expect(buildInvoiceFileName(displayNumber)).toBe('Invoice_AG-1794_Revised.pdf');

    const defaultHtml = DefaultTemplate.generate(full, undefined, displayNumber);
    expect(defaultHtml).toContain('Existing Widget');
    expect(defaultHtml).toContain('New Widget');
    expect(defaultHtml).toContain('Removed Widget');
    expect(defaultHtml).toContain('AG-1794_Revised');
    expect(defaultHtml).not.toMatch(/>\s*Tag\s*</);
  });

  it('adds _Refund without changing row content or amounts', () => {
    const records = [makeRow('r1', 'Refund', 'Refunded Widget', '2', '$10.00')];

    const { analysis, invoice, displayNumber } = buildInvoice(records);

    expect(analysis.errors).toEqual([]);
    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.watermark).toBe('Refund');
    expect(displayNumber).toBe('AG-1794_Refund');

    expect(invoice.items).toHaveLength(1);
    expect(invoice.items[0].qty).toBe('2');
    expect(invoice.items[0].unitPrice).toBe('$10.00');
    expect(invoice.subtotal).toBe('$20.00');
    expect(invoice.total).toBe('$25.00');

    const html = generateInvoiceHTML(invoice, undefined, displayNumber);
    expect(html).toContain('Refunded Widget');
    expect(html).toContain('AG-1794_Refund');
    expect(html).toContain('$20.00');
    expect(html).toContain('$25.00');
    expect(buildInvoiceFileName(displayNumber)).toBe('Invoice_AG-1794_Refund.pdf');
  });

  it('uses the latest tag for mixed Revised/Refund rows without changing displayed rows or amounts', () => {
    const records = [
      makeRow('r1', 'Revised', 'Revised Widget', '1', '$10.00', {
        createdAt: '2026-12-01 09:00:00',
      }),
      makeRow('r2', 'Refund', 'Refund Widget', '2', '$20.00', {
        createdAt: '2026-12-05 10:00:00',
      }),
      makeRow('r3', 'Void', 'Removed Widget', '1', '$99.00', {
        createdAt: '2026-12-09 10:00:00',
      }),
    ];

    const { analysis, invoice, displayNumber } = buildInvoice(records);

    expect(analysis.errors).toEqual([]);
    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.watermark).toBe('Refund');
    expect(displayNumber).toBe('AG-1794_Refund');

    expect(invoice.items.map(item => item.product)).toEqual([
      'Revised Widget',
      'Refund Widget',
    ]);
    expect(invoice.subtotal).toBe('$50.00');
    expect(invoice.total).toBe('$55.00');

    const html = generateInvoiceHTML(invoice, undefined, displayNumber);
    expect(html).toContain('Revised Widget');
    expect(html).toContain('Refund Widget');
    expect(html).not.toContain('Removed Widget');
    expect(html).toContain('AG-1794_Refund');
    expect(buildWatermarkHTML(analysis.watermark).match(/REFUND/g)).toHaveLength(1);
    expect(buildInvoiceFileName(displayNumber)).toBe('Invoice_AG-1794_Refund.pdf');
  });

  it('re-exports only the new Revised row and recomputes the filtered totals', () => {
    const records = [
      makeRow('r1', 'Void', 'Widget', '1', '$10.00'),
      makeRow('r2', 'Revised', 'Widget', '2', '$12.00'),
    ];

    const { analysis, full, invoice, displayNumber } = buildInvoice(records);

    expect(analysis.suffix).toBe('_Revised');
    expect(full.items).toHaveLength(2);
    expect(full.subtotal).toBe('$34.00');
    expect(full.total).toBe('$39.00');

    expect(invoice.items).toHaveLength(1);
    expect(invoice.items[0].qty).toBe('2');
    expect(invoice.items[0].unitPrice).toBe('$12.00');
    expect(invoice.subtotal).toBe('$24.00');
    expect(invoice.total).toBe('$29.00');

    const html = generateInvoiceHTML(invoice, undefined, displayNumber);
    expect(html).toContain('$24.00');
    expect(html).toContain('$29.00');
    expect(html).not.toContain('$34.00');
    expect(html).not.toContain('$39.00');
  });

  it('blocks all-Void, tied latest tags and multiple PI numbers', () => {
    const allVoid = analyzeInvoiceTags([
      makeRow('r1', 'Void', 'A', '1', '$1.00'),
    ]);
    expect(allVoid.errors).toEqual([
      '该流水号所有行均已作废（Void），没有可导出的内容',
    ]);
    expect(allVoid.suffix).toBe('');
    expect(allVoid.watermark).toBe('');

    const tiedLatestTags = analyzeInvoiceTags([
      makeRow('r1', 'Revised', 'A', '1', '$1.00'),
      makeRow('r2', 'Refund', 'B', '1', '$1.00'),
    ]);
    expect(tiedLatestTags.errors).toContain(
      '非 Void 行的最新创建日期出现多个不同标签（Revised、Refund），无法确定发票后缀',
    );
    expect(tiedLatestTags.suffix).toBe('');

    const multiplePi = analyzeInvoiceTags([
      makeRow('r1', 'Revised', 'A', '1', '$1.00', { pi: 'AG-1794' }),
      makeRow('r2', 'Void', 'B', '1', '$1.00', { pi: 'AG-1795' }),
    ]);
    expect(multiplePi.errors).toHaveLength(1);
    expect(multiplePi.errors[0]).toContain('多个不同的 PI号');
    expect(multiplePi.baseInvoiceNumber).toBe('AG-1794');
  });

  it('degrades to a plain invoice when the Tag column is missing', () => {
    const records: RecordData[] = [
      {
        recordId: 'r1',
        fields: [
          field('fldPi', 'PI号', 'AG-1794'),
          field('fldCreated', '创建日期', '2026-12-07 12:00:00'),
          field('fldProduct', 'PRODUCTS', 'Widget'),
          field('fldQty', 'QTY', '1'),
          field('fldPrice', 'UNIT PRICE', '$10.00'),
        ],
      },
    ];

    const analysis = analyzeInvoiceTags(records);
    expect(analysis.hasTagField).toBe(false);
    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.errors).toEqual([]);

    const invoice = bitableService.aggregateOrder(records, { excludeVoid: true });
    const html = generateInvoiceHTML(invoice, undefined, analysis.baseInvoiceNumber);
    expect(invoice.items).toHaveLength(1);
    expect(html).toContain('Widget');
    expect(html).toContain('AG-1794');
  });

  it('keeps the write-back value free of the display suffix', () => {
    expect(stripInvoiceSuffix('AG-1794_Revised')).toBe('AG-1794');
    expect(stripInvoiceSuffix('AG-1794_Refund')).toBe('AG-1794');
  });
});
