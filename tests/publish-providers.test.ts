import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DispatchUncertainError, githubPublisher, publisherFromEnv, runName, simulatedPublisher } from '@/lib/publish/providers';

const cfg = { token: 'tok', repo: 'estudio/luma-web', workflow: 'pages-deploy.yml', branch: 'main' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const run = (over: Record<string, unknown> = {}) => ({ id: 99, display_title: runName(12), status: 'completed', conclusion: 'success', html_url: 'https://github.com/x/runs/99', ...over });
const ref = { numero: 12, startedAt: new Date('2026-11-18T10:00:00Z'), runId: null };

describe('githubPublisher', () => {
  it('pide el workflow con el número de publicación', async () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await githubPublisher(cfg, f).dispatch(12)).toEqual({ runId: null });
    expect(f).toHaveBeenCalledWith('https://api.github.com/repos/estudio/luma-web/actions/workflows/pages-deploy.yml/dispatches', {
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer tok', Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }),
      body: JSON.stringify({ ref: 'main', inputs: { publicacion: '12' }, return_run_details: true }),
      signal: expect.any(AbortSignal),
    });
  });

  it('si GitHub no acepta, falla con el detalle', async () => {
    const f = vi.fn(async () => new Response('Bad credentials', { status: 401 }));
    await expect(githubPublisher(cfg, f).dispatch(12)).rejects.toThrow('GitHub respondió 401');
  });

  it('si la red falla o se agota el tiempo, rechaza sin mostrar el token', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const err = await githubPublisher(cfg, f as unknown as typeof fetch).dispatch(12).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).not.toContain('tok');
    expect((f.mock.calls[0] as unknown as [string, { signal: AbortSignal }])[1].signal).toBeInstanceOf(AbortSignal);
  });

  it('recorta el cuerpo del error de GitHub', async () => {
    const f = vi.fn(async () => new Response('x'.repeat(2000), { status: 500 }));
    const err = await githubPublisher(cfg, f).dispatch(12).catch((e: Error) => e);
    expect((err as Error).message.length).toBeLessThan(700);
  });

  it('encuentra la corrida por su nombre y dice cómo terminó', async () => {
    const f = vi.fn(async () => json({ workflow_runs: [run({ id: 1, display_title: 'Despliegue de main' }), run()] }));
    expect(await githubPublisher(cfg, f).check(ref)).toEqual({ state: 'done', ok: true, runId: '99', conclusion: 'success', detail: expect.stringContaining('success') });
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('/actions/workflows/pages-deploy.yml/runs?');
    expect(url).toContain('event=workflow_dispatch');
    expect(url).toContain('created=%3E%3D2026-11-18T09%3A58%3A00Z');
  });

  it('una corrida cancelada dice su conclusión (la reconstrucción la vuelve a pedir sin contarla como fallo)', async () => {
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [run({ conclusion: 'cancelled' })] })).check(ref)).toMatchObject({ state: 'done', ok: false, conclusion: 'cancelled' });
  });

  it('con un margen propio, busca desde ahí y no toma una corrida creada antes (M-1 de la revisión del caso 7)', async () => {
    const f = vi.fn(async () => json({ workflow_runs: [run({ created_at: '2026-11-18T09:59:00Z' })] }));
    expect(await githubPublisher(cfg, f).check({ ...ref, margenMs: 30_000 })).toEqual({ state: 'not_found' });
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain('created=%3E%3D2026-11-18T09%3A59%3A30Z');
    const g = async () => json({ workflow_runs: [run({ created_at: '2026-11-18T10:00:05Z' })] });
    expect(await githubPublisher(cfg, g).check({ ...ref, margenMs: 30_000 })).toMatchObject({ state: 'done', ok: true });
  });

  it('en curso, fallida y no encontrada', async () => {
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [run({ status: 'in_progress', conclusion: null })] })).check(ref)).toEqual({ state: 'running', runId: '99' });
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [run({ conclusion: 'failure' })] })).check(ref)).toMatchObject({ state: 'done', ok: false });
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [] })).check(ref)).toEqual({ state: 'not_found' });
  });

  it('con el número de corrida ya conocido, la consulta directo', async () => {
    const f = vi.fn(async () => json(run()));
    await githubPublisher(cfg, f).check({ ...ref, runId: '99' });
    expect((f.mock.calls[0] as unknown[])[0]).toBe('https://api.github.com/repos/estudio/luma-web/actions/runs/99');
  });
});

