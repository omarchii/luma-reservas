'use client';

import { Bell, CircleX, Clock, Lock, RefreshCw, Ticket, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { MotivoDevolver } from '@/lib/equipo/saldo';
import {
  LO_DECIDE_GERENCIA,
  MOTIVOS,
  NO_SE_PUDO_CANCELAR,
  YA_ES_TARDE,
  bajoTituloCancelar,
  botonCancelar,
  casoDeCancelar,
  comoQuedo,
  noSeCancelo,
  primeraEnEspera,
  textoListoCancelar,
  type CasoCancelar,
} from '@/lib/panel/clases/cancelar-reserva';
import { intentar, sinDetalle, textoDeFallo } from '@/lib/panel/clases/textos';
import { cn } from '@/lib/utils';
import { alumnaDeLaClaseAction, cancelarPorAlumnaAction, cancelarTardeYRegresarAction, claseAction } from './actions';
import { useContextoDeClases, useGuardando } from './contexto';
import { Etiqueta, OPCION, useBrinco, useRejilla, type TeclasDeRejilla } from './elegir';

type Props = {
  clase: ClaseEquipo;
  reserva: ReservaEquipo;
  alumna: AlumnaDeLaClase;
  /** «No, dejarla»: en celular, de regreso a lo de la alumna; en computadora, cierra el cuadro. */
  volver: () => void;
  cerrar: () => void;
};

/**
 * El paso de cancelar la reserva de una alumna (spec 6.2; D-52, `regresa6`). Vive dentro de una hoja ya abierta: la de la
 * alumna en celular (A7, `cancelar`) o el cuadro de computadora (`HojaAlumna` con `paso`); cambia el ícono y el título sin
 * cerrarla. A tiempo y «Se le descuenta», `cancelarPorAlumnaAction`; tarde y «Se le regresa», `cancelarTardeYRegresarAction`
 * con su motivo. Sin «Deshacer»: el lugar ya pasó a la lista de espera.
 */
export function CancelarReserva({ clase, reserva, alumna, volver, cerrar }: Props) {
  const { ahora } = useContextoDeClases();
  const router = useRouter();
  const [datos, setDatos] = useState(alumna);
  const [yaEsTarde, setYaEsTarde] = useState(false);
  const [regresa, setRegresa] = useState(false);
  const [motivo, setMotivo] = useState<MotivoDevolver | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  useGuardando(guardando);
  // La pantalla pudo leerse hace rato: a quién pasa su lugar (y a qué hora es) se vuelve a leer al preguntar. Mientras llega
  // (o sin internet), lo que ya se sabía.
  const leida = useLectura(clase.id, () => claseAction(clase.id));
  const c = leida?.tipo === 'lista' ? leida.datos : clase;
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  // Si la cerraron mientras guardaba, el resultado sale en un aviso y no aquí.
  const abierta = useHojaAbierta();
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = abierta;
    return () => {
      aLaVista.current = false;
    };
  }, [abierta]);

  // El foco: lo que se tocó para llegar aquí (celular) o para irse ya no está; va al título, que dice qué se pregunta.
  const zona = useRef<HTMLDivElement>(null);
  const alTitulo = () => zona.current?.closest('[role="dialog"]')?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  useEffect(() => {
    // En computadora lo pone la hoja al abrirse: el foco todavía está en lo que la abrió.
    if (document.activeElement === document.body) alTitulo();
  }, []);

  const caso = casoDeCancelar(datos);
  const ilimitado = datos.paquete.classes === null;
  const pila = reserva.alumna.name;
  const laRegresa = caso === 'elige' && regresa;

  const confirmar = () => {
    if (ocupada.current || (laRegresa && !motivo)) return;
    ocupada.current = true;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      const ids = { studentId: datos.alumna.id, bookingId: reserva.id };
      // No rechazan: sin red dan `null`, así nada sube al `error.tsx`.
      const r =
        laRegresa && motivo
          ? await intentar(() => cancelarTardeYRegresarAction({ ...ids, motivo }))
          : await intentar(() => cancelarPorAlumnaAction({ ...ids, expected: caso === 'a_tiempo' ? 'a_tiempo' : 'tarde' }));
      if (r?.ok) {
        avisarListo(textoListoCancelar(pila, comoQuedo({ kind: r.data.kind, regresa: laRegresa, ilimitado })));
        if (aLaVista.current) cerrar();
        return;
      }
      // El servidor dijo qué pasó (ya estaba cancelada, ya empezó, ya llegó): la lista de atrás quedó vieja.
      if (r && r.code !== 'ya_es_tarde' && !sinDetalle(r.message)) router.refresh();
      if (!aLaVista.current) {
        ocupada.current = false;
        toast.error(noSeCancelo(pila, r, ilimitado));
        return;
      }
      // Se abrió a tiempo y al guardar ya era tarde: no se canceló. Se vuelve a leer (ahora sí se sabe si puede regresarla) y
      // se pregunta otra vez.
      if (r?.code === 'ya_es_tarde') {
        const nueva = await intentar(() => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
        ocupada.current = false;
        if (nueva?.ok && nueva.data.puede.cancelar === 'tarde') {
          setDatos(nueva.data);
          setYaEsTarde(true);
          // Cambió la pregunta: se lee desde el título, y otro Enter no la contesta.
          alTitulo();
        } else setError(textoDeFallo(nueva && !nueva.ok ? nueva : null, NO_SE_PUDO_CANCELAR));
        return;
      }
      ocupada.current = false;
      setError(textoDeFallo(r, NO_SE_PUDO_CANCELAR));
    });
  };

  return (
    <div ref={zona}>
      <CambiaEncabezado icono={<CircleX />} titulo={`¿Cancelar la reserva de ${pila}?`} bajoTitulo={bajoTituloCancelar(caso, c.startsAt, ahora)} bajoTituloSoloPc />
      <CuerpoCancelar
        caso={caso}
        pila={pila}
        enEspera={primeraEnEspera(c)}
        yaEsTarde={yaEsTarde}
        regresa={regresa}
        motivo={motivo}
        error={error}
        guardando={guardando}
        alRegresa={(v) => {
          setRegresa(v);
          setError(null);
        }}
        alMotivo={(m) => {
          setMotivo(m);
          setError(null);
        }}
        alConfirmar={confirmar}
        alDejar={() => {
          alTitulo();
          volver();
        }}
      />
    </div>
  );
}

