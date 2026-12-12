'use client';

import { CalendarCheck, Lock, Users } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { textosAbrirYa } from '@/lib/panel/clases/abrir-ya';
import { estadoDelDia } from '@/lib/panel/clases/dia';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { alConfirmarAbrirYa, ligaDelDia, llevarFocoAlDia } from './guardar-abrir-ya';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Abrir ya el jueves 17?» (bloque 6, `dias6`; spec 6.2): abre ese día y los de antes que las alumnas aún no ven. No tiene
 * «Deshacer»: por eso pregunta. Se abre desde el día (celular y computadora) y desde la semana. Pide `clases.abrir` (la
 * entrada solo sale con él y el servidor lo vuelve a revisar). Si se cierra mientras guarda, cómo le fue sale en un aviso.
 */
export function HojaAbrirYa({ hoja: { dia }, open, onOpenChange }: PropsDeHoja<'abrir-ya'>) {
  const { ventana } = useContextoDeClases();
  // Los de cuando se abrió: al guardar, la pantalla se vuelve a leer y la hoja aún baja con lo que decía.
  const [textos] = useState(() => textosAbrirYa(dia, ventana));
  const [error, setError] = useState<string | null>(null);
  const [abriendo, empezar] = useTransition();
  useGuardando(abriendo);
  const ocupada = useRef(false);
  const perdida = useRef(false);
  /** Salió bien: aunque la pantalla nueva aún no llegue, «Abrir ya» se va. */
  const hecho = useRef(false);
  const atras = useLoDeAtras(open);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);
  // Con el día abierto, «Abrir ya» ya no está. Al cerrar, el foco va al día (`finalFocus`); si la hoja ya se había cerrado
  // (Escape mientras guardaba), el foco estaba en ese botón y se pierde con él.
  const yaLoVen = estadoDelDia(dia, ventana) !== 'sinAbrir';
  useEffect(() => {
    if (!open && yaLoVen) llevarFocoAlDia(document, dia);
  }, [open, yaLoVen, dia]);

  const abrir = () => {
    if (ocupada.current) return;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(() =>
      alConfirmarAbrirYa(dia, {
        ocupada,
        perdida,
        aLaVista: () => aLaVista.current,
        listo: (t) => {
          hecho.current = true;
          // Si lo que quedó fue el intento sin respuesta, `refrescar` viene después.
          atras.alDia();
          avisarListo(t);
        },
        aviso: (t) => toast.error(t),
        error: setError,
        refrescar: atras.quedoViejo,
        cerrar: () => onOpenChange(false),
      }),
    );
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={() => ((hecho.current || yaLoVen) && ligaDelDia(document, dia)) || true}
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
