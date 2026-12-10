'use client';

import { WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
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

/** «No pudimos cargar …» con «Intentar de nuevo», que vuelve a pedir la pantalla (spec 3). */
export function ErrorAlCargar({ que }: { que: 'las clases' | 'la lista' | 'la semana' }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo={`No pudimos cargar ${que}`}
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={() => empezar(() => router.refresh())}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
