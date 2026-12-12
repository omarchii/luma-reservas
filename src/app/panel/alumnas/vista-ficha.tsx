'use client';

import { Calendar, Check, ChevronDown, CircleCheck, CircleX, Clock, Pencil, RotateCcw, Ticket, WifiOff, X, type LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Tropiezo, useReintentar } from '@/app/panel/clases/tropiezo';
import { Avatar } from '@/components/kit/avatar';
import { Entra } from '@/components/kit/entra';
import { Button } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import type { Ficha } from '@/lib/equipo/ficha';
import {
  CLASES_A_LA_VISTA,
  SECCIONES_FICHA,
  accionesDeFicha,
  alumnaDesde,
  clasesDeLaFicha,
  lineasDeFila,
  paqueteDeLaFicha,
  renglonDeClase,
  resumenDeClases,
  type AccionDeFicha,
  type CirculoDeFicha,
  type EstadoDeClase,
  type SeccionFicha,
} from '@/lib/panel/alumnas/ficha';
import { ICONO_DE_SENA, senaDeAlumna } from '@/lib/panel/alumnas/sena';
import { recordarAlumna } from '@/lib/panel/ultimas-alumnas';
import { cn } from '@/lib/utils';
import { type HojaDeAlumnas, useContextoDeAlumnas, useHojasDeAlumnas } from './contexto';
import { FichaDatos } from './ficha-datos';
import { FichaHistorial } from './ficha-historial';
import { FichaNota } from './ficha-nota';

export type VistaFichaProps = { ficha: Ficha | null; error: string | null };

/*
 * La ficha de una alumna (spec del panel, parte 1, sección 7; bloque 2, `ficha-cel` y `ficha-pc`, modo `'acord'`). Dónde va
 * (junto a la lista en computadora, sola en celular y sin lugar para dos) lo decide `AlumnasVista` (tarea 5); aquí, lo de
 * adentro. «Alumnas › Sofía» y la ✕ **no** los pide esta vista: los pide `AlumnasVista` (`useHijaAbierta`, una sola llamada
 * y siempre, con `migasDeLaFicha`), porque esta solo se monta con ficha.
 *
 * Dos anchos (spec 3, «Todo se adapta al espacio que tiene»): junto a la lista, en la columna de `ConLado`, va apretada como
 * el dibujo (`.pc .d-de2`, p2-linea.css:280-306); sin columna (celular, tableta, y computadora sin lugar para dos: 1024 con
 * el menú abierto y la letra grande) toma el lugar de la lista con sus medidas de siempre. Lo apretado va dos veces, con
 * `@min-[56rem]:` y con `lg:@min-[43rem]:`, que miden el `div` `@container` de `ConLado` con el corte de su rejilla
 * (`AlumnasVista`: `bajo`, 43rem, en computadora; `ancho`, 56rem, en el armazón del celular), no la ventana: por eso **nada
 * de adentro de la ficha se marca `@container` sin nombre**. Lo que es de toda la computadora (el relleno de 24 de la tarjeta, el círculo de
 * acción sobre marfil, lo que cambia al pasar el ratón) va con `lg:`. Que la ficha alta baje por su cuenta en la columna
 * (p2-linea.css:244-247) es del `div[data-columna="ficha"]` de la tarea 5. Las medidas, en rem: crecen con la letra de Cuenta.
 */

/** Los íconos del dibujo (`EST2`, p2-linea.js:118: okc, xc, reloj, cal, ren). */
const ICONO_CLASE: Record<EstadoDeClase, LucideIcon> = { reservada: Calendar, llego: CircleCheck, falto: CircleX, tarde: Clock, regresada: RotateCcw };
/** `accF`, p2-linea.js:142: cal, boleto, lápiz. */
const ICONO_ACCION: Record<AccionDeFicha['clave'], LucideIcon> = { reservar: Calendar, vender: Ticket, ajustar: Pencil };

