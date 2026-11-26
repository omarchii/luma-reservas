# Reservas 2b (entrar y armazón): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que una alumna entre a `reservas.lumapilates.mx` con un código por correo o con Google, complete sus datos y vea el armazón de la app en celular y en computadora, con lo de cada dirección cerrado para la otra.

**Architecture:** Un solo servidor atiende dos direcciones. `src/proxy.ts` mira la dirección de cada petición: por la de la alumna sirve `src/app/alumna/` sin ese prefijo, y lo que es de un lado responde 404 en el otro. Las alumnas tienen su propia instancia de Better Auth (`src/lib/alumna-auth.ts`, montada en `/api/alumna/auth`), con tablas, cookie y límites propios; no comparte nada con las cuentas del equipo. Las pantallas de la alumna tienen su armazón (barra de abajo en celular, menú lateral en computadora) y sus piezas en `src/components/alumna/`.

**Tech Stack:** Next.js 16 (proxy y reescrituras), Better Auth 1.7.25 (segunda instancia y plugin `emailOTP`), Drizzle (PGlite en pruebas y local), Base UI, Tailwind 4, Vitest y Playwright. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, secciones 2 («Dos direcciones, un sistema», «Cuentas de alumna»), 3 (`student` y `student_health`), 5 («Entrar y cuenta nueva» y el armazón), 6, 8 y 10 (paquete 2b).

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2b`, rama `reservas-2b`. En `luma\reservas` trabaja otra sesión (el 2a): ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo;
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway en ese momento; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar `src/proxy.ts`, un layout, una página o una ruta, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las que tocan a este paquete: `01-app/03-api-reference/03-file-conventions/proxy.md`, `01-app/02-guides/progressive-web-apps.md` y `01-app/03-api-reference/04-functions/generate-metadata.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`.
- **Pruebas de navegador:** usan el puerto 3100 y una sola sesión las corre a la vez. **Antes de correrlas, avisar al usuario** (regla de `..\..\RUTA-EJECUCION-2.md`). Las de este paquete son los archivos `tests/e2e/*.alumna.ts`; se corren con `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora <archivo>`.
- **Textos:** se copian del prototipo tal cual. Los de error, en tú y sin palabras técnicas.
- **Prototipos (la referencia visual):** celular en `..\..\research\diseno-ui-ux\reservas-celular-desde-compu\cel2\` (se abre con `ver.html#<pantalla>`) y computadora en `..\..\research\diseno-ui-ux\reservas-compu-cuenta\app\index.html#<parámetros>`. Capturas ya hechas en `..\..\research\diseno-ui-ux\reservas-celular-desde-compu\shots\cel2\` y `shots\app\`.
- **Si el código y el prototipo no coinciden**, se ajusta el código, salvo por accesibilidad o por lo que dice «Lecturas de este plan»; esas diferencias se anotan en el commit.
- **Datos de salud:** nunca van a la bitácora ni al registro del servidor (`console.*`), tampoco dentro de un error.

## Antes de empezar

- [ ] Confirmar en `..\..\RUTA-EJECUCION-2.md` que **C1** y **C2** están cumplidos. Si falta alguno, decirle al usuario cuál y no empezar.
- [ ] Traer lo último del 2a: `git merge reservas-2a` (o `git merge reservas-2` si **C3** ya está cumplido). Si el 2a trajo otra migración, no hay choque todavía: la de este paquete se genera en la tarea 1.
- [ ] `P install --frozen-lockfile`
- [ ] `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [ ] `P test tests/schema-reservas-2a.test.ts` → pasa. Es la señal de que las tablas del 2a están.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`).

| Cuándo | Punto | Qué se le dice |
|---|---|---|
| La tarea 15 terminó con todo en verde y `reservas-2b` está unida a `reservas-2` (en local) | **C4** | El armazón ya existe. Si el 2a también terminó (**C3**), se pueden ejecutar a la vez, cada uno con su plan: 2c, 2d (menos «cambiar de clase»), 2e-avisos y 2f-cuenta. Si el 2a no ha terminado, decir qué le falta. |

Si al unir a `reservas-2` el 2a ya unió una migración con el mismo número: borrar `drizzle/0017_reservas-2b.sql` y su `meta/0017_snapshot.json`, quitar su entrada de `drizzle/meta/_journal.json`, traer `reservas-2` y volver a correr `P db:generate --name=reservas-2b`.

Orden de las tareas: 1, 2, 4, 5 y 9 se pueden hacer a la vez. La 3 va después de la 2. La 6 necesita 1, 2, 4 y 5. Siguen 7 y 8, en ese orden. De la 10 a la 15 van en fila (comparten el puerto 3100).

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| `student` completa, las tablas de Better Auth de la alumna y `student_health` | 1 |
| `ALUMNA_HOST` y qué se sirve en cada dirección | 2 |
| El proxy por dirección y el 404 cruzado | 3 |
| Límite de códigos por correo y por IP | 4 |
| El correo del código | 5 |
| Cuentas de alumna: código de 6 números, Google, sesión de 90 días, cuenta desactivada | 6 |
| Datos básicos, términos aceptados y la sesión en el servidor | 7 |
| Salud con su permiso | 8 |
| Piezas de pantalla de la alumna (botón, campo, hoja o ventana, casillas del código) | 9 |
| Pruebas de navegador en las dos direcciones | 10 |
| Bienvenida, elegir Google o correo, escribe tu código, ¿cómo te llamas? | 11 |
| El armazón de celular y de computadora, el menú desde una sola lista y Tu cuenta | 12 |
| La hoja «Cuéntanos de tu salud» | 13 |
| Manifiesto, íconos, service worker y «sin conexión» | 14 |
| Accesibilidad, fidelidad, README, CI y revisión completa | 15 |

**No entra en el 2b:**

- El horario, la vitrina con sus clases y precios, elegir lugar y Paquetes (2c). Aquí `/` es una página casi vacía dentro del armazón, y la vitrina solo trae su barra de arriba.
- Mis clases, Tu camino y congelar (2d).
- La campana, Tus avisos, el push y sus escuchas en el service worker (2e). El armazón deja el hueco de la campana.
- El pase «Tu paquete» del menú y de Tu cuenta (2c, que ya tiene el saldo del 2a). El armazón deja su hueco.
- Mis datos, cambiar el correo, `/cuenta/salud` con «Borrar mis datos de salud», Escríbenos, Términos y privacidad dentro de la app, la guía de instalar y «Cerrar en todos mis dispositivos» (2f). Cada uno agrega su renglón a la lista del menú.
- Las transiciones de vista entre pantallas (2f, en el pulido).
- Dar de alta `reservas.lumapilates.mx` en Cloudflare y Railway, y el proyecto de Google: lo hace el usuario (están en «Lo que el usuario puede adelantar» de la ruta). El README de la tarea 15 dice qué variables poner.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **Bienvenida primero.** Sin sesión, `/` manda a `/entrar`. La vitrina se abre con `/?ver=horario` (a donde llevan «Ver horario y reservar» y «Ver el horario»).
2. **Nombre y apellido.** `student.name` guarda el nombre de pila y `student.last_name` el apellido. Con Google llega el nombre completo: se reparte en los dos campos de «¿Cómo te llamas?» para que ella lo corrija.
3. **Fecha de nacimiento.** Tres campos en un renglón: día, mes (lista) y año. Es más fácil que el calendario del teléfono para un año lejano.
4. **Términos.** Se aceptan al tocar «Continuar» en «¿Cómo te llamas?», con el renglón «Al continuar aceptas los Términos y el Aviso de privacidad» a la vista (sin casilla, como el prototipo). Se guarda cuándo y la versión `2026-11`. Las dos ligas abren la web (`lumapilates.mx/terminos` y `/privacidad`) en otra pestaña, hasta que el 2f traiga la página propia.
5. **Ventana de computadora.** El prototipo no trae el renglón legal en «Entra a tu cuenta»; se agrega, chico, debajo del botón.
6. **«¿Cómo te llamas?» no se puede cerrar ni saltar** (decidido por el usuario el 2026-11-26): no trae ✕, y ni Escape ni tocar afuera la cierran. Para que no se quede atorada si entró con un correo que no era, abajo dice con cuál entró y trae «Usar otro correo», que cierra esa sesión y la regresa a escribir su correo.
7. **Saltar lo de salud** es cerrar la hoja con la ✕. Queda anotado que ya se le pidió y no se le vuelve a pedir.
8. **Límites.** 5 códigos por correo y 20 por IP cada 15 minutos; 20 peticiones por minuto por IP al pedir código y al entrar; 3 intentos por código.
9. **Google** solo aparece si están `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. Sin ellas la app funciona con el código.
10. **Cuenta desactivada.** No se le manda código; ve «Tu cuenta está en pausa. Escríbenos y lo vemos.»
11. **«Alumna desde».** `student.member_since` se llena el día que completa sus datos. Al traer alumnas de antes, el script pondrá su fecha real.
12. **Menú lateral.** Sus renglones miden 44 px de alto (el prototipo, 40) por la regla de accesibilidad de la spec.
13. **`/cuenta`** existe a cualquier ancho. En computadora nada lleva a ella: el menú lateral hace su papel.
14. **Hoja de salud.** Hasta que el 2c la abra antes de la primera reserva, solo se monta en una página de prueba que no existe en producción (`/prueba-salud`), como `panel/vista-previa-prueba`.
15. **Código fijo para las pruebas de navegador:** `ALUMNA_CODIGO_FIJO`. Fuera de producción hace que el código sea siempre ese; en producción el servidor no arranca si está puesta.
16. **Página «No encontramos esa página»**, nueva y en español, para las dos direcciones (hoy sale la de Next, en inglés).
17. **Carbón del prototipo de computadora.** Decidido por el usuario el 2026-11-26: el carbón va donde lo traen los prototipos, y la frase «nada negro» salió de la spec (sección 6). En este paquete son dos lugares del prototipo de computadora: la opción «Entrar a mi cuenta» de la ventana de bienvenida (`src/app/alumna/entrar/choice-step.tsx`) y el círculo con la inicial del menú lateral (`src/components/alumna/side-menu.tsx`).
18. **Fotos.** La de la bienvenida y la de la ventana salen de `..\..\web\public\images\` (las mismas del prototipo, a mejor tamaño) y se guardan en `public/reservas/`.

## Nombres que usan los paquetes siguientes

Lo que el 2c, 2d, 2e y 2f toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `getAlumna()`, `requireAlumna()`, tipo `Alumna` | `src/lib/alumna/session.ts` | La alumna de la sesión. `requireAlumna` manda a `/entrar` si no hay sesión o le faltan sus datos. |
| `runAlumnaAction(fn, opts?)` | `src/lib/alumna/action.ts` | Envuelve cada acción de servidor de la alumna. |
| `alumnaAuthClient` | `src/lib/alumna-auth-client.ts` | Better Auth en el navegador (salir, pedir código). |
| `NAV`, `MENU`, `MenuItem`, `MenuGroup` | `src/lib/alumna/menu.ts` | La barra principal y el menú de la cuenta. **Cada paquete agrega su renglón a `MENU`.** |
| `AlumnaShell` con `pass` y `bell` | `src/components/alumna/shell.tsx` | El armazón. `pass` es el hueco del pase «Tu paquete» (2c) y `bell` el de la campana (2e); se pasan desde `src/app/alumna/(app)/layout.tsx`. |
| `Vitrina` | `src/components/alumna/vitrina.tsx` | La página sin cuenta. El 2c le pone el horario y los precios como hijos. |
| `AButton`, `aButton`, `AField`, `ASheet`, `Logo`, `useDesktop` | `src/components/alumna/` | Las piezas de pantalla. |
| `HealthSheet`, `needsHealthPrompt(alumna)` | `src/components/alumna/health-sheet.tsx`, `src/lib/alumna/health.ts` | La hoja de salud. El 2c la abre antes de confirmar la primera reserva. |
| `safeReturn(volver)` | `src/lib/alumna/safe-return.ts` | A dónde regresar al terminar de entrar: `/entrar?volver=/clase/<id>`. |
| `[data-alumna]`, `--a-mesa`, `--a-bottom` | `src/app/alumna/alumna.css` | El ámbito de estilos, el fondo de computadora y el espacio que ocupa la barra de abajo. |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/db/schema/booking.ts` | Se completa `student`. |
| `src/db/schema/student-auth.ts` | Sesiones, cuentas, códigos y límites de la alumna, y `student_health`. |
| `drizzle/0017_reservas-2b.sql` | La migración. |
| `src/lib/alumna/host.ts` | La dirección de la alumna y qué se sirve en cada una. |
| `src/proxy.ts` | Aplica esa decisión a cada petición. |
| `src/app/not-found.tsx` | «No encontramos esa página». |
| `src/lib/alumna/code-limit.ts` | Límite de códigos por correo y por IP. |
| `src/lib/email/templates.ts` | Se agrega `codeEmail`. |
| `src/lib/alumna-auth.ts` | La instancia de Better Auth de la alumna. |
| `src/app/api/alumna/auth/[...all]/route.ts` | Su ruta. |
| `src/lib/alumna-auth-client.ts` | Su cliente. |
| `src/lib/alumna/legal.ts` | Versiones y textos del permiso. |
| `src/lib/alumna/student.ts` | Leer a la alumna de la base. |
| `src/lib/alumna/profile.ts` | Validar y guardar sus datos. |
| `src/lib/alumna/session.ts`, `action.ts` | La sesión en el servidor y el envoltorio de acciones. |
| `src/lib/alumna/health.ts` | Leer, guardar y saltar lo de salud. |
| `src/lib/alumna/safe-return.ts`, `in-app.ts`, `menu.ts` | A dónde regresar, navegador de Instagram o Facebook, y las listas del menú. |
| `src/app/alumna/layout.tsx`, `alumna.css` | El layout y los estilos de la app de la alumna. |
| `src/app/alumna/_acciones/perfil.ts`, `salud.ts`, `entrada.ts` | Acciones de servidor. |
| `src/app/alumna/entrar/` | Bienvenida y los pasos de entrar. |
| `src/app/alumna/(app)/` | El armazón, `/` y `/cuenta`. |
| `src/app/alumna/prueba-salud/page.tsx` | Página de prueba de la hoja de salud. |
| `src/app/alumna/manifest.webmanifest/route.ts`, `sw.js/route.ts`, `sin-conexion/route.ts` | Lo de app instalable. |
| `src/components/alumna/` | Piezas de pantalla y el armazón. |
| `scripts/fotos-alumna.ts`, `scripts/hacer-iconos.ts` | Fotos e íconos de `public/reservas/`. |
| `tests/alumna-*.test.ts`, `tests/schema-reservas-2b.test.ts` | Pruebas de lógica. |
| `tests/e2e/alumna.setup.ts`, `tests/e2e/*.alumna.ts`, `tests/e2e/alumna-helpers.ts` | Pruebas de navegador. |

---

### Task 1: Las tablas de cuentas y de salud (migración 0017)

El 2a dejó `student` con lo mínimo. Aquí se completa y se agregan las tablas que pide Better Auth para una segunda instancia, más `student_health`.

En las tablas de Better Auth la propiedad se llama `userId` porque así la busca la librería; la columna en la base es `student_id`.

**Files:**
- Modify: `src/db/schema/booking.ts` (la tabla `student`)
- Create: `src/db/schema/student-auth.ts`
- Modify: `src/db/schema/index.ts`
- Create: `drizzle/0017_reservas-2b.sql` (la genera drizzle-kit)
- Test: `tests/schema-reservas-2b.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/schema-reservas-2b.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentHealth, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: '', email: 'sofia@prueba.mx' });
});

describe('migración 0017', () => {
  it('la alumna nace sin datos, sin términos y sin que se le haya pedido lo de salud', async () => {
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s).toMatchObject({
      lastName: '',
      phone: null,
      birthDate: null,
      termsAcceptedAt: null,
      termsVersion: null,
      healthAskedAt: null,
      memberSince: null,
      active: true,
    });
  });

  it('guarda sus datos', async () => {
    const when = new Date('2026-11-25T15:00:00Z');
    await db
      .update(student)
      .set({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', birthDate: '1995-03-14', termsAcceptedAt: when, termsVersion: '2026-11', memberSince: '2026-11-25' })
      .where(eq(student.id, id));
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', birthDate: '1995-03-14', termsVersion: '2026-11', memberSince: '2026-11-25' });
    expect(s.termsAcceptedAt?.toISOString()).toBe(when.toISOString());
  });

  it('un token por sesión, y sus sesiones, cuentas y salud se van con la alumna', async () => {
    const session = { id: randomUUID(), token: 'tok-1', userId: id, expiresAt: new Date('2027-02-23T00:00:00Z') };
    await db.insert(studentSession).values(session);
    await expect(db.insert(studentSession).values({ ...session, id: randomUUID() })).rejects.toSatisfy(isUniqueViolation);
    await db.insert(studentAccount).values({ id: randomUUID(), accountId: 'g-1', providerId: 'google', userId: id });
    await db.insert(studentHealth).values({ studentId: id, injury: 'Rodilla derecha operada en 2024' });

    await db.delete(student).where(eq(student.id, id));

    expect(await db.select().from(studentSession)).toHaveLength(0);
    expect(await db.select().from(studentAccount)).toHaveLength(0);
    expect(await db.select().from(studentHealth)).toHaveLength(0);
  });

  it('una sola ficha de salud por alumna, que nace vacía y sin permiso', async () => {
    await db.insert(studentHealth).values({ studentId: id });
    const [h] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, id));
    expect(h).toMatchObject({ injury: '', pregnant: null, emergencyName: '', emergencyPhone: '', consentAt: null, consentVersion: null, consentWithdrawnAt: null });
    await expect(db.insert(studentHealth).values({ studentId: id })).rejects.toSatisfy(isUniqueViolation);
  });

  it('los códigos y el límite de intentos tienen su tabla', async () => {
    await db.insert(studentVerification).values({ id: randomUUID(), identifier: 'sign-in-otp-sofia@prueba.mx', value: 'hash', expiresAt: new Date('2026-11-25T15:10:00Z') });
    await db.insert(studentRateLimit).values({ id: randomUUID(), key: '10.0.0.1|/sign-in/email-otp', count: 1, lastRequest: 1795658714779 });
    await expect(db.insert(studentRateLimit).values({ id: randomUUID(), key: '10.0.0.1|/sign-in/email-otp', count: 1, lastRequest: 1 })).rejects.toSatisfy(isUniqueViolation);
    expect(await db.select().from(studentVerification)).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/schema-reservas-2b.test.ts`
Expected: FAIL. No compila: `studentAccount`, `studentHealth` y las demás no existen en `@/db/schema`.

- [ ] **Step 3: Completar `student`.** En `src/db/schema/booking.ts`, reemplazar la tabla `student` y su comentario por:

```ts
/**
 * La alumna. No comparte nada con `user`, que es la gente del equipo. Sus sesiones, cuentas y códigos
 * están en student-auth.ts (segunda instancia de Better Auth).
 */
export const student = pgTable('student', {
  id: text('id').primaryKey(),
  /** Su nombre de pila. Con Google llega el nombre completo; ella lo acomoda en «¿Cómo te llamas?». */
  name: text('name').notNull(),
  lastName: text('last_name').notNull().default(''),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  /** Con lada de país: "+52 998 214 5530". */
  phone: text('phone'),
  birthDate: date('birth_date'),
  /** Cuándo aceptó Términos y Privacidad y qué versión. Sin esto (y sin sus datos) no puede reservar. */
  termsAcceptedAt: ts('terms_accepted_at'),
  termsVersion: text('terms_version'),
  /** Cuándo se le pidió lo de salud, la haya llenado o saltado: no se le vuelve a pedir. */
  healthAskedAt: ts('health_asked_at'),
  /** Desde cuándo es alumna (día de Cancún). Se llena al completar sus datos. */
  memberSince: date('member_since'),
  /** Una cuenta desactivada no entra ni reserva. */
  active: boolean('active').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});
