import { describe, expect, it, vi } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { REMOVE_LABEL, REVERT_LABEL, diffSite, missingAltSlots, settingSideForTest } from '@/lib/publish/diff';
import type { SiteMember, SitePhoto, SiteSnapshot } from '@/lib/publish/site';

const foto = (id: string): SitePhoto => ({ id, smallKey: `${id}-sm.webp`, largeKey: `${id}-lg.webp`, width: 1536, height: 2048 });
const persona = (id: string, name: string, extra: Partial<SiteMember> = {}): SiteMember => ({
  id,
  name,
  role: 'Instructora',
  certification: 'Pilates Reformer',
  bio: 'Da clases con calma.',
  kind: 'instructora',
  photo: foto(`f-${id}`),
  ...extra,
});
function base(): SiteSnapshot {
  return {
    formato: 1,
    estudio: structuredClone(SEED_SETTINGS) as SiteSnapshot['estudio'],
    equipo: [persona('a', 'Gaby'), persona('b', 'Vero'), persona('c', 'Mary Tere')],
    galeria: [1, 2, 3].map((slot) => ({ slot, alt: `Foto ${slot}`, photo: foto(`g${slot}`) })),
  };
}

describe('diffSite', () => {
  it('sin cambios no hay nada que publicar', () => {
    expect(diffSite(base(), base())).toEqual([]);
  });

  it('un dato del estudio: un renglón con antes y ahora', () => {
    const now = base();
    now.estudio.contacto.telefono = '+52 998 407 8310';
    const [c, ...rest] = diffSite(base(), now);
    expect(rest).toEqual([]);
    expect(c).toMatchObject({
      id: 'estudio:contacto.telefono',
      target: { kind: 'setting', key: 'contacto', field: 'telefono' },
      summary: 'Cambió el teléfono del estudio',
      doneMessage: 'El teléfono quedó como está en tu página.',
      revertLabel: REVERT_LABEL,
      before: { type: 'text', text: '+52 998 407 8307' },
      after: { type: 'text', text: '+52 998 407 8310' },
      permission: 'estudio.editar',
      revertible: true,
    });
    expect(c.fingerprint).toBe(JSON.stringify(c.after));
  });

  it('el horario se muestra renglón por renglón', () => {
    const now = base();
    now.estudio.horario.renglones = [{ dias: 'Lunes a viernes', horas: '6AM - 10PM' }];
    const [c] = diffSite(base(), now);
    expect(c.after).toEqual({ type: 'list', items: ['Lunes a viernes: 6AM - 10PM'] });
    expect(c.summary).toBe('Cambió el horario de atención del estudio');
  });

  it('el horario de antes, ya con días y horas, sale por publicar pero no hay a qué regresarlo', () => {
    const published = base();
    published.estudio.horario.renglones = [{ dias: 'Lunes a sábado', horas: '7AM - 9PM' }];
    const now = base();
    now.estudio.horario.renglones = [{ dias: 'Lunes a Sábado', horas: '7AM - 9PM', semana: [0, 1, 2, 3, 4, 5], turnos: [['07:00', '21:00']] }];
    // Sin el domingo no es la misma semana: se puede regresar.
    expect(diffSite(published, now)[0].revertible).toBe(true);
    published.estudio.horario.renglones.push({ dias: 'Domingo', horas: 'Cerrado' });
    now.estudio.horario.renglones.push({ dias: 'Domingo', horas: 'Cerrado', semana: [6], turnos: [] });
    const [c] = diffSite(published, now);
    expect(c.revertible).toBe(false);
    expect(c.after).toEqual({ type: 'list', items: ['Lunes a Sábado: 7AM - 9PM', 'Domingo: Cerrado'] });
  });

  it('la foto y la bio de una persona son renglones distintos', () => {
    const now = base();
    now.equipo[0] = { ...now.equipo[0], photo: foto('nueva'), bio: 'Bio nueva.' };
    const changes = diffSite(base(), now);
    expect(changes.map((c) => [c.id, c.summary])).toEqual([
      ['equipo:a:bio', 'Cambió la presentación de Gaby'],
      ['equipo:a:photo', 'Cambió la foto de Gaby'],
    ]);
    expect(changes[1].before).toEqual({ type: 'photo', photo: foto('f-a'), shape: 'retrato' });
    expect(changes[1].doneMessage).toBe('La foto de Gaby quedó como está en tu página.');
  });

  it('quien sale nueva espera a «Publicar»; quien ya no sale (escondida o quitada) no: la web la quitó al momento (usuario, 2026-12-08)', () => {
    const now = base();
    now.equipo = [now.equipo[0], now.equipo[2], persona('d', 'Sofía')];
    const changes = diffSite(base(), now);
    expect(changes.map((c) => [c.summary, c.revertLabel])).toEqual([['Sofía sale en tu página', REMOVE_LABEL]]);
    expect(changes[0].target).toEqual({ kind: 'visible', id: 'd' });
    expect(changes[0].doneMessage).toBe('Sofía ya no saldrá en tu página.');
    // Sola, no deja nada que publicar.
    expect(diffSite(base(), { ...base(), equipo: [base().equipo[0], base().equipo[2]] })).toEqual([]);
  });

  it('el orden cuenta solo entre quienes estaban y siguen', () => {
    const now = base();
    now.equipo = [now.equipo[2], now.equipo[1], now.equipo[0]];
    const [c] = diffSite(base(), now);
    expect(c).toMatchObject({ id: 'equipo:orden', summary: 'Cambió el orden del equipo', before: { type: 'list', items: ['Gaby', 'Vero', 'Mary Tere'] }, after: { type: 'list', items: ['Mary Tere', 'Vero', 'Gaby'] } });
    // Ocultar a alguien no es cambiar el orden (ni, desde el 2026-12-08, un cambio pendiente).
    const hidden = base();
    hidden.equipo = [hidden.equipo[0], hidden.equipo[2]];
    expect(diffSite(base(), hidden).map((x) => x.id)).toEqual([]);
  });

  it('un lugar que lo publicado no conoce: sin foto no cuenta; con foto, sí, y no hay a qué regresarlo', () => {
    const now = base();
    now.galeria.push({ slot: 7, alt: 'Portada', photo: null });
    expect(diffSite(base(), now)).toEqual([]);
    now.galeria[3].photo = foto('portada');
    const [c] = diffSite(base(), now);
    expect(c).toMatchObject({ id: 'galeria:7:photo', summary: 'Cambió la foto «Portada» de Clases', revertible: false, after: { shape: 'horizontal' } });
  });

  it('la galería: foto y descripción por separado', () => {
    const now = base();
    now.galeria[1] = { slot: 2, alt: 'Alumnas', photo: foto('nueva') };
    expect(diffSite(base(), now).map((c) => [c.id, c.summary, c.permission])).toEqual([
      ['galeria:2:photo', 'Cambió la foto «Galería, arriba» de Inicio', 'galeria.editar'],
      ['galeria:2:alt', 'Cambió la descripción de la foto «Galería, arriba» de Inicio', 'galeria.editar'],
    ]);
  });

  it('una foto de galería que no estaba publicada no se puede regresar', () => {
    const before = base();
    before.galeria[0] = { slot: 1, alt: 'Foto 1', photo: null };
    const [c] = diffSite(before, base());
    expect(c).toMatchObject({ id: 'galeria:1:photo', revertible: false });
  });

  it('cambiar algo y dejarlo como estaba no cuenta', () => {
    const now = base();
    now.estudio.contacto.telefono = '+52 998 000 0000';
    now.estudio.contacto.telefono = base().estudio.contacto.telefono;
    expect(diffSite(base(), now)).toEqual([]);
  });

  it('missingAltSlots: espacios con foto y sin descripción', () => {
    const now = base();
    now.galeria[2] = { ...now.galeria[2], alt: '  ' };
    expect(missingAltSlots(now)).toEqual([3]);
  });
});