export type CuerpoCancelarProps = {
  caso: CasoCancelar;
  pila: string;
  enEspera: string | null;
  yaEsTarde: boolean;
  regresa: boolean;
  motivo: MotivoDevolver | null;
  error: string | null;
  guardando: boolean;
  alRegresa: (regresa: boolean) => void;
  alMotivo: (m: MotivoDevolver) => void;
  alConfirmar: () => void;
  alDejar: () => void;
};

/** Lo de adentro, sin estado (se prueba sin navegador). Con error, el error toma el lugar de los renglones (D-54). */
export function CuerpoCancelar(p: CuerpoCancelarProps) {
  const idMotivo = useId();
  const laRegresa = p.caso === 'elige' && p.regresa;
  const boton = botonCancelar(laRegresa, p.motivo);
  const apoyo: ReactNode[] = [];
  // Solo cuando sí cuesta una clase: ni con Ilimitado ni con «Se le regresa» elegida.
  if (p.yaEsTarde && (p.caso === 'descuenta' || (p.caso === 'elige' && !p.regresa))) apoyo.push(<Pie icono={<Clock />}>{YA_ES_TARDE}</Pie>);
  // «Regresarle… lo decide Gerencia.» y «¿Por qué?» toman el lugar de «Su lugar pasa a …»: la hoja no crece (p6-linea.js:322-323).
  if (p.caso === 'descuenta') apoyo.push(<Pie icono={<Lock />}>{LO_DECIDE_GERENCIA}</Pie>);
  else if (!laRegresa && p.enEspera) apoyo.push(<Pie icono={<Users />}>Su lugar pasa a {p.enEspera}, primera en espera.</Pie>);
  apoyo.push(<Pie icono={<Bell />}>Le avisamos a {p.pila} en su app y por correo.</Pie>);
  return (
    <CuerpoHojaD33
      apoyo={apoyo}
      error={p.error}
      botones={
        <BotonesHoja
          principal={
            // En carbón, como el dibujo (`b1bt('pri')`) y decidido por el usuario (duda 18 del plan): no en rojo.
            <Button onClick={p.alConfirmar} disabled={!boton.listo} loading={p.guardando}>
              {p.guardando ? 'Cancelando…' : boton.texto}
            </Button>
          }
          // No mientras guarda (p6-linea.js:327).
          secundario={
            p.guardando ? undefined : (
              <Button variant="outline" onClick={p.alDejar}>
                No, dejarla
              </Button>
            )
          }
        />
      }
    >
      <Opciones caso={p.caso} regresa={p.regresa} apagadas={p.guardando} alRegresa={p.alRegresa} />
      {laRegresa ? (
        // Entra con 8 px en .22 s (b6-mot, p6-linea.css:107 y 112).
        <div className="flex flex-col gap-2.5 motion-safe:animate-[luma-entra_.22s_var(--e-ui)]">
          <Etiqueta id={idMotivo}>¿Por qué?</Etiqueta>
          {/* A todo lo ancho y en 14 (p6-linea.css:108-109); con la letra grande se aprieta sola, como toda pista (`PISTA_OPCION`). */}
          <Pista
            options={MOTIVOS}
            value={p.motivo}
            onChange={p.alMotivo}
            labelledBy={idMotivo}
            disabled={p.guardando}
            className={cn(PISTA_A_LO_ANCHO, '[&_[role=radio]]:text-[length:clamp(13px,calc((100cqi-(var(--n)-1)*0.125rem-var(--n)*8px)/var(--k)),0.875rem)]')}
          />
        </div>
      ) : null}
    </CuerpoHojaD33>
  );
}

