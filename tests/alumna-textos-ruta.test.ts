import { describe, expect, it } from 'vitest';
import * as pendientes from '@/lib/alumna/textos-pendientes';
import {
  AVISO_TEXTOS, MIENTRAS_LO_LEIAS, NO_SE_PUDO_GUARDAR, TEXTOS_PATH, destinoTrasTextos, entrarDesdeTextos, graciasTextos, rutaATextos, saludoTextos, textoAcepto, tituloDeTextos, valeDesde,
} from '@/lib/alumna/textos-ruta';

describe('a /textos y de regreso', () => {
  it('lleva a donde iba, sin salir de la app ni volver a /textos', () => {
    expect(rutaATextos('/mis-clases')).toBe('/textos?volver=%2Fmis-clases');
    expect(rutaATextos('/clase/abc?dia=2026-12-10')).toBe('/textos?volver=%2Fclase%2Fabc%3Fdia%3D2026-12-10');
    expect(rutaATextos('/')).toBe('/textos');
    expect(rutaATextos(null)).toBe('/textos');
    expect(rutaATextos('//otro.mx')).toBe('/textos');
    expect(rutaATextos('/textos?volver=%2Fcuenta')).toBe('/textos');
    expect(rutaATextos('/cuenta?_rsc=1x2y')).toBe('/textos?volver=%2Fcuenta');
    expect(destinoTrasTextos('/mis-clases')).toBe('/mis-clases');
    expect(destinoTrasTextos('/clase/abc')).toBe('/clase/abc');
    expect(destinoTrasTextos(['/a', '/b'])).toBe('/');
    expect(destinoTrasTextos('/textos')).toBe('/');
    expect(destinoTrasTextos('/textos/')).toBe('/');
    expect(destinoTrasTextos('/panel')).toBe('/');
    expect(destinoTrasTextos('/entrar')).toBe('/');
    expect(destinoTrasTextos('https://otro.mx')).toBe('/');
    expect(destinoTrasTextos(undefined)).toBe('/');
    expect(entrarDesdeTextos('/mis-clases')).toBe('/entrar?volver=%2Fmis-clases');
    expect(entrarDesdeTextos('/')).toBe('/entrar');
    expect(entrarDesdeTextos('https://otro.mx')).toBe('/entrar');
  });

  it('los textos de la pantalla (spec 10, renglones 803-818)', () => {
    expect(tituloDeTextos(['terminos'])).toBe('Cambiamos nuestros términos');
    expect(tituloDeTextos(['privacidad'])).toBe('Cambiamos nuestro aviso de privacidad');
    expect(tituloDeTextos(['terminos', 'privacidad'])).toBe('Cambiamos dos de nuestros textos');
    expect(textoAcepto(1)).toBe('Acepto');
    expect(textoAcepto(2)).toBe('Acepto los dos');
    expect(saludoTextos('Sofía', 1)).toBe('Hola, Sofía. Antes de seguir, léelo y dinos si estás de acuerdo.');
    expect(saludoTextos('Sofía', 2)).toBe('Hola, Sofía. Antes de seguir, léelos y dinos si estás de acuerdo.');
    expect(graciasTextos('Sofía')).toBe('Gracias, Sofía. Ya puedes seguir.');
    expect(graciasTextos(' ')).toBe('Gracias. Ya puedes seguir.');
    expect(valeDesde('2026-12-09')).toBe('Vale desde el 9 de diciembre de 2026');
    expect(NO_SE_PUDO_GUARDAR).toBe('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    expect(AVISO_TEXTOS).toBe('luma:aviso-textos');
  });

  it('textos-pendientes sigue dando los mismos nombres', () => {
    expect(pendientes.TEXTOS_PATH).toBe(TEXTOS_PATH);
    expect(pendientes.MIENTRAS_LO_LEIAS).toBe(MIENTRAS_LO_LEIAS);
  });
});
