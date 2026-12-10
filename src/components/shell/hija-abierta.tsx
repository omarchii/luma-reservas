'use client';

import { createContext, use, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type MouseEvent, type ReactNode, type SetStateAction } from 'react';
import { pedirSalir } from '@/components/kit/guardar';
import type { Miga } from '@/lib/panel/donde-estas';

/*
 * Una pantalla del menú que abre una hija dentro de sí (la clase junto al día, la ficha junto a la lista; spec 4,
 * «Con columna derecha») se lo dice al armazón. Computadora: «dónde estás» con sus migas, y tocar el primer paso la
 * cierra. Celular: la cabecera de secundaria (la ✕ sin campana) y la ✕ y el gesto la cierran. La hija vive en la
 * dirección: el botón Atrás del navegador la quita y la pantalla deja de avisar.
 */

export type HijaAbierta = { migas: Miga[]; alCerrar: () => void };
type Poner = Dispatch<SetStateAction<HijaAbierta | null>>;
const Ctx = createContext<{ hija: HijaAbierta | null; poner: Poner } | null>(null);

/** Lo monta `Shell`. `inicial` solo lo usan las pruebas. */
export function HijaAbiertaProvider({ children, inicial = null }: { children: ReactNode; inicial?: HijaAbierta | null }) {
  const [hija, poner] = useState<HijaAbierta | null>(inicial);
  const valor = useMemo(() => ({ hija, poner }), [hija]);
  useFocoAlCerrar(hija);
  return <Ctx value={valor}>{children}</Ctx>;
}

export const claveDeMigas = (migas: Miga[]) => JSON.stringify(migas.map((m) => (m.href ? { etiqueta: m.etiqueta, href: m.href } : { etiqueta: m.etiqueta })));

/** Pone la hija en el armazón y da con qué quitarla: quitar una vieja no se lleva la que ya puso otra pantalla. */
export function anunciarHija(poner: Poner, hija: HijaAbierta): () => void {
  poner(hija);
  return () => poner((actual) => (actual === hija ? null : actual));
}

/**
 * La pantalla dice qué hija tiene abierta (`null`: ninguna). Al desmontarse, la quita. Se puede pasar un objeto nuevo en
 * cada pintado: solo se vuelve a avisar si cambia el texto de las migas, y `alCerrar` es siempre el último.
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
    if (!poner || clave === null) return;
    return anunciarHija(poner, { migas: JSON.parse(clave) as Miga[], alCerrar: () => cerrar.current?.() });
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

function useFocoAlCerrar(hija: HijaAbierta | null) {
  const habia = useRef(false);
  const abrio = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (hija) {
      const activo = document.activeElement;
      if (!habia.current) abrio.current = null;
      if (activo instanceof HTMLElement && activo !== document.body) abrio.current = activo;
    } else if (habia.current) {
      enfocarAlCerrar(document, abrio.current);
      abrio.current = null;
    }
    habia.current = hija !== null;
  }, [hija]);
}
