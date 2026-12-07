/**
 * 方案 A 水印：单条 45° 斜带，标签重复 3 次。
 * 渲染参数与 mock/watermark-a.png 保持一致，由 html2canvas 一起截图。
 */
export const buildWatermarkHTML = (text: string): string => `
  <div style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;">
    <div style="position:absolute;left:50%;top:50%;width:1000px;height:120px;line-height:120px;margin-left:-500px;margin-top:-60px;text-align:center;white-space:nowrap;font-family:Arial,'Helvetica Neue',Helvetica,sans-serif;font-weight:bold;font-size:40pt;color:rgba(104,104,104,0.32);transform:rotate(-45deg);">${[text, text, text].join('        ')}</div>
  </div>
`;
