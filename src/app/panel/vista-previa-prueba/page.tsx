// Página de prueba de `pnpm fidelidad` (scripts/fidelidad-vista-previa.ts): las vistas previas con lo
// publicado, a 1280 y 390 px, cada una en un contenedor que el script captura y compara con la web real.
// Solo en desarrollo: en producción no existe.
import { isHomeGallery } from '@/lib/gallery/slots';
import { notFound } from 'next/navigation';
import { WebContact } from '@/components/web-preview/contact';
import { WebGallery } from '@/components/web-preview/gallery';
import { WebHours } from '@/components/web-preview/hours';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { WEB_DESKTOP, WEB_PHONE } from '@/components/web-preview/web-scope';
import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { publicSiteFor } from '@/lib/publish/public';
import { requireMember } from '@/lib/session';

export const dynamic = 'force-dynamic';

const ANCHOS = [WEB_DESKTOP, WEB_PHONE] as const;

/**
 * Ancho de una columna del pie de la web (Footer.astro), más los 24 px por lado del margen de WebHours:
 * contenedor de 1200 px como mucho, con 24 px de margen por lado (48 px desde md); en lg cuatro columnas
 * con 32 px entre ellas, en md dos con 40 px, en teléfono una.
 */
function footerColumn(viewport: number) {
  const inner = Math.min(viewport, 1200) - (viewport >= 768 ? 96 : 48);
  const column = viewport >= 1024 ? (inner - 3 * 32) / 4 : viewport >= 768 ? (inner - 40) / 2 : inner;
  return column + 48;
}

export default async function VistaPreviaPruebaPage({ searchParams }: { searchParams: Promise<{ bio?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  await requireMember();
  const { bio } = await searchParams;
  const origin = process.env.BETTER_AUTH_URL || 'http://localhost:3000';
  // Lo mismo que entrega /api/public/site (la última publicación lista), sin pasar por la red.
  const site = await publicSiteFor(db, getPhotoStorage(), origin, null);
  if (!site) return <p>No hay publicación lista: publica una vez antes de correr la prueba.</p>;
  const first = site.equipo[0];
  const { contacto, direccion, horario } = site.estudio;
  const slots = site.galeria.filter((g) => isHomeGallery(g.slot)).map((g) => ({ slot: g.slot, alt: g.alt, photoUrl: g.photo?.small ?? null, focus: g.photo?.foco ?? null }));

  return (
    <div className="flex flex-col gap-16">
      <h1 className="font-heading text-4xl">Prueba de la vista previa</h1>
      {ANCHOS.map((ancho) => (
        <div key={ancho} className="flex flex-col items-start gap-12">
          <h2 className="font-heading text-2xl">{ancho} px</h2>
          {first && (
            // Se captura la tarjeta de adentro (.group), sin el marco del panel.
            <div data-pieza="equipo-0" data-ancho={ancho}>
              <WebTeamCard
                name={first.name}
                role={first.role}
                certification={first.certification}
                bio={first.bio}
                photoUrl={first.photo?.small ?? null}
                caption={null}
                viewport={ancho}
                showBio={bio !== 'oculta'}
                index={0}
              />
            </div>
          )}
          <div data-pieza="contacto" data-ancho={ancho} style={{ width: ancho }}>
            <WebContact contacto={contacto} direccion={direccion} horario={horario} viewport={ancho} />
          </div>
          <div data-pieza="horario" data-ancho={ancho} style={{ width: footerColumn(ancho) }}>
            <WebHours horario={horario} viewport={ancho} />
          </div>
          <div data-pieza="galeria" data-ancho={ancho} style={{ width: ancho }}>
            <WebGallery slots={slots} viewport={ancho} />
          </div>
        </div>
      ))}
    </div>
  );
}
