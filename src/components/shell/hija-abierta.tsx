'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, use, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type MouseEvent, type ReactNode, type SetStateAction } from 'react';
import { pedirSalir } from '@/components/kit/guardar';
import type { Miga } from '@/lib/panel/donde-estas';
import { hijaProvisional } from '@/lib/panel/hija-provisional';
import type { PermissionKey } from '@/lib/permissions/catalog';

/*
 * Una pantalla del menú que abre una hija dentro de sí (la clase junto al día, la ficha junto a la lista; spec 4,
 * «Con columna derecha») se lo dice al armazón. Computadora: «dónde estás» con sus migas, y tocar el primer paso la
 * cierra. Celular: la cabecera de secundaria (la ✕ sin campana) y la ✕ y el gesto la cierran. La hija vive en la
 * dirección: el botón Atrás del navegador la quita y la pantalla deja de avisar.
 *
 * Mientras la pantalla no habla (el HTML del servidor, «cargando», un error), vale la provisional: la que la dirección ya
 * trae (`src/lib/panel/hija-provisional.ts`). Así entrar directo a una clase sale bien desde el primer pintado.
 */

export type HijaAbierta = { migas: Miga[]; alCerrar: () => void };
/** Lo que dijo la pantalla: su hija, o `null`, «ya miré y no hay». Sin un `Dicho`, nadie ha hablado. */
export type Dicho = { hija: HijaAbierta | null };
type Poner = Dispatch<SetStateAction<Dicho | null>>;
const SIN_PERMISOS: ReadonlySet<PermissionKey> = new Set();
const Ctx = createContext<{ hija: HijaAbierta | null; poner: Poner } | null>(null);

/** Manda lo que dijo la pantalla, también si dijo que no hay; mientras no habla, la de la dirección. */
export const laQueSeVe = (dicho: Dicho | null, provisional: HijaAbierta | null) => (dicho ? dicho.hija : provisional);

/**
 * Lo monta `Shell`, con los permisos de la persona que se ve (la provisional dice «Clases» o «Mis clases»). `inicial` solo
 * lo usan las pruebas. `useSearchParams` va sin `Suspense`: el panel es siempre dinámico (su layout lee la sesión y las
 * cookies), así que el servidor ya trae la búsqueda y nada pasa a pintarse solo en el navegador.
 */
export function HijaAbiertaProvider({ children, permisos = SIN_PERMISOS, inicial = null }: { children: ReactNode; permisos?: ReadonlySet<PermissionKey>; inicial?: HijaAbierta | null }) {
  const [dicho, poner] = useState<Dicho | null>(inicial && { hija: inicial });
  const provisional = useProvisional(permisos);
  const hija = laQueSeVe(dicho, provisional);
  const valor = useMemo(() => ({ hija, poner }), [hija]);
  useFocoAlCerrar(hija, provisional, !!dicho?.hija);
  return <Ctx value={valor}>{children}</Ctx>;
}

/** La hija que la dirección ya trae. Cerrarla reemplaza la dirección (Atrás no la vuelve a abrir), como si se llegó directo. */
function useProvisional(permisos: ReadonlySet<PermissionKey>): HijaAbierta | null {
  const router = useRouter();
  const pathname = usePathname();
  const busqueda = useSearchParams();
  return useMemo(() => {
    const p = hijaProvisional(pathname, busqueda, permisos);
    return p && { migas: p.migas, alCerrar: () => router.replace(p.alCerrarVaA, { scroll: false }) };
  }, [router, pathname, busqueda, permisos]);
}

export const claveDeMigas = (migas: Miga[]) => JSON.stringify(migas.map((m) => (m.href ? { etiqueta: m.etiqueta, href: m.href } : { etiqueta: m.etiqueta })));

/** Le dice al armazón la hija de la pantalla (o que no hay) y da con qué desdecirse: una vieja no se lleva lo que ya dijo otra pantalla. */
export function anunciarHija(poner: Poner, hija: HijaAbierta | null): () => void {
  const dicho: Dicho = { hija };
  poner(dicho);
  return () => poner((actual) => (actual === dicho ? null : actual));
}

/**
 * La pantalla dice qué hija tiene abierta. `null` es «ya miré y no hay»: quita la provisional de la dirección (una clase que
 * esta persona no ve abre solo el día). Por eso la llama siempre la pantalla, una sola vez, tenga hija o no; las que nunca
 * abren una no la llaman. Al desmontarse, se desdice. Se puede pasar un objeto nuevo en cada pintado: solo se vuelve a avisar
 * si cambia el texto de las migas, y `alCerrar` es siempre el último.
 */
