import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// `vi.mock` sube solo arriba de los imports: la vista ya carga con el contexto de mentira.
import { OpcionesDeFiltro, VistaLista } from '@/app/panel/alumnas/vista-lista';
import type { RenglonAlumna } from '@/lib/equipo/alumnas';
import type { Filtro } from '@/lib/equipo/senas';
import { FILTROS_DIRECCION, type DireccionAlumnas } from '@/lib/panel/alumnas/direccion';
import {
  ICONO_FILTRO, NOMBRE_FILTRO, antetituloDeLista, barraDeAlumna, busquedaDe, detalleDeAlumna, direccionConBusqueda, direccionConFiltro,
  encontradasCon, etiquetaDelBoton, fraseDeFiltro, iconoDelBoton, proximaDeAlumna, quedanEnTabla, seguirLaDireccion, soltarLasMandadas,
  vacioDeLista, venceEnTabla,
} from '@/lib/panel/alumnas/lista';

const ctx = vi.hoisted(() => ({ valor: null as unknown, abrir: vi.fn() }));
vi.mock('@/app/panel/alumnas/contexto', () => ({
  useContextoDeAlumnas: () => ctx.valor,
  useHojasDeAlumnas: () => ({ abrir: ctx.abrir, cerrar: () => {} }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));

const HOY = '2026-12-09'; // miércoles, el día del dibujo
const renglon = (x: Partial<RenglonAlumna> = {}): RenglonAlumna => ({
  id: 'a1', name: 'Regina', lastName: 'Canul', phone: null, image: null, sena: null, quedan: 5, de: 8, vence: '2026-12-20', desde: null, proxima: null, ...x,
});
const cuentas = (x: Partial<Record<Filtro, number>> = {}): Record<Filtro, number> => ({
  todas: 0, sin_clases: 0, vencen_pronto: 0, sin_venir: 0, no_han_vuelto: 0, solo_muestra: 0, en_pausa: 0, nuevas: 0, ...x,
});
const dir = (x: Partial<DireccionAlumnas> = {}): DireccionAlumnas => ({ filtro: 'todas', q: '', alumna: null, ...x });
const ponerContexto = (permisos: string[], d: DireccionAlumnas = dir()) => {
  ctx.valor = { permisos: new Set(permisos), direccion: d, ficha: null, ir: vi.fn(), abrirFicha: vi.fn(), cerrarFicha: vi.fn(), yendo: false, abriendo: false };
};
type Lista = NonNullable<Parameters<typeof VistaLista>[0]['lista']>;
/** Los días de las reglas que trae la lista (`ListaDeAlumnas.dias`, tarea 1), los de arranque. */
const DIAS: Lista['dias'] = { venceAvisoDias: 7, sinVenirDias: 30, renuevaDias: 30 };
const pintar = (lista: Omit<Lista, 'dias'> | null, error: string | null = null) =>
  renderToStaticMarkup(createElement(VistaLista, { lista: lista && { dias: DIAS, ...lista }, error }));

describe('los filtros (spec parte 2, sección 4; `FIL` y `FQ`, p4-linea.js:30,62-63)', () => {
  it('los ocho, en el orden del servidor, con su nombre y su ícono', () => {
    expect(FILTROS_DIRECCION.map((f) => NOMBRE_FILTRO[f])).toEqual(['Todas', 'Sin clases', 'Vencen pronto', 'Sin venir', 'No han vuelto', 'Solo su muestra', 'En pausa', 'Nuevas']);
    expect(FILTROS_DIRECCION.map((f) => ICONO_FILTRO[f])).toEqual(['alumnas', 'boleto', 'reloj', 'sinVenir', 'noHanVuelto', 'boleto', 'pausa', 'chispa']);
  });
  it('con los días de las reglas, las frases llevan su número', () => {
    const dias = { venceAvisoDias: 5, sinVenirDias: 30, renuevaDias: 30 };
    expect(FILTROS_DIRECCION.map((f) => fraseDeFiltro(f, dias))).toEqual([
      'Todo el estudio', 'Se les acabó el paquete', 'Les quedan 5 días o menos', '30 días o más sin clase', 'Se les acabó hace 30 días o más', 'No han comprado paquete', 'Con su paquete en pausa', 'Llegaron hace poco',
    ]);
    expect(fraseDeFiltro('vencen_pronto', { venceAvisoDias: 1, sinVenirDias: 7, renuevaDias: 7 })).toBe('Les queda 1 día o menos');
    expect(fraseDeFiltro('no_han_vuelto', { ...dias, renuevaDias: 45 })).toBe('Se les acabó hace 45 días o más');
  });
  it('sin los días (solo si un día no llegaran), esas tres van sin número', () => {
    expect(fraseDeFiltro('vencen_pronto', null)).toBe('Su paquete está por vencer');
    expect(fraseDeFiltro('sin_venir', null)).toBe('Tienen paquete y no han venido');
    expect(fraseDeFiltro('no_han_vuelto', null)).toBe('Se les acabó y no han vuelto');
  });
  it('el botón: «Todas las alumnas» con el ícono de filtro; puesto, su nombre y su ícono', () => {
    expect([etiquetaDelBoton('todas'), iconoDelBoton('todas')]).toEqual(['Todas las alumnas', 'filtro']);
    expect([etiquetaDelBoton('sin_venir'), iconoDelBoton('sin_venir')]).toEqual(['Sin venir', 'sinVenir']);
  });
  it('cambiar el filtro deja la búsqueda y la ficha; «Ver todas» quita el filtro de la dirección', () => {
    const d = dir({ filtro: 'en_pausa', q: 'ana', alumna: 'x1' });
    expect(direccionConFiltro(d, 'nuevas')).toEqual({ filtro: 'nuevas', q: 'ana', alumna: 'x1' });
    expect(direccionConFiltro(d, 'todas')).toEqual({ q: 'ana', alumna: 'x1' });
    expect(direccionConBusqueda(d, 'luz')).toEqual({ filtro: 'en_pausa', q: 'luz', alumna: 'x1' });
    expect(direccionConBusqueda(dir({ alumna: 'x1' }), '')).toEqual({ q: '', alumna: 'x1' });
  });
});

describe('el buscador', () => {
  it('busca desde 2 letras, recortado y hasta 200; con menos, nada (como el servidor)', () => {
    expect(busquedaDe('  a ')).toBe('');
    expect(busquedaDe(' an ')).toBe('an');
    expect(busquedaDe('998')).toBe('998');
    expect(busquedaDe('x'.repeat(300))).toHaveLength(200);
  });
  it('el eco de lo que mandó la caja no le cambia el texto; lo que llega de fuera, sí', () => {
    // Mandó «an» y luego «ana»; llega «an»: es su eco (se olvida hasta ahí) y el texto se queda.
    expect(seguirLaDireccion({ vista: '', mandadas: ['an', 'ana'] }, 'an')).toEqual({ vista: 'an', mandadas: ['ana'], texto: null });
    expect(seguirLaDireccion({ vista: 'an', mandadas: ['ana'] }, 'ana')).toEqual({ vista: 'ana', mandadas: [], texto: null });
    // El menú lleva a Alumnas sin búsqueda: la caja se vacía.
    expect(seguirLaDireccion({ vista: 'ana', mandadas: [] }, '')).toEqual({ vista: '', mandadas: [], texto: '' });
  });
  it('sin nada en camino, lo mandado que no regresó se olvida (mandó «ana» y volvió a «an» antes del eco)', () => {
    const s = { vista: 'an', mandadas: ['ana'] };
    expect(soltarLasMandadas(s, 'an', true)).toBe(s); // aún va en camino: se espera su eco
    expect(soltarLasMandadas(s, 'an', false)).toEqual({ vista: 'an', mandadas: [] });
    const quieta = { vista: 'an', mandadas: [] };
    expect(soltarLasMandadas(quieta, 'an', false)).toBe(quieta);
  });
});

describe('un renglón (`marca2`, `det2`, `filaPc`, p2-linea.js:37-58; p4-linea.js:31-41)', () => {
  // La seña (ícono y palabra) es `senaDeAlumna` de la tarea 5 (`src/lib/panel/alumnas/sena.ts`), probada en `tests/alumnas-sena.test.ts`.
  it('el detalle: sin seña, su paquete y cuándo vence; con seña, solo cuántas le quedan', () => {
    expect(detalleDeAlumna(renglon())).toBe('Le quedan 5 de 8 · vence el 20 dic');
    expect(detalleDeAlumna(renglon({ quedan: 'ilimitado', de: null }))).toBe('Ilimitado · vence el 20 dic');
    expect(detalleDeAlumna(renglon({ de: null, vence: null }))).toBe('Le quedan 5');
    expect(detalleDeAlumna(renglon({ sena: { tipo: 'vence', dias: 3 }, quedan: 2 }))).toBe('le quedan 2');
    // Con una, en singular (usuario, 2026-12-29).
    expect(detalleDeAlumna(renglon({ quedan: 1 }))).toBe('Le queda 1 de 8 · vence el 20 dic');
    expect(detalleDeAlumna(renglon({ quedan: 1, de: null, vence: null }))).toBe('Le queda 1');
    expect(detalleDeAlumna(renglon({ sena: { tipo: 'vence', dias: 3 }, quedan: 1 }))).toBe('le queda 1');
    expect(detalleDeAlumna(renglon({ sena: { tipo: 'sin_venir', dias: 40 }, quedan: 'ilimitado' }))).toBe('Ilimitado');
    expect(detalleDeAlumna(renglon({ sena: { tipo: 'sin_clases' }, quedan: 0, vence: null }))).toBeNull();
    expect(detalleDeAlumna(renglon({ sena: { tipo: 'solo_muestra' }, quedan: 0 }))).toBeNull();
  });
  it('en «No han vuelto», desde qué día, después de su seña (`listaAlumnas`, rep-r-3.js:62-70); en los demás, como siempre', () => {
    const r = renglon({ sena: { tipo: 'sin_clases' }, quedan: 0, de: null, vence: null, desde: '2026-10-28' });
    expect(detalleDeAlumna(r)).toBe('desde el 28 oct');
    ponerContexto(['alumnas.ver'], dir({ filtro: 'no_han_vuelto' }));
    const html = (x: RenglonAlumna) => pintar({ total: 3, cuentas: cuentas({ todas: 3, no_han_vuelto: 1 }), alumnas: [x] });
    // En las dos formas del renglón: la de celular y la de computadora.
    expect(html(r).match(/desde el 28 oct/g)).toHaveLength(2);
    expect(html(r).match(/data-desde/g)).toHaveLength(2);
    // Sin la barrita, que ahí siempre iría vacía; en los demás filtros se queda.
    expect(html(r)).not.toContain('width:0%');
    expect(html({ ...r, desde: null }).match(/width:0%/g)).toHaveLength(2);
    expect(html({ ...r, desde: null })).not.toContain('data-desde');
    expect(html(renglon({ sena: { tipo: 'sin_venir', dias: 40 } }))).toContain(' · <span');
  });
  it('la barrita: lo que le queda de su paquete; sin tope, llena; sin clases, vacía; varios paquetes, sin barrita', () => {
    expect(barraDeAlumna(renglon())).toBe(63);
    expect(barraDeAlumna(renglon({ quedan: 'ilimitado', de: null }))).toBe(100);
    expect(barraDeAlumna(renglon({ quedan: 0 }))).toBe(0);
    expect(barraDeAlumna(renglon({ quedan: 12, de: 8 }))).toBe(100);
    expect(barraDeAlumna(renglon({ quedan: 3, de: null }))).toBeNull();
  });
  it('las columnas de computadora', () => {
    expect([quedanEnTabla(renglon()), quedanEnTabla(renglon({ quedan: 0 })), quedanEnTabla(renglon({ quedan: 'ilimitado' })), quedanEnTabla(renglon({ de: null }))]).toEqual(['5 de 8', 'Ninguna', 'Sin tope', '5']);
    expect(venceEnTabla(renglon(), HOY)).toBe('20 dic');
    expect(venceEnTabla(renglon({ vence: HOY }), HOY)).toBe('Hoy');
    expect(venceEnTabla(renglon({ sena: { tipo: 'en_pausa' } }), HOY)).toBe('En pausa');
    expect(venceEnTabla(renglon({ vence: null }), HOY)).toBe('—');
  });
  it('su próxima clase (`cu`, p2-linea.js:14)', () => {
    expect(proximaDeAlumna(null, HOY)).toBe('Sin reserva');
    expect(proximaDeAlumna({ classId: 'c', localDate: HOY, time: '18:00' }, HOY)).toBe('Hoy, 6:00 PM');
    expect(proximaDeAlumna({ classId: 'c', localDate: '2026-12-10', time: '08:00' }, HOY)).toBe('Mañana, 8:00 AM');
    expect(proximaDeAlumna({ classId: 'c', localDate: '2026-12-11', time: '08:00' }, HOY)).toBe('Vie 11 dic, 8:00 AM');
  });
});

describe('arriba y los vacíos', () => {
  it('el antetítulo: el total del estudio (`ListaDeAlumnas.total`, también al buscar); sin saberlo o sin nadie, «El estudio»', () => {
    expect(antetituloDeLista(48)).toBe('48 alumnas');
    expect(antetituloDeLista(1)).toBe('1 alumna');
    expect(antetituloDeLista(0)).toBe('El estudio');
    expect(antetituloDeLista(null)).toBe('El estudio');
  });
  it('arriba de lo encontrado (p2-linea.js:85)', () => {
    expect(encontradasCon(2, 're')).toBe('2 alumnas con «re»');
    expect(encontradasCon(1, 'ana')).toBe('1 alumna con «ana»');
  });
  it('qué vacío toca', () => {
    expect(vacioDeLista({ cuentas: cuentas({ todas: 2 }), alumnas: [renglon()] }, dir())).toBeNull();
    expect(vacioDeLista({ cuentas: cuentas(), alumnas: [] }, dir())).toEqual({ tipo: 'estudio' });
    expect(vacioDeLista({ cuentas: cuentas(), alumnas: [] }, dir({ filtro: 'sin_venir' }))).toEqual({ tipo: 'estudio' });
    expect(vacioDeLista({ cuentas: cuentas(), alumnas: [] }, dir({ q: 'xim' }))).toEqual({ tipo: 'busqueda', q: 'xim' });
    expect(vacioDeLista({ cuentas: cuentas({ todas: 4 }), alumnas: [] }, dir({ filtro: 'en_pausa' }))).toEqual({ tipo: 'filtro' });
    // Al buscar se busca entre todas: sin nadie, el vacío es el de buscar aunque la dirección guarde un filtro.
    expect(vacioDeLista({ cuentas: cuentas(), alumnas: [] }, dir({ filtro: 'en_pausa', q: 'xim' }))).toEqual({ tipo: 'busqueda', q: 'xim' });
  });
});

describe('la vista', () => {
  beforeEach(() => ponerContexto(['alumnas.ver', 'alumnas.alta']));

  it('«Alumna nueva» solo con `alumnas.alta`', () => {
    const lista = { total: 1, cuentas: cuentas({ todas: 1 }), alumnas: [renglon()] };
    expect(pintar(lista)).toContain('Alumna nueva');
    ponerContexto(['alumnas.ver']);
    expect(pintar(lista)).not.toContain('Alumna nueva');
  });

  it('cada alumna es una liga a su ficha, con su seña (una) y, abierta, marcada', () => {
    ponerContexto(['alumnas.ver'], dir({ alumna: 'a2' }));
    const html = pintar({
      total: 2,
      cuentas: cuentas({ todas: 2, vencen_pronto: 1 }),
      alumnas: [renglon(), renglon({ id: 'a2', name: 'Sofía', lastName: 'Ruiz', sena: { tipo: 'vence', dias: 3 } })],
    });
    expect(html).toContain('aria-label="Regina Canul"');
    expect(html).toContain('aria-label="Sofía Ruiz, Vence en 3 días"');
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    // Las dos formas (celular y computadora) van en la misma liga: la seña sale una vez en cada una.
    expect(html.match(/data-sena="vence"/g)).toHaveLength(2);
    expect(html.match(/data-sena=/g)).toHaveLength(2);
    expect(html).toContain('Le quedan 5 de 8 · vence el 20 dic');
    // El detalle a la vista lo lee el lector como descripción de la liga (el `aria-label` lleva el nombre y la seña).
    expect(html).toMatch(/aria-describedby="(lista-detalle-a1)"[^>]*>[\s\S]*id="\1"[^>]*>Le quedan 5 de 8/);
    // El botón de filtros, cerrado (el que las pruebas de los vacíos y del error buscan que no salga).
    expect(html).toContain('aria-label="Todas las alumnas, 2 alumnas" aria-haspopup="dialog"');
  });

  it('sin alumnas en el estudio: «Todavía no hay alumnas», sin filtros; el buscador solo en computadora', () => {
    const html = pintar({ total: 0, cuentas: cuentas(), alumnas: [] });
    expect(html).toContain('Todavía no hay alumnas');
    expect(html).toMatch(/<form role="search" class="[^"]*max-lg:hidden/);
    // El botón de filtros, que sí se pinta cerrado («Cuáles ver» solo sale con el menú abierto).
    expect(html).not.toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('Aquí sale cada alumna');
  });

  it('sin resultados: lo dice con lo buscado y ofrece darla de alta', () => {
    ponerContexto(['alumnas.ver', 'alumnas.alta'], dir({ q: 'xim' }));
    const html = pintar({ total: 154, cuentas: cuentas(), alumnas: [] });
    // Arriba, el total del estudio aunque se llegue con la búsqueda en la dirección (Fable 3).
    expect(html).toContain('154 alumnas');
    expect(html).not.toContain('El estudio');
    expect(html).toContain('No hay nadie con «xim»');
    expect(html).toContain('Prueba con su apellido o con su teléfono.');
    expect(html).toContain('Es una alumna nueva');
    ponerContexto(['alumnas.ver'], dir({ q: 'xim' }));
    expect(pintar({ total: 154, cuentas: cuentas(), alumnas: [] })).not.toContain('Es una alumna nueva');
  });

  it('al buscar: entre todas, sin el botón de filtros ni «Ver todas», y arriba cuántas con lo buscado', () => {
    ponerContexto(['alumnas.ver'], dir({ filtro: 'en_pausa', q: 're' }));
    const html = pintar({ total: 154, cuentas: cuentas({ todas: 2 }), alumnas: [renglon(), renglon({ id: 'a2', name: 'Renata', lastName: 'Díaz' })] });
    expect(html).toContain('2 alumnas con «re»');
    expect(html).toContain('154 alumnas');
    expect(html).not.toContain('El estudio');
    expect(html).not.toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('Ver todas');
    expect(html).not.toMatch(/<form role="search" class="[^"]*max-lg:hidden/);
  });

  it('un filtro sin nadie: «Nadie por aquí» y «Ver todas»', () => {
    ponerContexto(['alumnas.ver'], dir({ filtro: 'en_pausa' }));
    const html = pintar({ total: 4, cuentas: cuentas({ todas: 4 }), alumnas: [] });
    expect(html).toContain('Nadie por aquí');
    expect(html).toContain('Ahora no hay ninguna alumna en este grupo.');
    expect(html).toContain('Ver todas');
    expect(html).toContain('aria-label="En pausa, 0 alumnas"');
  });

  it('el error, con «Intentar de nuevo», y sin lista', () => {
    const html = pintar(null, 'No pudimos cargar esto.');
    expect(html).toContain('role="alert"');
    expect(html).toContain('No pudimos traer a las alumnas');
    expect(html).toContain('Intentar de nuevo');
    expect(html).not.toContain('aria-haspopup="dialog"'); // sin el botón de filtros
  });

  it('las opciones del botón: las ocho con su frase y cuántas; la puesta, marcada; un 0 va en gris aunque esté puesto', () => {
    const html = renderToStaticMarkup(createElement(OpcionesDeFiltro, {
      filtro: 'en_pausa', cuentas: cuentas({ todas: 9, sin_venir: 1 }), dias: DIAS, alElegir: () => {},
    }));
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Sin venir. 30 días o más sin clase. 1 alumna"');
    expect(html).toContain('aria-label="No han vuelto. Se les acabó hace 30 días o más. 0 alumnas"');
    expect(html).toContain('lucide-user-round-x');
    expect(html).toContain('aria-label="Vencen pronto. Les quedan 7 días o menos. 0 alumnas"');
    expect(html).toContain('aria-label="Todas. Todo el estudio. 9 alumnas"');
    expect(html).toMatch(/<i data-cuenta="0" class="[^"]*text-muted-ink/);
    expect([...html.matchAll(/aria-label="([^".]+)\./g)].map((m) => m[1])).toEqual(['Todas', 'Sin clases', 'Vencen pronto', 'Sin venir', 'No han vuelto', 'Solo su muestra', 'En pausa', 'Nuevas']);
  });
});

describe('cargando (`p.lista.que=carga`, p2-linea.js:80)', () => {
  it('el título con «El estudio» y cinco renglones con su forma; «Cargando a las alumnas» solo para el lector', async () => {
    const { default: CargandoAlumnas } = await import('@/app/panel/alumnas/loading');
    const html = renderToStaticMarkup(createElement(CargandoAlumnas));
    expect(html).toContain('aria-busy="true" aria-label="Cargando a las alumnas"');
    expect(html).toContain('El estudio');
    expect(html).not.toMatch(/>Cargando/);
    expect(html).toContain('role="status"');
    // El buscador de computadora, quieto (aún no se puede escribir); «Alumna nueva» no: aquí no se saben los permisos.
    expect(html).toContain('Nombre o teléfono');
    expect(html).not.toContain('Alumna nueva');
    expect(html.match(/size-10 shrink-0 rounded-full/g)).toHaveLength(5); // la foto de 40 de cada renglón
    expect(html.match(/data-hueso/g)).toHaveLength(15);
  });
});
