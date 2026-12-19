import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), paquetesParaVenderAction: vi.fn(() => new Promise(() => {})), recibirAlumnaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => ({ claseAction: vi.fn() }));
// Las dos usan `useRouter` (el `router.refresh()` al salir tras la red caída): fuera de Next no hay router.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));

import { AlumnaNueva } from '@/components/panel/alumnas/alumna-nueva';
import { VenderYReservar } from '@/components/panel/alumnas/vender-y-reservar';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { PRECIO_CAMBIO } from '@/lib/equipo/ventas';
import { GENERIC_ERROR } from '@/lib/messages';
import { esDeLaMuestra, noSePudo, textoListoRecibida, textoListoVenta, venceEl, YA_QUEDO } from '@/lib/panel/alumnas/venta';
import { abajoSoloElPaquete, ofreceSoloElPaquete, queHacerTras, queHacerTrasSoloElPaquete, trasLeerLaClase } from '@/lib/panel/alumnas/vender-y-reservar';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { CLASE_LLENA, LUGAR_GANADO, textoGanado } from '@/lib/panel/reservar';

const coach = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: null };
const libre = (n: number): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: null, apartado: false });
const acceso = { ver: true, esSuya: false, pasarLista: true, corregirLista: true, salud: false, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true };
const clase = {
  id: 'k1', localDate: '2026-12-09', time: '10:00', startsAt: new Date('2026-12-09T16:00:00Z'), durationMinutes: 50, status: 'programada', terminada: false,
  cancelReason: null, movidaDe: null, coach, ocupados: 0, lugares: [1, 2, 3, 4, 5].map(libre), nota: null, fila: [], acceso, cancelada: null, ofreceLugar: false, siSeCancela: null, abiertaSola: false, cerrable: false,
} as ClaseEquipo;
const regina = { id: 'rc', name: 'Regina', lastName: 'Canul' };
const nada = () => {};

describe('Vender y reservar', () => {
  it('abre en el paquete: paso 1 de 3, ella sin clases, cargando con forma y el botón apagado que dice «Elige un paquete»', () => {
    const html = renderToStaticMarkup(<VenderYReservar alumna={regina} clase={clase} reformerId="rf4" volver={nada} verClases={nada} cerrar={nada} />);
    expect(html).toContain('aria-label="Paso 1 de 3"');
    expect(html).toContain('Regina Canul');
    expect(html).toContain('Sin clases');
    expect(html).toContain('Cargando…');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Elige un paquete/);
    expect(html).not.toContain('Seguir: su lugar');
    expect(html).toContain('Regresar');
  });
  it('nunca habla de «Vender paquete» ni ofrece «Deshacer»', () => {
    const html = renderToStaticMarkup(<VenderYReservar alumna={regina} clase={clase} reformerId={null} volver={nada} verClases={nada} cerrar={nada} />);
    expect(html).not.toContain('Vender paquete');
    expect(html).not.toContain('Deshacer');
  });
});

describe('Es una alumna nueva, dentro de reservar', () => {
  it('sus datos con «Regresar» (a reservar), sin «Cancelar»', () => {
    const html = renderToStaticMarkup(<AlumnaNueva volver={nada} alCrear={nada} />);
    expect(html).toContain('aria-label="Paso 1 de 3"');
    expect(html).toContain('Regresar');
    expect(html).not.toContain('Cancelar');
  });
});

