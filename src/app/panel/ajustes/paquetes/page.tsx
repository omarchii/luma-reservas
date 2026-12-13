import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import type { LecturaPaquetes } from '@/lib/equipo/paquetes';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { paquetesAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { PaquetesVista } from './paquetes-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Solo en pruebas, para fotografiar sin guardar nada: `?vacio=1`, todos como si no se vendieran (el vacío con su lista);
 * `?alumnas=N`, cada paquete con N alumnas (la pregunta con una y con ninguna). Lo que se toque después va al servidor con
 * lo de verdad.
 */
function paraLaFoto(l: LecturaPaquetes, sp: Record<string, string | string[] | undefined>): LecturaPaquetes {
  const n = typeof sp.alumnas === 'string' && /^\d+$/.test(sp.alumnas) ? Number(sp.alumnas) : null;
  return { ...l, paquetes: l.paquetes.map((p) => ({ ...p, ...(sp.vacio === '1' && { aLaVenta: false }), ...(n !== null && { alumnas: n }) })) };
}

/**
 * Ajustes › Paquetes (spec 9; dibujo `paqs`, bloque 3, p7 y p8). La ven «ajustes.ver» y «paquetes.editar» (como lee la 2b);
 * cambia solo el segundo (`puedeCambiar`). Lo que se guarda sale en la app y en la web (`conLaWeb`). Solo en pruebas
 * (`existeElMuestrario`), `?fallar=paquetes` da la pantalla de error, `?lento=paquetes` tarda 5 s en leer (el «Cargando»,
 * `loading.tsx`), `?terminos=1` saca «Los Términos dicen otra cosa» aunque Textos legales aún no exista, y `?vacio=1` y
 * `?alumnas=N` (`paraLaFoto`).
 */
export default async function PaquetesPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!permisos.has('ajustes.ver') && !permisos.has('paquetes.editar')) return <NoAccess />;
  const sp = await searchParams;
  const pruebas = existeElMuestrario(process.env);
  if (pruebas && sp.lento === 'paquetes') await new Promise((listo) => setTimeout(listo, 5000));
  const r = pruebas && sp.fallar === 'paquetes' ? null : await paquetesAction();
  // El paso de los Términos sale cuando exista Ajustes › Textos legales (como en Políticas): el mismo `existe` de su renglón.
  const conTerminos = RENGLONES_AJUSTES.some((x) => x.clave === 'textos' && x.existe) || (pruebas && sp.terminos === '1');
  return (
    // 16 entre piezas en celular y 24 en computadora (libre-d.css:30, 51), con el ancho de sus hermanas.
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Paquetes" className="rise" />
      {r?.ok ? <PaquetesVista lectura={pruebas ? paraLaFoto(r.data, sp) : r.data} conTerminos={conTerminos} /> : <NoSeCargo />}
    </div>
  );
}
