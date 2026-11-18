import { describe, expect, it } from 'vitest';
import { clientIp, IP_HEADER } from '@/lib/client-ip';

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
});
