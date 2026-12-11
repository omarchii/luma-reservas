import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CardPreview } from '@/app/panel/mi-perfil/card-preview';
import type { ProfileData } from '@/app/panel/mi-perfil/profile-data';

const base: ProfileData = {
  member: { visible: true, name: 'Gaby', role: 'Instructora', bio: 'Bio.', certification: 'Cert.', photoUrl: null },
  open: null,
  last: null,
  reviewers: ['Ximena'],
  publishedCard: null,
  pendingTitle: 'Al publicarse saldrás así',
  approvedUnpublished: false,
};
const values = { bio: 'Bio.', certification: 'Cert.', photoId: null, photoUrl: null };
const html = (p: ProfileData) => renderToStaticMarkup(<CardPreview profile={p} values={values} show="hoy" onShow={() => {}} />);

describe('Su tarjeta de Mi perfil', () => {
  it('oculta, dice que hoy no sale en la página', () => {
    expect(html({ ...base, member: { ...base.member, visible: false } })).toContain('Hoy no sales en la página');
  });
  it('visible y sin publicar, dice que todavía no sale', () => {
    const out = html(base);
    expect(out).toContain('Todavía no sales en la página');
    expect(out).not.toContain('Hoy no sales en la página');
  });
});
