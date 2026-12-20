import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LecturaCobroEnLinea } from '@/lib/compra/ajuste-cobro';
import type { LecturaPoliticas } from '@/lib/equipo/politicas';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/app/panel/ajustes/actions', () => ({ cambiarReglaAction: vi.fn(), vistaPreviaReglaAction: vi.fn(), avisarCambioReglaAction: vi.fn() }));
vi.mock('@/app/panel/ajustes/politicas/actions-cobro', () => ({ cambiarCobroEnLineaAction: vi.fn(), guardarMinutosApartadoAction: vi.fn(), cobroEnLineaAction: vi.fn() }));
const { PoliticasVista } = await import('@/app/panel/ajustes/politicas/politicas-vista');

/*
 * H9 (dibujo aprobado el 2026-12-20, 1797790293-4a3b; `p16cob`): el grupo «Cobro en línea» en Políticas, primero y abierto
 * al llegar en celular; sus cuatro renglones y sus estados. Las hojas viven en un portal (no salen aquí): sus textos y
 * cuentas se prueban en tests/ajustes-cobro-en-linea.test.ts.
 */

const politicas: LecturaPoliticas = {
  puedeCambiar: true,
  grupos: [{ id: 'cancelar', titulo: 'Cancelar', reglas: [{ clave: 'cancelarHoras', titulo: 'Cancela sin perder su clase', tipo: 'numero', unidad: 'horas', min: 0, max: 72, valor: 6, marca: 'm', conFecha: true, programado: null }] }],
};
const listo: LecturaCobroEnLinea = { activo: false, formas: ['tarjeta'], ofrece: ['tarjeta'], minutosCobro: 30, minutosApartado: 10, motivo: null, puedeCambiar: true };
const pinta = (cobro: Partial<LecturaCobroEnLinea> = {}, puedeCambiar = true) =>
  renderToStaticMarkup(<PoliticasVista lectura={{ ...politicas, puedeCambiar }} cobro={{ ...listo, ...cobro, puedeCambiar }} conTerminos={false} />);
/** El pedazo del grupo «Cobro en línea» (hasta el siguiente grupo). */
const grupo = (html: string) => html.slice(html.indexOf('Cobro en línea'), html.indexOf('>Cancelar<'));

