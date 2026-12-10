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
import { puertaDelMuestrario } from '../datos';

/**
 * Los estados del Inicio que no salen solos: `?estado=carga` (lo que se ve mientras se lee el día), `error` (no se pudo
 * leer), `seccion` (una sección que falló, con su «Intentar de nuevo» de verdad) y `aldia` («Nada te espera», y «Hacer algo»
 * con todos los círculos de esa persona, también los que esperan su pantalla). El Inicio no lleva nada de prueba.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { estado } = await searchParams;
  const member = await requireMember();
  const now = new Date();
  const yo = saludoBase(member.name, now);
  if (estado === 'error') return <ErrorDelDia yo={yo} />;
  if (estado === 'seccion') return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" mensaje={GENERIC_ERROR} quien="estudio" />;
  if (estado === 'aldia') {
    const hoy = studioDate(now);
    const circulos = circulosDe({ permisos: member.permissions, destinos: { clases: true, alumnas: true, alta: true }, conFicha: true, hoy, sigue: { id: '0', localDate: hoy } });
    return (
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_23.25rem] lg:items-start lg:gap-6">
        <TeEsperan datos={[]} quien="estudio" ahora={now} />
        <HacerAlgo circulos={circulos} hoy={hoy} dias={[hoy]} permisos={[...member.permissions]} />
      </div>
    );
  }
  return <FormaDelDia yo={yo} />;
}
