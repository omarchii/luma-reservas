import { describe, expect, it } from 'vitest';
import { tokenEmail } from '@/lib/email/templates';
import { tokenNotice } from '@/lib/maintenance/token-notice';

const DAY = 24 * 60 * 60_000;
const now = new Date('2026-11-18T12:00:00Z');

describe('aviso del token', () => {
  it('sin fecha o con más de 30 días, no avisa', () => {
    expect(tokenNotice(null, null, now)).toBeNull();
    expect(tokenNotice(new Date(now.getTime() + 40 * DAY), null, now)).toBeNull();
  });
  it('dentro de 30 días avisa, y luego una vez por semana', () => {
    const exp = new Date(now.getTime() + 20 * DAY);
    expect(tokenNotice(exp, null, now)).toEqual({ daysLeft: 20 });
    expect(tokenNotice(exp, new Date(now.getTime() - 3 * DAY), now)).toBeNull();
    expect(tokenNotice(exp, new Date(now.getTime() - 8 * DAY), now)).toEqual({ daysLeft: 20 });
  });
  it('ya vencido: avisa con días negativos', () => {
    expect(tokenNotice(new Date(now.getTime() - 2 * DAY), null, now)).toEqual({ daysLeft: -2 });
  });
});

describe('correo del token', () => {
  it('antes de vencer: dice cuántos días faltan y los pasos', () => {
    const m = tokenEmail({ daysLeft: 20, repo: 'dueno/luma-web', footer: {}, assetsBase: 'https://x.mx/correo' });
    expect(m.subject).toBe('El botón Publicar de LÜMA deja de funcionar pronto');
    expect(m.text).toContain('vence en 20 días');
    expect(m.text).toContain('dueno/luma-web');
    expect(m.text).toContain('GITHUB_TOKEN_PUBLICAR');
  });
  it('ya vencido: cambia el asunto', () => {
    const m = tokenEmail({ daysLeft: -1, repo: '', footer: {}, assetsBase: 'https://x.mx/correo' });
    expect(m.subject).toBe('El botón Publicar de LÜMA dejó de funcionar');
    expect(m.text).toContain('venció hace 1 día');
  });
});
