'use client';

import { Clock, Ticket } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { aButton } from '@/components/alumna/button';
import type { OfertaVista } from '@/lib/alumna/espera';
import { useHorarioParam } from '@/components/alumna/horario/params';
import { avisoOferta, claseHref, relojCorto, relojVozFrase, segundosRestantes, type AvisoOferta } from '@/lib/alumna/espera-textos';
import { timeLabel } from '@/lib/booking/time';
import { prefersReducedMotion } from '@/lib/breakpoints';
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

/** Las ofertas que el aviso que flota ya enseñó en esta visita (por si no hay dónde guardarlo). */
const avisadas = new Set<string>();

function fueAvisada(clave: string): boolean {
  if (avisadas.has(clave)) return true;
  try {
    return window.sessionStorage.getItem(`luma-oferta-avisada:${clave}`) === '1';
  } catch {
    return false;
  }
}

function recordarAvisada(clave: string) {
  avisadas.add(clave);
  try {
    window.sessionStorage.setItem(`luma-oferta-avisada:${clave}`, '1');
  } catch {
    // Sin dónde guardarlo, queda en `avisadas` hasta recargar.
  }
}

/**
 * Lo que el aviso del layout tiene encima: la clave de su ventana, `null` si ninguna, o `undefined` mientras no lo dice (al
 * cargar). Lo lee el aviso que flota, para esperar a que no haya ventana.
 */
let ventana: string | null | undefined;
const alCambiar = new Set<() => void>();
const ponerVentana = (v: string | null | undefined) => {
  if (v === ventana) return;
  ventana = v;
  for (const f of alCambiar) f();
};
const suscribirVentana = (f: () => void) => {
  alCambiar.add(f);
  return () => {
    alCambiar.delete(f);
  };
};

/**
 * Al cerrar la ventana con la ✕ (o al cerrarse sola) el foco caería en la página entera. Si no se abrió otra, va al título
 * de la página. `en`: si de ahí se va a otra página (de la clase al horario), espera a estar en ella, hasta 2 s.
 */
export function enfocarTitulo({ en }: { en?: string } = {}) {
  let intentos = 0;
  const buscar = () => {
    const activo = document.activeElement;
    if (document.querySelector('[role="dialog"]') || (activo && activo !== document.body)) return;
    if (!en || window.location.pathname === en) {
      const titulo = document.querySelector<HTMLElement>('main h1, main h2');
      if (!titulo) return;
      if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1');
      return titulo.focus();
    }
    if (++intentos < 40) setTimeout(buscar, 50);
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
  const dice = cerradas < 0 ? undefined : clave;
  useEffect(() => ponerVentana(dice), [dice]);
  useEffect(() => () => ponerVentana(undefined), []);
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
        enfocarTitulo();
        // Si la tomó o la soltó en otra pestaña u otro aparato, la página llega sin ella y el aviso que flota no la afirma
        // otra vez (si sale antes de que llegue, se quita solo).
        router.refresh();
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
        // con «Ya tomaste», o `tiempo` al tomar), la oferta ya no existe: el foco va al título.
        if (!como?.navega) enfocarTitulo();
      }}
      onYendo={() => setYendo(o)}
      onYaTomado={() => setFija({ como: 'ya_tomado', o })}
      yaTomado={fija?.como === 'ya_tomado'}
    />
  );
}

/** Cuánto se queda a la vista si nadie lo toca (D-63: unos 8 segundos). */
const FLOTA_DURA_MS = 8000;
/** Lo que espera para salir: a que la página termine de entrar y a que el aviso del layout diga si trae una ventana. */
const FLOTA_ESPERA_MS = 400;

/**
 * Lo que no deja verlo aunque esté puesto: la página oculta (otra app u otra pestaña), una hoja o ventana abierta, o un
 * menú abierto (el de Coach, en celular, tapa su mitad derecha).
 */
const tapado = () => document.visibilityState === 'hidden' || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null;
const suscribirTapado = (aviso: () => void) => {
  document.addEventListener('visibilitychange', aviso);
  const mira = new MutationObserver(aviso);
  mira.observe(document.body, { childList: true, subtree: true });
  return () => {
    document.removeEventListener('visibilitychange', aviso);
    mira.disconnect();
  };
};
const sinSuscribir = () => () => {};

/** Si algo lo tapa (`tapado`): mientras, el aviso ni sale ni cuenta sus 8 s. Solo mira con `activo`. */
function useTapado(activo: boolean): boolean {
  return useSyncExternalStore(
    activo ? suscribirTapado : sinSuscribir,
    () => activo && tapado(),
    () => false,
  );
}

