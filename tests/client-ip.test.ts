import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientIp, clientIpFrom, IP_HEADER, resetIpWarningForTests, conexionDe } from '@/lib/client-ip';

const req = (h: Record<string, string>) => new Request('http://x/', { headers: h });

describe('clientIp', () => {
  it('usa X-Real-IP, la que pone el proxy de Railway', () => {
    expect(IP_HEADER).toBe('x-real-ip');
    expect(clientIp(req({ 'x-real-ip': '203.0.113.7' }))).toBe('203.0.113.7');
  });
  it('no confía en X-Forwarded-For (la puede escribir cualquiera)', () => {
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }))).toBe('local');
  });
  it('un valor que no es IP cuenta como sin IP', () => {
    expect(clientIp(req({ 'x-real-ip': 'hola' }))).toBe('local');
    expect(clientIp(req({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
  });

  describe('aviso por falta de X-Real-IP', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
      resetIpWarningForTests();
    });
    it('en producción avisa una sola vez y sigue devolviendo local', () => {
      vi.stubEnv('NODE_ENV', 'production');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(clientIp(req({}))).toBe('local');
      expect(clientIp(req({ 'x-real-ip': 'hola' }))).toBe('local');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('[ip] Una petición llegó sin X-Real-IP');
    });
    it('en producción con IP válida no avisa', () => {
      vi.stubEnv('NODE_ENV', 'production');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      clientIp(req({ 'x-real-ip': '203.0.113.7' }));
      expect(warn).not.toHaveBeenCalled();
    });
    it('en desarrollo nunca avisa', () => {
      vi.stubEnv('NODE_ENV', 'development');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      clientIp(req({}));
      expect(warn).not.toHaveBeenCalled();
    });
  });
});

describe('conexionDe', () => {
  it('IPv4 entera; IPv6 por su red de /64; una IPv4 escrita como IPv6 es la misma IPv4', () => {
    expect(conexionDe('187.1.1.1')).toBe('187.1.1.1');
    expect(conexionDe('2806:10ae:1:2::1')).toBe('2806:10ae:1:2');
    expect(conexionDe('2806:10AE:0001:2:aaaa:bbbb:cccc:dddd')).toBe('2806:10ae:1:2');
    expect(conexionDe('2806::1')).toBe('2806:0:0:0');
    expect(conexionDe('::ffff:187.1.1.1')).toBe('187.1.1.1');
    expect(conexionDe('::ffff:bb01:101')).toBe('187.1.1.1');
  });
  it('sin una IP que sirva, null', () => {
    expect(conexionDe('local')).toBeNull();
    expect(conexionDe('')).toBeNull();
    expect(conexionDe(undefined)).toBeNull();
  });
});

describe('clientIpFrom', () => {
  it('lee la IP de los encabezados, como clientIp de la petición', () => {
    expect(clientIpFrom(new Headers({ 'x-real-ip': '10.0.0.7' }))).toBe('10.0.0.7');
    expect(clientIpFrom(new Headers({ 'x-real-ip': 'no es una ip' }))).toBe('local');
    expect(clientIpFrom(new Headers())).toBe('local');
  });
});
