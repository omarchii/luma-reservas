import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { user } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import type { Actor } from '@/lib/permissions/service';

export const TEXT_SIZES = ['normal', 'grande', 'mas-grande'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export const TEXT_SIZE_LABELS: Record<TextSize, string> = { normal: 'Normal', grande: 'Grande', 'mas-grande': 'Más grande' };

export async function getTextSize(db: DbOrTx, userId: string): Promise<TextSize> {
  const [u] = await db.select({ t: user.textSize }).from(user).where(eq(user.id, userId));
  return TEXT_SIZES.find((s) => s === u?.t) ?? 'normal';
}

/** Cada quien cambia solo el suyo; no necesita permisos. */
export async function setTextSize(db: DbOrTx, actor: Actor, raw: unknown): Promise<TextSize> {
  const size = TEXT_SIZES.find((s) => s === raw);
  if (!size) throw new UserFacingError('Revisa los datos.');
  await db.update(user).set({ textSize: size, updatedAt: new Date() }).where(eq(user.id, actor.id));
  return size;
}
