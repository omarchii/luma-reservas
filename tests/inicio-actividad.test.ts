import { describe, expect, it } from 'vitest';
import { activityText } from '@/lib/activity';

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
