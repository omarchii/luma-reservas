// Copia de la columna "Horarios" de web/src/components/Footer.astro @ 8b5bece.
// Si cambia (git -C ../web log -1 --format=%h -- src/components/Footer.astro), revisar esto.
// Mismas clases que el .astro. El fondo es el del pie de la web (bg-luma-charcoal text-white); el margen
// alrededor (p-6) es del panel: en la web la columna va dentro de la rejilla del pie.
// El horario también sale en la franja de Contacto (ver contact.tsx).
import type { SettingValue } from '@/lib/settings/schemas';
import { cn } from '@/lib/utils';
import { type FlashProps, flashIf, flashKeyOf, WEB_DESKTOP, WebScope } from './web-scope';

type Props = {
  horario: Pick<SettingValue<'horario'>, 'renglones'>;
  viewport?: number;
  className?: string;
  /** changed: ['renglones'] destella la lista. */
} & FlashProps<'renglones'>;

/** El horario de atención como sale en el pie de todas las páginas. Sin renglones, la web no lo muestra. */
export function WebHours({ horario, viewport = WEB_DESKTOP, changed, flashKey, className }: Props) {
  if (horario.renglones.length === 0) return null;
  return (
    <WebScope viewport={viewport} className={className}>
      <div className="bg-luma-charcoal text-white overflow-hidden p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60 mb-6">Horarios</p>
          <div key={flashKeyOf(changed, 'renglones', flashKey)} className={cn('space-y-2', flashIf(changed, 'renglones'))}>
            {horario.renglones.map((r, i) => (
              <p key={i} className="text-lg text-white/80">
                {r.dias}: {r.horas}
              </p>
            ))}
          </div>
        </div>
      </div>
    </WebScope>
  );
}
