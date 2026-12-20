import type { Metadata } from 'next';
import { TituloE } from '@/components/alumna/espera/piezas';
import { RecibosCabeza } from '@/components/alumna/recibos/cabeza';
import { RecibosLista } from '@/components/alumna/recibos/lista';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { RECIBOS } from '@/lib/alumna/compra-textos';
import { requireAlumna } from '@/lib/alumna/session';
import { recibosDeAlumna } from '@/lib/compra/recibos';

export const metadata: Metadata = { title: RECIBOS.entrada.titulo };

/**
 * Pagos y recibos (T5, P2; spec 3b §8): sus compras con recibo, la más nueva arriba, y la que se está confirmando hasta
 * arriba y aparte. Hija de Tu cuenta, con la ✕. En computadora, la columna de 820 al centro (`.gp-col`).
 */
export default async function PagosPage() {
  const alumna = await requireAlumna();
  const recibos = await recibosDeAlumna(db, alumna.id, new Date());
  return (
    <AppColumns>
      <div data-pagos className="flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[820px] lg:gap-6">
        <RecibosCabeza et={RECIBOS.etiqueta} titulo={<TituloE t={RECIBOS.titulo} />} regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
        <RecibosLista recibos={recibos} />
      </div>
    </AppColumns>
  );
}
