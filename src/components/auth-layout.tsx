/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/entrar */
import { cn } from '@/lib/utils';

const PHOTO = '/entrar/estudio.webp';
/** La misma foto a 800 px, para el celular. */
const PHOTO_PHONE = '/entrar/estudio-800.webp';
const PHOTO_ALT = 'Dos alumnas en clase de reformer frente a los espejos de arco del estudio LÜMA';

/** El formulario y sus piezas (c-fm, libre-c.css:106-122; libre-d.css:66, 256). */
export const AUTH_FORMA = 'flex w-full flex-col items-start gap-3.5';
export const AUTH_CAMPO = 'flex w-full flex-col gap-1.5';
export const AUTH_BOTON = 'mt-[1.125rem] min-w-[11.875rem] self-center';
export const AUTH_LIGA = '-mt-1.5 self-center';

/**
 * Armazón de Entrar, Olvidé, Poner contraseña y Confirmar correo (D-30 (1); dibujo `login-cel` y `login-pc` de libre-d).
 * Celular: la foto llena lo que sobra arriba, «LÜMA» al centro con «Panel del equipo» en su renglón, y el formulario.
 * Computadora: el formulario a la izquierda (540) y la foto a la derecha. `enLaFoto` va sobre la foto, abajo, solo en
 * computadora (`.c-lg-de`, libre-c.css:139: abajo y a 24 del borde): en Entrar, la barra de horarios de hoy (bloque 12;
 * el 2026-12-08 se dejó pendiente hasta tener las clases del día en la base, y ya están).
 * El formulario va primero en el código (el lector y el Tab llegan antes); la foto sube en el celular con `order-first`.
 */
export function AuthLayout({ children, enLaFoto }: { children: React.ReactNode; enLaFoto?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background px-[1.375rem] pt-4 pb-7 lg:grid lg:h-dvh lg:grid-cols-[33.75rem_minmax(0,1fr)] lg:p-0">
      <main className="flex flex-col lg:min-h-0 lg:justify-center-safe lg:gap-[2.125rem] lg:overflow-y-auto lg:px-24 lg:pb-6">
        <p className="rise mt-[1.625rem] mb-[1.875rem] flex flex-col items-center gap-2 lg:m-0 lg:flex-row lg:items-baseline lg:gap-2.5" style={{ '--i': 1 } as React.CSSProperties}>
          <span className="font-heading text-[2.375rem] leading-none tracking-[.02em] lg:text-[1.625rem]">LÜMA</span>{' '}
          <span className="text-xs font-semibold tracking-[.2em] text-muted-ink uppercase lg:text-[0.8125rem] lg:font-normal lg:tracking-normal lg:normal-case">
            Panel del equipo
          </span>
        </p>
        <div className="rise w-full" style={{ '--i': 2 } as React.CSSProperties}>
          {children}
        </div>
      </main>
      <div className="relative order-first min-h-24 flex-[1_1_0] overflow-hidden rounded-[1.5rem] bg-hueso lg:order-none lg:m-5 lg:ml-0 lg:min-h-0 lg:rounded-[1.75rem]">
        <img
          src={PHOTO_PHONE}
          srcSet={`${PHOTO_PHONE} 800w, ${PHOTO} 2560w`}
          sizes="(width >= 64rem) 60vw, 100vw"
          alt={PHOTO_ALT}
          fetchPriority="high"
          decoding="async"
          className="size-full object-cover object-[50%_38%]"
        />
        {enLaFoto && <div className="absolute inset-x-0 bottom-0 hidden p-6 lg:flex">{enLaFoto}</div>}
      </div>
    </div>
  );
}

/**
 * Título de las pantallas de entrar (c-fm h1 y c-fm-s): título y una línea. En el celular van al centro; en
 * computadora a la izquierda, salvo `centered` (los avisos: «Te lo mandamos», el enlace vencido; libre-d.css:607).
 */
export function AuthHeading({
  eyebrow,
  title,
  highlight,
  lead,
  id,
  focusable,
  centered = false,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  highlight?: string;
  lead?: React.ReactNode;
  id?: string;
  /** El foco llega aquí al cambiar de vista (por ejemplo, al mandar el enlace). */
  focusable?: boolean;
  centered?: boolean;
}) {
  const lado = cn('self-center text-center', !centered && 'lg:self-start lg:text-left');
  return (
    <>
      {eyebrow && <p className={cn('text-[0.8125rem] font-medium text-em', lado)}>{eyebrow}</p>}
      <h1 id={id} tabIndex={focusable ? -1 : undefined} className={cn('font-heading text-[1.875rem] leading-[1.15] outline-none', lado)}>
        {[title, highlight].filter(Boolean).join(' ')}
      </h1>
      {lead && <p className={cn('-mt-1.5 max-w-[22.5rem] text-[0.9375rem] text-muted-ink', lado)}>{lead}</p>}
    </>
  );
}
