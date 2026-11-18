import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Cómo va la corrida que reconstruye la web. `startedRunningAt`: cuándo salió de la fila y empezó a trabajar. */
export type RunCheck =
  | { state: 'running'; runId?: string; startedRunningAt?: Date }
  | { state: 'done'; ok: boolean; runId?: string; detail: string }
  | { state: 'not_found' };
export type RunRef = { numero: number; startedAt: Date; runId: string | null };

/** GitHub pudo haber aceptado el aviso, pero la respuesta no llegó a tiempo: se busca la corrida por nombre. */
export class DispatchUncertainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DispatchUncertainError';
  }
}

/** Quien reconstruye la web. Intercambiable como el correo: GitHub de verdad o un simulador. */
export interface Publisher {
  /** `runId` si GitHub lo devolvió al aceptar el aviso. */
  dispatch(numero: number): Promise<{ runId: string | null }>;
  check(run: RunRef, now?: Date): Promise<RunCheck>;
  /** Cuándo vence el token (null si no aplica o GitHub no lo dice). */
  tokenExpiration(): Promise<Date | null>;
}

/** El workflow de la web lleva este nombre (`run-name`); así se encuentra la corrida. */
export const runName = (numero: number) => `Publicación ${numero}`;

const TIMEOUT_MS = 10_000;
/** El cuerpo de error de GitHub puede ser largo; se recorta para no llenar la bitácora. */
const errorBody = async (res: Response) => (await res.text()).slice(0, 500);

/** "dueño/repo": letras, números, guion, punto y guion bajo, como los acepta GitHub. */
export const REPO_PATTERN = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

type GithubRun = { id: number; display_title: string; status: string; conclusion: string | null; html_url: string; run_started_at?: string | null };

function fromRun(run: GithubRun): RunCheck {
  const runId = String(run.id);
  // En la fila (queued) GitHub ya llena run_started_at aunque no haya empezado: solo cuenta en in_progress.
  if (run.status === 'in_progress' && run.run_started_at) return { state: 'running', runId, startedRunningAt: new Date(run.run_started_at) };
  if (run.status !== 'completed') return { state: 'running', runId };
  return { state: 'done', ok: run.conclusion === 'success', runId, detail: `La corrida ${run.html_url} terminó con "${run.conclusion}"` };
}

/** "2027-11-18 12:00:00 UTC" → Date. */
function parseExpiration(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v.replace(' UTC', 'Z').replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
}

const isTimeout = (err: unknown) => err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');

export function githubPublisher(
  cfg: { token: string; repo: string; workflow: string; branch: string; onTokenExpiration?: (d: Date) => void },
  fetchImpl: typeof fetch = fetch,
): Publisher {
  const api = `https://api.github.com/repos/${cfg.repo}/actions`;
  const workflow = `${api}/workflows/${encodeURIComponent(cfg.workflow)}`;
  const headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  /** Toda llamada lleva plazo y, de paso, anota cuándo vence el token si GitHub lo dice. */
  const call = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const res = await fetchImpl(url, { ...init, headers: { ...headers, ...init.headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const exp = parseExpiration(res.headers.get('github-authentication-token-expiration'));
    if (exp) cfg.onTokenExpiration?.(exp);
    return res;
  };
  const fail = async (res: Response, what: string) => {
    const hint = res.status === 401 || res.status === 403 ? ' (token vencido o sin permiso)' : '';
    return new Error(`GitHub respondió ${res.status}${hint} ${what}: ${await errorBody(res)}`);
  };
  async function get<T>(url: string): Promise<T> {
    const res = await call(url);
    if (!res.ok) throw await fail(res, `en ${url}`);
    return (await res.json()) as T;
  }
  return {
    async dispatch(numero) {
      const body = { ref: cfg.branch, inputs: { publicacion: String(numero) } };
      const send = (b: object) => call(`${workflow}/dispatches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      let res: Response;
      try {
        // return_run_details hace que GitHub devuelva el número de corrida (200) en vez de 204.
        res = await send({ ...body, return_run_details: true });
        // Un GitHub que no conoce la opción responde 422: se repite sin ella.
        if (res.status === 422) res = await send(body);
      } catch (err) {
        if (isTimeout(err)) throw new DispatchUncertainError(`GitHub no contestó a tiempo al pedir la publicación ${numero}`);
        throw err;
      }
      if (!res.ok) throw await fail(res, `al pedir la publicación ${numero}`);
      if (res.status === 200) {
        const data = (await res.json().catch(() => ({}))) as { workflow_run_id?: number };
        return { runId: data.workflow_run_id ? String(data.workflow_run_id) : null };
      }
      return { runId: null };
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
    async tokenExpiration() {
      const res = await call(workflow);
      if (!res.ok) throw await fail(res, 'al revisar el token');
      return parseExpiration(res.headers.get('github-authentication-token-expiration'));
    },
  };
}

/**
 * Para local y pruebas: termina bien después de `seconds`. Si el archivo `file` dice "falla", la corrida
 * termina mal; si dice "no-dispara", el aviso falla al momento; si dice "espera", la corrida nunca termina
 * (para probar el plazo). Sin archivo, todo sale bien.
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
      return { runId: null };
    },
    async check(run, now = new Date()) {
      const runId = `simulada-${run.numero}`;
      if (mode() === 'espera') return { state: 'running', runId };
      if (now.getTime() - run.startedAt.getTime() < opts.seconds * 1000) return { state: 'running', runId };
      const ok = mode() !== 'falla';
      return { state: 'done', ok, runId, detail: ok ? 'Simulador: la web quedó lista' : 'Simulador: la web no se pudo construir' };
    },
    async tokenExpiration() {
      return null;
    },
  };
}

/** Guarda cuándo vence el token (lo lee el aviso diario, Task 18). Si falla, solo se anota. */
async function recordTokenExpiration(d: Date) {
  try {
    // Import dinámico: este archivo no debe cargar la base al importarse en pruebas.
    const { db } = await import('@/db');
    const { writeState } = await import('@/lib/system-state');
    await writeState(db, 'github.token_vence', d.toISOString());
  } catch (err) {
    console.error('[publicar] no se pudo guardar el vencimiento del token', err);
  }
}

export function publisherFromEnv(env: Record<string, string | undefined> = process.env): Publisher {
  const provider = env.PUBLISH_PROVIDER;
  if (provider === 'github') {
    const { GITHUB_TOKEN_PUBLICAR, GITHUB_REPO } = env;
    if (!GITHUB_TOKEN_PUBLICAR || !GITHUB_REPO) throw new Error('Faltan GITHUB_TOKEN_PUBLICAR o GITHUB_REPO para publicar con GitHub');
    if (!REPO_PATTERN.test(GITHUB_REPO)) throw new Error(`GITHUB_REPO debe ser "dueño/repo" (por ejemplo omarchii/luma-web) y llegó "${GITHUB_REPO}"`);
    return githubPublisher({
      token: GITHUB_TOKEN_PUBLICAR,
      repo: GITHUB_REPO,
      workflow: env.GITHUB_WORKFLOW || 'pages-deploy.yml',
      branch: env.GITHUB_BRANCH || 'main',
      onTokenExpiration: (d) => void recordTokenExpiration(d),
    });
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
