'use client';

import { Popover } from '@base-ui/react/popover';
import {
  ChevronDown, ChevronRight, CircleCheck, ListFilter, Plus, Search, UserRoundX, Users, WifiOff,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type Ref } from 'react';
import { Tropiezo, useReintentar } from '@/app/panel/clases/tropiezo';
import { Avatar } from '@/components/kit/avatar';
import { useHayLado } from '@/components/kit/con-lado';
import { Entra } from '@/components/kit/entra';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { describedBy } from '@/lib/aria-campo';
import { studioDate } from '@/lib/booking/time';
import type { RenglonAlumna } from '@/lib/equipo/alumnas';
import type { Filtro } from '@/lib/equipo/senas';
import { FILTROS_DIRECCION, hrefDeLaLista } from '@/lib/panel/alumnas/direccion';
import {
  ICONO_FILTRO, NOMBRE_FILTRO, antetituloDeLista, barraDeAlumna, busquedaDe, cuantasAlumnas, detalleDeAlumna, direccionConBusqueda, encontradasCon,
  direccionConFiltro, etiquetaDelBoton, fraseDeFiltro, iconoDelBoton, proximaDeAlumna, quedanEnTabla, seguirLaDireccion, soltarLasMandadas,
  vacioDeLista, venceEnTabla, type DiasDeLosFiltros, type IconoDeLista, type VacioDeLista,
} from '@/lib/panel/alumnas/lista';
import { ICONO_DE_SENA, senaDeAlumna, type SenaDeAlumna } from '@/lib/panel/alumnas/sena';
import { ESPERA_MS, recordarAlumna } from '@/lib/panel/ultimas-alumnas';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import type { ListaDeAlumnas } from './alumnas-vista';
import { useContextoDeAlumnas, useHojasDeAlumnas } from './contexto';
import { CABEZA, CAJA_BUSCADOR, FormaDeLista, INPUT_BUSCADOR, LupaDelBuscador, TituloDeLista } from './forma-lista';

export type VistaListaProps = { lista: ListaDeAlumnas | null; error: string | null };

/** Los íconos del dibujo (`libre-base.js`) en lucide: de línea, nunca rellenos. Los de la seña, de la tarea 5 (los mismos en la ficha). */
const ICONO: Record<IconoDeLista, LucideIcon> = { ...ICONO_DE_SENA, alumnas: Users, filtro: ListFilter, noHanVuelto: UserRoundX };

function Icono({ nombre, className }: { nombre: IconoDeLista; className?: string }) {
  const C = ICONO[nombre];
  return <C aria-hidden className={className} />;
}

/**
 * Las columnas de la tabla de computadora (`b2-lh`/`b2-lr`, p2-linea.css:27): se quitan por el ancho de la lista, no de la
 * ventana (junto a la ficha va angosta): bajo 44rem sin «Vence» ni «Su próxima clase» (:41-44), bajo 26.25rem sin «Le quedan» (:233-237).
 */
const COLUMNAS =
  'grid-cols-[minmax(0,1fr)_1.125rem] gap-4 @min-[26.25rem]/lista:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_1.125rem] @min-[44rem]/lista:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_5.25rem_9.375rem_1.125rem] @min-[44rem]/lista:gap-5';

/**
 * Alumnas: la lista (spec parte 1, sección 7; celular p1 y computadora p2 del bloque 2, con el botón de filtros del bloque 4).
 * Conserva la raíz de la tarea 5 (`data-vista="lista"`, `data-filtro`). Es la caja (`@container/lista`) que decide las columnas.
 */
