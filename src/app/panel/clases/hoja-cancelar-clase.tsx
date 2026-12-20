'use client';

import { Bell, CalendarX, RefreshCw, Users } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Entra } from '@/components/kit/entra';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { RenglonEnPago } from '@/components/panel/renglon-en-pago';
import { Button } from '@/components/ui/button';
import { laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { alumnasConLugar, errorAlCancelarClase, noSeCancelo, textoAvisamos, textoListoCancelarClase, yaEstabaCancelada } from '@/lib/panel/clases/cancelar-clase';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { lugaresDeClase, tomadosDe } from '@/lib/panel/lugares';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cancelarClaseAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { CampoMensaje, LigaMensaje } from './mensaje';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Cancelar esta clase?» en Clases (bloque 1, `cancelarP`, p1-linea.js:303-316; spec 6.2): la hoja, con el paso
 * `CancelarClase` adentro. La clase es la que se abrió: al cancelarse, la hoja baja con lo que tenía; cada apertura nace de
 * nuevo (`key={vez}`, `hojas.tsx`).
 */
export function HojaCancelarClase({ hoja, open, onOpenChange }: PropsDeHoja<'cancelar-clase'>) {
  const { ventana } = useContextoDeClases();
  const cerrar = () => onOpenChange(false);
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<CalendarX />} titulo="¿Cancelar esta clase?" botones={null}>
      <CancelarClase clase={hoja.clase} hoy={ventana.hoy} abierta={open} volver={cerrar} cerrar={cerrar} />
    </HojaD33>
  );
}

/**
 * El boleto de la clase en las preguntas de cancelar (la clase y, desde el Inicio, la reserva): día, hora, coach y lugares.
 * Los apartados mientras pagan cuentan como tomados, como en toda la pantalla (`tomadosDe`, H8).
 */
export function BoletoDeCancelar({ clase: c, hoy }: { clase: ClaseEquipo; hoy: string }) {
  return (
    <BoletoClase
      dia={diaDeLaClase(c.localDate, hoy)}
      hora={c.time}
      coach={c.coach}
      detalle={
        <>
          <FiguraLugares lugares={lugaresDeClase(c, null, c.localDate === hoy)} etiqueta={`Clase de ${laHora(c.time)}`} />
          con {c.coach.short} · {tomadosDe(c)} de {c.lugares.length}
        </>
      }
    />
  );
}

/**
 * El paso «¿Cancelar esta clase?»: el boleto, cuántas alumnas se quedan sin ella, a quiénes se les avisa (también a la que
 * canceló tarde: `siSeCancela`, lo mismo que hará el servidor) y el mensaje opcional. Sin nadie a quien avisar, no hay ni
 * aviso ni mensaje. Sin «Deshacer»: el aviso ya salió. Pide `clases.cancelar` (la entrada solo sale con él y el servidor lo
 * vuelve a revisar). Vive dentro de una hoja: en Clases, la suya; en el Inicio, la de «Cancelar» (crítica 1, F9), donde «No,
 * dejarla» regresa a «¿A quién le cancelas?» (`volver`). Sin ✕: trae su «No…» (D-69). `abierta`: la de la hoja que lo
 * contiene; sin ella, la del contexto (`useHojaAbierta`). `soloSinEmpezar`: el Inicio pide que la clase aún no empiece (el
 * servidor lo revisa con la clase bloqueada; decisión del usuario, 2026-12-16); Clases no lo pide.
 */
