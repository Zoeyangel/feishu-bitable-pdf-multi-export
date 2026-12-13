/**
 * 水印：单条 45° 斜带，黑体、全大写、只出现一次。
 * 渲染参数与 mock/watermark-a.png 保持一致，由 html2canvas 一起截图。
 */
export const buildWatermarkHTML = (text: string): string => `
  <div style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;">
    <div style="position:absolute;left:50%;top:50%;width:1400px;height:160px;line-height:160px;margin-left:-700px;margin-top:-80px;text-align:center;white-space:nowrap;font-family:SimHei,'Heiti SC','Microsoft YaHei',sans-serif;font-weight:bold;font-size:90pt;color:rgba(104,104,104,0.32);transform:rotate(-45deg);">${text.toUpperCase()}</div>
  </div>
`;
