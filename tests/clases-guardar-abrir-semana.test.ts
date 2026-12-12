import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YA_LO_VE_LA_SEMANA } from '@/lib/booking/textos-abrir';
import type { DiaDeLaSemana } from '@/lib/equipo/semana';
import { GENERIC_ERROR, NETWORK_ERROR } from '@/lib/messages';

const acciones = vi.hoisted(() => ({ abrirSemanaAction: vi.fn(), deshacerSemanaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => acciones);
const { alAbrirSemana, alDeshacerSemana, alDeshacerYContar, siSeAbrio } = await import('@/app/panel/clases/guardar-abrir-semana');

const LUNES = '2026-12-14';
const V = { armadoHasta: '2026-12-20', vistaHasta: '2026-12-15', abiertosAntes: [] as string[], descansa: [6], descansosConClase: [] as string[] };
const d = (fecha: string, abierto: boolean): DiaDeLaSemana => ({ fecha, pasado: false, abierto, abreEl: abierto ? null : '2026-12-10', abiertoAntes: false, clases: [] });
/** De lunes a sábado (el domingo no sale): las alumnas ven hasta el martes. */
const CERRADA = { lunes: LUNES, dias: [d('2026-12-14', true), d('2026-12-15', true), d('2026-12-16', false), d('2026-12-17', false), d('2026-12-18', false), d('2026-12-19', false)] };
const ABIERTA = { lunes: LUNES, dias: CERRADA.dias.map((x) => ({ ...x, abierto: true, abreEl: null })) };
const CON_DOMINGO = { lunes: LUNES, dias: [...CERRADA.dias, d('2026-12-20', false)] };
const ok = { ok: true, data: { lote: 'L', dias: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'] } };
const no = (message: string) => ({ ok: false, message });
const sinRespuesta = () => Promise.reject(new TypeError('Failed to fetch'));
const LISTO = 'Listo. Las alumnas ya pueden reservar hasta el sábado 19.';
const SIN_RED = 'No se pudo abrir. Revisa tu internet y vuelve a intentar.';

/** La pantalla de mentira: lo que hizo, en orden. */
function pantalla() {
  const pasos: string[] = [];
  return {
    pasos,
    v: {
      ocupada: { current: false },
      perdida: { current: null as null | { lunes: string; dias: string[]; error?: string } },
      listo: (t: string, lote?: string) => pasos.push(`listo${lote ? ` (deshacer ${lote})` : ''}: ${t}`),
      error: (t: string) => pasos.push(`error: ${t}`),
      refrescar: () => pasos.push('refrescar'),
    },
  };
}
beforeEach(() => void acciones.abrirSemanaAction.mockReset());

describe('«Abrir ya toda la semana»', () => {
  it('abre y lo dice, con «Deshacer»; nombra el último día que se ve, no el domingo que no sale', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue(ok);
    await alAbrirSemana(CERRADA, V, v);
    expect(acciones.abrirSemanaAction).toHaveBeenCalledWith({ lunes: LUNES });
    expect(pasos).toEqual([`listo (deshacer L): ${LISTO}`]);
    expect(v.ocupada.current).toBe(false);
  });
  it('con el domingo a la vista, hasta el domingo', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue(ok);
    await alAbrirSemana(CON_DOMINGO, V, v);
    expect(pasos).toEqual(['listo (deshacer L): Listo. Las alumnas ya pueden reservar hasta el domingo 20.']);
  });
  it('si lo armado llega a media semana, hasta ahí; si el sábado ya lo veían, hasta el sábado', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue({ ok: true, data: { lote: 'L', dias: ['2026-12-16', '2026-12-17'] } });
    await alAbrirSemana(CERRADA, { ...V, armadoHasta: '2026-12-17' }, v);
    const sabado = { lunes: LUNES, dias: CERRADA.dias.map((x) => (x.fecha === '2026-12-19' ? d(x.fecha, true) : x)) };
    acciones.abrirSemanaAction.mockResolvedValue({ ok: true, data: { lote: 'L', dias: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-20'] } });
    await alAbrirSemana(sabado, V, v);
    expect(pasos).toEqual(['listo (deshacer L): Listo. Las alumnas ya pueden reservar hasta el jueves 17.', `listo (deshacer L): ${LISTO}`]);
  });
  it('dos toques piden una vez', async () => {
    const { v } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue(ok);
    await Promise.all([alAbrirSemana(CERRADA, V, v), alAbrirSemana(CERRADA, V, v)]);
    expect(acciones.abrirSemanaAction).toHaveBeenCalledTimes(1);
  });
  it('se perdió la respuesta: vuelve a leer y, si la semana ya salió abierta, es «Listo», sin «Deshacer»', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockImplementation(sinRespuesta);
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos.splice(0)).toEqual(['refrescar', `error: ${SIN_RED}`]);
    siSeAbrio(CERRADA, V, v); // la lectura todavía la trae cerrada: no se abrió, o no ha llegado
    expect(pasos).toEqual([]);
    siSeAbrio(ABIERTA, V, v);
    siSeAbrio(ABIERTA, V, v); // una sola vez
    expect(pasos).toEqual([`listo: ${LISTO}`]);
  });
  it('se perdió la respuesta y al reintentar ya está abierta, es «Listo», sin «Deshacer», y vuelve a leer', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VE_LA_SEMANA));
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos.splice(0)).toEqual(['refrescar', `error: ${SIN_RED}`]);
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos).toEqual([`listo: ${LISTO}`, 'refrescar']);
    siSeAbrio(ABIERTA, V, v);
    expect(pasos).toHaveLength(2);
  });
  it('un intento perdido en una semana no vale en otra', async () => {
    const { v, pasos } = pantalla();
    v.perdida.current = { lunes: '2026-12-21', dias: ['2026-12-21'] };
    siSeAbrio(ABIERTA, V, v);
    acciones.abrirSemanaAction.mockResolvedValue(no(YA_LO_VE_LA_SEMANA));
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos).toEqual(['refrescar', `error: ${YA_LO_VE_LA_SEMANA}`]);
  });
  it('con días sin abrir antes de esa semana no dice «hasta»: de qué día a qué día, también con la respuesta perdida', async () => {
    const { v, pasos } = pantalla();
    const lejos = { ...V, vistaHasta: '2026-12-11' }; // el sábado 12 no lo ven
    const cerrada = { lunes: LUNES, dias: CERRADA.dias.map((x) => d(x.fecha, false)) };
    const dias = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
    acciones.abrirSemanaAction.mockResolvedValueOnce({ ok: true, data: { lote: 'L', dias } }).mockImplementationOnce(sinRespuesta);
    await alAbrirSemana(cerrada, lejos, v);
    const texto = 'Listo. Las alumnas ya pueden reservar del lunes 14 al sábado 19.';
    expect(pasos.splice(0)).toEqual([`listo (deshacer L): ${texto}`]);
    await alAbrirSemana(cerrada, lejos, v);
    pasos.length = 0;
    siSeAbrio(ABIERTA, { ...lejos, abiertosAntes: dias }, v);
    expect(pasos).toEqual([`listo: ${texto}`]);
  });
  describe('se perdió la respuesta con la semana armada a medias: el reintento recibe «aún no tiene clases»', () => {
    const ARMADO = 'Esa semana aún no tiene clases: se arman hasta el 17 dic.';
    const hasta17 = { ...V, armadoHasta: '2026-12-17' };
    const conPerdida = async () => {
      const p = pantalla();
      acciones.abrirSemanaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(ARMADO));
      await alAbrirSemana(CERRADA, hasta17, p.v);
      p.pasos.length = 0;
      await alAbrirSemana(CERRADA, hasta17, p.v);
      // Primero se relee: ese porqué habla de los días que faltan, no de si el intento de antes abrió los suyos.
      expect(p.pasos.splice(0)).toEqual(['refrescar']);
      return p;
    };
    it('si sí había abierto, es «Listo» y el error no sale', async () => {
      const { v, pasos } = await conPerdida();
      const aMedias = { lunes: LUNES, dias: CERRADA.dias.map((x) => (x.fecha <= '2026-12-17' ? d(x.fecha, true) : x)) };
      siSeAbrio(aMedias, hasta17, v);
      siSeAbrio(aMedias, hasta17, v);
      expect(pasos).toEqual(['listo: Listo. Las alumnas ya pueden reservar hasta el jueves 17.']);
    });
    it('si no, el error sale con la lectura nueva, una vez', async () => {
      const { v, pasos } = await conPerdida();
      siSeAbrio(CERRADA, hasta17, v);
      siSeAbrio(CERRADA, hasta17, v);
      expect(pasos).toEqual([`error: ${ARMADO}`]);
    });
    it('si ya se fue a otra semana, no sale ahí ni al regresar', async () => {
      const { v, pasos } = await conPerdida();
      siSeAbrio({ lunes: '2026-12-21', dias: [d('2026-12-21', false)] }, hasta17, v);
      siSeAbrio(CERRADA, hasta17, v);
      expect(pasos).toEqual([]);
    });
  });
  it('el servidor dice por qué no: tal cual, y vuelve a leer; si no dice nada útil, la frase de la pantalla', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValueOnce(no('Esa semana aún no tiene clases.')).mockResolvedValueOnce(no(GENERIC_ERROR));
    await alAbrirSemana(CERRADA, V, v);
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos).toEqual(['refrescar', 'error: Esa semana aún no tiene clases.', `error: ${SIN_RED}`]);
  });
});

