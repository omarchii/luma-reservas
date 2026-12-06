import { Fragment, type ReactNode } from 'react';

/**
 * Un correo dentro de una frase (casos 19 de Fable y la revisión del 2026-12-05). Baja entero al renglón siguiente si
 * ahí cabe: es una caja `inline-block`, que no se parte mientras quepa. Solo si no cabe en un renglón (`max-w-full`)
 * se parte adentro: antes de la arroba si se puede (como el renglón «Correo» de Mis datos, mas-2f.css) y, si no basta,
 * donde haga falta. `fin` es lo que va pegado al correo («.»): dentro de la caja, para que no baje solo, y sin el
 * estilo del correo (`className`).
 */
export function CorreoEntero({ correo, fin, className }: { correo: string; fin?: string; className?: string }) {
  const i = correo.lastIndexOf('@');
  return (
    <span className="inline-block max-w-full [overflow-wrap:anywhere]">
      <span className={className}>
        {i > 0 ? (
          <>
            {correo.slice(0, i)}
            <wbr />
            {correo.slice(i)}
          </>
        ) : (
          correo
        )}
      </span>
      {fin}
    </span>
  );
}

/** Un correo: lo que no es espacio a los lados de una arroba, sin el signo que cierra la frase. */
const CORREO = /([^\s@]+@[^\s@]*[^\s@.,;:!?)])([.,;:!?)]*)/g;

/** Un texto con correos adentro: cada uno va en `CorreoEntero`, con su signo final pegado. */
export function conCorreos(texto: string): ReactNode {
  const partes: ReactNode[] = [];
  let desde = 0;
  for (const m of texto.matchAll(CORREO)) {
    partes.push(texto.slice(desde, m.index));
    partes.push(<CorreoEntero key={m.index} correo={m[1]} fin={m[2] || undefined} />);
    desde = m.index + m[0].length;
  }
  if (!partes.length) return texto;
  partes.push(texto.slice(desde));
  return partes.map((p, i) => <Fragment key={i}>{p}</Fragment>);
}
