import { eq } from 'drizzle-orm';
import { Lock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db } from '@/db';
import { session } from '@/db/schema';
import { getMyPhotos } from '@/lib/accounts/photo';
import { getAccountExtras } from '@/lib/accounts/self';
import { getTextSize } from '@/lib/accounts/text-size';
import { isSupportUser } from '@/lib/audit';
import { longDateShort, sessionStartLabel } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requirePanelSession } from '@/lib/session';
import { AccountPhoto } from './account-photo';
import { showRequestEmailToggle } from './show-email-toggle';
import { NameForm } from './name-form';
import { PasswordForm } from './password-form';
import { RequestEmailToggle } from './request-email-toggle';
import { SessionsCard } from './sessions-card';
import { TextSizePicker } from './text-size-picker';

export default async function CuentaPage() {
  const { real, viewed, sessionId } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real;
  // La letra es de la persona real con sesión, también en "Ver como" (igual que en el layout del panel).
  const [textSize, extras, [current], photos, support] = await Promise.all([
    getTextSize(db, real.id),
    getAccountExtras(db, real.id),
    db.select({ createdAt: session.createdAt }).from(session).where(eq(session.id, sessionId)),
    // La foto es de la persona que se ve (en "Ver como", la vista), como el nombre y el correo.
    getMyPhotos(db, getPhotoStorage(), member.id),
    isSupportUser(db, member.id),
  ]);
  const shownPhoto = photos.own ?? photos.team;
  // El de Gerencia lo cambia Soporte; el de los demás, Gerencia (src/lib/accounts/email-change.ts).
  const manager = member.role === 'duena' || can(member, 'cuentas.gestionar');
  const emailHelp = support ? 'Con este correo entras.' : `Con este correo entras. Para cambiarlo, contacta a ${manager ? 'Soporte' : 'Gerencia'}.`;
  const initial = member.name.trim().charAt(0).toUpperCase() || '·';
  // Solo quien revisa solicitudes, y no en "Ver como" (es un ajuste de la persona real).
  const showEmailCard = showRequestEmailToggle({ member: real, viewing: !!viewed });
  // Con la tarjeta de avisos, las siguientes recorren un lugar en la entrada escalonada.
  const nextI = showEmailCard ? 4 : 3;

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[26px]">
      <header className="rise flex items-center gap-4">
        {shownPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shownPhoto} alt="" className="size-16 flex-none rounded-full bg-rose object-cover object-[50%_18%]" />
        ) : (
          <span aria-hidden className="grid size-16 flex-none place-items-center rounded-full bg-accent text-2xl font-semibold text-accent-foreground">
            {initial}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">Mi cuenta</p>
          <h1 className="mt-1.5 text-[clamp(32px,6.4vw,38px)] break-words lg:text-[44px]">{member.name}</h1>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
        <Card className="rise gap-3.5 px-5 md:px-6" style={{ '--i': 1 } as React.CSSProperties}>
          <h2 className="text-[22px]">Tus datos</h2>
          <AccountPhoto key={photos.own ?? ''} name={member.name} own={photos.own} team={photos.team} readOnly={!!viewed} />
          {viewed ? (
            <dl className="flex flex-col gap-3.5">
              <div>
                <dt className="text-base text-muted-foreground">Nombre</dt>
                <dd className="font-medium">{member.name}</dd>
              </div>
              <div>
                <dt className="text-base text-muted-foreground">Correo</dt>
                <dd className="font-medium break-all">{member.email}</dd>
                <dd className="mt-1 flex items-start gap-1.5 text-base text-muted-foreground">
                  <Lock aria-hidden className="mt-1 size-4 shrink-0" />
                  {emailHelp}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="flex flex-col gap-4">
              <NameForm initial={member.name} />
              <div className="flex flex-col gap-2">
                <Label htmlFor="c-m">Correo</Label>
                <Input id="c-m" value={member.email} readOnly aria-describedby="h-cm" />
                <p id="h-cm" className="flex items-start gap-1.5 text-base text-muted-foreground">
                  <Lock aria-hidden className="mt-1 size-4 shrink-0" />
                  {emailHelp}
                </p>
              </div>
            </div>
          )}
        </Card>

        <Card className="rise gap-3.5 px-5 md:px-6" style={{ '--i': 2 } as React.CSSProperties}>
          <h2 className="text-[22px]">Contraseña</h2>
          {viewed ? (
            <p className="text-muted-foreground">En &quot;Ver como&quot; no se cambia la contraseña de nadie.</p>
          ) : (
            <PasswordForm lastChanged={extras.passwordChangedAt ? longDateShort(extras.passwordChangedAt) : null} />
          )}
        </Card>

        {showEmailCard && (
          <Card className="rise gap-1 px-5 md:px-6" style={{ '--i': 3 } as React.CSSProperties}>
            <h2 className="text-[22px]">Avisos por correo</h2>
            <RequestEmailToggle initial={extras.emailOnRequests} />
          </Card>
        )}

        <Card className="rise gap-3.5 px-5 md:px-6" style={{ '--i': nextI } as React.CSSProperties}>
          <h2 className="text-[22px]">Cómo se ve el panel</h2>
          {viewed ? <p className="text-muted-foreground">En «Ver como» no se cambia la letra.</p> : <TextSizePicker initial={textSize} />}
        </Card>

        {viewed ? (
          <Card variant="sunk" className="rise gap-3.5 px-5 md:px-6 lg:col-span-2" style={{ '--i': nextI + 1 } as React.CSSProperties}>
            <h2 className="font-sans text-lg font-medium">Sesión</h2>
            <p className="text-muted-foreground">En &quot;Ver como&quot; no se sale. Usa &quot;Salir de esta vista&quot; arriba.</p>
          </Card>
        ) : (
          <SessionsCard started={current ? sessionStartLabel(current.createdAt) : null} style={{ '--i': nextI + 1 } as React.CSSProperties} />
        )}
      </div>
    </div>
  );
}
