'use client';

import { Download } from 'lucide-react';
import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { toast } from 'sonner';
import { Aro } from '@/components/publish/spinner';
import { usePermisosDelPanel } from '@/components/shell/permisos-del-panel';
import { botonDeBajar, type BotonDeBajar, type ParteDeReportes } from '@/lib/panel/reportes/acceso';
import { SE_BAJO, enElAviso, type NoSeBajo } from '@/lib/panel/reportes/bajar-excel';
import { seleccionDePeriodo } from '@/lib/panel/reportes/direccion';
import type { CuerpoDeBajar } from '@/lib/reportes/bajar';
import { cn } from '@/lib/utils';
import { useEsperaDePeriodo, yaTarda, type FaseDeEspera } from './espera';
import { useBajar } from './use-bajar';

/* «Bajar a Excel», a la derecha de la cabeza de cada parte (dibujo de Reportes, punto 9; `baja`, rep-r.js; `r-baja`, rep-r.css). */

const TEXTO = 'Bajar a Excel';
/** `n-lg`, rep-base.css. */
const LETRA = 'inline-flex min-h-11 items-center gap-2 rounded-md text-[0.875rem] font-medium outline-none';
const Dentro = ({ children }: { children: string }) => (
  <>
    <Download aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
    {children}
  </>
);

/** Con «Ver como» sale apagado y dice por qué. */
export function BotonDeCabeza({ apagado = false, className, children, ...props }: Omit<ComponentProps<'button'>, 'children'> & { apagado?: boolean; children: string }) {
  return (
    <button
      type="button"
      {...props}
      disabled={apagado || props.disabled}
      title={apagado ? 'Con «Ver como» no se baja nada' : undefined}
      className={cn(LETRA, 'transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed motion-reduce:transition-none lg:not-disabled:hover:text-em', apagado && 'opacity-50', className)}
    >
      <Dentro>{children}</Dentro>
    </button>
  );
}

let ultimoAviso: string | number | undefined;
/** El aviso de arriba. Empezar otra vez quita el de antes. */
export function avisarDeBajar(r: { tipo: 'listo' } | NoSeBajo | null, duration?: number) {
  if (ultimoAviso !== undefined) toast.dismiss(ultimoAviso); // sin decir cuál, los quita todos
  ultimoAviso = r ? (r.tipo === 'listo' ? toast.success(SE_BAJO, { duration }) : toast.error(<span role="alert">{enElAviso(r)}</span>, { duration })) : undefined;
}

type Props = {
  boton: BotonDeBajar;
  /** false: no hay nada que bajar y no sale; lo que ya se estaba preparando sigue. */
  hay?: boolean;
  /** Solo el muestrario: preparando. */
  inicial?: 'preparando';
};

function Bajar({ boton, hay = true, inicial, cuerpo, espera = null }: Props & { cuerpo: CuerpoDeBajar; espera?: FaseDeEspera | null }) {
  const { preparando: enCamino, bajar } = useBajar();
  const preparando = enCamino || inicial === 'preparando';
  // El botón se cambia por la rueda y vuelve: el foco va con ellos, si la persona no lo movió.
  const caja = useRef<HTMLElement | null>(null);
  const tenia = useRef(false);
  useLayoutEffect(() => {
    if (tenia.current && document.activeElement === document.body) caja.current?.focus({ preventScroll: true });
    if (!preparando) tenia.current = false;
  }, [preparando]);

  if (boton === 'no') return null;
  if (preparando) {
    return (
      <span ref={(el) => void (caja.current = el)} role="status" tabIndex={-1} className={cn(LETRA, 'text-muted-ink')}>
        <Aro className="text-em" />
        Preparando…
      </span>
    );
  }
  if (!hay) return null;
  return (
    <BotonDeCabeza
      ref={(el) => void (caja.current = el)}
      apagado={boton === 'apagado'}
      disabled={espera !== null}
      className={cn(boton === 'baja' && yaTarda(espera) && 'se-atenua')}
      onClick={async (e) => {
        tenia.current = document.activeElement === e.currentTarget;
        avisarDeBajar(null);
        const r = await bajar(cuerpo);
        if (r) avisarDeBajar(r);
      }}
    >
      {TEXTO}
    </BotonDeCabeza>
  );
}

/** En Alumnas: de hoy, sin periodo. */
export const BajarAlumnas = (p: Props) => <Bajar {...p} cuerpo={{ archivo: 'alumnas' }} />;

/** En Clases y Paquetes, dentro de `EsperaDePeriodo`: el periodo que se ve. Mientras se espera otro, no se toca. */
export function BajarDelPeriodo({ archivo, ...p }: Props & { archivo: 'clases' | 'paquetes' }) {
  const { periodo, fase } = useEsperaDePeriodo();
  return <Bajar {...p} cuerpo={{ archivo, periodo: seleccionDePeriodo(periodo) }} espera={fase} />;
}

const useBotonAlCargar = (parte: ParteDeReportes | 'todo') => {
  const { permisos, verComo } = usePermisosDelPanel();
  return botonDeBajar(parte, permisos, verComo);
};

/** Mientras llega la parte (`loading.tsx`): el botón en su lugar, que todavía no se toca (`cargando`, rep-r-3.js). */
export function BajarCargando({ parte }: { parte: ParteDeReportes }) {
  const boton = useBotonAlCargar(parte);
  return boton === 'no' ? null : (
    <span className={cn(LETRA, boton === 'apagado' && 'opacity-50')}>
      <Dentro>{TEXTO}</Dentro>
    </span>
  );
}

/** En la portada, mientras carga no sale (dibujo), pero se le guarda su alto: la cabeza no brinca cuando llega. */
export const LugarDeBajarTodo = () => (useBotonAlCargar('todo') === 'no' ? null : <span aria-hidden className="h-11" />);
