'use client';

import { useEffect, useId, useRef, useState, useTransition, type ChangeEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import { Calendar, Clock, Minus, Pencil, Plus, Ticket } from 'lucide-react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { describedBy } from '@/lib/aria-campo';
import { studioDate } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import {
  MAS_DIAS_OPCIONES,
  MOTIVOS_AJUSTAR_OPCIONES,
  NO_SE_PUDO_GUARDAR,
  QUEDAN_TOPE,
  alDiaTrasCambio,
  avisoAjustado,
  avisoDelQueSigue,
  botonAjustar,
  cajasTrasCambio,
  darUna,
  entradaAjustar,
  estadoInicial,
  etiquetaClases,
  etiquetaVence,
  fechaGrande,
  masDias,
  otraFecha,
  paqueteParaAjustar,
  quitarUna,
  revisarAjuste,
  textoAjustado,
  textoVenceMuyLejos,
  venceMaximo,
  venceMuyLejos,
  yaSeHabiaAjustado,
  type EstadoAjuste,
  type PaqueteAjustable,
} from '@/lib/panel/alumnas/ajustar';
import { cn } from '@/lib/utils';
import { ajustarPaqueteAction, deshacerCambioAction, fichaAlumnaAction } from './actions';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';

/** «¿Por qué?» (`d-et b1-c`, libre-d.css:4 y p1-linea.css:11): al centro y 8 más cerca de su pista (p1-linea.css:18). */
const ETIQUETA = `${EYEBROW_CLASS} -mb-2 text-center`;
/** El número grande, como `NumeroGrande` (A1): Young Serif de 28, peso 400, alto 1.1 (`b1-num b`, p1-linea.css:40). */
const NUMERO = 'font-heading text-[1.75rem] leading-[1.1] font-normal whitespace-nowrap';
/**
 * − y + (`b2-st .c-ib`, p2-linea.css:189-191 sobre libre-c.css:26 y libre-d.css:254): 44 redondo, blanco, borde de 1 en
 * `--ln2` (pisa la sombra de tarjeta), ícono carbón de 22, apagado al 35 %. Los mismos valores que «Menos»/«Más» de
 * `hoja-dias.tsx` (Ajustes).
 */
const PASO =
  'grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line-2)] outline-none focus-visible:ring-2 focus-visible:ring-(--em) disabled:opacity-35 motion-safe:transition-[scale] motion-safe:active:scale-95 [&>svg]:size-[1.375rem] [&>svg]:stroke-[1.8]';

/**
 * El campo de fecha cuando el navegador no abre su calendario (grupo F, `f-campo`, aprobado el 2026-12-12): toma el lugar de
 * la fecha grande, dentro de su caja, con la ropa de los demás campos (`Input`). `.num .fecha` (linea.css:98-99): a lo ancho,
 * 48 de alto, 4 arriba y 2 abajo, 0 12, letra de 16, y el calendario de 16 en tierra a la derecha. La flecha del navegador
 * queda encima del ícono, transparente: si el navegador sí la abre, se abre ahí.
 */
const CAMPO_FECHA =
  'mt-1 mb-0.5 h-12 px-3 pr-9 text-base [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2 [&::-webkit-calendar-picker-indicator]:size-4 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0';
/** La caja con el error de su campo: una línea de 1.5 en tierra en lugar de la sombra (`.num.mal`, linea.css:146; grupo F, `f-fecha`). */
const CAJA_MAL = 'shadow-[inset_0_0_0_1.5px_var(--em)]';

/**
 * Una caja de número grande con su control debajo (`b1-num` en `b1-nums b2-aj`, p1-linea.css:38-41 y p2-linea.css:188),
 * con las clases de `NumeroGrande` (A1): padding 14 10, radio 20, blanca con sombra de tarjeta, gap 4, el ícono en tierra
 * de 22 y la etiqueta de 13 a 75 %. El control, 8 más abajo (`b2-st`, `b2-di`: margin-top 8).
 */
function Caja({ icono, valor, etiqueta, mal = false, children }: { icono: ReactNode; valor: ReactNode; etiqueta: string; mal?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col items-center gap-1 rounded-[1.25rem] bg-surface px-2.5 py-3.5 text-center [&>svg]:size-[1.375rem] [&>svg]:stroke-[1.8] [&>svg]:text-em',
        mal ? CAJA_MAL : 'shadow-card',
      )}
    >
      {icono}
      {valor}
      <span className="text-[0.8125rem] leading-[1.3] text-muted-ink">{etiqueta}</span>
      <div className="mt-2 flex w-full items-center justify-center gap-2.5">{children}</div>
    </div>
  );
}

