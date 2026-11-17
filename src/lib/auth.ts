import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { sendEmail } from '@/lib/email';
import { accountEmail } from '@/lib/email/templates';

/** El enlace de invitación o de cambio de contraseña dura lo mismo que promete el correo. */
const RESET_LINK_SECONDS = 60 * 60 * 24;

// `db` es un proxy perezoso: la base se abre con la primera consulta, no al importar este archivo.
export const auth = betterAuth({
  appName: 'LÜMA Pilates',
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // nadie se registra sola: las cuentas las crea la dueña
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
    // La invitación usa el mismo flujo: quien nunca ha puesto contraseña recibe el texto de bienvenida.
    sendResetPassword: async ({ user, url }) => {
      // A una cuenta desactivada no se le manda nada: aunque pusiera contraseña, no podría entrar.
      if ((user as { active?: boolean }).active === false) return;
      const kind = user.emailVerified ? 'reset' : 'invite';
      await sendEmail({ to: user.email, ...accountEmail({ kind, name: user.name, url }) });
    },
    // Poner contraseña desde el enlace del correo prueba que el correo es suyo.
    onPasswordReset: async ({ user }) => {
      await db.update(schema.user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(schema.user.id, user.id));
    },
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: false, input: false },
      active: { type: 'boolean', required: false, defaultValue: true, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Una cuenta desactivada no puede iniciar sesión. Devolver false cancela la sesión
        // y el inicio de sesión responde 401 (FAILED_TO_CREATE_SESSION).
        before: async (s) => {
          const [u] = await db.select({ active: schema.user.active }).from(schema.user).where(eq(schema.user.id, s.userId));
          if (!u || !u.active) return false;
        },
      },
    },
  },
  // En memoria: basta para una sola instancia en Railway. Se borra al reiniciar el servidor.
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/request-password-reset': { window: 60, max: 3 },
    },
  },
  plugins: [nextCookies()],
});
