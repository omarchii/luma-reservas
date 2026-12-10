import { puertaDelMuestrario } from '../datos';
import { MuestraBuscar } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  return <MuestraBuscar abierta={(await searchParams).abierta === '1'} />;
}