export function useHijaAbierta(hija: HijaAbierta | null): void {
  const poner = use(Ctx)?.poner;
  const cerrar = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    cerrar.current = hija?.alCerrar;
    // Ya cerrada o desmontada, una pregunta «¿Salir sin guardar?» que quedara abierta no cierra nada más.
    return () => {
      cerrar.current = undefined;
    };
  });
  const clave = hija ? claveDeMigas(hija.migas) : null;
  useLayoutEffect(() => {
    if (!poner) return;
    return anunciarHija(poner, clave === null ? null : { migas: JSON.parse(clave) as Miga[], alCerrar: () => cerrar.current?.() });
  }, [poner, clave]);
}

/** Lo lee el armazón: `breadcrumbs.tsx`, `top-bars.tsx`, `use-regresar.ts` y `shell.tsx`. */
export function useHijaEnPantalla(): HijaAbierta | null {
  return use(Ctx)?.hija ?? null;
}

export function migasEnPantalla(deLaRuta: Miga[], hija: HijaAbierta | null): Miga[] {
  return hija && hija.migas.length > 0 ? hija.migas : deLaRuta;
}

/** En celular: ¿cabecera de secundaria (la ✕) y gesto de regresar? */
export function esPantallaHija(delMenu: boolean, hija: HijaAbierta | null): boolean {
  return !delMenu || hija !== null;
}

/**
 * El primer paso de «dónde estás» cierra la hija; con una tecla de más o el botón de en medio, sigue siendo liga. Va en
 * `onClickCapture`, no en `onClick`: con cambios sin guardar, `PreguntaAlSalir` detiene el clic de cualquier liga y, al
 * confirmar, haría push a su dirección (Atrás volvería a abrir la hija). Aquí se pregunta con la misma hoja y, al
 * confirmar, se cierra con `alCerrar`, como la ✕.
 */
export function alTocarMiga(hija: HijaAbierta | null, i: number) {
  if (!hija || i !== 0) return undefined;
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!pedirSalir(hija.alCerrar)) hija.alCerrar();
  };
}

/** Marca lo que recibe el foco al abrirse la hija donde toma el lugar de la pantalla (en Clases, la hora: `useDondeIba`). */
export const FOCO_HIJA = 'data-foco-hija';

/** Base UI marca así la hoja o la confirmación mientras se va. */
export const HOJA_QUE_SE_VA = '[role="dialog"][data-closed],[role="alertdialog"][data-closed]';

/**
 * Al cerrarse la hija, la ✕ o el primer paso que se tocó deja de existir y el foco se pierde: va a lo que la abrió (la
 * clase en el día) o, si ya no está o no se ve, al contenido. Si la persona está en otro control, se queda ahí; una hoja
 * que se está yendo (también «¿Salir sin guardar?») no cuenta. Con el documento por fuera, para probarlo sin navegador.
 */
export function enfocarAlCerrar(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>, abrio: HTMLElement | null): void {
  const activo = doc.activeElement;
  if (activo && activo !== doc.body && !activo.closest(HOJA_QUE_SE_VA)) return;
  if (abrio?.isConnected) {
    abrio.focus({ preventScroll: true });
    if (doc.activeElement === abrio) return;
  }
  doc.getElementById('contenido')?.focus({ preventScroll: true });
}

/**
 * ¿Se acaba de ir una hija? Si la dirección la sigue trayendo y la pantalla nunca la enseñó (`eraSuya`, no la provisional), no
 * se fue ninguna: dijo que esa no se abre. Si ya la enseñaba, sí (al volver a leer, la clase dejó de ser suya).
 */
export const pierdeElFoco = (o: { habia: boolean; eraSuya: boolean; hija: HijaAbierta | null; provisional: HijaAbierta | null }) =>
  o.habia && o.hija === null && (o.provisional === null || o.eraSuya);

/** `esSuya`: la hija es la que dijo la pantalla, no la provisional. */
function useFocoAlCerrar(hija: HijaAbierta | null, provisional: HijaAbierta | null, esSuya: boolean) {
  const previa = useRef<HijaAbierta | null>(null);
  const previaSuya = useRef(false);
  const abrio = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // Solo cuando cambia la hija: al cerrar, la dirección cambia un instante antes y ahí lo activo todavía es la ✕.
    if (hija === previa.current) return;
    const habia = previa.current !== null;
    const eraSuya = previaSuya.current;
    previa.current = hija;
    previaSuya.current = esSuya;
    if (hija) {
      const activo = document.activeElement;
      if (!habia) abrio.current = null;
      // El encabezado de la hija no la abrió: si cambian sus migas con el foco ahí, se queda la que la abrió.
      if (activo instanceof HTMLElement && activo !== document.body && !activo.hasAttribute(FOCO_HIJA)) abrio.current = activo;
    } else {
      // Si nadie la cerró (la dirección la sigue trayendo), no se regresa a lo que la abrió: al contenido.
      if (pierdeElFoco({ habia, eraSuya, hija, provisional })) enfocarAlCerrar(document, provisional ? null : abrio.current);
      abrio.current = null;
    }
  }, [hija, provisional, esSuya]);
}