```

`date` y `boolean` ya están importados en ese archivo.

- [ ] **Step 4: Las tablas nuevas.** Crear `src/db/schema/student-auth.ts`:

```ts
import { bigint, boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { student } from './booking';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/*
 * Las tablas de Better Auth para las alumnas (src/lib/alumna-auth.ts). Son las mismas que usa el equipo
 * (auth.ts), con otro nombre. La propiedad se llama `userId` porque así la busca Better Auth; la columna
 * es `student_id`.
 */

export const studentSession = pgTable(
  'student_session',
  {
    id: text('id').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
  },
  (t) => [index('student_session_student_idx').on(t.userId)],
);

/** Con qué entra: Google guarda aquí su identificador. Quien entra con código no tiene fila. */
export const studentAccount = pgTable(
  'student_account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('student_account_student_idx').on(t.userId)],
);

/** Los códigos para entrar (guardados con hash) y el paso intermedio de Google. */
export const studentVerification = pgTable(
  'student_verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('student_verification_identifier_idx').on(t.identifier)],
);

/** Límite de intentos de Better Auth para las alumnas (aparte del `rate_limit` del equipo). */
export const studentRateLimit = pgTable('student_rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/**
 * Lo de salud de una alumna. Solo lo lee ella (quién más lo ve se define con el panel). Nunca va a la
 * bitácora ni al registro del servidor.
 */
export const studentHealth = pgTable('student_health', {
  studentId: text('student_id')
    .primaryKey()
    .references(() => student.id, { onDelete: 'cascade' }),
  injury: text('injury').notNull().default(''),
  /** Vacío = no contestó. */
  pregnant: boolean('pregnant'),
  emergencyName: text('emergency_name').notNull().default(''),
  emergencyPhone: text('emergency_phone').notNull().default(''),
  /** El permiso: cuándo lo dio, con qué versión del texto y cuándo lo retiró. Vale si tiene fecha y no está retirado. */
  consentAt: ts('consent_at'),
  consentVersion: text('consent_version'),
  consentWithdrawnAt: ts('consent_withdrawn_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});
```

- [ ] **Step 5: Exportarlas.** En `src/db/schema/index.ts`, agregar al final:

```ts
export * from './student-auth';
```

- [ ] **Step 6: Generar la migración.**

Run: `P db:generate --name=reservas-2b`
Expected: crea `drizzle/0017_reservas-2b.sql` y `drizzle/meta/0017_snapshot.json`, y agrega la entrada al `_journal.json`. El SQL trae siete `ALTER TABLE "student" ADD COLUMN` (`last_name`, `phone`, `birth_date`, `terms_accepted_at`, `terms_version`, `health_asked_at` y `member_since`) y cinco `CREATE TABLE` (`student_session`, `student_account`, `student_verification`, `student_rate_limit`, `student_health`). Si drizzle-kit pregunta si una columna se renombró, algo se borró por error en el Step 3: revisar antes de contestar.

- [ ] **Step 7: Correr las pruebas.**

Run: `P test tests/schema-reservas-2b.test.ts tests/schema-reservas-2a.test.ts`
Expected: PASS las dos.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 8: Commit.**

```bash
git add src/db/schema/booking.ts src/db/schema/student-auth.ts src/db/schema/index.ts drizzle/0017_reservas-2b.sql drizzle/meta/0017_snapshot.json drizzle/meta/_journal.json tests/schema-reservas-2b.test.ts
git commit -m "Alumnas: sus datos, sus sesiones y lo de salud (migración 0017)"
```

---

### Task 2: La dirección de la alumna

Una función pura decide qué pasa con cada petición según la dirección por la que llegó. El proxy (tarea 3) solo la aplica.

Reglas (spec, sección 2):

- Por la dirección de la alumna, `/mis-clases` muestra `src/app/alumna/mis-clases`.
- `/alumna/...` escrito a mano da 404 en las dos.
- Por la de la alumna no existen `/panel` ni las `/api` del equipo. Por la del panel no existen las páginas de la alumna, `/api/alumna`, el manifiesto ni el service worker.
- En las dos responden `/fotos/*`, `/api/salud`, los archivos de Next y los de `public/`.

**Files:**
- Create: `src/lib/alumna/host.ts`
- Modify: `src/lib/env-check.ts`
- Modify: `.env.example`
- Test: `tests/alumna-host.test.ts`
- Test: `tests/env-check.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-host.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { alumnaHost, alumnaOrigin, isAlumnaHost, routeFor } from '@/lib/alumna/host';

const prod = { NODE_ENV: 'production', ALUMNA_HOST: 'reservas.lumapilates.mx' };

describe('la dirección de la alumna', () => {
  it('sale de ALUMNA_HOST, sin mayúsculas ni espacios', () => {
    expect(alumnaHost({ ALUMNA_HOST: ' Reservas.LumaPilates.mx ' })).toBe('reservas.lumapilates.mx');
  });

  it('en local, sin la variable, es reservas.localhost:3000', () => {
    expect(alumnaHost({ NODE_ENV: 'development' })).toBe('reservas.localhost:3000');
  });

  it('en producción es obligatoria', () => {
    expect(() => alumnaHost({ NODE_ENV: 'production' })).toThrow('Falta ALUMNA_HOST');
  });

  it('su origen lleva https, salvo en local', () => {
    expect(alumnaOrigin(prod)).toBe('https://reservas.lumapilates.mx');
    expect(alumnaOrigin({ ALUMNA_HOST: 'reservas.localhost:3100' })).toBe('http://reservas.localhost:3100');
    expect(alumnaOrigin({ ALUMNA_HOST: '192.168.1.20:3000' })).toBe('http://192.168.1.20:3000');
  });

  it('reconoce su dirección en la petición', () => {
    expect(isAlumnaHost('reservas.lumapilates.mx', prod)).toBe(true);
    expect(isAlumnaHost('RESERVAS.lumapilates.mx', prod)).toBe(true);
    expect(isAlumnaHost('app.lumapilates.mx', prod)).toBe(false);
    expect(isAlumnaHost(null, prod)).toBe(false);
  });
});

describe('qué se sirve por la dirección de la alumna', () => {
  it.each([
    ['/', '/alumna'],
    ['/entrar', '/alumna/entrar'],
    ['/mis-clases', '/alumna/mis-clases'],
    ['/clase/8f0c', '/alumna/clase/8f0c'],
    ['/manifest.webmanifest', '/alumna/manifest.webmanifest'],
    ['/sw.js', '/alumna/sw.js'],
  ])('%s muestra %s', (path, to) => {
    expect(routeFor(true, path)).toEqual({ kind: 'rewrite', to });
  });

  it.each(['/api/alumna/auth/get-session', '/api/salud', '/fotos/abc-sm.webp', '/favicon.ico', '/icon.svg', '/reservas/bienvenida.webp', '/entrar/logo-luma.svg', '/_next/static/chunks/a.js'])(
    '%s pasa igual',
    (path) => {
      expect(routeFor(true, path)).toEqual({ kind: 'pass' });
    },
  );

  it.each(['/panel', '/panel/equipo', '/panel/equipo/1.5', '/api/auth/get-session', '/api/public/site', '/api/fotos', '/alumna', '/alumna/entrar', '/alumna/sw.js'])('%s no existe', (path) => {
    expect(routeFor(true, path)).toEqual({ kind: 'not-found' });
  });
});

describe('qué se sirve por la dirección del panel', () => {
  it.each(['/panel', '/panel/equipo'])('%s es del panel y revisa la sesión', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'panel' });
  });

  it.each(['/', '/entrar', '/api/auth/get-session', '/api/salud', '/fotos/abc-sm.webp', '/favicon.ico', '/_next/static/chunks/a.js', '/mis-clases'])('%s pasa igual', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'pass' });
  });

  it.each(['/alumna', '/alumna/entrar', '/api/alumna', '/api/alumna/auth/get-session', '/manifest.webmanifest', '/sw.js'])('%s no existe', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'not-found' });
  });
});
```

`/mis-clases` por la dirección del panel «pasa igual» y Next responde 404 porque ahí no hay ninguna página con ese nombre; lo comprueba la prueba de navegador de la tarea 10.

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/alumna-host.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/host'».

- [ ] **Step 3: Implementar.** Crear `src/lib/alumna/host.ts`:

```ts
type Env = Record<string, string | undefined>;

/** En local, las alumnas entran por aquí (el navegador resuelve solo cualquier *.localhost). */
export const DEFAULT_ALUMNA_HOST = 'reservas.localhost:3000';

/** La dirección de la app de las alumnas, con puerto si lo lleva: "reservas.lumapilates.mx". Cualquier otra es el panel. */
export function alumnaHost(env: Env = process.env): string {
  const host = env.ALUMNA_HOST?.trim().toLowerCase();
  if (host) return host;
  if (env.NODE_ENV === 'production') throw new Error('Falta ALUMNA_HOST en producción (la dirección de la app de las alumnas, por ejemplo reservas.lumapilates.mx)');
  return DEFAULT_ALUMNA_HOST;
}

const LOCAL = /^(localhost|[a-z0-9-]+\.localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?$/;

/** "https://reservas.lumapilates.mx". En local (localhost o una IP de la red), con http. */
export function alumnaOrigin(env: Env = process.env): string {
  const host = alumnaHost(env);
  return `${LOCAL.test(host) ? 'http' : 'https'}://${host}`;
}

/** ¿La petición llegó por la dirección de la alumna? `host` es la cabecera Host. */
export function isAlumnaHost(host: string | null | undefined, env: Env = process.env): boolean {
  return !!host && host.trim().toLowerCase() === alumnaHost(env);
}

export type Route =
  /** Sigue igual. */
  | { kind: 'pass' }
  /** Se sirve otra ruta sin cambiar la dirección que ve la persona. */
  | { kind: 'rewrite'; to: string }
  /** No existe por esta dirección. */
  | { kind: 'not-found' }
  /** Es del panel: el proxy revisa que haya cookie de sesión. */
  | { kind: 'panel' };

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);
/** Lo que solo se sirve por la dirección de la alumna y vive en src/app/alumna con nombre de archivo. */
const ALUMNA_FILES = new Set(['/manifest.webmanifest', '/sw.js']);
/** Termina en ".algo": un archivo de public/ o un ícono de src/app (favicon.ico, icon.svg, apple-icon.png). */
const FILE = /\.[a-z0-9]+$/i;

/** Qué hacer con una petición, según la dirección por la que llegó. */
export function routeFor(alumna: boolean, pathname: string): Route {
  // Los archivos de Next y sus rutas de desarrollo, en las dos.
  if (pathname.startsWith('/_next/') || pathname.startsWith('/__nextjs')) return { kind: 'pass' };
  // La carpeta donde viven las páginas de la alumna no es una dirección: escrita a mano no existe.
  if (under(pathname, '/alumna')) return { kind: 'not-found' };

  if (!alumna) {
    if (under(pathname, '/api/alumna') || ALUMNA_FILES.has(pathname)) return { kind: 'not-found' };
    if (under(pathname, '/panel')) return { kind: 'panel' };
    return { kind: 'pass' };
  }

  if (pathname === '/api/salud' || pathname.startsWith('/fotos/') || under(pathname, '/api/alumna')) return { kind: 'pass' };
  if (under(pathname, '/api') || under(pathname, '/panel')) return { kind: 'not-found' };
  if (ALUMNA_FILES.has(pathname)) return { kind: 'rewrite', to: `/alumna${pathname}` };
  if (FILE.test(pathname)) return { kind: 'pass' };
  return { kind: 'rewrite', to: pathname === '/' ? '/alumna' : `/alumna${pathname}` };
}
```

- [ ] **Step 4: Correrla y verla pasar.**

Run: `P test tests/alumna-host.test.ts`
Expected: PASS.

- [ ] **Step 5: La revisión al arrancar.** En `tests/env-check.test.ts`:

  1. Agregar `ALUMNA_HOST: 'reservas.lumapilates.mx',` al objeto `prod` (después de `BETTER_AUTH_URL`).
  2. Agregar `['ALUMNA_HOST', 'Falta ALUMNA_HOST'],` a la lista del `it.each` «en producción, sin %s no arranca».
  3. Agregar estas pruebas dentro del `describe`:

```ts
  it('en producción, la dirección de la alumna no puede ser la del panel', () => {
    expect(() => checkEnv({ ...prod, ALUMNA_HOST: 'sistema.lumapilates.mx' })).toThrow('ALUMNA_HOST no puede ser la misma dirección que BETTER_AUTH_URL');
  });

  it('en producción no arranca con el código fijo de las pruebas', () => {
    expect(() => checkEnv({ ...prod, ALUMNA_CODIGO_FIJO: '482917' })).toThrow('ALUMNA_CODIGO_FIJO es solo para pruebas');
  });

  it('Google lleva sus dos variables o ninguna', () => {
    expect(() => checkEnv({ ...prod, GOOGLE_CLIENT_ID: 'id' })).toThrow('Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET');
    expect(() => checkEnv({ ...prod, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secreto' })).not.toThrow();
  });
```

Run: `P test tests/env-check.test.ts`
Expected: FAIL en las cuatro nuevas (hoy `checkEnv` no mira nada de esto).

- [ ] **Step 6: Implementar la revisión.** En `src/lib/env-check.ts`:

Agregar el import:

```ts
import { alumnaHost } from '@/lib/alumna/host';
```

Dentro de `checkEnv`, después de `publisherFromEnv(env);`:

```ts
  alumnaHost(env);
  // Google, completo o nada: con una sola variable el botón saldría y fallaría al tocarlo.
  if (!!env.GOOGLE_CLIENT_ID?.trim() !== !!env.GOOGLE_CLIENT_SECRET?.trim()) {
    throw new Error('Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET: pon las dos o ninguna');
  }
```

Dentro del `if (env.NODE_ENV === 'production') {`, después de la línea de `BETTER_AUTH_URL`:

```ts
    if (new URL(env.BETTER_AUTH_URL).host.toLowerCase() === alumnaHost(env)) {
      throw new Error('ALUMNA_HOST no puede ser la misma dirección que BETTER_AUTH_URL: el panel y la app de las alumnas van en direcciones distintas');
    }
    if (env.ALUMNA_CODIGO_FIJO) throw new Error('ALUMNA_CODIGO_FIJO es solo para pruebas: quítala en producción');
```

- [ ] **Step 7: Documentar las variables.** En `.env.example`, después de la línea `BETTER_AUTH_URL=http://localhost:3000`:

```
# La dirección de la app de las alumnas (con puerto si lo lleva). Cualquier otra dirección es el panel.
# Local: reservas.localhost:3000 (se abre tal cual en el navegador). Producción: reservas.lumapilates.mx
ALUMNA_HOST=reservas.localhost:3000
# «Continuar con Google» en la app de las alumnas. Sin las dos, el botón no aparece y se entra con el código.
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=
```

- [ ] **Step 8: Correr todo.**

Run: `P test tests/env-check.test.ts tests/alumna-host.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 9: Commit.**

```bash
git add src/lib/alumna/host.ts src/lib/env-check.ts .env.example tests/alumna-host.test.ts tests/env-check.test.ts
git commit -m "Alumnas: su dirección (ALUMNA_HOST) y qué se sirve en cada una"
```

---

### Task 3: El proxy por dirección

Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (secciones «Matcher», «NextResponse» y «Execution order»).

Para responder 404 con la página de la app, el proxy reescribe a una ruta que no existe. Así Next pinta `src/app/not-found.tsx` con el código 404.

**Files:**
- Modify: `src/proxy.ts`
- Create: `src/app/not-found.tsx`

- [ ] **Step 1: El proxy.** Reemplazar todo `src/proxy.ts` por:

```ts
import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { isAlumnaHost, routeFor } from '@/lib/alumna/host';

/** Una ruta que no existe: Next responde con «No encontramos esa página» y el código 404. */
const NOT_FOUND = '/_no-existe';

/**
 * Un solo sistema en dos direcciones: el panel y la app de las alumnas. Qué se sirve en cada una lo
 * decide routeFor (src/lib/alumna/host.ts); aquí solo se aplica.
 */
export function proxy(request: NextRequest) {
  const route = routeFor(isAlumnaHost(request.headers.get('host')), request.nextUrl.pathname);

  if (route.kind === 'not-found') return NextResponse.rewrite(new URL(NOT_FOUND, request.url));

  if (route.kind === 'rewrite') {
    const url = request.nextUrl.clone();
    url.pathname = route.to;
    return NextResponse.rewrite(url);
  }

  // Revisión optimista del panel: solo mira que exista la cookie de sesión. La revisión real
  // (sesión vigente, cuenta activa, permisos) se hace en el layout del panel.
  if (route.kind === 'panel' && !getSessionCookie(request)) {
    const url = new URL('/entrar', request.url);
    url.searchParams.set('volver', request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

// Todo menos los archivos de Next. Con valores fijos: Next los lee al compilar.
export const config = { matcher: ['/((?!_next/|__nextjs).*)'] };
```

- [ ] **Step 2: La página de «no encontramos».** Crear `src/app/not-found.tsx`:

```tsx
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'No encontramos esa página · LÜMA Pilates' };

/** Para las dos direcciones: en el panel «/» lleva al panel y en la app de las alumnas, al horario. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-16 text-center">
      <div className="max-w-sm">
        <h1 className="text-4xl">
          No encontramos esa <em className="hl">página.</em>
        </h1>
        <p className="mt-3 text-[17px] text-muted-foreground">Puede que la dirección esté mal escrita o que ya no exista.</p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-em px-7 text-base font-medium text-surface outline-none focus-visible:ring-2 focus-visible:ring-em focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Comprobar a mano.** `reservas.localhost` no se resuelve desde la terminal en Windows, así que se pide a `localhost` con la cabecera `Host`.

Run (en una terminal): `P dev`

Run (en otra, Git Bash), una por una:

```bash
code() { curl -s -o /dev/null -w "%{http_code}\n" -H "Host: $1" "http://localhost:3000$2"; }
code reservas.localhost:3000 /api/salud        # 200
code reservas.localhost:3000 /panel            # 404
code reservas.localhost:3000 /api/auth/ok      # 404
code reservas.localhost:3000 /alumna           # 404
code reservas.localhost:3000 /favicon.ico      # 200
code localhost:3000 /api/salud                 # 200
code localhost:3000 /entrar                    # 200
code localhost:3000 /panel                     # 307 (manda a /entrar)
code localhost:3000 /alumna/entrar             # 404
code localhost:3000 /api/alumna/auth/ok        # 404
code localhost:3000 /sw.js                     # 404
```

Expected: los códigos de cada comentario. Abrir `http://localhost:3000/no-existe` en el navegador: se ve «No encontramos esa página» con el botón «Ir al inicio».

Detener `P dev`.

- [ ] **Step 4: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/proxy.ts src/app/not-found.tsx
git commit -m "Dos direcciones: el proxy sirve la app de las alumnas y cierra lo de cada lado en el otro"
```

---

### Task 4: Límite de códigos por correo y por IP

Better Auth ya limita por IP y por ruta. Este límite es aparte y más largo: cuántos códigos se le pueden mandar a un mismo correo, para que nadie le llene el buzón a otra persona.

**Files:**
- Create: `src/lib/alumna/code-limit.ts`
- Test: `tests/alumna-code-limit.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-code-limit.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { CODES_PER_EMAIL, CODES_PER_IP, CODE_WINDOW_MS, createCodeLimiter } from '@/lib/alumna/code-limit';

const T = 1_000_000;

describe('límite de códigos para entrar', () => {
  it('deja pedir 5 por correo cada 15 minutos', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) expect(limiter.allow('sofia@prueba.mx', `10.0.0.${i}`, T)).toBe(true);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.99', T)).toBe(false);
    expect(limiter.allow('otra@prueba.mx', '10.0.0.99', T)).toBe(true);
    expect(limiter.allow('sofia@prueba.mx', '10.0.0.99', T + CODE_WINDOW_MS)).toBe(true);
  });

  it('y 20 por IP, aunque cambie de correo', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_IP; i++) expect(limiter.allow(`alumna${i}@prueba.mx`, '10.0.0.1', T)).toBe(true);
    expect(limiter.allow('una-mas@prueba.mx', '10.0.0.1', T)).toBe(false);
    expect(limiter.allow('una-mas@prueba.mx', '10.0.0.2', T)).toBe(true);
  });

  it('el mismo correo con mayúsculas cuenta igual', () => {
    const limiter = createCodeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) limiter.allow('Sofia@Prueba.mx', `10.0.0.${i}`, T);
    expect(limiter.allow(' sofia@prueba.mx ', '10.0.0.99', T)).toBe(false);
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/alumna-code-limit.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/code-limit'».

- [ ] **Step 3: Implementar.** Crear `src/lib/alumna/code-limit.ts`:

```ts
import { createRateLimiter } from '@/lib/rate-limit';

export const CODES_PER_EMAIL = 5;
/** Amplio: en el estudio todas comparten la IP del wifi. */
export const CODES_PER_IP = 20;
export const CODE_WINDOW_MS = 15 * 60_000;

export type CodeLimiter = { allow(email: string, ip: string, now?: number): boolean };

/**
 * Cuántos códigos para entrar se pueden pedir: 5 por correo y 20 por IP cada 15 minutos. En memoria
 * (src/lib/rate-limit.ts): se reinicia en cada despliegue y alcanza con una sola instancia.
 */
export function createCodeLimiter(): CodeLimiter {
  const byEmail = createRateLimiter(CODES_PER_EMAIL, CODE_WINDOW_MS);
  const byIp = createRateLimiter(CODES_PER_IP, CODE_WINDOW_MS);
  return {
    allow(email, ip, now = Date.now()) {
      // Los dos cuentan siempre: un intento rechazado por el correo también gasta el de la IP.
      const emailOk = byEmail(email.trim().toLowerCase(), now);
      const ipOk = byIp(ip, now);
      return emailOk && ipOk;
    },
  };
}
```

- [ ] **Step 4: Correrla y verla pasar.**

Run: `P test tests/alumna-code-limit.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/code-limit.ts tests/alumna-code-limit.test.ts
git commit -m "Alumnas: límite de códigos por correo y por IP"
```

---

### Task 5: El correo del código

Sale por el sistema de correos del 1, con el pie del estudio. No es un aviso: no tiene interruptor (spec, sección 7).

**Files:**
- Modify: `src/lib/email/templates.ts`
- Modify: `scripts/vista-correos.ts`
- Test: `tests/email-codigo.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/email-codigo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { EmailFooter } from '@/lib/email/footer';
import { codeEmail } from '@/lib/email/templates';

const footer: EmailFooter = { whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' }, direccion: 'Av. Las Torres' };
const assetsBase = 'https://app.lumapilates.mx/correo';

describe('codeEmail', () => {
  const m = codeEmail({ code: '482917', minutes: 10, footer, assetsBase });

  it('lleva el código en el asunto y en el cuerpo', () => {
    expect(m.subject).toBe('482917 es tu código de LÜMA');
    expect(m.text).toContain('482917');
    expect(m.html).toContain('482917');
  });

  it('dice cuándo vence y qué hacer si no lo pidió', () => {
    expect(m.text).toContain('10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo');
  });

  it('lleva el pie del estudio y ningún enlace para entrar', () => {
    expect(m.text).toContain('Av. Las Torres');
    expect(m.html).not.toContain('/api/');
    expect(m.html).not.toContain('reservas.');
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/email-codigo.test.ts`
Expected: FAIL: `codeEmail` no existe en `@/lib/email/templates`.

- [ ] **Step 3: La plantilla.** Al final de `src/lib/email/templates.ts`:

```ts
/** A la alumna: el código de 6 números para entrar. Lo pide ella en ese momento, así que sale siempre (no es un aviso). */
export function codeEmail(opts: { code: string; minutes: number; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  const subject = `${opts.code} es tu código de LÜMA`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en la app para entrar. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Tu código para entrar',
      intro: ['Escribe este código en la app de LÜMA para entrar a tu cuenta. Si es tu primera vez, con él queda creada.'],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      after: ['Si no lo pediste, ignora este correo: nadie entra a tu cuenta sin el código.'],
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien pidió entrar a LÜMA Pilates con esta dirección.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}
```

- [ ] **Step 4: La vista previa.** En `scripts/vista-correos.ts`:

Cambiar el import de plantillas por:

```ts
import { accountEmail, codeEmail, requestEmail, tokenEmail } from '@/lib/email/templates';
```

Y agregar al objeto `correos`, después de `'aviso-solicitud'`:

```ts
  'codigo-alumna': codeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
```

- [ ] **Step 5: Correr y mirar.**

Run: `P test tests/email-codigo.test.ts`
Expected: PASS.

Run: `P correos:vista`
Expected: lista `codigo-alumna: 482917 es tu código de LÜMA`. Abrir `.correos-vista/codigo-alumna.html` en el navegador: el código se lee de un vistazo en la ficha, con el mismo estilo de los demás correos.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/email/templates.ts scripts/vista-correos.ts tests/email-codigo.test.ts
git commit -m "Correos: el código para entrar de la alumna"
```

---

### Task 6: Las cuentas de alumna (segunda instancia de Better Auth)

Lo que ya se comprobó contra Better Auth 1.7.25 al escribir este plan, para no redescubrirlo:

- El adaptador de Drizzle acepta un `schema` con las llaves `user`, `session`, `account`, `verification` y `rateLimit` apuntando a otras tablas. No hace falta `modelName`.
- Con `advanced.cookiePrefix: 'luma-alumna'` la cookie se llama `luma-alumna.session_token`. `getSessionCookie` sin ese prefijo no la ve: el proxy del panel no la confunde con la del equipo.
- El plugin `emailOTP`: al cuarto intento con un código equivocado responde `TOO_MANY_ATTEMPTS` y el código deja de servir; uno vencido responde `OTP_EXPIRED`; uno equivocado, `INVALID_OTP`.
- Si `sendVerificationOTP` lanza, la ruta **igual responde 200** (Better Auth lo esconde para no revelar nada). Por eso el error se anota en el registro del servidor y la pantalla ofrece «Reenviar».
- Si `databaseHooks.session.create.before` devuelve `false`, entrar responde 500 sin texto. Por eso la cuenta desactivada se frena antes, en `hooks.before`, con un error que la pantalla sí puede leer.
- Una sesión que ya existía **sigue viva** aunque la cuenta se desactive: quien lee la sesión tiene que mirar `student.active` (tarea 7).
- Sin `socialProviders`, `/sign-in/social` responde 404 `PROVIDER_NOT_FOUND`.
- El límite de intentos de Better Auth es por IP y por ruta: en las pruebas, cada petición lleva su `x-real-ip`.

**Files:**
- Create: `src/lib/alumna-auth.ts`
- Create: `src/app/api/alumna/auth/[...all]/route.ts`
- Create: `src/lib/alumna-auth-client.ts`
- Test: `tests/alumna-auth.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-auth.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { getSessionCookie } from 'better-auth/cookies';
import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { session, student, studentSession, studentVerification, user } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS, ALUMNA_AUTH_PATH, ALUMNA_COOKIE_PREFIX, createAlumnaAuth, fixedCode, type AlumnaAuth } from '@/lib/alumna-auth';
import { CODES_PER_EMAIL } from '@/lib/alumna/code-limit';
import { createTestDb } from './helpers/db';

const BASE = 'http://reservas.localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: AlumnaAuth;
let n = 0;

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  auth = createAlumnaAuth(db);
  emailSpy.mockClear();
});

afterEach(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.ALUMNA_CODIGO_FIJO;
});

/** Cada petición con su IP (el límite de Better Auth es por IP), salvo que la prueba fije una. */
function post(path: string, body: unknown, opts: { cookie?: string } = {}) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.1.${Math.floor(n / 250)}.${(n % 250) + 1}`, ...(opts.cookie ? { cookie: opts.cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
}
const lastCode = () => emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
const codeOf = async (res: Response) => ((await res.json()) as { code?: string }).code;
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];

async function askCode(email: string) {
  const res = await post('/email-otp/send-verification-otp', { email, type: 'sign-in' });
  expect(res.status).toBe(200);
  return lastCode();
}
async function enter(email: string) {
  const res = await post('/sign-in/email-otp', { email, otp: await askCode(email) });
  expect(res.status).toBe(200);
  return res;
}

describe('entrar con un código', () => {
  it('manda 6 números al correo y con ellos queda creada la cuenta', async () => {
    const code = await askCode('Sofia@Prueba.mx');
    expect(code).toMatch(/^\d{6}$/);
    expect(emailSpy.mock.calls.at(-1)![0].to).toBe('sofia@prueba.mx');

    const res = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code });

    expect(res.status).toBe(200);
    const [s] = await db.select().from(student);
    expect(s).toMatchObject({ email: 'sofia@prueba.mx', emailVerified: true, name: '', lastName: '', active: true });
  });

  it('la segunda vez entra a la misma cuenta', async () => {
    await enter('sofia@prueba.mx');
    await enter('sofia@prueba.mx');
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(studentSession)).toHaveLength(2);
  });

  it('un código equivocado no entra; al cuarto intento el código deja de servir', async () => {
    const code = await askCode('sofia@prueba.mx');
    const wrong = code === '111111' ? '222222' : '111111';
    for (let i = 0; i < 3; i++) expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: wrong }))).toBe('INVALID_OTP');
    expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: wrong }))).toBe('TOO_MANY_ATTEMPTS');
    expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code }))).toBe('INVALID_OTP');
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });

  it('un código vencido no entra', async () => {
    const code = await askCode('sofia@prueba.mx');
    await db.update(studentVerification).set({ expiresAt: new Date(Date.now() - 60_000) });
    expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code }))).toBe('OTP_EXPIRED');
  });

  it('el código vale 10 minutos y se guarda con hash', async () => {
    const before = Date.now();
    const code = await askCode('sofia@prueba.mx');
    const [v] = await db.select().from(studentVerification);
    expect(v.value).not.toContain(code);
    const minutes = (v.expiresAt.getTime() - before) / 60_000;
    expect(minutes).toBeGreaterThan(9.9);
    expect(minutes).toBeLessThan(10.1);
  });

  it('al sexto código para el mismo correo, pide esperar', async () => {
    for (let i = 0; i < CODES_PER_EMAIL; i++) await askCode('sofia@prueba.mx');
    const res = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(res.status).toBe(429);
    expect(await codeOf(res)).toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
    expect(emailSpy).toHaveBeenCalledTimes(CODES_PER_EMAIL);
  });

  it('si el correo no sale, queda en el registro del servidor sin el correo de la alumna', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    emailSpy.mockRejectedValueOnce(new Error('sin servicio'));
    const res = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain('sofia@prueba.mx');
    log.mockRestore();
  });
});

describe('la sesión', () => {
  it('su cookie tiene otro nombre: el panel no la toma por la del equipo', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    expect(cookie.startsWith(`${ALUMNA_COOKIE_PREFIX}.session_token=`)).toBe(true);
    const request = new Request(BASE, { headers: { cookie } });
    expect(getSessionCookie(request)).toBeNull();
    expect(getSessionCookie(request, { cookiePrefix: ALUMNA_COOKIE_PREFIX })).toBeTruthy();
  });

  it('dura 90 días', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    const [ses] = await db.select().from(studentSession);
    expect(Math.round((ses.expiresAt.getTime() - Date.now()) / 86_400_000)).toBe(90);
    const got = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(got?.user.email).toBe('sofia@prueba.mx');
  });

  it('«Cerrar sesión» cierra la de ese aparato y «en todos mis dispositivos», todas', async () => {
    const phone = cookieOf(await enter('sofia@prueba.mx'));
    const laptop = cookieOf(await enter('sofia@prueba.mx'));
    expect((await post('/sign-out', {}, { cookie: phone })).status).toBe(200);
    expect(await db.select().from(studentSession)).toHaveLength(1);
    await enter('sofia@prueba.mx');
    expect((await post('/revoke-sessions', {}, { cookie: laptop })).status).toBe(200);
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });
});

describe('cuenta desactivada', () => {
  it('no recibe código ni entra', async () => {
    await enter('sofia@prueba.mx');
    const code = await askCode('sofia@prueba.mx');
    await db.update(student).set({ active: false }).where(eq(student.email, 'sofia@prueba.mx'));
    emailSpy.mockClear();

    const asked = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(asked.status).toBe(403);
    expect(await codeOf(asked)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(emailSpy).not.toHaveBeenCalled();

    const entered = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code });
    expect(await codeOf(entered)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(await db.select().from(studentSession)).toHaveLength(1);
  });
});

describe('aparte de las cuentas del equipo', () => {
  it('una coach que toma clases tiene dos cuentas con el mismo correo', async () => {
    await db.insert(user).values({ id: randomUUID(), name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', emailVerified: true });
    await enter('gaby@correo.mx');
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(session)).toHaveLength(0);
  });

  it('no hay contraseñas', async () => {
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'una-contrasena' })).status).toBe(404);
    expect((await post('/sign-up/email', { email: 'sofia@prueba.mx', password: 'una-contrasena', name: 'Sofía' })).status).toBe(404);
  });
});

describe('Google', () => {
  it('sin sus variables no existe', async () => {
    const res = await post('/sign-in/social', { provider: 'google', callbackURL: '/entrar' });
    expect(res.status).toBe(404);
  });

  it('con sus variables manda a Google y regresa a la dirección de la alumna', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id-de-prueba';
    process.env.GOOGLE_CLIENT_SECRET = 'secreto-de-prueba';
    auth = createAlumnaAuth(db);
    const res = await post('/sign-in/social', { provider: 'google', callbackURL: '/entrar' });
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    expect(url).toContain('accounts.google.com');
    expect(new URL(url).searchParams.get('redirect_uri')).toBe(`${BASE}${ALUMNA_AUTH_PATH}/callback/google`);
  });
});

