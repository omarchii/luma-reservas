import { describe, expect, it } from 'vitest';
import { teamMember } from '@/db/schema';
import { coachFirstName, coachShortName } from '@/lib/booking/coach-name';
import { classLabel } from '@/lib/booking/core';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';

describe('cómo se nombra a una coach en la app', () => {
  it.each([
    ['Mary Tere', 'Mary Tere'],
    ['Gaby', 'Gaby'],
    ['Valeria de Santiago Ruiz', 'Valeria'],
    ['Andrea Silva Tappan', 'Andrea'],
    ['  Vero  ', 'Vero'],
  ])('%s → %s', (name, short) => {
    expect(coachShortName(name)).toBe(short);
  });

  it('en el cuadro de la semana cabe una palabra', () => {
    expect(coachFirstName('Mary Tere')).toBe('Mary');
    expect(coachFirstName('Valeria de Santiago Ruiz')).toBe('Valeria');
    expect(coachFirstName('Gaby')).toBe('Gaby');
  });

  it('los avisos usan el nombre corto', async () => {
    const db = await createTestDb();
    const [coach] = await db.insert(teamMember).values({ name: 'Valeria de Santiago Ruiz', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
    const label = await classLabel(db, { localDate: '2026-11-30', startsAt: at('2026-11-30', '18:00'), coachId: coach.id });
    expect(label).toEqual({ when: 'Lun 30 nov · 6:00 PM', time: '6:00 PM', coach: 'Valeria' });
  });
});
