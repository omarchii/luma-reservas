import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { profileChangeRequest, user } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { closeNotifications, notifyUsers } from '@/lib/notifications/service';

/** Por qué se retira una solicitud abierta. */
export type WithdrawReason = 'coach' | 'ficha_cambiada' | 'cuenta_desactivada' | 'ficha_quitada';

/**
 * Retira la solicitud abierta de una ficha y cierra sus avisos para todas. Usar dentro de una transacción
 * que ya bloqueó la ficha (orden de bloqueo: ficha y después solicitud).
 * - 'coach': la coach la retiró ella misma.
 * - 'ficha_cambiada': la ficha cambió de cuenta; si la coach que la pidió sigue activa, se le avisa.
 * - 'cuenta_desactivada': se desactivó la cuenta de la coach (ya no puede entrar, no se le avisa).
 * - 'ficha_quitada': se quitó la ficha del equipo; si la coach sigue activa, se le avisa.
 */
export async function withdrawOpenRequestForMember(tx: DbOrTx, actorId: string | null, ficha: { id: string; name: string }, reason: WithdrawReason) {
  const closed = await tx
    .update(profileChangeRequest)
    .set({ status: 'retirada', updatedAt: new Date() })
    .where(and(eq(profileChangeRequest.teamMemberId, ficha.id), eq(profileChangeRequest.status, 'en_revision')))
    .returning({ id: profileChangeRequest.id, requestedBy: profileChangeRequest.requestedBy });
  for (const r of closed) {
    await closeNotifications(tx, r.id);
    // A la coach solo se le avisa cuando no fue ella ni se desactivó su cuenta.
    const coachMessage: string | undefined = (
      {
        ficha_cambiada: 'Tu solicitud de cambio se retiró porque cambió tu ficha del equipo. Puedes mandarla de nuevo.',
        ficha_quitada: 'Tu solicitud de cambio se cerró porque tu ficha ya no está en el equipo.',
      } as Partial<Record<WithdrawReason, string>>
    )[reason];
    if (coachMessage && r.requestedBy) {
      const [coach] = await tx.select({ active: user.active }).from(user).where(eq(user.id, r.requestedBy));
      if (coach?.active) await notifyUsers(tx, [r.requestedBy], { message: coachMessage, href: '/panel/mi-perfil', actorId });
    }
    const summary = {
      coach: `${ficha.name} retiró su solicitud de cambio`,
      ficha_cambiada: `Se retiró la solicitud de cambio de ${ficha.name} porque cambió la cuenta ligada a su ficha`,
      cuenta_desactivada: `Se retiró la solicitud de cambio de ${ficha.name} porque se desactivó su cuenta`,
      ficha_quitada: `Se retiró la solicitud de cambio de ${ficha.name} porque se quitó su ficha del equipo`,
    }[reason];
    await logAudit(tx, { actorId, action: 'perfil.retirar', entity: 'solicitud', entityId: r.id, summary });
  }
}