describe('código fijo para las pruebas de navegador', () => {
  it('fuera de producción, el código es el de ALUMNA_CODIGO_FIJO', async () => {
    process.env.ALUMNA_CODIGO_FIJO = '482917';
    auth = createAlumnaAuth(db);
    expect(await askCode('sofia@prueba.mx')).toBe('482917');
  });

  it('en producción se ignora', () => {
    expect(fixedCode({ NODE_ENV: 'production', ALUMNA_CODIGO_FIJO: '482917' })).toBeUndefined();
    expect(fixedCode({ NODE_ENV: 'test', ALUMNA_CODIGO_FIJO: 'abc' })).toBeUndefined();
    expect(fixedCode({ NODE_ENV: 'test', ALUMNA_CODIGO_FIJO: '482917' })).toBe('482917');
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/alumna-auth.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna-auth'».

- [ ] **Step 3: La instancia.** Crear `src/lib/alumna-auth.ts`:

```ts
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
            console.error('[correo] no salió el código para entrar de una alumna', err instanceof Error ? err.message : 'error desconocido');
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
```

- [ ] **Step 4: Correrla y verla pasar.**

Run: `P test tests/alumna-auth.test.ts`
Expected: PASS las 17. Sale el aviso de Better Auth sobre el secreto de desarrollo: es normal en pruebas (igual que en `tests/auth.test.ts`).

Si falla «si el correo no sale…» porque el mensaje del error trae el correo: revisar que el `console.error` solo escriba `err.message` del servicio de correo, no el objeto del mensaje.

- [ ] **Step 5: La ruta.** Crear `src/app/api/alumna/auth/[...all]/route.ts`:

```ts
import { toNextJsHandler } from 'better-auth/next-js';
import { getAlumnaAuth } from '@/lib/alumna-auth';

// Se arma en cada petición para no crear Better Auth al importar (ver getAlumnaAuth).
export const GET = (req: Request) => toNextJsHandler(getAlumnaAuth()).GET(req);
export const POST = (req: Request) => toNextJsHandler(getAlumnaAuth()).POST(req);
```

- [ ] **Step 6: El cliente.** Crear `src/lib/alumna-auth-client.ts`:

```ts
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/** Better Auth de la alumna en el navegador. Misma dirección de la página, otra ruta que la del equipo. */
export const alumnaAuthClient = createAuthClient({ basePath: '/api/alumna/auth', plugins: [emailOTPClient()] });
```

- [ ] **Step 7: Comprobar a mano que la ruta vive solo en su dirección.**

Run (en una terminal): `P dev`

Run (en otra, Git Bash):

```bash
curl -s -H "Host: reservas.localhost:3000" http://localhost:3000/api/alumna/auth/ok        # {"ok":true}
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/alumna/auth/ok          # 404
curl -s -X POST -H "Host: reservas.localhost:3000" -H "Origin: http://reservas.localhost:3000" -H "Content-Type: application/json" \
  -d '{"email":"sofia@prueba.mx","type":"sign-in"}' http://localhost:3000/api/alumna/auth/email-otp/send-verification-otp   # {"success":true}
```

Expected: lo de cada comentario, y en la terminal de `P dev` se escribe el correo con el código (con `EMAIL_PROVIDER=console`).

Detener `P dev`.

- [ ] **Step 8: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 9: Commit.**

```bash
git add src/lib/alumna-auth.ts src/lib/alumna-auth-client.ts "src/app/api/alumna/auth/[...all]/route.ts" tests/alumna-auth.test.ts
git commit -m "Alumnas: cuentas propias con código por correo y Google"
```

---

### Task 7: La alumna en el servidor: sus datos, su sesión y sus acciones

Aquí queda lo que usan todas las pantallas de la alumna: quién es (`getAlumna`), cómo se guardan sus datos (`saveProfile`) y el envoltorio de sus acciones (`runAlumnaAction`).

«Sus datos están completos» quiere decir: nombre, apellido, celular, fecha de nacimiento y términos aceptados. Sin eso no puede reservar (spec, sección 2).

**Files:**
- Create: `src/lib/alumna/legal.ts`
- Create: `src/lib/alumna/profile.ts`
- Create: `src/lib/alumna/student.ts`
- Create: `src/lib/alumna/session.ts`
- Create: `src/lib/alumna/action.ts`
- Create: `src/lib/alumna/safe-return.ts`
- Create: `src/lib/alumna/in-app.ts`
- Create: `src/app/alumna/_acciones/perfil.ts`
- Create: `src/app/alumna/_acciones/entrada.ts`
- Test: `tests/alumna-profile.test.ts`
- Test: `tests/alumna-entry.test.ts`

- [ ] **Step 1: Prueba de los datos, que falla.** Crear `tests/alumna-profile.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { isProfileComplete, saveProfile, splitName } from '@/lib/alumna/profile';
import { loadAlumna } from '@/lib/alumna/student';
import { createTestDb } from './helpers/db';

// 25 de noviembre, 10:30 PM en Cancún (UTC-5): en UTC ya es 26.
const NOW = new Date('2026-11-26T03:30:00Z');
const DATOS = { name: ' Sofía ', lastName: 'Martínez', phone: '998 214 5530', birthDate: '1995-03-14' };

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: '', email: 'sofia@prueba.mx', emailVerified: true });
});

const row = async () => (await db.select().from(student).where(eq(student.id, id)))[0];

describe('guardar sus datos', () => {
  it('los deja limpios, con el celular en un solo formato', async () => {
    await saveProfile(db, id, DATOS, NOW);
    expect(await row()).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', birthDate: '1995-03-14' });
  });

  it('la primera vez anota que aceptó los términos y desde cuándo es alumna, con el día de Cancún', async () => {
    await saveProfile(db, id, DATOS, NOW);
    const s = await row();
    expect(s.termsAcceptedAt?.toISOString()).toBe(NOW.toISOString());
    expect(s.termsVersion).toBe(TERMS_VERSION);
    expect(s.memberSince).toBe('2026-11-25');
  });

  it('guardar otra vez no mueve la fecha de los términos ni el «alumna desde»', async () => {
    await saveProfile(db, id, DATOS, NOW);
    await saveProfile(db, id, { ...DATOS, name: 'Sofi' }, new Date('2027-01-10T15:00:00Z'));
    const s = await row();
    expect(s.name).toBe('Sofi');
    expect(s.termsAcceptedAt?.toISOString()).toBe(NOW.toISOString());
    expect(s.memberSince).toBe('2026-11-25');
  });

  it.each([
    [{ ...DATOS, name: '  ' }, 'name', 'Escribe tu nombre.'],
    [{ ...DATOS, lastName: '' }, 'lastName', 'Escribe tu apellido.'],
    [{ ...DATOS, phone: '' }, 'phone', 'Escribe tu celular.'],
    [{ ...DATOS, phone: '998 21' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
    [{ ...DATOS, phone: 'mi celular' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
    [{ ...DATOS, birthDate: '' }, 'birthDate', 'Escribe tu fecha de nacimiento.'],
    [{ ...DATOS, birthDate: '1995-02-30' }, 'birthDate', 'Revisa tu fecha de nacimiento.'],
    [{ ...DATOS, birthDate: '2026-11-26' }, 'birthDate', 'Revisa tu fecha de nacimiento.'],
    [{ ...DATOS, birthDate: '1850-01-01' }, 'birthDate', 'Revisa tu fecha de nacimiento.'],
  ])('rechaza %j y dice en qué campo', async (datos, field, message) => {
    await expect(saveProfile(db, id, datos, NOW)).rejects.toMatchObject({ field, message });
    expect((await row()).termsAcceptedAt).toBeNull();
  });

  it('si la cuenta no existe, lo dice sin tecnicismos', async () => {
    await expect(saveProfile(db, 'no-existe', DATOS, NOW)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });
});

describe('¿ya completó sus datos?', () => {
  it('solo con nombre, apellido, celular, nacimiento y términos', async () => {
    expect(isProfileComplete(await row())).toBe(false);
    await saveProfile(db, id, DATOS, NOW);
    expect(isProfileComplete(await row())).toBe(true);
    await db.update(student).set({ phone: null }).where(eq(student.id, id));
    expect(isProfileComplete(await row())).toBe(false);
  });
});

describe('repartir el nombre que llega de Google', () => {
  it.each([
    ['Sofía Martínez López', { name: 'Sofía', lastName: 'Martínez López' }],
    ['  Sofía  ', { name: 'Sofía', lastName: '' }],
    ['', { name: '', lastName: '' }],
  ])('%j', (full, parts) => {
    expect(splitName(full)).toEqual(parts);
  });
});

describe('leer a la alumna', () => {
  it('trae sus datos y si ya los completó', async () => {
    expect(await loadAlumna(db, id)).toMatchObject({ id, email: 'sofia@prueba.mx', name: '', profileComplete: false, healthAskedAt: null });
    await saveProfile(db, id, DATOS, NOW);
    expect(await loadAlumna(db, id)).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', memberSince: '2026-11-25', profileComplete: true });
  });

  it('una cuenta desactivada o que no existe no es nadie', async () => {
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    expect(await loadAlumna(db, id)).toBeNull();
    expect(await loadAlumna(db, 'no-existe')).toBeNull();
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/alumna-profile.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/legal'».

- [ ] **Step 3: Versiones y ligas legales.** Crear `src/lib/alumna/legal.ts`:

```ts
import { SITE_URL } from '@/lib/site-url';

const web = SITE_URL.replace(/\/$/, '');

/** La versión de Términos y Privacidad que acepta la alumna al completar sus datos. Se cambia cuando cambien los textos. */
export const TERMS_VERSION = '2026-11';
/** Los textos están en la web del estudio. El 2f los trae a una página propia de la app. */
export const TERMS_URL = `${web}/terminos`;
export const PRIVACY_URL = `${web}/privacidad`;

/** El permiso para guardar lo de salud: su texto y su versión. Si el texto cambia, cambia la versión y se vuelve a pedir. */
export const HEALTH_CONSENT_VERSION = '2026-11';
export const HEALTH_CONSENT_TEXT = 'Acepto que LÜMA guarde estos datos de salud para cuidar mi clase. Puedo borrarlos cuando quiera.';
```

- [ ] **Step 4: Sus datos.** Crear `src/lib/alumna/profile.ts`:

```ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

const text = (empty: string) => z.string({ error: 'Revisa los datos.' }).trim().min(1, empty).max(60, 'Es muy largo. Usa hasta 60 letras.');

export const profileSchema = z.object({
  name: text('Escribe tu nombre.'),
  lastName: text('Escribe tu apellido.'),
  phone: z
    .string({ error: 'Revisa los datos.' })
    .trim()
    .min(1, 'Escribe tu celular.')
    .transform((v, ctx) => {
      const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
      if (!phone) {
        ctx.addIssue({ code: 'custom', message: 'Revisa tu celular: le faltan o le sobran números.' });
        return z.NEVER;
      }
      return phone.display;
    }),
  /** "1995-03-14". Que sea un día de verdad se revisa al guardar, con la fecha de hoy. */
  birthDate: z.string({ error: 'Revisa los datos.' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe tu fecha de nacimiento.'),
});

export type ProfileInput = z.input<typeof profileSchema>;

function isRealDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Guarda los datos de «¿Cómo te llamas?». La primera vez anota también que aceptó Términos y Privacidad
 * (cuándo y qué versión) y desde cuándo es alumna.
 */
export async function saveProfile(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(profileSchema, raw);
  const today = studioDate(now);
  if (!isRealDate(input.birthDate) || input.birthDate > today || input.birthDate < '1900-01-01') {
    throw new UserFacingError('Revisa tu fecha de nacimiento.', 'birthDate');
  }
  const [current] = await db.select({ termsAcceptedAt: student.termsAcceptedAt, memberSince: student.memberSince }).from(student).where(eq(student.id, studentId));
  if (!current) throw new UserFacingError('No encontramos tu cuenta. Entra de nuevo.');
  await db
    .update(student)
    .set({
      ...input,
      // Los términos se aceptan una vez. Cambiar un dato después no mueve esa fecha.
      ...(current.termsAcceptedAt ? {} : { termsAcceptedAt: now, termsVersion: TERMS_VERSION }),
      memberSince: current.memberSince ?? today,
      updatedAt: now,
    })
    .where(eq(student.id, studentId));
}

type ProfileFields = Pick<typeof student.$inferSelect, 'name' | 'lastName' | 'phone' | 'birthDate' | 'termsAcceptedAt'>;

/** Sin sus datos completos y los términos aceptados no puede usar la app: se le pide «¿Cómo te llamas?». */
export function isProfileComplete(s: ProfileFields): boolean {
  return !!s.name.trim() && !!s.lastName.trim() && !!s.phone && !!s.birthDate && !!s.termsAcceptedAt;
}

/** Google da el nombre completo: la primera palabra va a «Nombre» y el resto a «Apellido», para que ella lo corrija. */
export function splitName(full: string): { name: string; lastName: string } {
  const [name = '', ...rest] = full.trim().split(/\s+/).filter(Boolean);
  return { name, lastName: rest.join(' ') };
}
```

- [ ] **Step 5: Leer a la alumna.** Crear `src/lib/alumna/student.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { isProfileComplete } from '@/lib/alumna/profile';

export type Alumna = {
  id: string;
  /** Su nombre de pila. Vacío mientras no complete sus datos. */
  name: string;
  lastName: string;
  email: string;
  phone: string | null;
  /** "1995-03-14" */
  birthDate: string | null;
  /** Día de Cancún en que completó sus datos. */
  memberSince: string | null;
  /** Cuándo se le pidió lo de salud; vacío si aún no. */
  healthAskedAt: Date | null;
  profileComplete: boolean;
};

/**
 * La alumna, leída de la base. Sin fila o con la cuenta desactivada no es nadie: Better Auth deja viva la
 * sesión de una cuenta desactivada, así que se revisa aquí en cada petición.
 */
export async function loadAlumna(db: DbOrTx, id: string): Promise<Alumna | null> {
  const [row] = await db.select().from(student).where(eq(student.id, id));
  if (!row || !row.active) return null;
  return {
    id: row.id,
    name: row.name,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    birthDate: row.birthDate,
    memberSince: row.memberSince,
    healthAskedAt: row.healthAskedAt,
    profileComplete: isProfileComplete(row),
  };
}
```

- [ ] **Step 6: Correrla y verla pasar.**

Run: `P test tests/alumna-profile.test.ts`
Expected: PASS.

- [ ] **Step 7: Prueba de «a dónde regresar» y del navegador de Instagram, que falla.** Crear `tests/alumna-entry.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { inAppBrowser } from '@/lib/alumna/in-app';
import { safeReturn } from '@/lib/alumna/safe-return';

describe('a dónde regresar al terminar de entrar', () => {
  it.each(['/clase/8f0c2a', '/mis-clases', '/paquetes?ver=12', '/'])('acepta %s', (path) => {
    expect(safeReturn(path)).toBe(path);
  });

  it.each([undefined, null, '', 'clase/1', '//otro.mx', 'https://otro.mx', '/\\otro.mx', '/ir?a=https://otro.mx', '/entrar', '/entrar?volver=/', '/api/alumna/auth/ok', '/alumna/entrar', '/panel', '/_next/x'])(
    '%j lleva al horario',
    (path) => {
      expect(safeReturn(path)).toBe('/');
    },
  );
});

describe('dentro de Instagram o Facebook', () => {
  it('reconoce el navegador de Instagram', () => {
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 18_1; es_MX)')).toBe('instagram');
  });

  it('reconoce el de Facebook', () => {
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]')).toBe('facebook');
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/489.0.0;]')).toBe('facebook');
  });

  it('Safari y Chrome no lo son', () => {
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBeNull();
    expect(inAppBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36')).toBeNull();
    expect(inAppBrowser('')).toBeNull();
  });
});
```

Run: `P test tests/alumna-entry.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/in-app'».

- [ ] **Step 8: Implementar las dos.** Crear `src/lib/alumna/safe-return.ts`:

```ts
/** Lo que no es una pantalla de la app a la que tenga sentido regresar. */
const CLOSED = ['/entrar', '/api', '/alumna', '/panel', '/_next'];

/**
 * A dónde regresar al terminar de entrar (`/entrar?volver=/clase/…`). Solo rutas de la propia app:
 * nada que mande a otro sitio. Lo demás lleva al horario.
 */
export function safeReturn(volver: string | undefined | null): string {
  if (!volver || !volver.startsWith('/') || volver.startsWith('//')) return '/';
  if (volver.includes('\\') || volver.includes('://')) return '/';
  const path = volver.split(/[?#]/)[0];
  if (CLOSED.some((c) => path === c || path.startsWith(`${c}/`))) return '/';
  return volver;
}
```

Crear `src/lib/alumna/in-app.ts`:

```ts
export type InApp = 'instagram' | 'facebook' | null;

/**
 * ¿La app se abrió dentro de Instagram o de Facebook? Su navegador bloquea «Continuar con Google»:
 * ahí solo se ofrece el código, con el aviso de abrirla en el navegador.
 */
export function inAppBrowser(userAgent: string): InApp {
  if (/Instagram/i.test(userAgent)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB|FB4A|FBIOS/.test(userAgent)) return 'facebook';
  return null;
}
```

Run: `P test tests/alumna-entry.test.ts`
Expected: PASS.

- [ ] **Step 9: La sesión.** Crear `src/lib/alumna/session.ts`:

```ts
import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { alumnaAuth } from '@/lib/alumna-auth';
import { loadAlumna, type Alumna } from '@/lib/alumna/student';

export type { Alumna };

/** La alumna de la sesión, leída de la base en cada petición. Sin sesión o con la cuenta desactivada, null. */
export const getAlumna = cache(async (): Promise<Alumna | null> => {
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  const s = await alumnaAuth.api.getSession({ headers: h });
  return s ? loadAlumna(db, s.user.id) : null;
});

/** Para las pantallas que piden cuenta. Sin sesión, o si aún no completa sus datos, va a Entrar. */
export async function requireAlumna(): Promise<Alumna> {
  const alumna = await getAlumna();
  if (!alumna || !alumna.profileComplete) redirect('/entrar');
  return alumna;
}
```

- [ ] **Step 10: El envoltorio de las acciones.** Crear `src/lib/alumna/action.ts`:

```ts
import 'server-only';
import type { ActionResult } from '@/lib/action-result';
import { getAlumna } from '@/lib/alumna/session';
import type { Alumna } from '@/lib/alumna/student';
import { CONCURRENT_CHANGE, UserFacingError, isConcurrencyFailure } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';

export const SESSION_CLOSED = 'Tu sesión se cerró. Entra de nuevo.';

type Options = {
  /** También para una alumna que aún no completa sus datos (la acción que los guarda). */
  allowIncomplete?: boolean;
  /** Lleva datos de salud: si falla, al registro del servidor solo va el tipo de error, nunca lo escrito. */
  sensitive?: boolean;
};

/**
 * Envuelve cada acción de servidor de la alumna: lee quién es de su sesión (nunca de lo que manda el
 * navegador) y traduce los errores a palabras simples.
 */
export async function runAlumnaAction<T>(fn: (alumna: Alumna) => Promise<T>, opts: Options = {}): Promise<ActionResult<T>> {
  const alumna = await getAlumna();
  if (!alumna) return { ok: false, message: SESSION_CLOSED };
  if (!alumna.profileComplete && !opts.allowIncomplete) return { ok: false, message: 'Primero completa tus datos.' };
  try {
    return { ok: true, data: await fn(alumna) };
  } catch (err) {
    if (err instanceof UserFacingError) return { ok: false, message: err.message, field: err.field };
    if (isConcurrencyFailure(err)) return { ok: false, message: CONCURRENT_CHANGE };
    // Un error de la base puede traer dentro lo que se iba a guardar.
    if (opts.sensitive) console.error('[alumna] falló una acción con datos de salud:', err instanceof Error ? err.name : 'error');
    else console.error(err);
    return { ok: false, message: GENERIC_ERROR };
  }
}
```

- [ ] **Step 11: Las dos acciones de la entrada.** Crear `src/app/alumna/_acciones/perfil.ts`:

```ts
'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { saveProfile } from '@/lib/alumna/profile';

/** «¿Cómo te llamas?»: guarda sus datos y, la primera vez, que aceptó Términos y Privacidad. */
export async function saveProfileAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveProfile(db, alumna.id, raw, new Date());
      return undefined;
    },
    { allowIncomplete: true },
  );
}
```

Crear `src/app/alumna/_acciones/entrada.ts`:

```ts
'use server';

import { getAlumna } from '@/lib/alumna/session';

export type EntryState = { complete: boolean; name: string; lastName: string } | null;

/** Después de escribir el código: ¿ya tiene sus datos o sigue «¿Cómo te llamas?»? Sin sesión, null. */
export async function entryStateAction(): Promise<EntryState> {
  const alumna = await getAlumna();
  return alumna ? { complete: alumna.profileComplete, name: alumna.name, lastName: alumna.lastName } : null;
}
```

- [ ] **Step 12: Revisar.**

Run: `P test tests/alumna-profile.test.ts tests/alumna-entry.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 13: Commit.**

```bash
git add src/lib/alumna/legal.ts src/lib/alumna/profile.ts src/lib/alumna/student.ts src/lib/alumna/session.ts src/lib/alumna/action.ts src/lib/alumna/safe-return.ts src/lib/alumna/in-app.ts src/app/alumna/_acciones/perfil.ts src/app/alumna/_acciones/entrada.ts tests/alumna-profile.test.ts tests/alumna-entry.test.ts
git commit -m "Alumnas: sus datos, los términos aceptados y su sesión en el servidor"
```

---

### Task 8: Lo de salud, con su permiso

Reglas (spec, sección 2 y 3):

- Para guardar hay que marcar el permiso. Se guarda cuándo lo dio y con qué versión del texto.
- Se puede saltar. Llenarla o saltarla deja anotado que ya se le pidió, y no se le vuelve a pedir.
- Nada de esto va a la bitácora ni al registro del servidor.

«Borrar mis datos de salud» (retirar el permiso) lo trae el 2f con su pantalla; la columna `consent_withdrawn_at` ya existe y `getHealth` ya la respeta.

**Files:**
- Create: `src/lib/alumna/health.ts`
- Create: `src/app/alumna/_acciones/salud.ts`
- Test: `tests/alumna-health.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-health.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { getHealth, needsHealthPrompt, saveHealth, skipHealth } from '@/lib/alumna/health';
import { HEALTH_CONSENT_VERSION } from '@/lib/alumna/legal';
import { loadAlumna } from '@/lib/alumna/student';
import { createTestDb } from './helpers/db';

const NOW = new Date('2026-11-25T15:00:00Z');
const LATER = new Date('2026-12-02T15:00:00Z');
const SALUD = { injury: ' Rodilla derecha operada en 2024 ', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '998 310 2244', consent: true };

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

const row = async () => (await db.select().from(studentHealth).where(eq(studentHealth.studentId, id)))[0];
const asked = async () => (await db.select({ at: student.healthAskedAt }).from(student).where(eq(student.id, id)))[0].at;

describe('guardar lo de salud', () => {
  it('con el permiso marcado, guarda los datos y el permiso con su fecha y versión', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await row()).toMatchObject({ injury: 'Rodilla derecha operada en 2024', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
    expect((await row()).consentAt?.toISOString()).toBe(NOW.toISOString());
    expect(await getHealth(db, id)).toMatchObject({ injury: 'Rodilla derecha operada en 2024', consentAt: NOW });
  });

  it('sin marcar el permiso no guarda nada', async () => {
    await expect(saveHealth(db, id, { ...SALUD, consent: false }, NOW)).rejects.toMatchObject({ field: 'consent', message: 'Marca la casilla para guardar tus datos de salud.' });
    expect(await row()).toBeUndefined();
    expect(await asked()).toBeNull();
  });

  it('deja anotado que ya se le pidió, y no se le vuelve a pedir', async () => {
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(true);
    await saveHealth(db, id, SALUD, NOW);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(false);
  });

  it('actualizarla después cambia los datos y conserva la fecha del permiso', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await saveHealth(db, id, { ...SALUD, injury: '', pregnant: true }, LATER);
    const h = await row();
    expect(h).toMatchObject({ injury: '', pregnant: true });
    expect(h.consentAt?.toISOString()).toBe(NOW.toISOString());
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });

  it('el contacto de emergencia puede ir vacío, pero no con un celular a medias', async () => {
    await saveHealth(db, id, { ...SALUD, emergencyName: '', emergencyPhone: '' }, NOW);
    expect(await row()).toMatchObject({ emergencyName: '', emergencyPhone: '' });
    await expect(saveHealth(db, id, { ...SALUD, emergencyPhone: '998 31' }, LATER)).rejects.toMatchObject({ field: 'emergencyPhone' });
  });

  it('si retiró el permiso, guardar de nuevo lo da otra vez con fecha nueva', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.update(studentHealth).set({ consentWithdrawnAt: new Date('2026-11-30T15:00:00Z') }).where(eq(studentHealth.studentId, id));
    expect((await getHealth(db, id))?.consentAt).toBeNull();
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
    expect(h.consentWithdrawnAt).toBeNull();
  });
});

describe('saltar lo de salud', () => {
  it('no guarda nada y no se le vuelve a pedir', async () => {
    await skipHealth(db, id, NOW);
    expect(await row()).toBeUndefined();
    expect(await getHealth(db, id)).toBeNull();
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });

  it('saltarla dos veces conserva la primera fecha', async () => {
    await skipHealth(db, id, NOW);
    await skipHealth(db, id, LATER);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });
});
```

- [ ] **Step 2: Correrla y verla fallar.**

Run: `P test tests/alumna-health.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/health'».

- [ ] **Step 3: Implementar.** Crear `src/lib/alumna/health.ts`:

```ts
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { HEALTH_CONSENT_VERSION } from '@/lib/alumna/legal';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

/*
 * Lo de salud de la alumna. Solo lo lee ella. Nada de aquí se escribe en la bitácora ni en el registro
 * del servidor: ningún console.* con estos datos, tampoco dentro de un error.
 */

export const healthSchema = z.object({
  injury: z.string({ error: 'Revisa los datos.' }).trim().max(500, 'Es muy largo. Usa hasta 500 letras.'),
  /** null = no contestó. */
  pregnant: z.boolean({ error: 'Revisa los datos.' }).nullable(),
  emergencyName: z.string({ error: 'Revisa los datos.' }).trim().max(80, 'Es muy largo. Usa hasta 80 letras.'),
  emergencyPhone: z
    .string({ error: 'Revisa los datos.' })
    .trim()
    .transform((v, ctx) => {
      if (!v) return '';
      const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
      if (!phone) {
        ctx.addIssue({ code: 'custom', message: 'Revisa el celular de tu contacto: le faltan o le sobran números.' });
        return z.NEVER;
      }
      return phone.display;
    }),
  /** El permiso: sin marcarlo no se guarda nada. */
  consent: z.literal(true, { error: 'Marca la casilla para guardar tus datos de salud.' }),
});

export type HealthInput = z.input<typeof healthSchema>;

export type Health = {
  injury: string;
  pregnant: boolean | null;
  emergencyName: string;
  emergencyPhone: string;
  /** Cuándo dio el permiso que sigue en pie. Vacío si lo retiró. */
  consentAt: Date | null;
};

export async function getHealth(db: DbOrTx, studentId: string): Promise<Health | null> {
  const [row] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, studentId));
  if (!row) return null;
  return {
    injury: row.injury,
    pregnant: row.pregnant,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    consentAt: row.consentWithdrawnAt ? null : row.consentAt,
  };
}

/** Ya se le pidió (la llenó o la saltó): no se le vuelve a pedir. */
async function markAsked(db: DbOrTx, studentId: string, now: Date) {
  await db
    .update(student)
    .set({ healthAskedAt: now, updatedAt: now })
    .where(and(eq(student.id, studentId), isNull(student.healthAskedAt)));
}

/** Guarda lo de salud. Exige el permiso; si ya lo había dado con esta versión del texto, conserva su fecha. */
export async function saveHealth(db: Db, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(healthSchema, raw);
  const data = { injury: input.injury, pregnant: input.pregnant, emergencyName: input.emergencyName, emergencyPhone: input.emergencyPhone };
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(studentHealth).where(eq(studentHealth.studentId, studentId)).for('update');
    if (!current) {
      await tx.insert(studentHealth).values({ studentId, ...data, consentAt: now, consentVersion: HEALTH_CONSENT_VERSION });
    } else {
      const standing = !!current.consentAt && !current.consentWithdrawnAt && current.consentVersion === HEALTH_CONSENT_VERSION;
      await tx
        .update(studentHealth)
        .set({ ...data, ...(standing ? {} : { consentAt: now, consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null }), updatedAt: now })
        .where(eq(studentHealth.studentId, studentId));
    }
    await markAsked(tx, studentId, now);
  });
}

/** «Si prefieres, díselo a tu coach al llegar»: no guarda nada. */
export async function skipHealth(db: DbOrTx, studentId: string, now: Date): Promise<void> {
  await markAsked(db, studentId, now);
}

/** ¿Hay que pedirle lo de salud? Una sola vez, antes de confirmar su primera reserva (lo usa el 2c). */
export const needsHealthPrompt = (alumna: { healthAskedAt: Date | null }): boolean => alumna.healthAskedAt === null;
```

- [ ] **Step 4: Correrla y verla pasar.**

Run: `P test tests/alumna-health.test.ts`
Expected: PASS.

- [ ] **Step 5: Las acciones.** Crear `src/app/alumna/_acciones/salud.ts`:

```ts
'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { saveHealth, skipHealth } from '@/lib/alumna/health';

/** «Cuéntanos de tu salud» › Guardar. `sensitive`: si falla, lo escrito no llega al registro del servidor. */
export async function saveHealthAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveHealth(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}

/** Cerró la hoja sin llenarla: no se le vuelve a pedir. */
export async function skipHealthAction(): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await skipHealth(db, alumna.id, new Date());
    return undefined;
  });
}
```

- [ ] **Step 6: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

Run: `grep -rn "console\." src/lib/alumna/health.ts src/app/alumna/_acciones/salud.ts`
Expected: ninguna línea.

- [ ] **Step 7: Commit.**

```bash
git add src/lib/alumna/health.ts src/app/alumna/_acciones/salud.ts tests/alumna-health.test.ts
git commit -m "Alumnas: lo de salud, con permiso fechado y sin dejar rastro en el registro"
```

---

### Task 9: Las piezas de pantalla de la alumna

Leer antes, en `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/`, `generate-metadata.md` (títulos con `template`) y `generate-viewport.md` (`themeColor` y `viewportFit`).

La app de la alumna usa los colores y las letras del panel (`src/app/globals.css`): en el celular el prototipo trae los mismos valores. Lo que cambia:

- **Los botones van en tierra** (`--em`), no en carbón como los del panel. Por eso tiene su propio botón (`AButton`). El carbón se queda donde lo trae el prototipo (lectura 17).
- **En computadora las esquinas son más rectas** (prototipo de computadora: 6 px en botones y campos, 12 en ventanas). Se logra cambiando `--r-s`, `--r-m`, `--r-l` y `--r-xl` desde 1024 px, así los campos del panel (`Input`, `Textarea`, `PhoneField`) se adaptan solos.
- Las variables van en `:root:has([data-alumna])` y no en `[data-alumna]`, porque las hojas y ventanas se pintan fuera de ese elemento.

Las hojas: en celular suben desde abajo; desde 1024 px son una ventana al centro (prototipo: `.hoja` en `cel2\p3.js` y `.dlg` en `app\index.html`).

Estas piezas no llevan prueba propia: las prueban las pantallas que las usan (tareas 11 a 13).

**Files:**
- Create: `src/app/alumna/alumna.css`
- Create: `src/app/alumna/layout.tsx`
- Create: `src/components/alumna/use-desktop.ts`
- Create: `src/components/alumna/logo.tsx`
- Create: `src/components/alumna/button.tsx`
- Create: `src/components/alumna/field.tsx`
- Create: `src/components/alumna/sheet.tsx`
- Create: `src/components/alumna/code-input.tsx`
- Create: `scripts/fotos-alumna.ts`
- Create: `public/reservas/bienvenida.webp`, `public/reservas/estudio-arcos.webp` (los genera el script)

- [ ] **Step 1: Los estilos.** Crear `src/app/alumna/alumna.css`:

```css
/*
 * La app de la alumna. Colores, letras y movimientos son los del panel (globals.css); aquí va solo lo suyo.
 * Las variables van en :root (con :has) y no en [data-alumna]: las hojas y ventanas se pintan fuera de él.
 */
:root:has([data-alumna]) {
  /* El fondo detrás de la hoja, en computadora. */
  --a-mesa: #e9dfcc;
  /* La palabra resaltada sobre una foto. */
  --a-ambar: #f1c48c;
  /* Lo que ocupa abajo la barra del celular (ver components/alumna/dock.tsx): el contenido deja ese espacio. */
  --a-bottom: 0px;
}

@media (width < 64rem) {
  :root:has([data-alumna-shell]) {
    --a-bottom: calc(5.25rem + env(safe-area-inset-bottom));
    /* Los avisos (sonner) flotan arriba de la barra: usan la misma variable que el panel. */
    --bottom-h: calc(4.875rem + env(safe-area-inset-bottom));
  }
}

/* Computadora: esquinas más rectas que en el celular (prototipo de computadora). */
@media (width >= 64rem) {
  :root:has([data-alumna]) {
    --r-s: 3px;
    --r-m: 6px;
    --r-l: 10px;
    --r-xl: 12px;
  }
}

/* Una casilla del código al llenarse. */
@keyframes a-ya {
  from {
    transform: scale(0.86);
  }
}
.a-ya {
  animation: a-ya 0.4s var(--e-spring);
}

@media (prefers-reduced-motion: reduce) {
  .a-ya {
    animation: none;
  }
}
```

- [ ] **Step 2: El layout.** Crear `src/app/alumna/layout.tsx`:

```tsx
import type { Metadata, Viewport } from 'next';
import { HydrationMarker } from '@/components/shell/hydration-marker';
import './alumna.css';

// Todo lo de src/app/alumna se sirve por la dirección de la alumna, sin este prefijo (src/proxy.ts).
export const metadata: Metadata = {
  title: { default: 'LÜMA Pilates', template: '%s · LÜMA Pilates' },
  description: 'Reserva tu clase de Pilates Reformer en Cancún.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f9f3e8' };

export default function AlumnaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-alumna className="min-h-dvh">
      {children}
      {/* Las pruebas de navegador esperan esta marca antes de tocar algo (tests/e2e/helpers.ts). */}
      <HydrationMarker />
    </div>
  );
}
```

- [ ] **Step 3: Saber si es computadora.** Crear `src/components/alumna/use-desktop.ts`:

```ts
'use client';

import { useSyncExternalStore } from 'react';
import { DESKTOP_MQ } from '@/lib/breakpoints';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/**
 * ¿La ventana mide 1024 px o más? Decide el ancho de la ventana, no el aparato. Vale null en el servidor
 * y antes de hidratar: lo que dependa de esto (abrir una hoja o una ventana) espera a saberlo.
 */
export function useDesktop(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_MQ).matches,
    () => null,
  );
}
```

- [ ] **Step 4: El logotipo.** Crear `src/components/alumna/logo.tsx`:

```tsx
import { cn } from '@/lib/utils';

const MASK = 'url(/entrar/logo-luma.svg) center / contain no-repeat';

/**
 * El logotipo, del color del texto de donde se ponga (el archivo es carbón; aquí se usa como máscara,
 * así sale marfil sobre la foto de la bienvenida). La altura se da con `className` (h-[18px], h-5…).
 */
export function Logo({ className }: { className?: string }) {
  return <span role="img" aria-label="LÜMA" className={cn('inline-block aspect-[685/298] h-[18px] shrink-0 bg-current', className)} style={{ mask: MASK, WebkitMask: MASK }} />;
}
```

- [ ] **Step 5: El botón.** Crear `src/components/alumna/button.tsx`:

```tsx
import { cva, type VariantProps } from 'class-variance-authority';
import { Spinner } from '@/components/publish/spinner';
import { cn } from '@/lib/utils';

/**
 * El botón de la app de la alumna. Lo principal va en tierra; en celular es una píldora y en computadora,
 * recto (prototipos: `.btn` de cel2\p3.js con el ajuste de c9.js, y `.btn` de app\index.html).
 * `aButton(...)` da las mismas clases para un <Link>.
 */
export const aButton = cva(
  [
    'relative inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-medium tracking-[.01em] whitespace-nowrap no-underline outline-none select-none',
    'transition-[transform,background-color,color,box-shadow] duration-(--t-press) ease-out-soft active:scale-[.97]',
    'focus-visible:ring-2 focus-visible:ring-em focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:cursor-not-allowed disabled:active:scale-100 disabled:not-aria-busy:opacity-45 aria-busy:cursor-progress',
    'motion-reduce:transition-none motion-reduce:active:scale-100',
    'lg:rounded-(--r-m) lg:font-semibold',
    '[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        /** Lo principal: tierra con letra clara. */
        primary: 'bg-em text-surface not-disabled:hover:bg-accent-foreground',
        /** Secundario: contorno de tinta; se invierte bajo el cursor. */
        outline: 'bg-transparent text-ink shadow-[inset_0_0_0_1.5px_var(--ink)] not-disabled:hover:bg-ink not-disabled:hover:text-background',
        /** Suave: tinte claro sin borde («Entrar» en la vitrina del celular). */
        soft: 'bg-tint text-ink not-disabled:hover:bg-sunk',
        /** «Continuar con Google». */
        social: 'bg-surface text-ink shadow-[inset_0_0_0_1px_var(--field)] not-disabled:hover:shadow-[inset_0_0_0_1.5px_var(--ink)] lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        /** Sobre foto: claro. */
        light: 'bg-surface text-ink',
        /** Sobre foto: vidrio. */
        glass: 'bg-[rgba(255,253,248,.16)] text-surface shadow-[inset_0_0_0_1px_rgba(255,253,248,.5)] backdrop-blur-[10px] focus-visible:ring-surface focus-visible:ring-offset-0',
        /** Botón de texto. */
        quiet: 'bg-transparent text-em not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground',
      },
      size: {
        sm: 'min-h-11 px-[18px] lg:px-[18px] lg:text-[15px]',
        md: '',
        lg: 'min-h-14 px-[30px] text-[17px] lg:min-h-[52px] lg:px-5 lg:text-base',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type Props = React.ComponentProps<'button'> & VariantProps<typeof aButton> & { loading?: boolean };

export function AButton({ className, variant, size, block, loading = false, disabled, type = 'button', children, ...props }: Props) {
  return (
    <button type={type} className={cn(aButton({ variant, size, block }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading ? <Spinner className="size-5 border-2 border-current/30 border-t-current" /> : null}
      {children}
    </button>
  );
}
```

- [ ] **Step 6: El campo.** Crear `src/components/alumna/field.tsx`:

```tsx
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Medidas de un campo en la app de la alumna: 52 px y letra de 17 en celular; 50 px y 16 en computadora. */
export const A_FIELD = 'h-[52px] text-[17px] lg:h-[50px] lg:text-base';

type Props = Omit<React.ComponentProps<'input'>, 'id'> & { id: string; label: string; hint?: string; error?: string };

/** Etiqueta, campo y, si lo hay, su error debajo (lo anuncia el lector de pantalla). */
export function AField({ id, label, hint, error, className, ...input }: Props) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn(A_FIELD, className)} {...input} />
      {hint ? (
        <p id={`${id}-hint`} className="text-[15px] text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[15px] font-medium text-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 7: La hoja (celular) o ventana (computadora).** Crear `src/components/alumna/sheet.tsx`:

```tsx
'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { sheetDragOffset, shouldCloseOnDrag } from '@/components/kit/sheet-drag';
import { cn } from '@/lib/utils';

type SheetContext = { closable: boolean; heading: RefObject<HTMLHeadingElement | null> };
const Context = createContext<SheetContext | null>(null);

function useSheet(): SheetContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('Esta pieza va dentro de <ASheet>');
  return ctx;
}

export type ASheetProps = {
  open: boolean;
  /** Al pedir cerrarla (la ✕, Esc, tocar fuera o arrastrarla hacia abajo). Sin esto no se cierra: hay que elegir algo. */
  onClose?: () => void;
  /** Una columna a la izquierda, solo en computadora (la foto de «¿Qué quieres hacer?»). */
  aside?: ReactNode;
  /** <ASheetHeader>, <ASheetBody> y, si lleva botones fijos, <ASheetFooter>. */
  children: ReactNode;
  className?: string;
};

/**
 * Una hoja en el celular (sube desde abajo, con manija) y una ventana al centro en computadora.
 * El contenido puede cambiar de un paso a otro sin que se cierre: cada paso pone su encabezado.
 */
export function ASheet({ open, onClose, aside, children, className }: ASheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Dónde se tocó la manija (null si no se está arrastrando). En una ref: soltar y perder la captura llegan seguidos.
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState<{ y: number; dragging: boolean; dismissed: boolean } | null>(null);
  const closable = !!onClose;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!closable || !e.isPrimary || e.button !== 0) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ y: 0, dragging: true, dismissed: false });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    setDrag({ y: sheetDragOffset(e.clientY - start.current), dragging: true, dismissed: false });
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    const delta = e.clientY - start.current;
    start.current = null;
    if (e.type === 'pointerup' && shouldCloseOnDrag(delta)) {
      setDrag({ y: sheetDragOffset(delta), dragging: false, dismissed: true });
      onClose?.();
    } else {
      setDrag(null);
    }
  };
  const dragStyle = drag?.dismissed ? { translate: '0 105%' } : drag?.y ? { translate: `0 ${drag.y}px` } : undefined;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      onOpenChangeComplete={(o) => {
        if (!o) {
          start.current = null;
          setDrag(null);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-[rgba(30,22,16,.44)] transition-opacity duration-(--t-base) data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={heading}
          data-dragging={drag?.dragging ? '' : undefined}
          style={dragStyle}
          className={cn(
            // Celular: hoja pegada abajo.
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-background text-ink shadow-lift outline-none',
            'transition-[translate,opacity] duration-(--t-sheet) ease-spring data-dragging:transition-none motion-reduce:transition-none',
            'data-ending-style:translate-y-[105%] data-starting-style:translate-y-[105%]',
            // Computadora: ventana al centro.
            'lg:inset-x-auto lg:top-1/2 lg:bottom-auto lg:left-1/2 lg:max-h-[calc(100dvh-48px)] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:flex-row lg:rounded-xl lg:shadow-[0_40px_80px_-30px_rgba(30,22,16,.7)]',
            'lg:duration-(--t-base) lg:ease-out-soft lg:data-ending-style:translate-y-[calc(-50%+16px)] lg:data-ending-style:opacity-0 lg:data-starting-style:translate-y-[calc(-50%+16px)] lg:data-starting-style:opacity-0',
            aside ? 'lg:w-[min(calc(100vw-48px),600px)]' : 'lg:w-[min(calc(100vw-48px),500px)]',
            className,
          )}
        >
          {aside ? <div className="relative hidden w-[210px] shrink-0 bg-frame lg:block">{aside}</div> : null}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* Manija para arrastrar hacia abajo (solo celular). La ✕ hace lo mismo para quien no arrastra. */}
            <div
              aria-hidden
              className={cn('flex h-[22px] shrink-0 touch-none items-center justify-center lg:hidden', closable && 'cursor-grab')}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd}
              onPointerCancel={onPointerEnd}
              onLostPointerCapture={onPointerEnd}
            >
              <span className="h-[5px] w-10 rounded-full bg-(--field) opacity-60" />
            </div>
            <Context.Provider value={{ closable, heading }}>{children}</Context.Provider>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Antetítulo chico, título en serif (la palabra resaltada va en <em className="hl">) y la ✕ si se puede cerrar. */
export function ASheetHeader({ eyebrow, title }: { eyebrow?: ReactNode; title: ReactNode }) {
  const { closable, heading } = useSheet();
  // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo.
  useEffect(() => {
    heading.current?.focus();
  }, [heading]);
  return (
    <div className="flex shrink-0 items-start gap-3 px-5 pt-1 pb-3 lg:px-[30px] lg:pt-7 lg:pb-2">
      <div className="min-w-0 flex-1 pt-1">
        {eyebrow ? <p className="mb-1.5 text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase lg:text-xs lg:font-semibold lg:tracking-[.12em]">{eyebrow}</p> : null}
        <Dialog.Title ref={heading} tabIndex={-1} className="font-heading text-[28px] leading-[1.1] outline-none lg:text-[29px]">
          {title}
        </Dialog.Title>
      </div>
      {closable ? (
        <Dialog.Close aria-label="Cerrar" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink outline-none hover:bg-frame focus-visible:ring-2 focus-visible:ring-em">
          <X className="size-5" aria-hidden />
        </Dialog.Close>
      ) : null}
    </div>
  );
}

/** El contenido: se desplaza si no cabe. Si es lo último de la hoja (no hay pie), deja abajo el margen seguro del teléfono. */
export function ASheetBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-1 pb-[18px] last:pb-[calc(env(safe-area-inset-bottom)+18px)] lg:px-[30px] lg:pb-5 lg:last:pb-[30px]', className)}>{children}</div>
  );
}

