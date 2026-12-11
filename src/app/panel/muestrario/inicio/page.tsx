import { saludoBase } from '@/lib/equipo/inicio/saludo';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember } from '@/lib/session';
import { ErrorDelDia } from '../../inicio/error-del-dia';
import { FormaDelDia } from '../../inicio/formas';
import { ErrorDeSeccion } from '../../inicio/seccion';
import { titulosDeClases } from '../../inicio/titulos';
import { puertaDelMuestrario } from '../datos';
import { ClasesDeMuestra } from './clases';

/**
 * Los estados del Inicio que no salen solos: `?estado=carga` (lo que se ve mientras se lee el día), `error` (no se pudo
 * leer), `seccion` (una sección que falló, con su «Intentar de nuevo» de verdad) y `clases` (otra, con un título para cada
 * ancho). El Inicio no lleva nada de prueba.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { estado, quien, que } = await searchParams;
  // Las clases de hoy y la semana de la coach, a la hora del dibujo (clases.tsx).
  if (estado === 'hoy') return <ClasesDeMuestra quien={quien === 'coach' ? 'coach' : 'estudio'} que={que} />;
  const member = await requireMember();
  const yo = saludoBase(member.name, new Date());
  if (estado === 'error') return <ErrorDelDia yo={yo} />;
  if (estado === 'seccion') return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" mensaje={GENERIC_ERROR} quien="estudio" permisos={[...member.permissions]} />;
  if (estado === 'clases') return <ErrorDeSeccion seccion="clases" {...titulosDeClases('estudio')} mensaje={GENERIC_ERROR} quien="estudio" permisos={[...member.permissions]} />;
  return <FormaDelDia yo={yo} />;
}
