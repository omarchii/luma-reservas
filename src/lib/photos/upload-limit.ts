import { createRateLimiter } from '@/lib/rate-limit';

export const UPLOADS_PER_HOUR = 30;
const uploads = createRateLimiter(UPLOADS_PER_HOUR, 60 * 60_000);
/** Por persona, no por IP: varias personas del estudio comparten el mismo internet. */
export const uploadAllowed = (memberId: string, now = Date.now()) => uploads(memberId, now);
