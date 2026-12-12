import { claseAction } from '@/app/panel/clases/actions';
import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { MuestraLlego } from './muestra';

/**
 * «Llegó sin reserva» en el muestrario (tarea 13). Usa las acciones de verdad; ninguna prueba aprieta el último botón (lo
 * que se guarda se prueba dentro de Clases, tarea 15). Las pruebas pasan su clase (`?clase=`: de hoy, ya empezada y con los
 * 5 libres), para que `llegada` y el renglón del aviso no dependan de qué clase toque.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { abierta, clase: pedida } = await searchParams;
  // La de las pruebas (`?clase=`), o la de la semilla. Una que no se puede leer es un error de la prueba, no se rodea.
  const r = typeof pedida === 'string' ? await claseAction(pedida) : null;
  if (r && !r.ok) throw new Error(r.message);
  const clase = r?.ok ? r.data : (await claseDeMuestra()).clase;
  return <MuestraLlego clase={clase} abierta={abierta === 'llego'} />;
}
