import { redirect } from 'next/navigation';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { PUESTO_YA_NO_EXISTE } from '@/lib/puestos/cambiar';
import { permisosHref } from '@/lib/puestos/direccion';
import { genteDePuestos, puestoPorClave } from '@/lib/puestos/leer';
import { can, requireMember } from '@/lib/session';
import { PaginaPuesto } from '../pagina-puesto';

/**
 * «Con qué empieza» un puesto (spec, «Cambiar con qué empieza» y «Un puesto agregado»). Si ya no existe (un enlace viejo
 * o una tarjeta que otra persona acaba de quitar), a «Puestos», con las tarjetas leídas de nuevo y sin error.
 * El texto de «ya no existe» llega del servidor (cambiar.ts es server-only) para compararlo con lo que conteste la acción.
 */
export default async function PuestoPage({ params }: { params: Promise<{ clave: string }> }) {
  const { clave } = await params;
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [p, gente] = await Promise.all([puestoPorClave(db, clave), genteDePuestos(db)]);
  if (!p) redirect(permisosHref({ lado: 'puestos' }));
  const suya = gente.get(clave);
  // La clave no es la marca: si el panel se relee (al volver a la pestaña, solo si cambió la publicación o se acabó la sesión) y
  // otra persona guardó, no se pierde lo escrito; la página decide si pone lo nuevo.
  return (
    <AnchoPagina>
      <PaginaPuesto
        key={p.clave}
        puesto={{ clave: p.clave, nombre: p.nombre, deSiempre: p.deSiempre, permisos: p.permisos, marca: p.marca }}
        gente={suya && { total: suya.total, personas: suya.personas.map((x) => ({ id: x.id, nombre: x.nombre })) }}
        textos={{ yaNoExiste: PUESTO_YA_NO_EXISTE }}
      />
    </AnchoPagina>
  );
}
