import { describe, expect, it } from 'vitest';
import { CODES_PER_EMAIL, CODES_PER_IP, CODES_PER_IP_PRUEBAS, CODE_WINDOW_MS, createCodeLimiter } from '@/lib/alumna/code-limit';

const T = 1_000_000;

describe('límite de códigos para entrar', () => {
  it('deja pedir 5 por correo cada 15 minutos', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) expect(limiter.allow('sofia@prueba.mx', `10.0.0.${i}`, T)).toBe(true);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.99', T)).toBe(false);
    expect(limiter.allow('otra@prueba.mx', '10.0.0.99', T)).toBe(true);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.99', T + CODE_WINDOW_MS)).toBe(true);
  });

  it('y 20 por IP, aunque cambie de correo', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_IP; i++) expect(limiter.allow(`alumna${i}@prueba.mx`, '10.0.0.1', T)).toBe(true);
    expect(limiter.allow('una-mas@prueba.mx', '10.0.0.1', T)).toBe(false);
    expect(limiter.allow('una-mas@prueba.mx', '10.0.0.2', T)).toBe(true);
  });

  it('el mismo correo con mayúsculas cuenta igual', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) expect(limiter.allow('Sofia@Prueba.mx', `10.0.0.${i}`, T)).toBe(true);
    expect(limiter.allow(' sofia@prueba.mx ', '10.0.0.99', T)).toBe(false);
  });

  it('un pedido que rechaza la IP no gasta el cupo del correo', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_IP; i++) limiter.allow(`alumna${i}@prueba.mx`, '10.0.0.1', T);
    // Desde la IP agotada se intenta llenarle el buzón a otra alumna.
    for (let i = 0; i < CODES_PER_EMAIL; i++) expect(limiter.allow('sofia@prueba.mx', '10.0.0.1', T)).toBe(false);
    // Ella, desde su propia IP, todavía puede pedir sus 5.
    for (let i = 0; i < CODES_PER_EMAIL; i++) expect(limiter.allow('sofia@prueba.mx', '10.0.0.2', T)).toBe(true);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.2', T)).toBe(false);
  });

  it('el correo vuelve a poder justo al cumplirse los 15 minutos', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) limiter.allow('sofia@prueba.mx', `10.0.0.${i}`, T);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.99', T + CODE_WINDOW_MS - 1)).toBe(false);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.98', T + CODE_WINDOW_MS)).toBe(true);
  });

  it('la IP vuelve a poder justo al cumplirse los 15 minutos', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_IP; i++) limiter.allow(`alumna${i}@prueba.mx`, '10.0.0.1', T);
    expect(limiter.allow('una-mas@prueba.mx', '10.0.0.1', T + CODE_WINDOW_MS - 1)).toBe(false);
    expect(limiter.allow('otra-mas@prueba.mx', '10.0.0.1', T + CODE_WINDOW_MS)).toBe(true);
  });

  it('con el límite de pruebas, una sola IP pide muchos más', () => {
    const limiter = createCodeLimiter({ perIp: CODES_PER_IP_PRUEBAS });
    for (let i = 0; i < 100; i++) expect(limiter.allow(`alumna${i}@prueba.mx`, '127.0.0.1', T)).toBe(true);
  });
});
