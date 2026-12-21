'use client';

import { Ticket } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import type { OfertaVista } from '@/lib/alumna/espera';
import { useHorarioParam } from '@/components/alumna/horario/params';
import { useCuentaPausable } from '@/components/alumna/use-cuenta-pausable';
import { avisoOferta, segundosRestantes, type AvisoOferta } from '@/lib/alumna/espera-textos';
import { isDesktop, prefersReducedMotion } from '@/lib/breakpoints';
import { bajoRuta } from '@/lib/rutas';
import { cn } from '@/lib/utils';
import { zoomDe } from '@/lib/zoom';
import { OfertaVentana, type FinalOferta } from './oferta';
import { PUNTO_LLEGA, claveOferta, fueAvisada, puntoALaVista, recordarAvisada, tomarFlota } from './punto';
import { useHoraServidor } from './reloj';

export { claveOferta };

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

/**
 * Donde el aviso no sale (lectura 26): las páginas de una clase y Mis clases, que ya enseña su tarjeta (G14). Tampoco en la
 * compra (`/compra/*`, I3 de la revisión aparte de T3): su botón es un `<Link>` y esa página se deja con carga completa (R2).
 */
const sinAviso = (pathname: string) => pathname.startsWith('/clase/') || bajoRuta(pathname, '/mis-clases') || bajoRuta(pathname, '/compra');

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

/** ¿Está a la vista el aviso de un lugar liberado? El del lugar apartado (N5 de la compra) espera a que se vaya: van en el mismo sitio. */
const conAvisoDeOferta = () => document.querySelector('[data-aviso-oferta]:not([data-apartado])') !== null;

/** Se entera en cuanto sale o se va. Solo mira con `activo`. */
export function useOfertaALaVista(activo: boolean): boolean {
  return useSyncExternalStore(
    activo ? suscribirTapado : sinSuscribir,
    () => activo && conAvisoDeOferta(),
    () => false,
  );
}

/** ¿Puede salir otro aviso que flota? Sin la ventana de la oferta, sin nada que lo tape y sin el aviso del lugar liberado. */
export function useAvisoLibre(activo: boolean): boolean {
  const encima = useSyncExternalStore(
    suscribirVentana,
    () => ventana,
    () => undefined,
  );
  const oculto = useTapado(activo);
  const oferta = useOfertaALaVista(activo);
  return activo && encima === null && !oculto && !oferta;
}

/**
 * Al llegar al horario con un lugar esperándola y sin la ventana encima (la cerró con la ✕, aquí o en la clase), un aviso
 * chico que flota y se va solo (D-63; antes, renglones fijos con reloj arriba del horario). El lugar sigue en Mis clases,
 * en su clase del horario, en la campana y, ya que se fue, en el punto de «Mis clases» (`punto.tsx`).
 *
 * Sale **una vez por oferta y por visita** (`sessionStorage`, como la ✕): no al regresar al horario, ni al recargar, ni
 * cuando la página se vuelve a pedir. Si llega una oferta nueva, sale otra vez, con todas las que siguen en pie. Se va
 * antes si ya no queda ninguna (la tomó, la soltó o venció) o si sube la ventana. También en la página de una clase y
 * detrás de Reserva hecha (4c, `e-lib-*`; antes, renglones fijos con reloj): `enClase`, sin la de la clase abierta
 * (`excluir`). Con algo abierto encima (la hoja de la clase en celular, la ventana de Reserva hecha en computadora) espera
 * (`useTapado`), y donde no se puede ver (el horario de computadora que va escondido en la página de Reserva hecha de
 * celular) no sale ni se cuenta como visto: espera a la página que sigue.
 */
