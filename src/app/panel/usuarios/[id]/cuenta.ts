import { dayLabel, STUDIO_TZ } from '@/lib/dates';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { fraseDePuesto } from '@/lib/puestos/frase';
import type { PuestoVista } from '@/lib/puestos/nombres';
import type { EstadoDeCuenta } from '../personas';

/** El error al guardar, la frase del dibujo: la misma de las pantallas de Ajustes. */
export { NO_SE_GUARDO as NO_SE_PUDO_GUARDAR } from '@/lib/panel/ajustes-comun';

/** Lo que se ve de una cuenta en su página (B4). Puro: lo usa el navegador. */
export type OpcionPuesto = { clave: string; nombre: string; frase: string };
export type CuentaVista = {
  id: string;
  nombre: string;
  correo: string;
  /** El correo nuevo que falta confirmar, si hay. */
  correoPorConfirmar: string | null;
  fotoUrl: string | null;
  estado: EstadoDeCuenta;
  /** Nunca puso contraseña (la invitación sigue pendiente). */
  nuncaEntro: boolean;
  puesto: { clave: string; nombre: string; plantilla: PermissionKey[] } | null;
  esSoporte: boolean;
  permisos: PermissionKey[];
  /** «Hoy, 3:20 p. m.»; null si nunca entró. */
  ultimaVez: string | null;
  /** «el lunes 7», «hoy», «ayer», «el 23 de noviembre» (`cuandoSeMando`): cuándo salió su invitación, aunque ya haya vencido; null si no ha salido. */
  invitacion: string | null;
  ficha: { id: string; nombre: string } | null;
};
export type Accion = 'reenviar' | 'reactivar' | 'reinvitar' | 'datos' | 'puesto' | 'verComo' | 'ficha' | 'desactivar' | 'cancelar';

/**
 * Las acciones de «Su cuenta», en el orden del dibujo (`persona5`, p5-v2.js:225). Sin puesto, «Su puesto» y su nombre y su
 * correo (el servidor sí los cambia; decidido al cerrar la fase 0): lo demás espera a que tenga uno. Desactivada, con
 * puesto o sin él, solo volver a activarla, o volver a invitarla si nunca puso contraseña (el usuario, 2026-12-11).
 */
export function accionesDe(c: CuentaVista, o: { esTuya: boolean; puedeVerComo: boolean }): Accion[] {
  if (o.esTuya || c.esSoporte) return [];
  if (c.estado === 'desactivada') return [c.nuncaEntro ? 'reinvitar' : 'reactivar'];
  if (!c.puesto) return ['puesto', 'datos'];
  if (c.estado === 'invitada') return ['reenviar', 'datos', 'puesto', 'cancelar'];
  return ['datos', 'puesto', ...(o.puedeVerComo ? (['verComo'] as const) : []), 'ficha', 'desactivar'];
}

/** Lo que tiene distinto de su puesto. En tu cuenta, «Decidir quién entra al panel» no cuenta: no se puede tocar. */
export function distintosDe(c: Pick<CuentaVista, 'puesto' | 'permisos'>, esTuya: boolean): Set<PermissionKey> {
  if (!c.puesto) return new Set();
  const tiene = new Set(c.permisos);
  const plantilla = new Set(c.puesto.plantilla);
  const fuera = new Set<PermissionKey>();
  for (const k of tiene) if (!plantilla.has(k)) fuera.add(k);
  for (const k of plantilla) if (!tiene.has(k)) fuera.add(k);
  if (esTuya && tiene.has('cuentas.gestionar')) fuera.delete('cuentas.gestionar');
  return fuera;
}

export const textoCambios = (n: number) => `${n} ${n === 1 ? 'cambio' : 'cambios'}`;
export const textoPermisos = (n: number) => `${n} ${n === 1 ? 'permiso' : 'permisos'}`;

/**
 * El aviso al mandarla o volver a invitarla: «otra vez» solo si ya había salido una (el usuario, 2026-12-11). Volver a
 * invitarla siempre lo dice: a una desactivada que nunca entró ya se le invitó, pero al desactivarla se borró su enlace
 * (`invitacion` llega null).
 */
export const avisoAlMandar = (c: Pick<CuentaVista, 'nombre' | 'invitacion'>, a: 'reenviar' | 'reinvitar') =>
  `Listo. Le mandamos la invitación ${a === 'reinvitar' || c.invitacion ? 'otra vez ' : ''}a ${c.nombre}.`;

/** El día de Cancún como número: para contar días y comparar meses. */
const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: STUDIO_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/**
 * «hoy», «ayer» o «el lunes 7» (el dibujo, p5-v2.js:251), para «Se mandó …» y «La invitación se mandó …». Más de seis días
 * atrás, o en otro mes, «el 23 de noviembre»: el día y el mes, sin el día de la semana ni el año (el usuario, 2026-12-11).
 */
export function cuandoSeMando(fecha: Date, ahora = new Date()): string {
  const d = dayLabel(fecha, ahora);
  if (d === 'Hoy') return 'hoy';
  if (d === 'Ayer') return 'ayer';
  const [dia, hoy] = [DIA.format(fecha), DIA.format(ahora)];
  const cerca = dia.slice(0, 7) === hoy.slice(0, 7) && Date.parse(hoy) - Date.parse(dia) <= 6 * 24 * 60 * 60 * 1000;
  // `d` es «lunes 23 de noviembre»: cerca, sin el mes; si no, sin el día de la semana.
  return `el ${cerca ? d.replace(/ de \S+$/, '') : d.replace(/^\S+ /, '')}`;
}

/** Los puestos de «Su puesto», en el orden de `listarPuestos`, cada uno con su frase. */
export function opcionesDePuesto(lista: readonly PuestoVista[], plantillas: Record<string, PermissionKey[]>): OpcionPuesto[] {
  return lista.map((p) => ({ clave: p.clave, nombre: p.nombre, frase: fraseDePuesto({ clave: p.clave, permisos: plantillas[p.clave] ?? [] }, 'puesto') }));
}
