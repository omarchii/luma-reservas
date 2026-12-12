import { resumenDelDia, saludoBase } from '@/lib/equipo/inicio/saludo';
import { ClasesHoy } from '../../inicio/clases-hoy';
import { Saludo } from '../../inicio/saludo';
import { VistaSemana } from '../../inicio/semana-coach';
import { DIA, JOSE, NOMBRE_LARGO, SEMANA, SEMANA_LLENA, SEMANA_VACIA, a, claseDeHoy } from './datos-clases';

/**
 * «Las clases de hoy» y «Tu semana» en lo que depende de la hora: `?estado=hoy&quien=estudio|coach&que=normal` (8:48 AM, como
 * el dibujo), `terminadas` (9:00 PM), `sin-lista` (9:00 PM y nadie ha pasado lista), `vacio`, `cancelada` (la de las 10:00), `tarde` (11:00 AM, con la tarde cancelada), `cerrado`
 * (todo cancelado) y `largo` (un nombre largo y la semana llena).
 * Con la foto y en las dos columnas del Inicio (dia.tsx): cada pieza mide lo mismo que ahí y se ve que las frases digan lo mismo.
 */
export function ClasesDeMuestra({ quien, que }: { quien: 'estudio' | 'coach'; que: string | string[] | undefined }) {
  const ahora = a(que === 'terminadas' || que === 'sin-lista' ? '21:00' : que === 'tarde' ? '11:00' : '08:48');
  const cancelada = (hora: string) => que === 'cerrado' || (que === 'cancelada' && hora === '10:00') || (que === 'tarde' && hora >= '12:00');
  const clases = DIA.filter(([, , coach]) => quien === 'estudio' || coach === JOSE).map(([hora, n, coach]) =>
    claseDeHoy(hora, n, ahora, { coach: que === 'largo' ? NOMBRE_LARGO : coach, sinMarcar: que === 'sin-lista' ? n : 0, status: cancelada(hora) ? 'cancelada' : 'programada' }),
  );
  const deHoy = que === 'vacio' ? [] : clases;
  // Como la lectura: la semana no cuenta las canceladas.
  const semana = SEMANA.map((d) => (d.hoy ? { ...d, manana: clases.filter((c) => c.status === 'programada').length } : d));
  const comun = { quien, permisos: [], ahora };
  return (
    <div className="@container flex flex-col gap-3 lg:gap-6">
      <Saludo saludo={{ ...saludoBase(quien === 'coach' ? 'José' : 'Ximena', ahora), quien, dia: resumenDelDia(deHoy, ahora) }} />
      <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:grid lg:@min-[43rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[43rem]:items-start">
        {/* Sin el reloj del Inicio: la hora es la del dibujo. */}
        <ClasesHoy datos={deHoy} {...comun} />
        {quien === 'coach' && <VistaSemana datos={que === 'vacio' ? SEMANA_VACIA : que === 'largo' ? SEMANA_LLENA : semana} {...comun} />}
      </div>
    </div>
  );
}
