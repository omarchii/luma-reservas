import { Lock } from 'lucide-react';
import { Pill } from './pill';

export type AccountStatusKind = 'active' | 'invited' | 'off';

/** Estado de una cuenta del equipo: Activa, Invitación enviada o Desactivada (con candado y solo contorno). */
export function AccountStatus({ status }: { status: AccountStatusKind }) {
  if (status === 'off') {
    return (
      <Pill className="bg-transparent shadow-[inset_0_0_0_1px_var(--field)]">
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
