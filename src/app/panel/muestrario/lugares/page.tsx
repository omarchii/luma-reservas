import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { MuestraLugares } from './muestra';

export default async function Page() {
  await puertaDelMuestrario();
  const { clase } = await claseDeMuestra();
  return <MuestraLugares clase={clase} />;
}
