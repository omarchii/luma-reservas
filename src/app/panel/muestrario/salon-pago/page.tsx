import { puertaDelMuestrario } from '../datos';
import { ESTADOS_SALON, type EstadoSalon } from './datos';
import { MuestraSalonPago } from './muestra';

/** H8 con la escena del dibujo (`p16sal`): `?est=libre` (por omisión), `ultimo` o `sin`. Solo en pruebas. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const est = (await searchParams).est;
  const estado: EstadoSalon = ESTADOS_SALON.find((e) => e === est) ?? 'libre';
  return <MuestraSalonPago estado={estado} />;
}