describe('«Deshacer» la semana', () => {
  beforeEach(() => void acciones.deshacerSemanaAction.mockReset());
  it('salió: lo que contestó el servidor, tal cual', async () => {
    const { v, pasos } = pantalla();
    const r = { ok: true, data: { cerrados: [], siguenAbiertos: ['2026-12-18'], horasQueNoEntraron: [], diasSinPonerAlDia: [] } };
    acciones.deshacerSemanaAction.mockResolvedValue(r);
    expect(await alDeshacerSemana('L', v)).toBe(r);
    expect(acciones.deshacerSemanaAction).toHaveBeenCalledWith({ lote: 'L' });
    expect(pasos).toEqual([]);
  });
  it('se perdió la respuesta: pudo haberse deshecho, así que vuelve a leer', async () => {
    const { v, pasos } = pantalla();
    acciones.deshacerSemanaAction.mockImplementation(sinRespuesta);
    expect(await alDeshacerSemana('L', v)).toEqual({ ok: false, message: NETWORK_ERROR });
    expect(pasos).toEqual(['refrescar']);
  });
  it('el servidor dice por qué no: la pantalla quedó vieja y se vuelve a leer', async () => {
    const { v, pasos } = pantalla();
    acciones.deshacerSemanaAction.mockResolvedValueOnce(no('Eso ya se deshizo.')).mockResolvedValueOnce(no(GENERIC_ERROR));
    expect(await alDeshacerSemana('L', v)).toEqual(no('Eso ya se deshizo.'));
    expect(pasos.splice(0)).toEqual(['refrescar']);
    await alDeshacerSemana('L', v);
    expect(pasos).toEqual([]);
  });
});

