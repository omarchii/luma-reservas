import { HydrationMarker } from '@/components/shell/hydration-marker';
import { PublishProvider } from '@/components/publish/publish-provider';
import { RefreshPanelSession } from '@/components/shell/refresh-session';
import { TextSizeAttr } from '@/components/shell/text-size-attr';
import { Shell } from '@/components/shell/shell';
import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { db, type DbOrTx } from '@/db';
import { user } from '@/db/schema';
import { personPhotoKey } from '@/lib/accounts/photo';
import { TEXT_SIZES, getTextSize } from '@/lib/accounts/text-size';
import { countUnread } from '@/lib/notifications/service';
import { MENU_COOKIE, menuCerradoDe } from '@/lib/panel/menu-cookie';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { getPublishView, refreshPublication } from '@/lib/publish/service';
import { requirePanelSession } from '@/lib/session';
import { medir } from '@/lib/tiempos';

/**
 * Hora en que el servidor calculó el número: así el armazón sabe que es nuevo aunque sea igual al anterior
 * (por ejemplo tras "Marcar todo como leído"). Es un componente de servidor: se ejecuta una vez por petición.
 */
function renderStamp() {
  return Date.now();
}

/** La foto que se ve de la persona (la de su cuenta o, si no, la de su ficha), para el retrato del menú. null = sin foto. */
async function portraitOf(db: DbOrTx, userId: string): Promise<string | null> {
  const [row] = await db.select({ smallKey: personPhotoKey(userId) }).from(user).where(eq(user.id, userId));
  return row?.smallKey ? getPhotoStorage().url(row.smallKey) : null;
}

// Los layouts no se vuelven a ejecutar al navegar entre páginas hermanas:
// por eso cada página también llama a requireMember(). No dependas solo de este.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  return medir('layout', () => armarLayout(children));
}

async function armarLayout(children: React.ReactNode) {
  const { real, viewed, viewAsEnded } = await requirePanelSession();
  // En "Ver como" todo el armazón (menú y avisos) es el de la persona vista.
  // De la cuenta real no se pasa nada a la pantalla.
  const member = viewed ?? real;
  // Poner al día la publicación en curso no debe tumbar el panel: si falla, se reintenta en la siguiente consulta.
  try {
    await refreshPublication(db, getPublisher());
  } catch (err) {
    console.error('No se pudo poner al día la publicación', err);
  }
  const [unread, publish, textSize, photoUrl] = await Promise.all([
    countUnread(db, member.id),
    getPublishView(db, member, getPhotoStorage(), { readOnly: !!viewed }),
    // La letra es de la persona real con sesión, también en "Ver como": es su pantalla, no la de la persona vista.
    getTextSize(db, real.id),
    portraitOf(db, member.id),
  ]);
  // Guarda deliberada: solo un valor de la lista cerrada llega a la página y a la cookie.
  const letra = TEXT_SIZES.find((s) => s === textSize) ?? 'normal';
  const at = renderStamp();
  // El menú de computadora cerrado o abierto (preferencia de este navegador): así no salta al cargar.
  const menuCerrado = menuCerradoDe((await cookies()).get(MENU_COOKIE)?.value);
  return (
    <PublishProvider initial={publish}>
      {/* Renueva la cookie de 7 días una vez por carga (getPanelSession no puede: corre en el servidor sin escribir cookies). */}
      <RefreshPanelSession />
      {/* Pone data-letra y la cookie que lee el script del layout raíz al cargar (sin salto de letra). */}
      <TextSizeAttr value={letra} />
      <Shell
        member={{ name: member.name, permissions: [...member.permissions], role: member.puestoNombre, photoUrl }}
        unread={{ n: unread, at }}
        viewAs={viewed ? { name: viewed.name } : viewAsEnded ? { ended: true } : null}
        menuCerrado={menuCerrado}
      >
        {children}
        {/* Después de la página: su efecto corre cuando ya se hidrató lo de arriba. */}
        <HydrationMarker />
      </Shell>
    </PublishProvider>
  );
}
