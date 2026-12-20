'use client';

import { Globe } from 'lucide-react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { RenglonLiga } from '@/components/kit/renglon-liga';
import { usePublish } from '@/components/publish/publish-provider';
import { NAV_ICONS } from '@/components/shell/nav-icons';
import { avisoDeRenglon, type AvisoDeRenglon, type GrupoVisible, type RenglonAjustes } from '@/lib/panel/ajustes-registro';
import { SITE_URL } from '@/lib/site-url';
import { EYEBROW_CLASS, TITULO_PAGINA } from '@/components/kit/page-head';
import { cn } from '@/lib/utils';

/**
 * Entrada de la línea: cada tarjeta 50 ms después de la anterior (b5x-entra y su escalera, p5-v2.css:224,239-244). En
 * `backwards`, no `both` (falla 2 de la primera crítica, 2026-12-15): se ve igual, pero al acabar la tarjeta no se queda con
 * su `transform`, que en Safari la deja en una capa aparte dentro de las columnas y parpadeaba al pasar el ratón.
 */
const ENTRA = 'motion-safe:animate-[luma-entra_250ms_var(--e-ui)_backwards]';
const entrada = (i: number) => ({ animationDelay: `${120 + 50 * i}ms` });
// font-sans: el h2 del grupo hereda Young Serif de globals.css (@layer base, h1/h2); el dibujo lo pone en Outfit (.d-et, libre-d.css:4).
const ETIQUETA = EYEBROW_CLASS;

/**
 * La lista de Ajustes (bloque 5, `ajustes`; spec §9). Una tarjeta por grupo; con lugar, dos columnas que se
 * acomodan cada una por su lado (cols5, p5-v2.js:58-62 y p5-v2.css:86-87; aquí columnas de CSS de 300 px mínimo,
 * sin huecos, solo desde lg: en celular y a 768, una).
 */
export function AjustesLista({ grupos, porRevisar }: { grupos: GrupoVisible[]; porRevisar: number }) {
  const { view } = usePublish();
  const cuentas = { porRevisar, porPublicar: view.count };
  return (
    <AnchoPagina>
      {/* libre-d.css:30-33,55-57: 16 de aire en celular (.d-cu), h1 con -.025em, alto de renglón 1.1 y 4 arriba. */}
      <header className={cn('mb-4 lg:mb-6', ENTRA)}>
        <p className={ETIQUETA}>El estudio</p>
        <h1 className={cn('mt-1 font-heading', TITULO_PAGINA)}>Ajustes</h1>
      </header>
      {/* Una columna en celular y a 768 (spec §9; cols5 parte en dos solo con S.pc, p5-v2.js:61); dos en computadora. */}
      <div className="lg:gap-x-5 lg:[columns:2_18.75rem]">
        {grupos.map((g, i) => (
          <section
            key={g.grupo}
            aria-labelledby={`grupo-${i}`}
            style={entrada(i)}
            className={cn('mb-4 break-inside-avoid rounded-card bg-surface px-5 py-2 shadow-card lg:mb-5 lg:px-6 lg:py-2.5', ENTRA)}
          >
            {/* Con liga (.b5-th): 44 sin aire; sin liga (.b3-tj>.d-et, p3-linea.css:43): 12 arriba, 4 abajo. */}
            <div
              className={cn(
                'flex items-center justify-between gap-3',
                g.grupo === 'Tu página' ? 'min-h-11' : 'pt-3 pb-1',
              )}
            >
              <h2 id={`grupo-${i}`} className={ETIQUETA}>
                {g.grupo}
              </h2>
              {g.grupo === 'Tu página' && (
                <a
                  href={SITE_URL}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink underline decoration-line-2 underline-offset-4 hover:text-hi lg:decoration-transparent lg:hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-ui"
                >
                  {/* El globo de 18 con 6 de espacio (verPag(), p5-linea.js:76; .c-tx, libre-c.css:23,25). */}
                  <Globe className="size-[1.125rem]" strokeWidth={1.8} aria-hidden />
                  Ver mi página<span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
              )}
            </div>
            <ul>
              {g.renglones.map((r) => (
                <Renglon key={r.clave} r={r} aviso={avisoDeRenglon(r.clave, cuentas)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </AnchoPagina>
  );
}

function Renglon({ r, aviso }: { r: RenglonAjustes; aviso: AvisoDeRenglon | null }) {
  const Icon = NAV_ICONS[r.icono];
  const numero = aviso && 'numero' in aviso ? aviso : null;
  const texto = aviso && 'texto' in aviso ? aviso.texto : null;
  return (
    <li>
      <RenglonLiga
        href={r.href}
        // La raya va en el renglón, dentro de sus 64 (.b3-r+.b3-r con border-box, p3-linea.css:44-45; panel.css:5): en el <li> sumaba 1.
        className="border-t border-border [li:first-child>&]:border-t-0"
        ariaLabel={numero ? `${r.etiqueta}, ${numero.etiqueta}` : texto ? `${r.etiqueta}, ${texto}` : undefined}
        icono={
          // El círculo del dibujo (ren() → ci(), p3-linea.js:57 y libre-d.js:20; .d-ci, libre-d.css:20-21): 40, marfil, línea fina, ícono de 20.
          <span className="grid size-10 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
            <Icon className="size-5" strokeWidth={1.8} />
          </span>
        }
        titulo={r.etiqueta}
        detalle={texto}
        numero={numero?.numero}
      />
    </li>
  );
}