describe('Vender y reservar: qué hace la hoja con cada respuesta (queHacerTras, trasLeerLaClase)', () => {
  const doce = { name: '12 clases', classes: 12, isTrial: false };
  const para = { nombre: 'Regina', paquete: doce, time: '10:00' };
  it('bien: avisa el «Listo» con el lugar que dio el servidor y cierra, sin volver a leer (la acción ya leyó)', () => {
    expect(queHacerTras({ tipo: 'bien', data: { reformerNumber: 4 } }, para)).toEqual({
      tipo: 'listo', aviso: textoListoRecibida('Regina', doce, 4, '10:00'), releer: false,
    });
  });
  it('ya había quedado: vuelve a leer, avisa sin el texto del servidor y cierra', () => {
    expect(queHacerTras({ tipo: 'ya-quedo' }, para)).toEqual({ tipo: 'listo', aviso: YA_QUEDO, releer: true });
    // Caso 15 del dinero: con otra forma de pago, la hoja se queda y avisa con cuál (con el lugar que quedó).
    const guardada = { cortesia: false, totalCents: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }], lugar: 3 };
    const tarjeta = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'tarjeta' as const, amountCents: 210000 }] };
    expect(queHacerTras({ tipo: 'ya-quedo', guardada }, { ...para, mandado: tarjeta })).toMatchObject({ tipo: 'guardada', aviso: { titulo: 'Quedó guardada en efectivo' }, lugar: 3 });
    expect(queHacerTras({ tipo: 'ya-quedo', guardada }, para)).toEqual({ tipo: 'listo', aviso: YA_QUEDO, releer: true });
  });
  it('el precio cambió: vuelve a leer los paquetes con el error, sin ir al paquete', () => {
    expect(queHacerTras({ tipo: 'releer', mensaje: PRECIO_CAMBIO }, para)).toEqual({ tipo: 'releer-paquetes', error: PRECIO_CAMBIO, alPaquete: false });
  });
  it('la muestra ya está tomada: vuelve a leer y regresa al paso del paquete con el error', () => {
    const m = 'La clase muestra es una sola vez.';
    expect(esDeLaMuestra(m)).toBe(true);
    expect(queHacerTras({ tipo: 'releer', mensaje: m }, para)).toEqual({ tipo: 'releer-paquetes', error: m, alPaquete: true });
  });
  it('la red caída: queda en duda (vuelve a leer al cerrar) con su «No se pudo vender ni reservar…»; el servidor que tronó, con su texto', () => {
    expect(queHacerTras({ tipo: 'sin-respuesta' }, para)).toEqual({ tipo: 'en-duda', error: noSePudo('vender ni reservar') });
    expect(queHacerTras({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR }, para)).toEqual({ tipo: 'en-duda', error: GENERIC_ERROR });
  });
  it('el lugar ganado o la clase llena: vuelve a leer la clase', () => {
    expect(queHacerTras({ tipo: 'error', mensaje: LUGAR_GANADO }, para)).toEqual({ tipo: 'leer-la-clase', q: 'ganado' });
    expect(queHacerTras({ tipo: 'error', mensaje: CLASE_LLENA }, para)).toEqual({ tipo: 'leer-la-clase', q: 'llena' });
  });
  it('cualquier otro error (la clase terminó): el texto del servidor', () => {
    expect(queHacerTras({ tipo: 'error', mensaje: 'Esta clase ya terminó.' }, para)).toEqual({ tipo: 'error', error: 'Esta clase ya terminó.' });
  });

  const ocupado = (n: number): LugarEquipo => ({ ...libre(n), apartado: true });
  const conUnoLibre = { ...clase, lugares: [ocupado(1), libre(2), ocupado(3), ocupado(4), ocupado(5)] } as ClaseEquipo;
  const llena = { ...clase, lugares: [1, 2, 3, 4, 5].map(ocupado) } as ClaseEquipo;
  it('lugar ganado y queda lugar: vuelve al lugar, con la clase al día y «Alguien acaba de tomar el lugar N…»', () => {
    expect(trasLeerLaClase('ganado', conUnoLibre, { clase, numero: 4 })).toEqual({ clase: conUnoLibre, paso: 'lugar', error: textoGanado(4) });
  });
  it('lugar ganado sin un lugar elegido: vuelve al lugar sin error', () => {
    expect(trasLeerLaClase('ganado', conUnoLibre, { clase, numero: null })).toEqual({ clase: conUnoLibre, paso: 'lugar', error: null });
  });
  it('la clase llena y otra vez con lugar: al lugar sin error (la figura al día lo dice)', () => {
    expect(trasLeerLaClase('llena', conUnoLibre, { clase, numero: 4 })).toEqual({ clase: conUnoLibre, paso: 'lugar', error: null });
  });
  it('sin lugar libre: el tropiezo de la clase llena (aquí no se elige otra clase)', () => {
    expect(trasLeerLaClase('ganado', llena, { clase, numero: 4 })).toEqual({ clase: llena, paso: 'llena', error: null });
    expect(trasLeerLaClase('llena', llena, { clase, numero: 4 })).toEqual({ clase: llena, paso: 'llena', error: null });
  });
  it('si la red se cae al volver a leer la clase, se queda la de antes', () => {
    expect(trasLeerLaClase('ganado', null, { clase, numero: 4 })).toEqual({ clase, paso: 'lugar', error: textoGanado(4) });
    expect(trasLeerLaClase('llena', null, { clase: llena, numero: 4 })).toEqual({ clase: llena, paso: 'llena', error: null });
  });
  it('llena y la clase no se pudo volver a leer: el tropiezo de la clase llena, como Reservar; nunca «¿En qué lugar?» con los lugares viejos (revisión adversaria del dinero, 4)', () => {
    // La de antes todavía enseña lugares libres: no cuenta, el servidor acaba de decir que está llena.
    expect(trasLeerLaClase('llena', null, { clase, numero: 4 })).toEqual({ clase, paso: 'llena', error: null });
  });
});

