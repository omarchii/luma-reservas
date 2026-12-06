'use client';

import { Clock, Ticket } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { aButton } from '@/components/alumna/button';
import type { OfertaVista } from '@/lib/alumna/espera';
import { useHorarioParam } from '@/components/alumna/horario/params';
import { claseHref, relojCorto, relojVozFrase, segundosRestantes } from '@/lib/alumna/espera-textos';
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

/**
 * Al cerrar con la ✕ la ventana se va de golpe y el foco caería en la página entera. Si no se abrió otra ventana, va al
 * «Verlo» del renglón que deja esa oferta (en Reservar, también al llegar desde la clase) o, si no hay, al título de la
 * página. Con `directo` (se cerró sola y la oferta ya no existe: su renglón se va con la página que se vuelve a pedir),
 * al título de una vez, sin buscar el «Verlo».
 */
export function enfocarTrasCerrar(clave: string, { directo = false } = {}) {
  let intentos = 0;
  const buscar = () => {
    const activo = document.activeElement;
    if (document.querySelector('[role="dialog"]') || (activo && activo !== document.body)) return;
    const verlo = directo ? null : document.querySelector<HTMLElement>(`[data-oferta="${CSS.escape(clave)}"] a`);
    if (verlo) return verlo.focus();
    // Hasta 2 s (si va de la clase al horario, llega con la otra página); después, el título.
    if (!directo && ++intentos < 40) return void setTimeout(buscar, 50);
    const titulo = document.querySelector<HTMLElement>('main h1, main h2');
    if (!titulo) return;
    if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1');
    titulo.focus();
  };
  requestAnimationFrame(buscar);
}

/** La ventana que se queda aunque la página llegue sin su oferta: con su final, o con «Ya tomaste este lugar» (G24). */
type Fija = { como: 'final'; o: OfertaVista; final: FinalOferta } | { como: 'ya_tomado'; o: OfertaVista };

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
  // La oferta se queda fija aunque la página se vuelva a pintar sin ella: con un final (lectura 22), o con «Ya tomaste este
  // lugar» (G24), que sigue con su reloj y el renglón hasta que la cierre (la ✕ o Esc) o el reloj llegue a cero.
  const [fija, setFija] = useState<Fija | null>(null);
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
  // El reloj corre solo si hay una ventana a la vista (no en `/clase/…` ni en Mis clases, ni con todas cerradas).
  const puedeVerse = cerradas >= 0 && !sinAviso(pathname) && (fija !== null || yendo !== null || ofertas.some((x) => !quitadas.includes(claveOferta(x)) && !fueCerrada(x)));
  const servidor = useHoraServidor(ahora, puedeVerse);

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

  // Las que siguen, sin esta: con la fija de «Ya tomaste» la página ya llegó sin ella, y la cuenta («1 de 3») y la línea
  // de la siguiente no cambian a media lectura. La siguiente sale al cerrarla.
  const otras = pendientes.filter((x) => claveOferta(x) !== clave);
  const final = fija?.como === 'final' ? fija.final : null;
  const quitar = (x: OfertaVista) => {
    setQuitadas((q) => [...q, claveOferta(x)]);
    setFija(null);
  };
  return (
    <OfertaVentana
      key={claveOferta(o)}
      o={o}
      servidor={servidor}
      siguiente={final ? null : (otras[0] ?? null)}
      total={final ? 1 : otras.length + 1}
      final={final}
      setFinal={(f) => setFija({ como: 'final', o, final: f })}
      onCerrar={() => {
        // Solo la ventana con reloj tiene ✕ (los finales no).
        recordarCerrada(o);
        quitar(o);
        enfocarTrasCerrar(claveOferta(o));
      }}
      onEsc={() => quitar(o)}
      onSale={() => {
        // Sin final, se recuerda como la ✕.
        if (!final) recordarCerrada(o);
        quitar(o);
      }}
      onSuelta={() => {
        quitar(o);
        router.refresh();
      }}
      onListo={(como) => {
        quitar(o);
        // «Anotarme otra vez» se va a la clase: la otra página pone su foco. Si se cerró sola y se queda (el reloj en cero
        // con «Ya tomaste», o `tiempo` al tomar), la oferta ya no existe: el foco va directo al título.
        if (!como?.navega) enfocarTrasCerrar(claveOferta(o), { directo: true });
      }}
      onYendo={() => setYendo(o)}
      onYaTomado={() => setFija({ como: 'ya_tomado', o })}
      yaTomado={fija?.como === 'ya_tomado'}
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
  const [coach] = useHorarioParam('coach');
  const enClase = pathname.startsWith('/clase/');
  const candidatas = cerradas < 0 ? [] : ofertas.filter((o) => o.classId !== excluir && (enClase || fueCerrada(o)));
  // El reloj corre solo con algún renglón a la vista.
  const servidor = useHoraServidor(ahora, candidatas.length > 0);
  const filas = candidatas.filter((o) => segundosRestantes(o.oferta.expiresAt, servidor) > 0);
  if (filas.length === 0) return null;
  return (
    <div className="flex flex-col">
      {filas.map((o) => {
        const seg = segundosRestantes(o.oferta.expiresAt, servidor);
        return (
          // `.urge` de mas-comp.css: el boleto sin círculo, tres renglones (el del reloj siempre en tierra) y «Verlo».
          <div key={claveOferta(o)} data-oferta={claveOferta(o)} className="flex items-center gap-3 border-y border-(--a-hair) py-3 not-first:border-t-0">
            <Ticket aria-hidden className="m-0.5 size-5 shrink-0 text-ink" strokeWidth={1.6} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-medium">Se liberó tu lugar</b>
              <span className="truncate text-sm leading-[1.45] text-(--a-txt2)">
                {o.day.tag === 'HOY' ? 'Hoy' : o.day.short} {timeLabel(o.time)} con {o.coach.short}
              </span>
              <span role="timer" aria-label={relojVozFrase(seg)} className="inline-flex items-center gap-[5px] text-sm leading-[1.45] font-medium text-em">
                <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
                <span>
                  Te quedan <b className="font-semibold tabular-nums">{relojCorto(seg)}</b>
                </span>
              </span>
            </span>
            {/* Con el filtro de coach que traía (lectura 33); el nombre dice cuál, para que dos renglones no suenen igual. */}
            <Link
              href={claseHref(o.classId, { coach })}
              aria-label={`Verlo: tu lugar ${o.day.tag === 'HOY' ? 'de hoy' : `del ${o.day.title.toLowerCase()}`} a las ${timeLabel(o.time)}`}
              className={cn(aButton({ size: 'sm' }), 'shrink-0 px-4')}
            >
              Verlo
            </Link>
          </div>
        );
      })}
    </div>
  );
}
