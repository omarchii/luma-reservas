'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Lock, RefreshCw, Ticket } from 'lucide-react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie, Tropiezo } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { describedBy } from '@/lib/aria-campo';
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
  textoVencidoSinPermiso,
  yaSeHabiaDevuelto,
  type EstadoDevolver,
} from '@/lib/panel/alumnas/devolver';
import { deshacerCambioAction, devolverClaseAction } from './actions';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';

/** «¿Por qué?» (`d-et b1-c`, libre-d.css:4 y p1-linea.css:11): al centro y 8 más cerca de su pista (p1-linea.css:18). */
const ETIQUETA = `${EYEBROW_CLASS} -mb-2 text-center`;
/** En computadora, los días miden sus palabras y van al centro (`b1-seg`, devven-pc); los motivos, a lo ancho (`.b1-seg.b2-m1{align-self:stretch}`, p2-linea.css:252: `PISTA_A_LO_ANCHO`). En celular, las dos a lo ancho. */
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
  // Lo dice la ficha al abrir; si el servidor responde lo contrario con el campo `dias`, cambia aquí y la hoja enseña o
  // quita los días sin cerrarse, con el error del servidor. Venció a medianoche: salen los días y se van los números. Alguien
  // le dio días en otra pestaña: se van los días, pero los números no salen (lo que la ficha dice que le queda, 0, ya no
  // vale; `queDevolver` no los calcula con el paquete vencido) y el «Listo» dice el `quedan` del servidor.
  const [vencido, setVencido] = useState(() => que?.tipo === 'pregunta' && que.vencido);
  const [error, setError] = useState<{ texto: string; enDias: boolean } | null>(null);
  const [guardando, empezar] = useTransition();
  // Un envío se quedó sin respuesta (la red): si el siguiente dice «ya se le devolvió», el primero sí se guardó.
  const redCaida = useRef(false);
  const idPorQue = useId();
  const idError = useId();
  const sinCara = !que || !alumna || que.tipo === 'no';
  // `onOpenChange` llega nuevo en cada render y la hoja sigue montada (cerrada) después: se lee de un ref y el efecto corre
  // una sola vez, para no volver a leer la ficha sin fin.
  const alCambiar = useRef(onOpenChange);
  useEffect(() => {
    alCambiar.current = onOpenChange;
  });
  const yaSeCerro = useRef(false);
  // La ficha no ofrece «Devolver» en estos casos (tarea 7); si llega uno (la ficha cambió entre leerla y tocar), su cara no
  // está dibujada: la hoja no se abre y la ficha se vuelve a leer, sin la entrada.
  useEffect(() => {
    if (!sinCara || yaSeCerro.current) return;
    yaSeCerro.current = true;
    router.refresh();
    alCambiar.current(false);
  }, [sinCara, router]);
  if (!que || !alumna || que.tipo === 'no') return null;
  const cerrar = () => onOpenChange(false);

  if (que.tipo === 'vencido_sin_permiso') {
    // Recepción (devven con «Quién la ve» en Recepción, p2-linea.js:227). Solo avisa: la ✕ y ningún botón (D-67; decidido
    // por el usuario, ELECCIONES-P2). El texto, el que eligió el usuario; sin la fecha (otro paquete), apartado para Fable.
    const texto = textoVencidoSinPermiso(que.vence);
    return (
      <HojaD33 open={open} onOpenChange={onOpenChange} icono={<Clock />} titulo={`El paquete de ${alumna.name} ya venció`} boleto={<Boleto clase={que.clase} />} botones={null}>
        <Tropiezo icono={<Lock />} titulo="Esto lo ve Gerencia" texto={texto ?? undefined} />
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
        setError({ texto: NO_SE_PUDO_DEVOLVER, enDias: false });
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
        const enDias = r.field === 'dias';
        if (enDias) setVencido(!vencido);
        setError({ texto: r.message || NO_SE_PUDO_DEVOLVER, enDias });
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
      error={error?.texto ?? null}
      idError={idError}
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
        <Pista label="Días que le das" className={PISTA_AL_CENTRO} describedBy={describedBy(error?.enDias && idError)} options={DIAS_OPCIONES} value={estado.dias} onChange={(dias) => setEstado((e) => ({ ...e, dias }))} disabled={guardando} />
      ) : null}
      <h3 id={idPorQue} className={ETIQUETA}>
        ¿Por qué?
      </h3>
      <Pista labelledBy={idPorQue} className={PISTA_A_LO_ANCHO} options={MOTIVOS_DEVOLVER_OPCIONES} value={estado.motivo} onChange={(motivo) => setEstado((e) => ({ ...e, motivo }))} disabled={guardando} />
    </HojaD33>
  );
}
