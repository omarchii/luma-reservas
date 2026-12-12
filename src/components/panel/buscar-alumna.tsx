'use client';

import { ChevronRight, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { buscarAlumnasAction, quedanAction } from '@/app/panel/clases/actions';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Forma } from '@/components/panel/forma';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Input } from '@/components/ui/input';
import { seLlamanIgual, textoQuedan } from '@/lib/panel/quedan';
import { pxDelTeclado } from '@/lib/panel/teclado';
import {
  ESPERA_MS,
  ULTIMAS_EVENTO,
  ULTIMAS_KEY,
  debeBuscar,
  estadoDeBusqueda,
  recordarAlumna,
  ultimasDeTexto,
  type AlumnaElegida,
  type AlumnaEncontrada,
  type EstadoBusqueda,
} from '@/lib/panel/ultimas-alumnas';

export type { AlumnaElegida, AlumnaEncontrada };

function suscribir(aviso: () => void) {
  window.addEventListener('storage', aviso);
  window.addEventListener(ULTIMAS_EVENTO, aviso);
  return () => {
    window.removeEventListener('storage', aviso);
    window.removeEventListener(ULTIMAS_EVENTO, aviso);
  };
}
function textoGuardado() {
  try {
    return localStorage.getItem(ULTIMAS_KEY);
  } catch {
    return null;
  }
}
/** Las últimas abiertas, sin leer el aparato en el servidor (sin diferencias al hidratar). */
function useUltimas(): AlumnaElegida[] {
  const texto = useSyncExternalStore(suscribir, textoGuardado, () => null);
  return useMemo(() => ultimasDeTexto(texto), [texto]);
}

function suscribirTeclado(aviso: () => void) {
  window.visualViewport?.addEventListener('resize', aviso);
  return () => window.visualViewport?.removeEventListener('resize', aviso);
}

/**
 * El foco, al campo, en el cuadro que sigue; y en el otro, otra vez si se lo quedó la hoja. Al regresar a este paso («Elegir a
 * otra alumna», «Cambiar») se quita el botón que se tocó, y Base UI lleva el foco a la hoja entera (`restoreFocus: 'popup'`)
 * en el mismo cuadro que nosotros, pero después. Si la persona ya está en otro control, ahí se queda. Devuelve cómo dejarlo.
 */
export function enfocarElCampo(campo: () => HTMLElement | null): () => void {
  let cuadro = requestAnimationFrame(() => {
    campo()?.focus();
    cuadro = requestAnimationFrame(() => {
      const c = campo();
      if (c && c.ownerDocument.activeElement !== c && c.ownerDocument.activeElement?.contains(c)) c.focus();
    });
  });
  return () => cancelAnimationFrame(cuadro);
}

/**
 * Para la hoja que trae el paso de buscar: mientras se ve (`data-buscar`), sin el círculo del ícono arriba; el título va
 * justo bajo la manija, al centro (bloque 10, grupo E: `b1hoja(…, '', 'b1-alta')` sin ícono, p1-linea.js:300; 85 %,
 * inicio-clases.cjs:161-165). El ícono se le sigue pasando a la hoja: con él la `Sheet` centra el título y aparta los 36 de la ✕.
 */
export const SIN_ICONO_AL_BUSCAR = 'has-[[data-buscar]]:[&_[data-icono]]:hidden';

/** `fecha`: el día de la clase en que se le va a reservar; bajo cada nombre, cuántas clases le quedan para ese día en lugar de su correo. */
type PasoProps = { alElegir: (a: AlumnaElegida) => void; pie?: ReactNode; etiqueta?: string; fecha?: string };

