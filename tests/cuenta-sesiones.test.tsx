import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, refresh: () => {} }) }));
vi.mock('@/lib/auth-client', () => ({ authClient: { revokeSessions: vi.fn() } }));
vi.mock('@/lib/hooks/use-sign-out', () => ({ useSignOut: () => ({ signOut: () => {}, leaving: false }) }));
const { SessionsCard } = await import('@/app/panel/cuenta/sessions-card');

const html = renderToStaticMarkup(<SessionsCard />);
const botones = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1], dentro: m[2] }));
const clases = (attrs: string) => /class="([^"]*)"/.exec(attrs)?.[1].split(' ') ?? [];

describe('Cuenta: cerrar sesión y cerrar en todos (crítica 1, F7)', () => {
  it('dos botones iguales: la misma forma y su ícono de 18', () => {
    expect(botones).toHaveLength(2);
    const [a, b] = botones.map((x) => clases(x.attrs).filter((c) => c !== ''));
    expect(a.sort()).toEqual(b.sort());
    for (const x of botones) expect(x.dentro).toMatch(/<svg[^>]*size-\[1\.125rem\]/);
    // Si no cabe, el ícono se quita en los dos a la vez: la misma regla en los dos.
    const [i, j] = botones.map((x) => /<svg[^>]*class="([^"]*)"/.exec(x.dentro)?.[1].split(' ').filter((c) => !c.startsWith('lucide')).sort());
    expect(i).toEqual(j);
  });
  it('«Cerrar en todos» corto a la vista; el lector oye la frase entera, que empieza con lo que se ve', () => {
    const todos = botones[1];
    expect(todos.attrs).toContain('aria-label="Cerrar en todos mis dispositivos"');
    expect(todos.dentro.replace(/<[^>]+>/g, '')).toBe('Cerrar en todos mis dispositivos');
    expect(todos.dentro).toMatch(/<span class="hidden [^"]*:inline"> mis dispositivos<\/span>/);
    expect(botones[0].dentro.replace(/<[^>]+>/g, '')).toBe('Cerrar sesión');
  });
});
