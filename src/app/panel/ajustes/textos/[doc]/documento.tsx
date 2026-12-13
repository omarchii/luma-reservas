'use client';

import { ChevronRight, TriangleAlert } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useRef, useState, type CSSProperties } from 'react';
import { guardarTextoAction } from '@/app/panel/ajustes/actions';
import { BotonGuardar, PreguntaAlSalir, enfocarElError, pedirSalir } from '@/components/kit/guardar';
import { EYEBROW_CLASS, PageHead } from '@/components/kit/page-head';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import { avisarListo } from '@/components/panel/listo';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { describedBy } from '@/lib/aria-campo';
import { studioInstant } from '@/lib/booking/time';
import { isDesktop } from '@/lib/breakpoints';
import { longDate } from '@/lib/dates';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { TEXTOS_HREF, aTexto, contenidoCon, elegidaDe, etiquetaSeccion, hayCambios, hrefSeccion, sinContacto, textoListo, type Contenido } from '@/lib/panel/textos-ajuste';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { CajaTexto } from './caja-texto';
import { HojaQueTanto } from './hoja-que-tanto';

type Tipo = 'correccion' | 'fondo';
type ConSecciones = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;

const orden = (n: number) => ({ '--i': n }) as CSSProperties;
const BASE = `${TEXTOS_HREF}/terminos`;
const ID_ERROR = 'error-texto';

/**
 * Los Términos (`legal`, estados `doc` a `listo`, p3-linea.js:272-289). Celular: sin `?seccion` (ni `?parte`) la lista de
 * secciones; con ella, el editor de esa sección, que es otra pantalla: la ✕ y deslizar regresan a la lista (`useHijaAbierta`).
 * Computadora: lista y editor juntos; sin sección pedida, la primera. Cambiar de sección no va al servidor (la dirección se
 * cambia en el navegador). Guardar abre «¿Qué tanto cambió?»; guardando y el error van en el editor (`legEd`). Sin la
 * Introducción (espera dibujo; los Términos van sin ella, D-62).
 */
