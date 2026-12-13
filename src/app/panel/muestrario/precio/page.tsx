import { puertaDelMuestrario } from '../datos';
import { MuestraPrecio } from './muestra';

export default async function Page() {
  await puertaDelMuestrario();
  return <MuestraPrecio />;
}
