/**
 * La campanita (D-48, confirmada el 2026-12-08). Sin avisos sin leer no se mueve nunca. Con avisos, solo en dos
 * momentos: al entrar al panel, una vez por sesión (no por pantalla), y cuando sube la cuenta de sin leer con el panel
 * abierto, donde esté; ahí además el número da un brinquito. «Sesión» es la pestaña: la marca vive en sessionStorage.
 */
export type Mecida = 'entra' | 'llega' | null;

export const CLAVE_CAMPANA = 'luma_campana';

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** `antes`: la cuenta anterior en esta pestaña (null = recién montado el armazón). */
export function mecidaDe({ primeraVez, antes, ahora }: { primeraVez: boolean; antes: number | null; ahora: number }): Mecida {
  if (ahora <= 0) return null;
  if (primeraVez) return 'entra';
  if (antes !== null && ahora > antes) return 'llega';
  return null;
}

/** ¿Es la primera vez que el armazón se monta en esta sesión? Deja la marca. Si el almacenamiento falla, no. */
export function esPrimeraVez(almacen: Almacen | null): boolean {
  if (!almacen) return false;
  try {
    if (almacen.getItem(CLAVE_CAMPANA) === '1') return false;
    almacen.setItem(CLAVE_CAMPANA, '1');
    return true;
  } catch {
    return false;
  }
}

/** Al cerrar sesión: el siguiente «entrar» en esta pestaña vuelve a mecerla. */
export function olvidarCampana(almacen: Almacen | null) {
  try {
    almacen?.removeItem(CLAVE_CAMPANA);
  } catch {
    // Sin almacenamiento no hay marca que borrar.
  }
}

/** El sessionStorage del navegador, o null si no se puede usar (Safari privado viejo, bloqueado). */
export function almacenDeSesion(): Almacen | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
