import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Cómo va la corrida que reconstruye la web. */
export type RunCheck = { state: 'running'; runId?: string } | { state: 'done'; ok: boolean; runId?: string; detail: string } | { state: 'not_found' };
export type RunRef = { numero: number; startedAt: Date; runId: string | null };

/** Quien reconstruye la web. Intercambiable como el correo: GitHub de verdad o un simulador. */
export interface Publisher {
  dispatch(numero: number): Promise<void>;
  check(run: RunRef, now?: Date): Promise<RunCheck>;
}

/** El workflow de la web lleva este nombre (`run-name`); así se encuentra la corrida. */
export const runName = (numero: number) => `Publicación ${numero}`;

const TIMEOUT_MS = 10_000;
/** El cuerpo de error de GitHub puede ser largo; se recorta para no llenar la bitácora. */
const errorBody = async (res: Response) => (await res.text()).slice(0, 500);

type GithubRun = { id: number; display_title: string; status: string; conclusion: string | null; html_url: string };

function fromRun(run: GithubRun): RunCheck {
  const runId = String(run.id);
  if (run.status !== 'completed') return { state: 'running', runId };
  return { state: 'done', ok: run.conclusion === 'success', runId, detail: `La corrida ${run.html_url} terminó con "${run.conclusion}"` };
}

export function githubPublisher(cfg: { token: string; repo: string; workflow: string; branch: string }, fetchImpl: typeof fetch = fetch): Publisher {
  const api = `https://api.github.com/repos/${cfg.repo}/actions`;
  const workflow = `${api}/workflows/${encodeURIComponent(cfg.workflow)}`;
  const headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  async function get<T>(url: string): Promise<T> {
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`GitHub respondió ${res.status} en ${url}: ${await errorBody(res)}`);
    return (await res.json()) as T;
  }
  return {
    async dispatch(numero) {
      const res = await fetchImpl(`${workflow}/dispatches`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: cfg.branch, inputs: { publicacion: String(numero) } }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`GitHub respondió ${res.status} al pedir la publicación ${numero}: ${await errorBody(res)}`);
    },
    async check(run) {
      if (run.runId) return fromRun(await get<GithubRun>(`${api}/runs/${run.runId}`));
      // Un margen hacia atrás por si los relojes no coinciden.
      const since = new Date(run.startedAt.getTime() - 2 * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const q = new URLSearchParams({ event: 'workflow_dispatch', created: `>=${since}`, per_page: '30' });
      const data = await get<{ workflow_runs: GithubRun[] }>(`${workflow}/runs?${q}`);
      const found = data.workflow_runs.find((r) => r.display_title === runName(run.numero));
      return found ? fromRun(found) : { state: 'not_found' };
    },
  };
}

/**
 * Para local y pruebas: termina bien después de `seconds`. Si el archivo `file` dice "falla", la corrida
 * termina mal; si dice "no-dispara", el aviso falla al momento. Sin archivo, todo sale bien.
 */
export function simulatedPublisher(opts: { seconds: number; file: string }): Publisher {
  const mode = () => {
    try {
      return readFileSync(opts.file, 'utf8').trim();
    } catch {
      return 'ok';
    }
  };
  return {
    async dispatch(numero) {
      if (mode() === 'no-dispara') throw new Error(`Simulador: no se pudo pedir la publicación ${numero}`);
    },
    async check(run, now = new Date()) {
      const runId = `simulada-${run.numero}`;
      if (now.getTime() - run.startedAt.getTime() < opts.seconds * 1000) return { state: 'running', runId };
      const ok = mode() !== 'falla';
      return { state: 'done', ok, runId, detail: ok ? 'Simulador: la web quedó lista' : 'Simulador: la web no se pudo construir' };
    },
  };
}

export function publisherFromEnv(env: Record<string, string | undefined> = process.env): Publisher {
  const provider = env.PUBLISH_PROVIDER;
  if (provider === 'github') {
    const { GITHUB_TOKEN_PUBLICAR, GITHUB_REPO } = env;
    if (!GITHUB_TOKEN_PUBLICAR || !GITHUB_REPO) throw new Error('Faltan GITHUB_TOKEN_PUBLICAR o GITHUB_REPO para publicar con GitHub');
    return githubPublisher({ token: GITHUB_TOKEN_PUBLICAR, repo: GITHUB_REPO, workflow: env.GITHUB_WORKFLOW || 'pages-deploy.yml', branch: env.GITHUB_BRANCH || 'main' });
  }
  if (provider && provider !== 'simulado') throw new Error(`PUBLISH_PROVIDER no válido: "${provider}". Usa "github" o "simulado".`);
  if (!provider && env.NODE_ENV === 'production') throw new Error('Falta PUBLISH_PROVIDER en producción');
  const seconds = Number(env.PUBLISH_SIMULATED_SECONDS ?? 3);
  return simulatedPublisher({
    seconds: Number.isFinite(seconds) ? seconds : 3,
    file: path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.PUBLISH_SIMULATED_FILE || '.publicar-simulado'),
  });
}

const globalForPublisher = globalThis as unknown as { __lumaPublisher?: Publisher };
export function getPublisher(): Publisher {
  return (globalForPublisher.__lumaPublisher ??= publisherFromEnv());
}
