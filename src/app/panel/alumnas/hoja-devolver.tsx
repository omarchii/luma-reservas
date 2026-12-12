'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Lock, RefreshCw, Ticket } from 'lucide-react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie, Tropiezo } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ClaseFicha } from '@/lib/equipo/ficha';
import {
  DEVOLVER_VACIO,
  DIAS_OPCIONES,
  MOTIVOS_DEVOLVER_OPCIONES,
  NO_SE_PUDO_DEVOLVER,
  abajoDelBoleto,
  avisoDevuelta,
  botonDevolver,
  diaDelVencimiento,
  entradaDevolver,
  fechaDelBoleto,
  queDevolver,
  yaSeHabiaDevuelto,
  type EstadoDevolver,
} from '@/lib/panel/alumnas/devolver';
import { deshacerCambioAction, devolverClaseAction } from './actions';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';

/** «¿Por qué?» (`d-et b1-c`, libre-d.css:4 y p1-linea.css:11): al centro y 8 más cerca de su pista (p1-linea.css:18). */
const ETIQUETA = `${EYEBROW_CLASS} -mb-2 text-center`;
/** En computadora, la pista mide sus palabras y va al centro (los días y los motivos del dibujo, `devolver-pc`/`devven-pc`); en celular, a lo ancho. */
const PISTA_AL_CENTRO = 'lg:self-center';

/** El boleto de la clase, con la foto de su coach (`coachVista`, la forma que pide `BoletoClase`). */
function Boleto({ clase }: { clase: ClaseFicha | null }) {
  if (!clase) return null;
  return <BoletoClase dia={fechaDelBoleto(clase.localDate)} hora={clase.time} coach={clase.coachVista} detalle={abajoDelBoleto(clase.status) ?? undefined} />;
}

/**
 * «¿Devolverle esta clase?» (D-37; dibujo devolver y devven, p2-linea.js:223-233). Lo que enseña se decide una vez al
 * abrir (`queDevolver`): al guardar, la ficha se vuelve a leer y la clase ya sale devuelta, pero la hoja se cierra sin
 * cambiar de cara. Cada apertura nace en blanco (`vez`, tarea 5). El error va solo (D-54): toma el lugar del renglón del
 * vencimiento.
 */
