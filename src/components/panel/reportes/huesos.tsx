import { Hueso } from '@/components/panel/forma';
import { COLUMNAS, TarjetaReporte } from './tarjeta';

const barras = (n: number) => Array.from({ length: n }, (_, i) => <Hueso key={i} alto={44} />);

/** Cargando una parte de Reportes: los huesos con la forma de lo que viene, bajo su cabeza de verdad (`cargando`, rep-r-3.js). */
export function HuesosDeReporte() {
  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="-my-3 text-[0.8125rem] leading-[1.4] text-muted-ink">
        Cargando los reportes…
      </p>
      <div aria-hidden className="flex flex-col gap-5">
        <TarjetaReporte className="gap-3">
          <Hueso alto={14} ancho="30%" />
          <Hueso alto={64} />
        </TarjetaReporte>
        <div className={COLUMNAS}>
          <div>
            <TarjetaReporte className="gap-3">
              <Hueso alto={20} ancho="40%" />
              {barras(5)}
            </TarjetaReporte>
          </div>
          <div>
            <TarjetaReporte className="gap-3">
              <Hueso alto={20} ancho="40%" />
              {barras(3)}
            </TarjetaReporte>
          </div>
        </div>
      </div>
    </div>
  );
}
