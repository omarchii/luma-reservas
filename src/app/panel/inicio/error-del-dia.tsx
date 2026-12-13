import type { SaludoBase } from '@/lib/equipo/inicio/saludo';
import { NoSeCargo } from '../ajustes/no-se-cargo';
import { SaludoSolo } from './formas';

/** No se pudo leer lo del día: el saludo y el error de página, en el lugar de todo lo demás (`INI_ERR`, libre-d.js:305). */
export function ErrorDelDia({ yo }: { yo: SaludoBase }) {
  return (
    <div className="flex flex-col gap-3 lg:gap-6">
      <SaludoSolo yo={yo} />
      <NoSeCargo titulo="No pudimos cargar tu día" />
    </div>
  );
}
