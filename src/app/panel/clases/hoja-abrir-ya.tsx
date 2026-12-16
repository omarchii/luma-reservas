'use client';

import { CalendarCheck } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { textosAbrirYa, type CualAbrir } from '@/lib/panel/clases/abrir-ya';
import { estadoDelDia } from '@/lib/panel/clases/dia';
import { cn } from '@/lib/utils';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { alConfirmarAbrirYa, ligaDelDia, llevarFocoAlDia } from './guardar-abrir-ya';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Abrir ya el jueves 17?» (bloque 6, `dias6`; spec 6.2; crítica 1, vuelta 2, `c1cYa`, c1-c.js:116-131): abre ese día o,
 * con «Desde», también los de antes que las alumnas aún no ven (la pista sale solo si los hay, y abre en «Solo»). No tiene
 * «Deshacer»: por eso pregunta. Sale con la ✕ (D-69: nada se pierde), que no está mientras guarda. Se abre desde el día y
 * desde la semana. Pide `clases.abrir` (la entrada solo sale con él y el servidor lo vuelve a revisar). Si se cierra mientras
 * guarda, cómo le fue sale en un aviso.
 */
export function HojaAbrirYa({ hoja: { dia }, open, onOpenChange }: PropsDeHoja<'abrir-ya'>) {
  const { ventana } = useContextoDeClases();
  // La de cuando se abrió: al guardar, la pantalla se vuelve a leer y la hoja aún baja con lo que decía.
  const [antes] = useState(() => ventana);
  const [cual, setCual] = useState<CualAbrir>('solo');
  const textos = textosAbrirYa(dia, antes, cual);
  const [error, setError] = useState<string | null>(null);
  const [abriendo, empezar] = useTransition();
  useGuardando(abriendo);
  const ocupada = useRef(false);
  const perdidas = useRef(new Set<boolean>());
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
      alConfirmarAbrirYa(dia, cual === 'desde' && textos.pista !== null, {
        ocupada,
        perdidas,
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
      // Con la ✕ y sin «No, todavía no»; mientras guarda, sin ✕ (c1-c.js:127).
      sinSalida={!abriendo}
      boleto={
        <>
          {textos.pista && (
            // `b1-seg c1c-pis` (c1-c.css:12-13): a todo lo ancho, en dos mitades iguales, 6 de aire a los lados.
            <Pista
              label="Qué días se abren"
              className={cn(PISTA_A_LO_ANCHO, 'self-stretch [&>button]:min-w-0 [&>button]:flex-[1_1_0] [&>button]:px-1.5')}
              options={[
                { value: 'solo', label: textos.pista.solo },
                { value: 'desde', label: textos.pista.desde },
              ]}
              value={cual}
              onChange={(c) => {
                setError(null);
                setCual(c);
              }}
              disabled={abriendo}
            />
          )}
          {/* `b1-cam b6-cam c1c-cam`, en blanco dentro de la hoja (D-44; p1-linea.css:98-101, p6-linea.css:6 y 56). */}
          <div data-boleto className="flex flex-col items-center gap-1.5 rounded-[1.5rem] bg-surface p-[1.125rem] text-center shadow-card">
            <p className="text-[0.75rem] leading-[1.4] font-semibold tracking-[.14em] uppercase">{textos.etiqueta}</p>
            {/* Al cambiar, los días entran subiendo 5 en .25 s con la curva del dibujo (`c1c-en`, `--cv`; c1-c.css:14-16). */}
            <p key={textos.dias} className="font-heading text-[1.375rem] leading-[1.25] text-balance motion-safe:animate-[luma-sube-5_.25s_var(--e-out)_both]">
              {textos.dias}
            </p>
          </div>
        </>
      }
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button loading={abriendo} onClick={abrir}>
              {abriendo ? 'Abriendo…' : textos.boton}
            </Button>
          }
        />
      }
    />
  );
}
