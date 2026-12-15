import { Forma } from '@/components/panel/forma';
import { DOS_TARJETAS } from './logica';

/**
 * Cargando con la forma de lo que viene (carga3(2), p3-linea.js:165): el título y las dos tarjetas, la lista con sus
 * renglones de 64. Cada `Forma` dice «Cargando…»: solo la primera se anuncia, las otras dos van ocultas para el lector.
 */
export default function CargandoReformers() {
  return (
    <div className="cargando-tarde mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <Forma alto={44} renglones={1} className="max-w-[16rem]" />
      <div aria-hidden className={DOS_TARJETAS}>
        <Forma alto={190} renglones={1} />
        <Forma alto={64} renglones={6} />
      </div>
    </div>
  );
}
