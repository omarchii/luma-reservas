import { describe, expect, it } from 'vitest';
import { DEFAULT_SAVED_MESSAGE, avisoAlGuardar, jsonSame, nextAfterSave } from '@/lib/hooks/use-versioned-form';

describe('nextAfterSave', () => {
  it('si no cambió nada desde el envío, muestra lo que devolvió el servidor ya limpio', () => {
    const sent = { whatsapp: '998 123 4567' };
    const server = { whatsapp: '529981234567' };
    expect(nextAfterSave(sent, sent, server)).toEqual({ value: server, keptTyping: false });
  });

  it('si siguió escribiendo mientras se guardaba, conserva lo nuevo', () => {
    const sent = { alt: 'Reformers' };
    const latest = { alt: 'Reformers frente a la ventana' };
    expect(nextAfterSave(latest, sent, { alt: 'Reformers' })).toEqual({ value: latest, keptTyping: true });
  });

  it('compara por contenido, no por referencia', () => {
    expect(nextAfterSave({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] }, { a: 2, b: [] }).keptTyping).toBe(false);
  });

  it('usa la comparación que se le pase', () => {
    const sameName = (x: { name: string; at: number }, y: { name: string; at: number }) => x.name === y.name;
    const r = nextAfterSave({ name: 'Ana', at: 2 }, { name: 'Ana', at: 1 }, { name: 'Ana', at: 3 }, sameName);
    expect(r).toEqual({ value: { name: 'Ana', at: 3 }, keptTyping: false });
  });
});

describe('jsonSame', () => {
  it('distingue valores distintos', () => {
    expect(jsonSame({ a: '' }, { a: '' })).toBe(true);
    expect(jsonSame({ a: '' }, { a: ' ' })).toBe(false);
    expect(jsonSame({ photoId: null }, { photoId: 'x' })).toBe(false);
  });
});

describe('avisoAlGuardar', () => {
  it('con `message: null` no hay aviso: quien guarda pone el suyo', () => {
    expect(avisoAlGuardar(null)).toBeNull();
  });
  it('sin `message`, el aviso por omisión; con uno, ese', () => {
    expect(avisoAlGuardar(undefined)).toBe(DEFAULT_SAVED_MESSAGE);
    expect(avisoAlGuardar('Listo, agregaste a Ana.')).toBe('Listo, agregaste a Ana.');
  });
});