export function HojaDevolver({ hoja, open, onOpenChange }: PropsDeHoja<'devolver'>) {
  const { ficha } = useContextoDeAlumnas();
  const router = useRouter();
  const [que] = useState(() => (ficha ? queDevolver(ficha, hoja.bookingId) : null));
  const [alumna] = useState(() => (ficha ? { id: ficha.alumna.id, name: ficha.alumna.name } : null));
  const [estado, setEstado] = useState<EstadoDevolver>(DEVOLVER_VACIO);
  // Lo dice la ficha al abrir; si el servidor responde lo contrario con el campo `dias` (venció a medianoche, o alguien le
  // dio días en otra pestaña), cambia aquí: la hoja enseña o quita los días sin cerrarse, con el error del servidor.
  const [vencido, setVencido] = useState(() => que?.tipo === 'pregunta' && que.vencido);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Un envío se quedó sin respuesta (la red): si el siguiente dice «ya se le devolvió», el primero sí se guardó.
  const redCaida = useRef(false);
  const idPorQue = useId();
  const sinCara = !que || !alumna || que.tipo === 'no';
  // La ficha no ofrece «Devolver» en estos casos (tarea 7); si llega uno (la ficha cambió entre leerla y tocar), su cara no
  // está dibujada: la hoja no se abre y la ficha se vuelve a leer, sin la entrada.
  useEffect(() => {
    if (!sinCara) return;
    router.refresh();
    onOpenChange(false);
  }, [sinCara, router, onOpenChange]);
  if (!que || !alumna || que.tipo === 'no') return null;
  const cerrar = () => onOpenChange(false);

  if (que.tipo === 'vencido_sin_permiso') {
    // Recepción (devven con «Quién la ve» en Recepción, p2-linea.js:227). El texto del tropiezo choca entre el dibujo y la
    // spec: apartado hasta que el usuario elija (sin él, el título ya dice que es de Gerencia).
    return (
      <HojaD33
        open={open}
        onOpenChange={onOpenChange}
        icono={<Clock />}
        titulo={`El paquete de ${alumna.name} ya venció`}
        boleto={<Boleto clase={que.clase} />}
        botones={
          <BotonesHoja
            principal={
              <Button variant="outline" onClick={cerrar}>
                Entendido
              </Button>
            }
          />
        }
      >
        <Tropiezo icono={<Lock />} titulo="Esto lo ve Gerencia" />
      </HojaD33>
    );
  }

  const numeros = vencido ? null : que.numeros;
  const boton = botonDevolver(estado, vencido);
  const devolver = () => {
    const input = entradaDevolver(alumna.id, hoja.bookingId, estado, vencido);
    if (!input || guardando) return;
    setError(null);
    empezar(async () => {
      const r = await devolverClaseAction(input).catch(() => null);
      if (!r) {
        redCaida.current = true;
        setError(NO_SE_PUDO_DEVOLVER);
        return;
      }
      if (!r.ok) {
        if (yaSeHabiaDevuelto(r.message, redCaida.current)) {
          // Se perdió la respuesta del primer envío y la clase ya quedó devuelta: se dice así, se vuelve a leer la ficha
          // y se cierra. Sin «Deshacer»: no se sabe qué cambio fue.
          router.refresh();
          avisarListo(r.message);
          cerrar();
          return;
        }
        if (r.field === 'dias') setVencido(!vencido);
        setError(r.message || NO_SE_PUDO_DEVOLVER);
        return;
      }
      // También con el paquete vencido (D-T10 = A, 2026-12-09, como la spec: el dibujo regresaba a la ficha sin aviso).
      // «Deshacer» solo si el servidor dice que se puede. Si falla, `showUndo` enseña su texto (CAMBIO_DESPUES,
      // FILA_MOVIDA, CLASE_CANCELADA, los 15 minutos), A1.
      const aviso = avisoDevuelta(alumna.name, numeros, vencido, r.data);
      const deshacer = aviso.deshacer;
      avisarListo(aviso.texto, deshacer ? () => deshacerCambioAction({ studentId: alumna.id, adjustmentId: deshacer.adjustmentId }) : undefined);
      cerrar();
    });
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<RefreshCw />}
      titulo="¿Devolverle esta clase?"
      boleto={<Boleto clase={que.clase} />}
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button onClick={devolver} disabled={!boton.listo} loading={guardando}>
              {guardando ? 'Devolviendo…' : boton.texto}
            </Button>
          }
          secundario={
            <Button variant="outline" onClick={cerrar}>
              No, dejarla así
            </Button>
          }
        />
      }
    >
      {numeros ? (
        // En celular, en fila y sin ícono (`b1-nf`, p1-linea.css:202-203): lo pinta `enFila` (A1, cambio aceptado 26).
        <NumerosGrandes enFila>
          <NumeroGrande icono={<Ticket />} valor={numeros.hoy} etiqueta="le quedan hoy" />
          <NumeroGrande icono={<RefreshCw />} valor={numeros.despues} etiqueta="le van a quedar" />
        </NumerosGrandes>
      ) : null}
      {/* El renglón del vencimiento va arriba de los días, como el dibujo (p2-linea.js:229); con error no sale (D-54). Sin
          la fecha (una clase de otro paquete) no hay texto dibujado: apartado. */}
      {vencido && que.vence && !error ? <Pie icono={<Clock />}>{`Su paquete venció el ${diaDelVencimiento(que.vence)}: dale días.`}</Pie> : null}
      {vencido ? (
        <Pista label="Días que le das" className={PISTA_AL_CENTRO} options={DIAS_OPCIONES} value={estado.dias} onChange={(dias) => setEstado((e) => ({ ...e, dias }))} disabled={guardando} />
      ) : null}
      <h3 id={idPorQue} className={ETIQUETA}>
        ¿Por qué?
      </h3>
      <Pista labelledBy={idPorQue} className={PISTA_AL_CENTRO} options={MOTIVOS_DEVOLVER_OPCIONES} value={estado.motivo} onChange={(motivo) => setEstado((e) => ({ ...e, motivo }))} disabled={guardando} />
    </HojaD33>
  );
}
