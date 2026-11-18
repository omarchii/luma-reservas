import { describe, expect, it } from 'vitest';
import { UPLOADS_PER_HOUR, uploadAllowed } from '@/lib/photos/upload-limit';

describe('límite de subidas', () => {
  it('30 por persona por hora', () => {
    expect(UPLOADS_PER_HOUR).toBe(30);
    const t0 = 1_000_000;
    for (let i = 0; i < 30; i++) expect(uploadAllowed('ana', t0 + i)).toBe(true);
    expect(uploadAllowed('ana', t0 + 31)).toBe(false);
    expect(uploadAllowed('beto', t0 + 31)).toBe(true);
    expect(uploadAllowed('ana', t0 + 60 * 60_000 + 1)).toBe(true);
  });
});
