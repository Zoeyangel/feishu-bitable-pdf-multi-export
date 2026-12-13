import { describe, expect, it } from 'vitest';
import type { FieldValue, RecordData } from '../types';
import { analyzeInvoiceTags } from './invoiceTagAnalysis';

const field = (fieldId: string, fieldName: string, value: string): FieldValue => ({
  fieldId,
  fieldName,
  value,
});

const row = (
  recordId: string,
  tag: string,
  pi = 'AG-1794',
  createdAt = '2026-12-07 12:00:00',
): RecordData => ({
  recordId,
  fields: [
    field('fldTag', 'Tag', tag),
    field('fldPi', 'PI号', pi),
    field('fldCreated', '创建日期', createdAt),
  ],
});

describe('analyzeInvoiceTags', () => {
  it('returns an empty analysis when there are no records', () => {
    const analysis = analyzeInvoiceTags([]);
    expect(analysis.hasTagField).toBe(false);
    expect(analysis.hasPiField).toBe(false);
    expect(analysis.hasCreatedDateField).toBe(false);
    expect(analysis.rowTags).toEqual({});
    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.baseInvoiceNumber).toBe('');
    expect(analysis.errors).toEqual([]);
  });

  it('degrades to a plain invoice when the Tag column is missing', () => {
    const records: RecordData[] = [
      {
        recordId: 'r1',
        fields: [
          field('fldPi', 'PI号', 'AG-1794'),
          field('fldCreated', '创建日期', '2026-12-07 12:00:00'),
        ],
      },
    ];

    const analysis = analyzeInvoiceTags(records);
    expect(analysis.hasTagField).toBe(false);
    expect(analysis.hasPiField).toBe(true);
    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.baseInvoiceNumber).toBe('AG-1794');
    expect(analysis.errors).toEqual([]);
  });

  it('derives _Revised from non-Void rows and ignores Void rows', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Void'),
      row('r2', 'Revised'),
    ]);

    expect(analysis.hasTagField).toBe(true);
    expect(analysis.rowTags).toEqual({ r1: 'Void', r2: 'Revised' });
    expect(analysis.nonVoidTags).toEqual(['Revised']);
    expect(analysis.suffix).toBe('_Revised');
    expect(analysis.watermark).toBe('Revised');
    expect(analysis.baseInvoiceNumber).toBe('AG-1794');
    expect(analysis.errors).toEqual([]);
  });

  it('derives _Refund from a Refund row', () => {
    const analysis = analyzeInvoiceTags([row('r1', 'Refund')]);

    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.watermark).toBe('Refund');
    expect(analysis.errors).toEqual([]);
  });

  it('uses the latest non-Void Refund row when Revised and Refund coexist', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', '2026-12-01 09:00:00'),
      row('r2', 'Refund', 'AG-1794', '2026-12-05 10:00:00'),
    ]);

    expect(analysis.nonVoidTags).toEqual(['Revised', 'Refund']);
    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.watermark).toBe('Refund');
    expect(analysis.errors).toEqual([]);
  });

  it('uses the latest non-Void Revised row when Revised and Refund coexist', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', '2026-12-05 10:00:00'),
      row('r2', 'Refund', 'AG-1794', '2026-12-01 09:00:00'),
    ]);

    expect(analysis.suffix).toBe('_Revised');
    expect(analysis.watermark).toBe('Revised');
    expect(analysis.errors).toEqual([]);
  });

  it('ignores a newer Void row when choosing the latest tag', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', '2026-12-01 09:00:00'),
      row('r2', 'Refund', 'AG-1794', '2026-12-05 10:00:00'),
      row('r3', 'Void', 'AG-1794', '2026-12-09 10:00:00'),
    ]);

    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.errors).toEqual([]);
  });

  it('rejects different tags tied at the latest creation timestamp', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', '2026-12-05 10:00:00'),
      row('r2', 'Refund', 'AG-1794', '2026-12-05 10:00:00'),
    ]);

    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.errors).toEqual([
      '非 Void 行的最新创建日期出现多个不同标签（Revised、Refund），无法确定发票后缀',
    ]);
  });

  it('allows latest rows tied on the same tag', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', '2026-12-01 09:00:00'),
      row('r2', 'Refund', 'AG-1794', '2026-12-05 10:00:00'),
      row('r3', 'Refund', 'AG-1794', '2026-12-05 10:00:00'),
    ]);

    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.errors).toEqual([]);
  });

  it('uses no suffix when the latest row in a mixed order has no Tag', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', '2026-12-01 09:00:00'),
      row('r2', 'Refund', 'AG-1794', '2026-12-03 09:00:00'),
      row('r3', '', 'AG-1794', '2026-12-05 10:00:00'),
    ]);

    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.errors).toEqual([]);
  });

  it('rejects a non-Void row with an empty creation date', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', ''),
    ]);

    expect(analysis.errors).toEqual([
      '部分行缺少有效的创建日期，无法确定发票标签',
    ]);
  });

  it('rejects a non-Void row with an unparseable creation date', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794', 'not-a-date'),
    ]);

    expect(analysis.errors).toEqual([
      '部分行缺少有效的创建日期，无法确定发票标签',
    ]);
  });

  it('does not require creation dates on Void rows', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Void', 'AG-1794', ''),
      row('r2', 'Revised', 'AG-1794', '2026-12-05 10:00:00'),
    ]);

    expect(analysis.suffix).toBe('_Revised');
    expect(analysis.errors).toEqual([]);
  });

  it('rejects records without a 创建日期 column', () => {
    const records: RecordData[] = [
      {
        recordId: 'r1',
        fields: [
          field('fldTag', 'Tag', 'Revised'),
          field('fldPi', 'PI号', 'AG-1794'),
        ],
      },
    ];

    const analysis = analyzeInvoiceTags(records);
    expect(analysis.hasCreatedDateField).toBe(false);
    expect(analysis.errors).toEqual([
      '未找到创建日期列，无法确定发票标签',
    ]);
  });

  it('rejects an all-Void order', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Void', 'AG-1794', ''),
      row('r2', 'void', 'AG-1794', ''),
    ]);

    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.errors).toEqual([
      '该流水号所有行均已作废（Void），没有可导出的内容',
    ]);
  });

  it('rejects multiple PI numbers, including PI numbers on Void rows', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794'),
      row('r2', 'Void', 'AG-1795'),
    ]);

    expect(analysis.baseInvoiceNumber).toBe('AG-1794');
    expect(analysis.piValues).toEqual(['AG-1794', 'AG-1795']);
    expect(analysis.errors).toEqual([
      '同一流水号下存在多个不同的 PI号：AG-1794、AG-1795，请先核对后再导出',
    ]);
  });

  it('treats a suffixed PI as the same base number', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Revised', 'AG-1794_Revised'),
      row('r2', 'Void', 'ag-1794'),
    ]);

    expect(analysis.baseInvoiceNumber).toBe('AG-1794');
    expect(analysis.piValues).toEqual(['AG-1794_Revised']);
    expect(analysis.suffix).toBe('_Revised');
    expect(analysis.errors).toEqual([]);
  });

  it('matches Tag and 创建日期 columns ignoring surrounding whitespace', () => {
    const records: RecordData[] = [
      {
        recordId: 'r1',
        fields: [
          field('fldTag', '  tag  ', '  revised  '),
          field('fldPi', 'PI号', 'AG-1794'),
          field('fldCreated', '  创建日期  ', '2026-12-07 12:00:00'),
        ],
      },
    ];

    const analysis = analyzeInvoiceTags(records);
    expect(analysis.hasTagField).toBe(true);
    expect(analysis.hasCreatedDateField).toBe(true);
    expect(analysis.suffix).toBe('_Revised');
    expect(analysis.errors).toEqual([]);
  });

  it('uses explicit field ids when the column names are not standard', () => {
    const records: RecordData[] = [
      {
        recordId: 'r1',
        fields: [
          field('fldStatus', 'Status', 'Refund'),
          field('fldInvoice', 'Invoice No', 'AG-1794'),
          field('fldCreated', 'Created At', '2026-12-07 12:00:00'),
        ],
      },
    ];

    const analysis = analyzeInvoiceTags(records, {
      tagFieldId: 'fldStatus',
      piFieldId: 'fldInvoice',
      createdDateFieldId: 'fldCreated',
    });

    expect(analysis.hasTagField).toBe(true);
    expect(analysis.hasPiField).toBe(true);
    expect(analysis.hasCreatedDateField).toBe(true);
    expect(analysis.suffix).toBe('_Refund');
    expect(analysis.baseInvoiceNumber).toBe('AG-1794');
    expect(analysis.errors).toEqual([]);
  });

  it('ignores unknown tag values', () => {
    const analysis = analyzeInvoiceTags([row('r1', 'Cancelled')]);

    expect(analysis.rowTags).toEqual({ r1: null });
    expect(analysis.suffix).toBe('');
    expect(analysis.watermark).toBe('');
    expect(analysis.errors).toEqual([]);
  });

  it('does not treat an untagged row as Void', () => {
    const analysis = analyzeInvoiceTags([
      row('r1', 'Void'),
      row('r2', ''),
    ]);

    expect(analysis.suffix).toBe('');
    expect(analysis.errors).toEqual([]);
  });
});
