import { EYEBROW_CLASS } from '@/components/kit/page-head';

/** Tarjeta del mosaico de Inicio (kit .card): superficie, radio --r-l y filo de 1 px. */
export const CARD = 'relative rounded-[var(--r-l)] bg-surface p-5 text-ink shadow-[0_0_0_1px_var(--line)] lg:p-6';

/** Tarjeta que se toca (kit a.card): sube un poco bajo el cursor y se encoge al presionar. */
export const CARD_TAP =
  'group transition-[transform,box-shadow] duration-[var(--t-base)] ease-[var(--e-out)] hover:-translate-y-[3px] hover:shadow-[var(--shadow-lg),0_0_0_1px_var(--line)] active:scale-[.985] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100';

/** Antetítulo de tarjeta (kit .eyebrow, el mismo de PageHead sin la raya), usado como título de la sección. */
export const EYEBROW = `font-sans ${EYEBROW_CLASS}`;

/** El orden de aparición (kit .rise con --i). */
export const order = (i: number) => ({ '--i': i }) as React.CSSProperties;
