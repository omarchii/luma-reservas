import { PageHead } from '@/components/kit/page-head';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { db } from '@/db';
import { groupActivity } from '@/lib/activity';
import { listRecentAudit } from '@/lib/audit';
import { listGallery } from '@/lib/gallery/service';
import { greetingFor } from '@/lib/greeting';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { readAllSettings } from '@/lib/settings/service';
import { listPendingRequests } from '@/lib/team/requests';
import { listTeam } from '@/lib/team/service';
import { cn } from '@/lib/utils';
import { loadProfileData } from './mi-perfil/profile-data';
import { Actividad } from './inicio/actividad';
import { Atajos, allowedShortcuts } from './inicio/atajos';
import { MiPerfilInicio } from './inicio/mi-perfil';
import { Portada } from './inicio/portada';
import { PorRevisar, type PendingItem } from './inicio/por-revisar';
import { SeccionCard, type SectionData } from './inicio/secciones';

const DAY = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Cancun', weekday: 'long', day: 'numeric', month: 'long' });

/** "Jueves 19 de noviembre" (día de Cancún). */
function todayLabel(now: Date) {
  const p = Object.fromEntries(DAY.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.weekday.charAt(0).toUpperCase()}${p.weekday.slice(1)} ${p.day} de ${p.month}`;
}

/**
 * Inicio (diseño 02-inicio): un mosaico de 12 columnas en computadora y una columna en el teléfono, en este
 * orden: portada (cómo va la página), por revisar, las tres secciones con su dato, lo último que pasó y atajos.
 * Cada pieza sale solo si la persona la puede usar; la coach ve su perfil y en qué va su cambio.
 */
export default async function InicioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const now = new Date();
  const firstName = member.name.trim().split(/\s+/)[0];
  const storage = getPhotoStorage();

  const canPublish = can(member, 'web.publicar');
  const canReview = can(member, 'perfil.aprobar');
  const showStudio = can(member, 'estudio.ver');
  const showTeam = can(member, 'equipo.editar') || canReview;
  const showGallery = can(member, 'galeria.editar');
  const showActivity = can(member, 'cuentas.gestionar');
  const canEdit = can(member, 'estudio.editar') || can(member, 'equipo.editar') || can(member, 'galeria.editar');
  // Quien publica ya ve el estado de su página en la portada: la tarjeta de su perfil es para quien solo propone.
  const showProfile = can(member, 'perfil.proponer') && !canPublish;

  const [pending, team, settings, gallery, recent, profile] = await Promise.all([
    canReview ? listPendingRequests(db, member) : [],
    showTeam ? listTeam(db, storage) : [],
    showStudio ? readAllSettings(db) : null,
    showGallery ? listGallery(db, storage) : [],
    // Se piden 30 aunque se muestren 6: groupActivity quita "Ver como" y junta repetidos, y sin margen la tarjeta quedaría corta.
    showActivity ? listRecentAudit(db, 30) : [],
    showProfile ? loadProfileData(db, member) : null,
  ]);

  const photoOf = new Map(team.map((t) => [t.id, t.photo?.small ?? null]));
  const pendingItems: PendingItem[] = pending.map((p) => ({ id: p.id, name: p.name, changes: p.changes, updatedAt: p.updatedAt, photoUrl: photoOf.get(p.teamMemberId) ?? null }));
  const visible = team.filter((t) => t.visible);
  const sections: SectionData[] = [
    ...(showStudio ? [{ area: 'estudio' as const, phone: settings?.contacto?.value.telefono ?? '', email: settings?.contacto?.value.correo ?? '' }] : []),
    ...(showTeam
      ? [
          {
            area: 'equipo' as const,
            people: visible.map((t) => ({ id: t.id, name: t.name, photoUrl: t.photo?.small ?? null })),
            founders: visible.filter((t) => t.kind === 'fundadora').length,
            coaches: visible.filter((t) => t.kind !== 'fundadora').length,
          },
        ]
      : []),
    ...(showGallery ? [{ area: 'galeria' as const, photos: gallery.flatMap((g) => (g.photo ? [{ slot: g.slot, url: g.photo.small, focus: g.photo.focus }] : [])) }] : []),
  ];
  const days = groupActivity(
    recent.map((r) => ({ ...r, actorPhotoUrl: r.actorPhotoKey ? storage.url(r.actorPhotoKey) : null })),
    now,
  );
  const hasShortcuts = allowedShortcuts(member.permissions).length > 0;
  // Solo Mi perfil (la coach): su Inicio es su perfil y en qué va su cambio, sin la portada de publicar.
  const coachOnly = !canPublish && !canReview && sections.length === 0 && !showActivity;
  const nothing = coachOnly && !showProfile && !hasShortcuts;

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6 lg:gap-8">
      <PageHead eyebrow={todayLabel(now)} title={`${greetingFor(now)},`} highlight={firstName} titleEnd="." parte className="rise" />

      <UnpublishedNote canEdit={canEdit} />

      {nothing && <p className="text-muted-foreground">Todavía no tienes secciones. Si necesitas una, pídele acceso a gerencia.</p>}

      {/* `@container`: las tarjetas que no caben lado a lado se acomodan por el ancho del mosaico, no por el de la ventana
          (a 1024 con la letra grande, una debajo de otra). */}
      <div className="@container grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {!coachOnly && (
          <>
            {canPublish && <Portada className={canReview ? 'lg:col-span-12 lg:@min-[43rem]:col-span-8' : 'lg:col-span-12'} />}
            {canReview && <PorRevisar items={pendingItems} now={now} className={canPublish ? 'lg:col-span-12 lg:@min-[43rem]:col-span-4' : 'lg:col-span-12'} />}
            {sections.map((s, i) => (
              <SeccionCard key={s.area} data={s} index={3 + i} className={sections.length === 3 ? 'lg:col-span-12 lg:@min-[43rem]:col-span-4' : sections.length === 2 ? 'lg:col-span-12 lg:@min-[43rem]:col-span-6' : 'lg:col-span-12'} />
            ))}
          </>
        )}
        {showProfile && <MiPerfilInicio data={profile} index={coachOnly ? 1 : 3 + sections.length} />}
        {showActivity && <Actividad days={days} className={hasShortcuts ? 'lg:col-span-12 lg:@min-[43rem]:col-span-7' : 'lg:col-span-12'} />}
        {hasShortcuts && <Atajos perms={member.permissions} className={cn(showActivity ? 'lg:col-span-12 lg:@min-[43rem]:col-span-5' : 'lg:col-span-12')} />}
      </div>
    </div>
  );
}
