import { Lock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { getTextSize } from '@/lib/accounts/text-size';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { requirePanelSession } from '@/lib/session';
import { ChangePasswordButton, SignOutButton } from './account-actions';
import { TextSizePicker } from './text-size-picker';

export default async function CuentaPage() {
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real;
  // La letra es de la persona real con sesión, también en "Ver como" (igual que en el layout del panel).
  const textSize = await getTextSize(db, real.id);
  const initial = member.name.trim().charAt(0).toUpperCase() || '·';

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[26px]">
      <header className="rise flex items-center gap-4">
        <span aria-hidden className="grid size-16 flex-none place-items-center rounded-full bg-accent text-2xl font-semibold text-accent-foreground">
          {initial}
        </span>
        <div className="min-w-0">
          <p className="text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">Mi cuenta</p>
          <h1 className="mt-1.5 text-[clamp(32px,6.4vw,38px)] break-words lg:text-[44px]">{member.name}</h1>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
        <Card className="rise gap-3.5 px-5 md:px-6" style={{ '--i': 1 } as React.CSSProperties}>
          <h2 className="text-[22px]">Tus datos</h2>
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
                Con este correo entras. Para cambiarlo, pídeselo a una dueña.
              </dd>
            </div>
            {member.role && (
              <div>
                <dt className="text-base text-muted-foreground">Rol</dt>
                <dd className="font-medium">{ROLE_LABELS[member.role]}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card className="rise gap-3.5 px-5 md:px-6" style={{ '--i': 2 } as React.CSSProperties}>
          <h2 className="text-[22px]">Contraseña</h2>
          {viewed ? (
            // Cambiar la contraseña mandaría un correo a la persona vista: en "Ver como" no se hace nada.
            <p className="text-muted-foreground">En &quot;Ver como&quot; no se cambia la contraseña de nadie.</p>
          ) : (
            <>
              <p className="text-muted-foreground">Te mandamos un correo con un enlace para poner una nueva.</p>
              <ChangePasswordButton email={member.email} />
            </>
          )}
        </Card>

        <Card className="rise gap-3.5 px-5 md:px-6" style={{ '--i': 3 } as React.CSSProperties}>
          <h2 className="text-[22px]">Cómo se ve el panel</h2>
          {viewed ? <p className="text-muted-foreground">En «Ver como» no se cambia la letra.</p> : <TextSizePicker initial={textSize} />}
        </Card>

        <Card variant="sunk" className="rise gap-3.5 px-5 md:px-6 lg:col-span-2 lg:flex-row lg:items-center lg:justify-between" style={{ '--i': 4 } as React.CSSProperties}>
          <div>
            <h2 className="font-sans text-lg font-medium">Sesión</h2>
            <p className="text-muted-foreground">{viewed ? 'En "Ver como" no se sale. Usa "Salir de esta vista" arriba.' : 'Para salir del panel en este teléfono o computadora.'}</p>
          </div>
          {!viewed && <SignOutButton />}
        </Card>
      </div>
    </div>
  );
}
