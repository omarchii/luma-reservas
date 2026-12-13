import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { armarFilas, QUE_PUEDE_RECEPCION, type CuentaParaFila } from '@/app/panel/usuarios/filas';
import { FiltroPuesto } from '@/app/panel/usuarios/filtro-puesto';
import { LadoPersonas } from '@/app/panel/usuarios/lado-personas';
import { filasDe, filtroElegido, opcionesDelFiltro, TODAS, type FilaPersona, type PuestoEnPermisos } from '@/app/panel/usuarios/personas';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { shortPermissions } from '@/lib/permissions/describe';
import { FILTRO_SOPORTE } from '@/lib/puestos/direccion';
import { fraseDePuesto } from '@/lib/puestos/frase';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({}), usePathname: () => '/panel/usuarios' }));
const { VistaPermisos } = await import('@/app/panel/usuarios/users-view');

const deSiempre = (clave: 'duena' | 'recepcion' | 'coach', nombre: string, orden: number): PuestoEnPermisos => ({
  clave,
  nombre,
  deSiempre: true,
  orden,
  creadoAt: '2026-11-01T00:00:00.000Z',
  permisos: [...DEFAULT_ROLE_TEMPLATES[clave]],
});
const REDES: PuestoEnPermisos = { clave: 'p_redes00001', nombre: 'Redes', deSiempre: false, orden: 1000, creadoAt: '2026-12-08T10:00:00.000Z', permisos: ['estudio.ver', 'equipo.editar', 'galeria.editar'] };
const CONTA: PuestoEnPermisos = { clave: 'p_conta00001', nombre: 'Contabilidad', deSiempre: false, orden: 1000, creadoAt: '2026-12-09T10:00:00.000Z', permisos: ['alumnas.ver', 'ajustes.ver'] };
// En el orden de tarjetas y hojas (como los da listarPuestos); el filtro los reordena.
const PUESTOS: PuestoEnPermisos[] = [deSiempre('coach', 'Coach', 1), deSiempre('recepcion', 'Recepción', 2), deSiempre('duena', 'Gerencia', 3), REDES, CONTA];

const fila = (id: string, puesto: string, extra: Partial<FilaPersona> = {}): FilaPersona => ({
  id,
  nombre: id,
  correo: `${id}@prueba.mx`,
  puesto,
  puestoNombre: puesto,
  quePuede: 'Todo',
  entro: 'Ayer, 9:00 AM',
  estado: 'activa',
  foto: null,
  esTuya: false,
  ...extra,
});
const FILAS: FilaPersona[] = [
  fila('ximena', 'duena', { esTuya: true }),
  fila('gaby', 'coach'),
  fila('jimena', 'coach', { estado: 'invitada', invitacionMandada: true }),
  fila('andrea', 'coach', { estado: 'desactivada' }),
  fila('sofi', REDES.clave),
];

describe('el filtro por puesto (spec, renglón 760; decisiones 24 y 25)', () => {
  it('Todas, Gerencia, Recepción, Coaches y los agregados por cuándo se crearon, cada uno con cuántas personas', () => {
    const ops = opcionesDelFiltro(PUESTOS, FILAS);
    expect(ops.map((o) => [o.etiqueta, o.cuantas])).toEqual([
      ['Todas', 5],
      ['Gerencia', 1],
      ['Recepción', 0],
      ['Coaches', 3],
      ['Redes', 1],
      ['Contabilidad', 0],
    ]);
  });
  it('los tres con su frase dibujada mientras sean de fábrica; uno agregado, la de fraseDePuesto', () => {
    const ops = opcionesDelFiltro(PUESTOS, FILAS);
    expect(ops.slice(0, 4).map((o) => o.frase)).toEqual(['Todo el equipo', 'Hace todo en el panel', 'Clases, alumnas y reservas', 'Sus clases y su perfil']);
    expect(ops[4].frase).toBe(fraseDePuesto({ clave: REDES.clave, permisos: REDES.permisos }, 'filtro'));
  });
  it('«Soporte» solo cuando mira Soporte (su fila solo llega entonces), al final; «Sin puesto» ya no es opción (2026-12-13)', () => {
    expect(opcionesDelFiltro(PUESTOS, FILAS).map((o) => o.valor)).not.toContain(FILTRO_SOPORTE);
    const ops = opcionesDelFiltro(PUESTOS, [...FILAS, fila('soporte', FILTRO_SOPORTE)]);
    expect(ops.slice(-1).map((o) => [o.valor, o.etiqueta, o.frase, o.cuantas])).toEqual([[FILTRO_SOPORTE, 'Soporte', 'Solo tú la ves', 1]]);
    expect(ops.map((o) => o.etiqueta)).not.toContain('Sin puesto');
    expect(ops[0].cuantas).toBe(6);
  });
  it('lo que no está en el filtro (un puesto que ya no existe) es «Todas»; las filas se filtran por puesto', () => {
    const ops = opcionesDelFiltro(PUESTOS, FILAS);
    expect(filtroElegido('p_noexiste00', ops).valor).toBe(TODAS);
    expect(filtroElegido(null, ops).valor).toBe(TODAS);
    // Una dirección de antes del 2026-12-13 con «Sin puesto» cae en «Todas».
    expect(filtroElegido('sin-puesto', ops).valor).toBe(TODAS);
    expect(filtroElegido('coach', ops).etiqueta).toBe('Coaches');
    expect(filasDe(FILAS, 'coach').map((f) => f.id)).toEqual(['gaby', 'jimena', 'andrea']);
    expect(filasDe(FILAS, TODAS)).toHaveLength(5);
  });
});

