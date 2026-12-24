import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { db, type Db } from '@/db';
import * as schema from '@/db/schema';
import { markPasswordChanged } from '@/lib/accounts/self';
import { errorSummary } from '@/lib/alumna/safe-log';
import { IP_HEADER } from '@/lib/client-ip';
import { mandarAcceso } from '@/lib/email/acceso';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { accountEmail } from '@/lib/email/templates';
import { CORREOS_NO_SALEN } from '@/lib/messages';
import { RESET_LINK_SECONDS } from '@/lib/reset-link-duration';
import { limpiarEnlacesVencidos } from '@/lib/reset-tokens';
import { devolverEnlaceDeHoy, enlacesNoSalen, puedePedirEnlace, quedaEnlaceHoy } from '@/lib/topes-correo';
import { VIEW_AS_COOKIE } from '@/lib/view-as';

/** Rutas de Better Auth que el sistema no usa. Responden 404. */
export const DISABLED_AUTH_PATHS = [
  '/update-user', // nombre y rol los cambia la dueña desde el admin
  '/change-email',
  '/delete-user',
  '/delete-user/callback',
  '/send-verification-email',
  '/verify-email',
  '/link-social',
  '/unlink-account',
  '/sign-in/social',
  '/get-access-token',
  '/refresh-token',
  '/account-info',
  '/update-session',
  '/verify-password', // permite adivinar la contraseña sin el límite de intentos del inicio de sesión
];

/** Ya se pidieron los enlaces que caben para ese correo (429 de «Olvidé mi contraseña»). Otro 429 es el de Better Auth, por IP. */
export const ENLACES_DEL_DIA = 'ENLACES_DEL_DIA';

/** En producción la URL pública es obligatoria: de ella salen los orígenes confiables y los enlaces de los correos. */
export function authBaseUrl() {
  const url = process.env.BETTER_AUTH_URL || undefined;
  if (!url && process.env.NODE_ENV === 'production') throw new Error('Falta BETTER_AUTH_URL en producción');
  return url;
}

/**
 * La sesión del panel: 7 días desde la última vez que se usó (decisión del usuario, 2026-12-14). Se renueva a lo más una
 * vez al día, con la base y la cookie juntas: desde el navegador (RefreshPanelSession) o una acción, nunca desde una
 * página (ver getPanelSession en src/lib/session.ts).
 */
export const PANEL_SESSION_DAYS = 7;

