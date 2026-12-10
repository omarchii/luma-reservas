'use client';

import { WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { EmptyState } from '@/components/kit/empty-state';
import { Button } from '@/components/ui/button';

/** «No se pudo cargar» con «Intentar de nuevo», que vuelve a pedir la pantalla (spec 3; `nocarga3`, p3-linea.js:52). */
export function NoSeCargo() {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  return (
    <div role="alert">
      <EmptyState
        sinArco
        icon={<WifiOff />}
        title="No se pudo cargar"
        action={
          <Button variant="secondary" loading={pendiente} onClick={() => empezar(() => router.refresh())}>
            Intentar de nuevo
          </Button>
        }
      >
        <p>Revisa tu internet y vuelve a intentar.</p>
      </EmptyState>
    </div>
  );
}
