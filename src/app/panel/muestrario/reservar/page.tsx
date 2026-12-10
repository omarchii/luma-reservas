import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { esCaso } from './casos';
import { MuestraReservar } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { abierta } = await searchParams;
  const { dia, clase, permisos } = await claseDeMuestra();
  return <MuestraReservar dia={dia} clase={clase} permisos={permisos} abierta={esCaso(abierta) ? abierta : null} />;
}
