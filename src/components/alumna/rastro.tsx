'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { anterior, avanzar, type Como, pantalla, regreso } from '@/lib/alumna/rastro';

/**
 * La pila de pantallas de esta visita (`@/lib/alumna/rastro`). Vive en memoria: al recargar o entrar por una liga
 * empieza de nuevo, y entonces la ✕ va a la madre (J1). No se guarda en `sessionStorage` a propósito.
 */
let pila: string[] = [];
const avisar = new Set<() => void>();
const poner = (nueva: string[]) => {
  pila = nueva;
  for (const f of avisar) f();
};

/**
 * Cómo se movió el historial desde la última pantalla: Next cambia de pantalla con `history.pushState` o `replaceState`
 * (antes de los efectos) y atrás/adelante llega como `popstate`. Se anotan las llamadas y el efecto de `RastroAlumna`
 * decide con las que son a la pantalla nueva: una liga que reemplaza (Tu salud en computadora pasa a Mis datos) no deja
 * nada detrás.
 */
let movidas: { como: Como; ruta: string }[] = [];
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
      if (url != null) movidas.push({ como, ruta: new URL(String(url), window.location.href).pathname });
      return original.apply(this, args);
    };
  }
  window.addEventListener('popstate', () => movidas.push({ como: 'pop', ruta: window.location.pathname }));
}

function comoSeLlego(ruta: string): Como {
  const aqui = movidas.filter((m) => m.ruta === pantalla(ruta));
  movidas = [];
  for (const como of ['pop', 'push', 'replace'] as const) if (aqui.some((m) => m.como === como)) return como;
  return 'push';
}

/** Lleva la pila al paso de las pantallas. Va una vez, en el armazón de la app. */
export function RastroAlumna() {
  const pathname = usePathname();
  useEffect(() => {
    escuchar();
    // Al montar el armazón (primera carga, o de vuelta de Entrar): lo de antes no es de esta visita.
    const aqui = window.location.pathname;
    if (!pila.length || pantalla(pila[pila.length - 1]) !== aqui) poner([window.location.pathname + window.location.search]);
  }, []);
  useEffect(() => {
    if (!pathname) return;
    const ruta = window.location.pathname + window.location.search;
    poner(avanzar(pila, ruta, comoSeLlego(ruta)));
  }, [pathname]);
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
 * siempre la madre (la liga sin JS). `atras`: se regresa con `history.back()`, para no apilar otra vez la anterior.
 */
export function useRegreso(madre: { href: string; nombre: string }) {
  const actual = usePathname();
  const p = useSyncExternalStore(suscribir, () => pila, () => sinPila);
  return regreso(anterior(p, actual), madre);
}

/**
 * La liga de la ✕ de una página hija (`CerrarHija`). Sin JS y al hidratar, una liga a la madre. Con una pantalla
 * anterior de la app, lleva su dirección y su nombre, y el clic regresa con `history.back()` (deja el historial como
 * estaba, con su scroll). Sin ella, va a la madre reemplazando la hija: la ✕ es una vuelta atrás, y la madre no debe
 * creer que venía de la hija.
 */
export function LigaRegreso({ madre, className, children }: { madre: { href: string; nombre: string }; className?: string; children: React.ReactNode }) {
  const { href, etiqueta, atras } = useRegreso(madre);
  return (
    <Link
      href={href}
      replace={!atras}
      aria-label={etiqueta}
      className={className}
      onClick={(e) => {
        if (!atras || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        window.history.back();
      }}
    >
      {children}
    </Link>
  );
}
