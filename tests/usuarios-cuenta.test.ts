import { describe, expect, it } from 'vitest';
import {
  accionesDe, avisoAlMandar, cuandoSeMando, distintosDe, NO_SE_PUDO_GUARDAR,
  opcionesDePuesto, textoCambios, textoPermisos, type CuentaVista,
} from '@/app/panel/usuarios/[id]/cuenta';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const RECEPCION = ['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver', 'ajustes.ver'] as PermissionKey[];

function cuenta(p: Partial<CuentaVista> = {}): CuentaVista {
  return {
    id: 'u1', nombre: 'Dani', correo: 'dani@prueba.mx', correoPorConfirmar: null, fotoUrl: null,
    estado: 'activa', nuncaEntro: false, puesto: { clave: 'recepcion', nombre: 'Recepción', plantilla: RECEPCION },
    esSoporte: false, permisos: RECEPCION, ultimaVez: 'Ayer, 6:10 p. m.', invitacion: null, ficha: null, ...p,
  };
}

describe('accionesDe', () => {
  it('activa: nombre y correo, puesto, ver como, ficha y desactivar', () => {
    expect(accionesDe(cuenta(), { esTuya: false, puedeVerComo: true })).toEqual(['datos', 'puesto', 'verComo', 'ficha', 'desactivar']);
  });
  it('sin «Ver como» si no se puede', () => {
    expect(accionesDe(cuenta(), { esTuya: false, puedeVerComo: false })).toEqual(['datos', 'puesto', 'ficha', 'desactivar']);
  });
  it('invitación enviada: reenviar, datos, puesto y cancelar', () => {
    expect(accionesDe(cuenta({ estado: 'invitada' }), { esTuya: false, puedeVerComo: false })).toEqual(['reenviar', 'datos', 'puesto', 'cancelar']);
  });
  it('desactivada que ya entró: solo volver a activarla', () => {
    expect(accionesDe(cuenta({ estado: 'desactivada' }), { esTuya: false, puedeVerComo: false })).toEqual(['reactivar']);
  });
  it('desactivada que nunca puso contraseña: solo volver a invitarla (duda 3)', () => {
    expect(accionesDe(cuenta({ estado: 'desactivada', nuncaEntro: true }), { esTuya: false, puedeVerComo: false })).toEqual(['reinvitar']);
  });
  it('tu cuenta: nada (la franja dice «Es tu cuenta…»), y nunca «Su puesto» (duda 4)', () => {
    expect(accionesDe(cuenta(), { esTuya: true, puedeVerComo: false })).toEqual([]);
  });
  it('sin puesto: «Su puesto» y, porque el servidor sí los cambia, su nombre y su correo', () => {
    for (const estado of ['activa', 'invitada'] as const)
      expect(accionesDe(cuenta({ estado, puesto: null, permisos: [] }), { esTuya: false, puedeVerComo: true })).toEqual(['puesto', 'datos']);
  });
  it('desactivada y sin puesto: como las demás desactivadas, solo volver a activarla o a invitarla (el usuario, 2026-12-11)', () => {
    const o = { esTuya: false, puedeVerComo: false };
    expect(accionesDe(cuenta({ estado: 'desactivada', puesto: null, permisos: [] }), o)).toEqual(['reactivar']);
    expect(accionesDe(cuenta({ estado: 'desactivada', nuncaEntro: true, puesto: null, permisos: [] }), o)).toEqual(['reinvitar']);
  });
});

describe('distintosDe', () => {
  it('lo que se prendió o se apagó contra su puesto', () => {
    const permisos = [...RECEPCION.filter((k) => k !== 'alumnas.nota'), 'web.publicar'] as PermissionKey[];
    expect([...distintosDe(cuenta({ permisos }), false)].sort()).toEqual(['alumnas.nota', 'web.publicar']);
  });
  it('en tu cuenta no cuenta «Decidir quién entra al panel» que tienes', () => {
    const permisos = [...RECEPCION, 'cuentas.gestionar'] as PermissionKey[];
    expect([...distintosDe(cuenta({ permisos }), true)]).toEqual([]);
    expect([...distintosDe(cuenta({ permisos }), false)]).toEqual(['cuentas.gestionar']);
  });
  it('sin puesto, nada es distinto', () => {
    expect(distintosDe(cuenta({ puesto: null, permisos: [] }), false).size).toBe(0);
  });
});

