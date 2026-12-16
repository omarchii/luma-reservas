import { describe, expect, it } from 'vitest';
import { GENERIC_ERROR } from '@/lib/messages';
import { noSeAbrio, noSeAbrioEl, textoListoAbrirYa, textosAbrirYa } from '@/lib/panel/clases/abrir-ya';

const v = { vistaHasta: '2026-12-15', abiertosAntes: [] as string[], descansa: [6], descansosConClase: [] as string[] };
/** Los días cortos van con espacio que no parte. */
const n = (s: string) => s.replaceAll('\u00a0', ' ');

describe('lo que dice «Abrir ya» (spec 6.2; `dias6`)', () => {
  it('el primero que no ven: sin pista, solo ese', () => {
    const t = textosAbrirYa('2026-12-16', v);
    expect(t).toMatchObject({ titulo: '¿Abrir ya el miércoles 16?', pista: null, etiqueta: 'Se abre hoy', boton: 'Abrir el miércoles 16' });
    expect(n(t.dias)).toBe('Mié 16');
  });
  it('con días antes: la pista abre en «Solo»; «Desde» los nombra y el botón los cuenta', () => {
    const solo = textosAbrirYa('2026-12-17', v);
    expect(solo).toMatchObject({ pista: { solo: 'Solo el jueves 17', desde: 'Desde el miércoles 16' }, etiqueta: 'Se abre hoy', boton: 'Abrir el jueves 17' });
    expect(n(solo.dias)).toBe('Jue 17');
    const desde = textosAbrirYa('2026-12-17', v, 'desde');
    expect(desde).toMatchObject({ etiqueta: 'Se abren hoy', boton: 'Abrir los dos días' });
    expect(n(desde.dias)).toBe('Mié 16 y Jue 17');
    expect(desde.dias).not.toContain('Mié 16');
  });
  it('hasta tres días se nombran; con más, del primero al último (el domingo de descanso no cuenta)', () => {
    const tres = textosAbrirYa('2026-12-18', v, 'desde');
    expect(n(tres.dias)).toBe('Mié 16, Jue 17 y Vie 18');
    expect(tres.boton).toBe('Abrir los tres días');
    const mas = textosAbrirYa('2026-12-22', v, 'desde'); // 16, 17, 18, 19, (20 descansa), 21 y 22
    expect(n(mas.dias)).toBe('Del mié 16 al mar 22');
    // Como el dibujo (`c1-c.js:124`): «al» no se queda solo al final del renglón.
    expect(mas.dias).toContain('al\u00a0mar\u00a022');
    expect(mas.boton).toBe('Abrir los seis días');
    expect(mas.pista?.desde).toBe('Desde el miércoles 16');
  });
  it('el domingo de descanso con una clase agregada sí cuenta', () => {
    const t = textosAbrirYa('2026-12-21', { ...v, abiertosAntes: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'], descansosConClase: ['2026-12-20'] }, 'desde');
    expect(t).toMatchObject({ pista: { solo: 'Solo el lunes 21', desde: 'Desde el domingo 20' }, etiqueta: 'Se abren hoy' });
    expect(n(t.dias)).toBe('Dom 20 y Lun 21');
  });
  it('el «Listo»: «hasta el» solo con los de antes', () => {
    expect(textoListoAbrirYa('2026-12-17')).toBe('Listo. Las alumnas ya pueden reservar hasta el jueves 17.');
    expect(textoListoAbrirYa('2026-12-17', false)).toBe('Listo. Las alumnas ya pueden reservar el jueves 17.');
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