/** Botones de abajo: se quedan fijos mientras el contenido se desplaza. */
export function ASheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-background px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)] text-center text-[15px] text-muted-foreground lg:border-0 lg:px-[30px] lg:pt-0 lg:pb-[30px]">
      {children}
    </div>
  );
}
```

- [ ] **Step 8: Las casillas del código.** Crear `src/components/alumna/code-input.tsx`:

```tsx
'use client';

import { cn } from '@/lib/utils';

const LENGTH = 6;

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Al escribir el sexto número. */
  onComplete: (value: string) => void;
  disabled?: boolean;
  /** El id del mensaje de error, si lo hay. */
  errorId?: string;
};

/**
 * Seis casillas para el código (prototipo: `.cod` en cel2\p3.js). Por dentro es un solo campo, transparente y
 * encima de las casillas: así el teléfono ofrece pegar el código del correo y el lector de pantalla lee un campo.
 */
export function CodeInput({ value, onChange, onComplete, disabled, errorId }: Props) {
  return (
    <div className="relative">
      <label htmlFor="codigo" className="sr-only">
        Tu código de 6 números
      </label>
      <input
        id="codigo"
        value={value}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
          onChange(next);
          if (next.length === LENGTH && next !== value) onComplete(next);
        }}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        maxLength={LENGTH}
        disabled={disabled}
        autoFocus
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className="peer absolute inset-0 z-10 size-full cursor-text text-base opacity-0 disabled:cursor-progress"
      />
      <div aria-hidden className="flex gap-2 rounded-(--r-m) peer-focus-visible:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--em)]">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            className={cn(
              'grid h-[62px] min-w-0 flex-1 place-items-center rounded-(--r-m) bg-surface font-heading text-[28px] leading-none shadow-[inset_0_0_0_1px_var(--field)]',
              value[i] && 'a-ya shadow-[inset_0_0_0_2px_var(--ink),0_0_18px_rgb(var(--glow)/.7)]',
            )}
          >
            {value[i] ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 9: Las fotos.** Crear `scripts/fotos-alumna.ts`:

```ts
/**
 * Las fotos fijas de la app de la alumna (public/reservas), a partir de las de la web. Se corre a mano cuando cambien:
 *   pnpm exec tsx scripts/fotos-alumna.ts <carpeta de la web>
 * - bienvenida.webp: la foto de la bienvenida del celular (prototipo: `fundadoras`).
 * - estudio-arcos.webp: la de la ventana «¿Qué quieres hacer?» en computadora.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const FOTOS = [
  ['public/images/estudio/fundadoras-estudio-pilates.webp', 'bienvenida.webp', 1200],
  ['public/images/studio/studio-arcos.webp', 'estudio-arcos.webp', 900],
] as const;

async function main() {
  const web = process.argv[2];
  if (!web) throw new Error('Falta la carpeta de la web: pnpm exec tsx scripts/fotos-alumna.ts ../web');
  const out = resolve('public/reservas');
  mkdirSync(out, { recursive: true });
  for (const [from, to, width] of FOTOS) {
    const info = await sharp(resolve(web, from)).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(resolve(out, to));
    console.log(`${to}: ${info.width}×${info.height} px, ${Math.round(info.size / 1024)} KB`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
```

Run: `P exec tsx scripts/fotos-alumna.ts ../../web`
Expected: dos líneas (`bienvenida.webp: …` y `estudio-arcos.webp: …`) y los dos archivos en `public/reservas/`. Desde `luma\reservas` la carpeta de la web sería `../web`; desde este worktree es `../../web`.

- [ ] **Step 10: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 11: Commit.**

```bash
git add src/app/alumna/alumna.css src/app/alumna/layout.tsx src/components/alumna scripts/fotos-alumna.ts public/reservas
git commit -m "Alumnas: las piezas de pantalla (botón, campo, hoja o ventana y casillas del código)"
```

---

### Task 10: Las pruebas de navegador, en las dos direcciones

Lo que hay que saber:

- En Windows, `reservas.localhost` **no se resuelve desde Node**, pero Chromium sí lo abre. Por eso estas pruebas siempre piden con `page.goto(...)`, nunca con el `request` de Playwright.
- Las pruebas de la alumna corren a los dos anchos de la spec: 390 y 1440 px.
- El servidor de pruebas lleva `ALUMNA_CODIGO_FIJO=482917`: todo código es ese.
- Lleva también un Google de mentira (`GOOGLE_CLIENT_ID=e2e`): el botón aparece, pero ninguna prueba lo toca.
- Límites en una corrida: Better Auth deja 20 peticiones por minuto por IP en pedir código y en entrar, y el límite propio 5 códigos por correo. Cada prueba que entra con código usa su propio correo.

**Files:**
- Modify: `playwright.config.ts`
- Modify: `scripts/e2e-prepare.ts`
- Create: `tests/e2e/alumna-helpers.ts`
- Create: `tests/e2e/direcciones.alumna.ts`

- [ ] **Step 1: Los proyectos.** En `playwright.config.ts`:

Después de los imports:

```ts
/** La app de las alumnas, por su dirección. Chromium resuelve solo cualquier *.localhost. */
const ALUMNA = 'http://reservas.localhost:3100';
```

En `projects`, justo después de la línea de `preparar`:

```ts
    // Entra una vez como alumna y guarda la sesión (tests/e2e/alumna.setup.ts).
    { name: 'alumna-preparar', testMatch: /alumna\.setup\.ts/, use: { baseURL: ALUMNA } },
```

Y al final de `projects`, después de `solicitudes`:

```ts
    // La app de las alumnas, a los dos anchos de la spec: 390 y 1440 px. Sus archivos son los *.alumna.ts.
    { name: 'alumna-telefono', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, baseURL: ALUMNA }, testMatch: /.*\.alumna\.ts/, dependencies: ['alumna-preparar'] },
    { name: 'alumna-computadora', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: ALUMNA }, testMatch: /.*\.alumna\.ts/, dependencies: ['alumna-preparar'] },
```

En `webServer.env`, después de `BETTER_AUTH_URL`:

```ts
      ALUMNA_HOST: 'reservas.localhost:3100',
      // El código para entrar es siempre este (solo fuera de producción; ver fixedCode en src/lib/alumna-auth.ts).
      ALUMNA_CODIGO_FIJO: '482917',
      // Un Google de mentira para que salga su botón. Ninguna prueba lo toca.
      GOOGLE_CLIENT_ID: 'e2e',
      GOOGLE_CLIENT_SECRET: 'e2e',
```

- [ ] **Step 2: Las alumnas de prueba.** En `scripts/e2e-prepare.ts`:

Cambiar la línea que importa del esquema por:

```ts
  const { account, student, teamMember, user } = await import('../src/db/schema');
```

Y justo antes de `// Fotos para subir desde el navegador (no van a git).`:

```ts
    // La app de las alumnas. Sofía ya completó sus datos: con ella entra alumna.setup.ts. Carla también: es
    // solo para la prueba de cerrar sesión (armazon.alumna.ts), que deja su sesión sin valor.
    const datos = { emailVerified: true, phone: '+52 998 214 5530', birthDate: '1995-03-14', termsAcceptedAt: new Date(), termsVersion: '2026-11', memberSince: '2026-08-03' };
    await db.insert(student).values([
      { id: randomUUID(), name: 'Sofía', lastName: 'Martínez', email: 'sofia@prueba.mx', ...datos },
      { id: randomUUID(), name: 'Carla', lastName: 'Rivas', email: 'carla@prueba.mx', ...datos },
    ]);
```

- [ ] **Step 3: Los ayudantes.** Crear `tests/e2e/alumna-helpers.ts`:

```ts
import { expect, type Page } from '@playwright/test';

export { ready, revisarAccesibilidad, visit } from './helpers';

/** La sesión de Sofía, que guarda alumna.setup.ts. */
export const ALUMNA = 'tests/e2e/.auth/alumna.json';
/** El panel, por su dirección (el baseURL de estos proyectos es la de la alumna). */
export const PANEL_URL = 'http://localhost:3100';
/** El código fijo del servidor de pruebas (ALUMNA_CODIGO_FIJO en playwright.config.ts). */
export const CODIGO = '482917';
export const SOFIA = 'sofia@prueba.mx';
export const CARLA = 'carla@prueba.mx';

/** ¿Esta prueba corre al ancho de computadora (1024 px o más)? */
export const esComputadora = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Un correo distinto por proyecto: las dos corridas (celular y computadora) comparten la base. */
export const correoDe = (page: Page, nombre: string) => `${nombre}-${esComputadora(page) ? 'compu' : 'cel'}@prueba.mx`;

/** En «Entra a tu cuenta»: escribe el correo y pide el código. */
export async function pedirCodigo(page: Page, correo: string) {
  await page.getByLabel(/correo/i).fill(correo);
  await page.getByRole('button', { name: 'Enviarme un código' }).click();
  await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
}

/** En «Escribe tu código»: al sexto número, entra sola. */
export async function escribirCodigo(page: Page, codigo = CODIGO) {
  await page.getByLabel('Tu código de 6 números').fill(codigo);
}

/** Pide algo con el fetch del navegador (Node no resuelve reservas.localhost en Windows). Antes hay que estar en una página. */
export async function pedir(page: Page, path: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() };
  }, path);
}

/** El código de respuesta al abrir una dirección. */
export async function codigoDe(page: Page, url: string) {
  const response = await page.goto(url);
  return response?.status();
}
```

- [ ] **Step 4: La prueba de las dos direcciones.** Crear `tests/e2e/direcciones.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { PANEL_URL, codigoDe } from './alumna-helpers';

// Spec, sección 2: lo de un lado da 404 en el otro. No necesita sesión.
test.describe('Dos direcciones, un sistema', () => {
  test('por la dirección de la alumna no existe nada del panel', async ({ page }) => {
    for (const path of ['/panel', '/panel/equipo', '/api/auth/get-session', '/api/public/site', '/olvide-mi-contrasena', '/alumna', '/alumna/entrar']) {
      expect(await codigoDe(page, path), path).toBe(404);
    }
    await expect(page.getByRole('heading', { name: 'No encontramos esa página.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir al inicio' })).toBeVisible();
  });

  test('por la dirección del panel no existe nada de la alumna', async ({ page }) => {
    for (const path of ['/alumna', '/alumna/entrar', '/api/alumna/auth/ok', '/manifest.webmanifest', '/sw.js', '/mis-clases', '/cuenta']) {
      expect(await codigoDe(page, `${PANEL_URL}${path}`), path).toBe(404);
    }
  });

  test('en las dos responden la salud del servidor y los archivos', async ({ page }) => {
    for (const base of ['', PANEL_URL]) {
      expect(await codigoDe(page, `${base}/api/salud`), `${base}/api/salud`).toBe(200);
      expect(await codigoDe(page, `${base}/favicon.ico`), `${base}/favicon.ico`).toBe(200);
    }
  });

  test('las cuentas de la alumna solo se atienden por su dirección', async ({ page }) => {
    expect(await codigoDe(page, '/api/alumna/auth/ok')).toBe(200);
    expect(await codigoDe(page, `${PANEL_URL}/api/auth/ok`)).toBe(200);
  });
});
```

- [ ] **Step 5: Correrla.** Avisar antes al usuario: se va a usar el puerto 3100.

Run: `P exec playwright install chromium` (solo la primera vez en este worktree)

Run: `P exec playwright test --no-deps --project=alumna-telefono --project=alumna-computadora direcciones`
Expected: 8 pruebas, PASS. Va con `--no-deps` porque `alumna.setup.ts` llega en la tarea 11.

Si `reservas.localhost:3100` no abre en Chromium, revisar que el servidor de pruebas arrancó con `ALUMNA_HOST=reservas.localhost:3100` (lo pone `playwright.config.ts`).

- [ ] **Step 6: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 7: Commit.**

```bash
git add playwright.config.ts scripts/e2e-prepare.ts tests/e2e/alumna-helpers.ts tests/e2e/direcciones.alumna.ts
git commit -m "Pruebas de navegador: la app de las alumnas por su dirección, a 390 y a 1440 px"
```

---

### Task 11: Entrar: bienvenida, Google o correo, tu código y «¿Cómo te llamas?»

Todo vive en `/entrar` (spec, sección 5, «Entrar y cuenta nueva»):

| Paso | Celular (menos de 1024 px) | Computadora |
|---|---|---|
| `inicio` | La bienvenida a pantalla completa (prototipo `ver.html#bienvenida`), sin hoja | La vitrina con la ventana «¿Qué quieres hacer?» encima (`index.html#`) |
| `correo` | Hoja «Entra para apartar tu lugar.» | Ventana «Entra a tu cuenta» o «Crea tu cuenta» |
| `codigo` | Hoja «Escribe tu código.» (`nueva`) | La misma ventana |
| `datos` | Hoja «¿Cómo te llamas?» (`datos`) | La misma ventana |

Capturas de la entrada, ya hechas: `..\..\research\diseno-ui-ux\reservas-celular-desde-compu\shots\entrada\` (`cel-bienvenida.png`, `cel-entrar.png`, `pc-elige.png`, `pc-crear.png`) y `shots\cel2\nueva.png` y `datos.png`.

Cómo se mueve:

- La hoja o ventana es una sola y cambia de contenido; no se cierra entre pasos.
- `/entrar` a secas empieza en `inicio`. `/entrar?paso=correo` (el «Entrar» de la vitrina), `/entrar?crear=1` («Registrarme») y `/entrar?volver=/clase/…` (tocó una clase sin cuenta) empiezan en `correo`, con la vitrina de fondo también en celular.
- Con sesión y datos completos, `/entrar` manda a donde iba. Con sesión y sin datos, empieza en `datos`.
- `datos` no se cierra: sin ✕, y ni Escape ni tocar afuera hacen nada (igual que `inicio` en computadora). Su única salida es «Usar otro correo», que cierra la sesión y abre `/entrar?paso=correo`.
- Al terminar, la página se va completa a su destino (`window.location.assign`): así el armazón se pinta ya con su sesión.
- En `inicio` de computadora, la opción «Entrar a mi cuenta» va en carbón, como en el prototipo (`.op.pri`).

Además, esta tarea deja `/` funcionando en su forma mínima: sin cuenta, la vitrina (solo su barra de arriba); con cuenta, el título «Horario». El armazón llega en la tarea 12 y el horario, en el 2c.

**Files:**
- Create: `src/lib/alumna/auth-messages.ts`
- Create: `src/components/alumna/vitrina.tsx`
- Create: `src/app/alumna/entrar/page.tsx`
- Create: `src/app/alumna/entrar/entrar-flow.tsx`
- Create: `src/app/alumna/entrar/welcome.tsx`
- Create: `src/app/alumna/entrar/choice-step.tsx`
- Create: `src/app/alumna/entrar/email-step.tsx`
- Create: `src/app/alumna/entrar/code-step.tsx`
- Create: `src/app/alumna/entrar/profile-step.tsx`
- Create: `src/app/alumna/entrar/legal-line.tsx`
- Create: `src/app/alumna/(app)/layout.tsx`
- Create: `src/app/alumna/(app)/page.tsx`
- Test: `tests/alumna-entry.test.ts` (se amplía)
- Test: `tests/e2e/alumna.setup.ts`
- Test: `tests/e2e/entrar.alumna.ts`

- [ ] **Step 1: Prueba de los mensajes, que falla.** En `tests/alumna-entry.test.ts`, agregar el import:

```ts
import { authMessage } from '@/lib/alumna/auth-messages';
```

Y al final del archivo:

```ts
describe('lo que se le dice cuando algo no sale al entrar', () => {
  it.each([
    [{ status: 400, code: 'INVALID_OTP' }, 'Ese código no es. Revisa los 6 números.'],
    [{ status: 400, code: 'OTP_EXPIRED' }, 'Ese código ya venció. Pide uno nuevo.'],
    [{ status: 403, code: 'TOO_MANY_ATTEMPTS' }, 'Ese código ya no sirve. Pide uno nuevo.'],
    [{ status: 403, code: 'CUENTA_DESACTIVADA' }, 'Tu cuenta está en pausa. Escríbenos y lo vemos.'],
    [{ status: 429, code: 'DEMASIADOS_CODIGOS' }, 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.'],
    [{ status: 429 }, 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.'],
    [{ status: 500 }, 'Algo falló de nuestro lado. Intenta de nuevo en un momento.'],
    [{}, 'No pudimos conectar. Revisa tu internet e intenta de nuevo.'],
  ])('%j', (error, message) => {
    expect(authMessage(error)).toBe(message);
  });
});
```

Run: `P test tests/alumna-entry.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/auth-messages'».

- [ ] **Step 2: Los mensajes.** Crear `src/lib/alumna/auth-messages.ts`:

```ts
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

/** Lo que devuelve el cliente de Better Auth cuando algo falla. Sin `status`, no hubo respuesta (sin internet). */
export type AuthError = { status?: number; code?: string };

export const GOOGLE_FAILED = 'No pudimos entrar con Google. Intenta de nuevo o usa tu correo.';

const BY_CODE: Record<string, string> = {
  INVALID_OTP: 'Ese código no es. Revisa los 6 números.',
  OTP_EXPIRED: 'Ese código ya venció. Pide uno nuevo.',
  // Al cuarto intento el código deja de servir (src/lib/alumna-auth.ts).
  TOO_MANY_ATTEMPTS: 'Ese código ya no sirve. Pide uno nuevo.',
  CUENTA_DESACTIVADA: 'Tu cuenta está en pausa. Escríbenos y lo vemos.',
  DEMASIADOS_CODIGOS: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
};

/** Un error de entrar, en palabras para la alumna. */
export function authMessage(error: AuthError): string {
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code];
  if (error.status === 429) return TOO_MANY_ATTEMPTS;
  return error.status ? SERVER_ERROR : NETWORK_ERROR;
}
```

Run: `P test tests/alumna-entry.test.ts`
Expected: PASS.

- [ ] **Step 3: Pruebas de navegador, que fallan.** Crear `tests/e2e/alumna.setup.ts`:

```ts
import { expect, test as setup } from '@playwright/test';
import { ALUMNA, SOFIA, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Sofía ya tiene sus datos (scripts/e2e-prepare.ts): entra una vez y las demás pruebas usan su sesión.
setup('sesión de la alumna', async ({ page }) => {
  await visit(page, '/entrar?paso=correo');
  await pedirCodigo(page, SOFIA);
  await escribirCodigo(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible({ timeout: 60_000 });
  await page.context().storageState({ path: ALUMNA });
});
```

Crear `tests/e2e/entrar.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { CODIGO, PANEL_URL, correoDe, esComputadora, escribirCodigo, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Entrar', () => {
  test('sin cuenta, la dirección sola lleva a la bienvenida', async ({ page }) => {
    await visit(page, '/');
    await expect(page).toHaveURL(/\/entrar$/);
    if (esComputadora(page)) {
      const ventana = page.getByRole('dialog');
      await expect(ventana.getByRole('heading', { name: '¿Qué quieres hacer?' })).toBeVisible();
      await expect(ventana.getByRole('link', { name: /Ver el horario/ })).toBeVisible();
      await expect(ventana.getByRole('button', { name: /Entrar a mi cuenta/ })).toBeVisible();
      await expect(ventana.getByRole('button', { name: 'Crea tu cuenta' })).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { level: 1, name: 'Tu lugar en el reformer.' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver horario y reservar' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ya tengo cuenta' })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await revisarAccesibilidad(page);
  });

  test('se puede ver el horario sin cuenta, y desde ahí entrar', async ({ page }) => {
    await visit(page, '/entrar');
    await page.getByRole('link', { name: esComputadora(page) ? /Ver el horario/ : 'Ver horario y reservar' }).click();
    await expect(page).toHaveURL(/\/\?ver=horario$/);
    await page.getByRole('link', { name: esComputadora(page) ? 'Ya tengo cuenta' : 'Entrar' }).click();
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  });

  test('cuenta nueva con un código, de punta a punta', async ({ page }) => {
    const correo = correoDe(page, 'nueva');
    await visit(page, '/entrar?paso=correo');
    await expect(page.getByRole('heading', { name: esComputadora(page) ? 'Entra a tu cuenta' : 'Entra para apartar tu lugar.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeVisible();
    await revisarAccesibilidad(page);

    await pedirCodigo(page, correo);
    await expect(page.getByText(`Lo mandamos a ${correo}.`)).toBeVisible();
    await revisarAccesibilidad(page);

    await escribirCodigo(page);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await revisarAccesibilidad(page);

    // Sin sus datos no pasa, y dice qué falta.
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Escribe tu nombre.')).toBeVisible();

    await page.getByLabel('Nombre', { exact: true }).fill('Renata');
    await page.getByLabel('Apellido').fill('Solís');
    await page.getByLabel('Celular', { exact: true }).fill('9982145530');
    await page.getByLabel('Día').fill('14');
    await page.getByLabel('Mes').selectOption('03');
    await page.getByLabel('Año').fill('1995');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
    await expect(page).toHaveURL(/3100\/$/);

    // Con sesión y sus datos, Entrar ya no se le enseña.
    await page.goto('/entrar');
    await expect(page).toHaveURL(/3100\/$/);
  });

  test('un código equivocado lo dice y deja intentar otra vez', async ({ page }) => {
    await visit(page, '/entrar?paso=correo');
    await pedirCodigo(page, correoDe(page, 'equivocado'));
    await escribirCodigo(page, '000000');
    await expect(page.getByRole('alert').filter({ hasText: 'Ese código no es. Revisa los 6 números.' })).toBeVisible();
    await expect(page.getByLabel('Tu código de 6 números')).toHaveValue('');
    await escribirCodigo(page, CODIGO);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  });

  test('«¿Cómo te llamas?» no se puede cerrar; «Usar otro correo» la saca de esa cuenta', async ({ page }) => {
    const correo = correoDe(page, 'otro-correo');
    await visit(page, '/entrar?paso=correo');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByText(correo)).toBeVisible();

    await hoja.getByRole('button', { name: 'Usar otro correo' }).click();
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
    // Ya sin sesión: Entrar empieza por la bienvenida, no por sus datos.
    await page.goto('/entrar');
    await expect(page.getByRole('link', { name: esComputadora(page) ? /Ver el horario/ : 'Ver horario y reservar' })).toBeVisible();
  });

  test('cada dirección tiene su propia entrada', async ({ page }) => {
    await page.goto(`${PANEL_URL}/entrar`);
    await expect(page.locator('#password')).toBeVisible();
    await visit(page, '/entrar?paso=correo');
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
    await expect(page.locator('#password')).toHaveCount(0);
  });
});

test.describe('Entrar, dentro de Instagram', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 18_1; es_MX)' });

  test('solo ofrece el código y dice cómo abrirla en el navegador', async ({ page }) => {
    await visit(page, '/entrar?paso=correo');
    await expect(page.getByText('Estás dentro de Instagram.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar con Google' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
Expected: FAIL. `alumna.setup.ts` no llega a «Horario»: `/entrar` todavía responde 404.

- [ ] **Step 4: La vitrina.** Crear `src/components/alumna/vitrina.tsx`:

```tsx
import { ChevronRight, User } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { Logo } from '@/components/alumna/logo';
import { cn } from '@/lib/utils';

/**
 * La página sin cuenta. El 2b trae solo su barra de arriba, con las entradas a la cuenta; el 2c le pone
 * dentro (como hijos) el horario de la semana y los precios. Prototipos: `index.html#entrada=no` en
 * computadora y el horario que se ve detrás de `nueva` en celular.
 */
export function Vitrina({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex w-full max-w-[1200px] items-center gap-4 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 lg:gap-5 lg:border-b lg:border-ink lg:px-10 lg:py-3">
        <Logo className="h-[18px] lg:h-[22px]" />
        <span className="hidden border-l border-border pl-5 text-xs leading-tight font-semibold tracking-[.12em] text-muted-foreground uppercase lg:inline">Pilates Reformer · Cancún</span>
        <span className="flex-1" />
        <span className="hidden text-[15px] text-muted-foreground lg:inline">¿Ya eres alumna?</span>
        <Link href="/entrar?paso=correo" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'hidden lg:inline-flex')}>
          <User aria-hidden />
          Ya tengo cuenta
        </Link>
        <Link href="/entrar?crear=1" className={cn(aButton({ size: 'sm' }), 'hidden lg:inline-flex')}>
          Registrarme
          <ChevronRight aria-hidden />
        </Link>
        <Link href="/entrar?paso=correo" className={cn(aButton({ variant: 'soft', size: 'sm' }), 'lg:hidden')}>
          Entrar
        </Link>
      </header>
      <main>{children}</main>
    </div>
  );
}
```

- [ ] **Step 5: El renglón legal.** Crear `src/app/alumna/entrar/legal-line.tsx`:

```tsx
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';

const LINK = 'font-medium text-em underline decoration-1 underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-em';

/** «Al continuar aceptas…». Las ligas abren la web del estudio en otra pestaña (el 2f trae la página propia). */
export function LegalLine() {
  return (
    <p className="text-center text-sm text-muted-foreground">
      Al continuar aceptas los{' '}
      <a href={TERMS_URL} target="_blank" rel="noreferrer" className={LINK}>
        Términos
      </a>{' '}
      y el{' '}
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={LINK}>
        Aviso de privacidad
      </a>
      .
    </p>
  );
}
```

- [ ] **Step 6: La bienvenida del celular.** Crear `src/app/alumna/entrar/welcome.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/reservas (scripts/fotos-alumna.ts) */
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { AButton, aButton } from '@/components/alumna/button';
import { Logo } from '@/components/alumna/logo';
import { cn } from '@/lib/utils';

const step = (i: number) => ({ '--i': i }) as React.CSSProperties;

/** La bienvenida, a pantalla completa y solo en celular (prototipo `ver.html#bienvenida`, `.bv` en cel2\p3.js). */
export function Welcome({ onEnter }: { onEnter: () => void }) {
  return (
    <main className="relative h-dvh overflow-hidden text-surface">
      <img src="/reservas/bienvenida.webp" alt="" fetchPriority="high" className="settle absolute inset-0 size-full object-cover object-[38%_50%]" />
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(30,22,16,.34)_0%,rgba(30,22,16,0)_30%,rgba(30,22,16,.2)_52%,rgba(30,22,16,.86)_100%)]" />
      <Logo className="absolute top-[calc(env(safe-area-inset-top)+12px)] left-[22px] h-5" />
      <div className="absolute inset-x-[22px] bottom-[calc(env(safe-area-inset-bottom)+24px)] flex flex-col gap-3">
        <h1 className="rise font-photo text-[44px] leading-[1.04] tracking-[-.02em]">
          Tu lugar en el <em className="text-(--a-ambar) italic">reformer.</em>
        </h1>
        <p className="rise text-[17px] text-[#f3ecdd]" style={step(1)}>
          Pilates Reformer en Cancún. Clases de 50 minutos, máximo 5 personas.
        </p>
        <Link href="/?ver=horario" className={cn(aButton({ variant: 'light', size: 'lg', block: true }), 'rise')} style={step(2)}>
          Ver horario y reservar
          <ChevronRight aria-hidden />
        </Link>
        <AButton variant="glass" size="lg" block className="rise" style={step(3)} onClick={onEnter}>
          Ya tengo cuenta
        </AButton>
      </div>
    </main>
  );
}
```

- [ ] **Step 7: «¿Qué quieres hacer?» (computadora).** Crear `src/app/alumna/entrar/choice-step.tsx`:

```tsx
import { CalendarDays, ChevronRight, User } from 'lucide-react';
import Link from 'next/link';
import { ASheetBody, ASheetHeader } from '@/components/alumna/sheet';
import { cn } from '@/lib/utils';

