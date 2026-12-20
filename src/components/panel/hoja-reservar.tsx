'use client';

import { Bell, CalendarCheck, CalendarPlus, ChevronLeft, ChevronRight, Ticket, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { startTransition, useCallback, useEffect, useRef, useState, useTransition, type ComponentProps, type ReactNode } from 'react';
import { toast } from 'sonner';
import { cambiarPorAlumnaAction, claseAction, diaAction, quedanAction, reservarPorAlumnaAction } from '@/app/panel/clases/actions';
import { Pista } from '@/components/kit/pista';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BuscarAlumnaPaso, type AlumnaElegida } from '@/components/panel/buscar-alumna';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie, Tropiezo, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { FilaAlumna, FilaNueva, PasoSinClases, TITULO_SIN_CLASES } from '@/components/panel/piezas-reservar';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { dayLabelShort, laHora, studioDate } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { Quedan } from '@/lib/equipo/reservas';
import { ENTRADAS_ALUMNAS, type EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { deLaBusqueda, loQueSeSabe, porPedir, textoFilaSinClases, textoQuedan, textoUsa } from '@/lib/panel/quedan';
import { dejarDeReleer, releerAlIrse } from '@/lib/panel/releer-con-red';
import {
  YA_CANCELADA,
  clasesParaReservar,
  dejaViejo,
  diaConMes,
  diaDeLaClase,
  esSuClase,
  laQueSiQuedo,
  pasoTrasClase,
  primerPaso,
  queDijo,
  reservasDe,
  textoCambio,
  textoDelBoton,
  textoListo,
  textoLugares,
  textoNoQuedo,
  textoQuedoEnOtra,
  textoSinRed,
  textoYaReservadas,
  tituloDelPaso,
  trasFallo,
  type Intento,
  type PasoReservar,
  type QueDijo,
} from '@/lib/panel/reservar';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { siRedirige } from '@/lib/panel/sin-sesion';

export { PasoSinClases };

/** Lo que devuelve un cambio de clase que salió bien (para el «Deshacer» de «Cambiarla», D-37). */
export type CambioHecho = { bookingId: string; reformerNumber: number; time: string };

/**
 * Lo que pasó al guardar. `leida`: la clase vuelta a leer tras «ganado» o «llena» (null si no se leyó). `sin-red`: no llegó
 * respuesta. `recuperada`: se guardó en un intento de antes y solo se había cortado la respuesta. `en-otra` (al cambiarla):
 * lo mismo, pero el que se guardó fue el cambio a otra clase, no a la que se acaba de pedir: no es un «Listo».
 */
export type AlGuardar =
  | { tipo: 'hecho'; data: { bookingId: string; reformerNumber: number }; recuperada?: true }
  | { tipo: 'en-otra'; dia: string; time: string; reformerNumber: number }
  | { tipo: 'fallo'; q: QueDijo; message: string; leida: ClaseEquipo | null }
  | { tipo: 'sin-red' };

/**
 * Reserva (o la cambia, con `cambiar`) y, si el lugar se ganó o la clase se llenó, vuelve a leer la clase. Sin red, la
 * acción lanza (`fetch` falla) y, en React 19, una promesa rechazada dentro de la transición llega al `error.tsx`: aquí
 * se atrapa y da `sin-red`, para que la hoja diga «No se pudo …» con lo elegido intacto (cambio aceptado 26). Si la
 * sesión se cerró, también rechaza, y Next ya va solo a Entrar.
 * `perdidos`: los intentos de esta hoja que se quedaron sin respuesta. Pudieron guardarse; entonces el reintento dice «Ya
 * tiene lugar en esta clase.» o, al cambiarla, «Esta reserva ya está cancelada.»: se busca esa reserva y, si está, es `hecho` (o `en-otra`).
 */
export async function guardarReserva(p: {
  cambiar?: { bookingId: string; studentId: string };
  studentId: string;
  classId: string;
  reformerId: string;
  perdidos?: Intento[];
}): Promise<AlGuardar> {
  try {
    const r = p.cambiar
      ? await cambiarPorAlumnaAction({ studentId: p.cambiar.studentId, bookingId: p.cambiar.bookingId, toClassId: p.classId, reformerId: p.reformerId })
      : await reservarPorAlumnaAction({ studentId: p.studentId, classId: p.classId, reformerId: p.reformerId });
    if (r.ok) return { tipo: 'hecho', data: r.data };
    const q = queDijo(r.message);
    const ella = p.cambiar?.studentId ?? p.studentId;
    const suyos = (p.perdidos ?? []).filter((i) => i.studentId === ella);
    if (q === 'otro' && suyos.length > 0) {
      // Al cambiarla, la de antes ya no está: pudo quedar en cualquiera de las clases que se pidieron. Al reservar, solo en esta.
      for (const classId of new Set(suyos.map((i) => i.classId))) {
        if (!p.cambiar && classId !== p.classId) continue;
        const c = await claseAction(classId);
        const suya = c.ok ? laQueSiQuedo(c.data, ella, suyos, p.cambiar?.bookingId) : null;
        if (!c.ok || !suya) continue;
        if (classId === p.classId) return { tipo: 'hecho', data: suya, recuperada: true };
        return { tipo: 'en-otra', dia: c.data.localDate, time: c.data.time, reformerNumber: suya.reformerNumber };
      }
    }
    if (q !== 'ganado' && q !== 'llena') return { tipo: 'fallo', q, message: r.message, leida: null };
    const nueva = await claseAction(p.classId);
    return { tipo: 'fallo', q, message: r.message, leida: nueva.ok ? nueva.data : null };
  } catch (e) {
    await siRedirige(e);
    return { tipo: 'sin-red' };
  }
}

type Comun = {
  /** El día de la clase ("2026-12-09"): de él salen las clases si no llega una. */
  dia: string;
  /** Desde la ficha («Reservarle», Alumnas): los días que se pueden elegir; arriba de las clases sale la pista del día. */
  dias?: string[];
  clase?: ClaseEquipo;
  alumna?: AlumnaElegida;
  /**
   * Cambiarla de clase o de lugar (con `alumna`): usa `cambiarPorAlumnaAction` y los textos del bloque 2 (cambio aceptado
   * 25). Con `alCambiar`, al salir bien no avisa: le pasa la reserva nueva a quien la cambió. «No, dejarla donde está»
   * llama `alDejarla`; sin él, cierra. `icono`: el del primer paso (las dos flechas de «cambia», p2-linea.js:352); los que
   * siguen van sin ícono. `suClase`: bajo su nombre, dónde está ahora («Hoy a las 9:00 AM · lugar 1», p2-linea.js:340).
   */
  cambiar?: { bookingId: string; studentId: string; alCambiar?: (r: CambioHecho) => void; alDejarla?: () => void; icono?: ReactNode; suClase?: string };
  /**
   * «Reservarle» desde la ficha (dibujo de lo apartado de Alumnas, J, aprobado el 2026-12-12): en su renglón del primer paso,
   * lo que ya tiene reservado (`reservadas`, sus próximas clases); el paso del lugar se llama «¿En qué lugar?», sin ícono
   * y sin su renglón, como en Cambiarla. En Clases no llega y nada cambia.
   */
  deLaFicha?: { reservadas: { localDate: string; time: string }[] };
  /** Con él se decide si salen «Vender un paquete» y «Es una alumna nueva»; la reserva la vuelve a revisar el servidor. */
  permisos: ReadonlySet<PermissionKey>;
  alTerminar?: () => void;
  /**
   * «Ver las clases de este día» de «Vender y reservar» con la clase llena (dibujo de lo apartado de Alumnas, parte 2,
   * `vyr-llena`; decidido por el usuario el 2026-12-12): la hoja se cierra y quien la abrió deja ese día a la vista en Clases
   * (Clases cierra la clase; desde la ficha se va a Clases). Sin él, solo se cierra.
   */
  verElDia?: (dia: string) => void;
};

/** Al salir bien. «Cambiarla» (Alumnas) avisa ella con su «Deshacer», que necesita la reserva nueva; si no, el «Listo» de aquí. */
export function avisarHecho(r: { bookingId: string; reformerNumber: number }, p: { nombre: string; time: string; cambiar?: { alCambiar?: (r: CambioHecho) => void } }) {
  if (p.cambiar?.alCambiar) p.cambiar.alCambiar({ bookingId: r.bookingId, reformerNumber: r.reformerNumber, time: p.time });
  else avisarListo(p.cambiar ? textoCambio(p.nombre, r.reformerNumber, p.time) : textoListo(p.nombre, r.reformerNumber, p.time));
}

/**
 * Desde el Inicio, ningún paso de reservar lleva el círculo del ícono arriba: el título va justo bajo la manija (bloque 10:
 * `b1hoja` recibe '' en todos, p1-linea.js:300; decidido por el usuario el 2026-12-11). Desde Clases sí lo lleva en todos sus
 * pasos, como lo traía Alumnas (decidido por el usuario el 2026-12-13, unión del lote 5). En el panel solo el círculo de la
 * `Sheet` lleva `data-icono`; el ícono se le sigue pasando para que centre el título y aparte los 36 de la ✕. Solo en los
 * pasos de reservar (`data-pasos-reservar`): lo que pone Alumnas dentro de esta hoja (vender y reservar, alumna nueva) lleva
 * el suyo, como su dibujo. Al cambiarla y desde la ficha no se usa: esos pasos llevan el ícono que les toca
 * (`CambiaEncabezado`, abajo).
 */
const SIN_ICONO = 'has-[[data-pasos-reservar]]:[&_[data-icono]]:hidden';

/** La hoja de reservar por una alumna (bloque 1, p7 y p8). En celular sube; en computadora, cuadro sobre el día. */
export function HojaReservar({
  open,
  onOpenChange,
  finalFocus,
  sinIcono,
  ...p
}: Comun & Pick<ComponentProps<typeof HojaD33>, 'open' | 'onOpenChange' | 'finalFocus'> & {
  /** Sin el círculo del ícono en los pasos de reservar (`SIN_ICONO`): desde el Inicio. */
  sinIcono?: boolean;
}) {
  // Siempre montados (mientras la hoja baja se queda lo que había); cada vez que se abre, desde el principio.
  const [vez, setVez] = useState(0);
  const [antes, setAntes] = useState(open);
  if (open !== antes) {
    setAntes(open);
    if (open) setVez((v) => v + 1);
  }
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} finalFocus={finalFocus} icono={<CalendarPlus />} titulo={p.cambiar ? 'Cambiarla de clase' : 'Reservar por una alumna'} sinSalida botones={null} className={sinIcono && !p.cambiar && !p.deLaFicha ? SIN_ICONO : undefined}>
      <PasosReservar key={vez} {...p} cerrar={() => onOpenChange(false)} />
    </HojaD33>
  );
}

