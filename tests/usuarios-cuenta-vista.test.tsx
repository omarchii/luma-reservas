import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { pantalla } = vi.hoisted(() => ({ pantalla: { pc: true } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }), usePathname: () => '/panel/usuarios/u1', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/panel/usuarios/actions', () => ({
  setPermissionAction: vi.fn(), regresarAPuestoAction: vi.fn(), restaurarPermisosAction: vi.fn(), setActiveAction: vi.fn(),
  resendInviteAction: vi.fn(), volverAInvitarAction: vi.fn(), updateMemberAction: vi.fn(), changeEmailAction: vi.fn(),
  linkTeamMemberAction: vi.fn(), cambiarPuestoAction: vi.fn(),
}));
vi.mock('@/app/panel/ver-como/actions', () => ({ startViewAsAction: vi.fn() }));
vi.mock('@/components/shell/use-regresar', () => ({ useRegresar: () => vi.fn() }));
vi.mock('@/lib/use-desktop', () => ({ useDesktop: () => pantalla.pc }));
// La `Sheet` de verdad va en un portal, que sin navegador no pinta nada.
vi.mock('@/components/kit/sheet', () => ({
  Sheet: ({ title, description, children, sinSalida, className }: { title: ReactNode; description?: ReactNode; children?: ReactNode; sinSalida?: boolean; className?: string }) => (
    <div role="dialog" data-x={sinSalida ? 'si' : 'no'} className={className}>
      <h2>{title}</h2>
      {description}
      {children}
    </div>
  ),
}));
import { CuentaPersona } from '@/app/panel/usuarios/[id]/cuenta-persona';
import type { CuentaVista } from '@/app/panel/usuarios/[id]/cuenta';
import type { PermissionKey } from '@/lib/permissions/catalog';

const RECEPCION = ['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver', 'ajustes.ver'] as PermissionKey[];
const DANI: CuentaVista = {
  id: 'u1', nombre: 'Dani', correo: 'dani@prueba.mx', correoPorConfirmar: null, fotoUrl: null, estado: 'activa', nuncaEntro: false,
  puesto: { clave: 'recepcion', nombre: 'Recepción', plantilla: RECEPCION }, esSoporte: false, permisos: RECEPCION,
  ultimaVez: 'Ayer, 6:10 p. m.', invitacion: null, ficha: null,
};
/** La lista de Permisos, la que va detrás de la hoja. */
const LISTA = {
  puestos: [{ clave: 'recepcion', nombre: 'Recepción', deSiempre: true, orden: 1, creadoAt: '2026-01-01T00:00:00.000Z', permisos: RECEPCION }],
  filas: [{ id: 'u2', nombre: 'Lupita', correo: 'lupita@prueba.mx', foto: null, esTuya: false, puesto: 'recepcion', puestoNombre: 'Recepción', quePuede: '', entro: '', estado: 'activa' as const, invitacionMandada: false }],
};
function pinta(c: Partial<CuentaVista>, o: { esTuya?: boolean; puedeVerComo?: boolean; sinLista?: boolean } = {}) {
  return renderToStaticMarkup(
    <CuentaPersona lista={o.sinLista ? null : LISTA} cuenta={{ ...DANI, ...c }} puestos={[]} fichas={[]} solicitudAbierta={false} puedeCambiarCorreo esTuya={o.esTuya ?? false} puedeVerComo={o.puedeVerComo ?? true} />,
  );
}

beforeEach(() => {
  pantalla.pc = true;
});

