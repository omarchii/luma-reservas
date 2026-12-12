import { cierreDeHoy } from '@/lib/equipo/inicio/cierre';
import { resumenDelDia, saludoBase } from '@/lib/equipo/inicio/saludo';
import { ClasesHoy } from '../../inicio/clases-hoy';
import { Saludo } from '../../inicio/saludo';
import { VistaSemana } from '../../inicio/semana-coach';
import { DIA, HORAS_CIERRE, JOSE, NOMBRE_LARGO, SEMANA, SEMANA_LLENA, SEMANA_VACIA, a, claseDeHoy, diaConCierre, type CasoCierre } from './datos-clases';

/** Los casos del Inicio con algo cerrado (2B, grupos A a E), por su nombre en el muestrario. */
const CIERRES: Record<string, CasoCierre> = { manana: 'manana', tarde: 'tarde', cerrado: 'dia', desde: 'desde', canceladas: 'canceladas' };

/**
 * «Las clases de hoy» y «Tu semana» en lo que depende de la hora: `?estado=hoy&quien=estudio|coach&que=normal` (8:48 AM, como
 * el dibujo), `terminadas` (9:00 PM), `sin-lista` (9:00 PM y nadie ha pasado lista), `vacio`, `cancelada` (la de las 10:00) y
 * `largo` (un nombre largo y la semana llena). Lo cerrado (2B, ELECCIONES-P9): `manana` (A), `tarde` (B), `cerrado` (C, el día),
 * `desde` (D, el día cerrado a media mañana con la de las 8:00 ya empezada) y `canceladas` (E, una por una); con `hora=am|pm|noche`
 * (8:48 AM, 6:48 PM y 9:30 PM: `HORAS_CIERRE`; sin ella, 8:48 AM). Lo cerrado se mira con las seis, como la lectura, y a la
 * coach le llegan solo las suyas (José, la mañana).
 * Con la foto y en las dos columnas del Inicio (dia.tsx): cada pieza mide lo mismo que ahí y se ve que las frases digan lo mismo.
 */
export function ClasesDeMuestra({ quien, que, hora }: { quien: 'estudio' | 'coach'; que: string | string[] | undefined; hora: string | string[] | undefined }) {
  const caso = typeof que === 'string' ? CIERRES[que] : undefined;
  const ahora = a(
    caso ? HORAS_CIERRE[hora === 'pm' || hora === 'noche' ? hora : 'am'] : que === 'terminadas' || que === 'sin-lista' ? '21:00' : '08:48',
  );
  const todas = caso
    ? diaConCierre(caso, ahora)
    : DIA.map(([h, n, coach]) =>
        claseDeHoy(h, n, ahora, { coach: que === 'largo' ? NOMBRE_LARGO : coach, sinMarcar: que === 'sin-lista' ? n : 0, status: que === 'cancelada' && h === '10:00' ? 'cancelada' : 'programada' }),
      );
  // Las de José (la coach): por la del dibujo, también con el nombre largo puesto en todas.
  const clases = todas.filter((_, i) => quien === 'estudio' || DIA[i][2] === JOSE);
  const deHoy = que === 'vacio' ? [] : clases;
  const cierre = cierreDeHoy(todas, deHoy, ahora);
  // Como la lectura: la semana no cuenta las canceladas.
  const semana = SEMANA.map((d) => (d.hoy ? { ...d, manana: clases.filter((c) => c.status === 'programada').length } : d));
  const comun = { quien, permisos: [], ahora };
  return (
    <div className="@container flex flex-col gap-3 lg:gap-6">
      <Saludo saludo={{ ...saludoBase(quien === 'coach' ? 'José' : 'Ximena', ahora), quien, dia: resumenDelDia(deHoy, ahora, cierre) }} />
      <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:grid lg:@min-[43rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[43rem]:items-start">
        {/* Sin el reloj del Inicio: la hora es la del dibujo. */}
        <ClasesHoy datos={{ clases: deHoy, cierre }} {...comun} />
        {quien === 'coach' && <VistaSemana datos={que === 'vacio' ? SEMANA_VACIA : que === 'largo' ? SEMANA_LLENA : semana} {...comun} />}
      </div>
    </div>
  );
}
