import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { textosAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { ListaTextos } from './lista-textos';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Ajustes › Textos legales (spec 9; dibujo `legal`, bloque 3, estado `lista`). Leer y guardar piden «textos.editar» (solo
 * Gerencia; `rol !== 'ger'`, p3-linea.js:280). Solo en pruebas (`existeElMuestrario`), `?fallar=textos` da «No se pudo
 * cargar» y `?lento=textos` tarda 5 s en leer, para fotografiar el «Cargando» (`loading.tsx`).
 */
export default async function TextosLegalesPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  if (!permisosParaLeer(sesion).has('textos.editar')) return <NoAccess />;
  const sp = await searchParams;
  const pruebas = existeElMuestrario(process.env);
  if (pruebas && sp.lento === 'textos') await new Promise((listo) => setTimeout(listo, 5000));
  const r = pruebas && sp.fallar === 'textos' ? null : await textosAction();
  return (
    // 16 entre piezas en celular y 24 en computadora (libre-d.css:30, 51).
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Textos legales" className="rise" />
      {r?.ok ? <ListaTextos documentos={r.data.documentos} /> : <NoSeCargo />}
    </AnchoPagina>
  );
}
