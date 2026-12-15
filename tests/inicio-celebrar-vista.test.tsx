import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';
import { hrefDeClase } from '@/lib/equipo/inicio/enlaces';
import type { PermissionKey } from '@/lib/permissions/catalog';

// `hoja-alumna-clase.tsx` (de donde sale `TelefonoConLigas`) trae sus acciones, que leen la sesión de Next.
vi.mock('@/app/panel/clases/actions', () => ({}));
// `hoja-celebrar.tsx` trae `ENTRADAS_ALUMNAS`, que con Alumnas ya son sus hojas de verdad: también traen sus acciones.
vi.mock('@/app/panel/alumnas/actions', () => ({}));

const { VistaCelebrar } = await import('@/app/panel/inicio/celebrar');
const { cuandoViene, senaEscrita, tituloDeHoja } = await import('@/app/panel/inicio/celebrar-textos');
const { ContenidoCelebrar, destinosDeHoja } = await import('@/app/panel/inicio/hoja-celebrar');
const { seConfunde } = await import('@/app/panel/inicio/nombres');
const { TelefonoDeHoja } = await import('@/app/panel/inicio/telefono-de-hoja');

const AHORA = new Date('2026-12-09T13:52:00Z'); // 8:52 del miércoles 9 en Cancún
const GERENCIA: PermissionKey[] = ['clases.ver_todas', 'alumnas.ver'];
const COACH: PermissionKey[] = ['clases.ver_propias'];
/** Sin los espacios que no parten el renglón: aquí importa lo que se lee. */
const leido = (t: string) => t.replaceAll('\u00a0', ' ');
const html = (e: ReactElement) => leido(renderToStaticMarkup(e));
/** Lo que se lee, sin etiquetas. */
const texto = (h: string) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
/**
 * Los renglones de apoyo de una hoja que se ven en celular (menos de 600) y en tableta o computadora: cada `Pie`, con la
 * caja que lo esconde en un ancho (`min-[600px]:hidden`, solo en celular; `max-[600px]:hidden`, desde la tableta).
 */
function renglonesPorAncho(h: string) {
  const todos = [...h.matchAll(/(?:<div class="([^"]*)">)?<p class="[^"]*justify-center[^"]*">.*?<span(?: class="[^"]*")?>(.*?)<\/span><\/p>/g)].map((m) => ({ caja: m[1] ?? '', texto: m[2] }));
  return {
    celular: todos.filter((r) => !r.caja.includes('max-[600px]:hidden')).map((r) => r.texto),
    grande: todos.filter((r) => !r.caja.includes('min-[600px]:hidden')).map((r) => r.texto),
  };
}

const una = (name: string, mas: Partial<Celebrar> = {}): Celebrar => ({
  alumna: { id: `a-${name}`, name, lastName: 'Canul', image: null },
  sena: 'primera',
  tambien: null,
  numero: 1,
  clase: { id: 'c1', localDate: '2026-12-09', time: '09:00', startsAt: AHORA, terminada: false, coach: { id: 'k', name: 'Mary Tere', short: 'Mary Tere', first: 'Mary', photo: '/fotos/mary-sm.webp' } },
  telefono: '+52 998 333 4444',
  ...mas,
});
const primera = una('Regina');
const meta = una('Sofía', { sena: 'meta', numero: 25 });
const cumple = una('Valentina', { sena: 'cumple', numero: 7 });
const noViene = una('Gabriela', { sena: 'cumple', numero: null, clase: null });
const CUATRO = [primera, meta, cumple, noViene];

describe('lo que dice cada una', () => {
  it('cuándo viene: la hora sola', () => {
    const a = (time: string) => cuandoViene({ clase: { ...primera.clase!, time } });
    expect([a('09:00'), a('13:00'), cuandoViene(noViene)].map(leido)).toEqual(['9:00 AM', '1:00 PM', 'No viene hoy']);
  });
  it('su seña en palabras y el título de su hoja', () => {
    expect(CUATRO.map(senaEscrita).map(leido)).toEqual(['Primera clase', 'Su clase 25', 'Cumple años', 'Cumple años']);
    expect(CUATRO.map(tituloDeHoja).map(leido)).toEqual(['Primera clase de Regina', 'Clase 25 de Sofía', 'Cumpleaños de Valentina', 'Cumpleaños de Gabriela']);
  });
  it('dos con el mismo nombre se confunden; ella consigo misma y las que también comparten apellido, no', () => {
    const canul = { name: 'Regina', lastName: 'Canul' };
    const rios = { name: 'Regina', lastName: 'Ríos' };
    const sofia = { name: 'Sofía', lastName: 'Canul' };
    expect([canul, rios, sofia].map((x) => seConfunde(x, [canul, rios, sofia]))).toEqual([true, true, false]);
    expect(seConfunde(canul, [canul, { ...canul }, sofia])).toBe(false);
  });
});

