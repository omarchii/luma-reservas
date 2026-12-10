# El Inicio del panel (spec del panel, parte 2): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Pruebas y uniones (2026-12-09, manda sobre lo que diga este plan, en cada tarea y al cerrar cada tanda):** la regla está en `AGENTS.md`, «Pruebas y uniones», y el detalle en la ruta, «Pruebas y uniones: las reglas». El navegador completo y las dos redes corren en GitHub; cada commit se prueba una vez y se une con `--ff-only`.

**Goal:** El Inicio de Gerencia, Recepción y Coach, en celular y computadora, con sus hojas, los avisos a la coach y los siete filtros de Alumnas con una sola definición, como dice la spec `docs/superpowers/specs/2026-12-07-panel-reservas-parte-2-design.md`.

**Architecture:** Tres capas, en el orden de la sección 2 de la spec. (1) **Los filtros** (tarea 1): una sola función pura decide en qué filtros está cada alumna (`filtrosDe`, `src/lib/equipo/senas.ts`) con lo que trae una sola tanda de consultas para todas (`datosDeFiltros`); la usan la lista de Alumnas y el Inicio; se une a `reservas-2` en cuanto pasa su revisión. (2) **Lecturas y acciones** (tareas 2 a 9): una lectura por pieza en `src/lib/equipo/inicio/`, cada una con la persona (`Equipo`) y `now`, que solo devuelve lo que esa persona puede ver; lo que decide (frases, señas, número de clase, orden) va en funciones puras; el aviso a la coach va en los servicios de cancelar, mover y cambiar la coach; las acciones en `src/app/panel/inicio/actions.ts`. (3) **Pantallas** (tareas 10 a 16): la página del Inicio pide cada pieza por su lado (cada una carga y falla sola) y la dibuja con los valores del CSS del prototipo, con comprobación visual a 390, 1024, 1280 y 1440 por tarea.

**Tech Stack:** Next.js 16 (componentes de servidor, acciones de servidor, `Suspense`), Drizzle (PGlite en pruebas, Postgres real en `test:pg`), zod 4, Vitest, Playwright, Tailwind 4. Sin dependencias nuevas. **Sin migración.**

**Escrito el 2026-12-07** en la rama `reservas-panel-spec` (worktree `luma\.worktrees\r-panel-spec`), sobre `46414c1`. Se ejecuta en otro worktree (abajo, «Dónde se ejecuta»).

**Fuentes:** la spec parte 2 completa (manda); de la parte 1 (`2026-12-07-panel-reservas-parte-1-design.md`) las secciones 2, 3 y 6.1; el dibujo del bloque 4 (`luma\research\diseno-ui-ux\panel-reservas-2026-12-05\`, `p4-pantallas.html`, `fuente\p4-linea*.js`, `fuente\p4-linea.css` y los CSS que usa); el código de `reservas-2` en `db8dc4d` y de la rama de la 1c (`reservas-panel-alumnas`, `9ea1204`).

---

## Qué entra y qué no

**Entra:** todo lo de la sección 1 de la spec: el Inicio de los tres (sección 5), las hojas que se abren desde él (sección 6), avisarle a la coach (sección 7), los siete filtros con sus dos ajustes nuevos (sección 4) y lo que cambia en el servidor (sección 8).

**No entra:** el dinero en el Inicio («cobrado hoy», «La caja de hoy», «Cobrar», «Una transferencia por confirmar»), escribirles a todas las de un filtro, un historial completo de «Lo último», la ropa nueva de la hoja de publicar (3a). **Tampoco:** el botón de filtros de Alumnas (D-43; lo construye el plan de Alumnas encima de la tarea 1) ni los renglones de Políticas › Para seguimiento (los pone el plan de Ajustes; los ajustes ya existen desde la tarea 1 con su valor de arranque).

## Dónde se ejecuta y qué espera cada parte

| Parte | Tareas | Espera a | Rama y worktree |
|---|---|---|---|
| Los filtros | 1 | La 1c unida a `reservas-2` (es su código: `senas.ts`, `alumnas.ts`, `ficha.ts`) | `reservas-panel-inicio`, worktree `luma\.worktrees\r-panel-inicio`, salido de `reservas-2` con la 1c unida. **Se une a `reservas-2` al pasar su revisión, con el OK del usuario**, antes de seguir |
| Lecturas y acciones | 2 a 9 | La tarea 1 unida | La misma rama, con `reservas-2` traída |
| Pantallas | 10 a 17 | Las piezas comunes del plan de Hoy y Clases unidas (hoja D-33, boleto, «Listo», cargando con forma), la 2c unida (base compartida) y el armazón de la 3d, paso 3, unido (Ajustes › «Tu página» ya existe) | La misma rama, con `reservas-2` traída |

Puerto de navegador: **`E2E_PORT=3110`** (3105 a 3109 ya los usan otras sesiones; avisar al tomarlo).

**Cambios a la spec que el usuario aprobó el 2026-12-07** (tras la revisión aparte, `luma\research\revisiones\plan-panel-inicio-2026-12-07.md`; la spec ya los dice):
- **La semana de la coach (5.9)** es la semana de calendario, de lunes a domingo, con HOY marcado y los días pasados, como el dibujo (`libre-d.js`, `semanaCoach`): la semana de calendario de la 2b **más el domingo** (la «Leer la semana» de la 2b va de lunes a sábado, spec parte 1). Se lee con **una sola consulta propia** (`leerSemanaCoach`, tarea 8), sin esperar a la 2b y sin `diaParaEquipo`. Solo si la 2b ya está unida al llegar a la tarea 8 y su lectura trae también el domingo con el mismo dato (número por día y turno), `leerSemanaCoach` la llama (tarea 8, paso 1).
- **«Lo último» (5.8):** lo que hizo la alumna se sabe por quién hizo el movimiento de la reserva (`credit_movement.actor_kind = 'alumna'`), no por la falta de renglón en la bitácora (tarea 7).
- **Las direcciones de Clases** (`?dia=` y `&clase=`) quedan fijas como contrato en la spec parte 1 (sección de Clases): se guardan en los avisos de la campana desde la tarea 2.
- **La hora completa** en las frases («a las 9:00 AM», con `laHora`), como el resto del panel, en lugar del «a las 9» del dibujo.

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca. Desde la carpeta del worktree; rutas absolutas; nada de `cd` a otra carpeta.
- **Commits:** en español y en el estilo del repo («Panel: …», «Inicio: …»); sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`. Antes de pedir una unión: `git log --format=%B reservas-2..HEAD | grep -ci claude` da 0.
- **Nada se sube ni se une** a `reservas-2` ni a `main` sin el OK del usuario.
- **Sin migración.** Si una tarea parece necesitarla, se detiene y se avisa.
- **Next.js 16:** antes de las acciones (tarea 9) y de la página (tarea 10), leer en `node_modules/next/dist/docs/01-app/` lo de `revalidatePath`, `Suspense`/`loading` y `error` (lo pide `AGENTS.md`).
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), `P exec tsc --noEmit` y `P lint`. Postgres real: `P test:pg`. Navegador: `$env:E2E_PORT='3110'; P test:e2e <archivo>`.
- **Salud:** nada de `student_health` en el Inicio. Nada de salud a `console.*`, a la bitácora ni a un error.
- **«Ver como»:** las lecturas usan `runEquipoRead` (ve lo que vería esa persona); las acciones, `runEquipoAction` (no escriben en ese modo).
- **Lo que llega al navegador (segunda revisión, N1):** un `.tsx` de cliente (y `vistas.ts`) solo importa **tipos** (`import type`) de `src/lib/equipo/inicio/*` y de `src/lib/equipo/*`. Valores, solo de `fechas.ts`, `enlaces.ts` y `textos.ts` (frases y cuentas puras, sin lecturas) y de `@/lib/booking/time`. Los archivos que leen la base (`hoy.ts`, `numeros.ts`, `semana.ts`, …) arrastran `dia.ts` → `@/lib/alumna/horario` → `@/lib/photos/storage` (`node:fs/promises`), que Next no puede mandar al navegador; ni `tsc` ni Vitest lo ven, sale en el navegador o en `P build`.
- **Pantallas (desde la tarea 10):** cada tarea trae su **comprobación visual antes de su revisión**: captura de la app a 390, 1024, 1280 y 1440 junto a su página del dibujo, y los valores (espacios, tamaños, colores, letras) se toman del CSS del prototipo, no de este plan; las tablas de valores de abajo son la guía y, si no coinciden con el CSS, manda el CSS. Las pruebas en verde no bastan. Si la base compartida (2c) ya dejó un token con el mismo valor (`--radio`, `--tj-sombra`, la tierra, el marfil), se usa el token. **Antes de tomar un valor, mirar en `fuente\p4-linea-conf.js` (`base.cel.p.inicio`, y `base.pc` si la trae) qué variante está elegida** (el celular del Inicio es `foto:'baja', letra:'centro', esp:'centrochico'`): el CSS trae varias y solo vale la elegida.
- **Capturas a 390:** el proyecto `telefono` de Playwright es un Pixel 7 (412 de ancho); `capturas-inicio.spec.ts` fija `viewport` a 390×844 para esa captura (como `anchosDe` de la 2c, si ya está unida).
- **Modelo:** todas las tareas con Opus en high. Revisión de cada tarea en agente aparte con Opus en high. Fable compara el paquete al unirse (ola 4a).

## Antes de empezar

- [ ] El usuario aprobó este plan. Si no, no empezar.
- [ ] La 1c está unida a `reservas-2` (`git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas log --oneline reservas-2 | Select-String "panel-alumnas"`). Si no, la tarea 1 espera.
- [ ] Abrir el worktree: `git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas worktree add ..\.worktrees\r-panel-inicio -b reservas-panel-inicio reservas-2`.
- [ ] `P install --frozen-lockfile`; si falta, `Copy-Item .env.example .env.local` con `BETTER_AUTH_SECRET`.
- [ ] Revisar que existe cada nombre que usa el plan (si uno cambió, se ajusta el plan en esa tarea y se anota en el commit):

| Lo que usa | Dónde | Búsqueda |
|---|---|---|
| `FILTROS`, `filtrosDe`, `senaDe`, `ultimoDia` (de la 1c) | `src/lib/equipo/senas.ts` | `grep -n "^export" src/lib/equipo/senas.ts` |
| `listaAlumnas`, `RenglonAlumna` | `src/lib/equipo/alumnas.ts` | `grep -n "^export" src/lib/equipo/alumnas.ts` |
| `senaDe` en la ficha | `src/lib/equipo/ficha.ts` | `grep -n "senaDe" src/lib/equipo/ficha.ts` |
| `listaAlumnasAction` y su `z.enum(FILTROS)` | `src/app/panel/alumnas/actions.ts` | `grep -n "FILTROS" src/app/panel/alumnas/actions.ts` |
| `PackageView` (sin `typeId` ni `isTrial`) | `src/lib/booking/decide.ts` | `grep -n "export type PackageView" -A10 src/lib/booking/decide.ts` |
| `loadPackagesMany` (todos los paquetes; pausas solo aceptadas) | `src/lib/booking/core.ts` | `grep -n "export async function loadPackagesMany" src/lib/booking/core.ts` |
| `saldoResumen` | `src/lib/alumna/saldo.ts` | `grep -n "^export function" src/lib/alumna/saldo.ts` |
| `bookingRulesSchema`, `getBookingRules` | `src/lib/booking/rules.ts` | `grep -n "venceAvisoDias\|export" src/lib/booking/rules.ts` |
| `studioDate`, `studioTime`, `studioInstant`, `addDays`, `daysBetween`, `weekdayOf`, `laHora` | `src/lib/booking/time.ts` | `grep -n "^export" src/lib/booking/time.ts` |
| `Equipo`, `puede`, `acceso`, `SIN_PERMISO`, `NO_ENCONTRADA` | `src/lib/equipo/acceso.ts` | `grep -n "^export" src/lib/equipo/acceso.ts` |
| `runEquipoRead`, `runEquipoAction`, `entrada`, `id` | `src/lib/equipo/sesion.ts` | `grep -n "^export" src/lib/equipo/sesion.ts` |
| `diaParaEquipo`, `ClaseEquipo` (`coach: CoachView`, `ocupados`, `lugares`, `acceso`, `status`, `time`) | `src/lib/equipo/dia.ts` | `grep -n "export type ClaseEquipo" -A18 src/lib/equipo/dia.ts` |
| `entregaDeAvisos`, `TIPOS_AVISO_CLASE`, `Entrega` | `src/lib/equipo/entrega.ts` | `grep -n "^export" src/lib/equipo/entrega.ts` |
| `listarPausas` (`FreezeForTeam`) | `src/lib/equipo/pausas.ts`, `src/lib/booking/freeze-list.ts` | `grep -n "^export" src/lib/equipo/pausas.ts` |
| `cancelClassInTx`, `closeDay` | `src/lib/booking/class-cancel.ts` | `grep -n "^export async function" src/lib/booking/class-cancel.ts` |
| `moveClass`, `changeClassCoach` | `src/lib/booking/class-move.ts` | `grep -n "^export async function" src/lib/booking/class-move.ts` |
| `actorId`, `StudioActor`, `inBookingTx` | `src/lib/booking/core.ts` | `grep -n "export const actorId\|export type StudioActor" src/lib/booking/core.ts` |
| `notifyUsers`, `markRead` | `src/lib/notifications/service.ts` | `grep -n "^export" src/lib/notifications/service.ts` |
| `logAudit`, `listRecentAudit` | `src/lib/audit.ts` | `grep -n "^export" src/lib/audit.ts` |
| `groupActivity`, `ActivityRow` | `src/lib/activity.ts` | `grep -n "^export" src/lib/activity.ts` |
| `listPendingRequests` | `src/lib/team/requests.ts` | `grep -n "export async function listPendingRequests" src/lib/team/requests.ts` |
| `usePublish` (`view.count`, del lado del cliente; el layout ya arma la vista) | `src/components/publish/publish-provider.tsx` | `grep -n "export function usePublish" src/components/publish/publish-provider.tsx` |
| `activityText`, `timeLabel` (se mudan a `src/lib/activity.ts` en la tarea 7) | `src/app/panel/inicio/actividad-texto.ts` | `grep -n "^export" src/app/panel/inicio/actividad-texto.ts` |
| `greetingFor` | `src/lib/greeting.ts` | `grep -n "^export" src/lib/greeting.ts` |
| `isUuid` | `src/lib/validation.ts` | `grep -n "isUuid" src/lib/validation.ts` |
| `creditMovement` (`actorKind`, `reason`, `bookingId`) | `src/db/schema/booking.ts` | `grep -n "actorKind" src/db/schema/booking.ts` |
| `coachShortName` | `src/lib/booking/coach-name.ts` | `grep -n "export function coachShortName" src/lib/booking/coach-name.ts` |
| `digitosDeTelefono` | `src/lib/equipo/reservas.ts` | `grep -n "digitosDeTelefono" src/lib/equipo/reservas.ts` |
| Ayudantes de prueba | `tests/helpers/booking.ts`, `tests/helpers/db.ts`, `tests/helpers/equipo.ts`, `tests/pg/helpers.ts` | `grep -n "^export" tests/helpers/*.ts tests/pg/helpers.ts` |

- [ ] `P test tests/equipo-senas.test.ts tests/equipo-alumnas.test.ts tests/equipo-entrega.test.ts tests/equipo-dia.test.ts` → pasan.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/booking/rules.ts` (cambia) | `sinVenirDias` y `nuevaDias`. |
| `src/lib/equipo/senas.ts` (cambia) | Los siete filtros, sus días desde las reglas, el orden de las señas, `filtroDe`. Puras. |
| `src/lib/equipo/filtros-datos.ts` (nuevo) | `datosDeFiltros` (una tanda de consultas para todas), `evaluarAlumnas`, `cuentasFiltros`. |
| `src/lib/equipo/alumnas.ts`, `ficha.ts` (cambian) | Leen los filtros y la seña de `filtros-datos.ts`. |
| `src/lib/equipo/inicio/fechas.ts` (nuevo) | Días y meses en palabras y la fecha larga. Puras. El momento del día es `greetingFor` (`src/lib/greeting.ts`), que ya existe. |
| `src/lib/equipo/inicio/textos.ts` (nuevo) | Frases y cuentas puras que usan las vistas de cliente: `plural` (tarea 3), `seguimientoDe` y `textoDe` (tarea 6), `fraseSemana` y `tituloSemana` (tarea 8). Sin lecturas. |
| `src/lib/equipo/inicio/enlaces.ts` (nuevo) | A dónde lleva una clase, un día y un filtro. Puras. |
| `src/lib/equipo/avisos-coach.ts` (nuevo) | `avisosDe` (pura) y `avisarCoach`. |
| `src/lib/booking/class-cancel.ts`, `class-move.ts` (cambian) | Llaman a `avisarCoach` dentro de su transacción. |
| `src/lib/equipo/entrega.ts` (cambia) | `Entrega` suma `avisoId`, `avisoAt` y `leido`. |
| `src/lib/audit.ts` (cambia) | `listRecentAudit` devuelve también `entity` y `entityId`. |
| `src/lib/equipo/inicio/saludo.ts` | Foto y saludo (5.1). |
| `src/lib/equipo/inicio/te-esperan.ts` | Las tarjetas de «Te esperan» y su orden (5.2), con `noSeHanEnterado`. |
| `src/lib/equipo/inicio/celebrar.ts` | Para celebrar hoy (5.4). |
| `src/lib/equipo/inicio/numeros.ts` | Para seguimiento y los números (5.6 y 5.7). |
| `src/lib/equipo/inicio/ultimo.ts` | Lo último (5.8). |
| `src/lib/activity.ts` (cambia) | Recibe `activityText` y `timeLabel` de `src/app/panel/inicio/actividad-texto.ts` (tarea 7), que se borra en la tarea 16. |
| `src/lib/equipo/inicio/semana.ts` | La semana de la coach (5.9): lunes a domingo, una sola consulta. |
| `src/lib/equipo/inicio/hoy.ts` (nuevo, tarea 3) | Las lecturas que comparten varias piezas en una misma petición (`unaVez`, con `cache` de React): `clasesDeHoy`, y los números desde la página (tarea 10). |
| `src/lib/equipo/inicio/no-se-entero.ts` | La hoja «no se ha enterado», «Ya se enteró» y «Ya lo vi» (sección 6). |
| `src/app/panel/inicio/actions.ts` (nuevo) | `yaSeEnteroAction`, `enteradaAction`, `noSeEnteroAction`, `inicioSeccionAction`. |
| `src/app/panel/page.tsx` (cambia) | El Inicio nuevo. |
| `src/app/panel/inicio/*.tsx` (nuevos) | Cada pieza y cada hoja. Los de producción que se van se borran en la tarea 16. |
| `tests/equipo-*.test.ts`, `tests/inicio-*.test.ts`, `tests/pg/inicio.pg.test.ts`, `tests/e2e/inicio.spec.ts`, `tests/e2e/capturas-inicio.spec.ts` | Sus pruebas. |

**Un contrato con el plan de Hoy y Clases** (aprobado por el usuario el 2026-12-07; está en la spec parte 1, sección de Clases): el Inicio lleva a una clase con `/panel/clases?dia=<YYYY-MM-DD>&clase=<id>` y a un día con `/panel/clases?dia=<YYYY-MM-DD>`, desde una sola función (`hrefDeClase`, `hrefDelDia`, tarea 2). Clases abre esa clase si la ve; si no, solo el día; con una fecha inválida, hoy. **No se cambia después:** los avisos de la campana guardan esa dirección en `notification.href` desde la tarea 2, y cambiarla pediría migrar datos. El plan de Hoy y Clases la prueba.

---

### Tarea 1: Los filtros (se une antes)

Spec, sección 4. **Al pasar su revisión se pide al usuario el OK para unirla a `reservas-2`**, para que el plan de Alumnas construya el botón de filtros encima.

**Files:**
- Modify: `src/lib/booking/rules.ts` (después de `saludDiasAtras`)
- Modify: `src/lib/equipo/senas.ts` (completo)
- Create: `src/lib/equipo/filtros-datos.ts`
- Modify: `src/lib/equipo/alumnas.ts:36-90`, `src/lib/equipo/ficha.ts` (la llamada a `senaDe`)
- Test: `tests/equipo-senas.test.ts` (se reescribe), `tests/equipo-filtros.test.ts` (nuevo), `tests/equipo-alumnas.test.ts`, `tests/booking-rules.test.ts` y `tests/equipo-ficha.test.ts` (ajuste)

- [ ] **Paso 1: Las dos reglas.** En `src/lib/booking/rules.ts`, después de `saludDiasAtras`:

```ts
  /** «Sin venir» en Alumnas y en el Inicio: días sin clase (spec del panel, parte 2, sección 4). */
  sinVenirDias: int(7, 180, 30),
  /** «Nuevas» y «Solo su muestra» en Alumnas y en el Inicio: días que una alumna cuenta como nueva (parte 2, sección 4). */
  nuevaDias: int(1, 90, 30),
```

Lo ya guardado sin estos campos los toma con su `.default()` (comentario de `bookingRulesSchema`); por eso no hay migración.

En la misma pasada, sumar `sinVenirDias: 30, nuevaDias: 30` al objeto que compara `tests/booking-rules.test.ts:10` con `toEqual` (espera exactamente los campos de hoy y se rompería con los dos nuevos).

- [ ] **Paso 2: La prueba de las reglas.** En `tests/equipo-senas.test.ts`, al principio de un `describe('las reglas nuevas')`:

```ts
import { DEFAULT_BOOKING_RULES, bookingRulesSchema } from '@/lib/booking/rules';

describe('las reglas nuevas', () => {
  it('arrancan en 30 y respetan sus límites', () => {
    expect(DEFAULT_BOOKING_RULES).toMatchObject({ sinVenirDias: 30, nuevaDias: 30, venceAvisoDias: 5 });
    expect(bookingRulesSchema.safeParse({ sinVenirDias: 6 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ sinVenirDias: 181 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ nuevaDias: 0 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ nuevaDias: 91 }).success).toBe(false);
  });
});
```

- [ ] **Paso 3: Las pruebas puras de los filtros.** Reescribir el resto de `tests/equipo-senas.test.ts` (las pruebas de la 1c pasan a la forma nueva; ningún caso de antes se pierde: si uno ya no aplica, se dice en el commit por qué):

```ts
import { describe, expect, it } from 'vitest';
import type { PackageView } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { filtroDe, filtrosDe, senaDe, type DatosAlumna } from '@/lib/equipo/senas';

const HOY = '2026-12-07';
const R = DEFAULT_BOOKING_RULES;
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-20', balance: 5, pauses: [], followsId: null, validityDays: 30, ...o });
const d = (o: Partial<DatosAlumna>): DatosAlumna => ({ pkgs: [p({})], altaDia: '2026-01-10', ultimaClase: '2026-12-05', reservaPorVenir: false, muestraTomada: null, otroPaquete: true, ...o });