export function CancelarClase({
  clase: c,
  hoy,
  abierta,
  volver,
  cerrar,
  soloSinEmpezar = false,
}: {
  clase: ClaseEquipo;
  hoy: string;
  abierta?: boolean;
  volver: () => void;
  cerrar: () => void;
  soloSinEmpezar?: boolean;
}) {
  const enHoja = useHojaAbierta();
  const open = abierta ?? enHoja;
  const n = alumnasConLugar(c);
  const { avisadas, regresan } = c.siSeCancela ?? { avisadas: [], regresan: 0 };
  const avisamos = textoAvisamos(n, avisadas.length);
  // Los lugares apartados mientras pagan (H8), en el orden de sus reformers: se sueltan al cancelar (`clase_cancelada`).
  const enPago = c.lugares.flatMap((l) => (l.enPago && !l.reserva ? [{ id: l.reformer.id, ...l.enPago }] : []));
  const [escribir, setEscribir] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  // Un intento que se quedó sin respuesta pudo haberse guardado y avisado: desde ahí el mensaje no cambia y ya no se dice que
  // nadie recibió aviso.
  const [sinRespuesta, setSinRespuesta] = useState(false);
  // Si la cerraron mientras guardaba, el resultado sale en un aviso y no aquí.
  const atras = useLoDeAtras(open);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);

  const cancelar = () => {
    if (ocupada.current) return;
    ocupada.current = true;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = await intentar(() => cancelarClaseAction({ classId: c.id, reason: mensaje.trim() || undefined, ...(soloSinEmpezar ? { soloSinEmpezar: true } : {}) }));
      const ya = !r?.ok && yaEstabaCancelada(r);
      // Solo lo que sale bien refresca la pantalla: si ya estaba cancelada (o pudo cancelarse), la de atrás aún la enseña en pie.
      if (r?.ok) atras.alDia();
      else if (dejaVieja(r)) atras.quedoViejo();
      if (r?.ok || (ya && sinRespuesta)) {
        // A cuántas avisó el servidor, no el `n` de la vista, que puede ser viejo. Si lo que quedó fue el
        // intento sin respuesta, no se sabe a cuántas: solo se dice que se canceló.
        avisarListo(textoListoCancelarClase(c.time, r?.ok ? r.data.avisadas : 0));
        if (aLaVista.current) cerrar();
        return;
      }
      ocupada.current = false;
      if (!r) setSinRespuesta(true);
      if (aLaVista.current) setError(errorAlCancelarClase(r, sinRespuesta));
      else toast.error(noSeCancelo(r, c.time, sinRespuesta));
    });
  };

  return (
    <>
      <CambiaEncabezado icono={<CalendarX />} titulo="¿Cancelar esta clase?" sinSalida={false} />
      <CuerpoHojaD33
        boleto={<BoletoDeCancelar clase={c} hoy={hoy} />}
        apoyo={
          avisamos
            ? [
                // En celular parte a 272 de letra (`.c1a-pro.cel .d-hoja :is(.c-err,.b1-pie) span`, c1-a.css:92), como en «¿Cerrar
                // esta clase?» (hoja-clase-sola.tsx). Solo en las hojas de Clases de la crítica (2026-12-16): `Pie` no cambia.
                <div key="aviso" className="contents max-ventana:[&>p>span]:max-w-[17rem]">
                  <Pie icono={<Bell />}>{avisamos}</Pie>
                </div>,
              ]
            : []
        }
        secundarias={
          avisamos && !escribir && !sinRespuesta ? (
            <LigaMensaje
              alAbrir={() => {
                if (!ocupada.current) setEscribir(true);
              }}
            />
          ) : null
        }
        error={error}
        // Junto a los botones y no entre los números y el aviso: en el dibujo va debajo del aviso, o del error si falló
        // (p1-linea.js:312-313), y lo escrito se queda.
        sobreBotones={
          escribir ? (
            <Entra>
              <CampoMensaje etiqueta="Qué les decimos" valor={mensaje} alCambiar={setMensaje} enfocar soloLectura={guardando || sinRespuesta} />
            </Entra>
          ) : null
        }
        botones={
          <BotonesHoja
            principal={
              // Carbón, como el dibujo (decidido por el usuario, duda 18), aunque la spec 3 pida lo irreversible en #a23b2d.
              <Button onClick={cancelar} loading={guardando}>
                {guardando ? 'Cancelando…' : 'Sí, cancelar la clase'}
              </Button>
            }
            // Mientras guarda no hay botón de salida (ELECCIONES-P10, D-66; como cancelar-reserva.tsx).
            secundario={
              guardando ? undefined : (
                <Button variant="outline" onClick={volver}>
                  No, dejarla
                </Button>
              )
            }
          />
        }
      >
        {n > 0 || regresan > 0 ? (
          <NumerosGrandes>
            {n > 0 ? <NumeroGrande valor={n} etiqueta={n === 1 ? 'alumna se queda sin esta clase' : 'alumnas se quedan sin esta clase'} icono={<Users />} /> : null}
            {/* El dibujo dice «clases regresan a sus paquetes»; a quien trae Ilimitado no le regresa ninguna y la clase no
                dice quién es (duda 37, contestada por el usuario). */}
            {regresan > 0 ? <NumeroGrande valor={regresan} etiqueta={regresan === 1 ? 'reserva se le regresa' : 'reservas se les regresan'} icono={<RefreshCw />} /> : null}
          </NumerosGrandes>
        ) : null}
        {/* Bajo los números, un renglón por cada lugar apartado mientras pagan, con la forma del salón (respuesta 3 del usuario,
            ELECCIONES-COMPRA.md; T7): en tarjeta, como los números. Los números siguen contando reservas. */}
        {enPago.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {enPago.map((p) => (
              <RenglonEnPago key={p.id} nombre={p.alumna.nombre} hasta={p.hasta} forma="tarjeta" />
            ))}
          </ul>
        ) : null}
      </CuerpoHojaD33>
    </>
  );
}
