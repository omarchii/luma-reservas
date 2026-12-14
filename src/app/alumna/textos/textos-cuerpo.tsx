'use client';

import { ArrowUpDown, CalendarCheck, FileText, MessageSquare, Minus, Pencil, TriangleAlert, WifiOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { aTextLink } from '@/components/alumna/text-link';
import { describedBy } from '@/lib/aria-campo';
import { prefersReducedMotion } from '@/lib/breakpoints';
import type { Pendientes, TextoPendiente } from '@/lib/alumna/textos-pendientes';
import { MIENTRAS_LO_LEIAS, MIENTRAS_LOS_LEIAS, saludoTextos, textoAcepto, tituloDeTextos, valeDesde } from '@/lib/alumna/textos-ruta';
import { cn } from '@/lib/utils';

export type LecturaPendientes = { tipo: 'cargando' } | { tipo: 'nocarga' } | { tipo: 'lista'; datos: Pendientes };

type Props = {
  nombre: string;
  lectura: LecturaPendientes;
  guardando: boolean;
  error: string | null;
  /** La liga de «Escríbenos» (WhatsApp, correo o teléfono del estudio); sin contacto, null y no sale. */
  escribenos: string | null;
  /** Hay una ventana abierta encima: en tableta el botón de la página se apaga (bloque 14, C5 y C6). */
  tapado?: boolean;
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
      <span className="[text-wrap:balance]">{children}</span>
    </p>
  );
}

/**
 * El mensaje en el lugar del error (`.p14c-err`, bloque 14): ícono de 20 y 8 de espacio, 14/20/500 en tierra, al centro en
 * todos los anchos; si parte en dos renglones van parejos (`balance`), con el ícono pegado al primero. Se mece una vez al
 * salir (3 px, 250 ms); con «reducir movimiento», no.
 */
export function MensajeError({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    ref.current?.animate([{ transform: 'none' }, { transform: 'translateX(-3px)', offset: 0.3 }, { transform: 'translateX(3px)', offset: 0.65 }, { transform: 'none' }], {
      duration: 250,
      easing: 'cubic-bezier(.22,1,.36,1)',
    });
  }, []);
  return (
    <p ref={ref} id={id} role="alert" className={cn('block self-stretch text-center text-[14px] leading-5 font-medium text-em [text-wrap:balance]', className)}>
      <TriangleAlert aria-hidden className="mr-2 inline-block size-5 align-top" strokeWidth={1.8} />
      {children}
    </p>
  );
}

/** Un hueso de «cargando» (`c-hueso`, libre-c.css:49): radio 8 y 10 px más abajo; late como los de la alumna (`a-sk`). En tableta, al centro. */
function Hueso({ className }: { className: string }) {
  return <i aria-hidden className={cn('a-sk mt-2.5 rounded-[8px] min-[600px]:max-lg:mx-auto', className)} />;
}

/** La tarjeta sin partes que nombrar (`.p14c-qt`, bloque 14, C3): una frase según lo que pasó, con su ícono de 18 en tierra. */
function SinPartes({ que }: { que: NonNullable<TextoPendiente['sinPartes']> }) {
  const Icono = que === 'quito' ? Minus : ArrowUpDown;
  return (
    <p className="mt-3.5 flex items-start gap-2.5 text-left text-[16px] leading-[1.3] text-ink">
      <Icono aria-hidden className="mt-0.5 size-[18px] shrink-0 text-em" strokeWidth={1.8} />
      <span className="[text-wrap:pretty]">{que === 'quito' ? 'Quitamos algunas partes. Lo demás sigue igual.' : 'Cambiamos el orden de algunas partes. El texto es el mismo.'}</span>
    </p>
  );
}

/**
 * «Aceptar los textos» (bloque 6, `textos6`; spec 10; bloque 14, parte C). Celular: una columna al centro (p6-linea.css:182-198).
 * Tableta (600 a 1023): la del celular en 560 al centro (la pone la página). Computadora (`.a6-2`, 200-207): a la izquierda el
 * ícono, el título y los botones, centrados a lo alto; a la derecha, las tarjetas.
 */
export function TextosCuerpo({ nombre, lectura, guardando, error, escribenos, tapado = false, alAceptar, alLeer, alSalir, alReintentar }: Props) {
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

  const ahoraNo = (
    <button type="button" onClick={alSalir} aria-haspopup="dialog" className={LIGA}>
      <span>Ahora no</span>
    </button>
  );

  if (lectura.tipo === 'nocarga') {
    // El tropiezo de siempre (`.c-tro`, libre-c.css:44-48; bloque 14, C4) con 8 % del alto de aire arriba y 12 abajo; «Ahora no»
    // pegada debajo y sin «Escríbenos». En computadora, en 440 al centro, a 6 % del alto.
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col items-stretch pt-[8vh] text-center lg:mt-[6vh] lg:max-w-[440px]">
        <div className="flex flex-col items-center gap-2 px-6 pt-11 pb-3">
          <WifiOff aria-hidden className="size-[34px] text-em" strokeWidth={1.5} />
          <div role="alert" className="flex flex-col items-center gap-2">
            <h1 className="font-heading text-[21px] leading-[1.2] [text-wrap:balance]">No pudimos cargar los textos</h1>
            <p className="max-w-[320px] text-[15px] leading-normal text-(--a-txt2)">Revisa tu internet y vuelve a intentar.</p>
          </div>
          <AButton variant="outline" className="mt-2" onClick={alReintentar}>
            Intentar de nuevo
          </AButton>
        </div>
        <p className="flex justify-center">{ahoraNo}</p>
      </div>
    );
  }

  const pendientes = lectura.datos.pendientes;
  const n = pendientes.length;
  // «Mientras lo leías…» con dos textos: «Mientras los leías… Revísalos otra vez.».
  const mensaje = error === MIENTRAS_LO_LEIAS && n > 1 ? MIENTRAS_LOS_LEIAS : error;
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
            ) : p.sinPartes ? (
              <SinPartes que={p.sinPartes} />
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
        {mensaje ? (
          <MensajeError key={mensaje} id={ERROR_ID}>
            {mensaje}
          </MensajeError>
        ) : null}
        <AButton
          block
          loading={guardando}
          onClick={alAceptar}
          aria-describedby={describedBy(mensaje && ERROR_ID)}
          className={cn(
            'mt-1.5 min-h-[52px] text-[16px] lg:self-stretch',
            // En tableta, con una ventana encima, se apaga (mide lo que ella y, si asoma por debajo, parece su base).
            'min-[600px]:max-lg:transition-[background-color,border-color,color,transform,opacity] min-[600px]:max-lg:duration-[250ms] min-[600px]:max-lg:motion-reduce:transition-none',
            tapado && 'min-[600px]:max-lg:opacity-0',
          )}
        >
          {guardando ? 'Guardando…' : textoAcepto(n)}
        </AButton>
        {/* Con error, el error toma su lugar (D-54; el dibujo, estado `error`). */}
        {mensaje ? null : (
          <Pie icono={CalendarCheck} className="lg:justify-start lg:text-left">
            Tus clases reservadas siguen en pie.
          </Pie>
        )}
        <p className="-mt-2 flex flex-wrap items-center justify-center gap-x-7 lg:-mt-1 lg:justify-start">
          {escribenos ? (
            <a href={escribenos} target="_blank" rel="noopener noreferrer" className={LIGA}>
              <MessageSquare aria-hidden strokeWidth={1.8} />
              <span>Escríbenos</span>
            </a>
          ) : null}
          {ahoraNo}
        </p>
      </div>
    </div>
  );
}