describe('los siete filtros', () => {
  it('sin clases: nunca compró o se le acabó; entra también quien nunca compró', () => {
    expect(filtrosDe(d({ pkgs: [] }), HOY, R)).toContain('sin_clases');
    expect(filtrosDe(d({ pkgs: [p({ balance: 0 })] }), HOY, R)).toContain('sin_clases');
    expect(filtrosDe(d({}), HOY, R)).not.toContain('sin_clases');
  });

  it('vencen pronto: con los días del aviso; quien ya tiene su siguiente paquete no sale', () => {
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-12' })] }), HOY, R)).toContain('vencen_pronto'); // 5 días
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-13' })] }), HOY, R)).not.toContain('vencen_pronto'); // 6
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-13' })] }), HOY, { ...R, venceAvisoDias: 6 })).toContain('vencen_pronto');
    const conSiguiente = [p({ expiresOn: '2026-12-09' }), p({ id: 'b', startsOn: '2026-12-10', expiresOn: '2027-01-09', followsId: 'a' })];
    expect(filtrosDe(d({ pkgs: conSiguiente }), HOY, R)).not.toContain('vencen_pronto');
  });

  it('sin venir: desde su última clase, el inicio del paquete o el fin de su pausa, lo más reciente', () => {
    const viejo = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01' })], ultimaClase: '2026-11-07' }); // 30 días
    expect(filtrosDe(viejo, HOY, R)).toContain('sin_venir');
    expect(filtrosDe({ ...viejo, ultimaClase: '2026-11-08' }, HOY, R)).not.toContain('sin_venir'); // 29
    expect(filtrosDe({ ...viejo, ultimaClase: null }, HOY, R)).toContain('sin_venir'); // cuenta desde el 1 de octubre
    const empezoHace10 = d({ pkgs: [p({ startsOn: '2026-11-27', expiresOn: '2027-01-01' })], ultimaClase: '2026-10-01' });
    expect(filtrosDe(empezoHace10, HOY, R)).not.toContain('sin_venir');
    const pausa = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01', pauses: [{ from: '2026-11-10', to: '2026-11-25' }] })], ultimaClase: '2026-11-01' });
    expect(filtrosDe(pausa, HOY, R)).not.toContain('sin_venir'); // 12 días desde el fin de la pausa
  });

  it('sin venir: no con reserva por venir, ni en pausa hoy, ni sin clases, ni si su paquete no ha empezado', () => {
    const base = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01' })], ultimaClase: '2026-10-02' });
    expect(filtrosDe({ ...base, reservaPorVenir: true }, HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(d({ ...base, pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01', pauses: [{ from: '2026-12-01', to: '2026-12-10' }] })] }), HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(d({ ...base, pkgs: [p({ startsOn: '2026-10-01', balance: 0 })] }), HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(d({ ...base, pkgs: [p({ startsOn: '2026-12-10', expiresOn: '2027-01-09' })] }), HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(base, HOY, { ...R, sinVenirDias: 90 })).not.toContain('sin_venir');
  });

  it('solo su muestra: muestra tomada hace nuevaDias o menos y ningún otro paquete', () => {
    const muestra = d({ pkgs: [p({ classes: 1, balance: 0 })], muestraTomada: '2026-11-20', otroPaquete: false });
    expect(filtrosDe(muestra, HOY, R)).toEqual(expect.arrayContaining(['solo_muestra', 'sin_clases']));
    expect(filtrosDe({ ...muestra, otroPaquete: true }, HOY, R)).not.toContain('solo_muestra');
    expect(filtrosDe({ ...muestra, muestraTomada: '2026-11-06' }, HOY, R)).not.toContain('solo_muestra'); // 31 días
    expect(filtrosDe({ ...muestra, muestraTomada: null }, HOY, R)).not.toContain('solo_muestra');
  });

  it('en pausa y nuevas', () => {
    expect(filtrosDe(d({ pkgs: [p({ pauses: [{ from: '2026-12-01', to: '2026-12-10' }] })] }), HOY, R)).toContain('en_pausa');
    expect(filtrosDe(d({ altaDia: '2026-11-07' }), HOY, R)).toContain('nuevas'); // 30 días
    expect(filtrosDe(d({ altaDia: '2026-11-06' }), HOY, R)).not.toContain('nuevas');
    expect(filtrosDe(d({ altaDia: '2026-11-06' }), HOY, { ...R, nuevaDias: 31 })).toContain('nuevas');
  });
});

describe('la seña, una por alumna', () => {
  it('en el orden Solo su muestra, Sin clases, Vencen pronto, Sin venir, En pausa, Nuevas', () => {
    expect(senaDe(d({ pkgs: [p({ classes: 1, balance: 0 })], muestraTomada: '2026-12-01', otroPaquete: false, altaDia: HOY }), HOY, R)).toEqual({ tipo: 'solo_muestra' });
    expect(senaDe(d({ pkgs: [], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-09' })], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'vence', dias: 2 });
    expect(senaDe(d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01' })], ultimaClase: '2026-11-01', altaDia: HOY }), HOY, R)).toEqual({ tipo: 'sin_venir', dias: 36 });
    expect(senaDe(d({ pkgs: [p({ pauses: [{ from: '2026-12-01', to: '2026-12-10' }] })], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'en_pausa' });
    expect(senaDe(d({ altaDia: HOY }), HOY, R)).toEqual({ tipo: 'nueva' });
    expect(senaDe(d({}), HOY, R)).toBeNull();
  });
});

describe('entrar ya filtrada', () => {
  it('una clave que no existe abre «Todas»', () => {
    expect(filtroDe('sin_venir')).toBe('sin_venir');
    expect(filtroDe('cualquiera')).toBe('todas');
    expect(filtroDe(undefined)).toBe('todas');
  });
});
```

- [ ] **Paso 4: Correr y ver que falla.** `P test tests/equipo-senas.test.ts` → FALLA (`sinVenirDias` no existe; `DatosAlumna`, `filtroDe` no se exportan).

- [ ] **Paso 5: `senas.ts` completo.** Reemplazar `src/lib/equipo/senas.ts`:

```ts
import { saldoResumen } from '@/lib/alumna/saldo';
import type { PackageView } from '@/lib/booking/decide';
import type { BookingRules } from '@/lib/booking/rules';
import { addDays, daysBetween } from '@/lib/booking/time';

/*
 * Los siete filtros de Alumnas y la seña de cada alumna, con una sola definición que usan la lista, su botón, «Para
 * seguimiento» y los números del Inicio (spec del panel, parte 2, sección 4). Funciones puras: `hoy` y los días son de
 * Cancún ('YYYY-MM-DD'); los datos de cada alumna los trae `datosDeFiltros` (filtros-datos.ts) en una sola tanda.
 */

export const FILTROS = ['todas', 'sin_clases', 'vencen_pronto', 'sin_venir', 'solo_muestra', 'en_pausa', 'nuevas'] as const;
export type Filtro = (typeof FILTROS)[number];
export type FiltroReal = Exclude<Filtro, 'todas'>;
export type Sena =
  | { tipo: 'solo_muestra' }
  | { tipo: 'sin_clases' }
  | { tipo: 'vence'; dias: number }
  | { tipo: 'sin_venir'; dias: number }
  | { tipo: 'en_pausa' }
  | { tipo: 'nueva' };

/** Los días de cada filtro salen de las reglas: `venceAvisoDias` (Vencen pronto), `sinVenirDias`, `nuevaDias` (Nuevas y Solo su muestra). */
export type ReglasFiltros = Pick<BookingRules, 'venceAvisoDias' | 'sinVenirDias' | 'nuevaDias'>;

/** Lo que hace falta saber de una alumna para sus filtros. */
export type DatosAlumna = {
  pkgs: PackageView[];
  /** El día de su alta (`student.createdAt` en día del estudio), la haya dado de alta ella o el equipo. */
  altaDia: string;
  /** El día de su última clase: una reserva `reservada` o `tomada` en una clase no cancelada que ya empezó. */
  ultimaClase: string | null;
  /** Tiene una reserva `reservada` en una clase no cancelada que todavía no empieza (la lista de espera no cuenta). */
  reservaPorVenir: boolean;
  /** El día de su clase muestra tomada más reciente, o null. */
  muestraTomada: string | null;
  /** Tiene algún paquete que no es de muestra (vendido o de cortesía, vigente o no). */
  otroPaquete: boolean;
};

/** El orden de las señas: la primera que le toque. «Solo su muestra» antes que «Sin clases» (spec, sección 4). */
const ORDEN_SENAS: FiltroReal[] = ['solo_muestra', 'sin_clases', 'vencen_pronto', 'sin_venir', 'en_pausa', 'nuevas'];

/** `/panel/alumnas?filtro=<clave>`: una clave que no existe abre «Todas». */
export function filtroDe(valor: string | null | undefined): Filtro {
  return (FILTROS as readonly string[]).includes(valor ?? '') ? (valor as Filtro) : 'todas';
}

const sirve = (p: PackageView) => p.classes === null || p.balance > 0;

/** El último día en que todavía tiene algo que tomar: el vencimiento más lejano de lo que le sirve, empiece hoy o después. */
export function ultimoDia(pkgs: PackageView[], hoy: string): string | null {
  const sirven = pkgs.filter((p) => p.expiresOn >= hoy && sirve(p));
  return sirven.length === 0 ? null : sirven.map((p) => p.expiresOn).sort().at(-1)!;
}

const sinClases = (pkgs: PackageView[], hoy: string) => {
  const s = saldoResumen(pkgs, hoy);
  return s.kind === 'nunca' || s.kind === 'terminado';
};
const enPausa = (pkgs: PackageView[], hoy: string) => pkgs.some((p) => p.pauses.some((x) => x.from <= hoy && hoy <= x.to));

/** El inicio del paquete que usa hoy: el menor `startsOn` que ya llegó entre los que le sirven hoy. */
function inicioDeUso(pkgs: PackageView[], hoy: string): string | null {
  const ya = pkgs.filter((p) => p.startsOn <= hoy && hoy <= p.expiresOn && sirve(p));
  return ya.length === 0 ? null : ya.map((p) => p.startsOn).sort()[0];
}

/** El último día de su última pausa aceptada que ya terminó (las de `PackageView` ya son solo las aceptadas). */
function finDeUltimaPausa(pkgs: PackageView[], hoy: string): string | null {
  return pkgs.flatMap((p) => p.pauses.map((x) => x.to)).filter((to) => to < hoy).sort().at(-1) ?? null;
}

/** Cuántos días lleva sin venir, o null si no cuenta para «Sin venir» (sin clases, en pausa, con reserva o sin empezar). */
export function diasSinVenir(d: DatosAlumna, hoy: string): number | null {
  if (sinClases(d.pkgs, hoy) || enPausa(d.pkgs, hoy) || d.reservaPorVenir) return null;
  const inicio = inicioDeUso(d.pkgs, hoy);
  if (inicio === null) return null;
  const ref = [d.ultimaClase, inicio, finDeUltimaPausa(d.pkgs, hoy)].filter((x): x is string => x !== null).sort().at(-1)!;
  return daysBetween(ref, hoy);
}

/** En qué filtros cae (además de «todas»). No se excluyen: puede estar en varios. */
export function filtrosDe(d: DatosAlumna, hoy: string, r: ReglasFiltros): FiltroReal[] {
  const out: FiltroReal[] = [];
  const sin = sinClases(d.pkgs, hoy);
  if (sin) out.push('sin_clases');
  const ultimo = ultimoDia(d.pkgs, hoy);
  if (!sin && ultimo && daysBetween(hoy, ultimo) <= r.venceAvisoDias) out.push('vencen_pronto');
  const sv = diasSinVenir(d, hoy);
  if (sv !== null && sv >= r.sinVenirDias) out.push('sin_venir');
  if (d.muestraTomada !== null && !d.otroPaquete && daysBetween(d.muestraTomada, hoy) <= r.nuevaDias) out.push('solo_muestra');
  if (enPausa(d.pkgs, hoy)) out.push('en_pausa');
  if (d.altaDia >= addDays(hoy, -r.nuevaDias)) out.push('nuevas');
  return out;
}

/** La seña de la lista y de la ficha: la primera que le toque en `ORDEN_SENAS`. */
export function senaDe(d: DatosAlumna, hoy: string, r: ReglasFiltros): Sena | null {
  const en = filtrosDe(d, hoy, r);
  const f = ORDEN_SENAS.find((x) => en.includes(x));
  switch (f) {
    case 'solo_muestra':
      return { tipo: 'solo_muestra' };
    case 'sin_clases':
      return { tipo: 'sin_clases' };
    case 'vencen_pronto':
      return { tipo: 'vence', dias: daysBetween(hoy, ultimoDia(d.pkgs, hoy)!) };
    case 'sin_venir':
      return { tipo: 'sin_venir', dias: diasSinVenir(d, hoy)! };
    case 'en_pausa':
      return { tipo: 'en_pausa' };
    case 'nuevas':
      return { tipo: 'nueva' };
    default:
      return null;
  }
}

/** Cuántas hay en cada filtro. «Todas» no es la suma: una alumna puede estar en varios. */
export function contarFiltros(filtros: FiltroReal[][]): Record<Filtro, number> {
  const c = Object.fromEntries(FILTROS.map((f) => [f, 0])) as Record<Filtro, number>;
  for (const en of filtros) {
    c.todas++;
    for (const f of en) c[f]++;
  }
  return c;
}
```

**Antes de seguir:** revisar en `src/lib/booking/decide.ts` qué `startsOn` tiene un paquete que estuvo en fila (`followsId`): si guarda su inicio real al empezar, `inicioDeUso` ya cumple «o su inicio real si estuvo en fila»; si guarda otro, se ajusta `inicioDeUso` y se suma un caso a la prueba.

- [ ] **Paso 6: Correr.** `P test tests/equipo-senas.test.ts` → PASA.

- [ ] **Paso 7: La prueba con base.** Crear `tests/equipo-filtros.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, setting, student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { cuentasFiltros, datosDeFiltros } from '@/lib/equipo/filtros-datos';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-12-07', '12:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

/** Una alumna que tomó una clase ese día con un paquete de ese tipo (dado ese mismo día). */
async function conClaseTomada(nombre: string, typeKey: string, dia: string) {
  const id = await makeStudent(db, nombre);
  await db.update(student).set({ createdAt: at(dia, '07:00') }).where(eq(student.id, id));
  await grantPackage(db, SISTEMA, { studentId: id, typeKey }, at(dia, '07:00'));
  const cls = await makeClass(db, studio, dia, '08:00');
  const r = await book(db, alumna(id), { studentId: id, classId: cls }, at(dia, '07:30'));
  await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, r.bookingId));
  return id;
}

describe('los datos de los filtros, en una sola tanda', () => {
  it('última clase, reserva por venir, muestra tomada y otro paquete', async () => {
    const muestra = await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    const vieja = await conClaseTomada('Vieja', '12', '2026-11-01');
    const conReserva = await makeStudent(db, 'Con reserva');
    await grantPackage(db, SISTEMA, { studentId: conReserva, typeKey: '12' }, NOW);
    const manana = await makeClass(db, studio, '2026-12-08', '08:00');
    await book(db, alumna(conReserva), { studentId: conReserva, classId: manana }, NOW);
    const ids = [muestra, vieja, conReserva];
    const rows = await db.select({ id: student.id, createdAt: student.createdAt }).from(student);
    const datos = await datosDeFiltros(db, rows.filter((r) => ids.includes(r.id)), NOW);
    expect(datos.get(muestra)).toMatchObject({ ultimaClase: '2026-11-20', muestraTomada: '2026-11-20', otroPaquete: false, reservaPorVenir: false });
    expect(datos.get(vieja)).toMatchObject({ ultimaClase: '2026-11-01', muestraTomada: null, otroPaquete: true });
    expect(datos.get(conReserva)).toMatchObject({ ultimaClase: null, reservaPorVenir: true, otroPaquete: true });
  });

  it('una clase cancelada no es su última clase ni su reserva por venir', async () => {
    const id = await conClaseTomada('Cancelada', '12', '2026-11-30');
    await db.execute(`update class_session set status = 'cancelada'`);
    const [row] = await db.select({ id: student.id, createdAt: student.createdAt }).from(student).where(eq(student.id, id));
    expect((await datosDeFiltros(db, [row], NOW)).get(id)).toMatchObject({ ultimaClase: null, reservaPorVenir: false });
  });
});

describe('la cuenta por filtro', () => {
  it('cuenta igual que la lista sin búsqueda, y usa los días de las reglas', async () => {
    await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    await conClaseTomada('Vieja', '12', '2026-11-01');
    const e = await makeEquipo(db, 'duena');
    const cuentas = await cuentasFiltros(db, e, NOW);
    expect(cuentas).toEqual((await listaAlumnas(db, e, { filtro: 'todas', q: '' }, NOW)).cuentas);
    // «Muestra» se dio de alta el 20 de noviembre, a 17 días: con nuevaDias 30 ya cuenta como nueva.
    expect(cuentas).toMatchObject({ todas: 2, solo_muestra: 1, sin_venir: 0, nuevas: 1 });
    // «Vieja» tomó su clase el 1 de noviembre con un paquete de 30 días que vence el 1 de diciembre: ya no le sirve.
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, nuevaDias: 90 } }).onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, nuevaDias: 90 } } });
    expect(await cuentasFiltros(db, e, NOW)).toMatchObject({ nuevas: 2 });
  });

  it('pide «Ver las alumnas»', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(cuentasFiltros(db, coach, NOW)).rejects.toThrow();
  });

  it('la lista filtra por los filtros nuevos', async () => {
    const muestra = await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    const e = await makeEquipo(db, 'duena');
    const r = await listaAlumnas(db, e, { filtro: 'solo_muestra', q: '' }, NOW);
    expect(r.alumnas.map((a) => a.id)).toEqual([muestra]);
    expect(r.alumnas[0].sena).toEqual({ tipo: 'solo_muestra' });
  });
});
```

Si `db.execute` con texto no compila con el tipo de `Db`, usar `db.update(classSession).set({ status: 'cancelada' })`. `makeEquipo(db, 'duena')` trae `alumnas.ver` por su plantilla (1c); si no, pasar `{ permissions: [...] }`.

- [ ] **Paso 8: Correr y ver que falla.** `P test tests/equipo-filtros.test.ts` → FALLA (`filtros-datos` no existe).

- [ ] **Paso 9: `filtros-datos.ts`.** Crear `src/lib/equipo/filtros-datos.ts`:

```ts
import { and, asc, eq, gt, inArray, isNull, lte, max, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, packageType, student, studentPackage } from '@/db/schema';
import { loadPackagesMany } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { contarFiltros, filtrosDe, senaDe, type DatosAlumna, type Filtro, type FiltroReal, type Sena } from './senas';

type Base = { id: string; createdAt: Date };

/**
 * Lo que necesitan los filtros, para todas las alumnas dadas a la vez: sus paquetes y cuatro consultas agrupadas (última
 * clase, reserva por venir, muestra tomada y otro paquete). Nunca una consulta por alumna (spec, sección 4).
 */
export async function datosDeFiltros(db: DbOrTx, alumnas: Base[], now: Date): Promise<Map<string, DatosAlumna>> {
  const ids = alumnas.map((a) => a.id);
  if (ids.length === 0) return new Map();
  const enPie = and(inArray(booking.studentId, ids), eq(classSession.status, 'programada'));
  const paquetes = await loadPackagesMany(db, ids);
  const ultimas = await db
    .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(enPie, inArray(booking.status, ['reservada', 'tomada']), lte(classSession.startsAt, now)))
    .groupBy(booking.studentId);
  const porVenir = await db
    .selectDistinct({ studentId: booking.studentId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(enPie, eq(booking.status, 'reservada'), gt(classSession.startsAt, now)));
  const muestras = await db
    .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(inArray(booking.studentId, ids), eq(booking.status, 'tomada'), eq(packageType.isTrial, true)))
    .groupBy(booking.studentId);
  // Un paquete sin tipo (de cortesía, si los hay así) cuenta como «otro paquete».
  const otros = await db
    .selectDistinct({ studentId: studentPackage.studentId })
    .from(studentPackage)
    .leftJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(inArray(studentPackage.studentId, ids), or(isNull(packageType.id), eq(packageType.isTrial, false))));
  const ultima = new Map(ultimas.map((u) => [u.studentId, u.dia]));
  const venir = new Set(porVenir.map((v) => v.studentId));
  const muestra = new Map(muestras.map((m) => [m.studentId, m.dia]));
  const otro = new Set(otros.map((o) => o.studentId));
  return new Map(
    alumnas.map((a) => [
      a.id,
      {
        pkgs: paquetes.get(a.id) ?? [],
        altaDia: studioDate(a.createdAt),
        ultimaClase: ultima.get(a.id) ?? null,
        reservaPorVenir: venir.has(a.id),
        muestraTomada: muestra.get(a.id) ?? null,
        otroPaquete: otro.has(a.id),
      },
    ]),
  );
}

export type Evaluada = { id: string; datos: DatosAlumna; filtros: FiltroReal[]; sena: Sena | null };

/** Filtros y seña de cada alumna dada, con las reglas vigentes. */
export async function evaluarAlumnas(db: DbOrTx, alumnas: Base[], now: Date): Promise<Map<string, Evaluada>> {
  const hoy = studioDate(now);
  const reglas = await getBookingRules(db);
  const datos = await datosDeFiltros(db, alumnas, now);
  return new Map(
    alumnas.map((a) => {
      const d = datos.get(a.id)!;
      return [a.id, { id: a.id, datos: d, filtros: filtrosDe(d, hoy, reglas), sena: senaDe(d, hoy, reglas) }];
    }),
  );
}

/** Las activas: la misma base que la lista de Alumnas (lo que ella deja fuera queda fuera en todo). */
export async function alumnasActivas(db: DbOrTx) {
  return db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone, image: student.image, createdAt: student.createdAt })
    .from(student)
    .where(eq(student.active, true))
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id));
}

/** Cuántas hay en cada filtro, sin traer la lista (para el Inicio). Con «Ver las alumnas». */
export async function cuentasFiltros(db: DbOrTx, e: Equipo, now: Date): Promise<Record<Filtro, number>> {
  puede(e, 'alumnas.ver');
  const todas = await alumnasActivas(db);
  const ev = await evaluarAlumnas(db, todas, now);
  return contarFiltros([...ev.values()].map((x) => x.filtros));
}
```

Si `max(classSession.localDate)` no da `string | null` por su tipo, convertir con `String(...)` donde se arma el mapa y anotarlo.

- [ ] **Paso 10: La lista y la ficha.** En `src/lib/equipo/alumnas.ts`: quitar la consulta de alumnas (pasa a `alumnasActivas`), la de `loadPackagesMany` y el cálculo de filtros; usar `evaluarAlumnas`. El cuerpo de `listaAlumnas` queda:

```ts
export async function listaAlumnas(db: DbOrTx, e: Equipo, input: { filtro: Filtro; q: string }, now: Date) {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const todas = await alumnasActivas(db);
  const t = planoJs(input.q.trim());
  const digitos = digitosDeTelefono(input.q);
  const halladas =
    t.length < 2 && digitos.length < 3
      ? todas
      : todas.filter(
          (s) =>
            (t.length >= 2 && planoJs(`${s.name} ${s.lastName} ${s.email}`).includes(t)) ||
            (digitos.length >= 3 && (s.phone ?? '').replace(/\D/g, '').includes(digitos)),
        );
  const ids = halladas.map((s) => s.id);
  const evaluadas = await evaluarAlumnas(db, halladas, now);
  const proximas = /* la misma consulta de antes (selectDistinctOn …), sin cambios */;
  const proxima = new Map(proximas.map((p) => [p.studentId, { classId: p.classId, localDate: p.localDate, time: studioTime(p.startsAt) }]));
  const cuentas = contarFiltros([...evaluadas.values()].map((x) => x.filtros));
  const alumnas: RenglonAlumna[] = [];
  for (const s of halladas) {
    const ev = evaluadas.get(s.id)!;
    if (input.filtro !== 'todas' && !ev.filtros.includes(input.filtro)) continue;
    const saldo = saldoResumen(ev.datos.pkgs, hoy);
    alumnas.push({
      id: s.id, name: s.name, lastName: s.lastName, phone: s.phone, image: s.image,
      sena: ev.sena,
      quedan: saldo.kind === 'ilimitado' ? 'ilimitado' : saldo.kind === 'clases' ? saldo.quedan : 0,
      de: saldo.kind === 'clases' ? saldo.de : null,
      vence: ultimoDia(ev.datos.pkgs, hoy),
      proxima: proxima.get(s.id) ?? null,
    });
  }
  return { cuentas, alumnas };
}
```

(«la misma consulta de antes» es el bloque `const proximas = ids.length === 0 ? [] : await db.selectDistinctOn(...)` de las líneas 56-64 actuales, copiado sin cambios.) Ajustar los `import` (quitar `loadPackagesMany`, `filtrosDe`, `senaDe`, `student`; sumar `alumnasActivas`, `evaluarAlumnas`, `contarFiltros`). Actualizar el comentario de la función: «seis consultas: alumnas, paquetes, cuatro de los filtros y próximas clases».

En `src/lib/equipo/ficha.ts`, la llamada `senaDe(pkgs, hoy, studioDate(s.createdAt))` pasa a:

```ts
sena: (await evaluarAlumnas(db, [{ id: s.id, createdAt: s.createdAt }], now)).get(s.id)!.sena,
```

(con `now` el de la ficha; si la ficha no lo recibe con ese nombre, usar el que tenga y anotarlo).

`src/app/panel/alumnas/actions.ts` no cambia: su `z.enum(FILTROS)` ya toma los siete.

- [ ] **Paso 11: Correr.** `P test tests/equipo-senas.test.ts tests/equipo-filtros.test.ts tests/equipo-alumnas.test.ts tests/equipo-acciones-alumnas.test.ts tests/booking-rules.test.ts tests/equipo-ficha.test.ts` → PASAN. Si una prueba de `equipo-alumnas` contaba cinco cuentas, se ajusta a siete. Si una de `equipo-ficha` esperaba otra seña (ahora puede salir `sin_venir` o `solo_muestra`), se ajusta a la regla de la sección 4 y se dice en el commit. `P exec tsc --noEmit` y `P lint` limpios.

- [ ] **Paso 12: Postgres real.** Sumar a `tests/pg/` (en el archivo de Alumnas de la 1c, o uno nuevo `tests/pg/filtros.pg.test.ts` con el encabezado de `tests/pg/booking.pg.test.ts`) un caso: con 3 alumnas como las del paso 7, `cuentasFiltros` da lo mismo que en PGlite (`max` sobre `date` y `selectDistinct` se comportan igual). `P test:pg` → PASA.

- [ ] **Paso 13: Commit.**

```bash
git add src/lib/booking/rules.ts src/lib/equipo/senas.ts src/lib/equipo/filtros-datos.ts src/lib/equipo/alumnas.ts src/lib/equipo/ficha.ts tests/equipo-senas.test.ts tests/equipo-filtros.test.ts tests/equipo-alumnas.test.ts tests/booking-rules.test.ts tests/equipo-ficha.test.ts tests/pg
git commit -m "Panel: los siete filtros de Alumnas con una sola definición (Sin venir y Solo su muestra, días desde las reglas, orden de las señas y la cuenta por filtro)"
```

- [ ] **Paso 14: Revisión y unión.** Revisión en agente aparte (Opus, high) contra la sección 4 de la spec. Corregido lo que salga, **pedir al usuario el OK para unir la tarea 1 a `reservas-2`** y, con el OK, unir (`git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas merge --no-ff reservas-panel-inicio`, desde la carpeta donde esté `reservas-2`, sin cambiar de rama en la carpeta de otra sesión). Avisar al usuario que el plan de Alumnas ya puede construir el botón de filtros.

---

### Tarea 2: Avisarle a la coach

Spec, sección 7. Es la única tarea que toca código de Clases; no cambia lo que ve la alumna.

**Files:**
- Create: `src/lib/equipo/inicio/fechas.ts`, `src/lib/equipo/inicio/enlaces.ts`, `src/lib/equipo/avisos-coach.ts`
- Modify: `src/lib/booking/class-cancel.ts` (`cancelClassInTx`, antes de su `return`), `src/lib/booking/class-move.ts` (`moveClass`, `changeClassCoach`)
- Test: `tests/inicio-fechas.test.ts`, `tests/equipo-avisos-coach.test.ts`

- [ ] **Paso 1: Pruebas de fechas y enlaces.** Crear `tests/inicio-fechas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { diaConNumero, fechaLarga } from '@/lib/equipo/inicio/fechas';
import { hrefDeClase, hrefDeFiltro, hrefDelDia } from '@/lib/equipo/inicio/enlaces';

