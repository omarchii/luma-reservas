/** Clases de la pista y de la pastilla del selector (kit .seg), compartidas por Segmented y por los filtros con enlaces. */
export const SEG_TRACK = 'inline-flex max-w-full gap-0.5 rounded-full bg-tint p-1';
export const SEG_PILL =
  'min-h-11 shrink-0 rounded-full px-4 text-base font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-(--t-fast) outline-none focus-visible:ring-2 focus-visible:ring-(--em) motion-reduce:transition-none';
export const SEG_PILL_ON = 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,.14)]';
export const SEG_PILL_OFF = 'text-muted-foreground hover:text-ink';