const nombreDe = (f: Ficha) => `${f.alumna.name} ${f.alumna.lastName}`.trim();

export function VistaFicha({ ficha, error }: VistaFichaProps) {
  // `abriendo` (tarea 5): solo mientras `abrirFicha` trae otra ficha. Buscar o filtrar la lista (`yendo`) no toca la ficha:
  // ni la vuelve forma ni cierra la sección abierta.
  const { direccion, abriendo } = useContextoDeAlumnas();
  const idNombre = useId();
  // Entre las últimas abiertas del aparato (A4), venga de donde venga: la lista, una clase, un aviso o una liga. Solo el id,
  // el nombre y el apellido.
  const id = ficha?.alumna.id;
  const name = ficha?.alumna.name;
  const lastName = ficha?.alumna.lastName;
  useEffect(() => {
    if (id) recordarAlumna({ id, name: name ?? '', lastName: lastName ?? '' });
  }, [id, name, lastName]);

  // El nombre de la zona no es «La ficha» (ese es el de la columna, la `aside` de `ConLado`): con ficha, el de la alumna;
  // cargando o con error, «Su ficha».
  if (error)
    return (
      <article data-vista="ficha" data-alumna={direccion.alumna ?? ''} aria-label="Su ficha">
        <ErrorDeFicha />
      </article>
    );
  if (!ficha || abriendo) return <Cargando alumna={direccion.alumna ?? ''} />;

  // El día de Cancún con que el servidor leyó la ficha (`Ficha.hoy`), no el reloj del navegador: el servidor y el navegador
  // pintan lo mismo («Hoy», «Mañana», «Alumna desde hoy», «Vence hoy») aunque sea poco antes de medianoche.
  const hoy = ficha.hoy;
  return (
    <article data-vista="ficha" data-alumna={ficha.alumna.id} aria-labelledby={idNombre} className="pb-6 @min-[56rem]:pb-5 lg:@min-[43rem]:pb-5">
      {/* Entre piezas: 16; en la columna, 10 (p2-linea.css:280). */}
      <Entra key={ficha.alumna.id} className="flex flex-col gap-4 @min-[56rem]:gap-2.5 lg:@min-[43rem]:gap-2.5">
        <Cabecera f={ficha} hoy={hoy} idNombre={idNombre} />
        <TarjetaPaquete f={ficha} hoy={hoy} />
        <Acciones f={ficha} />
        <Secciones key={ficha.alumna.id} f={ficha} hoy={hoy} />
        {/* Siempre, con las secciones cerradas también: fuera de ellas (la llena la tarea 8). */}
        <FichaNota ficha={ficha} />
      </Entra>
    </article>
  );
}

/** Un hueso de la forma de carga (`c-hueso`, libre-c.css:49: hueso, radio 8, late de 1 a .55 en 1,4 s; quieto con movimiento reducido). */
function Hueso({ ancho, alto, redondo, quieto }: { ancho: string; alto: number; redondo?: boolean; quieto: boolean | null }) {
  return (
    <motion.span
      aria-hidden
      data-hueso=""
      className={cn('block bg-hueso', redondo ? 'rounded-full' : 'rounded-[0.5rem]')}
      style={{ width: ancho, height: `${alto / 16}rem` }}
      animate={quieto ? undefined : { opacity: [1, 0.55, 1] }}
      transition={quieto ? undefined : { duration: 1.4, ease: CURVA_UI, repeat: Infinity }}
    />
  );
}

/**
 * Cargando su ficha, con la forma del dibujo (`fichaP`, paso `carga`, p2-linea.js:207): la cabecera (la foto, el nombre al 60 %
 * y un renglón al 44 %) y la tarjeta del paquete (12 al 40 %, 30 al 56 % y 44 a todo lo ancho).
 */