describe('fechas del Inicio', () => {
  it('el día con su número y la fecha larga', () => {
    expect(diaConNumero('2026-12-10')).toBe('jueves 10');
    expect(fechaLarga('2026-12-09')).toBe('miércoles 9 de diciembre');
  });
});

describe('a dónde lleva', () => {
  it('una clase, un día y un filtro', () => {
    expect(hrefDeClase({ id: 'c1', localDate: '2026-12-10' })).toBe('/panel/clases?dia=2026-12-10&clase=c1');
    expect(hrefDelDia('2026-12-10')).toBe('/panel/clases?dia=2026-12-10');
    expect(hrefDeFiltro('vencen_pronto')).toBe('/panel/alumnas?filtro=vencen_pronto');
  });
});
```

- [ ] **Paso 2: Correr y ver que falla.** `P test tests/inicio-fechas.test.ts` → FALLA (no existen).

- [ ] **Paso 3: `fechas.ts` y `enlaces.ts`.**

```ts
// src/lib/equipo/inicio/fechas.ts
import { weekdayOf } from '@/lib/booking/time';

/** `weekdayOf` cuenta desde el lunes (0). */
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** '2026-12-10' → 'jueves 10'. */
export const diaConNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8, 10))}`;

/** '2026-12-09' → 'miércoles 9 de diciembre'. */
export const fechaLarga = (date: string) => `${diaConNumero(date)} de ${MESES[Number(date.slice(5, 7)) - 1]}`;

// El saludo según la hora del estudio (hasta las 12, hasta las 19 y después) ya existe: `greetingFor(now)` en
// `src/lib/greeting.ts`, con su prueba en `tests/greeting.test.ts`. No se repite aquí.
```

```ts
// src/lib/equipo/inicio/enlaces.ts
import type { Filtro } from '../senas';

/*
 * A dónde lleva el Inicio. Contrato con Clases (spec parte 1, 6.2): no se cambia; estas direcciones se guardan en
 * `notification.href` (avisos de la coach), y cambiarlas pediría migrar datos.
 */
export const hrefDelDia = (localDate: string) => `/panel/clases?dia=${localDate}`;
export const hrefDeClase = (c: { id: string; localDate: string }) => `${hrefDelDia(c.localDate)}&clase=${c.id}`;
export const hrefDeFiltro = (f: Filtro) => `/panel/alumnas?filtro=${f}`;
```

- [ ] **Paso 4: Correr.** `P test tests/inicio-fechas.test.ts` → PASA.

- [ ] **Paso 5: Prueba de los avisos a la coach.** Crear `tests/equipo-avisos-coach.test.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { notification, teamMember } from '@/db/schema';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { avisosDe } from '@/lib/equipo/avisos-coach';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-12-09', '07:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});
const avisosDeLaCoach = async (userId: string) =>
  db.select({ message: notification.message, href: notification.href, refId: notification.refId }).from(notification).where(eq(notification.userId, userId));

describe('las frases', () => {
  const cls = { id: 'c1', localDate: '2026-12-10', startsAt: at('2026-12-10', '09:00'), coachId: 'x' };
  it('cancelar, mover, cambiar la coach, abrir y volver a abrir', () => {
    expect(avisosDe({ tipo: 'cancelada', cls })).toEqual([{ para: 'actual', message: 'Se canceló tu clase de las 9:00 AM del jueves 10.', href: '/panel/clases?dia=2026-12-10&clase=c1' }]);
    expect(avisosDe({ tipo: 'movida', cls: { ...cls, startsAt: at('2026-12-10', '10:00') }, antes: cls.startsAt })[0].message).toBe('Tu clase de las 9:00 AM del jueves 10 pasó a las 10:00 AM.');
    expect(avisosDe({ tipo: 'coach', cls, coachAntes: 'y', nombreNueva: 'Ross' })).toEqual([
      { para: 'antes', message: 'Ya no das la clase de las 9:00 AM del jueves 10: la da Ross.', href: '/panel/clases?dia=2026-12-10' },
      { para: 'actual', message: 'Te toca la clase de las 9:00 AM del jueves 10.', href: '/panel/clases?dia=2026-12-10&clase=c1' },
    ]);
    expect(avisosDe({ tipo: 'abierta', cls })[0].message).toBe('Te toca una clase nueva: el jueves 10 a las 9:00 AM.');
    expect(avisosDe({ tipo: 'reabierta', cls })[0].message).toBe('Se volvió a abrir tu clase de las 9:00 AM del jueves 10.');
  });
});

describe('a quién le llega', () => {
  it('a la coach con cuenta, en la campana, con la clase en refId', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toEqual([{ message: 'Se canceló tu clase de las 9:00 AM del jueves 10.', href: `/panel/clases?dia=2026-12-10&clase=${cls}`, refId: cls }]);
  });

  it('cerrar un día: un aviso por clase', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-10', '09:00');
    await makeClass(db, studio, '2026-12-10', '18:00');
    await closeDay(db, SISTEMA, { date: '2026-12-10' }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(2);
  });

  it('mover: le avisa; si la mueve ella misma, no', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, NOW);
    expect((await avisosDeLaCoach(coach.id)).map((x) => x.message)).toEqual(['Tu clase de las 9:00 AM del jueves 10 pasó a las 10:00 AM.']);
    await moveClass(db, { kind: 'equipo', id: coach.id }, { classId: cls, time: '11:00' }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(1);
  });

  it('cambiar la coach: a la de antes y a la nueva', async () => {
    const antes = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const nueva = await makeEquipo(db, 'coach', { coachId: ross.id });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: ross.id }, NOW);
    expect((await avisosDeLaCoach(antes.id)).map((x) => x.message)).toEqual(['Ya no das la clase de las 9:00 AM del jueves 10: la da Ross.']);
    expect((await avisosDeLaCoach(nueva.id)).map((x) => x.message)).toEqual(['Te toca la clase de las 9:00 AM del jueves 10.']);
  });

  it('una coach sin cuenta, o quitada del equipo: nadie recibe nada', async () => {
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    expect(await db.select().from(notification)).toHaveLength(0);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, studio.coachId));
    await cancelClass(db, SISTEMA, { classId: await makeClass(db, studio, '2026-12-11', '09:00') }, NOW);
    expect(await db.select().from(notification).where(and(eq(notification.userId, coach.id)))).toHaveLength(0);
  });

  it('si el cambio falla, el aviso no queda (va en la misma transacción)', async () => {
    // `alGuardar` corre al final, dentro de la transacción y después de `avisarCoach`: si lanza, se deshace todo.
    // (Una hora inválida como '25:00' no sirve: `moveClass` la rechaza antes de abrir la transacción.)
    const falla = async () => { throw new Error('falla a propósito'); };
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otra = ross.id;
    const c1 = await makeClass(db, studio, '2026-12-10', '09:00');
    await expect(cancelClass(db, SISTEMA, { classId: c1 }, NOW, falla)).rejects.toThrow('falla a propósito');
    const c2 = await makeClass(db, studio, '2026-12-11', '09:00');
    await expect(moveClass(db, SISTEMA, { classId: c2, time: '10:00' }, NOW, falla)).rejects.toThrow('falla a propósito');
    const c3 = await makeClass(db, studio, '2026-12-12', '09:00');
    await expect(changeClassCoach(db, SISTEMA, { classId: c3, coachId: otra }, NOW, falla)).rejects.toThrow('falla a propósito');
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(0);
  });
});
```

Revisar antes las firmas reales de `cancelClass`, `closeDay`, `moveClass` y `changeClassCoach` (`grep -n "^export async function" src/lib/booking/class-cancel.ts src/lib/booking/class-move.ts`) y el valor de `kind` de `teamMember` (`'instructora'`).

- [ ] **Paso 6: Correr y ver que falla.** `P test tests/equipo-avisos-coach.test.ts` → FALLA (`avisos-coach` no existe).

- [ ] **Paso 7: `avisos-coach.ts`.**

```ts
import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { teamMember, user } from '@/db/schema';
import { laHora, studioTime } from '@/lib/booking/time';
import { notifyUsers } from '@/lib/notifications/service';
import { hrefDeClase, hrefDelDia } from './inicio/enlaces';
import { diaConNumero } from './inicio/fechas';

/*
 * Avisarle a la coach cuando le cancelan, mueven o quitan una clase, o le dan una (spec del panel, parte 2, sección 7).
 * Va en la campana (`notification`, con la clase en `refId`); «Te esperan» enseña los de hoy y mañana sin leer. Se llama
 * dentro de la transacción del cambio: si el cambio no se guarda, el aviso tampoco.
 */

type Clase = { id: string; localDate: string; startsAt: Date; coachId: string };
export type CambioDeClase =
  | { tipo: 'cancelada'; cls: Clase }
  /** `cls` ya con su hora nueva; `antes`, la de antes. */
  | { tipo: 'movida'; cls: Clase; antes: Date }
  /** `cls` ya con la coach nueva; `coachAntes`, la de antes; `nombreNueva`, el nombre de la nueva. */
  | { tipo: 'coach'; cls: Clase; coachAntes: string; nombreNueva: string }
  | { tipo: 'abierta'; cls: Clase }
  | { tipo: 'reabierta'; cls: Clase };
type Aviso = { para: 'actual' | 'antes'; message: string; href: string };

const de = (d: Date) => `de ${laHora(studioTime(d))}`;

/** Las frases y a dónde llevan. Pura. «Ya no das la clase» lleva al día: esa clase ya no es suya y no la puede abrir. */
export function avisosDe(c: CambioDeClase): Aviso[] {
  const dia = diaConNumero(c.cls.localDate);
  const h = laHora(studioTime(c.cls.startsAt));
  const aLaClase = hrefDeClase(c.cls);
  switch (c.tipo) {
    case 'cancelada':
      return [{ para: 'actual', message: `Se canceló tu clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase }];
    case 'movida':
      return [{ para: 'actual', message: `Tu clase ${de(c.antes)} del ${dia} pasó a ${h}.`, href: aLaClase }];
    case 'coach':
      return [
        { para: 'antes', message: `Ya no das la clase ${de(c.cls.startsAt)} del ${dia}: la da ${c.nombreNueva}.`, href: hrefDelDia(c.cls.localDate) },
        { para: 'actual', message: `Te toca la clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase },
      ];
    case 'abierta':
      return [{ para: 'actual', message: `Te toca una clase nueva: el ${dia} a ${h}.`, href: aLaClase }];
    case 'reabierta':
      return [{ para: 'actual', message: `Se volvió a abrir tu clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase }];
  }
}

/** La cuenta activa del panel ligada a esa ficha del equipo, si sigue en el equipo. Una cuenta desactivada no recibe avisos. */
async function cuentaDe(db: DbOrTx, coachId: string): Promise<string | null> {
  const [m] = await db
    .select({ userId: teamMember.userId })
    .from(teamMember)
    .innerJoin(user, eq(user.id, teamMember.userId))
    .where(and(eq(teamMember.id, coachId), isNull(teamMember.removedAt), eq(user.active, true)));
  return m?.userId ?? null;
}

/**
 * Le avisa a la coach de la clase (y, al cambiarla, a la de antes). Sin cuenta, no se avisa a nadie; a quien hizo el
 * cambio, tampoco (lectura 8 de la spec). `quien` es el id de la cuenta que hizo el cambio, o null si fue el sistema.
 */
export async function avisarCoach(tx: DbOrTx, c: CambioDeClase, quien: string | null): Promise<void> {
  for (const a of avisosDe(c)) {
    const coachId = a.para === 'antes' && c.tipo === 'coach' ? c.coachAntes : c.cls.coachId;
    const userId = await cuentaDe(tx, coachId);
    if (!userId || userId === quien) continue;
    await notifyUsers(tx, [userId], { message: a.message, href: a.href, refId: c.cls.id, actorId: quien });
  }
}
```

- [ ] **Paso 8: Llamarla desde los servicios.** Leer antes cada función (unos 40 renglones) para ubicar el punto exacto:
  - `cancelClassInTx` (`src/lib/booking/class-cancel.ts`): justo antes de su `return { returned: … }`: `await avisarCoach(tx, { tipo: 'cancelada', cls }, actorId(actor));`. `closeDay` la llama por cada clase, así que no se toca.
  - `moveClass` (`class-move.ts`): dentro de `inBookingTx`, después del `update` de `class_session` y antes de `alGuardar`: `await avisarCoach(tx, { tipo: 'movida', cls: { ...cls, startsAt: <la hora nueva que se guardó> }, antes: cls.startsAt }, actorId(actor));`, donde `cls` es la fila leída antes del cambio. Si la función ya calcula la hora nueva en una variable (por ejemplo con `studioInstant(cls.localDate, input.time)`), se usa esa.
  - `changeClassCoach` (`class-move.ts`): dentro de `inBookingTx`, después del `update`: `await avisarCoach(tx, { tipo: 'coach', cls: { ...cls, coachId: input.coachId }, coachAntes: cls.coachId, nombreNueva: coachShortName(coach.name) }, actorId(actor));`, con el `coach` que la función ya leyó para validar la ficha (`import { coachShortName } from './coach-name'`); el aviso dice «la da Ross», no el nombre completo. Si la coach no cambió (misma ficha), la función ya lanza «Ya es su coach.» antes.
  - `import { actorId } from './core'` (si no está) y `import { avisarCoach } from '@/lib/equipo/avisos-coach'`. Si esto crea un ciclo de importación (`lib/equipo` importa de `lib/booking`), mover `avisos-coach.ts` a `src/lib/booking/avisos-coach.ts` con los mismos nombres y ajustar las pruebas.
  - `abierta` y `reabierta` no se llaman aquí: la 2b llama a `avisarCoach` desde abrir una clase y volver a abrir un día (spec, sección 7). Anotarlo en el plan de la 2b si ya existe.

- [ ] **Paso 9: Correr.** `P test tests/equipo-avisos-coach.test.ts tests/inicio-fechas.test.ts tests/booking-class-cancel.test.ts tests/equipo-clases.test.ts tests/equipo-entrega.test.ts` → PASAN. Si una prueba de antes contaba las filas de `notification`, se ajusta y se dice por qué. `P exec tsc --noEmit`, `P lint`.

- [ ] **Paso 10: Commit.**

```bash
git add src/lib/equipo/avisos-coach.ts src/lib/equipo/inicio/fechas.ts src/lib/equipo/inicio/enlaces.ts src/lib/booking/class-cancel.ts src/lib/booking/class-move.ts tests/equipo-avisos-coach.test.ts tests/inicio-fechas.test.ts
git commit -m "Panel: avisarle a la coach cuando le cancelan, mueven o cambian una clase (campana, en la misma transacción)"
```

---

### Tarea 3: Foto y saludo

Spec, 5.1. Esta tarea también deja **una sola lectura del día de hoy por petición**: el saludo, «Pasa lista», los números y las clases piden las clases de hoy, y cada lectura de `diaParaEquipo` lee además los paquetes alumna por alumna para sus marcas, que el Inicio no enseña (revisión aparte, I10).

**Files:**
- Modify: `src/lib/equipo/dia.ts` (la opción `sinMarcas`)
- Create: `src/lib/equipo/inicio/hoy.ts` (`unaVez`, `clasesDeHoy`)
- Create: `src/lib/equipo/inicio/saludo.ts`, `src/lib/equipo/inicio/textos.ts` (empieza con `plural`; ver «Lo que llega al navegador» en las reglas)
- Test: `tests/equipo-dia.test.ts` (un caso), `tests/inicio-saludo.test.ts`

- [ ] **Paso 0a: `diaParaEquipo` sin marcas.** En `src/lib/equipo/dia.ts`:
  - `type Opts = { storage?: Pick<PhotoStorage, 'url'>; /** Sin las marcas de saldo: no lee paquetes (el Inicio no las enseña). */ sinMarcas?: boolean };`
  - En `armar`, `const conMarcas = opts.sinMarcas ? [] : reservas.filter((r) => { … });` (con eso `alumnasConMarcas` queda vacío y no se leen paquetes ni `enPie`).
  - En el armado de `reserva.marcas`, la condición pasa a `!opts.sinMarcas && r.b.status === 'reservada' && !termino(c, now)`.
  - Prueba en `tests/equipo-dia.test.ts`: con una alumna reservada a la que su clase de hoy le gasta la última, `diaParaEquipo(db, e, hoy, now)` da `marcas.sinClases: true` y con `{ sinMarcas: true }` da `{ sinClases: false, venceEseDia: false }` (copiar los datos del caso que ya prueba «sin clases» en ese archivo). `P test tests/equipo-dia.test.ts` → PASA.

- [ ] **Paso 0b: Una vez por petición.** Crear `src/lib/equipo/inicio/hoy.ts`:

```ts
import { cache } from 'react';
import type { DbOrTx } from '@/db';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '../acceso';
import { diaParaEquipo, type ClaseEquipo } from '../dia';

/**
 * Lo que varias piezas del Inicio leen igual se lee una sola vez por petición. `cache` de React da el mismo `Map` en
 * toda la petición (cada pieza en su `Suspense` incluida); fuera de una petición (las pruebas) da uno nuevo cada vez,
 * así que no guarda nada. «Intentar de nuevo» es otra petición: vuelve a leer.
 */
const cajas = cache(() => new Map<string, Promise<unknown>>());

export function unaVez<T>(clave: string, leer: () => Promise<T>): Promise<T> {
  const m = cajas();
  if (!m.has(clave)) m.set(clave, leer());
  return m.get(clave) as Promise<T>;
}

/** Las clases de hoy que esta persona puede ver, sin marcas. */
export function clasesDeHoy(db: DbOrTx, e: Equipo, now: Date): Promise<ClaseEquipo[]> {
  const hoy = studioDate(now);
  return unaVez(`dia:${e.id}:${hoy}`, () => diaParaEquipo(db, e, hoy, now, { sinMarcas: true }));
}
```

Toda lectura del Inicio que pida las clases de hoy usa `clasesDeHoy(db, e, now)`, no `diaParaEquipo` (el saludo, «Pasa lista» de la tarea 4, los números de la tarea 6, las clases de la tarea 9 y de la página).

- [ ] **Paso 1: Prueba.**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { cancelClass } from '@/lib/booking/class-cancel';
import { fraseSaludo, leerSaludo, resumenDelDia } from '@/lib/equipo/inicio/saludo';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

describe('la frase', () => {
  const dia = { clases: 6, tomados: 22, cupo: 30, sigue: { time: '09:00', coach: 'Mary Tere', llena: true } };
  it('computadora, estudio y coach; celular más corta', () => {
    expect(fraseSaludo(dia, 'estudio', 'pc')).toBe('Hoy hay 6 clases y van 22 de 30 lugares. Sigue Mary Tere a las 9:00 AM, llena.');
    expect(fraseSaludo({ ...dia, clases: 2, tomados: 9, cupo: 10 }, 'coach', 'pc')).toBe('Hoy das 2 clases y van 9 de 10 lugares. Sigue la de las 9:00 AM, llena.');
    expect(fraseSaludo(dia, 'estudio', 'cel')).toBe('6 clases · van 22 de 30 lugares');
  });
  it('sin clases, después de la última y sin «llena»', () => {
    expect(fraseSaludo({ clases: 0, tomados: 0, cupo: 0, sigue: null }, 'estudio', 'pc')).toBe('Hoy no hay clases.');
    expect(fraseSaludo({ ...dia, sigue: null }, 'estudio', 'pc')).toBe('Hoy hay 6 clases y van 22 de 30 lugares.');
    expect(fraseSaludo({ ...dia, clases: 1, sigue: { ...dia.sigue, llena: false } }, 'estudio', 'pc')).toBe('Hoy hay 1 clase y van 22 de 30 lugares. Sigue Mary Tere a las 9:00 AM.');
  });
});

describe('la lectura', () => {
  let db: Db;
  let studio: Studio;
  const NOW = at('2026-12-09', '08:30');
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
  });
  it('cuenta clases y lugares de hoy sin las canceladas; «sigue» es la próxima que no ha empezado', async () => {
    const ocho = await makeClass(db, studio, '2026-12-09', '08:00');
    const nueve = await makeClass(db, studio, '2026-12-09', '09:00');
    const seis = await makeClass(db, studio, '2026-12-09', '18:00');
    await fillClass(db, nueve, at('2026-12-08', '10:00'));
    await cancelClass(db, SISTEMA, { classId: seis }, at('2026-12-08', '10:00'));
    void ocho;
    const s = await leerSaludo(db, await makeEquipo(db, 'duena'), NOW);
    expect(s).toMatchObject({ momento: 'Buenos días', fecha: 'miércoles 9 de diciembre', quien: 'estudio', dia: { clases: 2, tomados: 5, cupo: 10, sigue: { time: '09:00', llena: true } } });
  });
  it('la coach cuenta solo sus clases; sin permisos de clases, sin día', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-09', '09:00');
    expect((await leerSaludo(db, coach, NOW)).quien).toBe('coach');
    const nadie = await makeEquipo(db, 'duena', { permissions: [] });
    expect(await leerSaludo(db, nadie, NOW)).toMatchObject({ quien: 'otro', dia: null });
  });
});

it('resumenDelDia es pura', () => {
  expect(resumenDelDia([], new Date())).toEqual({ clases: 0, tomados: 0, cupo: 0, sigue: null });
});
```

`makeEquipo(db, 'duena', { permissions: [] })`: si `makeMember` toma una lista vacía como «la plantilla», usar `['estudio.ver']`.

- [ ] **Paso 2: Correr y ver que falla.** `P test tests/inicio-saludo.test.ts` → FALLA.

- [ ] **Paso 3: `textos.ts` y `saludo.ts`.** Primero `src/lib/equipo/inicio/textos.ts` (las tareas 6 y 8 le suman lo suyo):

```ts
/*
 * Frases y cuentas puras del Inicio. Sin lecturas de la base: las vistas de cliente (`vistas.ts`, «Intentar de nuevo»)
 * importan de aquí, y un archivo que lee la base arrastraría `node:fs` al navegador (segunda revisión, N1).
 */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
```

Luego `saludo.ts` (servidor: lo dibuja `saludo.tsx`, que no es de cliente):

```ts
import type { DbOrTx } from '@/db';
import { greetingFor } from '@/lib/greeting';
import { laHora, studioDate } from '@/lib/booking/time';
import type { Equipo } from '../acceso';
import type { ClaseEquipo } from '../dia';
import { fechaLarga } from './fechas';
import { clasesDeHoy } from './hoy';
import { plural } from './textos';

export type ResumenDia = { clases: number; tomados: number; cupo: number; sigue: { time: string; coach: string; llena: boolean } | null };
export type Saludo = {
  nombre: string;
  fecha: string;
  /** «Buenos días», «Buenas tardes» o «Buenas noches» (`greetingFor`). */
  momento: string;
  /** 'estudio' con «Ver todas las clases», 'coach' con solo las suyas, 'otro' sin ninguno (saludo sin frase). */
  quien: 'estudio' | 'coach' | 'otro';
  dia: ResumenDia | null;
};

/** Clases, lugares tomados (reservas en pie), cupo y la que sigue (la próxima que no ha empezado). Solo programadas. */
export function resumenDelDia(clases: ClaseEquipo[], now: Date): ResumenDia {
  const vivas = clases.filter((c) => c.status === 'programada');
  const s = vivas.filter((c) => c.startsAt > now).sort((a, b) => +a.startsAt - +b.startsAt)[0];
  return {
    clases: vivas.length,
    tomados: vivas.reduce((n, c) => n + c.ocupados, 0),
    cupo: vivas.reduce((n, c) => n + c.lugares.length, 0),
    sigue: s ? { time: s.time, coach: s.coach.short, llena: s.ocupados >= s.lugares.length } : null,
  };
}

/** La frase de la foto (5.1). Los casos sin clases, sin «Sigue…» y sin «llena» son propuesta de la spec. */
export function fraseSaludo(d: ResumenDia, quien: 'estudio' | 'coach', ancho: 'cel' | 'pc'): string {
  if (d.clases === 0) return 'Hoy no hay clases.';
  if (ancho === 'cel') return `${plural(d.clases, 'clase', 'clases')} · van ${d.tomados} de ${d.cupo} lugares`;
  const inicio = `Hoy ${quien === 'coach' ? 'das' : 'hay'} ${plural(d.clases, 'clase', 'clases')} y van ${d.tomados} de ${d.cupo} lugares.`;
  if (!d.sigue) return inicio;
  const llena = d.sigue.llena ? ', llena' : '';
  return quien === 'coach' ? `${inicio} Sigue la de ${laHora(d.sigue.time)}${llena}.` : `${inicio} Sigue ${d.sigue.coach} a ${laHora(d.sigue.time)}${llena}.`;
}

/** El saludo: todo el equipo; la coach cuenta solo sus clases. */
export async function leerSaludo(db: DbOrTx, e: Equipo, now: Date): Promise<Saludo> {
  const hoy = studioDate(now);
  const base = { nombre: e.name.trim().split(/\s+/)[0] ?? '', fecha: fechaLarga(hoy), momento: greetingFor(now) };
  const todas = e.permissions.has('clases.ver_todas');
  if (!todas && !e.permissions.has('clases.ver_propias')) return { ...base, quien: 'otro', dia: null };
  const clases = (await clasesDeHoy(db, e, now)).filter((c) => todas || c.coach.id === e.coachId);
  return { ...base, quien: todas ? 'estudio' : 'coach', dia: resumenDelDia(clases, now) };
}
```

`CoachView` trae `short` («Mary Tere», el nombre corto que dice el dibujo; `src/lib/alumna/horario.ts:23`). Confirmar que `lugares` son los reformers en uso de la clase (`grep -n "lugares" src/lib/equipo/dia.ts`); si el cupo se guarda aparte, usarlo.

- [ ] **Paso 4: Correr.** `P test tests/inicio-saludo.test.ts tests/equipo-dia.test.ts tests/greeting.test.ts` → PASAN; `tsc`, `lint`.