describe('diffSite: más casos', () => {
  it('las claves en otro orden (jsonb) no cuentan como cambio', () => {
    const published = base();
    published.estudio.horario.renglones = [{ horas: '7AM - 9PM', dias: 'Lunes a sábado' }] as never;
    const now = base();
    now.estudio.horario.renglones = [{ dias: 'Lunes a sábado', horas: '7AM - 9PM' }];
    expect(diffSite(published, now)).toEqual([]);
  });

  it('cambiar solo el grupo de una persona', () => {
    const now = base();
    now.equipo[0] = { ...now.equipo[0], kind: 'fundadora' };
    const [c, ...rest] = diffSite(base(), now);
    expect(rest).toEqual([]);
    expect(c).toMatchObject({
      id: 'equipo:a:kind',
      summary: 'Cambió lo que es en LÜMA de Gaby',
      doneMessage: 'Lo que es en LÜMA de Gaby quedó como está en tu página.',
      before: { type: 'text', text: 'Instructora' },
      after: { type: 'text', text: 'Co-Fundadora' },
    });
  });

  it('"Qué es en LÜMA" cambia el grupo y el rol, pero cuenta como un solo cambio', () => {
    const now = base();
    now.equipo[0] = { ...now.equipo[0], kind: 'fundadora', role: 'Co-Fundadora' };
    const list = diffSite(base(), now);
    expect(list.map((c) => c.id)).toEqual(['equipo:a:kind']);
  });

  it('un rol de antes que no va con su grupo no se puede regresar solo', () => {
    const published = base();
    published.equipo[0] = { ...published.equipo[0], role: 'Coach' };
    const [c, ...rest] = diffSite(published, base());
    expect(rest).toEqual([]);
    expect(c).toMatchObject({ id: 'equipo:a:role', revertible: false });
  });

  it('cambiar solo la descripción de la galería', () => {
    const now = base();
    now.galeria[0] = { ...now.galeria[0], alt: 'Otra' };
    const [c, ...rest] = diffSite(base(), now);
    expect(rest).toEqual([]);
    expect(c).toMatchObject({ id: 'galeria:1:alt', before: { type: 'text', text: 'Foto 1' }, after: { type: 'text', text: 'Otra' }, revertible: true });
  });

  it('foto de galería quitada: se puede regresar', () => {
    const now = base();
    now.galeria[0] = { slot: 1, alt: 'Foto 1', photo: null };
    const [c] = diffSite(base(), now);
    expect(c).toMatchObject({ id: 'galeria:1:photo', revertible: true });
  });

  it('nada publicado: todo cuenta como cambio', () => {
    const empty = { formato: 1, estudio: {}, equipo: [], galeria: [] } as unknown as SiteSnapshot;
    const changes = diffSite(empty, base());
    const ids = changes.map((c) => c.id);
    expect(ids).toContain('estudio:contacto.telefono');
    expect(ids).toContain('equipo:a:visible');
    expect(ids).toContain('galeria:1:photo');
    expect(ids).toContain('galeria:1:alt');
    expect(ids).not.toContain('equipo:orden');
  });

  it('ocultar a alguien y cambiar el orden a la vez: solo el orden espera a «Publicar»', () => {
    const now = base();
    now.equipo = [now.equipo[2], now.equipo[0]];
    expect(diffSite(base(), now).map((c) => c.id)).toEqual(['equipo:orden']);
  });

  it('la huella de "X sale en tu página" cubre toda la ficha, no solo la foto', () => {
    const nueva: SiteMember = { id: 'n1', name: 'Ana', role: 'Instructora', certification: '', bio: 'a', kind: 'instructora', photo: null };
    const a = diffSite(base(), { ...base(), equipo: [...base().equipo, nueva] }).find((c) => c.target.kind === 'visible')!;
    const b = diffSite(base(), { ...base(), equipo: [...base().equipo, { ...nueva, bio: 'b' }] }).find((c) => c.target.kind === 'visible')!;
    expect(a.after).toEqual(b.after);
    expect(a.fingerprint).not.toBe(b.fingerprint);
  });

  it('la huella del orden usa ids: dos fichas con el mismo nombre sí detectan el cambio', () => {
    const twins: SiteSnapshot = { ...base(), equipo: [{ ...base().equipo[0], id: 'a', name: 'Vero' }, { ...base().equipo[0], id: 'b', name: 'Vero' }] };
    const swapped = { ...twins, equipo: [...twins.equipo].reverse() };
    const order = diffSite(twins, swapped).find((c) => c.target.kind === 'order')!;
    expect(order.fingerprint).toBe(JSON.stringify(['b', 'a']));
  });

  it('un ajuste que no es texto ni horario no sale como JSON en pantalla', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(settingSideForTest('reservas', { url: 'x' })).toEqual({ type: 'text', text: 'Sin dato' });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    expect(settingSideForTest('reservas', true)).toEqual({ type: 'text', text: 'Sí' });
    expect(settingSideForTest('reservas', false)).toEqual({ type: 'text', text: 'No' });
    expect(settingSideForTest('reservas', 3)).toEqual({ type: 'text', text: '3' });
    expect(settingSideForTest('reservas', '')).toEqual({ type: 'text', text: 'Sin dato' });
  });

  it('la forma de la foto de la galería sale de sus espacios', () => {
    const now = base();
    now.galeria[0] = { ...now.galeria[0], photo: foto('otra') };
    now.galeria[2] = { ...now.galeria[2], photo: foto('otra3') };
    const shapes = diffSite(base(), now).map((c) => (c.after.type === 'photo' ? c.after.shape : null));
    expect(shapes).toEqual(['cuadrada', 'horizontal']);
  });
});
