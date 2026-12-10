import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import { alMinuto, escucharReloj, limitesDeLectura, tocaReleer } from '@/lib/panel/clases/reloj';

const en = (hora: string) => studioInstant('2026-12-09', hora).getTime();

describe('el reloj de Clases', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('va por minutos: el segundo no cambia nada', () => {
    expect(alMinuto(en('08:52') + 59_999)).toBe(en('08:52'));
    expect(alMinuto(en('08:53'))).toBe(en('08:53'));
  });

  it('avisa cada 10 segundos solo si se ve, se pone al día al volver a verla y al soltarlo ya no avisa', () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    const avisar = vi.fn();
    const soltar = escucharReloj(avisar, doc);
    vi.advanceTimersByTime(20_000);
    expect(avisar).toHaveBeenCalledTimes(2);
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(3_600_000);
    expect(avisar).toHaveBeenCalledTimes(2);
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(avisar).toHaveBeenCalledTimes(3);
    soltar();
    doc.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(60_000);
    expect(avisar).toHaveBeenCalledTimes(3);
  });
});

describe('cuándo se vuelve a leer la pantalla', () => {
  const c = (hora: string, extra: Partial<{ esSuya: boolean; status: 'programada' | 'cancelada' }> = {}) => ({
    startsAt: studioInstant('2026-12-09', hora), durationMinutes: 50, status: extra.status ?? ('programada' as const), acceso: { esSuya: extra.esSuya ?? false },
  });

  it('al terminar cada clase y, en las suyas, al abrir su lista; una cancelada no cuenta', () => {
    expect(limitesDeLectura([c('08:00'), c('10:00', { esSuya: true }), c('18:00', { status: 'cancelada', esSuya: true })], 30)).toEqual([en('08:50'), en('09:30'), en('10:50')]);
  });

  const limites = [en('08:50'), en('09:30'), en('10:50')];
  it('nada antes de la hora ni por lo que la lectura ya traía', () => {
    expect(tocaReleer({ limites, leido: en('09:00'), ahora: en('09:29'), previo: null })).toBeNull();
    expect(tocaReleer({ limites, leido: en('09:30'), ahora: en('09:45'), previo: null })).toBeNull();
  });
  it('una vez al pasar la hora; con la lectura nueva, ya no', () => {
    const uno = tocaReleer({ limites, leido: en('09:00'), ahora: en('09:30'), previo: null });
    expect(uno).toEqual({ limite: en('09:30'), veces: 1, en: en('09:30') });
    expect(tocaReleer({ limites, leido: en('09:00'), ahora: en('09:30'), previo: uno })).toBeNull();
    expect(tocaReleer({ limites, leido: en('09:30') + 4_000, ahora: en('09:31'), previo: uno })).toBeNull();
  });
  it('si el servidor aún no llegaba a esa hora (el reloj del aparato va adelantado), una vez más al minuto, y ya', () => {
    const uno = tocaReleer({ limites, leido: en('09:00'), ahora: en('09:30'), previo: null });
    const dos = tocaReleer({ limites, leido: en('09:30') - 2_000, ahora: en('09:31'), previo: uno });
    expect(dos).toEqual({ limite: en('09:30'), veces: 2, en: en('09:31') });
    expect(tocaReleer({ limites, leido: en('09:30') - 1_000, ahora: en('09:40'), previo: dos })).toBeNull();
  });
  it('una pestaña dormida que pasó varias horas las junta en una lectura', () => {
    expect(tocaReleer({ limites, leido: en('08:00'), ahora: en('12:00'), previo: null })).toEqual({ limite: en('10:50'), veces: 1, en: en('12:00') });
  });
});
