import { Lock, Mail } from 'lucide-react';
import { PageHead } from '@/components/kit/page-head';
import { RENGLONES, RenglonDato, TITULO_TARJETA } from '@/components/kit/renglon-dato';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { getMyPhotos } from '@/lib/accounts/photo';
import { getAccountExtras } from '@/lib/accounts/self';
import { getTextSize } from '@/lib/accounts/text-size';
import { isSupportUser } from '@/lib/audit';
import { longDateShort } from '@/lib/dates';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requirePanelSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import { AccountPhoto } from './account-photo';
import { NombreRenglon } from './name-form';
import { PasswordForm } from './password-form';
import { RequestEmailToggle } from './request-email-toggle';
import { SessionsCard } from './sessions-card';
import { showRequestEmailToggle } from './show-email-toggle';
import { TextSizePicker } from './text-size-picker';

/** Las dos tarjetas (`.d-tj.b3-tj`, p3-linea.css:41-42): `8 20` en celular y `10 24` en computadora, renglones con línea fina. */
const TARJETA = cn(RENGLONES, 'rise gap-0 px-5 py-2 lg:px-6 lg:py-2.5');

/** Cuenta (bloque 5, `cuenta`): de todos, en dos tarjetas, «Tus datos» y «El panel», lado a lado en computadora. */
export default async function CuentaPage() {
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real;
  // La letra es de la persona real con sesión, también en "Ver como" (igual que en el layout del panel).
  const [textSize, extras, photos, support] = await Promise.all([
    getTextSize(db, real.id),
    getAccountExtras(db, real.id),
    // La foto es de la persona que se ve (en "Ver como", la vista), como el nombre y el correo.
    getMyPhotos(db, getPhotoStorage(), member.id),
    isSupportUser(db, member.id),
  ]);
  // El de Gerencia lo cambia Soporte; el de los demás, Gerencia (src/lib/accounts/email-change.ts).
  const manager = member.role === 'duena' || can(member, 'cuentas.gestionar');
  const quienCambiaCorreo = support ? null : manager ? 'Soporte' : 'Gerencia';
  // Solo quien revisa solicitudes, y no en "Ver como" (es un ajuste de la persona real).
  const avisosPorCorreo = showRequestEmailToggle({ member: real, viewing: !!viewed });

  return (
    <div className="@container mx-auto flex w-full max-w-[60rem] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow={member.role ? ROLE_LABELS[member.role] : undefined} title="Cuenta" parte className="rise" />
      {/* Dos columnas en computadora, gap 20, arriba (`.b3-aj`, p3-linea.css:75), si caben: a 1024 con la letra grande, una
          (con dos, las palabras se partían). */}
      <div className="grid grid-cols-1 gap-4 lg:items-start lg:gap-5 lg:@min-[42rem]:grid-cols-2">
        <Card className={TARJETA} style={{ '--i': 1 } as React.CSSProperties}>
          <h2 className={TITULO_TARJETA}>Tus datos</h2>
          <AccountPhoto key={photos.own ?? ''} name={member.name} own={photos.own} team={photos.team} readOnly={!!viewed} />
          <NombreRenglon initial={member.name} readOnly={!!viewed} />
          <RenglonDato
            icono={<Mail />}
            etiqueta="Correo"
            titulo={member.email}
            apoyo={
              quienCambiaCorreo && (
                // El candado y su texto, 13 en tierra (p3-linea.css:49).
                <span className="inline-flex items-center gap-1 text-[0.8125rem] text-em">
                  <Lock aria-hidden className="size-3.5 shrink-0" />
                  Para cambiarlo, pídeselo a {quienCambiaCorreo}
                </span>
              )
            }
          />
          {viewed ? (
            <RenglonDato icono={<Lock />} titulo="Contraseña" apoyo="En «Ver como» no se cambia la contraseña de nadie." />
          ) : (
            <PasswordForm lastChanged={extras.passwordChangedAt ? longDateShort(extras.passwordChangedAt) : null} />
          )}
        </Card>

        <Card className={TARJETA} style={{ '--i': 2 } as React.CSSProperties}>
          <h2 className={TITULO_TARJETA}>El panel</h2>
          {viewed ? <RenglonDato icono={<Lock />} titulo="Tamaño de la letra" apoyo="En «Ver como» no se cambia la letra." /> : <TextSizePicker initial={textSize} />}
          {avisosPorCorreo && <RequestEmailToggle initial={extras.emailOnRequests} />}
          {viewed ? <p className="border-t py-4 text-muted-ink">En «Ver como» no se sale. Usa «Volver a mi panel», abajo.</p> : <SessionsCard />}
        </Card>
      </div>
    </div>
  );
}
