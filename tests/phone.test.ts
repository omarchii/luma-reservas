import { describe, expect, it } from 'vitest';
import { countryOptions, displayPhone, filterCountries, FIRST_COUNT, formatNational, joinPhone, normalizePhone, phoneWithCode, sharesCode, splitPhone } from '@/lib/phone';
import { caretPosition, phoneTyped } from '@/lib/phone-caret';

describe('teléfono', () => {
  it('separa lo guardado, con o sin +', () => {
    expect(splitPhone('+52 998 407 8307')).toEqual({ country: 'MX', national: '9984078307' });
    expect(splitPhone('529984078307')).toEqual({ country: 'MX', national: '9984078307' });
    expect(splitPhone('998 407 8307')).toEqual({ country: 'MX', national: '9984078307' });
    expect(splitPhone('')).toEqual({ country: 'MX', national: '' });
    expect(splitPhone('', 'US')).toEqual({ country: 'US', national: '' });
    expect(splitPhone('+34 612 345 678').country).toBe('ES');
  });
  it('la lada +1 respeta el país elegido', () => {
    expect(splitPhone('+1 305 555 0123', 'US').country).toBe('US');
    expect(splitPhone('+1 305 555 0123', 'CA').country).toBe('CA');
  });
  it('escribe con espacios y no deja pasar dígitos de más', () => {
    expect(joinPhone('MX', '9984078307')).toBe('+52 998 407 8307');
    expect(joinPhone('MX', '99840783079999')).toBe('+52 998 407 8307');
    expect(joinPhone('MX', '')).toBe('');
    expect(formatNational('MX', '9984078307')).toBe('998 407 8307');
    expect(formatNational('MX', '998')).toBe('998');
  });
  it('guarda un solo formato y rechaza lo incompleto', () => {
    const one = { display: '+52 998 407 8307', digits: '529984078307' };
    for (const v of ['+52 998 407 8307', '529984078307', '9984078307', '+52 (998) 407-8307']) expect(normalizePhone(v)).toEqual(one);
    for (const v of ['', '123', '+52 998 407', 'hola']) expect(normalizePhone(v)).toBeNull();
    expect(normalizePhone('+1 305 555 0123')?.digits).toBe('13055550123');
  });
  it('dice el país solo si la lada es de varios', () => {
    expect(sharesCode('MX')).toBe(false);
    expect(sharesCode('US')).toBe(true);
  });
  it('México va primero', () => {
    expect(countryOptions().slice(0, 3).map((c) => c.code)).toEqual(['MX', 'US', 'CA']);
    expect(countryOptions()[0].name).toBe('México');
  });
  it('busca países sin acentos ni mayúsculas, por nombre o por lada', () => {
    const all = countryOptions();
    expect(filterCountries(all, '')).toBe(all);
    expect(filterCountries(all, '   ')).toBe(all);
    expect(all.slice(0, FIRST_COUNT).map((o) => o.code)).toEqual(['MX', 'US', 'CA']);
    expect(filterCountries(all, 'mexico').map((o) => o.code)).toContain('MX');
    expect(filterCountries(all, 'MÉXICO')[0].name).toBe('México');
    expect(filterCountries(all, 'can')[0].code).toBe('CA');
    expect(filterCountries(all, '52').every((o) => o.calling.startsWith('52'))).toBe(true);
    expect(filterCountries(all, '+52').map((o) => o.code)).toContain('MX');
    expect(filterCountries(all, '1').map((o) => o.code).slice(0, 2)).toEqual(['US', 'CA']);
    expect(filterCountries(all, 'zzzz')).toEqual([]);
    // Sin separación y en el mismo orden que la lista.
    const orden = all.map((o) => o.code);
    const dos = filterCountries(all, 'a').map((o) => o.code);
    expect(dos).toEqual(orden.filter((c) => dos.includes(c)));
  });
});

describe('cómo se muestra un teléfono guardado', () => {
  it('los de México, sin la lada y agrupados', () => {
    expect(displayPhone('+52 998 214 5530')).toBe('998 214 5530');
    expect(displayPhone('9982145530')).toBe('998 214 5530');
  });

  it('los de otros países conservan su lada', () => {
    expect(displayPhone('+1 415 555 2671')).toBe('+1 415 555 2671');
  });

  it('un número que no se puede leer se deja tal cual, con su +', () => {
    expect(displayPhone('+999123456')).toBe('+999123456');
  });

  it('lo que no tiene dígitos se deja tal cual', () => {
    expect(displayPhone('')).toBe('');
  });

  // En Mis datos y en Tu cuenta, la alumna lee su celular con lada (D-60).
  it('con su lada: los de México con +52 y los de otro país con la suya', () => {
    expect(phoneWithCode('+52 998 214 5530')).toBe('+52 998 214 5530');
    expect(phoneWithCode('9982145530')).toBe('+52 998 214 5530');
    expect(phoneWithCode('+1 415 555 2671')).toBe('+1 415 555 2671');
    expect(phoneWithCode('+999123456')).toBe('+999123456');
    expect(phoneWithCode('')).toBe('');
  });
});

describe('el cursor del teléfono', () => {
  it('queda después del mismo número de dígitos, aunque se agreguen espacios', () => {
    expect(caretPosition('998 214 5530', 3)).toBe(3);
    expect(caretPosition('998 214 5530', 4)).toBe(5);
    expect(caretPosition('998 214 5530', 10)).toBe(12);
    expect(caretPosition('998', 0)).toBe(0);
  });
});

describe('lo que se escribió en el teléfono', () => {
  it('pegar el número completo cambia el país', () => {
    const r = phoneTyped('+1 415 555 0100', 15, 'MX');
    expect(r.country).toBe('US');
    expect(r.value).toBe(joinPhone('US', '4155550100'));
    expect(r.caretDigits).toBeNull();
  });
  it('escribir guarda los dígitos antes del cursor', () => {
    const r = phoneTyped('998 21', 6, 'MX');
    expect(r.country).toBeUndefined();
    expect(r.value).toBe(joinPhone('MX', '998 21'));
    expect(r.caretDigits).toBe(5);
  });
  it('con el cursor en medio cuenta solo los dígitos de antes, y sin cursor, todos', () => {
    expect(phoneTyped('998 214', 2, 'MX').caretDigits).toBe(2);
    expect(phoneTyped('99821', null, 'MX').caretDigits).toBe(5);
  });
});
