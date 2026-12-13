# feishu-bitable-pdf-multi-export

一个用于飞书多维表格的 PDF 导出插件，支持将选中记录导出为 PDF 文件。

## 功能特性

- **字段选择**：自由选择需要导出的字段
- **多模板支持**：默认模板和 Invoice 发票模板
- **实时预览**：导出前预览 PDF 效果
- **Invoice 编号自动生成**：自动查找最大 AG-XXX 编号并 +1
- **数据回填**：导出后自动回填 PI号 到多维表格
- **Tag 发票分类**：按 Revised / Refund / Void 追加 PI号 后缀、隐藏 Void 行并叠加水印

## 在飞书多维表格中使用

访问地址：
```
https://zoeyangel.github.io/feishu-bitable-pdf-export/
```

在飞书多维表格中：
1. 选中一行记录
2. 点击右上角「Base Extensions」
3. 点击「+ Add Script」
4. 输入上面的地址
5. 确认即可使用

## 开发

### 安装依赖

```bash
npm install
```

### 本地开发

```bash
npm run dev
```

### 构建

```bash
npm run build
```

### 测试

```bash
npm test
```

覆盖 Tag/创建日期解析、Void 过滤、最新 Tag 裁决、后缀/文件名、水印 HTML、Invoice/默认模板以及完整的导出数据流。

## 部署到 GitHub Pages

项目已配置 GitHub Actions 自动部署，推送代码后会自动构建并部署到 GitHub Pages。

访问地址：https://zoeyangel.github.io/feishu-bitable-pdf-export/

## 使用方法

1. 在多维表格中选中一行记录
2. 选择需要导出的字段
3. 选择模板（默认/Invoice）
4. 点击「预览PDF」或「下载PDF」

## Invoice 模板

Invoice 模板会自动：
- 查找表格中 PI号 字段的最大编号
- 生成下一个编号（AG-XXX 格式）
- 导出后回填 PI号 到当前记录（只写空单元格，只写基础号）

## Tag 发票分类

底表新增单选列 `Tag`，值为 `Revised` / `Refund` / `Void`。插件只读 Tag，不修改 Tag；同时读取 `创建日期` 列，用于在 Revised 和 Refund 并存时确定后缀。

| 场景 | 显示号 / 文件名 | 水印 | Invoice PDF 行 |
| --- | --- | --- | --- |
| 无 Tag | AG-NNN | 无 | 全部行 |
| Revised | AG-NNN_Revised | REVISED | 全部非 Void 行 |
| Refund | AG-NNN_Refund | REFUND | 全部非 Void 行 |
| 原行 Void + 新行 Revised | AG-NNN_Revised | REVISED | 仅新行 |
| Revised + Refund 并存 | 由创建日期最新的非 Void 行决定 | 同最新 Tag（全大写） | 全部非 Void 行，金额不变 |

规则：

- **后缀只用于导出**：表格里的 PI号 始终是基础号（如 `AG-1794`），`_Revised` / `_Refund` 只出现在 PDF 的 Invoice number、文件名和默认模板的 PI号 行。
- **后缀由非 Void 行决定**：Void 行不参与后缀和日期比较，也不显示在 Invoice PDF 里；默认模板仍列出全部行。Revised 与 Refund 并存时，由 `创建日期` 最新的非 Void 行决定后缀；最新行无 Tag 则无后缀、无水印。
- **表头不随 Void 消失**：Void 只隐藏商品行。PO number、Bill To、Ship To 等订单级表头不会因为只出现在 Void 行而被清空；非 Void 行有该字段时优先用新值。
- **首次创建也按 Tag 加后缀**：没有历史 PI号 时先生成 `AG-NNN`，再按 Tag 拼后缀；回填仍只写 `AG-NNN`。
- **回填**：新行 PI 为空时写入该流水号的历史基础号；PI日期 为空时写当天；已有值不覆盖。
- **退款**：把已有行的 Tag 改成 Refund 即可，行内容和金额不变，只多 `_Refund` 后缀和文件名。
- **默认模板**：PI号 行显示带后缀的显示号，不单独打印 Tag，不加水印，不参与下面的校验。
- **校验（仅 Invoice）**：全部行 Void、最新创建日期并列且 Tag 不同、非 Void 行创建日期为空或不可解析、缺少 `创建日期` 列、同一流水号出现多个 PI号 → 显示红色错误并禁用预览/下载。Tag 列缺失时降级为普通发票并提示。

## 技术栈

- Vue 3 + TypeScript
- @lark-base-open/js-sdk（飞书多维表格 SDK）
- jsPDF + html2canvas（PDF 生成）

## 许可证

MIT