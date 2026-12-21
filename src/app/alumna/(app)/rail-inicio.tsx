import Link from 'next/link';
import { ComprarPaqueteTarjeta } from '@/components/alumna/compra/comprar-paquete-tarjeta';
import { ET } from '@/components/alumna/et';
import { ProximaClase } from '@/components/alumna/proxima-clase';
import { aTextLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { dayParts } from '@/lib/alumna/horario';
import { caminoTexto, loadRail } from '@/lib/alumna/rail';
import { studioDate } from '@/lib/booking/time';
import { greetingFor } from '@/lib/greeting';
import { cn } from '@/lib/utils';


/**
 * La columna derecha del horario con cuenta, en computadora (`railPc`; lectura 16). Con `compacta` y el menú angosto (menos de 1200) mide
 * 280 y lo de adentro se achica (D-63): el saludo a 22, en un renglón si el nombre cabe; la próxima clase y Tu camino.
 * `comprarDesde`: el precio de «Comprar paquete» (N4 de la compra); null con «Cobrar en línea» apagado o con su lugar apartado.
 */
export async function RailInicio({ alumna, now, compacta = false, comprarDesde = null }: { alumna: { id: string; name: string }; now: Date; compacta?: boolean; comprarDesde?: number | null }) {
  const rail = await loadRail(db, alumna.id, now);
  const today = studioDate(now);
  const p = rail.proxima;
  return (
    <>
      <header className="flex flex-col gap-2">
        <p className={ET}>{dayParts(today, today).long}</p>
        <h2 className={cn('font-heading text-[28px] leading-[1.1] tracking-normal', compacta && 'lg:max-[1200px]:text-[22px] lg:max-[1200px]:leading-[1.25] lg:max-[1200px]:tracking-[-.01em]')}>
          {/* H2 (`e-sal-1024`): si no cabe en un renglón, se parte después de la coma; el saludo y el nombre nunca a la mitad
              (un nombre muy largo baja solo a su renglón y ahí se acomoda por palabras). */}
          <span className="inline-block whitespace-nowrap">{greetingFor(now)},</span> <span className="inline-block max-w-full">{alumna.name}.</span>
        </h2>
      </header>
      <ProximaClase proxima={p} idTitulo="rail-proxima" compacta={compacta}>
        <p className="text-(--a-txt2)">Aún no tienes clases reservadas. Elige una hora y aparta tu lugar.</p>
      </ProximaClase>
      {rail.mas > 0 ? (
        <div className="-mt-2 flex items-center justify-between gap-3 text-sm text-(--a-txt2)">
          <span>
            <b className="font-medium text-ink">
              {rail.mas} {rail.mas === 1 ? 'clase más' : 'clases más'}
            </b>{' '}
            esta semana
          </span>
          <Link href="/mis-clases" className={cn(aTextLink, 'text-sm')}>
            <span>Ver mis clases</span>
          </Link>
        </div>
      ) : null}
      <section aria-labelledby="rail-camino" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 id="rail-camino" className={ET}>
            Tu camino
          </h3>
          <span className="text-sm text-(--a-txt2)">
            {rail.tomadas > rail.metas.at(-1)! ? `Más de ${rail.metas.at(-1)}` : rail.tomadas} {rail.tomadas === 1 ? 'clase' : 'clases'}
          </span>
        </div>
        <ol aria-label="Tus metas" className={cn('flex items-center gap-1.5', compacta && 'lg:max-[1200px]:gap-1')}>
          {rail.metas.map((m, i) => (
            <li key={m} className="contents">
              {i > 0 ? <i aria-hidden className={cn('h-px flex-1', rail.tomadas >= m ? 'bg-ink' : 'bg-ink/20')} /> : null}
              {/* La meta recién lograda lleva un aro tierra (`.camino b.ya`); las demás logradas, carbón. */}
              <b
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-full font-heading text-[13px] font-normal shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)]',
                  compacta && 'lg:max-[1200px]:size-7 lg:max-[1200px]:text-[11px]',
                  rail.tomadas >= m && 'bg-ink text-background shadow-none',
                  rail.tomadas === m && 'shadow-[0_0_0_2px_var(--background),0_0_0_3px_var(--em)]',
                )}
              >
                {m}
                <span className="sr-only">{rail.tomadas >= m ? ', lograda' : ''}</span>
              </b>
            </li>
          ))}
        </ol>
        <p className={cn('text-sm text-(--a-txt2)', rail.metas.includes(rail.tomadas) && 'font-medium text-ink')}>{caminoTexto(rail.tomadas, rail.metas)}</p>
      </section>
      {comprarDesde !== null ? <ComprarPaqueteTarjeta desdeCents={comprarDesde} /> : null}
    </>
  );
}