/**
 * Al llegar al horario con un lugar esperándola y sin la ventana encima (la cerró con la ✕, aquí o en la clase), un aviso
 * chico que flota y se va solo (D-63; antes, renglones fijos con reloj arriba del horario). El lugar sigue en Mis clases,
 * en su clase del horario y en la campana.
 *
 * Sale **una vez por oferta y por visita** (`sessionStorage`, como la ✕): no al regresar al horario, ni al recargar, ni
 * cuando la página se vuelve a pedir. Si llega una oferta nueva, sale otra vez, con todas las que siguen en pie. Se va
 * antes si ya no queda ninguna (la tomó, la soltó o venció) o si sube la ventana. Solo en el horario de inicio: en la
 * página de una clase siguen los renglones (`OfertaRenglones`).
 */
export function OfertaFlota({ ofertas, ahora }: { ofertas: OfertaVista[]; ahora: string }) {
  const [coach] = useHorarioParam('coach');
  const encima = useSyncExternalStore(
    suscribirVentana,
    () => ventana,
    () => undefined,
  );
  const servidor = useHoraServidor(ahora, ofertas.length > 0);
  const vivas = ofertas.filter((o) => segundosRestantes(o.oferta.expiresAt, servidor) > 0);
  const claves = vivas.map(claveOferta).join(' ');
  const oculto = useTapado(claves !== '');
  const libre = encima === null && !oculto;
  // `n` cambia con cada aviso: uno nuevo empieza su cuenta de cero. null: no está a la vista. Si sube la ventana de la
  // oferta se quita; si lo tapa otra hoja o un menú, o la página se oculta, se queda y su cuenta se pausa (`Flota`).
  const [vez, setVez] = useState<{ n: number } | null>(null);
  if (vez && (encima !== null || !claves)) setVez(null);

  useEffect(() => {
    if (!libre || !claves) return;
    const todas = claves.split(' ');
    if (todas.every(fueAvisada)) return;
    const timer = setTimeout(() => {
      todas.forEach(recordarAvisada);
      setVez((v) => ({ n: (v?.n ?? 0) + 1 }));
    }, FLOTA_ESPERA_MS);
    return () => clearTimeout(timer);
  }, [libre, claves]);

  const aviso = vez ? avisoOferta(vivas, coach) : null;
  return (
    // Como `AvisoListo`: la región está siempre puesta, para que el lector diga el aviso una vez al aparecer, y fuera del
    // flujo. En computadora, el final de la columna menos 100: los 40 de su orilla, los 44 de la campana y 16 de aire.
    <div role="status" className="absolute inset-x-0 top-0 flex justify-center lg:justify-end lg:pr-[100px]">
      {vez && aviso ? <Flota key={vez.n} aviso={aviso} onFin={() => setVez(null)} /> : null}
    </div>
  );
}

/**
 * El aviso (`.gc-al` de mas-3e-c.css). Celular: a 80 de arriba, de margen a margen; tableta, 520 al centro. Computadora: un
 * renglón de 400 × 48 a la altura de las caritas de las coaches; si con la letra más grande (150 %) no cabe, la hora baja
 * de renglón (sin el «·», que quedaría al principio) para que «Verlo» no la tape. No crece a lo ancho: a 1024 llegaría al
 * título. Con la letra normal no cambia. La cuenta se pausa con el cursor encima o el foco dentro (WCAG 2.2.1). Va debajo del velo de las hojas. Con
 * «reducir movimiento», entra y se va sin animarse.
 */
