'use client';

import { WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { Button } from '@/components/ui/button';

/** No se pudo leer el puesto (spec 3, «Error al cargar»): el texto y «Intentar de nuevo», que vuelve a pedir la página. */
export default function ErrorDelPuesto({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  return (
    <div role="alert" className="flex flex-col items-center gap-2 py-10 text-center [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5] [&>svg]:text-em">
      <WifiOff aria-hidden />
      <h1 className="font-heading text-[1.3125rem] leading-[1.2] font-normal">No pudimos cargar este puesto</h1>
      <p className="max-w-[20rem] text-[0.9375rem] text-muted-ink">Revisa tu internet y vuelve a intentar.</p>
      <Button
        variant="secondary"
        className="mt-2"
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        Intentar de nuevo
      </Button>
    </div>
  );
}