/**
 * El número que cambia se nota (D-47: «la cuenta que cambió se nota»); con movimiento reducido, nada. `aria-live` va en
 * el `span` que se queda: el `motion.b` se monta de nuevo con cada número (`key`), y una región que nace con el cambio no
 * se anuncia.
 */
function Cuenta({ valor }: { valor: number }) {
  const quieto = useReducedMotion();
  return (
    <span aria-live="polite" className={NUMERO}>
      <motion.b
        key={valor}
        className="inline-block font-normal"
        initial={quieto ? false : { scale: 0.92, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.2, ease: CURVA_UI }}
      >
        {valor}
      </motion.b>
    </span>
  );
}

/**
 * «Ajustar lo de Sofía» (D-37; dibujo ajustar, p2-linea.js:236-246). Solo Gerencia (`saldo.ajustar`). El paquete se decide
 * al abrir (`paqueteParaAjustar`) y, si cambió con la hoja abierta (el servidor lo dice con el campo `vio`), se vuelve a leer
 * y la hoja se pone al día sola (caso 16 del dinero, opción A); cada apertura nace en blanco (`vez`, tarea 5). Con error, el error va solo
 * (D-54) y el control de su campo lo nombra (`describedBy`). Lleva su negación («No, dejarlo así»): sin ✕ (D-67).
 */