export function OfertaFlota({ ofertas, ahora, excluir, enClase = false }: { ofertas: OfertaVista[]; ahora: string; excluir?: string; enClase?: boolean }) {
  const [coach] = useHorarioParam('coach');
  const encima = useSyncExternalStore(
    suscribirVentana,
    () => ventana,
    () => undefined,
  );
  const servidor = useHoraServidor(ahora, ofertas.length > 0);
  const vivas = ofertas.filter((o) => o.classId !== excluir && segundosRestantes(o.oferta.expiresAt, servidor) > 0);
  const caja = useRef<HTMLDivElement>(null);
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
      if (!caja.current?.checkVisibility()) return;
      todas.forEach(recordarAvisada);
      setVez((v) => ({ n: (v?.n ?? 0) + 1 }));
    }, FLOTA_ESPERA_MS);
    return () => clearTimeout(timer);
  }, [libre, claves]);

  const aviso = vez ? avisoOferta(vivas, coach) : null;
  return (
    // Como `AvisoListo`: la región está siempre puesta, para que el lector diga el aviso una vez al aparecer, y fuera del
    // flujo. Va en el grupo de la derecha del renglón del título (`HorarioView`) y lo cubre entero: en computadora el aviso
    // se coloca contra él. No recibe toques: debajo están las caritas, los botones de vista y la campana.
    <div ref={caja} role="status" className="pointer-events-none absolute inset-0">
      {vez && aviso ? <Flota key={vez.n} aviso={aviso} enClase={enClase} onFin={() => setVez(null)} /> : null}
    </div>
  );
}

/**
 * El aviso (`.gc-al` de mas-3e-c.css). Celular: fijo a la pantalla, a 80 de arriba, de margen a margen; tableta, 520 al
 * centro. Mientras está, el renglón del título se apaga (4c, 7; alumna.css). Computadora (4c, 5 y 6, `.gg-ren` de
 * mas-3e-g.css): parte del renglón del título, al centro del grupo de la derecha y a 16 px de la campana (la suya: 44, 66
 * con la letra al 150 %); se va con el renglón al bajar la página. Un renglón de 400 × 48; si con la letra más grande no
 * cabe, la hora baja de renglón (sin el «·», que quedaría al principio) para que «Verlo» no la tape. No crece a lo ancho.
 * Si no queda a 8 px o más del título y de su etiqueta (con la letra al 150 %, a 1024 y 1280), los tapa y se apagan
 * (`data-tapa`). Junto a una clase abierta (`enClase`, columna de 372), bajo 1200 pierde la hora y abraza su texto, y se
 * apagan las caritas (alumna.css). La cuenta se pausa con el cursor encima o el foco dentro (WCAG 2.2.1), no si la página
 * bajó y no se ve. Va debajo del velo de las hojas. Al irse solo, se encoge hacia el punto de «Mis clases» (si se ve; si
 * no, sube y se desvanece; si quedó fuera de la pantalla, solo nace el punto). Con «reducir movimiento», entra y se va sin
 * animarse, y el punto aparece sin viaje.
 */
/**
 * Lo que dice el aviso: el de la oferta, o el del lugar apartado mientras paga (N5 de la compra), que lleva su reloj en
 * `cuando` y va a su compra con `cargaCompleta` (`<a>`: a `/compra/*` nunca con el router).
 */
type AvisoFlota = Omit<AvisoOferta, 'cuando'> & { cuando: ReactNode; cargaCompleta?: true };

