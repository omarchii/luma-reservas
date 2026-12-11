import { studioDate } from '@/lib/booking/time';
import { saludoBase } from '@/lib/equipo/inicio/saludo';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember } from '@/lib/session';
import { circulosDe } from '../../inicio/circulos';
import { ErrorDelDia } from '../../inicio/error-del-dia';
import { FormaDelDia } from '../../inicio/formas';
import { HacerAlgo } from '../../inicio/hacer-algo';
import { ErrorDeSeccion } from '../../inicio/seccion';
import { TeEsperan } from '../../inicio/te-esperan';
import { titulosDeClases } from '../../inicio/titulos';
import { puertaDelMuestrario } from '../datos';
import { MuestraCelebrar } from './muestra-celebrar';

/**
 * Los estados del Inicio que no salen solos: `?estado=carga` (lo que se ve mientras se lee el día), `error` (no se pudo
 * leer), `seccion` (una sección que falló, con su «Intentar de nuevo» de verdad), `clases` (otra, con un título para cada
 * ancho), `te-esperan` (otra, que al leerse trae sus tarjetas) y `aldia` («Nada te espera», y «Hacer algo» con todos los
 * círculos de esa persona, también los que esperan su pantalla; con ficha y clase de hoy, solo la coach).
 * `celebrar`, `celebrar-una` y `celebrar-muchas`: «Para celebrar hoy» con datos armados (muestra-celebrar.tsx). El Inicio no
 * lleva nada de prueba.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { estado } = await searchParams;
  const member = await requireMember();
  const permisos = [...member.permissions];
  const now = new Date();
  const yo = saludoBase(member.name, now);
  if (estado === 'error') return <ErrorDelDia yo={yo} />;
  if (estado === 'seccion') return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" mensaje={GENERIC_ERROR} quien="estudio" permisos={permisos} />;
  if (estado === 'clases') return <ErrorDeSeccion seccion="clases" {...titulosDeClases('estudio')} mensaje={GENERIC_ERROR} quien="estudio" permisos={permisos} />;
  if (estado === 'te-esperan') return <ErrorDeSeccion seccion="te-esperan" titulo="Te esperan" mensaje={GENERIC_ERROR} quien="estudio" permisos={permisos} />;
  if (estado === 'aldia') {
    const hoy = studioDate(now);
    const esCoach = member.permissions.has('clases.ver_propias') && !member.permissions.has('clases.ver_todas');
    const circulos = circulosDe({ permisos: member.permissions, destinos: { clases: true, alumnas: true, alta: true }, conFicha: esCoach, hoy, sigue: esCoach ? { id: '0', localDate: hoy } : null });
    return (
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_23.25rem] lg:items-start lg:gap-6">
        <TeEsperan datos={[]} quien="estudio" permisos={permisos} ahora={now} />
        <HacerAlgo circulos={circulos} hoy={hoy} dias={[hoy]} permisos={permisos} />
      </div>
    );
  }
  if (estado === 'celebrar' || estado === 'celebrar-una' || estado === 'celebrar-muchas') {
    const cuales = estado === 'celebrar' ? 'cuatro' : estado === 'celebrar-una' ? 'una' : 'muchas';
    const quien = member.permissions.has('clases.ver_todas') ? 'estudio' : 'coach';
    return (
      <div className="@container">
        {/* Su columna, como en el Inicio (dia.tsx). */}
        <div className="lg:@min-[43rem]:mr-[24.75rem]">
          <MuestraCelebrar cuales={cuales} quien={quien} permisos={permisos} ahora={now} />
        </div>
      </div>
    );
  }
  return <FormaDelDia yo={yo} />;
}