function Cargando({ alumna }: { alumna: string }) {
  const quieto = useReducedMotion();
  return (
    <article data-vista="ficha" data-alumna={alumna} aria-label="Su ficha" aria-busy="true" className="flex flex-col gap-4 pb-6 @min-[56rem]:gap-2.5 lg:@min-[43rem]:gap-2.5 @min-[56rem]:pb-5 lg:@min-[43rem]:pb-5">
      <p role="status" className="sr-only">
        Cargando su ficha…
      </p>
      <div className="flex flex-col items-center gap-3 @min-[56rem]:gap-2 lg:@min-[43rem]:gap-2">
        {/* Un círculo de 64 también en la columna (`hueso('64px', 64)`, p2-linea.js:207; Fable 10: salía de 52 × 64). */}
        <Hueso ancho="4rem" alto={64} redondo quieto={quieto} />
        <Hueso ancho="60%" alto={26} quieto={quieto} />
        <Hueso ancho="44%" alto={14} quieto={quieto} />
      </div>
      {/* Cada hueso con sus 10 de arriba (`.c-hueso{margin-top:10px}`, libre-c.css:49), también el primero. */}
      <div className="flex flex-col gap-2.5 rounded-card bg-surface p-5 shadow-card lg:p-6 [&>[data-hueso]:first-child]:mt-2.5">
        <Hueso ancho="40%" alto={12} quieto={quieto} />
        <Hueso ancho="56%" alto={30} quieto={quieto} />
        <Hueso ancho="100%" alto={44} quieto={quieto} />
      </div>
    </article>
  );
}

/** «No pudimos abrir su ficha» (`fichaP`, paso `error`, p2-linea.js:208, con su texto); «Intentar de nuevo» vuelve a leer la página, como `ErrorAlCargar` de Clases. */
function ErrorDeFicha() {
  const router = useRouter();
  const [pendiente, reintentar] = useReintentar(() => router.refresh());
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo="No pudimos abrir su ficha"
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={reintentar}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}

/**
 * Foto o inicial, nombre, «Alumna desde …» y la seña (`cabF`; `.b2-ca.cen`, p2-linea.css:97-107; foto `.b1-avg`,
 * p1-linea.css:142). En la columna (p2:280-286): foto 52, nombre 26, aire 8 y 2. En la columna con menos de 790 de alto
 * (p2:297-302), el nombre a su lado; el alto es el de la ventana (media query), el ancho el del contenedor. A 1280 × 800
 * va debajo, como el dibujo; con la nota la ficha baja unos px por su cuenta (lo aceptó el usuario el 2026-12-12: la columna
 * empieza unos 124 px más abajo que en el dibujo, por la barra de arriba y «dónde estás», y el armazón no se toca).
 */
function Cabecera({ f, hoy, idNombre }: { f: Ficha; hoy: string; idNombre: string }) {
  const desde = alumnaDesde(f.alumna.memberSince, hoy, f.clasesTomadas);
  const sena = senaDeAlumna(f.sena); // la misma que la lista de la 6 (tarea 5, `sena.ts`)
  const IconoSena = sena ? ICONO_DE_SENA[sena.icono] : null;
  return (
    <header
      data-ficha="cabecera"
      className="flex flex-col items-center gap-3 text-center @min-[56rem]:gap-2 lg:@min-[43rem]:gap-2 @min-[56rem]:[@media(max-height:789px)]:flex-row lg:@min-[43rem]:[@media(max-height:789px)]:flex-row @min-[56rem]:[@media(max-height:789px)]:gap-3.5 lg:@min-[43rem]:[@media(max-height:789px)]:gap-3.5 @min-[56rem]:[@media(max-height:789px)]:text-left lg:@min-[43rem]:[@media(max-height:789px)]:text-left"
    >
      <span data-ficha="foto" className="shrink-0">
        <Avatar name={nombreDe(f)} src={f.alumna.image} className="size-16 text-[1.5rem] @min-[56rem]:size-[3.25rem] lg:@min-[43rem]:size-[3.25rem] @min-[56rem]:text-[1.25rem] lg:@min-[43rem]:text-[1.25rem]" />
      </span>
      <div className="flex min-w-0 flex-col items-center gap-1 @min-[56rem]:gap-0.5 lg:@min-[43rem]:gap-0.5 @min-[56rem]:[@media(max-height:789px)]:items-start lg:@min-[43rem]:[@media(max-height:789px)]:items-start">
        <h2 id={idNombre} className="font-heading text-[1.75rem] leading-[1.1] font-normal tracking-[-0.02em] @min-[56rem]:text-[1.625rem] lg:@min-[43rem]:text-[1.625rem]">
          {nombreDe(f)}
        </h2>
        {desde ? <p className="text-[0.875rem] text-muted-ink">{desde}</p> : null}
        {sena && IconoSena ? (
          <span className="inline-flex items-center gap-1 text-[0.875rem] font-medium whitespace-nowrap text-ink">
            <IconoSena aria-hidden className="size-4 text-em" strokeWidth={1.8} />
            {sena.texto}
          </span>
        ) : null}
      </div>
    </header>
  );
}