- [ ] **Paso 5: Commit.** `git add src/lib/equipo/dia.ts src/lib/equipo/inicio/hoy.ts src/lib/equipo/inicio/saludo.ts src/lib/equipo/inicio/textos.ts tests/equipo-dia.test.ts tests/inicio-saludo.test.ts` · `git commit -m "Inicio: la lectura del saludo (clases, lugares y la que sigue) y el día de hoy una sola vez por petición, sin marcas"`

---

### Tarea 4: Te esperan

Spec, 5.2. Seis tarjetas, cada una solo con su permiso, en un orden.

**Files:**
- Modify: `src/lib/equipo/entrega.ts` (`Entrega` suma `avisoId`, `avisoAt`, `leido`)
- Create: `src/lib/equipo/inicio/te-esperan.ts`
- Test: `tests/inicio-te-esperan.test.ts`

- [ ] **Paso 1: `Entrega` sabe qué aviso es.** En `src/lib/equipo/entrega.ts`, sumar al tipo `Entrega`:

```ts
  /** El aviso de la alumna (`student_notification.id`), para «Ya se enteró». */
  avisoId: string;
  avisoAt: Date;
  /** Ella lo abrió en su app (`readAt`). */
  leido: boolean;
```

y en el `.map` final: `({ alumna: s, estado: estadoDe(n), correo: n.emailResult, app: n.pushResult, avisoId: n.id, avisoAt: n.createdAt, leido: n.readAt !== null })`. Exportar también la función que saca la reserva o fila de la clave: `export const refDeLaClave = (key: string) => key.split(':')[1];` y usarla en `deLaClase`. Correr `P test tests/equipo-entrega.test.ts`: si una prueba compara el objeto entero con `toEqual`, sumarle los tres campos con `expect.any`.

- [ ] **Paso 2: Prueba de la lectura y el orden.** Crear `tests/inicio-te-esperan.test.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, freezeRequest, notification, studentNotification, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { leerTeEsperan, ordenarTarjetas, type Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-12-09', '08:40');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});
const tipos = (t: Tarjeta[]) => t.map((x) => x.tipo);

describe('el orden', () => {
  it('primero las de clase por su hora; luego las demás, de la más vieja a la más nueva', () => {
    const t = (o: Partial<Tarjeta> & { tipo: Tarjeta['tipo'] }) => o as unknown as Tarjeta;
    const r = ordenarTarjetas([
      t({ tipo: 'publicar', cuantos: 3, createdAt: null }),
      t({ tipo: 'pausa', createdAt: at('2026-12-08', '10:00') }),
      t({ tipo: 'su_clase', startsAt: at('2026-12-10', '09:00') }),
      t({ tipo: 'perfil', createdAt: at('2026-12-07', '10:00') }),
      t({ tipo: 'pasa_lista', startsAt: at('2026-12-09', '09:00') }),
      t({ tipo: 'no_se_entero', startsAt: at('2026-12-09', '19:00') }),
    ]);
    expect(tipos(r)).toEqual(['pasa_lista', 'no_se_entero', 'su_clase', 'perfil', 'pausa', 'publicar']);
  });
});

describe('quién ve cada tarjeta', () => {
  it('pasa lista: solo a quien da esa clase, mientras falte marcar a alguna', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-09', '09:00');
    await fillClass(db, cls, at('2026-12-08', '10:00'));
    expect(await leerTeEsperan(db, coach, NOW)).toEqual([expect.objectContaining({ tipo: 'pasa_lista', classId: cls, vienen: 5 })]);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW))).not.toContain('pasa_lista');
    await db.execute(`update booking set attendance = 'llego', attendance_at = now()`);
    expect(await leerTeEsperan(db, coach, NOW)).toEqual([]);
  });

  it('no se ha enterado: con su aviso en «no le llegó»; se va al abrirlo ella, con «Ya se enteró» o al llegar la hora', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
    const rec = await makeEquipo(db, 'recepcion');
    const [t] = (await leerTeEsperan(db, rec, NOW)).filter((x) => x.tipo === 'no_se_entero');
    expect(t).toMatchObject({ tipo: 'no_se_entero', que: 'clase_cancelada', alumna: { id: llena[0].studentId } });
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW))).not.toContain('no_se_entero');
    expect(tipos(await leerTeEsperan(db, rec, at('2026-12-09', '19:00')))).not.toContain('no_se_entero');
    await db.insert(auditLog).values({ actorId: rec.id, action: 'aviso.enterada', entity: 'student_notification', entityId: (t as Extract<Tarjeta, { tipo: 'no_se_entero' }>).avisoId, summary: 'x' });
    expect(tipos(await leerTeEsperan(db, rec, NOW))).not.toContain('no_se_entero');
  });

  it('no se ha enterado: cuenta su último aviso; si el último sí le llegó, no hay tarjeta', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    const s = llena[0].studentId;
    await moveClass(db, SISTEMA, { classId: cls, time: '20:00' }, at('2026-12-08', '12:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' })
      .where(and(eq(studentNotification.studentId, s), eq(studentNotification.kind, 'clase_movida')));
    const rec = await makeEquipo(db, 'recepcion');
    expect(tipos(await leerTeEsperan(db, rec, NOW))).toContain('no_se_entero'); // el movida es el último y no le llegó
    // Con la reserva en pie (no cancelar: tras cancelar, el «se movió» ya no sale por ningún camino y la prueba no
    // ejercitaría la elección del último; segunda revisión, N4). Un cambio de coach después de mover no lo reemplaza.
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: ross.id }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'enviado' })
      .where(and(eq(studentNotification.studentId, s), eq(studentNotification.kind, 'coach_cambiada')));
    // Con el código de antes (cualquier aviso en «no le llegó») sale la tarjeta del «se movió»; con el último, no.
    expect((await leerTeEsperan(db, rec, NOW)).filter((x) => x.tipo === 'no_se_entero' && x.alumna.id === s)).toHaveLength(0);
  });

  it('su clase cambió: a la coach, si es de hoy o mañana y no lo ha leído; una por clase', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '11:00' }, NOW);
    const r = (await leerTeEsperan(db, coach, NOW)).filter((x) => x.tipo === 'su_clase');
    expect(r).toEqual([expect.objectContaining({ classId: cls, message: 'Tu clase de las 10:00 AM del jueves 10 pasó a las 11:00 AM.' })]);
    expect((r[0] as Extract<Tarjeta, { tipo: 'su_clase' }>).notificationIds).toHaveLength(2);
    expect(tipos(await leerTeEsperan(db, coach, at('2026-12-11', '06:00')))).not.toContain('su_clase'); // ya no es hoy ni mañana
    await db.update(notification).set({ readAt: NOW });
    expect(tipos(await leerTeEsperan(db, coach, NOW))).not.toContain('su_clase');
  });

  it('pausas por contestar: con «Contestar pausas»', async () => {
    // Usar el ayudante con el que las pruebas de `equipo-pausas.test.ts` crean una solicitud en revisión.
    await crearPausaEnRevision(db, studio, NOW);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW))).toContain('pausa');
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW))).not.toContain('pausa');
    void freezeRequest;
  });
});
```

`crearPausaEnRevision`: copiar a este archivo, como función local, la forma en que `tests/equipo-pausas.test.ts` crea una solicitud (`grep -n "requestFreeze\|freezeRequest" tests/equipo-pausas.test.ts`). Cambios de perfil y cambios sin publicar se prueban con su permiso en el paso 6 con un doble: si armar una solicitud de perfil o un cambio sin publicar en PGlite es largo, se prueba que `leerTeEsperan` las pide solo con `perfil.aprobar` / `web.publicar` pasándole lectores falsos (parámetro `fuentes`, abajo).

- [ ] **Paso 3: Correr y ver que falla.** `P test tests/inicio-te-esperan.test.ts` → FALLA.

- [ ] **Paso 4: `te-esperan.ts`.**

```ts
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { auditLog, booking, classSession, notification, studentNotification, waitlistEntry } from '@/db/schema';
import { addDays, studioDate, studioInstant, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { listPendingRequests } from '@/lib/team/requests';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Equipo } from '../acceso';
import { TIPOS_AVISO_CLASE, entregaDeAvisos, type Entrega, type TipoAvisoClase } from '../entrega';
import { clasesDeHoy } from './hoy';
import { listarPausas } from '../pausas';

export type Tarjeta =
  | { tipo: 'pasa_lista'; classId: string; localDate: string; time: string; startsAt: Date; vienen: number }
  | { tipo: 'no_se_entero'; avisoId: string; que: TipoAvisoClase; startsAt: Date; alumna: { id: string; name: string; lastName: string }; clase: { id: string; localDate: string; time: string } }
  | { tipo: 'su_clase'; classId: string; localDate: string; startsAt: Date; message: string; notificationIds: string[] }
  | { tipo: 'pausa'; id: string; createdAt: Date; alumna: { name: string; lastName: string }; desde: string; hasta: string; reason: string }
  | { tipo: 'perfil'; id: string; createdAt: Date; nombre: string; teamMemberId: string }
  /** No sale del servidor: la arma la vista de «Te esperan» con `usePublish().view.count` (tarea 11) y la pega al final. */
  | { tipo: 'publicar'; cuantos: number; createdAt: null };

const DE_CLASE = ['pasa_lista', 'no_se_entero', 'su_clase'] as const;
const conClase = (t: Tarjeta): t is Extract<Tarjeta, { startsAt: Date }> => (DE_CLASE as readonly string[]).includes(t.tipo);

/**
 * Primero las que tienen clase, por la hora de su clase (con la misma hora: pasa lista, no se ha enterado, su clase
 * cambió); luego pausas, cambios de perfil y cambios sin publicar, de la más vieja a la más nueva (lectura 8 de la spec).
 * «Cambios sin publicar» no guarda fecha y va al final.
 */
export function ordenarTarjetas(t: Tarjeta[]): Tarjeta[] {
  const clase = t.filter(conClase).sort((a, b) => +a.startsAt - +b.startsAt || DE_CLASE.indexOf(a.tipo) - DE_CLASE.indexOf(b.tipo));
  const resto = t.filter((x) => !conClase(x)) as Exclude<Tarjeta, { startsAt: Date }>[];
  resto.sort((a, b) => (a.createdAt === null ? 1 : b.createdAt === null ? -1 : +a.createdAt - +b.createdAt));
  return [...clase, ...resto];
}

const tiene = (e: Equipo, ...p: PermissionKey[]) => p.some((x) => e.permissions.has(x));
const actorDe = (e: Equipo) => ({ id: e.id, name: e.name, permissions: new Set(e.permissions) });

/** «Pasa lista»: las clases de hoy que da esta persona, con la lista abierta y alguna sin marcar. */
async function pasaLista(db: DbOrTx, e: Equipo, now: Date): Promise<Tarjeta[]> {
  if (!e.permissions.has('lista.pasar')) return [];
  const clases = await clasesDeHoy(db, e, now);
  return clases
    .filter((c) => c.status === 'programada' && c.acceso.esSuya && c.acceso.pasarLista && c.lugares.some((l) => l.reserva && l.reserva.attendance === null))
    .map((c) => ({ tipo: 'pasa_lista' as const, classId: c.id, localDate: c.localDate, time: c.time, startsAt: c.startsAt, vienen: c.ocupados }));
}

/**
 * «No se ha enterado»: una por alumna y clase, con su **último** aviso de clase (cancelada, movida, cambio de coach,
 * cambio de hora en la fila), cuando ese último quedó en «no le llegó», ella no lo ha abierto, la clase todavía no
 * empieza y no hay «Ya se enteró» en la bitácora (spec 5.2). Primero se elige el último y luego se mira su estado: si el
 * último sí le llegó, no hay tarjeta aunque uno de antes no le haya llegado. Usa `entregaDeAvisos` por clase (que decide
 * el estado y quién puede verlo).
 */
export async function noSeHanEnterado(db: DbOrTx, e: Equipo, now: Date) {
  if (!tiene(e, 'clases.cancelar', 'clases.mover', 'clases.coach', 'reservas.alumnas')) return [];
  // El segundo pedazo de la clave del aviso es la reserva o la fila (`refDeLaClave` en `entrega.ts`; esta es su copia en
  // SQL: si cambia una, cambia la otra).
  const ref = sql<string>`split_part(${studentNotification.dedupeKey}, ':', 2)`;
  // Tope: una clase se abre con días de anticipación; un aviso de hace más de 60 días no puede ser de una clase que no
  // ha empezado. Así la lectura no crece con la historia.
  const desde = studioInstant(addDays(studioDate(now), -60), '00:00');
  const candidatos = await db
    .selectDistinct({ classId: classSession.id, tipo: studentNotification.kind, localDate: classSession.localDate, startsAt: classSession.startsAt })
    .from(studentNotification)
    .leftJoin(booking, sql`${booking.id}::text = ${ref}`)
    .leftJoin(waitlistEntry, sql`${waitlistEntry.id}::text = ${ref}`)
    .innerJoin(classSession, sql`${classSession.id} = coalesce(${booking.classId}, ${waitlistEntry.classId})`)
    // Sin pedir `deliveredAt`: un aviso más nuevo que sigue `enviando` también es candidato, para que el «último» sea
    // él y no uno viejo que no le llegó (spec 5.2: `enviando` no cuenta; segunda revisión, N8). El estado se filtra
    // después, sobre el último, y el tope de 60 días acota la lectura.
    .where(and(inArray(studentNotification.kind, [...TIPOS_AVISO_CLASE]), gt(studentNotification.createdAt, desde), gt(classSession.startsAt, now)));
  type Ultimo = Entrega & { tipo: TipoAvisoClase; cls: (typeof candidatos)[number] };
  const ultimo = new Map<string, Ultimo>();
  for (const c of candidatos) {
    let entregas: Entrega[];
    try {
      entregas = await entregaDeAvisos(db, e, { classId: c.classId, tipo: c.tipo as TipoAvisoClase }, now);
    } catch (err) {
      if (err instanceof UserFacingError) continue; // no ve esa clase o no puede: no es para esta persona
      throw err;
    }
    for (const x of entregas) {
      const k = `${x.alumna.id}:${c.classId}`;
      const a = ultimo.get(k);
      if (!a || a.avisoAt < x.avisoAt) ultimo.set(k, { ...x, tipo: c.tipo as TipoAvisoClase, cls: c });
    }
  }
  const pendientes = [...ultimo.values()].filter((x) => x.estado === 'no_le_llego' && !x.leido);
  const ids = pendientes.map((x) => x.avisoId);
  const ya = new Set(
    ids.length
      ? (await db.select({ id: auditLog.entityId }).from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entity, 'student_notification'), inArray(auditLog.entityId, ids)))).map((x) => x.id)
      : [],
  );
  return pendientes
    .filter((x) => !ya.has(x.avisoId))
    .map((x): Extract<Tarjeta, { tipo: 'no_se_entero' }> => ({
      tipo: 'no_se_entero', avisoId: x.avisoId, que: x.tipo, startsAt: x.cls.startsAt,
      alumna: { id: x.alumna.id, name: x.alumna.name, lastName: x.alumna.lastName },
      clase: { id: x.cls.classId, localDate: x.cls.localDate, time: studioTime(x.cls.startsAt) },
    }));
}

/** «Su clase cambió»: avisos propios sin leer cuya clase (por su fecha) es de hoy o de mañana. Una por clase, con el último. */
async function suClase(db: DbOrTx, e: Equipo, now: Date): Promise<Tarjeta[]> {
  const hoy = studioDate(now);
  const rows = await db
    .select({ id: notification.id, message: notification.message, createdAt: notification.createdAt, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt })
    .from(notification)
    .innerJoin(classSession, sql`${classSession.id}::text = ${notification.refId}`)
    .where(and(eq(notification.userId, e.id), isNull(notification.readAt), inArray(classSession.localDate, [hoy, addDays(hoy, 1)])))
    .orderBy(desc(notification.createdAt));
  const porClase = new Map<string, Extract<Tarjeta, { tipo: 'su_clase' }>>();
  for (const r of rows) {
    const t = porClase.get(r.classId);
    if (t) t.notificationIds.push(r.id);
    else porClase.set(r.classId, { tipo: 'su_clase', classId: r.classId, localDate: r.localDate, startsAt: r.startsAt, message: r.message, notificationIds: [r.id] });
  }
  return [...porClase.values()];
}

/**
 * Lo que lee cada tarjeta que no es de clase. Se puede reemplazar en las pruebas. «Cambios sin publicar» no está aquí:
 * el layout del panel ya arma la vista de publicar en cada página (`PublishProvider`), y leerla otra vez duplicaría ese
 * cálculo; la tarjeta la pone la vista con `usePublish()` (tarea 11).
 */
export type Fuentes = {
  pausas: (db: DbOrTx, e: Equipo, now: Date) => Promise<Tarjeta[]>;
  perfiles: (db: DbOrTx, e: Equipo) => Promise<Tarjeta[]>;
};
export const FUENTES: Fuentes = {
  pausas: async (db, e, now) =>
    (await listarPausas(db, e, now)).map((p) => ({ tipo: 'pausa' as const, id: p.id, createdAt: p.createdAt, alumna: { name: p.student.name, lastName: p.student.lastName }, desde: p.from, hasta: p.to, reason: p.reason })),
  perfiles: async (db, e) =>
    (await listPendingRequests(db, actorDe(e))).map((r) => ({ tipo: 'perfil' as const, id: r.id, createdAt: r.createdAt, nombre: r.name, teamMemberId: r.teamMemberId })),
};

/** «Te esperan», en orden. Cada tarjeta solo con su permiso. */
export async function leerTeEsperan(db: DbOrTx, e: Equipo, now: Date, f: Fuentes = FUENTES): Promise<Tarjeta[]> {
  const t: Tarjeta[] = [
    ...(await pasaLista(db, e, now)),
    ...(await noSeHanEnterado(db, e, now)),
    ...(await suClase(db, e, now)),
    ...(e.permissions.has('pausas.contestar') ? await f.pausas(db, e, now) : []),
    ...(e.permissions.has('perfil.aprobar') ? await f.perfiles(db, e) : []),
  ];
  return ordenarTarjetas(t);
}
```

**`listPendingRequests` trae `createdAt`** (la spec 5.2 ordena los cambios de perfil por cuándo se pidieron, no por la última edición): en `src/lib/team/requests.ts`, `PendingRequest` suma `createdAt: Date` y el `.map` de `listPendingRequests` suma `createdAt: r.createdAt` (la columna ya existe; sin migración). Revisar antes: el nombre real de la tabla de la fila de espera (`waitlistEntry`, como en `entrega.ts`); y que el `Actor` de `listPendingRequests` acepta `actorDe(e)`. El `innerJoin` con `coalesce` lleva el `= ` sobre `uuid`: si Postgres se queja del tipo, comparar como texto en los dos lados.

- [ ] **Paso 5: Correr.** `P test tests/inicio-te-esperan.test.ts tests/equipo-entrega.test.ts` → PASAN.

- [ ] **Paso 6: Perfiles con su permiso.** Sumar a la prueba («Cambios sin publicar» se prueba en el navegador, tarea 11):

```ts
it('cambios de perfil: solo con su permiso; «publicar» no sale del servidor', async () => {
  const f = { pausas: async () => [], perfiles: async () => [{ tipo: 'perfil', id: 'r', createdAt: NOW, nombre: 'Mary Tere', teamMemberId: 't' }] as Tarjeta[] };
  expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'duena'), NOW, f))).toEqual(['perfil']);
  expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW, f))).toEqual([]);
});
```

`P test tests/inicio-te-esperan.test.ts` → PASA. `tsc`, `lint`.

- [ ] **Paso 7: Commit.** `git add src/lib/equipo/entrega.ts src/lib/team/requests.ts src/lib/equipo/inicio/te-esperan.ts tests/inicio-te-esperan.test.ts tests/equipo-entrega.test.ts` · `git commit -m "Inicio: la lectura de «Te esperan» (pasa lista, no se ha enterado con su último aviso, su clase cambió, pausas y perfiles) y su orden"`

---

### Tarea 5: Para celebrar hoy

Spec, 5.4 y la hoja de la sección 6 (sus datos).

**Files:**
- Create: `src/lib/equipo/inicio/celebrar.ts`
- Test: `tests/inicio-celebrar.test.ts`

- [ ] **Paso 1: Pruebas puras y con base.**

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { cumpleHoy, leerCelebrar, numeroDeClase, senaCelebrar } from '@/lib/equipo/inicio/celebrar';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

describe('puras', () => {
  it('cumpleaños por día y mes; el 29 de febrero se celebra el 28 en años no bisiestos', () => {
    expect(cumpleHoy('1995-12-09', '2026-12-09')).toBe(true);
    expect(cumpleHoy('1995-12-10', '2026-12-09')).toBe(false);
    expect(cumpleHoy('1996-02-29', '2027-02-28')).toBe(true);
    expect(cumpleHoy('1996-02-29', '2028-02-28')).toBe(false);
    expect(cumpleHoy('1996-02-29', '2028-02-29')).toBe(true);
  });
  it('el número de una clase: tomadas antes, más las en pie de hoy antes, más uno', () => {
    const t = (h: string, status: string, hoy = false) => ({ startsAt: new Date(`2026-12-${hoy ? '09' : '01'}T${h}:00Z`), status, deHoy: hoy });
    const previas = [t('10:00', 'tomada'), t('11:00', 'tomada'), t('13:00', 'reservada', true), t('23:00', 'tomada', true)];
    expect(numeroDeClase(previas, new Date('2026-12-09T23:00:00Z'))).toBe(4); // 2 tomadas + la de las 13 de hoy + 1; la propia no cuenta
  });
  it('la seña: cumpleaños, meta, primera clase', () => {
    const metas = [1, 10, 25];
    expect(senaCelebrar({ cumple: true, numero: 10 }, metas)).toBe('cumple');
    expect(senaCelebrar({ cumple: false, numero: 10 }, metas)).toBe('meta');
    expect(senaCelebrar({ cumple: false, numero: 1 }, [10, 25])).toBe('primera'); // aunque quiten el 1
    expect(senaCelebrar({ cumple: false, numero: 1 }, metas)).toBe('primera'); // el 1 no es meta
    expect(senaCelebrar({ cumple: false, numero: 7 }, metas)).toBeNull();
    expect(senaCelebrar({ cumple: false, numero: null }, metas)).toBeNull();
  });
});

describe('la lectura', () => {
  let db: Db;
  let studio: Studio;
  const NOW = at('2026-12-09', '07:00');
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
  });
  async function conClaseHoy(nombre: string, hora: string) {
    const id = await makeStudent(db, nombre);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-09', hora) }, at('2026-12-08', '07:00'));
    return id;
  }
  it('primera clase, cumpleaños que viene y que no viene, en orden', async () => {
    const sofia = await conClaseHoy('Sofía', '09:00');
    const paula = await conClaseHoy('Paula', '18:00');
    await db.update(student).set({ birthDate: '1990-12-09', phone: '+52 998 111 2222' }).where(eq(student.id, paula));
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ birthDate: '1990-12-09', phone: '+52 998 333 4444' }).where(eq(student.id, ana));
    const r = await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.map((x) => [x.alumna.id, x.sena, x.clase?.time ?? null])).toEqual([[sofia, 'primera', '09:00'], [paula, 'cumple', '18:00'], [ana, 'cumple', null]]);
    expect(r[2].telefono).toBe('+52 998 333 4444');
  });
  it('sin «Ver las alumnas» no sale quien cumple y no viene, ni teléfonos', async () => {
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ birthDate: '1990-12-09' }).where(eq(student.id, ana));
    const sofia = await conClaseHoy('Sofía', '09:00');
    const r = await leerCelebrar(db, await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] }), NOW);
    expect(r.map((x) => x.alumna.id)).toEqual([sofia]);
    expect(r[0].telefono).toBeNull();
  });
  it('la coach: solo las de sus clases, sin teléfonos', async () => {
    await conClaseHoy('Sofía', '09:00');
    const r = await leerCelebrar(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW);
    expect(r).toHaveLength(1);
    expect(r[0].telefono).toBeNull();
  });
  it('la meta cuenta solo tomadas en lo pasado y no se cuenta a sí misma', async () => {
    const id = await conClaseHoy('Regina', '09:00');
    const [pkg] = await db.select({ packageId: booking.packageId }).from(booking).where(eq(booking.studentId, id));
    for (let i = 1; i <= 9; i++) {
      const c = await makeClass(db, studio, `2026-11-${String(i + 10).padStart(2, '0')}`, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status: 'tomada' });
    }
    expect((await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW))[0]).toMatchObject({ sena: 'meta', numero: 10 });
  });

  it('el corte de «hoy» es la medianoche de Cancún: la de las 19:00 cuenta para la de las 20:00', async () => {
    // Con el corte en UTC (23:59 Z = 18:59 de Cancún) la de las 19:00 quedaba fuera de las previas: la de las 20:00
    // sería la 9 y no saldría nadie (segunda revisión, N3).
    const id = await conClaseHoy('Noche', '20:00');
    const [pkg] = await db.select({ packageId: booking.packageId }).from(booking).where(eq(booking.studentId, id));
    for (let i = 1; i <= 8; i++) {
      const c = await makeClass(db, studio, `2026-11-${String(i + 10).padStart(2, '0')}`, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status: 'tomada' });
    }
    const siete = await makeClass(db, studio, '2026-12-09', '19:00');
    await db.insert(booking).values({ studentId: id, classId: siete, reformerId: studio.reformers[1].id, packageId: pkg.packageId, status: 'reservada' });
    // 8 tomadas + la de las 19:00 de hoy: la de las 20:00 es la clase 10 (meta); la de las 19:00 es la 9 y no da seña.
    expect((await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW)).find((x) => x.alumna.id === id))
      .toMatchObject({ sena: 'meta', numero: 10, clase: { time: '20:00' } });
  });
});
```

En la prueba del corte, si `Celebrar` nombra distinto la alumna (`alumna.id`) o la seña de la primera clase, se ajusta a lo que devuelve; lo que importa es que la de las 19:00 cuente como su primera clase de hoy. Si `conClaseHoy` toma la clase de las 20:00 como «su clase», la de las 19:00 hace que su número sea 1 (primera) y no 2.

Si `booking` pide más columnas al insertar a mano (la de `reformerNumber` u otra), copiarlas de lo que inserta `book`; o reservar con `book` en fechas pasadas y pasar a `tomada` con `update`, como en la tarea 1.

- [ ] **Paso 2: Correr y ver que falla.** `P test tests/inicio-celebrar.test.ts` → FALLA.

- [ ] **Paso 3: `celebrar.ts`.**

```ts
import { and, eq, inArray, isNotNull, lt, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioInstant, studioTime } from '@/lib/booking/time';
import type { Equipo } from '../acceso';

