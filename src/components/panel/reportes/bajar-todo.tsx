'use client';

import { Ban, CircleCheck, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { leerBajadas } from '@/app/panel/reportes/actions';
import { Avatar } from '@/components/kit/avatar';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import type { BotonDeBajar } from '@/lib/panel/reportes/acceso';
import { enLaHoja, type NoSeBajo } from '@/lib/panel/reportes/bajar-excel';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';
import type { Bajada } from '@/lib/reportes/bajadas';
import { useSinAtras } from '@/lib/use-sin-atras';
import { cn } from '@/lib/utils';
import { BotonDeCabeza, avisarDeBajar } from './bajar-excel';
import { ETIQUETA } from './tarjeta';
import { useBajar } from './use-bajar';

/* «Bajar todo», en la portada de Reportes (dibujo, punto 10; `hojaTodo`, rep-r-2.js; `z-trae` y `z-veces`, rep-r.css). */

const TRAE = [
  { icono: CircleCheck, titulo: 'Trae', que: 'Alumnas con su celular y su correo, paquetes, clases y reservas.' },
  { icono: Ban, titulo: 'No trae', que: 'Salud, notas, motivos ni dinero.' },
];

type Props = {
  boton: BotonDeBajar;
  /** Las últimas veces, que la portada no espera; null si no se leyeron. */
  bajadas: Promise<Bajada[] | null> | null;
  /** Solo el muestrario: abierta así. */
  inicial?: { preparando?: true; noSeBajo?: NoSeBajo };
};

export function BajarTodo({ boton, bajadas, inicial }: Props) {
  const { preparando: enCamino, bajar } = useBajar();
  const preparando = enCamino || !!inicial?.preparando;
  const [abierta, setAbierta] = useState(!!inicial);
  const [noSeBajo, setNoSeBajo] = useState<NoSeBajo | null>(inicial?.noSeBajo ?? null);
  const { veces, nueva, releer, vista } = useVeces(bajadas);
  useSinAtras(enCamino);
  if (boton === 'no') return null;

  // Mientras prepara no hay salida; al volver a abrir, sin el error de antes.
  const alCambiar = (abre: boolean) => {
    if (preparando) return;
    if (abre) {
      setNoSeBajo(null);
      if (!inicial) void releer();
    } else vista();
    setAbierta(abre);
  };
  // Con el tope o sin permiso, intentar otra vez daría lo mismo.
  const rechazado = !!noSeBajo && noSeBajo.tipo !== 'fallo';
  const bajarTodo = async () => {
    setNoSeBajo(null);
    avisarDeBajar(null);
    const r = await bajar({ archivo: 'todo' });
    if (!r) return;
    if (r.tipo !== 'listo') return setNoSeBajo(r);
    setAbierta(false);
    avisarDeBajar(r);
    void releer(true);
  };

  return (
    <>
      <BotonDeCabeza apagado={boton === 'apagado'} aria-haspopup="dialog" aria-expanded={abierta} onClick={() => alCambiar(true)}>
        Bajar todo
      </BotonDeCabeza>
      <HojaD33
        open={abierta}
        onOpenChange={alCambiar}
        icono={null}
        titulo="Bajar todo"
        centrado
        sinSalida={!preparando}
        error={noSeBajo && enLaHoja(noSeBajo)}
        botones={
          <BotonesHoja
            principal={
              <Button loading={preparando} disabled={rechazado} onClick={bajarTodo}>
                {preparando ? (
                  'Preparando…'
                ) : noSeBajo && !rechazado ? (
                  'Intentar de nuevo'
                ) : (
                  <>
                    <Download aria-hidden className="size-[1.125rem]" strokeWidth={1.8} />
                    Bajar a Excel
                  </>
                )}
              </Button>
            }
          />
        }
      >
        <ul className="rounded-card bg-surface px-5 py-2 leading-[1.35] shadow-card [&>li+li]:border-t [&>li+li]:border-line">
          {TRAE.map(({ icono: Icono, titulo, que }) => (
            <li key={titulo} className="flex gap-3 py-3">
              <Icono aria-hidden className="mt-px size-5 shrink-0 text-em" strokeWidth={1.8} />
              <span className="flex flex-col gap-px">
                <b className="font-medium">{titulo}</b>
                <span className="text-[0.875rem] text-muted-ink">{que}</span>
              </span>
            </li>
          ))}
        </ul>
        {veces.length > 0 && (
          <section aria-labelledby="las-ultimas-veces" className="flex flex-col gap-1.5 rounded-card bg-surface px-5 pt-4 pb-1.5 leading-[1.4] shadow-card">
            <h3 id="las-ultimas-veces" className={cn(ETIQUETA, 'font-sans')}>
              Las últimas veces
            </h3>
            <ul className="[&>li+li]:border-t [&>li+li]:border-line">
              {veces.map((v) => {
                // Su cuenta ya no existe: como en «Lo último» del Inicio (`groupActivity`).
                const quien = v.quien ?? 'LÜMA';
                return (
                  <li key={v.id} className={cn('flex min-h-13 items-center gap-3 py-1.5', v.id === nueva && 'se-abre')}>
                    <Avatar name={quien} src={v.foto} className="size-9 text-[0.9375rem]" />
                    <span className="flex min-w-0 flex-1 flex-col gap-px leading-[1.3]">
                      <b className="text-[0.9375rem] font-medium wrap-anywhere">{quien}</b>
                      <span className="text-[0.875rem] text-muted-ink">{v.que}</span>
                    </span>
                    <span className="text-[0.875rem] whitespace-nowrap text-muted-ink">{v.cuando}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </HojaD33>
    </>
  );
}

/**
 * Las últimas veces: las de la página y, al abrir la hoja y después de bajar, las de ahora (Atrás enseña la portada como se
 * dejó). Manda lo último que se pidió. `nueva`: la que se acaba de sumar, que entra al volver a abrir.
 */
function useVeces(bajadas: Props['bajadas']) {
  const [veces, setVeces] = useState<Bajada[]>([]);
  const [nueva, setNueva] = useState<string | null>(null);
  const pedida = useRef(0);
  const tomar = async (de: Promise<Bajada[] | null>, trasBajar = false) => {
    const esta = ++pedida.current;
    const r = await de.catch(salvoRedireccion(() => null));
    if (!r || esta !== pedida.current) return;
    if (trasBajar) setNueva(r.find((v) => !veces.some((x) => x.id === v.id))?.id ?? null);
    setVeces(r);
  };
  useEffect(() => {
    if (!bajadas) return;
    const esta = ++pedida.current;
    void bajadas.then(
      (r) => r && esta === pedida.current && setVeces(r),
      () => undefined,
    );
  }, [bajadas]);
  return { veces, nueva, releer: (trasBajar = false) => tomar(leerBajadas(), trasBajar), vista: () => setNueva(null) };
}