const OPTION =
  'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-[10px] px-4 py-[13px] text-left outline-none transition-[box-shadow,background-color] duration-(--t-base) focus-visible:ring-2 focus-visible:ring-em focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none';

function Text({ title, detail, soft }: { title: string; detail: string; soft: string }) {
  return (
    <span className="min-w-0">
      <span className="block font-heading text-[19px] leading-[1.2]">{title}</span>
      <span className={cn('mt-0.5 block text-[14.5px]', soft)}>{detail}</span>
    </span>
  );
}

/**
 * El primer paso en computadora (prototipo `index.html#`, ventana `elige`). «Entrar a mi cuenta» va en carbón,
 * como en el prototipo (`.op.pri`).
 */
export function ChoiceStep({ onEnter, onCreate }: { onEnter: () => void; onCreate: () => void }) {
  return (
    <>
      <ASheetHeader eyebrow="Bienvenida a LÜMA" title="¿Qué quieres hacer?" />
      <ASheetBody className="gap-3">
        <Link href="/?ver=horario" className={cn(OPTION, 'bg-surface shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1.5px_var(--ink)]')}>
          <CalendarDays aria-hidden className="size-[26px] text-em" strokeWidth={1.7} />
          <Text title="Ver el horario" detail="Sin cuenta: mira las clases de la semana y los precios." soft="text-muted-foreground" />
          <ChevronRight aria-hidden className="size-5" />
        </Link>
        <button type="button" onClick={onEnter} className={cn(OPTION, 'bg-ink text-background hover:bg-[#3a3836]')}>
          <User aria-hidden className="size-[26px] text-[#eebfb3]" strokeWidth={1.7} />
          <Text title="Entrar a mi cuenta" detail="Reserva, cambia o cancela tus clases." soft="text-background/80" />
          <ChevronRight aria-hidden className="size-5" />
        </button>
        <p className="mt-0.5 text-base text-muted-foreground">
          ¿Primera vez?{' '}
          <button type="button" onClick={onCreate} className="min-h-11 font-medium text-em underline decoration-1 underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-em">
            Crea tu cuenta
          </button>
        </p>
      </ASheetBody>
    </>
  );
}
```

- [ ] **Step 8: Google o correo.** Crear `src/app/alumna/entrar/email-step.tsx`:

```tsx
'use client';

import { Info } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { AField } from '@/components/alumna/field';
import { ASheetBody, ASheetHeader } from '@/components/alumna/sheet';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { GOOGLE_FAILED, authMessage, type AuthError } from '@/lib/alumna/auth-messages';
import type { InApp } from '@/lib/alumna/in-app';
import { LegalLine } from './legal-line';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Sin respuesta del servidor (sin internet): un error sin `status`. */
const offline = (): { error: AuthError } => ({ error: {} });

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}

type Props = {
  /** Ventana de computadora: cambian los textos (prototipo `index.html`, ventana `entrar`). */
  desktop: boolean;
  /** Llegó por «Crea tu cuenta» o «Registrarme». Es el mismo paso, con otro título. */
  create: boolean;
  google: boolean;
  inApp: InApp;
  email: string;
  onEmail: (value: string) => void;
  /** Ya salió el código a ese correo. */
  onSent: (email: string) => void;
  /** A dónde va al terminar: Google regresa a /entrar con este destino. */
  next: string;
  googleFailed: boolean;
};

export function EmailStep({ desktop, create, google, inApp, email, onEmail, onSent, next, googleFailed }: Props) {
  const [busy, setBusy] = useState<'correo' | 'google' | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(googleFailed ? GOOGLE_FAILED : null);

  async function send(e: FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    setNotice(null);
    if (!EMAIL.test(value)) {
      setFieldError('Escribe tu correo completo, como nombre@correo.com.');
      return;
    }
    setFieldError(null);
    setBusy('correo');
    const { error } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email: value, type: 'sign-in' }).catch(offline);
    setBusy(null);
    if (error) setNotice(authMessage(error));
    else onSent(value);
  }

  async function withGoogle() {
    setNotice(null);
    setBusy('google');
    const { error } = await alumnaAuthClient.signIn
      .social({ provider: 'google', callbackURL: `/entrar?volver=${encodeURIComponent(next)}`, errorCallbackURL: '/entrar?paso=correo&error=google' })
      .catch(offline);
    // Si salió bien, el navegador ya va camino a Google: el botón se queda «cargando».
    if (error) {
      setBusy(null);
      setNotice(GOOGLE_FAILED);
    }
  }

  const lead = desktop
    ? create
      ? 'Toma un minuto. Con ella reservas, cambias y cancelas tus clases.'
      : 'Si es tu primera vez, con esto mismo se crea tu cuenta.'
    : 'Así ves tu saldo y tus clases desde cualquier celular.';

  return (
    <>
      {desktop ? (
        <ASheetHeader eyebrow="Tu cuenta de LÜMA" title={create ? 'Crea tu cuenta' : 'Entra a tu cuenta'} />
      ) : (
        <ASheetHeader
          title={
            <>
              Entra para apartar tu <em className="hl">lugar.</em>
            </>
          }
        />
      )}
      <ASheetBody>
        <p className="text-[17px] text-muted-foreground lg:text-base">{lead}</p>
        {notice ? (
          <p role="alert" className="rounded-[14px] bg-err-soft px-4 py-3 font-medium text-err-ink">
            {notice}
          </p>
        ) : null}
        {google && !inApp ? (
          <>
            <AButton variant="social" size="lg" block loading={busy === 'google'} disabled={busy !== null} onClick={withGoogle}>
              <GoogleMark />
              Continuar con Google
            </AButton>
            <p className="flex items-center gap-3 text-[15px] text-muted-foreground before:h-px before:flex-1 before:bg-border before:content-[''] after:h-px after:flex-1 after:bg-border after:content-['']">o con tu correo</p>
          </>
        ) : null}
        {google && inApp ? (
          <div className="flex items-start gap-3 rounded-[14px] bg-tint px-4 py-3.5 leading-[1.45]">
            <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              <b className="font-medium">Estás dentro de {inApp === 'instagram' ? 'Instagram' : 'Facebook'}.</b> Para entrar con Google, ábrela en tu navegador: toca los tres puntos y elige «Abrir en el navegador». Con tu correo puedes seguir aquí.
            </p>
          </div>
        ) : null}
        <form onSubmit={send} noValidate className="flex flex-col gap-4 lg:gap-2.5">
          <AField
            id="correo"
            label={desktop ? 'Correo' : 'Tu correo'}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={desktop ? 'tu@correo.com' : 'nombre@correo.com'}
            value={email}
            onChange={(e) => onEmail(e.target.value)}
            error={fieldError ?? undefined}
          />
          <AButton type="submit" size="lg" block loading={busy === 'correo'} disabled={busy !== null}>
            Enviarme un código
          </AButton>
        </form>
        {desktop ? null : <p className="text-center text-sm text-muted-foreground">¿Primera vez? Es el mismo paso: así queda creada tu cuenta.</p>}
        <LegalLine />
      </ASheetBody>
    </>
  );
}
```

- [ ] **Step 9: Escribe tu código.** Crear `src/app/alumna/entrar/code-step.tsx`:

```tsx
'use client';

import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CodeInput } from '@/components/alumna/code-input';
import { ASheetBody, ASheetHeader } from '@/components/alumna/sheet';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, type AuthError } from '@/lib/alumna/auth-messages';

/** Cuánto espera para poder pedir otro código. */
const RESEND_SECONDS = 30;
const offline = (): { error: AuthError } => ({ error: {} });
const LINK = 'min-h-11 font-medium text-em underline decoration-1 underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-em';

type Props = {
  email: string;
  onChangeEmail: () => void;
  /** El código era el bueno y ya hay sesión. */
  onEntered: () => Promise<void>;
};

