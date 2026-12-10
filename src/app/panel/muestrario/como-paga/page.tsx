import { puertaDelMuestrario } from '../datos';
import { MuestraComoPaga } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { estado } = await searchParams;
  return <MuestraComoPaga solo={typeof estado === 'string' ? estado : null} />;
}
