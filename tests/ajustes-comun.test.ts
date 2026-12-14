import { describe, expect, it } from 'vitest';
import { NO_SE_GUARDO, brinco, conDetalle, intentar, loNuevo, refrescaSiChoca, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';

describe('lo común al guardar en Ajustes', () => {
  it('el error del servidor si dice qué pasó; si no, el del dibujo (err3, p3-linea.js:54)', () => {
    expect(textoDeFallo({ message: 'Alguien cambió esto mientras lo veías.' })).toBe('Alguien cambió esto mientras lo veías.');
    for (const m of [GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR, '']) expect(textoDeFallo({ message: m })).toBe(NO_SE_GUARDO);
    expect(textoDeFallo(null)).toBe('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    expect(conDetalle('Elige de 1 a 60 días.')).toBe(true);
    expect(conDetalle(GENERIC_ERROR)).toBe(false);
  });

  it('sin respuesta (sin internet, o la acción tronó) es null', async () => {
    await expect(intentar(async () => 3)).resolves.toBe(3);
    await expect(intentar(() => Promise.reject(new TypeError('Failed to fetch')))).resolves.toBeNull();
  });

  it('lo nuevo solo viene con el choque «mientras lo veías»', () => {
    expect(loNuevo<{ n: number }>({ ok: false, message: 'Alguien cambió esto mientras lo veías.', code: 'conflict', actual: { n: 2 } })).toEqual({ n: 2 });
    expect(loNuevo({ ok: false, message: 'Elige de 1 a 60 días.' })).toBeNull();
    // Un choque sin lo de ahora (otro ConflictError) también es null, no undefined.
    expect(loNuevo({ ok: false, message: 'Ya hay uno igual.', code: 'conflict' })).toBeNull();
    expect(loNuevo({ ok: true, data: 1 })).toBeNull();
    expect(loNuevo(null)).toBeNull();
  });

  it('«Deshacer» que choca vuelve a leer la pantalla, para que lo nuevo se vea (spec 9); si guarda o falla por otra cosa, no', async () => {
    let lecturas = 0;
    const refresca = () => void lecturas++;
    const choque = { ok: false as const, message: 'Alguien cambió esto mientras lo veías.', code: 'conflict' as const, actual: { n: 2 } };
    expect(await refrescaSiChoca(refresca, async () => choque)()).toBe(choque);
    expect(lecturas).toBe(1);
    await refrescaSiChoca(refresca, async () => ({ ok: true as const, data: 1 }))();
    await refrescaSiChoca(refresca, async () => ({ ok: false as const, message: 'Elige de 1 a 60 días.' }))();
    expect(lecturas).toBe(1);
  });

  it('el brinquito de la opción elegida; con movimiento reducido, nada', () => {
    expect(brinco(true, true)).toEqual({});
    expect(brinco(false, true)).toMatchObject({ initial: false, animate: { scale: [0.94, 1] } });
    expect(brinco(null, false)).toMatchObject({ animate: { scale: 1 } });
  });
});
