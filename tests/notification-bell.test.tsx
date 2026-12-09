import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let ruta = '/panel';
vi.mock('next/navigation', () => ({ usePathname: () => ruta }));
// El desplegable (5.19) pide los avisos con una acción del servidor: aquí no se llama.
vi.mock('@/app/panel/avisos/actions', () => ({ avisosDeLaCampanaAction: vi.fn(), openNotificationAction: vi.fn(), markAllReadAction: vi.fn() }));

const { CAMPANA, NotificationBell, nombreCampana } = await import('@/components/shell/notification-bell');

describe('La campana del panel (.c-ib.c-camp)', () => {
  it('dice cuántos avisos hay sin leer', () => {
    expect(nombreCampana(0)).toBe('Avisos, ninguno nuevo');
    expect(nombreCampana(2)).toBe('Avisos, 2 sin leer');
  });
  it('es una liga a Avisos de 44, blanca con la sombra de tarjeta, que se hunde al apretarla', () => {
    const html = renderToStaticMarkup(<NotificationBell count={2} />);
    expect(html).toContain('href="/panel/avisos"');
    expect(html).toContain('aria-label="Avisos, 2 sin leer"');
    for (const c of ['size-11', 'rounded-full', 'bg-surface', 'shadow-card', 'lg:hover:text-em', 'motion-safe:active:scale-[.94]']) {
      expect(CAMPANA.split(' ')).toContain(c);
    }
  });
  it('el ícono de 22 se mece desde arriba; el número de 18 en tierra, arriba a la derecha', () => {
    const html = renderToStaticMarkup(<NotificationBell count={2} />);
    expect(html).toContain('origin-[50%_10%]');
    expect(html).toContain('size-[1.375rem]');
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*h-\[1\.125rem\][^"]*bg-em[^"]*">2<\/span>/);
  });
  it('con cero, sin número; con más de nueve, «9+»', () => {
    expect(renderToStaticMarkup(<NotificationBell count={0} />)).not.toContain('bg-em');
    expect(renderToStaticMarkup(<NotificationBell count={12} />)).toContain('>9+</span>');
  });
  it('en Avisos se marca como la página actual', () => {
    expect(renderToStaticMarkup(<NotificationBell count={0} />)).not.toContain('aria-current');
    ruta = '/panel/avisos';
    expect(renderToStaticMarkup(<NotificationBell count={0} />)).toContain('aria-current="page"');
  });
  it('en computadora (`despliega`) es un botón que abre los avisos debajo, no una liga, y no marca la página actual (D-55)', () => {
    ruta = '/panel/avisos';
    const html = renderToStaticMarkup(<NotificationBell count={2} modo="despliega" />);
    expect(html).toMatch(/^<button/);
    expect(html).not.toContain('href=');
    expect(html).not.toContain('aria-current');
    expect(html).toContain('aria-label="Avisos, 2 sin leer"');
    expect(html).toContain('aria-expanded="false"');
    for (const c of CAMPANA.split(' ')) expect(html).toContain(c);
  });
});
