import { FileText, Globe, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { RUTA_DE_DOC, TEXTOS_HREF, resumenDoc } from '@/lib/panel/textos-ajuste';

const orden = (n: number) => ({ '--i': n }) as CSSProperties;

/**
 * Las tres tarjetas (`legal`, estado `lista`, p3-linea.js:285): solo los Términos abren; el Aviso de privacidad y el
 * Permiso de salud van apagados, como en el dibujo, hasta que Fable dibuje su editor (ELECCIONES-P3, 2026-12-13).
 * Columna con 16 (`.b3-gr`, p3-linea.css:3); en computadora `repeat(auto-fit,minmax(300px,1fr))` con 16 (`.b3-lg`, L196).
 * La lista entra en una pieza, como un hijo de la pantalla (`d-fx`, libre-d.css:519).
 */
export function ListaTextos({ documentos }: { documentos: TextoAjuste[] }) {
  return (
    <>
      <ul className="rise flex flex-col gap-4 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(18.75rem,1fr))] lg:items-stretch" style={orden(1)}>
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

/** `.d-tj.b3-doc` (p3-linea.css:197-201; libre-d.css:5, 20-21, 63). La que abre pone el nombre en tierra al pasar el cursor, solo en computadora. */
function Tarjeta({ t }: { t: TextoAjuste }) {
  const abre = t.documento === 'terminos';
  const cuerpo: ReactNode = (
    <>
      <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <FileText className="size-5" strokeWidth={1.8} />
      </span>
      <b className={'mt-1.5 font-heading text-[1.25rem] leading-[1.2] font-normal' + (abre ? ' lg:group-hover:text-em motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-ui' : '')}>{t.titulo}</b>
      <span className="text-sm text-muted-ink">{resumenDoc(t)}</span>
      {t.documento === 'permisoSalud' ? (
        <small className="inline-flex items-center gap-1 text-[0.8125rem] text-em">
          <TriangleAlert aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
          Falta que lo revise un abogado
        </small>
      ) : null}
    </>
  );
  const clase = 'flex w-full flex-col items-start gap-1.5 rounded-card bg-surface p-5 text-left shadow-card lg:p-6';
  return abre ? (
    <Link href={`${TEXTOS_HREF}/${RUTA_DE_DOC[t.documento]}`} className={`group ${clase} outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}>
      {cuerpo}
    </Link>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}
