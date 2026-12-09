import { Lock } from 'lucide-react';
import { Pill } from './pill';

export type AccountStatusKind = 'active' | 'invited' | 'off';

/** Estado de una cuenta del equipo: Activa, Invitación enviada o Desactivada (con candado). Letra y línea fina, como toda pastilla (4.6). */
export function AccountStatus({ status }: { status: AccountStatusKind }) {
  if (status === 'off') {
    return (
      <Pill>
        <Lock aria-hidden />
        Desactivada
      </Pill>
    );
  }
  return (
    <Pill tone={status === 'invited' ? 'warn' : 'ok'}>
      <span aria-hidden className="size-2 rounded-full bg-current" />
      {status === 'invited' ? 'Invitación enviada' : 'Activa'}
    </Pill>
  );
}
