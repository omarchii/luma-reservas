import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/panel/usuarios/actions', () => ({ changeEmailAction: vi.fn(), linkTeamMemberAction: vi.fn(), setActiveAction: vi.fn(), updateMemberAction: vi.fn() }));
vi.mock('@/lib/use-desktop', () => ({ useDesktop: () => true }));
// La `Sheet` de verdad va en un portal, que sin navegador no pinta nada.
vi.mock('@/components/kit/sheet', () => ({
  Sheet: ({ title, children, className }: { title: ReactNode; children?: ReactNode; className?: string }) => (
    <div role="dialog" className={className}>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));
import type { OpcionPuesto } from '@/app/panel/usuarios/[id]/cuenta';
import { claseDeHojaSuPuesto, claseDeVentanaSuPuesto, PasoSuPuesto, textoDelBoton } from '@/app/panel/usuarios/[id]/hoja-su-puesto';
import { PasoCancelar, PasoDatos, PasoDesactivar, PasoFicha } from '@/app/panel/usuarios/[id]/hojas-cuenta';
import type { CuentaVista } from '@/app/panel/usuarios/[id]/cuenta';

const PUESTOS: OpcionPuesto[] = [
  { clave: 'coach', nombre: 'Coach', frase: 'Su perfil, sus clases, pasar lista y la nota de la clase.' },
  { clave: 'recepcion', nombre: 'Recepción', frase: 'Todas las clases, reservar por una alumna y contestar pausas.' },
  { clave: 'duena', nombre: 'Gerencia', frase: 'Todo en el panel.' },
  { clave: 'p-redes', nombre: 'Redes', frase: 'Ajustes · 3 permisos' },
  { clave: 'p-caja', nombre: 'Caja', frase: 'Alumnas · 2 permisos' },
];
const APOYO = 'Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden.';
const pinta = (puestoDeHoy: string | null, cuantos = 5, pc = true) =>
  renderToStaticMarkup(<PasoSuPuesto persona="Dani" puestoDeHoy={puestoDeHoy} puestos={PUESTOS.slice(0, cuantos)} pc={pc} alCerrar={vi.fn()} alGuardar={vi.fn()} guardar={vi.fn()} />);
const marcados = (html: string) => html.match(/<input[^>]*checked=""[^>]*>/g) ?? [];

describe('«Su puesto»', () => {
  it('con cinco puestos o más, la hoja de computadora mide 720 y la lista va en dos columnas', () => {
    expect(claseDeHojaSuPuesto(3)).toBeUndefined();
    expect(claseDeHojaSuPuesto(4)).toBeUndefined();
    expect(claseDeHojaSuPuesto(5)).toContain('45rem');
    expect(claseDeHojaSuPuesto(8)).toContain('45rem');
    expect(pinta('recepcion', 4)).not.toContain('lg:grid-cols-2');
    expect(pinta('recepcion', 5)).toContain('lg:grid-cols-2');
  });

  it('el botón dice qué va a pasar', () => {
    expect(textoDelBoton({ nuevo: null, tienePuesto: true, guardando: false })).toBe('Elige otro puesto');
    expect(textoDelBoton({ nuevo: null, tienePuesto: false, guardando: false })).toBe('Elige un puesto');
    expect(textoDelBoton({ nuevo: 'Coach', tienePuesto: true, guardando: false })).toBe('Pasarla a Coach');
    expect(textoDelBoton({ nuevo: 'Coach', tienePuesto: true, guardando: true })).toBe('Guardando…');
  });

  it('todos los puestos con lo que hace cada uno, y solo el de hoy marcado', () => {
    const html = pinta('recepcion');
    expect(html).toContain('El puesto de Dani');
    for (const p of PUESTOS) expect(html).toContain(p.frase);
    expect(html).toContain('Recepción · el de hoy');
    expect(html.match(/el de hoy/g)).toHaveLength(1);
    expect(marcados(html)).toHaveLength(1);
    expect(html).toContain(APOYO);
    expect(html).toContain('Elige otro puesto');
    expect(html).toContain('No, dejarla así');
    expect(html).not.toContain('Sin puesto');
  });

  it('sin puesto: ninguno marcado y sin el renglón de los permisos que se pierden', () => {
    const html = pinta(null);
    expect(marcados(html)).toHaveLength(0);
    expect(html).not.toContain('el de hoy');
    expect(html).not.toContain(APOYO);
    expect(html).toContain('Elige un puesto');
  });
});

// Sin navegador, `useVentana` vale null: como en celular. Con `pc`, ventana.
describe('«Su puesto» en celular y tableta (bloque 10)', () => {
  it('celular: el aviso en un renglón, sin tarjeta; las frases solo en tableta; el tope de la lista sale del 85 %', () => {
    const html = pinta('recepcion', 5, false);
    expect(html).toContain('Lo que le cambiaste a mano se pierde.');
    expect(html).not.toContain(APOYO);
    expect(html).toMatch(/<em[^>]*max-ventana:hidden[^>]*>Su perfil/);
    expect(html).toContain('max-ventana:max-h-[max(10rem,calc(85dvh-20.2rem))]');
    expect(html).toContain('ventana:max-h-[max(10rem,calc(86dvh-20.5rem))]');
    expect(html).not.toContain('94dvh');
    // La lista se corta en seco, sin desvanecido (`supuesto-abre-ocho-390`).
    expect(html).not.toContain('mask-');
    expect(html).toContain('No, dejarla así');
  });
  it('tableta: 500, o 560 con más de cuatro', () => {
    expect(claseDeVentanaSuPuesto(4)).toBeUndefined();
    expect(claseDeVentanaSuPuesto(5)).toContain('35rem');
  });
});

const DANI: CuentaVista = {
  id: 'u1', nombre: 'Dani', correo: 'dani@prueba.mx', correoPorConfirmar: null, fotoUrl: null, estado: 'activa', nuncaEntro: false,
  puesto: { clave: 'recepcion', nombre: 'Recepción', plantilla: [] }, esSoporte: false, permisos: [], ultimaVez: null, invitacion: null, ficha: null,
};

describe('los pasos de la cuenta: un renglón de apoyo en celular', () => {
  const datos = (c: Partial<CuentaVista>, pc: boolean) =>
    renderToStaticMarkup(<PasoDatos cuenta={{ ...DANI, ...c }} pc={pc} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeCambiarCorreo />);
  const desactivar = (pc: boolean) => renderToStaticMarkup(<PasoDesactivar cuenta={DANI} pc={pc} alCerrar={vi.fn()} alGuardar={vi.fn()} />);
  const cancelar = (pc: boolean) => renderToStaticMarkup(<PasoCancelar cuenta={{ ...DANI, estado: 'invitada', invitacion: 'el lunes 7' }} pc={pc} alCerrar={vi.fn()} alGuardar={vi.fn()} />);
  /** La tarjeta blanca de los renglones de apoyo (`BloqueApoyo`). */
  const TARJETA_APOYO = 'py-[1.125rem]';
  const CORREO = 'Si cambias el correo, le llega uno para confirmarlo.';
  const FALTA = 'Falta que confirme nuevo@prueba.mx.';

  it('el nombre y el correo: el del correo; si falta que confirme, solo ese (en ventana, los dos)', () => {
    expect(datos({}, false)).toContain(CORREO);
    const cel = datos({ correoPorConfirmar: 'nuevo@prueba.mx' }, false);
    expect(cel).toContain(FALTA);
    expect(cel).not.toContain(CORREO);
    const pc = datos({ correoPorConfirmar: 'nuevo@prueba.mx' }, true);
    expect(pc).toContain(FALTA);
    expect(pc).toContain(CORREO);
  });
  it('el renglón va suelto, sin tarjeta, también en ventana (como el dibujo; el usuario, 2026-12-11)', () => {
    for (const [cel, pc] of [[datos({}, false), datos({}, true)], [desactivar(false), desactivar(true)], [cancelar(false), cancelar(true)]]) {
      expect(cel).not.toContain(TARJETA_APOYO);
      expect(pc).not.toContain(TARJETA_APOYO);
    }
    expect(cancelar(false)).toContain('El enlace que le mandamos deja de servir.');
  });
  it('¿Desactivar?: en celular queda «La puedes activar de nuevo…»; en ventana, los tres', () => {
    const cel = desactivar(false);
    expect(cel).toContain('La puedes activar de nuevo cuando quieras.');
    expect(cel).not.toContain('Ya no va a poder entrar al panel.');
    expect(cel).not.toContain('Lo que hizo se queda como está.');
    const pc = desactivar(true);
    expect(pc).toContain('Ya no va a poder entrar al panel.');
    expect(pc).toContain('Lo que hizo se queda como está.');
    expect(pc).toContain('Sí, desactivarla');
    expect(pc).toContain('No, dejarla');
  });
});

describe('la ficha en el equipo (bloque 10, `ficha-normal-390`)', () => {
  it('cada ficha con su foto o su inicial; «Todavía no tiene ficha», sin; «Guardar» apagado sin cambio', () => {
    const fichas = [
      { id: 't1', nombre: 'Mary Tere', fotoUrl: 'https://fotos.prueba/mary.webp' },
      { id: 't2', nombre: 'Cami' },
    ];
    const html = renderToStaticMarkup(<PasoFicha cuenta={DANI} pc fichas={fichas} solicitudAbierta={false} alCerrar={vi.fn()} alGuardar={vi.fn()} />);
    expect(html).toContain('src="https://fotos.prueba/mary.webp"');
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*size-10[^"]*">C<\/span>/);
    expect(html.match(/size-10/g)).toHaveLength(2);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Guardar/);
  });
});
