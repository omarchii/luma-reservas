import { describe, expect, it } from 'vitest';
import { avisoTrasPermiso, avisosAlAbrir, horasDe, type AlAbrir } from '@/lib/alumna/avisos-al-abrir';

const BASE: AlAbrir = { instalada: true, permiso: 'default', yaPreguntado: false, computadora: false, otraHoja: false, espero: null, hoy: '2026-12-15' };

describe('«¿Te recordamos tus clases?» al abrir desde el inicio (C10)', () => {
  it('la primera vez que la abre instalada, sin haber reservado: pregunta', () => {
    expect(avisosAlAbrir(BASE)).toBe('preguntar');
  });

  it('no sale si no está instalada, en computadora, si ya se le preguntó o si el permiso ya está dado o negado', () => {
    expect(avisosAlAbrir({ ...BASE, instalada: false })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, computadora: true })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, yaPreguntado: true })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, permiso: 'granted' })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, permiso: 'denied' })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, permiso: null })).toBe('nada');
  });

  it('si ese día sale otra hoja (el regalo, la meta, el lugar liberado), espera a otro día', () => {
    expect(avisosAlAbrir({ ...BASE, otraHoja: true })).toBe('esperar');
    expect(avisosAlAbrir({ ...BASE, espero: '2026-12-15' })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, espero: '2026-12-14' })).toBe('preguntar');
  });

  it('lo que dice al contestar', () => {
    expect(avisoTrasPermiso('granted', horasDe(3))).toBe('Listo: te avisamos 3 horas antes.');
    expect(avisoTrasPermiso('granted', horasDe(1))).toBe('Listo: te avisamos 1 hora antes.');
    expect(avisoTrasPermiso('denied', horasDe(3))).toBe('Sin avisos. Préndelos en Cuenta, Avisos.');
    expect(avisoTrasPermiso('default', horasDe(3))).toBe('Sin avisos. Préndelos en Cuenta, Avisos.');
    expect(avisoTrasPermiso('no-disponible', horasDe(3))).toBeNull();
  });
});