export function createAuth(database: Db) {
  // Un enlace cuyo correo no salió no se guarda: contaría como una invitación mandada. Se llena abajo, con la instancia ya hecha.
  let olvidarEnlace: (token: string) => Promise<void> = async () => {};
  const instancia = betterAuth({
    appName: 'LÜMA Pilates',
    baseURL: authBaseUrl(),
    database: drizzleAdapter(database, { provider: 'pg', schema }),
    disabledPaths: DISABLED_AUTH_PATHS,
    session: { expiresIn: PANEL_SESSION_DAYS * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true, // nadie se registra sola: las cuentas las crea la dueña
      minPasswordLength: 8,
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      revokeSessionsOnPasswordReset: true,
      // Para "olvidé mi contraseña". Better Auth atrapa los errores de esta función, así que
      // las invitaciones del admin y del script usan sendInvite (src/lib/invite.ts), que sí avisa si falla.
      sendResetPassword: async ({ user, url, token }) => {
        // A una cuenta desactivada no se le manda nada: aunque pusiera contraseña, no podría entrar.
        if ((user as { active?: boolean }).active === false) return olvidarEnlace(token);
        const kind = user.emailVerified ? 'reset' : 'invite';
        try {
          const footer = await loadEmailFooter(database);
          const ahora = new Date();
          // Sin decirlo en la respuesta: diría si el correo tiene cuenta.
          if (!(await quedaEnlaceHoy(database, ahora))) {
            console.error('[correo] no se mandó un enlace de «Olvidé mi contraseña»: se llenó el tope de hoy');
            return await olvidarEnlace(token);
          }
          const msg = accountEmail({ kind, name: user.name, url, footer, assetsBase: emailAssetsBase() });
          await mandarAcceso(database, { to: user.email, ...msg }, { siNoSalio: () => devolverEnlaceDeHoy(database, ahora) });
        } catch (err) {
          // A quien lo pidió no se le dice (revelaría si el correo existe): queda en el registro, resumido y sin relanzarlo,
          // porque el error puede traer el correo y Better Auth lo anotaría entero.
          console.error(`[correo] no salió el correo de "${kind === 'reset' ? 'cambiar contraseña' : 'invitación'}" para la cuenta ${user.id}`, errorSummary(err));
          await olvidarEnlace(token);
        }
      },
      // Poner contraseña desde el enlace del correo prueba que el correo es suyo. Cubre la invitación y el
      // restablecer, así que aquí también se anota cuándo cambió (Cuenta › Contraseña).
      onPasswordReset: async ({ user }) => {
        const now = new Date();
        await database.update(schema.user).set({ emailVerified: true, passwordChangedAt: now, updatedAt: now }).where(eq(schema.user.id, user.id));
      },
    },
    user: {
      additionalFields: {
        role: { type: 'string', required: false, input: false },
        active: { type: 'boolean', required: false, defaultValue: true, input: false },
      },
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
    },
    databaseHooks: {
      session: {
        create: {
          // Una cuenta desactivada no puede iniciar sesión. Devolver false cancela la sesión
          // y el inicio de sesión responde 401 (FAILED_TO_CREATE_SESSION).
          before: async (s) => {
            const [u] = await database.select({ active: schema.user.active }).from(schema.user).where(eq(schema.user.id, s.userId));
            if (!u || !u.active) return false;
          },
          // "Entró por última vez" en Permisos. Va en la cuenta porque las sesiones se borran al salir.
          // Si no se puede anotar, la persona entra igual: solo queda en el registro del servidor.
          after: async (s) => {
            try {
              await database.update(schema.user).set({ lastSignInAt: s.createdAt ?? new Date() }).where(eq(schema.user.id, s.userId));
            } catch (err) {
              console.error(`[entrar] no se pudo anotar el último ingreso de la cuenta ${s.userId}`, err);
            }
          },
        },
      },
    },
    advanced: {
      // La IP del límite de intentos y de las sesiones sale de X-Real-IP (ver src/lib/client-ip.ts).
      // En local no hay esa cabecera y Better Auth usa 127.0.0.1. Si en producción faltara, todas las personas
      // compartirían cubeta: client-ip.ts avisa con un console.warn (una vez por proceso).
      ipAddress: { ipAddressHeaders: [IP_HEADER] },
      // En producción «Olvidé mi contraseña» contesta sin esperar al correo ni a sus reintentos: tarda lo mismo aunque el
      // correo no tenga cuenta. `sendResetPassword` ya atrapa sus errores. También va por aquí la limpieza de `rate_limit`.
      // En pruebas se espera: leen el correo enseguida.
      ...(process.env.NODE_ENV === 'production' ? { backgroundTasks: { handler: (p: Promise<unknown>) => void p.catch(() => undefined) } } : {}),
    },
    verification: {
      // Los enlaces de invitación y de cambio de contraseña se guardan con hash: quien lea la base no los puede usar.
      storeIdentifier: 'hashed',
      // Better Auth borraba todo lo vencido, de cualquiera, cada vez que alguien abría un enlace. Una invitación vencida se
      // queda: es como se sabe que sí salió («Invitación enviada» y no «Falta mandar su invitación», en Permisos). Vencido
      // no sirve para nada: se revisa su fecha al usarlo. Lo demás de esta tabla (la de las alumnas es otra), que son cambios
      // de correo y de contraseña, lo borra `limpiarEnlacesVencidos` en los mismos momentos.
      disableCleanup: true,
    },
    // En la base (tabla rate_limit): sobrevive a los despliegues.
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 3 },
        // Cuenta › Cambiar contraseña: si no, se podría adivinar la de ahora con una sesión abierta.
        '/change-password': { window: 60, max: 5 },
      },
    },
    hooks: {
      // Por el correo escrito, tenga cuenta o no: la respuesta no lo revela.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/request-password-reset') return;
        const email = (ctx.body as { email?: unknown } | undefined)?.email;
        if (typeof email !== 'string' || !email.trim()) return;
        if (await enlacesNoSalen(database)) throw new APIError('SERVICE_UNAVAILABLE', { code: CORREOS_NO_SALEN, message: 'Los correos no están saliendo' });
        if (!(await puedePedirEnlace(database, email))) throw new APIError('TOO_MANY_REQUESTS', { code: ENLACES_DEL_DIA, message: 'Demasiados enlaces' });
      }),
      // Al salir se borra también "Ver como" (aunque ya no valdría: va atado a la sesión).
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-out') ctx.setCookie(VIEW_AS_COOKIE, '', { path: '/', maxAge: 0 });
        // Cuenta › Cambiar contraseña. Si la de ahora no era, `returned` es el APIError y no se anota nada.
        if (ctx.path === '/change-password' && !isAPIError(ctx.context.returned)) {
          const id = ctx.context.session?.user.id;
          if (id) await markPasswordChanged(database, id);
        }
        // Pedir otra contraseña, abrir el enlace del correo y poner la nueva: donde Better Auth limpiaba lo vencido.
        if (ctx.path === '/request-password-reset' || ctx.path.startsWith('/reset-password')) await limpiarEnlacesVencidos(database);
      }),
    },
    plugins: [nextCookies()],
  });
  olvidarEnlace = async (token) => {
    try {
      await (await instancia.$context).internalAdapter.deleteVerificationByIdentifier(`reset-password:${token}`);
    } catch (err) {
      console.error('No se pudo borrar un enlace que no salió', errorSummary(err)); // sin sus valores
    }
  };
  return instancia;
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __lumaAuth?: Auth };

/** Se crea la primera vez que se usa, no al importar: así `next build` no necesita las variables de entorno. */
export function getAuth(): Auth {
  return (globalForAuth.__lumaAuth ??= createAuth(db));
}

export const auth: Auth = new Proxy({} as Auth, {
  get(_target, prop) {
    const real = getAuth();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
