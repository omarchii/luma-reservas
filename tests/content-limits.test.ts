import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TEXT_LIMITS, applyPaste, counterTone } from '@/lib/content/limits';
import { httpsUrl, limitedText, optionalHttpsUrl } from '@/lib/content/schemas';
import { UserFacingError } from '@/lib/errors';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';

describe('límites de texto', () => {
  it('tiene los números de la spec', () => {
    expect(TEXT_LIMITS).toMatchObject({ teamName: 28, teamRole: 20, certification: 40, bio: 180, alt: 120, address: 90, hoursLine: 32 });
  });

  it('limitedText recorta espacios y rechaza de más con un mensaje claro', () => {
    const s = limitedText('bio', { label: 'La bio' });
    expect(s.parse('  hola  ')).toBe('hola');
    const r = s.safeParse('a'.repeat(181));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('La bio puede tener hasta 180 letras.');
    expect(s.parse('')).toBe('');
  });

  it('limitedText con required pide escribir algo', () => {
    const s = limitedText('teamName', { label: 'El nombre', required: 'Escribe su nombre.' });
    expect(s.safeParse('   ').error?.issues[0].message).toBe('Escribe su nombre.');
  });

  it('optionalHttpsUrl acepta vacío o https y rechaza lo demás', () => {
    const s = optionalHttpsUrl('el enlace de Instagram');
    expect(s.parse('')).toBe('');
    expect(s.parse(' https://instagram.com/lumapilates.cun ')).toBe('https://instagram.com/lumapilates.cun');
    expect(s.safeParse('instagram.com/x').error?.issues[0].message).toBe('Revisa el enlace de Instagram: debe empezar con https://');
    expect(s.safeParse('http://x.com').success).toBe(false);
  });

  it('httpsUrl pide escribir el enlace si viene vacío', () => {
    const s = httpsUrl('el enlace de Instagram');
    expect(s.safeParse('   ').error?.issues[0].message).toBe('Escribe el enlace de Instagram.');
    expect(s.parse('https://instagram.com/x')).toBe('https://instagram.com/x');
  });
});

describe('applyPaste', () => {
  it('deja pasar lo que cabe', () => {
    expect(applyPaste('hola ', 'mundo', 5, 5, 20)).toEqual({ value: 'hola mundo', trimmed: false });
  });
  it('recorta lo que no cabe y avisa', () => {
    expect(applyPaste('abc', 'defgh', 3, 3, 5)).toEqual({ value: 'abcde', trimmed: true });
  });
  it('respeta el texto seleccionado que se reemplaza', () => {
    expect(applyPaste('abcdef', 'XY', 1, 5, 6)).toEqual({ value: 'aXYf', trimmed: false });
  });
  it('al pegar al inicio o en medio solo recorta lo pegado, no el texto que ya estaba', () => {
    expect(applyPaste('Hola mundo', 'XXXXX', 0, 0, 12)).toEqual({ value: 'XXHola mundo', trimmed: true });
    expect(applyPaste('Hola mundo', '12345', 4, 4, 12)).toEqual({ value: 'Hola12 mundo', trimmed: true });
  });
  it('no parte un emoji a la mitad', () => {
    // 'ab' + '😀' (2 unidades) no cabe en 3: se queda fuera el emoji entero.
    expect(applyPaste('ab', '😀z', 2, 2, 3)).toEqual({ value: 'ab', trimmed: true });
    expect(applyPaste('a', 'b😀c', 1, 1, 3)).toEqual({ value: 'ab', trimmed: true });
    expect(applyPaste('a', '😀c', 1, 1, 3)).toEqual({ value: 'a😀', trimmed: true });
  });
  it('si lo que ya estaba pasa del límite, no lo borra', () => {
    expect(applyPaste('abcdefghij', 'XY', 10, 10, 8)).toEqual({ value: 'abcdefghij', trimmed: true });
    expect(applyPaste('abcdefghij', 'XY', 0, 4, 8)).toEqual({ value: 'XYefghij', trimmed: false });
  });
});

describe('counterTone', () => {
  it('cambia de color cerca del límite', () => {
    expect(counterTone(100, 180)).toBe('normal');
    expect(counterTone(162, 180)).toBe('near');
    expect(counterTone(180, 180)).toBe('full');
  });
});

describe('parseInput', () => {
  it('devuelve la ruta completa del campo con error', () => {
    const s = z.object({ renglones: z.array(z.object({ horas: z.string().max(2, 'Muy largo') })) });
    try {
      parseInput(s, { renglones: [{ horas: 'abc' }] });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(UserFacingError);
      expect((err as UserFacingError).field).toBe('renglones.0.horas');
      expect((err as UserFacingError).message).toBe('Muy largo');
    }
  });
});

describe('joinEs', () => {
  it('une en español', () => {
    expect(joinEs([])).toBe('');
    expect(joinEs(['la bio'])).toBe('la bio');
    expect(joinEs(['la bio', 'la foto'])).toBe('la bio y la foto');
    expect(joinEs(['a', 'b', 'c'])).toBe('a, b y c');
  });
});
