import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { MuestraAlumna } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { clase, permisos } = await claseDeMuestra();
  return <MuestraAlumna clase={clase} permisos={permisos} abierta={(await searchParams).abierta === '1'} />;
}