describe('la tira', () => {
  const vista = (datos: Celebrar[]) => html(<VistaCelebrar datos={datos} quien="estudio" permisos={GERENCIA} ahora={AHORA} />);
  it('sin nadie, la sección no sale', () => {
    expect(vista([])).toBe('');
  });
  it('cuántas son y, de cada una, quién, su seña y cuándo, una vez cada cosa, en el orden que llegan', () => {
    const h = vista(CUATRO);
    expect(h).toContain('Para celebrar hoy');
    expect(h).toContain(' · 4');
    expect(h.match(/<li/g)).toHaveLength(4);
    const botones = h.match(/<button.*?<\/button>/g)!.map(texto);
    expect(botones).toEqual(['|R|Regina|Primera clase|9:00 AM|', '|S|Sofía|Su clase 25|9:00 AM|', '|V|Valentina|Cumple años|9:00 AM|', '|G|Gabriela|Cumple años|No viene hoy|']);
    expect([...h.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1])).toEqual(['Regina, Primera clase, 9:00 AM', 'Sofía, Su clase 25, 9:00 AM', 'Valentina, Cumple años, 9:00 AM', 'Gabriela, Cumple años, No viene hoy']);
    expect(h.match(/aria-haspopup="dialog"/g)).toHaveLength(4);
  });
  it('su seña y su hora no parten; el nombre, en dos renglones como mucho', () => {
    const h = vista(CUATRO);
    // Cada una: la seña y la hora en un renglón cada una (aunque la letra sea más ancha), y el nombre cortado al segundo.
    expect(h.match(/<span class="[^"]*whitespace-nowrap[^"]*">/g)).toHaveLength(8);
    expect(h.match(/<span class="[^"]*line-clamp-2[^"]*">/g)).toHaveLength(4);
  });
  it('con foto, su foto; sin ella, su inicial', () => {
    const h = vista([una('Regina', { alumna: { ...primera.alumna, image: '/fotos/regina-sm.webp' } })]);
    expect(h).toContain('src="/fotos/regina-sm.webp"');
    expect(texto(h)).not.toContain('|R|');
  });
  it('dos con el mismo nombre llevan apellido; las demás, no', () => {
    const h = texto(vista([primera, una('Regina', { alumna: { id: 'otra', name: 'Regina', lastName: 'Ríos', image: null } }), meta]));
    for (const n of ['|Regina Canul|', '|Regina Ríos|', '|Sofía|']) expect(h).toContain(n);
  });
});

