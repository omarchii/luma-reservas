import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/*
 * «Por revisar» (H7, T4 del plan de las pantallas de la compra en el panel; DIBUJO-q §4, 3 a 11; p16.js, p16cosa, p16hecha
 * y p16hoja). Sin DOM en las pruebas: se pinta en el servidor lo que se ve en cada estado (la hoja con lo que trae al
 * abrir) y lo que hace la hoja con cada respuesta va en `trasGuardar`, que es lo que usa al guardar.
 */

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }), usePathname: () => '/panel/por-revisar' }));
vi.mock('@/app/panel/por-revisar/actions', () => ({ yaLoReviseAccion: vi.fn(), anotarDevueltoAccion: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
// La vacía usa la pieza de «Nada te espera» del Inicio: su archivo trae lo de «Te esperan».
vi.mock('@/components/publish/publish-provider', () => ({ usePublish: () => ({ view: {}, openReview: () => {} }) }));
vi.mock('@/app/panel/inicio/actions', () => ({ enteradaAction: vi.fn(), noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta su título (con la ✕ marcada) y su cuerpo, el de verdad.
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return {
    ...d33,
    HojaD33: ({ open, titulo, sinSalida, initialFocus, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) =>
      open ? (
        <section data-hoja="" data-foco-propio={initialFocus ? '' : undefined}>
          <h2 data-sin-salida={sinSalida || undefined}>{titulo}</h2>
          <d33.CuerpoHojaD33 {...cuerpo} />
        </section>
      ) : null,
  };
});

const { VistaPorRevisar } = await import('@/app/panel/por-revisar/vista');
const { HojaYaLoRevise } = await import('@/app/panel/por-revisar/hoja-ya-lo-revise');
const { trasGuardar, notaDe, guardarRevision, mensajeDeNota } = await import('@/app/panel/por-revisar/logica');
type Cosa = import('@/lib/panel/por-revisar/vista').CosaDeLaVista;
type Revisada = import('@/lib/panel/por-revisar/vista').RevisadaDeLaVista;

const html = (e: ReactElement) => renderToStaticMarkup(e);
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replaceAll('&nbsp;', ' ').replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim();

const regina: Cosa = {
  id: 'c1', que: 'Regina pagó la clase muestra, pero ya la había tomado.', alumna: { id: 'al-1', nombre: 'Regina Canul' }, montoCents: 15000,
  cuando: 'Hoy, 8:14 AM', estado: { icono: 'banknote', frase: 'Cobrado. No se ha devuelto.' }, ventaId: 'v1', conRecibo: true, pagoPorAnotar: null,
};
const mariana: Cosa = {
  id: 'c2', que: 'Mariana pagó dos veces la misma compra.', alumna: { id: 'al-2', nombre: 'Mariana Ortiz' }, montoCents: 265000,
  cuando: 'Ayer, 7:42 PM', estado: { icono: 'banknote', frase: 'Sobran $2,650. No se han devuelto.' }, ventaId: 'v2', conRecibo: true, pagoPorAnotar: null,
};
// Una cosa sin frase en ningún dibujo (por ejemplo, la muestra que su celular ya usó con otra cuenta): no se esconde.
const karla: Cosa = { id: 'c3', que: null, alumna: { id: 'al-3', nombre: 'Karla Sosa' }, montoCents: 145000, cuando: 'Ayer, 4:05 PM', estado: null, ventaId: 'v3', conRecibo: true, pagoPorAnotar: null };
const nose: Cosa = {
  id: 'c4', que: 'Llegó un pago que no reconocemos.', alumna: null, montoCents: 210000, cuando: 'Lunes 7, 9:20 PM',
  estado: { icono: 'circle-help', frase: 'Está en Conekta, sin venta.' }, ventaId: null, conRecibo: false, pagoPorAnotar: null,
};
const sofia: Cosa = {
  id: 'c5', que: 'Un pago no se pudo anotar. Lo seguimos intentando.', alumna: { id: 'al-5', nombre: 'Sofía Herrera' }, montoCents: 210000,
  cuando: 'Hoy, 8:31 AM', estado: { icono: 'rotate-cw', frase: 'Sin anotar. Se intenta otra vez a las 9:30 AM.' }, ventaId: 'v5', conRecibo: true, pagoPorAnotar: null,
};
const CINCO = [regina, mariana, karla, nose, sofia];
const paola: Revisada = {
  id: 'r1', que: 'Paola pagó dos veces la misma compra.', alumna: { id: 'al-6', nombre: 'Paola Rivero' }, montoCents: 145000, cuando: '2 de diciembre, 6:15 PM',
  ventaId: 'v6', conRecibo: true, nota: 'Se le devolvió desde Conekta el mismo día y le avisé por WhatsApp.', por: 'Ximena · 3 de diciembre, 10:15 AM',
};
const sinFrase: Revisada = { ...paola, id: 'r2', que: null, nota: 'Se anotó solo.', por: 'Ximena · 28 de noviembre, 8:40 AM' };

const vista = (p: Partial<Parameters<typeof VistaPorRevisar>[0]> = {}) => html(<VistaPorRevisar cosas={CINCO} revisadas={[paola]} ver="porrevisar" puedeRevisar {...p} />);
const tarjetas = (h: string) => h.match(/<article/g)?.length ?? 0;

describe('la lista de «Por revisar»', () => {
  it('el título y la pista con «Por revisar · 5» y «Ya revisado» (DIBUJO-q §4.3)', () => {
    const h = vista();
    expect(texto(h)).toContain('Por revisar');
    expect(h).toMatch(/role="radiogroup"/);
    expect(texto(h)).toContain('Por revisar · 5 Ya revisado');
    expect(h).toMatch(/aria-checked="true"[^>]*>(?:(?!<\/button>)[\s\S])*Por revisar · 5/);
  });

  it('cada tarjeta: la frase, quién, cuánto, cuándo y cómo está, con sus ligas y su botón', () => {
    const h = vista();
    expect(tarjetas(h)).toBe(5);
    const t = texto(h);
    expect(t).toContain('Regina pagó la clase muestra, pero ya la había tomado. R Regina Canul $150 Hoy, 8:14 AM Cobrado. No se ha devuelto. Ver su ficha Ya lo revisé');
    expect(h).toContain('href="/panel/alumnas/al-1"');
    expect(h.match(/>Ya lo revisé</g)?.length).toBe(5);
  });

  it('«Ver la venta» abre el recibo en otra pestaña, con `<a>` y no con el router (T8); sin su ruta (el muestrario) no sale', () => {
    expect(texto(vista())).not.toContain('Ver la venta');
    const h = vista({ rutaDeVenta: '/api/panel/recibos' });
    const liga = /<a [^>]*href="\/api\/panel\/recibos\/v1"[^>]*>/.exec(h)?.[0] ?? '';
    expect(liga).toContain('target="_blank"');
    expect(liga).toContain('rel="noopener"');
    // Una por cosa con venta; «No sabemos de quién es» no lleva ligas.
    expect(h.match(/>Ver la venta</g)?.length).toBe(4);
    // «Ver su ficha» sigue en la misma pestaña, y las dos ligas se ven igual.
    const ficha = /<a [^>]*href="\/panel\/alumnas\/al-1"[^>]*>/.exec(h)?.[0] ?? '';
    expect(ficha).not.toContain('target=');
    const clase = (l: string) => /class="([^"]*)"/.exec(l)?.[1];
    expect(clase(liga)).toBe(clase(ficha));
  });

  it('sin recibo vigente, la liga no sale (T8); en «Ya revisado», la misma regla', () => {
    const h = vista({ rutaDeVenta: '/api/panel/recibos', cosas: [{ ...regina, conRecibo: false }] });
    expect(h).not.toContain('Ver la venta');
    expect(h).toContain('Ver su ficha');
    const r = vista({ rutaDeVenta: '/api/panel/recibos', ver: 'revisado', revisadas: [paola, { ...sinFrase, ventaId: 'v7', conRecibo: false }] });
    expect(r).toContain('href="/api/panel/recibos/v6"');
    expect(r).not.toContain('/api/panel/recibos/v7');
  });

  it('sin `caja.reembolsar`, la misma lista con sus ligas y sin el botón, sin explicar por qué (§4.8)', () => {
    const h = vista({ puedeRevisar: false });
    expect(tarjetas(h)).toBe(5);
    expect(h).not.toContain('Ya lo revisé');
    expect(texto(h)).toContain('Ver su ficha');
  });

  it('sin alumna: «No sabemos de quién es», con el círculo de línea y sin ligas (§4.5)', () => {
    const h = vista({ cosas: [nose] });
    expect(texto(h)).toContain('Llegó un pago que no reconocemos. No sabemos de quién es $2,100 Lunes 7, 9:20 PM Está en Conekta, sin venta. Ya lo revisé');
    expect(h).not.toContain('Ver su ficha');
    expect(h).not.toContain('/panel/alumnas/');
    // `.p16-n` (p16.css:25): 16 sin interlineado propio, el 1.4 de la página (`.pn`, libre-linea.css:6): 22 entre renglones.
    expect(h).toMatch(/<b class="[^"]*leading-\[1\.4\][^"]*">No sabemos de quién/);
  });

  it('una cosa sin frases del dibujo se pinta con quién, cuánto y cuándo, sin frases, y se cuenta', () => {
    const h = vista({ cosas: [karla] });
    expect(tarjetas(h)).toBe(1);
    expect(texto(h)).toContain('Por revisar · 1');
    expect(texto(h)).toContain('K Karla Sosa $1,450 Ayer, 4:05 PM Ver su ficha Ya lo revisé');
    expect(h).not.toContain('<h3');
    // Sin monto: sin él.
    expect(texto(vista({ cosas: [{ ...karla, montoCents: null }] }))).toContain('K Karla Sosa Ayer, 4:05 PM');
  });

  it('vacía: «Nada por revisar» en su tarjeta y la pista sin número (§4.10)', () => {
    const h = vista({ cosas: [] });
    expect(tarjetas(h)).toBe(0);
    expect(texto(h)).toContain('Por revisar Ya revisado');
    expect(texto(h)).toContain('Nada por revisar Si un pago no cuadra, aparece aquí.');
    // `.p16-vc{padding:8px 16px}`, salvo en computadora, donde manda `.pn.pc .d-tj{padding:24px}` (libre-d.css:63).
    expect(h).toMatch(/<div class="[^"]*px-4 py-2 lg:p-6[^"]*"><div class="rise[^"]*"/);
  });

  it('lo que salió de la lista ya no se pinta ni se cuenta', () => {
    const h = vista({ quitadasInicial: ['c1'] });
    expect(tarjetas(h)).toBe(4);
    expect(texto(h)).toContain('Por revisar · 4');
    expect(h).not.toContain('Regina Canul');
  });
});

describe('lo ya revisado', () => {
  it('la misma tarjeta con la nota y quién · cuándo, sin botón (§4.9)', () => {
    const h = vista({ ver: 'revisado' });
    expect(h).toMatch(/aria-checked="true"[^>]*>(?:(?!<\/button>)[\s\S])*Ya revisado/);
    expect(tarjetas(h)).toBe(1);
    expect(texto(h)).toContain('Paola pagó dos veces la misma compra. P Paola Rivero $1,450 2 de diciembre, 6:15 PM Se le devolvió desde Conekta el mismo día y le avisé por WhatsApp. Ximena · 3 de diciembre, 10:15 AM Ver su ficha');
    expect(h).not.toContain('Ya lo revisé');
    // La pista sigue contando lo que falta.
    expect(texto(h)).toContain('Por revisar · 5 Ya revisado');
  });
  it('sin frase de arriba: la nota y quién', () => {
    const h = vista({ ver: 'revisado', revisadas: [sinFrase] });
    expect(h).not.toContain('<h3');
    expect(texto(h)).toContain('Se anotó solo. Ximena · 28 de noviembre, 8:40 AM');
  });
});

describe('la hoja «Ya lo revisé»', () => {
  const hoja = (nota: string, extra: Partial<Parameters<typeof HojaYaLoRevise>[0]['inicial']> = {}, cosa: Cosa = regina) =>
    html(<HojaYaLoRevise abierta cosa={cosa} vez={1} inicial={{ nota, ...extra }} alCerrar={() => {}} alQuitar={() => {}} />);
  // La etiqueta del botón «Guardar», sin sus clases (que traen «disabled:» de Tailwind).
  const guardar = (h: string) => (/<button[^>]*>(?:(?!<\/button>)[\s\S])*Guardar/.exec(h)?.[0] ?? '').replace(/class="[^"]*"/, '');

  it('como abre: el título, el resumen, el campo con su ejemplo, el renglón de apoyo y «Guardar» apagado; con ✕ y sin «No…»', () => {
    const h = hoja('');
    const t = texto(h);
    expect(t).toContain('Ya lo revisé Regina pagó la clase muestra, pero ya la había tomado. Regina Canul · $150 Qué se hizo');
    expect(h).toContain('placeholder="Por ejemplo: se le devolvió desde Conekta."');
    expect(t).toContain('0 de 280');
    expect(t).toContain('Sale de la lista y queda en «Ya revisado».');
    expect(guardar(h)).toMatch(/ disabled=""/);
    // Sin foco en «Qué se hizo» al abrir (decidido el 2026-12-20; el dibujo va sin aro y en celular no abre el teclado): el
    // foco va al título, como toda hoja.
    expect(h).not.toContain('data-foco-propio');
    expect(h).toMatch(/<h2 data-sin-salida="true">Ya lo revisé<\/h2>/);
    expect(t).not.toMatch(/\bNo[ ,]/);
  });

  it('sin frase ni alumna: solo lo que hay', () => {
    expect(texto(hoja('', {}, karla))).toContain('Ya lo revisé Karla Sosa · $1,450 Qué se hizo');
    expect(texto(hoja('', {}, nose))).toContain('Llegó un pago que no reconocemos. $2,100 Qué se hizo');
  });

  it('escrita: «Guardar» prendido y la cuenta', () => {
    const h = hoja('Se le devolvió desde Conekta. Ya le avisé por WhatsApp.');
    expect(texto(h)).toContain('55 de 280');
    expect(guardar(h)).not.toMatch(/ disabled=""/);
  });

  it('solo espacios cuenta como vacía', () => {
    expect(guardar(hoja('   '))).toMatch(/ disabled=""/);
  });

  it('no cabe: «Guardar» apagado, el mensaje bajo el campo con cuánto sobra y sin el renglón de apoyo', () => {
    const h = hoja('a'.repeat(281));
    const t = texto(h);
    expect(guardar(h)).toMatch(/ disabled=""/);
    expect(t).toContain('281 de 280');
    expect(t).toContain('Te pasaste por 1 letra. Acórtala para guardar.');
    expect(t).not.toContain('Sale de la lista');
    expect(texto(hoja('a'.repeat(310)))).toContain('Te pasaste por 30 letras. Acórtala para guardar.');
  });

  it('no se guardó: el error toma el lugar del renglón de apoyo; lo escrito se queda', () => {
    const h = hoja('Se le devolvió.', { error: 'No se guardó. Revisa tu internet e intenta de nuevo.' });
    const t = texto(h);
    expect(t).toContain('No se guardó. Revisa tu internet e intenta de nuevo.');
    expect(t).not.toContain('Sale de la lista');
    expect(h).toContain('>Se le devolvió.</textarea>');
    expect(guardar(h)).not.toMatch(/ disabled=""/);
  });

  it('guardando: el botón con su aro y «Guardando…», sin ✕', () => {
    const h = hoja('Se le devolvió.', { guardando: true });
    expect(texto(h)).toContain('Guardando…');
    expect(h).toMatch(/aria-busy="true"/);
    expect(h).not.toMatch(/data-sin-salida/);
  });

  it('ya la revisó otra persona: su error solo, dentro de la hoja, y «Guardar» apagado', () => {
    const h = hoja('Se le devolvió.', { error: 'Ximena ya lo revisó.', choque: true });
    expect(texto(h)).toContain('Ximena ya lo revisó.');
    expect(texto(h)).not.toContain('Sale de la lista');
    expect(guardar(h)).toMatch(/ disabled=""/);
  });
});

describe('qué hace la hoja con cada respuesta', () => {
  it('guardado: se cierra, avisa «Listo.» y la tarjeta sale', () => {
    expect(trasGuardar({ ok: true, data: undefined })).toEqual({ tipo: 'listo' });
  });
  it('sin respuesta: «No se guardó…»', () => {
    expect(trasGuardar(null)).toEqual({ tipo: 'error', error: 'No se guardó. Revisa tu internet e intenta de nuevo.', quitar: false });
  });
  it('ya la revisó otra persona (`conflict`): su error en la hoja y la tarjeta sale de la lista', () => {
    expect(trasGuardar({ ok: false, message: 'Ximena ya lo revisó.', code: 'conflict' })).toEqual({ tipo: 'error', error: 'Ximena ya lo revisó.', quitar: true });
  });
  it('lo demás que diga el servidor (por ejemplo, «Ver como»), tal cual', () => {
    expect(trasGuardar({ ok: false, message: 'Estás viendo como otra persona.' })).toEqual({ tipo: 'error', error: 'Estás viendo como otra persona.', quitar: false });
  });
  it('la nota, si el servidor la rechaza igual: larga, el texto del dibujo; vacía, se apaga', () => {
    expect(trasGuardar({ ok: false, message: 'Es muy largo.', field: 'nota' })).toEqual({ tipo: 'nota' });
    expect(trasGuardar({ ok: false, message: 'Escribe qué se hizo.', field: 'nota' })).toEqual({ tipo: 'nota' });
  });
  it('la cuenta de la nota, como el servidor (sin los espacios de las orillas, por letra)', () => {
    expect(notaDe('  hola  ')).toEqual({ letras: 4, sobra: 0, vacia: false, pasada: false });
    expect(notaDe('\u200b ')).toMatchObject({ vacia: true });
    expect(notaDe('😀'.repeat(281))).toMatchObject({ letras: 281, sobra: 1, pasada: true });
  });
});

describe('«Guardar» en la hoja: llama a la acción y sigue con su respuesta (lo que corre `HojaYaLoRevise` al tocarlo)', () => {
  // Sin DOM en las pruebas (vitest en `node`, sin Testing Library en el proyecto): se prueba la función que llama el botón.
  const espias = () => ({ avisarListo: vi.fn(), alQuitar: vi.fn(), alCerrar: vi.fn(), siRedirige: vi.fn(async () => {}) });

  it('guardado (`ok`): llama a la acción con la nota, avisa «Listo.», quita la tarjeta y luego cierra', async () => {
    const e = espias();
    const accion = vi.fn(async () => ({ ok: true as const, data: undefined }));
    const t = await guardarRevision({ accion, id: 'c1', nota: 'Se le devolvió.', ...e });
    expect(accion).toHaveBeenCalledWith({ id: 'c1', nota: 'Se le devolvió.' });
    expect(t).toEqual({ tipo: 'listo' });
    expect(e.avisarListo).toHaveBeenCalledWith('Listo.');
    expect(e.alQuitar).toHaveBeenCalledWith('c1');
    expect(e.alCerrar).toHaveBeenCalledTimes(1);
    expect(e.alQuitar.mock.invocationCallOrder[0]).toBeLessThan(e.alCerrar.mock.invocationCallOrder[0]);
  });

  it('ya la revisó otra persona (`conflict`): la tarjeta sale de la lista, el error se queda en la hoja y no se cierra', async () => {
    const e = espias();
    const accion = vi.fn(async () => ({ ok: false as const, message: 'Ximena ya lo revisó.', code: 'conflict' as const }));
    const t = await guardarRevision({ accion, id: 'c1', nota: 'Se le devolvió.', ...e });
    expect(t).toEqual({ tipo: 'error', error: 'Ximena ya lo revisó.', quitar: true });
    expect(e.alQuitar).toHaveBeenCalledWith('c1');
    expect(e.alCerrar).not.toHaveBeenCalled();
    expect(e.avisarListo).not.toHaveBeenCalled();
  });

  it('sin respuesta: «No se guardó…», sin quitar ni cerrar; la sesión vencida pasa por `siRedirige`', async () => {
    const e = espias();
    const falla = new Error('red');
    const t = await guardarRevision({ accion: vi.fn(async () => Promise.reject(falla)), id: 'c1', nota: 'x', ...e });
    expect(e.siRedirige).toHaveBeenCalledWith(falla);
    expect(t).toEqual({ tipo: 'error', error: 'No se guardó. Revisa tu internet e intenta de nuevo.', quitar: false });
    expect(e.alQuitar).not.toHaveBeenCalled();
    expect(e.alCerrar).not.toHaveBeenCalled();
  });
});

describe('el mensaje bajo el campo', () => {
  it('pasada del tope: cuánto sobra', () => {
    expect(mensajeDeNota(notaDe('a'.repeat(310)))).toBe('Te pasaste por 30 letras. Acórtala para guardar.');
  });
  it('por una sola: «letra», en singular (como `notaNoCabe` del Inicio)', () => {
    expect(mensajeDeNota(notaDe('a'.repeat(281)))).toBe('Te pasaste por 1 letra. Acórtala para guardar.');
  });
  it('cabe (aunque el servidor la haya rechazado por larga): sin mensaje, no se inventa la cuenta; «Guardar» se apaga aparte', () => {
    expect(mensajeDeNota(notaDe('Se le devolvió.'))).toBeNull();
  });
});

describe('la escena del muestrario pasa por las frases de T3 (p16.js, P16C y P16H)', async () => {
  const { AHORA, COSAS, FAMILIAS, REVISADAS, TIPOS } = await import('@/app/panel/muestrario/por-revisar/datos');
  const { cosasDeLaVista, revisadasDeLaVista } = await import('@/lib/panel/por-revisar/vista');
  it('lo por revisar: las mismas frases, montos y horas que el dibujo; el contracargo, con la suya del 3b-1 (`contra2`)', () => {
    const v = cosasDeLaVista(TIPOS.map((t) => COSAS[t]), AHORA);
    expect(v.map((c) => [c.que, c.alumna?.nombre ?? null, c.montoCents, c.cuando, c.estado?.frase ?? null])).toEqual([
      ['Regina pagó la clase muestra, pero ya la había tomado.', 'Regina Canul', 15000, 'Hoy, 8:14 AM', 'Cobrado. No se ha devuelto.'],
      ['Mariana pagó dos veces la misma compra.', 'Mariana Ortiz', 265000, 'Ayer, 7:42 PM', 'Sobran $2,650. No se han devuelto.'],
      ['El banco de Karla reclamó un pago.', 'Karla Sosa', 145000, 'Ayer, 4:05 PM', 'Lo retuvo el banco. No está anotado en su venta.'],
      ['Llegó un pago que no reconocemos.', null, 210000, 'Lunes 7, 9:20 PM', 'Está en Conekta, sin venta.'],
      ['Un pago no se pudo anotar. Lo seguimos intentando.', 'Sofía Herrera', 210000, 'Hoy, 8:31 AM', 'Sin anotar. Se intenta otra vez a las 9:30 AM.'],
    ]);
  });
  it('las doce nuevas (`p16fr`, P16B de p16b.js): frase, quién, cuánto, cuándo, ícono y cómo está, letra por letra', () => {
    const v = cosasDeLaVista(FAMILIAS.todas.map((t) => COSAS[t]), AHORA);
    expect(v.map((c) => [c.que, c.alumna?.nombre ?? null, c.montoCents, c.cuando, c.estado?.icono ?? null, c.estado?.frase ?? null])).toEqual([
      ['Llegó un pago de Regina por otro monto.', 'Regina Canul', 200000, 'Hoy, 8:14 AM', 'banknote', 'Está en Conekta, sin anotar. Su compra es de $2,100.'],
      ['Llegó un aviso de pago de Mariana, pero Conekta no lo confirma.', 'Mariana Ortiz', 265000, 'Ayer, 7:42 PM', 'circle-help', 'No sabemos si se cobró. Revísalo en Conekta.'],
      ['Llegó un pago de Karla con otra referencia.', 'Karla Sosa', 145000, 'Ayer, 4:05 PM', 'banknote', 'Está en Conekta, sin anotar en su venta.'],
      ['Llegó un aviso de la compra de Daniela que no cuadra.', 'Daniela Uc', 210000, 'Lunes 7, 11:10 AM', 'circle-help', 'No se anotó en su venta. Revísalo en Conekta.'],
      ['Un pago tardó en anotarse. Ya quedó.', 'Sofía Herrera', 210000, 'Hoy, 8:31 AM', 'circle-check', 'Ya está anotado en su venta.'],
      ['Un pago no se pudo anotar.', 'Elena Koh', 145000, 'Ayer, 8:02 PM', 'triangle-alert', 'Sin anotar, y ya no se intenta solo. Avísale a Soporte.'],
      ['El banco de Karla reclamó un pago.', 'Karla Sosa', 145000, 'Ayer, 4:05 PM', 'landmark', 'Lo retuvo el banco. No está anotado en su venta.'],
      ['Se devolvió dinero desde Conekta.', 'Daniela Uc', 210000, 'Lunes 7, 11:10 AM', 'banknote', 'Ya salió de la cuenta. No está anotado en su venta.'],
      ['Un banco reclamó un pago que no reconocemos.', null, 20000, 'Lunes 7, 9:20 PM', 'landmark', 'Lo retuvo el banco. No tiene venta.'],
      ['Se devolvió dinero desde Conekta.', null, 20000, 'Domingo 6, 1:15 PM', 'banknote', 'Ya salió de la cuenta. No sabemos de qué venta.'],
      ['Regina pagó 12 clases, pero no se le pudieron cargar.', 'Regina Canul', 210000, 'Hoy, 8:14 AM', 'banknote', 'Cobrado. No se ha devuelto.'],
      ['Mariana pagó una compra que ya se había cerrado.', 'Mariana Ortiz', 265000, 'Ayer, 7:42 PM', 'banknote', 'Sobran $2,650. No se han devuelto.'],
    ]);
  });
  it('las doce en la página: «Por revisar · 12» y cada una con su ícono de Lucide (el «aviso» es el triángulo)', () => {
    const h = html(<VistaPorRevisar cosas={cosasDeLaVista(FAMILIAS.todas.map((t) => COSAS[t]), AHORA)} revisadas={[]} ver="porrevisar" puedeRevisar />);
    expect(tarjetas(h)).toBe(12);
    expect(texto(h)).toContain('Por revisar · 12');
    expect(h).toContain('lucide-triangle-alert');
    expect(h).toContain('lucide-circle-check');
  });
  it('lo ya revisado: su frase, su nota y quién', () => {
    const v = revisadasDeLaVista(REVISADAS, AHORA);
    expect(v.map((r) => [r.que, r.montoCents, r.cuando, r.por])).toEqual([
      ['Paola pagó dos veces la misma compra.', 145000, '2 de diciembre, 6:15 PM', 'Ximena · 3 de diciembre, 10:15 AM'],
      ['Llegó un pago que no reconocemos.', 20000, '28 de noviembre, 9:48 AM', 'Ximena · 30 de noviembre, 9:05 AM'],
      ['Un pago no se pudo anotar. Lo seguimos intentando.', 210000, '27 de noviembre, 8:02 PM', 'Ximena · 28 de noviembre, 8:40 AM'],
    ]);
  });
});
