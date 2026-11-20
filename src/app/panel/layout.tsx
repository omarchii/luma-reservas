import { HydrationMarker } from '@/components/shell/hydration-marker';
import { PublishProvider } from '@/components/publish/publish-provider';
import { TextSizeAttr } from '@/components/shell/text-size-attr';
import { Shell } from '@/components/shell/shell';
import { eq } from 'drizzle-orm';
import { db, type DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import { TEXT_SIZES, getTextSize } from '@/lib/accounts/text-size';
import { countUnread } from '@/lib/notifications/service';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { photoViews } from '@/lib/photos/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { getPublishView, refreshPublication } from '@/lib/publish/service';
import { can, requirePanelSession } from '@/lib/session';
import { countPendingRequests } from '@/lib/team/requests';

/**
 * Hora en que el servidor calculó el número: así el armazón sabe que es nuevo aunque sea igual al anterior
 * (por ejemplo tras "Marcar todo como leído"). Es un componente de servidor: se ejecuta una vez por petición.
 */
function renderStamp() {
  return Date.now();
}

/** Foto de la ficha del equipo ligada a la cuenta, para el retrato en arco del menú. null = sin ficha o sin foto. */
async function portraitOf(db: DbOrTx, userId: string): Promise<string | null> {
  const [row] = await db.select({ photoId: teamMember.photoId }).from(teamMember).where(eq(teamMember.userId, userId));
  if (!row?.photoId) return null;
  return (await photoViews(db, getPhotoStorage(), [row.photoId])).get(row.photoId)?.small ?? null;
}

// Los layouts no se vuelven a ejecutar al navegar entre páginas hermanas:
// por eso cada página también llama a requireMember(). No dependas solo de este.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { real, viewed, viewAsEnded } = await requirePanelSession();
  // En "Ver como" todo el armazón (menú, número de solicitudes y avisos) es el de la persona vista.
  // De la cuenta real no se pasa nada a la pantalla.
  const member = viewed ?? real;
  // Poner al día la publicación en curso no debe tumbar el panel: si falla, se reintenta en la siguiente consulta.
  try {
    await refreshPublication(db, getPublisher());
  } catch (err) {
    console.error('No se pudo poner al día la publicación', err);
  }
  const [pending, unread, publish, textSize, photoUrl] = await Promise.all([
    can(member, 'perfil.aprobar') ? countPendingRequests(db, member) : 0,
    countUnread(db, member.id),
    getPublishView(db, member, getPhotoStorage(), { readOnly: !!viewed }),
    // La letra es de la persona real con sesión, también en "Ver como": es su pantalla, no la de la persona vista.
    getTextSize(db, real.id),
    portraitOf(db, member.id),
  ]);
  // Guarda deliberada: solo un valor de la lista cerrada se interpola en el script de abajo.
  const letra = TEXT_SIZES.find((s) => s === textSize) ?? 'normal';
  const at = renderStamp();
  return (
    <PublishProvider initial={publish}>
      {/* Antes de pintar, para que la letra no salte al cargar. El valor sale de una lista cerrada. */}
      <script dangerouslySetInnerHTML={{ __html: letra === 'normal' ? 'delete document.documentElement.dataset.letra' : `document.documentElement.dataset.letra = '${letra}'` }} />
      <TextSizeAttr value={letra} />
      <Shell
        member={{ name: member.name, permissions: [...member.permissions], role: member.role ? ROLE_LABELS[member.role] : null, photoUrl }} badges={{ '/panel/equipo': pending }} unread={{ n: unread, at }}
        viewAs={viewed ? { name: viewed.name } : viewAsEnded ? { ended: true } : null}
      >
        {children}
        {/* Después de la página: su efecto corre cuando ya se hidrató lo de arriba. */}
        <HydrationMarker />
      </Shell>
    </PublishProvider>
  );
}
