'use client';

import { ChevronRight, TextIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { pedirSalir } from '@/components/kit/guardar';
import { EYEBROW_CLASS, PageHead } from '@/components/kit/page-head';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import { studioInstant } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import { longDate } from '@/lib/dates';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { RUTA_DE_DOC, TEXTOS_HREF, aTexto, contenidoCon, elegidaDe, etiquetaSeccion, hayCambios, hrefSeccion, sinContacto, type Elegida } from '@/lib/panel/textos-ajuste';
import { cn } from '@/lib/utils';
import { EditorTexto, sonDosColumnas, useDosColumnas, useGuardarTexto } from './editor';
import { HojaQueTanto } from './hoja-que-tanto';

type ConSecciones = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;

const INTRO = 'Introducción';
const BRINCO = { scale: [0.96, 1.04, 1] };
/** En una página por paso, cada pieza entra al aparecer (el `rise` de la pantalla: sube 8 y aparece, 250 ms). */
const UNA_ENTRA = 'max-[45rem]:animate-[luma-entra_0.25s_var(--e-ui)_both]';

/**
 * Los Términos y el Aviso de privacidad (`legal`, p3-linea.js:272-289; bloque 14, parte D: D2, D4, D10). La Introducción
 * es el primer renglón de Secciones, sin número (en su lugar, el ícono `text` de Lucide) y su editor sin título. Con dos
 * columnas (computadora, y tableta desde 720): lista y editor juntos; sin sección pedida, la Introducción, o la sección 1 si la
 * Introducción está vacía. Más angosto: sin
 * `?seccion` (ni `?parte`) la lista de secciones; con ella, el editor de esa sección, que es otra pantalla: la ✕ y deslizar
 * regresan a la lista (`useHijaAbierta`). Cambiar de sección no va al servidor (la dirección se cambia en el navegador).
 */
export function DocumentoTexto({ inicial }: { inicial: ConSecciones }) {
  const q = useSearchParams();
  const dos = useDosColumnas();
  const quieto = useReducedMotion();
  const base = `${TEXTOS_HREF}/${RUTA_DE_DOC[inicial.documento]}`;
  // En una página por paso, ¿se llegó al editor desde la lista de secciones? Entonces regresar es «Atrás»; si se entró directo, se reemplaza.
  const empujado = useRef(false);
  // ¿La sección se eligió tocándola, en dos columnas? Entonces el editor entra y su nombre da un brinco (D11).
  const [tocada, setTocada] = useState(false);
  // La sección que se acaba de tocar: solo el editor que se monta por ese toque entra (no al guardar ni al ver lo guardado).
  const [entraEn, setEntraEn] = useState<string | null>(null);
  // Sin sección pedida, la Introducción si tiene texto; si no (los Términos de arranque), la sección 1 (p14-d.js:119). Se fija
  // al abrir: guardar o ver lo que guardó otra persona no cambia la sección que se ve.
  const [abre] = useState<Elegida>(() => (inicial.intro.trim() ? 'intro' : 0));
  const g = useGuardarTexto(inicial, () => {
    setEntraEn(null);
    // En una página por paso, guardado regresa a la lista de secciones (p3-linea.js:287: `listo` enseña la lista).
    if (!sonDosColumnas()) volverALista();
  });
  const texto = g.texto;
  const pedida = elegidaDe({ seccion: q.get('seccion') ?? undefined, parte: q.get('parte') ?? undefined }, texto);
  const elegida: Elegida = pedida ?? abre;
  const nombreSeccion = elegida === 'intro' ? INTRO : texto.secciones[elegida].titulo;

  function volverALista() {
    g.limpiar();
    if (empujado.current) {
      empujado.current = false;
      window.history.back();
    } else window.history.replaceState(null, '', base);
  }

  useHijaAbierta(
    dos === false && pedida !== null
      ? { migas: [{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Textos legales', href: TEXTOS_HREF }, { etiqueta: texto.titulo, href: base }, { etiqueta: nombreSeccion }], alCerrar: volverALista }
      : null,
  );

  function ir(e: Elegida) {
    const salir = () => {
      g.limpiar();
      const href = hrefSeccion(RUTA_DE_DOC[texto.documento], e);
      if (sonDosColumnas()) {
        setTocada(true);
        setEntraEn(String(e));
        window.history.replaceState(null, '', href);
      } else {
        empujado.current = true;
        window.history.pushState(null, '', href);
        window.scrollTo({ top: 0 });
      }
    };
    if (!pedirSalir(salir)) salir();
  }

  const renglones: { e: Elegida; nombre: string }[] = [{ e: 'intro', nombre: INTRO }, ...texto.secciones.map((s, i) => ({ e: i, nombre: s.titulo }))];
  const deSeccion = elegida !== 'intro';
  const cuerpoInicial = deSeccion ? sinContacto(aTexto(texto.secciones[elegida].bloques)) : texto.intro;

  return (
    // @container/textos: a 1024 con el menú abierto el contenido mide menos de 760 y la lista baja de 300 a 260 (p14-d.css:52).
    <AnchoPagina className="@container/textos flex flex-col gap-4 lg:gap-6">
      {pedida !== null ? <PageHead className="rise min-[45rem]:hidden" eyebrow={etiquetaSeccion(texto.documento, pedida)} title={nombreSeccion} /> : null}
      <div className={cn('rise flex flex-col gap-4', pedida !== null && 'max-[45rem]:hidden')}>
        <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title={texto.titulo} />
        {/* .b3-act (p3-linea.css:202): 14 en letra secundaria, 8 bajo el título; sin la barra de computadora. */}
        <p className="-mt-2 text-sm text-muted-ink lg:hidden">Última actualización: {longDate(studioInstant(texto.actualizado, '12:00'))}</p>
      </div>
      {/* .b3-leg (p3-linea.css:203): computadora, 300 y el resto con 20; tableta desde 720, 260 y 16 (p14-d.css:50). */}
      {/* La pantalla entra (`rise`): con dos columnas, las dos juntas; en una página por paso, cada una al aparecer (al abrir
          una sección y al regresar con la ✕), D11. */}
      <div
        className="flex flex-col gap-5 [animation-delay:50ms] min-[45rem]:grid min-[45rem]:animate-[luma-entra_0.25s_var(--e-ui)_both] min-[45rem]:grid-cols-[16.25rem_minmax(0,1fr)] min-[45rem]:items-start min-[45rem]:gap-4 lg:gap-5 lg:@min-[47.5rem]/textos:grid-cols-[18.75rem_minmax(0,1fr)]"
      >
        <section aria-label="Secciones" className={cn(UNA_ENTRA, 'rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5', pedida !== null && 'max-[45rem]:hidden')}>
          {/* «Secciones» solo con dos columnas (p3-linea.js:286-287; p14-d.js:165). */}
          <h2 className={cn(EYEBROW_CLASS, 'hidden pt-3 pb-1 min-[45rem]:block')}>Secciones</h2>
          <ul>
            {renglones.map(({ e, nombre }, i) => {
              const on = dos === true && e === elegida;
              return (
                <li key={String(e)}>
                  {/* `.b3-s+.b3-s` (p3-linea.css:206): la línea va dentro del renglón de 50. */}
                  <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => ir(e)}
                    className={cn(
                      'grid min-h-[50px] w-full grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                      i > 0 && 'border-t border-border',
                    )}
                  >
                    {e === 'intro' ? (
                      // .p14d-in (p14-d.css:19-20): el ícono `text` de 16 en el lugar del número, en letra secundaria.
                      <i className="-ml-1 grid size-6 place-items-center justify-self-start text-muted-ink">
                        <TextIcon aria-hidden className="size-4" strokeWidth={1.8} />
                      </i>
                    ) : (
                      <i className="font-heading text-[0.9375rem] text-muted-ink not-italic">{e + 1}</i>
                    )}
                    <motion.b
                      key={on && tocada ? `on:${String(e)}` : 'quieto'}
                      initial={on && tocada && !quieto ? { scale: 0.96 } : false}
                      animate={on && tocada && !quieto ? BRINCO : undefined}
                      transition={{ duration: 0.25, ease: CURVA_UI }}
                      className={cn('origin-left text-[0.9375rem] font-medium', on && 'font-semibold text-em')}
                    >
                      {nombre}
                    </motion.b>
                    <ChevronRight aria-hidden className="size-[1.125rem] text-muted-ink" strokeWidth={1.8} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <div className={cn(UNA_ENTRA, pedida === null && 'max-[45rem]:hidden')}>
          <EditorTexto
            key={`${String(elegida)}:${texto.marca}:${g.vista}`}
            conTitulo={deSeccion}
            tituloInicial={deSeccion ? texto.secciones[elegida].titulo : ''}
            cuerpoInicial={cuerpoInicial}
            hayCambios={(t, c) => hayCambios(texto, elegida, t, c)}
            guardando={g.guardando}
            error={g.error}
            choque={g.choque}
            entra={entraEn === String(elegida)}
            onGuardar={(t, c) => g.pedir(contenidoCon(texto, elegida, t, c))}
            onGuardarMio={(t, c) => g.guardarMio((b) => contenidoCon(b, elegida, t, c))}
            onVerGuardado={() => {
              setEntraEn(null);
              g.verGuardado();
            }}
          />
        </div>
      </div>
      <HojaQueTanto
        open={g.hoja}
        onOpenChange={g.setHoja}
        documento={texto.documento}
        bajoTitulo={`${texto.titulo} · ${nombreSeccion}`}
        cuenta={g.cuenta}
        tipo={g.tipo}
        onTipo={g.setTipo}
        onGuardar={g.guardar}
      />
    </AnchoPagina>
  );
}
