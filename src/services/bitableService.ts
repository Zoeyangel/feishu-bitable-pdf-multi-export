import { bitable } from '@lark-base-open/js-sdk';
import type { FieldMeta, RecordData, Selection, FieldType, AggregatedOrder, OrderHeader, OrderItem, FieldConflict, InvoiceTag } from '../types';
import { findSerialFieldInList, matchesSerialFieldName } from '../utils/serialFieldMatcher';
import { matchesTagFieldName, parseInvoiceTag } from '../utils/tagMatcher';

// 商品级字段名列表
const ITEM_FIELDS = ['PRODUCTS', 'QTY', 'UNIT PRICE', 'Amount', 'Description(颜色/印刷等)'];
const KNOWN_FIELD_NAMES = [
  '所属询盘流水号',
  '流水号',
  'PI号',
  'PI日期',
  '创建日期',
  'Tag',
  'PO number',
  'Bill to',
  'Ship to',
  'PRODUCTS',
  'QTY',
  'UNIT PRICE',
  'Amount',
  'Description(颜色/印刷等)',
  'Subtotal',
  'Total',
  'Shipping Cost',
  'In-hand Date',
  'Firm',
  'Shipping method',
  'Setup QTY',
  'Setup Charge',
  'AMOUNT 2',
];

interface AggregateOrderOptions {
  /** Tag 字段 id；不传时按列名 Tag 识别 */
  tagFieldId?: string;
  /** 为 true 时跳过 Tag=Void 的行（仅用于 Invoice 展示） */
  excludeVoid?: boolean;
}

class BitableService {
  /**
   * 获取当前选中信息
   */
  async getSelection(): Promise<Selection | null> {
    try {
      const selection = await bitable.base.getSelection();

      if (!selection) {
        return null;
      }

      if (!selection.recordId) {
        return null;
      }

      return {
        tableId: selection.tableId!,
        viewId: selection.viewId!,
        recordId: selection.recordId,
      };
    } catch (error) {
      console.error('[bitableService] 获取选中信息失败:', error);
      return null;
    }
  }

  /**
   * 监听选中变化
   */
  onSelectionChange(callback: (selection: Selection | null) => void): () => void {
    return bitable.base.onSelectionChange((e) => {
      const selection = e.data;
      if (selection && selection.recordId) {
        callback({
          tableId: selection.tableId!,
          viewId: selection.viewId!,
          recordId: selection.recordId,
        });
      } else {
        callback(null);
      }
    });
  }

  /**
   * 从已经通过宿主授权的 ITable 实例读字段列表。
   *
   * 背景：在 dashboard View 模式下，`bitable.base.getTableById(id)` 返回的 table
   * 是"未经宿主确认的代理"，调 `getFieldMetaList()` 会报 `table permission denied error`。
   * 而 `bitable.base.getTableByName(name)` 返回的 table 实例是经宿主异步校验过的，
   * 可以直接调 `getFieldMetaList()`。所以只要外层用 getTableByName 拿到 table，
   * 就应当把这个实例传进来，避免再被 id 路径覆盖掉。
   */
  async getFieldListFromTable(table: any, debugLabel = 'unknown'): Promise<FieldMeta[]> {
    try {
      const fieldMetaList = await table.getFieldMetaList();

      return fieldMetaList.map((field: any) => ({
        id: field.id,
        name: field.name,
        type: field.type as unknown as FieldType,
        selected: false,
      }));
    } catch (metaError) {
      console.warn('[bitableService] getFieldListFromTable getFieldMetaList 失败，尝试 table.getFieldList:', metaError);
      try {
        const fieldList = await table.getFieldList();
        const fallbackFields: FieldMeta[] = await Promise.all(fieldList.map(async (field: any) => ({
          id: field.id,
          name: await field.getName(),
          type: await field.getType() as unknown as FieldType,
          selected: false,
        })));

        return fallbackFields;
      } catch (fieldListError) {
        console.error('[bitableService] getFieldListFromTable 两种读取均失败:', {
          debugLabel,
          metaError,
          fieldListError,
        });
        return [];
      }
    }
  }