describe('las filas (servidor)', () => {
  const cuenta = (id: string, role: string | null, extra: Partial<CuentaParaFila> = {}): CuentaParaFila => ({
    id,
    name: id,
    email: `${id}@prueba.mx`,
    role,
    soporte: false,
    active: true,
    invitationPending: false,
    invitationSent: true,
    lastSignInAt: null,
    permissions: [],
    photoKey: null,
    ...extra,
  });
  const filas = armarFilas(
    [
      cuenta('ana', 'coach', { permissions: [...DEFAULT_ROLE_TEMPLATES.coach], photoKey: 'k1' }),
      cuenta('andrea', 'coach', { active: false }),
      cuenta('dani', 'recepcion', { permissions: [...DEFAULT_ROLE_TEMPLATES.recepcion] }),
      cuenta('mila', 'recepcion', { permissions: [...DEFAULT_ROLE_TEMPLATES.recepcion, 'web.publicar'] }),
      cuenta('paola', null, { permissions: ['alumnas.ver'] }),
      cuenta('soporte', 'duena', { soporte: true, permissions: [...DEFAULT_ROLE_TEMPLATES.duena] }),
      cuenta('sofi', REDES.clave, { invitationPending: true }),
      cuenta('ximena', 'duena', { permissions: [...DEFAULT_ROLE_TEMPLATES.duena] }),
    ],
    PUESTOS,
    { yo: 'ximena', ahora: new Date('2026-12-09T17:00:00Z'), foto: (k) => `/fotos/${k}-sm.webp` },
  );
  const por = Object.fromEntries(filas.map((f) => [f.id, f]));

  it('tú primero y las demás como llegan (por nombre)', () => {
    expect(filas.map((f) => f.id)).toEqual(['ximena', 'ana', 'andrea', 'dani', 'mila', 'paola', 'soporte', 'sofi']);
    expect(por.ximena.esTuya).toBe(true);
  });
  it('Soporte con el puesto «Soporte» aunque guarde duena (duda 2); si llegara una sin puesto (la base ya no deja), sin nombre y nada que pueda cambiar', () => {
    expect([por.soporte.puesto, por.soporte.puestoNombre]).toEqual([FILTRO_SOPORTE, 'Soporte']);
    expect([por.paola.puesto, por.paola.puestoNombre, por.paola.quePuede]).toEqual(['', '', shortPermissions([])]);
  });
  it('«Qué puede cambiar»: los tres, lo de cada persona; uno agregado, lo mismo que el filtro', () => {
    expect(por.ana.quePuede).toBe(shortPermissions(DEFAULT_ROLE_TEMPLATES.coach));
    expect(por.dani.quePuede).toBe(QUE_PUEDE_RECEPCION);
    expect(por.mila.quePuede).toBe(shortPermissions([...DEFAULT_ROLE_TEMPLATES.recepcion, 'web.publicar']));
    expect(por.sofi.quePuede).toBe(fraseDePuesto({ clave: REDES.clave, permisos: REDES.permisos }, 'filtro'));
  });
  it('el puesto con su nombre, la foto, cuándo entró y el estado', () => {
    expect([por.ana.puesto, por.ana.puestoNombre, por.ana.foto, por.ana.entro]).toEqual(['coach', 'Coach', '/fotos/k1-sm.webp', 'Todavía no entra']);
    expect([por.ana.estado, por.sofi.estado, por.andrea.estado]).toEqual(['activa', 'invitada', 'desactivada']);
  });
});

