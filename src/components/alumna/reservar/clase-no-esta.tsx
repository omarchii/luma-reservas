'use client';

import { useRouter } from 'next/navigation';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from './no-puede';

/** La clase ya no existe: «Esa clase ya no está en el horario», sin el renglón de la clase (lectura 28). */
const t = noPuedeTexto({ razon: 'quito', time: '00:00', mine: null, abreEl: null });

export function ClaseNoEstaRail() {
  return (
    <div className="flex flex-col items-center gap-4 pt-2 text-center">
      <NoPuedeIcono t={t} />
      <h2 className="font-heading text-xl leading-6">{t.titulo}</h2>
      <p className="text-(--a-txt2) [text-wrap:balance]">
        <NoPuedeLead t={t} />
      </p>
      <NoPuedeBoton t={t} horario="/" />
    </div>
  );
}

export function ClaseNoEstaHoja() {
  const desktop = useDesktop();
  const router = useRouter();
  return (
    <ASheet open={desktop === false} onClose={() => router.push('/')}>
      <ASheetHeader compact center icon={<NoPuedeIcono t={t} />} title={t.titulo} lead={<NoPuedeLead t={t} />} />
      <div className="pt-3">
        <NoPuedeBoton t={t} horario="/" />
      </div>
    </ASheet>
  );
}
