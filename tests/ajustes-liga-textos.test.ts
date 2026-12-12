import { describe, expect, it } from 'vitest';
import { NOMBRE_DOCUMENTO, dicenLosTextos, dicenOtraCosa, ligaDeEnTextos } from '@/lib/panel/ajustes/liga-textos';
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
});
