import { redirect } from 'next/navigation';
import { permisosHref } from '@/lib/puestos/direccion';

/** `/panel/usuarios/puestos` no es una pantalla: lleva a Permisos en «Puestos». */
export default function PuestosPage() {
  redirect(permisosHref({ lado: 'puestos' }));
}