const ICONO = <CalendarPlus />;
const TOPE_AL_CERRAR = 1_500;

/** Los pasos, dentro de una `HojaD33` ya abierta (también los usa «Cambiarla» de Alumnas). */
export function PasosReservar({
  dia,
  dias,
  clase,
  alumna,
  cambiar,
  deLaFicha,
  permisos,
  cerrar,
  alTerminar,
  verElDia,
  entradas = ENTRADAS_ALUMNAS,
}: Comun & { cerrar: () => void; entradas?: EntradasDeAlumnas }) {
  const [quien, setQuien] = useState<AlumnaElegida | null>(alumna ?? null);
  const [cual, setCual] = useState<ClaseEquipo | null>(clase ?? null);
  // La clase se tocó en la lista de esta hoja: se puede regresar a ella.
  const [deLaLista, setDeLaLista] = useState(false);
  const [paso, setPaso] = useState<PasoReservar>(() => primerPaso({ alumna: !!alumna, clase: clase ?? null }));
  const [lugar, setLugar] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aparte, setAparte] = useState<'vender' | 'nueva' | null>(null);
  const [intento, setIntento] = useState(0);
  const [guardando, empezar] = useTransition();
  const [diaElegido, setDia] = useState(dia);
  const [hoy] = useState(() => studioDate(new Date()));
  const clases = useLectura(paso === 'clase' ? `${diaElegido}|${intento}` : null, () => diaAction(diaElegido));
  const lista = clases?.tipo === 'lista' ? clasesParaReservar(clases.datos) : null;
  // Cuántas clases le quedan para ese día. Al cambiarla no se dice: no usa otra. Si llegó de la búsqueda, ya lo trae; desde la
  // ficha, o si luego cambió el día, se pide.
  const fecha = cual?.localDate ?? diaElegido;
  const [buscado, setBuscado] = useState(() => deLaBusqueda(null));
  const { trae, clave } = loQueSeSabe({ quien, buscado, fecha, paso, cambiar: !!cambiar });
  const leQuedan = useLectura(clave, () => quedanAction({ ids: [quien!.id], fecha }));
  const quedan = trae ?? (quien && leQuedan?.tipo === 'lista' ? leQuedan.datos[quien.id] : undefined);
  // Lo último que se supo de ella para ese día se queda mientras se vuelve a pedir: el tropiezo sin clases no enseña «Venderle
  // un paquete» un momento para luego quitarlo (caso 11 del dinero).
  // Se compara por lo que dice (la lectura puede traer otro objeto igual en cada vuelta).
  const [sabido, setSabido] = useState<{ llave: string; q: Quedan } | null>(null);
  const deQuien = quien ? `${quien.id}|${fecha}` : null;
  const llave = quedan && deQuien ? `${deQuien}|${JSON.stringify(quedan)}` : null;
  if (llave && quedan && sabido?.llave !== llave) setSabido({ llave, q: quedan });
  const ultimo = quedan ?? (sabido && deQuien && sabido.llave.startsWith(`${deQuien}|`) ? sabido.q : undefined);
  // Ya tiene un paquete que ese día no le sirve: no se le ofrece la venta (caso 11, opción A, aprobado el 2026-12-12).
  const noSirve = ultimo?.tipo === 'sin-clases' && ultimo.ventaNoSirve ? ultimo : null;
  const usa = quedan ? textoUsa(quedan) : null;
  const puedeVender = permisos.has('paquetes.vender') || permisos.has('paquetes.cortesia');
  const puedeAlta = permisos.has('alumnas.alta');

  // ¿La hoja sigue a la vista? Si la cerraron con una reserva en vuelo, lo que conteste el servidor se dice en un aviso y no
  // vuelve a cerrar (podría ser ya otra).
  const abierta = useHojaAbierta();
  const aLaVista = useRef(true);
  const refrescar = useRef(() => {});
  // Un intento dejó viejo lo de atrás (`dejaViejo`): al irse la hoja, o estos pasos, se vuelve a leer en cuanto haya red.
  const porReleer = useRef(false);
  const releerLoDeAtras = useCallback(() => {
    if (!porReleer.current) return;
    porReleer.current = false;
    releerAlIrse(() => refrescar.current());
  }, []);
  useEffect(() => {
    aLaVista.current = abierta;
    // Al cerrarse la hoja o al quitarse estos pasos (en «Cambiarla», sin que la hoja se cierre).
    return () => {
      aLaVista.current = false;
      releerLoDeAtras();
    };
  }, [abierta, releerLoDeAtras]);

  // El foco, al cambiar de paso: lo que se tocó ya no está. Va al grupo del paso, que se llama como su título (el paso de
  // buscar lo pone él solo en su campo; lo que pone Alumnas, donde lo necesite). `vuelta`: mismo paso, pero se apagó o se
  // quitó el botón que se tocó («lugar ganado», «Intentar de nuevo»).
  const zona = useRef<HTMLDivElement>(null);
  const [vuelta, setVuelta] = useState(0);
  const vista = aparte ?? paso;
  const estaba = useRef({ vista, vuelta });
  useEffect(() => {
    const antes = estaba.current;
    if (antes.vista === vista && antes.vuelta === vuelta) return;
    estaba.current = { vista, vuelta };
    const z = zona.current;
    if (!z) return;
    // Cada paso se lee desde arriba, aunque el anterior se haya desplazado.
    if (antes.vista !== vista) for (let p = z.parentElement; p && p.role !== 'dialog'; p = p.parentElement) p.scrollTop = 0;
    if (vista === 'buscar' || ((vista === 'vender' || vista === 'nueva') && z.contains(document.activeElement))) return;
    z.focus({ preventScroll: true });
  }, [vista, vuelta]);

  const trasAlumna = (a: AlumnaElegida) => {
    setQuien(a);
    setBuscado(deLaBusqueda(a.quedan ? fecha : null));
    setError(null);
    setPaso(pasoTrasClase(cual));
  };
  const otraAlumna = () => {
    setQuien(null);
    setLugar(null);
    setError(null);
    setPaso('buscar');
  };
  // Al regresar a la lista se vuelve a leer (`useLectura` olvida lo de antes): si se cortó la respuesta de una que sí se
  // guardó, ahí sale «Ya tiene lugar».
  const verClases = () => {
    setCual(null);
    setDeLaLista(false);
    setLugar(null);
    setError(null);
    setBuscado(porPedir);
    setPaso('clase');
  };

  const numero = cual?.lugares.find((l) => l.reformer.id === lugar)?.reformer.number ?? null;
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  const perdidos = useRef<Intento[]>([]);
  // Lo de atrás, al día: cuando se guardó antes y aquella respuesta (que traía la página nueva) no llegó.
  const [huboIntento, setHuboIntento] = useState(false);
  const reservar = () => {
    if (!quien || !cual || !lugar || numero === null || ocupada.current) return;
    ocupada.current = true;
    setHuboIntento(true);
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `sin-red` (cambio aceptado 26), así nada sube al `error.tsx`.
      const g = await guardarReserva({ cambiar, studentId: quien.id, classId: cual.id, reformerId: lugar, perdidos: perdidos.current });
      if (g.tipo === 'hecho') {
        // Con `cambiar.alCambiar`, no avisa: le pasa la reserva nueva a quien la cambió (cambio aceptado 25).
        avisarHecho(g.data, { nombre: quien.name, time: cual.time, cambiar });
        if (g.recuperada) refrescar.current();
        porReleer.current = false;
        dejarDeReleer();
        alTerminar?.();
        if (aLaVista.current) {
          // Dentro de la transición: la hoja se va cuando la lista de atrás ya llegó, y el foco regresa a lo que quedó. Si
          // tarda, se va de todos modos.
          startTransition(cerrar);
          setTimeout(() => aLaVista.current && cerrar(), TOPE_AL_CERRAR);
        }
        return;
      }
      ocupada.current = false;
      // Lo que se iba a cambiar ya no está en pie: la pantalla de atrás quedó vieja (por ejemplo, se cerró la hoja tras un corte).
      if (g.tipo === 'en-otra' || (g.tipo === 'fallo' && cambiar && g.message === YA_CANCELADA)) {
        refrescar.current();
        porReleer.current = false;
      } else if (dejaViejo(g)) porReleer.current = true;
      const enOtra = g.tipo === 'en-otra' ? textoQuedoEnOtra(g, hoy) : null;
      if (!aLaVista.current) {
        toast.error(textoNoQuedo(!!cambiar, quien.name, g.tipo === 'fallo' ? g.message : enOtra));
        releerLoDeAtras();
        return;
      }
      // Pudo guardarse, o ya no le quedan: lo que se sabía de su paquete ya no vale.
      setBuscado(porPedir);
      if (g.tipo === 'en-otra') {
        // Se dice cuál se guardó y ya no se puede repetir con la reserva de antes: solo cerrar.
        setPaso('ya-cambiada');
        setError(enOtra);
        return;
      }
      if (g.tipo === 'sin-red') {
        // Pudo guardarse: se recuerda para el siguiente intento.
        perdidos.current = [...perdidos.current, { studentId: quien.id, classId: cual.id, reformerId: lugar, antes: reservasDe(cual, quien.id) }];
        // Al guardar o al volver a leer: el error va solo y lo elegido se queda (la clase, el lugar y el paso).
        setError(textoSinRed(!!cambiar));
        return;
      }
      const t = trasFallo(g, { clase: cual, numero, cambiar: !!cambiar });
      setCual(t.clase);
      setPaso(t.paso);
      setError(t.error);
      if (t.soltar) {
        setLugar(null);
        setVuelta((n) => n + 1);
      }
    });
  };

  // Lo que pone Alumnas, dentro de esta misma hoja.
  const { VenderYReservar, AlumnaNueva } = entradas;
  if (aparte === 'vender' && VenderYReservar && quien && cual) {
    return (
      <div ref={zona} tabIndex={-1} className="outline-none">
        <VenderYReservar
          alumna={quien}
          clase={cual}
          reformerId={lugar}
          volver={() => setAparte(null)}
          verClases={() => {
            cerrar();
            verElDia?.(cual.localDate);
          }}
          cerrar={cerrar}
        />
      </div>
    );
  }
  if (aparte === 'nueva' && AlumnaNueva) {
    return (
      <div ref={zona} tabIndex={-1} className="outline-none">
        <AlumnaNueva volver={() => setAparte(null)} alCrear={(a) => (setAparte(null), trasAlumna(a))} />
      </div>
    );
  }

  // Solo «Reservarle» (no al cambiarla, que ya trae su clase de ahora bajo su nombre).
  const ficha = cambiar ? undefined : deLaFicha;
  const titulo = tituloDelPaso(paso, cambiar && quien ? { nombre: quien.name } : null, !!ficha);
  // Desde la ficha (con `dias`) se llega a otro mes: entonces el día lleva el mes (I, punto 15). En Clases, igual que siempre.
  const elDia = (f: string) => (dias ? diaConMes(f, hoy) : diaDeLaClase(f, hoy));
  // Para el lector, al llegarle el foco: qué pregunta el paso o, en un tropiezo, qué pasó (la hoja se sigue llamando
  // «Reservar por una alumna»).
  const nombreDelPaso = paso === 'sin-clases' && quien ? TITULO_SIN_CLASES : paso === 'llena' ? TITULO_LLENA : paso === 'lugar' ? '¿En qué lugar?' : titulo;
  const boleto = cual ? (
    <BoletoClase
      dia={elDia(cual.localDate)}
      hora={cual.time}
      coach={cual.coach}
      detalle={
        <>
          <FiguraLugares lugares={lugaresDeClase(cual)} etiqueta={`Clase de ${laHora(cual.time)}`} />
          {textoLugares(cual)}
        </>
      }
    />
  ) : undefined;
  // Al cambiarla, el boleto del lugar dice con quién y su renglón ya no va (p2-linea.js:349).
  const boletoLugar =
    cambiar && cual?.coach ? <BoletoClase dia={elDia(cual.localDate)} hora={cual.time} coach={cual.coach} detalle={`Con ${cual.coach.short}`} /> : boleto;
  const ella = quien ? <FilaAlumna a={quien} /> : null;
  // «Cambiar», si no es la que ya traía la hoja (la de la ficha) ni se le está cambiando su clase. Mientras guarda no se
  // cambia de alumna ni de lugar: lo que conteste el servidor es de lo que se mandó.
  // Desde la ficha, en el paso de la clase: lo que ya tiene reservado, con día y hora (J, punto 16; `.per .ya`).
  const yaReservadas = ficha && paso === 'clase' ? textoYaReservadas(ficha.reservadas, hoy) : null;
  const ellaConCambiar = quien ? (
    <FilaAlumna
      a={quien}
      detalle={cambiar ? cambiar.suClase : quedan && textoQuedan(quedan)}
      extra={
        yaReservadas ? (
          <span className="mt-[0.1875rem] flex items-center gap-1.5 text-[0.8125rem] text-ink">
            <CalendarCheck className="size-[0.9375rem] shrink-0 text-em" strokeWidth={1.8} aria-hidden />
            {yaReservadas}
          </span>
        ) : undefined
      }
      alCambiar={cambiar || quien.id === alumna?.id ? undefined : otraAlumna}
      apagado={guardando}
    />
  ) : null;
  // Con `dias`, el alto fijo: al cambiar de día cambia la lista, y las flechas no deben moverse bajo el dedo.
  const conDias = !!dias && dias.length > 1;
  // Sin ✕ el paso que trae su «No…» (D-67), al cambiarla (`i-mes`): «No, dejarla donde está». El lugar con «Regresar» lleva
  // también la ✕ (D-69, punto 4; crítica 1, 2026-12-15): desde Clases ya la traía; desde la ficha (`j-lugar`) y al cambiarla
  // se suma, menos mientras guarda (como «Regresar», que tampoco sale).
  const sinX = (!!cambiar && paso === 'clase') || ((!!cambiar || (!!ficha && deLaLista)) && paso === 'lugar' && guardando);

  return (
    <div ref={zona} role="group" aria-label={nombreDelPaso} tabIndex={-1} data-pasos-reservar="" className="outline-none">
      {/* El ícono. Desde Clases, en todos los pasos; desde el Inicio se sigue pasando (la hoja centra el título con él), pero
          no se ve en ningún paso: `SIN_ICONO` (arriba; quien pinte estos pasos en otra `HojaD33` le pone esa clase). Al cambiarla, solo en el primer
          paso (p2-linea.js:352); desde la ficha, en el paso del lugar tampoco (J). */}
      <CambiaEncabezado icono={!cambiar ? (ficha && paso === 'lugar' ? null : ICONO) : paso === 'clase' ? (cambiar.icono ?? ICONO) : null} titulo={titulo} alta={paso === 'buscar' || (paso === 'clase' && conDias)} sinSalida={!sinX} />
      {huboIntento ? <TraeRefrescar alTener={(f) => void (refrescar.current = f)} /> : null}
      {paso === 'buscar' ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          <BuscarAlumnaPaso
            alElegir={trasAlumna}
            fecha={fecha}
            pie={AlumnaNueva && puedeAlta ? <FilaNueva alTocar={() => setAparte('nueva')} /> : undefined}
          />
        </CuerpoHojaD33>
      ) : paso === 'clase' ? (
        <CuerpoHojaD33
          // Con `cambiar` (p2-linea.js:344): no usa otra clase y se puede dejar donde está. El renglón va con los botones, que
          // se quedan fijos abajo si la lista no cabe: así se ve (Fable, dif. 13). Con el error de la lista, o sin clases ese
          // día, no va (D-54).
          botones={
            cambiar ? (
              <>
                {clases?.tipo !== 'error' && lista?.length !== 0 ? <Pie icono={<Ticket />}>Es la misma clase de su paquete: no usa otra.</Pie> : null}
                <BotonesHoja principal={<Button variant="outline" onClick={() => (cambiar.alDejarla ?? cerrar)()}>No, dejarla donde está</Button>} />
              </>
            ) : null
          }
        >
          {ellaConCambiar}
          {dias && conDias ? <ElegirDia dias={dias} valor={diaElegido} hoy={hoy} alCambiar={setDia} /> : null}
          {clases?.tipo === 'error' ? (
            <NoSeLeyo mensaje={clases.mensaje} alReintentar={() => (setIntento((n) => n + 1), setVuelta((n) => n + 1))} />
          ) : !lista ? (
            <Forma renglones={3} alto={88} />
          ) : lista.length === 0 ? (
            <Tropiezo icono={<CalendarPlus />} titulo="No hay clases que reservar" />
          ) : (
            <ul className="flex flex-col gap-2">
              {lista.map((c) => {
                // Donde ya tiene lugar no se elige. Con `cambiar`, la que deja: «Aquí está» (p2-linea.js:343). Apagada como
                // `.b2-pk[disabled]` (p2-linea.css:204-205: sin fondo, con línea fina y la hora a .45).
                const suya = cambiar && esSuClase(c, cambiar.bookingId) ? 'Aquí está' : quien && reservasDe(c, quien.id).length > 0 ? 'Ya tiene lugar' : null;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={suya !== null}
                      onClick={() => (setCual(c), setDeLaLista(true), setLugar(null), setError(null), setPaso(pasoTrasClase(c)))}
                      className={cn(
                        'w-full rounded-[1.5rem] text-left outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink',
                        suya
                          ? 'cursor-default *:data-boleto:bg-transparent *:data-boleto:shadow-line-ring [&_.font-heading]:opacity-45'
                          : 'motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-ui motion-safe:active:scale-[.98] motion-safe:lg:hover:-translate-y-0.5',
                      )}
                    >
                      <BoletoClase
                        como="span"
                        tamano="lista"
                        hora={c.time}
                        coach={c.coach}
                        detalle={
                          <>
                            <FiguraLugares lugares={lugaresDeClase(c)} etiqueta={`Clase de ${laHora(c.time)}`} />
                            {suya ? <span className="text-muted-ink">{suya}</span> : textoLugares(c)}
                          </>
                        }
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CuerpoHojaD33>
      ) : paso === 'sin-clases' && quien ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          {/* Sin la venta, su renglón dice «Sin clases para este día», como el dibujo del caso 11 (`P.per`). */}
          {/* Si su paquete no le sirve ese día, su renglón dice por qué (crítica 1, 2026-12-15; `textoFilaSinClases`). */}
          {noSirve ? <FilaAlumna a={quien} detalle={textoFilaSinClases(noSirve)} /> : ella}
          {/* Sin «Elegir a otra alumna» (crítica 1, 2026-12-15): con la ✕ de la hoja. */}
          <PasoSinClases
            conVender={!!VenderYReservar && !!cual && puedeVender && !noSirve}
            alVender={() => setAparte('vender')}
          />
        </CuerpoHojaD33>
      ) : paso === 'llena' ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          {ella}
          {/* Al cambiarla no se elige a otra: la reserva que se cambia es la suya. */}
          <PasoLlena alVerClases={verClases} alOtra={cambiar ? undefined : otraAlumna} />
        </CuerpoHojaD33>
      ) : paso === 'ya-cambiada' && quien ? (
        <PasoYaCambiada quien={quien} error={error} />
      ) : cual && quien ? (
        <CuerpoHojaD33
          boleto={boletoLugar}
          // En celular, un renglón de apoyo (regla del 2026-12-11): con «Usa 1 clase…», el aviso solo en computadora.
          apoyo={[
            ...(usa
              ? [
                  <Pie key="usa" icono={<Ticket />}>
                    {usa}
                  </Pie>,
                ]
              : []),
            <div key="aviso" className={usa ? 'max-lg:hidden' : undefined}>
              <Pie icono={<Bell />}>Le avisamos a {quien.name} en su app y por correo.</Pie>
            </div>,
          ]}
          error={error}
          botones={
            <BotonesHoja
              principal={
                <Button onClick={reservar} disabled={!lugar} loading={guardando}>
                  {textoDelBoton({ cambiar: !!cambiar, guardando, numero })}
                </Button>
              }
              // «Regresar» a elegir la clase (p2-linea.js:349), al cambiarla o si se eligió aquí; no mientras guarda.
              secundario={(cambiar || deLaLista) && !guardando ? <Button variant="outline" onClick={verClases}>Regresar</Button> : undefined}
            />
          }
        >
          {/* Al cambiarla y desde la ficha, su renglón no va: ya se sabe quién es (J, punto 17). */}
          {cambiar || ficha ? null : ellaConCambiar}
          <FiguraLugares
            tamano="grande"
            lugares={lugaresDeClase(cual, lugar)}
            alElegir={(l) => {
              if (guardando) return;
              setLugar(l.reformerId);
              setError(null);
            }}
            paraQuien={quien.name}
            etiqueta={`Los lugares de la clase de ${laHora(cual.time)}`}
          />
        </CuerpoHojaD33>
      ) : null}
    </div>
  );
}

/** El router, aparte y solo al mandar algo: quien pinta los pasos en una prueba no tiene que ponerlo. */
function TraeRefrescar({ alTener }: { alTener: (refrescar: () => void) => void }) {
  const router = useRouter();
  useEffect(() => alTener(() => router.refresh()), [alTener, router]);
  return null;
}

const TITULO_LLENA = 'Esta clase ya está llena';

/** «Esta clase ya está llena» (p1-linea.js:289-290; sin la lista de espera: duda 6). Sin frase: el botón ya dice qué hacer (D-54). */
export function PasoLlena({ alVerClases, alOtra }: { alVerClases: () => void; alOtra?: () => void }) {
  return (
    <>
      <Tropiezo icono={<Users />} titulo={TITULO_LLENA} />
      <BotonesHoja
        principal={<Button onClick={alVerClases}>Ver las clases de este día</Button>}
        secundario={alOtra ? <Button variant="outline" onClick={alOtra}>Elegir a otra alumna</Button> : undefined}
      />
    </>
  );
}

/**
 * El cambio anterior sí se guardó, en otra clase: cuál, y solo cerrar (la reserva que traía la hoja ya no sirve). Solo
 * enseña: se sale por la ✕ de la hoja, sin un «Cerrar» abajo (D-67, decidido por el usuario el 2026-12-11).
 */
export function PasoYaCambiada({ quien, error }: { quien: AlumnaElegida; error: string | null }) {
  return (
    <CuerpoHojaD33 error={error} botones={null}>
      <FilaAlumna a={quien} />
    </CuerpoHojaD33>
  );
}

/** El día al reservar desde la ficha (spec 3: la pista va en «el día al reservar»). Más de cinco no caben en un renglón: flechas. */
function ElegirDia({ dias, valor, hoy, alCambiar }: { dias: string[]; valor: string; hoy: string; alCambiar: (d: string) => void }) {
  // «Hoy» o «Jue 10» (p2-linea.js:341).
  const corto = (d: string) => (d === hoy ? 'Hoy' : dayLabelShort(d).replace(/ \S+$/, ''));
  if (dias.length <= 5) return <Pista label="¿Qué día?" options={dias.map((d) => ({ value: d, label: corto(d) }))} value={valor} onChange={alCambiar} />;
  return <DiaConFlechas dias={dias} valor={valor} hoy={hoy} alCambiar={alCambiar} />;
}

/**
 * El día con sus flechas (lo de `ElegirDia` con más de cinco días; también «Cancelar» del Inicio, crítica 1, F9). En la
 * orilla la flecha se apaga sin soltar el foco. `className`, para quien lo pone con otra letra (el Inicio, 16).
 */
export function DiaConFlechas({ dias, valor, hoy, alCambiar, className }: { dias: string[]; valor: string; hoy: string; alCambiar: (d: string) => void; className?: string }) {
  const i = Math.max(0, dias.indexOf(valor));
  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <Button variant="icono" size="icon" aria-label="El día anterior" disabled={i === 0} focusableWhenDisabled onClick={() => alCambiar(dias[i - 1])}>
        <ChevronLeft aria-hidden />
      </Button>
      <b aria-live="polite" className="min-w-0 text-center font-medium">
        {diaConMes(valor, hoy)}
      </b>
      <Button variant="icono" size="icon" aria-label="El día siguiente" disabled={i === dias.length - 1} focusableWhenDisabled onClick={() => alCambiar(dias[i + 1])}>
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
