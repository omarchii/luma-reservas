import { hrefDeLaLista, leerDireccionAlumnas } from '@/lib/panel/alumnas/direccion';
import { puedeVerClases, tituloDeClases } from '@/lib/panel/clases/dia';
import { hrefClases, leerDireccion } from '@/lib/panel/clases/direccion';
import type { Miga } from '@/lib/panel/donde-estas';
import type { PermissionKey } from '@/lib/permissions/catalog';

/** Lo que la dirección ya dice de la hija: sus migas y a dónde lleva cerrarla (con `replace`, para que Atrás no la vuelva a abrir). */
export type HijaProvisional = { migas: Miga[]; alCerrarVaA: string };

/** Lo que se lee de la dirección (`URLSearchParams` o el de Next); de un parámetro repetido, el primero. */
export type Busqueda = { get: (nombre: string) => string | null };

/** Una pantalla del menú que abre una hija con un parámetro de su dirección. `null`: con esa dirección, ninguna. */
export type ReglaDeHija = { ruta: string; hija: (busqueda: Busqueda, permisos: ReadonlySet<PermissionKey>) => HijaProvisional | null };

/** Clases con `&clase=`: «Clases › La clase» (o «Mis clases») y cerrar deja el día. En la semana no hay clase abierta. */
const clases: ReglaDeHija = {
  ruta: '/panel/clases',
  hija: (b, permisos) => {
    if (!puedeVerClases(permisos)) return null;
    // Sin día, o con uno que no existe, la página abre hoy: `hrefClases` sin día es Clases a secas.
    const d = leerDireccion({ dia: b.get('dia') ?? undefined, clase: b.get('clase') ?? undefined, vista: b.get('vista') ?? undefined }, '');
    if (!d.clase || d.vista === 'semana') return null;
    const dia = hrefClases({ dia: d.dia });
    return { migas: [{ etiqueta: tituloDeClases(permisos), href: dia }, { etiqueta: 'La clase' }], alCerrarVaA: dia };
  },
};

/**
 * Alumnas con `&alumna=` (plan de Alumnas, tarea 5): «Alumnas › Su ficha» (el nombre lo pone la pantalla al hablar) y cerrar
 * deja la lista con su filtro y su búsqueda. Sin «Ver las alumnas» (la coach), ninguna: la página da «Sin acceso».
 */
const alumnas: ReglaDeHija = {
  ruta: '/panel/alumnas',
  hija: (b, permisos) => {
    if (!permisos.has('alumnas.ver')) return null;
    const d = leerDireccionAlumnas({ filtro: b.get('filtro') ?? undefined, q: b.get('q') ?? undefined, alumna: b.get('alumna') ?? undefined });
    if (!d.alumna) return null;
    const lista = hrefDeLaLista(d);
    return { migas: [{ etiqueta: 'Alumnas', href: lista }, { etiqueta: 'Su ficha' }], alCerrarVaA: lista };
  },
};

/** Una pantalla nueva con hija en su dirección suma aquí su regla y no toca nada más. */
const REGLAS: readonly ReglaDeHija[] = [clases, alumnas];

/**
 * La hija que la dirección ya trae, antes de que la pantalla diga la suya con `useHijaAbierta`: así el armazón sale bien
 * desde el HTML del servidor (la ✕ sin campana en celular, «dónde estás» en computadora) y no brinca al hidratarse. La
 * pantalla manda: cuando habla, pone la suya o dice que no hay (una clase que esta persona no ve abre solo el día).
 */
export function hijaProvisional(pathname: string, busqueda: Busqueda, permisos: ReadonlySet<PermissionKey>, reglas: readonly ReglaDeHija[] = REGLAS): HijaProvisional | null {
  return reglas.find((r) => r.ruta === pathname)?.hija(busqueda, permisos) ?? null;
}