export type SenaCelebrar = 'cumple' | 'meta' | 'primera';
export type Celebrar = {
  alumna: { id: string; name: string; lastName: string; image: string | null };
  sena: SenaCelebrar;
  /** El número de su clase de hoy (para «Clase 25 de Sofía»), o null si no viene. */
  numero: number | null;
  clase: { id: string; localDate: string; time: string; startsAt: Date; coach: { id: string } } | null;
  /** Solo con «Ver las alumnas». */
  telefono: string | null;
};

const esBisiesto = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Cumple hoy (por día y mes). Quien nació un 29 de febrero se celebra el 28 en los años que no son bisiestos. */
export function cumpleHoy(birthDate: string, hoy: string): boolean {
  const md = birthDate.slice(5);
  if (md === '02-29' && !esBisiesto(Number(hoy.slice(0, 4)))) return hoy.slice(5) === '02-28';
  return md === hoy.slice(5);
}

/**
 * El número de una clase: sus reservas `tomada` de antes, más sus reservas en pie de hoy que empiezan antes, más uno.
 * La propia clase no se cuenta (solo lo que empieza antes). Mismo criterio que Tu camino: solo `tomada` en lo pasado.
 */
export function numeroDeClase(reservas: { startsAt: Date; status: string; deHoy: boolean }[], startsAt: Date): number {
  return reservas.filter((r) => r.startsAt < startsAt && (r.status === 'tomada' || (r.deHoy && r.status === 'reservada'))).length + 1;
}

/** Una seña por alumna: cumpleaños, meta (las de Tu camino sin el 1), primera clase (aunque quiten el 1 de `metas`). */
export function senaCelebrar(x: { cumple: boolean; numero: number | null }, metas: number[]): SenaCelebrar | null {
  if (x.cumple) return 'cumple';
  if (x.numero !== null && x.numero !== 1 && metas.includes(x.numero)) return 'meta';
  if (x.numero === 1) return 'primera';
  return null;
}

/**
 * Para celebrar hoy (5.4). Gerencia y Recepción (`clases.ver_todas`): todas; la coach (`clases.ver_propias`): solo las
 * de sus clases de hoy. Quien cumple y no viene, y los teléfonos, solo con `alumnas.ver`. Orden: las que vienen por la
 * hora de su clase; al final las que no vienen, por nombre.
 */
export async function leerCelebrar(db: DbOrTx, e: Equipo, now: Date): Promise<Celebrar[]> {
  const todas = e.permissions.has('clases.ver_todas');
  if (!todas && !e.permissions.has('clases.ver_propias')) return [];
  const conFicha = e.permissions.has('alumnas.ver');
  const hoy = studioDate(now);
  const { metas } = await getBookingRules(db);

  // Quién viene hoy: reserva en pie en una clase de hoy no cancelada (de esta persona, si es coach).
  const hoyRows = await db
    .select({ studentId: booking.studentId, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(classSession.localDate, hoy), eq(classSession.status, 'programada'), inArray(booking.status, ['reservada', 'tomada'])));
  const vienen = hoyRows.filter((r) => todas || r.coachId === e.coachId);
  const ids = [...new Set(vienen.map((r) => r.studentId))];

  // Quién cumple hoy, entre las activas (se compara en JS por el 29 de febrero).
  const cumplen = (await db.select({ id: student.id, birthDate: student.birthDate }).from(student).where(and(eq(student.active, true), isNotNull(student.birthDate))))
    .filter((s) => cumpleHoy(String(s.birthDate), hoy))
    .map((s) => s.id);
  const visibles = new Set([...ids, ...(todas && conFicha ? cumplen : cumplen.filter((id) => ids.includes(id)))]);
  if (visibles.size === 0) return [];

  // Las reservas de quienes vienen, para el número de cada clase de hoy.
  const previas = ids.length
    ? await db
        .select({ studentId: booking.studentId, startsAt: classSession.startsAt, status: booking.status, localDate: classSession.localDate })
        .from(booking)
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .where(and(inArray(booking.studentId, ids), lt(classSession.startsAt, studioInstant(addDays(hoy, 1), '00:00')), or(eq(booking.status, 'tomada'), and(eq(booking.status, 'reservada'), eq(classSession.localDate, hoy), eq(classSession.status, 'programada')))))
    : [];
  const datos = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName, image: student.image, phone: student.phone })
    .from(student)
    .where(inArray(student.id, [...visibles]));
  const cumpleSet = new Set(cumplen);

  const out: Celebrar[] = [];
  for (const s of datos) {
    const suyas = vienen.filter((r) => r.studentId === s.id).sort((a, b) => +a.startsAt - +b.startsAt);
    const reservas = previas.filter((p) => p.studentId === s.id).map((p) => ({ startsAt: p.startsAt, status: p.status, deHoy: p.localDate === hoy }));
    let elegida: { clase: (typeof suyas)[number]; numero: number; sena: SenaCelebrar } | null = null;
    for (const c of suyas) {
      const numero = numeroDeClase(reservas, c.startsAt);
      const sena = senaCelebrar({ cumple: cumpleSet.has(s.id), numero }, metas);
      if (sena) {
        elegida = { clase: c, numero, sena };
        break; // si tiene dos clases hoy, cuenta la primera que dé una seña
      }
    }
    if (!elegida && !(cumpleSet.has(s.id) && suyas.length === 0 && conFicha && todas)) continue;
    out.push({
      alumna: { id: s.id, name: s.name, lastName: s.lastName, image: s.image },
      sena: elegida?.sena ?? 'cumple',
      numero: elegida?.numero ?? null,
      clase: elegida ? { id: elegida.clase.classId, localDate: elegida.clase.localDate, time: studioTime(elegida.clase.startsAt), startsAt: elegida.clase.startsAt, coach: { id: elegida.clase.coachId } } : null,
      telefono: conFicha ? s.phone : null,
    });
  }
  return out.sort((a, b) =>
    a.clase && b.clase ? +a.clase.startsAt - +b.clase.startsAt : a.clase ? -1 : b.clase ? 1 : `${a.alumna.name} ${a.alumna.lastName}`.localeCompare(`${b.alumna.name} ${b.alumna.lastName}`, 'es'),
  );
}
```

La condición de `previas` sobre `startsAt` solo acota la consulta (todo lo de hoy y antes); el corte fino lo hace `numeroDeClase`. Si `classSession.coachId` puede ir vacío, la coach no ve esa clase (como en `diaParaEquipo`). La coach que cumple años y no viene no la ve (no tiene `alumnas.ver` ni `clases.ver_todas`).

- [ ] **Paso 4: Correr.** `P test tests/inicio-celebrar.test.ts` → PASA. `tsc`, `lint`.

- [ ] **Paso 5: Commit.** `git add src/lib/equipo/inicio/celebrar.ts tests/inicio-celebrar.test.ts` · `git commit -m "Inicio: la lectura de «Para celebrar hoy» (cumpleaños, metas de Tu camino y primera clase)"`

---

### Tarea 6: Para seguimiento y los números

Spec, 5.6 y 5.7. Una sola lectura (sección 8: «Seguimiento y números»).

**Files:**
- Create: `src/lib/equipo/inicio/numeros.ts`
- Modify: `src/lib/equipo/inicio/textos.ts` (`Grupo`, `seguimientoDe`, `textoDe`: las usan las vistas de cliente de la tarea 14)
- Test: `tests/inicio-numeros.test.ts`

- [ ] **Paso 1: Prueba.**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { seguimientoDe, textoDe } from '@/lib/equipo/inicio/textos';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

const C = { todas: 40, sin_clases: 3, vencen_pronto: 9, sin_venir: 0, solo_muestra: 2, en_pausa: 1, nuevas: 14 };

describe('puras', () => {
  it('Para seguimiento: los tres grupos, sin los que están en 0', () => {
    expect(seguimientoDe(C)).toEqual([{ clave: 'vencen_pronto', n: 9 }, { clave: 'solo_muestra', n: 2 }]);
    expect(seguimientoDe({ ...C, vencen_pronto: 0, solo_muestra: 0 })).toEqual([]);
  });
  it('los textos, con el número del ajuste y en singular', () => {
    expect(textoDe('vencen_pronto', 1, 30)).toBe('paquete por vencer');
    expect(textoDe('vencen_pronto', 9, 30)).toBe('paquetes por vencer');
    expect(textoDe('sin_venir', 4, 45)).toBe('sin venir 45 días');
    expect(textoDe('solo_muestra', 1, 30)).toBe('muestra sin paquete');
    expect(textoDe('solo_muestra', 2, 30)).toBe('muestras sin paquete');
    expect(textoDe('nuevas', 1, 30)).toBe('alumna nueva');
    expect(textoDe('nuevas', 14, 30)).toBe('alumnas nuevas');
  });
});

describe('la lectura', () => {
  let db: Db;
  const NOW = at('2026-12-09', '07:00');
  beforeEach(async () => {
    db = await createTestDb();
  });
  it('Gerencia: lugares y cuentas; Recepción sin «alumnas.ver»: solo lugares; la coach: nada', async () => {
    const studio = await makeStudio(db);
    await fillClass(db, await makeClass(db, studio, '2026-12-09', '09:00'), at('2026-12-08', '10:00'));
    const g = await leerNumeros(db, await makeEquipo(db, 'duena'), NOW);
    expect(g.lugares).toEqual({ tomados: 5, cupo: 5 });
    expect(g.cuentas?.todas).toBe(5);
    const r = await leerNumeros(db, await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] }), NOW);
    expect(r).toMatchObject({ cuentas: null, lugares: { tomados: 5 } });
    expect(await leerNumeros(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW)).toMatchObject({ lugares: null, cuentas: null });
  });
});
```

- [ ] **Paso 2: Correr y ver que falla.** `P test tests/inicio-numeros.test.ts` → FALLA.

- [ ] **Paso 3: Las puras, en `textos.ts`** (debajo de `plural`; sumar arriba `import type { Filtro } from '../senas';`):

```ts
export type Grupo = 'vencen_pronto' | 'sin_venir' | 'solo_muestra';

/** Para seguimiento: los tres grupos en su orden, sin los que están en 0 (5.6). Cuenta alumnas, no paquetes. */
export function seguimientoDe(c: Record<Filtro, number>): { clave: Grupo; n: number }[] {
  return (['vencen_pronto', 'sin_venir', 'solo_muestra'] as const).map((clave) => ({ clave, n: c[clave] })).filter((x) => x.n > 0);
}

/** El texto bajo cada número (5.6 y 5.7). */
export function textoDe(clave: Grupo | 'nuevas', n: number, sinVenirDias: number): string {
  const uno = n === 1;
  switch (clave) {
    case 'vencen_pronto':
      return uno ? 'paquete por vencer' : 'paquetes por vencer';
    case 'sin_venir':
      return `sin venir ${sinVenirDias} días`;
    case 'solo_muestra':
      return uno ? 'muestra sin paquete' : 'muestras sin paquete';
    case 'nuevas':
      return uno ? 'alumna nueva' : 'alumnas nuevas';
  }
}
```

Y **`numeros.ts`** (lee la base: las vistas de cliente solo importan su tipo `Numeros`):

```ts
import type { DbOrTx } from '@/db';
import { getBookingRules } from '@/lib/booking/rules';
import type { Equipo } from '../acceso';
import { cuentasFiltros } from '../filtros-datos';
import { clasesDeHoy } from './hoy';
import type { Filtro } from '../senas';
import { resumenDelDia } from './saludo';

export type Numeros = {
  /** «22 de 30 lugares tomados hoy», con `clases.ver_todas`. */
  lugares: { tomados: number; cupo: number } | null;
  /** La cuenta de cada filtro, con `alumnas.ver` (la misma de Alumnas). */
  cuentas: Record<Filtro, number> | null;
  sinVenirDias: number;
};

/** Para seguimiento y los números, cada parte con su permiso. La coach no ve números (5.7). */
export async function leerNumeros(db: DbOrTx, e: Equipo, now: Date): Promise<Numeros> {
  const lugares = e.permissions.has('clases.ver_todas') ? resumenDelDia(await clasesDeHoy(db, e, now), now) : null;
  const cuentas = e.permissions.has('alumnas.ver') ? await cuentasFiltros(db, e, now) : null;
  return { lugares: lugares && { tomados: lugares.tomados, cupo: lugares.cupo }, cuentas, sinVenirDias: (await getBookingRules(db)).sinVenirDias };
}
```

- [ ] **Paso 4: Correr.** `P test tests/inicio-numeros.test.ts` → PASA. `tsc`, `lint`.

- [ ] **Paso 5: Commit.** `git add src/lib/equipo/inicio/numeros.ts src/lib/equipo/inicio/textos.ts tests/inicio-numeros.test.ts` · `git commit -m "Inicio: la lectura de «Para seguimiento» y los números, con la cuenta de los filtros"`

---

### Tarea 7: Lo último

Spec, 5.8 (computadora).

**Files:**
- Modify: `src/lib/audit.ts` (`listRecentAudit` devuelve también `entity` y `entityId`)
- Modify: `src/lib/activity.ts` (recibe `activityText` y `timeLabel`), `src/app/panel/inicio/actividad-texto.ts` (queda solo reexportando, hasta que la tarea 16 lo borre), `tests/inicio-actividad.test.ts` (su import)
- Create: `src/lib/equipo/inicio/ultimo.ts`
- Test: `tests/inicio-ultimo.test.ts`

- [ ] **Paso 1: `listRecentAudit` con su entidad.** En el `select` de `listRecentAudit` sumar `entity: auditLog.entity, entityId: auditLog.entityId`. Es solo agregar campos; quien la usa hoy no cambia. `P test tests/support.test.ts tests/account-photo.test.ts tests/activity.test.ts` (los que usan `listRecentAudit` y `groupActivity`; sin comodines, que PowerShell no expande) → pasan.

- [ ] **Paso 1b: Las frases de la bitácora, a `src/lib/activity.ts`.** La bitácora guarda el verbo con mayúscula y sin sujeto («Canceló la clase…»), y algunas frases ya traen sujeto (`perfil.solicitar`, `web.publicada`). Quien las vuelve frase es `activityText` (`src/app/panel/inicio/actividad-texto.ts`), que la tarea 16 borra con lo demás de producción. Moverla: pasar `activityText`, `timeLabel` y sus constantes (`TIME`, `WITH_SUBJECT`, `AS_IS`, `NOT_A_VERB`) a `src/lib/activity.ts`; dejar en `actividad-texto.ts` solo `export { activityText, timeLabel } from '@/lib/activity';` (lo usa `actividad.tsx` hasta la tarea 16); en `tests/inicio-actividad.test.ts` cambiar el import a `@/lib/activity`. `P test tests/inicio-actividad.test.ts tests/activity.test.ts` → pasan.

- [ ] **Paso 2: Prueba.**

```ts
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { grantPackage } from '@/lib/booking/packages';
import { PERMISO_DE_ENTIDAD, haceCuanto, leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-12-09', '10:00');

describe('puras', () => {
  it('hace cuánto: minutos, horas de hoy, o la hora si fue antes de hoy', () => {
    expect(haceCuanto(at('2026-12-09', '09:55'), NOW)).toBe('hace 5 min');
    expect(haceCuanto(at('2026-12-09', '09:00'), NOW)).toBe('hace 1 h');
    expect(haceCuanto(at('2026-12-09', '09:59'), NOW)).toBe('hace 1 min');
    expect(haceCuanto(at('2026-12-09', '10:00'), NOW)).toBe('ahora');
    expect(haceCuanto(at('2026-12-08', '18:30'), NOW)).toBe('6:30 PM');
  });
  it('toda entidad que escribe el código tiene su permiso (o se deja fuera a propósito)', () => {
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : f.endsWith('.ts') ? [join(d, f)] : []));
    const entidades = new Set(archivos(join(process.cwd(), 'src')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/entity: '([a-z_]+)'/g)].map((m) => m[1])));
    expect([...entidades].filter((x) => !(x in PERMISO_DE_ENTIDAD))).toEqual([]);
  });
});

describe('la lectura', () => {
  let db: Db;
  let studio: Studio;
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
  });
  async function sofiaReserva(hora: string) {
    const id = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const cls = await makeClass(db, studio, '2026-12-09', hora);
    const r = await book(db, alumna(id), { studentId: id, classId: cls }, at('2026-12-09', '09:55'));
    return { id, cls, bookingId: r.bookingId };
  }
  it('lo que hizo la alumna en su app, los cuatro más recientes, el más nuevo primero', async () => {
    await sofiaReserva('18:00');
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r[0]).toMatchObject({ quien: 'Sofía', texto: 'reservó la clase de las 6:00 PM', cuando: 'hace 5 min' });
  });
  it('lo que hizo el equipo por ella no sale como suyo; una clase cancelada por el estudio, tampoco', async () => {
    // Quién lo hizo sale de `credit_movement.actor_kind`, no de la bitácora (cambio aprobado por el usuario el 2026-12-07).
    const equipo = { kind: 'equipo', id: (await makeEquipo(db, 'recepcion')).id } as const;
    const id = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const r1 = await book(db, equipo, { studentId: id, classId: await makeClass(db, studio, '2026-12-09', '18:00') }, at('2026-12-09', '09:55'));
    await cancelBooking(db, equipo, { studentId: id, bookingId: r1.bookingId }, at('2026-12-09', '09:56'));
    const otra = await sofiaReserva('19:00'); // ella reservó, pero el estudio canceló la clase
    await cancelClass(db, SISTEMA, { classId: otra.cls }, at('2026-12-09', '09:58'));
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.filter((x) => x.quien === 'Sofía')).toEqual([]);
  });
  it('las cancelaciones salen aunque haya más de 20 reservas en pie', async () => {
    // Con una sola consulta ordenada por `cancelledAt desc`, las 25 sin cancelar van primero y llenan el tope de 20.
    const id = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const r0 = await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-09', '18:00') }, at('2026-12-09', '09:30'));
    for (let i = 0; i < 25; i++) {
      const otra = await makeStudent(db, `Otra${i}`);
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, at('2026-12-01', '07:00'));
      const cls = await makeClass(db, studio, '2026-12-10', `${String(6 + (i % 14)).padStart(2, '0')}:${i < 14 ? '00' : '30'}`);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, at('2026-12-09', '09:40'));
    }
    await cancelBooking(db, alumna(id), { studentId: id, bookingId: r0.bookingId }, at('2026-12-09', '09:50'));
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), at('2026-12-09', '09:52'));
    expect(r.map((x) => x.texto)).toContain('canceló a tiempo la de las 6:00 PM');
  });
  it('cancelar a tiempo y tarde', async () => {
    const s = await sofiaReserva('18:00');
    await cancelBooking(db, alumna(s.id), { studentId: s.id, bookingId: s.bookingId }, at('2026-12-09', '09:57'));
    expect((await leerUltimo(db, await makeEquipo(db, 'duena'), NOW))[0].texto).toBe('canceló a tiempo la de las 6:00 PM');
    void booking;
    void eq;
  });
  it('las frases de la bitácora con su sujeto, sin repetirlo', async () => {
    await db.insert(auditLog).values({ actorId: null, action: 'web.publicada', entity: 'publicacion', summary: 'La página quedó publicada', createdAt: at('2026-12-09', '09:50') });
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.find((x) => x.texto === 'La página quedó publicada')).toMatchObject({ quien: '' });
  });
  it('cada renglón solo a quien puede ver esa parte; la coach no ve nada', async () => {
    await db.insert(auditLog).values({ actorId: null, action: 'estudio.guardar', entity: 'estudio', summary: 'Cambió el horario de atención', createdAt: at('2026-12-09', '09:50') });
    await sofiaReserva('18:00');
    // Sin cuenta: «LÜMA cambió el horario de atención» (activityText), partido en quién y qué.
    expect((await leerUltimo(db, await makeEquipo(db, 'duena'), NOW)).find((x) => x.texto === 'cambió el horario de atención')).toMatchObject({ quien: 'LÜMA' });
    expect((await leerUltimo(db, await makeEquipo(db, 'recepcion'), NOW)).map((x) => x.texto)).not.toContain('cambió el horario de atención');
    expect(await leerUltimo(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW)).toEqual([]);
  });
});
```

`cancelBooking` pide `studentId` en `input` (`src/lib/booking/cancel.ts:58`). La última prueba de «pasó lista» se suma así: marcar con `markAttendance` (o `pasarLista`) a las 9:02 una reserva de una clase de las 8 dada por la coach con cuenta, y esperar `{ quien: <nombre corto de la coach>, texto: 'pasó lista de las 8:00 AM' }`; y otra marcada por una cuenta de Soporte (`user.support = true`), que no sale. Si `tests/equipo-pausas.test.ts` trae cómo aceptar una pausa, sumar ese caso a la segunda prueba: las reservas que la pausa cancela no salen como «Sofía canceló».

- [ ] **Paso 3: Correr y ver que falla.** `P test tests/inicio-ultimo.test.ts` → FALLA.

- [ ] **Paso 4: `ultimo.ts`.**

```ts
import { and, asc, desc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, creditMovement, student, user } from '@/db/schema';
import { activityText, groupActivity } from '@/lib/activity';
import { listRecentAudit } from '@/lib/audit';
import { laHora, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Equipo } from '../acceso';

/**
 * Qué permiso pide cada `entity` de la bitácora para salir en «Lo último» (5.8): clases y listas, `clases.ver_todas`;
 * alumnas y paquetes, `alumnas.ver`; la página y las cuentas, `cuentas.gestionar` (el de «Actividad» en producción, así
 * Recepción no ve lo de la página). Una prueba revisa que toda entidad del código esté aquí. `null`: no sale nunca.
 */
export const PERMISO_DE_ENTIDAD: Record<string, PermissionKey | null> = {
  clase: 'clases.ver_todas',
  dia: 'clases.ver_todas',
  reserva: 'clases.ver_todas',
  student_notification: 'clases.ver_todas',
  alumna: 'alumnas.ver',
  estudio: 'cuentas.gestionar',
  equipo: 'cuentas.gestionar',
  galeria: 'cuentas.gestionar',
  publicacion: 'cuentas.gestionar',
  solicitud: 'cuentas.gestionar',
  user: 'cuentas.gestionar',
};

export type Renglon = { id: string; quien: string; texto: string; at: Date; cuando: string };

/** «hace 5 min», «hace 1 h», o la hora si fue antes de hoy. */
export function haceCuanto(at: Date, now: Date): string {
  const min = Math.floor((+now - +at) / 60_000);
  if (min < 1) return 'ahora';
  if (studioDate(at) !== studioDate(now)) return timeLabel(studioTime(at));
  return min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h`;
}
const corto = (n: string | null) => (n ?? 'LÜMA').trim().split(/\s+/)[0];

