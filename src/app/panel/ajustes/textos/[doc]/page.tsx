import { notFound } from 'next/navigation';
import { PageHead } from '@/components/kit/page-head';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { textosAction } from '../../actions';
import { NoSeCargo } from '../../no-se-cargo';
import { DocumentoTexto } from './documento';

type Props = { params: Promise<{ doc: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Un documento: secciones y editor (`legal`, estados `doc` a `listo`). Migas: Ajustes › Textos legales › su nombre.
 * Por ahora solo los Términos: el Aviso de privacidad y el Permiso de salud esperan su dibujo (ELECCIONES-P3,
 * 2026-12-13) y sus direcciones dan «no encontrada»; en la lista van apagados. Solo en pruebas, `?fallar=textos` da
 * «No se pudo cargar».
 */
export default async function DocumentoPage({ params, searchParams }: Props) {
  const { doc } = await params;
  if (doc !== 'terminos') notFound();
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  if (!permisosParaLeer(sesion).has('textos.editar')) return <NoAccess />;
  const sp = await searchParams;
  const r = existeElMuestrario(process.env) && sp.fallar === 'textos' ? null : await textosAction();
  const t = r?.ok ? r.data.documentos.find((d) => d.documento === 'terminos') : undefined;
  if (r?.ok && (!t || t.documento !== 'terminos')) notFound();
  return (
    <>
      <CrumbName name="Términos y condiciones" />
      {t && t.documento === 'terminos' ? (
        <DocumentoTexto inicial={t} />
      ) : (
        // Sin dibujo (apartado): el título y «No se pudo cargar», como las otras de Ajustes.
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
          <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title="Términos y condiciones" />
          <NoSeCargo />
        </div>
      )}
    </>
  );
}