/** Qué pasa con su clase (b1-ops, p1-linea.css:79-88): dos tarjetas para elegir, o una sola cuando no hay elección (b6-solo, p6-linea.css:106). */
function Opciones({ caso, regresa, apagadas, alRegresa }: { caso: CasoCancelar; regresa: boolean; apagadas: boolean; alRegresa: (v: boolean) => void }) {
  const elegir = (v: 'no' | 'si') => {
    if (!apagadas) alRegresa(v === 'si');
  };
  const teclas = useRejilla(
    [
      { value: 'no', libre: true },
      { value: 'si', libre: true },
    ],
    regresa ? 'si' : 'no',
    elegir,
  );
  if (caso === 'a_tiempo') return null;
  if (caso === 'ilimitado') return <Sola icono={<RefreshCw />} titulo="No se le descuenta nada" texto="Tiene Ilimitado" />;
  if (caso === 'descuenta') return <Sola icono={<Ticket />} titulo="Se le descuenta" texto="Como dice la política" />;
  return (
    <div role="radiogroup" aria-label="Qué pasa con su clase" className="grid grid-cols-2 gap-2">
      <Op on={!regresa} apagada={apagadas} icono={<Ticket />} titulo="Se le descuenta" texto="Como dice la política" alElegir={() => elegir('no')} teclas={teclas(0)} />
      <Op on={regresa} apagada={apagadas} icono={<RefreshCw />} titulo="Se le regresa" texto="Por decisión tuya" alElegir={() => elegir('si')} teclas={teclas(1)} />
    </div>
  );
}

type OpProps = { on: boolean; apagada: boolean; icono: ReactNode; titulo: string; texto: string; alElegir: () => void; teclas: TeclasDeRejilla };

/** Una de las dos (b1-op): la elegida da su brinquito y cambia la sombra por el aro de 1.5 en carbón (p1-linea.css:82-83). */
function Op({ on, apagada, icono, titulo, texto, alElegir, teclas }: OpProps) {
  const brinco = useBrinco(on);
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      aria-disabled={apagada || undefined}
      onClick={alElegir}
      {...teclas}
      {...brinco}
      className={cn(OPCION, 'flex min-w-0 flex-col items-center gap-2 rounded-[1.25rem] px-2.5 py-4', on && 'shadow-[inset_0_0_0_1.5px_var(--ink)]')}
    >
      <Circulo on={on}>{icono}</Circulo>
      <Textos titulo={titulo} texto={texto} />
    </motion.button>
  );
}

function Sola({ icono, titulo, texto }: { icono: ReactNode; titulo: string; texto: string }) {
  return (
    <p className="flex items-center justify-center gap-3.5 rounded-[1.25rem] bg-surface px-2.5 py-4 text-left shadow-card">
      <Circulo on={false}>{icono}</Circulo>
      <Textos titulo={titulo} texto={texto} />
    </p>
  );
}

/** El círculo del ícono (d-ci, libre-d.css:20-21): marfil con línea fina; elegido, carbón con el ícono marfil (p1-linea.css:88). */
function Circulo({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] motion-safe:transition-[background-color,color] motion-safe:duration-200 motion-safe:ease-ui [&>svg]:size-5 [&>svg]:stroke-[1.8]',
        on && 'bg-ink text-background shadow-none',
      )}
    >
      {children}
    </span>
  );
}

function Textos({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5 leading-[1.3] wrap-anywhere">
      <b className="text-base leading-[1.3] font-medium">{titulo}</b>
      <span className="text-[0.8125rem] text-muted-ink">{texto}</span>
    </span>
  );
}
