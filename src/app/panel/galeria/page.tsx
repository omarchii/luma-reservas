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
    <div className="mx-auto max-w-4xl">
      <h1 className="font-heading text-4xl">Galería</h1>
      <p className="mb-8 text-muted-foreground">Las 3 fotos del estudio en la página de inicio.</p>
      <div className="-mt-4 mb-8 empty:hidden">
        <UnpublishedNote canEdit={can(member, 'galeria.editar')} area="galeria" />
      </div>
      <GalleryEditor
        slots={slots.map((s) => ({ slot: s.slot, label: s.label, shape: s.shape, purpose: s.purpose, photoId: s.photoId, photoUrl: s.photo?.small ?? null, alt: s.alt, version: s.version }))}
      />
    </div>
  );
}
