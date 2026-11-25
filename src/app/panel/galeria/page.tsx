import { PageHead } from '@/components/kit/page-head';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { SEED_GALLERY } from '@/lib/content/seed-data';
import { listGallery } from '@/lib/gallery/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { GalleryEditor } from './gallery-editor';

// La sugerencia de descripción: la que tenía la web para ese espacio.
const FALLBACK_SUGGESTION = 'Reformers frente a los arcos del estudio';

export default async function GaleriaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'galeria.editar')) return <NoAccess />;
  const slots = await listGallery(db, getPhotoStorage());
  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-6 pb-8">
      <PageHead eyebrow="Tu página" title="Tu" highlight="galería" description="Las fotos de tu página, acomodadas como se ven. Las del equipo se cambian en Equipo." />
      <div className="empty:hidden">
        <UnpublishedNote canEdit={can(member, 'galeria.editar')} area="galeria" />
      </div>
      <GalleryEditor
        slots={slots.map((s) => ({
          slot: s.slot,
          label: s.label,
          page: s.page,
          aspect: s.aspect,
          mobile: s.mobile,
          minWidth: s.minWidth,
          purpose: s.purpose,
          photoId: s.photoId,
          photoUrl: s.photo?.small ?? null,
          mobileUrl: s.photo?.mobile?.url ?? null,
          photoSources: s.photo ? { large: s.photo.large, original: s.photo.original, crop: s.photo.crop, mobile: s.photo.mobile } : null,
          alt: s.alt,
          version: s.version,
          suggestion: SEED_GALLERY.find((g) => g.slot === s.slot)?.alt ?? FALLBACK_SUGGESTION,
        }))}
      />
    </div>
  );
}
