import { saludoBase } from '@/lib/equipo/inicio/saludo';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember } from '@/lib/session';
import { ErrorDelDia } from '../../inicio/error-del-dia';
import { FormaDelDia } from '../../inicio/formas';
import { ErrorDeSeccion } from '../../inicio/seccion';
import { puertaDelMuestrario } from '../datos';

/**
 * Los estados del Inicio que no salen solos: `?estado=carga` (lo que se ve mientras se lee el día), `error` (no se pudo
 * leer) y `seccion` (una sección que falló, con su «Intentar de nuevo» de verdad). El Inicio no lleva nada de prueba.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { estado } = await searchParams;
  const yo = saludoBase((await requireMember()).name, new Date());
  if (estado === 'error') return <ErrorDelDia yo={yo} />;
  if (estado === 'seccion') return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" mensaje={GENERIC_ERROR} quien="estudio" />;
  return <FormaDelDia yo={yo} />;
}
