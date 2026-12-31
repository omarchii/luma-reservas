import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/action-result';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import type { CosaDeLaVista } from '@/lib/panel/por-revisar/vista';

/*
 * «Ya se devolvió» en «Por revisar» (dibujo aprobado el 2026-12-22, 1797934498-7a96; DIBUJO-v). Como en
 * `por-revisar-vista.test.tsx`, sin DOM: se pinta lo que se ve en cada estado y se prueba la función que llama «Sí, anotarlo».
 */

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }), usePathname: () => '/panel/por-revisar' }));
vi.mock('@/app/panel/por-revisar/actions', () => ({ yaLoReviseAccion: vi.fn(), anotarDevueltoAccion: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
vi.mock('@/components/publish/publish-provider', () => ({ usePublish: () => ({ view: {}, openReview: () => {} }) }));
vi.mock('@/app/panel/inicio/actions', () => ({ enteradaAction: vi.fn(), noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));
/** Lo último que la hoja le pasó a `HojaD33`, para tocar «cerrar» sin navegador. */
const hojas = vi.hoisted(() => ({ cerrar: null as null | ((o: boolean) => void) }));
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return {
    ...d33,
    HojaD33: ({ open, onOpenChange, titulo, icono, sinSalida, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) => {
      if (open) hojas.cerrar = onOpenChange;
      return open ? (
        <section data-hoja="">
          {icono}
          <h2 data-sin-salida={sinSalida || undefined}>{titulo}</h2>
          <d33.CuerpoHojaD33 {...cuerpo} />
        </section>
      ) : null;
    },
  };
});

vi.mock('@/app/panel/muestrario/datos', () => ({ puertaDelMuestrario: async () => {} }));

const { VistaPorRevisar } = await import('@/app/panel/por-revisar/vista');
const { HojaYaSeDevolvio } = await import('@/app/panel/por-revisar/hoja-ya-se-devolvio');
const { anotarDevuelto, delMismoPago, trasPreguntar } = await import('@/app/panel/por-revisar/logica-devuelto');

const html = (e: ReactElement) => renderToStaticMarkup(e);
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replaceAll('&nbsp;', ' ').replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim();
const hojaDe = (h: string) => /<section data-hoja="">[\s\S]*<\/section>/.exec(h)?.[0] ?? '';

const deMas: CosaDeLaVista = {
  id: 'c1', que: 'Mariana pagó una compra que ya se había cerrado.', alumna: { id: 'al-1', nombre: 'Mariana Ortiz' }, montoCents: 210_000, cuando: 'Ayer, 7:42 PM',
  estado: { icono: 'banknote', frase: 'Sobran $2,100. No se han devuelto.' }, ventaId: 'v1', conRecibo: false, pagoPorAnotar: 'p1',
};
const aviso: CosaDeLaVista = {
  ...deMas, id: 'c2', que: 'Se devolvió dinero desde Conekta.', cuando: 'Hoy, 8:20 AM', estado: { icono: 'banknote', frase: 'Ya salió de la cuenta. No está anotado en su venta.' },
};
const otroPago: CosaDeLaVista = { ...deMas, id: 'c3', pagoPorAnotar: 'p2' };
const normal: CosaDeLaVista = { ...deMas, id: 'c4', pagoPorAnotar: null };

const vista = (p: Partial<Parameters<typeof VistaPorRevisar>[0]> = {}) => html(<VistaPorRevisar cosas={[deMas, aviso]} revisadas={[]} ver="porrevisar" puedeRevisar {...p} />);

describe('la tarjeta', () => {
  it('«Ya lo revisé» y, a su derecha, «Ya se devolvió», en las dos tarjetas del pago', () => {
    const h = vista();
    expect(h.match(/>Ya se devolvió</g)?.length).toBe(2);
    expect(texto(h)).toContain('Ver su ficha Ya lo revisé Ya se devolvió');
    expect(h.match(/aria-haspopup="dialog"/g)?.length).toBe(4);
  });
  it('la que no se puede anotar lleva solo «Ya lo revisé»', () => {
    const h = vista({ cosas: [normal] });
    expect(h).toContain('>Ya lo revisé<');
    expect(h).not.toContain('Ya se devolvió');
  });
  it('sin `caja.reembolsar` no sale ninguna de las dos acciones, ni la hoja; las ligas se quedan', () => {
    const h = vista({ puedeRevisar: false, devueltoInicial: { id: 'c1' } });
    expect(h).not.toContain('Ya se devolvió');
    expect(h).not.toContain('Ya lo revisé');
    expect(h).not.toContain('data-hoja');
    expect(h).toContain('Ver su ficha');
  });
  it('se abre desde la que se tocó: la hoja repite su renglón', () => {
    expect(texto(hojaDe(vista({ devueltoInicial: { id: 'c2' } })))).toContain('¿Ya se devolvió en Conekta? M Mariana Ortiz $2,100 Hoy, 8:20 AM');
  });
});

describe('la hoja', () => {
  const hoja = (inicial: Parameters<typeof HojaYaSeDevolvio>[0]['inicial'] = {}, alCerrar = () => {}) =>
    html(<HojaYaSeDevolvio abierta cosa={deMas} vez={0} inicial={inicial} alCerrar={alCerrar} alQuitar={() => {}} />);

  it('como abre: la pregunta, de quién y cuánto, el renglón de apoyo y sus dos botones; con la libreta y sin ✕', () => {
    const h = hoja();
    expect(texto(h)).toBe('¿Ya se devolvió en Conekta? M Mariana Ortiz $2,100 Ayer, 7:42 PM Aquí solo se anota. El dinero no se mueve. Sí, anotarlo No, todavía no');
    expect(h).toContain('lucide-notebook-pen');
    expect(h).toContain('lucide-info');
    expect(h).not.toContain('data-sin-salida');
  });

  it('mientras pregunta: un solo botón apagado con su aro; ni ✕, ni «No…», ni se cierra al tocar afuera', () => {
    const alCerrar = vi.fn();
    const h = hoja({ guardando: true }, alCerrar);
    expect(h.match(/<button/g)?.length).toBe(1);
    expect(texto(h)).toContain('Preguntando a Conekta…');
    expect(h).toMatch(/aria-busy="true"/);
    expect(h).not.toContain('data-sin-salida');
    expect(h).not.toContain('No, todavía no');
    hojas.cerrar?.(false);
    expect(alCerrar).not.toHaveBeenCalled();
  });

  it('sin preguntar, sí se cierra al tocar afuera', () => {
    const alCerrar = vi.fn();
    hoja({}, alCerrar);
    hojas.cerrar?.(false);
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it('con error: toma el lugar del renglón de apoyo y se quedan los dos botones', () => {
    const h = hoja({ error: 'Conekta no contestó y no se anotó nada. Intenta de nuevo.' });
    expect(texto(h)).toContain('Conekta no contestó y no se anotó nada. Intenta de nuevo. Sí, anotarlo No, todavía no');
    expect(h).not.toContain('Aquí solo se anota');
    expect(h).toContain('role="alert"');
  });

  it('otra persona ya la revisó: su frase y solo «Entendido», sin ✕', () => {
    const h = hoja({ error: 'Paulina ya lo revisó.', choque: true });
    expect(texto(h)).toContain('Paulina ya lo revisó. Entendido');
    expect(h.match(/<button/g)?.length).toBe(1);
    expect(h).not.toContain('Aquí solo se anota');
    expect(h).not.toContain('data-sin-salida');
  });

  it('«Ya lo revisé» en estas tarjetas: cambia el ejemplo del campo; en las demás, el de siempre', () => {
    expect(vista({ hojaInicial: { id: 'c1', nota: '' } })).toContain('placeholder="Por ejemplo: se le devolvió en efectivo."');
    expect(vista({ cosas: [normal], hojaInicial: { id: 'c4', nota: '' } })).toContain('placeholder="Por ejemplo: se le devolvió desde Conekta."');
  });
});

const ok = (data: DevueltoFuera): ActionResult<DevueltoFuera> => ({ ok: true, data });
const anotado = (anotadoCents: number, faltaCents: number): ActionResult<DevueltoFuera> =>
  ok({ tipo: 'anotado', anotadoCents, devueltoCents: 210_000 - faltaCents, faltaCents, folios: anotadoCents ? ['D-0007'] : [] });

describe('qué hace la hoja con cada respuesta', () => {
  it.each<[string, ActionResult<DevueltoFuera> | null, ReturnType<typeof trasPreguntar>]>([
    ['anotado todo', anotado(210_000, 0), { tipo: 'anotado', aviso: 'Listo. La devolución ya está anotada.', cerrada: true }],
    ['ya estaba anotado', anotado(0, 0), { tipo: 'anotado', aviso: 'Listo. La devolución ya está anotada.', cerrada: true }],
    ['anotada una parte', anotado(100_000, 110_000), { tipo: 'anotado', aviso: 'Listo. La devolución ya está anotada. Sobran $1,100.', cerrada: false }],
    ['ya estaba esa parte, nada nuevo', anotado(0, 110_000), { tipo: 'anotado', aviso: 'Listo. La devolución ya está anotada. Sobran $1,100.', cerrada: false }],
    ['sin_devolver', ok({ tipo: 'sin_devolver' }), { tipo: 'error', error: 'Conekta todavía no tiene esta devolución. Revisa allá si ya se hizo.', choque: false }],
    ['pendiente', ok({ tipo: 'pendiente' }), { tipo: 'error', error: 'La devolución sigue en proceso en Conekta. Intenta más tarde.', choque: false }],
    ['sin_respuesta', ok({ tipo: 'sin_respuesta' }), { tipo: 'error', error: 'Conekta no contestó y no se anotó nada. Intenta de nuevo.', choque: false }],
    ...(['cobro', 'no_lo_dice', 'monto', 'sin_empate', 'contracargo', 'revertido', 'estado_desconocido', 'varios_cargos'] as const).map(
      (motivo): [string, ActionResult<DevueltoFuera>, ReturnType<typeof trasPreguntar>] => [
        `no_cuadra: ${motivo}`,
        ok({ tipo: 'no_cuadra', motivo }),
        { tipo: 'error', error: 'No se pudo anotar: lo que dice Conekta no cuadra con este pago. Avísale a Soporte.', choque: false },
      ],
    ),
    ['otra persona ya la revisó', { ok: false, message: 'Paulina ya lo revisó.', code: 'conflict' }, { tipo: 'error', error: 'Paulina ya lo revisó.', choque: true }],
    ['sin red', null, { tipo: 'error', error: 'No se guardó. Revisa tu internet e intenta de nuevo.', choque: false }],
    ['lo demás que diga el servidor («Ver como»)', { ok: false, message: 'Estás viendo como otra persona.' }, { tipo: 'error', error: 'Estás viendo como otra persona.', choque: false }],
  ])('%s', (_caso, r, esperado) => {
    expect(trasPreguntar(r)).toEqual(esperado);
  });
});

describe('«Sí, anotarlo»: pregunta y sigue con la respuesta', () => {
  const espias = () => ({ avisarListo: vi.fn(), alQuitar: vi.fn(), alCerrar: vi.fn(), siRedirige: vi.fn(async () => {}) });

  it('anotado todo: avisa, quita las tarjetas de ese pago y cierra', async () => {
    const e = espias();
    const accion = vi.fn(async () => anotado(210_000, 0));
    expect(await anotarDevuelto({ accion, id: 'c1', ...e })).toMatchObject({ tipo: 'anotado', cerrada: true });
    expect(accion).toHaveBeenCalledExactlyOnceWith({ id: 'c1' });
    expect(e.avisarListo).toHaveBeenCalledExactlyOnceWith('Listo. La devolución ya está anotada.');
    expect(e.alQuitar).toHaveBeenCalledExactlyOnceWith('pago');
    expect(e.alCerrar).toHaveBeenCalledTimes(1);
  });

  it('una parte: avisa y cierra, sin quitar ninguna tarjeta', async () => {
    const e = espias();
    await anotarDevuelto({ accion: async () => anotado(100_000, 110_000), id: 'c1', ...e });
    expect(e.avisarListo).toHaveBeenCalledExactlyOnceWith('Listo. La devolución ya está anotada. Sobran $1,100.');
    expect(e.alQuitar).not.toHaveBeenCalled();
    expect(e.alCerrar).toHaveBeenCalledTimes(1);
  });

  it('nada confirmado: ni avisa, ni quita, ni cierra', async () => {
    for (const data of [{ tipo: 'sin_devolver' }, { tipo: 'pendiente' }, { tipo: 'sin_respuesta' }, { tipo: 'no_cuadra', motivo: 'monto' }] as const) {
      const e = espias();
      expect(await anotarDevuelto({ accion: async () => ok(data), id: 'c1', ...e })).toMatchObject({ tipo: 'error' });
      expect(e.avisarListo).not.toHaveBeenCalled();
      expect(e.alQuitar).not.toHaveBeenCalled();
      expect(e.alCerrar).not.toHaveBeenCalled();
    }
  });

  it('otra persona ya la revisó: sale solo esa tarjeta (la otra la dice el servidor) y la hoja se queda', async () => {
    const e = espias();
    await anotarDevuelto({ accion: async () => ({ ok: false, message: 'Paulina ya lo revisó.', code: 'conflict' }), id: 'c1', ...e });
    expect(e.alQuitar).toHaveBeenCalledExactlyOnceWith('esta');
    expect(e.alCerrar).not.toHaveBeenCalled();
  });

  it('sin red: el error de siempre; la sesión vencida pasa por `siRedirige`', async () => {
    const e = espias();
    const falla = new Error('red');
    expect(await anotarDevuelto({ accion: () => Promise.reject(falla), id: 'c1', ...e })).toMatchObject({ error: 'No se guardó. Revisa tu internet e intenta de nuevo.' });
    expect(e.siRedirige).toHaveBeenCalledExactlyOnceWith(falla);
    expect(e.alQuitar).not.toHaveBeenCalled();
  });

  it('las del mismo pago: el cobro de más y su aviso; nunca las de otro pago', () => {
    expect(delMismoPago([deMas, aviso, otroPago, normal], deMas)).toEqual(['c1', 'c2']);
    expect(delMismoPago([deMas, normal], normal)).toEqual(['c4']);
  });
});

describe('la escena del dibujo en el muestrario', async () => {
  const { AHORA, escenaDevuelto } = await import('@/app/panel/muestrario/por-revisar/datos');
  const { cosasDeLaVista, revisadasDeLaVista } = await import('@/lib/panel/por-revisar/vista');
  const frases = (...a: Parameters<typeof escenaDevuelto>) => cosasDeLaVista(escenaDevuelto(...a).cosas, AHORA).map((c) => [c.alumna?.nombre, c.montoCents, c.cuando, c.estado?.frase ?? null]);

  it('solo el cobro de más', () => {
    expect(frases('una', 'cerrada', 'no')).toEqual([['Mariana Ortiz', 210_000, 'Ayer, 7:42 PM', 'Sobran $2,100. No se han devuelto.']]);
  });
  it('el cobro de más y su aviso, sin nada anotado: el cobro va sin frase de dinero y se puede anotar', () => {
    expect(frases('dos', 'cerrada', 'no')).toEqual([
      ['Mariana Ortiz', 210_000, 'Ayer, 7:42 PM', null],
      ['Mariana Ortiz', 210_000, 'Hoy, 8:20 AM', 'Ya salió de la cuenta. No está anotado en su venta.'],
    ]);
    const [cobro] = cosasDeLaVista(escenaDevuelto('dos', 'cerrada', 'no').cosas, AHORA);
    expect(cobro).toMatchObject({ que: 'Mariana pagó una compra que ya se había cerrado.', pagoPorAnotar: 'p-mariana-d' });
  });
  it('con una parte ya anotada, y al anotarla ahora', () => {
    const parte = [
      ['Mariana Ortiz', 210_000, 'Ayer, 7:42 PM', 'Sobran $1,100. Ya se devolvieron $1,000.'],
      ['Mariana Ortiz', 100_000, 'Hoy, 8:20 AM', 'Ya está anotado. Sobran $1,100.'],
    ];
    expect(frases('dos', 'cerrada', 'parte')).toEqual(parte);
    expect(frases('dos', 'parcial', 'no')).toEqual(parte);
    expect(frases('dos', 'parcial', 'parte')[0][3]).toBe('Sobran $500. Ya se devolvieron $1,600.');
  });
  it('el aviso que llegó con todo anotado', () => {
    expect(frases('aviso', 'cerrada', 'no')).toEqual([['Mariana Ortiz', 210_000, 'Hoy, 8:20 AM', 'Ya está anotado.']]);
  });
  it('la página del muestrario, en cada paso del dibujo', async () => {
    const { default: Page } = await import('@/app/panel/muestrario/por-revisar/page');
    const pagina = async (sp: Record<string, string>) => html(await Page({ searchParams: Promise.resolve({ vista: 'devuelto', ...sp }) }));
    for (const [paso, dice] of [
      ['abre', 'Aquí solo se anota. El dinero no se mueve. Sí, anotarlo No, todavía no'],
      ['guardando', 'Preguntando a Conekta…'],
      ['sindev', 'Conekta todavía no tiene esta devolución.'],
      ['proceso', 'La devolución sigue en proceso en Conekta.'],
      ['nocontesta', 'Conekta no contestó y no se anotó nada.'],
      ['nocuadra', 'No se pudo anotar: lo que dice Conekta no cuadra con este pago.'],
      ['sinred', 'No se guardó. Revisa tu internet e intenta de nuevo.'],
      ['otra', 'Paulina ya lo revisó. Entendido'],
      ['revise', 'Qué se hizo'],
    ]) expect(texto(hojaDe(await pagina({ paso }))), paso).toContain(dice);
    for (const [paso, n] of [['cerrada', 2], ['abre', 2], ['otra', 0], ['ido', 0], ['listo', 0], ['parcial', 2]] as const) expect((await pagina({ paso })).match(/<article/g)?.length ?? 0, paso).toBe(n);
    expect((await pagina({ lista: 'varias' })).match(/<article/g)?.length).toBe(5);
    // «Ver la venta»: Regina y Karla, que tienen recibo; la compra de Mariana se cerró sin entregarse y no tiene.
    const ventas = async (sp: Record<string, string>) => [...(await pagina(sp)).matchAll(/href="\/api\/panel\/recibos\/([^"]+)"/g)].map((m) => m[1]);
    expect(await ventas({ lista: 'varias' })).toEqual(['v-regina', 'v-karla']);
    expect(await ventas({ lista: 'dos' })).toEqual([]);
    expect(await ventas({ vista: 'porrevisar' })).toEqual([]);
    expect(texto(await pagina({ lista: 'hechas' }))).toContain('Se devolvió desde Conekta. Ximena · 9 de diciembre, 8:52 AM');
    expect(await pagina({ perm: 'sin', paso: 'abre' })).not.toContain('data-hoja');
  });
  it('ya revisado: la nota del sistema, quién y cuándo', () => {
    expect(revisadasDeLaVista(escenaDevuelto('hechas', 'cerrada', 'no').revisadas, AHORA).map((r) => [r.nota, r.por])).toEqual([
      ['Se devolvió desde Conekta.', 'Ximena · 9 de diciembre, 8:52 AM'],
      ['Se devolvió desde Conekta.', 'Ximena · 9 de diciembre, 8:52 AM'],
    ]);
  });
});
