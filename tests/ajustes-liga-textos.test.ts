import { describe, expect, it } from 'vitest';
import { NOMBRE_DOCUMENTO, dicenLosTextos, dicenOtraCosa, ligaDeEnTextos, saleHojaDeTerminos } from '@/lib/panel/ajustes/liga-textos';
import { hrefEnTextos } from '@/lib/panel/textos-ajuste';

describe('el aviso de los Términos y su botón (C5; lo usa C4)', () => {
  it('la dirección es la de C6: el documento y la sección (`?parte=`)', () => {
    expect(hrefEnTextos({ documento: 'terminos', seccion: 'Política de Cancelación' })).toBe('/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n');
  });

  it('cómo lo dice la hoja y a dónde lleva', () => {
    const e = { documento: 'terminos' as const, seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' };
    expect(dicenLosTextos(e)).toBe('Los Términos dicen "hasta 6 horas antes"');
    expect(dicenLosTextos({ documento: 'privacidad', seccion: 'Datos', dice: '30 días' })).toBe('El Aviso de privacidad dice "30 días"');
    expect(NOMBRE_DOCUMENTO.privacidad.abrir).toBe('Abrir el Aviso de privacidad');
    expect(ligaDeEnTextos([e, { ...e, dice: 'menos de 6 horas' }])).toEqual({
      href: '/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n',
      texto: 'Abrir los Términos',
    });
    expect(ligaDeEnTextos([])).toBeNull();
  });

  it('la hoja de Políticas «Los Términos dicen otra cosa» (grupo F): comillas angulares, el primer lugar', () => {
    const e = { documento: 'terminos' as const, seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' };
    expect(dicenOtraCosa([e, { ...e, dice: 'menos de 6 horas' }])).toEqual({ titulo: 'Los Términos dicen otra cosa', renglon: 'Dicen «hasta 6 horas antes».' });
    expect(dicenOtraCosa([])).toBeNull();
  });

  it('«Los Términos dicen otra cosa» solo para quien puede abrirlos (textos.editar) y con Textos legales encendido', () => {
    // La usan Políticas y Paquetes: con `politicas.editar` o con `paquetes.editar`, sin `textos.editar` no sale.
    for (const editar of ['politicas.editar', 'paquetes.editar']) {
      const con = new Set([editar, 'textos.editar']);
      const sin = new Set([editar]);
      expect(saleHojaDeTerminos(con, { existe: true, forzada: false })).toBe(true);
      // Sin el permiso, «Abrir los Términos» llevaría a «No tienes acceso»: el «Listo · Deshacer» de siempre.
      expect(saleHojaDeTerminos(sin, { existe: true, forzada: false })).toBe(false);
      expect(saleHojaDeTerminos(sin, { existe: false, forzada: true })).toBe(false);
      expect(saleHojaDeTerminos(con, { existe: false, forzada: false })).toBe(false);
      expect(saleHojaDeTerminos(con, { existe: false, forzada: true })).toBe(true);
    }
  });
});