describe('«Venderle solo el paquete»: qué dice y qué hace la hoja (queHacerTrasSoloElPaquete)', () => {
  const ocho: PaqueteParaVender = { key: '8', name: '8 clases', classes: 8, validityDays: 30, priceCents: 145000, isTrial: false, recommended: false, yaLaTomo: false, conOtraCuenta: null };
  const hoy = '2026-12-12';
  // Su ficha ya leída, sin ningún paquete (sin su ficha no se le vende solo el paquete: `ofreceSoloElPaquete`).
  const sinNada = { paquete: null, enFila: [], porEmpezar: [] };
  const para = { nombre: 'Ivonne', paquete: ocho, tiene: sinNada, hoy };
  it('bien: el «Listo» de vender desde la ficha y cierra, sin volver a leer (la acción ya leyó)', () => {
    expect(queHacerTrasSoloElPaquete({ tipo: 'bien', data: {} }, para)).toEqual({ tipo: 'listo', aviso: textoListoVenta('Ivonne', sinNada, ocho, hoy), releer: false });
  });
  it('con un paquete que todavía usa (de su ficha), el nuevo espera su turno: lo dicen el «Listo» y la boleta', () => {
    const tiene = { paquete: { id: 'p', name: '12 clases', classes: 12, startsOn: '2026-12-01', expiresOn: '2026-12-14', vencido: false, quedan: 2, circulos: [] }, enFila: [], porEmpezar: [] };
    expect(queHacerTrasSoloElPaquete({ tipo: 'bien', data: {} }, { ...para, tiene })).toEqual({ tipo: 'listo', aviso: 'Listo. Ivonne ya tiene su siguiente paquete: 8 clases.', releer: false });
    expect(abajoSoloElPaquete(tiene, ocho, hoy)).toBe('Empieza cuando se le acabe el que tiene');
    expect(abajoSoloElPaquete(sinNada, ocho, hoy)).toBe(venceEl(ocho, hoy));
  });
  it('ya había quedado: vuelve a leer, avisa sin el texto del servidor y cierra', () => {
    expect(queHacerTrasSoloElPaquete({ tipo: 'ya-quedo' }, para)).toEqual({ tipo: 'listo', aviso: YA_QUEDO, releer: true });
    expect(
      queHacerTrasSoloElPaquete(
        { tipo: 'ya-quedo', guardada: { cortesia: true, totalCents: 0, pagos: [] } },
        { ...para, mandado: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'tarjeta', amountCents: 210000 }] } },
      ),
    ).toMatchObject({ tipo: 'guardada', aviso: { titulo: 'Quedó guardada como cortesía' }, lugar: null });
  });
  it('el precio cambió o la muestra: vuelve a leer los paquetes con el error', () => {
    expect(queHacerTrasSoloElPaquete({ tipo: 'releer', mensaje: PRECIO_CAMBIO }, para)).toEqual({ tipo: 'releer-paquetes', error: PRECIO_CAMBIO, alPaquete: false });
  });
  it('la red caída: en duda con «No se pudo guardar…»; el servidor que tronó, con su texto; otro error, el del servidor', () => {
    expect(queHacerTrasSoloElPaquete({ tipo: 'sin-respuesta' }, para)).toEqual({ tipo: 'en-duda', error: noSePudo('guardar') });
    expect(queHacerTrasSoloElPaquete({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR }, para)).toEqual({ tipo: 'en-duda', error: GENERIC_ERROR });
    expect(queHacerTrasSoloElPaquete({ tipo: 'error', mensaje: CLASE_LLENA }, para)).toEqual({ tipo: 'error', error: CLASE_LLENA }); // aquí no hay clase que volver a leer
  });
  it('solo se ofrece a quien puede vender o dar cortesía', () => {
    expect(ofreceSoloElPaquete({ vender: true, cortesia: false }, sinNada)).toBe(true);
    expect(ofreceSoloElPaquete({ vender: false, cortesia: true }, sinNada)).toBe(true);
    expect(ofreceSoloElPaquete({ vender: false, cortesia: false }, sinNada)).toBe(false);
    expect(ofreceSoloElPaquete(null, sinNada)).toBe(false);
  });
  it('solo con su ficha ya leída: lenta, que falló o sin «Ver las alumnas», no (la clase llena ofrece solo «Ver las clases de este día»; revisión adversaria del dinero, 3)', () => {
    expect(ofreceSoloElPaquete({ vender: true, cortesia: true }, null)).toBe(false);
  });
});
