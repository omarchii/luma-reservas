import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { emailOTP } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { db, type Db } from '@/db';
import { student, studentAccount, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { createCodeLimiter, type CodeLimiter } from '@/lib/alumna/code-limit';
import { alumnaOrigin } from '@/lib/alumna/host';
import { IP_HEADER, clientIp } from '@/lib/client-ip';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { codeEmail } from '@/lib/email/templates';

type Env = Record<string, string | undefined>;

/** Dónde está montada (src/app/api/alumna/auth). Por la dirección del panel responde 404 (src/proxy.ts). */
export const ALUMNA_AUTH_PATH = '/api/alumna/auth';
/** Otra cookie que la del equipo ("better-auth"). Sin `domain`: vale solo para la dirección de la alumna. */
export const ALUMNA_COOKIE_PREFIX = 'luma-alumna';
export const CODE_MINUTES = 10;
export const CODE_ATTEMPTS = 3;
export const SESSION_DAYS = 90;

/** Errores propios, además de los del plugin (INVALID_OTP, OTP_EXPIRED, TOO_MANY_ATTEMPTS). La pantalla los traduce. */
export const ALUMNA_AUTH_ERRORS = { inactive: 'CUENTA_DESACTIVADA', tooManyCodes: 'DEMASIADOS_CODIGOS' } as const;

/** Rutas de Better Auth que la app de la alumna no usa. Responden 404. */
export const DISABLED_ALUMNA_AUTH_PATHS = [
  '/sign-in/email',
  '/sign-up/email',
  '/request-password-reset',
  '/reset-password',
  '/change-password',
  '/set-password',
  '/verify-password',
  '/update-user', // sus datos se guardan con las acciones de src/app/alumna/_acciones
  '/change-email',
  '/delete-user',
  '/delete-user/callback',
  '/send-verification-email',
  '/verify-email',
  '/link-social',
  '/unlink-account',
  '/get-access-token',
  '/refresh-token',
  '/account-info',
  '/update-session',
  // Del plugin de códigos, lo que no es entrar. El 2f enciende el cambio de correo.
  '/email-otp/verify-email',
  '/email-otp/check-verification-otp',
  '/email-otp/request-password-reset',
  '/forget-password/email-otp',
  '/email-otp/reset-password',
  '/email-otp/request-email-change',
  '/email-otp/change-email',
];

/** «Continuar con Google» necesita un proyecto de la cuenta de Google del estudio. Sin sus dos variables, no existe. */
export function googleConfig(env: Env = process.env) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const googleEnabled = (env: Env = process.env) => googleConfig(env) !== null;

/** Solo para las pruebas de navegador: un código que se conoce de antemano. En producción se ignora (y env-check no deja arrancar con él). */
export function fixedCode(env: Env = process.env): string | undefined {
  const code = env.ALUMNA_CODIGO_FIJO;
  return env.NODE_ENV !== 'production' && code && /^\d{6}$/.test(code) ? code : undefined;
}

export function createAlumnaAuth(database: Db, opts: { codeLimiter?: CodeLimiter } = {}) {
  const limiter = opts.codeLimiter ?? createCodeLimiter();
  const google = googleConfig();
  const fixed = fixedCode();

  return betterAuth({
    appName: 'LÜMA Pilates',
    baseURL: alumnaOrigin(),
    basePath: ALUMNA_AUTH_PATH,
    // Tablas propias: no comparte nada con las cuentas del equipo (src/lib/auth.ts).
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: { user: student, session: studentSession, account: studentAccount, verification: studentVerification, rateLimit: studentRateLimit },
    }),
    disabledPaths: DISABLED_ALUMNA_AUTH_PATHS,
    emailAndPassword: { enabled: false },
    user: { changeEmail: { enabled: false }, deleteUser: { enabled: false } },
    // Dura 90 días y se renueva al usarla (a lo más una vez al día).
    session: { expiresIn: SESSION_DAYS * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    // Si el correo de Google ya tiene cuenta por código, es la misma cuenta.
    account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
    ...(google ? { socialProviders: { google } } : {}),
    databaseHooks: {
      session: {
        create: {
          // Red de seguridad para Google: una cuenta desactivada no abre sesión.
          before: async (s) => {
            const [row] = await database.select({ active: student.active }).from(student).where(eq(student.id, s.userId));
            if (!row || !row.active) return false;
          },
        },
      },
    },
    advanced: {
      cookiePrefix: ALUMNA_COOKIE_PREFIX,
      // La IP sale de X-Real-IP (ver src/lib/client-ip.ts).
      ipAddress: { ipAddressHeaders: [IP_HEADER] },
    },
    // En la base (tabla student_rate_limit): sobrevive a los despliegues.
    rateLimit: { enabled: true, storage: 'database', window: 60, max: 100 },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const asking = ctx.path === '/email-otp/send-verification-otp';
        if (!asking && ctx.path !== '/sign-in/email-otp') return;
        const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
        if (!email) return;
        // Antes de mandar o revisar un código: a una cuenta desactivada se le dice de una vez.
        const [row] = await database.select({ active: student.active }).from(student).where(eq(student.email, email));
        if (row && !row.active) throw new APIError('FORBIDDEN', { code: ALUMNA_AUTH_ERRORS.inactive, message: 'Cuenta desactivada' });
        if (asking && !limiter.allow(email, ctx.request ? clientIp(ctx.request) : 'local')) {
          throw new APIError('TOO_MANY_REQUESTS', { code: ALUMNA_AUTH_ERRORS.tooManyCodes, message: 'Demasiados códigos' });
        }
      }),
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: CODE_ATTEMPTS,
        // Con hash: quien lea la base no puede usar un código.
        storeOTP: 'hashed',
        // Por IP y por ruta (pedir código y entrar), cada minuto.
        rateLimit: { window: 60, max: 20 },
        ...(fixed ? { generateOTP: () => fixed } : {}),
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (type !== 'sign-in') return;
          try {
            const footer = await loadEmailFooter(database);
            await sendEmail({ to: email, ...codeEmail({ code: otp, minutes: CODE_MINUTES, footer, assetsBase: emailAssetsBase() }) });
          } catch (err) {
            // Better Auth esconde este error y responde 200: queda aquí, sin el correo de la alumna ni el código.
            // Solo el tipo de error: su mensaje puede traer el cuerpo de la respuesta del proveedor (con el correo).
            console.error('[correo] no salió el código para entrar de una alumna', err instanceof Error ? err.name : 'error desconocido');
            throw err;
          }
        },
      }),
      // Siempre al final: es el que escribe las cookies en las acciones de servidor.
      nextCookies(),
    ],
  });
}

export type AlumnaAuth = ReturnType<typeof createAlumnaAuth>;

const globalForAuth = globalThis as unknown as { __lumaAlumnaAuth?: AlumnaAuth };

/** Se crea la primera vez que se usa, no al importar: así `next build` no necesita las variables de entorno. */
export function getAlumnaAuth(): AlumnaAuth {
  return (globalForAuth.__lumaAlumnaAuth ??= createAlumnaAuth(db));
}

export const alumnaAuth: AlumnaAuth = new Proxy({} as AlumnaAuth, {
  get(_target, prop) {
    const real = getAlumnaAuth();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
