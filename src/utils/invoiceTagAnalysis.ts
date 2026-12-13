import type { InvoiceSuffix, InvoiceTag, RecordData } from '../types';
import { matchesPiNumberFieldName } from './piFieldMatcher';
import { matchesTagFieldName, parseInvoiceTag } from './tagMatcher';
import { matchesCreatedDateFieldName, parseCreatedDateTimestamp } from './createdDateMatcher';
import { normalizeInvoiceNumberForKey, stripInvoiceSuffix } from './invoiceNumber';

export interface InvoiceTagAnalysis {
  /** 是否找到 Tag 列 */
  hasTagField: boolean;
  /** 是否找到 PI号列 */
  hasPiField: boolean;
  /** 是否找到 创建日期 列 */
  hasCreatedDateField: boolean;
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
  createdDateFieldId?: string;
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
 * 从该流水号的所有原始记录里读 Tag、PI号 和创建日期，得出：
 * - 每一行的 Tag
 * - 非 Void 行的标签集合（决定后缀/水印）
 * - Revised + Refund 并存时，由创建日期最新的非 Void 行决定后缀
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
  const createdDateFieldId = resolveFieldId(
    records,
    options.createdDateFieldId,
    matchesCreatedDateFieldName,
  );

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

  const nonVoidRecords = records.filter(record => rowTags[record.recordId] !== 'Void');
  const nonVoidTags = [...nonVoidTagSet];
  const hasRevised = nonVoidTagSet.has('Revised');
  const hasRefund = nonVoidTagSet.has('Refund');
  const errors: string[] = [];

  if (records.length > 0 && nonVoidRecords.length === 0) {
    errors.push('该流水号所有行均已作废（Void），没有可导出的内容');
  }

  // 创建日期只读取非 Void 行；Void 行即使缺日期也不影响导出。
  const createdDateByRecordId = new Map<string, number>();
  if (records.length > 0 && !createdDateFieldId) {
    errors.push('未找到创建日期列，无法确定发票标签');
  } else if (createdDateFieldId) {
    for (const record of nonVoidRecords) {
      const timestamp = parseCreatedDateTimestamp(
        readFieldValue(record, createdDateFieldId, matchesCreatedDateFieldName),
      );
      if (timestamp !== null) {
        createdDateByRecordId.set(record.recordId, timestamp);
      }
    }

    if (createdDateByRecordId.size !== nonVoidRecords.length) {
      errors.push('部分行缺少有效的创建日期，无法确定发票标签');
    }
  }

  if (piValues.length > 1) {
    errors.push(`同一流水号下存在多个不同的 PI号：${piValues.join('、')}，请先核对后再导出`);
  }

  let suffix: InvoiceSuffix | '' = '';

  if (hasRevised && hasRefund) {
    const canRankByCreatedDate = !!createdDateFieldId
      && createdDateByRecordId.size === nonVoidRecords.length;

    if (canRankByCreatedDate) {
      const latestTimestamp = Math.max(
        ...nonVoidRecords.map(record => createdDateByRecordId.get(record.recordId)!),
      );
      const latestRows = nonVoidRecords.filter(
        record => createdDateByRecordId.get(record.recordId) === latestTimestamp,
      );
      const latestTags = new Set<InvoiceTag>();

      for (const record of latestRows) {
        const tag = rowTags[record.recordId];
        if (tag === 'Revised' || tag === 'Refund') {
          latestTags.add(tag);
        }
      }

      if (latestTags.size > 1) {
        errors.push('非 Void 行的最新创建日期出现多个不同标签（Revised、Refund），无法确定发票后缀');
      } else if (latestTags.has('Revised')) {
        suffix = '_Revised';
      } else if (latestTags.has('Refund')) {
        suffix = '_Refund';
      }
      // 最新行没有 Tag 时保持空后缀、无水印。
    }
  } else if (hasRevised) {
    suffix = '_Revised';
  } else if (hasRefund) {
    suffix = '_Refund';
  }

  return {
    hasTagField: !!tagFieldId,
    hasPiField: !!piFieldId,
    hasCreatedDateField: !!createdDateFieldId,
    rowTags,
    nonVoidTags,
    suffix,
    watermark: suffix === '_Revised' ? 'Revised' : suffix === '_Refund' ? 'Refund' : '',
    baseInvoiceNumber,
    piValues,
    errors,
  };
};