describe('«Cobro en línea» en Políticas (H9)', () => {
  it('va primero, con su tarjeta, y es el que abre al llegar en celular', () => {
    const html = pinta();
    expect(html.indexOf('Cobro en línea')).toBeGreaterThanOrEqual(0);
    expect(html.indexOf('Cobro en línea')).toBeLessThan(html.indexOf('>Cancelar<'));
    expect(html).toMatch(/aria-controls="reglas-cob"[^>]*aria-expanded="true"|aria-expanded="true"[^>]*aria-controls="reglas-cob"/);
    expect(html).toMatch(/aria-controls="reglas-cancelar"[^>]*aria-expanded="false"|aria-expanded="false"[^>]*aria-controls="reglas-cancelar"/);
  });

  it('los cuatro renglones con sus valores; apagado y listo para encender, sin motivo', () => {
    const g = grupo(pinta());
    for (const t of ['Cobrar en línea', 'Formas de pago', 'Tarjeta', 'Tiempo para pagar', '30 min', 'Tiempo del lugar apartado', '10 min']) expect(g).toContain(t);
    expect(g).toMatch(/role="switch"[^>]*aria-checked="false"|aria-checked="false"[^>]*role="switch"/);
    expect(g).not.toContain('aria-readonly');
    expect(g).not.toContain('Avísale a Soporte');
  });

  it('con una sola forma que ofrecer, «Formas de pago» no se toca; los minutos sí', () => {
    const g = grupo(pinta());
    expect(g).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*Formas de pago/);
    expect(g).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Tiempo para pagar/);
    expect(g).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Tiempo del lugar apartado/);
    expect(grupo(pinta({ ofrece: ['tarjeta', 'apple_pay'], formas: ['tarjeta', 'apple_pay'] }))).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Formas de pago(?:(?!<\/button>).)*Tarjeta y Apple Pay/);
  });

  it('los cuatro motivos, bajo «Cobrar en línea», con el interruptor sin tocar', () => {
    const casos: [LecturaCobroEnLinea['motivo'], string][] = [
      ['sin_pasarela', 'Falta conectar la cuenta de Conekta. Avísale a Soporte.'],
      ['llaves_de_prueba', 'Conekta está en modo de prueba. Avísale a Soporte.'],
      ['sin_formas', 'Elige primero una forma de pago.'],
      ['minutos', 'El lugar apartado no puede durar más que el pago.'],
    ];
    for (const [motivo, texto] of casos) {
      const g = grupo(pinta({ motivo, ...(motivo === 'sin_formas' ? { formas: [] } : {}) }));
      expect(g, String(motivo)).toContain(texto);
      expect(g).toContain('aria-readonly="true"');
      expect(g).toContain('aria-describedby="cobro-motivo"');
    }
    // Sin ninguna elegida, «Formas de pago» dice «Ninguna» y se toca para elegir.
    expect(grupo(pinta({ motivo: 'sin_formas', formas: [] }))).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Formas de pago(?:(?!<\/button>).)*Ninguna/);
  });

  it('encendido: el interruptor prendido y se puede tocar (para apagar), sin motivo aunque la pasarela ya no pase', () => {
    const g = grupo(pinta({ activo: true, motivo: 'llaves_de_prueba' }));
    expect(g).toMatch(/role="switch"[^>]*aria-checked="true"|aria-checked="true"[^>]*role="switch"/);
    expect(g).not.toContain('aria-readonly');
    expect(g).not.toContain('modo de prueba');
  });

  it('Recepción: «Solo Gerencia las cambia.», sin flechas ni botones, sin motivo y el interruptor sin tocar ni candado', () => {
    const html = pinta({ motivo: 'sin_pasarela', ofrece: ['tarjeta', 'apple_pay'] }, false);
    expect(html).toContain('Solo Gerencia las cambia.');
    const g = grupo(html);
    expect(g).not.toContain('Avísale a Soporte');
    expect(g).not.toMatch(/<button(?![^>]*role="switch")[^>]*>(?:(?!<\/button>).)*(Formas de pago|Tiempo para pagar|Tiempo del lugar apartado)/);
    // Sin tocar como en el dibujo (`sw(…, no)`, p3-linea.js:38): a .45 y sin el candado de `ui/switch` apagado.
    expect(g).toContain('aria-readonly="true"');
    expect(g).toContain('opacity-45');
    expect(g).not.toMatch(/lucide-lock/);
  });

  it('Recepción: ningún interruptor de Políticas lleva candado, como el dibujo (decidido el 2026-12-20); a .45 y sin tocar', () => {
    const conInterruptor: LecturaPoliticas = {
      puedeCambiar: false,
      grupos: [{ id: 'espera', titulo: 'Lista de espera', reglas: [{ clave: 'esperaLugar', titulo: 'Enseñarle su lugar en la fila', tipo: 'interruptor', valor: true, marca: 'm' }] }],
    };
    const html = renderToStaticMarkup(<PoliticasVista lectura={conInterruptor} cobro={{ ...listo, puedeCambiar: false }} conTerminos={false} />);
    // El único candado, el de «Solo Gerencia las cambia.» (b3-solo).
    expect(html.match(/lucide-lock/g)).toHaveLength(1);
    const interruptor = (h: string) => h.match(/<span[^>]*role="switch"[^>]*aria-label="Enseñarle su lugar en la fila"[^>]*>/)?.[0] ?? '';
    const sw = interruptor(html);
    expect(sw).toContain('aria-readonly="true"');
    expect(sw).toContain('cursor-default opacity-45');
    expect(sw).not.toMatch(/\sdisabled/);
    // Gerencia: se toca.
    const ger = renderToStaticMarkup(<PoliticasVista lectura={{ ...conInterruptor, puedeCambiar: true }} cobro={listo} conTerminos={false} />);
    expect(interruptor(ger)).toContain('role="switch"');
    expect(interruptor(ger)).not.toContain('aria-readonly');
    expect(interruptor(ger)).not.toContain('cursor-default');
  });
});
