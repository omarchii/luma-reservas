/* eslint-disable @next/next/no-img-element -- copias de las fotos de hoy, para comparar */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FotoCoach as FotoDeElegir } from '@/app/panel/clases/elegir';
import { Foto as FotoDelBoleto } from '@/components/panel/boleto-clase';
import { FotoDeCoach } from '@/components/panel/foto-coach';
import type { CoachView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';

const cami: CoachView = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: '/fotos/cami-sm.webp' };
const sinFoto: CoachView = { ...cami, photo: null };
const conEspacio: CoachView = { ...sinFoto, first: '  ross' };
const COACHES = [cami, sinFoto, conEspacio];
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

// ---- Antes (24bac33d) ----
// components/panel/boleto-clase.tsx:68-82
function BoletoAntes({ coach, cancelada, lista }: { coach: CoachView | null; cancelada: boolean; lista: boolean }) {
  const cls = cn(
    'grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top',
    lista
      ? 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]'
      : 'h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]',
    cancelada && 'opacity-70 grayscale',
  );
  if (coach?.photo) return <img src={coach.photo} alt="" loading="lazy" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      {coach ? <b className={cn('font-heading font-normal', lista ? 'text-[1.25rem] lg:text-base' : 'text-[1.625rem]')}>{coach.first.trim().charAt(0).toUpperCase()}</b> : null}
    </span>
  );
}
// app/panel/clases/elegir.tsx:104-112
function ElegirAntes({ coach }: { coach: CoachView }) {
  const cls = 'grid h-[4.25rem] w-[3.25rem] max-w-full shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]';
  if (coach.photo) return <img src={coach.photo} alt="" loading="lazy" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className="font-heading text-[1.625rem] font-normal">{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}
// app/panel/clases/vista-clase.tsx:196-210
const CLS_CLASE = (gris: boolean) =>
  cn(
    'grid h-[5.75rem] w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[999px_999px_0.875rem_0.875rem] bg-surface object-cover object-top lg:h-[5.125rem] lg:w-16',
    '@max-[20rem]/clase:hidden',
    gris && 'opacity-70 grayscale',
  );
const B_CLASE = 'font-heading text-[2.375rem] font-normal lg:text-[2.125rem]';
function ClaseAntes({ coach, gris }: { coach: CoachView; gris: boolean }) {
  const cls = CLS_CLASE(gris);
  if (coach.photo) return <img src={coach.photo} alt="" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className={B_CLASE}>{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}
// app/panel/clases/vista-dia.tsx:354-370 (CON_FOTO, renglón 59)
const CON_FOTO = '@max-[19rem]/dia:hidden';
const CLS_DIA = (xl: boolean | undefined, fondo: string, gris: boolean | undefined) =>
  cn(
    'grid shrink-0 place-items-center object-cover object-top',
    xl
      ? 'h-[7.75rem] w-24 self-end rounded-[999px_999px_0.875rem_0.875rem] lg:h-[6.75rem] lg:w-[5.25rem] lg:self-center'
      : 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]',
    fondo,
    gris && 'opacity-70 grayscale',
    CON_FOTO,
  );
const B_DIA = (xl: boolean | undefined) => cn('font-heading font-normal', xl ? 'text-[2.375rem] lg:text-[2.125rem]' : 'text-[1.25rem] lg:text-[1rem]');
function DiaAntes({ coach, gris, xl, fondo }: { coach: CoachView; gris?: boolean; xl?: boolean; fondo: string }) {
  const cls = CLS_DIA(xl, fondo, gris);
  if (coach.photo) return <img data-foto-coach src={coach.photo} alt="" decoding="async" className={cls} />;
  return (
    <span data-foto-coach aria-hidden className={cls}>
      <b className={B_DIA(xl)}>{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}

describe('la foto de la coach del panel, una sola pieza', () => {
  it('el boleto (también las clases del Inicio): con foto, sin foto, sin coach, en lista y cancelada', () => {
    for (const coach of [...COACHES, null])
      for (const lista of [false, true])
        for (const cancelada of [false, true]) {
          expect(html(<FotoDelBoleto coach={coach} cancelada={cancelada} lista={lista} />)).toBe(html(<BoletoAntes coach={coach} cancelada={cancelada} lista={lista} />));
        }
  });
  it('elegir coach (también mover)', () => {
    for (const coach of COACHES) expect(html(<FotoDeElegir coach={coach} />)).toBe(html(<ElegirAntes coach={coach} />));
  });
  it('la clase: como la llama vista-clase.tsx', () => {
    for (const coach of COACHES)
      for (const gris of [false, true]) {
        expect(html(<FotoDeCoach coach={coach} className={CLS_CLASE(gris)} letra={B_CLASE} />)).toBe(html(<ClaseAntes coach={coach} gris={gris} />));
      }
  });
  it('el día: como la llama vista-dia.tsx, con su marca', () => {
    for (const coach of COACHES)
      for (const xl of [false, true])
        for (const gris of [false, true])
          for (const fondo of ['bg-card', 'bg-card lg:bg-arena', 'bg-arena']) {
            expect(html(<FotoDeCoach coach={coach} className={CLS_DIA(xl, fondo, gris)} letra={B_DIA(xl)} marca />)).toBe(
              html(<DiaAntes coach={coach} xl={xl} gris={gris} fondo={fondo} />),
            );
          }
  });
  it('el HTML de hoy, escrito a mano', () => {
    expect(html(<FotoDelBoleto coach={null} cancelada={false} lista={false} />)).toContain(
      '<span aria-hidden="true" class="grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]"></span>',
    );
    expect(html(<FotoDelBoleto coach={sinFoto} cancelada lista />)).toContain(
      '<span aria-hidden="true" class="grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem] opacity-70 grayscale"><b class="font-heading font-normal text-[1.25rem] lg:text-base">C</b></span>',
    );
    expect(html(<FotoDelBoleto coach={cami} cancelada={false} lista={false} />)).toContain(
      '<img src="/fotos/cami-sm.webp" alt="" loading="lazy" decoding="async" class="grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]"/>',
    );
    expect(html(<FotoDeElegir coach={conEspacio} />)).toContain(
      '<span aria-hidden="true" class="grid h-[4.25rem] w-[3.25rem] max-w-full shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]"><b class="font-heading text-[1.625rem] font-normal">R</b></span>',
    );
    expect(html(<FotoDeCoach coach={sinFoto} className={CLS_CLASE(false)} letra={B_CLASE} />)).toContain(
      '<span aria-hidden="true" class="grid h-[5.75rem] w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[999px_999px_0.875rem_0.875rem] bg-surface object-cover object-top lg:h-[5.125rem] lg:w-16 @max-[20rem]/clase:hidden"><b class="font-heading text-[2.375rem] font-normal lg:text-[2.125rem]">C</b></span>',
    );
    expect(html(<FotoDeCoach coach={cami} className={CLS_CLASE(false)} letra={B_CLASE} />)).not.toContain('loading=');
    expect(html(<FotoDeCoach coach={sinFoto} className={CLS_DIA(false, 'bg-card', false)} letra={B_DIA(false)} marca />)).toContain(
      '<span data-foto-coach="true" aria-hidden="true" class="grid shrink-0 place-items-center object-cover object-top h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem] bg-card @max-[19rem]/dia:hidden"><b class="font-heading font-normal text-[1.25rem] lg:text-[1rem]">C</b></span>',
    );
  });
});
