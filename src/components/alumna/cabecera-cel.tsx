import { CampanaCel, CerrarAvisos } from '@/components/alumna/avisos/campana';
import { Marca } from '@/components/alumna/marca';

/**
 * Arriba de Reservar, Mis clases, Paquetes y Cuenta en celular (`.cab` + `campCelTodas` del diseño): LÜMA, lo que traiga
 * la página (el filtro de coach en Reservar) y la campana a la derecha. En Tus avisos, la ✕ en su lugar.
 */
export function CabeceraCel({ children, cerrar = false }: { children?: React.ReactNode; cerrar?: boolean }) {
  // `.cab`: la campana a 16 px de arriba y lo de abajo a 24 de ella. La columna arranca a 20: sube 4.
  return (
    <div className="-mt-1 flex min-h-11 items-center gap-3 lg:hidden">
      <Marca className="mr-auto" />
      {children}
      {cerrar ? <CerrarAvisos /> : <CampanaCel />}
    </div>
  );
}
