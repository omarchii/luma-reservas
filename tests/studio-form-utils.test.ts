import { describe, expect, it } from 'vitest';
import { EMPTY, changedPreviewFields, groupIssues, groupOf, removedHoursMessage, withDefaults, type Values } from '@/app/panel/estudio/studio-form-utils';
import { SEED_SETTINGS } from '@/lib/content/seed-data';

const base = (): Values => structuredClone(SEED_SETTINGS) as Values;

describe('withDefaults', () => {
  it('completa con vacío lo que falta o no es texto', () => {
    expect(withDefaults('contacto', { telefono: 5, correo: 'a@b.mx' })).toEqual({ telefono: '', whatsapp: '', correo: 'a@b.mx' });
    expect(withDefaults('redes', null)).toEqual(EMPTY.redes);
  });

  it('limpia los horarios y deja al menos uno', () => {
    expect(withDefaults('horario', { renglones: [{ dias: 'Lunes' }, 'x'] })).toEqual({ renglones: [{ dias: 'Lunes', horas: '' }, { dias: '', horas: '' }] });
    expect(withDefaults('horario', { renglones: [] })).toEqual(EMPTY.horario);
  });
});

describe('removedHoursMessage', () => {
  it('un solo día va en plural', () => {
    expect(removedHoursMessage('Domingo')).toBe('Quitaste el horario de los domingos.');
    expect(removedHoursMessage(' sábados ')).toBe('Quitaste el horario de los sábados.');
    expect(removedHoursMessage('Lunes')).toBe('Quitaste el horario de los lunes.');
  });

  it('un grupo de días se lee tal cual; vacío, sin días', () => {
    expect(removedHoursMessage('Lunes a viernes')).toBe('Quitaste el horario de lunes a viernes.');
    expect(removedHoursMessage('  ')).toBe('Quitaste un horario.');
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
    b.redes.instagram = 'https://instagram.com/otra';
    expect(changedPreviewFields(a, b)).toEqual(['telefono']);
    b.horario.renglones[1].horas = '8AM - 1PM';
    expect(changedPreviewFields(a, b)).toEqual(['telefono', 'renglones']);
    expect(changedPreviewFields(a, base())).toEqual([]);
  });
});
