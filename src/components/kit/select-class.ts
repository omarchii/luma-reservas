/** Flecha del kit (00-kit.html, select.input): la misma en todos los navegadores. */
const CHEVRON =
  "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23555' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")] bg-[length:20px] bg-[position:right_14px_center] bg-no-repeat";

/** La lista desplegable (`<select>` nativo) del kit: la misma caja que los campos de texto, con la flecha del kit. */
export const SELECT_CLASS = `appearance-none ${CHEVRON} h-12 w-full rounded-(--r-m) border-[1.5px] border-(--field) bg-surface pl-3 pr-11 text-base text-ink hover:border-ink focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--em)] focus-visible:outline-none disabled:cursor-not-allowed disabled:border-border disabled:bg-sunk disabled:text-muted-foreground aria-invalid:border-err`;
