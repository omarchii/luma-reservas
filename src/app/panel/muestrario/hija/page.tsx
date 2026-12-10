import { puertaDelMuestrario } from '../datos';
import { MuestraHija } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  return <MuestraHija abierta={(await searchParams).abierta === '1'} />;
}
