import { describe, expect, it } from 'vitest';
import { EMPTY, changedPreviewFields, groupIssues, groupOf, withDefaults, withSavedGroups, type Values } from '@/app/panel/estudio/studio-form-utils';
import { SEED_SETTINGS } from '@/lib/content/seed-data';

const base = (): Values => structuredClone(SEED_SETTINGS) as Values;

describe('withDefaults', () => {
  it('completa con vacío lo que falta o no es texto', () => {
    expect(withDefaults('contacto', { telefono: 5, correo: 'a@b.mx' })).toEqual({ telefono: '', whatsapp: '', correo: 'a@b.mx' });
    expect(withDefaults('redes', null)).toEqual(EMPTY.redes);
  });

  it('del horario quita lo dañado y convierte lo que se entiende', () => {
    expect(withDefaults('horario', { renglones: [{ dias: 'Lunes' }, 'x', { dias: 'A ratos', horas: 'temprano' }] })).toEqual({ renglones: [{ dias: 'A ratos', horas: 'temprano' }] });
    expect(withDefaults('horario', { renglones: [{ dias: 'lunes a domingo', horas: '7AM - 9AM' }] }).renglones[0]).toMatchObject({ dias: 'Todos los Días', turnos: [['07:00', '09:00']] });
    expect(withDefaults('horario', { renglones: 'x' })).toEqual(EMPTY.horario);
  });
});

describe('groupIssues', () => {
  it('nombra cada campo como grupo-campo', () => {
    const v = { renglones: [{ dias: 'Lunes', horas: '' }] };
    expect(groupIssues('horario', v)).toEqual({ fields: { 'horario-renglones.0.horas': 'Escribe el horario o "Cerrado".' }, general: null });
  });

  it('lo que no es de un campo va aparte, sin id', () => {
    const r = groupIssues('contacto', 'nada' as never);
    expect(r.general).toBeTruthy();
    expect(Object.keys(r.fields)).not.toContain('contacto-');
  });

  it('sin problemas, vacío', () => {
    expect(groupIssues('contacto', base().contacto)).toEqual({ fields: {}, general: null });
  });

  it('groupOf saca el grupo del id', () => {
    expect(groupOf('horario-renglones.0.horas')).toBe('horario');
    expect(groupOf('contacto-telefono')).toBe('contacto');
  });
});

describe('changedPreviewFields', () => {
  it('solo lo que cambió y se ve en la vista previa', () => {
    const a = base();
    const b = base();
    b.contacto.telefono = '+52 998 000 0000';
    expect(changedPreviewFields(a, b)).toEqual(['telefono']);
    b.horario.renglones[1].horas = '8AM - 1PM';
    expect(changedPreviewFields(a, b)).toEqual(['telefono', 'renglones']);
    b.redes.instagram = 'https://instagram.com/otra';
    expect(changedPreviewFields(a, b)).toEqual(['telefono', 'renglones', 'instagram']);
    expect(changedPreviewFields(a, base())).toEqual([]);
  });
});

describe('withSavedGroups', () => {
  it('regresa a lo guardado solo los grupos de la hoja que se cerró', () => {
    const saved = base();
    const now = { ...base(), contacto: { ...saved.contacto, correo: 'otro@correo.mx' }, redes: { instagram: 'https://instagram.com/otra' } };
    const next = withSavedGroups(now, saved, ['contacto']);
    expect(next.contacto).toEqual(saved.contacto);
    expect(next.redes).toEqual({ instagram: 'https://instagram.com/otra' });
  });
});
