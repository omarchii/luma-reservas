/** Tarjeta del mosaico de Inicio (kit .card): superficie, radio --r-l y filo de 1 px. */
export const CARD = 'relative rounded-[var(--r-l)] bg-surface p-5 text-ink shadow-[0_0_0_1px_var(--line)] lg:p-6';

/** Tarjeta que se toca (kit a.card): sube un poco bajo el cursor y se encoge al presionar. */
export const CARD_TAP =
  'group transition-[transform,box-shadow] duration-[var(--t-base)] ease-[var(--e-out)] hover:-translate-y-[3px] hover:shadow-[var(--shadow-lg),0_0_0_1px_var(--line)] active:scale-[.985] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100';

/** Antetítulo de tarjeta (kit .eyebrow), usado como título de la sección. */
export const EYEBROW = 'font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase';

/** El orden de aparición (kit .rise con --i). */
export const order = (i: number) => ({ '--i': i }) as React.CSSProperties;