describe('githubPublisher: número de corrida, plazo y token', () => {
  it('si GitHub devuelve el número de corrida, lo entrega', async () => {
    const f = vi.fn(async () => json({ workflow_run_id: 555, run_url: 'u', html_url: 'h' }));
    expect(await githubPublisher(cfg, f).dispatch(12)).toEqual({ runId: '555' });
  });

  it('si GitHub no conoce return_run_details (422), repite sin él', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"message":"Invalid request. return_run_details is not a permitted key."}', { status: 422 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await githubPublisher(cfg, f).dispatch(12)).toEqual({ runId: null });
    expect(f).toHaveBeenCalledTimes(2);
    expect(JSON.parse((f.mock.calls[1] as [string, { body: string }])[1].body)).toEqual({ ref: 'main', inputs: { publicacion: '12' } });
  });

  it('un aviso cortado por tiempo es "incierto", no una falla', async () => {
    const f = vi.fn(async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    });
    await expect(githubPublisher(cfg, f as unknown as typeof fetch).dispatch(12)).rejects.toBeInstanceOf(DispatchUncertainError);
  });

  it('dice cuándo empezó a trabajar la corrida', async () => {
    const f = async () => json({ workflow_runs: [run({ status: 'in_progress', conclusion: null, run_started_at: '2026-11-18T10:03:00Z' })] });
    expect(await githubPublisher(cfg, f).check(ref)).toEqual({ state: 'running', runId: '99', startedRunningAt: new Date('2026-11-18T10:03:00Z') });
    const queued = async () => json({ workflow_runs: [run({ status: 'queued', conclusion: null, run_started_at: '2026-11-18T10:00:01Z' })] });
    // En la fila todavía no cuenta: GitHub llena run_started_at aunque no haya empezado.
    expect(await githubPublisher(cfg, queued).check(ref)).toEqual({ state: 'running', runId: '99' });
  });

  it('lee de cada respuesta cuándo vence el token', async () => {
    const seen: Date[] = [];
    const f = async () => new Response(null, { status: 204, headers: { 'github-authentication-token-expiration': '2027-11-18 12:00:00 UTC' } });
    await githubPublisher({ ...cfg, onTokenExpiration: (d) => seen.push(d) }, f).dispatch(12);
    expect(seen).toEqual([new Date('2027-11-18T12:00:00Z')]);
  });

  it('tokenExpiration pregunta a GitHub sin disparar nada', async () => {
    const f = vi.fn<typeof fetch>(async () => json({ id: 1 }, 200));
    const p = githubPublisher(cfg, async (...a: Parameters<typeof fetch>) => {
      await f(...a);
      return new Response('{}', { status: 200, headers: { 'github-authentication-token-expiration': '2027-01-02 03:04:05 UTC' } });
    });
    expect(await p.tokenExpiration()).toEqual(new Date('2027-01-02T03:04:05Z'));
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toBe('https://api.github.com/repos/estudio/luma-web/actions/workflows/pages-deploy.yml');
    expect((f.mock.calls[0][1] as RequestInit | undefined)?.method).toBeUndefined();
  });

  it('anota el vencimiento solo cuando cambia, y tokenExpiration no lo anota dos veces', async () => {
    const seen: Date[] = [];
    let header = '2027-11-18 12:00:00 UTC';
    const f = async () => new Response('{}', { status: 200, headers: { 'github-authentication-token-expiration': header } });
    const p = githubPublisher({ ...cfg, onTokenExpiration: (d) => seen.push(d) }, f);
    await p.check({ ...ref, runId: '99' }).catch(() => {});
    await p.check({ ...ref, runId: '99' }).catch(() => {});
    expect(await p.tokenExpiration()).toEqual(new Date('2027-11-18T12:00:00Z'));
    expect(seen).toEqual([new Date('2027-11-18T12:00:00Z')]);
    header = '2028-01-01 00:00:00 UTC';
    expect(await p.tokenExpiration()).toEqual(new Date('2028-01-01T00:00:00Z'));
    expect(seen).toEqual([new Date('2027-11-18T12:00:00Z'), new Date('2028-01-01T00:00:00Z')]);
  });

  it('entiende la zona como desfase', async () => {
    const at = async (header: string) =>
      githubPublisher(cfg, async () => new Response('{}', { status: 200, headers: { 'github-authentication-token-expiration': header } })).tokenExpiration();
    expect(await at('2027-11-18 12:00:00 +0000')).toEqual(new Date('2027-11-18T12:00:00Z'));
    expect(await at('2027-11-18 12:00:00 -0700')).toEqual(new Date('2027-11-18T19:00:00Z'));
    expect(await at('2027-11-18 12:00:00 +05:30')).toEqual(new Date('2027-11-18T06:30:00Z'));
  });

  it('si la cabecera no se entiende, avisa una sola vez y no anota nada', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const seen: Date[] = [];
    const f = async () => new Response('{}', { status: 200, headers: { 'github-authentication-token-expiration': 'mañana temprano' } });
    const p = githubPublisher({ ...cfg, onTokenExpiration: (d) => seen.push(d) }, f);
    expect(await p.tokenExpiration()).toBeNull();
    expect(await p.tokenExpiration()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('mañana temprano');
    expect(seen).toEqual([]);
    warn.mockRestore();
  });

  it('sin la cabecera no avisa nada', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await githubPublisher(cfg, async () => new Response('{}', { status: 200 })).tokenExpiration()).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('un token vencido o sin permiso se dice claro en el detalle', async () => {
    const f = vi.fn(async () => new Response('Bad credentials', { status: 401 }));
    await expect(githubPublisher(cfg, f).dispatch(12)).rejects.toThrow('token vencido o sin permiso');
  });
});

