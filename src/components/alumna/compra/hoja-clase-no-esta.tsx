'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { TituloE } from '@/components/alumna/espera/piezas';
import { horarioHref } from '@/components/alumna/horario/params';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { aTextLink } from '@/components/alumna/text-link';
import { HOJA_CLASE } from '@/lib/alumna/compra-textos';
import { cn } from '@/lib/utils';

type Motivo = 'clase_llena' | 'clase_cerrada';

/**
 * «La clase se *llenó.*» / «Ya no se puede *reservar.*» al tocar «Continuar» (`hojaB`, `.gn-b-h`): hoja en celular (tope
 * 85 %, un renglón de apoyo, baja deslizando) y ventana de 520 al centro en tableta y computadora (`ASheet` `sm`). Con ✕ y
 * sin negación (D-69): solo sale. «Comprar solo el paquete» (la misma página sin la clase) y «Ver el horario»
 * (`.btn.quieto`), 10 px entre los dos (`.gn-b-h .pie`).
 */
export function HojaClaseNoEsta({ motivo, onClose, onSoloPaquete, dia }: { motivo: Motivo | null; onClose: () => void; onSoloPaquete: () => void; dia: string | null }) {
  // Mientras baja, la hoja conserva lo que decía.
  const [ultimo, setUltimo] = useState<Motivo>(motivo ?? 'clase_llena');
  if (motivo && motivo !== ultimo) setUltimo(motivo);
  const t = HOJA_CLASE[motivo ?? ultimo];
  return (
    <ASheet open={motivo !== null} onClose={onClose}>
      <ASheetHeader title={<TituloE t={t.titulo} />} lead={t.apoyo} closeLabel={HOJA_CLASE.botones.cerrar} />
      <ASheetFooter className="items-stretch gap-2.5">
        <AButton block onClick={onSoloPaquete}>
          {HOJA_CLASE.botones.paquete}
        </AButton>
        <Link href={dia ? horarioHref(dia, null) : '/'} className={cn(aTextLink, 'self-center border border-transparent px-4 py-[13px] text-sm leading-[21px]')}>
          <span>{HOJA_CLASE.botones.horario}</span>
        </Link>
      </ASheetFooter>
    </ASheet>
  );
}