  /**
   * 获取表格字段列表
   */
  async getFieldList(tableId: string): Promise<FieldMeta[]> {
    try {
      const table = await bitable.base.getTableById(tableId);

      try {
        const fieldMetaList = await table.getFieldMetaList();

        return fieldMetaList.map(field => ({
          id: field.id,
          name: field.name,
          type: field.type as unknown as FieldType,
          selected: false,
        }));
      } catch (metaError) {
        console.warn('[bitableService] getFieldMetaList 失败，回退 getFieldList:', metaError);
        try {
          const fieldList = await table.getFieldList();
          const fallbackFields = await Promise.all(fieldList.map(async (field) => ({
            id: field.id,
            name: await field.getName(),
            type: await field.getType() as unknown as FieldType,
            selected: false,
          })));

          return fallbackFields;
        } catch (fieldListError) {
          console.warn('[bitableService] table.getFieldList 失败，回退已知字段探测:', fieldListError);
          const knownFields = await this.getKnownFieldsByName(tableId);
          if (knownFields.length > 0) {
            return knownFields;
          }
          throw fieldListError;
        }
      }
    } catch (error) {
      console.error('获取字段列表失败:', error);
      return [];
    }
  }

  private async getKnownFieldsByName(tableId: string): Promise<FieldMeta[]> {
    const table = await bitable.base.getTableById(tableId);
    const resolvedFields: FieldMeta[] = [];

    for (const fieldName of KNOWN_FIELD_NAMES) {
      try {
        const field = await table.getField(fieldName);
        const resolvedName = await field.getName();

        if (resolvedFields.some(existingField => existingField.id === field.id)) {
          continue;
        }

        resolvedFields.push({
          id: field.id,
          name: resolvedName,
          type: await field.getType() as unknown as FieldType,
          selected: false,
        });
      } catch {
        // ignore missing known fields
      }
    }

    return resolvedFields;
  }

  /**
   * 获取单个单元格的值
   */
  async getCellValue(tableId: string, fieldId: string, recordId: string): Promise<string> {
    try {
      const table = await bitable.base.getTableById(tableId);
      const value = await table.getCellString(fieldId, recordId);
      return value || '';
    } catch (error) {
      console.error('[bitableService] 获取单元格值失败:', error);
      return '';
    }
  }

  /**
   * 【核心】按流水号查询所有相关记录
   * 返回同一流水号下的所有记录数据
   */
  async getRecordsBySerialNo(
    tableId: string,
    serialNo: string,
    fieldIds: string[],
    knownFields?: FieldMeta[]
  ): Promise<RecordData[]> {
    try {
      const table = await bitable.base.getTableById(tableId);
      const availableFields = knownFields && knownFields.length > 0
        ? knownFields
        : await this.getFieldList(tableId);

      // 找到流水号字段
      const serialField = findSerialFieldInList(availableFields);
      if (!serialField) {
        console.error('[bitableService] 未找到流水号字段:', {
          tableId,
          serialNo,
          availableFieldCount: availableFields.length,
          availableFieldNames: availableFields.map(field => field.name),
        });
        return [];
      }

      // 分页查询所有记录，筛选匹配流水号的
      const matchingRecords: RecordData[] = [];
      let pageToken: string | undefined;

      do {
        const response = await table.getRecordsByPage({
          pageSize: 200,
          pageToken: pageToken ? Number(pageToken) : undefined,
          stringValue: true,
        });

        for (const rec of response.records) {
          const serialVal = rec.fields[serialField.id];
          const serialStr = Array.isArray(serialVal)
            ? (serialVal as any[]).map(v => String(v ?? '')).join('\n')
            : String(serialVal ?? '');

          // 精确匹配流水号
          if (serialStr.trim() === serialNo.trim()) {
            const fields: { fieldId: string; fieldName: string; value: string }[] = [];
            for (const fieldId of fieldIds) {
              const fieldMeta = availableFields.find(f => f.id === fieldId);
              const cellVal = rec.fields[fieldId];
              const cellStr = Array.isArray(cellVal)
                ? (cellVal as any[]).map(v => String(v ?? '')).join('\n')
                : String(cellVal ?? '');
              fields.push({
                fieldId,
                fieldName: fieldMeta?.name || '',
                value: cellStr,
              });
            }
            matchingRecords.push({ recordId: rec.recordId, fields });
          }
        }

        pageToken = response.hasMore ? (response.pageToken as string | undefined) : undefined;
      } while (pageToken);

      return matchingRecords;
    } catch (error) {
      console.error('[bitableService] 按流水号查询记录失败:', error);
      return [];
    }
  }