describe('simulatedPublisher', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'luma-sim-'));
  const file = path.join(dir, 'modo');

  it('termina bien después de los segundos indicados', async () => {
    const p = simulatedPublisher({ seconds: 3, file });
    await p.dispatch(5);
    const start = new Date('2026-11-18T10:00:00Z');
    expect(await p.check({ numero: 5, startedAt: start, runId: null }, new Date(start.getTime() + 1000))).toMatchObject({ state: 'running' });
    expect(await p.check({ numero: 5, startedAt: start, runId: null }, new Date(start.getTime() + 4000))).toMatchObject({ state: 'done', ok: true });
  });

  it('el archivo decide si falla la corrida o el aviso', async () => {
    const p = simulatedPublisher({ seconds: 0, file });
    writeFileSync(file, 'falla');
    expect(await p.check({ numero: 5, startedAt: new Date(0), runId: null }, new Date())).toMatchObject({ state: 'done', ok: false });
    writeFileSync(file, 'no-dispara');
    await expect(p.dispatch(5)).rejects.toThrow('Simulador');
  });

  it('el simulador en "espera" nunca termina', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'sim-'));
    const file = path.join(dir, 'modo');
    writeFileSync(file, 'espera');
    const p = simulatedPublisher({ seconds: 0, file });
    expect(await p.check({ numero: 1, startedAt: new Date(0), runId: null }, new Date(10 ** 12))).toMatchObject({ state: 'running' });
    expect(await p.tokenExpiration()).toBeNull();
  });
});

describe('publisherFromEnv', () => {
  it('en desarrollo, sin nada, usa el simulador', () => {
    expect(() => publisherFromEnv({ NODE_ENV: 'development' })).not.toThrow();
  });
  it('en producción hay que decirlo', () => {
    expect(() => publisherFromEnv({ NODE_ENV: 'production' })).toThrow('Falta PUBLISH_PROVIDER en producción');
    expect(() => publisherFromEnv({ NODE_ENV: 'production', PUBLISH_PROVIDER: 'simulado' })).toThrow('no se permite en producción');
  });
  it('GitHub necesita su token y el repo', () => {
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github' })).toThrow('Faltan GITHUB_TOKEN_PUBLICAR o GITHUB_REPO');
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'a/b' })).not.toThrow();
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'otro' })).toThrow('PUBLISH_PROVIDER no válido');
  });
  it('GITHUB_REPO debe ser dueño/repo', () => {
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'luma-web' })).toThrow('GITHUB_REPO');
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'https://github.com/a/b' })).toThrow('GITHUB_REPO');
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'omarchii/luma-web' })).not.toThrow();
  });
});