/** Prototipo `nueva` (hoja `codigo` en cel2\r2.js). Al sexto número entra sola, sin botón. */
export function CodeStep({ email, onChangeEmail, onEntered }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentAgain, setSentAgain] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function check(value: string) {
    setBusy(true);
    setError(null);
    setSentAgain(false);
    const { error: failed } = await alumnaAuthClient.signIn.emailOtp({ email, otp: value }).catch(offline);
    if (failed) {
      setBusy(false);
      setCode('');
      setError(authMessage(failed));
      // El campo perdió el foco al quedar ocupado: regresa a él para escribir otra vez.
      requestAnimationFrame(() => document.getElementById('codigo')?.focus());
      return;
    }
    // Sigue «Entrando…» hasta que la hoja cambie de paso o la página se vaya.
    await onEntered();
  }

  async function resend() {
    setError(null);
    const { error: failed } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' }).catch(offline);
    if (failed) {
      setError(authMessage(failed));
      return;
    }
    setCode('');
    setSentAgain(true);
    setWait(RESEND_SECONDS);
  }

  return (
    <>
      <ASheetHeader
        title={
          <>
            Escribe tu <em className="hl">código.</em>
          </>
        }
      />
      <ASheetBody>
        <p className="text-[17px] text-muted-foreground lg:text-base">Lo mandamos a {email}.</p>
        <CodeInput value={code} onChange={setCode} onComplete={check} disabled={busy} errorId={error ? 'codigo-error' : undefined} />
        {error ? (
          <p id="codigo-error" role="alert" className="font-medium text-err">
            {error}
          </p>
        ) : null}
        <p role="status" className="text-muted-foreground empty:hidden">
          {busy ? 'Entrando…' : sentAgain ? 'Te mandamos un código nuevo.' : ''}
        </p>
        <div className="flex min-h-11 items-center justify-between gap-3 text-[15px] text-muted-foreground">
          {wait > 0 ? (
            <span>Reenviar en 0:{String(wait).padStart(2, '0')}</span>
          ) : (
            <button type="button" onClick={resend} disabled={busy} className={LINK}>
              Reenviar el código
            </button>
          )}
          <button type="button" onClick={onChangeEmail} disabled={busy} className={LINK}>
            Cambiar correo
          </button>
        </div>
        <div className="flex items-start gap-3 rounded-[14px] bg-tint px-4 py-3.5 leading-[1.45]">
          <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p>¿Primera vez? Con este código queda creada tu cuenta. No hay contraseña ni registro aparte.</p>
        </div>
      </ASheetBody>
    </>
  );
}
```

- [ ] **Step 10: ¿Cómo te llamas?** Crear `src/app/alumna/entrar/profile-step.tsx`:

```tsx
'use client';

import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { AField, A_FIELD } from '@/components/alumna/field';
import { ASheetBody, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { PhoneField } from '@/components/phone-field';
import { Input } from '@/components/ui/input';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { saveProfileAction } from '../_acciones/perfil';
import { LegalLine } from './legal-line';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const digits = (v: string) => v.replace(/\D/g, '');
const SELECT =
  'select-chevron w-full min-w-0 rounded-(--r-m) border-[1.5px] border-(--field) bg-surface pr-10 pl-4 text-ink outline-none transition-[border-color,box-shadow] duration-(--t-fast) hover:border-ink focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--em)] aria-invalid:border-err motion-reduce:transition-none';

type Props = {
  /** Lo que ya se sabe (con Google llega el nombre). */
  initial: { name: string; lastName: string };
  /** El correo con el que entró. */
  email: string;
  /** «Usar otro correo»: la única salida de este paso. */
  onLeave: () => void;
  onSaved: () => void;
};

/**
 * Prototipo `datos`, más la fecha de nacimiento (spec, sección 5): día, mes y año en un renglón.
 * Al continuar acepta Términos y Privacidad; el servidor guarda cuándo y qué versión.
 * No se puede cerrar ni saltar (la hoja va sin ✕): quien entró con un correo que no era sale con «Usar otro correo».
 */
export function ProfileStep({ initial, email, onLeave, onSaved }: Props) {
  const [name, setName] = useState(initial.name);
  const [lastName, setLastName] = useState(initial.lastName);
  const [phone, setPhone] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  async function save(e: FormEvent) {
    e.preventDefault();
    // Incompleta va vacía: el servidor contesta «Escribe tu fecha de nacimiento».
    const birthDate = day && month && year.length === 4 ? `${year}-${month}-${day.padStart(2, '0')}` : '';
    setBusy(true);
    setError(null);
    const result = await saveProfileAction({ name, lastName, phone, birthDate }).catch(() => ({ ok: false as const, message: NETWORK_ERROR, field: undefined }));
    if (!result.ok) {
      setBusy(false);
      setError({ field: result.field, message: result.message });
      return;
    }
    // Sigue «cargando» hasta que la página se vaya a su destino.
    onSaved();
  }

  const birthError = errorOf('birthDate');
  return (
    <>
      <ASheetHeader
        eyebrow="Tu cuenta ya está creada"
        title={
          <>
            ¿Cómo te <em className="hl">llamas?</em>
          </>
        }
      />
      <ASheetBody>
        <p className="text-[17px] text-muted-foreground lg:text-base">Con tu nombre apartamos tu lugar. Tu celular es por si cambia tu clase.</p>
        <form id="datos" onSubmit={save} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2.5">
            <AField id="nombre" label="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
            <AField id="apellido" label="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
          </div>
          <PhoneField id="celular" label="Celular" value={phone} onChange={setPhone} error={errorOf('phone')} />
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-[15px] leading-snug font-medium">Fecha de nacimiento</legend>
            <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_5.75rem] gap-2.5">
              <Input aria-label="Día" inputMode="numeric" autoComplete="bday-day" placeholder="Día" maxLength={2} value={day} onChange={(e) => setDay(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'nacimiento-error' : undefined} className={A_FIELD} />
              <select aria-label="Mes" autoComplete="bday-month" value={month} onChange={(e) => setMonth(e.target.value)} aria-invalid={birthError ? true : undefined} className={cn(SELECT, A_FIELD, !month && 'text-muted-foreground')}>
                <option value="">Mes</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, '0')}>
                    {m}
                  </option>
                ))}
              </select>
              <Input aria-label="Año" inputMode="numeric" autoComplete="bday-year" placeholder="Año" maxLength={4} value={year} onChange={(e) => setYear(digits(e.target.value))} aria-invalid={birthError ? true : undefined} className={A_FIELD} />
            </div>
            {birthError ? (
              <p id="nacimiento-error" role="alert" className="mt-1.5 text-[15px] font-medium text-err">
                {birthError}
              </p>
            ) : null}
          </fieldset>
          {error && !error.field ? (
            <p role="alert" className="rounded-[14px] bg-err-soft px-4 py-3 font-medium text-err-ink">
              {error.message}
            </p>
          ) : null}
        </form>
        <p className="text-[15px] text-muted-foreground">
          Entraste con <b className="font-medium break-all text-ink">{email}</b>.{' '}
          <button type="button" onClick={onLeave} disabled={busy} className="min-h-11 font-medium text-em underline decoration-1 underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-em">
            Usar otro correo
          </button>
        </p>
      </ASheetBody>
      <ASheetFooter>
        <AButton type="submit" form="datos" size="lg" block loading={busy}>
          Continuar
        </AButton>
        <p>Lo de salud te lo pedimos antes de tu primera clase.</p>
        <LegalLine />
      </ASheetFooter>
    </>
  );
}
```

`PhoneField` es el del panel (`src/components/phone-field.tsx`): elige la lada y acomoda los espacios. En computadora toma solo las esquinas rectas, por las variables de la tarea 9.

- [ ] **Step 11: El flujo.** Crear `src/app/alumna/entrar/entrar-flow.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/reservas (scripts/fotos-alumna.ts) */
'use client';

import { useState, type ReactNode } from 'react';
import { ASheet } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import type { InApp } from '@/lib/alumna/in-app';
import { entryStateAction } from '../_acciones/entrada';
import { ChoiceStep } from './choice-step';
import { CodeStep } from './code-step';
import { EmailStep } from './email-step';
import { ProfileStep } from './profile-step';
import { Welcome } from './welcome';

export type EntrarStart = 'inicio' | 'correo' | 'datos';
type Step = EntrarStart | 'codigo';

type Props = {
  /** A dónde va al terminar. Ya viene revisado (safeReturn). */
  next: string;
  start: EntrarStart;
  /** Llegó por «Registrarme». */
  create: boolean;
  /** En celular, la hoja va sobre la vitrina y no sobre la bienvenida (venía de «Entrar» o de tocar una clase). */
  overVitrina: boolean;
  google: boolean;
  inApp: InApp;
  /** Ya tiene sesión y le faltan sus datos. */
  account: { email: string; name: string; lastName: string } | null;
  googleFailed: boolean;
  /** La vitrina, que se ve detrás. */
  backdrop: ReactNode;
};

export function EntrarFlow({ next, start, create: createAtStart, overVitrina, google, inApp, account, googleFailed, backdrop }: Props) {
  const desktop = useDesktop();
  const [step, setStep] = useState<Step>(start);
  const [create, setCreate] = useState(createAtStart);
  const [email, setEmail] = useState(account?.email ?? '');
  const [names, setNames] = useState({ name: account?.name ?? '', lastName: account?.lastName ?? '' });

  // Con la página completa, no con el enrutador: así lo que sigue se pinta ya con (o sin) su sesión.
  const go = (to: string) => window.location.assign(to);

  async function entered() {
    const state = await entryStateAction().catch(() => null);
    if (!state) return go('/entrar');
    if (state.complete) return go(next);
    setNames({ name: state.name, lastName: state.lastName });
    setStep('datos');
  }

  // «inicio» y «datos» no se cierran: esto solo corre en «correo» y en «codigo».
  function close() {
    if (step === 'codigo') return setStep('correo');
    if (desktop || overVitrina) go('/?ver=horario');
    else setStep('inicio');
  }

  /** «Usar otro correo», en «¿Cómo te llamas?»: sale de esa cuenta y vuelve a pedir el correo. */
  async function leave() {
    await alumnaAuthClient.signOut().catch(() => undefined);
    go('/entrar?paso=correo');
  }

  // Las hojas esperan a saber el ancho. En celular, «inicio» es la bienvenida, sin hoja.
  const open = desktop !== null && (desktop || step !== 'inicio');
  // En celular, al cerrar «correo» la hoja baja con su mismo contenido (no con el de «inicio»).
  const shown: Step = step === 'inicio' && !desktop ? 'correo' : step;

  return (
    <>
      {overVitrina ? (
        backdrop
      ) : (
        <>
          <div className="lg:hidden">
            <Welcome onEnter={() => setStep('correo')} />
          </div>
          <div className="hidden lg:block">{backdrop}</div>
        </>
      )}
      <ASheet
        open={open}
        onClose={shown === 'inicio' || shown === 'datos' ? undefined : close}
        aside={shown === 'inicio' ? <img src="/reservas/estudio-arcos.webp" alt="" className="absolute inset-0 size-full object-cover object-[80%_50%]" /> : undefined}
      >
        {shown === 'inicio' ? (
          <ChoiceStep
            onEnter={() => {
              setCreate(false);
              setStep('correo');
            }}
            onCreate={() => {
              setCreate(true);
              setStep('correo');
            }}
          />
        ) : null}
        {shown === 'correo' ? (
          <EmailStep
            desktop={desktop === true}
            create={create}
            google={google}
            inApp={inApp}
            email={email}
            onEmail={setEmail}
            onSent={(value) => {
              setEmail(value);
              setStep('codigo');
            }}
            next={next}
            googleFailed={googleFailed}
          />
        ) : null}
        {shown === 'codigo' ? <CodeStep email={email} onChangeEmail={() => setStep('correo')} onEntered={entered} /> : null}
        {shown === 'datos' ? <ProfileStep initial={names} email={email} onLeave={leave} onSaved={() => go(next)} /> : null}
      </ASheet>
    </>
  );
}
```

- [ ] **Step 12: La página.** Crear `src/app/alumna/entrar/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Vitrina } from '@/components/alumna/vitrina';
import { googleEnabled } from '@/lib/alumna-auth';
import { inAppBrowser } from '@/lib/alumna/in-app';
import { splitName } from '@/lib/alumna/profile';
import { safeReturn } from '@/lib/alumna/safe-return';
import { getAlumna } from '@/lib/alumna/session';
import { EntrarFlow, type EntrarStart } from './entrar-flow';

export const metadata: Metadata = { title: 'Entrar' };

type Search = { volver?: string; paso?: string; crear?: string; error?: string };

export default async function EntrarPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { volver, paso, crear, error } = await searchParams;
  const next = safeReturn(volver);
  const alumna = await getAlumna();
  // Ya tiene sesión y sus datos: no tiene que volver a entrar.
  if (alumna?.profileComplete) redirect(next);

  const create = crear === '1';
  // La hoja va sobre la vitrina (y no sobre la bienvenida) si venía de «Entrar», de «Registrarme» o de tocar una clase.
  const overVitrina = create || paso === 'correo' || next !== '/';
  const start: EntrarStart = alumna ? 'datos' : overVitrina ? 'correo' : 'inicio';
  // Con Google el nombre llega completo en `name`: se reparte para que lo corrija.
  const account = alumna ? { email: alumna.email, ...(alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name)) } : null;

  return (
    <EntrarFlow
      next={next}
      start={start}
      create={create}
      overVitrina={overVitrina || !!alumna}
      google={googleEnabled()}
      inApp={inAppBrowser((await headers()).get('user-agent') ?? '')}
      account={account}
      googleFailed={error === 'google'}
      backdrop={
        <Vitrina>
          <h1 className="sr-only">Entrar a LÜMA Pilates</h1>
        </Vitrina>
      }
    />
  );
}
```

- [ ] **Step 13: `/`, en su forma mínima.** Crear `src/app/alumna/(app)/layout.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { getAlumna } from '@/lib/alumna/session';

/**
 * Las pantallas de la app. Sin cuenta, cada página decide (la vitrina o mandar a Entrar).
 * Con cuenta y sin sus datos, primero «¿Cómo te llamas?». El armazón se pone aquí (tarea 12).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (alumna && !alumna.profileComplete) redirect('/entrar');
  return children;
}
```

Crear `src/app/alumna/(app)/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Vitrina } from '@/components/alumna/vitrina';
import { getAlumna } from '@/lib/alumna/session';

export const metadata: Metadata = { title: 'Horario' };

export default async function HorarioPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const alumna = await getAlumna();
  if (!alumna) {
    // Bienvenida primero: la dirección sola lleva a Entrar. La vitrina se abre con «Ver el horario» (/?ver=horario).
    if ((await searchParams).ver !== 'horario') redirect('/entrar');
    return (
      <Vitrina>
        {/* El 2c pone aquí el horario de la semana y los precios. */}
        <h1 className="sr-only">Horario</h1>
      </Vitrina>
    );
  }
  // El 2c pone aquí el horario (prototipos `horario-sesion` en celular y `horario` en computadora).
  return (
    <div className="px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-8 lg:px-10 lg:pt-10">
      <h1 className="text-[40px] lg:text-[44px]">Horario</h1>
    </div>
  );
}
```

- [ ] **Step 14: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
Expected: PASS: la preparación (1) y 12 pruebas (6 por ancho).

Si la revisión de accesibilidad marca algo, se corrige en la pieza (contraste, nombre de un botón, un campo sin etiqueta); no se quita la revisión.

- [ ] **Step 15: Mirar las pantallas.** `P dev` y abrir en el navegador `http://reservas.localhost:3000` (con las herramientas de desarrollo a 390 px y luego a 1440 px). Comparar contra las capturas del prototipo: bienvenida, «Entra para apartar tu lugar», «Escribe tu código», «¿Cómo te llamas?» y, en computadora, «¿Qué quieres hacer?» y «Entra a tu cuenta». El código sale en la terminal de `P dev`. Corregir lo que no coincida (tamaños, márgenes, alturas). Detener `P dev`.

- [ ] **Step 16: Revisar.**

Run: `P test tests/alumna-entry.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 17: Commit.**

```bash
git add src/lib/alumna/auth-messages.ts src/components/alumna/vitrina.tsx src/app/alumna/entrar "src/app/alumna/(app)" tests/alumna-entry.test.ts tests/e2e/alumna.setup.ts tests/e2e/entrar.alumna.ts
git commit -m "Alumnas: entrar con Google o con un código, y sus datos la primera vez"
```

---

### Task 12: El armazón, el menú desde una sola lista y Tu cuenta

Spec, sección 5: con menos de 1024 px, la barra de abajo (Reservar, Mis clases, Paquetes, Cuenta); desde 1024 px, el menú lateral claro con el contenido en una hoja. Decide el ancho de la ventana.

Referencias: `shots\cel2\cuenta.png` y `cuenta-fin.png` (celular: la barra y Tu cuenta) y `shots\app\horario.png` (computadora: el menú y la hoja). Código del prototipo: `.dock` en `cel2\p3.js` con el ajuste de `c9.js`; `lateral()` y las reglas `.lat-m`, `.lm-*` y `.lat-c` en `app\index.html`.

Lo que queda decidido aquí:

- **La barra principal** (`NAV`) trae ya sus tres secciones, aunque `/mis-clases` y `/paquetes` lleguen con el 2c y el 2d: así esos paquetes no tocan el armazón.
- **El menú de la cuenta** (`MENU`) empieza vacío. Cada paquete agrega su renglón a esa lista y sale solo en los dos lados: en Tu cuenta (celular, cuatro grupos) y en el menú lateral (computadora, dos grupos).
- **Huecos:** `pass` (el pase «Tu paquete», 2c) y `bell` (la campana, 2e). Se pasan a `AlumnaShell` desde `src/app/alumna/(app)/layout.tsx`. El menú lateral lleva `data-collapsed` y la clase `group/menu`, para que el pase se dibuje chico cuando el menú está recogido (`group-data-collapsed/menu:`).
- **El menú lateral se recoge** con su botón, y solo en ventanas de menos de 1400 px si ella no ha elegido. La elección se guarda en la cookie `luma-menu`, que el servidor lee para pintarlo ya en su lugar.
- **Diferencia con el prototipo**, por accesibilidad: los renglones del menú lateral miden 44 px (prototipo: 40). El círculo con su inicial va en carbón, como en el prototipo (`.lm-yo i`).

**Files:**
- Create: `src/lib/alumna/menu.ts`
- Create: `src/components/alumna/use-sign-out.ts`
- Create: `src/components/alumna/sign-out-button.tsx`
- Create: `src/components/alumna/dock.tsx`
- Create: `src/components/alumna/side-menu.tsx`
- Create: `src/components/alumna/shell.tsx`
- Modify: `src/app/alumna/(app)/layout.tsx`
- Create: `src/app/alumna/(app)/cuenta/page.tsx`
- Test: `tests/alumna-menu.test.ts`
- Test: `tests/e2e/armazon.alumna.ts`

- [ ] **Step 1: Prueba de las listas, que falla.** Crear `tests/alumna-menu.test.ts`:

```ts
import { Bell, User } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_NAV, NAV, desktopMenu, isCurrent, menuGroups, type MenuGroup, type MenuItem } from '@/lib/alumna/menu';

const row = (id: string, group: MenuGroup, order: number): MenuItem => ({ id, group, href: `/cuenta/${id}`, title: id, detail: '', icon: id === 'avisos' ? Bell : User, order });

describe('la barra principal', () => {
  it('trae Horario, Mis clases y Paquetes, con su nombre corto para la barra de abajo', () => {
    expect(NAV.map((n) => [n.href, n.label, n.dock])).toEqual([
      ['/', 'Horario', 'Reservar'],
      ['/mis-clases', 'Mis clases', 'Mis clases'],
      ['/paquetes', 'Paquetes', 'Paquetes'],
    ]);
    expect(ACCOUNT_NAV).toMatchObject({ href: '/cuenta', dock: 'Cuenta' });
  });

  it.each([
    ['/', '/'],
    ['/clase/8f0c', '/'],
    ['/mis-clases', '/mis-clases'],
    ['/mis-clases/camino', '/mis-clases'],
    ['/congelar', '/mis-clases'],
    ['/paquetes', '/paquetes'],
    ['/cuenta', '/cuenta'],
    ['/cuenta/datos', '/cuenta'],
    ['/avisos', '/cuenta'],
  ])('en %s se enciende %s', (pathname, href) => {
    const on = [...NAV, ACCOUNT_NAV].filter((item) => isCurrent(pathname, item)).map((item) => item.href);
    expect(on).toEqual([href]);
  });

  it('una dirección parecida no enciende nada', () => {
    expect([...NAV, ACCOUNT_NAV].filter((item) => isCurrent('/paquetes-de-regalo', item))).toEqual([]);
  });
});

describe('el menú de la cuenta', () => {
  const items = [row('pol', 'ayuda', 20), row('avisos', 'tu', 30), row('datos', 'tu', 10), row('pagos', 'compras', 10), row('instalar', 'ayuda', 10)];

  it('en celular va en sus grupos, en orden, y sin los que están vacíos', () => {
    expect(menuGroups(items).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Tú', ['datos', 'avisos']],
      ['Tus compras', ['pagos']],
      ['Ayuda', ['instalar', 'pol']],
    ]);
  });

  it('en computadora los cuatro grupos se juntan en dos', () => {
    expect(desktopMenu(items).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Mi cuenta', ['datos', 'avisos', 'pagos']],
      ['LÜMA', ['instalar', 'pol']],
    ]);
  });

  it('sin renglones no hay grupos', () => {
    expect(menuGroups([])).toEqual([]);
    expect(desktopMenu([])).toEqual([]);
  });
});
```

Run: `P test tests/alumna-menu.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/menu'».

- [ ] **Step 2: Las listas.** Crear `src/lib/alumna/menu.ts`:

```ts
import { CalendarDays, CreditCard, Layers, Ticket, User, type LucideIcon } from 'lucide-react';

/*
 * Lo que arma el armazón de la app de la alumna: la barra principal y el menú de la cuenta.
 * De aquí salen la barra de abajo (celular), el menú lateral (computadora) y la pantalla Tu cuenta.
 */

export type NavItem = {
  href: string;
  /** En el menú lateral. */
  label: string;
  /** En la barra de abajo del celular. */
  dock: string;
  /** En el menú lateral recogido. */
  collapsed: string;
  icon: LucideIcon;
  /** Otro ícono para la barra de abajo, si el prototipo lo trae distinto. */
  dockIcon?: LucideIcon;
  /** Otras direcciones que también son de esta sección. */
  also?: string[];
};

/** Las tres secciones. Sus pantallas llegan con el 2c (Horario y Paquetes) y el 2d (Mis clases). */
export const NAV: NavItem[] = [
  { href: '/', label: 'Horario', dock: 'Reservar', collapsed: 'Horario', icon: CalendarDays, also: ['/clase'] },
  { href: '/mis-clases', label: 'Mis clases', dock: 'Mis clases', collapsed: 'Clases', icon: Ticket, also: ['/congelar'] },
  { href: '/paquetes', label: 'Paquetes', dock: 'Paquetes', collapsed: 'Paquetes', icon: CreditCard, dockIcon: Layers },
];

/** La cuarta de la barra de abajo. En computadora su papel lo hace el menú lateral. */
export const ACCOUNT_NAV = { href: '/cuenta', dock: 'Cuenta', icon: User, also: ['/avisos'] };

/** ¿Esta sección es la de la pantalla que se está viendo? */
export function isCurrent(pathname: string, item: { href: string; also?: string[] }): boolean {
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  const own = item.href === '/' ? pathname === '/' : under(item.href);
  return own || (item.also ?? []).some(under);
}

export type MenuGroup = 'tu' | 'compras' | 'compartir' | 'ayuda';

export type MenuItem = {
  id: string;
  group: MenuGroup;
  href: string;
  /** En Tu cuenta (celular): «Mis datos». */
  title: string;
  /** Debajo del título, en Tu cuenta: «Tu nombre, tu correo, tu teléfono y tu salud». */
  detail: string;
  /** En el menú lateral, si se llama distinto: «Llévala en tu celular». */
  desktopTitle?: string;
  /** En el menú lateral recogido: «Datos». */
  collapsed?: string;
  icon: LucideIcon;
  /** Orden dentro de su grupo. */
  order: number;
};

/**
 * El menú de la cuenta. **Cada paquete agrega aquí su renglón** y sale solo en Tu cuenta y en el menú
 * lateral. Así se ve uno (el de Mis datos, que trae el 2f):
 *
 *   { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo, tu teléfono y tu salud', collapsed: 'Datos', icon: User, order: 10 },
 */
export const MENU: MenuItem[] = [];

const GROUPS: { id: MenuGroup; label: string }[] = [
  { id: 'tu', label: 'Tú' },
  { id: 'compras', label: 'Tus compras' },
  { id: 'compartir', label: 'Para compartir' },
  { id: 'ayuda', label: 'Ayuda' },
];

/** En computadora los cuatro grupos se juntan en dos. */
const DESKTOP_GROUPS: { label: string; groups: MenuGroup[] }[] = [
  { label: 'Mi cuenta', groups: ['tu', 'compras'] },
  { label: 'LÜMA', groups: ['compartir', 'ayuda'] },
];

const inGroup = (items: MenuItem[], group: MenuGroup) => items.filter((i) => i.group === group).sort((a, b) => a.order - b.order);

/** Tu cuenta (celular): los grupos con sus renglones en orden. Un grupo vacío no sale. */
export function menuGroups(items: MenuItem[] = MENU): { id: MenuGroup; label: string; items: MenuItem[] }[] {
  return GROUPS.map((g) => ({ ...g, items: inGroup(items, g.id) })).filter((g) => g.items.length > 0);
}

/** El menú lateral (computadora). */
export function desktopMenu(items: MenuItem[] = MENU): { label: string; items: MenuItem[] }[] {
  return DESKTOP_GROUPS.map((g) => ({ label: g.label, items: g.groups.flatMap((group) => inGroup(items, group)) })).filter((g) => g.items.length > 0);
}

/** La cookie que recuerda si el menú lateral está abierto o recogido. */
export const MENU_COOKIE = 'luma-menu';
export type MenuChoice = 'open' | 'closed' | null;
```

Run: `P test tests/alumna-menu.test.ts`
Expected: PASS.

