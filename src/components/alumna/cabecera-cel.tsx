import { CampanaCel, CerrarAvisos } from '@/components/alumna/avisos/campana';
import { CABECERA_CEL } from '@/components/alumna/cerrar-hija';
import { Marca } from '@/components/alumna/marca';

/**
 * Arriba de Reservar, Mis clases, Paquetes y Cuenta en celular (`.cab` + `campCelTodas` del diseño): LÜMA, lo que traiga
 * la página (el filtro de coach en Reservar) y la campana a la derecha. En Tus avisos, la ✕ en su lugar. Las páginas
 * hijas (las de Tu cuenta, Tu camino y Todas mis clases) usan `CabeceraHija`, el mismo renglón con su ✕.
 */
export function CabeceraCel({ children, cerrar = false }: { children?: React.ReactNode; cerrar?: boolean }) {
  return (
    <div className={CABECERA_CEL}>
      {/* Se apaga mientras está el aviso de «Listo» (`data-apaga-con-aviso`, alumna.css). */}
      <Marca data-apaga-con-aviso="cel" className="mr-auto" />
      {children}
      {cerrar ? <CerrarAvisos /> : <CampanaCel />}
    </div>
  );
}
