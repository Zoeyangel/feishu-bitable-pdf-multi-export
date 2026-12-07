import { describe, expect, it } from 'vitest';
import { buildWatermarkHTML } from './watermark';

describe('buildWatermarkHTML', () => {
  it('repeats the tag three times across the diagonal band', () => {
    const html = buildWatermarkHTML('Revised');

    expect(html.match(/Revised/g)).toHaveLength(3);
  });

  it('uses the sample-A watermark styling', () => {
    const html = buildWatermarkHTML('Refund');

    expect(html).toContain('rotate(-45deg)');
    expect(html).toContain('rgba(104,104,104,0.32)');
    expect(html).toContain('font-size:40pt');
    expect(html).toContain('font-weight:bold');
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('position:absolute');
  });
});
