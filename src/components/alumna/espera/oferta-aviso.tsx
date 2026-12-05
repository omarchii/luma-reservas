'use client';

import { Clock, Ticket } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { aButton } from '@/components/alumna/button';
import type { OfertaVista } from '@/lib/alumna/espera';
import { relojCorto, segundosRestantes } from '@/lib/alumna/espera-textos';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { OfertaVentana, type FinalOferta } from './oferta';
import { useHoraServidor } from './reloj';

/** Una oferta concreta: la misma fila puede recibir otra si vuelve a esperar (G18). */
export const claveOferta = (o: OfertaVista) => `${o.entryId}:${o.oferta.expiresAt}`;

const EVENTO = 'luma-oferta-cerrada';
let version = 0;
const suscribir = (aviso: () => void) => {
  window.addEventListener(EVENTO, aviso);
  return () => window.removeEventListener(EVENTO, aviso);
};

/**
 * Cuántas veces se ha cerrado una oferta con la ✕ en este aparato; -1 en el servidor. Las piezas lo leen para volver a
 * pintarse al cerrar y para saber que ya están en el navegador (`sessionStorage` solo existe ahí).
 */
export function useCerradas(): number {
  return useSyncExternalStore(
    suscribir,
    () => version,
    () => -1,
  );
}

/** ¿La cerró con la ✕? Si no se puede leer, no: sale otra vez, que es lo seguro (lectura 26). */
export function fueCerrada(o: OfertaVista): boolean {
  try {
    return window.sessionStorage.getItem(`luma-oferta-cerrada:${claveOferta(o)}`) === '1';
  } catch {
    return false;
  }
}

/** La ✕: no suelta nada. La recuerdan el aviso del layout y la ventana de la clase (B4). */
export function recordarCerrada(o: OfertaVista) {
  try {
    window.sessionStorage.setItem(`luma-oferta-cerrada:${claveOferta(o)}`, '1');
  } catch {
    // Sin dónde guardarlo, la próxima página la enseña otra vez.
  }
  version += 1;
  window.dispatchEvent(new Event(EVENTO));
}

/** Donde el aviso no sale (lectura 26): las páginas de una clase y Mis clases, que ya enseña su tarjeta (G14). */
const sinAviso = (pathname: string) => pathname.startsWith('/clase/') || pathname === '/mis-clases' || pathname.startsWith('/mis-clases/');

/**
 * «Se liberó tu lugar» al abrir la app, sobre lo que esté viendo (lectura 13). Primero la que vence antes (G10).
 * Su lista es la de la primera carga (el layout no se vuelve a pintar al navegar): las que ya pasaron de su hora no salen.
 */
export function OfertaAviso({ ofertas, ahora }: { ofertas: OfertaVista[]; ahora: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const cerradas = useCerradas();
  const [quitadas, setQuitadas] = useState<string[]>([]);
  // Con un final, la oferta se queda fija aunque la página se vuelva a pintar sin ella (lectura 22).
  const [fija, setFija] = useState<{ o: OfertaVista; final: FinalOferta } | null>(null);
  // Tomó el lugar: la ventana sigue, cargando, hasta que llega `/hecha` (C10), aunque la acción ya la haya quitado de la lista.
  const [yendo, setYendo] = useState<OfertaVista | null>(null);
  // Si se fue a otra página con el final abierto (la liga «Ver paquetes» junto a la frase), ese final ya pasó.
  const [en, setEn] = useState(pathname);
  if (en !== pathname) {
    setEn(pathname);
    setYendo(null);
    if (fija) {
      setQuitadas((q) => [...q, claveOferta(fija.o)]);
      setFija(null);
    }
  }
  const servidor = useHoraServidor(ahora, ofertas.length > 0 || fija !== null);

  // La que está a la vista: aunque llegue a cero sigue aquí, para que pase a «Se acabó el tiempo» (lectura 24).
  const [mostrada, setMostrada] = useState<string | null>(null);

  // `cerradas` es -1 en el servidor: ahí no se enseña nada (la primera pintura es la del servidor).
  const pendientes =
    cerradas < 0 ? [] : ofertas.filter((o) => !quitadas.includes(claveOferta(o)) && !fueCerrada(o) && (claveOferta(o) === mostrada || segundosRestantes(o.oferta.expiresAt, servidor) > 0));
  const o = fija?.o ?? yendo ?? pendientes[0] ?? null;
  const clave = o && !sinAviso(pathname) ? claveOferta(o) : null;
  // Se guarda al pintar (el patrón de React para recordar algo de la pintura anterior), no en un efecto.
  if (clave !== mostrada) setMostrada(clave);
  if (!o || !clave) return null;

  const quitar = (x: OfertaVista) => {
    setQuitadas((q) => [...q, claveOferta(x)]);
    setFija(null);
  };
  return (
    <OfertaVentana
      key={claveOferta(o)}
      o={o}
      servidor={servidor}
      siguiente={fija ? null : (pendientes[1] ?? null)}
      total={fija ? 1 : pendientes.length}
      final={fija?.final ?? null}
      setFinal={(final) => setFija({ o, final })}
      onCerrar={() => {
        if (!fija) recordarCerrada(o);
        quitar(o);
      }}
      onSale={() => {
        if (!fija) recordarCerrada(o);
        quitar(o);
      }}
      onSuelta={() => {
        quitar(o);
        router.refresh();
      }}
      onListo={() => quitar(o)}
      onYendo={() => setYendo(o)}
    />
  );
}

/**
 * Solo en Reservar, arriba del horario (`tiraE` de mas-2e.js): uno por oferta en pie, menos la de la clase abierta. Sale
 * después de la ✕ (lectura 26) o en una página de clase, donde la ventana del layout no sale.
 */
export function OfertaRenglones({ ofertas, ahora, excluir }: { ofertas: OfertaVista[]; ahora: string; excluir?: string }) {
  const pathname = usePathname();
  const cerradas = useCerradas();
  const servidor = useHoraServidor(ahora, ofertas.length > 0);
  if (cerradas < 0) return null;
  const enClase = pathname.startsWith('/clase/');
  const filas = ofertas.filter((o) => o.classId !== excluir && (enClase || fueCerrada(o)) && segundosRestantes(o.oferta.expiresAt, servidor) > 0);
  if (filas.length === 0) return null;
  return (
    <div className="flex flex-col">
      {filas.map((o) => {
        const seg = segundosRestantes(o.oferta.expiresAt, servidor);
        return (
          // `.urge` de mas-comp.css: el boleto sin círculo, tres renglones (el del reloj siempre en tierra) y «Verlo».
          <div key={claveOferta(o)} className="flex items-center gap-3 border-y border-(--a-hair) py-3 not-first:border-t-0">
            <Ticket aria-hidden className="m-0.5 size-5 shrink-0 text-ink" strokeWidth={1.6} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-medium">Se liberó tu lugar</b>
              <span className="truncate text-sm leading-[1.45] text-(--a-txt2)">
                {o.day.tag === 'HOY' ? 'Hoy' : o.day.short} {timeLabel(o.time)} con {o.coach.short}
              </span>
              <span role="timer" className="inline-flex items-center gap-[5px] text-sm leading-[1.45] font-medium text-em">
                <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
                <span>
                  Te quedan <b className="font-semibold tabular-nums">{relojCorto(seg)}</b>
                </span>
              </span>
            </span>
            <Link href={`/clase/${o.classId}`} className={cn(aButton({ size: 'sm' }), 'shrink-0 px-4')}>
              Verlo
            </Link>
          </div>
        );
      })}
    </div>
  );
}