describe('la cuenta de una persona, en computadora', () => {
  it('activa con cambios: cuántos permisos, «Lo de Recepción · 2 cambios» y regresar', () => {
    const html = pinta({ permisos: [...RECEPCION.filter((k) => k !== 'alumnas.nota'), 'web.publicar'] as PermissionKey[] });
    expect(html).toContain('Lo que puede hacer · 11 permisos');
    expect(html).toContain('Lo de Recepción · 2 cambios');
    expect(html).toContain('Regresar a lo de su puesto');
    expect(html).toContain('Ver el panel como Dani');
    expect(html).toContain('Entró por última vez: ayer, 6:10 p. m.');
  });
  it('sin cambios: solo «Lo de Recepción»', () => {
    const html = pinta({});
    expect(html).toContain('Lo de Recepción');
    expect(html).not.toContain('Regresar a lo de su puesto');
  });
  it('sin puesto: solo la tarjeta, con «Su puesto» y su nombre y su correo; sin interruptores', () => {
    const html = pinta({ nombre: 'Paola', puesto: null, permisos: [] });
    expect(html).toContain('Paola no tiene puesto');
    expect(html).toContain('No puede hacer nada en el panel hasta que le des uno.');
    expect(html).not.toContain('Lo que puede hacer');
    expect(html).not.toContain('Su cuenta');
    expect(html).toContain('>Su puesto</button>');
    expect(html).toContain('>Su nombre y su correo</button>');
    expect(html).not.toContain('role="switch"');
  });
  it('tu cuenta: «Es tu cuenta…», «Ir a Cuenta», el candado en gris con su frase y sin «Su puesto»', () => {
    const html = pinta({ permisos: [...RECEPCION, 'cuentas.gestionar'] as PermissionKey[] }, { esTuya: true, puedeVerComo: false });
    expect(html).toContain('Es tu cuenta. Tu nombre, tu correo y tu contraseña se cambian en Cuenta.');
    expect(html).toContain('Ir a Cuenta');
    expect(html.match(/No te lo puedes quitar a ti/g)).toHaveLength(1);
    expect(html).not.toContain('No te lo puedes quitar a ti.');
    expect(html).not.toContain('Su nombre y su correo');
    expect(html).not.toContain('Lo de Recepción · 1 cambio');
  });
  it('Soporte mirándose (duda 2): su cuenta, sin «Lo de …»', () => {
    const html = pinta({ nombre: 'Soporte', puesto: null, esSoporte: true, permisos: ['cuentas.gestionar', 'ajustes.ver'] as PermissionKey[] }, { esTuya: true, puedeVerComo: false });
    expect(html).toContain('Es tu cuenta.');
    expect(html).toContain('Lo que puede hacer · 2 permisos');
    expect(html).not.toContain('Lo de ');
    expect(html).not.toContain('no tiene puesto');
  });
  it('desactivada: su estado bajo el nombre, con qué empezó, la frase de sus permisos guardados y solo volver a activarla', () => {
    const html = pinta({ estado: 'desactivada', permisos: [...RECEPCION, 'web.publicar'] as PermissionKey[] });
    expect(html).toContain('Cuenta desactivada · dani@prueba.mx');
    expect(html).not.toContain('Recepción · dani@prueba.mx');
    expect(html).toContain('Empezó con lo de Recepción · 1 cambio');
    expect(html).not.toContain('Su nombre y su correo');
    expect(html).not.toContain('Su puesto');
    expect(html).toContain('No puede entrar. Sus permisos se quedan guardados por si vuelve.');
    expect(html).toContain('Volver a activar su cuenta');
    expect(html).not.toContain('Regresar a lo de su puesto');
  });
  it('desactivada sin contraseña: solo volver a invitarla (duda 3)', () => {
    const html = pinta({ estado: 'desactivada', nuncaEntro: true });
    expect(html).toContain('Volver a invitarla');
    expect(html).not.toContain('Volver a activar su cuenta');
    expect(html).not.toContain('Su nombre y su correo');
  });
  it.each([['computadora', true], ['celular', false]] as const)('desactivada y sin puesto, en %s: como las demás desactivadas, sin «Empezó con lo de…» (el usuario, 2026-12-11)', (_donde, pc) => {
    pantalla.pc = pc;
    const html = pinta({ estado: 'desactivada', puesto: null, permisos: [] });
    expect(html).toContain('Cuenta desactivada · dani@prueba.mx');
    expect(html).not.toContain('no tiene puesto');
    expect(html).toContain('Volver a activar su cuenta');
    expect(html).not.toContain('Su nombre y su correo');
    expect(html).not.toContain('Su puesto');
    expect(html).not.toContain('Empezó con lo de');
    if (pc) expect(html).toContain('No puede entrar. Sus permisos se quedan guardados por si vuelve.');
    else expect(html).toContain('Permisos · 0');
  });
  it('invitación enviada: reenviar, cuándo se mandó y cancelar', () => {
    const html = pinta({ estado: 'invitada', nuncaEntro: true, ultimaVez: null, invitacion: 'el lunes 7' });
    expect(html).toContain('Invitación enviada · dani@prueba.mx');
    expect(html).toContain('Volver a mandar la invitación');
    expect(html).toContain('La invitación se mandó el lunes 7');
    expect(html).toContain('Cancelar la invitación');
    expect(html).toContain('Invitación enviada');
  });
});

