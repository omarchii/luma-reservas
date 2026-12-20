import Link from 'next/link';
import { ADesplegable } from '@/components/alumna/desplegable';
import { Bloque } from '@/components/alumna/politicas/bloque';
import type { StudioContact } from '@/lib/alumna/contacto';
import { anclasDe, type PoliticaDoc, type PoliticasTab } from '@/lib/alumna/politicas';
import { cn } from '@/lib/utils';

const PESTANAS: { id: PoliticasTab; label: string; href: string }[] = [
  { id: 'terminos', label: 'Términos', href: '/cuenta/politicas' },
  { id: 'privacidad', label: 'Privacidad', href: '/cuenta/politicas?ver=privacidad' },
];

const TITULO: Record<PoliticasTab, string> = { terminos: 'Términos y condiciones', privacidad: 'Aviso de privacidad' };

/**
 * Términos y privacidad (pantalla D del 2f): las pestañas, que son ligas; el título, la fecha y la intro, si la hay
 * (Términos va sin ella, D-62); y las secciones. En celular, una por renglón, que se abre (todas cerradas al llegar). En computadora, todo corrido en
 * 620 px: cada sección con el id de `anclasDe`, que el índice de la derecha usa. Las dos formas van en el DOM y el ancho
 * esconde una. Sirve con y sin cuenta: quien la pone decide el marco.
 *
 * `suelta` (sin armazón): cambiar de pestaña recarga la página. Si mientras terminó su cuenta en otra pestaña del navegador,
 * así sale con su barra y su menú; con <Link>, Next no vuelve a pedir el layout y se quedaría sin ellos.
 */
export function PoliticasCuerpo({ tab, doc, contacto, suelta = false }: { tab: PoliticasTab; doc: PoliticaDoc; contacto: StudioContact; suelta?: boolean }) {
  const ids = anclasDe(doc.secciones.map((s) => s.titulo));
  return (
    <div data-politicas className="flex min-w-0 flex-col gap-4 lg:max-w-[620px] lg:gap-6">
      <nav aria-label="Términos y privacidad" className="flex gap-6 border-b border-[rgb(44_44_44/0.14)]">
        {PESTANAS.map((p) => {
          const on = p.id === tab;
          const liga = {
            href: p.href,
            'aria-current': on ? ('page' as const) : undefined,
            className: cn(
              '-mb-px flex min-h-11 items-center border-b-2 text-(length:--a-l-txt) outline-none focus-visible:ring-2 focus-visible:ring-ink',
              on ? 'border-em font-semibold text-ink' : 'border-transparent font-medium text-(--a-txt2) hover:text-ink',
            ),
            children: p.label,
          };
          // Cambiar de pestaña no es otra pantalla: reemplaza, para que la ✕ y el atrás salgan de Términos de un toque.
          return suelta ? <a key={p.id} {...liga} /> : <Link key={p.id} replace {...liga} />;
        })}
      </nav>

      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-(length:--a-l-h2) leading-[1.1] tracking-normal lg:text-[40px] lg:tracking-[-0.025em]">{TITULO[tab]}</h1>
        <p className="text-sm leading-[1.45] text-(--a-txt2)">Última actualización: {doc.actualizadoTexto}</p>
      </div>
      {doc.intro ? <p className="text-(--a-txt2)">{doc.intro}</p> : null}

      {/* Celular: una sección por renglón, que se abre. */}
      <div className="flex flex-col gap-2.5 lg:hidden">
        {doc.secciones.map((s, i) => (
          <ADesplegable key={i} id={`abre-${ids[i]}`} pregunta={s.titulo} nivel={2}>
            <div className="flex flex-col gap-2.5 text-base leading-[1.6] text-ink">
              {s.bloques.map((b, j) => (
                <Bloque key={j} bloque={b} contacto={contacto} />
              ))}
            </div>
          </ADesplegable>
        ))}
      </div>

      {/* Computadora: todo corrido. El título recibe el foco al llegar desde el índice. */}
      <div className="hidden flex-col gap-9 text-(length:--a-l-txt) leading-[1.6] text-ink lg:flex">
        {doc.secciones.map((s, i) => {
          const id = ids[i];
          return (
            <section key={i} id={id} aria-labelledby={`${id}-t`} className="flex scroll-mt-8 flex-col gap-2.5">
              <h2 id={`${id}-t`} tabIndex={-1} className="font-heading text-[20px] leading-[1.2] tracking-normal outline-none">
                {s.titulo}
              </h2>
              {s.bloques.map((b, j) => (
                <Bloque key={j} bloque={b} contacto={contacto} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
