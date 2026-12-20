'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/lib/use-desktop';
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from './no-puede';

/** La clase ya no existe: «Esa clase ya no está en el horario», sin el renglón de la clase (lectura 28). */
const t = noPuedeTexto({ razon: 'quito', time: '00:00', mine: null, abreEl: null });

export function ClaseNoEstaRail() {
  // En computadora, al abrir, el foco va al título (como `LugarRail`).
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <div className="flex flex-col gap-4">
      {/* La cabecera de siempre de «Tu reserva» (la de `LugarRail`): «Cerrar» regresa al horario. */}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Tu reserva</p>
        <Link href="/" className={aTextLink}>
          <span>Cerrar</span>
        </Link>
      </div>
      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        <NoPuedeIcono t={t} />
        <h2 ref={titulo} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 outline-none">{t.titulo}</h2>
        <p className="text-(--a-txt2) [text-wrap:balance]">
          <NoPuedeLead t={t} />
        </p>
        <NoPuedeBoton t={t} horario="/" />
      </div>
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
