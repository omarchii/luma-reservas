import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { cosasDeLaVista, revisadasDeLaVista } from '@/lib/panel/por-revisar/vista';
import { requirePanelSession } from '@/lib/session';
import { NoSeCargo } from '../ajustes/no-se-cargo';
import { porRevisarAction } from './actions';
import { COLUMNA_POR_REVISAR, TituloPorRevisar, VistaPorRevisar } from './vista';

/**
 * «Por revisar» (H7; spec del dinero §7; T4 del plan de las pantallas de la compra en el panel): el dinero que no se pudo
 * anotar como una venta normal. Hija del Inicio: en celular y tableta la ✕ la pone el armazón; en computadora, «Dónde
 * estás». Pide `caja.ingresos` (sin él, «sin acceso»); «Ya lo revisé», además, `caja.reembolsar`. `?ver=revisado` abre en
 * «Ya revisado». «Ver la venta» abre su recibo en otra pestaña (T8). En «Ver como» lee lo que ve la persona vista; guardar lo frena el servidor y su mensaje sale en la hoja.
 */
export default async function PorRevisarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!permisos.has('caja.ingresos')) return <NoAccess />;
  const ver = (await searchParams).ver === 'revisado' ? 'revisado' : 'porrevisar';
  const r = await porRevisarAction();
  const now = new Date();
  return (
    <AnchoPagina>
      {r.ok ? (
        <VistaPorRevisar cosas={cosasDeLaVista(r.data.cosas, now)} revisadas={revisadasDeLaVista(r.data.revisadas, now)} ver={ver} puedeRevisar={permisos.has('caja.reembolsar')} rutaDeVenta="/api/panel/recibos" />
      ) : (
        <div className={`flex flex-col gap-4 lg:gap-6 ${COLUMNA_POR_REVISAR}`}>
          <TituloPorRevisar />
          <NoSeCargo />
        </div>
      )}
    </AnchoPagina>
  );
}
