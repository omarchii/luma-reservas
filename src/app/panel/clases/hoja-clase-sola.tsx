'use client';

import { CalendarCheck, Clock, Lock } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { seAbreSola } from '@/lib/panel/clases/clase-sola';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { alConfirmarClaseSola } from './guardar-clase-sola';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» (crítica 1, F1; dibujo, vuelta 2, `c1cAbre` y `c1cCierra`, c1-c.js:62-75). Se abren al
 * tocar una clase de un día que las alumnas aún no ven, desde el día o la semana (`alTocarLaClase`). Nada se pierde ni le
 * llega a nadie: con ✕ y sin «No…» (D-69); mientras guarda, sin ✕. Cerrar lleva un renglón: cuándo se abre con su día. «Ver la
 * clase» entra a ella, salvo mientras guarda o con error. Si ya no se puede abrir o cerrar (su día ya lo ven, ya empezó o, al
 * cerrar, alguien reservó mientras tanto), el error y el botón pasa a «Ver la clase». Si se cierra mientras guarda, cómo le
 * fue sale en un aviso.
 */
export function HojaClaseSola({ hoja: { tipo, clase: c, desde }, open, onOpenChange }: PropsDeHoja<'abrir-clase' | 'cerrar-clase'>) {
  const { ventana, abrirClase, ir } = useContextoDeClases();
  const cerrar = tipo === 'cerrar-clase';
  // El de cuando se abrió: al guardar, la pantalla se vuelve a leer y la hoja aún baja con lo que decía.
  const [pie] = useState(() => (cerrar ? seAbreSola(c.dia, ventana) : null));
  const [error, setError] = useState<string | null>(null);
  const [gano, setGano] = useState(false);
  const [guardando, empezar] = useTransition();
  useGuardando(guardando);
  const ocupada = useRef(false);
  const atras = useLoDeAtras(open);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);

  const verLaClase = () => {
    onOpenChange(false);
    if (desde === 'dia') abrirClase(c.id);
    else ir({ dia: c.dia, clase: c.id });
  };
  const guardar = () => {
    if (ocupada.current) return;
    // Fuera de la transición, para que se quite ya: dos fallos seguidos con el mismo texto se vuelven a anunciar.
    setError(null);
    empezar(() =>
      alConfirmarClaseSola(tipo, c, {
        ocupada,
        aLaVista: () => aLaVista.current,
        listo: (t) => {
          atras.alDia();
          avisarListo(t);
        },
        aviso: (t) => toast.error(t),
        error: setError,
        gano: () => setGano(true),
        refrescar: atras.quedoViejo,
        cerrar: () => onOpenChange(false),
      }),
    );
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={cerrar ? <Lock /> : <CalendarCheck />}
      titulo={cerrar ? '¿Cerrar esta clase?' : '¿Abrir solo esta clase?'}
      sinSalida={!guardando}
      boleto={
        // `c1a-bol` (c1-a.css:56-57): la hora a 30; «con …» a 15 y 2 bajo la hora (el boleto deja 3: aquí sube 1). Oculto al
        // lector: la hora ya dice «, con …».
        <div className="[&_h3]:text-[1.875rem]">
          <BoletoClase
            dia={diaDeLaClase(c.dia, ventana.hoy)}
            hora={c.time}
            coach={c.coach}
            detalle={
              <span aria-hidden className="-mt-px">
                con {c.coach.short}
              </span>
            }
          />
        </div>
      }
      apoyo={
        pie
          ? [
              // En celular parte a 272 de letra (`.c1a-pro.cel .d-hoja :is(.c-err,.b1-pie) span`, c1-a.css:92), como en «Agregar
              // una clase»; el error ya lo hace la pieza. Solo en estas hojas (decisión del usuario, 2026-12-16): `Pie` no cambia.
              <div key="abre" className="contents max-ventana:[&>p>span]:max-w-[17rem]">
                <Pie icono={<Clock aria-hidden />}>{pie}</Pie>
              </div>,
            ]
          : undefined
      }
      error={error}
      botones={
        // 20 entre los dos en tableta y computadora (`.d-hoja.c1a-h .d-seg-b`, c1-a.css:59).
        <div className="contents ventana:[&>div]:gap-5">
          <BotonesHoja
            principal={
              gano ? (
                <Button onClick={verLaClase}>Ver la clase</Button>
              ) : (
                <Button loading={guardando} onClick={guardar}>
                  {guardando ? (cerrar ? 'Cerrando…' : 'Abriendo…') : cerrar ? 'Cerrar esta clase' : 'Abrir esta clase'}
                </Button>
              )
            }
            secundario={
              guardando || error || gano ? undefined : (
                // `.c-tx.c1a-vc` (c1-a.css:58): liga de 44 de alto.
                <Button variant="link" className="min-h-11" onClick={verLaClase}>
                  Ver la clase
                </Button>
              )
            }
          />
        </div>
      }
    />
  );
}
