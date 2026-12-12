import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { studioDate } from '@/lib/booking/time';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { politicasAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { PoliticasVista } from './politicas-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Ajustes › Políticas (spec 9; dibujo `pol`, bloque 3, p9 y p10). La ve quien tiene «ajustes.ver» o «politicas.editar»
 * (como lee la 2b); la cambia solo quien tiene el segundo (`puedeCambiar`). La lectura pasa por su acción
 * (`runEquipoRead`: «Ver como» incluido). Solo en pruebas (`existeElMuestrario`), `?fallar=politicas` da la pantalla de error
 * y `?lento=politicas` tarda 5 s en leer, para fotografiar el «Cargando» (`loading.tsx`); `?terminos=1` saca la hoja de
 * los Términos aunque Textos legales aún no exista.
 */
export default async function PoliticasPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!permisos.has('ajustes.ver') && !permisos.has('politicas.editar')) return <NoAccess />;
  const sp = await searchParams;
  const pruebas = existeElMuestrario(process.env);
  if (pruebas && sp.lento === 'politicas') await new Promise((listo) => setTimeout(listo, 5000));
  const r = pruebas && sp.fallar === 'politicas' ? null : await politicasAction();
  // «Los Términos dicen otra cosa» sale cuando exista Ajustes › Textos legales (decisión del usuario, 2026-12-11): el
  // mismo `existe` de su renglón. Solo en pruebas, `?terminos=1` la saca antes, para probarla y fotografiarla.
  const conTerminos = RENGLONES_AJUSTES.some((x) => x.clave === 'textos' && x.existe) || (pruebas && sp.terminos === '1');
  return (
    // 16 entre piezas en celular y 24 en computadora (libre-d.css:30, 51).
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Políticas" className="rise" />
      {r?.ok ? <PoliticasVista lectura={r.data} hoy={studioDate(new Date())} conTerminos={conTerminos} /> : <NoSeCargo />}
    </div>
  );
}
