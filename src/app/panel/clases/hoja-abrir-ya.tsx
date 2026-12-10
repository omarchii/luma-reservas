'use client';

import { CalendarCheck, Lock, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { noSeAbrio, noSeAbrioEl, textoListoAbrirYa, textosAbrirYa } from '@/lib/panel/clases/abrir-ya';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { intentar, sinDetalle } from '@/lib/panel/clases/textos';
import { abrirDiaAction } from './actions';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';

/** La liga de ese día que se ve: en la tira de celular, en los días de computadora o en la semana. */
const ligaDelDia = (dia: string) => [...document.querySelectorAll<HTMLElement>(`a[href="${hrefClases({ dia })}"]`)].find((el) => el.getClientRects().length > 0);

/**
 * «¿Abrir ya el jueves 17?» (bloque 6, `dias6`; spec 6.2): abre ese día y los de antes que las alumnas aún no ven. No tiene
 * «Deshacer»: por eso pregunta. Se abre desde el día (celular y computadora) y desde la semana. Pide `clases.abrir` (la
 * entrada solo sale con él y el servidor lo vuelve a revisar). Si se cierra mientras guarda, cómo le fue sale en un aviso.
 */
export function HojaAbrirYa({ hoja: { dia }, open, onOpenChange }: PropsDeHoja<'abrir-ya'>) {
  const { ventana } = useContextoDeClases();
  const router = useRouter();
  // Los de cuando se abrió: al guardar, la pantalla se vuelve a leer y la hoja aún baja con lo que decía.
  const [textos] = useState(() => textosAbrirYa(dia, ventana));
  const [error, setError] = useState<string | null>(null);
  const [abriendo, empezar] = useTransition();
  useGuardando(abriendo);
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  /** «Abrir ya» pudo haberse ido de la pantalla (el día ya está abierto): el foco va al día. */
  const sinBoton = useRef(false);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);

  const abrir = () => {
    if (ocupada.current) return;
    ocupada.current = true;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = await intentar(() => abrirDiaAction({ fecha: dia, conIntermedios: true }));
      if (r?.ok) {
        sinBoton.current = true;
        avisarListo(textoListoAbrirYa(dia));
        if (aLaVista.current) onOpenChange(false);
        return;
      }
      ocupada.current = false;
      if (r && !sinDetalle(r.message)) {
        // «Las alumnas ya ven ese día.»: la pantalla de atrás quedó vieja (lo abrió alguien más, o un intento sin respuesta).
        sinBoton.current = true;
        router.refresh();
      }
      if (aLaVista.current) setError(noSeAbrio(r));
      else toast.error(noSeAbrioEl(dia, r));
    });
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={() => (sinBoton.current && ligaDelDia(dia)) || true}
      icono={<CalendarCheck />}
      titulo={textos.titulo}
      bajoTitulo={textos.antes}
      boleto={
        // `b1-cam b6-cam`, en blanco dentro de la hoja (D-44; p1-linea.css:98-101, p6-linea.css:6 y 56).
        <div data-boleto className="flex flex-col items-center gap-1.5 rounded-[1.5rem] bg-surface p-[1.125rem] text-center shadow-card">
          <p className="text-[0.75rem] leading-[1.4] font-semibold tracking-[.14em] uppercase">{textos.etiqueta}</p>
          <p className="font-heading text-[1.375rem] leading-[1.25] text-balance">{textos.dias}</p>
        </div>
      }
      apoyo={[
        <Pie key="alumnas" icono={<Users aria-hidden />}>
          Las alumnas van a poder reservar desde ahora.
        </Pie>,
        <Pie key="candado" icono={<Lock aria-hidden />}>
          Ya abierto, no se puede volver a cerrar.
        </Pie>,
      ]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button loading={abriendo} onClick={abrir}>
              {abriendo ? 'Abriendo…' : 'Sí, abrir ya'}
            </Button>
          }
          // No mientras guarda (p6-linea.js:146).
          secundario={
            abriendo ? undefined : (
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                No, todavía no
              </Button>
            )
          }
        />
      }
    />
  );
}
