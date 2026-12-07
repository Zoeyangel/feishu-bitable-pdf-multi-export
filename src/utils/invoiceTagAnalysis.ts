import type { InvoiceSuffix, InvoiceTag, RecordData } from '../types';
import { matchesPiNumberFieldName } from './piFieldMatcher';
import { matchesTagFieldName, parseInvoiceTag } from './tagMatcher';
import { normalizeInvoiceNumberForKey, stripInvoiceSuffix } from './invoiceNumber';

export interface InvoiceTagAnalysis {
  /** 是否找到 Tag 列 */
  hasTagField: boolean;
  /** 是否找到 PI号列 */
  hasPiField: boolean;
  /** recordId -> 该行的 Tag */
  rowTags: Record<string, InvoiceTag | null>;
  /** 非 Void 行出现过的标签（去重） */
  nonVoidTags: InvoiceTag[];
  /** 导出后缀；没有标签或标签冲突时为空串 */
  suffix: InvoiceSuffix | '';
  /** 水印文字；没有后缀时为空串 */
  watermark: InvoiceTag | '';
  /** 该流水号的基础 PI号（所有行，含 Void；去掉任何误写后缀） */
  baseInvoiceNumber: string;
  /** 出现过的 PI号（按归一化值去重，保留首次出现的原始写法） */
  piValues: string[];
  /** 阻止 Invoice 导出的错误 */
  errors: string[];
}

interface AnalyzeInvoiceTagOptions {
  tagFieldId?: string;
  piFieldId?: string;
}

const resolveFieldId = (
  records: RecordData[],
  explicitId: string | undefined,
  matcher: (fieldName: string) => boolean
): string | undefined => {
  if (explicitId) return explicitId;

  for (const record of records) {
    const field = record.fields.find(f => matcher(f.fieldName));
    if (field) return field.fieldId;
  }

  return undefined;
};

const readFieldValue = (
  record: RecordData,
  fieldId: string | undefined,
  matcher: (fieldName: string) => boolean
): string => {
  if (fieldId) {
    const field = record.fields.find(f => f.fieldId === fieldId);
    if (field) return field.value;
  }

  const field = record.fields.find(f => matcher(f.fieldName));
  return field?.value ?? '';
};

/**
 * 从该流水号的所有原始记录里读 Tag 和 PI号，得出：
 * - 每一行的 Tag
 * - 非 Void 行的标签集合（决定后缀/水印）
 * - 基础 PI号（所有行，含 Void）
 * - 阻止 Invoice 导出的错误
 *
 * 这个分析是纯函数，不依赖模板和字段勾选。
 */
export const analyzeInvoiceTags = (
  records: RecordData[],
  options: AnalyzeInvoiceTagOptions = {}
): InvoiceTagAnalysis => {
  const tagFieldId = resolveFieldId(records, options.tagFieldId, matchesTagFieldName);
  const piFieldId = resolveFieldId(records, options.piFieldId, matchesPiNumberFieldName);

  const rowTags: Record<string, InvoiceTag | null> = {};
  const nonVoidTagSet = new Set<InvoiceTag>();
  const piValues: string[] = [];
  let baseInvoiceNumber = '';

  for (const record of records) {
    const tag = parseInvoiceTag(readFieldValue(record, tagFieldId, matchesTagFieldName));
    rowTags[record.recordId] = tag;

    if (tag && tag !== 'Void') {
      nonVoidTagSet.add(tag);
    }

    const rawPi = readFieldValue(record, piFieldId, matchesPiNumberFieldName).trim();
    if (rawPi) {
      const basePi = stripInvoiceSuffix(rawPi);
      if (!baseInvoiceNumber) {
        baseInvoiceNumber = basePi;
      }

      const normalizedPi = normalizeInvoiceNumberForKey(rawPi);
      if (!piValues.some(value => normalizeInvoiceNumberForKey(value) === normalizedPi)) {
        piValues.push(rawPi);
      }
    }
  }

  const nonVoidTags = [...nonVoidTagSet];
  const hasRevised = nonVoidTagSet.has('Revised');
  const hasRefund = nonVoidTagSet.has('Refund');
  const errors: string[] = [];

  if (records.length > 0 && records.every(record => rowTags[record.recordId] === 'Void')) {
    errors.push('该流水号所有行均已作废（Void），没有可导出的内容');
  }

  if (hasRevised && hasRefund) {
    errors.push('非 Void 行同时包含 Revised 和 Refund 标签，无法确定发票后缀');
  }

  if (piValues.length > 1) {
    errors.push(`同一流水号下存在多个不同的 PI号：${piValues.join('、')}，请先核对后再导出`);
  }

  const suffix: InvoiceSuffix | '' =
    hasRevised && !hasRefund ? '_Revised'
      : hasRefund && !hasRevised ? '_Refund'
        : '';

  return {
    hasTagField: !!tagFieldId,
    hasPiField: !!piFieldId,
    rowTags,
    nonVoidTags,
    suffix,
    watermark: suffix === '_Revised' ? 'Revised' : suffix === '_Refund' ? 'Refund' : '',
    baseInvoiceNumber,
    piValues,
    errors,
  };
};
