import { describe, expect, it } from 'vitest';
import { buildWatermarkHTML } from './watermark';

describe('buildWatermarkHTML', () => {
  it('renders the tag once, in uppercase', () => {
    const html = buildWatermarkHTML('Revised');

    expect(html.match(/REVISED/g)).toHaveLength(1);
    expect(html).not.toContain('Revised');
  });

  it('uppercases Refund as well', () => {
    const html = buildWatermarkHTML('Refund');

    expect(html.match(/REFUND/g)).toHaveLength(1);
  });

  it('uses the large bold SimHei styling on a single diagonal band', () => {
    const html = buildWatermarkHTML('Refund');

    expect(html).toContain('rotate(-45deg)');
    expect(html).toContain('SimHei');
    expect(html).toContain('font-size:90pt');
    expect(html).toContain('font-weight:bold');
    expect(html).toContain('rgba(104,104,104,0.32)');
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('position:absolute');
  });
});