/** Los cuatro más recientes de lo que hizo el equipo, lo que hizo la alumna desde su app y las listas pasadas. */
export async function leerUltimo(db: DbOrTx, e: Equipo, now: Date): Promise<Renglon[]> {
  const ve = (p: PermissionKey | null | undefined) => !!p && e.permissions.has(p);
  const out: Omit<Renglon, 'cuando'>[] = [];

  // 1. La bitácora (sin Soporte, como «Actividad»), con el permiso de su entidad; sin «Ver como» y juntas las repetidas.
  const audit = (await listRecentAudit(db, 40)).filter((r) => ve(PERMISO_DE_ENTIDAD[r.entity]));
  // La frase la arma `activityText` (como «Actividad»): «Dani canceló…», «Gaby pidió…» (ya trae sujeto), «La página quedó
  // publicada» (tal cual). Si empieza con el nombre de pila, se parte en quién (en negritas) y qué; si no, quién va vacío.
  for (const g of groupActivity(audit.map((r) => ({ id: r.id, action: r.action, summary: r.summary, actorName: r.actorName, createdAt: r.createdAt })), now))
    for (const i of g.items) {
      const frase = activityText({ actorName: i.actorName, summary: i.summary, action: i.action });
      const primero = corto(i.actorName);
      const conNombre = frase.startsWith(`${primero} `);
      const texto = conNombre ? frase.slice(primero.length + 1) : frase;
      out.push({ id: `a:${i.id}`, quien: conNombre ? primero : '', texto: i.times > 1 ? `${texto} (${i.times} veces)` : texto, at: i.createdAt });
    }

  if (ve('clases.ver_todas')) {
    // 2. Lo que hizo la alumna, en clases no canceladas. Quién lo hizo sale de sus movimientos de clases
    //    (`credit_movement.actor_kind`, que escriben reservar, cancelar, cambiar, cancelar una clase y las pausas):
    //    reservó, si el primer movimiento de la reserva fue suyo; canceló, si su movimiento `cancelacion` o
    //    `cancelacion_tarde` fue suyo. Así quedan fuera el equipo, Soporte, el sistema, las pausas y los cambios.
    //    Dos consultas: con una sola ordenada por `cancelledAt desc`, los vacíos van primero y llenan el tope.
    const cols = { id: booking.id, status: booking.status, createdAt: booking.createdAt, cancelledAt: booking.cancelledAt, name: student.name, startsAt: classSession.startsAt };
    const base = () => db.select(cols).from(booking).innerJoin(student, eq(student.id, booking.studentId)).innerJoin(classSession, eq(classSession.id, booking.classId));
    const nuevas = await base().where(eq(classSession.status, 'programada')).orderBy(desc(booking.createdAt)).limit(20);
    const canceladas = await base().where(and(eq(classSession.status, 'programada'), isNotNull(booking.cancelledAt))).orderBy(desc(booking.cancelledAt)).limit(20);
    const ids = [...new Set([...nuevas, ...canceladas].map((b) => b.id))];
    const movs = ids.length
      ? await db
          .select({ bookingId: creditMovement.bookingId, reason: creditMovement.reason, actorKind: creditMovement.actorKind })
          .from(creditMovement)
          .where(inArray(creditMovement.bookingId, ids))
          .orderBy(asc(creditMovement.createdAt))
      : [];
    const primero = new Map<string, string>();
    for (const m of movs) if (m.bookingId && !primero.has(m.bookingId)) primero.set(m.bookingId, m.actorKind);
    const cancelóElla = new Set(movs.filter((m) => (m.reason === 'cancelacion' || m.reason === 'cancelacion_tarde') && m.actorKind === 'alumna').map((m) => m.bookingId!));
    for (const b of nuevas) if (primero.get(b.id) === 'alumna') out.push({ id: `r:${b.id}`, quien: corto(b.name), texto: `reservó la clase de ${laHora(studioTime(b.startsAt))}`, at: b.createdAt });
    for (const b of canceladas)
      if (cancelóElla.has(b.id)) out.push({ id: `c:${b.id}`, quien: corto(b.name), texto: `canceló ${b.status === 'cancelada_tarde' ? 'tarde' : 'a tiempo'} la de ${laHora(studioTime(b.startsAt))}`, at: b.cancelledAt! });

    // 3. Las listas pasadas: un renglón por clase, a la hora de su última marca (pasar lista no va a la bitácora).
    const marcas = await db
      .select({ classId: booking.classId, at: booking.attendanceAt, quien: user.name, startsAt: classSession.startsAt })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .leftJoin(user, eq(user.id, booking.attendanceBy))
      // Lo que hace Soporte no sale (5.8).
      .where(and(isNotNull(booking.attendanceAt), or(isNull(user.id), eq(user.support, false))))
      .orderBy(desc(booking.attendanceAt))
      .limit(60);
    const vistas = new Set<string>();
    for (const m of marcas) {
      if (vistas.has(m.classId)) continue;
      vistas.add(m.classId);
      out.push({ id: `l:${m.classId}`, quien: corto(m.quien), texto: `pasó lista de ${laHora(studioTime(m.startsAt))}`, at: m.at! });
    }
  }
  return out
    .sort((a, b) => +b.at - +a.at)
    .slice(0, 4)
    .map((r) => ({ ...r, cuando: haceCuanto(r.at, now) }));
}
```

La entidad de una lista corregida es `clase` (`lista.corregir`): sale por la bitácora y también como «pasó lista»; está bien (son dos cosas distintas). Si una entidad nueva aparece en el código al ejecutar, la prueba de la entidad falla: se le pone su permiso según la regla del comentario, o `null` si es de Soporte. «La coach no lo ve»: no tiene ninguno de los tres permisos, así que sale vacío.

- [ ] **Paso 5: Correr.** `P test tests/inicio-ultimo.test.ts` → PASA. `tsc`, `lint`.

- [ ] **Paso 6: Commit.** `git add src/lib/audit.ts src/lib/activity.ts src/app/panel/inicio/actividad-texto.ts src/lib/equipo/inicio/ultimo.ts tests/inicio-ultimo.test.ts tests/inicio-actividad.test.ts` · `git commit -m "Inicio: la lectura de «Lo último» (bitácora con su frase y permiso por parte, lo que hizo la alumna según quién movió la reserva y las listas pasadas)"`

---

### Tarea 8: La semana de la coach

Spec, 5.9, como la aprobó el usuario el 2026-12-07: la **semana de calendario, de lunes a domingo**, con HOY marcado y los días que ya pasaron, como el dibujo (`fuente\libre-d.js`, `semanaCoach`: «Tu semana · N clases», siete píldoras con el número de clases del día y la frase «Das clase el lunes en la mañana y …»). Una sola consulta propia, sin `diaParaEquipo` y sin esperar a la 2b.

**Files:**
- Modify: `src/lib/equipo/inicio/fechas.ts` (`nombreDelDia`)
- Create: `src/lib/equipo/inicio/semana.ts`
- Modify: `src/lib/equipo/inicio/textos.ts` (`DiaCoach`, `fraseSemana`, `tituloSemana`: los usa la vista de cliente de la tarea 13)
- Test: `tests/inicio-semana.test.ts`

- [ ] **Paso 1: Si la 2b ya está unida**, revisar su lectura de la semana (`grep -rn "export async function" src/lib/equipo`, la que lea la semana). La spec parte 1 la pide de lunes a sábado, así que lo normal es que no sirva y se quede la consulta propia. Solo si da, de lunes a domingo, las clases de una coach con su hora y respeta `clases.ver_propias`, `leerSemanaCoach` la llama y arma de ahí su forma (número de mañana y de tarde por día); la prueba de abajo no cambia.

- [ ] **Paso 2: Prueba.**

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { leerSemanaCoach } from '@/lib/equipo/inicio/semana';
import { fraseSemana, tituloSemana } from '@/lib/equipo/inicio/textos';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

describe('la semana de la coach', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });
  it('de lunes a domingo con HOY, mañana y tarde por día, sin canceladas ni las de otra coach; sin «ver sus clases», null', async () => {
    const studio = await makeStudio(db);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-07', '09:00'); // lunes, ya pasó: cuenta
    await makeClass(db, studio, '2026-12-09', '09:00');
    await makeClass(db, studio, '2026-12-09', '18:00');
    await makeClass(db, studio, '2026-12-13', '19:00'); // domingo
    await makeClass(db, studio, '2026-12-14', '09:00'); // el lunes que sigue: fuera
    await cancelClass(db, SISTEMA, { classId: await makeClass(db, studio, '2026-12-10', '09:00') }, at('2026-12-08', '10:00'));
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const deRoss = await makeClass(db, studio, '2026-12-11', '09:00');
    await db.update(classSession).set({ coachId: ross.id }).where(eq(classSession.id, deRoss));
    const s = await leerSemanaCoach(db, coach, at('2026-12-09', '07:00')); // miércoles
    expect(s?.map((d) => [d.dia, d.hoy, d.manana, d.tarde])).toEqual([
      ['2026-12-07', false, 1, 0], ['2026-12-08', false, 0, 0], ['2026-12-09', true, 1, 1], ['2026-12-10', false, 0, 0],
      ['2026-12-11', false, 0, 0], ['2026-12-12', false, 0, 0], ['2026-12-13', false, 0, 1],
    ]);
    expect(fraseSemana(s!)).toBe('Das clase el lunes en la mañana, el miércoles en la mañana y en la tarde y el domingo en la tarde.');
    expect(tituloSemana(s!)).toBe('Tu semana · 4 clases');
    expect(await leerSemanaCoach(db, await makeEquipo(db, 'recepcion'), at('2026-12-09', '07:00'))).toBeNull();
  });
  it('el domingo a las 23:30 de Cancún (ya lunes en UTC) sigue siendo su semana, con HOY en el domingo', async () => {
    const studio = await makeStudio(db);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const s = await leerSemanaCoach(db, coach, at('2026-12-13', '23:30'));
    expect(s?.[0].dia).toBe('2026-12-07');
    expect(s?.[6]).toMatchObject({ dia: '2026-12-13', hoy: true });
  });
  it('sin clases en la semana, sin frase; una sola clase, en singular', () => {
    expect(fraseSemana([{ dia: '2026-12-07', hoy: true, manana: 0, tarde: 0 }])).toBeNull();
    expect(tituloSemana([{ dia: '2026-12-07', hoy: true, manana: 1, tarde: 0 }])).toBe('Tu semana · 1 clase');
  });
});
```

Si `makeEquipo(db, 'recepcion')` trae `clases.ver_propias` en su plantilla, usar una persona con `permissions: ['clases.ver_todas']` para el caso de null.

- [ ] **Paso 3: Correr y ver que falla**, luego **`nombreDelDia`** en `src/lib/equipo/inicio/fechas.ts` (junto a `diaConNumero`): `export const nombreDelDia = (date: string) => DIAS[weekdayOf(date)];` y **`semana.ts`**:

```ts
import { and, eq, gte, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';
import type { Equipo } from '../acceso';
import type { DiaCoach } from './textos';

/** El corte de mañana y tarde es el de la app de la alumna (`turnoOf`, `src/lib/alumna/horario.ts`): antes de las 14:00. */
const deManana = (hhmm: string) => Number(hhmm.slice(0, 2)) < 14;

/**
 * Su semana de calendario, de lunes a domingo (con los días que ya pasaron), solo con `clases.ver_propias`; null sin
 * ese permiso. Solo sus clases y sin las canceladas. Una sola consulta.
 */
export async function leerSemanaCoach(db: DbOrTx, e: Equipo, now: Date): Promise<DiaCoach[] | null> {
  if (!e.permissions.has('clases.ver_propias')) return null;
  const hoy = studioDate(now);
  const lunes = addDays(hoy, -weekdayOf(hoy));
  const dias = Array.from({ length: 7 }, (_, i) => addDays(lunes, i));
  const rows = e.coachId
    ? await db
        .select({ localDate: classSession.localDate, startsAt: classSession.startsAt })
        .from(classSession)
        .where(and(eq(classSession.coachId, e.coachId), eq(classSession.status, 'programada'), gte(classSession.localDate, dias[0]), lte(classSession.localDate, dias[6])))
    : [];
  return dias.map((dia) => {
    const del = rows.filter((r) => r.localDate === dia).map((r) => studioTime(r.startsAt));
    return { dia, hoy: dia === hoy, manana: del.filter(deManana).length, tarde: del.filter((t) => !deManana(t)).length };
  });
}
```

Y en **`textos.ts`** (sumar arriba `import { nombreDelDia } from './fechas';`; `fechas.ts` es pura):

```ts
/** Un día de la semana de la coach: cuántas clases da en la mañana y en la tarde. */
export type DiaCoach = { dia: string; hoy: boolean; manana: number; tarde: number };

/** «Tu semana · 4 clases», en singular con una (segunda revisión, N7). */
export const tituloSemana = (dias: DiaCoach[]) =>
  `Tu semana · ${plural(dias.reduce((n, d) => n + d.manana + d.tarde, 0), 'clase', 'clases')}`;

const junta = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** «Das clase el lunes en la mañana y el jueves en la tarde.», como el dibujo. Sin clases, null (sale el vacío). */
export function fraseSemana(dias: DiaCoach[]): string | null {
  const partes = dias
    .filter((d) => d.manana || d.tarde)
    .map((d) => `el ${nombreDelDia(d.dia)} en la ${d.manana && d.tarde ? 'mañana y en la tarde' : d.manana ? 'mañana' : 'tarde'}`);
  return partes.length ? `Das clase ${junta(partes)}.` : null;
}
```

El título es `tituloSemana` («Tu semana · N clases», con N la suma de mañana y tarde de los siete días; «1 clase» con una); sin ninguna, el vacío de la spec («No tienes clases esta semana.», propuesta).

- [ ] **Paso 4: Correr.** `P test tests/inicio-semana.test.ts tests/inicio-fechas.test.ts` → PASAN. `tsc`, `lint`.

- [ ] **Paso 5: Commit.** `git add src/lib/equipo/inicio/fechas.ts src/lib/equipo/inicio/semana.ts src/lib/equipo/inicio/textos.ts tests/inicio-semana.test.ts` · `git commit -m "Inicio: la semana de la coach (de lunes a domingo, una sola consulta)"`

---

### Tarea 9: «No se ha enterado», «Ya se enteró», «Ya lo vi» y las acciones

Spec, secciones 6 y 8.

**Files:**
- Create: `src/lib/equipo/inicio/no-se-entero.ts`, `src/app/panel/inicio/actions.ts`
- Test: `tests/inicio-no-se-entero.test.ts`, `tests/pg/inicio.pg.test.ts`

- [ ] **Paso 1: Prueba.**

```ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, notification, studentNotification } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { enterada, leerNoSeEntero, yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let llena: Filled[];
let avisoId: string;
const NOW = at('2026-12-09', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  const cls = await makeClass(db, studio, '2026-12-09', '19:00');
  llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
  await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '09:00'));
  await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
  // Solo el de «se canceló»: `book` también le dejó el de «reserva hecha».
  [{ id: avisoId }] = await db.select({ id: studentNotification.id }).from(studentNotification).where(and(eq(studentNotification.studentId, llena[0].studentId), eq(studentNotification.kind, 'clase_cancelada')));
});

describe('la hoja', () => {
  it('trae a la alumna, su teléfono y lo que pasó; no a quien no puede', async () => {
    const r = await leerNoSeEntero(db, await makeEquipo(db, 'recepcion'), { avisoId }, NOW);
    expect(r).toMatchObject({ avisoId, que: 'clase_cancelada', alumna: { id: llena[0].studentId }, clase: { time: '19:00' } });
    await expect(leerNoSeEntero(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { avisoId }, NOW)).rejects.toThrow();
  });
});

describe('«Ya se enteró»', () => {
  it('escribe en la bitácora una sola vez y nunca toca el leído de la alumna', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: true });
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: false }); // ya estaba quitada: no pasa nada
    const renglones = await db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)));
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ entity: 'student_notification', actorId: rec.id });
    const [n] = await db.select({ readAt: studentNotification.readAt }).from(studentNotification).where(eq(studentNotification.id, avisoId));
    expect(n.readAt).toBeNull();
  });
  it('sin permiso, error; con la clase ya empezada, no hace nada', async () => {
    await expect(yaSeEntero(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { avisoId }, NOW)).rejects.toThrow();
    expect(await yaSeEntero(db, await makeEquipo(db, 'recepcion'), { avisoId }, at('2026-12-09', '19:00'))).toEqual({ hecho: false });
  });
});

describe('«Ya lo vi»', () => {
  it('marca leídos todos los avisos propios de esa clase y solo los suyos', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '11:00' }, NOW);
    const [uno] = await db.select({ id: notification.id }).from(notification).where(eq(notification.userId, coach.id));
    await enterada(db, coach, { avisoId: uno.id }, NOW);
    expect((await db.select().from(notification).where(eq(notification.userId, coach.id))).every((n) => n.readAt !== null)).toBe(true);
    const otra = await makeEquipo(db, 'duena');
    await expect(enterada(db, otra, { avisoId: uno.id }, NOW)).resolves.toEqual({ hecho: false });
  });
});
```

- [ ] **Paso 2: Correr y ver que falla.** `P test tests/inicio-no-se-entero.test.ts` → FALLA.

- [ ] **Paso 3: `no-se-entero.ts`.**

```ts
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { auditLog, booking, classSession, notification, student, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { logAudit } from '@/lib/audit';
import { laHora, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { SIN_PERMISO, type Equipo } from '../acceso';
import { TIPOS_AVISO_CLASE, entregaDeAvisos, refDeLaClave, type TipoAvisoClase } from '../entrega';

const PUEDEN = ['clases.cancelar', 'clases.mover', 'clases.coach', 'reservas.alumnas'] as const;
const QUE: Record<TipoAvisoClase, string> = { clase_cancelada: 'cancelada', clase_movida: 'que se movió', coach_cambiada: 'que cambió de coach', espera_movida: 'que se movió' };

export type NoSeEntero = {
  avisoId: string;
  que: TipoAvisoClase;
  alumna: { id: string; name: string; lastName: string; phone: string | null };
  clase: { id: string; localDate: string; time: string; startsAt: Date; coach: string; movidaDe: string | null };
};

/** Un aviso de clase que sigue en «no le llegó», sin abrir, sin «Ya se enteró» y con la clase por empezar; si no, null. */
async function una(db: DbOrTx, e: Equipo, avisoId: string, now: Date): Promise<NoSeEntero | null> {
  if (!PUEDEN.some((p) => e.permissions.has(p))) throw new UserFacingError(SIN_PERMISO);
  if (!isUuid(avisoId)) return null;
  const [n] = await db.select().from(studentNotification).where(and(eq(studentNotification.id, avisoId), inArray(studentNotification.kind, [...TIPOS_AVISO_CLASE])));
  if (!n) return null;
  const ref = refDeLaClave(n.dedupeKey);
  const [deReserva] = await db.select({ classId: booking.classId }).from(booking).where(sql`${booking.id}::text = ${ref}`);
  const [deFila] = deReserva ? [] : await db.select({ classId: waitlistEntry.classId }).from(waitlistEntry).where(sql`${waitlistEntry.id}::text = ${ref}`);
  const classId = deReserva?.classId ?? deFila?.classId;
  if (!classId) return null;
  const [c] = await db.select().from(classSession).where(eq(classSession.id, classId));
  if (!c || c.startsAt <= now) return null;
  const [ya] = await db.select({ id: auditLog.id }).from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)));
  if (ya) return null;
  const x = (await entregaDeAvisos(db, e, { classId, tipo: n.kind as TipoAvisoClase }, now)).find((y) => y.avisoId === avisoId);
  if (!x || x.estado !== 'no_le_llego' || x.leido) return null;
  const [coach] = await db.select({ name: teamMember.name }).from(teamMember).where(eq(teamMember.id, c.coachId));
  return {
    avisoId, que: n.kind as TipoAvisoClase, alumna: x.alumna,
    clase: { id: c.id, localDate: c.localDate, time: studioTime(c.startsAt), startsAt: c.startsAt, coach: coach ? coachShortName(coach.name) : '', movidaDe: c.movedFrom ? studioTime(c.movedFrom) : null },
  };
}

/**
 * La hoja «no se ha enterado». Si ya no aplica, lanza «Ya no hace falta avisarle.»: la pantalla cierra la hoja, enseña
 * ese texto y quita la tarjeta (spec, sección 6).
 */
export async function leerNoSeEntero(db: DbOrTx, e: Equipo, input: { avisoId: string }, now: Date): Promise<NoSeEntero> {
  const r = await una(db, e, input.avisoId, now);
  if (!r) throw new UserFacingError('Ya no hace falta avisarle.');
  return r;
}

/**
 * «Ya se enteró»: un renglón en la bitácora (`aviso.enterada`, sobre el aviso de la alumna) que quita la tarjeta para todo
 * el equipo. Nunca toca el `readAt` de la alumna. En una transacción con un candado por aviso: si dos lo tocan a la vez,
 * queda un renglón. Si ya no aplica, no hace nada.
 */
export async function yaSeEntero(db: Db, e: Equipo, input: { avisoId: string }, now: Date): Promise<{ hecho: boolean }> {
  if (!isUuid(input.avisoId)) return { hecho: false }; // antes del candado: basura no toma candados
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`aviso.enterada:${input.avisoId}`}))`);
    const r = await una(tx, e, input.avisoId, now);
    if (!r) return { hecho: false };
    await logAudit(tx, {
      actorId: e.id, action: 'aviso.enterada', entity: 'student_notification', entityId: r.avisoId,
      summary: `Le avisó a ${r.alumna.name} de la clase ${QUE[r.que]} de ${laHora(r.clase.time)}`,
    });
    return { hecho: true };
  });
}

/** «Ya lo vi»: marca leídos todos los avisos propios de la misma clase que ese. Solo los suyos. */
export async function enterada(db: DbOrTx, e: Equipo, input: { avisoId: string }, now: Date): Promise<{ hecho: boolean }> {
  if (!isUuid(input.avisoId)) return { hecho: false };
  const [n] = await db.select({ refId: notification.refId }).from(notification).where(and(eq(notification.id, input.avisoId), eq(notification.userId, e.id)));
  if (!n?.refId) return { hecho: false };
  await db.update(notification).set({ readAt: now }).where(and(eq(notification.userId, e.id), eq(notification.refId, n.refId), isNull(notification.readAt)));
  return { hecho: true };
}
```

Revisar los nombres: `UserFacingError` (`src/lib/errors.ts`), `classSession.movedFrom`; importar `teamMember` de `@/db/schema` y `coachShortName` de `@/lib/booking/coach-name` (la hoja dice «Mary Tere», no el nombre completo). `student` se importa solo si se usa.

- [ ] **Paso 4: Correr.** `P test tests/inicio-no-se-entero.test.ts` → PASA.

- [ ] **Paso 5: Postgres real, dos a la vez.** Crear `tests/pg/inicio.pg.test.ts` con el encabezado de `tests/pg/booking.pg.test.ts` (`startRealPostgres`) y un caso: con un aviso en «no le llegó», `Promise.all([yaSeEntero(ctx.db, a, …), yaSeEntero(ctx.db, b, …)])` da un `hecho: true` y un `hecho: false`, y en la bitácora queda un solo renglón. `P test:pg` → PASA.

- [ ] **Paso 6: Las acciones.** Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md`. Crear `src/app/panel/inicio/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { leerCelebrar } from '@/lib/equipo/inicio/celebrar';
import { clasesDeHoy } from '@/lib/equipo/inicio/hoy';
import { enterada, leerNoSeEntero, yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { leerSemanaCoach } from '@/lib/equipo/inicio/semana';
import { leerTeEsperan } from '@/lib/equipo/inicio/te-esperan';
import { leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { entrada, id, runEquipoAction, runEquipoRead } from '@/lib/equipo/sesion';

/*
 * Acciones del Inicio. Leer usa a la persona que se ve («Ver como» incluido); «Ya se enteró» y «Ya lo vi» usan la cuenta
 * real y no escriben en «Ver como» (`runEquipoAction`). Sin `export type`: un archivo 'use server' solo exporta funciones.
 */

const avisoSchema = z.object({ avisoId: id });
const refrescar = <T,>(r: ActionResult<T>) => {
  // 'layout': el número de la campana sale de `countUnread` en `src/app/panel/layout.tsx`; con solo la página no baja.
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function yaSeEnteroAction(input: { avisoId: string }) {
  return refrescar(await runEquipoAction(async (e) => yaSeEntero(db, e, entrada(avisoSchema, input), new Date())));
}

export async function enteradaAction(input: { avisoId: string }) {
  return refrescar(await runEquipoAction(async (e) => enterada(db, e, entrada(avisoSchema, input), new Date())));
}

export async function noSeEnteroAction(input: { avisoId: string }) {
  return runEquipoRead(async (e) => leerNoSeEntero(db, e, entrada(avisoSchema, input), new Date()));
}

/** «Intentar de nuevo» de una sección: vuelve a pedir solo la suya. */
export async function inicioSeccionAction(seccion: string) {
  return runEquipoRead(async (e) => {
    const now = new Date();
    switch (seccion) {
      case 'te-esperan':
        return leerTeEsperan(db, e, now);
      case 'celebrar':
        return leerCelebrar(db, e, now);
      case 'clases':
        return clasesDeHoy(db, e, now);
      case 'seguimiento': // lee lo mismo que «numeros», pero se dibuja con su propia vista (segunda revisión, N5)
      case 'numeros':
        return leerNumeros(db, e, now);
      case 'ultimo':
        return leerUltimo(db, e, now);
      case 'semana':
        return leerSemanaCoach(db, e, now);
      default:
        throw new Error(`Sección desconocida: ${seccion}`);
    }
  });
}
```

Si `ActionResult` no tiene `ok` (`grep -n "export type ActionResult" src/lib/action-result.ts`), usar el `refrescar` de `src/app/panel/clases/actions.ts` tal cual. Si `id` de `sesion.ts` no acepta un uuid como `avisoId`, usar `z.string().uuid()`.

- [ ] **Paso 7: «Ver como» no escribe.** En `tests/equipo-acciones.test.ts` (que ya prueba con la sesión simulada que `runEquipoAction` no escribe en «Ver como»), sumar el caso: con «Ver como» puesto, `yaSeEnteroAction` no deja renglón en la bitácora y `enteradaAction` no cambia `readAt`. Copiar la forma de simular la sesión del caso que ya existe.

- [ ] **Paso 8: Correr todo lo del servidor.** `P test` completo (sin comodines: PowerShell no los expande) → PASA; `P test:pg`; `tsc`, `lint`.

- [ ] **Paso 9: Commit.** `git add src/lib/equipo/inicio/no-se-entero.ts src/app/panel/inicio/actions.ts tests/inicio-no-se-entero.test.ts tests/pg/inicio.pg.test.ts tests/equipo-acciones.test.ts` · `git commit -m "Inicio: la hoja «no se ha enterado», «Ya se enteró» (bitácora, una sola vez), «Ya lo vi» y las acciones"`

- [ ] **Paso 10: Revisión del servidor** en agente aparte (Opus, high), contra las secciones 4 a 9 de la spec, antes de pasar a las pantallas. Corregir lo que salga.

---

## Pantallas (tareas 10 a 16)

**Antes de la tarea 10:**

