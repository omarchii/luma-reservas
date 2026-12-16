import { notFound } from 'next/navigation';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { TITULO_DOCUMENTO } from '@/lib/equipo/textos';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { DOC_DE_RUTA, esDocRuta } from '@/lib/panel/textos-ajuste';
import { requirePanelSession } from '@/lib/session';
import { textosAction } from '../../actions';
import { NoSeCargo } from '../../no-se-cargo';
import { DocumentoTexto } from './documento';
import { PermisoSalud } from './permiso-salud';

type Props = { params: Promise<{ doc: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Un texto: Términos y Aviso de privacidad (secciones y editor) o el Permiso de salud (un solo texto). Bloque 14, parte D
 * (D2, D3). Migas: Ajustes › Textos legales › su nombre. Solo en pruebas, `?fallar=textos` da «No se pudo cargar» y
 * `?lento=textos` tarda 5 s en leer, para fotografiar el cargando (`loading.tsx`).
 */
export default async function DocumentoPage({ params, searchParams }: Props) {
  const { doc } = await params;
  if (!esDocRuta(doc)) notFound();
  const documento = DOC_DE_RUTA[doc];
  const titulo = TITULO_DOCUMENTO[documento];
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  if (!permisosParaLeer(sesion).has('textos.editar')) return <NoAccess />;
  const sp = await searchParams;
  const pruebas = existeElMuestrario(process.env);
  if (pruebas && sp.lento === 'textos') await new Promise((listo) => setTimeout(listo, 5000));
  const r = pruebas && sp.fallar === 'textos' ? null : await textosAction();
  const t = r?.ok ? r.data.documentos.find((d) => d.documento === documento) : undefined;
  if (r?.ok && !t) notFound();
  return (
    <>
      <CrumbName name={titulo} />
      {t ? (
        t.documento === 'permisoSalud' ? <PermisoSalud inicial={t} /> : <DocumentoTexto inicial={t} />
      ) : (
        // `nocarga3` bajo el nombre del texto (D9): el tropiezo de siempre.
        <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
          <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title={titulo} />
          <NoSeCargo />
        </AnchoPagina>
      )}
    </>
  );
}
