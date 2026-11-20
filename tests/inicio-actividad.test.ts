import { describe, expect, it } from 'vitest';
import { activityText, timeLabel } from '@/app/panel/inicio/actividad-texto';

describe('activityText', () => {
  it('antepone el nombre de pila al verbo', () => {
    expect(activityText({ actorName: 'Ximena López', summary: 'Cambió el teléfono del estudio', action: 'estudio.guardar' })).toBe('Ximena cambió el teléfono del estudio');
  });
  it('no repite el nombre si la frase ya empieza con él', () => {
    expect(activityText({ actorName: 'Valeria', summary: 'Valeria pidió cambiar la bio', action: null })).toBe('Valeria pidió cambiar la bio');
  });
  it('no antepone nada a las solicitudes, aunque la cuenta se llame distinto que la ficha', () => {
    expect(activityText({ actorName: 'Gaby Coach', summary: 'Gaby pidió cambiar la bio', action: 'perfil.solicitar' })).toBe('Gaby pidió cambiar la bio');
    expect(activityText({ actorName: 'Coach Prueba', summary: 'Gaby corrigió su solicitud de cambio', action: 'perfil.corregir' })).toBe('Gaby corrigió su solicitud de cambio');
  });
  it('lo que hizo LÜMA sola lleva "LÜMA" si empieza con verbo, y va tal cual si es impersonal', () => {
    expect(activityText({ actorName: 'LÜMA', summary: 'Trajo la foto de Gaby desde la web', action: 'contenido.importar_foto' })).toBe('LÜMA trajo la foto de Gaby desde la web');
    expect(activityText({ actorName: null, summary: 'Agregó a Ximena (Dueña)' })).toBe('LÜMA agregó a Ximena (Dueña)');
    expect(activityText({ actorName: 'LÜMA', summary: 'Se cargó el equipo que mostraba la página', action: 'contenido.cargar' })).toBe('Se cargó el equipo que mostraba la página');
  });
  it('deja tal cual el final de una publicación', () => {
    expect(activityText({ actorName: 'LÜMA', summary: 'La página quedó publicada', action: 'web.publicada' })).toBe('La página quedó publicada');
    expect(activityText({ actorName: 'LÜMA', summary: 'No se pudo publicar la página', action: 'web.publicar_fallo' })).toBe('No se pudo publicar la página');
    // Aunque falte la acción, una frase que empieza con artículo no lleva "LÜMA".
    expect(activityText({ actorName: null, summary: 'La página quedó publicada' })).toBe('La página quedó publicada');
  });
});

describe('timeLabel', () => {
  // Cancún es UTC-5 todo el año.
  const at = (h: number, m: number) => new Date(Date.UTC(2026, 10, 19, h + 5, m));
  it('da la hora de Cancún en 12 horas', () => {
    expect(timeLabel(at(15, 20))).toBe('3:20 p. m.');
    expect(timeLabel(at(9, 5))).toBe('9:05 a. m.');
    expect(timeLabel(at(0, 30))).toBe('12:30 a. m.');
    expect(timeLabel(at(12, 0))).toBe('12:00 p. m.');
  });
});
