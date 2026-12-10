import { claseDeMuestra, puertaDelMuestrario } from '../datos';
import { MuestraEntradas } from './muestra';

export default async function Page() {
  await puertaDelMuestrario();
  const { clase, permisos } = await claseDeMuestra();
  return <MuestraEntradas clase={clase} permisos={permisos} />;
}
