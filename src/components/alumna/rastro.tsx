'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { alPop, anterior, empezar, mover, pantalla, type Rastro, regreso } from '@/lib/alumna/rastro';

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

/** Cuántos pasos pidió la ✕ (`volver`), para que el `popstate` que sigue sepa a dónde llegó. */
let salto = 0;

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
    const pedido = salto;
    salto = 0;
    poner(alPop(rastro, rutaDe(window.location), pedido));
  });
}

/** Regresa `pasos` pantallas con el atrás del navegador (deja el historial como estaba, con su scroll y su adelante). */
export function volver(pasos: number) {
  salto = -pasos;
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
 * siempre la madre (la liga sin JS). `pasos`: con más de 0 se regresa con `volver(pasos)`, para no apilar otra vez la
 * anterior.
 */
export function useRegreso(madre: { href: string; nombre: string }) {
  const actual = usePathname();
  const pila = useSyncExternalStore(suscribir, () => rastro.pila, () => sinPila);
  return regreso(anterior(pila, actual), madre);
}

/**
 * La liga de la ✕ de una página hija (`CerrarHija`). Sin JS y al hidratar, una liga a la madre. Con una pantalla
 * anterior de la app, lleva su dirección y su nombre, y el clic regresa con el atrás del navegador (`volver`). Sin ella,
 * va a la madre reemplazando la hija: la ✕ es una vuelta atrás, y la madre no debe creer que venía de la hija.
 */
export function LigaRegreso({ madre, className, children }: { madre: { href: string; nombre: string }; className?: string; children: React.ReactNode }) {
  const { href, etiqueta, pasos } = useRegreso(madre);
  return (
    <Link
      href={href}
      replace={!pasos}
      aria-label={etiqueta}
      className={className}
      onClick={(e) => {
        if (!pasos || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        volver(pasos);
      }}
    >
      {children}
    </Link>
  );
}