/** `alPunto` en false: al irse solo sube y se desvanece (el punto de «Mis clases» es de las ofertas). */
export function Flota({ aviso, enClase, onFin, alPunto = true }: { aviso: AvisoFlota; enClase: boolean; onFin: () => void; alPunto?: boolean }) {
  const [encima, setEncima] = useState(false);
  const [foco, setFoco] = useState(false);
  // `punto`: viaja al punto de «Mis clases»; `sube`: se va como antes (no hay punto a la vista).
  const [saliendo, setSaliendo] = useState<false | 'punto' | 'sube'>(false);
  const caja = useRef<HTMLDivElement>(null);
  // Mientras está a la vista, el punto espera; al irse, lo suelta (una vez).
  const soltar = useRef<((llega?: boolean) => void) | null>(null);
  useEffect(() => {
    if (!alPunto) return;
    const fin = tomarFlota();
    soltar.current = fin;
    return () => fin();
  }, [alPunto]);
  const conFoco = useRef(false);
  // Si el título, el «·» y la hora no caben en un renglón (solo con la letra grande en computadora), la hora baja de renglón
  // y el «·» se quita. Se miden los textos, no dónde quedó la hora: sin el «·» podría volver a caber y no se decidiría nunca.
  const renglon = useRef<HTMLSpanElement>(null);
  const punto = useRef(0);
  const [partido, setPartido] = useState(false);
  // En computadora, si no cabe junto al título (8 px o más de él y de su etiqueta), lo tapa y el título se apaga.
  const [tapa, setTapa] = useState(false);
  useLayoutEffect(() => {
    const a = caja.current;
    const titulo = a?.closest('[data-titulo-horario]')?.querySelector('p[data-apaga-con-aviso~="flota"]');
    if (!a || !titulo) return;
    // Los 8 px, con el zoom del monitor grande, como las cajas (crítica 1, PC3).
    const medir = () => setTapa(isDesktop() && a.getBoundingClientRect().left < titulo.getBoundingClientRect().right + 8 * zoomDe(a));
    medir();
    const mira = new ResizeObserver(medir);
    mira.observe(a);
    mira.observe(titulo);
    mira.observe(titulo.parentElement!);
    // Lo que decide es dónde quedan, no cuánto miden: con el renglón en dos líneas, al ensanchar la ventana el aviso solo se
    // corre (sigue de 400) y nada de lo de arriba cambia de tamaño. El renglón sí cambia de ancho con la ventana.
    mira.observe(a.closest('[data-titulo-horario]')!);
    return () => mira.disconnect();
  }, []);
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
      // Todo en px de pantalla: los rem del `html` van sin el zoom del monitor grande (crítica 1, PC3).
      const huecos = 0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize) * zoomDe(r);
      setPartido(t + huecos + punto.current + hora > r.getBoundingClientRect().width + 0.5);
    };
    medir();
    const mira = new ResizeObserver(medir);
    mira.observe(r);
    return () => mira.disconnect();
  }, []);
  const irse = () => {
    if (prefersReducedMotion()) return onFin();
    const a = caja.current;
    const p = alPunto ? puntoALaVista() : null;
    // Con la página bajada se fue con el renglón del título y no se ve: no viaja, solo nace el punto (4c, 6).
    const fuera = a && (a.getBoundingClientRect().bottom <= 0 || a.getBoundingClientRect().top >= window.innerHeight);
    if (fuera && p) {
      window.dispatchEvent(new Event(PUNTO_LLEGA));
      soltar.current?.(true);
      return onFin();
    }
    if (!a || !p) return setSaliendo('sube');
    // Del centro del aviso al centro del punto. Si la barra de abajo está escondida (o regresando), el punto se mide donde
    // queda con la barra a la vista: la barra regresa para recibirlo (`PUNTO_LLEGA`).
    const [r, q] = [a.getBoundingClientRect(), p.getBoundingClientRect()];
    const barra = p.closest<HTMLElement>('[data-alumna-dock]');
    // Lo que va bajada: su caja de ahora menos su lugar sin el `translate` (`offsetTop` no lo cuenta; la barra es fija).
    const bajada = barra ? barra.getBoundingClientRect().top - barra.offsetTop * zoomDe(barra) : 0;
    // Medido en px de pantalla; el `translate` va dentro del marco, que en monitor grande lleva zoom: se divide entre él (PC3).
    const z = zoomDe(a);
    a.style.setProperty('--a-dx', `${Math.round((q.left + q.width / 2 - (r.left + r.width / 2)) / z)}px`);
    a.style.setProperty('--a-dy', `${Math.round((q.top - bajada + q.height / 2 - (r.top + r.height / 2)) / z)}px`);
    window.dispatchEvent(new Event(PUNTO_LLEGA));
    soltar.current?.(true);
    setSaliendo('punto');
  };
  // También mientras lo tapa una hoja o un menú, o la página está oculta: no se gasta sin que lo vea.
  const oculto = useTapado(true);
  const pausado = encima || foco || oculto;
  // Parada mientras está pausada o ya saliendo (`saliendo` solo es falso con `false`).
  useCuentaPausable(FLOTA_DURA_MS, pausado || saliendo !== false, irse);
  // Si la oferta se acaba con el foco en «Verlo», el foco no se pierde: va al título. En `useLayoutEffect`, que se limpia
  // antes de quitar el aviso (al quitarlo, el navegador puede avisar que salió el foco).
  useLayoutEffect(
    () => () => {
      if (conFoco.current) enfocarTitulo();
    },
    [],
  );

  const Ir = aviso.cargaCompleta ? 'a' : Link;
  return (
    <div
      ref={caja}
      data-aviso-oferta
      data-apartado={!alPunto || undefined}
      data-en-clase={enClase || undefined}
      data-tapa={tapa || undefined}
      data-saliendo={saliendo || undefined}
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
        'pointer-events-auto fixed inset-x-5 top-[calc(env(safe-area-inset-top)+80px)] z-30 mx-auto flex max-w-[520px] items-center gap-3 rounded-[20px] bg-(--a-card) py-2 pr-2 pl-3.5 font-medium text-ink shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)]',
        // Computadora: al centro del grupo (`top:0; bottom:0; margin-block:auto; height:fit-content`) y a 16 de la campana.
        'lg:absolute lg:inset-y-0 lg:right-[calc(2.75rem+16px)] lg:left-auto lg:mx-0 lg:my-auto lg:h-fit lg:py-1.5 lg:pr-1.5',
        // De 400, o lo que haya de la orilla de la columna (el renglón es contenedor) a 16 px de la campana (44, en rem).
        enClase
          ? 'lg:max-w-[min(400px,calc(100cqw-2.75rem-16px))] lg:max-[1200px]:w-max min-[1200px]:w-[min(400px,calc(100cqw-2.75rem-16px))]'
          : 'lg:w-[min(400px,calc(100cqw-2.75rem-16px))]',
        saliendo === 'punto'
          ? 'animate-[a-oferta-al-punto_0.25s_cubic-bezier(0.4,0,0.2,1)_both]'
          : saliendo
            ? 'animate-[a-oferta-sale_0.2s_ease-in_both]'
            : 'motion-safe:animate-[a-oferta-entra_0.25s_ease-out_both]',
      )}
    >
      <Ticket aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
      <span ref={renglon} className={cn('flex min-w-0 flex-1 flex-col', !partido && 'lg:flex-row lg:items-baseline lg:gap-1.5')}>
        <b className="text-[0.9375rem] leading-[1.3] font-medium lg:whitespace-nowrap">{aviso.titulo}</b>
        {aviso.cuando ? (
          <span className={cn('text-sm leading-[1.45] text-(--a-txt2) lg:whitespace-nowrap', enClase && 'lg:max-[1200px]:hidden')}>
            <span aria-hidden className={cn('mr-1.5 hidden', !partido && 'lg:inline')}>
              ·
            </span>
            {aviso.cuando}
          </span>
        ) : null}
      </span>
      {/* Computadora: 36 de alto, con 44 de toque. */}
      <Ir href={aviso.href} aria-label={aviso.voz} className={cn(aButton({ size: 'sm' }), 'relative shrink-0 px-4 after:absolute after:inset-x-0 after:-inset-y-1 lg:h-9 lg:min-h-9')}>
        {aviso.accion}
      </Ir>
    </div>
  );
}