- [ ] Las piezas comunes del plan de Hoy y Clases, la 2c y la 3d (paso 3) están unidas a `reservas-2`, y se trajo `reservas-2` a esta rama. Si falta una, parar y avisar.
- [ ] Ubicar los nombres reales de las piezas comunes (`grep -rn "export function" src/components/panel src/components/kit | Select-String -Pattern "Hoja|Boleto|Listo|Cargando|Forma"`): la hoja D-33, el boleto de la clase, el «Listo» y la forma de cargando. Son `HojaD33`, `BoletoClase`, `avisarListo(texto, deshacer?, hecho?)` (`listo.ts`; es una función, no un hook) y `Forma`.
- [ ] Armar el dibujo y sus capturas: `node C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\herramientas\arma.cjs p4`, luego `node C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\herramientas\prueba-p4.cjs <carpeta-del-scratchpad>\p4` (deja una captura por página y estado: `inicio-cel-*.png`, `inicio-pc-*.png`, `celebra-*`). Las páginas que no salgan con el estado que hace falta (Recepción, Coach, «Cargando», «No se pudo cargar», «Hoy nadie») se abren a mano en `p4-pantallas.html` con sus controles («Quién la ve», «A quién celebrar», «A quién dar seguimiento», «Estado»).
- [ ] **El CSS del dibujo**, en este orden de capas (`arma.cjs`): `fuente\libre-linea.css`, `libre-c.css`, `libre-d.css`, `p1-linea.css`, `p2-linea.css`, `p3-linea.css`, `p4-linea.css`. Las tablas de cada tarea dan las reglas principales; antes de programar una pieza, leer sus reglas en esos archivos (`Select-String -Path <css> -Pattern "\.d-ban|\.d-tj"`, por ejemplo) y tomar de ahí cualquier valor que la tabla no traiga. Variables: `--fondo:#f9f3e8`, `--tj:#fff`, `--tj-sombra:0 4px 24px rgba(178,102,90,.06)`, `--radio:24px`, `--arena:#e3dbc9`, `--ca:#2c2c2c`, `--ti:#9c5449`, `--rojo:#a23b2d`; `--t2`, `--ln`, `--ln2`, `--hueso` y `--cv` en `libre-linea.css` (renglones 7 a 30). Letra: Outfit 400 16px/1.4; títulos en Young Serif 400.

**La comprobación visual de cada tarea de pantalla** (antes de su revisión):

1. Correr las capturas de la app (tarea 10, paso 6, arma el archivo): `$env:E2E_PORT='3110'; $env:CAPTURAS='1'; P exec playwright test tests/e2e/capturas-inicio.spec.ts --project=preparar --project=telefono --project=computadora` → `fidelidad/inicio/<ancho>/<estado>.png` a 390, 1024, 1280 y 1440.
2. Ponerlas junto a la página del dibujo (390 con `inicio-cel`; 1024, 1280 y 1440 con `inicio-pc`) y mirarlas a ojo: espacios, tamaños, colores, letras, orden y qué sale y qué no.
3. Anotar en el commit lo que no coincide y por qué (accesibilidad o lo que la spec dice distinto); todo lo demás se arregla en el código, no en la captura.
4. A 1024 y 1440 (el dibujo es de 1280): nada cortado, encimado ni tapado; si no cabe, se quita primero lo secundario (`DESIGN_RULES.md` §6). **A 1024, con el menú abierto (232)**: en computadora el menú nace completo en cualquier ancho y ya no se achica solo (D-46; spec parte 1, sección 4); el contenido pierde 136.

---

### Tarea 10: La página, cargando y error, foto y saludo

Spec, 3 y 5.1. **Dibujo:** bloque 4, p1 (`inicio-cel`) y p2 (`inicio-pc`), controles «Quién la ve» y «Estado».

**Files:**
- Modify: `src/app/panel/page.tsx` (completo)
- Create: `src/app/panel/inicio/seccion.tsx` (cliente: error de sección e «Intentar de nuevo»), `src/app/panel/inicio/saludo.tsx`, `src/app/panel/inicio/error-del-dia.tsx`, `src/app/panel/inicio/formas.tsx`
- Modify: `tests/e2e/inicio.spec.ts` (ya existe: prueba el Inicio de producción; **se reemplaza** entero)
- Create: `tests/e2e/capturas-inicio.spec.ts`
- Modify: `scripts/e2e-prepare.ts` (los datos del Inicio), `tests/e2e/preparar.setup.ts` (la sesión de `coach-inicio@prueba.mx`), `tests/e2e/helpers.ts` (`COACH_INICIO`)

- [ ] **Paso 1: Los datos de prueba.** En `scripts/e2e-prepare.ts`, sumar (con las funciones que ese archivo ya usa para crear alumnas, paquetes y reservas) lo que hace falta para ver cada pieza con datos: hoy, una alumna que cumple años y viene (con celular), otra que cumple y no viene (con celular), una en su primera clase, una cuya clase de hoy es su número 10; una pausa en revisión; una clase de esta noche cancelada con un aviso en «no le llegó» (entregado, correo y app `apagado`); para la coach del Inicio, una clase de mañana movida (aviso en su campana sin leer) y una clase suya de hoy con la lista abierta y sin marcar; dos alumnas con paquete por vencer en 3 días y una muestra tomada sin paquete. Todo con fechas relativas a hoy (como el resto del archivo), para que pase a cualquier hora con `test:e2e:hora`.

**No tocar a `coach@prueba.mx`:** `tests/e2e/avisos.spec.ts:42` espera «Avisos, 2 sin leer» para esa cuenta (ligada a la ficha de Gaby, `scripts/e2e-prepare.ts:66`), y con la tarea 2 cualquier clase suya cancelada o movida le suma un aviso. Lo de la coach del Inicio va en **otra cuenta de coach**: `coach-inicio@prueba.mx`, nombre **«Coach Inicio»**, plantilla `coach`, con su `account` de contraseña como el bucle de cuentas que ya tiene `e2e-prepare.ts`, ligada a la ficha **«Valeria de Santiago Ruiz»** (la única de instructora que no usan otras pruebas: Gaby es de `coach@`, Vero y Mary Tere las vuelve a ligar `contenido.spec.ts` a media corrida, y Andrea y Angelia son `coaches2d`, que dan casi todas las clases de las pruebas de la alumna); su `storageState` en `preparar.setup.ts` y `COACH_INICIO` en `helpers.ts`. Se liga **antes** de `refreshStartupPublication`. El nombre no puede llevar «Coach Prueba»: `contenido.spec.ts`, `cuenta.spec.ts` y `solicitudes.flujo.ts` buscan `/Coach Prueba/` y con dos coincidencias Playwright falla en modo estricto. Sus clases de hoy y de mañana no pueden caer a la misma hora que otra clase programada (`class_session_start_idx` es único sobre `starts_at`): tomar la hora con `coachDelTurno` o una hora libre del día. Al ejecutar, comprobar con `grep -rn "Valeria" tests/e2e scripts/e2e-prepare.ts` que ninguna prueba cuente las clases, los avisos o la cuenta de esa ficha (hoy solo `contenido.spec.ts` la mueve de lugar en Equipo, que no la toca); si alguna choca, parar y avisar antes de crear otra ficha (una ficha nueva cambia la lista de Equipo que cuentan las pruebas de contenido). La clase cancelada de esta noche es de una coach **sin cuenta** (Andrea o Angelia). Así `coach@prueba.mx` sigue con sus 2 avisos. Las pruebas que gastan estado («Ya lo vi», «Ya se enteró») corren solo en el proyecto `computadora` (como `avisos.spec.ts`), porque los dos proyectos corren en paralelo sobre la misma base.

- [ ] **Paso 2: La prueba de navegador (falla).** **Reemplazar** `tests/e2e/inicio.spec.ts` (hoy prueba el Inicio de producción, 101 renglones). Su caso de la coach («Mi perfil… Cómo llega tu cambio») se pasa a la prueba de `/panel/mi-perfil` si esa pantalla lo sigue enseñando, o se quita; se dice en el commit. Queda así:

```ts
import { expect, test } from '@playwright/test';
import { COACH_INICIO, DUENA, visit } from './helpers';

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });
  test('el saludo con la frase del día y las secciones en su orden', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Buenos días|Buenas tardes|Buenas noches), Ximena\.$/);
    await expect(page.getByText(/clases? · van \d+ de \d+ lugares|Hoy hay \d+ clases?|Hoy no hay clases\./)).toBeVisible();
    for (const t of ['Te esperan', 'Hacer algo']) await expect(page.getByRole('heading', { name: new RegExp(`^${t}`) })).toBeVisible();
  });
});

test.describe('Coach', () => {
  test.use({ storageState: COACH_INICIO });
  test('sin números ni seguimiento', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('heading', { name: /^Para seguimiento/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Cómo va el estudio' })).toHaveCount(0);
  });
});
```

Si `helpers` no exporta `DUENA` y `visit`, tomarlos de donde los importa `tests/e2e/capturas-panel.spec.ts`. `$env:E2E_PORT='3110'; P test:e2e tests/e2e/inicio.spec.ts` → FALLA (el Inicio de producción no tiene ese saludo).

- [ ] **Paso 3: La página.** Leer antes en `node_modules/next/dist/docs/01-app/` lo de `Suspense` y streaming. `src/app/panel/page.tsx`:

```tsx
import { Suspense } from 'react';
import { db } from '@/db';
import { requireMember } from '@/lib/session';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { leerSaludo } from '@/lib/equipo/inicio/saludo';
import { ErrorDelDia } from './inicio/error-del-dia';
import { FormaSeccion } from './inicio/formas';
import { Saludo } from './inicio/saludo';
import { SeccionTeEsperan, SeccionHacerAlgo, SeccionCelebrar, SeccionClases, SeccionSeguimiento, SeccionNumeros, SeccionUltimo, SeccionSemana } from './inicio/secciones';

/*
 * El Inicio (spec del panel, parte 2, sección 5). Cada pieza pide su dato por su lado y carga y falla sola; si falla lo
 * del día (el saludo), sale el error de página. En celular las columnas se deshacen (`display: contents`) y cada pieza
 * toma su lugar con `order`; en computadora son dos columnas (izquierda flexible, derecha de 372 px).
 */
export default async function InicioPage() {
  await requireMember(); // cada página verifica; el layout no basta
  const now = new Date();
  const s = await runEquipoRead(async (e) => ({ saludo: await leerSaludo(db, e, now), permisos: [...e.permissions] }));
  if (!s.ok) return <ErrorDelDia />;
  const { saludo, permisos } = s.data;
  const p = new Set(permisos);
  const estudio = saludo.quien === 'estudio';
  const coach = saludo.quien === 'coach';
  return (
    <div className="flex flex-col gap-[var(--ini-gap)] [--ini-gap:16px] lg:[--ini-gap:24px]">
      <Saludo saludo={saludo} />
      <div className="flex flex-col gap-[var(--ini-gap)] lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start lg:gap-6">
        {/* Orden de lectura: el DOM sigue las dos columnas de computadora; en celular `order` cambia la vista (abajo). */}
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <Pieza orden="order-1"><SeccionTeEsperan /></Pieza>
          <Pieza orden="order-3"><SeccionCelebrar /></Pieza>
          {(estudio || coach) && <Pieza orden="order-4"><SeccionClases quien={saludo.quien} /></Pieza>}
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <Pieza orden="order-2"><SeccionHacerAlgo permisos={permisos} /></Pieza>
          {p.has('alumnas.ver') && <Pieza orden="order-5"><SeccionSeguimiento /></Pieza>}
          {estudio && <Pieza orden="order-6"><SeccionNumeros /></Pieza>}
          {estudio && <Pieza orden="order-7" soloPc><SeccionUltimo /></Pieza>}
          {coach && <Pieza orden="order-5"><SeccionSemana /></Pieza>}
        </div>
      </div>
    </div>
  );
}

function Pieza({ orden, soloPc, children }: { orden: string; soloPc?: boolean; children: React.ReactNode }) {
  return (
    <div className={`${orden} lg:order-none ${soloPc ? 'hidden lg:block' : ''}`}>
      <Suspense fallback={<FormaSeccion />}>{children}</Suspense>
    </div>
  );
}
```

**Orden de lectura en celular (revisión aparte, M9):** con `display: contents` y `order`, el lector de pantalla y el tabulador siguen el DOM (columna izquierda y luego derecha), no el orden a la vista del celular. Se deja así a propósito: cada pieza es una sección independiente con su título, así que el orden no cambia el sentido (WCAG 1.3.2), y ponerla en una rejilla de dos columnas con el DOM en orden de celular amarraría la altura de las filas de las dos columnas (huecos bajo la pieza más corta). En la comprobación visual de la tarea 16 se recorre el Inicio de celular con el tabulador; si resulta confuso, se le pregunta al usuario antes de cambiarlo.

Cada `SeccionX` (en `src/app/panel/inicio/secciones.tsx`, componentes de servidor que se llenan en las tareas 11 a 14) hace `const r = await runEquipoRead((e) => leerX(db, e, new Date()))`; «Para seguimiento» y «Cómo va el estudio» leen lo mismo: piden `unaVez('numeros:' + e.id, () => leerNumeros(db, e, now))` (de `@/lib/equipo/inicio/hoy`), para que `cuentasFiltros` corra una vez por petición; con error devuelve `<ErrorDeSeccion seccion="x" titulo="…" />`; vacía devuelve `null` (salvo «Te esperan», que enseña su vacío). En esta tarea, cada una devuelve `null` salvo el saludo. El orden de celular es el de la spec (5, tabla «El orden»); el de la coach en celular pone su semana después de sus clases (`order-5`). Si el ancho de «computadora» del panel no es `lg` (1024), usar el corte que use el armazón (`grep -rn "lg:\|min-width: 1024" src/components/shell/shell.tsx`).

- [ ] **Paso 4: Saludo, cargando y error.**

`src/app/panel/inicio/saludo.tsx` (servidor): la foto de portada que ya usa el Inicio de producción (la misma fuente que `Portada` en `src/app/panel/inicio/portada.tsx`: copiar de ahí cómo arma la imagen; `Portada` se borra en la tarea 16), con el saludo en `<h1>` («Buenos días, Ximena.»), la fecha arriba (`.d-et`) y la frase (`fraseSaludo`, `'cel'` y `'pc'`, una oculta en cada ancho; sin frase si `quien === 'otro'`). En computadora, la campana va en su renglón arriba de la foto, con la barra «Buscar o ir a…» al centro de ese mismo renglón (D-45 y D-46) y la campanita que solo se mueve con avisos sin leer (D-48): todo lo pone el armazón de la 3d (spec parte 1, sección 4); si no, se deja anotado. El saludo no se mueve por eso: la barra va arriba, en el renglón de la campana.

`error-del-dia.tsx`: el error de página del dibujo (`INI_ERR`): ícono, «No pudimos cargar tu día», «Revisa tu internet y vuelve a intentar.» e «Intentar de nuevo» (cliente: `router.refresh()`).

`formas.tsx`: `FormaSeccion` (la forma de cargando de las piezas comunes, `Forma`, con el alto de una tarjeta) y `FormaDelDia` (el saludo y «Cargando tu día…», `.c-car`). Crear `src/app/panel/loading.tsx` con `FormaDelDia` si no hay otro `loading` del panel que la tape; si lo hay, ponerla como `fallback` de un `Suspense` alrededor del saludo.

`seccion.tsx` (cliente):

```tsx
'use client';
import { useState, useTransition } from 'react';
import { inicioSeccionAction } from './actions';
import { VISTAS, type Seccion } from './vistas';

/** Una sección que falló: un renglón con el error e «Intentar de nuevo», que vuelve a pedir solo la suya (spec, 3). */
export function ErrorDeSeccion({ seccion, titulo, mensaje }: { seccion: Seccion; titulo: string; mensaje: string }) {
  const [datos, setDatos] = useState<unknown>(undefined);
  const [error, setError] = useState(mensaje);
  const [pendiente, empezar] = useTransition();
  if (datos !== undefined) {
    const Vista = VISTAS[seccion];
    return <Vista datos={datos as never} />;
  }
  return (
    <section aria-labelledby={`ini-${seccion}`}>
      <h2 id={`ini-${seccion}`} className="font-serif text-[20px] leading-[1.2]">{titulo}</h2>
      <p role="alert" className="mt-2 flex items-center justify-between gap-3 text-[14px] text-[var(--t2)]">
        {error}
        <button
          type="button"
          className="text-[14px] font-medium underline decoration-[var(--ln2)] underline-offset-4"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              const r = await inicioSeccionAction(seccion);
              if (r.ok) setDatos(r.data);
              else setError(r.message);
            })
          }
        >
          Intentar de nuevo
        </button>
      </p>
    </section>
  );
}
```

`vistas.ts` (cliente) junta, por sección, el componente que dibuja sus datos (`VISTAS = { 'te-esperan': TeEsperan, … }`); cada tarea siguiente suma el suyo. `Seccion` es la unión de las claves de `inicioSeccionAction` (`'te-esperan' | 'celebrar' | 'clases' | 'seguimiento' | 'numeros' | 'ultimo' | 'semana'`): «Para seguimiento» y «Cómo va el estudio» leen lo mismo pero cada una tiene su clave y su vista, para que el «Intentar de nuevo» de una no dibuje la otra. Todo lo que `vistas.ts` junta llega al navegador: esas vistas siguen la regla «Lo que llega al navegador» (solo tipos de los archivos que leen la base; frases de `textos.ts`). El error de `ActionResult` viene en `r.message` (`src/lib/action-result.ts:8`).

Valores (de `libre-d.css`; confirmar en el CSS):

| Pieza | Celular | Computadora |
|---|---|---|
| Foto (`.d-ban`) | Variante elegida `foto:'baja', letra:'centro'` (`p4-linea-conf.js:20`): `.d-ban.f-baja{min-height:132px}` (`libre-d.css:423`) y `.d-ban.ce` (`:551-552`): letras al centro y velo `rgba(44,44,44,.46)`; foto `center 40%/cover`; letra marfil `#f9f3e8` | Sin modificador (el dibujo de computadora usa la foto `media`): `min-height:184px; padding:28px 32px` (`:78`); letras a la izquierda |
| Saludo (`.d-ban h1`) | Young Serif 28px, `line-height:1.1` | 40px |
| Fecha (`.d-et`) | 12px, 600, `letter-spacing:.2em`, mayúsculas, `line-height:1.5` | igual |
| Entre secciones | `.d-cu{gap:16px}` (`libre-d.css:30`) | `gap:24px`; columnas `minmax(0,1fr) 372px` (`.d-2c`) |
| Tarjeta de sección (`.d-tj`) | `padding:20px` (`:5`) | `padding:24px` (`:63`) |
| Cargando (`.c-hueso`, `.c-car`) | hueso con radio 8px y su animación (apagada con movimiento reducido); «Cargando tu día…» 13px `--t2` | igual |

- [ ] **Paso 5: Correr.** `$env:E2E_PORT='3110'; P test:e2e tests/e2e/inicio.spec.ts` → PASA. `tsc`, `lint`, `P test`.

- [ ] **Paso 6: Las capturas.** Crear `tests/e2e/capturas-inicio.spec.ts` con la forma de `tests/e2e/capturas-panel.spec.ts` (de la 2c): `test.skip(!process.env.CAPTURAS)`, `ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 }`, `anchosDe(info)` (teléfono 390; computadora 1024, 1280, 1440), `fotoFija(page, \`fidelidad/inicio/${ancho}/${nombre}.png\`, { fullPage: true })`. Estados: Gerencia (`DUENA`) y Coach (`COACH_INICIO`, no `COACH`: los datos del paso 1 son suyos) con los datos del paso 1; Recepción si `preparar.setup.ts` tiene su sesión (si no, se suma una cuenta de Recepción ahí, con la plantilla `recepcion`); «Cargando» (con `page.route` que retrasa la página) y «No se pudo cargar» (con una variable de prueba que hace fallar la lectura del saludo, solo en `NODE_ENV=test`, o con `page.route` que corta la respuesta; anotar cuál se usó). Cada tarea de pantalla suma sus estados aquí.

- [ ] **Paso 7: Comprobación visual** (arriba): saludo, foto, fecha, frase y error de página contra `inicio-cel` e `inicio-pc` en «Un día normal», «Cargando» y «No se pudo cargar», como Gerencia y como Coach.

- [ ] **Paso 8: Commit y revisión.** `git add src/app/panel/page.tsx src/app/panel/loading.tsx src/app/panel/inicio tests/e2e/inicio.spec.ts tests/e2e/capturas-inicio.spec.ts scripts/e2e-prepare.ts tests/e2e/preparar.setup.ts tests/e2e/helpers.ts` · `git commit -m "Inicio: la página nueva (una lectura por pieza), la foto con el saludo, cargando y el error del día"`. Revisión en agente aparte (Opus, high) con las capturas.

---

### Tarea 11: Te esperan y Hacer algo

Spec, 5.2 y 5.3. **Dibujo:** p1 y p2, control «Te esperan» («Con cosas pendientes» / «Al día»; si el control se llama `pend` con `si`/`no` o `con`/`aldia`, es el mismo).

**Files:**
- Create: `src/app/panel/inicio/te-esperan.tsx` (cliente, por el deslizar de celular y «Ya lo vi»), `src/app/panel/inicio/hacer-algo.tsx`
- Modify: `src/app/panel/inicio/secciones.tsx`, `vistas.ts`, `tests/e2e/inicio.spec.ts`, `tests/e2e/capturas-inicio.spec.ts`

- [ ] **Paso 1: Prueba de navegador (falla).** En `tests/e2e/inicio.spec.ts`: Gerencia ve «Pausa por contestar» con «Revisar» y la tarjeta de «no se ha enterado» con «Llamarle»; la coach ve «Pasa lista de las …» con «Pasar lista» y «Tu clase de las … pasó a las …» con «Ya lo vi»; al tocar «Ya lo vi» la tarjeta se va y el número de la campana baja uno (esta prueba gasta el aviso: solo en el proyecto `computadora`, con `COACH_INICIO`). Gerencia con un cambio sin publicar ve «Hay N cambios sin publicar en tu página» al final de las tarjetas. Hacer algo: Gerencia ve «Reservar», «Nueva alumna» y «Cancelar clase» (no «Cobrar»); la coach, «Pasar lista», «Mi semana» y «Mi perfil».

- [ ] **Paso 2: «Te esperan».** `SeccionTeEsperan` lee `leerTeEsperan` y le pasa a la vista (cliente) si la persona tiene `web.publicar`. La vista suma al final la tarjeta «Cambios sin publicar» (`{ tipo: 'publicar', cuantos, createdAt: null }`) con `usePublish().view.count` (`src/components/publish/publish-provider.tsx`; el layout ya arma esa vista y se pone al día sola al publicar), solo si tiene `web.publicar` y `count > 0`; va al final porque no guarda fecha (decisión 7). Con ella, «Te esperan» deja de estar vacío. La vista dibuja:
  - El título «Te esperan» (en celular con «· N»).
  - Cada tarjeta: ícono en círculo (`.d-ci`), qué es (negrita), un renglón y su botón. Textos de la spec 5.2:
    - Pausa: «Mariana pide congelar su paquete» · «Del 14 al 21 de diciembre, por viaje», con el texto del motivo que ya usa la lista de pausas (`grep -rn "viaje" src/lib/alumna src/lib/booking | Select-String "reason|motivo"`).
    - Perfil: «Mary Tere propuso un cambio a su perfil» · «Foto y texto nuevos para tu página».
    - Publicar: «Hay 3 cambios sin publicar en tu página» · «Estudio, Equipo o Galería».
    - No se ha enterado: «Natalia no se ha enterado de la cancelación» · «Clase de las 7:00 PM · llámale o escríbele».
    - Pasa lista: «Pasa lista de las 9:00 AM» · «Vienen 5 alumnas».
    - Las horas van completas con `laHora` («las 9:00 AM»), como el resto del panel, y no «las 9» como el dibujo (aprobado por el usuario el 2026-12-07).
    - Su clase: el `message` del aviso y «Hoy» o «Mañana, jueves 10».
  - Los botones y a dónde llevan:
    - «Revisar» de la pausa abre la hoja de contestar (tarea 15).
    - «Revisar» del perfil lleva a la revisión que ya existe (`/panel/equipo/solicitudes/<id>`, la misma liga que usa `PorRevisar` hoy).
    - «Revisar» de publicar abre la hoja de publicar que ya existe (como el botón «Publicar» del armazón: `usePublish` u otro, ver `src/components/publish`).
    - «Llamarle» abre la hoja «no se ha enterado» (tarea 15).
    - «Pasar lista» lleva a `hrefDeClase`.
    - «Ya lo vi» llama a `enteradaAction` con el primer id, sale el «Listo» de siempre y la tarjeta se va.
  - El vacío: «Nada te espera» y «Cuando alguien pida algo, aparece aquí.» (`nada()`, `.d-nada` con su arco `.d-arco`).
  - Celular: tarjetas que se deslizan de lado, con el ícono, el texto y el botón al centro, en la variante elegida `esp:'centrochico'` (`p4-linea-conf.js:20`; `libre-d.js:189-190`): `.d-pc.d-pcc.d-pcm`, **sin el renglón de abajo** (`em`); con una sola tarjeta, a todo el ancho (`.d-car.uno`). Computadora: en lista, dentro de una tarjeta (`.d-tj` con renglones `.d-pe`), con su renglón.

| Pieza | Valores (`libre-d.css`) |
|---|---|
| Tira de celular (`.d-car`) | `display:flex; gap:12px; margin:0 -24px; padding:4px 24px 10px`; `scroll-snap` |
| Tarjeta de celular (`.d-pc.d-pcc.d-pcm`) | Base `.d-pc`: `flex:none; border-radius:var(--radio); background:var(--tj)` y su sombra. Variante elegida (`libre-d.css:554-557`): `.d-pcc{align-items:center;text-align:center}`, `.d-pcm{width:188px;padding:14px}`, `.d-pcm b{font-size:15px;flex:1}`, sin `em`; `.d-car.uno .d-pcm{width:100%}` |
| Tarjeta de computadora (`.d-tj`) | `background:var(--tj); box-shadow:var(--tj-sombra); border-radius:var(--radio); padding:24px` (`.pn.pc`) |
| Renglón (`.d-pe`) | `display:flex; gap:14px; min-height:64px; padding:10px 0`; `b` 16px 500; `em` 14px `--t2` |
| Ícono (`.d-ci`) | círculo de 40px, fondo `--fondo`, borde interior 1px `--ln` |
| Título de sección (`.d-sec`, `.d-h2`) | `display:flex; justify-content:space-between; gap:12px; min-height:28px; margin-top:8px`; Young Serif 20px, `line-height:1.2` |
| Botón (`.c-bt`) | `min-height:48px; padding:0 24px; border-radius:999px`; 15px 500; `.pri` fondo `--ca`, `.sec` borde 1px `--ln2` |

