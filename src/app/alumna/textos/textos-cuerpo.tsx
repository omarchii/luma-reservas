'use client';

import { CalendarCheck, CloudOff, FileText, MessageSquare, Pencil, TriangleAlert } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { aTextLink } from '@/components/alumna/text-link';
import { describedBy } from '@/lib/aria-campo';
import type { Pendientes } from '@/lib/alumna/textos-pendientes';
import { saludoTextos, textoAcepto, tituloDeTextos, valeDesde } from '@/lib/alumna/textos-ruta';
import { cn } from '@/lib/utils';

export type LecturaPendientes = { tipo: 'cargando' } | { tipo: 'nocarga' } | { tipo: 'lista'; datos: Pendientes };

type Props = {
  nombre: string;
  lectura: LecturaPendientes;
  guardando: boolean;
  error: string | null;
  /** La liga de «Escríbenos» (WhatsApp, correo o teléfono del estudio); sin contacto, null y no sale. */
  escribenos: string | null;
  alAceptar: () => void;
  alLeer: (documento: 'terminos' | 'privacidad') => void;
  alSalir: () => void;
  alReintentar: () => void;
};

const ERROR_ID = 'textos-error';
/** Una liga suelta del dibujo (`.c-tx`): 6 px entre el ícono y la palabra; el ícono de 18 en tierra. */
const LIGA = cn(aTextLink, 'gap-1.5 [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-em');

/** El ícono de arriba, en su círculo blanco (`b1em`, p1-linea.css:16-17): 56, ícono de 26 en tierra, 4 px más pegado al título. */
export function IconoArriba({ icono: Icono, className }: { icono: typeof FileText; className?: string }) {
  return (
    <span aria-hidden className={cn('-mb-1 grid size-14 shrink-0 place-items-center self-center rounded-full bg-(--a-card) text-em shadow-(--a-card-shadow)', className)}>
      <Icono className="size-[26px]" strokeWidth={1.6} />
    </span>
  );
}

/** Un renglón chico al centro, con su ícono en tierra (`b1-pie`, p1-linea.css:43-45). */
export function Pie({ icono: Icono, children, className }: { icono: typeof FileText; children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-center justify-center gap-2 text-center text-[14px] leading-[1.35] text-(--a-txt2)', className)}>
      <Icono aria-hidden className="size-[18px] shrink-0 text-em" strokeWidth={1.8} />
      <span>{children}</span>
    </p>
  );
}

/** Un hueso de «cargando» (`c-hueso`, libre-c.css:49): radio 8 y 10 px más abajo; late como los de la alumna (`a-sk`). */
function Hueso({ className }: { className: string }) {
  return <i aria-hidden className={cn('a-sk mt-2.5 rounded-[8px]', className)} />;
}

/**
 * «Aceptar los textos» (bloque 6, `textos6`; spec 10). Celular: una columna al centro (p6-linea.css:182-198). Computadora
 * (`.a6-2`, 200-207): a la izquierda el ícono, el título y los botones, centrados a lo alto; a la derecha, las tarjetas.
 * Tableta (600 a 1023) no está dibujada: va como el celular, en 560 al centro.
 */
