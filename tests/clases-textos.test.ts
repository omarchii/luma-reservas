import { describe, expect, it } from 'vitest';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import { cuandoEsElDia, dejaVieja, intentar, sinDetalle, sinInternet, textoDeFallo, yLesAvisamos } from '@/lib/panel/clases/textos';

describe('lo que comparten las hojas de Clases', () => {
  it('el error: el del servidor si dice qué pasó; si no, la frase de la hoja', () => {
    expect(textoDeFallo({ message: 'A esa hora ya hay otra clase.' }, 'No se pudo mover. Vuelve a intentar.')).toBe('A esa hora ya hay otra clase.');
    for (const m of [GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR, '']) expect(textoDeFallo({ message: m }, 'No se pudo.')).toBe('No se pudo.');
    expect(textoDeFallo(null, 'No se pudo.')).toBe('No se pudo.');
    expect([GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR].every(sinDetalle)).toBe(true);
    expect(sinDetalle('Este día ya pasó.')).toBe(false);
  });

  it('lo de atrás quedó viejo si no llegó respuesta o el servidor dijo qué pasó; no tras un error general ni si salió bien', () => {
    expect(dejaVieja(null)).toBe(true);
    expect(dejaVieja({ ok: false, message: 'Esta clase ya empezó.' })).toBe(true);
    expect(dejaVieja({ ok: false, message: GENERIC_ERROR })).toBe(false);
    expect(dejaVieja({ ok: true })).toBe(false);
  });

  it('sin respuesta (sin internet, o la acción tronó) es null', async () => {
    await expect(intentar(async () => 3)).resolves.toBe(3);
    await expect(intentar(async () => Promise.reject(new TypeError('Failed to fetch')))).resolves.toBeNull();
  });

  it('sin internet: qué no se pudo y qué hacer', () => {
    expect(sinInternet('No se pudo cancelar la clase de las 8:00 AM')).toBe('No se pudo cancelar la clase de las 8:00 AM. Revisa tu internet y vuelve a intentar.');
  });

  it('a cuántas se les avisó y de qué día se habla', () => {
    expect(yLesAvisamos(0)).toBe('');
    expect(yLesAvisamos(1)).toBe(' y le avisamos a una alumna');
    expect(yLesAvisamos(4)).toBe(' y les avisamos a las 4 alumnas');
    expect(cuandoEsElDia('2026-12-09', '2026-12-09')).toBe('Hoy');
    expect(cuandoEsElDia('2026-12-10', '2026-12-09')).toBe('El jueves 10');
  });
});
