'use client';

import { WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { hayConexion } from '@/lib/panel/releer-con-red';
import { cn } from '@/lib/utils';

/** Un vacío o un aviso al centro: ícono, título, a lo más un renglón y a lo más un botón (spec 3; `c-tro`). */
export function Tropiezo({ icono, titulo, texto, accion, alerta, className }: { icono: React.ReactNode; titulo: string; texto?: string; accion?: React.ReactNode; alerta?: boolean; className?: string }) {
  return (
    <div role={alerta ? 'alert' : undefined} className={cn('flex flex-col items-center gap-2 px-6 py-11 text-center [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5] [&>svg]:text-em', className)}>
      {icono}
      <h2 className="font-heading text-[1.3125rem] leading-[1.2] font-normal">{titulo}</h2>
      {texto && <p className="max-w-[20rem] text-[0.9375rem] text-muted-ink">{texto}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}

/**
 * «Intentar de nuevo» sin arriesgar la pantalla: primero se ve si el servidor contesta, porque sin red Next cambia la página
 * por la del navegador. Si no contesta, el error sigue a la vista y el botón vuelve a servir.
 */
export function useReintentar(pedir: () => void): [pendiente: boolean, reintentar: () => void] {
  const [pendiente, empezar] = useTransition();
  const reintentar = () =>
    empezar(async () => {
      // Otra vez `empezar`: tras esperar, lo que sigue ya no cuenta como parte de la transición.
      if (await hayConexion()) empezar(pedir);
    });
  return [pendiente, reintentar];
}

/** «No pudimos cargar …» con «Intentar de nuevo», que vuelve a pedir la pantalla (spec 3). */
export function ErrorAlCargar({ que }: { que: 'las clases' | 'la lista' | 'la semana' }) {
  const router = useRouter();
  const [pendiente, reintentar] = useReintentar(() => router.refresh());
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo={`No pudimos cargar ${que}`}
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={reintentar}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
