import { Check, Eye, Globe, Info, Pencil, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import type { ProfileData } from '@/app/panel/mi-perfil/profile-data';
import { cn } from '@/lib/utils';
import { CARD, EYEBROW, order } from './estilos';

type StepState = 'done' | 'now' | 'back' | null;

const STEPS = [
  { icon: Pencil, title: 'Tú propones', text: 'Cambia tu foto o tu texto.' },
  { icon: Eye, title: 'Gerencia revisa', text: 'Antes de que salga en la página.' },
  { icon: Globe, title: 'Sale en la página', text: 'Cuando gerencia publica.' },
] as const;

/** En qué paso va su cambio, y la frase que lo explica. */
function proposalStatus(data: ProfileData): { states: [StepState, StepState, StepState]; text: string } {
  if (data.open) return { states: ['done', 'now', null], text: `Mandaste tu cambio ${data.open.when}. Gerencia lo está revisando.` };
  if (data.last?.status === 'rechazada') return { states: ['done', 'back', null], text: 'Gerencia te pidió un ajuste. Ábrelo en Mi perfil para verlo y mandarlo otra vez.' };
  if (data.approvedUnpublished) return { states: ['done', 'done', 'now'], text: 'Gerencia aprobó tu cambio. Saldrá en la página cuando se publique.' };
  return { states: [null, null, null], text: '¿Quieres cambiar algo? Propón el cambio y gerencia lo revisa antes de que salga en la página.' };
}

const DOT: Record<Exclude<StepState, null> | 'idle', string> = {
  idle: 'bg-tint text-ink',
  done: 'bg-ok text-white',
  now: 'bg-[var(--hi)] text-[var(--on-hi)] shadow-[0_0_0_4px_rgb(var(--glow)/.6)]',
  back: 'bg-warn-soft text-warn',
};
const STATE_LABEL: Record<Exclude<StepState, null>, string> = { done: 'Listo', now: 'Va aquí', back: 'Te pidieron un ajuste' };

/** Los 3 pasos de Mi perfil, en pequeño y uno debajo de otro. */
function Pasos({ states }: { states: StepState[] }) {
  return (
    <ol aria-label="Cómo llega tu cambio a la página" className="grid gap-3">
      {STEPS.map((s, i) => {
        const st = states[i];
        const Icon = st === 'done' ? Check : st === 'back' ? TriangleAlert : s.icon;
        return (
          <li key={s.title} className="grid grid-cols-[36px_1fr] items-center gap-x-3 text-base">
            <span aria-hidden className={cn('row-span-2 grid size-9 place-items-center rounded-full', DOT[st ?? 'idle'])}>
              <Icon className="size-4" />
            </span>
            <b className="self-end leading-tight font-medium text-ink">
              {s.title}
              {st && <span className="sr-only"> ({STATE_LABEL[st]})</span>}
            </b>
            <span className="self-start leading-snug text-muted-foreground">{s.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Su tarjeta y «Tu cambio» van lado a lado (7 y 5 de 12) solo si caben en el mosaico (`@container` en page.tsx); si no,
// una debajo de otra, como en la tableta. A 1024 el mosaico mide 712 con el menú abierto y 848 cerrado, y junto a la foto
// no quedaba lugar para el texto: se salía de la tarjeta y «Tu cambio» lo tapaba. La cuenta es lo que pide «Editar mi
// perfil» en un renglón junto a la foto: la foto no crece con la letra de la persona (px) y lo demás sí (rem).
const LADO_A_LADO = {
  perfil: 'lg:col-span-12 lg:@min-[calc(480px+28.5rem)]:col-span-7',
  cambio: 'lg:col-span-12 lg:@min-[calc(480px+28.5rem)]:col-span-5',
};

/** Inicio de la coach: cómo sale en la página, en qué va su cambio y el botón a Mi perfil. */
/** `index`: lugar en la entrada escalonada (kit .rise), según lo que va antes en el mosaico. */
export function MiPerfilInicio({ data, index }: { data: ProfileData | null; index: number }) {
  if (!data) {
    return (
      <section aria-labelledby="perfil-t" className={cn(CARD, 'rise flex max-w-2xl flex-col gap-2 lg:col-span-12')} style={order(index)}>
        <h2 id="perfil-t" className={EYEBROW}>
          Tu perfil
        </h2>
        <p className="font-medium">Tu cuenta todavía no está ligada a tu ficha del equipo.</p>
        <p className="text-muted-foreground">Pídele a gerencia que la ligue desde Permisos. Después podrás proponer cambios a tu presentación, tu certificación y tu foto.</p>
      </section>
    );
  }
  const card = data.publishedCard ?? data.member;
  const ticks = [
    { label: 'Foto', ok: !!card.photoUrl },
    { label: 'Certificación', ok: !!card.certification.trim() },
    { label: 'Texto de presentación', ok: !!card.bio.trim() },
  ];
  const complete = ticks.every((t) => t.ok);
  const status = proposalStatus(data);
  return (
    <>
      <section aria-labelledby="perfil-t" className={cn(CARD, 'rise grid gap-5 shadow-[var(--shadow),0_0_0_1px_var(--line)] sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center lg:gap-8 lg:p-7', LADO_A_LADO.perfil)} style={order(index)}>
        <WebTeamCard
          name={card.name}
          role={card.role}
          certification={card.certification}
          bio={card.bio}
          photoUrl={card.photoUrl}
          showBio={false}
          caption={null}
          photoAlt={data.publishedCard ? 'Tu foto que sale hoy en la página' : 'Tu foto'}
          viewport={1100}
        />
        <div className="flex flex-col items-start gap-3.5">
          {/* Escondida no sale (la web la quita al momento; revisión de coach-web, M-2). */}
          <p className={EYEBROW}>{data.publishedCard ? 'Así apareces en tu página' : data.member.visible ? 'Así saldrás en tu página' : 'Hoy no sales en la página'}</p>
          <h2 id="perfil-t" className="text-[28px] lg:text-[32px]">
            {complete ? (
              <>
                Tu perfil está <em className="hl">completo</em>.
              </>
            ) : (
              <>
                A tu perfil le <em className="hl">falta</em> algo.
              </>
            )}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {ticks.map((t) => (
              <li key={t.label} className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-full pr-3 pl-2.5 font-medium', t.ok ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn')}>
                {t.ok ? <Check className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
                {t.label}
                {!t.ok && <span className="sr-only">: falta</span>}
              </li>
            ))}
          </ul>
          <Link href="/panel/mi-perfil" className={buttonVariants()}>
            <Pencil className="size-4" aria-hidden />
            Editar mi perfil
          </Link>
        </div>
      </section>
      <section aria-labelledby="cambio-t" className={cn(CARD, 'rise flex flex-col gap-4', LADO_A_LADO.cambio)} style={order(index + 1)}>
        <h2 id="cambio-t" className={EYEBROW}>
          Tu cambio
        </h2>
        <p>{status.text}</p>
        <Pasos states={status.states} />
        <div className="mt-auto flex items-start gap-3 rounded-[var(--r-m)] bg-tint px-4 py-3.5">
          <Info className="mt-0.5 size-5 flex-none" aria-hidden />
          <p>Los horarios, la galería y los datos del estudio los lleva gerencia.</p>
        </div>
      </section>
    </>
  );
}
