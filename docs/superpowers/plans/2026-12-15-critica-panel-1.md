# Primera crítica del panel: lo dibujado (F1 a F9) — plan

> **Para quien lo ejecute:** SUB-SKILL REQUERIDO: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutarlo tarea por tarea. Los pasos usan casillas (`- [ ]`).

> **Pruebas y uniones (2026-12-09, mandan sobre lo que diga este plan):** `luma\CLAUDE.md`, «Pruebas y uniones en `reservas`», y `luma\RUTA-EJECUCION-2.md`, «Pruebas y uniones: las reglas». **Para este bloque, además, manda «Cómo se revisa este bloque» de la spec (sección 2),** decidido por el usuario el 2026-12-15:
> - el usuario revisa a ojo;
> - sin fotos para aprobar, sin comparación de Fable y sin navegador local;
> - sí `tsc`, `lint`, las pruebas rápidas de lo tocado (Vitest y `test:pg`) y la CI al subir la rama.
>
> Antes de unir, la CI de la rama tiene que estar en verde (hay migración), y la lista de la «Red» se lee solo para ver que no cambió nada fuera de esta crítica. **Nada se une a `reservas-2` desde este plan:** su unión es el **lote C3**, con el OK del usuario. Orden decidido por el usuario el 2026-12-15 (`HOJA-DE-RUTA.md`, commit `c5e8fe2`): primero A1, la contraseña (`reservas-acceso`, migración 0027); luego C2, la crítica de la alumna (`reservas-critica-alumna`, 0028); y al final esta rama, con la **0029**.

**Objetivo:** programar lo que el usuario aprobó en el dibujo de la primera crítica del panel. Son las secciones 4 a 11 de la spec:
- F1, abrir y cerrar una clase sola;
- F2, agregar desde la semana y «Todos los lunes»;
- F3, el horario de siempre con hasta cuatro coaches y el domingo;
- F4, el margen;
- F5, paquetes que ya no se venden y eliminar;
- F7, cerrar sesión;
- F8, correos con El boleto;
- F9, «Cancelar» desde el Inicio.

**Arquitectura:**
- Una migración (0027) y la regla de qué ve la alumna van primero, solas.
- Después, cuatro líneas que no comparten archivos: Clases (A), Horario y Agregar (B), Ajustes, Inicio y Cuenta (C), y Correos (D).
- F4 y el cierre van al final.
- El servidor sigue los patrones de hoy: candados de `abrir-dias.ts`, permisos en `lib/equipo`, acciones en `app/panel/*/actions.ts`.
- Las pantallas toman sus valores del CSS del dibujo.

**Herramientas:** Next.js 16, React 19, TypeScript, Drizzle (Postgres; PGlite en pruebas), Tailwind 4, Base UI, Motion, Lucide, sharp, Vitest, `test:pg` (Postgres real) y Playwright (en la CI).

**Spec:** `docs/superpowers/specs/2026-12-15-critica-panel-1-design.md` (aprobada el 2026-12-15). Las secciones de la spec se citan como «spec §N».

**Modelo y esfuerzo:**
- **La sesión que ejecuta:** Opus, en **xhigh** en la tanda 2 (la migración y `claseVisible`) y en **high** en lo demás. Al entrar y al salir de la tanda 2, avisa y espera que el usuario cambie el esfuerzo.
- **Cada agente, con `model` y esfuerzo explícitos** (tabla de `CLAUDE.md`):
  - tanda 2 (migración y `claseVisible`): Opus xhigh;
  - servidor de permisos, reservas y concurrencia (A, B, y eliminar paquete en C): Opus high;
  - pantallas con dibujo: Opus high;
  - correos (D): Opus high, porque cambian lo que les llega a las alumnas;
  - poner al día las pruebas de navegador sin pantalla nueva: Sonnet medium;
  - revisión de cada tarea contra la spec: Opus high, en agente aparte.

---

## Cuándo y dónde corre

- **Punto de partida:** la rama `reservas-critica-dibujo` (worktree `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-dibujo`). Sale de `reservas-2` = `e56727b9` y trae la spec y este plan. Si `reservas-2` avanzó al empezar, se trae primero (`git merge --ff-only` si se puede, o `git merge origin/reservas-2`).
- **Agentes de código:** cada línea en su worktree, `r-cd-a`, `r-cd-b`, `r-cd-c` y `r-cd-d`, en la rama `cd-<línea>`, salida de la punta de `reservas-critica-dibujo` al empezar su tanda. Al terminar cada tarea, la sesión la trae a `reservas-critica-dibujo` (avance rápido o `merge`) y la siguiente tarea de esa línea sale de ahí.
- **Puertos** (solo si hace falta levantar el servidor para mirar algo): 3140 la sesión, y 3141 a 3144 las líneas A a D.
- **Comandos:** el Node global es 22.12 y no se cambia. `P <…>` quiere decir `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir <worktree> <…>`.
  - Vitest de un archivo: `P exec vitest run <archivo>`.
  - Postgres real: `P test:pg -- <archivo>` (pide Docker y 6 GB libres; si no los hay, se sigue con otra tarea y se corre después).
  - Tipos: `P exec tsc --noEmit`. Lint: `P lint`.
- **Sin navegador local** (spec §2): las pruebas de Playwright que se tocan se corren en la CI, al subir la rama al final de cada tanda. Mientras se programa no se sube a cada rato.
- **Commits** en español, uno por tarea, **sin la palabra «Claude», sin coautor y sin la línea `Claude-Session`**. Después de cada commit, `git log --format=%B -1 | grep -ci claude` da 0.
- **Repo público** («Mientras esté abierto» de `HOJA-DE-RUTA.md`): sin precios, llaves ni datos reales en código, pruebas o comentarios. Los nombres de coach y alumna de las pruebas son inventados, con correos de `prueba.mx`.
- **Dibujo manda:** cada pantalla toma sus valores (espacios, tamaños, colores, letras, tiempos) del CSS del prototipo, `luma\research\diseno-ui-ux\critica-panel-2026-12-15\fuente\c1-a.css`, `c1-b.css`, `c1-c.css` y `c1-base.css`, y de su JS (`c1-*.js`) para estructura y textos.
  - Los correos, de `correos\fuente\plantillas.js`.
  - Si el plan y el dibujo no coinciden, esa parte se detiene y se le pregunta al usuario (`CLAUDE.md`).

## Nombres compartidos (los usan varias líneas; no se cambian sin cambiar todas)

| Nombre | Dónde | Qué es | Lo define | Lo usan |
|---|---|---|---|---|
| `classSession.abiertaSolaAt` (`abierta_sola_at timestamptz null`) | `src/db/schema/booking.ts` | La clase se abrió sola (spec §3) | T0 | A, B |
| `classSession.abiertaSolaPor` (`abierta_sola_por text null` → `user.id`, `on delete set null`) | ídem | Quién la abrió | T0 | A |
| `studentNotification.datos` (`datos jsonb null`, tipo `unknown` en el esquema) | `src/db/schema/booking.ts` | Datos sueltos del aviso para su correo (spec §11.3) | T0 | D (lo llena y lo lee con `leerDatosAviso`) |
| `claseVisible(fecha, today, rules, abiertos, abiertaSola: boolean): boolean` | `src/lib/booking/decide.ts` | `veLaAlumna(…) \|\| abiertaSola` | T0 | A, B y todo lo de la alumna |
| `bookingWindow(startsAt, now, rules, abiertos, abiertaSola = false)` | ídem | Su quinto argumento nuevo | T0 | A, B |
| `abrirClaseSola` / `cerrarClaseSola` `(db, actor, { classId }, now)` | `src/lib/booking/abrir-dias.ts` | spec §4 | A | — |
| `ClaseEquipo.abiertaSola: boolean`, `ClaseEquipo.cerrable: boolean` | `src/lib/equipo/dia.ts` (y la semana en `semana.ts`) | Para la pantalla de Clases | A | C (F9 lee `diaParaEquipo`; no usa estos campos) |
| `HoraTurno = { hora: string; coachId: string }` y `MAX_COACHES_TURNO = 4` | `src/lib/equipo/horario.ts` | La entrada nueva del horario (spec §6) | B | B (F2) |
| `agregarAlHorario` / `deshacerAgregarAlHorario` / `choquesAgregarAlHorario` | `src/lib/booking/horario-agregar.ts` (nuevo) | spec §5 | B | — |
| `AnchoPagina` | `src/components/kit/ancho-pagina.tsx` (nuevo) | El margen de F4 (spec §7) | C (tarea final) | todas las pantallas del panel |
| `DatosAviso`, `leerDatosAviso(x: unknown): DatosAviso \| null` | `src/lib/avisos/datos.ts` (nuevo) | La forma de `datos`, con versión | D | D |

## Tandas

**La migración es la 0029** (en las partes y en sus pruebas, `drizzle/0029_critica-1.sql`, con la 0028 antes). Se genera **solo cuando A1 y C2 ya estén en `reservas-2`**, y se trae `reservas-2` antes. Si al ejecutar el número libre no es el 0029, se usa el que dé `db:generate` y se cambia en los nombres de archivo y en sus pruebas.

| Tanda | Qué | A la vez | Por qué en fila |
|---|---|---|---|
| **0** | T0.1 punto de partida | Sola | — |
| **1** (ya, sin migración) | B1 y B2 (F3), C1, C2 y C3 (F5 y F7) | Hasta tres agentes de código: la línea B y la línea C a la vez | Lo que no lee la columna nueva ni toca los correos ni Clases |
| **2** (cuando A1 y C2 estén en `reservas-2`) | Traer `reservas-2`; T0.2 migración 0029; T0.3 `claseVisible` y `bookingWindow` | Sola, una tarea tras otra | `drizzle\meta`, y C2 (la crítica de la alumna) toca archivos de la alumna que cambia T0.3 |
| **3** | Línea A (A1 a A9, F1), B3 (F2 servidor), línea D (D1 a D8, F8, sobre los correos de A1) | Tres agentes: A, B3 y D | Dentro de cada línea, en fila |
| **4** | B4 (F2 pantallas), C4 y C5 (F9) | B4 y C4/C5 a la vez | Esperan a que A cierre sus pantallas: B4 toca `vista-semana.tsx` y `hoja-agregar.tsx`; C4 saca piezas de las hojas de cancelar de Clases que A también toca (`hojas.tsx` y `contexto.ts`) |
| **5** | C-final: F4 (el margen, y mañana y tarde en el día) | Sola | Toca el armazón y las mismas pantallas que A, B y C |
| **6** | Cierre (Z1 y Z2): traer `reservas-2`, tipos, lint y Vitest completos, `test:pg` de lo tocado, subir la rama, CI en verde y lista de la Red leída; «Lista, espera el lote C3» | Sola | Una subida por tanda |

Las tareas de cada línea, con sus dependencias y archivos, están al principio de cada parte. **Donde la tabla de una parte diga otra cosa sobre el orden, manda esta.**

## Decisiones al juntar (2026-12-15; mandan sobre las partes)

Las tomó la sesión que escribió el plan con la spec y el dibujo. Las que pidieron al usuario dicen «el usuario».

1. **A, siete días de computadora y un día cerrado:** como el dibujo (`c1-a.js:25` y `:79`), un día cerrado con «Cerrar este día» **no** lleva «Sin abrir». A7 suma a `diaAction` la lectura de qué días de esa semana están cerrados, y los siete días la usan. La parte A decía lo contrario: manda esto.
2. **A, «Reservarle» y «Reservar por una alumna»:** siguen ofreciendo los días que ve la alumna, como hoy. Una clase abierta sola se reserva desde Clases.
3. **B, «Abrir los domingos»:** como el dibujo, deja el domingo abierto con sus turnos vacíos. La spec ya lo dice.
4. **B, la hora se encima con el horario vigente:** el error es el que ya existe, «A esa hora ya hay otra clase.» (`YA_HAY_OTRA`, `class-move.ts:16`). «Ese turno ya cambia más adelante: agrégala desde Ajustes.» queda solo para cuando se encima con una versión posterior.
5. **B, una quinta coach desde Clases:** «Son cuatro, lo más que caben en un turno.», el texto del dibujo de F3.
6. **B, «Deshacer» con el turno cambiado:** «Alguien cambió esto mientras lo veías.», que ya existe en Ajustes. No se deshace nada.
7. **B, «Deshacer» borra las clases nacidas del agregado** (con la regla de `deshacerClaseExtra`), en vez de dejarlas canceladas por el horario. Es lo que pide la spec («quita la clase»).
8. **C, F9 mientras se lee la alumna:** huesos; si falla, el error con «Intentar de nuevo» y «No, dejarla», como las hojas de Clases. **C, F5 «Volver a vender» que falla desde el renglón:** el aviso de error de siempre y la lista se vuelve a leer. **C, un puesto con `clases.cancelar` sin `reservas.alumnas`:** solo «Cancelar toda la clase». Son patrones que ya existen.
9. **D, sin WhatsApp en los datos del estudio:** «Cambió tu correo» sale sin «¿No fuiste tú?» ni botón, como la ayuda de hoy.
10. **D va después de traer A1 a la rama** (tanda 3): A1 sumó a `templates.ts` tres correos de la contraseña (`3465aad2`). D5 los pasa también a El boleto, como dice la spec §11.5: el código, con la plantilla «código»; «Creaste» y «Cambiaste», con la plantilla «cuenta».

**Respuestas del usuario (2026-12-15; aprobadas por texto, anotadas en `ELECCIONES-CRITICA-1.md` §7):**

11. **B3, las fechas que la alumna ya ve entre la tocada y la «desde»:** solo la tocada recibe la clase, como está en B3.
12. **C5, un día sin clases que no es hoy:** «Ese día no hay clases» · «Busca en otro día con la flecha.», con el mismo ícono (`SIN_CLASES_OTRO_DIA`, como está en C5).
13. **D2, el interruptor «Avisarme por correo cuando una coach propone un cambio»:** se **quita**, sin poner nada en su lugar.
    - D2 quita `<RequestEmailToggle …/>` de `src/app/panel/cuenta/page.tsx:77`.
    - Borra el componente y su acción si nadie más los usa (`grep -rn "RequestEmailToggle\|emailOnRequests" src tests`).
    - Pone al día sus pruebas.
    - La columna `emailOnRequests` se queda, sin migración.
14. **D2, «Avisos» de la alumna:** **se quitan los dos textos**, sin poner otro. En `src/components/alumna/avisos/elegir.tsx`:
    - sale el renglón entero `fila === 'no-disponible'` (el sobre y «Aquí te llegan por correo.», `:296-301`);
    - de «Cómo activarlos» sale la frase « Mientras, te llegan por correo.» (`:283`) y queda solo `{como((s) => s)}`.

    Va en D2, con las pruebas que lo esperan: `grep -rn "te llegan por correo" tests`. La crítica de la alumna (C2) se une antes: al traer `reservas-2` en la tanda 2, se mira si cambió ese archivo.

---

## Tanda 0 · La base: migración 0029 y lo que ve la alumna

Va sola, una tarea tras otra, en `reservas-critica-dibujo` (Opus xhigh). Las cuatro líneas salen de su punta al terminar.

| Id | Qué | Depende de | Archivos que toca |
|---|---|---|---|
| T0.1 | Punto de partida | — | ninguno (solo comprueba) |
| T0.2 | Migración 0029 | T0.1 | `src/db/schema/booking.ts`; `drizzle/0029_critica-1.sql`, `drizzle/meta/0029_snapshot.json`, `drizzle/meta/_journal.json` (los genera drizzle-kit); `tests/migracion-0029.test.ts` (nuevo) |
| T0.3 | `claseVisible`, el quinto argumento de `bookingWindow` y cada lugar que decide por el día | T0.2 | `src/lib/booking/decide.ts`, `book.ts`, `offers.ts`, `clock.ts`, `dias-abiertos.ts`, `horario-cambio.ts`; `src/lib/alumna/clase.ts`, `espera.ts`, `horario.ts`, `mis-clases.ts`, `cambiar-clase.ts`; pruebas `tests/clase-visible.test.ts` y `tests/alumna-clase-sola.test.ts` (nuevas), `tests/pg/critica-clase-sola.pg.test.ts` (nuevo), `tests/booking-llegada.test.ts`, `tests/alumnas-alta.test.ts` |

`W` = `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-dibujo`. Todo comando `P <…>` es el de la cabecera, con `--dir W`.

---

### Tarea T0.1: Punto de partida

**Archivos:** ninguno.

- [ ] **Paso 1: la rama y el worktree.**

```bash
git -C "W" status --short
git -C "W" branch --show-current
```
Esperado: rama `reservas-critica-dibujo`, sin cambios sin guardar (si hay, se detiene y se pregunta).

- [ ] **Paso 2: traer `reservas-2` si avanzó.**

```bash
git -C "W" fetch origin
git -C "W" merge-base --is-ancestor origin/reservas-2 HEAD && echo "al día" || git -C "W" log --oneline HEAD..origin/reservas-2
```
Si dice «al día», nada. Si lista commits: `git -C "W" merge --ff-only origin/reservas-2`; si no se puede en avance rápido (la rama ya trae la spec y el plan), `git -C "W" merge origin/reservas-2` (sin `--no-ff` a propósito: es traer, no unir). Si `reservas-2` trae una migración `0029_*`, **se detiene**: la nuestra pasa a ser la 0028 y hay que avisar a las cuatro líneas (cambian los nombres del plan).

- [ ] **Paso 3: dependencias y puertos.**

```bash
P install --frozen-lockfile
```
Puertos (solo si se levanta el servidor, que en este bloque no hace falta): 3140 la sesión; 3141 a 3144 las líneas A a D.

- [ ] **Paso 4: tipos y lint en verde antes de tocar nada.**

```bash
P exec tsc --noEmit
P lint
```
Esperado: los dos sin errores. Si algo falla en `e56727b9`, se anota y se le dice al usuario antes de seguir (no se arregla aquí).

Sin commit (no cambió nada).

---

### Tarea T0.2: Migración 0029

**Archivos:**
- Modificar: `src/db/schema/booking.ts` (import de la línea 2; `classSession`, después de `avisoCoachAt`, ~línea 157; `studentNotification`, después de `pushResult`, ~línea 409)
- Generados: `drizzle/0029_critica-1.sql`, `drizzle/meta/0029_snapshot.json`, `drizzle/meta/_journal.json`
- Crear: `tests/migracion-0029.test.ts`

- [ ] **Paso 1: la prueba que falla.** Crear `tests/migracion-0029.test.ts`:

```ts
import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { classSession, studentNotification } from '@/db/schema';
import { createTestDb } from './helpers/db';
import { makeClass, makeStudent, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/* La 0029 (crítica 1, spec §3): dos columnas en `class_session` para la clase abierta sola (F1) y `datos` en el aviso (F8). */

describe('la 0029', () => {
  it('la clase guarda cuándo y quién la abrió sola; de entrada, nada', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const gerencia = await makeEquipo(db, 'duena');
    const id = await makeClass(db, studio, '2026-12-03', '18:00');
    expect((await db.select().from(classSession).where(eq(classSession.id, id)))[0]).toMatchObject({ abiertaSolaAt: null, abiertaSolaPor: null });
    const cuando = new Date('2026-11-23T16:00:00.000Z');
    await db.update(classSession).set({ abiertaSolaAt: cuando, abiertaSolaPor: gerencia.id }).where(eq(classSession.id, id));
    expect((await db.select().from(classSession).where(eq(classSession.id, id)))[0]).toMatchObject({ abiertaSolaAt: cuando, abiertaSolaPor: gerencia.id });
  });

  it('quién la abrió apunta a la cuenta y, si la cuenta se borra, queda en nulo (como `dia_abierto.por`)', async () => {
    const db = await createTestDb();
    const r = await db.execute(sql`select confdeltype from pg_constraint where conname = 'class_session_abierta_sola_por_user_id_fk'`);
    expect(r.rows).toEqual([{ confdeltype: 'n' }]);
  });

  it('el aviso guarda sus datos sueltos; los de antes quedan en nulo', async () => {
    const db = await createTestDb();
    const s = await makeStudent(db);
    const base = { studentId: s, kind: 'recordatorio', title: 'Mañana tienes clase', href: '/alumna/mis-clases' };
    const [sin] = await db.insert(studentNotification).values({ ...base, dedupeKey: 'prueba:1' }).returning();
    const [con] = await db.insert(studentNotification).values({ ...base, dedupeKey: 'prueba:2', datos: { v: 1, inicio: '2026-12-03T00:00:00.000Z' } }).returning();
    expect(sin.datos).toBeNull();
    expect(con.datos).toEqual({ v: 1, inicio: '2026-12-03T00:00:00.000Z' });
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/migracion-0029.test.ts
```
Esperado: FALLA (TypeScript no conoce `abiertaSolaAt` ni `datos`, o la columna no existe).

- [ ] **Paso 3: el esquema.** En `src/db/schema/booking.ts`, línea 2, sumar `jsonb` al import:

```ts
import { type AnyPgColumn, bigint, boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
```

En `classSession`, justo después de `avisoCoachAt: ts('aviso_coach_at'),` y antes de `createdAt`:

```ts
    /**
     * Cuándo la abrió sola alguien del equipo, antes que su día (crítica 1, F1; spec §4): las alumnas la ven y la reservan
     * aunque su día siga sin abrir (`claseVisible`). Nula: sigue la regla del día. «Abrir ya» y su «Deshacer» no la tocan;
     * se vacía solo con «¿Cerrar esta clase?» (`cerrarClaseSola`).
     */
    abiertaSolaAt: ts('abierta_sola_at'),
    /** Quién la abrió sola, como `dia_abierto.por`. */
    abiertaSolaPor: text('abierta_sola_por').references(() => user.id, { onDelete: 'set null' }),
```

En `studentNotification`, después de `pushResult: text('push_result'),`:

```ts
    /**
     * Los datos sueltos del aviso para armar su correo (crítica 1, F8; spec §11.3), con versión: los lee `leerDatosAviso`
     * (`src/lib/avisos/datos.ts`). Nulo en los avisos de antes de la 0029 y en los que no tienen correo.
     */
    datos: jsonb('datos').$type<unknown>(),
```

- [ ] **Paso 4: generar la migración.**

```bash
P db:generate --name critica-1
```
Esperado: crea `drizzle/0029_critica-1.sql` y `drizzle/meta/0029_snapshot.json`, y suma la entrada `"idx": 29, "tag": "0029_critica-1"` a `drizzle/meta/_journal.json`. Si `drizzle-kit` pregunta algo (un renombre), **se detiene**: no debe preguntar nada, solo hay columnas nuevas.

- [ ] **Paso 5: revisar el SQL.** `drizzle/0029_critica-1.sql` tiene que ser exactamente esto (las tres columnas y la llave; nada más):

```sql
ALTER TABLE "class_session" ADD COLUMN "abierta_sola_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "abierta_sola_por" text;--> statement-breakpoint
ALTER TABLE "student_notification" ADD COLUMN "datos" jsonb;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_abierta_sola_por_user_id_fk" FOREIGN KEY ("abierta_sola_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
```
Si trae cualquier otra cosa (un `DROP`, un índice, otra tabla), es que el esquema y el último snapshot no cuadraban antes: **se detiene** y se pregunta.

- [ ] **Paso 6: revisar que esquema y snapshot cuadren.**

```bash
grep -n '"abierta_sola_at"\|"abierta_sola_por"\|"class_session_abierta_sola_por_user_id_fk"\|"datos"' "W/drizzle/meta/0029_snapshot.json"
grep -n '"prevId"\|"id"' "W/drizzle/meta/0029_snapshot.json" | head -2
grep -n '"id"' "W/drizzle/meta/0028_snapshot.json" | head -1
P exec drizzle-kit check
P db:generate --name vacia
```
Esperado: las cuatro llaves aparecen en el snapshot; el `prevId` de la 0029 es el `id` de la 0028; `drizzle-kit check` sin problemas; y el segundo `db:generate` dice que **no hay cambios** («No schema changes, nothing to migrate»). Si creara una `0028_vacia`, el esquema y el snapshot no cuadran: se borra lo que creó y se revisa.

- [ ] **Paso 7: correr la prueba, los tipos y la cadena de migraciones con Postgres real.**

```bash
P exec vitest run tests/migracion-0029.test.ts
P exec tsc --noEmit
P test:pg -- tests/pg/migracion-0026.pg.test.ts
```
Esperado: Vitest 3 pasan; tipos en verde; la prueba de la 0026 sigue pasando (ahora la carpeta trae también la 0029 y la cadena de la 0015 a la 0029 va de un tirón). `test:pg` pide Docker y 6 GB libres; si no los hay, se sigue y se corre antes del commit de T0.3.

- [ ] **Paso 8: commit.**

```bash
git -C "W" add src/db/schema/booking.ts drizzle/0029_critica-1.sql drizzle/meta/0029_snapshot.json drizzle/meta/_journal.json tests/migracion-0029.test.ts
git -C "W" commit -m "Crítica 1, T0.2: migración 0029 (clase abierta sola y datos del aviso)"
git -C "W" log --format=%B -1 | grep -ci claude
```
Esperado: el último da 0.

---

### Tarea T0.3: `claseVisible`, `bookingWindow` y cada lugar que decide por el día

**Archivos:**
- Modificar: `src/lib/booking/decide.ts:510-517` (`bookingWindow`) y sumar `claseVisible`
- Modificar: `src/lib/booking/book.ts:39-56` (`assertBookable`)
- Modificar: `src/lib/booking/offers.ts:97` y `:200`
- Modificar: `src/lib/booking/clock.ts:147-154`
- Modificar: `src/lib/booking/dias-abiertos.ts` (función nueva `diasQueVeAntes`)
- Modificar: `src/lib/booking/horario-cambio.ts:369` (`planDelDia`)
- Modificar: `src/lib/alumna/clase.ts:231-238` y `:262`
- Modificar: `src/lib/alumna/espera.ts:131`
- Modificar: `src/lib/alumna/horario.ts:139-154` y `:206` (`loadHorario`)
- Modificar: `src/lib/alumna/mis-clases.ts:6` y `:217`
- Modificar: `src/lib/alumna/cambiar-clase.ts:7` y `:70-71`
- Crear: `tests/clase-visible.test.ts`, `tests/alumna-clase-sola.test.ts`, `tests/pg/critica-clase-sola.pg.test.ts`
- Modificar: `tests/booking-llegada.test.ts:12`, `tests/alumnas-alta.test.ts:96`

**El recorrido (spec §4, «Hay que revisar cada lugar…»).** Se buscó con `grep -rn "veLaAlumna\|bookingWindow(\|diasAbiertos\|assertBookable(" src`. Regla: **lo que decide si una clase concreta se ve o se reserva pasa a mirar la clase**; **lo que habla del día entero sigue por día**; y **las listas de días que ve la alumna** suman los días con una clase abierta sola (de esos días solo sale esa clase). Nunca se mezclan los días con clase sola en el `abiertos` que reciben `bookingWindow` o `assertBookable`: abriría todas las clases de ese día.

| Lugar | ¿Cambia? | Cómo |
|---|---|---|
| `decide.ts` `veLaAlumna` | No | Sigue siendo del día. |
| `decide.ts` `claseVisible` | Nueva | `veLaAlumna(…) \|\| abiertaSola`. |
| `decide.ts` `bookingWindow` | Sí | Quinto argumento `abiertaSola = false`, por `claseVisible`. |
| `book.ts` `assertBookable` | Sí | Pide `abiertaSolaAt` en su `Pick` y lo pasa. Así lo heredan sin tocarlos `book.ts:119`, `move.ts:92` y `waitlist.ts:70` (los tres le dan la fila entera de `lockClass`), `clase.ts:265` y `espera.ts:133`. TypeScript marca a quien no lo traiga. |
| `alumna/clase.ts` `CLASE_PARA_ALUMNA` y `:262` | Sí | Suma la columna (no llega a la pantalla: `loadClase` arma su propio objeto) y la pasa a `bookingWindow`. |
| `alumna/espera.ts:131` `porQueNoSeAnota` | Sí | Su `Pick` suma `abiertaSolaAt` (lo trae `CLASE_PARA_ALUMNA`). |
| `offers.ts:97` y `:200` | Sí | `cls.abiertaSolaAt !== null` (fila entera). Sin esto, una clase sola llena nunca ofrecería su lugar. |
| `clock.ts:147-154` | Sí | Lee `abiertaSolaAt` en la consulta de la espera y lo pasa. |
| `alumna/horario.ts` `loadHorario` | Sí | Trae también las clases solas después de `hasta` y suma sus días a `abiertos`: el mismo camino de los días abiertos antes (`semanas.ts:21-23` no los apaga y alarga las páginas). De ese día solo sale esa clase. |
| `alumna/mis-clases.ts:217` | Sí | `abiertos` por `diasQueVeAntes` («ya los ve en el horario»). |
| `alumna/cambiar-clase.ts:71` | Sí | `diasQueVe(…, diasQueVeAntes(…))`: ese día sale para cambiarse. La pantalla de cambiar usa el mismo horario (`HorarioConCuenta`, que lee `loadHorario`), así que de ese día solo sale la clase sola; `moveBooking` la revisa con `assertBookable`. |
| `equipo/ficha.ts:316`, `panel/alumnas/ficha.ts` `diasParaReservar` y `app/panel/inicio/secciones.tsx:63` | **No, por ahora** (pregunta 1) | Son los días de «Reservarle» y de «Reservar por una alumna» del equipo. Sumarles el día de una clase sola cambia lo que se ve en el panel (un día más en la lista, con todas sus clases, y el equipo reserva también lo que la alumna no ve) y no está en la spec ni en el dibujo. Se quedan con `diasAbiertos` hasta que el usuario conteste. Al equipo no le falta camino: la clase sola se reserva desde Clases, como cualquier otra. |
| `horario-cambio.ts` `planDelDia` | Sí | Una clase abierta sola en pie cuenta como «con alumnas» (`conAlumnas`): el horario nuevo no la mueve ni la cancela, porque las alumnas ya la ven («lo que ya ven va a pasar», regla del 2026-12-08). Vale también para la puesta al día del «Deshacer» de la semana (`ponerAlDia` usa `planDelDia`). |
| `horario-cambio.ts` `fechasSinVer`, `revisarDesde`, `fechasPorAplicar`, `fechasQueSeQuedan` | No | Hablan del día (el horario de siempre sigue por día). |
| `abrir-dias.ts` (`abrirDia`, `abrirSemana`, `deshacerSemana`) | No | Del día; no leen ni cambian `abierta_sola_at` (lo prueba A3). |
| `equipo/cuadro-abrir.ts:91`, `equipo/semana.ts:178`, `panel/clases/ventana.ts`, `equipo/acceso.ts:85`, `alumna/mis-clases-vista.ts` | No | Del día. `semana.ts` y `dia.ts` suman `abiertaSola` por clase en A4. |

- [ ] **Paso 1: las pruebas que fallan.** Crear `tests/clase-visible.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { assertBookable } from '@/lib/booking/book';
import { bookingWindow, claseVisible } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';

/* F1 (spec §4): la alumna reserva una clase si ve su día o si la clase se abrió sola. */

const R = { ...DEFAULT_BOOKING_RULES, abreDias: 7, cierraMinutos: 0 };
const HOY = '2026-11-23'; // lunes: ve hasta el 30 nov
const NOW = studioInstant(HOY, '10:00');
const LEJOS = '2026-12-03';
const NINGUNO: ReadonlySet<string> = new Set();

describe('claseVisible', () => {
  it('ve la clase si ve su día o si se abrió sola', () => {
    expect(claseVisible('2026-11-30', HOY, R, NINGUNO, false)).toBe(true);
    expect(claseVisible(LEJOS, HOY, R, NINGUNO, false)).toBe(false);
    expect(claseVisible(LEJOS, HOY, R, NINGUNO, true)).toBe(true);
    expect(claseVisible(LEJOS, HOY, R, new Set([LEJOS]), false)).toBe(true);
  });
});

describe('bookingWindow con la clase abierta sola', () => {
  it('sin el quinto argumento, como antes', () => {
    expect(bookingWindow(studioInstant(LEJOS, '18:00'), NOW, R, NINGUNO)).toBe('aun_no');
  });
  it('abierta sola: abierta; lo cerrado sigue cerrado', () => {
    expect(bookingWindow(studioInstant(LEJOS, '18:00'), NOW, R, NINGUNO, true)).toBe('abierta');
    expect(bookingWindow(studioInstant(HOY, '10:00'), NOW, R, NINGUNO, true)).toBe('cerrada');
  });
});

describe('assertBookable lee la clase', () => {
  const cls = { status: 'programada', startsAt: studioInstant(LEJOS, '18:00'), durationMinutes: 50 };
  it('la abierta sola se reserva; otra de ese día, no', () => {
    expect(() => assertBookable({ ...cls, abiertaSolaAt: null }, NOW, R, NINGUNO)).toThrow('Esta clase se abre 7 días antes.');
    expect(() => assertBookable({ ...cls, abiertaSolaAt: NOW }, NOW, R, NINGUNO)).not.toThrow();
  });
});
```

Crear `tests/alumna-clase-sola.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { diasQueVeAntes } from '@/lib/booking/dias-abiertos';
import { planDelDia } from '@/lib/booking/horario-cambio';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

/* Lo que ve la alumna de una clase abierta sola (F1, spec §4). `abierta_sola_at` se pone a mano: abrirla es de la línea A. */

const NOW = at('2026-11-23', '10:00'); // lunes: las alumnas ven hasta el 30 nov
const DIA = '2026-12-03';
let db: Db;
let studio: Studio;
let sola: string;
let otra: string;
let s: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  otra = await makeClass(db, studio, DIA, '08:00');
  sola = await makeClass(db, studio, DIA, '18:00');
  await db.update(classSession).set({ abiertaSolaAt: NOW }).where(eq(classSession.id, sola));
  s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
});

describe('la alumna y una clase abierta sola', () => {
  it('su horario trae ese día solo con esa clase, como un día abierto antes', async () => {
    const h = await loadHorario(db, s, NOW);
    expect(h.abiertos).toEqual([DIA]);
    expect(h.days.find((d) => d.date === DIA)?.classes.map((c) => c.id)).toEqual([sola]);
  });

  it('la reserva; la otra de ese día, no', async () => {
    await expect(book(db, alumna(s), { studentId: s, classId: otra }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(book(db, alumna(s), { studentId: s, classId: sola }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
  });

  it('la pantalla de la clase: la abierta sola no dice «se abre»; la otra, sí', async () => {
    expect((await loadClase(db, sola, s, NOW))?.razon).toBeNull();
    expect((await loadClase(db, otra, s, NOW))?.razon).toBe('abre');
  });

  it('cambiar de clase ofrece ese día', async () => {
    const cerca = await makeClass(db, studio, '2026-11-25', '08:00');
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: cerca }, NOW);
    expect((await loadCambio(db, s, bookingId, NOW))?.fechas).toContain(DIA);
  });

  it('los días que ve antes: con su clase sola en pie; cancelada, ya no', async () => {
    expect([...(await diasQueVeAntes(db, '2026-12-01'))]).toEqual([DIA]);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, sola));
    expect([...(await diasQueVeAntes(db, '2026-12-01'))]).toEqual([]);
  });

  it('el horario nuevo no mueve ni cancela la que se abrió sola: ya la ven (regla del 2026-12-08)', async () => {
    const plan = await planDelDia(db, DIA, 'tarde', [{ slotId: null, time: '19:00', coachId: studio.coachId, durationMinutes: 50 }], NOW);
    expect(plan.cambios).toEqual(expect.arrayContaining([{ tipo: 'conAlumnas', classId: sola, ocupa: null }, expect.objectContaining({ tipo: 'crear' })]));
    expect(plan.cambios.some((x) => x.tipo === 'cambia' || x.tipo === 'cancelar')).toBe(false);
  });
});
```

Crear `tests/pg/critica-clase-sola.pg.test.ts` (la línea A le suma sus casos en A3):

```ts
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { classSession } from '@/db/schema';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { writeState } from '@/lib/system-state';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';

/*
 * Crítica 1, F1, con Postgres real (spec §13). Una sola base para el archivo: cada caso usa su propio día.
 * NOW es lunes 23 nov: las alumnas ven hasta el 30; lo armado llega al 9 dic.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-09');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

async function conPaquete(nombre: string) {
  const id = await makeStudent(ctx.db, nombre);
  await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  return id;
}

describe('la alumna y una clase abierta sola (Postgres real)', () => {
  it('ve ese día solo con esa clase, la reserva y no reserva la otra de ese día', async () => {
    const sola = await makeClass(ctx.db, studio, '2026-12-03', '18:00');
    const otra = await makeClass(ctx.db, studio, '2026-12-03', '08:00');
    await ctx.db.update(classSession).set({ abiertaSolaAt: NOW }).where(eq(classSession.id, sola));
    const s = await conPaquete('Alumna Sola');
    const h = await loadHorario(ctx.db, s, NOW);
    expect(h.abiertos).toContain('2026-12-03');
    expect(h.days.find((d) => d.date === '2026-12-03')?.classes.map((c) => c.id)).toEqual([sola]);
    await expect(book(ctx.db, alumna(s), { studentId: s, classId: otra }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(book(ctx.db, alumna(s), { studentId: s, classId: sola }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
  });
});
```

- [ ] **Paso 2: correrlas y verlas fallar.**

```bash
P exec vitest run tests/clase-visible.test.ts tests/alumna-clase-sola.test.ts
```
Esperado: FALLAN (`claseVisible` y `diasQueVeAntes` no existen; la clase sola sale «se abre»).

- [ ] **Paso 3: `decide.ts`.** Reemplazar `bookingWindow` (líneas 510-517) por:

```ts
/**
 * La alumna ve esa clase y la puede reservar (crítica 1, F1; spec §4): si ve su día (`veLaAlumna`) o si la clase se abrió
 * sola (`abierta_sola_at`, `abrirClaseSola`). De un día que no ve, solo ve las que se abrieron solas. Lo que habla del día
 * entero (abrir días, «Abrir ya», el horario de siempre) sigue con `veLaAlumna`.
 */
export function claseVisible(fecha: string, today: string, rules: Pick<BookingRules, 'abreDias'>, abiertos: ReadonlySet<string>, abiertaSola: boolean): boolean {
  return veLaAlumna(fecha, today, rules, abiertos) || abiertaSola;
}

/**
 * Regla 3, como la ve la alumna: se abre cuando ve esa clase (`claseVisible`: su día, o la clase abierta sola) y se cierra
 * `cierraMinutos` antes de empezar. El equipo reserva también en `aun_no` (`assertBookable` con `equipo`); lo cerrado está
 * cerrado para todos. `abiertaSola`: la de la clase (`abiertaSolaAt !== null`); sin ella, como antes.
 */
export function bookingWindow(
  startsAt: Date,
  now: Date,
  rules: Pick<BookingRules, 'abreDias' | 'cierraMinutos'>,
  abiertos: ReadonlySet<string>,
  abiertaSola = false,
): BookingWindow {
  if (reservaCerrada(startsAt, now, rules)) return 'cerrada';
  return claseVisible(studioDate(startsAt), studioDate(now), rules, abiertos, abiertaSola) ? 'abierta' : 'aun_no';
}
```

- [ ] **Paso 4: `book.ts`.** En `assertBookable` (líneas 39-56), el tipo de `cls` y la llamada:

```ts
export function assertBookable(
  cls: Pick<ClassRow, 'status' | 'startsAt' | 'durationMinutes' | 'abiertaSolaAt'> & Partial<Pick<ClassRow, 'closedAt'>>,
  now: Date,
  rules: BookingRules,
  abiertos: ReadonlySet<string>,
  opts: { llegada?: boolean; equipo?: boolean } = {},
) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  // Su día, o la clase abierta sola (F1): de un día que no ve, solo esa.
  const window = bookingWindow(cls.startsAt, now, rules, abiertos, cls.abiertaSolaAt !== null);
```
(lo demás de la función, igual). En su comentario (líneas 30-38), después de «leídos con la clase ya bloqueada)», sumar: «o la clase abierta sola (`abiertaSolaAt`, leída de la misma fila bloqueada: «¿Cerrar esta clase?» la bloquea antes de vaciarla)».

- [ ] **Paso 5: `offers.ts`.** Líneas 97 y 200, las dos iguales:

```ts
  if (bookingWindow(cls.startsAt, now, rules, await diasAbiertos(tx, cls.localDate), cls.abiertaSolaAt !== null) !== 'abierta') return 0;
```

- [ ] **Paso 6: `clock.ts`.** En `offerFreePlacesTick` (líneas 147-154):

```ts
  // Solo lo que ve la alumna: su día (con los abiertos antes) o la clase abierta sola. Adentro, `ofrecerLugaresLibres` lo
  // vuelve a ver con la clase bloqueada.
  const abiertos = await diasAbiertos(db, studioDate(now));
  const waiting = (
    await db
      .selectDistinct({ classId: waitlistEntry.classId, startsAt: classSession.startsAt, abiertaSolaAt: classSession.abiertaSolaAt })
      .from(waitlistEntry)
      .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
      .where(and(eq(waitlistEntry.status, 'esperando'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
  ).filter((w) => bookingWindow(w.startsAt, now, rules, abiertos, w.abiertaSolaAt !== null) === 'abierta');
```

- [ ] **Paso 7: `dias-abiertos.ts`.** Cambiar el import de drizzle (línea 1) y sumar la función al final:

```ts
import { and, eq, gte, isNotNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, diaAbierto } from '@/db/schema';
```

```ts
/**
 * Los días que la alumna ve antes de su día, de `desde` en adelante: los que abrió el equipo (`diasAbiertos`) y los que traen
 * una clase abierta sola en pie (F1, `abierta_sola_at`). Solo para listar días de la alumna (cambiar de clase, Mis clases):
 * nunca para decidir si una clase se reserva, que es de cada clase (`claseVisible`). De un día con una clase sola, solo se
 * ve esa clase.
 */
export async function diasQueVeAntes(db: DbOrTx, desde: string): Promise<Set<string>> {
  const solas = await db
    .selectDistinct({ fecha: classSession.localDate })
    .from(classSession)
    .where(and(gte(classSession.localDate, desde), isNotNull(classSession.abiertaSolaAt), eq(classSession.status, 'programada')));
  return new Set([...(await diasAbiertos(db, desde)), ...solas.map((r) => r.fecha)]);
}
```

- [ ] **Paso 8: `horario-cambio.ts`.** En `planDelDia` (línea 369):

```ts
  // Con alumnas o abierta sola (F1) no se toca: alguien ya cuenta con ella, o las alumnas ya la ven y lo que ya ven va a pasar
  // (regla del usuario del 2026-12-08). `revisarEncimes` sigue con `conAlumnas`: de la sola no dice «tiene alumnas».
  const existentes = porEmpezar.map((c) => delTurno(c, conAlumnas.has(c.id) || (c.status === 'programada' && c.abiertaSolaAt !== null)));
```

- [ ] **Paso 9: `alumna/clase.ts`.** En `CLASE_PARA_ALUMNA` (líneas 231-238) sumar, después de `status`:

```ts
  /** F1: si se abrió sola (lo lee `bookingWindow`). No llega a la pantalla: `loadClase` arma su propio objeto. */
  abiertaSolaAt: classSession.abiertaSolaAt,
```
y la línea 262:

```ts
  const ventana = bookingWindow(cls.startsAt, now, rules, abiertos, cls.abiertaSolaAt !== null);
```

- [ ] **Paso 10: `alumna/espera.ts`.** Línea 131, el tipo de `cls` de `porQueNoSeAnota`:

```ts
async function porQueNoSeAnota(db: DbOrTx, cls: Pick<ClassRow, 'id' | 'localDate' | 'status' | 'startsAt' | 'durationMinutes' | 'abiertaSolaAt'>, studentId: string, rules: BookingRules, now: Date): Promise<string | null> {
```

- [ ] **Paso 11: `alumna/horario.ts`, `loadHorario`.** Sumar `isNotNull` al import de `drizzle-orm` (línea 1). Reemplazar las líneas 145-154 por:

```ts
  const last = addDays(today, rules.abreDias);
  // Los días que el equipo abrió antes (D-35; plan de la 2b, decisión 5): se ven enteros aunque pasen de `last`, salteados o no.
  const delEquipo = [...(await diasAbiertos(db, addDays(last, 1)))];
  const enVentana = and(gte(classSession.localDate, today), lte(classSession.localDate, last));
  // Las clases abiertas solas (F1): de un día que no ve, solo esas. Su día sale como uno abierto antes (`abiertos`).
  const solas = and(gt(classSession.localDate, last), isNotNull(classSession.abiertaSolaAt));
  const rows = await db
    .select({ id: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), or(enVentana, solas, ...(delEquipo.length > 0 ? [inArray(classSession.localDate, delEquipo)] : []))))
    .orderBy(asc(classSession.startsAt));
  const abiertos = [...new Set([...delEquipo, ...rows.filter((r) => r.localDate > last).map((r) => r.localDate)])].sort();
  if (rows.length === 0) return { today, days: [], coaches: [], range: '', hasta: last, abreDias: rules.abreDias, abiertos };
```
(la línea 206 no cambia: ya devuelve `abiertos`). En el comentario de `Horario.abiertos` (líneas 72-75), sumar: «También los que traen una clase abierta sola (F1): de esos solo sale esa clase.».

- [ ] **Paso 12: `mis-clases.ts` y `cambiar-clase.ts`.** En los dos, el import de `@/lib/booking/dias-abiertos` cambia `diasAbiertos` por `diasQueVeAntes` (en `cambiar-clase.ts` se queda `diasQueVe`), y:

`src/lib/alumna/mis-clases.ts:217`:
```ts
    abiertos: [...(await diasQueVeAntes(db, addDays(today, rules.abreDias + 1)))].sort(),
```
`src/lib/alumna/cambiar-clase.ts:70-71`:
```ts
  // Los días que ve en el horario: de hoy a hoy + `abreDias`, los que el equipo abrió antes (plan de la 2b, tarea 3) y los que
  // traen una clase abierta sola (F1; de ese día solo esa clase se reserva: `assertBookable` en `moveBooking`).
  for (const date of diasQueVe(today, rules, await diasQueVeAntes(db, today))) {
```
`src/lib/equipo/ficha.ts`, `src/lib/panel/alumnas/ficha.ts` y `src/app/panel/inicio/secciones.tsx` no se tocan (pregunta 1). Si el usuario contesta que sí, el cambio es una línea en cada uno de los dos primeros lugares: `equipo/ficha.ts:316` pasa a `abiertos: [...(await diasQueVeAntes(db, addDays(hoy, rules.abreDias + 1)))].sort(),` y `secciones.tsx:63` a `diasQueVe(hoy, await getBookingRules(db), await diasQueVeAntes(db, hoy))`, con su import.

- [ ] **Paso 13: los dos arreglos de pruebas que el tipo nuevo pide.**

`tests/booking-llegada.test.ts:12`:
```ts
const cls = { status: 'programada', startsAt: at('2026-11-25', '08:00'), durationMinutes: 50, closedAt: null, abiertaSolaAt: null };
```
`tests/alumnas-alta.test.ts:96`:
```ts
    const clase = { status: 'programada' as const, startsAt: diez, durationMinutes: 50, closedAt: null, abiertaSolaAt: null };
```

- [ ] **Paso 14: correr las pruebas, los tipos y lo de Postgres real.**

```bash
P exec vitest run tests/clase-visible.test.ts tests/alumna-clase-sola.test.ts tests/booking-llegada.test.ts tests/alumnas-alta.test.ts tests/dias-abiertos.test.ts tests/booking-decide.test.ts tests/booking-horario-cambio.test.ts
P exec tsc --noEmit
P lint
P test:pg -- tests/pg/critica-clase-sola.pg.test.ts
```
Esperado: todo en verde. Si `tsc` marca otra llamada a `assertBookable` sin `abiertaSolaAt` (una prueba con un objeto a mano), se le suma `abiertaSolaAt: null`.

- [ ] **Paso 15: Vitest completo (toca reservas y la alumna) y commit.**

```bash
P exec vitest run
git -C "W" add -A src tests
git -C "W" commit -m "Crítica 1, T0.3: la alumna ve una clase si ve su día o si se abrió sola (claseVisible)"
git -C "W" log --format=%B -1 | grep -ci claude
```
Esperado: Vitest completo en verde; el último da 0.

Al terminar la tanda 0, la sesión avisa al usuario y espera que cambie el esfuerzo a high (cabecera del plan).

---

## Línea A · F1 Lo abierto y lo sin abrir en Clases

Worktree `.worktrees\r-critica-a`, rama `reservas-critica-a`, sale de la punta de la tanda 0; puerto 3141. Opus high (servidor, permisos y pantallas con dibujo). Una tarea tras otra; A3 y A4 pueden ir a la vez (A3 solo escribe pruebas).

| Id | Qué | Depende de | Archivos que toca |
|---|---|---|---|
| A1 | La regla y el servidor: `abrirClaseSola`, `cerrarClaseSola` | T0.3 | `src/lib/booking/clase-sola.ts` (nuevo), `src/lib/booking/abrir-dias.ts`, `src/lib/booking/textos-abrir.ts`; `tests/booking-clase-sola.test.ts` (nuevo) |
| A2 | Con permiso y bitácora; las dos acciones | A1 | `src/lib/equipo/abrir.ts`; **Clases:** `src/app/panel/clases/actions.ts`; `tests/equipo-clase-sola.test.ts` (nuevo) |
| A3 | Postgres real: cerrar mientras alguien reserva; «Abrir ya», la semana y su «Deshacer» no la tocan | A2 | `tests/pg/critica-clase-sola.pg.test.ts` (lo creó T0.3) |
| A4 | La lectura: `abiertaSola` y `cerrable` en el día y la semana | A1 | `src/lib/equipo/dia.ts`, `src/lib/equipo/semana.ts`, `src/app/panel/muestrario/inicio/datos-clases.ts`; pruebas que arman esos tipos a mano |
| A5 | Lo puro de Clases, los tipos de hoja y guardar | A2, A4 | `src/lib/panel/clases/clase-sola.ts` (nuevo); **Clases:** `contexto.ts`, `guardar-clase-sola.ts` (nuevo); `tests/clases-clase-sola.test.ts` (nuevo) |
| A6 | Las hojas «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» | A5 | **Clases:** `hoja-clase-sola.tsx` (nuevo), `hojas.tsx`; `tests/hoja-clase-sola.test.tsx` (nuevo) |
| A7 | El día: «Sin abrir» en las tarjetas y los siete días; el toque | A6 | **Clases:** `vista-dia.tsx`; `tests/e2e/clases-dia.spec.ts` |
| A8 | La semana: «Sin abrir» en la cabeza, el renglón de la abierta sola, el toque | A6 | **Clases:** `vista-semana.tsx`, `src/lib/panel/clases/semana.ts`; `tests/clases-semana.test.ts`, `tests/e2e/clases-semana.spec.ts` |
| A9 | «Abrir ya» un día con la pista «Solo» / «Desde» | T0.3 | `src/lib/panel/clases/abrir-ya.ts`; **Clases:** `guardar-abrir-ya.ts`, `hoja-abrir-ya.tsx`; `src/app/globals.css`; `tests/clases-abrir-ya.test.ts`, `tests/clases-guardar-abrir-ya.test.ts`, `tests/e2e/clases-dias-celular.spec.ts`, `tests/e2e/capturas-clases-dias.spec.ts` |

**Archivos de Clases que toca la línea A** (para las otras líneas): `src/app/panel/clases/{actions.ts, contexto.ts, hojas.tsx, vista-dia.tsx, vista-semana.tsx, hoja-abrir-ya.tsx, guardar-abrir-ya.ts}` y los nuevos `hoja-clase-sola.tsx` y `guardar-clase-sola.ts`; `src/lib/panel/clases/{semana.ts, abrir-ya.ts}` y el nuevo `clase-sola.ts`. **No toca** `hoja-agregar.tsx` ni `dias-celular.tsx`: la tira ya pinta lo sin abrir solo con la línea fina (`dias-celular.tsx:186-198`), que es lo que pide el dibujo. La línea B (F2) toca después `vista-semana.tsx` (el «+» de la cabeza va entre «Sin abrir» y el número, `c1-a.js:129`) y `actions.ts`: **B espera a A8** para `vista-semana.tsx`. `src/app/globals.css` lo toca A9, solo sumando al final (unos `@keyframes`).

**Lo que no es de la línea A:**
- La rejilla de 2 y de 1 tarjetas por renglón con la clase abierta a un lado (dibujo, vuelta 2, «Medidas»: con 520 o menos de día, dos por renglón y los siete días sin «Sin abrir»; con 380 o menos, una). Toca `FICHAS` de `vista-dia.tsx` y va con F4 (tarea C-final), que es quien cambia esos anchos. Se anota aquí para que C-final la tome.
- Del ajuste de la semana a menos de 148 por día (`c1-a.css:82-83`), la línea A toma solo lo de «Sin abrir» y la fecha. El «+» chico (`.c1a-mas`), el aire del día con domingo (`.c1a-wd`) y el hueco (`button.b1-w1-t.ab`) son de F2.

---

### Tarea A1: La regla y el servidor

**Archivos:**
- Crear: `src/lib/booking/clase-sola.ts`
- Modificar: `src/lib/booking/textos-abrir.ts` (al final)
- Modificar: `src/lib/booking/abrir-dias.ts` (imports, líneas 1-14; comentario de arriba, líneas 16-25; funciones nuevas al final)
- Crear: `tests/booking-clase-sola.test.ts`

- [ ] **Paso 1: la prueba que falla.** Crear `tests/booking-clase-sola.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, diaAbierto, waitlistEntry } from '@/db/schema';
import { abrirClaseSola, cerrarClaseSola } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ESPERA_ACTIVA, porQueNoSeAbre, porQueNoSeCierra } from '@/lib/booking/clase-sola';
import { grantPackage } from '@/lib/booking/packages';
import { ALGUIEN_RESERVO_NO_SE_CIERRA, YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

/* Abrir y volver a cerrar una sola clase (crítica 1, F1; spec §4). El actor del equipo, con su permiso, lo prueba A2. */

const NOW = at('2026-11-23', '10:00'); // lunes: las alumnas ven hasta el 30 nov
const LEJOS = '2026-12-03';
const programada = { status: 'programada', startsAt: at(LEJOS, '18:00'), abiertaSolaAt: null };

describe('la regla, pura', () => {
  const sinVer = { now: NOW, diaVisible: false };
  it('abrir: en pie, sin empezar y con su día sin ver; ya abierta no es error', () => {
    expect(porQueNoSeAbre(programada, sinVer)).toBeNull();
    expect(porQueNoSeAbre({ ...programada, status: 'cancelada' }, sinVer)).toBe('cancelada');
    expect(porQueNoSeAbre({ ...programada, startsAt: at('2026-11-23', '08:00') }, sinVer)).toBe('empezo');
    expect(porQueNoSeAbre(programada, { now: NOW, diaVisible: true })).toBe('dia_abierto');
    expect(porQueNoSeAbre({ ...programada, abiertaSolaAt: NOW }, sinVer)).toBe('ya_abierta');
  });
  it('cerrar: abierta sola, sin reservas en pie ni espera activa', () => {
    const sola = { ...programada, abiertaSolaAt: NOW };
    expect(porQueNoSeCierra(sola, { ...sinVer, reservasEnPie: 0, enEspera: 0 })).toBeNull();
    expect(porQueNoSeCierra(sola, { ...sinVer, reservasEnPie: 1, enEspera: 0 })).toBe('con_alumnas');
    expect(porQueNoSeCierra(sola, { ...sinVer, reservasEnPie: 0, enEspera: 1 })).toBe('con_alumnas');
    expect(porQueNoSeCierra(programada, { ...sinVer, reservasEnPie: 0, enEspera: 0 })).toBe('ya_cerrada');
    expect(porQueNoSeCierra(sola, { now: NOW, diaVisible: true, reservasEnPie: 0, enEspera: 0 })).toBe('dia_abierto');
  });
  it('la espera que cuenta', () => expect(ESPERA_ACTIVA).toEqual(['esperando', 'ofrecida']));
});

let db: Db;
let studio: Studio;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  clase = await makeClass(db, studio, LEJOS, '18:00');
});
const fila = async () => (await db.select().from(classSession).where(eq(classSession.id, clase)))[0];
async function conReserva() {
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  return { s, ...(await book(db, alumna(s), { studentId: s, classId: clase }, NOW)) };
}

describe('abrirClaseSola', () => {
  it('guarda cuándo y quién; un doble toque contesta que ya estaba, sin error', async () => {
    expect(await abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect(await fila()).toMatchObject({ abiertaSolaAt: NOW, abiertaSolaPor: null });
    expect(await abrirClaseSola(db, SISTEMA, { classId: clase }, at('2026-11-23', '10:05'))).toEqual({ yaEstaba: true });
    expect((await fila()).abiertaSolaAt).toEqual(NOW);
  });
  it('no la abre si su día ya se ve, si se canceló o si no existe', async () => {
    const cerca = await makeClass(db, studio, '2026-11-26', '18:00');
    await expect(abrirClaseSola(db, SISTEMA, { classId: cerca }, NOW)).rejects.toThrow(YA_LO_VEN);
    await db.insert(diaAbierto).values({ localDate: LEJOS });
    await expect(abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(YA_LO_VEN);
    await db.delete(diaAbierto);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, clase));
    await expect(abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
    await expect(abrirClaseSola(db, SISTEMA, { classId: 'no-es-un-id' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });
  it('a una alumna, no', async () => {
    // `as never`: el tipo ya no deja pasar a una alumna; aquí se prueba que la función también la frena.
    await expect(abrirClaseSola(db, alumna('s1') as never, { classId: clase }, NOW)).rejects.toThrow('No encontramos esa clase.');
  });
});

describe('cerrarClaseSola', () => {
  beforeEach(async () => void (await abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)));

  it('sin nadie: vuelve a «Sin abrir»; otra vez, ya estaba', async () => {
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect(await fila()).toMatchObject({ abiertaSolaAt: null, abiertaSolaPor: null });
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: true });
  });
  it('con una reserva en pie, no; cancelada a tiempo, ya no cuenta', async () => {
    const { s, bookingId } = await conReserva();
    await expect(cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(ALGUIEN_RESERVO_NO_SE_CIERRA);
    expect((await fila()).abiertaSolaAt).toEqual(NOW);
    await cancelBooking(db, alumna(s), { studentId: s, bookingId }, NOW);
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
  });
  it('con alguien esperando, no; retirada, ya no cuenta', async () => {
    const s = await makeStudent(db);
    const [w] = await db.insert(waitlistEntry).values({ classId: clase, studentId: s, status: 'esperando' }).returning({ id: waitlistEntry.id });
    await expect(cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(ALGUIEN_RESERVO_NO_SE_CIERRA);
    await db.update(waitlistEntry).set({ status: 'retirada' }).where(eq(waitlistEntry.id, w.id));
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
  });
  it('con su día ya abierto, no se cierra la clase sola', async () => {
    await db.insert(diaAbierto).values({ localDate: LEJOS });
    await expect(cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(YA_LO_VEN);
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/booking-clase-sola.test.ts
```
Esperado: FALLA (no existen `clase-sola.ts`, `abrirClaseSola` ni `ALGUIEN_RESERVO_NO_SE_CIERRA`).

- [ ] **Paso 3: la regla pura.** Crear `src/lib/booking/clase-sola.ts`:

```ts
import type { ClassRow } from './core';

/*
 * Abrir una sola clase antes que su día (crítica 1, F1; spec §4). Puro: lo usan el servidor (`abrir-dias.ts`, con la clase
 * bloqueada) y la lectura del día y de la semana (`cerrable`, `equipo/dia.ts` y `equipo/semana.ts`), con la misma regla.
 */

/** La lista de espera que cuenta: quien espera o tiene un lugar ofrecido. La vencida y la retirada, no (spec §4). */
export const ESPERA_ACTIVA = ['esperando', 'ofrecida'];

type LaClase = Pick<ClassRow, 'status' | 'startsAt' | 'abiertaSolaAt'>;
/** `diaVisible`: las alumnas ya ven su día (`veLaAlumna`). */
type Cuando = { now: Date; diaVisible: boolean };

export type NoSeAbre = 'cancelada' | 'empezo' | 'dia_abierto' | 'ya_abierta';
export type NoSeCierra = 'cancelada' | 'empezo' | 'dia_abierto' | 'ya_cerrada' | 'con_alumnas';

function enPieYSinVer(c: LaClase, { now, diaVisible }: Cuando): 'cancelada' | 'empezo' | 'dia_abierto' | null {
  if (c.status !== 'programada') return 'cancelada';
  if (now.getTime() >= c.startsAt.getTime()) return 'empezo';
  return diaVisible ? 'dia_abierto' : null;
}

/** Por qué no se abre sola; `null`: se puede. `ya_abierta` no es un error: un doble toque contesta «Listo». */
export function porQueNoSeAbre(c: LaClase, cuando: Cuando): NoSeAbre | null {
  return enPieYSinVer(c, cuando) ?? (c.abiertaSolaAt !== null ? 'ya_abierta' : null);
}

/**
 * Por qué no se vuelve a cerrar; `null`: se puede. Con reservas en pie (`reservada`, `tomada` o `falta`) o con alguien activo
 * en la lista de espera, no: la misma regla que al cancelar una clase (aprobada por texto el 2026-12-15). `ya_cerrada` no es
 * un error.
 */
export function porQueNoSeCierra(c: LaClase, cuando: Cuando & { reservasEnPie: number; enEspera: number }): NoSeCierra | null {
  const no = enPieYSinVer(c, cuando);
  if (no) return no;
  if (c.abiertaSolaAt === null) return 'ya_cerrada';
  return cuando.reservasEnPie > 0 || cuando.enEspera > 0 ? 'con_alumnas' : null;
}
```

- [ ] **Paso 4: el texto.** Al final de `src/lib/booking/textos-abrir.ts`:

```ts
/** Al volver a cerrar una clase abierta sola en la que alguien ya reservó o espera (F1, vuelta 2). Lo reconoce su hoja. */
export const ALGUIEN_RESERVO_NO_SE_CIERRA = 'Alguien acaba de reservar: ya no se puede cerrar.';
```

- [ ] **Paso 5: el servidor.** En `src/lib/booking/abrir-dias.ts`, los imports (líneas 2-14) quedan así (la línea 1, `randomUUID`, no cambia):

```ts
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, diaAbierto, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { armadoHasta, aunSinClases } from './clase-extra';
import { ESPERA_ACTIVA, porQueNoSeAbre, porQueNoSeCierra } from './clase-sola';
import { candadoDelDia } from './class-move';
import { actorId, assertStudio, inBookingTx, lockClass, type ClassRow, type StudioActor } from './core';
import { HOLDING } from './decide';
import { diasAbiertos, veLaAlumna } from './dias-abiertos';
import { ponerAlDia, type PuestaAlDia } from './horario-cambio';
import { getBookingRules } from './rules';
import { ALGUIEN_RESERVO_NO_SE_CIERRA, YA_LO_VE_LA_SEMANA, YA_LO_VEN } from './textos-abrir';
import { addDays, isRealDate, studioDate, weekdayOf } from './time';
```

Al comentario de arriba, antes del cierre ` */` de la línea 25, sumar:

```ts
 * Una sola clase (crítica 1, F1): `abrirClaseSola` y `cerrarClaseSola` toman los mismos candados en el mismo orden
 * (`candadoDeDias`, el de su día y la clase) y solo cambian `abierta_sola_at` y `abierta_sola_por`. Lo de los días
 * (`abrirDia`, `abrirSemana`, `deshacerSemana`) no lee ni cambia esas columnas.
```

Al final del archivo:

```ts
const NO_ESTA = 'Esa clase ya no está en el horario.';
/** Lo que se le dice al equipo cuando no se puede abrir o cerrar una sola clase. */
const NO_SE_PUEDE = {
  cancelada: 'Esta clase ya estaba cancelada.',
  empezo: 'Esta clase ya empezó.',
  dia_abierto: YA_LO_VEN,
  con_alumnas: ALGUIEN_RESERVO_NO_SE_CIERRA,
} as const;

/**
 * La clase con sus candados, en el orden de este archivo: `candadoDeDias`, el de su día (`candadoDelDia`) y la clase
 * (`lockClass`). Su fecha se lee antes sin candado para saber qué día pedir: una clase no cambia de fecha (moverla es en
 * el mismo día, como en `moveClass`). Quien reserva bloquea la misma clase (`book`): una cosa a la vez.
 */
async function claseConCandados(tx: Tx, classId: string): Promise<ClassRow> {
  const [dia] = isUuid(classId) ? await tx.select({ localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, classId)) : [];
  if (!dia) throw new UserFacingError(NO_ESTA);
  await candadoDeDias(tx);
  await candadoDelDia(tx, dia.localDate);
  return lockClass(tx, classId);
}

/** Si las alumnas ya ven ese día (de hoy a hoy + `abreDias`, o abierto antes). */
async function diaVisible(tx: Tx, fecha: string, now: Date): Promise<boolean> {
  const today = studioDate(now);
  return veLaAlumna(fecha, today, await getBookingRules(tx), await diasAbiertos(tx, today));
}

/**
 * «¿Abrir solo esta clase?» (crítica 1, F1): las alumnas la ven y la reservan aunque su día siga sin abrir (`claseVisible`).
 * Ya abierta, contesta `yaEstaba` sin error (un doble toque, o un intento que se quedó sin respuesta). No se avisa a nadie.
 * `alGuardar` corre al final, en la misma transacción (ahí el panel escribe la bitácora).
 */
export async function abrirClaseSola(
  db: Db,
  actor: StudioActor,
  input: { classId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ yaEstaba: boolean }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await claseConCandados(tx, input.classId);
    const no = porQueNoSeAbre(cls, { now, diaVisible: await diaVisible(tx, cls.localDate, now) });
    if (no === 'ya_abierta') return { yaEstaba: true };
    if (no) throw new UserFacingError(NO_SE_PUEDE[no]);
    await tx.update(classSession).set({ abiertaSolaAt: now, abiertaSolaPor: actorId(actor) }).where(eq(classSession.id, cls.id));
    await alGuardar?.(tx, cls);
    return { yaEstaba: false };
  });
}

/**
 * «¿Cerrar esta clase?»: la abierta sola vuelve a «Sin abrir» y se abre con su día. Solo si su día sigue sin abrir y nadie
 * la reservó ni espera lugar (`porQueNoSeCierra`); si alguien reservó mientras tanto, `ALGUIEN_RESERVO_NO_SE_CIERRA`. Ya
 * cerrada, `yaEstaba` sin error.
 */
export async function cerrarClaseSola(
  db: Db,
  actor: StudioActor,
  input: { classId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ yaEstaba: boolean }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await claseConCandados(tx, input.classId);
    const [{ n: reservasEnPie }] = await tx.select({ n: count() }).from(booking).where(and(eq(booking.classId, cls.id), inArray(booking.status, HOLDING)));
    const [{ n: enEspera }] = await tx
      .select({ n: count() })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ESPERA_ACTIVA)));
    const no = porQueNoSeCierra(cls, { now, diaVisible: await diaVisible(tx, cls.localDate, now), reservasEnPie, enEspera });
    if (no === 'ya_cerrada') return { yaEstaba: true };
    if (no) throw new UserFacingError(NO_SE_PUEDE[no]);
    await tx.update(classSession).set({ abiertaSolaAt: null, abiertaSolaPor: null }).where(eq(classSession.id, cls.id));
    await alGuardar?.(tx, cls);
    return { yaEstaba: false };
  });
}
```

- [ ] **Paso 6: correrla, tipos y lint.**

```bash
P exec vitest run tests/booking-clase-sola.test.ts tests/equipo-abrir-dias.test.ts
P exec tsc --noEmit
P lint
```
Esperado: todo en verde (la de abrir días no cambia).

- [ ] **Paso 7: commit.**

```bash
git -C "W" add src/lib/booking/clase-sola.ts src/lib/booking/abrir-dias.ts src/lib/booking/textos-abrir.ts tests/booking-clase-sola.test.ts
git -C "W" commit -m "Crítica 1, A1: abrir y volver a cerrar una sola clase, con los candados de abrir días"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A2: Con permiso y bitácora; las dos acciones

**Archivos:**
- Modificar: `src/lib/equipo/abrir.ts` (import de la línea 5; dos funciones nuevas después de `deshacerClaseExtraEquipo`)
- Modificar: `src/app/panel/clases/actions.ts` (import de la línea 8; dos acciones después de `deshacerClaseExtraAction`, línea 157)
- Crear: `tests/equipo-clase-sola.test.ts`

- [ ] **Paso 1: la prueba que falla.** Crear `tests/equipo-clase-sola.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession } from '@/db/schema';
import { abrirClaseSolaEquipo, cerrarClaseSolaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/* «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» desde el panel (crítica 1, F1; spec §12): `clases.ver_todas` y `clases.abrir`. */

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let gerencia: Equipo;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
  clase = await makeClass(db, studio, '2026-12-03', '18:00');
});
const bitacora = () => db.select({ action: auditLog.action, summary: auditLog.summary, actorId: auditLog.actorId }).from(auditLog);

describe('abrir y cerrar una sola clase desde el panel', () => {
  it('Gerencia la abre: quién, cuándo y su renglón; un doble toque no deja otro', async () => {
    expect(await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect((await db.select().from(classSession).where(eq(classSession.id, clase)))[0]).toMatchObject({ abiertaSolaAt: NOW, abiertaSolaPor: gerencia.id });
    expect(await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: true });
    const renglones = await bitacora();
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ action: 'clase.abrir_sola', actorId: gerencia.id });
    expect(renglones[0].summary).toMatch(/^Abrió antes la clase del .+ a las 6:00 PM$/);
  });

  it('la vuelve a cerrar, con su renglón', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    expect(await cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    const renglones = await bitacora();
    expect(renglones.map((r) => r.action).sort()).toEqual(['clase.abrir_sola', 'clase.cerrar_sola']);
    expect(renglones.find((r) => r.action === 'clase.cerrar_sola')!.summary).toMatch(/^Cerró otra vez la clase del .+ a las 6:00 PM$/);
  });

  it('Recepción y la coach no la abren ni la cierran', async () => {
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirClaseSolaEquipo(db, e, { classId: clase }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cerrarClaseSolaEquipo(db, e, { classId: clase }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(await bitacora()).toEqual([]);
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/equipo-clase-sola.test.ts
```
Esperado: FALLA (`abrirClaseSolaEquipo` no existe).

- [ ] **Paso 3: los envoltorios.** En `src/lib/equipo/abrir.ts`, línea 5:

```ts
import { abrirClaseSola, abrirDia, abrirSemana, cerrarClaseSola, deshacerSemana } from '@/lib/booking/abrir-dias';
```
Después de `deshacerClaseExtraEquipo`:

```ts
/**
 * «¿Abrir solo esta clase?» (crítica 1, F1): las alumnas la ven y la reservan aunque su día siga sin abrir. Pide lo mismo que
 * abrir un día (`puedeAbrir`). Un doble toque contesta `yaEstaba` y no deja otro renglón en la bitácora.
 */
export async function abrirClaseSolaEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puedeAbrir(e);
  return abrirClaseSola(db, actor, input, now, async (tx, cls) => {
    await logAudit(tx, { actorId: e.id, action: 'clase.abrir_sola', entity: 'clase', entityId: cls.id, summary: `Abrió antes la clase del ${cuando(cls)}` });
  });
}

/** «¿Cerrar esta clase?»: la abierta sola, sin reservas en pie ni espera activa, vuelve a «Sin abrir». */
export async function cerrarClaseSolaEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puedeAbrir(e);
  return cerrarClaseSola(db, actor, input, now, async (tx, cls) => {
    await logAudit(tx, { actorId: e.id, action: 'clase.cerrar_sola', entity: 'clase', entityId: cls.id, summary: `Cerró otra vez la clase del ${cuando(cls)}` });
  });
}
```

- [ ] **Paso 4: las acciones.** En `src/app/panel/clases/actions.ts`, línea 8:

```ts
import { abrirClaseEquipo, abrirClaseSolaEquipo, abrirDiaEquipo, abrirSemanaEquipo, cerrarClaseSolaEquipo, deshacerClaseExtraEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
```
Después de `deshacerClaseExtraAction` (línea 157):

```ts
/** «¿Abrir solo esta clase?» (crítica 1, F1). Ya abierta, `{ yaEstaba: true }` sin error. */
export async function abrirClaseSolaAction(input: { classId: string }) {
  return refrescar(await runEquipoAction(async (e) => abrirClaseSolaEquipo(db, e, entrada(claseIdSchema, input), new Date()), 'abrirClaseSolaAction'));
}
/** «¿Cerrar esta clase?»: solo sin reservas en pie ni espera activa. Ya cerrada, `{ yaEstaba: true }` sin error. */
export async function cerrarClaseSolaAction(input: { classId: string }) {
  return refrescar(await runEquipoAction(async (e) => cerrarClaseSolaEquipo(db, e, entrada(claseIdSchema, input), new Date()), 'cerrarClaseSolaAction'));
}
```

- [ ] **Paso 5: correrla, tipos y lint.**

```bash
P exec vitest run tests/equipo-clase-sola.test.ts tests/booking-clase-sola.test.ts
P exec tsc --noEmit
P lint
```
Esperado: en verde.

- [ ] **Paso 6: commit.**

```bash
git -C "W" add src/lib/equipo/abrir.ts src/app/panel/clases/actions.ts tests/equipo-clase-sola.test.ts
git -C "W" commit -m "Crítica 1, A2: abrir y cerrar una sola clase desde el panel, con permiso y bitácora"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A3: Postgres real: la reserva a la vez, «Abrir ya» y el «Deshacer»

**Archivos:**
- Modificar: `tests/pg/critica-clase-sola.pg.test.ts` (lo creó T0.3: imports, `beforeAll` y dos `describe` al final)

- [ ] **Paso 1: las pruebas.** En `tests/pg/critica-clase-sola.pg.test.ts`, los imports quedan:

```ts
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking, classSession } from '@/db/schema';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { grantPackage } from '@/lib/booking/packages';
import { ALGUIEN_RESERVO_NO_SE_CIERRA } from '@/lib/booking/textos-abrir';
import { abrirClaseSolaEquipo, abrirDiaEquipo, abrirSemanaEquipo, cerrarClaseSolaEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
import type { Equipo } from '@/lib/equipo/acceso';
import { writeState } from '@/lib/system-state';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';
```
Debajo de `let studio: Studio;` sumar `let gerencia: Equipo;` y `const { overlap } = overlapTools(() => ctx);`. En el `beforeAll`, después de `studio = await makeStudio(ctx.db);`, sumar `gerencia = await makeEquipo(ctx.db, 'duena');`. Al final del archivo:

```ts
const laClase = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0];

describe('cerrar una clase sola mientras alguien la reserva (Postgres real)', () => {
  it('en los dos órdenes: o se cierra sin la reserva, o se queda abierta con ella', async () => {
    for (const [primero, fecha] of [
      ['cerrar', '2026-12-04'],
      ['reservar', '2026-12-05'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, fecha, '18:00');
      await abrirClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW);
      const s = await conPaquete(`Reserva ${primero}`);
      const cerrar = () => cerrarClaseSolaEquipo(ctx.newDb(), gerencia, { classId: cls }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s), { studentId: s, classId: cls }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'cerrar' ? [cerrar, reservar] : [reservar, cerrar], { inOrder: true });
      const reservas = await ctx.db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
      const sola = (await laClase(cls)).abiertaSolaAt !== null;
      // Nunca una reserva en una clase que la alumna ya no ve, ni una clase sola cerrada con alguien dentro.
      expect(sola, primero).toBe(reservas.length === 1);
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      if (primero === 'cerrar') {
        expect((reason(r[1]) as Error).message).toBe('Esta clase se abre 7 días antes.');
        expect(sola).toBe(false);
      } else {
        expect((reason(r[1]) as Error).message).toBe(ALGUIEN_RESERVO_NO_SE_CIERRA);
        expect(sola).toBe(true);
      }
    }
  });
});

describe('lo de los días no toca la clase sola (Postgres real)', () => {
  it('«Abrir ya» un día no la cambia; con su día abierto ya no se cierra sola', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-12-02', '18:00');
    await abrirClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW);
    const antes = await laClase(cls);
    await abrirDiaEquipo(ctx.db, gerencia, { fecha: '2026-12-02', conIntermedios: false }, at('2026-11-23', '11:00'));
    expect(await laClase(cls)).toMatchObject({ abiertaSolaAt: antes.abiertaSolaAt, abiertaSolaPor: gerencia.id, status: 'programada' });
    await expect(cerrarClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW)).rejects.toThrow('Las alumnas ya ven ese día.');
  });

  it('abrir la semana y su «Deshacer»: la clase sola sigue abierta sola, en pie, y la alumna la sigue viendo', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-12-08', '18:00');
    await abrirClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW);
    const antes = await laClase(cls);
    const { lote, dias } = await abrirSemanaEquipo(ctx.db, gerencia, { lunes: '2026-12-07' }, NOW);
    expect(dias).toContain('2026-12-08');
    expect((await laClase(cls)).abiertaSolaAt).toEqual(antes.abiertaSolaAt);
    await deshacerSemanaEquipo(ctx.db, gerencia, { lote }, NOW);
    expect((await diasAbiertos(ctx.db, '2026-11-23')).has('2026-12-08')).toBe(false);
    // Sin horario de siempre para ese día, poner al día cancelaría una clase del horario sin alumnas: la sola no, ya la ven
    // (T0.3, `planDelDia`).
    expect(await laClase(cls)).toMatchObject({ abiertaSolaAt: antes.abiertaSolaAt, status: 'programada' });
    const s = await conPaquete('Semana sola');
    const h = await loadHorario(ctx.db, s, NOW);
    expect(h.days.find((d) => d.date === '2026-12-08')?.classes.map((c) => c.id)).toEqual([cls]);
  });
});
```

> El orden del caso de la reserva sigue el caso 5 de `tests/pg/panel-ajustes.pg.test.ts` (el «Deshacer» contra una reserva): `holdClass` toma la clase en otra conexión y `inOrder` lanza cada operación cuando la anterior ya espera el candado.

- [ ] **Paso 2: correrlas.** Primero tipos; luego Postgres real (Docker y 6 GB libres; si no los hay, se sigue con A4 y se corre al terminarla).

```bash
P exec tsc --noEmit
P test:pg -- tests/pg/critica-clase-sola.pg.test.ts
```
Esperado: 4 pasan. Cubren código ya escrito (A1, A2, T0.3), así que deben pasar a la primera. Si una falla, es un error de A1 o de T0.3: se busca la causa con la skill de depuración, no se ajusta la prueba.

- [ ] **Paso 3: commit.**

```bash
git -C "W" add tests/pg/critica-clase-sola.pg.test.ts
git -C "W" commit -m "Crítica 1, A3: Postgres real, cerrar la clase sola mientras alguien reserva y lo de los días"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A4: La lectura: `abiertaSola` y `cerrable`

**Archivos:**
- Modificar: `src/lib/equipo/dia.ts` (imports, líneas 10-13; tipo `ClaseEquipo`, después de `siSeCancela`, ~línea 72; `armar`, después de `leeNota`, ~línea 198, y el objeto que devuelve, ~línea 240)
- Modificar: `src/lib/equipo/semana.ts` (imports, líneas 3 y 10; tipo `ClaseDeLaSemana`, línea 55; después de `reservasDe`, línea 137; `clase(c)`, líneas 150-174)
- Modificar (sumar `abiertaSola: false, cerrable: false` al objeto): `src/app/panel/muestrario/inicio/datos-clases.ts:52`, `tests/clases-clase-vista.test.tsx:28`, `tests/clases-primer-html.test.tsx:14`, `tests/hoja-cancelar-clase.test.tsx:69`, `tests/hoja-reservar.test.tsx:62`, `tests/clases-semana.test.ts:29`, `tests/clases-semana-vista.test.tsx:20`
- Modificar: `tests/equipo-clase-sola.test.ts` (un `describe` más)

- [ ] **Paso 1: la prueba que falla.** En `tests/equipo-clase-sola.test.ts`, sumar a los imports `book` (`@/lib/booking/book`), `grantPackage` (`@/lib/booking/packages`), `diaParaEquipo` (`@/lib/equipo/dia`), `semanaParaEquipo` (`@/lib/equipo/semana`), `diaAbierto` (a los de `@/db/schema`) y `SISTEMA`, `alumna`, `makeStudent` (a los de `./helpers/booking`). Al final:

```ts
describe('lo que lee el panel', () => {
  const laDelDia = async () => (await diaParaEquipo(db, gerencia, '2026-12-03', NOW)).find((c) => c.id === clase)!;
  const laDeLaSemana = async () =>
    (await semanaParaEquipo(db, gerencia, '2026-11-30', NOW)).dias.find((d) => d.fecha === '2026-12-03')!.clases.find((c) => c.id === clase)!;

  it('sin abrir: ni sola ni cerrable', async () => {
    expect(await laDelDia()).toMatchObject({ abiertaSola: false, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: false, cerrable: false });
  });
  it('abierta sola y sin nadie: cerrable; con una reserva, ya no', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    expect(await laDelDia()).toMatchObject({ abiertaSola: true, cerrable: true });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: true, cerrable: true });
    const s = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
    await book(db, alumna(s), { studentId: s, classId: clase }, NOW);
    expect(await laDelDia()).toMatchObject({ abiertaSola: true, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: true, cerrable: false });
  });
  it('con su día ya abierto es como las demás', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    await db.insert(diaAbierto).values({ localDate: '2026-12-03' });
    expect(await laDelDia()).toMatchObject({ abiertaSola: false, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: false, cerrable: false });
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/equipo-clase-sola.test.ts
```
Esperado: FALLA (`abiertaSola` no viene).

- [ ] **Paso 3: el día.** En `src/lib/equipo/dia.ts`, sumar a los imports:

```ts
import { ESPERA_ACTIVA, porQueNoSeCierra } from '@/lib/booking/clase-sola';
import { diasAbiertos, veLaAlumna } from '@/lib/booking/dias-abiertos';
```
En el tipo `ClaseEquipo`, después de `siSeCancela`:

```ts
  /**
   * Se abrió sola (crítica 1, F1) y su día sigue sin abrir para las alumnas: se pinta como abierta. Con su día ya abierto,
   * `false`: es como las demás.
   */
  abiertaSola: boolean;
  /** Abierta sola y sin reservas en pie ni espera activa: tocarla pregunta «¿Cerrar esta clase?» (`porQueNoSeCierra`). */
  cerrable: boolean;
```
En `armar`, después de `const leeNota = …;`:

```ts
  // F1: las que se abrieron solas en un día que las alumnas aún no ven, y si se pueden volver a cerrar (la regla del servidor).
  const abiertos = await diasAbiertos(db, hoy);
  const conEspera = new Set(
    (
      await db
        .selectDistinct({ classId: waitlistEntry.classId })
        .from(waitlistEntry)
        .where(and(inArray(waitlistEntry.classId, ids), inArray(waitlistEntry.status, ESPERA_ACTIVA)))
    ).map((r) => r.classId),
  );
```
Dentro de `visibles.map(({ c, a }) => {`, después de `const suyas = …;`:

```ts
    const abiertaSola = c.abiertaSolaAt !== null && !veLaAlumna(c.localDate, hoy, rules, abiertos);
```
En el objeto que devuelve, después de `siSeCancela: …,`:

```ts
      abiertaSola,
      cerrable: abiertaSola && porQueNoSeCierra(c, { now, diaVisible: false, reservasEnPie: suyas.length, enEspera: conEspera.has(c.id) ? 1 : 0 }) === null,
```
(`ids` no está vacío ahí: `armar` sale antes si no hay ninguna visible; `suyas` son las reservas en pie, `HOLDING`).

- [ ] **Paso 4: la semana.** En `src/lib/equipo/semana.ts`, línea 3: `import { booking, classSession, reformer, user, waitlistEntry } from '@/db/schema';`, y sumar `import { ESPERA_ACTIVA, porQueNoSeCierra } from '@/lib/booking/clase-sola';`. En `ClaseDeLaSemana`, después de `cancelada`:

```ts
  /** Se abrió sola (crítica 1, F1) y su día sigue sin abrir: su renglón va en blanco. Como en `ClaseEquipo`. */
  abiertaSola: boolean;
  /** Abierta sola y sin reservas en pie ni espera activa: tocarla pregunta «¿Cerrar esta clase?». */
  cerrable: boolean;
```
Después de `const reservasDe = Map.groupBy(…);`:

```ts
  // F1: quién espera lugar en cada clase, para saber si la abierta sola se puede volver a cerrar.
  const conEspera = new Set(
    ids.length > 0
      ? (
          await db
            .selectDistinct({ classId: waitlistEntry.classId })
            .from(waitlistEntry)
            .where(and(inArray(waitlistEntry.classId, ids), inArray(waitlistEntry.status, ESPERA_ACTIVA)))
        ).map((r) => r.classId)
      : [],
  );
```
En `clase(c)`, después de `const fueraDeUso = …;`:

```ts
    const abiertaSola = c.abiertaSolaAt !== null && !veLaAlumna(c.localDate, today, rules, abiertos);
```
y en el objeto, después de `cancelada: …,`:

```ts
      abiertaSola,
      cerrable: abiertaSola && porQueNoSeCierra(c, { now, diaVisible: false, reservasEnPie: suyas.length, enEspera: conEspera.has(c.id) ? 1 : 0 }) === null,
```

- [ ] **Paso 5: los objetos a mano.** Sumar `abiertaSola: false, cerrable: false,` a cada objeto de la lista de **Archivos** (en `datos-clases.ts:52`, antes de `...mas`; en las pruebas, junto a `siSeCancela` o a `cancelada`).

- [ ] **Paso 6: correr, tipos y lint.**

```bash
P exec vitest run tests/equipo-clase-sola.test.ts tests/equipo-semana.test.ts tests/clases-semana.test.ts tests/clases-semana-vista.test.tsx tests/clases-clase-vista.test.tsx tests/clases-primer-html.test.tsx tests/hoja-cancelar-clase.test.tsx tests/hoja-reservar.test.tsx
P exec tsc --noEmit
P lint
```
Esperado: en verde. Si `tsc` marca otro objeto armado a mano, se le suman los dos campos.

- [ ] **Paso 7: commit.**

```bash
git -C "W" add -A src tests
git -C "W" commit -m "Crítica 1, A4: el día y la semana dicen qué clase se abrió sola y si se puede volver a cerrar"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A5: Lo puro de Clases, los tipos de hoja y guardar

**Archivos:**
- Crear: `src/lib/panel/clases/clase-sola.ts`
- Modificar: `src/app/panel/clases/contexto.ts` (import y la unión `HojaDeClases`, después de `abrir-ya`)
- Crear: `src/app/panel/clases/guardar-clase-sola.ts`
- Crear: `tests/clases-clase-sola.test.ts`

- [ ] **Paso 1: la prueba que falla.** Crear `tests/clases-clase-sola.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALGUIEN_RESERVO_NO_SE_CIERRA } from '@/lib/booking/textos-abrir';
import { GENERIC_ERROR } from '@/lib/messages';
import { alTocarLaClase, noSeGuardoClaseSola, noSeGuardoClaseSolaEl, seAbreSola, textoListoClaseSola } from '@/lib/panel/clases/clase-sola';

const abrirClaseSolaAction = vi.hoisted(() => vi.fn());
const cerrarClaseSolaAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/panel/clases/actions', () => ({ abrirClaseSolaAction, cerrarClaseSolaAction }));
const { alConfirmarClaseSola } = await import('@/app/panel/clases/guardar-clase-sola');

/* Abrir y volver a cerrar una sola clase desde Clases (crítica 1, F1; dibujo, vuelta 2). */

const n = (s: string) => s.replaceAll(' ', ' ');
const C = { id: 'k1', dia: '2026-12-17', time: '18:00' };
const enPie = { status: 'programada', abiertaSola: false, cerrable: false };

describe('qué hace tocar la clase', () => {
  it('quien abre días, en un día sin abrir: abrir o cerrar; si no, entra como siempre', () => {
    expect(alTocarLaClase(enPie, true, true)).toBe('abrir');
    expect(alTocarLaClase({ ...enPie, abiertaSola: true, cerrable: true }, true, true)).toBe('cerrar');
    // Abierta sola y con alguien: entra, y ahí se cancela como siempre (vuelta 2, punto 4).
    expect(alTocarLaClase({ ...enPie, abiertaSola: true, cerrable: false }, true, true)).toBe('entrar');
    expect(alTocarLaClase(enPie, false, true)).toBe('entrar');
    expect(alTocarLaClase(enPie, true, false)).toBe('entrar');
    expect(alTocarLaClase({ ...enPie, status: 'cancelada' }, true, true)).toBe('entrar');
  });
});

describe('lo que dice', () => {
  it('el «Listo», sin partir la hora', () => {
    expect(n(textoListoClaseSola('abrir-clase', C))).toBe('Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.');
    expect(n(textoListoClaseSola('cerrar-clase', C))).toBe('Listo. Se cerró la clase del jueves 17 a las 6:00 PM.');
    expect(textoListoClaseSola('abrir-clase', C)).toContain('las 6:00 PM');
  });
  it('cuándo se abre con su día', () => {
    expect(seAbreSola('2026-12-17', { hoy: '2026-12-09', vistaHasta: '2026-12-16' })).toBe('Se abre sola el jueves 10.');
  });
  it('el error: lo del servidor; sin red o sin detalle, el del dibujo; en un aviso, de qué clase era', () => {
    expect(noSeGuardoClaseSola('abrir-clase', null)).toBe('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    expect(noSeGuardoClaseSola('cerrar-clase', { message: GENERIC_ERROR })).toBe('No se pudo cerrar. Revisa tu internet y vuelve a intentar.');
    expect(noSeGuardoClaseSola('cerrar-clase', { message: ALGUIEN_RESERVO_NO_SE_CIERRA })).toBe(ALGUIEN_RESERVO_NO_SE_CIERRA);
    expect(n(noSeGuardoClaseSolaEl('cerrar-clase', C, null))).toBe('No se pudo cerrar la clase del jueves 17 a las 6:00 PM. Revisa tu internet y vuelve a intentar.');
  });
});

function pantalla() {
  const pasos: string[] = [];
  const estado = { aLaVista: true };
  return {
    pasos,
    estado,
    v: {
      ocupada: { current: false },
      aLaVista: () => estado.aLaVista,
      listo: (t: string) => pasos.push(`listo: ${n(t)}`),
      aviso: (t: string) => pasos.push(`aviso: ${n(t)}`),
      error: (t: string) => pasos.push(`error: ${t}`),
      gano: () => pasos.push('gano'),
      refrescar: () => pasos.push('refrescar'),
      cerrar: () => pasos.push('cerrar'),
    },
  };
}
const ok = { ok: true, data: { yaEstaba: false } };
beforeEach(() => {
  abrirClaseSolaAction.mockReset();
  cerrarClaseSolaAction.mockReset();
});

describe('guardar', () => {
  it('abre: «Listo» y cierra; dos toques piden una vez', async () => {
    const { v, pasos } = pantalla();
    abrirClaseSolaAction.mockResolvedValue(ok);
    await Promise.all([alConfirmarClaseSola('abrir-clase', C, v), alConfirmarClaseSola('abrir-clase', C, v)]);
    expect(abrirClaseSolaAction).toHaveBeenCalledTimes(1);
    expect(abrirClaseSolaAction).toHaveBeenCalledWith({ classId: 'k1' });
    expect(pasos).toEqual(['listo: Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.', 'cerrar']);
  });
  it('sin respuesta: el error y se puede volver a intentar; si ya estaba abierta, el servidor contesta bien', async () => {
    const { v, pasos } = pantalla();
    abrirClaseSolaAction.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: true, data: { yaEstaba: true } });
    await alConfirmarClaseSola('abrir-clase', C, v);
    expect(pasos.splice(0)).toEqual(['refrescar', 'error: No se pudo abrir. Revisa tu internet y vuelve a intentar.']);
    await alConfirmarClaseSola('abrir-clase', C, v);
    expect(pasos).toEqual(['listo: Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.', 'cerrar']);
  });
  it('alguien reservó mientras tanto: el error y el botón pasa a «Ver la clase»', async () => {
    const { v, pasos } = pantalla();
    cerrarClaseSolaAction.mockResolvedValue({ ok: false, message: ALGUIEN_RESERVO_NO_SE_CIERRA });
    await alConfirmarClaseSola('cerrar-clase', C, v);
    expect(pasos).toEqual(['refrescar', 'gano', `error: ${ALGUIEN_RESERVO_NO_SE_CIERRA}`]);
  });
  it('se cerró la hoja mientras guardaba: el resultado en un aviso', async () => {
    const { v, pasos, estado } = pantalla();
    cerrarClaseSolaAction.mockImplementation(async () => {
      estado.aLaVista = false;
      return { ok: false, message: ALGUIEN_RESERVO_NO_SE_CIERRA };
    });
    await alConfirmarClaseSola('cerrar-clase', C, v);
    expect(pasos).toEqual(['refrescar', `aviso: No se pudo cerrar la clase del jueves 17 a las 6:00 PM. ${ALGUIEN_RESERVO_NO_SE_CIERRA}`]);
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/clases-clase-sola.test.ts
```
Esperado: FALLA (no existen `clase-sola.ts` de Clases ni `guardar-clase-sola.ts`).

- [ ] **Paso 3: lo puro.** Crear `src/lib/panel/clases/clase-sola.ts`:

```ts
import type { CoachView } from '@/lib/alumna/horario';
import { addDays, daysBetween, laHora } from '@/lib/booking/time';
import { elDia } from './dia';
import { sinDetalle, sinInternet, textoDeFallo } from './textos';
import type { VentanaDeDias } from './ventana';

/* Abrir y volver a cerrar una sola clase desde Clases (crítica 1, F1; dibujo, vuelta 2: `c1cAbre`, `c1cCierra`, c1-c.js:62-77). Puro. */

/** Lo que la hoja necesita de la clase, venga del día (`ClaseEquipo`) o de la semana (`ClaseDeLaSemana`). */
export type ClaseSola = { id: string; dia: string; time: string; coach: CoachView };
export type TipoClaseSola = 'abrir-clase' | 'cerrar-clase';

/**
 * Qué hace tocar una clase: entrar (como siempre), preguntar «¿Abrir solo esta clase?» o «¿Cerrar esta clase?». Solo quien abre
 * días (`puedeAbrirClases`) y solo en un día que las alumnas aún no ven. Una cancelada, o una abierta sola con alguien dentro,
 * entra como siempre: ahí se usa «Cancelar la clase» (vuelta 2, punto 4).
 */
export function alTocarLaClase(c: { status: string; abiertaSola: boolean; cerrable: boolean }, diaSinAbrir: boolean, puedeAbrir: boolean): 'entrar' | 'abrir' | 'cerrar' {
  if (!puedeAbrir || !diaSinAbrir || c.status !== 'programada') return 'entrar';
  if (!c.abiertaSola) return 'abrir';
  return c.cerrable ? 'cerrar' : 'entrar';
}

/** «jueves 17 a las 6:00 PM», sin partir la hora (`c1cHr`). */
const cuando = (c: Pick<ClaseSola, 'dia' | 'time'>) => `${elDia(c.dia)} a ${laHora(c.time).replaceAll(' ', ' ')}`;

/** El «Listo» de cada hoja (`c1cListoA`, `c1cListoC`). */
export const textoListoClaseSola = (tipo: TipoClaseSola, c: Pick<ClaseSola, 'dia' | 'time'>) =>
  tipo === 'abrir-clase' ? `Listo. Ya pueden reservar el ${cuando(c)}.` : `Listo. Se cerró la clase del ${cuando(c)}.`;

/** El renglón de «¿Cerrar esta clase?»: cuándo se abre con su día (el mismo día que el «Se abre el …» de la semana, `abreEl`). */
export const seAbreSola = (dia: string, v: Pick<VentanaDeDias, 'hoy' | 'vistaHasta'>) => `Se abre sola el ${elDia(addDays(dia, -daysBetween(v.hoy, v.vistaHasta)))}.`;

/** El error en la hoja: lo que dijo el servidor; sin red o sin decir qué pasó, el del dibujo. */
export const noSeGuardoClaseSola = (tipo: TipoClaseSola, r: { message: string } | null) =>
  textoDeFallo(r, sinInternet(tipo === 'abrir-clase' ? 'No se pudo abrir' : 'No se pudo cerrar'));

/** El mismo, en un aviso, si la hoja se cerró mientras guardaba: ahí ya no se ve de qué clase era. */
export function noSeGuardoClaseSolaEl(tipo: TipoClaseSola, c: Pick<ClaseSola, 'dia' | 'time'>, r: { message: string } | null): string {
  const no = `No se pudo ${tipo === 'abrir-clase' ? 'abrir' : 'cerrar'} la clase del ${cuando(c)}`;
  return r && !sinDetalle(r.message) ? `${no}. ${r.message}` : sinInternet(no);
}
```

- [ ] **Paso 4: el tipo de hoja.** En `src/app/panel/clases/contexto.ts`, sumar `import type { ClaseSola } from '@/lib/panel/clases/clase-sola';` y, en `HojaDeClases`, después de `| { tipo: 'abrir-ya'; dia: string }`:

```ts
  /**
   * «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» (crítica 1, F1). `desde`: de dónde se tocó, para que «Ver la clase» la
   * abra como siempre (en el día, `abrirClase`; en la semana, `ir` a su día con la clase).
   */
  | { tipo: 'abrir-clase' | 'cerrar-clase'; clase: ClaseSola; desde: 'dia' | 'semana' }
```

- [ ] **Paso 5: guardar.** Crear `src/app/panel/clases/guardar-clase-sola.ts`:

```ts
import { ALGUIEN_RESERVO_NO_SE_CIERRA } from '@/lib/booking/textos-abrir';
import { noSeGuardoClaseSola, noSeGuardoClaseSolaEl, textoListoClaseSola, type ClaseSola, type TipoClaseSola } from '@/lib/panel/clases/clase-sola';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { abrirClaseSolaAction, cerrarClaseSolaAction } from './actions';

/*
 * Guardar «¿Abrir solo esta clase?» y «¿Cerrar esta clase?», sin React (se prueba con la acción de mentira). La pantalla es
 * `HojaClaseSola`. El servidor contesta bien (`yaEstaba`) si ya estaba así: un intento sin respuesta que se repite es «Listo».
 */

export type PantallaDeClaseSola = {
  /** Se toca una vez: se suelta solo si no salió. */
  ocupada: { current: boolean };
  /** ¿La hoja sigue abierta? Si no, el resultado va en un aviso. */
  aLaVista: () => boolean;
  listo: (texto: string) => void;
  aviso: (texto: string) => void;
  error: (texto: string) => void;
  /** Alguien reservó mientras tanto: el botón pasa a «Ver la clase» (vuelta 2). */
  gano: () => void;
  /** Lo de atrás quedó viejo: se vuelve a leer al irse la hoja (`useLoDeAtras`). */
  refrescar: () => void;
  cerrar: () => void;
};

/** Abre o cierra la clase. No rechaza: sin respuesta, `null`, así nada sube al `error.tsx`. */
export async function alConfirmarClaseSola(tipo: TipoClaseSola, c: Pick<ClaseSola, 'id' | 'dia' | 'time'>, v: PantallaDeClaseSola): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const accion = tipo === 'abrir-clase' ? abrirClaseSolaAction : cerrarClaseSolaAction;
  const r = await intentar(() => accion({ classId: c.id }));
  if (r?.ok) {
    v.listo(textoListoClaseSola(tipo, c));
    if (v.aLaVista()) v.cerrar();
    return;
  }
  v.ocupada.current = false;
  // Sin respuesta pudo haberse guardado; con el porqué del servidor, la pantalla de atrás quedó vieja.
  if (dejaVieja(r)) v.refrescar();
  if (!v.aLaVista()) {
    v.aviso(noSeGuardoClaseSolaEl(tipo, c, r));
    return;
  }
  if (tipo === 'cerrar-clase' && r !== null && r.message === ALGUIEN_RESERVO_NO_SE_CIERRA) v.gano();
  v.error(noSeGuardoClaseSola(tipo, r));
}
```

> Si `tsc` no acepta `r.message` después de `if (r?.ok) return` (la acción devuelve `ActionResult<{ yaEstaba: boolean }> | null`), se escribe como en `guardar-abrir-ya.ts:36`: `!!r && !r.ok && r.message === …`.

- [ ] **Paso 6: correr, tipos y lint.**

```bash
P exec vitest run tests/clases-clase-sola.test.ts
P exec tsc --noEmit
P lint
```
Esperado: en verde. `tsc` marca `hojas.tsx` solo si algo cambia de tipo ahí; la hoja nueva se registra en A6.

- [ ] **Paso 7: commit.**

```bash
git -C "W" add src/lib/panel/clases/clase-sola.ts src/app/panel/clases/contexto.ts src/app/panel/clases/guardar-clase-sola.ts tests/clases-clase-sola.test.ts
git -C "W" commit -m "Crítica 1, A5: qué hace tocar una clase sin abrir, sus textos y cómo se guarda"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A6: Las hojas «¿Abrir solo esta clase?» y «¿Cerrar esta clase?»

Valores del dibujo (vuelta 2, `c1cAbre` y `c1cCierra`, `fuente\c1-c.js:62-77`; medidas de `fuente\c1-a.css:51-55`):
- Ícono del título: calendario con palomita (`c14cal`) al abrir y candado al cerrar.
- El boleto (`.c1a-bol`): la hora a 30 (`h3{font-size:30px}`); «con …» a 15 y 2 bajo la hora (`.d-kh-s{margin-top:2px;font-size:15px}`).
- «Ver la clase» (`.c-tx.c1a-vc`): liga de 44 de alto (`min-height:44px`), como botón secundario.
- Entre los dos botones, 20 en tableta y computadora (`.d-hoja.c1a-h .d-seg-b{gap:20px}`).
- Abrir, sin renglón de apoyo. Cerrar lleva uno, con reloj: «Se abre sola el …».
- Con error, ni el renglón ni «Ver la clase». Mientras guarda, ni ✕ ni «Ver la clase».
- Si alguien reservó mientras tanto, el error y el botón principal pasa a «Ver la clase», sin otro.
- D-69: nada se pierde ni le llega a nadie, así que va con ✕ y sin «No…». Las reglas de hojas de `DESIGN_RULES.md` §6 (85 % en celular, ventana al centro en tableta, bajar deslizando) ya las pone `HojaD33`.

**Archivos:**
- Crear: `src/app/panel/clases/hoja-clase-sola.tsx`
- Modificar: `src/app/panel/clases/hojas.tsx` (import y una línea después de la de `abrir-ya`, línea 48)
- Crear: `tests/hoja-clase-sola.test.tsx`

- [ ] **Paso 1: la prueba que falla.** Crear `tests/hoja-clase-sola.test.tsx`. Su arranque es el de `tests/hoja-cancelar-clase.test.tsx:1-49` (los mismos `vi.mock` de `react`, `next/navigation`, `sonner`, `@/components/panel/listo`, `@/components/ui/button` y `@/components/panel/hoja-d33`), con estos cambios: el mock de acciones es `vi.mock('@/app/panel/clases/actions', () => ({ abrirClaseSolaAction: vi.fn(), cerrarClaseSolaAction: vi.fn() }));`. El resto, después de esos mocks:

```tsx
import { abrirClaseSolaAction, cerrarClaseSolaAction } from '@/app/panel/clases/actions';
import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { HojaClaseSola } from '@/app/panel/clases/hoja-clase-sola';
import { avisarListo } from '@/components/panel/listo';
import { ALGUIEN_RESERVO_NO_SE_CIERRA } from '@/lib/booking/textos-abrir';

const COACH = { id: 'c1', name: 'Andrea', short: 'Andrea', first: 'Andrea', photo: null };
const CLASE = { id: 'k1', dia: '2026-12-17', time: '18:00', coach: COACH };
const abrirClase = vi.fn();
const ir = vi.fn();
const alCerrar = vi.fn();
type Tipo = 'abrir-clase' | 'cerrar-clase';

/** Pinta la hoja con lo que guardan sus ganchos. */
function pinta(tipo: Tipo, desde: 'dia' | 'semana' = 'dia') {
  react.i = 0;
  react.botones = [];
  const html = renderToStaticMarkup(
    <Contexto value={{ ventana: { hoy: '2026-12-09', vistaHasta: '2026-12-16' }, abrirClase, ir } as unknown as ContextoDeClases}>
      <HojaClaseSola hoja={{ tipo, clase: CLASE, desde }} open onOpenChange={alCerrar} />
    </Contexto>,
  );
  return {
    texto: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
    error: /role="alert"[^>]*>.*?<\/svg>(.*?)<\/p>/.exec(html)?.[1] ?? null,
    botones: react.botones.map((b) => b.texto),
  };
}
async function tocar(texto: string, tipo: Tipo, desde: 'dia' | 'semana' = 'dia') {
  react.botones.find((b) => b.texto === texto)!.onClick!();
  await react.enCurso;
  return pinta(tipo, desde);
}

beforeEach(() => {
  vi.clearAllMocks();
  react.celdas = [];
  react.enCurso = Promise.resolve();
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { pathname: '/panel/clases' } }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
});
afterEach(() => void vi.unstubAllGlobals());

describe('«¿Abrir solo esta clase?»', () => {
  it('sin renglón de apoyo; «Abrir esta clase» y «Ver la clase»', () => {
    const { texto, botones } = pinta('abrir-clase');
    expect(texto).toContain('con Andrea');
    expect(texto).not.toContain('Se abre sola');
    expect(botones).toEqual(['Abrir esta clase', 'Ver la clase']);
  });
  it('sale bien: «Listo» y se cierra', async () => {
    vi.mocked(abrirClaseSolaAction).mockResolvedValueOnce({ ok: true, data: { yaEstaba: false } });
    pinta('abrir-clase');
    await tocar('Abrir esta clase', 'abrir-clase');
    expect(vi.mocked(avisarListo).mock.calls[0][0].replaceAll(' ', ' ')).toBe('Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.');
    expect(alCerrar).toHaveBeenCalledWith(false);
  });
  it('sin red: el error del dibujo y sin «Ver la clase»', async () => {
    vi.mocked(abrirClaseSolaAction).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    pinta('abrir-clase');
    const r = await tocar('Abrir esta clase', 'abrir-clase');
    expect(r.error).toBe('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    expect(r.botones).toEqual(['Abrir esta clase']);
  });
  it('«Ver la clase» la abre: en el día con `abrirClase`, en la semana yendo a su día', async () => {
    pinta('abrir-clase');
    await tocar('Ver la clase', 'abrir-clase');
    expect(abrirClase).toHaveBeenCalledWith('k1');
    react.celdas = [];
    pinta('abrir-clase', 'semana');
    await tocar('Ver la clase', 'abrir-clase', 'semana');
    expect(ir).toHaveBeenCalledWith({ dia: '2026-12-17', clase: 'k1' });
    expect(alCerrar).toHaveBeenCalledWith(false);
  });
});

describe('«¿Cerrar esta clase?»', () => {
  it('con su renglón: cuándo se abre con su día', () => {
    const { texto, botones } = pinta('cerrar-clase');
    expect(texto).toContain('Se abre sola el jueves 10.');
    expect(botones).toEqual(['Cerrar esta clase', 'Ver la clase']);
  });
  it('alguien reservó mientras tanto: el error y el botón pasa a «Ver la clase»', async () => {
    vi.mocked(cerrarClaseSolaAction).mockResolvedValueOnce({ ok: false, message: ALGUIEN_RESERVO_NO_SE_CIERRA });
    pinta('cerrar-clase');
    const r = await tocar('Cerrar esta clase', 'cerrar-clase');
    expect(r.error).toBe(ALGUIEN_RESERVO_NO_SE_CIERRA);
    expect(r.texto).not.toContain('Se abre sola');
    expect(r.botones).toEqual(['Ver la clase']);
    await tocar('Ver la clase', 'cerrar-clase');
    expect(abrirClase).toHaveBeenCalledWith('k1');
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/hoja-clase-sola.test.tsx
```
Esperado: FALLA (no existe `hoja-clase-sola.tsx`).

- [ ] **Paso 3: la hoja.** Crear `src/app/panel/clases/hoja-clase-sola.tsx`:

```tsx
'use client';

import { CalendarCheck, Clock, Lock } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { seAbreSola } from '@/lib/panel/clases/clase-sola';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { alConfirmarClaseSola } from './guardar-clase-sola';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» (crítica 1, F1; dibujo, vuelta 2, `c1cAbre` y `c1cCierra`). Se abren al
 * tocar una clase de un día que las alumnas aún no ven, desde el día o la semana (`alTocarLaClase`). Nada se pierde ni le
 * llega a nadie: con ✕ y sin «No…» (D-69); mientras guarda, sin ✕. Cerrar lleva un renglón: cuándo se abre con su día. «Ver la
 * clase» entra a ella, salvo mientras guarda o con error. Si alguien reservó mientras tanto, el error y el botón pasa a «Ver
 * la clase». Si se cierra mientras guarda, cómo le fue sale en un aviso.
 */
export function HojaClaseSola({ hoja: { tipo, clase: c, desde }, open, onOpenChange }: PropsDeHoja<'abrir-clase' | 'cerrar-clase'>) {
  const { ventana, abrirClase, ir } = useContextoDeClases();
  const cerrar = tipo === 'cerrar-clase';
  // El de cuando se abrió: al guardar, la pantalla se vuelve a leer y la hoja aún baja con lo que decía.
  const [pie] = useState(() => (cerrar ? seAbreSola(c.dia, ventana) : null));
  const [error, setError] = useState<string | null>(null);
  const [gano, setGano] = useState(false);
  const [guardando, empezar] = useTransition();
  useGuardando(guardando);
  const ocupada = useRef(false);
  const atras = useLoDeAtras(open);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);

  const verLaClase = () => {
    onOpenChange(false);
    if (desde === 'dia') abrirClase(c.id);
    else ir({ dia: c.dia, clase: c.id });
  };
  const guardar = () => {
    if (ocupada.current) return;
    // Fuera de la transición, para que se quite ya: dos fallos seguidos con el mismo texto se vuelven a anunciar.
    setError(null);
    empezar(() =>
      alConfirmarClaseSola(tipo, c, {
        ocupada,
        aLaVista: () => aLaVista.current,
        listo: (t) => {
          atras.alDia();
          avisarListo(t);
        },
        aviso: (t) => toast.error(t),
        error: setError,
        gano: () => setGano(true),
        refrescar: atras.quedoViejo,
        cerrar: () => onOpenChange(false),
      }),
    );
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={cerrar ? <Lock /> : <CalendarCheck />}
      titulo={cerrar ? '¿Cerrar esta clase?' : '¿Abrir solo esta clase?'}
      sinSalida={!guardando}
      boleto={
        // `c1a-bol` (c1-a.css:52-53): la hora a 30; «con …» a 15 y 2 bajo la hora (el boleto deja 3: aquí sube 1).
        <div className="[&_h3]:text-[1.875rem]">
          <BoletoClase dia={diaDeLaClase(c.dia, ventana.hoy)} hora={c.time} coach={c.coach} detalle={<span className="-mt-px">con {c.coach.short}</span>} />
        </div>
      }
      apoyo={
        pie
          ? [
              <Pie key="abre" icono={<Clock aria-hidden />}>
                {pie}
              </Pie>,
            ]
          : undefined
      }
      error={error}
      botones={
        // 20 entre los dos en tableta y computadora (`.d-hoja.c1a-h .d-seg-b`, c1-a.css:55).
        <div className="contents ventana:[&>div]:gap-5">
          <BotonesHoja
            principal={
              gano ? (
                <Button onClick={verLaClase}>Ver la clase</Button>
              ) : (
                <Button loading={guardando} onClick={guardar}>
                  {guardando ? (cerrar ? 'Cerrando…' : 'Abriendo…') : cerrar ? 'Cerrar esta clase' : 'Abrir esta clase'}
                </Button>
              )
            }
            secundario={
              guardando || error || gano ? undefined : (
                // `.c-tx.c1a-vc` (c1-a.css:54): liga de 44 de alto.
                <Button variant="link" className="min-h-11" onClick={verLaClase}>
                  Ver la clase
                </Button>
              )
            }
          />
        </div>
      }
    />
  );
}
```

- [ ] **Paso 4: registrarla.** En `src/app/panel/clases/hojas.tsx`, sumar `import { HojaClaseSola } from './hoja-clase-sola';` (en orden, después de `HojaCerrarDia`) y, después de la línea de `abrir-ya` (línea 48):

```tsx
        {(hoja?.tipo === 'abrir-clase' || hoja?.tipo === 'cerrar-clase') && <HojaClaseSola key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
```

- [ ] **Paso 5: correr, tipos y lint.**

```bash
P exec vitest run tests/hoja-clase-sola.test.tsx tests/clases-clase-sola.test.ts
P exec tsc --noEmit
P lint
```
Esperado: en verde. Si la prueba no encuentra el error con la expresión de `hoja-cancelar-clase.test.tsx`, se revisa cómo pinta el error `CuerpoHojaD33` (`src/components/panel/hoja-d33.tsx:184` en adelante) y se ajusta solo la expresión.

- [ ] **Paso 6: commit.**

```bash
git -C "W" add src/app/panel/clases/hoja-clase-sola.tsx src/app/panel/clases/hojas.tsx tests/hoja-clase-sola.test.tsx
git -C "W" commit -m "Crítica 1, A6: las hojas para abrir sola una clase y para volver a cerrarla"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A7: El día: «Sin abrir» en las tarjetas y en los siete días; el toque

Valores del dibujo (`fuente\c1-a.css:31-50`; textos y estructura en `c1-a.js:44-50` y `:76-82`; vuelta 2: «tocándola, igual que se abrió»):
- **Tarjeta sin abrir** (`.c1a :is(.d-cc,.d-gc).c1a-sin`): sin fondo y con la línea de la tira, `inset 0 0 0 1px rgba(44,44,44,.3)`. En computadora, al pasar el ratón, blanco con la misma línea (`button.d-gc.c1a-sin:not(.on):hover`); sube como las demás.
- **Siete días** (`.d-dias button.c1a-ds`):
  - Sin fondo y con la misma línea; al pasar el ratón, blanco.
  - Con «Sin abrir» (`em.c1a-sa`): a 11, peso 400, alto de renglón 1, letra secundaria, sin partir. En el elegido va en marfil (`.on .c1a-sa`).
  - El número a 18 y 2 entre renglones (`button:has(.c1a-sa)`).
- **La abierta sola** se pinta como una de día abierto: blanca, con sus lugares.
- **Lo que se abre se llena de blanco** (`:is(.d-cc,.d-gc,…,.d-dias button){transition:background .3s,box-shadow .3s,color .3s,transform .16s}`). Sin movimiento, nada.
- Toque (Gerencia, `clases.abrir` y `clases.ver_todas`):
  - Sin abrir: «¿Abrir solo esta clase?».
  - Abierta sola sin nadie: «¿Cerrar esta clase?».
  - Abierta sola con alguien: entra a la clase.
  - Los demás: entra como hoy.

**Archivos:**
- Modificar: `src/app/panel/clases/vista-dia.tsx` (imports, líneas 17-42; constantes, después de `SUBE`, línea 68; los siete días, líneas 113-136; `TarjetaClase`, líneas 421-489)
- Modificar: `tests/e2e/clases-dia.spec.ts` (una prueba en «Gerencia» después de la de la línea 244, y una línea en «Recepción», línea 367)

- [ ] **Paso 1: las pruebas del navegador.** Se escriben primero; **no se corren aquí** (las corre la CI). En `tests/e2e/clases-dia.spec.ts`, en «Gerencia», después de la prueba «un día sin abrir: «Sin abrir» y «Abrir ya»»:

```ts
  test('una clase sin abrir: tocarla pregunta «¿Abrir solo esta clase?»; la ✕, sin red y «Ver la clase» (crítica 1, F1)', async ({ page }) => {
    // No gasta estado: lo que llega al servidor se corta.
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    const ultima = tarjetas(page).last();
    await expect(ultima).toContainText('Sin abrir');
    await expect(ultima).toHaveAttribute('aria-haspopup', 'dialog');
    const id = new URL((await ultima.getAttribute('href'))!, 'http://x').searchParams.get('clase');
    const h = page.getByRole('dialog', { name: '¿Abrir solo esta clase?' });
    await ultima.click();
    await expect(h.getByRole('button', { name: 'Abrir esta clase' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Ver la clase' })).toBeVisible();
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
    await expect(ultima).toBeFocused();

    await ultima.click();
    await page.route('**/panel/clases**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await h.getByRole('button', { name: 'Abrir esta clase' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    await expect(h.getByRole('button', { name: 'Ver la clase' })).toHaveCount(0);
    await page.unroute('**/panel/clases**');
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(ultima).toContainText('Sin abrir');

    await ultima.click();
    await h.getByRole('button', { name: 'Ver la clase' }).click();
    await expect(h).toBeHidden();
    await expect(page).toHaveURL((u) => u.searchParams.get('clase') === id);
  });
```
En «Recepción», al final de la prueba «ve el día sin cerrar, sin abrir ni agregar»:

```ts
    // Sin «Abrir días», tocar una clase sin abrir entra a ella, como siempre.
    await tarjetas(page).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/[?&]clase=/);
```

- [ ] **Paso 2: las constantes y los imports.** En `src/app/panel/clases/vista-dia.tsx` sumar `import { alTocarLaClase } from '@/lib/panel/clases/clase-sola';` (`useHojasDeClases`, `puedeAbrirClases`, `estadoDelDia` y `cn` ya se importan). Después de `SUBE` (línea 68):

```ts
/**
 * Lo que se abre se llena de blanco (crítica 1, F1; `.c1a :is(.d-cc,.d-gc,…,.d-dias button)`, c1-a.css:50): fondo, sombra y
 * letra en .3 s; el hundirse, en .16 s (en el orden de `TOQUE`: scale, translate, box-shadow, background-color, color). Sin
 * movimiento, nada (`motion-reduce:transition-none` de `TOQUE`).
 */
const TOQUE_LLENA = cn(TOQUE, 'duration-[160ms,160ms,300ms,300ms,300ms]');
/** La línea de lo que las alumnas aún no ven, la de la tira de celular (`.c1a-sin`, `.c1a-ds`, c1-a.css:33-35). */
const SIN_ABRIR = 'shadow-[inset_0_0_0_1px_rgb(44_44_44/.3)]';
```

- [ ] **Paso 3: los siete días.** Reemplazar el `.map((f) => (` de las líneas 114-135 por:

```tsx
          {Array.from({ length: 7 }, (_, i) => addDays(lunes, i)).map((f) => {
            // Lo que las alumnas aún no ven: sin fondo, con línea, y «Sin abrir» bajo el número (crítica 1, F1; `.c1a-ds`,
            // `em.c1a-sa`, c1-a.css:35-44). Elegido, en carbón como siempre y «Sin abrir» en marfil.
            const sinAbrir = estadoDelDia(f, ventana) === 'sinAbrir';
            return (
              <Link
                key={f}
                href={hrefClases({ dia: f })}
                scroll={false}
                onClickCapture={alTocar(() => f !== viendo && ir({ dia: f }))}
                aria-current={f === viendo ? 'date' : undefined}
                aria-label={`${nombreDelDia(f)} ${Number(f.slice(8))}${f === ventana.hoy ? ', hoy' : sinAbrir ? ', sin abrir' : ''}`}
                className={cn(
                  TOQUE_LLENA,
                  'flex h-16 flex-col items-center justify-center rounded-full',
                  sinAbrir ? 'gap-0.5' : 'gap-[3px]',
                  f === viendo ? 'bg-ink text-background' : sinAbrir ? cn(SIN_ABRIR, 'hover:bg-card') : 'bg-card shadow-card hover:bg-arena',
                )}
              >
                <span className={cn('text-[0.75rem] leading-none font-semibold tracking-[.06em]', f !== viendo && 'text-muted-ink')}>
                  {f === ventana.hoy ? 'HOY' : DIAS_CORTOS[weekdayOf(f)]}
                </span>
                <b className={cn('font-heading leading-none font-normal', sinAbrir ? 'text-[1.125rem]' : 'text-[1.25rem]')}>{Number(f.slice(8))}</b>
                {sinAbrir && (
                  <span className={cn('text-[0.6875rem] leading-none font-normal whitespace-nowrap', f === viendo ? 'text-background' : 'text-muted-ink')}>Sin abrir</span>
                )}
              </Link>
            );
          })}
```

- [ ] **Paso 4: la tarjeta.** En `TarjetaClase`, el principio queda:

```tsx
function TarjetaClase({ clase: c, estado: delDia, esCoach, abierta }: { clase: ClaseEquipo; estado: EstadoDelDia; esCoach: boolean; abierta: boolean }) {
  const { abrirClase, ahora, permisos } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  // La abierta sola de un día sin abrir se ve como las de un día abierto: blanca y con sus lugares (crítica 1, F1).
  const estado: EstadoDelDia = delDia === 'sinAbrir' && c.abiertaSola ? 'abierto' : delDia;
  const sinAbrir = estado === 'sinAbrir';
  // Gerencia, en un día sin abrir: abrirla sola o volver a cerrarla; con alguien dentro, o sin «Abrir días», entra (vuelta 2).
  const toque = alTocarLaClase(c, delDia === 'sinAbrir', puedeAbrirClases(permisos));
  const alPresionar = () =>
    toque === 'entrar'
      ? abrirClase(c.id)
      : abrir({ tipo: toque === 'abrir' ? 'abrir-clase' : 'cerrar-clase', clase: { id: c.id, dia: c.localDate, time: c.time, coach: c.coach }, desde: 'dia' });
  const cancelada = c.status === 'cancelada';
```
(lo demás igual hasta el `<Link`). El `<Link` queda:

```tsx
    <Link
      href={hrefClases({ dia: c.localDate, clase: c.id })}
      scroll={false}
      onClickCapture={alTocar(alPresionar)}
      aria-haspopup={toque === 'entrar' ? undefined : 'dialog'}
      aria-current={abierta ? 'true' : undefined}
      aria-label={[timeLabel(c.time), quien, cancelada ? 'Cancelada' : !esCoach && lugares, esCoach && esperan > 0 && 'Llena', cuando?.texto].filter(Boolean).join(', ')}
      className={cn(
        TOQUE_LLENA,
        'block h-full rounded-[1.5rem] @min-[34rem]/dia:rounded-[1.25rem]',
        abierta
          ? 'bg-arena'
          : sinAbrir
            ? // `.c1a-sin` y su `:hover` (c1-a.css:33-34): blanca con la misma línea; sube como las demás.
              cn(SIN_ABRIR, 'lg:hover:-translate-y-0.5 lg:hover:bg-card motion-reduce:lg:hover:translate-y-0')
            : cn('bg-card shadow-card', SUBE),
      )}
    >
```
Lo de adentro no cambia: «Sin abrir» ya lo da `etiquetaDeLugares` con `estado === 'sinAbrir'`, y con `estado` en `'abierto'` la abierta sola dice sus lugares.

- [ ] **Paso 5: tipos, lint y las pruebas de Vitest del día.**

```bash
P exec tsc --noEmit
P lint
P exec vitest run tests/clases-primer-html.test.tsx tests/clases-clase-vista.test.tsx tests/clases-dia.test.ts
```
Esperado: en verde. Las del navegador corren en la CI.

- [ ] **Paso 6: commit.**

```bash
git -C "W" add src/app/panel/clases/vista-dia.tsx tests/e2e/clases-dia.spec.ts
git -C "W" commit -m "Crítica 1, A7: el día dice «Sin abrir» en sus tarjetas y en los siete días, y tocarla abre o cierra la clase"
git -C "W" log --format=%B -1 | grep -ci claude
```

---

### Tarea A8: La semana: «Sin abrir» en la cabeza, el renglón de la abierta sola y el toque

Valores del dibujo (`fuente\c1-a.css:16-17`, `:36`, `:47-50` y `:82`; estructura en `c1-a.js:119` y `:129`):
- **Cabeza del día** (`.b1-w1-f .c1a-fd`): el día y «Sin abrir» en columna, 3 entre los dos; el número a la derecha. Todas las cabezas, centradas y de 33 de alto (`.c1a-sem .b1-w1-f`). «Sin abrir» a 12, peso 400, letra secundaria (`em.c1a-sa`). Un día cerrado no lo lleva (`c1-a.js:128`: solo `sin`).
- **Con menos de 148 por día** (`@container b5main (max-width:860px)`, que en la app es `@max-[9.25rem]/dia`):
  - «Sin abrir» baja a su propio renglón y el día va a 11, con letra de .04em.
  - El número va a 22.
  - Todas las cabezas guardan 44 de alto, para que los turnos no se desfasen.
- **Renglón de la abierta sola** (`.b1-w1-r.c1a-ra`): blanco con la sombra de tarjeta. Se llena en .3 s y se hunde en .16 s (c1-a.css:50).
- Nombre del renglón sin abrir: «6:00 PM, sin abrir» (`c1-a.js:119`).
- El toque, como en el día; «Ver la clase» lleva a su día con la clase.

**Archivos:**
- Modificar: `src/lib/panel/clases/semana.ts:75-79` (`etiquetaDeClase`)
- Modificar: `src/app/panel/clases/vista-semana.tsx` (`FECHA` y `Fecha`, líneas 291-302; `TarjetaDelDia`, líneas 348-378; `TurnoDelDia`, líneas 381-430; `RenglonDeClase`, líneas 506-527; un import)
- Modificar: `tests/clases-semana.test.ts` (una prueba)
- Modificar: `tests/e2e/clases-semana.spec.ts` (la prueba de la línea 72)

- [ ] **Paso 1: la prueba que falla.** En `tests/clases-semana.test.ts`, junto a la de la línea 114:

```ts
  it('una clase de un día sin abrir se nombra «sin abrir»; la cancelada sigue «cancelada» (crítica 1, F1)', () => {
    expect(etiquetaDeClase(clase({ time: '18:00' }), false, true)).toBe('6:00 PM, sin abrir');
    expect(etiquetaDeClase(clase({ time: '18:00', coach: 'Andrea' }), true, true)).toBe('6:00 PM con Andrea, sin abrir');
    expect(etiquetaDeClase(clase({ status: 'cancelada' }), false, true)).toBe('8:00 AM, cancelada');
  });
```

- [ ] **Paso 2: correrla y verla fallar.**

```bash
P exec vitest run tests/clases-semana.test.ts
```
Esperado: FALLA (dice «quedan 5 lugares»).

- [ ] **Paso 3: el nombre.** En `src/lib/panel/clases/semana.ts`, `etiquetaDeClase`:

```ts
/** `sinAbrir`: de un día que las alumnas aún no ven y no se abrió sola (crítica 1, F1; `c1-a.js:119`). */
export function etiquetaDeClase(
  c: Pick<ClaseDeLaSemana, 'time' | 'coach' | 'ocupados' | 'cupo' | 'faltaron' | 'status' | 'terminada' | 'sinMarcar'>,
  conCoach = false,
  sinAbrir = false,
): string {
  const quedan = c.cupo - c.ocupados;
  const como = !enPie(c)
    ? 'cancelada'
    : sinAbrir
      ? 'sin abrir'
      : c.terminada && c.sinMarcar
        ? `${c.ocupados} de ${c.cupo}, ya terminó`
        : c.terminada
          ? llegaronDeClase(c)
          : quedan <= 0
            ? 'llena'
            : quedan === 1
              ? 'queda 1 lugar'
              : `quedan ${quedan} lugares`;
  return `${timeLabel(c.time)}${conCoach ? ` con ${c.coach.short}` : ''}, ${como}`;
}
```

- [ ] **Paso 4: la cabeza.** En `src/app/panel/clases/vista-semana.tsx`, reemplazar `FECHA` y `Fecha` (líneas 291-302) por:

```tsx
/**
 * La fecha (`b1-w1-f`, :179-182): el día a la izquierda y el número a la derecha. «HOY» va en carbón, como toda la letra chica
 * sobre arena: en el tierra del dibujo (:182) da 4.03:1 y pide 4.5:1.
 * Sin abrir (crítica 1, F1; `.c1a-fd`, `em.c1a-sa`, c1-a.css:16-17 y 36): «Sin abrir» bajo el día, a 12 y en letra secundaria;
 * todas las fechas centradas y de 33 de alto. Con menos de 148 por día (c1-a.css:82), «Sin abrir» baja a su propio renglón, el
 * día va a 11 y el número a 22, y todas guardan ese renglón (44 de alto) para que los turnos no se desfasen.
 */
const FECHA =
  'flex min-h-[2.0625rem] items-center justify-between px-0.5 @max-[9.25rem]/dia:min-h-11 @max-[9.25rem]/dia:flex-wrap @max-[9.25rem]/dia:content-start @max-[9.25rem]/dia:gap-y-1';
function Fecha({ fecha, esHoy, sinAbrir }: { fecha: string; esHoy: boolean; sinAbrir: boolean }) {
  return (
    <>
      <span className="flex flex-col items-start gap-[3px] @max-[9.25rem]/dia:contents">
        <span
          className={cn(
            'text-[0.75rem] font-semibold tracking-[.14em] @max-[9.25rem]/dia:text-[0.6875rem] @max-[9.25rem]/dia:tracking-[.04em]',
            esHoy ? 'text-ink' : 'text-muted-ink',
          )}
        >
          {esHoy ? 'HOY' : DIAS_CORTOS[weekdayOf(fecha)]}
        </span>
        {sinAbrir && <span className="order-9 text-[0.75rem] leading-none font-normal whitespace-nowrap text-muted-ink @max-[9.25rem]/dia:basis-full">Sin abrir</span>}
      </span>
      <b className="font-heading text-[2.25rem] leading-[.9] font-normal @max-[9.25rem]/dia:text-[1.375rem]">{Number(fecha.slice(8))}</b>
    </>
  );
}
```
En `TarjetaDelDia`, después de `const sinAbrir = !d.pasado && !d.abierto;`:

```tsx
  // «Sin abrir» en la cabeza, salvo si el día está cerrado (`c1-a.js:128`: solo los `sin`).
  const marcaSinAbrir = sinAbrir && !diaCerrado(d, ahora);
```
y en su `<Link>` de la fecha: `aria-label={`Ver el ${elDia(d.fecha)}${esHoy ? ', hoy' : marcaSinAbrir ? ', sin abrir' : ''}`}` y `<Fecha fecha={d.fecha} esHoy={esHoy} sinAbrir={marcaSinAbrir} />`.

- [ ] **Paso 5: el renglón y el toque.** En `TurnoDelDia`, pasar `sinAbrir={!d.pasado && !d.abierto}` a `<RenglonDeClase … />`. Sumar `import { alTocarLaClase } from '@/lib/panel/clases/clase-sola';`. `RenglonDeClase` queda:

```tsx
/** Una clase (`b1-w1-r`): su hora y sus círculos; abre esa clase en su día. En un día sin abrir, Gerencia la abre sola o la vuelve a cerrar (crítica 1, F1). */
function RenglonDeClase({ c, fecha, conCoach, sinAbrir, aDia }: { c: ClaseDeLaSemana; fecha: string; conCoach: boolean; sinAbrir: boolean; aDia: ADia }) {
  const { permisos } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const cancelada = c.status === 'cancelada';
  const toque = alTocarLaClase(c, sinAbrir, puedeAbrirClases(permisos));
  // La única abierta de un día sin abrir va en su propio blanco (`.b1-w1-r.c1a-ra`, c1-a.css:47).
  const sola = sinAbrir && c.abiertaSola;
  return (
    <Link
      href={hrefClases({ dia: fecha, clase: c.id })}
      scroll={false}
      prefetch={false}
      onClick={alTocar(() =>
        toque === 'entrar'
          ? aDia(fecha, c.id)
          : abrir({ tipo: toque === 'abrir' ? 'abrir-clase' : 'cerrar-clase', clase: { id: c.id, dia: fecha, time: c.time, coach: c.coach }, desde: 'semana' }),
      )}
      aria-haspopup={toque === 'entrar' ? undefined : 'dialog'}
      aria-label={etiquetaDeClase(c, conCoach, sinAbrir && !c.abiertaSola)}
      className={cn(
        RENGLON,
        // Se llena de blanco en .3 s y se hunde en .16 s (c1-a.css:50).
        'transition-[scale,background-color,box-shadow] duration-[160ms,300ms,300ms]',
        sola && 'bg-card shadow-card',
        // Con más reformers que los que caben en un renglón, los círculos bajan de renglón en lugar de salirse.
        '[&_[data-forma]]:flex-wrap [&_[data-forma]]:justify-end @max-[9.25rem]/dia:[&_[data-forma]]:justify-start',
      )}
    >
```
(lo de adentro, igual).

- [ ] **Paso 6: la prueba del navegador.** En `tests/e2e/clases-semana.spec.ts`, la prueba «un día que no ven: «Se abre el …» y «Abrir ya»; los huecos» (línea 72) suma, después de la línea 76:

```ts
    // «Sin abrir» en la cabeza; tocar una de sus clases pregunta «¿Abrir solo esta clase?» y la ✕ la cierra (crítica 1, F1).
    await expect(tarjeta(page, d.sinAbrir.dia).getByRole('link', { name: /^Ver el .+, sin abrir$/ })).toContainText('Sin abrir');
    const renglon = tarjeta(page, d.sinAbrir.dia).getByRole('link', { name: /, sin abrir$/ }).filter({ hasNotText: 'Sin abrir' }).first();
    await renglon.click();
    const h = page.getByRole('dialog', { name: '¿Abrir solo esta clase?' });
    await expect(h.getByRole('button', { name: 'Ver la clase' })).toBeVisible();
    await h.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(h).toBeHidden();
```

- [ ] **Paso 7: correr, tipos y lint.**

```bash
P exec vitest run tests/clases-semana.test.ts tests/clases-semana-vista.test.tsx
P exec tsc --noEmit
P lint
```
Esperado: en verde. Las del navegador corren en la CI.

- [ ] **Paso 8: commit.**

```bash
git -C "W" add src/lib/panel/clases/semana.ts src/app/panel/clases/vista-semana.tsx tests/clases-semana.test.ts tests/e2e/clases-semana.spec.ts
git -C "W" commit -m "Crítica 1, A8: la semana dice «Sin abrir» en la cabeza y pinta en blanco la clase abierta sola"
git -C "W" log --format=%B -1 | grep -ci claude
```

Con esto, la línea B puede tomar `vista-semana.tsx` (avísale a la sesión).

---

### Tarea A9: «Abrir ya» un día con la pista «Solo» / «Desde»

Valores del dibujo (vuelta 2, `c1cYa`, `fuente\c1-c.js:116-131`; `fuente\c1-c.css:12-16`):
- **La pista** (`.b1-seg.c1c-pis`), solo si hay días sin abrir antes; el domingo de descanso sin clases no cuenta.
  - A todo lo ancho, en dos mitades iguales (`flex:1 1 0;min-width:0;padding:0 6px;font-size:15px;white-space:nowrap`).
  - Abre en «Solo».
- **La caja** dice «Se abre hoy» o «Se abren hoy» y los días: hasta tres nombrados; con más, «Del mié 16 al mar 22».
  - Los días van con `text-wrap:balance`.
  - Al cambiar entran subiendo 5 en .25 s (`c1c-en`); sin movimiento, nada.
- **Sin renglones de apoyo y sin «No, todavía no»**: sale con la ✕, que no está mientras guarda.
- **El botón**: «Abrir el jueves 17» o «Abrir los dos días» (`C1CNU`: un … siete); mientras guarda, «Abriendo…».
- **El «Listo»**: «Listo. Las alumnas ya pueden reservar el jueves 17.» con «Solo», y «… hasta el jueves 17.» con «Desde».
- Se manda `conIntermedios: false` con «Solo» y `true` con «Desde» (spec §4).

**Archivos:**
- Modificar: `src/lib/panel/clases/abrir-ya.ts` (todo menos `noSeAbrio` y `noSeAbrioEl`)
- Modificar: `src/app/panel/clases/guardar-abrir-ya.ts:29-50` (`alConfirmarAbrirYa`)
- Modificar: `src/app/panel/clases/hoja-abrir-ya.tsx` (se reescribe)
- Modificar: `src/app/globals.css` (al final)
- Modificar: `tests/clases-abrir-ya.test.ts`, `tests/clases-guardar-abrir-ya.test.ts`
- Modificar: `tests/e2e/clases-dias-celular.spec.ts:271-430`, `tests/e2e/capturas-clases-dias.spec.ts:56`

- [ ] **Paso 1: las pruebas que fallan.** En `tests/clases-abrir-ya.test.ts`, reemplazar las cuatro primeras `it` (líneas 9-30) por:

```ts
  it('el primero que no ven: sin pista, solo ese', () => {
    const t = textosAbrirYa('2026-12-16', v);
    expect(t).toMatchObject({ titulo: '¿Abrir ya el miércoles 16?', pista: null, etiqueta: 'Se abre hoy', boton: 'Abrir el miércoles 16' });
    expect(n(t.dias)).toBe('Mié 16');
  });
  it('con días antes: la pista abre en «Solo»; «Desde» los nombra y el botón los cuenta', () => {
    const solo = textosAbrirYa('2026-12-17', v);
    expect(solo).toMatchObject({ pista: { solo: 'Solo el jueves 17', desde: 'Desde el miércoles 16' }, etiqueta: 'Se abre hoy', boton: 'Abrir el jueves 17' });
    expect(n(solo.dias)).toBe('Jue 17');
    const desde = textosAbrirYa('2026-12-17', v, 'desde');
    expect(desde).toMatchObject({ etiqueta: 'Se abren hoy', boton: 'Abrir los dos días' });
    expect(n(desde.dias)).toBe('Mié 16 y Jue 17');
    expect(desde.dias).not.toContain('Mié 16');
  });
  it('hasta tres días se nombran; con más, del primero al último (el domingo de descanso no cuenta)', () => {
    const tres = textosAbrirYa('2026-12-18', v, 'desde');
    expect(n(tres.dias)).toBe('Mié 16, Jue 17 y Vie 18');
    expect(tres.boton).toBe('Abrir los tres días');
    const mas = textosAbrirYa('2026-12-22', v, 'desde'); // 16, 17, 18, 19, (20 descansa), 21 y 22
    expect(n(mas.dias)).toBe('Del mié 16 al mar 22');
    expect(mas.boton).toBe('Abrir los seis días');
    expect(mas.pista?.desde).toBe('Desde el miércoles 16');
  });
  it('el domingo de descanso con una clase agregada sí cuenta', () => {
    const t = textosAbrirYa('2026-12-21', { ...v, abiertosAntes: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'], descansosConClase: ['2026-12-20'] }, 'desde');
    expect(t).toMatchObject({ pista: { solo: 'Solo el lunes 21', desde: 'Desde el domingo 20' }, etiqueta: 'Se abren hoy' });
    expect(n(t.dias)).toBe('Dom 20 y Lun 21');
  });
  it('el «Listo»: «hasta el» solo con los de antes', () => {
    expect(textoListoAbrirYa('2026-12-17')).toBe('Listo. Las alumnas ya pueden reservar hasta el jueves 17.');
    expect(textoListoAbrirYa('2026-12-17', false)).toBe('Listo. Las alumnas ya pueden reservar el jueves 17.');
  });
```
En `tests/clases-guardar-abrir-ya.test.ts`, toda llamada `alConfirmarAbrirYa(<día>, v)` pasa a `alConfirmarAbrirYa(<día>, true, v)` (`sed -i 's/alConfirmarAbrirYa(\([^,]*\), v)/alConfirmarAbrirYa(\1, true, v)/g'`; son 12), y se suma:

```ts
  it('«Solo»: no manda los de antes y el «Listo» dice solo ese día', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockResolvedValue(ok);
    await alConfirmarAbrirYa(DIA, false, v);
    expect(abrirDiaAction).toHaveBeenCalledWith({ fecha: DIA, conIntermedios: false });
    expect(pasos).toEqual(['listo: Listo. Las alumnas ya pueden reservar el jueves 17.', 'cerrar']);
  });
```

- [ ] **Paso 2: correrlas y verlas fallar.**

```bash
P exec vitest run tests/clases-abrir-ya.test.ts tests/clases-guardar-abrir-ya.test.ts
```
Esperado: FALLAN (no hay `pista` ni `boton`; `alConfirmarAbrirYa` recibe otra cosa).

- [ ] **Paso 3: los textos.** En `src/lib/panel/clases/abrir-ya.ts`, todo lo de antes de `noSeAbrio` queda:

```ts
import { diaCorto, elDia, intermediosDe, juntar } from './dia';
import { sinDetalle, sinInternet, textoDeFallo } from './textos';
import type { VentanaDeDias } from './ventana';

/* Lo que dice «Abrir ya» (`dias6`, p6-linea.js:139-147; spec 6.2; crítica 1, vuelta 2, `c1cYa`, c1-c.js:116-131). Puro. */

/** «Solo el jueves 17» abre ese día; «Desde el miércoles 16», también los de antes que las alumnas aún no ven. */
export type CualAbrir = 'solo' | 'desde';

/** Los días de una frase corta no se parten («Mié 16»). */
const enterito = (s: string) => s.replace(' ', ' ');
/** Cuántos días abre el botón (`C1CNU`); más de siete, en número. */
const CUANTOS = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'];

/**
 * La pregunta, la pista (solo si hay días sin abrir antes; el domingo de descanso sin clases no cuenta, `intermediosDe`), lo
 * que dice la caja y el botón, según lo elegido. Hasta tres días se nombran; con más, «Del mié 16 al mar 22».
 */
export function textosAbrirYa(
  dia: string,
  v: Pick<VentanaDeDias, 'vistaHasta' | 'abiertosAntes' | 'descansa' | 'descansosConClase'>,
  cual: CualAbrir = 'solo',
): { titulo: string; pista: { solo: string; desde: string } | null; etiqueta: string; dias: string; boton: string } {
  const antes = intermediosDe(dia, v);
  const L = cual === 'desde' ? [...antes, dia] : [dia];
  const chico = (f: string) => enterito(diaCorto(f).toLowerCase());
  return {
    titulo: `¿Abrir ya el ${elDia(dia)}?`,
    pista: antes.length > 0 ? { solo: `Solo el ${elDia(dia)}`, desde: `Desde el ${elDia(antes[0])}` } : null,
    etiqueta: L.length > 1 ? 'Se abren hoy' : 'Se abre hoy',
    dias: L.length > 3 ? `Del ${chico(L[0])} al ${chico(dia)}` : juntar(L.map(diaCorto).map(enterito)),
    boton: L.length > 1 ? `Abrir los ${CUANTOS[L.length] ?? L.length} días` : `Abrir el ${elDia(dia)}`,
  };
}

/** El «Listo»: «hasta el …» si abrió también los de antes (y en la semana, `textoListoSemana`); si no, ese día. */
export const textoListoAbrirYa = (dia: string, hasta = true) => `Listo. Las alumnas ya pueden reservar ${hasta ? 'hasta el' : 'el'} ${elDia(dia)}.`;
```

- [ ] **Paso 4: guardar.** En `src/app/panel/clases/guardar-abrir-ya.ts`, `alConfirmarAbrirYa` queda (el comentario de arriba dice ahora «Abre el día y, con «Desde», los de antes.»):

```ts
export async function alConfirmarAbrirYa(dia: string, conIntermedios: boolean, v: PantallaDeAbrirYa): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const r = await intentar(() => abrirDiaAction({ fecha: dia, conIntermedios }));
  const recuperada = !!r && !r.ok && v.perdida.current && r.message === YA_LO_VEN;
  if (r?.ok || recuperada) {
    v.listo(textoListoAbrirYa(dia, conIntermedios));
    // La respuesta que traía la pantalla nueva no llegó.
    if (recuperada) v.refrescar();
    if (v.aLaVista()) v.cerrar();
    return;
  }
  v.ocupada.current = false;
  if (!r) v.perdida.current = true;
  // Sin respuesta pudo haberse abierto; con el porqué del servidor, la pantalla de atrás quedó vieja.
  if (dejaVieja(r)) v.refrescar();
  if (v.aLaVista()) v.error(noSeAbrio(r));
  else v.aviso(noSeAbrioEl(dia, r));
}
```

- [ ] **Paso 5: la entrada de los días.** Al final de `src/app/globals.css`:

```css
/* «Abrir ya» (crítica 1, vuelta 2; `c1c-en`, c1-c.css:15-16): al cambiar de «Solo» a «Desde», los días suben 5 px en .25 s. */
@keyframes luma-sube-5 { from { opacity: 0; transform: translateY(5px); } }
```

- [ ] **Paso 6: la hoja.** `src/app/panel/clases/hoja-abrir-ya.tsx` queda:

```tsx
'use client';

import { CalendarCheck } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { textosAbrirYa, type CualAbrir } from '@/lib/panel/clases/abrir-ya';
import { estadoDelDia } from '@/lib/panel/clases/dia';
import { cn } from '@/lib/utils';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { alConfirmarAbrirYa, ligaDelDia, llevarFocoAlDia } from './guardar-abrir-ya';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Abrir ya el jueves 17?» (bloque 6, `dias6`; spec 6.2; crítica 1, vuelta 2, `c1cYa`): abre ese día o, con «Desde», también
 * los de antes que las alumnas aún no ven (la pista sale solo si los hay, y abre en «Solo»). No tiene «Deshacer»: por eso
 * pregunta. Sale con la ✕ (D-69: nada se pierde), que no está mientras guarda. Se abre desde el día y desde la semana. Pide
 * `clases.abrir` (la entrada solo sale con él y el servidor lo vuelve a revisar). Si se cierra mientras guarda, cómo le fue
 * sale en un aviso.
 */
export function HojaAbrirYa({ hoja: { dia }, open, onOpenChange }: PropsDeHoja<'abrir-ya'>) {
  const { ventana } = useContextoDeClases();
  // La de cuando se abrió: al guardar, la pantalla se vuelve a leer y la hoja aún baja con lo que decía.
  const [antes] = useState(() => ventana);
  const [cual, setCual] = useState<CualAbrir>('solo');
  const textos = textosAbrirYa(dia, antes, cual);
  const [error, setError] = useState<string | null>(null);
  const [abriendo, empezar] = useTransition();
  useGuardando(abriendo);
  const ocupada = useRef(false);
  const perdida = useRef(false);
  /** Salió bien: aunque la pantalla nueva aún no llegue, «Abrir ya» se va. */
  const hecho = useRef(false);
  const atras = useLoDeAtras(open);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);
  // Con el día abierto, «Abrir ya» ya no está. Al cerrar, el foco va al día (`finalFocus`); si la hoja ya se había cerrado
  // (Escape mientras guardaba), el foco estaba en ese botón y se pierde con él.
  const yaLoVen = estadoDelDia(dia, ventana) !== 'sinAbrir';
  useEffect(() => {
    if (!open && yaLoVen) llevarFocoAlDia(document, dia);
  }, [open, yaLoVen, dia]);

  const abrir = () => {
    if (ocupada.current) return;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(() =>
      alConfirmarAbrirYa(dia, cual === 'desde' && textos.pista !== null, {
        ocupada,
        perdida,
        aLaVista: () => aLaVista.current,
        listo: (t) => {
          hecho.current = true;
          // Si lo que quedó fue el intento sin respuesta, `refrescar` viene después.
          atras.alDia();
          avisarListo(t);
        },
        aviso: (t) => toast.error(t),
        error: setError,
        refrescar: atras.quedoViejo,
        cerrar: () => onOpenChange(false),
      }),
    );
  };

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={() => ((hecho.current || yaLoVen) && ligaDelDia(document, dia)) || true}
      icono={<CalendarCheck />}
      titulo={textos.titulo}
      sinSalida={!abriendo}
      boleto={
        <>
          {textos.pista && (
            // `b1-seg c1c-pis` (c1-c.css:12-13): a todo lo ancho y en dos mitades iguales.
            <Pista
              label="Qué días se abren"
              className={cn(PISTA_A_LO_ANCHO, 'self-stretch [&>button]:min-w-0 [&>button]:flex-[1_1_0] [&>button]:px-1.5')}
              options={[
                { value: 'solo', label: textos.pista.solo },
                { value: 'desde', label: textos.pista.desde },
              ]}
              value={cual}
              onChange={(c) => {
                setError(null);
                setCual(c);
              }}
              disabled={abriendo}
            />
          )}
          {/* `b1-cam b6-cam c1c-cam`, en blanco dentro de la hoja (D-44; p1-linea.css:98-101, p6-linea.css:6 y 56). */}
          <div data-boleto className="flex flex-col items-center gap-1.5 rounded-[1.5rem] bg-surface p-[1.125rem] text-center shadow-card">
            <p className="text-[0.75rem] leading-[1.4] font-semibold tracking-[.14em] uppercase">{textos.etiqueta}</p>
            <p key={textos.dias} className="font-heading text-[1.375rem] leading-[1.25] text-balance motion-safe:animate-[luma-sube-5_.25s_var(--e-ui)_both]">
              {textos.dias}
            </p>
          </div>
        </>
      }
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button loading={abriendo} onClick={abrir}>
              {abriendo ? 'Abriendo…' : textos.boton}
            </Button>
          }
        />
      }
    />
  );
}
```

- [ ] **Paso 7: las pruebas del navegador** (no se corren aquí). En `tests/e2e/capturas-clases-dias.spec.ts:56`, `'Sí, abrir ya'` pasa a `` `Abrir el ${d.sinAbrir.nombre}` ``. En `tests/e2e/clases-dias-celular.spec.ts`, el `describe('«Abrir ya»'` (líneas 271-340) queda:

```ts
test.describe('«Abrir ya»', () => {
  test.use({ storageState: DUENA });
  const hoja = (page: Page, nombre: string) => page.getByRole('dialog', { name: `¿Abrir ya el ${nombre}?` });
  const boton = (page: Page) => dia(page).getByRole('button', { name: 'Abrir ya', exact: true });
  /** El botón de la hoja con «Solo» (crítica 1, vuelta 2). */
  const si = (nombre: string) => `Abrir el ${nombre}`;
  const equis = (h: ReturnType<typeof hoja>) => h.getByRole('button', { name: 'Cerrar', exact: true });

  // En celular y en computadora (ahí la hoja es un cuadro al centro). No gasta estado: nada llega al servidor.
  test('pregunta con la pista en «Solo»; la ✕ no cambia nada', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    await boton(page).click();
    const h = hoja(page, d.sinAbrir.nombre);
    await expect(h.getByText('Se abre hoy', { exact: true })).toBeVisible();
    await expect(h.getByRole('button', { name: si(d.sinAbrir.nombre) })).toBeVisible();
    await expect(h.getByRole('button', { name: 'No, todavía no' })).toHaveCount(0);
    // La pista sale si quedan días sin abrir antes; cuáles quedan depende de lo que otras pruebas ya abrieron.
    const pista = h.getByRole('radiogroup', { name: 'Qué días se abren' });
    if ((await pista.count()) > 0) {
      await expect(pista.getByRole('radio', { name: `Solo el ${d.sinAbrir.nombre}` })).toBeChecked();
      await pista.getByRole('radio', { name: /^Desde el / }).click();
      await expect(h.getByText('Se abren hoy', { exact: true })).toBeVisible();
      await expect(h.getByRole('button', { name: /^Abrir los .+ días$/ })).toBeVisible();
      await pista.getByRole('radio', { name: `Solo el ${d.sinAbrir.nombre}` }).click();
    }
    await revisarAccesibilidad(page);
    // Entera en la pantalla.
    const caja = (await h.boundingBox())!;
    const pantalla = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    expect(caja.x >= 0 && caja.y >= 0 && caja.x + caja.width <= pantalla.w + 1 && caja.y + caja.height <= pantalla.h + 1, JSON.stringify(caja)).toBe(true);
    await equis(h).click();
    await expect(h).toBeHidden();
    await expect(boton(page)).toBeFocused();
    await expect(dia(page).locator('a[href*="clase="]').first()).toContainText('Sin abrir');
  });

  test('sin internet: solo el error, en la hoja, y se puede volver a intentar', async ({ page, context }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    await boton(page).click();
    const h = hoja(page, d.sinAbrir.nombre);
    await context.setOffline(true);
    try {
      await h.getByRole('button', { name: si(d.sinAbrir.nombre) }).click();
      await expect(h.getByRole('alert')).toHaveText('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    } finally {
      await context.setOffline(false);
    }
    await expect(h.getByText(/^Se abren? hoy$/)).toBeVisible();
    await expect(h.getByRole('button', { name: si(d.sinAbrir.nombre) })).toBeEnabled();
    await expect(dia(page)).toBeAttached(); // no cayó en la pantalla de error
    await equis(h).click();
    await expect(h).toBeHidden();
  });

  test('dos toques piden una vez, y si se cierra mientras guarda el resultado sale en un aviso', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinAbrir.dia }));
    let pedidas = 0;
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route('**/panel/clases**', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      pedidas += 1;
      await espera;
      await r.abort();
    });
    await boton(page).click();
    const h = hoja(page, d.sinAbrir.nombre);
    await h.getByRole('button', { name: si(d.sinAbrir.nombre) }).dblclick();
    await expect(h.getByRole('button', { name: 'Abriendo…' })).toBeVisible();
    // Mientras guarda, sin ✕ (c1-c.js:127).
    await expect(equis(h)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    soltar();
    await expect(page.getByText(`No se pudo abrir el ${d.sinAbrir.nombre}. Revisa tu internet y vuelve a intentar.`)).toBeVisible();
    expect(pedidas).toBe(1);
  });
```
y en «abre de verdad» (líneas 342-430):
- `LISTO` pasa a `` `Listo. Las alumnas ya pueden reservar el ${d.abrirYa.nombre}.` `` (con «Solo», que es como abre).
- Cada `getByRole('button', { name: si })` pasa a `getByRole('button', { name: si(d.abrirYa.nombre) })`. Son las líneas 381, 395, 398, 407 y 416.
- Cada `getByRole('button', { name: 'No, todavía no' }).click()` pasa a `equis(<la hoja>).click()`. Son las líneas 409 y 419.
- Se borra la línea 418 (`Las alumnas van a poder reservar desde ahora.`).

- [ ] **Paso 8: correr, tipos y lint.**

```bash
P exec vitest run tests/clases-abrir-ya.test.ts tests/clases-guardar-abrir-ya.test.ts tests/clases-semana.test.ts
P exec tsc --noEmit
P lint
```
Esperado: en verde (`textoListoSemana` sigue con «hasta el», el valor de omisión).

- [ ] **Paso 9: commit.**

```bash
git -C "W" add src/lib/panel/clases/abrir-ya.ts src/app/panel/clases/guardar-abrir-ya.ts src/app/panel/clases/hoja-abrir-ya.tsx src/app/globals.css tests/clases-abrir-ya.test.ts tests/clases-guardar-abrir-ya.test.ts tests/e2e/clases-dias-celular.spec.ts tests/e2e/capturas-clases-dias.spec.ts
git -C "W" commit -m "Crítica 1, A9: «Abrir ya» elige entre solo ese día o desde los de antes, y sale con la ✕"
git -C "W" log --format=%B -1 | grep -ci claude
```

- [ ] **Paso 10: cierre de la línea.** Vitest completo y, si hay Docker y 6 GB libres, `test:pg` del archivo de la crítica:

```bash
P exec vitest run
P test:pg -- tests/pg/critica-clase-sola.pg.test.ts
```
Esperado: en verde. La rama queda lista para la unión de la tanda (la cabecera del plan dice cuándo y cómo); las pruebas del navegador y la Red corren en la CI.

---

### Preguntas para el usuario

1. **«Reservarle» (ficha de la alumna) y «Reservar por una alumna» (Inicio): ¿ofrecen el día de una clase abierta sola?**
   - **Hoy** esas listas siguen la regla «los días que ve la alumna» (2026-12-09).
   - **Si se suma ese día**, la lista trae un día más. Al elegirlo salen todas sus clases, y el equipo puede reservar también las que la alumna no ve: el equipo reserva aunque la clase esté «aún no».
   - **Ni la spec ni el dibujo lo deciden.** El plan lo deja como está: la clase sola se reserva desde Clases, como cualquier otra.
   - **Si dice que sí**, es una línea en `src/lib/equipo/ficha.ts:316` y otra en `src/app/panel/inicio/secciones.tsx:63` (T0.3, paso 12).
2. **Los siete días de computadora y un día cerrado con «Cerrar este día»:** ¿lleva «Sin abrir» si las alumnas aún no lo ven?
   - En el dibujo, un día cerrado no lo lleva (`c1-a.js:25` y `:79`: solo los `sin`).
   - La vista del día no lee si los otros días de la semana están cerrados. Así que el plan pone «Sin abrir» en todo día que aún no ven, aunque esté cerrado. Solo afecta a los siete días; la semana sí lo distingue (A8).
   - **Para quitarlo** habría que leer los cierres de la semana en `diaAction`. Es una lectura más, sin pantalla nueva.

---

## Línea B · F3 y F2 (varias coaches por turno, el domingo en Ajustes y «Todos los lunes»)

Worktree `r-cd-b`, rama `cd-b`, puerto 3142. Todas las rutas son relativas a la raíz del worktree. En serie: B1 → B2 y B1 → B3 → B4.

| id | qué | depende de | archivos que toca |
|---|---|---|---|
| **B1** | F3 servidor: la entrada del horario pasa a `horas: HoraTurno[]` (una coach por hora, hasta `MAX_COACHES_TURNO` = 4), `revisarEntrada`, `guardarHorario`, la vista previa y la bitácora; las pruebas que mandaban `coachId` | la tanda 0 | `src/lib/booking/turno.ts`, `src/lib/equipo/horario.ts`, `src/app/panel/ajustes/actions.ts`, `src/app/panel/ajustes/horario/hoja-turno.tsx` (solo la línea de `entrada`, puente hasta B2), `tests/helpers/horario.ts`, `tests/equipo-horario.test.ts`, `tests/equipo-horario-guardar.test.ts`, `tests/equipo-acciones-ajustes.test.ts`, `tests/panel-ajustes-venta-acciones.test.ts`, `tests/pg/panel-ajustes.pg.test.ts`, `tests/pg/horario-critica.pg.test.ts` (nuevo) |
| **B2** | F3 pantallas: la semana de siete días (domingo cerrado angosto con «Cerrado» y «Abrir»), cada coach del turno en su renglón, la hoja «Quién y a qué horas» con «Agregar», «Son cuatro…» y sin «Hoy: …», el «Listo» nuevo | B1 | `src/app/panel/ajustes/horario/logica.ts`, `hoja-turno.tsx`, `vista-horario.tsx`, `tests/ajustes-horario.test.ts`, `tests/e2e/ajustes-horario.spec.ts`, `tests/e2e/capturas-ajustes-horario.spec.ts` |
| **B3** | F2 servidor: `agregarAlHorario`, `choquesAgregarAlHorario` y `deshacerAgregarAlHorario`; `clase-extra.ts` se parte en piezas para usarlas dentro de la misma transacción; envoltorio del equipo y acciones | B1 | `src/lib/booking/clase-extra.ts`, `src/lib/booking/horario-agregar.ts` (nuevo), `src/lib/equipo/agregar-horario.ts` (nuevo), `src/app/panel/clases/actions.ts`, `tests/equipo-horario-agregar.test.ts` (nuevo), `tests/pg/horario-critica.pg.test.ts`, `tests/equipo-acciones-ajustes.test.ts` |
| **B4** | F2 pantallas: «Agregar» al pie de cada día de la semana de computadora, «Agregar el domingo 13» arriba, y la hoja «Agregar una clase» con «Solo esta semana | Todos los lunes» | B3 y las tareas de pantalla de la línea A | `src/lib/panel/clases/agregar.ts`, `src/app/panel/clases/hoja-agregar.tsx`, `src/app/panel/clases/vista-semana.tsx`, `tests/clases-agregar.test.ts`, `tests/hoja-agregar.test.tsx`, `tests/e2e/clases-agregar.spec.ts`, `tests/e2e/clases-semana.spec.ts` |

**Choques con otras líneas (avisar al traer cada tarea a `reservas-critica-dibujo`):** la línea C también edita `src/app/panel/ajustes/actions.ts` (paquetes): B1 solo cambia `turnoSchema` y el tipo `TurnoEntrada`. La línea A agrega acciones a `src/app/panel/clases/actions.ts` y puede tocar `clase-extra.ts` y `vista-semana.tsx`: B3 agrega sus acciones al final del archivo y en `clase-extra.ts` solo parte `abrirClase` y `deshacerClaseExtra` en piezas (mismo comportamiento); B4 ancla sus cambios de `vista-semana.tsx` en `<PieDelDia … />` y en el renglón de las ligas, no en números de renglón.

**Nombres compartidos que define esta línea** (como la tabla de la cabecera, con una precisión): `HoraTurno = { hora: string; coachId: string }` vive en `src/lib/equipo/horario.ts`. `MAX_COACHES_TURNO = 4` y el texto `SON_CUATRO` se definen en `src/lib/booking/turno.ts`, que es puro, porque la pantalla (`logica.ts`, cliente) no puede importar valores de `horario.ts`, que lee la base; `horario.ts` los vuelve a exportar, así que `import { MAX_COACHES_TURNO } from '@/lib/equipo/horario'` también vale en el servidor. `agregarAlHorario`, `choquesAgregarAlHorario` y `deshacerAgregarAlHorario` viven en `src/lib/booking/horario-agregar.ts`.

---

### Tarea B1: F3 servidor, una coach por hora

Modelo: Opus, esfuerzo high (horario, concurrencia).

**Archivos:**
- Modificar: `src/lib/booking/turno.ts` (al final)
- Modificar: `src/lib/equipo/horario.ts` (imports, tipos `EntradaHorario` y `Revisada`, `duracionDe`, `revisarEntrada`, `revisarOtroTurno`, `nuevasDe`, `guardarHorario`)
- Modificar: `src/app/panel/ajustes/actions.ts:30-42` y `:53` (`turnoSchema`, `TurnoEntrada`)
- Modificar: `src/app/panel/ajustes/horario/hoja-turno.tsx` (solo la constante `entrada`; B2 la reescribe)
- Modificar: `tests/helpers/horario.ts` (agrega `de`)
- Modificar: `tests/equipo-horario.test.ts`, `tests/equipo-horario-guardar.test.ts`, `tests/equipo-acciones-ajustes.test.ts:118`, `tests/panel-ajustes-venta-acciones.test.ts:178,198`, `tests/pg/panel-ajustes.pg.test.ts`
- Crear: `tests/pg/horario-critica.pg.test.ts`

- [ ] **Paso 1: el ayudante de las pruebas.** Al final de `tests/helpers/horario.ts`:

```ts
/** Las horas de un turno con su coach, como las manda la hoja del turno (F3): `de(jose, ['18:00', '19:00'])`. */
export const de = (coachId: string, horas: readonly string[]) => horas.map((hora) => ({ hora, coachId }));
```

- [ ] **Paso 2: las pruebas nuevas, que fallan.** En `tests/equipo-horario-guardar.test.ts`:
  - Cambia el import de `./helpers/horario` a `import { LUNES, claseEn, de, semanaDePrueba, type Semana } from './helpers/horario';` y agrega `import { SON_CUATRO } from '@/lib/equipo/horario';`.
  - Reemplaza `lunesTarde` (renglón 77) por:

```ts
const lunesTarde = (desde: string, coachId: string | null, horas: string[]) => ({ weekday: 0, turno: 'tarde' as const, desde, horas: coachId ? de(coachId, horas) : [] });
```

  - El renglón 326 queda: `const r = await guardarHorario(db, gerencia, { weekday: 2, turno: 'tarde', desde: '2026-12-16', horas: de(s.jose, ['20:00']), marca: m }, LUNES);`
  - Agrega al final del `describe('guardar el horario de un turno', …)`:

```ts
  it('varias coaches en un turno (F3): cada hora con la suya, y la bitácora dice quién da cuáles', async () => {
    const r = await guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: [...de(s.jose, ['18:00']), ...de(s.andy, ['19:00', '20:00'])] });
    expect(r.turno.cambios).toEqual([{ desde: '2026-12-21', horas: [H('18:00', s.jose), H('19:00', s.andy), H('20:00', s.andy)] }]);
    expect(await tarde('2026-12-21')).toEqual(['18:00 José', '19:00 Andy', '20:00 Andy']);
    const [bitacora] = await db.select().from(auditLog).where(eq(auditLog.action, 'horario.guardar'));
    expect(bitacora.summary).toBe('Cambió el lunes en la tarde desde el lun 21 dic: José, 6:00 PM; Andy, 7:00 PM y 8:00 PM');
  });

  it('hasta cuatro coaches por turno; con cinco, «Son cuatro, lo más que caben en un turno.»', async () => {
    const [vero] = await db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 7 }).returning({ id: teamMember.id });
    const cuatro = [...de(s.jose, ['17:00']), ...de(s.andy, ['18:00']), ...de(s.ross, ['19:00']), ...de(s.studio.coachId, ['20:00'])];
    await expect(guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: [...cuatro, ...de(vero.id, ['21:00'])] })).rejects.toMatchObject({ message: SON_CUATRO, field: 'horas' });
    const r = await guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: cuatro });
    expect(new Set(r.turno.cambios[0].horas.map((h) => h.coachId)).size).toBe(4);
  });

  it('una hora repetida, aunque la den dos coaches: «Hay una hora repetida.»', async () => {
    await expect(guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: [...de(s.jose, ['18:00']), ...de(s.andy, ['18:00'])] })).rejects.toMatchObject({
      message: 'Hay una hora repetida.',
      field: 'horas',
    });
  });
```

  - `guardar` (renglón 79) recibe ahora `ReturnType<typeof lunesTarde> | horario.EntradaHorario`: cambia su firma a `const guardar = async (input: horario.EntradaHorario, now = LUNES) => guardarHorario(db, gerencia, { ...input, marca: await marca(now) }, now);`.

- [ ] **Paso 3: correrla y ver que falla.**

```
P exec vitest run tests/equipo-horario-guardar.test.ts
```

Esperado: FALLA al compilar o en las tres pruebas nuevas (`SON_CUATRO` no existe; `horas` trae objetos y `revisarEntrada` responde «Revisa las horas.»).

- [ ] **Paso 4: el tope y su texto, en `src/lib/booking/turno.ts`** (al final):

```ts
/**
 * Cuántas coaches distintas caben en un turno (crítica 1, F3; spec 2026-12-15 §6): cada hora con su coach, hasta cuatro.
 * Aquí y no en `equipo/horario.ts` porque la hoja del turno (cliente) también lo usa y ese archivo lee la base.
 */
export const MAX_COACHES_TURNO = 4;
/** Lo que dice la hoja al llegar al tope y el error del servidor si llega una quinta (dibujo F3·2). */
export const SON_CUATRO = 'Son cuatro, lo más que caben en un turno.';
```

- [ ] **Paso 5: `src/lib/equipo/horario.ts`.**
  - Imports: `import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';` y `import { MAX_COACHES_TURNO, SON_CUATRO, TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';`.
  - Después de `export { DIAS };` agrega `export { MAX_COACHES_TURNO, SON_CUATRO };`.
  - Reemplaza `EntradaHorario` y `Revisada` (renglones 66-71) por:

```ts
/** Una hora del turno con quien la da (F3: cada hora con su coach, hasta `MAX_COACHES_TURNO` coaches distintas). */
export type HoraTurno = { hora: string; coachId: string };
export type EntradaHorario = { weekday: number; turno: Turno; desde: string; horas: HoraTurno[]; durationMinutes?: number };
/** Ya revisada: sin horas (se quita el turno), sin duración; con horas, cada una con su coach, y la duración. */
export type Revisada = { weekday: number; turno: Turno; desde: string } & (
  | { horas: []; durationMinutes: null }
  | { horas: { time: string; coach: { id: string; name: string } }[]; durationMinutes: number }
);
```

  - `function duracionDe` pasa a `export function duracionDe` (la usa B3); `async function revisarOtroTurno` pasa a `export async function revisarOtroTurno`.
  - Reemplaza `revisarEntrada` entera (renglones 157-199) por:

```ts
export async function revisarEntrada(db: DbOrTx, input: EntradaHorario, now: Date, ven: LoQueVen): Promise<Revisada> {
  const today = ven.today;
  if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) throw new UserFacingError('Revisa el día.');
  if (input.turno !== 'manana' && input.turno !== 'tarde') throw new UserFacingError('Revisa el turno.');
  if (typeof input.desde !== 'string' || !isRealDate(input.desde)) throw new UserFacingError('Revisa la fecha.', 'desde');
  if (weekdayOf(input.desde) !== input.weekday) throw new UserFacingError(`Esa fecha no cae en ${DIAS[input.weekday]}.`, 'desde');
  if (input.desde < today) throw new UserFacingError('Esa fecha ya pasó.', 'desde');
  if (input.desde > addDays(today, 365)) throw new UserFacingError('Elige una fecha de aquí a un año.', 'desde');
  revisarDesde(input.desde, ven);
  if (
    !Array.isArray(input.horas) ||
    input.horas.some((h) => !h || typeof h.hora !== 'string' || !HORA.test(h.hora) || typeof h.coachId !== 'string' || h.coachId === '')
  ) {
    throw new UserFacingError('Revisa las horas.', 'horas');
  }
  const pedidas = [...input.horas].sort((a, b) => a.hora.localeCompare(b.hora));
  const horas = pedidas.map((h) => h.hora);
  // Una hora la da una sola coach: dos renglones con la misma hora son una hora repetida.
  if (new Set(horas).size !== horas.length) throw new UserFacingError('Hay una hora repetida.', 'horas');
  if (horas.some((h) => turnoDe(h) !== input.turno)) {
    throw new UserFacingError(
      input.turno === 'manana' ? 'Las clases de la mañana empiezan antes de las 2:00 PM.' : 'Las clases de la tarde empiezan a las 2:00 PM o después.',
      'horas',
    );
  }
  const base = { weekday: input.weekday, turno: input.turno, desde: input.desde };
  // Sin horas se quita el turno: la duración no importa.
  if (horas.length === 0) return { ...base, horas: [], durationMinutes: null };
  // Sin duración, la del propio turno en esa fecha (editar solo las horas no le cambia la duración); si el turno no tenía
  // horas, la más común de las horas que valen esta semana (tarea 4: `loadEstudio(db, now)`).
  const propio = desdeLaFecha(await versionesDe(db, { weekday: input.weekday, turno: input.turno }), input.desde)[0];
  const durationMinutes = input.durationMinutes ?? duracionDe(propio?.horas ?? []) ?? (await loadEstudio(db, now)).minutos;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 30 || durationMinutes > 120) throw new UserFacingError('La clase dura de 30 a 120 minutos.', 'durationMinutes');
  const ids = [...new Set(pedidas.map((h) => h.coachId))];
  if (ids.length > MAX_COACHES_TURNO) throw new UserFacingError(SON_CUATRO, 'horas');
  // Solo fichas de instructora que siguen en el equipo (como `changeClassCoach`).
  const coaches = ids.every(isUuid)
    ? await db
        .select({ id: teamMember.id, name: teamMember.name })
        .from(teamMember)
        .where(and(inArray(teamMember.id, ids), eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    : [];
  if (coaches.length !== ids.length) throw new UserFacingError('No encontramos a esa coach.', 'horas');
  for (const h of horas) {
    if (minutesOf(h) + durationMinutes > 24 * 60) throw new UserFacingError(`A ${laHora(h)} la clase terminaría al día siguiente.`, 'horas');
  }
  for (let i = 1; i < horas.length; i++) {
    if (minutesOf(horas[i - 1]) + durationMinutes > minutesOf(horas[i])) throw new UserFacingError(`Las clases de ${laHora(horas[i - 1])} y de ${laHora(horas[i])} se enciman.`, 'horas');
  }
  await revisarOtroTurno(db, input.weekday, input.turno, input.desde, horas, durationMinutes);
  const porId = new Map(coaches.map((c) => [c.id, c]));
  return { ...base, horas: pedidas.map((h) => ({ time: h.hora, coach: porId.get(h.coachId)! })), durationMinutes };
}
```

  - Reemplaza `nuevasDe` (renglones 222-224) por:

```ts
/** Las horas de lo revisado, cada una con su coach y la duración del turno. Sin horas, ninguna. */
function horasDeLaRevisada(v: Revisada): HoraDelTurno[] {
  if (v.durationMinutes === null) return [];
  const durationMinutes = v.durationMinutes;
  return v.horas.map((h) => ({ time: h.time, coachId: h.coach.id, durationMinutes }));
}

/** Las horas nuevas para comparar (en la vista previa aún no tienen renglón). Sin horas, ninguna. */
export const nuevasDe = (v: Revisada): HoraNueva[] => horasDeLaRevisada(v).map((h) => ({ slotId: null, ...h }));

/** «José, 6:00 PM; Andy, 7:00 PM y 8:00 PM» (la bitácora): cada coach con sus horas, en el orden de su primera hora. */
function quienDaQue(v: Revisada): string {
  const grupos: { id: string; name: string; horas: string[] }[] = [];
  for (const h of v.horas) {
    const g = grupos.find((x) => x.id === h.coach.id);
    if (g) g.horas.push(h.time);
    else grupos.push({ id: h.coach.id, name: h.coach.name, horas: [h.time] });
  }
  return grupos.map((g) => `${coachShortName(g.name)}, ${joinEs(g.horas.map(timeLabel))}`).join('; ');
}
```

  - En `guardarHorario`, cambia la constante `horas` por `const horas = horasDeLaRevisada(v);` y el `summary` de la bitácora por:

```ts
        summary:
          v.horas.length > 0
            ? `Cambió el ${DIAS[v.weekday]} ${enElTurno(v.turno)} ${desde}: ${quienDaQue(v)}`
            : `Quitó las clases del ${DIAS[v.weekday]} ${enElTurno(v.turno)} ${desde}`,
```

  - Ningún otro renglón de `horario.ts` usa `v.coach`: comprueba con `grep -n "v\.coach" src/lib/equipo/horario.ts` (sin salida).

- [ ] **Paso 6: la acción, en `src/app/panel/ajustes/actions.ts`.** Reemplaza `turnoSchema` (renglones 30-41) por:

```ts
const turnoSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  turno: z.enum(['manana', 'tarde']),
  desde: fecha,
  // Cada hora con su coach (F3). Sin horas se quita el turno. Cuántas coaches caben lo revisa el servicio.
  horas: z.array(z.object({ hora: z.string().min(1).max(5), coachId: id })).max(24),
  durationMinutes: z.number().int().optional(),
});
```

  y el tipo del renglón 53 por `type TurnoEntrada = { weekday: number; turno: 'manana' | 'tarde'; desde: string; horas: { hora: string; coachId: string }[]; durationMinutes?: number };`.

- [ ] **Paso 7: el puente de la hoja, para que compile hasta B2.** En `src/app/panel/ajustes/horario/hoja-turno.tsx`, la constante `entrada` queda:

```ts
  // Puente hasta B2 (la hoja con un renglón por coach): la coach elegida da todas las horas, como hasta hoy.
  const entrada = {
    weekday: turno.weekday,
    turno: turno.turno,
    desde: eleccion.desde,
    horas: eleccion.coachId ? eleccion.horas.map((hora) => ({ hora, coachId: eleccion.coachId! })) : [],
  };
```

- [ ] **Paso 8: las pruebas que mandaban `coachId`.** Con perl, solo en estos archivos (en `tests/publish-web-venta.test.ts` el mismo patrón inserta filas directo y no se toca):

```
perl -pi -e 's/coachId: (s\.\w+|studio\.coachId), horas: (\[[^\]]*\])/horas: de($1, $2)/g; s/coachId: studio\.coachId, horas,/horas: de(studio.coachId, horas),/g' tests/equipo-horario.test.ts tests/equipo-acciones-ajustes.test.ts tests/panel-ajustes-venta-acciones.test.ts tests/pg/panel-ajustes.pg.test.ts
```

  Después, a mano:
  - `tests/equipo-horario.test.ts`: importa `de` desde `./helpers/horario` (en el import que ya trae `version`). En la tabla de «revisa lo que llega, con su campo» (renglones 220-230) los renglones quedan:

```ts
      [{ horas: de(s.andy, ['7pm']) }, 'Revisa las horas.', 'horas'],
      [{ horas: de(s.andy, ['19:00', '19:00']) }, 'Hay una hora repetida.', 'horas'],
      [{ horas: de(s.andy, ['10:00']) }, 'Las clases de la tarde empiezan a las 2:00 PM o después.', 'horas'],
      [{ turno: 'manana', horas: de(s.andy, ['15:00']) }, 'Las clases de la mañana empiezan antes de las 2:00 PM.', 'horas'],
      [{ durationMinutes: 200 }, 'La clase dura de 30 a 120 minutos.', 'durationMinutes'],
      [{ horas: [{ hora: '19:00', coachId: '' }] }, 'Revisa las horas.', 'horas'],
      [{ horas: de(s.ximena, ['19:00']) }, 'No encontramos a esa coach.', 'horas'],
      [{ horas: de(s.ida, ['19:00']) }, 'No encontramos a esa coach.', 'horas'],
      [{ horas: de(s.andy, ['23:30']) }, 'A las 11:30 PM la clase terminaría al día siguiente.', 'horas'],
      [{ horas: de(s.andy, ['19:00', '19:30']) }, 'Las clases de las 7:00 PM y de las 7:30 PM se enciman.', 'horas'],
```

    El renglón 238 queda `{ ...ejemplo('2026-12-21'), horas: [] }`; el 327, `{ ...viernes, turno: 'manana', horas: de(s.jose, ['09:00']) }`; el 328, `{ ...viernes, horas: [], durationMinutes: 500 }`, y lo que espera (329), `{ weekday: 4, turno: 'tarde', desde: '2026-12-18', horas: [], durationMinutes: null }`. Cualquier otro `{ ...ejemplo(…), horas: [ … ] }` sin coach que quede (búscalo con `grep -n "horas: \['" tests/equipo-horario.test.ts`, que solo debe dar llamadas a `version(`) pasa a `horas: de(s.andy, [ … ])`.
  - `tests/equipo-acciones-ajustes.test.ts`, `tests/panel-ajustes-venta-acciones.test.ts` y `tests/pg/panel-ajustes.pg.test.ts`: importa `de` (`import { de } from './helpers/horario';`; en la de `pg`, `'../helpers/horario'`).
  - Comprueba: `grep -n "coachId: [a-zA-Z.]*, horas" tests/equipo-horario.test.ts tests/equipo-horario-guardar.test.ts tests/equipo-acciones-ajustes.test.ts tests/panel-ajustes-venta-acciones.test.ts tests/pg/panel-ajustes.pg.test.ts` sin salida.

- [ ] **Paso 9: la prueba con Postgres real.** Crear `tests/pg/horario-critica.pg.test.ts` (B3 le agrega casos):

```ts
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { teamMember } from '@/db/schema';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { at } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { LUNES, de, semanaDePrueba, type Semana } from '../helpers/horario';
import type { Equipo } from '@/lib/equipo/acceso';
import { SON_CUATRO, guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/*
 * Crítica 1 (spec 2026-12-15 §6 y §5, §13): el horario con varias coaches por turno y «Todos los lunes», con Postgres
 * real. Hoy es el lunes 7 de diciembre a las 10:00: las alumnas ven hasta el 14 y las clases están armadas hasta el 28.
 * Cada caso usa otro día y turno, para no depender del orden.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let s: Semana;
let gerencia: Equipo;
let vero: string;

beforeAll(async () => {
  ctx = await startRealPostgres();
  s = await semanaDePrueba(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  // Armado hasta el 28: así hay dos lunes ya creados que las alumnas aún no ven (el 21 y el 28).
  await generateSessionsIfDue(ctx.db, at('2026-12-14', '10:00'));
  [{ id: vero }] = await ctx.db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 7 }).returning({ id: teamMember.id });
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const holdHorario = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
const marcaDel = async (weekday: number, turno: 'manana' | 'tarde') =>
  (await leerHorario(ctx.db, gerencia, LUNES)).turnos.find((t) => t.weekday === weekday && t.turno === turno)?.marca ?? '';

describe('el horario con varias coaches (F3) con Postgres real', () => {
  it('cuatro coaches en un turno se guardan, cada hora con la suya; con cinco o con una hora repetida no se guarda nada', async () => {
    const cuatro = [...de(s.jose, ['07:00']), ...de(s.andy, ['08:00']), ...de(s.ross, ['09:00']), ...de(s.studio.coachId, ['10:00'])];
    const guardar = async (horas: ReturnType<typeof de>) =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 2, turno: 'manana', desde: '2026-12-16', horas, marca: await marcaDel(2, 'manana') }, LUNES);
    await expect(guardar([...cuatro, ...de(vero, ['11:00'])])).rejects.toMatchObject({ message: SON_CUATRO, field: 'horas' });
    await expect(guardar([...de(s.jose, ['08:00']), ...de(s.andy, ['08:00'])])).rejects.toMatchObject({ message: 'Hay una hora repetida.', field: 'horas' });
    const r = await guardar(cuatro);
    expect(r.turno.cambios[0].horas.map((h) => [h.time, h.coachId])).toEqual([
      ['07:00', s.jose],
      ['08:00', s.andy],
      ['09:00', s.ross],
      ['10:00', s.studio.coachId],
    ]);
  });
});
```

  (Los imports `and`, `eq`, `overlap` y `reason` los usa B3; si `lint` se queja de que sobran en B1, déjalos fuera en B1 y agrégalos en B3.)

- [ ] **Paso 10: correr lo tocado.**

```
P exec tsc --noEmit
P exec vitest run tests/equipo-horario-guardar.test.ts tests/equipo-horario.test.ts tests/equipo-acciones-ajustes.test.ts tests/panel-ajustes-venta-acciones.test.ts tests/ajustes-horario.test.ts
P test:pg -- tests/pg/horario-critica.pg.test.ts tests/pg/panel-ajustes.pg.test.ts
P lint
```

Esperado: todo en verde (`tests/ajustes-horario.test.ts` no cambia en B1: la pantalla sigue con una coach por turno gracias al puente del paso 7).

- [ ] **Paso 11: commit.**

```
git add src/lib/booking/turno.ts src/lib/equipo/horario.ts src/app/panel/ajustes/actions.ts src/app/panel/ajustes/horario/hoja-turno.tsx tests/helpers/horario.ts tests/equipo-horario.test.ts tests/equipo-horario-guardar.test.ts tests/equipo-acciones-ajustes.test.ts tests/panel-ajustes-venta-acciones.test.ts tests/pg/panel-ajustes.pg.test.ts tests/pg/horario-critica.pg.test.ts
git commit -m "Horario de siempre: cada hora con su coach, hasta cuatro por turno (crítica 1, F3)"
git log --format=%B -1 | grep -ci claude
```

Esperado del último: `0`.

---

### Tarea B2: F3 pantallas, la semana de siete días y la hoja «Quién y a qué horas»

Modelo: Opus, esfuerzo high (pantalla con dibujo). Dibujo: `DIBUJO-b.md`, grupos F3·1 (la semana) y F3·2 (la hoja), con lo elegido: «un renglón por coach con sus horas». Los valores salen de `fuente/c1-b.css` (`c1b-`); la estructura y los textos, de `fuente/c1-b.js:126-203`. Respeta D-69: la hoja solo sale, así que lleva ✕ y no lleva negación; mientras guarda, sin ✕. Respeta también las reglas de hojas de `DESIGN_RULES.md` §6: en celular, un renglón de apoyo como máximo.

**Archivos:**
- Modificar: `src/app/panel/ajustes/horario/logica.ts`
- Reemplazar: `src/app/panel/ajustes/horario/hoja-turno.tsx`
- Reemplazar: `src/app/panel/ajustes/horario/vista-horario.tsx`
- Reemplazar: `tests/ajustes-horario.test.ts`
- Modificar: `tests/e2e/ajustes-horario.spec.ts` y `tests/e2e/capturas-ajustes-horario.spec.ts`. No se corren aquí: corren en la CI.

- [ ] **Paso 1: la prueba de la lógica, que falla.** Reemplaza `tests/ajustes-horario.test.ts` entero por:

```ts
import { describe, expect, it } from 'vitest';
import {
  agregarFila,
  apoyoDeDias,
  apoyoDelTurno,
  apoyoDelTurnoEnCelular,
  baseEn,
  botonDeDias,
  botonDelTurno,
  cambioGuardado,
  conFecha,
  domingoCerrado,
  eleccionEn,
  estaLleno,
  etiquetaDeLaHora,
  fechaCorta,
  filasDe,
  gruposDelTurno,
  horasCortas,
  horasLargas,
  opcionesDeHora,
  textoListo,
  textoListoDias,
  tocarHora,
} from '@/app/panel/ajustes/horario/logica';
import type { CoachView } from '@/lib/alumna/horario';
import type { HoraDelTurno, TurnoHorario } from '@/lib/equipo/horario';

const JOSE = 'c-jose';
const CAMI = 'c-cami';
const ROSS = 'c-ross';
const ANDY = 'c-andy';
const VERO = 'c-vero';
const coach = (id: string, short: string): CoachView => ({ id, name: short, short, first: short, photo: null });
const COACHES: CoachView[] = [coach(JOSE, 'José'), coach(CAMI, 'Cami'), coach(ROSS, 'Ross'), coach(ANDY, 'Andy'), coach(VERO, 'Vero')];
const horas = (coachId: string, ...times: string[]): HoraDelTurno[] => times.map((time) => ({ time, coachId, durationMinutes: 50 }));
const LUNES_TARDE: TurnoHorario = { weekday: 0, turno: 'tarde', hoy: horas(JOSE, '18:00', '19:00', '20:00'), cambios: [], marca: 'm1' };
/** El día de la prueba, en Cancún: las fechas de diciembre van sin mes. */
const HOY = '2026-12-09';
const OPCIONES = ['2026-12-21', '2026-12-28', '2027-01-04'];

describe('el horario de siempre (C2 y crítica 1, F3)', () => {
  it('las horas y las fechas como en el dibujo (hsTxt y hsCorto)', () => {
    expect(horasLargas(['18:00', '19:00', '20:00'])).toBe('6:00, 7:00 y 8:00 PM');
    expect(horasCortas(['08:00', '09:00', '10:00'])).toBe('8, 9 y 10 AM');
    expect(horasCortas(['08:30'])).toBe('8:30 AM');
    expect(horasLargas(['11:00', '12:00'])).toBe('11:00 AM y 12:00 PM');
    expect(fechaCorta('2026-12-21', HOY)).toBe('Lun 21');
  });

  it('una fecha de otro mes lleva su mes; el año, solo si es el mismo mes de otro año', () => {
    expect(fechaCorta('2027-01-04', HOY)).toBe('Lun 4 ene');
    expect(fechaCorta('2027-02-08', HOY)).toBe('Lun 8 feb');
    expect(fechaCorta('2027-12-06', HOY)).toBe('Lun 6 dic 2027');
  });

  it('el domingo siempre sale; cerrado mientras no tenga clases hoy ni guardadas para después (F3·1)', () => {
    expect(domingoCerrado({ turnos: [LUNES_TARDE] })).toBe(true);
    expect(domingoCerrado({ turnos: [{ ...LUNES_TARDE, weekday: 6 }] })).toBe(false);
    expect(domingoCerrado({ turnos: [{ ...LUNES_TARDE, weekday: 6, hoy: [], cambios: [{ desde: '2026-12-27', horas: horas(CAMI, '09:00') }] }] })).toBe(false);
  });

  it('cada coach del turno en su renglón, en el orden de su primera hora (F3·1)', () => {
    expect(gruposDelTurno([...horas(CAMI, '19:00', '20:00'), ...horas(JOSE, '18:00')])).toEqual([
      { coachId: JOSE, horas: ['18:00'] },
      { coachId: CAMI, horas: ['19:00', '20:00'] },
    ]);
  });

  it('al abrir, lo que vale en la primera fecha: un renglón por coach (F3·2)', () => {
    expect(eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES)).toEqual({
      horas: [
        { hora: '18:00', coachId: JOSE },
        { hora: '19:00', coachId: JOSE },
        { hora: '20:00', coachId: JOSE },
      ],
      filas: [JOSE],
      desde: '2026-12-21',
    });
    // Las horas de una coach que ya no está en el equipo salen libres.
    expect(eleccionEn({ ...LUNES_TARDE, hoy: horas('otra', '18:00') }, OPCIONES[0], COACHES)).toEqual({ horas: [], filas: [], desde: '2026-12-21' });
  });

  it('tocar una hora: la mía se suelta; libre o de otra coach, pasa a este renglón', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(tocarHora(e, '20:00', JOSE).horas.map((h) => h.hora)).toEqual(['18:00', '19:00']);
    const conCami = agregarFila(e, CAMI);
    expect(filasDe(conCami)).toEqual([JOSE, CAMI]);
    const pasa = tocarHora(conCami, '20:00', CAMI);
    expect(pasa.horas).toEqual([
      { hora: '18:00', coachId: JOSE },
      { hora: '19:00', coachId: JOSE },
      { hora: '20:00', coachId: CAMI },
    ]);
    // El renglón de Cami se queda aunque se le quiten sus horas (no brinca mientras la hoja está abierta).
    expect(filasDe(tocarHora(pasa, '20:00', CAMI))).toEqual([JOSE, CAMI]);
    expect(etiquetaDeLaHora(pasa, '20:00', CAMI, COACHES)).toBe('8:00, Cami');
    expect(etiquetaDeLaHora(pasa, '20:00', JOSE, COACHES)).toBe('8:00, la da Cami');
    expect(etiquetaDeLaHora(pasa, '21:00', JOSE, COACHES)).toBe('9:00, libre');
  });

  it('hasta cuatro renglones: con cuatro ya no sale «Agregar» (F3·2)', () => {
    let e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    for (const id of [CAMI, ROSS]) e = agregarFila(e, id);
    expect(estaLleno(e)).toBe(false);
    e = agregarFila(e, ANDY);
    expect(estaLleno(e)).toBe(true);
    // Agregar a una que ya está no repite su renglón.
    expect(filasDe(agregarFila(e, CAMI))).toEqual([JOSE, CAMI, ROSS, ANDY]);
  });

  it('el botón: cambia algo, guarda o quita, desde la fecha elegida', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(botonDelTurno(LUNES_TARDE, e, HOY)).toEqual({ texto: 'Cambia algo primero', apagado: true });
    // Solo pasar una hora a otra coach ya es un cambio.
    expect(botonDelTurno(LUNES_TARDE, tocarHora(agregarFila(e, CAMI), '18:00', CAMI), HOY)).toEqual({ texto: 'Guardar desde el lun 21', apagado: false });
    expect(botonDelTurno(LUNES_TARDE, tocarHora(e, '21:00', JOSE), HOY).texto).toBe('Guardar desde el lun 21');
    expect(botonDelTurno(LUNES_TARDE, { ...e, horas: [], desde: OPCIONES[2] }, HOY)).toEqual({ texto: 'Quitar este turno desde el lun 4 ene', apagado: false });
    const nuevo: TurnoHorario = { weekday: 5, turno: 'tarde', hoy: [], cambios: [], marca: 'm2' };
    expect(botonDelTurno(nuevo, eleccionEn(nuevo, OPCIONES[0], COACHES), HOY)).toEqual({ texto: 'Cambia algo primero', apagado: true });
    expect(botonDelTurno(nuevo, agregarFila(eleccionEn(nuevo, OPCIONES[0], COACHES), CAMI), HOY)).toEqual({ texto: 'Cambia algo primero', apagado: true });
  });

  it('un cambio guardado para después: vale desde su fecha, la tarjeta lo dice y guardar antes lo quita', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    expect(baseEn(conCambio, '2026-12-21')).toEqual(LUNES_TARDE.hoy);
    expect(baseEn(conCambio, '2027-01-04')).toEqual(horas(CAMI, '18:00', '19:00'));
    expect(cambioGuardado(conCambio, HOY)).toBe('Cambia el lun 28');
    expect(cambioGuardado(LUNES_TARDE, HOY)).toBeNull();
    expect(botonDelTurno(conCambio, eleccionEn(conCambio, '2026-12-21', COACHES), HOY).apagado).toBe(false);
    expect(apoyoDelTurno(conCambio, eleccionEn(conCambio, '2026-12-21', COACHES), null, HOY)).toEqual(['También se quita el cambio que ya tenías para el lun 28.']);
    expect(apoyoDelTurno(conCambio, eleccionEn(conCambio, '2026-12-28', COACHES), null, HOY)).toEqual([]);
  });

  it('un turno sin clases con un cambio guardado, desde antes: quitar ese cambio', () => {
    const t: TurnoHorario = { weekday: 0, turno: 'tarde', hoy: [], cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00') }], marca: 'm3' };
    const e = eleccionEn(t, '2026-12-21', COACHES);
    expect(botonDelTurno(t, e, HOY)).toEqual({ texto: 'Quitar el cambio del lun 28', apagado: false });
    expect(apoyoDelTurno(t, e, null, HOY)).toEqual([]);
    expect(textoListo(t, e, HOY)).toBe('Listo. El lunes sigue sin clases en la tarde.');
    const dos = { ...t, cambios: [...t.cambios, { desde: '2027-01-04', horas: horas(JOSE, '18:00') }] };
    expect(botonDelTurno(dos, e, HOY)).toEqual({ texto: 'Quitar los cambios guardados', apagado: false });
    expect(apoyoDelTurno(dos, e, null, HOY)).toEqual(['También se quitan los cambios que ya tenías para el lun 28 y el lun 4 ene.']);
  });

  it('otra fecha: sin tocar nada trae lo de esa fecha; lo ya tocado se queda', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    const e = eleccionEn(conCambio, OPCIONES[0], COACHES);
    expect(conFecha(conCambio, e, OPCIONES[1], COACHES)).toEqual({
      horas: [
        { hora: '18:00', coachId: CAMI },
        { hora: '19:00', coachId: CAMI },
      ],
      filas: [CAMI],
      desde: '2026-12-28',
    });
    const tocada = tocarHora(e, '17:00', JOSE);
    expect(conFecha(conCambio, tocada, OPCIONES[1], COACHES)).toEqual({ ...tocada, desde: '2026-12-28' });
  });

  it('lo que se queda como está (duda 6): días que ya ven, clases con alumnas y días cerrados, con fecha y hora', () => {
    const e = eleccionEn(LUNES_TARDE, '2026-12-21', COACHES);
    const apoyo = (previa: Parameters<typeof apoyoDelTurno>[2]) => apoyoDelTurno(LUNES_TARDE, e, previa, HOY);
    expect(apoyo({ diasQueSeQuedan: ['2026-12-14'], seQuedan: [], cerrados: [] })).toEqual(['El lun 14 ya lo ven las alumnas: se queda igual. Cámbialo desde Clases.']);
    expect(apoyo({ diasQueSeQuedan: [], seQuedan: [{ classId: 'a', fecha: '2026-12-21', time: '18:00' }], cerrados: [] })).toEqual([
      'La del lun 21 a las 6:00 PM ya tiene alumnas: se queda igual. Cámbiala desde Clases.',
    ]);
    expect(apoyo({ diasQueSeQuedan: [], seQuedan: [], cerrados: [] })).toEqual([]);
  });

  it('en celular, un renglón: la consecuencia que más pesa, o ninguna (bloque 10, ELECCIONES-P10)', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    const e = eleccionEn(conCambio, '2026-12-21', COACHES);
    const uno = (previa: Parameters<typeof apoyoDelTurnoEnCelular>[2]) => apoyoDelTurnoEnCelular(conCambio, e, previa, HOY);
    const QUITA = 'También se quita el cambio que ya tenías para el lun 28.';
    const VEN = 'El lun 14 ya lo ven las alumnas: se queda igual. Cámbialo desde Clases.';
    const TIENE = 'La del lun 21 a las 6:00 PM ya tiene alumnas: se queda igual. Cámbiala desde Clases.';
    const CERRADO = 'El lun 21 está cerrado: sigue cerrado y, si se vuelve a abrir, trae este horario.';
    const clase = { classId: 'a', fecha: '2026-12-21', time: '18:00' };
    expect(apoyoDelTurnoEnCelular(LUNES_TARDE, eleccionEn(LUNES_TARDE, '2026-12-21', COACHES), null, HOY)).toBeNull();
    expect(uno(null)).toBe(QUITA);
    expect(uno({ diasQueSeQuedan: [], seQuedan: [], cerrados: ['2026-12-21'] })).toBe(CERRADO);
    expect(uno({ diasQueSeQuedan: ['2026-12-14'], seQuedan: [], cerrados: ['2026-12-21'] })).toBe(VEN);
    expect(uno({ diasQueSeQuedan: ['2026-12-14'], seQuedan: [clase], cerrados: ['2026-12-21'] })).toBe(TIENE);
    expect(apoyoDelTurno(conCambio, e, { diasQueSeQuedan: ['2026-12-14'], seQuedan: [clase], cerrados: ['2026-12-21'] }, HOY)).toEqual([QUITA, VEN, TIENE, CERRADO]);
  });

  it('el «Listo» (dibujo F3·2): «El miércoles en la mañana cambia desde el 16.»', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(textoListo(LUNES_TARDE, e, HOY)).toBe('Listo. El lunes en la tarde cambia desde el 21.');
    expect(textoListo(LUNES_TARDE, { ...e, horas: [] }, HOY)).toBe('Listo. El lunes en la tarde cambia desde el 21.');
    // De otro mes, con su mes (la regla de `fechaCorta`).
    expect(textoListo(LUNES_TARDE, { ...e, desde: OPCIONES[2] }, HOY)).toBe('Listo. El lunes en la tarde cambia desde el 4 ene.');
  });

  it('las horas de la hoja: las del dibujo y las que ya tiene, en orden', () => {
    expect(opcionesDeHora('tarde', ['18:00', '18:30'])).toEqual(['17:00', '18:00', '18:30', '19:00', '20:00', '21:00']);
  });

  it('cuántos días ven las alumnas (NDIAS, p3-linea.js:132)', () => {
    const abre = { valor: 7, hasta: '2026-12-16', marca: 'd' };
    expect(apoyoDeDias(abre, 7, HOY)).toEqual(['Hoy pueden reservar hasta el miércoles 16.']);
    expect(apoyoDeDias(abre, 8, HOY)).toEqual(['Con 8 días, reservan hasta el jueves 17.']);
    expect(apoyoDeDias(abre, 6, HOY)).toEqual(['Los días que ya ven se quedan abiertos.']);
    expect(apoyoDeDias(abre, 60, HOY)).toEqual(['Con 60 días, reservan hasta el domingo 7 de febrero.']);
    expect(apoyoDeDias({ valor: 30, hasta: '2027-01-08', marca: 'd' }, 30, HOY)).toEqual(['Hoy pueden reservar hasta el viernes 8 de enero.']);
    expect(botonDeDias(abre, 7)).toEqual({ texto: 'Cambia el número primero', apagado: true });
    expect(botonDeDias(abre, 1)).toEqual({ texto: 'Dejarlo en 1 día', apagado: false });
    expect(textoListoDias(30)).toBe('Listo. Las alumnas ya ven 30 días.');
  });
});
```

- [ ] **Paso 2: correrla y ver que falla.**

```
P exec vitest run tests/ajustes-horario.test.ts
```

Esperado: FALLA. Todavía no existen `domingoCerrado`, `gruposDelTurno`, `tocarHora`, `agregarFila`, `filasDe`, `estaLleno` ni `etiquetaDeLaHora`, y `eleccionEn` aún trae `coachId`.

- [ ] **Paso 3: `src/app/panel/ajustes/horario/logica.ts`.**
  - Imports:
    - `import { MAX_COACHES_TURNO, type Turno } from '@/lib/booking/turno';`, en lugar de `import type { Turno } …`.
    - `import type { HoraDelTurno, HoraTurno, HorarioEquipo, TurnoHorario, VistaPrevia } from '@/lib/equipo/horario';`.
  - El tipo `Eleccion` queda:

```ts
/**
 * Lo elegido en la hoja del turno (F3·2): cada hora con su coach, los renglones que se ven (`filas`: las coaches del turno en
 * el orden de su primera hora, luego las que se agregaron; un renglón no se va al quitarle sus horas) y desde cuándo.
 */
export type Eleccion = { horas: HoraTurno[]; filas: string[]; desde: string };
```

  - Borra `diasVisibles`, `coachDe`, `alternarHora` y `hoyDelTurno`. En su lugar, después de `elTurno`:

```ts
/** El domingo está cerrado si no tiene clases hoy ni guardadas para después (F3·1: siempre sale, cerrado por omisión). */
export const domingoCerrado = (h: Pick<HorarioEquipo, 'turnos'>) =>
  !h.turnos.some((t) => t.weekday === 6 && (t.hoy.length > 0 || t.cambios.some((c) => c.horas.length > 0)));

const enOrden = (hs: readonly HoraTurno[]) => [...hs].sort((a, b) => a.hora.localeCompare(b.hora));
/** Las horas de una versión como las elige la hoja. */
export const aHoras = (hs: readonly HoraDelTurno[]): HoraTurno[] => enOrden(hs.map((h) => ({ hora: h.time, coachId: h.coachId })));

/** Cada coach con sus horas, en el orden de su primera hora (`c1bQuien`, c1-b.js:126). */
export function quienes(hs: readonly HoraTurno[]): { coachId: string; horas: string[] }[] {
  const out: { coachId: string; horas: string[] }[] = [];
  for (const h of enOrden(hs)) {
    const g = out.find((x) => x.coachId === h.coachId);
    if (g) g.horas.push(h.hora);
    else out.push({ coachId: h.coachId, horas: [h.hora] });
  }
  return out;
}
/** Lo mismo con las horas de un turno guardado: la tarjeta y el bloque de la semana. */
export const gruposDelTurno = (hs: readonly HoraDelTurno[]) => quienes(aHoras(hs));
```

  - Reemplaza `eleccionEn`, `mismaEleccion` y `conFecha` por:

```ts
/** Lo que la hoja trae elegido al abrir, o tras un choque: lo que vale en esa fecha (sin las horas de quien ya no está en el equipo). */
export function eleccionEn(t: TurnoHorario, desde: string, coaches: readonly CoachView[]): Eleccion {
  const horas = aHoras(baseEn(t, desde)).filter((h) => coaches.some((c) => c.id === h.coachId));
  return { horas, filas: quienes(horas).map((q) => q.coachId), desde };
}

const claveDe = (hs: readonly HoraTurno[]) => enOrden(hs).map((h) => `${h.hora}|${h.coachId}`).join();
const mismasHoras = (a: readonly HoraTurno[], b: readonly HoraTurno[]) => claveDe(a) === claveDe(b);

/** Otra fecha en «Desde cuándo»: sin tocar nada, lo que vale en esa fecha; si ya se tocó algo, lo elegido se queda. */
export function conFecha(t: TurnoHorario, e: Eleccion, desde: string, coaches: readonly CoachView[]): Eleccion {
  return mismasHoras(e.horas, eleccionEn(t, e.desde, coaches).horas) ? eleccionEn(t, desde, coaches) : { ...e, desde };
}

/** Los renglones de la hoja: los de `filas` y, por si acaso, cualquier coach con horas que no esté ahí. */
export const filasDe = (e: Eleccion) => [...new Set([...e.filas, ...quienes(e.horas).map((q) => q.coachId)])];
/** Con cuatro renglones ya no sale «Agregar» (`lleno`, c1-b.js). */
export const estaLleno = (e: Eleccion) => filasDe(e).length >= MAX_COACHES_TURNO;
export const quienDa = (e: Eleccion, hora: string) => e.horas.find((h) => h.hora === hora)?.coachId ?? null;

/** Tocar una hora en el renglón de una coach: si ya es suya, se suelta; si está libre o la da otra, pasa a ella. */
export function tocarHora(e: Eleccion, hora: string, coachId: string): Eleccion {
  const otras = e.horas.filter((h) => h.hora !== hora);
  return { ...e, horas: quienDa(e, hora) === coachId ? otras : enOrden([...otras, { hora, coachId }]) };
}
/** «Agregar a Cami»: su renglón, vacío, al final. */
export const agregarFila = (e: Eleccion, coachId: string): Eleccion => (filasDe(e).includes(coachId) ? e : { ...e, filas: [...filasDe(e), coachId] });

/** Lo que dice el lector de una hora en el renglón de una coach: «8:00, Cami», «8:00, la da José» o «8:00, libre». */
export function etiquetaDeLaHora(e: Eleccion, hora: string, coachId: string, coaches: readonly CoachView[]): string {
  const quien = quienDa(e, hora);
  if (quien === coachId) return `${etiquetaHora(hora)}, ${nombreDeCoach(coaches, coachId)}`;
  if (quien) return `${etiquetaHora(hora)}, la da ${nombreDeCoach(coaches, quien)}`;
  return `${etiquetaHora(hora)}, libre`;
}
```

  - Reemplaza `hayCambio` y `botonDelTurno` por:

```ts
/** ¿Guardar cambiaría algo? La regla de «Así ya está el horario desde esa fecha.» de `guardarHorario` (2b). */
export function hayCambio(t: TurnoHorario, e: Eleccion): boolean {
  if (cambiosQueSeQuitan(t, e.desde).length > 0) return true;
  return !mismasHoras(aHoras(baseEn(t, e.desde)), e.horas);
}

/** El botón principal de la hoja (c1-b.js:198). */
export function botonDelTurno(t: TurnoHorario, e: Eleccion, hoy: string): Boton {
  const fecha = enFrase(e.desde, hoy);
  if (soloQuitaCambios(t, e)) {
    const quitan = cambiosQueSeQuitan(t, e.desde);
    return { texto: quitan.length === 1 ? `Quitar el cambio del ${enFrase(quitan[0].desde, hoy)}` : 'Quitar los cambios guardados', apagado: false };
  }
  if (!hayCambio(t, e)) return CAMBIA_ALGO;
  if (e.horas.length === 0) return { texto: `Quitar este turno desde el ${fecha}`, apagado: false };
  return { texto: `Guardar desde el ${fecha}`, apagado: false };
}
```

  - Reemplaza `textoListo` por:

```ts
/** El «Listo» al guardar un turno (c1-b.js:203): «Listo. El miércoles en la mañana cambia desde el 16.» De otro mes, «el 4 ene». */
export function textoListo(t: TurnoHorario, e: Eleccion, hoy: string): string {
  const dia = DIAS[t.weekday].toLowerCase();
  if (t.hoy.length === 0 && soloQuitaCambios(t, e)) return `Listo. El ${dia} sigue sin clases ${EN_EL_TURNO[t.turno]}.`;
  return `Listo. El ${dia} ${EN_EL_TURNO[t.turno]} cambia desde el ${fechaCorta(e.desde, hoy).replace(/^\S+ /, '')}.`;
}
```

  - En el comentario de `apoyoDelTurnoEnCelular`, cambia «(entonces va «Hoy: José · …» bajo el título)» por «(entonces no va ninguno)».
  - No cambia nada más de `logica.ts`: `horasLargas`, `horasCortas`, `fechaCorta`, `baseEn`, `cambiosQueSeQuitan`, `opcionesDeHora`, `soloQuitaCambios`, `cambioGuardado`, `apoyoDelTurno`, `apoyoDelTurnoEnCelular` y lo de los días se quedan igual.

- [ ] **Paso 4: correr la prueba de la lógica.**

```
P exec vitest run tests/ajustes-horario.test.ts
```

Esperado: PASA. `tsc` todavía falla en `hoja-turno.tsx` y en `vista-horario.tsx`; eso lo arreglan los pasos 5 y 6.

- [ ] **Paso 5: la hoja del turno.** Reemplaza `src/app/panel/ajustes/horario/hoja-turno.tsx` entero por:

```tsx
'use client';

import { Calendar, Plus, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useState } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { CoachView } from '@/lib/alumna/horario';
import { SON_CUATRO } from '@/lib/booking/turno';
import type { TurnoHorario } from '@/lib/equipo/horario';
import { brinco, conDetalle, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';
import { guardarHorarioAction, vistaPreviaHorarioAction } from '../actions';
import {
  CAMBIA_ALGO,
  DIAS,
  EN_EL_TURNO,
  agregarFila,
  apoyoDelTurno,
  apoyoDelTurnoEnCelular,
  botonDelTurno,
  conFecha,
  eleccionEn,
  estaLleno,
  etiquetaDeLaHora,
  etiquetaHora,
  fechaCorta,
  filasDe,
  opcionesDeHora,
  quienDa,
  textoListo,
  tocarHora,
  type Eleccion,
} from './logica';

// 8 menos de aire hacia lo suyo: la etiqueta queda más cerca de lo que nombra (.b1-h .d-et, p1-linea.css:18).
const ETIQUETA = `${EYEBROW_CLASS} -mb-2 text-center`;

/** Lo más que el botón espera la vista previa. Después se deja guardar, pero la lectura sigue: si llega, la hoja dice qué se queda igual. */
const TOPE_PREVIA = 5_000;

type Props = {
  turno: TurnoHorario;
  /** Las tres fechas que las alumnas aún no ven (`HorarioEquipo.fechas`, de `fechasSinVer`). */
  opciones: string[];
  coaches: CoachView[];
  /** Hoy en Cancún: una fecha de otro mes lleva su mes. */
  hoy: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Alguien lo cambió mientras: lo de ahora (`actual` del servidor). */
  alChocar: (actual: TurnoHorario) => void;
};

/**
 * La hoja de un turno (crítica 1, F3·2; `c1bTurno`, c1-b.js:180-203): «Quién y a qué horas», un renglón por coach con sus
 * horas (hasta cuatro, `MAX_COACHES_TURNO`), «Agregar» y «Desde cuándo», con la vista previa de la 2b (duda 6). Sin «Hoy: …»
 * bajo el título. Guardar ya pide reconstruir la web (`guardarHorarioAction` pasa por `conLaWeb`). Sin «Deshacer».
 */
export function HojaTurno({ turno: deLaPagina, opciones, coaches, hoy, open, onOpenChange, alChocar }: Props) {
  // Mientras guarda y al cerrarse, el turno de antes: si no, al llegar lo nuevo el botón cambiaría de letra en la bajada.
  const [congelado, setCongelado] = useState<TurnoHorario | null>(null);
  const turno = congelado ?? deLaPagina;
  const quieta = useReducedMotion();
  const idDesde = useId();
  const [eleccion, setEleccion] = useState<Eleccion>(() => eleccionEn(turno, opciones[0], coaches));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Tras «Alguien cambió esto…», nada que guardar hasta que se toque algo: el error tapa los renglones de apoyo, y un segundo
  // toque quitaría sin decirlo el cambio que la otra persona guardó para después.
  const [trasChoque, setTrasChoque] = useState(false);
  const boton = trasChoque ? CAMBIA_ALGO : botonDelTurno(turno, eleccion, hoy);
  const entrada = { weekday: turno.weekday, turno: turno.turno, desde: eleccion.desde, horas: eleccion.horas };
  // La vista previa solo cuando hay algo que guardar; una respuesta vieja no pisa la de ahora (`useLectura`).
  const clave = boton.apagado ? null : JSON.stringify(entrada);
  const previa = useLectura(clave, () => vistaPreviaHorarioAction(entrada));
  // Ya se esperó bastante la vista previa de esta clave; con otra, se empieza a contar otra vez.
  const [vencida, setVencida] = useState(false);
  useEffect(() => {
    if (clave === null) return;
    const tope = setTimeout(() => setVencida(true), TOPE_PREVIA);
    return () => {
      clearTimeout(tope);
      setVencida(false);
    };
  }, [clave]);
  // Se guarda ya sabiendo qué se queda como está. Si la lectura falla sin decir por qué, se deja guardar.
  const leyendo = previa?.tipo === 'cargando' && !vencida;
  const datos = previa?.tipo === 'lista' ? previa.datos : null;
  // Lo que impide guardar: el encime con las clases ya creadas (`choque`) o un error de la entrada que dice qué pasó.
  const impide = datos?.choque ?? (previa?.tipo === 'error' && conDetalle(previa.mensaje) ? previa.mensaje : null);
  // En celular, un renglón de apoyo como máximo (D-64 y D-66): la consecuencia que más pesa; con error, el error solo. En
  // tableta y computadora, todas. `null` antes de saberlo: como celular (`HojaD33`).
  const enCelular = useVentana() !== true;
  const apoyo = enCelular ? [apoyoDelTurnoEnCelular(turno, eleccion, datos, hoy)].filter((t) => t !== null) : apoyoDelTurno(turno, eleccion, datos, hoy);
  const fallo = error ?? impide;
  const filas = filasDe(eleccion);
  const lleno = estaLleno(eleccion);
  const porAgregar = coaches.filter((c) => !filas.includes(c.id));
  // «Son cuatro…» solo si no hay otro renglón que decir (un renglón de apoyo como máximo; c1-b.js, `tope`).
  const tope = lleno && !fallo && apoyo.length === 0;
  const horas = opcionesDeHora(
    turno.turno,
    eleccion.horas.map((h) => h.hora),
  );
  const cambiar = (e: Eleccion) => {
    setEleccion(e);
    setError(null);
    setTrasChoque(false);
  };

  async function guardar() {
    setGuardando(true);
    setCongelado(turno);
    setError(null);
    const r = await intentar(() => guardarHorarioAction({ ...entrada, marca: turno.marca }));
    setGuardando(false);
    const nuevo = loNuevo<TurnoHorario>(r);
    if (nuevo) {
      // «Alguien cambió esto mientras lo veías.»: la pantalla y la hoja con lo de ahora, en la misma fecha.
      alChocar(nuevo);
      setEleccion(eleccionEn(nuevo, eleccion.desde, coaches));
      setTrasChoque(true);
    }
    if (!r || !r.ok) {
      setCongelado(null);
      setError(textoDeFallo(r));
      return;
    }
    onOpenChange(false);
    avisarListo(textoListo(turno, eleccion, hoy));
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra: la respuesta, al llegar, cerraría otra hoja abierta después.
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      // Con ✕ y sin «No, dejarlo así»: la hoja solo sale, no se pierde nada guardado (D-69). Mientras guarda, sin ✕.
      sinSalida={!guardando}
      icono={<Calendar />}
      titulo={`${DIAS[turno.weekday]} ${EN_EL_TURNO[turno.turno]}`}
      // 520 desde 600 (`.b3-hh`, tableta.css:11; D-66). En celular, sin el ícono de arriba y el título de 21
      // (`b1hoja(…, cl ? '' : 'cal', …)`, c1-b.js:200; `.d-hoja.c1b-hh>h2{font-size:21px}`, c1-b.css:90).
      className="ventana:w-[min(32.5rem,calc(100vw-2.5rem))] max-ventana:[&_[data-icono]]:hidden max-ventana:[&_h2]:text-[1.3125rem]"
      apoyo={apoyo.map((t) => (
        <Pie key={t} icono={<Calendar />}>
          {t}
        </Pie>
      ))}
      error={fallo}
      botones={
        <BotonesHoja
          principal={
            <Button onClick={guardar} disabled={boton.apagado || leyendo || !!impide} loading={guardando}>
              {guardando ? 'Guardando…' : boton.texto}
            </Button>
          }
        />
      }
    >
      <div className="flex flex-col gap-3.5">
        <h3 className={ETIQUETA}>Quién y a qué horas</h3>
        {/* Un renglón por coach (`.c1b-rs`, c1-b.css:64): la coach a la izquierda y sus horas (`.c1b-r`, :65). */}
        <div className="flex flex-col gap-2.5">
          {filas.map((id) => {
            const c = coaches.find((x) => x.id === id);
            if (!c) return null;
            return (
              <div key={id} role="group" aria-label={`Las horas de ${c.short}`} className="grid grid-cols-[3.875rem_minmax(0,1fr)] items-center gap-2">
                {/* `.c1b-r-q` (:66-68): foto de 36 y el nombre de 13 en un renglón. */}
                <span className="flex min-w-0 flex-col items-center gap-0.5">
                  <Avatar name={c.name} src={c.photo} className="size-9" />
                  <span className="text-[0.8125rem] leading-[1.2] whitespace-nowrap">{c.short}</span>
                </span>
                {/* `.c1b-hs` (:69): cinco por renglón, 4 entre ellas. */}
                <span className="grid grid-cols-5 gap-1">
                  {horas.map((h) => {
                    const quien = quienDa(eleccion, h);
                    const mia = quien === id;
                    return (
                      <motion.button
                        key={h}
                        type="button"
                        aria-pressed={mia}
                        aria-label={etiquetaDeLaHora(eleccion, h, id, coaches)}
                        onClick={() => cambiar(tocarHora(eleccion, h, id))}
                        {...brinco(quieta, mia)}
                        // `.c1b-h` (:70-76): en tarjeta; la suya en carbón; la de otra coach sin fondo, con línea y en gris.
                        className={cn(
                          'flex min-h-11 items-center justify-center rounded-full bg-surface shadow-card outline-none [transition:background-color_.25s,color_.25s,scale_.16s] focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.94]',
                          mia && 'bg-ink text-background shadow-none',
                          !mia && quien !== null && 'bg-transparent text-muted-ink shadow-[inset_0_0_0_1px_var(--line)]',
                        )}
                      >
                        <b className="text-[0.9375rem] leading-[1.1] font-medium tabular-nums">{etiquetaHora(h)}</b>
                      </motion.button>
                    );
                  })}
                </span>
              </div>
            );
          })}
          {!lleno && porAgregar.length > 0 && (
            // «Agregar» y las coaches que faltan (`.c1b-ag`, :79-85): foto de 38 con su «+» de 18.
            <div className="flex min-h-11 flex-wrap items-center justify-center gap-2.5">
              <span className="text-sm font-medium text-muted-ink">Agregar</span>
              {porAgregar.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Agregar a ${c.short}`}
                  onClick={() => cambiar(agregarFila(eleccion, c.id))}
                  className="relative grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ink motion-safe:transition-[scale] motion-safe:duration-[160ms] motion-safe:active:scale-[.94]"
                >
                  <Avatar name={c.name} src={c.photo} className="size-[2.375rem]" />
                  <i aria-hidden className="absolute -right-px -bottom-px grid size-[1.125rem] place-items-center rounded-full bg-surface shadow-[0_0_0_1px_var(--line)]">
                    <Plus className="size-3 text-hi" strokeWidth={2.2} />
                  </i>
                </button>
              ))}
            </div>
          )}
          {tope && <Pie icono={<Users />}>{SON_CUATRO}</Pie>}
        </div>

        <h3 id={idDesde} className={ETIQUETA}>
          Desde cuándo
        </h3>
        <Pista
          options={opciones.map((f) => ({ value: f, label: fechaCorta(f, hoy) }))}
          value={eleccion.desde}
          onChange={(desde) => cambiar(conFecha(turno, eleccion, desde, coaches))}
          labelledBy={idDesde}
          // A lo ancho de la hoja en todos los anchos (`.b1-seg.c1b-fs{align-self:stretch}`, c1-b.css).
          className={cn('self-stretch', PISTA_A_LO_ANCHO)}
        />
      </div>
    </HojaD33>
  );
}
```

- [ ] **Paso 6: la semana.** Reemplaza `src/app/panel/ajustes/horario/vista-horario.tsx` entero por:

```tsx
'use client';

import { Globe, Lock, Pencil, Plus, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState, type CSSProperties } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Button } from '@/components/ui/button';
import type { CoachView } from '@/lib/alumna/horario';
import { weekdayOf } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import { CURVA_UI } from '@/lib/curva';
import type { HorarioEquipo, TurnoHorario } from '@/lib/equipo/horario';
import { brinco } from '@/lib/panel/ajustes-comun';
import { SITE_HOST } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { HojaDias } from './hoja-dias';
import { HojaTurno } from './hoja-turno';
import {
  DIAS,
  DIAS_CORTOS,
  EN_EL_TURNO,
  NOMBRE_TURNO,
  cambioGuardado,
  clasesDelDia,
  clasesTexto,
  diasTexto,
  domingoCerrado,
  elTurno,
  gruposDelTurno,
  horasCortas,
  horasLargas,
} from './logica';

const TURNOS: readonly Turno[] = ['manana', 'tarde'];
/** Los siete días, siempre (crítica 1, F3·1: el domingo sale aunque esté cerrado). */
const SIETE = [0, 1, 2, 3, 4, 5, 6];
const DOMINGO = 6;
/** El turno con el que entra cada parte (`.rise`). */
const orden = (n: number) => ({ '--i': n }) as CSSProperties;

/**
 * Lo que llegó con «Alguien cambió esto mientras lo veías.»: vale mientras la página siga trayendo la misma lectura (`de`).
 * Se compara la lectura y no la marca: si al final el turno vuelve a quedar como al abrir, la marca es otra vez la de antes.
 */
type Choque<T> = { de: HorarioEquipo; actual: T };

export function VistaHorario({ horario, hoy }: { horario: HorarioEquipo; hoy: string }) {
  const quieta = useReducedMotion();
  const [diaCel, setDiaCel] = useState(() => weekdayOf(hoy));
  // «Abrir los domingos» (F3·1, `dom: abre`, c1-b.js:146-150): el domingo sale con sus turnos vacíos; se guarda al darle su
  // primer turno. Sin horas, al recargar vuelve a salir cerrado.
  const [domingoAbierto, setDomingoAbierto] = useState(false);
  const cerrado = domingoCerrado(horario) && !domingoAbierto;
  const [choques, setChoques] = useState<Record<string, Choque<TurnoHorario>>>({});
  const [choqueDias, setChoqueDias] = useState<Choque<HorarioEquipo['abreDias']> | null>(null);
  // La hoja abierta: `vez` cambia en cada apertura y la hoja nace de nuevo (sin lo de la vez anterior).
  const [hoja, setHoja] = useState<{ weekday: number; turno: Turno; vez: number } | null>(null);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [vezDias, setVezDias] = useState(0);
  const [diasAbierta, setDiasAbierta] = useState(false);

  /** El turno como se ve: el de la página o, si alguien lo cambió mientras y la página aún no lo trae, lo de ahora. */
  const turno = (weekday: number, t: Turno): TurnoHorario => {
    const c = choques[`${weekday}-${t}`];
    return c && c.de === horario ? c.actual : elTurno(horario, weekday, t);
  };
  const abreDias = choqueDias && choqueDias.de === horario ? choqueDias.actual : horario.abreDias;
  const opciones = (weekday: number) => horario.fechas.find((f) => f.weekday === weekday)?.opciones ?? [];
  const abrir = (weekday: number, t: Turno) => {
    setHoja({ weekday, turno: t, vez: (hoja?.vez ?? 0) + 1 });
    setHojaAbierta(true);
  };
  const alChocar = (actual: TurnoHorario) =>
    setChoques((c) => ({ ...c, [`${actual.weekday}-${actual.turno}`]: { de: horario, actual } }));
  const abrirDomingos = () => {
    setDomingoAbierto(true);
    setDiaCel(DOMINGO);
  };
  const estaCerrado = (d: number) => d === DOMINGO && cerrado;
  const clasesDe = (d: number) => clasesDelDia(horario, d);

  return (
    <>
      {/* La entrada va en el de afuera, que siempre está: en una parte que se esconde por el ancho, cambiar de ancho la repetiría. */}
      <div className="rise" style={orden(1)}>
        {/* Celular y tableta: los siete días arriba (`.c1b-dias`, c1-b.css:26-28) y los dos turnos del elegido. */}
        <section aria-label="El horario por día" className="@container flex flex-col gap-4 lg:hidden">
          <div role="group" aria-label="Días de la semana" className="grid grid-cols-7 gap-[5px]">
            {SIETE.map((d) => {
              const on = d === diaCel;
              const cer = estaCerrado(d);
              return (
                <motion.button
                  key={d}
                  type="button"
                  data-dia={d}
                  aria-pressed={on}
                  aria-label={`${DIAS[d]}, ${cer ? 'cerrado' : clasesTexto(clasesDe(d))}`}
                  onClick={() => setDiaCel(d)}
                  {...brinco(quieta, on)}
                  className={cn(
                    'flex h-16 flex-col items-center justify-center gap-[3px] rounded-full bg-surface shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2',
                    on && 'bg-ink text-background shadow-none',
                  )}
                >
                  <span className={cn('text-xs leading-none font-semibold tracking-[.06em]', on ? 'text-background' : 'text-muted-ink')}>{DIAS_CORTOS[d].toUpperCase()}</span>
                  {cer ? (
                    // El candado de 18 en tierra; elegido, del color del texto (`.c1b-dias button svg.i`, :27-28).
                    <Lock aria-hidden className={cn('size-[1.125rem]', on ? 'text-background' : 'text-hi')} strokeWidth={1.8} />
                  ) : (
                    <b className="font-heading text-lg leading-none font-normal">{clasesDe(d)}</b>
                  )}
                </motion.button>
              );
            })}
          </div>
          <h2 className={cn(EYEBROW_CLASS, 'mt-1')}>
            {DIAS[diaCel]}
            {estaCerrado(diaCel) ? null : ` · ${clasesDe(diaCel) > 0 ? clasesTexto(clasesDe(diaCel)) : 'Sin clases'}`}
          </h2>
          {estaCerrado(diaCel) ? (
            // El domingo cerrado en celular (`.d-tj.c1b-cerj` y `.c1b-cer`, c1-b.css:43-47).
            <section aria-label="Domingo" className="flex flex-col items-center gap-2 rounded-card bg-surface px-5 pt-7 pb-6 text-center shadow-card">
              <Lock aria-hidden className="size-5 text-hi" strokeWidth={1.8} />
              <b className="text-base font-medium">Cerrado</b>
              <Button variant="secondary" className="mt-2" onClick={abrirDomingos}>
                Abrir los domingos
              </Button>
            </section>
          ) : (
            // Los dos turnos (`.c1b-tus`, :29-30): uno debajo del otro; en tableta, lado a lado; arriba, sin estirarse.
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[36rem]:grid-cols-2">
              {TURNOS.map((t) => (
                <TarjetaTurno key={`${diaCel}-${t}`} t={turno(diaCel, t)} coaches={horario.coaches} hoy={hoy} onAbrir={() => abrir(diaCel, t)} />
              ))}
            </div>
          )}
        </section>

        {/*
          Computadora: la semana completa en siete columnas (`.c1b-sem`, c1-b.css:48-62); el domingo cerrado, angosto, de 92.
          A 1024, de cuatro por renglón (`.p13-a1024 .c1b-sem`, :54): el contenido ahí no llega a 56rem y a 1280 sí (la semana
          de Clases ya cabe en siete a 1024 con 47.25rem, así que mide entre 756 y 896; a 1280, 256 más).
        */}
        <section aria-label="La semana" className="@container/semana hidden lg:block">
          <div
            className={cn(
              'grid grid-cols-4',
              cerrado ? 'gap-3 @min-[56rem]/semana:grid-cols-[repeat(6,minmax(0,1fr))_5.75rem]' : 'gap-2.5 @min-[56rem]/semana:grid-cols-7',
            )}
          >
            {SIETE.map((d) =>
              estaCerrado(d) ? (
                // `.c1b-dcer` (:50-53 y 119): sin fondo, con línea; «Cerrado» y «Abrir» al centro.
                <section key={d} aria-labelledby={`dia-${d}`} className="flex flex-col gap-2.5 rounded-[1.5rem] px-1.5 pt-4 pb-3 shadow-[inset_0_0_0_1px_var(--line)]">
                  <h3 id={`dia-${d}`} className="text-center font-heading text-[1.0625rem] leading-[1.2] font-normal">
                    {DIAS[d]}
                  </h3>
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                    <Lock aria-hidden className="size-5 text-hi" strokeWidth={1.8} />
                    <b className="text-sm font-medium">Cerrado</b>
                    {/* `.c1b-lg` (:20-23): liga de 44 de alto; al pasar el ratón, en tierra; al apretar, .96. */}
                    <button
                      type="button"
                      aria-label="Abrir los domingos"
                      onClick={abrirDomingos}
                      className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium text-ink outline-none transition-[color,scale] duration-200 ease-ui hover:text-hi focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.96]"
                    >
                      Abrir
                    </button>
                  </div>
                </section>
              ) : (
                <section
                  key={d}
                  aria-labelledby={`dia-${d}`}
                  // Con el domingo abierto, el día se aprieta (`.c1b-sem:not(.cer) .d-tj.b3-dia{padding:16px 8px 8px}`, :62).
                  className={cn('flex flex-col gap-2.5 rounded-card bg-surface shadow-card', cerrado ? 'px-3 pt-4 pb-3' : 'px-2 pt-4 pb-2')}
                >
                  <h3 id={`dia-${d}`} className="px-1 font-heading text-[1.1875rem] leading-[1.2] font-normal">
                    {DIAS[d]}
                  </h3>
                  {TURNOS.map((t) => (
                    <BloqueTurno
                      key={t}
                      t={turno(d, t)}
                      coaches={horario.coaches}
                      hoy={hoy}
                      onAbrir={() => abrir(d, t)}
                      // `.c1b-sem:not(.cer) .b3-bl{padding:12px 8px}` (:61); con el domingo cerrado, a 1280, 10 a los lados (:118).
                      relleno={cerrado ? 'p-3 @min-[56rem]/semana:px-2.5' : 'px-2 py-3'}
                    />
                  ))}
                </section>
              ),
            )}
          </div>
        </section>
      </div>

      <button
        type="button"
        onClick={() => {
          setVezDias((v) => v + 1);
          setDiasAbierta(true);
        }}
        className={cn(TOCAR, 'rise flex w-full items-center gap-3 rounded-card bg-surface px-5 py-3.5 text-left shadow-card lg:px-6')}
        style={orden(2)}
      >
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
          <User className="size-5" strokeWidth={1.8} />
        </span>
        <span className="flex-1 text-base leading-[1.3] font-medium text-balance">Las alumnas ven {diasTexto(abreDias.valor)}</span>
        <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />
      </button>

      <p className="rise flex items-center justify-center gap-2 text-center text-sm leading-[1.35] text-muted-ink" style={orden(3)}>
        <Globe aria-hidden className="size-[1.125rem] shrink-0 text-hi" strokeWidth={1.8} />
        También es el horario que sale en {SITE_HOST}
      </p>

      {hoja && (
        <HojaTurno
          key={hoja.vez}
          turno={turno(hoja.weekday, hoja.turno)}
          opciones={opciones(hoja.weekday)}
          coaches={horario.coaches}
          hoy={hoy}
          open={hojaAbierta}
          onOpenChange={setHojaAbierta}
          alChocar={alChocar}
        />
      )}
      {vezDias > 0 && (
        <HojaDias
          key={vezDias}
          abreDias={abreDias}
          hoy={hoy}
          open={diasAbierta}
          onOpenChange={setDiasAbierta}
          alChocar={(actual) => setChoqueDias({ de: horario, actual })}
        />
      )}
    </>
  );
}

/** La línea «Cambia el lun 28» (duda nueva: cambios guardados para después): entra al aparecer (`.c1b-cam`, c1-b.css:31). */
function Cambio({ texto }: { texto: string }) {
  const quieta = useReducedMotion();
  return (
    <motion.span
      initial={quieta ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: CURVA_UI }}
      className="text-[0.8125rem] leading-[1.3] font-medium text-balance text-hi"
    >
      {texto}
    </motion.span>
  );
}

/** Lo que se toca: se hunde y cambia de color. Una sola lista de propiedades: dos `transition-…` se pisan y gana una. */
const TOCAR =
  'outline-none transition-[scale,background-color,border-color,color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.98] motion-reduce:transition-none';

type Grupo = { coach: CoachView | undefined; horas: string[] };
const gruposDe = (coaches: readonly CoachView[], t: TurnoHorario): Grupo[] =>
  gruposDelTurno(t.hoy).map((g) => ({ coach: coaches.find((c) => c.id === g.coachId), horas: g.horas }));
/** «Cambiar el lunes en la tarde: José, 6:00 PM; Andy, 7:00 y 8:00 PM. Cambia el lun 28» */
const etiquetaDelTurno = (t: TurnoHorario, grupos: Grupo[], cambio: string | null) =>
  `Cambiar el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}: ${grupos.map((g) => `${g.coach?.short ?? 'sin coach'}, ${horasLargas(g.horas)}`).join('; ')}${cambio ? `. ${cambio}` : ''}`;

/** La tarjeta de un turno en celular: con una coach, la de hoy; con dos o más, un renglón por coach (`c1bTarjeta`, c1-b.js:131-137). */
function TarjetaTurno({ t, coaches, hoy, onAbrir }: { t: TurnoHorario; coaches: CoachView[]; hoy: string; onAbrir: () => void }) {
  const cambio = cambioGuardado(t, hoy);
  if (t.hoy.length === 0) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={`Agregar clases el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}`}
        className={cn(TOCAR, 'flex min-h-[4.5rem] w-full flex-col items-center justify-center gap-1 rounded-card border-[1.5px] border-dashed border-line-2 px-4 text-[0.9375rem] font-medium text-muted-ink')}
      >
        <span className="flex items-center gap-2">
          <Plus aria-hidden className="size-5" strokeWidth={1.8} />
          Sin clases {EN_EL_TURNO[t.turno]} · Agregar
        </span>
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const grupos = gruposDe(coaches, t);
  if (grupos.length > 1) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={etiquetaDelTurno(t, grupos, cambio)}
        // `.d-tj.c1b-tu` (c1-b.css:35-41): arriba el turno y el lápiz; un renglón de 44 por coach.
        className={cn(TOCAR, 'flex w-full flex-col items-stretch gap-2 rounded-card bg-surface px-5 pt-[1.125rem] pb-4 text-left shadow-card')}
      >
        <span className="flex items-center justify-between">
          <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
          <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />
        </span>
        {grupos.map((g) => (
          <span key={g.coach?.id ?? g.horas[0]} className="flex min-h-11 items-center gap-3">
            <Avatar name={g.coach?.name ?? '?'} src={g.coach?.photo} className="size-10 shrink-0" />
            <b className="min-w-0 flex-1 font-heading text-[1.1875rem] leading-[1.2] font-normal">{g.coach?.short ?? 'sin coach'}</b>
            <span className="text-[0.9375rem] whitespace-nowrap text-muted-ink">{horasCortas(g.horas)}</span>
          </span>
        ))}
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const [{ coach, horas }] = grupos;
  return (
    <button
      type="button"
      data-turno={`${t.weekday}-${t.turno}`}
      onClick={onAbrir}
      aria-label={etiquetaDelTurno(t, grupos, cambio)}
      className={cn(TOCAR, 'flex w-full items-center gap-4 rounded-card bg-surface p-5 text-left leading-[1.4] shadow-card')}
    >
      {/* La foto de 60×80 con radio 16; sin foto, la inicial en serif de 26 (.d-ft.gr, libre-d.css:10-12). */}
      <Avatar name={coach?.name ?? '?'} src={coach?.photo} className="h-20 w-15 rounded-[1rem] font-heading text-[1.625rem] font-normal" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        <b className="font-heading text-2xl leading-[1.15] font-normal">{coach?.short ?? 'sin coach'}</b>
        {/* Sin lugar (letra grande en un celular chico): primero se va el lápiz; si aún no caben, las horas bajan de renglón. */}
        <span className="text-[0.9375rem] text-balance whitespace-nowrap text-muted-ink @max-[20rem]:whitespace-normal">{horasLargas(horas)}</span>
        {cambio && <Cambio texto={cambio} />}
      </span>
      <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink @max-[20rem]:hidden" strokeWidth={1.8} />
    </button>
  );
}

/** Un turno en la tarjeta de su día, en computadora (`c1bBloque`, c1-b.js:139-144; .b3-bl, p3-linea.css:91-97). */
function BloqueTurno({ t, coaches, hoy, onAbrir, relleno }: { t: TurnoHorario; coaches: CoachView[]; hoy: string; onAbrir: () => void; relleno: string }) {
  const cambio = cambioGuardado(t, hoy);
  const comun = cn(TOCAR, 'flex min-h-[7.625rem] w-full flex-col items-start gap-[3px] rounded-[1rem] text-left leading-[1.4]', relleno);
  if (t.hoy.length === 0) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={`Agregar clases el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}`}
        className={cn(comun, 'border-[1.5px] border-dashed border-line-2 text-muted-ink hover:border-hi hover:text-hi')}
      >
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        <Plus aria-hidden className="mt-1 size-5" strokeWidth={1.8} />
        <span className="text-[0.8125rem] font-medium">Agregar</span>
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const grupos = gruposDe(coaches, t);
  if (grupos.length > 1) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={etiquetaDelTurno(t, grupos, cambio)}
        // `.b3-bl.c1b-bl{gap:8px}` y `.c1b-bl-r` (c1-b.css:55-60); a 1280, 6 entre foto y nombre y la foto de 26 (:91-92).
        className={cn(comun, 'gap-2 bg-background hover:bg-arena')}
      >
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        {grupos.map((g) => (
          <span key={g.coach?.id ?? g.horas[0]} className="flex max-w-full min-w-0 items-center gap-2 @min-[56rem]/semana:gap-1.5">
            <Avatar name={g.coach?.name ?? '?'} src={g.coach?.photo} className="m-0 size-[1.875rem] shrink-0 bg-arena text-[0.8125rem] @min-[56rem]/semana:size-[1.625rem]" />
            <span className="flex min-w-0 flex-col leading-[1.25]">
              <b className="text-sm whitespace-nowrap">{g.coach?.short ?? 'sin coach'}</b>
              <em className="text-[0.8125rem] whitespace-nowrap text-muted-ink not-italic">{horasCortas(g.horas)}</em>
            </span>
          </span>
        ))}
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const [{ coach, horas }] = grupos;
  return (
    <button
      type="button"
      data-turno={`${t.weekday}-${t.turno}`}
      onClick={onAbrir}
      aria-label={etiquetaDelTurno(t, grupos, cambio)}
      className={cn(comun, 'bg-background hover:bg-arena')}
    >
      <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
      <Avatar name={coach?.name ?? '?'} src={coach?.photo} className="mt-1 mb-0.5 size-9 bg-arena" />
      <b className="text-[0.9375rem] font-semibold">{coach?.short ?? 'sin coach'}</b>
      <span className="text-[0.8125rem] whitespace-nowrap text-muted-ink">{horasCortas(horas)}</span>
      {cambio && <Cambio texto={cambio} />}
    </button>
  );
}
```

  Notas para quien programa:
  - Con una sola coach por turno, la tarjeta y el bloque se quedan como hoy: el dibujo no los cambia (`L.length === 1`). Desaparece «Elige quién la da»: con la entrada nueva no hay turno con horas y sin coach. Si una coach dejó el equipo, en el lector sale «sin coach».
  - El umbral de 56rem (896 px) sale de esta cuenta:
    - A 1024, la semana de Clases ya cabe en siete columnas desde 47.25rem. Entonces el contenido a 1024 mide al menos 756 px y, según el dibujo, menos de 896.
    - A 1280, el contenido mide 256 px más.
    - Si la CI enseña cuatro columnas a 1280 o siete a 1024, se cambia este número y nada más.
  - `abrirDomingos` hace lo del dibujo: el domingo se abre con sus turnos vacíos y la hoja sale al tocar uno. La spec, en cambio, dice que «Abrir los domingos» abre la hoja del turno de ese día. Es la pregunta 1 al usuario. Si elige la spec, se agrega `abrir(DOMINGO, 'manana')` al final de `abrirDomingos`.

- [ ] **Paso 7: las pruebas del navegador que cambian.** No se corren aquí: corren en la CI.
  - En `tests/e2e/ajustes-horario.spec.ts`:
    - El renglón 67 queda así:

```ts
/** El primer renglón de la hoja (la primera coach del turno) y una hora en él, por su hora: «6:00, Cami», «6:00, libre»… */
const lasHoras = (hoja: Locator) => hoja.getByRole('group', { name: /^Las horas de / }).first();
const laHora = (grupo: Locator, hora: string) => grupo.getByRole('button', { name: new RegExp(`^${hora}, `) });
```

    - Cada `lasHoras(X).getByRole('button', { name: hora, exact: true })` pasa a `laHora(lasHoras(X), hora)`:

```
perl -pi -e "s/lasHoras\((\w+)\)\.getByRole\('button', \{ name: hora, exact: true \}\)/laHora(lasHoras(\$1), hora)/g" tests/e2e/ajustes-horario.spec.ts
```

      Para comprobarlo, `grep -n "name: hora, exact" tests/e2e/ajustes-horario.spec.ts` no debe dar nada.
    - En «por turnos, con la coach y las horas de cada día»:
      - la lista de días de computadora suma `'Domingo'`;
      - en celular, `toHaveCount(7)`;
      - dentro del `if (esPc(page))`, al final, agrega `await expect(page.getByRole('button', { name: 'Abrir los domingos' })).toBeVisible();`;
      - en celular va la misma línea después de tocar `[data-dia="6"]`.
    - En «la hoja de un turno…»:
      - cambia `await expect(hoja.getByRole('radiogroup', { name: '¿Quién da la clase?' })).toBeVisible();` por `await expect(hoja.getByRole('heading', { name: 'Quién y a qué horas' })).toBeVisible();`;
      - borra el bloque «Las flechas mueven la coach elegida» (renglones 104-108) y pon en su lugar:

```ts
    // «Agregar a …» suma el renglón de otra coach (F3·2).
    const otra = hoja.getByRole('button', { name: /^Agregar a / }).first();
    const nombre = ((await otra.getAttribute('aria-label')) ?? '').replace(/^Agregar a /, '');
    await otra.click();
    await expect(hoja.getByRole('group', { name: `Las horas de ${nombre}` })).toBeVisible();
```

    - «un turno sin clases: primero la coach» cambia de nombre a «un turno sin clases: se agrega una coach y sus horas». Su cuerpo, hasta el comentario de la ✕, queda así:

```ts
    const hoja = await abrirTurno(page, 5, 'tarde');
    await expect(hoja.getByText(/^Hoy/)).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await hoja.getByRole('button', { name: /^Agregar a / }).first().click();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await lasHoras(hoja).getByRole('button').first().click();
    await expect(hoja.getByRole('button', { name: /^Guardar desde el / })).toBeEnabled();
```

    - El «Listo» (renglón 138) queda `await expect(page.getByText(/^Listo\. El lunes en la tarde cambia desde el .+\.$/)).toBeVisible();`. `fecha` se sigue usando en el botón y en «Cambia el …».
  - En `tests/e2e/capturas-ajustes-horario.spec.ts`:
    - En el renglón 48 (la foto «se queda»), en lugar del `radiogroup '¿Quién da la clase?'`:

```ts
    await hoja.getByRole('button', { name: /^Agregar a / }).first().click();
    await hoja.getByRole('group', { name: /^Las horas de / }).last().getByRole('button', { name: /, la da / }).first().click();
```

    - En los renglones 57 y 85, `hoja.getByRole('group', { name: 'A qué horas' })` pasa a `hoja.getByRole('group', { name: /^Las horas de / }).first()`.
    - El renglón 87 queda `await expect(page.getByText(/^Listo\. El lunes en la tarde cambia desde el /)).toBeVisible();`.
  - Las fotos de la Red del horario cambian a propósito y van en la lista de la Red de esta rama como cambios esperados. Son seis: «horario», «horario-hoja», «horario-hoja-nuevo», «horario-hoja-se-queda», «horario-hoja-error» y «horario-listo».

- [ ] **Paso 8: correr lo tocado.**

```
P exec tsc --noEmit
P exec vitest run tests/ajustes-horario.test.ts
P lint
```

Esperado: todo en verde.

- [ ] **Paso 9: commit.**

```
git add src/app/panel/ajustes/horario/logica.ts src/app/panel/ajustes/horario/hoja-turno.tsx src/app/panel/ajustes/horario/vista-horario.tsx tests/ajustes-horario.test.ts tests/e2e/ajustes-horario.spec.ts tests/e2e/capturas-ajustes-horario.spec.ts
git commit -m "Ajustes, horario: siete días con el domingo cerrado y la hoja «Quién y a qué horas» (crítica 1, F3)"
git log --format=%B -1 | grep -ci claude
```

Esperado del último: `0`.

---

### Tarea B3: F2 servidor, «Todos los lunes» y su «Deshacer»

Modelo: Opus, esfuerzo high (sesiones, candados y el horario; spec §5 y §12).

**Cómo sabe «Deshacer» qué regresar, y por qué es seguro.**
- `agregarAlHorario` devuelve `deshacer`, un vale con lo que escribió:
  - el día y el turno (`weekday`, `turno`), la hora (`time`) y desde cuándo (`desde`);
  - `version`: la versión que creó en `desde`, o `null` si ya había una ahí y solo le sumó la hora;
  - `slots`: los renglones de esa hora que sumó, uno por versión tocada;
  - `extra`: la clase extra de la fecha elegida, si la creó;
  - `marca`: la marca del turno ya con la hora, la misma `marca` de `turnoHorario` que usa Ajustes.
- La pantalla lo guarda en el «Deshacer» del aviso «Listo» y lo manda tal cual. `deshacerAgregarAlHorario` toma los mismos candados que guardar el horario y lo revisa contra la base antes de tocar nada:
  1. Si ya no existe ningún renglón del vale: «Eso ya se deshizo.».
  2. Si la marca del turno no es la del vale: «Alguien cambió esto mientras lo veías.». Así el turno está exactamente como lo dejó «agregar», sin cambios de Ajustes ni de otro «agregar».
  3. Cada renglón del vale debe ser de ese turno, a esa hora y de una versión con `desde` igual o posterior. Debe haber uno por cada versión desde `desde`, y la primera debe empezar justo en `desde`.
  4. Con `version`, esa versión, quitándole la hora, debe ser igual a la de antes.
  5. La extra, si la hay, debe existir.
  - Si no se cumple algo de 3 a 5, el error es el de la regla 2.
- Con todo revisado, el efecto es siempre el mismo: quitar esa hora de ese turno desde `desde`, como si nunca se hubiera agregado.
- **Por qué es seguro:**
  - Un vale inventado o viejo no hace nada más.
  - Pide los mismos permisos que agregar (`puedeAbrir` y `horario.editar`), y quien los tiene ya podría quitar esa hora desde Ajustes.
  - Todo va en una transacción: o se deshace entero o no cambia nada.
- Las clases que nacieron del agregado (las de esos renglones y la extra) se quitan con la regla de `deshacerClaseExtra`. Si alguna tiene una reserva, en cualquier estado, o alguien en su lista de espera, no se deshace nada y sale el error de hoy. Después se vuelve a aplicar el turno con la lógica de guardar el horario (`aplicarTurno`).
- **Con estas clases me salgo de la letra de la spec.** La spec solo dice que se quite la clase de la fecha tocada; el plan también borra las de esa hora en las fechas siguientes. Si solo se aplicara de nuevo el horario, esas clases quedarían como «canceladas por el horario» en la semana de Clases. Es la pregunta 6.

**Archivos:**
- Modificar: `src/lib/booking/clase-extra.ts`. Exporta tres textos; `abrirClase` y `deshacerClaseExtra` se parten en piezas que no cambian lo que hacen.
- Crear: `src/lib/booking/horario-agregar.ts`
- Crear: `src/lib/equipo/agregar-horario.ts`
- Modificar: `src/app/panel/clases/actions.ts`. Agrega tres acciones; la línea A también toca este archivo, así que solo se agregan renglones.
- Crear: `tests/equipo-horario-agregar.test.ts`
- Modificar: `tests/pg/horario-critica.pg.test.ts` (lo crea B1), `tests/equipo-acciones-ajustes.test.ts`

Antes de empezar, corre `git log --oneline -3 -- src/lib/booking/clase-extra.ts src/app/panel/clases/actions.ts`. Si la línea A ya cambió `abrirClase` o `deshacerClaseExtra`, sus cambios se quedan dentro de las piezas nuevas de abajo: el cuerpo es el mismo, solo partido.

- [ ] **Paso 1: la prueba que falla.** Crear `tests/equipo-horario-agregar.test.ts`:

```ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, count, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, classSession, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { YA_SE_DESHIZO } from '@/lib/booking/abrir-dias';
import { YA_RESERVADA, alguienAbrio } from '@/lib/booking/clase-extra';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { YA_CAMBIA } from '@/lib/booking/horario-agregar';
import { grantPackage } from '@/lib/booking/packages';
import { studioTime } from '@/lib/booking/time';
import { abrirClaseEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { agregarAlHorarioEquipo, choquesAgregarAlHorarioEquipo, deshacerAgregarAlHorarioEquipo } from '@/lib/equipo/agregar-horario';
import { SON_CUATRO, guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, de, semanaDePrueba, version, type Semana } from './helpers/horario';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const mensajes: string[] = [];
const atrapa = async <T>(p: Promise<T>) => {
  try {
    return await p;
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3);
});

/*
 * «Todos los lunes» (crítica 1, F2; spec §5). Hoy es el lunes 7 a las 10:00: las alumnas ven hasta el 14 y las clases están
 * armadas hasta el 21 (`semanaDePrueba`). El lunes en la tarde es de José a las 6, 7 y 8 PM.
 */
let db: Db;
let s: Semana;
let gerencia: Equipo;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
});

const agregar = (date: string, time: string, coachId: string, e = gerencia) => atrapa(agregarAlHorarioEquipo(db, e, { date, time, coachId }, LUNES));
const deshacer = (vale: Parameters<typeof deshacerAgregarAlHorarioEquipo>[2]) => atrapa(deshacerAgregarAlHorarioEquipo(db, gerencia, vale, LUNES));
const lunesTarde = async () => (await leerHorario(db, gerencia, LUNES, { storage })).turnos.find((t) => t.weekday === 0 && t.turno === 'tarde')!;
/** Las clases en pie de esa fecha y hora. */
const aLas = (fecha: string, time: string) =>
  db.select().from(classSession).where(and(eq(classSession.localDate, fecha), eq(classSession.startsAt, at(fecha, time)), eq(classSession.status, 'programada')));
const versiones = async () => (await db.select({ n: count() }).from(scheduleVersion))[0].n;
const horas = (hs: { time: string; coachId: string }[]) => hs.map((h) => `${h.time} ${h.coachId}`);

describe('«Todos los lunes» desde la semana (F2)', () => {
  it('pide abrir clases y editar el horario', async () => {
    const sinHorario = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'clases.abrir'] });
    const sinAbrir = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'horario.editar'] });
    await expect(agregar('2026-12-14', '21:00', s.andy, sinHorario)).rejects.toThrow(SIN_PERMISO);
    await expect(agregar('2026-12-14', '21:00', s.andy, sinAbrir)).rejects.toThrow(SIN_PERMISO);
    await expect(choquesAgregarAlHorarioEquipo(db, sinHorario, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES)).rejects.toThrow(SIN_PERMISO);
  });

  it('un lunes que ya ven (el 14): clase extra ese día y el horario la suma desde el 21; el 21 ya tiene su clase', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r).toMatchObject({ desde: '2026-12-21', choques: [] });
    const [extra] = await aLas('2026-12-14', '21:00');
    expect(extra).toMatchObject({ id: r.classId, extra: true, coachId: s.andy, durationMinutes: 50 });
    const [del21] = await aLas('2026-12-21', '21:00');
    expect(del21).toMatchObject({ extra: false, coachId: s.andy, durationMinutes: 50 });
    expect(r.deshacer).toMatchObject({ weekday: 0, turno: 'tarde', time: '21:00', desde: '2026-12-21', extra: extra.id });
    expect(r.deshacer.slots).toHaveLength(1);
    expect(del21.slotId).toBe(r.deshacer.slots[0]);
    const t = await lunesTarde();
    expect(horas(t.hoy)).toEqual([`18:00 ${s.jose}`, `19:00 ${s.jose}`, `20:00 ${s.jose}`]);
    expect(t.cambios.map((c) => [c.desde, horas(c.horas)])).toEqual([
      ['2026-12-21', [`18:00 ${s.jose}`, `19:00 ${s.jose}`, `20:00 ${s.jose}`, `21:00 ${s.andy}`]],
    ]);
    expect(r.deshacer.marca).toBe(t.marca);
    const [bitacora] = await db.select().from(auditLog).where(eq(auditLog.action, 'horario.agregar'));
    expect(bitacora.summary).toBe('Agregó al horario los lunes a las 9:00 PM con Andy desde el lun 21 dic');
  });

  it('un lunes que aún no ven (el 21): sin extra, la clase la crea el horario', async () => {
    const r = await agregar('2026-12-21', '21:00', s.andy);
    expect(r.desde).toBe('2026-12-21');
    expect(r.deshacer.extra).toBeNull();
    const [del21] = await aLas('2026-12-21', '21:00');
    expect(del21).toMatchObject({ id: r.classId, extra: false });
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
  });

  it('un cambio ya programado para después se queda y también recibe la hora', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['18:00', '19:00'], coachId: s.ross });
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r.deshacer.slots).toHaveLength(2);
    const t = await lunesTarde();
    expect(t.cambios.map((c) => [c.desde, horas(c.horas)])).toEqual([
      ['2026-12-21', [`18:00 ${s.jose}`, `19:00 ${s.jose}`, `20:00 ${s.jose}`, `21:00 ${s.andy}`]],
      ['2026-12-28', [`18:00 ${s.ross}`, `19:00 ${s.ross}`, `21:00 ${s.andy}`]],
    ]);
  });

  it('si la hora se encima en un cambio de más adelante, no guarda nada', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['20:30'], coachId: s.ross });
    const antes = await versiones();
    await expect(agregar('2026-12-14', '21:00', s.andy)).rejects.toMatchObject({ message: YA_CAMBIA });
    expect(await versiones()).toBe(antes);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
  });

  it('una quinta coach en el turno: «Son cuatro…» y no guarda nada', async () => {
    const [vero] = await db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 7 }).returning({ id: teamMember.id });
    const v = await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['18:00'], coachId: s.jose });
    await db.insert(scheduleSlot).values([
      { versionId: v, weekday: 0, startTime: '19:00', coachId: s.ross, durationMinutes: 50 },
      { versionId: v, weekday: 0, startTime: '20:00', coachId: s.studio.coachId, durationMinutes: 50 },
      { versionId: v, weekday: 0, startTime: '21:00', coachId: s.andy, durationMinutes: 50 },
    ]);
    await expect(agregar('2026-12-14', '17:00', vero.id)).rejects.toMatchObject({ message: SON_CUATRO });
    expect(await aLas('2026-12-14', '17:00')).toEqual([]);
  });

  it('choques: los lunes ya armados con una clase a esa hora se quedan como están; la vista previa lo dice antes', async () => {
    // Armado hasta el 28 (hoy sigue siendo el 7): el 21 y el 28 ya existen y las alumnas aún no los ven.
    await generateSessionsIfDue(db, at('2026-12-14', '10:00'));
    await abrirClaseEquipo(db, gerencia, { date: '2026-12-28', time: '21:00', coachId: s.ross }, LUNES);
    const previa = await choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES);
    expect(previa).toEqual({ desde: '2026-12-21', choques: ['2026-12-28'], impide: null });
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r.choques).toEqual(['2026-12-28']);
    // La del 28 es la que ya estaba, con Ross: no se encima otra.
    expect((await aLas('2026-12-28', '21:00')).map((c) => c.coachId)).toEqual([s.ross]);
    expect((await aLas('2026-12-21', '21:00')).map((c) => c.coachId)).toEqual([s.andy]);
  });

  it('choques en dos fechas', async () => {
    await generateSessionsIfDue(db, at('2026-12-14', '10:00'));
    for (const date of ['2026-12-21', '2026-12-28']) await abrirClaseEquipo(db, gerencia, { date, time: '21:00', coachId: s.ross }, LUNES);
    expect((await choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES)).choques).toEqual(['2026-12-21', '2026-12-28']);
    expect((await agregar('2026-12-14', '21:00', s.andy)).choques).toEqual(['2026-12-21', '2026-12-28']);
  });

  it('si en un lunes ya armado quedaría encimada, la vista previa lo dice y no se guarda', async () => {
    // Una extra de 4:00 a 5:30 PM el 21: la de las 5:00 PM se encimaría.
    await abrirClaseEquipo(db, gerencia, { date: '2026-12-21', time: '16:00', coachId: s.ross, durationMinutes: 90 }, LUNES);
    const previa = await choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '17:00', coachId: s.andy }, LUNES);
    expect(previa.impide).toMatch(/^El lun 21 dic quedarían encimadas la clase de las 4:00 PM y la de las 5:00 PM\./);
    await expect(agregar('2026-12-14', '17:00', s.andy)).rejects.toMatchObject({ message: previa.impide });
    expect(await aLas('2026-12-14', '17:00')).toEqual([]);
  });

  it('la misma hora dos veces: la segunda lee «Alguien acaba de agregar…»', async () => {
    await agregar('2026-12-14', '21:00', s.andy);
    await expect(agregar('2026-12-14', '21:00', s.andy)).rejects.toMatchObject({ message: alguienAbrio('21:00'), field: 'time' });
  });
});

describe('su «Deshacer»', () => {
  it('regresa el horario como estaba y quita las clases que nacieron de él', async () => {
    const antes = await lunesTarde();
    const nVersiones = await versiones();
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(await deshacer(r.deshacer)).toEqual({ desde: '2026-12-21' });
    const despues = await lunesTarde();
    expect(despues.marca).toBe(antes.marca);
    expect(await versiones()).toBe(nVersiones);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
    // Ninguna cancelada a esa hora: se borran, como la extra de «Solo esta semana».
    expect(await db.select().from(classSession).where(eq(classSession.startsAt, at('2026-12-21', '21:00')))).toEqual([]);
    // Las otras del 21 siguen con un renglón del horario.
    const del21 = await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-21'));
    expect(del21.filter((c) => studioTime(c.startsAt) >= '18:00').every((c) => c.slotId !== null)).toBe(true);
    const [bitacora] = await db.select().from(auditLog).where(eq(auditLog.action, 'horario.agregar_deshacer'));
    expect(bitacora.summary).toBe('Deshizo la clase de los lunes a las 9:00 PM desde el lun 21 dic');
  });

  it('con un cambio ya programado después, también se lo quita a ese cambio y lo deja como estaba', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['18:00', '19:00'], coachId: s.ross });
    const antes = (await lunesTarde()).marca;
    const r = await agregar('2026-12-14', '21:00', s.andy);
    await deshacer(r.deshacer);
    expect((await lunesTarde()).marca).toBe(antes);
  });

  it('si alguien ya reservó una de esas clases, no deshace nada', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, LUNES);
    await reservarPorAlumna(db, gerencia, { studentId: ana, classId: (await claseEn(db, '2026-12-21', '21:00')).id }, LUNES);
    const marca = (await lunesTarde()).marca;
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: YA_RESERVADA });
    expect((await lunesTarde()).marca).toBe(marca);
    expect(await aLas('2026-12-14', '21:00')).toHaveLength(1);
  });

  it('si Ajustes cambió el turno mientras tanto: «Alguien cambió esto mientras lo veías.»', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const t = await lunesTarde();
    await guardarHorario(db, gerencia, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: de(s.ross, ['18:00']), marca: t.marca }, LUNES);
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
  });

  it('un vale cambiado no hace nada; dos veces, «Eso ya se deshizo.»', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    await expect(deshacer({ ...r.deshacer, time: '20:00' })).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    await expect(deshacer({ ...r.deshacer, desde: '2026-12-28' })).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    await deshacer(r.deshacer);
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: YA_SE_DESHIZO });
  });
});
```

- [ ] **Paso 2: correrla y ver que falla.**

```
P exec vitest run tests/equipo-horario-agregar.test.ts
```

Esperado: FALLA, porque aún no existen `@/lib/booking/horario-agregar` ni `@/lib/equipo/agregar-horario`, y `YA_RESERVADA` no se exporta.

- [ ] **Paso 3: `src/lib/booking/clase-extra.ts`, en piezas.** El comportamiento de `abrirClase` y de `deshacerClaseExtra` no cambia: sus pruebas (`tests/equipo-abrir-clase.test.ts`, `tests/equipo-cuadro-abrir.test.ts`, `tests/pg/panel-ajustes.pg.test.ts`) siguen igual.
  - Imports: `import type { Db, DbOrTx, Tx } from '@/db';` se queda. Agrega `inArray` al import de `drizzle-orm`: `import { and, eq, inArray, isNull } from 'drizzle-orm';`.
  - Los tres textos pasan a exportarse:

```ts
export const ES_DEL_HORARIO = 'Esa clase es del horario de siempre: no se puede deshacer. Si hace falta, cancélala.';
export const YA_RESERVADA = 'Alguien ya la reservó: ya no se puede deshacer. Si hace falta, cancélala.';
export const YA_EN_ESPERA = 'Alguien ya se anotó en su lista de espera: ya no se puede deshacer. Si hace falta, cancélala.';
```

  - Reemplaza la función `abrirClase` entera (con su comentario se queda el mismo) por:

```ts
/** Lo que pide abrir una clase extra. */
export type EntradaAbrir = { date: string; time: string; coachId: string; durationMinutes?: number };

/**
 * Lo que se revisa sin la base: la fecha, la hora en punto de 6:00 AM a 9:00 PM (D-50), la duración que se pida (30 a 120) y
 * que la hora no haya pasado. Devuelve el inicio.
 */
export function revisarAbrir(input: EntradaAbrir, now: Date): Date {
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  if (!esHoraParaAbrir(input.time)) throw new UserFacingError(FUERA_DE_HORA, 'time');
  const pedida = input.durationMinutes;
  if (pedida !== undefined && (!Number.isInteger(pedida) || pedida < DURACION_MIN || pedida > DURACION_MAX)) {
    throw new UserFacingError(`La clase dura de ${DURACION_MIN} a ${DURACION_MAX} minutos.`, 'durationMinutes');
  }
  const inicio = studioInstant(input.date, input.time);
  if (inicio.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
  return inicio;
}

/** La coach que la da: una ficha de instructora que sigue en el equipo (como «Cambiar la coach de un día»). */
export async function coachQueDa(db: DbOrTx, coachId: string): Promise<{ id: string; name: string }> {
  const [coach] = isUuid(coachId)
    ? await db
        .select({ id: teamMember.id, name: teamMember.name, kind: teamMember.kind })
        .from(teamMember)
        .where(and(eq(teamMember.id, coachId), isNull(teamMember.removedAt)))
        // `for share`: si alguien la está quitando del equipo, se espera y ya no se encuentra (caso 8 de Fable de la 2b).
        .for('share')
    : [];
  if (!coach) throw new UserFacingError('No encontramos a esa coach.');
  if (coach.kind !== 'instructora') throw new UserFacingError(`${coachShortName(coach.name)} no da clases: elige a una coach.`);
  return { id: coach.id, name: coach.name };
}

/**
 * Que la clase quepa: hay un solo salón, así que basta con que no se encime con otra en pie (también si es de la misma
 * coach). Si con la duración del cuadro (`comun`) la hora estaba libre, lo que choca es la duración más larga que se pidió y
 * no alguien que acaba de agregar (revisión de la 6b).
 */
export async function revisarQueCabe(db: DbOrTx, inicio: Date, duracion: number, comun: number, time: string): Promise<void> {
  if (!(await seEncima(db, inicio, new Date(inicio.getTime() + duracion * MIN)))) return;
  const conLaDelCuadro = duracion <= comun || (await seEncima(db, inicio, new Date(inicio.getTime() + comun * MIN)));
  throw conLaDelCuadro ? new UserFacingError(alguienAbrio(time), 'time') : new UserFacingError(YA_HAY_OTRA, 'durationMinutes');
}

/**
 * Abre la clase extra dentro de una transacción (lo de `abrirClase`, sin la bitácora). Toma el candado del día; quien ya lo
 * tiene (`agregarAlHorario`, con `bloquearFechas`) lo pide otra vez sin que cambie nada.
 */
export async function abrirClaseEnTx(tx: Tx, actor: StudioActor, input: EntradaAbrir, now: Date): Promise<ClassRow> {
  const inicio = revisarAbrir(input, now);
  await candadoDelDia(tx, input.date);
  const hasta = await armadoHasta(tx);
  if (hasta === null || input.date > hasta) throw new UserFacingError(aunSinClases(hasta));
  // Solo una hora que aún se puede reservar (como los huecos de la semana y el cuadro de abrir).
  const rules = await getBookingRules(tx);
  if (reservaCerrada(inicio, now, rules)) throw new UserFacingError(yaNoSeReserva(rules));
  // La del cuadro (`cuadroAbrirClase` tacha con ella); sin una pedida, la de la clase.
  const comun = (await loadEstudio(tx, now)).minutos;
  const duracion = input.durationMinutes ?? comun;
  const coach = await coachQueDa(tx, input.coachId);
  // Dos personas que agregan a la misma hora con la coach del turno leen «Alguien acaba de agregar…» (spec del panel, 6.2).
  await revisarQueCabe(tx, inicio, duracion, comun, input.time);
  // El aviso a la coach queda pendiente (lo manda el reloj a los 5 minutos de `createdAt`, decisión 16), salvo que la
  // abra ella misma: entonces ya lo sabe y se marca como avisada.
  const quien = actorId(actor);
  const laAbreSuCoach = quien !== null && quien === (await cuentaDeCoach(tx, coach.id));
  const [cls] = await tx
    .insert(classSession)
    .values({ localDate: input.date, startsAt: inicio, durationMinutes: duracion, coachId: coach.id, extra: true, createdAt: now, avisoCoachAt: laAbreSuCoach ? now : null })
    .returning();
  return cls;
}

/**
 * Abre una clase `extra` en ese día y hora, con esa coach. La hora: en punto, de 6:00 AM a 9:00 PM (D-50; el horario de
 * atención no cuenta), que aún se pueda reservar (`cierraMinutos`) y que no se encime con otra clase en pie; la coach,
 * instructora. La duración, la más común del horario (`loadEstudio`) o la que se mande (30 a 120). Solo hasta el último día
 * armado (`armadoHasta`). Si las alumnas ya ven ese día, se reserva desde ese momento. A la
 * coach no se le avisa aquí: el reloj le avisa a los 5 minutos (`avisarExtras`); si quien abre es la cuenta de esa misma
 * coach, `aviso_coach_at` ya sale puesto. `alGuardar` corre al final, en la misma transacción y con la clase ya creada:
 * ahí el panel escribe la bitácora. Si falla, no se abre.
 */
export async function abrirClase(
  db: Db,
  actor: StudioActor,
  input: EntradaAbrir,
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ classId: string }> {
  assertStudio(actor, 'No encontramos ese día.');
  revisarAbrir(input, now);
  try {
    return await inBookingTx(db, async (tx) => {
      const cls = await abrirClaseEnTx(tx, actor, input, now);
      await alGuardar?.(tx, cls);
      return { classId: cls.id };
    });
  } catch (err) {
    // Otra cosa creó una clase a esa misma hora a la vez (otra persona, el reloj, el horario): el índice de una por hora la frena.
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(alguienAbrio(input.time), 'time');
    throw err;
  }
}
```

  (El comentario de `abrirClase` que ya estaba queda encima de la nueva `abrirClase`; arriba de las piezas no se repite.)
  - Reemplaza la función `deshacerClaseExtra` entera, con su comentario, por:

```ts
/**
 * Que nadie cuente con esas clases: ninguna reserva, en ningún estado (una cancelada también deja historia en el paquete), ni
 * nadie en su lista de espera. Si no, «Alguien ya la reservó…» o «Alguien ya se anotó…». Quien llama ya las bloqueó.
 */
export async function sinAlumnas(tx: Tx, classIds: string[]): Promise<void> {
  if (classIds.length === 0) return;
  const [reserva] = await tx.select({ id: booking.id }).from(booking).where(inArray(booking.classId, classIds)).limit(1);
  if (reserva) throw new UserFacingError(YA_RESERVADA);
  const [espera] = await tx.select({ id: waitlistEntry.id }).from(waitlistEntry).where(inArray(waitlistEntry.classId, classIds)).limit(1);
  if (espera) throw new UserFacingError(YA_EN_ESPERA);
}

/**
 * Borra una clase en pie que aún no empieza y sin alumnas (quien llama ya revisó `sinAlumnas` y la tiene bloqueada). Si la
 * coach ya recibió «Te toca una clase nueva», se le dice que se quitó (con liga al día: la clase ya no existe). Antes se
 * cierran los avisos viejos de esa clase (llevan a una clase que ya no estará). Si su aviso seguía pendiente, no se entera de
 * nada (decisión 16).
 */
export async function quitarClaseEnTx(tx: Tx, actor: StudioActor, cls: ClassRow, now: Date): Promise<void> {
  if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
  if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
  if (cls.avisoCoachAt !== null) {
    await closeNotifications(tx, cls.id);
    await avisarCoach(tx, { tipo: 'quitada', cls }, actorId(actor));
  }
  await tx.delete(classSession).where(eq(classSession.id, cls.id));
}

/**
 * «Deshacer» una clase extra: la borra si aún no empieza y si nadie la ha reservado (ninguna reserva, en ningún estado:
 * una cancelada también deja historia en el paquete) ni se ha anotado en su lista de espera. Si no, se cancela como
 * cualquier otra. Con la clase bloqueada, una reserva a la vez espera y, al soltarse, ya no la encuentra; el reloj también
 * (`avisarExtras`): o ya le avisó a la coach (y aquí le llega «Se quitó la clase extra…») o al soltarse ya no la encuentra
 * (y no le llega nada). `alGuardar` corre al final, en la misma transacción, con la clase como estaba: ahí el panel escribe
 * la bitácora.
 */
export async function deshacerClaseExtra(
  db: Db,
  actor: StudioActor,
  input: { classId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<void> {
  assertStudio(actor, 'No encontramos esa clase.');
  await inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (!cls.extra) throw new UserFacingError(ES_DEL_HORARIO);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    await sinAlumnas(tx, [cls.id]);
    await quitarClaseEnTx(tx, actor, cls, now);
    await alGuardar?.(tx, cls);
  });
}
```

  El orden de las revisiones de `deshacerClaseExtra` sigue igual: extra, cancelada, empezó, reserva y espera.

- [ ] **Paso 4: correr las pruebas de abrir de siempre (no deben cambiar).**

```
P exec vitest run tests/equipo-abrir-clase.test.ts tests/equipo-cuadro-abrir.test.ts tests/equipo-semana.test.ts
```

Esperado: PASA.

- [ ] **Paso 5: crear `src/lib/booking/horario-agregar.ts`.**

```ts
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { classSession, scheduleSlot, scheduleVersion } from '@/db/schema';
import { MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { loadEstudio } from '@/lib/alumna/estudio';
import { duracionDe, revisarOtroTurno, turnoHorario, versionesDe, type HoraDelTurno, type VersionDelTurno } from '@/lib/equipo/horario';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { minutesOf } from '@/lib/settings/hours';
import { YA_SE_DESHIZO, candadoDeDias } from './abrir-dias';
import { UNA_POR_HORA } from './class-move';
import { abrirClaseEnTx, alguienAbrio, armadoHasta, aunSinClases, coachQueDa, quitarClaseEnTx, revisarAbrir, revisarQueCabe, sinAlumnas } from './clase-extra';
import { actorId, assertStudio, inBookingTx, pgConstraint, type StudioActor } from './core';
import { veLaAlumna } from './dias-abiertos';
import { aplicarTurno, bloquearFechas, fechasCreadasDesde, fechasPorAplicar, loQueVen, planDelDia, revisarDesde, type HoraNueva, type LoQueVen } from './horario-cambio';
import { addDays, studioInstant, weekdayOf } from './time';
import { MAX_COACHES_TURNO, SON_CUATRO, turnoDe, type Turno } from './turno';

/*
 * «Todos los lunes» al agregar una clase desde Clases (crítica 1, F2; spec 2026-12-15 §5). La hora, con su coach, entra al
 * horario de siempre de ese día y turno desde la primera fecha de ese día que las alumnas aún no ven, en la versión vigente
 * y en cada versión posterior, sin borrar ningún cambio ya programado. La fecha elegida, si ya la ven, lleva una clase extra
 * (`abrirClaseEnTx`); si es la fecha «desde», la clase la crea el horario al aplicarse (`aplicarTurno`). Candados: los de
 * guardar el horario (`luma:horario`, `candadoDeDias` y `bloquearFechas`, que también toma el día de la extra) y, para la
 * extra, el de su día (ya tomado). Lo usa el panel por `src/lib/equipo/agregar-horario.ts`.
 */

/** Si la hora se encima en alguna versión de ese turno, no se guarda nada (aprobado con la spec el 2026-12-15). */
export const YA_CAMBIA = 'Ese turno ya cambia más adelante: agrégala desde Ajustes.';

export type EntradaAgregar = { date: string; time: string; coachId: string; durationMinutes?: number };

/**
 * El vale de «Deshacer»: lo que escribió `agregarAlHorario`. `version`: la que creó en `desde` (`null`: ya había una ahí y
 * solo le sumó la hora). `slots`: los renglones de esa hora, uno por versión tocada. `extra`: la clase extra de la fecha
 * elegida. `marca`: la del turno ya con la hora (la de `turnoHorario`). `deshacerAgregarAlHorario` lo revisa contra la base.
 */
export type DeshacerAgregar = { weekday: number; turno: Turno; time: string; desde: string; version: string | null; slots: string[]; extra: string | null; marca: string };

/** `classId`: la clase de la fecha elegida (`null` si ese turno está cerrado ese día). `choques`: las fechas que se quedan como están. */
export type Agregado = { desde: string; classId: string | null; choques: string[]; deshacer: DeshacerAgregar };

/** Lo que la hoja dice antes de guardar: las fechas que se quedan como están y, si lo hay, el encime que no deja guardar. */
export type ChoquesAgregar = { desde: string; choques: string[]; impide: string | null };

/** Lo que recibe la bitácora del panel. */
export type HechoAgregar = { weekday: number; turno: Turno; time: string; desde: string; coach: { id: string; name: string } };

/** La primera fecha de ese día de la semana, contando desde `date`, que las alumnas aún no ven (la regla de `revisarDesde`). */
export function primeraSinVer(date: string, ven: LoQueVen): string {
  let f = date;
  // Termina: lo que ven llega a hoy + `abreDias` (60 a lo más) y los días abiertos antes son pocos.
  while (veLaAlumna(f, ven.today, ven.rules, ven.abiertos)) f = addDays(f, 7);
  return f;
}

type Plan = {
  weekday: number;
  turno: Turno;
  desde: string;
  /** La versión que vale en `desde` (`null`: ese turno nunca tuvo horario) y las de después, que también reciben la hora. */
  vigente: VersionDelTurno | null;
  posteriores: VersionDelTurno[];
  durationMinutes: number;
  coach: { id: string; name: string };
  /** Las fechas ya creadas desde `desde` que las alumnas aún no ven: a esas se les aplica el horario. */
  porAplicar: string[];
};

/** Las horas que valen en `fecha` (una de `desde` en adelante), antes de sumar la nueva. */
const horasEn = (p: Plan, fecha: string): HoraDelTurno[] => [...(p.vigente ? [p.vigente] : []), ...p.posteriores].filter((v) => v.desde <= fecha).at(-1)?.horas ?? [];

/**
 * Lo que se revisa antes de escribir (lo mismo para la vista previa y para guardar). La duración: la que se pida, la del
 * turno vigente o la más común. Si la fecha elegida ya no tiene esa hora libre, «Alguien acaba de agregar…». Si en alguna
 * versión la hora se encima, `YA_CAMBIA`; si alguna quedaría con una quinta coach, `SON_CUATRO`; si se encima con el otro
 * turno, lo dice `revisarOtroTurno`.
 */
async function planAgregar(db: DbOrTx, input: EntradaAgregar, now: Date, ven: LoQueVen): Promise<Plan> {
  const inicio = revisarAbrir(input, now);
  const hasta = await armadoHasta(db);
  if (hasta === null || input.date > hasta) throw new UserFacingError(aunSinClases(hasta));
  const weekday = weekdayOf(input.date);
  const turno = turnoDe(input.time);
  const desde = primeraSinVer(input.date, ven);
  revisarDesde(desde, ven);
  const versiones = await versionesDe(db, { weekday, turno });
  const vigente = versiones.filter((v) => v.desde <= desde).at(-1) ?? null;
  const posteriores = versiones.filter((v) => v.desde > desde);
  const comun = (await loadEstudio(db, now)).minutos;
  const durationMinutes = input.durationMinutes ?? duracionDe(vigente?.horas ?? []) ?? comun;
  const coach = await coachQueDa(db, input.coachId);
  await revisarQueCabe(db, inicio, durationMinutes, comun, input.time);
  const [ini, fin] = [minutesOf(input.time), minutesOf(input.time) + durationMinutes];
  for (const horas of [vigente?.horas ?? [], ...posteriores.map((v) => v.horas)]) {
    if (horas.some((h) => minutesOf(h.time) < fin && ini < minutesOf(h.time) + h.durationMinutes)) throw new UserFacingError(YA_CAMBIA);
    if (new Set([...horas.map((h) => h.coachId), coach.id]).size > MAX_COACHES_TURNO) throw new UserFacingError(SON_CUATRO);
  }
  await revisarOtroTurno(db, weekday, turno, desde, [input.time], durationMinutes);
  return { weekday, turno, desde, vigente, posteriores, durationMinutes, coach, porAplicar: await fechasPorAplicar(db, desde, ven) };
}

/**
 * De esas fechas, las que ya tienen algo a esa hora que ocupa su lugar: una clase en pie o una cancelada a mano (lo hecho a
 * mano no se toca y ocupa su hora, como en `compararTurno`). Las canceladas por un horario anterior no cuentan.
 */
async function conClaseAEsaHora(db: DbOrTx, fechas: string[], time: string): Promise<string[]> {
  if (fechas.length === 0) return [];
  const rows = await db
    .select({ localDate: classSession.localDate, status: classSession.status, cancelOrigen: classSession.cancelOrigen })
    .from(classSession)
    .where(inArray(classSession.startsAt, fechas.map((f) => studioInstant(f, time))));
  return [...new Set(rows.filter((c) => !(c.status === 'cancelada' && c.cancelOrigen === 'horario')).map((c) => c.localDate))].sort();
}

const choquesDe = (p: Plan, date: string, ocupadas: string[]) => p.porAplicar.filter((f) => f !== date && ocupadas.includes(f));

/** La clase en pie de esa fecha y hora, si hay. */
async function enPie(db: DbOrTx, fecha: string, time: string): Promise<string | null> {
  const [c] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(eq(classSession.startsAt, studioInstant(fecha, time)), eq(classSession.status, 'programada')));
  return c?.id ?? null;
}

/**
 * Lo que la hoja dice antes de guardar, con las mismas revisiones que `agregarAlHorario` y sin candados: las fechas que se
 * quedan como están y el encime que no dejaría guardar (el `choque` de `planDelDia`, con la hora nueva en la versión de cada
 * fecha). Si una revisión falla, el error (la hoja lo enseña en su lugar).
 */
export async function choquesAgregarAlHorario(db: DbOrTx, actor: StudioActor, input: EntradaAgregar, now: Date): Promise<ChoquesAgregar> {
  assertStudio(actor, 'No encontramos ese día.');
  const ven = await loQueVen(db, now);
  const p = await planAgregar(db, input, now, ven);
  const ocupadas = await conClaseAEsaHora(db, [input.date, ...p.porAplicar], input.time);
  let impide: string | null = null;
  for (const f of p.porAplicar) {
    const nuevas: HoraNueva[] = [...horasEn(p, f), { time: input.time, coachId: p.coach.id, durationMinutes: p.durationMinutes }].map((h) => ({ slotId: null, ...h }));
    impide = (await planDelDia(db, f, p.turno, nuevas, now)).choque;
    if (impide) break;
  }
  return { desde: p.desde, choques: choquesDe(p, input.date, ocupadas), impide };
}

/**
 * «Todos los lunes»: suma la hora al horario de siempre desde `desde` (en la versión que empieza ahí, que se crea igual a la
 * vigente si no hay, y en cada una de después) y la aplica a las fechas ya creadas que las alumnas aún no ven. Las que ya
 * tienen una clase a esa hora se quedan como están (`choques`). La fecha elegida lleva su clase extra si ya la ven, o si en
 * `desde` su hora la ocupa algo hecho a mano. Todo en una transacción: si algo falla (también el encime de un día, con el
 * `choque` de `planDelDia`), no se guarda nada. `alGuardar` corre al final, en la misma transacción: ahí el panel escribe la
 * bitácora. Devuelve el vale de «Deshacer».
 */
export async function agregarAlHorario(
  db: Db,
  actor: StudioActor,
  input: EntradaAgregar,
  now: Date,
  alGuardar?: (tx: Tx, hecho: HechoAgregar) => Promise<void>,
): Promise<Agregado> {
  assertStudio(actor, 'No encontramos ese día.');
  revisarAbrir(input, now);
  try {
    return await inBookingTx(db, async (tx) => {
      // Los candados de guardar el horario, en su orden: un cambio de horario a la vez, luego lo que ven las alumnas.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
      await candadoDeDias(tx);
      const ven = await loQueVen(tx, now);
      const p = await planAgregar(tx, input, now, ven);
      // Luego los días, en orden (la fecha elegida y todas las ya creadas desde `desde`, como guardar), sus clases y sus alumnas.
      await bloquearFechas(tx, [input.date, ...(await fechasCreadasDesde(tx, p.desde))]);
      const ocupadas = await conClaseAEsaHora(tx, [input.date, ...p.porAplicar], input.time);
      // La versión que empieza en `desde`: la que ya empieza ahí o una nueva, igual a la vigente (con renglones nuevos).
      const yaEmpieza = p.vigente?.desde === p.desde ? p.vigente : null;
      let version: string | null = null;
      if (!yaEmpieza) {
        const [nueva] = await tx
          .insert(scheduleVersion)
          .values({ weekday: p.weekday, turno: p.turno, desde: p.desde, createdBy: actorId(actor), createdAt: now })
          .returning({ id: scheduleVersion.id });
        version = nueva.id;
        const copia = p.vigente?.horas ?? [];
        if (copia.length > 0) {
          await tx
            .insert(scheduleSlot)
            .values(copia.map((h) => ({ versionId: nueva.id, weekday: p.weekday, startTime: h.time, coachId: h.coachId, durationMinutes: h.durationMinutes })));
        }
      }
      const enDesde = yaEmpieza ? yaEmpieza.id : version!;
      // La hora, en esa y en cada versión de después: no se borra ningún cambio ya programado.
      const slots = await tx
        .insert(scheduleSlot)
        .values([enDesde, ...p.posteriores.map((v) => v.id)].map((versionId) => ({ versionId, weekday: p.weekday, startTime: input.time, coachId: p.coach.id, durationMinutes: p.durationMinutes })))
        .returning({ id: scheduleSlot.id });
      const extra = input.date !== p.desde || ocupadas.includes(input.date) ? await abrirClaseEnTx(tx, actor, { ...input, durationMinutes: p.durationMinutes }, now) : null;
      await aplicarTurno(tx, actor, { weekday: p.weekday, turno: p.turno, desde: p.desde }, now, ven);
      const classId = extra?.id ?? (await enPie(tx, input.date, input.time));
      const marca = turnoHorario(p.weekday, p.turno, await versionesDe(tx, { weekday: p.weekday, turno: p.turno }), ven.today).marca;
      await alGuardar?.(tx, { weekday: p.weekday, turno: p.turno, time: input.time, desde: p.desde, coach: p.coach });
      return {
        desde: p.desde,
        classId,
        choques: choquesDe(p, input.date, ocupadas),
        deshacer: { weekday: p.weekday, turno: p.turno, time: input.time, desde: p.desde, version, slots: slots.map((s) => s.id), extra: extra?.id ?? null, marca },
      };
    });
  } catch (err) {
    // Otra clase a esa misma hora a la vez (otra persona, el reloj): el índice de una por hora la frena.
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(alguienAbrio(input.time), 'time');
    throw err;
  }
}

/**
 * «Deshacer» de «Todos los lunes»: quita esa hora de ese turno desde `desde`, como si nunca se hubiera agregado, y lo vuelve
 * a aplicar con la lógica de guardar el horario (`aplicarTurno`). Con los candados de guardar, revisa el vale contra la base:
 * sin ninguno de sus renglones, «Eso ya se deshizo.»; si el turno ya no está como lo dejó «agregar» (otra marca) o el vale no
 * cuadra con lo que hay, «Alguien cambió esto mientras lo veías.». Las clases que nacieron del agregado (las de esos renglones
 * y la extra) se quitan con la regla de `deshacerClaseExtra`: si alguna tiene una reserva o alguien en espera, no se deshace
 * nada. Una del horario que ya estaba cancelada (a mano o por un cierre) se queda con su historia, sin renglón.
 */
export async function deshacerAgregarAlHorario(
  db: Db,
  actor: StudioActor,
  input: DeshacerAgregar,
  now: Date,
  alGuardar?: (tx: Tx) => Promise<void>,
): Promise<{ desde: string }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (input.slots.length === 0) throw new UserFacingError(YA_SE_DESHIZO);
  return inBookingTx(db, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    await candadoDeDias(tx);
    const ven = await loQueVen(tx, now);
    const renglones = await tx
      .select({ id: scheduleSlot.id, versionId: scheduleSlot.versionId, startTime: scheduleSlot.startTime })
      .from(scheduleSlot)
      .where(inArray(scheduleSlot.id, input.slots));
    if (renglones.length === 0) throw new UserFacingError(YA_SE_DESHIZO);
    const versiones = await versionesDe(tx, { weekday: input.weekday, turno: input.turno });
    if (turnoHorario(input.weekday, input.turno, versiones, ven.today).marca !== input.marca) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // El vale cuadra con lo que dejó «agregar»: un renglón de esa hora en cada versión desde `desde` (la primera empieza ahí) y,
    // si creó la de `desde`, esa es la de antes con la hora. Si no, no se toca nada.
    const tocadas = versiones.filter((v) => v.desde >= input.desde);
    const previa = versiones.filter((v) => v.desde < input.desde).at(-1);
    const deTocadas = new Set(tocadas.map((v) => v.id));
    const cuadra =
      renglones.length === input.slots.length &&
      new Set(renglones.map((r) => r.versionId)).size === tocadas.length &&
      renglones.every((r) => r.startTime === input.time && deTocadas.has(r.versionId)) &&
      tocadas[0]?.desde === input.desde &&
      (input.version === null ||
        (tocadas[0].id === input.version && marcaDe(previa?.horas ?? []) === marcaDe(tocadas[0].horas.filter((h) => h.time !== input.time))));
    if (!cuadra) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    const [deLaExtra] = input.extra
      ? await tx.select({ localDate: classSession.localDate, extra: classSession.extra }).from(classSession).where(eq(classSession.id, input.extra))
      : [];
    if (input.extra && !deLaExtra?.extra) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // Los candados de guardar: los días (el de la extra y todos los ya creados desde `desde`), sus clases y sus alumnas.
    await bloquearFechas(tx, [...(deLaExtra ? [deLaExtra.localDate] : []), ...(await fechasCreadasDesde(tx, input.desde))]);
    const nacidas = await tx
      .select()
      .from(classSession)
      .where(input.extra ? or(inArray(classSession.slotId, input.slots), eq(classSession.id, input.extra)) : inArray(classSession.slotId, input.slots));
    if (input.extra && !nacidas.some((c) => c.id === input.extra)) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // Si alguna ya tiene una reserva o alguien en espera, no se deshace nada (la regla de `deshacerClaseExtra`).
    await sinAlumnas(tx, nacidas.map((c) => c.id));
    // La extra siempre (cancelada: «Esta clase ya estaba cancelada.», como hoy); las del horario, las que siguen en pie.
    for (const c of nacidas) if (c.id === input.extra || c.status === 'programada') await quitarClaseEnTx(tx, actor, c, now);
    if (input.version) {
      // Las clases ya creadas de las otras horas vuelven al renglón de la versión de antes (misma hora, coach y duración): así
      // las que las alumnas ya ven tampoco se quedan sin renglón.
      if (previa) {
        const deAntes = await tx
          .select({ id: scheduleSlot.id, startTime: scheduleSlot.startTime })
          .from(scheduleSlot)
          .where(and(eq(scheduleSlot.versionId, previa.id), eq(scheduleSlot.active, true)));
        const deLaNueva = await tx.select({ id: scheduleSlot.id, startTime: scheduleSlot.startTime }).from(scheduleSlot).where(eq(scheduleSlot.versionId, input.version));
        for (const n of deLaNueva) {
          const a = deAntes.find((x) => x.startTime === n.startTime);
          if (a) await tx.update(classSession).set({ slotId: a.id }).where(eq(classSession.slotId, n.id));
        }
      }
      await tx.delete(scheduleVersion).where(eq(scheduleVersion.id, input.version));
    }
    await tx.delete(scheduleSlot).where(inArray(scheduleSlot.id, input.slots));
    await aplicarTurno(tx, actor, { weekday: input.weekday, turno: input.turno, desde: input.desde }, now, ven);
    await alGuardar?.(tx);
    return { desde: input.desde };
  });
}
```

  Notas:
  - `HoraDelTurno` y `duracionDe` vienen de `@/lib/equipo/horario`; B1 dejó exportada `duracionDe`, y también `revisarOtroTurno`.
  - `revisarQueCabe` va antes de las revisiones de versión. Así, dos «Todos los lunes» a la misma hora, uno tras otro, dan «Alguien acaba de agregar…» y no «Ese turno ya cambia…».

- [ ] **Paso 6: crear `src/lib/equipo/agregar-horario.ts`.**

```ts
import type { Db, DbOrTx } from '@/db';
import { logAudit } from '@/lib/audit';
import { coachShortName } from '@/lib/booking/coach-name';
import { agregarAlHorario, choquesAgregarAlHorario, deshacerAgregarAlHorario, type DeshacerAgregar, type EntradaAgregar } from '@/lib/booking/horario-agregar';
import { dayLabelShort, laHora } from '@/lib/booking/time';
import { DIAS } from '@/lib/fechas-es';
import { puede, puedeAbrir, type Equipo } from './acceso';

/*
 * «Todos los lunes» desde Clases (crítica 1, F2): pide lo de agregar una clase (`puedeAbrir`: `clases.ver_todas` y
 * `clases.abrir`) y además `horario.editar` (spec §12). Deja su renglón en la bitácora, en la misma transacción.
 */

function puedeAgregarAlHorario(e: Equipo) {
  const actor = puedeAbrir(e);
  puede(e, 'horario.editar');
  return actor;
}

/** «los lunes», «los sábados». */
const losDias = (weekday: number) => {
  const d = DIAS[weekday];
  return `los ${d.endsWith('s') ? d : `${d}s`}`;
};
const desdeEl = (fecha: string) => `desde el ${dayLabelShort(fecha).toLowerCase()}`;

export async function agregarAlHorarioEquipo(db: Db, e: Equipo, input: EntradaAgregar, now: Date) {
  const actor = puedeAgregarAlHorario(e);
  return agregarAlHorario(db, actor, input, now, (tx, h) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'horario.agregar',
      entity: 'horario',
      entityId: `${h.weekday}-${h.turno}`,
      summary: `Agregó al horario ${losDias(h.weekday)} a ${laHora(h.time)} con ${coachShortName(h.coach.name)} ${desdeEl(h.desde)}`,
    }),
  );
}

/** La vista previa de la hoja: lo que se quedaría como está y lo que no deja guardar. */
export async function choquesAgregarAlHorarioEquipo(db: DbOrTx, e: Equipo, input: EntradaAgregar, now: Date) {
  return choquesAgregarAlHorario(db, puedeAgregarAlHorario(e), input, now);
}

export async function deshacerAgregarAlHorarioEquipo(db: Db, e: Equipo, input: DeshacerAgregar, now: Date) {
  const actor = puedeAgregarAlHorario(e);
  return deshacerAgregarAlHorario(db, actor, input, now, (tx) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'horario.agregar_deshacer',
      entity: 'horario',
      entityId: `${input.weekday}-${input.turno}`,
      summary: `Deshizo la clase de ${losDias(input.weekday)} a ${laHora(input.time)} ${desdeEl(input.desde)}`,
    }),
  );
}
```

- [ ] **Paso 7: correr la prueba del paso 1.**

```
P exec vitest run tests/equipo-horario-agregar.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-cuadro-abrir.test.ts
```

Esperado: PASA.

- [ ] **Paso 8: las acciones, en `src/app/panel/clases/actions.ts`.** Solo se agregan renglones, porque la línea A también toca este archivo.
  - Imports nuevos, junto a los de su grupo:

```ts
import type { DeshacerAgregar } from '@/lib/booking/horario-agregar';
import { agregarAlHorarioEquipo, choquesAgregarAlHorarioEquipo, deshacerAgregarAlHorarioEquipo } from '@/lib/equipo/agregar-horario';
import { conLaWeb } from '@/lib/publish/con-la-web';
import { horarioSaleEnLaWeb } from '@/lib/publish/reconstruir';
```

  - En el import de `@/lib/equipo/sesion`, agrega `marca`: `import { entrada, id, idAlumna, marca, motivo, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';`. Agrégalo a la lista que haya entonces, con lo que la línea A haya sumado.
  - Debajo de `const claseIdSchema = …`:

```ts
// «Todos los lunes» (crítica 1, F2): lo de agregar una clase, sin duración (la del turno), y el vale de su «Deshacer».
const agregarAlHorarioSchema = z.object({ date: fecha, time: z.string().min(1).max(5), coachId: id });
const deshacerAgregarSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  turno: z.enum(['manana', 'tarde']),
  time: z.string().min(1).max(5),
  desde: fecha,
  version: id.nullable(),
  slots: z.array(id).min(1).max(60),
  extra: id.nullable(),
  marca,
});
```

  - Debajo de `deshacerClaseExtraAction`:

```ts
/**
 * «Todos los lunes»: la hora entra al horario de siempre (pide además `horario.editar`). Si empieza dentro de los próximos 7
 * días (lo que enseña la web), pide reconstruirla después de responder, como guardar el horario en Ajustes.
 */
export async function agregarAlHorarioAction(input: { date: string; time: string; coachId: string }) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => agregarAlHorarioEquipo(db, e, entrada(agregarAlHorarioSchema, input), new Date()), 'agregarAlHorarioAction')),
    (d) => horarioSaleEnLaWeb(d.desde, new Date()),
  );
}
/** Lo que la hoja dice antes de guardar «Todos los lunes»: las fechas que se quedan como están y lo que no deja guardar. */
export async function choquesAgregarAlHorarioAction(input: { date: string; time: string; coachId: string }) {
  return runEquipoRead(async (e) => choquesAgregarAlHorarioEquipo(db, e, entrada(agregarAlHorarioSchema, input), new Date()), 'choquesAgregarAlHorarioAction');
}
/** «Deshacer» de «Todos los lunes», con el vale que devolvió. */
export async function deshacerAgregarAlHorarioAction(input: DeshacerAgregar) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => deshacerAgregarAlHorarioEquipo(db, e, entrada(deshacerAgregarSchema, input), new Date()), 'deshacerAgregarAlHorarioAction')),
    (d) => horarioSaleEnLaWeb(d.desde, new Date()),
  );
}
```

  Si `runEquipoRead` no deja pasar el tipo de lo que devuelve, se sigue el molde de `cuadroAbrirAction` (renglón 106).

- [ ] **Paso 9: lo que llega a las acciones** (`tests/equipo-acciones-ajustes.test.ts`).
  - Junto a los demás `red(...)`:

```ts
const agregarAlHorarioAction = red(clases.agregarAlHorarioAction);
const choquesAgregarAlHorarioAction = red(clases.choquesAgregarAlHorarioAction);
const deshacerAgregarAlHorarioAction = red(clases.deshacerAgregarAlHorarioAction);
```

  - En «datos que no son de fiar», antes de `expect(await vistaPreviaHorarioAction(…`:

```ts
    expect(await agregarAlHorarioAction({ date: DIA, time: '21:00', coachId: 'gaby' })).toEqual(BAD);
    expect(await choquesAgregarAlHorarioAction({ date: '2026-02-30', time: '21:00', coachId: studio.coachId })).toEqual(BAD);
    const vale = { weekday: 0, turno: 'tarde' as const, time: '21:00', desde: DIA, version: null, slots: [cls], extra: null, marca: 'm' };
    expect(await deshacerAgregarAlHorarioAction({ ...vale, slots: [] })).toEqual(BAD);
    expect(await deshacerAgregarAlHorarioAction({ ...vale, turno: 'noche' } as never)).toEqual(BAD);
    expect(await deshacerAgregarAlHorarioAction({ ...vale, slots: ['x'] })).toEqual(BAD);
    expect(await deshacerAgregarAlHorarioAction({ ...vale, marca: '' })).toEqual(BAD);
```

  (`cls` es un id válido: solo hace falta que pase la forma; cada uno falla antes de llegar al servicio.)

- [ ] **Paso 10: Postgres real.** Agrega a `tests/pg/horario-critica.pg.test.ts`, que creó B1 y ya trae `and`, `eq`, `overlap` y `reason`.
  - Imports nuevos:

```ts
import { classSession, scheduleVersion } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { YA_RESERVADA, alguienAbrio } from '@/lib/booking/clase-extra';
import { grantPackage } from '@/lib/booking/packages';
import { abrirClaseEquipo } from '@/lib/equipo/abrir';
import { agregarAlHorarioEquipo, deshacerAgregarAlHorarioEquipo } from '@/lib/equipo/agregar-horario';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { SISTEMA, makeStudent } from '../helpers/booking';
import { holdClass } from './overlap';
```

  Junta `teamMember` con `classSession` y `scheduleVersion` en un solo import de `@/db/schema`, y `at` con `SISTEMA` y `makeStudent` en uno de `../helpers/booking`.
  - Al final del archivo:

```ts
const aLas = (fecha: string, time: string) =>
  ctx.db.select().from(classSession).where(and(eq(classSession.startsAt, at(fecha, time)), eq(classSession.status, 'programada')));
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const agregar = (date: string, time: string, coachId: string) => agregarAlHorarioEquipo(ctx.newDb(), gerencia, { date, time, coachId }, LUNES);

describe('«Todos los lunes» (F2) con Postgres real', () => {
  it('lunes en la tarde: un cambio ya programado para el 28 se queda, el 28 ya tiene clase a esa hora y «Deshacer» deja todo como estaba', async () => {
    // Desde el 28, Ross a las 6 y 7 PM (guardado y aplicado como en Ajustes); el 28 alguien abrió una a las 9 PM.
    await guardarHorario(ctx.db, gerencia, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: de(s.ross, ['18:00', '19:00']), marca: await marcaDel(0, 'tarde') }, LUNES);
    await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-12-28', time: '21:00', coachId: s.ross }, LUNES);
    const antes = await marcaDel(0, 'tarde');
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r).toMatchObject({ desde: '2026-12-21', choques: ['2026-12-28'] });
    expect((await aLas('2026-12-14', '21:00')).map((c) => [c.extra, c.coachId])).toEqual([[true, s.andy]]);
    expect((await aLas('2026-12-21', '21:00')).map((c) => [c.extra, c.coachId])).toEqual([[false, s.andy]]);
    expect((await aLas('2026-12-28', '21:00')).map((c) => [c.extra, c.coachId])).toEqual([[true, s.ross]]);
    const t = (await leerHorario(ctx.db, gerencia, LUNES)).turnos.find((x) => x.weekday === 0 && x.turno === 'tarde')!;
    expect(t.cambios.map((c) => [c.desde, c.horas.map((h) => h.time)])).toEqual([
      ['2026-12-21', ['18:00', '19:00', '20:00', '21:00']],
      ['2026-12-28', ['18:00', '19:00', '21:00']],
    ]);
    await deshacerAgregarAlHorarioEquipo(ctx.newDb(), gerencia, r.deshacer, LUNES);
    expect(await marcaDel(0, 'tarde')).toBe(antes);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
    expect(await aLas('2026-12-21', '21:00')).toEqual([]);
    // La que ya estaba el 28 no es del agregado: se queda.
    expect((await aLas('2026-12-28', '21:00')).map((c) => c.coachId)).toEqual([s.ross]);
  });

  it('miércoles en la tarde: choques en dos fechas', async () => {
    for (const date of ['2026-12-16', '2026-12-23']) await abrirClaseEquipo(ctx.db, gerencia, { date, time: '21:00', coachId: s.ross }, LUNES);
    const r = await agregar('2026-12-09', '21:00', s.andy);
    expect(r).toMatchObject({ desde: '2026-12-16', choques: ['2026-12-16', '2026-12-23'] });
  });

  it('dos «Todos los jueves» a la misma hora a la vez: entra uno; el otro lee «Alguien acaba de agregar…»', async () => {
    const r = await overlap<unknown>(holdHorario, [() => agregar('2026-12-10', '19:00', s.andy), () => agregar('2026-12-10', '19:00', s.ross)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe(alguienAbrio('19:00'));
    const versiones = await ctx.db.select().from(scheduleVersion).where(and(eq(scheduleVersion.weekday, 3), eq(scheduleVersion.turno, 'tarde')));
    // Una sola versión nueva, la del 17 (las de antes, si `semanaDePrueba` trae alguna, no cuentan).
    expect(versiones.filter((v) => v.desde > '2026-12-14').map((v) => v.desde)).toEqual(['2026-12-17']);
  });

  it('«Todos los …» mientras alguien guarda ese turno en Ajustes, en los dos órdenes: nunca se pisa lo del otro', async () => {
    // Viernes en la tarde: «agregar» primero; Ajustes, con la marca que leyó antes, choca.
    const marcaViernes = await marcaDel(4, 'tarde');
    const guardarViernes = () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 4, turno: 'tarde', desde: '2026-12-18', horas: de(s.jose, ['18:00']), marca: marcaViernes }, LUNES);
    const a = await overlap<unknown>(holdHorario, [() => agregar('2026-12-11', '20:00', s.andy), guardarViernes], { inOrder: true });
    expect(a.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(motivo(a[1])).toBe(MIENTRAS_LO_VEIAS);
    // Sábado en la mañana: Ajustes primero; «agregar» lee lo que guardó y le suma su hora.
    const marcaSabado = await marcaDel(5, 'manana');
    const guardarSabado = () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 5, turno: 'manana', desde: '2026-12-19', horas: de(s.jose, ['08:00']), marca: marcaSabado }, LUNES);
    const b = await overlap<unknown>(holdHorario, [guardarSabado, () => agregar('2026-12-12', '10:00', s.andy)], { inOrder: true });
    expect(b.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const sab = (await leerHorario(ctx.db, gerencia, LUNES)).turnos.find((x) => x.weekday === 5 && x.turno === 'manana')!;
    expect(sab.cambios.map((c) => [c.desde, c.horas.map((h) => `${h.time} ${h.coachId}`)])).toEqual([['2026-12-19', [`08:00 ${s.jose}`, `10:00 ${s.andy}`]]]);
  });

  it('«Deshacer» mientras alguien reserva una de sus clases, en los dos órdenes: o se deshace sin la reserva, o la reserva se queda y no se deshace nada', async () => {
    for (const [primero, date, time] of [
      ['deshacer', '2026-12-08', '20:00'],
      ['reservar', '2026-12-08', '11:00'],
    ] as const) {
      const r = await agregar(date, time, s.andy);
      // La del martes 15 la creó el horario: las alumnas aún no la ven, el equipo sí le reserva (decisión 5).
      const [cls] = await aLas('2026-12-15', time);
      const alumna = await makeStudent(ctx.db, `Martes ${primero}`);
      await grantPackage(ctx.db, SISTEMA, { studentId: alumna, typeKey: '12' }, LUNES);
      const deshacer = () => deshacerAgregarAlHorarioEquipo(ctx.newDb(), gerencia, r.deshacer, LUNES);
      const reservar = () => reservarPorAlumna(ctx.newDb(), gerencia, { studentId: alumna, classId: cls.id }, LUNES);
      const x = await overlap<unknown>(holdClass(cls.id), primero === 'deshacer' ? [deshacer, reservar] : [reservar, deshacer], { inOrder: true });
      expect(x.map((y) => y.status), primero).toEqual(['fulfilled', 'rejected']);
      if (primero === 'deshacer') {
        expect(await aLas('2026-12-15', time)).toEqual([]);
        expect(await aLas(date, time)).toEqual([]);
      } else {
        expect(motivo(x[1])).toBe(YA_RESERVADA);
        expect(await aLas('2026-12-15', time)).toHaveLength(1);
        expect(await aLas(date, time)).toHaveLength(1);
      }
    }
  });
});
```

  Para quien programa:
  - Cada caso usa otro día y turno: el lunes y el miércoles en la tarde, el jueves en la tarde, el viernes en la tarde, el sábado en la mañana y el martes. Así no dependen del orden.
  - El miércoles en la mañana lo usa B1.
  - Con `generateSessionsIfDue` del `beforeAll`, las clases están armadas hasta el 28. Las alumnas ven hasta el 14.

- [ ] **Paso 11: correr lo tocado.**

```
P exec tsc --noEmit
P exec vitest run tests/equipo-horario-agregar.test.ts tests/equipo-acciones-ajustes.test.ts tests/equipo-abrir-clase.test.ts tests/equipo-cuadro-abrir.test.ts tests/equipo-semana.test.ts
P test:pg -- tests/pg/horario-critica.pg.test.ts tests/pg/panel-ajustes.pg.test.ts
P lint
```

Esperado: todo en verde. `test:pg` necesita Docker con 6 GB libres. Si no los hay, espera sin insistir y sigue con B4.

- [ ] **Paso 12: commit.**

```
git add src/lib/booking/clase-extra.ts src/lib/booking/horario-agregar.ts src/lib/equipo/agregar-horario.ts src/app/panel/clases/actions.ts tests/equipo-horario-agregar.test.ts tests/equipo-acciones-ajustes.test.ts tests/pg/horario-critica.pg.test.ts
git commit -m "Clases: «Todos los lunes» suma la hora al horario de siempre, con sus choques y su «Deshacer» (crítica 1, F2)"
git log --format=%B -1 | grep -ci claude
```

Esperado del último: `0`.

---

### Tarea B4: F2 pantallas, «Agregar» al pie del día, el domingo y la hoja con «Todos los lunes»

Modelo: Opus, esfuerzo high (pantalla con dibujo). **Depende de B3 y de las tareas de pantalla de la línea A.** La línea A también toca `vista-semana.tsx`, así que aquí solo se agregan renglones, anclados a lo que ya está.

Dibujo: `DIBUJO-a.md`, grupos F2·1 (la semana) y F2·2 (la hoja). Lo elegido:
- el renglón «Agregar» al pie del día;
- la liga arriba para el domingo;
- «Medidas»: Agregar.

Valores de `fuente/c1-a.css` y estructura de `fuente/c1-a.js`:
- la semana en `c1-a.js:118-136`;
- la hoja en `c1agr`, `c1-a.js:259-279`;
- el «Listo» en `c1agrListo`, `:280`.

Respeta D-69: la hoja solo sale, así que lleva ✕ y no lleva «Mejor no»; mientras guarda, sin ✕. En celular, un renglón de apoyo como máximo (`DESIGN_RULES.md` §6).

**Archivos:**
- Modificar: `src/lib/panel/clases/agregar.ts`
- Reemplazar: `src/app/panel/clases/hoja-agregar.tsx`
- Modificar: `src/app/panel/clases/vista-semana.tsx`
- Modificar: `tests/clases-agregar.test.ts` y `tests/hoja-agregar.test.tsx`
- Modificar: `tests/e2e/clases-agregar.spec.ts` y `tests/e2e/clases-semana.spec.ts`. No se corren aquí: corren en la CI.

- [ ] **Paso 1: las pruebas de los textos, que fallan.** Al final de `tests/clases-agregar.test.ts`:

```ts
describe('«Todos los lunes» y el renglón «Agregar» (crítica 1, F2)', () => {
  it('el día que se repite, en plural', () => {
    expect(todosLos('2026-12-14')).toBe('Todos los lunes');
    expect(todosLos('2026-12-12')).toBe('Todos los sábados');
    expect(todosLos('2026-12-13')).toBe('Todos los domingos');
    expect(opcionesCada('2026-12-11')).toEqual([
      { value: 'una', label: 'Solo esta semana' },
      { value: 'todas', label: 'Todos los viernes' },
    ]);
  });

  it('el «Listo» (c1agrListo)', () => {
    expect(textoListoTodos({ dia: '2026-12-14', time: '11:00', coach: 'Cami' })).toBe('Listo. Hay clase todos los lunes a las 11:00 AM con Cami.');
    expect(textoListoTodos({ dia: '2026-12-13', time: '13:00', coach: 'Ross' })).toBe('Listo. Hay clase todos los domingos a la 1:00 PM con Ross.');
  });

  it('las fechas que se quedan como están (spec §5)', () => {
    expect(textoChoques([])).toBeNull();
    expect(textoChoques(['2026-12-28'])).toBe('El lunes 28 ya hay clase a esa hora: se queda como está.');
    expect(textoChoques(['2026-12-28', '2027-01-04'])).toBe('El lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.');
    expect(textoChoques(['2026-12-21', '2026-12-28', '2027-01-04'])).toBe('El lunes 21, el lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.');
  });

  it('«Agregar» sale en un día con alguna hora que aún se puede agregar; el domingo, arriba, si no sale en la semana', () => {
    const v = { armadoHasta: '2026-12-21' };
    const ahora = at('2026-12-09', '10:00');
    expect(seAgregaElDia('2026-12-09', ahora, v)).toBe(true);
    // Ya pasaron todas sus horas (la última es a las 9:00 PM).
    expect(seAgregaElDia('2026-12-09', at('2026-12-09', '21:30'), v)).toBe(false);
    // Más allá de lo armado.
    expect(seAgregaElDia('2026-12-22', ahora, v)).toBe(false);
    expect(domingoPorAgregar('2026-12-07', 6, ahora, v)).toBe('2026-12-13');
    expect(domingoPorAgregar('2026-12-07', 7, ahora, v)).toBeNull();
    expect(domingoPorAgregar('2026-12-21', 6, ahora, v)).toBeNull();
  });
});
```

  Imports nuevos de la prueba:
  - `import { studioInstant as at } from '@/lib/booking/time';`
  - en el import de `@/lib/panel/clases/agregar`, agrega `domingoPorAgregar, opcionesCada, seAgregaElDia, textoChoques, textoListoTodos, todosLos`.

- [ ] **Paso 2: correrla y ver que falla.**

```
P exec vitest run tests/clases-agregar.test.ts
```

Esperado: FALLA, porque todavía no existen `todosLos`, `opcionesCada`, `textoListoTodos`, `textoChoques`, `seAgregaElDia` ni `domingoPorAgregar`.

- [ ] **Paso 3: `src/lib/panel/clases/agregar.ts`.**
  - Imports: `import { laHora } from '@/lib/booking/time';` pasa a `import { addDays, laHora } from '@/lib/booking/time';`, y `import { turnoDe, type Turno } from '@/lib/booking/turno';` pasa a `import { TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';`.
  - Agrega:

```ts
import { nombreDelDia } from '@/lib/fechas-es';
import { joinEs } from '@/lib/text';
import { seAgregaEnElTurno } from './semana';
import type { VentanaDeDias } from './ventana';
```

  - Al final del archivo:

```ts
/** El día que se repite: «Todos los lunes», «Todos los domingos» (`c1agr`, c1-a.js:261). */
export function todosLos(fecha: string): string {
  const d = nombreDelDia(fecha);
  return `Todos los ${d.endsWith('s') ? d : `${d}s`}`;
}

/** «Solo esta semana» (una clase extra) o «Todos los lunes» (entra al horario de siempre, crítica 1, F2). */
export type Cada = 'una' | 'todas';
/** La pista «Cada cuándo» de la hoja (`c1a-cada`, c1-a.js:270): solo con `horario.editar` (spec §12). */
export const opcionesCada = (fecha: string): { value: Cada; label: string }[] => [
  { value: 'una', label: 'Solo esta semana' },
  { value: 'todas', label: todosLos(fecha) },
];

/** «Listo. Hay clase todos los lunes a las 11:00 AM con Cami.» (`c1agrListo`, c1-a.js:280). */
export const textoListoTodos = (p: { dia: string; time: string; coach: string }) => `Listo. Hay clase ${todosLos(p.dia).toLowerCase()} a ${laHora(p.time)} con ${p.coach}.`;

/**
 * Las fechas ya armadas que se quedan como están porque ya tienen clase a esa hora (spec §5): «El lunes 28 ya hay clase a esa
 * hora: se queda como está.»; con dos o más, «El lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.»
 */
export function textoChoques(fechas: readonly string[]): string | null {
  if (fechas.length === 0) return null;
  if (fechas.length === 1) return `El ${elDia(fechas[0])} ya hay clase a esa hora: se queda como está.`;
  return `El ${joinEs(fechas.map((f, i) => (i === 0 ? elDia(f) : `el ${elDia(f)}`)))} ya tienen clase a esa hora: se quedan como están.`;
}

/** Un día con alguna hora que aún se puede agregar (ya armado y con horas por venir): el renglón «Agregar» de su pie (F2·1). */
export const seAgregaElDia = (fecha: string, ahora: Date, v: Pick<VentanaDeDias, 'armadoHasta'>) => TURNOS.some((t) => seAgregaEnElTurno(fecha, t, ahora, v));

/** El domingo de esa semana, si no sale en ella y aún se le puede agregar algo: la liga «Agregar el domingo 13» (F2·1). */
export function domingoPorAgregar(lunes: string, dias: number, ahora: Date, v: Pick<VentanaDeDias, 'armadoHasta'>): string | null {
  if (dias >= 7) return null;
  const domingo = addDays(lunes, 6);
  return seAgregaElDia(domingo, ahora, v) ? domingo : null;
}
```

  `SOLO_ESTA_VEZ` se queda: la sigue usando `apoyo.ts` («Mover» y su prueba). La hoja de agregar ya no la enseña.

- [ ] **Paso 4: correr la prueba.**

```
P exec vitest run tests/clases-agregar.test.ts tests/clases-apoyo.test.ts
```

Esperado: PASA.

- [ ] **Paso 5: la prueba de la hoja, que falla.** En `tests/hoja-agregar.test.tsx`:
  - El mock de las acciones (renglón 4) pasa a ser:

```ts
vi.mock('@/app/panel/clases/actions', () => ({
  abrirClaseAction: vi.fn(),
  cuadroAbrirAction: vi.fn(() => new Promise(() => {})),
  deshacerClaseExtraAction: vi.fn(),
  agregarAlHorarioAction: vi.fn(),
  choquesAgregarAlHorarioAction: vi.fn(() => new Promise(() => {})),
  deshacerAgregarAlHorarioAction: vi.fn(),
}));
```

  - El mock de la hoja marca si va al centro y si lleva ícono:

```ts
    HojaD33: ({ titulo, sinSalida, bajoTitulo, centrado, icono, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) => (
      <>
        <h2 data-sin-salida={sinSalida || undefined} data-centrado={centrado || undefined} data-icono={icono ? '' : undefined}>
          {titulo}
        </h2>
        {bajoTitulo ? <p data-bajo="">{bajoTitulo}</p> : null}
        <d33.CuerpoHojaD33 {...cuerpo} />
      </>
    ),
    // Lo de adentro decide la ✕ (D-69; crítica 1, 2026-12-15): se marca dónde lo pide.
    CambiaEncabezado: ({ sinSalida, centrado, icono }: Parameters<typeof d33.CambiaEncabezado>[0]) => (
      <i data-equis={sinSalida ? 'si' : 'no'} data-centrado={centrado || undefined} data-icono={icono ? '' : undefined} />
    ),
```

  - `pintar` recibe si se puede tocar el horario:

```ts
const pintar = (c: CuadroAbrir, pedida?: string, conHorario = false) => {
  const html = renderToStaticMarkup(<CuadroAgregar cuadro={c} pedida={pedida} hoy="2026-12-09" alAgregar={vi.fn()} cerrar={vi.fn()} conHorario={conHorario} />);
  const tira = html.slice(html.indexOf('role="radiogroup" aria-label="A qué hora"'), html.indexOf('role="radiogroup" aria-label="Quién la da"'));
  return { html, texto: sinEtiquetas(html), tira, elegidas: [...tira.matchAll(/aria-checked="true"[^>]*data-hora="([\d:]+)"/g)].map((m) => m[1]) };
};
```

  - En «sin horas de siempre libres…», cambia `expect(texto).toMatch(/Ajustes\. Elige la hora$/);` por:

```ts
    expect(texto).toMatch(/Elige la hora$/);
    expect(texto).not.toContain('Es solo esta vez');
```

  - La prueba «un solo renglón de apoyo…» queda así:

```ts
  it('un solo renglón de apoyo: sin nada que decir, ninguno; si la coach no tiene cuenta, ese (crítica 1, F2·2)', () => {
    const manana = ['08:00', '09:00', '10:00'];
    const conCuenta = pintar(cuadro(manana)).texto;
    expect(conCuenta).not.toContain('Es solo esta vez');
    expect(conCuenta).not.toContain('no tiene cuenta');
    // Abre a las 6:00 PM, que da Cami.
    expect(pintar(cuadro(manana, true)).texto).toContain('Cami no tiene cuenta: avísale tú.');
  });
```

  - En las dos pruebas que pintan `HojaAgregar`, el contexto lleva los permisos: `const ctx = { ventana: { hoy: '2026-12-09' }, permisos: new Set() } as unknown as ContextoDeClases;`.
  - En «la hoja va con ✕…», el título sin ícono y al centro:

```ts
    expect(html).toContain('<h2 data-sin-salida="true" data-centrado="true">Agregar una clase</h2>');
```

    Y debajo de `expect(cuadroHtml).toContain('data-equis="si"');`:

```ts
    expect(cuadroHtml).toContain('data-centrado="true"');
    expect(cuadroHtml).not.toContain('data-icono');
```

  - Prueba nueva, al final del `describe`:

```ts
  it('«Cada cuándo»: solo con permiso de editar el horario, entre el boleto y la hora (F2·2)', () => {
    const manana = ['08:00', '09:00', '10:00'];
    expect(pintar(cuadro(manana)).html).not.toContain('Cada cuándo');
    const { html, texto } = pintar(cuadro(manana), undefined, true);
    expect(html).toContain('role="radiogroup" aria-label="Cada cuándo"');
    // Abre a las 6:00 PM, que da Cami; la pista va entre el boleto y «A qué hora».
    expect(texto).toMatch(/^C Viernes 11 6:00 PM , con Cami Solo esta semana Todos los viernes A qué hora/);
    // Empieza en «Solo esta semana».
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>(?:<span[^>]*><\/span>)?<span[^>]*>Solo esta semana</);
  });
```

  La última regex sigue cómo pinta `Pista` cada opción (`src/components/kit/pista.tsx:88-117`): el botón con `role="radio" aria-checked`, la pastilla vacía de la elegida y la palabra.

- [ ] **Paso 6: correrla y ver que falla.**

```
P exec vitest run tests/hoja-agregar.test.tsx
```

Esperado: FALLA, porque `CuadroAgregar` no recibe `conHorario`, la hoja trae su ícono y «Es solo esta vez».

- [ ] **Paso 7: reemplazar `src/app/panel/clases/hoja-agregar.tsx` completo.**

```tsx
'use client';

import { BellOff, Calendar, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { Pista } from '@/components/kit/pista';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { Turno } from '@/lib/booking/turno';
import { CURVA_UI_CSS } from '@/lib/curva';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { conDetalle } from '@/lib/panel/ajustes-comun';
import {
  coachDelTurno, conTachadas, errorAlAgregar, horaInicial, noSeAgrego, opcionesCada, queDa, tachaComo, textoChoques, textoDa, textoListoAgregar, textoListoTodos, todosLos,
  type Cada,
} from '@/lib/panel/clases/agregar';
import { noTieneCuenta, sinCuentaDe } from '@/lib/panel/clases/apoyo';
import { coachesPorRenglon } from '@/lib/panel/clases/mover';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { abrirClaseAction, agregarAlHorarioAction, choquesAgregarAlHorarioAction, cuadroAbrirAction, deshacerAgregarAlHorarioAction, deshacerClaseExtraAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { focoPerdido, ligaDeClase, ligaDelDia } from './guardar-abrir-ya';
import { Etiqueta, PULSO, TarjetaCoach, useAlCambiar, useDespierta, useRejilla } from './elegir';
import { TiraDeHoras } from './tira-horas';
import { useLoDeAtras } from './use-reloj';

/**
 * «Agregar una clase» (bloque 8, `agregar8`; spec 6.2, D-50, D-55 y D-65; crítica 1, F2·2, `c1agr`, c1-a.js:259-279): a
 * cualquier hora en punto de 6:00 AM a 9:00 PM, en la tira de horas, que abre en la primera hora de siempre libre (sin
 * ninguna, «Elige la hora»). Arriba, el boleto con la coach; sin ícono arriba (con la pista nueva no cabía). Con
 * `horario.editar`, la pista «Solo esta semana» / «Todos los lunes» bajo el boleto (spec §5 y §12). Un solo renglón de apoyo:
 * el error, las fechas que se quedan como están, que la coach no tiene cuenta o ninguno. Con ✕, sin «Mejor no» (D-69);
 * mientras guarda, sin ✕. «Listo» con «Deshacer».
 */
export function HojaAgregar({ hoja, open, onOpenChange }: PropsDeHoja<'agregar'>) {
  const { ventana, permisos } = useContextoDeClases();
  const [intento, setIntento] = useState(0);
  // Sin `open` en la clave: el proveedor (`hojas.tsx`) le pone `key={vez}`, así que cada apertura nace de nuevo y lee otra
  // vez (tras agregar, la hora sale tachada sin recargar); al cerrar, la hoja baja con lo que tenía, sin el cargando.
  const lectura = useLectura(`${hoja.dia}|${hoja.hora ?? ''}|${intento}`, () => cuadroAbrirAction(hoja.dia));
  const cerrar = () => onOpenChange(false);
  // Desde un hueco de la semana, el hueco se vuelve clase y se va con el foco: al cerrar, va a la clase nueva o, si aún no
  // llega, a su día. Si la hoja se cerró mientras guardaba, el foco regresó al hueco: al llegar la clase, pasa a ella.
  const agregada = useRef<string | null>(null);
  const porEnfocar = useRef<string | null>(null);
  const alAgregar = (classId: string) => {
    if (hoja.hora) agregada.current = porEnfocar.current = classId;
  };
  useEffect(() => {
    if (open || !porEnfocar.current) return;
    const liga = ligaDeClase(document, hoja.dia, porEnfocar.current);
    if (!liga) return; // la lectura nueva (trae otra `ventana`) aún no llega
    porEnfocar.current = null;
    if (focoPerdido(document)) liga.focus({ preventScroll: true });
  }, [open, ventana, hoja.dia]);
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={() => (agregada.current && (ligaDeClase(document, hoja.dia, agregada.current) ?? ligaDelDia(document, hoja.dia))) || true}
      // Sin el ícono de arriba y con el título al centro (c1-a.js:257).
      icono={null}
      centrado
      titulo={TITULO}
      // 540 en computadora (b1-anc, p1-linea.css:228): caben las cinco coaches, de 88 cada una. Con seis en el renglón
      // (`coachesPorRenglon`), 632. El 6 va entre comillas: `[data-columnas=6]` no es un selector válido.
      // En ventana, 24 arriba y abajo en lugar de 32 y 28 (`.c1a-pro:is(.pc,.p9-tab) .d-hoja.d-dlg.c1a-ag`, c1-a.css:98).
      className={cn(
        'lg:w-[min(33.75rem,calc(100vw-2.5rem))] lg:has-[[data-columnas="6"]]:w-[min(39.5rem,calc(100vw-2.5rem))]',
        'ventana:[&>div:not([data-desplaza]):has(h2)]:pt-6 ventana:[&>[data-desplaza]]:pb-6',
      )}
      // Con ✕ y sin «Mejor no» (D-69; crítica 1, 2026-12-15): también cargando y si no se pudo leer. Mientras guarda la
      // quita `CuadroAgregar`.
      sinSalida
      botones={null}
    >
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={4} alto={64} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} conEquis />
      ) : (
        <CuadroAgregar
          cuadro={lectura.datos}
          pedida={hoja.hora}
          turno={hoja.turno}
          hoy={ventana.hoy}
          alAgregar={alAgregar}
          cerrar={cerrar}
          conHorario={permisos.has('horario.editar')}
        />
      )}
    </HojaD33>
  );
}

const TITULO = 'Agregar una clase';

/** Lo de adentro, ya leído el cuadro (exportado para sus pruebas). `conHorario`: puede tocar el horario de siempre (`horario.editar`). */
export function CuadroAgregar({
  cuadro,
  pedida,
  turno,
  hoy,
  alAgregar,
  cerrar,
  conHorario = false,
}: {
  cuadro: CuadroAbrir;
  pedida?: string;
  turno?: Turno;
  hoy: string;
  alAgregar: (classId: string) => void;
  cerrar: () => void;
  conHorario?: boolean;
}) {
  // Las que el servidor rechazó después de leer: otra clase a esa hora, o ya pasó o cerró su reserva.
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [pasadas, setPasadas] = useState<ReadonlySet<string>>(() => new Set());
  const [hora, setHora] = useState<string | null>(() => horaInicial(cuadro.horas, pedida, turno));
  // La última que se eligió: si al guardar se tacha y se suelta, la coach no cambia de turno.
  const [ultima, setUltima] = useState(hora);
  const [elegida, setElegida] = useState<string | null>(null);
  // «Solo esta semana» (una clase extra) o «Todos los lunes» (entra al horario de siempre). Empieza en la de siempre.
  const [cada, setCada] = useState<Cada>('una');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  // Las horas con un intento que se quedó sin respuesta: pudo haberse guardado.
  const perdidas = useRef(new Set<string>());
  // Si la cerraron mientras guardaba, el resultado sale en un aviso y no aquí.
  const abierta = useHojaAbierta();
  const atras = useLoDeAtras(abierta);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = abierta;
    return () => {
      aLaVista.current = false;
    };
  }, [abierta]);

  const todas = conHorario && cada === 'todas';
  const horas = conTachadas(cuadro.horas, tomadas, pasadas);
  // La coach sigue al turno de la hora hasta que la persona elige una.
  const coachId = elegida ?? coachDelTurno(cuadro, hora ?? ultima);
  const coach = cuadro.coaches.find((c) => c.id === coachId) ?? null;

  // Con «Todos los lunes», antes de guardar: las fechas ya armadas que se quedan como están y, si lo hay, lo que no deja
  // guardar (spec §5). Sin respuesta o con un error sin detalle, no dice nada: al guardar, el servidor lo vuelve a revisar.
  const previa = useLectura(todas && hora && coach ? `${cuadro.fecha}|${hora}|${coach.id}` : null, () =>
    choquesAgregarAlHorarioAction({ date: cuadro.fecha, time: hora!, coachId: coach!.id }),
  );
  const choques = previa?.tipo === 'lista' ? textoChoques(previa.datos.choques) : null;
  const impide = previa?.tipo === 'lista' ? previa.datos.impide : previa?.tipo === 'error' && conDetalle(previa.mensaje) ? previa.mensaje : null;

  // Mientras guarda, lo elegido no cambia.
  const elegirHora = (t: string) => {
    if (ocupada.current) return;
    setHora(t);
    setUltima(t);
    setError(null);
  };
  const elegirCoach = (id: string) => {
    if (ocupada.current) return;
    setElegida(id);
    setError(null);
  };
  const elegirCada = (c: Cada) => {
    if (ocupada.current) return;
    setCada(c);
    setError(null);
  };
  const teclasCoach = useRejilla(
    cuadro.coaches.map((c) => ({ value: c.id, libre: true })),
    coachId,
    elegirCoach,
    guardando,
  );

  const agregar = () => {
    if (!hora || !coach || ocupada.current) return;
    ocupada.current = true;
    const time = hora;
    const siempre = todas;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = siempre
        ? await intentar(() => agregarAlHorarioAction({ date: cuadro.fecha, time, coachId: coach.id }))
        : await intentar(() => abrirClaseAction({ date: cuadro.fecha, time, coachId: coach.id }));
      if (r?.ok) {
        atras.alDia();
        if ('deshacer' in r.data) {
          const { classId, deshacer } = r.data;
          if (classId) alAgregar(classId);
          avisarListo(textoListoTodos({ dia: cuadro.fecha, time, coach: coach.short }), () => deshacerAgregarAlHorarioAction(deshacer));
        } else {
          const { classId } = r.data;
          alAgregar(classId);
          avisarListo(textoListoAgregar({ dia: cuadro.fecha, hoy, time, coach: coach.short }), () => deshacerClaseExtraAction({ classId }));
        }
        if (aLaVista.current) cerrar();
        return;
      }
      ocupada.current = false;
      const perdida = perdidas.current.has(time) ? time : undefined;
      if (!r) perdidas.current.add(time);
      // Pudo haberse guardado, o a esa hora ya hay una clase que el día de atrás no enseña.
      if (dejaVieja(r)) atras.quedoViejo();
      if (!aLaVista.current) {
        toast.error(noSeAgrego(r, perdida));
        return;
      }
      // «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.»: esa hora queda tachada, con su motivo, y se suelta.
      const tacha = r ? tachaComo(r) : null;
      if (tacha) {
        (tacha === 'paso' ? setPasadas : setTomadas)((s) => new Set(s).add(time));
        setHora(null);
      }
      setError(errorAlAgregar(r, perdida));
    });
  };

  // Efectos al elegir (vuelta 3): la hora del boleto entra con un pulso y el botón principal despierta.
  const boleto = useRef<HTMLDivElement>(null);
  useAlCambiar(hora, () => boleto.current?.querySelector('h3')?.animate(PULSO, { duration: 220, easing: CURVA_UI_CSS }));
  const despierta = useDespierta(hora !== null && coach !== null);

  const principal =
    !hora || !coach ? (
      // Se puede enfocar apagado: cuando la hora se tacha al guardar, el foco no se pierde. Apagado a .45
      // (`.d-hoja.c1a-ag .c-bt.pri[disabled]`, c1-a.css:102).
      <Button ref={despierta} disabled focusableWhenDisabled className="disabled:not-aria-busy:opacity-45 aria-disabled:not-aria-busy:opacity-45">
        {hora ? 'Elige quién la da' : 'Elige la hora'}
      </Button>
    ) : (
      <Button ref={despierta} onClick={agregar} loading={guardando}>
        {guardando ? (
          'Agregando…'
        ) : (
          <>
            {/* Celular: corto, porque el nombre ya va en «Quién la da · Cami» (D-55); computadora: con su nombre. */}
            <span className="lg:hidden">Agregar clase</span>
            <span className="hidden lg:inline">Agregar la clase con {coach.short}</span>
          </>
        )}
      </Button>
    );

  // Un solo renglón (c1-a.js:264-266): el error va en su lugar (`error`, con su triángulo; también lo que no deja guardar
  // «Todos los lunes»); si no, las fechas que se quedan como están; si no, que la coach no tiene cuenta; si no, ninguno.
  const sinCuenta = sinCuentaDe(coach);
  const { celular: enCelular, computadora: enComputadora } = coachesPorRenglon(cuadro.coaches.length);
  return (
    <>
      {/* Mientras guarda, sin ✕ (`Sheet`, `sinSalida`); lo demás del encabezado, el de la hoja. */}
      <CambiaEncabezado icono={null} centrado titulo={TITULO} sinSalida={!guardando} />
      <CuerpoHojaD33
        // 14 entre piezas en celular y 12 en ventana (c1-a.css:95 y 98). En ventana, 24 bajo los botones fijos (c1-a.css:98).
        className="gap-3.5 ventana:gap-3 ventana:[&>[data-botones='fijos']]:pb-6"
        boleto={
          // El título del boleto de 30 (`.b8-bol h3`, p8-clases.css:31), no de 32. Con «Todos los lunes», el día dice eso.
          <div ref={boleto} className="[&_h3]:text-[1.875rem]">
            <BoletoClase dia={todas ? todosLos(cuadro.fecha) : diaDeLaClase(cuadro.fecha, hoy)} hora={hora} coach={coach} />
          </div>
        }
        apoyo={
          choques !== null && todas
            ? [
                <Pie key="choques" icono={<Calendar />}>
                  {choques}
                </Pie>,
              ]
            : sinCuenta !== null
              ? [
                  <Pie key="cuenta" icono={<BellOff />}>
                    {noTieneCuenta(sinCuenta)}
                  </Pie>,
                ]
              : []
        }
        error={error ?? (todas ? impide : null)}
        // Sin «Mejor no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15).
        botones={<BotonesHoja enFila principal={principal} />}
      >
        {conHorario ? (
          // «Cada cuándo» (`.c1a-cada`, c1-a.css:88-91): al centro en ventana, a lo ancho en celular; 15 y 44 de alto (ya
          // los da la pista); 18 a los lados en tableta.
          <Pista
            options={opcionesCada(cuadro.fecha)}
            value={cada}
            onChange={elegirCada}
            label="Cada cuándo"
            disabled={guardando}
            className="self-stretch ventana:inline-flex ventana:w-auto ventana:self-center ventana:[container-type:normal] ventana:[&>button]:px-[1.125rem]"
          />
        ) : null}
        <Etiqueta>A qué hora</Etiqueta>
        <TiraDeHoras horas={horas} elegida={hora} alElegir={elegirHora} etiqueta="A qué hora" centro={ultima} quieta={guardando} />
        <Etiqueta>
          Quién la da{coach ? <span className="lg:hidden"> · {coach.short}</span> : null}
        </Etiqueta>
        {/*
          Todas en un renglón, como `agregar8` (b1-co5, p1-linea.css:227): hasta cinco en celular y seis en computadora
          (`coachesPorRenglon`); con más, renglones parejos.
        */}
        <div
          role="radiogroup"
          aria-label="Quién la da"
          aria-disabled={guardando || undefined}
          data-columnas={enComputadora}
          style={{ '--en-celular': enCelular, '--en-computadora': enComputadora } as CSSProperties}
          className="grid grid-cols-[repeat(var(--en-celular),minmax(0,1fr))] gap-2 lg:grid-cols-[repeat(var(--en-computadora),minmax(0,1fr))]"
        >
          {cuadro.coaches.map((c, i) => {
            const da = queDa(cuadro, c.id);
            return (
              <TarjetaCoach key={c.id} coach={c} on={c.id === coachId} etiqueta={`${c.short}, ${textoDa(da).toLowerCase()}`} alElegir={() => elegirCoach(c.id)} teclas={teclasCoach(i)}>
                {/* Computadora: su nombre y «Da la mañana» (sin sol ni luna, D-55, decisión 18). */}
                <b className="hidden max-w-full text-[0.9375rem] leading-[1.2] font-medium wrap-anywhere lg:block">{c.short}</b>
                <em className="hidden text-[0.75rem] leading-[1.2] text-muted-ink not-italic lg:block">{textoDa(da)}</em>
                {/* Celular: sin nombre; sol si da la mañana, luna si da la tarde y «Libre hoy» las demás (decisión del usuario del 2026-12-11). */}
                <em className="grid min-h-[1.375rem] place-items-center text-[0.8125rem] leading-[1.2] text-muted-ink not-italic lg:hidden">
                  {da === null ? (
                    textoDa(da)
                  ) : (
                    <span aria-hidden className="flex gap-0.5 text-em [&>svg]:size-5 [&>svg]:stroke-[1.8]">
                      {da !== 'tarde' ? <Sun /> : null}
                      {da !== 'manana' ? <Moon /> : null}
                    </span>
                  )}
                </em>
              </TarjetaCoach>
            );
          })}
        </div>
      </CuerpoHojaD33>
    </>
  );
}
```

  Para quien programa:
  - Si TypeScript no deja estrechar `r` por `'deshacer' in r.data` (las dos acciones dan tipos distintos), saca el `if (r?.ok)` a dos ramas por `siempre`, cada una con su `await intentar(...)` y su propio aviso.
  - `apoyo` pasa de un renglón fijo a una lista de cero o un renglón. Si `CuerpoHojaD33` pide al menos uno, revisa en `hoja-d33.tsx` cómo se pinta una lista vacía y pasa `[]`. «Ninguno» es un estado del dibujo: `c1-a.js:266`, el `''` final.
  - `APOYO_AGREGAR` ya no se importa aquí. Lo siguen usando `apoyo.ts` y su prueba, así que no se borra.

- [ ] **Paso 8: correr la prueba de la hoja.**

```
P exec vitest run tests/hoja-agregar.test.tsx tests/clases-agregar.test.ts tests/clases-apoyo.test.ts
```

Esperado: PASA.

- [ ] **Paso 9: «Agregar» al pie del día y el domingo, en `src/app/panel/clases/vista-semana.tsx`.** Solo se agregan renglones; lo que la línea A cambió en este archivo se queda.
  - En el import de `@/lib/panel/clases/agregar`, o uno nuevo si no hay: `import { domingoPorAgregar, seAgregaElDia } from '@/lib/panel/clases/agregar';`.
  - En `VistaSemana`, la línea `const { permisos, ventana, ir, yendo } = useContextoDeClases();` suma `ahora`: `const { permisos, ventana, ir, yendo, ahora } = useContextoDeClases();`. Si la línea A ya la cambió, solo se agrega `ahora`.
  - Debajo de `const pasada = viendo < lunesDeHoy;`:

```tsx
  // El domingo, si no sale en la semana (el estudio descansa) y aún se le puede agregar algo: «Agregar el domingo 13» arriba,
  // antes de las otras ligas (F2·1, elegido «liga arriba»; c1-a.js:133).
  const domingo = semana && !cargando && puedeAbrirClases(permisos) ? domingoPorAgregar(lunes, semana.dias.length, ahora, ventana) : null;
```

  - En el renglón de las ligas (`<div className="flex flex-wrap items-center gap-x-6">`), antes de `{viendo !== lunesDeHoy && (`:

```tsx
          {domingo && (
            // La liga del dibujo (`.c-tx` con su ícono, c1-a.js:133): como «Volver a esta semana».
            <Button variant="link" className="min-h-10 gap-1.5" aria-haspopup="dialog" onClick={() => abrirHoja({ tipo: 'agregar', dia: domingo })}>
              <Plus aria-hidden className="size-[1.125rem]" strokeWidth={1.8} /> Agregar el {elDia(domingo)}
            </Button>
          )}
```

  - En `TarjetaDelDia`, debajo de `const huecos = agrega ? (d.huecos ?? []) : [];`:

```tsx
  const { abrir } = useHojasDeClases();
  // «Agregar» al pie de cada día que no ha pasado ni está cerrado y que aún tiene horas (F2·1, elegido «renglón al pie»).
  const alPie = agrega && !diaCerrado(d, ahora) && seAgregaElDia(d.fecha, ahora, ventana);
```

  - Debajo de `<PieDelDia d={d} pasada={pasada} sinAbrir={sinAbrir} />`:

```tsx
      {alPie && (
        // `.c-tx.c1a-mp` (c1-a.css:66-67): a la izquierda, 28 de alto, -6 arriba y -4 abajo, letra 13; el + de 16 en tierra.
        <Button
          variant="link"
          className="-mt-1.5 -mb-1 min-h-7 gap-1.5 self-start text-[0.8125rem]!"
          aria-haspopup="dialog"
          aria-label={`Agregar una clase el ${elDia(d.fecha)}`}
          onClick={() => abrir({ tipo: 'agregar', dia: d.fecha })}
        >
          <Plus aria-hidden className="size-4 text-em" strokeWidth={1.8} /> Agregar
        </Button>
      )}
```

  `Plus`, `elDia`, `puedeAbrirClases`, `diaCerrado` y `useHojasDeClases` ya están importados en este archivo (renglones 4, 19, 23 y 43). `abrirHoja` ya existe en `VistaSemana` (renglón 131).

- [ ] **Paso 10: las pruebas de navegador.** No se corren aquí: corren en la CI.
  - Antes, busca las que cuentan botones dentro de una tarjeta de la semana y que ahora verían «Agregar»:

```
grep -n "tarjeta(page[^)]*)\.getByRole('button')\|getByRole('button', { name: /^Agregar\|name: 'Agregar' " tests/e2e/*.spec.ts
```

    Las de `clases-semana.spec.ts:93` y `:229` siguen bien: la semana pasada no tiene días por venir y la coach no tiene `clases.abrir`.
  - En `tests/e2e/clases-semana.spec.ts`, debajo de la prueba «agregar desde un hueco…»:

```ts
  test('«Agregar» al pie del día abre la hoja de ese día (crítica 1, F2·1)', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.agregar.dia) }));
    const pie = tarjeta(page, d.agregar.dia).getByRole('button', { name: `Agregar una clase el ${d.agregar.nombre}` });
    await expect(pie).toHaveText('Agregar');
    await pie.click();
    const hoja = page.getByRole('dialog', { name: 'Agregar una clase' });
    await expect(hoja.locator('[data-boleto]')).toContainText(d.agregar.nombre.replace(/^./, (l) => l.toUpperCase()));
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(hoja).toBeHidden();
  });
```

  - En `tests/e2e/clases-agregar.spec.ts`, al final:

```ts
test('«Todos los …»: la pista sale bajo el boleto y el boleto dice el día que se repite, sin guardar (crítica 1, F2·2)', async ({ page }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  const dia = d.agregar.nombre.split(' ')[0];
  const todos = `Todos los ${dia.endsWith('s') ? dia : `${dia}s`}`;
  const cada = h.getByRole('radiogroup', { name: 'Cada cuándo' });
  await expect(cada.getByRole('radio', { name: 'Solo esta semana' })).toBeChecked();
  await cada.getByRole('radio', { name: todos }).click();
  await expect(h.locator('[data-boleto]')).toContainText(todos);
  // Sin ícono arriba ni «Es solo esta vez…».
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toHaveCount(0);
  await h.getByRole('button', { name: 'Cerrar' }).click();
  await expect(h).toBeHidden();
});
```

    `abrirDesdeElDia` abre la hoja como Gerencia, que tiene `horario.editar`. Si en `scripts/e2e-prepare.ts` Gerencia no lo trae, usa `DUENA`.
    Guardar «Todos los …» no se prueba en el navegador: cambiaría el horario de siempre que leen las demás pruebas. Lo prueban Vitest y Postgres (B3).
  - Las tres líneas de `clases-agregar.spec.ts` (52, 129 y 234) que esperan cero «Es solo esta vez…» se quedan como están: siguen siendo ciertas.

- [ ] **Paso 11: correr lo tocado.**

```
P exec tsc --noEmit
P lint
P exec vitest run tests/hoja-agregar.test.tsx tests/clases-agregar.test.ts tests/clases-apoyo.test.ts tests/clases-semana.test.ts
```

Esperado: todo en verde. Si `tests/clases-semana.test.ts` no existe, quítalo del comando. Playwright, sin correr: lo corre la CI.

- [ ] **Paso 12: commit.**

```
git add src/lib/panel/clases/agregar.ts src/app/panel/clases/hoja-agregar.tsx src/app/panel/clases/vista-semana.tsx tests/clases-agregar.test.ts tests/hoja-agregar.test.tsx tests/e2e/clases-agregar.spec.ts tests/e2e/clases-semana.spec.ts
git commit -m "Clases: «Agregar» al pie de cada día y «Todos los lunes» en la hoja de agregar (crítica 1, F2)"
git log --format=%B -1 | grep -ci claude
```

Esperado del último: `0`.

---

### Preguntas para el usuario

Solo lo que ni la spec ni el dibujo deciden y se ve.

1. **«Abrir los domingos» (F3).** El dibujo abre el domingo con sus turnos vacíos. La spec dice que abre la hoja del turno. El plan sigue al dibujo (B2); cambiarlo a la spec es un renglón.
2. **Fechas que ya ven las alumnas.** Con «Todos los lunes», las fechas que las alumnas ya ven (después de la elegida y antes de «desde») no reciben la clase nueva. Nada en pantalla lo dice. ¿Basta así?
3. **Quinta coach por «Todos los …».** Si con la hora nueva un turno quedaría con cinco coaches, el servidor usa el mismo texto de Ajustes: «Son cuatro, lo más que caben en un turno.». ¿Sirve en Clases?
4. **Encime con la versión vigente.** Si la hora se encima con una clase del horario vigente (no solo de uno posterior), también sale «Ese turno ya cambia más adelante: agrégala desde Ajustes.». ¿O se prefiere otro texto para ese caso?
5. **«Deshacer» con el horario cambiado.** Si alguien cambió ese turno en Ajustes entre «Listo» y «Deshacer», sale «Alguien cambió esto mientras lo veías.» y no se deshace nada. ¿Está bien?
6. **Qué hace «Deshacer» con las clases.** Quita del todo las clases que nacieron del agregado (la extra y las de las fechas siguientes), como `deshacerClaseExtra`, en vez de dejarlas «canceladas por el horario». Así no queda rastro en Clases. ¿De acuerdo?

---

## Línea C · F5, F7 y F9

En esta línea, `<worktree>` es `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-cd-c` (rama `cd-c`). Las tareas van en fila: cada una sale de la punta de `reservas-critica-dibujo` después de traer la anterior. Sin navegador local: las pruebas de Playwright que se tocan se corren en la CI al cerrar la tanda.

| Id | Qué | Depende de | Archivos | Agente |
|---|---|---|---|---|
| C1 | F5 servidor: `seVendio`, «Volver a vender» al guardar, `eliminarPaquete` con candado, la venta que llega a la vez | Tanda 0 | `src/lib/equipo/paquetes.ts`, `src/lib/panel/ajustes/paquetes.ts`, `src/lib/booking/packages.ts`, `src/app/panel/ajustes/actions.ts`, `tests/equipo-paquetes.test.ts`, `tests/pg/paquetes-eliminar.pg.test.ts` (nuevo) | Opus high |
| C2 | F5 pantallas: lista sin pestañas con «Ya no se venden», la hoja con «Dejar de vender», «Volver a vender» y «Eliminar» | C1 | `src/app/panel/ajustes/paquetes/paquetes-vista.tsx`, `hoja-paquete.tsx`, `src/lib/panel/ajustes/paquetes.ts`, `tests/ajustes-paquetes-*.test.ts(x)`, `tests/e2e/paquetes.spec.ts`, `tests/e2e/capturas-ajustes-paquetes.spec.ts` | Opus high |
| C3 | F7: «Cerrar sesión» y «Cerrar en todos», dos botones iguales | C2 (fila de la línea) | `src/app/panel/cuenta/sessions-card.tsx`, `account-actions.tsx`, `tests/cuenta-sesiones.test.tsx` (nuevo), `tests/e2e/cuenta.spec.ts` | Opus high |
| C4 | F9, base: las dos preguntas de cancelar de Clases, listas para usarse fuera de Clases; el día con flechas, exportado | C3; **y que la línea A haya cerrado** si tocó `hoja-cancelar-clase.tsx` o `cancelar-reserva.tsx` (mirar con `git log` antes de empezar) | `src/app/panel/clases/hoja-cancelar-clase.tsx`, `cancelar-reserva.tsx`, `src/components/panel/hoja-reservar.tsx` | Opus high |
| C5 | F9: el atajo «Cancelar» del Inicio y su hoja de tres pasos | C4 | `src/app/panel/inicio/circulos.ts`, `hacer-algo.tsx`, `secciones.tsx`, `hoja-cancelar.tsx` (nuevo), `src/lib/panel/inicio-cancelar.ts` (nuevo), `tests/inicio-circulos.test.ts`, `tests/inicio-cancelar.test.ts` (nuevo), `tests/inicio-tableta.test.tsx`, `tests/e2e/inicio.spec.ts` | Opus high |

**Nombres compartidos:** C5 lee con `diaAction` (`diaParaEquipo`) y no usa `ClaseEquipo.abiertaSola` ni `cerrable`. Nombres nuevos que solo usa esta línea: `eliminarPaquete`, `eliminarPaqueteAction`, `VENDIDO_MIENTRAS`, `PaqueteAjuste.seVendio`, `CancelarClase`, `BoletoDeCancelar`, `DiaConFlechas`.

## Tanda 2 · C-final: F4

En esta tarea, `<worktree>` es `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-dibujo` (va sola, después de que A, B, C y D estén traídas).

| Id | Qué | Depende de | Archivos | Agente |
|---|---|---|---|---|
| C-final | F4: `AnchoPagina` (tope 1280) en todo el panel menos Cuenta y Avisos; en el día de computadora, «Mañana» y «Tarde» con sol y luna, y cuatro por renglón desde 1100 | Líneas A, B, C y D traídas | `src/components/kit/ancho-pagina.tsx` (nuevo), `src/components/kit/con-lado.tsx` (solo su comentario), `src/app/panel/page.tsx`, `clases/clases-vista.tsx`, `clases/loading.tsx`, `clases/vista-dia.tsx`, `alumnas/alumnas-vista.tsx`, `alumnas/loading.tsx`, `mi-perfil/my-profile.tsx`, `usuarios/users-view.tsx`, `usuarios/(personas)/loading.tsx`, `ajustes/ajustes-lista.tsx` y las 17 de Ajustes que hoy escriben `max-w-[1280px]`, `tests/ancho-pagina.test.tsx` (nuevo), `tests/e2e/clases-dia.spec.ts` | Opus high |

`AnchoPagina` es el nombre compartido de la tabla de la cabecera: se define aquí, tal cual.

---

### Tarea C1 · F5 servidor: eliminar, «Volver a vender» al guardar y `seVendio`

**Depende de:** tanda 0. **Turno:** Opus high (concurrencia y dinero). **Worktree:** `r-cd-c`.

**Archivos:**
- Modificar: `src/lib/panel/ajustes/paquetes.ts` (el texto `VENDIDO_MIENTRAS`, que la hoja compara; este archivo no lleva nada del servidor).
- Modificar: `src/lib/equipo/paquetes.ts` (tipo, lectura, `cambioPaqueteSchema`, `cambiarPaquete`, `eliminarPaquete`).
- Modificar: `src/lib/booking/packages.ts:26` (la venta lee el paquete con `for key share`).
- Modificar: `src/app/panel/ajustes/actions.ts:12` y `:131-143` (`eliminarPaqueteAction`).
- Probar: `tests/equipo-paquetes.test.ts` (Vitest con PGlite) y `tests/pg/paquetes-eliminar.pg.test.ts` (nuevo, Postgres real).

**Se queda, con motivo:**
- La única FK hacia `package_type` es `student_package.type_id` (`src/db/schema/booking.ts:213-215`, `on delete restrict`); `package_sale` apunta a `student_package`. No hay otra tabla que borrar ni que revisar.
- `ponerALaVenta` sigue igual: «Dejar de vender» de la hoja y «Volver a vender» del renglón de la lista la usan.
- La web: las cuatro acciones de paquetes ya van con `conLaWeb` (`actions.ts:134-143`); la nueva también.

**Por qué el cambio en `grantPackageTx`.** Sin él hay una ventana: la venta lee el paquete sin candado, el borrado toma la fila y la borra, y el `insert` de la venta choca con la FK y sale «Algo salió mal». Con `for key share` la venta toma la fila al leerla (el mismo candado que ya tomaba la FK al insertar, solo antes): si el borrado va primero, la venta espera y luego no encuentra el paquete («Ese paquete no existe.»); si la venta va primero, el borrado espera y luego ve lo vendido (`VENDIDO_MIENTRAS`). `for key share` no choca con los `update` de `cambiarPaquete`, `quitarRecomendado` ni `reordenar` (son `no key update`).

- [ ] **Paso 1: las pruebas que fallan (Vitest).**

En `tests/equipo-paquetes.test.ts`:
- Al import de la línea 11, sumar `MUESTRA_NO_SE_ELIMINA`:

```ts
import { MUESTRA_NO_RECOMENDADA, MUESTRA_NO_SE_ELIMINA, MUESTRA_UNA_CLASE, NOMBRE_REPETIDO, NOMBRE_REPETIDO_FUERA, NO_PAQUETE, SIN_PRECIO, type LecturaPaquetes, type PaqueteAjuste } from '@/lib/equipo/paquetes';
```
- Debajo, un import nuevo:

```ts
import { VENDIDO_MIENTRAS } from '@/lib/panel/ajustes/paquetes';
```
- Después de `const ponerALaVenta = red(paquetes.ponerALaVenta);` (línea 37):

```ts
const eliminarPaquete = red(paquetes.eliminarPaquete);
```
- Al final del archivo:

```ts
describe('se vendió alguna vez (crítica 1, F5): de eso depende «Eliminar»', () => {
  it('el nuevo no; el vendido sí, también cuando ya venció y nadie lo tiene', async () => {
    const { id } = await crearPaquete(db, g, NUEVO, NOW);
    expect((await leerPaquetes(db, g, NOW)).paquetes.find((p) => p.id === id)).toMatchObject({ seVendio: false, alumnas: 0 });
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '3', 60000);
    expect(de(await leerPaquetes(db, g, NOW), '3 clases')).toMatchObject({ seVendio: true, alumnas: 1 });
    await db.update(studentPackage).set({ expiresOn: '2026-01-01' }).where(eq(studentPackage.studentId, ana));
    expect(de(await leerPaquetes(db, g, NOW), '3 clases')).toMatchObject({ seVendio: true, alumnas: 0 });
    expect(de(await leerPaquetes(db, g, NOW), '12 clases').seVendio).toBe(false);
  });
});

describe('eliminar un paquete (crítica 1, F5)', () => {
  it('uno que nunca se vendió se borra, con su renglón en la bitácora; si era el recomendado, ya no queda ninguno', async () => {
    const { id } = await crearPaquete(db, g, { ...NUEVO, recomendado: true }, NOW);
    const l = await eliminarPaquete(db, g, { id }, NOW);
    expect(l.paquetes.map((p) => p.nombre)).not.toContain('Promo');
    expect(l.paquetes.some((p) => p.recomendado)).toBe(false);
    expect(await db.select().from(packageType).where(eq(packageType.id, id))).toEqual([]);
    expect(await bitacora('paquete.eliminar')).toEqual(['Eliminó el paquete Promo']);
    for (const s of await todaLaBitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
  });

  it('uno que ya se vendió no se borra, aunque ya no se venda', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '3', 60000);
    const tres = de(await leerPaquetes(db, g, NOW), '3 clases');
    await ponerALaVenta(db, g, { id: tres.id, aLaVenta: false, marca: tres.marca }, NOW);
    await expect(eliminarPaquete(db, g, { id: tres.id }, NOW)).rejects.toThrow(VENDIDO_MIENTRAS);
    expect(await db.select().from(packageType).where(eq(packageType.id, tres.id))).toHaveLength(1);
    expect(await bitacora('paquete.eliminar')).toEqual([]);
  });

  it('la clase muestra nunca, aunque nadie la haya tomado; Recepción no elimina; uno que ya no existe, su texto', async () => {
    const muestra = (await leerPaquetes(db, g, NOW)).paquetes.find((p) => p.muestra)!;
    expect(muestra.seVendio).toBe(false);
    await expect(eliminarPaquete(db, g, { id: muestra.id }, NOW)).rejects.toThrow(MUESTRA_NO_SE_ELIMINA);
    const { id } = await crearPaquete(db, g, NUEVO, NOW);
    await expect(eliminarPaquete(db, r, { id }, NOW)).rejects.toThrow(SIN_PERMISO);
    await eliminarPaquete(db, g, { id }, NOW);
    await expect(eliminarPaquete(db, g, { id }, NOW)).rejects.toThrow(NO_PAQUETE);
    await expect(eliminarPaquete(db, g, { id: 'no-es-un-id' }, NOW)).rejects.toThrow(NO_PAQUETE);
    expect(await db.select().from(packageType)).toHaveLength(4);
  });
});

describe('volver a vender desde la hoja: guarda lo cambiado y lo pone a la venta en un solo paso (crítica 1, F5)', () => {
  const fuera = async () => {
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    return de(await ponerALaVenta(db, g, { id: p.id, aLaVenta: false, marca: p.marca }, NOW), '3 clases');
  };

  it('con otro precio: a la venta y con ese precio; la bitácora dice las dos cosas', async () => {
    const p = await fuera();
    const l = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 65000, aLaVenta: true }, NOW);
    expect(de(l, '3 clases')).toMatchObject({ aLaVenta: true, precioCents: 65000 });
    expect(await bitacora('paquete.a_la_venta')).toEqual(['Volvió a vender 3 clases']);
    expect(await bitacora('paquete.cambiar')).toHaveLength(1);
    expect((await bitacora('paquete.cambiar'))[0]).toMatch(/^Cambió 3 clases: el precio de /);
  });

  it('sin nada distinto, solo vuelve a venderse', async () => {
    const p = await fuera();
    const l = await cambiarPaquete(db, g, { ...hoja(p), aLaVenta: true }, NOW);
    expect(de(l, '3 clases').aLaVenta).toBe(true);
    expect(await bitacora('paquete.cambiar')).toEqual([]);
    expect(await bitacora('paquete.a_la_venta')).toEqual(['Volvió a vender 3 clases']);
  });

  it('con la marca de antes choca y no pone nada a la venta', async () => {
    const p = await fuera();
    await expect(cambiarPaquete(db, g, { ...hoja(p), marca: 'vieja', aLaVenta: true }, NOW)).rejects.toMatchObject({ code: 'conflict' });
    expect(de(await leerPaquetes(db, g, NOW), '3 clases').aLaVenta).toBe(false);
  });

  it('a uno que ya se vende no le hace nada de más', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    await cambiarPaquete(db, g, { ...hoja(p), aLaVenta: true }, NOW);
    expect(await bitacora('paquete.a_la_venta')).toEqual([]);
  });
});
```

- [ ] **Paso 2: correrlas y verlas fallar.**

`P exec vitest run tests/equipo-paquetes.test.ts`
Esperado: FALLA. `paquetes.eliminarPaquete` no existe (`red(undefined)`), `MUESTRA_NO_SE_ELIMINA` y `VENDIDO_MIENTRAS` son `undefined`, y `seVendio` no viene en la lectura.

- [ ] **Paso 3: el código.**

En `src/lib/panel/ajustes/paquetes.ts`, al final:

```ts
/**
 * Alguien compró el paquete entre que se abrió la pregunta y «Sí, eliminarlo» (crítica 1, F5; aprobado con la spec el
 * 2026-12-15). Lo dice el servidor (`eliminarPaquete`) y la hoja lo reconoce para dejar de ofrecer «Eliminar».
 */
export const VENDIDO_MIENTRAS = 'Alguien acaba de comprarlo: ya no se puede eliminar.';
```

En `src/lib/equipo/paquetes.ts`:

1. El comentario de arriba (líneas 18-26): cambiar «Un paquete no se borra: se deja de vender (`visible`) y se vuelve a vender.» por:

```ts
 * Ajustes › Paquetes (dibujo del bloque 3, p7 y p8; plan de la 2b, rama 2, decisión 3). Un paquete se deja de vender
 * (`visible`) y se vuelve a vender; solo uno que nunca se vendió y no es la clase muestra se puede eliminar (crítica 1, F5).
```
(el resto del comentario se queda).

2. Import nuevo, debajo de `import { joinEs } from '@/lib/text';`:

```ts
import { VENDIDO_MIENTRAS } from '@/lib/panel/ajustes/paquetes';
```
(`lib/panel/ajustes/paquetes.ts` solo importa de aquí el tipo `PaqueteAjuste`, con `import type`: no hay vuelta en tiempo de ejecución.)

3. Debajo de `export const MUESTRA_NO_RECOMENDADA = …;`:

```ts
/** La clase muestra es fija (2b): se deja de vender, pero no se elimina (crítica 1, F5). */
export const MUESTRA_NO_SE_ELIMINA = 'La clase muestra no se elimina.';
```

4. En `cambioPaqueteSchema`, después de `con: …optional(),`:

```ts
  /**
   * «Volver a vender» de la hoja (crítica 1, F5; spec §8): además de guardar lo escrito, lo pone a la venta en la misma
   * transacción. Solo `true`: dejar de vender va por `ponerALaVenta`, que pregunta antes.
   */
  aLaVenta: z.literal(true, { error: REVISA }).optional(),
```

5. Debajo de `export const ventaPaqueteSchema = …;`:

```ts
export const eliminarPaqueteSchema = z.object({ id: z.guid({ error: NO_PAQUETE }) });
```

6. En `PaqueteAjuste`, después de `alumnas: number;`:

```ts
  /** Alguna vez se vendió o se dio (hay un `student_package` de este tipo, en cualquier estado): ya no se puede eliminar. */
  seVendio: boolean;
```

7. En `paquetesDe`, cambiar las dos últimas líneas (`const cuantas = …` y el `return`) por:

```ts
  const cuantas = new Map(tienen.map((x) => [x.typeId, Number(x.n)]));
  // Vendido alguna vez, en cualquier estado (vencido, en fila, de cortesía): de eso depende «Eliminar».
  const vendidos = new Set((await db.selectDistinct({ typeId: studentPackage.typeId }).from(studentPackage)).map((x) => x.typeId));
  return filas.map((t, i) => ({
    id: t.id, ...pieza(t), muestra: t.isTrial, orden: i + 1, alumnas: cuantas.get(t.id) ?? 0, seVendio: vendidos.has(t.id), marca: marcaDe(pieza(t)),
  }));
```

8. En `cambiarPaquete`, el comentario de arriba suma «Con `aLaVenta`, también lo pone a la venta (el «Volver a vender» de la hoja).», y dentro de la transacción, justo antes de `return t.validityDays;`:

```ts
    if (d.aLaVenta && !t.visible) {
      await tx.update(packageType).set({ visible: true, updatedAt: now }).where(eq(packageType.id, t.id));
      await logAudit(tx, { actorId: e.id, action: 'paquete.a_la_venta', entity: 'paquete', entityId: t.id, summary: `Volvió a vender ${datos.nombre}` });
    }
```
(`datos` ya está definido arriba; la marca de `paraCambiar` ya cuenta `aLaVenta`, así que con la marca de antes choca antes de llegar aquí.)

9. Al final del archivo:

```ts
/**
 * Eliminar un paquete (crítica 1, F5; spec §8): solo uno que nunca se vendió (ningún `student_package` de ese tipo, en
 * ningún estado) y que no es la clase muestra. Con el candado de paquetes y la fila tomada (`for update`): una venta que ya
 * lo leyó lo tiene con `for key share` (`grantPackageTx`) y aquí se espera a que termine; al seguir, ve lo vendido y no
 * borra (`VENDIDO_MIENTRAS`). Una venta que llega después espera al borrado y ya no lo encuentra. La FK `restrict` de
 * `student_package.type_id` es el respaldo. Si era el recomendado, ya no queda ninguno. Sin marca: no hay nada que pisar.
 */
export async function eliminarPaquete(db: Db, e: Equipo, raw: z.input<typeof eliminarPaqueteSchema>, now: Date): Promise<LecturaPaquetes> {
  puede(e, 'paquetes.editar');
  const d = parseInput(eliminarPaqueteSchema, raw);
  await inBookingTx(db, async (tx) => {
    await candado(tx);
    const [t] = await tx.select().from(packageType).where(eq(packageType.id, d.id)).for('update');
    if (!t) throw new UserFacingError(NO_PAQUETE);
    if (t.isTrial) throw new UserFacingError(MUESTRA_NO_SE_ELIMINA);
    const [vendido] = await tx.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.typeId, t.id)).limit(1);
    if (vendido) throw new UserFacingError(VENDIDO_MIENTRAS);
    await tx.delete(packageType).where(eq(packageType.id, t.id));
    await logAudit(tx, { actorId: e.id, action: 'paquete.eliminar', entity: 'paquete', entityId: t.id, summary: `Eliminó el paquete ${t.name}` });
  });
  return lectura(db, e, now);
}
```

En `src/lib/booking/packages.ts`, línea 26:

```ts
  // Con `for key share` (el mismo candado que la FK toma al insertar, pero desde aquí): si el paquete se está eliminando, se
  // espera y luego ya no está («Ese paquete no existe.»), en vez de chocar con la FK al insertar (crítica 1, F5).
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey)).for('key share');
```

En `src/app/panel/ajustes/actions.ts`:
- Línea 12:

```ts
import { cambiarPaquete, cambioPaqueteSchema, crearPaquete, datosPaqueteSchema, eliminarPaquete, eliminarPaqueteSchema, leerPaquetes, ponerALaVenta, ventaPaqueteSchema } from '@/lib/equipo/paquetes';
```
- El comentario de `ponerALaVentaAction` pasa a `/** Dejar de vender (la pregunta de la hoja) o volver a vender (el renglón de «Ya no se venden»). */`, y debajo de esa acción:

```ts
/** «Eliminar» un paquete que nunca se vendió; la web se reconstruye, como al cambiarlo (crítica 1, F5). */
export async function eliminarPaqueteAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => eliminarPaquete(db, e, entrada(eliminarPaqueteSchema, input), new Date()), 'eliminarPaqueteAction')));
}
```

Las pruebas con un `PaqueteAjuste` escrito a mano piden ahora `seVendio` (`tsc`). Sumar `seVendio: false,` después de `alumnas: …,` en:
- `tests/ajustes-paquetes-pantalla.test.ts:6` (`paq`);
- `tests/ajustes-paquetes-cargando.test.tsx:40`;
- `tests/ajustes-paquetes-vista.test.tsx:10` (`fuera`; C2 lo vuelve a tocar).

- [ ] **Paso 4: correrlas y verlas pasar.**

`P exec vitest run tests/equipo-paquetes.test.ts tests/ajustes-paquetes-pantalla.test.ts tests/ajustes-paquetes-cargando.test.tsx tests/ajustes-paquetes-vista.test.tsx tests/panel-ajustes-venta-acciones.test.ts`
Esperado: PASA todo.

- [ ] **Paso 5: la prueba que falla con Postgres real (la venta a la vez).**

Crear `tests/pg/paquetes-eliminar.pg.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { packageSale, packageType, studentPackage } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { crearPaquete, eliminarPaquete } from '@/lib/equipo/paquetes';
import { venderEnTx, venderPaquete } from '@/lib/equipo/ventas';
import { VENDIDO_MIENTRAS } from '@/lib/panel/ajustes/paquetes';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/*
 * Crítica 1, F5: eliminar un paquete mientras alguien lo vende. Cada caso crea su paquete (nunca vendido) y su alumna. El
 * `hold` de cada caso es otra conexión que deja algo a medias: una venta sin terminar, la alumna tomada o un borrado sin
 * terminar. Lo que se pide: o se vende o se elimina, nunca las dos, y nunca «Algo salió mal» por la FK.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-12-09', '10:00');
const PRECIO = 100000;

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });

/** Un paquete nuevo, que nunca se vendió, con su llave (la venta va por llave). */
async function paqueteNuevo(nombre: string) {
  const { id } = await crearPaquete(ctx.db, gerencia, { nombre, subtitulo: '', precioCents: PRECIO, clases: 5, vigenciaDias: 30, recomendado: false }, NOW);
  const [t] = await ctx.db.select({ key: packageType.key }).from(packageType).where(eq(packageType.id, id));
  return { id, key: t.key };
}
const existe = async (id: string) => (await ctx.db.select({ id: packageType.id }).from(packageType).where(eq(packageType.id, id))).length === 1;
const vendidos = async (studentId: string) => ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId));

describe('eliminar un paquete mientras se vende (crítica 1, F5)', () => {
  it('la venta va primero y no ha terminado: eliminar espera y luego no borra («Alguien acaba de comprarlo…»)', async () => {
    const p = await paqueteNuevo('Carrera venta primero');
    const studentId = await makeStudent(ctx.db, 'Valeria');
    const vio = await vioDe(ctx.db, p.key);
    const vendeSinTerminar = (tx: Tx) => venderEnTx(tx, recepcion, { studentId, ventaId: randomUUID(), typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW);
    const [r] = await overlap(vendeSinTerminar, [() => eliminarPaquete(ctx.newDb(), gerencia, { id: p.id }, NOW)]);
    expect(motivo(r)).toBe(VENDIDO_MIENTRAS);
    expect(await existe(p.id)).toBe(true);
    expect(await vendidos(studentId)).toHaveLength(1);
  });

  it('se elimina mientras la venta espera a la alumna: la venta ya no lo encuentra y no cobra nada', async () => {
    const p = await paqueteNuevo('Carrera alumna tomada');
    const studentId = await makeStudent(ctx.db, 'Renata');
    const ventaId = randomUUID();
    const vio = await vioDe(ctx.db, p.key);
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW);
    const eliminar = () => eliminarPaquete(ctx.db, gerencia, { id: p.id }, NOW);
    const [r] = await conCambioEnMedio<unknown>(holdStudent(studentId), [vender], eliminar, []);
    expect(motivo(r)).toBe('Ese paquete no existe.');
    expect(await existe(p.id)).toBe(false);
    expect(await vendidos(studentId)).toEqual([]);
    expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId))).toEqual([]);
  });

  it('el borrado va a medias cuando la venta lo lee: la venta espera y dice «Ese paquete no existe.», no choca con la FK', async () => {
    const p = await paqueteNuevo('Carrera borrado a medias');
    const studentId = await makeStudent(ctx.db, 'Julieta');
    const vio = await vioDe(ctx.db, p.key);
    const borraSinTerminar = (tx: Tx) => tx.delete(packageType).where(eq(packageType.id, p.id));
    const [r] = await overlap(borraSinTerminar, [() => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId: randomUUID(), typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW)]);
    expect(motivo(r)).toBe('Ese paquete no existe.');
    expect(await existe(p.id)).toBe(false);
    expect(await vendidos(studentId)).toEqual([]);
  });

  it('en carrera libre: o se vende o se elimina, nunca las dos y nunca un error de la base', async () => {
    for (let i = 0; i < 8; i++) {
      const p = await paqueteNuevo(`Carrera libre ${i}`);
      const studentId = await makeStudent(ctx.db, `Libre ${i}`);
      const vio = await vioDe(ctx.db, p.key);
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId: randomUUID(), typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW);
      const eliminar = () => eliminarPaquete(ctx.newDb(), gerencia, { id: p.id }, NOW);
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [vender, eliminar] : [eliminar, vender];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const venta = r[ops.indexOf(vender)];
      const borrado = r[ops.indexOf(eliminar)];
      expect([venta.status, borrado.status].filter((s) => s === 'fulfilled')).toHaveLength(1);
      if (venta.status === 'fulfilled') {
        expect(motivo(borrado)).toBe(VENDIDO_MIENTRAS);
        expect(await existe(p.id)).toBe(true);
      } else {
        expect(motivo(venta)).toMatch(/^Ese paquete (no existe|ya no se vende)\.$/);
        expect(await existe(p.id)).toBe(false);
        expect(await vendidos(studentId)).toEqual([]);
      }
      await ctx.closeExtras();
    }
  });
});
```

- [ ] **Paso 6: correrla.**

Primero, sin el cambio de `packages.ts:26` (con `git stash push src/lib/booking/packages.ts`), `P test:pg -- tests/pg/paquetes-eliminar.pg.test.ts`.
Esperado: el tercer caso FALLA (la venta sale con el error de la FK, no con «Ese paquete no existe.»). Luego `git stash pop` y otra vez:
Esperado: PASA todo. Si no hay Docker o no hay 6 GB libres, se sigue con el paso 7 y esta corrida se hace antes de la tarea C2 (anotarlo en el estado).

- [ ] **Paso 7: tipos, lint y lo de alrededor.**

`P exec tsc --noEmit` y `P lint`: limpios.
`P exec vitest run tests/booking tests/equipo-ventas.test.ts tests/alumna-precios.test.ts` (lo que vende y da paquetes): PASA. Si alguno de esos archivos no existe, `P exec vitest run -t "paquete"`.

- [ ] **Paso 8: commit.**

```
git -C <worktree> add src/lib/equipo/paquetes.ts src/lib/panel/ajustes/paquetes.ts src/lib/booking/packages.ts src/app/panel/ajustes/actions.ts tests/equipo-paquetes.test.ts tests/pg/paquetes-eliminar.pg.test.ts tests/ajustes-paquetes-pantalla.test.ts tests/ajustes-paquetes-cargando.test.tsx tests/ajustes-paquetes-vista.test.tsx
git -C <worktree> commit -m "Crítica 1, F5: eliminar un paquete que nunca se vendió y volver a venderlo al guardar"
git -C <worktree> log --format=%B -1 | grep -ci claude
```
Esperado del último: `0`.

---

### Tarea C2 · F5 pantallas: «Ya no se venden» y la hoja con sus ligas

**Depende de:** C1. **Turno:** Opus high (pantalla con dibujo). **Worktree:** `r-cd-c`.

**Dibujo:** vuelta 2, grupo 3 (manda sobre las pestañas de la vuelta 1): `c1cDes` y `c1cPaq`, `fuente\c1-c.js:162-182`; `.c1c-des` a `.c1c-dsc`, `c1-c.css:18-28` y `:36`. Vuelta 1, grupos F5·2 y F5·3: `c1bFuera`, `c1bHoja` y `c1bBorra`, `fuente\c1-b.js:34-69`; `.c1b-tab`, `.c1b-lgs`, `.c1b-lg` y `.b3-pq small.c1b-tie`, `c1-b.css:12-22`.

**Archivos:**
- Modificar: `src/lib/panel/ajustes/paquetes.ts` (textos y `bajoTituloDe`).
- Modificar: `src/app/panel/ajustes/paquetes/paquetes-vista.tsx`.
- Modificar: `src/app/panel/ajustes/paquetes/hoja-paquete.tsx`.
- Probar: `tests/ajustes-paquetes-pantalla.test.ts`, `tests/ajustes-paquetes-vista.test.tsx`.
- Poner al día (CI): `tests/e2e/paquetes.spec.ts`, `tests/e2e/capturas-ajustes-paquetes.spec.ts`.

**Se queda, con motivo:**
- `senaDe` y `TEXTO_SENA` no cambian: en la lista de arriba solo van los que se venden y la de abajo no lleva seña (`c1bFuera`), así que «No se vende» ya no sale, pero la función sigue diciendo lo mismo.
- El lápiz de «Ya no se venden» se llama «Cambiar <nombre>», como el de arriba: abre la misma hoja, que cambia el paquete. El JS del dibujo le pone «Ver»; no se ve en pantalla y así el lector oye lo mismo en las dos tablas.
- Tarjetas o tabla con el mismo corte de la lista de arriba (`@min-[42rem]`, 672 de contenedor). El dibujo corta por el ancho de pantalla (720): en los anchos dibujados (390, 600, 768, 1024, 1280, 1440) da lo mismo.
- La pregunta de dejar de vender (`quitar`) y la de los Términos no cambian.

- [ ] **Paso 1: las pruebas que fallan.**

En `tests/ajustes-paquetes-pantalla.test.ts`, al final:

```ts
describe('Paquetes que ya no se venden y eliminar (crítica 1, F5)', () => {
  it('cuántas lo tienen, corto, para la lista de abajo', () => {
    expect(P.tienenTexto(0)).toBe('Nadie lo tiene');
    expect(P.tienenTexto(1)).toBe('1 lo tiene');
    expect(P.tienenTexto(4)).toBe('4 lo tienen');
  });
  it('bajo el título de uno que ya no se vende: lo usan hasta que venza', () => {
    expect(P.bajoTituloDe(paq({ aLaVenta: false, alumnas: 4 }))).toBe('4 alumnas lo usan hasta que venza.');
    expect(P.bajoTituloDe(paq({ aLaVenta: false, alumnas: 1 }))).toBe('1 alumna lo usa hasta que venza.');
    expect(P.bajoTituloDe(paq({ aLaVenta: false, alumnas: 0 }))).toBeUndefined();
    expect(P.bajoTituloDe(paq({ aLaVenta: false, muestra: true, alumnas: 2 }))).toBe('Es la clase muestra · 2 alumnas lo usan hasta que venza.');
  });
  it('«Eliminar» solo si nunca se vendió y no es la clase muestra', () => {
    expect(P.puedeEliminar(paq())).toBe(true);
    expect(P.puedeEliminar(paq({ seVendio: true }))).toBe(false);
    expect(P.puedeEliminar(paq({ muestra: true }))).toBe(false);
  });
  it('la pregunta y su «Listo»', () => {
    expect(P.preguntaEliminar('Promoción de verano')).toBe('¿Eliminar promoción de verano?');
    expect(P.SE_BORRA).toBe('Se borra para siempre.');
    expect(P.listoEliminado('Promoción de verano')).toBe('Listo. Promoción de verano ya no existe.');
    expect(P.YA_NO_SE_VENDEN).toBe('Ya no se venden');
  });
});
```

En `tests/ajustes-paquetes-vista.test.tsx`:
- El `vi.mock` de las acciones (línea 6):

```ts
vi.mock('@/app/panel/ajustes/actions', () => ({ crearPaqueteAction: vi.fn(), cambiarPaqueteAction: vi.fn(), ponerALaVentaAction: vi.fn(), eliminarPaqueteAction: vi.fn(), paquetesAction: vi.fn() }));
```
- En el primer `it`, cambiar `expect(html).toContain('No se vende');` por:

```ts
    // Debajo, «Ya no se venden» con su número, cerrada: la lista no está hasta que se abre (crítica 1, F5).
    expect(html).toContain('Ya no se venden');
    expect(html).toMatch(/aria-expanded="false"/);
    expect(html).not.toContain('No se vende');
    expect(html).not.toContain('Volver a vender');
```
  y el `toContain('Promoción de enero')` de ese mismo `it` por `expect(html).not.toContain('Promoción de enero');` (está dentro de la lista cerrada).
- Al final, un `describe` nuevo:

```ts
describe('«Ya no se venden» (crítica 1, F5, vuelta 2)', () => {
  const vende: PaqueteAjuste = { ...fuera, id: 'b', nombre: '12 clases', aLaVenta: true, alumnas: 14 };
  it('los que se venden arriba, sin pestañas; los otros, abajo y cerrados, con su número', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [vende, fuera, { ...fuera, id: 'c', nombre: '20 clases' }], puedeCambiar: true }} conTerminos={false} />);
    expect(html).not.toContain('role="tab"');
    expect(html.indexOf('12 clases')).toBeLessThan(html.indexOf('Ya no se venden'));
    expect(html).toMatch(/Ya no se venden<\/b><span[^>]*>2<\/span>/);
    expect(html).not.toContain('20 clases');
  });
  it('sin ninguno que no se venda, no sale', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [vende], puedeCambiar: true }} conTerminos={false} />);
    expect(html).not.toContain('Ya no se venden');
  });
});
```

- [ ] **Paso 2: correrlas y verlas fallar.**

`P exec vitest run tests/ajustes-paquetes-pantalla.test.ts tests/ajustes-paquetes-vista.test.tsx`
Esperado: FALLA (`P.tienenTexto` no existe; la vista aún pinta «No se vende»).

- [ ] **Paso 3: los textos.**

En `src/lib/panel/ajustes/paquetes.ts`:
- `bajoTituloDe` queda así:

```ts
/**
 * Bajo el título (p3-linea.js:197): lo nuevo se vende al guardarlo; lo que ya tienen no cambia. Uno que ya no se vende,
 * «lo usan hasta que venza» (`c1bHoja`, c1-b.js:61). Sin alumnas, nada que decir.
 */
export function bajoTituloDe(p: PaqueteAjuste | null): string | undefined {
  if (!p) return 'Se empieza a vender al guardarlo.';
  if (p.alumnas === 0) return p.muestra ? 'Es la clase muestra.' : undefined;
  const tienen = !p.aLaVenta
    ? p.alumnas === 1
      ? '1 alumna lo usa hasta que venza.'
      : `${p.alumnas} alumnas lo usan hasta que venza.`
    : p.alumnas === 1
      ? '1 alumna lo tiene hoy; lo suyo no cambia.'
      : `${p.alumnas} alumnas lo tienen hoy; lo suyo no cambia.`;
  return p.muestra ? `Es la clase muestra · ${tienen}` : tienen;
}
```
- Al final (junto a `VENDIDO_MIENTRAS`):

```ts
/** La lista de abajo (`c1cDes`, c1-c.js:162-164): siempre cerrada al abrir la página y no sale si está vacía. */
export const YA_NO_SE_VENDEN = 'Ya no se venden';
/** Cuántas lo tienen, corto (`c1bTienen`, c1-b.js:34): en la tarjeta de uno que ya no se vende. */
export const tienenTexto = (n: number) => (n === 0 ? 'Nadie lo tiene' : n === 1 ? '1 lo tiene' : `${n} lo tienen`);
/** «Eliminar» solo en uno que nunca se vendió y que no es la clase muestra (spec §8). */
export const puedeEliminar = (p: Pick<PaqueteAjuste, 'muestra' | 'seVendio'>) => !p.muestra && !p.seVendio;
/** La pregunta de eliminar (`c1bBorra`, c1-b.js:66-69): se pierde, así que pregunta con su «No…» y sin ✕ (D-69). */
export const preguntaEliminar = (nombre: string) => `¿Eliminar ${minuscula(nombre)}?`;
export const SE_BORRA = 'Se borra para siempre.';
export const listoEliminado = (nombre: string) => `Listo. ${nombre} ya no existe.`;
```

- [ ] **Paso 4: la lista (`paquetes-vista.tsx`).**

1. Imports:

```ts
import { ChevronDown, CircleX, Globe, Lock, Pencil, Plus, Sparkle, Star, Ticket, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/kit/empty-state';
import { Entra } from '@/components/kit/entra';
import { Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import type { LecturaPaquetes, PaqueteAjuste } from '@/lib/equipo/paquetes';
import { formatMXN } from '@/lib/formato-dinero';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import {
  DONDE_SALEN,
  SOLO_GERENCIA,
  TEXTO_SENA,
  VACIO_TITULO,
  YA_NO_SE_VENDEN,
  clasesTexto,
  costoPorClase,
  detalleDe,
  listoOtraVez,
  senaDe,
  tienenTexto,
  vacioTexto,
  vigenciaTexto,
  type Sena,
} from '@/lib/panel/ajustes/paquetes';
import { cn } from '@/lib/utils';
import { ponerALaVentaAction } from '../actions';
import { HojaPaquete } from './hoja-paquete';
import { CELDA, TITULO, TITULOS } from './tabla-clases';
```

2. Borrar la constante `APAGADO` y su comentario (ya no hay apagados en la lista: los que no se venden van abajo), y en `Vitrina` y `Tabla` quitar `!p.aLaVenta && APAGADO` de sus `cn`.

3. El comentario de `PaquetesVista` y su cuerpo:

```tsx
/**
 * Paquetes (p7 y p8; crítica 1, F5, vuelta 2). Arriba los que se venden: con menos de 672 de contenedor, en tarjetas como
 * las ve la alumna; con más, en tabla con el costo por clase. Debajo de todo, «Ya no se venden» con su número, siempre
 * cerrada al abrir y sin pestañas (`c1cPaq`, c1-c.js:166-182); sin ninguno, no sale. Recepción, sin botones (spec 9).
 * Sin ninguno a la venta, el tropiezo del dibujo y, debajo, «Ya no se venden».
 */
export function PaquetesVista({ lectura, conTerminos }: { lectura: LecturaPaquetes; conTerminos: boolean }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [volviendo, setVolviendo] = useState<string | null>(null);
  const puede = lectura.puedeCambiar;
  const lista = lectura.paquetes;
  const seVenden = lista.filter((p) => p.aLaVenta);
  const fuera = lista.filter((p) => !p.aLaVenta);
  const hayALaVenta = seVenden.length > 0;
  const conNuevo = puede && hayALaVenta; // con el tropiezo, su botón ya es «Paquete nuevo»
  const abrir = (id: string | null) => setHoja((h) => ({ id, abierta: true, n: (h?.n ?? 0) + 1 }));
  const paquete = hoja?.id ? (lista.find((p) => p.id === hoja.id) ?? null) : null;
  /** «Volver a vender» del renglón (`c1b-vv`, c1-b.js:48): sin abrir la hoja, y su «Listo» sin «Deshacer», como en la hoja. */
  async function volverYa(p: PaqueteAjuste) {
    if (volviendo) return;
    setVolviendo(p.id);
    const r = await intentar(() => ponerALaVentaAction({ id: p.id, aLaVenta: true, marca: p.marca }));
    setVolviendo(null);
    if (r?.ok) {
      avisarListo(listoOtraVez(r.data.paquetes.find((x) => x.id === p.id)?.nombre ?? p.nombre));
      return;
    }
    if (loNuevo(r)) router.refresh();
    toast.error(textoDeFallo(r && !r.ok ? r : null));
  }
  return (
    <>
      {!puede && hayALaVenta ? (
        <Entra>
          {/* b3-solo (p3-linea.css:39-40): candado de 18 en tierra, 8 de espacio, 14 secundaria. */}
          <p className="flex items-center gap-2 text-sm text-muted-ink">
            <Lock aria-hidden className="size-[1.125rem] shrink-0 text-em" />
            {SOLO_GERENCIA}
          </p>
        </Entra>
      ) : null}
      {!hayALaVenta ? (
        <Entra>
          {/* El tropiezo (`tropiezo`, p1-linea.js:60-67): su botón, el secundario (como `NoSeCargo`). */}
          {/* Con la lista debajo, el tropiezo ya no ocupa toda la página (p13-faltantes.css:27-28). */}
          <EmptyState
            sinArco
            className={fuera.length > 0 ? 'pt-2 pb-3 ventana:pt-3 ventana:pb-4' : undefined}
            level={2}
            icon={<Ticket />}
            title={VACIO_TITULO}
            action={
              puede ? (
                <Button variant="secondary" onClick={() => abrir(null)}>
                  Paquete nuevo
                </Button>
              ) : undefined
            }
          >
            <p>{vacioTexto(puede)}</p>
          </EmptyState>
        </Entra>
      ) : null}
      {hayALaVenta ? (
        <div className="@container/paqs flex flex-col gap-4">
          <Vitrina lista={seVenden} puede={puede} conNuevo={conNuevo} onAbrir={abrir} className="@min-[42rem]/paqs:hidden" />
          <Tabla lista={seVenden} puede={puede} onAbrir={abrir} className="hidden @min-[42rem]/paqs:block" />
          {conNuevo ? (
            // b3-nv (p3-linea.css:150; p3-linea.js:182): el secundario al centro, debajo de la tabla.
            <Button variant="secondary" className="hidden self-center @min-[42rem]/paqs:inline-flex" onClick={() => abrir(null)}>
              <Plus aria-hidden />
              Paquete nuevo
            </Button>
          ) : null}
        </div>
      ) : null}
      {hayALaVenta ? <Pie icono={<Globe />}>{DONDE_SALEN}</Pie> : null}
      {fuera.length > 0 ? <YaNoSeVenden lista={fuera} puede={puede} volviendo={volviendo} onVolver={volverYa} onAbrir={abrir} /> : null}
      {hoja && (hoja.id === null || paquete) ? (
        <HojaPaquete key={hoja.n} paquete={paquete} recomendadoId={lista.find((p) => p.recomendado)?.id ?? null} conTerminos={conTerminos} open={hoja.abierta} onOpenChange={(o) => setHoja((h) => (h ? { ...h, abierta: o } : h))} />
      ) : null}
    </>
  );
}
```

4. `Vitrina` recibe lo de abajo de cada tarjeta. Su firma y el bloque de la seña:

```tsx
function Vitrina({
  lista,
  puede,
  conNuevo,
  onAbrir,
  abajo = (p) => (senaDe(p) ? <span className="mt-1.5"><SenaDe p={p} /></span> : null),
  className,
}: {
  lista: PaqueteAjuste[];
  puede: boolean;
  conNuevo: boolean;
  onAbrir: (id: string | null) => void;
  /** Debajo del detalle: la seña (arriba) o cuántas lo tienen (los que ya no se venden). */
  abajo?: (p: PaqueteAjuste) => ReactNode;
  className?: string;
}) {
```
  y dentro de `dentro`, cambiar el bloque `{senaDe(p) ? (<span className="mt-1.5"><SenaDe p={p} /></span>) : null}` por `{abajo(p)}`.

5. El lápiz sale a su pieza, para las dos tablas. En `Tabla`, cambiar el `<button …>` del lápiz (con su comentario) por `<Lapiz p={p} onAbrir={onAbrir} />`, y agregar:

```tsx
/**
 * El lápiz de 40 con línea fina (p3-linea.css:158); al pasar el ratón, tierra; al apretar se hunde. Adentro, de 16 con trazo
 * 1.8 (bloque 14, E2; p14-e.css:12): el círculo que se toca no cambia.
 */
function Lapiz({ p, onAbrir, className }: { p: PaqueteAjuste; onAbrir: (id: string) => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Cambiar ${p.nombre}`}
      onClick={() => onAbrir(p.id)}
      className={cn(
        'grid size-10 place-items-center rounded-full bg-surface text-ink inset-ring inset-ring-line motion-safe:transition-[color,scale] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.94] lg:hover:text-em',
        FOCO,
        className,
      )}
    >
      <Pencil aria-hidden className="size-4" strokeWidth={1.8} />
    </button>
  );
}
```

6. Al final del archivo, «Ya no se venden» y su tabla:

```tsx
/** La tabla de los que ya no se venden (`c1bFuera`, c1-b.js:46-49): «Alumnas» en lugar de «Cada clase». */
const TITULOS_FUERA = ['Paquete', 'Clases', 'Vigencia', 'Alumnas', 'Precio'] as const;

/**
 * «Ya no se venden» (crítica 1, F5, vuelta 2; `c1cDes`, c1-c.js:162-164; `.c1c-des`, c1-c.css:18-28 y 36). Línea fina
 * arriba; el renglón de 56: «Ya no se venden» 17/500, su número 15 secundario y la flecha de 20 en tierra, que gira en .3 s;
 * la flecha a la orilla en celular y junto al número desde 600 (`:not(.pc):not(.p13-tab)`); en computadora, tierra al pasar.
 * Siempre cerrada al abrir la página y no se abre sola: al dejar de vender uno, solo cambia su número. Adentro, a 4 del
 * renglón, aparece subiendo 5 en .3 s (`c1c-en`); sin movimiento, aparece sin más. Tarjetas o tabla, como arriba.
 */
function YaNoSeVenden({
  lista,
  puede,
  volviendo,
  onVolver,
  onAbrir,
}: {
  lista: PaqueteAjuste[];
  puede: boolean;
  volviendo: string | null;
  onVolver: (p: PaqueteAjuste) => void;
  onAbrir: (id: string | null) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const quieto = useReducedMotion();
  return (
    <section aria-label={YA_NO_SE_VENDEN} className="flex flex-col border-t border-line">
      <h2>
        <button
          type="button"
          aria-expanded={abierta}
          onClick={() => setAbierta((a) => !a)}
          className={cn('flex min-h-14 w-full items-center gap-2.5 text-left text-ink transition-colors duration-200 lg:hover:text-em', FOCO)}
        >
          <b className="text-[1.0625rem] font-medium">{YA_NO_SE_VENDEN}</b>
          <span className="text-[0.9375rem] text-muted-ink tabular-nums">{lista.length}</span>
          <ChevronDown
            aria-hidden
            strokeWidth={1.8}
            className={cn('size-5 shrink-0 text-em max-ventana:ml-auto motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-ui', abierta && 'rotate-180')}
          />
        </button>
      </h2>
      {abierta ? (
        <motion.div
          initial={quieto ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: CURVA_UI }}
          className="@container/fuera pt-1"
        >
          <Vitrina
            lista={lista}
            puede={puede}
            conNuevo={false}
            onAbrir={onAbrir}
            // `.b3-pq small.c1b-tie` (c1-b.css:12): la seña de siempre, en secundaria y con su ícono de alumnas.
            abajo={(p) => (
              <small className="mt-1.5 inline-flex items-center gap-1 text-[0.8125rem] whitespace-nowrap text-muted-ink [&>svg]:size-4">
                <Users aria-hidden />
                {tienenTexto(p.alumnas)}
              </small>
            )}
            className="@min-[42rem]/fuera:hidden"
          />
          <TablaFuera lista={lista} puede={puede} volviendo={volviendo} onVolver={onVolver} onAbrir={onAbrir} className="hidden @min-[42rem]/fuera:block" />
        </motion.div>
      ) : null}
    </section>
  );
}

/**
 * Los que ya no se venden, en tabla (`c1bFuera`, c1-b.js:46-49; `.c1b-tab`, c1-b.css:13-16): Alumnas con su número o
 * «Nadie»; para Gerencia, una columna de 196 a la derecha, sin partir, con «Volver a vender» (secundario de 40 de alto,
 * 16 de relleno y letra 14) y el lápiz a 8. Recepción, sin esa columna.
 */
function TablaFuera({
  lista,
  puede,
  volviendo,
  onVolver,
  onAbrir,
  className,
}: {
  lista: PaqueteAjuste[];
  puede: boolean;
  volviendo: string | null;
  onVolver: (p: PaqueteAjuste) => void;
  onAbrir: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('rounded-card bg-surface p-5 py-4 shadow-card lg:p-6', className)}>
      <table className="w-full border-collapse">
        <caption className="sr-only">{YA_NO_SE_VENDEN}</caption>
        <thead>
          <tr>
            {TITULOS_FUERA.map((t) => (
              <th key={t} scope="col" className={cn(TITULO, 'whitespace-nowrap')}>
                {t}
              </th>
            ))}
            {puede ? (
              <th scope="col" className="w-[12.25rem] pr-0 pl-2">
                <span className="sr-only">Volver a vender o cambiar</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {lista.map((p, i) => (
            <tr key={p.id} className="rise text-ink" style={{ '--i': Math.min(i, 4) } as CSSProperties}>
              <th scope="row" className="border-t border-line px-2 py-3 text-left font-normal">
                <b className="text-base font-medium">{p.nombre}</b>
              </th>
              <td className={CELDA}>{clasesTexto(p.clases)}</td>
              <td className={CELDA}>{vigenciaTexto(p.vigenciaDias)}</td>
              <td className={CELDA}>{p.alumnas || 'Nadie'}</td>
              <td className={cn(CELDA, !puede && 'w-11 pr-0')}>
                <strong className="font-heading text-xl font-normal">{formatMXN(p.precioCents)}</strong>
              </td>
              {puede ? (
                <td className="w-[12.25rem] border-t border-line py-3 pr-0 pl-2 text-right whitespace-nowrap">
                  <Button
                    variant="secondary"
                    className="h-10 min-w-0 px-4 align-middle text-sm"
                    loading={volviendo === p.id}
                    disabled={volviendo !== null && volviendo !== p.id}
                    onClick={() => onVolver(p)}
                  >
                    Volver a vender
                  </Button>
                  <Lapiz p={p} onAbrir={onAbrir} className="ml-2 inline-grid align-middle" />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Paso 5: la hoja (`hoja-paquete.tsx`).**

1. Imports: en lucide, sumar `Trash2`; en las acciones, `eliminarPaqueteAction`; en `@/lib/panel/ajustes/paquetes`, sumar `SE_BORRA`, `VENDIDO_MIENTRAS`, `listoEliminado`, `preguntaEliminar` y `puedeEliminar`.

2. Borrar la constante `ARO` y, en `ConInterruptor`, la prop `aro` (firma, `aria-busy` y `className`): ya no hay perilla que vuelva a vender.

3. Los tipos:

```ts
type Paso = 'forma' | 'quitar' | 'borrar' | 'terminos';
/** Qué va en camino: guardar lo escrito (también «Volver a vender»), dejar de venderlo o eliminarlo. */
type Ocupado = 'guardando' | 'quitando' | 'borrando' | null;
```

4. Debajo de `ESPACIO_FORMA`:

```ts
/**
 * Las ligas de abajo de la hoja (`.c1b-lgs` y `.c1b-lg`, c1-b.css:18-22): al centro, 8 y 20 entre ellas, 6 más cerca de
 * los botones y 10 menos abajo; cada una con su ícono de 18 en tierra y letra 14/500, sin raya y de 44 de alto; en
 * computadora, tierra al pasar; al apretar, .96.
 */
const LIGAS = '-mt-1.5 -mb-2.5 flex flex-wrap justify-center gap-x-5 gap-y-2';
const LIGA =
  'inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-ink transition-[color,scale] duration-200 ease-ui outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hover:text-em motion-safe:active:scale-[.96] [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:text-em';
```

5. El comentario de `HojaPaquete` pasa a:

```ts
/**
 * La hoja de un paquete (`paqHoja`, p3-linea.js:191-198; bloque 13, `hoja13`; crítica 1, F5, `c1bHoja`, c1-b.js:51-63) y sus
 * pasos: la pregunta para dejar de venderlo (`pregunta13`), la de eliminarlo (`c1bBorra`) y «Los Términos dicen otra cosa»
 * (`terminos13`). Lo nuevo va al final y nunca es la muestra (2b). «Se vende» ya no es interruptor: abajo, «Dejar de vender»
 * (si se vende) y «Eliminar» (si nunca se vendió y no es la muestra), como ligas; en uno que ya no se vende, el botón es
 * «Volver a vender», que guarda lo escrito y lo pone a la venta en un solo paso, y no lleva «Es el recomendado». El «Listo»
 * lleva «Deshacer» al cambiar y al dejar de vender; al crear, al volver a vender y al eliminar, no. La forma y los Términos,
 * con ✕; las dos preguntas, con su «No…» y sin ✕ (D-69). Mientras guarda, sin ✕, sin botón secundario, sin ligas y sin
 * cerrarse. Con error, el error solo y sin ligas.
 */
```

6. Borrar `seVende` entera y, en su lugar:

```ts
  /** «Volver a vender» (uno que ya no se vende): lo escrito y a la venta en un solo paso (spec §8); el «Listo», sin «Deshacer». */
  async function volverAVender() {
    if (!base || enCurso.current) return;
    const antes = base;
    const r = await enCamino('guardando', () => cambiarPaqueteAction({ ...datosDe(forma, antes), id: antes.id, marca: antes.marca, aLaVenta: true }));
    if (!r?.ok) return noSeGuardo(r);
    const ahora = de(r.data.paquetes, antes.id);
    if (ahora) setBase(ahora);
    avisarListo(listoOtraVez(ahora?.nombre ?? antes.nombre));
    // Si cambió la vigencia y los Términos dicen otra, como al guardar.
    if (!conTerminos || r.data.enTextos.length === 0) return cerrar();
    setEnTextos(r.data.enTextos);
    enTerminos.current = true;
    setPaso('terminos');
  }

  /**
   * «Sí, eliminarlo». Si alguien lo compró mientras, el error en la pregunta, «Sí, eliminarlo» se va (solo queda «No,
   * dejarlo») y la hoja ya no ofrece «Eliminar» (spec §8).
   */
  async function eliminar() {
    if (!base || enCurso.current) return;
    const antes = base;
    const r = await enCamino('borrando', () => eliminarPaqueteAction({ id: antes.id }));
    if (r?.ok) {
      avisarListo(listoEliminado(antes.nombre));
      return cerrar();
    }
    if (r && !r.ok && r.message === VENDIDO_MIENTRAS) {
      setBase({ ...antes, seVendio: true });
      router.refresh();
    }
    setFallo({ texto: textoDeFallo(r && !r.ok ? r : null), campo: null });
  }

  /** De una pregunta a la forma, sin error. */
  const aLaForma = () => {
    setPaso('forma');
    setFallo(null);
  };
  /** A una pregunta desde las ligas de abajo. */
  const aPregunta = (p: 'quitar' | 'borrar') => {
    setFallo(null);
    setPaso(p);
  };
```

7. Debajo de `const ilimitado = …`:

```ts
  const fuera = base !== null && !base.aLaVenta;
```

8. En el paso `forma`:
- el `<div className="flex flex-col divide-y divide-line">` con sus dos `ConInterruptor` queda solo con «Es el recomendado», y solo si no es de los que ya no se venden:

```tsx
        {fuera ? null : (
          <div className="flex flex-col divide-y divide-line">
            {/* La muestra nunca es la recomendada (2b): apagado y a la vista (parte 4). Su renglón, solo en la ventana y sin error
                (en celular, un renglón de apoyo como máximo, D-64). */}
            <ConInterruptor
              titulo="Es el recomendado"
              detalle={ventana && !fallo ? detalleRecomendado(muestra) : undefined}
              checked={muestra ? false : forma.recomendado}
              onCambia={(v) => cambia('recomendado', v)}
              disabled={muestra}
            />
          </div>
        )}
```
- `principal`:

```tsx
    principal =
      ocupado === 'guardando' ? (
        <Button loading>Guardando…</Button>
      ) : !puedeGuardar(forma) ? (
        <Button disabled>{ESCRIBE_PRIMERO}</Button>
      ) : fuera ? (
        <Button onClick={volverAVender}>Volver a vender</Button>
      ) : (
        <Button onClick={guardar}>{textoGuardar(forma)}</Button>
      );
    // Las ligas de abajo (`c1bHoja`, c1-b.js:59): con error o guardando, no.
    if (base && !guardando && !fallo && (!fuera || puedeEliminar(base))) {
      ligas = (
        <div className={LIGAS}>
          {fuera ? null : (
            <button type="button" className={LIGA} onClick={() => aPregunta('quitar')}>
              <CircleX aria-hidden />
              Dejar de vender
            </button>
          )}
          {puedeEliminar(base) ? (
            <button type="button" className={LIGA} onClick={() => aPregunta('borrar')}>
              <Trash2 aria-hidden />
              Eliminar
            </button>
          ) : null}
        </div>
      );
    }
```
  y junto a `let secundario: ReactNode = null;`, declarar `let ligas: ReactNode = null;`.
- En el paso `quitar`, el `onClick` de «No, seguir vendiéndolo» pasa a `onClick={aLaForma}`.

9. Un paso nuevo, entre `quitar` y `terminos`:

```tsx
  } else if (paso === 'borrar' && base) {
    // `c1bBorra` (c1-b.js:66-69): el bote, «¿Eliminar …?», «Se borra para siempre.» (el error toma su lugar) y su «No…».
    cuerpo = <CambiaEncabezado icono={<Trash2 />} titulo={preguntaEliminar(base.nombre)} />;
    apoyo = [
      <Pie key="borra" icono={<Info />}>
        {SE_BORRA}
      </Pie>,
    ];
    if (base.seVendio) {
      // Lo compraron mientras: ya no se ofrece eliminarlo.
      principal = (
        <Button variant="secondary" onClick={aLaForma}>
          No, dejarlo
        </Button>
      );
    } else {
      principal = (
        <Button loading={guardando} onClick={eliminar}>
          {guardando ? 'Eliminando…' : 'Sí, eliminarlo'}
        </Button>
      );
      secundario = guardando ? null : (
        <Button variant="secondary" onClick={aLaForma}>
          No, dejarlo
        </Button>
      );
    }
```

10. En el `return`, tres cambios:

```tsx
      // La ✕ en la forma y en los Términos; las dos preguntas traen su «No…» (D-69; crítica 1, 2026-12-15).
      sinSalida={(paso === 'forma' || paso === 'terminos') && !guardando}
      botones={
        principal || secundario || ligas ? (
          <>
            {principal || secundario ? <BotonesHoja principal={principal} secundario={secundario} /> : null}
            {ligas}
          </>
        ) : null
      }
```
(el `className` se queda: la forma lleva `ANCHO_FORMA` y las preguntas, los 500 de la hoja).

- [ ] **Paso 6: correr las pruebas.**

`P exec vitest run tests/ajustes-paquetes-pantalla.test.ts tests/ajustes-paquetes-vista.test.tsx tests/ajustes-paquetes-cargando.test.tsx`
Esperado: PASA.
`P exec tsc --noEmit` y `P lint`: limpios (sin `ARO`, `APAGADO` ni `seVende` sueltos).

- [ ] **Paso 7: las pruebas de navegador (se corren en la CI).**

En `tests/e2e/paquetes.spec.ts`:

1. Debajo de `const minuscula = …`, y cambiando `fila`:

```ts
/** Un renglón de los que se venden (la tabla «Paquetes»; la de «Ya no se venden» es otra). */
const fila = (page: Page, nombre: string) =>
  page.getByRole('main').getByRole('table', { name: 'Paquetes', exact: true }).getByRole('row', { name: new RegExp(`^${nombre}`) });
/** «Ya no se venden», abierta (empieza cerrada; sin ninguno, no está). false si no está. */
async function abrirFuera(page: Page) {
  const boton = page.getByRole('main').getByRole('button', { name: /^Ya no se venden/ });
  if ((await boton.count()) === 0) return false;
  if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click();
  return true;
}
/** Un renglón de los que ya no se venden (con la lista abierta). */
const filaFuera = (page: Page, nombre: string) =>
  page.getByRole('main').getByRole('table', { name: 'Ya no se venden', exact: true }).getByRole('row', { name: new RegExp(`^${nombre}`) });
/** Si ese paquete está entre los que ya no se venden. */
async function noSeVende(page: Page, nombre: string) {
  return (await abrirFuera(page)) && (await filaFuera(page, nombre).count()) > 0;
}
/** Elimina los «Prueba …» que una prueba creó y dejó (se cayó a la mitad): nunca se vendieron (crítica 1, F5). */
async function eliminarPruebas(page: Page) {
  await abrirFuera(page);
  const filas = page.getByRole('main').getByRole('row', { name: /^Prueba \d+/ });
  for (let n = await filas.count(); n > 0; n--) {
    const nombre = (await filas.first().innerText()).match(/^Prueba \d+/)?.[0];
    if (!nombre) break;
    const h = await abrir(page, nombre);
    await h.getByRole('button', { name: 'Eliminar' }).click();
    await h.getByRole('button', { name: 'Sí, eliminarlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByRole('main').getByRole('row', { name: new RegExp(`^${nombre}`) })).toHaveCount(0);
  }
}
```
(borrar la `fila` de antes, línea 18.)

2. En `regresar`, el primer `if` entero pasa a:

```ts
  if (await noSeVende(page, nombre)) {
    // Desde su renglón, sin abrir la hoja (crítica 1, F5).
    await filaFuera(page, nombre).getByRole('button', { name: 'Volver a vender' }).click();
    await expect(page.getByText(`Listo. ${nombre} se vende otra vez.`)).toBeVisible();
    await expect(fila(page, nombre)).toBeVisible();
  }
```

3. En el `afterEach`, el bloque de «Prueba …» (desde el comentario «El «Prueba …» que una prueba creó…» hasta el cierre de su `for`) pasa a:

```ts
    // Los «Prueba …» que una prueba creó y se quedaron (se cayó a la mitad) se eliminan: si no, saldrían en la app de la
    // alumna y en las hojas que venden (revisión C4, B8; crítica 1, F5: ya se pueden eliminar).
    await eliminarPruebas(page);
```

4. La prueba «crear uno, dejar de venderlo…» entera se cambia por:

```ts
  test('crear uno, dejar de venderlo (pregunta antes) y «Deshacer»; volver a venderlo desde «Ya no se venden»; eliminarlo (pregunta antes)', async ({ page }, info) => {
    guarda(info);
    const nombre = `Prueba ${Date.now()}`;
    await visit(page, RUTA);
    await page.getByRole('main').getByRole('button', { name: 'Paquete nuevo' }).click();
    const h = page.getByRole('dialog');
    await h.getByLabel('Nombre', { exact: true }).fill(nombre);
    await h.getByLabel('Renglón de apoyo (opcional)').fill('Solo para la prueba');
    await h.getByLabel('Precio').fill('$1,200');
    await h.getByLabel('Clases', { exact: true }).fill('6');
    await h.getByLabel('Días para usarlas').fill('30');
    await h.getByRole('button', { name: `Guardar ${minuscula(nombre)}` }).click();
    await expect(page.getByText(`Listo. ${nombre} ya se vende en la app y en la web.`)).toBeVisible();
    // Al crear, sin «Deshacer» (decisión del usuario, 2026-12-13).
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(fila(page, nombre)).toContainText('$200');
    await expect(fila(page, nombre)).toContainText('$1,200');

    // «Se vende» ya no es interruptor: abajo, «Dejar de vender» y, como nunca se vendió, «Eliminar» (crítica 1, F5).
    await abrir(page, nombre);
    await expect(h.getByRole('switch', { name: 'Se vende' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Eliminar' })).toBeVisible();
    await h.getByRole('button', { name: 'Dejar de vender' }).click();
    await expect(h).toHaveAccessibleName(`¿Dejar de vender ${minuscula(nombre)}?`);
    // Nadie lo tiene: sin los dos números (bloque 13, parte 5).
    await expect(h.getByText('Nadie lo tiene hoy.')).toBeVisible();
    await expect(h.getByText('para usarlo')).toHaveCount(0);
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. ${nombre} ya no se vende.`)).toBeVisible();
    await expect(fila(page, nombre)).toHaveCount(0);
    // «Ya no se venden» sigue cerrada: solo cambia su número.
    await expect(page.getByRole('main').getByRole('button', { name: /^Ya no se venden/ })).toHaveAttribute('aria-expanded', 'false');
    expect(await noSeVende(page, nombre)).toBe(true);
    // «Deshacer»: se vende otra vez.
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(fila(page, nombre)).toBeVisible();

    await abrir(page, nombre);
    await h.getByRole('button', { name: 'Dejar de vender' }).click();
    await h.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
    await expect(h).toBeHidden();
    // Desde su renglón, sin abrir la hoja.
    expect(await noSeVende(page, nombre)).toBe(true);
    await filaFuera(page, nombre).getByRole('button', { name: 'Volver a vender' }).click();
    await expect(page.getByText(`Listo. ${nombre} se vende otra vez.`)).toBeVisible();
    await expect(fila(page, nombre)).toBeVisible();

    // «Eliminar» pregunta con su «No…» y sin ✕; «No, dejarlo» regresa a la hoja.
    await abrir(page, nombre);
    await h.getByRole('button', { name: 'Eliminar' }).click();
    await expect(h).toHaveAccessibleName(`¿Eliminar ${minuscula(nombre)}?`);
    await expect(h.getByText('Se borra para siempre.')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
    await h.getByRole('button', { name: 'No, dejarlo' }).click();
    await expect(h).toHaveAccessibleName(nombre);
    await h.getByRole('button', { name: 'Eliminar' }).click();
    await h.getByRole('button', { name: 'Sí, eliminarlo' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. ${nombre} ya no existe.`)).toBeVisible();
    await expect(page.getByRole('main').getByText(nombre, { exact: true })).toHaveCount(0);
  });

  test('uno que ya se vendió no ofrece «Eliminar»; uno que no se vende, «Volver a vender» en la hoja y sin «Es el recomendado»', async ({ page }) => {
    await visit(page, RUTA);
    let h = await abrir(page, '12 clases');
    await expect(h.getByRole('button', { name: 'Dejar de vender' })).toBeVisible();
    await expect(h.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(h).toBeHidden();
    h = await abrir(page, 'Clase muestra');
    await expect(h.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    // «Promoción de enero» no se vende (e2e-prepare).
    expect(await noSeVende(page, 'Promoción de enero')).toBe(true);
    h = await abrir(page, 'Promoción de enero');
    await expect(h.getByRole('button', { name: 'Volver a vender' })).toBeVisible();
    await expect(h.getByRole('switch', { name: 'Es el recomendado' })).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Dejar de vender' })).toHaveCount(0);
    await revisarAccesibilidad(page, '[role="dialog"]');
  });
```

5. En «cambiar el precio y el recomendado y dejar de venderlo en la misma hoja…»:
- `await h.getByRole('switch', { name: 'Se vende' }).click();` → `await h.getByRole('button', { name: 'Dejar de vender' }).click();`
- las dos líneas `fila(page, '8 clases')` con `'$1,600'` y `'No se vende'` → 

```ts
    await expect(fila(page, '8 clases')).toHaveCount(0);
    expect(await noSeVende(page, '8 clases')).toBe(true);
    await expect(filaFuera(page, '8 clases')).toContainText('$1,600');
```
- `await expect(fila(page, '8 clases')).not.toContainText('No se vende');` → `await expect(fila(page, '8 clases')).toBeVisible();`

6. En Recepción, «los ve sin poder cambiarlos», antes de `revisarAccesibilidad`:

```ts
    // «Ya no se venden» también, sin botones (crítica 1, F5).
    expect(await noSeVende(page, 'Promoción de enero')).toBe(true);
    await expect(main.getByRole('button', { name: 'Volver a vender' })).toHaveCount(0);
    await expect(main.getByRole('button', { name: /^Cambiar / })).toHaveCount(0);
```
  y su `main.getByRole('table').isVisible()` pasa a `main.getByRole('table', { name: 'Paquetes', exact: true }).isVisible()` (ahora hay dos tablas).

En `tests/e2e/capturas-ajustes-paquetes.spec.ts` (corre solo con `CAPTURAS=1`, pero tiene que seguir sirviendo):
- Dentro de `test('paquetes', …)`, debajo de `abrirPaq`:

```ts
    /** «Ya no se venden» empieza cerrada (crítica 1, F5): se abre antes de buscar uno de ahí. */
    const abrirFuera = async () => {
      const b = page.getByRole('main').getByRole('button', { name: /^Ya no se venden/ });
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
    };
```
- Cada `hoja.getByRole('switch', { name: 'Se vende' }).click()` que va a la pregunta (en `paquetes-quitar`, en `preguntar` y en `regresarPromo`) → `hoja.getByRole('button', { name: 'Dejar de vender' }).click()`.
- `const abrirPromo = () => abrirPaq('Promoción de enero');` →

```ts
    const abrirPromo = async () => {
      await abrirFuera();
      await abrirPaq('Promoción de enero');
    };
```
- `paquetes-volviendo` (detenido): las dos líneas del interruptor → 

```ts
      await hoja.getByRole('button', { name: 'Volver a vender' }).click();
      await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
```
- `paquetes-otravez`: el `abrir` queda

```ts
      async () => {
        await abrirPromo();
        await hoja.getByRole('button', { name: 'Volver a vender' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. Promoción de enero se vende otra vez.')).toBeVisible();
      },
```
  y su `despues`:

```ts
      async () => {
        await abrirPaq('Promoción de enero');
        await hoja.getByRole('button', { name: 'Dejar de vender' }).click();
        await hoja.getByRole('button', { name: 'Sí, dejar de venderlo' }).click();
        await expect(hoja).toBeHidden();
        await expect(page.getByText('Listo. Promoción de enero ya no se vende.')).toBeVisible();
      },
```

- [ ] **Paso 8: commit.**

```
git -C <worktree> add src/lib/panel/ajustes/paquetes.ts src/app/panel/ajustes/paquetes/paquetes-vista.tsx src/app/panel/ajustes/paquetes/hoja-paquete.tsx tests/ajustes-paquetes-pantalla.test.ts tests/ajustes-paquetes-vista.test.tsx tests/e2e/paquetes.spec.ts tests/e2e/capturas-ajustes-paquetes.spec.ts
git -C <worktree> commit -m "Crítica 1, F5: paquetes sin pestañas, «Ya no se venden» y eliminar"
git -C <worktree> log --format=%B -1 | grep -ci claude
```
Esperado del último: `0`.

---

### Tarea C3 · F7: «Cerrar sesión» y «Cerrar en todos», dos botones iguales

**Depende de:** C2 (fila de la línea; no comparte archivos). **Turno:** Opus high (pantalla con dibujo). **Worktree:** `r-cd-c`.

**Dibujo:** vuelta 1, F7, opción «lado» (`c1bCuenta`, `fuente\c1-b.js:269-284`); vuelta 2, grupo 4 (`fuente\c1-c.js:192-196`); CSS `.c1b-ss` (`c1-b.css:111-113`), `.pn.c1b .b5v-ss` (`:117`) y `.c1c-ss` (`c1-c.css:31-35`); DIBUJO-c.md, «Medidas», «Cuenta».

**Archivos:**
- Modificar: `src/app/panel/cuenta/sessions-card.tsx`, `src/app/panel/cuenta/account-actions.tsx`.
- Crear: `tests/cuenta-sesiones.test.tsx`.
- Poner al día (CI): `tests/e2e/cuenta.spec.ts`.

**Se queda, con motivo:**
- La pregunta «¿Cerrar en todos tus dispositivos?», su error y su lógica (`closeEverywhere`) no cambian (spec §9). «Cerrar sesión» de la hoja «Más» del celular tampoco: no usa `SignOutButton`.
- La línea de arriba (`border-t`, 16 arriba, 6 de margen y 12 abajo: `.b5v-ss`, `.pn.c1b .b5v-ss`) va de lado a lado; los botones van al centro dentro de ella.
- El relleno de 6 (`padding:0 6px`) en todos los anchos: el dibujo lo usa en celular y a 1024, y en tableta y a 1280 deja el de 24 con `min-width:0`, donde el texto se mete en el relleno. Con el texto al centro se ve igual, y así la rejilla puede medir el botón más largo de verdad (con letra grande crecen los dos).

**Medidas** (en rem para que crezcan con la letra de Cuenta):
- Celular (menos de 600): rejilla de dos mitades iguales con 8 (`grid-template-columns:repeat(2,minmax(0,1fr));gap:8px`); botón con `min-width:0`, relleno 6, letra 14, sin partir. Texto corto.
- Desde 600: al centro, 10 entre ellos.
  - Tableta (600 a 1023): 268 (16.75rem) si caben los dos con la frase entera (contenedor de 546 = 34.125rem o más, como a 768), y entonces la frase entera; si no (600), 200 (12.5rem) y texto corto. Letra 15.
  - Computadora: 172 (10.75rem), texto corto, letra 14 de 1024 a 1279 (`.pn.pc.p13-a1024`) y 15 desde 1280.
- Los dos iguales: la rejilla mide lo que su contenido (`w-max`) con columnas `minmax(<ancho>,1fr)`: si el texto del más largo no cabe (letra grande), las dos columnas crecen igual hasta él, nunca más que la tarjeta (`max-w-full`).
- Íconos de 18 (`svg.i.ch`): `LogOut` y `MonitorSmartphone` (`c1bapar`, c1-b.js:4).

- [ ] **Paso 1: la prueba que falla.**

Crear `tests/cuenta-sesiones.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, refresh: () => {} }) }));
vi.mock('@/lib/auth-client', () => ({ authClient: { revokeSessions: vi.fn() } }));
vi.mock('@/lib/hooks/use-sign-out', () => ({ useSignOut: () => ({ signOut: () => {}, leaving: false }) }));
const { SessionsCard } = await import('@/app/panel/cuenta/sessions-card');

const html = renderToStaticMarkup(<SessionsCard />);
const botones = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1], dentro: m[2] }));
const clases = (attrs: string) => /class="([^"]*)"/.exec(attrs)?.[1].split(' ') ?? [];

describe('Cuenta: cerrar sesión y cerrar en todos (crítica 1, F7)', () => {
  it('dos botones iguales: la misma forma y su ícono de 18', () => {
    expect(botones).toHaveLength(2);
    const [a, b] = botones.map((x) => clases(x.attrs).filter((c) => c !== ''));
    expect(a.sort()).toEqual(b.sort());
    for (const x of botones) expect(x.dentro).toMatch(/<svg[^>]*size-\[1\.125rem\]/);
  });
  it('«Cerrar en todos» corto a la vista; el lector oye la frase entera, que empieza con lo que se ve', () => {
    const todos = botones[1];
    expect(todos.attrs).toContain('aria-label="Cerrar en todos mis dispositivos"');
    expect(todos.dentro.replace(/<[^>]+>/g, '')).toBe('Cerrar en todos mis dispositivos');
    expect(todos.dentro).toMatch(/<span class="hidden [^"]*:inline"> mis dispositivos<\/span>/);
    expect(botones[0].dentro.replace(/<[^>]+>/g, '')).toBe('Cerrar sesión');
  });
  it('la rejilla: dos mitades en celular; al centro desde 600, de 200, 268 y 172, en rem', () => {
    const rejilla = /<div class="([^"]*grid-cols-2[^"]*)"/.exec(html)?.[1].split(' ') ?? [];
    expect(rejilla).toEqual(
      expect.arrayContaining([
        'grid',
        'grid-cols-2',
        'gap-2',
        'ventana:mx-auto',
        'ventana:w-max',
        'ventana:max-w-full',
        'ventana:gap-2.5',
        'ventana:max-lg:grid-cols-[repeat(2,minmax(12.5rem,1fr))]',
        'ventana:max-lg:@min-[34.125rem]/sesion:grid-cols-[repeat(2,minmax(16.75rem,1fr))]',
        'lg:grid-cols-[repeat(2,minmax(10.75rem,1fr))]',
      ]),
    );
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

`P exec vitest run tests/cuenta-sesiones.test.tsx`
Esperado: FALLA (hoy el segundo es una liga sin `aria-label` y no hay rejilla).

- [ ] **Paso 3: el código.**

`src/app/panel/cuenta/account-actions.tsx` entero:

```tsx
'use client';

import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/hooks/use-sign-out';

/** "Cerrar sesión": cierra la sesión en este navegador y lleva a Entrar. Su forma la pone quien lo usa (`BOTON`, sessions-card.tsx). */
export function SignOutButton({ className }: { className?: string }) {
  const { signOut, leaving } = useSignOut();
  return (
    <Button variant="outline" onClick={signOut} loading={leaving} className={className}>
      {!leaving && <LogOut aria-hidden className="size-[1.125rem]" />}
      Cerrar sesión
    </Button>
  );
}
```

En `src/app/panel/cuenta/sessions-card.tsx`:
- Imports: quitar `LIGA` (`@/components/kit/renglon-dato`); sumar

```ts
import { MonitorSmartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
```
- El comentario de `SessionsCard` pasa a:

```ts
/**
 * Cuenta › El panel, abajo (`.b5v-ss`, p5-v2.css:21; crítica 1, F7): «Cerrar sesión» y «Cerrar en todos mis dispositivos»,
 * dos botones iguales lado a lado (`.c1b-ss` y `.c1c-ss`, c1-b.css:111-113 y c1-c.css:31-35). La línea de arriba va de lado
 * a lado; los botones, al centro desde 600. En «Ver como» la página no la usa.
 */
```
- Arriba de la función:

```ts
/**
 * Los dos botones (en rem: crecen con la letra). Celular: dos mitades con 8. Desde 600, al centro con 10 y la rejilla del
 * ancho de su contenido (`w-max`), con columnas `minmax(<ancho>,1fr)`: miden lo del dibujo y, si el más largo no cabe (letra
 * grande), crecen los dos igual hasta él, sin pasar de la tarjeta. Tableta: 200 (a 600) o 268 si caben con la frase entera
 * (contenedor de 546 o más, como a 768); computadora, 172.
 */
const REJILLA =
  'grid grid-cols-2 gap-2 ventana:mx-auto ventana:w-max ventana:max-w-full ventana:gap-2.5 ventana:max-lg:grid-cols-[repeat(2,minmax(12.5rem,1fr))] ventana:max-lg:@min-[34.125rem]/sesion:grid-cols-[repeat(2,minmax(16.75rem,1fr))] lg:grid-cols-[repeat(2,minmax(10.75rem,1fr))]';
/** Cada botón: sin partir y sin ancho mínimo, relleno de 6; letra 14 en celular y de 1024 a 1279, 15 en lo demás. */
const BOTON = 'min-w-0 px-1.5 text-sm whitespace-nowrap ventana:text-[0.9375rem] lg:max-xl:text-sm';
```
- El `return`:

```tsx
  return (
    <div className="@container/sesion mt-1.5 border-t pt-4 pb-3">
      <div className={REJILLA}>
        <SignOutButton className={BOTON} />
        {/* Corto en celular, a 600 y en computadora; entero en tableta si cabe. El lector oye siempre la frase entera, que
            empieza con lo que se ve (WCAG 2.5.3). */}
        <Button variant="outline" aria-haspopup="dialog" aria-label="Cerrar en todos mis dispositivos" className={BOTON} onClick={() => setAsking(true)}>
          <MonitorSmartphone aria-hidden className="size-[1.125rem]" />
          <span>
            Cerrar en todos<span className="hidden ventana:max-lg:@min-[34.125rem]/sesion:inline"> mis dispositivos</span>
          </span>
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        title="¿Cerrar en todos tus dispositivos?"
        body="Vas a tener que entrar de nuevo en cada uno, también en este."
        confirmLabel="Sí, cerrar en todos"
        cancelLabel="No, dejarlo así"
        onConfirm={closeEverywhere}
        onCancel={() => setAsking(false)}
        confirming={closing}
      />
    </div>
  );
```

- [ ] **Paso 4: correrla y verla pasar.**

`P exec vitest run tests/cuenta-sesiones.test.tsx` → PASA. `P exec tsc --noEmit` y `P lint` limpios.
Si la prueba de la forma igual falla porque `Button` agrega una clase distinta según `aria-haspopup` o `loading`, se compara la lista sin esas: lo que importa es que `BOTON` y la variante sean los mismos.

- [ ] **Paso 5: la prueba de navegador (se corre en la CI).**

En `tests/e2e/cuenta.spec.ts`, en «trae el nombre para editar, la contraseña y las sesiones», debajo de la línea 25:

```ts
    // Dos botones iguales, lado a lado (crítica 1, F7): el mismo ancho, en el mismo renglón.
    const [sesion, todos] = await Promise.all([
      page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).boundingBox(),
      page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).boundingBox(),
    ]);
    expect(Math.round(sesion!.width)).toBe(Math.round(todos!.width));
    expect(Math.round(sesion!.y)).toBe(Math.round(todos!.y));
```
(`cuenta.spec.ts:95` y `agregar-persona.spec.ts:254` siguen igual: el nombre accesible es la frase entera.)

- [ ] **Paso 6: commit.**

```
git -C <worktree> add src/app/panel/cuenta/sessions-card.tsx src/app/panel/cuenta/account-actions.tsx tests/cuenta-sesiones.test.tsx tests/e2e/cuenta.spec.ts
git -C <worktree> commit -m "Crítica 1, F7: cerrar sesión y cerrar en todos, dos botones iguales"
git -C <worktree> log --format=%B -1 | grep -ci claude
```
Esperado del último: `0`.

---

### Tarea C4 · F9, base: las preguntas de cancelar de Clases, listas para usarse fuera de Clases

**Depende de:** C3; antes de empezar, `git -C <worktree> log --oneline -- src/app/panel/clases/hoja-cancelar-clase.tsx src/app/panel/clases/cancelar-reserva.tsx src/components/panel/hoja-reservar.tsx` desde `e56727b9`: si la línea A o la B los tocó, se trae su punta primero. **Turno:** Opus high. **Worktree:** `r-cd-c`.

**Qué y por qué.** La spec pide reusar las dos preguntas, no copiarlas (§10). Hoy «¿Cancelar esta clase?» es una hoja entera (`HojaCancelarClase`) y la de la reserva ya es un paso (`CancelarReserva`, dentro de `HojaAlumna`). Esta tarea:
1. Parte `HojaCancelarClase` en la hoja (igual que hoy, para Clases) y el paso `CancelarClase` (lo de adentro, con su `CambiaEncabezado`), que el Inicio pone dentro de su hoja. El boleto sale a `BoletoDeCancelar`.
2. Le suma a `CancelarReserva` (y a `CuerpoCancelar`) un `boleto` opcional: el Inicio le pone el de la clase (el dibujo: «solo se suma el boleto de la clase: aquí no hay una clase abierta detrás que diga cuál es», c1-b.js:357).
3. Exporta de `hoja-reservar.tsx` el día con sus flechas (`DiaConFlechas`), que hoy es una parte de `ElegirDia`.

En Clases no cambia nada a la vista.

**Archivos:**
- Modificar: `src/app/panel/clases/hoja-cancelar-clase.tsx` (entero, abajo).
- Modificar: `src/app/panel/clases/cancelar-reserva.tsx` (prop `boleto`).
- Modificar: `src/components/panel/hoja-reservar.tsx:626-645` (`DiaConFlechas`).
- Probar: `tests/hoja-cancelar-clase.test.tsx` y `tests/cancelar-reserva.test.tsx` (sin cambios: tienen que seguir en verde), más un caso nuevo en `tests/cancelar-reserva.test.tsx`.

- [ ] **Paso 1: la prueba que falla.**

En `tests/cancelar-reserva.test.tsx`, ubicar con `grep -n "CuerpoCancelar" tests/cancelar-reserva.test.tsx` cómo se pinta `CuerpoCancelar` (sus props de base) y, al final, un caso nuevo con esas mismas props más el boleto:

```tsx
describe('con el boleto de la clase (crítica 1, F9: desde el Inicio)', () => {
  it('lo pinta arriba de las opciones; sin él, nada cambia', () => {
    const con = renderToStaticMarkup(<CuerpoCancelar {...BASE} boleto={<p>Boleto de prueba</p>} />);
    expect(con).toContain('Boleto de prueba');
    expect(renderToStaticMarkup(<CuerpoCancelar {...BASE} />)).not.toContain('Boleto de prueba');
  });
});
```
donde `BASE` son las props con que ese archivo ya pinta `CuerpoCancelar` (si el archivo las arma en línea, sacarlas a `const BASE: CuerpoCancelarProps = { … }` con los mismos valores y usarla en los dos casos).

- [ ] **Paso 2: correrla y verla fallar.**

`P exec vitest run tests/cancelar-reserva.test.tsx`
Esperado: FALLA en el caso nuevo («Boleto de prueba» no sale) o con un error de tipos de `boleto`.

- [ ] **Paso 3: el código.**

`src/app/panel/clases/cancelar-reserva.tsx`:
- En `Props`, después de `cerrar: () => void;`:

```ts
  /** El boleto de la clase arriba de la pregunta: desde el Inicio, donde no hay una clase abierta detrás (crítica 1, F9). */
  boleto?: ReactNode;
```
- `export function CancelarReserva({ clase, reserva, alumna, volver, cerrar, boleto }: Props) {` y, en el `<CuerpoCancelar`, `boleto={boleto}`.
- En `CuerpoCancelarProps`, después de `alDejar: () => void;`: `boleto?: ReactNode;`, y en `CuerpoCancelar`, `<CuerpoHojaD33 boleto={p.boleto} apoyo={apoyo} …`.
(`ReactNode` ya se importa en ese archivo; si no, sumarlo al import de `react`.)

`src/components/panel/hoja-reservar.tsx`, la función `ElegirDia` (626-645) pasa a:

```tsx
/** El día al reservar desde la ficha (spec 3: la pista va en «el día al reservar»). Más de cinco no caben en un renglón: flechas. */
function ElegirDia({ dias, valor, hoy, alCambiar }: { dias: string[]; valor: string; hoy: string; alCambiar: (d: string) => void }) {
  // «Hoy» o «Jue 10» (p2-linea.js:341).
  const corto = (d: string) => (d === hoy ? 'Hoy' : dayLabelShort(d).replace(/ \S+$/, ''));
  if (dias.length <= 5) return <Pista label="¿Qué día?" options={dias.map((d) => ({ value: d, label: corto(d) }))} value={valor} onChange={alCambiar} />;
  return <DiaConFlechas dias={dias} valor={valor} hoy={hoy} alCambiar={alCambiar} />;
}

/**
 * El día con sus flechas (lo de `ElegirDia` con más de cinco días; también «Cancelar» del Inicio, crítica 1, F9). En la
 * orilla la flecha se apaga sin soltar el foco. `className`, para quien lo pone con otra letra (el Inicio, 16).
 */
export function DiaConFlechas({ dias, valor, hoy, alCambiar, className }: { dias: string[]; valor: string; hoy: string; alCambiar: (d: string) => void; className?: string }) {
  const i = Math.max(0, dias.indexOf(valor));
  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <Button variant="icono" size="icon" aria-label="El día anterior" disabled={i === 0} focusableWhenDisabled onClick={() => alCambiar(dias[i - 1])}>
        <ChevronLeft aria-hidden />
      </Button>
      <b aria-live="polite" className="min-w-0 text-center font-medium">
        {diaConMes(valor, hoy)}
      </b>
      <Button variant="icono" size="icon" aria-label="El día siguiente" disabled={i === dias.length - 1} focusableWhenDisabled onClick={() => alCambiar(dias[i + 1])}>
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
```

`src/app/panel/clases/hoja-cancelar-clase.tsx` entero:

```tsx
'use client';

import { Bell, CalendarX, RefreshCw, Users } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Entra } from '@/components/kit/entra';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { alumnasConLugar, errorAlCancelarClase, noSeCancelo, textoAvisamos, textoListoCancelarClase, yaEstabaCancelada } from '@/lib/panel/clases/cancelar-clase';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cancelarClaseAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { CampoMensaje, LigaMensaje } from './mensaje';
import { useLoDeAtras } from './use-reloj';

/**
 * «¿Cancelar esta clase?» en Clases (bloque 1, `cancelarP`, p1-linea.js:303-316; spec 6.2): la hoja, con el paso
 * `CancelarClase` adentro. La clase es la que se abrió: al cancelarse, la hoja baja con lo que tenía; cada apertura nace de
 * nuevo (`key={vez}`, `hojas.tsx`).
 */
export function HojaCancelarClase({ hoja, open, onOpenChange }: PropsDeHoja<'cancelar-clase'>) {
  const { ventana } = useContextoDeClases();
  const cerrar = () => onOpenChange(false);
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<CalendarX />} titulo="¿Cancelar esta clase?" botones={null}>
      <CancelarClase clase={hoja.clase} hoy={ventana.hoy} abierta={open} volver={cerrar} cerrar={cerrar} />
    </HojaD33>
  );
}

/** El boleto de la clase en las preguntas de cancelar (la clase y, desde el Inicio, la reserva): día, hora, coach y lugares. */
export function BoletoDeCancelar({ clase: c, hoy }: { clase: ClaseEquipo; hoy: string }) {
  return (
    <BoletoClase
      dia={diaDeLaClase(c.localDate, hoy)}
      hora={c.time}
      coach={c.coach}
      detalle={
        <>
          <FiguraLugares lugares={lugaresDeClase(c, null, c.localDate === hoy)} etiqueta={`Clase de ${laHora(c.time)}`} />
          con {c.coach.short} · {c.ocupados} de {c.lugares.length}
        </>
      }
    />
  );
}

/**
 * El paso «¿Cancelar esta clase?»: el boleto, cuántas alumnas se quedan sin ella, a quiénes se les avisa (también a la que
 * canceló tarde: `siSeCancela`, lo mismo que hará el servidor) y el mensaje opcional. Sin nadie a quien avisar, no hay ni
 * aviso ni mensaje. Sin «Deshacer»: el aviso ya salió. Pide `clases.cancelar` (la entrada solo sale con él y el servidor lo
 * vuelve a revisar). Vive dentro de una hoja: en Clases, la suya; en el Inicio, la de «Cancelar» (crítica 1, F9), donde «No,
 * dejarla» regresa a «¿A quién le cancelas?» (`volver`). Sin ✕: trae su «No…» (D-69). `abierta`: la de la hoja que lo
 * contiene; sin ella, la del contexto (`useHojaAbierta`).
 */
export function CancelarClase({ clase: c, hoy, abierta, volver, cerrar }: { clase: ClaseEquipo; hoy: string; abierta?: boolean; volver: () => void; cerrar: () => void }) {
  const enHoja = useHojaAbierta();
  const open = abierta ?? enHoja;
  const n = alumnasConLugar(c);
  const { avisadas, regresan } = c.siSeCancela ?? { avisadas: [], regresan: 0 };
  const avisamos = textoAvisamos(n, avisadas.length);
  const [escribir, setEscribir] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  // Un intento que se quedó sin respuesta pudo haberse guardado y avisado: desde ahí el mensaje no cambia y ya no se dice que
  // nadie recibió aviso.
  const [sinRespuesta, setSinRespuesta] = useState(false);
  // Si la cerraron mientras guardaba, el resultado sale en un aviso y no aquí.
  const atras = useLoDeAtras(open);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);

  const cancelar = () => {
    if (ocupada.current) return;
    ocupada.current = true;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = await intentar(() => cancelarClaseAction({ classId: c.id, reason: mensaje.trim() || undefined }));
      const ya = !r?.ok && yaEstabaCancelada(r);
      // Solo lo que sale bien refresca la pantalla: si ya estaba cancelada (o pudo cancelarse), la de atrás aún la enseña en pie.
      if (r?.ok) atras.alDia();
      else if (dejaVieja(r)) atras.quedoViejo();
      if (r?.ok || (ya && sinRespuesta)) {
        // A cuántas avisó el servidor, no el `n` de la vista, que puede ser viejo. Si lo que quedó fue el
        // intento sin respuesta, no se sabe a cuántas: solo se dice que se canceló.
        avisarListo(textoListoCancelarClase(c.time, r?.ok ? r.data.avisadas : 0));
        if (aLaVista.current) cerrar();
        return;
      }
      ocupada.current = false;
      if (!r) setSinRespuesta(true);
      if (aLaVista.current) setError(errorAlCancelarClase(r, sinRespuesta));
      else toast.error(noSeCancelo(r, c.time, sinRespuesta));
    });
  };

  return (
    <>
      <CambiaEncabezado icono={<CalendarX />} titulo="¿Cancelar esta clase?" sinSalida={false} />
      <CuerpoHojaD33
        boleto={<BoletoDeCancelar clase={c} hoy={hoy} />}
        apoyo={
          avisamos
            ? [
                <Pie key="aviso" icono={<Bell />}>
                  {avisamos}
                </Pie>,
              ]
            : []
        }
        secundarias={
          avisamos && !escribir && !sinRespuesta ? (
            <LigaMensaje
              alAbrir={() => {
                if (!ocupada.current) setEscribir(true);
              }}
            />
          ) : null
        }
        error={error}
        // Junto a los botones y no entre los números y el aviso: en el dibujo va debajo del aviso, o del error si falló
        // (p1-linea.js:312-313), y lo escrito se queda.
        sobreBotones={
          escribir ? (
            <Entra>
              <CampoMensaje etiqueta="Qué les decimos" valor={mensaje} alCambiar={setMensaje} enfocar soloLectura={guardando || sinRespuesta} />
            </Entra>
          ) : null
        }
        botones={
          <BotonesHoja
            principal={
              // Carbón, como el dibujo (decidido por el usuario, duda 18), aunque la spec 3 pida lo irreversible en #a23b2d.
              <Button onClick={cancelar} loading={guardando}>
                {guardando ? 'Cancelando…' : 'Sí, cancelar la clase'}
              </Button>
            }
            // Mientras guarda no hay botón de salida (ELECCIONES-P10, D-66; como cancelar-reserva.tsx).
            secundario={
              guardando ? undefined : (
                <Button variant="outline" onClick={volver}>
                  No, dejarla
                </Button>
              )
            }
          />
        }
      >
        {n > 0 || regresan > 0 ? (
          <NumerosGrandes>
            {n > 0 ? <NumeroGrande valor={n} etiqueta={n === 1 ? 'alumna se queda sin esta clase' : 'alumnas se quedan sin esta clase'} icono={<Users />} /> : null}
            {/* El dibujo dice «clases regresan a sus paquetes»; a quien trae Ilimitado no le regresa ninguna y la clase no
                dice quién es (duda 37, contestada por el usuario). */}
            {regresan > 0 ? <NumeroGrande valor={regresan} etiqueta={regresan === 1 ? 'reserva se le regresa' : 'reservas se les regresan'} icono={<RefreshCw />} /> : null}
          </NumerosGrandes>
        ) : null}
      </CuerpoHojaD33>
    </>
  );
}
```
(El orden de los ganchos de `CancelarClase` es el mismo que tenía `HojaCancelarClase`, más `useHojaAbierta` al principio, que es `use` y no lo cuenta la prueba: `tests/hoja-cancelar-clase.test.tsx` emula `useState`, `useRef` y `useEffect` por orden.)

- [ ] **Paso 4: correr las pruebas.**

`P exec vitest run tests/cancelar-reserva.test.tsx tests/hoja-cancelar-clase.test.tsx tests/clases-cancelar-reserva.test.ts tests/hoja-coach.test.tsx`
Esperado: PASA todo, sin tocar `hoja-cancelar-clase.test.tsx`. Si ese falla por el orden de los ganchos emulados (la hoja de la prueba es `CuerpoHojaD33`, y ahora adentro hay otro `CuerpoHojaD33` con sus `useRef`), no se cambia el componente: se corrige la prueba para que `pinta` siga contando igual en cada pintado (el árbol es el mismo en cada vuelta; lo que cambia es solo el número de celdas), y se dice en el informe de la tarea.
`P exec tsc --noEmit` y `P lint`: limpios.

- [ ] **Paso 5: commit.**

```
git -C <worktree> add src/app/panel/clases/hoja-cancelar-clase.tsx src/app/panel/clases/cancelar-reserva.tsx src/components/panel/hoja-reservar.tsx tests/cancelar-reserva.test.tsx
git -C <worktree> commit -m "Crítica 1, F9: las preguntas de cancelar de Clases, listas para usarse fuera de Clases"
git -C <worktree> log --format=%B -1 | grep -ci claude
```
Esperado del último: `0`.

---

### Tarea C5 · F9: «Cancelar» desde el Inicio, sin salir

**Depende de:** C4. **Turno:** Opus high (pantalla con dibujo, permisos). **Worktree:** `r-cd-c`.

**Dibujo:** vuelta 1, grupos F9·1 y F9·2, nombre corto («Cancelar»): `c1bAtajos` y `c1bCan`, `fuente\c1-b.js:316-372`; CSS `.c1b-ch` a `.c1b-li`, `c1-b.css:120-141`.

**Quién lo ve (spec §10 y §12):** `clases.cancelar` **o** `reservas.alumnas`, viendo clases (lee con `diaAction`, que pide `clases.ver_todas` o `clases.ver_propias`) y con Clases en su menú. Gerencia: Reservar, Nueva alumna, Cancelar. Recepción: Reservar, Nueva alumna, Cancelar, Vender paquete. La coach no lo tiene.

**Los tres pasos, en una sola hoja (`HojaD33`) sin salir del Inicio:**
1. «¿Qué clase?»: sin ícono, título al centro (`.b1-h>h2`, p1-linea.css:14), con ✕. El día con sus flechas (`DiaConFlechas`, letra 16/500, flechas de 44, apagadas a .35: `.c1b-dd`); debajo, una tarjeta blanca (`.c1b-li`: relleno 4 14, radio y sombra de tarjeta, entra subiendo 8 en .3 s) con un renglón por clase (`.c1b-re`: 56 de alto, 10 entre piezas, la foto de la coach de 40, la hora 17/500 y «con <coach>» 15 secundario en el mismo renglón si caben, a la derecha «n de 5» 15 secundario y la flecha de 18 secundaria; línea fina entre renglones; en computadora la hora en tierra al pasar; al apretar la foto se achica a .92 en .16 s). El lector oye «<Día>, <hora>, con <coach>, n de 5». Solo las que no han empezado; Recepción (sin `clases.cancelar`), solo las que tienen alumnas. Cargando: la tarjeta con «Cargando las clases…» (13 secundaria) y tres huesos de 44 (relleno 14 16, 10 entre piezas). Sin red: el tropiezo «No pudimos cargar las clases» · «Revisa tu internet y vuelve a intentar.» con «Intentar de nuevo». Sin clases: «Hoy ya no quedan clases» · «Busca en otro día con la flecha.» (ver «Preguntas», 1). Entre piezas, 14 (`.c1b-ch`).
2. «¿A quién le cancelas?» (o «Nadie ha reservado»), con renglón bajo el título «Hoy, 9:00 AM · con <coach>» (otro día: «Jueves 10, …»), sin ícono, al centro, con ✕: la tarjeta con las alumnas (su inicial de 40 y su nombre; el lector oye «Cancelar la reserva de <nombre>») y, aparte, otra tarjeta con «Cancelar toda la clase» (su ícono en un círculo de 40: `.d-ci`, fondo marfil y línea fina) solo si puede cancelar la clase (`acceso.cancelar`, que pide `clases.cancelar`); abajo, «Regresar» (secundario), que lleva al paso 1. Las alumnas solo con `reservas.alumnas`.
3. Las dos preguntas de Clases, reusadas (C4): «¿Cancelar la reserva de <nombre>?» (`CancelarReserva`, con el boleto de la clase) o «¿Cancelar esta clase?» (`CancelarClase`); su «No, dejarla» regresa al paso 2; sin ✕. Al terminar, su «Listo» de siempre y la hoja se cierra: el Inicio se vuelve a leer (`useLoDeAtras`) y queda con el cambio.

**Archivos:**
- Crear: `src/lib/panel/inicio-cancelar.ts` (lo que se decide sin pantalla), `src/app/panel/inicio/hoja-cancelar.tsx` (la hoja), `tests/inicio-cancelar.test.ts`.
- Modificar: `src/app/panel/inicio/circulos.ts` (regla), `hacer-algo.tsx` (abre la hoja), `secciones.tsx:63` (los días).
- Poner al día: `tests/inicio-circulos.test.ts`, `tests/inicio-tableta.test.tsx`, `tests/e2e/inicio.spec.ts` (CI).

**Se queda, con motivo:**
- El contexto de Clases: `CancelarReserva` lee `ahora` y `ocupar` (`useContextoDeClases`, `useGuardando`). La hoja del Inicio le da uno propio (`contextoDelInicio`) con esos dos de verdad y lo demás quieto; vive en `hoja-cancelar.tsx` para no tocar `clases/contexto.ts`, que es de la línea A.
- Los textos de «Listo» y de error de las dos preguntas son los de Clases, sin cambios.

- [ ] **Paso 1: las pruebas que fallan.**

En `tests/inicio-circulos.test.ts`:
- Línea 24: `expect(nombres(duena)).toEqual(['Reservar', 'Nueva alumna', 'Cancelar']);`
- El `it` de Recepción (26-30) pasa a:

```ts
  it('Recepción: cancela las reservas desde «Cancelar» (sin cancelar clases) y vende, también con solo cortesía', () => {
    expect(nombres(recepcion)).toEqual(['Reservar', 'Nueva alumna', 'Cancelar', 'Vender paquete']);
    expect(nombres(['alumnas.ver', 'paquetes.cortesia'])).toEqual(['Vender paquete']);
    expect(nombres(['alumnas.ver', 'clases.ver_todas', 'paquetes.vender', 'clases.cancelar'])).toEqual(['Cancelar']);
  });
```
- Línea 48: `expect(href(de(duena))).toEqual({ reservar: null, nueva: null, cancelar: null });`
- Línea 71: `expect(nombres(duena)).toEqual(['Reservar', 'Nueva alumna', 'Cancelar']);`
- Línea 94: `expect(nombres(duena, { destinos: { ...NADA, clases: true } })).toEqual(['Reservar', 'Cancelar']);`
- Al final del primer `describe`:

```ts
  it('«Cancelar» (crítica 1, F9): con `clases.cancelar` o con `reservas.alumnas`, viendo clases; abre su hoja aquí mismo', () => {
    expect(nombres(['clases.ver_todas', 'clases.cancelar'])).toEqual(['Cancelar']);
    expect(nombres(['clases.ver_todas', 'reservas.alumnas'])).toEqual(['Reservar', 'Cancelar']);
    expect(nombres(['clases.ver_propias', 'reservas.alumnas'])).toContain('Cancelar');
    // Sin ver clases no hay qué cancelar; la coach no lo tiene.
    expect(nombres(['clases.cancelar'])).toEqual([]);
    expect(nombres(['reservas.alumnas'])).toEqual([]);
    expect(nombres(coach, { conFicha: true })).not.toContain('Cancelar');
    expect(de(['clases.ver_todas', 'clases.cancelar'])[0].href).toBeNull();
  });
```

Crear `tests/inicio-cancelar.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import {
  SIN_CLASES_HOY,
  bajoTituloQuien,
  clasesParaCancelar,
  sinClasesTitulo,
  tituloQuien,
  vozDeClase,
} from '@/lib/panel/inicio-cancelar';
import { at } from './helpers/booking';

const HOY = '2026-12-09';
const lugar = (n: number, con: boolean): LugarEquipo =>
  ({ reformer: n, apartado: null, reserva: con ? { id: `b${n}`, alumna: { id: `s${n}`, name: `Alumna ${n}`, lastName: 'Prueba' } } : null }) as unknown as LugarEquipo;
const clase = (id: string, time: string, conLugar: number, o: Partial<ClaseEquipo> = {}): ClaseEquipo =>
  ({
    id, localDate: HOY, time, startsAt: at(HOY, time), status: 'programada', ocupados: conLugar,
    coach: { id: 'c1', name: 'Andrea Prueba', short: 'Andrea', first: 'Andrea', photo: null },
    lugares: [1, 2, 3, 4, 5].map((n) => lugar(n, n <= conLugar)), ...o,
  }) as ClaseEquipo;

describe('«Cancelar» del Inicio: qué clases salen (crítica 1, F9)', () => {
  const ahora = at(HOY, '08:52');
  const dia = [clase('a', '08:00', 3), clase('b', '09:00', 5), clase('c', '10:00', 0), clase('d', '18:00', 2, { status: 'cancelada' })];
  it('con `clases.cancelar`: las que no han empezado, también sin alumnas', () => {
    expect(clasesParaCancelar(dia, { todaLaClase: true }, ahora).map((c) => c.id)).toEqual(['b', 'c']);
  });
  it('sin él (Recepción): solo las que tienen alumnas', () => {
    expect(clasesParaCancelar(dia, { todaLaClase: false }, ahora).map((c) => c.id)).toEqual(['b']);
  });
  it('la hora llega como texto desde la acción: también cuenta', () => {
    const texto = dia.map((c) => ({ ...c, startsAt: c.startsAt.toISOString() as unknown as Date }));
    expect(clasesParaCancelar(texto, { todaLaClase: true }, ahora).map((c) => c.id)).toEqual(['b', 'c']);
  });
});

describe('«Cancelar» del Inicio: cómo se dice', () => {
  it('el renglón para el lector, el título y su renglón', () => {
    const c = clase('b', '09:00', 4);
    expect(vozDeClase(c, HOY)).toBe('Hoy, miércoles 9, 9:00 AM, con Andrea, 4 de 5');
    expect(bajoTituloQuien(c, HOY)).toBe('Hoy, 9:00 AM · con Andrea');
    expect(bajoTituloQuien({ ...c, localDate: '2026-12-10' }, HOY)).toBe('Jueves 10, 9:00 AM · con Andrea');
    expect(tituloQuien(4)).toBe('¿A quién le cancelas?');
    expect(tituloQuien(0)).toBe('Nadie ha reservado');
    expect(sinClasesTitulo(HOY, HOY)).toBe(SIN_CLASES_HOY);
  });
});
```

- [ ] **Paso 2: correrlas y verlas fallar.**

`P exec vitest run tests/inicio-circulos.test.ts tests/inicio-cancelar.test.ts`
Esperado: FALLA («Cancelar clase» y su dirección; `@/lib/panel/inicio-cancelar` no existe).

- [ ] **Paso 3: la regla y lo que se decide sin pantalla.**

`src/app/panel/inicio/circulos.ts`:
- El import de enlaces queda `import { HREF_ALUMNAS, HREF_SEMANA, hrefDeClase } from '@/lib/equipo/inicio/enlaces';` (`hrefDelDia` ya no se usa aquí).
- El renglón de `cancelar` pasa a:

```ts
  // «Cancelar» abre su hoja aquí mismo (crítica 1, F9; spec §10): cancelar la reserva de una alumna (`reservas.alumnas`) o
  // toda la clase (`clases.cancelar`); en las dos hay que ver clases (lee el día con `diaAction`). Así también Recepción.
  {
    clave: 'cancelar',
    nombre: 'Cancelar',
    sale: ({ permisos: p, destinos }) => (p.has('clases.cancelar') || p.has('reservas.alumnas')) && (p.has('clases.ver_todas') || p.has('clases.ver_propias')) && destinos.clases,
    href: () => null,
  },
```

Crear `src/lib/panel/inicio-cancelar.ts`:

```ts
import { timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { alumnasConLugar } from '@/lib/panel/clases/cancelar-clase';
import { diaDeLaClase } from '@/lib/panel/reservar';

/*
 * «Cancelar» desde el Inicio (crítica 1, F9; spec §10; `c1bCan`, c1-b.js:322-372): lo que se decide sin pantalla. Los
 * textos son los del dibujo.
 */

export const TITULO_QUE_CLASE = '¿Qué clase?';
export const CARGANDO_CLASES = 'Cargando las clases…';
export const NO_CARGARON = 'No pudimos cargar las clases';
export const REVISA_INTERNET = 'Revisa tu internet y vuelve a intentar.';
export const SIN_CLASES_HOY = 'Hoy ya no quedan clases';
/** Otro día sin clases (un domingo): el dibujo solo trae el de hoy. Ver «Preguntas para el usuario», 1, del plan. */
export const SIN_CLASES_OTRO_DIA = 'Ese día no hay clases';
export const OTRO_DIA = 'Busca en otro día con la flecha.';
export const CANCELAR_TODA = 'Cancelar toda la clase';

/**
 * Las clases que salen en «¿Qué clase?»: en pie y sin empezar; sin `clases.cancelar` (Recepción), solo las que tienen
 * alumnas: no hay nada más que pueda cancelar (spec §10). La hora puede llegar como texto desde la acción.
 */
export function clasesParaCancelar(clases: readonly ClaseEquipo[], o: { todaLaClase: boolean }, ahora: Date): ClaseEquipo[] {
  return clases.filter((c) => c.status === 'programada' && new Date(c.startsAt).getTime() > ahora.getTime() && (o.todaLaClase || alumnasConLugar(c) > 0));
}

export const sinClasesTitulo = (dia: string, hoy: string) => (dia === hoy ? SIN_CLASES_HOY : SIN_CLASES_OTRO_DIA);

/** «¿A quién le cancelas?» o, sin ninguna reservada, «Nadie ha reservado» (solo queda «Cancelar toda la clase»). */
export const tituloQuien = (conLugar: number) => (conLugar > 0 ? '¿A quién le cancelas?' : 'Nadie ha reservado');

/** Bajo el título del paso 2: «Hoy, 9:00 AM · con Andrea» o «Jueves 10, 9:00 AM · con Andrea». */
export const bajoTituloQuien = (c: Pick<ClaseEquipo, 'localDate' | 'time' | 'coach'>, hoy: string) =>
  `${c.localDate === hoy ? 'Hoy' : diaDeLaClase(c.localDate, hoy)}, ${timeLabel(c.time)} · con ${c.coach.short}`;

/** Lo que oye el lector en cada renglón de «¿Qué clase?»: «Hoy, miércoles 9, 9:00 AM, con Andrea, 4 de 5». */
export const vozDeClase = (c: Pick<ClaseEquipo, 'localDate' | 'time' | 'coach' | 'ocupados' | 'lugares'>, hoy: string) =>
  `${diaDeLaClase(c.localDate, hoy)}, ${timeLabel(c.time)}, con ${c.coach.short}, ${c.ocupados} de ${c.lugares.length}`;
```
(Antes de dar esto por bueno, mirar que `timeLabel('09:00')` dé `9:00 AM`: `grep -n "export function timeLabel\|export const timeLabel" src/lib/booking/time.ts`. Si da otra forma, las pruebas de arriba se ajustan a lo que dé, porque es la hora que ya usa todo el panel.)

- [ ] **Paso 4: correrlas y verlas pasar.**

`P exec vitest run tests/inicio-circulos.test.ts tests/inicio-cancelar.test.ts` → PASA.

- [ ] **Paso 5: la hoja.**

Crear `src/app/panel/inicio/hoja-cancelar.tsx`:

```tsx
'use client';

import { CalendarX, ChevronRight, CircleX, WifiOff } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { alumnaDeLaClaseAction, diaAction } from '@/app/panel/clases/actions';
import { CancelarReserva } from '@/app/panel/clases/cancelar-reserva';
import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { BoletoDeCancelar, CancelarClase } from '@/app/panel/clases/hoja-cancelar-clase';
import { Avatar } from '@/components/kit/avatar';
import { Forma, Hueso } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Tropiezo } from '@/components/panel/hoja-d33';
import { DiaConFlechas } from '@/components/panel/hoja-reservar';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import {
  CANCELAR_TODA,
  CARGANDO_CLASES,
  NO_CARGARON,
  OTRO_DIA,
  REVISA_INTERNET,
  TITULO_QUE_CLASE,
  bajoTituloQuien,
  clasesParaCancelar,
  sinClasesTitulo,
  tituloQuien,
  vozDeClase,
} from '@/lib/panel/inicio-cancelar';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';

type Paso =
  | { tipo: 'clase' }
  | { tipo: 'quien'; clase: ClaseEquipo }
  | { tipo: 'reserva'; clase: ClaseEquipo; reserva: ReservaEquipo }
  | { tipo: 'toda'; clase: ClaseEquipo };

/** Entre piezas, 14 (`.d-hoja.c1b-ch`, c1-b.css:121). */
const CUERPO = 'gap-3.5';
/**
 * La tarjeta de renglones (`.c1b-li`, c1-b.css:127): blanca, radio y sombra de tarjeta, relleno 4 14; entra subiendo 8 en .3 s
 * (`c1b-en`, c1-b.css:11 y 140); sin movimiento, aparece sin más.
 */
const TARJETA = 'flex flex-col divide-y divide-line rounded-card bg-surface px-3.5 py-1 shadow-card motion-safe:animate-[luma-entra_300ms_var(--e-ui)_both]';
/**
 * Un renglón (`.c1b-re`, c1-b.css:129-139): 56 de alto, 10 entre piezas, a la izquierda; en computadora el título en tierra al
 * pasar; al apretar, la foto o el círculo a .92 en .16 s.
 */
const RENGLON =
  'group flex min-h-14 w-full items-center gap-2.5 text-left text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
/** Lo que se aprieta: la foto de 40 o el círculo del ícono. */
const APRIETA = 'motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:group-active:scale-[.92]';
/** Los textos: el título 17/500 y su detalle 15 secundario en el mismo renglón si caben, a 8. */
const TEXTOS = 'flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2';
const TITULO = 'text-[1.0625rem] leading-[1.3] font-medium transition-colors duration-200 lg:group-hover:text-em';
const DETALLE = 'text-[0.9375rem] text-muted-ink not-italic';
const FLECHA = <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />;

/**
 * Las preguntas de Clases leen su contexto: `ahora` (lo que falta para la clase) y `ocupar` (`useGuardando`). Fuera de Clases
 * no hay pantalla que se vuelva a leer sola ni a dónde moverse: lo demás se queda quieto.
 */
function contextoDelInicio(permisos: ReadonlySet<PermissionKey>, hoy: string, ahora: Date): ContextoDeClases {
  const nada = () => {};
  return {
    permisos,
    ventana: { hoy, desde: hoy, vistaHasta: hoy, abiertosAntes: [], armadoHasta: hoy, descansa: [], descansosConClase: [], listaAbreMinutos: 0 },
    dia: hoy,
    titulo: 'Clases',
    ir: nada,
    abrirClase: nada,
    cerrarClase: nada,
    yendo: false,
    yendoA: null,
    yendoAClase: null,
    ahora,
    ocupar: () => nada,
  };
}

/**
 * «Cancelar» desde el Inicio (crítica 1, F9; spec §10; `c1bCan`, c1-b.js:322-372): una sola hoja con tres pasos, sin salir
 * del Inicio. «¿Qué clase?» y «¿A quién le cancelas?», sin ícono, al centro y con ✕ («Regresar» lleva la ✕ además, D-69);
 * las dos preguntas de Clases, reusadas, con su «No, dejarla» que regresa al paso 2 y sin ✕. Cada apertura nace de nuevo
 * (`key`, hacer-algo.tsx): empieza en hoy y en el paso 1.
 */
export function HojaCancelar({
  open,
  onOpenChange,
  hoy,
  dias,
  permisos,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  hoy: string;
  /** Los días con flechas: los mismos de «Reservar» (los que ve la alumna). */
  dias: string[];
  permisos: ReadonlySet<PermissionKey>;
}) {
  const [dia, setDia] = useState(hoy);
  const [paso, setPaso] = useState<Paso>({ tipo: 'clase' });
  const [ahora] = useState(() => new Date());
  const contexto = useMemo(() => contextoDelInicio(permisos, hoy, ahora), [permisos, hoy, ahora]);
  const cerrar = () => onOpenChange(false);
  const aQuien = (clase: ClaseEquipo) => setPaso({ tipo: 'quien', clase });
  let cuerpo: ReactNode;
  if (paso.tipo === 'clase') {
    cuerpo = <QueClase dia={dia} dias={dias} hoy={hoy} permisos={permisos} alDia={setDia} alElegir={aQuien} />;
  } else if (paso.tipo === 'quien') {
    const c = paso.clase;
    cuerpo = (
      <AQuien
        clase={c}
        hoy={hoy}
        permisos={permisos}
        alReserva={(reserva) => setPaso({ tipo: 'reserva', clase: c, reserva })}
        alToda={() => setPaso({ tipo: 'toda', clase: c })}
        alRegresar={() => setPaso({ tipo: 'clase' })}
      />
    );
  } else if (paso.tipo === 'toda') {
    cuerpo = <CancelarClase clase={paso.clase} hoy={hoy} volver={() => aQuien(paso.clase)} cerrar={cerrar} />;
  } else {
    cuerpo = <ReservaPorCancelar clase={paso.clase} reserva={paso.reserva} hoy={hoy} volver={() => aQuien(paso.clase)} cerrar={cerrar} />;
  }
  return (
    <Contexto value={contexto}>
      <HojaD33 open={open} onOpenChange={onOpenChange} icono={null} centrado titulo={TITULO_QUE_CLASE} sinSalida botones={null}>
        {cuerpo}
      </HojaD33>
    </Contexto>
  );
}

/** Paso 1, «¿Qué clase?»: el día con sus flechas y sus clases (lee con `diaAction`). */
function QueClase({
  dia,
  dias,
  hoy,
  permisos,
  alDia,
  alElegir,
}: {
  dia: string;
  dias: string[];
  hoy: string;
  permisos: ReadonlySet<PermissionKey>;
  alDia: (d: string) => void;
  alElegir: (c: ClaseEquipo) => void;
}) {
  const [intento, setIntento] = useState(0);
  const leida = useLectura(`${dia}#${intento}`, () => diaAction(dia));
  let lista: ReactNode;
  if (!leida || leida.tipo === 'cargando') {
    // `.c1b-li[aria-busy]` (c1-b.css:128): 14 16 de relleno y 10 entre piezas; «Cargando las clases…» 13 secundaria (`.c-car`).
    lista = (
      <div aria-busy="true" className="flex flex-col gap-2.5 rounded-card bg-surface px-4 py-3.5 shadow-card">
        <p className="text-[0.8125rem] text-muted-ink">{CARGANDO_CLASES}</p>
        <Hueso alto={44} />
        <Hueso alto={44} />
        <Hueso alto={44} />
      </div>
    );
  } else if (leida.tipo === 'error') {
    lista = (
      <div className="flex flex-col items-center">
        <Tropiezo icono={<WifiOff />} titulo={NO_CARGARON} texto={REVISA_INTERNET} />
        <Button variant="secondary" className="mt-2" onClick={() => setIntento((n) => n + 1)}>
          Intentar de nuevo
        </Button>
      </div>
    );
  } else {
    const clases = clasesParaCancelar(leida.datos, { todaLaClase: permisos.has('clases.cancelar') }, new Date());
    lista =
      clases.length === 0 ? (
        <Tropiezo icono={<CalendarX />} titulo={sinClasesTitulo(dia, hoy)} texto={OTRO_DIA} />
      ) : (
        <ul className={TARJETA}>
          {clases.map((c) => (
            <li key={c.id}>
              <button type="button" aria-label={vozDeClase(c, hoy)} onClick={() => alElegir(c)} className={RENGLON}>
                <Avatar name={c.coach.first} src={c.coach.photo} className={cn('size-10 text-[0.9375rem]', APRIETA)} />
                <span className={TEXTOS}>
                  <b className={TITULO}>{timeLabel(c.time)}</b>
                  <em className={DETALLE}>con {c.coach.short}</em>
                </span>
                <i className="shrink-0 text-[0.9375rem] text-muted-ink not-italic">
                  {c.ocupados} de {c.lugares.length}
                </i>
                {FLECHA}
              </button>
            </li>
          ))}
        </ul>
      );
  }
  return (
    <CuerpoHojaD33 className={CUERPO} botones={null}>
      {/* `.c1b-dd` (c1-b.css:123-126): el día 16/500 al centro, flechas de 44 apagadas a .35 en la orilla. */}
      <DiaConFlechas dias={dias} valor={dia} hoy={hoy} alCambiar={alDia} className="text-base [&_button[aria-disabled=true]]:opacity-35! [&_button:disabled]:opacity-35!" />
      {lista}
    </CuerpoHojaD33>
  );
}

/** Paso 2, «¿A quién le cancelas?»: sus alumnas (con `reservas.alumnas`) y, aparte, toda la clase (con `clases.cancelar`). */
function AQuien({
  clase: c,
  hoy,
  permisos,
  alReserva,
  alToda,
  alRegresar,
}: {
  clase: ClaseEquipo;
  hoy: string;
  permisos: ReadonlySet<PermissionKey>;
  alReserva: (r: ReservaEquipo) => void;
  alToda: () => void;
  alRegresar: () => void;
}) {
  const conLugar = c.lugares.flatMap((l) => (l.reserva ? [l.reserva] : []));
  const alumnas = permisos.has('reservas.alumnas') ? conLugar : [];
  return (
    <>
      <CambiaEncabezado icono={null} centrado titulo={tituloQuien(conLugar.length)} bajoTitulo={bajoTituloQuien(c, hoy)} sinSalida />
      <CuerpoHojaD33
        className={CUERPO}
        botones={
          <BotonesHoja
            principal={
              <Button variant="outline" onClick={alRegresar}>
                Regresar
              </Button>
            }
          />
        }
      >
        {alumnas.length > 0 ? (
          <ul className={TARJETA}>
            {alumnas.map((r) => {
              const nombre = `${r.alumna.name} ${r.alumna.lastName}`.trim();
              return (
                <li key={r.id}>
                  <button type="button" aria-label={`Cancelar la reserva de ${nombre}`} onClick={() => alReserva(r)} className={RENGLON}>
                    <Avatar name={r.alumna.name} className={cn('size-10 text-[0.9375rem]', APRIETA)} />
                    <span className={TEXTOS}>
                      <b className={TITULO}>{nombre}</b>
                    </span>
                    {FLECHA}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {c.acceso.cancelar ? (
          // `.c1b-to`: su propia tarjeta; el ícono en el círculo de 40 de `.d-ci` (libre-d.css:20-21).
          <div className={TARJETA}>
            <button type="button" onClick={alToda} className={RENGLON}>
              <span
                aria-hidden
                className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-background inset-ring inset-ring-line [&>svg]:size-5 [&>svg]:stroke-[1.8]', APRIETA, 'motion-safe:group-active:bg-arena')}
              >
                <CalendarX />
              </span>
              <span className={TEXTOS}>
                <b className={TITULO}>{CANCELAR_TODA}</b>
              </span>
              {FLECHA}
            </button>
          </div>
        ) : null}
      </CuerpoHojaD33>
    </>
  );
}

/**
 * Paso 3 de una reserva: lo de la alumna se lee al llegar (si cancela a tiempo o tarde lo decide el servidor) y luego va la
 * pregunta de Clases con el boleto de la clase. Mientras se lee, el título de la pregunta, el boleto y dos huesos; si no se
 * pudo, el error con «Intentar de nuevo» y su «No, dejarla» (ver «Preguntas para el usuario», 2, del plan).
 */
function ReservaPorCancelar({ clase, reserva, hoy, volver, cerrar }: { clase: ClaseEquipo; reserva: ReservaEquipo; hoy: string; volver: () => void; cerrar: () => void }) {
  const [intento, setIntento] = useState(0);
  const leida = useLectura(`${reserva.id}#${intento}`, () => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
  const boleto = <BoletoDeCancelar clase={clase} hoy={hoy} />;
  if (leida?.tipo === 'lista') return <CancelarReserva clase={clase} reserva={reserva} alumna={leida.datos} volver={volver} cerrar={cerrar} boleto={boleto} />;
  return (
    <>
      <CambiaEncabezado icono={<CircleX />} titulo={`¿Cancelar la reserva de ${reserva.alumna.name}?`} sinSalida={false} />
      {leida?.tipo === 'error' ? (
        <NoSeLeyo mensaje={leida.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir="No, dejarla" alSalir={volver} />
      ) : (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          <Forma alto={56} renglones={2} />
        </CuerpoHojaD33>
      )}
    </>
  );
}
```

`src/app/panel/inicio/hacer-algo.tsx`:
- Import nuevo: `import { HojaCancelar } from './hoja-cancelar';`
- Dentro de `HacerAlgo`:

```ts
  const [hoja, setHoja] = useState<'reservar' | 'nueva' | 'cancelar' | null>(null);
  // Cada vez que se abre «Cancelar», su hoja nace de nuevo (hoy y el paso 1).
  const [vez, setVez] = useState(0);
```
  y `abrir`:

```ts
  const abrir = (clave: ClaveCirculo) => {
    if (clave === 'cancelar') {
      setVez((v) => v + 1);
      return setHoja('cancelar');
    }
    setHoja(clave === 'nueva' ? 'nueva' : 'reservar');
  };
```
- Debajo de la línea de `HojaReservar`:

```tsx
      {tiene('cancelar') && <HojaCancelar key={vez} open={hoja === 'cancelar'} onOpenChange={cerrar} hoy={hoy} dias={dias} permisos={perms} />}
```

`src/app/panel/inicio/secciones.tsx:63` (los días también para quien solo cancela clases):

```ts
    dias: perms.has('reservas.alumnas') || perms.has('clases.cancelar') ? diasQueVe(hoy, await getBookingRules(db), await diasAbiertos(db, hoy)) : [hoy],
```
y en el comentario de arriba, «y los días de «Reservar»» pasa a «y los días de «Reservar» y «Cancelar»».

`tests/inicio-tableta.test.tsx:21`: `{ clave: 'cancelar', nombre: 'Cancelar', href: null },`.

- [ ] **Paso 6: correr las pruebas.**

`P exec vitest run tests/inicio-circulos.test.ts tests/inicio-cancelar.test.ts tests/inicio-tableta.test.tsx tests/hoja-cancelar-clase.test.tsx tests/cancelar-reserva.test.tsx`
Esperado: PASA. `P exec tsc --noEmit` y `P lint`: limpios.

- [ ] **Paso 7: las pruebas de navegador (se corren en la CI).**

En `tests/e2e/inicio.spec.ts`, `describe('Hacer algo')`:
- Gerencia (395-399):

```ts
    test('reservar y cancelar, sin «Cobrar» ni lo de las coaches', async ({ page }) => {
      await visit(page, '/panel');
      expect(await nombres(page)).toEqual(['Reservar', ...(existe('clases') ? ['Cancelar'] : [])]);
    });
    test('«Cancelar» pregunta aquí mismo: ¿qué clase?, ¿a quién?, «Regresar» y la ✕, sin salir del Inicio (crítica 1, F9)', async ({ page }) => {
      test.skip(!existe('clases'), 'Sin Clases no hay atajo.');
      await visit(page, '/panel');
      await seccion(page).getByRole('button', { name: 'Cancelar' }).click();
      const hoja = page.getByRole('dialog');
      await expect(hoja).toHaveAccessibleName('¿Qué clase?');
      // La primera clase que aún no empieza: si hoy ya no queda ninguna, la de otro día, con la flecha.
      const clases = hoja.getByRole('button', { name: /, con .+, \d+ de \d+$/ });
      for (let n = 0; n < 3 && (await clases.count()) === 0; n++) {
        await hoja.getByRole('button', { name: 'El día siguiente' }).click();
        await expect(hoja.getByText('Cargando las clases…')).toHaveCount(0);
      }
      await clases.first().click();
      await expect(hoja).toHaveAccessibleName(/^(¿A quién le cancelas\?|Nadie ha reservado)$/);
      await expect(hoja.getByRole('button', { name: 'Cancelar toda la clase' })).toBeVisible();
      await revisarAccesibilidad(page, '[role="dialog"]');
      await hoja.getByRole('button', { name: 'Regresar' }).click();
      await expect(hoja).toHaveAccessibleName('¿Qué clase?');
      await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(/\/panel$/);
    });
```
- Recepción (414-419):

```ts
    test('reservar, cancelar (sus reservas) y vender', async ({ page }) => {
      await visit(page, '/panel');
      expect(await nombres(page)).toEqual(['Reservar', ...(existe('clases') ? ['Cancelar'] : []), ...(existe('alumnas') ? ['Vender paquete'] : [])]);
    });
    test('«Cancelar»: solo clases con alumnas y sin «Cancelar toda la clase» (crítica 1, F9)', async ({ page }) => {
      test.skip(!existe('clases'), 'Sin Clases no hay atajo.');
      await visit(page, '/panel');
      await seccion(page).getByRole('button', { name: 'Cancelar' }).click();
      const hoja = page.getByRole('dialog');
      const clases = hoja.getByRole('button', { name: /, con .+, \d+ de \d+$/ });
      for (let n = 0; n < 3 && (await clases.count()) === 0; n++) {
        await hoja.getByRole('button', { name: 'El día siguiente' }).click();
        await expect(hoja.getByText('Cargando las clases…')).toHaveCount(0);
      }
      await expect(clases.filter({ hasText: /^0 de/ })).toHaveCount(0);
      await clases.first().click();
      await expect(hoja).toHaveAccessibleName('¿A quién le cancelas?');
      await expect(hoja.getByRole('button', { name: /^Cancelar la reserva de / }).first()).toBeVisible();
      await expect(hoja.getByRole('button', { name: 'Cancelar toda la clase' })).toHaveCount(0);
    });
```
(Las dos solo abren y regresan: no cancelan nada, así no tocan los datos de las demás pruebas. Las preguntas de cancelar ya las prueban `clases-clase.spec.ts` y `contenido.spec.ts`.)

- [ ] **Paso 8: commit.**

```
git -C <worktree> add src/lib/panel/inicio-cancelar.ts src/app/panel/inicio/hoja-cancelar.tsx src/app/panel/inicio/circulos.ts src/app/panel/inicio/hacer-algo.tsx src/app/panel/inicio/secciones.tsx tests/inicio-circulos.test.ts tests/inicio-cancelar.test.ts tests/inicio-tableta.test.tsx tests/e2e/inicio.spec.ts
git -C <worktree> commit -m "Crítica 1, F9: «Cancelar» desde el Inicio, sin salir"
git -C <worktree> log --format=%B -1 | grep -ci claude
```
Esperado del último: `0`.

---

### Tarea C-final · F4: el ancho de página y mañana y tarde con sol y luna

**Depende de:** las líneas A, B, C y D traídas a `reservas-critica-dibujo` (tanda 2, sola). **Turno:** Opus high (armazón y pantallas con dibujo). **Worktree:** `r-critica-dibujo`.

**Dibujo:** vuelta 1, grupos F4·1 y F4·2, elegidos «tope 1280» y «título con sol o luna» (ELECCIONES-CRITICA-1, F4, APROBADO; manda sobre la recomendación «título en letra» de DIBUJO-a). CSS: `.c1a-m-t1280 .d-pg` y `.d-pg.d-con` (`fuente\c1-a.css:20` y `:24`), `.c1a .d-sec .d-et`, `.c1a-tu` y su `container c1atu` (`c1-a.css:4`, `:8`, `:28-32`); JS `c1dia` (`c1-a.js:60-74`, los títulos en `:68-69`).

**Las cuentas del margen** (comprobadas contra `c1-a.css:20` y `:24`):
- `<main>` ya deja 40 por lado en computadora (`shell.tsx:115`, `lg:px-10`). `AnchoPagina` es `mx-auto w-full max-w-[1280px]`: con ventana de contenido `W`, cada lado queda en `40 + max(0, (W − 80 − 1280) / 2) = max(40px, (W − 1280) / 2)`, el relleno del dibujo.
- Con `ConLado` adentro, su rejilla se come los 40 de la derecha (`lg:-mr-10`, `con-lado.tsx:17`): las dos columnas juntas van de `(W − 1280)/2` a `(W + 1360)/2`, el bloque de 1360 centrado del dibujo (`max(0px, (100% − 1360px)/2)`), con sus 40 de la izquierda y los 32 de la columna. No hace falta otra regla.
- Por debajo de 1360 de contenido no cambia nada: hoy a 1280 y a 1440 (con el menú) el contenido mide menos de 1280. Solo se nota en ventanas anchas (1920).
- Celular y tableta: `max-w-[1280px]` no pesa (el contenido es más angosto).

**Archivos:**
- Crear: `src/components/kit/ancho-pagina.tsx`, `tests/ancho-pagina.test.tsx`.
- Modificar: `src/components/kit/con-lado.tsx:11` (comentario).
- Modificar (con `AnchoPagina`): `src/app/panel/page.tsx`; `src/app/panel/clases/clases-vista.tsx` (día y semana: envuelve las dos, así `vista-semana.tsx` no cambia); `src/app/panel/clases/loading.tsx`; `src/app/panel/alumnas/alumnas-vista.tsx`; `src/app/panel/alumnas/loading.tsx`; `src/app/panel/mi-perfil/my-profile.tsx`; `src/app/panel/usuarios/users-view.tsx`; `src/app/panel/usuarios/(personas)/loading.tsx`; `src/app/panel/ajustes/ajustes-lista.tsx` y, en `src/app/panel/ajustes/`: `horario/loading.tsx`, `horario/page.tsx`, `icono/loading.tsx`, `icono/page.tsx`, `paquetes/loading.tsx`, `paquetes/page.tsx`, `politicas/loading.tsx`, `politicas/page.tsx`, `reformers/loading.tsx`, `reformers/page.tsx`, `textos/loading.tsx`, `textos/page.tsx`, `textos/[doc]/documento.tsx`, `textos/[doc]/loading.tsx`, `textos/[doc]/page.tsx`, `textos/[doc]/permiso-salud.tsx`.
- Modificar: `src/app/panel/clases/vista-dia.tsx` (mañana y tarde).
- Poner al día (CI): `tests/e2e/clases-dia.spec.ts:230-233`.

**Se quedan:** Cuenta (`cuenta/page.tsx`, `max-w-[60rem]`, un formulario) y Avisos, en su ancho de hoy (spec §7). El buscador y la campana están en la barra del armazón, fuera de `<main>`: no se mueven. Las páginas de la alumna con `max-w-[1280px]` (`src/app/alumna/…`, `src/components/alumna/vitrina.tsx`) no son del panel.

- [ ] **Paso 1: la prueba que falla.**

Crear `tests/ancho-pagina.test.tsx`:

```tsx
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnchoPagina } from '@/components/kit/ancho-pagina';

const RAIZ = join(__dirname, '..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');
/** Los archivos de una carpeta del panel, con su ruta desde la raíz. */
const delPanel = (dir: string) =>
  (readdirSync(join(RAIZ, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f).replaceAll('\\', '/'));

describe('el ancho de página del panel (crítica 1, F4)', () => {
  it('tope de 1280 al centro, a todo lo ancho; suma las clases de quien lo usa', () => {
    const html = renderToStaticMarkup(<AnchoPagina className="flex flex-col gap-4">hola</AnchoPagina>);
    const clases = /class="([^"]*)"/.exec(html)?.[1].split(' ');
    expect(clases).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[1280px]', 'flex', 'flex-col', 'gap-4']));
    expect(html).toContain('hola');
  });

  it('nadie en el panel escribe el tope a mano: ni 1280 ni el 1152 de antes', () => {
    for (const f of delPanel('src/app/panel')) {
      const t = readFileSync(join(RAIZ, f), 'utf8');
      expect(t, f).not.toContain('max-w-[1280px]');
      expect(t, f).not.toContain('max-w-6xl');
    }
  });

  it('lo usan Inicio, Clases, Alumnas, Mi perfil, Cuentas y Ajustes; Cuenta se queda en 960', () => {
    for (const f of [
      'src/app/panel/page.tsx',
      'src/app/panel/clases/clases-vista.tsx',
      'src/app/panel/clases/loading.tsx',
      'src/app/panel/alumnas/alumnas-vista.tsx',
      'src/app/panel/alumnas/loading.tsx',
      'src/app/panel/mi-perfil/my-profile.tsx',
      'src/app/panel/usuarios/users-view.tsx',
      'src/app/panel/usuarios/(personas)/loading.tsx',
      'src/app/panel/ajustes/ajustes-lista.tsx',
      'src/app/panel/ajustes/paquetes/page.tsx',
      'src/app/panel/ajustes/textos/[doc]/documento.tsx',
    ]) {
      expect(leer(f), f).toContain('<AnchoPagina');
    }
    expect(leer('src/app/panel/cuenta/page.tsx')).toContain('max-w-[60rem]');
    expect(leer('src/app/panel/cuenta/page.tsx')).not.toContain('AnchoPagina');
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.**

`P exec vitest run tests/ancho-pagina.test.tsx`
Esperado: FALLA (`@/components/kit/ancho-pagina` no existe).

- [ ] **Paso 3: la pieza.**

Crear `src/components/kit/ancho-pagina.tsx`:

```tsx
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * El ancho de una página del panel (crítica 1, F4; spec §7; `.c1a-m-t1280 .d-pg`, c1-a.css:20): tope de 1280 al centro. Con
 * los 40 de `<main>` en computadora (shell.tsx), el relleno de cada lado queda en `max(40px, (100% - 1280px) / 2)`, igual que
 * Ajustes antes. Con `ConLado` adentro, su rejilla se come los 40 de la derecha: las dos columnas juntas topan en 1360 con sus
 * rellenos (`.d-pg.d-con`, c1-a.css:24). La usan Inicio, Clases (día y semana), Alumnas, Mi perfil, Cuentas y Ajustes; Cuenta
 * se queda en 960 (un formulario) y Avisos, en su ancho. Se puede pintar en el servidor.
 */
export function AnchoPagina({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn('mx-auto w-full max-w-[1280px]', className)} />;
}
```

En `src/components/kit/con-lado.tsx:11`, la última frase del comentario («`ConLado` va siempre directo en la página, sin tope de ancho alrededor.») pasa a:

```ts
 * cabe desde 736) y la columna pone el suyo (32 y 32, .d-de2): así el centro mide lo del dibujo. `ConLado` va dentro de
 * `AnchoPagina` (crítica 1, F4): como se come los 40 de la derecha, con el tope de 1280 las dos columnas topan en 1360.
```

- [ ] **Paso 4: ponerla en cada página.**

En cada archivo, sumar `import { AnchoPagina } from '@/components/kit/ancho-pagina';` y:

1. **Inicio**, `src/app/panel/page.tsx`: el `return` pasa a

```tsx
  return (
    <AnchoPagina>
      <Suspense fallback={forma}>
        <Dia yo={yo} now={now} />
      </Suspense>
    </AnchoPagina>
  );
```

2. **Clases**, `src/app/panel/clases/clases-vista.tsx`: dentro de `HojasDeClasesProvider`, envolver los dos hermanos (`{enSemana && <div className="hidden lg:block">…</div>}` y `<ConLado …>…</ConLado>`) en `<AnchoPagina>…</AnchoPagina>`. `src/app/panel/clases/loading.tsx`: `<div aria-busy="true" className="cargando-tarde flex flex-col gap-4">` → `<AnchoPagina aria-busy="true" className="cargando-tarde flex flex-col gap-4">` y su `</div>` de cierre → `</AnchoPagina>`.

3. **Alumnas**, `src/app/panel/alumnas/alumnas-vista.tsx`: envolver `<ConLado …>…</ConLado>` (dentro de `HojasDeAlumnasProvider`) en `<AnchoPagina>`. `src/app/panel/alumnas/loading.tsx`: el `<section aria-label="Alumnas" className="cargando-tarde @container/lista …">` queda igual y se envuelve en `<AnchoPagina>` (el `@container/lista` tiene que seguir midiendo la sección).

4. **Mi perfil**, `src/app/panel/mi-perfil/my-profile.tsx`: envolver `<ConLado enAngosto="no" …>…</ConLado>` en `<AnchoPagina>`; el `Sheet` de «Tu tarjeta» se queda fuera, en el fragmento.

5. **Cuentas**, `src/app/panel/usuarios/users-view.tsx:50`: `<div className="mx-auto flex max-w-6xl flex-col gap-6">` → `<AnchoPagina className="flex flex-col gap-6">`, y su cierre (el último `</div>` antes del `);` de ese `return`) → `</AnchoPagina>`. `src/app/panel/usuarios/(personas)/loading.tsx:63`: `<div className="cargando-tarde mx-auto flex max-w-6xl flex-col gap-6">` → `<AnchoPagina className="cargando-tarde flex flex-col gap-6">` y su cierre igual.

6. **Ajustes**: en cada archivo de la lista, la etiqueta que abre con `mx-auto … w-full max-w-[1280px]` pasa a `AnchoPagina` con las mismas clases menos `mx-auto`, `w-full` y `max-w-[1280px]`, y con sus demás atributos; su cierre (la que cierra ese elemento: el último `</div>` antes del `);` del `return`) pasa a `</AnchoPagina>`:
   - `ajustes-lista.tsx:31`: `<div className="mx-auto w-full max-w-[1280px]">` → `<AnchoPagina>`.
   - Las `page.tsx` de `horario`, `icono`, `paquetes`, `politicas`, `reformers`, `textos`, `textos/[doc]` y `textos/[doc]/permiso-salud.tsx`: `<div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">` → `<AnchoPagina className="flex flex-col gap-4 lg:gap-6">`.
   - Sus `loading.tsx` (`horario`, `icono`, `paquetes`, `politicas`, `reformers`, `textos`): `<div className="cargando-tarde mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">` → `<AnchoPagina className="cargando-tarde flex flex-col gap-4 lg:gap-6">`.
   - `textos/[doc]/loading.tsx:47`: `<div role="status" className="cargando-tarde mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">` → `<AnchoPagina role="status" className="cargando-tarde flex flex-col gap-4 lg:gap-6">`.
   - `textos/[doc]/documento.tsx:95`: `<div className="@container/textos mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">` → `<AnchoPagina className="@container/textos flex flex-col gap-4 lg:gap-6">`.
   (Si la línea B cambió `horario/page.tsx`, se busca la etiqueta con `grep -n "max-w-\[1280px\]"`: la regla es la misma.)

- [ ] **Paso 5: mañana y tarde en el día de computadora.**

En `src/app/panel/clases/vista-dia.tsx` (la línea A lo cambió antes: ubicar cada pieza con `grep -n "FICHAS_PC\|lg:contents\|TURNO\[t.turno\]\|justify-end lg:flex" src/app/panel/clases/vista-dia.tsx`):

1. Al import de lucide, sumar `Moon` y `Sun`. Debajo de `const TURNO = …`:

```ts
/** El sol y la luna de cada turno, en computadora (crítica 1, F4; `c1sol` y `c1luna`, c1-a.js:6-7 y 68). */
const ICONO_TURNO = { manana: Sun, tarde: Moon } as const;
```

2. `FICHAS` pasa a (y se borra `FICHAS_PC` con su comentario):

```ts
/**
 * Las fichas de un turno: de tres desde 34rem de día; desde 1100 (68.75rem), de cuatro (crítica 1, F4; `container c1atu`,
 * c1-a.css:30-32: así «Agregar una clase» cabe junto a las tres de la tarde y no queda sola abajo). Solo la computadora
 * llega a ese ancho.
 */
const FICHAS = 'grid grid-cols-1 gap-2.5 @min-[34rem]/dia:grid-cols-3 @min-[34rem]/dia:gap-3 @min-[68.75rem]/dia:grid-cols-4';
```

3. El comentario de `LasClases` pasa a:

```ts
/**
 * Las clases del día, por turno con su título, en todos los anchos (p1; crítica 1, F4: en computadora también, con su sol o
 * su luna de 18 en tierra, `.c1a-tu .d-sec`, c1-a.css:4 y 28-29; antes iban en una sola rejilla, duda 24). «Abrir ya», en el
 * renglón del primer título.
 */
```

4. Borrar la línea `{abrirYa && <div className="hidden min-h-7 items-center justify-end lg:flex">{abrirYa}</div>}`.

5. El bloque de los turnos pasa a:

```tsx
      {turnos.length > 0 && (
        <div className="flex flex-col gap-4">
          {turnos.map((t, n) => {
            const Icono = ICONO_TURNO[t.turno];
            return (
              // `.c1a-tu` (c1-a.css:8): 12 entre el título y sus fichas en computadora; 16 en celular, como antes.
              <section key={t.turno} aria-label={TURNO[t.turno]} className="flex flex-col gap-4 lg:gap-3">
                {/* `d-sec`, libre-d.css:21-23; en computadora, 4 arriba (c1-a.css:28). */}
                <header className="mt-2 flex min-h-7 items-center justify-between gap-3 lg:mt-1">
                  <h2 className={cn(EYEBROW_CLASS, 'inline-flex items-center gap-2')}>
                    <Icono aria-hidden strokeWidth={1.8} className="hidden size-[1.125rem] shrink-0 text-em lg:block" />
                    {TURNO[t.turno]}
                  </h2>
                  {n === 0 && abrirYa}
                </header>
                <ul className={FICHAS}>
                  {t.clases.map((c) => (
                    <li key={c.id}>
                      <Entra i={lugar++} className="h-full">
                        <TarjetaClase clase={c} estado={estado} esCoach={esCoach} abierta={c.id === claseAbierta} />
                      </Entra>
                    </li>
                  ))}
                  {n === turnos.length - 1 && ficha}
                </ul>
              </section>
            );
          })}
        </div>
      )}
```
(Si la línea A cambió lo de adentro de cada `<li>` o el `abrirYa`, se deja como lo dejó A: este paso solo cambia el envoltorio, el título y las fichas.)

6. En `abrirYa`, la clase `lg:text-[0.9375rem]!` del botón se queda (en el renglón del título, como en el dibujo de computadora).

- [ ] **Paso 6: correr las pruebas.**

`P exec vitest run tests/ancho-pagina.test.tsx tests/clases-clase-vista.test.tsx tests/hoja-cerrar-dia.test.tsx` → PASA.
`P exec vitest run tests/tokens.test.ts` → PASA (no se escribió ningún token a mano).
`P exec tsc --noEmit` y `P lint`: limpios (`FICHAS_PC` no queda en ningún lado).

- [ ] **Paso 7: la prueba de navegador (se corre en la CI).**

En `tests/e2e/clases-dia.spec.ts`, la prueba «un día pasado…» (223-235): quitar `info` de su firma (`async ({ page }) =>`) y cambiar las cuatro líneas del título por:

```ts
    // «Mañana» y «Tarde» también en computadora, con su sol y su luna (crítica 1, F4).
    await expect(dia(page).getByRole('heading', { name: 'Mañana', exact: true })).toBeVisible();
```

- [ ] **Paso 8: commit.**

```
git -C <worktree> add src/components/kit/ancho-pagina.tsx src/components/kit/con-lado.tsx src/app/panel tests/ancho-pagina.test.tsx tests/e2e/clases-dia.spec.ts
git -C <worktree> status --short
git -C <worktree> commit -m "Crítica 1, F4: el ancho de página de 1280 y mañana y tarde con sol y luna"
git -C <worktree> log --format=%B -1 | grep -ci claude
```
Antes del commit, `status --short` solo enseña los archivos de la lista de esta tarea. Esperado del último: `0`.

---

### Preguntas para el usuario

1. **F9, un día sin clases que no es hoy** (el domingo, o un día cerrado; las flechas pasan por todos los días que ve la alumna). El dibujo solo trae «Hoy ya no quedan clases» · «Busca en otro día con la flecha.». Propuesta: «Ese día no hay clases» · «Busca en otro día con la flecha.», con el mismo ícono. El plan lo deja así en `SIN_CLASES_OTRO_DIA`. ¿Va?
2. **F9, entre «¿A quién le cancelas?» y «¿Cancelar la reserva de…?»** hay que leer lo de la alumna (si cancela a tiempo o tarde). El dibujo no trae ese momento. Propuesta: el título de la pregunta, el boleto y dos huesos mientras llega (menos de un segundo). Si no llega: el error, con «Intentar de nuevo» y «No, dejarla», como las hojas de Clases. ¿Va?
3. **F5, «Volver a vender» desde el renglón de «Ya no se venden» cuando no se puede** (sin internet, o alguien lo cambió). El dibujo solo trae el «Listo». Propuesta: el aviso de error de arriba con «No se pudo guardar. Revisa tu internet y vuelve a intentar.», como cuando una hoja ya se cerró; si alguien lo cambió, la lista se vuelve a leer. ¿Va?
4. **F9, un puesto hecho a mano que cancela clases pero no reservas** (`clases.cancelar` sin `reservas.alumnas`; ningún puesto de fábrica es así). En el paso 2 no vería a las alumnas: solo «Cancelar toda la clase», bajo «¿A quién le cancelas?». Propuesta: dejarlo así. ¿Va?

---

## Línea D · F8 Correos

Spec §11 (y §13 para las pruebas). Dibujo: `luma\research\diseno-ui-ux\critica-panel-2026-12-15\correos\` (luma-docs): `DIBUJO-correos.md` (medidas §3, textos §4) y `fuente\plantillas.js` (objeto `CORREOS`: asunto `as`, vista previa `pv`, título `t` y textos; función `boleto`, renglones 88-131; `cuerpo` y `documento`, 161-170; `CEL` y `OSC`, 155-158). Lo elegido (ELECCIONES, «F8 · Correos»): **El boleto, con foto de la coach, sin despedida**. Se quedan 1-7 y 17-20; ya no se envían 8-16, 21 y 22.

**Quién la programa:** Opus high (cambia lo que les llega a las alumnas). Worktree `r-cd-d`, rama `cd-d`, puerto 3144 si hace falta. Las tareas van en fila: varias tocan las mismas pruebas (`avisos-entrega`, `casos-fable-2e-*`) y `templates.ts`.

**Lo que manda el dibujo sobre la spec (sin choque, anotado):**
- «La clase cambió de hora» (5) no enseña el reformer en el dibujo (`movida` no trae `rf`). La spec pide guardarlo en `datos`: se guarda y no se pinta.
- «Cancelamos tu clase» y «Cancelamos tu reserva» no enseñan a la coach (talón sin coach cuando la hora va tachada). Se guarda y no se pinta.
- Clase cancelada con Ilimitado (estaba en pie): «La clase regresó a tu paquete.», como el aviso de hoy y el dibujo.

| Tarea | Qué | Depende de | Archivos |
|---|---|---|---|
| D1 | Los nueve avisos ya no van por correo (`CHANNELS`) | Tanda 0 cerrada | `src/lib/avisos/canales.ts`; pruebas `tests/avisos-canales.test.ts`, `tests/avisos-entrega.test.ts`, `tests/casos-fable-2e-avisos.test.ts`, `tests/casos-fable-2e-espera.test.ts`, `tests/pg/avisos.pg.test.ts` |
| D2 | Ya no se envían el 21 (propuesta de una coach) ni el 22 (botón Publicar) | D1 | `src/lib/team/requests.ts`, `src/app/panel/mi-perfil/actions.ts`, `src/lib/maintenance/run.ts`, `src/lib/maintenance/token-notice.ts` (se borra), `src/instrumentation.ts`, `src/lib/system-state.ts`, `src/lib/env-check.ts`, `src/lib/email/templates.ts`; pruebas `tests/requests.test.ts`, `tests/inicio-te-esperan.test.ts`, `tests/cleanup.test.ts`, `tests/token-notice.test.ts` (se borra), `tests/email.test.ts`, `tests/env-check.test.ts` |
| D3 | `DatosAviso` y `leerDatosAviso` | T0.2 (columna `student_notification.datos`) | `src/lib/avisos/datos.ts` (nuevo), `tests/avisos-datos.test.ts` (nueva) |
| D4 | `notifyStudent` acepta `datos`; los seis lugares los llenan | D3, T0.3 | `src/lib/booking/core.ts`, `src/lib/booking/notices.ts`, `clock.ts`, `class-move.ts`, `class-cancel.ts`, `cancel.ts`, `reformer-fuera.ts` (los cinco en `src/lib/booking/`); `tests/pg/avisos-datos.pg.test.ts` (nueva) |
| D5 | El boleto (layout) y las plantillas «código» y «cuenta»: los siete correos que no son avisos | D2 | `src/lib/email/layout.ts` (se reescribe), `src/lib/email/templates.ts`, `src/lib/email/assets.ts`; pruebas `tests/helpers/correos.ts` (nueva), `tests/email-plantillas.test.ts` (nueva), `tests/email-layout.test.ts`, `tests/email-codigo.test.ts` y `tests/email-aviso.test.ts` (se borran), `tests/email.test.ts`, `tests/casos-fable-2f.test.ts`; `scripts/vista-correos.ts` (quita lo que ya no existe) |
| D6 | Plantillas «clase» y «cambio», `avisoEmail` y `entrega.ts` con `datos` | D4, D5 | `src/lib/email/layout.ts`, `src/lib/email/templates.ts`, `src/lib/avisos/entrega.ts`, `scripts/vista-correos.ts`; pruebas `tests/email-avisos.test.ts` (nueva), `tests/email-plantillas.test.ts`, `tests/avisos-entrega.test.ts`, `tests/casos-fable-2e-avisos.test.ts`, `tests/casos-fable-2e-espera.test.ts` |
| D7 | La foto de la coach en JPG: `/correo/coach/<photoId>.jpg` | D5 (`fotoCoachUrl`) | `src/lib/photos/process.ts`, `src/lib/email/foto-coach.ts` (nuevo), `src/app/correo/coach/[foto]/route.ts` (nuevo); `tests/correo-foto-coach.test.ts` y `tests/correo-foto-coach-route.test.ts` (nuevas) |
| D8 | La vista previa (`scripts/vista-correos.ts`) y el cierre de la línea | D6, D7 | `scripts/vista-correos.ts` |

**Nombres compartidos de esta línea:** `DatosAviso` y `leerDatosAviso(x: unknown): DatosAviso | null` en `src/lib/avisos/datos.ts` (D3), como dice la tabla. Lee y escribe `studentNotification.datos` (T0). Nada más de esta línea lo usan otras.

**Coordinación con `reservas-acceso`** (spec §11.5): esa rama (contraseña de la alumna, plan escrito sin programar) puede sumar correos de la alumna. La que se una segunda pasa sus correos nuevos a El boleto: un código va con `plantillaCodigo` y un enlace (elegir o cambiar contraseña) con `plantillaCuenta`, ambas de `src/lib/email/layout.ts` (D5). La tarea D5 deja ese aviso escrito en la cabecera de `templates.ts`, y D8 lo anota en la ruta.

---

### Tarea D1 · Los nueve avisos ya no van por correo

**Depende de:** la tanda 0 cerrada (la rama `cd-d` sale de su punta).

**Archivos:**
- Modificar: `src/lib/avisos/canales.ts:20-43` (`CHANNELS`)
- Pruebas: `tests/avisos-canales.test.ts:10-57`, `tests/avisos-entrega.test.ts`, `tests/casos-fable-2e-avisos.test.ts:306-345`, `tests/casos-fable-2e-espera.test.ts:686-706`, `tests/pg/avisos.pg.test.ts`

- [ ] **Paso 1: la prueba que falla.** En `tests/avisos-canales.test.ts`, cambia la tabla del `it.each` (renglones 11-27) por esta y agrega la prueba que sigue, dentro del mismo `describe`:

```ts
  it.each<[NoticeKind, string, string, boolean]>([
    ['reserva_hecha', 'no_aplica', 'no_aplica', false],
    ['reserva_cambiada', 'no_aplica', 'no_aplica', false],
    ['recordatorio', 'enviar', 'enviar', true],
    ['lugar_liberado', 'no_aplica', 'enviar', false],
    ['lugar_para_todas', 'no_aplica', 'enviar', false],
    ['tiempo_acabado', 'no_aplica', 'enviar', false],
    ['clase_cancelada', 'enviar', 'enviar', false],
    ['reserva_cancelada', 'enviar', 'enviar', false],
    ['clase_movida', 'enviar', 'enviar', false],
    ['coach_cambiada', 'no_aplica', 'enviar', false],
    ['lugar_cambiado', 'no_aplica', 'enviar', false],
    ['espera_movida', 'no_aplica', 'enviar', false],
    ['pausa_aceptada', 'no_aplica', 'enviar', false],
    ['pausa_no_aceptada', 'no_aplica', 'enviar', false],
    ['paquete_vence', 'no_aplica', 'enviar', false],
    ['pocas_clases', 'no_aplica', 'enviar', false],
    ['meta', 'no_aplica', 'no_aplica', false],
    ['textos_cambiaron', 'no_aplica', 'no_aplica', false],
    ['regla_cambia', 'no_aplica', 'no_aplica', false],
  ])('%s: correo %s, app %s, correo solo de respaldo %s', (kind, email, push, backup) => {
    expect(channelsFor(kind, todo)).toEqual({ email, push, backup });
  });

  it('por correo solo van el recordatorio y los cambios de su clase (crítica del panel, F8)', () => {
    const porCorreo = (Object.keys(CHANNELS) as NoticeKind[]).filter((k) => CHANNELS[k].email !== 'no').sort();
    expect(porCorreo).toEqual(['clase_cancelada', 'clase_movida', 'recordatorio', 'reserva_cancelada']);
    expect(CHANNELS.recordatorio.email).toBe('respaldo');
    for (const k of ['coach_cambiada', 'lugar_liberado', 'lugar_para_todas', 'lugar_cambiado', 'espera_movida', 'pausa_aceptada', 'pausa_no_aceptada', 'paquete_vence', 'pocas_clases'] as const) {
      expect(CHANNELS[k]).toMatchObject({ email: 'no', app: true });
    }
  });
```

Y en «cada tipo apaga los suyos en los dos canales» (renglones 45-54), los de `lugar` y `paquete` ya no tienen correo que apagar:

```ts
  it('cada tipo apaga los suyos en los dos canales', () => {
    expect(channelsFor('recordatorio', { ...todo, recordatorio: false })).toMatchObject({ email: 'apagado', push: 'apagado' });
    expect(channelsFor('lugar_liberado', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('lugar_para_todas', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('tiempo_acabado', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('paquete_vence', { ...todo, paquete: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('pocas_clases', { ...todo, paquete: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    // Sin interruptor de tipo: solo los de canal.
    expect(channelsFor('clase_movida', { ...todo, recordatorio: false, lugar: false, paquete: false })).toMatchObject({ email: 'enviar', push: 'enviar' });
  });
```

- [ ] **Paso 2: correrla y verla fallar.** `P exec vitest run tests/avisos-canales.test.ts`. Esperado: FALLA en los nueve renglones (`email: 'enviar'` donde se espera `'no_aplica'`) y en la prueba nueva.

- [ ] **Paso 3: el código.** En `src/lib/avisos/canales.ts`, cambia el comentario de `CHANNELS` y las nueve filas (el resto queda igual):

```ts
/**
 * La tabla de la sección 7 de la spec, con lo decidido el 2026-12-01 (lectura 18 del plan del 2e): la reserva no va
 * por correo, y el correo es de respaldo salvo en lo importante y raro. El código para entrar no está: no es un aviso.
 * Desde la primera crítica del panel (F8, aprobado el 2026-12-15), por correo solo van el recordatorio y lo que le pasa a
 * su clase (cambió de hora, la cancelamos, cancelamos su reserva). Los demás siguen en la app y en el celular, sin correo,
 * tampoco de respaldo.
 */
export const CHANNELS: Readonly<Record<NoticeKind, ChannelRow>> = Object.freeze({
  reserva_hecha: { email: 'no', app: false, type: null },
  reserva_cambiada: { email: 'no', app: false, type: null },
  recordatorio: { email: 'respaldo', app: true, type: 'recordatorio' },
  lugar_liberado: { email: 'no', app: true, type: 'lugar' },
  lugar_para_todas: { email: 'no', app: true, type: 'lugar' },
  tiempo_acabado: { email: 'no', app: true, type: 'lugar' },
  clase_cancelada: { email: 'siempre', app: true, type: null },
  // El equipo canceló su reserva (casos de Fable del panel, 2): como «El estudio canceló tu clase», importante y raro.
  reserva_cancelada: { email: 'siempre', app: true, type: null },
  clase_movida: { email: 'siempre', app: true, type: null },
  coach_cambiada: { email: 'no', app: true, type: null },
  // Un reformer salió de uso y su reserva pasó a otro (decisión 12 del plan de la 2b): como «Cambió tu coach».
  lugar_cambiado: { email: 'no', app: true, type: null },
  espera_movida: { email: 'no', app: true, type: null },
  pausa_aceptada: { email: 'no', app: true, type: null },
  pausa_no_aceptada: { email: 'no', app: true, type: null },
  paquete_vence: { email: 'no', app: true, type: 'paquete' },
  pocas_clases: { email: 'no', app: true, type: 'paquete' },
  meta: { email: 'no', app: false, type: null },
  // Solo la campana: entra ya entregado (src/lib/equipo/textos.ts).
  textos_cambiaron: { email: 'no', app: false, type: null },
  // Solo la campana, si Gerencia lo pide al cambiar la regla: entra ya entregado (src/lib/equipo/politicas.ts).
  regla_cambia: { email: 'no', app: false, type: null },
});
```

- [ ] **Paso 4: correrla.** `P exec vitest run tests/avisos-canales.test.ts`. Esperado: PASA.

- [ ] **Paso 5: las pruebas de la entrega que usaban esos avisos por correo.** Corre `P exec vitest run tests/avisos-entrega.test.ts tests/casos-fable-2e-avisos.test.ts tests/casos-fable-2e-espera.test.ts`. Fallan las que esperan un correo de «No se pudo pausar» o de «Se liberó tu lugar». Se arreglan así, sin tocar lo que cada prueba mide:

**5a. `tests/avisos-entrega.test.ts`.** Usaba «No se pudo pausar» como «un aviso que siempre sale por correo». Agrega, después de `reservaConRecordatorio` (renglón 77), este ayudante, y agrega `classSession` ya importado; `book`, `grantPackage`, `alumna`, `SISTEMA` y `makeClass` ya están importados:

```ts
/**
 * Un aviso que sale por correo aunque le llegue al celular: «El estudio canceló tu reserva» de una reserva de hoy, a la
 * hora que se pida (`vigencia.ts` busca la reserva y la clase). Hasta la crítica del panel (F8) estas pruebas usaban
 * «No se pudo pausar», que desde entonces ya no va por correo. Cada llamada, a otra hora: una clase por hora.
 */
async function avisoPorCorreo(quien = sofia, hora = '15:00') {
  const cls = await makeClass(db, studio, '2026-11-23', hora);
  if (quien !== sofia) await grantPackage(db, SISTEMA, { studentId: quien, typeKey: '12' }, BOOKED);
  const { bookingId } = await book(db, alumna(quien), { studentId: quien, classId: cls }, BOOKED);
  // Reservar deja «Reserva confirmada» en la bandeja: aquí estorba (contaría en lo pendiente y en lo no leído).
  await db.delete(studentNotification).where(eq(studentNotification.dedupeKey, `reserva:${bookingId}`));
  await notifyStudent(db, quien, notices.reservaCancelada(bookingId, await classLabel(db, await classRow(cls)), 'a_tiempo', false, false));
  return bookingId;
}
```

Y en cada prueba que hacía `await notifyStudent(db, X, notices.pausaNoAceptada(randomUUID()))` para tener un correo (renglones 124, 182, 240, 287, 432, 442, 457, 490, 521 y 587):
- cámbialo por `await avisoPorCorreo(X)`;
- en la de 470 (`for (let i = 0; i < 3; i++) …`), por `for (const hora of ['13:00', '14:00', '15:00']) await avisoPorCorreo(sofia, hora);`;
- `byKind('pausa_no_aceptada')` pasa a `byKind('reserva_cancelada')`, y el asunto `'No se pudo pausar tu paquete'` (renglón 466) a `'El estudio canceló tu reserva'`;
- el nombre de la de 122 pasa a `'«El estudio canceló tu reserva» (como la clase cancelada) sale por correo aunque le llegue al celular'`.

Las que miden la vigencia de esos avisos se quedan con su aviso y solo cambia lo del correo, que ya no aplica:
- 303-309 («un aviso de más de 24 horas…»): `{ emailResult: 'no_aplica', pushResult: 'vencido' }`;
- 321 y 391 (`lugar_liberado` con `emailResult: 'vencido'`): `emailResult: 'no_aplica'`;
- 333 (`emailResult: 'no_hizo_falta'`): `emailResult: 'no_aplica'`;
- el nombre de la de 372 pasa a `'si el push tarda y falla, y mientras vence la oferta, queda vencida (sin correo: «Se liberó tu lugar» ya no va por correo)'`.

Si al correr falla otra prueba de este archivo, es una de estas dos clases (un correo de los nueve, o su `emailResult`): se arregla con la misma regla, nunca cambiando `entrega.ts`.

**5b. `tests/casos-fable-2e-avisos.test.ts`, «servidor: una vuelta lenta» (306-345).** En `vueltaConUnCorreoDe`, cambia el aviso de Ana (renglones 310-311) por una reserva cancelada de verdad (agrega a los imports lo que falte: `book` de `@/lib/booking/book`, `grantPackage` de `@/lib/booking/packages`, `alumna`, `SISTEMA` y `makeClass` de `./helpers/booking`):

```ts
    const ana = await makeStudent(db, 'Ana');
    // Un aviso de Ana que sale por correo: «El estudio canceló tu reserva» (desde F8, «No se pudo pausar» ya no va por correo).
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at(LUN, '09:00'));
    const cls = await makeClass(db, studio, LUN, '19:00');
    const { bookingId } = await book(db, alumna(ana), { studentId: ana, classId: cls }, at(LUN, '09:00'));
    await db.delete(studentNotification).where(eq(studentNotification.dedupeKey, `reserva:${bookingId}`));
    await notifyStudent(db, ana, notices.reservaCancelada(bookingId, { when: 'Lun 23 nov · 7:00 PM', time: '7:00 PM', coach: 'Gaby' }, 'a_tiempo', false, false));
```

y el asunto esperado (renglón 331) pasa a `['El estudio canceló tu reserva']`.

**5c. `tests/casos-fable-2e-espera.test.ts`, la prueba de 688.** «Se liberó tu lugar» ya no sale por correo; lo demás que mide (la hora del aviso y que la oferta vencida no sale) se queda en la campana y el celular. Cambia su nombre y sus `expect` de correo:

```ts
  // Sin aparato: desde la crítica del panel (F8) la oferta ya no sale por correo, ni de respaldo; «Se acabó el tiempo»
  // tampoco. Queda en la campana con su hora, y una oferta ya vencida no sale tarde.
  it('sin aparato: la oferta ya no sale por correo; «Se acabó el tiempo» tampoco; y una oferta ya vencida no se manda tarde', async () => {
    await dar('12');
    const a = await conLista('2026-11-25', '18:00');
    await deliverPending(db, T, deps());
    expect(emails).toEqual([]);
    expect((await avisos()).find((n) => n.kind === 'lugar_liberado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'sin_aparato' });
    expect((await avisos()).find((n) => n.kind === 'lugar_liberado')?.body).toContain('Tienes hasta las 9:30 AM para tomarlo.');
    await expireOffers(db, FIN);
    await deliverPending(db, FIN, deps());
    expect(emails).toEqual([]);
    expect((await avisos()).find((n) => n.kind === 'tiempo_acabado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'sin_aparato' });

    // Otra oferta: los envíos corren hasta un segundo después de su hora y el reloj todavía no pasa.
    const b = await conLista('2026-11-26', '18:00', { libera: at('2026-11-24', '11:00') });
    await deliverPending(db, at('2026-11-24', '11:30'), deps());
    expect(emails).toEqual([]);
    expect((await avisos()).find((n) => n.href === `/clase/${b.cls}`)).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    expect(a.cls).not.toBe(b.cls);
  });
```

(Lee primero 686-706: si `avisos()` lleva otro argumento en este archivo, úsalo igual que la prueba vieja.)

- [ ] **Paso 6: `tests/pg/avisos.pg.test.ts`.** Mide que dos vueltas a la vez no repitan un correo, no la vigencia. Antes del `const { BATCH, deliverPending } = await import(…)` agrega:

```ts
// Estas pruebas miden que dos vueltas a la vez no repitan un correo, no la vigencia: aquí todo aviso sirve una hora más.
vi.mock('@/lib/avisos/vigencia', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/avisos/vigencia')>()),
  deliverableUntil: async (_db: unknown, _n: unknown, now: Date) => new Date(now.getTime() + 3_600_000),
}));
```

y en `pendingNotices` cambia el aviso (desde F8 la pausa ya no va por correo; «El estudio canceló tu clase» sí, siempre):

```ts
/** `n` alumnas nuevas, cada una con «El estudio canceló tu clase» en la bandeja (sale siempre por correo). Devuelve sus ids. */
async function pendingNotices(n: number, label: string): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const s = await makeStudent(ctx.db, `${label} ${i}`);
    await notifyStudent(ctx.db, s, notices.claseCancelada(randomUUID(), { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' }));
    ids.push(s);
  }
  return ids;
}
```

- [ ] **Paso 7: correr lo tocado.** `P exec vitest run tests/avisos-canales.test.ts tests/avisos-entrega.test.ts tests/casos-fable-2e-avisos.test.ts tests/casos-fable-2e-espera.test.ts`: PASA. `P test:pg -- tests/pg/avisos.pg.test.ts` (Docker y 6 GB libres; si no, se corre en D8): PASA. `P exec tsc --noEmit`: sin errores.

- [ ] **Paso 8: commit.**

```
git add src/lib/avisos/canales.ts tests/avisos-canales.test.ts tests/avisos-entrega.test.ts tests/casos-fable-2e-avisos.test.ts tests/casos-fable-2e-espera.test.ts tests/pg/avisos.pg.test.ts
git commit -m "Correos (F8): nueve avisos dejan de ir por correo; solo el recordatorio y los cambios de su clase"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D2 · Ya no se envían el 21 ni el 22

**Depende de:** D1.

Spec §11.1. La solicitud de la coach sigue en el panel (campana); la fecha en que vence la llave de GitHub se sigue guardando (`github.token_vence`). Sin correo al desarrollador, `CORREO_DESARROLLADOR` ya no sirve para nada: deja de pedirse en producción.

**Archivos:**
- Modificar: `src/lib/team/requests.ts` (imports 7-11, 160-182, 184 y 226-249), `src/app/panel/mi-perfil/actions.ts:16`, `src/lib/maintenance/run.ts`, `src/instrumentation.ts:19-20`, `src/lib/system-state.ts:9`, `src/lib/env-check.ts:33`, `src/lib/email/templates.ts` (quitar `tokenEmail` 131-161 y `requestEmail` 163-184)
- Borrar: `src/lib/maintenance/token-notice.ts`, `tests/token-notice.test.ts`
- Pruebas: `tests/requests.test.ts:126-195`, `tests/inicio-te-esperan.test.ts:197`, `tests/cleanup.test.ts:234-288`, `tests/email.test.ts:36-68`, `tests/env-check.test.ts:77-80`

- [ ] **Paso 1: las pruebas que fallan.**

**1a. `tests/requests.test.ts`.** Borra `correos()` (126-134) y todo el `describe('correo al proponer un cambio', …)` (136-195). En su lugar:

```ts
describe('correo al proponer un cambio', () => {
  // Crítica del panel, F8 (correo 21): la propuesta ya no manda correo. El aviso del panel (arriba) basta.
  it('ya no le manda correo a nadie, aunque tenga encendido el aviso', async () => {
    await submitProfileChange(db, coach, cambio('Bio nueva.'));
    expect(enviados.sendEmail).not.toHaveBeenCalled();
    expect(await countUnread(db, duena.id)).toBe(1);
  });
});
```

y arriba de todo, después de los imports:

```ts
const enviados = vi.hoisted(() => ({ sendEmail: vi.fn(async () => {}) }));
vi.mock('@/lib/email', () => enviados);
```

Quita el import de `EmailMessage` si queda sin uso, y en `beforeEach` agrega `enviados.sendEmail.mockClear();`.

**1b. `tests/cleanup.test.ts`.** Cambia las tres pruebas del token (234-288) por estas dos:

```ts
  // Crítica del panel, F8 (correo 22): ya no se le escribe a nadie. Se sigue guardando cuándo vence.
  it('guarda cuándo vence el token y ya no manda correo', async () => {
    const spy = log();
    try {
      const now = new Date('2026-11-18T12:00:00Z');
      const exp = new Date(now.getTime() + 20 * DAY);
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), now });
      expect(await readState<string>(db, 'github.token_vence')).toBe(exp.toISOString());
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), now: new Date(now.getTime() + 7 * DAY) });
      expect(mail.sendEmail).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('si GitHub no responde, usa la fecha que ya tenía y la limpieza sigue', async () => {
    const spy = log();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const now = new Date('2026-11-18T12:00:00Z');
      const exp = new Date(now.getTime() + 10 * DAY);
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), now });
      const failing = { tokenExpiration: async () => Promise.reject(new Error('caído')) } as unknown as Publisher;
      expect(await runMaintenanceIfDue({ db, storage, publisher: failing, now: new Date(now.getTime() + DAY) })).toBe(true);
      expect(await readState<string>(db, 'github.token_vence')).toBe(exp.toISOString());
      expect(mail.sendEmail).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      err.mockRestore();
    }
  });
```

**1c.** Borra `tests/token-notice.test.ts`; en `tests/email.test.ts` borra `describe('tokenEmail', …)` y `describe('requestEmail', …)` (36-68) y los nombres que queden sin uso en su import; en `tests/inicio-te-esperan.test.ts:197` quita el cuarto argumento de `submitProfileChange`; en `tests/env-check.test.ts` borra la prueba `'en producción pide el correo para avisos técnicos'` (77-80).

- [ ] **Paso 2: correrlas y verlas fallar.** `P exec vitest run tests/requests.test.ts tests/cleanup.test.ts`. Esperado: FALLA «ya no le manda correo a nadie…» (`sendEmail` llamado 2 veces: hoy la propuesta usa `sendEmail` de `@/lib/email` por omisión). Las dos de `cleanup` ya pasan (sin `developerEmail` hoy tampoco sale el correo): quedan como guardia de que no vuelva.

- [ ] **Paso 3: el código.**

**3a. `src/lib/team/requests.ts`.**
- Borra `RequestEmailDeps`, `defaultEmailDeps`, `Recipient` y `emailApprovers` (renglones 157-182, con su comentario).
- `submitProfileChange` queda con tres parámetros: `export async function submitProfileChange(db: Db, actor: Actor, raw: unknown) {`.
- En la propuesta nueva (renglones 226-235) borra el comentario de los correos y la consulta `recipients`; el `return` queda `return { id: row.id, replaced: false };`. Los dos `return { id: open.id, replaced: true, email: null };` quedan `return { id: open.id, replaced: true };`, y el comentario «Corregir no manda correo: el aviso del panel basta.» se queda.
- Borra el bloque `if (result.email) { … }` (243-249) con su comentario.
- Quita de los imports lo que quede sin uso (`sendEmail`, `appBaseUrl`, `emailAssetsBase`, `EmailMessage`, `loadEmailFooter`, `requestEmail`, y `inArray` si ya no se usa en el archivo). `P lint` lo dice.

**3b. `src/app/panel/mi-perfil/actions.ts:16`:** `const { replaced } = await submitProfileChange(db, actor, obj(input));`, y quita los imports de `sendEmail` y `after` si quedan sin uso.

**3c. `src/lib/maintenance/run.ts`.** `MaintenanceDeps` sin `developerEmail` ni `repo`, y `checkToken` solo guarda la fecha:

```ts
export type MaintenanceDeps = { db: Db; storage: PhotoStorage; publisher: Publisher; now?: Date };
```

```ts
/**
 * Guarda cuándo vence el token con que el botón Publicar arranca la web en GitHub (`github.token_vence`). Desde la
 * primera crítica del panel (F8, correo 22, 2026-12-15) ya no se le escribe a nadie cuando está por vencer.
 */
async function checkToken(d: MaintenanceDeps) {
  try {
    const fresh = await d.publisher.tokenExpiration();
    if (fresh) await writeState(d.db, 'github.token_vence', fresh.toISOString());
  } catch (err) {
    console.error('[limpieza] no se pudo revisar el token de GitHub', err);
  }
}
```

En `runMaintenanceIfDue`, `await checkToken(d);`. Quita los imports de `sendEmail`, `emailAssetsBase`, `loadEmailFooter`, `tokenEmail`, `readState` (si queda sin uso) y `tokenNotice`. Borra `src/lib/maintenance/token-notice.ts`.

**3d. `src/instrumentation.ts`:** borra los renglones `developerEmail: process.env.CORREO_DESARROLLADOR,` y `repo: process.env.GITHUB_REPO,` (19-20). **`src/lib/system-state.ts`:** borra la clave `'github.token_aviso'` (renglón 9). **`src/lib/env-check.ts`:** borra el renglón 33 (`if (!env.CORREO_DESARROLLADOR) …`). Busca `grep -rn "CORREO_DESARROLLADOR\|token_aviso\|GITHUB_REPO" README.md docs src` y, si el README la pide para producción, quita ese renglón (los documentos de planes viejos no se tocan).

**3e. `src/lib/email/templates.ts`:** borra `tokenEmail` (131-161) y `requestEmail` (163-184), y el import de `joinEs` si queda sin uso.

- [ ] **Paso 4: correr lo tocado.** `P exec vitest run tests/requests.test.ts tests/cleanup.test.ts tests/email.test.ts tests/inicio-te-esperan.test.ts tests/env-check.test.ts tests/accounts.test.ts tests/team.test.ts tests/profile-data.test.ts tests/publish-service.test.ts`. Esperado: PASA. `P exec tsc --noEmit` y `P lint`: sin errores.

- [ ] **Paso 5: commit.**

```
git add -A src/lib/team/requests.ts src/app/panel/mi-perfil/actions.ts src/lib/maintenance src/instrumentation.ts src/lib/system-state.ts src/lib/env-check.ts src/lib/email/templates.ts tests README.md
git commit -m "Correos (F8): ya no se envían la propuesta de una coach ni el aviso del botón Publicar"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D3 · `DatosAviso` y `leerDatosAviso`

**Depende de:** T0.2 (la columna `studentNotification.datos`, `jsonb null`, tipo `unknown`).

La forma de `student_notification.datos` (spec §11.3): una foto del momento, con versión, solo en los cuatro avisos que tienen correo. Las horas van como instantes ISO (`inicio`, `antes`): el día y la hora de Cancún se sacan al mandar el correo, igual que «hoy» y «mañana».

**Archivos:**
- Crear: `src/lib/avisos/datos.ts`
- Prueba: `tests/avisos-datos.test.ts` (nueva)

- [ ] **Paso 1: la prueba que falla.** Crea `tests/avisos-datos.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { VERSION_DATOS, leerDatosAviso, type DatosAviso } from '@/lib/avisos/datos';

const clase = { inicio: '2026-12-16T14:00:00.000Z', coach: { nombre: 'Lía Sol', fotoId: randomUUID() } };

describe('los datos de un aviso para su correo (spec §11.3)', () => {
  it.each<DatosAviso>([
    { v: VERSION_DATOS, tipo: 'recordatorio', clase, reformer: 3 },
    { v: VERSION_DATOS, tipo: 'clase_movida', clase, antes: '2026-12-16T13:00:00.000Z', reformer: 2 },
    { v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: false, ilimitado: false, mensaje: 'Se fue la luz.' },
    { v: VERSION_DATOS, tipo: 'clase_cancelada', clase: { ...clase, coach: { nombre: 'Lía Sol', fotoId: null } }, tarde: true, ilimitado: true, mensaje: null },
    { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase, version: 'equipo', tarde: true, ilimitado: false, tardeGasta: true },
    { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase, version: 'sin_lugar', tarde: false, ilimitado: true, tardeGasta: false },
  ])('lee los de %#, tal cual, también después de pasar por JSON (jsonb)', (d) => {
    expect(leerDatosAviso(d)).toEqual(d);
    expect(leerDatosAviso(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it('sin datos (avisos de antes del despliegue) o con algo que no es suyo: null', () => {
    for (const x of [null, undefined, 1, 'texto', [], {}, { v: VERSION_DATOS }, { v: VERSION_DATOS, tipo: 'meta', clase }]) {
      expect(leerDatosAviso(x)).toBeNull();
    }
  });

  it('otra versión no se lee: el correo sale con la versión sencilla', () => {
    expect(leerDatosAviso({ v: 2, tipo: 'recordatorio', clase, reformer: 3 })).toBeNull();
    expect(leerDatosAviso({ v: 0, tipo: 'recordatorio', clase, reformer: 3 })).toBeNull();
  });

  it('un dato mal puesto lo invalida entero', () => {
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase: { ...clase, inicio: 'mañana' }, reformer: 3 })).toBeNull();
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase, reformer: 0 })).toBeNull();
    // El id de la foto va en una dirección (/correo/coach/<id>.jpg): solo un uuid.
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'recordatorio', clase: { ...clase, coach: { nombre: 'Lía', fotoId: '../x' } }, reformer: 3 })).toBeNull();
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'reserva_cancelada', clase, version: 'otra', tarde: false, ilimitado: false, tardeGasta: false })).toBeNull();
    expect(leerDatosAviso({ v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: 'no', ilimitado: false, mensaje: null })).toBeNull();
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.** `P exec vitest run tests/avisos-datos.test.ts`. Esperado: FALLA, no existe `@/lib/avisos/datos`.

- [ ] **Paso 3: el código.** Crea `src/lib/avisos/datos.ts`:

```ts
import { z } from 'zod';

/*
 * Los datos de un aviso para su correo (`student_notification.datos`, migración 0029; spec de la crítica del panel,
 * §11.3). Los llena quien crea el aviso, con lo que sabe en ese momento, y solo en los cuatro que van por correo. Al
 * mandarlo, `entrega.ts` los lee con `leerDatosAviso` y arma la plantilla; sin datos (avisos de antes), o con otra versión,
 * sale la versión sencilla con el título y el texto del aviso. Sin `db`: se puede importar desde cualquier lado.
 */

/** Sube si cambia la forma. Los avisos con otra versión salen con la versión sencilla (y se borran a los 180 días). */
export const VERSION_DATOS = 1 as const;

/** La coach de la clase: su nombre como lo ve la alumna (`coachShortName`) y el id de su foto (`team_member.photo_id`). */
const coachSchema = z.object({ nombre: z.string().min(1), fotoId: z.uuid().nullable() });
/** La clase: cuándo empieza (instante ISO) y su coach. */
const claseSchema = z.object({ inicio: z.iso.datetime(), coach: coachSchema });
const comun = { v: z.literal(VERSION_DATOS), clase: claseSchema };

const datosSchema = z.discriminatedUnion('tipo', [
  z.object({ ...comun, tipo: z.literal('recordatorio'), reformer: z.number().int().positive() }),
  /** `antes`: cuándo empezaba antes de este cambio. */
  z.object({ ...comun, tipo: z.literal('clase_movida'), antes: z.iso.datetime(), reformer: z.number().int().positive() }),
  /** `tarde`: ella ya la había cancelado tarde y se le devolvió (`claseCanceladaTarde`). `mensaje`: el del estudio, en un renglón. */
  z.object({ ...comun, tipo: z.literal('clase_cancelada'), tarde: z.boolean(), ilimitado: z.boolean(), mensaje: z.string().nullable() }),
  /**
   * `version`: la canceló el equipo (`reservaCancelada`) o un reformer dejó de usarse (`reservaSinLugar`). `tarde`: se canceló
   * tarde y no se le regresó. `tardeGasta`: el ajuste `ilimitadoTardeGastaDia` en ese momento.
   */
  z.object({ ...comun, tipo: z.literal('reserva_cancelada'), version: z.enum(['equipo', 'sin_lugar']), tarde: z.boolean(), ilimitado: z.boolean(), tardeGasta: z.boolean() }),
]);

export type DatosAviso = z.infer<typeof datosSchema>;
export type ClaseDelAviso = z.infer<typeof claseSchema>;

/** Los datos guardados, o null si no hay, no son de esta versión o algo no cuadra. Nunca lanza. */
export function leerDatosAviso(x: unknown): DatosAviso | null {
  const r = datosSchema.safeParse(x);
  return r.success ? r.data : null;
}
```

- [ ] **Paso 4: correrla.** `P exec vitest run tests/avisos-datos.test.ts`. Esperado: PASA. Si `z.iso.datetime()` rechaza los milisegundos de `toISOString()`, usa `z.iso.datetime({ precision: 3 })` (zod 4) y vuelve a correr.

- [ ] **Paso 5: commit.**

```
git add src/lib/avisos/datos.ts tests/avisos-datos.test.ts
git commit -m "Correos (F8): la forma de los datos de un aviso, con versión, y cómo se leen"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D4 · `notifyStudent` con `datos`, y los seis lugares que los llenan

**Depende de:** D3 y T0.3 (que ya tocó `clock.ts` y `book.ts`; esta tarea sale de la punta con la tanda 0).

Spec §11.3: cada lugar guarda lo que sabe en ese momento. La coach va con el nombre que ve la alumna (`coachShortName`, como `classLabel`) y el id de su foto (`team_member.photo_id`).

**Archivos:**
- Modificar: `src/lib/booking/core.ts` (`notifyStudent` 351-362; nueva `claseDelAviso` junto a `classLabel` 364-369; import de tipos)
- Modificar: `src/lib/booking/notices.ts:36-45` (`mensajeDelEstudio`, exportada)
- Modificar: `src/lib/booking/clock.ts:280-283` (recordatorio), `src/lib/booking/class-move.ts:160-166` (clase movida), `src/lib/booking/class-cancel.ts:87, 134-152` (clase cancelada, las dos), `src/lib/booking/cancel.ts:123-127` (reserva cancelada por el equipo), `src/lib/booking/reformer-fuera.ts:143-148` (reserva cancelada sin lugar)
- Prueba: `tests/pg/avisos-datos.pg.test.ts` (nueva)

- [ ] **Paso 1: la prueba que falla.** Crea `tests/pg/avisos-datos.pg.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { photo, studentNotification, teamMember } from '@/db/schema';
import { VERSION_DATOS, leerDatosAviso } from '@/lib/avisos/datos';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { sendReminders } from '@/lib/booking/clock';
import { inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { getBookingRules } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeMember } from '../helpers/db';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));

// Crítica del panel, F8 (spec §11.3): cada lugar que crea uno de los cuatro avisos con correo guarda sus datos.
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let fotoId: string;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  fotoId = randomUUID();
  await ctx.db.insert(photo).values({ id: fotoId, smallKey: `${fotoId}-sm.webp`, largeKey: `${fotoId}-lg.webp`, width: 600, height: 800, purpose: 'equipo' });
  await ctx.db.update(teamMember).set({ photoId: fotoId }).where(eq(teamMember.id, studio.coachId));
});
afterAll(async () => ctx?.stop());

/** Una alumna nueva con su paquete de 12 y una reserva en una clase nueva. */
async function reservar(nombre: string, fecha: string, hora: string) {
  const s = await makeStudent(ctx.db, nombre);
  await grantPackage(ctx.db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  const cls = await makeClass(ctx.db, studio, fecha, hora);
  const r = await book(ctx.db, alumna(s), { studentId: s, classId: cls }, NOW);
  return { s, cls, ...r };
}
const filaDe = async (studentId: string, kind: string) =>
  (await ctx.db.select().from(studentNotification).where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind))))[0];
const datosDe = async (studentId: string, kind: string) => leerDatosAviso((await filaDe(studentId, kind))?.datos);
const clase = (fecha: string, hora: string) => ({ inicio: at(fecha, hora).toISOString(), coach: { nombre: 'Gaby', fotoId } });

describe('los avisos con correo guardan sus datos', () => {
  it('el recordatorio: la clase, su coach con su foto y el reformer; «Reserva confirmada» (sin correo) no lleva', async () => {
    const r = await reservar('Ana', '2026-11-25', '18:00');
    expect(await sendReminders(ctx.db, at('2026-11-25', '15:00'))).toBe(1);
    expect(await datosDe(r.s, 'recordatorio')).toEqual({ v: VERSION_DATOS, tipo: 'recordatorio', clase: clase('2026-11-25', '18:00'), reformer: r.reformerNumber });
    expect((await filaDe(r.s, 'reserva_hecha')).datos).toBeNull();
  });

  it('la clase movida: la hora nueva, la de antes y su reformer', async () => {
    const r = await reservar('Bea', '2026-11-25', '08:00');
    await moveClass(ctx.db, SISTEMA, { classId: r.cls, time: '09:00' }, NOW);
    expect(await datosDe(r.s, 'clase_movida')).toEqual({
      v: VERSION_DATOS,
      tipo: 'clase_movida',
      clase: clase('2026-11-25', '09:00'),
      antes: at('2026-11-25', '08:00').toISOString(),
      reformer: r.reformerNumber,
    });
  });

  it('la clase cancelada con su reserva en pie: con el mensaje del estudio en un renglón', async () => {
    const r = await reservar('Ceci', '2026-11-24', '18:00');
    await cancelClass(ctx.db, SISTEMA, { classId: r.cls, reason: 'Se fue la luz.\nUna disculpa.' }, NOW);
    expect(await datosDe(r.s, 'clase_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'clase_cancelada',
      clase: clase('2026-11-24', '18:00'),
      tarde: false,
      ilimitado: false,
      mensaje: 'Se fue la luz. Una disculpa.',
    });
  });

  it('la clase cancelada que ella ya había cancelado tarde: tarde y sin mensaje', async () => {
    const r = await reservar('Dani', '2026-11-24', '09:00');
    await cancelBooking(ctx.db, alumna(r.s), { studentId: r.s, bookingId: r.bookingId, expected: 'tarde' }, at('2026-11-24', '08:00'));
    await cancelClass(ctx.db, SISTEMA, { classId: r.cls }, at('2026-11-24', '08:05'));
    expect(await datosDe(r.s, 'clase_cancelada')).toEqual({ v: VERSION_DATOS, tipo: 'clase_cancelada', clase: clase('2026-11-24', '09:00'), tarde: true, ilimitado: false, mensaje: null });
  });

  it('la reserva que cancela el equipo: a tiempo, su paquete y el ajuste del día', async () => {
    const r = await reservar('Eli', '2026-11-26', '18:00');
    const equipo = { kind: 'equipo', id: (await makeMember(ctx.db)).id } as const;
    await cancelBooking(ctx.db, equipo, { studentId: r.s, bookingId: r.bookingId }, NOW);
    expect(await datosDe(r.s, 'reserva_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'reserva_cancelada',
      clase: clase('2026-11-26', '18:00'),
      version: 'equipo',
      tarde: false,
      ilimitado: false,
      tardeGasta: (await getBookingRules(ctx.db)).ilimitadoTardeGastaDia,
    });
  });

  // Va al final: saca de uso el reformer 5 para todas las clases que vienen.
  it('la reserva cancelada porque un reformer dejó de usarse: la versión sin lugar', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-11-26', '08:00');
    const llenas = await fillClass(ctx.db, cls, NOW);
    const quinto = studio.reformers[4];
    await inBookingTx(ctx.db, (tx) => sacarReformerEnTx(tx, SISTEMA, quinto.id, NOW));
    const sinLugar = llenas.find((f) => f.reformerId === quinto.id)!;
    expect(await datosDe(sinLugar.studentId, 'reserva_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'reserva_cancelada',
      clase: clase('2026-11-26', '08:00'),
      version: 'sin_lugar',
      tarde: false,
      ilimitado: false,
      tardeGasta: false,
    });
  });
});
```

Si la tabla `photo` pide otra columna no nula, agrégala como la escribe `storePhoto` (`src/lib/photos/service.ts:93`).

- [ ] **Paso 2: correrla y verla fallar.** `P test:pg -- tests/pg/avisos-datos.pg.test.ts`. Esperado: FALLA en las seis (`datosDe` da `null`: nadie llena `datos`). Si no hay Docker o 6 GB libres, sigue con el código y córrela antes del commit; sin correrla, no hay commit.

- [ ] **Paso 3: el código.**

**3a. `src/lib/booking/notices.ts`.** Saca la limpieza del mensaje a una función exportada, para guardarlo igual en `datos`:

```ts
/**
 * Lo que el equipo escribió en «Qué les decimos» al cancelar una clase o cerrar un día, en un solo renglón: los saltos de
 * línea y demás caracteres de control quedan en un espacio, para que se lea igual en la campana, en el push y en el correo
 * (que lo escapa). null si no escribió nada. Lo usan el aviso y sus datos para el correo (`class-cancel.ts`).
 */
export const mensajeDelEstudio = (mensaje?: string): string | null => mensaje?.replace(/[\s\p{Cc}]+/gu, ' ').trim() || null;

/** Al final del aviso: «… Mensaje del estudio: …». Sin mensaje, el aviso queda como siempre. */
const conMensaje = (body: string, mensaje?: string) => {
  const m = mensajeDelEstudio(mensaje);
  return m ? `${body} Mensaje del estudio: ${m}` : body;
};
```

(reemplaza el comentario y la función `conMensaje` de 36-45).

**3b. `src/lib/booking/core.ts`.** Agrega a los imports `import type { ClaseDelAviso, DatosAviso } from '@/lib/avisos/datos';`. `notifyStudent` acepta los datos:

```ts
/**
 * Deja un aviso en la bandeja de la alumna, en la misma transacción que lo causa.
 * Si ya estaba, no lo repite. Devuelve true si lo puso.
 * Con `horaReal`, `created_at` es la hora de la base al escribirlo (`clock_timestamp()`) y no la del inicio de la
 * transacción: el recordatorio y «Tu clase cambió de hora» se escriben con la clase bloqueada, y así su orden es el del
 * candado (casos de Fable del panel, 9).
 * `datos`: lo que su correo necesita (`src/lib/avisos/datos.ts`); solo los cuatro avisos que van por correo.
 */
export async function notifyStudent(tx: DbOrTx, studentId: string, n: Notice, opts: { horaReal?: boolean; datos?: DatosAviso } = {}): Promise<boolean> {
  const rows = await tx
    .insert(studentNotification)
    .values({ studentId, ...n, datos: opts.datos ?? null, ...(opts.horaReal ? { createdAt: sql`clock_timestamp()` } : {}) })
    .onConflictDoNothing({ target: [studentNotification.studentId, studentNotification.dedupeKey] })
    .returning({ id: studentNotification.id });
  if (rows.length === 0) return false;
  // Puede ir dentro de una transacción todavía abierta: el empujón espera unos segundos, y si no alcanzó a verla,
  // la toma la vuelta del minuto.
  kickDelivery();
  return true;
}
```

y, después de `classLabel`:

```ts
/**
 * La clase como la guarda un aviso para su correo (`datos`; spec de la crítica del panel, §11.3): cuándo empieza y su
 * coach, con el nombre que ve la alumna y el id de su foto (la sirve en JPG /correo/coach/<id>.jpg).
 */
export async function claseDelAviso(db: DbOrTx, cls: Pick<ClassRow, 'startsAt' | 'coachId'>): Promise<ClaseDelAviso> {
  const [coach] = await db.select({ name: teamMember.name, photoId: teamMember.photoId }).from(teamMember).where(eq(teamMember.id, cls.coachId));
  return { inicio: cls.startsAt.toISOString(), coach: { nombre: coach ? coachShortName(coach.name) : 'tu coach', fotoId: coach?.photoId ?? null } };
}
```

**3c. `src/lib/booking/clock.ts`** (`sendReminders`, dentro de la transacción). Agrega `claseDelAviso` al import de `./core` y `import { VERSION_DATOS } from '@/lib/avisos/datos';`:

```ts
      if (!vigente) return false;
      const numero = await reformerNumber(tx, vigente.b.reformerId);
      const aviso = notices.recordatorio(b.id, await classLabel(tx, vigente.c), numero, vigente.c.localDate, today);
      const clase = await claseDelAviso(tx, vigente.c);
      return notifyStudent(tx, b.studentId, aviso, { horaReal: true, datos: { v: VERSION_DATOS, tipo: 'recordatorio', clase, reformer: numero } });
```

**3d. `src/lib/booking/class-move.ts`** (`moveClassInTx`). Agrega `claseDelAviso` y `reformerNumber` al import de `./core` y `import { VERSION_DATOS } from '@/lib/avisos/datos';`. Desde `const label = …` (160) hasta el `for` de las reservas (166):

```ts
  const label = await classLabel(tx, { ...cls, startsAt: to });
  const clase = await claseDelAviso(tx, { ...cls, startsAt: to });
  const rows = await tx
    .select({ id: booking.id, studentId: booking.studentId, reformerId: booking.reformerId })
    .from(booking)
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
  // Con la hora real de la base (casos de Fable del panel, 9): un recordatorio escrito antes, con la clase bloqueada,
  // queda antes que este aviso y no sale con la hora vieja (`vigencia.ts`, `movidaDespues`).
  for (const b of rows) {
    const datos = { v: VERSION_DATOS, tipo: 'clase_movida', clase, antes: cls.startsAt.toISOString(), reformer: await reformerNumber(tx, b.reformerId) } as const;
    await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now), { horaReal: true, datos });
  }
```

**3e. `src/lib/booking/class-cancel.ts`** (`cancelClassInTx`). Agrega `claseDelAviso` al import de `./core`, `mensajeDelEstudio` al de `./notices` y `import { VERSION_DATOS } from '@/lib/avisos/datos';`. Después de `const label = await classLabel(tx, cls);` (87):

```ts
  const clase = await claseDelAviso(tx, cls);
  const mensajeEnUnRenglon = mensajeDelEstudio(mensaje);
```

Los dos `for` (134-152) quedan así (el paquete de la reserva en pie se lee antes, para saber si es Ilimitado):

```ts
  for (const b of rows) {
    // El mismo `now` que la clase (arriba): `teniaAlCancelar` (`src/lib/equipo/dia.ts`) las cuenta por esa igualdad.
    await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
    const pkg = await packageOf(tx, b.packageId);
    if (!devueltas.has(b.id)) {
      await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
    }
    if (conAviso.has(b.id)) {
      const datos = { v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: false, ilimitado: pkg.classes === null, mensaje: mensajeEnUnRenglon } as const;
      await notifyStudent(tx, b.studentId, notices.claseCancelada(b.id, label, mensaje), { datos });
    }
  }
  for (const b of tarde) {
    await tx.update(booking).set({ status: 'cancelada', updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
    const pkg = paquetesTarde.get(b.id)!;
    // Lo de cada cancelada tarde se regresa, con o sin aviso.
    if (!devueltas.has(b.id)) await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
    if (conAviso.has(b.id)) {
      const datos = { v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: true, ilimitado: pkg.classes === null, mensaje: mensajeEnUnRenglon } as const;
      await notifyStudent(tx, b.studentId, notices.claseCanceladaTarde(b.id, cls.localDate, studioTime(cls.startsAt), pkg.classes === null, mensaje), { datos });
    }
  }
```

**3f. `src/lib/booking/cancel.ts`** (`cancelBookingTx`, 123-127). Agrega `claseDelAviso` a su import de `./core` y `import { VERSION_DATOS } from '@/lib/avisos/datos';`:

```ts
  if (actor.kind === 'equipo') {
    // Con `regresa`, la clase vuelve a su paquete en esta misma transacción: el texto es el de «a tiempo».
    const como = opts.regresa ? 'a_tiempo' : kind;
    const ilimitado = pkg.classes === null;
    const datos = { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase: await claseDelAviso(tx, cls), version: 'equipo', tarde: como === 'tarde', ilimitado, tardeGasta: rules.ilimitadoTardeGastaDia } as const;
    await notifyStudent(tx, input.studentId, notices.reservaCancelada(b.id, await classLabel(tx, cls), como, ilimitado, rules.ilimitadoTardeGastaDia), { datos });
  }
```

**3g. `src/lib/booking/reformer-fuera.ts`** (`sacarReformerEnTx`, 143-148). Agrega `claseDelAviso` al import de `./core` y `import { VERSION_DATOS } from '@/lib/avisos/datos';`. Cambia el `notifyStudent` de la reserva sin lugar:

```ts
    const datos = { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase: await claseDelAviso(tx, cls), version: 'sin_lugar', tarde: false, ilimitado: pkg.classes === null, tardeGasta: false } as const;
    await notifyStudent(tx, b.studentId, notices.reservaSinLugar(b.id, label, pkg.classes === null), { datos });
```

(`as const` deja los literales `'clase_movida'`, `'equipo'`… con su tipo exacto; si `tsc` pide el tipo, decláralo `const datos: DatosAviso = …` con `import type { DatosAviso } from '@/lib/avisos/datos';`.)

- [ ] **Paso 4: correr lo tocado.** `P test:pg -- tests/pg/avisos-datos.pg.test.ts`: PASA. Y las rápidas de esos lugares, que no deben cambiar: `P exec vitest run tests/booking-clock.test.ts tests/booking-core.test.ts tests/alumna-cambiar-clase.test.ts tests/alumna-movimientos.test.ts tests/ajustes-reformers.test.ts tests/email-aviso.test.ts tests/avisos-entrega.test.ts`: PASA. `P exec tsc --noEmit` y `P lint`: sin errores.

- [ ] **Paso 5: commit.**

```
git add src/lib/booking/core.ts src/lib/booking/notices.ts src/lib/booking/clock.ts src/lib/booking/class-move.ts src/lib/booking/class-cancel.ts src/lib/booking/cancel.ts src/lib/booking/reformer-fuera.ts tests/pg/avisos-datos.pg.test.ts
git commit -m "Correos (F8): el recordatorio, la clase movida o cancelada y la reserva cancelada guardan los datos de su correo"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D5 · El boleto, y las plantillas «código» y «cuenta»

**Depende de:** D2 (`templates.ts` ya sin `tokenEmail` ni `requestEmail`).

Spec §11.2. El boleto reemplaza a «La diéresis» en `layout.ts`. En esta tarea pasan a El boleto los siete correos que no son avisos (1, 2, 3, 17, 18, 19 y 20). Los avisos (4 a 7) siguen con `noticeEmail`, que desde aquí es la **versión sencilla de «cambio»** (título, texto y botón, con el pie de los avisos): la que la spec pide para un aviso sin `datos`. D6 le pone los datos.

**Qué se copia del dibujo** (`correos\fuente\plantillas.js`), a TypeScript y sin «La nota» ni el paquete:
- `boleto` (88-131): la rama `codigo` (93-95) es `plantillaCodigo`; la última rama, `else` (117-124) sin `quien` ni `pasos`, es `plantillaCuenta`; el armado de logo, tarjeta, corte y pie (125-130) es `documento`. La rama de la clase (96-109) la copia D6.
- `cara` (54-58), `boton` (59-63) con `ancho = 1`, `lig` (64), `logo` (71-74) con `w = 128`, `pie` (75-82), `liga` (85), `P`, `T`, `aire` (45-51), `junta` (40).
- `CEL` y `OSC` (155-158), solo las clases que usa El boleto; `documento` (166-170).
- Lo que cambia al copiar: el pie sale de `loadEmailFooter` (no de las constantes `WA`, la dirección e Instagram fijas del dibujo); las ligas pasan por `safeUrl`; el texto de datos se escapa (`esc`) siempre; sin `firma`; la foto de la coach la da quien llama (`fotoUrl`); en vez de los corchetes y tildes de `marca`, la función `tachado()`.

**Archivos:**
- Reescribir: `src/lib/email/layout.ts` (entero)
- Reescribir: `src/lib/email/templates.ts` (entero; quedan las mismas funciones y firmas)
- Modificar: `src/lib/email/assets.ts` (nueva `fotoCoachUrl`)
- Pruebas: `tests/helpers/correos.ts` (nueva), `tests/email-plantillas.test.ts` (nueva); se borran `tests/email-layout.test.ts`, `tests/email-codigo.test.ts` y `tests/email-aviso.test.ts`; en `tests/email.test.ts` se borra `describe('accountEmail', …)` (10-34); `tests/casos-fable-2f.test.ts:196-197, 218-220, 288`

- [ ] **Paso 1: la prueba que falla.**

**1a.** Crea `tests/helpers/correos.ts`:

```ts
/** La vista previa oculta de un correo: el renglón que enseña el buzón, sin el relleno. */
export const previaDe = (html: string) => /mso-hide:all;">([\s\S]*?) &#847;/.exec(html)?.[1] ?? '';

/** Los tamaños de letra del cuerpo, sin el <head>, sin la vista previa (1 px, oculta) y sin los renglones de aire (0). */
export const letrasDe = (html: string) =>
  [...html.slice(html.indexOf('</div>')).matchAll(/font-size:(\d+)px/g)].map((m) => Number(m[1])).filter((n) => n > 0);

/** Lo que ya no lleva ningún correo (DIBUJO-correos.md §4): la despedida y lo de «La diéresis». */
export const LO_QUE_SALE = ['Nos vemos en el estudio', 'El equipo de LÜMA', 'Qué gusto tenerte', '¿Algo no cuadra?', 'Recibes este correo', 'Tus avisos'];
```

**1b.** Crea `tests/email-plantillas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { fotoCoachUrl } from '@/lib/email/assets';
import { footerFrom } from '@/lib/email/footer';
import { esc, safeUrl } from '@/lib/email/layout';
import { accountEmail, codeEmail, emailChangeCodeEmail, emailChangeEmail, emailChangedEmail, noticeEmail } from '@/lib/email/templates';
import { LO_QUE_SALE, letrasDe, previaDe } from './helpers/correos';

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const base = { footer, assetsBase: 'https://app.prueba.mx/correo' };
const ELEGIR = 'https://app.prueba.mx/elegir-contrasena?token=abc';
const CONFIRMAR = 'https://app.prueba.mx/confirmar-correo?token=abc';
const wa = footer.whatsapp!;
const waEnPie = `>WhatsApp ${wa.texto.replace(/ /g, '&nbsp;')}<`;

const siete = {
  codigo: codeEmail({ code: '482913', minutes: 10, ...base }),
  codigoCorreo: emailChangeCodeEmail({ code: '705264', minutes: 10, ...base }),
  correoAlumna: emailChangedEmail({ name: 'Sofía', donde: 'app', ...base }),
  invitacion: accountEmail({ kind: 'invite', name: 'Andrea', url: ELEGIR, ...base }),
  contrasena: accountEmail({ kind: 'reset', name: 'Andrea', url: ELEGIR, ...base }),
  confirma: emailChangeEmail({ name: 'Andrea', url: CONFIRMAR, ...base }),
  correoEquipo: emailChangedEmail({ name: 'Andrea', donde: 'panel', ...base }),
};
const todos = Object.entries(siete);

describe('El boleto: lo de todos (DIBUJO-correos.md §3)', () => {
  it.each(todos)('%s: documento completo, logo de 128 × 55 desde el sistema, tarjeta, corte, celular y modo oscuro', (_, m) => {
    expect(m.html.startsWith('<!doctype html>')).toBe(true);
    expect(m.html).toContain('<meta name="color-scheme" content="light dark">');
    expect(m.html).toContain('src="https://app.prueba.mx/correo/logo-carbon.png" width="128" height="55" alt="LÜMA"');
    expect(m.html).toContain('src="https://app.prueba.mx/correo/logo-marfil.png" width="128" height="55" alt="LÜMA"');
    expect(m.html).toContain('max-width:600px');
    expect(m.html).toContain('border-radius:24px;');
    expect(m.html).toContain('border-top:2px dashed #e3dbc9;');
    expect(m.html).toContain('@media (max-width:600px){.wr{padding:22px 12px 34px !important;}');
    expect(m.html).toContain('@media (prefers-color-scheme:dark){.pg{background-color:#1d1a18 !important;}');
    expect(m.html).toContain('[data-ogsc] .ink{color:#f3ecdf !important;}');
  });

  it.each(todos)('%s: nada por debajo de 16 y sin despedida', (_, m) => {
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
    for (const s of LO_QUE_SALE) {
      expect(m.html).not.toContain(s);
      expect(m.text).not.toContain(s);
    }
  });

  it.each(todos)('%s: el pie lleva la dirección que abre el mapa, Instagram y la web; sin «Apaga estos correos»', (_, m) => {
    expect(m.html).toContain(`href="${esc(footer.mapa!)}"`);
    expect(m.html).toContain(`href="${esc(footer.instagram!.url)}"`);
    expect(m.html).toContain('href="https://lumapilates.mx"');
    expect(m.html).not.toContain('Apaga estos correos');
    expect(m.text).toContain(footer.direccion!);
    expect(m.text).toContain(`Mapa: ${footer.mapa}`);
  });

  it('sin datos del estudio, el pie solo lleva la web y no deja renglones vacíos', () => {
    const m = codeEmail({ code: '482913', minutes: 10, footer: {}, assetsBase: base.assetsBase });
    expect(m.html).not.toContain('WhatsApp');
    expect(m.html).toContain('href="https://lumapilates.mx"');
    expect(m.html).not.toMatch(/<p[^>]*><\/p>/);
    expect(m.html).not.toMatch(/<td[^>]*><\/td>/);
  });

  it('safeUrl deja https, http, mailto y tel, y lo demás queda en «#»', () => {
    for (const u of ['https://a.mx', 'http://a.mx', 'mailto:a@prueba.mx', 'tel:+529980000000']) expect(safeUrl(u)).toBe(u);
    for (const u of ['javascript:alert(1)', 'data:text/html,x', 'no es url', '']) expect(safeUrl(u)).toBe('#');
  });

  it('la foto de la coach vive en /correo/coach/<id>.jpg, junto a los logos', () => {
    expect(fotoCoachUrl('https://app.prueba.mx/correo/', '0b8f3c1e-6a2d-4f7a-9c1b-2e3d4f5a6b7c')).toBe('https://app.prueba.mx/correo/coach/0b8f3c1e-6a2d-4f7a-9c1b-2e3d4f5a6b7c.jpg');
  });
});

describe('«código» (1 y 2)', () => {
  it('código para entrar: el código en el asunto y grande, en Outfit 500', () => {
    const m = siete.codigo;
    expect(m.subject).toBe('482913 es tu código de LÜMA');
    expect(previaDe(m.html)).toBe('Vence en 10 minutos.');
    expect(m.html).toContain('>Tu código para entrar</h1>');
    expect(m.html).toMatch(/class="ink gc"[^>]*font-size:68px;line-height:76px;font-weight:500;[^>]*letter-spacing:8px;[^>]*>482913</);
    expect(m.html).not.toContain('class="bta"');
    expect(m.html).toContain(waEnPie);
    expect(m.html).not.toContain('¿Dudas?');
    expect(m.text).toContain('482913');
    expect(m.text).toContain('Vence en 10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo.');
  });

  it('código para cambiar su correo', () => {
    const m = siete.codigoCorreo;
    expect(m.subject).toBe('705264 es tu código para cambiar tu correo');
    expect(previaDe(m.html)).toBe('Escríbelo en Mis datos. Vence en 10 minutos.');
    expect(m.html).toContain('Tu código para cambiar tu correo');
    expect(m.text).toContain('Escríbelo en Mis datos. Vence en 10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo: tu cuenta sigue igual.');
  });
});

describe('«cuenta» (3, 17 a 20)', () => {
  it('invitación: botón a todo lo ancho, la dirección para copiar y la nota de las 24 horas', () => {
    const m = siete.invitacion;
    expect(m.subject).toBe('Ya eres parte del equipo de LÜMA');
    expect(previaDe(m.html)).toBe('Elige tu contraseña para entrar. Tienes 24 horas.');
    expect(m.html).toContain('Ya eres parte del equipo</h1>');
    expect(m.html).toMatch(/class="bta" href="https:\/\/app\.prueba\.mx\/elegir-contrasena\?token=abc"[^>]*>Elegir mi contraseña</);
    expect(m.html).toContain('Si el botón no abre, copia esta dirección:<br>');
    expect(m.text).toContain('Hola, Andrea. Elige tu contraseña y entra al panel del estudio.');
    expect(m.text).toContain(`Elegir mi contraseña: ${ELEGIR}`);
    expect(m.text).toContain('El botón sirve 24 horas. Si se te pasa, pide otra invitación a quien te invitó.');
    expect(m.html).toContain(waEnPie);
  });

  it('contraseña nueva y confirmar correo', () => {
    expect(siete.contrasena.subject).toBe('Cambia tu contraseña de LÜMA');
    expect(previaDe(siete.contrasena.html)).toBe('Elige una nueva. Tienes 24 horas.');
    expect(siete.contrasena.text).toContain('Hola, Andrea. Pediste cambiar tu contraseña del panel.');
    expect(siete.contrasena.text).toContain('El botón sirve 24 horas. Si no lo pediste, ignora este correo: tu contraseña sigue igual.');
    expect(siete.confirma.subject).toBe('Confirma tu correo de LÜMA');
    expect(previaDe(siete.confirma.html)).toBe('Con este correo vas a entrar al panel. Tienes 24 horas.');
    expect(siete.confirma.text).toContain('Hola, Andrea. Con este correo vas a entrar al panel. Tu contraseña sigue igual.');
    expect(siete.confirma.text).toContain(`Confirmar mi correo: ${CONFIRMAR}`);
    expect(siete.confirma.text).toContain('El botón sirve 24 horas. Si no sabes de qué se trata, ignora este correo.');
  });

  it('cambió su correo (alumna): «¿No fuiste tú?» con el botón a WhatsApp, y el pie ya no repite el WhatsApp', () => {
    const m = siete.correoAlumna;
    expect(m.subject).toBe('Cambió el correo de tu cuenta');
    expect(previaDe(m.html)).toBe('Desde hoy entras a la app con tu correo nuevo.');
    expect(m.text).toContain('Hola, Sofía. Desde hoy entras a la app con tu correo nuevo. Si entras con este, se crea una cuenta aparte.');
    expect(m.text).toContain('Tus clases y tu paquete siguen igual.');
    expect(m.html).toContain('¿No fuiste tú?');
    expect(m.html).toContain(`class="bta" href="${esc(wa.url)}"`);
    expect(m.html).toContain('>Escribir por WhatsApp<');
    expect(m.html).not.toContain(waEnPie);
    expect(m.html).not.toContain('Si el botón no abre');
  });

  it('cambió su correo (equipo)', () => {
    const m = siete.correoEquipo;
    expect(previaDe(m.html)).toBe('Desde hoy entras al panel con tu correo nuevo.');
    expect(m.text).toContain('Hola, Andrea. Desde hoy entras al panel con tu correo nuevo. Este ya no sirve para entrar.');
    expect(m.text).not.toContain('cuenta aparte');
  });

  it('sin WhatsApp en los datos del estudio, «Cambió tu correo» no lleva la pregunta ni el botón', () => {
    const m = emailChangedEmail({ name: 'Sofía', donde: 'app', footer: { ...footer, whatsapp: undefined }, assetsBase: base.assetsBase });
    expect(m.html).not.toContain('¿No fuiste');
    expect(m.html).not.toContain('class="bta"');
  });

  it('escapa el nombre, y un enlace con otro esquema queda en «#» en el botón, en la dirección para copiar y fuera del texto', () => {
    const m = accountEmail({ kind: 'invite', name: '<b>Ana</b> & "Lu"', url: 'javascript:alert(1)', ...base });
    expect(m.html).toContain('&lt;b&gt;Ana&lt;/b&gt; &amp; &quot;Lu&quot;');
    expect(m.html).not.toContain('<b>Ana');
    expect(m.html).not.toContain('javascript:');
    expect(m.text).not.toContain('javascript:');
  });
});

describe('un aviso sin datos: la versión sencilla de «cambio» (spec §11.3)', () => {
  const m = noticeEmail({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3', url: 'https://reservas.prueba.mx/mis-clases', button: 'Ver mis clases', ...base });

  it('su título es el asunto, su texto la vista previa y el párrafo, y el botón lleva a su pantalla', () => {
    expect(m.subject).toBe('Tu clase es hoy');
    expect(previaDe(m.html)).toBe('6:00 PM con Gaby · Reformer 3');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/mis-clases"[^>]*>Ver mis clases</);
    expect(m.text).toContain('6:00 PM con Gaby · Reformer 3');
  });

  it('el pie de los avisos: «¿Dudas?» antes del WhatsApp y «Apaga estos correos en Tu cuenta › Avisos»', () => {
    expect(m.html).toContain(`¿Dudas? <a class="ac" href="${esc(wa.url)}"`);
    expect(m.html).toContain('Apaga estos correos en <a class="sf" href="https://reservas.prueba.mx/cuenta/avisos"');
    expect(m.text).toContain('Apaga estos correos en Tu cuenta › Avisos: https://reservas.prueba.mx/cuenta/avisos');
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
  });

  it('sin texto, la vista previa es el título; lo que escribió el equipo va escapado', () => {
    expect(previaDe(noticeEmail({ title: 'Tu clase es hoy', body: '', url: 'https://reservas.prueba.mx/', button: 'Abrir LÜMA', ...base }).html)).toBe('Tu clase es hoy');
    const c = noticeEmail({ title: 'El estudio canceló tu clase', body: 'Mensaje del estudio: Se fue la <b>luz</b> & el agua.', url: 'https://reservas.prueba.mx/', button: 'Abrir LÜMA', ...base });
    expect(c.html).toContain('Se fue la &lt;b&gt;luz&lt;/b&gt; &amp; el');
    expect(c.html).not.toContain('<b>luz');
  });
});
```

**1c.** Borra `tests/email-layout.test.ts`, `tests/email-codigo.test.ts` y `tests/email-aviso.test.ts` (sus casos están arriba), y en `tests/email.test.ts` el `describe('accountEmail', …)` (10-34) con lo que quede sin uso en sus imports. En `tests/casos-fable-2f.test.ts`: 196-197 esperan `'Si entras con este, se crea una cuenta aparte.'` en `aviso.text` (y `'Si entras con este, se crea una cuenta'` en `aviso.html`); 218 y 288, el asunto `'Cambió el correo de tu cuenta'`; 220, `'Tus clases y tu paquete siguen igual.'`.

- [ ] **Paso 2: correrla y verla fallar.** `P exec vitest run tests/email-plantillas.test.ts`. Esperado: FALLA (no existe `fotoCoachUrl`; los correos todavía son de «La diéresis»).

- [ ] **Paso 3: el código.**

**3a. `src/lib/email/assets.ts`**, al final:

```ts
/** La foto de una coach para los correos: JPG de 160 × 160 que sirve `src/app/correo/coach/[foto]/route.ts`. */
export function fotoCoachUrl(assetsBase: string, photoId: string) {
  return `${assetsBase.replace(/\/+$/, '')}/coach/${photoId}.jpg`;
}
```

**3b. `src/lib/email/layout.ts`**, entero:

```ts
import { inicial } from '@/lib/text';
import type { EmailFooter } from './footer';

/**
 * La base de los correos: «El boleto» (primera crítica del panel, F8, aprobado por el usuario el 2026-12-15). Sale del
 * dibujo (luma-docs, research/diseno-ui-ux/critica-panel-2026-12-15/correos/fuente/plantillas.js: `boleto`, `documento`,
 * `CEL` y `OSC`; medidas en DIBUJO-correos.md §3). Una tarjeta cortada en dos: arriba lo que importa, al centro y grande;
 * abajo el talón. Todo va en tablas y estilos en línea; el <style> solo trae fuentes, celular y modo oscuro. Sin despedida.
 * Cuatro plantillas: código, cuenta, clase y cambio, cada una con su versión en texto simple. Reemplaza a «La diéresis».
 */

export type CorreoListo = { subject: string; html: string; text: string };
/** Lo que todo correo necesita: el pie del estudio (`loadEmailFooter`) y dónde están los logos (`emailAssetsBase`). */
export type BaseDelCorreo = { footer: EmailFooter; assetsBase: string };
export type BotonDelCorreo = { label: string; url: string };
/** Sin `fotoUrl`, el círculo arena con sus iniciales (también lo que se ve con las imágenes apagadas). */
export type CoachDelCorreo = { nombre: string; fotoUrl: string | null };
/** `avisosUrl`: es un aviso (pie con «¿Dudas?» y «Apaga estos correos»). `sinWhatsApp`: el botón ya lleva a WhatsApp. */
export type PieDelCorreo = { avisosUrl?: string; sinWhatsApp?: boolean };
type Pie = PieDelCorreo & { footer: EmailFooter };

// Fija a propósito, sin NEXT_PUBLIC_WEB_URL (src/lib/site-url.ts): un correo sale de la bandeja de alguien y
// siempre debe llevar a la web real, aunque se haya mandado desde un panel de pruebas.
const WEB = { texto: 'lumapilates.mx', url: 'https://lumapilates.mx' };

const SANS = "font-family:Outfit,'Helvetica Neue',Arial,sans-serif;";
const SERIF = "font-family:'Young Serif',Georgia,'Times New Roman',serif;font-weight:400;";
const INK = '#2c2c2c';
const SOFT = '#6b625b';
const ACC = '#9c5449';
const PG = '#f9f3e8';
const CD = '#fffdf8';
const LN = '#e3dbc9';
const ARENA = '#e3dbc9';
const CT = 'text-align:center;';
/** Celular, hasta 600 px (`CEL` del dibujo, las clases que usa El boleto). */
const CEL = [
  '.wr{padding:22px 12px 34px !important;}',
  '.pa{padding:28px 18px 20px !important;}',
  '.pb{padding:16px 22px 26px !important;}',
  '.pf{padding:24px 14px 0 !important;}',
  '.gh{font-size:66px !important;line-height:72px !important;}',
  '.gc{font-size:54px !important;line-height:62px !important;}',
  '.btw{width:100% !important;}',
];
/** Modo oscuro (`OSC` del dibujo; DIBUJO-correos.md §3, columna «Oscuro»). */
const OSC = [
  '.pg{background-color:#1d1a18 !important;}',
  '.cd{background-color:#292522 !important;}',
  '.ar{background-color:#463e38 !important;}',
  '.ln{border-color:#463e38 !important;}',
  '.ink{color:#f3ecdf !important;}',
  '.sf{color:#c4b9ab !important;}',
  '.ac{color:#e6ab9e !important;}',
  '.bt{background-color:#f3ecdf !important;}',
  '.bta{color:#1d1a18 !important;}',
  '.lgc{display:none !important;}',
  '.lgm{display:block !important;}',
];
const RELLENO = '&#847;&zwnj;&nbsp;'.repeat(90);

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Solo https, http, mailto y tel. Cualquier otro esquema, o lo que no se pueda leer, queda en "#". */
export function safeUrl(u: string): string {
  try {
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(u).protocol) ? u : '#';
  } catch {
    return '#';
  }
}

/** La última palabra no se queda sola en un renglón, y «8:00 AM» no se parte (`junta` del dibujo). Antes de escapar. */
function junta(s: string): string {
  return s.replace(/ (\S{1,10})$/, ' $1').replace(/ (AM|PM)\b/g, ' $1');
}
/** Un texto de datos, listo para el HTML. */
const txt = (s: string) => esc(junta(s));

/** «Mary Tere» → «MT»; «José» → «J». Lo que se ve sin foto o con las imágenes apagadas. */
export const iniciales = (nombre: string) => nombre.trim().split(/\s+/).slice(0, 2).map(inicial).join('');

type POpc = { serif?: boolean; k?: string; s?: number; l?: number; w?: number; c?: 'ink' | 'sf'; m?: string; x?: string };
/** Un párrafo (`P` del dibujo). `html` ya viene escapado. Cuerpo Outfit 17/26 si no se dice otra cosa. */
function P(html: string, o: POpc = {}): string {
  const c = o.c ?? 'ink';
  return `<p class="${c}${o.k ? ` ${o.k}` : ''}" style="margin:${o.m ?? '0'};${o.serif ? SERIF : SANS}font-size:${o.s ?? 17}px;line-height:${o.l ?? 26}px;${o.w ? `font-weight:${o.w};` : ''}color:${c === 'sf' ? SOFT : INK};mso-line-height-rule:exactly;${o.x ?? ''}">${html}</p>`;
}
function T(attrs: string, style: string, rows: string, cls?: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs}${cls ? ` class="${cls}"` : ''} style="${style}">${rows}</table>`;
}
function aire(n: number): string {
  return T('width="100%"', '', `<tr><td height="${n}" style="height:${n}px;font-size:0;line-height:0;">&nbsp;</td></tr>`);
}
function titulo(t: string, m: string): string {
  return `<h1 class="ink" style="margin:${m};${SERIF}font-size:26px;line-height:34px;color:${INK};${CT}mso-line-height-rule:exactly;">${txt(t)}</h1>`;
}
/** Lo de antes, tachado y en color secundario. */
function tachado(t: string, extra = ''): string {
  return `<s class="sf" style="color:${SOFT};text-decoration:line-through;white-space:nowrap;${extra}">${txt(t)}</s>`;
}
/** Una liga sin raya (peso 500 si no se dice otra cosa). `html` ya viene escapado. */
function liga(url: string, html: string, c: 'sf' | 'ac' = 'sf', x = 'font-weight:500;'): string {
  return `<a class="${c}" href="${esc(safeUrl(url))}" target="_blank" style="color:${c === 'ac' ? ACC : SOFT};text-decoration:none;${x}">${html}</a>`;
}
/** El círculo de la coach. Sin imágenes, el texto alterno son sus iniciales y queda igual que el de quien no tiene foto. */
function cara(coach: CoachDelCorreo, n: number): string {
  const est = `${SERIF}font-size:${Math.round(n * 0.36)}px;line-height:${n}px;text-align:center;color:${INK};`;
  const ini = esc(iniciales(coach.nombre));
  const dentro = coach.fotoUrl
    ? `<img src="${esc(coach.fotoUrl)}" width="${n}" height="${n}" alt="${ini}" class="ink" style="display:block;border:0;width:${n}px;height:${n}px;border-radius:${n / 2}px;${est}">`
    : ini;
  return T(
    `width="${n}"`,
    `width:${n}px;`,
    `<tr><td class="ar ink" align="center" valign="middle" width="${n}" height="${n}" bgcolor="${ARENA}" style="width:${n}px;height:${n}px;border-radius:${n / 2}px;background-color:${ARENA};${est}">${dentro}</td></tr>`,
  );
}
/** El botón lleno, a todo lo ancho: 54 de alto, radio 28, letra 17 en 600. */
function boton(b: BotonDelCorreo): string {
  return T(
    'width="100%"',
    'width:100%;',
    `<tr><td class="bt" align="center" bgcolor="${INK}" style="background-color:${INK};border-radius:28px;mso-padding-alt:16px 30px;"><a class="bta" href="${esc(safeUrl(b.url))}" target="_blank" style="display:block;padding:16px 30px;border-radius:28px;${SANS}font-size:17px;line-height:22px;font-weight:600;color:${CD};text-decoration:none;text-align:center;mso-line-height-rule:exactly;">${esc(b.label)}</a></td></tr>`,
    'btw',
  );
}
/** El logo de 128 × 55: carbón en claro y marfil en oscuro. Sin imágenes, «LÜMA» en Young Serif. */
function logo(assetsBase: string): string {
  const base = esc(assetsBase.replace(/\/+$/, ''));
  const st = `${SERIF}font-size:26px;line-height:55px;border:0;text-decoration:none;text-align:center;width:128px;`;
  return `<a href="${WEB.url}" target="_blank" style="text-decoration:none;display:inline-block;"><img class="lgc ink" src="${base}/logo-carbon.png" width="128" height="55" alt="LÜMA" style="display:block;height:55px;${st}color:${INK};"><!--[if !mso]><!--><img class="lgm ink" src="${base}/logo-marfil.png" width="128" height="55" alt="LÜMA" style="display:none;height:55px;${st}color:#f3ecdf;"><!--<![endif]--></a>`;
}
/** El pie: WhatsApp, la dirección que abre el mapa, Instagram y la web; en los avisos, cómo apagarlos. Solo lo que hay. */
function pie(p: Pie): string {
  const f = p.footer;
  const renglon = (html: string, m = '0') => P(html, { s: 16, l: 24, c: 'sf', x: CT, m });
  const out: string[] = [];
  if (f.whatsapp && !p.sinWhatsApp) {
    out.push(renglon(`${p.avisosUrl ? '¿Dudas? ' : ''}${liga(f.whatsapp.url, `WhatsApp ${esc(f.whatsapp.texto).replace(/ /g, '&nbsp;')}`, 'ac')}`, '0 0 10px'));
  }
  if (f.direccion) out.push(renglon(f.mapa ? liga(f.mapa, txt(f.direccion), 'sf', 'font-weight:400;') : txt(f.direccion), '0 0 10px'));
  out.push(renglon([f.instagram ? liga(f.instagram.url, esc(f.instagram.texto)) : '', liga(WEB.url, WEB.texto)].filter(Boolean).join(' &nbsp;&middot;&nbsp; ')));
  if (p.avisosUrl) out.push(renglon(`Apaga estos correos en ${liga(p.avisosUrl, 'Tu cuenta &rsaquo;&nbsp;Avisos')}.`, '10px 0 0'));
  return out.join('');
}

/** El correo entero (`documento` y `cuerpo` del dibujo): `arriba` y `talon` ya vienen armados y escapados. */
function documento(d: { asunto: string; previa: string; arriba: string; talon: string; pie: Pie; assetsBase: string }): string {
  const muesca = (izq: boolean) =>
    `<td class="pg" width="13" height="26" bgcolor="${PG}" style="width:13px;height:26px;background-color:${PG};border-radius:${izq ? '0 13px 13px 0' : '13px 0 0 13px'};font-size:0;line-height:0;">&nbsp;</td>`;
  const linea = T('width="100%"', '', `<tr><td class="ln" style="border-top:2px dashed ${LN};font-size:0;line-height:0;">&nbsp;</td></tr>`);
  const corte = T('width="100%"', '', `<tr>${muesca(true)}<td style="padding:0 10px;">${linea}</td>${muesca(false)}</tr>`);
  const tarjeta = T('width="100%"', '', `<tr><td class="pa" style="padding:34px 56px 24px;">${d.arriba}</td></tr><tr><td>${corte}</td></tr><tr><td class="pb" style="padding:20px 56px 34px;">${d.talon}</td></tr>`);
  const filas =
    `<tr><td align="center" style="padding:0 0 22px;">${logo(d.assetsBase)}</td></tr>` +
    `<tr><td class="cd" bgcolor="${CD}" style="background-color:${CD};border-radius:24px;">${tarjeta}</td></tr>` +
    `<tr><td class="pf" align="center" style="padding:26px 40px 0;">${pie(d.pie)}</td></tr>`;
  const ancho = T('width="100%"', 'width:100%;max-width:600px;margin:0 auto;', filas);
  const fondo = T(
    `width="100%" bgcolor="${PG}"`,
    `width:100%;background-color:${PG};`,
    `<tr><td class="wr" align="center" style="padding:32px 16px 44px;"><!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->${ancho}<!--[if mso]></td></tr></table><![endif]--></td></tr>`,
    'pg',
  );
  const oscuroOutlook = OSC.map((r) => `${/background/.test(r) ? '[data-ogsb] ' : '[data-ogsc] '}${r}`).join('');
  return (
    `<!doctype html>\n<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no, date=no, address=no, email=no"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(d.asunto)}</title>\n` +
    `<!--[if mso]><style>td,p,a,s,span{font-family:Arial,sans-serif !important;}h1,.gh,.gc{font-family:Georgia,serif !important;}</style><![endif]-->\n` +
    `<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600&amp;family=Young+Serif&amp;display=swap" rel="stylesheet">\n` +
    `<style>:root{color-scheme:light dark;}\n@media (max-width:600px){${CEL.join('')}}\n@media (prefers-color-scheme:dark){${OSC.join('')}}\n${oscuroOutlook}</style></head>\n` +
    `<body style="margin:0;padding:0;-webkit-text-size-adjust:100%;"><div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(d.previa)} ${RELLENO}</div>\n` +
    `<div class="pg" style="margin:0;padding:0;background-color:${PG};">${fondo}</div>\n</body></html>\n`
  );
}

/** Para el texto simple: «etiqueta: url», o solo la etiqueta si la URL se rechazó. */
const enTexto = (label: string, url: string) => (safeUrl(url) === '#' ? label : `${label}: ${url}`);
function pieTexto(p: Pie): string {
  const f = p.footer;
  const out: string[] = [];
  if (f.whatsapp && !p.sinWhatsApp) out.push(enTexto(`${p.avisosUrl ? '¿Dudas? ' : ''}WhatsApp ${f.whatsapp.texto}`, f.whatsapp.url));
  if (f.direccion) out.push(f.direccion);
  if (f.mapa && safeUrl(f.mapa) !== '#') out.push(`Mapa: ${f.mapa}`);
  if (f.instagram) out.push(enTexto(`Instagram ${f.instagram.texto}`, f.instagram.url));
  out.push(WEB.url);
  if (p.avisosUrl) out.push(enTexto('Apaga estos correos en Tu cuenta › Avisos', p.avisosUrl));
  return out.join('\n');
}
/** La versión en texto simple: un bloque por renglón del correo y el pie. */
function texto(bloques: (string | false | null | undefined)[], p: Pie): string {
  return [...bloques.filter((b): b is string => !!b), pieTexto(p)].join('\n\n') + '\n';
}

export type CorreoCodigo = { asunto: string; previa: string; titulo: string; codigo: string; sub: string; nota: string };

/** «Código»: el código grande al centro, en Outfit 500 (en Young Serif sus números suben y bajan, y el 1 parece una i). */
export function plantillaCodigo(c: CorreoCodigo, base: BaseDelCorreo): CorreoListo {
  const p: Pie = { footer: base.footer };
  const arriba =
    titulo(c.titulo, '0 0 18px') +
    P(esc(c.codigo), { k: 'gc', s: 68, l: 76, w: 500, x: `${CT}letter-spacing:8px;padding-left:8px;white-space:nowrap;` }) +
    P(txt(c.sub), { m: '16px 0 0', x: CT });
  const talon = P(txt(c.nota), { s: 16, l: 24, c: 'sf', x: CT });
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba, talon, pie: p, assetsBase: base.assetsBase }), text: texto([c.titulo, c.codigo, c.sub, c.nota], p) };
}

export type CorreoCuenta = {
  asunto: string;
  previa: string;
  titulo: string;
  parrafos: string[];
  /** En peso 500, antes del botón: «¿No fuiste tú?». */
  pregunta?: string;
  boton?: BotonDelCorreo;
  /** «Si el botón no abre, copia esta dirección:» (solo invitación, contraseña y confirmar correo). */
  ligaCopiar?: boolean;
  /** En letra secundaria, después del botón. */
  nota?: string;
};

/** «Cuenta»: el título arriba y, en el talón, sus párrafos, el botón y la nota. */
export function plantillaCuenta(c: CorreoCuenta, base: BaseDelCorreo, opc: PieDelCorreo = {}): CorreoListo {
  const p: Pie = { footer: base.footer, ...opc };
  let talon = c.parrafos.map((x, i) => P(txt(x), { x: CT, m: i ? '12px 0 0' : '0' })).join('');
  if (c.pregunta) talon += P(txt(c.pregunta), { w: 500, m: '20px 0 0', x: CT });
  if (c.boton) talon += aire(c.pregunta ? 12 : 22) + boton(c.boton);
  if (c.nota) talon += P(txt(c.nota), { s: 16, l: 24, c: 'sf', m: '18px 0 0', x: CT });
  if (c.ligaCopiar && c.boton) {
    talon += P(`Si el botón no abre, copia esta dirección:<br>${liga(c.boton.url, esc(safeUrl(c.boton.url)), 'sf', 'word-break:break-all;')}`, { s: 16, l: 24, c: 'sf', m: '14px 0 0', x: CT });
  }
  const bloques = [c.titulo, ...c.parrafos, c.pregunta, c.boton && enTexto(c.boton.label, c.boton.url), c.nota];
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba: titulo(c.titulo, '0'), talon, pie: p, assetsBase: base.assetsBase }), text: texto(bloques, p) };
}

/** «Cambio», versión sencilla: un aviso sin datos (de antes del despliegue) sale con su título, su texto y su botón. */
export function plantillaCambioSencilla(c: CorreoCuenta, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  return plantillaCuenta(c, base, { avisosUrl });
}
```

(`tachado` y `cara` aún no se usan aquí: las usa D6. Si `P lint` marca «sin uso» en esta tarea, ponles `export` y quítalo en D6 si ya no hace falta.)

**3c. `src/lib/email/templates.ts`**, entero:

```ts
import type { EmailMessage } from './drivers';
import { plantillaCambioSencilla, plantillaCodigo, plantillaCuenta, type BaseDelCorreo } from './layout';

/*
 * Los correos que se quedan (primera crítica del panel, F8): asuntos, vistas previas y textos del dibujo (luma-docs,
 * critica-panel-2026-12-15/correos/fuente/plantillas.js, objeto CORREOS), con El boleto (`layout.ts`).
 * Coordinación con `reservas-acceso` (spec §11.5): si esa rama se une después, sus correos nuevos de la alumna van aquí
 * con `plantillaCodigo` (un código) o `plantillaCuenta` (un enlace), igual que estos.
 */
type Correo = Omit<EmailMessage, 'to'>;

/** 17 y 18: invitación al equipo y contraseña nueva (panel). */
export function accountEmail(opts: { kind: 'invite' | 'reset'; name: string; url: string } & BaseDelCorreo): Correo {
  if (opts.kind === 'invite') {
    return plantillaCuenta(
      {
        asunto: 'Ya eres parte del equipo de LÜMA',
        previa: 'Elige tu contraseña para entrar. Tienes 24 horas.',
        titulo: 'Ya eres parte del equipo',
        parrafos: [`Hola, ${opts.name}. Elige tu contraseña y entra al panel del estudio.`],
        boton: { label: 'Elegir mi contraseña', url: opts.url },
        ligaCopiar: true,
        nota: 'El botón sirve 24 horas. Si se te pasa, pide otra invitación a quien te invitó.',
      },
      opts,
    );
  }
  return plantillaCuenta(
    {
      asunto: 'Cambia tu contraseña de LÜMA',
      previa: 'Elige una nueva. Tienes 24 horas.',
      titulo: 'Elige una contraseña nueva',
      parrafos: [`Hola, ${opts.name}. Pediste cambiar tu contraseña del panel.`],
      boton: { label: 'Cambiar mi contraseña', url: opts.url },
      ligaCopiar: true,
      nota: 'El botón sirve 24 horas. Si no lo pediste, ignora este correo: tu contraseña sigue igual.',
    },
    opts,
  );
}

/** 2: a una alumna, al correo nuevo, el código para cambiar su correo en Mis datos. Sin enlace, como el de entrar. */
export function emailChangeCodeEmail(opts: { code: string; minutes: number } & BaseDelCorreo): Correo {
  return plantillaCodigo(
    {
      asunto: `${opts.code} es tu código para cambiar tu correo`,
      previa: `Escríbelo en Mis datos. Vence en ${opts.minutes} minutos.`,
      titulo: 'Tu código para cambiar tu correo',
      codigo: opts.code,
      sub: `Escríbelo en Mis datos. Vence en ${opts.minutes} minutos`,
      nota: 'Si no lo pediste, ignora este correo: tu cuenta sigue igual.',
    },
    opts,
  );
}

/** 19: al correo nuevo, confirmar que es suyo. Hasta entonces entra con el de siempre. */
export function emailChangeEmail(opts: { name: string; url: string } & BaseDelCorreo): Correo {
  return plantillaCuenta(
    {
      asunto: 'Confirma tu correo de LÜMA',
      previa: 'Con este correo vas a entrar al panel. Tienes 24 horas.',
      titulo: 'Confirma tu correo',
      parrafos: [`Hola, ${opts.name}. Con este correo vas a entrar al panel. Tu contraseña sigue igual.`],
      boton: { label: 'Confirmar mi correo', url: opts.url },
      ligaCopiar: true,
      nota: 'El botón sirve 24 horas. Si no sabes de qué se trata, ignora este correo.',
    },
    opts,
  );
}

/** 3 y 20: al correo de antes, cuando el cambio ya quedó (de la app de la alumna o del panel). No dice cuál es el nuevo. */
export function emailChangedEmail(opts: { name: string; donde?: 'panel' | 'app' } & BaseDelCorreo): Correo {
  const app = opts.donde === 'app';
  const wa = opts.footer.whatsapp;
  return plantillaCuenta(
    {
      asunto: 'Cambió el correo de tu cuenta',
      previa: app ? 'Desde hoy entras a la app con tu correo nuevo.' : 'Desde hoy entras al panel con tu correo nuevo.',
      titulo: 'Cambió tu correo',
      // Desde la app, Entrar crea la cuenta si el correo no existe: con el de antes quedaría en una cuenta vacía (lo
      // decidió el usuario el 2026-12-05, spec 2A, sección 11). El panel no crea cuentas así.
      parrafos: app
        ? [`Hola, ${opts.name}. Desde hoy entras a la app con tu correo nuevo. Si entras con este, se crea una cuenta aparte.`, 'Tus clases y tu paquete siguen igual.']
        : [`Hola, ${opts.name}. Desde hoy entras al panel con tu correo nuevo. Este ya no sirve para entrar.`],
      // Sin WhatsApp en los datos del estudio no hay a dónde escribir: ni la pregunta ni el botón (como la ayuda de antes).
      ...(wa ? { pregunta: '¿No fuiste tú?', boton: { label: 'Escribir por WhatsApp', url: wa.url } } : {}),
    },
    opts,
    { sinWhatsApp: true },
  );
}

/** 1: a la alumna, el código de 6 números para entrar. Lo pide ella en ese momento: sale siempre (no es un aviso). */
export function codeEmail(opts: { code: string; minutes: number } & BaseDelCorreo): Correo {
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  return plantillaCodigo(
    {
      asunto: `${opts.code} es tu código de LÜMA`,
      previa: `Vence en ${opts.minutes} minutos.`,
      titulo: 'Tu código para entrar',
      codigo: opts.code,
      sub: `Vence en ${opts.minutes} minutos`,
      nota: 'Si no lo pediste, ignora este correo.',
    },
    opts,
  );
}

/**
 * Un aviso de la bandeja de la alumna, por correo, en su versión sencilla de «cambio» (título, texto y botón a su
 * pantalla). La tarea D6 lo cambia por `avisoEmail`, que usa los datos del aviso.
 */
export function noticeEmail(opts: { title: string; body: string; url: string; button: string } & BaseDelCorreo): Correo {
  return plantillaCambioSencilla(
    { asunto: opts.title, previa: opts.body || opts.title, titulo: opts.title, parrafos: opts.body ? [opts.body] : [], boton: { label: opts.button, url: opts.url } },
    opts,
    new URL('/cuenta/avisos', opts.url).href,
  );
}
```

Los que llaman (`auth.ts:74`, `invite.ts:51`, `accounts/email-change.ts:137, 192`, `alumna/email-change.ts:104`, `alumna-auth.ts:218`, `equipo/alumna-datos.ts:187`, `avisos/entrega.ts:110`) no cambian: pasan `footer` y `assetsBase`, que es `BaseDelCorreo`.

- [ ] **Paso 4: correr lo tocado.** `P exec vitest run tests/email-plantillas.test.ts tests/email.test.ts tests/casos-fable-2f.test.ts tests/invite.test.ts tests/email-change.test.ts tests/alumna-email-change.test.ts tests/alumna-auth.test.ts tests/avisos-entrega.test.ts tests/casos-fable-2e-avisos.test.ts tests/casos-fable-2e-espera.test.ts`. Esperado: PASA. Si una prueba de la alumna o del equipo espera un texto de «La diéresis», se cambia por el del dibujo (paso 3c), nunca al revés. `P exec tsc --noEmit` y `P lint`: sin errores.

- [ ] **Paso 5: mirarlo junto al dibujo, sin servidor.** En `scripts/vista-correos.ts` quita de la lista e import lo que ya no existe (`tokenEmail`, `requestEmail`, `aviso-tecnico`, `aviso-solicitud`); D8 la completa. Corre `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir <worktree> exec tsx scripts/vista-correos.ts` y abre `.correos-vista/invitacion.html` y `codigo-alumna.html` en Chrome a 390 y a 1280, junto al `index.html` del dibujo (El boleto, «Invitación al equipo» y «Código para entrar»). Lo que se vea distinto (salvo la tipografía si no carga, y el logo por `file://`) se corrige o se le enseña al usuario.

- [ ] **Paso 6: commit.**

```
git add -A src/lib/email tests/helpers/correos.ts tests/email-plantillas.test.ts tests/email-layout.test.ts tests/email-codigo.test.ts tests/email-aviso.test.ts tests/email.test.ts tests/casos-fable-2f.test.ts scripts/vista-correos.ts
git commit -m "Correos (F8): El boleto reemplaza a La diéresis; código, invitación, contraseña y cambio de correo con los textos del dibujo"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D6 · Las plantillas «clase» y «cambio», `avisoEmail` y la entrega con `datos`

**Depende de:** D4 (los avisos ya guardan `datos`) y D5 (El boleto).

Spec §11.2 y §11.3; dibujo: rama de la clase de `boleto` (`plantillas.js` 96-109) y `CORREOS` (`recordatorio`, `movida`, `clase_cancelada`, `reserva_cancelada`, `reserva_reformer`). Los cuatro avisos que van por correo salen con El boleto; un aviso sin `datos` (o con datos de otro tipo) sale con la versión sencilla de «cambio» de D5.

**Qué se copia del dibujo:** la rama `else if (c.d)` de `boleto` (96-109) es `boletoDeClase`, sin lo de la coach de antes (`c.ca`) ni el reformer de antes (`c.ra`), que eran de los correos que ya no salen. `gr(…)` es la hora grande en Young Serif 76/84 con la clase `gh`; `~hora~` es `tachado(hora)`.

**Los renglones del talón** (DIBUJO-correos.md §4, «Casos que no se dibujaron»):

| Aviso | Caso | Renglón |
|---|---|---|
| Clase cancelada | estaba en pie (con o sin Ilimitado) | «La clase regresó a tu paquete.» |
| Clase cancelada | ya la había cancelado tarde | «Te devolvimos la clase a tu paquete.» |
| Clase cancelada | ya la había cancelado tarde, con Ilimitado | «Puedes reservar otra clase ese día.» |
| Reserva cancelada (equipo o sin lugar) | a tiempo | «La clase regresó a tu paquete.» |
| Reserva cancelada | a tiempo, con Ilimitado | «Puedes reservar otra clase ese día.» |
| Reserva cancelada (equipo) | tarde | «Ya era tarde para cancelarla: la clase sí se usó.» |
| Reserva cancelada (equipo) | tarde, con Ilimitado y el ajuste «gasta el día» | «Cuenta como tu clase de ese día.» |
| Reserva cancelada (equipo) | tarde, con Ilimitado sin ese ajuste | «Puedes reservar otra clase ese día.» |

En las canceladas la vista previa es el renglón (la de «sin lugar» empieza con «Un reformer dejó de usarse. »). «Hoy», «mañana» o «el viernes 18» se cuentan con la hora en que sale el correo (`nowOf(run)`), no con la del aviso.

**Archivos:**
- Modificar: `src/lib/email/layout.ts` (al final: `CorreoClase`, `boletoDeClase`, `plantillaClase`, `plantillaCambio`)
- Modificar: `src/lib/email/templates.ts` (`noticeEmail` sale; entra `avisoEmail`)
- Modificar: `src/lib/avisos/entrega.ts:7, 110` (import y armado del correo)
- Modificar: `scripts/vista-correos.ts` (quita los `noticeEmail`; D8 la rehace)
- Pruebas: `tests/email-avisos.test.ts` (nueva); `tests/email-plantillas.test.ts` (sale el `describe` del aviso sin datos, que pasa a la nueva); `tests/avisos-entrega.test.ts` (una nueva); `tests/casos-fable-2e-avisos.test.ts:289, 406`; `tests/casos-fable-2e-espera.test.ts:262`

- [ ] **Paso 1: la prueba que falla.** Crea `tests/email-avisos.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { VERSION_DATOS, type ClaseDelAviso, type DatosAviso } from '@/lib/avisos/datos';
import { studioInstant } from '@/lib/booking/time';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { footerFrom } from '@/lib/email/footer';
import { esc } from '@/lib/email/layout';
import { avisoEmail, type AvisoParaCorreo } from '@/lib/email/templates';
import { LO_QUE_SALE, letrasDe, previaDe } from './helpers/correos';

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const base = { footer, assetsBase: 'https://app.prueba.mx/correo' };
/** Martes 15 de diciembre de 2026, 9:00 AM en Cancún: cuando sale el correo. El miércoles 16 es «mañana». */
const AHORA = studioInstant('2026-12-15', '09:00');
const FOTO = randomUUID();
const APP = 'https://reservas.prueba.mx';

const clase = (fecha: string, hora: string, fotoId: string | null = FOTO): ClaseDelAviso => ({ inicio: studioInstant(fecha, hora).toISOString(), coach: { nombre: 'Lía Sol', fotoId } });
const TITULO: Record<DatosAviso['tipo'], string> = {
  recordatorio: 'Tu clase es mañana',
  clase_movida: 'Tu clase cambió de hora',
  clase_cancelada: 'El estudio canceló tu clase',
  reserva_cancelada: 'El estudio canceló tu reserva',
};
const correo = (datos: DatosAviso, now = AHORA) =>
  avisoEmail({ aviso: { kind: datos.tipo, title: TITULO[datos.tipo], body: 'Texto de la campana.' }, datos, url: `${APP}/mis-clases`, button: 'Ver mis clases', now, ...base });

const recordatorio = (fecha = '2026-12-16', hora = '08:00', fotoId: string | null = FOTO): DatosAviso => ({ v: VERSION_DATOS, tipo: 'recordatorio', clase: clase(fecha, hora, fotoId), reformer: 3 });
const movida: DatosAviso = { v: VERSION_DATOS, tipo: 'clase_movida', clase: clase('2026-12-16', '09:00'), antes: studioInstant('2026-12-16', '08:00').toISOString(), reformer: 3 };
const claseCancelada = (o: { tarde?: boolean; ilimitado?: boolean; mensaje?: string | null } = {}): DatosAviso => ({
  v: VERSION_DATOS,
  tipo: 'clase_cancelada',
  clase: clase('2026-12-16', '08:00'),
  tarde: o.tarde ?? false,
  ilimitado: o.ilimitado ?? false,
  mensaje: o.mensaje ?? null,
});
const reservaCancelada = (o: { version?: 'equipo' | 'sin_lugar'; tarde?: boolean; ilimitado?: boolean; tardeGasta?: boolean } = {}): DatosAviso => ({
  v: VERSION_DATOS,
  tipo: 'reserva_cancelada',
  clase: clase('2026-12-16', '08:00'),
  version: o.version ?? 'equipo',
  tarde: o.tarde ?? false,
  ilimitado: o.ilimitado ?? false,
  tardeGasta: o.tardeGasta ?? false,
});

describe('«clase»: el recordatorio', () => {
  it('mañana: el día completo, la hora grande, la coach con su foto y su reformer', () => {
    const m = correo(recordatorio());
    expect(m.subject).toBe('Tu clase es mañana a las 8:00 AM');
    expect(previaDe(m.html)).toBe('Con Lía Sol, en el reformer 3.');
    expect(m.html).toContain('>Tu clase es mañana</h1>');
    expect(m.html).toContain('>Miércoles 16 de diciembre</p>');
    expect(m.html).toMatch(/class="ink gh"[^>]*font-size:76px;line-height:84px;[^>]*>8:00 AM<\/p>/);
    expect(m.html).toContain(`<img src="https://app.prueba.mx/correo/coach/${FOTO}.jpg" width="64" height="64" alt="LS"`);
    expect(m.html).toContain('>Lía Sol</p>');
    expect(m.html).toContain('>Coach</p>');
    expect(m.html).toMatch(/font-size:32px;line-height:34px;[^>]*>3<\/p>/);
    expect(m.html).toContain('>Reformer</p>');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/mis-clases"[^>]*>Ver mis clases</);
    expect(m.text).toContain('Miércoles 16 de diciembre, 8:00 AM');
    expect(m.text).toContain('Coach: Lía Sol · Reformer 3');
    expect(m.text).toContain(`Ver mis clases: ${APP}/mis-clases`);
  });

  it('«hoy», y el día con su número si no es hoy ni mañana; a la 1, «a la»', () => {
    expect(correo(recordatorio('2026-12-15', '18:00')).subject).toBe('Tu clase es hoy a las 6:00 PM');
    const m = correo(recordatorio('2026-12-18', '13:00'));
    expect(m.subject).toBe('Tu clase es el viernes 18 a la 1:00 PM');
    expect(m.html).toContain('>Tu clase es el viernes 18</h1>');
  });

  it('«mañana» se cuenta al mandarlo: el mismo aviso, enviado pasada la medianoche, dice «hoy»', () => {
    expect(correo(recordatorio(), studioInstant('2026-12-16', '00:30')).subject).toBe('Tu clase es hoy a las 8:00 AM');
  });

  it('sin foto: el círculo arena con sus iniciales', () => {
    const m = correo(recordatorio('2026-12-16', '08:00', null));
    expect(m.html).not.toContain('/correo/coach/');
    expect(m.html).toMatch(/bgcolor="#e3dbc9"[^>]*>LS<\/td>/);
  });
});

describe('«cambio»: la clase movida y las canceladas', () => {
  it('movida: «Antes» con la hora tachada, la nueva grande, la coach sin reformer', () => {
    const m = correo(movida);
    expect(m.subject).toBe('Tu clase de mañana ahora es a las 9:00 AM');
    expect(previaDe(m.html)).toBe('Antes era a las 8:00 AM. Si no te queda, cancélala sin costo.');
    expect(m.html).toContain('>Tu clase cambió de hora</h1>');
    expect(m.html).toMatch(/>Antes<\/span> <s class="sf"[^>]*>8:00 AM<\/s>/);
    expect(m.html).toMatch(/class="ink gh"[^>]*>9:00 AM<\/p>/);
    expect(m.html).toContain('>Coach</p>');
    expect(m.html).not.toContain('>Reformer</p>');
    expect(m.html).toContain('Si no te queda, cancélala sin costo.');
    expect(m.text).toContain('Miércoles 16 de diciembre, 9:00 AM (antes, 8:00 AM)');
  });

  it('clase cancelada: la hora tachada, el renglón grande, el mensaje del estudio y «Ver otras clases»; sin la coach', () => {
    const m = correo(claseCancelada({ mensaje: 'Mañana no hay luz en el edificio.' }));
    expect(m.subject).toBe('Cancelamos tu clase de mañana, 8:00 AM');
    expect(previaDe(m.html)).toBe('La clase regresó a tu paquete.');
    expect(m.html).toContain('>Cancelamos tu clase</h1>');
    expect(m.html).toMatch(/class="ink gh"[^>]*><s class="sf"[^>]*>8:00 AM<\/s><\/p>/);
    expect(m.html).toMatch(/font-size:20px;line-height:28px;[^>]*>La clase regresó a tu paquete\.<\/p>/);
    expect(m.html).not.toContain('>Coach</p>');
    expect(m.html).not.toContain('/correo/coach/');
    expect(m.html).toContain('>Mensaje del estudio</p>');
    expect(m.html).toContain('Mañana no hay luz en el edificio.');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/"[^>]*>Ver otras clases</);
    expect(m.text).toContain('Mensaje del estudio: Mañana no hay luz en el edificio.');
  });

  it('reserva cancelada por el equipo: su asunto y su título', () => {
    const m = correo(reservaCancelada());
    expect(m.subject).toBe('Cancelamos tu reserva de mañana, 8:00 AM');
    expect(m.html).toContain('>Cancelamos tu reserva</h1>');
    expect(m.html).not.toContain('Mensaje del estudio');
  });

  it('sin lugar: la vista previa y el párrafo dicen que un reformer dejó de usarse', () => {
    const m = correo(reservaCancelada({ version: 'sin_lugar' }));
    expect(previaDe(m.html)).toBe('Un reformer dejó de usarse. La clase regresó a tu paquete.');
    expect(m.html).toContain('Un reformer dejó de usarse y ya no quedó lugar para ti en esa clase.');
  });

  it.each([
    ['clase que ya había cancelado tarde', claseCancelada({ tarde: true }), 'Te devolvimos la clase a tu paquete.'],
    ['clase cancelada tarde, con Ilimitado', claseCancelada({ tarde: true, ilimitado: true }), 'Puedes reservar otra clase ese día.'],
    ['clase en pie, con Ilimitado', claseCancelada({ ilimitado: true }), 'La clase regresó a tu paquete.'],
    ['reserva a tiempo', reservaCancelada(), 'La clase regresó a tu paquete.'],
    ['reserva a tiempo, con Ilimitado', reservaCancelada({ ilimitado: true }), 'Puedes reservar otra clase ese día.'],
    ['reserva tarde', reservaCancelada({ tarde: true }), 'Ya era tarde para cancelarla: la clase sí se usó.'],
    ['reserva tarde, Ilimitado que gasta el día', reservaCancelada({ tarde: true, ilimitado: true, tardeGasta: true }), 'Cuenta como tu clase de ese día.'],
    ['reserva tarde, Ilimitado que no gasta el día', reservaCancelada({ tarde: true, ilimitado: true }), 'Puedes reservar otra clase ese día.'],
    ['sin lugar, con Ilimitado', reservaCancelada({ version: 'sin_lugar', ilimitado: true }), 'Puedes reservar otra clase ese día.'],
  ] as const)('%s', (_, datos, renglon) => {
    const m = correo(datos);
    expect(previaDe(m.html).endsWith(renglon)).toBe(true);
    expect(m.text).toContain(renglon);
  });
});

describe('lo de todos los avisos con datos', () => {
  it.each([recordatorio(), movida, claseCancelada({ mensaje: 'Una disculpa.' }), reservaCancelada({ version: 'sin_lugar' })])(
    '$tipo: letra de 16 o más, sin despedida, y el pie de los avisos',
    (datos) => {
      const m = correo(datos);
      expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
      for (const s of LO_QUE_SALE) {
        expect(m.html).not.toContain(s);
        expect(m.text).not.toContain(s);
      }
      expect(m.html).toContain(`¿Dudas? <a class="ac" href="${esc(footer.whatsapp!.url)}"`);
      expect(m.html).toContain(`Apaga estos correos en <a class="sf" href="${APP}/cuenta/avisos"`);
      expect(m.text).toContain(`Apaga estos correos en Tu cuenta › Avisos: ${APP}/cuenta/avisos`);
    },
  );

  it('escapa el nombre de la coach y el mensaje del estudio', () => {
    const conNombre: DatosAviso = { ...movida, clase: { ...movida.clase, coach: { nombre: '<i>Lu</i> & "Ro"', fotoId: null } } };
    expect(correo(conNombre).html).toContain('&lt;i&gt;Lu&lt;/i&gt; &amp;');
    expect(correo(conNombre).html).not.toContain('<i>Lu');
    const conMensaje = correo(claseCancelada({ mensaje: 'Se fue la <b>luz</b> & el agua.' }));
    expect(conMensaje.html).toContain('Se fue la &lt;b&gt;luz&lt;/b&gt; &amp; el');
    expect(conMensaje.html).not.toContain('<b>luz');
  });
});

describe('sin datos, o con datos de otro tipo: la versión sencilla de «cambio» (spec §11.3)', () => {
  const aviso: AvisoParaCorreo = { kind: 'recordatorio', title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3' };
  const sencillo = (datos: DatosAviso | null, a = aviso) => avisoEmail({ aviso: a, datos, url: `${APP}/mis-clases`, button: 'Ver mis clases', now: AHORA, ...base });

  it('su título es el asunto, su texto la vista previa y el párrafo, y el botón lleva a su pantalla', () => {
    const m = sencillo(null);
    expect(m.subject).toBe('Tu clase es hoy');
    expect(previaDe(m.html)).toBe('6:00 PM con Gaby · Reformer 3');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/mis-clases"[^>]*>Ver mis clases</);
    expect(m.text).toContain('6:00 PM con Gaby · Reformer 3');
    expect(m.html).not.toContain('class="ink gh"');
  });

  it('con datos de otro tipo, igual: no se arma un boleto con datos que no son suyos', () => {
    expect(sencillo(movida).subject).toBe('Tu clase es hoy');
  });

  it('el pie de los avisos y la letra de 16 o más', () => {
    const m = sencillo(null);
    expect(m.html).toContain(`¿Dudas? <a class="ac" href="${esc(footer.whatsapp!.url)}"`);
    expect(m.html).toContain(`Apaga estos correos en <a class="sf" href="${APP}/cuenta/avisos"`);
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
  });

  it('sin texto, la vista previa es el título; lo que escribió el equipo va escapado', () => {
    expect(previaDe(sencillo(null, { ...aviso, body: '' }).html)).toBe('Tu clase es hoy');
    const c = sencillo(null, { kind: 'clase_cancelada', title: 'El estudio canceló tu clase', body: 'Mensaje del estudio: Se fue la <b>luz</b> & el agua.' });
    expect(c.html).toContain('Se fue la &lt;b&gt;luz&lt;/b&gt; &amp; el');
    expect(c.html).not.toContain('<b>luz');
  });
});
```

Y en `tests/email-plantillas.test.ts` borra el `describe('un aviso sin datos: …')` de D5 y `noticeEmail` de su import (sus casos están arriba).

En `tests/avisos-entrega.test.ts`, agrega a los imports `claseDelAviso` (de `@/lib/booking/core`) y `VERSION_DATOS` (de `@/lib/avisos/datos`), y dentro de `describe('por correo y por la app, según la tabla (lectura 18)', …)`:

```ts
  it('con sus datos, el recordatorio sale con El boleto, y «hoy» se cuenta al mandarlo', async () => {
    const cls = await makeClass(db, studio, '2026-11-24', '08:00');
    const { bookingId, reformerNumber } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    const fila = await classRow(cls);
    const aviso = notices.recordatorio(bookingId, await classLabel(db, fila), reformerNumber, '2026-11-24', '2026-11-23');
    await notifyStudent(db, sofia, aviso, { datos: { v: VERSION_DATOS, tipo: 'recordatorio', clase: await claseDelAviso(db, fila), reformer: reformerNumber } });
    // Se escribió el lunes («mañana») y sale pasada la medianoche: ya es «hoy».
    await deliverPending(db, at('2026-11-24', '00:30'), deps());
    const correo = emails.find((e) => e.subject.startsWith('Tu clase es'))!;
    expect(correo.subject).toBe('Tu clase es hoy a las 8:00 AM');
    expect(correo.html).toContain('>Martes 24 de noviembre</p>');
    expect(correo.html).toContain('class="ink gh"');
    expect(correo.html).toContain('href="https://reservas.lumapilates.mx/cuenta/avisos"');
  });
```

En los casos de Fable, la clase cancelada ya trae sus datos (D4) y el asunto es el del dibujo:
- `tests/casos-fable-2e-avisos.test.ts:289` y `tests/casos-fable-2e-espera.test.ts:262`: `toEqual(Array(4).fill(expect.stringMatching(/^Cancelamos tu clase (de hoy|de mañana|del \S+ \d+), \d{1,2}:\d{2} (AM|PM)$/)))`; corrige el comentario de arriba de cada una a «Cancelamos tu clase».
- `tests/casos-fable-2e-avisos.test.ts:406`: `toEqual(['Cancelamos tu clase de hoy, 6:00 PM'])` (el push de 405 sigue con el título de la campana, `'El estudio canceló tu clase'`).

- [ ] **Paso 2: correrla y verla fallar.** `P exec vitest run tests/email-avisos.test.ts tests/avisos-entrega.test.ts`. Esperado: FALLA (`avisoEmail` no existe; la de la entrega recibe el asunto `'Tu clase es mañana'`).

- [ ] **Paso 3: el código.**

**3a. `src/lib/email/layout.ts`**, al final:

```ts
export type CorreoClase = {
  asunto: string;
  previa: string;
  titulo: string;
  /** «Miércoles 16 de diciembre». */
  dia: string;
  /** «8:00 AM»: la hora grande (tachada si se canceló). */
  hora: string;
  /** La hora de antes, tachada arriba de la nueva (clase movida). */
  antes?: string;
  /** Se canceló: la hora va tachada y el talón lleva `renglon` en grande, sin la coach. */
  cancelada?: boolean;
  coach?: CoachDelCorreo;
  reformer?: number;
  /** Cancelada: el renglón grande del talón. Si no: en 500, bajo la coach. */
  renglon?: string;
  /** Lo que escribió el equipo, ya en un renglón: va bajo «Mensaje del estudio». */
  mensaje?: string | null;
  parrafo?: string;
  boton: BotonDelCorreo;
};

/** La rama de la clase de `boleto` (dibujo, renglones 96-109): el día, la hora grande y, en el talón, la coach y su reformer. */
function boletoDeClase(c: CorreoClase, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  const p: Pie = { footer: base.footer, avisosUrl };
  const grande = (html: string) => P(html, { serif: true, k: 'gh', s: 76, l: 84, x: `${CT}white-space:nowrap;` });
  let arriba = titulo(c.titulo, '0 0 18px') + P(txt(c.dia), { s: 18, l: 26, x: CT, m: '0 0 6px' });
  if (c.antes && !c.cancelada) arriba += P(`<span class="sf" style="color:${SOFT};">Antes</span> ${tachado(c.antes)}`, { s: 22, l: 30, x: CT, m: '0 0 2px' });
  arriba += grande(c.cancelada ? tachado(c.hora) : txt(c.hora));

  let talon = '';
  if (c.cancelada) {
    if (c.renglon) talon += P(txt(c.renglon), { serif: true, s: 20, l: 28, x: CT });
  } else {
    if (c.coach) {
      const quien = T(
        '',
        '',
        `<tr><td width="64" style="width:64px;">${cara(c.coach, 64)}</td><td style="padding:0 0 0 14px;" valign="middle">${P(txt(c.coach.nombre), { serif: true, s: 21, l: 28 })}${P('Coach', { s: 16, l: 22, c: 'sf' })}</td></tr>`,
      );
      const reformer = c.reformer
        ? `<td valign="middle" align="right">${P(String(c.reformer), { serif: true, s: 32, l: 34, x: 'text-align:right;' })}${P('Reformer', { s: 16, l: 22, c: 'sf', x: 'text-align:right;' })}</td>`
        : '';
      talon += T('width="100%"', '', `<tr><td valign="middle" align="${c.reformer ? 'left' : 'center'}">${quien}</td>${reformer}</tr>`);
    }
    if (c.renglon) talon += P(txt(c.renglon), { w: 500, m: '20px 0 0', x: CT });
  }
  if (c.mensaje) talon += P('Mensaje del estudio', { s: 16, l: 24, c: 'sf', m: '16px 0 0', x: CT }) + P(txt(c.mensaje), { x: CT });
  if (c.parrafo) talon += P(txt(c.parrafo), { m: `${c.cancelada ? 12 : 20}px 0 0`, x: CT });
  talon += aire(22) + boton(c.boton);

  const bloques = [
    c.titulo,
    `${c.dia}, ${c.hora}${c.antes && !c.cancelada ? ` (antes, ${c.antes})` : ''}`,
    !c.cancelada && c.coach && `Coach: ${c.coach.nombre}${c.reformer ? ` · Reformer ${c.reformer}` : ''}`,
    c.renglon,
    c.mensaje && `Mensaje del estudio: ${c.mensaje}`,
    c.parrafo,
    enTexto(c.boton.label, c.boton.url),
  ];
  return { subject: c.asunto, html: documento({ asunto: c.asunto, previa: c.previa, arriba, talon, pie: p, assetsBase: base.assetsBase }), text: texto(bloques, p) };
}

/** «Clase»: el recordatorio. */
export function plantillaClase(c: CorreoClase, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  return boletoDeClase(c, base, avisosUrl);
}

/** «Cambio»: la clase movida y las canceladas. La de un aviso sin datos es `plantillaCambioSencilla`. */
export function plantillaCambio(c: CorreoClase, base: BaseDelCorreo, avisosUrl: string): CorreoListo {
  return boletoDeClase(c, base, avisosUrl);
}
```

**3b. `src/lib/email/templates.ts`.** Los imports quedan:

```ts
import type { DatosAviso } from '@/lib/avisos/datos';
import { addDays, laHora, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { diaConNumero, fechaLarga } from '@/lib/fechas-es';
import { capitalizar } from '@/lib/text';
import { fotoCoachUrl } from './assets';
import type { EmailMessage } from './drivers';
import { plantillaCambio, plantillaCambioSencilla, plantillaClase, plantillaCodigo, plantillaCuenta, type BaseDelCorreo } from './layout';
```

y `noticeEmail` (con su comentario) se cambia por:

```ts
/** «hoy», «mañana» o «el viernes 18», según el día en que sale el correo (no el día en que se escribió el aviso). */
function cuandoEs(fecha: string, hoy: string): { es: string; de: string } {
  if (fecha === hoy) return { es: 'hoy', de: 'de hoy' };
  if (fecha === addDays(hoy, 1)) return { es: 'mañana', de: 'de mañana' };
  return { es: `el ${diaConNumero(fecha)}`, de: `del ${diaConNumero(fecha)}` };
}

/** El renglón grande de una clase o reserva cancelada (DIBUJO-correos.md §4, «Casos que no se dibujaron»). */
function renglonDeCancelada(d: Extract<DatosAviso, { tipo: 'clase_cancelada' | 'reserva_cancelada' }>): string {
  if (d.tipo === 'clase_cancelada') {
    // Si ya la había cancelado tarde, se le devolvió lo que le costó; si estaba en pie, como el aviso de siempre.
    if (d.tarde) return d.ilimitado ? 'Puedes reservar otra clase ese día.' : 'Te devolvimos la clase a tu paquete.';
    return 'La clase regresó a tu paquete.';
  }
  if (!d.tarde) return d.ilimitado ? 'Puedes reservar otra clase ese día.' : 'La clase regresó a tu paquete.';
  if (!d.ilimitado) return 'Ya era tarde para cancelarla: la clase sí se usó.';
  return d.tardeGasta ? 'Cuenta como tu clase de ese día.' : 'Puedes reservar otra clase ese día.';
}

/** Lo del aviso que usa su correo: de la fila de `student_notification`. */
export type AvisoParaCorreo = { kind: string; title: string; body: string };

/**
 * 4 a 7: un aviso de la bandeja de la alumna, por correo. Con sus `datos` (`src/lib/avisos/datos.ts`), El boleto de su
 * clase; sin ellos (un aviso de antes del despliegue) o con datos de otro tipo, la versión sencilla de «cambio», con su
 * título, su texto y su botón. `url`: a dónde lleva el aviso en la app (`appLink`); las demás ligas salen de ahí.
 * `now`: la hora en que sale, para «hoy» y «mañana».
 */
export function avisoEmail(o: { aviso: AvisoParaCorreo; datos: DatosAviso | null; url: string; button: string; now: Date } & BaseDelCorreo): Correo {
  const enApp = (ruta: string) => new URL(ruta, o.url).href;
  const avisosUrl = enApp('/cuenta/avisos');
  const d = o.datos;
  if (!d || d.tipo !== o.aviso.kind) {
    const { title, body } = o.aviso;
    return plantillaCambioSencilla({ asunto: title, previa: body || title, titulo: title, parrafos: body ? [body] : [], boton: { label: o.button, url: o.url } }, o, avisosUrl);
  }
  const inicio = new Date(d.clase.inicio);
  const fecha = studioDate(inicio);
  const hora = studioTime(inicio);
  const { es, de } = cuandoEs(fecha, studioDate(o.now));
  const clase = { dia: capitalizar(fechaLarga(fecha)), hora: timeLabel(hora) };
  const coach = { nombre: d.clase.coach.nombre, fotoUrl: d.clase.coach.fotoId ? fotoCoachUrl(o.assetsBase, d.clase.coach.fotoId) : null };
  const misClases = { label: 'Ver mis clases', url: enApp('/mis-clases') };
  const otrasClases = { label: 'Ver otras clases', url: enApp('/') };
  switch (d.tipo) {
    case 'recordatorio':
      return plantillaClase(
        { asunto: `Tu clase es ${es} a ${laHora(hora)}`, previa: `Con ${coach.nombre}, en el reformer ${d.reformer}.`, titulo: `Tu clase es ${es}`, ...clase, coach, reformer: d.reformer, boton: misClases },
        o,
        avisosUrl,
      );
    case 'clase_movida': {
      // El dibujo no enseña el reformer aquí: se guarda en `datos` y no se pinta.
      const antes = studioTime(new Date(d.antes));
      return plantillaCambio(
        {
          asunto: `Tu clase ${de} ahora es a ${laHora(hora)}`,
          previa: `Antes era a ${laHora(antes)}. Si no te queda, cancélala sin costo.`,
          titulo: 'Tu clase cambió de hora',
          ...clase,
          antes: timeLabel(antes),
          coach,
          parrafo: 'Si no te queda, cancélala sin costo.',
          boton: misClases,
        },
        o,
        avisosUrl,
      );
    }
    case 'clase_cancelada': {
      const renglon = renglonDeCancelada(d);
      return plantillaCambio(
        { asunto: `Cancelamos tu clase ${de}, ${clase.hora}`, previa: renglon, titulo: 'Cancelamos tu clase', ...clase, cancelada: true, renglon, mensaje: d.mensaje, boton: otrasClases },
        o,
        avisosUrl,
      );
    }
    case 'reserva_cancelada': {
      const renglon = renglonDeCancelada(d);
      const sinLugar = d.version === 'sin_lugar';
      return plantillaCambio(
        {
          asunto: `Cancelamos tu reserva ${de}, ${clase.hora}`,
          previa: sinLugar ? `Un reformer dejó de usarse. ${renglon}` : renglon,
          titulo: 'Cancelamos tu reserva',
          ...clase,
          cancelada: true,
          renglon,
          ...(sinLugar ? { parrafo: 'Un reformer dejó de usarse y ya no quedó lugar para ti en esa clase.' } : {}),
          boton: otrasClases,
        },
        o,
        avisosUrl,
      );
    }
  }
}
```

**3c. `src/lib/avisos/entrega.ts`.** El import de 7 pasa a `import { avisoEmail } from '@/lib/email/templates';`, se agrega `import { leerDatosAviso } from './datos';`, y en `sendByEmail` (110) el armado queda:

```ts
      ...avisoEmail({
        aviso: n,
        // Los datos que guardó quien creó el aviso; sin ellos, o si no se pueden leer, la versión sencilla.
        datos: leerDatosAviso(n.datos),
        url: link.url,
        button: noticeButton(link.path),
        now: nowOf(run),
        footer: run.footer,
        assetsBase: run.deps.assetsBase,
      }),
```

**3d. `scripts/vista-correos.ts`:** quita `noticeEmail` del import y las tres entradas `aviso-*` que lo usan (D8 rehace la lista).

- [ ] **Paso 4: correr lo tocado.** `P exec vitest run tests/email-avisos.test.ts tests/email-plantillas.test.ts tests/avisos-entrega.test.ts tests/avisos-datos.test.ts tests/casos-fable-2e-avisos.test.ts tests/casos-fable-2e-espera.test.ts`: PASA. `P test:pg -- tests/pg/avisos.pg.test.ts tests/pg/avisos-datos.pg.test.ts`: PASA. `P exec tsc --noEmit` y `P lint`: sin errores (si `lint` marcó `tachado` o `cara` en D5, ya se usan).

- [ ] **Paso 5: commit.**

```
git add src/lib/email/layout.ts src/lib/email/templates.ts src/lib/avisos/entrega.ts scripts/vista-correos.ts tests/email-avisos.test.ts tests/email-plantillas.test.ts tests/avisos-entrega.test.ts tests/casos-fable-2e-avisos.test.ts tests/casos-fable-2e-espera.test.ts
git commit -m "Correos (F8): el recordatorio y los cambios de su clase salen con El boleto, con su coach, y hoy o mañana al mandarlos"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D7 · La foto de la coach en JPG: `/correo/coach/<photoId>.jpg`

**Depende de:** D5 (`fotoCoachUrl` arma esta dirección). Puede ir junto a D6: no toca sus archivos.

Spec §11.4 y DIBUJO-correos.md §5.4: JPG de 160 × 160, recortado desde arriba, de la foto chica (WebP de 960); dirección pública y fija, sin sesión, guardada un año. Solo fotos de la ficha de alguien del equipo (la de la cuenta de una alumna no sale por aquí). Sin foto no se pide: el correo pinta las iniciales (D6).

El proxy no cambia: `routeFor` deja pasar `/correo/coach/<id>.jpg` en las dos direcciones (en la del panel, todo lo que no es `/panel`; en la de la alumna, lo que termina en extensión, `src/lib/alumna/host.ts:111`). La prueba lo fija.

**Archivos:**
- Modificar: `src/lib/photos/process.ts` (nueva `jpgCuadradoArriba`, junto a `processOriginal`)
- Crear: `src/lib/email/foto-coach.ts`
- Crear: `src/app/correo/coach/[foto]/route.ts`
- Pruebas: `tests/correo-foto-coach.test.ts` (nueva, con base y fotos de verdad) y `tests/correo-foto-coach-route.test.ts` (nueva, la ruta con sus piezas simuladas)

- [ ] **Paso 1: las pruebas que fallan.**

`tests/correo-foto-coach.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { LADO_FOTO_COACH, fotoCoachParaCorreo } from '@/lib/email/foto-coach';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';

vi.mock('server-only', () => ({}));

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

/** Un retrato de 600 × 800: los 100 px de arriba rojos y lo demás azul. Con el recorte desde arriba, el rojo queda arriba. */
async function retrato() {
  const franja = await sharp({ create: { width: 600, height: 100, channels: 3, background: '#d02020' } }).png().toBuffer();
  return sharp({ create: { width: 600, height: 800, channels: 3, background: '#2040c0' } })
    .composite([{ input: franja, top: 0, left: 0 }])
    .jpeg()
    .toBuffer();
}
async function colorEn(jpg: Buffer, x: number, y: number) {
  const { data, info } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return { r: data[i], g: data[i + 1], b: data[i + 2] };
}
const conCoach = async (photoId: string) => db.insert(teamMember).values({ name: 'Lía Sol', role: 'Instructora', kind: 'instructora', sortOrder: 1, photoId });

describe('la foto de la coach para los correos', () => {
  it('JPG de 160 × 160, recortado desde arriba (la cara queda dentro)', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await retrato(), 'equipo', 'center', null);
    await conCoach(p.id);
    const jpg = (await fotoCoachParaCorreo(db, storage, p.id))!;
    const meta = await sharp(jpg).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: LADO_FOTO_COACH, height: LADO_FOTO_COACH });
    expect(LADO_FOTO_COACH).toBe(160);
    const arriba = await colorEn(jpg, 80, 5);
    expect(arriba.r).toBeGreaterThan(150);
    expect(arriba.b).toBeLessThan(100);
    const abajo = await colorEn(jpg, 80, 150);
    expect(abajo.b).toBeGreaterThan(150);
    expect(abajo.r).toBeLessThan(100);
  });

  it('una foto que no es de la ficha de nadie del equipo (la de una cuenta, por ejemplo) no sale', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await retrato(), 'equipo', 'center', null);
    expect(await fotoCoachParaCorreo(db, storage, p.id)).toBeNull();
  });

  it('un id que no existe, o una foto que ya no está guardada: null', async () => {
    const storage = memoryStorage();
    expect(await fotoCoachParaCorreo(db, storage, randomUUID())).toBeNull();
    const p = await storePhoto(db, storage, await retrato(), 'equipo', 'center', null);
    await conCoach(p.id);
    storage.files.clear();
    expect(await fotoCoachParaCorreo(db, storage, p.id)).toBeNull();
  });
});
```

`tests/correo-foto-coach-route.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const foto = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/photos/storage', () => ({ getPhotoStorage: () => ({}) }));
vi.mock('@/lib/email/foto-coach', () => ({ fotoCoachParaCorreo: foto }));

import { GET } from '@/app/correo/coach/[foto]/route';
import { routeFor } from '@/lib/alumna/host';

const ID = '0b8f3c1e-6a2d-4f7a-9c1b-2e3d4f5a6b7c';
const pedir = (nombre: string) => GET(new Request(`https://app.prueba.mx/correo/coach/${nombre}`), { params: Promise.resolve({ foto: nombre }) });

describe('GET /correo/coach/<id>.jpg', () => {
  beforeEach(() => foto.mockReset());

  it('la sirve en JPG, guardada un año, sin sesión', async () => {
    foto.mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff]));
    const r = await pedir(`${ID}.jpg`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(r.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(foto).toHaveBeenCalledWith({}, {}, ID);
  });

  it('sin «.jpg», con otro nombre o con «../»: 404 sin buscarla', async () => {
    for (const n of [ID, `${ID}.webp`, 'no-es-id.jpg', '..%2Fx.jpg', `${ID}.jpg.jpg`]) expect((await pedir(n)).status).toBe(404);
    expect(foto).not.toHaveBeenCalled();
  });

  it('si no es de nadie del equipo o ya no está: 404', async () => {
    foto.mockResolvedValue(null);
    expect((await pedir(`${ID}.jpg`)).status).toBe(404);
  });

  it('si falla al armarla: 503 y no se guarda', async () => {
    foto.mockRejectedValue(new Error('se cayó la base'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await pedir(`${ID}.jpg`);
    expect(r.status).toBe(503);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('pasa sin cambio por las dos direcciones, la del panel y la de la alumna', () => {
    expect(routeFor(false, `/correo/coach/${ID}.jpg`)).toEqual({ kind: 'pass' });
    expect(routeFor(true, `/correo/coach/${ID}.jpg`)).toEqual({ kind: 'pass' });
  });
});
```

- [ ] **Paso 2: correrlas y verlas fallar.** `P exec vitest run tests/correo-foto-coach.test.ts tests/correo-foto-coach-route.test.ts`. Esperado: FALLAN al importar (`@/lib/email/foto-coach` y la ruta no existen). La de `routeFor` ya pasaría sola: queda de guardia.

- [ ] **Paso 3: el código.**

**3a. `src/lib/photos/process.ts`**, después de `processOriginal`:

```ts
/**
 * La foto de una coach para los correos (primera crítica del panel, F8): JPG cuadrado de `lado` px, recortado desde
 * arriba para que quede la cara, sobre arena si trae transparencia. Outlook de escritorio no abre WebP.
 */
export function jpgCuadradoArriba(input: Buffer, lado: number): Promise<Buffer> {
  return oneAtATime(() =>
    sharp(input, SHARP_OPTS).resize(lado, lado, { fit: 'cover', position: 'top' }).flatten({ background: '#e3dbc9' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer(),
  );
}
```

**3b. `src/lib/email/foto-coach.ts`:**

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { photo, teamMember } from '@/db/schema';
import { jpgCuadradoArriba } from '@/lib/photos/process';
import type { PhotoStorage } from '@/lib/photos/storage';

/** 160 px: el círculo de 64 del correo, nítido en pantallas de 2× y 2,5×. */
export const LADO_FOTO_COACH = 160;

/**
 * La foto de la ficha de alguien del equipo, para los correos: JPG de 160 × 160 sacado de la foto chica. Solo fotos que
 * usa una ficha del equipo (la de la cuenta de una alumna no sale por aquí). null si no hay tal foto o ya no está guardada.
 */
export async function fotoCoachParaCorreo(db: DbOrTx, storage: PhotoStorage, photoId: string): Promise<Buffer | null> {
  const [row] = await db
    .select({ smallKey: photo.smallKey })
    .from(photo)
    .innerJoin(teamMember, eq(teamMember.photoId, photo.id))
    .where(eq(photo.id, photoId))
    .limit(1);
  if (!row) return null;
  const chica = await storage.get(row.smallKey);
  return chica ? jpgCuadradoArriba(chica, LADO_FOTO_COACH) : null;
}
```

**3c. `src/app/correo/coach/[foto]/route.ts`:**

```ts
import { db } from '@/db';
import { fotoCoachParaCorreo } from '@/lib/email/foto-coach';
import { getPhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';

export const runtime = 'nodejs';

const notFound = () => new Response('No encontrado', { status: 404 });

/**
 * /correo/coach/<id>.jpg: la foto de la coach en los correos (primera crítica del panel, F8). Pública y sin sesión,
 * como los logos de /correo/: la abre el buzón de la alumna. Una foto nueva es otro id, así que la dirección no cambia de
 * contenido y se guarda un año.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ foto: string }> }) {
  const { foto } = await params;
  const id = foto.endsWith('.jpg') ? foto.slice(0, -'.jpg'.length) : '';
  if (!isUuid(id)) return notFound();
  try {
    const jpg = await fotoCoachParaCorreo(db, getPhotoStorage(), id);
    if (!jpg) return notFound();
    return new Response(new Uint8Array(jpg), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('[correo] no se pudo armar la foto de la coach', err);
    return new Response('No disponible', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
```

(Revisa que `isUuid` de `@/lib/validation` rechace `..%2Fx` y acepte un `randomUUID()`; es la misma que usa `photos/service.ts`.)

- [ ] **Paso 4: correrlas.** `P exec vitest run tests/correo-foto-coach.test.ts tests/correo-foto-coach-route.test.ts tests/photos.test.ts tests/alumna-host.test.ts`: PASA. `P exec tsc --noEmit` y `P lint`: sin errores.

- [ ] **Paso 5: probarla con el servidor de desarrollo (sin navegador).** Con la base de desarrollo y una coach con foto: `P dev` en el puerto 3144 y `curl -sI http://localhost:3144/correo/coach/<photoId de esa coach>.jpg`. Esperado: `200`, `content-type: image/jpeg` y el `cache-control` de arriba; con un id cualquiera, `404`. Cierra el servidor al terminar.

- [ ] **Paso 6: commit.**

```
git add src/lib/photos/process.ts src/lib/email/foto-coach.ts "src/app/correo/coach/[foto]/route.ts" tests/correo-foto-coach.test.ts tests/correo-foto-coach-route.test.ts
git commit -m "Correos (F8): la foto de la coach en JPG de 160 para los correos, en una dirección pública y fija"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Tarea D8 · La vista previa de los correos y el cierre de la línea

**Depende de:** D6 y D7.

**Archivos:**
- Reescribir: `scripts/vista-correos.ts`

- [ ] **Paso 1: la vista previa con los once y sus casos.** `scripts/vista-correos.ts`, entero:

```ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { VERSION_DATOS, type ClaseDelAviso, type DatosAviso } from '@/lib/avisos/datos';
import { studioInstant } from '@/lib/booking/time';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { footerFrom } from '@/lib/email/footer';
import { accountEmail, avisoEmail, codeEmail, emailChangeCodeEmail, emailChangeEmail, emailChangedEmail } from '@/lib/email/templates';

// Escribe en .correos-vista/ los once correos que se quedan (primera crítica del panel, F8) y los casos de cada aviso,
// para revisarlos en el navegador junto al dibujo, sin servidor ni base de datos. La foto de la coach la sirve el
// servidor: aquí el círculo sale con sus iniciales.
const out = resolve('.correos-vista');
mkdirSync(out, { recursive: true });

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const assetsBase = pathToFileURL(resolve('public/correo')).href;
const enlace = 'https://app.lumapilates.mx/api/auth/reset-password/abc123?callbackURL=%2Fponer-contrasena';
const app = 'https://reservas.lumapilates.mx';
/** Martes 15 de diciembre, 9:00 AM: la clase del miércoles 16 es «mañana», como en el dibujo. */
const now = studioInstant('2026-12-15', '09:00');
const v = VERSION_DATOS;
const clase = (hora: string): ClaseDelAviso => ({ inicio: studioInstant('2026-12-16', hora).toISOString(), coach: { nombre: 'Gaby', fotoId: null } });
const TITULO: Record<DatosAviso['tipo'], string> = {
  recordatorio: 'Tu clase es mañana',
  clase_movida: 'Tu clase cambió de hora',
  clase_cancelada: 'El estudio canceló tu clase',
  reserva_cancelada: 'El estudio canceló tu reserva',
};
const conDatos = (datos: DatosAviso) =>
  avisoEmail({ aviso: { kind: datos.tipo, title: TITULO[datos.tipo], body: '' }, datos, url: `${app}/mis-clases`, button: 'Ver mis clases', now, footer, assetsBase });
const reserva = (o: Partial<Extract<DatosAviso, { tipo: 'reserva_cancelada' }>> = {}): DatosAviso => ({
  v,
  tipo: 'reserva_cancelada',
  clase: clase('08:00'),
  version: 'equipo',
  tarde: false,
  ilimitado: false,
  tardeGasta: false,
  ...o,
});

const correos = {
  // De la alumna.
  'codigo-alumna': codeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
  'codigo-cambiar-correo': emailChangeCodeEmail({ code: '705264', minutes: 10, footer, assetsBase }),
  'correo-cambiado-alumna': emailChangedEmail({ name: 'Sofía', donde: 'app', footer, assetsBase }),
  recordatorio: conDatos({ v, tipo: 'recordatorio', clase: clase('08:00'), reformer: 3 }),
  'clase-movida': conDatos({ v, tipo: 'clase_movida', clase: clase('09:00'), antes: studioInstant('2026-12-16', '08:00').toISOString(), reformer: 3 }),
  'clase-cancelada': conDatos({ v, tipo: 'clase_cancelada', clase: clase('08:00'), tarde: false, ilimitado: false, mensaje: 'Mañana no hay luz en el edificio.' }),
  'clase-cancelada-devuelta': conDatos({ v, tipo: 'clase_cancelada', clase: clase('08:00'), tarde: true, ilimitado: false, mensaje: null }),
  'reserva-cancelada': conDatos(reserva()),
  'reserva-cancelada-tarde': conDatos(reserva({ tarde: true })),
  'reserva-cancelada-ilimitado': conDatos(reserva({ tarde: true, ilimitado: true, tardeGasta: true })),
  'reserva-sin-lugar': conDatos(reserva({ version: 'sin_lugar' })),
  'aviso-sin-datos': avisoEmail({
    aviso: { kind: 'recordatorio', title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3' },
    datos: null,
    url: `${app}/mis-clases`,
    button: 'Ver mis clases',
    now,
    footer,
    assetsBase,
  }),
  // Del equipo.
  invitacion: accountEmail({ kind: 'invite', name: 'Gaby', url: enlace, footer, assetsBase }),
  contrasena: accountEmail({ kind: 'reset', name: 'Gaby', url: enlace, footer, assetsBase }),
  'confirmar-correo': emailChangeEmail({ name: 'Gaby', url: enlace, footer, assetsBase }),
  'correo-cambiado-equipo': emailChangedEmail({ name: 'Gaby', donde: 'panel', footer, assetsBase }),
};

for (const [name, m] of Object.entries(correos)) {
  writeFileSync(join(out, `${name}.html`), m.html);
  writeFileSync(join(out, `${name}.txt`), m.text);
  console.log(`${name}: ${m.subject}`);
}
console.log(`Listo en ${out}`);
```

- [ ] **Paso 2: correrla.** `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir <worktree> exec tsx scripts/vista-correos.ts`. Esperado, entre otros:

```
codigo-alumna: 482917 es tu código de LÜMA
recordatorio: Tu clase es mañana a las 8:00 AM
clase-movida: Tu clase de mañana ahora es a las 9:00 AM
clase-cancelada: Cancelamos tu clase de mañana, 8:00 AM
reserva-sin-lugar: Cancelamos tu reserva de mañana, 8:00 AM
aviso-sin-datos: Tu clase es hoy
invitacion: Ya eres parte del equipo de LÜMA
correo-cambiado-equipo: Cambió el correo de tu cuenta
```

- [ ] **Paso 3: la comparación con el dibujo (CLAUDE.md, paso 4).** Las páginas de `.correos-vista/` se abren en Chrome a 390 y a 1280, en claro y en oscuro (DevTools › Rendering › `prefers-color-scheme: dark`), junto al `index.html` del dibujo (El boleto). Esa comparación la hace Fable (medium) con estas páginas; lo que encuentre distinto se corrige o se le enseña al usuario. Lo que no cuenta como diferencia: la letra si Google Fonts no carga con `file://`, y la foto (aquí van las iniciales; con foto se ve en un correo de prueba enviado desde el servidor de desarrollo).

- [ ] **Paso 4: el cierre de la línea.**
  - `grep -rn "noticeEmail\|tokenEmail\|requestEmail\|token-notice\|github.token_aviso" src tests scripts` → nada.
  - `P exec tsc --noEmit` y `P lint`: sin errores.
  - `P exec vitest run`: todo en verde (unitarias, sin navegador).
  - `P test:pg -- tests/pg/avisos.pg.test.ts tests/pg/avisos-datos.pg.test.ts`: PASA.
  - En el estado de la sesión, para la unión con `reservas-acceso` (spec §11.5): «F8 cambió `src/lib/email/layout.ts` (El boleto) y `templates.ts`; un correo nuevo de la alumna va con `plantillaCodigo` o `plantillaCuenta`». Al cerrar el bloque, esa misma línea va a la ruta (`RUTA-EJECUCION-2.md`, luma-docs).

- [ ] **Paso 5: commit.**

```
git add scripts/vista-correos.ts
git commit -m "Correos (F8): la vista previa con los once correos que se quedan y los casos de cada aviso"
git log --format=%B -1 | grep -ci claude   # 0
```

---

### Preguntas para el usuario

1. **El interruptor del panel «Avisarme por correo cuando una coach propone un cambio»** (Cuenta, `user.emailOnRequests`): al dejar de enviarse el 21 ya no hace nada. ¿Se quita (sería un cambio de pantalla y pide dibujo) o se queda por ahora? Este plan no lo toca.
2. **Tu cuenta › Avisos de la alumna** dice «Aquí te llegan por correo.» y «Mientras, te llegan por correo.» (`src/components/alumna/avisos/elegir.tsx:283, 299`) para todos los tipos. Desde F8 solo el recordatorio y los cambios de su clase van por correo: «Se liberó tu lugar» y lo del paquete ya no. ¿Se cambia ese texto (pide dibujo) o se queda? Este plan no lo toca.
3. **Sin WhatsApp en los datos del estudio**, «Cambió tu correo» sale sin «¿No fuiste tú?» y sin el botón (no hay a dónde escribir), como la línea de ayuda de hoy. ¿Está bien así?

---

## Tanda 3 · Cierre

Va sola, cuando las líneas A, B, C y D y la C-final están en `reservas-critica-dibujo`. Lo hace la sesión, no un agente.

### Z1 · Traer `reservas-2`, probar y subir

**Archivos:** ninguno nuevo. Si al traer `reservas-2` choca `drizzle\meta`, se arregla como dice «Migraciones» en `RUTA-EJECUCION-2.md`: se borra la 0029 de esta rama, se trae `reservas-2` y se vuelve a generar con `P db:generate`.

- [ ] **Paso 1: Traer `reservas-2`.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-critica-dibujo fetch origin
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-critica-dibujo merge origin/reservas-2
```

Si no avanzó, se espera «Already up to date.».

- [ ] **Paso 2: Tipos, lint y Vitest completos.**

```bash
P exec tsc --noEmit
P lint
P test
```

Se espera: sin errores y Vitest en verde. Si algo falla, se arregla en su línea, con su commit, antes de seguir.

- [ ] **Paso 3: Postgres real de lo tocado** (Docker y 6 GB libres; si no los hay, se espera sin insistir).

```bash
P test:pg -- tests/pg
```

Se espera: en verde. Al terminar, la sesión detiene su contenedor y mira `docker ps`. Solo si no queda ningún contenedor ni ningún candado de otra sesión, `wsl --shutdown` (regla de `CLAUDE.md`).

- [ ] **Paso 4: Sin «Claude» en los mensajes.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-critica-dibujo log e56727b9..HEAD --format=%B | grep -ci claude
```

Se espera: `0`.

- [ ] **Paso 5: Repo público.** Se repasa «Mientras esté abierto» de `HOJA-DE-RUTA.md`: sin precios, llaves, datos reales ni nombres de coaches reales en el código, las pruebas o los comentarios:

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-critica-dibujo diff e56727b9..HEAD
```

- [ ] **Paso 6: Subir la rama** (solo la suya; no pide OK):

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-critica-dibujo push -u origin reservas-critica-dibujo
```

- [ ] **Paso 7: CI y Red de la rama.** Mientras corren, se sigue con otra cosa; no se sube encima.

```bash
gh run list -R omarchii/luma-reservas -b reservas-critica-dibujo -L 4
gh run watch <id de la CI> -R omarchii/luma-reservas
gh run view <id de la CI> -R omarchii/luma-reservas --log | grep -i flaky
gh run view <id de la Red> -R omarchii/luma-reservas --log | grep -E "=== RED|  (distinta|falta|sobra) "
```

Se espera:
- La CI en verde y sin «flaky». Una prueba que a veces falla es una falla: se busca la causa.
- La Red con cambios solo en las pantallas de esta crítica: Clases, Ajustes (Horario y Paquetes), Inicio, Cuenta, el margen de Inicio, Clases, Alumnas, Mi perfil y Cuentas, y los correos si tienen captura.
- Si cambió algo fuera de eso, se le enseña al usuario (`pnpm red:fotos <id>`) antes de seguir.

### Z2 · Marcar y avisar

- [ ] **Paso 1:** en `luma\HOJA-DE-RUTA.md`, «Listas, esperando lote», anotar `reservas-critica-dibujo` con su commit, la corrida de la CI y la de la Red, y la fila del lote C3 en «Cuándo se une cada cosa»: cierra la crítica 1 dibujada y se une con `--ff-only`, con el OK del usuario.
- [ ] **Paso 2:** en `luma\research\diseno-ui-ux\critica-panel-2026-12-15\ELECCIONES-CRITICA-1.md`, anotar qué quedó programado, con fecha y commit.
- [ ] **Paso 3:** en la memoria de permisos (`luma-permisos`), los cambios de spec §12: el atajo «Cancelar» del Inicio para `reservas.alumnas`, y «Todos los lunes» con `horario.editar`.
- [ ] **Paso 4:** correr `python C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\herramientas-uso\uso-por-modelo.py 2026-12-15` y anotar el reparto en el estado.
- [ ] **Paso 5:** decirle al usuario «Lista, espera el lote C3» y qué revisar a ojo:
  - en Clases: «Sin abrir», abrir y cerrar una clase, «Abrir ya» con su pista, «Agregar» y «Todos los lunes»;
  - en Ajustes: el horario con varias coaches, el domingo y los paquetes;
  - en el Inicio: «Cancelar»;
  - en Cuenta: los dos botones;
  - el margen en computadora;
  - un correo de cada plantilla (`scripts/vista-correos.ts`).
- [ ] **Paso 6:** la unión, cuando el usuario dé el OK: `research\revisiones\union-lock.txt`, `git merge --ff-only reservas-critica-dibujo` en `reservas` (rama `reservas-2`) y subir `reservas-2` con OK. Después, a `main` con otro OK. **Al subir a `main`, la 0029 corre en producción:** se mira que Railway despliegue y migre; si no, «Deploy Latest Commit».
