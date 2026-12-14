import { lastSignInLabel } from '@/lib/dates';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { shortPermissions } from '@/lib/permissions/describe';
import { FILTRO_SOPORTE } from '@/lib/puestos/direccion';
import { esDeFabrica, fraseDePuesto } from '@/lib/puestos/frase';
import { esPuestoDeSiempre, SOPORTE_NOMBRE } from '@/lib/puestos/nombres';
import { estadoDeCuenta, type FilaPersona, type PuestoEnPermisos } from './personas';

/** Lo que se toma de cada cuenta de `listMembers` (A6). */
export type CuentaParaFila = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  /** Es la cuenta de Soporte (la marca de la cuenta, no el nombre de su puesto). */
  soporte: boolean;
  active: boolean;
  invitationPending: boolean;
  /** Su invitación sí salió (tiene un enlace, vivo o vencido). */
  invitationSent: boolean;
  lastSignInAt: Date | null;
  permissions: PermissionKey[];
  photoKey: string | null;
};

/** Recepción con lo que trae de fábrica, como la dibujada (`QPH`, p5-cuentas.js:201): permiso por permiso serían once renglones. */
export const QUE_PUEDE_RECEPCION = 'Clases, alumnas, reservas, paquetes y pausas';

/**
 * Las filas de «Personas». La cuenta de Soporte (solo llega cuando es ella quien mira, duda 2) sale con el puesto «Soporte»
 * aunque guarde `duena`. Toda cuenta lleva puesto (2026-12-13, decisión del usuario; la base lo obliga): si aun así
 * llegara una sin puesto (o con uno que no esté en `puestos`), sale sin nombre y sin nada que pueda cambiar. «Qué puede cambiar»: los tres de siempre, lo de cada persona (Recepción sin cambios, su frase dibujada); uno agregado, lo
 * mismo que dice el filtro (spec, renglón 712). Tú primero, como en el dibujo; las demás, en el orden de listMembers.
 */
export function armarFilas(
  cuentas: readonly CuentaParaFila[],
  puestos: readonly PuestoEnPermisos[],
  o: { yo: string; ahora: Date; foto: (photoKey: string) => string },
): FilaPersona[] {
  const porClave = new Map(puestos.map((p) => [p.clave, p]));
  const filas = cuentas.map((m): FilaPersona => {
    const p = !m.soporte && m.role ? (porClave.get(m.role) ?? null) : null;
    const quePuede = m.soporte
      ? shortPermissions(m.permissions)
      : !p
        ? shortPermissions([])
        : esPuestoDeSiempre(p.clave)
          ? p.clave === 'recepcion' && esDeFabrica(p.clave, m.permissions)
            ? QUE_PUEDE_RECEPCION
            : shortPermissions(m.permissions)
          : fraseDePuesto({ clave: p.clave, permisos: p.permisos }, 'filtro');
    return {
      id: m.id,
      nombre: m.name,
      correo: m.email,
      puesto: m.soporte ? FILTRO_SOPORTE : (p?.clave ?? m.role ?? ''),
      puestoNombre: m.soporte ? SOPORTE_NOMBRE : (p?.nombre ?? ''),
      quePuede,
      entro: lastSignInLabel(m.lastSignInAt, o.ahora),
      estado: estadoDeCuenta(m),
      invitacionMandada: m.invitationSent,
      foto: m.photoKey ? o.foto(m.photoKey) : null,
      esTuya: m.id === o.yo,
    };
  });
  return filas.sort((a, b) => Number(b.esTuya) - Number(a.esTuya));
}
