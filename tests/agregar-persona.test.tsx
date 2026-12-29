import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResumenAlEmpezar } from '@/app/panel/usuarios/nueva/resumen-al-empezar';
import { TarjetasDePuesto } from '@/app/panel/usuarios/nueva/tarjetas-puesto';
import {
  NO_SE_PUDO_MANDAR,
  avisoDeInvitacion,
  conTarjetasChicas,
  puestoInicial,
  resumenAlEmpezar,
  textoDeFalloInvitar,
  tituloAlEmpezar,
  type PuestoParaInvitar,
} from '@/app/panel/usuarios/nueva/textos';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { FRASE_DE_FABRICA } from '@/lib/puestos/nombres';

const tres: PuestoParaInvitar[] = [
  { clave: 'coach', nombre: 'Coach', permisos: [...DEFAULT_ROLE_TEMPLATES.coach] },
  { clave: 'recepcion', nombre: 'Recepción', permisos: [...DEFAULT_ROLE_TEMPLATES.recepcion] },
  { clave: 'duena', nombre: 'Gerencia', permisos: [...DEFAULT_ROLE_TEMPLATES.duena] },
];
const redes: PuestoParaInvitar = { clave: 'p_abc123def4', nombre: 'Redes', permisos: ['estudio.ver', 'equipo.editar', 'galeria.editar'] as PermissionKey[] };
const pinta = (puestos: PuestoParaInvitar[], elegido: string | null) =>
  renderToStaticMarkup(<TarjetasDePuesto puestos={puestos} elegido={elegido} chicas={conTarjetasChicas(puestos.length)} animar={false} alElegir={() => {}} />);

/** Los radios marcados, por su puesto. */
const marcados = (html: string) => [...html.matchAll(/<input[^>]*>/g)].filter(([x]) => x.includes('checked=""')).map(([x]) => /value="([^"]+)"/.exec(x)?.[1]);

describe('las tarjetas del puesto (decisión 26)', () => {
  it('con tres, grandes y con la frase de cada puesto', () => {
    const html = pinta(tres, 'coach');
    expect(html).not.toContain('data-chicas');
    expect(html).toContain(FRASE_DE_FABRICA.puesto.coach);
    expect(html).toContain(FRASE_DE_FABRICA.puesto.duena);
    expect(marcados(html)).toEqual(['coach']);
  });
  it('con cuatro o más, chicas: ícono o inicial y nombre, sin frase', () => {
    const html = pinta([...tres, redes], 'p_abc123def4');
    expect(html).toContain('data-chicas=""');
    expect(html).not.toContain(FRASE_DE_FABRICA.puesto.coach);
    expect(marcados(html)).toEqual(['p_abc123def4']);
    expect(html).toContain('>Redes<');
  });
  it('sin puesto elegido, ninguna marcada', () => {
    expect(marcados(pinta(tres, null))).toEqual([]);
  });
});

describe('los textos de Agregar persona', () => {
  it('con cuatro o más, chicas', () => {
    expect(conTarjetasChicas(3)).toBe(false);
    expect(conTarjetasChicas(4)).toBe(true);
  });
  it('el puesto que llega elegido: el de ?puesto= si existe; si no, Coach', () => {
    expect(puestoInicial('recepcion', tres)).toBe('recepcion');
    expect(puestoInicial('p_no_existe', tres)).toBe('coach');
    expect(puestoInicial(['recepcion', 'duena'], tres)).toBe('coach');
    expect(puestoInicial(undefined, tres)).toBe('coach');
    expect(puestoInicial(undefined, [])).toBeNull();
  });
  it('«Al empezar va a poder»: los ocho grupos con cuántos trae, en su orden', () => {
    const r = resumenAlEmpezar(PERMISSION_GROUPS, DEFAULT_ROLE_TEMPLATES.recepcion);
    expect(r.filas.map((f) => f.id)).toEqual(['clases', 'salud', 'alumnas', 'caja', 'reportes', 'ajustes', 'pagina', 'accesos']);
    expect(r.filas.find((f) => f.id === 'caja')).toMatchObject({ n: 3 });
    expect(r.total).toBe(DEFAULT_ROLE_TEMPLATES.recepcion.length);
    expect(r.filas.find((f) => f.id === 'accesos')).toMatchObject({ n: 0 });
    expect(resumenAlEmpezar(PERMISSION_GROUPS, []).total).toBe(0);
  });
  it('los grupos donde no va a poder nada van más claros: .66 en la tarjeta blanca y .70 en la de hueso (4.5 a 1 o más)', () => {
    const puesto = { clave: 'recepcion', nombre: 'Recepción', permisos: [...DEFAULT_ROLE_TEMPLATES.recepcion] };
    const vacios = (lado: boolean) => renderToStaticMarkup(<ResumenAlEmpezar puesto={puesto} lado={lado} />).match(/<b class="[^"]*text-ink\/(66|70)[^"]*">/g) ?? [];
    const cuantos = resumenAlEmpezar(PERMISSION_GROUPS, puesto.permisos).filas.filter((f) => f.n === 0).length;
    expect(vacios(true)).toHaveLength(cuantos);
    expect(vacios(false)).toHaveLength(cuantos);
    expect(vacios(true)[0]).toContain('text-ink/66');
    expect(vacios(false)[0]).toContain('text-ink/70');
  });
  it('el título del resumen', () => {
    expect(tituloAlEmpezar('Recepción', 11)).toBe('Recepción · 11 permisos');
    expect(tituloAlEmpezar('Redes', 1)).toBe('Redes · 1 permiso');
  });
  it('lo que el servidor no explica se dice como el dibujo', () => {
    for (const message of [GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR]) expect(textoDeFalloInvitar({ message })).toBe(NO_SE_PUDO_MANDAR);
    expect(textoDeFalloInvitar(null)).toBe(NO_SE_PUDO_MANDAR); // sin internet
    expect(textoDeFalloInvitar({ message: 'Tu cuenta ya no tiene permiso para esto.' })).toBe('Tu cuenta ya no tiene permiso para esto.');
  });
  it('la cuenta se creó: si la invitación no salió, dice las dos cosas y dónde se vuelve a mandar', () => {
    expect(avisoDeInvitacion({ nombre: ' Sofi ', correo: 'sofi@prueba.mx', salio: true })).toMatch(/^Invitación enviada a sofi@prueba\.mx\. El enlace le sirve .+\.$/);
    expect(avisoDeInvitacion({ nombre: ' Sofi ', correo: 'sofi@prueba.mx', salio: false })).toBe('La invitación de Sofi no salió. Mándala otra vez desde su cuenta.');
  });
});
