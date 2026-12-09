import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProfileData } from '@/app/panel/mi-perfil/profile-data';
import { MiPerfilInicio } from '@/app/panel/inicio/mi-perfil';

const base: ProfileData = {
  member: { visible: true, name: 'Gaby', role: 'Instructora', bio: 'Bio.', certification: 'Cert.', photoUrl: null },
  open: null,
  last: null,
  reviewers: ['Ximena'],
  publishedCard: null,
  pendingTitle: 'Al publicarse saldrás así',
  approvedUnpublished: false,
};
const html = (d: ProfileData) => renderToStaticMarkup(<MiPerfilInicio data={d} index={0} />);

describe('Inicio de la coach: su tarjeta (revisión de coach-web, M-2)', () => {
  it('escondida, dice que hoy no sale en la página', () => {
    const out = html({ ...base, member: { ...base.member, visible: false } });
    expect(out).toContain('Hoy no sales en la página');
    expect(out).not.toContain('Así saldrás en tu página');
  });

  it('visible sin publicar, «Así saldrás»; publicada, «Así apareces»', () => {
    expect(html(base)).toContain('Así saldrás en tu página');
    expect(html({ ...base, publishedCard: { name: 'Gaby', role: 'Instructora', bio: '', certification: '', photoUrl: null } })).toContain('Así apareces en tu página');
  });
});