- [ ] **Step 3: Pruebas de navegador, que fallan.** Crear `tests/e2e/armazon.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, CARLA, SOFIA, esComputadora, escribirCodigo, pedirCodigo, ready, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El armazón', () => {
  test.use({ storageState: ALUMNA });

  test('barra de abajo en celular, menú lateral en computadora', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
    const menu = page.getByRole('complementary', { name: 'Menú' });
    if (esComputadora(page)) {
      await expect(menu).toBeVisible();
      await expect(menu.getByRole('link', { name: 'Horario' })).toHaveAttribute('aria-current', 'page');
      await expect(menu.getByRole('link', { name: 'Mis clases' })).toBeVisible();
      await expect(menu.getByRole('link', { name: 'Paquetes' })).toBeVisible();
      await expect(menu.getByText('Sofía Martínez')).toBeVisible();
    } else {
      await expect(menu).toBeHidden();
      const barra = page.getByRole('navigation', { name: 'Secciones' });
      await expect(barra.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
      for (const nombre of ['Mis clases', 'Paquetes', 'Cuenta']) await expect(barra.getByRole('link', { name: nombre })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('Tu cuenta: su correo y cerrar sesión', async ({ page }) => {
    await visit(page, '/cuenta');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();
    await expect(main.getByText(SOFIA)).toBeVisible();
    await expect(main.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    if (!esComputadora(page)) {
      await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
    }
    await revisarAccesibilidad(page);
  });

  test('en computadora, el menú se recoge y se acuerda', async ({ page }) => {
    test.skip(!esComputadora(page), 'El menú lateral solo existe en computadora');
    await visit(page, '/');
    const menu = page.getByRole('complementary', { name: 'Menú' });
    await menu.getByRole('button', { name: 'Recoger el menú' }).click();
    await expect(menu.getByRole('link', { name: 'Clases', exact: true })).toBeVisible();
    await expect(menu.getByText('Sofía Martínez')).toHaveCount(0);
    await page.reload();
    await ready(page);
    await expect(menu.getByRole('button', { name: 'Abrir el menú' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('con sesión, Entrar lleva a donde iba', async ({ page }) => {
    await page.goto('/entrar?volver=/cuenta');
    await expect(page).toHaveURL(/\/cuenta$/);
  });
});

test.describe('Cerrar sesión', () => {
  // Con su propia cuenta: cerrar la sesión de Sofía dejaría sin sesión a las demás pruebas.
  test('entra, regresa a donde iba, y al salir la sesión deja de valer', async ({ page }) => {
    await visit(page, '/entrar?paso=correo&volver=/cuenta');
    await pedirCodigo(page, CARLA);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();

    const donde = esComputadora(page) ? page.getByRole('complementary', { name: 'Menú' }) : page.getByRole('main');
    await donde.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/entrar$/);

    await page.goto('/cuenta');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora armazon`
Expected: FAIL: no hay menú ni barra, y `/cuenta` responde 404.

- [ ] **Step 4: Cerrar sesión.** Crear `src/components/alumna/use-sign-out.ts`:

```ts
'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { NETWORK_ERROR } from '@/lib/messages';

/** Cierra la sesión de este aparato y regresa a la bienvenida. `leaving` mientras espera (para el botón). */
export function useAlumnaSignOut() {
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    const { error } = await alumnaAuthClient.signOut().catch(() => ({ error: {} }));
    if (error) {
      toast.error(NETWORK_ERROR);
      setLeaving(false);
      return;
    }
    // Con la página completa: lo que sigue se pinta ya sin su sesión.
    window.location.assign('/entrar');
  }

  return { signOut, leaving };
}
```

Crear `src/components/alumna/sign-out-button.tsx`:

```tsx
'use client';

import { LogOut } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';

/** «Cerrar sesión» de Tu cuenta (prototipo `cuenta-fin`). */
export function SignOutButton() {
  const { signOut, leaving } = useAlumnaSignOut();
  return (
    <AButton variant="outline" size="lg" block loading={leaving} onClick={signOut}>
      <LogOut aria-hidden />
      Cerrar sesión
    </AButton>
  );
}
```

- [ ] **Step 5: La barra de abajo.** Crear `src/components/alumna/dock.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ACCOUNT_NAV, NAV, isCurrent } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

const ITEMS = [...NAV.map((n) => ({ href: n.href, label: n.dock, icon: n.dockIcon ?? n.icon, also: n.also })), { href: ACCOUNT_NAV.href, label: ACCOUNT_NAV.dock, icon: ACCOUNT_NAV.icon, also: ACCOUNT_NAV.also }];

/**
 * La barra de abajo del celular (prototipo: `.dock` en cel2\p3.js con el ajuste claro de c9.js). El espacio
 * que ocupa lo deja el contenido con --a-bottom (src/app/alumna/alumna.css).
 */
export function Dock() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+6px)] z-30 flex h-[66px] rounded-[26px] bg-[rgba(255,253,248,.96)] p-1.5 text-muted-foreground shadow-[0_0_0_1px_var(--line),0_18px_36px_-16px_rgba(70,48,24,.5)] lg:hidden"
    >
      {ITEMS.map(({ href, label, icon: Icon, also }) => {
        const on = isCurrent(pathname, { href, also });
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] rounded-[20px] text-[13px] leading-none font-medium outline-none',
              'transition-[background-color,color,transform] duration-(--t-base) active:scale-[.93] focus-visible:ring-2 focus-visible:ring-em motion-reduce:transition-none motion-reduce:active:scale-100',
              on && 'bg-accent text-accent-foreground',
            )}
          >
            <Icon aria-hidden className="size-[22px]" strokeWidth={1.7} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
```

- [ ] **Step 6: El menú lateral.** Crear `src/components/alumna/side-menu.tsx`:

```tsx
'use client';

import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, type ReactNode } from 'react';
import { Logo } from '@/components/alumna/logo';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';
import { NAV, desktopMenu, isCurrent } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

const ROW = [
  'flex min-h-11 min-w-0 items-center gap-3 rounded-(--r-m) px-2.5 text-[15px] leading-[1.15] font-medium whitespace-nowrap text-muted-foreground outline-none',
  'transition-colors duration-(--t-base) hover:bg-ink/7 hover:text-ink focus-visible:ring-2 focus-visible:ring-em motion-reduce:transition-none',
  'aria-[current=page]:bg-surface aria-[current=page]:font-semibold aria-[current=page]:text-ink aria-[current=page]:shadow-[0_1px_2px_rgba(70,48,24,.14)]',
].join(' ');
/** Recogido: el ícono arriba y el nombre corto abajo. */
const ROW_COLLAPSED = 'min-h-[46px] flex-col justify-center gap-0.5 px-0.5 py-1 text-[11.5px] leading-[1.3] font-semibold';
const ICON_BUTTON = 'grid size-11 shrink-0 place-items-center rounded-(--r-m) text-muted-foreground outline-none hover:bg-ink/7 hover:text-ink focus-visible:ring-2 focus-visible:ring-em';

type Props = {
  alumna: { name: string; lastName: string };
  collapsed: boolean;
  onToggle: () => void;
  /** El pase «Tu paquete» (lo pone el 2c). */
  pass?: ReactNode;
};

/**
 * El menú lateral de computadora, claro y pegado al borde (prototipo: `lateral()` y `.lat-m` en app\index.html).
 * Recogido mide 84 px. Lleva `group/menu` y `data-collapsed` para que el pase se dibuje chico cuando está recogido.
 */
export function SideMenu({ alumna, collapsed, onToggle, pass }: Props) {
  const pathname = usePathname();
  const { signOut, leaving } = useAlumnaSignOut();
  const toggleLabel = collapsed ? 'Abrir el menú' : 'Recoger el menú';

  return (
    <aside aria-label="Menú" data-collapsed={collapsed ? '' : undefined} className="group/menu sticky top-0 hidden h-dvh flex-col gap-1 overflow-x-hidden overflow-y-auto px-3 pt-3.5 pb-3 text-ink lg:flex">
      <div className={cn('flex min-h-11 shrink-0 items-center justify-between gap-2 pl-2.5', collapsed && 'flex-col justify-center pt-1.5 pl-0')}>
        <Logo className={collapsed ? 'h-[13px]' : 'h-[22px]'} />
        <button type="button" onClick={onToggle} aria-expanded={!collapsed} aria-label={toggleLabel} title={toggleLabel} className={ICON_BUTTON}>
          {collapsed ? <ChevronRight aria-hidden className="size-[18px]" /> : <ChevronLeft aria-hidden className="size-[18px]" />}
        </button>
      </div>

      <nav aria-label="Secciones" className={cn('grid shrink-0 gap-0.5', collapsed ? 'mt-1' : 'mt-2')}>
        {NAV.map(({ href, label, collapsed: short, icon: Icon, also }) => (
          <Link key={href} href={href} aria-current={isCurrent(pathname, { href, also }) ? 'page' : undefined} title={collapsed ? label : undefined} className={cn(ROW, 'min-h-[46px] text-base font-semibold text-ink', collapsed && ROW_COLLAPSED)}>
            <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.7} />
            <span className="min-w-0 truncate">{collapsed ? short : label}</span>
          </Link>
        ))}
        {desktopMenu().map((group) => (
          <Fragment key={group.label}>
            {collapsed ? (
              <hr className="mx-3.5 my-[7px] border-border" />
            ) : (
              <p className="px-2.5 pt-3.5 pb-[5px] text-[11px] leading-tight font-semibold tracking-[.12em] text-muted-foreground uppercase">{group.label}</p>
            )}
            {group.items.map(({ id, href, title, desktopTitle, collapsed: short, icon: Icon }) => {
              const name = desktopTitle ?? title;
              return (
                <Link key={id} href={href} aria-current={isCurrent(pathname, { href }) ? 'page' : undefined} title={collapsed ? name : undefined} className={cn(ROW, collapsed && ROW_COLLAPSED)}>
                  <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.7} />
                  <span className="min-w-0 truncate">{collapsed ? (short ?? name) : name}</span>
                </Link>
              );
            })}
          </Fragment>
        ))}
      </nav>

      <div className="mt-auto grid shrink-0 gap-2.5 pt-3">
        {pass}
        <div className={cn('flex min-h-[50px] items-center gap-2.5 border-t border-border pt-2 pl-2', collapsed && 'justify-center pl-0')}>
          {collapsed ? null : (
            <>
              {/* En carbón, como en el prototipo (.lm-yo i). */}
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-heading text-[15px] leading-none text-background">
                {alumna.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-[14.5px] leading-tight font-semibold">
                {alumna.name} {alumna.lastName}
              </span>
            </>
          )}
          <button type="button" onClick={signOut} disabled={leaving} aria-label="Cerrar sesión" title="Cerrar sesión" className={ICON_BUTTON}>
            <LogOut aria-hidden className="size-[19px]" />
          </button>
        </div>
      </div>
    </aside>
  );
}
```

- [ ] **Step 7: El armazón.** Crear `src/components/alumna/shell.tsx`:

```tsx
'use client';

import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Dock } from '@/components/alumna/dock';
import { SideMenu } from '@/components/alumna/side-menu';
import { MENU_COOKIE, type MenuChoice } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

/** Por debajo de 1400 px el menú lateral se recoge solo, si ella no ha elegido. */
const NARROW_MQ = '(width < 87.5rem)';

function subscribeNarrow(onChange: () => void) {
  const mq = window.matchMedia(NARROW_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

type Props = {
  alumna: { name: string; lastName: string };
  /** Lo que eligió antes (cookie `luma-menu`), para pintar el menú ya en su lugar. */
  menu: MenuChoice;
  /** El pase «Tu paquete» del menú lateral (lo pone el 2c). */
  pass?: ReactNode;
  /** La campana, en la esquina de la hoja en computadora (la pone el 2e). */
  bell?: ReactNode;
  children: ReactNode;
};

/**
 * El armazón de la app de la alumna. Celular: el contenido y la barra de abajo. Computadora (desde 1024 px):
 * el menú lateral pegado al borde y el contenido en una hoja que llena el resto, con un ancho máximo de
 * 1280 px centrado (prototipo: `.marco.lat` y `.lat-c` en app\index.html). Nada crece con el monitor.
 */
export function AlumnaShell({ alumna, menu, pass, bell, children }: Props) {
  const [choice, setChoice] = useState<MenuChoice>(menu);
  const narrow = useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_MQ).matches,
    () => false,
  );
  const collapsed = choice ? choice === 'closed' : narrow;

  function toggle() {
    const next = collapsed ? 'open' : 'closed';
    setChoice(next);
    document.cookie = `${MENU_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div data-alumna-shell className={cn('min-h-dvh bg-background lg:grid lg:bg-(--a-mesa)', collapsed ? 'lg:grid-cols-[84px_minmax(0,1fr)]' : 'lg:grid-cols-[248px_minmax(0,1fr)]')}>
      <SideMenu alumna={alumna} collapsed={collapsed} onToggle={toggle} pass={pass} />
      <div className="relative min-w-0 lg:my-3 lg:mr-3 lg:min-h-[calc(100dvh-24px)] lg:overflow-clip lg:rounded-[18px] lg:bg-background lg:shadow-[0_1px_2px_rgba(70,48,24,.06),0_14px_34px_-24px_rgba(70,48,24,.4)]">
        {bell ? <div className="absolute top-[18px] right-6 z-10 hidden lg:block">{bell}</div> : null}
        <main className="mx-auto w-full max-w-[1280px] pb-(--a-bottom)">{children}</main>
      </div>
      <Dock />
    </div>
  );
}
```

- [ ] **Step 8: Ponerlo en el layout.** Reemplazar todo `src/app/alumna/(app)/layout.tsx` por:

```tsx
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AlumnaShell } from '@/components/alumna/shell';
import { MENU_COOKIE } from '@/lib/alumna/menu';
import { getAlumna } from '@/lib/alumna/session';

/**
 * Las pantallas de la app, dentro del armazón. Sin cuenta no hay armazón: cada página decide (la vitrina
 * o mandar a Entrar). Con cuenta y sin sus datos, primero «¿Cómo te llamas?».
 * Aquí se pasan los huecos del armazón: `pass` (el pase «Tu paquete», 2c) y `bell` (la campana, 2e).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (!alumna) return children;
  if (!alumna.profileComplete) redirect('/entrar');
  const menu = (await cookies()).get(MENU_COOKIE)?.value;
  return (
    <AlumnaShell alumna={{ name: alumna.name, lastName: alumna.lastName }} menu={menu === 'open' || menu === 'closed' ? menu : null}>
      {children}
    </AlumnaShell>
  );
}
```

- [ ] **Step 9: Tu cuenta.** Crear `src/app/alumna/(app)/cuenta/page.tsx`:

```tsx
import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/alumna/logo';
import { SignOutButton } from '@/components/alumna/sign-out-button';
import { db } from '@/db';
import { menuGroups } from '@/lib/alumna/menu';
import { requireAlumna } from '@/lib/alumna/session';
import { getSetting } from '@/lib/settings/service';

export const metadata: Metadata = { title: 'Tu cuenta' };

/**
 * Tu cuenta (prototipos `cuenta` y `cuenta-fin`): el menú del celular. Los renglones salen de MENU
 * (src/lib/alumna/menu.ts): cada paquete agrega el suyo. En computadora nada lleva aquí: su papel lo
 * hace el menú lateral.
 */