export function TextosCuerpo({ nombre, lectura, guardando, error, escribenos, alAceptar, alLeer, alSalir, alReintentar }: Props) {
  if (lectura.tipo === 'cargando') {
    // Como el dibujo (js 420): «Cargando…» y cuatro huesos, sin ligas. En computadora, 440 al centro (`.a6-txc[aria-busy]`).
    return (
      <div aria-busy="true" className="mx-auto flex w-full max-w-[560px] flex-col items-stretch gap-[18px] pt-2 text-center lg:mt-[6vh] lg:max-w-[440px] lg:pt-0">
        <p role="status" className="text-[13px] text-(--a-txt2)">
          Cargando…
        </p>
        <Hueso className="h-14 w-14" />
        <Hueso className="h-[30px] w-[70%]" />
        <Hueso className="h-40 w-full" />
        <Hueso className="h-[52px] w-full" />
      </div>
    );
  }

  const salida = (
    <p className="-mt-2 flex flex-wrap items-center justify-center gap-x-7 lg:-mt-1 lg:justify-start">
      {escribenos ? (
        <a href={escribenos} target="_blank" rel="noopener noreferrer" className={LIGA}>
          <MessageSquare aria-hidden strokeWidth={1.8} />
          <span>Escríbenos</span>
        </a>
      ) : null}
      <button type="button" onClick={alSalir} aria-haspopup="dialog" className={LIGA}>
        <span>Ahora no</span>
      </button>
    </p>
  );

  if (lectura.tipo === 'nocarga') {
    // Sin dibujo (apartado para Fable): lo mínimo para no quedarse sin salida, como «No pudimos cargar tus avisos».
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col items-stretch gap-[18px] pt-2 text-center lg:mt-[6vh] lg:max-w-[440px] lg:pt-0">
        <div role="alert" className="flex flex-col items-center gap-2">
          <IconoArriba icono={CloudOff} className="mb-2" />
          <h1 className="font-heading text-[28px] leading-[1.15] tracking-[-.02em] [text-wrap:balance]">No pudimos cargar los textos.</h1>
          <p className="text-[16px] leading-[1.45] text-(--a-txt2)">Revisa tu internet y vuelve a intentar.</p>
        </div>
        <AButton variant="outline" className="self-center" onClick={alReintentar}>
          Intentar de nuevo
        </AButton>
        <div className="lg:[&>p]:justify-center">{salida}</div>
      </div>
    );
  }

  const pendientes = lectura.datos.pendientes;
  const n = pendientes.length;
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-stretch gap-[18px] pt-2 text-center lg:grid lg:max-w-[1040px] lg:grid-cols-[minmax(0,400px)_minmax(0,460px)] lg:grid-rows-[1fr_auto_auto_1fr] lg:justify-center lg:gap-x-[72px] lg:gap-y-0 lg:px-4 lg:pt-[6vh] lg:text-left">
      <header className="a-sube flex flex-col items-stretch gap-[18px] [--i:0] lg:row-start-2 lg:items-start">
        <IconoArriba icono={FileText} className="lg:self-start" />
        <h1 className="font-heading text-[28px] leading-[1.15] tracking-[-.02em] [text-wrap:balance] lg:text-[40px] lg:tracking-[-.025em]">{tituloDeTextos(pendientes.map((p) => p.documento))}</h1>
        {/* El saludo, solo en computadora (spec 3; nota del usuario del 2026-12-08). */}
        <p className="hidden text-[16px] leading-[1.45] text-(--a-txt2) [text-wrap:balance] lg:block">{saludoTextos(nombre, n)}</p>
      </header>
      <div className="flex flex-col gap-[18px] lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:gap-4 lg:self-center">
        {pendientes.map((p, i) => (
          <section
            key={p.documento}
            aria-labelledby={`texto-${p.documento}`}
            style={{ '--i': i + 1 } as React.CSSProperties}
            className="a-sube flex flex-col items-start gap-1 rounded-[24px] bg-(--a-card) px-5 pt-5 pb-2.5 text-left shadow-(--a-card-shadow) lg:p-6"
          >
            <h2 id={`texto-${p.documento}`} className="font-heading text-[22px] leading-[1.2]">
              {p.titulo}
            </h2>
            <p className="text-[14px] text-(--a-txt2)">{valeDesde(p.desde)}</p>
            {/* En computadora, 24 por lado: `.pn.pc .d-tj{padding:24px}` (libre-d.css:63) gana a `.a6-tj`. */}
            {/* Lo que solo quitó secciones va sin lista (ESTADO 135; sin dibujo, apartado para Fable). */}
            {p.partes.length > 0 ? (
              <>
                <h3 className={cn(ET, 'mt-3.5')}>Qué partes cambiaron</h3>
                <ul className="mt-1 flex flex-col gap-3 self-stretch">
                  {p.partes.map((parte) => (
                    <li key={parte} className="flex items-start gap-2.5 text-[16px] leading-[1.3]">
                      <Pencil aria-hidden className="mt-0.5 size-[18px] shrink-0 text-em" strokeWidth={1.8} />
                      {parte}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {/* Con dos tarjetas, cada «Leer el texto completo» dice de cuál es (su título). */}
            <button type="button" onClick={() => alLeer(p.documento)} aria-haspopup="dialog" aria-describedby={describedBy(n > 1 && `texto-${p.documento}`)} className={cn(LIGA, 'mt-1.5')}>
              <FileText aria-hidden strokeWidth={1.8} />
              <span>Leer el texto completo</span>
            </button>
          </section>
        ))}
      </div>
      <div className="flex flex-col gap-[18px] lg:row-start-3 lg:mt-[18px] lg:items-start">
        {error ? (
          <p id={ERROR_ID} key={error} role="alert" className="a-sacude flex items-start justify-center gap-2 self-center text-center text-[14px] leading-[1.4] font-medium text-em">
            <TriangleAlert aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
            <span>{error}</span>
          </p>
        ) : null}
        <AButton block loading={guardando} onClick={alAceptar} aria-describedby={describedBy(error && ERROR_ID)} className="mt-1.5 min-h-[52px] text-[16px] lg:self-stretch">
          {guardando ? 'Guardando…' : textoAcepto(n)}
        </AButton>
        {/* Con error, el error toma su lugar (D-54; el dibujo, estado `error`). */}
        {error ? null : (
          <Pie icono={CalendarCheck} className="lg:justify-start lg:text-left">
            Tus clases reservadas siguen en pie.
          </Pie>
        )}
        {salida}
      </div>
    </div>
  );
}
