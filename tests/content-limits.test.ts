import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TEXT_LIMITS } from '@/lib/content/limits';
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