export default async function CuentaPage() {
  const alumna = await requireAlumna();
  const address = (await getSetting(db, 'direccion'))?.value;
  const studio = ['LÜMA Pilates', address?.direccion, address?.ciudad].filter(Boolean).join(' · ');

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-5 pt-[calc(env(safe-area-inset-top)+14px)] pb-6 lg:px-10 lg:pt-10">
      <Logo className="h-[18px] self-start lg:hidden" />
      <header className="mt-3 lg:mt-0">
        <p className="flex items-center gap-2.5 text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase before:h-px before:w-7 before:shrink-0 before:bg-current before:opacity-60 before:content-['']">
          <span className="min-w-0 truncate">{alumna.email}</span>
        </p>
        <h1 className="mt-2 text-[40px]">
          Tu <em className="hl">cuenta</em>
        </h1>
      </header>

      {/* El pase «Tu paquete» va aquí (lo pone el 2c). */}

      {menuGroups().map((group) => (
        <section key={group.id} aria-labelledby={`grupo-${group.id}`}>
          <h2 id={`grupo-${group.id}`} className="mb-2 px-1 font-sans text-[13px] leading-tight font-semibold tracking-[.12em] text-muted-foreground uppercase">
            {group.label}
          </h2>
          <div className="overflow-hidden rounded-[22px] bg-surface shadow-[0_0_0_1px_var(--line)]">
            {group.items.map((item) => (
              <Link key={item.id} href={item.href} className="flex min-h-16 items-center gap-3.5 px-4 py-3 outline-none not-first:border-t not-first:border-border hover:bg-tint focus-visible:bg-tint">
                <item.icon aria-hidden className="size-[22px] shrink-0" strokeWidth={1.7} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.title}</span>
                  <span className="block text-muted-foreground">{item.detail}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <SignOutButton />
      <p className="text-center text-sm text-muted-foreground">{studio}</p>
    </div>
  );
}
```

- [ ] **Step 10: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora armazon entrar`
Expected: PASS. En `armazon`, 9 pasan y 1 se salta (el menú que se recoge, en celular). `entrar` sigue en verde con el armazón puesto.

Si en `/mis-clases` se enciende «Horario» en vez de «Mis clases»: `usePathname()` está dando la ruta de adentro (`/alumna/…`) y no la que ve la alumna. Leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-pathname.md` (reescrituras) y, si hace falta, quitar el prefijo `/alumna` en `Dock` y `SideMenu` antes de llamar a `isCurrent`.

- [ ] **Step 11: Mirar las pantallas.** `P dev`, entrar por `http://reservas.localhost:3000` y comparar a 390 px contra `shots\cel2\cuenta-fin.png` (la barra, el título, «Cerrar sesión» y el pie; sin renglones todavía) y a 1440 px contra `shots\app\horario.png` (el menú a la izquierda, la hoja con esquinas de 18 px y 12 px de margen, el nombre abajo). Achicar la ventana a menos de 1400 px: el menú se recoge solo. Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 12: Revisar.**

Run: `P test tests/alumna-menu.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 13: Commit.**

```bash
git add src/lib/alumna/menu.ts src/components/alumna "src/app/alumna/(app)" tests/alumna-menu.test.ts tests/e2e/armazon.alumna.ts
git commit -m "Alumnas: el armazón de celular y de computadora, con el menú desde una sola lista"
```

---

### Task 13: La hoja «Cuéntanos de tu salud»

Prototipo `salud` (`shots\cel2\salud.png`; hoja `salud` en `cel2\r2.js`). En computadora es una ventana con los mismos campos.

- «Guardar» está apagado hasta marcar el permiso. La casilla empieza siempre sin marcar, también al actualizar: cada vez que guarda, lo confirma.
- Cerrarla con la ✕ es saltarla («Si prefieres, díselo a tu coach al llegar»).
- «¿Estás embarazada?» empieza en «No», como el prototipo.

El 2c la abre antes de confirmar la primera reserva (`needsHealthPrompt`) y el 2f desde `/cuenta/salud`. En el 2b solo se monta en `/prueba-salud`, una página de prueba que no existe en producción (como `src/app/panel/vista-previa-prueba`). **El 2c la borra cuando ponga la hoja en su lugar.**

**Files:**
- Create: `src/components/alumna/health-sheet.tsx`
- Create: `src/app/alumna/prueba-salud/page.tsx`
- Create: `src/app/alumna/prueba-salud/health-demo.tsx`
- Test: `tests/e2e/salud.alumna.ts`

- [ ] **Step 1: Prueba de navegador, que falla.** Crear `tests/e2e/salud.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, ready, revisarAccesibilidad, visit } from './alumna-helpers';

// La hoja se prueba en /prueba-salud hasta que el 2c la abra antes de la primera reserva.
test.describe('Cuéntanos de tu salud', () => {
  test.use({ storageState: ALUMNA });

  test('para guardar hay que dar el permiso, y los datos quedan', async ({ page }) => {
    await visit(page, '/prueba-salud');
    await page.getByRole('button', { name: 'Abrir la hoja' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Cuéntanos de tu salud.' })).toBeVisible();
    await expect(hoja.getByText('Solo lo ven tu coach y la gerencia')).toBeVisible();
    await revisarAccesibilidad(page);

    const guardar = hoja.getByRole('button', { name: 'Guardar' });
    await expect(guardar).toBeDisabled();
    await hoja.getByLabel('¿Alguna lesión o molestia?').fill('Rodilla derecha operada en 2024');
    await hoja.getByRole('button', { name: 'Sí' }).click();
    await hoja.getByLabel('En una emergencia').fill('Laura Martínez');
    await hoja.getByLabel('Su celular').fill('998 310 2244');
    await hoja.getByRole('checkbox', { name: /Acepto que LÜMA guarde estos datos de salud/ }).click();
    await expect(guardar).toBeEnabled();
    await guardar.click();
    await expect(page.getByRole('status').filter({ hasText: 'Guardada' })).toBeVisible();

    await page.reload();
    await ready(page);
    await expect(page.getByText('Falta pedirle lo de salud: no')).toBeVisible();
    await page.getByRole('button', { name: 'Abrir la hoja' }).click();
    await expect(hoja.getByLabel('¿Alguna lesión o molestia?')).toHaveValue('Rodilla derecha operada en 2024');
    await expect(hoja.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
    await expect(hoja.getByLabel('Su celular')).toHaveValue('+52 998 310 2244');
    // Al actualizar, el permiso se confirma otra vez.
    await expect(hoja.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  test('cerrarla sin llenarla la salta', async ({ page }) => {
    await visit(page, '/prueba-salud');
    await page.getByRole('button', { name: 'Abrir la hoja' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saltada' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora salud`
Expected: FAIL: `/prueba-salud` responde 404.

- [ ] **Step 2: La hoja.** Crear `src/components/alumna/health-sheet.tsx`:

```tsx
'use client';

import { useState, type FormEvent } from 'react';
import { saveHealthAction, skipHealthAction } from '@/app/alumna/_acciones/salud';
import { AButton } from '@/components/alumna/button';
import { AField } from '@/components/alumna/field';
import { ASheet, ASheetBody, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Health } from '@/lib/alumna/health';
import { HEALTH_CONSENT_TEXT, PRIVACY_URL } from '@/lib/alumna/legal';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';

const CHOICE =
  'min-h-12 rounded-(--r-m) bg-surface text-base font-medium shadow-[inset_0_0_0_1px_var(--field)] outline-none transition-colors duration-(--t-fast) focus-visible:ring-2 focus-visible:ring-em focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none';

type Props = {
  open: boolean;
  /** Lo que ya tenía guardado, para actualizarlo. La primera vez, nada. */
  initial?: Health | null;
  /** La guardó, o la cerró sin llenarla. En los dos casos ya no se le vuelve a pedir. */
  onDone: (result: 'saved' | 'skipped') => void;
};

/**
 * «Cuéntanos de tu salud» (prototipo `salud`): hoja en celular, ventana en computadora. Sin marcar el
 * permiso no se puede guardar. Lo escrito aquí nunca se manda a console.* (ver src/lib/alumna/health.ts).
 */
export function HealthSheet({ open, initial, onDone }: Props) {
  const [injury, setInjury] = useState(initial?.injury ?? '');
  const [pregnant, setPregnant] = useState(initial?.pregnant ?? false);
  const [emergencyName, setEmergencyName] = useState(initial?.emergencyName ?? '');
  const [emergencyPhone, setEmergencyPhone] = useState(initial?.emergencyPhone ?? '');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await saveHealthAction({ injury, pregnant, emergencyName, emergencyPhone, consent }).catch(() => ({ ok: false as const, message: NETWORK_ERROR, field: undefined }));
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.field, message: result.message });
      return;
    }
    setConsent(false);
    onDone('saved');
  }

  async function skip() {
    // Si no se pudo anotar, la hoja se cierra igual: se le volverá a ofrecer la próxima vez.
    await skipHealthAction().catch(() => undefined);
    onDone('skipped');
  }

  const general = error && (!error.field || !['injury', 'emergencyName', 'emergencyPhone'].includes(error.field)) ? error.message : null;
  return (
    <ASheet open={open} onClose={busy ? undefined : skip}>
      <ASheetHeader
        eyebrow="Solo lo ven tu coach y la gerencia"
        title={
          <>
            Cuéntanos de tu <em className="hl">salud.</em>
          </>
        }
      />
      <ASheetBody>
        <form id="salud" onSubmit={save} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="salud-lesion">¿Alguna lesión o molestia?</Label>
            <Textarea
              id="salud-lesion"
              rows={3}
              maxLength={500}
              value={injury}
              onChange={(e) => setInjury(e.target.value)}
              aria-invalid={errorOf('injury') ? true : undefined}
              aria-describedby={errorOf('injury') ? 'salud-lesion-error' : undefined}
              className="min-h-[84px] text-[17px] lg:text-base"
            />
            {errorOf('injury') ? (
              <p id="salud-lesion-error" role="alert" className="text-[15px] font-medium text-err">
                {errorOf('injury')}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <span id="salud-embarazo" className="text-[15px] leading-snug font-medium">
              ¿Estás embarazada?
            </span>
            <div role="group" aria-labelledby="salud-embarazo" className="grid grid-cols-2 gap-2">
              {(
                [
                  [false, 'No'],
                  [true, 'Sí'],
                ] as const
              ).map(([value, label]) => (
                <button key={label} type="button" aria-pressed={pregnant === value} onClick={() => setPregnant(value)} className={cn(CHOICE, pregnant === value && 'bg-em text-surface shadow-none')}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <AField id="salud-contacto" label="En una emergencia" autoComplete="off" maxLength={80} value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} error={errorOf('emergencyName')} />
            <AField id="salud-contacto-celular" label="Su celular" type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} error={errorOf('emergencyPhone')} />
          </div>

          <label className="flex items-start gap-3 text-[15px] leading-[1.45]">
            <Checkbox checked={consent} onCheckedChange={(checked) => setConsent(checked === true)} className="mt-0.5 data-checked:border-em data-checked:bg-em" />
            <span>
              {HEALTH_CONSENT_TEXT}{' '}
              <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="font-medium text-em underline decoration-1 underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-em">
                Aviso de privacidad
              </a>
            </span>
          </label>

          {general ? (
            <p role="alert" className="rounded-[14px] bg-err-soft px-4 py-3 font-medium text-err-ink">
              {general}
            </p>
          ) : null}
        </form>
      </ASheetBody>
      <ASheetFooter>
        <AButton type="submit" form="salud" size="lg" block loading={busy} disabled={!consent}>
          Guardar
        </AButton>
        <p>Si prefieres, díselo a tu coach al llegar.</p>
      </ASheetFooter>
    </ASheet>
  );
}
```

- [ ] **Step 3: La página de prueba.** Crear `src/app/alumna/prueba-salud/health-demo.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { HealthSheet } from '@/components/alumna/health-sheet';
import type { Health } from '@/lib/alumna/health';

export function HealthDemo({ pending, initial }: { pending: boolean; initial: Health | null }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState('');
  return (
    <main className="mx-auto flex max-w-md flex-col items-start gap-4 p-6">
      <h1 className="text-3xl">Prueba de la hoja de salud</h1>
      <p>Falta pedirle lo de salud: {pending ? 'sí' : 'no'}</p>
      <AButton onClick={() => setOpen(true)}>Abrir la hoja</AButton>
      <p role="status">{result}</p>
      <HealthSheet
        open={open}
        initial={initial}
        onDone={(done) => {
          setOpen(false);
          setResult(done === 'saved' ? 'Guardada' : 'Saltada');
        }}
      />
    </main>
  );
}
```

Crear `src/app/alumna/prueba-salud/page.tsx`:

```tsx
// Página de prueba de la hoja «Cuéntanos de tu salud» (tests/e2e/salud.alumna.ts). El 2c abre la hoja antes de
// la primera reserva y borra esta página; mientras, es el único lugar donde se monta.
// Solo en desarrollo: en producción no existe.
import { notFound } from 'next/navigation';
import { db } from '@/db';
import { getHealth, needsHealthPrompt } from '@/lib/alumna/health';
import { requireAlumna } from '@/lib/alumna/session';
import { HealthDemo } from './health-demo';

export const dynamic = 'force-dynamic';

export default async function PruebaSaludPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  const alumna = await requireAlumna();
  return <HealthDemo pending={needsHealthPrompt(alumna)} initial={await getHealth(db, alumna.id)} />;
}
```

- [ ] **Step 4: Correr la prueba.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora salud`
Expected: PASS, 4 pruebas (2 por ancho).

- [ ] **Step 5: Mirar la hoja.** `P dev`, entrar por `http://reservas.localhost:3000` y abrir `/prueba-salud`. Comparar a 390 px contra `shots\cel2\salud.png`: el antetítulo, los dos botones de «¿Estás embarazada?», los dos campos del contacto en un renglón, la casilla con su texto y «Guardar» apagado. A 1440 px es una ventana al centro. Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 6: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

Run: `grep -rn "console\." src/components/alumna/health-sheet.tsx src/app/alumna/prueba-salud`
Expected: ninguna línea.

- [ ] **Step 7: Commit.**

```bash
git add src/components/alumna/health-sheet.tsx src/app/alumna/prueba-salud tests/e2e/salud.alumna.ts
git commit -m "Alumnas: la hoja «Cuéntanos de tu salud»"
```

---

### Task 14: App instalable: manifiesto, íconos y service worker

Leer antes `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`.

Spec, secciones 2 y 6:

- El manifiesto y el service worker **solo se sirven por la dirección de la alumna**. Por eso no van en `src/app/manifest.ts` ni en `public/sw.js` (saldrían en las dos): son rutas dentro de `src/app/alumna/` y el proxy las trae desde `/manifest.webmanifest` y `/sw.js` (ya está en `routeFor`, tarea 2).
- El service worker es mínimo: enseña una pantalla de «Sin conexión» cuando no hay red. No guarda el horario. Recibir los avisos (push) lo agrega el 2e.
- La pantalla de «Sin conexión» va completa en un solo archivo, con sus estilos dentro: sin red no se pueden pedir los de la app.
- El ícono es el provisional de `scripts/hacer-iconos.ts` (la Ü en tierra) hasta que elijan las dueñas.
- La guía «Pon LÜMA en tu inicio» y el aviso para instalar son del 2f.

**Files:**
- Create: `src/app/alumna/manifest.webmanifest/route.ts`
- Create: `src/app/alumna/sw.js/route.ts`
- Create: `src/app/alumna/sin-conexion/route.ts`
- Create: `src/components/alumna/register-sw.tsx`
- Modify: `src/app/alumna/layout.tsx`
- Modify: `scripts/hacer-iconos.ts`
- Create: `public/reservas/icono-192.png`, `icono-512.png`, `icono-maskable-512.png` (los genera el script)
- Test: `tests/e2e/instalable.alumna.ts`

- [ ] **Step 1: Prueba de navegador, que falla.** Crear `tests/e2e/instalable.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { pedir, visit } from './alumna-helpers';

test.describe('App instalable', () => {
  test('la página enlaza su manifiesto, que dice cómo se instala', async ({ page }) => {
    await visit(page, '/entrar');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');

    const res = await pedir(page, '/manifest.webmanifest');
    expect(res.status).toBe(200);
    expect(res.type).toContain('application/manifest+json');
    const manifest = JSON.parse(res.text) as { icons: { src: string; purpose: string }[] };
    expect(manifest).toMatchObject({ name: 'LÜMA Pilates', short_name: 'LÜMA', start_url: '/', scope: '/', display: 'standalone', theme_color: '#f9f3e8' });
    expect(manifest.icons.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);
    for (const icon of manifest.icons) {
      const img = await pedir(page, icon.src);
      expect(img.status, icon.src).toBe(200);
      expect(img.type, icon.src).toContain('image/png');
    }
  });

  test('el service worker se registra', async ({ page }) => {
    await visit(page, '/entrar');
    const sw = await pedir(page, '/sw.js');
    expect(sw.status).toBe(200);
    expect(sw.type).toContain('javascript');
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration('/')));
  });

  test('sin internet, enseña «Sin conexión»', async ({ page, context }) => {
    await visit(page, '/entrar');
    // El service worker toma la página en cuanto se activa (clients.claim).
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto('/cuenta').catch(() => undefined);
    await expect(page.getByRole('heading', { name: 'Sin conexión.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Intentar de nuevo' })).toBeVisible();
    await context.setOffline(false);
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --no-deps --project=alumna-telefono --project=alumna-computadora instalable`
Expected: FAIL: la página no enlaza ningún manifiesto.

- [ ] **Step 2: Los íconos.** En `scripts/hacer-iconos.ts`:

Cambiar el import de `node:fs` por:

```ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
```

Agregar al comentario de arriba, como último renglón de la lista:

```ts
 * - public/reservas/icono-192.png, icono-512.png e icono-maskable-512.png: los del manifiesto de la app de las alumnas.
```

Agregar después de `const app = …`:

```ts
const reservas = (name: string) => new URL(`../public/reservas/${name}`, import.meta.url);
```

Y dentro de `main()`, después de la línea que escribe `apple-icon.png`:

```ts
  // La app de las alumnas (src/app/alumna/manifest.webmanifest): la Ü del logo, a sangre.
  mkdirSync(reservas(''), { recursive: true });
  const full = Buffer.from(svg(0, letter));
  for (const size of [192, 512]) {
    writeFileSync(reservas(`icono-${size}.png`), await sharp(full, { density: 300 }).resize(size, size).png().toBuffer());
  }
  // «maskable»: Android la recorta en círculo o en gota, así que la Ü va más chica (al 75 %) y al centro.
  const masked = Buffer.from(svg(0, `<g transform="translate(64 64) scale(0.75)">${letter}</g>`));
  writeFileSync(reservas('icono-maskable-512.png'), await sharp(masked, { density: 300 }).resize(512, 512).png().toBuffer());
```

Run: `P exec tsx scripts/hacer-iconos.ts`
Expected: aparecen los tres archivos en `public/reservas/`. Abrirlos: la Ü marfil sobre tierra; en la «maskable», más chica.

Run: `git status --short src/app`
Expected: nada. Si marca `icon.svg`, `favicon.ico` o `apple-icon.png` (el script los vuelve a escribir y pueden cambiar unos bytes), descartarlos: `git checkout -- src/app/icon.svg src/app/favicon.ico src/app/apple-icon.png`.

- [ ] **Step 3: El manifiesto.** Crear `src/app/alumna/manifest.webmanifest/route.ts`:

```ts
// El manifiesto de la app instalable. Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde
// /manifest.webmanifest, y por la del panel responde 404.
const MANIFEST = {
  name: 'LÜMA Pilates',
  short_name: 'LÜMA',
  description: 'Reserva tu clase de Pilates Reformer en Cancún.',
  lang: 'es-MX',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#f9f3e8',
  theme_color: '#f9f3e8',
  // El ícono provisional (scripts/hacer-iconos.ts) hasta que elijan las dueñas.
  icons: [
    { src: '/reservas/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/reservas/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/reservas/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

export function GET() {
  return new Response(JSON.stringify(MANIFEST), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
```

- [ ] **Step 4: «Sin conexión».** Crear `src/app/alumna/sin-conexion/route.ts`:

```ts
// La pantalla de «Sin conexión». El service worker la guarda al instalarse y la enseña cuando no hay red.
// Va completa en un solo archivo, con sus estilos dentro: sin red no se pueden pedir los de la app.
const HTML = `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f9f3e8">
<title>Sin conexión · LÜMA Pilates</title>
<style>
  html, body { height: 100%; margin: 0; }
  body { display: grid; place-items: center; padding: 24px; background: #f9f3e8; color: #2c2c2c; font: 400 17px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center; }
  main { max-width: 22rem; }
  h1 { margin: 0 0 12px; font: 400 34px/1.1 Georgia, "Times New Roman", serif; letter-spacing: -0.01em; }
  h1 em { font-style: normal; color: #9c5449; }
  p { margin: 0 0 24px; color: #5b524a; }
  a { display: inline-flex; align-items: center; justify-content: center; min-height: 52px; padding: 0 28px; border-radius: 999px; background: #9c5449; color: #fffdf8; font-weight: 500; text-decoration: none; }
  a:focus-visible { outline: 2px solid #9c5449; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <h1>Sin <em>conexión.</em></h1>
  <p>No pudimos abrir LÜMA. Revisa tu internet e intenta de nuevo.</p>
  <a href="/">Intentar de nuevo</a>
</main>
</body>
</html>`;

export function GET() {
  return new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
```

- [ ] **Step 5: El service worker.** Crear `src/app/alumna/sw.js/route.ts`:

```ts
// El service worker de la app de las alumnas, mínimo (spec, sección 6): enseña «Sin conexión» cuando no hay
// red. No guarda el horario ni ninguna otra pantalla. El 2e le agrega recibir los avisos (push).
// Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde /sw.js.
const SERVICE_WORKER = `
const CACHE = 'luma-sin-conexion-v1';
const OFFLINE = '/sin-conexion';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  // Solo al abrir una pantalla. Todo lo demás va directo a la red.
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE).then((page) => page || Response.error())));
});
`;

export function GET() {
  // no-cache: el navegador revisa en cada visita si cambió.
  return new Response(SERVICE_WORKER, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
```

- [ ] **Step 6: Registrarlo.** Crear `src/components/alumna/register-sw.tsx`:

```tsx
'use client';

import { useEffect } from 'react';

/** Registra el service worker (src/app/alumna/sw.js). Si el navegador no lo admite o algo falla, la app sigue igual. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  }, []);
  return null;
}
```

- [ ] **Step 7: El layout.** En `src/app/alumna/layout.tsx`:

Agregar el import:

```tsx
import { RegisterServiceWorker } from '@/components/alumna/register-sw';
```

Reemplazar `metadata` por:

```tsx
export const metadata: Metadata = {
  title: { default: 'LÜMA Pilates', template: '%s · LÜMA Pilates' },
  description: 'Reserva tu clase de Pilates Reformer en Cancún.',
  manifest: '/manifest.webmanifest',
  // En iPhone, instalada: se abre sin la barra de Safari y con este nombre bajo el ícono.
  appleWebApp: { capable: true, title: 'LÜMA', statusBarStyle: 'default' },
};
```

Y agregar `<RegisterServiceWorker />` después de `<HydrationMarker />`.

- [ ] **Step 8: Correr las pruebas.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --no-deps --project=alumna-telefono --project=alumna-computadora instalable direcciones`
Expected: PASS: 6 de `instalable` y 8 de `direcciones` (que el manifiesto y el service worker siguen dando 404 por la dirección del panel).

Si «sin internet» no pasa porque la página queda en el error del navegador y no en «Sin conexión»: revisar en las herramientas de desarrollo (Aplicación › Service Workers) que el service worker esté activo y que `/sin-conexion` esté guardada en su caché. No quitar la prueba.

- [ ] **Step 9: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 10: Commit.**

```bash
git add src/app/alumna/manifest.webmanifest src/app/alumna/sw.js src/app/alumna/sin-conexion src/app/alumna/layout.tsx src/components/alumna/register-sw.tsx scripts/hacer-iconos.ts public/reservas tests/e2e/instalable.alumna.ts
git commit -m "Alumnas: app instalable, con su manifiesto, sus íconos y «Sin conexión»"
```

---

### Task 15: Fidelidad, README, CI y revisión completa

**Files:**
- Create: `tests/e2e/capturas.alumna.ts`
- Modify: `README.md`
- Modify: `.github/workflows/ci.yml`
- Modify: `..\..\RUTA-EJECUCION-2.md` (fuera del repo, en la carpeta `luma`)

- [ ] **Step 1: Las capturas para comparar.** Crear `tests/e2e/capturas.alumna.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, correoDe, esComputadora, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Capturas de cada pantalla del 2b, para compararlas lado a lado con el prototipo (spec, sección 9, «Fidelidad»).
// No corren con las demás pruebas: solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');

async function foto(page: Page, nombre: string) {
  // A que terminen las entradas (hojas, textos que suben).
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/${nombre}.png` });
}

test('la entrada', async ({ page }) => {
  await visit(page, '/entrar');
  await foto(page, 'inicio');

  // En computadora se compara contra «Crea tu cuenta» (pc-crear.png); en celular, contra la hoja sobre la bienvenida.
  await page.getByRole('button', { name: esComputadora(page) ? 'Crea tu cuenta' : 'Ya tengo cuenta' }).click();
  await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  await foto(page, 'correo');

  await visit(page, '/entrar?paso=correo');
  await pedirCodigo(page, correoDe(page, 'capturas'));
  await page.getByLabel('Tu código de 6 números').fill('4829');
  await foto(page, 'codigo');

  await escribirCodigo(page);
  await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  await foto(page, 'datos');
});

test.describe('con sesión', () => {
  test.use({ storageState: ALUMNA });

  test('el armazón, Tu cuenta y la hoja de salud', async ({ page }) => {
    await visit(page, '/');
    await foto(page, 'armazon');
    await visit(page, '/cuenta');
    await foto(page, 'cuenta');
    await visit(page, '/prueba-salud');
    await page.getByRole('button', { name: 'Abrir la hoja' }).click();
    await foto(page, 'salud');
  });
});
```

- [ ] **Step 2: Comparar cada pantalla contra su prototipo.** Avisar al usuario (puerto 3100).

Run (PowerShell): `$env:CAPTURAS='1'; npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas; Remove-Item Env:CAPTURAS`
Expected: 4 pruebas pasan y quedan 14 capturas en `fidelidad/alumna/celular/` y `fidelidad/alumna/computadora/`.

Abrir cada pareja (la captura de la app y la del prototipo) y anotar toda diferencia de tamaño de letra, márgenes, alturas, colores y textos. Las del prototipo están en `..\..\research\diseno-ui-ux\reservas-celular-desde-compu\shots\`:

| Captura de la app | Prototipo, celular (390 px) | Prototipo, computadora (1440 px) |
|---|---|---|
| `inicio.png` | `entrada\cel-bienvenida.png` | `entrada\pc-elige.png` |
| `correo.png` | `entrada\cel-entrar.png` | `entrada\pc-crear.png` |
| `codigo.png` | `cel2\nueva.png` (solo la hoja; detrás va el horario del 2c) | No hay: mismos textos, en la ventana de `pc-crear.png` |
| `datos.png` | `cel2\datos.png` (más la fecha de nacimiento) | No hay: mismos campos, en la ventana |
| `armazon.png` | `cel2\cuenta.png` (solo la barra de abajo) | `app\horario.png` (el menú lateral y la hoja; sin el pase ni la campana) |
| `cuenta.png` | `cel2\cuenta.png` y `cel2\cuenta-fin.png` (sin el pase ni los renglones; con «Cerrar sesión» y el pie) | No hay |
| `salud.png` | `cel2\salud.png` | No hay: mismos campos, en una ventana |

Corregir en el código lo que no coincida y volver a capturar hasta que cada pareja se vea igual. Lo que se queda distinto a propósito está en «Lecturas de este plan» (el renglón legal en la ventana, los renglones de 44 px, la fecha de nacimiento, «¿Cómo te llamas?» sin ✕ y con «Usar otro correo»); cualquier otra diferencia que se decida dejar se anota en el commit.

- [ ] **Step 3: README.** En `README.md`:

En «Correr en local», agregar al final de la lista de notas:

```markdown
- **Dos direcciones.** El mismo servidor atiende el panel (`http://localhost:3000`) y la app de las alumnas (`http://reservas.localhost:3000`, que el navegador abre tal cual). Lo de un lado da 404 en el otro (`src/proxy.ts`). El código para entrar de una alumna se escribe en la terminal de `pnpm dev` (con `EMAIL_PROVIDER=console`).
- **Desde la terminal en Windows**, `reservas.localhost` no se resuelve. Para probar con curl se pide a `localhost` con la cabecera: `curl -H "Host: reservas.localhost:3000" http://localhost:3000/api/salud`.
```

En la tabla de «Variables de entorno», después de la fila de `BETTER_AUTH_URL`:

```markdown
| `ALUMNA_HOST` | La dirección de la app de las alumnas, con puerto si lo lleva. Cualquier otra dirección es el panel. Local: `reservas.localhost:3000` | opcional (sin ella, `reservas.localhost:3000`) | obligatoria |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | «Continuar con Google» en la app de las alumnas. Sin las dos, el botón no aparece | no | recomendadas (las dos o ninguna) |
| `ALUMNA_CODIGO_FIJO` | Solo para las pruebas de navegador: el código para entrar es siempre ese | no | prohibida (el servidor no arranca) |
```

En el párrafo que empieza «Al arrancar, el servidor revisa las variables», agregar al final:

```markdown
Tampoco arranca en producción si falta `ALUMNA_HOST`, si es la misma dirección que `BETTER_AUTH_URL`, si está puesta `ALUMNA_CODIGO_FIJO`, o si de las dos variables de Google hay una sola.
```

En «Pruebas», después del punto que empieza «Proyectos de Playwright, en orden», agregar:

```markdown
- La app de las alumnas tiene sus proyectos: `alumna-preparar` (entra una vez como Sofía con el código fijo `482917` y guarda su sesión), `alumna-telefono` (390 px) y `alumna-computadora` (1440 px). Corren los archivos `*.alumna.ts` por `http://reservas.localhost:3100`. Piden todo con `page.goto` o con `fetch` desde la página, porque Node no resuelve `reservas.localhost` en Windows. Solo ellos: `pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora`.
- `CAPTURAS=1` con esos proyectos y el archivo `capturas` deja en `fidelidad/alumna/` una captura de cada pantalla, para compararla con su prototipo.
```

Agregar una sección nueva antes de «## Vista previa»:

```markdown
## La app de las alumnas

Un solo sistema en dos direcciones: el panel (`app.lumapilates.mx`) y la app de las alumnas (`reservas.lumapilates.mx`, variable `ALUMNA_HOST`).

- **Rutas.** Sus páginas viven en `src/app/alumna/` y se sirven sin ese prefijo: `/cuenta` muestra `src/app/alumna/(app)/cuenta`. Qué se sirve en cada dirección lo decide `routeFor` (`src/lib/alumna/host.ts`) y lo aplica `src/proxy.ts`. Escribir `/alumna/...` a mano da 404 en las dos.
- **Cuentas.** Una segunda instancia de Better Auth (`src/lib/alumna-auth.ts`, en `/api/alumna/auth`), con tablas propias (`student`, `student_session`, `student_account`, `student_verification`, `student_rate_limit`) y otra cookie (`luma-alumna.*`). No comparte nada con las cuentas del equipo: una coach que toma clases tiene dos cuentas con el mismo correo.
- **Entrar.** Con Google o con un código de 6 números por correo (10 minutos, 3 intentos); sin contraseña. Límites: 5 códigos por correo y 20 por IP cada 15 minutos (`src/lib/alumna/code-limit.ts`). La sesión dura 90 días.
- **Quién es.** `getAlumna()` y `requireAlumna()` (`src/lib/alumna/session.ts`). Toda acción de servidor va dentro de `runAlumnaAction` (`src/lib/alumna/action.ts`), que saca a la alumna de su sesión.
- **Salud.** `src/lib/alumna/health.ts`. Nada de eso va a la bitácora ni a `console.*`.
- **Armazón.** `src/components/alumna/shell.tsx`: barra de abajo con menos de 1024 px y menú lateral desde 1024 px. El menú de la cuenta sale de `MENU` (`src/lib/alumna/menu.ts`): cada función nueva agrega ahí su renglón.
- **Instalable.** El manifiesto, el service worker y «Sin conexión» son rutas de `src/app/alumna/` (`manifest.webmanifest`, `sw.js`, `sin-conexion`), para que solo existan en su dirección. Íconos: `pnpm exec tsx scripts/hacer-iconos.ts`. Fotos fijas: `pnpm exec tsx scripts/fotos-alumna.ts ../web`.
```

En «Producción (Railway)», después de «### Variables» y su contenido, agregar:

```markdown
### La dirección de las alumnas

1. En Cloudflare, un registro `CNAME` para `reservas` hacia el servicio de Railway, **sin la nube naranja** (igual que `app`): con ella, `X-Real-IP` sería la de Cloudflare y todas las alumnas compartirían el límite de intentos.
2. En Railway, agregar `reservas.lumapilates.mx` como dominio del mismo servicio.
3. Variable `ALUMNA_HOST=reservas.lumapilates.mx`.
4. Para «Continuar con Google»: en la consola de Google Cloud, con la cuenta del estudio, crear un cliente OAuth de tipo web con el origen `https://reservas.lumapilates.mx` y la dirección de regreso `https://reservas.lumapilates.mx/api/alumna/auth/callback/google`. Poner su id y su secreto en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
```

En «Mapa de carpetas», agregar dentro del bloque, después de la línea de `src/lib/email/`:

```
src/app/alumna/     la app de las alumnas (se sirve por su dirección, sin el prefijo /alumna)
src/components/alumna/ sus piezas de pantalla y su armazón
src/lib/alumna/     su dirección, su sesión, sus datos, lo de salud y el menú
```

- [ ] **Step 4: CI.** En `.github/workflows/ci.yml`, dentro de la matriz del trabajo `navegador`, agregar al final de `include`:

```yaml
          - grupo: alumnas
            pruebas: '--project=alumna-preparar --project=alumna-telefono --project=alumna-computadora'
```

El comando de ese trabajo ya corre `--no-deps --project=preparar` más lo de cada grupo, y los proyectos corren en el orden de `playwright.config.ts`: por eso `alumna-preparar` va ahí justo después de `preparar`.

En el README, en el punto de **CI**, cambiar «en once grupos» por «en doce grupos».

- [ ] **Step 5: Revisión completa.** Avisar al usuario: se va a usar el puerto 3100 un buen rato (corren también todas las pruebas del panel, porque el proxy cambió para las dos direcciones).

Run, una por una:

```
P lint
P exec tsc --noEmit
P test
P test:pg
P build
P test:e2e
```

Expected: todo en verde. En `P test:e2e`, las pruebas del panel pasan igual que antes y las de `capturas` salen como saltadas.

Run: `git log --format=%B main..HEAD | grep -ci claude`
Expected: `0`.

Run: `grep -rn "console\." src/lib/alumna/health.ts src/app/alumna/_acciones/salud.ts src/components/alumna/health-sheet.tsx`
Expected: ninguna línea.

- [ ] **Step 6: Commit.**

```bash
git add tests/e2e/capturas.alumna.ts README.md .github/workflows/ci.yml
git commit -m "Alumnas: capturas de fidelidad, README y su grupo en la CI"
```

Si la fidelidad pidió cambios en pantallas, van en su propio commit antes de este, con las diferencias que se dejaron a propósito anotadas en el mensaje.

- [ ] **Step 7: Unir a `reservas-2` (en local) y avisar.**

```bash
git switch reservas-2
git merge --no-ff reservas-2b -m "Reservas 2b: entrar y armazón de la app de la alumna"
git switch reservas-2b
```

Si choca la migración (el 2a ya unió otra `0017`): seguir «Puntos de aviso al usuario», arriba. Después de resolver, `P test` otra vez.

Marcar **C4** en `..\..\RUTA-EJECUCION-2.md` con la fecha y el commit de la unión (`[x] AAAA-MM-DD · <commit>`).

Decirle al usuario, en ese momento:

- El 2b terminó y está unido a `reservas-2`. Nada se subió.
- Si **C3** (el 2a) ya está cumplido: puede abrir a la vez, cada uno con su plan, **2c**, **2d** (menos «cambiar de clase»), **2e-avisos** y **2f-cuenta**, con las plantillas del final de la ruta. Si no, cuál es el siguiente punto y qué le falta.
- Lo que le toca a él para verlo en producción: la dirección `reservas.lumapilates.mx` y el proyecto de Google (README, «La dirección de las alumnas»).
- Las diferencias con el prototipo que se dejaron a propósito.

---

## Pendientes que deja este paquete

Para los paquetes que siguen:

- **2c:** pone el horario y los precios dentro de `Vitrina` y en `src/app/alumna/(app)/page.tsx`; pasa el pase «Tu paquete» a `AlumnaShell` (`pass`) y lo pone en Tu cuenta; abre `HealthSheet` antes de confirmar la primera reserva (`needsHealthPrompt`) y **borra `src/app/alumna/prueba-salud/`** y `tests/e2e/salud.alumna.ts` (su prueba se muda al flujo de reservar); al tocar una clase sin cuenta, manda a `/entrar?volver=/clase/<id>`.
- **2e:** pasa la campana a `AlumnaShell` (`bell`) y la pone en Tu cuenta; agrega al service worker (`src/app/alumna/sw.js/route.ts`) recibir los avisos.
- **2f:** agrega a `MENU` los renglones de Mis datos, Avisos, Pon LÜMA en tu inicio, Términos y privacidad y Escríbenos; trae «Borrar mis datos de salud» (`consent_withdrawn_at` ya existe); cambia `TERMS_URL` y `PRIVACY_URL` por su página propia; enciende el cambio de correo por código (quitar `/email-otp/request-email-change` y `/email-otp/change-email` de `DISABLED_ALUMNA_AUTH_PATHS` y poner `changeEmail` en el plugin); «Cerrar en todos mis dispositivos» (`alumnaAuthClient.revokeSessions()`, ya probado en `tests/alumna-auth.test.ts`); las transiciones de vista.

Para el usuario o para la entrega:

- Dar de alta `reservas.lumapilates.mx` (README).
- El proyecto de Google (README) espera a que el usuario hable con las dueñas: va con la cuenta de Google del estudio (spec, sección 11). No frena este paquete: sin sus dos variables, el botón de Google no aparece y se entra con el código.
- Con el proyecto de Google listo, probar «Continuar con Google» de punta a punta: una cuenta nueva, y que un correo que ya entró con código quede en la misma cuenta. Sin un Google de verdad no se puede probar; aquí solo quedó configurado (`accountLinking` en `src/lib/alumna-auth.ts`).
- Probar en un iPhone real: que el teléfono ofrezca pegar el código del correo, y que la app instalada conserve la sesión.
- Decidir si la app de las alumnas debe salir en buscadores. Hoy hereda `noindex` del layout raíz.
- Las sesiones y los códigos vencidos de las alumnas no se limpian solos (tampoco los del equipo): Better Auth los ignora, pero las filas se quedan. Si llega a pesar, se agrega a la limpieza diaria (`src/lib/maintenance/cleanup.ts`).
- El menú lateral, la primera vez en una ventana de menos de 1400 px, se pinta abierto y se recoge al cargar (después ya se acuerda por la cookie).
