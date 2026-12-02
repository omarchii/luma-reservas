import { describe, expect, it } from 'vitest';
import { conoceteInicial } from '@/components/alumna/conocete-form';

describe('Conócete con lo guardado', () => {
  it('la primera vez, todo sin marcar', () => {
    expect(conoceteInicial(null)).toEqual({ hasInjury: null, injury: '', pregnant: null });
    expect(conoceteInicial(undefined)).toEqual({ hasInjury: null, injury: '', pregnant: null });
  });

  it('si no contestó, sale sin marcar (no como «No»)', () => {
    expect(conoceteInicial({ hasInjury: null, injury: '', pregnant: null })).toEqual({ hasInjury: null, injury: '', pregnant: null });
  });

  it('«No» sale como «No», y «Sí» con su cuál', () => {
    expect(conoceteInicial({ hasInjury: false, injury: '', pregnant: false })).toEqual({ hasInjury: false, injury: '', pregnant: false });
    expect(conoceteInicial({ hasInjury: true, injury: 'Rodilla derecha', pregnant: true })).toEqual({ hasInjury: true, injury: 'Rodilla derecha', pregnant: true });
  });
});
