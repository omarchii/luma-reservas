import { describe, expect, it, vi } from 'vitest';
import { AlreadySentError, resendDriver, type Respuesta } from '@/lib/email/drivers';
import { claseDeFalla, ResendError } from '@/lib/email/fallas';

const msg = { to: 'a@prueba.mx', subject: 'Hola', text: 't', html: '<p>t</p>' };
const contesta = (status: number, name?: string, extra: { message?: string; headers?: Record<string, string> } = {}) =>
  vi.fn(async () => new Response(JSON.stringify({ name, message: extra.message ?? 'x' }), { status, headers: extra.headers })) as unknown as typeof fetch;
const fallaCon = async (f: typeof fetch) => resendDriver('k', 'f', f).send(msg).then(() => null, (e: unknown) => e);

describe('claseDeFalla: lo que dice la página de errores de Resend', () => {
  it.each([
    [429, 'daily_quota_exceeded', 'cupo'],
    [429, 'monthly_quota_exceeded', 'cupo'],
    [429, 'rate_limit_exceeded', 'pasajera'],
    [500, 'application_error', 'pasajera'],
    [503, 'service_unavailable', 'pasajera'],
    [409, 'concurrent_idempotent_requests', 'pasajera'],
    [401, 'validation_error', 'cuenta'],
    [403, 'suspended_api_key', 'cuenta'],
    [400, 'validation_error', 'correo'],
    [422, 'missing_required_field', 'correo'],
  ] as const)('%i %s es «%s»', async (status, name, clase) => {
    expect(claseDeFalla(await fallaCon(contesta(status, name)))).toBe(clase);
  });

  it('un 400 porque la llave no vale es de la cuenta, no de ese correo', async () => {
    expect(claseDeFalla(await fallaCon(contesta(400, 'validation_error', { message: 'API key is invalid' })))).toBe('cuenta');
  });

  it('sin respuesta (tiempo agotado o sin red) es pasajera', async () => {
    const colgado = ((_: string, i: RequestInit) => new Promise((_r, no) => i.signal!.addEventListener('abort', () => no(i.signal!.reason)))) as unknown as typeof fetch;
    expect(claseDeFalla(await resendDriver('k', 'f', colgado, 10).send(msg).catch((e: unknown) => e))).toBe('pasajera');
    expect(claseDeFalla(new TypeError('fetch failed'))).toBe('pasajera');
  });

  it('lo que no viene del proveedor no se reintenta', () => {
    expect(claseDeFalla(new Error('la base'))).toBe('otra');
    expect(claseDeFalla(new TypeError('x is not a function'))).toBe('otra');
  });

  it('el error guarda el estado y el nombre, y conserva su mensaje de siempre', async () => {
    const e = await fallaCon(contesta(429, 'daily_quota_exceeded'));
    expect(e).toBeInstanceOf(ResendError);
    expect(e).toMatchObject({ status: 429, codigo: 'daily_quota_exceeded' });
    expect((e as Error).message).toMatch(/^Resend respondió 429: /);
  });
});

describe('lo que el envío dice de cada respuesta', () => {
  const con = async (f: typeof fetch, m: typeof msg & { idempotencyKey?: string } = msg) => {
    const r: Respuesta[] = [];
    await resendDriver('k', 'f', f, 50, (x) => r.push(x)).send(m).catch(() => undefined);
    return r;
  };

  it('lee cuántos van gastados hoy, al salir y al rechazarlo', async () => {
    expect(await con(contesta(200, undefined, { headers: { 'x-resend-daily-quota': '42' } }))).toMatchObject([{ usados: 42, falla: null }]);
    expect(await con(contesta(429, 'daily_quota_exceeded', { headers: { 'x-resend-daily-quota': '100' } }))).toMatchObject([{ usados: 100, falla: 'cupo' }]);
  });

  it('sin el encabezado, o con algo que no es un número, no hay conteo', async () => {
    expect(await con(contesta(200))).toMatchObject([{ usados: null, falla: null }]);
    expect(await con(contesta(200, undefined, { headers: { 'x-resend-daily-quota': 'muchos' } }))).toMatchObject([{ usados: null }]);
  });

  it('un correo que ya había salido con esa llave no dice si están saliendo ahora', async () => {
    expect(await con(contesta(409, 'invalid_idempotent_request'), { ...msg, idempotencyKey: 'k1' })).toMatchObject([{ falla: 'otra' }]);
  });

  it('si quien escucha truena, el envío sigue igual', async () => {
    await expect(resendDriver('k', 'f', contesta(200), 50, () => { throw new Error('x'); }).send(msg)).resolves.toBeUndefined();
    await expect(resendDriver('k', 'f', contesta(409, 'invalid_idempotent_request'), 50, () => { throw new Error('x'); }).send({ ...msg, idempotencyKey: 'k' })).rejects.toBeInstanceOf(AlreadySentError);
  });
});