export function VistaLista({ lista, error }: VistaListaProps) {
  const { direccion, yendo } = useContextoDeAlumnas();
  // El día del estudio, una vez (para «Hoy» y «Mañana»): leer el reloj al pintar no es puro.
  const [hoy] = useState(() => studioDate(new Date()));
  const datos = error ? null : lista;
  const vacio = datos ? vacioDeLista(datos, direccion) : null;
  // Junto a la ficha (la columna a la vista) va a 16 entre piezas; si no, 24 en computadora (libre-d.css:51, 53). Con
  // `&alumna=` de alguien que no se ve no hay columna: lo dice `ConLado`, no la dirección.
  const hayLado = useHayLado();
  // El total del estudio, también al buscar o al llegar con la búsqueda en la dirección (las cuentas de una búsqueda son
  // de lo encontrado): lo da el servidor (`ListaDeAlumnas.total`; Fable 3, 2026-12-11).
  const totalAhora = datos?.total ?? null;
  const buscando = direccion.q !== '';
  // Sin nadie en el estudio no hay qué filtrar; al buscar se busca entre todas y el botón se esconde (p2-linea.js:83-86).
  const conFiltros = !!datos && !buscando && vacio?.tipo !== 'estudio';
  // En celular el buscador va con la lista (no al cargar, con error ni vacía); en computadora, siempre en la cabeza (p2-linea.js:79).
  const buscadorEnCelular = !!datos && vacio?.tipo !== 'estudio';
  return (
    <section
      data-vista="lista"
      data-filtro={direccion.filtro}
      aria-label="Alumnas"
      className={cn('@container/lista flex min-w-0 flex-col gap-4', hayLado !== true && 'lg:gap-6')}
    >
      <Cabeza antetitulo={antetituloDeLista(datos && vacio?.tipo !== 'estudio' ? totalAhora : null)} buscadorEnCelular={buscadorEnCelular} />
      {error ? (
        <ErrorDeLaLista />
      ) : !datos ? (
        <FormaDeLista />
      ) : (
        <>
          {conFiltros && <Filtros cuentas={datos.cuentas} dias={datos.dias} />}
          {/* Mientras llega la lista nueva, la de antes se queda a .6 (un hueso en cada letra brincaría). */}
          <div aria-busy={yendo || undefined} className={cn('flex flex-col gap-4 transition-opacity duration-200 ease-ui motion-reduce:transition-none', yendo && 'opacity-60', hayLado !== true && 'lg:gap-6')}>
            {vacio ? (
              <Vacio vacio={vacio} />
            ) : (
              <>
                {/* Arriba de lo encontrado (`d-et`, p2-linea.js:85): cuántas con lo buscado; el botón de filtros no está. */}
                {buscando && <h2 className={EYEBROW_CLASS}>{encontradasCon(datos.alumnas.length, direccion.q)}</h2>}
                <Filas alumnas={datos.alumnas} abierta={direccion.alumna} hoy={hoy} />
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * El título (`d-tit`, libre-d.css:55-58; `titulo`, libre-d.js:78): antetítulo, «Alumnas» y, en computadora, el buscador y
 * «Alumna nueva» en el mismo renglón en todos los estados (p2-linea.js:76-80); en celular, el «más» redondo y el buscador
 * abajo, solo con la lista (p2-linea.js:97). Bajo 35rem de caja el buscador baja a su renglón (`CABEZA`); bajo 29rem el botón queda en su «más»
 * (p2-linea.css:227-232). También la de la pantalla que no cargó (`error.tsx`, apartados A, punto 4).
 */
export function Cabeza({ antetitulo, buscadorEnCelular }: { antetitulo: string; buscadorEnCelular: boolean }) {
  const { permisos } = useContextoDeAlumnas();
  const { abrir } = useHojasDeAlumnas();
  const alta = permisos.has('alumnas.alta');
  return (
    <header className={CABEZA}>
      <TituloDeLista antetitulo={antetitulo} />
      <Buscador className={buscadorEnCelular ? undefined : 'max-lg:hidden'} />
      {alta && (
        <>
          {/* Celular: el «más» redondo (`c-ib`, libre-c.css:26). */}
          <Button variant="icono" size="icon" aria-label="Alumna nueva" className="lg:hidden" onClick={() => abrir({ tipo: 'alta' })}>
            <Plus aria-hidden className="size-[1.375rem]" />
          </Button>
          {/* Computadora: `c-bt pri b2-nv` (libre-c.css:16-17); angosta, solo su «más» de 48. */}
          <Button className="max-lg:hidden @max-[29rem]/lista:w-12 @max-[29rem]/lista:px-0" onClick={() => abrir({ tipo: 'alta' })}>
            <Plus aria-hidden className="size-[1.125rem]" />
            <span className="@max-[29rem]/lista:sr-only">Alumna nueva</span>
          </Button>
        </>
      )}
    </header>
  );
}

/**
 * Buscar al escribir (`busca`, p2-linea.js:65): 250 ms después de la última letra pone `q` en la dirección (`ir`: replace);
 * Intro la manda ya. Si la dirección cambia por fuera, la caja la sigue (`seguirLaDireccion`).
 */
function Buscador({ className }: { className?: string }) {
  const { direccion, ir, yendo } = useContextoDeAlumnas();
  const [texto, setTexto] = useState(direccion.q);
  const [sigue, setSigue] = useState<{ vista: string; mandadas: string[] }>({ vista: direccion.q, mandadas: [] });
  if (direccion.q !== sigue.vista) {
    const s = seguirLaDireccion(sigue, direccion.q);
    setSigue({ vista: s.vista, mandadas: s.mandadas });
    if (s.texto !== null) setTexto(s.texto);
  } else if (soltarLasMandadas(sigue, direccion.q, yendo) !== sigue) {
    // Lo mandado que ya no va a regresar (volvió a lo de antes antes del eco): se olvida.
    setSigue(soltarLasMandadas(sigue, direccion.q, yendo));
  }
  const ultima = sigue.mandadas.at(-1) ?? direccion.q;
  useEffect(() => {
    const q = busquedaDe(texto);
    if (q === ultima) return;
    const t = setTimeout(() => {
      setSigue((s) => ({ ...s, mandadas: [...s.mandadas, q] }));
      ir(direccionConBusqueda(direccion, q));
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [texto, ultima, direccion, ir]);
  const alMandar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = busquedaDe(texto);
    if (q === ultima) return;
    setSigue((s) => ({ ...s, mandadas: [...s.mandadas, q] }));
    ir(direccionConBusqueda(direccion, q));
  };
  return (
    <form role="search" onSubmit={alMandar} className={cn(CAJA_BUSCADOR, className)}>
      <span className="relative block">
        <LupaDelBuscador />
        <Input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Buscar a una alumna"
          placeholder="Nombre o teléfono"
          autoComplete="off"
          enterKeyHint="search"
          className={INPUT_BUSCADOR}
        />
      </span>
    </form>
  );
}

/**
 * El botón de filtros (D-43; `b4-ab`, p4-linea.css:48-55; p4-linea.js:76-78): el filtro puesto, su ícono y cuántas; al lado,
 * «Ver todas» cuando hay filtro. En celular abre una hoja «¿A quiénes quieres ver?»; en computadora la lista se despliega
 * debajo (`b4-men`, p4-linea.css:56). Elegir cierra y cambia la dirección con `ir` (replace: Atrás no recorre los filtros).
 */
function Filtros({ cuentas, dias }: { cuentas: Record<Filtro, number>; dias: DiasDeLosFiltros }) {
  const { direccion, ir } = useContextoDeAlumnas();
  const escritorio = useDesktop(); // `null` antes de saberlo: como celular
  const [abierta, setAbierta] = useState(false);
  const elegida = useRef<HTMLButtonElement>(null);
  const f = direccion.filtro;
  const puesto = f !== 'todas';
  const nombre = `${etiquetaDelBoton(f)}, ${cuantasAlumnas(cuentas[f])}`;
  const elegir = (x: Filtro) => {
    setAbierta(false);
    if (x !== f) ir(direccionConFiltro(direccion, x));
  };
  const clase = cn(
    'inline-flex min-h-12 min-w-0 items-center gap-2.5 rounded-full pr-3.5 pl-4 text-[0.9375rem] font-medium whitespace-nowrap outline-none transition-[background-color,color,scale] duration-200 ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[.975] motion-reduce:transition-none',
    puesto ? 'bg-ink text-luma-ivory' : 'bg-surface shadow-card lg:hover:bg-arena',
  );
  const dentro = (
    <>
      <Icono nombre={iconoDelBoton(f)} className="size-[1.125rem] shrink-0 @max-[21rem]/lista:hidden" />
      <span className="truncate">{etiquetaDelBoton(f)}</span>
      <i className={cn('text-[0.8125rem] font-normal not-italic', puesto ? 'opacity-75' : 'text-muted-ink')}>{cuentas[f]}</i>
      <ChevronDown
        aria-hidden
        className={cn('ml-0.5 size-4 shrink-0 transition-transform duration-200 ease-ui motion-reduce:transition-none', puesto ? 'opacity-75' : 'text-muted-ink', abierta && 'rotate-180')}
      />
    </>
  );
  // Las dos frases con número («Les quedan 7 días o menos», «30 días o más sin clase») con las reglas que trae la lista.
  const opciones = <OpcionesDeFiltro filtro={f} cuentas={cuentas} dias={dias} alElegir={elegir} elegidaRef={elegida} />;
  return (
    <div className="flex min-w-0 items-center gap-4">
      {escritorio === true ? (
        <Popover.Root open={abierta} onOpenChange={setAbierta}>
          <Popover.Trigger aria-label={nombre} className={clase}>
            {dentro}
          </Popover.Trigger>
          <Popover.Portal>
            {/* Siempre debajo del botón: con ocho ya no cabe entero en 720 de alto y se iba al lado. Si no cabe, se recorre por dentro. */}
            <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={12} collisionAvoidance={{ side: 'none', align: 'shift', fallbackAxisSide: 'none' }} className="z-40">
              <Popover.Popup
                initialFocus={elegida}
                className="max-h-(--available-height) w-[min(23.125rem,var(--available-width))] overflow-y-auto overscroll-contain rounded-[1.25rem] bg-surface px-[1.125rem] py-1 shadow-[0_18px_50px_-18px_rgba(44,44,44,.32),0_0_0_1px_var(--line)] outline-none transition-[opacity,translate] duration-200 ease-ui data-ending-style:opacity-0 data-starting-style:-translate-y-1 data-starting-style:opacity-0 motion-reduce:transition-none"
              >
                <Popover.Title className="sr-only">¿A quiénes quieres ver?</Popover.Title>
                {opciones}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ) : (
        <>
          <button type="button" aria-label={nombre} aria-haspopup="dialog" aria-expanded={abierta} onClick={() => setAbierta(true)} className={clase}>
            {dentro}
          </button>
          {/* Sin ícono, como el dibujo del bloque 4 (p4-linea.js:88; ELECCIONES-P2, 2026-12-11); con ✕ arriba (D-67: es para escoger). */}
          <HojaD33 open={abierta} onOpenChange={setAbierta} icono={null} titulo="¿A quiénes quieres ver?" centrado sinSalida botones={null}>
            {/* La tarjeta blanca de la hoja (`d-tj d-ajus`, libre-d.css:5, 94). */}
            <div className="rounded-card bg-surface px-5 py-3 shadow-card">{opciones}</div>
          </HojaD33>
        </>
      )}
      {puesto && (
        // `c-tx` (libre-c.css:23-25) sin raya: las ligas de celular no la llevan (DESIGN_RULES §6, 2026-12-11; la variante `link`).
        <Button variant="link" onClick={() => elegir('todas')}>
          Ver todas
        </Button>
      )}
    </div>
  );
}

/**
 * Los ocho (`fOps`, p4-linea.js:65-70; `d-pe`, libre-d.css:93-101; `b4-ops`, p4-linea.css:57-64): ícono en su círculo,
 * nombre, frase y cuántas. La puesta, con el círculo en carbón y su número en carbón; un 0 va siempre en gris (spec parte 2, 133).
 */
export function OpcionesDeFiltro({
  filtro,
  cuentas,
  dias,
  alElegir,
  elegidaRef,
}: {
  filtro: Filtro;
  cuentas: Record<Filtro, number>;
  dias: DiasDeLosFiltros | null;
  alElegir: (f: Filtro) => void;
  elegidaRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <div role="group" aria-label="Cuáles ver" className="flex flex-col">
      {FILTROS_DIRECCION.map((f) => {
        const on = f === filtro;
        const n = cuentas[f];
        const frase = fraseDeFiltro(f, dias);
        return (
          <button
            key={f}
            ref={on ? elegidaRef : undefined}
            type="button"
            aria-pressed={on}
            aria-label={`${NOMBRE_FILTRO[f]}. ${frase}. ${cuantasAlumnas(n)}`}
            onClick={() => alElegir(f)}
            className="group/op flex min-h-16 w-full items-center gap-3.5 border-t border-line py-2.5 text-left outline-none first:border-t-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:min-h-[3.625rem] lg:py-2"
          >
            <span
              aria-hidden
              className={cn(
                'grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-200 ease-ui motion-reduce:transition-none',
                on ? 'bg-ink text-luma-ivory' : 'bg-background shadow-[inset_0_0_0_1px_var(--line)]',
              )}
            >
              <Icono nombre={ICONO_FILTRO[f]} className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
              <b className="text-[1rem] font-medium transition-colors duration-200 lg:group-hover/op:text-em">{NOMBRE_FILTRO[f]}</b>
              <em className="text-[0.875rem] text-muted-ink not-italic lg:whitespace-nowrap">{frase}</em>
            </span>
            <i data-cuenta={n} className={cn('min-w-6 shrink-0 text-right text-[0.9375rem] not-italic', on && n > 0 ? 'font-medium text-ink' : 'text-muted-ink')}>
              {n}
            </i>
          </button>
        );
      })}
    </div>
  );
}

/** Las alumnas: en computadora con su renglón de títulos (`b2-lh`, solo de vista: el lector lee cada liga). */
function Filas({ alumnas, abierta, hoy }: { alumnas: RenglonAlumna[]; abierta: string | null; hoy: string }) {
  return (
    <div className="flex flex-col gap-2 lg:gap-1.5">
      <p aria-hidden className={cn('grid px-[1.125rem] pt-1 text-[0.75rem] leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase max-lg:hidden', COLUMNAS)}>
        <span>Alumna</span>
        <span className="hidden @min-[26.25rem]/lista:block">Le quedan</span>
        <span className="hidden @min-[44rem]/lista:block">Vence</span>
        <span className="hidden @min-[44rem]/lista:block">Su próxima clase</span>
        <span />
      </p>
      <ul className="flex flex-col gap-2 lg:gap-1.5">
        {alumnas.map((r, i) => (
          <li key={r.id}>
            <Entra i={i}>
              <FilaAlumna r={r} abierta={r.id === abierta} hoy={hoy} />
            </Entra>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Una alumna, con sus dos formas en la misma liga: celular (`b2-al`, p2-linea.css:16-25) y computadora (`b2-lr`, :27-38).
 * Tocarla la recuerda (`recordarAlumna`, A4) y abre su ficha con `abrirFicha` (push; con otra abierta, la cambia); con
 * Ctrl, ⌘, Mayús o el botón de en medio, en otra pestaña. La abierta va en arena y sin sombra (`.on`, :17, :30, :248).
 */
function FilaAlumna({ r, abierta, hoy }: { r: RenglonAlumna; abierta: boolean; hoy: string }) {
  const { direccion, abrirFicha } = useContextoDeAlumnas();
  const sena = senaDeAlumna(r.sena);
  const detalle = detalleDeAlumna(r);
  const barra = r.desde ? null : barraDeAlumna(r); // en «No han vuelto» siempre iría vacía, y el dibujo no la trae
  const nombre = `${r.name} ${r.lastName}`.trim();
  const idDetalle = `lista-detalle-${r.id}`;
  const alTocar = (e: MouseEvent<HTMLAnchorElement>) => {
    recordarAlumna({ id: r.id, name: r.name, lastName: r.lastName });
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    abrirFicha(r.id);
  };
  const foto = <Avatar name={r.name} src={r.image} className="size-10 text-[0.9375rem]" sinFoto={abierta ? 'bg-surface' : undefined} />;
  return (
    <Link
      href={hrefDeLaLista(direccion, r.id)}
      scroll={false}
      onClick={alTocar}
      aria-current={abierta ? 'true' : undefined}
      aria-label={sena ? `${nombre}, ${sena.texto}` : nombre}
      // El nombre y la seña son su nombre; el detalle a la vista («Le quedan 5 de 8 · vence el 20 dic»), su descripción.
      aria-describedby={describedBy(detalle !== null && idDetalle)}
      className={cn(
        'group/fila block rounded-[1.375rem] text-left outline-none transition-[scale,background-color,box-shadow] duration-200 ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[.975] motion-reduce:transition-none',
        abierta ? 'bg-arena shadow-none' : 'bg-surface shadow-card lg:hover:bg-arena',
      )}
    >
      <span className="flex min-h-[4.75rem] items-center gap-3 px-3.5 py-3 lg:hidden">
        {foto}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-[1.3]">
          <b className="truncate text-[1.0625rem] font-medium">{nombre}</b>
          {sena && detalle && r.desde ? (
            <SenaDesde sena={sena} detalle={detalle} id={idDetalle} className="text-[0.875rem]" />
          ) : (sena || detalle) && (
            <span className="truncate text-[0.875rem] text-muted-ink">
              {sena && <MarcaDeSena sena={sena} />}
              {sena && detalle && ' · '}
              <span id={idDetalle}>{detalle}</span>
            </span>
          )}
          {barra !== null && <Barra pct={barra} abierta={abierta} className="mt-1.5" />}
        </span>
        <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" />
      </span>
      <span className={cn('grid min-h-[4.25rem] items-center px-[1.125rem] py-2.5 text-[0.9375rem] max-lg:hidden', COLUMNAS)}>
        <span className="flex min-w-0 items-center gap-3">
          {foto}
          <span className="flex min-w-0 flex-col leading-[1.3]">
            <b className="truncate text-[1rem] font-medium">{nombre}</b>
            {sena && detalle && r.desde ? (
              <SenaDesde sena={sena} detalle={detalle} className="text-[0.8125rem]" />
            ) : sena && (
              <em className="text-[0.8125rem] whitespace-nowrap text-muted-ink not-italic">
                <MarcaDeSena sena={sena} />
              </em>
            )}
          </span>
        </span>
        <span className="hidden min-w-0 flex-col-reverse gap-1.5 @min-[26.25rem]/lista:flex">
          {barra !== null && <Barra pct={barra} abierta={abierta} />}
          <em className="text-[0.8125rem] whitespace-nowrap text-muted-ink not-italic">{quedanEnTabla(r)}</em>
        </span>
        <span className="hidden whitespace-nowrap @min-[44rem]/lista:block">{venceEnTabla(r, hoy)}</span>
        <span className="hidden whitespace-nowrap @min-[44rem]/lista:block">{proximaDeAlumna(r.proxima, hoy)}</span>
        {/* Al pasar el ratón la flecha avanza 4 y se pone carbón (p5-v2.css:284-285). */}
        <ChevronRight
          aria-hidden
          className="size-[1.125rem] text-muted-ink transition-[translate,color] duration-200 ease-ui group-hover/fila:translate-x-1 group-hover/fila:text-ink motion-reduce:transition-none"
        />
      </span>
    </Link>
  );
}

/** La seña: ícono de 16 en tierra y la palabra en carbón 500, sin relleno (`b2-mk`, p2-linea.css:5-6). */
function MarcaDeSena({ sena }: { sena: SenaDeAlumna }) {
  return (
    <span data-sena={sena.tipo} className="inline-flex items-center gap-1 align-bottom font-medium whitespace-nowrap text-ink">
      <Icono nombre={sena.icono} className="size-4 shrink-0 text-em" />
      {sena.texto}
    </span>
  );
}

/**
 * «Sin clases · desde el 10 feb», en «No han vuelto» (`.z-al .r-nm em` y `.z-se`, rep-r.css:198-201 y
 * rep-comun.css:27: 14, 13 en computadora), con el mes corto (usuario, 2026-12-28): a 390 cabe en uno. Entre los dos, lo que
 * mide « · » en Outfit (.546em). Si con la letra más grande no cabe, la fecha baja entera al renglón de abajo; su punto queda
 * fuera de la caja.
 */
function SenaDesde({ sena, detalle, id, className }: { sena: SenaDeAlumna; detalle: string; id?: string; className: string }) {
  return (
    <span data-desde className={cn('flex flex-wrap gap-x-[.546em] overflow-hidden text-muted-ink', className)}>
      <MarcaDeSena sena={sena} />
      <span id={id} className="relative before:absolute before:-left-[.546em] before:w-[.546em] before:text-center before:content-['·']">
        {detalle}
      </span>
    </span>
  );
}

/** La barrita de lo que le queda (`b2-ba`, p2-linea.css:8-11): 4 de alto, arena con carbón; en la abierta, el fondo a .14. */
function Barra({ pct, abierta, className }: { pct: number; abierta: boolean; className?: string }) {
  return (
    <i aria-hidden className={cn('block h-1 overflow-hidden rounded-[4px]', abierta ? 'bg-ink/14' : 'bg-arena', className)}>
      <span className="block h-full rounded-[4px] bg-ink" style={{ width: `${pct}%` }} />
    </i>
  );
}

/** Los tres vacíos (spec 7; `tropiezo`, `b2-nada` y `b1-nva`, p2-linea.js:82,86; `b4-nad`, p4-linea.js:47). */
function Vacio({ vacio }: { vacio: VacioDeLista }) {
  const { permisos } = useContextoDeAlumnas();
  const { abrir } = useHojasDeAlumnas();
  const alta = permisos.has('alumnas.alta');
  if (vacio.tipo === 'estudio') {
    return (
      <Tropiezo
        icono={<Users aria-hidden />}
        titulo="Todavía no hay alumnas"
        accion={alta && <Button variant="outline" onClick={() => abrir({ tipo: 'alta' })}>Alumna nueva</Button>}
      />
    );
  }
  if (vacio.tipo === 'filtro') {
    return (
      <div className="flex flex-col items-center gap-1 px-2 py-10 text-center">
        <CircleCheck aria-hidden className="mb-1.5 size-7 text-em" strokeWidth={1.8} />
        <h2 className="font-sans text-[1.0625rem] font-medium">Nadie por aquí</h2>
        <p className="text-[0.875rem] text-muted-ink">Ahora no hay ninguna alumna en este grupo.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 lg:w-[27.5rem] lg:max-w-full lg:self-center">
      <Tropiezo icono={<Search aria-hidden />} titulo={`No hay nadie con «${vacio.q}»`} texto="Prueba con su apellido o con su teléfono." className="px-2 pt-7 pb-3" />
      {alta && (
        <button
          type="button"
          onClick={() => abrir({ tipo: 'alta' })}
          className="group/nva flex min-h-16 w-full items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 text-left shadow-card outline-none transition-[scale,background-color] duration-200 ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[.975] motion-reduce:transition-none lg:hover:bg-arena"
        >
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full text-em shadow-[inset_0_0_0_1.5px_var(--line-2)]">
            <Plus className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
            <b className="text-[1.0625rem] font-medium">Es una alumna nueva</b>
            <em className="truncate text-[0.875rem] text-muted-ink not-italic">Darla de alta</em>
          </span>
          <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink transition-[translate,color] duration-200 ease-ui group-hover/nva:translate-x-1 group-hover/nva:text-ink motion-reduce:transition-none" />
        </button>
      )}
    </div>
  );
}

/** El error al cargar, con los textos del dibujo (`p2-linea.js:81`): «Intentar de nuevo» vuelve a pedir la pantalla. */
function ErrorDeLaLista() {
  const router = useRouter();
  // Primero ve si el servidor contesta (sin red, Next cambiaría la página por la del navegador): el de B2.
  const [pendiente, reintentar] = useReintentar(() => router.refresh());
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo="No pudimos traer a las alumnas"
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={reintentar}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
