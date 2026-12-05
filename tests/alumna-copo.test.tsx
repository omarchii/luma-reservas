import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Copo, COPO_D } from '@/components/alumna/copo';

describe('el copo (H16)', () => {
  it('es el trazo del diseño, en un svg de 24 como lucide', () => {
    const html = renderToStaticMarkup(<Copo aria-hidden className="size-4" strokeWidth={1.7} />);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain(`d="${COPO_D}"`);
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.7"');
    expect(html).toContain('size-4');
  });

  it('seis brazos: tres rectas que cruzan el centro', () => {
    expect(COPO_D.startsWith('M12 2v20')).toBe(true);
    expect(COPO_D).toContain('M20.66 7 3.34 17');
    expect(COPO_D).toContain('M3.34 7l17.32 10');
  });
});