  /**
   * 解析数值字符串，移除货币符号和千分位逗号
   */
  private parseNumeric(value: string): number {
    if (!value) return 0;
    const cleaned = value.replace(/[$,]/g, '').trim();
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
  }

  /**
   * 【核心】聚合多行记录为一个订单对象
   */
  aggregateOrder(records: RecordData[], options: AggregateOrderOptions = {}): AggregatedOrder {
    if (records.length === 0) {
      return {
        serialNo: '',
        header: { serialNo: '', poNumber: '', billTo: '', shipTo: '' },
        items: [],
        subtotal: '',
        shippingCost: '',
        total: '',
        sourceRecordIds: [],
      };
    }

    // Invoice 展示用聚合：跳过 Void 行；全量聚合（不传 excludeVoid）保留所有行
    const includedRecords = options.excludeVoid
      ? records.filter(record => this.readRecordTag(record, options.tagFieldId) !== 'Void')
      : records;

    const conflicts: FieldConflict[] = [];
    const header: OrderHeader = { serialNo: '', poNumber: '', billTo: '', shipTo: '' };
    const items: OrderItem[] = [];
    const headerFields: Record<string, string[]> = {};

    for (const record of includedRecords) {
      const item: OrderItem = {
        product: '',
        qty: '',
        unitPrice: '',
        amount: '',
        description: '',
        tag: this.readRecordTag(record, options.tagFieldId),
      };

      for (const field of record.fields) {
        const value = field.value.trim();

        // Tag 是行级字段，不进入订单头，也不触发字段冲突
        if (this.isTagField(field, options.tagFieldId)) {
          continue;
        }

        if (this.isItemField(field.fieldName)) {
          const fieldName = field.fieldName.toLowerCase().replace(/\s+/g, '');
          if (fieldName === 'products') item.product = value;
          else if (fieldName === 'qty') item.qty = value;
          else if (fieldName === 'unitprice') item.unitPrice = value;
          // Amount 不直接从表格读取，由 qty × unitPrice 计算
          else if (fieldName.includes('description') || fieldName.includes('颜色')) item.description = value;
        } else {
          if (!headerFields[field.fieldName]) {
            headerFields[field.fieldName] = [];
          }
          if (value) {
            headerFields[field.fieldName].push(value);
          }
        }
      }

      // 根据 QTY 和 UNIT PRICE 计算 Amount
      const hasQty = item.qty.trim() !== '';
      const hasUnitPrice = item.unitPrice.trim() !== '';
      if (hasQty || hasUnitPrice) {
        const qtyNum = this.parseNumeric(item.qty);
        const unitPriceNum = this.parseNumeric(item.unitPrice);
        item.amount = '$' + (qtyNum * unitPriceNum).toFixed(2);
      }

      if (item.product || item.qty || item.unitPrice) {
        items.push(item);
      }
    }

    for (const [fieldName, values] of Object.entries(headerFields)) {
      const uniqueValues = [...new Set(values)];
      if (uniqueValues.length === 1) {
        this.setHeaderField(header, fieldName, uniqueValues[0]);
      } else if (uniqueValues.length > 1) {
        conflicts.push({
          fieldName,
          values: uniqueValues,
          usedValue: uniqueValues[0],
          otherValues: uniqueValues.slice(1),
        });
        this.setHeaderField(header, fieldName, uniqueValues[0]);
      }
    }

    // 基于计算后的 item.amount 求和得到 subtotal（不再信任表格中的公式字段）
    let subtotal = 0;
    for (const item of items) {
      subtotal += this.parseNumeric(item.amount);
    }

    // 读取 shippingCost，同样清理货币符号
    let shippingCost = '';
    for (const record of includedRecords) {
      for (const field of record.fields) {
        const fn = field.fieldName.toLowerCase().replace(/\s+/g, '');
        if (fn === 'shippingcost' || fn === 'shipping') shippingCost = field.value;
      }
    }

    // Total = subtotal + shippingCost
    const shippingNum = this.parseNumeric(shippingCost);
    const finalTotal = (subtotal + shippingNum).toFixed(2);

    return {
      serialNo: header.serialNo,
      header,
      items,
      subtotal: '$' + subtotal.toFixed(2),
      shippingCost: shippingCost.startsWith('$') ? shippingCost : shippingCost ? '$' + this.parseNumeric(shippingCost).toFixed(2) : '',
      total: '$' + finalTotal,
      sourceRecordIds: includedRecords.map(r => r.recordId),
      conflicts: conflicts.length > 0 ? conflicts : undefined,
    };
  }