export function DocumentoTexto({ inicial }: { inicial: ConSecciones }) {
  const q = useSearchParams();
  const pc = useDesktop();
  const [texto, setTexto] = useState(inicial);
  const [hoja, setHoja] = useState(false);
  const [tipo, setTipo] = useState<Tipo>('correccion');
  const [pendiente, setPendiente] = useState<Contenido | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // En celular, ¿se llegó al editor desde la lista de secciones? Entonces regresar es «Atrás»; si se entró directo, se reemplaza.
  const empujado = useRef(false);
  const e = elegidaDe({ seccion: q.get('seccion') ?? undefined, parte: q.get('parte') ?? undefined }, texto);
  const pedida = typeof e === 'number' ? e : null;
  const elegida = pedida ?? 0;
  const nombreSeccion = texto.secciones[elegida].titulo;

  function volverALista() {
    setError(null);
    if (empujado.current) {
      empujado.current = false;
      window.history.back();
    } else window.history.replaceState(null, '', BASE);
  }

  useHijaAbierta(
    pc === false && pedida !== null
      ? { migas: [{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Textos legales', href: TEXTOS_HREF }, { etiqueta: texto.titulo, href: BASE }, { etiqueta: nombreSeccion }], alCerrar: volverALista }
      : null,
  );

  function ir(i: number) {
    const salir = () => {
      setError(null);
      if (isDesktop()) window.history.replaceState(null, '', hrefSeccion('terminos', i));
      else {
        empujado.current = true;
        window.history.pushState(null, '', hrefSeccion('terminos', i));
        window.scrollTo({ top: 0 });
      }
    };
    if (!pedirSalir(salir)) salir();
  }

  function pedirGuardar(c: Contenido) {
    setPendiente(c);
    setTipo('correccion');
    setHoja(true);
  }

  async function guardar() {
    if (!pendiente) return;
    setHoja(false);
    setGuardando(true);
    setError(null);
    const r = await intentar(() => guardarTextoAction({ documento: texto.documento, tipo, marca: texto.marca, contenido: pendiente }));
    setGuardando(false);
    if (r?.ok) {
      setTexto(r.data.texto as ConSecciones);
      avisarListo(textoListo(texto.documento, tipo, r.data.avisadas));
      // En celular, guardado regresa a la lista de secciones (p3-linea.js:287: `listo` enseña la lista).
      if (!isDesktop()) volverALista();
      return;
    }
    const nuevo = loNuevo<ConSecciones>(r);
    if (nuevo) setTexto(nuevo);
    setError(textoDeFallo(r));
    enfocarElError();
  }

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      {pedida !== null ? <PageHead className="rise lg:hidden" eyebrow={etiquetaSeccion(texto.documento, pedida)} title={nombreSeccion} /> : null}
      <div className={cn('rise flex flex-col gap-4', pedida !== null && 'max-lg:hidden')}>
        <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title={texto.titulo} />
        {/* .b3-act (p3-linea.css:202): 14 en letra secundaria, 8 bajo el título; solo en celular. */}
        <p className="-mt-2 text-sm text-muted-ink lg:hidden">Última actualización: {longDate(studioInstant(texto.actualizado, '12:00'))}</p>
      </div>
      {/* .b3-leg (p3-linea.css:203): en computadora, 300 y el resto, con 20. */}
      <div className="rise flex flex-col gap-5 lg:grid lg:grid-cols-[18.75rem_minmax(0,1fr)] lg:items-start" style={orden(1)}>
        <section aria-label="Secciones" className={cn('rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5', pedida !== null && 'max-lg:hidden')}>
          {/* «Secciones» solo en computadora (p3-linea.js:286-287). */}
          <h2 className={cn(EYEBROW_CLASS, 'hidden pt-3 pb-1 lg:block')}>Secciones</h2>
          <ul>
            {texto.secciones.map((s, i) => {
              const on = pc !== false && i === elegida;
              return (
                <li key={i}>
                  {/* `.b3-s+.b3-s` (p3-linea.css:206): la línea va dentro del renglón de 50. */}
                  <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => ir(i)}
                    className={cn(
                      'grid min-h-[50px] w-full grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                      i > 0 && 'border-t border-border',
                    )}
                  >
                    <i className="font-heading text-[0.9375rem] text-muted-ink not-italic">{i + 1}</i>
                    <b className={cn('text-[0.9375rem] font-medium', on && 'lg:font-semibold lg:text-em')}>{s.titulo}</b>
                    <ChevronRight aria-hidden className="size-[1.125rem] text-muted-ink" strokeWidth={1.8} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <div className={cn(pedida === null && 'max-lg:hidden')}>
          <Editor key={`${elegida}:${texto.marca}`} texto={texto} elegida={elegida} guardando={guardando} error={error} onGuardar={pedirGuardar} />
        </div>
      </div>
      <HojaQueTanto open={hoja} onOpenChange={setHoja} bajoTitulo={`${texto.titulo} · ${nombreSeccion}`} tipo={tipo} onTipo={setTipo} onGuardar={() => void guardar()} />
    </div>
  );
}

/** El editor de una sección (`.d-tj.b3-ed`, p3-linea.css:211; `legEd`). Se monta de nuevo al cambiar de sección o al guardar. */
function Editor({ texto, elegida, guardando, error, onGuardar }: { texto: ConSecciones; elegida: number; guardando: boolean; error: string | null; onGuardar: (c: Contenido) => void }) {
  const s = texto.secciones[elegida];
  const [titulo, setTitulo] = useState(s.titulo);
  const [cuerpo, setCuerpo] = useState(() => sinContacto(aTexto(s.bloques)));
  const cambios = hayCambios(texto, elegida, titulo, cuerpo);
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (cambios && !guardando) onGuardar(contenidoCon(texto, elegida, titulo, cuerpo));
      }}
      className="flex flex-col gap-3.5 rounded-card bg-surface p-5 shadow-card lg:p-6"
    >
      <PreguntaAlSalir cambios={cambios} />
      {/* .c-cp (libre-c.css:111-112): la etiqueta 13/500 y 6 hasta el campo. */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="titulo-seccion">Título de la sección</Label>
        <Input id="titulo-seccion" value={titulo} maxLength={120} autoComplete="off" onChange={(ev) => setTitulo(ev.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label id="etiqueta-texto" onClick={() => document.getElementById('texto-seccion')?.focus()}>
          Texto
        </Label>
        <CajaTexto id="texto-seccion" idEtiqueta="etiqueta-texto" inicial={cuerpo} onCambio={setCuerpo} describedBy={describedBy(error && ID_ERROR)} />
      </div>
      {error ? (
        // c-err b1-c (libre-c.css:118-119; p1-linea.css:11): al centro, 14/500 en tierra, el triángulo de 20.
        <p id={ID_ERROR} role="alert" className="flex items-start justify-center gap-2 self-center text-center text-sm leading-[1.35] font-medium text-em">
          <TriangleAlert aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
          <span>{error}</span>
        </p>
      ) : null}
      <BotonGuardar cambios={cambios} guardando={guardando} texto="Guardar los cambios" />
    </form>
  );
}
