import { HydrationMarker } from '@/components/shell/hydration-marker';
import { PublishProvider } from '@/components/publish/publish-provider';
import { Shell } from '@/components/shell/shell';
import { db } from '@/db';
import { countUnread } from '@/lib/notifications/service';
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
  const [pending, unread, publish] = await Promise.all([
    can(member, 'perfil.aprobar') ? countPendingRequests(db, member) : 0,
    countUnread(db, member.id),
    getPublishView(db, member, getPhotoStorage(), { readOnly: !!viewed }),
  ]);
  const at = renderStamp();
  return (
    <PublishProvider initial={publish}>
      <Shell member={{ name: member.name, permissions: [...member.permissions] }} badges={{ '/panel/equipo': pending }} unread={{ n: unread, at }}
        viewAs={viewed ? { name: viewed.name } : viewAsEnded ? { ended: true } : null}
      >
        {children}
        {/* Después de la página: su efecto corre cuando ya se hidrató lo de arriba. */}
        <HydrationMarker />
      </Shell>
    </PublishProvider>
  );
}