/**
 * Su paquete (`paqC`; `.b2-pq` p2:109-111, `.b2-cs` 118-127, `.b2-ley` 128-129, `.b2-cola` 112-113, `.b2-cen` 114-116 y 243).
 * El relleno: 20; en computadora, 24 (`.pc .d-tj`, libre-d.css:63); en la columna, 16 arriba y abajo (p2:287). Las dos de
 * computadora no se pisan (`lg:@max-[43rem]` / `lg:@min-[43rem]`), para no depender del orden de las variantes en el CSS.
 */
function TarjetaPaquete({ f, hoy }: { f: Ficha; hoy: string }) {
  // Con `f.puede` y `f.clases`: el perdido del vencido también se toca con Recepción, y dice cuándo fue. Sin paquete, el
  // primero por empezar en grande o «Aún sin paquete» (apartados A, aprobado el 2026-12-12).
  const pq = paqueteDeLaFicha(f, hoy);
  // Un renglón por paquete que espera o está por empezar (`a-fila`, «Un renglón por paquete», punto 2).
  const fila = lineasDeFila(f);
  return (
    <section
      aria-label="Su paquete"
      className="flex flex-col items-center gap-3 rounded-card bg-surface p-5 text-center shadow-card lg:px-6 lg:@max-[43rem]:py-6 @min-[56rem]:gap-2 lg:@min-[43rem]:gap-2 @min-[56rem]:py-4 lg:@min-[43rem]:py-4"
    >
      <p className="text-[0.75rem] leading-[1.5] font-semibold tracking-[0.2em] text-muted-ink uppercase">{pq.etiqueta}</p>
      <h3 className="-mt-1.5 font-heading text-[1.875rem] leading-[1.1] font-normal tracking-[-0.02em] @min-[56rem]:-mt-1 lg:@min-[43rem]:-mt-1 @min-[56rem]:text-[1.75rem] lg:@min-[43rem]:text-[1.75rem]">{pq.titulo}</h3>
      {pq.circulos.length > 0 ? <Circulos circulos={pq.circulos} columnas={pq.columnas} /> : null}
      {pq.barra !== null ? (
        // El Ilimitado (llena) o más de 24 clases (`CIRCULOS_MAX`): la otra forma del dibujo (`barra2`, `.b2-ba.gr`,
        // p2-linea.css:8-10): 8 de alto, arena, con lo que le queda en carbón. Lo dice el título; la barra no se lee.
        <span aria-hidden className="block h-2 w-full overflow-hidden rounded-full bg-arena">
          <span className="block h-full rounded-full bg-ink" style={{ width: `${pq.barra}%` }} />
        </span>
      ) : null}
      {pq.leyenda ? (
        // `.ley` (linea.css:60-62 de lo apartado): con una que se toca, la ✕ en tierra y qué hacer; si ninguna se toca (quien
        // mira no puede devolver), solo «Clase perdida» con la ✕ apagada, como su círculo (`.ley.quieta`, punto 1).
        <p className="flex items-center justify-center gap-1.5 text-[0.8125rem] leading-[1.3] text-muted-ink">
          <X aria-hidden className={cn('size-[0.9375rem] shrink-0', pq.leyenda === 'tocar' ? 'text-em' : 'text-[rgba(44,44,44,.6)]')} strokeWidth={2.2} />
          {pq.leyenda === 'tocar' ? 'Clase perdida: tócala para devolvérsela.' : 'Clase perdida'}
        </p>
      ) : null}
      {/* Después de los círculos y su leyenda, como el dibujo (`circ2` y luego `b2-pq-s`, p2-linea.js:134). */}
      {pq.sub ? <p className="text-[0.875rem] leading-[1.35] text-muted-ink">{pq.sub}</p> : null}
      {fila.map((l, i) => {
        const Icono = l.icono === 'boleto' ? Ticket : Calendar;
        return (
          // La clave es la del paquete: el mismo paquete comprado dos veces da dos renglones con el mismo texto. La raya solo
          // arriba del primero; los que siguen van 6 más cerca, sin raya (`.cola+.cola`, linea.css:65 de lo apartado).
          <p key={l.id} className={cn('flex w-full items-start justify-center gap-2 text-left text-[0.875rem] leading-[1.35]', i === 0 ? 'border-t border-line pt-3' : '-mt-1.5')}>
            <Icono aria-hidden className="mt-px size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
            <span>{l.texto}</span>
          </p>
        );
      })}
    </section>
  );
}

