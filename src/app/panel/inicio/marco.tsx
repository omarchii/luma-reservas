import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { cn } from '@/lib/utils';

/**
 * El marco de una sección del Inicio, para que todas midan igual. En celular el título va suelto arriba (`.d-sec` con
 * `.d-et`, libre-d.js:21; libre-d.css:22, 582) y el contenido debajo, a 12; en computadora todo va dentro de una tarjeta
 * con el título en Young Serif (`.d-tj` con `.d-h2`, libre-d.css:5-6, 63).
 *
 * `tituloCel`: el título del celular si es otro; la región se llama como lo que se ve en cada ancho. `id`: la clave de la sección; nombra la región por su título (`ini-<id>`). `cuenta`: el «· 3» del título, solo en celular.
 * `liga`: lo que va a la derecha del título («Ver todo el día»). `enTarjeta`: el contenido va en tarjeta también en
 * celular; sin él, la pieza dibuja las suyas. Sin `'use client'`: la usan piezas de servidor y de cliente.
 */
export function Marco({
  id,
  titulo,
  tituloCel,
  cuenta,
  liga,
  enTarjeta = false,
  className,
  children,
}: {
  id: string;
  titulo: string;
  tituloCel?: string;
  cuenta?: number;
  liga?: React.ReactNode;
  enTarjeta?: boolean;
  /** Para el contenido, no para el marco. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`ini-${id}`} className="flex min-w-0 flex-col gap-3 lg:gap-4 lg:rounded-card lg:bg-surface lg:p-6 lg:shadow-card">
      {/* En tableta el título va al centro, solo en su renglón (`.p9-tab .d-sec`, p9-inicio.css:105); en celular, a la izquierda. */}
      <div className="mt-0.5 flex min-h-7 items-center justify-between gap-3 min-[600px]:max-lg:justify-center lg:mt-0 lg:min-h-0">
        {/* El título es uno solo: en celular, antetítulo; en computadora, serif de 20. Recibe el foco al volver a leer la sección. */}
        <h2
          id={`ini-${id}`}
          tabIndex={-1}
          className={cn(EYEBROW_CLASS, 'outline-none min-[600px]:max-lg:text-center lg:font-heading lg:text-[1.25rem] lg:leading-[1.2] lg:font-normal lg:tracking-normal lg:text-ink lg:normal-case')}
        >
          {tituloCel && tituloCel !== titulo ? (
            <>
              <span className="lg:hidden">{tituloCel}</span>
              <span className="max-lg:hidden">{titulo}</span>
            </>
          ) : (
            titulo
          )}
          {cuenta !== undefined && <span className="lg:hidden">{` · ${cuenta}`}</span>}
        </h2>
        {liga}
      </div>
      <div className={cn('min-w-0', enTarjeta && 'max-lg:rounded-card max-lg:bg-surface max-lg:p-4 max-lg:shadow-card', className)}>{children}</div>
    </section>
  );
}
