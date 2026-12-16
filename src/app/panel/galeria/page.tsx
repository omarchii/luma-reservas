import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { listGallery } from '@/lib/gallery/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { GalleryEditor } from './gallery-editor';

export default async function GaleriaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'galeria.editar')) return <NoAccess />;
  const slots = await listGallery(db, getPhotoStorage());
  return (
    <AnchoPagina>
      <GalleryEditor
        cabeza={
          <>
            <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Tu galería" />
            {/* El dibujo pinta la nota dentro de `<section class="d-tj b3-tj">` (p5-cuentas.js:170): tarjeta blanca de 8 por 20 y 10 por 24 en computadora (p3-linea.css:41-42); sin nota, nada. */}
            <div className="rounded-card bg-surface px-5 py-2 shadow-card empty:hidden lg:px-6 lg:py-2.5">
              <UnpublishedNote canEdit={can(member, 'galeria.editar')} area="galeria" />
            </div>
          </>
        }
        slots={slots.map((s) => ({
          slot: s.slot,
          label: s.label,
          page: s.page,
          aspect: s.aspect,
          minWidth: s.minWidth,
          square: s.square,
          purpose: s.purpose,
          photoId: s.photoId,
          photoUrl: s.photo?.small ?? null,
          focus: s.photo?.focus ?? null,
          photoSources: s.photo ? { large: s.photo.large, original: s.photo.original, crop: s.photo.crop } : null,
          alt: s.alt,
          version: s.version,
        }))}
      />
    </AnchoPagina>
  );
}
