import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { TituloE } from '@/components/alumna/espera/piezas';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { ReciboVista } from '@/components/alumna/recibos/recibo';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { RECIBO, RECIBOS } from '@/lib/alumna/compra-textos';
import { loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { requireAlumna } from '@/lib/alumna/session';
import { reciboDeAlumna } from '@/lib/compra/recibos';

export const metadata: Metadata = { title: 'Tu recibo' };

const PAGOS = { href: '/cuenta/pagos', nombre: RECIBOS.entrada.titulo };

/**
 * El recibo de una compra (T5, P3; spec 3b §8). El de otra alumna, o uno que no existe: 404. Uno rehecho para ella misma
 * lleva al nuevo, que dice a cuál reemplaza (DIBUJO-p, punto 11). Hijo de Pagos y recibos, con la ✕.
 */
export default async function ReciboPage({ params }: { params: Promise<{ venta: string }> }) {
  const [{ venta }, alumna] = await Promise.all([params, requireAlumna()]);
  // Un id que no es uuid no es de nadie: 404 sin preguntar a la base.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(venta)) notFound();
  const r = await reciboDeAlumna(db, alumna.id, venta);
  if (!r) notFound();
  if (r.estado === 'cancelado' && r.sustituidoPor) redirect(`/cuenta/pagos/${r.sustituidoPor}`);
  // «Pedir factura»: el WhatsApp de Datos del estudio (el de Escríbenos, D5) con el mensaje ya escrito, su nombre y el folio
  // (como `cuenta/datos/cargar.ts`; ELECCIONES-COMPRA, renglón 152).
  const { whatsapp } = await loadStudioContact(db);
  const nombre = [alumna.name, alumna.lastName].filter(Boolean).join(' ');
  const factura = whatsapp && r.snapshot ? whatsappLink(whatsapp.digits, RECIBO.facturaMensaje(nombre, r.snapshot.folio)) : null;
  return (
    <AppColumns>
      <div data-recibo className="flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[560px] lg:gap-6">
        <CuentaCabeza et={RECIBO.etiqueta} titulo={<TituloE t={RECIBO.titulo} />} regresa={PAGOS} migaMedia={PAGOS} />
        <ReciboVista r={r} factura={factura} />
      </div>
    </AppColumns>
  );
}
