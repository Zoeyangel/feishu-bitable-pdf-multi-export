import type { InvoiceSuffix } from '../types';

const INVOICE_SUFFIX_PATTERN = /_(?:Revised|Refund|Void)\s*$/i;

/**
 * 去掉误写进表格的导出后缀，确保回填和显示都基于基础 PI号。
 */
export const stripInvoiceSuffix = (value: string | null | undefined): string => {
  if (!value) return '';
  return value.trim().replace(INVOICE_SUFFIX_PATTERN, '').trim();
};

/**
 * PI号 一致性比较用的归一化值：去掉后缀、忽略大小写。
 */
export const normalizeInvoiceNumberForKey = (value: string): string =>
  stripInvoiceSuffix(value).toUpperCase();

/**
 * 拼出导出用的显示号；没有基础号时不拼后缀。
 */
export const appendInvoiceSuffix = (base: string, suffix: InvoiceSuffix | ''): string =>
  base ? `${base}${suffix}` : '';
