import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { MuestraBoleto } from './muestra';

export default async function Page() {
  await puertaDelMuestrario();
  const { clase } = await claseDeMuestra();
  return <MuestraBoleto coach={clase?.coach ?? null} />;
}