describe('su hoja (spec, sección 6)', () => {
  const TODO = { clase: hrefDeClase, ficha: (id: string) => `/ficha/${id}` };
  const dentro = (x: Celebrar, { quien = 'estudio', permisos = GERENCIA, destinos = TODO }: { quien?: 'estudio' | 'coach'; permisos?: PermissionKey[]; destinos?: ReturnType<typeof destinosDeHoja> } = {}) =>
    html(<ContenidoCelebrar x={x} quien={quien} permisos={permisos} destinos={destinos} />);

  it('si viene: el boleto de su clase, qué hacer y «Abrir su clase»; sin teléfono', () => {
    for (const [x, frase] of [[primera, 'Recíbela y enséñale el reformer.'], [meta, 'Es una meta de Tu camino: felicítala.'], [cumple, 'Felicítala cuando llegue.']] as const) {
      const h = dentro(x);
      expect(h).toContain('data-boleto=""');
      for (const t of ['Hoy', '9:00 AM', 'con Mary Tere', frase, 'Abrir su clase']) expect(texto(h)).toContain(t);
      // Sin «Cerrar» abajo: la hoja lleva la ✕ (D-69; crítica 1, 2026-12-15).
      expect(texto(h)).not.toContain('Cerrar');
      expect(h).toContain('src="/fotos/mary-sm.webp"');
      expect(h).toContain('href="/panel/clases?dia=2026-12-09&amp;clase=c1"');
      expect(h).not.toContain('tel:');
      expect(h).not.toContain('Abrir su ficha');
    }
  });
  it('cumple y además es su primera clase o una meta: un segundo renglón (en celular, solo ese); si no, uno solo', () => {
    const renglones = (x: Celebrar) => renglonesPorAncho(dentro(x));
    expect(renglones({ ...cumple, numero: 1, tambien: 'primera' })).toEqual({
      grande: ['Felicítala cuando llegue.', 'También es su primera clase: enséñale el reformer.'],
      celular: ['También es su primera clase: enséñale el reformer.'],
    });
    expect(renglones({ ...cumple, numero: 25, tambien: 'meta' })).toEqual({
      grande: ['Felicítala cuando llegue.', 'También es su clase 25, una meta de Tu camino.'],
      celular: ['También es su clase 25, una meta de Tu camino.'],
    });
    expect(renglones(cumple)).toEqual({ grande: ['Felicítala cuando llegue.'], celular: ['Felicítala cuando llegue.'] });
    expect(renglones(primera)).toEqual({ grande: ['Recíbela y enséñale el reformer.'], celular: ['Recíbela y enséñale el reformer.'] });
  });
  it('si su clase ya terminó, no pide nada: queda el boleto y sus botones', () => {
    for (const x of [primera, meta, cumple, { ...cumple, numero: 25, tambien: 'meta' as const }]) {
      const h = dentro({ ...x, clase: { ...x.clase!, terminada: true } });
      expect(h).toContain('data-boleto=""');
      expect(h).toContain('Abrir su clase');
      expect(h).not.toContain('Cerrar');
      expect(h).not.toMatch(/felicítala|Recíbela|También|reformer|Tu camino/i);
      // Ni renglón ni su caja: el boleto y los botones quedan seguidos.
      expect(h).not.toMatch(/<div class="flex flex-col gap-2">/);
      // El boleto lo dice, y «· ya terminó» no parte: el «·» viaja con lo que sigue, no pegado al nombre de la coach.
      expect(texto(h)).toContain('|con Mary Tere| |· ya terminó|');
      expect(h).toMatch(/<\/span> <span class="whitespace-nowrap">· ya terminó<\/span>/);
    }
    const h = dentro({ ...primera, clase: { ...primera.clase!, terminada: true } }, { quien: 'coach', permisos: COACH });
    expect(texto(h)).toContain('|Tu clase| |· ya terminó|');
  });
  it('a la coach, «Tu clase»; si no ha terminado, sin « · ya terminó»', () => {
    const h = dentro(primera, { quien: 'coach', permisos: COACH });
    expect(texto(h)).toContain('|Tu clase|');
    expect(texto(h)).not.toContain('|con Mary Tere|');
    expect(h).not.toContain('ya terminó');
    expect(dentro(primera)).not.toContain('ya terminó');
  });
  it('si no viene: su teléfono con llamar y WhatsApp, y «Abrir su ficha»', () => {
    const h = dentro(noViene);
    expect(h).not.toContain('data-boleto=""');
    expect(h).toContain('href="tel:+529983334444"');
    expect(h).toContain('aria-label="Llamarle a Gabriela"');
    expect(h).toContain('href="https://wa.me/529983334444"');
    expect(h).toContain('aria-label="Escribirle a Gabriela por WhatsApp"');
    expect(h).toContain('Hoy no tiene clase: felicítala por mensaje.');
    expect(h).toContain('href="/ficha/a-Gabriela"');
    expect(h).not.toContain('Abrir su clase');
  });
  it('con un número incompleto no hay WhatsApp: pide llamarle, no escribirle', () => {
    const h = dentro({ ...noViene, telefono: '884 1234' });
    expect(h).toContain('href="tel:8841234"');
    expect(h).toContain('Hoy no tiene clase: llámale para felicitarla.');
    expect(h).not.toMatch(/mensaje|wa\.me/);
  });
  it('sin celular, o con algo que no es un teléfono: lo dice y no pide escribirle; en celular, en un solo renglón', () => {
    for (const telefono of [null, '', 'no tiene']) {
      const h = dentro({ ...noViene, telefono });
      expect(renglonesPorAncho(h)).toEqual({ celular: ['Hoy no tiene clase y no tenemos su celular.'], grande: ['No tenemos su celular.', 'Hoy no tiene clase.'] });
      expect(h).not.toContain('felicítala por mensaje');
      expect(h).not.toMatch(/tel:|wa\.me/);
      expect(h).toContain('Abrir su ficha');
      expect(h).not.toContain('Cerrar');
    }
  });
  it('sin permiso para ver su teléfono no se dice que no tiene', () => {
    const h = dentro({ ...noViene, telefono: null }, { permisos: ['clases.ver_todas'] });
    expect(h).not.toContain('No tenemos su celular');
    expect(h).not.toMatch(/tel:|wa\.me/);
  });
  it('mientras no existan Clases ni la ficha, sus botones no salen y queda sin botones (con la ✕ de la hoja)', () => {
    expect(destinosDeHoja(COACH).ficha).toBeNull();
    for (const x of CUATRO) {
      const h = dentro(x, { destinos: { clase: null, ficha: null } });
      expect(h).not.toContain('Abrir su');
      expect(h).not.toMatch(/<button/);
      expect(h).not.toContain('Cerrar');
    }
  });
});

describe('su teléfono en una hoja (también «no se ha enterado»)', () => {
  const tel = (telefono: string | null) => html(<TelefonoDeHoja telefono={telefono} nombre="Natalia" />);
  it('el número y sus ligas, o «No tenemos su celular»', () => {
    expect(tel('+52 998 333 4444')).toContain('aria-label="Llamarle a Natalia"');
    expect(tel(null)).toContain('No tenemos su celular.');
  });
  it('sin un número completo solo queda llamar', () => {
    const h = tel('884 1234');
    expect(h).toContain('href="tel:8841234"');
    expect(h).not.toContain('wa.me');
  });
});