- [ ] **Paso 3: «Hacer algo».** Por permiso (spec 5.3). **Un círculo cuyo destino no existe en el código al ejecutar no sale** (buscar el componente o la ruta de cada uno; si falta, se deja fuera y se anota en el commit):

| Círculo | Permiso | Abre |
|---|---|---|
| Reservar | `reservas.alumnas` | Reservar por una alumna (pieza común de Hoy y Clases) |
| Nueva alumna | `alumnas.alta` | El alta del plan de Alumnas |
| Cancelar clase | `clases.cancelar` | `hrefDelDia(hoy)` |
| Vender paquete (si no tiene `clases.cancelar`) | `paquetes.vender` | Vender, del plan de Alumnas |
| Pasar lista | `lista.pasar` | `hrefDeClase` de su clase que sigue (de `clasesDeHoy`); sin clase hoy, no sale |
| Mi semana | `clases.ver_propias` | `/panel/clases` (Mis clases) |
| Mi perfil | `perfil.proponer` | `/panel/mi-perfil` |

Celular: círculos grandes con el nombre abajo (`.d-cir`: `grid-template-columns:repeat(4,minmax(0,1fr)); gap:4px`; círculo 56px; nombre 13px). Computadora: botones con ícono (`.d-haz`: `grid 1fr 1fr; gap:10px; margin-top:16px`; `.c-bt.sec`). «Cobrar» no sale.

- [ ] **Paso 4: Correr.** `P test:e2e tests/e2e/inicio.spec.ts` → PASA; `P test`, `tsc`, `lint`.

- [ ] **Paso 5: Capturas y comprobación visual.** Sumar a `capturas-inicio.spec.ts` «Te esperan» con cosas y al día, como Gerencia, Recepción y Coach; comparar con p1 y p2.

- [ ] **Paso 6: Commit y revisión.** `git commit -m "Inicio: «Te esperan» (seis tarjetas, deslizar en celular, «Ya lo vi») y «Hacer algo» por permiso"`. Revisión aparte.

---

### Tarea 12: Para celebrar hoy y su hoja

Spec, 5.4 y sección 6 («Una alumna, para celebrar»). **Dibujo:** p1 y p2 (control «A quién celebrar»: «Hay a quién celebrar» / «Hoy nadie»), la hoja en p3 y p4 (`celebra-cel`, `celebra-pc`, control «A quién tocaste»).

**Files:**
- Create: `src/app/panel/inicio/celebrar.tsx`, `src/app/panel/inicio/hoja-celebrar.tsx`
- Modify: `secciones.tsx`, `vistas.ts`, `tests/e2e/inicio.spec.ts`, `capturas-inicio.spec.ts`

- [ ] **Paso 1: Prueba de navegador (falla).** Gerencia ve «Para celebrar hoy · 4» con la alumna en su primera clase («A las 9»), la de la meta, la que cumple y viene y la que cumple y no viene («No viene hoy»). Al tocar a la que no viene se abre «Cumpleaños de …» con «Llamarle a …» (`href` que empieza con `tel:`), «Escribirle a … por WhatsApp» (`href` `https://wa.me/52…`) y «Abrir su ficha». Al tocar la de la primera clase: «Primera clase de …», el boleto y «Abrir su clase». La coach no ve a quien no viene.

- [ ] **Paso 2: La tira.** Título «Para celebrar hoy · N». Cada alumna: círculo con su inicial o su foto (`c-av`), su seña (ícono del dibujo: pastel, estrella, hoja nueva; tomar los mismos íconos de `p4-linea.js`), y dos renglones: quién y cuándo («A las 9», con `laHora`; o «No viene hoy»). Sin nadie, la sección no sale.

| Pieza | Valores (`p4-linea.css`) |
|---|---|
| Tira (`.b4-cas`) | Celular: `display:flex; gap:4px; margin:0 -24px; padding:2px 20px 4px`; se desliza de lado. Computadora (`.pn.pc .b4-cas`): `flex-wrap:wrap; gap:8px 10px; margin:16px 0 -4px; padding:0`; no se desliza |
| Una alumna (`.b4-ca`) | `width:84px` en celular, `96px` en computadora; `min-height:118px`; centrado |
| Círculo (`.b4-ca-c .c-av`) | 60px; inicial 21px 500. Celular: fondo `--tj` con sombra; computadora: fondo `--fondo` con borde interior (`p4-linea.css:8,13-15`) |
| Seña (`.b4-ca-c` su marca) | círculo de 27px abajo a la derecha del círculo (`p4-linea.css:9`) |
| Nombre (`.b4-ca b`) | 14px 500 |
| Cuándo (`.b4-ca em`) | 12.5px, `--t2` |

- [ ] **Paso 3: La hoja** (`HojaD33`): los cuatro casos de la tabla de la sección 6, con sus títulos, el boleto en blanco (D-44) de su clase («Hoy · 9:00 · con Mary Tere»; a la coach, «Tu clase»), el renglón de abajo y sus botones. «Abrir su clase» lleva a `hrefDeClase`; «Abrir su ficha» (solo con `alumnas.ver`) a la ficha del plan de Alumnas (si no existe aún, no sale). El teléfono: `<TelefonoConLigas telefono={phone} nombre={pila} />` de `src/components/panel/hoja-alumna-clase.tsx` (parte A de Hoy y Clases): lo que se ve, llamar y WhatsApp salen del mismo número, y sin un número completo solo queda llamar. No se arma con `digitosDeTelefono`, que es para buscar y vive en un archivo que lee la base. Sin celular, o si `ligasDeTelefono(phone)` (`src/lib/panel/telefono.ts`) da `null`, «No tenemos su celular» y quedan «Abrir su ficha» y «Cerrar». Los datos vienen de la lectura de la sección (la hoja no vuelve a pedir nada).

- [ ] **Paso 4: Correr, capturas y comprobación visual** (p1, p2 con «Hay a quién celebrar» y «Hoy nadie»; p3 y p4 en sus cuatro casos, como Gerencia y Coach).

- [ ] **Paso 5: Commit y revisión.** `git commit -m "Inicio: «Para celebrar hoy» y su hoja (primera clase, meta, cumpleaños que viene y que no viene)"`.

---

### Tarea 13: Las clases de hoy y la semana de la coach

Spec, 5.5 y 5.9. **Dibujo:** p1 y p2 (Gerencia y Coach).

**Files:**
- Create: `src/app/panel/inicio/clases-hoy.tsx`, `src/app/panel/inicio/semana-coach.tsx`
- Modify: `secciones.tsx`, `vistas.ts`, pruebas de navegador y capturas

- [ ] **Paso 1: Prueba de navegador (falla).** En celular, Gerencia ve «Las clases que siguen» con las de hoy que no han terminado y «Ver todo el día»; en computadora, «Las clases de hoy» con todas y «Ver la semana». La coach (`COACH_INICIO`) ve «Tus clases de hoy» solo con las suyas y «Tu semana · N clases» con siete días y HOY marcado.

- [ ] **Paso 2: Las clases.** La lectura es `clasesDeHoy` (tarea 3; para la coach, solo las suyas). Tarjetas como en Clases: se usa la tarjeta de clase de las piezas comunes de Hoy y Clases si existe; si no, la del dibujo (`.d-ccs`: `flex-direction:column; gap:10px`; cada `.d-cc`) con hora en Young Serif, la coach con su foto y la figura de lugares (pieza común). Tocar una lleva a `hrefDeClase`. Vacío: «Hoy no hay clases.»; en celular, con todas terminadas, «Ya terminaron las clases de hoy.». Computadora: dentro de una tarjeta (`.d-tj.d-lst`) y «Ver la semana» lleva a `/panel/clases`.

- [ ] **Paso 3: La semana de la coach.** Como el dibujo (`libre-d.js`, `semanaCoach`): título `tituloSemana` («Tu semana · N clases», N la suma de la semana; `import { fraseSemana, tituloSemana, type DiaCoach } from '@/lib/equipo/inicio/textos'`, nunca de `semana.ts`), siete píldoras de lunes a domingo, cada una con el día abreviado arriba («LUN», o «HOY» en la de hoy) y el número de clases del día abajo («–» sin clases), y la frase `fraseSemana` abajo («Das clase el lunes en la mañana y …»). La rejilla lleva `role="img"` y `aria-label="Tus clases de la semana"` como el dibujo, y la frase dice lo mismo en texto. Sin clases en la semana, el vacío «No tienes clases esta semana.» (propuesta). En celular el título va arriba como sección (`sec`) y la rejilla en una tarjeta (`.d-tj`); en computadora el título va dentro de la tarjeta (`h2.d-h2`). **No** son `.d-tira` ni `.d-sig` (esas son «Las clases de hoy» y la clase que sigue). Valores (`libre-d.css:471-479`):

| Pieza | Valores |
|---|---|
| Rejilla (`.d-sem`) | `display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px`; en computadora `margin-top:16px` |
| Píldora (`.d-sem span`) | `flex-direction:column; align-items:center; justify-content:center; gap:4px; height:68px; border-radius:999px; background:var(--fondo); box-shadow:inset 0 0 0 1px var(--ln)` |
| Día (`.d-sem em`) | 12px, 600, `--t2`, sin cursiva |
| Número (`.d-sem b`) | Young Serif 20px, 400, `line-height:1`; sin clases (`.no b`) en `--t2` |
| Hoy (`.d-sem span.on`) | fondo `--ca`, letra `#f9f3e8`, sin borde |
| Frase (`.d-sem-p`) | 15px, `--t2`, `line-height:1.45`, `margin-top:12px` |

- [ ] **Paso 4: Correr, capturas y comprobación visual.** Gerencia y Coach, con clases, sin clases y con todas terminadas (con `test:e2e:hora` a las 21:00 si hace falta).

- [ ] **Paso 5: Commit y revisión.** `git commit -m "Inicio: las clases de hoy y la semana de la coach"`.

---

### Tarea 14: Para seguimiento, los números y Lo último

Spec, 5.6, 5.7 y 5.8. **Dibujo:** p1 y p2 (control «A quién dar seguimiento»).

**Files:**
- Create: `src/app/panel/inicio/seguimiento.tsx`, `src/app/panel/inicio/numeros.tsx`, `src/app/panel/inicio/lo-ultimo.tsx`
- Modify: `secciones.tsx`, `vistas.ts`, pruebas de navegador y capturas

- [ ] **Paso 1: Prueba de navegador (falla).** Gerencia: «Para seguimiento» con «2 paquetes por vencer» y «1 muestra sin paquete» (sin «Sin venir» si está en 0); tocar «paquetes por vencer» abre `/panel/alumnas?filtro=vencen_pronto` con el mismo número en el botón de filtros (si el plan de Alumnas ya lo construyó; si no, solo la dirección). «Cómo va el estudio» con «lugares tomados hoy», «paquetes por vencer» y «alumnas nuevas», sin dinero. En computadora, «Lo último» con cuatro renglones; en celular no sale.

- [ ] **Paso 2: Para seguimiento** (`seguimientoDe`, `textoDe`, de `@/lib/equipo/inicio/textos`; de `numeros.ts`, solo `import type { Numeros }`). Su vista va en `VISTAS` con la clave `'seguimiento'` y la de los números con `'numeros'`. Tres números juntos que se tocan; un grupo en 0 no sale; los tres en 0, la sección no sale. Cada uno es un enlace a `hrefDeFiltro`. Valores: `.d-nums.b4-3` (`grid-template-columns:repeat(var(--n,3),minmax(0,1fr)); gap:8px`; botones `min-height:84px`; `em` 13px), con `--n` igual a los grupos que salen. Las pausas no salen aquí.

- [ ] **Paso 3: Los números** (título «Cómo va el estudio»): «22 de 30 · lugares tomados hoy» (a `hrefDelDia(hoy)`), «9 · paquetes por vencer» (a `hrefDeFiltro('vencen_pronto')`) y «14 · alumnas nuevas» (a `hrefDeFiltro('nuevas')`); cada uno solo con su permiso; un número en 0 sí sale. Sin líneas; al presionar, su cuadro se pone gris (`:active` con el fondo del dibujo). Valores: `.d-nums` (`grid 1fr 1fr; gap:18px 16px`; `b` 28px 400; `em` 14px). Son tres en vez de los cuatro dibujados: el mismo cuadro, sin el de dinero.

- [ ] **Paso 4: Lo último** (solo computadora; ya va con `hidden lg:block`): cuatro renglones con `<b>{quien}</b> {texto}` (sin `<b>` cuando `quien` viene vacío: la frase ya trae su sujeto, como «La página quedó publicada») y `cuando` a la derecha. Valores: `.d-ul p` (`padding:11px 0`; 15px; `line-height:1.35`) y el resto de `.d-ul` en `libre-d.css`. Sin nada, no sale.

- [ ] **Paso 5: Correr, capturas y comprobación visual.** Gerencia y Recepción, con y sin alumnas para seguimiento.

- [ ] **Paso 6: Commit y revisión.** `git commit -m "Inicio: «Para seguimiento», «Cómo va el estudio» sin dinero y «Lo último»"`.

---

### Tarea 15: Las hojas de «no se ha enterado» y de contestar una pausa

Spec, sección 6. **Dibujo:** «no se ha enterado» sin página propia (se arma con piezas ya dibujadas: p3 y p4, caso «Cumpleaños y no viene», y el boleto de p9 y p10, cancelar una clase); contestar una pausa en el bloque 1, p15 y p16, con la tarjeta del cambio en blanco del bloque 4, p21 y p22 (`pausa-cel`, `pausa-pc`).

**Files:**
- Create: `src/app/panel/inicio/hoja-no-se-entero.tsx`, `src/app/panel/inicio/hoja-pausa.tsx`
- Modify: `te-esperan.tsx`, pruebas de navegador y capturas

- [ ] **Paso 1: Prueba de navegador (falla).** Recepción toca «Llamarle»: sale la hoja «Natalia no se ha enterado» con el boleto («Se canceló · Hoy · 7:00 PM · con …»), su teléfono con llamar y WhatsApp, «No le llegó el aviso por correo ni a su app.», «Ya se enteró» y «Cerrar». Con «Ya se enteró» sale «Listo» (sin «Deshacer») y la tarjeta se va; al volver a cargar, sigue sin salir (gasta el aviso: solo en el proyecto `computadora`). Recepción toca «Revisar» de la pausa: se ve de qué día a qué día, lo que escribió y qué cambia; «Aceptar la pausa» la acepta, sale «Listo» con el texto del dibujo y la tarjeta se va. En «Ver como», «Ya se enteró» no quita nada.

- [ ] **Paso 2: «no se ha enterado».** Al abrir, pide `noSeEnteroAction({ avisoId })`. Si da error (el aviso ya no aplica), cierra la hoja, sale «Ya no hace falta avisarle.» en el aviso de abajo de siempre y la tarjeta se va igual (spec, sección 6). `HojaD33` con el ícono de teléfono y el título; el boleto en blanco con lo que pasó («Se canceló» con la hora tachada como en el boleto de p9 y p10, o «Pasó de las 7:00 PM a las 8:00 PM» si se movió, con `movidaDe` y `laHora`); el bloque del teléfono igual al de la hoja de cumpleaños (`TelefonoConLigas`, tarea 12); el renglón; «Ya se enteró» (principal, `yaSeEnteroAction`) y «Cerrar». Si la acción devuelve `hecho: false`, la tarjeta se va igual y no se dice nada más.

- [ ] **Paso 3: Contestar una pausa.** Si el plan de Hoy y Clases ya construyó la hoja de contestar una pausa (bloque 1, p15 y p16), se usa esa. Si no, se construye aquí con `contestarPausaAction` y los datos de `pausasAction` (ya existen), con su forma: de qué día a qué día, lo que escribió, en números qué cambia (`FreezeForTeam`: `dias`, `diasQuedan`, las reservas que regresan), «Aceptar la pausa» y «No se puede» con la nota para la alumna (máx. `NOTA_PAUSA_MAX`). Lo que va dentro, en blanco (D-44, p21 y p22).

- [ ] **Paso 4: Correr, capturas y comprobación visual** (a 390 contra los celulares de p3, p15 y p21; a 1024, 1280 y 1440 contra p4, p16 y p22).

- [ ] **Paso 5: Commit y revisión.** `git commit -m "Inicio: las hojas de «no se ha enterado» (con «Ya se enteró») y de contestar una pausa"`.

---

### Tarea 16: Lo que se va del Inicio de producción y la red de capturas

Spec, 5.10.

**Files:**
- Delete: lo de `src/app/panel/inicio/` que ya no use nadie (`portada.tsx`, `por-revisar.tsx`, `secciones.tsx` de producción, `atajos.tsx`, `actividad.tsx`, `mi-perfil.tsx`, `cambios-area.tsx`, `estilos.ts`, y `actividad-texto.ts`, que desde la tarea 7 solo reexporta lo que ya vive en `src/lib/activity.ts`), cada uno solo si `grep -rn "<nombre>" src tests` no da más usos (las pruebas también cuentan)
- Modify: `tests/e2e/capturas-panel.spec.ts` (el Inicio de la red), las pruebas que miraban el Inicio de antes

- [ ] **Paso 1: Que nada se quede sin lugar.** Comprobar en la app que Estudio, Equipo y Galería se abren desde Ajustes › «Tu página» (3d), que la revisión de perfiles se abre desde «Te esperan», que la coach llega a Mi perfil desde la barra y desde «Hacer algo», y que «Ver mi página» (el botón de la portada de producción, `portada.tsx`) tiene otro lugar (la hoja de publicar o Ajustes › «Tu página»; la spec 5.10 no lo dice). Si algo no tiene otra entrada, no se borra y se avisa.

- [ ] **Paso 2: Borrar.** Por cada archivo de la lista, `grep -rn <nombre> src tests`; si no hay otro uso, borrarlo. `secciones.tsx` de producción choca de nombre con el nuevo `secciones.tsx` de la tarea 10: si la tarea 10 ya lo reemplazó, aquí no hay nada que hacer; si se llamó distinto, se renombra. «La nota con candado de quien edita y no publica» deja de salir en el Inicio y se queda en sus pantallas.

- [ ] **Paso 3: Las pruebas de antes.** `P test:e2e` completo; las pruebas que buscaban «Por revisar», los atajos o «Actividad» en el Inicio se pasan al Inicio nuevo («Te esperan», «Hacer algo», «Lo último») o se quitan si ya lo cubre `inicio.spec.ts`; decirlo en el commit.

- [ ] **Paso 3b: El orden de lectura en celular.** Recorrer el Inicio de celular (390) con el tabulador y con el lector de pantalla del navegador, como Gerencia y como Coach (ver «Orden de lectura en celular» en la tarea 10). Si el orden resulta confuso, preguntarle al usuario antes de cambiarlo.

- [ ] **Paso 4: La red.** En la red de la base compartida (`pnpm red panel`), las capturas del Inicio cambian a propósito. Correr `P red panel`; deben cambiar solo las del Inicio. **Pedir al usuario el OK** para poner las nuevas como base (`P red panel --base`, solo las del Inicio si la herramienta lo permite; si no, todas, comprobando antes que las demás no cambiaron).

- [ ] **Paso 5: Commit.** `git commit -m "Inicio: se va lo de producción que ya tiene otro lugar (portada, por revisar, tarjetas, atajos, actividad y Mi perfil) y la red toma el Inicio nuevo"`.

---

### Tarea 17: Cierre

- [ ] `P test`, `P test:pg`, `P exec tsc --noEmit`, `P lint`, `P build` → limpios.
- [ ] `$env:E2E_PORT='3110'; P test:e2e` → sin fallos; `P test:e2e:hora` con `inicio.spec.ts` a las 07:00, 12:30 y 20:00 (los tres saludos) y en domingo.
- [ ] Revisión final de la rama en agente aparte (Opus, high) contra la spec completa, con la lista de abajo («Revisión propia»). Corregir.
- [ ] `git log --format=%B reservas-2..HEAD | grep -ci claude` → 0.
- [ ] Marcar en `RUTA-EJECUCION-2.md` y `HOJA-DE-RUTA.md` dónde quedó y **pedir al usuario el OK para unir a `reservas-2`**. Fable compara el paquete al unirse (ola 4a, Fable en medium).

---

## Revisión propia contra la spec

| Spec | Tarea |
|---|---|
| 2, la tarea 1 se une antes | 1 (paso 14) |
| 3, una lectura por pieza, cargando, error del día y por sección, sección vacía no sale, «Ver como», celular más junto, hora del estudio | 9 (`inicioSeccionAction`), 10 |
| 4, los siete filtros, su definición, los ajustes, la cuenta por filtro, `?filtro=` | 1 |
| 4, el botón de filtros (D-43) y los renglones de Políticas | No: plan de Alumnas y plan de Ajustes (dicho en «Qué entra y qué no») |
| 5.1 Foto y saludo | 3, 10 |
| 5.2 Te esperan (seis tarjetas, orden, vacío, cuándo se quita cada una) | 2 (`su_clase` sale de sus avisos), 4, 11 |
| 5.3 Hacer algo (por permiso, sin «Cobrar», sin destinos que no existen) | 11 |
| 5.4 Para celebrar hoy (cumpleaños con el 29 de febrero, meta, primera clase, número de clase, orden, coach sin teléfonos) | 5, 12 |
| 5.5 Las clases | 13 |
| 5.6 Para seguimiento | 6, 14 |
| 5.7 Los números (sin dinero; un número sin permiso no sale; en 0 sí sale) | 6, 14 |
| 5.8 Lo último (bitácora con permiso por entidad y su frase, sin Soporte ni «Ver como», lo de la alumna por quién movió la reserva y sin clase cancelada, listas pasadas sin Soporte, solo computadora) | 7, 14 |
| 5.9 La semana de la coach (lunes a domingo, con HOY y la frase) | 8, 13 |
| 5.10 Lo que se va de producción | 16 |
| 6, las hojas (celebrar, no se ha enterado, contestar una pausa, perfiles y publicar, «Ya lo vi») | 9, 11, 12, 15 |
| 7, avisarle a la coach (cancelar, cerrar un día, mover, cambiar la coach; no a quien lo hizo; sin cuenta, a nadie; en la transacción; `abierta` y `reabierta` para la 2b) | 2 |
| 8, sin migración; las lecturas y las acciones | 1 a 9 |
| 9, ningún permiso nuevo | Todas: solo se leen permisos que ya existen (los de la 1c incluidos) |
| 12, las dudas para las dueñas | Ya están en la sección 11 de la spec 2A; el código hace lo de «mientras» |

**Lo que este plan decide y la spec no dice**, con lo que dijo la revisión aparte (`luma\research\revisiones\plan-panel-inicio-2026-12-07.md`) y lo que decidió el usuario el 2026-12-07:

1. **La semana de la coach:** sin esperar a la 2b, pero con **una sola consulta propia** (no `diaParaEquipo` siete veces) y de **lunes a domingo** con HOY, como el dibujo (la semana de la 2b más el domingo: la de la 2b va de lunes a sábado). *Decidido por el usuario; la spec 5.9 ya lo dice.*
2. **Las direcciones de Clases** (`?dia=` y `&clase=`) en una sola función, **fijas como contrato** en la spec parte 1 (sección de Clases), porque se guardan en los avisos de la campana. *Decidido por el usuario.*
3. «Te esperan» encuentra los avisos de «no se ha enterado» por la clave del aviso (`dedupeKey`, su segundo pedazo es la reserva o la fila) y luego pregunta a `entregaDeAvisos` por clase; `Entrega` suma `avisoId`, `avisoAt` y `leido`. Primero elige el último aviso y luego mira su estado; las lecturas llevan tope. *Aceptada por la revisión.*
4. «Ya se enteró» usa un candado por aviso (`pg_advisory_xact_lock`; `audit_log` no tiene índice único y ponerle uno pediría migración), con el id validado antes de tomarlo. *Aceptada por la revisión.*
5. En «Lo último», la entidad `reserva` y `student_notification` piden `clases.ver_todas`. *Aceptada por la revisión.*
6. La frase lleva la hora completa («a las 9:00 AM») con `laHora`, como el resto del panel, en lugar del «a las 9» del dibujo. *Decidido por el usuario.*
7. «Cambios sin publicar» va al final de las tarjetas (no guarda fecha); la arma la vista con `usePublish()`. *Aceptada por la revisión.*
8. **«Lo último»:** lo de la alumna se sabe por quién hizo el movimiento de la reserva (`credit_movement.actor_kind`), no por la falta de renglón en la bitácora. *Decidido por el usuario; la spec 5.8 ya lo dice.*
9. **El orden de lectura en celular** sigue el DOM de las dos columnas; se revisa con el tabulador en la tarea 16 (revisión, M9). *Queda así salvo que la revisión visual diga otra cosa.*

**La revisión aparte (2026-12-07, Opus high):** 2 bloqueantes, 14 importantes y 16 menores, todos corregidos en este plan salvo M9 (punto 9 de arriba, con su motivo). Lo que cambió: «Lo último» con dos consultas (las cancelaciones ya salen), con quién movió la reserva y con las frases de `activityText` (que se muda a `src/lib/activity.ts`); la semana de la coach; los datos del navegador en otra cuenta de coach; las pruebas que esperaban mal (`nuevas`, el aviso de la alumna, la transacción del aviso a la coach); la campana que baja (`revalidatePath('/panel', 'layout')`); «Cambios sin publicar» en el cliente; el corte de hoy con la hora de Cancún; el día de hoy una sola vez por petición y sin marcas; `booking-rules.test.ts` y `equipo-ficha.test.ts`; los valores de CSS de la variante elegida; «no se ha enterado» con su último aviso; y los menores (Soporte fuera de «pasó lista», nombres que no compilaban, nombre corto de la coach, `greetingFor`, errores que no se tragan, topes, `createdAt` de los perfiles, la computadora de «Celebrar», cuentas desactivadas sin avisos, «Ver mi página», capturas a 390, el texto de la hoja que ya no aplica).
