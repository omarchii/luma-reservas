import { FileText, Globe, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { RUTA_DE_DOC, TEXTOS_HREF, resumenDoc } from '@/lib/panel/textos-ajuste';

const orden = (n: number) => ({ '--i': n }) as CSSProperties;

/**
 * Las tres tarjetas (`legal`, estado `lista`, p3-linea.js:285; bloque 14, parte D1): las tres abren. En celular, en columna
 * con 16 (`.b3-gr`, p3-linea.css:3); en tableta, tres en un renglón con 12 desde 720 y en columna más angosto (p14-d.css:43);
 * en computadora, siempre tres columnas iguales con 16, también a 1024 con el menú abierto (p14-d.css:46). Las tres del mismo
 * alto y los títulos que parten van parejos (`text-wrap: balance`). La lista entra en una pieza (`d-fx`, libre-d.css:519).
 */
export function ListaTextos({ documentos }: { documentos: TextoAjuste[] }) {
  return (
    <>
      <ul className="rise flex flex-col gap-4 min-[45rem]:grid min-[45rem]:grid-cols-3 min-[45rem]:items-stretch min-[45rem]:gap-3 lg:gap-4" style={orden(1)}>
        {documentos.map((t) => (
          <li key={t.documento} className="flex">
            <Tarjeta t={t} />
          </li>
        ))}
      </ul>
      {/* donde() = b1pie('globo', …), p1-linea.css:43-44: al centro, 14 en letra secundaria, el ícono en tierra. */}
      <p className="rise flex items-center justify-center gap-2 text-center text-sm leading-[1.35] text-muted-ink" style={orden(2)}>
        <Globe aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
        Se leen en la app y en lumapilates.mx
      </p>
    </>
  );
}

/** `.d-tj.b3-doc` (p3-linea.css:197-201; libre-d.css:5, 20-21, 63). El nombre en tierra al pasar el cursor, solo en computadora. */
function Tarjeta({ t }: { t: TextoAjuste }) {
  return (
    <Link
      href={`${TEXTOS_HREF}/${RUTA_DE_DOC[t.documento]}`}
      className="group flex w-full flex-col items-start gap-1.5 rounded-card bg-surface p-5 text-left shadow-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:p-6"
    >
      <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <FileText className="size-5" strokeWidth={1.8} />
      </span>
      <b className="mt-1.5 font-heading text-[1.25rem] leading-[1.2] font-normal text-balance lg:group-hover:text-em">{t.titulo}</b>
      <span className="text-sm text-muted-ink">{resumenDoc(t)}</span>
      {t.documento === 'permisoSalud' ? (
        <small className="inline-flex items-center gap-1 text-[0.8125rem] text-em">
          <TriangleAlert aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
          Falta que lo revise un abogado
        </small>
      ) : null}
    </Link>
  );
}
