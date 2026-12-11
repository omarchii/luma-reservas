import { describe, expect, it } from 'vitest';
import { GENERIC_ERROR } from '@/lib/messages';
import { noSeAbrio, noSeAbrioEl, textoListoAbrirYa, textosAbrirYa } from '@/lib/panel/clases/abrir-ya';

const v = { vistaHasta: '2026-12-15', abiertosAntes: [] as string[], descansa: [6], descansosConClase: [] as string[] };
/** Los días cortos van con espacio que no parte. */
const n = (s: string) => s.replaceAll('\u00a0', ' ');

describe('lo que dice «Abrir ya» (spec 6.2; `dias6`)', () => {
  it('el primero que no ven: solo ese', () => {
    const t = textosAbrirYa('2026-12-16', v);
    expect(t).toMatchObject({ titulo: '¿Abrir ya el miércoles 16?', antes: undefined, etiqueta: 'Se abre hoy' });
    expect(n(t.dias)).toBe('Mié 16');
  });
  it('con uno antes, y con varios (el domingo de descanso no se nombra)', () => {
    const uno = textosAbrirYa('2026-12-17', v);
    expect(uno).toMatchObject({ titulo: '¿Abrir ya el jueves 17?', antes: 'También se abre el miércoles 16, que va antes.', etiqueta: 'Se abren hoy' });
    expect(n(uno.dias)).toBe('Mié 16 y Jue 17');
    expect(uno.dias).not.toContain('Mié 16');
    const varios = textosAbrirYa('2026-12-21', { ...v, abiertosAntes: ['2026-12-17'] });
    expect(varios.antes).toBe('También se abren el miércoles 16, viernes 18 y sábado 19, que van antes.');
    expect(n(varios.dias)).toBe('Mié 16, Vie 18, Sáb 19 y Lun 21');
  });
  it('el domingo de descanso con una clase agregada sale bajo el título y en el boleto', () => {
    const t = textosAbrirYa('2026-12-21', { ...v, abiertosAntes: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'], descansosConClase: ['2026-12-20'] });
    expect(t).toMatchObject({ antes: 'También se abre el domingo 20, que va antes.', etiqueta: 'Se abren hoy' });
    expect(n(t.dias)).toBe('Dom 20 y Lun 21');
  });
  it('el «Listo», hasta qué día', () => {
    expect(textoListoAbrirYa('2026-12-17')).toBe('Listo. Las alumnas ya pueden reservar hasta el jueves 17.');
  });
  it('el error: lo que dijo el servidor; sin red o sin decir qué pasó, la frase del dibujo', () => {
    const armado = 'Ese día aún no tiene clases: se arman hasta el 14 dic.';
    expect(noSeAbrio({ message: armado })).toBe(armado);
    for (const r of [null, { message: GENERIC_ERROR }]) expect(noSeAbrio(r)).toBe('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
  });
  it('si la hoja se cerró mientras guardaba, el aviso dice de qué día era', () => {
    expect(noSeAbrioEl('2026-12-17', null)).toBe('No se pudo abrir el jueves 17. Revisa tu internet y vuelve a intentar.');
    expect(noSeAbrioEl('2026-12-17', { message: 'Ese día ya pasó.' })).toBe('No se pudo abrir el jueves 17. Ese día ya pasó.');
  });
});