/** El paso de buscar, para meterlo en una hoja (reservar, «Llegó sin reserva»). */
export function BuscarAlumnaPaso({ alElegir, pie, etiqueta = '¿Para quién?', fecha }: PasoProps) {
  const [q, setQ] = useState('');
  const [buscada, setBuscada] = useState('');
  const [intento, setIntento] = useState(0);
  const texto = q.trim();
  const guardadas = useUltimas();
  // Al elegir, la lista se queda como estaba: si no, la elegida brinca al primer lugar mientras la hoja baja.
  const [alElegirla, setAlElegirla] = useState<AlumnaElegida[] | null>(null);
  const ultimas = alElegirla ?? guardadas;
  // El teclado se encima a la hoja (no la achica): con este espacio abajo, los últimos renglones se pueden subir hasta verse.
  const teclado = useSyncExternalStore(suscribirTeclado, () => pxDelTeclado(), () => 0);
  // El foco, al campo: al abrir la hoja y al volver a este paso. En el cuadro que sigue, no con `autoFocus`: así la hoja
  // alcanza a guardar qué la abrió (ahí regresa el foco al cerrar) y no lo pasa a su título.
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => enfocarElCampo(() => campo.current), []);
  // La espera: se manda a buscar 250 ms después de la última letra (el estado se escribe en el reloj, no en el efecto).
  useEffect(() => {
    const t = setTimeout(() => setBuscada(texto), ESPERA_MS);
    return () => clearTimeout(t);
  }, [texto]);
  const lectura = useLectura(debeBuscar(buscada) ? `${buscada}\u0000${fecha ?? ''}\u0000${intento}` : null, () => buscarAlumnasAction(buscada, fecha));
  // Las de «Vinieron hace poco» solo se recuerdan por su nombre: lo que les queda se pide aparte. Si no llega, se ven como antes.
  const ids = ultimas.map((a) => a.id);
  const deUltimas = useLectura(fecha && ids.length > 0 ? `${fecha}|${ids.join()}` : null, () => quedanAction({ ids, fecha: fecha! }));
  const conQuedan = deUltimas?.tipo === 'lista' ? ultimas.map((a) => ({ ...a, quedan: deUltimas.datos[a.id] })) : ultimas;
  const estado = estadoDeBusqueda(texto, buscada, lectura);
  /** «Buscar» en el teclado del celular (o Enter): busca ya, sin la espera, y baja el teclado si tapa la lista. */
  const alTeclear = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    setBuscada(texto);
    if (pxDelTeclado() > 0) e.currentTarget.blur();
  };
  const elegir = (a: AlumnaElegida) => {
    setAlElegirla(ultimas);
    recordarAlumna(a);
    alElegir({ id: a.id, name: a.name, lastName: a.lastName, ...(a.quedan && { quedan: a.quedan }) });
  };
  return (
    // `data-teclado`: con el teclado arriba, la hoja guarda el boleto de la clase (CuerpoHojaD33) y así quedan dos alumnas
    // a la vista a 85 %; al guardar el teclado vuelve (bloque 10, D-66: «Buscar alumna», inicio-clases.cjs:161-165).
    // `data-buscar`: la hoja quita su ícono mientras se ve este paso (`SIN_ICONO_AL_BUSCAR`).
    <div className="flex flex-col gap-4" data-buscar="" data-teclado={teclado ? '' : undefined} style={teclado ? { paddingBottom: teclado } : undefined}>
      <label className="flex w-full flex-col gap-1.5">
        {/* 13, peso 500, a 1.4 (`.c-cp>span`, libre-c.css:112; la línea de la hoja, libre-linea.css:6). */}
        <span className="text-[0.8125rem] leading-[1.4] font-medium">{etiqueta}</span>
        <span className="relative block">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-[1.375rem] -translate-y-1/2 text-muted-ink" strokeWidth={1.8} />
          <Input
            ref={campo}
            type="search"
            maxLength={80}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={alTeclear}
            placeholder="Nombre o teléfono"
            autoComplete="off"
            enterKeyHint="search"
            // Sin la ✕ azul del navegador, que no es de la línea (como en la lista de países).
            className="pl-[2.875rem] [&::-webkit-search-cancel-button]:hidden"
          />
        </span>
      </label>
      <ResultadosBusqueda estado={estado} ultimas={conQuedan} alElegir={elegir} alReintentar={() => setIntento((n) => n + 1)} pie={pie} />
    </div>
  );
}

