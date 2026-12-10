// Copia de «Escríbenos», el correo, «Horarios» y «Síguenos» de web/src/components/Footer.astro @ 3412a51.
// Si cambia (git -C ../web log -1 --format=%h -- src/components/Footer.astro), revisar esto. Colores y letra del .astro;
// las medidas, las del pie achicado del dibujo (p5-v2.css:89-104 y 147-150: relleno 34 24 36, botones apilados y al
// centro con 14 entre ellos y 38 debajo, 30 entre grupos, 14 bajo cada título, horario en 16).
// Dentro de WebScope las medidas van en px (el rem del panel crece con la letra de Cuenta; la web no) y no se usan
// sm:/md:/lg: (miran la ventana real): se escriben web-sm:/web-md:/web-lg: (web-scope.tsx:10-11).
// Solo lo que sale de Estudio (D-47): sin «LÜMA», «Menú», «Ubicación» ni los derechos. Los enlaces van sin href.
import { whatsappDisplay } from '@/lib/phone';
import type { SettingValue } from '@/lib/settings/schemas';
import { cn } from '@/lib/utils';
import { EmailText, ICON_PATHS } from './contact';
import { type FlashProps, flashIf, flashKeyOf, WEB_PHONE, WebScope } from './web-scope';

export const IG_PATH =
  'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z';

/** El ícono de Instagram de la web (lucide ya no trae marcas). */
export function IconoInstagram({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d={IG_PATH} />
    </svg>
  );
}

export type WebPieField = 'whatsapp' | 'correo' | 'renglones' | 'instagram';
type Props = {
  contacto: SettingValue<'contacto'>;
  horario: Pick<SettingValue<'horario'>, 'renglones'>;
  instagram: string;
  viewport?: number;
  className?: string;
} & FlashProps<WebPieField>;

/** La parte del pie de todas las páginas que sale de Estudio, como se ve en un celular. */
export function WebPie({ contacto, horario, instagram, viewport = WEB_PHONE, changed, flashKey, className }: Props) {
  const rows = horario.renglones.filter((r) => r.dias.trim() || r.horas.trim());
  return (
    <WebScope viewport={viewport} className={className}>
      <footer className="overflow-hidden bg-luma-charcoal text-white">
        <div className="container-luma pt-[34px] pb-[36px]">
          {/* La caja se ajusta al más ancho y los dos miden lo mismo (p5-v2.css:91-92, y así sale en Footer.astro). */}
          <div className="mx-auto mb-[38px] flex w-fit max-w-full flex-col gap-[14px]">
            <span
              key={flashKeyOf(changed, 'whatsapp', flashKey)}
              className={cn('flex min-h-[52px] items-center justify-center gap-3 rounded-full bg-white px-7 text-[15px] font-medium whitespace-nowrap text-luma-charcoal', flashIf(changed, 'whatsapp'))}
            >
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICON_PATHS.whatsapp} />
              </svg>
              Escríbenos
              <span className="sr-only">{whatsappDisplay(contacto.whatsapp)}</span>
            </span>
            {contacto.correo && (
              <span
                key={flashKeyOf(changed, 'correo', flashKey)}
                className={cn('flex min-h-[52px] max-w-full items-center justify-center gap-3 rounded-full border border-white/30 px-7 text-[15px] font-medium text-white', flashIf(changed, 'correo'))}
              >
                {/* Un correo largo sin puntos antes de la @ no tiene dónde partirse (EmailText es inline-block): se parte donde sea. */}
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <EmailText email={contacto.correo} />
                </span>
              </span>
            )}
          </div>
          <div className="grid gap-[30px]">
            {rows.length > 0 && (
              <div>
                <p className="mb-[14px] text-xs font-semibold tracking-[0.2em] text-white/60 uppercase">Horarios</p>
                <div key={flashKeyOf(changed, 'renglones', flashKey)} className={cn('space-y-2', flashIf(changed, 'renglones'))}>
                  {rows.map((r, i) => (
                    <p key={i} className="text-base text-white/80">
                      {r.dias}: {r.horas}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {instagram.trim() && (
              <div>
                <p className="mb-[14px] text-xs font-semibold tracking-[0.2em] text-white/60 uppercase">Síguenos</p>
                <span
                  key={flashKeyOf(changed, 'instagram', flashKey)}
                  className={cn('flex h-14 w-14 items-center justify-center rounded-full border border-white/20 text-white', flashIf(changed, 'instagram'))}
                >
                  <IconoInstagram className="h-6 w-6" />
                  <span className="sr-only">Instagram</span>
                </span>
              </div>
            )}
          </div>
        </div>
      </footer>
    </WebScope>
  );
}
