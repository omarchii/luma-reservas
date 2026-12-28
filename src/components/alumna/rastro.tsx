'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { useSalidaDelGesto } from '@/components/alumna/regresar-gesto';
import { alPop, anterior, empezar, esOtroToque, mover, pantalla, type Rastro, regreso, type Toque } from '@/lib/alumna/rastro';

/**
 * El historial de esta visita (`@/lib/alumna/rastro`). Vive en memoria: al recargar o entrar por una liga empieza de
 * nuevo, y entonces la ✕ va a la madre (J1). No se guarda en `sessionStorage` a propósito.
 */
let rastro: Rastro = { pila: [], adelante: [] };
const avisar = new Set<() => void>();
/**
 * Next llama a `pushState` y `replaceState` desde un efecto de inserción, donde React no deja pedir que se vuelva a
 * pintar: la pila cambia al momento y se avisa después.
 */
const poner = (nuevo: Rastro) => {
  if (nuevo === rastro) return;
  rastro = nuevo;
  queueMicrotask(() => {
    for (const f of avisar) f();
  });
};

/** La dirección completa, como la guarda cada entrada del historial. */
const rutaDe = (url: URL | Location) => url.pathname + url.search + url.hash;

/**
 * Cuántos pasos atrás pidió la ✕ (`volver`), para que el `popstate` que sigue sepa a dónde llegó. Mientras no llega,
 * es también el candado de la ✕: un segundo toque no pide otro salto. `soltar` lo abre si el `popstate` nunca llega.
 */
let salto = 0;
let soltar: ReturnType<typeof setTimeout> | undefined;
const abrir = () => {
  salto = 0;
  clearTimeout(soltar);
};

/** El último toque de una ✕ (`tocoLaX`). Con el teclado (`detail` 0) no hay lugar que cuidar. */
let toqueDeLaX: Toque | null = null;
const toqueDe = (e: MouseEvent): Toque => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
export function tocoLaX(e: React.MouseEvent) {
  if (e.detail) toqueDeLaX = toqueDe(e.nativeEvent);
}

/**
 * Next cambia de pantalla con `history.pushState` o `replaceState` (y lo mismo el índice de Términos con su ancla), y
 * atrás/adelante llega como `popstate`: cada uno mueve la pila al momento, una entrada por cada una del navegador.
 */
let escuchando = false;
function escuchar() {
  if (escuchando || typeof window === 'undefined') return;
  escuchando = true;
  const h = window.history;
  for (const como of ['push', 'replace'] as const) {
    const metodo = como === 'push' ? 'pushState' : 'replaceState';
    const original = h[metodo];
    h[metodo] = function (this: History, ...args: Parameters<History['pushState']>) {
      const url = args[2];
      const vuelta = original.apply(this, args);
      if (url != null) poner(mover(rastro, rutaDe(new URL(String(url), window.location.href)), como));
      return vuelta;
    };
  }
  window.addEventListener('popstate', () => {
    const pedidos = salto;
    abrir();
    poner(alPop(rastro, rutaDe(window.location), pedidos));
  });
  // Antes que nadie: el segundo toque de la ✕ no llega a lo que la pantalla nueva tenga ahí.
  window.addEventListener(
    'click',
    (e) => {
      if (!e.detail || !esOtroToque(toqueDeLaX, toqueDe(e))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
}

/**
 * Regresa `pasos` pantallas con el atrás del navegador (deja el historial como estaba, con su scroll y su adelante), si
 * la pila sigue en la pantalla de la ✕ (`desde`). Un segundo toque seguido no hace nada (punto 1 de la segunda revisión
 * de la tanda 1): antes del `popstate`, por el candado; después, mientras la ✕ vieja sigue en pantalla, porque la pila
 * ya está en otra. Sin eso, un doble toque regresaba dos pantallas o sacaba de la app.
 */
export function volver(pasos: number, desde: string | null) {
  const n = rastro.pila.length;
  if (salto || !pasos || !desde || !n || pantalla(rastro.pila[n - 1]) !== pantalla(desde)) return;
  salto = pasos;
  soltar = setTimeout(abrir, 1000);
  window.history.go(-pasos);
}

/** Lleva la pila al paso del historial. Va una vez, en el armazón de la app. */
export function RastroAlumna() {
  useEffect(() => {
    escuchar();
    // Primera carga. Si el armazón se vuelve a montar (de vuelta de una pantalla fuera de él) la pila siguió al paso;
    // si no es de la pantalla que se ve, lo de antes no es de esta visita.
    const aqui = rutaDe(window.location);
    if (!rastro.pila.length || pantalla(rastro.pila[rastro.pila.length - 1]) !== pantalla(aqui)) poner(empezar(aqui));
  }, []);
  return null;
}

const suscribir = (f: () => void) => {
  avisar.add(f);
  return () => {
    avisar.delete(f);
  };
};
const sinPila: string[] = [];

/**
 * A dónde regresa la ✕ de esta pantalla: la anterior de la app o, si no la hay, la madre. En el servidor y al hidratar,
 * siempre la madre (la liga sin JS). `pasos`: con más de 0 se regresa con `volver(pasos, desde)`, para no apilar otra
 * vez la anterior; `desde`, la pantalla de la ✕.
 */
export function useRegreso(madre: { href: string; nombre: string }) {
  const actual = usePathname();
  const pila = useSyncExternalStore(suscribir, () => rastro.pila, () => sinPila);
  return { ...regreso(anterior(pila, actual), madre), desde: actual };
}

/**
 * La liga de la ✕ de una página hija (`CerrarHija`). Sin JS y al hidratar, una liga a la madre. Con una pantalla
 * anterior de la app, lleva su dirección y su nombre, y el clic regresa con el atrás del navegador (`volver`). Sin ella,
 * va a la madre reemplazando la hija: la ✕ es una vuelta atrás, y la madre no debe creer que venía de la hija. Deslizar
 * para regresar (celular) hace lo mismo que el toque.
 */
export function LigaRegreso({ madre, className, children }: { madre: { href: string; nombre: string }; className?: string; children: React.ReactNode }) {
  const { href, etiqueta, pasos, desde } = useRegreso(madre);
  useSalidaDelGesto((router) => (pasos ? volver(pasos, desde) : router.replace(href)));
  return (
    <Link
      href={href}
      replace={!pasos}
      aria-label={etiqueta}
      className={className}
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        tocoLaX(e);
        if (!pasos) return;
        e.preventDefault();
        volver(pasos, desde);
      }}
    >
      {children}
    </Link>
  );
}
