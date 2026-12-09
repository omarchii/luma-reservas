import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Lo que queda por vestir después del paso 4 de la base compartida. Cada lista solo se achica: el paso 5 quita el
// renglón de la pantalla que viste, y el Inicio el suyo cuando se diseñe. La alumna y los correos no cuentan.
const SRC = join(__dirname, '..', 'src');
const archivos = (readdirSync(SRC, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .filter((f) => !/(^|\/)alumna\//.test(f) && !f.startsWith('lib/email/'));
const con = (re: RegExp) => archivos.filter((f) => re.test(readFileSync(join(SRC, f), 'utf8')));

/** El tinte y lo hundido, solo para lo elegido u ocupado (decisión 8): estas pantallas todavía lo usan para otra cosa. */
const TINTE_PENDIENTE = [
  'app/panel/avisos/page.tsx',
  'app/panel/equipo/solicitudes/[id]/answered.tsx',
  'app/panel/equipo/solicitudes/[id]/page.tsx',
  'app/panel/equipo/solicitudes/[id]/review-parts.tsx',
  'app/panel/equipo/team-aside.tsx',
  'app/panel/equipo/team-list.tsx',
  'app/panel/estudio/hours-dialog.tsx',
  'app/panel/estudio/studio-settings.tsx',
  'app/panel/galeria/gallery-editor.tsx',
  'app/panel/inicio/atajos.tsx',
  'app/panel/inicio/mi-perfil.tsx',
  'app/panel/inicio/secciones.tsx',
  'app/panel/mi-perfil/card-preview.tsx',
  'app/panel/mi-perfil/page.tsx',
  'app/panel/usuarios/[id]/permissions-card.tsx',
  'app/panel/usuarios/nueva/new-member-form.tsx',
  'app/panel/usuarios/users-view.tsx',
  'components/kit/arch-portrait.tsx',
  'components/kit/proposal-steps.tsx',
  'components/photo-picker.tsx',
  'components/publish/change-list.tsx',
  'components/publish/history-list.tsx',
  'components/publish/publish-header.tsx',
  'components/publish/publish-states.tsx',
  'components/shell/breadcrumbs.tsx',
  'components/shell/command-palette.tsx',
  'components/shell/more-sheet.tsx',
  'components/shell/notification-bell.tsx',
];

/** #fffdf8 a mano (decisión 18): la letra sobre tierra a marfil, los fondos a blanco. */
const FFFDF8_PENDIENTE = [
  'app/panel/estudio/hours-dialog.tsx',
  'app/panel/galeria/gallery-editor.tsx',
  // components/kit/save-bar.tsx no va: la 4.8 la vistió de blanco (sin #fffdf8) y el paso 5 la borra.
];

describe('limpieza del kit del panel (base compartida, paso 4)', () => {
  it('el tinte y lo hundido solo quedan donde falta vestir', () => {
    expect(con(/\bbg-(tint|sunk)\b/).filter((f) => !TINTE_PENDIENTE.includes(f))).toEqual([]);
  });
  it('#fffdf8 a mano solo queda donde falta vestir', () => {
    expect(con(/#fffdf8|255,\s*253,\s*248/i).filter((f) => !FFFDF8_PENDIENTE.includes(f))).toEqual([]);
  });
  it('aria-describedby se arma con describedBy, no a mano', () => {
    expect(con(/aria-describedby=\{\[[^\]]*\]\.filter\(Boolean\)\.join/)).toEqual([]);
  });
});
