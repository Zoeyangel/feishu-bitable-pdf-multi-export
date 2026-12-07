import type { InvoiceTag } from '../types';

const TAG_VALUES: readonly InvoiceTag[] = ['Revised', 'Refund', 'Void'];

/**
 * Tag 列名精确匹配（忽略大小写和首尾空格）。
 * 只有列名就是 Tag 的字段才参与发票标签判断。
 */
export const matchesTagFieldName = (fieldName: string): boolean =>
  fieldName.trim().toLowerCase() === 'tag';

/**
 * 解析单选 Tag 的值。只认 Revised / Refund / Void，
 * 空值和其他值一律返回 null。
 */
export const parseInvoiceTag = (value: string | null | undefined): InvoiceTag | null => {
  if (!value) return null;

  const normalized = value.trim().toLowerCase();
  return TAG_VALUES.find(tag => tag.toLowerCase() === normalized) ?? null;
};

export { TAG_VALUES };