describe('la invitación que todavía no sale', () => {
  it.each([['computadora', true], ['celular', false]] as const)('en %s, su estado lo dice y nada dice que se mandó', (_donde, pc) => {
    pantalla.pc = pc;
    const html = pinta({ estado: 'invitada', nuncaEntro: true, ultimaVez: null, invitacion: null });
    expect(html).toContain('Falta mandar su invitación · dani@prueba.mx');
    expect(html).not.toContain('Invitación enviada');
    expect(html).toContain('>Mandar la invitación<');
    expect(html).not.toContain('Volver a mandar');
    expect(html).not.toContain('se mandó');
    expect(html).not.toContain('Se mandó');
    if (!pc) expect(html).toContain('Todavía no le llega');
    expect(html).not.toContain('Su enlace deja de servir');
  });
});

describe('en celular: una hoja con la pista', () => {
  beforeEach(() => {
    pantalla.pc = false;
  });
  it('«Su cuenta» y «Permisos · N», sus acciones (la segunda línea solo en tableta), cuándo entró, y la ✕ en vez de «Cerrar» (D-67)', () => {
    const html = pinta({ ficha: { id: 't1', nombre: 'Dani' } });
    expect(html).toContain('>Dani</h2>');
    expect(html).toContain('Recepción · dani@prueba.mx');
    expect(html).toContain('Permisos · 11');
    // La guía sigue en el código para la tableta; en celular la esconde la tarjeta (renglones de 52, sin `em`).
    expect(html).toContain('Solo miras: nada se guarda');
    expect(html).toContain('La de Dani');
    expect(html).toContain('max-ventana:[&amp;&gt;button_em]:hidden');
    expect(html).toContain('max-ventana:[&amp;&gt;button]:min-h-13');
    // Con punto y el reloj (`cuenta-dani-c-390`).
    expect(html).toContain('Entró por última vez: ayer, 6:10 p. m.');
    expect(html).not.toContain('p. m..');
    expect(html).toContain('lucide-clock');
    expect(html).not.toContain('Cerrar');
    expect(html).toContain('data-x="si"');
  });
  it('la hoja: 500 en tableta (la de `HojaD33`, tableta.css:6) y, con «Más grande», sin el ícono de arriba', () => {
    const html = pinta({});
    expect(html).not.toContain('ventana:w-[min(35rem,calc(100vw-2.5rem))]');
    expect(html).toContain('ventana:w-[min(31.25rem,calc(100vw-2.5rem))]');
    expect(html).toContain('max-ventana:[[data-letra=mas-grande]_&amp;]:[&amp;_[data-icono]]:hidden');
  });
  it('sin puesto: la pista, el aviso en su tarjeta y sus dos renglones, con la ✕ y sin «Cerrar» (def\\permisos.cjs:112-117)', () => {
    const html = pinta({ puesto: null, permisos: [] });
    expect(html).toContain('Permisos · 0');
    expect(html).toContain('<b class="font-semibold">Dani no tiene puesto.</b> No puede hacer nada en el panel hasta que le des uno.');
    expect(html).not.toContain('sin-puesto-titulo');
    expect(html).toContain('Su puesto');
    expect(html).toContain('Su nombre y su correo');
    expect(html).not.toContain('Entró por última vez:');
    expect(html).not.toContain('Cerrar');
    expect(html).toContain('data-x="si"');
  });
  it('detrás de la hoja, Permisos con su lista: fuera del lector y del teclado, y sin volver a entrar', () => {
    const html = pinta({});
    expect(html).toMatch(/<h1[^>]*>Quién entra al panel<\/h1>/);
    const detras = html.slice(0, html.indexOf('>Dani</h2>')).replace(/<div role="dialog"><h2>$/, '');
    expect(detras).toMatch(/^<div aria-hidden="true" inert=""/);
    expect(detras).toContain('Lupita');
    expect(detras).not.toMatch(/class="[^"]*\brise\b/);
  });
  it('si la lista no se pudo leer, la cuenta se ve igual y detrás solo va el título de Permisos', () => {
    const html = pinta({}, { sinLista: true });
    expect(html).toMatch(/<div aria-hidden="true" inert="">.*Quién entra al panel/);
    expect(html).not.toContain('Personas del equipo');
    expect(html).toContain('Permisos · 11');
  });
  it('en computadora la lista no va detrás de nada', () => {
    pantalla.pc = true;
    expect(pinta({})).not.toContain('Lupita');
  });
  it('invitada: cuándo se mandó va una vez, en su acción', () => {
    const html = pinta({ estado: 'invitada', nuncaEntro: true, ultimaVez: null, invitacion: 'el lunes 7 de diciembre' });
    expect(html).toContain('Invitación enviada · dani@prueba.mx');
    expect(html.match(/el lunes 7 de diciembre/g)).toHaveLength(1);
    expect(html).toContain('Su enlace deja de servir');
    expect(html).toContain('Volver a mandar la invitación');
  });
  it('el renglón de cuándo entró, también de la invitada y de la desactivada (el usuario, 2026-12-11)', () => {
    // Con punto final y la ⓘ, no el reloj (`cuenta-ross-c-390`, `cuenta-bere-c-390`).
    const invitadaHoja = pinta({ estado: 'invitada', nuncaEntro: true, ultimaVez: null, invitacion: 'el lunes 7 de diciembre' });
    expect(invitadaHoja).toContain('Todavía no entra.');
    expect(invitadaHoja).toContain('lucide-info');
    expect(invitadaHoja).not.toContain('lucide-clock');
    expect(pinta({ ultimaVez: 'Hoy, 7:40 AM' })).toContain('Entró por última vez: hoy, 7:40 AM.');
    const desactivadaHoja = pinta({ estado: 'desactivada' });
    expect(desactivadaHoja).toContain('Entró por última vez: ayer, 6:10 p. m.');
    expect(desactivadaHoja).toContain('lucide-info');
    // En computadora, como antes: la desactivada sin él y la invitada con cuándo se mandó.
    pantalla.pc = true;
    expect(pinta({ estado: 'desactivada' })).not.toContain('Entró por última vez');
    const invitada = pinta({ estado: 'invitada', nuncaEntro: true, ultimaVez: null, invitacion: 'el lunes 7 de diciembre' });
    expect(invitada).toContain('La invitación se mandó el lunes 7 de diciembre');
    expect(invitada).not.toContain('Todavía no entra');
  });
  it('tu cuenta: la frase y «Ir a Cuenta», sin acciones; la ✕ y sin «Cerrar»', () => {
    const html = pinta({}, { esTuya: true });
    expect(html).toContain('Es tu cuenta.');
    expect(html).toContain('href="/panel/cuenta"');
    expect(html).not.toContain('Su puesto');
    expect(html).not.toContain('Cerrar');
    expect(html).toContain('data-x="si"');
  });
});
