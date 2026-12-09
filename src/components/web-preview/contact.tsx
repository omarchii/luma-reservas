// Copia de la franja de datos de web/src/pages/contacto.astro @ 8b5bece ("Contact Info Section")
// y de web/src/components/ui/ContactCard.astro @ 88aec53 y web/src/components/ui/EmailText.astro @ 49ee7a2.
// Si cambian (git -C ../web log -1 --format=%h -- <ruta>), revisar esto.
// Mismas clases que el .astro, con md:/lg: → web-md:/web-lg: (ver WebScope). Los enlaces van sin href:
// se ven igual y en la vista previa no llevan fuera del panel.
import { Fragment } from 'react';
import { digitsOf, whatsappDisplay } from '@/lib/phone';
import { shortAddress } from '@/lib/settings/address';
import type { SettingValue } from '@/lib/settings/schemas';
import { cn } from '@/lib/utils';
import { type FlashProps, flashIf, flashKeyOf, WEB_DESKTOP, WebScope } from './web-scope';

/** Lo que muestra la franja; los mismos campos que los ajustes del estudio (sirven valores del formulario). */
export type WebContactData = {
  contacto: SettingValue<'contacto'>;
  direccion: Pick<SettingValue<'direccion'>, 'direccion' | 'ciudad'>;
  horario: Pick<SettingValue<'horario'>, 'renglones'>;
};
/**
 * Campos que pueden destellar en `changed`: los nombres de los ajustes. 'enlaceMapa', 'cp' y 'estado' no se ven aquí
 * (van en el enlace y junto al mapa), así que destella la tarjeta de Ubicación. El teléfono solo tiene tarjeta si no es el del WhatsApp.
 */
export type WebContactField = 'telefono' | 'whatsapp' | 'correo' | 'direccion' | 'cp' | 'ciudad' | 'estado' | 'enlaceMapa' | 'renglones';

type Props = WebContactData & FlashProps<WebContactField> & { viewport?: number; className?: string };

export const ICON_PATHS = {
  whatsapp:
    'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z',
  phone: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
  email: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  location: 'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
} as const;

/** EmailText.astro: corta de preferencia antes de la "@" y, si no cabe, antes de un punto. */
export function EmailText({ email }: { email: string }) {
  const hasAt = email.includes('@');
  const [local, domain = ''] = email.split('@');
  const dotted = (parts: string[]) => parts.map((part, i) => (i === 0 ? part : <Fragment key={i}><wbr />.{part}</Fragment>));
  return (
    <>
      <span className="inline-block">{dotted(local.split('.'))}</span>
      <wbr />
      {/* Mientras se escribe puede no haber "@" todavía: entonces solo la primera parte. */}
      {hasAt && <span className="inline-block">@{dotted(domain.split('.'))}</span>}
    </>
  );
}

/** ContactCard.astro. `link` = la tarjeta es un enlace en la web (WhatsApp, correo, ubicación). */
function ContactCard({
  icon,
  label,
  value,
  subValue,
  link = false,
  flash,
  flashKey,
}: {
  icon: keyof typeof ICON_PATHS;
  label: string;
  value: string;
  subValue?: string;
  link?: boolean;
  /** "flash" o nada, y la key que repite el destello (ver FlashProps). */
  flash?: string;
  flashKey: string;
}) {
  const isFilled = icon === 'whatsapp';
  return (
    <div className="flex items-start gap-4">
      <div className="w-12 h-12 rounded-full bg-luma-ivory flex items-center justify-center flex-shrink-0">
        <svg className="w-5 h-5 text-luma-charcoal" fill={isFilled ? 'currentColor' : 'none'} stroke={isFilled ? 'none' : 'currentColor'} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d={ICON_PATHS[icon]} />
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold uppercase tracking-wider text-luma-charcoal mb-1">{label}</p>
        {link ? (
          <a key={flashKey} className={cn('text-base web-md:text-lg text-luma-charcoal hover:text-luma-tierra-deep transition-colors', flash)}>
            {icon === 'email' ? <EmailText email={value} /> : value}
          </a>
        ) : subValue ? (
          <p key={flashKey} className={cn('text-luma-charcoal text-sm', flash)}>
            {value}
            <br />
            {subValue}
          </p>
        ) : (
          <p key={flashKey} className={cn('text-base web-md:text-lg text-luma-charcoal', flash)}>{value}</p>
        )}
      </div>
    </div>
  );
}

/** La franja de WhatsApp, correo, ubicación y horario de la página Contacto. */
export function WebContact({ contacto, direccion, horario, viewport = WEB_DESKTOP, changed, flashKey, className }: Props) {
  const rows = horario.renglones;
  // Cada tarjeta destella si cambió cualquiera de sus campos.
  const flashOf = (...fields: WebContactField[]) => {
    const hit = fields.find((f) => flashIf(changed, f));
    return { flash: hit && 'flash', flashKey: flashKeyOf(changed, hit ?? fields[0], flashKey) };
  };
  return (
    <WebScope viewport={viewport} className={className}>
      <section className="py-16 web-md:py-20 bg-luma-sand">
        <div className="container-luma">
          <div className="grid grid-cols-1 web-md:grid-cols-2 web-lg:grid-cols-4 gap-10 web-lg:gap-8">
            <ContactCard icon="whatsapp" label="WhatsApp" value={whatsappDisplay(contacto.whatsapp)} link {...flashOf('whatsapp')} />
            {digitsOf(contacto.telefono) !== contacto.whatsapp && <ContactCard icon="phone" label="Teléfono" value={contacto.telefono} link {...flashOf('telefono')} />}
            {contacto.correo && <ContactCard icon="email" label="Email" value={contacto.correo} link {...flashOf('correo')} />}
            <ContactCard icon="location" label="Ubicación" value={shortAddress(direccion)} link {...flashOf('direccion', 'cp', 'ciudad', 'estado', 'enlaceMapa')} />
            {rows.length > 0 && (
              <ContactCard
                icon="clock"
                label="Horarios"
                value={`${rows[0].dias}: ${rows[0].horas}`}
                subValue={rows
                  .slice(1)
                  .map((r) => `${r.dias}: ${r.horas}`)
                  .join(' · ')}
                {...flashOf('renglones')}
              />
            )}
          </div>
        </div>
      </section>
    </WebScope>
  );
}
