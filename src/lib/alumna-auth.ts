import { AsyncLocalStorage } from 'node:async_hooks';
import { BASE_ERROR_CODES, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { emailOTP } from 'better-auth/plugins';
import { and, eq } from 'drizzle-orm';
import { db, type Db } from '@/db';
import { student, studentAccount, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { DEMASIADOS_CODIGOS } from '@/lib/alumna/auth-messages';
import { fixedCode } from '@/lib/alumna/codigo-fijo';
import { olvidarCodigo } from '@/lib/alumna/codigo-guardado';
import { errorDeTope } from '@/lib/alumna/codigos-tope';
import { CODES_PER_IP, CODES_PER_IP_PRUEBAS, createCodeLimiter, type CodeLimiter } from '@/lib/alumna/code-limit';
import { crearPase, marcarSinCodigo, tieneContrasenaPorCorreo } from '@/lib/alumna/contrasena-base';
import { FALLOS_POR_IP, POR_IP_PRUEBAS, createContrasenaLimites, createFailLimiter, type ContrasenaLimites, type FailLimiter } from '@/lib/alumna/contrasena-limites';
import { alumnaOrigin } from '@/lib/alumna/host';
import { errorSummary, mensajeSeguro } from '@/lib/alumna/safe-log';
import { IP_HEADER, clientIp } from '@/lib/client-ip';
import { mandarAcceso, turnoDeCodigo } from '@/lib/email/acceso';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { codeEmail, emailChangeCodeEmail, passwordCodeEmail } from '@/lib/email/templates';
import { CORREOS_NO_SALEN } from '@/lib/messages';
import { PASSWORD_MAX_LENGTH } from '@/lib/password-rules';
import { apartarCodigoDeHoy, codigosNoSalen, topeDeCodigo } from '@/lib/topes-correo';

type Env = Record<string, string | undefined>;

/** Dónde está montada (src/app/api/alumna/auth). Por la dirección del panel responde 404 (src/proxy.ts). */
export const ALUMNA_AUTH_PATH = '/api/alumna/auth';
/** Otra cookie que la del equipo ("better-auth"). Sin `domain`: vale solo para la dirección de la alumna. */
export const ALUMNA_COOKIE_PREFIX = 'luma-alumna';
export const CODE_MINUTES = 10;
export const CODE_ATTEMPTS = 3;
export const SESSION_DAYS = 90;
/** Tope del nombre que puede llegar al crear la cuenta. Su nombre de verdad lo escribe en Tus datos. */
export const NAME_MAX = 80;

/** Errores propios, además de los del plugin (INVALID_OTP, OTP_EXPIRED, TOO_MANY_ATTEMPTS). La pantalla los traduce. */
export const ALUMNA_AUTH_ERRORS = {
  inactive: 'CUENTA_DESACTIVADA',
  tooManyCodes: DEMASIADOS_CODIGOS,
  badRequest: 'PETICION_INVALIDA',
  // Demasiados fallos al entrar con contraseña; la pantalla enseña la nota con reloj.
  tooManyTries: 'DEMASIADOS_INTENTOS',
  // El envío en general está caído; no depende del correo.
  mailDown: CORREOS_NO_SALEN,
} as const;

/**
 * Rutas de Better Auth que la app de la alumna no usa. Responden 404.
 *
 * De la contraseña (spec, §4) solo se abre `/sign-in/email`. Siguen cerradas: `/sign-up/email` (nadie crea cuenta con
 * contraseña; además `disableSignUp`), `/request-password-reset` y `/reset-password` (el camino con enlace),
 * `/change-password` (cambiar va por guardarContrasena, con el pase del código), `/set-password` (no se usa) y
 * `/verify-password` (dejaría adivinar sin límite). Las de `email-otp` para la contraseña se llaman solo desde el
 * servidor (`disabledPaths` solo cierra la entrada por HTTP).
 */
export const DISABLED_ALUMNA_AUTH_PATHS = [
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
  // Del plugin de códigos, lo que no es entrar. El cambio de correo está encendido, pero solo desde el servidor
  // (src/lib/alumna/email-change.ts, con su límite y su aviso al correo de antes): por fuera sus rutas dan 404.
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

export { fixedCode };

/**
 * Cuántos códigos se pueden pedir desde una IP: 200 solo cuando vale el código fijo de las pruebas (la misma
 * condición que fixedCode: nunca en producción ni fuera de una dirección local); si no, 20.
 */
export function codesPerIp(env: Env = process.env): number {
  return fixedCode(env) ? CODES_PER_IP_PRUEBAS : CODES_PER_IP;
}

/** Peticiones por minuto y por IP al pedir código y al entrar (límite de Better Auth, en la base). */
export const OTP_PER_MINUTE = 20;
/** Solo con el código fijo: las pruebas de navegador del 2b y el 2c entran más de 20 veces en un minuto, desde la misma IP. */
export const OTP_PER_MINUTE_PRUEBAS = 200;

/** El de cada minuto, con la misma condición que codesPerIp. */
export function otpPerMinute(env: Env = process.env): number {
  return fixedCode(env) ? OTP_PER_MINUTE_PRUEBAS : OTP_PER_MINUTE;
}

/** Lo que vive lo que dura una petición por HTTP: el intento que el `before` de /sign-in/email apartó como fallo. */
type Peticion = { apartado?: { email: string; ip: string } };

export function createAlumnaAuth(database: Db, opts: { codeLimiter?: CodeLimiter; fallos?: FailLimiter } = {}) {
  const fixed = fixedCode();
  const limiter = opts.codeLimiter ?? createCodeLimiter({ perIp: codesPerIp() });
  const fallos = opts.fallos ?? createFailLimiter({ perIp: fixed ? POR_IP_PRUEBAS : FALLOS_POR_IP });
  const google = googleConfig();
  const correoDe = (body: unknown) => {
    const e = (body as { email?: unknown } | undefined)?.email;
    return typeof e === 'string' ? e.trim().toLowerCase() : '';
  };
  const ipDe = (ctx: { request?: Request }) => (ctx.request ? clientIp(ctx.request) : 'local');
  const peticiones = new AsyncLocalStorage<Peticion>();

  const auth = betterAuth({
    appName: 'LÜMA Pilates',
    baseURL: alumnaOrigin(),
    basePath: ALUMNA_AUTH_PATH,
    // Tablas propias: no comparte nada con las cuentas del equipo (src/lib/auth.ts).
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: { user: student, session: studentSession, account: studentAccount, verification: studentVerification, rateLimit: studentRateLimit },
    }),
    disabledPaths: DISABLED_ALUMNA_AUTH_PATHS,
    // Contraseña de la alumna (spec, §4). Nadie crea cuenta por /sign-up/email: se nace por código o por Google; si no,
    // alguien apartaría `ana@…` con su contraseña y Ana heredaría una cuenta con contraseña ajena. Poner o cambiar la
    // contraseña va solo por guardarContrasena (src/lib/alumna/contrasena.ts), con el pase del código.
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      // No se usa (restablecer va por guardarContrasena); si algún día se abre esa ruta, cierra las sesiones.
      revokeSessionsOnPasswordReset: true,
    },
    user: { changeEmail: { enabled: false }, deleteUser: { enabled: false } },
    // Dura 90 días y se renueva al usarla (a lo más una vez al día).
    session: { expiresIn: SESSION_DAYS * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    // Si el correo de Google ya tiene cuenta por código, es la misma cuenta, pero solo si Google dice que el correo
    // está verificado (sin `trustedProviders`, Better Auth lo exige antes de enlazar).
    account: { accountLinking: { enabled: true } },
    // Con un correo sin verificar, Google tampoco abre sesión en una cuenta nueva.
    ...(google ? { socialProviders: { google: { ...google, requireEmailVerification: true } } } : {}),
    databaseHooks: {
      user: {
        create: {
          // Google con un correo sin verificar no crea cuenta: si no, cualquiera podría apartar un correo ajeno
          // (la dueña real ya no podría entrar con Google) y la fila quedaría con datos de otra persona.
          // Por código siempre llega verificado. Better Auth no crea nada y regresa con ?error=unable_to_create_user.
          before: async (u) => {
            if (!u.emailVerified) return false;
          },
        },
      },
      session: {
        create: {
          // Red de seguridad para Google (y para cualquier otra vía): una cuenta desactivada no abre sesión.
          // Se lanza el error en vez de regresar `false`: la sesión tampoco se crea, y la vuelta de Google
          // (better-auth/dist/api/routes/callback.mjs, el catch de handleOAuthUserInfo) convierte un APIError con
          // `code` en `?error=<code>` hacia el errorCallbackURL. Con `false` llegaba un genérico (unable_to_create_session)
          // y Entrar no podía decirle que su cuenta está en pausa. Su identidad ya la comprobó Google: decírselo no revela nada.
          before: async (s) => {
            const [row] = await database.select({ active: student.active }).from(student).where(eq(student.id, s.userId));
            if (!row) return false;
            if (!row.active) throw new APIError('FORBIDDEN', { code: ALUMNA_AUTH_ERRORS.inactive, message: 'Cuenta desactivada' });
          },
          // Entrar con contraseña mientras ella la cambia: Better Auth comprobó el hash de antes y, mientras, el cambio
          // (guardarContrasena) cerró las demás sesiones. Esta nace después: crearla espera el candado del cambio sobre
          // la fila de la alumna (la llave de student_session a student), así que aquí la contraseña nueva ya está
          // guardada. Si lo que escribió ya no es su contraseña, la sesión se borra y es un «no coinciden» (spec, §9).
          after: async (s, ctx) => {
            if (ctx?.path !== '/sign-in/email') return;
            const password = (ctx.body as { password?: unknown } | undefined)?.password;
            const [cuenta] = await database
              .select({ hash: studentAccount.password })
              .from(studentAccount)
              .where(and(eq(studentAccount.userId, s.userId), eq(studentAccount.providerId, 'credential')));
            if (typeof password === 'string' && cuenta?.hash && (await ctx.context.password.verify({ hash: cuenta.hash, password }))) {
              // Entró con su contraseña: para cambiar el correo, antes un código al de hoy (caso 15, contrasena-base.ts). La
              // cookie sale después de este hook: si la marca no se escribe, la sesión se borra y no entra (nunca sin marca).
              try {
                await marcarSinCodigo(database, s.id, s.userId);
              } catch (err) {
                await database.delete(studentSession).where(eq(studentSession.id, s.id)).catch(() => undefined);
                throw err;
              }
              return;
            }
            await database.delete(studentSession).where(eq(studentSession.id, s.id));
            throw APIError.from('UNAUTHORIZED', BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD);
          },
        },
      },
    },
    advanced: {
      cookiePrefix: ALUMNA_COOKIE_PREFIX,
      // La IP sale de X-Real-IP (ver src/lib/client-ip.ts).
      ipAddress: { ipAddressHeaders: [IP_HEADER] },
      // En producción los correos con código salen en segundo plano: pedir un código tarda lo mismo aunque el correo
      // nuevo ya tenga cuenta (Better Auth entonces no manda nada) y no revela por el tiempo que existe. El envío ya
      // atrapa sus propios errores (sendVerificationOTP). En pruebas se espera el envío: leen el código enseguida.
      ...(process.env.NODE_ENV === 'production' ? { backgroundTasks: { handler: (p: Promise<unknown>) => void p.catch(() => undefined) } } : {}),
    },
    // Su registro escribiría los errores completos: uno de la base trae la consulta con sus valores (el token de la
    // sesión, el correo). De cada error u objeto (la respuesta de Google es un objeto) solo va lo que deja pasar
    // errorSummary: el tipo, el código de Postgres, el estado y los códigos (src/lib/alumna/safe-log.ts).
    logger: {
      log: (level, message, ...args) => {
        const safe = args.map((a) => (a && typeof a === 'object' ? errorSummary(a) : typeof a === 'string' ? mensajeSeguro(a) : typeof a === 'number' ? a : typeof a));
        const write = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
        write(`[alumna-auth] ${mensajeSeguro(message)}`, ...safe);
      },
    },
    // Un error que no es de Better Auth (la base no contesta) no llega a su registro ni al de better-call, que escriben el
    // error entero (la consulta y sus valores: el correo que escribió). Sale del router y lo atrapa `handler`, abajo.
    onAPIError: { throw: true },
    // En la base (tabla student_rate_limit): sobrevive a los despliegues.
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      // Sin esto, 3 cada 10 s por IP, y en el estudio todas salen por el mismo wifi.
      customRules: { '/sign-in/email': { window: 60, max: otpPerMinute() } },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-in/email') {
          // Sin leer la base: por el correo escrito, exista o no. La pausa no se revisa aquí (le diría a cualquiera, sin
          // contraseña, que el correo existe): la dice databaseHooks.session.create, y solo llega ahí la contraseña correcta.
          // Se aparta el intento como fallo aquí mismo (mirar y sumar sin un await entre los dos): con una ráfaga a la vez,
          // solo los que caben llegan a comprobar la contraseña. El `after` lo devuelve si no fue un «no coinciden».
          const email = correoDe(ctx.body);
          const ip = ipDe(ctx);
          if (!fallos.reserve(email, ip)) {
            throw new APIError('TOO_MANY_REQUESTS', { code: ALUMNA_AUTH_ERRORS.tooManyTries, message: 'Demasiados intentos' });
          }
          // Si el `after` no llega a correr (la ruta tronó con un error que no es de Better Auth), `handler` lo devuelve.
          const peticion = peticiones.getStore();
          if (peticion) peticion.apartado = { email, ip };
          // La sesión es siempre la de 90 días, como el código y Google (spec, §9): `rememberMe: false` la haría de un día.
          const body = ctx.body as Record<string, unknown> | undefined;
          if (body && typeof body === 'object' && body.rememberMe !== undefined) return { context: { body: { ...body, rememberMe: true } } };
          return;
        }
        const asking = ctx.path === '/email-otp/send-verification-otp';
        if (!asking && ctx.path !== '/sign-in/email-otp') return;
        const bad = (message: string) => new APIError('BAD_REQUEST', { code: ALUMNA_AUTH_ERRORS.badRequest, message });
        // Solo se piden códigos para entrar; otro tipo se rechaza antes de gastar el cupo.
        if (asking && ctx.body?.type !== 'sign-in') throw bad('Tipo de código no permitido');
        if (!asking) {
          // La cuenta nueva no toma foto de quien la pide, y el nombre (que se escribe después, en Tus datos) tiene tope.
          if (ctx.body?.image !== undefined) throw bad('No se acepta foto');
          const name = ctx.body?.name;
          if (name !== undefined && (typeof name !== 'string' || Array.from(name).length > NAME_MAX)) throw bad('Nombre no válido');
        }
        const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
        if (!email) return;
        // Antes de mirar la cuenta y de los topes: la respuesta y el camino son los mismos para cualquier correo.
        if (asking && (await codigosNoSalen(database))) {
          throw new APIError('SERVICE_UNAVAILABLE', { code: ALUMNA_AUTH_ERRORS.mailDown, message: 'Los correos no están saliendo' });
        }
        // Antes de mandar o revisar un código: a una cuenta desactivada se le dice de una vez.
        const [row] = await database.select({ active: student.active }).from(student).where(eq(student.email, email));
        if (row && !row.active) throw new APIError('FORBIDDEN', { code: ALUMNA_AUTH_ERRORS.inactive, message: 'Cuenta desactivada' });
        if (asking) {
          // El de memoria (también por IP) va primero: si no cabe ahí, los de la base no se gastan y solo dicen cuál se llenó.
          const cabe = limiter.allow(email, ctx.request ? clientIp(ctx.request) : 'local');
          const tope = await topeDeCodigo(database, email, { cabe });
          if (tope) throw new APIError('TOO_MANY_REQUESTS', errorDeTope(tope));
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        // Un 500 de Better Auth ya no lo anota su registro (onAPIError.throw): aquí, solo su tipo, su estado y su código.
        const devuelto = ctx.context.returned;
        if (isAPIError(devuelto) && devuelto.statusCode >= 500) console.error('[alumna-auth] una ruta respondió con error:', errorSummary(devuelto));
        if (ctx.path === '/sign-in/email') {
          // `returned` es el APIError cuando la ruta lanzó (better-auth/dist/api/dispatch.mjs).
          // El fallo ya quedó apartado en el `before`: si fue «no coinciden», se queda; si no (entró, cuenta en pausa con
          // la correcta, correo mal escrito), se devuelve. Entrar bien, además, borra los fallos de ese correo.
          const peticion = peticiones.getStore();
          if (peticion) peticion.apartado = undefined;
          const codigo = (ctx.context.returned as { body?: { code?: unknown } } | undefined)?.body?.code;
          if (codigo === 'INVALID_EMAIL_OR_PASSWORD') return;
          fallos.release(correoDe(ctx.body), ipDe(ctx));
          if (ctx.context.newSession) fallos.clear(correoDe(ctx.body));
          return;
        }
        // Entró con código: el pase de 15 minutos para poner o cambiar la contraseña desde esta sesión (spec, §2).
        if (ctx.path === '/sign-in/email-otp' && ctx.context.newSession) {
          const { session, user } = ctx.context.newSession;
          await crearPase(database, session.id, user.id);
        }
      }),
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: CODE_ATTEMPTS,
        // Cifrado con BETTER_AUTH_SECRET: quien lea solo la base no ve el código. (Un hash sin sal de 6 números
        // se revierte probando el millón de combinaciones.)
        storeOTP: 'encrypted',
        // Por IP y por ruta (pedir código y entrar), cada minuto. Más solo con el código fijo de las pruebas.
        rateLimit: { window: 60, max: otpPerMinute() },
        // Mis datos › Cambiar correo: el código va al correo nuevo. No se pide otro al de antes: ya tiene su sesión.
        changeEmail: { enabled: true, verifyCurrentEmail: false },
        ...(fixed ? { generateOTP: () => fixed } : {}),
        sendVerificationOTP: async ({ email, otp, type }, ctx) => {
          // forget-password es el código de Tu cuenta › Contraseña: solo nace en requestPasswordResetEmailOTP, desde el
          // servidor (src/lib/alumna/contrasena.ts); por HTTP su ruta está cerrada y hooks.before solo deja pedir sign-in.
          if (type !== 'sign-in' && type !== 'change-email' && type !== 'forget-password') return;
          const what = type === 'sign-in' ? 'el código para entrar' : type === 'change-email' ? 'el código para cambiar el correo' : 'el código para la contraseña';
          // Si este no sale, se borra: el que ya le llegó sigue sirviendo.
          const olvidar = async () => {
            if (!ctx) return;
            // Al cambiar el correo, su identificador lleva también a la alumna (better-auth/dist/plugins/email-otp/routes).
            const de = type === 'change-email' ? `${ctx.context.session?.user.id}:${email}` : email;
            await olvidarCodigo(database, ctx.context.secretConfig, `${type}-otp-${de}`, otp);
          };
          // Este código ya anuló al anterior: si aquel seguía reintentándose, se detiene.
          const turno = turnoDeCodigo(type, email);
          let mandando = false;
          try {
            const footer = await loadEmailFooter(database);
            const base = { code: otp, minutes: CODE_MINUTES, footer, assetsBase: emailAssetsBase() };
            const msg =
              type === 'sign-in'
                ? codeEmail(base)
                : type === 'change-email'
                  ? emailChangeCodeEmail(base)
                  : passwordCodeEmail({ ...base, tiene: await tieneContrasenaPorCorreo(database, email) });
            // Sin decirlo en la respuesta: diría si el correo tiene cuenta.
            const hoy = await apartarCodigoDeHoy(database, type, email);
            if (hoy.lleno !== null) {
              console.error(`[correo] no se mandó ${what} de una alumna: se llenó el tope de hoy (${hoy.lleno})`);
              return await olvidar();
            }
            mandando = true;
            await mandarAcceso(database, { to: email, ...msg }, { sigue: turno.sigue, siNoSalio: () => Promise.all([hoy.devolver(), olvidar()]) });
          } catch (err) {
            // La ruta responde 200 de todos modos (Better Auth no revela si salió) y la pantalla ofrece «Reenviar».
            // Solo el tipo de error: su mensaje puede traer el cuerpo de la respuesta del proveedor (con el correo).
            // No se relanza: Better Auth lo atraparía y su registro escribiría el error completo, con ese mensaje.
            console.error(`[correo] no salió ${what} de una alumna`, errorSummary(err));
            if (!mandando) await olvidar().catch((e: unknown) => console.error('[correo] no se pudo borrar un código que no salió', errorSummary(e)));
          } finally {
            turno.termina();
          }
        },
      }),
      // Siempre al final: es el que escribe las cookies en las acciones de servidor.
      nextCookies(),
    ],
  });

  // Por HTTP (la ruta de src/app/api/alumna/auth y las pruebas) todo pasa por aquí.
  const handler = auth.handler;
  auth.handler = (request: Request) => {
    const peticion: Peticion = {};
    return peticiones.run(peticion, async () => {
      try {
        return await handler(request);
      } catch (err) {
        // Solo llegan aquí los errores que no son de Better Auth (onAPIError.throw): solo su tipo y su código (safe-log.ts).
        console.error('[alumna-auth] falló una petición:', errorSummary(err));
        return new Response(null, { status: 500, statusText: 'Internal Server Error' });
      } finally {
        // El `after` no corrió: el intento apartado no fue un «no coinciden» y no cuenta (spec, §7).
        if (peticion.apartado) fallos.release(peticion.apartado.email, peticion.apartado.ip);
      }
    });
  };
  // `fetch` es el mismo `handler` de Better Auth: sin esto se saltaría la envoltura.
  auth.fetch = auth.handler;
  return auth;
}

export type AlumnaAuth = ReturnType<typeof createAlumnaAuth>;

const globalForAuth = globalThis as unknown as { __lumaAlumnaAuth?: AlumnaAuth };
const globalForLimites = globalThis as unknown as { __lumaAlumnaLimites?: { codigos: CodeLimiter; contrasena: ContrasenaLimites } };

/** Un solo juego de límites en memoria: Better Auth y las acciones de la contraseña cuentan en los mismos. */
export function limitesDeLaAlumna() {
  return (globalForLimites.__lumaAlumnaLimites ??= {
    codigos: createCodeLimiter({ perIp: codesPerIp() }),
    contrasena: createContrasenaLimites({ pruebas: !!fixedCode() }),
  });
}

/** Se crea la primera vez que se usa, no al importar: así `next build` no necesita las variables de entorno. */
export function getAlumnaAuth(): AlumnaAuth {
  const l = limitesDeLaAlumna();
  return (globalForAuth.__lumaAlumnaAuth ??= createAlumnaAuth(db, { codeLimiter: l.codigos, fallos: l.contrasena.fallos }));
}

export const alumnaAuth: AlumnaAuth = new Proxy({} as AlumnaAuth, {
  get(_target, prop) {
    const real = getAlumnaAuth();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
