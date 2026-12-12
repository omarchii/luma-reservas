import { puertaDelMuestrario } from '../datos';
import { MuestraPaquete } from './muestra';

export default async function Page() {
  await puertaDelMuestrario();
  return <MuestraPaquete />;
}