describe('«Personas»: la tabla, la lista y un puesto sin nadie', () => {
  const ops = opcionesDelFiltro(PUESTOS, FILAS);
  it('un puesto sin nadie: su inicial, «Todavía no hay nadie en …» e «Invitar a alguien» con ese puesto elegido', () => {
    const html = renderToStaticMarkup(<LadoPersonas filas={[]} elegido={filtroElegido(CONTA.clave, ops)} conAgregados />);
    expect(html).toContain('Todavía no hay nadie en Contabilidad');
    expect(html).toContain('href="/panel/usuarios/nueva?puesto=p_conta00001"');
    expect(html).toContain('Invitar a alguien');
    expect(html).toContain('>C</span>');
    expect(html).not.toContain('role="table"');
  });
  it('la tabla con sus cinco columnas y la lista; el estado con palabra; «Tú»', () => {
    const html = renderToStaticMarkup(<LadoPersonas filas={FILAS} elegido={filtroElegido(null, ops)} conAgregados={false} />);
    for (const h of ['Persona', 'Puesto', 'Qué puede cambiar', 'Entró por última vez', 'Estado']) expect(html).toContain(`>${h}</span>`);
    expect(html).toContain('role="table"');
    expect(html).toContain('Invitación enviada');
    expect(html).toContain('Desactivada');
    expect(html).toContain('Activa');
    expect(html).toContain('>Tú</small>');
    expect(html.split('href="/panel/usuarios/gaby"').length - 1).toBe(2);
    expect(html).toContain('5.75rem');
    expect(html).not.toContain('8.25rem');
  });
  it('con puestos agregados la columna «Puesto» mide 132 (124 en anchos chicos)', () => {
    const html = renderToStaticMarkup(<LadoPersonas filas={FILAS} elegido={filtroElegido(null, ops)} conAgregados />);
    expect(html).toContain('8.25rem');
    expect(html).toContain('7.75rem');
  });
});

describe('una invitada: si su invitación salió o falta mandarla', () => {
  const ops = opcionesDelFiltro(PUESTOS, FILAS);
  const pinta = (extra: Partial<FilaPersona>) => renderToStaticMarkup(<LadoPersonas filas={[fila('rosa', 'coach', extra)]} elegido={filtroElegido(null, ops)} conAgregados />);
  it('salió (aunque haya vencido): «Invitación enviada»; no ha salido: «Falta mandar su invitación», en la tabla y en la lista', () => {
    const salio = pinta({ estado: 'invitada', invitacionMandada: true });
    expect(salio.split('Invitación enviada').length - 1).toBe(2);
    expect(salio).not.toContain('Falta mandar');
    const falta = pinta({ estado: 'invitada', invitacionMandada: false });
    expect(falta.split('Falta mandar su invitación').length - 1).toBe(2);
    expect(falta).not.toContain('Invitación enviada');
  });
  it('en las demás no cuenta', () => {
    expect(pinta({ estado: 'activa', invitacionMandada: false })).not.toContain('invitación');
    expect(pinta({ estado: 'desactivada', invitacionMandada: false })).not.toContain('invitación');
  });
});

describe('el título', () => {
  it('va completo en carbón, sin una palabra en tierra (perm7)', () => {
    expect(renderToStaticMarkup(<VistaPermisos filas={FILAS} puestos={PUESTOS} />)).toMatch(/<h1[^>]*>Quién entra al panel<\/h1>/);
  });
});

describe('el botón de filtro', () => {
  const ops = opcionesDelFiltro(PUESTOS, FILAS);
  it('dice cuáles ve y cuántas son; con un puesto elegido va en carbón', () => {
    const todas = renderToStaticMarkup(<FiltroPuesto opciones={ops} elegido={filtroElegido(null, ops)} alElegir={() => {}} />);
    expect(todas).toContain('Cuáles ver: ');
    expect(todas).toContain('>Todas</span>');
    expect(todas).toContain('aria-expanded="false"');
    expect(todas).not.toContain('bg-ink');
    const coaches = renderToStaticMarkup(<FiltroPuesto opciones={ops} elegido={filtroElegido('coach', ops)} alElegir={() => {}} />);
    expect(coaches).toContain('>Coaches</span>');
    expect(coaches).toContain('bg-ink');
    expect(coaches).toContain('lucide-sparkle');
  });
});