/** Un círculo por clase (`circ2`): tomada en carbón con palomita, reservada en arena, perdida con ✕ (se toca para devolverla si se puede), la que queda vacía. */
function Circulos({ circulos, columnas }: { circulos: CirculoDeFicha[]; columnas: number }) {
  const { abrir } = useHojasDeAlumnas();
  // 30 de lado (`.b2-cs`); con la letra «Más grande» en un celular angosto, la rejilla no cabe: los círculos se achican
  // parejo (las columnas van de 0 a 30) en vez de salirse de la tarjeta.
  const base = 'grid aspect-square w-full place-items-center rounded-full';
  return (
    <div
      role="group"
      aria-label={`Sus ${circulos.length} clases, una por círculo`}
      className="grid self-stretch justify-center gap-x-1.5 gap-y-2 py-1"
      style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1.875rem))` }}
    >
      {circulos.map((c, i) =>
        c.tocable && c.bookingId ? (
          <button
            key={c.bookingId}
            type="button"
            aria-label={c.etiqueta}
            aria-haspopup="dialog"
            onClick={() => abrir({ tipo: 'devolver', bookingId: c.bookingId! })}
            className={cn(
              base,
              'relative text-em shadow-[inset_0_0_0_1.5px_var(--em)] transition-transform duration-150 ease-ui after:absolute after:-inset-x-[3px] after:-inset-y-[7px] active:scale-[.92] motion-reduce:transition-none motion-reduce:active:scale-100 lg:hover:bg-em lg:hover:text-white',
            )}
          >
            <X aria-hidden className="size-3.5" strokeWidth={2.4} />
          </button>
        ) : (
          <span
            key={c.bookingId ?? `queda-${i}`}
            className={cn(
              base,
              c.estado === 'tomada' && 'bg-ink text-background',
              c.estado === 'reservada' && 'bg-arena',
              // El perdido que quien mira no puede devolver: apagado en gris, se lee como dato; la tierra se queda para lo que
              // se toca (`.cs .per.quieta`, linea.css:59 de lo apartado; punto 1, aprobado el 2026-12-12).
              c.estado === 'perdida' && 'text-[rgba(44,44,44,.6)] shadow-[inset_0_0_0_1.5px_rgba(44,44,44,.3)]',
              c.estado === 'queda' && 'shadow-[inset_0_0_0_1.5px_rgba(44,44,44,.3)]',
            )}
          >
            <span className="sr-only">{c.etiqueta}</span>
            {c.estado === 'tomada' ? <Check aria-hidden className="size-3.5" strokeWidth={2.4} /> : null}
            {c.estado === 'perdida' ? <X aria-hidden className="size-3.5" strokeWidth={2.4} /> : null}
          </span>
        ),
      )}
    </div>
  );
}

/**
 * Lo que se hace con ella, en círculos (`accF`; `.d-cir` libre-d:287-293, `.pocos` 442-443, `d-fx` 537-538, `.b1-cir`
 * p1:158-161, `.b2-cir` p2:131-132 y 290): círculo de 56 blanco con sombra (en computadora, marfil con raya y arena al
 * pasar el ratón); al tocar baja a .92.
 */
function Acciones({ f }: { f: Ficha }) {
  const { abrir } = useHojasDeAlumnas();
  const acciones = accionesDeFicha(f);
  if (acciones.length === 0) return null;
  const pocos = acciones.length < 3;
  const hojaDe = (a: AccionDeFicha): HojaDeAlumnas =>
    a.clave === 'ajustar' ? { tipo: 'ajustar', packageId: a.packageId! } : a.clave === 'reservar' ? { tipo: 'reservar' } : { tipo: 'vender' };
  return (
    <div className={cn('my-0.5 @min-[56rem]:my-0 lg:@min-[43rem]:my-0', pocos ? 'flex justify-center gap-7' : 'grid grid-cols-3 gap-1')}>
      {acciones.map((a) => {
        const Icono = ICONO_ACCION[a.clave];
        return (
          <button
            key={a.clave}
            type="button"
            aria-haspopup="dialog"
            onClick={() => abrir(hojaDe(a))}
            className={cn('group flex flex-col items-center gap-2 py-0.5 text-center', pocos ? 'min-w-[4.75rem]' : 'min-h-[5.25rem]')}
          >
            <span className="grid size-14 place-items-center rounded-full bg-surface shadow-card transition-transform duration-150 ease-ui group-active:scale-[.92] group-active:bg-arena motion-reduce:transition-none motion-reduce:group-active:scale-100 lg:bg-background lg:shadow-[inset_0_0_0_1px_var(--line)] lg:group-hover:bg-arena">
              <Icono aria-hidden className="size-5" strokeWidth={1.8} />
            </span>
            <b className="text-[0.8125rem] leading-[1.25] font-medium">{a.texto}</b>
          </button>
        );
      })}
    </div>
  );
}

/** Las tres secciones que se abren, una a la vez, todas cerradas al abrir (`cuerpoF` modo `'acord'`, `p2-linea.js:187`; `.b2-ac` p2:134-142, 291, 304-306). */
function Secciones({ f, hoy }: { f: Ficha; hoy: string }) {
  const [abierta, setAbierta] = useState<SeccionFicha | null>(null);
  return (
    <>
      {SECCIONES_FICHA.map((s) => (
        <Seccion
          key={s.clave}
          clave={s.clave}
          titulo={s.titulo}
          resumen={s.clave === 'clases' ? resumenDeClases(f.clases) : s.resumen}
          abierta={abierta === s.clave}
          alTocar={() => setAbierta((a) => (a === s.clave ? null : s.clave))}
        >
          {s.clave === 'clases' ? <SusClases f={f} hoy={hoy} /> : s.clave === 'historial' ? <FichaHistorial ficha={f} /> : <FichaDatos ficha={f} />}
        </Seccion>
      ))}
    </>
  );
}

function Seccion(p: { clave: SeccionFicha; titulo: string; resumen: string; abierta: boolean; alTocar: () => void; children: ReactNode }) {
  const cuerpo = useId();
  const quieto = useReducedMotion();
  return (
    <section data-seccion={p.clave} className="overflow-hidden rounded-card bg-surface shadow-card">
      <button
        type="button"
        aria-expanded={p.abierta}
        aria-controls={p.abierta ? cuerpo : undefined}
        onClick={p.alTocar}
        className="group flex min-h-[4.5rem] w-full items-center gap-3 px-5 py-3.5 text-left @min-[56rem]:min-h-[3.375rem] lg:@min-[43rem]:min-h-[3.375rem] @min-[56rem]:py-2 lg:@min-[43rem]:py-2"
      >
        <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
          <b className="text-[1.0625rem] font-medium @min-[56rem]:text-[0.9375rem] lg:@min-[43rem]:text-[0.9375rem] lg:group-hover:text-em">{p.titulo}</b>
          <em className="truncate text-[0.875rem] text-muted-ink not-italic @min-[56rem]:text-[0.8125rem] lg:@min-[43rem]:text-[0.8125rem]">{p.resumen}</em>
        </span>
        <ChevronDown
          aria-hidden
          className={cn('size-[1.125rem] shrink-0 text-muted-ink transition-transform duration-[250ms] ease-ui motion-reduce:transition-none', p.abierta && 'rotate-180')}
        />
      </button>
      {p.abierta ? (
        <motion.div
          id={cuerpo}
          initial={quieto ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: CURVA_UI }}
          className="flex flex-col px-5 pb-3.5"
        >
          {p.children}
        </motion.div>
      ) : null}
    </section>
  );
}

/** «Sus clases» (`secClases`; `.b2-cl` p2:146-151, `.d-ci` libre-d:20-21, `.b2-nd` 163, `.b2-mas` 162, `.c-tx` libre-c:23-25). */
function SusClases({ f, hoy }: { f: Ficha; hoy: string }) {
  const { abrir } = useHojasDeAlumnas();
  const [todas, setTodas] = useState(false);
  const lista = clasesDeLaFicha(f.clases);
  // El vacío de «Lo que ha pasado» (`.nd`, apartados B: «Sus clases» sigue a sus estados); cargar y fallar los trae la ficha.
  if (lista.length === 0) return <p className="pt-1.5 pb-2.5 text-[0.9375rem] text-muted-ink">Todavía no reserva ninguna clase.</p>;
  const ver = todas ? lista : lista.slice(0, CLASES_A_LA_VISTA);
  return (
    <>
      <ul className="flex flex-col divide-y divide-line">
        {ver.map((c) => {
          const r = renglonDeClase(c, hoy, f.puede);
          const Icono = ICONO_CLASE[r.estado];
          return (
            <li key={r.bookingId} data-booking={r.bookingId} className="flex min-h-[3.875rem] items-center gap-3 py-2">
              {/* El ícono en su círculo de 40 (`ci`, `.d-ci`): marfil con raya fina. */}
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
                <Icono className="size-5" strokeWidth={1.8} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
                <b className="text-[0.9375rem] font-medium">{r.titulo}</b>
                <em className="text-[0.8125rem] text-muted-ink not-italic">{r.detalle}</em>
              </span>
              {r.boton ? (
                // `c-tx` (libre-c.css:23-25): la variante `link` de la 3d, a la derecha.
                <Button
                  variant="link"
                  aria-haspopup="dialog"
                  className="ml-auto shrink-0"
                  onClick={() => abrir(r.boton === 'cambiar' ? { tipo: 'cambiar', bookingId: r.bookingId } : { tipo: 'devolver', bookingId: r.bookingId })}
                >
                  {r.boton === 'cambiar' ? 'Cambiarla' : 'Devolver'}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {lista.length > ver.length ? (
        <Button variant="link" className="-mb-1.5 self-start" onClick={() => setTodas(true)}>
          Ver las {lista.length}
        </Button>
      ) : null}
    </>
  );
}
