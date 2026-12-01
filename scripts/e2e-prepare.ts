import './_env';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';

const URL = 'pglite:./.pglite-e2e';
const PASSWORD = 'prueba-e2e-123';
const PHOTO_DIR = '.fotos-e2e';
const FIXTURES = 'tests/e2e/fixtures';

async function main() {
  // El `db` es perezoso: se crea con la primera consulta, así que basta fijar la variable antes.
  process.env.DATABASE_URL = URL;
  rmSync('.pglite-e2e', { recursive: true, force: true });
  // Las fotos de la base anterior ya no le sirven a nadie. playwright.config fija la misma carpeta.
  process.env.PHOTO_DIR = PHOTO_DIR;
  rmSync(PHOTO_DIR, { recursive: true, force: true });

  const { closeDb, db } = await import('../src/db');
  const { runMigrations } = await import('../src/db/migrate');
  const { account, student, teamMember, user } = await import('../src/db/schema');
  const { insertMember } = await import('../src/lib/accounts/service');
  const { getRoleTemplate, syncCatalog } = await import('../src/lib/permissions/service');
  const { auth } = await import('../src/lib/auth');
  const { TERMS_VERSION } = await import('../src/lib/alumna/legal');
  const { notifyUsers } = await import('../src/lib/notifications/service');
  const { seedContent } = await import('../src/lib/content/seed');
  const { storePhoto } = await import('../src/lib/photos/service');
  const { diskStorage } = await import('../src/lib/photos/storage');
  const { refreshStartupPublication } = await import('../src/lib/publish/startup');

  try {
    await runMigrations(db, URL);
    await syncCatalog(db);
    await seedContent(db);
    const hash = await (await auth.$context).password.hash(PASSWORD);
    let coachId: string | null = null;
    for (const [name, email, role] of [
      ['Ximena', 'ximena@prueba.mx', 'duena'],
      ['Coach Prueba', 'coach@prueba.mx', 'coach'],
    ] as const) {
      const id = await insertMember(db, { name, email, role, permissions: await getRoleTemplate(db, role) }, null);
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      // Dos avisos para la coach: los usa la prueba de la campanita (avisos.spec.ts).
      if (role === 'coach') {
        coachId = id;
        await notifyUsers(db, [id], { message: 'Tu foto ya está en la web.', href: '/panel' });
        await notifyUsers(db, [id], { message: 'Revisa tu horario de la semana.', href: '/panel/avisos' });
      }
    }

    // Una cuenta solo para Mi cuenta (cuenta.spec.ts): cambia su contraseña y cierra sus sesiones, así que
    // no puede ser la de la dueña ni la de la coach, que usan las demás pruebas.
    const selfId = await insertMember(db, { name: 'Cuenta Prueba', email: 'cuenta@prueba.mx', role: 'coach', permissions: await getRoleTemplate(db, 'coach') }, null);
    await db.transaction(async (tx) => {
      await tx.insert(account).values({ id: randomUUID(), accountId: selfId, providerId: 'credential', userId: selfId, password: hash });
      await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, selfId));
    });

    // La coach de prueba es la ficha de Gaby (así puede proponer cambios), con una foto que ya está en la página.
    const gabyPhoto = await storePhoto(db, diskStorage(), await solid(900, 1200, '#9c5449'), 'equipo', 'center', null);
    await db.update(teamMember).set({ userId: coachId, photoId: gabyPhoto.id }).where(eq(teamMember.name, 'Gaby'));
    // La foto de Gaby es "la que ya está en la página": la publicación de arranque la incluye.
    await refreshStartupPublication(db);

    // La app de las alumnas. Sofía ya terminó la primera vez (sus datos y Conócete): con ella entra alumna.setup.ts.
    // Carla también: es solo para la prueba de cerrar sesión (cuenta.alumna.ts), que deja su sesión sin valor.
    const datos = { emailVerified: true, phone: '+52 998 214 5530', birthDate: '1995-03-14', termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION, memberSince: '2026-08-03', healthAskedAt: new Date() };
    await db.insert(student).values([
      { id: randomUUID(), name: 'Sofía', lastName: 'Martínez', email: 'sofia@prueba.mx', ...datos },
      { id: randomUUID(), name: 'Carla', lastName: 'Rivas', email: 'carla@prueba.mx', ...datos },
    ]);

    // Fotos para subir desde el navegador (no van a git).
    mkdirSync(FIXTURES, { recursive: true });
    await sharp(await solid(1800, 2400, '#b2665a')).toFile(`${FIXTURES}/foto-vertical.jpg`);
    await sharp(await solid(2400, 1800, '#2c2c2c')).toFile(`${FIXTURES}/foto-horizontal.jpg`);
  } finally {
    await closeDb();
  }
  console.log('Base de prueba lista.');
}

/** Una foto JPG de un solo color con una franja clara, para notar el recorte. */
async function solid(width: number, height: number, background: string) {
  const band = await sharp({ create: { width, height: Math.round(height / 5), channels: 3, background: '#f9f3e8' } }).png().toBuffer();
  return sharp({ create: { width, height, channels: 3, background } })
    .composite([{ input: band, top: Math.round(height / 3), left: 0 }])
    .jpeg()
    .toBuffer();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