describe('textos', () => {
  it('cambios y permisos en singular y plural', () => {
    expect(textoCambios(1)).toBe('1 cambio');
    expect(textoCambios(3)).toBe('3 cambios');
    expect(textoPermisos(1)).toBe('1 permiso');
    expect(textoPermisos(12)).toBe('12 permisos');
  });
  it('cuándo se mandó la invitación', () => {
    const ahora = new Date('2026-12-09T18:00:00Z');
    expect(cuandoSeMando(new Date('2026-12-09T15:00:00Z'), ahora)).toBe('hoy');
    expect(cuandoSeMando(new Date('2026-12-08T15:00:00Z'), ahora)).toBe('ayer');
    expect(cuandoSeMando(new Date('2026-12-07T15:00:00Z'), ahora)).toBe('el lunes 7');
    expect(cuandoSeMando(new Date('2026-12-03T15:00:00Z'), ahora)).toBe('el jueves 3');
  });
  it('hace más de seis días, o en otro mes, el día y el mes, sin el de la semana (el usuario, 2026-12-11)', () => {
    const ahora = new Date('2026-12-09T18:00:00Z');
    // Seis días justos sigue «el jueves 3» (arriba); siete ya no.
    expect(cuandoSeMando(new Date('2026-12-02T15:00:00Z'), ahora)).toBe('el 2 de diciembre');
    expect(cuandoSeMando(new Date('2026-11-23T15:00:00Z'), ahora)).toBe('el 23 de noviembre');
    // Otro mes, aunque sea dentro de los seis días.
    expect(cuandoSeMando(new Date('2026-11-30T15:00:00Z'), new Date('2026-12-03T15:00:00Z'))).toBe('el 30 de noviembre');
    // Otro año: también sin el año.
    expect(cuandoSeMando(new Date('2026-12-30T15:00:00Z'), new Date('2027-01-03T15:00:00Z'))).toBe('el 30 de diciembre');
  });
  it('los días son los de Cancún, no los de la hora universal', () => {
    // Las 11 de la noche del 30 de noviembre allá ya son diciembre en hora universal.
    expect(cuandoSeMando(new Date('2026-12-01T04:00:00Z'), new Date('2026-12-03T15:00:00Z'))).toBe('el 30 de noviembre');
    // Las 11:30 de la noche del 7 allá ya son el 8 en hora universal: del 1 al 7 son seis días, no siete.
    expect(cuandoSeMando(new Date('2026-12-01T15:00:00Z'), new Date('2026-12-08T04:30:00Z'))).toBe('el martes 1');
    expect(cuandoSeMando(new Date('2026-12-01T15:00:00Z'), new Date('2026-12-08T15:00:00Z'))).toBe('el 1 de diciembre');
  });
  it('el aviso al mandar la invitación: «otra vez» solo si ya había salido (el usuario, 2026-12-11)', () => {
    expect(avisoAlMandar(cuenta({ nombre: 'Abril', invitacion: null }), 'reenviar')).toBe('Listo. Le mandamos la invitación a Abril.');
    expect(avisoAlMandar(cuenta({ nombre: 'Ross', invitacion: 'el lunes 7' }), 'reenviar')).toBe('Listo. Le mandamos la invitación otra vez a Ross.');
    // Volver a invitarla: ya se le invitó, aunque al desactivarla se borró su enlace.
    expect(avisoAlMandar(cuenta({ nombre: 'Sara', estado: 'desactivada', nuncaEntro: true, invitacion: null }), 'reinvitar')).toBe('Listo. Le mandamos la invitación otra vez a Sara.');
  });
  it('el error de red, con la frase del dibujo', () => {
    expect(NO_SE_PUDO_GUARDAR).toBe('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
  });
});

describe('opcionesDePuesto', () => {
  it('guarda el orden y pone la frase de cada puesto', () => {
    const lista = [
      { clave: 'duena', nombre: 'Gerencia', deSiempre: true, orden: 0, creadoAt: '2026-01-01T00:00:00.000Z' },
      { clave: 'p-redes', nombre: 'Redes', deSiempre: false, orden: 3, creadoAt: '2026-01-02T00:00:00.000Z' },
    ];
    const op = opcionesDePuesto(lista, { duena: [...DEFAULT_ROLE_TEMPLATES.duena], 'p-redes': ['web.publicar'] as PermissionKey[] });
    expect(op.map((o) => o.clave)).toEqual(['duena', 'p-redes']);
    expect(op[0].frase).toBe('Todo en el panel.');
    expect(op[1].frase.length).toBeGreaterThan(0);
  });
});
