import Link from 'next/link';
import { puertaDelMuestrario } from './datos';

const PIEZAS: [string, string][] = [
  ['hoja-d33', 'La hoja D-33'],
  ['boleto', 'El boleto'],
  ['lugares', 'La figura de lugares'],
  ['buscar', 'Buscar una alumna'],
  ['hija', 'La hija abierta'],
  ['alumna', 'La alumna desde la clase'],
  ['reservar', 'Reservar por una alumna'],
  ['entradas', 'Las entradas de Alumnas, de prueba'],
  ['inicio', 'El Inicio: cargando'],
  ['reportes', 'Reportes: cada estado del dibujo'],
  ['su-puesto', '«Su puesto», en la cuenta de una persona'],
  ['sacar-reformer', '«¿Sacar de uso el reformer 4?»'],
  // Alumnas 16: las cuatro piezas de Alumnas. «precio» (tarea 4) no lleva liga: es solo de pruebas.
  ['paquete', 'Elegir el paquete'],
  ['como-paga', '¿Cómo paga?'],
  ['llego', 'Llegó sin reserva'],
  ['vender-y-reservar', 'Vender y reservar'],
];

/** El índice del muestrario de las piezas comunes de Hoy y Clases. Solo en pruebas. */
export default async function Page() {
  await puertaDelMuestrario();
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">Muestrario de las piezas</h1>
      <ul className="flex flex-col gap-2">
        {PIEZAS.map(([ruta, nombre]) => (
          <li key={ruta}>
            <Link href={`/panel/muestrario/${ruta}`} className="underline underline-offset-4">
              {nombre}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
