import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TextosCuerpo, type LecturaPendientes } from '@/app/alumna/textos/textos-cuerpo';
import type { TextoPendiente } from '@/lib/alumna/textos-pendientes';
import { DEFAULT_LEGAL_TEXTS } from '@/lib/legal/texts';

const ter: TextoPendiente = { documento: 'terminos', titulo: 'Términos y condiciones', desde: '2026-12-09', partes: ['Política de Cancelación', 'Paquetes'], sinPartes: null, texto: DEFAULT_LEGAL_TEXTS.terminos };
const pri: TextoPendiente = { documento: 'privacidad', titulo: 'Aviso de privacidad', desde: '2026-11-20', partes: [], sinPartes: null, texto: DEFAULT_LEGAL_TEXTS.privacidad };
const lista = (...p: TextoPendiente[]): LecturaPendientes => ({ tipo: 'lista', datos: { version: '2026-12-09', pendientes: p } });
const nada = () => undefined;
const pinta = (lectura: LecturaPendientes, extra: { error?: string | null; guardando?: boolean; escribenos?: string | null } = {}) =>
  renderToStaticMarkup(
    <TextosCuerpo
      nombre="Sofía"
      lectura={lectura}
      guardando={extra.guardando ?? false}
      error={extra.error ?? null}
      escribenos={extra.escribenos === undefined ? 'https://wa.me/5219981234567?text=Hola' : extra.escribenos}
      alAceptar={nada}
      alLeer={nada}
      alSalir={nada}
      alReintentar={nada}
    />,
  );

describe('Aceptar los textos (textos6)', () => {
  it('uno: su título, la tarjeta con las partes, «Acepto» y lo de abajo', () => {
    const h = pinta(lista(ter));
    expect(h).toContain('Cambiamos nuestros términos');
    expect(h).toContain('Vale desde el 9 de diciembre de 2026');
    expect(h).toContain('Qué partes cambiaron');
    expect(h).toContain('Política de Cancelación');
    expect(h).toContain('Leer el texto completo');
    expect(h).toContain('>Acepto<');
    expect(h).toContain('Tus clases reservadas siguen en pie.');
    expect(h).toContain('Escríbenos');
    expect(h).toContain('Ahora no');
    // Con una sola tarjeta no hace falta decir de cuál es.
    expect(h).not.toContain('aria-describedby="texto-');
    // El saludo va, escondido en celular (lo esconde la clase; spec 3).
    expect(h).toContain('Hola, Sofía. Antes de seguir, léelo y dinos si estás de acuerdo.');
  });

  it('dos: «Acepto los dos»; Privacidad solo quitó secciones y va sin lista', () => {
    const h = pinta(lista(ter, pri));
    expect(h).toContain('Cambiamos dos de nuestros textos');
    expect(h).toContain('Acepto los dos');
    expect(h.match(/Qué partes cambiaron/g)).toHaveLength(1);
    // Cada «Leer el texto completo» dice de cuál texto es.
    expect(h).toContain('aria-describedby="texto-terminos"');
    expect(h).toContain('aria-describedby="texto-privacidad"');
  });

  it('solo Privacidad', () => {
    expect(pinta(lista(pri))).toContain('Cambiamos nuestro aviso de privacidad');
  });

  it('con error, el error toma el lugar de «Tus clases…» (D-54) y el botón lo apunta', () => {
    const h = pinta(lista(ter), { error: 'No se pudo guardar. Revisa tu internet y vuelve a intentar.' });
    expect(h).toContain('role="alert"');
    expect(h).toContain('aria-describedby="textos-error"');
    expect(h).not.toContain('Tus clases reservadas siguen en pie.');
    expect(h).toContain('Escríbenos');
  });

  it('guardando: el botón lo dice y no se toca dos veces', () => {
    const h = pinta(lista(ter), { guardando: true });
    expect(h).toContain('Guardando…');
    expect(h).toContain('aria-busy="true"');
  });

  it('cargando, como el dibujo: «Cargando…» a la vista y sin ligas', () => {
    const c = pinta({ tipo: 'cargando' });
    expect(c).toContain('Cargando…');
    expect(c).not.toContain('Escríbenos');
    expect(c).not.toContain('Ahora no');
  });

  it('no se pudo cargar (C4): el tropiezo, «Intentar de nuevo» y «Ahora no» (nunca sin salida), sin «Escríbenos»', () => {
    const n = pinta({ tipo: 'nocarga' });
    expect(n).toContain('>No pudimos cargar los textos<');
    expect(n).toContain('Revisa tu internet y vuelve a intentar.');
    expect(n).toContain('Intentar de nuevo');
    expect(n).toContain('Ahora no');
    expect(n).not.toContain('Escríbenos');
  });

  it('sin contacto del estudio (C2), «Escríbenos» no sale (no hay a dónde) y queda «Ahora no» sola', () => {
    const h = pinta(lista(ter), { escribenos: null });
    expect(h).not.toContain('Escríbenos');
    expect(h).toContain('Ahora no');
  });

  it('sin partes que nombrar (C3): una frase si se quitaron partes, otra si solo cambió el orden; si no se sabe, nada', () => {
    const quito = pinta(lista({ ...pri, sinPartes: 'quito' }));
    expect(quito).toContain('Quitamos algunas partes. Lo demás sigue igual.');
    expect(quito).toContain('lucide-minus');
    expect(quito).not.toContain('Qué partes cambiaron');
    const orden = pinta(lista({ ...pri, sinPartes: 'orden' }));
    expect(orden).toContain('Cambiamos el orden de algunas partes. El texto es el mismo.');
    expect(orden).toContain('lucide-arrow-up-down');
    const nada = pinta(lista(pri));
    expect(nada).not.toMatch(/Quitamos|Cambiamos el orden|Qué partes cambiaron/);
    expect(nada).toContain('Leer el texto completo');
    // Con partes, la lista y ninguna frase.
    expect(pinta(lista({ ...ter, sinPartes: 'quito' }))).not.toContain('Quitamos');
  });

  it('cambió algo más mientras leía (C4): con uno, «lo… Revísalo»; con dos, «los… Revísalos»; sin «Tus clases…»', () => {
    const uno = pinta(lista(ter), { error: 'Mientras lo leías cambiamos algo más. Revísalo otra vez.' });
    expect(uno).toContain('Mientras lo leías cambiamos algo más. Revísalo otra vez.');
    expect(uno).not.toContain('Tus clases reservadas siguen en pie.');
    expect(pinta(lista(ter, pri), { error: 'Mientras lo leías cambiamos algo más. Revísalo otra vez.' })).toContain('Mientras los leías cambiamos algo más. Revísalos otra vez.');
  });

  it('con una ventana encima, el botón se apaga solo en tableta', () => {
    const h = renderToStaticMarkup(
      <TextosCuerpo nombre="Sofía" lectura={lista(ter)} guardando={false} error={null} escribenos={null} tapado alAceptar={nada} alLeer={nada} alSalir={nada} alReintentar={nada} />,
    );
    expect(h).toContain('min-[600px]:max-lg:opacity-0');
    expect(pinta(lista(ter))).not.toContain('min-[600px]:max-lg:opacity-0');
  });
});
