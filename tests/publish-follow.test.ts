import { describe, expect, it } from 'vitest';
import { createEpoch, followStep, outcomeAfterReviewClosed } from '@/components/publish/follow';
import type { PublishView } from '@/lib/publish/view-types';

function view(p: Partial<PublishView> = {}): PublishView {
  return { canPublish: true, readOnly: false, count: 0, countByArea: { estudio: 0, equipo: 0, galeria: 0 }, changes: [], missingAlt: [], invalidSettings: [], running: null, lastDone: null, lastFailed: null, lastFailedReason: null, ...p };
}

describe('createEpoch', () => {
  it('una respuesta de una época anterior ya no vale', () => {
    const epoch = createEpoch();
    const e = epoch.current();
    expect(epoch.isCurrent(e)).toBe(true);
    epoch.bump(); // se pulsó Publicar mientras la consulta iba en camino
    expect(epoch.isCurrent(e)).toBe(false);
    expect(epoch.isCurrent(epoch.current())).toBe(true);
  });
});

describe('followStep', () => {
  it('empieza a seguir una publicación que arrancó en otra pestaña', () => {
    const changes = [{ summary: 'Teléfono', target: { kind: 'setting', key: 'contacto', field: 'telefono' } }] as PublishView['changes'];
    const step = followStep(null, view({ running: { numero: 3, startedAt: '2026-11-19T15:00:00.000Z' }, changes }));
    expect(step).toEqual({ watching: { numero: 3, items: ['Teléfono'], path: '/contacto' }, result: null });
  });

  it('lleva la ruta de la sección del equipo', () => {
    const changes = [{ summary: 'Bio', target: { kind: 'member', id: 'a', field: 'bio' } }] as PublishView['changes'];
    const step = followStep(null, view({ running: { numero: 5, startedAt: '2026-11-19T15:00:00.000Z' }, changes }));
    expect(step.watching).toEqual({ numero: 5, items: ['Bio'], path: '/nosotras#equipo' });
  });

  it('mientras sigue en curso no hay resultado', () => {
    const w = { numero: 3, items: ['a'], path: '/' };
    expect(followStep(w, view({ running: { numero: 3, startedAt: '2026-11-19T15:00:00.000Z' } }))).toEqual({ watching: w, result: null });
  });

  it('terminó bien si es la última lista', () => {
    const step = followStep({ numero: 3, items: ['a'], path: '/' }, view({ lastDone: { numero: 3, when: 'hoy', by: null } }));
    expect(step).toEqual({ watching: null, result: { type: 'ok', when: 'hoy', items: ['a'], path: '/' } });
  });

  it('terminó mal si la última lista es otra', () => {
    const step = followStep({ numero: 3, items: ['a'], path: '/' }, view({ lastDone: { numero: 2, when: 'ayer', by: null }, lastFailed: { numero: 3 } }));
    expect(step).toEqual({ watching: null, result: { type: 'fail' } });
  });

  it('quien no puede publicar no sigue nada ni recibe resultado', () => {
    expect(followStep(null, view({ canPublish: false, running: { numero: 3, startedAt: '2026-11-19T15:00:00.000Z' } }))).toEqual({ watching: null, result: null });
    expect(followStep({ numero: 3, items: [], path: '/' }, view({ canPublish: false }))).toEqual({ watching: null, result: null });
  });

  it('si ya empezó otra, cierra la anterior y sigue la nueva', () => {
    const step = followStep({ numero: 3, items: [], path: '/' }, view({ running: { numero: 4, startedAt: '2026-11-19T15:00:00.000Z' }, lastDone: { numero: 3, when: 'hoy', by: null } }));
    expect(step.result).toEqual({ type: 'ok', when: 'hoy', items: [], path: '/' });
    expect(step.watching).toEqual({ numero: 4, items: [], path: '/' });
  });
});

describe('outcomeAfterReviewClosed', () => {
  it('al cerrar la revisión se borra "¡Listo!" pero no la falla', () => {
    expect(outcomeAfterReviewClosed({ type: 'ok', when: 'hoy, 10:52', items: ['Cambió el teléfono del estudio'], path: '/contacto' })).toBeNull();
    expect(outcomeAfterReviewClosed({ type: 'fail' })).toEqual({ type: 'fail' });
    expect(outcomeAfterReviewClosed(null)).toBeNull();
  });
});
