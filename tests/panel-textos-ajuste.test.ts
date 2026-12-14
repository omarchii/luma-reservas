import { describe, expect, it } from 'vitest';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { DEFAULT_LEGAL_TEXTS } from '@/lib/legal/texts';
import { CONTACTO, aTexto, campoDelError, contenidoCon, deTexto, elegidaDe, etiquetaSeccion, fraseCuenta, hayCambios, hrefEnTextos, hrefSeccion, resumenDoc, sinContacto, textoListo } from '@/lib/panel/textos-ajuste';

const ter = { documento: 'terminos', titulo: 'Términos y condiciones', version: '2026-12', actualizado: '2026-10-31', intro: DEFAULT_LEGAL_TEXTS.terminos.intro, secciones: DEFAULT_LEGAL_TEXTS.terminos.secciones, marca: 'm' } satisfies TextoAjuste;
const sal = { documento: 'permisoSalud', titulo: 'Permiso de salud', version: '2026-12', texto: 'Acepto que LÜMA guarde estos datos de salud para cuidar mi clase.', marca: 's' } satisfies TextoAjuste;

describe('Textos legales, sin pantalla', () => {
  it('cada sección va y vuelve igual del texto llano (Términos y Privacidad de arranque)', () => {
    for (const doc of [DEFAULT_LEGAL_TEXTS.terminos, DEFAULT_LEGAL_TEXTS.privacidad]) {
      for (const s of doc.secciones) expect(deTexto(aTexto(s.bloques))).toEqual(s.bloques);
    }
  });

  it('las reglas del texto llano: punto con «• », título de lista pegado, renglón vacío entre bloques', () => {
    expect(deTexto('Esperamos que:\n\n• Llegues a tiempo\n• Silencies tu celular')).toEqual([
      { tipo: 'parrafo', texto: 'Esperamos que:' },
      { tipo: 'lista', titulo: '', items: ['Llegues a tiempo', 'Silencies tu celular'] },
    ]);
    expect(deTexto('Trae contigo\n- Agua\nNosotros proporcionamos\n* Toallas')).toEqual([
      { tipo: 'lista', titulo: 'Trae contigo', items: ['Agua'] },
      { tipo: 'lista', titulo: 'Nosotros proporcionamos', items: ['Toallas'] },
    ]);
    expect(deTexto(`Escríbenos.\n${CONTACTO}`)).toEqual([{ tipo: 'parrafo', texto: 'Escríbenos.' }, { tipo: 'contacto' }]);
    expect(deTexto('Uno\r\nDos\r\n\r\n\r\n')).toEqual([{ tipo: 'parrafo', texto: 'Uno' }, { tipo: 'parrafo', texto: 'Dos' }]);
    // Un punto vacío se manda tal cual: el servidor dice «Hay un punto de la lista vacío.».
    expect(deTexto('• ')).toEqual([{ tipo: 'lista', titulo: '', items: [''] }]);
  });

  it('a qué sección llega: por número, «intro» o el título que manda Políticas', () => {
    expect(elegidaDe({ seccion: 'intro' }, ter)).toBe('intro');
    expect(elegidaDe({ seccion: '2' }, ter)).toBe(1);
    expect(elegidaDe({ seccion: '99' }, ter)).toBeNull();
    expect(elegidaDe({ parte: 'Política de Cancelación' }, ter)).toBe(ter.secciones.findIndex((s) => s.titulo === 'Política de Cancelación'));
    expect(elegidaDe({ parte: 'Introducción' }, ter)).toBe('intro');
    expect(elegidaDe({ parte: 'No existe' }, ter)).toBeNull();
    expect(elegidaDe({}, ter)).toBeNull();
    expect(hrefEnTextos({ documento: 'terminos', seccion: 'Política de Cancelación' })).toBe('/panel/ajustes/textos/terminos?parte=Pol%C3%ADtica%20de%20Cancelaci%C3%B3n');
    expect(hrefSeccion('privacidad', 'intro')).toBe('/panel/ajustes/textos/privacidad?seccion=intro');
    expect(hrefSeccion('terminos', 1)).toBe('/panel/ajustes/textos/terminos?seccion=2');
    expect(etiquetaSeccion('terminos', 1)).toBe('Términos · sección 2');
    expect(etiquetaSeccion('privacidad', 'intro')).toBe('Privacidad · introducción');
  });

  it('el renglón de cada tarjeta (`LG` del dibujo)', () => {
    expect(resumenDoc(ter)).toBe(`${ter.secciones.length} secciones · 31 de octubre de 2026`);
    expect(resumenDoc(sal)).toBe('Una frase');
    expect(resumenDoc({ ...sal, texto: 'Uno. Dos.' })).toBe('Un párrafo');
    // El permiso no guarda fecha: la da su versión cuando es de un día (la de un cambio de fondo).
    expect(resumenDoc({ ...sal, version: '2026-10-31' })).toBe('Una frase · 31 de octubre de 2026');
    expect(resumenDoc({ ...sal, version: '2026-10-31.2' })).toBe('Una frase · 31 de octubre de 2026');
  });

  it('lo que se manda: solo cambia la sección elegida; sin cambio no se guarda', () => {
    const i = 1;
    const c = contenidoCon(ter, i, ' Nuevo título ', 'Hola.');
    if (!('secciones' in c)) throw new Error('Términos lleva secciones');
    expect(c.intro).toBe(ter.intro);
    expect(c.secciones[i]).toEqual({ titulo: 'Nuevo título', bloques: [{ tipo: 'parrafo', texto: 'Hola.' }] });
    expect(c.secciones.filter((_, j) => j !== i)).toEqual(ter.secciones.filter((_, j) => j !== i));
    expect(contenidoCon(ter, 'intro', '', ' Otra intro ')).toMatchObject({ intro: 'Otra intro' });
    expect(contenidoCon(sal, null, '', ' Texto ')).toEqual({ texto: 'Texto' });
    expect(hayCambios(ter, i, ter.secciones[i].titulo, aTexto(ter.secciones[i].bloques))).toBe(false);
    expect(hayCambios(ter, i, ter.secciones[i].titulo, `${aTexto(ter.secciones[i].bloques)}\n\n`)).toBe(false);
    expect(hayCambios(ter, i, 'Otro', aTexto(ter.secciones[i].bloques))).toBe(true);
    expect(hayCambios(sal, null, '', sal.texto)).toBe(false);
  });

  it('el contacto no se enseña en la caja y se conserva al guardar, en su lugar', () => {
    const k = ter.secciones.findIndex((s) => s.bloques.some((b) => b.tipo === 'contacto'));
    const s = ter.secciones[k];
    const enLaCaja = sinContacto(aTexto(s.bloques));
    expect(enLaCaja).not.toContain(CONTACTO);
    expect(enLaCaja).toBe('¿Tienes preguntas sobre estos términos? Estamos aquí para ayudarte:');
    // Lo que se manda vuelve a llevar el contacto donde estaba: sin cambio, nada que guardar.
    expect(hayCambios(ter, k, s.titulo, enLaCaja)).toBe(false);
    const c = contenidoCon(ter, k, s.titulo, `${enLaCaja}\n\nOtro párrafo.`);
    if (!('secciones' in c)) throw new Error('Términos lleva secciones');
    expect(c.secciones[k].bloques).toEqual([s.bloques[0], { tipo: 'parrafo', texto: 'Otro párrafo.' }, { tipo: 'contacto' }]);
    // Una sección sin contacto no lo gana.
    const c2 = contenidoCon(ter, 1, ter.secciones[1].titulo, 'Hola.');
    if (!('secciones' in c2)) throw new Error('Términos lleva secciones');
    expect(c2.secciones[1].bloques).toEqual([{ tipo: 'parrafo', texto: 'Hola.' }]);
  });

  it('el «Listo» de cada caso (sin «Deshacer»)', () => {
    expect(textoListo('terminos', 'correccion')).toBe('Listo. Los Términos ya están al día.');
    expect(textoListo('terminos', 'fondo')).toBe('Listo. Se les pedirá aceptarlos al entrar.');
    expect(textoListo('privacidad', 'correccion')).toBe('Listo. El Aviso de privacidad ya está al día.');
    expect(textoListo('privacidad', 'fondo')).toBe('Listo. Se les pedirá aceptarlo al entrar.');
    expect(textoListo('permisoSalud', 'correccion')).toBe('Listo. El Permiso de salud ya está al día.');
    expect(textoListo('permisoSalud', 'fondo')).toBe('Listo. Les avisamos en su app.');
  });

  it('el error del servidor va junto a su campo', () => {
    expect(campoDelError('contenido.secciones.1.titulo')).toBe('titulo');
    expect(campoDelError('contenido.secciones.1.bloques')).toBe('texto');
    expect(campoDelError('contenido.secciones.1.bloques.0.items.2')).toBe('texto');
    expect(campoDelError('contenido.secciones.1.bloques.0.titulo')).toBe('texto');
    expect(campoDelError('contenido.intro')).toBe('texto');
    expect(campoDelError('contenido.texto')).toBe('texto');
    expect(campoDelError('contenido')).toBeNull();
    expect(campoDelError(undefined)).toBeNull();
  });

  it('la cuenta de alumnas en la hoja', () => {
    expect(fraseCuenta(38)).toBe('Se les pedirá aceptarlo a 38 alumnas');
    expect(fraseCuenta(1)).toBe('Se le pedirá aceptarlo a 1 alumna');
    expect(fraseCuenta(0)).toBe('Hoy no hay alumnas a quienes pedírselo');
    expect(fraseCuenta(null)).toBe('Se les pide aceptarlo al entrar');
  });
});
