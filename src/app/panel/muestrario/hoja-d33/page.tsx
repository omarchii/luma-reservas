import { puertaDelMuestrario } from '../datos';
import { MuestraHoja } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { abierta } = await searchParams;
  return <MuestraHoja abierta={abierta === 'hoja' || abierta === 'hoja-error' ? abierta : null} />;
}
