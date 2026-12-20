import { puertaDelMuestrario } from '../datos';
import { ESTADOS_SALON, HOJAS_SALON, type EstadoSalon } from './datos';
import { MuestraSalonPago } from './muestra';

/**
 * H8 con la escena del dibujo (`p16sal`): `?est=libre` (por omisión), `ultimo`, `sin` o `solo` (sin reservas, solo el
 * apartado). Con `?hoja=cancelar` o `mover`, la hoja de cancelar o de mover esa clase abierta encima, con el lugar en pago entre
 * lo afectado (T7). Solo en pruebas.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { est, hoja } = await searchParams;
  const estado: EstadoSalon = ESTADOS_SALON.find((e) => e === est) ?? 'libre';
  return <MuestraSalonPago estado={estado} hoja={HOJAS_SALON.find((h) => h === hoja) ?? null} />;
}
