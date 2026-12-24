// Página de prueba del conductor simulado (spec del dinero §6): hace de la página de la pasarela. Cada botón manda, por la
// ruta de acciones del simulado (C2), el aviso firmado que mandaría la pasarela real.
// Solo en desarrollo y solo con el simulado: en producción responde 404 aunque exista la variable de prueba (I9). Sin piezas
// del kit: es una herramienta de pruebas, no una pantalla del estudio. Se abre en la dirección del panel (en la de la
// alumna, `routeFor` la manda a /alumna/... y no existe). Con `?volver=` (el `volverA` del cobro, como la pasarela de verdad),
// tras pagar, rechazar el intento o vencer regresa a esa compra, solo si es de la app de la alumna (T0 de la compra).
import { notFound } from 'next/navigation';
import { db } from '@/db';
import { alumnaOrigin } from '@/lib/alumna/host';
import { MOTIVOS_RECHAZO } from '@/db/schema';
import { formatMXN } from '@/lib/formato-dinero';
import { conductorDe } from '@/lib/pagos/conductores';
import { ACCIONES_SIMULADO } from '@/lib/pagos/simulado';
import { Botones } from './botones';
import { volverDeLaPasarela } from './volver-a';
import { cargoSimulado } from './leer';

export const dynamic = 'force-dynamic';

export default async function PasarelaSimuladaPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  if (!conductorDe(db, 'simulado')) notFound();
  const { ref } = await params;
  const cargo = await cargoSimulado(db, ref);
  if (!cargo) notFound();
  const volverA = volverDeLaPasarela((await searchParams)?.volver, alumnaOrigin());

  const renglones: [string, string][] = [
    ['Referencia', cargo.ref],
    ['Tipo', cargo.kind],
    ['Monto', `${formatMXN(cargo.amountCents)} (${cargo.amountCents} centavos)`],
    ['Estado en el simulado', cargo.status],
    ['Estado del pago', cargo.estadoPago ?? '—'],
    ['Estado del reembolso', cargo.estadoReembolso ?? '—'],
  ];

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 p-6">
      <h1 className="text-2xl">Pasarela simulada</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {renglones.map(([nombre, valor]) => (
          <div key={nombre} className="contents">
            <dt>{nombre}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      <Botones refCargo={cargo.ref} acciones={ACCIONES_SIMULADO} motivos={MOTIVOS_RECHAZO} volverA={volverA} />
    </main>
  );
}
