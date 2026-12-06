import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { cn } from '@/lib/utils';

/** `.tj`: blanca, radio 24, la sombra tierra y su línea de 1 px transparente. */
const CARD = 'rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)';

/** `.f2-sk`: late de .45 a 1 en 1.2 s, ida y vuelta; con «reducir movimiento», quieto. Círculo o barra, las dos redondas (999px y 50%). */
function Sk({ w, h }: { w: number; h: number }) {
  return <i aria-hidden style={{ width: w, height: h }} className="block max-w-full shrink-0 rounded-full bg-ink/9 motion-safe:animate-[a-late_1.2s_ease-in-out_infinite_alternate]" />;
}

/** Las dos barras de un renglón (`.f2-fl-t`): 2 px de `gap` más 6 de margen entre ellas. */
function Barras({ a, b }: { a: [number, number]; b: [number, number] }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-2">
      <Sk w={a[0]} h={a[1]} />
      <Sk w={b[0]} h={b[1]} />
    </span>
  );
}

/**
 * Mis datos mientras carga (`datosArm` con «Cargando»): la cabeza ya va puesta (como en el dibujo), así no salta al
 * llegar la página. También lo usa `/cuenta/salud` en computadora mientras pasa a Mis datos (tarea 12).
 */
export function EsqueletoDatos() {
  return (
    <div data-mis-datos className="flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[560px] lg:gap-6">
      <CuentaCabeza et="Mis datos" titulo="Mis datos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
      <section aria-busy="true" className={cn(CARD, 'px-4 py-1')}>
        <span className="sr-only" role="status">
          Cargando tus datos…
        </span>
        {[150, 170, 110, 210].map((w) => (
          <div key={w} className="flex min-h-[68px] items-center gap-2.5 py-2.5 lg:gap-3 [&+&]:border-t [&+&]:border-(--a-hair)">
            <Sk w={40} h={40} />
            <Barras a={[72, 10]} b={[w, 16]} />
          </div>
        ))}
      </section>
      <section className={cn(CARD, 'flex items-center gap-3 p-4')}>
        <Sk w={40} h={40} />
        <Barras a={[80, 16]} b={[220, 10]} />
      </section>
    </div>
  );
}

/** `/cuenta/salud` mientras carga: en celular, Tu salud (su cabeza y la tarjeta del formulario); en computadora, Mis datos, a donde pasa. */
export function EsqueletoTuSalud() {
  return (
    <>
      <div className="flex w-full flex-col gap-4 lg:hidden" aria-busy="true">
        <CuentaCabeza et="Tu salud" titulo="Tu salud" lead="Cuéntale a tu coach cómo llegas." regresa={{ href: '/cuenta/datos', nombre: 'Mis datos' }} />
        <span className="sr-only" role="status">
          Cargando lo de tu salud…
        </span>
        <div className={cn(CARD, 'flex flex-col gap-[18px] px-4 py-[18px]')}>
          {[200, 150, 230, 180].map((w) => (
            <span key={w} className="flex flex-col gap-2">
              <Sk w={w} h={16} />
              <Sk w={300} h={44} />
            </span>
          ))}
        </div>
      </div>
      <div className="hidden w-full lg:flex">
        <EsqueletoDatos />
      </div>
    </>
  );
}
