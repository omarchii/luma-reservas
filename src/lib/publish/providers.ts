import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Cómo va la corrida que reconstruye la web. `startedRunningAt`: cuándo salió de la fila y empezó a trabajar. */
export type RunCheck =
  | { state: 'running'; runId?: string; startedRunningAt?: Date }
  /** `conclusion`: la de GitHub (`success`, `failure`, `cancelled`…), si se sabe. */
  | { state: 'done'; ok: boolean; runId?: string; detail: string; conclusion?: string | null }
  | { state: 'not_found' };
/**
 * `margenMs`: sin número de corrida, se busca por nombre entre las creadas desde `startedAt − margenMs` (2 minutos si no
 * se dice, el margen de «Publicar», que usa la hora de Postgres); una creada antes no se toma.
 */
export type RunRef = { numero: number; startedAt: Date; runId: string | null; margenMs?: number };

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

type GithubRun = { id: number; display_title: string; status: string; conclusion: string | null; html_url: string; run_started_at?: string | null; created_at?: string };

function fromRun(run: GithubRun): RunCheck {
  const runId = String(run.id);
  // En la fila (queued) GitHub ya llena run_started_at aunque no haya empezado: solo cuenta en in_progress.
  if (run.status === 'in_progress' && run.run_started_at) return { state: 'running', runId, startedRunningAt: new Date(run.run_started_at) };
  if (run.status !== 'completed') return { state: 'running', runId };
  return { state: 'done', ok: run.conclusion === 'success', runId, conclusion: run.conclusion, detail: `La corrida ${run.html_url} terminó con "${run.conclusion}"` };
}

const EXPIRATION_PATTERN = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})\s*(UTC|Z|[+-]\d{2}:?\d{2})$/;

/** "2027-11-18 12:00:00 UTC", "… +0000" o "… -0700" → Date. Lo que no se entienda da null. */
function parseExpiration(v: string): Date | null {
  const m = EXPIRATION_PATTERN.exec(v.trim());
  if (!m) return null;
  const [, day, time, zone] = m;
  const offset = zone === 'UTC' || zone === 'Z' ? 'Z' : zone.includes(':') ? zone : `${zone.slice(0, 3)}:${zone.slice(3)}`;
  const d = new Date(`${day}T${time}${offset}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/*
 * Solo un corte por tiempo es "incierto". Cualquier otro error de red (aunque el aviso ya se hubiera
 * enviado) se trata como falla segura: la publicación queda en fallo y la web no cambia, porque la
 * puerta pública no entrega una publicación en fallo aunque GitHub llegara a construirla.
 */
const isTimeout = (err: unknown) => err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');

export function githubPublisher(
  cfg: { token: string; repo: string; workflow: string; branch: string; onTokenExpiration?: (d: Date) => void },
  fetchImpl: typeof fetch = fetch,
): Publisher {
  const api = `https://api.github.com/repos/${cfg.repo}/actions`;
  const workflow = `${api}/workflows/${encodeURIComponent(cfg.workflow)}`;
  const headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  /** Toda llamada lleva plazo y, de paso, anota cuándo vence el token si GitHub lo dice. */
  // La última fecha anotada: solo se avisa cuando cambia (no en cada consulta cada 5 segundos).
  let lastExpiration: number | null = null;
  let warnedBadExpiration = false;
  /** Lee la cabecera del vencimiento; si llega pero no se entiende, lo dice una sola vez. */
  const expirationOf = (res: Response): Date | null => {
    const raw = res.headers.get('github-authentication-token-expiration');
    if (!raw) return null;
    const d = parseExpiration(raw);
    if (!d && !warnedBadExpiration) {
      warnedBadExpiration = true;
      console.warn(`[publicar] no se entiende el vencimiento del token que mandó GitHub: "${raw.slice(0, 60)}"`);
    }
    return d;
  };
  const call = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const res = await fetchImpl(url, { ...init, headers: { ...headers, ...init.headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const exp = expirationOf(res);
    if (exp && exp.getTime() !== lastExpiration) {
      lastExpiration = exp.getTime();
      cfg.onTokenExpiration?.(exp);
    }
    return { res, exp };
  };
  const fail = async (res: Response, what: string) => {
    const hint = res.status === 401 || res.status === 403 ? ' (token vencido o sin permiso)' : '';
    return new Error(`GitHub respondió ${res.status}${hint} ${what}: ${await errorBody(res)}`);
  };
  async function get<T>(url: string): Promise<T> {
    const { res } = await call(url);
    if (!res.ok) throw await fail(res, `en ${url}`);
    return (await res.json()) as T;
  }
  return {
    async dispatch(numero) {
      const body = { ref: cfg.branch, inputs: { publicacion: String(numero) } };
      const send = async (b: object) => (await call(`${workflow}/dispatches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).res;
      let res: Response;
      try {
        // return_run_details hace que GitHub devuelva el número de corrida (200) en vez de 204.
        res = await send({ ...body, return_run_details: true });
        // Un GitHub que no conoce la opción responde 422: se repite sin ella.
        if (res.status === 422) {
          // Se suelta el cuerpo de la primera respuesta antes de repetir.
          await res.body?.cancel();
          res = await send(body);
        }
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
      const desde = new Date(run.startedAt.getTime() - (run.margenMs ?? 2 * 60_000));
      const since = desde.toISOString().replace(/\.\d{3}Z$/, 'Z');
      const q = new URLSearchParams({ event: 'workflow_dispatch', created: `>=${since}`, per_page: '30' });
      const data = await get<{ workflow_runs: GithubRun[] }>(`${workflow}/runs?${q}`);
      // GitHub ya filtra por `created`; se revisa también aquí, por si no lo hiciera.
      const found = data.workflow_runs.find(
        (r) => r.display_title === runName(run.numero) && (!r.created_at || new Date(r.created_at).getTime() >= desde.getTime()),
      );
      return found ? fromRun(found) : { state: 'not_found' };
    },
    async tokenExpiration() {
      // `call` ya leyó la cabecera y la anotó si cambió: aquí solo se devuelve.
      const { res, exp } = await call(workflow);
      if (!res.ok) throw await fail(res, 'al revisar el token');
      await res.body?.cancel();
      return exp;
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
  if (env.NODE_ENV === 'production') throw new Error('PUBLISH_PROVIDER=simulado no se permite en producción: la dueña vería "¡Listo!" sin que su página cambie. Usa PUBLISH_PROVIDER=github.');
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
