import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AccionesPuestos, TarjetasPuestos } from '@/app/panel/usuarios/lado-puestos';
import type { FilaPersona, PuestoEnPermisos } from '@/app/panel/usuarios/personas';
import { empiezaCon, genteDe, tarjetasDePuestos } from '@/app/panel/usuarios/tarjetas';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { FILTRO_SIN_PUESTO, FILTRO_SOPORTE } from '@/lib/puestos/direccion';

const deSiempre = (clave: 'duena' | 'recepcion' | 'coach', nombre: string, orden: number): PuestoEnPermisos => ({
  clave,
  nombre,
  deSiempre: true,
  orden,
  creadoAt: '2026-11-01T00:00:00.000Z',
  permisos: [...DEFAULT_ROLE_TEMPLATES[clave]],
});
const REDES: PuestoEnPermisos = { clave: 'p_redes00001', nombre: 'Redes', deSiempre: false, orden: 1000, creadoAt: '2026-12-08T10:00:00.000Z', permisos: ['estudio.ver', 'equipo.editar', 'galeria.editar'] };
const CONTA: PuestoEnPermisos = { clave: 'p_conta00001', nombre: 'Contabilidad', deSiempre: false, orden: 1000, creadoAt: '2026-12-09T10:00:00.000Z', permisos: ['alumnas.ver'] };
// Desordenados a propósito: las tarjetas los ordenan.
const PUESTOS = [CONTA, deSiempre('duena', 'Gerencia', 3), REDES, deSiempre('coach', 'Coach', 1), deSiempre('recepcion', 'Recepción', 2)];

const fila = (id: string, puesto: string, extra: Partial<FilaPersona> = {}): FilaPersona => ({
  id,
  nombre: id.charAt(0).toUpperCase() + id.slice(1),
  correo: `${id}@prueba.mx`,
  puesto,
  puestoNombre: puesto,
  quePuede: '',
  entro: '',
  estado: 'activa',
  foto: null,
  esTuya: false,
  ...extra,
});
// En el orden de «Personas»: tú primero.
const FILAS = [
  fila('ximena', 'duena', { esTuya: true }),
  fila('cami', 'coach'),
  fila('gaby', 'coach', { foto: '/fotos/g-sm.webp' }),
  fila('jose', 'coach', { estado: 'invitada' }),
  fila('ross', 'coach'),
  fila('andy', 'coach', { estado: 'desactivada' }),
  fila('sofi', REDES.clave),
  fila('paola', FILTRO_SIN_PUESTO),
  fila('soporte', FILTRO_SOPORTE),
];

describe('las tarjetas de «Puestos»', () => {
  const t = tarjetasDePuestos(PUESTOS, FILAS);
  it('Coach, Recepción, Gerencia y los agregados por cuándo se crearon (decisión 25)', () => {
    expect(t.map((x) => x.nombre)).toEqual(['Coach', 'Recepción', 'Gerencia', 'Redes', 'Contabilidad']);
  });
  it('«Empieza con N permisos», «1 permiso» o «todo»: lo que trae el puesto hoy, no su gente', () => {
    expect(t[0].empieza).toBe(`Empieza con ${DEFAULT_ROLE_TEMPLATES.coach.length} permisos`);
    expect(t[4].empieza).toBe('Empieza con 1 permiso');
    expect(empiezaCon(PERMISSION_CATALOG.length)).toBe('Empieza con todo');
    expect(empiezaCon(0)).toBe('Empieza con 0 permisos');
  });
  it('quién lo tiene: hasta tres, en el orden de «Personas», y «+N»; sin puesto y Soporte nunca cuentan', () => {
    expect([t[0].fotos.map((f) => f.id), t[0].mas, t[0].gente]).toEqual([['cami', 'gaby', 'jose'], 2, '5 personas']);
    expect(t[0].fotos[1].foto).toBe('/fotos/g-sm.webp');
    expect([t[2].fotos.map((f) => f.id), t[2].mas, t[2].gente]).toEqual([['ximena'], 0, '1 persona']);
    expect([t[1].fotos, t[1].gente]).toEqual([[], 'Nadie todavía']);
    expect(t.flatMap((x) => x.fotos.map((f) => f.id))).not.toContain('soporte');
    expect(genteDe(2)).toBe('2 personas');
  });
});

describe('el lado «Puestos» pintado', () => {
  it('una tarjeta por puesto que abre «con qué empieza», con su ícono o inicial, sus fotos y «+N»', () => {
    const html = renderToStaticMarkup(<TarjetasPuestos puestos={PUESTOS} filas={FILAS} />);
    expect(html).toContain('aria-label="Puestos"');
    for (const c of ['coach', 'recepcion', 'duena', 'p_redes00001', 'p_conta00001']) expect(html).toContain(`href="/panel/usuarios/puestos/${c}"`);
    expect(html).toContain('lucide-sparkle');
    expect(html).toContain('>R</span>');
    expect(html).toContain('+2');
    expect(html).toContain('Nadie todavía');
    // Entran al llegar y al cambiar de lado, una tras otra (hasta la quinta).
    expect(html.split('class="rise"').length - 1).toBe(5);
    expect(html.match(/--i:\d/g)).toEqual(['--i:0', '--i:1', '--i:2', '--i:3', '--i:4']);
    // Al llegar directo a «Puestos», después del título y del renglón (como «Personas»).
    const alLlegar = renderToStaticMarkup(<TarjetasPuestos puestos={PUESTOS} filas={FILAS} i={2} />);
    expect(alLlegar.match(/--i:\d/g)).toEqual(['--i:2', '--i:3', '--i:4', '--i:5', '--i:6']);
  });
  it('«Agregar un puesto» y, en celular, cuántas tarjetas hay', () => {
    const html = renderToStaticMarkup(<AccionesPuestos cuantos={5} />);
    expect(html).toContain('href="/panel/usuarios/puestos/nuevo"');
    expect(html).toContain('Agregar un puesto');
    expect(html).toContain('5 puestos');
    expect(renderToStaticMarkup(<AccionesPuestos cuantos={1} />)).toContain('1 puesto<');
  });
});
