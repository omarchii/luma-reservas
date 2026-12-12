import { claseAction } from '@/app/panel/clases/actions';
import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { MuestraVenderYReservar } from './muestra';

/**
 * «Vender y reservar» y «Es una alumna nueva» dentro de reservar, en el muestrario (tarea 14), con las entradas de verdad y
 * sin tocar el registro (`ENTRADAS_ALUMNAS`, tarea 15). Ninguna prueba aprieta el último botón de vender. Las pruebas pasan
 * su clase (`?clase=`, una que todavía se puede reservar: I2), para que reservar a una alumna sin clases diga «no le quedan
 * clases» y no «Esta clase ya empezó.»; sin `?clase=`, la de la semilla.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { abierta, clase: pedida } = await searchParams;
  const muestra = await claseDeMuestra();
  // Una que no se puede leer es un error de la prueba: no se rodea.
  const r = typeof pedida === 'string' ? await claseAction(pedida) : null;
  if (r && !r.ok) throw new Error(r.message);
  const clase = r?.ok ? r.data : muestra.clase;
  return <MuestraVenderYReservar dia={clase?.localDate ?? muestra.dia} clase={clase} permisos={muestra.permisos} abierta={abierta === 'reservar'} />;
}