  /**
   * 读取一行的 Tag（按字段 id 或列名 Tag 识别）
   */
  private readRecordTag(record: RecordData, tagFieldId?: string): InvoiceTag | null {
    const field = record.fields.find(f =>
      (!!tagFieldId && f.fieldId === tagFieldId) || matchesTagFieldName(f.fieldName)
    );

    return parseInvoiceTag(field?.value);
  }

  /**
   * 判断字段是否为本行的 Tag 列
   */
  private isTagField(
    field: { fieldId: string; fieldName: string },
    tagFieldId?: string
  ): boolean {
    return (!!tagFieldId && field.fieldId === tagFieldId)
      || matchesTagFieldName(field.fieldName);
  }

  /**
   * 判断字段是否为商品级字段
   */
  private isItemField(fieldName: string): boolean {
    const normalized = fieldName.toLowerCase().replace(/\s+/g, '');
    return ITEM_FIELDS.some(f => f.toLowerCase().replace(/\s+/g, '') === normalized);
  }

  /**
   * 设置订单头字段
   */
  private setHeaderField(header: OrderHeader, fieldName: string, value: string): void {
    const normalized = fieldName.toLowerCase().replace(/\s+/g, '');
    if (matchesSerialFieldName(fieldName)) {
      header.serialNo = value;
    } else if (normalized === 'ponumber' || normalized === 'po') {
      header.poNumber = value;
    } else if (normalized === 'billto') {
      header.billTo = value;
    } else if (normalized === 'shipto') {
      header.shipTo = value;
    } else {
      header[fieldName] = value;
    }
  }

  /**
   * 获取字段在所有记录中的值
   */
  async getAllFieldValues(tableId: string, fieldId: string): Promise<string[]> {
    try {
      const table = await bitable.base.getTableById(tableId);
      const values: string[] = [];
      let pageToken: string | undefined;

      do {
        const response = await table.getRecordsByPage({
          pageSize: 200,
          pageToken: pageToken ? Number(pageToken) : undefined,
          stringValue: true,
        });

        for (const rec of response.records) {
          const cellVal = rec.fields[fieldId];
          const cellStr = Array.isArray(cellVal)
            ? (cellVal as any[]).map(v => String(v ?? '')).join('')
            : String(cellVal ?? '');
          if (cellStr.trim()) {
            values.push(cellStr.trim());
          }
        }

        pageToken = response.hasMore ? (response.pageToken as string | undefined) : undefined;
      } while (pageToken);

      return values;
    } catch (error) {
      console.error('[bitableService] 获取字段所有值失败:', error);
      return [];
    }
  }

  /**
   * 设置单元格值
   */
  async setCellValue(tableId: string, fieldId: string, recordId: string, value: string | number | boolean | null): Promise<void> {
    try {
      const table = await bitable.base.getTableById(tableId);
      const success = await table.setCellValue(fieldId, recordId, value as any);

      if (success === false) {
        throw new Error(`setCellValue 返回 false: fieldId=${fieldId}, recordId=${recordId}`);
      }
    } catch (error) {
      console.error('[bitableService] 设置单元格值失败:', error);
      throw error;
    }
  }

}

export const bitableService = new BitableService();
