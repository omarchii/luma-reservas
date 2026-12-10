import { BoletoClase } from '@/components/panel/boleto-clase';
import type { CoachView } from '@/lib/alumna/horario';

/** El boleto de la clase en sus estados y sus dos tamaños, en una columna de 500 como la hoja. */
export function MuestraBoleto({ coach: deLaClase }: { coach: CoachView | null }) {
  // En la semilla de pruebas solo una coach tiene foto y la de la clase cambia con el día: sin la suya, una de `public`.
  const coach = deLaClase && { ...deLaClase, photo: deLaClase.photo ?? '/reservas/estudio-arcos.webp' };
  const sinFoto = deLaClase && { ...deLaClase, photo: null };
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">El boleto</h1>
      <div className="flex max-w-[31.25rem] flex-col gap-4">
        <BoletoClase dia="Hoy, miércoles 9" hora="10:00" coach={coach} detalle="Quedan 2 lugares" />
        <BoletoClase dia="Hoy, miércoles 9" hora="10:00" coach={sinFoto} detalle="Quedan 2 lugares" />
        <BoletoClase hora={null} coach={null} />
        <BoletoClase dia="Mañana" hora="19:00" coach={coach} cancelada />
        <BoletoClase hora="19:00" coach={coach} cancelada textoCancelada="Pasó de las 7:00 PM a las 8:00 PM" />
        <BoletoClase tamano="lista" hora="08:00" coach={coach} detalle="Llena" />
        <BoletoClase tamano="lista" hora="08:00" coach={sinFoto} detalle="Llena" />
      </div>
    </>
  );
}
