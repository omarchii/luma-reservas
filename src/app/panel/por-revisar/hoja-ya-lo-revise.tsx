'use client';

import { TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { formatMXN } from '@/lib/formato-dinero';
import type { CosaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { siRedirige } from '@/lib/panel/sin-sesion';
import { cn } from '@/lib/utils';
import { yaLoReviseAccion } from './actions';
import { guardarRevision, mensajeDeNota, NOTA_TOPE, notaDe } from './logica';

/** Lo que trae al abrir: siempre la nota vacía; el muestrario y las pruebas la abren en otro paso. */
export type InicialHoja = { nota: string; guardando?: boolean; error?: string | null; choque?: boolean };

type Estado = { nota: string; guardando: boolean; error: string | null; choque: boolean; rechazada: string | null };
const estadoDe = (i?: InicialHoja): Estado => ({ nota: i?.nota ?? '', guardando: !!i?.guardando, error: i?.error ?? null, choque: !!i?.choque, rechazada: null });

const CAMPO = 'ya-lo-revise-nota';
const ERROR = 'ya-lo-revise-error';

type Props = {
  abierta: boolean;
  /** La cosa de la que se abrió; se queda mientras la hoja baja al cerrarse. */
  cosa: CosaDeLaVista | null;
  /** Cada vez que se abre: lo escrito empieza otra vez. */
  vez: number;
  inicial?: InicialHoja;
  /** Solo el muestrario: una acción armada, sin servidor. */
  accion?: (input: { id: string; nota: string }) => Promise<ActionResult>;
  alCerrar: () => void;
  /** La tarjeta sale de la lista: ya se guardó, o ya la había revisado otra persona. */
  alQuitar: (id: string) => void;
};

/**
 * «Ya lo revisé» (H7, T4; p16hoja, p16.js; DIBUJO-q §3 y §4.7): de qué es, «Qué se hizo» (obligatorio, hasta 280) y
 * «Guardar». Formulario que solo sale: con ✕ y sin «No…» (D-69); mientras guarda, sin ✕ y no se cierra. En celular sube
 * desde abajo (85 % como tope) y baja deslizando; desde 600, ventana de 500 al centro (`HojaD33`; en el dibujo `.d-dlg.b1-h`,
 * p1-linea.css:21 y p13-faltantes.css:16, que gana al 460 de `.d-dlg`). Con error, el error toma
 * el lugar del renglón de apoyo; pasada del tope, el mensaje va bajo el campo y el renglón se quita.
 */
export function HojaYaLoRevise({ abierta, cosa, vez, inicial, accion = yaLoReviseAccion, alCerrar, alQuitar }: Props) {
  const [s, setS] = useState(() => estadoDe(inicial));
  const [deVez, setDeVez] = useState(vez);
  if (vez !== deVez) {
    setDeVez(vez);
    setS(estadoDe(inicial));
  }
  const ocupada = useRef(false);
  const n = notaDe(s.nota);
  const rechazada = s.rechazada !== null && s.rechazada === s.nota;
  const apagado = n.vacia || n.pasada || s.choque || rechazada;
  // Bajo el campo, pasada del tope. Si el servidor la rechazó y aquí cabe, solo se apaga (sin cuenta inventada).
  const mensaje = mensajeDeNota(n);

  const guardar = async () => {
    if (!cosa || apagado || ocupada.current) return;
    ocupada.current = true;
    // Con cada intento: dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setS((x) => ({ ...x, guardando: true, error: null }));
    // Guardado: «Listo.», la tarjeta sale y se cierra; ya la revisó otra persona: la tarjeta sale (`guardarRevision`).
    const t = await guardarRevision({ accion, id: cosa.id, nota: s.nota, siRedirige, avisarListo, alQuitar, alCerrar });
    ocupada.current = false;
    // Guardado, sigue «Guardando…» (y apagado): mientras baja, el botón no cambia. Al abrirse otra vez, empieza de nuevo (`vez`).
    if (t.tipo === 'listo') return;
    if (t.tipo === 'nota') return setS((x) => ({ ...x, guardando: false, rechazada: x.nota }));
    setS((x) => ({ ...x, guardando: false, error: t.error, choque: t.quitar }));
  };

  return (
    <HojaD33
      open={abierta}
      // Mientras guarda no se cierra (sin ✕; si se suelta abajo, regresa a su lugar).
      onOpenChange={(o) => !o && !s.guardando && alCerrar()}
      icono={null}
      // El título al centro, como toda hoja de la línea (`.b1-h>h2`, p1-linea.css:14).
      centrado
      titulo="Ya lo revisé"
      sinSalida={!s.guardando}
      // Sin foco en «Qué se hizo» al abrir: el dibujo va sin aro y en celular no abre el teclado (decidido el 2026-12-20).
      // El foco va al título, como toda hoja (`Sheet`).
      error={s.error}
      idError={ERROR}
      botones={
        <BotonesHoja
          principal={
            <Button loading={s.guardando} disabled={apagado} onClick={guardar}>
              {s.guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          }
        />
      }
    >
      {cosa ? (
        <>
          <Resumen cosa={cosa} />
          <div className="flex w-full flex-col gap-1.5">
            {/* El campo (`.b1-cp` y `.b1-ar`, p1-linea.css:55-58; `.p16-cp .b1-ar{min-height:96px}`, p16.css:46): etiqueta de 13, la
                cuenta abajo a la derecha, en tierra si se pasa (`.p9-cp.mal`, p9-inicio.css:35-36). */}
            <label htmlFor={CAMPO} className="text-[0.8125rem] font-medium">
              Qué se hizo
            </label>
            <div className="relative">
              <Textarea
                id={CAMPO}
                value={s.nota}
                required
                aria-required
                onChange={(e) => {
                  const nota = e.target.value;
                  setS((x) => ({ ...x, nota, error: x.choque ? x.error : null }));
                }}
                // Con «Ya se devolvió» en la tarjeta, el ejemplo de siempre diría justo lo que ahora tiene su botón (DIBUJO-v §3).
                placeholder={cosa.pagoPorAnotar ? 'Por ejemplo: se le devolvió en efectivo.' : 'Por ejemplo: se le devolvió desde Conekta.'}
                aria-invalid={n.pasada || !!mensaje || undefined}
                aria-describedby={describedBy(`${CAMPO}-cuenta`, mensaje ? `${CAMPO}-mensaje` : !s.error && `${CAMPO}-apoyo`, s.error && ERROR)}
                className="block field-sizing-content min-h-24 resize-none pt-3 pb-[1.625rem] leading-[1.4] placeholder:opacity-75 aria-invalid:focus-visible:outline-none"
              />
              <span id={`${CAMPO}-cuenta`} className={cn('pointer-events-none absolute right-3.5 bottom-2 text-[0.75rem] tabular-nums', n.pasada ? 'font-medium text-em' : 'text-muted-ink')}>
                {n.letras} de {NOTA_TOPE}
              </span>
            </div>
            {mensaje ? (
              // `small.p9-er` (p9-inicio.css:37-42): 13/500 en tierra, con su ícono de 16.
              <small id={`${CAMPO}-mensaje`} role="alert" className="flex items-start gap-1.5 text-left text-[0.8125rem] leading-[1.35] font-medium text-em">
                <TriangleAlert aria-hidden className="mt-px size-4 shrink-0" strokeWidth={1.8} />
                <span>{mensaje}</span>
              </small>
            ) : !s.error ? (
              // El renglón de apoyo (`.b1-cp>small`, p5-linea.css:282): con error, el error toma su lugar (D-54).
              <small id={`${CAMPO}-apoyo`} className="text-[0.875rem] leading-[1.45] text-muted-ink">
                Sale de la lista y queda en «Ya revisado».
              </small>
            ) : null}
          </div>
        </>
      ) : null}
    </HojaD33>
  );
}

/** De qué es (`.p16-res`, p16.css:43-45): la frase, si el dibujo la trae, y «{Nombre} · {monto}». */
function Resumen({ cosa }: { cosa: CosaDeLaVista }) {
  const quien = [cosa.alumna?.nombre, cosa.montoCents === null ? null : formatMXN(cosa.montoCents)].filter(Boolean).join(' · ');
  return (
    <div className="flex w-full flex-col gap-1 border-b border-line pb-3.5 text-left">
      {cosa.que ? <p className="text-base leading-[1.35] font-medium text-pretty">{cosa.que}</p> : null}
      {quien ? <em className="text-[0.875rem] text-muted-ink not-italic">{quien}</em> : null}
    </div>
  );
}