function Flota({ aviso, onFin }: { aviso: AvisoOferta; onFin: () => void }) {
  const [encima, setEncima] = useState(false);
  const [foco, setFoco] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const quedan = useRef(FLOTA_DURA_MS);
  const conFoco = useRef(false);
  // Si el título, el «·» y la hora no caben en un renglón (solo con la letra grande en computadora), la hora baja de renglón
  // y el «·» se quita. Se miden los textos, no dónde quedó la hora: sin el «·» podría volver a caber y no se decidiría nunca.
  const renglon = useRef<HTMLSpanElement>(null);
  const punto = useRef(0);
  const [partido, setPartido] = useState(false);
  useLayoutEffect(() => {
    const r = renglon.current;
    const titulo = r?.children[0];
    const cuando = r?.children[1];
    const separador = cuando?.firstElementChild;
    if (!r || !titulo || !cuando || !separador) return;
    const medir = () => {
      const texto = document.createRange();
      texto.selectNodeContents(titulo);
      const t = texto.getBoundingClientRect().width;
      texto.setStartAfter(separador);
      texto.setEnd(cuando, cuando.childNodes.length);
      const hora = texto.getBoundingClientRect().width;
      if (getComputedStyle(separador).display !== 'none') punto.current = separador.getBoundingClientRect().width;
      // El hueco entre el título y el «·» y el que sigue al «·» (`gap-1.5` y `mr-1.5`): 0.375rem cada uno.
      const huecos = 0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      setPartido(t + huecos + punto.current + hora > r.clientWidth + 0.5);
    };
    medir();
    const mira = new ResizeObserver(medir);
    mira.observe(r);
    return () => mira.disconnect();
  }, []);
  const irse = useEffectEvent(() => {
    if (prefersReducedMotion()) onFin();
    else setSaliendo(true);
  });
  // También mientras lo tapa una hoja o un menú, o la página está oculta: no se gasta sin que lo vea.
  const oculto = useTapado(true);
  const pausado = encima || foco || oculto;
  useEffect(() => {
    if (pausado || saliendo) return;
    const desde = Date.now();
    const timer = setTimeout(() => irse(), Math.max(quedan.current, 0));
    return () => {
      clearTimeout(timer);
      quedan.current -= Date.now() - desde;
    };
  }, [pausado, saliendo]);
  // Si la oferta se acaba con el foco en «Verlo», el foco no se pierde: va al título. En `useLayoutEffect`, que se limpia
  // antes de quitar el aviso (al quitarlo, el navegador puede avisar que salió el foco).
  useLayoutEffect(
    () => () => {
      if (conFoco.current) enfocarTitulo();
    },
    [],
  );

  return (
    <div
      data-aviso-oferta
      onPointerEnter={() => setEncima(true)}
      onPointerLeave={() => setEncima(false)}
      onFocus={() => {
        conFoco.current = true;
        setFoco(true);
      }}
      onBlur={(e) => {
        // Sin `relatedTarget` y sin foco en la página: se fue a otra app o pestaña, no salió del aviso.
        if (e.relatedTarget === null && !document.hasFocus()) return;
        conFoco.current = false;
        setFoco(false);
      }}
      onAnimationEnd={(e) => {
        if (saliendo && e.target === e.currentTarget) onFin();
      }}
      className={cn(
        'fixed inset-x-5 top-[calc(env(safe-area-inset-top)+80px)] z-30 mx-auto flex max-w-[520px] items-center gap-3 rounded-[20px] bg-(--a-card) py-2 pr-2 pl-3.5 font-medium text-ink shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)]',
        'lg:inset-x-auto lg:top-[52px] lg:mx-0 lg:w-[400px] lg:py-1.5 lg:pr-1.5',
        saliendo ? 'animate-[a-oferta-sale_0.2s_ease-in_both]' : 'motion-safe:animate-[a-oferta-entra_0.25s_ease-out_both]',
      )}
    >
      <Ticket aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
      <span ref={renglon} className={cn('flex min-w-0 flex-1 flex-col', !partido && 'lg:flex-row lg:items-baseline lg:gap-1.5')}>
        <b className="text-[15px] leading-[1.3] font-medium lg:whitespace-nowrap">{aviso.titulo}</b>
        {aviso.cuando ? (
          <span className="text-sm leading-[1.45] text-(--a-txt2) lg:whitespace-nowrap">
            <span aria-hidden className={cn('mr-1.5 hidden', !partido && 'lg:inline')}>
              ·
            </span>
            {aviso.cuando}
          </span>
        ) : null}
      </span>
      {/* Computadora: 36 de alto, con 44 de toque. */}
      <Link href={aviso.href} aria-label={aviso.voz} className={cn(aButton({ size: 'sm' }), 'relative shrink-0 px-4 after:absolute after:inset-x-0 after:-inset-y-1 lg:h-9 lg:min-h-9')}>
        {aviso.accion}
      </Link>
    </div>
  );
}

/**
 * En la página de una clase, arriba del horario (`tiraE` de mas-2e.js): un renglón por oferta en pie, menos la de la clase
 * abierta. Ahí la ventana del layout no sale (lectura 26) y el aviso que flota tampoco: es del horario de inicio (D-63).
 */
export function OfertaRenglones({ ofertas, ahora, excluir }: { ofertas: OfertaVista[]; ahora: string; excluir?: string }) {
  const cerradas = useCerradas();
  const [coach] = useHorarioParam('coach');
  const candidatas = cerradas < 0 ? [] : ofertas.filter((o) => o.classId !== excluir);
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
          <div key={claveOferta(o)} className="flex items-center gap-3 border-y border-(--a-hair) py-3 not-first:border-t-0">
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