describe('lo que dice después de «Deshacer» (`des8`, ELECCIONES-P8 C)', () => {
  beforeEach(() => void acciones.deshacerSemanaAction.mockReset());
  const deshecho = (data: Partial<{ siguenAbiertos: string[]; horasQueNoEntraron: { fecha: string; hora: string }[]; diasSinPonerAlDia: { fecha: string; motivo: string }[] }>) => ({
    ok: true,
    data: { cerrados: ['2026-12-16'], siguenAbiertos: [], horasQueNoEntraron: [], diasSinPonerAlDia: [], ...data },
  });
  /** La pantalla de mentira del «Deshacer»: lo que dijo, en orden. */
  function tras() {
    const pasos: string[] = [];
    return {
      pasos,
      v: {
        refrescar: () => pasos.push('refrescar'),
        listo: (t: string) => pasos.push(`listo: ${t}`),
        error: (t: string) => pasos.push(`error: ${t}`),
        cuadro: (r: { titulo: string; porque: string }[]) => pasos.push(`cuadro: ${r.map((x) => `${x.titulo} · ${x.porque}`).join(' | ')}`),
      },
    };
  }
  it('todo regresó: «Listo, quedó como estaba.», como siempre', async () => {
    const { v, pasos } = tras();
    acciones.deshacerSemanaAction.mockResolvedValue(deshecho({}));
    await alDeshacerYContar('L', v);
    expect(acciones.deshacerSemanaAction).toHaveBeenCalledWith({ lote: 'L' });
    expect(pasos).toEqual(['listo: Listo, quedó como estaba.']);
  });
  it('algo no regresó: el cuadro, con un renglón por día abierto y por hora que no entró', async () => {
    const { v, pasos } = tras();
    acciones.deshacerSemanaAction.mockResolvedValue(deshecho({ siguenAbiertos: ['2026-12-17'], horasQueNoEntraron: [{ fecha: '2026-12-18', hora: '19:00' }] }));
    await alDeshacerYContar('L', v);
    expect(pasos).toEqual(['cuadro: El jueves 17 sigue abierto · Ya tiene alumnas anotadas. | No entró la clase del viernes 18 a las 7:00 PM · A esa hora ya hay otra clase.']);
  });
  it('un día que no se pudo poner al día no sale en pantalla (sin dibujo aprobado): se dice «Listo» como siempre', async () => {
    const { v, pasos } = tras();
    acciones.deshacerSemanaAction.mockResolvedValue(deshecho({ diasSinPonerAlDia: [{ fecha: '2026-12-16', motivo: 'No encontramos a esa coach.' }] }));
    await alDeshacerYContar('L', v);
    expect(pasos).toEqual(['listo: Listo, quedó como estaba.']);
  });
  it('no se pudo: el porqué del servidor, y la pantalla se vuelve a leer', async () => {
    const { v, pasos } = tras();
    acciones.deshacerSemanaAction.mockResolvedValue(no('Eso ya se deshizo.'));
    await alDeshacerYContar('L', v);
    expect(pasos).toEqual(['refrescar', 'error: Eso ya se deshizo.']);
  });
  it('sin respuesta: lo dice y vuelve a leer', async () => {
    const { v, pasos } = tras();
    acciones.deshacerSemanaAction.mockImplementation(sinRespuesta);
    await alDeshacerYContar('L', v);
    expect(pasos).toEqual(['refrescar', `error: ${NETWORK_ERROR}`]);
  });
  it('sin texto del servidor: el de siempre', async () => {
    const { v, pasos } = tras();
    acciones.deshacerSemanaAction.mockResolvedValue(no(''));
    await alDeshacerYContar('L', v);
    expect(pasos.at(-1)).toBe(`error: ${GENERIC_ERROR}`);
  });
});