/** Lo que va bajo el campo, según el estado (se prueba sin navegador). `pie` es un renglón más de la lista: a 8 (`b1-pers`, p1-linea.css:65). */
export function ResultadosBusqueda({ estado, ultimas, alElegir, alReintentar, pie }: { estado: EstadoBusqueda; ultimas: AlumnaElegida[]; alElegir: (a: AlumnaElegida) => void; alReintentar: () => void; pie?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {/* Siempre está (como en la lista de países): si naciera con su texto, el lector no lo diría. Se ve solo cuando no hay nadie. */}
      <p role="status" className={estado.tipo === 'vacio' ? 'py-6 text-center text-[0.9375rem] wrap-anywhere text-muted-ink' : 'sr-only'}>
        {estado.tipo === 'vacio' ? `No encontramos a nadie con «${estado.q}».` : estado.tipo === 'lista' ? (estado.alumnas.length === 1 ? '1 alumna' : `${estado.alumnas.length} alumnas`) : ''}
      </p>
      {estado.tipo === 'ultimas' ? (
        ultimas.length > 0 ? (
          <section className="flex flex-col gap-2">
            {/* «Vinieron hace poco» (`h3.d-et`, p1-linea.js:284). */}
            <h3 className={EYEBROW_CLASS}>Vinieron hace poco</h3>
            <Lista alumnas={ultimas} alElegir={alElegir} />
          </section>
        ) : null
      ) : estado.tipo === 'buscando' ? (
        <Forma renglones={3} alto={64} />
      ) : estado.tipo === 'error' ? (
        <NoSeLeyo mensaje={estado.mensaje} alReintentar={alReintentar} />
      ) : estado.tipo === 'lista' ? (
        <Lista alumnas={estado.alumnas} alElegir={alElegir} />
      ) : null}
      {pie}
    </div>
  );
}

function Lista({ alumnas, alElegir }: { alumnas: (AlumnaElegida & { email?: string | null })[]; alElegir: (a: AlumnaElegida) => void }) {
  const iguales = seLlamanIgual(alumnas);
  return (
    <ul className="flex flex-col gap-2">
      {alumnas.map((a) => (
        <li key={a.id}>
          <button
            type="button"
            onClick={() => alElegir(a)}
            className="group flex min-h-16 w-full items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 text-left shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-ui motion-safe:active:scale-[.98] motion-safe:lg:hover:-translate-y-0.5"
          >
            <Avatar name={a.name} className="size-10 text-[0.9375rem]" />
            <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
              <b className="text-[1.0625rem] font-medium wrap-break-word">
                {a.name} {a.lastName}
              </b>
              {a.quedan ? <span className="text-[0.875rem] text-muted-ink">{textoQuedan(a.quedan)}</span> : null}
              {a.email && (!a.quedan || iguales.has(a.id)) ? <span className="truncate text-[0.875rem] text-muted-ink">{a.email}</span> : null}
            </span>
            <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui motion-safe:lg:group-hover:translate-x-1 lg:group-hover:text-ink" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** La hoja alta de buscar (casi toda la pantalla en celular: el teclado no tapa la lista). */
export function BuscarAlumna({ open, onOpenChange, titulo, alElegir, pie, etiqueta, fecha }: { open: boolean; onOpenChange: (open: boolean) => void; titulo: string } & PasoProps) {
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<Search />} titulo={titulo} alta sinSalida botones={null} className={SIN_ICONO_AL_BUSCAR}>
      <BuscarAlumnaPaso alElegir={alElegir} pie={pie} etiqueta={etiqueta} fecha={fecha} />
    </HojaD33>
  );
}
