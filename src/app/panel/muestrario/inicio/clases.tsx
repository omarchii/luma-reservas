import { VistaClases } from '../../inicio/clases-hoy';
import { VistaSemana } from '../../inicio/semana-coach';
import { DIA, JOSE, NOMBRE_LARGO, SEMANA, SEMANA_LLENA, SEMANA_VACIA, a, claseDeHoy } from './datos-clases';

/**
 * «Las clases de hoy» y «Tu semana» en lo que depende de la hora: `?estado=hoy&quien=estudio|coach&que=normal` (8:48 AM, como
 * el dibujo), `terminadas` (9:00 PM), `vacio`, `cancelada` (la de las 10:00) y `largo` (un nombre largo y la semana llena).
 * En las dos columnas del Inicio (dia.tsx), para que cada pieza mida lo mismo que ahí.
 */
export function ClasesDeMuestra({ quien, que }: { quien: 'estudio' | 'coach'; que: string | string[] | undefined }) {
  const ahora = a(que === 'terminadas' ? '21:00' : '08:48');
  const clases = DIA.filter(([, , coach]) => quien === 'estudio' || coach === JOSE).map(([hora, n, coach]) =>
    claseDeHoy(hora, n, ahora, { coach: que === 'largo' ? NOMBRE_LARGO : coach, ...(que === 'cancelada' && hora === '10:00' ? { status: 'cancelada' } : {}) }),
  );
  const comun = { quien, permisos: [], ahora };
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:grid lg:@min-[43rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[43rem]:items-start">
        <VistaClases datos={que === 'vacio' ? [] : clases} {...comun} />
        {quien === 'coach' && <VistaSemana datos={que === 'vacio' ? SEMANA_VACIA : que === 'largo' ? SEMANA_LLENA : SEMANA} {...comun} />}
      </div>
    </div>
  );
}