export function HojaAjustar({ hoja, open, onOpenChange }: PropsDeHoja<'ajustar'>) {
  const { ficha } = useContextoDeAlumnas();
  const router = useRouter();
  const [que, setQue] = useState(() => (ficha ? paqueteParaAjustar(ficha, hoja.packageId) : null));
  // Cómo estaba al abrir, si cambió con la hoja abierta (caso 16): la caja que cambió dice cuánto tenía.
  const [alAbrir, setAlAbrir] = useState<PaqueteAjustable | null>(null);
  const [alumna] = useState(() => (ficha ? { id: ficha.alumna.id, name: ficha.alumna.name } : null));
  const [estado, setEstado] = useState<EstadoAjuste | null>(() => (que?.tipo === 'si' ? estadoInicial(que.p) : null));
  // De dónde cuentan «+N» con el paquete vencido (`masDias`): el día del estudio con que se leyó la ficha.
  const [hoy] = useState(() => ficha?.hoy ?? studioDate(new Date()));
  const [error, setError] = useState<{ message: string; field: 'quedan' | 'vence' | 'vio' | null } | null>(null);
  const [guardando, empezar] = useTransition();
  // Un envío se quedó sin respuesta (la red): si el siguiente dice «No cambiaste nada.», el primero sí se guardó.
  const redCaida = useRef(false);
  const fecha = useRef<HTMLInputElement>(null);
  // El navegador no abrió su calendario (`showPicker` falta o lo niega): el campo de fecha se enseña para escribirla.
  const [sinCalendario, setSinCalendario] = useState(false);
  useEffect(() => {
    if (sinCalendario) fecha.current?.focus();
  }, [sinCalendario]);
  const idPorQue = useId();
  const idError = useId();
  // Sin cara dibujada: sin permiso, en fila o que ya no está (la ficha cambió entre leerla y tocar). La hoja no se abre y la
  // ficha se vuelve a leer. El Ilimitado sí (solo su fecha: grupo F, `f-ilim`, aprobado el 2026-12-12).
  const sinCara = !que || !alumna || !estado || que.tipo === 'no';
  // `onOpenChange` llega nuevo en cada render y la hoja sigue montada (cerrada) después: se lee de un ref y el efecto corre
  // una sola vez, para no volver a leer la ficha sin fin.
  const alCambiar = useRef(onOpenChange);
  useEffect(() => {
    alCambiar.current = onOpenChange;
  });
  const yaSeCerro = useRef(false);
  useEffect(() => {
    if (!sinCara || yaSeCerro.current) return;
    yaSeCerro.current = true;
    router.refresh();
    alCambiar.current(false);
  }, [sinCara, router]);
  if (!que || !alumna || !estado || que.tipo === 'no') return null;
  const p = que.p;
  /**
   * Cerrar, por cualquier camino (el botón, Esc, afuera o bajándola). Si un envío se quedó sin respuesta, pudo haberse
   * guardado: la ficha se vuelve a leer para enseñar lo que sí quedó.
   */
  const alCerrar = (abierta: boolean) => {
    if (!abierta && redCaida.current) router.refresh();
    onOpenChange(abierta);
  };
  const cerrar = () => alCerrar(false);
  /** Tocar cualquier control borra el error: decía qué pasó con lo que se mandó. */
  const cambiar = (e: EstadoAjuste) => {
    setEstado(e);
    setError(null);
  };
  const boton = botonAjustar(p, estado, hoy);
  const guardar = () => {
    if (guardando) return;
    const local = revisarAjuste(p, estado);
    if (local) return setError(local);
    const input = entradaAjustar(alumna.id, p, estado);
    if (!input) return;
    setError(null);
    empezar(async () => {
      const r = await ajustarPaqueteAction(input).catch(salvoRedireccion(() => null));
      if (!r) {
        redCaida.current = true;
        setError({ message: NO_SE_PUDO_GUARDAR, field: null });
        return;
      }
      if (!r.ok) {
        if (yaSeHabiaAjustado(r.message, redCaida.current)) {
          // Se perdió la respuesta del primer envío y ya quedó así (`quedan` y `vence` son números finales): el «Listo» de
          // siempre, sin «Deshacer» (no se sabe qué cambio fue), y la ficha se vuelve a leer.
          router.refresh();
          avisarListo(textoAjustado(alumna.name, p, input, input.vence ?? p.expiresOn));
          cerrar();
          return;
        }
        if (r.field === 'vio') {
          // Su paquete cambió mientras se ajustaba (caso 16, opción A): se vuelve a leer y la hoja se pone al día sola; lo movido
          // se borra y el motivo se queda. Si la lectura no llega, el error de la red (lo de la hoja ya no es lo de ahora).
          const f = await fichaAlumnaAction(alumna.id).catch(salvoRedireccion(() => null));
          if (!f?.ok) return setError({ message: NO_SE_PUDO_GUARDAR, field: null });
          const nuevo = paqueteParaAjustar(f.data, p.id);
          router.refresh(); // la ficha de atrás también cambió
          if (nuevo.tipo === 'no') return cerrar(); // ya no se ajusta (pasó a la fila o ya no está): su cara no está dibujada
          setQue(nuevo);
          setAlAbrir(p);
          setEstado(alDiaTrasCambio(nuevo.p, estado));
          setError({ message: r.message, field: 'vio' });
          return;
        }
        setError({ message: r.message || NO_SE_PUDO_GUARDAR, field: r.field === 'quedan' || r.field === 'vence' ? r.field : null });
        return;
      }
      // Lo del paquete ajustado (lo que se mandó y su fecha), no el `quedan` del servidor, que suma todos sus paquetes.
      // «Deshacer» solo si el servidor dice que se puede; si falla, `showUndo` enseña su texto (A1).
      const aviso = avisoAjustado(alumna.name, p, input, r.data);
      const deshacer = aviso.deshacer;
      avisarListo(aviso.texto, deshacer ? () => deshacerCambioAction({ studentId: alumna.id, adjustmentId: deshacer.adjustmentId }) : undefined);
      cerrar();
    });
  };
  /**
   * La fecha grande abre el calendario del sistema (D-T11 = A, 2026-12-09): se elige cualquier fecha, también antes (una
   * corrección). Si el navegador no tiene `showPicker` o lo niega, el campo se enseña y toma el foco (`sinCalendario`).
   */
  const abrirCalendario = () => {
    const el = fecha.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      setSinCalendario(true);
    }
  };
  // Más de un año (caso 14, opción A): avisa en cuanto la elige, con la caja en tierra; el botón ya va apagado («Cambia la
  // fecha»). El error de un envío, si lo hay, va primero (lo borra tocar cualquier control).
  const lejos = venceMuyLejos(p, estado, hoy);
  const aviso = error ?? (lejos ? { message: textoVenceMuyLejos(hoy), field: 'vence' as const } : null);
  const enQuedan = aviso?.field === 'quedan';
  const enVence = aviso?.field === 'vence';
  // Ya al día tras el cambio (caso 16): la caja que cambió va en tierra y dice lo que tenía al abrir («clases · al abrir tenía
  // 3», «al abrir vencía el 12 ene»); la que no, en blanco con su «sin cambio».
  const trasCambio = aviso?.field === 'vio' && alAbrir ? cajasTrasCambio(alAbrir, p, hoy) : null;
  const cambioClases = trasCambio?.clases ?? null;
  const cambioFecha = trasCambio?.vence ?? null;
  const grande = fechaGrande(estado.vence, hoy);
  // Con otro paquete en fila, dejar este en 0 o vencido hace empezar el que sigue: un renglón arriba de los botones (caso 13,
  // opción B). Con error no sale (D-54).
  const sigue = avisoDelQueSigue(p, estado, hoy);
  /** Lo común al campo de fecha, escondido o a la vista (`f-campo`). */
  const campoFecha = {
    'aria-label': 'Cuándo vence',
    'aria-invalid': enVence || undefined,
    'aria-describedby': describedBy(enVence && idError),
    min: p.startsOn,
    max: venceMaximo(p, hoy),
    value: estado.vence,
    onChange: (ev: ChangeEvent<HTMLInputElement>) => ev.target.value && cambiar(otraFecha(estado, ev.target.value)),
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={alCerrar}
      icono={<Pencil />}
      titulo={`Ajustar lo de ${alumna.name}`}
      error={aviso?.message ?? null}
      // El tope de un año y el paquete que cambió se reparten parejo (casos 14 y 16, `.err`); los demás errores, como estaban.
      errorParejo={aviso?.field === 'vio' || aviso?.message === textoVenceMuyLejos(hoy)}
      idError={idError}
      apoyo={
        sigue
          ? [
              <Pie key="sigue" icono={<Ticket />} parejo>
                {sigue}
              </Pie>,
            ]
          : undefined
      }
      botones={
        <BotonesHoja
          principal={
            <Button onClick={guardar} disabled={!boton.listo} loading={guardando}>
              {guardando ? 'Guardando…' : boton.texto}
            </Button>
          }
          secundario={
            <Button variant="outline" onClick={cerrar}>
              No, dejarlo así
            </Button>
          }
        />
      }
    >
      {/* Dos columnas también en celular: el dibujo usa `b1-nums b2-aj` sin `b1-nf` (p2-linea.js:242). El Ilimitado, solo la
          fecha, a lo ancho (`.nums` en columnas automáticas; grupo F, punto 10: la caja de clases no sale). */}
      <div className={cn('grid gap-2', p.ilimitado ? 'grid-cols-1' : 'grid-cols-2')}>
        {p.ilimitado ? null : (
          <Caja icono={<Ticket aria-hidden />} valor={<Cuenta valor={estado.quedan ?? 0} />} etiqueta={cambioClases ?? etiquetaClases(p, estado)} mal={!!cambioClases}>
            <button
              type="button"
              className={PASO}
              aria-label="Quitarle una clase"
              aria-describedby={describedBy(enQuedan && idError)}
              disabled={(estado.quedan ?? 0) <= 0 || guardando}
              onClick={() => cambiar(quitarUna(estado))}
            >
              <Minus aria-hidden />
            </button>
            <button
              type="button"
              className={PASO}
              aria-label="Darle una clase más"
              aria-describedby={describedBy(enQuedan && idError)}
              disabled={(estado.quedan ?? 0) >= QUEDAN_TOPE || guardando}
              onClick={() => cambiar(darUna(estado))}
            >
              <Plus aria-hidden />
            </button>
          </Caja>
        )}
        <Caja
          icono={<Clock aria-hidden />}
          // Con el error de la fecha, la caja se marca en tierra (grupo F, punto 9); el botón sigue activo.
          mal={enVence || !!cambioFecha}
          valor={
            // El campo escondido va junto al botón, dentro de un padre `relative`: el calendario del sistema se abre ahí. Si
            // no abre, el campo toma el lugar de la fecha grande (`f-campo`).
            <span className={cn('relative flex flex-col items-center gap-1', sinCalendario && 'self-stretch')}>
              {sinCalendario ? null : (
                <button
                  type="button"
                  className={cn(NUMERO, 'rounded-md outline-none focus-visible:ring-2 focus-visible:ring-(--em)')}
                  aria-label={`Vence el ${grande.dia}${grande.ano ? ` ${grande.ano}` : ''}. Elegir otra fecha`}
                  aria-describedby={describedBy(enVence && idError)}
                  onClick={abrirCalendario}
                  disabled={guardando}
                >
                  {grande.dia}
                  {/* El año, solo si no es este (caso 14, opción B): más chico, como el AM y PM (`.num b small`: 6 a la izquierda,
                      Outfit 500 de 14, alto 1, espaciado .02em). */}
                  {grande.ano ? <small className="ml-1.5 font-sans text-[0.875rem] leading-none font-medium tracking-[.02em]">{grande.ano}</small> : null}
                </button>
              )}
              {sinCalendario ? (
                <Input ref={fecha} type="date" className={CAMPO_FECHA} {...campoFecha} disabled={guardando} />
              ) : (
                <input ref={fecha} type="date" className="sr-only" tabIndex={-1} {...campoFecha} />
              )}
              {sinCalendario ? <Calendar aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 stroke-[1.8] text-em" /> : null}
            </span>
          }
          etiqueta={cambioFecha ?? etiquetaVence(p, estado)}
        >
          {/* La pista en lugar de las pastillas `b1-seg b2-di` del dibujo (spec, sección 3: manda la pista), a todo lo ancho de
              su caja también en computadora (`.num .pista{align-self:stretch}`, linea.css:152; lo apartado, grupo F). */}
          <Pista label="Darle más días" className={PISTA_A_LO_ANCHO} options={MAS_DIAS_OPCIONES} value={estado.mas} onChange={(mas) => cambiar(masDias(estado, p, mas, hoy))} disabled={guardando} />
        </Caja>
      </div>
      <h3 id={idPorQue} className={ETIQUETA}>
        ¿Por qué?
      </h3>
      <Pista labelledBy={idPorQue} className={PISTA_A_LO_ANCHO} options={MOTIVOS_AJUSTAR_OPCIONES} value={estado.motivo} onChange={(motivo) => cambiar({ ...estado, motivo })} disabled={guardando} />
    </HojaD33>
  );
}
