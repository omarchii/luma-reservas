/** Lo que dice y a dónde lleva el renglón de su cuenta. */
export type CuentaFicha = { titulo: string; href: string | null; invitar: string | null };

/**
 * El renglón de su cuenta, abajo en la ficha del equipo (dibujo, p5-linea.js:171-172). Con cuenta, con qué puesto entra
 * y, a quien lleva Permisos, la liga a su cuenta; sin cuenta, «No entra al panel» e «Invitar al panel» con su ficha ya
 * elegida (5.2). Sin permiso de cuentas, no hay liga ni botón (spec §3). Toda cuenta ligada a una ficha lleva puesto
 * (2026-12-13, decisión del usuario; regla `user_con_puesto`): la llave `user.role` → `puesto.clave` asegura su nombre, y Soporte, la única que podría ir sin él, nunca queda ligada a una ficha.
 */
export function cuentaDeFicha({
  cuenta,
  fichaId,
  puedeCuentas,
}: {
  cuenta: { id: string; puesto: string } | null;
  fichaId: string;
  puedeCuentas: boolean;
}): CuentaFicha {
  if (cuenta) {
    return {
      titulo: `Entra al panel como ${cuenta.puesto}`,
      href: puedeCuentas ? `/panel/usuarios/${encodeURIComponent(cuenta.id)}` : null,
      invitar: null,
    };
  }
  return { titulo: 'No entra al panel', href: null, invitar: puedeCuentas ? `/panel/usuarios/nueva?ficha=${encodeURIComponent(fichaId)}` : null };
}
