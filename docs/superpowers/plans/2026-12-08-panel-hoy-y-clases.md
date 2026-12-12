# Hoy y Clases del panel (spec del panel, parte 1, sección 6): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Pruebas y uniones (2026-12-09, manda sobre lo que diga este plan, en cada tarea y al cerrar cada tanda):** la regla está en `AGENTS.md`, «Pruebas y uniones», y el detalle en la ruta, «Pruebas y uniones: las reglas». El navegador completo y las dos redes corren en GitHub; cada commit se prueba una vez y se une con `--ff-only`.

**Goal:** las piezas comunes del panel (sección 6.1), que se unen a `reservas-2` en cuanto pasan su revisión y dejan listos los lugares donde Alumnas pone sus botones, y luego todo el bloque 1, Clases (sección 6.2): el día, los días en celular, una clase y pasar lista, la semana, agregar una clase, la alumna desde la clase, reservar por ella, cancelar, mover, cambiar de coach y cerrar y volver a abrir un día.

**Architecture:** dos partes. **Parte A, las piezas** (`src/components/panel/` y `src/lib/panel/`): la hoja D-33 sobre la `Sheet` de la 3d, el boleto, la figura de lugares, buscar una alumna, la hija abierta dentro de una pantalla del menú, el registro de las entradas de Alumnas, la hoja de la alumna desde la clase y la de reservar; lo que decide va en funciones puras con su prueba de Vitest; se comprueban a la vista en un muestrario que solo existe en pruebas. **Parte B, las pantallas** (`src/app/panel/clases/`): una página de servidor que lee la dirección (`?dia=`, `&clase=`, `&vista=`, `&semana=`) y pide los datos con las acciones que ya existen; cada vista y cada hoja en su archivo, para que las tareas vayan a la vez sin tocar el mismo; dos lecturas chicas que faltan van en la primera tarea de la parte B. Todo se mira contra el dibujo a 390, 1024, 1280 y 1440 con los valores del CSS del prototipo.

**Tech Stack:** Next.js 16 (componentes y acciones de servidor), React, TypeScript, Tailwind 4 (`@container`), Base UI, Motion, sonner, Drizzle (PGlite en pruebas), zod 4, Vitest (sin Testing Library: `renderToStaticMarkup`), Playwright. Sin dependencias nuevas. **Sin migración** (si una tarea parece necesitarla, se detiene y se avisa).

**Modelo y esfuerzo:** sesión Opus high (código de pantallas con dibujo, `CLAUDE.md`). Agentes aparte: código de cada tarea, Opus high; revisión de cada tarea, Opus high (primero contra este plan y la spec, luego la calidad); comparación con el dibujo al unirse (ola 4a), Fable medium; resúmenes de lectura, Haiku low. A cada agente se le dice su modelo y esfuerzo.

**Escrito el 2026-12-08** en la rama `reservas-panel-spec` (worktree `luma\.worktrees\r-panel-spec`), sobre `bb2509f`, adelantado a S1 con el OK del usuario: el servidor de la 2b se leyó en su rama, sin unir. Se ejecuta en otro worktree (abajo).

**Fuentes:** la spec parte 1 (`docs/superpowers/specs/2026-12-07-panel-reservas-parte-1-design.md`), secciones 2, 3, 4 (lo que se usa), 6, 11 y 12, que **manda**; el plan de la 3d, aprobado (`luma\.worktrees\r-base\docs\superpowers\plans\2026-12-08-base-compartida-pasos-3-5.md`, en `reservas-base` `8723d28`); el código de `reservas-2` en `6ece967` y de la 2b en `reservas-panel-ajustes` `7a19ac2`; el dibujo de los bloques 1 y 6 (`luma\research\diseno-ui-ux\panel-reservas-2026-12-05\`). Los nombres que se juntaron para escribirlo, con su archivo y renglón: `luma\research\revisiones\plan-hoy-clases-nombres-2b.md`, `plan-hoy-clases-nombres-reservas2.md`, `plan-hoy-clases-nombres-3d.md` y el mapa del dibujo `plan-hoy-clases-mapa-dibujo.md`.

---

## Qué entra y qué no

**Entra:** la sección 6.1 completa menos la pista (es de la 3d, 4.2) y la sección 6.2 completa, con los estados de la sección 3 (cargando con forma, error, vacío, sin permiso, «Ver como»), el error que va solo y el poco texto (D-54), los efectos (D-47) y lo responsivo (`DESIGN_RULES.md` §6 y §11). Las direcciones de Clases como contrato con el Inicio (`hrefDeClase`, `hrefDelDia`), probadas.

**No entra:**
- Lo de Alumnas que se ve desde Clases: «Su ficha», «Cambiarla», «Vender paquete» dentro de reservar (`vender6`), «Es una alumna nueva» y «Llegó sin reserva». Este plan deja sus **lugares** en el registro `ENTRADAS_ALUMNAS` (tarea A6), todos vacíos; el plan de Alumnas solo los llena. Un botón con su entrada vacía no se ve.
- El permiso `clases.nota_todas`: no existe aún; lo crea el plan de Ajustes (spec, secciones 9 y 12). Estas pantallas no preguntan por permisos de la nota: enseñan el campo si la clase dice que se puede (`ClaseEquipo.acceso`, del servidor), así que siguen solas cuando Ajustes cambie la regla.
- Contestar una pausa (bloque 1, p15 y p16) y a quién no le llegó el aviso de una clase cancelada: son del Inicio (spec parte 2).
- El interruptor «Se puede reservar» de cada clase (no está dibujado).
- La pista: la hace la 3d (4.2); aquí solo se usa.

## Dónde se ejecuta y qué espera cada parte

| Parte | Tareas | Espera a | Rama y worktree |
|---|---|---|---|
| Piezas sin servidor nuevo | A1 a A6 | **S1** (la 2b y la 1c unidas a `reservas-2`) y la 3d **paso 3 y paso 4 unidos y su 5.1 unida** (duda 1) | `reservas-panel-clases`, worktree `luma\.worktrees\r-panel-clases`, salido de `reservas-2` |
| Piezas con servidor de la 2b | A7 y A8 | Lo mismo (usan `alumnaDeLaClaseAction`, de la 2b) | La misma |
| Muestrario y unión de las piezas | A9 | A1 a A8 | La misma. **Se une a `reservas-2` al pasar su revisión, con el OK del usuario**; con eso arrancan los planes de Alumnas y de Ajustes y las pantallas del Inicio (tareas 10 a 17) |
| Pantallas de Clases | B1 a B13 | A9 unida | La misma, con `reservas-2` traída. Se une al final, con el OK del usuario |

Puerto de navegador: **`E2E_PORT=3112`** (3100 a 3111 ya los usan otras sesiones: 3102 el 2f, 3107 la 2b, 3109 la 3d, 3110 el Inicio, 3111 la 3b; avisar al tomarlo). Cuando varias tareas de una tanda se programan a la vez, cada agente trabaja en su propio worktree salido de `reservas-panel-clases` (`r-pc-1`, `r-pc-2`, `r-pc-3`) y la sesión los une en fila; el navegador, la red y las capturas corren solo en `r-panel-clases`, una cosa a la vez.

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir <worktree> …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca. Rutas absolutas; nada de `cd`.
- **Commits:** en español y en el estilo del repo («Panel: …», «Clases: …»); sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`. Antes de pedir una unión: `git log --format=%B reservas-2..HEAD | grep -ci claude` da 0.
- **Nada se sube ni se une** a `reservas-2` ni a `main` sin el OK del usuario.
- **Sin migración.** Si una tarea parece necesitarla, se detiene y se avisa.
- **Next.js 16:** antes de la primera página (B2) y de las acciones nuevas (B1), leer en `node_modules/next/dist/docs/01-app/` lo de `searchParams` (es una promesa), `Suspense`/`loading`, `error` y `revalidatePath` (lo pide `AGENTS.md`).
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts[x]`), `P exec tsc --noEmit -p .` y `P lint`. Componentes: Vitest con `renderToStaticMarkup` (como el resto del repo; no hay Testing Library). Navegador: `$env:E2E_PORT='3112'; P test:e2e tests/e2e/<archivo>.spec.ts`.
- **Lo que llega al navegador:** un `.tsx` de cliente solo importa **tipos** (`import type`) de `src/lib/equipo/*`; valores, solo de módulos puros (`src/lib/panel/*` menos `src/lib/panel/clases/ventana.ts`, que es de servidor; `@/lib/booking/time`, `@/lib/booking/turno` y `@/lib/booking/huecos`). Los archivos que leen la base arrastran `node:fs` y rompen el navegador; ni `tsc` ni Vitest lo ven: sale en el navegador o en `P build`.
- **Salud:** nada de salud a `console.*`, a la bitácora ni a un error. La salud solo llega a la pantalla por lo que el servidor ya filtra (`ReservaEquipo.salud`, `AlumnaDeLaClase.salud`).
- **«Ver como»:** las lecturas con `runEquipoRead`, las acciones con `runEquipoAction` (no escriben en ese modo); la pantalla no hace nada distinto.
- **Permisos en pantalla:** la página de servidor pasa a las vistas el conjunto de permisos de la persona (`permisosParaLeer`, `src/lib/equipo/sesion.ts:19`) y lo de cada clase (`ClaseEquipo.acceso`). No hay ayudante de permisos de cliente: se lee el conjunto. El servidor vuelve a comprobar todo.
- **El error va solo (D-54):** en toda hoja, el error toma el lugar de los renglones de apoyo y de las ligas secundarias (lo hace `HojaD33`, A1); lo elegido y escrito se queda.
- **Poco texto (D-54):** solo los renglones de apoyo de la tabla de la sección 3 de la spec; la comprobación visual de cada pantalla los cuenta y dice por qué se queda cada uno.
- **Movimiento:** una sola curva (`ease-ui` / `CURVA_UI`, de la 3d, 3.1); solo `transform` y `opacity`, 250 ms o menos (lo que llega entero, como la hoja, dura lo del dibujo: respuesta 1 de la 3d); con movimiento reducido, nada. Entradas con `Entra` (5.1).
- **Responsivo:** container queries donde la pieza vive en columnas de distinto ancho; si no cabe, se quita primero lo secundario. **A 1024 con el menú abierto** (232; el contenido pierde 136).
- **Modelo:** todas las tareas con Opus en high; revisión de cada una en agente aparte con Opus en high.

## Antes de empezar

- [ ] El usuario aprobó este plan. Si no, no empezar.
- [ ] **S1 cumplido:** la 2b unida a `reservas-2` (`git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas log --oneline reservas-2 | Select-String "panel-ajustes"`). Si no, parar.
- [ ] **La 3d:** paso 3 y paso 4 unidos y la 5.1 unida (`git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas grep -n "icon?: React.ReactNode" reservas-2 -- src/components/kit/sheet.tsx` trae la prop que suma la 5.1; un `grep "icon"` solo no sirve: la `Sheet` de la 4.7 ya dice `size: 'icon'`; existen `src/components/kit/pista.tsx`, `con-lado.tsx`, `entra.tsx`, `src/lib/panel/donde-estas.ts`). Si falta algo, parar y avisar (duda 1). La 5.13 y la 5.17 **no** se esperan (A4 y A5 tocan archivos que ellas también tocan: el choque se resuelve al unir; ver A5).
- [ ] Abrir el worktree: `git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas worktree add ..\.worktrees\r-panel-clases -b reservas-panel-clases reservas-2`.
- [ ] `P install --frozen-lockfile`; si falta, `Copy-Item .env.example .env.local` con `BETTER_AUTH_SECRET`.
- [ ] **Revisar que existe cada nombre que usa el plan.** Los de la 2b se leyeron en `7a19ac2` antes de unirse: si al unirse cambió uno, se ajusta la tarea que lo usa y se anota en su commit.

| Lo que usa | De dónde (commit) | Dónde | Búsqueda |
|---|---|---|---|
| `diaAction`, `claseAction`, `entregaAction`, `buscarAlumnasAction`, `pasarListaAction`, `guardarNotaAction`, `cancelarClaseAction`, `cerrarDiaAction`, `moverClaseAction`, `cambiarCoachAction`, `reservarPorAlumnaAction`, `cambiarPorAlumnaAction`, `cancelarPorAlumnaAction` | `reservas-2` `6ece967` | `src/app/panel/clases/actions.ts` | `grep -n "export async function" src/app/panel/clases/actions.ts` |
| `semanaAction(lunes)`, `cuadroAbrirAction(dia)`, `alumnaDeLaClaseAction({classId, bookingId})`, `abrirClaseAction({date, time, coachId, durationMinutes?})`, `deshacerClaseExtraAction({classId})`, `abrirDiaAction({fecha, conIntermedios})`, `abrirSemanaAction({lunes})` (devuelve el `lote`), `deshacerSemanaAction({lote})`, `reabrirAction({date, parte})`, `cancelarTardeYRegresarAction({studentId, bookingId, motivo, dias?})` | **2b, `7a19ac2`** | `src/app/panel/clases/actions.ts:81-149` | la misma |
| `ClaseEquipo`, `ReservaEquipo`, `LugarEquipo`, `SaludParaEquipo`, `diaParaEquipo`, `claseParaEquipo` | `reservas-2` | `src/lib/equipo/dia.ts:22-216` | `grep -n "^export" src/lib/equipo/dia.ts` |
| `SemanaEquipo`, `DiaDeLaSemana` (`pasado`, `abierto`, `abreEl`, `abiertoAntes`, `huecos?`), `ClaseDeLaSemana` (`faltaron`, `cupo`, `extra`, `cancelada: {origen, por}`), `semanaParaEquipo` | **2b, `7a19ac2`** | `src/lib/equipo/semana.ts:25-94` | `grep -n "^export" src/lib/equipo/semana.ts` |
| `CuadroAbrir`, `HoraParaAbrir` (`deSiempre`, `libre`), `cuadroAbrirClase` | **2b, `7a19ac2`** | `src/lib/equipo/cuadro-abrir.ts:24-53` | `grep -n "^export" src/lib/equipo/cuadro-abrir.ts` |
| `AlumnaDeLaClase` (`reserva`, `alumna`, `telefono`, `paquete`, `salud`, `notaAlumna`, `puede`), `NO_RESERVA` | **2b, `7a19ac2`** | `src/lib/equipo/alumna-clase.ts:21-54` | `grep -n "export type AlumnaDeLaClase" -A20 src/lib/equipo/alumna-clase.ts` |
| `MOTIVOS_DEVOLVER`, `DIAS_VENCIDO` | **2b, `7a19ac2`** | `src/lib/equipo/saldo.ts:24` | `grep -n "MOTIVOS_DEVOLVER\|DIAS_VENCIDO" src/lib/equipo/saldo.ts` |
| `CancelOrigen` (`'clase' \| 'dia' \| 'manana' \| 'tarde' \| 'horario'`), columnas `cancelledBy`, `cancelOrigen` de `classSession` | **2b, `7a19ac2`** | `src/lib/booking/class-cancel.ts:20`, `src/db/schema/booking.ts:145-150` | `grep -n "cancelOrigen\|cancelledBy" src/db/schema/booking.ts` |
| `alguienAbrio` con «agregar» (D-55; en `7a19ac2` aún dice «abrir») | 2b, al unirse | `src/lib/booking/clase-extra.ts:71` | `grep -n "Alguien acaba de" src/lib/booking/clase-extra.ts` → debe decir «agregar»; si no, avisar a la 2b (no se cambia aquí) |
| `clases.abrir` en el catálogo | **2b, `7a19ac2`** | `src/lib/permissions/catalog.ts:22` | `grep -n "clases.abrir" src/lib/permissions/catalog.ts` |
| `getBookingRules`, `listaAbreMinutos`, `saludDiasAtras`, `cierraMinutos`, `abreDias` | `reservas-2` | `src/lib/booking/rules.ts:14-85` | `grep -n "abreDias\|listaAbreMinutos\|saludDiasAtras\|cierraMinutos\|export async function getBookingRules" src/lib/booking/rules.ts` |
| `studioDate`, `studioTime`, `studioInstant`, `addDays`, `daysBetween`, `weekdayOf`, `laHora`, `isRealDate` | `reservas-2` | `src/lib/booking/time.ts` | `grep -n "^export" src/lib/booking/time.ts` |
| `Equipo`, `puede`, `acceso`, `Acceso`, `SIN_PERMISO`, `NO_ENCONTRADA` | `reservas-2` | `src/lib/equipo/acceso.ts` | `grep -n "^export" src/lib/equipo/acceso.ts` |
| `runEquipoRead`, `runEquipoAction`, `permisosParaLeer` | `reservas-2` | `src/lib/equipo/sesion.ts` | `grep -n "^export" src/lib/equipo/sesion.ts` |
| `hrefDelDia`, `hrefDeClase` (contrato con el Inicio) | `reservas-2` (`bf21981`) | `src/lib/equipo/inicio/enlaces.ts:7-8` | `grep -n "export" src/lib/equipo/inicio/enlaces.ts` |
| `recibirAlumnaAction` (solo lo nombra el registro A6; lo usa el plan de Alumnas) | `reservas-2` (1c) | `src/app/panel/alumnas/actions.ts:101`, tipo `Recibir` en `src/lib/equipo/llegada.ts:18` | `grep -n "recibirAlumnaAction" src/app/panel/alumnas/actions.ts` |
| `showUndo`, `UNDO_MS`, `dismissUndo` | `reservas-2`, ropa de la 3d (4.8) | `src/components/kit/undo-toast.ts` | `grep -n "^export" src/components/kit/undo-toast.ts` |
| `Sheet` (con `icon`, 5.1), `ConfirmDialog` | 3d, 4.7 y 5.1 | `src/components/kit/sheet.tsx`, `confirm-dialog.tsx` | `grep -n "export function Sheet" -A30 src/components/kit/sheet.tsx` |
| `Pista`, `PistaOpcion`, `moverEn` | 3d, 4.2 | `src/components/kit/pista.tsx` | `grep -n "^export" src/components/kit/pista.tsx` |
| `ConLado`, `useHayLado`, `SiHayLado`, `Entra`, `PageHead` (`eyebrowPhoneOnly`) | 3d, 5.1 | `src/components/kit/{con-lado,entra,page-head}.tsx` | `grep -n "^export" src/components/kit/con-lado.tsx` |
| `Avatar`, `PersonAvatar`, `EmptyState`, `Arco`, `Notice` | 3d, 4.6 | `src/components/kit/{avatar,empty-state,arco,notice}.tsx`, `src/components/shell/person-avatar.tsx` | `grep -n "^export" src/components/kit/avatar.tsx` |
| `buttonVariants` (variante `icono`, tamaño `icon` = 44, `link`) | 3d, 4.4 | `src/components/ui/button.tsx` | `grep -n "variant\|size" src/components/ui/button.tsx` |
| `Miga`, `migasDe`, `madreDe`, `Breadcrumbs` | 3d, 3.4 | `src/lib/panel/donde-estas.ts`, `src/components/shell/breadcrumbs.tsx` | `grep -n "^export" src/lib/panel/donde-estas.ts` |
| `useRegresar`, `usePilaDeRutas`, `useRegresarDeslizando` (y `data-desliza`) | 3d, 3.4 | `src/components/shell/use-regresar.ts`, `src/lib/use-regresar-deslizando.ts` | `grep -n "^export" src/components/shell/use-regresar.ts src/lib/use-regresar-deslizando.ts` |
| `PARTES` (la entrada de Clases con `existe: false`), `partesDe`, `esDelMenu` | 3d, 3.2 | `src/components/shell/nav-items.ts` | `grep -n "clases" src/components/shell/nav-items.ts` |
| `turnoDe`, `Turno` | 2b, `7a19ac2` | `src/lib/booking/turno.ts` | `grep -n "^export" src/lib/booking/turno.ts` |
| `NoAccess` | 3d, 5.14 (si aún no está unida, la de hoy) | `src/components/shell/no-access.tsx` | `grep -n "export function NoAccess" src/components/shell/no-access.tsx` |
| Ayudantes de prueba y semilla de e2e | `reservas-2` | `tests/helpers/*.ts`, `tests/e2e/helpers.ts`, `scripts/e2e-prepare.ts`, `tests/e2e/preparar.setup.ts`, `tests/e2e/capturas-panel.spec.ts` | `grep -n "^export" tests/e2e/helpers.ts` |

- [ ] `P test tests/equipo-dia.test.ts` y las pruebas de la 2b de Clases (`P test tests/equipo-abrir-clase.test.ts tests/equipo-acciones-ajustes.test.ts`) → pasan.

## Nombres compartidos (los usan varias tareas; no se cambian sin cambiar todas)

Manda el detalle de la tarea que crea cada nombre; si al programar uno cambia, se cambia en todas las tareas que lo usan y se anota.

**Parte A (piezas; se unen a `reservas-2`):**

- `src/components/panel/hoja-d33.tsx` (**A1**): la forma de D-33 sobre la `Sheet` de la 3d (en celular sube desde abajo; en computadora, cuadro centrado):
  - `HojaD33(props: HojaD33Props)` con `{ open, onOpenChange, icono: ReactNode, titulo: string, bajoTitulo?: ReactNode, bajoTituloSoloPc?: boolean, boleto?: ReactNode, children?: ReactNode, apoyo?: ReactNode[], secundarias?: ReactNode, error?: string | null, botones: ReactNode, alta?: boolean, className? }`. Con `error`, no se pintan `apoyo` ni `secundarias` y el error va en su lugar con `role="alert"` y se mece una vez (D-54). `alta` = casi toda la pantalla (buscar una alumna).
  - `NumeroGrande({ valor: number | string, etiqueta: string })`, el número grande de D-33.
  - `BotonesHoja({ principal: ReactNode, secundario?: ReactNode })`: en computadora, uno sobre otro al centro, como el dibujo; en celular, el secundario chico a la izquierda del principal, en un renglón (D-55).
- `src/components/panel/listo.ts` (**A1**): `avisarListo<T>(texto: string, deshacer?: () => Promise<ActionResult<T>>, hecho?: (data: T) => string): void`, el «Listo» blanco de arriba (sonner con la ropa de la 3d); con `deshacer`, usa `showUndo`; con `hecho`, el aviso de después de deshacer sale del resultado (B6; aprobado el 2026-12-08: `showUndo` acepta `done` como función).
- `src/components/panel/forma.tsx` (**A1**): `Forma({ alto?: number, renglones?: number, className? })`, cargando con la forma de lo que viene (el hueso que respira, apagado con movimiento reducido). El plan del Inicio la llama `Forma`.
- `src/components/panel/boleto-clase.tsx` (**A2**): `BoletoClase({ dia?: string, hora: string | null, coach: CoachView | null, cancelada?: boolean, detalle?: ReactNode, textoCancelada?: string, tamano?: 'hoja' | 'lista', como?: 'div' | 'span' })`: hora en Young Serif (`null` dice «Elige la hora»), la foto de la coach o su inicial, «Cancelada» (o `textoCancelada`: «Se canceló», «Pasó de las … a las …», para el Inicio) tachada y la foto en gris; `como="span"` para ponerlo dentro de un botón.
- `src/lib/panel/lugares.ts` (**A3**, puro): `type EstadoLugar = 'libre' | 'ocupado' | 'elegido' | 'apartado' | 'llego' | 'falto'`, `type Lugar = { numero: number; etiqueta: string; estado: EstadoLugar; reformerId: string | null; reservaId: string | null }`, `lugaresDeClase(clase: Pick<ClaseEquipo, 'lugares' | 'terminada'>, elegido?: string | null): Lugar[]`, `lugaresDeSemana(c: Pick<ClaseDeLaSemana, 'ocupados' | 'cupo' | 'faltaron' | 'terminada'>): Lugar[]` y `llegaron(clase: Pick<ClaseEquipo, 'lugares'>): number` (decisión 10: las reservas menos las faltas; las canceladas no están en `lugares`).
- `src/components/panel/figura-lugares.tsx` (**A3**): `FiguraLugares({ lugares: Lugar[], forma?: 'auto' | 'circulos' | 'reformers', alElegir?: (l: Lugar) => void, leyenda?: boolean, tamano?: 'chica' | 'grande', etiqueta: string })`. `auto`: círculos en computadora y reformers en celular, con container query.
- `src/lib/panel/ultimas-alumnas.ts` (**A4**, puro sobre `localStorage`): `ULTIMAS_KEY = 'luma_ultimas_alumnas'`, `ULTIMAS_MAX = 5`, `leerUltimas(almacen?)`, `recordarAlumna(a, almacen?)`, `olvidarUltimas(almacen?)` (al cerrar sesión; cambio 19). Por aparato, sin servidor («Decidido en el plan sin preguntar»).
- `src/components/panel/buscar-alumna.tsx` (**A4**): `BuscarAlumnaPaso({ alElegir: (a: AlumnaEncontrada) => void, pie?: ReactNode })`, el paso de buscar (para meterlo en una hoja), y `BuscarAlumna({ open, onOpenChange, titulo, alElegir, pie? })`, la hoja **alta** con ese paso. `AlumnaEncontrada` = lo que devuelve `buscarAlumnasAction` (se toma su tipo, no se copia).
- `src/components/shell/hija-abierta.tsx` (**A5**; duda 2): `HijaAbiertaProvider` (lo monta el armazón) y `useHijaAbierta(hija: { migas: Miga[]; alCerrar: () => void } | null)`: una pantalla del menú que abre una hija **dentro de sí** (la clase junto al día en Clases; la ficha junto a la lista en Alumnas) se lo dice al armazón; en computadora salen sus «dónde estás» arriba del título y tocar el primer paso llama `alCerrar`; en celular la cabecera pasa a «LÜMA» con la ✕ (sin campana) y la ✕ y el gesto de regresar llaman `alCerrar`. Lo leen `useHijaEnPantalla()` en `breadcrumbs.tsx`, `top-bars.tsx` y `use-regresar.ts`.
- `src/lib/panel/entradas-alumnas.ts` (**A6**): `type EntradasDeAlumnas` y `ENTRADAS_ALUMNAS`, el registro de los lugares que enciende el plan de Alumnas: `suFicha: ((alumnaId: string) => string) | null` (a dónde lleva «Su ficha»), `Cambiarla: ComponentType<CambiarlaProps> | null`, `VenderYReservar: ComponentType<VenderYReservarProps> | null` (la rama de `vender6`), `AlumnaNueva: ComponentType<AlumnaNuevaProps> | null` y `LlegoSinReserva: ComponentType<LlegoSinReservaProps> | null`. Este plan los deja en `null` y define sus props; **un lugar vacío no pinta su botón**.
- `src/components/panel/hoja-alumna-clase.tsx` (**A7**): `HojaAlumnaClase({ open, onOpenChange, clase: ClaseEquipo, reserva: ReservaEquipo, permisos: ReadonlySet<PermissionKey>, cancelar?: (ctx: CtxCancelar) => ReactNode, entradas?: EntradasDeAlumnas /* solo el muestrario */ })`; exporta también `TelefonoConLigas({ telefono, nombre })` (el teléfono con llamar y WhatsApp como una pieza; lo usan las tareas 11 y 12 del Inicio): lee `alumnaDeLaClaseAction` y enseña su paquete, su lugar, el teléfono con llamar y WhatsApp (la coach no lo ve: llega `null`), la salud si llega, «Su ficha» y «Cambiarla» desde `ENTRADAS_ALUMNAS` («Cambiarla», solo a tiempo: `puede.cancelar === 'a_tiempo'`, cambio aceptado 26), y «Cancelar su reserva» si `cancelar` existe y la reserva no está marcada «Llegó». `cancelar` es el paso de cancelar que pone la B8 dentro de la misma hoja (`CtxCancelar = { alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void }`).
- `src/components/panel/hoja-reservar.tsx` (**A8**): `HojaReservar({ open, onOpenChange, dia: string, dias?: string[], clase?: ClaseEquipo, alumna?: AlumnaEncontrada, cambiar?: { bookingId: string; studentId: string; alCambiar?: (r: CambioHecho) => void; alDejarla?: () => void }, permisos, alTerminar?: () => void })`: buscar a la alumna (si no viene), elegir la clase del día (si no viene; con `dias`, desde la ficha, la pista del día arriba) y el lugar con `FiguraLugares`; casos «lugar ganado», «sin clases» (con `ENTRADAS_ALUMNAS.VenderYReservar` **y** `paquetes.vender` o `paquetes.cortesia`; si no, solo «Elegir a otra alumna») y «clase llena»; con `cambiar`, usa `cambiarPorAlumnaAction` y los textos del bloque 2; con `cambiar.alCambiar`, al salir bien no avisa y le pasa `CambioHecho = { bookingId: string; reformerNumber: number; time: string }` (exportado) a quien la cambió; «No, dejarla donde está» llama `cambiar.alDejarla` (sin él, cierra) (cambio aceptado 25); sin red, al guardar o al volver a leer tras «lugar ganado», la hoja dice «No se pudo …» con lo elegido intacto y nada sube al `error.tsx` (`guardarReserva`, cambio aceptado 26). «Es una alumna nueva» sale si `ENTRADAS_ALUMNAS.AlumnaNueva` existe **y** hay `alumnas.alta`.
- El muestrario (duda 3), que **solo existe en pruebas** (fuera de `E2E=1` da `notFound()`): la puerta (`src/lib/panel/muestrario.ts`, `existeElMuestrario`; `src/app/panel/muestrario/layout.tsx`; `src/app/panel/muestrario/datos.ts`, `puertaDelMuestrario` y `claseDeMuestra`; `E2E: '1'` en `playwright.config.ts`) la crea **A1**; **cada pieza crea su propia página** `src/app/panel/muestrario/<pieza>/page.tsx` (`hoja-d33` A1, `boleto` A2, `lugares` A3, `buscar` A4, `hija` A5, `alumna` A7, `reservar` A8) y sus capturas `tests/e2e/capturas-piezas-<pieza>.spec.ts` (con `tests/e2e/capturas-piezas-comun.ts`, A1); **A9** hace el índice (`src/app/panel/muestrario/page.tsx`), la de las entradas de prueba (`entradas/`) y `tests/e2e/piezas.spec.ts`.

**Parte B (Clases):**

- `src/lib/panel/clases/direccion.ts` (**B2**, puro): `type DireccionClases = { dia: string; clase: string | null; vista: 'dia' | 'semana'; semana: string | null }`, `leerDireccion(sp: Record<string, string | string[] | undefined>, hoy: string): DireccionClases` (una fecha inválida da `hoy`; `vista` solo `semana` o `dia`; `semana` es un lunes o `null`) y `hrefClases(d: Partial<DireccionClases>): string`, que para `{dia}` y `{dia, clase}` da **lo mismo** que `hrefDelDia` y `hrefDeClase` (contrato; se prueba). `&vista=semana&semana=<lunes>` es nuevo y solo suma («Decidido en el plan sin preguntar»).
- `src/lib/panel/clases/dia.ts` (**B2**, puro): `turnosDe(clases)` (mañana y tarde, para «Abrir ya» en el primer turno y para cerrar), `cierreDelDia(clases): 'dia' | 'manana' | 'tarde' | null` (con `ClaseEquipo.cancelada.origen`), `fraseVacio({ pasado, esCoach, descansa, nombreDia })`, `nombreDeClase(clase): string` («Martes 8 AM», para «dónde estás»).
- `src/lib/panel/clases/ventana.ts` (**B1**, servidor) y `ventanaDeDiasAction()` en `src/app/panel/clases/actions.ts` (**B1**; «Decidido en el plan sin preguntar»): `VentanaDeDias = { hoy: string; desde: string /* hoy − 30 */; vistaHasta: string; abiertosAntes: string[]; armadoHasta: string /* hoy + abreDias + 7 */ }`.
- `ClaseEquipo.cancelada: { origen: CancelOrigen | null; por: string | null } | null` (**B1**, en `src/lib/equipo/dia.ts`; «Decidido en el plan sin preguntar»): lo mismo que ya trae `ClaseDeLaSemana` de la 2b, para pintar «quién la canceló» y saber si se cerró el día, la mañana o la tarde.
- `src/app/panel/clases/page.tsx` (**B2**, servidor) y `clases-vista.tsx` (**B2**, cliente): la página lee la dirección, los permisos y los datos del día (o de la semana) y monta `ClasesVista`, que decide qué vista va (día o semana; en celular, los días que se recorren) y qué hoja está abierta. Las hojas se abren con `useHojasDeClases()` (`src/app/panel/clases/hojas.tsx`, **B2**): `abrir(h: HojaDeClases)` con `type HojaDeClases = { tipo: 'agregar', dia, hora? } | { tipo: 'alumna', clase, reserva, paso? } | { tipo: 'reservar', dia, clase? } | { tipo: 'cancelar-clase', clase } | { tipo: 'mover', clase } | { tipo: 'coach', clase } | { tipo: 'cerrar-dia', dia } | { tipo: 'reabrir', dia, parte } | { tipo: 'abrir-ya', dia }`. «Abrir ya toda la semana» no es hoja: la vista de la semana (B6) llama la acción y avisa «Listo» con «Deshacer». **B2 crea un archivo por hoja** con un componente vacío que devuelve `null`; cada tarea llena **solo el suyo**: `hoja-agregar.tsx` (`agregar`, B7), `hoja-alumna.tsx` (`alumna`, B8), `hoja-reservar-clases.tsx` (`reservar`, B9), `hoja-cancelar-clase.tsx` (`cancelar-clase`, B10), `hoja-mover.tsx` (`mover` y `coach`, B11), `hoja-cerrar-dia.tsx` (`cerrar-dia` y `reabrir`, B12) y `hoja-abrir-ya.tsx` (`abrir-ya`, B4; la usa también la semana, B6).
- Vistas, un archivo cada una, que B2 deja vacías y llena su tarea: `vista-dia.tsx` (**B3**), `dias-celular.tsx` (**B4**), `vista-clase.tsx` (**B5**), `vista-semana.tsx` (**B6**).
- Datos de prueba: **B2** suma de una vez a `scripts/e2e-prepare.ts` todo lo que usan las pruebas de navegador de B3 a B12 (y la cuenta de Recepción, si aún no la sumó el Inicio), para que ninguna otra tarea toque ese archivo.
- Pruebas de navegador, un archivo por tarea: `tests/e2e/clases-<tarea>.spec.ts`; capturas, un archivo por tarea: `tests/e2e/capturas-clases-<tarea>.spec.ts`, con la forma de `capturas-panel.spec.ts` (`CAPTURAS=1`, `ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 }`, `fidelidad/clases/<ancho>/<estado>.png`).

### Cambios aceptados al escribir las tareas (mandan sobre lo de arriba)

Las tareas se escribieron leyendo el código y el CSS; donde no cabía lo de arriba, lo cambiaron así (2026-12-08):

1. **`Lugar` suma `alumna: string | null`** y `FiguraLugares` suma `paraQuien?: string` (la figura grande escribe el nombre bajo cada lugar, `p1-linea.js:297`).
2. **`FiguraLugares forma="auto"` decide por el corte del armazón (`lg`, 1024), no por container query:** la regla es «reformers en celular, círculos en computadora», es decir, por aparato.
3. **`BotonesHoja` va como manda el CSS** (`libre-d.css:610-614`): en celular uno sobre otro; en computadora en un renglón, el principal a la derecha. Suma `enFila?`: en celular, el secundario chico a la izquierda (D-55, `p6-linea.css:31-34`), para «Agregar una clase».
4. **`AlumnaElegida = { id, name, lastName }`** (`src/lib/panel/ultimas-alumnas.ts`) es lo que dan `alElegir`, `HojaReservar.alumna` y las entradas de Alumnas: las últimas abiertas quedan en el aparato y no guardan correo ni teléfono. `AlumnaEncontrada` cabe donde se pide `AlumnaElegida`. `BuscarAlumna` y `BuscarAlumnaPaso` suman `etiqueta?` («¿Para quién?»).
5. **`hoja-d33.tsx` exporta además** `CuerpoHojaD33`, `CambiaEncabezado` (cambia ícono, título y alto sin cerrar la hoja), `Pie`, `Tropiezo`, `NumerosGrandes` y `FotoHoja`; `NumeroGrande` suma `icono?`; `CuerpoHojaD33` acepta `className?` (aprobado el 2026-12-08, para el 14 de B12 en celular). A1 crea `src/lib/panel/lectura.ts` y `src/components/panel/use-lectura.ts` (`useLectura`, una lectura que no se pisa), que usan A4, A7 y A8.
6. **Las entradas de Alumnas de contenido no llevan `open`:** `Cambiarla`, `VenderYReservar` y `AlumnaNueva` se pintan dentro de la hoja ya abierta, con `volver` y `cerrar` (`alCrear` la nueva); solo `LlegoSinReserva` es hoja propia.
7. **`hoja-reservar.tsx` exporta `PasosReservar`** (los pasos dentro de una hoja abierta; los usa «Cambiarla»), `PasoSinClases` y `PasoLlena`; **`HojaReservar` y `PasosReservar` sí llevan `permisos`**: con él se decide si salen «Venderle un paquete» (`paquetes.vender` o `paquetes.cortesia`) y «Es una alumna nueva» (`alumnas.alta`); la reserva la vuelve a revisar el servidor (`reservas.alumnas`) y cada clase trae `acceso`. (Corregido el 2026-12-08 con la revisión: antes decía que no los llevaba.)
8. **`hoja-alumna-clase.tsx` exporta `DetalleAlumnaClase`**, `accionesDeAlumna` y `CuerpoAlumnaClase`: en computadora la alumna se abre **dentro de la columna de la clase** (`p1-linea.css:162-165`), no en un cuadro encima; B8 la pone ahí. `DetalleAlumnaClase` acepta `className?`: B8 le pasa la letra 14 (`lg:text-[0.875rem]`) solo en la lista (aprobado el 2026-12-08).
9. **`HijaAbiertaProvider` suma `inicial?`** (solo pruebas); `hija-abierta.tsx` exporta `migasEnPantalla`, `esPantallaHija`, `alTocarMiga` y `claveDeMigas`.
10. **Nuevos de la parte A:** `src/lib/panel/telefono.ts` (`ligasDeTelefono`; el plan del Inicio, tarea 11, debería usarlo en vez de `digitosDeTelefono`, que vive en un archivo que lee la base), `src/lib/panel/reservar.ts`, `src/lib/panel/muestrario.ts` y `E2E: '1'` en `playwright.config.ts` (los dos de A1).
11. **`ClaseEquipo.cancelada = { origen: CancelOrigen; por: string | null } | null`**, sin `null` en `origen`, como `ClaseDeLaSemana` de la 2b (una cancelada de antes de la 0023 cuenta como `'clase'`).
12. **`VentanaDeDias` suma `descansa: number[]`** (los días sin horario de atención, para «El domingo el estudio descansa.»); si lo armado está vacío o atrás, `armadoHasta` = hoy + `abreDias` + 7. `ventana.ts` lleva `import 'server-only'` (lee la base); el cliente solo importa su tipo.
13. **Lo puro de Clases suma funciones** (solo suma): `lunesDe` en `direccion.ts`; en `dia.ts` (B2): `puedeVerClases`, `nombreDelDia`, `elDia`, `mesDe`, `rangoDeSemana`, `juntar`, `estadoDelDia`, `clasesALaVista`, `quienCerro`, `sePuedeAbrir`, `DIAS_CORTOS`; `fraseVacio` devuelve `{ titulo, texto }`; B3 suma `etiquetaDeLugares`, `quedanDeClase` y, con «La que sigue», `laQueSigue`; B4 suma `diasDeLaTira`, `intermediosDe` y `diaCorto`; archivo nuevo `src/lib/panel/clases/clase.ts` (B5: `cuandoEmpieza(c, ahora, en)` → `{ texto, punto }`, `nombreCorto`, `marcaDe`, `textoDeSalud`, `largoDeNota`, `cortarNota`); archivo nuevo `src/lib/panel/clases/semana.ts` (B6: `tituloDeSemana`, `rangoLargo`, `resumenDeSemana`, `resumenDelDia` → `{ n, texto }`, `llegaronDeClase`, `sePuedeAbrirYa`, `porAbrir`, `gruposPorCoach`, `textoDeshacerSemana`).
14. **El contexto de las hojas va en `src/app/panel/clases/contexto.ts`** (`HojaDeClases`, `PropsDeHoja<T>`, `useHojasDeClases`, `useContextoDeClases`), para que no haya ciclo con `hojas.tsx`; las hojas importan de `./contexto` y reciben `{ hoja, open, onOpenChange }`.
15. **Las vistas** conservan su raíz con marca (`data-vista="dia|clase|semana|dias"` con `data-dia`, `data-clase` o `data-semana`) y sus props son las de B2 (`VistaDia({ dia, clases, error, claseAbierta })`, `DiasCelular({ dia })`, `VistaClase({ clase, error, alCerrar })`, `VistaSemana({ semana, error, lunes, dia, foto })`); los permisos, la ventana, `abrirClase` y `cerrarClase` llegan por `useContextoDeClases()`.
16. **`&fallar=dia|clase|semana`** en la página, solo con `E2E=1`, para capturar los errores.
17. **Las capturas de Clases piden además `CAPTURAS_CLASES=1`**: con la red sola (`CAPTURAS=1`) no se crea ningún dato de Clases, tampoco las cuentas de Recepción y de la coach de Clases ni la liga de Angelia (`preparar.setup.ts` salta esas dos sesiones), y la red de la alumna no cambia. Quien use esas cuentas en sus capturas necesita `CAPTURAS_CLASES=1`. (Corregido el 2026-12-10 con lo que se programó en B2; manda sobre lo que diga su paso 12.)
18. **Datos de prueba** (B2): `RECEPCION` (`recepcion@prueba.mx`, «Recepción Prueba»), `COACH_CLASES` (`coach-clases@prueba.mx`, «Coach Clases», ficha de Angelia), `CLASES_E2E`, `datosClases()`, `DatosClases` y `enClases()` en `tests/e2e/helpers.ts`, y `tests/e2e/fixtures/clases.json` (`lista`, `tarde`, `aTiempo`, `pasado`, `coachSinClases`, `visto`, `abrirYa`, `agregar`, `sinAbrir`, `semanaAbrir`, `reservar`, `cambios`, `cerrar`, `cerradoTarde`, `cerradoTodo`, `sinClases`, `alumnas`). Ninguna otra tarea toca `scripts/e2e-prepare.ts`. El Inicio (su tarea 10) usa `RECEPCION` con este nombre si llega después, y su clase cancelada de esta noche va con **Andrea**, no con Angelia.
19. **Las últimas alumnas se borran al cerrar sesión** (la tableta de recepción la usan varias personas): A4 exporta `olvidarUltimas(almacen?)` y suma su llamada en `src/lib/hooks/use-sign-out.ts`, con su prueba. Lo toca también la 5.13 de la 3d: **no se espera**; si al traer `reservas-2` ya lo cambió, se resuelve el choque al unir, conservando lo de la 3d y sumando solo el import y la llamada.
20. **El muestrario (A9) prueba las entradas de Alumnas con una de mentira:** con una `Cambiarla` de prueba, la hoja de la alumna cambia de contenido **sin bajar y volver a subir**; y `LlegoSinReserva`, que es hoja propia, se abre sin que la de abajo parpadee. Para ponerlas, `HojaAlumnaClase` acepta `entradas?` (A7; lo más simple: el registro no se toca y solo la página `muestrario/entradas` lo usa). Si no pasa, el contrato de `ENTRADAS_ALUMNAS` se corrige ahí, antes de unir las piezas, no cuando el plan de Alumnas ya lo use.
21. **`E2E: '1'`** (A1, en `webServer.env` de `playwright.config.ts`) es la señal de pruebas del muestrario y de `&fallar=`; siempre junto con «no es producción», como ya hace `src/app/panel/vista-previa-prueba/page.tsx:32`.
22. **Lo que fijó la revisión de la parte B** (2026-12-08): `ClaseEquipo` suma `ofreceLugar: boolean` (`modoEspera(c.startsAt, now, rules) === 'turnos'`, B1; lo lee `primeraEnEspera` de B8). `contexto.ts` suma `abrirClase` y `cerrarClase` (con `useRef`; `abrirClase` hace `replace` si ya hay una clase abierta) y `HojasDeClasesProvider` cuenta las aperturas (`vez`, la `key` de las siete hojas: cada apertura empieza en blanco). `sePuedeAbrir(fecha, ventana)` va en `dia.ts` (B2). B2 suma a los datos `semanaAbrir.comparte`, `pasado.semana`, `pasado.saludPasada`, `listaCerrada`, `CLASES_E2E.saludPasada`, `.coachNueva` (Yuridia, instructora sin cuenta, `visible: false`) y `.alumnas.listaCerrada`, y un séptimo día en `lejos`.
23. **Nuevos de B7 a B12** (solo suman): `src/lib/panel/clases/textos.ts` (B7: `textoDeFallo`, `sinDetalle`, `intentar`, `yLesAvisamos`, `cuandoEsElDia`; lo usan B8, B10, B11 y B12); `src/app/panel/clases/elegir.tsx` (B7: `useRejilla`, `useBrinco`, `PastillaHora`, `FotoCoach`, `TarjetaCoach`, `Etiqueta`, `columnas`; lo usan B8 y B11); `src/app/panel/clases/mensaje.tsx` (B10: `LigaMensaje`, `CampoMensaje`; lo usa B12); los puros `agregar.ts` (B7), `cancelar-reserva.ts` (B8), `cancelar-clase.ts` (B10, con `alumnasConLugar`, que usan B11 y B12), `mover.ts` (B11) y `cerrar.ts` (B12, con `parteQueSeManda`); `hoja-alumna-clase.tsx` (A7) exporta además `Circulos` (B8; un `export` y nada más); B8 toca `vista-clase.tsx` de B5 (en computadora la alumna se abre en la lista); y un servidor nuevo de B11, sin migración: `src/lib/equipo/coaches-clase.ts` (`coachesParaClase`, `CoachesDeLaClase`, `CoachParaClase`) y `coachesDeLaClaseAction(classId)` en `src/app/panel/clases/actions.ts`, porque `cuadroAbrirAction` pide `clases.abrir` y no lee días después de lo armado (si la 2b prefiere hacerlo ella, B11 solo cambia de dónde importa).
24. **Cambios a la parte A aprobados por el usuario el 2026-12-08** (mandan sobre la parte A de `a742500`; ningún nombre cambia, solo suman): (1) `DetalleAlumnaClase` (A7) acepta `className?` y B8 le pasa la letra 14 solo en la lista (`p1-linea.css:165`); la hoja de la alumna, también la del Inicio, se queda en 15. (2) `CuerpoHojaD33` (A1) acepta `className?`; B12 lo usa para el 14 de celular. (3) `LeyendaLugares` (A3) suma «Lugar sin reservar» (`p6-linea.js:185`); B6 la usa. (4) `avisarListo` (A1) suma `hecho?: (data: T) => string` y `showUndo` (`components/kit/undo-toast.ts`) acepta `done` como función del resultado; B6 lo usa para el «Deshacer» de la semana. Por (4), A1 toca `components/kit` y corre `red alumna`.
25. **Cambios del 2026-12-09 pedidos por el plan de Alumnas y aprobados por el usuario** (mandan sobre lo de arriba; ningún nombre de arriba cambia, solo suman): (1) **A8:** `hoja-reservar.tsx` exporta `CambioHecho = { bookingId: string; reformerNumber: number; time: string }` y `avisarHecho(r, { nombre, time, cambiar? })`; `cambiar` suma `alCambiar?: (r: CambioHecho) => void` (si viene, al salir bien A8 no avisa «Listo» y le pasa la reserva nueva a quien la cambió: el «Deshacer» de «Cambiarla», D-37) y `alDejarla?: () => void` («No, dejarla donde está» lo llama; si no viene, cierra como hoy). Con `cambiar`, los textos del bloque 2 tomados del dibujo (`cambiarP`, `p2-linea.js:334-352`): «Cambiar a Sofía de clase», «¿En qué lugar?», «Aquí está», «Es la misma clase de su paquete: no usa otra.», «No, dejarla donde está», «Pasarla al lugar N», «Cambiándola…», «Regresar» y «Listo. Sofía pasó a las 10:00 AM, lugar 4.». `reservar.ts` suma `tituloDelPaso`, `textoDelBoton`, `textoCambio` y `esSuClase`. Con esto, la tarea 12 del plan de Alumnas salta su paso 1 (sus dudas D-T12 y D-T12b quedan con A). (2) **B5:** «Reservar por una alumna», en una clase de hoy que no ha terminado (no cancelada, con `reservas.alumnas`), abre `ENTRADAS_ALUMNAS.LlegoSinReserva` si existe; si no existe, o en cualquier otra clase, el reservar de siempre. `clase.ts` (B5) suma `abreLlegoSinReserva`. (3) **A6:** el comentario de `recibirAlumnaAction` dice lo que pide su zod (`alumna: { tipo: 'existe', studentId } | { tipo: 'nueva', datos }`); antes decía «sin `tipo`».
26. **Cambios del 2026-12-09 pedidos por las revisiones del plan de Alumnas y aprobados por el usuario** (mandan sobre lo de arriba; ningún nombre de arriba cambia, solo suman): (1) **A8:** sin red, la acción lanza (`fetch` falla) y, en React 19, una promesa rechazada dentro de una transición llega al `error.tsx`. `hoja-reservar.tsx` exporta `guardarReserva(p: { cambiar?: { bookingId: string; studentId: string }; studentId: string; classId: string; reformerId: string }): Promise<AlGuardar>` y `AlGuardar` (`{ tipo: 'hecho'; data } | { tipo: 'fallo'; q; message; leida } | { tipo: 'sin-red' }`): guarda (`cambiarPorAlumnaAction` o `reservarPorAlumnaAction`), vuelve a leer la clase tras «lugar ganado» o «llena» y, si algo de eso lanza, da `sin-red` en lugar de rechazar. Con `sin-red`, la hoja dice `textoSinRed(cambiar)` («No se pudo cambiar. Revisa tu internet y vuelve a intentar.» o «No se pudo reservar. …», nuevo en `reservar.ts`) con lo elegido intacto (la clase, el lugar y el paso). (2) **A7 y B8:** «Cambiarla» sale solo si `datos.puede.cancelar === 'a_tiempo'` (`AlumnaDeLaClase.puede.cancelar`, `src/lib/equipo/alumna-clase.ts:37-42`: la regla de horas de `cancelKind` que usa la ficha de Alumnas por el servidor). Lo decide `accionesDeAlumna` (A7), que B8 ya llama: B8 no cambia. Para que el muestrario de A9 siga enseñando «Cambiarla» a cualquier hora, `claseDeMuestra` (A1) elige una clase a tiempo (`cancelKind(...) === 'a_tiempo'`). (3) **A1:** `NumerosGrandes` suma `enFila?: boolean`: en celular, cada número en renglón, número y texto lado a lado, `10 14`, 10 entre ellos y sin ícono (`.b1-nf`, `p1-linea.css:202-203`; la hoja de ajustar de Alumnas, `p2-linea.js:229`, y cerrar un día, `p1-linea.js:354`). Sin él, nada cambia. B12 lo usa en lugar del envoltorio que tenía (las mismas clases) y su comprobación visual junto a `cerrar-cel` lo mira. (4) **A6:** `LlegoSinReserva` manda `llegada: true` solo si la clase ya empezó o su reserva ya cerró; si no, `llegada: false` (reserva normal, con aviso a la alumna). Lo decide la tarea 13 del plan de Alumnas; B5 no cambia.
27. **Lo que la parte A sumó al programarse** (2026-12-09; manda el código, no las tareas A1 a A9): (1) **A1:** `showUndo` suma `kind?: AvisoKind` (`'listo'`, con la palomita; `avisarListo` lo pasa solo); `hoja-d33.tsx` exporta `useHojaAbierta()` (¿sigue abierta la hoja de la que esto es parte?; `PasosReservar` la lee sola, sin prop `abierta`); `alta` lleva alto fijo también en computadora; `useLectura` dice `NETWORK_ERROR` si la acción rechaza. (2) **A3:** `FiguraLugares.pasada?` (círculos de 13 aunque nadie haya reservado; la usa B6) y `etiqueta` es el nombre del grupo («Clase de las 10:00 AM»): el conteo ya lo dice la figura. (3) **A7:** `ligasDeTelefono()` da además `texto`, lo que se ve, del mismo número que se marca. (4) **A8:** `guardarReserva` recibe `perdidos?: Intento[]` (los intentos sin respuesta) y `AlGuardar` suma `en-otra` (al cambiarla, la que se guardó fue otra clase: paso `ya-cambiada`) y `recuperada?`; en la lista de clases, donde ella ya está sale «Ya tiene lugar» y no se elige; «Regresar» vuelve del lugar a la lista. `reservar.ts` da `diaDeLaClase(fecha, hoy)`, `textoLugares` y `hayLugarLibre` (lo apartado para la espera no está libre): B3, B4, B7 y B10 usan esas; `dia.ts` ya no trae `fechaLarga`. (5) **Piezas aparte:** `src/components/panel/no-se-leyo.tsx` (`NoSeLeyo({ mensaje, alReintentar })`; B7 le suma `salir?` y `alSalir?`, y no hay otra en `elegir.tsx`) y `src/components/panel/piezas-reservar.tsx` (`FilaAlumna`, `FilaNueva`, `PasoSinClases`, `tituloSinClases`; no importa `entradas-alumnas`, para que Alumnas las use sin cerrar el ciclo). (6) **Para la parte B:** `src/lib/panel/hojas.ts` (B2: una hoja solo cierra su propia apertura; la usa también Alumnas), `HojaDeClases` de `alumna` suma `paso?` (B8) y `textoDeSalud` es una sola, en `clase.ts` (B5), que también usa A7.
28. **B9 sí tocó `scripts/e2e-prepare.ts`** (2026-12-11; solo suma, contra lo que dice el 18): `reservarGasta`, un sábado después de lo armado con cuatro clases vacías de Andrea (`primera.computadora`, `primera.telefono`, `ganado` y `corte`) y sus siete alumnas (`CLASES_E2E.alumnas.gastan`: Wendy, Wanda, Yola, Yuri, Abril, Zoe y Zaira). Es lo único que `clases-reservar.spec.ts` deja reservado: `reservar.libre`, Rosa y Elsa quedan como estaban, y ninguna otra prueba usa ese día.

## Archivos

| Archivo | Tarea | Qué hace |
|---|---|---|
| `src/components/panel/hoja-d33.tsx`, `listo.ts`, `forma.tsx`, `use-lectura.ts`; `src/lib/panel/lectura.ts`; la puerta del muestrario: `src/lib/panel/muestrario.ts`, `src/app/panel/muestrario/{layout.tsx,datos.ts}`, `playwright.config.ts` (`E2E: '1'`); su página `src/app/panel/muestrario/hoja-d33/`; `src/components/kit/undo-toast.ts` (`done` como función, aprobado el 2026-12-08); `tests/hoja-d33.test.tsx`, `tests/muestrario.test.ts`, `tests/undo-toast.test.ts`, `tests/e2e/capturas-piezas-comun.ts`, `tests/e2e/capturas-piezas-hoja-d33.spec.ts` | A1 | La hoja D-33, el «Listo», cargando con forma, la lectura que no se pisa y la puerta del muestrario |
| `src/components/panel/boleto-clase.tsx`; `src/app/panel/muestrario/boleto/`; `tests/boleto-clase.test.tsx`, `tests/e2e/capturas-piezas-boleto.spec.ts` | A2 | El boleto |
| `src/lib/panel/lugares.ts`, `src/components/panel/figura-lugares.tsx`; `src/app/panel/muestrario/lugares/`; `tests/lugares.test.ts`, `tests/figura-lugares.test.tsx`, `tests/e2e/capturas-piezas-lugares.spec.ts` | A3 | La figura de lugares |
| `src/lib/panel/ultimas-alumnas.ts`, `src/components/panel/buscar-alumna.tsx`, `src/lib/hooks/use-sign-out.ts` (suma `olvidarUltimas()`); `src/app/panel/muestrario/buscar/`; `tests/ultimas-alumnas.test.ts`, `tests/buscar-alumna.test.tsx`, `tests/e2e/capturas-piezas-buscar.spec.ts` | A4 | Buscar una alumna |
| `src/components/shell/hija-abierta.tsx` (nuevo); `src/components/shell/{breadcrumbs.tsx,top-bars.tsx,use-regresar.ts,shell.tsx}` (lo mínimo); `src/app/panel/muestrario/hija/`; `tests/hija-abierta.test.tsx`, `tests/e2e/capturas-piezas-hija.spec.ts` | A5 | La hija dentro de una pantalla del menú |
| `src/lib/panel/entradas-alumnas.ts`; `tests/entradas-alumnas.test.ts` | A6 | El registro de las entradas de Alumnas (sin página) |
| `src/components/panel/hoja-alumna-clase.tsx`, `src/lib/panel/telefono.ts`; `src/app/panel/muestrario/alumna/`; `tests/hoja-alumna-clase.test.tsx`, `tests/e2e/capturas-piezas-alumna.spec.ts` | A7 | La alumna desde la clase |
| `src/components/panel/hoja-reservar.tsx`, `src/lib/panel/reservar.ts`; `src/app/panel/muestrario/reservar/`; `tests/hoja-reservar.test.tsx`, `tests/e2e/capturas-piezas-reservar.spec.ts` | A8 | Reservar por una alumna |
| `src/app/panel/muestrario/page.tsx` (el índice), `src/app/panel/muestrario/entradas/`, `tests/e2e/piezas.spec.ts` | A9 | El índice, las entradas de prueba, el navegador de todas y la unión |
| `src/lib/equipo/dia.ts` (cambia), `src/lib/panel/clases/ventana.ts`, `src/app/panel/clases/actions.ts` (suma `ventanaDeDiasAction`); `tests/equipo-dia.test.ts` (suma), `tests/clases-ventana.test.ts`, `tests/equipo-acciones.test.ts` y `tests/equipo-acciones-ajustes.test.ts` (`vi.mock('server-only')`), `tests/hoja-reservar.test.tsx` (su armador de `ClaseEquipo` suma `cancelada: null` y `ofreceLugar: false`) | B1 | Lo que les falta a las lecturas |
| `src/components/shell/nav-items.ts` (Clases `existe: true`), `tests/nav.test.ts`; `src/lib/panel/clases/{direccion,dia}.ts`, `tests/clases-direccion.test.ts`, `tests/clases-dia.test.ts`; `src/app/panel/clases/{page,loading,error,clases-vista,hojas,tropiezo}.tsx`, `contexto.ts` y los archivos vacíos de vistas y hojas; `tests/clases-pagina.test.tsx`; `scripts/e2e-prepare.ts`, `tests/e2e/{preparar.setup.ts,helpers.ts}`; `tests/e2e/clases-direcciones.spec.ts` | B2 | Encender Clases, la dirección, el esqueleto y los datos de prueba |
| `src/app/panel/clases/vista-dia.tsx`, `src/lib/panel/clases/dia.ts` (suma), `tests/clases-dia.test.ts` (suma); `tests/e2e/clases-dia.spec.ts`, `tests/e2e/capturas-clases-dia.spec.ts` | B3 | El día |
| `src/app/panel/clases/dias-celular.tsx`, `hoja-abrir-ya.tsx`, `src/lib/panel/clases/dia.ts` (suma), `tests/clases-dia.test.ts` (suma); `tests/e2e/clases-dias-celular.spec.ts`, `capturas-clases-dias.spec.ts` | B4 | Los días en celular y «Abrir ya» |
| `src/lib/panel/clases/clase.ts`, `tests/clases-clase.test.ts`, `src/app/panel/clases/vista-clase.tsx`; `tests/e2e/clases-clase.spec.ts`, `capturas-clases-clase.spec.ts` | B5 | Una clase y pasar lista |
| `src/lib/panel/clases/semana.ts`, `tests/clases-semana.test.ts`, `src/app/panel/clases/vista-semana.tsx`, `playwright.config.ts` (proyecto `semana-abrir`); `tests/e2e/clases-semana.spec.ts`, `clases-semana-abrir.spec.ts`, `capturas-clases-semana.spec.ts` | B6 | La semana y las semanas pasadas |
| `src/lib/panel/clases/textos.ts`, `src/lib/panel/clases/agregar.ts`, `src/app/panel/clases/elegir.tsx`, `src/app/panel/clases/hoja-agregar.tsx`; `tests/clases-textos.test.ts`, `tests/clases-agregar.test.ts`, `tests/e2e/clases-agregar.spec.ts`, `capturas-clases-agregar.spec.ts` | B7 | Agregar una clase (`textos.ts` y `elegir.tsx` los usan B8, B10, B11 y B12) |
| `src/lib/panel/clases/cancelar-reserva.ts`, `src/app/panel/clases/hoja-alumna.tsx`, `cancelar-reserva.tsx`, `vista-clase.tsx` (de B5: la alumna en la lista), `src/components/panel/hoja-alumna-clase.tsx` (solo `export Circulos`); `tests/clases-cancelar-reserva.test.ts`, `tests/cancelar-reserva.test.tsx`, `tests/e2e/clases-alumna.spec.ts`, `capturas-clases-alumna.spec.ts` | B8 | La alumna desde la clase y cancelar su reserva |
| `src/app/panel/clases/hoja-reservar-clases.tsx`; `tests/e2e/clases-reservar.spec.ts`, `capturas-clases-reservar.spec.ts` | B9 | Reservar por una alumna desde Clases |
| `src/lib/panel/clases/cancelar-clase.ts`, `src/app/panel/clases/mensaje.tsx`, `hoja-cancelar-clase.tsx`; `tests/clases-cancelar-clase.test.ts`, `tests/e2e/clases-cancelar-clase.spec.ts`, `capturas-clases-cancelar-clase.spec.ts` | B10 | Cancelar una clase (`alumnasConLugar` lo usan B11 y B12; `mensaje.tsx`, B12) |
| `src/lib/equipo/coaches-clase.ts`, `src/app/panel/clases/actions.ts` (suma `coachesDeLaClaseAction`), `src/lib/panel/clases/mover.ts`, `src/app/panel/clases/hoja-mover.tsx`; `tests/equipo-coaches-clase.test.ts`, `tests/clases-mover.test.ts`, `tests/e2e/clases-mover.spec.ts`, `capturas-clases-mover.spec.ts` | B11 | Mover una clase o cambiar de coach |
| `src/lib/panel/clases/cerrar.ts`, `src/app/panel/clases/hoja-cerrar-dia.tsx`; `tests/clases-cerrar.test.ts`, `tests/e2e/clases-cerrar.spec.ts`, `capturas-clases-cerrar.spec.ts` | B12 | Cerrar un día y volver a abrirlo |
| `tests/e2e/accesibilidad.spec.ts` (suma Clases), las pruebas de navegador que rompa encender Clases | B13 | Cierre |

## Tareas, dependencias y tareas de la 3d

| Tarea | Qué | Depende de (este plan) | De la 3d | Archivos que toca |
|---|---|---|---|---|
| **A1** | Hoja D-33, `NumeroGrande`, `BotonesHoja`, `avisarListo`, `Forma`, `useLectura`; la puerta del muestrario y su página | — | 4.7 (`Sheet`, `ConfirmDialog`), 5.1 (`Sheet.icon`), 4.8 (ropa del «Listo»), 4.4 (botones), 4.3 (`.mece`), 3.1 (`CURVA_UI`) | `components/panel/{hoja-d33.tsx,listo.ts,forma.tsx,use-lectura.ts}`, `lib/panel/{lectura,muestrario}.ts`, `app/panel/muestrario/{layout.tsx,datos.ts,hoja-d33/}`, `playwright.config.ts`, `components/kit/undo-toast.ts` (aprobado el 2026-12-08: A1 corre `red alumna`), `tests/{hoja-d33.test.tsx,muestrario.test.ts,undo-toast.test.ts}`, `tests/e2e/capturas-piezas-{comun.ts,hoja-d33.spec.ts}` |
| **A2** | Boleto de la clase | A1 (solo su página y capturas) | 3.1 (tokens) | `components/panel/boleto-clase.tsx`, `app/panel/muestrario/boleto/`, `tests/boleto-clase.test.tsx`, `tests/e2e/capturas-piezas-boleto.spec.ts` |
| **A3** | Figura de lugares | A1 (solo su página y capturas) | 3.1 (tokens `--arena`, `--line`) | `lib/panel/lugares.ts`, `components/panel/figura-lugares.tsx`, `app/panel/muestrario/lugares/`, 2 pruebas, `tests/e2e/capturas-piezas-lugares.spec.ts` |
| **A4** | Buscar una alumna (hoja alta, últimas abiertas, se olvidan al cerrar sesión) | A1 | 4.5 (campos), 4.6 (`Avatar`, `EmptyState`) | `lib/panel/ultimas-alumnas.ts`, `components/panel/buscar-alumna.tsx`, `lib/hooks/use-sign-out.ts` (también lo toca la 5.13: no se espera, ver A5), `app/panel/muestrario/buscar/`, 2 pruebas, `tests/e2e/capturas-piezas-buscar.spec.ts` |
| **A5** | La hija abierta en una pantalla del menú | A1 (solo su página y capturas) | 3.4 (`migasDe`, `Breadcrumbs`, `useRegresar`), 3.5 y 3.6 (`top-bars`, `shell`). **No espera a la 5.13 ni a la 5.17**: si ya cambiaron estos archivos, el choque se resuelve al unir (lo de la 3d se queda; se suma lo mínimo de A5) | `components/shell/hija-abierta.tsx` y lo mínimo de `breadcrumbs.tsx`, `top-bars.tsx`, `use-regresar.ts`, `shell.tsx`; `app/panel/muestrario/hija/`; `tests/hija-abierta.test.tsx`, `tests/e2e/capturas-piezas-hija.spec.ts` |
| **A6** | Registro `ENTRADAS_ALUMNAS` (sin página) | A4 (solo el tipo `AlumnaElegida`) | — | `lib/panel/entradas-alumnas.ts`, `tests/entradas-alumnas.test.ts` |
| **A7** | Hoja de la alumna desde la clase (sin cancelar) | A1, A6 | 4.6, 4.4 | `components/panel/hoja-alumna-clase.tsx`, `lib/panel/telefono.ts`, `app/panel/muestrario/alumna/`, `tests/hoja-alumna-clase.test.tsx`, `tests/e2e/capturas-piezas-alumna.spec.ts` |
| **A8** | Hoja de reservar por una alumna | A1, A2, A3, A4, A6 | 4.2 (`Pista`, el día al reservar desde la ficha), 4.4, 4.6 | `lib/panel/reservar.ts`, `components/panel/hoja-reservar.tsx`, `app/panel/muestrario/reservar/`, `tests/hoja-reservar.test.tsx`, `tests/e2e/capturas-piezas-reservar.spec.ts` |
| **A9** | Índice del muestrario, entradas de prueba, navegador de todas, capturas juntas, red, revisión y **unión de las piezas** | A1 a A8 | — | `app/panel/muestrario/{page.tsx,entradas/}`, `tests/e2e/piezas.spec.ts` |
| **B1** | `ClaseEquipo.cancelada`, `ClaseEquipo.ofreceLugar` y `ventanaDeDiasAction` | A9 unida | — | `lib/equipo/dia.ts`, `lib/panel/clases/ventana.ts`, `app/panel/clases/actions.ts`, `tests/equipo-dia.test.ts`, `tests/clases-ventana.test.ts`, `tests/equipo-acciones.test.ts` y `tests/equipo-acciones-ajustes.test.ts` (`vi.mock('server-only')`), `tests/hoja-reservar.test.tsx` (`cancelada: null` y `ofreceLugar: false` en su armador) |
| **B2** | Encender Clases, la dirección, el esqueleto, las hojas vacías y los datos de prueba | A9 unida y B1 unida a `reservas-panel-clases` | 3.2 (`PARTES`), 5.21 (el buscador suma Clases solo con `existe`), 5.14 (`NoAccess`; si no está unida, la de hoy), 5.1, 4.6 | `components/shell/nav-items.ts`, `tests/nav.test.ts`, `lib/panel/clases/{direccion,dia}.ts`, `tests/clases-{direccion,dia}.test.ts`, `app/panel/clases/{contexto.ts,*.tsx}` (nuevos), `tests/clases-pagina.test.tsx`, `scripts/e2e-prepare.ts`, `tests/e2e/{preparar.setup,helpers}.ts`, `tests/e2e/clases-direcciones.spec.ts` |
| **B3** | El día (computadora y celular) | B1, B2 | 5.1 (`ConLado`, `Entra`, `PageHead`), 4.2 (`Pista` «Día \| Semana») | `app/panel/clases/vista-dia.tsx`, `lib/panel/clases/dia.ts` y `tests/clases-dia.test.ts`, 2 e2e |
| **B4** | Los días en celular y «Abrir ya» | B1, B2 y B3 unida (comparte `dia.ts` y su prueba) | 3.4 (`data-desliza`) | `app/panel/clases/{dias-celular,hoja-abrir-ya}.tsx`, `lib/panel/clases/dia.ts` y `tests/clases-dia.test.ts`, 2 e2e |
| **B5** | Una clase y pasar lista (nota y salud) | B1, B2; A5 | 4.5 (campo de la nota), 4.7 (`Sheet`), 5.1 (`Entra`) | `lib/panel/clases/clase.ts`, `tests/clases-clase.test.ts`, `app/panel/clases/vista-clase.tsx`, 2 e2e |
| **B6** | La semana (computadora), huecos, «Abrir ya», «Abrir ya toda la semana» y semanas pasadas | B1, B2 | 5.1 | `lib/panel/clases/semana.ts`, `tests/clases-semana.test.ts`, `app/panel/clases/vista-semana.tsx`, 3 e2e (`clases-semana`, `clases-semana-abrir`, `capturas-clases-semana`), `playwright.config.ts` |
| **B7** | Agregar una clase | B2, B3 (sus entradas) | 4.2 (`Pista` de la hora si cabe; si no, rejilla) | `lib/panel/clases/{textos,agregar}.ts`, `app/panel/clases/{elegir,hoja-agregar}.tsx`, 2 Vitest, 2 e2e (`textos.ts` y `elegir.tsx` se unen antes que el resto: B8 los importa) |
| **B8** | La alumna desde la clase y cancelar su reserva (a tiempo, tarde, regresar) | B5; B1 (`ClaseEquipo.ofreceLugar`); B7 (`textos.ts`, pasos 1-3, y `elegir.tsx`: `Etiqueta` y `useBrinco`) | 4.2 (`Pista` del motivo) | `lib/panel/clases/cancelar-reserva.ts`, `app/panel/clases/{hoja-alumna,cancelar-reserva,vista-clase}.tsx`, `components/panel/hoja-alumna-clase.tsx` (solo `export Circulos`), `tests/clases-cancelar-reserva.test.ts`, `tests/cancelar-reserva.test.tsx`, 2 e2e |
| **B9** | Reservar por una alumna desde Clases | B5; A8 | — | `app/panel/clases/hoja-reservar-clases.tsx`, 2 e2e |
| **B10** | Cancelar una clase | B5; B7 (`textos.ts`) | — | `lib/panel/clases/cancelar-clase.ts`, `app/panel/clases/{mensaje,hoja-cancelar-clase}.tsx`, `tests/clases-cancelar-clase.test.ts`, 2 e2e |
| **B11** | Mover una clase o cambiar de coach | B5; B10 (pasos 1-3); B7 (`textos.ts`, `elegir.tsx`, `agregar.ts`) | — | `lib/equipo/coaches-clase.ts`, `app/panel/clases/actions.ts` (`coachesDeLaClaseAction`), `lib/panel/clases/mover.ts`, `app/panel/clases/hoja-mover.tsx`, `tests/equipo-coaches-clase.test.ts`, `tests/clases-mover.test.ts`, 2 e2e |
| **B12** | Cerrar un día y volver a abrirlo | B3; B10 (`mensaje.tsx`, `alumnasConLugar`); B7 (`textos.ts`, `NoSeLeyo` con `salir`) | 4.2 (`Pista` «Todo el día / La mañana / La tarde») | `lib/panel/clases/cerrar.ts`, `app/panel/clases/hoja-cerrar-dia.tsx`, `tests/clases-cerrar.test.ts`, 2 e2e |
| **B13** | Cierre: accesibilidad, corrida completa, red del panel y de la alumna, comparación de Fable y pedir OK | todas | — | `tests/e2e/accesibilidad.spec.ts` y lo que haya roto encender Clases |

## Tandas

Dentro de una tanda, hasta 3 agentes de código a la vez, una tarea cada uno y cada uno en su worktree (`r-pc-1` a `r-pc-3`), sin tocar el mismo archivo, cada tarea con su revisión aparte (la revisión de una corre mientras se programa la siguiente). La sesión une en fila a `reservas-panel-clases`. **Siempre en fila**, en `r-panel-clases`: las pruebas de navegador, las capturas, la red y la comprobación visual de cada tarea (un puerto y una base), aunque el código se haya escrito a la vez.

- **Parte A:**
  - **A-1:** A1, A2 y A3. Las piezas se programan a la vez; **A1 se une primero** a `reservas-panel-clases`, porque la puerta del muestrario (`layout.tsx`, `datos.ts`, `capturas-piezas-comun.ts`) es suya; las páginas del muestrario, las capturas y la comprobación visual de A2 y A3 van después, en `r-panel-clases`, en fila.
  - **A-2:** A4, A5 y A6 (A4 espera a A1; A6 usa el tipo de A4: su `tsc`, después de unir A4). **A5 no espera a la 5.13 ni a la 5.17 de la 3d**, ni A4 a la 5.13: si al traer `reservas-2` ya cambiaron `shell.tsx`, `top-bars.tsx`, `breadcrumbs.tsx`, `use-regresar.ts` o `use-sign-out.ts`, se resuelve el choque al unir, conservando lo de la 3d y sumando solo lo de A5 (un proveedor y una lectura del contexto) o de A4 (un import y una llamada).
  - **A-3:** A7 y A8 (cada una con su página: no tocan el mismo archivo).
  - **A-4:** A9 sola (el índice, las entradas de prueba, el navegador de todas, las capturas juntas y la red). Después: revisión de las piezas juntas (Opus high), y **pedir OK para unir a `reservas-2`**. Al unirse se avisa a las sesiones de Alumnas, Ajustes y del Inicio (tareas 10 a 17): el Inicio usa `HojaD33`, `BoletoClase`, `avisarListo` y `Forma` con estos nombres.
- **Parte B:**
  - **B-1:** B1, y luego B2 (B2 importa lo que crea B1: sus pasos puros 1 a 5 se pueden escribir a la vez; del 6 en adelante, después de unir B1).
  - **B-2:** B3, B5 y B6 (B5 no toca `dia.ts`: lo suyo va en `clase.ts`). Al cerrar: el navegador completo en `r-panel-clases` (B6, paso 10).
  - **B-3:** B4, B7 y B8. B7 une a `reservas-panel-clases` sus pasos 1 a 3 (`textos.ts`) antes de que empiece B8, y `elegir.tsx` (justo después de su paso 3, con su commit) antes de que B8 llegue a su paso 7. Al cerrar: navegador completo en `r-panel-clases` (B8).
  - **B-4:** B9, B10 y B11. **Los pasos 1 a 3 de B10** (`src/lib/panel/clases/cancelar-clase.ts` y su prueba, puros) **se unen a `reservas-panel-clases` antes de que B11 llegue a su paso 10** (B11 importa `alumnasConLugar` y los trae en su paso 9). Al cerrar la tanda: navegador completo en `r-panel-clases` (`$env:E2E_PORT='3112'; P test:e2e`), en fila.
  - **B-5:** B12. Al cerrar: navegador completo en `r-panel-clases` (B12, paso 11).
  - **B-6:** B13 sola. Después: Fable (medium) compara todo Clases contra el dibujo (ola 4a) y sus arreglos; base nueva de la red solo con el OK del usuario; marcar la ola en la hoja y la ruta; **pedir OK para unir a `reservas-2`**.

## Cómo se cierra cada tarea de pantalla (comprobación visual)

**Antes de la primera** (A1 para las piezas; B3 para las pantallas):

- Armar el dibujo: `node C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\herramientas\arma.cjs p1` (bloque 1, 16 pantallas, `p1-pantallas.html`) y `… arma.cjs p6` (bloque 6, `p6-pantallas.html`). Para el bloque 5 (la pista, «Listo»), `… arma.cjs p5`.
- Captura de una pantalla del dibujo: bloque 6, `$env:P6_ARCHIVO='p6-pantallas.html'; node …\herramientas\capta-p6.cjs <carpeta> abrir6-cel@390x844#abrir-390 abrir6-pc@1280x800#abrir-1280` (un trabajo es `id[,ruta=valor…][@anchoxalto][#nombre][!selector que se toca antes]`). Bloque 1: no hay `capta-p1`; probar `$env:P5_ARCHIVO='p1-pantallas.html'; node …\herramientas\capta-p5.cjs <carpeta> clases-cel` y, si no sale, abrir `p1-pantallas.html` en el navegador con sus controles y capturar a mano. Ids del bloque 1: `clases-cel` (p1), `clase-cel` (p2), `clases-pc` (p3), `sem-pc` (p4), `alumna-cel`/`-pc` (p5, p6), `reservar-cel`/`-pc` (p7, p8), `cancelar-cel`/`-pc` (p9, p10), `mover-cel`/`-pc` (p11, p12), `cerrar-cel`/`-pc` (p13, p14). Del bloque 6: `vender6`, `regresa6`, `abrir6`, `sem6` (solo computadora), `dias6` (solo celular).
- **El CSS del dibujo**, en este orden de capas (lo de después pisa): `fuente\libre-linea.css`, `libre-c.css`, `libre-d.css`, `p1-linea.css` para el bloque 1; para el bloque 6, además `p2` a `p5` (`p5-linea.css`, `p5-v2.css`) y `p6-linea.css`. La pista: `p5-v2.css`, `b5x-ps` (renglones 167 a 176) con los colores elegidos de `b5y-inv` (299 a 302). Antes de tomar un valor, mirar en `fuente\p1-linea-conf.js` (y `p6-linea-conf.js`) qué variante está elegida (`G.fig`: `abre` celular = reformers, computadora = puntos): el CSS trae varias y solo vale la elegida. El mapa con archivo:renglón de cada pieza está en `luma\research\revisiones\plan-hoy-clases-mapa-dibujo.md`, sección 4; **manda el CSS**, no el mapa ni este plan.
- Si la base compartida ya dejó un token con el mismo valor (`--surface`, `--line`, `--arena`, `--hueso`, `--card-shadow`, `shadow-line-ring`, `bg-scrim`, `text-irreversible`), se usa el token.

**Para las piezas** (A1 a A8, menos A6, que no tiene dibujo): cada una se mira en **su** página del muestrario (`/panel/muestrario/<pieza>`). El paso 1 de abajo es `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; P exec playwright test tests/e2e/capturas-piezas-<pieza>.spec.ts --project=preparar --project=telefono --project=computadora` → `fidelidad/piezas/<ancho>/<nombre>.png` (sin `CAPTURAS_CLASES`). Las capturas del dibujo de cada tarea van a `W\fidelidad\dibujo-piezas`, con los ids que dice la tarea: bloque 1, `$env:P5_ARCHIVO='p1-pantallas.html'; node …\herramientas\capta-p5.cjs W\fidelidad\dibujo-piezas <trabajos>` (si no sale, `p1-pantallas.html` con sus controles y a mano); bloque 6, `$env:P6_ARCHIVO='p6-pantallas.html'; node …\herramientas\capta-p6.cjs W\fidelidad\dibujo-piezas <trabajos>`. Los pasos 2 a 5, igual. El 6: `P red panel` en cada tarea (ninguna pieza cambia una pantalla de hoy: 0 cambios; la que más importa es A5, que toca el armazón); `P red alumna`, en A1 (toca `components/kit/undo-toast.ts`) y en A9, antes de unir. Lo que no coincide va en el commit de la tarea, y su revisión mira las capturas junto al dibujo.

**En cada tarea de pantalla** (antes de su revisión):

1. Correr sus capturas: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-<tarea>.spec.ts --project=preparar --project=telefono --project=computadora` → `fidelidad/clases/<ancho>/<estado>.png` a 390, 1024 (con el menú abierto), 1280 y 1440.
2. Ponerlas junto a la página del dibujo (390 con la de celular; 1024, 1280 y 1440 con la de computadora) y mirar: espacios, tamaños, colores, letras, radios, sombras, orden y qué sale y qué no. Los valores, del CSS (archivo:renglón en el commit).
3. A 1024 y 1440 (el dibujo es de 1280) y a 768: nada cortado, encimado ni tapado; si no cabe, se quita primero lo secundario.
4. Contar el texto de apoyo (D-54) y decir por qué se queda cada renglón; decir qué efecto lleva cada parte que se toca o cambia (D-47).
5. Anotar en el commit lo que no coincide y por qué (accesibilidad o lo que la spec dice distinto: el nombre «Agregar una clase», el error que va solo, la pista en lugar de `b1-seg`); lo demás se arregla en el código.
6. La red, con la regla «La red y las pruebas largas, sin vueltas de más» de `RUTA-EJECUCION-2.md` (2026-12-08), que **manda sobre este plan**:
   - **`P red panel`** (el lado que cambia) **en cada tarea**: decir qué capturas cambian y por qué (al encender Clases cambian el menú y la barra; sin «Más» mientras Alumnas no exista); la base nueva, **solo con el OK del usuario**.
   - **`P red alumna`** (el lado que no debe cambiar, ~30 min) **solo en la tarea que tocó algo compartido** (`globals.css`, `components/ui`, `components/kit` o un `lib` que use la alumna; en la parte A **solo A1** toca algo compartido, `components/kit/undo-toast.ts` (cambio aprobado el 2026-12-08; hoy solo lo usa el panel, pero está en `components/kit`), así que corre en A1 y en A9, antes de unir —`components/panel`, `lib/panel` y `components/shell` son del panel, y `use-sign-out.ts` solo lo usa el panel—; en la parte B, B2 por `scripts/e2e-prepare.ts` (los datos de Clases no deben cambiar la red de la alumna); B1 no: `src/lib/equipo/dia.ts` solo lo usa el panel) **y siempre antes de cada unión a `reservas-2`** (A9 y B13): 0 cambios.
   - **El navegador completo**, al cerrar cada tanda y antes de cada unión.
   - La red **no corre en los worktrees de cada agente** (`r-pc-N`): corre en `r-panel-clases`, en fila, después de traer cada tarea.
   - Antes de lanzarla, `docker ps`: si otra sesión corre su red, esperar a que termine o usar `RED_FILAS=1` (Docker tiene 15,5 GB y cada red usa de 3 a 5 GB). Si la herramienta nueva ya está unida, `P red panel --solo <patrón>` para repetir solo lo que se arregla; la vuelta completa, en su momento.

---

## Parte A: las piezas comunes (sección 6.1; se unen a `reservas-2` al pasar su revisión)

### Tarea A1: La hoja D-33, el «Listo», cargando con forma y la lectura que no se pisa

Spec: 3 («Hojas», «Cuando algo falla, el error va solo», «Listo con Deshacer», «Cargando») y 6.1. Dibujo: bloque 1, `b1hoja`, `b1em`, `b1num`, `b1pie`, `b1bts`, `b1toast` (`p1-linea.js:13-34`); botones en un renglón de `abrir6` (`p6-linea.css:31-34`). De la 3d: 4.7 (`Sheet`), 5.1 (`Sheet.icon`), 4.8 (ropa de sonner y `showUndo`), 4.4 (`Button`, `buttonVariants`), 4.3 (`.mece`), 4.6 (`Avatar`), 3.1 (tokens `bg-surface`, `shadow-card`, `bg-arena`, `bg-hueso`, `text-muted-ink`, `text-em`, `--line`, `--line-2`). Depende de: nada de este plan.

`W` = `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-clases` (en todas las tareas de esta parte).

**Files:**
- Create: `src/components/panel/hoja-d33.tsx` (`HojaD33`, `CuerpoHojaD33`, `CambiaEncabezado`, `NumeroGrande`, `NumerosGrandes`, `BotonesHoja`, `Pie`, `Tropiezo`, `FotoHoja`)
- Create: `src/components/panel/listo.ts` (`avisarListo`)
- Modify: `src/components/kit/undo-toast.ts` (`showUndo` acepta `done` también como función del resultado; solo suma; aprobado el 2026-12-08) y `tests/undo-toast.test.ts` (un caso)
- Create: `src/components/panel/forma.tsx` (`Forma`)
- Create: `src/lib/panel/lectura.ts` (puro: `EstadoLectura`, `Leida`, `estadoDeLectura`) y `src/components/panel/use-lectura.ts` (`useLectura`)
- Create (la puerta del muestrario, que usan A2 a A8): `src/lib/panel/muestrario.ts` (puro: `existeElMuestrario`), `src/app/panel/muestrario/layout.tsx` (la puerta) y `src/app/panel/muestrario/datos.ts` (servidor: `claseDeMuestra`, la clase de la semilla que usan A3, A7 y A8)
- Create (su página del muestrario): `src/app/panel/muestrario/hoja-d33/page.tsx` y `muestra.tsx` (cliente)
- Modify: `playwright.config.ts` (en `webServer.env`, `E2E: '1'`)
- Test: `tests/hoja-d33.test.tsx`, `tests/muestrario.test.ts`, `tests/e2e/capturas-piezas-hoja-d33.spec.ts`

Por qué `CuerpoHojaD33` va aparte: la `Sheet` de Base UI pinta en un portal que no sale con `renderToStaticMarkup`; la regla del error y el orden se prueban en el cuerpo, y la hoja entera en el navegador (A9). `CambiaEncabezado` deja que lo que vive dentro de una hoja (cancelar su reserva, B8; vender y reservar, plan de Alumnas) cambie el ícono y el título **sin cerrar y volver a abrir la hoja** (la hoja sube una vez, no con cada toque de adentro: spec 3, «Efectos»).

- [ ] **Paso 1: La prueba que falla.** `tests/hoja-d33.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/kit/undo-toast', () => ({ showUndo: vi.fn() }));

import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, NumeroGrande, NumerosGrandes, Pie, Tropiezo } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { estadoDeLectura } from '@/lib/panel/lectura';

const apoyo = [<Pie key="a" icono={<svg />}>Le avisamos a Ivonne en su app y por correo.</Pie>];
const enOrden = (html: string, textos: string[]) => {
  const pos = textos.map((t) => html.indexOf(t));
  return pos.every((n) => n >= 0) && pos.every((n, i) => i === 0 || n > pos[i - 1]);
};

describe('la hoja D-33', () => {
  it('sin error: el boleto, lo elegido, los renglones de apoyo, las ligas y los botones, en ese orden', () => {
    const html = renderToStaticMarkup(
      <CuerpoHojaD33 boleto={<div>BOLETO</div>} apoyo={apoyo} secundarias={<a href="#x">LIGA</a>} botones={<button type="button">Reservar</button>}>
        <div>ELEGIDO</div>
      </CuerpoHojaD33>,
    );
    expect(enOrden(html, ['BOLETO', 'ELEGIDO', 'Le avisamos a Ivonne', 'LIGA', 'Reservar'])).toBe(true);
    expect(html).not.toContain('role="alert"');
  });

  it('con error, el error va solo (D-54): toma el lugar del apoyo y de las ligas; lo elegido y los botones se quedan', () => {
    const html = renderToStaticMarkup(
      <CuerpoHojaD33 boleto={<div>BOLETO</div>} apoyo={apoyo} secundarias={<a href="#x">LIGA</a>} error="No se pudo reservar. Vuelve a intentar." botones={<button type="button">Reservar</button>}>
        <div>ELEGIDO</div>
      </CuerpoHojaD33>,
    );
    expect(html).not.toContain('Le avisamos a Ivonne');
    expect(html).not.toContain('LIGA');
    expect(enOrden(html, ['BOLETO', 'ELEGIDO', 'No se pudo reservar', 'Reservar'])).toBe(true);
    // Se mece una vez (.mece de la 3d, 4.3) y lo anuncia el lector.
    expect(html).toMatch(/<p[^>]*role="alert"[^>]*class="[^"]*\bmece\b/);
  });

  it('el renglón chico: ícono en tierra y una frase al centro (b1-pie)', () => {
    const html = renderToStaticMarkup(apoyo[0]);
    expect(html).toContain('justify-center');
    expect(html).toContain('[&amp;&gt;svg]:text-em');
    expect(html).toContain('text-[0.875rem]');
  });

  it('el número grande: el número en Young Serif de 28 y qué cuenta en 13', () => {
    const html = renderToStaticMarkup(<NumeroGrande valor={3} etiqueta="con lugar" />);
    expect(html).toMatch(/<b class="[^"]*font-heading[^"]*text-\[1\.75rem\][^"]*">3<\/b>/);
    expect(html).toContain('con lugar');
  });

  it('los números grandes en columnas iguales; con `enFila`, en celular cada uno en renglón y sin ícono (b1-nf; cambio aceptado 26)', () => {
    const nums = (enFila?: boolean) =>
      renderToStaticMarkup(
        <NumerosGrandes enFila={enFila}>
          <NumeroGrande valor={6} etiqueta="le quedan hoy" icono={<svg />} />
        </NumerosGrandes>,
      );
    expect(nums()).toContain('grid-flow-col');
    expect(nums()).not.toContain('max-lg:');
    expect(nums(true)).toContain('max-lg:[&amp;&gt;p]:flex-row');
    expect(nums(true)).toContain('max-lg:[&amp;&gt;p]:text-left');
    expect(nums(true)).toContain('max-lg:[&amp;&gt;p&gt;svg]:hidden');
  });

  it('los botones: en celular uno sobre otro (230 de ancho); en computadora en un renglón, el principal a la derecha', () => {
    const html = renderToStaticMarkup(<BotonesHoja principal={<button type="button">Sí</button>} secundario={<button type="button">No</button>} />);
    expect(html).toContain('flex-col');
    expect(html).toContain('*:min-w-[14.375rem]');
    expect(html).toContain('lg:flex-row-reverse');
    expect(enOrden(html, ['Sí', 'No'])).toBe(true);
    const fila = renderToStaticMarkup(<BotonesHoja enFila principal={<button type="button">Abrir clase</button>} secundario={<button type="button">Mejor no</button>} />);
    expect(fila).toContain('max-lg:flex-row-reverse');
    expect(fila).toContain('max-lg:[&amp;&gt;:first-child]:flex-1');
  });

  it('un tropiezo dentro de la hoja: ícono, título y su frase (si la lleva)', () => {
    const html = renderToStaticMarkup(<Tropiezo icono={<svg />} titulo="Sin conexión" texto="Revisa tu internet." />);
    expect(html).toMatch(/<h3[^>]*>Sin conexión<\/h3>/);
    expect(html).toContain('Revisa tu internet.');
    expect(renderToStaticMarkup(<Tropiezo icono={<svg />} titulo="Esta clase ya está llena" />)).not.toContain('<p');
  });
});

describe('«Listo» arriba', () => {
  beforeEach(() => vi.clearAllMocks());
  it('sin deshacer: el aviso de siempre', () => {
    avisarListo('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
    expect(toast.success).toHaveBeenCalledWith('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
    expect(showUndo).not.toHaveBeenCalled();
  });
  it('con deshacer: el aviso con «Deshacer» (showUndo, 7 s)', () => {
    const deshacer = async () => ({ ok: true as const, data: undefined });
    avisarListo('Listo. Se agregó la clase de las 7:00 PM.', deshacer);
    expect(showUndo).toHaveBeenCalledWith('Listo. Se agregó la clase de las 7:00 PM.', deshacer);
    expect(toast.success).not.toHaveBeenCalled();
  });
  it('con hecho: el aviso de después de deshacer sale del resultado', () => {
    const deshacer = async () => ({ ok: true as const, data: { siguenAbiertos: ['2026-12-18'] } });
    const hecho = (d: { siguenAbiertos: string[] }) => `Siguen ${d.siguenAbiertos.length}`;
    avisarListo('Listo. Las alumnas ya pueden reservar hasta el domingo 20.', deshacer, hecho);
    expect(showUndo).toHaveBeenCalledWith('Listo. Las alumnas ya pueden reservar hasta el domingo 20.', deshacer, hecho);
  });
});

describe('cargando con forma', () => {
  it('tres huesos por omisión, anunciado al lector, sin círculo que gira', () => {
    const html = renderToStaticMarkup(<Forma />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Cargando…');
    expect(html.match(/data-hueso=""/g)).toHaveLength(3);
    expect(html).toContain('bg-hueso');
  });
  it('los renglones y el alto que se pidan', () => {
    const html = renderToStaticMarkup(<Forma renglones={5} alto={72} />);
    expect(html.match(/data-hueso=""/g)).toHaveLength(5);
    expect(html).toContain('height:4.5rem');
  });
});

describe('la lectura que no se pisa', () => {
  it('sin clave, nada; con otra clave, cargando; con la suya, la lista o el error', () => {
    const ok = { clave: 'a', r: { ok: true as const, data: [1] } };
    expect(estadoDeLectura(null, ok)).toBeNull();
    expect(estadoDeLectura('b', ok)).toEqual({ tipo: 'cargando' });
    expect(estadoDeLectura('a', null)).toEqual({ tipo: 'cargando' });
    expect(estadoDeLectura('a', ok)).toEqual({ tipo: 'lista', datos: [1] });
    expect(estadoDeLectura('a', { clave: 'a', r: { ok: false, message: 'No encontramos esa clase.' } })).toEqual({ tipo: 'error', mensaje: 'No encontramos esa clase.' });
  });
});
```

- [ ] **Paso 2: Correrla.** `P test tests/hoja-d33.test.tsx` → FALLA con `Failed to resolve import "@/components/panel/forma"`.

- [ ] **Paso 3: La lectura.** `src/lib/panel/lectura.ts`:

```ts
import type { ActionResult } from '@/lib/action-result';

/*
 * Lo que la pantalla sabe de algo que pidió al servidor. Puro: lo usa `useLectura` y se prueba sin navegador. La clave
 * dice qué se pidió (la clase, la alumna, el intento): una respuesta vieja no pisa la de ahora.
 */
export type EstadoLectura<T> = { tipo: 'cargando' } | { tipo: 'lista'; datos: T } | { tipo: 'error'; mensaje: string };
export type Leida<T> = { clave: string; r: ActionResult<T> };

export function estadoDeLectura<T>(clave: string | null, leida: Leida<T> | null): EstadoLectura<T> | null {
  if (clave === null) return null;
  if (!leida || leida.clave !== clave) return { tipo: 'cargando' };
  return leida.r.ok ? { tipo: 'lista', datos: leida.r.data } : { tipo: 'error', mensaje: leida.r.message };
}
```

`src/components/panel/use-lectura.ts`:

```ts
'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ActionResult } from '@/lib/action-result';
import { GENERIC_ERROR } from '@/lib/messages';
import { estadoDeLectura, type EstadoLectura, type Leida } from '@/lib/panel/lectura';

/**
 * Pide algo al servidor cada vez que cambia `clave` (null: no pide nada). «Intentar de nuevo» es otra clave (con el
 * intento). El estado solo se escribe cuando llega la respuesta (no dentro del efecto), y una respuesta vieja no pisa.
 */
export function useLectura<T>(clave: string | null, leer: () => Promise<ActionResult<T>>): EstadoLectura<T> | null {
  const [leida, setLeida] = useState<Leida<T> | null>(null);
  const actual = useRef(leer);
  useLayoutEffect(() => {
    actual.current = leer;
  });
  useEffect(() => {
    if (clave === null) return;
    let vivo = true;
    actual.current().then(
      (r) => {
        if (vivo) setLeida({ clave, r });
      },
      () => {
        if (vivo) setLeida({ clave, r: { ok: false, message: GENERIC_ERROR } });
      },
    );
    return () => {
      vivo = false;
    };
  }, [clave]);
  return estadoDeLectura(clave, leida);
}
```

- [ ] **Paso 4: La hoja.** `src/components/panel/hoja-d33.tsx`:

```tsx
'use client';

import { CircleAlert } from 'lucide-react';
import { createContext, Fragment, use, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { Sheet } from '@/components/kit/sheet';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';

/*
 * La hoja de D-33 (spec del panel, parte 1, secciones 3 y 6.1; `b1hoja`, p1-linea.js:32-34): el ícono en su círculo,
 * el título al centro, el boleto de la clase, números grandes, renglones chicos de un renglón y los botones al centro.
 * Va sobre la `Sheet` de la 3d: en celular sube desde abajo; en computadora es un cuadro de 500 al centro
 * (p1-linea.css:21). Cuando algo falla el error va solo (D-54): toma el lugar de los renglones de apoyo y de las ligas
 * secundarias; lo elegido y lo escrito (`children`) y los botones se quedan.
 */

export type HojaD33Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icono: ReactNode;
  titulo: string;
  bajoTitulo?: ReactNode;
  /** El renglón bajo el título solo en computadora (en celular va menos texto, spec 3). */
  bajoTituloSoloPc?: boolean;
  boleto?: ReactNode;
  children?: ReactNode;
  /** Renglones chicos (`Pie`), cada uno de un renglón. Con error no se pintan. */
  apoyo?: ReactNode[];
  /** Ligas secundarias bajo el apoyo. Con error no se pintan. */
  secundarias?: ReactNode;
  error?: string | null;
  /** `BotonesHoja`, o `null` si lo de adentro pone los suyos. */
  botones: ReactNode;
  /** Casi toda la pantalla en celular (buscar una alumna: el teclado no tapa la lista; `b1-alta`, p1-linea.css:20). */
  alta?: boolean;
  className?: string;
};

type Encabezado = { icono: ReactNode; titulo: string; bajoTitulo?: ReactNode; bajoTituloSoloPc?: boolean; alta?: boolean };
const PonerEncabezado = createContext<((e: Encabezado | null) => void) | null>(null);

export function HojaD33({ open, onOpenChange, icono, titulo, bajoTitulo, bajoTituloSoloPc, alta, className, ...cuerpo }: HojaD33Props) {
  const [otro, setOtro] = useState<Encabezado | null>(null);
  const escritorio = useDesktop(); // de la 2c; `null` antes de saberlo: como celular
  const e = otro ?? { icono, titulo, bajoTitulo, bajoTituloSoloPc, alta };
  // Solo en computadora: en celular no se pasa (sin párrafo vacío ni descripción oculta para el lector).
  const verBajo = !!e.bajoTitulo && !(e.bajoTituloSoloPc && escritorio !== true);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      icon={e.icono}
      title={e.titulo}
      description={
        verBajo ? (
          // Centrado lo pone la Sheet con ícono; 15/1.4 en letra secundaria (b1-sub, p1-linea.css:15).
          <span className="block text-[0.9375rem] leading-[1.4]">{e.bajoTitulo}</span>
        ) : undefined
      }
      className={cn('lg:w-[min(31.25rem,calc(100vw-2.5rem))]', e.alta && 'max-lg:h-[94dvh]', className)}
    >
      <PonerEncabezado value={setOtro}>
        <CuerpoHojaD33 {...cuerpo} />
      </PonerEncabezado>
    </Sheet>
  );
}

/**
 * Lo que vive dentro de una `HojaD33` y es otro paso (cancelar su reserva, vender y reservar) cambia el ícono, el
 * título y el alto de la hoja sin cerrarla. Se actualiza cuando cambia el título o el renglón (el ícono, con ellos).
 * **Un solo `CambiaEncabezado` montado a la vez** (es un solo lugar: dos se pisan y, al desmontarse uno, vuelve el de
 * la hoja): quien usa `PasosReservar` (que pone el suyo) no pone otro.
 */
export function CambiaEncabezado({ icono, titulo, bajoTitulo, bajoTituloSoloPc, alta }: { icono: ReactNode; titulo: string; bajoTitulo?: string; bajoTituloSoloPc?: boolean; alta?: boolean }) {
  const poner = use(PonerEncabezado);
  const iconoActual = useRef(icono);
  useLayoutEffect(() => {
    iconoActual.current = icono;
  });
  useLayoutEffect(() => {
    if (!poner) return;
    poner({ icono: iconoActual.current, titulo, bajoTitulo, bajoTituloSoloPc, alta });
    return () => poner(null);
  }, [poner, titulo, bajoTitulo, bajoTituloSoloPc, alta]);
  return null;
}

/** El cuerpo de la hoja, sin la hoja: el orden de D-33 y el error que va solo. `className` cambia el espacio entre piezas (B12: 14 en celular). */
export function CuerpoHojaD33({ boleto, children, apoyo, secundarias, error, botones, className }: Pick<HojaD33Props, 'boleto' | 'children' | 'apoyo' | 'secundarias' | 'error' | 'botones' | 'className'>) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {boleto}
      {children}
      {error ? (
        // `key`: con cada error nuevo se vuelve a mecer (b5x-mece, p5-v2.css:231 y 252).
        <p key={error} role="alert" className="mece flex items-start justify-center gap-2 self-center text-center text-[0.875rem] leading-[1.35] font-medium text-em">
          <CircleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
          <span>{error}</span>
        </p>
      ) : (
        <>
          {apoyo && apoyo.length > 0 ? (
            <div className="flex flex-col gap-2">
              {apoyo.map((p, i) => (
                <Fragment key={i}>{p}</Fragment>
              ))}
            </div>
          ) : null}
          {secundarias}
        </>
      )}
      {botones}
    </div>
  );
}

/** Un renglón chico al centro: ícono en tierra y una frase de un renglón (b1-pie, p1-linea.css:43-45). */
export function Pie({ icono, children }: { icono: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 text-center text-[0.875rem] leading-[1.35] text-muted-ink [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:text-em">
      {icono}
      <span>{children}</span>
    </p>
  );
}

/** El número grande (b1-num, p1-linea.css:38-41). */
export function NumeroGrande({ valor, etiqueta, icono }: { valor: number | string; etiqueta: string; icono?: ReactNode }) {
  return (
    <p className="flex flex-col items-center gap-1 rounded-[1.25rem] bg-surface px-2.5 py-3.5 text-center shadow-card [&>svg]:size-[1.375rem] [&>svg]:text-em">
      {icono}
      <b className="font-heading text-[1.75rem] leading-[1.1] font-normal whitespace-nowrap">{valor}</b>
      <span className="text-[0.8125rem] leading-[1.3] text-muted-ink">{etiqueta}</span>
    </p>
  );
}

/**
 * Los números grandes en columnas iguales (b1-nums, p1-linea.css:37). `enFila`: en celular, cada número en renglón,
 * número y texto lado a lado, `10 14`, 10 entre ellos y sin ícono (`.b1-nf .b1-num`, p1-linea.css:202-203; la hoja de
 * ajustar de Alumnas y cerrar un día, B12; cambio aceptado 26). En computadora, igual que sin él.
 */
export function NumerosGrandes({ children, enFila = false }: { children: ReactNode; enFila?: boolean }) {
  return (
    <div
      className={cn(
        'grid auto-cols-[minmax(0,1fr)] grid-flow-col gap-2',
        enFila && 'max-lg:[&>p]:flex-row max-lg:[&>p]:gap-2.5 max-lg:[&>p]:px-3.5 max-lg:[&>p]:py-2.5 max-lg:[&>p]:text-left max-lg:[&>p>svg]:hidden',
      )}
    >
      {children}
    </div>
  );
}

/**
 * Los botones de la hoja (d-seg-b, libre-d.css:610-614): en celular uno sobre otro, al centro, de 230; en computadora
 * en un renglón al centro, el principal a la derecha. `enFila`: en celular también en un renglón, el secundario chico a
 * la izquierda (b6-fila, p6-linea.css:31-34; nota del usuario en «Agregar una clase», ELECCIONES-P6).
 */
export function BotonesHoja({ principal, secundario, enFila = false }: { principal: ReactNode; secundario?: ReactNode; enFila?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2.5 *:min-w-[14.375rem] lg:flex-row-reverse lg:justify-center lg:gap-3 lg:*:min-w-0',
        enFila &&
          'max-lg:flex-row-reverse max-lg:justify-center max-lg:self-stretch max-lg:*:min-w-0 max-lg:[&>:first-child]:flex-1 max-lg:[&>:nth-child(2)]:h-11 max-lg:[&>:nth-child(2)]:px-[1.125rem] max-lg:[&>:nth-child(2)]:text-[0.875rem]',
      )}
    >
      {principal}
      {secundario}
    </div>
  );
}

/** Un tropiezo dentro de la hoja (c-tro, libre-c.css:44-48, con el relleno de p1-linea.css:19). */
export function Tropiezo({ icono, titulo, texto }: { icono: ReactNode; titulo: string; texto?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-1 text-center [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5] [&>svg]:text-em">
      {icono}
      <h3 className="font-heading text-[1.3125rem] leading-[1.2] font-normal">{titulo}</h3>
      {texto ? <p className="max-w-[20rem] text-[0.9375rem] text-muted-ink">{texto}</p> : null}
    </div>
  );
}

/**
 * La foto de una alumna en lugar del ícono (b1-avg, p1-linea.css:142: 64 en vez del círculo de 56). La `Sheet` la pone
 * en su círculo de 56; con `-m-1` cabe en él y lo tapa entero.
 */
export function FotoHoja({ nombre, src }: { nombre: string; src?: string | null }) {
  return <Avatar name={nombre} src={src} className="-m-1 size-16 text-2xl" />;
}
```

- [ ] **Paso 5: «Listo» y cargando.** `src/components/panel/listo.ts`:

```ts
'use client';

import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import type { ActionResult } from '@/lib/action-result';

/**
 * «Listo» arriba (b1-toast, p1-linea.css:23-27; la ropa la pone la 3d en sonner.tsx, 4.8). Con `deshacer`, lleva
 * «Deshacer» (`showUndo`, 7 s). Solo donde la spec lo dice.
 */
export function avisarListo<T = unknown>(texto: string, deshacer?: () => Promise<ActionResult<T>>, hecho?: (data: T) => string): void {
  if (deshacer && hecho) showUndo(texto, deshacer, hecho);
  else if (deshacer) showUndo(texto, deshacer);
  else toast.success(texto);
}
```

`src/components/kit/undo-toast.ts` (cambio aprobado el 2026-12-08; solo suma, los que ya lo llaman no cambian): la firma pasa a `showUndo<T = unknown>(message: string, undo: () => Promise<ActionResult<T>>, done: string | ((data: T) => string) = 'Listo, quedó como estaba.')` y, donde avisa que salió bien, `toast.success(typeof done === 'function' ? done(r.data) : done)`. En `tests/undo-toast.test.ts`, un caso junto a «si deshacer sale bien, avisa que quedó como estaba»: con un `undo` que da `{ ok: true, data: { n: 2 } }` y un `done` que arma «Quedan » + `d.n`, al tocar «Deshacer» el aviso dice «Quedan 2». Como toca `components/kit`, A1 corre también `P red alumna` (0 cambios; hoy `showUndo` solo lo usa el panel).

`src/components/panel/forma.tsx`:

```tsx
'use client';

import { motion, useReducedMotion } from 'motion/react';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';

/**
 * Cargando con la forma de lo que viene (c-hueso, libre-c.css:49 y 53): huesos de `alto` px (en rem, para la letra
 * grande) que respiran a .55 en 1,4 s; con movimiento reducido, quietos. Sin círculo que gira (spec 3).
 */
export function Forma({ alto = 64, renglones = 3, className }: { alto?: number; renglones?: number; className?: string }) {
  const quieto = useReducedMotion();
  return (
    <div role="status" className={cn('flex flex-col gap-2.5', className)}>
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: Math.max(1, renglones) }, (_, i) => (
        <motion.span
          key={i}
          aria-hidden
          data-hueso=""
          className="block rounded-[0.5rem] bg-hueso"
          style={{ height: `${alto / 16}rem` }}
          animate={quieto ? undefined : { opacity: [1, 0.55] }}
          transition={quieto ? undefined : { duration: 1.4, ease: CURVA_UI, repeat: Infinity, repeatType: 'mirror' }}
        />
      ))}
    </div>
  );
}
```

Valores (del CSS; confirmar en el CSS):

| Pieza | Valor | De dónde |
|---|---|---|
| Hoja: separación entre piezas | 16 | `p1-linea.css:13` (`.b1-h{gap:16px}`) |
| Círculo del ícono | 56, blanco, sombra de tarjeta, ícono 26 en tierra trazo 1.6, −4 abajo | `p1-linea.css:16-17` (lo pinta la `Sheet` de la 5.1) |
| Renglón bajo el título | 15/1.4, letra secundaria, −10 arriba | `p1-linea.css:15` |
| Cuadro en computadora | 500 de ancho | `p1-linea.css:21` |
| Hoja alta (celular) | 94 % | `p1-linea.css:20` |
| Número grande | radio 20, relleno 14 10, blanco con sombra; número 28/1.1 peso 400; texto 13/1.3 secundario; columnas iguales con 8. `enFila` (solo celular): en renglón, relleno 10 14, 10 entre número y texto, a la izquierda, sin ícono (cambio aceptado 26; se mira junto a `cerrar-cel` en B12) | `p1-linea.css:37-41, 202-203` |
| Renglón chico | 14/1.35, secundario, 8 entre ícono y texto, ícono en tierra; dos seguidos a 8 | `p1-linea.css:43-45` |
| Botones | celular columna al centro, 10 entre ellos, 230 de ancho; computadora renglón al revés, 12; `enFila`: secundario de 44, `0 18`, 14 | `libre-d.css:610-614`; `p6-linea.css:31-34` |
| Botón | 48 de alto, `0 24`, 15/500, píldora | `libre-c.css:16-18` (lo pone `Button` de la 4.4) |
| Error | 14/500 en tierra, ícono de 20, 8; se mece una vez | `libre-c.css:118-119`; `p5-v2.css:231, 252` |
| Tropiezo | ícono 34 trazo 1.5 en tierra; título 21/1.2; texto 15 secundario de 320; relleno 4 0 | `libre-c.css:44-47`; `p1-linea.css:19` |
| Foto en lugar del ícono | 64 | `p1-linea.css:142` |
| Cargando | hueso `#ece5d6`, radio 8, 10 entre huesos, .55 a la mitad, 1,4 s | `libre-linea.css:18`; `libre-c.css:49, 53` |

Movimiento: la hoja sube una vez (la `Sheet`); el error se mece una vez; el hueso respira (1,4 s es del dibujo y es un bucle de carga, no una transición: excepción anotada en el commit). Con movimiento reducido, nada.

- [ ] **Paso 6: Correr.** `P test tests/hoja-d33.test.tsx tests/undo-toast.test.ts` → PASA (13 casos en la hoja, con el de `enFila`, y el nuevo de `showUndo`). `P exec tsc --noEmit -p .` y `P lint` → en verde. Si `tsc` dice que `Sheet` no tiene `icon`, la 5.1 de la 3d no está unida: parar y avisar (antes de empezar, duda 1 del plan).

- [ ] **Paso 7: La puerta del muestrario.** El repo no tiene hoy una señal de «corre en pruebas»: el servidor de Playwright solo recibe `E2E_PORT`, `DATABASE_URL` y los de la alumna (`playwright.config.ts`, `webServer.env`). Se suma `E2E: '1'` ahí (lo heredan `test:e2e:hora` y `pnpm red`, que usan la misma configuración) y el muestrario existe solo con esa señal y fuera de producción; si no, `notFound()`. `tests/muestrario.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { existeElMuestrario } from '@/lib/panel/muestrario';

describe('el muestrario de las piezas', () => {
  it('solo existe en las pruebas de navegador y nunca en producción', () => {
    expect(existeElMuestrario({ E2E: '1', NODE_ENV: 'development' })).toBe(true);
    expect(existeElMuestrario({ E2E: '1', NODE_ENV: 'production' })).toBe(false);
    expect(existeElMuestrario({ NODE_ENV: 'development' })).toBe(false);
    expect(existeElMuestrario({ E2E: 'true', NODE_ENV: 'test' })).toBe(false);
  });
});
```

`P test tests/muestrario.test.ts` → FALLA (`Failed to resolve import`). `src/lib/panel/muestrario.ts`:

```ts
/** El muestrario de las piezas (plan de Hoy y Clases) solo existe con `E2E=1` (lo pone playwright.config.ts) y nunca en producción. */
export function existeElMuestrario(env: Record<string, string | undefined>): boolean {
  return env.E2E === '1' && env.NODE_ENV !== 'production';
}
```

→ PASA. En `playwright.config.ts`, dentro de `webServer.env`, después de `E2E_PORT: PUERTO,`: el comentario `// El muestrario de las piezas solo existe aquí (src/lib/panel/muestrario.ts).` y `E2E: '1',`. Leer antes en `node_modules/next/dist/docs/01-app/` lo de `layout`, `notFound` y `searchParams` (es una promesa). `src/app/panel/muestrario/datos.ts`:

```ts
import 'server-only';
import { notFound } from 'next/navigation';
import { db } from '@/db';
import { cancelKind } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { claseParaEquipo, diaParaEquipo, type ClaseEquipo } from '@/lib/equipo/dia';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requireMember } from '@/lib/session';

/** Fuera de pruebas, «no existe». La llaman el layout y cada página (Next pinta los dos a la vez). */
export async function puertaDelMuestrario(): Promise<void> {
  if (!existeElMuestrario(process.env)) notFound();
  await requireMember();
}

export type DeMuestra = { dia: string; clase: ClaseEquipo | null; permisos: string[] };

/**
 * En los próximos 8 días de la semilla, una clase a tiempo (aún se cancela sin costo, `cancelKind`) con alguien sin
 * marcar «Llegó» y un lugar libre (A3, A7, A8, A9). A tiempo, para que «Cambiarla» (solo a tiempo) salga en el
 * muestrario de A9 a cualquier hora (cambio aceptado 26).
 */
export async function claseDeMuestra(): Promise<DeMuestra> {
  const r = await runEquipoRead(async (e) => {
    const now = new Date();
    const hoy = studioDate(now);
    const reglas = await getBookingRules(db);
    for (let i = 0; i < 8; i++) {
      const dia = addDays(hoy, i);
      const c = (await diaParaEquipo(db, e, dia, now)).find(
        (x) =>
          x.status === 'programada' &&
          !x.terminada &&
          cancelKind(x.startsAt, now, reglas) === 'a_tiempo' &&
          x.lugares.some((l) => l.reserva && l.reserva.attendance !== 'llego') &&
          x.lugares.some((l) => !l.reserva && !l.apartado),
      );
      if (c) return { dia, clase: await claseParaEquipo(db, e, c.id, now), permisos: [...e.permissions] };
    }
    return { dia: hoy, clase: null, permisos: [...e.permissions] };
  });
  if (!r.ok) throw new Error(r.message);
  return r.data;
}
```

`src/app/panel/muestrario/layout.tsx`:

```tsx
import type { ReactNode } from 'react';
import { puertaDelMuestrario } from './datos';

export const dynamic = 'force-dynamic';

/** Las piezas comunes en sus estados, para el navegador y las capturas (plan de Hoy y Clases). Solo en pruebas. */
export default async function MuestrarioLayout({ children }: { children: ReactNode }) {
  await puertaDelMuestrario();
  return <div className="flex flex-col gap-10 pb-16">{children}</div>;
}
```

Cada pieza tiene **su** página (`src/app/panel/muestrario/<pieza>/page.tsx`, que empieza con `await puertaDelMuestrario();`, y su `muestra.tsx` de cliente): dos tareas de una tanda no tocan el mismo archivo. La de esta tarea, `src/app/panel/muestrario/hoja-d33/page.tsx`:

```tsx
import { puertaDelMuestrario } from '../datos';
import { MuestraHoja } from './muestra';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const { abierta } = await searchParams;
  return <MuestraHoja abierta={abierta === 'hoja' || abierta === 'hoja-error' ? abierta : null} />;
}
```

`src/app/panel/muestrario/hoja-d33/muestra.tsx` (cliente): el título `<h1 className="font-heading text-[1.75rem]">La hoja D-33</h1>`; los `NumerosGrandes` (`3` «con lugar» con `<Users />`, `1` «en espera»); `<Forma />`; dos botones `outline`, «Avisar «Listo»» (`avisarListo('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.')`) y «Listo» con «Deshacer» (`avisarListo('Listo. Se agregó la clase de las 7:00 PM.', async () => ({ ok: true, data: undefined }))`); los botones «Abrir la hoja» y «Abrir la hoja con error»; y la hoja:

```tsx
<HojaD33
  open={abierta !== null}
  onOpenChange={(o) => { if (!o) setAbierta(null); }}
  icono={<CircleX />}
  titulo="¿Cancelar la clase de las 10:00 AM?"
  bajoTitulo="Les avisamos a las tres que tienen lugar."
  bajoTituloSoloPc
  boleto={<div className="rounded-[1.25rem] bg-surface p-4 shadow-card">Boleto (A2)</div>}
  apoyo={[<Pie key="a" icono={<Bell />}>Les llega en su app y por correo.</Pie>]}
  secundarias={<Button variant="link">Ver a quiénes</Button>}
  error={abierta === 'hoja-error' ? 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.' : null}
  botones={<BotonesHoja principal={<Button>Sí, cancelar la clase</Button>} secundario={<Button variant="outline" onClick={() => setAbierta(null)}>No, dejarla</Button>} />}
>
  <NumerosGrandes>
    <NumeroGrande valor={3} etiqueta="con lugar" />
    <NumeroGrande valor={1} etiqueta="en espera" />
  </NumerosGrandes>
</HojaD33>
```

(El boleto de mentira no se compara: el de verdad es de A2; A9 lo junta en su vuelta.)

- [ ] **Paso 8: Sus capturas.** `tests/e2e/capturas-piezas-comun.ts` (lo usan las capturas de A2 a A8; se copia de `capturas-panel.spec.ts`, que no exporta nada): `ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 } as const`, `anchosDe(info)` y `recorrerPiezas(page, info, pasos: [string, () => Promise<void>][])`, que a cada ancho de `anchosDe` pone el tamaño, corre cada paso y guarda `fotoFija(page, \`${SALIDA}/${ancho}/${nombre}.png\`, { fullPage: true })` con `SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/piezas'`. A 1024 el menú va **abierto**. `tests/e2e/capturas-piezas-hoja-d33.spec.ts` (`test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1')`, `test.setTimeout(240_000)`, sesión `DUENA`, un solo `test`):

| Nombre | Dirección y qué se hace | Espera |
|---|---|---|
| `hoja-d33` | `/panel/muestrario/hoja-d33` | el título |
| `hoja-d33-hoja` / `hoja-d33-error` | `?abierta=hoja` / `?abierta=hoja-error` | el diálogo / `role=alert` |
| `hoja-d33-listo` | tocar «Listo» con «Deshacer» | el aviso arriba |

(No entra en `pnpm red`: su filtro es `capturas-panel`.)

- [ ] **Paso 9: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: bloque 1, `cancelar-cel#cancelar-390` y `cancelar-pc#cancelar-1280` (la hoja con números, el renglón chico y los dos botones); el «Listo», `… arma.cjs p5` y su `b5x` con el aviso, o el `b1-toast` de `p1-pantallas.html` capturado a mano. Mirar: velo, radio, relleno, el círculo del ícono, el título al centro, el ancho de 500 (y que cabe a 1024 con el menú abierto), los números grandes, el renglón chico, los botones (celular uno sobre otro; computadora en un renglón), el error en el lugar del apoyo, el «Listo» arriba, los huesos. Los valores, de la tabla de arriba. Texto de apoyo: uno («Les llega en su app y por correo.»: le llega a otra persona); el renglón bajo el título no sale a 390. Efectos: la hoja sube una vez; el error se mece; al apretar se hunde; con `page.emulateMedia({ reducedMotion: 'reduce' })`, nada se mueve (ni los huesos).

- [ ] **Paso 10: Commit.** `git -C W add src/components/panel/hoja-d33.tsx src/components/panel/listo.ts src/components/kit/undo-toast.ts tests/undo-toast.test.ts src/components/panel/forma.tsx src/components/panel/use-lectura.ts src/lib/panel/lectura.ts src/lib/panel/muestrario.ts src/app/panel/muestrario playwright.config.ts tests/hoja-d33.test.tsx tests/muestrario.test.ts tests/e2e/capturas-piezas-comun.ts tests/e2e/capturas-piezas-hoja-d33.spec.ts` · `git -C W commit -m "Panel: la hoja D-33 con el error que va solo, el «Listo» de arriba, cargando con forma, la lectura que no se pisa y la puerta del muestrario"`, con la lista de diferencias del paso 9. Revisión en agente aparte (Opus, high): contra este plan y la spec, luego la calidad, con las capturas del paso 8 junto al dibujo.

---

### Tarea A2: El boleto de la clase

Spec: 6.1 («El boleto de la clase»). Dibujo: `b1bol` (`p1-linea.js:25`), con el blanco de las hojas del bloque 6 (`p6-linea.css:6-7`, D-44) y lo cancelado de `p1-linea.css:136-140`. De la 3d: 3.1 (tokens). Depende de: nada.

**Files:**
- Create: `src/components/panel/boleto-clase.tsx`
- Create (su página del muestrario): `src/app/panel/muestrario/boleto/page.tsx` y `muestra.tsx`
- Test: `tests/boleto-clase.test.tsx`, `tests/e2e/capturas-piezas-boleto.spec.ts`

El boleto de las hojas va **en blanco** con sombra de tarjeta y la foto sobre arena: lo cerró el bloque 6 sobre el arena del bloque 1 (`p6-linea.css:6-7`; el Inicio lo pide igual, D-44). `tamano="lista"` es la forma chica para la lista de clases de «Reservar por una alumna» (A8), sin dibujo propio: foto de `.d-ft` y hora de 24 (duda 9).

- [ ] **Paso 1: La prueba que falla.** `tests/boleto-clase.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoletoClase } from '@/components/panel/boleto-clase';

const cami = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: '/fotos/cami-sm.webp' };
const sinFoto = { ...cami, photo: null };

describe('el boleto de la clase', () => {
  it('la hora en Young Serif de 32, el día arriba, la foto de la coach y su nombre para el lector', () => {
    const html = renderToStaticMarkup(<BoletoClase dia="Hoy, miércoles 9" hora="10:00" coach={cami} detalle={<span>Quedan 2 lugares</span>} />);
    expect(html).toMatch(/<h3 class="[^"]*font-heading[^"]*text-\[2rem\][^"]*">10:00 AM/);
    expect(html).toContain('Hoy, miércoles 9');
    expect(html).toContain('src="/fotos/cami-sm.webp"');
    expect(html).toContain('<span class="sr-only">, con Cami</span>');
    expect(html).toContain('Quedan 2 lugares');
    // En blanco, con la sombra de tarjeta (p6-linea.css:6).
    expect(html).toContain('bg-surface');
    expect(html).toContain('shadow-card');
  });

  it('sin foto, la inicial de la coach sobre arena', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="08:00" coach={sinFoto} />);
    expect(html).toMatch(/<b[^>]*>C<\/b>/);
    expect(html).toContain('bg-arena');
  });

  it('sin hora: «Elige la hora»', () => {
    const html = renderToStaticMarkup(<BoletoClase hora={null} coach={null} />);
    expect(html).toContain('Elige la hora');
    expect(html).not.toContain('sr-only');
  });

  it('cancelada: la hora tachada, la foto en gris y «Cancelada» en lugar del detalle', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="19:00" coach={cami} cancelada detalle={<span>DETALLE</span>} />);
    expect(html).toContain('line-through');
    expect(html).toContain('grayscale');
    expect(html).toContain('Cancelada');
    expect(html).not.toContain('DETALLE');
  });

  it('cancelada con otro texto (el Inicio: «Se canceló», «Pasó de las 7:00 PM a las 8:00 PM»)', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="19:00" coach={cami} cancelada textoCancelada="Se canceló" />);
    expect(html).toContain('Se canceló');
    expect(html).not.toContain('Cancelada');
  });

  it('dentro de un botón (`como="span"`): sin div, p ni h3 (contenido de frase; sin un encabezado por clase)', () => {
    const html = renderToStaticMarkup(<BoletoClase como="span" dia="Hoy" hora="09:00" coach={cami} tamano="lista" detalle="Quedan 2" />);
    expect(html).not.toMatch(/<(div|p|h3)[\s>]/);
    expect(html).toContain('9:00 AM');
  });

  it('en una lista: la foto chica y la hora de 24', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="09:00" coach={cami} tamano="lista" />);
    expect(html).toContain('text-[1.5rem]');
    expect(html).toContain('w-12');
  });
});
```

- [ ] **Paso 2: Correrla.** `P test tests/boleto-clase.test.tsx` → FALLA con `Failed to resolve import "@/components/panel/boleto-clase"`.

- [ ] **Paso 3: El boleto.** `src/components/panel/boleto-clase.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { CircleX } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CoachView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

type Props = {
  /** Arriba de la hora: «Hoy, miércoles 9». */
  dia?: string;
  /** "08:00"; `null`: aún no se elige («Elige la hora», al agregar una clase). */
  hora: string | null;
  coach: CoachView | null;
  cancelada?: boolean;
  /** Abajo de la hora: la figura de lugares y «Quedan 2 lugares». Cancelada, no sale. */
  detalle?: ReactNode;
  /** Lo que dice cancelada (por omisión «Cancelada»; el Inicio: «Se canceló» o «Pasó de las … a las …»). */
  textoCancelada?: string;
  tamano?: 'hoja' | 'lista';
  /** `span`: dentro de un botón (la lista de clases de A8), solo contenido de frase y sin `h3`. */
  como?: 'div' | 'span';
};

/**
 * El boleto de una clase (b1bol, p1-linea.js:25; p1-linea.css:29-35): la foto de la coach (o su inicial), la hora en
 * grande y lo de abajo. En blanco con sombra de tarjeta y la foto sobre arena (p6-linea.css:6-7, D-44). Cancelada: la
 * hora tachada, la foto en gris y «Cancelada» (p1-linea.css:136-140).
 */
export function BoletoClase({ dia, hora, coach, cancelada = false, detalle, textoCancelada = 'Cancelada', tamano = 'hoja', como = 'div' }: Props) {
  const lista = tamano === 'lista';
  const Caja = como;
  const Renglon = como === 'span' ? 'span' : 'p';
  const Hora = como === 'span' ? 'span' : 'h3';
  return (
    <Caja data-boleto="" className={cn('flex items-center gap-4 rounded-[1.5rem] bg-surface px-[1.125rem] py-3.5 shadow-card', lista && 'gap-3 px-3.5 py-3')}>
      <Foto coach={coach} cancelada={cancelada} lista={lista} />
      <Caja className="block min-w-0 flex-1">
        {dia ? <Renglon className="block text-[0.875rem] text-ink">{dia}</Renglon> : null}
        <Hora
          className={cn(
            'block font-heading text-[2rem] leading-[1.08] font-normal tracking-[-.02em]',
            lista && 'text-[1.5rem]',
            hora === null && 'text-muted-ink',
            cancelada && 'line-through decoration-[1.5px] opacity-50',
          )}
        >
          {hora === null ? 'Elige la hora' : timeLabel(hora)}
          {coach ? <span className="sr-only">, con {coach.short}</span> : null}
        </Hora>
        {cancelada ? (
          <Renglon className="mt-[3px] inline-flex items-center gap-1.5 text-[0.9375rem] text-muted-ink">
            <CircleX className="size-[1.125rem]" strokeWidth={1.8} aria-hidden />
            {textoCancelada}
          </Renglon>
        ) : detalle ? (
          <Caja className="mt-[3px] flex items-center gap-2 text-[0.9375rem] whitespace-nowrap text-ink">{detalle}</Caja>
        ) : null}
      </Caja>
    </Caja>
  );
}

function Foto({ coach, cancelada, lista }: { coach: CoachView | null; cancelada: boolean; lista: boolean }) {
  const cls = cn(
    'grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top',
    lista
      ? 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]'
      : 'h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]',
    cancelada && 'opacity-70 grayscale',
  );
  if (coach?.photo) return <img src={coach.photo} alt="" loading="lazy" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className={cn('font-heading font-normal', lista ? 'text-[1.25rem] lg:text-base' : 'text-[1.625rem]')}>{coach ? coach.first.charAt(0).toUpperCase() : ''}</b>
    </span>
  );
}
```

Valores (del CSS; confirmar en el CSS):

| Pieza | Valor | De dónde |
|---|---|---|
| Boleto | flex, 16 entre foto y texto, relleno 14 18, radio 24; en las hojas blanco con sombra de tarjeta | `p1-linea.css:29`; `p6-linea.css:6` |
| Hora | Young Serif 32, peso 400, 1.08, −.02em | `p1-linea.css:31` |
| Arriba y abajo | carbón; abajo 15 con 8 entre figura y texto, sin partir | `p1-linea.css:32-33`; `libre-d.css:201-202` |
| Foto | 54×72; celular radio 16, computadora `999 999 12 12`; fondo arena en las hojas; inicial 26 | `p1-linea.css:35`; `libre-d.css:11-16`; `p6-linea.css:7` |
| Foto en lista (sin dibujo propio) | celular 48×64 radio 12; computadora 32×42 `999 999 8 8`; inicial 20/16 | `libre-d.css:9-10, 13-14` |
| Cancelada | hora tachada 1.5 y .5; foto gris al .7; «Cancelada» con ícono en letra secundaria | `p1-linea.css:136-140` |

- [ ] **Paso 4: Correr.** `P test tests/boleto-clase.test.tsx` → PASA (7). `P exec tsc --noEmit -p .`, `P lint`.

- [ ] **Paso 5: Su página del muestrario y sus capturas** (con A1 ya traída: usa `puertaDelMuestrario`, `claseDeMuestra` y `capturas-piezas-comun.ts`). `src/app/panel/muestrario/boleto/page.tsx`: `await puertaDelMuestrario();`, `const { clase } = await claseDeMuestra();` y `<MuestraBoleto coach={clase?.coach ?? null} />`. `muestra.tsx` (sin estado; puede ser de servidor): el título «El boleto» y, en una columna de 500 como la hoja (`max-w-[31.25rem]`), `<BoletoClase dia="Hoy, miércoles 9" hora="10:00" coach={coach} detalle="Quedan 2 lugares" />`, `<BoletoClase hora={null} coach={null} />`, `<BoletoClase dia="Mañana" hora="19:00" coach={coach} cancelada />`, `<BoletoClase hora="19:00" coach={coach} cancelada textoCancelada="Se canceló" />`, `<BoletoClase tamano="lista" hora="08:00" coach={coach} detalle="Llena" />` y el mismo de lista con `coach={null}` (la inicial). `tests/e2e/capturas-piezas-boleto.spec.ts`: una captura, `boleto` (`/panel/muestrario/boleto`, espera el título).

- [ ] **Paso 6: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `cancelar-cel#cancelar-390`, `cancelar-pc#cancelar-1280` (el boleto en la hoja) y del bloque 6 `regresa6-cel@390x844#regresa-390`, `regresa6-pc@1280x800#regresa-1280` (el boleto blanco). Mirar: la foto (54×72, sus radios en celular y en computadora, la inicial), la hora, el día arriba, lo de abajo sin partir, lo cancelado; el de lista no tiene dibujo (duda 9). Texto de apoyo: ninguno. Efectos: ninguno (no se toca).

- [ ] **Paso 7: Commit.** `git -C W add src/components/panel/boleto-clase.tsx src/app/panel/muestrario/boleto tests/boleto-clase.test.tsx tests/e2e/capturas-piezas-boleto.spec.ts` · `git -C W commit -m "Panel: el boleto de la clase (hora en Young Serif, la foto de la coach o su inicial, cancelada tachada)"`, con las diferencias del paso 6. Revisión en agente aparte (Opus, high), con las capturas junto al dibujo.

---

### Tarea A3: La figura de lugares

Spec: 6.1 («La figura de lugares») y decisión 10 (sección 1: «Llegaron N» = las reservas menos las faltas). Dibujo: bloque 1 `arcos` (`p1-linea.js:164`), la figura elegida en `p1-linea-conf.js` (`G.fig`: celular `ref`, computadora `pun`), los cinco lugares para elegir `b1-lug` (`p1-linea.css:91-97`); la clase pasada del bloque 6 (`p6-linea.css:59-70`). De la 3d: 3.1 (tokens `--line-2`, `bg-arena`). Depende de: nada.

**Files:**
- Create: `src/lib/panel/lugares.ts` (puro)
- Create: `src/components/panel/figura-lugares.tsx`
- Create (su página del muestrario): `src/app/panel/muestrario/lugares/page.tsx` y `muestra.tsx`
- Test: `tests/lugares.test.ts`, `tests/figura-lugares.test.tsx`, `tests/e2e/capturas-piezas-lugares.spec.ts`

Dos tamaños. **Chica** (en el día, la semana y el boleto): solo se ve; para el lector es una imagen con su resumen («3 de 5 lugares ocupados», «2 llegaron · 1 faltó»). `forma="auto"`: reformers en celular y círculos en computadora; el corte es el del armazón (`lg`, 1024), no un *container query* (ver «Cambios aceptados», 2). **Grande** (en las hojas: reservar, cambiar, «Llegó sin reserva»): los cinco círculos de 52 con el nombre abajo; con `alElegir` es un grupo de radios nativos (un `fieldset` con su `legend`): las flechas recorren solo los libres y el elegido, los demás van apagados, y cada uno dice su lugar y su estado.

- [ ] **Paso 1: La prueba de la lógica (falla).** `tests/lugares.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { elegible, llegaron, lugaresDeClase, lugaresDeSemana, resumenLugares } from '@/lib/panel/lugares';

const reserva = (id: string, name: string, r: Partial<ReservaEquipo> = {}): ReservaEquipo => ({
  id,
  alumna: { id: `s-${id}`, name, lastName: 'Prueba' },
  status: 'reservada',
  attendance: null,
  marcas: { sinClases: false, venceEseDia: false },
  salud: null,
  notaAlumna: null,
  ...r,
});
const lugar = (n: number, r: ReservaEquipo | null = null, apartado = false): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: r, apartado });
const clase = (lugares: LugarEquipo[], terminada = false): Pick<ClaseEquipo, 'lugares' | 'terminada'> => ({ lugares, terminada });
const estados = (ls: { estado: string }[]) => ls.map((l) => l.estado);

describe('los lugares de una clase', () => {
  it('una clase que viene: ocupado, apartado para la espera, elegido y libre; en orden por número', () => {
    const c = clase([lugar(3), lugar(1, reserva('b1', 'Camila')), lugar(4), lugar(2, null, true)]);
    const ls = lugaresDeClase(c, 'rf4');
    expect(ls.map((l) => l.numero)).toEqual([1, 2, 3, 4]);
    expect(estados(ls)).toEqual(['ocupado', 'apartado', 'libre', 'elegido']);
    expect(ls[0]).toMatchObject({ etiqueta: 'Lugar 1', reformerId: 'rf1', reservaId: 'b1', alumna: 'Camila' });
    expect(ls.map(elegible)).toEqual([false, false, true, true]);
  });

  it('pasando lista: llegó, faltó y sin marcar', () => {
    const c = clase([lugar(1, reserva('b1', 'A', { attendance: 'llego' })), lugar(2, reserva('b2', 'B', { attendance: 'falta' })), lugar(3, reserva('b3', 'C'))]);
    expect(estados(lugaresDeClase(c))).toEqual(['llego', 'falto', 'ocupado']);
  });

  it('una clase que ya terminó: sin marcar cuenta como que llegó; la falta del reloj cuenta como falta (decisión 10)', () => {
    const c = clase([lugar(1, reserva('b1', 'A')), lugar(2, reserva('b2', 'B', { status: 'falta' })), lugar(3, reserva('b3', 'C', { status: 'tomada', attendance: 'llego' })), lugar(4)], true);
    expect(estados(lugaresDeClase(c))).toEqual(['llego', 'falto', 'llego', 'libre']);
    expect(llegaron(c)).toBe(2);
  });

  it('«Llegaron N»: las reservas menos las faltas; los libres y los apartados no cuentan', () => {
    const c = clase([lugar(1, reserva('b1', 'A', { attendance: 'llego' })), lugar(2, reserva('b2', 'B', { attendance: 'falta' })), lugar(3, null, true), lugar(4)]);
    expect(llegaron(c)).toBe(1);
  });

  it('el resumen para el lector', () => {
    expect(resumenLugares(lugaresDeClase(clase([lugar(1, reserva('b1', 'A')), lugar(2), lugar(3)])))).toBe('1 de 3 lugares ocupados');
    const pasada = clase([lugar(1, reserva('b1', 'A')), lugar(2, reserva('b2', 'B', { attendance: 'falta' })), lugar(3)], true);
    expect(resumenLugares(lugaresDeClase(pasada))).toBe('1 llegó · 1 faltó');
    const sinFaltas = clase([lugar(1, reserva('b1', 'A')), lugar(2, reserva('b2', 'B'))], true);
    expect(resumenLugares(lugaresDeClase(sinFaltas))).toBe('2 llegaron');
  });
});

describe('los lugares de una clase en la semana', () => {
  it('una que viene: los ocupados primero y el resto libre', () => {
    expect(estados(lugaresDeSemana({ ocupados: 3, cupo: 5, faltaron: null, terminada: false }))).toEqual(['ocupado', 'ocupado', 'ocupado', 'libre', 'libre']);
  });
  it('una que ya pasó: los que llegaron, los que faltaron y los libres', () => {
    expect(estados(lugaresDeSemana({ ocupados: 4, cupo: 5, faltaron: 1, terminada: true }))).toEqual(['llego', 'llego', 'llego', 'falto', 'libre']);
  });
  it('más reservas que cupo (un reformer fuera de uso con alguien): no se pierde ninguna', () => {
    expect(lugaresDeSemana({ ocupados: 6, cupo: 5, faltaron: null, terminada: false })).toHaveLength(6);
  });
});
```

- [ ] **Paso 2: La prueba de la pieza (falla).** `tests/figura-lugares.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FiguraLugares, LeyendaLugares } from '@/components/panel/figura-lugares';
import type { Lugar } from '@/lib/panel/lugares';

const l = (numero: number, estado: Lugar['estado'], alumna: string | null = null): Lugar => ({ numero, etiqueta: `Lugar ${numero}`, estado, reformerId: `rf${numero}`, reservaId: null, alumna });
const cinco = [l(1, 'ocupado', 'Camila'), l(2, 'ocupado', 'Renata'), l(3, 'libre'), l(4, 'elegido'), l(5, 'apartado')];
const nada = () => {};

describe('la figura de lugares, chica', () => {
  it('auto: reformers en celular y círculos en computadora, con su resumen para el lector', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} etiqueta="Clase de las 10:00 AM" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Clase de las 10:00 AM: 3 de 5 lugares ocupados"');
    expect(html).toMatch(/data-forma="reformers"[^>]*class="[^"]*lg:hidden/);
    expect(html).toMatch(/data-forma="circulos"[^>]*class="[^"]*hidden lg:inline-flex/);
    expect(html).not.toContain('type="radio"');
  });

  it('una sola forma cuando se pide', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} forma="circulos" etiqueta="x" />);
    expect(html).not.toContain('data-forma="reformers"');
    expect(html.match(/<i [^>]*data-estado=/g)).toHaveLength(5);
  });

  it('una clase que ya pasó: el que faltó en aro tierra con cruz, los círculos de 13 y la leyenda', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={[l(1, 'llego'), l(2, 'falto'), l(3, 'libre')]} forma="circulos" leyenda etiqueta="x" />);
    expect(html).toMatch(/data-estado="falto"[^>]*class="[^"]*var\(--em\)/);
    expect(html).toContain('size-[0.8125rem]');
    expect(html).toContain('Llegó');
    expect(html).toContain('Faltó');
    expect(html).toContain('aria-label="x: 1 llegó · 1 faltó"');
  });

  it('la leyenda sola, para ponerla una vez arriba de la semana', () => {
    const html = renderToStaticMarkup(<LeyendaLugares />);
    expect(html).toContain('Llegó');
    expect(html).toContain('Faltó');
    expect(html).toContain('Lugar sin reservar');
  });
});

describe('la figura de lugares, grande', () => {
  it('para elegir: radios nativos en un fieldset; solo el libre y el elegido se pueden tocar', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" alElegir={nada} paraQuien="Ivonne" etiqueta="Los cinco lugares" />);
    expect(html).toContain('<legend class="sr-only">Los cinco lugares</legend>');
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html.match(/type="radio"[^>]*disabled=""/g)).toHaveLength(3);
    expect(html).toMatch(/aria-label="Lugar 4, para Ivonne"[^>]*checked=""|checked=""[^>]*aria-label="Lugar 4, para Ivonne"/);
    expect(html).toContain('aria-label="Lugar 1, de Camila"');
    expect(html).toContain('aria-label="Lugar 3, libre"');
    expect(html).toContain('aria-label="Lugar 5, apartado para la lista de espera"');
    // Debajo: el nombre de quien lo tiene, «Libre» o para quién es.
    expect(html).toContain('>Camila<');
    expect(html).toContain('>Libre<');
    expect(html).toContain('>Ivonne<');
  });

  it('sin elegir: solo se ve, cada lugar con su etiqueta', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" etiqueta="Los cinco lugares" />);
    expect(html).not.toContain('type="radio"');
    expect(html).toContain('role="group"');
    // Con papel de imagen: `aria-label` en un `span` sin papel no lo lee nadie y axe lo marca (aria-prohibited-attr).
    expect(html).toContain('role="img" aria-label="Lugar 3, libre"');
  });
});
```

- [ ] **Paso 3: Correrlas.** `P test tests/lugares.test.ts tests/figura-lugares.test.tsx` → FALLAN con `Failed to resolve import "@/lib/panel/lugares"`.

- [ ] **Paso 4: La lógica.** `src/lib/panel/lugares.ts`:

```ts
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { ClaseDeLaSemana } from '@/lib/equipo/semana';

/*
 * Los lugares de una clase como los pinta la figura (spec 6.1). Puro: lo usan el día, la semana, las hojas y las
 * pruebas. En una clase que ya terminó, «llegó» son todas las reservas menos las faltas (decisión 10): marcadas
 * «Llegó», cerradas por el reloj como tomadas o sin marcar. Las canceladas no están en `lugares`.
 */

export type EstadoLugar = 'libre' | 'ocupado' | 'elegido' | 'apartado' | 'llego' | 'falto';
export type Lugar = {
  numero: number;
  /** «Lugar 3»: lo que dice el lector antes del estado. */
  etiqueta: string;
  estado: EstadoLugar;
  reformerId: string | null;
  reservaId: string | null;
  /** El nombre de pila de quien lo tiene (la figura grande lo escribe abajo). */
  alumna: string | null;
};

export const TEXTO_LUGAR: Record<EstadoLugar, string> = {
  libre: 'libre',
  ocupado: 'ocupado',
  elegido: 'elegido',
  apartado: 'apartado para la lista de espera',
  llego: 'llegó',
  falto: 'faltó',
};

const falto = (r: ReservaEquipo) => r.attendance === 'falta' || r.status === 'falta';

export function lugaresDeClase(clase: Pick<ClaseEquipo, 'lugares' | 'terminada'>, elegido: string | null = null): Lugar[] {
  return [...clase.lugares]
    .sort((a, b) => a.reformer.number - b.reformer.number)
    .map((l) => {
      const r = l.reserva;
      const estado: EstadoLugar = r
        ? falto(r)
          ? 'falto'
          : r.attendance === 'llego' || clase.terminada
            ? 'llego'
            : 'ocupado'
        : l.apartado
          ? 'apartado'
          : l.reformer.id === elegido
            ? 'elegido'
            : 'libre';
      return { numero: l.reformer.number, etiqueta: `Lugar ${l.reformer.number}`, estado, reformerId: l.reformer.id, reservaId: r?.id ?? null, alumna: r?.alumna.name ?? null };
    });
}

/** La semana no trae alumnas, solo cuántos: primero los que llegaron, luego los que faltaron, luego los libres. */
export function lugaresDeSemana(c: Pick<ClaseDeLaSemana, 'ocupados' | 'cupo' | 'faltaron' | 'terminada'>): Lugar[] {
  const total = Math.max(c.cupo, c.ocupados);
  const faltas = c.terminada ? Math.min(c.faltaron ?? 0, c.ocupados) : 0;
  const vinieron = c.ocupados - faltas;
  return Array.from({ length: total }, (_, i) => {
    const estado: EstadoLugar = i < vinieron ? (c.terminada ? 'llego' : 'ocupado') : i < c.ocupados ? 'falto' : 'libre';
    return { numero: i + 1, etiqueta: `Lugar ${i + 1}`, estado, reformerId: null, reservaId: null, alumna: null };
  });
}

/** «Llegaron N» (decisión 10): las reservas de la clase menos las faltas. */
export function llegaron(clase: Pick<ClaseEquipo, 'lugares'>): number {
  return clase.lugares.filter((l) => l.reserva !== null && !falto(l.reserva)).length;
}

/** Se puede tocar: el libre y el que ya está elegido. */
export const elegible = (l: Lugar) => l.estado === 'libre' || l.estado === 'elegido';

/** Para el lector: «2 llegaron · 1 faltó» en una clase pasada; si no, «3 de 5 lugares ocupados». */
export function resumenLugares(ls: Lugar[]): string {
  const vinieron = ls.filter((l) => l.estado === 'llego').length;
  const faltas = ls.filter((l) => l.estado === 'falto').length;
  if (vinieron + faltas > 0) {
    const a = vinieron === 1 ? '1 llegó' : `${vinieron} llegaron`;
    return faltas > 0 ? `${a} · ${faltas === 1 ? '1 faltó' : `${faltas} faltaron`}` : a;
  }
  const ocupados = ls.filter((l) => l.estado === 'ocupado' || l.estado === 'apartado').length;
  return `${ocupados} de ${ls.length} lugares ocupados`;
}
```

- [ ] **Paso 5: La pieza.** `src/components/panel/figura-lugares.tsx`:

```tsx
'use client';

import { useId } from 'react';
import { TEXTO_LUGAR, elegible, resumenLugares, type EstadoLugar, type Lugar } from '@/lib/panel/lugares';
import { cn } from '@/lib/utils';

type Props = {
  lugares: Lugar[];
  /** `auto`: reformers en celular y círculos en computadora (G.fig del bloque 1). Solo en la chica. */
  forma?: 'auto' | 'circulos' | 'reformers';
  /** Solo en la grande: con esto, los lugares se eligen. */
  alElegir?: (l: Lugar) => void;
  /** La leyenda «Llegó · Faltó» arriba (semana pasada, sem6). */
  leyenda?: boolean;
  tamano?: 'chica' | 'grande';
  /** El nombre del grupo para el lector («Clase de las 10:00 AM», «Los cinco lugares»). */
  etiqueta: string;
  /** En la grande: el nombre de quien va a quedar en el elegido («Ivonne»). */
  paraQuien?: string;
};

export function FiguraLugares({ lugares, forma = 'auto', alElegir, leyenda = false, tamano = 'chica', etiqueta, paraQuien }: Props) {
  if (tamano === 'grande') return <Grande lugares={lugares} alElegir={alElegir} etiqueta={etiqueta} paraQuien={paraQuien} />;
  const pasada = lugares.some((l) => l.estado === 'llego' || l.estado === 'falto');
  return (
    <span className="inline-flex flex-col gap-2">
      {leyenda ? <LeyendaLugares /> : null}
      <span role="img" aria-label={`${etiqueta}: ${resumenLugares(lugares)}`} className="inline-flex items-center">
        {forma !== 'circulos' ? (
          <span data-forma="reformers" className={cn('inline-flex gap-1', forma === 'auto' && 'lg:hidden')}>
            {lugares.map((l) => (
              <Reformer key={l.numero} estado={l.estado} />
            ))}
          </span>
        ) : null}
        {forma !== 'reformers' ? (
          <span data-forma="circulos" className={cn('inline-flex items-center gap-1', forma === 'auto' && 'hidden lg:inline-flex')}>
            {lugares.map((l) => (
              <Circulo key={l.numero} estado={l.estado} pasada={pasada} />
            ))}
          </span>
        ) : null}
      </span>
    </span>
  );
}

const CRUZ =
  "before:absolute before:top-1/2 before:left-1/2 before:-mt-[3.5px] before:-ml-[0.75px] before:h-[7px] before:w-[1.5px] before:rotate-45 before:rounded-[1px] before:bg-em before:content-[''] after:absolute after:top-1/2 after:left-1/2 after:-mt-[3.5px] after:-ml-[0.75px] after:h-[7px] after:w-[1.5px] after:-rotate-45 after:rounded-[1px] after:bg-em after:content-['']";

/** Un círculo (pun, p1-linea.css:213-214; libre-d.css:264-265; el que faltó, p6-linea.css:59-61, de 13 en la clase pasada, :62-63). */
function Circulo({ estado, pasada }: { estado: EstadoLugar; pasada: boolean }) {
  return (
    <i
      aria-hidden
      data-estado={estado}
      className={cn(
        'relative block shrink-0 rounded-full',
        pasada ? 'size-[0.8125rem]' : 'size-[0.6875rem]',
        estado === 'libre' ? 'shadow-[inset_0_0_0_1.2px_var(--line-2)]' : estado === 'falto' ? `shadow-[inset_0_0_0_1.5px_var(--em)] ${CRUZ}` : 'bg-ink',
      )}
    />
  );
}

/** Un reformer visto desde arriba (ref, p1-linea.css:211-212): contorno si está libre, lleno si está tomado. */
function Reformer({ estado }: { estado: EstadoLugar }) {
  const lleno = estado !== 'libre' && estado !== 'falto';
  return (
    <svg aria-hidden data-estado={estado} viewBox="0 0 9 22" className={cn('h-[1.375rem] w-[0.5625rem] shrink-0', lleno ? 'text-ink' : estado === 'falto' ? 'text-em' : 'text-[rgba(44,44,44,.34)]')}>
      {lleno ? (
        <path fill="currentColor" fillRule="evenodd" d="M3 0h3a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3zM4.5 3.6a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 0 0 0-3.4zM3 17h3a.6.6 0 0 1 0 1.2H3A.6.6 0 0 1 3 17z" />
      ) : (
        <>
          <rect x=".7" y=".7" width="7.6" height="20.6" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M3 17.6h3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          {estado === 'falto' ? <path d="M2.6 8.6l3.8 3.8M6.4 8.6l-3.8 3.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /> : null}
        </>
      )}
    </svg>
  );
}

/** La leyenda de la clase pasada (b6-ley, p6-linea.css:64-70). */
export function LeyendaLugares() {
  return (
    <span className="flex flex-wrap items-center gap-x-[1.125rem] gap-y-1.5 text-[0.8125rem] text-muted-ink">
      <span className="inline-flex items-center gap-[7px] whitespace-nowrap">
        <i aria-hidden className="relative block size-[0.8125rem] rounded-full bg-ink" />
        Llegó
      </span>
      <span className="inline-flex items-center gap-[7px] whitespace-nowrap">
        <i aria-hidden className={`relative block size-[0.8125rem] rounded-full shadow-[inset_0_0_0_1.5px_var(--em)] ${CRUZ}`} />
        Faltó
      </span>
      <span className="inline-flex items-center gap-[7px] whitespace-nowrap">
        <i aria-hidden className="relative block size-[0.8125rem] rounded-full shadow-[inset_0_0_0_1.2px_var(--edge)]" />
        Lugar sin reservar
      </span>
    </span>
  );
}

const inicial = (s: string) => s.trim().charAt(0).toUpperCase();

function aria(l: Lugar, paraQuien?: string) {
  if (l.estado === 'elegido' && paraQuien) return `${l.etiqueta}, para ${paraQuien}`;
  if (l.estado === 'ocupado' && l.alumna) return `${l.etiqueta}, de ${l.alumna}`;
  return `${l.etiqueta}, ${TEXTO_LUGAR[l.estado]}`;
}

/** Los cinco lugares para elegir uno (b1-lug, p1-linea.css:91-97). */
function Grande({ lugares, alElegir, etiqueta, paraQuien }: Pick<Props, 'lugares' | 'alElegir' | 'etiqueta' | 'paraQuien'>) {
  const nombre = useId();
  const circulo = (l: Lugar) =>
    cn(
      'grid size-[3.25rem] place-items-center rounded-full text-[1.0625rem] font-semibold motion-safe:transition-colors motion-safe:duration-300',
      l.estado === 'libre' && 'border-[1.5px] border-dashed border-line-2',
      (l.estado === 'ocupado' || l.estado === 'apartado' || l.estado === 'llego') && 'bg-arena text-ink',
      l.estado === 'elegido' && 'bg-ink text-background motion-safe:animate-[luma-pop_.22s_var(--e-ui)]',
      l.estado === 'falto' && 'text-em shadow-[inset_0_0_0_1.5px_var(--em)]',
      'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink',
    );
  const letra = (l: Lugar) => (l.estado === 'elegido' ? (paraQuien ? inicial(paraQuien) : l.numero) : l.alumna ? inicial(l.alumna) : l.numero);
  const abajo = (l: Lugar) => (l.estado === 'elegido' ? (paraQuien ?? 'Elegido') : l.estado === 'libre' ? 'Libre' : l.estado === 'apartado' ? 'Apartado' : (l.alumna ?? 'Ocupado'));
  const bajo = (l: Lugar) => cn('max-w-full truncate', l.estado === 'elegido' && 'font-medium text-ink');
  if (!alElegir) {
    return (
      <div role="group" aria-label={etiqueta} className="flex justify-between gap-1">
        {lugares.map((l) => (
          <span key={l.numero} role="img" aria-label={aria(l, paraQuien)} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center text-[0.8125rem] text-muted-ink">
            <span aria-hidden className={circulo(l)}>{letra(l)}</span>
            <span aria-hidden className={bajo(l)}>{abajo(l)}</span>
          </span>
        ))}
      </div>
    );
  }
  return (
    <fieldset className="m-0 flex min-w-0 justify-between gap-1 border-0 p-0">
      <legend className="sr-only">{etiqueta}</legend>
      {lugares.map((l) => (
        <label key={l.numero} className="flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1.5 text-center text-[0.8125rem] text-muted-ink has-disabled:cursor-default">
          <input
            type="radio"
            name={nombre}
            value={l.numero}
            checked={l.estado === 'elegido'}
            disabled={!elegible(l)}
            onChange={() => alElegir(l)}
            aria-label={aria(l, paraQuien)}
            className="peer sr-only"
          />
          <span aria-hidden className={circulo(l)}>{letra(l)}</span>
          <span aria-hidden className={bajo(l)}>{abajo(l)}</span>
        </label>
      ))}
    </fieldset>
  );
}
```

Valores (del CSS; confirmar en el CSS y en `p1-linea-conf.js`, que dice qué figura está elegida):

| Pieza | Valor | De dónde |
|---|---|---|
| Círculo chico (computadora) | 11, 4 entre ellos; libre con línea 1.2 `--ln2`; tomado carbón | `p1-linea.css:213-214`; `libre-d.css:263-265` |
| Círculo de la clase pasada | 13, 4 entre ellos; faltó: aro 1.5 tierra y cruz de dos barras 1.5×7 a ±45° | `p6-linea.css:59-63` |
| Reformer (celular) | 9×22, 4 entre ellos; libre contorno `rgba(44,44,44,.34)`; tomado carbón lleno | `p1-linea.css:211-212` |
| Leyenda | 13 secundario, `6 18` de separación, puntos de 13, 7 entre punto y texto | `p6-linea.css:64-70` |
| Grande | 52, 4 entre ellos, repartidos; número 17/600; libre línea punteada 1.5 `--ln2`; ocupado arena y carbón; elegido carbón y marfil; abajo 13 secundario, el elegido carbón 500 | `p1-linea.css:91-97` |
| Brinquito del elegido | `luma-pop` .22 s con la curva única | `p5-v2.css:226, 258` |

Sin dibujo (se anota en el commit y lo confirma Fable en la ola 4a): el reformer que faltó (contorno tierra con su cruz), el lugar apartado (como ocupado, con su etiqueta), el que faltó en la grande (aro tierra).

- [ ] **Paso 6: Correr.** `P test tests/lugares.test.ts tests/figura-lugares.test.tsx` → PASAN (8 y 6). `P exec tsc --noEmit -p .` (si falta `@/lib/equipo/semana`, S1 no está cumplido: parar), `P lint`.

- [ ] **Paso 7: Su página del muestrario y sus capturas** (con A1 ya traída). `src/app/panel/muestrario/lugares/page.tsx`: `await puertaDelMuestrario();`, `const { clase } = await claseDeMuestra();` y `<MuestraLugares clase={clase} />`. `muestra.tsx` (cliente): el título «La figura de lugares»; `<FiguraLugares lugares={lugaresDeSemana({ ocupados: 3, cupo: 5, faltaron: null, terminada: false })} etiqueta="Una clase que viene" />`; `<FiguraLugares lugares={lugaresDeSemana({ ocupados: 4, cupo: 5, faltaron: 1, terminada: true })} leyenda etiqueta="Una clase que ya pasó" />`; `<LeyendaLugares />`; con `clase`, la grande solo para ver (`lugaresDeClase(clase)`, «Los lugares, solo para ver») y la grande para elegir, en una columna de 500 (`const [elegido, setElegido] = useState<string | null>(null)`, `lugaresDeClase(clase, elegido)`, `alElegir={(l) => setElegido(l.reformerId)}`, `paraQuien="Ivonne"`, «Los cinco lugares»). `tests/e2e/capturas-piezas-lugares.spec.ts`: `lugares` (`/panel/muestrario/lugares`, el título) y `lugares-elegido` (tocar el `label` del primer libre: `page.locator('label', { has: page.getByRole('radio', { name: /, libre$/ }).first() }).click()`; el radio va `sr-only` y su círculo lo tapa).

- [ ] **Paso 8: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `clases-cel#dia-390` y `clases-pc#dia-1280` (la figura chica: reformers en celular, círculos en computadora), `reservar-cel,p.reservar.paso=lugar#lugar-390` y `reservar-pc,p.reservar.paso=lugar#lugar-1280` (la grande) y del bloque 6 `sem6-pc@1280x800#sem-1280` (la clase pasada y su leyenda). Mirar contra la tabla de arriba y `G.fig` de `p1-linea-conf.js`; lo que no tiene dibujo, anotado. A 1024 con el menú abierto, los cinco de 52 caben en la columna de 500. Texto de apoyo: ninguno. Efectos: el elegido da su brinquito (`luma-pop`); con movimiento reducido, no.

- [ ] **Paso 9: Commit.** `git -C W add src/lib/panel/lugares.ts src/components/panel/figura-lugares.tsx src/app/panel/muestrario/lugares tests/lugares.test.ts tests/figura-lugares.test.tsx tests/e2e/capturas-piezas-lugares.spec.ts` · `git -C W commit -m "Panel: la figura de lugares (reformers en celular, círculos en computadora, quién llegó y quién faltó, los cinco para elegir)"`, con las diferencias del paso 8. Revisión en agente aparte (Opus, high), con las capturas junto al dibujo.

---

### Tarea A4: Buscar una alumna

Spec: 6.1 («Buscar una alumna»: una sola hoja alta, con las últimas abiertas). Dibujo: `reservarP`, paso `buscar` (`p1-linea.js:284-286`); `b1-alta`, `b1-in`, `b1-per` (`p1-linea.css:20, 59-73`). De la 3d: 4.5 (`Input`), 4.6 (`Avatar`). Depende de: A1 (`HojaD33`, `Forma`, `useLectura`).

**Files:**
- Create: `src/lib/panel/ultimas-alumnas.ts` (puro)
- Create: `src/components/panel/buscar-alumna.tsx`
- Modify: `src/lib/hooks/use-sign-out.ts` (llama `olvidarUltimas()`; cambio aceptado 19)
- Create (su página del muestrario): `src/app/panel/muestrario/buscar/page.tsx` y `muestra.tsx`
- Test: `tests/ultimas-alumnas.test.ts`, `tests/buscar-alumna.test.tsx`, `tests/e2e/capturas-piezas-buscar.spec.ts`

Las últimas abiertas son **de este aparato** (`localStorage`, sin servidor; «Decidido en el plan sin preguntar») y guardan solo el id, el nombre y el apellido: ni correo ni teléfono quedan en la computadora de recepción. Al cerrar sesión se borran (la tableta de recepción la usan varias personas; cambio 19). Se escribe y, 250 ms después de la última letra, se busca (con dos letras o más, como `buscarAlumnas`); mientras, la forma de cargando. Un resultado viejo no pisa al de ahora (`useLectura`).

- [ ] **Paso 1: La prueba de la lógica (falla).** `tests/ultimas-alumnas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { ESPERA_MS, ULTIMAS_KEY, ULTIMAS_MAX, debeBuscar, estadoDeBusqueda, leerUltimas, olvidarUltimas, recordarAlumna, ultimasDeTexto } from '@/lib/panel/ultimas-alumnas';

const almacen = (inicial: string | null = null) => {
  let v = inicial;
  return {
    getItem: (k: string) => (k === ULTIMAS_KEY ? v : null),
    setItem: (k: string, x: string) => void (k === ULTIMAS_KEY && (v = x)),
    removeItem: (k: string) => void (k === ULTIMAS_KEY && (v = null)),
    get valor() { return v; },
  };
};
const a = (n: number) => ({ id: `s${n}`, name: `Alumna${n}`, lastName: 'Prueba' });

describe('las últimas abiertas (por aparato)', () => {
  it('cinco como máximo, la última primero y sin repetir', () => {
    const m = almacen();
    for (let i = 1; i <= 6; i++) recordarAlumna(a(i), m);
    recordarAlumna(a(4), m);
    expect(ULTIMAS_MAX).toBe(5);
    expect(leerUltimas(m).map((x) => x.id)).toEqual(['s4', 's6', 's5', 's3', 's2']);
  });
  it('guarda solo id, nombre y apellido (ni correo ni teléfono)', () => {
    const m = almacen();
    recordarAlumna({ ...a(1), email: 'a@b.mx', phone: '+52 998 000 0000' } as ReturnType<typeof a>, m);
    expect(JSON.parse(m.valor!)).toEqual([a(1)]);
  });
  it('lo que no se entiende no rompe nada', () => {
    expect(ultimasDeTexto('{no es json')).toEqual([]);
    expect(ultimasDeTexto(JSON.stringify([a(1), { id: 3 }, null, 'x']))).toEqual([a(1)]);
    expect(leerUltimas(null)).toEqual([]);
    const llena = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => recordarAlumna(a(1), llena)).not.toThrow();
  });
  it('al cerrar sesión no queda ninguna (la tableta de recepción la usan varias personas)', () => {
    const m = almacen();
    recordarAlumna(a(1), m);
    recordarAlumna(a(2), m);
    olvidarUltimas(m);
    expect(leerUltimas(m)).toEqual([]);
    expect(() => olvidarUltimas(null)).not.toThrow();
  });
});

describe('qué enseña la búsqueda', () => {
  const lista = [{ id: 's1', name: 'Ana', lastName: 'Ruiz', email: 'ana@x.mx', phone: null }];
  it('busca con dos letras o más y espera 250 ms', () => {
    expect(debeBuscar(' a ')).toBe(false);
    expect(debeBuscar('an')).toBe(true);
    expect(ESPERA_MS).toBe(250);
  });
  it('las últimas, buscando (aún escribe o aún no llega), el error, vacío y la lista', () => {
    expect(estadoDeBusqueda('a', '', null)).toEqual({ tipo: 'ultimas' });
    expect(estadoDeBusqueda('ana', 'an', { tipo: 'lista', datos: lista })).toEqual({ tipo: 'buscando' });
    expect(estadoDeBusqueda('ana', 'ana', { tipo: 'cargando' })).toEqual({ tipo: 'buscando' });
    expect(estadoDeBusqueda('ana', 'ana', { tipo: 'error', mensaje: 'Algo salió mal.' })).toEqual({ tipo: 'error', mensaje: 'Algo salió mal.' });
    expect(estadoDeBusqueda('zz', 'zz', { tipo: 'lista', datos: [] })).toEqual({ tipo: 'vacio', q: 'zz' });
    expect(estadoDeBusqueda('ana', 'ana', { tipo: 'lista', datos: lista })).toEqual({ tipo: 'lista', alumnas: lista });
  });
});
```

- [ ] **Paso 2: La prueba de la pieza (falla).** `tests/buscar-alumna.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn() }));

import { BuscarAlumnaPaso, ResultadosBusqueda } from '@/components/panel/buscar-alumna';

const nada = () => {};
const ultimas = [{ id: 's1', name: 'Ivonne', lastName: 'Cruz' }];

describe('buscar una alumna', () => {
  it('el campo: «¿Para quién?», «Nombre o teléfono» y la lupa', () => {
    const html = renderToStaticMarkup(<BuscarAlumnaPaso alElegir={nada} />);
    expect(html).toContain('¿Para quién?');
    expect(html).toContain('placeholder="Nombre o teléfono"');
    expect(html).toContain('lucide-search');
  });
  it('sin escribir: las últimas abiertas bajo «Hace poco»; si no hay, nada', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'ultimas' }} ultimas={ultimas} alElegir={nada} alReintentar={nada} />)).toMatch(/Hace poco[\s\S]*Ivonne Cruz/);
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'ultimas' }} ultimas={[]} alElegir={nada} alReintentar={nada} />)).not.toContain('Hace poco');
  });
  it('buscando: la forma de cargando', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'buscando' }} ultimas={ultimas} alElegir={nada} alReintentar={nada} />)).toContain('role="status"');
  });
  it('vacío: «No encontramos a nadie con «…».»', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'vacio', q: 'zzz' }} ultimas={[]} alElegir={nada} alReintentar={nada} />)).toContain('No encontramos a nadie con «zzz».');
  });
  it('error: el texto y «Intentar de nuevo»', () => {
    const html = renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'error', mensaje: 'Algo salió mal.' }} ultimas={[]} alElegir={nada} alReintentar={nada} />);
    expect(html).toMatch(/role="alert"[\s\S]*Algo salió mal\./);
    expect(html).toContain('Intentar de nuevo');
  });
  it('la lista: nombre y correo; lo de abajo (pie) va siempre', () => {
    const html = renderToStaticMarkup(
      <ResultadosBusqueda estado={{ tipo: 'lista', alumnas: [{ id: 's2', name: 'Ana', lastName: 'Ruiz', email: 'ana@x.mx', phone: null }] }} ultimas={ultimas} alElegir={nada} alReintentar={nada} pie={<p>PIE</p>} />,
    );
    expect(html).toContain('Ana Ruiz');
    expect(html).toContain('ana@x.mx');
    expect(html).not.toContain('Ivonne');
    expect(html).toContain('PIE');
  });
});
```

- [ ] **Paso 3: Correrlas.** `P test tests/ultimas-alumnas.test.ts tests/buscar-alumna.test.tsx` → FALLAN con `Failed to resolve import "@/lib/panel/ultimas-alumnas"`.

- [ ] **Paso 4: La lógica.** `src/lib/panel/ultimas-alumnas.ts`:

```ts
import type { buscarAlumnasAction } from '@/app/panel/clases/actions';
import type { EstadoLectura } from './lectura';

/*
 * Las últimas alumnas abiertas en este aparato (spec 6.1; sin servidor) y qué enseña la búsqueda. Se borran al cerrar sesión.
 * Puro: las pruebas pasan su propio almacén. Solo id, nombre y apellido: nada más queda en el aparato.
 */

export const ULTIMAS_KEY = 'luma_ultimas_alumnas';
export const ULTIMAS_MAX = 5;
export const ESPERA_MS = 250;
/** El aviso a las búsquedas abiertas de esta pestaña (`storage` solo llega a las otras). */
export const ULTIMAS_EVENTO = 'luma-ultimas';

type Encontradas = Extract<Awaited<ReturnType<typeof buscarAlumnasAction>>, { ok: true }>['data'];
/** Lo que devuelve `buscarAlumnasAction` por alumna (se toma su tipo, no se copia). */
export type AlumnaEncontrada = Encontradas[number];
/** Lo que necesita quien la elige (y lo que se recuerda). */
export type AlumnaElegida = Pick<AlumnaEncontrada, 'id' | 'name' | 'lastName'>;
type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

const esAlumna = (x: unknown): x is AlumnaElegida =>
  !!x && typeof x === 'object' && ['id', 'name', 'lastName'].every((k) => typeof (x as Record<string, unknown>)[k] === 'string');

export function ultimasDeTexto(texto: string | null): AlumnaElegida[] {
  if (!texto) return [];
  try {
    const v: unknown = JSON.parse(texto);
    return Array.isArray(v) ? v.filter(esAlumna).slice(0, ULTIMAS_MAX).map(({ id, name, lastName }) => ({ id, name, lastName })) : [];
  } catch {
    return [];
  }
}

function almacenDe(a: Almacen | null | undefined): Almacen | null {
  if (a !== undefined) return a;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function leerUltimas(almacen?: Almacen | null): AlumnaElegida[] {
  const a = almacenDe(almacen);
  try {
    return a ? ultimasDeTexto(a.getItem(ULTIMAS_KEY)) : [];
  } catch {
    return [];
  }
}

export function recordarAlumna(alumna: AlumnaElegida, almacen?: Almacen | null): AlumnaElegida[] {
  const a = almacenDe(almacen);
  const nueva = { id: alumna.id, name: alumna.name, lastName: alumna.lastName };
  const lista = [nueva, ...leerUltimas(a).filter((x) => x.id !== nueva.id)].slice(0, ULTIMAS_MAX);
  try {
    a?.setItem(ULTIMAS_KEY, JSON.stringify(lista));
  } catch {
    // Sin lugar o en modo privado: esta vez no se recuerda.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ULTIMAS_EVENTO));
  return lista;
}

type AlmacenQueBorra = Almacen & Pick<Storage, 'removeItem'>;

/** Al cerrar sesión (la tableta de recepción la usan varias personas): no queda nadie en el aparato. */
export function olvidarUltimas(almacen?: AlmacenQueBorra | null): void {
  const a = almacenDe(almacen) as AlmacenQueBorra | null;
  try {
    a?.removeItem(ULTIMAS_KEY);
  } catch {
    // Sin almacén: no había nada.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ULTIMAS_EVENTO));
}

export const debeBuscar = (q: string) => q.trim().length >= 2;

export type EstadoBusqueda =
  | { tipo: 'ultimas' }
  | { tipo: 'buscando' }
  | { tipo: 'vacio'; q: string }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'lista'; alumnas: AlumnaEncontrada[] };

/** `texto`: lo escrito (recortado); `buscada`: lo que ya se mandó a buscar (tras la espera). */
export function estadoDeBusqueda(texto: string, buscada: string, l: EstadoLectura<AlumnaEncontrada[]> | null): EstadoBusqueda {
  if (!debeBuscar(texto)) return { tipo: 'ultimas' };
  if (texto !== buscada || !l || l.tipo === 'cargando') return { tipo: 'buscando' };
  if (l.tipo === 'error') return { tipo: 'error', mensaje: l.mensaje };
  return l.datos.length === 0 ? { tipo: 'vacio', q: texto } : { tipo: 'lista', alumnas: l.datos };
}
```

- [ ] **Paso 5: La pieza.** `src/components/panel/buscar-alumna.tsx`:

```tsx
'use client';

import { ChevronRight, Search } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { buscarAlumnasAction } from '@/app/panel/clases/actions';
import { Avatar } from '@/components/kit/avatar';
import { Forma } from '@/components/panel/forma';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { useLectura } from '@/components/panel/use-lectura';
import { Input } from '@/components/ui/input';
import {
  ESPERA_MS,
  ULTIMAS_EVENTO,
  ULTIMAS_KEY,
  debeBuscar,
  estadoDeBusqueda,
  recordarAlumna,
  ultimasDeTexto,
  type AlumnaElegida,
  type AlumnaEncontrada,
  type EstadoBusqueda,
} from '@/lib/panel/ultimas-alumnas';

export type { AlumnaElegida, AlumnaEncontrada };

function suscribir(aviso: () => void) {
  window.addEventListener('storage', aviso);
  window.addEventListener(ULTIMAS_EVENTO, aviso);
  return () => {
    window.removeEventListener('storage', aviso);
    window.removeEventListener(ULTIMAS_EVENTO, aviso);
  };
}
function textoGuardado() {
  try {
    return localStorage.getItem(ULTIMAS_KEY);
  } catch {
    return null;
  }
}
/** Las últimas abiertas, sin leer el aparato en el servidor (sin diferencias al hidratar). */
function useUltimas(): AlumnaElegida[] {
  const texto = useSyncExternalStore(suscribir, textoGuardado, () => null);
  return useMemo(() => ultimasDeTexto(texto), [texto]);
}

type PasoProps = { alElegir: (a: AlumnaElegida) => void; pie?: ReactNode; etiqueta?: string };

/** El paso de buscar, para meterlo en una hoja (reservar, «Llegó sin reserva»). */
export function BuscarAlumnaPaso({ alElegir, pie, etiqueta = '¿Para quién?' }: PasoProps) {
  const [q, setQ] = useState('');
  const [buscada, setBuscada] = useState('');
  const [intento, setIntento] = useState(0);
  const texto = q.trim();
  const ultimas = useUltimas();
  // La espera: se manda a buscar 250 ms después de la última letra (el estado se escribe en el reloj, no en el efecto).
  useEffect(() => {
    const t = setTimeout(() => setBuscada(texto), ESPERA_MS);
    return () => clearTimeout(t);
  }, [texto]);
  const lectura = useLectura(debeBuscar(buscada) ? `${buscada}\u0000${intento}` : null, () => buscarAlumnasAction(buscada));
  const estado = estadoDeBusqueda(texto, buscada, lectura);
  const elegir = (a: AlumnaElegida) => {
    recordarAlumna(a);
    alElegir({ id: a.id, name: a.name, lastName: a.lastName });
  };
  return (
    <div className="flex flex-col gap-4">
      <label className="flex w-full flex-col gap-1.5">
        <span className="text-[0.8125rem] font-medium">{etiqueta}</span>
        <span className="relative block">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-ink" strokeWidth={2} />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o teléfono" autoComplete="off" enterKeyHint="search" className="pl-[2.875rem]" />
        </span>
      </label>
      <ResultadosBusqueda estado={estado} ultimas={ultimas} alElegir={elegir} alReintentar={() => setIntento((n) => n + 1)} pie={pie} />
    </div>
  );
}

/** Lo que va bajo el campo, según el estado (se prueba sin navegador). */
export function ResultadosBusqueda({ estado, ultimas, alElegir, alReintentar, pie }: { estado: EstadoBusqueda; ultimas: AlumnaElegida[]; alElegir: (a: AlumnaElegida) => void; alReintentar: () => void; pie?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      {estado.tipo === 'ultimas' ? (
        ultimas.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">Hace poco</h3>
            <Lista alumnas={ultimas} alElegir={alElegir} />
          </section>
        ) : null
      ) : estado.tipo === 'buscando' ? (
        <Forma renglones={3} alto={64} />
      ) : estado.tipo === 'error' ? (
        <p role="alert" className="mece flex flex-wrap items-center justify-center gap-x-3 text-center text-[0.875rem] font-medium text-em">
          {estado.mensaje}
          <button type="button" onClick={alReintentar} className="min-h-11 text-ink underline decoration-line-2 underline-offset-4 lg:no-underline lg:hover:underline">
            Intentar de nuevo
          </button>
        </p>
      ) : estado.tipo === 'vacio' ? (
        <p role="status" className="py-6 text-center text-[0.9375rem] text-muted-ink">
          No encontramos a nadie con «{estado.q}».
        </p>
      ) : (
        <Lista alumnas={estado.alumnas} alElegir={alElegir} />
      )}
      {pie}
    </div>
  );
}

function Lista({ alumnas, alElegir }: { alumnas: (AlumnaElegida & { email?: string | null })[]; alElegir: (a: AlumnaElegida) => void }) {
  return (
    <ul className="flex flex-col gap-2">
      {alumnas.map((a) => (
        <li key={a.id}>
          <button
            type="button"
            onClick={() => alElegir(a)}
            className="group flex min-h-16 w-full items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 text-left shadow-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-250 motion-safe:active:scale-[.98] lg:hover:-translate-y-0.5"
          >
            <Avatar name={a.name} className="size-10 text-[0.9375rem]" />
            <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
              <b className="text-[1.0625rem] font-medium">
                {a.name} {a.lastName}
              </b>
              {a.email ? <span className="truncate text-[0.875rem] text-muted-ink">{a.email}</span> : null}
            </span>
            <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink motion-safe:transition-[translate,color] motion-safe:duration-250 lg:group-hover:translate-x-1 lg:group-hover:text-ink" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** La hoja alta de buscar (casi toda la pantalla en celular: el teclado no tapa la lista). */
export function BuscarAlumna({ open, onOpenChange, titulo, alElegir, pie, etiqueta }: { open: boolean; onOpenChange: (open: boolean) => void; titulo: string } & PasoProps) {
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<Search />} titulo={titulo} alta botones={null}>
      <BuscarAlumnaPaso alElegir={alElegir} pie={pie} etiqueta={etiqueta} />
    </HojaD33>
  );
}
```

Valores (del CSS; confirmar en el CSS):

| Pieza | Valor | De dónde |
|---|---|---|
| Hoja alta | 94 % en celular; en computadora el cuadro de 500 sin alto mínimo | `p1-linea.css:20-21` |
| Campo | 52 de alto, radio 16, blanco con línea `--ln2`, 16 px; etiqueta 13/500 a 6; con lupa: 46 a la izquierda, lupa de 16 a 16 | `libre-c.css:111-115`; `p1-linea.css:61-63` |
| «Hace poco» | 12/600, .2em, mayúsculas, secundario; −8 abajo | `libre-d.css:4`; `p1-linea.css:18` |
| Renglón de alumna | 64 de alto, relleno 10 14, radio 22, blanco con sombra, 12 entre piezas; nombre 17/500; abajo 14 secundario cortado; flecha secundaria; en computadora, al pasar el ratón la tarjeta sube 2 y su flecha avanza (no la arena de `p1-linea.css:73`: la arena es solo para lo elegido, spec 3, D-46/D-47) | `p1-linea.css:65-72`; `p5-v2.css:23-27` |
| Inicial | 40, arena, 15/600 | `libre-c.css:6` |

Movimiento: la hoja sube una vez; al apretar un renglón se hunde un poco (.98); en computadora, al pasar el ratón la tarjeta sube y su flecha avanza; la lista no se anima al escribir (cambia con cada letra).

- [ ] **Paso 6: Olvidarlas al cerrar sesión.** Leer `W\src\lib\hooks\use-sign-out.ts` (en `reservas-2` hoy: `signOut()` llama `authClient.signOut()` y, sin error, `router.replace('/entrar')`). Sumar `import { olvidarUltimas } from '@/lib/panel/ultimas-alumnas';` y, en `signOut`, justo después de comprobar que no hubo `error` y antes de `router.replace('/entrar')`, `olvidarUltimas();` (solo si la sesión sí se cerró). **No espera a la 5.13 de la 3d**, que también toca este archivo: si al traer `reservas-2` ya lo cambió, se resuelve el choque al unir, conservando lo de la 3d y sumando solo el import y esa línea. Solo lo usa el panel (`account-actions.tsx`, `more-sheet.tsx`, `side-nav.tsx`): no cambia nada que vea la alumna.

- [ ] **Paso 7: Correr.** `P test tests/ultimas-alumnas.test.ts tests/buscar-alumna.test.tsx` → PASAN (6 y 6). `P exec tsc --noEmit -p .`, `P lint`.

- [ ] **Paso 8: Su página del muestrario y sus capturas.** `src/app/panel/muestrario/buscar/page.tsx`: `await puertaDelMuestrario();` y `<MuestraBuscar abierta={(await searchParams).abierta === '1'} />`. `muestra.tsx` (cliente): el título «Buscar una alumna», un botón «Buscar una alumna» que la abre y `<BuscarAlumna open={abierta} onOpenChange={setAbierta} titulo="Buscar una alumna" etiqueta="¿Para quién?" alElegir={() => setAbierta(false)} />`. `tests/e2e/capturas-piezas-buscar.spec.ts`: `buscar` (`?abierta=1`, el campo), `buscar-vacio` (escribir `zzzzqq`, «No encontramos…»), `buscar-lista` (escribir `an`, el primer renglón) y `buscar-hace-poco` (elegir el primero, volver a abrir: «Hace poco»).

- [ ] **Paso 9: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `reservar-cel,p.reservar.paso=buscar#buscar-390` y `reservar-pc,p.reservar.paso=buscar#buscar-1280`. Mirar: la hoja alta (94 % en celular), el campo con su lupa, «Hace poco», los renglones de alumna, la inicial, el vacío; a 390 con el teclado abierto la lista no queda tapada. Texto de apoyo: ninguno. Efectos: la hoja sube una vez; el renglón se hunde al apretar; en computadora sube y su flecha avanza al pasar el ratón.

- [ ] **Paso 10: Commit.** `git -C W add src/lib/panel/ultimas-alumnas.ts src/components/panel/buscar-alumna.tsx src/lib/hooks/use-sign-out.ts src/app/panel/muestrario/buscar tests/ultimas-alumnas.test.ts tests/buscar-alumna.test.tsx tests/e2e/capturas-piezas-buscar.spec.ts` · `git -C W commit -m "Panel: buscar una alumna en una hoja alta, con las últimas abiertas en este aparato (se olvidan al cerrar sesión) y la espera de 250 ms"`, con las diferencias del paso 9. Revisión en agente aparte (Opus, high), con las capturas junto al dibujo.

---

### Tarea A5: La hija abierta dentro de una pantalla del menú

Spec: 4 («Dónde estás», «Con columna derecha»; la ✕ y regresar deslizando, D-56 y decisión 21). Dibujo: bloque 3 (p17, p18) para «dónde estás»; bloque 5 (`ficha`, `avisos` en celular) para la ✕ sin campana. De la 3d: 3.4 (`Miga`, `migasDe`, `Breadcrumbs`, `useRegresar`), 3.5 y 3.6 (`top-bars.tsx`, `shell.tsx`), 4.8 (`pedirSalir`). **No espera a la 5.13 ni a la 5.17 de la 3d**, aunque tocan los mismos archivos (`shell.tsx`; la 5.17 también `use-regresar.ts`): lo de esta tarea es lo mínimo (un proveedor y una lectura del contexto en cada archivo, paso 4). Si al traer `reservas-2` la 3d ya cambió `shell.tsx`, `top-bars.tsx`, `breadcrumbs.tsx` o `use-regresar.ts`, se resuelve el choque al unir: se conserva lo de la 3d y se suma solo lo de A5 (el paso 4 es la receta), y luego `P test tests/hija-abierta.test.tsx` (y `tests/e2e/piezas.spec.ts`, si A9 ya está). Depende de: nada de este plan.

**Files:**
- Create: `src/components/shell/hija-abierta.tsx`
- Modify (lo mínimo): `src/components/shell/shell.tsx`, `src/components/shell/top-bars.tsx`, `src/components/shell/breadcrumbs.tsx`, `src/components/shell/use-regresar.ts`
- Create (su página del muestrario): `src/app/panel/muestrario/hija/page.tsx` y `muestra.tsx`
- Test: `tests/hija-abierta.test.tsx`, `tests/e2e/capturas-piezas-hija.spec.ts`

**Cómo funciona.** Clases (la clase junto al día) y Alumnas (la ficha junto a la lista) abren una hija **dentro de su pantalla del menú**: la dirección no cambia de ruta, solo suma un parámetro (`&clase=`). La pantalla lo avisa con `useHijaAbierta({ migas, alCerrar })` mientras la hija está abierta, y con `null` (o al desmontarse) cuando se cierra. El armazón lo lee con `useHijaEnPantalla()`:

1. `HijaAbiertaProvider` lo monta `Shell` (por fuera de `ShellFrame`, para que el marco también lo lea), como `CrumbsProvider`.
2. **Computadora:** `Breadcrumbs` pinta las migas de la hija en lugar de las de la ruta (en una pantalla del menú, `migasDe` da `[]`), arriba del título, que no cambia («Clases»). Tocar el primer paso llama `alCerrar` (sin dejar de ser una liga: con Ctrl o el botón de en medio abre otra pestaña).
3. **Celular:** `PhoneHeader` trata la pantalla como secundaria: «LÜMA» sin liga y la ✕ en lugar de la campana. La ✕ y el gesto de regresar deslizando llaman `useRegresar()`, que con una hija abierta llama `alCerrar` (si hay cambios sin guardar, primero pregunta con `pedirSalir`, como la ✕ de siempre).
4. **El botón Atrás del navegador:** la hija vive en la dirección. Si la pantalla la abre con `router.push(…&clase=…)`, Atrás quita el parámetro y la pantalla, al leer la dirección, la cierra (y llama `useHijaAbierta(null)`). Por eso `alCerrar` de Clases (B2: `cerrarClase` en `clases-vista.tsx`, que B5 recibe en `VistaClaseProps`; las clases se abren con `abrirClase` del contexto) hace `router.back()` si la abrió ella misma, o `router.replace(<el día sin &clase>)` si se llegó directo con la clase en la dirección (un aviso, el Inicio): así la ✕, el gesto, el primer paso y Atrás dejan lo mismo, el día. Ejemplo para B5:

```tsx
const abiertaAqui = useRef(false); // true al abrirla con router.push desde el día
useHijaAbierta(
  clase ? { migas: [{ etiqueta: 'Clases', href: hrefClases({ dia }) }, { etiqueta: nombreDeClase(clase) }], alCerrar: () => (abiertaAqui.current ? router.back() : router.replace(hrefClases({ dia }), { scroll: false })) } : null,
);
```

Las migas se comparan por su texto (`claveDeMigas`): pasar un arreglo nuevo en cada pintado no vuelve a avisar.

- [ ] **Paso 1: La prueba que falla.** `tests/hija-abierta.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ ruta: '/panel/clases' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.ruta, useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

import { Breadcrumbs } from '@/components/shell/breadcrumbs';
import { HijaAbiertaProvider, alTocarMiga, claveDeMigas, esPantallaHija, migasEnPantalla, useHijaEnPantalla } from '@/components/shell/hija-abierta';
import { PhoneHeader } from '@/components/shell/top-bars';

const migas = [{ etiqueta: 'Clases', href: '/panel/clases?dia=2026-12-09' }, { etiqueta: 'Martes 8 AM' }];

function Sonda() {
  return <p>{useHijaEnPantalla() ? 'con hija' : 'sin hija'}</p>;
}

describe('la hija abierta dentro de una pantalla del menú', () => {
  it('sin hija, las migas de la ruta; con hija, las suyas', () => {
    const deRuta = [{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Paquetes' }];
    expect(migasEnPantalla(deRuta, null)).toBe(deRuta);
    expect(migasEnPantalla([], { migas, alCerrar: () => {} })).toBe(migas);
  });

  it('en celular, una pantalla del menú con hija se porta como secundaria (la ✕ sin campana)', () => {
    expect(esPantallaHija(true, null)).toBe(false);
    expect(esPantallaHija(true, { migas, alCerrar: () => {} })).toBe(true);
    expect(esPantallaHija(false, null)).toBe(true);
  });

  it('el mismo texto da la misma clave aunque el arreglo sea otro', () => {
    expect(claveDeMigas(migas)).toBe(claveDeMigas(migas.map((m) => ({ ...m }))));
    expect(claveDeMigas(migas)).not.toBe(claveDeMigas([migas[0], { etiqueta: 'Martes 7 PM' }]));
  });

  it('tocar el primer paso cierra la hija; con Ctrl o en otro paso, la liga sigue siendo liga', () => {
    const alCerrar = vi.fn();
    const hija = { migas, alCerrar };
    const ev = (extra: Partial<{ button: number; ctrlKey: boolean }> = {}) => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, preventDefault: vi.fn(), ...extra });
    const simple = ev();
    alTocarMiga(hija, 0)!(simple as never);
    expect(simple.preventDefault).toHaveBeenCalled();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    const conCtrl = ev({ ctrlKey: true });
    alTocarMiga(hija, 0)!(conCtrl as never);
    expect(conCtrl.preventDefault).not.toHaveBeenCalled();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    expect(alTocarMiga(hija, 1)).toBeUndefined();
    expect(alTocarMiga(null, 0)).toBeUndefined();
  });

  it('fuera del armazón no hay hija; dentro, la que tenga', () => {
    expect(renderToStaticMarkup(<Sonda />)).toContain('sin hija');
    expect(renderToStaticMarkup(<HijaAbiertaProvider inicial={{ migas, alCerrar: () => {} }}><Sonda /></HijaAbiertaProvider>)).toContain('con hija');
  });

  it('«dónde estás» en Clases con una clase abierta: «Clases › Martes 8 AM», el primero liga al día', () => {
    const html = renderToStaticMarkup(
      <HijaAbiertaProvider inicial={{ migas, alCerrar: () => {} }}>
        <Breadcrumbs />
      </HijaAbiertaProvider>,
    );
    expect(html).toContain('aria-label="Dónde estás"');
    expect(html).toMatch(/<a [^>]*href="\/panel\/clases\?dia=2026-12-09"[^>]*>Clases<\/a>/);
    expect(html).toMatch(/aria-current="page"[^>]*>Martes 8 AM</);
  });

  it('en Clases sin clase abierta no hay «dónde estás» (pantalla del menú, D-55)', () => {
    expect(renderToStaticMarkup(<HijaAbiertaProvider><Breadcrumbs /></HijaAbiertaProvider>)).not.toContain('Dónde estás');
  });

  it('la cabecera de celular en una pantalla del menú: sin hija, la campana; con hija, la ✕ (lo que usará Clases)', () => {
    nav.ruta = '/panel/alumnas'; // del menú (`esDelMenu` da true; si no, otra que sí)
    const ESA = 'aria-label="Cerrar y regresar a la pantalla anterior"';
    expect(renderToStaticMarkup(<HijaAbiertaProvider><PhoneHeader unreadCount={0} /></HijaAbiertaProvider>)).not.toContain(ESA);
    expect(renderToStaticMarkup(<HijaAbiertaProvider inicial={{ migas, alCerrar: () => {} }}><PhoneHeader unreadCount={0} /></HijaAbiertaProvider>)).toContain(ESA);
    nav.ruta = '/panel/clases';
  });
});
```

(Si `Breadcrumbs` o `PhoneHeader` necesitan otro contexto del armazón al unirse la 3d, envolverlos aquí con lo mínimo que pidan; el `next/navigation` de mentira ya da la ruta. La ✕ en el navegador, en una pantalla del muestrario, saldría con o sin hija (no es del menú): por eso la del menú se prueba aquí.)

- [ ] **Paso 2: Correrla.** `P test tests/hija-abierta.test.tsx` → FALLA con `Failed to resolve import "@/components/shell/hija-abierta"`.

- [ ] **Paso 3: La pieza.** `src/components/shell/hija-abierta.tsx`:

```tsx
'use client';

import { createContext, use, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { Miga } from '@/lib/panel/donde-estas';

/*
 * Una pantalla del menú que abre una hija dentro de sí (la clase junto al día, la ficha junto a la lista; spec 4,
 * «Con columna derecha») se lo dice al armazón. Computadora: «dónde estás» con sus migas, y tocar el primer paso la
 * cierra. Celular: la cabecera de secundaria (la ✕ sin campana) y la ✕ y el gesto la cierran. La hija vive en la
 * dirección: el botón Atrás del navegador la quita y la pantalla deja de avisar.
 */

export type HijaAbierta = { migas: Miga[]; alCerrar: () => void };
type Valor = { hija: HijaAbierta | null; poner: (h: HijaAbierta | null) => void };
const Ctx = createContext<Valor | null>(null);

/** Lo monta `Shell`. `inicial` solo lo usan las pruebas. */
export function HijaAbiertaProvider({ children, inicial = null }: { children: ReactNode; inicial?: HijaAbierta | null }) {
  const [hija, poner] = useState<HijaAbierta | null>(inicial);
  const valor = useMemo(() => ({ hija, poner }), [hija]);
  return <Ctx value={valor}>{children}</Ctx>;
}

export const claveDeMigas = (migas: Miga[]) => JSON.stringify(migas.map((m) => (m.href ? { etiqueta: m.etiqueta, href: m.href } : { etiqueta: m.etiqueta })));

/** La pantalla dice qué hija tiene abierta (`null`: ninguna). Al desmontarse, la quita. */
export function useHijaAbierta(hija: HijaAbierta | null): void {
  const poner = use(Ctx)?.poner;
  const cerrar = useRef(hija?.alCerrar);
  useLayoutEffect(() => {
    cerrar.current = hija?.alCerrar;
  });
  const clave = hija ? claveDeMigas(hija.migas) : null;
  useLayoutEffect(() => {
    if (!poner || clave === null) return;
    poner({ migas: JSON.parse(clave) as Miga[], alCerrar: () => cerrar.current?.() });
    return () => poner(null);
  }, [poner, clave]);
}

/** Lo lee el armazón: `breadcrumbs.tsx`, `top-bars.tsx`, `use-regresar.ts` y `shell.tsx`. */
export function useHijaEnPantalla(): HijaAbierta | null {
  return use(Ctx)?.hija ?? null;
}

export function migasEnPantalla(deLaRuta: Miga[], hija: HijaAbierta | null): Miga[] {
  return hija && hija.migas.length > 0 ? hija.migas : deLaRuta;
}

/** En celular: ¿cabecera de secundaria (la ✕) y gesto de regresar? */
export function esPantallaHija(delMenu: boolean, hija: HijaAbierta | null): boolean {
  return !delMenu || hija !== null;
}

/** El primer paso de «dónde estás» cierra la hija; con una tecla de más o el botón de en medio, sigue siendo liga. */
export function alTocarMiga(hija: HijaAbierta | null, i: number) {
  if (!hija || i !== 0) return undefined;
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    hija.alCerrar();
  };
}
```

- [ ] **Paso 4: El armazón, lo mínimo.** Sobre lo que haya dejado la 3d (leer antes cada archivo en `W`):
  - `shell.tsx`: import `import { HijaAbiertaProvider, esPantallaHija, useHijaEnPantalla } from './hija-abierta';`. En `Shell` (la que exporta), envolver `<ShellFrame {...props} />` con `<HijaAbiertaProvider>…</HijaAbiertaProvider>` (dentro de los proveedores que ya haya). En `ShellFrame`, junto a `const regresar = useRegresar();`: `const hijaAbierta = useHijaEnPantalla();`, y el gesto pasa a `useRegresarDeslizando(regresar, { activo: useDesktop() === false && esPantallaHija(esDelMenu(pathname), hijaAbierta) });`.
  - `top-bars.tsx`, en `PhoneHeader`: `const hija = !esDelMenu(usePathname());` pasa a `const hija = esPantallaHija(esDelMenu(usePathname()), useHijaEnPantalla());` (import de `./hija-abierta`). El botón de la ✕ ya llama `regresar`.
  - `breadcrumbs.tsx`, en `Breadcrumbs`: `const migas = migasDe(…);` pasa a `const hija = useHijaEnPantalla(); const migas = migasEnPantalla(migasDe(…), hija);` (el `migasDe(…)` con los mismos argumentos de hoy); el `map` pasa a `migas.map((m, i) =>` y el `<Link` de los pasos con `href` suma `onClick={alTocarMiga(hija, i)}`.
  - `use-regresar.ts`, en `useRegresar`: `const hija = useHijaEnPantalla();` arriba, y dentro del `useCallback`, después de la rama de la barra de guardar si aún existe y antes de `const salir`:

```ts
    if (hija) {
      // Una hija dentro de una pantalla del menú (la clase junto al día): la ✕ y el gesto la cierran, sin salir de la pantalla.
      if (!pedirSalir(hija.alCerrar)) hija.alCerrar();
      return;
    }
```

    y `hija` entra en las dependencias. Si `pedirSalir` aún no existe (4.8 sin unir), solo `hija.alCerrar(); return;` y avisar.

- [ ] **Paso 5: Correr.** `P test tests/hija-abierta.test.tsx` → PASA (8). `P test` completo (cambian archivos del armazón: las pruebas de la 3d de `nav`, `donde-estas`, `regresar` y `guardar` siguen en verde), `P exec tsc --noEmit -p .`, `P lint`. La prueba de navegador (la ✕ a 390, el primer paso a 1280) va en A9, con las demás.

- [ ] **Paso 6: Su página del muestrario y sus capturas** (con A1 ya traída). `src/app/panel/muestrario/hija/page.tsx`: `await puertaDelMuestrario();` y `<MuestraHija abierta={(await searchParams).abierta === '1'} />`. `muestra.tsx` (cliente): el título «La hija abierta», un botón «Abrir la hija» / «Cerrar la hija», y mientras está abierta `<p>La hija está abierta.</p>` y `useHijaAbierta(abierta ? { migas: [{ etiqueta: 'Muestrario', href: '/panel/muestrario/hija' }, { etiqueta: 'Pieza abierta' }], alCerrar: () => setAbierta(false) } : null)`. `tests/e2e/capturas-piezas-hija.spec.ts`: `hija` (`?abierta=1`; espera la ✕ a 390 o «dónde estás» en computadora).

- [ ] **Paso 7: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `clase-cel#clase-390` (la cabecera de una hija: «LÜMA» y la ✕, sin campana) y `clases-pc#clases-1280` con una clase abierta (o la p17 del bloque 3: «dónde estás» arriba del título). Mirar: las migas arriba del título, que no cambia; la ✕ en el lugar de la campana. Texto de apoyo: ninguno. Efectos: los del armazón (la 3d); el gesto de regresar cierra la hija a 390. **`P red panel` importa más aquí** (toca el armazón): debe dar 0 cambios; si cambia algo, parar y buscar.

- [ ] **Paso 8: Commit.** `git -C W add src/components/shell/hija-abierta.tsx src/components/shell/shell.tsx src/components/shell/top-bars.tsx src/components/shell/breadcrumbs.tsx src/components/shell/use-regresar.ts src/app/panel/muestrario/hija tests/hija-abierta.test.tsx tests/e2e/capturas-piezas-hija.spec.ts` · `git -C W commit -m "Panel: la hija abierta dentro de una pantalla del menú (dónde estás en computadora, la ✕ y el gesto la cierran en celular)"`, con las diferencias del paso 7. Revisión en agente aparte (Opus, high), que mira además que las pantallas de hoy no cambian (`P red panel`: 0 cambios).

---

### Tarea A6: El registro de las entradas de Alumnas

Spec: 6.1 («Su ficha», «Cambiarla», «Vender paquete», «Es una alumna nueva»; los enciende el plan de Alumnas) y 6.2 («Sin clases: vender sin salir de reservar»). De la 3d: —. Depende de: A4, solo el tipo `AlumnaElegida` (si va en la misma tanda que A4, su `tsc` se corre después de unir A4). Sin dibujo propio: no lleva página del muestrario ni comprobación visual (sus entradas se ven en A7, A8 y A9).

**Files:**
- Create: `src/lib/panel/entradas-alumnas.ts`
- Test: `tests/entradas-alumnas.test.ts`

Cada lugar es `null` aquí; el plan de Alumnas **solo cambia esta línea** por su componente o su función, sin tocar Clases. Un lugar vacío no pinta su botón: lo prueban A7 («Su ficha», «Cambiarla») y A8 («Venderle un paquete», «Es una alumna nueva»).

Hay dos clases de entrada. **Contenido** (`Cambiarla`, `VenderYReservar`, `AlumnaNueva`): se pinta **dentro** de la hoja que ya está abierta (la de la alumna o la de reservar), cambia el título con `CambiaEncabezado`, pone su cuerpo con `CuerpoHojaD33` y sus botones (con «Regresar» = `volver`); al terminar avisa «Listo» y llama `cerrar`. **Hoja propia** (`LlegoSinReserva`): la abre Clases desde una clase de hoy que no ha terminado, con el mismo botón «Reservar por una alumna» (B5, cambio aceptado 25), con `open`. Las de vender usan `recibirAlumnaAction` (`src/app/panel/alumnas/actions.ts:101`) con lo que pide su zod (`recibirSchema`, `:33-43`): `{ classId: string; reformerId?: string | null; alumna: { tipo: 'existe'; studentId: string } | { tipo: 'nueva'; datos: DatosAlumna }; paquete?: PaqueteAVender; llegada: boolean }`. El zod pasa `alumna` a la forma de `Recibir` (`src/lib/equipo/llegada.ts:18`: `{ studentId } | { nueva }`, sin `tipo`) antes de llamar a `recibirAlumna`, y un `reformerId` vacío o `null` llega como `undefined`. `VenderYReservar` manda `{ classId: clase.id, reformerId: reformerId ?? undefined, alumna: { tipo: 'existe', studentId: alumna.id }, paquete, llegada: false }`; `LlegoSinReserva`, lo mismo con `llegada: true` solo si la clase ya empezó o su reserva ya cerró, y si no, `llegada: false` (reserva normal, con aviso a la alumna); lo decide la tarea 13 del plan de Alumnas (y `alumna: { tipo: 'nueva', datos }` si es nueva). (Corregido el 2026-12-09, cambio aceptado 25: antes decía que iba sin `tipo`; y cambio aceptado 26: antes decía `llegada: true` siempre.) El servidor pide `reservas.alumnas`, `alumnas.alta` si es nueva y `paquetes.vender` (o `paquetes.cortesia`) si lleva paquete (`recibirAlumna`, `llegada.ts:36-38`). **Un solo `CambiaEncabezado` montado a la vez:** una entrada de contenido que usa `PasosReservar` (que pone el suyo) no pone otro.

- [ ] **Paso 1: La prueba que falla.** `tests/entradas-alumnas.test.ts`:

```ts
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ComponentType } from 'react';
import { ENTRADAS_ALUMNAS, type CambiarlaProps, type EntradasDeAlumnas, type LlegoSinReservaProps, type VenderYReservarProps } from '@/lib/panel/entradas-alumnas';

describe('las entradas de Alumnas', () => {
  it('este plan las deja todas vacías', () => {
    expect(ENTRADAS_ALUMNAS).toEqual({ suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null });
  });
  it('sus props: el contenido vuelve y cierra; «Llegó sin reserva» es hoja propia', () => {
    expectTypeOf<EntradasDeAlumnas['suFicha']>().toEqualTypeOf<((alumnaId: string) => string) | null>();
    expectTypeOf<EntradasDeAlumnas['Cambiarla']>().toEqualTypeOf<ComponentType<CambiarlaProps> | null>();
    expectTypeOf<VenderYReservarProps>().toHaveProperty('volver');
    expectTypeOf<VenderYReservarProps['reformerId']>().toEqualTypeOf<string | null>();
    expectTypeOf<LlegoSinReservaProps>().toHaveProperty('open');
  });
});
```

- [ ] **Paso 2: Correrla.** `P test tests/entradas-alumnas.test.ts` → FALLA con `Failed to resolve import "@/lib/panel/entradas-alumnas"`.

- [ ] **Paso 3: El registro.** `src/lib/panel/entradas-alumnas.ts`:

```ts
import type { ComponentType } from 'react';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { AlumnaElegida } from '@/lib/panel/ultimas-alumnas';

/*
 * Los lugares de Clases donde Alumnas pone sus botones (spec 6.1). Este plan los deja en null; el plan de Alumnas
 * cambia solo estas líneas. Un lugar vacío no pinta su botón.
 *
 * Contenido (`Cambiarla`, `VenderYReservar`, `AlumnaNueva`): va dentro de la hoja abierta (cambia su título con
 * `CambiaEncabezado`, pone su cuerpo con `CuerpoHojaD33`); «Regresar» llama `volver`; al terminar avisa «Listo» y llama
 * `cerrar`. Hoja propia (`LlegoSinReserva`): la abre Clases desde una clase de hoy.
 * Vender y reservar: `recibirAlumnaAction` (app/panel/alumnas/actions.ts) con lo que pide su zod (`recibirSchema`):
 * `alumna: { tipo: 'existe', studentId } | { tipo: 'nueva', datos }` (el zod la pasa a la forma de `Recibir`,
 * lib/equipo/llegada.ts); `llegada: false` aquí; en «Llegó sin reserva», `llegada: true` solo si la clase ya empezó o
 * su reserva ya cerró, y si no, `llegada: false` (reserva normal, con aviso a la alumna; lo decide la tarea 13 de Alumnas).
 */

/** «Cambiarla» desde la hoja de la alumna (bloque 1, p5 y p6): moverla a otra clase u otro lugar. */
export type CambiarlaProps = { clase: ClaseEquipo; reserva: ReservaEquipo; alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void };
/** «Venderle un paquete» dentro de reservar (bloque 6, `vender6`): paquete, lugar y cómo paga; `reformerId` el que ya eligió, si eligió. */
export type VenderYReservarProps = { alumna: AlumnaElegida; clase: ClaseEquipo; reformerId: string | null; volver: () => void; cerrar: () => void };
/** «Es una alumna nueva» dentro de reservar: el alta (sección 7); al crearla, reservar sigue con ella elegida. */
export type AlumnaNuevaProps = { volver: () => void; alCrear: (a: AlumnaElegida) => void };
/** «Llegó sin reserva» desde una clase de hoy (bloque 2, p9): su propia hoja. */
export type LlegoSinReservaProps = { open: boolean; onOpenChange: (open: boolean) => void; clase: ClaseEquipo; alTerminar?: () => void };

export type EntradasDeAlumnas = {
  /** A dónde lleva «Su ficha». */
  suFicha: ((alumnaId: string) => string) | null;
  Cambiarla: ComponentType<CambiarlaProps> | null;
  VenderYReservar: ComponentType<VenderYReservarProps> | null;
  AlumnaNueva: ComponentType<AlumnaNuevaProps> | null;
  LlegoSinReserva: ComponentType<LlegoSinReservaProps> | null;
};

export const ENTRADAS_ALUMNAS: EntradasDeAlumnas = {
  suFicha: null,
  Cambiarla: null,
  VenderYReservar: null,
  AlumnaNueva: null,
  LlegoSinReserva: null,
};
```

- [ ] **Paso 4: Correr.** `P test tests/entradas-alumnas.test.ts` → PASA (2). `P exec tsc --noEmit -p .`, `P lint`.

- [ ] **Paso 5: Commit.** `git -C W add src/lib/panel/entradas-alumnas.ts tests/entradas-alumnas.test.ts` · `git -C W commit -m "Panel: el registro de las entradas de Alumnas en Clases, todas vacías y con sus props"`. Revisión en agente aparte (Opus, high).

---

### Tarea A7: La alumna desde la clase

Spec: 6.1 («La alumna desde la clase») y 6.2 («La alumna desde la clase y cancelar su reserva», «Qué muestra», y que a una alumna marcada «Llegó» no se le ofrece cancelar). Dibujo: bloque 1, `hojaAlumna`, `detalle`, `accAl` (`p1-linea.js:79-90`), `alumna-cel` (p5) y `alumna-pc` (p6); valores en `p1-linea.css:142-165`. De la 3d: 4.4 (`Button`), 4.6 (`Avatar`). Servidor: `alumnaDeLaClaseAction` (2b, `src/app/panel/clases/actions.ts:89`), `AlumnaDeLaClase` (`src/lib/equipo/alumna-clase.ts:23`). Depende de: A1, A6.

**Files:**
- Create: `src/components/panel/hoja-alumna-clase.tsx` (`HojaAlumnaClase`, `CuerpoAlumnaClase`, `DetalleAlumnaClase`, `TelefonoConLigas`, `accionesDeAlumna`, `CtxCancelar`)
- Create: `src/lib/panel/telefono.ts` (puro: `ligasDeTelefono`)
- Create (su página del muestrario): `src/app/panel/muestrario/alumna/page.tsx` y `muestra.tsx`
- Test: `tests/hoja-alumna-clase.test.tsx`, `tests/e2e/capturas-piezas-alumna.spec.ts`

En celular es una hoja (p5). En computadora el dibujo la abre **en la columna de la clase**, en un cuadro blanco con todo lo suyo adentro (`p1-linea.css:162-165`; spec: «computadora p6, cuadro en la columna de la clase»): para eso se exporta `DetalleAlumnaClase` (el paquete, la salud, el teléfono y los círculos), que B8 pone en la columna. Lo que se toca abre un paso **dentro de la misma hoja**: «Cancelar reserva» pinta lo que dé `cancelar(ctx)` (B8) y «Cambiarla» la entrada de Alumnas (A6); los dos cambian el título con `CambiaEncabezado`.

- [ ] **Paso 1: La prueba que falla.** `tests/hoja-alumna-clase.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ alumnaDeLaClaseAction: vi.fn() }));

import { CuerpoAlumnaClase, accionesDeAlumna } from '@/components/panel/hoja-alumna-clase';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import { ligasDeTelefono } from '@/lib/panel/telefono';

const datos: AlumnaDeLaClase = {
  reserva: { id: 'b1', status: 'reservada', reformer: { number: 3, label: '' } },
  alumna: { id: 's1', name: 'Ivonne', lastName: 'Cruz', image: null },
  telefono: '+52 998 214 5530',
  paquete: { name: 'Paquete de 8 clases', classes: 8, quedan: 6, expiresOn: '2026-12-20', vencido: false },
  salud: { lesion: 'Cuida la rodilla izquierda.', embarazo: false, emergencia: null },
  notaAlumna: null,
  puede: { cancelar: 'a_tiempo', regresar: false, ficha: true },
};
const vacias: EntradasDeAlumnas = { suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null };
const llenas: EntradasDeAlumnas = { ...vacias, suFicha: (id) => `/panel/alumnas/${id}`, Cambiarla: () => null };
const nada = () => {};
const cuerpo = (over: Partial<Parameters<typeof CuerpoAlumnaClase>[0]> = {}) =>
  renderToStaticMarkup(<CuerpoAlumnaClase lectura={{ tipo: 'lista', datos }} pila="Ivonne" acciones={[]} entradas={vacias} alTocar={nada} alReintentar={nada} {...over} />);

describe('la alumna desde la clase', () => {
  it('cargando: con forma; error: el texto e «Intentar de nuevo»', () => {
    expect(cuerpo({ lectura: { tipo: 'cargando' } })).toContain('role="status"');
    const html = cuerpo({ lectura: { tipo: 'error', mensaje: 'No encontramos esa reserva.' } });
    expect(html).toMatch(/role="alert"[\s\S]*No encontramos esa reserva\./);
    expect(html).toContain('Intentar de nuevo');
  });

  it('su paquete dibujado: cuántas le quedan, cuándo vence y la barra', () => {
    const html = cuerpo();
    expect(html).toContain('Le quedan 6 de 8 clases');
    expect(html).toContain('Vence el 20 dic');
    expect(html).toContain('width:75%');
  });

  it('Ilimitado: su nombre, sin barra; vencido: «Venció»', () => {
    const html = cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, paquete: { name: 'Ilimitado mensual', classes: null, quedan: null, expiresOn: '2026-12-01', vencido: true } } } });
    expect(html).toContain('Ilimitado mensual');
    expect(html).toContain('Venció el 1 dic');
    expect(html).not.toContain('width:');
  });

  it('la salud solo si llega', () => {
    expect(cuerpo()).toContain('Algo que cuidar.');
    expect(cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, salud: null } } })).not.toContain('Algo que cuidar.');
  });

  it('el teléfono con llamar y WhatsApp; la coach no lo ve (llega null)', () => {
    const html = cuerpo();
    expect(html).toContain('href="tel:+529982145530"');
    expect(html).toContain('href="https://wa.me/529982145530"');
    expect(html).toContain('aria-label="Llamarle a Ivonne"');
    expect(html).toContain('aria-label="Escribirle a Ivonne por WhatsApp"');
    expect(cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, telefono: null } } })).not.toContain('Llamarle');
  });

  it('los círculos que tocan: «Su ficha» liga a la ficha; «Cancelar reserva» en rojo', () => {
    const html = cuerpo({ acciones: ['cambiar', 'ficha', 'cancelar'], entradas: llenas });
    expect(html).toMatch(/Cambiarla[\s\S]*Su ficha[\s\S]*Cancelar reserva/);
    expect(html).toContain('href="/panel/alumnas/s1"');
    expect(html).toMatch(/text-irreversible[\s\S]*Cancelar reserva/);
  });
});

describe('qué se le puede hacer', () => {
  const base = { datos, attendance: null, hayCancelar: true, puedeCambiar: true } as const;
  it('con las entradas vacías no sale «Su ficha» ni «Cambiarla»', () => {
    expect(accionesDeAlumna({ ...base, entradas: vacias })).toEqual(['cancelar']);
  });
  it('con las entradas puestas, las tres en su orden', () => {
    expect(accionesDeAlumna({ ...base, entradas: llenas })).toEqual(['cambiar', 'ficha', 'cancelar']);
  });
  it('marcada «Llegó»: ni cancelar ni cambiarla', () => {
    expect(accionesDeAlumna({ ...base, attendance: 'llego', entradas: llenas })).toEqual(['ficha']);
  });
  it('sin el paso de cancelar, o si el servidor dice que no, no hay «Cancelar reserva»', () => {
    expect(accionesDeAlumna({ ...base, hayCancelar: false, entradas: vacias })).toEqual([]);
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, cancelar: null } }, entradas: vacias })).toEqual([]);
  });
  it('sin ver alumnas, sin «Su ficha» aunque exista', () => {
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, ficha: false } }, entradas: llenas })).toEqual(['cambiar', 'cancelar']);
  });
  it('«Cambiarla» solo a tiempo: ya tarde, o si el servidor dice que no se cancela, no sale (cambio aceptado 26)', () => {
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, cancelar: 'tarde' } }, entradas: llenas })).toEqual(['ficha', 'cancelar']);
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, cancelar: null } }, entradas: llenas })).toEqual(['ficha']);
  });
});

describe('las ligas del teléfono', () => {
  it('con lada, sin lada, sin teléfono y uno que no parece teléfono', () => {
    expect(ligasDeTelefono('+52 998 214 5530')).toEqual({ llamar: 'tel:+529982145530', whatsapp: 'https://wa.me/529982145530' });
    expect(ligasDeTelefono('998 214 5530')).toEqual({ llamar: 'tel:9982145530', whatsapp: 'https://wa.me/529982145530' });
    expect(ligasDeTelefono(null)).toBeNull();
    expect(ligasDeTelefono('12')).toBeNull();
  });
});
```

- [ ] **Paso 2: Correrla.** `P test tests/hoja-alumna-clase.test.tsx` → FALLA con `Failed to resolve import "@/components/panel/hoja-alumna-clase"`.

- [ ] **Paso 3: El teléfono.** `src/lib/panel/telefono.ts`:

```ts
/**
 * Llamar y escribir por WhatsApp (spec 6.2, la alumna desde la clase). El teléfono se guarda como se lee
 * («+52 998 214 5530»); con 10 dígitos se le pone la lada de México para WhatsApp. Puro: lo usa el navegador.
 */
export function ligasDeTelefono(tel: string | null): { llamar: string; whatsapp: string | null } | null {
  if (!tel) return null;
  const digitos = tel.replace(/\D/g, '');
  if (digitos.length < 7) return null;
  const conLada = digitos.length === 10 ? `52${digitos}` : digitos;
  return { llamar: `tel:${tel.trim().startsWith('+') ? '+' : ''}${digitos}`, whatsapp: conLada.length >= 11 ? `https://wa.me/${conLada}` : null };
}
```

(El Inicio, tarea 11, puede usar esta misma: hoy su plan arma `wa.me` con `digitosDeTelefono`, que vive en un archivo que lee la base y no llega al navegador.)

- [ ] **Paso 4: La hoja.** `src/components/panel/hoja-alumna-clase.tsx`:

```tsx
'use client';

import { CircleX, HeartPulse, IdCard, MessageCircle, Phone, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { alumnaDeLaClaseAction } from '@/app/panel/clases/actions';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, FotoHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { dayMonth } from '@/lib/booking/time';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS, type EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import type { EstadoLectura } from '@/lib/panel/lectura';
import { ligasDeTelefono } from '@/lib/panel/telefono';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';

/*
 * La alumna desde la clase (spec 6.2; hojaAlumna y detalle, p1-linea.js:79-90). Lee `alumnaDeLaClaseAction`, que ya
 * filtra por quien mira: el teléfono solo con «Ver alumnas» (la coach no lo ve), la salud solo con su permiso.
 */

export type CtxCancelar = { alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void };
export type Accion = 'cambiar' | 'ficha' | 'cancelar';

/**
 * Los círculos que salen, en el orden del dibujo. A una alumna marcada «Llegó» no se le cancela ni se le cambia.
 * «Cambiarla», solo a tiempo (`puede.cancelar === 'a_tiempo'`: la regla de horas del servidor, la misma de la ficha de
 * Alumnas; cambio aceptado 26). Lo usan A7 y B8.
 */
export function accionesDeAlumna(p: { datos: AlumnaDeLaClase; attendance: ReservaEquipo['attendance']; hayCancelar: boolean; puedeCambiar: boolean; entradas: EntradasDeAlumnas }): Accion[] {
  const llego = p.attendance === 'llego';
  const r: Accion[] = [];
  if (p.entradas.Cambiarla && p.puedeCambiar && !llego && p.datos.puede.cancelar === 'a_tiempo') r.push('cambiar');
  if (p.entradas.suFicha && p.datos.puede.ficha) r.push('ficha');
  if (p.hayCancelar && !llego && p.datos.puede.cancelar !== null) r.push('cancelar');
  return r;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clase: ClaseEquipo;
  reserva: ReservaEquipo;
  permisos: ReadonlySet<PermissionKey>;
  /** El paso de cancelar su reserva (B8), dentro de esta misma hoja. Sin esto, no sale «Cancelar reserva». */
  cancelar?: (ctx: CtxCancelar) => ReactNode;
  /** Solo el muestrario (A9, cambio 20): unas entradas de prueba en lugar de `ENTRADAS_ALUMNAS`. */
  entradas?: EntradasDeAlumnas;
};

export function HojaAlumnaClase({ open, onOpenChange, clase, reserva, permisos, cancelar, entradas: entradasProp }: Props) {
  const [paso, setPaso] = useState<'ver' | Exclude<Accion, 'ficha'>>('ver');
  const [intento, setIntento] = useState(0);
  // Sin depender de `open`: mientras la hoja baja (0,5 s) se queda lo que había, no los huesos de cargando.
  const lectura = useLectura(`${clase.id}|${reserva.id}|${intento}`, () => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
  const datos = lectura?.tipo === 'lista' ? lectura.datos : null;
  const entradas = entradasProp ?? ENTRADAS_ALUMNAS;
  // Vuelve a «ver» al abrir, no al cerrar (al cerrar, el paso se queda mientras baja).
  const [antes, setAntes] = useState(open);
  if (open !== antes) {
    setAntes(open);
    if (open) setPaso('ver');
  }
  const cambiaOpen = (o: boolean) => onOpenChange(o);
  const cerrar = () => cambiaOpen(false);
  const volver = () => setPaso('ver');
  const acciones = datos
    ? accionesDeAlumna({ datos, attendance: reserva.attendance, hayCancelar: !!cancelar, puedeCambiar: clase.acceso.reservar && permisos.has('reservas.alumnas'), entradas })
    : [];
  const { Cambiarla } = entradas;
  return (
    <HojaD33
      open={open}
      onOpenChange={cambiaOpen}
      icono={<FotoHoja nombre={reserva.alumna.name} src={datos?.alumna.image} />}
      titulo={`${reserva.alumna.name} ${reserva.alumna.lastName}`.trim()}
      bajoTitulo={datos ? `Lugar ${datos.reserva.reformer.number}` : undefined}
      botones={paso === 'ver' ? <BotonesHoja principal={<Button variant="outline" onClick={cerrar}>Cerrar</Button>} /> : null}
    >
      {paso === 'cancelar' && datos && cancelar ? (
        cancelar({ alumna: datos, volver, cerrar })
      ) : paso === 'cambiar' && datos && Cambiarla ? (
        <Cambiarla clase={clase} reserva={reserva} alumna={datos} volver={volver} cerrar={cerrar} />
      ) : (
        <CuerpoAlumnaClase
          lectura={lectura ?? { tipo: 'cargando' }}
          pila={reserva.alumna.name}
          acciones={acciones}
          entradas={entradas}
          alTocar={(a) => (a === 'ficha' ? undefined : setPaso(a))}
          alReintentar={() => setIntento((n) => n + 1)}
        />
      )}
    </HojaD33>
  );
}

/** Lo de adentro según la lectura (se prueba sin navegador). */
export function CuerpoAlumnaClase({ lectura, pila, acciones, entradas, alTocar, alReintentar }: { lectura: EstadoLectura<AlumnaDeLaClase>; pila: string; acciones: Accion[]; entradas: EntradasDeAlumnas; alTocar: (a: Accion) => void; alReintentar: () => void }) {
  if (lectura.tipo === 'cargando') return <Forma renglones={2} alto={72} />;
  if (lectura.tipo === 'error') {
    return (
      <div className="flex flex-col items-center gap-2">
        <p role="alert" className="mece text-center text-[0.875rem] font-medium text-em">
          {lectura.mensaje}
        </p>
        <Button variant="link" onClick={alReintentar}>
          Intentar de nuevo
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[1.5rem] bg-surface px-[1.125rem] py-4 shadow-card">
        <DetalleAlumnaClase datos={lectura.datos} pila={pila} />
      </div>
      <Circulos acciones={acciones} alumnaId={lectura.datos.alumna.id} entradas={entradas} alTocar={alTocar} />
    </div>
  );
}

/** Su paquete, su salud y su teléfono (b1-fi, p1-linea.css:143-157). En computadora va en la columna de la clase (B8). */
export function DetalleAlumnaClase({ datos, pila, className }: { datos: AlumnaDeLaClase; pila: string; className?: string }) {
  const p = datos.paquete;
  const conBarra = p.classes !== null && p.quedan !== null && p.classes > 0;
  const s = datos.salud;
  const cuidar = s ? [s.lesion, s.embarazo ? 'Está embarazada.' : null].filter(Boolean).join(' ') : '';
  return (
    // `className`: B8 le pone la letra 14 solo en la lista de computadora (p1-linea.css:165); la hoja se queda en 15.
    <div className={cn('flex flex-col gap-3 text-[0.9375rem] leading-[1.4]', className)}>
      <div>
        <p className="flex items-baseline justify-between gap-2.5">
          <b className="font-medium">{p.classes === null ? p.name : `Le quedan ${p.quedan ?? 0} de ${p.classes} clases`}</b>
          <span className="text-[0.8125rem] whitespace-nowrap text-muted-ink">
            {p.vencido ? 'Venció' : 'Vence'} el {dayMonth(p.expiresOn)}
          </span>
        </p>
        {conBarra ? (
          <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-[6px] bg-arena">
            <span className="block h-full rounded-[6px] bg-ink" style={{ width: `${Math.round(Math.min(1, Math.max(0, (p.quedan ?? 0) / (p.classes ?? 1))) * 100)}%` }} />
          </span>
        ) : null}
      </div>
      {cuidar ? (
        <p className="flex items-start gap-2">
          <HeartPulse className="mt-0.5 size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} aria-hidden />
          <span>
            <b className="font-medium">Algo que cuidar.</b> {cuidar}
          </span>
        </p>
      ) : null}
      {s?.emergencia ? (
        <p className="text-[0.875rem] text-muted-ink">
          Si pasa algo: {s.emergencia.nombre} · {s.emergencia.telefono}
        </p>
      ) : null}
      {datos.telefono ? <TelefonoConLigas telefono={datos.telefono} nombre={pila} /> : null}
    </div>
  );
}

/** El teléfono con llamar y WhatsApp, como una sola pieza (la usan también las tareas 11 y 12 del Inicio). Sin ligas posibles, nada. */
export function TelefonoConLigas({ telefono, nombre }: { telefono: string; nombre: string }) {
  const ligas = ligasDeTelefono(telefono);
  if (!ligas) return null;
  return (
    <p className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
      <span className="inline-flex min-w-0 items-center gap-2">
        <Phone className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} aria-hidden />
        <span className="truncate">{telefono}</span>
      </span>
      <span className="inline-flex shrink-0 gap-2">
        <a href={ligas.llamar} aria-label={`Llamarle a ${nombre}`} className={REDONDO}>
          <Phone className="size-5" strokeWidth={1.8} aria-hidden />
        </a>
        {ligas.whatsapp ? (
          <a href={ligas.whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${nombre} por WhatsApp`} className={REDONDO}>
            <MessageCircle className="size-5" strokeWidth={1.8} aria-hidden />
          </a>
        ) : null}
      </span>
    </p>
  );
}

// 40 a la vista con línea fina (p1-linea.css:157) y 44 para el dedo (el ::after crece 2 por lado).
const REDONDO =
  "relative grid size-10 place-items-center rounded-full bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none after:absolute after:-inset-0.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:active:scale-[.94] lg:hover:text-em";

const CIRCULO = {
  cambiar: { icono: <Repeat />, texto: 'Cambiarla' },
  ficha: { icono: <IdCard />, texto: 'Su ficha' },
  cancelar: { icono: <CircleX />, texto: 'Cancelar reserva' },
} as const;

/** Lo que se hace con ella, en círculos (b1-cir, p1-linea.css:158-161; d-cir, libre-d.css:287-292). */
function Circulos({ acciones, alumnaId, entradas, alTocar }: { acciones: Accion[]; alumnaId: string; entradas: EntradasDeAlumnas; alTocar: (a: Accion) => void }) {
  if (acciones.length === 0) return null;
  const pieza = (a: Accion) => (
    <>
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-surface shadow-card motion-safe:transition-colors lg:bg-background lg:shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5 [&_svg]:stroke-[1.8]">
        {CIRCULO[a].icono}
      </span>
      <b className="text-[0.8125rem] leading-[1.25] font-medium">{CIRCULO[a].texto}</b>
    </>
  );
  const cls = (a: Accion) =>
    cn('flex min-h-[5.25rem] flex-col items-center gap-2 py-0.5 text-center outline-none focus-visible:outline-2 focus-visible:outline-ink motion-safe:active:scale-[.97]', a === 'cancelar' && 'text-irreversible');
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${acciones.length}, minmax(0, 1fr))` }}>
      {acciones.map((a) =>
        a === 'ficha' && entradas.suFicha ? (
          <Link key={a} href={entradas.suFicha(alumnaId)} className={cls(a)}>
            {pieza(a)}
          </Link>
        ) : (
          <button key={a} type="button" onClick={() => alTocar(a)} className={cls(a)}>
            {pieza(a)}
          </button>
        ),
      )}
    </div>
  );
}
```

Valores (del CSS; confirmar en el CSS):

| Pieza | Valor | De dónde |
|---|---|---|
| Foto en lugar del ícono | 64, inicial 24 | `p1-linea.css:142` |
| Tarjeta | blanca con sombra, radio 24, relleno 16 18 | `libre-d.css:5, 565`; `libre-linea.css:10` |
| Lo de adentro | 12 entre piezas, 15/1.4 | `p1-linea.css:143` |
| Paquete | renglón con el número a la izquierda (500) y el vencimiento a la derecha (13 secundario); barra de 6 en arena con lo que queda en carbón, radio 6, 8 arriba | `p1-linea.css:144-148` |
| Salud | ícono en tierra, 8, «Algo que cuidar.» en 500 | `p1-linea.css:150-153` |
| Teléfono | línea fina arriba, 10; dos botones de 40 con línea fina | `p1-linea.css:154-157` |
| Círculos | columnas iguales, 4 entre ellos; 84 de alto; círculo de 56 blanco con sombra (celular) o marfil con línea fina (computadora); texto 13/500; cancelar en `#a23b2d` | `p1-linea.css:158-161`; `libre-d.css:287-292` |
| Cuadro en la columna (computadora, lo usa B8) | radio 22, blanco con sombra, relleno `2 14 14`, letra 14 | `p1-linea.css:162-165` |

(«Cambiarla» y «Cancelar reserva» no llevan `aria-haspopup`: cambian el contenido de la misma hoja, no abren otro diálogo.)

- [ ] **Paso 5: Correr.** `P test tests/hoja-alumna-clase.test.tsx` → PASA (13, con la de «Cambiarla» solo a tiempo). `P exec tsc --noEmit -p .`, `P lint`.

- [ ] **Paso 6: Su página del muestrario y sus capturas** (con A1 traída). `src/app/panel/muestrario/alumna/page.tsx`: `await puertaDelMuestrario();`, `const { clase, permisos } = await claseDeMuestra();` y `<MuestraAlumna clase={clase} permisos={permisos} abierta={(await searchParams).abierta === '1'} />`. `muestra.tsx` (cliente): el título «La alumna desde la clase»; si no hay `clase` o reserva sin «Llegó» (`clase.lugares.find((l) => l.reserva && l.reserva.attendance !== 'llego')?.reserva`), un renglón «La semilla no tiene una clase con reservas en 8 días.»; si hay, un botón «La alumna desde la clase» y `<HojaAlumnaClase open={abierta} onOpenChange={setAbierta} clase={clase} reserva={reserva} permisos={new Set(permisos as PermissionKey[])} />` (el `Set` con `useMemo`). `tests/e2e/capturas-piezas-alumna.spec.ts`: `alumna` (`?abierta=1`; espera el paquete).

- [ ] **Paso 7: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `alumna-cel#alumna-390` y `alumna-pc#alumna-1280` (en computadora el dibujo la pone en la columna de la clase: aquí se compara el cuadro de `DetalleAlumnaClase`; la columna la pone B8). Mirar: la foto en lugar del ícono, el paquete con su barra, la salud, el teléfono con sus dos botones, los círculos (aquí solo «Cancelar reserva» no sale: no hay `cancelar`; «Su ficha» y «Cambiarla» esperan a Alumnas). Texto de apoyo: «Lugar N» bajo el nombre (dice qué lugar tiene). Efectos: la hoja sube una vez; los círculos se hunden al apretar; al cerrar, el contenido se queda mientras baja.

- [ ] **Paso 8: Commit.** `git -C W add src/components/panel/hoja-alumna-clase.tsx src/lib/panel/telefono.ts src/app/panel/muestrario/alumna tests/hoja-alumna-clase.test.tsx tests/e2e/capturas-piezas-alumna.spec.ts` · `git -C W commit -m "Panel: la alumna desde la clase (su paquete, salud y teléfono; Su ficha y Cambiarla esperan a Alumnas, Cambiarla solo a tiempo; cancelar solo si no llegó)"`, con las diferencias del paso 7. Revisión en agente aparte (Opus, high), que mira además que la salud solo sale de lo que manda el servidor y no va a ningún `console`, con las capturas junto al dibujo.

---

### Tarea A8: Reservar por una alumna

Spec: 6.1 («Reservar por una alumna») y 6.2 («Reservar por una alumna»: buscar, la clase, el lugar; lugar ganado, sin clases, clase llena; vender sin salir; «Es una alumna nueva»; cambiar con `cambiarPorAlumnaAction`). Dibujo: `reservarP` (`p1-linea.js:277-304`, p7 y p8), la rama sin clases de `vender6` (`p6-linea.js:290-297`) y, con `cambiar`, `cambiarP` del bloque 2 (`p2-linea.js:334-352`; cambio aceptado 25). De la 3d: 4.4, 4.6, 4.2 (`Pista`, el día al reservar desde la ficha). Servidor: `reservarPorAlumnaAction`, `cambiarPorAlumnaAction`, `diaAction`, `claseAction` (`src/app/panel/clases/actions.ts`); los errores salen de `book` y `paraEquipo` (`src/lib/booking/core.ts:38-58`, `src/lib/equipo/reservas.ts`). Depende de: A1, A2, A3, A4, A6.

**Files:**
- Create: `src/lib/panel/reservar.ts` (puro: pasos y qué dijo el servidor)
- Create: `src/components/panel/hoja-reservar.tsx` (`HojaReservar`, `PasosReservar`, `PasoSinClases`, `PasoLlena`)
- Create (su página del muestrario): `src/app/panel/muestrario/reservar/page.tsx` y `muestra.tsx`
- Test: `tests/hoja-reservar.test.tsx`, `tests/e2e/capturas-piezas-reservar.spec.ts`

**Los pasos.** Sin alumna: buscarla (hoja alta). Sin clase: elegirla entre las del día que se pueden reservar. Luego el lugar, con la figura grande. Desde una clase (Clases) llega la clase; desde la ficha («Reservarle», Alumnas), la alumna, el día y los días que se pueden elegir (`dias`): arriba de la lista de clases sale la pista del día (4.2; con más de cinco días no cabe en un renglón y van flechas, duda 16).

**Permisos (cambio aceptado 7, corregido).** `HojaReservar` y `PasosReservar` reciben `permisos`: «Venderle un paquete» sale solo con `ENTRADAS_ALUMNAS.VenderYReservar` **y** `paquetes.vender` o `paquetes.cortesia`; «Es una alumna nueva», solo con `ENTRADAS_ALUMNAS.AlumnaNueva` **y** `alumnas.alta` (lo que pide `recibirAlumna`, `src/lib/equipo/llegada.ts:36-38`). Reservar lo vuelve a revisar el servidor (`reservas.alumnas`) y cada clase trae `acceso.reservar`. **Lo que dice el servidor** solo llega como texto (`ActionResult` no trae el tipo de error): `queDijo` lo lee y la prueba lo amarra a los errores de verdad (`PlaceTakenError`, `ClassFullError`, `NoCreditError` con `paraEquipo`), así un cambio de texto en el servidor rompe la prueba y no la hoja.
- **Lugar ganado:** se vuelve a leer la clase (`claseAction`), la figura se refresca, el elegido se suelta y sale solo el error «Alguien acaba de tomar el lugar 4. Elige otro.» (dibujo, paso `error`). Si ya no queda libre, «llena».
- **Sin clases:** «A Regina no le quedan clases». Con `ENTRADAS_ALUMNAS.VenderYReservar`: «Véndele un paquete aquí mismo y queda reservada.», «Venderle un paquete» y «Elegir a otra alumna» (`vender6`); sin ella, solo «Elegir a otra alumna». **Cambio del 2026-12-09 (el usuario):** el título es «A Regina no le quedan clases para este día» y ya no se dice «Para reservarle necesita un paquete.».
- **Clase llena:** «Esta clase ya está llena», con «Ver las clases de este día» y «Elegir a otra alumna» (sin «Anotarla en la lista de espera»: duda 6).
- **Listo:** «Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.», sin «Deshacer» (duda 8).
- **Sin red** (cambio aceptado 26, pedido por las revisiones del plan de Alumnas y aprobado el 2026-12-09): si se cae al guardar (reservar o cambiarla) o al volver a leer la clase tras «lugar ganado» o «llena», la acción lanza (`fetch` falla) y, en React 19, una promesa rechazada dentro de la transición llega al `error.tsx`. `guardarReserva` la atrapa (da `sin-red`) y la hoja dice solo «No se pudo reservar. Revisa tu internet y vuelve a intentar.» (o «No se pudo cambiar. …», con `cambiar`), con lo elegido intacto: la clase, el lugar y el paso; el botón sigue encendido para volver a intentar.

**Cambiarla (con `cambiar` y `alumna`; cambio aceptado 25, pedido por el plan de Alumnas y aprobado el 2026-12-09).** La usa «Cambiarla» de Alumnas dentro de su hoja (`PasosReservar`): va directo a elegir la clase y llama `cambiarPorAlumnaAction`, que crea **otra** reserva. Los textos son los del bloque 2, tomados de `cambiarP` (`p2-linea.js:334-352`), no los de reservar:
- Título: «Cambiar a Sofía de clase» al elegir la clase (`:335`) y «¿En qué lugar?» al elegir el lugar (`:347`).
- La clase donde ya está, apagada y con «Aquí está» en lugar de los lugares (`:343`; el servidor no acepta la misma clase). La reconoce porque su reserva (`cambiar.bookingId`) está en uno de sus lugares (`esSuClase`).
- Al elegir la clase: «Es la misma clase de su paquete: no usa otra.» y «No, dejarla donde está» (`:344`), que llama `cambiar.alDejarla`; si no viene, cierra como hoy. Con el error de la lista, el error va solo (D-54).
- Al elegir el lugar: «Pasarla al lugar 4», «Cambiándola…» y «Regresar» a la clase (`:349`; no mientras guarda).
- El «Listo»: «Listo. Sofía pasó a las 10:00 AM, lugar 4.» (`:339`). Con `cambiar.alCambiar`, A8 **no avisa**: le pasa `CambioHecho` (`{ bookingId, reformerNumber, time }`, con el `bookingId` **nuevo**, el de `MoveResult`) a quien la cambió, que avisa con su «Deshacer» (D-37); `alTerminar` y cerrar, como siempre.
- Lo que el dibujo trae y aquí no: el renglón «Hoy a las 9:00 AM · lugar 1» bajo su nombre (A8 no sabe su clase de ahora si no es del día que enseña) y las horas en pastillas con «Seguir: su lugar» (aquí, como al reservar, se toca el boleto y pasa al lugar). Sin la entrada de Alumnas, «Cambiarla» no se ve en ninguna pantalla de este plan: su comprobación visual junto a `cambiar-cel` y `cambiar-pc` la hace la tarea 12 del plan de Alumnas.

- [ ] **Paso 1: La prueba que falla.** `tests/hoja-reservar.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), diaAction: vi.fn(), claseAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

import { cambiarPorAlumnaAction, claseAction, reservarPorAlumnaAction } from '@/app/panel/clases/actions';
import { PasoLlena, PasoSinClases, PasosReservar, avisarHecho, guardarReserva, type CambioHecho } from '@/components/panel/hoja-reservar';
import { avisarListo } from '@/components/panel/listo';
import { ClassFullError, NoCreditError, PlaceTakenError } from '@/lib/booking/core';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { paraEquipo } from '@/lib/equipo/reservas';
import type { EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import {
  LUGAR_GANADO,
  clasesParaReservar,
  esSuClase,
  hayLugarLibre,
  pasoTrasFallo,
  primerPaso,
  queDijo,
  textoCambio,
  textoDelBoton,
  textoGanado,
  textoListo,
  textoLugares,
  textoSinRed,
  tituloDelPaso,
} from '@/lib/panel/reservar';

const coach = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: null };
const libre = (n: number): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: null, apartado: false });
const tomado = (n: number, name: string): LugarEquipo => ({
  ...libre(n),
  reserva: { id: `b${n}`, alumna: { id: `s${n}`, name, lastName: 'X' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null },
});
const acceso = { ver: true, esSuya: false, pasarLista: true, corregirLista: true, salud: false, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true };
const clase = (lugares: LugarEquipo[], c: Partial<ClaseEquipo> = {}): ClaseEquipo => ({
  id: 'k1', localDate: '2026-12-09', time: '10:00', startsAt: new Date('2026-12-09T15:00:00Z'), durationMinutes: 50, status: 'programada', terminada: false,
  cancelReason: null, movidaDe: null, coach, ocupados: lugares.filter((l) => l.reserva).length, lugares, nota: null, fila: [], acceso, ...c,
});
const dos = clase([tomado(1, 'Camila'), tomado(2, 'Renata'), tomado(3, 'Valentina'), libre(4), libre(5)]);
const llena = clase([1, 2, 3, 4, 5].map((n) => tomado(n, `A${n}`)));
const ivonne = { id: 's9', name: 'Ivonne', lastName: 'Cruz' };
const vacias: EntradasDeAlumnas = { suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null };
const conTodo: EntradasDeAlumnas = { ...vacias, VenderYReservar: () => null, AlumnaNueva: () => null };
const nada = () => {};
const permisos = new Set(['reservas.alumnas', 'alumnas.alta', 'paquetes.vender'] as const);

describe('los pasos de reservar', () => {
  it('sin alumna, buscarla; sin clase, elegirla; con las dos, el lugar (o «llena»)', () => {
    expect(primerPaso({ alumna: false, clase: dos })).toBe('buscar');
    expect(primerPaso({ alumna: true, clase: null })).toBe('clase');
    expect(primerPaso({ alumna: true, clase: dos })).toBe('lugar');
    expect(primerPaso({ alumna: true, clase: llena })).toBe('llena');
  });
  it('un lugar apartado para la lista de espera no está libre', () => {
    expect(hayLugarLibre(clase([tomado(1, 'A'), { ...libre(2), apartado: true }]))).toBe(false);
  });
  it('las clases del día que se pueden reservar, por hora', () => {
    const tarde = clase([libre(1)], { id: 'k2', time: '19:00' });
    const ya = clase([libre(1)], { id: 'k3', time: '08:00', terminada: true });
    const cancelada = clase([libre(1)], { id: 'k4', time: '09:00', status: 'cancelada' });
    const sinPermiso = clase([libre(1)], { id: 'k5', time: '11:00', acceso: { ...acceso, reservar: false } });
    expect(clasesParaReservar([tarde, ya, cancelada, sinPermiso, dos]).map((c) => c.id)).toEqual(['k1', 'k2']);
  });
});

describe('lo que dice el servidor', () => {
  it('se reconoce con los errores de verdad', () => {
    expect(queDijo(new PlaceTakenError().message)).toBe('ganado');
    expect(queDijo(new ClassFullError().message)).toBe('llena');
    expect(queDijo(paraEquipo(new NoCreditError().message))).toBe('sin-clases');
    expect(queDijo('Ya tiene lugar en esta clase.')).toBe('otro');
  });
  it('tras el fallo: ganado vuelve al lugar si queda alguno; si no, llena', () => {
    expect(pasoTrasFallo('ganado', dos)).toBe('lugar');
    expect(pasoTrasFallo('ganado', llena)).toBe('llena');
    expect(pasoTrasFallo('sin-clases', dos)).toBe('sin-clases');
    expect(pasoTrasFallo('otro', dos)).toBe('lugar');
  });
  it('los textos', () => {
    expect(textoGanado(4)).toBe('Alguien acaba de tomar el lugar 4. Elige otro.');
    expect(textoListo('Ivonne', 4, '10:00')).toBe('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
    expect(textoLugares(dos)).toBe('Quedan 2 lugares');
    expect(textoLugares(clase([tomado(1, 'A'), libre(2)]))).toBe('Queda 1 lugar');
    expect(textoLugares(llena)).toBe('Llena');
  });
});

describe('la hoja de reservar', () => {
  it('desde una clase y sin alumna: el boleto y buscarla; «Es una alumna nueva» solo si Alumnas la puso', () => {
    const sin = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(sin).toContain('10:00 AM');
    expect(sin).toContain('¿Para quién?');
    expect(sin).not.toContain('Es una alumna nueva');
    expect(renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} permisos={permisos} cerrar={nada} entradas={conTodo} />)).toContain('Es una alumna nueva');
    // Con su entrada pero sin `alumnas.alta`, no sale (el servidor la rechazaría al final).
    const sinAlta = new Set(['reservas.alumnas', 'paquetes.vender'] as const);
    expect(renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} permisos={sinAlta} cerrar={nada} entradas={conTodo} />)).not.toContain('Es una alumna nueva');
  });
  it('desde la ficha (`dias`): la pista del día arriba de las clases', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" dias={['2026-12-09', '2026-12-10', '2026-12-11']} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
  });
  it('con alumna y clase: los cinco lugares, el aviso a la alumna y el botón apagado hasta elegir', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toContain('Le avisamos a Ivonne en su app y por correo.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Elige un lugar/);
  });
  it('una clase llena: «Esta clase ya está llena»', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={llena} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).toContain('Esta clase ya está llena');
    expect(html).toContain('Ver las clases de este día');
  });
  it('sin clases: con vender, «Venderle un paquete»; sin él, solo «Elegir a otra alumna»', () => {
    const con = renderToStaticMarkup(<PasoSinClases nombre="Regina" conVender alVender={nada} alOtra={nada} />);
    expect(con).toContain('A Regina no le quedan clases');
    expect(con).toContain('Véndele un paquete aquí mismo y queda reservada.');
    expect(con).toContain('Venderle un paquete');
    const sin = renderToStaticMarkup(<PasoSinClases nombre="Regina" conVender={false} alVender={nada} alOtra={nada} />);
    expect(sin).not.toContain('Venderle un paquete');
    expect(sin).toContain('Para reservarle necesita un paquete.');
    expect(sin).toContain('Elegir a otra alumna');
  });
  it('llena, sola: lo que dice y sus dos botones', () => {
    const html = renderToStaticMarkup(<PasoLlena alVerClases={nada} alOtra={nada} />);
    expect(html).toMatch(/Esta clase ya está llena[\s\S]*Ver las clases de este día[\s\S]*Elegir a otra alumna/);
  });
});

// Cambio aceptado 25 (2026-12-09): «Cambiarla» de Alumnas usa estos pasos con `cambiar` (bloque 2, `cambiarP`, p2-linea.js:334-352).
describe('cambiarla de clase (`cambiar`)', () => {
  it('los textos del bloque 2, no los de reservar', () => {
    expect(tituloDelPaso('clase', { nombre: 'Sofía' })).toBe('Cambiar a Sofía de clase');
    expect(tituloDelPaso('lugar', { nombre: 'Sofía' })).toBe('¿En qué lugar?');
    expect(tituloDelPaso('clase', null)).toBe('¿A qué clase?');
    expect(tituloDelPaso('lugar', null)).toBe('Reservar por una alumna');
    expect(textoDelBoton({ cambiar: true, guardando: false, numero: 4 })).toBe('Pasarla al lugar 4');
    expect(textoDelBoton({ cambiar: true, guardando: true, numero: 4 })).toBe('Cambiándola…');
    expect(textoDelBoton({ cambiar: false, guardando: false, numero: 4 })).toBe('Reservar en el lugar 4');
    expect(textoDelBoton({ cambiar: false, guardando: true, numero: 4 })).toBe('Reservando…');
    expect(textoDelBoton({ cambiar: true, guardando: false, numero: null })).toBe('Elige un lugar');
    expect(textoCambio('Sofía', 4, '10:00')).toBe('Listo. Sofía pasó a las 10:00 AM, lugar 4.');
    // La clase donde ya está (su reserva en uno de los lugares) dice «Aquí está» y no se elige.
    expect(esSuClase(dos, 'b2')).toBe(true);
    expect(esSuClase(dos, 'b9')).toBe(false);
  });
  it('al elegir la clase: «Es la misma clase de su paquete: no usa otra.» y «No, dejarla donde está»; sin `cambiar`, ninguno', () => {
    const con = renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} cambiar={{ bookingId: 'b2', studentId: 's9' }} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(con).toContain('Es la misma clase de su paquete: no usa otra.');
    expect(con).toContain('No, dejarla donde está');
    const sin = renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(sin).not.toContain('Es la misma clase de su paquete');
    expect(sin).not.toContain('No, dejarla donde está');
  });
  it('al salir bien: con `alCambiar` no avisa y le pasa la reserva nueva (el «Deshacer» de «Cambiarla»); sin él, el «Listo»', () => {
    expectTypeOf<CambioHecho>().toEqualTypeOf<{ bookingId: string; reformerNumber: number; time: string }>();
    expectTypeOf<NonNullable<Parameters<typeof PasosReservar>[0]['cambiar']>>().toEqualTypeOf<{
      bookingId: string;
      studentId: string;
      alCambiar?: (r: CambioHecho) => void;
      alDejarla?: () => void;
    }>();
    const listo = vi.mocked(avisarListo);
    listo.mockClear();
    const alCambiar = vi.fn();
    avisarHecho({ bookingId: 'b-nueva', reformerNumber: 4 }, { nombre: 'Sofía', time: '10:00', cambiar: { alCambiar } });
    expect(alCambiar).toHaveBeenCalledWith({ bookingId: 'b-nueva', reformerNumber: 4, time: '10:00' });
    expect(listo).not.toHaveBeenCalled();
    avisarHecho({ bookingId: 'b-nueva', reformerNumber: 4 }, { nombre: 'Sofía', time: '10:00', cambiar: {} });
    expect(listo).toHaveBeenLastCalledWith('Listo. Sofía pasó a las 10:00 AM, lugar 4.');
    avisarHecho({ bookingId: 'b-nueva', reformerNumber: 4 }, { nombre: 'Ivonne', time: '10:00' });
    expect(listo).toHaveBeenLastCalledWith('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
  });
});

// Cambio aceptado 26 (2026-12-09): sin red, la acción lanza; en React 19, rechazada dentro de la transición, subiría al
// `error.tsx`. `guardarReserva` no rechaza: da `sin-red` y la hoja dice «No se pudo …» con lo elegido intacto.
describe('sin red', () => {
  it('si se cae al cambiarla o al volver a leer tras «lugar ganado», da `sin-red` y no rechaza; con red, lo de siempre', async () => {
    const sinRed = new TypeError('Failed to fetch');
    const ids = { studentId: 's9', classId: 'k1', reformerId: 'rf4' };
    vi.mocked(cambiarPorAlumnaAction).mockRejectedValueOnce(sinRed);
    await expect(guardarReserva({ ...ids, cambiar: { bookingId: 'b2', studentId: 's9' } })).resolves.toEqual({ tipo: 'sin-red' });
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce({ ok: false, message: LUGAR_GANADO });
    vi.mocked(claseAction).mockRejectedValueOnce(sinRed);
    await expect(guardarReserva(ids)).resolves.toEqual({ tipo: 'sin-red' });
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce({ ok: false, message: LUGAR_GANADO });
    vi.mocked(claseAction).mockResolvedValueOnce({ ok: true, data: dos });
    await expect(guardarReserva(ids)).resolves.toEqual({ tipo: 'fallo', q: 'ganado', message: LUGAR_GANADO, leida: dos });
    expect(textoSinRed(true)).toBe('No se pudo cambiar. Revisa tu internet y vuelve a intentar.');
    expect(textoSinRed(false)).toBe('No se pudo reservar. Revisa tu internet y vuelve a intentar.');
  });
});
```

- [ ] **Paso 2: Correrla.** `P test tests/hoja-reservar.test.tsx` → FALLA con `Failed to resolve import "@/components/panel/hoja-reservar"`.

- [ ] **Paso 3: Los pasos, puros.** `src/lib/panel/reservar.ts`:

```ts
import { laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';

/*
 * Reservar por una alumna (spec 6.2): qué paso va y qué quiso decir el servidor. Los textos de error son los de
 * `PlaceTakenError`, `ClassFullError` y `NoCreditError` (lib/booking/core.ts) como los ve el equipo (`paraEquipo`); la
 * prueba los amarra a esas clases.
 */

export type PasoReservar = 'buscar' | 'clase' | 'lugar' | 'sin-clases' | 'llena';
export type QueDijo = 'ganado' | 'llena' | 'sin-clases' | 'otro';

export const LUGAR_GANADO = 'Alguien acaba de tomar ese lugar. Elige otro.';
export const CLASE_LLENA = 'Esta clase está llena.';

export const hayLugarLibre = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.some((l) => !l.reserva && !l.apartado);

export function pasoTrasClase(c: Pick<ClaseEquipo, 'lugares'> | null): PasoReservar {
  return !c ? 'clase' : hayLugarLibre(c) ? 'lugar' : 'llena';
}
export function primerPaso(p: { alumna: boolean; clase: Pick<ClaseEquipo, 'lugares'> | null }): PasoReservar {
  return p.alumna ? pasoTrasClase(p.clase) : 'buscar';
}

export function clasesParaReservar(clases: ClaseEquipo[]): ClaseEquipo[] {
  return clases.filter((c) => c.status === 'programada' && !c.terminada && c.acceso.reservar).sort((a, b) => a.time.localeCompare(b.time));
}

export function queDijo(message: string): QueDijo {
  if (message === LUGAR_GANADO) return 'ganado';
  if (message === CLASE_LLENA) return 'llena';
  if (/^No le quedan clases/.test(message)) return 'sin-clases';
  return 'otro';
}

/** `clase`: la que se volvió a leer tras el fallo. */
export function pasoTrasFallo(q: QueDijo, clase: Pick<ClaseEquipo, 'lugares'>): PasoReservar {
  if (q === 'sin-clases') return 'sin-clases';
  if (q === 'otro') return 'lugar';
  return hayLugarLibre(clase) ? 'lugar' : 'llena';
}

export const textoGanado = (n: number) => `Alguien acaba de tomar el lugar ${n}. Elige otro.`;
export const textoListo = (nombre: string, n: number, time: string) => `Listo. ${nombre} quedó en el lugar ${n} de ${laHora(time)}.`;
export function textoLugares(c: Pick<ClaseEquipo, 'lugares'>): string {
  const n = c.lugares.filter((l) => !l.reserva && !l.apartado).length;
  return n === 0 ? 'Llena' : n === 1 ? 'Queda 1 lugar' : `Quedan ${n} lugares`;
}

/*
 * Con `cambiar` («Cambiarla», de Alumnas; cambio aceptado 25), los textos del bloque 2 (`cambiarP`, p2-linea.js:334-352),
 * no los de reservar.
 */

/** El título de cada paso: con `cambiar`, «Cambiar a Sofía de clase» (:335) y «¿En qué lugar?» (:347). */
export function tituloDelPaso(paso: PasoReservar, cambiar: { nombre: string } | null): string {
  if (cambiar) return paso === 'clase' ? `Cambiar a ${cambiar.nombre} de clase` : paso === 'lugar' ? '¿En qué lugar?' : 'Cambiarla de clase';
  return paso === 'clase' ? '¿A qué clase?' : 'Reservar por una alumna';
}

/** El botón del lugar: con `cambiar`, «Pasarla al lugar 4» y «Cambiándola…» (:349). */
export function textoDelBoton(p: { cambiar: boolean; guardando: boolean; numero: number | null }): string {
  if (p.guardando) return p.cambiar ? 'Cambiándola…' : 'Reservando…';
  if (p.numero === null) return 'Elige un lugar';
  return p.cambiar ? `Pasarla al lugar ${p.numero}` : `Reservar en el lugar ${p.numero}`;
}

/** El «Listo» de cambiarla (:339). */
export const textoCambio = (nombre: string, n: number, time: string) => `Listo. ${nombre} pasó a ${laHora(time)}, lugar ${n}.`;

/** La clase donde ya está (su reserva ocupa uno de sus lugares): dice «Aquí está» y no se elige (:343). */
export const esSuClase = (c: Pick<ClaseEquipo, 'lugares'>, bookingId: string) => c.lugares.some((l) => l.reserva?.id === bookingId);

/** Sin red (no llegó respuesta: `guardarReserva` da `sin-red`; cambio aceptado 26). Lo elegido se queda. */
export const textoSinRed = (cambiar: boolean) => `No se pudo ${cambiar ? 'cambiar' : 'reservar'}. Revisa tu internet y vuelve a intentar.`;
```

- [ ] **Paso 4: La hoja.** `src/components/panel/hoja-reservar.tsx`:

```tsx
'use client';

import { Bell, CalendarPlus, ChevronLeft, ChevronRight, Plus, Ticket, Users } from 'lucide-react';
import { useState, useTransition } from 'react';
import { cambiarPorAlumnaAction, claseAction, diaAction, reservarPorAlumnaAction } from '@/app/panel/clases/actions';
import { Avatar } from '@/components/kit/avatar';
import { Pista } from '@/components/kit/pista';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BuscarAlumnaPaso, type AlumnaElegida } from '@/components/panel/buscar-alumna';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie, Tropiezo } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { dayLabelShort, laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS, type EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import { lugaresDeClase } from '@/lib/panel/lugares';
import {
  clasesParaReservar,
  esSuClase,
  pasoTrasClase,
  pasoTrasFallo,
  primerPaso,
  queDijo,
  textoCambio,
  textoDelBoton,
  textoGanado,
  textoListo,
  textoLugares,
  textoSinRed,
  tituloDelPaso,
  type PasoReservar,
  type QueDijo,
} from '@/lib/panel/reservar';
import type { PermissionKey } from '@/lib/permissions/catalog';

/** Lo que devuelve un cambio de clase que salió bien (para el «Deshacer» de «Cambiarla», D-37). */
export type CambioHecho = { bookingId: string; reformerNumber: number; time: string };

/** Lo que pasó al guardar. `leida`: la clase vuelta a leer tras «ganado» o «llena» (null si no se leyó). `sin-red`: no llegó respuesta. */
export type AlGuardar =
  | { tipo: 'hecho'; data: { bookingId: string; reformerNumber: number } }
  | { tipo: 'fallo'; q: QueDijo; message: string; leida: ClaseEquipo | null }
  | { tipo: 'sin-red' };

/**
 * Reserva (o la cambia, con `cambiar`) y, si el lugar se ganó o la clase se llenó, vuelve a leer la clase. Sin red, la
 * acción lanza (`fetch` falla) y, en React 19, una promesa rechazada dentro de la transición llega al `error.tsx`: aquí
 * se atrapa y da `sin-red`, para que la hoja diga «No se pudo …» con lo elegido intacto (cambio aceptado 26).
 */
export async function guardarReserva(p: { cambiar?: { bookingId: string; studentId: string }; studentId: string; classId: string; reformerId: string }): Promise<AlGuardar> {
  try {
    const r = p.cambiar
      ? await cambiarPorAlumnaAction({ studentId: p.cambiar.studentId, bookingId: p.cambiar.bookingId, toClassId: p.classId, reformerId: p.reformerId })
      : await reservarPorAlumnaAction({ studentId: p.studentId, classId: p.classId, reformerId: p.reformerId });
    if (r.ok) return { tipo: 'hecho', data: r.data };
    const q = queDijo(r.message);
    if (q !== 'ganado' && q !== 'llena') return { tipo: 'fallo', q, message: r.message, leida: null };
    const nueva = await claseAction(p.classId);
    return { tipo: 'fallo', q, message: r.message, leida: nueva.ok ? nueva.data : null };
  } catch {
    return { tipo: 'sin-red' };
  }
}

type Comun = {
  /** El día de la clase ("2026-12-09"): de él salen las clases si no llega una. */
  dia: string;
  /** Desde la ficha («Reservarle», Alumnas): los días que se pueden elegir; arriba de las clases sale la pista del día. */
  dias?: string[];
  clase?: ClaseEquipo;
  alumna?: AlumnaElegida;
  /**
   * Cambiarla de clase o de lugar (con `alumna`): usa `cambiarPorAlumnaAction` y los textos del bloque 2 (cambio aceptado
   * 25). Con `alCambiar`, al salir bien no avisa: le pasa la reserva nueva a quien la cambió. «No, dejarla donde está»
   * llama `alDejarla`; sin él, cierra.
   */
  cambiar?: { bookingId: string; studentId: string; alCambiar?: (r: CambioHecho) => void; alDejarla?: () => void };
  /** Con él se decide si salen «Venderle un paquete» y «Es una alumna nueva»; la reserva la vuelve a revisar el servidor. */
  permisos: ReadonlySet<PermissionKey>;
  alTerminar?: () => void;
};

/** Al salir bien. «Cambiarla» (Alumnas) avisa ella con su «Deshacer», que necesita la reserva nueva; si no, el «Listo» de aquí. */
export function avisarHecho(r: { bookingId: string; reformerNumber: number }, p: { nombre: string; time: string; cambiar?: { alCambiar?: (r: CambioHecho) => void } }) {
  if (p.cambiar?.alCambiar) p.cambiar.alCambiar({ bookingId: r.bookingId, reformerNumber: r.reformerNumber, time: p.time });
  else avisarListo(p.cambiar ? textoCambio(p.nombre, r.reformerNumber, p.time) : textoListo(p.nombre, r.reformerNumber, p.time));
}

/** La hoja de reservar por una alumna (bloque 1, p7 y p8). En celular sube; en computadora, cuadro sobre el día. */
export function HojaReservar({ open, onOpenChange, ...p }: Comun & { open: boolean; onOpenChange: (open: boolean) => void }) {
  // Siempre montados (mientras la hoja baja se queda lo que había); cada vez que se abre, desde el principio.
  const [vez, setVez] = useState(0);
  const [antes, setAntes] = useState(open);
  if (open !== antes) {
    setAntes(open);
    if (open) setVez((v) => v + 1);
  }
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<CalendarPlus />} titulo={p.cambiar ? 'Cambiarla de clase' : 'Reservar por una alumna'} botones={null}>
      <PasosReservar key={vez} {...p} cerrar={() => onOpenChange(false)} />
    </HojaD33>
  );
}

const ICONO = <CalendarPlus />;
const fechaCorta = (c: ClaseEquipo) => dayLabelShort(c.localDate);

/** Los pasos, dentro de una hoja ya abierta (también los usa «Cambiarla» de Alumnas). */
export function PasosReservar({ dia, dias, clase, alumna, cambiar, permisos, cerrar, alTerminar, entradas = ENTRADAS_ALUMNAS }: Comun & { cerrar: () => void; entradas?: EntradasDeAlumnas }) {
  const [quien, setQuien] = useState<AlumnaElegida | null>(alumna ?? null);
  const [cual, setCual] = useState<ClaseEquipo | null>(clase ?? null);
  const [paso, setPaso] = useState<PasoReservar>(() => primerPaso({ alumna: !!alumna, clase: clase ?? null }));
  const [lugar, setLugar] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aparte, setAparte] = useState<'vender' | 'nueva' | null>(null);
  const [intento, setIntento] = useState(0);
  const [guardando, empezar] = useTransition();
  const [diaElegido, setDia] = useState(dia);
  const clases = useLectura(paso === 'clase' ? `${diaElegido}|${intento}` : null, () => diaAction(diaElegido));
  const puedeVender = permisos.has('paquetes.vender') || permisos.has('paquetes.cortesia');
  const puedeAlta = permisos.has('alumnas.alta');

  const trasAlumna = (a: AlumnaElegida) => {
    setQuien(a);
    setError(null);
    setPaso(pasoTrasClase(cual));
  };
  const otraAlumna = () => {
    setQuien(null);
    setLugar(null);
    setPaso('buscar');
  };
  const verClases = () => {
    setCual(null);
    setLugar(null);
    setPaso('clase');
  };

  // Lo que pone Alumnas, dentro de esta misma hoja.
  const { VenderYReservar, AlumnaNueva } = entradas;
  if (aparte === 'vender' && VenderYReservar && quien && cual) return <VenderYReservar alumna={quien} clase={cual} reformerId={lugar} volver={() => setAparte(null)} cerrar={cerrar} />;
  if (aparte === 'nueva' && AlumnaNueva) return <AlumnaNueva volver={() => setAparte(null)} alCrear={(a) => (setAparte(null), trasAlumna(a))} />;

  const boleto = cual ? (
    <BoletoClase
      dia={fechaCorta(cual)}
      hora={cual.time}
      coach={cual.coach}
      detalle={
        <>
          <FiguraLugares lugares={lugaresDeClase(cual)} etiqueta={`Clase de ${laHora(cual.time)}`} />
          {textoLugares(cual)}
        </>
      }
    />
  ) : undefined;
  const filaAlumna = quien ? <FilaAlumna a={quien} alCambiar={alumna ? undefined : otraAlumna} /> : null;

  const reservar = () => {
    if (!quien || !cual || !lugar) return;
    const numero = cual.lugares.find((l) => l.reformer.id === lugar)?.reformer.number ?? 0;
    empezar(async () => {
      // No rechaza: sin red da `sin-red` (cambio aceptado 26), así nada sube al `error.tsx`.
      const g = await guardarReserva({ cambiar, studentId: quien.id, classId: cual.id, reformerId: lugar });
      if (g.tipo === 'hecho') {
        // Con `cambiar.alCambiar`, no avisa: le pasa la reserva nueva a quien la cambió (cambio aceptado 25).
        avisarHecho(g.data, { nombre: quien.name, time: cual.time, cambiar });
        alTerminar?.();
        cerrar();
        return;
      }
      if (g.tipo === 'sin-red') {
        // Al guardar o al volver a leer: el error va solo y lo elegido se queda (la clase, el lugar y el paso).
        setError(textoSinRed(!!cambiar));
        return;
      }
      if (g.q === 'ganado' || g.q === 'llena') {
        if (g.leida) setCual(g.leida);
        setLugar(null);
        setPaso(pasoTrasFallo(g.q, g.leida ?? cual));
        setError(g.q === 'ganado' ? textoGanado(numero) : null);
        return;
      }
      setPaso(pasoTrasFallo(g.q, cual));
      setError(g.q === 'otro' ? g.message : null);
    });
  };

  return (
    <>
      <CambiaEncabezado icono={ICONO} titulo={tituloDelPaso(paso, cambiar && quien ? { nombre: quien.name } : null)} alta={paso === 'buscar'} />
      {paso === 'buscar' ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          <BuscarAlumnaPaso
            alElegir={trasAlumna}
            pie={AlumnaNueva && puedeAlta ? <FilaNueva alTocar={() => setAparte('nueva')} /> : undefined}
          />
        </CuerpoHojaD33>
      ) : paso === 'clase' ? (
        <CuerpoHojaD33
          // Con `cambiar` (p2-linea.js:344): no usa otra clase y se puede dejar donde está. Con el error de la lista, va solo (D-54).
          apoyo={cambiar && clases?.tipo !== 'error' ? [<Pie key="paquete" icono={<Ticket />}>Es la misma clase de su paquete: no usa otra.</Pie>] : undefined}
          botones={cambiar ? <BotonesHoja principal={<Button variant="outline" onClick={() => (cambiar.alDejarla ?? cerrar)()}>No, dejarla donde está</Button>} /> : null}
        >
          {filaAlumna}
          {dias && dias.length > 1 ? <ElegirDia dias={dias} valor={diaElegido} alCambiar={setDia} /> : null}
          {!clases || clases.tipo === 'cargando' ? (
            <Forma renglones={3} alto={96} />
          ) : clases.tipo === 'error' ? (
            <div className="flex flex-col items-center gap-2">
              <p role="alert" className="mece text-center text-[0.875rem] font-medium text-em">{clases.mensaje}</p>
              <Button variant="link" onClick={() => setIntento((n) => n + 1)}>Intentar de nuevo</Button>
            </div>
          ) : clasesParaReservar(clases.datos).length === 0 ? (
            <Tropiezo icono={<CalendarPlus />} titulo="No hay clases que reservar" />
          ) : (
            <ul className="flex flex-col gap-2">
              {clasesParaReservar(clases.datos).map((c) => {
                // Con `cambiar`, la clase donde ya está no se elige: «Aquí está» (p2-linea.js:343), apagada como
                // `.b2-pk[disabled]` (p2-linea.css:204-205: la hora a .45; confirmar en la comprobación visual de Alumnas, tarea 12).
                const suya = !!cambiar && esSuClase(c, cambiar.bookingId);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={suya}
                      onClick={() => (setCual(c), setLugar(null), setError(null), setPaso(pasoTrasClase(c)))}
                      className={`w-full rounded-[1.5rem] text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${suya ? 'cursor-default [&_.font-heading]:opacity-45' : 'motion-safe:transition-transform motion-safe:active:scale-[.98]'}`}
                    >
                      <BoletoClase como="span" tamano="lista" hora={c.time} coach={c.coach} detalle={<><FiguraLugares lugares={lugaresDeClase(c)} etiqueta={`Clase de ${laHora(c.time)}`} />{suya ? 'Aquí está' : textoLugares(c)}</>} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CuerpoHojaD33>
      ) : paso === 'sin-clases' && quien ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          {filaAlumna}
          <PasoSinClases nombre={quien.name} conVender={!!VenderYReservar && !!cual && puedeVender} alVender={() => setAparte('vender')} alOtra={otraAlumna} />
        </CuerpoHojaD33>
      ) : paso === 'llena' ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          {filaAlumna}
          <PasoLlena alVerClases={verClases} alOtra={otraAlumna} />
        </CuerpoHojaD33>
      ) : cual && quien ? (
        <CuerpoHojaD33
          boleto={boleto}
          apoyo={[<Pie key="aviso" icono={<Bell />}>Le avisamos a {quien.name} en su app y por correo.</Pie>]}
          error={error}
          botones={
            <BotonesHoja
              principal={
                <Button onClick={reservar} disabled={!lugar} loading={guardando}>
                  {textoDelBoton({ cambiar: !!cambiar, guardando, numero: lugar ? (cual.lugares.find((l) => l.reformer.id === lugar)?.reformer.number ?? null) : null })}
                </Button>
              }
              // Con `cambiar`, «Regresar» a elegir la clase (p2-linea.js:349); no mientras guarda.
              secundario={cambiar && !guardando ? <Button variant="outline" onClick={verClases}>Regresar</Button> : undefined}
            />
          }
        >
          {filaAlumna}
          <FiguraLugares
            tamano="grande"
            lugares={lugaresDeClase(cual, lugar)}
            alElegir={(l) => (setLugar(l.reformerId), setError(null))}
            paraQuien={quien.name}
            etiqueta={`Los lugares de la clase de ${laHora(cual.time)}`}
          />
        </CuerpoHojaD33>
      ) : null}
    </>
  );
}

/** «A Regina no le quedan clases» (vender6, p6-linea.js:296-297; p1-linea.js:287-288). */
export function PasoSinClases({ nombre, conVender, alVender, alOtra }: { nombre: string; conVender: boolean; alVender: () => void; alOtra: () => void }) {
  return (
    <>
      <Tropiezo icono={<Ticket />} titulo={`A ${nombre} no le quedan clases`} texto={conVender ? 'Véndele un paquete aquí mismo y queda reservada.' : 'Para reservarle necesita un paquete.'} />
      <BotonesHoja
        principal={conVender ? <Button onClick={alVender}>Venderle un paquete</Button> : <Button variant="outline" onClick={alOtra}>Elegir a otra alumna</Button>}
        secundario={conVender ? <Button variant="outline" onClick={alOtra}>Elegir a otra alumna</Button> : undefined}
      />
    </>
  );
}

/** «Esta clase ya está llena» (p1-linea.js:289-290; sin la lista de espera: duda 6). Sin frase: el botón ya dice qué hacer (D-54). */
export function PasoLlena({ alVerClases, alOtra }: { alVerClases: () => void; alOtra: () => void }) {
  return (
    <>
      <Tropiezo icono={<Users />} titulo="Esta clase ya está llena" />
      <BotonesHoja principal={<Button onClick={alVerClases}>Ver las clases de este día</Button>} secundario={<Button variant="outline" onClick={alOtra}>Elegir a otra alumna</Button>} />
    </>
  );
}

/** El día al reservar desde la ficha (spec 3: la pista va en «el día al reservar»). Más de cinco no caben en un renglón: flechas. */
function ElegirDia({ dias, valor, alCambiar }: { dias: string[]; valor: string; alCambiar: (d: string) => void }) {
  const corto = (d: string) => dayLabelShort(d).replace(/ \S+$/, ''); // «Lun 23»
  if (dias.length <= 5) return <Pista label="¿Qué día?" options={dias.map((d) => ({ value: d, label: corto(d) }))} value={valor} onChange={alCambiar} />;
  const i = Math.max(0, dias.indexOf(valor));
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="icono" size="icon" aria-label="El día anterior" disabled={i === 0} onClick={() => alCambiar(dias[i - 1])}>
        <ChevronLeft aria-hidden />
      </Button>
      <b aria-live="polite" className="font-medium">{dayLabelShort(valor)}</b>
      <Button variant="icono" size="icon" aria-label="El día siguiente" disabled={i === dias.length - 1} onClick={() => alCambiar(dias[i + 1])}>
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}

function FilaAlumna({ a, alCambiar }: { a: AlumnaElegida; alCambiar?: () => void }) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 shadow-card">
      <Avatar name={a.name} className="size-10 text-[0.9375rem]" />
      <b className="min-w-0 flex-1 truncate text-[1.0625rem] font-medium">
        {a.name} {a.lastName}
      </b>
      {alCambiar ? (
        <Button variant="link" onClick={alCambiar}>
          Cambiar
        </Button>
      ) : null}
    </div>
  );
}

/** «Es una alumna nueva · Darla de alta» (b1-nva, p1-linea.js:286; p1-linea.css:72). */
function FilaNueva({ alTocar }: { alTocar: () => void }) {
  return (
    <button type="button" onClick={alTocar} className="flex min-h-16 w-full items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 text-left shadow-card outline-none focus-visible:outline-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-250 motion-safe:active:scale-[.98] lg:hover:-translate-y-0.5">
      <span aria-hidden className="grid size-10 place-items-center rounded-full text-em shadow-[inset_0_0_0_1.5px_var(--line-2)]">
        <Plus className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
        <b className="text-[1.0625rem] font-medium">Es una alumna nueva</b>
        <span className="text-[0.875rem] text-muted-ink">Darla de alta</span>
      </span>
    </button>
  );
}
```

Valores (del CSS; confirmar en el CSS):

| Pieza | Valor | De dónde |
|---|---|---|
| Hoja | 500 en computadora; alta (94 %) al buscar | `p1-linea.css:20-21` |
| Boleto | el de A2 (blanco en la hoja) | `p1-linea.css:29-35`; `p6-linea.css:6-7` |
| Renglón de la alumna con «Cambiar» | el de A4; «Cambiar» liga 14/500 | `p1-linea.css:66-73`; `libre-c.css:23` |
| «Es una alumna nueva» | inicial sin fondo con aro 1.5 `--ln2` y el más en tierra; al pasar el ratón sube (no arena: spec 3, D-46/D-47) | `p1-linea.css:72` |
| Lugares | la grande de A3 | `p1-linea.css:91-97` |
| Aviso a la alumna | el renglón chico de A1 | `p1-linea.css:43-45` |
| Tropiezo (sin clases, llena) | el de A1; «No hay clases que reservar» y «llena», sin frase (D-54) | `libre-c.css:44-47` |
| Botones | los de A1 | `libre-d.css:610-614` |

Movimiento: la hoja sube una vez; los pasos cambian dentro (el título cambia en su lugar); el lugar elegido da su brinquito; el error se mece una vez; al cerrar, el paso se queda mientras baja.

- [ ] **Paso 5: Correr.** `P test tests/hoja-reservar.test.tsx` → PASA (16, con las 3 de cambiarla y la de sin red). `P exec tsc --noEmit -p .` (también revisa los `expectTypeOf` de `CambioHecho` y `cambiar`), `P lint`.

- [ ] **Paso 6: Su página del muestrario y sus capturas** (con A1 traída). `src/app/panel/muestrario/reservar/page.tsx`: `await puertaDelMuestrario();`, `const { dia, clase, permisos } = await claseDeMuestra();` y `<MuestraReservar dia={dia} clase={clase} permisos={permisos} abierta={…} />` con `abierta` = `reservar`, `lugar` o `llena` (de `searchParams.abierta`; otro, `null`). `muestra.tsx` (cliente): el título «Reservar por una alumna»; sin `clase`, un renglón «La semilla no tiene una clase con reservas en 8 días.»; con ella, `const perms = useMemo(() => new Set(permisos as PermissionKey[]), [permisos])`, `const llena = { ...clase, lugares: clase.lugares.map((l) => (l.reserva ? l : { ...l, apartado: true })) }`, `const IVONNE = { id: 'muestra', name: 'Ivonne', lastName: 'Cruz' }` (no existe en la base: la hoja del lugar se mira, no se reserva), tres botones («Reservar por una alumna», «Reservar: el lugar», «Reservar: llena») y tres hojas: `<HojaReservar dia={dia} clase={clase} permisos={perms} …/>`, la misma con `alumna={IVONNE}` y la de `llena` con `alumna={IVONNE}`. Ninguna prueba aprieta «Reservar en el lugar …»: el muestrario no cambia la semilla. `tests/e2e/capturas-piezas-reservar.spec.ts`: `reservar` (`?abierta=reservar`, «¿Para quién?»), `reservar-lugar` (`?abierta=lugar`, tocar el `label` del primer libre; el botón encendido) y `reservar-llena` (`?abierta=llena`, «Esta clase ya está llena»).

- [ ] **Paso 7: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `reservar-cel,p.reservar.paso=buscar#buscar-390`, `reservar-cel,p.reservar.paso=lugar#lugar-390`, `reservar-cel,p.reservar.paso=error#ganado-390`, `reservar-cel,p.reservar.paso=llena#llena-390`, `reservar-pc,p.reservar.paso=buscar#buscar-1280`, `reservar-pc,p.reservar.paso=lugar#lugar-1280`, y del bloque 6 `vender6-cel,p.vender6.paso=sincl@390x844#sincl-390` y `vender6-pc,p.vender6.paso=sincl@1280x800#sincl-1280`. Mirar: el boleto blanco (bloque 6), el renglón de la alumna con «Cambiar», los cinco lugares, el aviso a la alumna, el tropiezo, los botones (celular uno sobre otro; computadora en un renglón), el error en el lugar del apoyo. Texto de apoyo, y por qué se queda cada renglón: «Le avisamos a … en su app y por correo.» (le llega a otra persona), «Véndele un paquete aquí mismo y queda reservada.» (spec 3), «Para reservarle necesita un paquete.» (dice por qué no se puede); «No hay clases que reservar» y «llena», sin frase. Efectos: la hoja sube una vez; los pasos cambian dentro sin volver a subir; el elegido da su brinquito; el error se mece; al apretar se hunde. En el commit, lo que no coincide y por qué: los botones de «llena» (sin lista de espera, duda 6), el ícono de reservar (duda 10), el error en el lugar del apoyo (D-54), «Hace poco» (duda 4), sin «Usa 1 clase…» (duda 5), sin «Deshacer» al reservar (duda 8).

- [ ] **Paso 8: Commit.** `git -C W add src/lib/panel/reservar.ts src/components/panel/hoja-reservar.tsx src/app/panel/muestrario/reservar tests/hoja-reservar.test.tsx tests/e2e/capturas-piezas-reservar.spec.ts` · `git -C W commit -m "Panel: reservar por una alumna (buscarla, la clase, el lugar; lugar ganado, sin clases y llena; vender y alumna nueva esperan a Alumnas y a su permiso; cambiarla con los textos del bloque 2, alCambiar y alDejarla; sin red, «No se pudo …» con lo elegido intacto)"`, con las diferencias del paso 7. Revisión en agente aparte (Opus, high), con las capturas junto al dibujo.

---

### Tarea A9: El índice del muestrario, el navegador de todas, las entradas de prueba y la unión de las piezas

Spec: 3 (estados), 6.1. Dibujo: el de cada pieza (ya comparado en su tarea); bloque 6 `regresa6` como referencia de la hoja con el boleto de verdad. De la 3d: —. Depende de: A1 a A8. **Sola, en `r-panel-clases`** (navegador, `E2E_PORT=3112`).

**Files:**
- Create: `src/app/panel/muestrario/page.tsx` (el índice), `src/app/panel/muestrario/entradas/page.tsx` y `muestra.tsx` (las entradas de Alumnas de mentira, cambio aceptado 20)
- Test: `tests/e2e/piezas.spec.ts`

La puerta (`existeElMuestrario`, `E2E: '1'`, el layout) la hizo A1 y cada pieza su página y sus capturas (A1 a A8, menos A6). Aquí se juntan: la prueba de navegador de todas, la entrada de mentira, la vuelta de capturas de todas, la red, la revisión de las piezas juntas y la unión.

- [ ] **Paso 1: El índice.** `src/app/panel/muestrario/page.tsx`: `await puertaDelMuestrario();`, el título `<h1 className="font-heading text-[1.75rem]">Muestrario de las piezas</h1>` y una lista de ligas (`Link`) a `hoja-d33`, `boleto`, `lugares`, `buscar`, `hija`, `alumna`, `reservar` y `entradas`, cada una con su nombre («La hoja D-33», «El boleto», …).

- [ ] **Paso 2: Las entradas de Alumnas, de mentira (cambio aceptado 20).** Lo más simple: `HojaAlumnaClase` ya acepta `entradas?` (A7, solo para esto) y la página se las da; el registro `ENTRADAS_ALUMNAS` no se toca. `src/app/panel/muestrario/entradas/page.tsx`: `await puertaDelMuestrario();`, `const { clase, permisos } = await claseDeMuestra();` y `<MuestraEntradas clase={clase} permisos={permisos} />`. `muestra.tsx` (cliente):

```tsx
const DE_PRUEBA: EntradasDeAlumnas = { ...ENTRADAS_ALUMNAS, Cambiarla: CambiarlaDePrueba, LlegoSinReserva: LlegoDePrueba };

function CambiarlaDePrueba({ volver }: CambiarlaProps) {
  return (
    <>
      <CambiaEncabezado icono={<Repeat />} titulo="Cambiarla (prueba)" />
      <CuerpoHojaD33 botones={<BotonesHoja principal={<Button onClick={volver}>Regresar</Button>} />}>
        <p>Paso de prueba</p>
      </CuerpoHojaD33>
    </>
  );
}

function LlegoDePrueba({ open, onOpenChange }: LlegoSinReservaProps) {
  return <HojaD33 open={open} onOpenChange={onOpenChange} icono={<UserPlus />} titulo="Llegó sin reserva (prueba)" botones={<BotonesHoja principal={<Button onClick={() => onOpenChange(false)}>Listo</Button>} />} />;
}
```

El título «Las entradas de Alumnas, de prueba»; con `clase` y una reserva sin «Llegó» (como en A7), dos botones: «La alumna, con entradas de prueba» abre `<HojaAlumnaClase … entradas={DE_PRUEBA} />`, y «Llegó sin reserva (prueba)» abre `<DE_PRUEBA.LlegoSinReserva open={llego} onOpenChange={setLlego} clase={clase} />` (como la abrirá B5). Sin clase en la semilla, un renglón que lo dice.

- [ ] **Paso 3: La prueba de navegador de todas.** `tests/e2e/piezas.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { DUENA, revisarAccesibilidad, visit } from './helpers';

test.use({ storageState: DUENA });

const PIEZAS = ['hoja-d33', 'boleto', 'lugares', 'buscar', 'hija', 'alumna', 'reservar', 'entradas'];

test('el índice y cada pieza pasan la revisión de accesibilidad', async ({ page }) => {
  await visit(page, '/panel/muestrario');
  await expect(page.getByRole('heading', { name: 'Muestrario de las piezas' })).toBeVisible();
  await revisarAccesibilidad(page);
  for (const p of PIEZAS) {
    await visit(page, `/panel/muestrario/${p}`);
    await revisarAccesibilidad(page);
  }
});

test('la hoja D-33: con error, el error va solo', async ({ page }) => {
  await visit(page, '/panel/muestrario/hoja-d33?abierta=hoja');
  const hoja = page.getByRole('dialog', { name: '¿Cancelar la clase de las 10:00 AM?' });
  await expect(hoja.getByText('Les llega en su app y por correo.')).toBeVisible();
  await revisarAccesibilidad(page);
  await visit(page, '/panel/muestrario/hoja-d33?abierta=hoja-error');
  await expect(hoja.getByRole('alert')).toHaveText(/No se pudo cancelar/);
  await expect(hoja.getByText('Les llega en su app y por correo.')).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: 'Ver a quiénes' })).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: 'Sí, cancelar la clase' })).toBeVisible();
});

test('buscar una alumna: vacío, elegir y luego sale en «Hace poco»', async ({ page }) => {
  await visit(page, '/panel/muestrario/buscar?abierta=1');
  const hoja = page.getByRole('dialog', { name: 'Buscar una alumna' });
  const campo = hoja.getByRole('searchbox', { name: '¿Para quién?' });
  await campo.fill('zzzzqq');
  await expect(hoja.getByText('No encontramos a nadie con «zzzzqq».')).toBeVisible();
  await campo.fill('an');
  const primera = hoja.getByRole('listitem').first().getByRole('button');
  await expect(primera).toBeVisible();
  const nombre = (await primera.locator('b').textContent())!.trim();
  await primera.click();
  await expect(hoja).toBeHidden();
  await page.getByRole('button', { name: 'Buscar una alumna' }).click();
  await expect(hoja.getByText('Hace poco')).toBeVisible();
  await expect(hoja.getByRole('button', { name: new RegExp(nombre) })).toBeVisible();
});

test('la figura grande: radios, el aviso a la alumna y las flechas', async ({ page }) => {
  await visit(page, '/panel/muestrario/reservar?abierta=lugar');
  const hoja = page.getByRole('dialog', { name: 'Reservar por una alumna' });
  const libres = hoja.getByRole('radio', { name: /, libre$/ });
  // El radio va `sr-only` y su círculo lo tapa: se toca su `label`.
  await hoja.locator('label', { has: libres.first() }).click();
  await expect(hoja.getByRole('button', { name: /^Reservar en el lugar \d$/ })).toBeEnabled();
  await expect(hoja.getByText('Le avisamos a Ivonne en su app y por correo.')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(hoja.getByRole('radio', { checked: true })).toHaveAccessibleName(/para Ivonne$/);
  await revisarAccesibilidad(page);
});

test('reservar en una clase llena', async ({ page }) => {
  await visit(page, '/panel/muestrario/reservar?abierta=llena');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
});

test('la alumna desde la clase: su paquete y llamar; sin «Su ficha» ni «Cambiarla» hasta Alumnas', async ({ page }) => {
  await visit(page, '/panel/muestrario/alumna?abierta=1');
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText(/^Le quedan \d+ de \d+ clases$|Ilimitado/)).toBeVisible();
  await expect(hoja.getByRole('link', { name: /^Llamarle a / })).toHaveAttribute('href', /^tel:/);
  await expect(hoja.getByText('Su ficha')).toHaveCount(0);
  await expect(hoja.getByText('Cambiarla')).toHaveCount(0);
});

test('una entrada de Alumnas de contenido cambia la hoja sin bajarla ni volver a subirla', async ({ page }) => {
  await visit(page, '/panel/muestrario/entradas');
  await page.getByRole('button', { name: 'La alumna, con entradas de prueba' }).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
  await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'));
  const nodo = await hoja.elementHandle();
  await hoja.getByRole('button', { name: 'Cambiarla' }).click();
  await expect(hoja.getByRole('heading', { name: 'Cambiarla (prueba)' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  expect(await nodo!.evaluate((n) => n.isConnected)).toBe(true); // el mismo diálogo, no uno nuevo
  // Ninguna animación de la hoja corre (no bajó ni volvió a subir).
  expect(await nodo!.evaluate((n) => n.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  await hoja.getByRole('button', { name: 'Regresar' }).click();
  await expect(hoja.getByRole('button', { name: 'Cambiarla' })).toBeVisible();
});

test('una entrada de Alumnas de hoja propia se abre una sola vez, sin parpadear', async ({ page }) => {
  await visit(page, '/panel/muestrario/entradas');
  await page.getByRole('button', { name: 'Llegó sin reserva (prueba)' }).click();
  const hoja = page.getByRole('dialog', { name: 'Llegó sin reserva (prueba)' });
  await expect(hoja).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'));
  await page.waitForTimeout(600); // si se cerrara y volviera a abrir, aquí correría otra vez
  expect(await hoja.evaluate((n) => n.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
});

test('la hija abierta: en computadora, el primer paso de «dónde estás» la cierra', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Solo computadora');
  await visit(page, '/panel/muestrario/hija?abierta=1');
  const migas = page.getByRole('navigation', { name: 'Dónde estás' });
  await expect(migas).toContainText('Pieza abierta');
  await migas.getByRole('link', { name: 'Muestrario' }).click();
  await expect(page.getByText('La hija está abierta.')).toHaveCount(0);
  await expect(page).toHaveURL(/\/panel\/muestrario\/hija/);
});

test('la hija abierta: en celular, la ✕ la cierra sin salir de la pantalla', async ({ page }, info) => {
  test.skip(info.project.name !== 'telefono', 'Solo teléfono');
  // El muestrario no es del menú: la ✕ sale con o sin hija. Que en una pantalla del menú salga solo con hija lo prueba A5 (Vitest).
  await visit(page, '/panel/muestrario/hija?abierta=1');
  await expect(page.getByText('La hija está abierta.')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
  await expect(page.getByText('La hija está abierta.')).toHaveCount(0);
  await expect(page).toHaveURL(/\/panel\/muestrario\/hija/);
});
```

(Si el nombre de la ✕ o el papel del campo cambiaron al unirse la 3d, se toman de `top-bars.tsx` y de `Input`, y se anota en el commit.) `$env:E2E_PORT='3112'; P test:e2e tests/e2e/piezas.spec.ts` → PASA en `computadora` y `telefono`. Si una de las entradas de prueba no pasa, **el contrato de `ENTRADAS_ALUMNAS` (A6) o de `CambiaEncabezado` (A1) se corrige aquí**, antes de unir. Si la semilla no tiene una clase con reservas y lugar libre en los próximos 8 días, las de la alumna, reservar y entradas fallan porque su botón no sale: parar y avisar (aquí no se toca `e2e-prepare.ts`; lo hace B2).

- [ ] **Paso 4: La vuelta de capturas de todas, juntas.** `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; P exec playwright test tests/e2e/capturas-piezas- --project=preparar --project=telefono --project=computadora` → `fidelidad/piezas/<ancho>/…` a 390, 1024 (menú abierto), 1280 y 1440. Cada pieza ya se comparó con su dibujo en su tarea; aquí se miran **juntas**: el boleto de verdad dentro de las hojas (alumna, reservar) igual al de su página; el mismo renglón de alumna en buscar y en reservar; los botones y el error iguales en todas las hojas; a 768, 1024 (menú abierto) y 1440 nada cortado, encimado ni tapado; con `reducedMotion: 'reduce'`, nada se mueve. Lo que no coincida entre piezas se arregla en la pieza (su commit) y se vuelve a capturar.

- [ ] **Paso 5: Correr todo y la red** (regla de `RUTA-EJECUCION-2.md`, «La red y las pruebas largas, sin vueltas de más»). `P test`, `P exec tsc --noEmit -p .`, `P lint`, `P build` (lo que llega al navegador no arrastra `node:fs`). `P red panel` → 0 cambios (si algo cambia, viene de A5: parar y buscar). Antes de unir: `P red alumna` → 0 cambios, y el navegador completo, `$env:E2E_PORT='3112'; P test:e2e` (A5 tocó el armazón). Antes de lanzar la red, `docker ps` (si otra sesión corre la suya, esperar o `RED_FILAS=1`).

- [ ] **Paso 6: Commit.** `git -C W add src/app/panel/muestrario/page.tsx src/app/panel/muestrario/entradas tests/e2e/piezas.spec.ts` · `git -C W commit -m "Panel: el índice del muestrario, las entradas de Alumnas de prueba y la prueba de navegador de todas las piezas"`, con lo visto en el paso 4.

- [ ] **Paso 7: La revisión de las piezas juntas.** Agente aparte (Opus, high), con este plan, la spec (3, 4 y 6.1), `git -C W diff reservas-2...HEAD` y las capturas de `fidelidad/piezas` junto a `fidelidad/dibujo-piezas`: nombres como en «Nombres compartidos» (o los cambiados aquí, con su porqué); el error va solo en todas; nada de salud a `console` ni a un error; ninguna pieza de cliente importa valores de `src/lib/equipo/*`; las entradas vacías no pintan su botón y las de vender y alta piden su permiso; accesibilidad (radios, nombres, foco). Cada arreglo en su commit.

- [ ] **Paso 8: Pedir OK y unir.** Si la 3d ya unió su 5.13 o su 5.17 (`git -C W log --oneline reservas-2 | Select-String "5.13|5.17"`), traer `reservas-2`, resolver el choque conservando lo de la 3d y sumando solo lo de A5 y de A4 (`use-sign-out.ts`), y correr `P test tests/hija-abierta.test.tsx tests/ultimas-alumnas.test.ts` y `tests/e2e/piezas.spec.ts`. `git -C W log --format=%B reservas-2..HEAD | Select-String -Pattern claude` → nada. Al usuario: qué se hizo, dos o tres pares de capturas por ancho, las diferencias con el dibujo y las dudas que quedan. **Con su OK**, en la carpeta donde está `reservas-2` (`git -C C:\Users\OMARCHI\Documents\Developer\luma\reservas worktree list`): `git merge --no-ff reservas-panel-clases -m "Panel: las piezas comunes de Hoy y Clases"`, `P test` ahí, y sin subir hasta que lo pida. Marcar en `RUTA-EJECUCION-2.md` (fecha y commit) y avisar a las sesiones de Alumnas, Ajustes y del Inicio (tareas 10 a 17) los nombres: `HojaD33`, `CuerpoHojaD33`, `CambiaEncabezado` (uno solo montado a la vez), `BotonesHoja`, `Pie`, `Tropiezo`, `BoletoClase` (con `textoCancelada` y `como`), `avisarListo`, `Forma`, `useLectura`, `ligasDeTelefono`, `TelefonoConLigas`, `FiguraLugares`, `ENTRADAS_ALUMNAS`, `PasosReservar` (con `permisos` y `dias`), `recordarAlumna` y `olvidarUltimas` («Alumnas llama `recordarAlumna({ id, name, lastName })` al abrir una ficha»: las últimas son las que se abrieron, spec 6.1).

---


## Parte B: el bloque 1, Clases (sección 6.2)

### Tarea B1: lo que les falta a las lecturas (`ClaseEquipo.cancelada` y `ventanaDeDiasAction`)

Spec: 6.2 («El día», «Los días en celular») y 11 («Quién canceló y cómo se cerró»). Dibujo: — (sin pantalla). De la 3d: —. De la 2b (`7a19ac2`): `ClaseDeLaSemana.cancelada` (`src/lib/equipo/semana.ts:52` y `:163-166`, se copia su forma), `shownName` (`src/lib/audit.ts:8`), `CancelOrigen` (`src/lib/booking/class-cancel.ts:20`), columnas `cancelledBy` y `cancelOrigen` (`src/db/schema/booking.ts:145-150`, migración 0023: **sin migración nueva**), `armadoHasta` y `horarioDeAtencion` (`src/lib/booking/clase-extra.ts:46,58`), `diasAbiertos` (`src/lib/booking/dias-abiertos.ts:14`), `writeState` (`src/lib/system-state.ts:22`). Depende de: A9 unida. B2 la espera unida (importa `ventanaDeDiasAction`, `VentanaDeDias` y `ClaseEquipo.cancelada`).

**Files:**
- Modify: `src/lib/equipo/dia.ts` (tipo `ClaseEquipo` y `armar`)
- Create: `src/lib/panel/clases/ventana.ts` (servidor, con `import 'server-only'`)
- Modify: `src/app/panel/clases/actions.ts` (suma `ventanaDeDiasAction`)
- Modify: `tests/equipo-dia.test.ts` (suma un `describe`)
- Create: `tests/clases-ventana.test.ts`
- Modify: `tests/equipo-acciones.test.ts` y `tests/equipo-acciones-ajustes.test.ts` (una línea: `vi.mock('server-only', () => ({}));`, porque importan `actions.ts`, que ahora trae `ventana.ts`)
- Modify: `tests/hoja-reservar.test.tsx` (su armador de `ClaseEquipo` suma `cancelada: null` y `ofreceLugar: false`)
- Modify (solo si `tsc` lo pide): cada objeto literal tipado como `ClaseEquipo` en `src` y `tests` (por ejemplo los del muestrario de A9 y los del Inicio), con `cancelada: null` y `ofreceLugar: false`

- [ ] **Paso 1: Leer Next.js 16 antes de la acción nueva.** `node_modules/next/dist/docs/01-app/` lo de las acciones de servidor y `revalidatePath` (lo pide `AGENTS.md`). `ventanaDeDiasAction` solo lee: no llama `revalidatePath`.

- [ ] **Paso 2: La prueba que falla de `cancelada`.** Al final de `tests/equipo-dia.test.ts` (sumar a sus imports `cancelarClase, cerrarDia` de `@/lib/equipo/clases`; `classSession` y `eq` ya están):

```ts
describe('quién canceló y cómo (spec 11; plan de Hoy y Clases, B1)', () => {
  it('una clase cancelada sola dice «clase» y quién la canceló; las demás, null; igual en la clase abierta', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cancelarClase(db, gerencia, { classId: nueve }, NOW);
    const [o, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.cancelada).toBeNull();
    expect(n.cancelada).toEqual({ origen: 'clase', por: gerencia.name });
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).cancelada).toEqual({ origen: 'clase', por: gerencia.name });
  });

  it('cerrar la tarde deja «tarde» en sus clases y no toca la mañana', async () => {
    const seis = await makeClass(db, studio, '2026-11-25', '18:00');
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: '2026-11-25', parte: 'tarde' }, NOW);
    const dia = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(dia.find((c) => c.id === seis)!.cancelada).toEqual({ origen: 'tarde', por: gerencia.name });
    expect(dia.find((c) => c.id === nueve)!.cancelada).toBeNull();
  });

  it('una cancelada de antes de la 0023 (sin origen ni quién) cuenta como cancelada sola y sin nombre', async () => {
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, nueve));
    const [, n] = await diaParaEquipo(db, await makeEquipo(db, 'duena'), '2026-11-25', NOW, { storage });
    expect(n.cancelada).toEqual({ origen: 'clase', por: null });
  });
});

// Revisión de B8-B9, n.º 2: «Su lugar pasa a …, primera en espera.» solo es verdad si el lugar va por turnos (`modoEspera`).
describe('si el lugar que se libera pasa a la primera de la fila (regla 7; plan de Hoy y Clases, B8)', () => {
  it('por turnos mientras falten más de `esperaDejaDeOfrecerMinutos` (60); después, o sin turnos, no', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    // NOW es 07:00: a la de las 8:00 le faltan 60 min (no más de 60) y a la de las 9:00, 120.
    const [o, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.ofreceLugar).toBe(false);
    expect(n.ofreceLugar).toBe(true);
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).ofreceLugar).toBe(true);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } });
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).ofreceLugar).toBe(false);
  });
});
```

- [ ] **Paso 3: Correr.** `P test tests/equipo-dia.test.ts` → FALLA: `cancelada` y `ofreceLugar` son `undefined` (y `tsc` dirá que `ClaseEquipo` no los tiene).

- [ ] **Paso 4: El código.** En `src/lib/equipo/dia.ts`:

Imports (sumar `user` al de `@/db/schema` y estos dos):

```ts
import { booking, classSession, reformer, student, studentNote, user, waitlistEntry } from '@/db/schema';
import { shownName } from '@/lib/audit';
import type { CancelOrigen } from '@/lib/booking/class-cancel';
```

En el tipo `ClaseEquipo`, después de `cancelReason`:

```ts
  /**
   * Solo si se canceló: cómo (`clase` si fue sola o es de antes de guardarse el origen; `dia`, `manana` o `tarde` si fue al
   * cerrar; `horario` si la quitó un horario nuevo) y quién, por su nombre (`shownName`: Soporte no sale); `null` si fue el
   * sistema, Soporte o una cancelación de antes de la 0023 (en la pantalla, «el estudio»). Igual que `ClaseDeLaSemana.cancelada`.
   */
  cancelada: { origen: CancelOrigen; por: string | null } | null;
  /**
   * Si el lugar que se libere ahora pasa a la primera de la fila (`modoEspera` da `turnos`: falta más de
   * `esperaDejaDeOfrecerMinutos` y el estudio no quitó los turnos). Si no, es para todas y «Su lugar pasa a …» no se dice (B8).
   */
  ofreceLugar: boolean;
```

Sumar `modoEspera` al import de `@/lib/booking/decide` (`import { HOLDING, haySiguiente, modoEspera } from '@/lib/booking/decide';`; `rules` y `now` ya están en `armar`). Y en el objeto que devuelve `armar`, después de `fila`:

```ts
      ofreceLugar: modoEspera(c.startsAt, now, rules) === 'turnos',
```

En `armar`, después de leer `coaches`:

```ts
  // Quién canceló, con el nombre como lo ve el estudio (como `semanaParaEquipo`): una lectura para todas las del día.
  const porIds = [...new Set(visibles.map((x) => x.c.cancelledBy).filter((id): id is string => id !== null))];
  const nombres = new Map(
    porIds.length > 0 ? (await db.select({ id: user.id, name: shownName }).from(user).where(inArray(user.id, porIds))).map((u) => [u.id, u.name]) : [],
  );
```

Y en el objeto que devuelve `armar`, después de `cancelReason: c.cancelReason,`:

```ts
      cancelada:
        c.status === 'cancelada'
          ? { origen: c.cancelOrigen ?? 'clase', por: c.cancelledBy ? (nombres.get(c.cancelledBy) ?? null) : null }
          : null,
```

- [ ] **Paso 5: Correr.** `P test tests/equipo-dia.test.ts` → PASA (las de antes también).

- [ ] **Paso 6: La prueba que falla de la ventana.** `tests/clases-ventana.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { diaAbierto, setting } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { rowsFromWeek, type Semana, type Turno } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

// `ventana.ts` lleva `import 'server-only'`: Vitest no lo resuelve sin esto (como `tests/equipo-nota.test.ts`).
vi.mock('server-only', () => ({}));
const { DIAS_ATRAS, ventanaDeDias } = await import('@/lib/panel/clases/ventana');

let db: Db;
// Miércoles 9 de diciembre de 2026, como el dibujo. Con `abreDias` 7 (de arranque), las alumnas ven hasta el 16.
const NOW = at('2026-12-09', '08:52');
beforeEach(async () => {
  db = await createTestDb();
});

describe('la ventana de días de Clases (spec 6.2, «Los días en celular»)', () => {
  it('de hoy − 30 a lo que el reloj ya armó; las alumnas ven hasta hoy + abreDias', async () => {
    await writeState(db, 'reservas.clases_hasta', '2026-12-20');
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(DIAS_ATRAS).toBe(30);
    expect(v).toMatchObject({ hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16', armadoHasta: '2026-12-20', abiertosAntes: [] });
  });

  it('si el reloj nunca armó nada, hasta hoy + abreDias + 7', async () => {
    const v = await ventanaDeDias(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(v.armadoHasta).toBe('2026-12-23');
  });

  it('los abiertos antes son los que pasan de lo que ven, en orden', async () => {
    await db.insert(diaAbierto).values([{ localDate: '2026-12-19' }, { localDate: '2026-12-18' }, { localDate: '2026-12-12' }]);
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(v.abiertosAntes).toEqual(['2026-12-18', '2026-12-19']);
  });

  it('descansa: los días de la semana sin horario de atención (0 lunes … 6 domingo)', async () => {
    // De lunes a sábado abierto, el domingo cerrado (como `tests/equipo-semana.test.ts`).
    const turnos: Turno[] = [['06:00', '11:00'], ['17:00', '22:00']];
    const atencion: Semana = [turnos, turnos, turnos, turnos, turnos, turnos, []];
    await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(atencion) } });
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(v.descansa).toEqual([6]);
  });

  it('sin ver clases no se lee', async () => {
    await expect(ventanaDeDias(db, await makeEquipo(db, 'recepcion', { permissions: [] }), NOW)).rejects.toThrow(SIN_PERMISO);
  });

  it('la coach (solo sus clases) sí la lee', async () => {
    await expect(ventanaDeDias(db, await makeEquipo(db, 'coach'), NOW)).resolves.toMatchObject({ hoy: '2026-12-09' });
  });
});
```

- [ ] **Paso 7: Correr.** `P test tests/clases-ventana.test.ts` → FALLA: no existe `@/lib/panel/clases/ventana`.

- [ ] **Paso 8: El código.** `src/lib/panel/clases/ventana.ts` (lee la base: **ningún `.tsx` de cliente importa valores de aquí**, solo `import type { VentanaDeDias }`; `server-only` lo hace ruidoso si alguien se equivoca):

```ts
import 'server-only';
import type { DbOrTx } from '@/db';
import { armadoHasta, horarioDeAtencion } from '@/lib/booking/clase-extra';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';

/** Cuántos días atrás se recorren en celular (decisiones 9 y 19; D-55: eran 7). Lo más viejo, semana por semana en computadora. */
export const DIAS_ATRAS = 30;

/**
 * Los días que Clases enseña y cómo está cada uno (spec 6.2): de `desde` a `armadoHasta` en celular; las alumnas ven de
 * hoy a `vistaHasta` y, además, `abiertosAntes`. `descansa`: los días de la semana (0 lunes … 6 domingo) sin horario de
 * atención (Estudio › Horario), para «El domingo el estudio descansa.».
 */
export type VentanaDeDias = {
  hoy: string;
  desde: string;
  vistaHasta: string;
  abiertosAntes: string[];
  armadoHasta: string;
  descansa: number[];
};

export async function ventanaDeDias(db: DbOrTx, e: Equipo, now: Date): Promise<VentanaDeDias> {
  if (!e.permissions.has('clases.ver_todas') && !e.permissions.has('clases.ver_propias')) throw new UserFacingError(SIN_PERMISO);
  const hoy = studioDate(now);
  const rules = await getBookingRules(db);
  const vistaHasta = addDays(hoy, rules.abreDias);
  const abiertos = await diasAbiertos(db, hoy);
  // Lo que el reloj ya creó (`reservas.clases_hasta`); sin nada armado (o atrasado), la cuenta de la spec: hoy + abreDias + 7.
  const hasta = await armadoHasta(db);
  const atencion = await horarioDeAtencion(db);
  return {
    hoy,
    desde: addDays(hoy, -DIAS_ATRAS),
    vistaHasta,
    abiertosAntes: [...abiertos].filter((d) => d > vistaHasta).sort(),
    armadoHasta: hasta !== null && hasta >= vistaHasta ? hasta : addDays(hoy, rules.abreDias + 7),
    descansa: atencion.flatMap((turnos, i) => (turnos.length === 0 ? [i] : [])),
  };
}
```

En `src/app/panel/clases/actions.ts`, junto a los imports y después de `alumnaDeLaClaseAction`:

```ts
import { ventanaDeDias } from '@/lib/panel/clases/ventana';
```

```ts
/** Los días que Clases recorre en celular y cómo está cada uno (hoy, hasta dónde ven las alumnas, abiertos antes, armado). */
export async function ventanaDeDiasAction() {
  return runEquipoRead(async (e) => ventanaDeDias(db, e, new Date()));
}
```

- [ ] **Paso 9: Correr.** `P test tests/clases-ventana.test.ts tests/equipo-dia.test.ts` → PASAN.

- [ ] **Paso 10: Las dos pruebas que importan las acciones.** `tests/equipo-acciones.test.ts` (`await import('@/app/panel/clases/actions')`, renglón ≈40) y `tests/equipo-acciones-ajustes.test.ts` (≈50) importan `actions.ts`, que ahora trae `ventana.ts` con `server-only`: en cada una, junto a sus otros `vi.mock` (ya importan `vi`), sumar `vi.mock('server-only', () => ({}));`. `P test tests/equipo-acciones.test.ts tests/equipo-acciones-ajustes.test.ts` → PASAN sin otro cambio. (`git grep -ln "app/panel/clases/actions" -- tests`: si sale otra prueba sin esa línea, se le suma igual y se dice.)

- [ ] **Paso 11: tsc y lint.** `P exec tsc --noEmit -p .`: cada objeto literal tipado `ClaseEquipo` que falle (buscar con `git grep -n "ClaseEquipo" -- src tests`; el muestrario de A9 y las lecturas del Inicio son los probables) lleva `cancelada: null` y `ofreceLugar: false`. `P lint`. `P test` (la batería entera; fuera de las del paso 10, ninguna otra prueba cambia).

- [ ] **Paso 12: La red.** `P red panel` → 0 cambios (no cambia ninguna pantalla). `red alumna` no hace falta: `src/lib/equipo/dia.ts` solo lo usa el panel (`git grep -ln "lib/equipo/dia" -- src/app/alumna src/lib/alumna` → nada); se corre antes de unir a `reservas-2`, como pide la ruta.

- [ ] **Paso 13: Commit.** `git add src/lib/equipo/dia.ts src/lib/panel/clases/ventana.ts src/app/panel/clases/actions.ts tests/equipo-dia.test.ts tests/clases-ventana.test.ts tests/equipo-acciones.test.ts tests/equipo-acciones-ajustes.test.ts` (y los archivos del paso 11) · `git commit -m "Clases: la clase dice quién la canceló y cómo (del día, la mañana o la tarde) y la ventana de días que recorre Clases, sin migración"`.

---

### Tarea B2: encender Clases, la dirección, el esqueleto, las hojas vacías y los datos de prueba

Spec: 3 (estados), 4 (registros del menú; «dónde estás» con columna derecha), 6.2 (direcciones de Clases, contrato con el Inicio). Dibujo: — (esqueleto; los valores van en B3 a B6). De la 3d: `PARTES`/`partesDe` (3.2, `src/components/shell/nav-items.ts:692` del plan de la 3d), el buscador que suma Clases con `existe` (5.21), `ConLado` (5.1), `NoAccess` (5.14), `EmptyState` (4.6). De la parte A: `Forma` (A1), `useHijaAbierta` y `Miga` (A5). De la 2b (`7a19ac2`): `semanaAction`, `claseAction`, `diaAction` (`src/app/panel/clases/actions.ts:67-87`); `turnoDe`, `Turno` (`src/lib/booking/turno.ts:6-10`); `NO_ENCONTRADA` (`src/lib/equipo/acceso.ts`, `git grep -n NO_ENCONTRADA`). De `reservas-2`: `hrefDelDia`, `hrefDeClase` (`src/lib/equipo/inicio/enlaces.ts:7-8`), `permisosParaLeer` (`src/lib/equipo/sesion.ts:19`), `listGallery` y `getPhotoStorage` (como `src/app/panel/page.tsx:6`). Depende de: A9 unida y B1 unida a `reservas-panel-clases` (`page.tsx` importa `ventanaDeDiasAction`; `contexto.ts`, `clases-vista.tsx` y `dia.ts`, el tipo `VentanaDeDias`; `dia.ts` usa `ClaseEquipo.cancelada`: sin B1 no pasan `tsc` ni el navegador). La tanda B-1 queda «B1, y luego B2». Para ganar tiempo, los pasos puros (1 a 5) se pueden escribir a la vez que B1; del 6 en adelante, después de unir B1.

**Files:**
- Modify: `src/components/shell/nav-items.ts` (Clases `existe: true`), `tests/nav.test.ts`
- Create: `src/lib/panel/clases/direccion.ts`, `src/lib/panel/clases/dia.ts`, `src/lib/panel/hojas.ts` (puros); `tests/clases-direccion.test.ts`, `tests/clases-dia.test.ts`, `tests/panel-hojas.test.ts`
- Create: `src/app/panel/clases/page.tsx`, `loading.tsx`, `error.tsx`, `clases-vista.tsx`, `contexto.ts`, `hojas.tsx`, `tropiezo.tsx` (el tropiezo de una vista, con acción; **no es** el `Tropiezo` de A1, que va dentro de una hoja: se importa siempre de `./tropiezo`)
- Create (vacíos, cada uno lo llena su tarea): `vista-dia.tsx` (B3), `dias-celular.tsx` (B4), `vista-clase.tsx` (B5), `vista-semana.tsx` (B6), `hoja-agregar.tsx` (B7), `hoja-alumna.tsx` (B8), `hoja-reservar-clases.tsx` (B9), `hoja-cancelar-clase.tsx` (B10), `hoja-mover.tsx` (B11), `hoja-cerrar-dia.tsx` (B12), `hoja-abrir-ya.tsx` (B4)
- Modify: `scripts/e2e-prepare.ts`, `tests/e2e/preparar.setup.ts`, `tests/e2e/helpers.ts`
- Create: `tests/e2e/clases-direcciones.spec.ts`, `tests/clases-pagina.test.tsx` («Sin acceso»)
- Modify (solo si cambian por Clases encendida o por las cuentas nuevas, paso 14): las pruebas del panel que cuentan el menú, la barra o las cuentas, cada cambio con un comentario «B2»

**Por decidir al empezar B2** (revisión de A5, 2026-12-09; el código de abajo aún no lo trae: se decide, se cambia en los pasos 10 a 13 y se dice en el commit):

- **(a) El día, montado siempre en el mismo lugar del árbol.** `ClasesVista` (paso 10) cambia la raíz al abrir o cerrar una clase: `<div>` sin clase, `<ConLado>` con ella. React desmonta el día y lo monta de nuevo: la tarjeta que se tocó ya no existe y, al cerrar, el foco no regresa a ella (`enfocarAlCerrar`, A5, cae en `#contenido`); también se pierde lo que el día tuviera en su estado. Salida: una sola raíz con y sin clase, como `AlumnasVista` (plan de Alumnas, tarea 5), donde solo cambian las clases de CSS y se suma la columna. Se prueba en B3, que ya pinta las tarjetas: abrir una clase, cerrarla, y el foco está en su tarjeta.
- **(b) Al entrar directo con `&clase=`, el HTML sale como si no hubiera hija.** `useHijaAbierta` avisa en un efecto, que no corre en el servidor: en celular llega la cabecera con la campana y en computadora falta «dónde estás», y las dos brincan al hidratarse. Salida: que `HijaAbiertaProvider` (A5) lea `usePathname` y `useSearchParams` y, si la dirección trae una hija (`/panel/clases` con `clase`), ponga una **provisional** con sus migas («Clases» o «Mis clases» según el permiso, y «La clase») y su propio `alCerrar` (`replace` al día), hasta que la pantalla diga la suya. No cuenta con `vista=semana` (ahí no hay clase abierta). Entonces `useHijaAbierta(null)` deja de ser «no digo nada» y pasa a ser «ya miré y no hay»: quita la provisional (una clase que esta persona no ve abre solo el día). Alumnas tiene lo mismo con `&alumna=`: lo que se decida vale para las dos.

- [ ] **Paso 1: Leer Next.js 16.** En `node_modules/next/dist/docs/01-app/`: `searchParams` (es una promesa), `loading.js`, `error.js` (firma de las props: si `reset` cambió de nombre, se usa el nuevo) y `redirect` desde un componente de servidor.

- [ ] **Paso 2: Las pruebas que fallan de lo puro.** `tests/clases-direccion.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { hrefDeClase, hrefDelDia } from '@/lib/equipo/inicio/enlaces';
import { hrefClases, leerDireccion, lunesDe } from '@/lib/panel/clases/direccion';

const HOY = '2026-12-09';
const ID = '3f2c1a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

describe('la dirección de Clases (spec 6.2; contrato con el Inicio)', () => {
  it('sin nada: hoy, el día y ninguna clase', () => {
    expect(leerDireccion({}, HOY)).toEqual({ dia: HOY, clase: null, vista: 'dia', semana: null });
  });
  it('una fecha inválida abre hoy', () => {
    for (const d of ['2026-02-31', 'mañana', '2026-1-5', '', '2026-12-09T00:00']) expect(leerDireccion({ dia: d }, HOY).dia).toBe(HOY);
  });
  it('la clase solo si parece un id', () => {
    expect(leerDireccion({ clase: ID }, HOY).clase).toBe(ID);
    expect(leerDireccion({ clase: '1 or 1=1' }, HOY).clase).toBeNull();
  });
  it('la vista es «semana» o «dia»; la semana, solo un lunes', () => {
    expect(leerDireccion({ vista: 'semana', semana: '2026-12-07' }, HOY)).toMatchObject({ vista: 'semana', semana: '2026-12-07' });
    expect(leerDireccion({ vista: 'semana', semana: '2026-12-08' }, HOY).semana).toBeNull();
    expect(leerDireccion({ vista: 'mes' }, HOY).vista).toBe('dia');
  });
  it('un parámetro repetido toma el primero', () => {
    expect(leerDireccion({ dia: ['2026-12-10', '2026-12-11'] }, HOY).dia).toBe('2026-12-10');
  });
  it('contrato: el día y la clase dan la misma dirección que el Inicio, y se leen igual', () => {
    expect(hrefClases({ dia: '2026-12-10' })).toBe(hrefDelDia('2026-12-10'));
    expect(hrefClases({ dia: '2026-12-10', clase: ID })).toBe(hrefDeClase({ id: ID, localDate: '2026-12-10' }));
    const sp = Object.fromEntries(new URL(hrefDeClase({ id: ID, localDate: '2026-12-10' }), 'http://x').searchParams);
    expect(leerDireccion(sp, HOY)).toEqual({ dia: '2026-12-10', clase: ID, vista: 'dia', semana: null });
  });
  it('la semana solo suma (duda 10)', () => {
    expect(hrefClases({ vista: 'semana', semana: '2026-12-07' })).toBe('/panel/clases?vista=semana&semana=2026-12-07');
    expect(hrefClases({ vista: 'semana' })).toBe('/panel/clases?vista=semana');
    expect(hrefClases({})).toBe('/panel/clases');
  });
  it('el lunes de una fecha', () => {
    expect(lunesDe('2026-12-09')).toBe('2026-12-07');
    expect(lunesDe('2026-12-13')).toBe('2026-12-07');
    expect(lunesDe('2026-12-07')).toBe('2026-12-07');
  });
});
```

`tests/clases-dia.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  cierreDelDia, clasesALaVista, elDia, estadoDelDia, fraseVacio, juntar, mesDe, nombreDeClase, puedeVerClases,
  quienCerro, rangoDeSemana, sePuedeAbrir, turnosDe,
} from '@/lib/panel/clases/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

const can = (origen: 'clase' | 'dia' | 'manana' | 'tarde' | 'horario', por: string | null = 'Ximena') => ({ cancelada: { origen, por } });
const vive = { cancelada: null };

describe('lo puro del día de Clases', () => {
  it('turnos: la mañana antes de las 14:00, sin turnos vacíos', () => {
    expect(turnosDe([{ time: '08:00' }, { time: '09:00' }, { time: '18:00' }])).toEqual([
      { turno: 'manana', clases: [{ time: '08:00' }, { time: '09:00' }] },
      { turno: 'tarde', clases: [{ time: '18:00' }] },
    ]);
    expect(turnosDe([{ time: '13:59' }]).map((t) => t.turno)).toEqual(['manana']);
    expect(turnosDe([{ time: '14:00' }]).map((t) => t.turno)).toEqual(['tarde']);
  });
  it('cómo se cerró el día', () => {
    expect(cierreDelDia([vive, can('clase')])).toBeNull();
    expect(cierreDelDia([vive, can('tarde')])).toBe('tarde');
    expect(cierreDelDia([can('manana'), vive])).toBe('manana');
    expect(cierreDelDia([can('dia')])).toBe('dia');
    expect(cierreDelDia([can('manana'), can('tarde')])).toBe('dia');
  });
  it('lo cerrado no se pinta como clase; la cancelada sola sí, tachada', () => {
    expect(clasesALaVista([vive, can('clase'), can('tarde'), can('horario')])).toEqual([vive, can('clase'), can('horario')]);
  });
  it('quién cerró esa parte', () => {
    expect(quienCerro([vive, can('tarde', 'Ximena')], 'tarde')).toBe('Ximena');
    expect(quienCerro([can('dia', null)], 'dia')).toBeNull();
  });
  it('el vacío, con sus textos exactos (abrir6)', () => {
    expect(fraseVacio({ pasado: false, esCoach: false, descansa: false, nombreDia: 'martes' })).toEqual({ titulo: 'No hay clases este día', texto: 'Elige otro día arriba.' });
    expect(fraseVacio({ pasado: true, esCoach: false, descansa: false, nombreDia: 'martes' }).titulo).toBe('No hubo clases este día');
    expect(fraseVacio({ pasado: false, esCoach: true, descansa: false, nombreDia: 'martes' }).titulo).toBe('No das clases este día');
    expect(fraseVacio({ pasado: true, esCoach: true, descansa: false, nombreDia: 'martes' }).titulo).toBe('No diste clases este día');
    expect(fraseVacio({ pasado: false, esCoach: false, descansa: true, nombreDia: 'domingo' }).texto).toBe('El domingo el estudio descansa.');
  });
  it('nombres y fechas en palabras', () => {
    expect(nombreDeClase({ localDate: '2026-12-08', time: '08:00' })).toBe('Martes 8 AM');
    expect(nombreDeClase({ localDate: '2026-12-08', time: '18:30' })).toBe('Martes 6:30 PM');
    expect(elDia('2026-12-17')).toBe('jueves 17');
    expect(mesDe('2026-11-30')).toBe('Noviembre 2026');
    expect(rangoDeSemana('2026-12-07')).toBe('7 – 13 de diciembre');
    expect(rangoDeSemana('2026-11-30')).toBe('30 de noviembre – 6 de diciembre');
    expect(juntar(['a'])).toBe('a');
    expect(juntar(['a', 'b'])).toBe('a y b');
    expect(juntar(['a', 'b', 'c'])).toBe('a, b y c');
  });
  it('cómo está un día', () => {
    const v = { hoy: '2026-12-09', vistaHasta: '2026-12-16', abiertosAntes: ['2026-12-19'] };
    expect(['2026-12-08', '2026-12-09', '2026-12-16', '2026-12-17', '2026-12-19'].map((f) => estadoDelDia(f, v))).toEqual(['pasado', 'hoy', 'abierto', 'sinAbrir', 'abierto']);
  });
  it('quién ve Clases', () => {
    expect(puedeVerClases(new Set<PermissionKey>(['clases.ver_propias']))).toBe(true);
    expect(puedeVerClases(new Set<PermissionKey>(['alumnas.ver']))).toBe(false);
  });
  it('se puede abrir hasta lo armado, y no después (el servidor rechaza o salta esos días)', () => {
    const v = { armadoHasta: '2026-12-23' };
    expect(['2026-12-17', '2026-12-23', '2026-12-24'].map((f) => sePuedeAbrir(f, v))).toEqual([true, true, false]);
  });
});
```

- [ ] **Paso 3: Correr.** `P test tests/clases-direccion.test.ts tests/clases-dia.test.ts` → FALLAN: no existen los módulos.

- [ ] **Paso 4: Lo puro.** `src/lib/panel/clases/direccion.ts`:

```ts
import { addDays, isRealDate, weekdayOf } from '@/lib/booking/time';

/*
 * La dirección de Clases (spec 6.2). `?dia=` y `&clase=` son un contrato con el Inicio (`hrefDelDia`, `hrefDeClase` en
 * src/lib/equipo/inicio/enlaces.ts): se guardan en los avisos de la coach y no se cambian. `&vista=semana&semana=<lunes>`
 * es nuevo y solo suma. Lo que no se entiende se ignora: una fecha inválida es hoy.
 */
export type DireccionClases = { dia: string; clase: string | null; vista: 'dia' | 'semana'; semana: string | null };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** El lunes de la semana de esa fecha (0 = lunes, como `weekdayOf`). */
export const lunesDe = (fecha: string) => addDays(fecha, -weekdayOf(fecha));

export function leerDireccion(sp: Record<string, string | string[] | undefined>, hoy: string): DireccionClases {
  const dia = primero(sp.dia);
  const clase = primero(sp.clase);
  const semana = primero(sp.semana);
  return {
    dia: dia && isRealDate(dia) ? dia : hoy,
    clase: clase && ID.test(clase) ? clase : null,
    vista: primero(sp.vista) === 'semana' ? 'semana' : 'dia',
    semana: semana && isRealDate(semana) && weekdayOf(semana) === 0 ? semana : null,
  };
}

/** Para `{ dia }` y `{ dia, clase }` da lo mismo que `hrefDelDia` y `hrefDeClase` (se prueba). */
export function hrefClases(d: Partial<DireccionClases>): string {
  const p: string[] = [];
  if (d.dia) p.push(`dia=${d.dia}`);
  if (d.clase) p.push(`clase=${d.clase}`);
  if (d.vista === 'semana') {
    p.push('vista=semana');
    if (d.semana) p.push(`semana=${d.semana}`);
  }
  return p.length > 0 ? `/panel/clases?${p.join('&')}` : '/panel/clases';
}
```

`src/lib/panel/clases/dia.ts` (el título del día, «Hoy, miércoles 9» o «Jueves 10», no va aquí: es `diaDeLaClase(fecha, hoy)` de `src/lib/panel/reservar.ts`, A8; puro: llega al navegador; solo tipos de `src/lib/equipo/*` y de `./ventana`; `@/lib/booking/turno` no importa nada, se revisa con `git grep -n "^import" -- src/lib/booking/turno.ts` → 0):

```ts
import { addDays, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { VentanaDeDias } from './ventana';

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
/** Lo que dicen los botones de los días (`.d-dias em`). */
export const DIAS_CORTOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'] as const;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const numero = (fecha: string) => Number(fecha.slice(8, 10));
const mes = (fecha: string) => MESES[Number(fecha.slice(5, 7)) - 1];

export const puedeVerClases = (p: ReadonlySet<PermissionKey>) => p.has('clases.ver_todas') || p.has('clases.ver_propias');

/** «martes». */
export const nombreDelDia = (fecha: string) => DIAS[weekdayOf(fecha)];
/** «jueves 17»: para «¿Abrir ya el jueves 17?», «Se abre el jueves 17». */
export const elDia = (fecha: string) => `${DIAS[weekdayOf(fecha)]} ${numero(fecha)}`;
/** «Diciembre 2026»: el mes de arriba en celular. */
export const mesDe = (fecha: string) => `${mayuscula(mes(fecha))} ${fecha.slice(0, 4)}`;
/** «7 – 13 de diciembre» (de lunes a domingo), o «30 de noviembre – 6 de diciembre». */
export function rangoDeSemana(lunes: string): string {
  const dom = addDays(lunes, 6);
  return mes(lunes) === mes(dom) ? `${numero(lunes)} – ${numero(dom)} de ${mes(dom)}` : `${numero(lunes)} de ${mes(lunes)} – ${numero(dom)} de ${mes(dom)}`;
}
/** «a», «a y b», «a, b y c». */
export const juntar = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** «Martes 8 AM»: el último paso de «dónde estás» (spec 4). */
export function nombreDeClase(c: Pick<ClaseEquipo, 'localDate' | 'time'>): string {
  const [h, m] = c.time.split(':').map(Number);
  return `${mayuscula(DIAS[weekdayOf(c.localDate)])} ${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

export type EstadoDelDia = 'pasado' | 'hoy' | 'abierto' | 'sinAbrir';
/** Ya pasó, es hoy, las alumnas ya lo ven o todavía no (de hoy a `vistaHasta`, más los abiertos antes). */
export function estadoDelDia(fecha: string, v: Pick<VentanaDeDias, 'hoy' | 'vistaHasta' | 'abiertosAntes'>): EstadoDelDia {
  if (fecha < v.hoy) return 'pasado';
  if (fecha === v.hoy) return 'hoy';
  return fecha <= v.vistaHasta || v.abiertosAntes.includes(fecha) ? 'abierto' : 'sinAbrir';
}

/**
 * Si un día que aún no ven se puede abrir ya: solo hasta lo armado. El servidor (`abrirDia`, `abrirSemana` en
 * src/lib/booking/abrir-dias.ts) rechaza o salta los días después de `armadoHasta`. Lo usan el «Abrir ya» del día (B3), la
 * hoja (B4) y la semana (B6: `porAbrir` y el «Abrir ya» de cada día; `semana.ts` lo importa de `./dia`).
 */
export const sePuedeAbrir = (fecha: string, v: Pick<VentanaDeDias, 'armadoHasta'>) => fecha <= v.armadoHasta;

/** La mañana y la tarde (se parte a las 14:00, `turnoDe`), en orden y sin turnos vacíos. */
export function turnosDe<T extends { time: string }>(clases: readonly T[]): { turno: Turno; clases: T[] }[] {
  return (['manana', 'tarde'] as const).map((turno) => ({ turno, clases: clases.filter((c) => turnoDe(c.time) === turno) })).filter((t) => t.clases.length > 0);
}

type ConCancelada = Pick<ClaseEquipo, 'cancelada'>;
const DE_CIERRE = new Set(['dia', 'manana', 'tarde']);
const esDeCierre = (c: ConCancelada) => c.cancelada !== null && DE_CIERRE.has(c.cancelada.origen);

/** Lo que se pinta como clase: una cerrada con el día, la mañana o la tarde no; una cancelada sola sí, tachada (spec 6.2). */
export const clasesALaVista = <T extends ConCancelada>(clases: readonly T[]) => clases.filter((c) => !esDeCierre(c));

/** Si se cerró el día, la mañana o la tarde (con las dos partes cerradas, el día). */
export function cierreDelDia(clases: readonly ConCancelada[]): 'dia' | 'manana' | 'tarde' | null {
  const o = new Set(clases.filter(esDeCierre).map((c) => c.cancelada!.origen));
  if (o.has('dia') || (o.has('manana') && o.has('tarde'))) return 'dia';
  return o.has('manana') ? 'manana' : o.has('tarde') ? 'tarde' : null;
}

/** El nombre de quien cerró esa parte (`dia`: cualquiera de las tres); `null`, el estudio. */
export function quienCerro(clases: readonly ConCancelada[], parte: 'dia' | 'manana' | 'tarde'): string | null {
  const c = clases.find((x) => esDeCierre(x) && (parte === 'dia' || x.cancelada!.origen === parte));
  return c?.cancelada?.por ?? null;
}

/** Los textos del día sin clases (abrir6, el domingo; spec 6.2, «Vacío»). */
export function fraseVacio(o: { pasado: boolean; esCoach: boolean; descansa: boolean; nombreDia: string }): { titulo: string; texto: string } {
  const titulo = o.esCoach ? (o.pasado ? 'No diste clases este día' : 'No das clases este día') : o.pasado ? 'No hubo clases este día' : 'No hay clases este día';
  return { titulo, texto: o.descansa ? `El ${o.nombreDia} el estudio descansa.` : 'Elige otro día arriba.' };
}
```

- [ ] **Paso 5: Correr.** `P test tests/clases-direccion.test.ts tests/clases-dia.test.ts` → PASAN.

- [ ] **Paso 6: Encender Clases (prueba que falla primero).** En `tests/nav.test.ts` sumar:

```ts
it('Clases ya tiene pantalla: sale a quien ve clases y dice «Mis clases» a quien solo ve las suyas (plan de Hoy y Clases, B2)', () => {
  expect(partesDe(new Set<PermissionKey>(['clases.ver_todas'])).map((p) => p.etiqueta)).toEqual(['Inicio', 'Clases', 'Cuenta']);
  const coach = partesDe(new Set<PermissionKey>(['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']));
  expect(coach.map((p) => p.etiqueta)).toEqual(['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta']);
  expect(barraDe(coach).barra.map((p) => p.etiqueta)).toEqual(['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta']);
});
```

`P test tests/nav.test.ts` → FALLA (Clases tiene `existe: false`). En `src/components/shell/nav-items.ts`, la entrada `clases` pasa a `existe: true`. Correr otra vez: falla también lo que la 3.2 fijó «Clases no sale» (sus pruebas de los renglones 501-519 y 538-557 de su plan): en cada lista esperada con permisos de clases se suma `'Clases'` (o `'Mis clases'`) después de `'Inicio'`, y la barra de Gerencia y Recepción queda `['Inicio', 'Clases', 'Ajustes', 'Cuenta']` y `mas` queda `[]` hasta que Alumnas exista (con la plantilla `duena`, `7a19ac2:src/lib/permissions/catalog.ts:71-78`, y Alumnas con `existe: false`, las dos tienen 4 partes, y con 4 o menos `barraDe` las pone todas: plan de la 3d, ≈724-727). Se cambian solo esas expectativas, cada una con un comentario «B2: Clases ya tiene pantalla». → PASA. Correr también la prueba del buscador de la 5.21 (`git grep -ln "destinosDeBusqueda" -- tests`): Clases ahora entra después de Inicio; se ajusta igual.

- [ ] **Paso 7: El contexto y las hojas.** Primero lo puro, con su prueba (lo usa también el plan de Alumnas, tarea 5). `tests/panel-hojas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { abrirHoja, cerrarHoja, type EstadoDeHojas } from '@/lib/panel/hojas';

const NADA: EstadoDeHojas<string> = { hoja: null, abierta: false, vez: 0 };

describe('una hoja abierta a la vez', () => {
  it('cada apertura cuenta; al cerrar se queda pintada, con la misma `vez`', () => {
    const una = abrirHoja(NADA, 'agregar');
    expect(una).toEqual({ hoja: 'agregar', abierta: true, vez: 1 });
    expect(cerrarHoja(una, 1)).toEqual({ hoja: 'agregar', abierta: false, vez: 1 });
    expect(abrirHoja(cerrarHoja(una, 1), 'agregar').vez).toBe(2);
  });
  it('se cerró mientras guardaba y se abrió otra: el cierre de la primera no cierra la segunda', () => {
    const primera = abrirHoja(NADA, 'mover');
    const segunda = abrirHoja(cerrarHoja(primera, primera.vez), 'cancelar-clase');
    // El servidor contesta tarde y la primera llama su `onOpenChange(false)`.
    expect(cerrarHoja(segunda, primera.vez)).toBe(segunda);
    expect(cerrarHoja(segunda, segunda.vez).abierta).toBe(false);
  });
});
```

`P test tests/panel-hojas.test.ts` → FALLA: no existe. `src/lib/panel/hojas.ts`:

```ts
/** Las hojas de una pantalla del panel: cuál, si está a la vista y qué apertura es (`vez`, la `key` de la hoja). */
export type EstadoDeHojas<H> = { hoja: H | null; abierta: boolean; vez: number };

export const abrirHoja = <H>(e: EstadoDeHojas<H>, hoja: H): EstadoDeHojas<H> => ({ hoja, abierta: true, vez: e.vez + 1 });

/** Cierra la apertura `vez`. Si ya no es la actual (guardaba, la cerraron y se abrió otra), no hace nada. */
export const cerrarHoja = <H>(e: EstadoDeHojas<H>, vez: number): EstadoDeHojas<H> => (e.abierta && e.vez === vez ? { ...e, abierta: false } : e);
```

→ PASA. Después, `src/app/panel/clases/contexto.ts` (las hojas importan de aquí y no de `hojas.tsx`, para que no haya ciclo entre `hojas.tsx` y cada `hoja-*.tsx`):

```ts
'use client';

import { createContext, useContext } from 'react';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { DireccionClases } from '@/lib/panel/clases/direccion';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';

export type ParteDelDia = 'dia' | 'manana' | 'tarde';

/** Lo que se abre encima en Clases. «Abrir ya toda la semana» no es hoja: la semana (B6) llama la acción y avisa «Listo». */
export type HojaDeClases =
  | { tipo: 'agregar'; dia: string; hora?: string }
  /** `paso`: en computadora, desde la lista (B8), directo a ese paso con lo que ya se leyó. */
  | { tipo: 'alumna'; clase: ClaseEquipo; reserva: ReservaEquipo; paso?: { cual: 'cancelar' | 'cambiar'; datos: AlumnaDeLaClase } }
  | { tipo: 'reservar'; dia: string; clase?: ClaseEquipo }
  | { tipo: 'cancelar-clase'; clase: ClaseEquipo }
  | { tipo: 'mover'; clase: ClaseEquipo }
  | { tipo: 'coach'; clase: ClaseEquipo }
  | { tipo: 'cerrar-dia'; dia: string }
  | { tipo: 'reabrir'; dia: string; parte: ParteDelDia }
  | { tipo: 'abrir-ya'; dia: string };

/** Lo que recibe cada hoja: la suya, si está abierta y cómo cerrarla (la `HojaD33` de A1 usa estos dos nombres). */
export type PropsDeHoja<T extends HojaDeClases['tipo']> = { hoja: Extract<HojaDeClases, { tipo: T }>; open: boolean; onOpenChange: (open: boolean) => void };

/**
 * Lo común a todo Clases: los permisos de la persona (los vuelve a revisar el servidor), la ventana de días, el día de la
 * dirección, el nombre de la parte («Clases» o «Mis clases») e `ir`, que cambia la dirección sin perder el lugar; `yendo`
 * mientras llega la pantalla nueva (las vistas enseñan su forma de cargando). Las clases se abren con `abrirClase` (nunca
 * con `ir({ clase })` ni con un `Link` que haga push sin marcar) y se cierran con `cerrarClase`: así la ✕, el gesto, el
 * primer paso de «dónde estás» y Atrás dejan lo mismo, el día (contrato de A5).
 */
export type ContextoDeClases = {
  permisos: ReadonlySet<PermissionKey>;
  ventana: VentanaDeDias;
  dia: string;
  titulo: 'Clases' | 'Mis clases';
  ir: (d: Partial<DireccionClases>) => void;
  /** Abre esa clase del día de la dirección (push, y recuerda que se abrió aquí; con otra ya abierta, la cambia en su lugar). */
  abrirClase: (id: string) => void;
  /** `router.back()` si la clase se abrió desde el día en esta visita; si se llegó directo, `router.replace(<el día>)`. */
  cerrarClase: () => void;
  yendo: boolean;
};

export const Contexto = createContext<ContextoDeClases | null>(null);
export const Hojas = createContext<{ abrir: (h: HojaDeClases) => void; cerrar: () => void } | null>(null);

export function useContextoDeClases(): ContextoDeClases {
  const c = useContext(Contexto);
  if (!c) throw new Error('useContextoDeClases va dentro de ClasesVista.');
  return c;
}

export function useHojasDeClases() {
  const h = useContext(Hojas);
  if (!h) throw new Error('useHojasDeClases va dentro de ClasesVista.');
  return h;
}
```

`src/app/panel/clases/hojas.tsx`:

```tsx
'use client';

import { useMemo, useState } from 'react';
import { abrirHoja, cerrarHoja, type EstadoDeHojas } from '@/lib/panel/hojas';
import { Contexto, Hojas, type ContextoDeClases, type HojaDeClases } from './contexto';
import { HojaAbrirYa } from './hoja-abrir-ya';
import { HojaAgregar } from './hoja-agregar';
import { HojaAlumna } from './hoja-alumna';
import { HojaCancelarClase } from './hoja-cancelar-clase';
import { HojaCerrarDia } from './hoja-cerrar-dia';
import { HojaMover } from './hoja-mover';
import { HojaReservarClases } from './hoja-reservar-clases';

export { useContextoDeClases, useHojasDeClases, type HojaDeClases } from './contexto';

/**
 * Las hojas de Clases: una abierta a la vez (`src/lib/panel/hojas.ts`). Al cerrar se queda pintada (con `open` en falso) hasta que se abre otra, para
 * que su salida se vea; cada tarea llena solo el archivo de la suya. `vez` cuenta las aperturas y es la `key` de cada hoja:
 * al abrir otra vez nace de nuevo (sin lo escrito ni la lectura de la vez anterior, porque `useLectura` guarda la última
 * en su estado); al cerrar no cambia, y la hoja baja con lo que tenía (revisión B2, B7-3). Cada hoja cierra solo su `vez`:
 * si se cerró mientras guardaba y ya se abrió otra, su cierre tardío no cierra la nueva.
 */
export function HojasDeClasesProvider({ contexto, children }: { contexto: ContextoDeClases; children: React.ReactNode }) {
  const [estado, setEstado] = useState<EstadoDeHojas<HojaDeClases>>({ hoja: null, abierta: false, vez: 0 });
  const valor = useMemo(
    () => ({
      abrir: (h: HojaDeClases) => setEstado((e) => abrirHoja(e, h)),
      cerrar: () => setEstado((e) => cerrarHoja(e, e.vez)),
    }),
    [],
  );
  const { hoja, abierta, vez } = estado;
  // `vez` es la de este pintado: la hoja que sigue guardando conserva el suyo, aunque ya se haya abierto otra.
  const cambio = (open: boolean) => {
    if (!open) setEstado((e) => cerrarHoja(e, vez));
  };
  return (
    <Contexto.Provider value={contexto}>
      <Hojas.Provider value={valor}>
        {children}
        {hoja?.tipo === 'agregar' && <HojaAgregar key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'alumna' && <HojaAlumna key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'reservar' && <HojaReservarClases key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'cancelar-clase' && <HojaCancelarClase key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {(hoja?.tipo === 'mover' || hoja?.tipo === 'coach') && <HojaMover key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {(hoja?.tipo === 'cerrar-dia' || hoja?.tipo === 'reabrir') && <HojaCerrarDia key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'abrir-ya' && <HojaAbrirYa key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
      </Hojas.Provider>
    </Contexto.Provider>
  );
}
```

Cada hoja vacía (siete archivos, todos con esta forma; cambian el nombre, el tipo y la tarea):

```tsx
'use client';

import type { PropsDeHoja } from './contexto';

/** «Agregar una clase» (bloque 6, `abrir6`; spec 6.2). La llena la tarea B7: hasta entonces no pinta nada. */
export function HojaAgregar(props: PropsDeHoja<'agregar'>) {
  void props;
  return null;
}
```

Los otros: `HojaAlumna` (`'alumna'`, B8), `HojaReservarClases` (`'reservar'`, B9), `HojaCancelarClase` (`'cancelar-clase'`, B10), `HojaMover` (`'mover' | 'coach'`, B11), `HojaCerrarDia` (`'cerrar-dia' | 'reabrir'`, B12), `HojaAbrirYa` (`'abrir-ya'`, B4).

- [ ] **Paso 8: El tropiezo (vacío y error de cada vista).** `src/app/panel/clases/tropiezo.tsx` (dibujo `c-tro`, `libre-c.css:43-48`; `tropiezo()` en `p1-linea.js:60-67`). El `Tropiezo` de A1 (`hoja-d33.tsx`) es el de dentro de la hoja (`p1-linea.css:19`: relleno 4 0, `h3`, sin botón ni `role="alert"`): este es el de la pantalla (relleno 44 24, `h2`, con botón y alerta). Los valores son los mismos que los de A1 (ícono 34 de trazo 1.5, título 21/1.2 en `font-heading`, texto 15 de 320 en `text-muted-ink`) y el botón va 8 más abajo (`.c-bt{margin-top:8px}`):

```tsx
'use client';

import { WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Un vacío o un aviso al centro: ícono, título, a lo más un renglón y a lo más un botón (spec 3; `c-tro`). */
export function Tropiezo({ icono, titulo, texto, accion, alerta, className }: { icono: React.ReactNode; titulo: string; texto?: string; accion?: React.ReactNode; alerta?: boolean; className?: string }) {
  return (
    <div role={alerta ? 'alert' : undefined} className={cn('flex flex-col items-center gap-2 px-6 py-11 text-center [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5] [&>svg]:text-em', className)}>
      {icono}
      <h2 className="font-heading text-[1.3125rem] leading-[1.2] font-normal">{titulo}</h2>
      {texto && <p className="max-w-[20rem] text-[0.9375rem] text-muted-ink">{texto}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}

/** «No pudimos cargar …» con «Intentar de nuevo», que vuelve a pedir la pantalla (spec 3). */
export function ErrorAlCargar({ que }: { que: 'las clases' | 'la lista' | 'la semana' }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo={`No pudimos cargar ${que}`}
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={() => empezar(() => router.refresh())}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
```

- [ ] **Paso 9: Las vistas vacías.** Cada una deja su raíz con su marca (`data-vista` y su dato): la prueba del contrato (paso 13) las busca desde ya, y **la tarea que la llena conserva la raíz con esas marcas**.

`src/app/panel/clases/vista-dia.tsx`:

```tsx
'use client';

import type { ClaseEquipo } from '@/lib/equipo/dia';

export type VistaDiaProps = { dia: string; clases: ClaseEquipo[] | null; error: string | null; claseAbierta: string | null };

/** El día (celular p1; computadora p3, a la izquierda). La llena B3. */
export function VistaDia({ dia }: VistaDiaProps) {
  return <section data-vista="dia" data-dia={dia} aria-label="El día" />;
}
```

`dias-celular.tsx`: `export type DiasCelularProps = { dia: string };` y `export function DiasCelular({ dia }: DiasCelularProps) { return <div data-vista="dias" data-dia={dia} />; }` (la llena B4).

`vista-clase.tsx`: `export type VistaClaseProps = { clase: ClaseEquipo | null; error: string | null; alCerrar: () => void };` y `export function VistaClase({ clase }: VistaClaseProps) { return <section data-vista="clase" data-clase={clase?.id ?? ''} aria-label="La clase" />; }` (la llena B5).

`vista-semana.tsx`: `export type VistaSemanaProps = { semana: SemanaEquipo | null; error: string | null; lunes: string; dia: string; foto: string | null };` y `export function VistaSemana({ lunes }: VistaSemanaProps) { return <section data-vista="semana" data-semana={lunes} aria-label="La semana" />; }` (la llena B6; `import type { SemanaEquipo } from '@/lib/equipo/semana'`).

- [ ] **Paso 10: `ClasesVista`.** `src/app/panel/clases/clases-vista.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useTransition } from 'react';
import { ConLado } from '@/components/kit/con-lado';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { SemanaEquipo } from '@/lib/equipo/semana';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { nombreDeClase } from '@/lib/panel/clases/dia';
import { hrefClases, lunesDe, type DireccionClases } from '@/lib/panel/clases/direccion';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';
import { DiasCelular } from './dias-celular';
import { HojasDeClasesProvider } from './hojas';
import { VistaClase } from './vista-clase';
import { VistaDia } from './vista-dia';
import { VistaSemana } from './vista-semana';

/** Una lectura del servidor, ya sin el `ActionResult` (el mensaje del error es el del servidor). */
export type Leido<T> = { ok: true; data: T } | { ok: false; error: string };

export type ClasesVistaProps = {
  direccion: DireccionClases;
  ventana: VentanaDeDias;
  permisos: PermissionKey[];
  dia: Leido<ClaseEquipo[]>;
  /** La clase de `&clase=`; `null` si no hay o si esta persona no la ve (entonces solo el día: contrato del Inicio). */
  clase: Leido<ClaseEquipo> | null;
  /** Solo con `vista=semana`. */
  semana: Leido<SemanaEquipo> | null;
  /** La foto del estudio para la semana (la primera de la galería); sin foto, arena. */
  foto: string | null;
};

/**
 * Clases: decide qué se ve. Celular: los días que se recorren y el día; una clase abierta es pantalla hija (toma toda la
 * pantalla, «LÜMA» con la ✕). Computadora: el día y, con una clase, la clase a la derecha (`ConLado`); si no cabe (a 1024
 * con el menú abierto), la clase toma el lugar del día, como en celular. La semana es solo de computadora: en celular, con
 * `vista=semana`, sigue el día. Todo con CSS: una sola copia de cada vista, sin parpadeo al medir.
 */
export function ClasesVista({ direccion, ventana, permisos: lista, dia, clase, semana, foto }: ClasesVistaProps) {
  const router = useRouter();
  const [yendo, empezar] = useTransition();
  const permisos = useMemo(() => new Set(lista), [lista]);
  const titulo = permisos.has('clases.ver_todas') ? 'Clases' : 'Mis clases';
  const ir = (d: Partial<DireccionClases>) => empezar(() => router.push(hrefClases(d), { scroll: false }));
  const enSemana = direccion.vista === 'semana';
  const abierta = !enSemana && clase?.ok ? clase.data : null;
  // Contrato de A5 (madre, «Cómo funciona», punto 4): la clase vive en la dirección. Si se abrió desde el día en esta visita
  // (push), cerrar es `router.back()`; si se llegó directo (un aviso, el Inicio), `replace` al día. Así la ✕, el gesto, el
  // primer paso de «dónde estás» y Atrás dejan lo mismo, el día, sin una entrada de más.
  const abiertaAqui = useRef(false);
  useEffect(() => {
    if (!direccion.clase) abiertaAqui.current = false; // ya cerrada (también con Atrás)
  }, [direccion.clase]);
  const abrirClase = (id: string) => {
    const href = hrefClases({ dia: direccion.dia, clase: id });
    // Con otra clase ya abierta, se cambia en su lugar: cerrar sigue dejando el día (y no la clase de antes).
    if (direccion.clase) return empezar(() => router.replace(href, { scroll: false }));
    abiertaAqui.current = true;
    empezar(() => router.push(href, { scroll: false }));
  };
  const cerrarClase = () => {
    if (abiertaAqui.current) {
      abiertaAqui.current = false;
      router.back();
    } else empezar(() => router.replace(hrefClases({ dia: direccion.dia }), { scroll: false }));
  };
  useHijaAbierta(
    !enSemana && clase
      ? { migas: [{ etiqueta: titulo, href: hrefClases({ dia: direccion.dia }) }, { etiqueta: abierta ? nombreDeClase(abierta) : 'La clase' }], alCerrar: cerrarClase }
      : null,
  );
  const elDia = (
    <>
      <div className="lg:hidden">
        <DiasCelular dia={direccion.dia} />
      </div>
      <VistaDia dia={direccion.dia} clases={dia.ok ? dia.data : null} error={dia.ok ? null : dia.error} claseAbierta={abierta?.id ?? null} />
    </>
  );
  return (
    <HojasDeClasesProvider contexto={{ permisos, ventana, dia: direccion.dia, titulo, ir, abrirClase, cerrarClase, yendo }}>
      {enSemana ? (
        <>
          <div className="hidden lg:block">
            <VistaSemana
              semana={semana?.ok ? semana.data : null}
              error={semana && !semana.ok ? semana.error : null}
              lunes={direccion.semana ?? lunesDe(direccion.dia)}
              dia={direccion.dia}
              foto={foto}
            />
          </div>
          <div className="flex flex-col gap-4 lg:hidden">{elDia}</div>
        </>
      ) : clase ? (
        <ConLado ladoLabel="La clase" lado={<VistaClase clase={abierta} error={clase.ok ? null : clase.error} alCerrar={cerrarClase} />}>
          {/* Sin lugar para dos columnas, la clase toma el lugar del día (pantalla hija); el día se queda montado, oculto. */}
          <div className="hidden flex-col gap-4 @min-[56rem]:flex">{elDia}</div>
        </ConLado>
      ) : (
        <div className="flex flex-col gap-4">{elDia}</div>
      )}
    </HojasDeClasesProvider>
  );
}
```

- [ ] **Paso 11: La página, cargando y error.** `src/app/panel/clases/page.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { studioDate } from '@/lib/booking/time';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { listGallery } from '@/lib/gallery/service';
import { puedeVerClases } from '@/lib/panel/clases/dia';
import { hrefClases, leerDireccion, lunesDe } from '@/lib/panel/clases/direccion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { getPhotoStorage } from '@/lib/photos/storage';
import { requirePanelSession } from '@/lib/session';
import { claseAction, diaAction, semanaAction, ventanaDeDiasAction } from './actions';
import { ClasesVista, type Leido } from './clases-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const leido = <T,>(r: ActionResult<T>): Leido<T> => (r.ok ? { ok: true, data: r.data } : { ok: false, error: r.message });

/**
 * Clases (spec 6.2). La dirección manda: `?dia=` (una fecha inválida es hoy), `&clase=` (esa clase si la persona la ve;
 * si no, solo el día) y `&vista=semana&semana=<lunes>`. Cada lectura pasa por su acción (`runEquipoRead`: «Ver como»
 * incluido). Una clase de otro día lleva a su día. Solo en pruebas (`existeElMuestrario`: `E2E=1` y no producción, A1),
 * `&fallar=dia|clase|semana` hace fallar esa lectura para sacar la captura del error.
 */
export default async function ClasesPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!puedeVerClases(permisos)) return <NoAccess />;
  const sp = await searchParams;
  const dir = leerDireccion(sp, studioDate(new Date()));
  // Solo en pruebas y nunca en producción (cambio aceptado 21 de la madre): la misma puerta que el muestrario.
  const fallar = existeElMuestrario(process.env) ? sp.fallar : undefined;
  const caida = { ok: false as const, message: 'No pudimos cargar esto.' };
  const [ventana, dia, clase, semana, foto] = await Promise.all([
    ventanaDeDiasAction(),
    fallar === 'dia' ? caida : diaAction(dir.dia),
    dir.clase && dir.vista === 'dia' ? (fallar === 'clase' ? caida : claseAction(dir.clase)) : null,
    dir.vista === 'semana' ? (fallar === 'semana' ? caida : semanaAction(dir.semana ?? lunesDe(dir.dia))) : null,
    dir.vista === 'semana' ? fotoDelEstudio() : null,
  ]);
  if (!ventana.ok) throw new Error(ventana.message);
  if (clase?.ok && clase.data.localDate !== dir.dia) redirect(hrefClases({ dia: clase.data.localDate, clase: clase.data.id }));
  return (
    <ClasesVista
      direccion={dir}
      ventana={ventana.data}
      permisos={[...permisos]}
      dia={leido(dia)}
      clase={!clase || (!clase.ok && (clase.message === NO_ENCONTRADA || clase.message === SIN_PERMISO)) ? null : leido(clase)}
      semana={semana ? leido(semana) : null}
      foto={foto}
    />
  );
}

/** La foto de arriba de la semana: la primera de la galería (versión chica). */
async function fotoDelEstudio(): Promise<string | null> {
  const fotos = await listGallery(db, getPhotoStorage());
  return fotos.find((g) => g.photo)?.photo?.small ?? null;
}
```

`src/app/panel/clases/loading.tsx` (cargando con la forma del día; textos de `libre-d.js:361`, `.c-car` en `libre-c.css:50`):

```tsx
import { Forma } from '@/components/panel/forma';

export default function CargandoClases() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">Cargando las clases…</p>
      {/* El dibujo (`libre-d.js:361`): tres huesos de 56 de alto, 10 entre uno y otro (`Forma` pinta `renglones` huesos). */}
      <Forma alto={56} renglones={3} />
    </div>
  );
}
```

`src/app/panel/clases/error.tsx` (si la ventana no se pudo leer; la firma, la que diga la documentación del paso 1):

```tsx
'use client';

import { WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Tropiezo } from './tropiezo';

export default function ErrorDeClases({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo="No pudimos cargar las clases"
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={() => empezar(() => { router.refresh(); reset(); })}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
```

- [ ] **Paso 12: Los datos de prueba de Clases.** Todo lo que usan las pruebas de navegador de B3 a B12 (y B13). **Ninguna otra tarea toca `scripts/e2e-prepare.ts`, `preparar.setup.ts` ni lo de Clases en `helpers.ts`.**

**Reglas** (por qué cada cosa va donde va; quien escriba B7 a B13 las respeta):
1. **No tocar a `coach@prueba.mx` (Gaby) ni a `coach-inicio@prueba.mx` (Valeria de Santiago Ruiz):** `avisos.spec.ts:42` cuenta los avisos de la primera y el Inicio, las clases y avisos de la segunda (plan del Inicio, renglones 2421-2423). Cancelar, mover o cambiar de coach una clase les deja un aviso: **toda clase que una prueba cancela, mueve, cierra o cambia de coach es de Andrea Silva Tappan (sin cuenta)**. Al cambiar de coach, la nueva no es Gaby, ni Valeria de Santiago Ruiz, ni Angelia (desde B2 tiene cuenta, Coach Clases, y recibe «Te toca la clase…», `7a19ac2:src/lib/equipo/avisos-coach.ts:51`): es **Yuridia** (`CLASES_E2E.coachNueva`), una ficha de instructora sin cuenta que solo existe para eso.
2. **La coach de Clases es otra cuenta**, `coach-clases@prueba.mx` («Coach Clases», plantilla `coach`), ligada a la ficha **Angelia** (fundadora; solo la usan las clases pasadas de los sábados 9:00 AM del 2d). Por eso la clase cancelada de esta noche del Inicio (paso 1 de su tarea 10) es de **Andrea**, no de Angelia (cambio aceptado 18).
3. **Recepción**: `recepcion@prueba.mx`, nombre «Recepción Prueba», plantilla `recepcion`, sesión `RECEPCION`. Si el plan del Inicio ya la creó, no se repite (el código lo revisa).
4. **El límite de 5 entradas por minuto** (`src/lib/auth.ts:122`) es por IP (`x-real-ip`, `src/lib/client-ip.ts:8`): las cuentas nuevas de `preparar.setup.ts` entran cada una con su IP de mentira. Así caben las tres de antes, la del Inicio y las dos de Clases.
5. **Nada de Clases se puede reservar en la app de la alumna ni cambia la red de la alumna:** lo que va cerca de ahora (la clase con la lista abierta, que **ya empezó**, y la que empieza pronto, que va **llena**) **sí sale en la app de la alumna** (su horario lee toda clase `programada` desde hoy, `reservas-2:src/lib/alumna/horario.ts:141-145`), **pero no se puede reservar**, y su día entra a `diasSinLugar` de `horario.json` si no le queda nada que reservar; lo demás va en días pasados, en días que las alumnas aún no ven o **después de lo armado** (desde el lunes que sigue a la semana de `clases_hasta`), donde nadie crea clases. Todo va dentro de `CLASES_DATOS` (`!CAPTURAS || CAPTURAS_CLASES`): con la red (`CAPTURAS=1` solo) no existe nada de esto y `pnpm red alumna` da 0 cambios. Las capturas de Clases corren con `CAPTURAS=1 CAPTURAS_CLASES=1`.
6. **Las clases propias** van a minutos que ninguna otra usa (`libre()` avanza de minuto en minuto hasta un `startsAt` libre: `class_session_start_idx` es único) o, después de lo armado, a las horas de siempre (8:00, 9:00, 10:00, 6:00 PM, 7:00 PM).
7. **Las pruebas que gastan estado** (marcan, guardan, cancelan, abren, cierran, mueven, reservan) van **solo en el proyecto `computadora`** (`test.skip(info.project.name !== 'computadora', …)`); si la pantalla es de celular, ahí mismo se pone `page.setViewportSize({ width: 390, height: 844 })`. Cada escenario que gasta estado tiene su dato propio y **lo deja como estaba cuando se puede** (Deshacer, volver a abrir).
8. **No correr las pruebas de Clases cruzando la medianoche** (la lista abierta es de hoy): con `test:e2e:hora` se elige la hora.
9. Los textos de fechas y horas que las pruebas buscan **vienen hechos en `clases.json`** (`etiqueta`, `nombre`): las pruebas no importan de `src`.
10. **«Abrir ya toda la semana» (B6) abre la semana de `semanaAbrir`**, y esa semana suele caer entre `vistaHasta` y lo armado, donde están `abrirYa`, `agregar` y `sinAbrir`. Por eso los tres se eligen **antes de `semanaAbrir.lunes`** cuando alcanzan. Si alguno no alcanza (depende del día de la semana en que se prepara la base), `semanaAbrir.comparte` sale `true` y la prueba de B6 que abre la semana va en `test.describe.serial`, en su propio archivo `tests/e2e/clases-semana-abrir.spec.ts`, en un proyecto de Playwright que depende de los de B3 y B4 (B6 lo suma en `playwright.config.ts`), y su «Deshacer» la deja como estaba. El servidor solo abre hasta lo armado (`sePuedeAbrir`). Lo mismo con los totales de `pasado.semana`: la prueba que corrige la lista de `pasado` (B5) la deja como estaba, para que B6 los encuentre.

**Datos de prueba de Clases** (lo que escribe `tests/e2e/fixtures/clases.json`; en la tabla, D = hoy, A = `clases_hasta`):

| Clave | Qué es | Dónde | Quién la usa |
|---|---|---|---|
| `hoy`, `lunes`, `vistaHasta`, `armadoHasta` | Fechas de Cancún al preparar | — | Todas |
| `lista` | Clase de Angelia (Coach Clases) que **empezó hace 10 min** (dura 120), con la nota «Clara llega 10 minutos antes.» y 4 reservas: **Clara** (marcada «Llegó»), **Diana**, **Elsa** y **Fany** (con salud: lesión «Rodilla derecha», contacto Luis) | Hoy, a un minuto libre | B2, B3, B5 (marcar: computadora), B8 (Clara no se cancela) |
| `tarde` | Clase **llena** que empieza en unas 2 h (coach del turno, o Andrea si el turno es de Gaby o de Valeria de Santiago Ruiz): **Ana** (paquete de 8), **Pía** (12), **Ilse** (Ilimitado), Rocío y Sara; en espera, **Lola** | Hoy o mañana temprano | B2 (la coach no la ve), B8 (cancelar tarde, regresar, Ilimitado) |
| `aTiempo` | Clase de Andrea con la reserva de **Bety** | `reservar.dia`, 8:00 AM | B8 (cancelar a tiempo) |
| `pasado` | Martes de la semana pasada: 8:00 AM de Angelia con **Karla**, **Laura**, **Mónica** (tomadas) y **Norma** (faltó); 9:00 AM de Andrea con **Olivia** (tomada). Cerradas por el reloj. **Laura** trae salud («Hombro izquierdo»): `pasado.saludPasada` (más de `saludDiasAtras` días atrás). `pasado.semana`: los totales de la semana pasada contados en la base, `todas` y `coach` (la ficha de Angelia) | D − 6 a D − 12 | B3 («Llegaron 3», «Llegó 1»), B4, B5 (corregir: computadora; la salud pasada: la coach no la ve, Gerencia sí), B6 (semana pasada, con `pasado.semana`) |
| `coachSinClases` | Lunes de la semana pasada (solo la clase de Andrea del 2d) | — | B3: a Coach Clases, «No diste clases este día» |
| `visto` | El primer día después de hoy que ya ven, con clases del horario | D + 1 … D + 7 | B3, B4 («Las listas se abren el día de la clase.») |
| `abrirYa` | El primer día que aún no ven, con clases | D + abreDias + 1 o + 2 | B4 (lo abre: computadora) |
| `agregar` | Martes o jueves que aún no ven: su clase de Andrea de las 6:00 PM, **cancelada** (deja su hora libre: un hueco «De siempre») | Entre `vistaHasta` y A; antes de `semanaAbrir.lunes` si alcanza (regla 10) | B6 (hueco), B7 (agregar y Deshacer: computadora) |
| `sinAbrir` | Otro día que aún no ven, con clases; nadie lo cambia | Entre `vistaHasta` y A; antes de `semanaAbrir.lunes` si alcanza (regla 10) | B3, B4, B6 («Se abre el …», «Abrir ya» sin confirmar) |
| `semanaAbrir` | El lunes de la semana de A; `comparte`: `true` si `abrirYa`, `agregar` o `sinAbrir` cae en esa semana (regla 10) | — | B6 («Abrir ya toda la semana» y Deshacer: computadora) |
| `reservar` | Día después de lo armado: 8:00 AM `aTiempo`; 9:00 AM con lugar (Gina); 10:00 AM **llena** (5 de relleno) | Semana después de la de A | B9 (lugar ganado, clase llena: computadora) |
| `cambios` | Día después de lo armado: 8:00 AM con Hilda e Iris (**cancelar**), 6:00 PM (**mover** a las 12:00 PM), 7:00 PM (**cambiar de coach**); todas de Andrea | Semana después de la de A | B10, B11 (computadora) |
| `cerrar` | Día después de lo armado: 8:00, 9:00 AM, 6:00 y 7:00 PM de Andrea; Juana en la de las 8:00 | Semana después de la de A | B12 (cerrar todo, mañana y tarde y volver a abrir: computadora) |
| `cerradoTarde` | Día después de lo armado: 8:00 y 9:00 AM, 6:00 y 7:00 PM de Andrea; la de 9:00 **cancelada sola** por Ximena; la tarde **cerrada** por Ximena | Semana después de la de A | B3, B5 (la cancelada: «La canceló Ximena»; la de 8:00: «Nadie ha reservado esta clase.») |
| `cerradoTodo` | Día después de lo armado: 8:00 AM y 6:00 PM de Andrea, el día **cerrado** por Ximena | Semana después de la de A | B3, B12 (volver a abrir el día: computadora) |
| `sinClases` | Un día de lunes a viernes después de lo armado sin ninguna clase; `descansa`: el primer día después de lo armado que el estudio no atiende (o `null`) | — | B3 (vacío), B7 (agregar en un día sin clases no: está más allá de lo armado) |
| `listaCerrada` | Día después de lo armado: 8:00 AM de **Angelia** (Coach Clases) con **Tania**: su lista aún no abre (empieza en más de `listaAbreMinutos`) | Semana después de la de A | B5 (la coach no ve «Marcar a …») |
| `coachNueva` | La ficha de instructora **Yuridia**, sin cuenta (`CLASES_E2E.coachNueva`) | — | B11 (cambiar de coach) |
| Alumnas | `rosa` (12 clases, sin reservas), `nadia` (**sin clases**: su paquete de 8 gastado) | — | B9 |

Nombres fijos (en `CLASES_E2E`): todas las alumnas se apellidan **Clases** (Clara Clases, …) para que ninguna choque con otra prueba; su correo es `clases-<nombre>@prueba.mx`.

En `scripts/e2e-prepare.ts`, **primera parte** (las cuentas), justo después de crear `cuenta@prueba.mx` (renglón 62) y **antes** de ligar a Gaby y de `refreshStartupPublication`:

```ts
    // Clases (plan de Hoy y Clases, B2): Recepción y una coach solo para las pruebas de Clases, ligada a la ficha de Angelia.
    // Gaby es de coach@ (avisos.spec.ts cuenta sus avisos), Valeria de Santiago Ruiz es de coach-inicio@ (el Inicio), Vero y
    // Mary Tere las vuelve a ligar contenido.spec.ts y Andrea es la coach sin cuenta de las clases que las pruebas cambian.
    // Si el plan del Inicio ya creó recepcion@, se deja la suya.
    const cuentaDePrueba = async (name: string, email: string, role: 'recepcion' | 'coach') => {
      const [ya] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
      if (ya) return ya.id;
      const id = await insertMember(db, { name, email, role, permissions: await getRoleTemplate(db, role) }, null);
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      return id;
    };
    await cuentaDePrueba('Recepción Prueba', 'recepcion@prueba.mx', 'recepcion');
    const coachClases = await cuentaDePrueba('Coach Clases', 'coach-clases@prueba.mx', 'coach');
    await db.update(teamMember).set({ userId: coachClases }).where(eq(teamMember.name, 'Angelia'));
```

Las dos cuentas y la liga de Angelia van **fuera** de `CLASES_DATOS`: existen también con la red (`CAPTURAS=1`), porque `preparar.setup.ts` entra con ellas. Pueden cambiar las capturas `usuarios`, `usuarios-ficha` y `equipo` de `capturas-panel.spec.ts` (`:78-79`; `primeraFicha`, `:43`, puede pasar a ser «Coach Clases», que va antes de «Coach Prueba»): el paso 16 lo revisa. Si alguna cambia, las dos cuentas y la liga se crean dentro de `CLASES_DATOS` (su `const` pasa a la primera parte) y `preparar.setup.ts` salta esas dos sesiones con `CAPTURAS` y sin `CAPTURAS_CLASES`: así la red no las ve.

**Segunda parte** (cerca de ahora), justo **antes** del bloque que escribe `horario.json` (renglón 823, «Los días que tienen clase…»), para que `diasConClase` y `diasSinLugar` ya la cuenten:

```ts
    // ===== Clases (plan de Hoy y Clases, B2): lo que va cerca de ahora. Reglas y tabla en el plan, tarea B2, paso 12. =====
    // Con la red (CAPTURAS sin CAPTURAS_CLASES) no se crea nada de Clases: la app de la alumna se ve igual que en su base.
    const CLASES_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_CLASES;
    const clasesJson: Record<string, unknown> = {};
    const { count, inArray } = await import('drizzle-orm');
    const { reformer: reformerC, studentHealth } = await import('../src/db/schema');
    const { studioInstant: instanteC, studioTime: horaC, timeLabel: etiquetaC, weekdayOf: diaSemC } = await import('../src/lib/booking/time');
    const { elDia: elDiaC } = await import('../src/lib/panel/clases/dia');
    const { getLegalTexts } = await import('../src/lib/legal/texts');
    const lugaresC = (await db.select({ id: reformerC.id }).from(reformerC).where(eq(reformerC.inUse, true)).orderBy(asc(reformerC.number))).map((r) => r.id);
    const [{ id: ximenaC }] = await db.select({ id: user.id }).from(user).where(eq(user.email, 'ximena@prueba.mx'));
    const fichaC = async (name: string) => (await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, name)))[0].id;
    const andreaC = await fichaC('Andrea Silva Tappan');
    const angeliaC = await fichaC('Angelia');
    const equipoC = { kind: 'equipo', id: ximenaC } as const;
    /** Una alumna de Clases (apellido «Clases») con su paquete. */
    const alumnaC = async (name: string, typeKey = '12') => {
      const a = { ...otra(`clases-${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-')}@prueba.mx`, name), lastName: 'Clases' };
      await db.insert(student).values(a);
      return { id: a.id, packageId: await grantPackage(db, sistema, { studentId: a.id, typeKey }, ahora) };
    };
    /** El primer instante libre desde `t` (minuto a minuto): ninguna otra clase empieza ahí. */
    const libreC = async (t: Date) => {
      const d = new Date(t);
      d.setUTCSeconds(0, 0);
      while ((await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, d))).length > 0) d.setTime(d.getTime() + 60_000);
      return d;
    };
    const claseC = async (inicio: Date, coachId: string, durationMinutes = 50) =>
      (await db.insert(classSession).values({ localDate: studioDate(inicio), startsAt: inicio, durationMinutes, coachId }).returning({ id: classSession.id }))[0].id;
    /** Una reserva puesta directo: `book` no reserva una clase que ya empezó o ya pasó. */
    const directaC = async (a: { id: string; packageId: string }, classId: string, i: number, status = 'reservada', attendance: 'llego' | 'falta' | null = null) =>
      (await db.insert(booking).values({ studentId: a.id, classId, reformerId: lugaresC[i], packageId: a.packageId, status, attendance }).returning({ id: booking.id }))[0].id;
    const datoDeClase = (id: string, inicio: Date) => ({ id, dia: studioDate(inicio), hora: horaC(inicio), etiqueta: etiquetaC(horaC(inicio)) });

    if (CLASES_DATOS) {
      // La lista abierta: una clase de Angelia que empezó hace 10 minutos (nunca antes de las 00:01 de hoy, para que sea de
      // hoy), de 120 minutos. Ya empezada, la alumna no la puede reservar. Clara ya llegó; Fany trae lo de salud.
      const empezo = await libreC(new Date(Math.max(ahora.getTime() - 10 * 60_000, instanteC(hoy, '00:01').getTime())));
      const lista = await claseC(empezo, angeliaC, 120);
      await db.update(classSession).set({ staffNote: 'Clara llega 10 minutos antes.', staffNoteAt: ahora, staffNoteBy: ximenaC }).where(eq(classSession.id, lista));
      const [clara, diana, elsa, fany] = [await alumnaC('Clara'), await alumnaC('Diana'), await alumnaC('Elsa'), await alumnaC('Fany')];
      await directaC(clara, lista, 0, 'reservada', 'llego');
      for (const [i, a] of [diana, elsa, fany].entries()) await directaC(a, lista, i + 1);
      await db.insert(studentHealth).values({ studentId: fany.id, hasInjury: true, injury: 'Rodilla derecha', pregnant: false, emergencyName: 'Luis', emergencyPhone: '+52 998 000 0000', consentAt: ahora, consentVersion: (await getLegalTexts(db)).permisoSalud.version });
      clasesJson.lista = datoDeClase(lista, empezo);

      // Cancelar tarde: una clase llena que empieza en unas 2 horas; Lola, en espera. Llena, la alumna tampoco la reserva.
      const enDos = await libreC(new Date(ahora.getTime() + 2 * 3_600_000));
      const turno = await coachDelTurno(studioDate(enDos));
      // Ni Gaby (coach@), ni Valeria de Santiago Ruiz (coach-inicio@), ni Angelia: la coach de Clases no debe ver esta clase.
      const conCuenta = new Set([await fichaC('Gaby'), await fichaC('Valeria de Santiago Ruiz'), angeliaC]);
      const tarde = await claseC(enDos, conCuenta.has(turno) ? andreaC : turno);
      const enTarde = { ana: await alumnaC('Ana', '8'), pia: await alumnaC('Pía'), ilse: await alumnaC('Ilse', 'ilimitado'), rocio: await alumnaC('Rocío'), sara: await alumnaC('Sara') };
      const reservasTarde: Record<string, string> = {};
      for (const [k, a] of Object.entries(enTarde)) reservasTarde[k] = (await book(db, { kind: 'alumna', id: a.id }, { studentId: a.id, classId: tarde }, ahora)).bookingId;
      const lola = await alumnaC('Lola');
      await joinWaitlist(db, { kind: 'alumna', id: lola.id }, { studentId: lola.id, classId: tarde }, ahora);
      clasesJson.tarde = { ...datoDeClase(tarde, enDos), reservas: reservasTarde, alumnas: Object.fromEntries(Object.entries(enTarde).map(([k, a]) => [k, a.id])) };

      // Los días de estas dos: si ya no les queda nada que reservar, van a `diasSinLugar` (como el domingo de arriba).
      for (const d of new Set([hoy, studioDate(enDos)])) {
        const delDia = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, d), eq(classSession.status, 'programada')));
        let conLugar = false;
        for (const c of delDia) {
          if (c.startsAt.getTime() <= ahora.getTime()) continue;
          const [{ n }] = await db.select({ n: count() }).from(booking).where(and(eq(booking.classId, c.id), inArray(booking.status, ['reservada', 'tomada', 'falta'])));
          if (n < lugaresC.length) conLugar = true;
        }
        if (!conLugar && !diasSinLugar.includes(d)) diasSinLugar.push(d);
      }
    }
```

**Tercera parte** (lo demás), justo **después** del bloque de `horario.json` y antes de las fotos (`// Fotos para subir desde el navegador`):

```ts
    // ===== Clases (B2): días pasados, días que aún no ven y días después de lo armado. Nada de esto lo ve la alumna. =====
    if (CLASES_DATOS) {
      const { getBookingRules } = await import('../src/lib/booking/rules');
      const { horarioDeAtencion } = await import('../src/lib/booking/clase-extra');
      const { readState } = await import('../src/lib/system-state');
      const rules = await getBookingRules(db);
      const vistaHasta = addDays(hoy, rules.abreDias);
      const armado = (await readState<string>(db, 'reservas.clases_hasta')) ?? addDays(vistaHasta, 7);
      const lunes = addDays(hoy, -diaSemC(hoy));
      const conClases = async (d: string) => (await db.select({ id: classSession.id }).from(classSession).where(and(eq(classSession.localDate, d), eq(classSession.status, 'programada')))).length > 0;
      const nombreC = (d: string) => ({ dia: d, nombre: elDiaC(d) });
      /** Clases propias en un día, a esas horas, de esa coach (por omisión Andrea). */
      const misC = async (dia: string, horas: string[], coachId = andreaC) => {
        const out: Record<string, { id: string; dia: string; hora: string; etiqueta: string }> = {};
        for (const h of horas) out[h] = datoDeClase(await claseC(instanteC(dia, h), coachId), instanteC(dia, h));
        return out;
      };
      /** Cancelada directo en la base, como lo deja el servidor (sin avisos: no tiene reservas). */
      const canceladaC = (ids: string[], origen: 'clase' | 'dia' | 'manana' | 'tarde') =>
        db.update(classSession).set({ status: 'cancelada', cancelledAt: ahora, cancelledBy: ximenaC, cancelOrigen: origen }).where(inArray(classSession.id, ids));

      // Los días que las alumnas aún no ven, con clases (del horario: el reloj las creó).
      const sinVer: string[] = [];
      for (let d = addDays(vistaHasta, 1); d <= armado; d = addDays(d, 1)) if (await conClases(d)) sinVer.push(d);
      // Regla 10: «Abrir ya toda la semana» (B6) abre la semana de lo armado. Los tres días se eligen antes de su lunes
      // cuando alcanzan; si no, dentro de ella, y `comparte` hace que la prueba de B6 corra después de las de B3 y B4.
      const lunesAbrir = addDays(armado, -diaSemC(armado));
      const primero = (pide: (d: string) => boolean) => sinVer.find((d) => d < lunesAbrir && pide(d)) ?? sinVer.find(pide);
      const abrirYa = sinVer[0];
      // Martes o jueves: su tarde es de Andrea (`SEED_SCHEDULE`), sin cuenta. Su primera clase de Andrea se cancela: hueco.
      const agregar = primero((d) => d !== abrirYa && [1, 3].includes(diaSemC(d)));
      const sinAbrir = primero((d) => d !== abrirYa && d !== agregar);
      if (!abrirYa || !agregar || !sinAbrir) throw new Error(`Datos de Clases: faltan días sin abrir con clases (hoy ${hoy}, armado hasta ${armado}: ${sinVer.join(', ')}).`);
      const comparte = [abrirYa, agregar, sinAbrir].some((d) => d >= lunesAbrir);
      const [hueco] = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, agregar), eq(classSession.coachId, andreaC))).orderBy(asc(classSession.startsAt)).limit(1);
      if (!hueco) throw new Error(`Datos de Clases: el ${agregar} no tiene clase de Andrea para dejar un hueco.`);
      await canceladaC([hueco.id], 'clase');

      // Un día que ya ven (no hoy).
      let visto = addDays(hoy, 1);
      while (visto <= vistaHasta && !(await conClases(visto))) visto = addDays(visto, 1);

      // El pasado: martes de la semana pasada (sin clases del 2d, que usa lunes, miércoles y sábados).
      const pasado = addDays(lunes, -6);
      const p8 = (await misC(pasado, ['08:00'], angeliaC))['08:00'];
      const p9 = (await misC(pasado, ['09:00']))['09:00'];
      await db.update(classSession).set({ closedAt: ahora }).where(inArray(classSession.id, [p8.id, p9.id]));
      const enP8: Record<string, { id: string; packageId: string }> = {};
      for (const [i, [name, status]] of ([['Karla', 'tomada'], ['Laura', 'tomada'], ['Mónica', 'tomada'], ['Norma', 'falta']] as const).entries()) {
        enP8[name] = await alumnaC(name);
        await directaC(enP8[name], p8.id, i, status);
      }
      await directaC(await alumnaC('Olivia'), p9.id, 0, 'tomada');
      // La salud de hace más de `saludDiasAtras` días (de arranque, 2): la coach de esa clase ya no la ve; Gerencia sí (B5).
      await db.insert(studentHealth).values({ studentId: enP8.Laura.id, hasInjury: true, injury: 'Hombro izquierdo', pregnant: false, emergencyName: 'Marta', emergencyPhone: '+52 998 000 0001', consentAt: ahora, consentVersion: (await getLegalTexts(db)).permisoSalud.version });

      // Después de lo armado (nadie crea clases ahí): de lunes a viernes, uno por escenario.
      const lejos: string[] = [];
      // Desde el lunes de la semana que sigue a la de lo armado: «Abrir ya toda la semana» (B6) abre la semana de A y su
      // «Deshacer» solo cierra días sin reservas; nada de `lejos` cae en esa semana (los días sin abrir, ver la regla 10).
      const trasArmado = addDays(armado, 7 - diaSemC(armado));
      for (let d = trasArmado; lejos.length < 7; d = addDays(d, 1)) if (diaSemC(d) < 5) lejos.push(d);
      const [diaReservar, diaCambios, diaCerrar, diaTarde, diaTodo, diaVacio, diaCoach] = lejos;
      const res = await misC(diaReservar, ['08:00', '09:00', '10:00']);
      const bety = await alumnaC('Bety');
      const aTiempo = (await book(db, equipoC, { studentId: bety.id, classId: res['08:00'].id }, ahora)).bookingId;
      const gina = await alumnaC('Gina');
      await book(db, equipoC, { studentId: gina.id, classId: res['09:00'].id }, ahora);
      for (let n = 1; n <= lugaresC.length; n++) {
        const r = await alumnaC(`Relleno ${n}`);
        await book(db, equipoC, { studentId: r.id, classId: res['10:00'].id }, ahora);
      }
      const cam = await misC(diaCambios, ['08:00', '18:00', '19:00']);
      for (const name of ['Hilda', 'Iris']) {
        const a = await alumnaC(name);
        await book(db, equipoC, { studentId: a.id, classId: cam['08:00'].id }, ahora);
      }
      const cer = await misC(diaCerrar, ['08:00', '09:00', '18:00', '19:00']);
      const juana = await alumnaC('Juana');
      await book(db, equipoC, { studentId: juana.id, classId: cer['08:00'].id }, ahora);
      const ct = await misC(diaTarde, ['08:00', '09:00', '18:00', '19:00']);
      await canceladaC([ct['09:00'].id], 'clase');
      await canceladaC([ct['18:00'].id, ct['19:00'].id], 'tarde');
      const cd = await misC(diaTodo, ['08:00', '18:00']);
      await canceladaC([cd['08:00'].id, cd['18:00'].id], 'dia');
      // Una clase de Angelia (Coach Clases) cuya lista aún no abre (empieza en más de `listaAbreMinutos`), con Tania (B5).
      const lc = (await misC(diaCoach, ['08:00'], angeliaC))['08:00'];
      const tania = await alumnaC('Tania');
      await book(db, equipoC, { studentId: tania.id, classId: lc.id }, ahora);
      // La coach a la que se cambia una clase (B11): instructora, sin cuenta y oculta en la página (`visible: false`: la
      // publicación solo lleva las visibles, `src/lib/publish/site.ts`, así que no deja un cambio por publicar). Al final.
      await db.insert(teamMember).values({ name: 'Yuridia', role: 'Instructora', kind: 'instructora', visible: false, sortOrder: 999 });
      // El primer día después de lo armado que el estudio no atiende (Estudio › Horario), si hay alguno.
      const atencion = await horarioDeAtencion(db);
      let descansa: string | null = null;
      if (atencion.some((t) => t.length === 0)) {
        descansa = trasArmado;
        while (atencion[diaSemC(descansa)].length > 0) descansa = addDays(descansa, 1);
      }
      const rosa = await alumnaC('Rosa');
      const nadia = await alumnaC('Nadia', '8');
      await db.insert(creditMovement).values({ packageId: nadia.packageId, studentId: nadia.id, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba de Clases: sus 8 clases ya tomadas' });

      // Los totales de la semana pasada, contados en la base al final (las clases pasadas del 2d cambian con el día en que se
      // prepara): `clases`, las programadas; `reservas`, las `tomada`, `falta` y `reservada`; `llegaron`, `tomada`; `faltas`,
      // `falta`. `coach`: solo las de la ficha de Angelia. B6 compara «N clases · llegaron X de Y · N faltaron» y «Diste N clases».
      const totalesC = async (coachId?: string) => {
        const ids = (
          await db
            .select({ id: classSession.id })
            .from(classSession)
            .where(and(gte(classSession.localDate, addDays(lunes, -7)), lte(classSession.localDate, addDays(lunes, -1)), eq(classSession.status, 'programada'), coachId ? eq(classSession.coachId, coachId) : undefined))
        ).map((c) => c.id);
        const filas = ids.length > 0 ? await db.select({ status: booking.status }).from(booking).where(and(inArray(booking.classId, ids), inArray(booking.status, ['tomada', 'falta', 'reservada']))) : [];
        return { clases: ids.length, reservas: filas.length, llegaron: filas.filter((f) => f.status === 'tomada').length, faltas: filas.filter((f) => f.status === 'falta').length };
      };

      Object.assign(clasesJson, {
        hoy, lunes, vistaHasta, armadoHasta: armado,
        aTiempo: { ...res['08:00'], reserva: aTiempo, alumna: bety.id },
        pasado: {
          ...nombreC(pasado), lunes: addDays(pasado, -1), ocho: p8, nueve: p9,
          semana: { todas: await totalesC(), coach: await totalesC(angeliaC) },
          saludPasada: { dia: p8.dia, clase: p8.id },
        },
        coachSinClases: nombreC(addDays(pasado, -1)),
        visto: nombreC(visto),
        abrirYa: nombreC(abrirYa),
        agregar: { ...nombreC(agregar), hora: horaC(hueco.startsAt), etiqueta: etiquetaC(horaC(hueco.startsAt)) },
        sinAbrir: nombreC(sinAbrir),
        semanaAbrir: { lunes: lunesAbrir, comparte },
        reservar: { ...nombreC(diaReservar), libre: res['09:00'], llena: res['10:00'] },
        cambios: { ...nombreC(diaCambios), cancelar: cam['08:00'], mover: { ...cam['18:00'], a: '12:00' }, coach: cam['19:00'] },
        cerrar: { ...nombreC(diaCerrar), clases: cer },
        cerradoTarde: { ...nombreC(diaTarde), vacia: ct['08:00'], cancelada: ct['09:00'] },
        cerradoTodo: nombreC(diaTodo),
        sinClases: { ...nombreC(diaVacio), descansa: descansa ? nombreC(descansa) : null },
        listaCerrada: lc,
        alumnas: { rosa: rosa.id, nadia: nadia.id },
      });
      mkdirSync(FIXTURES, { recursive: true });
      writeFileSync(`${FIXTURES}/clases.json`, JSON.stringify(clasesJson, null, 2));
    }
```

(Los nombres con sufijo `C` evitan chocar con las variables que el archivo ya declara en el mismo alcance; `booking`, `joinWaitlist`, `coachDelTurno`, `diasSinLugar`, `book`, `grantPackage`, `creditMovement`, `otra`, `datos`, `sistema`, `teamMember`, `gte` y `lte` ya existen ahí; `studentHealth`, `getLegalTexts`, `inArray` y `count` los trae la segunda parte. Si `book` con `{ kind: 'equipo' }` no acepta un día después de lo armado, parar y avisar: la 2b dice que el equipo reserva también en `aun_no`.)

`tests/e2e/preparar.setup.ts`:

```ts
import { expect, test as setup } from '@playwright/test';

// El límite de Better Auth es de 5 entradas por minuto y por IP (`x-real-ip`, src/lib/client-ip.ts): las cuentas que se
// suman después de las tres primeras entran cada una con su propia IP de mentira, para que todas quepan en el mismo minuto.
for (const [who, email, ip] of [
  ['duena', 'ximena@prueba.mx', null],
  ['coach', 'coach@prueba.mx', null],
  ['cuenta', 'cuenta@prueba.mx', null], // solo para cuenta.spec.ts
  ['recepcion', 'recepcion@prueba.mx', '10.0.0.21'],
  ['coach-clases', 'coach-clases@prueba.mx', '10.0.0.22'],
] as const) {
  setup(`sesión de ${who}`, async ({ page }) => {
    if (ip) await page.context().setExtraHTTPHeaders({ 'x-real-ip': ip });
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
```

(Si el plan del Inicio ya sumó `coach-inicio` o `recepcion` a esta lista, se deja una sola entrada por cuenta y cada una nueva lleva su IP: `10.0.0.20` la del Inicio.)

En `tests/e2e/helpers.ts` (sumar `import { readFileSync } from 'node:fs';` arriba):

```ts
/** Recepción (plantilla `recepcion`) y la coach de Clases (ficha de Angelia). Las crea scripts/e2e-prepare.ts. */
export const RECEPCION = 'tests/e2e/.auth/recepcion.json';
export const COACH_CLASES = 'tests/e2e/.auth/coach-clases.json';

/** Lo fijo de los datos de Clases (plan de Hoy y Clases, B2, paso 12): quiénes son y cómo se llaman. */
export const CLASES_E2E = {
  gerencia: 'Ximena',
  recepcion: { nombre: 'Recepción Prueba', correo: 'recepcion@prueba.mx' },
  coach: { nombre: 'Coach Clases', correo: 'coach-clases@prueba.mx', ficha: 'Angelia' },
  /** La coach sin cuenta de todo lo que las pruebas cancelan, mueven o cierran. */
  otraCoach: 'Andrea Silva Tappan',
  alumnas: {
    llego: 'Clara Clases', sinMarcar: 'Diana Clases', otra: 'Elsa Clases', conSalud: 'Fany Clases',
    tardeRegresa: 'Ana Clases', tardeDescuenta: 'Pía Clases', ilimitado: 'Ilse Clases', enEspera: 'Lola Clases',
    aTiempo: 'Bety Clases', conLugar: 'Gina Clases', paraReservar: 'Rosa Clases', sinClases: 'Nadia Clases',
    pasadoFalto: 'Norma Clases', cancelar: ['Hilda Clases', 'Iris Clases'], cerrar: 'Juana Clases',
    listaCerrada: 'Tania Clases',
  },
  /** Lo que dice la clase de `lista` en su nota del equipo. */
  nota: 'Clara llega 10 minutos antes.',
  salud: 'Rodilla derecha',
  /** La salud de hace más de `saludDiasAtras` días: en `pasado.ocho` (`DatosClases.pasado.saludPasada`). */
  saludPasada: { alumna: 'Laura Clases', lesion: 'Hombro izquierdo' },
  /** La ficha de instructora sin cuenta (oculta en la página) a la que se cambia una clase (B11). */
  coachNueva: 'Yuridia',
} as const;

/** Los totales de una semana pasada, contados en la base al preparar (B6). */
type TotalesSemana = { clases: number; reservas: number; llegaron: number; faltas: number };

type ClaseE2E = { id: string; dia: string; hora: string; etiqueta: string };
type DiaE2E = { dia: string; nombre: string };
/** Lo que cambia con la hora a la que se prepara la base: `tests/e2e/fixtures/clases.json`. */
export type DatosClases = {
  hoy: string; lunes: string; vistaHasta: string; armadoHasta: string;
  lista: ClaseE2E;
  tarde: ClaseE2E & { reservas: Record<'ana' | 'pia' | 'ilse' | 'rocio' | 'sara', string>; alumnas: Record<'ana' | 'pia' | 'ilse' | 'rocio' | 'sara', string> };
  aTiempo: ClaseE2E & { reserva: string; alumna: string };
  pasado: DiaE2E & {
    lunes: string; ocho: ClaseE2E; nueve: ClaseE2E;
    /** De `addDays(lunes, -7)` a `addDays(lunes, -1)`; `coach`, las de la ficha de Angelia. */
    semana: { todas: TotalesSemana; coach: TotalesSemana };
    /** La clase de Angelia donde Laura trae salud (`CLASES_E2E.saludPasada`). */
    saludPasada: { dia: string; clase: string };
  };
  coachSinClases: DiaE2E; visto: DiaE2E; abrirYa: DiaE2E; sinAbrir: DiaE2E;
  agregar: DiaE2E & { hora: string; etiqueta: string };
  /** `comparte`: algún día de `abrirYa`, `agregar` o `sinAbrir` cae en esta semana (regla 10). */
  semanaAbrir: { lunes: string; comparte: boolean };
  reservar: DiaE2E & { libre: ClaseE2E; llena: ClaseE2E };
  cambios: DiaE2E & { cancelar: ClaseE2E; mover: ClaseE2E & { a: string }; coach: ClaseE2E };
  cerrar: DiaE2E & { clases: Record<'08:00' | '09:00' | '18:00' | '19:00', ClaseE2E> };
  cerradoTarde: DiaE2E & { vacia: ClaseE2E; cancelada: ClaseE2E };
  cerradoTodo: DiaE2E;
  sinClases: DiaE2E & { descansa: DiaE2E | null };
  /** 8:00 AM de Angelia después de lo armado, con Tania: su lista aún no abre. */
  listaCerrada: ClaseE2E;
  alumnas: { rosa: string; nadia: string };
};

/** Los datos de Clases de esta base (se leen al usarse: el archivo lo escribe la preparación). */
export function datosClases(): DatosClases {
  return JSON.parse(readFileSync('tests/e2e/fixtures/clases.json', 'utf8')) as DatosClases;
}

/** La dirección de Clases, como la arma el Inicio (`hrefDelDia`, `hrefDeClase`); las pruebas no importan de `src`. */
export const enClases = (d: { dia?: string; clase?: string; semana?: string }) =>
  d.semana ? `/panel/clases?vista=semana&semana=${d.semana}` : `/panel/clases?dia=${d.dia}${d.clase ? `&clase=${d.clase}` : ''}`;
```

- [ ] **Paso 13: La prueba de navegador de las direcciones (falla).** `tests/e2e/clases-direcciones.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { COACH_CLASES, DUENA, datosClases, enClases, visit } from './helpers';

// El contrato con el Inicio (spec 6.2): una dirección del Inicio abre esa clase; una clase que no ve abre el día; una
// fecha inválida, hoy. Las vistas aún están vacías: se mira su marca (`data-vista`), que cada tarea conserva.
test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('Clases sale en el menú y abre el día de hoy', async ({ page }) => {
    const d = datosClases();
    await visit(page, '/panel');
    await page.getByRole('link', { name: 'Clases', exact: true }).first().click();
    await expect(page).toHaveURL(/\/panel\/clases$/);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.hoy);
  });

  test('una dirección del Inicio abre esa clase en su día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.lista.dia);
  });

  test('una clase con el día equivocado lleva a su día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.visto.dia, clase: d.lista.id }));
    await expect(page).toHaveURL(new RegExp(`dia=${d.lista.dia}&clase=${d.lista.id}`));
  });

  test('una fecha inválida abre hoy; un id raro, solo el día', async ({ page }) => {
    const d = datosClases();
    await visit(page, '/panel/clases?dia=2026-02-31&clase=nada');
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.hoy);
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
  });

  test('la semana: solo en computadora; en celular sigue el día', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    if (info.project.name === 'computadora') await expect(page.locator('[data-vista="semana"]')).toHaveAttribute('data-semana', d.lunes);
    else await expect(page.locator('[data-vista="semana"]')).toBeHidden();
  });

  test('llegando directo a una clase, cerrarla deja el día y Atrás no la vuelve a abrir (contrato de A5)', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, '/panel');
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(page.locator('[data-vista="clase"]')).toHaveAttribute('data-clase', d.lista.id);
    // En celular, la ✕; en computadora, el primer paso de «dónde estás». Los dos llaman `cerrarClase` (replace al día).
    if (info.project.name === 'telefono') await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    else await page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Clases', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/clases\\?dia=${d.lista.dia}$`));
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/panel$/);
  });

  test('«Ver como» Coach Clases: Clases se ve como ella la ve', async ({ page }, info) => {
    // La cookie de «Ver como» es de cada pestaña de prueba; basta un tamaño (como `cuenta.spec.ts`).
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    const d = datosClases();
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Clases/ }).click();
    await page.getByRole('button', { name: 'Ver el panel como Coach Clases' }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const banner = page.getByRole('region', { name: 'Ver como' });
    try {
      await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
      await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
      await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.tarde.dia);
      await expect(page.getByRole('link', { name: 'Mis clases', exact: true }).first()).toBeAttached();
    } finally {
      await banner.getByRole('button', { name: 'Salir de esta vista' }).click();
      await expect(banner).toHaveCount(0);
    }
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });

  test('dice «Mis clases» y una clase que no ve abre solo el día', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
    await expect(page.locator('[data-vista="clase"]')).toHaveCount(0);
    await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.tarde.dia);
    await expect(page.getByRole('link', { name: 'Mis clases', exact: true }).first()).toBeAttached();
  });
});
```

`$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-direcciones.spec.ts` → FALLA mientras falte algo de los pasos 6 a 12 (sin página: 404). Correr después de cada paso hasta que pase. (Abrir una clase **desde el día** y cerrarla con la ✕ o con Atrás no se puede probar aquí: el día está vacío hasta B3. Lo prueba B3, que pinta las clases y las abre con `abrirClase`.)

«Sin acceso» (spec 3; madre, 21): ninguna cuenta de prueba ve el panel sin `clases.*`, y el repo lo prueba con una página de verdad («Esta parte la lleva gerencia», `usuarios.spec.ts:107`). Aquí va en Vitest, con la sesión simulada como `tests/equipo-acciones.test.ts` (la página regresa `NoAccess` antes de leer nada). `tests/clases-pagina.test.tsx`:

```tsx
import { describe, expect, it, vi } from 'vitest';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

// La página importa las acciones (y ellas `ventana.ts`, con `server-only`) y lee la sesión de Next: aquí se simulan.
vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
const { NoAccess } = await import('@/components/shell/no-access');
const { default: ClasesPage } = await import('@/app/panel/clases/page');

const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, permissions: new Set(permissions) }) as Member;
const abrir = () => ClasesPage({ searchParams: Promise.resolve({}) });

describe('Clases sin permiso (spec 3, «Sin acceso»)', () => {
  it('sin ver clases sale «Sin acceso»', async () => {
    state.session = { real: m(['alumnas.ver', 'ajustes.ver']), viewed: null, viewAsEnded: false, sessionId: 's' };
    expect((await abrir()).type).toBe(NoAccess);
  });
  it('en «Ver como» mandan los permisos de la persona vista', async () => {
    state.session = { real: m(['clases.ver_todas']), viewed: m(['alumnas.ver']), viewAsEnded: false, sessionId: 's' };
    expect((await abrir()).type).toBe(NoAccess);
  });
});
```

`P test tests/clases-pagina.test.tsx` → PASA cuando existe la página (paso 11). Si importar la página en Vitest trae un módulo que no carga fuera de Next, se simula ese módulo con otro `vi.mock` y se dice cuál en el commit.

- [ ] **Paso 14: Correr y no romper lo de los demás.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-direcciones.spec.ts` → PASA en `computadora` y `telefono`. Después, en fila: `P test:e2e --project=preparar --project=computadora --project=telefono --project=tableta` (el panel entero: encender Clases cambia el menú y la barra; lo que falle por eso se arregla en su prueba con un comentario «B2») y `P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora` (la alumna: **0 fallas nuevas**; si una falla por los datos de Clases, se mueve el dato, no la prueba). Repetir la de la alumna con `P test:e2e:hora "<mañana 07:30>"` y `"<noche 21:30>"` (las dos puntas del día: la lista abierta y la llena cambian de día). La `lista` y la `tarde` **sí salen** en el horario de la alumna (regla 5): `git grep -nE "toHaveCount|coaches|\.length" -- tests/e2e/*.alumna.ts tests/e2e/alumna-helpers.ts` y revisar las que cuentan las clases o las coaches de hoy; si una cambia por eso, se mueve el dato, no la prueba. Las cuentas nuevas: `git grep -nE "toHaveCount|primeraFicha|nth\(0\)|first\(\)" -- tests/e2e/usuarios.spec.ts tests/e2e/contenido.spec.ts tests/e2e/cuenta.spec.ts tests/e2e/accesibilidad.spec.ts tests/e2e/capturas-panel.spec.ts`: si alguna cuenta las cuentas del equipo o toma la primera, se ajusta a las dos nuevas («Coach Clases» va antes de «Coach Prueba»). La ficha **Yuridia** (oculta, sin clases) sale en las listas de instructoras del panel (el horario de Ajustes, «Agregar una clase»): `git grep -nE "Andrea Silva Tappan|Valeria de Santiago Ruiz" -- tests/e2e` y ajustar con comentario «B2» la que cuente las coaches.

- [ ] **Paso 15: tsc, lint y Vitest.** `P exec tsc --noEmit -p .` · `P lint` · `P test` (con `tests/clases-pagina.test.tsx`).

- [ ] **Paso 16: La red.** `P red panel`: cambian el menú de computadora y la barra (Clases entra después de Inicio; sin «Más»: la barra de Gerencia y Recepción tiene 4) en las capturas que lo enseñan. También pueden cambiar `usuarios`, `usuarios-ficha` y `equipo` (las dos cuentas nuevas y la liga de Angelia existen también con la red); se dice cuáles y por qué, y si cambian se aplica lo del paso 12 (las cuentas pasan a `CLASES_DATOS`) y se vuelve a correr. Ninguna otra. **La base nueva, solo con el OK del usuario** (se pide en B13). `P red alumna`: 0 cambios (sin `CAPTURAS_CLASES` no hay datos de Clases).

- [ ] **Paso 17: Commit.** `git add src/components/shell/nav-items.ts tests/nav.test.ts src/lib/panel/clases src/lib/panel/hojas.ts tests/clases-direccion.test.ts tests/clases-dia.test.ts tests/panel-hojas.test.ts src/app/panel/clases scripts/e2e-prepare.ts tests/e2e/preparar.setup.ts tests/e2e/helpers.ts tests/e2e/clases-direcciones.spec.ts tests/clases-pagina.test.tsx` (y las pruebas ajustadas del paso 14) · `git commit -m "Clases: se enciende en el menú, la dirección del Inicio abre la clase o el día, el esqueleto de la página con sus hojas vacías y los datos de prueba de todas las pantallas de Clases"`.

---

### Tarea B3: el día

Spec: 3 (estados y renglones de apoyo del día), 6.2 («El día», «Vacío», cerrar y volver a abrir). Dibujo: bloque 1, `clases-cel` (p1) y `clases-pc` (p3, la mitad izquierda); bloque 6, `dias6` (el pie: «Este día ya pasó.», «Las listas se abren el día de la clase.», «Agregar una clase» y «Cerrar este día» en celular) y el domingo de `abrir6`. De la 3d: `PageHead` (5.1), la ropa de la pista en enlaces (`PISTA`, `PISTA_OPCION`, `PISTA_OPCION_OFF`, `PISTA_ELEGIDA_LIGA`, 4.2), `Entra` (5.1). De la parte A: `Forma`, `Pie` (A1), `FiguraLugares`, `lugaresDeClase` y `llegaron` (A3). De B2: `sePuedeAbrir` (`dia.ts`), `abrirClase` (`contexto.ts`, el contrato de A5: la ✕ y Atrás regresan al día). De la 2b (`7a19ac2`): `diaAction` (lo trae la página), las reglas de `acceso` (`src/lib/equipo/acceso.ts:59-96`). Depende de: B1 y B2 (corre a la vez que B5 y B6; B5 ya no toca `dia.ts`: sus funciones van en `clase.ts`). B4 vuelve a tocar `dia.ts` y su prueba: va después de unir B3.

**Decidido por el usuario el 2026-12-08 (dudas 17, 19 y 24):**
- **17, va «La que sigue»:** B3 hace el camino «con ella» del paso 4b, y suma el puntito «En clase / Ya terminó / Empieza en …» de las tarjetas de hoy (`p1-linea.js:58`) con `cuandoEmpieza` de `clase.ts` (B5): como B5 va en la misma tanda, ese puntito va en un último paso de B3, después de que B5 se una a `reservas-panel-clases` (con su prueba en `clases-dia.spec.ts` y la captura `dia-hoy`).
- **19, cerrar hoy con una clase ya empezada, como el dibujo** (`p1-linea.js:347-350`): con `cierreDelDia(clases) === 'dia'` y alguna clase `programada` a la vista, B3 no pinta el tropiezo «Hoy el estudio está cerrado»: pinta la lista del día y, arriba, «Hoy quedó cerrado desde las …» (la hora de la primera clase cancelada por el cierre) con «Volver a abrir el día» (solo con `clases.abrir`). La hora sale de una función pura nueva en `dia.ts`, `cerradoDesde(clases): string | null`, con sus casos en `tests/clases-dia.test.ts` (todo el día cancelado → `null`; una empezada y las demás canceladas por `'dia'` → la hora de la primera cancelada). En el navegador lo comprueba B12 al cerrar hoy (la clase empezada sigue a la vista con ese renglón).
- **24, «Mañana» y «Tarde» en computadora como el dibujo** (`p6-linea.js:61-64`): desde `lg`, una sola rejilla sin esos títulos, con «Abrir ya» en su renglón arriba a la derecha; en celular siguen los turnos con sus títulos. La comprobación visual de B3 lo mira a 1024, 1280 y 1440.

**Files:**
- Modify: `src/lib/panel/clases/dia.ts` (suma `etiquetaDeLugares` y `quedanDeClase`; con «La que sigue», también `laQueSigue`), `tests/clases-dia.test.ts`
- Modify: `src/app/panel/clases/vista-dia.tsx`
- Create: `tests/e2e/clases-dia.spec.ts`, `tests/e2e/capturas-clases-dia.spec.ts`

- [ ] **Paso 1: La prueba que falla de lo puro.** Al final de `tests/clases-dia.test.ts`:

```ts
describe('lo que dice cada tarjeta de sus lugares (spec 6.2; `dias6`, `lug`)', () => {
  const c = (ocupados: number, extra: Partial<{ terminada: boolean; faltas: number; apartados: number }> = {}) => ({
    terminada: extra.terminada ?? false,
    status: 'programada' as const,
    lugares: Array.from({ length: 5 }, (_, i) => ({
      reformer: { id: `r${i}`, number: i + 1, label: `${i + 1}` },
      apartado: i >= ocupados && i < ocupados + (extra.apartados ?? 0),
      reserva: i < ocupados ? ({ status: i < (extra.faltas ?? 0) ? 'falta' : 'tomada', attendance: null } as never) : null,
    })),
  });
  it('lo que viene: «n de 5» o «Llena»; un día sin abrir, «Sin abrir»', () => {
    expect(etiquetaDeLugares(c(3), 'hoy', false)).toBe('3 de 5');
    expect(etiquetaDeLugares(c(5), 'abierto', false)).toBe('Llena');
    expect(etiquetaDeLugares(c(0), 'sinAbrir', false)).toBe('Sin abrir');
  });
  it('lo que ya pasó: cuántas llegaron', () => {
    expect(etiquetaDeLugares(c(4, { terminada: true, faltas: 1 }), 'pasado', false)).toBe('Llegaron 3');
    expect(etiquetaDeLugares(c(1, { terminada: true }), 'pasado', false)).toBe('Llegó 1');
    expect(etiquetaDeLugares(c(0, { terminada: true }), 'pasado', false)).toBe('Nadie reservó');
  });
  it('a la coach: cuántas alumnas; un día sin abrir le dice también «Sin abrir» (spec 368; `libre-d.js:151`)', () => {
    expect(etiquetaDeLugares(c(1), 'hoy', true)).toBe('1 alumna');
    expect(etiquetaDeLugares(c(4), 'hoy', true)).toBe('4 alumnas');
    expect(etiquetaDeLugares(c(2), 'sinAbrir', true)).toBe('Sin abrir');
  });
  it('cuántos lugares quedan (la ficha ancha, `quedan`, p6-linea.js:20): no en lo que ya pasó ni en un día sin abrir', () => {
    expect(quedanDeClase(c(3), 'hoy')).toBe('Quedan 2 lugares');
    expect(quedanDeClase(c(4), 'abierto')).toBe('Queda 1 lugar');
    expect(quedanDeClase(c(5), 'abierto')).toBe('Llena');
    expect(quedanDeClase(c(2), 'sinAbrir')).toBeNull();
    expect(quedanDeClase(c(2, { terminada: true }), 'hoy')).toBeNull();
  });
  it('lo apartado para la lista de espera no está libre: 4 reservas y 1 apartado es «Llena»', () => {
    expect(etiquetaDeLugares(c(4, { apartados: 1 }), 'hoy', false)).toBe('Llena');
    expect(quedanDeClase(c(4, { apartados: 1 }), 'hoy')).toBe('Llena');
    // Con otro libre: lo ocupado son las reservas y queda uno (como `resumenLugares`, A3).
    expect(etiquetaDeLugares(c(3, { apartados: 1 }), 'hoy', false)).toBe('3 de 5');
    expect(quedanDeClase(c(3, { apartados: 1 }), 'hoy')).toBe('Queda 1 lugar');
  });
});
```

(Sumar `etiquetaDeLugares, quedanDeClase` al import de arriba.) `P test tests/clases-dia.test.ts` → FALLA: no existen.

- [ ] **Paso 2: El código de lo puro.** En `src/lib/panel/clases/dia.ts` (sumar `import { llegaron } from '@/lib/panel/lugares';` y `import { hayLugarLibre, textoLugares } from '@/lib/panel/reservar';`, puros; cuántos quedan lo dice solo A8, que no cuenta como libre lo apartado para la lista de espera):

```ts
/**
 * Lo que dice la tarjeta de sus lugares (`dias6`, `lug`): ya pasó, cuántas llegaron (decisión 10); sin abrir, «Sin
 * abrir» (también a la coach: spec 368); sin ninguno libre (lo apartado no lo está), «Llena»; si no, «n de 5». A la coach, cuántas alumnas tiene (no vende lugares).
 */
export function etiquetaDeLugares(c: Pick<ClaseEquipo, 'lugares' | 'terminada'>, estado: EstadoDelDia, esCoach: boolean): string {
  const ocupados = c.lugares.filter((l) => l.reserva).length;
  if (estado === 'pasado' || c.terminada) {
    const n = llegaron(c);
    return ocupados === 0 ? 'Nadie reservó' : n === 1 ? 'Llegó 1' : `Llegaron ${n}`;
  }
  if (estado === 'sinAbrir') return 'Sin abrir';
  if (esCoach) return ocupados === 1 ? '1 alumna' : `${ocupados} alumnas`;
  return hayLugarLibre(c) ? `${ocupados} de ${c.lugares.length}` : 'Llena';
}

/**
 * Cuántos lugares quedan (`quedan`, p6-linea.js:20): el renglón de la ficha ancha (`d-gc`). En lo que ya pasó y en un
 * día sin abrir no se pone: repetiría lo de abajo («Llegaron 3», «Sin abrir»; D-54).
 */
export function quedanDeClase(c: Pick<ClaseEquipo, 'lugares' | 'terminada'>, estado: EstadoDelDia): string | null {
  if (estado === 'pasado' || estado === 'sinAbrir' || c.terminada) return null;
  return textoLugares(c);
}
```

`P test tests/clases-dia.test.ts` → PASA.

- [ ] **Paso 3: La prueba de navegador que falla.** `tests/e2e/clases-dia.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

const dia = (page: import('@playwright/test').Page) => page.locator('[data-vista="dia"]');

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('hoy: el título, la tarjeta de la lista y abrirla', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    const tarjeta = dia(page).getByRole('link', { name: new RegExp(d.lista.etiqueta) });
    await expect(tarjeta).toContainText('4 de 5');
    if (info.project.name === 'computadora') {
      await expect(page.getByRole('heading', { level: 1 })).toContainText(/^Hoy, /);
      await expect(page.getByRole('navigation', { name: 'Días de esta semana' }).locator('[aria-current="date"]')).toContainText('HOY');
      // «Día | Semana» son enlaces (D21): las flechas no cambian de página.
      await expect(page.getByRole('navigation', { name: 'Qué se ve' }).getByRole('link', { name: 'Semana' })).toHaveAttribute('href', /vista=semana/);
    }
    await tarjeta.click();
    await expect(page).toHaveURL(new RegExp(`clase=${d.lista.id}`));
    await revisarAccesibilidad(page);
  });

  test('un día pasado: cuántas llegaron y «Este día ya pasó.»', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.pasado.dia }));
    await expect(dia(page).getByRole('link', { name: new RegExp(d.pasado.ocho.etiqueta) })).toContainText('Llegaron 3');
    await expect(dia(page).getByRole('link', { name: new RegExp(d.pasado.nueve.etiqueta) })).toContainText('Llegó 1');
    await expect(dia(page).getByText('Este día ya pasó.')).toBeVisible();
    await expect(dia(page).getByRole('button', { name: 'Agregar una clase' })).toHaveCount(0);
  });

  test('un día que ya ven: «Las listas se abren el día de la clase.»', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().visto.dia }));
    await expect(dia(page).getByText('Las listas se abren el día de la clase.')).toBeVisible();
  });

  // Cada tarjeta trae su forma angosta y su forma ancha (la caja elige cuál se ve): lo que dice se mira en el enlace.
  test('un día sin abrir: «Sin abrir» y «Abrir ya»', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().sinAbrir.dia }));
    await expect(dia(page).getByRole('link').first()).toContainText('Sin abrir');
    await expect(dia(page).getByRole('button', { name: 'Abrir ya' })).toBeVisible();
  });

  test('un día después de lo armado no ofrece «Abrir ya» (el servidor lo rechazaría: `sePuedeAbrir`)', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().cerradoTarde.dia }));
    await expect(dia(page).getByRole('link').first()).toContainText('Sin abrir');
    await expect(dia(page).getByRole('button', { name: 'Abrir ya' })).toHaveCount(0);
  });

  test('la tarde cerrada y una cancelada sola; «Agregar una clase» sigue (spec 353)', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTarde.dia }));
    await expect(dia(page).getByRole('link', { name: new RegExp(d.cerradoTarde.cancelada.etiqueta) })).toContainText('Cancelada');
    await expect(dia(page).getByText('La tarde está cerrada.')).toBeVisible();
    await expect(dia(page).getByText(/La cerró/)).toHaveCount(0);
    await expect(dia(page).getByRole('button', { name: 'Volver a abrir la tarde' })).toBeVisible();
    await expect(dia(page).getByRole('button', { name: 'Agregar una clase' })).toBeVisible();
  });

  test('el día cerrado', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTodo.dia }));
    await expect(dia(page).getByRole('heading', { name: `El ${d.cerradoTodo.nombre} el estudio está cerrado` })).toBeVisible();
    await expect(dia(page).getByText('Lo cerró Ximena.')).toBeVisible();
    await expect(dia(page).getByRole('button', { name: 'Volver a abrir el día' })).toBeVisible();
  });

  test('un día sin clases', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.sinClases.dia }));
    await expect(dia(page).getByRole('heading', { name: 'No hay clases este día' })).toBeVisible();
    await expect(dia(page).getByText('Elige otro día arriba.')).toBeVisible();
    if (d.sinClases.descansa) {
      await visit(page, enClases({ dia: d.sinClases.descansa.dia }));
      await expect(dia(page).getByText(/el estudio descansa\.$/)).toBeVisible();
    }
  });

  test('sin poder leer: el error con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${enClases({ dia: datosClases().hoy })}&fallar=dia`);
    await expect(dia(page).getByRole('alert')).toContainText('No pudimos cargar las clases');
    await expect(dia(page).getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve el día sin cerrar, sin abrir ni agregar', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().sinAbrir.dia }));
    await expect(dia(page).getByRole('link').first()).toContainText('Sin abrir');
    for (const b of ['Abrir ya', 'Cerrar este día', 'Agregar una clase']) await expect(page.getByRole('button', { name: b })).toHaveCount(0);
  });
});

test.describe('Abrir una clase desde el día y regresar (contrato de A5)', () => {
  test.use({ storageState: DUENA });
  test('la ✕ deja el día, y Atrás después no vuelve a abrir la clase; Atrás con la clase abierta también deja el día', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'La ✕ de la barra de arriba es de celular; en computadora cierra el primer paso de «dónde estás» (A5).');
    const d = datosClases();
    await visit(page, '/panel');
    await visit(page, enClases({ dia: d.hoy }));
    const tarjeta = dia(page).getByRole('link', { name: new RegExp(d.lista.etiqueta) });
    await tarjeta.click();
    await expect(page).toHaveURL(new RegExp(`clase=${d.lista.id}`));
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page).not.toHaveURL(/clase=/);
    await expect(dia(page)).toHaveAttribute('data-dia', d.hoy);
    // `abrirClase` empujó una entrada y la ✕ la quitó con `router.back()`: Atrás sale de Clases, no reabre la clase.
    await page.goBack();
    await expect(page).not.toHaveURL(/clase=/);
    await visit(page, enClases({ dia: d.hoy }));
    await tarjeta.click();
    await expect(page).toHaveURL(new RegExp(`clase=${d.lista.id}`));
    await page.goBack();
    await expect(page).not.toHaveURL(/clase=/);
    await expect(dia(page)).toHaveAttribute('data-dia', d.hoy);
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });
  test('hoy solo su clase, con cuántas alumnas; un día sin las suyas lo dice', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.hoy }));
    await expect(dia(page).getByRole('link', { name: new RegExp(d.lista.etiqueta) })).toContainText('4 alumnas');
    await expect(dia(page).getByRole('link', { name: new RegExp(d.tarde.etiqueta) })).toHaveCount(0);
    await visit(page, enClases({ dia: d.coachSinClases.dia }));
    await expect(dia(page).getByRole('heading', { name: 'No diste clases este día' })).toBeVisible();
  });
});
```

`$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-dia.spec.ts` → FALLA: la vista está vacía.

- [ ] **Paso 4: El código (camino «sin La que sigue»; el paso 4b dice qué se suma con ella).** `src/app/panel/clases/vista-dia.tsx` (valores: `libre-d.css`, `p1-linea.css` y `p6-linea.css`, tabla del paso 8; las tarjetas cambian de forma con el ancho de su caja, no de la pantalla). El corte de la caja es **34rem** (544 px): a 1280 con la clase al lado, la columna del día mide ≈ 572 (`libre-d.css:52-54`: `minmax(0,1fr) 404px`, relleno `36 32 32 40`) y el dibujo ya pone ahí la rejilla de 3; a 1024 (≈ 316 con el menú abierto, ≈ 452 cerrado) va en renglones:

```tsx
'use client';

import { CalendarX2, CircleX, Clock, Lock, Plus } from 'lucide-react';
import Link from 'next/link';
import { Entra } from '@/components/kit/entra';
import { PageHead } from '@/components/kit/page-head';
import { PISTA, PISTA_ELEGIDA_LIGA, PISTA_OPCION, PISTA_OPCION_OFF } from '@/components/kit/pista-estilos';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { Pie } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import {
  DIAS_CORTOS, cierreDelDia, clasesALaVista, estadoDelDia, etiquetaDeLugares, fraseVacio, nombreDelDia,
  quedanDeClase, quienCerro, rangoDeSemana, sePuedeAbrir, turnosDe, type EstadoDelDia,
} from '@/lib/panel/clases/dia';
import { hrefClases, lunesDe } from '@/lib/panel/clases/direccion';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { useContextoDeClases, useHojasDeClases } from './contexto';
import { ErrorAlCargar, Tropiezo } from './tropiezo';

export type VistaDiaProps = { dia: string; clases: ClaseEquipo[] | null; error: string | null; claseAbierta: string | null };

const TURNO = { manana: 'Mañana', tarde: 'Tarde' } as const;
const LA_PARTE = { manana: 'La mañana', tarde: 'La tarde' } as const;

/**
 * Botón de texto (`c-tx`, libre-c.css:23-25; p1-linea.css:5-6; p5-v2.css:279): 14/500 subrayado en `rgba(44,44,44,.55)`;
 * en computadora sin línea hasta pasar el ratón, y en tierra; al tocar, .6.
 */
const TEXTO =
  'inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium underline decoration-ink/55 underline-offset-4 transition-[color,opacity,text-decoration-color] duration-200 ease-ui active:opacity-60 lg:decoration-transparent lg:hover:text-em lg:hover:decoration-current';

/** El día (celular p1 y `dias6`; computadora p3 a la izquierda y `abrir6-pc`). Conserva la raíz con `data-vista="dia"` y `data-dia` (B2). */
export function VistaDia({ dia, clases, error, claseAbierta }: VistaDiaProps) {
  const { permisos, ventana, yendo } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const estado = estadoDelDia(dia, ventana);
  const esCoach = !permisos.has('clases.ver_todas');
  const puedeAbrir = permisos.has('clases.abrir') && estado !== 'pasado';
  const puedeCerrar = permisos.has('clases.cancelar') && !esCoach && estado !== 'pasado';
  // «Abrir ya» solo hasta lo armado: después, `abrirDia` lanza `aunSinClases` (D3; `sePuedeAbrir`, B2).
  const abrirYa = estado === 'sinAbrir' && permisos.has('clases.abrir') && sePuedeAbrir(dia, ventana);
  const cierre = clases ? cierreDelDia(clases) : null;
  const aLaVista = clases ? clasesALaVista(clases) : [];
  const turnos = turnosDe(aLaVista);
  const vacio = aLaVista.length === 0 && !cierre;
  const lunes = lunesDe(dia);
  const cerrarDia = puedeCerrar && cierre !== 'dia' && aLaVista.some((c) => c.status === 'programada') && (
    // El candado de 14 (`d-cierra`, libre-d.css:609; p1-linea.js:66).
    <button type="button" className={TEXTO} onClick={() => abrir({ tipo: 'cerrar-dia', dia })}>
      <Lock aria-hidden className="size-3.5" /> Cerrar este día
    </button>
  );
  // Gerencia ve siempre «Agregar una clase» en un día que no pasó (spec 353). En ancho, la última ficha de la rejilla
  // (`d-gc d-abre`, libre-d.css:341-342; p6-linea.js:64); en angosto, abajo junto a «Cerrar este día» (`b6-pd`).
  const fichaAgregar = puedeAbrir && (
    <li className="hidden @min-[34rem]:block">
      <button
        type="button"
        onClick={() => abrir({ tipo: 'agregar', dia })}
        className="flex min-h-[136px] w-full flex-col items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-ink/55 text-muted-foreground transition-[scale,background-color] duration-200 ease-ui hover:bg-sand active:scale-[.975]"
      >
        <Plus aria-hidden className="size-[22px]" />
        <b className="text-[15px] font-bold">Agregar una clase</b>
      </button>
    </li>
  );

  return (
    <section data-vista="dia" data-dia={dia} aria-label="El día" aria-busy={yendo || undefined} className="flex flex-col gap-4">
      {/* Computadora: el título con la semana arriba, «Día | Semana» y los siete días (p3; en celular, B4). */}
      <div className="hidden flex-col gap-4 lg:flex">
        <PageHead eyebrow={rangoDeSemana(lunes)} title={diaDeLaClase(dia, ventana.hoy)} actions={cerrarDia || undefined} />
        {/* Enlaces con la ropa de la pista (D21; como los filtros de Avisos de la 3d): las flechas no cambian de página. */}
        <nav aria-label="Qué se ve" className={cn(PISTA, 'w-fit')}>
          <Link href={hrefClases({ dia })} scroll={false} aria-current="page" className={cn(PISTA_OPCION, PISTA_ELEGIDA_LIGA)}>
            Día
          </Link>
          <Link href={hrefClases({ vista: 'semana', semana: lunes })} scroll={false} className={cn(PISTA_OPCION, PISTA_OPCION_OFF)}>
            Semana
          </Link>
        </nav>
        <nav aria-label="Días de esta semana" className="grid grid-cols-7 gap-2.5">
          {Array.from({ length: 7 }, (_, i) => addDays(lunes, i)).map((f) => (
            <Link
              key={f}
              href={hrefClases({ dia: f })}
              scroll={false}
              aria-current={f === dia ? 'date' : undefined}
              aria-label={`${nombreDelDia(f)} ${Number(f.slice(8))}`}
              className={cn(
                'flex h-16 flex-col items-center justify-center gap-[3px] rounded-full bg-card shadow-card transition-[scale,background-color,color] duration-200 ease-ui hover:bg-sand active:scale-[.975]',
                f === dia && 'bg-ink text-luma-ivory shadow-none hover:bg-ink',
              )}
            >
              <em className={cn('text-[12px] font-semibold not-italic leading-none tracking-[.06em] text-muted-foreground', f === dia && 'text-luma-ivory')}>
                {f === ventana.hoy ? 'HOY' : DIAS_CORTOS[weekdayOf(f)]}
              </em>
              <b className="font-heading text-[20px] font-normal leading-none">{Number(f.slice(8))}</b>
            </Link>
          ))}
        </nav>
      </div>

      {error ? (
        <ErrorAlCargar que="las clases" />
      ) : yendo || !clases ? (
        // Una tarjeta con «Cargando las clases…» y tres huesos de 56 (`p6-linea.js:52`; `c-car`, libre-c.css:50).
        <div className="flex flex-col gap-2.5 rounded-[24px] bg-card p-5 shadow-card lg:p-6">
          <p className="text-[13px] text-muted-foreground">Cargando las clases…</p>
          <Forma alto={56} renglones={3} />
        </div>
      ) : cierre === 'dia' ? (
        <Tropiezo
          icono={<Lock aria-hidden />}
          titulo={dia === ventana.hoy ? 'Hoy el estudio está cerrado' : `El ${nombreDelDia(dia)} ${Number(dia.slice(8))} el estudio está cerrado`}
          texto={`Lo cerró ${quienCerro(clases, 'dia') ?? 'el estudio'}.`}
          accion={puedeAbrir && <Button variant="outline" onClick={() => abrir({ tipo: 'reabrir', dia, parte: 'dia' })}>Volver a abrir el día</Button>}
        />
      ) : vacio ? (
        <Tropiezo
          icono={<CalendarX2 aria-hidden />}
          {...fraseVacio({ pasado: estado === 'pasado', esCoach, descansa: ventana.descansa.includes(weekdayOf(dia)), nombreDia: nombreDelDia(dia) })}
          accion={puedeAbrir && <Button variant="outline" onClick={() => abrir({ tipo: 'agregar', dia })}>Agregar una clase</Button>}
        />
      ) : (
        <div className="@container flex flex-col gap-4">
          {(cierre === 'manana' || cierre === 'tarde') && (
            // Una parte cerrada: un solo renglón arriba, bajo los días (`b1-nota`, p1-linea.css:128-131; p1-linea.js:350),
            // sin «La cerró …» (D-54). «Volver a abrir» va en la frase; su nombre dice cuál parte (B12 lo busca así).
            <p className="flex items-start gap-2.5 text-[15px] leading-[1.4]">
              <Lock aria-hidden className="mt-0.5 size-[18px] shrink-0 text-em" />
              <span>
                {LA_PARTE[cierre]} está cerrada.{' '}
                {puedeAbrir && (
                  <button type="button" aria-label={`Volver a abrir ${LA_PARTE[cierre].toLowerCase()}`} className={cn(TEXTO, 'inline min-h-0')} onClick={() => abrir({ tipo: 'reabrir', dia, parte: cierre })}>
                    Volver a abrir
                  </button>
                )}
              </span>
            </p>
          )}
          {turnos.map((t, n) => (
            <section key={t.turno} aria-label={TURNO[t.turno]} className="flex flex-col gap-2.5">
              {/* `d-sec` (libre-d.css:21-23); el `h2` en Outfit: `globals.css` pone serif a todo `h2`. */}
              <header className="mt-2 flex min-h-7 items-center justify-between gap-3">
                <h2 className="font-sans text-[12px] leading-normal font-semibold tracking-[.2em] text-muted-foreground uppercase">{TURNO[t.turno]}</h2>
                {n === 0 && abrirYa && (
                  // `c-tx b6-ya`: 15 px, carbón, `-8 0` (p6-linea.css:29; libre-d.css:23). Junto al primer turno (spec 369).
                  <button type="button" className={cn(TEXTO, '-my-2 text-[15px]')} onClick={() => abrir({ tipo: 'abrir-ya', dia })}>
                    Abrir ya
                  </button>
                )}
              </header>
              <ul className="grid gap-2.5 @min-[34rem]:grid-cols-3 @min-[34rem]:gap-3">
                {t.clases.map((c, i) => (
                  <li key={c.id}>
                    <Entra i={Math.min(i, 4)}>
                      <TarjetaClase clase={c} estado={estado} esCoach={esCoach} abierta={c.id === claseAbierta} />
                    </Entra>
                  </li>
                ))}
                {n === turnos.length - 1 && fichaAgregar}
              </ul>
            </section>
          ))}
          {/* Las dos partes con clases cerradas o canceladas y nada a la vista: la ficha sola. */}
          {turnos.length === 0 && fichaAgregar && <ul className="grid gap-3 @min-[34rem]:grid-cols-3">{fichaAgregar}</ul>}
          {/* El pie (`dias6`): un solo renglón de apoyo, el que toca. */}
          {aLaVista.length > 0 && <PieDelDia estado={estado} />}
          {/* Angosto (celular, o la columna del día a 1024): agregar y cerrar abajo (`b6-pd`, p6-linea.css:35-37). En
              ancho, agregar es la ficha; en computadora, cerrar va junto al título. */}
          {(puedeAbrir || cerrarDia) && (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-7">
              {puedeAbrir && (
                <span className="contents @min-[34rem]:hidden">
                  <button type="button" className={TEXTO} onClick={() => abrir({ tipo: 'agregar', dia })}>
                    <Plus aria-hidden className="size-[18px] text-em" /> Agregar una clase
                  </button>
                </span>
              )}
              {cerrarDia && <span className="contents lg:hidden">{cerrarDia}</span>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function PieDelDia({ estado }: { estado: EstadoDelDia }) {
  if (estado === 'pasado') return <Pie icono={<Clock aria-hidden />}>Este día ya pasó.</Pie>;
  if (estado === 'abierto') return <p className="text-[14px] text-muted-foreground">Las listas se abren el día de la clase.</p>;
  return null;
}

/** La hora (`d-h`, libre-d.css:7-8): serif, y «AM» en Outfit 600 de 12, `.12em`, apagado (en «La que sigue», en carbón). */
function Hora({ time, className, tachada, amEnCarbon }: { time: string; className?: string; tachada?: boolean; amEnCarbon?: boolean }) {
  const [hm, ap] = timeLabel(time).split(' ');
  return (
    <b className={cn('font-heading text-[28px] leading-none font-normal whitespace-nowrap', tachada && 'line-through decoration-[1.5px] opacity-50', className)}>
      {hm}
      <i className={cn('ml-[5px] font-sans text-[12px] font-semibold tracking-[.12em] not-italic', amEnCarbon ? 'text-ink' : 'text-muted-foreground')}>{ap}</i>
    </b>
  );
}

/**
 * La foto de la coach (`d-ft`, libre-d.css:9-16): 48×64 con radio 12 en celular; en computadora, 32×42 en arco. `xl`
 * (la de «La que sigue», 310-313 y 322-327): 96×124 en celular, 84×108 en computadora. Sin foto, su inicial en serif.
 * Cancelada, en gris (spec 6.2; `b1-kc`, p1-linea.css:140).
 */
function FotoCoach({ coach, gris, xl }: { coach: ClaseEquipo['coach']; gris?: boolean; xl?: boolean }) {
  return (
    <span
      aria-hidden
      style={coach.photo ? { backgroundImage: `url(${coach.photo})` } : undefined}
      className={cn(
        'grid shrink-0 place-items-center bg-sand bg-cover bg-top',
        xl
          ? 'h-[124px] w-24 self-end rounded-[999px_999px_14px_14px] bg-card lg:h-[108px] lg:w-[84px] lg:self-center lg:bg-sand'
          : 'h-16 w-12 rounded-[12px] lg:h-[42px] lg:w-8 lg:rounded-[999px_999px_8px_8px]',
        gris && 'opacity-70 grayscale',
      )}
    >
      {!coach.photo && <b className={cn('font-heading font-normal', xl ? 'text-[38px] lg:text-[34px]' : 'text-[20px] lg:text-[16px]')}>{coach.first.charAt(0)}</b>}
    </span>
  );
}

/** Abre la clase con `abrirClase` (H3: marca que se abrió aquí, y la ✕ y Atrás regresan al día); Ctrl, ⌘, Mayús o el botón de en medio, otra pestaña. */
function useAbrirLaClase(id: string) {
  const { abrirClase } = useContextoDeClases();
  return (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    abrirClase(id);
  };
}

/**
 * Una clase del día, con sus dos formas en el mismo enlace (la caja elige cuál se ve; el nombre lo da `aria-label`):
 * - Angosta (celular, o la columna del día a 1024): renglón `d-cc` (libre-d.css:174-180; libre-d.js:130-134): la foto,
 *   la hora y «con Cami» debajo; a la derecha, los lugares y la figura. La coach, sin foto (20 a la izquierda) y
 *   «4 alumnas» bajo la hora.
 * - Ancha (desde 34rem de caja): ficha `d-gc` (libre-d.css:330-340; libre-d.js:148-152): la hora y la foto arriba,
 *   «con Cami», cuántos quedan y, abajo, la figura con «n de 5».
 * Cancelada: «Cancelada» con su ✕, la hora tachada al .5, sin figura ni lugares, la foto en gris (p1-linea.css:136-140).
 * La abierta, en arena y sin sombra (`d-gc.on`). Al pasar el ratón (computadora), sube 2 con sombra (`d-fx`, libre-d.css:539).
 * «N en espera» del dibujo no sale: `diaAction` no trae la fila (solo `claseParaEquipo`).
 */
function TarjetaClase({ clase: c, estado, esCoach, abierta }: { clase: ClaseEquipo; estado: EstadoDelDia; esCoach: boolean; abierta: boolean }) {
  const alTocar = useAbrirLaClase(c.id);
  const cancelada = c.status === 'cancelada';
  const lugares = etiquetaDeLugares(c, estado, esCoach);
  const queda = esCoach ? null : quedanDeClase(c, estado);
  const quien = esCoach ? lugares : `con ${c.coach.first}`;
  const figura = !cancelada && <FiguraLugares lugares={lugaresDeClase(c)} tamano="chica" etiqueta={`Clase de ${laHora(c.time)}`} />;
  const marcaCancelada = (
    <em className="inline-flex items-center gap-[7px] text-[14px] text-muted-foreground not-italic">
      <CircleX aria-hidden className="size-[18px]" /> Cancelada
    </em>
  );
  return (
    <Link
      href={hrefClases({ dia: c.localDate, clase: c.id })}
      scroll={false}
      onClick={alTocar}
      aria-current={abierta ? 'true' : undefined}
      aria-label={`${timeLabel(c.time)}, ${esCoach ? '' : `con ${c.coach.first}, `}${cancelada ? 'Cancelada' : lugares}`}
      className={cn(
        'block rounded-[24px] bg-card text-left shadow-card transition-[scale,translate,box-shadow,background-color] duration-200 ease-ui active:scale-[.975] @min-[34rem]:rounded-[20px]',
        'lg:hover:-translate-y-0.5 lg:hover:shadow-[var(--sh-card),0_16px_30px_-20px_rgba(70,48,24,.45)]',
        abierta && 'bg-sand shadow-none lg:hover:translate-y-0 lg:hover:shadow-none',
      )}
    >
      <span className={cn('flex min-h-[88px] items-center gap-3.5 py-3 pr-[18px] @min-[34rem]:hidden', esCoach ? 'pl-5' : 'pl-3')}>
        {!esCoach && <FotoCoach coach={c.coach} gris={cancelada} />}
        <span className="flex min-w-0 flex-col gap-[7px]">
          <Hora time={c.time} tachada={cancelada} />
          <em className="truncate text-[15px] leading-[1.2] text-muted-foreground not-italic">{quien}</em>
        </span>
        <span className="ml-auto flex flex-col items-end gap-[5px] text-right">
          {cancelada ? marcaCancelada : (
            <>
              {!esCoach && <b className="text-[15px] font-medium">{lugares}</b>}
              {figura}
            </>
          )}
        </span>
      </span>
      <span className="hidden min-h-[136px] flex-col items-start gap-1 px-4 py-3.5 @min-[34rem]:flex">
        <span className="mb-1.5 flex w-full items-center justify-between gap-2">
          <Hora time={c.time} tachada={cancelada} className="text-[26px]" />
          {!esCoach && <FotoCoach coach={c.coach} gris={cancelada} />}
        </span>
        <b className="text-[16px] leading-[1.3] font-medium">{quien}</b>
        {cancelada ? marcaCancelada : queda && <em className="text-[14px] leading-[1.3] text-muted-foreground not-italic">{queda}</em>}
        {!cancelada && (
          <span className="mt-auto flex items-center gap-2 pt-2">
            {figura}
            {!esCoach && <i className="text-[14px] font-medium not-italic">{lugares}</i>}
          </span>
        )}
      </span>
    </Link>
  );
}
```

- [ ] **Paso 4b: «La que sigue»: los dos caminos.** **Contestada (duda 17, 2026-12-08): va; se hace el camino «con ella».** La spec (378) dice que «Abrir la clase» («ver la lista de la que sigue, bloque 1») se queda, y la vista elegida del día es `'sigue'` (`p1-linea-conf.js:18`; `libre-d.js:533-534`): arriba del día de hoy, la primera clase que no ha empezado, en grande, en celular y en computadora (`p6-linea.js:61-74`, `destacada(…, 'cel' | 'pc')`).

**Camino «sin ella»:** el código del paso 4 tal cual; las capturas y la comprobación del paso 8 sin la fila de «La que sigue». En el commit: «Sin "La que sigue" (respuesta del usuario del …)».

**Camino «con ella»:** lo del paso 4 y, además:

1. Lo puro, con su prueba primero (al final de `tests/clases-dia.test.ts`; `studioInstant` de `@/lib/booking/time`; `P test tests/clases-dia.test.ts` → FALLA, y luego PASA):

```ts
describe('la que sigue (`sigueH`, libre-d.js:137)', () => {
  const k = (time: string, extra: Partial<{ status: 'programada' | 'cancelada'; terminada: boolean }> = {}) => ({
    id: time, status: 'programada' as 'programada' | 'cancelada', terminada: false, startsAt: studioInstant('2026-12-09', time), ...extra,
  });
  const hoy = [k('08:00'), k('09:00', { status: 'cancelada' }), k('10:00'), k('18:00')];
  it('la primera que no ha empezado ni se canceló; sin reloj (en el servidor), ninguna', () => {
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '07:00'))?.id).toBe('08:00');
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '08:30'))?.id).toBe('10:00');
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '19:00'))).toBeNull();
    expect(laQueSigue(hoy, null)).toBeNull();
  });
});
```

```ts
/** La que sigue (`sigueH`, libre-d.js:137): la primera clase de hoy que no ha empezado ni se canceló. Sin reloj, ninguna. */
export function laQueSigue<T extends Pick<ClaseEquipo, 'status' | 'terminada' | 'startsAt'>>(clases: readonly T[], ahora: Date | null): T | null {
  if (!ahora) return null;
  return clases.find((c) => c.status === 'programada' && !c.terminada && c.startsAt.getTime() > ahora.getTime()) ?? null;
}
```

2. En `VistaDia` (sumar `useEffect, useState` de `react` y `laQueSigue` al import de `dia`): la que sigue sale de las listas y va arriba, después del renglón de una parte cerrada.

```tsx
  const ahora = useAhora();
  const sigue = estado === 'hoy' ? laQueSigue(aLaVista, ahora) : null;
  const turnos = turnosDe(sigue ? aLaVista.filter((c) => c.id !== sigue.id) : aLaVista); // en lugar de turnosDe(aLaVista)
  // …dentro del `@container`, después del renglón de una parte cerrada:
  {sigue && <LaQueSigue clase={sigue} esCoach={esCoach} abierta={sigue.id === claseAbierta} />}
```

```tsx
/** El reloj de la pantalla: `null` en el servidor (nada depende de la hora al pintar), y cada minuto en el navegador (el mismo de B5). */
function useAhora() {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    setAhora(new Date());
    const t = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

/**
 * La que sigue, en grande (`d-sig`, libre-d.css:314-327; libre-d.js:139-147): «La que sigue», la hora (44; 48 en
 * computadora) con «AM» en carbón, con quién (16), la figura y cuántos quedan (15/500), y la foto `xl` a la derecha.
 * Celular: arena, `18`, radio 24, con «Abrir la clase» (botón principal de 48, 8 arriba). La coach en celular la ve al
 * centro (`d-sig.ce`, 481-485): sin foto, la hora de 54, «Tu clase · 4 alumnas» y «Pasar lista». Computadora: blanca con
 * sombra, `20 24`, al centro y sin botón; abierta, arena (`d-sig.on`); al pasar el ratón sube 2 (`d-fx`, 539).
 */
function LaQueSigue({ clase: c, esCoach, abierta }: { clase: ClaseEquipo; esCoach: boolean; abierta: boolean }) {
  const alTocar = useAbrirLaClase(c.id);
  const queda = quedanDeClase(c, 'hoy') ?? '';
  const quien = esCoach ? `Tu clase · ${etiquetaDeLugares(c, 'hoy', true)}` : `con ${c.coach.first}`;
  return (
    <Link
      href={hrefClases({ dia: c.localDate, clase: c.id })}
      scroll={false}
      onClick={alTocar}
      aria-current={abierta ? 'true' : undefined}
      aria-label={`La que sigue: ${timeLabel(c.time)}, ${quien}, ${queda}`}
      className={cn(
        'flex items-stretch justify-between gap-3.5 rounded-[24px] bg-sand p-[18px] text-left transition-[scale,translate,box-shadow,background-color] duration-200 ease-ui active:scale-[.975]',
        'lg:items-center lg:bg-card lg:px-6 lg:py-5 lg:shadow-card lg:hover:-translate-y-0.5 lg:hover:shadow-[var(--sh-card),0_16px_30px_-20px_rgba(70,48,24,.45)]',
        abierta && 'lg:bg-sand lg:shadow-none lg:hover:translate-y-0 lg:hover:shadow-none',
        esCoach && 'max-lg:flex-col max-lg:items-center max-lg:gap-3 max-lg:text-center',
      )}
    >
      <span className={cn('flex min-w-0 flex-col items-start gap-2', esCoach && 'max-lg:w-full max-lg:items-center')}>
        <em className="text-[14px] font-medium not-italic">La que sigue</em>
        <Hora time={c.time} amEnCarbon className={cn('text-[44px] tracking-[-.02em] lg:text-[48px]', esCoach && 'max-lg:text-[54px]')} />
        <em className="text-[16px] leading-[1.2] not-italic">{quien}</em>
        <span className="flex items-center gap-2.5 text-[15px]">
          <FiguraLugares lugares={lugaresDeClase(c)} tamano="chica" etiqueta={`Clase de ${laHora(c.time)}`} />
          <b className="font-medium">{queda}</b>
        </span>
        <span className="mt-2 inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-6 text-[15px] font-medium text-luma-ivory lg:hidden">
          {esCoach ? 'Pasar lista' : 'Abrir la clase'}
        </span>
      </span>
      {!esCoach && <FotoCoach coach={c.coach} xl />}
    </Link>
  );
}
```

3. La prueba de navegador (paso 3): en «hoy», `toContainText('4 de 5')` pasa a `toContainText(/4 de 5|Queda 1 lugar/)` (la de `lista` puede ser la que sigue), y se suma, en `Gerencia`:

```ts
  test('hoy: «La que sigue» sale una vez y no se repite abajo', async ({ page }) => {
    await visit(page, enClases({ dia: datosClases().hoy }));
    const sigue = dia(page).getByRole('link', { name: /^La que sigue: / });
    // Depende de la hora a la que corre: si hoy ya no queda clase por empezar, no sale (lo prueba lo puro; con
    // `pnpm test:e2e:hora` se corre también a una hora de la mañana).
    if ((await sigue.count()) === 0) return;
    const hora = (await sigue.getAttribute('aria-label'))!.replace(/^La que sigue: /, '').split(',')[0];
    await expect(dia(page).getByRole('link', { name: new RegExp(`^${hora},`) })).toHaveCount(0);
  });
```

4. Las capturas: `dia-hoy` y `dia-hoy-con-clase` ya la enseñan (a la hora fija de las capturas); la de la coach, `dia-coach`. La comprobación visual suma la fila «La que sigue» de la tabla del paso 8. Con el reloj, el dibujo también pone en las tarjetas de hoy «En clase» o «Ya terminó» con su punto (`cuando`, p1-linea.js:58): no entra en ningún camino de B3 (lo dice la duda).

- [ ] **Paso 5: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-dia.spec.ts tests/e2e/clases-direcciones.spec.ts` → PASAN en `computadora` y `telefono`.

- [ ] **Paso 6: tsc y lint.** `P exec tsc --noEmit -p .` · `P lint` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/vista-dia.tsx` → solo `import type`.

- [ ] **Paso 7: Las capturas.** `tests/e2e/capturas-clases-dia.spec.ts` (la forma de `capturas-panel.spec.ts`; las de las otras tareas copian esta cabecera y cambian sus casos):

```ts
import { test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { COACH_CLASES, DUENA, datosClases, enClases, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

async function foto(page: Page, info: TestInfo, ruta: string, nombre: string) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.describe('el día · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.hoy }), 'dia-hoy');
    // Como el dibujo de computadora, que siempre trae la clase a la derecha: a 1280 la rejilla de 3 cabe junto a ella.
    await foto(page, info, enClases({ dia: d.hoy, clase: d.lista.id }), 'dia-hoy-con-clase');
    await foto(page, info, enClases({ dia: d.pasado.dia }), 'dia-pasado');
    await foto(page, info, enClases({ dia: d.visto.dia }), 'dia-visto');
    await foto(page, info, enClases({ dia: d.sinAbrir.dia }), 'dia-sin-abrir');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia }), 'dia-tarde-cerrada');
    await foto(page, info, enClases({ dia: d.cerradoTodo.dia }), 'dia-cerrado');
    await foto(page, info, enClases({ dia: d.sinClases.dia }), 'dia-vacio');
    await foto(page, info, `${enClases({ dia: d.hoy })}&fallar=dia`, 'dia-error');
  });
});

test.describe('el día · Coach', () => {
  test.use({ storageState: COACH_CLASES });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.hoy }), 'dia-coach');
    await foto(page, info, enClases({ dia: d.coachSinClases.dia }), 'dia-coach-vacio');
  });
});
```

Cargando: se mira a mano con la red lenta de las herramientas del navegador (el `loading.tsx` de B2 y la forma de `VistaDia` mientras `yendo`); no se captura (depende del tiempo).

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-dia.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 8: La comprobación visual.** Con el procedimiento del plan («En cada tarea de pantalla»): 390 junto a `clases-cel` (p1) y `dias6-cel` (`p.dias6.que=hoy|pas|fut`); 1024, 1280 y 1440 junto a `clases-pc` (p3) y `abrir6-pc` con la hoja cerrada (`p.abrir6.paso=no`: el día de computadora con lo del bloque 6, la ficha «Agregar una clase»; si esa opción no existe, abrir la página y cerrar la hoja a mano). El dibujo de computadora trae siempre la clase a la derecha: se mira junto a `dia-hoy-con-clase`. Los valores (del CSS; la variante elegida en `p1-linea-conf.js`: figura `ref` en celular y `pun` en computadora, vista `sigue`):

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Fondo, tarjeta, sombra, radio | `#f9f3e8`, `#fff`, `0 4px 24px rgba(178,102,90,.06)`, 24 | `libre-linea.css:7-17` |
| Semana arriba del título (computadora) | 12/600/`.2em`, mayúsculas, apagado | `libre-d.css:4` |
| Título (computadora) | 40, `1.1`, `-.025em` (32 con la clase al lado) | `libre-d.css:56-58` |
| «Día \| Semana» | enlaces con la ropa de la pista de la 3d (D-49; D21), en su renglón bajo el título | `p5-v2.css:167-176`, `299-302`; `p1-linea.js:157` |
| Días de la semana | 7 columnas, 10 entre ellos, 64 de alto, píldora, 3 entre `em` y `b`; `em` 12/600/`.06em` apagado, «HOY» el de hoy; `b` serif 20; el elegido carbón con letra marfil `#f9f3e8` y sin sombra; al pasar, arena | `libre-d.css:164-171`; `p6-linea.js:43` |
| Turno (cabecera) | flex, alto mín. 28, 8 arriba; `h2` 12/600/`.2em`, mayúsculas, apagado, en Outfit | `libre-d.css:4`, `21-23` |
| «Abrir ya» | `c-tx` de 15, carbón, margen `-8 0` | `p6-linea.css:29`, `libre-d.css:23` |
| Botones de texto | 14/500, subrayado `rgba(44,44,44,.55)` a 4; en computadora sin línea hasta pasar el ratón, y en tierra; al tocar, .6 | `libre-c.css:23-25`, `p1-linea.css:5-6`, `p5-v2.css:279` |
| Agregar y cerrar (angosto) | «más» de 18 en tierra; candado de 14; 28 entre ellos, 4 arriba, al centro | `p6-linea.css:35-37`, `libre-d.css:609` |
| Renglón de clase (angosto) | alto mín. 88, `12 18 12 12` (20 a la izquierda sin foto), 14 entre piezas; foto 48×64 radio 12 (computadora 32×42 en arco); hora serif 28 con «AM» Outfit 600/12/`.12em` apagado; «con Cami» 15 apagado, 7 bajo la hora; a la derecha, lugares 15/500 y la figura, 5 entre ellos | `libre-d.css:7-16`, `174-180`; `libre-d.js:130-134` |
| Ficha de clase (ancha) | 3 columnas, 12 entre ellas; alto mín. 136, `14 16`, radio 20, 4 entre piezas; arriba la hora (26) y la foto, 6 abajo; «con Cami» 16/500; cuántos quedan 14 apagado; abajo la figura y «n de 5» 14/500, 8 entre ellos y 8 arriba; al pasar, sube 2 con sombra | `libre-d.css:329-340`, `539`; `libre-d.js:148-152` |
| «Agregar una clase» (ancho) | la última ficha: línea punteada 1.5 `rgba(44,44,44,.55)`, sin fondo ni sombra, letra apagada, «más» de 22 y 15 px | `libre-d.css:341-342`; `p6-linea.js:64` |
| La figura | reformers en celular, círculos en computadora (`FiguraLugares`, A3) | `p1-linea-conf.js:16` |
| Cancelada | «Cancelada» 14 apagado con ✕ de 18; hora tachada 1.5 al .5; sin figura ni lugares; foto en gris (spec 6.2) | `p1-linea.css:136-140`, `libre-d.css:19` |
| Una parte cerrada | un renglón arriba: candado de 18 en tierra, 15/`1.4`, 10 entre ícono y texto; «Volver a abrir» en la frase | `p1-linea.css:128-131`; `p1-linea.js:350` |
| Pie pasado | `Pie` (14 apagado, centrado, reloj en tierra) | `p1-linea.css:43-45` |
| Pie «Las listas…» | 14 apagado | `libre-d.css:24` |
| Vacío y cerrado | columna, 8 entre piezas, `44 24`; ícono de 34 en tierra (cerrado: candado); botón con línea (`c-bt sec`) | `libre-c.css:44-48`; `p1-linea.js:60-66` |
| Cargando | en tarjeta: «Cargando las clases…» 13 apagado y tres huesos de 56 | `p6-linea.js:52`, `libre-c.css:49-50` |
| «La que sigue» (solo camino «con ella») | celular arena, `18`, radio 24, 14 entre piezas, 8 dentro; hora 44 (coach 54) y 48 en computadora; «con Cami» 16; lugares 15; foto 96×124 (84×108); computadora blanca con sombra, `20 24`, abierta arena | `libre-d.css:310-327`, `481-485` |
| Entrada de las tarjetas | `d-apa` .46 s, escalonado .05 s → `Entra` de la 3d (≤ 250 ms, D-47) | `libre-d.css:519-525` |

Renglones de apoyo (D-54), contados: el pie (uno: «Este día ya pasó.» o «Las listas se abren el día de la clase.»; tabla de la sección 3), el de cerrado («Lo cerró …», que dice quién) y el del vacío («Elige otro día arriba.» o «… descansa.»). Ninguno más: una parte cerrada dice solo «La tarde está cerrada.» (sin «La cerró …», D-54). Efectos (D-47): las tarjetas llegan con `Entra`; al pasar el ratón (computadora) suben 2 con sombra; al tocar, se hunden (`scale .975`); el día elegido cambia de color en 200 ms; nada con movimiento reducido (lo apaga `Entra` y la regla global de la 3d). A 1024 con el menú abierto o cerrado, las clases van en renglón (la caja no llega a 34rem) y la foto cabe en su columna (spec 6.2, «A 1024»); a 1280 con la clase al lado, la rejilla de 3 como el dibujo (si no cabe, se ajusta el corte y se dice en el commit); sin cortes.

En el commit, lo que no coincide y por qué: «Agregar una clase» (D-55; el dibujo dice «Abrir una clase»); computadora con «Mañana» y «Tarde» (el dibujo de la vista `sigue` pone una sola rejilla: duda del informe); sin «N en espera» ni el punto de «En clase» en las tarjetas.

- [ ] **Paso 9: Commit.** `git add src/lib/panel/clases/dia.ts tests/clases-dia.test.ts src/app/panel/clases/vista-dia.tsx tests/e2e/clases-dia.spec.ts tests/e2e/capturas-clases-dia.spec.ts` · `git commit -m "Clases: el día, con sus turnos, la clase cancelada tachada, la tarde o el día cerrados, el vacío y el pie de cada día"` (en el cuerpo, lo que no coincide con el dibujo y por qué).

- [ ] **Paso 10: La red.** Con la regla «La red y las pruebas largas, sin vueltas de más» de `RUTA-EJECUCION-2.md` (manda sobre este plan) y el paso 6 de «Cómo se cierra cada tarea de pantalla» de la madre: en `r-panel-clases`, no en el worktree del agente (`r-pc-N`), en fila después de traer B3. Antes, `docker ps` (si otra sesión corre su red, esperar o `RED_FILAS=1`). `P red panel` → decir qué capturas cambian y por qué (solo el menú y la barra que ya cambió B2; las pantallas de Clases no salen en esta red; ninguna otra); la base nueva no se pide aquí (se pide en B13). `P red alumna` no corre aquí: B3 no toca nada compartido (`lib/panel` y `app/panel` son del panel).

---

### Tarea B4: los días en celular y la hoja «Abrir ya»

Spec: 6.2 («Los días en celular», «Abrir días antes») y 11 (sin «Deshacer» en «Abrir ya»). Dibujo: bloque 6, `dias6-cel` (la tira, el mes, «Volver a hoy» y la hoja «Abrir ya»: `p.dias6.que=pregunta|error|abierto`, `p6-linea.js:133-147`); la hoja no tiene dibujo de computadora (`abrir6` es «Agregar una clase»). De la 3d: `useRegresarDeslizando` ignora `[data-desliza]` (3.4). De la parte A: `HojaD33`, `BotonesHoja`, `Pie`, `avisarListo` (A1). De la 2b (`7a19ac2`): `abrirDiaAction({ fecha, conIntermedios })` → `{ dias }` (`src/app/panel/clases/actions.ts:130-132`). Depende de: B3 unida (comparte `dia.ts` y su prueba; la tanda B-3, a la vez que B7 y B8). La hoja solo se abre desde botones que ya revisan `sePuedeAbrir` (B3, B6); si aun así el servidor la rechaza, sale su texto (abajo).

**Files:**
- Modify: `src/lib/panel/clases/dia.ts` (suma `diasDeLaTira`, `intermediosDe`, `diaCorto`), `tests/clases-dia.test.ts`
- Modify: `src/app/panel/clases/dias-celular.tsx`, `src/app/panel/clases/hoja-abrir-ya.tsx`
- Create: `tests/e2e/clases-dias-celular.spec.ts`, `tests/e2e/capturas-clases-dias.spec.ts`

- [ ] **Paso 1: La prueba que falla de lo puro.** Al final de `tests/clases-dia.test.ts` (sumar `diaCorto, diasDeLaTira, intermediosDe` al import; `juntar` ya está):

```ts
describe('la tira de días y lo que se abre de más (spec 6.2)', () => {
  const v = { hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: ['2026-12-18'], armadoHasta: '2026-12-23', descansa: [6] };
  it('de 30 días atrás hasta lo armado; si la dirección pide uno de fuera, también ese', () => {
    const t = diasDeLaTira(v, '2026-12-09');
    expect([t[0], t.at(-1), t.length]).toEqual(['2026-11-09', '2026-12-23', 45]);
    expect(diasDeLaTira(v, '2026-10-01')[0]).toBe('2026-10-01');
    expect(diasDeLaTira(v, '2027-01-04').at(-1)).toBe('2027-01-04');
  });
  it('abrir el 20 también abre el 17 y el 19 (el 18 ya está abierto); el domingo de descanso no se nombra (p6-linea.js:140)', () => {
    expect(intermediosDe('2026-12-20', v)).toEqual(['2026-12-17', '2026-12-19']);
    expect(intermediosDe('2026-12-21', v)).toEqual(['2026-12-17', '2026-12-19']);
    expect(intermediosDe('2026-12-17', v)).toEqual([]);
  });
  it('el día en corto del boleto: «Mié 16», «Mié 16 y Jue 17» (`dc6`, p6-linea.js:13)', () => {
    expect(diaCorto('2026-12-16')).toBe('Mié 16');
    expect(diaCorto('2026-12-19')).toBe('Sáb 19');
    expect(juntar(['2026-12-16', '2026-12-17'].map(diaCorto))).toBe('Mié 16 y Jue 17');
  });
});
```

`P test tests/clases-dia.test.ts` → FALLA: no existen.

- [ ] **Paso 2: El código de lo puro.** En `src/lib/panel/clases/dia.ts`:

```ts
/** Los días que recorre la tira de celular: de `desde` a `armadoHasta` (y el de la dirección, si queda fuera). */
export function diasDeLaTira(v: Pick<VentanaDeDias, 'desde' | 'armadoHasta'>, dia: string): string[] {
  const desde = dia < v.desde ? dia : v.desde;
  const hasta = dia > v.armadoHasta ? dia : v.armadoHasta;
  const out: string[] = [];
  for (let f = desde; f <= hasta; f = addDays(f, 1)) out.push(f);
  return out;
}

/**
 * Los días que «Abrir ya» abre además del elegido y que la hoja nombra: los de en medio que las alumnas aún no ven, sin
 * los de descanso (`ventana.descansa`: no tienen clases; el dibujo no cuenta el domingo, p6-linea.js:140). El servidor
 * los abre todos (`conIntermedios`).
 */
export function intermediosDe(dia: string, v: Pick<VentanaDeDias, 'vistaHasta' | 'abiertosAntes' | 'descansa'>): string[] {
  const out: string[] = [];
  for (let f = addDays(v.vistaHasta, 1); f < dia; f = addDays(f, 1)) if (!v.abiertosAntes.includes(f) && !v.descansa.includes(weekdayOf(f))) out.push(f);
  return out;
}

/** «Mié 16»: el día en corto del boleto de «Abrir ya» (`dc6`, p6-linea.js:13). */
export const diaCorto = (fecha: string) => `${mayuscula(DIAS_CORTOS[weekdayOf(fecha)].toLowerCase())} ${numero(fecha)}`;
```

`P test tests/clases-dia.test.ts` → PASA.

- [ ] **Paso 3: La prueba de navegador que falla.** `tests/e2e/clases-dias-celular.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

test.use({ storageState: DUENA });

test('la tira: hoy elegido («HOY»), lo pasado y lo que no ven; marcada para que deslizar ahí no regrese de pantalla', async ({ page }, info) => {
  test.skip(info.project.name !== 'telefono', 'Los días en celular.');
  const d = datosClases();
  await visit(page, enClases({ dia: d.hoy }));
  // El gesto no se prueba aquí: Clases es pantalla del menú y ahí el gesto ya está apagado (plan de la 3d:2381). Se
  // prueba la marca `data-desliza`, que es lo que lee `useRegresarDeslizando` en las hijas.
  const tira = page.locator('[data-vista="dias"] [data-desliza]');
  await expect(tira).toBeVisible();
  await expect(tira.locator('[aria-current="date"]')).toHaveCount(1);
  await expect(tira.locator('[aria-current="date"]')).toContainText('HOY');
  await expect(tira.getByRole('link', { name: new RegExp(`${d.pasado.nombre}, ya pasó$`) })).toBeAttached();
  await expect(tira.getByRole('link', { name: new RegExp(`${d.sinAbrir.nombre}, las alumnas aún no lo ven$`) })).toBeAttached();
  await expect(page.getByRole('link', { name: 'Volver a hoy' })).toHaveCount(0);
  await revisarAccesibilidad(page);
});

test('otro día: «Volver a hoy» regresa', async ({ page }, info) => {
  test.skip(info.project.name !== 'telefono', 'Los días en celular.');
  const d = datosClases();
  await visit(page, enClases({ dia: d.visto.dia }));
  await page.getByRole('link', { name: 'Volver a hoy' }).click();
  await expect(page.locator('[data-vista="dia"]')).toHaveAttribute('data-dia', d.hoy);
});

test.describe('«Abrir ya»', () => {
  // Gasta el día `abrirYa` para siempre: un reintento lo encontraría ya abierto y fallaría por eso, no por un error.
  test.describe.configure({ retries: 0 });
  test('«No, todavía no» no cambia nada; «Sí, abrir ya» abre el día', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora (a 390).');
    await page.setViewportSize({ width: 390, height: 844 });
    const d = datosClases();
    await visit(page, enClases({ dia: d.abrirYa.dia }));
    await page.getByRole('button', { name: 'Abrir ya' }).click();
    const hoja = page.getByRole('dialog', { name: `¿Abrir ya el ${d.abrirYa.nombre}?` });
    await expect(hoja.getByText(/^Se abren? hoy$/)).toBeVisible();
    await expect(hoja.getByText('Las alumnas van a poder reservar desde ahora.')).toBeVisible();
    await expect(hoja.getByText('Ya abierto, no se puede volver a cerrar.')).toBeVisible();
    await hoja.getByRole('button', { name: 'No, todavía no' }).click();
    await expect(hoja).toBeHidden();
    await page.getByRole('button', { name: 'Abrir ya' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sí, abrir ya' }).click();
    await expect(page.getByText(`Listo. Las alumnas ya pueden reservar hasta el ${d.abrirYa.nombre}.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(page.locator('[data-vista="dia"]').getByText('Sin abrir')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Abrir ya' })).toHaveCount(0);
  });
});
```

`$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-dias-celular.spec.ts` → FALLA: la tira no existe.

- [ ] **Paso 4: El código de la tira.** `src/app/panel/clases/dias-celular.tsx` (`p6-linea.css:10-27`, `libre-d.css:4`, `32-33` y `164-171`):

```tsx
'use client';

import { Calendar } from 'lucide-react';
import Link from 'next/link';
import { useLayoutEffect, useRef } from 'react';
import { weekdayOf } from '@/lib/booking/time';
import { DIAS_CORTOS, diasDeLaTira, estadoDelDia, mesDe, nombreDelDia } from '@/lib/panel/clases/dia';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { cn } from '@/lib/utils';
import { useContextoDeClases } from './contexto';

export type DiasCelularProps = { dia: string };

/**
 * Los días en celular (`dias6`): el mes y «Volver a hoy», la fecha y la tira que se desliza de lado (30 días atrás, hasta
 * lo armado). La tira lleva `data-desliza`: deslizar ahí no regresa de pantalla (3.4). Al llegar, el día elegido queda a
 * la vista de golpe con 0.55 del anterior asomado (`tira6`, p6-linea.js:371-378); al cambiar de día, solo se mueve si el
 * elegido quedó fuera de la vista, deslizando (de golpe con movimiento reducido).
 */
export function DiasCelular({ dia }: DiasCelularProps) {
  const { ventana } = useContextoDeClases();
  const tira = useRef<HTMLDivElement>(null);
  const puesta = useRef(false);
  useLayoutEffect(() => {
    const t = tira.current;
    const el = t?.querySelector<HTMLElement>('[aria-current="date"]');
    if (!t || !el) return;
    // La tira es `relative`: `offsetLeft` ya se mide desde ella.
    const x = Math.max(0, el.offsetLeft - el.offsetWidth * 0.55);
    if (!puesta.current) {
      puesta.current = true;
      t.scrollLeft = x;
      return;
    }
    if (el.offsetLeft >= t.scrollLeft && el.offsetLeft + el.offsetWidth <= t.scrollLeft + t.clientWidth) return;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    t.scrollTo({ left: x, behavior: quieto ? 'instant' : 'smooth' });
  }, [dia]);

  return (
    <div data-vista="dias" data-dia={dia} className="flex flex-col gap-4">
      <div>
        {/* El mes y, junto a él, «Volver a hoy» (`b6-mes`, `b6-hoy`: p6-linea.css:20-21 y 27; nota del usuario, p6-linea.js:460). */}
        <div className="flex min-w-0 items-center gap-3">
          <p className="font-sans text-[12px] leading-normal font-semibold tracking-[.2em] text-muted-foreground uppercase">{mesDe(dia)}</p>
          {dia !== ventana.hoy && (
            <Link
              href={hrefClases({ dia: ventana.hoy })}
              scroll={false}
              className="-my-[13px] inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[14px] font-medium underline decoration-ink/55 underline-offset-4 transition-opacity duration-200 ease-ui active:opacity-60"
            >
              <Calendar aria-hidden className="size-[18px] text-em" /> Volver a hoy
            </Link>
          )}
        </div>
        {/* La fecha (`d-sal2 h1`, libre-d.css:32-33): 27, `1.1`, `-.025em`, 4 arriba. */}
        <h1 className="mt-1 font-heading text-[27px] leading-[1.1] tracking-[-.025em]">{diaDeLaClase(dia, ventana.hoy)}</h1>
      </div>
      <nav aria-label="Días">
        {/* `b6-tira` (p6-linea.css:11-13): `relative`, margen `-8 -24`, relleno `8 24 12`, `scroll-padding 0 24`, sin rebote. */}
        <div
          ref={tira}
          data-desliza
          className="relative -mx-6 -my-2 flex snap-x snap-proximity scroll-px-6 gap-1.5 overflow-x-auto overscroll-x-contain px-6 pt-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {diasDeLaTira(ventana, dia).map((f) => {
            const e = estadoDelDia(f, ventana);
            const n = Number(f.slice(8));
            const elegido = f === dia;
            return (
              <Link
                key={f}
                href={hrefClases({ dia: f })}
                scroll={false}
                aria-current={elegido ? 'date' : undefined}
                aria-label={`${nombreDelDia(f)} ${n}${e === 'pasado' ? ', ya pasó' : e === 'sinAbrir' ? ', las alumnas aún no lo ven' : ''}`}
                className={cn(
                  'flex h-16 shrink-0 basis-[calc((100%-30px)/6.4)] snap-start flex-col items-center justify-center gap-[3px] rounded-full bg-card shadow-card transition-[scale,background-color,color] duration-200 ease-ui active:scale-[.975]',
                  !elegido && e === 'pasado' && 'bg-transparent shadow-none [&>b]:opacity-50',
                  !elegido && e === 'sinAbrir' && 'bg-transparent shadow-[inset_0_0_0_1px_rgba(44,44,44,.3)] [&>b]:opacity-75',
                  elegido && 'bg-ink text-luma-ivory shadow-none',
                )}
              >
                <em className={cn('text-[12px] leading-none font-semibold tracking-[.06em] text-muted-foreground not-italic', elegido && 'text-luma-ivory')}>
                  {f === ventana.hoy ? 'HOY' : DIAS_CORTOS[weekdayOf(f)]}
                </em>
                <b className="font-heading text-[20px] leading-none font-normal">{n}</b>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
```

- [ ] **Paso 5: El código de la hoja.** `src/app/panel/clases/hoja-abrir-ya.tsx` (`dias6`, `p6-linea.js:139-147`; textos de la spec 6.2 y del dibujo):

```tsx
'use client';

import { CalendarCheck, Lock, Users } from 'lucide-react';
import { useState, useTransition } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { GENERIC_ERROR } from '@/lib/messages';
import { diaCorto, elDia, intermediosDe, juntar } from '@/lib/panel/clases/dia';
import { abrirDiaAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';

/** «¿Abrir ya el jueves 17?» (`dias6`, `que=pregunta`): abre ese día y los de en medio que falten; sin «Deshacer» (sección 11). */
export function HojaAbrirYa({ hoja, open, onOpenChange }: PropsDeHoja<'abrir-ya'>) {
  const { ventana } = useContextoDeClases();
  const [error, setError] = useState<string | null>(null);
  const [abriendo, empezar] = useTransition();
  const antes = intermediosDe(hoja.dia, ventana);
  const dias = [...antes, hoja.dia];
  const nombre = elDia(hoja.dia);
  const abrir = () =>
    empezar(async () => {
      const r = await abrirDiaAction({ fecha: hoja.dia, conIntermedios: true });
      // El texto del servidor si lo trae («Las alumnas ya ven ese día.», «Ese día ya pasó.», `aunSinClases`, el de «Ver
      // como»; spec 162); si no, el de la hoja (`p6-linea.js:145`).
      if (!r.ok) return setError(r.message === GENERIC_ERROR ? 'No se pudo abrir. Revisa tu internet y vuelve a intentar.' : r.message);
      onOpenChange(false);
      avisarListo(`Listo. Las alumnas ya pueden reservar hasta el ${nombre}.`);
    });
  return (
    <HojaD33
      open={open}
      onOpenChange={(o) => {
        if (!o) setError(null);
        onOpenChange(o);
      }}
      icono={<CalendarCheck aria-hidden />}
      titulo={`¿Abrir ya el ${nombre}?`}
      bajoTitulo={antes.length > 0 ? `También se ${antes.length > 1 ? 'abren' : 'abre'} el ${juntar(antes.map(elDia))}, que ${antes.length > 1 ? 'van' : 'va'} antes.` : undefined}
      boleto={
        // `b1-cam b6-cam`, en blanco con sombra dentro de la hoja (p1-linea.css:98-101; p6-linea.css:6 y 56): el `em` arriba
        // (12/600/`.14em`, mayúsculas) y todos los días en corto en serif de 22.
        <div className="flex flex-col items-center gap-1.5 rounded-[24px] bg-card p-[18px] text-center shadow-card">
          <em className="text-[12px] font-semibold tracking-[.14em] uppercase not-italic">{dias.length > 1 ? 'Se abren hoy' : 'Se abre hoy'}</em>
          <b className="font-heading text-[22px] leading-[1.25] font-normal text-balance">{juntar(dias.map(diaCorto))}</b>
        </div>
      }
      apoyo={[
        <Pie key="alumnas" icono={<Users aria-hidden />}>Las alumnas van a poder reservar desde ahora.</Pie>,
        <Pie key="candado" icono={<Lock aria-hidden />}>Ya abierto, no se puede volver a cerrar.</Pie>,
      ]}
      error={error}
      botones={
        <BotonesHoja
          principal={<Button loading={abriendo} onClick={abrir}>Sí, abrir ya</Button>}
          secundario={<Button variant="outline" onClick={() => onOpenChange(false)}>No, todavía no</Button>}
        />
      }
    />
  );
}
```

(Si `HojaD33` y `BotonesHoja` viven en archivos distintos, se importan de donde los dejó A1: `git grep -n "export function BotonesHoja" -- src`.)

- [ ] **Paso 6: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-dias-celular.spec.ts tests/e2e/clases-dia.spec.ts` → PASAN (la de B3 sigue en verde: el `abrirYa` no es el `sinAbrir`).

- [ ] **Paso 7: tsc y lint.** `P exec tsc --noEmit -p .` · `P lint` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/dias-celular.tsx src/app/panel/clases/hoja-abrir-ya.tsx` → solo `import type` (o nada).

- [ ] **Paso 8: Las capturas.** `tests/e2e/capturas-clases-dias.spec.ts` (el nombre de la tabla de la madre), con la cabecera de `capturas-clases-dia.spec.ts` (paso 7 de B3) salvo los anchos, que aquí se dicen solos: la tira solo existe en celular; la hoja, también a 1280 (no tiene dibujo de computadora: se mira que el cuadro centrado de `HojaD33` la acomode).

```ts
// En lugar del `anchosDe` de B3:
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : []);
const anchosHoja = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1280] : []);

test.describe('los días en celular', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.hoy }), 'dias-hoy');
    await foto(page, info, enClases({ dia: d.pasado.dia }), 'dias-pasado');
    await foto(page, info, enClases({ dia: d.sinAbrir.dia }), 'dias-sin-abrir');
    for (const ancho of anchosHoja(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.sinAbrir.dia }));
      await page.getByRole('button', { name: 'Abrir ya' }).click();
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/hoja-abrir-ya.png`);
    }
  });
});
```

(La hoja se fotografía con el `sinAbrir`, sin confirmar: no gasta estado. El «Listo» se mira a mano al correr la prueba del paso 3. El error de la hoja no se puede provocar aquí: su forma la prueba `HojaD33` (A1) y se mira junto a `que=error` del dibujo.)

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-dias.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 9: La comprobación visual.** El dibujo: `$env:P6_ARCHIVO='p6-pantallas.html'; node C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\herramientas\capta-p6.cjs W\fidelidad\dibujo-clases dias6-cel,p.dias6.que=hoy@390x844#dias-hoy dias6-cel,p.dias6.que=pas@390x844#dias-pasado dias6-cel,p.dias6.que=fut@390x844#dias-sin-abrir dias6-cel,p.dias6.que=pregunta@390x844#hoja-abrir-ya dias6-cel,p.dias6.que=error@390x844#hoja-abrir-ya-error dias6-cel,p.dias6.que=abierto@390x844#abrir-ya-listo`. Cada captura de 390 junto a la suya; la hoja a 1280, sin dibujo (se anota en el commit: «La hoja "Abrir ya" no tiene dibujo de computadora; va en el cuadro centrado de `HojaD33`»). Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Mes | 12/600/`.2em`, mayúsculas, apagado; «Volver a hoy» junto a él, 12 entre ellos | `libre-d.css:4`, `p6-linea.css:20` |
| «Volver a hoy» | `c-tx` (14/500, subrayado), alto mín. 44, margen `-13 0`, calendario de 18 en tierra | `libre-c.css:23`, `p6-linea.css:21`, `27` |
| Fecha | 27, `1.1`, `-.025em`, 4 bajo el mes | `libre-d.css:32-33` |
| Tira | `relative`, flex, 6 entre días, margen `-8 -24`, `8 24 12`, `snap proximity`, `scroll-padding 0 24`, sin rebote, base `calc((100% − 30px)/6.4)`; al llegar, de golpe con 0.55 del anterior asomado | `p6-linea.css:11-13`; `p6-linea.js:371-378` |
| Día | 64 de alto, píldora, blanco con sombra, 3 entre `em` y `b`; `em` 12/600/`.06em` apagado, «HOY» el de hoy; `b` serif 20; elegido carbón con letra marfil y sin sombra | `libre-d.css:164-169`; `p6-linea.js:43` |
| Día pasado | sin tarjeta, número al .5 | `p6-linea.css:15-16` |
| Día sin abrir | línea por dentro de 1 `rgba(44,44,44,.3)`, número al .75 | `p6-linea.css:18-19` |
| Hoja: ícono | calendario con palomita (`cal2`) | `p6-linea.js:8`, `146` |
| Hoja: boleto | `18`, radio 24, blanco con sombra en la hoja; «Se abre hoy» o «Se abren hoy» 12/600/`.14em` mayúsculas; los días en corto («Mié 16 y Jue 17») serif 22/`1.25`, al centro, 6 entre los dos | `p1-linea.css:98-101`, `p6-linea.css:6`, `56`; `p6-linea.js:143` |
| Hoja: renglones de apoyo | `Pie`: 14 apagado, centrados, ícono en tierra (personas y candado), `-8` entre los dos | `p1-linea.css:43-45`; `p6-linea.js:146` |
| Hoja: botones | «Sí, abrir ya» principal y «No, todavía no» con línea (`b1bt('sec')`) | `p6-linea.js:147` |

Renglones de apoyo (D-54): en la tira, ninguno (la tira es la explicación); en la hoja, el de los días de en medio (solo si hay) y los dos del dibujo; con error, el error va solo en su lugar (lo hace `HojaD33`). Efectos: al llegar, el día elegido ya está a la vista; al cambiar de día, si quedó fuera, se desliza hasta él (de golpe con movimiento reducido); el color del elegido en 200 ms; al tocar un día se hunde (.975); la hoja sube con la animación de `HojaD33`, «Listo» con la de la 3d.

- [ ] **Paso 10: Commit.** `git add src/lib/panel/clases/dia.ts tests/clases-dia.test.ts src/app/panel/clases/dias-celular.tsx src/app/panel/clases/hoja-abrir-ya.tsx tests/e2e/clases-dias-celular.spec.ts tests/e2e/capturas-clases-dias.spec.ts` · `git commit -m "Clases en celular: los días se recorren de lado, con lo pasado y lo que las alumnas aún no ven, «Volver a hoy» y la hoja de «Abrir ya»"` (en el cuerpo, lo que no coincide con el dibujo y por qué).

- [ ] **Paso 11: La red.** Igual que el paso 10 de B3: en `r-panel-clases` (no en `r-pc-N`), en fila después de traer B4, con `docker ps` antes; `P red panel` → qué capturas cambian y por qué (solo el menú y la barra que ya cambió B2; ninguna otra); la base nueva no se pide aquí (se pide en B13). Sin `P red alumna` (B4 no toca nada compartido).

---

### Tarea B5: una clase y pasar lista

Spec: 3 (estados de la lista; nota con «No escribas datos de salud aquí»), 4 («dónde estás»: «Clases › Martes 8 AM»), 6.2 («Una clase y pasar lista»). Dibujo: bloque 1, `clase-cel` (p2) y la columna derecha de `clases-pc` (p3); la cancelada y la nota (`p1-linea.js:105-128`). De la 3d: `ConLado` (5.1, ya puesto por B2), `Pista` (4.2), `Entra` (5.1). De la parte A: `useHijaAbierta` (A5, ya puesto por B2), `Forma` (A1), `ENTRADAS_ALUMNAS.LlegoSinReserva` (A6; cambio aceptado 25). De la 2b (`7a19ac2`): `claseAction`, `pasarListaAction({ bookingId, mark })`, `guardarNotaAction({ classId, text })` (`src/app/panel/clases/actions.ts:93-98`), `Acceso` (`src/lib/equipo/acceso.ts:59-96`: pasa lista solo la coach de esa clase; corrige quien tiene `lista.corregir` con la clase terminada). De la 3d también `Sheet` (4.7, la hoja «Más de esta clase» en celular) y `.mece` (4.3). Depende de: B1 (usa `c.cancelada`) y B2 (tanda B-2, a la vez que B3 y B6; B5 no toca `vista-dia.tsx` ni `dia.ts`: lo puro de la clase va en su archivo, `clase.ts`, cambio aceptado 13).

`alCerrar` (en `VistaClaseProps`) lo conecta B2 a `cerrarClase` del contexto (cambios aceptados 14 y 22, contrato de A5: `router.back()` si la clase se abrió desde el día en esta visita; `router.replace` al día si se llegó directo). B5 nunca cierra la clase con `ir({ dia })` ni con un `Link`: la ✕, el gesto y la miga los pone A5 con ese mismo `cerrarClase`, y si algo de esta vista cierra la clase, llama `alCerrar`.

**«Llegó sin reserva» va en este mismo botón** (cambio aceptado 25, pedido por el plan de Alumnas y aprobado el 2026-12-09). No tiene botón propio: «va encima de Clases, donde está "Reservar por una alumna"» (`p2-linea-conf.js:46-48`) y es «un solo camino sin salirse de "Reservar por una alumna"» (`p2-linea.js:309`); spec, parte 1, sección 7: «hasta que termina, solo en clases de hoy». En una clase de hoy que no ha terminado, no cancelada, y con `reservas.alumnas` (`abreLlegoSinReserva`, puro, en `clase.ts`), «Reservar por una alumna» abre `ENTRADAS_ALUMNAS.LlegoSinReserva` (A6, con `LlegoSinReservaProps`: `open`, `onOpenChange`, `clase`) **si existe**; si no existe, o en cualquier otra clase, el reservar de siempre (`abrir({ tipo: 'reservar', … })`, B9). Con la entrada en `null` (Alumnas aún apagado) todo se ve y se prueba igual que antes: el botón sale con `acceso.reservar` y abre reservar. «Hoy» es `ventana.hoy` del contexto (lo da el servidor: no cambia al montarse). `recibirAlumnaAction` ya vuelve a leer el panel (`revalidatePath('/panel', 'layout')`): B5 no le pasa `alTerminar`.

**Files:**
- Create: `src/lib/panel/clases/clase.ts` (puro: `cuandoEmpieza`, `nombreCorto`, `marcaDe`, `textoDeSalud`, `largoDeNota`, `cortarNota`, `abreLlegoSinReserva`), `tests/clases-clase.test.ts`
- Modify: `src/app/panel/clases/vista-clase.tsx`; `src/components/panel/hoja-alumna-clase.tsx` (A7; solo usa `textoDeSalud`, paso 2)
- Create: `tests/e2e/clases-clase.spec.ts`, `tests/e2e/capturas-clases-clase.spec.ts`

- [ ] **Paso 1: La prueba que falla de lo puro.** `tests/clases-clase.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import { abreLlegoSinReserva, cortarNota, cuandoEmpieza, largoDeNota, marcaDe, nombreCorto, textoDeSalud } from '@/lib/panel/clases/clase';

const a = (hora: string) => studioInstant('2026-12-09', hora);

describe('la cabecera y la lista de una clase', () => {
  const c = { time: '08:00', startsAt: a('08:00'), durationMinutes: 50 };
  it('cuándo empieza, en computadora (`d-kh-e`, libre-d.js:469)', () => {
    expect(cuandoEmpieza(c, null, 'computadora')).toEqual({ texto: 'En la mañana', punto: false });
    expect(cuandoEmpieza(c, a('07:12'), 'computadora')).toEqual({ texto: 'Empieza en 48 min', punto: false });
    expect(cuandoEmpieza(c, a('08:05'), 'computadora')).toEqual({ texto: 'Empezó hace 5 min', punto: false });
    expect(cuandoEmpieza(c, a('09:00'), 'computadora')).toEqual({ texto: 'Ya terminó', punto: false });
    expect(cuandoEmpieza({ ...c, time: '18:00', startsAt: a('18:00') }, a('07:00'), 'computadora').texto).toBe('En la tarde');
  });
  it('en celular, con su punto tierra (`punto` y `cuando`, libre-d.js:19 y 33)', () => {
    expect(cuandoEmpieza(c, null, 'celular')).toEqual({ texto: 'En la mañana', punto: false });
    expect(cuandoEmpieza(c, a('07:52'), 'celular')).toEqual({ texto: 'Sigue en 8 min', punto: true });
    expect(cuandoEmpieza(c, a('08:05'), 'celular')).toEqual({ texto: 'En clase', punto: true });
    expect(cuandoEmpieza(c, a('09:00'), 'celular')).toEqual({ texto: 'Ya terminó', punto: true });
    expect(cuandoEmpieza(c, a('06:00'), 'celular')).toEqual({ texto: 'En la mañana', punto: false });
  });
  it('el nombre corto y la marca de la lista', () => {
    expect(nombreCorto({ name: 'Clara', lastName: 'Clases' })).toBe('Clara C.');
    expect(nombreCorto({ name: 'Ana', lastName: '' })).toBe('Ana');
    expect(marcaDe({ status: 'reservada', attendance: null })).toBeNull();
    expect(marcaDe({ status: 'reservada', attendance: 'llego' })).toBe('llego');
    expect(marcaDe({ status: 'falta', attendance: null })).toBe('falta');
    expect(marcaDe({ status: 'tomada', attendance: null })).toBe('llego');
  });
  it('la salud: la lesión y el embarazo (`SaludParaEquipo`, reservas-2:src/lib/equipo/dia.ts:22)', () => {
    expect(textoDeSalud(null)).toBeNull();
    expect(textoDeSalud({ lesion: 'Rodilla derecha', embarazo: false })).toBe('Rodilla derecha');
    expect(textoDeSalud({ lesion: null, embarazo: true })).toBe('Embarazo');
    expect(textoDeSalud({ lesion: 'Rodilla derecha', embarazo: true })).toBe('Rodilla derecha · Embarazo');
    expect(textoDeSalud({ lesion: null, embarazo: false })).toBeNull();
  });
  it('el largo de la nota se cuenta en letras, como el servidor (`[...note].length`, reservas-2:src/lib/equipo/nota.ts:19-20)', () => {
    expect(largoDeNota('Bien 💪')).toBe(6);
    expect(cortarNota('Bien 💪 hoy', 6)).toBe('Bien 💪');
  });
  it('«Reservar por una alumna» abre «Llegó sin reserva» solo en una clase de hoy sin terminar, con su entrada y `reservas.alumnas` (cambio aceptado 25)', () => {
    const hoy = '2026-12-09';
    const puede = new Set(['reservas.alumnas'] as const);
    const c = { localDate: hoy, terminada: false, status: 'programada' as const };
    expect(abreLlegoSinReserva(c, hoy, puede, true)).toBe(true);
    // Sin la entrada (Alumnas aún apagado): el reservar de siempre, igual que antes.
    expect(abreLlegoSinReserva(c, hoy, puede, false)).toBe(false);
    expect(abreLlegoSinReserva({ ...c, terminada: true }, hoy, puede, true)).toBe(false);
    expect(abreLlegoSinReserva({ ...c, status: 'cancelada' }, hoy, puede, true)).toBe(false);
    expect(abreLlegoSinReserva({ ...c, localDate: '2026-12-10' }, hoy, puede, true)).toBe(false);
    expect(abreLlegoSinReserva(c, hoy, new Set(['clases.ver_todas'] as const), true)).toBe(false);
  });
});
```

`P test tests/clases-clase.test.ts` → FALLA: no existe el módulo.

- [ ] **Paso 2: El código de lo puro.** `src/lib/panel/clases/clase.ts`:

```ts
import { turnoDe } from '@/lib/booking/turno';
import type { ClaseEquipo, ReservaEquipo, SaludParaEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

/**
 * Arriba de la hora (`d-kh-e`). Computadora (libre-d.js:469): «Empieza en 48 min» (hasta una hora antes), «Empezó hace
 * 5 min», «Ya terminó» o el turno. Celular (`cuando`, libre-d.js:33; `punto`, :19): «Sigue en 8 min», «En clase» o
 * «Ya terminó», con el punto tierra; si no, el turno sin punto. Sin reloj aún, el turno.
 */
export function cuandoEmpieza(
  c: Pick<ClaseEquipo, 'time' | 'startsAt' | 'durationMinutes'>,
  ahora: Date | null,
  en: 'computadora' | 'celular',
): { texto: string; punto: boolean } {
  const turno = { texto: turnoDe(c.time) === 'manana' ? 'En la mañana' : 'En la tarde', punto: false };
  if (!ahora) return turno;
  const cel = en === 'celular';
  const min = Math.round((c.startsAt.getTime() - ahora.getTime()) / 60_000);
  if (min > 0 && min <= 60) return { texto: cel ? `Sigue en ${min} min` : `Empieza en ${min} min`, punto: cel };
  if (min <= 0 && -min < c.durationMinutes) return { texto: cel ? 'En clase' : `Empezó hace ${-min} min`, punto: cel };
  return min <= 0 ? { texto: 'Ya terminó', punto: cel } : turno;
}

/** «Clara C.»: como el equipo nombra a una alumna en la lista. */
export const nombreCorto = (a: { name: string; lastName: string }) => (a.lastName ? `${a.name} ${a.lastName.charAt(0)}.` : a.name);

/** La marca de la lista: la que se puso o, ya cerrada por el reloj, la que quedó. */
export function marcaDe(r: Pick<ReservaEquipo, 'status' | 'attendance'>): 'llego' | 'falta' | null {
  return r.attendance ?? (r.status === 'falta' ? 'falta' : r.status === 'tomada' ? 'llego' : null);
}

/** Lo de salud de la alumna, igual en la lista, en su hoja (A7) y en su ficha: la lesión y, si aplica, «Embarazo» (el dibujo: «Embarazo, semana 14.», libre-base.js:57). */
export function textoDeSalud(s: Pick<SaludParaEquipo, 'lesion' | 'embarazo'> | null | undefined): string | null {
  const partes = [s?.lesion, s?.embarazo ? 'Embarazo' : null].filter(Boolean);
  return partes.length > 0 ? partes.join(' · ') : null;
}

/** La nota se cuenta en letras, como el servidor (`[...note].length`), no en unidades de `maxLength`. */
export const largoDeNota = (texto: string) => [...texto].length;

/** La nota cortada a `max` letras (el campo no usa `maxLength`, que cuenta distinto). */
export const cortarNota = (texto: string, max: number) => [...texto].slice(0, max).join('');

/**
 * «Llegó sin reserva» no tiene botón propio: va en «Reservar por una alumna» (p2-linea-conf.js:46-48, p2-linea.js:309),
 * hasta que termina y solo en clases de hoy (spec, parte 1, sección 7), si Alumnas ya puso su entrada (`hayEntrada`).
 * Si no, el reservar de siempre (cambio aceptado 25).
 */
export function abreLlegoSinReserva(
  c: Pick<ClaseEquipo, 'localDate' | 'terminada' | 'status'>,
  hoy: string,
  permisos: ReadonlySet<PermissionKey>,
  hayEntrada: boolean,
): boolean {
  return hayEntrada && c.status !== 'cancelada' && !c.terminada && c.localDate === hoy && permisos.has('reservas.alumnas');
}
```

`P test tests/clases-clase.test.ts` → PASA.

**Una sola `textoDeSalud`.** A7 ya arma ese mismo texto a mano dentro de `DetalleAlumnaClase` (`cuidar`, `src/components/panel/hoja-alumna-clase.tsx`; no es una función ni se exporta). Vive aquí, en `src/lib/panel/clases/clase.ts`, de donde también la importa el plan de Alumnas (tarea 7), y A7 la usa: `const cuidar = [s?.lesion, s?.embarazo ? 'Embarazo' : null].filter(Boolean).join(' · ');` → `const cuidar = textoDeSalud(s);`, con `import { textoDeSalud } from '@/lib/panel/clases/clase';` (puro: de `@/lib/equipo`, solo tipos). Nada más cambia ahí: `P test tests/hoja-alumna-clase.test.tsx` → PASA igual.

- [ ] **Paso 3: La prueba de navegador que falla.** `tests/e2e/clases-clase.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { CLASES_E2E, COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

const clase = (page: Page) => page.locator('[data-vista="clase"]');
/** «Clara C.», como `nombreCorto` (el nombre y la inicial del primer apellido). */
const corto = (n: string) => {
  const [nombre, apellido = ''] = n.split(' ');
  return apellido ? `${nombre} ${apellido.charAt(0)}.` : nombre;
};
const A = CLASES_E2E.alumnas;

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('la lista: sus alumnas, la marca, la nota, la salud y los tres puntos', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(d.lista.etiqueta);
    for (const n of [A.llego, A.sinMarcar, A.otra, A.conSalud]) await expect(clase(page).getByText(corto(n), { exact: true })).toBeVisible();
    await expect(clase(page).getByRole('listitem').filter({ hasText: corto(A.llego) })).toContainText('Llegó');
    await expect(clase(page).getByText(CLASES_E2E.nota)).toBeVisible();
    await expect(clase(page).getByText(CLASES_E2E.salud)).toBeVisible();
    await clase(page).getByRole('button', { name: 'Más opciones de la clase' }).click();
    if (info.project.name === 'computadora') {
      // Computadora: el menú chico (`c-mas`, libre-d.js:472; textos de p1-linea.js:114).
      for (const o of ['Cambiar de coach', 'Mover la clase', 'Cancelar la clase']) await expect(page.getByRole('menuitem', { name: o })).toBeVisible();
      await page.keyboard.press('Escape');
    } else {
      // Celular: la hoja que sube, «La clase de las 8:00 AM», con sus opciones y «Cerrar» (p1-linea.js:98-100).
      const mas = page.getByRole('dialog', { name: `La clase de las ${d.lista.etiqueta}` });
      for (const o of ['Cambiar de coach', 'Mover la clase', 'Cancelar la clase']) await expect(mas.getByRole('button', { name: o })).toBeVisible();
      await mas.getByRole('button', { name: 'Cerrar' }).click();
      await expect(mas).toHaveCount(0);
    }
    // Gerencia no da esta clase: ve la marca, no la pone.
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
    if (info.project.name === 'computadora') await expect(page.locator('[data-vista="dia"]')).toBeVisible();
    else await expect(page.locator('[data-vista="dia"]')).toBeHidden();
    await revisarAccesibilidad(page);
  });

  test('vacía, cancelada y sin poder leer', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }));
    await expect(clase(page).getByText('Nadie ha reservado esta clase.')).toBeVisible();
    await visit(page, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }));
    await expect(clase(page).getByText('La canceló Ximena.')).toBeVisible();
    await expect(clase(page).getByRole('button', { name: 'Más opciones de la clase' })).toHaveCount(0);
    await visit(page, `${enClases({ dia: d.lista.dia, clase: d.lista.id })}&fallar=clase`);
    await expect(clase(page).getByRole('alert')).toContainText('No pudimos cargar la lista');
  });

  test('corregir la lista de una clase que ya pasó', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo en computadora.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }));
    await clase(page).getByRole('button', { name: 'Corregir la lista' }).click();
    const nora = clase(page).getByRole('listitem').filter({ hasText: corto(A.pasadoFalto) });
    await expect(nora.getByRole('radio', { name: 'Faltó' })).toBeChecked();
    // No cambia ninguna marca (regla 10 de los datos): B6 compara la semana pasada contra `pasado.semana`.
    await clase(page).getByRole('button', { name: 'Listo' }).click();
    await expect(clase(page).getByRole('radio')).toHaveCount(0);
  });

  test('«Reservar por una alumna» con «Llegó sin reserva» aún vacío: igual que antes (cambio aceptado 25)', async ({ page }) => {
    // Cuando Alumnas ponga `ENTRADAS_ALUMNAS.LlegoSinReserva`, este botón la abrirá en una clase de hoy sin terminar. Con
    // la entrada en `null`, nada cambia: la de hoy ya empezada no lo ofrece (la reserva cerró, `acceso.reservar`) y la de
    // otro día lo ofrece (B9 prueba la hoja que abre).
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByRole('heading', { level: 2 })).toHaveText(d.lista.etiqueta);
    await expect(clase(page).getByRole('button', { name: 'Reservar por una alumna' })).toHaveCount(0);
    await visit(page, enClases({ dia: d.reservar.dia, clase: d.reservar.libre.id }));
    await expect(clase(page).getByRole('button', { name: 'Reservar por una alumna' })).toBeVisible();
  });

  test('la salud de una clase de hace más de 2 días sí la ve (`salud.ver_todas`)', async ({ page }) => {
    const s = datosClases().pasado.saludPasada;
    await visit(page, enClases({ dia: s.dia, clase: s.clase }));
    await expect(clase(page).getByText(CLASES_E2E.saludPasada.lesion)).toBeVisible();
  });

  test('«Ver como» Recepción: la lista sin la salud (spec 3)', async ({ page }, info) => {
    // La cookie de «Ver como» es de cada pestaña de prueba; basta un tamaño (como reservas-2:tests/e2e/cuenta.spec.ts:95-110).
    test.skip(info.project.name !== 'computadora', 'Solo computadora.');
    const d = datosClases();
    const quien = CLASES_E2E.recepcion.nombre;
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: new RegExp(quien) }).click();
    await page.getByRole('button', { name: `Ver el panel como ${quien}` }).click();
    const banner = page.getByRole('region', { name: 'Ver como' });
    try {
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await expect(clase(page).getByText(corto(A.conSalud), { exact: true })).toBeVisible();
      await expect(clase(page).getByText(CLASES_E2E.salud)).toHaveCount(0);
    } finally {
      await banner.getByRole('button', { name: 'Salir de esta vista' }).click();
      await expect(banner).toHaveCount(0);
    }
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });

  test('la lista de una clase suya que empieza en más de 30 minutos no se marca aún (`listaAbreMinutos`)', async ({ page }) => {
    // `listaCerrada` (B2): una clase de Angelia a las 8:00 AM en un día lejano, con Tania.
    const d = datosClases();
    await visit(page, enClases({ dia: d.listaCerrada.dia, clase: d.listaCerrada.id }));
    await expect(clase(page).getByText(corto(A.listaCerrada), { exact: true })).toBeVisible();
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
  });

  test('no ve la salud de una clase suya de hace más de 2 días (`saludDiasAtras`)', async ({ page }) => {
    const s = datosClases().pasado.saludPasada;
    await visit(page, enClases({ dia: s.dia, clase: s.clase }));
    await expect(clase(page).getByText(corto(CLASES_E2E.saludPasada.alumna), { exact: true })).toBeVisible();
    await expect(clase(page).getByText(CLASES_E2E.saludPasada.lesion)).toHaveCount(0);
  });

  test('pasa lista y deja la nota; todo queda como estaba', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByText(CLASES_E2E.salud)).toBeVisible();
    await expect(clase(page).getByRole('button', { name: 'Más opciones de la clase' })).toHaveCount(0);
    const marca = clase(page).getByRole('button', { name: `Marcar a ${corto(A.sinMarcar)}: llegó` });
    await expect(marca).toHaveAttribute('aria-pressed', 'false');
    await marca.click();
    await expect(marca).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(marca).toHaveAttribute('aria-pressed', 'true');
    await marca.click();
    await expect(marca).toHaveAttribute('aria-pressed', 'false');

    await clase(page).getByRole('button', { name: CLASES_E2E.nota }).click();
    await expect(clase(page).getByText('No escribas datos de salud aquí')).toBeVisible();
    const campo = clase(page).getByRole('textbox', { name: 'Nota para el equipo' });
    await campo.fill('x'.repeat(150));
    await expect(campo).toHaveValue('x'.repeat(140));
    await expect(clase(page).getByText('140/140')).toBeVisible();
    await campo.fill('💪'.repeat(140));
    await expect(clase(page).getByText('140/140')).toBeVisible(); // en letras, como el servidor (no 280)
    await campo.fill('Prueba de nota.');
    await clase(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(clase(page).getByRole('button', { name: 'Prueba de nota.' })).toBeVisible();
    await clase(page).getByRole('button', { name: 'Prueba de nota.' }).click();
    await clase(page).getByRole('textbox', { name: 'Nota para el equipo' }).fill(CLASES_E2E.nota);
    await clase(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve la lista sin marcar ni salud; la nota sí', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    await expect(clase(page).getByText(corto(A.conSalud), { exact: true })).toBeVisible();
    await expect(clase(page).getByText(CLASES_E2E.salud)).toHaveCount(0);
    await expect(clase(page).getByRole('button', { name: /^Marcar a / })).toHaveCount(0);
    await expect(clase(page).getByRole('button', { name: CLASES_E2E.nota })).toBeVisible();
  });
});
```

`$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-clase.spec.ts` → FALLA: la vista está vacía.

- [ ] **Paso 4: El código.** `src/app/panel/clases/vista-clase.tsx` (`libre-d.css:198-238`, `374-387`; `libre-c.css:221-222`; `p1-linea.css:128-161`):

```tsx
'use client';

import { Menu } from '@base-ui/react/menu';
import { ArrowLeftRight, CalendarClock, CircleX, HeartPulse, MoreHorizontal, NotebookPen, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Entra } from '@/components/kit/entra';
import { Pista } from '@/components/kit/pista';
import { Sheet } from '@/components/kit/sheet';
import { Forma } from '@/components/panel/forma';
import { Button } from '@/components/ui/button';
import { timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { abreLlegoSinReserva, cortarNota, cuandoEmpieza, largoDeNota, marcaDe, nombreCorto, textoDeSalud } from '@/lib/panel/clases/clase';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { cn } from '@/lib/utils';
import { guardarNotaAction, pasarListaAction } from './actions';
import { type HojaDeClases, useContextoDeClases, useHojasDeClases } from './contexto';
import { ErrorAlCargar, Tropiezo } from './tropiezo';

/** `alCerrar` = `cerrarClase` del contexto (B2; contrato de A5). Si algo de esta vista cierra la clase, llama esto. */
export type VistaClaseProps = { clase: ClaseEquipo | null; error: string | null; alCerrar: () => void };

const NOTA_MAX = 140;

/** El reloj de la pantalla: `null` hasta montarse (así el servidor y el navegador pintan lo mismo), luego cada minuto. */
function useAhora() {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    setAhora(new Date());
    const t = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

/** Una clase y su lista (celular p2, pantalla hija; computadora p3, a la derecha del día). Conserva `data-vista="clase"`. */
export function VistaClase({ clase: c, error }: VistaClaseProps) {
  const ahora = useAhora();
  const { abrir } = useHojasDeClases();
  const { permisos, yendo, ventana } = useContextoDeClases();
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [llego, setLlego] = useState(false);
  if (error) return <section data-vista="clase" data-clase="" aria-label="La clase"><ErrorAlCargar que="la lista" /></section>;
  // Cargando: mientras la dirección cambia a otra clase (`yendo`, de `ir`/`abrirClase`; B3 hace lo mismo en el día).
  if (!c || yendo)
    return (
      <section data-vista="clase" data-clase={c?.id ?? ''} aria-label="La clase" aria-busy="true" className="flex flex-col gap-[18px]">
        <p className="text-[13px] text-muted-foreground">Cargando la lista…</p>
        <Forma alto={92} renglones={1} />
        <Forma alto={62} renglones={4} />
      </section>
    );
  const cancelada = c.status === 'cancelada';
  const esCoach = !permisos.has('clases.ver_todas');
  const reservas = c.lugares.flatMap((l) => (l.reserva ? [{ numero: l.reformer.label, r: l.reserva }] : []));
  const a = c.acceso;
  const llena = c.ocupados >= c.lugares.length;
  // «Llegó sin reserva» (Alumnas) va en «Reservar por una alumna» en una clase de hoy sin terminar (cambio aceptado 25).
  // Con su entrada en `null`, el reservar de siempre.
  const { LlegoSinReserva } = ENTRADAS_ALUMNAS;
  const recibir = abreLlegoSinReserva(c, ventana.hoy, permisos, !!LlegoSinReserva);
  return (
    <section data-vista="clase" data-clase={c.id} aria-label="La clase" className="pb-6">
      <Entra key={c.id} className="flex flex-col gap-[18px]">
      {/* La cabecera (`d-kh`, libre-d.js:469-473): la coach no lleva foto y dice «Tu clase»; en celular la suya va al centro (`d-kh.ce`, libre-d.css:493-498). */}
      <header
        className={cn(
          'relative flex items-center gap-4',
          esCoach && 'max-lg:flex-col max-lg:gap-2.5 max-lg:text-center',
          cancelada && '[&_h2]:line-through [&_h2]:decoration-[1.5px] [&>*]:opacity-50 [&_img]:grayscale-[.7]',
        )}
      >
        {!esCoach &&
          (c.coach.photo ? (
            <img src={c.coach.photo} alt="" className="h-20 w-[60px] shrink-0 rounded-2xl object-cover lg:h-[82px] lg:w-16" />
          ) : (
            <span aria-hidden className="grid h-20 w-[60px] shrink-0 place-items-center rounded-2xl bg-sand font-heading text-[26px] lg:h-[82px] lg:w-16">{c.coach.first.charAt(0)}</span>
          ))}
        <div className={cn('min-w-0 flex-1', esCoach && 'max-lg:flex-none')}>
          <p className={cn('min-h-[21px] text-[14px] text-muted-foreground', esCoach && 'max-lg:flex max-lg:justify-center')}>
            {cancelada ? (
              <span className="inline-flex items-center gap-[7px]"><CircleX aria-hidden className="size-4" />Cancelada</span>
            ) : (
              <>
                <Cuando {...cuandoEmpieza(c, ahora, 'celular')} className="lg:hidden" />
                <Cuando {...cuandoEmpieza(c, ahora, 'computadora')} className="max-lg:hidden" />
              </>
            )}
          </p>
          <h2 className={cn('font-heading text-[40px] leading-[1.05] tracking-[-.02em] lg:text-[34px]', esCoach && 'max-lg:text-[50px]')}>{timeLabel(c.time)}</h2>
          <p className="mt-[3px] text-[15px] text-muted-foreground">
            {esCoach ? 'Tu clase' : `con ${c.coach.first}`} · {llena ? 'llena' : `${c.ocupados} de ${c.lugares.length} lugares`}
          </p>
        </div>
        {!cancelada && (a.mover || a.cambiarCoach || a.cancelar) && <MenuDeClase clase={c} />}
      </header>

      {cancelada ? (
        <p className="text-[15px]">La canceló {c.cancelada?.por ?? 'el estudio'}.</p>
      ) : (
        <>
          <NotaDeClase clase={c} />
          {reservas.length === 0 ? (
            <Tropiezo icono={<Users aria-hidden />} titulo="Nadie ha reservado esta clase." className="lg:py-14" />
          ) : (
            <>
              {a.corregirLista && (
                <div className="flex justify-end">
                  <button type="button" className="min-h-11 text-[15px] underline-offset-4 hover:underline" onClick={() => setCorrigiendo((x) => !x)}>
                    {corrigiendo ? 'Listo' : 'Corregir la lista'}
                  </button>
                </div>
              )}
              <ul className="flex flex-col gap-2.5 lg:gap-0">
                {reservas.map(({ numero, r }) => (
                  <RenglonAlumna key={r.id} clase={c} reserva={r} numero={numero} corrigiendo={corrigiendo && a.corregirLista} />
                ))}
              </ul>
            </>
          )}
          {c.fila.length > 0 && (
            <section aria-label="En espera" className="flex flex-col gap-1">
              <h3 className="text-[12px] font-semibold uppercase tracking-[.2em]">En espera</h3>
              <ol className="text-[15px]">{c.fila.map((f) => <li key={f.alumna.id} className="py-1">{nombreCorto(f.alumna)}</li>)}</ol>
            </section>
          )}
          {(a.reservar || recibir) && (
            <button type="button" onClick={() => (recibir ? setLlego(true) : abrir({ tipo: 'reservar', dia: c.localDate, clase: c }))} className="flex min-h-11 items-center justify-center gap-2 text-[15px] underline-offset-4 hover:underline active:scale-[.98] transition-transform duration-150 ease-ui">
              <UserPlus aria-hidden className="size-4" /> Reservar por una alumna
            </button>
          )}
          {/* Su propia hoja (A6); montada mientras exista la entrada, para que baje con lo suyo aunque la clase termine. */}
          {LlegoSinReserva && <LlegoSinReserva open={llego} onOpenChange={setLlego} clase={c} />}
        </>
      )}
      </Entra>
    </section>
  );
}

/** Arriba de la hora: en celular, «Sigue en 8 min», «En clase» o «Ya terminó» con su punto tierra (`d-cu-t`, libre-d.css:17-18). */
function Cuando({ texto, punto, className }: { texto: string; punto: boolean; className?: string }) {
  return punto ? (
    <em className={cn('inline-flex items-center gap-[7px] whitespace-nowrap text-[14px] font-medium not-italic text-em', className)}>
      <i aria-hidden className="size-2 rounded-full bg-em" />
      {texto}
    </em>
  ) : (
    <span className={className}>{texto}</span>
  );
}

type Opcion = { texto: string; Icono: LucideIcon; hoja: HojaDeClases; rojo?: boolean };

/**
 * Los tres puntos de Gerencia. En el orden y con los textos del dibujo (p1-linea.js:99 y 114; spec 3: «Cambiar de coach»).
 * Computadora: el menú chico (`c-mas`, libre-c.css:207-210). Celular: la hoja que sube, con su título, las opciones
 * (`d-ops`/`d-op`, libre-d.css:244-247) y «Cerrar» (p1-linea.js:98-100).
 */
function MenuDeClase({ clase: c }: { clase: ClaseEquipo }) {
  const { abrir } = useHojasDeClases();
  const [enCelular, setEnCelular] = useState(false);
  const opciones: Opcion[] = [];
  if (c.acceso.cambiarCoach) opciones.push({ texto: 'Cambiar de coach', Icono: ArrowLeftRight, hoja: { tipo: 'coach', clase: c } });
  if (c.acceso.mover) opciones.push({ texto: 'Mover la clase', Icono: CalendarClock, hoja: { tipo: 'mover', clase: c } });
  if (c.acceso.cancelar) opciones.push({ texto: 'Cancelar la clase', Icono: CircleX, hoja: { tipo: 'cancelar-clase', clase: c }, rojo: true });
  const ITEM = 'flex min-h-11 cursor-default items-center rounded-[12px] px-3.5 text-[15px] outline-none transition-colors duration-150 ease-ui data-[highlighted]:text-em';
  const TRES = 'size-11 shrink-0 place-items-center self-start rounded-full transition-[transform,background-color] duration-150 ease-ui hover:bg-sand active:scale-95';
  return (
    <>
      <Menu.Root>
        <Menu.Trigger aria-label="Más opciones de la clase" className={cn('hidden lg:grid', TRES)}>
          <MoreHorizontal aria-hidden className="size-5" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50 outline-none">
            <Menu.Popup className="min-w-[200px] rounded-[18px] bg-surface p-1.5 text-ink shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgb(0_0_0/.25)] outline-none motion-safe:transition-[opacity,transform] motion-safe:duration-150 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0">
              {opciones.map((o) => (
                <Menu.Item key={o.texto} className={cn(ITEM, o.rojo && 'text-irreversible data-[highlighted]:text-irreversible')} onClick={() => abrir(o.hoja)}>
                  {o.texto}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <button type="button" aria-label="Más opciones de la clase" aria-haspopup="dialog" onClick={() => setEnCelular(true)} className={cn('grid lg:hidden', TRES)}>
        <MoreHorizontal aria-hidden className="size-5" />
      </button>
      <Sheet
        open={enCelular}
        onOpenChange={setEnCelular}
        title={`La clase de las ${timeLabel(c.time)}`}
        footer={<Button variant="outline" className="w-full" onClick={() => setEnCelular(false)}>Cerrar</Button>}
      >
        <div className="flex flex-col divide-y divide-hair">
          {opciones.map((o) => (
            <button
              key={o.texto}
              type="button"
              onClick={() => { setEnCelular(false); abrir(o.hoja); }}
              className={cn('flex min-h-14 items-center gap-3.5 text-left text-[17px] transition-transform duration-150 ease-ui active:scale-[.98]', o.rojo && 'text-irreversible')}
            >
              <o.Icono aria-hidden className="size-5 shrink-0" />
              {o.texto}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** La nota del equipo (`b1-nota`, `b1-cp`): la ve quien ve la clase; la escribe quien tiene `acceso.nota`. */
function NotaDeClase({ clase: c }: { clase: ClaseEquipo }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(c.nota ?? '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  if (!c.acceso.nota && !c.nota) return null;
  if (!editando)
    return c.acceso.nota ? (
      <button type="button" onClick={() => { setTexto(c.nota ?? ''); setEditando(true); }} className="flex min-h-11 items-start gap-2.5 rounded-2xl text-left text-[15px] leading-[1.4] transition-[transform,background-color] duration-150 ease-ui hover:bg-sand/60 active:scale-[.99]">
        <NotebookPen aria-hidden className="mt-0.5 size-5 shrink-0 text-em" />
        <span className={cn(!c.nota && 'text-muted-foreground')}>{c.nota ?? 'Dejar una nota para el equipo'}</span>
      </button>
    ) : (
      <p className="flex items-start gap-2.5 text-[15px] leading-[1.4]"><NotebookPen aria-hidden className="mt-0.5 size-5 shrink-0 text-em" />{c.nota}</p>
    );
  const guardar = () =>
    empezar(async () => {
      const r = await guardarNotaAction({ classId: c.id, text: texto.trim() });
      if (!r.ok) return setError(r.message);
      setError(null);
      setEditando(false);
    });
  return (
    // El campo entra al abrirse (D-47); el error se mece una vez (`.mece`, 4.3) y toma el lugar del apoyo (D-54).
    <Entra className="flex flex-col gap-2">
      <label className="sr-only" htmlFor={`nota-${c.id}`}>Nota para el equipo</label>
      {/* Sin `maxLength`: cuenta unidades UTF-16 y el servidor cuenta letras; se corta con `cortarNota`. */}
      <textarea id={`nota-${c.id}`} autoFocus value={texto} onChange={(e) => setTexto(cortarNota(e.target.value, NOTA_MAX))} aria-describedby={`nota-${c.id}-apoyo`} className="min-h-[68px] w-full resize-none rounded-2xl bg-card p-3 text-[15px] leading-[1.4] shadow-line-ring outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <div className="flex items-center justify-between gap-3">
        <p key={error ?? ''} id={`nota-${c.id}-apoyo`} role={error ? 'alert' : undefined} className={cn('text-[13px]', error ? 'mece text-err-ink' : 'text-muted-foreground')}>{error ?? 'No escribas datos de salud aquí'}</p>
        <span className="text-[12px] tabular-nums text-muted-foreground">{largoDeNota(texto)}/{NOTA_MAX}</span>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => { setEditando(false); setError(null); }}>Cancelar</Button>
        <Button size="sm" loading={guardando} onClick={guardar}>Guardar</Button>
      </div>
    </Entra>
  );
}

/** Una alumna en la lista (`d-al`): su lugar (que es la marca, `c-lle`), su nombre, sus marcas y su salud. */
function RenglonAlumna({ clase: c, reserva: r, numero, corrigiendo }: { clase: ClaseEquipo; reserva: ReservaEquipo; numero: string; corrigiendo: boolean }) {
  const { abrir } = useHojasDeClases();
  const [marca, ponerMarca] = useOptimistic(marcaDe(r));
  const [, empezar] = useTransition();
  const nombre = nombreCorto(r.alumna);
  const marcar = (mark: 'llego' | 'falta' | 'sin_marcar') =>
    empezar(async () => {
      ponerMarca(mark === 'sin_marcar' ? null : mark);
      const res = await pasarListaAction({ bookingId: r.id, mark });
      if (!res.ok) toast.error(res.message);
    });
  const detalle = [
    marca === 'llego' ? 'Llegó' : marca === 'falta' ? 'Faltó' : null,
    r.marcas.sinClases ? 'Es su última clase' : null,
    r.marcas.venceEseDia ? 'Su paquete vence hoy' : null,
  ].filter(Boolean);
  const salud = textoDeSalud(r.salud);
  return (
    <li className="flex min-h-[62px] items-center gap-3 rounded-[22px] bg-card py-1 pl-1.5 pr-3 shadow-card lg:min-h-[58px] lg:rounded-none lg:border-t lg:border-hair lg:bg-transparent lg:shadow-none">
      {c.acceso.pasarLista && !corrigiendo ? (
        <button
          type="button"
          aria-pressed={marca === 'llego'}
          aria-label={`Marcar a ${nombre}: llegó`}
          onClick={() => marcar(marca === 'llego' ? 'sin_marcar' : 'llego')}
          className={cn('grid size-12 shrink-0 place-items-center rounded-full text-[17px] shadow-[inset_0_0_0_1.5px_rgba(44,44,44,.55)] transition-[transform,background-color,color] duration-200 ease-ui active:scale-95 lg:size-10', marca === 'llego' && 'bg-ink text-paper shadow-none')}
        >
          {numero}
        </button>
      ) : (
        <span aria-hidden className={cn('grid size-12 shrink-0 place-items-center rounded-full text-[17px] shadow-[inset_0_0_0_1.5px_rgba(44,44,44,.55)] lg:size-10', marca === 'llego' && 'bg-ink text-paper shadow-none')}>{numero}</span>
      )}
      <button type="button" onClick={() => abrir({ tipo: 'alumna', clase: c, reserva: r })} className="flex min-w-0 flex-1 flex-col items-start text-left">
        <b className="text-[17px] font-medium lg:text-[16px]">{nombre}</b>
        {detalle.length > 0 && <em className="text-[14px] not-italic text-muted-foreground">{detalle.join(' · ')}</em>}
        {salud && (
          <span className="flex items-center gap-1.5 text-[14px]"><HeartPulse aria-hidden className="size-4 text-em" />{salud}</span>
        )}
      </button>
      {corrigiendo && (
        // Sin `selectOnFocus`: mover las flechas no marca (cada marca llama a `pasarListaAction`); Espacio o Enter eligen.
        <Pista label={`Marca de ${nombre}`} selectOnFocus={false} options={[{ value: 'llego', label: 'Llegó' }, { value: 'falta', label: 'Faltó' }] as const} value={marca} onChange={(v) => marcar(v)} />
      )}
    </li>
  );
}
```

(`useOptimistic` vuelve a lo que diga el servidor al terminar: `pasarListaAction` refresca la página con `revalidatePath`. Si el error del servidor es «Esa clase ya se le devolvió.», el aviso lo dice tal cual.)

- [ ] **Paso 5: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-clase.spec.ts tests/e2e/clases-direcciones.spec.ts` → PASAN.

- [ ] **Paso 6: tsc y lint.** `P exec tsc --noEmit -p .` · `P lint` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/vista-clase.tsx src/lib/panel/clases/clase.ts` → solo `import type`.

- [ ] **Paso 7: Las capturas.** `tests/e2e/capturas-clases-clase.spec.ts`, con la cabecera de B3 (paso 7) y:

```ts
test.describe('una clase', () => {
  test.use({ storageState: DUENA });
  test('Gerencia', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'clase-lista');
    await foto(page, info, enClases({ dia: d.pasado.dia, clase: d.pasado.ocho.id }), 'clase-pasada');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.vacia.id }), 'clase-vacia');
    await foto(page, info, enClases({ dia: d.cerradoTarde.dia, clase: d.cerradoTarde.cancelada.id }), 'clase-cancelada');
    await foto(page, info, `${enClases({ dia: d.lista.dia, clase: d.lista.id })}&fallar=clase`, 'clase-error');
    // Los tres puntos abiertos: el menú chico en computadora, la hoja que sube en celular.
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Más opciones de la clase' }).click();
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/clase-mas.png`, { fullPage: true });
    }
  });
});
test.describe('una clase · coach', () => {
  test.use({ storageState: COACH_CLASES });
  test('pasar lista y la nota abierta', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'clase-coach');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await page.locator('[data-vista="clase"]').getByRole('button', { name: CLASES_E2E.nota }).click();
      await quieta(page);
      await fotoFija(page, `${SALIDA}/${ancho}/clase-nota.png`, { fullPage: true });
    }
  });
});
```

(Sumar `CLASES_E2E` al import de `./helpers`.)

- [ ] **Paso 8: La comprobación visual y la red** (con el procedimiento de la madre, «Cómo se cierra cada tarea de pantalla», «En cada tarea de pantalla», pasos 1 a 6; la red, con la regla de `RUTA-EJECUCION-2.md`, «La red y las pruebas largas, sin vueltas de más», que manda). 390 junto a `clase-cel` (p2; la coach, `clase-cel` con el rol de coach; los tres puntos, la hoja de p2 con «Más de esta clase» abierto); 1024, 1280 y 1440 junto a `clases-pc` (p3, la columna derecha; los tres puntos, su `c-mas`). Después de traer la tarea a `r-panel-clases`, **en fila** con las demás de la tanda (no en `r-pc-N`): `docker ps` y `P red panel`, diciendo qué capturas cambian y por qué (al encender Clases ya cambiaron el menú y la barra; esta tarea no debería mover otras); `red alumna`, no (B5 no toca nada que use la alumna). Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Columna derecha | 404, `36 32 32`, línea a la izquierda, 18 entre piezas (lo pone `ConLado`) | `libre-d.css:52-54` |
| Cabecera | `h2` 40 (pc 34), `-.02em`; arriba 14 apagado, alto mín. 21; abajo 15 apagado, 3 arriba | `libre-d.css:198-205` |
| Cabecera de la coach | sin foto; «Tu clase · … / llena»; en celular al centro, en columna, 10 entre piezas, `h2` 50 | `libre-d.js:469-470`, `libre-d.css:493-498` |
| «Sigue en 8 min» / «En clase» (celular) | 14/500 tierra, punto de 8, 7 entre ellos | `libre-d.js:19`, `33`; `libre-d.css:17-18` |
| Cancelada, arriba de la hora | 14/400 apagado, con ícono `xc` | `p1-linea.js:59`; `libre-d.css:19` |
| Tres puntos en computadora | menú de 200 mín., `6`, radio 18; opción 44 de alto, `0 14`, radio 12, 15; al pasar, tierra; cancelar en rojo | `libre-c.css:207-210`, `libre-d.css:204` |
| Tres puntos en celular | hoja con título «La clase de las 8:00 AM»; opción 56 de alto, 17, 14 entre ícono y texto, línea entre ellas; «Cerrar» secundario | `p1-linea.js:98-100`, `libre-d.css:244-247` |
| Foto de la coach | 60×80 radio 16 (pc 64×82) | `libre-d.css:9-16`, `374-380` |
| Nota | 15/1.4, 10 entre ícono y texto, ícono tierra | `p1-linea.css:128-134` |
| Campo de la nota | alto mín. 68, radio 16, contador 12 | `p1-linea.css:55-58` |
| Lista | 10 entre renglones (pc 0, con línea arriba) | `libre-d.css:213`, `234` |
| Renglón | `4 12 4 6`, radio 22, alto mín. 62 (pc 58); nombre 17/500 (pc 16); abajo 14 | `libre-d.css:214-219`, `230-237` |
| Lugar (la marca) | 48 con aro de 1.5 `rgba(44,44,44,.55)`; llegó, carbón (pc 40) | `libre-c.css:221-222`, `libre-d.css:235` |
| Salud | ícono tierra, 14 | `p1-linea.css:142-161` |
| Cancelada | tachado 1.5, opacidad .5, foto en gris .7 | `p1-linea.css:136-140` |
| Vacía | `56 8` en la columna; ícono `users` (el título es el de la spec, sin «Los cinco lugares están libres.») | `libre-d.css:238`, `libre-d.js:474` |
| Cargando | 13 apagado, huesos de radio 8 que respiran (1.4 s) → `Forma` (mientras `yendo`) | `libre-c.css:49-50` |

Renglones de apoyo (D-54): «No escribas datos de salud aquí» (solo al escribir; tabla de la sección 3) y, en la cancelada, «La canceló …». No van «Nota del equipo · la dejó Dani · las alumnas no la ven» ni la hora de la cancelación (duda 21). En cada renglón solo lo que es de ella (la marca, «Es su última clase», «Su paquete vence hoy», la lesión y «Embarazo»). Efectos: la clase entra con `Entra` al abrirse (y al cambiar de clase); el campo de la nota entra al abrirse y su error se mece una vez (`.mece`); marcar cambia el color del lugar en 200 ms y se hunde al tocar; el menú de los tres puntos entra deslizando 4 px en 150 ms y su hoja de celular sube una vez; pasar el ratón pinta. A 1024 con el menú abierto la clase toma el lugar del día (pantalla hija, con «Clases › Martes 8 AM» arriba). En el commit, lo que no coincide: el nombre del botón de los tres puntos («Más opciones de la clase»; el dibujo, «Más de esta clase», lo usan ya las pruebas de B10 y B11) y «Mover la clase» (como el dibujo; duda 26, decidida).

- [ ] **Paso 9: Commit.** `git add src/lib/panel/clases/clase.ts tests/clases-clase.test.ts src/app/panel/clases/vista-clase.tsx src/components/panel/hoja-alumna-clase.tsx tests/e2e/clases-clase.spec.ts tests/e2e/capturas-clases-clase.spec.ts` · `git commit -m "Clases: una clase con su lista, marcar quién llegó, corregir una lista pasada, la nota del equipo, la salud según el permiso y los tres puntos de Gerencia; «Reservar por una alumna» deja el lugar de «Llegó sin reserva» en las clases de hoy"`.

---

### Tarea B6: la semana en computadora

Spec: 3 (renglones de la semana: «Se abre el jueves 17»), 6.2 («La semana», «Semanas pasadas», «Abrir días antes»), 11 («Deshacer» de la semana). Dibujo: bloque 1, `sem-pc` (p4); bloque 6, `sem6` (semanas pasadas) y `abrir6-pc`. De la 3d: `Pista` (4.2), `Entra` (5.1). De la parte A: `FiguraLugares` (A3, `forma="circulos"`, `tamano="chica"`), `lugaresDeSemana` (A3), `avisarListo` con `deshacer` (A1), `Forma` (A1). De la 2b (`7a19ac2`): `semanaAction(lunes)` (la trae la página), `abrirSemanaAction({ lunes })` → `{ lote, dias }`, `deshacerSemanaAction({ lote })` (`src/app/panel/clases/actions.ts:134-140`), `SemanaEquipo`, `DiaDeLaSemana`, `ClaseDeLaSemana` (`src/lib/equipo/semana.ts:25-80`). De B2: `sePuedeAbrir` (`./dia`, cambio aceptado 22: el servidor solo abre hasta `armadoHasta`, `abrirSemana` salta los demás y sin ninguno lanza `aunSinClases`, `7a19ac2:src/lib/booking/abrir-dias.ts:106-109`), `yendo` e `ir` del contexto, y los datos `pasado.semana` y `semanaAbrir.comparte` (cambio aceptado 22). De la parte A, también `LeyendaLugares` (A3, con «Lugar sin reservar»: cambio aceptado 24). Depende de: B1 (usa `ventana.armadoHasta`) y B2 (tanda B-2, a la vez que B3 y B5). La hoja «Abrir ya» es de B4 y «Agregar una clase», de B7: hasta que se unan, tocar sus botones no abre nada (las pruebas de aquí no los tocan).

**Files:**
- Create: `src/lib/panel/clases/semana.ts` (puro; importa `sePuedeAbrir` de `./dia`), `tests/clases-semana.test.ts`
- Modify: `src/app/panel/clases/vista-semana.tsx`
- Create: `tests/e2e/clases-semana.spec.ts`, `tests/e2e/clases-semana-abrir.spec.ts` (la que abre la semana, en su proyecto), `tests/e2e/capturas-clases-semana.spec.ts`
- Modify: `playwright.config.ts` (el proyecto `semana-abrir`, que depende de `telefono` y `computadora`)

- [ ] **Paso 1: La prueba que falla de lo puro.** `tests/clases-semana.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { gruposPorCoach, llegaronDeClase, porAbrir, rangoLargo, resumenDeSemana, resumenDelDia, sePuedeAbrirYa, textoDeshacerSemana, tituloDeSemana } from '@/lib/panel/clases/semana';

const coach = (id: string) => ({ id, name: id, short: id, first: id, photo: null });
type O = Partial<{ id: string; time: string; ocupados: number; faltaron: number | null; cupo: number; terminada: boolean; status: 'programada' | 'cancelada'; coach: string }>;
const clase = (o: O) => ({
  id: o.id ?? o.time ?? 'x', time: o.time ?? '08:00', durationMinutes: 50, coach: coach(o.coach ?? 'cami'), ocupados: o.ocupados ?? 0,
  faltaron: o.faltaron ?? null, cupo: o.cupo ?? 5, status: o.status ?? 'programada', terminada: o.terminada ?? false,
  extra: false, ajustada: false, cancelada: null,
});
const dia = (fecha: string, clases: ReturnType<typeof clase>[], pasado = false) => ({ fecha, pasado, abierto: true, abreEl: null, abiertoAntes: false, clases });

describe('la semana en palabras (p4, `sem6`)', () => {
  it('qué semana es', () => {
    expect(tituloDeSemana('2026-12-07', '2026-12-07')).toBe('Esta semana');
    expect(tituloDeSemana('2026-12-14', '2026-12-07')).toBe('La semana que sigue');
    expect(tituloDeSemana('2026-11-30', '2026-12-07')).toBe('La semana pasada');
    expect(tituloDeSemana('2026-11-23', '2026-12-07')).toBe('Hace dos semanas');
    expect(tituloDeSemana('2026-11-09', '2026-12-07')).toBe('Hace 4 semanas');
    expect(tituloDeSemana('2026-12-21', '2026-12-07')).toBe('En dos semanas');
  });
  it('del primero al último día que trae', () => {
    expect(rangoLargo(['2026-12-07', '2026-12-12'])).toBe('Del 7 al 12 de diciembre');
    expect(rangoLargo(['2026-11-30', '2026-12-05'])).toBe('Del 30 de nov al 5 de dic');
  });
  it('lo que viene: clases, lugares y llenas; a la coach, «Das»', () => {
    const s = [dia('2026-12-07', [clase({ ocupados: 5 }), clase({ time: '09:00', ocupados: 2 }), clase({ time: '10:00', status: 'cancelada' })])];
    expect(resumenDeSemana(s, { esCoach: false, pasada: false })).toBe('2 clases · van 7 de 10 lugares · 1 llena');
    expect(resumenDeSemana(s, { esCoach: true, pasada: false })).toBe('Das 2 clases · van 7 de 10 lugares');
  });
  it('una semana pasada: llegaron X de Y y las faltas', () => {
    const s = [dia('2026-11-24', [clase({ ocupados: 4, faltaron: 1, terminada: true }), clase({ time: '09:00', ocupados: 1, faltaron: 0, terminada: true })], true)];
    expect(resumenDeSemana(s, { esCoach: false, pasada: true })).toBe('2 clases · llegaron 4 de 5 · 1 faltó');
    expect(resumenDeSemana(s, { esCoach: true, pasada: true })).toBe('Diste 2 clases · llegaron 4 de 5 · 1 faltó');
    // El pie del día: el número en grande y el resto (`b1-w1-p b6-wp`, p6-linea.js:173).
    expect(resumenDelDia(s[0])).toEqual({ n: 4, texto: 'llegaron · 1 faltó' });
    expect(resumenDelDia(dia('x', [clase({ ocupados: 1, faltaron: 0, terminada: true })], true))).toEqual({ n: 1, texto: 'llegó' });
    // Lo que dice el lector de cada clase pasada (p6-linea.js:172).
    expect(llegaronDeClase({ ocupados: 4, faltaron: 1 })).toBe('3 llegaron y 1 faltó');
    expect(llegaronDeClase({ ocupados: 1, faltaron: 0 })).toBe('1 llegó');
  });
  it('qué días se pueden abrir ya: los que aún no ven y ya están armados (`sePuedeAbrir`)', () => {
    const v = { armadoHasta: '2026-12-17' };
    const sinVer = (fecha: string) => ({ ...dia(fecha, []), abierto: false, abreEl: '2026-12-10' });
    const s = [dia('2026-12-14', []), sinVer('2026-12-16'), sinVer('2026-12-17'), sinVer('2026-12-18')];
    expect(porAbrir(s, v).map((d) => d.fecha)).toEqual(['2026-12-16', '2026-12-17']);
    expect(sePuedeAbrirYa(s[2], v)).toBe(true);
    expect(sePuedeAbrirYa(s[3], v)).toBe(false); // después de lo armado: el servidor lo rechaza
    expect(sePuedeAbrirYa(s[0], v)).toBe(false); // ya lo ven
  });
  it('las clases seguidas de una misma coach van juntas', () => {
    const g = gruposPorCoach([clase({ time: '08:00', coach: 'a' }), clase({ time: '09:00', coach: 'a' }), clase({ time: '10:00', coach: 'b' })]);
    expect(g.map((x) => [x.coach.id, x.clases.length])).toEqual([['a', 2], ['b', 1]]);
  });
});

describe('textoDeshacerSemana (el «Deshacer» de «Abrir ya toda la semana»; spec 11)', () => {
  it('si ningún día tenía reservas: el de siempre', () => expect(textoDeshacerSemana([])).toBe('Listo, quedó como estaba.'));
  it('un día se queda abierto', () => expect(textoDeshacerSemana(['2026-12-18'])).toBe('Listo. El viernes 18 se queda abierto: ya tiene reservas.'));
  it('dos o más', () =>
    expect(textoDeshacerSemana(['2026-12-17', '2026-12-18'])).toBe('Listo. El jueves 17 y el viernes 18 se quedan abiertos: ya tienen reservas.'));
});
```

`P test tests/clases-semana.test.ts` → FALLA: no existe el módulo.

- [ ] **Paso 2: El código de lo puro.** `src/lib/panel/clases/semana.ts`:

```ts
import type { ClaseDeLaSemana, DiaDeLaSemana } from '@/lib/equipo/semana';
import { elDia, juntar, sePuedeAbrir } from './dia';
import type { VentanaDeDias } from './ventana';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;
const DICHAS = ['', 'una', 'dos', 'tres'] as const;
const n = (f: string) => Number(f.slice(8, 10));
const m = (f: string) => Number(f.slice(5, 7)) - 1;
const cuenta = (k: number, uno: string, varios: string) => (k === 1 ? `1 ${uno}` : `${k} ${varios}`);
const enPie = (c: Pick<ClaseDeLaSemana, 'status'>) => c.status === 'programada';
const faltas = (k: number) => (k > 0 ? ` · ${cuenta(k, 'faltó', 'faltaron')}` : '');

/** «Esta semana», «La semana que sigue», «La semana pasada», «Hace dos semanas», «Hace 4 semanas», «En dos semanas». */
export function tituloDeSemana(lunes: string, lunesDeHoy: string): string {
  const k = Math.round((Date.parse(lunes) - Date.parse(lunesDeHoy)) / (7 * 86_400_000));
  if (k === 0) return 'Esta semana';
  if (k === 1) return 'La semana que sigue';
  if (k === -1) return 'La semana pasada';
  const cuantas = Math.abs(k) < DICHAS.length ? DICHAS[Math.abs(k)] : String(Math.abs(k));
  return k < 0 ? `Hace ${cuantas} semanas` : `En ${cuantas} semanas`;
}

/** «Del 7 al 12 de diciembre» o, entre dos meses, «Del 30 de nov al 5 de dic». */
export function rangoLargo(fechas: readonly string[]): string {
  const a = fechas[0];
  const b = fechas[fechas.length - 1];
  return m(a) === m(b) ? `Del ${n(a)} al ${n(b)} de ${MESES[m(b)]}` : `Del ${n(a)} de ${CORTOS[m(a)]} al ${n(b)} de ${CORTOS[m(b)]}`;
}

/** El renglón de la foto: lo que viene («van X de Y lugares») o lo que pasó («llegaron X de Y»; decisión 10). */
export function resumenDeSemana(dias: readonly Pick<DiaDeLaSemana, 'clases'>[], o: { esCoach: boolean; pasada: boolean }): string {
  const clases = dias.flatMap((d) => d.clases.filter(enPie));
  const inicio = o.esCoach ? `${o.pasada ? 'Diste' : 'Das'} ${cuenta(clases.length, 'clase', 'clases')}` : cuenta(clases.length, 'clase', 'clases');
  const ocupados = clases.reduce((s, c) => s + c.ocupados, 0);
  if (o.pasada) {
    const f = clases.reduce((s, c) => s + (c.faltaron ?? 0), 0);
    return `${inicio} · llegaron ${ocupados - f} de ${ocupados}${faltas(f)}`;
  }
  const cupo = clases.reduce((s, c) => s + c.cupo, 0);
  const llenas = clases.filter((c) => c.ocupados >= c.cupo).length;
  return `${inicio} · van ${ocupados} de ${cupo} lugares${!o.esCoach && llenas > 0 ? ` · ${cuenta(llenas, 'llena', 'llenas')}` : ''}`;
}

/**
 * El pie de un día que ya pasó, «4 llegaron · 1 faltó»: el número va en grande y aparte (`b1-w1-p b6-wp`, p6-linea.js:173);
 * en singular «llegó» y «faltó»; las faltas solo si hubo.
 */
export function resumenDelDia(d: Pick<DiaDeLaSemana, 'clases'>): { n: number; texto: string } {
  const clases = d.clases.filter(enPie);
  const f = clases.reduce((s, c) => s + (c.faltaron ?? 0), 0);
  const n = clases.reduce((s, c) => s + c.ocupados, 0) - f;
  return { n, texto: `${n === 1 ? 'llegó' : 'llegaron'}${faltas(f)}` };
}

/** Lo que dice el lector de una clase pasada: «3 llegaron y 1 faltó» (p6-linea.js:172). */
export function llegaronDeClase(c: Pick<ClaseDeLaSemana, 'ocupados' | 'faltaron'>): string {
  const f = c.faltaron ?? 0;
  return `${cuenta(c.ocupados - f, 'llegó', 'llegaron')}${f > 0 ? ` y ${cuenta(f, 'faltó', 'faltaron')}` : ''}`;
}

type DiaPorAbrir = Pick<DiaDeLaSemana, 'fecha' | 'pasado' | 'abierto'>;

/** «Abrir ya» en un día: si las alumnas aún no lo ven y ya está armado (el servidor rechaza los de después, `sePuedeAbrir`). */
export const sePuedeAbrirYa = (d: DiaPorAbrir, v: Pick<VentanaDeDias, 'armadoHasta'>) => !d.pasado && !d.abierto && sePuedeAbrir(d.fecha, v);

/** Los días que abre «Abrir ya toda la semana» (los mismos que salta `abrirSemana`, abrir-dias.ts:106-109). */
export const porAbrir = <D extends DiaPorAbrir>(dias: readonly D[], v: Pick<VentanaDeDias, 'armadoHasta'>) => dias.filter((d) => sePuedeAbrirYa(d, v));

/** Las clases seguidas de una misma coach, juntas bajo su foto (p4). */
export function gruposPorCoach<T extends Pick<ClaseDeLaSemana, 'coach'>>(clases: readonly T[]): { coach: T['coach']; clases: T[] }[] {
  const out: { coach: T['coach']; clases: T[] }[] = [];
  for (const c of clases) {
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo.coach.id === c.coach.id) ultimo.clases.push(c);
    else out.push({ coach: c.coach, clases: [c] });
  }
  return out;
}

/** Lo que dice el aviso después de «Deshacer» la semana: los días con reservas se quedan abiertos (spec 11; texto de la duda 25 del plan). */
export function textoDeshacerSemana(siguenAbiertos: readonly string[]): string {
  if (siguenAbiertos.length === 0) return 'Listo, quedó como estaba.';
  const dias = juntar(siguenAbiertos.map((f) => `el ${elDia(f)}`));
  const Dias = dias.charAt(0).toUpperCase() + dias.slice(1);
  return siguenAbiertos.length === 1 ? `Listo. ${Dias} se queda abierto: ya tiene reservas.` : `Listo. ${Dias} se quedan abiertos: ya tienen reservas.`;
}
```

`P test tests/clases-semana.test.ts` → PASA.

- [ ] **Paso 3: La prueba de navegador que falla.** `tests/e2e/clases-semana.spec.ts` (la semana es solo de computadora):

```ts
import { expect, test, type Page } from '@playwright/test';
import { COACH_CLASES, DUENA, datosClases, enClases, revisarAccesibilidad, visit, type DatosClases } from './helpers';

const semana = (page: Page) => page.locator('[data-vista="semana"]');
const mas = (f: string, k: number) => new Date(Date.parse(`${f}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const lunesDe = (f: string) => mas(f, -((new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7));
const cuenta = (k: number, uno: string, varios: string) => (k === 1 ? `1 ${uno}` : `${k} ${varios}`);
/** «8 clases · llegaron 30 de 32 · 2 faltaron» (o «Diste …»), con los totales de B2 (sin importar de `src`, regla 9). */
const resumenPasado = (t: DatosClases['pasado']['semana']['todas'], inicio: '' | 'Diste ') =>
  `${inicio}${cuenta(t.clases, 'clase', 'clases')} · llegaron ${t.reservas - t.faltas} de ${t.reservas}${t.faltas > 0 ? ` · ${cuenta(t.faltas, 'faltó', 'faltaron')}` : ''}`;

test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'La semana es de computadora.'));

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('esta semana: la foto, hoy en arena y la clase de la lista', async ({ page }) => {
    const d = datosClases();
    await visit(page, '/panel/clases');
    await page.getByRole('radio', { name: 'Semana' }).click();
    await expect(page).toHaveURL(/vista=semana/);
    await expect(semana(page).getByText('Esta semana')).toBeVisible();
    await expect(semana(page).locator('[aria-current="date"]')).toHaveCount(1);
    await expect(semana(page).getByRole('link', { name: new RegExp(`^${d.lista.etiqueta}`) })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('un día que no ven: «Se abre el …» y «Abrir ya»; los huecos', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: lunesDe(d.sinAbrir.dia) }));
    const tarjeta = semana(page).locator(`[data-dia="${d.sinAbrir.dia}"]`);
    await expect(tarjeta).toContainText('Se abre el');
    await expect(tarjeta.getByRole('button', { name: 'Abrir ya' })).toBeVisible();
    await visit(page, enClases({ semana: lunesDe(d.agregar.dia) }));
    const hueco = semana(page).locator(`[data-dia="${d.agregar.dia}"]`).getByRole('button', { name: `Agregar una clase a las ${d.agregar.etiqueta}` });
    await expect(hueco).toBeVisible();
  });

  // «Abrir ya toda la semana» y «Deshacer» van en `clases-semana-abrir.spec.ts` (abajo), en su proyecto, después de B3 y B4.

  test('la semana pasada: llegaron y faltaron, la leyenda y volver', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: mas(d.lunes, -7) }));
    await expect(semana(page).getByText('La semana pasada')).toBeVisible();
    // Contra lo contado en la base al prepararla (`pasado.semana`, B2); las que llegaron son las reservas menos las faltas (spec 11).
    await expect(semana(page).getByText(resumenPasado(d.pasado.semana.todas, ''), { exact: true })).toBeVisible();
    await expect(semana(page).locator(`[data-dia="${d.pasado.dia}"]`)).toContainText('4 llegaron · 1 faltó');
    await expect(semana(page).getByText('Lugar sin reservar')).toBeVisible();
    await expect(semana(page).getByRole('button', { name: /^(Agregar una clase|Abrir ya)/ })).toHaveCount(0);
    await semana(page).getByRole('button', { name: 'Volver a esta semana' }).click();
    await expect(semana(page).getByText('Esta semana')).toBeVisible();
  });

  test('sin lugar (1024 con el menú abierto) no va la foto de la coach', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, enClases({ semana: datosClases().lunes }));
    await expect(semana(page).locator('[data-foto-coach]').first()).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(semana(page).locator('[data-foto-coach]').first()).toBeVisible();
  });

  test('sin poder leer', async ({ page }) => {
    await visit(page, `${enClases({ semana: datosClases().lunes })}&fallar=semana`);
    await expect(semana(page).getByRole('alert')).toContainText('No pudimos cargar la semana');
  });
});

test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });
  test('solo las suyas, «Das …», sin huecos ni abrir', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.lunes }));
    await expect(semana(page).getByText(/^Das \d+ clases?/)).toBeVisible();
    await expect(semana(page).getByRole('link', { name: new RegExp(`^${d.tarde.etiqueta}`) })).toHaveCount(0);
    await expect(semana(page).getByRole('button', { name: /^(Agregar una clase|Abrir ya)/ })).toHaveCount(0);
    await expect(semana(page).getByText('Tus clases').first()).toBeVisible();
  });
  test('la semana pasada: «Diste …» con sus totales', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: mas(d.lunes, -7) }));
    await expect(semana(page).getByText(resumenPasado(d.pasado.semana.coach, 'Diste '), { exact: true })).toBeVisible();
  });
});
```

`tests/e2e/clases-semana-abrir.spec.ts` (cambio aceptado 22; abrir la semana puede tocar los días que B3, B4 y las demás de B6 esperan ver sin abrir, si `semanaAbrir.comparte`; por eso corre sola, en serie, en el proyecto `semana-abrir`, que empieza cuando terminan `telefono` y `computadora`):

```ts
import { expect, test, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, visit } from './helpers';

const semana = (page: Page) => page.locator('[data-vista="semana"]');

test.describe.serial('Gerencia abre la semana', () => {
  test.use({ storageState: DUENA });
  // Gasta estado (abre días de la base): un reintento encontraría la semana ya abierta.
  test.describe.configure({ retries: 0 });

  test('«Abrir ya toda la semana» y «Deshacer»', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.semanaAbrir.lunes }));
    // Los días después de lo armado siguen diciendo «Se abre el …» (el servidor no los abre: `sePuedeAbrir`).
    const fechas = await semana(page).locator('[data-dia]').evaluateAll((els) => els.map((e) => e.getAttribute('data-dia') ?? ''));
    const despues = fechas.filter((f) => f > d.armadoHasta).length;
    expect(fechas.length - despues, 'la semana de `semanaAbrir` trae días por abrir').toBeGreaterThan(0);
    await semana(page).getByRole('button', { name: 'Abrir ya toda la semana' }).click();
    await expect(page.getByText(/^Listo\. Las alumnas ya pueden reservar hasta el /)).toBeVisible();
    await expect(semana(page).locator('[data-dia]').filter({ hasText: 'Se abre el' })).toHaveCount(despues);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(semana(page).getByText(/^Se abre el/).first()).toBeVisible();
  });
});
```

(Si el «Deshacer» no regresa algún día de esa semana porque ya tiene reservas, la prueba lo dice: ningún dato de Clases se reserva en la semana de lo armado; ver B2, paso 12.)

`playwright.config.ts`: en los proyectos `telefono` y `computadora`, `testIgnore: /clases-semana-abrir\.spec\.ts/` (si ya traen `testIgnore`, se suma a su lista); y un proyecto nuevo, con el mismo `use` que `computadora`:

```ts
{ name: 'semana-abrir', testMatch: /clases-semana-abrir\.spec\.ts/, dependencies: ['telefono', 'computadora'], use: { /* lo mismo que `computadora` */ } },
```

`P exec playwright test --list tests/e2e/clases-semana-abrir.spec.ts` → la prueba sale solo en `semana-abrir`. (Con el filtro de archivo, Playwright corre también los proyectos de los que depende, filtrados igual; si al probar se ve que corre `telefono` y `computadora` enteros, en las órdenes sueltas de esta tarea se usa `--no-deps` con la base ya preparada, y se anota en el commit.)

`$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-semana.spec.ts tests/e2e/clases-semana-abrir.spec.ts` → FALLA: la vista está vacía.

- [ ] **Paso 4: El código.** `src/app/panel/clases/vista-semana.tsx` (`p1-linea.css:169-241`, `p6-linea.css:59-72`, `libre-d.css:71-80`, `423`, `600-603`). El corte de la foto de la coach es por el ancho de su caja (`@container`), no de la pantalla: 860 de ancho útil = `53.75rem`.

```tsx
'use client';

import { CalendarCheck, ChevronLeft, ChevronRight, Clock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Entra } from '@/components/kit/entra';
import { Pista } from '@/components/kit/pista';
import { FiguraLugares, LeyendaLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { avisarListo } from '@/components/panel/listo';
import { addDays, timeLabel, weekdayOf } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { DiaDeLaSemana, SemanaEquipo } from '@/lib/equipo/semana';
import { GENERIC_ERROR } from '@/lib/messages';
import { DIAS_CORTOS, elDia } from '@/lib/panel/clases/dia';
import { hrefClases, lunesDe } from '@/lib/panel/clases/direccion';
import { gruposPorCoach, llegaronDeClase, porAbrir, rangoLargo, resumenDeSemana, resumenDelDia, sePuedeAbrirYa, textoDeshacerSemana, tituloDeSemana } from '@/lib/panel/clases/semana';
import { lugaresDeSemana } from '@/lib/panel/lugares';
import { cn } from '@/lib/utils';
import { abrirSemanaAction, deshacerSemanaAction } from './actions';
import { useContextoDeClases, useHojasDeClases } from './contexto';
import { ErrorAlCargar } from './tropiezo';

export type VistaSemanaProps = { semana: SemanaEquipo | null; error: string | null; lunes: string; dia: string; foto: string | null };

const EN_LA = { manana: 'en la mañana', tarde: 'en la tarde' } as const;
const ETIQUETA_TURNO = { manana: 'Mañana', tarde: 'Tarde' } as const;
const LIGA = 'min-h-11 text-[15px] underline-offset-4 hover:underline active:scale-[.98] transition-transform duration-150 ease-ui';

/** La semana (p4; las pasadas, `sem6`). Solo computadora. Conserva `data-vista="semana"` y `data-semana` (B2). */
export function VistaSemana({ semana, error, lunes, dia, foto }: VistaSemanaProps) {
  const { permisos, ventana, ir, yendo } = useContextoDeClases();
  const [abriendo, empezar] = useTransition();
  const esCoach = !permisos.has('clases.ver_todas');
  const lunesDeHoy = lunesDe(ventana.hoy);
  const pasada = lunes < lunesDeHoy;
  // Solo los días ya armados: los de después, el servidor los salta (`sePuedeAbrir`, cambio aceptado 22).
  const dias = semana ? porAbrir(semana.dias, ventana) : [];
  const abrirSemana = () =>
    empezar(async () => {
      const r = await abrirSemanaAction({ lunes });
      // El texto del servidor va tal cual («ya la ven», `aunSinClases`, «Ver como»; spec 3); solo el genérico se cambia.
      if (!r.ok) return void toast.error(r.message === GENERIC_ERROR ? 'No se pudo abrir. Revisa tu internet y vuelve a intentar.' : r.message);
      // El último día que de verdad se abrió (lo dice el servidor), no el último de la pantalla.
      // El «Deshacer» dice qué días se quedan abiertos porque ya tienen reservas (`siguenAbiertos`; spec 11; cambio a A1 aprobado el 2026-12-08).
      avisarListo(
        `Listo. Las alumnas ya pueden reservar hasta el ${elDia(r.data.dias.at(-1)!)}.`,
        () => deshacerSemanaAction({ lote: r.data.lote }),
        (d) => textoDeshacerSemana(d.siguenAbiertos),
      );
    });
  const aOtra = (s: string) => ir({ vista: 'semana', semana: s });

  return (
    <section data-vista="semana" data-semana={lunes} aria-label="La semana" className="@container flex flex-col gap-4">
      {/* La foto con qué semana es (`d-ban f-baja b1-wb`); las flechas abajo a la derecha (`b1-wn`). */}
      <header className={cn('relative isolate flex min-h-[132px] flex-col justify-end overflow-hidden rounded-[24px] py-[18px] pl-8 pr-32', foto ? 'text-paper' : 'bg-sand')}>
        {foto && (
          <>
            <img src={foto} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/55 to-black/10" />
          </>
        )}
        <p className="text-[12px] font-semibold uppercase tracking-[.2em]">{tituloDeSemana(lunes, lunesDeHoy)}</p>
        <h1 className="font-heading text-[32px] leading-[1.1]">{rangoLargo(semana ? semana.dias.map((d) => d.fecha) : [lunes, addDays(lunes, 5)])}</h1>
        {semana && <p className="text-[15px]">{resumenDeSemana(semana.dias, { esCoach, pasada })}</p>}
        {/* Las flechas cambian de semana con `ir` (así `yendo` pinta la forma mientras llega la otra). */}
        <nav aria-label="Otras semanas" className="absolute bottom-4 right-[18px] flex gap-2">
          <Flecha alTocar={() => aOtra(addDays(lunes, -7))} etiqueta="La semana anterior"><ChevronLeft aria-hidden className="size-5" /></Flecha>
          {lunes < lunesDe(ventana.armadoHasta) && <Flecha alTocar={() => aOtra(addDays(lunes, 7))} etiqueta="La semana que sigue"><ChevronRight aria-hidden className="size-5" /></Flecha>}
        </nav>
      </header>

      {/* `b1-wr` (p1-linea.css:230; p6-linea.js:186): la pista, la leyenda en las pasadas (`b6-ley`, margen `0 auto 0 8px`) y lo de la derecha. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <Pista label="Ver por" className="w-fit" options={[{ value: 'dia', label: 'Día' }, { value: 'semana', label: 'Semana' }] as const} value="semana" onChange={(v) => v === 'dia' && ir({ dia: lunes <= dia && dia <= addDays(lunes, 6) ? dia : lunes })} />
        {pasada && semana && (
          <div className="ml-2 mr-auto">
            <LeyendaLugares />
          </div>
        )}
        <div className="flex items-center gap-6">
          {lunes !== lunesDeHoy && (
            <button type="button" onClick={() => aOtra(lunesDeHoy)} className="flex min-h-10 items-center gap-1.5 text-[14px] font-medium transition-transform duration-150 ease-ui active:scale-[.98]">
              <CalendarCheck aria-hidden className="size-4 text-em" /> Volver a esta semana
            </button>
          )}
          {permisos.has('clases.abrir') && dias.length > 0 && (
            <button type="button" disabled={abriendo} onClick={abrirSemana} className={cn(LIGA, 'disabled:opacity-60')}>Abrir ya toda la semana</button>
          )}
        </div>
      </div>

      {error ? (
        <ErrorAlCargar que="la semana" />
      ) : !semana || yendo ? (
        <div aria-busy="true" className="grid grid-cols-6 gap-2.5">
          <p className="sr-only">Cargando la semana…</p>
          {Array.from({ length: 6 }, (_, i) => <Forma key={i} alto={340} renglones={1} />)}
        </div>
      ) : (
        <ol className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${semana.dias.length}, minmax(0, 1fr))` }}>
          {semana.dias.map((d, i) => (
            <li key={d.fecha}>
              <Entra i={Math.min(i, 4)} className="h-full">
                <TarjetaDelDia d={d} hoy={ventana.hoy} pasada={pasada} esCoach={esCoach} />
              </Entra>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Flecha({ alTocar, etiqueta, children }: { alTocar: () => void; etiqueta: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={alTocar} aria-label={etiqueta} className="grid size-10 place-items-center rounded-full bg-card text-ink transition-transform duration-150 ease-ui hover:scale-105 active:scale-95">
      {children}
    </button>
  );
}

/** Un día de la semana (`b1-w1-d`): su fecha, sus turnos con las clases por coach, los huecos y el pie. */
function TarjetaDelDia({ d, hoy, pasada, esCoach }: { d: DiaDeLaSemana; hoy: string; pasada: boolean; esCoach: boolean }) {
  const { abrir } = useHojasDeClases();
  const { permisos, ventana } = useContextoDeClases();
  const sinAbrir = !d.pasado && !d.abierto;
  const esHoy = d.fecha === hoy;
  const huecos = !pasada && !d.pasado && permisos.has('clases.abrir') ? (d.huecos ?? []) : [];
  const enPie = d.clases.filter((c) => c.status === 'programada');
  const libres = enPie.filter((c) => !c.terminada).reduce((s, c) => s + Math.max(c.cupo - c.ocupados, 0), 0);
  const pie = pasada && enPie.length > 0 ? resumenDelDia(d) : null;
  return (
    // `b1-w1-d` (p1-linea.css:176-178): 14 entre piezas; hoy en arena y sin sombra; lo pasado al .55; sin abrir, solo la línea (238).
    <article
      data-dia={d.fecha}
      aria-current={esHoy ? 'date' : undefined}
      className={cn(
        'flex h-full min-w-0 flex-col gap-3.5 rounded-[24px] bg-card px-3 pb-3.5 pt-4 shadow-card',
        esHoy && 'bg-sand shadow-none',
        d.pasado && !pasada && '[&>*]:opacity-55',
        sinAbrir && 'bg-transparent shadow-[inset_0_0_0_1.5px_var(--edge)]',
      )}
    >
      {/* La fecha (`b1-w1-f`, 179-182): el día a la izquierda y el número a la derecha; hoy dice «HOY» en tierra (p1-linea.js:222). */}
      <Link href={hrefClases({ dia: d.fecha })} scroll={false} className="flex items-baseline justify-between px-0.5 transition-transform duration-150 ease-ui active:scale-[.98]">
        <em className={cn('text-[12px] font-semibold not-italic tracking-[.14em]', esHoy ? 'text-em' : 'text-muted-foreground')}>{esHoy ? 'HOY' : DIAS_CORTOS[weekdayOf(d.fecha)]}</em>
        <b className="font-heading text-[36px] font-normal leading-[.9]">{Number(d.fecha.slice(8))}</b>
      </Link>
      {(['manana', 'tarde'] as const).map((t) => {
        const clases = d.clases.filter((c) => turnoDe(c.time) === t);
        const suyos = huecos.filter((h) => turnoDe(h) === t);
        if (clases.length === 0 && suyos.length === 0)
          // Turno vacío (`b1-w1-t va`, 194; textos de p1-linea.js:198 y p6-linea.js:169).
          return (
            <p key={t} className="flex min-h-[156px] items-center justify-center text-center text-[13px] leading-[1.4] text-muted-foreground">
              {esCoach ? (pasada ? 'No diste clase' : 'No das clase') : 'Sin clases'}
              <br />
              {EN_LA[t]}
            </p>
          );
        return (
          <div key={t} className="flex min-h-[156px] flex-col gap-0.5">
            {gruposPorCoach(clases).map((g, j) => (
              <div key={`${g.coach.id}-${g.clases[0].id}`} className="flex flex-col gap-0.5">
                {/* La cabecera del grupo (`b1-w1-c`, 184-187): la foto, el turno (solo en la primera) y el nombre; a la coach, «Tus clases». */}
                <p className={cn('mb-1.5 flex items-center gap-2 px-0.5', j > 0 && 'mt-2')}>
                  {g.coach.photo ? (
                    <img data-foto-coach src={g.coach.photo} alt="" className="h-[42px] w-8 shrink-0 rounded-[999px_999px_8px_8px] object-cover @max-[53.75rem]:hidden" />
                  ) : (
                    <span data-foto-coach aria-hidden className={cn('grid h-[42px] w-8 shrink-0 place-items-center rounded-[999px_999px_8px_8px] font-heading text-[15px] @max-[53.75rem]:hidden', esHoy ? 'bg-background' : 'bg-sand')}>{g.coach.first.charAt(0)}</span>
                  )}
                  <span className="flex min-w-0 flex-col gap-0.5 leading-[1.15]">
                    {j === 0 && <em className="text-[11px] font-semibold uppercase not-italic tracking-[.12em] text-muted-foreground">{ETIQUETA_TURNO[t]}</em>}
                    <b className="truncate text-[15px] font-medium">{esCoach ? 'Tus clases' : g.coach.first}</b>
                  </span>
                </p>
                {g.clases.map((c) => (
                  <Link
                    key={c.id}
                    href={hrefClases({ dia: d.fecha, clase: c.id })}
                    scroll={false}
                    aria-label={`${timeLabel(c.time)}${c.status === 'cancelada' ? ', cancelada' : pasada ? `, ${llegaronDeClase(c)}` : `, ${c.ocupados} de ${c.cupo}`}`}
                    className={cn(
                      // `b1-w1-r` (189-193): 34 de alto, radio 10, `0 6` con −4 a los lados; al pasar el ratón, el fondo marfil.
                      '-mx-1 flex min-h-[34px] w-[calc(100%+8px)] flex-wrap items-center justify-between gap-x-1.5 rounded-[10px] px-1.5 transition-[transform,background-color] duration-200 ease-ui hover:bg-background active:scale-[.98]',
                      '@max-[53.75rem]:flex-col @max-[53.75rem]:items-start',
                      c.status === 'cancelada' && '[&_b]:line-through [&_b]:opacity-50',
                    )}
                  >
                    <b className="whitespace-nowrap font-heading text-[17px] font-normal">{timeLabel(c.time)}</b>
                    {c.status === 'cancelada' ? (
                      <em className="text-[12px] not-italic text-muted-foreground">Cancelada</em>
                    ) : (
                      <FiguraLugares lugares={lugaresDeSemana(c)} forma="circulos" tamano="chica" pasada={c.terminada} etiqueta={`Lugares de las ${timeLabel(c.time)}`} />
                    )}
                  </Link>
                ))}
              </div>
            ))}
            {suyos.map((h) => (
              // El hueco (`b1-w1-r.ab`, 221-222): línea punteada 1.5 `--ln2` (= `--edge`), letra apagada.
              <button key={h} type="button" aria-label={`Agregar una clase a las ${timeLabel(h)}`} onClick={() => abrir({ tipo: 'agregar', dia: d.fecha, hora: h })} className="-mx-1 flex min-h-[34px] w-[calc(100%+8px)] items-center justify-between rounded-[10px] border-[1.5px] border-dashed border-edge px-1.5 text-muted-foreground transition-[transform,background-color] duration-200 ease-ui hover:bg-background active:scale-[.98]">
                <b className="font-heading text-[17px] font-normal">{timeLabel(h)}</b> <Plus aria-hidden className="size-4" />
              </button>
            ))}
          </div>
        );
      })}
      {/* El pie (`b1-w1-p`, 195-196): línea arriba, `10 2 0`, alto mín. 38, el número en 22; sin abrir, en columna con el reloj (239-241). */}
      <footer className={cn('mt-auto flex min-h-[38px] items-baseline gap-1.5 border-t border-hair px-0.5 pt-2.5 text-[13px] text-muted-foreground', sinAbrir && d.abreEl && 'flex-col items-start gap-1')}>
        {pie ? (
          <>
            <b className="font-heading text-[22px] font-normal leading-none text-ink">{pie.n}</b> <span>{pie.texto}</span>
          </>
        ) : d.pasado ? (
          <span>Ya pasó</span>
        ) : sinAbrir && d.abreEl ? (
          <>
            <span className="flex items-center gap-[5px] whitespace-nowrap"><Clock aria-hidden className="size-4 shrink-0" />Se abre el {elDia(d.abreEl)}</span>
            {/* «Abrir ya» solo en los días ya armados (N1): los de después, el servidor los rechaza. */}
            {permisos.has('clases.abrir') && sePuedeAbrirYa(d, ventana) && (
              <button type="button" onClick={() => abrir({ tipo: 'abrir-ya', dia: d.fecha })} className="min-h-8 text-[13px] font-medium text-ink underline-offset-4 transition-transform duration-150 ease-ui hover:underline active:scale-[.98]">Abrir ya</button>
            )}
          </>
        ) : enPie.length === 0 ? null : libres === 0 ? (
          <span>Todo lleno</span>
        ) : (
          <>
            <b className="font-heading text-[22px] font-normal leading-none text-ink">{libres}</b> <span>{libres === 1 ? 'lugar libre' : 'lugares libres'}</span>
          </>
        )}
      </footer>
    </article>
  );
}
```

(El aro con cruz de quien faltó (`p6-linea.css:59-63`) lo pinta `FiguraLugares` con el estado `falto` que da `lugaresDeSemana`, y la leyenda es `LeyendaLugares` de A3 (con «Lugar sin reservar», cambio a A3 aprobado el 2026-12-08); si A3 no los trae así, se para y se avisa a quien hizo A3: no se pintan aparte aquí.)

- [ ] **Paso 5: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-semana.spec.ts tests/e2e/clases-semana-abrir.spec.ts tests/e2e/clases-direcciones.spec.ts` → PASAN. Después `P test:e2e tests/e2e/clases-dia.spec.ts` (el «Sin abrir» de B3 sigue: el «Deshacer» volvió a cerrar la semana).

- [ ] **Paso 6: tsc y lint.** `P exec tsc --noEmit -p .` · `P lint` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/vista-semana.tsx src/lib/panel/clases/semana.ts` → solo `import type`.

- [ ] **Paso 7: Las capturas.** `tests/e2e/capturas-clases-semana.spec.ts`, con la cabecera de B3 (paso 7) y, porque en `telefono` `anchosDe` da `[390]` y esas capturas enseñarían el día, solo en computadora:

```ts
const mas = (f: string, k: number) => new Date(Date.parse(`${f}T12:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const lunesDe = (f: string) => mas(f, -((new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7));

test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'La semana es de computadora.'));

test.describe('la semana · Gerencia', () => {
  test.use({ storageState: DUENA });
  test('estados', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ semana: d.lunes }), 'semana-esta');
    await foto(page, info, enClases({ semana: mas(d.lunes, 7) }), 'semana-sigue');
    await foto(page, info, enClases({ semana: lunesDe(d.sinAbrir.dia) }), 'semana-sin-abrir');
    await foto(page, info, enClases({ semana: mas(d.lunes, -7) }), 'semana-pasada');
    await foto(page, info, enClases({ semana: mas(d.lunes, -14) }), 'semana-hace-dos');
    await foto(page, info, `${enClases({ semana: d.lunes })}&fallar=semana`, 'semana-error');
  });
});
test.describe('la semana · coach', () => {
  test.use({ storageState: COACH_CLASES });
  test('la suya', async ({ page }, info) => {
    const d = datosClases();
    await foto(page, info, enClases({ semana: d.lunes }), 'semana-coach');
    await foto(page, info, enClases({ semana: mas(d.lunes, -7) }), 'semana-coach-pasada');
  });
});
```

- [ ] **Paso 8: La comprobación visual y la red** (con el procedimiento de la madre, «Cómo se cierra cada tarea de pantalla», «En cada tarea de pantalla», pasos 1 a 6; la red, con la regla de `RUTA-EJECUCION-2.md`, «La red y las pruebas largas, sin vueltas de más», que manda). 1024 (menú abierto), 1280 y 1440 junto a `sem-pc` (p4) y `sem6`. Después de traer la tarea a `r-panel-clases`, **en fila** con las demás de la tanda (no en `r-pc-N`): `docker ps` y `P red panel`, diciendo qué capturas cambian y por qué; `red alumna`, no (B6 no toca nada que use la alumna; `playwright.config.ts` solo suma un proyecto). Los valores, del CSS (manda el CSS):

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Foto de la semana | alto mín. 132, `18 32`, título 32 en Young Serif (`font-heading`) | `libre-d.css:71-80`, `423`, `600-603` |
| Flechas | abajo 16, derecha 18, 40 de lado, sin sombra | `p1-linea.css:232-234` |
| Renglón de la pista, la leyenda y lo de la derecha | `b1-wr`: entre piezas `10 16`; la leyenda va dentro, entre la pista y «Volver a esta semana», con margen `0 auto 0 8px` | `p1-linea.css:230`; `p6-linea.js:185-186`; `p6-linea.css:64` |
| «Volver a esta semana» | alto mín. 40, 14/500 (`c-tx`), ícono tierra | `p6-linea.css:71-72` |
| Leyenda (`LeyendaLugares`) | 13 apagado, `6 18` entre piezas, 7 entre círculo y texto; círculos de 13: llegó carbón; faltó aro tierra 1.5 con cruz (`::before`/`::after`, 1.5×7); sin reservar, aro `1.2px var(--ln2)` | `p6-linea.css:64-69` |
| Faltó, en la clase | aro tierra 1.5 con cruz, 13, 4 entre círculos | `p6-linea.css:59-63` |
| Rejilla | 6 columnas (7 con domingo), 10 entre ellas | `p1-linea.css:175` |
| Día | `16 12 14`, radio 24, **14 entre piezas**; hoy arena y sin sombra; lo pasado al .55 | `p1-linea.css:176-178` |
| Fecha del día | `space-between`, `0 2`; `em` 12/600/`.14em` apagado (hoy «HOY» en tierra); número 36/400, alto de línea .9 | `p1-linea.css:179-182`; `p1-linea.js:222` |
| Turno | alto mín. 156, 2 entre piezas; vacío al centro, 13/1.4 apagado («Sin clases / en la mañana»; a la coach «No das clase» o, en las pasadas, «No diste clase») | `p1-linea.css:183`, `194`; `p1-linea.js:198`; `p6-linea.js:169` |
| Coach del grupo | foto 32×42 (arco: `999 999 8 8`), 8 entre foto y texto, 6 abajo (la siguiente, 8 arriba); `em` 11/600/`.12em` en mayúsculas apagado («Mañana»/«Tarde», solo en la primera); nombre 15/500 cortado con «…»; a la coach, «Tus clases» con su foto | `p1-linea.css:184-187`, `216`; `libre-d.css:13`; `p1-linea.js:211` |
| Clase | alto mín. 34, radio 10, `0 6` con −4 a los lados; hora Young Serif 17/400; al pasar, marfil (`--fondo`); cancelada: hora tachada al .5 y `em` 12 apagado | `p1-linea.css:189-193` |
| Hueco | línea punteada 1.5 `--ln2` (= `--edge`), letra apagada | `p1-linea.css:221-222` |
| Pie | línea arriba, `10 2 0`, alto mín. 38, 6 entre piezas; número Young Serif 22/400 carbón; pasadas: el número y «llegaron · N faltaron» (`b6-wp`, 2 6) | `p1-linea.css:195-196`; `p6-linea.css:73-74` |
| Día sin abrir | línea 1.5 `--ln2`, sin relleno; su pie en columna, 4 entre piezas: reloj y «Se abre el …» (5 entre ellos), «Abrir ya» 13 carbón (solo si ya está armado) | `p1-linea.css:238-241` |

Renglones de apoyo (D-54): el resumen de la foto (uno), el pie de cada día (uno, el que toca: «N lugares libres», «Todo lleno», «Ya pasó», «Se abre el …» o «N llegaron · N faltaron») y, en las pasadas, la leyenda. **No va** «Las alumnas ven hasta … Lo demás se abre solo…» (`b1-wl`): cada día que aún no ven ya dice «Se abre el …» (duda 22). Efectos: los días llegan con `Entra` escalonado; mientras llega otra semana (`yendo`), los huesos; pasar el ratón pinta la clase; tocar hunde; las flechas crecen un poco al pasar; «Listo» con «Deshacer» es el de la 3d. A 1024 con el menú abierto: sin foto de la coach y con la hora arriba de sus círculos (spec 6.2); nada cortado. En el commit, lo que no coincide: el hueco con «+» sin texto (el dibujo dice «Abrir», que D-55 quita) y, si `semanaAbrir.comparte`, que la prueba de abrir la semana corre en su proyecto.

- [ ] **Paso 9: Commit.** `git add src/lib/panel/clases/semana.ts tests/clases-semana.test.ts src/app/panel/clases/vista-semana.tsx tests/e2e/clases-semana.spec.ts tests/e2e/clases-semana-abrir.spec.ts tests/e2e/capturas-clases-semana.spec.ts playwright.config.ts` · `git commit -m "Clases en computadora: la semana con su foto, los huecos, «Abrir ya» y «Abrir ya toda la semana» con Deshacer, y las semanas pasadas con quién llegó y quién faltó"`.

- [ ] **Paso 10: Cierre de la tanda B-2** (lo hace la sesión en `r-panel-clases`, con B3, B5 y B6 ya traídas y cada una con su comprobación visual y su `P red panel`): `docker ps` (si otra sesión corre su red o su navegador, esperar o `RED_FILAS=1`) y el **navegador completo**, `$env:E2E_PORT='3112'; P test:e2e` (regla de `RUTA-EJECUCION-2.md`, «La red y las pruebas largas, sin vueltas de más»: el navegador completo al cerrar cada tanda), más `P test`, `P exec tsc --noEmit -p .` y `P lint`. Lo que falle se arregla en la tarea que lo rompió antes de abrir la tanda B-3.

---

### Tarea B7: Agregar una clase

Spec: 3 (tabla de renglones: «Es solo esta vez; el horario fijo va en Ajustes.», el de las tachadas y «Una clase extra, a la hora que elijas» solo en computadora; el error va solo), 6.2 «Agregar una clase» (renglones 376-389) y 11 («Agregar una clase»). Dibujo: bloque 6, `abrir6-cel` y `abrir6-pc` (`abre6`, `p6-linea.js:98-120`; `elec6`, `:89-97`). De la 3d: `Sheet` (por `HojaD33`), `Button` con `loading` (4.4), `moverEn` (4.2), `CURVA_UI` (3.1). De la parte A: `HojaD33`, `CuerpoHojaD33`, `BotonesHoja` con `enFila`, `Pie`, `avisarListo` con `deshacer`, `Forma`, `BoletoClase`, `useLectura` (A1, A2). De la 2b (`7a19ac2`): `cuadroAbrirAction(dia)` (`src/app/panel/clases/actions.ts:85`) → `CuadroAbrir`/`HoraParaAbrir` (`src/lib/equipo/cuadro-abrir.ts:24-53`), `abrirClaseAction` (`actions.ts:122`) → `{ classId }`, `deshacerClaseExtraAction` (`:126`), `alguienAbrio` con el campo `time` (`src/lib/booking/clase-extra.ts:71`, `:141` y `:162`), `yaNoSeReserva` (`:37`), «Esa hora ya pasó.» (`:98`), «{Coach} ya da otra clase a esa hora.» (`:132`), `turnoDe` (`src/lib/booking/turno.ts`). Depende de: B2 y B3 (las entradas del día); B6 abre la hoja desde un hueco con `hora`.

**Files:**
- Create: `src/lib/panel/clases/textos.ts` (puro: el texto de un error, «sin respuesta» y los avisos; **lo usan B8, B10, B11 y B12**)
- Create: `src/lib/panel/clases/agregar.ts` (puro)
- Create: `src/app/panel/clases/elegir.tsx` (`useRejilla`, `useBrinco`, `PastillaHora`, `FotoCoach`, `TarjetaCoach`, `Etiqueta`, `columnas`; **lo usan B8 y B11**)
- Modify: `src/components/panel/no-se-leyo.tsx` (parte A: `NoSeLeyo` suma `salir?` y `alSalir?`; la usan también B11 y B12)
- Modify: `src/app/panel/clases/hoja-agregar.tsx` (llena la vacía de B2)
- Test: `tests/clases-textos.test.ts`, `tests/clases-agregar.test.ts`, `tests/e2e/clases-agregar.spec.ts`, `tests/e2e/capturas-clases-agregar.spec.ts`

**En la tanda B-3** (B4, B7 y B8 a la vez): los pasos 1 a 3 de esta tarea (`textos.ts` y su prueba) se unen a `reservas-panel-clases` **antes** de que empiece B8, que los importa; y el paso 10 (`elegir.tsx`: B8 importa `Etiqueta` y `useBrinco`) se hace **justo después del paso 3** (no depende de `agregar.ts` ni de la hoja), con su propio commit (`P exec tsc --noEmit -p .` · `P lint` · `git add src/app/panel/clases/elegir.tsx src/components/panel/no-se-leyo.tsx` · `git commit -m "Clases: las piezas para elegir horas y coaches"`), y se une **antes de que B8 llegue a su paso 7**. El resto de B7 sigue a la vez que B8.

- [ ] **Paso 1: La prueba que falla de los textos comunes.** `tests/clases-textos.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import { cuandoEsElDia, intentar, sinDetalle, textoDeFallo, yLesAvisamos } from '@/lib/panel/clases/textos';

describe('lo que comparten las hojas de Clases', () => {
  it('el error: el del servidor si dice qué pasó; si no, la frase de la hoja', () => {
    expect(textoDeFallo({ message: 'A esa hora ya hay otra clase.' }, 'No se pudo mover. Vuelve a intentar.')).toBe('A esa hora ya hay otra clase.');
    for (const m of [GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR, '']) expect(textoDeFallo({ message: m }, 'No se pudo.')).toBe('No se pudo.');
    expect(textoDeFallo(null, 'No se pudo.')).toBe('No se pudo.');
    expect([GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR].every(sinDetalle)).toBe(true);
    expect(sinDetalle('Este día ya pasó.')).toBe(false);
  });

  it('sin respuesta (sin internet, o la acción tronó) es null', async () => {
    await expect(intentar(async () => 3)).resolves.toBe(3);
    await expect(intentar(async () => Promise.reject(new TypeError('Failed to fetch')))).resolves.toBeNull();
  });

  it('a cuántas se les avisó y de qué día se habla', () => {
    expect(yLesAvisamos(0)).toBe('');
    expect(yLesAvisamos(1)).toBe(' y le avisamos a una alumna');
    expect(yLesAvisamos(4)).toBe(' y les avisamos a las 4 alumnas');
    expect(cuandoEsElDia('2026-12-09', '2026-12-09')).toBe('Hoy');
    expect(cuandoEsElDia('2026-12-10', '2026-12-09')).toBe('El jueves 10');
  });
});
```

- [ ] **Paso 2: Correr.** `P test tests/clases-textos.test.ts` → FALLA: `Failed to resolve import "@/lib/panel/clases/textos"`.

- [ ] **Paso 3: El código y commit.** `src/lib/panel/clases/textos.ts` (puro: `@/lib/messages` no importa nada; `./dia` es de B2):

```ts
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import { elDia } from './dia';

/** Lo que no dice qué pasó (falla del servidor o de la red): la hoja pone su frase («No se pudo …»). */
const SIN_DETALLE: ReadonlySet<string> = new Set(['', GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR]);

/** El mensaje no dice qué pasó (falló el servidor o la red): volver a intentar puede servir («Intentar de nuevo»). */
export const sinDetalle = (m: string) => SIN_DETALLE.has(m);

/**
 * El texto del error de una hoja de Clases (spec 3, «el error va solo»): el del servidor cuando dice qué pasó y qué hacer
 * (`UserFacingError`: «A esa hora ya hay otra clase.»); si no, la frase de la hoja. `null`: no llegó respuesta.
 */
export function textoDeFallo(r: { message: string } | null, propio: string): string {
  return r && !SIN_DETALLE.has(r.message) ? r.message : propio;
}

/** Corre una acción del servidor; si no llega respuesta (sin internet, `fetch` lanza), `null`. */
export async function intentar<T>(accion: () => Promise<T>): Promise<T | null> {
  try {
    return await accion();
  } catch {
    return null;
  }
}

/** « y les avisamos a las 4 alumnas», para el «Listo» de lo que les llega a otras. */
export const yLesAvisamos = (n: number) => (n <= 0 ? '' : n === 1 ? ' y le avisamos a una alumna' : ` y les avisamos a las ${n} alumnas`);

/** «Hoy» o «El jueves 10», al empezar una frase. */
export const cuandoEsElDia = (dia: string, hoy: string) => (dia === hoy ? 'Hoy' : `El ${elDia(dia)}`);
```

`P test tests/clases-textos.test.ts` → PASA (3). `P exec tsc --noEmit -p .` · `P lint`. `git add src/lib/panel/clases/textos.ts tests/clases-textos.test.ts` · `git commit -m "Clases: los textos que comparten las hojas (el error del servidor o el de la hoja, sin respuesta, a cuántas se les avisó)"`. **Se une a `reservas-panel-clases` ahora** (B8 lo usa).

- [ ] **Paso 4: La prueba que falla de lo puro de agregar.** `tests/clases-agregar.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { alguienAbrio, yaNoSeReserva } from '@/lib/booking/clase-extra';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import {
  coachDelTurno, conTachadas, deSiempreLibres, etiquetaHora, horaInicial, otraAbierta, otrasHoras, pieTachadas, queDa,
  tachaLaHora, textoDa, textoListoAgregar,
} from '@/lib/panel/clases/agregar';

const SIEMPRE = ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'];
const coach = (id: string, short: string) => ({ id, name: short, short, first: short, photo: null });
/** Un día como el de `agregar` en las pruebas de navegador: su clase de las 6:00 PM está cancelada (hueco de siempre). */
const cuadro = (ocupadas: string[], turnos: Pick<CuadroAbrir, 'manana' | 'tarde'> = { manana: 'gaby', tarde: 'andrea' }): CuadroAbrir => ({
  fecha: '2026-12-10',
  horas: HORAS_PARA_ABRIR.map((time) => ({ time, deSiempre: SIEMPRE.includes(time), libre: !ocupadas.includes(time) })),
  ...turnos,
  coaches: [coach('gaby', 'Gaby'), coach('andrea', 'Andrea'), coach('vero', 'Vero')],
  cupo: 5,
  loVen: false,
  durationMinutes: 50,
});
const conHueco = cuadro(['08:00', '09:00', '10:00', '19:00', '20:00']);
const lleno = cuadro(SIEMPRE);

describe('agregar una clase (spec 6.2, abrir6)', () => {
  it('primero las horas de siempre libres; «Otra hora» trae las demás, con las tachadas', () => {
    expect(deSiempreLibres(conHueco.horas).map((h) => h.time)).toEqual(['18:00']);
    const otras = otrasHoras(conHueco.horas);
    expect(otras).toHaveLength(15);
    expect(otras.find((h) => h.time === '08:00')).toMatchObject({ libre: false });
    expect(otras.find((h) => h.time === '07:00')).toMatchObject({ libre: true });
  });

  it('la hora con que abre: la del hueco si está libre; si no, la primera de siempre; si no, ninguna', () => {
    expect(horaInicial(conHueco.horas)).toBe('18:00');
    expect(horaInicial(conHueco.horas, '07:00')).toBe('07:00');
    expect(horaInicial(conHueco.horas, '19:00')).toBe('18:00');
    expect(horaInicial(lleno.horas)).toBeNull();
  });

  it('«Otra hora» viene abierta sin horas de siempre libres o con una hora que no es de siempre', () => {
    expect(otraAbierta(conHueco.horas, '18:00')).toBe(false);
    expect(otraAbierta(conHueco.horas, '07:00')).toBe(true);
    expect(otraAbierta(lleno.horas, null)).toBe(true);
  });

  it('la coach que viene elegida es la del turno de esa hora; si nadie lo da, la del otro; si no, la primera', () => {
    expect(coachDelTurno(conHueco, '18:00')).toBe('andrea');
    expect(coachDelTurno(conHueco, '08:00')).toBe('gaby');
    expect(coachDelTurno(conHueco, null)).toBe('gaby');
    expect(coachDelTurno(cuadro([], { manana: null, tarde: 'andrea' }), '08:00')).toBe('andrea');
    expect(coachDelTurno(cuadro([], { manana: null, tarde: null }), '08:00')).toBe('gaby');
  });

  it('qué da cada coach ese día (computadora: «Da la mañana»; celular: el sol y la luna)', () => {
    expect(queDa(conHueco, 'gaby')).toBe('manana');
    expect(queDa(conHueco, 'andrea')).toBe('tarde');
    expect(queDa(conHueco, 'vero')).toBeNull();
    expect(queDa({ manana: 'vero', tarde: 'vero' }, 'vero')).toBe('todo');
    expect([textoDa('manana'), textoDa('tarde'), textoDa('todo'), textoDa(null)]).toEqual(['Da la mañana', 'Da la tarde', 'Da todo el día', 'Libre']);
  });

  it('el renglón de las tachadas (tabla de la sección 3)', () => {
    expect(pieTachadas(conHueco.horas, false)).toBe('Las tachadas ya tienen clase.');
    expect(pieTachadas(conHueco.horas, true)).toBe('Las tachadas ya pasaron o ya tienen clase.');
    expect(pieTachadas(lleno.horas, false)).toBe('Las horas de siempre ya tienen clase este día. Las tachadas ya tienen clase.');
  });

  it('lo que oye el lector en cada hora', () => {
    expect(etiquetaHora({ time: '18:00', deSiempre: true, libre: true }, false)).toBe('6:00 PM');
    expect(etiquetaHora({ time: '08:00', deSiempre: true, libre: false }, false)).toBe('8:00 AM, ya hay clase');
    expect(etiquetaHora({ time: '07:00', deSiempre: false, libre: false }, true)).toBe('7:00 AM, ya pasó o ya hay clase');
  });

  it('si el servidor dice que esa hora ya no se puede, se tacha (también si choca la coach: hay un solo salón)', () => {
    expect(tachaLaHora({ message: alguienAbrio('18:00'), field: 'time' })).toBe(true);
    expect(tachaLaHora({ message: yaNoSeReserva({ cierraMinutos: 60 }) })).toBe(true);
    expect(tachaLaHora({ message: 'Esa hora ya pasó.' })).toBe(true);
    expect(tachaLaHora({ message: 'Andrea ya da otra clase a esa hora.' })).toBe(true);
    expect(tachaLaHora({ message: 'No encontramos a esa coach.' })).toBe(false);
    const t = conTachadas(conHueco.horas, new Set(['18:00']));
    expect(deSiempreLibres(t)).toEqual([]);
    expect(t.find((h) => h.time === '18:00')).toMatchObject({ libre: false, deSiempre: true });
  });

  it('el «Listo» (con «hoy» si es hoy)', () => {
    expect(textoListoAgregar({ dia: '2026-12-11', hoy: '2026-12-09', time: '20:00', coach: 'Cami' })).toBe('Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.');
    expect(textoListoAgregar({ dia: '2026-12-09', hoy: '2026-12-09', time: '13:00', coach: 'Cami' })).toBe('Listo. Ya hay clase hoy a la 1:00 PM con Cami.');
  });
});
```

- [ ] **Paso 5: Correr.** `P test tests/clases-agregar.test.ts` → FALLA: `Failed to resolve import "@/lib/panel/clases/agregar"`.

- [ ] **Paso 6: El código de lo puro.** Antes, que `@/lib/booking/huecos` y `@/lib/booking/turno` lleguen al navegador sin arrastrar la base: `git grep -n "^import" -- src/lib/booking/huecos.ts src/lib/settings/hours.ts src/lib/booking/turno.ts` → solo `timeOf` de `@/lib/settings/hours` y `studioInstant` de `./time` (los dos puros). Si sale otro, se copia lo que se usa aquí y se avisa. `src/lib/panel/clases/agregar.ts`:

```ts
import { laHora, timeLabel } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { CuadroAbrir, HoraParaAbrir } from '@/lib/equipo/cuadro-abrir';
import { elDia } from './dia';

/*
 * «Agregar una clase» (spec 6.2, D-50 y D-55; bloque 6, `abrir6`): a cualquier hora en punto de 6:00 AM a 9:00 PM. El
 * horario de siempre es una ayuda: sus horas libres salen primero, con «De siempre»; «Otra hora» abre las demás. Las
 * tachadas las dice el servidor (`cuadroAbrirAction`); la pantalla solo suma las que el servidor rechazó mientras tanto.
 */

export const UNA_EXTRA = 'Una clase extra, a la hora que elijas';
export const SOLO_ESTA_VEZ = 'Es solo esta vez; el horario fijo va en Ajustes.';
export const NO_SE_PUDO_AGREGAR = 'No se pudo agregar la clase. Vuelve a intentar.';

/** Las horas de siempre que siguen libres, en orden: salen primero y la primera viene elegida. */
export const deSiempreLibres = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => h.deSiempre && h.libre);

/** Lo que abre «Otra hora»: todas las demás, en orden, con las tachadas (una de siempre ya ocupada sale aquí, tachada). */
export const otrasHoras = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => !(h.deSiempre && h.libre));

/** Las horas con las que el servidor rechazó después de leer el cuadro (otra persona agregó una a esa hora). */
export const conTachadas = (horas: readonly HoraParaAbrir[], tomadas: ReadonlySet<string>): HoraParaAbrir[] =>
  horas.map((h) => (tomadas.has(h.time) ? { ...h, libre: false } : h));

/** La hora con que abre: la del hueco de la semana si está libre; si no, la primera de siempre libre; si no, ninguna. */
export function horaInicial(horas: readonly HoraParaAbrir[], pedida?: string): string | null {
  if (pedida && horas.some((h) => h.time === pedida && h.libre)) return pedida;
  return deSiempreLibres(horas)[0]?.time ?? null;
}

/** «Otra hora» viene abierta si no queda ninguna de siempre libre o si la hora elegida no es de siempre. */
export function otraAbierta(horas: readonly HoraParaAbrir[], hora: string | null): boolean {
  const sie = deSiempreLibres(horas);
  return sie.length === 0 || (hora !== null && !sie.some((h) => h.time === hora));
}

/** Quién viene elegida: la del turno de esa hora (se parte a las 14:00); si nadie lo da, la del otro; si no, la primera. */
export function coachDelTurno(c: Pick<CuadroAbrir, 'manana' | 'tarde' | 'coaches'>, hora: string | null): string | null {
  const manana = (hora ? turnoDe(hora) : 'manana') === 'manana';
  return (manana ? (c.manana ?? c.tarde) : (c.tarde ?? c.manana)) ?? c.coaches[0]?.id ?? null;
}

export type QueDa = 'manana' | 'tarde' | 'todo' | null;
/** Qué da esa coach ese día (el sol y la luna en celular). */
export function queDa(c: Pick<CuadroAbrir, 'manana' | 'tarde'>, coachId: string): QueDa {
  const m = c.manana === coachId;
  const t = c.tarde === coachId;
  return m && t ? 'todo' : m ? 'manana' : t ? 'tarde' : null;
}
const TEXTO_DA = { manana: 'Da la mañana', tarde: 'Da la tarde', todo: 'Da todo el día', libre: 'Libre' } as const;
/** «Da la mañana», «Da la tarde», «Da todo el día» o «Libre» (computadora y lector de pantalla). */
export const textoDa = (d: QueDa) => TEXTO_DA[d ?? 'libre'];

/** El renglón de las tachadas, con «Otra hora» abierta (spec 3, tabla); antes, si no queda hora de siempre libre. */
export function pieTachadas(horas: readonly HoraParaAbrir[], esHoy: boolean): string {
  const sin = deSiempreLibres(horas).length === 0 ? 'Las horas de siempre ya tienen clase este día. ' : '';
  return `${sin}${esHoy ? 'Las tachadas ya pasaron o ya tienen clase.' : 'Las tachadas ya tienen clase.'}`;
}

/** Lo que oye el lector en una hora: la hora y, si está tachada, por qué. */
export const etiquetaHora = (h: HoraParaAbrir, esHoy: boolean) =>
  h.libre ? timeLabel(h.time) : `${timeLabel(h.time)}, ${esHoy ? 'ya pasó o ya hay clase' : 'ya hay clase'}`;

/**
 * Si el servidor dice que la hora ya no se puede (otra clase a esa hora: campo `time`; ya no se reserva o ya pasó), la
 * pantalla la tacha y la suelta. Si choca la coach («ya da otra clase a esa hora»), también: hay un solo salón, así que
 * su otra clase ocupa esa hora con cualquier coach (`7a19ac2:src/lib/booking/clase-extra.ts:121` va antes que `:122`).
 */
export const tachaLaHora = (r: { message: string; field?: string }) =>
  r.field === 'time' || /^A esa hora ya no se puede reservar|^Esa hora ya pasó\.| ya da otra clase a esa hora\.$/.test(r.message);

/** «Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.» («hoy» si es hoy). */
export const textoListoAgregar = (p: { dia: string; hoy: string; time: string; coach: string }) =>
  `Listo. Ya hay clase ${p.dia === p.hoy ? 'hoy' : `el ${elDia(p.dia)}`} a ${laHora(p.time)} con ${p.coach}.`;
```

- [ ] **Paso 7: Correr.** `P test tests/clases-agregar.test.ts` → PASA (9).

- [ ] **Paso 8: La prueba de navegador que falla.** `tests/e2e/clases-agregar.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { CLASES_E2E, DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// «Agregar una clase» (plan de Hoy y Clases, B7). Solo Gerencia (`clases.abrir`); que Recepción y la coach no vean la
// entrada lo prueba el día (B3). Lo que guarda va solo en computadora y se deja como estaba («Deshacer»).
test.use({ storageState: DUENA });

const hoja = (page: Page) => page.getByRole('dialog', { name: 'Agregar una clase' });

async function abrirDesdeElDia(page: Page, dia: string) {
  await visit(page, enClases({ dia }));
  await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
  await expect(hoja(page)).toBeVisible();
  // Ya llegó el cuadro: la forma de cargando (role=status) se fue.
  await expect(hoja(page).getByRole('status')).toHaveCount(0);
  return hoja(page);
}

test('abre con la hora de siempre libre y la coach del turno; el texto justo en cada ancho', async ({ page }, info) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await expect(h.getByRole('radio', { name: 'Andrea, da la tarde' })).toBeChecked();
  await expect(h.locator('[data-boleto]')).toContainText(d.agregar.etiqueta);
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toBeVisible();
  if (info.project.name === 'computadora') {
    await expect(h.getByText('Una clase extra, a la hora que elijas')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Agregar la clase con Andrea' })).toBeEnabled();
  } else {
    await expect(h.getByText('Una clase extra, a la hora que elijas')).toBeHidden();
    await expect(h.getByRole('button', { name: 'Agregar clase', exact: true })).toBeEnabled();
    await expect(h.getByRole('heading', { name: 'Quién la da · Andrea' })).toBeVisible();
  }
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'Mejor no' }).click();
  await expect(h).toBeHidden();
});

test('«Otra hora»: las demás, las tachadas y su renglón; la coach sigue al turno', async ({ page }) => {
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('button', { name: 'Otra hora' }).click();
  await expect(h.getByRole('button', { name: 'Otra hora' })).toHaveAttribute('aria-expanded', 'true');
  await expect(h.getByRole('radio', { name: '8:00 AM, ya hay clase' })).toBeDisabled();
  await expect(h.getByText('Las tachadas ya tienen clase.')).toBeVisible();
  await h.getByRole('radio', { name: '7:00 AM', exact: true }).click();
  await expect(h.getByRole('radio', { name: '7:00 AM', exact: true })).toBeChecked();
  await expect(h.getByRole('radio', { name: /, da la mañana$/ })).toBeChecked();
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('un día sin horas de siempre libres: las demás ya abiertas y «Elige la hora» apagado', async ({ page }) => {
  const h = await abrirDesdeElDia(page, datosClases().sinAbrir.dia);
  await expect(h.getByRole('button', { name: 'Otra hora' })).toHaveCount(0);
  await expect(h.getByText('Las horas de siempre ya tienen clase este día. Las tachadas ya tienen clase.')).toBeVisible();
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  await expect(h.locator('[data-boleto]')).toContainText('Elige la hora');
  await h.getByRole('button', { name: 'Mejor no' }).click();
});

test('agregarla y deshacerla', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  await expect(h).toBeHidden();
  await expect(page.getByText(`Listo. Ya hay clase el ${d.agregar.nombre} a las ${d.agregar.etiqueta} con Andrea.`)).toBeVisible();
  // «Deshacer» dura 7 s: primero se deshace y luego se mira que la hora volvió a quedar libre.
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
  const otra = await abrirDesdeElDia(page, d.agregar.dia);
  await expect(otra.getByRole('radio', { name: `${d.agregar.etiqueta}, de siempre` })).toBeChecked();
  await otra.getByRole('button', { name: 'Mejor no' }).click();
});

test('mientras está agregada, su hora sale tachada', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  await (await abrirDesdeElDia(page, d.agregar.dia)).getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  const deshacer = page.getByRole('button', { name: 'Deshacer' });
  await expect(deshacer).toBeVisible();
  // El aviso sigue 7 s: sin volver a cargar la página (se perdería), se abre otra vez y se deshace en cuanto se vio la
  // hora tachada (el día ya no tiene horas de siempre libres). La hoja nace de nuevo en cada apertura (`key={vez}` de B2)
  // y lee el cuadro otra vez: no debe salir un momento la hora libre y elegida de la vez anterior.
  await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
  const h = hoja(page);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, ya hay clase` })).toBeDisabled();
  // Con la lectura vieja, la hora tachada seguiría elegida y «Agregar la clase con Andrea» encendido.
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  await h.getByRole('button', { name: 'Mejor no' }).click();
  await deshacer.click();
  await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
});

test('si alguien la agrega mientras tanto: el error va solo y esa hora queda tachada', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirDesdeElDia(page, d.agregar.dia);
  // Otra persona (la misma cuenta en otra pestaña) agrega una clase a esa hora primero, con OTRA coach: si fuera Andrea
  // también, el servidor revisa antes la coach (`clase-extra.ts:121`) y la primera pestaña recibiría «Andrea ya da otra
  // clase a esa hora.», no el error del salón. Yuridia (`CLASES_E2E.coachNueva`): sin cuenta, no le llega ningún aviso.
  const otra = await context.newPage();
  const h2 = await abrirDesdeElDia(otra, d.agregar.dia);
  await h2.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) }).click();
  await h2.getByRole('button', { name: `Agregar la clase con ${CLASES_E2E.coachNueva}` }).click();
  await expect(otra.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await h.getByRole('button', { name: 'Agregar la clase con Andrea' }).click();
  await expect(h.getByRole('alert')).toHaveText(`Alguien acaba de agregar una clase a las ${d.agregar.etiqueta}. Elige otra hora.`);
  await expect(h.getByText('Es solo esta vez; el horario fijo va en Ajustes.')).toHaveCount(0);
  await expect(h.getByRole('radio', { name: `${d.agregar.etiqueta}, ya hay clase` })).toBeDisabled();
  await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  // Se deja como estaba: la otra pestaña deshace la suya (7 s de margen).
  await otra.getByRole('button', { name: 'Deshacer' }).click();
  await expect(otra.getByText('Listo, quedó como estaba.')).toBeVisible();
  await otra.close();
});
```

- [ ] **Paso 9: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-agregar.spec.ts` → FALLA: `expect(locator).toBeVisible()` del diálogo «Agregar una clase» (la hoja vacía de B2 devuelve `null`).

- [ ] **Paso 10: Las piezas para elegir** (se hace justo después del paso 3 y se une antes de que B8 llegue a su paso 7, con su propio commit: ver «En la tanda B-3», arriba). `src/app/panel/clases/elegir.tsx`:

```tsx
'use client';

/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { motion, useReducedMotion } from 'motion/react';
import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { moverEn } from '@/components/kit/pista';
import type { CoachView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';

/*
 * Lo que comparten las hojas de Clases que eligen entre muchas opciones (bloque 6, `abrir6`; bloque 1, `mover`): las
 * horas en pastillas, las coaches con su foto y el título chico de cada parte. Son más de cinco
 * opciones: no van en la pista (spec 3, «No parte en dos renglones»), van en rejilla. Lo usan B7, B8 y B11.
 */

export type TeclasDeRejilla = { ref: (el: HTMLButtonElement | null) => void; tabIndex: number; onKeyDown: (e: KeyboardEvent) => void };

/** Un solo lugar para Tab (la elegida o la primera que se puede) y las flechas pasan a la siguiente que se puede, eligiéndola (como la pista, 4.2). */
export function useRejilla<T extends string>(opciones: readonly { value: T; libre: boolean }[], elegida: T | null, elegir: (v: T) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const libres = opciones.flatMap((o, i) => (o.libre ? [i] : []));
  const actual = opciones.findIndex((o) => o.libre && o.value === elegida);
  const parada = actual >= 0 ? actual : (libres[0] ?? -1);
  return (i: number): TeclasDeRejilla => ({
    ref: (el) => {
      refs.current[i] = el;
    },
    tabIndex: i === parada ? 0 : -1,
    onKeyDown: (e) => {
      const j = libres.indexOf(i);
      const a = j < 0 ? null : moverEn(e.key, j, libres.length - 1);
      if (a === null) return;
      e.preventDefault();
      const k = libres[a];
      refs.current[k]?.focus();
      elegir(opciones[k].value);
    },
  });
}

/** Columnas iguales, hasta cinco por renglón (b1-coa y b1-co5, p1-linea.css:112 y 227). */
export const columnas = (n: number): CSSProperties => ({ gridTemplateColumns: `repeat(${Math.min(Math.max(n, 1), 5)}, minmax(0, 1fr))` });

/** La elegida da un brinquito (b5x-pop, p5-v2.css:226); con menos movimiento, nada. Lo usa también B8. */
export function useBrinco(on: boolean) {
  const quieta = useReducedMotion();
  return quieta ? {} : { initial: false as const, animate: on ? { scale: [0.94, 1] } : { scale: 1 }, transition: { duration: 0.22, ease: CURVA_UI } };
}

const PASTILLA =
  'flex flex-col items-center justify-center gap-[3px] bg-surface text-center shadow-card outline-none transition-[box-shadow,background-color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:not-disabled:scale-[.97] disabled:cursor-default disabled:bg-transparent disabled:shadow-[inset_0_0_0_1px_var(--line)] lg:not-disabled:aria-[checked=false]:hover:bg-arena';

/** Una hora (b2-pk y b6-h, p2-linea.css:198-205; p6-linea.css:41-52): grande con «De siempre», o chica en «las demás». */
export function PastillaHora({ time, libre, on, deSiempre = false, chica = false, etiqueta, alElegir, teclas }: { time: string; libre: boolean; on: boolean; deSiempre?: boolean; chica?: boolean; etiqueta: string; alElegir: () => void; teclas: TeclasDeRejilla }) {
  const brinco = useBrinco(on);
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={etiqueta}
      disabled={!libre}
      onClick={alElegir}
      {...teclas}
      {...brinco}
      className={cn(PASTILLA, chica ? 'min-h-12 rounded-[1rem] px-1 py-1.5' : 'min-h-16 rounded-[1.25rem] px-1 py-2', on && 'ring-[1.5px] ring-ink ring-inset')}
    >
      <b className={cn('font-heading font-normal', chica ? 'text-[0.875rem]' : 'text-[1.0625rem]', !libre && 'line-through decoration-1 opacity-45')}>{timeLabel(time)}</b>
      {deSiempre ? <em className="text-[0.75rem] leading-none text-muted-ink not-italic">De siempre</em> : null}
    </motion.button>
  );
}

/** La foto de una coach en su tarjeta (`.d-ft.gr` de 52×68, p1-linea.css:116; libre-d.css:11-16), o su inicial sobre arena. */
export function FotoCoach({ coach }: { coach: CoachView }) {
  const cls = 'grid h-[4.25rem] w-[3.25rem] shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]';
  if (coach.photo) return <img src={coach.photo} alt="" loading="lazy" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className="font-heading text-[1.5rem] font-normal">{coach.first.charAt(0).toUpperCase()}</b>
    </span>
  );
}

/** Una coach para elegir (b1-co, p1-linea.css:113-118; en celular b6-co, p6-linea.css:23-25): su foto y lo que va abajo. */
export function TarjetaCoach({ coach, on, etiqueta, alElegir, teclas, children }: { coach: CoachView; on: boolean; etiqueta: string; alElegir: () => void; teclas: TeclasDeRejilla; children: ReactNode }) {
  const brinco = useBrinco(on);
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={etiqueta}
      onClick={alElegir}
      {...teclas}
      {...brinco}
      className={cn(
        'flex min-w-0 flex-col items-center gap-1.5 rounded-[1.25rem] bg-surface px-0.5 pt-2.5 pb-3 text-center shadow-card outline-none transition-[box-shadow,background-color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.97] lg:gap-1 lg:px-1 lg:py-3 lg:aria-[checked=false]:hover:bg-arena',
        on && 'ring-[1.5px] ring-ink ring-inset',
      )}
    >
      <FotoCoach coach={coach} />
      {children}
    </motion.button>
  );
}

/** El título chico de cada parte de la hoja (d-et, libre-d.css:4; al centro y −8 abajo, p1-linea.css:18). */
export function Etiqueta({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h3 id={id} className="-mb-2 text-center text-[0.75rem] leading-[1.5] font-semibold tracking-[.2em] text-muted-ink uppercase">
      {children}
    </h3>
  );
}
```

**«No se pudo leer», la de siempre.** `NoSeLeyo({ mensaje, alReintentar })` ya existe en `src/components/panel/no-se-leyo.tsx` (parte A). Aquí no se hace otra: se le suman dos props opcionales, para cuando la hoja entera no se pudo leer. Sin ellas, queda igual (A4, A7 y A8 no cambian):

```tsx
/**
 * Con `salir` y `alSalir`, es todo el cuerpo de la hoja (`CuerpoHojaD33`, spec 3): el error solo, «Intentar de nuevo» y
 * salir. «Intentar de nuevo» solo si falló el servidor o la red (`sinDetalle`); si el servidor dijo qué pasa («Este día ya
 * pasó.», «Ese día aún no tiene clases…»), reintentar daría lo mismo: solo el botón de salir.
 */
export function NoSeLeyo({ mensaje, alReintentar, salir, alSalir }: { mensaje: string; alReintentar: () => void; salir?: string; alSalir?: () => void }) {
  if (salir && alSalir) {
    return (
      <CuerpoHojaD33
        error={mensaje}
        botones={
          sinDetalle(mensaje) ? (
            <BotonesHoja
              principal={<Button onClick={alReintentar}>Intentar de nuevo</Button>}
              secundario={
                <Button variant="outline" onClick={alSalir}>
                  {salir}
                </Button>
              }
            />
          ) : (
            <BotonesHoja principal={<Button onClick={alSalir}>{salir}</Button>} />
          )
        }
      />
    );
  }
  // … el `return` de hoy, sin cambios.
}
```

(Este bloque de comentario se suma al que ya tiene. Suma los imports `BotonesHoja, CuerpoHojaD33` de `@/components/panel/hoja-d33` y `sinDetalle` de `@/lib/panel/clases/textos`; `hoja-d33.tsx` no importa `no-se-leyo.tsx`: no hay ciclo.) `P test tests/hoja-alumna-clase.test.tsx tests/hoja-reservar.test.tsx tests/buscar-alumna.test.tsx` → PASAN igual.

- [ ] **Paso 11: La hoja.** `src/app/panel/clases/hoja-agregar.tsx` (reemplaza la vacía de B2; conserva el nombre `HojaAgregar` y sus props):

```tsx
'use client';

import { CalendarDays, ChevronDown, Moon, Plus, Sun } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState, useTransition } from 'react';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { CURVA_UI } from '@/lib/curva';
import {
  NO_SE_PUDO_AGREGAR, SOLO_ESTA_VEZ, UNA_EXTRA, coachDelTurno, conTachadas, deSiempreLibres, etiquetaHora, horaInicial,
  otraAbierta, otrasHoras, pieTachadas, queDa, tachaLaHora, textoDa, textoListoAgregar,
} from '@/lib/panel/clases/agregar';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { intentar, textoDeFallo } from '@/lib/panel/clases/textos';
import { cn } from '@/lib/utils';
import { abrirClaseAction, cuadroAbrirAction, deshacerClaseExtraAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { Etiqueta, PastillaHora, TarjetaCoach, columnas, useRejilla } from './elegir';

/**
 * «Agregar una clase» (bloque 6, `abrir6`; spec 6.2, D-50 y D-55): a cualquier hora en punto de 6:00 AM a 9:00 PM. Primero
 * las horas de siempre libres («De siempre», la primera ya elegida); «Otra hora» abre las demás, con las tachadas. La
 * coach del turno viene elegida. Desde un hueco de la semana llega con su `hora`. Pide `clases.abrir` (la entrada solo
 * sale con él y el servidor lo vuelve a revisar). «Listo» con «Deshacer» mientras nadie la haya reservado (sección 11).
 */
export function HojaAgregar({ hoja, open, onOpenChange }: PropsDeHoja<'agregar'>) {
  const { ventana } = useContextoDeClases();
  const [intento, setIntento] = useState(0);
  // Sin `open` en la clave: el proveedor (B2, `hojas.tsx`) le pone `key={vez}`, así que cada apertura nace de nuevo y lee
  // otra vez (tras agregar, la hora sale tachada sin recargar); al cerrar, la hoja baja con lo que tenía, sin el cargando.
  const lectura = useLectura(`${hoja.dia}|${hoja.hora ?? ''}|${intento}`, () => cuadroAbrirAction(hoja.dia));
  const cerrar = () => onOpenChange(false);
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<Plus />}
      titulo="Agregar una clase"
      bajoTitulo={UNA_EXTRA}
      bajoTituloSoloPc
      // 540 en computadora (b1-anc, p1-linea.css:228): caben las cinco coaches.
      className="lg:w-[min(33.75rem,calc(100vw-2.5rem))]"
      botones={null}
    >
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={4} alto={64} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir="Mejor no" alSalir={cerrar} />
      ) : (
        <Cuadro cuadro={lectura.datos} pedida={hoja.hora} hoy={ventana.hoy} cerrar={cerrar} />
      )}
    </HojaD33>
  );
}

function Cuadro({ cuadro, pedida, hoy, cerrar }: { cuadro: CuadroAbrir; pedida?: string; hoy: string; cerrar: () => void }) {
  const quieta = useReducedMotion();
  const esHoy = cuadro.fecha === hoy;
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [hora, setHora] = useState<string | null>(() => horaInicial(cuadro.horas, pedida));
  const [otra, setOtra] = useState(() => otraAbierta(cuadro.horas, horaInicial(cuadro.horas, pedida)));
  const [elegida, setElegida] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const horas = conTachadas(cuadro.horas, tomadas);
  const sie = deSiempreLibres(horas);
  const otras = otrasHoras(horas);
  const verOtras = otra || sie.length === 0;
  // La coach sigue al turno de la hora hasta que la persona elige una.
  const coachId = elegida ?? coachDelTurno(cuadro, hora);
  const coach = cuadro.coaches.find((c) => c.id === coachId) ?? null;
  const elegirHora = (t: string) => {
    setHora(t);
    setError(null);
  };
  const elegirCoach = (id: string) => {
    setElegida(id);
    setError(null);
  };
  const teclasSie = useRejilla(sie.map((h) => ({ value: h.time, libre: true })), hora, elegirHora);
  const teclasOtras = useRejilla(otras.map((h) => ({ value: h.time, libre: h.libre })), hora, elegirHora);
  const teclasCoach = useRejilla(cuadro.coaches.map((c) => ({ value: c.id, libre: true })), coachId, elegirCoach);

  const agregar = () => {
    if (!hora || !coach) return;
    const time = hora;
    empezar(async () => {
      const r = await intentar(() => abrirClaseAction({ date: cuadro.fecha, time, coachId: coach.id }));
      if (r?.ok) {
        const { classId } = r.data;
        avisarListo(textoListoAgregar({ dia: cuadro.fecha, hoy, time, coach: coach.short }), () => deshacerClaseExtraAction({ classId }));
        cerrar();
        return;
      }
      // «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.»: esa hora queda tachada y se suelta.
      if (r && tachaLaHora(r)) {
        setTomadas((s) => new Set(s).add(time));
        setHora(null);
      }
      setError(textoDeFallo(r, NO_SE_PUDO_AGREGAR));
    });
  };

  const apoyo = [
    verOtras ? (
      <Pie key="tachadas" icono={<CalendarDays />}>
        {pieTachadas(horas, esHoy)}
      </Pie>
    ) : null,
    <Pie key="solo" icono={<CalendarDays />}>
      {SOLO_ESTA_VEZ}
    </Pie>,
  ].filter(Boolean);

  const principal =
    !hora || !coach ? (
      <Button disabled>{hora ? 'Elige quién la da' : 'Elige la hora'}</Button>
    ) : (
      <Button onClick={agregar} loading={guardando}>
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

  return (
    <CuerpoHojaD33
      boleto={<BoletoClase dia={diaDeLaClase(cuadro.fecha, hoy)} hora={hora} coach={coach} />}
      apoyo={apoyo}
      error={error}
      botones={
        <BotonesHoja
          enFila
          principal={principal}
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              Mejor no
            </Button>
          }
        />
      }
    >
      <Etiqueta>A qué hora</Etiqueta>
      {sie.length > 0 ? (
        <div role="group" aria-label="Las horas de siempre que están libres" className="grid grid-cols-3 gap-2 lg:grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]">
          {sie.map((h, i) => (
            <PastillaHora
              key={h.time}
              time={h.time}
              libre
              deSiempre
              on={hora === h.time}
              etiqueta={`${etiquetaHora(h, esHoy)}, de siempre`}
              alElegir={() => elegirHora(h.time)}
              teclas={teclasSie(i)}
            />
          ))}
          <button
            type="button"
            aria-expanded={verOtras}
            onClick={() => setOtra((x) => !x)}
            className={cn(
              'flex min-h-16 flex-col items-center justify-center gap-[3px] rounded-[1.25rem] bg-surface px-1 py-2 shadow-card outline-none transition-[background-color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.97] lg:hover:bg-arena',
              verOtras && 'bg-arena',
            )}
          >
            <b className="text-[0.9375rem] font-medium">Otra hora</b>
            <ChevronDown aria-hidden className={cn('size-4 text-muted-ink transition-transform duration-200 ease-ui motion-reduce:transition-none', verOtras && 'rotate-180')} />
          </button>
        </div>
      ) : null}
      <AnimatePresence initial={false}>
        {verOtras ? (
          <motion.div
            key="otras"
            role="group"
            aria-label="Las demás horas"
            initial={quieta ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={quieta ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22, ease: CURVA_UI }}
            className="grid grid-cols-4 gap-1.5 lg:grid-cols-6"
          >
            {otras.map((h, i) => (
              <PastillaHora key={h.time} chica time={h.time} libre={h.libre} on={hora === h.time} etiqueta={etiquetaHora(h, esHoy)} alElegir={() => elegirHora(h.time)} teclas={teclasOtras(i)} />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <Etiqueta>
        Quién la da{coach ? <span className="lg:hidden"> · {coach.short}</span> : null}
      </Etiqueta>
      <div role="radiogroup" aria-label="Quién la da" className="grid gap-2" style={columnas(cuadro.coaches.length)}>
        {cuadro.coaches.map((c, i) => {
          const da = queDa(cuadro, c.id);
          return (
            <TarjetaCoach key={c.id} coach={c} on={c.id === coachId} etiqueta={`${c.short}, ${textoDa(da).toLowerCase()}`} alElegir={() => elegirCoach(c.id)} teclas={teclasCoach(i)}>
              {/* Computadora: su nombre y «Da la mañana» (sin sol ni luna, D-55, decisión 18). */}
              <b className="hidden text-[0.9375rem] leading-[1.2] font-medium lg:block">{c.short}</b>
              <em className="hidden text-[0.75rem] leading-[1.2] text-muted-ink not-italic lg:block">{textoDa(da)}</em>
              {/* Celular: sin nombre; sol si da la mañana, luna si da la tarde y «Libre» las demás. */}
              <em className="grid min-h-[1.375rem] place-items-center text-[0.8125rem] not-italic lg:hidden">
                {da === null ? (
                  'Libre'
                ) : (
                  <span aria-hidden className="flex gap-0.5 text-em [&>svg]:size-5">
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
  );
}
```

- [ ] **Paso 12: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-agregar.spec.ts tests/e2e/clases-dia.spec.ts tests/e2e/clases-semana.spec.ts` → PASAN (las de B3 y B6 siguen: el «Deshacer» deja el hueco como estaba). Si la del choque dice «Alguien acaba de **abrir** …», la 2b aún no cambió `alguienAbrio` (tabla de «Antes de empezar»): no se cambia la prueba; se avisa a la 2b.

- [ ] **Paso 13: tsc y lint.** `P exec tsc --noEmit -p .` · `P lint` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/hoja-agregar.tsx src/app/panel/clases/elegir.tsx src/lib/panel/clases/agregar.ts` → solo `import type`.

- [ ] **Paso 14: Las capturas.** `tests/e2e/capturas-clases-agregar.spec.ts` (la cabecera de `capturas-clases-dia.spec.ts`, B3 paso 7, con `fotoCon`, que abre la hoja antes de la foto; las capturas de B8 a B12 usan esta misma):

```ts
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/** Cada ancho: la página, lo que abre la hoja (`pc`: computadora) y la foto. */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: (pc: boolean) => Promise<void>) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir(ancho >= 1024);
    await sinReloj(page);
    await quieta(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
  }
}

test.use({ storageState: DUENA });

test('agregar una clase', async ({ page }, info) => {
  const d = datosClases();
  const abrir = async () => {
    await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Agregar una clase' }).getByRole('status')).toHaveCount(0);
  };
  await fotoCon(page, info, enClases({ dia: d.agregar.dia }), 'agregar', abrir);
  await fotoCon(page, info, enClases({ dia: d.agregar.dia }), 'agregar-otra-hora', async () => {
    await abrir();
    await page.getByRole('button', { name: 'Otra hora' }).click();
  });
  await fotoCon(page, info, enClases({ dia: d.sinAbrir.dia }), 'agregar-sin-siempre', abrir);
});
```

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-agregar.spec.ts --project=preparar --project=telefono --project=computadora`. El error («Alguien acaba de agregar…») no se captura aquí (pide dos pestañas): su forma es la de `HojaD33` con error, ya capturada en el muestrario (A9); se mira a mano una vez con la prueba del paso 8 corriendo con `--headed`.

- [ ] **Paso 15: La comprobación visual.** 390 junto a `abrir6-cel`; 1024 (menú abierto), 1280 y 1440 junto a `abrir6-pc` (`$env:P6_ARCHIVO='p6-pantallas.html'; node …\herramientas\capta-p6.cjs <carpeta> abrir6-cel@390x844#abrir-390 abrir6-pc@1280x800#abrir-1280`). Antes de tomar un valor, `p6-linea-conf.js` dice qué está elegido. Se siguen los pasos 1 a 6 de «Cómo se cierra cada tarea de pantalla» (plan madre): el 6 es `P red panel` en `r-panel-clases` (no en `r-pc-N`), **después de traer la tarea** y con `docker ps` antes (`RUTA-EJECUCION-2.md`, «Reglas para trabajar en paralelo»); en el commit, qué capturas cambian y por qué; base nueva solo con OK. Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Cuadro en computadora | 540 de ancho | `p1-linea.css:228` (`b1-anc`) |
| Ícono, título y renglón bajo el título | 56 blanco con sombra, ícono 26 en tierra; renglón 15/1.4 secundario, −10 arriba, solo en computadora | `p1-linea.css:15-17`; `p6-linea.js:119` |
| Boleto (día y hora) | blanco con sombra (en el dibujo es `b1-cam`, hora 28; aquí el boleto de A2 con la coach elegida) | `p6-linea.css:6-7, 55`; `p1-linea.css:98-101` |
| «A qué hora», «Quién la da» | 12/600, `.2em`, mayúsculas, al centro, −8 abajo | `libre-d.css:4`; `p1-linea.css:18` |
| Horas de siempre | 3 columnas (computadora `auto-fit` de 120), 8 entre ellas; alto 64, `8 4`, 3 entre hora y «De siempre»; hora 17 Young Serif; «De siempre» 12 | `p6-linea.css:40-43, 54`; `p2-linea.css:197-199` |
| Pastilla | radio 20, blanco con sombra; elegida aro 1.5 carbón; tachada sin fondo con línea fina y la hora tachada 1 px al .45; al pasar el ratón, arena | `p2-linea.css:198-206`; `p6-linea.css:52` |
| «Otra hora» | 15/500; abierta en arena con sombra; la flecha gira 180 | `p6-linea.css:44-48` |
| Las demás | 4 columnas (computadora 6), 6 entre ellas; alto 48, radio 16, hora 14 | `p6-linea.css:49-51, 53` |
| Coaches | 5 columnas, 8 entre ellas; tarjeta radio 20, `12 4`; foto 52×68; nombre 15/500; «Da la mañana» 12 secundario; elegida aro 1.5 carbón | `p1-linea.css:112-118, 227` |
| Coaches en celular | `10 2 12`, 6 entre piezas, sin nombre; sol o luna de 20 en tierra; «Libre» 13 en 22 de alto | `p6-linea.css:23-26` |
| Renglones de apoyo | 14/1.35 secundario, ícono en tierra, 8; dos seguidos a −8 | `p1-linea.css:43-45` |
| Botones en celular | en un renglón: «Mejor no» de 44, `0 18`, 14; el principal ocupa el resto | `p6-linea.css:31-34` |
| Botones en computadora | renglón al revés, 12 entre ellos | `libre-d.css:613-614` |
| Entrada de «las demás» | opacidad y 8 px en .22 s | `p6-linea.css:112` (`b5x-entra`) |

Renglones de apoyo (D-54), contados: «Es solo esta vez; el horario fijo va en Ajustes.» (siempre: evita creer que cambió el horario de siempre; tabla de la sección 3) y, con «Otra hora» abierta, el de las tachadas (dice por qué no se elige una hora). Bajo el título, «Una clase extra, a la hora que elijas», solo en computadora. Nada más; con error, el error toma el lugar de los dos renglones. Efectos (D-47): la hoja sube una vez; la hora y la coach elegidas dan su brinquito (.22 s); «las demás» entran (opacidad y 8 px); la flecha de «Otra hora» gira; el error se mece una vez; al apretar, la pieza se hunde (.97); con movimiento reducido, nada. A 1024 con el menú abierto y a 768: la hoja es un cuadro centrado de 540 o la hoja del celular; las cinco coaches caben sin cortar el «Libre». (En los datos de prueba hay más de cinco instructoras, Yuridia incluida, porque el cuadro no mira `visible`: `cuadro-abrir.ts:79`; desde la sexta pasan al renglón de abajo, cinco por renglón. Ninguna prueba de B7 las cuenta.) En el commit, lo que no coincide y por qué: el nombre «Agregar una clase» y sus botones (D-55; el dibujo dice «Abrir»), sin «Se abre con 5 lugares…» (D-55), el boleto en lugar de `b1-cam` (spec 6.1, «El boleto de la clase»), el error que va solo (D-54), y las horas en rejilla y no en pista (más de cinco opciones; spec 3).

- [ ] **Paso 16: Commit.** `git add src/lib/panel/clases/agregar.ts tests/clases-agregar.test.ts src/app/panel/clases/hoja-agregar.tsx tests/e2e/clases-agregar.spec.ts tests/e2e/capturas-clases-agregar.spec.ts` · `git commit -m "Clases: agregar una clase a cualquier hora en punto, con las horas de siempre primero, la coach del turno, las tachadas, el error que va solo y Deshacer"` (en el cuerpo, lo que no coincide con el dibujo y por qué). Revisión en agente aparte (Opus, high): contra el plan y la spec, luego la calidad.

---

### Tarea B8: La alumna desde la clase y cancelar su reserva

Spec: 3 (tabla: «Su lugar pasa a …, primera en espera.», «Le avisamos a … en su app y por correo.», «Su clase empieza en 8 minutos. Tú decides qué pasa con ella.» solo en computadora, «Ya es tarde: si la cancelas, la clase sí se usa de su paquete.», «Regresarle la clase lo decide Gerencia.»; el error va solo; la pista), 6.2 «La alumna desde la clase y cancelar su reserva» (renglones 422-443). Dibujo: bloque 1, `alumna-cel` (p5) y `alumna-pc` (p6; `alumnaP`, `p1-linea.js:263-275`; la alumna abierta en la lista, `p1-linea.css:162-165`); bloque 6, `regresa6` (`p6-linea.js:310-330`). De la 3d: `Pista` (4.2), `Button` (4.4), `CURVA_UI` (3.1). De la parte A: `HojaAlumnaClase` con su `cancelar` (`CtxCancelar`), `DetalleAlumnaClase`, `accionesDeAlumna` y `Circulos` (A7), `CambiaEncabezado`, `CuerpoHojaD33`, `BotonesHoja`, `Pie`, `HojaD33`, `avisarListo`, `Forma`, `useLectura` (A1), `ENTRADAS_ALUMNAS` (A6). De B7: `textos.ts` (`intentar`, `textoDeFallo`) y `Etiqueta` (`elegir.tsx`). De la 2b (`7a19ac2`): `alumnaDeLaClaseAction({ classId, bookingId })` (`actions.ts:89`) → `AlumnaDeLaClase` con `puede.cancelar: 'a_tiempo' | 'tarde' | null` y `puede.regresar` (`src/lib/equipo/alumna-clase.ts:23-54, 106-113`), `cancelarPorAlumnaAction({ studentId, bookingId, expected })` (si se hizo tarde, `code: 'ya_es_tarde'`, `src/lib/equipo/reservas.ts:139`), `cancelarTardeYRegresarAction({ studentId, bookingId, motivo })` (`ILIMITADO`, `NO_SE_CANCELO`, `YA_CANCELADA_TARDE`, `reservas.ts:185-255`), `MOTIVOS_DEVOLVER` y `MOTIVO_TEXTO` (`src/lib/equipo/saldo.ts:24-27`). Depende de: B5 (la lista), B1 (`ClaseEquipo.ofreceLugar`) y, de B7, `textos.ts` (pasos 1 a 3, unidos antes de empezar) y `elegir.tsx` (`Etiqueta` y `useBrinco`; B7 lo hace justo después de su paso 3 y lo une a `reservas-panel-clases` **antes de que B8 llegue a su paso 7**, B7, «En la tanda B-3»; así dice también la tanda B-3 del plan madre).

**Files:**
- Create: `src/lib/panel/clases/cancelar-reserva.ts` (puro)
- Create: `src/app/panel/clases/cancelar-reserva.tsx` (`CancelarReserva`, `CuerpoCancelar`)
- Modify: `src/app/panel/clases/hoja-alumna.tsx` (llena la vacía de B2: `HojaAlumna` y `AlumnaEnLaLista`)
- Modify: `src/app/panel/clases/vista-clase.tsx` (de B5: en computadora la alumna se abre **en la lista**, `.d-al.ab`; ninguna otra tarea de la tanda B-3 toca este archivo)
- Modify: `src/components/panel/hoja-alumna-clase.tsx` (de A7: solo `export` a `Circulos`)
- Test: `tests/clases-cancelar-reserva.test.ts`, `tests/cancelar-reserva.test.tsx`, `tests/e2e/clases-alumna.spec.ts`, `tests/e2e/capturas-clases-alumna.spec.ts`

**Cómo se ve.** Celular (p5): tocar a la alumna en la lista abre su hoja (`HojaAlumnaClase`); «Cancelar reserva» pinta el paso de cancelar **dentro de la misma hoja** (`cancelar`) y «No, dejarla» regresa. Computadora (p6): tocarla la abre **en la lista misma**, en un cuadro blanco con su paquete, su salud, su teléfono y los círculos (`AlumnaEnLaLista`); «Cancelar reserva» abre el cuadro centrado de cancelar (`alumnaP` con `eq === 'pc'`, `p1-linea.js:273`). Una a la vez.

**Qué se pregunta** (`casoDeCancelar`): a tiempo («Sí, cancelar su reserva» / «No, dejarla»); tarde con elección (puede regresarla: «Se le descuenta (Como dice la política)» elegida y «Se le regresa (Por decisión tuya)»; al elegir la segunda, «¿Por qué?» en la pista en el lugar de «Su lugar pasa a …», y el botón «Elige por qué» apagado hasta elegir; luego «Sí, cancelar y regresársela»); tarde sin `clases.devolver` (una sola tarjeta, «Se le descuenta», con «Regresarle la clase lo decide Gerencia.» en el lugar de «Su lugar pasa a …», como `regresa6`); Ilimitado («No se le descuenta nada · Tiene Ilimitado»). A una alumna marcada «Llegó» no se le ofrece cancelar (`accionesDeAlumna`, A7, que lo prueba en Vitest; el servidor también lo rechaza). «Su lugar pasa a …» solo si el lugar va por turnos (`ofreceLugar`; en la última hora es para todas). Si la hoja se abrió a tiempo y al guardar ya es tarde (`code: 'ya_es_tarde'`), se vuelve a leer a la alumna y sale la elección con «Ya es tarde: …» como primer renglón, solo si sí cuesta una clase (no con Ilimitado ni con «Se le regresa» elegida). El «Listo» dice lo que hizo el servidor (`kind`). Sin «Deshacer» (sección 11).

- [ ] **Paso 1: La prueba que falla de lo puro.** `tests/clases-cancelar-reserva.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { MOTIVOS_DEVOLVER, MOTIVO_TEXTO } from '@/lib/equipo/saldo';
import {
  MOTIVOS, bajoTituloCancelar, botonCancelar, casoDeCancelar, comoQuedo, empiezaEn, primeraEnEspera, textoListoCancelar,
} from '@/lib/panel/clases/cancelar-reserva';

const con = (cancelar: 'a_tiempo' | 'tarde' | null, regresar: boolean, classes: number | null = 8): Pick<AlumnaDeLaClase, 'puede' | 'paquete'> => ({
  puede: { cancelar, regresar, ficha: true },
  paquete: { name: classes === null ? 'Ilimitado' : `${classes} clases`, classes, quedan: classes === null ? null : 3, expiresOn: '2026-12-31', vencido: false },
});
const alumna = (name: string) => ({ id: name, name, lastName: 'Clases' });

describe('cancelar la reserva de una alumna (spec 6.2; D-52, regresa6)', () => {
  it('qué se pregunta', () => {
    expect(casoDeCancelar(con('a_tiempo', false))).toBe('a_tiempo');
    expect(casoDeCancelar(con('tarde', true))).toBe('elige');
    expect(casoDeCancelar(con('tarde', false))).toBe('descuenta');
    expect(casoDeCancelar(con('tarde', false, null))).toBe('ilimitado');
    // Se abrió a tiempo y al guardar ya era tarde: ya no se pregunta «a tiempo».
    expect(casoDeCancelar(con('a_tiempo', false), true)).toBe('descuenta');
    expect(casoDeCancelar(con('tarde', true), true)).toBe('elige');
  });

  it('los cuatro motivos son los del servidor, con sus palabras (D-37)', () => {
    expect(MOTIVOS.map((m) => m.value)).toEqual([...MOTIVOS_DEVOLVER]);
    for (const m of MOTIVOS) expect(m.label).toBe(MOTIVO_TEXTO[m.value]);
  });

  it('su lugar pasa a la primera que espera (no a la que ya tiene uno ofrecido), solo si el lugar va por turnos', () => {
    const fila: ClaseEquipo['fila'] = [
      { alumna: alumna('Ana Lucía'), status: 'ofrecida', venceOferta: new Date() },
      { alumna: alumna('Lola'), status: 'esperando', venceOferta: null },
    ];
    expect(primeraEnEspera({ fila: [], ofreceLugar: true })).toBeNull();
    expect(primeraEnEspera({ fila, ofreceLugar: true })).toBe('Lola');
    // En la última hora (o sin turnos) el lugar es para todas: no pasa a nadie y el renglón no sale (revisión B8-B9, 2).
    expect(primeraEnEspera({ fila, ofreceLugar: false })).toBeNull();
  });

  it('cuánto falta, en palabras, y el renglón bajo el título (solo computadora; a tiempo, nada)', () => {
    const clase = studioInstant('2026-12-09', '10:00');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '09:52'))).toBe('8 minutos');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '09:59'))).toBe('1 minuto');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '08:55'))).toBe('1 hora');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '07:40'))).toBe('2 horas');
    expect(bajoTituloCancelar('elige', clase, studioInstant('2026-12-09', '09:52'))).toBe('Su clase empieza en 8 minutos. Tú decides qué pasa con ella.');
    expect(bajoTituloCancelar('descuenta', clase, studioInstant('2026-12-09', '09:52'))).toBe('Su clase empieza en 8 minutos.');
    expect(bajoTituloCancelar('ilimitado', clase, studioInstant('2026-12-09', '09:52'))).toBe('Su clase empieza en 8 minutos.');
    expect(bajoTituloCancelar('a_tiempo', clase, studioInstant('2026-12-08', '09:00'))).toBeUndefined();
  });

  it('el botón: «Elige por qué» apagado hasta elegir el motivo', () => {
    expect(botonCancelar(false, null)).toEqual({ texto: 'Sí, cancelar su reserva', listo: true });
    expect(botonCancelar(true, null)).toEqual({ texto: 'Elige por qué', listo: false });
    expect(botonCancelar(true, 'se_enfermo')).toEqual({ texto: 'Sí, cancelar y regresársela', listo: true });
  });

  it('el «Listo», sin «Deshacer»', () => {
    expect(textoListoCancelar('Bety', comoQuedo({ caso: 'a_tiempo', regresa: false, ilimitado: false }))).toBe('Listo. Se canceló la reserva de Bety y se le regresó su clase.');
    expect(textoListoCancelar('Ana', comoQuedo({ caso: 'elige', regresa: true, ilimitado: false }))).toBe('Listo. Se canceló la reserva de Ana y se le regresó su clase.');
    expect(textoListoCancelar('Pía', comoQuedo({ caso: 'elige', regresa: false, ilimitado: false }))).toBe('Listo. Se canceló la reserva de Pía y la clase se le descontó.');
    expect(textoListoCancelar('Pía', comoQuedo({ caso: 'descuenta', regresa: false, ilimitado: false }))).toBe('Listo. Se canceló la reserva de Pía y la clase se le descontó.');
    expect(textoListoCancelar('Ilse', comoQuedo({ caso: 'ilimitado', regresa: false, ilimitado: true }))).toBe('Listo. Se canceló la reserva de Ilse.');
    expect(textoListoCancelar('Ilse', comoQuedo({ caso: 'a_tiempo', regresa: false, ilimitado: true }))).toBe('Listo. Se canceló la reserva de Ilse.');
  });
});
```

- [ ] **Paso 2: Correr.** `P test tests/clases-cancelar-reserva.test.ts` → FALLA: `Failed to resolve import "@/lib/panel/clases/cancelar-reserva"`.

- [ ] **Paso 3: El código de lo puro.** `src/lib/panel/clases/cancelar-reserva.ts` (solo tipos de `src/lib/equipo/*`):

```ts
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { MotivoDevolver } from '@/lib/equipo/saldo';

/*
 * Cancelar la reserva de una alumna desde la clase (spec 6.2; D-52, `regresa6`). Lo que puede cada quien lo dice el
 * servidor (`AlumnaDeLaClase.puede`: «a tiempo» o «tarde» con la regla de `cancelBooking`, y si puede regresarla); aquí
 * solo se decide qué preguntar y qué decir.
 */

/** a tiempo; tarde con elección (puede regresarla); tarde sin elección (sin «Devolver una clase»); el Ilimitado. */
export type CasoCancelar = 'a_tiempo' | 'elige' | 'descuenta' | 'ilimitado';

export function casoDeCancelar(a: Pick<AlumnaDeLaClase, 'puede' | 'paquete'>, yaEsTarde = false): CasoCancelar {
  if (a.puede.cancelar === 'a_tiempo' && !yaEsTarde) return 'a_tiempo';
  if (a.paquete.classes === null) return 'ilimitado';
  return a.puede.regresar ? 'elige' : 'descuenta';
}

/** Los cuatro motivos de D-37, en la pista «¿Por qué?». Sus palabras son las de `MOTIVO_TEXTO` (lo amarra la prueba). */
export const MOTIVOS: readonly { value: MotivoDevolver; label: string }[] = [
  { value: 'se_enfermo', label: 'Se enfermó' },
  { value: 'error_nuestro', label: 'Error nuestro' },
  { value: 'cortesia', label: 'Cortesía' },
  { value: 'otro', label: 'Otro' },
];

export const YA_ES_TARDE = 'Ya es tarde: si la cancelas, la clase sí se usa de su paquete.';
export const LO_DECIDE_GERENCIA = 'Regresarle la clase lo decide Gerencia.';
export const NO_SE_PUDO_CANCELAR = 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.';

/**
 * A quién pasa su lugar: la primera que espera (una con lugar ofrecido ya tiene el suyo). Solo si el lugar va por turnos
 * (`ofreceLugar`, del servidor: B1 con `modoEspera`); en la última hora, o sin turnos, es para todas. Sin nadie, no hay renglón.
 */
export const primeraEnEspera = (c: Pick<ClaseEquipo, 'fila' | 'ofreceLugar'>): string | null =>
  c.ofreceLugar ? (c.fila.find((f) => f.status === 'esperando')?.alumna.name ?? null) : null;

/** «8 minutos», «1 hora», «3 horas», «2 días». */
export function empiezaEn(startsAt: Date, ahora: Date): string {
  const min = Math.max(1, Math.round((startsAt.getTime() - ahora.getTime()) / 60_000));
  if (min < 60) return `${min} ${min === 1 ? 'minuto' : 'minutos'}`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? 'día' : 'días'}`;
}

/** Bajo el título, solo en computadora (D-52): cuánto falta y, si hay elección, «Tú decides…». A tiempo, nada. */
export function bajoTituloCancelar(caso: CasoCancelar, startsAt: Date, ahora: Date): string | undefined {
  if (caso === 'a_tiempo') return undefined;
  const falta = `Su clase empieza en ${empiezaEn(startsAt, ahora)}.`;
  return caso === 'elige' ? `${falta} Tú decides qué pasa con ella.` : falta;
}

/** El botón principal: «Elige por qué» (apagado) hasta elegir el motivo, al regresarla. */
export function botonCancelar(regresa: boolean, motivo: MotivoDevolver | null): { texto: string; listo: boolean } {
  if (!regresa) return { texto: 'Sí, cancelar su reserva', listo: true };
  return motivo ? { texto: 'Sí, cancelar y regresársela', listo: true } : { texto: 'Elige por qué', listo: false };
}

export type ComoQuedo = 'regresada' | 'descontada' | 'sin-cuenta';
/** A tiempo la clase regresa sola; tarde, la regresa quien elige «Se le regresa»; el Ilimitado no lleva cuenta. */
export function comoQuedo(p: { caso: CasoCancelar; regresa: boolean; ilimitado: boolean }): ComoQuedo {
  if (p.ilimitado) return 'sin-cuenta';
  return p.caso === 'a_tiempo' || p.regresa ? 'regresada' : 'descontada';
}

/** «Listo. Se canceló la reserva de Ana y se le regresó su clase.» (`regresa6`, `p6-linea.js:314`). */
export function textoListoCancelar(pila: string, como: ComoQuedo): string {
  const base = `Listo. Se canceló la reserva de ${pila}`;
  return como === 'sin-cuenta' ? `${base}.` : como === 'regresada' ? `${base} y se le regresó su clase.` : `${base} y la clase se le descontó.`;
}
```

- [ ] **Paso 4: Correr.** `P test tests/clases-cancelar-reserva.test.ts` → PASA (6).

- [ ] **Paso 5: La prueba que falla de la hoja de cancelar.** `tests/cancelar-reserva.test.tsx` (sin navegador: `renderToStaticMarkup` de `CuerpoCancelar`, que solo pinta lo que le llega):

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ alumnaDeLaClaseAction: vi.fn(), cancelarPorAlumnaAction: vi.fn(), cancelarTardeYRegresarAction: vi.fn() }));

import { CuerpoCancelar, type CuerpoCancelarProps } from '@/app/panel/clases/cancelar-reserva';

const nada = () => {};
const base: CuerpoCancelarProps = {
  caso: 'a_tiempo', pila: 'Bety', enEspera: 'Lola', yaEsTarde: false, regresa: false, motivo: null, error: null, guardando: false,
  alRegresa: nada, alMotivo: nada, alConfirmar: nada, alDejar: nada,
};
const pinta = (p: Partial<CuerpoCancelarProps>) => renderToStaticMarkup(<CuerpoCancelar {...base} {...p} />);
/** El `<button …>` (sus atributos y lo de antes del texto) que lleva ese texto. */
const boton = (html: string, texto: string) => {
  const fin = html.indexOf(texto);
  expect(fin, texto).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<button', fin), fin);
};
const APAGADO = / disabled=""/;

describe('la hoja de cancelar su reserva (spec 6.2; regresa6)', () => {
  it('a tiempo: a quién pasa su lugar y el aviso, sin nada que elegir', () => {
    const h = pinta({});
    expect(h).toContain('Su lugar pasa a Lola, primera en espera.');
    expect(h).toContain('Le avisamos a Bety en su app y por correo.');
    expect(h).toContain('Sí, cancelar su reserva');
    expect(h).toContain('No, dejarla');
    expect(h).not.toContain('role="radio"');
  });

  it('sin nadie en espera, sin ese renglón', () => {
    expect(pinta({ enEspera: null })).not.toContain('Su lugar pasa a');
  });

  it('tarde con elección: «Se le descuenta» viene elegida', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana' });
    expect(boton(h, 'Se le descuenta')).toContain('aria-checked="true"');
    expect(boton(h, 'Se le regresa')).toContain('aria-checked="false"');
    expect(h).toContain('Como dice la política');
    expect(h).toContain('Por decisión tuya');
  });

  it('«Se le regresa»: «¿Por qué?» toma el lugar de «Su lugar pasa a …» y el botón espera el motivo', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana', regresa: true });
    expect(h).toContain('¿Por qué?');
    for (const m of ['Se enfermó', 'Error nuestro', 'Cortesía', 'Otro']) expect(h).toContain(m);
    expect(h).not.toContain('Su lugar pasa a');
    expect(h).toContain('Le avisamos a Ana en su app y por correo.');
    expect(boton(h, 'Elige por qué')).toMatch(APAGADO);
    expect(boton(pinta({ caso: 'elige', pila: 'Ana', regresa: true, motivo: 'cortesia' }), 'Sí, cancelar y regresársela')).not.toMatch(APAGADO);
  });

  it('sin «Devolver una clase»: una sola opción y «Regresarle la clase lo decide Gerencia.»', () => {
    const h = pinta({ caso: 'descuenta', pila: 'Pía' });
    expect(h).toContain('Se le descuenta');
    expect(h).not.toContain('Se le regresa');
    expect(h).toContain('Regresarle la clase lo decide Gerencia.');
    expect(h).not.toContain('Su lugar pasa a');
    expect(h).not.toContain('role="radio"');
  });

  it('Ilimitado: «No se le descuenta nada · Tiene Ilimitado»', () => {
    const h = pinta({ caso: 'ilimitado', pila: 'Ilse' });
    expect(h).toContain('No se le descuenta nada');
    expect(h).toContain('Tiene Ilimitado');
    expect(h).toContain('Sí, cancelar su reserva');
  });

  it('si se abrió a tiempo y ya es tarde, lo dice solo si sí cuesta una clase', () => {
    expect(pinta({ caso: 'descuenta', yaEsTarde: true })).toContain('Ya es tarde: si la cancelas, la clase sí se usa de su paquete.');
    expect(pinta({ caso: 'elige', yaEsTarde: true })).toContain('Ya es tarde');
    expect(pinta({ caso: 'elige', yaEsTarde: true, regresa: true })).not.toContain('Ya es tarde');
    expect(pinta({ caso: 'ilimitado', yaEsTarde: true })).not.toContain('Ya es tarde');
  });

  it('con error, el error va solo y lo elegido se queda (D-54)', () => {
    const h = pinta({ caso: 'elige', pila: 'Ana', regresa: true, motivo: 'cortesia', error: 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.' });
    expect(h).toContain('role="alert"');
    expect(h).toContain('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    expect(h).not.toContain('Le avisamos a Ana');
    expect(boton(h, 'Se le regresa')).toContain('aria-checked="true"');
    expect(boton(h, 'Cortesía')).toContain('aria-checked="true"');
    expect(h).toContain('Sí, cancelar y regresársela');
  });
});
```

- [ ] **Paso 6: Correr.** `P test tests/cancelar-reserva.test.tsx` → FALLA: `Failed to resolve import "@/app/panel/clases/cancelar-reserva"`.

- [ ] **Paso 7: La hoja de cancelar.** `src/app/panel/clases/cancelar-reserva.tsx`:

```tsx
'use client';

import { Bell, CircleX, Clock, Lock, RotateCcw, Ticket, Users } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useId, useState, useTransition, type KeyboardEvent, type ReactNode } from 'react';
import { Pista } from '@/components/kit/pista';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { MotivoDevolver } from '@/lib/equipo/saldo';
import { CURVA_UI } from '@/lib/curva';
import {
  LO_DECIDE_GERENCIA, MOTIVOS, NO_SE_PUDO_CANCELAR, YA_ES_TARDE, bajoTituloCancelar, botonCancelar, casoDeCancelar, comoQuedo,
  primeraEnEspera, textoListoCancelar, type CasoCancelar,
} from '@/lib/panel/clases/cancelar-reserva';
import { intentar, textoDeFallo } from '@/lib/panel/clases/textos';
import { cn } from '@/lib/utils';
import { alumnaDeLaClaseAction, cancelarPorAlumnaAction, cancelarTardeYRegresarAction } from './actions';
import { Etiqueta, useBrinco } from './elegir';

/**
 * El paso de cancelar la reserva de una alumna (spec 6.2; D-52, `regresa6`). Vive dentro de una hoja ya abierta: la de
 * la alumna en celular (A7, `cancelar`) o el cuadro de cancelar en computadora (`AlumnaEnLaLista`). Cambia el ícono y el
 * título de la hoja sin cerrarla (`CambiaEncabezado`). A tiempo y «Se le descuenta», `cancelarPorAlumnaAction`; tarde y
 * «Se le regresa», `cancelarTardeYRegresarAction` con su motivo (2b). Sin «Deshacer»: el lugar ya pasó a la lista de espera.
 */
export function CancelarReserva({ clase, reserva, alumna, volver, cerrar }: { clase: ClaseEquipo; reserva: ReservaEquipo; alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void }) {
  const [datos, setDatos] = useState(alumna);
  // Solo se pinta en el navegador, después de tocar «Cancelar reserva»: no hay servidor con quién no coincidir.
  const [ahora] = useState(() => new Date());
  const [yaEsTarde, setYaEsTarde] = useState(false);
  const [regresa, setRegresa] = useState(false);
  const [motivo, setMotivo] = useState<MotivoDevolver | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const caso = casoDeCancelar(datos, yaEsTarde);
  const pila = reserva.alumna.name;
  const sigue = caso === 'elige' && regresa;

  const confirmar = () =>
    empezar(async () => {
      setError(null);
      const ids = { studentId: datos.alumna.id, bookingId: reserva.id };
      const r =
        sigue && motivo
          ? await intentar(() => cancelarTardeYRegresarAction({ ...ids, motivo }))
          : await intentar(() => cancelarPorAlumnaAction({ ...ids, expected: caso === 'a_tiempo' ? 'a_tiempo' : 'tarde' }));
      if (r?.ok) {
        // Manda lo que hizo el servidor: si la clase se movió con la hoja abierta, se canceló a tiempo (revisión B8-B9, 5).
        const regreso = r.data.kind === 'a_tiempo' || sigue;
        avisarListo(textoListoCancelar(pila, comoQuedo({ caso: regreso ? 'a_tiempo' : caso, regresa: regreso, ilimitado: datos.paquete.classes === null })));
        cerrar();
        return;
      }
      // Se abrió a tiempo y al guardar ya era tarde: no se canceló. Se vuelve a leer (ahora sí sabe si puede regresarla)
      // y se pregunta de nuevo, con «Ya es tarde…» arriba.
      if (r?.code === 'ya_es_tarde') {
        const nueva = await intentar(() => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
        if (nueva?.ok) {
          setDatos(nueva.data);
          setYaEsTarde(true);
          return;
        }
        setError(textoDeFallo(nueva, NO_SE_PUDO_CANCELAR));
        return;
      }
      setError(textoDeFallo(r, NO_SE_PUDO_CANCELAR));
    });

  return (
    <>
      <CambiaEncabezado icono={<CircleX />} titulo={`¿Cancelar la reserva de ${pila}?`} bajoTitulo={bajoTituloCancelar(caso, clase.startsAt, ahora)} bajoTituloSoloPc />
      <CuerpoCancelar
        caso={caso}
        pila={pila}
        enEspera={primeraEnEspera(clase)}
        yaEsTarde={yaEsTarde}
        regresa={regresa}
        motivo={motivo}
        error={error}
        guardando={guardando}
        alRegresa={(v) => {
          setRegresa(v);
          setError(null);
        }}
        alMotivo={(m) => {
          setMotivo(m);
          setError(null);
        }}
        alConfirmar={confirmar}
        alDejar={volver}
      />
    </>
  );
}

export type CuerpoCancelarProps = {
  caso: CasoCancelar;
  pila: string;
  enEspera: string | null;
  yaEsTarde: boolean;
  regresa: boolean;
  motivo: MotivoDevolver | null;
  error: string | null;
  guardando: boolean;
  alRegresa: (regresa: boolean) => void;
  alMotivo: (m: MotivoDevolver) => void;
  alConfirmar: () => void;
  alDejar: () => void;
};

/** Lo de adentro, sin estado (se prueba sin navegador). Con error, el error toma el lugar de los renglones (D-54). */
export function CuerpoCancelar(p: CuerpoCancelarProps) {
  const quieta = useReducedMotion();
  const idMotivo = useId();
  const sigue = p.caso === 'elige' && p.regresa;
  const boton = botonCancelar(sigue, p.motivo);
  const apoyo = [
    // Solo cuando sí cuesta una clase (spec 3, tabla): ni con Ilimitado ni con «Se le regresa» elegida (revisión B8-B9, 4).
    p.yaEsTarde && (p.caso === 'descuenta' || (p.caso === 'elige' && !p.regresa)) ? (
      <Pie key="tarde" icono={<Clock />}>
        {YA_ES_TARDE}
      </Pie>
    ) : null,
    // «Regresarle… lo decide Gerencia» y «¿Por qué?» van en el lugar de «Su lugar pasa a …»: la hoja no crece (regresa6).
    p.caso === 'descuenta' ? (
      <Pie key="gerencia" icono={<Lock />}>
        {LO_DECIDE_GERENCIA}
      </Pie>
    ) : !sigue && p.enEspera ? (
      <Pie key="lugar" icono={<Users />}>
        Su lugar pasa a {p.enEspera}, primera en espera.
      </Pie>
    ) : null,
    <Pie key="aviso" icono={<Bell />}>
      Le avisamos a {p.pila} en su app y por correo.
    </Pie>,
  ].filter(Boolean);
  return (
    <CuerpoHojaD33
      apoyo={apoyo}
      error={p.error}
      botones={
        <BotonesHoja
          principal={
            // Carbón: manda el dibujo (`b1bt('pri')`); decidido por el usuario (duda 18): carbón aunque la spec 3 pida lo irreversible en #a23b2d (`variant="destructive"`).
            <Button onClick={p.alConfirmar} disabled={!boton.listo} loading={p.guardando}>
              {p.guardando ? 'Cancelando…' : boton.texto}
            </Button>
          }
          secundario={
            <Button variant="outline" onClick={p.alDejar} disabled={p.guardando}>
              No, dejarla
            </Button>
          }
        />
      }
    >
      <Opciones caso={p.caso} regresa={p.regresa} alRegresa={p.alRegresa} />
      <AnimatePresence initial={false}>
        {sigue ? (
          <motion.div
            key="motivo"
            initial={quieta ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={quieta ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22, ease: CURVA_UI }}
            className="flex flex-col gap-2.5"
          >
            <Etiqueta id={idMotivo}>¿Por qué?</Etiqueta>
            {/* La pista a todo lo ancho, con 14 y `0 6` para que quepan los cuatro (p6-linea.css:107-109). */}
            <Pista options={MOTIVOS} value={p.motivo} onChange={p.alMotivo} labelledBy={idMotivo} className="mt-2 self-stretch [&_[role=radio]]:px-1.5 [&_[role=radio]]:text-[0.875rem]" />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </CuerpoHojaD33>
  );
}

/** Qué pasa con su clase (b1-ops, p1-linea.css:80-88): dos tarjetas para elegir, o una sola cuando no hay elección (b6-solo, p6-linea.css:106). */
function Opciones({ caso, regresa, alRegresa }: { caso: CasoCancelar; regresa: boolean; alRegresa: (v: boolean) => void }) {
  if (caso === 'a_tiempo') return null;
  if (caso === 'ilimitado') return <Sola icono={<RotateCcw />} titulo="No se le descuenta nada" texto="Tiene Ilimitado" />;
  if (caso === 'descuenta') return <Sola icono={<Ticket />} titulo="Se le descuenta" texto="Como dice la política" />;
  // Dos opciones: cualquier flecha pasa a la otra y la elige (como la pista).
  const flechas = (de: boolean) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    alRegresa(!de);
    e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-regresa="${!de}"]`)?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Qué pasa con su clase" className="grid grid-cols-2 gap-2">
      <Op on={!regresa} valor={false} icono={<Ticket />} titulo="Se le descuenta" texto="Como dice la política" alElegir={() => alRegresa(false)} onKeyDown={flechas(false)} />
      <Op on={regresa} valor icono={<RotateCcw />} titulo="Se le regresa" texto="Por decisión tuya" alElegir={() => alRegresa(true)} onKeyDown={flechas(true)} />
    </div>
  );
}

function Op({ on, valor, icono, titulo, texto, alElegir, onKeyDown }: { on: boolean; valor: boolean; icono: ReactNode; titulo: string; texto: string; alElegir: () => void; onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void }) {
  // La elegida da su brinquito (spec 3), como `TarjetaCoach` (B7), y cambia la sombra por el aro (`.b1-op.on`, `p1-linea.css:82-83`).
  const brinco = useBrinco(on);
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      tabIndex={on ? 0 : -1}
      data-regresa={String(valor)}
      onClick={alElegir}
      onKeyDown={onKeyDown}
      {...brinco}
      className={cn(
        'flex flex-col items-center gap-2 rounded-[1.25rem] bg-surface px-2.5 py-4 text-center shadow-card outline-none transition-[box-shadow,background-color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.97] lg:aria-[checked=false]:hover:bg-arena',
        on && 'shadow-none ring-[1.5px] ring-ink ring-inset',
      )}
    >
      <Circulo on={on}>{icono}</Circulo>
      <Textos titulo={titulo} texto={texto} />
    </motion.button>
  );
}

function Sola({ icono, titulo, texto }: { icono: ReactNode; titulo: string; texto: string }) {
  return (
    <p className="flex items-center justify-center gap-3.5 rounded-[1.25rem] bg-surface px-2.5 py-4 text-left shadow-card">
      <Circulo on={false}>{icono}</Circulo>
      <Textos titulo={titulo} texto={texto} />
    </p>
  );
}

/** El círculo del ícono (d-ci, libre-d.css:20): marfil con línea fina; elegido, carbón con el ícono marfil (p1-linea.css:88). */
function Circulo({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] transition-colors duration-200 ease-ui [&>svg]:size-5', on && 'bg-ink text-background shadow-none')}>
      {children}
    </span>
  );
}

function Textos({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5 leading-[1.3]">
      <b className="text-[1rem] font-medium">{titulo}</b>
      <em className="text-[0.8125rem] text-muted-ink not-italic">{texto}</em>
    </span>
  );
}
```

- [ ] **Paso 8: Correr.** `P test tests/cancelar-reserva.test.tsx tests/clases-cancelar-reserva.test.ts` → PASAN (8 y 6).

- [ ] **Paso 9: La prueba de navegador que falla.** `tests/e2e/clases-alumna.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { COACH_CLASES, DUENA, RECEPCION, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// La alumna desde la clase y cancelar su reserva (plan de Hoy y Clases, B8). Computadora: se abre en la lista (p6);
// celular: en su hoja (p5). Lo que cancela va solo en computadora y en orden (Ana ve a Lola en espera antes de que
// otra cancelación la mueva). Sin `clases.devolver` no hay cuenta en las pruebas (Recepción lo trae): lo cubre Vitest.
const lista = (page: Page) => page.locator('[data-vista="clase"]');

/** Toca a la alumna («Clara C.») en la lista: en computadora se abre ahí mismo; en celular, en su hoja. */
async function abrirAlumna(page: Page, corto: string, pc: boolean) {
  await lista(page).getByRole('button', { name: new RegExp(`^${corto.replace('.', '\\.')}`) }).click();
  if (pc) {
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return lista(page);
  }
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  return hoja;
}

async function abrirCancelar(page: Page, clase: { dia: string; id: string }, corto: string, pila: string) {
  await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
  await (await abrirAlumna(page, corto, true)).getByRole('button', { name: 'Cancelar reserva' }).click();
  const h = page.getByRole('dialog', { name: `¿Cancelar la reserva de ${pila}?` });
  await expect(h).toBeVisible();
  return h;
}

test.describe('Gerencia: lo que muestra', () => {
  test.use({ storageState: DUENA });

  test('su paquete, su salud y su teléfono; en una clase ya empezada no se ofrece cancelar', async ({ page }, info) => {
    const d = datosClases();
    const pc = info.project.name === 'computadora';
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    const fany = await abrirAlumna(page, 'Fany C.', pc);
    await expect(fany.getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible();
    await expect(fany.getByText('Algo que cuidar.')).toBeVisible();
    await expect(fany.getByRole('link', { name: 'Llamarle a Fany' })).toHaveAttribute('href', /^tel:/);
    await expect(fany.getByRole('link', { name: 'Escribirle a Fany por WhatsApp' })).toHaveAttribute('href', /wa\.me/);
    await revisarAccesibilidad(page);
    if (!pc) {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    // Clara ya llegó. La regla («Llegó»: ni cancelar ni cambiarla) la prueba A7 (accionesDeAlumna, Vitest); aquí la clase
    // ya empezó: nadie se cancela. Se espera su paquete antes de contar el botón, para no contar sobre la `Forma`.
    const clara = await abrirAlumna(page, 'Clara C.', pc);
    // Una a la vez: en computadora, la de Fany se cerró al abrir a Clara.
    if (pc) await expect(lista(page).getByText('Algo que cuidar.')).toHaveCount(0);
    await expect(clara.getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible();
    await expect(clara.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
  });

  // Revisión B8-B9, 9: el paso de cancelar en celular vive dentro de la hoja de la alumna. Rocío nunca se cancela: no gasta estado.
  test('celular: cancelar cambia la misma hoja y «No, dejarla» regresa', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'El paso dentro de la hoja es del celular.');
    const d = datosClases();
    await visit(page, enClases({ dia: d.tarde.dia, clase: d.tarde.id }));
    const hoja = await abrirAlumna(page, 'Rocío C.', false);
    await hoja.getByRole('button', { name: 'Cancelar reserva' }).click();
    await expect(page.getByRole('dialog', { name: '¿Cancelar la reserva de Rocío?' })).toBeVisible();
    // «Su clase empieza en …» va solo en computadora (D-52).
    await expect(page.getByText(/^Su clase empieza en/)).toHaveCount(0);
    await page.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(page.getByRole('dialog').getByText(/^Le quedan \d+ de \d+ clases$/)).toBeVisible();
  });
});

test.describe('Recepción', () => {
  test.use({ storageState: RECEPCION });
  test('ve su teléfono, no su salud', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    const fany = await abrirAlumna(page, 'Fany C.', info.project.name === 'computadora');
    await expect(fany.getByRole('link', { name: 'Llamarle a Fany' })).toBeVisible();
    await expect(fany.getByText('Algo que cuidar.')).toHaveCount(0);
  });
});

test.describe('La coach de la clase', () => {
  test.use({ storageState: COACH_CLASES });
  test('ve su salud, no su teléfono, y no cancela', async ({ page }, info) => {
    const d = datosClases();
    await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
    const fany = await abrirAlumna(page, 'Fany C.', info.project.name === 'computadora');
    await expect(fany.getByText('Algo que cuidar.')).toBeVisible();
    await expect(fany.getByRole('link', { name: /^Llamarle a / })).toHaveCount(0);
    await expect(fany.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
  });
});

test.describe('Gerencia: cancelar su reserva', () => {
  test.use({ storageState: DUENA });
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('si falla, el error va solo y lo elegido se queda', async ({ page, context }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Rocío C.', 'Rocío');
    await h.getByRole('radio', { name: /^Se le regresa/ }).click();
    await h.getByRole('radio', { name: 'Cortesía' }).click();
    await context.setOffline(true);
    await h.getByRole('button', { name: 'Sí, cancelar y regresársela' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    await expect(h.getByText('Le avisamos a Rocío en su app y por correo.')).toHaveCount(0);
    await expect(h.getByRole('radio', { name: /^Se le regresa/ })).toBeChecked();
    await expect(h.getByRole('radio', { name: 'Cortesía' })).toBeChecked();
    await context.setOffline(false);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(h).toBeHidden();
  });

  test('tarde: «Se le regresa» pide por qué en el lugar de a quién pasa su lugar', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Ana C.', 'Ana');
    await expect(h.getByText(/^Su clase empieza en .+\. Tú decides qué pasa con ella\.$/)).toBeVisible();
    await expect(h.getByRole('radio', { name: /^Se le descuenta/ })).toBeChecked();
    await expect(h.getByText('Su lugar pasa a Lola, primera en espera.')).toBeVisible();
    await h.getByRole('radio', { name: /^Se le regresa/ }).click();
    await expect(h.getByText('Su lugar pasa a Lola, primera en espera.')).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Elige por qué' })).toBeDisabled();
    await revisarAccesibilidad(page);
    await h.getByRole('radio', { name: 'Se enfermó' }).click();
    await h.getByRole('button', { name: 'Sí, cancelar y regresársela' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. Se canceló la reserva de Ana y se le regresó su clase.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
  });

  test('tarde: «Se le descuenta»', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Pía C.', 'Pía');
    await expect(h.getByRole('radio', { name: /^Se le descuenta/ })).toBeChecked();
    await h.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(page.getByText('Listo. Se canceló la reserva de Pía y la clase se le descontó.')).toBeVisible();
  });

  test('Ilimitado: no se le descuenta nada', async ({ page }) => {
    const h = await abrirCancelar(page, datosClases().tarde, 'Ilse C.', 'Ilse');
    await expect(h.getByText('No se le descuenta nada')).toBeVisible();
    await expect(h.getByText('Tiene Ilimitado')).toBeVisible();
    await expect(h.getByRole('radio')).toHaveCount(0);
    await expect(h.getByText(/^Su clase empieza en [^.]+\.$/)).toBeVisible();
    await h.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(page.getByText('Listo. Se canceló la reserva de Ilse.')).toBeVisible();
  });

  test('a tiempo: el aviso y «Listo»', async ({ page }) => {
    const d = datosClases();
    const h = await abrirCancelar(page, d.aTiempo, 'Bety C.', 'Bety');
    await expect(h.getByText('Le avisamos a Bety en su app y por correo.')).toBeVisible();
    await expect(h.getByText(/^Su clase empieza en/)).toHaveCount(0);
    await expect(h.getByRole('radio')).toHaveCount(0);
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. Se canceló la reserva de Bety y se le regresó su clase.')).toBeVisible();
    await expect(lista(page).getByRole('button', { name: /^Bety C\./ })).toHaveCount(0);
  });
});
```

(Rocío y Sara no se cancelan nunca: la clase `tarde` sigue con su lista para B2 y las capturas. Bety es la de `aTiempo`, en el día de `reservar`; B9 usa las de las 9:00 y las 10:00, no la de Bety.)

- [ ] **Paso 10: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-alumna.spec.ts` → FALLA: en celular no aparece el diálogo (la hoja vacía de B2 devuelve `null`); en computadora, «Cancelar reserva» no existe en la lista.

- [ ] **Paso 11: `Circulos` sale de su archivo.** En `src/components/panel/hoja-alumna-clase.tsx` (A7), solo: `function Circulos(` → `export function Circulos(`. Nada más cambia ahí.

- [ ] **Paso 12: La hoja y la alumna en la lista.** `src/app/panel/clases/hoja-alumna.tsx` (reemplaza la vacía de B2; conserva `HojaAlumna` y sus props):

```tsx
'use client';

import { CircleX } from 'lucide-react';
import { useState } from 'react';
import { Forma } from '@/components/panel/forma';
import { Circulos, DetalleAlumnaClase, HojaAlumnaClase, accionesDeAlumna } from '@/components/panel/hoja-alumna-clase';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { alumnaDeLaClaseAction } from './actions';
import { CancelarReserva } from './cancelar-reserva';
import { useContextoDeClases, useHojasDeClases, type PropsDeHoja } from './contexto';

/**
 * La alumna desde la clase en celular (bloque 1, p5): su hoja (A7) y, dentro, el paso de cancelar su reserva. En
 * computadora la lista la abre en su lugar (`AlumnaEnLaLista`), no encima, y de ahí se abre esta con `paso`: solo el cuadro
 * de cancelar o de cambiarla. Va aquí y no en el renglón para que conserve lo suyo mientras esté abierta: al cancelar, al
 * cambiarla o si A8 refresca tras un corte, la reserva vieja ya no está en la clase y su renglón desaparece con todo adentro.
 */
export function HojaAlumna({ hoja, open, onOpenChange }: PropsDeHoja<'alumna'>) {
  const { permisos } = useContextoDeClases();
  if (hoja.paso) {
    const { cual, datos } = hoja.paso;
    const { Cambiarla } = ENTRADAS_ALUMNAS;
    const pila = hoja.reserva.alumna.name;
    const cerrar = () => onOpenChange(false);
    return (
      <HojaD33
        open={open}
        onOpenChange={onOpenChange}
        icono={<CircleX />}
        // «Cambiarla» pone su propio encabezado (`CambiaEncabezado`), como en la hoja del celular.
        titulo={cual === 'cambiar' ? `${pila} ${hoja.reserva.alumna.lastName}`.trim() : `¿Cancelar la reserva de ${pila}?`}
        botones={null}
      >
        {cual === 'cancelar' ? (
          <CancelarReserva clase={hoja.clase} reserva={hoja.reserva} alumna={datos} volver={cerrar} cerrar={cerrar} />
        ) : Cambiarla ? (
          <Cambiarla clase={hoja.clase} reserva={hoja.reserva} alumna={datos} volver={cerrar} cerrar={cerrar} />
        ) : null}
      </HojaD33>
    );
  }
  return (
    <HojaAlumnaClase
      open={open}
      onOpenChange={onOpenChange}
      clase={hoja.clase}
      reserva={hoja.reserva}
      permisos={permisos}
      cancelar={(ctx) => <CancelarReserva clase={hoja.clase} reserva={hoja.reserva} alumna={ctx.alumna} volver={ctx.volver} cerrar={ctx.cerrar} />}
    />
  );
}

/**
 * En computadora (bloque 1, p6): la alumna abierta en la lista de la clase, en su cuadro blanco (`.d-al.ab`,
 * p1-linea.css:162-165), con su paquete, su salud, su teléfono y los círculos. «Cancelar reserva» abre el cuadro centrado
 * de cancelar; «Cambiarla», el de Alumnas (A6) cuando exista: los dos en `HojaAlumna`, fuera de la lista.
 */
export function AlumnaEnLaLista({ clase, reserva }: { clase: ClaseEquipo; reserva: ReservaEquipo }) {
  const { permisos } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const [intento, setIntento] = useState(0);
  const lectura = useLectura(`${clase.id}|${reserva.id}|${intento}`, () => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
  const entradas = ENTRADAS_ALUMNAS;
  if (!lectura || lectura.tipo === 'cargando') return <Forma renglones={2} alto={48} className="pt-1" />;
  if (lectura.tipo === 'error') {
    return (
      <div className="flex flex-col items-start gap-1 pt-1">
        <p role="alert" className="mece text-[0.875rem] font-medium text-em">
          {lectura.mensaje}
        </p>
        <Button variant="link" onClick={() => setIntento((n) => n + 1)}>
          Intentar de nuevo
        </Button>
      </div>
    );
  }
  const datos = lectura.datos;
  const pila = reserva.alumna.name;
  // «Cambiarla», solo a tiempo (`datos.puede.cancelar === 'a_tiempo'`): lo decide `accionesDeAlumna` y lo prueba A7 (cambio aceptado 26).
  const acciones = accionesDeAlumna({ datos, attendance: reserva.attendance, hayCancelar: true, puedeCambiar: clase.acceso.reservar && permisos.has('reservas.alumnas'), entradas });
  return (
    <div className="flex flex-col gap-3 pt-1">
      {/* Letra 14 solo aquí, en la lista (p1-linea.css:165; cambio a A7 aprobado el 2026-12-08). */}
      <DetalleAlumnaClase datos={datos} pila={pila} className="lg:text-[0.875rem]" />
      <Circulos
        acciones={acciones}
        alumnaId={datos.alumna.id}
        entradas={entradas}
        alTocar={(a) => {
          if (a !== 'ficha') abrir({ tipo: 'alumna', clase, reserva, paso: { cual: a, datos } });
        }}
      />
    </div>
  );
}
```

- [ ] **Paso 13: La lista la abre en su lugar en computadora.** En `src/app/panel/clases/vista-clase.tsx` (de B5; si su revisión cambió algo, se conserva lo suyo y solo se suma lo marcado «B8»):

1. Imports: sumar `import { isDesktop } from '@/lib/breakpoints';` (no importa nada: llega al navegador) y `import { AlumnaEnLaLista } from './hoja-alumna';`.
2. En `VistaClase`, junto a `const [corrigiendo, setCorrigiendo] = useState(false);`:

```tsx
  // B8: en computadora, la alumna abierta en la lista (una a la vez).
  const [alumnaAbierta, setAlumnaAbierta] = useState<string | null>(null);
```

3. Donde la lista pinta cada `RenglonAlumna`, sumar las dos props:

```tsx
                    abierta={alumnaAbierta === r.id}
                    alAbrir={() => setAlumnaAbierta((x) => (x === r.id ? null : r.id))}
```

4. `RenglonAlumna` completo (lo de B5, `plan-hoy-clases-parte-B1.md` B5 paso 4, más lo de B8). Lo de B5 se conserva tal cual: `textoDeSalud(r.salud)` (lesión y embarazo), `selectOnFocus={false}` en la `Pista`, y `marcaDe`, `nombreCorto` y `textoDeSalud` importados de `@/lib/panel/clases/clase` (ya están; no de `dia`). El `return` de `VistaClase` sigue dentro de `<Entra key={c.id}>` y lee `useContextoDeClases()`: B8 solo suma el `useState` del punto 2 (arriba de los `return` tempranos, junto a `corrigiendo`) y las dos props del punto 3.

```tsx
/**
 * Una alumna en la lista (`d-al`): su lugar (que es la marca, `c-lle`), su nombre, sus marcas y su salud. Al tocarla:
 * en computadora se abre aquí mismo, en su cuadro blanco (`.d-al.ab`, p1-linea.css:162-165; B8); en celular, su hoja.
 */
function RenglonAlumna({ clase: c, reserva: r, numero, corrigiendo, abierta, alAbrir }: { clase: ClaseEquipo; reserva: ReservaEquipo; numero: string; corrigiendo: boolean; abierta: boolean; alAbrir: () => void }) {
  const { abrir } = useHojasDeClases();
  const [marca, ponerMarca] = useOptimistic(marcaDe(r));
  const [, empezar] = useTransition();
  const nombre = nombreCorto(r.alumna);
  const marcar = (mark: 'llego' | 'falta' | 'sin_marcar') =>
    empezar(async () => {
      ponerMarca(mark === 'sin_marcar' ? null : mark);
      const res = await pasarListaAction({ bookingId: r.id, mark });
      if (!res.ok) toast.error(res.message);
    });
  const detalle = [
    marca === 'llego' ? 'Llegó' : marca === 'falta' ? 'Faltó' : null,
    r.marcas.sinClases ? 'Es su última clase' : null,
    r.marcas.venceEseDia ? 'Su paquete vence hoy' : null,
  ].filter(Boolean);
  const salud = textoDeSalud(r.salud);
  return (
    <li
      className={cn(
        'flex min-h-[62px] flex-wrap items-center gap-x-3 rounded-[22px] bg-card py-1 pl-1.5 pr-3 shadow-card lg:min-h-[58px] lg:rounded-none lg:border-t lg:border-hair lg:bg-transparent lg:shadow-none',
        // B8: abierta en computadora, en su cuadro blanco; la de abajo pierde su raya (p1-linea.css:163-164).
        abierta && 'lg:-mx-3.5 lg:my-2 lg:rounded-[1.375rem] lg:border-t-0 lg:bg-surface lg:px-3.5 lg:pt-0.5 lg:pb-3.5 lg:shadow-card lg:[&+li]:border-t-0',
      )}
    >
      {c.acceso.pasarLista && !corrigiendo ? (
        <button
          type="button"
          aria-pressed={marca === 'llego'}
          aria-label={`Marcar a ${nombre}: llegó`}
          onClick={() => marcar(marca === 'llego' ? 'sin_marcar' : 'llego')}
          className={cn('grid size-12 shrink-0 place-items-center rounded-full text-[17px] shadow-[inset_0_0_0_1.5px_rgba(44,44,44,.55)] transition-[transform,background-color,color] duration-200 ease-ui active:scale-95 lg:size-10', marca === 'llego' && 'bg-ink text-paper shadow-none')}
        >
          {numero}
        </button>
      ) : (
        <span aria-hidden className={cn('grid size-12 shrink-0 place-items-center rounded-full text-[17px] shadow-[inset_0_0_0_1.5px_rgba(44,44,44,.55)] lg:size-10', marca === 'llego' && 'bg-ink text-paper shadow-none')}>{numero}</span>
      )}
      <button
        type="button"
        // Solo cuando se abrió en la lista (computadora); en celular abre una hoja y no despliega nada (revisión B8-B9, 8).
        aria-expanded={abierta || undefined}
        // B8: computadora, aquí mismo; celular, su hoja.
        onClick={() => (isDesktop() ? alAbrir() : abrir({ tipo: 'alumna', clase: c, reserva: r }))}
        className="flex min-w-0 flex-1 flex-col items-start text-left"
      >
        <b className="text-[17px] font-medium lg:text-[16px]">{nombre}</b>
        {detalle.length > 0 && <em className="text-[14px] not-italic text-muted-foreground">{detalle.join(' · ')}</em>}
        {salud && (
          <span className="flex items-center gap-1.5 text-[14px]"><HeartPulse aria-hidden className="size-4 text-em" />{salud}</span>
        )}
      </button>
      {corrigiendo && (
        // Sin `selectOnFocus`: mover las flechas no marca (cada marca llama a `pasarListaAction`); Espacio o Enter eligen.
        <Pista label={`Marca de ${nombre}`} selectOnFocus={false} options={[{ value: 'llego', label: 'Llegó' }, { value: 'falta', label: 'Faltó' }] as const} value={marca} onChange={(v) => marcar(v)} />
      )}
      {/* B8: lo de la alumna, a todo lo ancho bajo su renglón (b1-fi, `flex-basis` 100 %); solo en computadora, y entra (D-47; `luma-entra`, 3.1). */}
      {abierta ? (
        <div className="hidden basis-full lg:block motion-safe:animate-[luma-entra_.22s_var(--e-ui)]">
          <AlumnaEnLaLista clase={c} reserva={r} />
        </div>
      ) : null}
    </li>
  );
}
```

Si la ventana pasa de computadora a celular con una alumna abierta, su cuadro se esconde (`hidden lg:block`) y el renglón vuelve a abrir la hoja: no se escucha el ancho. Queda `aria-expanded="true"` sobre un cuadro escondido hasta que se vuelva a tocar (duda 33).

- [ ] **Paso 14: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-alumna.spec.ts tests/e2e/clases-clase.spec.ts` → PASAN (marcar y corregir no cambian). Si la prueba de B5 abre a una alumna y espera un diálogo en computadora, se ajusta a «se abre en la lista», con un comentario «B8».

- [ ] **Paso 15: tsc, lint y Vitest.** `P exec tsc --noEmit -p .` · `P lint` · `P test tests/hoja-alumna-clase.test.tsx tests/cancelar-reserva.test.tsx tests/clases-cancelar-reserva.test.ts` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/hoja-alumna.tsx src/app/panel/clases/cancelar-reserva.tsx src/lib/panel/clases/cancelar-reserva.ts` → solo `import type`. `git grep -n "console\." -- src/app/panel/clases/hoja-alumna.tsx src/app/panel/clases/cancelar-reserva.tsx` → nada (la salud no va a ningún registro).

- [ ] **Paso 16: Las capturas.** `tests/e2e/capturas-clases-alumna.spec.ts` (la cabecera y `fotoCon` de `capturas-clases-agregar.spec.ts`, B7 paso 14, con `DUENA`). Ninguna cancela nada: el error pasa sin internet.

```ts
test('la alumna y cancelar su reserva', async ({ page, context }, info) => {
  const d = datosClases();
  const clase = page.locator('[data-vista="clase"]');
  const alumna = (corto: string) => async () => {
    await clase.getByRole('button', { name: new RegExp(`^${corto}`) }).click();
    await expect(page.getByText(/^Le quedan|^Ilimitado/).first()).toBeVisible();
  };
  const cancelar = (corto: string, antes?: () => Promise<void>) => async () => {
    await alumna(corto)();
    await page.getByRole('button', { name: 'Cancelar reserva' }).click();
    await expect(page.getByRole('dialog', { name: /^¿Cancelar la reserva de / })).toBeVisible();
    await antes?.();
  };
  await fotoCon(page, info, enClases({ dia: d.lista.dia, clase: d.lista.id }), 'alumna', alumna('Fany C\\.'));
  await fotoCon(page, info, enClases({ dia: d.aTiempo.dia, clase: d.aTiempo.id }), 'cancelar-a-tiempo', cancelar('Bety C\\.'));
  await fotoCon(page, info, enClases({ dia: d.tarde.dia, clase: d.tarde.id }), 'cancelar-tarde', cancelar('Sara C\\.'));
  await fotoCon(page, info, enClases({ dia: d.tarde.dia, clase: d.tarde.id }), 'cancelar-tarde-regresa', cancelar('Sara C\\.', async () => {
    await page.getByRole('radio', { name: /^Se le regresa/ }).click();
  }));
  await fotoCon(page, info, enClases({ dia: d.tarde.dia, clase: d.tarde.id }), 'cancelar-ilimitado', cancelar('Ilse C\\.'));
  await fotoCon(page, info, enClases({ dia: d.tarde.dia, clase: d.tarde.id }), 'cancelar-error', cancelar('Rocío C\\.', async () => {
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Sí, cancelar su reserva' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await context.setOffline(false);
  }));
});
```

Las capturas corren sobre una base recién preparada (`--project=preparar`), así que Bety e Ilse siguen ahí. Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-alumna.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 17: La comprobación visual.** 390 junto a `alumna-cel` (p5) y `regresa6-cel`; 1024 (menú abierto), 1280 y 1440 junto a `alumna-pc` (p6) y `regresa6-pc`. Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Foto en lugar del ícono (celular) | 64, inicial 24 | `p1-linea.css:142` |
| Lo suyo | 12 entre piezas, 15/1.4; paquete con barra de 6 en arena, lo que queda en carbón; salud con ícono en tierra y «Algo que cuidar.» en 500; teléfono con línea fina arriba y dos botones de 40 con línea fina | `p1-linea.css:143-157` |
| Círculos | columnas iguales; 84 de alto; círculo de 56 (blanco con sombra en celular; marfil con línea fina en computadora); «Cancelar reserva» en `#a23b2d` | `p1-linea.css:158-161`; `libre-d.css:287-292` |
| Abierta en la lista (computadora) | margen `8 −14`, relleno `2 14 14`, radio 22, blanco con sombra; la de abajo sin raya; letra 14 | `p1-linea.css:162-165` |
| Opciones de cancelar tarde | 2 columnas, 8 entre ellas; tarjeta `16 10`, radio 20, blanca con sombra; elegida aro 1.5 carbón; círculo 40 marfil con línea fina → carbón con ícono marfil; 16/500 y 13 secundario | `p1-linea.css:80-88`; `libre-d.css:20` |
| Una sola opción | en renglón, al centro, 14 entre círculo y texto | `p6-linea.css:106` |
| ¿Por qué? | columna con 10; la pista a todo lo ancho, botones 14 con `0 6` | `p6-linea.css:107-109`; pista `p5-v2.css:167-176` |
| Renglones | 14/1.35 secundario, ícono en tierra | `p1-linea.css:43-45` |
| Bajo el título (computadora) | 15/1.4 secundario | `p1-linea.css:15`; `p6-linea.js:325` |
| Botones | celular uno sobre otro; computadora en renglón al revés, 12 | `libre-d.css:610-614` |
| Entrada del motivo | opacidad y 8 px en .22 s | `p6-linea.css:112` |

Renglones de apoyo (D-54), contados: a tiempo, «Su lugar pasa a …» (solo con alguien esperando) y «Le avisamos a …» (les llega a otras: tabla de la sección 3); tarde, los mismos, con «¿Por qué?» o «Regresarle la clase lo decide Gerencia.» en el lugar del primero, y «Ya es tarde…» arriba solo si se hizo tarde con la hoja abierta (cuesta una clase). Bajo el título, solo en computadora. Con error, el error en el lugar de todos. Efectos (D-47): la hoja sube una vez y el paso de cancelar cambia dentro (el título cambia en su lugar); en computadora la alumna se abre en su renglón; la opción elegida cambia su aro y su círculo (.2 s); «¿Por qué?» entra (opacidad y 8 px); la pista da su brinquito; el error se mece; al apretar se hunde (.97); con movimiento reducido, nada. A 1024 con el menú abierto: el cuadro de la alumna cabe sin cortar los botones del teléfono (se corta el número, `truncate`). En el commit: el error va solo (D-54; `alumnaP` lo pone debajo), la pista en lugar de `b1-seg`, y nada más: la letra 14 de la alumna abierta en la lista va con `className` (cambio aceptado 24).

Pasos 1 a 6 de "Cómo se cierra cada tarea de pantalla": `docker ps` antes y `P red panel` en `r-panel-clases` (no en `r-pc-N`) después de traer la tarea (qué capturas cambian y por qué; base nueva solo con OK). «Su lugar pasa a …» solo sale si `ofreceLugar` (B1): el navegador no ve la última hora (la `tarde` está a 2 h); lo cubren las pruebas de Vitest de B1 y del paso 1.

- [ ] **Paso 18: Commit.** `git add src/lib/panel/clases/cancelar-reserva.ts tests/clases-cancelar-reserva.test.ts src/app/panel/clases/cancelar-reserva.tsx tests/cancelar-reserva.test.tsx src/app/panel/clases/hoja-alumna.tsx src/app/panel/clases/vista-clase.tsx src/components/panel/hoja-alumna-clase.tsx tests/e2e/clases-alumna.spec.ts tests/e2e/capturas-clases-alumna.spec.ts` · `git commit -m "Clases: la alumna desde la clase (en computadora se abre en la lista) y cancelar su reserva a tiempo o tarde, con se le descuenta o se le regresa con su motivo y el Ilimitado"`. Revisión en agente aparte (Opus, high), que mira además que la salud solo sale de lo que manda el servidor y no va a ningún `console`.

Al cerrar la tanda B-3 (B4, B7 y B8): navegador completo en `r-panel-clases` (`$env:E2E_PORT='3112'; P test:e2e`), en fila.

---

### Tarea B9: Reservar por una alumna desde Clases

Spec: 6.2 «Reservar por una alumna» (p7 y p8; permiso `reservas.alumnas`; servidor `reservarPorAlumnaAction`). Dibujo: bloque 1, `reservar-cel` y `reservar-pc` (p7 y p8; `p1-linea.js:277-301`). De la parte A: `HojaReservar` y `PasosReservar` (A8; sus textos: «Reservar por una alumna», «¿Para quién?», «Reservar en el lugar N», `textoListo`, `textoGanado`, «Esta clase ya está llena», «A {nombre} no le quedan clases para este día»). De la 2b (`7a19ac2`): `reservarPorAlumnaAction` (`actions.ts:111`), `claseAction` (`:70`). Depende de: B5 («Reservar por una alumna» en la clase) y A8.

Es una envoltura: la hoja de A8 ya hace todo (buscar, el lugar, la clase llena, sin clases, el lugar ganado). Esta tarea la conecta a Clases con sus permisos y prueba los casos con los datos de Clases.

**Files:**
- Modify: `src/app/panel/clases/hoja-reservar-clases.tsx` (llena la vacía de B2)
- Test: `tests/e2e/clases-reservar.spec.ts`, `tests/e2e/capturas-clases-reservar.spec.ts`

- [ ] **Paso 1: La prueba de navegador que falla.** `tests/e2e/clases-reservar.spec.ts`:

```ts
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Reservar por una alumna desde una clase (plan de Hoy y Clases, B9). La hoja es la de A8; aquí se prueba que Clases la
// abre con su clase y sus permisos, y los casos con los datos de Clases. Lo que reserva va solo en computadora.
test.use({ storageState: DUENA });

async function abrirReservar(page: Page, clase: { dia: string; id: string }) {
  await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
  await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Reservar por una alumna' }).click();
  const h = page.getByRole('dialog', { name: 'Reservar por una alumna' });
  await expect(h).toBeVisible();
  return h;
}

async function elegirAlumna(h: Locator, nombre: string) {
  await h.getByRole('searchbox', { name: '¿Para quién?' }).fill(nombre);
  await h.getByRole('button', { name: new RegExp(`^${nombre} Clases`) }).click();
}

test('abre con la clase y busca a la alumna', async ({ page }) => {
  const h = await abrirReservar(page, datosClases().reservar.libre);
  await elegirAlumna(h, 'Rosa');
  await expect(h.getByRole('radio', { name: /, libre$/ }).first()).toBeVisible();
  await expect(h.getByText('Le avisamos a Rosa en su app y por correo.')).toBeVisible();
  await revisarAccesibilidad(page);
  await page.keyboard.press('Escape');
  await expect(h).toBeHidden();
});

test('una clase llena: «Ver las clases de este día»', async ({ page }) => {
  const h = await abrirReservar(page, datosClases().reservar.llena);
  await elegirAlumna(h, 'Rosa');
  await expect(h.getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
  await h.getByRole('button', { name: 'Ver las clases de este día' }).click();
  await expect(page.getByRole('dialog', { name: '¿A qué clase?' })).toBeVisible();
});

test('sin clases: lo dice el título y nada cambia', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'Le pregunta al servidor: solo en computadora.');
  const h = await abrirReservar(page, datosClases().reservar.libre);
  await elegirAlumna(h, 'Nadia');
  await h.getByRole('radio', { name: /, libre$/ }).first().check();
  await h.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
  await expect(h.getByRole('heading', { name: 'A Nadia no le quedan clases para este día' })).toBeVisible();
  await expect(h.getByText('necesita un paquete')).toHaveCount(0);
  await h.getByRole('button', { name: 'Elegir a otra alumna' }).click();
  await expect(h.getByRole('searchbox', { name: '¿Para quién?' })).toBeVisible();
});

test('si alguien toma el lugar mientras tanto: elige otro y queda', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.');
  const d = datosClases();
  const h = await abrirReservar(page, d.reservar.libre);
  await elegirAlumna(h, 'Rosa');
  // Las dos pestañas leen lo mismo: el primer lugar libre es el mismo en las dos.
  await h.getByRole('radio', { name: /, libre$/ }).first().check();
  const otra = await context.newPage();
  const h2 = await abrirReservar(otra, d.reservar.libre);
  await elegirAlumna(h2, 'Elsa');
  await h2.getByRole('radio', { name: /, libre$/ }).first().check();
  const boton2 = h2.getByRole('button', { name: /^Reservar en el lugar \d$/ });
  const numero = (await boton2.textContent())!.match(/\d+/)![0];
  await boton2.click();
  await expect(otra.getByText(`Listo. Elsa quedó en el lugar ${numero} de las 9:00 AM.`)).toBeVisible();
  await otra.close();
  await h.getByRole('button', { name: `Reservar en el lugar ${numero}` }).click();
  await expect(h.getByRole('alert')).toHaveText(`Alguien acaba de tomar el lugar ${numero}. Elige otro.`);
  await h.getByRole('radio', { name: /, libre$/ }).first().check();
  await h.getByRole('button', { name: /^Reservar en el lugar \d$/ }).click();
  await expect(page.getByText(/^Listo\. Rosa quedó en el lugar \d de las 9:00 AM\.$/)).toBeVisible();
});
```

(Los radios libres de la figura terminan en «, libre» (A3). El radio cubre su lugar, transparente: se toca directo, con `check()`, como en `piezas.spec.ts` (A9). No con `h.locator('label', { has: h.getByRole(…) })`: lo de `has` se busca dentro de la `label` y `h` trae la hoja, así que nunca encuentra nada. La hoja de A8 relee la clase tras «lugar ganado»: el lugar tomado ya no sale libre.)

- [ ] **Paso 2: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-reservar.spec.ts` → FALLA: `expect(locator).toBeVisible()` del diálogo «Reservar por una alumna» (la hoja vacía de B2 devuelve `null`).

- [ ] **Paso 3: El código.** `src/app/panel/clases/hoja-reservar-clases.tsx` (reemplaza la vacía de B2):

```tsx
'use client';

import { HojaReservar } from '@/components/panel/hoja-reservar';
import { useContextoDeClases, type PropsDeHoja } from './contexto';

/**
 * Reservar por una alumna desde Clases (bloque 1, p7 y p8; spec 6.2). La hoja es la de A8: desde una clase llega con ella
 * (y su figura); desde el día, solo con el día (elige la clase). Los permisos son los de quien la ve; el servidor los
 * vuelve a revisar (`reservas.alumnas`).
 */
export function HojaReservarClases({ hoja, open, onOpenChange }: PropsDeHoja<'reservar'>) {
  const { permisos } = useContextoDeClases();
  return <HojaReservar open={open} onOpenChange={onOpenChange} dia={hoja.dia} clase={hoja.clase} permisos={permisos} />;
}
```

(Si A8 dejó `HojaReservar` en otra ruta, se importa de ahí: `git grep -n "export function HojaReservar" -- src`.)

- [ ] **Paso 4: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-reservar.spec.ts tests/e2e/clases-clase.spec.ts` → PASAN. `P exec tsc --noEmit -p .` · `P lint`.

- [ ] **Paso 5: Las capturas.** `tests/e2e/capturas-clases-reservar.spec.ts` (cabecera y `fotoCon` de B7 paso 14, con `DUENA`):

```ts
test('reservar por una alumna', async ({ page }, info) => {
  const d = datosClases();
  const abrir = async () => {
    await page.locator('[data-vista="clase"]').getByRole('button', { name: 'Reservar por una alumna' }).click();
    await expect(page.getByRole('dialog', { name: 'Reservar por una alumna' })).toBeVisible();
  };
  const conRosa = async () => {
    await abrir();
    await page.getByRole('searchbox', { name: '¿Para quién?' }).fill('Rosa');
    await page.getByRole('button', { name: /^Rosa Clases/ }).click();
  };
  await fotoCon(page, info, enClases({ dia: d.reservar.dia, clase: d.reservar.libre.id }), 'reservar-buscar', abrir);
  await fotoCon(page, info, enClases({ dia: d.reservar.dia, clase: d.reservar.libre.id }), 'reservar-lugar', async () => {
    await conRosa();
    await page.getByRole('radio', { name: /, libre$/ }).first().check();
  });
  await fotoCon(page, info, enClases({ dia: d.reservar.dia, clase: d.reservar.llena.id }), 'reservar-llena', async () => {
    await conRosa();
    await expect(page.getByRole('heading', { name: 'Esta clase ya está llena' })).toBeVisible();
  });
});
```

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-reservar.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 6: La comprobación visual.** 390 junto a `reservar-cel` (p7) y 1024 (menú abierto), 1280 y 1440 junto a `reservar-pc` (p8). Los valores son los de A8 (ya comparados en el muestrario, A9); aquí solo se mira que en Clases se vea igual: la hoja alta en celular al buscar (`b1-alta`, `p1-linea.css:20`), el boleto con la clase de la vista y la figura grande (`p1-linea.css:29-35, 63-78`). Renglones de apoyo: los de A8, sin sumar ninguno. Si algo no coincide, se arregla en A8 (pieza común) y se dice en el commit. Pasos 1 a 6 de "Cómo se cierra cada tarea de pantalla": `docker ps` antes y `P red panel` en `r-panel-clases` (no en `r-pc-N`) después de traer la tarea (qué capturas cambian y por qué; base nueva solo con OK).

- [ ] **Paso 7: Commit.** `git add src/app/panel/clases/hoja-reservar-clases.tsx tests/e2e/clases-reservar.spec.ts tests/e2e/capturas-clases-reservar.spec.ts` · `git commit -m "Clases: reservar por una alumna desde la clase, con el lugar ganado, la clase llena y la alumna sin clases"`. Revisión en agente aparte (Opus, high).

---

### Tarea B10: Cancelar una clase

Spec: 6.2 «Cancelar una clase» (p9 y p10: «cuántas alumnas tenía, a quiénes se les avisa y el mensaje opcional»; a quién no le llegó el aviso va en Inicio; permiso `clases.cancelar`), 3 (hojas D-33, el error va solo, lo irreversible en `#a23b2d`). Dibujo: bloque 1, `cancelar-cel` y `cancelar-pc` (`cancelarP`, `p1-linea.js:303-316`). De la 3d: `Button` (4.4), `CURVA_UI`, `Entra` (5.1). De la parte A: `HojaD33`, `BoletoClase`, `NumerosGrandes`, `NumeroGrande`, `Pie`, `BotonesHoja`, `avisarListo`, `FiguraLugares` y `lugaresDeClase` (A3). De B7: `textos.ts`. De la 2b (`7a19ac2`): `cancelarClaseAction({ classId, reason })` (`actions.ts:99`; `reason` hasta 140, `motivo` de `src/lib/equipo/sesion.ts`) → `{ returned }`; errores «Esta clase ya estaba cancelada.», «Esta clase ya terminó.» (`src/lib/booking/class-cancel.ts`). Depende de: B5 (el menú de la clase, «Cancelar la clase», que abre `{ tipo: 'cancelar-clase', clase }`) y B7 (`textos.ts`).

**Files:**
- Create: `src/lib/panel/clases/cancelar-clase.ts` (puro)
- Create: `src/app/panel/clases/mensaje.tsx` (`LigaMensaje`, `CampoMensaje`; **lo usa B12**)
- Modify: `src/app/panel/clases/hoja-cancelar-clase.tsx` (llena la vacía de B2)
- Test: `tests/clases-cancelar-clase.test.ts`, `tests/e2e/clases-cancelar-clase.spec.ts`, `tests/e2e/capturas-clases-cancelar-clase.spec.ts`

- [ ] **Paso 1: La prueba que falla.** `tests/clases-cancelar-clase.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { MAX_MENSAJE, alumnasConLugar, contador, textoListoCancelarClase } from '@/lib/panel/clases/cancelar-clase';

const lugar = (status: 'reservada' | 'tomada' | 'falta' | null): LugarEquipo => ({
  reformer: { id: crypto.randomUUID(), number: 1, label: '1' },
  apartado: false,
  reserva: status ? { id: crypto.randomUUID(), alumna: { id: 'a', name: 'Ana', lastName: 'Clases' }, status, attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null } : null,
});

describe('cancelar una clase (spec 6.2; cancelarP)', () => {
  it('cuántas alumnas tienen lugar: reservada, tomada o falta (a todas les regresa la clase y les avisa, class-cancel.ts:84,117-123)', () => {
    const c = { lugares: [lugar('reservada'), lugar('tomada'), lugar(null), lugar('falta')] } as Pick<ClaseEquipo, 'lugares'>;
    expect(alumnasConLugar(c)).toBe(3);
    expect(alumnasConLugar({ lugares: [lugar(null)] })).toBe(0);
  });

  it('el «Listo», con a cuántas se les avisó', () => {
    expect(textoListoCancelarClase('08:00', 2)).toBe('Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.');
    expect(textoListoCancelarClase('13:00', 1)).toBe('Listo. Se canceló la clase de la 1:00 PM y le avisamos a una alumna.');
    expect(textoListoCancelarClase('19:00', 0)).toBe('Listo. Se canceló la clase de las 7:00 PM.');
  });

  it('el mensaje: hasta 140 y su cuenta', () => {
    expect(MAX_MENSAJE).toBe(140);
    expect(contador('')).toBe('0 de 140');
    expect(contador('Una disculpa.')).toBe('13 de 140');
  });
});
```

- [ ] **Paso 2: Correr.** `P test tests/clases-cancelar-clase.test.ts` → FALLA: `Failed to resolve import "@/lib/panel/clases/cancelar-clase"`.

- [ ] **Paso 3: El código puro.** `src/lib/panel/clases/cancelar-clase.ts`:

```ts
import { laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { yLesAvisamos } from './textos';

/* Cancelar una clase (spec 6.2; bloque 1, `cancelarP`). Solo lo que se dice; lo que se cancela lo decide el servidor. */

export const NO_SE_PUDO_CANCELAR_CLASE = 'No se pudo cancelar y nadie recibió aviso. Vuelve a intentar.';
/** Lo que guarda el servidor (`motivo`, `src/lib/equipo/sesion.ts`). */
export const MAX_MENSAJE = 140;
export const contador = (texto: string) => `${[...texto].length} de ${MAX_MENSAJE}`;

/**
 * Las alumnas con lugar en la clase: se quedan sin ella, recuperan su clase y reciben el aviso. `lugares` solo trae las
 * reservas en pie (`HOLDING`: reservada, tomada y falta, `equipo/dia.ts:72`), y el servidor avisa a las tres
 * (`class-cancel.ts:84,117-123`): una clase ya terminada se cancela hasta que acaba el día, con sus reservas ya en
 * `tomada` o `falta`.
 */
export const alumnasConLugar = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.filter((l) => l.reserva !== null).length;

/** «Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.» */
export const textoListoCancelarClase = (time: string, avisadas: number) => `Listo. Se canceló la clase de ${laHora(time)}${yLesAvisamos(avisadas)}.`;
```

`P test tests/clases-cancelar-clase.test.ts` → PASA (3).

- [ ] **Paso 4: La prueba de navegador que falla.** `tests/e2e/clases-cancelar-clase.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Cancelar una clase (plan de Hoy y Clases, B10): la de las 8:00 AM del día `cambios`, con Hilda e Iris. Lo que cancela
// va solo en computadora; primero el error (sin internet), luego de verdad. Todo corre solo en `computadora`: los proyectos
// comparten la base y van en fila (`workers: 1`, `computadora` antes de `telefono`), así que en `telefono` la clase ya
// estaría cancelada. El celular se ve en la primera prueba con `setViewportSize` (regla 7 de B2).
test.use({ storageState: DUENA });

/** Una opción de los tres puntos: en computadora, el menú chico (`menuitem`); en celular, la hoja «La clase de las …» (B5). */
async function opcionDelMenu(page: Page, opcion: string) {
  await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
  await page
    .getByRole('menuitem', { name: opcion })
    .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: opcion }))
    .click();
}

async function abrirCancelar(page: Page, visitar = true) {
  const c = datosClases().cambios.cancelar;
  if (visitar) await visit(page, enClases({ dia: c.dia, clase: c.id }));
  await opcionDelMenu(page, 'Cancelar la clase');
  const h = page.getByRole('dialog', { name: '¿Cancelar esta clase?' });
  await expect(h).toBeVisible();
  return h;
}

test('cuántas se quedan sin clase, el aviso y el mensaje; al volver a abrir, sin lo escrito', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'En `telefono` la clase ya está cancelada; el celular va aquí con setViewportSize.');
  for (const celular of [false, true]) {
    if (celular) await page.setViewportSize({ width: 390, height: 844 });
    const h = await abrirCancelar(page);
    await expect(h.locator('[data-boleto]')).toContainText('8:00 AM');
    await expect(h.getByText('alumnas se quedan sin esta clase')).toBeVisible();
    await expect(h.getByText('Les avisamos en su app y por correo.')).toBeVisible();
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveCount(0);
    await h.getByRole('button', { name: 'Escribirles un mensaje' }).click();
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toBeFocused();
    await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Una disculpa.');
    await expect(h.getByText('13 de 140')).toBeVisible();
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(h).toBeHidden();
    // Sin volver a cargar: la hoja nace de nuevo en cada apertura (`key={vez}` de `HojasDeClasesProvider`, B2).
    await abrirCancelar(page, false);
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveCount(0);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
    await expect(h).toBeHidden();
  }
});

test.describe('de verdad', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('si falla, el error va solo y el mensaje se queda', async ({ page, context }) => {
    const h = await abrirCancelar(page);
    await h.getByRole('button', { name: 'Escribirles un mensaje' }).click();
    await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Una disculpa.');
    await context.setOffline(true);
    await h.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo cancelar y nadie recibió aviso. Vuelve a intentar.');
    await expect(h.getByText('Les avisamos en su app y por correo.')).toHaveCount(0);
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveValue('Una disculpa.');
    await context.setOffline(false);
    await h.getByRole('button', { name: 'No, dejarla' }).click();
  });

  test('se cancela, se avisa y la clase lo dice', async ({ page }) => {
    const h = await abrirCancelar(page);
    await h.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(page.locator('[data-vista="clase"]').getByText(/^La canceló /)).toBeVisible();
  });
});
```

- [ ] **Paso 5: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-cancelar-clase.spec.ts` → FALLA: el diálogo «¿Cancelar esta clase?» no aparece.

- [ ] **Paso 6: El mensaje para las alumnas.** `src/app/panel/clases/mensaje.tsx`:

```tsx
'use client';

import { MessageCircle } from 'lucide-react';
import { useId } from 'react';
import { MAX_MENSAJE, contador } from '@/lib/panel/clases/cancelar-clase';

/*
 * El mensaje opcional para las alumnas al cancelar o cerrar (bloque 1, `b1campo`, p1-linea.css:55-60; la liga, `b1-lk`).
 * Lo guarda el servidor como motivo (hasta 140, `cancel_reason`). Hoy el aviso `claseCancelada` no lo lleva
 * (`notices.ts:141-147`): enseñar el campo espera el OK del usuario y el cambio de la 2b (ver «Dudas»).
 * La cuenta mide letras, como el servidor (`sesion.ts:75-82`): sin `maxLength`, que cuenta en UTF-16.
 */

/** «Escribirles un mensaje»: abre el campo (sin subrayado fijo en computadora; spec 3, «Palabras»). */
export function LigaMensaje({ alAbrir }: { alAbrir: () => void }) {
  return (
    <button type="button" onClick={alAbrir} className="inline-flex min-h-11 items-center gap-2 self-center text-[0.9375rem] underline decoration-line-2 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-(--em) lg:no-underline lg:hover:underline">
      <MessageCircle aria-hidden className="size-[1.125rem] text-em" strokeWidth={1.8} />
      Escribirles un mensaje
    </button>
  );
}

/** El campo (min 68, `12 16 26`, radio 16, línea fina; la cuenta abajo a la derecha, 12). */
export function CampoMensaje({ etiqueta, valor, alCambiar, enfocar = false }: { etiqueta: string; valor: string; alCambiar: (v: string) => void; enfocar?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.875rem] font-medium">
        {etiqueta}
      </label>
      <span className="relative block">
        <textarea
          id={id}
          value={valor}
          autoFocus={enfocar}
          rows={2}
          aria-describedby={`${id}-cuenta`}
          onChange={(e) => alCambiar([...e.target.value].slice(0, MAX_MENSAJE).join(''))}
          className="block min-h-[4.25rem] w-full resize-none rounded-[1rem] bg-surface px-4 pt-3 pb-[1.625rem] text-[1rem] leading-[1.4] shadow-[inset_0_0_0_1px_var(--line-2)] outline-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--ink)]"
        />
        <span id={`${id}-cuenta`} className="pointer-events-none absolute right-3.5 bottom-2 text-[0.75rem] text-muted-ink">
          {contador(valor)}
        </span>
      </span>
    </div>
  );
}
```

- [ ] **Paso 7: La hoja.** `src/app/panel/clases/hoja-cancelar-clase.tsx` (reemplaza la vacía de B2):

```tsx
'use client';

import { Bell, CalendarX2, RotateCcw, Users } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Entra } from '@/components/kit/entra';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { laHora } from '@/lib/booking/time';
import { NO_SE_PUDO_CANCELAR_CLASE, alumnasConLugar, textoListoCancelarClase } from '@/lib/panel/clases/cancelar-clase';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { intentar, textoDeFallo } from '@/lib/panel/clases/textos';
import { cancelarClaseAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { CampoMensaje, LigaMensaje } from './mensaje';

/**
 * «¿Cancelar esta clase?» (bloque 1, `cancelarP`; spec 6.2): el boleto, cuántas alumnas se quedan sin ella, que se les
 * avisa y el mensaje opcional. Sin alumnas no hay aviso ni mensaje. Sin «Deshacer»: el aviso ya salió.
 * Cada apertura nace de nuevo (`key={vez}` de `HojasDeClasesProvider`, B2): lo escrito y el error de la vez anterior no
 * se pasan; al cerrar baja con lo que tenía.
 */
export function HojaCancelarClase({ hoja, open, onOpenChange }: PropsDeHoja<'cancelar-clase'>) {
  const { ventana } = useContextoDeClases();
  const c = hoja.clase;
  const n = alumnasConLugar(c);
  const [escribir, setEscribir] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const cerrar = () => onOpenChange(false);
  const cancelar = () =>
    empezar(async () => {
      setError(null);
      const r = await intentar(() => cancelarClaseAction({ classId: c.id, reason: mensaje.trim() || undefined }));
      if (r?.ok) {
        // A cuántas les regresó la clase y avisó el servidor (`class-cancel.ts:153`), no el `n` de la vista, que puede ser viejo.
        avisarListo(textoListoCancelarClase(c.time, r.data.returned));
        cerrar();
        return;
      }
      setError(textoDeFallo(r, NO_SE_PUDO_CANCELAR_CLASE));
    });
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<CalendarX2 />}
      titulo="¿Cancelar esta clase?"
      boleto={
        <BoletoClase
          dia={diaDeLaClase(c.localDate, ventana.hoy)}
          hora={c.time}
          coach={c.coach}
          // El renglón de abajo del dibujo: «con Mary Tere · 4 de 5» con la figura (`b1bol(…, 4)`, p1-linea.js:310).
          detalle={
            <>
              <FiguraLugares lugares={lugaresDeClase(c)} tamano="chica" etiqueta={`Clase de ${laHora(c.time)}`} />
              con {c.coach.short} · {c.ocupados} de {c.lugares.length}
            </>
          }
        />
      }
      apoyo={n > 0 ? [<Pie key="aviso" icono={<Bell />}>Les avisamos en su app y por correo.</Pie>] : []}
      secundarias={n > 0 && !escribir ? <LigaMensaje alAbrir={() => setEscribir(true)} /> : null}
      error={error}
      botones={
        <BotonesHoja
          principal={
            // Manda el dibujo (`b1bt('pri')`, carbón, p1-linea.js:312); decidido por el usuario (duda 18): carbón aunque la spec 3 pida lo irreversible en
            // #a23b2d (`variant="destructive"`, 3d). Ver «Dudas».
            <Button onClick={cancelar} loading={guardando}>
              {guardando ? 'Cancelando…' : 'Sí, cancelar la clase'}
            </Button>
          }
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              No, dejarla
            </Button>
          }
        />
      }
    >
      {n > 0 ? (
        <NumerosGrandes>
          <NumeroGrande valor={n} etiqueta={n === 1 ? 'alumna se queda sin esta clase' : 'alumnas se quedan sin esta clase'} icono={<Users />} />
          <NumeroGrande valor={n} etiqueta={n === 1 ? 'reserva se le regresa' : 'reservas se les regresan'} icono={<RotateCcw />} />
        </NumerosGrandes>
      ) : null}
      {/* El campo entra al tocar la liga (D-47; `Entra`, 5.1 de la 3d: con movimiento reducido, nada). */}
      {escribir ? (
        <Entra>
          <CampoMensaje etiqueta="Qué les decimos" valor={mensaje} alCambiar={setMensaje} enfocar />
        </Entra>
      ) : null}
    </HojaD33>
  );
}
```

**El campo del mensaje espera el OK del usuario para enseñarse** (ver «Dudas»): hoy el servidor lo guarda, pero el aviso a las alumnas no lo lleva. Si el usuario dice que no se enseñe hasta que la 2b lo mande en el aviso, se quitan `LigaMensaje` y `CampoMensaje` de esta hoja (y sus pasos en las pruebas y capturas) y `reason` no se manda.

El segundo número dice «reservas se les regresan» y no «clases regresan a sus paquetes» (el dibujo): `ClaseEquipo` no sabe quién trae Ilimitado, y a esa no se le regresa clase. Ver «Dudas».

- [ ] **Paso 8: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-cancelar-clase.spec.ts` → PASAN. `P exec tsc --noEmit -p .` · `P lint` · `P test tests/clases-cancelar-clase.test.ts`.

- [ ] **Paso 9: Las capturas.** `tests/e2e/capturas-clases-cancelar-clase.spec.ts` (cabecera y `fotoCon` de B7 paso 14, con `DUENA`; no cancela nada):

```ts
test('cancelar una clase', async ({ page, context }, info) => {
  const c = datosClases().cambios.cancelar;
  const abrir = async () => {
    await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
    // Computadora: el menú chico; celular: la hoja «La clase de las …» con botones (B5).
    await page
      .getByRole('menuitem', { name: 'Cancelar la clase' })
      .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: 'Cancelar la clase' }))
      .click();
    await expect(page.getByRole('dialog', { name: '¿Cancelar esta clase?' })).toBeVisible();
  };
  const ruta = enClases({ dia: c.dia, clase: c.id });
  await fotoCon(page, info, ruta, 'cancelar-clase', abrir);
  await fotoCon(page, info, ruta, 'cancelar-clase-mensaje', async () => {
    await abrir();
    await page.getByRole('button', { name: 'Escribirles un mensaje' }).click();
    await page.getByRole('textbox', { name: 'Qué les decimos' }).fill('Andrea no puede dar la clase. Una disculpa.');
  });
  await fotoCon(page, info, ruta, 'cancelar-clase-error', async () => {
    await abrir();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await context.setOffline(false);
  });
});
```

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-cancelar-clase.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 10: La comprobación visual.** 390 junto a `cancelar-cel` (p9); 1024 (menú abierto), 1280 y 1440 junto a `cancelar-pc` (p10). Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Ícono y título | 56 blanco con sombra, ícono 26 en tierra; título al centro | `p1-linea.css:13-17` |
| Boleto | blanco con sombra; foto sobre arena; hora en Young Serif; abajo la figura chica y «con Andrea · 2 de 5» | `p1-linea.css:29-35`; `p6-linea.css:6-7`; `p1-linea.js:310` |
| «Sí, cancelar la clase» | carbón, como el dibujo (decidido por el usuario, duda 18; la spec 3 pide `#a23b2d`) | `p1-linea.js:312` |
| Números | dos columnas; número grande en Young Serif, etiqueta 13 secundaria, ícono en tierra | `p1-linea.css:37-41` |
| Renglón del aviso | 14/1.35 secundario, ícono en tierra | `p1-linea.css:43-45` |
| «Escribirles un mensaje» | 15, ícono de 18 en tierra, al centro; subrayado solo en celular | `libre-c.css` (`c-tx`); `p1-linea.css` (`b1-lk`) |
| Campo | min 68, `12 16 26`, radio 16, línea fina `ln2`, 16/1.4; cuenta 12 abajo a la derecha | `p1-linea.css:55-60` |
| Botones | celular uno sobre otro; computadora en renglón al revés, 12 | `libre-d.css:610-614` |

Renglones de apoyo (D-54), contados: uno, «Les avisamos en su app y por correo.» (les llega a otras personas); sin alumnas, ninguno. La liga «Escribirles un mensaje» es secundaria y se va con el error. Con error, el error en su lugar; el mensaje escrito se queda. Efectos (D-47): la hoja sube una vez; el campo entra al tocar la liga (el foco va a él); el error se mece; al apretar se hunde. En el commit: el segundo número cambia de texto (Ilimitado) y el «Listo» es un aviso con texto y no la hoja «La clase quedó cancelada» del dibujo (a quién no le llegó el aviso va en Inicio, spec 6.2).

Pasos 1 a 6 de «Cómo se cierra cada tarea de pantalla»: `docker ps` antes y `P red panel` en `r-panel-clases` (no en `r-pc-N`) después de traer la tarea (qué capturas cambian y por qué; base nueva solo con OK).

- [ ] **Paso 11: Commit.** `git add src/lib/panel/clases/cancelar-clase.ts tests/clases-cancelar-clase.test.ts src/app/panel/clases/mensaje.tsx src/app/panel/clases/hoja-cancelar-clase.tsx tests/e2e/clases-cancelar-clase.spec.ts tests/e2e/capturas-clases-cancelar-clase.spec.ts` · `git commit -m "Clases: cancelar una clase, con cuántas alumnas se quedan sin ella, el aviso, el mensaje opcional y el error que va solo"`. Revisión en agente aparte (Opus, high).

---

### Tarea B11: Mover una clase o cambiar de coach

Spec: 6.2 «Mover una clase o cambiar de coach» (p11 y p12: mover a otra hora del mismo día hasta que empieza, las horas con clase tachadas; cambiar de coach hasta que termina; permisos `clases.mover` y `clases.coach`), 3 («Cambiar de coach», «¿Quién da la clase?»: neutras; la pista; el error va solo). Dibujo: bloque 1, `mover-cel` y `mover-pc` (`moverP`, `p1-linea.js:318-338`). De la 3d: `Button`, `CURVA_UI` (y `motion/react`, para el «a» del cuadro de → a). De B10: `alumnasConLugar` (`cancelar-clase.ts`, pasos 1 a 3). De la parte A: `HojaD33`, `BoletoClase`, `Pie`, `BotonesHoja`, `avisarListo`, `Forma`, `useLectura`. De B7: `textos.ts`, `elegir.tsx` (`useRejilla`, `PastillaHora`, `TarjetaCoach`, `Etiqueta`, `columnas`), `NoSeLeyo` con `salir` y `agregar.ts` (`textoDa`). De la 2b (`7a19ac2`): `moverClaseAction({ classId, time })` (`actions.ts:105`) → `{ notified }`, `cambiarCoachAction({ classId, coachId })` (`:108`) → `{ notified }`, `diaAction(date)` (`:67`) → `ClaseEquipo[]`; errores «A esa hora ya hay otra clase.», «Elige una hora distinta.», «Esa hora ya pasó.», «Esta clase ya empezó.» (`src/lib/booking/class-move.ts`), «Ya es su coach.», «{Coach} ya da otra clase a esa hora.», «Esta clase ya terminó.» (`class-move.ts:206-230`); `chocaEnElDia` y `HORAS_PARA_ABRIR` (`src/lib/booking/huecos.ts:14-23`). Depende de: B5 (el menú de la clase: «Mover la clase» abre `{ tipo: 'mover', clase }` y «Cambiar de coach», `{ tipo: 'coach', clase }`), B7 (`textos.ts`, `elegir.tsx`, `agregar.ts`) y **B10 pasos 1-3**: van en la misma tanda (B-4), cada una en su worktree, y B11 importa `alumnasConLugar`; los pasos 1 a 3 de B10 (`cancelar-clase.ts` y su prueba, puros) se unen a `reservas-panel-clases` y B11 los trae a su worktree **antes de su paso 10** (si no, su `tsc` falla).

**Decidido (duda 26, 2026-12-08): el menú dice «Mover la clase»**; ya están cambiadas aquí las llamadas que decían `'Cambiar la hora'`: las dos de `desdeElMenu` en `clases-mover.spec.ts` (paso 7: la prueba de mover y «mover: si falla») y las tres de `menu('Cambiar la hora')` en `capturas-clases-mover.spec.ts` (paso 12).

**Falta en el servidor una lectura**: quién puede dar la clase. `cuadroAbrirAction` no sirve (pide `clases.abrir` y no lee días después de lo armado). Esta tarea suma `coachesDeLaClaseAction(classId)` sobre un servicio nuevo, `coachesParaClase` (pide `clases.coach`; solo instructoras sin baja, sin la coach actual y sin las que ya dan otra clase a esa hora, que el servidor rechazaría). Es el único archivo de la 2b que toca esta tarea (cambio aceptado 23; «Qué revisar al cumplirse S1», punto 11).

**Files:**
- Create: `src/lib/equipo/coaches-clase.ts` (servidor)
- Modify: `src/app/panel/clases/actions.ts` (suma `coachesDeLaClaseAction`)
- Create: `src/lib/panel/clases/mover.ts` (puro)
- Modify: `src/app/panel/clases/hoja-mover.tsx` (llena la vacía de B2: `'mover'` y `'coach'`)
- Test: `tests/equipo-coaches-clase.test.ts`, `tests/clases-mover.test.ts`, `tests/e2e/clases-mover.spec.ts`, `tests/e2e/capturas-clases-mover.spec.ts`

- [ ] **Paso 1: La prueba que falla del servidor.** `tests/equipo-coaches-clase.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { teamMember } from '@/db/schema';
import { coachesParaClase } from '@/lib/equipo/coaches-clase';
import { at, makeClass, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

let db: Awaited<ReturnType<typeof createTestDb>>;
let studio: Studio;
const NOW = at('2026-12-01', '07:00');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

const ficha = async (name: string, kind: 'instructora' | 'fundadora' = 'instructora', removedAt: Date | null = null) =>
  (await db.insert(teamMember).values({ name, role: 'Instructora', kind, sortOrder: 2, removedAt }).returning({ id: teamMember.id }))[0].id;

describe('quién puede dar una clase (cambiar de coach)', () => {
  it('las instructoras sin baja, sin la de la clase ni la que ya da otra a esa hora; con lo que dan ese día', async () => {
    const vero = await ficha('Vero');
    const mary = await ficha('Mary Tere');
    const ocupada = await ficha('Andrea Silva Tappan');
    await ficha('Angelia', 'fundadora');
    await ficha('Paola', 'instructora', NOW);
    const clase = await makeClass(db, studio, '2026-12-02', '19:00');
    await makeClass(db, { ...studio, coachId: vero }, '2026-12-02', '08:00');
    await makeClass(db, { ...studio, coachId: ocupada }, '2026-12-02', '19:30');
    const r = await coachesParaClase(db, await makeEquipo(db, 'duena'), clase, NOW);
    expect(r.actual.short).toBe('Gaby');
    expect(r.coaches.map((c) => c.id).sort()).toEqual([mary, vero].sort());
    expect(r.coaches.find((c) => c.id === vero)).toMatchObject({ manana: true, tarde: false });
    expect(r.coaches.find((c) => c.id === mary)).toMatchObject({ manana: false, tarde: false });
  });

  it('pide «Cambiar de coach»', async () => {
    const clase = await makeClass(db, studio, '2026-12-02', '19:00');
    await expect(coachesParaClase(db, await makeEquipo(db, 'recepcion'), clase, NOW)).rejects.toThrow('No tienes permiso');
  });

  it('una clase que no ve no existe', async () => {
    const clase = await makeClass(db, studio, '2026-12-02', '19:00');
    const otra = await ficha('Vero');
    const coach = await makeEquipo(db, 'coach', { coachId: otra, permissions: ['clases.ver_propias', 'clases.coach'] });
    await expect(coachesParaClase(db, coach, clase, NOW)).rejects.toThrow('No encontramos esa clase.');
  });
});
```

(Si la plantilla de `recepcion` trae `clases.coach`, se usa `makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] })`.)

- [ ] **Paso 2: Correr.** `P test tests/equipo-coaches-clase.test.ts` → FALLA: `Failed to resolve import "@/lib/equipo/coaches-clase"`.

- [ ] **Paso 3: El servicio y su acción.** `src/lib/equipo/coaches-clase.ts`:

```ts
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { chocaEnElDia } from '@/lib/booking/huecos';
import { getBookingRules } from '@/lib/booking/rules';
import { studioTime } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { NO_ENCONTRADA, acceso, puede, type Equipo } from './acceso';

/*
 * Quién puede dar una clase, para «¿Quién da la clase?» (bloque 1, `moverP`; spec 6.2). Pide `clases.coach` y que la
 * clase se vea. Solo instructoras sin baja (`changeCoachInTx` rechaza a las demás), sin la que ya la da y sin las que dan
 * otra clase a esa hora (también las rechaza). Con lo que dan ese día, para «Da la mañana». Sin alumnas ni salud.
 */

export type CoachParaClase = CoachView & { manana: boolean; tarde: boolean };
export type CoachesDeLaClase = { actual: CoachView; coaches: CoachParaClase[] };

export async function coachesParaClase(db: DbOrTx, e: Equipo, classId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<CoachesDeLaClase> {
  puede(e, 'clases.coach');
  const [cls] = await db.select().from(classSession).where(eq(classSession.id, classId));
  if (!cls || !acceso(e, cls, now, await getBookingRules(db)).ver) throw new UserFacingError(NO_ENCONTRADA);
  const delDia = await db
    .select({ id: classSession.id, coachId: classSession.coachId, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes })
    .from(classSession)
    .where(and(eq(classSession.localDate, cls.localDate), eq(classSession.status, 'programada')));
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder), asc(teamMember.name), asc(teamMember.id));
  const [actual] = await coachViews(db, [cls.coachId], opts.storage);
  const time = studioTime(cls.startsAt);
  const libres = ids.filter(({ id }) => id !== cls.coachId && !chocaEnElDia(delDia.filter((c) => c.coachId === id && c.id !== cls.id), cls.localDate, time, cls.durationMinutes));
  const vistas = await coachViews(db, libres.map((c) => c.id), opts.storage);
  const da = (id: string, t: 'manana' | 'tarde') => delDia.some((c) => c.coachId === id && turnoDe(studioTime(c.startsAt)) === t);
  return { actual, coaches: vistas.map((c) => ({ ...c, manana: da(c.id, 'manana'), tarde: da(c.id, 'tarde') })) };
}
```

En `src/app/panel/clases/actions.ts` (2b), junto a `cuadroAbrirAction`: sumar `import { coachesParaClase } from '@/lib/equipo/coaches-clase';` y

```ts
/** «¿Quién da la clase?»: las instructoras que pueden darla, con lo que dan ese día, y la que la da (pide `clases.coach`). */
export async function coachesDeLaClaseAction(classId: string) {
  return runEquipoRead(async (e) => coachesParaClase(db, e, entrada(id, classId), new Date()));
}
```

`P test tests/equipo-coaches-clase.test.ts` → PASA (3). Si `coachViews` no regresa en el orden pedido, se ordena con `ids` antes de devolver (la prueba no depende del orden).

- [ ] **Paso 4: La prueba que falla de lo puro.** `tests/clases-mover.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import {
  avisoCoach, avisoMover, horasParaMover, soloEstaVez, subCoach, subMover, textoListoCoach, textoListoMover,
} from '@/lib/panel/clases/mover';

const clase = (id: string, time: string, status: 'programada' | 'cancelada' = 'programada') => ({
  id, localDate: '2026-12-10', time, startsAt: studioInstant('2026-12-10', time), durationMinutes: 50, status,
});
const seis = clase('seis', '18:00');

describe('mover una clase (spec 6.2; moverP)', () => {
  it('las demás horas del día que vienen (las que ya pasaron no salen, como `moverP`); tachadas las que chocan con otra clase', () => {
    const horas = horasParaMover(seis, [seis, clase('siete', '19:00'), clase('diez', '10:00', 'cancelada')], studioInstant('2026-12-10', '09:30'));
    expect(horas.map((h) => h.time)).not.toContain('18:00');
    expect(horas.map((h) => h.time)).not.toContain('08:00'); // ya pasó: no sale
    expect(horas).toHaveLength(11); // 10:00 a 21:00, sin la 6:00 PM
    expect(horas.find((h) => h.time === '19:00')).toMatchObject({ libre: false });
    expect(horas.find((h) => h.time === '17:00')).toMatchObject({ libre: true });
    expect(horas.find((h) => h.time === '10:00')).toMatchObject({ libre: true }); // la cancelada no estorba
    expect(horas.find((h) => h.time === '12:00')).toMatchObject({ libre: true });
  });

  it('renglones y «Listo» de mover', () => {
    expect(subMover('Andrea', 4)).toBe('con Andrea · 4 alumnas');
    expect(subMover('Andrea', 1)).toBe('con Andrea · 1 alumna');
    expect(subMover('Andrea', 0)).toBe('con Andrea');
    expect(avisoMover(0)).toBeNull();
    expect(avisoMover(2)).toBe('Conservan su lugar o cancelan sin costo.');
    expect(textoListoMover('12:00', 0)).toBe('Listo. La clase pasó a las 12:00 PM.');
    expect(textoListoMover('13:00', 4)).toBe('Listo. La clase pasó a la 1:00 PM y les avisamos a las 4 alumnas.');
  });

  it('renglones y «Listo» de cambiar de coach', () => {
    expect(subCoach({ dia: '2026-12-09', hoy: '2026-12-09', time: '19:00', coach: 'Mary Tere' })).toBe('Hoy a las 7:00 PM · la da Mary Tere');
    expect(subCoach({ dia: '2026-12-10', hoy: '2026-12-09', time: '19:00', coach: 'Andrea' })).toBe('El jueves 10 a las 7:00 PM · la da Andrea');
    expect(soloEstaVez('2026-12-09', '2026-12-09', 'Mary Tere')).toBe('Solo por hoy; después sigue Mary Tere.');
    expect(soloEstaVez('2026-12-10', '2026-12-09', 'Andrea')).toBe('Solo esta clase; después sigue Andrea.');
    expect(avisoCoach(4, false)).toBe('Les avisamos a las 4 alumnas; su lugar no cambia.');
    expect(avisoCoach(1, false)).toBe('Le avisamos a su alumna; su lugar no cambia.');
    expect(avisoCoach(4, true)).toBeNull(); // ya empezó: no se avisa (`changeCoachInTx`)
    expect(avisoCoach(0, false)).toBeNull();
    expect(textoListoCoach({ dia: '2026-12-09', hoy: '2026-12-09', time: '19:00', coach: 'Vero', avisadas: 4 })).toBe('Listo. Hoy a las 7:00 PM da la clase Vero. Ya les avisamos.');
    expect(textoListoCoach({ dia: '2026-12-10', hoy: '2026-12-09', time: '19:00', coach: 'Vero', avisadas: 0 })).toBe('Listo. El jueves 10 a las 7:00 PM da la clase Vero.');
  });
});
```

- [ ] **Paso 5: Correr.** `P test tests/clases-mover.test.ts` → FALLA: `Failed to resolve import "@/lib/panel/clases/mover"`.

- [ ] **Paso 6: El código puro.** `src/lib/panel/clases/mover.ts` (verificado en B7 paso 6: `huecos` y `time` llegan al navegador):

```ts
import { HORAS_PARA_ABRIR, chocaEnElDia } from '@/lib/booking/huecos';
import { laHora, studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cuandoEsElDia, yLesAvisamos } from './textos';

/* Mover una clase o cambiar de coach (spec 6.2; bloque 1, `moverP`). Lo que decide de verdad es el servidor. */

export const NO_SE_PUDO_MOVER = 'No se pudo mover. Vuelve a intentar.';
export const NO_SE_PUDO_GUARDAR = 'No se pudo guardar. Vuelve a intentar.';
export const TACHADAS_MOVER = 'Tachadas, las horas que ya tienen clase.';

type ParaMover = Pick<ClaseEquipo, 'id' | 'localDate' | 'time' | 'startsAt' | 'durationMinutes' | 'status'>;
export type HoraParaMover = { time: string; libre: boolean };

/**
 * Las demás horas en punto del día que vienen (6:00 AM a 9:00 PM; las que ya pasaron no salen, como `moverP`,
 * p1-linea.js:333): tachadas solo las que se encimarían con otra clase en pie (un solo salón), que es lo que dice
 * «Tachadas, las horas que ya tienen clase.». Más de cinco: rejilla, no pista (spec 3).
 */
export function horasParaMover(c: ParaMover, delDia: readonly ParaMover[], ahora: Date): HoraParaMover[] {
  const otras = delDia.filter((o) => o.id !== c.id && o.status === 'programada');
  return HORAS_PARA_ABRIR.filter((t) => t !== c.time && studioInstant(c.localDate, t).getTime() > ahora.getTime()).map((time) => ({
    time,
    libre: !chocaEnElDia(otras, c.localDate, time, c.durationMinutes),
  }));
}

const alumnas = (n: number) => `${n} ${n === 1 ? 'alumna' : 'alumnas'}`;
/** Bajo el título de mover, solo en computadora: «con Andrea · 4 alumnas». */
export const subMover = (coach: string, n: number) => (n > 0 ? `con ${coach} · ${alumnas(n)}` : `con ${coach}`);
/** Qué pasa con las alumnas al moverla (les llega a ellas). */
export const avisoMover = (n: number) => (n > 0 ? 'Conservan su lugar o cancelan sin costo.' : null);
export const textoListoMover = (time: string, avisadas: number) => `Listo. La clase pasó a ${laHora(time)}${yLesAvisamos(avisadas)}.`;

type QuienYCuando = { dia: string; hoy: string; time: string; coach: string };
/** Bajo el título de «¿Quién da la clase?», solo en computadora. */
export const subCoach = (p: QuienYCuando) => `${cuandoEsElDia(p.dia, p.hoy)} a ${laHora(p.time)} · la da ${p.coach}`;
/** Evita creer que cambió el horario de siempre. */
export const soloEstaVez = (dia: string, hoy: string, actual: string) => `${dia === hoy ? 'Solo por hoy' : 'Solo esta clase'}; después sigue ${actual}.`;
/** El aviso a las alumnas; ya empezada no se avisa (están en el salón con la suplente). */
export function avisoCoach(n: number, empezo: boolean): string | null {
  if (empezo || n === 0) return null;
  return n === 1 ? 'Le avisamos a su alumna; su lugar no cambia.' : `Les avisamos a las ${n} alumnas; su lugar no cambia.`;
}
export const textoListoCoach = (p: QuienYCuando & { avisadas: number }) =>
  `Listo. ${cuandoEsElDia(p.dia, p.hoy)} a ${laHora(p.time)} da la clase ${p.coach}.${p.avisadas > 0 ? ' Ya les avisamos.' : ''}`;
```

`P test tests/clases-mover.test.ts` → PASA (3).

- [ ] **Paso 7: La prueba de navegador que falla.** `tests/e2e/clases-mover.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { CLASES_E2E, DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Mover una clase y cambiar de coach (plan de Hoy y Clases, B11), en el día `cambios`: la de las 6:00 PM se mueve a las
// 12:00 PM y la de las 7:00 PM pasa a Yuridia (`CLASES_E2E.coachNueva`, ficha sin cuenta). Las dos son de Andrea y sin
// alumnas. Todo corre solo en `computadora`: los proyectos comparten la base y van en fila (`workers: 1`, `computadora`
// antes de `telefono`), así que en `telefono` ya estarían movidas. El celular, con `setViewportSize` (regla 7 de B2).
test.use({ storageState: DUENA });
const nueva = CLASES_E2E.coachNueva;

async function desdeElMenu(page: Page, clase: { dia: string; id: string }, opcion: string, titulo: string) {
  await visit(page, enClases({ dia: clase.dia, clase: clase.id }));
  await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
  // Computadora: el menú chico (`menuitem`); celular: la hoja «La clase de las …» con botones (B5).
  await page
    .getByRole('menuitem', { name: opcion })
    .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: opcion }))
    .click();
  const h = page.getByRole('dialog', { name: titulo });
  await expect(h).toBeVisible();
  await expect(h.getByRole('status')).toHaveCount(0);
  return h;
}

test('mover: las horas del día, la tachada y su renglón', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'En `telefono` ya estaría movida; el celular va aquí con setViewportSize.');
  for (const celular of [false, true]) {
    if (celular) await page.setViewportSize({ width: 390, height: 844 });
    const h = await desdeElMenu(page, datosClases().cambios.mover, 'Mover la clase', 'Mover la clase');
    await expect(h.getByRole('radio', { name: '7:00 PM, ya hay clase' })).toBeDisabled();
    await expect(h.getByRole('radio', { name: '6:00 PM', exact: true })).toHaveCount(0);
    await expect(h.getByText('Tachadas, las horas que ya tienen clase.')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
    await h.getByRole('radio', { name: '12:00 PM', exact: true }).click();
    await expect(h.getByRole('button', { name: 'Mover a las 12:00 PM' })).toBeEnabled();
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'No, dejarla donde está' }).click();
    await expect(h).toBeHidden();
  }
});

test('cambiar de coach: quién puede, lo que dice y el botón con su nombre', async ({ page }, info) => {
  test.skip(info.project.name !== 'computadora', 'En `telefono` ya estaría cambiada; el celular va aquí con setViewportSize.');
  for (const celular of [false, true]) {
    if (celular) await page.setViewportSize({ width: 390, height: 844 });
    const h = await desdeElMenu(page, datosClases().cambios.coach, 'Cambiar de coach', '¿Quién da la clase?');
    await expect(h.getByRole('radio', { name: /^Andrea/ })).toHaveCount(0);
    await expect(h.getByText('Solo esta clase; después sigue Andrea.')).toBeVisible();
    await expect(h.getByRole('button', { name: 'Elige quién la da' })).toBeDisabled();
    await h.getByRole('radio', { name: new RegExp(`^${nueva}, `) }).click();
    await expect(h.getByRole('button', { name: `Dejarle la clase a ${nueva}` })).toBeEnabled();
    // Bajo el título, solo en computadora (D-52).
    if (celular) await expect(h.getByText(/ a las 7:00 PM · la da Andrea$/)).toBeHidden();
    else await expect(h.getByText(/ a las 7:00 PM · la da Andrea$/)).toBeVisible();
    await revisarAccesibilidad(page);
    await h.getByRole('button', { name: 'No, dejarla como está' }).click();
    await expect(h).toBeHidden();
  }
});

test.describe('de verdad', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('mover: si falla, el error va solo y la hora se queda', async ({ page, context }) => {
    const h = await desdeElMenu(page, datosClases().cambios.mover, 'Mover la clase', 'Mover la clase');
    await h.getByRole('radio', { name: '12:00 PM', exact: true }).click();
    await context.setOffline(true);
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo mover. Vuelve a intentar.');
    await expect(h.getByText('Tachadas, las horas que ya tienen clase.')).toHaveCount(0);
    await expect(h.getByRole('radio', { name: '12:00 PM', exact: true })).toBeChecked();
    await context.setOffline(false);
    await h.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText('Listo. La clase pasó a las 12:00 PM.')).toBeVisible();
  });

  test('cambiar de coach: se queda con Yuridia', async ({ page }) => {
    const h = await desdeElMenu(page, datosClases().cambios.coach, 'Cambiar de coach', '¿Quién da la clase?');
    await h.getByRole('radio', { name: new RegExp(`^${nueva}, `) }).click();
    await h.getByRole('button', { name: `Dejarle la clase a ${nueva}` }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. El ${datosClases().cambios.nombre} a las 7:00 PM da la clase ${nueva}.`)).toBeVisible();
    await expect(page.locator('[data-vista="clase"]').getByText(nueva, { exact: true }).first()).toBeVisible();
  });
});
```

- [ ] **Paso 8: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-mover.spec.ts` → FALLA: la hoja vacía de B2 no pinta las horas ni las coaches (el menú ya dice «Cambiar de coach» desde B5).

- [ ] **Paso 9: Traer B10 pasos 1 a 3.** Antes de la hoja: traer `reservas-panel-clases` con `cancelar-clase.ts` de B10 ya unido (`git merge reservas-panel-clases`; `git ls-files src/lib/panel/clases/cancelar-clase.ts` → sale). Sin él, el `tsc` del paso 11 falla.

- [ ] **Paso 10: Las dos hojas.** `src/app/panel/clases/hoja-mover.tsx` (reemplaza la vacía de B2; conserva `HojaMover` y sus props):

```tsx
'use client';

import { ArrowRight, Bell, CalendarDays, Clock, Repeat, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState, useTransition } from 'react';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { laHora, timeLabel } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { CoachesDeLaClase } from '@/lib/equipo/coaches-clase';
import { textoDa } from '@/lib/panel/clases/agregar';
import { alumnasConLugar } from '@/lib/panel/clases/cancelar-clase';
import {
  NO_SE_PUDO_GUARDAR, NO_SE_PUDO_MOVER, TACHADAS_MOVER, avisoCoach, avisoMover, horasParaMover, soloEstaVez, subCoach, subMover,
  textoListoCoach, textoListoMover,
} from '@/lib/panel/clases/mover';
import { cuandoEsElDia, intentar, textoDeFallo } from '@/lib/panel/clases/textos';
import { cambiarCoachAction, coachesDeLaClaseAction, diaAction, moverClaseAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { Etiqueta, PastillaHora, TarjetaCoach, columnas, useRejilla } from './elegir';

/** «Mover la clase» y «Cambiar de coach» (bloque 1, `moverP`; spec 6.2). Una hoja por cada una, con su lectura. */
export function HojaMover({ hoja, open, onOpenChange }: PropsDeHoja<'mover' | 'coach'>) {
  const c = hoja.clase;
  const n = alumnasConLugar(c);
  const [intento, setIntento] = useState(0);
  const esMover = hoja.tipo === 'mover';
  const { ventana } = useContextoDeClases();
  // Mover lee el día (las tachadas); cambiar de coach, quién puede darla. Se lee al abrir: lo de la vista puede ser viejo.
  // La clave no depende de `open`: cada apertura nace de nuevo (`key={vez}` de `HojasDeClasesProvider`, B2) y lee otra
  // vez; al cerrar, baja con lo que leyó (sin el cargando).
  const horas = useLectura(esMover ? `${c.id}|${intento}` : null, () => diaAction(c.localDate));
  const coaches = useLectura(!esMover ? `${c.id}|${intento}` : null, () => coachesDeLaClaseAction(c.id));
  const cerrar = () => onOpenChange(false);
  const lectura = esMover ? horas : coaches;
  const cuerpo =
    !lectura || lectura.tipo === 'cargando' ? (
      <Forma renglones={3} alto={esMover ? 48 : 96} />
    ) : lectura.tipo === 'error' ? (
      <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((x) => x + 1)} salir={esMover ? 'No, dejarla donde está' : 'No, dejarla como está'} alSalir={cerrar} />
    ) : esMover && horas?.tipo === 'lista' ? (
      <Mover clase={c} n={n} delDia={horas.datos} cerrar={cerrar} />
    ) : coaches?.tipo === 'lista' ? (
      <Coach clase={c} n={n} datos={coaches.datos} hoy={ventana.hoy} cerrar={cerrar} />
    ) : null;
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={esMover ? <Clock /> : <Repeat />}
      titulo={esMover ? 'Mover la clase' : '¿Quién da la clase?'}
      bajoTitulo={esMover ? subMover(c.coach.short, n) : subCoach({ dia: c.localDate, hoy: ventana.hoy, time: c.time, coach: c.coach.short })}
      bajoTituloSoloPc
      className={esMover ? undefined : 'lg:w-[min(33.75rem,calc(100vw-2.5rem))]'}
      botones={null}
    >
      {cuerpo}
    </HojaD33>
  );
}

function Mover({ clase: c, n, delDia, cerrar }: { clase: ClaseEquipo; n: number; delDia: ClaseEquipo[]; cerrar: () => void }) {
  const { ventana } = useContextoDeClases();
  // La hora de ahora se toma al leer (en el navegador): las que ya pasaron no salen.
  const [ahora] = useState(() => new Date());
  const quieta = useReducedMotion();
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [pasadas, setPasadas] = useState<ReadonlySet<string>>(() => new Set());
  const horas = horasParaMover(c, delDia, ahora)
    .filter((h) => !pasadas.has(h.time))
    .map((h) => (tomadas.has(h.time) ? { ...h, libre: false } : h));
  const [hora, setHora] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const elegir = (t: string) => {
    setHora(t);
    setError(null);
  };
  const teclas = useRejilla(horas.map((h) => ({ value: h.time, libre: h.libre })), hora, elegir);
  const dia = cuandoEsElDia(c.localDate, ventana.hoy);
  const mover = () => {
    if (!hora) return;
    const time = hora;
    empezar(async () => {
      const r = await intentar(() => moverClaseAction({ classId: c.id, time }));
      if (r?.ok) {
        avisarListo(textoListoMover(time, r.data.notified));
        cerrar();
        return;
      }
      // «A esa hora ya hay otra clase.»: se tacha y se suelta. «Esa hora ya pasó.»: se quita y se suelta.
      if (r && /^A esa hora ya hay otra clase\./.test(r.message)) {
        setTomadas((s) => new Set(s).add(time));
        setHora(null);
      }
      if (r && /^Esa hora ya pasó\./.test(r.message)) {
        setPasadas((s) => new Set(s).add(time));
        setHora(null);
      }
      setError(textoDeFallo(r, NO_SE_PUDO_MOVER));
    });
  };
  const aviso = avisoMover(n);
  return (
    <CuerpoHojaD33
      apoyo={[
        <Pie key="tachadas" icono={<CalendarDays />}>{TACHADAS_MOVER}</Pie>,
        aviso ? <Pie key="aviso" icono={<Users />}>{aviso}</Pie> : null,
      ].filter(Boolean)}
      error={error}
      botones={
        <BotonesHoja
          principal={
            hora ? (
              <Button onClick={mover} loading={guardando}>
                {guardando ? 'Moviendo…' : `Mover a ${laHora(hora)}`}
              </Button>
            ) : (
              <Button disabled>Elige la hora</Button>
            )
          }
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              No, dejarla donde está
            </Button>
          }
        />
      }
    >
      {/* De → a (b1-cam, p1-linea.css:98-104): la de antes tachada, a la mitad. */}
      <div className="flex items-center justify-center gap-[1.125rem] rounded-[1.5rem] bg-surface p-[1.125rem] shadow-card" aria-hidden>
        <span className="flex flex-col items-center opacity-50">
          <em className="text-[0.75rem] font-semibold tracking-[.14em] text-muted-ink uppercase not-italic">{dia}</em>
          <b className="font-heading text-[1.5rem] font-normal line-through decoration-1">{timeLabel(c.time)}</b>
        </span>
        <ArrowRight className="size-5 text-em" />
        <span className="flex flex-col items-center">
          <em className="text-[0.75rem] font-semibold tracking-[.14em] text-muted-ink uppercase not-italic">{dia}</em>
          {/* El «a» cambia en su lugar (D-47); con movimiento reducido, sin efecto. */}
          <motion.b
            key={hora ?? '—'}
            initial={quieta ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: CURVA_UI }}
            className="font-heading text-[1.875rem] font-normal"
          >
            {hora ? timeLabel(hora) : '—'}
          </motion.b>
        </span>
      </div>
      <Etiqueta>Hora nueva</Etiqueta>
      <div role="radiogroup" aria-label="Hora nueva" className="grid grid-cols-4 gap-1.5 lg:grid-cols-6">
        {horas.map((h, i) => (
          <PastillaHora key={h.time} chica time={h.time} libre={h.libre} on={hora === h.time} etiqueta={h.libre ? timeLabel(h.time) : `${timeLabel(h.time)}, ya hay clase`} alElegir={() => elegir(h.time)} teclas={teclas(i)} />
        ))}
      </div>
    </CuerpoHojaD33>
  );
}

function Coach({ clase: c, n, datos, hoy, cerrar }: { clase: ClaseEquipo; n: number; datos: CoachesDeLaClase; hoy: string; cerrar: () => void }) {
  const [ahora] = useState(() => new Date());
  const [elegida, setElegida] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const elegir = (id: string) => {
    setElegida(id);
    setError(null);
  };
  const teclas = useRejilla(datos.coaches.map((x) => ({ value: x.id, libre: true })), elegida, elegir);
  const coach = datos.coaches.find((x) => x.id === elegida) ?? null;
  const aviso = avisoCoach(n, c.startsAt.getTime() <= ahora.getTime());
  const guardar = () => {
    if (!coach) return;
    empezar(async () => {
      const r = await intentar(() => cambiarCoachAction({ classId: c.id, coachId: coach.id }));
      if (r?.ok) {
        avisarListo(textoListoCoach({ dia: c.localDate, hoy, time: c.time, coach: coach.short, avisadas: r.data.notified }));
        cerrar();
        return;
      }
      setError(textoDeFallo(r, NO_SE_PUDO_GUARDAR));
    });
  };
  if (datos.coaches.length === 0) {
    // No es un error (sin `role="alert"` ni meneo de `NoSeLeyo`): un renglón y un solo botón de salir. Texto: ver «Dudas».
    return (
      <CuerpoHojaD33
        apoyo={[<Pie key="nadie" icono={<Users />}>No hay otra coach libre a esa hora.</Pie>]}
        botones={<BotonesHoja principal={<Button variant="outline" onClick={cerrar}>No, dejarla como está</Button>} />}
      />
    );
  }
  return (
    <CuerpoHojaD33
      apoyo={[
        <Pie key="solo" icono={<CalendarDays />}>{soloEstaVez(c.localDate, hoy, datos.actual.short)}</Pie>,
        aviso ? <Pie key="aviso" icono={<Bell />}>{aviso}</Pie> : null,
      ].filter(Boolean)}
      error={error}
      botones={
        <BotonesHoja
          principal={
            coach ? (
              <Button onClick={guardar} loading={guardando}>
                {guardando ? 'Guardando…' : `Dejarle la clase a ${coach.short}`}
              </Button>
            ) : (
              <Button disabled>Elige quién la da</Button>
            )
          }
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              No, dejarla como está
            </Button>
          }
        />
      }
    >
      <div role="radiogroup" aria-label="Quién la da" className="grid gap-2" style={columnas(datos.coaches.length)}>
        {datos.coaches.map((x, i) => {
          const da = textoDa(x.manana && x.tarde ? 'todo' : x.manana ? 'manana' : x.tarde ? 'tarde' : null);
          return (
            <TarjetaCoach key={x.id} coach={x} on={x.id === elegida} etiqueta={`${x.short}, ${da.toLowerCase()}`} alElegir={() => elegir(x.id)} teclas={teclas(i)}>
              <b className="text-[0.9375rem] leading-[1.2] font-medium">{x.short}</b>
              <em className="text-[0.75rem] leading-[1.2] text-muted-ink not-italic">{da}</em>
            </TarjetaCoach>
          );
        })}
      </div>
    </CuerpoHojaD33>
  );
}
```

Sin nadie libre, la hoja dice «No hay otra coach libre a esa hora.» en un renglón de apoyo (no es un error: sin alerta ni meneo) con un solo botón, «No, dejarla como está» (el texto no está en el dibujo: ver «Dudas»). La elección «Solo esta clase / Toda la tarde» del dibujo **no va** en esta tarea: el servidor solo cambia una clase (ver «Dudas»).

- [ ] **Paso 11: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-mover.spec.ts tests/e2e/clases-clase.spec.ts` → PASAN. `P exec tsc --noEmit -p .` · `P lint` · `P test tests/clases-mover.test.ts tests/equipo-coaches-clase.test.ts` · `git grep -n "from '@/lib/equipo" -- src/app/panel/clases/hoja-mover.tsx src/lib/panel/clases/mover.ts` → solo `import type`.

- [ ] **Paso 12: Las capturas.** `tests/e2e/capturas-clases-mover.spec.ts` (cabecera y `fotoCon` de B7 paso 14, con `DUENA` y `CLASES_E2E` en el import de `./helpers`; no guarda nada):

```ts
test('mover una clase y cambiar de coach', async ({ page, context }, info) => {
  const d = datosClases().cambios;
  const menu = (opcion: string) => async () => {
    await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
    // Computadora: el menú chico; celular: la hoja «La clase de las …» con botones (B5).
    await page
      .getByRole('menuitem', { name: opcion })
      .or(page.getByRole('dialog', { name: /^La clase de las? / }).getByRole('button', { name: opcion }))
      .click();
    await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
  };
  const mover = enClases({ dia: d.dia, clase: d.mover.id });
  const coach = enClases({ dia: d.dia, clase: d.coach.id });
  await fotoCon(page, info, mover, 'mover', menu('Mover la clase'));
  await fotoCon(page, info, mover, 'mover-elegida', async () => {
    await menu('Mover la clase')();
    await page.getByRole('radio', { name: '12:00 PM', exact: true }).click();
  });
  await fotoCon(page, info, mover, 'mover-error', async () => {
    await menu('Mover la clase')();
    await page.getByRole('radio', { name: '12:00 PM', exact: true }).click();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Mover a las 12:00 PM' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await context.setOffline(false);
  });
  await fotoCon(page, info, coach, 'coach', menu('Cambiar de coach'));
  await fotoCon(page, info, coach, 'coach-elegida', async () => {
    await menu('Cambiar de coach')();
    await page.getByRole('radio', { name: new RegExp(`^${CLASES_E2E.coachNueva}, `) }).click();
  });
});
```

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-mover.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 13: La comprobación visual.** 390 junto a `mover-cel` (p11) y 1024 (menú abierto), 1280 y 1440 junto a `mover-pc` (p12), en sus dos estados (mover y coach). Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Bajo el título | 15/1.4 secundario (aquí solo en computadora) | `p1-linea.css:15`; `p1-linea.js:327, 333` |
| De → a | 18 entre piezas, relleno 18, radio 24, blanco con sombra (dibujo: arena; blanco por D-44); etiqueta 12/600/.14em; hora 30; la de antes al .5, 24, tachada | `p1-linea.css:98-104`; `p6-linea.css:6-7` |
| Horas | rejilla de 4 (computadora 6), 6 entre ellas; 48 de alto, radio 16, hora 14; tachada sin fondo con línea fina y la hora tachada | `p6-linea.css:49-53`; `p2-linea.css:198-205` |
| Coaches | columnas iguales (hasta 5), 8 entre ellas; tarjeta `12 4`, radio 20; foto 52×68; nombre 15/500; «Da la mañana» 12 secundario; elegida aro 1.5 carbón | `p1-linea.css:112-118, 227` |
| Renglones | 14/1.35 secundario, ícono en tierra; dos seguidos a −8 | `p1-linea.css:43-45` |
| Botones | celular uno sobre otro; computadora en renglón al revés, 12 | `libre-d.css:610-614` |

Renglones de apoyo (D-54), contados. Mover: «Tachadas, las horas que ya tienen clase.» (dice por qué no se elige) y, con alumnas, «Conservan su lugar o cancelan sin costo.» (les llega a ellas). Coach: «Solo por hoy; después sigue …» (evita creer que cambió el horario de siempre) y, con alumnas y sin empezar, el aviso (les llega). Bajo el título, solo en computadora. Con error, el error en su lugar; la hora o la coach elegida se queda. Efectos (D-47): la hoja sube una vez; la hora y la coach elegidas dan su brinquito; el «a» del cuadro de → a cambia en su lugar; el error se mece; al apretar se hunde. En el commit: horas en rejilla y no en pista (hasta 15 opciones; spec 3; las que ya pasaron no salen, como `moverP`), sin el campo «Día» del dibujo (spec 6.2: otra hora del mismo día), sin «Toda la tarde» (servidor), el cuadro de → a en blanco (D-44) y los renglones bajo el título solo en computadora. Las coaches del día `cambios` suman a Yuridia (`coachNueva`, B2: `coachesParaClase` no mira `visible`): la rejilla tiene una columna más que el dibujo; ninguna prueba cuenta las coaches.

Pasos 1 a 6 de «Cómo se cierra cada tarea de pantalla»: `docker ps` antes y `P red panel` en `r-panel-clases` (no en `r-pc-N`) después de traer la tarea (qué capturas cambian y por qué; base nueva solo con OK).

- [ ] **Paso 14: Commit.** `git add src/lib/equipo/coaches-clase.ts src/app/panel/clases/actions.ts tests/equipo-coaches-clase.test.ts src/lib/panel/clases/mover.ts tests/clases-mover.test.ts src/app/panel/clases/hoja-mover.tsx tests/e2e/clases-mover.spec.ts tests/e2e/capturas-clases-mover.spec.ts` · `git commit -m "Clases: mover una clase a otra hora del día y cambiar de coach, con quién puede darla (lectura nueva), las tachadas y el error que va solo"`. Revisión en agente aparte (Opus, high), que mira además la lectura nueva del servidor (permiso, clase que no ve).

- [ ] **Al cerrar la tanda B-4** (B9, B10 y B11 unidas): navegador completo en `r-panel-clases` (`$env:E2E_PORT='3112'; P test:e2e`), en fila.

---

### Tarea B12: Cerrar un día y volver a abrirlo

Spec: 6.2 «Cerrar un día y volver a abrirlo» (p13 y p14: una sola pregunta, todo el día, la mañana o la tarde; qué va a pasar; el mensaje; las que se cancelan tachadas; solo las que no han empezado. Volver a abrir: vacías, sin reservar a nadie, sin avisar; cerrar pide `clases.cancelar` y `clases.ver_todas`; volver a abrir, `clases.abrir`), 3 (la pista para «Todo el día / La mañana / La tarde»; el error va solo). Dibujo: bloque 1, `cerrar-cel` y `cerrar-pc` (`cerrarP`, `p1-linea.js:340-358`); volver a abrir no tiene hoja dibujada (ver «Dudas»). De la 3d: `Pista` (4.2), `Button`. De la parte A: `HojaD33`, `CuerpoHojaD33`, `NumerosGrandes`, `NumeroGrande`, `Pie`, `BotonesHoja`, `avisarListo`, `Forma`, `useLectura`. De B7: `textos.ts`, `NoSeLeyo` con `salir` (`src/components/panel/no-se-leyo.tsx`). De B10: `mensaje.tsx` (`CampoMensaje`), `alumnasConLugar`. De la 2b (`7a19ac2`): `cerrarDiaAction({ date, parte, classIds, reason })` (`actions.ts:102`; con `classIds`, las que se enseñaron, como pide la spec 483: si una ya empezó o cambió, el servidor frena con `CLASE_YA_EMPEZO`, «…Carga otra vez el día.», `class-cancel.ts:207-211`) → `{ classes, returned }`; `reabrirAction({ date, parte })` (`:142`) → `{ reabiertas, ocupadas }` (`reabiertas` puede ser 0 sin error si todas chocan, `reabrir.ts:63-80`); `ParteDelDia` (`class-cancel.ts:22`); errores `SIN_CLASES_POR_CANCELAR`, `CLASE_YA_EMPEZO` (`src/lib/booking/class-cancel.ts`), `NADA_QUE_ABRIR` (`src/lib/booking/reabrir.ts`). De B3: «Cerrar este día» abre `{ tipo: 'cerrar-dia', dia }`; «Volver a abrir el día», «Volver a abrir la mañana» y «Volver a abrir la tarde» abren `{ tipo: 'reabrir', dia, parte }`. Depende de: B3, B7 y B10.

**Files:**
- Create: `src/lib/panel/clases/cerrar.ts` (puro)
- Modify: `src/app/panel/clases/hoja-cerrar-dia.tsx` (llena la vacía de B2: `'cerrar-dia'` y `'reabrir'`)
- Test: `tests/clases-cerrar.test.ts`, `tests/e2e/clases-cerrar.spec.ts`, `tests/e2e/capturas-clases-cerrar.spec.ts`

- [ ] **Paso 1: La prueba que falla.** `tests/clases-cerrar.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import {
  OPCIONES_PARTE, botonCerrar, botonReabrir, empezadas, parteQueSeManda, partesParaCerrar, queSeCierra, seCierran, textoListoCerrar,
  textoListoReabrir, tituloCerrar, tituloReabrir, yaEmpezo,
} from '@/lib/panel/clases/cerrar';

const con = (n: number): LugarEquipo[] =>
  Array.from({ length: n }, (_, i) => ({
    reformer: { id: `r${i}`, number: i + 1, label: String(i + 1) },
    apartado: false,
    reserva: { id: `b${i}`, alumna: { id: `a${i}`, name: 'Ana', lastName: 'Clases' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null },
  }));
const clase = (time: string, alumnas = 0, status: 'programada' | 'cancelada' = 'programada') =>
  ({ id: time, localDate: '2026-12-09', time, startsAt: studioInstant('2026-12-09', time), durationMinutes: 50, status, lugares: con(alumnas) }) as unknown as ClaseEquipo;
const dia = [clase('08:00', 2), clase('09:00'), clase('10:00', 0, 'cancelada'), clase('18:00', 1), clase('19:00')];
const a = (t: string) => studioInstant('2026-12-09', t);

describe('cerrar un día (spec 6.2; cerrarP)', () => {
  it('qué se cancela: las que no han empezado, de esa parte', () => {
    expect(seCierran(dia, 'dia', a('07:00')).map((c) => c.time)).toEqual(['08:00', '09:00', '18:00', '19:00']);
    expect(seCierran(dia, 'dia', a('08:10')).map((c) => c.time)).toEqual(['09:00', '18:00', '19:00']);
    expect(seCierran(dia, 'manana', a('07:00')).map((c) => c.time)).toEqual(['08:00', '09:00']);
    expect(seCierran(dia, 'tarde', a('07:00')).map((c) => c.time)).toEqual(['18:00', '19:00']);
    expect(empezadas(dia, 'dia', a('08:10')).map((c) => c.time)).toEqual(['08:00']);
    expect(empezadas(dia, 'tarde', a('08:10'))).toEqual([]);
  });

  it('cuántas y cuántas alumnas', () => {
    expect(queSeCierra(dia, 'dia', a('07:00'))).toEqual({ clases: 4, alumnas: 3 });
    expect(queSeCierra(dia, 'tarde', a('07:00'))).toEqual({ clases: 2, alumnas: 1 });
    expect(queSeCierra(dia, 'manana', a('08:10'))).toEqual({ clases: 1, alumnas: 0 });
  });

  it('la pista solo si hay qué cerrar en la mañana y en la tarde', () => {
    expect(partesParaCerrar(dia, a('07:00'))).toEqual(['dia', 'manana', 'tarde']);
    expect(partesParaCerrar(dia, a('12:00'))).toEqual(['dia']);
    expect(partesParaCerrar([clase('18:00')], a('07:00'))).toEqual(['dia']);
    expect(OPCIONES_PARTE.map((o) => o.label)).toEqual(['Todo el día', 'La mañana', 'La tarde']);
  });

  it('qué parte se manda: «el día» solo si no queda en pie una ya empezada (revisión B2, imp. 3)', () => {
    // A las 12:00 la mañana ya empezó y solo la tarde tiene qué cerrar: se manda «tarde» (si no, B3 esconde la mañana).
    expect(parteQueSeManda(dia, 'dia', a('12:00'))).toBe('tarde');
    // Un día sin empezar, o con un solo turno, sigue cerrándose como «día» (el tropiezo de B3).
    expect(parteQueSeManda(dia, 'dia', a('07:00'))).toBe('dia');
    expect(parteQueSeManda([clase('18:00'), clase('19:00')], 'dia', a('07:00'))).toBe('dia');
    // Con qué cerrar en las dos partes y una ya empezada, la elegida no cambia (duda 19: B3 con el día cerrado).
    expect(parteQueSeManda(dia, 'dia', a('08:10'))).toBe('dia');
    expect(parteQueSeManda(dia, 'manana', a('08:10'))).toBe('manana');
  });

  it('título, botón y el renglón de las que ya empezaron', () => {
    expect(tituloCerrar('2026-12-09', '2026-12-09')).toBe('¿Cerrar hoy, miércoles 9?');
    expect(tituloCerrar('2026-12-10', '2026-12-09')).toBe('¿Cerrar el jueves 10?');
    expect(botonCerrar('dia')).toBe('Sí, cerrar el día');
    expect(botonCerrar('manana')).toBe('Sí, cerrar la mañana');
    expect(yaEmpezo([clase('08:00')])).toBe('La de las 8:00 AM ya empezó: se queda.');
    expect(yaEmpezo([clase('08:00'), clase('09:00')])).toBe('Las que ya empezaron se quedan.');
    expect(yaEmpezo([])).toBeNull();
  });

  it('el «Listo» de cerrar', () => {
    expect(textoListoCerrar({ parte: 'dia', dia: '2026-12-09', hoy: '2026-12-09', avisadas: 3 })).toBe('Listo. Hoy quedó cerrado y les avisamos a las 3 alumnas.');
    expect(textoListoCerrar({ parte: 'dia', dia: '2026-12-10', hoy: '2026-12-09', avisadas: 0 })).toBe('Listo. El jueves 10 quedó cerrado.');
    expect(textoListoCerrar({ parte: 'manana', dia: '2026-12-09', hoy: '2026-12-09', avisadas: 1 })).toBe('Listo. La mañana de hoy quedó cerrada y le avisamos a una alumna.');
    expect(textoListoCerrar({ parte: 'tarde', dia: '2026-12-10', hoy: '2026-12-09', avisadas: 0 })).toBe('Listo. La tarde del jueves 10 quedó cerrada.');
  });

  it('volver a abrir', () => {
    expect(tituloReabrir('dia', '2026-12-09', '2026-12-09')).toBe('¿Volver a abrir hoy?');
    expect(tituloReabrir('dia', '2026-12-10', '2026-12-09')).toBe('¿Volver a abrir el jueves 10?');
    expect(tituloReabrir('manana', '2026-12-10', '2026-12-09')).toBe('¿Volver a abrir la mañana del jueves 10?');
    expect(botonReabrir('tarde')).toBe('Sí, volver a abrir la tarde');
    expect(textoListoReabrir({ parte: 'dia', dia: '2026-12-10', hoy: '2026-12-09', reabiertas: 4, ocupadas: 0 })).toBe('Listo. El jueves 10 vuelve a estar abierto.');
    expect(textoListoReabrir({ parte: 'tarde', dia: '2026-12-09', hoy: '2026-12-09', reabiertas: 1, ocupadas: 1 })).toBe('Listo. La tarde de hoy vuelve a estar abierta. Una clase no se abrió: a esa hora ya hay otra.');
    expect(textoListoReabrir({ parte: 'dia', dia: '2026-12-09', hoy: '2026-12-09', reabiertas: 2, ocupadas: 2 })).toBe('Listo. Hoy vuelve a estar abierto. 2 clases no se abrieron: a esa hora ya hay otra.');
    // Sin error y nada abierto (todas chocan con otra clase, `reabrir.ts:63-80`): no dice «vuelve a estar abierta».
    expect(textoListoReabrir({ parte: 'tarde', dia: '2026-12-09', hoy: '2026-12-09', reabiertas: 0, ocupadas: 2 })).toBe('No se abrió: a esa hora ya hay otra clase.');
  });
});
```

- [ ] **Paso 2: Correr.** `P test tests/clases-cerrar.test.ts` → FALLA: `Failed to resolve import "@/lib/panel/clases/cerrar"`.

- [ ] **Paso 3: El código puro.** `src/lib/panel/clases/cerrar.ts`:

```ts
import type { ParteDelDia } from '@/lib/booking/class-cancel';
import { laHora } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { alumnasConLugar } from './cancelar-clase';
import { elDia } from './dia';
import { cuandoEsElDia, yLesAvisamos } from './textos';

/*
 * Cerrar un día y volver a abrirlo (spec 6.2; bloque 1, `cerrarP`). Aquí se cuenta lo que se cancela para decirlo antes,
 * con las clases que se leyeron al abrir la hoja, y la hoja manda esas mismas (`classIds`): si algo cambió mientras, el
 * servidor frena con «…Carga otra vez el día.» en vez de cerrar otra cosa.
 */

/** El mismo tipo del servidor (`class-cancel.ts:22`; B2 lo repite en `contexto.ts`); `import type` no trae nada del servidor. */
export type Parte = ParteDelDia;
export const OPCIONES_PARTE: readonly { value: Parte; label: string }[] = [
  { value: 'dia', label: 'Todo el día' },
  { value: 'manana', label: 'La mañana' },
  { value: 'tarde', label: 'La tarde' },
];
export const NO_SE_PUDO_CERRAR = 'No se pudo cerrar y nadie recibió aviso. Vuelve a intentar.';
export const NO_SE_PUDO_REABRIR = 'No se pudo volver a abrir. Vuelve a intentar.';
export const VUELVEN_VACIAS = 'Vuelven vacías: a quienes tenían lugar ya se les regresó su clase.';

type Para = Pick<ClaseEquipo, 'time' | 'startsAt' | 'status' | 'lugares'>;
const enLaParte = (c: Para, p: Parte) => p === 'dia' || turnoDe(c.time) === p;
const enPie = (c: Para) => c.status === 'programada';

/** Las que se cancelan: en pie, de esa parte y que no han empezado. */
export const seCierran = <T extends Para>(clases: readonly T[], p: Parte, ahora: Date) =>
  clases.filter((c) => enPie(c) && enLaParte(c, p) && c.startsAt.getTime() > ahora.getTime());
/** Las de esa parte que ya empezaron: se quedan. */
export const empezadas = <T extends Para>(clases: readonly T[], p: Parte, ahora: Date) =>
  clases.filter((c) => enPie(c) && enLaParte(c, p) && c.startsAt.getTime() <= ahora.getTime());

export function queSeCierra(clases: readonly Para[], p: Parte, ahora: Date) {
  const se = seCierran(clases, p, ahora);
  return { clases: se.length, alumnas: se.reduce((n, c) => n + alumnasConLugar(c), 0) };
}

/** La pista sale solo si la mañana y la tarde tienen qué cerrar; si no, se cierra el día (lo que queda). */
export function partesParaCerrar(clases: readonly Para[], ahora: Date): Parte[] {
  const hay = (p: Parte) => seCierran(clases, p, ahora).length > 0;
  return hay('manana') && hay('tarde') ? ['dia', 'manana', 'tarde'] : ['dia'];
}

/**
 * La parte que se le manda al servidor. «El día» guarda `cancel_origen = 'dia'` y B3 pinta entonces «el estudio está
 * cerrado» y nada más: si queda en pie una ya empezada y solo una parte tiene qué cerrar, se manda esa parte para que el
 * día siga enseñando la empezada («ya empezó: se queda»). Con las dos por cerrar, la elegida (duda 19).
 */
export function parteQueSeManda(clases: readonly Para[], elegida: Parte, ahora: Date): Parte {
  if (elegida !== 'dia' || empezadas(clases, 'dia', ahora).length === 0) return elegida;
  const hay = (p: Parte) => seCierran(clases, p, ahora).length > 0;
  if (hay('manana') && !hay('tarde')) return 'manana';
  if (hay('tarde') && !hay('manana')) return 'tarde';
  return 'dia';
}

export const tituloCerrar = (dia: string, hoy: string) => (dia === hoy ? `¿Cerrar hoy, ${elDia(dia)}?` : `¿Cerrar el ${elDia(dia)}?`);
const PARTE = { dia: 'el día', manana: 'la mañana', tarde: 'la tarde' } as const;
export const botonCerrar = (p: Parte) => `Sí, cerrar ${PARTE[p]}`;

/** Dice por qué una clase de esa parte no se tacha. */
export function yaEmpezo(clases: readonly Pick<ClaseEquipo, 'time'>[]): string | null {
  if (clases.length === 0) return null;
  return clases.length === 1 ? `La de ${laHora(clases[0].time)} ya empezó: se queda.` : 'Las que ya empezaron se quedan.';
}

/** «La mañana de hoy», «La tarde del jueves 10». */
const laParte = (p: 'manana' | 'tarde', dia: string, hoy: string) => `${p === 'manana' ? 'La mañana' : 'La tarde'} ${dia === hoy ? 'de hoy' : `del ${elDia(dia)}`}`;

type Cuando = { parte: Parte; dia: string; hoy: string };
export const textoListoCerrar = (q: Cuando & { avisadas: number }) =>
  `Listo. ${q.parte === 'dia' ? `${cuandoEsElDia(q.dia, q.hoy)} quedó cerrado` : `${laParte(q.parte, q.dia, q.hoy)} quedó cerrada`}${yLesAvisamos(q.avisadas)}.`;

export function tituloReabrir(p: Parte, dia: string, hoy: string): string {
  if (p === 'dia') return dia === hoy ? '¿Volver a abrir hoy?' : `¿Volver a abrir el ${elDia(dia)}?`;
  return `¿Volver a abrir ${laParte(p, dia, hoy).replace(/^La/, 'la')}?`;
}
export const botonReabrir = (p: Parte) => `Sí, volver a abrir ${PARTE[p]}`;

export function textoListoReabrir(q: Cuando & { reabiertas: number; ocupadas: number }): string {
  // Sin error y sin nada abierto (todas chocan con otra clase a esa hora): no se dice «vuelve a estar abierta».
  if (q.reabiertas <= 0) return 'No se abrió: a esa hora ya hay otra clase.';
  const base = q.parte === 'dia' ? `Listo. ${cuandoEsElDia(q.dia, q.hoy)} vuelve a estar abierto.` : `Listo. ${laParte(q.parte, q.dia, q.hoy)} vuelve a estar abierta.`;
  if (q.ocupadas <= 0) return base;
  return `${base} ${q.ocupadas === 1 ? 'Una clase no se abrió' : `${q.ocupadas} clases no se abrieron`}: a esa hora ya hay otra.`;
}
```

`P test tests/clases-cerrar.test.ts` → PASA (7). Antes, `git show reservas-2:src/lib/booking/reabrir.ts | grep -n "ocupadas"`: si `ocupadas` cuenta otra cosa (no las que chocan con una clase nueva a esa hora), se cambia la frase al leerlo y se dice en el commit.

- [ ] **Paso 4: La prueba de navegador que falla.** `tests/e2e/clases-cerrar.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, revisarAccesibilidad, visit } from './helpers';

// Cerrar un día y volver a abrirlo (plan de Hoy y Clases, B12), en el día `cerrar`: 8:00 y 9:00 AM, 6:00 y 7:00 PM de
// Andrea, con Juana en la de las 8:00. No toca `cerradoTodo` ni `cerradoTarde` (los usan B3 y sus capturas). Lo que
// guarda va solo en computadora (en fila; `workers: 1` y `computadora` corre antes que `telefono`): después de esto el
// día queda abierto pero sin Juana (volver a abrir deja las clases vacías, `reabrir.ts:14-15`); la prueba de lectura,
// que corre en los dos aparatos, no depende de ella. Lo que depende de Juana va en la primera de «de verdad».
test.use({ storageState: DUENA });

const vista = (page: Page) => page.locator('[data-vista="dia"]');

async function abrirCerrar(page: Page) {
  const d = datosClases().cerrar;
  await visit(page, enClases({ dia: d.dia }));
  await vista(page).getByRole('button', { name: 'Cerrar este día' }).click();
  const h = page.getByRole('dialog', { name: `¿Cerrar el ${d.nombre}?` });
  await expect(h).toBeVisible();
  await expect(h.getByRole('status')).toHaveCount(0);
  return h;
}

test('una sola pregunta: qué se cierra y qué pasa', async ({ page }) => {
  const h = await abrirCerrar(page);
  await expect(h.getByRole('radio', { name: 'Todo el día' })).toBeChecked();
  await expect(h.getByText('clases se cancelan')).toBeVisible();
  // La tarde no tiene alumnas ni antes ni después de «de verdad»: vale en los dos aparatos.
  await h.getByRole('radio', { name: 'La tarde' }).click();
  await expect(h.getByText('alumnas con lugar')).toBeVisible();
  await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveCount(0);
  await expect(h.getByRole('button', { name: 'Sí, cerrar la tarde' })).toBeEnabled();
  await revisarAccesibilidad(page);
  await h.getByRole('button', { name: 'No, dejarlo abierto' }).click();
  await expect(h).toBeHidden();
});

test.describe('de verdad', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'Gasta estado: solo en computadora.'));

  test('con Juana: recupera su clase y sale el mensaje', async ({ page }) => {
    const h = await abrirCerrar(page);
    await expect(h.getByText('alumna recupera su clase')).toBeVisible();
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toBeVisible();
    await h.getByRole('button', { name: 'No, dejarlo abierto' }).click();
    await expect(h).toBeHidden();
  });

  test('si falla, el error va solo y lo elegido se queda', async ({ page, context }) => {
    const h = await abrirCerrar(page);
    await h.getByRole('radio', { name: 'La mañana' }).click();
    await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Mantenimiento.');
    await context.setOffline(true);
    await h.getByRole('button', { name: 'Sí, cerrar la mañana' }).click();
    await expect(h.getByRole('alert')).toHaveText('No se pudo cerrar y nadie recibió aviso. Vuelve a intentar.');
    await expect(h.getByRole('radio', { name: 'La mañana' })).toBeChecked();
    await expect(h.getByRole('textbox', { name: 'Qué les decimos' })).toHaveValue('Mantenimiento.');
    await context.setOffline(false);
    await h.getByRole('button', { name: 'No, dejarlo abierto' }).click();
  });

  test('cerrar la mañana y volver a abrirla', async ({ page }) => {
    const d = datosClases().cerrar;
    const h = await abrirCerrar(page);
    await h.getByRole('radio', { name: 'La mañana' }).click();
    await h.getByRole('textbox', { name: 'Qué les decimos' }).fill('Mantenimiento del estudio. Una disculpa.');
    await h.getByRole('button', { name: 'Sí, cerrar la mañana' }).click();
    await expect(h).toBeHidden();
    await expect(page.getByText(`Listo. La mañana del ${d.nombre} quedó cerrada y le avisamos a una alumna.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(vista(page).getByText('La mañana está cerrada')).toBeVisible();
    await vista(page).getByRole('button', { name: 'Volver a abrir la mañana' }).click();
    const r = page.getByRole('dialog', { name: `¿Volver a abrir la mañana del ${d.nombre}?` });
    await expect(r.getByText('Vuelven vacías: a quienes tenían lugar ya se les regresó su clase.')).toBeVisible();
    await revisarAccesibilidad(page);
    await r.getByRole('button', { name: 'Sí, volver a abrir la mañana' }).click();
    await expect(r).toBeHidden();
    await expect(page.getByText(`Listo. La mañana del ${d.nombre} vuelve a estar abierta.`)).toBeVisible();
    await expect(vista(page).getByText('La mañana está cerrada')).toHaveCount(0);
  });

  test('cerrar todo el día y volver a abrirlo (ya sin alumnas: sin mensaje)', async ({ page }) => {
    const d = datosClases().cerrar;
    const h = await abrirCerrar(page);
    await expect(h.getByText('alumnas con lugar')).toBeVisible();
    await expect(h.getByRole('textbox')).toHaveCount(0);
    await h.getByRole('button', { name: 'Sí, cerrar el día' }).click();
    await expect(page.getByText(`Listo. El ${d.nombre} quedó cerrado.`)).toBeVisible();
    await vista(page).getByRole('button', { name: 'Volver a abrir el día' }).click();
    const r = page.getByRole('dialog', { name: `¿Volver a abrir el ${d.nombre}?` });
    await r.getByRole('button', { name: 'Sí, volver a abrir el día' }).click();
    await expect(page.getByText(`Listo. El ${d.nombre} vuelve a estar abierto.`)).toBeVisible();
    await expect(vista(page).getByRole('button', { name: 'Cerrar este día' })).toBeVisible();
  });
});
```

- [ ] **Paso 5: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-cerrar.spec.ts` → FALLA: el diálogo «¿Cerrar el …?» no aparece (hoja vacía de B2).

- [ ] **Paso 6: Las hojas.** `src/app/panel/clases/hoja-cerrar-dia.tsx` (reemplaza la vacía de B2; conserva `HojaCerrarDia` y sus props):

```tsx
'use client';

import { CalendarX2, Clock, Lock, LockOpen, RotateCcw, Users } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Pista } from '@/components/kit/pista';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { timeLabel } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import {
  NO_SE_PUDO_CERRAR, NO_SE_PUDO_REABRIR, OPCIONES_PARTE, VUELVEN_VACIAS, botonCerrar, botonReabrir, empezadas, parteQueSeManda,
  partesParaCerrar, queSeCierra, seCierran, textoListoCerrar, textoListoReabrir, tituloCerrar, tituloReabrir, yaEmpezo, type Parte,
} from '@/lib/panel/clases/cerrar';
import { intentar, textoDeFallo } from '@/lib/panel/clases/textos';
import { cn } from '@/lib/utils';
import { cerrarDiaAction, diaAction, reabrirAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { CampoMensaje } from './mensaje';

/** «Cerrar este día» y «Volver a abrir…» (bloque 1, `cerrarP`; spec 6.2). */
export function HojaCerrarDia({ hoja, open, onOpenChange }: PropsDeHoja<'cerrar-dia' | 'reabrir'>) {
  return hoja.tipo === 'reabrir' ? (
    <Reabrir dia={hoja.dia} parte={hoja.parte} open={open} onOpenChange={onOpenChange} />
  ) : (
    <Cerrar dia={hoja.dia} open={open} onOpenChange={onOpenChange} />
  );
}

type Abierta = { open: boolean; onOpenChange: (open: boolean) => void };

function Cerrar({ dia, open, onOpenChange }: Abierta & { dia: string }) {
  const { ventana } = useContextoDeClases();
  const [intento, setIntento] = useState(0);
  // Sin `open` en la clave: la hoja renace en cada apertura (`key={vez}`, B2) y, al cerrarse, no vuelve al cargando.
  const lectura = useLectura(`${dia}|${intento}`, () => diaAction(dia));
  const cerrar = () => onOpenChange(false);
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<Lock />} titulo={tituloCerrar(dia, ventana.hoy)} botones={null}>
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={3} alto={48} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir="No, dejarlo abierto" alSalir={cerrar} />
      ) : (
        <Pregunta dia={dia} clases={lectura.datos} cerrar={cerrar} />
      )}
    </HojaD33>
  );
}

function Pregunta({ dia, clases, cerrar }: { dia: string; clases: ClaseEquipo[]; cerrar: () => void }) {
  const { ventana } = useContextoDeClases();
  const [ahora] = useState(() => new Date());
  const partes = partesParaCerrar(clases, ahora);
  const [parte, setParte] = useState<Parte>('dia');
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const cuenta = queSeCierra(clases, parte, ahora);
  const se = new Set(seCierran(clases, parte, ahora).map((c) => c.id));
  const ya = empezadas(clases, parte, ahora);
  const yaIds = new Set(ya.map((c) => c.id));
  const elegir = (p: Parte) => {
    setParte(p);
    setError(null);
  };
  const guardar = () =>
    empezar(async () => {
      setError(null);
      // Las que se enseñaron (spec 483): si una empezó o cambió con la hoja abierta, el servidor frena (`CLASE_YA_EMPEZO`,
      // «…Carga otra vez el día.», que `textoDeFallo` enseña) en vez de cerrar otra cosa. La parte, la que no esconde una
      // ya empezada (`parteQueSeManda`); el «Listo» dice esa misma, la que B3 enseña después.
      const va = parteQueSeManda(clases, parte, ahora);
      const classIds = seCierran(clases, va, ahora).map((c) => c.id);
      const r = await intentar(() => cerrarDiaAction({ date: dia, parte: va, classIds, reason: cuenta.alumnas > 0 ? mensaje.trim() || undefined : undefined }));
      if (r?.ok) {
        avisarListo(textoListoCerrar({ parte: va, dia, hoy: ventana.hoy, avisadas: cuenta.alumnas }));
        cerrar();
        return;
      }
      setError(textoDeFallo(r, NO_SE_PUDO_CERRAR));
    });
  const enPie = clases.filter((c) => c.status === 'programada');
  const turnos = (['manana', 'tarde'] as const).map((t) => ({ t, clases: enPie.filter((c) => turnoDe(c.time) === t) })).filter((x) => x.clases.length > 0);
  const empezo = yaEmpezo(ya);
  return (
    <CuerpoHojaD33
      className="max-lg:gap-3.5"
      apoyo={empezo ? [<Pie key="ya" icono={<Clock />}>{empezo}</Pie>] : []}
      error={error}
      botones={
        <BotonesHoja
          principal={
            // Manda el dibujo (`b1bt('pri')`, carbón); decidido por el usuario (duda 18): carbón aunque la spec 3 pida lo irreversible en #a23b2d (`variant="destructive"`).
            <Button onClick={guardar} loading={guardando} disabled={cuenta.clases === 0}>
              {guardando ? 'Cerrando…' : botonCerrar(parte)}
            </Button>
          }
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              No, dejarlo abierto
            </Button>
          }
        />
      }
    >
      {/* En celular, 14 entre las piezas (`.b1-h:has(.b1-td)`, p1-linea.css:204): el `className` de `CuerpoHojaD33` (cambio a A1 aprobado el 2026-12-08). */}
        {partes.length > 1 ? <Pista options={OPCIONES_PARTE} value={parte} onChange={elegir} disabled={guardando} label="Qué se cierra" className="self-stretch" /> : null}
        {/* El día dibujado: sus clases en pie por turno; las que se cancelan, tachadas; la que ya empezó, con su raya (b1-td).
            El fondo y la línea cambian sin transición (plan madre 55: solo transform y opacity); el tachado es una raya
            `::after` que crece con `scale-x` en 200 ms y, con movimiento reducido, sale de una vez. */}
        <div aria-hidden className="flex justify-center gap-[1.125rem]">
          {turnos.map(({ t, clases: cs }) => (
            <p key={t} className="grid grid-cols-[repeat(3,3rem)] gap-1.5">
              <em className="col-span-full text-center text-[0.75rem] font-semibold tracking-[.14em] text-muted-ink uppercase not-italic">{t === 'manana' ? 'Mañana' : 'Tarde'}</em>
              {cs.map((c) => (
                <i
                  key={c.id}
                  className={cn(
                    'relative grid h-10 place-items-center rounded-[0.875rem] bg-surface text-[0.9375rem] font-medium not-italic shadow-card',
                    'after:absolute after:inset-x-3 after:top-1/2 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-200 after:ease-ui motion-reduce:after:transition-none',
                    se.has(c.id) && 'bg-transparent text-muted-ink shadow-[inset_0_0_0_1px_var(--line-2)] after:scale-x-100',
                    yaIds.has(c.id) && 'shadow-[var(--shadow-card),inset_0_-2.5px_0_var(--em)]',
                  )}
                >
                  {timeLabel(c.time).replace(/ [AP]M$/, '')}
                </i>
              ))}
            </p>
          ))}
        </div>
        {/* En celular, cada número en renglón: número y texto lado a lado, `10 14`, 10 entre ellos y sin ícono
            (`.b1-nf .b1-num`, p1-linea.css:202-203): `enFila` de A1 (cambio aceptado 26; antes, un envoltorio con las mismas clases). */}
        <NumerosGrandes enFila>
          <NumeroGrande valor={cuenta.clases} etiqueta={cuenta.clases === 1 ? 'clase se cancela' : 'clases se cancelan'} icono={<CalendarX2 />} />
          {cuenta.alumnas > 0 ? (
            <NumeroGrande valor={cuenta.alumnas} etiqueta={cuenta.alumnas === 1 ? 'alumna recupera su clase' : 'alumnas recuperan su clase'} icono={<RotateCcw />} />
          ) : (
            <NumeroGrande valor={0} etiqueta="alumnas con lugar" icono={<Users />} />
          )}
        </NumerosGrandes>
        {/* «Qué les decimos», sin prometer que les llega: el servidor guarda el motivo y no lo manda en el aviso (duda 27). */}
        {cuenta.alumnas > 0 ? <CampoMensaje etiqueta="Qué les decimos" valor={mensaje} alCambiar={setMensaje} /> : null}
    </CuerpoHojaD33>
  );
}

/**
 * «¿Volver a abrir…?» (spec 6.2; sin dibujo: la forma de D-33 con lo que dice la spec). Las clases vuelven vacías, sin
 * reservar a nadie ni avisar. Pide `clases.abrir` (el botón de B3 solo sale con él).
 */
function Reabrir({ dia, parte, open, onOpenChange }: Abierta & { dia: string; parte: Parte }) {
  const { ventana } = useContextoDeClases();
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const cerrar = () => onOpenChange(false);
  const guardar = () =>
    empezar(async () => {
      setError(null);
      const r = await intentar(() => reabrirAction({ date: dia, parte }));
      if (r?.ok) {
        avisarListo(textoListoReabrir({ parte, dia, hoy: ventana.hoy, reabiertas: r.data.reabiertas, ocupadas: r.data.ocupadas }));
        cerrar();
        return;
      }
      setError(textoDeFallo(r, NO_SE_PUDO_REABRIR));
    });
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<LockOpen />}
      titulo={tituloReabrir(parte, dia, ventana.hoy)}
      apoyo={[<Pie key="vacias" icono={<Users />}>{VUELVEN_VACIAS}</Pie>]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            // Manda el dibujo (`b1bt('pri')`, carbón); decidido por el usuario (duda 18): carbón aunque la spec 3 pida lo irreversible en #a23b2d (`variant="destructive"`).
            <Button onClick={guardar} loading={guardando}>
              {guardando ? 'Abriendo…' : botonReabrir(parte)}
            </Button>
          }
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              No, dejarlo cerrado
            </Button>
          }
        />
      }
    />
  );
}
```

(Si el valor de la sombra de tarjeta no es `--shadow-card` en el `@theme` de la 3d, se usa el que dé `git grep -n "shadow-card" -- src/app/globals.css`.)

- [ ] **Paso 7: Correr.** `$env:E2E_PORT='3112'; P test:e2e tests/e2e/clases-cerrar.spec.ts tests/e2e/clases-dia.spec.ts` → PASAN (las de B3 siguen: el día `cerrar` queda abierto pero sin Juana, y B3 no lo usa). `P exec tsc --noEmit -p .` · `P lint` · `P test tests/clases-cerrar.test.ts`.

- [ ] **Paso 8: Las capturas.** `tests/e2e/capturas-clases-cerrar.spec.ts` (cabecera y `fotoCon` de B7 paso 14, con `DUENA`; no guarda nada: la hoja de volver a abrir sale sobre `cerradoTodo`, sin apretar):

```ts
test('cerrar un día y volver a abrirlo', async ({ page, context }, info) => {
  const d = datosClases();
  const cerrar = async () => {
    await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Cerrar este día' }).click();
    await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
  };
  const ruta = enClases({ dia: d.cerrar.dia });
  await fotoCon(page, info, ruta, 'cerrar', cerrar);
  await fotoCon(page, info, ruta, 'cerrar-tarde', async () => {
    await cerrar();
    await page.getByRole('radio', { name: 'La tarde' }).click();
  });
  await fotoCon(page, info, ruta, 'cerrar-error', async () => {
    await cerrar();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Sí, cerrar el día' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await context.setOffline(false);
  });
  await fotoCon(page, info, enClases({ dia: d.cerradoTodo.dia }), 'reabrir', async () => {
    await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Volver a abrir el día' }).click();
    await expect(page.getByRole('dialog', { name: /^¿Volver a abrir / })).toBeVisible();
  });
  // Sin internet no guarda: `cerradoTodo` sigue cerrado para B3.
  await fotoCon(page, info, enClases({ dia: d.cerradoTodo.dia }), 'reabrir-error', async () => {
    await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Volver a abrir el día' }).click();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Sí, volver a abrir el día' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await context.setOffline(false);
  });
  // «La de las … ya empezó: se queda.» no se captura: pide un día de hoy con una clase empezada y los datos de Clases
  // no lo traen a una hora fija; se mira en el muestrario de A9 o con `P test:e2e:hora`.
});
```

Correr: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-cerrar.spec.ts --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 9: La comprobación visual.** 390 junto a `cerrar-cel` (p13) y 1024 (menú abierto), 1280 y 1440 junto a `cerrar-pc` (p14). Volver a abrir no tiene dibujo: se mira contra la forma de D-33 (el muestrario de A9). Los valores:

| Pieza | Valor del dibujo | Archivo:renglón |
|---|---|---|
| Ícono y título | candado, 56 blanco con sombra, ícono 26 en tierra; en celular, 14 entre las piezas | `p1-linea.css:13-17, 205` |
| Pista | blanca con línea fina; la elegida en arena con letra carbón (en vez de `b1-seg`) | `p5-v2.css:167-176`; spec 3 |
| El día dibujado | dos grupos con 18 entre ellos; cada uno, 3 columnas de 48 con 6; título 12/600/.14em; pieza de 40, radio 14, 15/500, blanca con sombra; la que se cancela sin fondo, línea fina y tachada; la que ya empezó, raya de 2.5 en tierra abajo; el cambio en .3 s (aquí no: fondo y línea sin transición y el tachado como raya que crece en 200 ms, por la regla de movimiento del plan madre 55) | `p1-linea.css:121-126` |
| Números | en celular en renglón (`10 14`, 10 entre número y texto, sin ícono); en computadora en columna con ícono | `p1-linea.css:37-41, 202-203` |
| Renglón | 14/1.35 secundario, ícono en tierra | `p1-linea.css:43-45` |
| Campo | min 68, `12 16 26`, radio 16, línea fina, 16/1.4; cuenta 12 | `p1-linea.css:55-60` |
| Botones | celular uno sobre otro; computadora en renglón al revés, 12 | `libre-d.css:610-614` |

Renglones de apoyo (D-54), contados. Cerrar: solo «La de las … ya empezó: se queda.» y solo si alguna de esa parte ya empezó (dice por qué no se tacha). **Sin** «No se podrá reservar hasta que lo abras.» del dibujo: el día tachado y «Volver a abrir el día» ya lo dicen (ver «Dudas»). Volver a abrir: uno, «Vuelven vacías…» (evita creer que regresan las reservas). Con error, el error en su lugar; la parte elegida y el mensaje se quedan. Efectos (D-47): la hoja sube una vez; al cambiar la parte, la raya del tachado crece o se encoge en las piezas del día (200 ms, `scale-x`; con movimiento reducido, sin efecto) y los números cambian sin efecto (texto quieto de A1); la pista da su brinquito; el error se mece; al apretar se hunde. En el commit, para la comprobación visual y Fable: la pista en vez de `b1-seg`; sin el renglón del candado; sin pista cuando solo una parte tiene qué cerrar (duda 28: se esconde); la hoja de volver a abrir sin dibujo; «La de las … ya empezó» y el error quedan **debajo** del campo del mensaje (`CuerpoHojaD33` pinta lo de adentro antes del apoyo; el dibujo los pone entre los números y el campo, `p1-linea.js:355-356`); en celular, 14 entre las piezas de adentro pero 16 hasta el apoyo y los botones; la etiqueta del campo es «Qué les decimos», sin «(lo ven las alumnas)» (el servidor no manda el motivo en el aviso, duda 27); y el día de hoy cerrado con una ya empezada se manda como la parte que queda (`parteQueSeManda`).
- [ ] **Paso 10: Commit.** `git add src/lib/panel/clases/cerrar.ts tests/clases-cerrar.test.ts src/app/panel/clases/hoja-cerrar-dia.tsx tests/e2e/clases-cerrar.spec.ts tests/e2e/capturas-clases-cerrar.spec.ts` · `git commit -m "Clases: cerrar el día, la mañana o la tarde con lo que pasa y el mensaje, y volver a abrirlo vacío sin avisar"`. Revisión en agente aparte (Opus, high).

- [ ] **Paso 11: La red y el navegador (al traer B12).** En `r-panel-clases` (no en `r-pc-N`: la red no corre en los worktrees de cada agente), en fila, después de traer B12: `docker ps` (si otra sesión corre su red, esperar o `RED_FILAS=1`; «Cómo se cierra cada tarea de pantalla», paso 6) y `P red panel` → solo los cambios del menú y la barra que dejó B2, ninguno nuevo (B12 solo cambia una hoja que la red no abre); la base nueva no se pide aquí (se pide en B13). B12 es la tanda B-5 sola: al cerrarla, el navegador completo, `$env:E2E_PORT='3112'; P test:e2e`.

---

### Tarea B13: Cierre de Clases

Spec: 3 (accesibilidad, responsivo a 390, 1024, 1280 y 1440), 6.2 (todo Clases). Dibujo: bloques 1 y 6, todas las páginas de Clases. Depende de: B1 a B12 unidas en `reservas-panel-clases`.

**Files:**
- Modify: `tests/e2e/accesibilidad.spec.ts`
- Modify: lo que rompa prender Clases (cada arreglo con un comentario «B13»)
- Create (en `luma-docs`): `research/revisiones/fable-compara-clases-<fecha>.md` (lo escribe Fable)

- [ ] **Paso 1: Clases en la revisión de accesibilidad.** En `tests/e2e/accesibilidad.spec.ts`, al final:

```ts
test.describe('Clases (plan de Hoy y Clases, B13)', () => {
  test.describe('Gerencia', () => {
    test.use({ storageState: DUENA });

    test('el día, una clase y la semana', async ({ page }, info) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.lista.dia }));
      await revisar(page);
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await revisar(page);
      if (info.project.name === 'computadora') {
        await visit(page, enClases({ semana: d.lunes }));
        await revisar(page);
      }
    });

    test('las hojas, abiertas y cerradas sin tocar nada', async ({ page }) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.agregar.dia }));
      await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
      await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
      await revisar(page);
      await page.keyboard.press('Escape');
      await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Cerrar este día' }).click();
      await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
      await revisar(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator(':focus')).toHaveAccessibleName('Cerrar este día');
    });
  });

  test.describe('La coach de Clases', () => {
    test.use({ storageState: COACH_CLASES });
    test('su día y su clase', async ({ page }) => {
      const d = datosClases();
      await visit(page, enClases({ dia: d.lista.dia }));
      await revisar(page);
      await visit(page, enClases({ dia: d.lista.dia, clase: d.lista.id }));
      await revisar(page);
    });
  });
});
```

(Imports a sumar arriba si faltan: `COACH_CLASES`, `datosClases`, `enClases` de `./helpers`; `DUENA` ya está. El archivo importa `revisarAccesibilidad as revisar` (`reservas-2:tests/e2e/accesibilidad.spec.ts:2`): por eso aquí se llama `revisar(page)`. La red no corre `accesibilidad.spec.ts` (`scripts/red.cjs:15,38`): no hace falta ningún `skip`.)

Correr: `$env:E2E_PORT='3112'; P test:e2e tests/e2e/accesibilidad.spec.ts` → PASA. Si axe encuentra algo, se arregla en la pieza (no se apaga la regla) y se dice en el commit.

- [ ] **Paso 2: Todas las pruebas.** En fila (navegador y Postgres no van a la vez):
  1. `P exec tsc --noEmit -p .` · `P lint` · `P test` → todo en verde.
  2. `$env:E2E_PORT='3112'; P test:e2e` → todo el navegador, alumna incluida. Lo que falle por prender Clases (el menú con una entrada más, una prueba que contaba renglones, un dato de Clases que se cruza con otra prueba) se arregla donde está el error, con un comentario «B13: …»; si el arreglo toca una prueba de otra ola, se dice en el commit y en el informe al usuario.
  3. `P test:e2e:hora` → los fallos por hora o día (Docker + libfaketime) se miran uno por uno: Clases depende de «hoy» (la lista abierta, la clase `tarde`).
  4. `P build` → sin errores ni avisos nuevos.

- [ ] **Paso 3: Las redes.** `P red alumna` → **0 cambios** (Clases no cambia nada de la alumna; si cambia algo, es un error: se busca qué dato de Clases se coló, no se acepta la base nueva). Antes de cada una, `docker ps` (si otra sesión corre su red, esperar o `RED_FILAS=1`; «Cómo se cierra cada tarea de pantalla», paso 6); las dos en `r-panel-clases`, en fila. `P red panel` → solo cambian el menú y la barra (sin «Más» mientras Alumnas no exista; B2, paso 16) y, si B2 no pudo evitarlo, `usuarios`, `usuarios-ficha` y `equipo` (B2, paso 12) (`red panel` corre solo `capturas-panel` con `CAPTURAS=1` y sin `CAPTURAS_CLASES`, `scripts/red.cjs:15,38`: las pantallas de Clases no salen ahí); cualquier otra captura cambiada es un error. **La base nueva del panel solo se acepta con el OK del usuario**: se le enseñan las diferencias y se espera.

- [ ] **Paso 3b: Las capturas al día.** Antes del paso 4, en `r-panel-clases` y en fila, se vuelven a sacar todas las de Clases (cada tarea sacó las suyas antes de las uniones y de los arreglos de B13): `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test capturas-clases- --project=preparar --project=telefono --project=computadora`.

- [ ] **Paso 4: La comparación de Fable.** Con el OK del usuario para lanzar a Fable (medium, agente aparte; CLAUDE.md, «Comparar la app con su prototipo»): se le pasan las capturas de `fidelidad/clases/<ancho>/` (B3 a B12, las del paso 3b) y las páginas del dibujo (`node …\herramientas\arma.cjs p1` y `p6`), sin el plan ni las comprobaciones de cada tarea (que no se ancle). Escribe `luma\research\revisiones\fable-compara-clases-<fecha>.md` con lo que no coincide, cada cosa con su captura y su página. Cada punto se arregla en su tarea (un commit por punto, «B13: …») o se anota como decisión con su porqué; los que cambian algo cerrado se le preguntan al usuario.

- [ ] **Paso 5: Lo que queda escrito.** En `luma-docs`: la ola de Clases marcada en `HOJA-DE-RUTA.md` y su punto en `RUTA-EJECUCION-2.md` (fecha y commit), y lo que se aceptó distinto del dibujo, en el LEEME del panel. Antes de subir: `git log --format=%B reservas-2..HEAD | grep -ci claude` → **0**.

- [ ] **Paso 6: Pedir el OK para unir.** Al usuario: qué quedó, qué cambió del dibujo y por qué, las dudas abiertas (las de abajo que sigan), los números de las pruebas y de las redes. **No** se une `reservas-panel-clases` a `reservas-2` sin su OK; tampoco a `main`.

---

## Dudas (con recomendación; se contestan antes de aprobar el plan)

**Para el usuario, parte A** (contestadas el 2026-12-08: el usuario aprobó la parte A con las recomendaciones de las dudas 1 a 10 y 16; las que eran 11 a 15 son de la parte B y pasaron abajo, con número nuevo):

1. **Las piezas esperan a más de la 3d que su paso 3.** La hoja D-33 se monta sobre la `Sheet` con su círculo (3d, **5.1**), y usa la pista (4.2), el «Listo» (4.8), los botones (4.4) y los campos (4.5). La HOJA dice que la 4a espera solo al paso 3. *Recomiendo:* que las piezas esperen al paso 4 unido y a la 5.1, y pedirle a la sesión de la 3d que una la 5.1 en cuanto pase su revisión, sin esperar al resto del paso 5. A5 y A4 tocan archivos que también tocan la 5.13 y la 5.17 (`shell.tsx`, `top-bars.tsx`, `breadcrumbs.tsx`, `use-regresar.ts`, `use-sign-out.ts`): **no las esperan**; el choque se resuelve al unir, conservando lo de la 3d y sumando lo mínimo de este plan.
2. **La clase junto al día, en la misma dirección (`?dia&clase`).** Para la 3d, Clases es una pantalla del menú: sin «dónde estás» en computadora y con campana, sin ✕, en celular. La spec pide «Clases › Martes 8 AM» mientras hay una clase abierta, y la clase de celular es una pantalla hija con ✕. *Recomiendo* la pieza `useHijaAbierta` (A5): la pantalla le avisa al armazón que tiene una hija abierta; sirve también a la ficha junto a la lista de Alumnas. Alternativa: una ruta propia `/panel/clases/<id>` que la dirección del Inicio redirija; es más simple en el armazón, pero cambia lo que dice la spec (lectura 9).
3. **Un muestrario de las piezas que solo existe en las pruebas** (`/panel/muestrario`, con `E2E=1`; afuera, «no existe»), con una página por pieza (`/panel/muestrario/<pieza>`), para ver cada una a 390, 1024, 1280 y 1440 junto al dibujo **en su propia tarea**, antes de su revisión (`CLAUDE.md`), porque aún no hay pantalla que las use. *Recomiendo* sí.
4. **«Vinieron hace poco»** (dibujo, al buscar una alumna): lo que se guarda son las últimas que se abrieron en ese aparato, no las que vinieron. *Recomiendo* «Hace poco».
5. **«Usa 1 clase de su paquete; le quedarán 8.»** (dibujo, al elegir el lugar): la búsqueda no trae su paquete. *Recomiendo* quitarlo (el botón y el «Listo» ya dicen qué pasa). Si lo quieres, B1 suma `quedan` a la búsqueda.
6. **Clase llena: «Anotarla en la lista de espera»** (dibujo): no hay acción para que el equipo la anote. *Recomiendo* «Ver las clases de este día» y «Elegir a otra alumna», y dejar anotarla para cuando el panel tenga la lista de espera.
7. **«Sin clases» se sabe al intentar reservar**, no al buscarla (el dibujo la marca antes). *Recomiendo* así, sin servidor nuevo.
8. **Reservar por una alumna sin «Deshacer»** (el dibujo lo trae; la spec no): deshacer sería cancelarle la reserva y le llegaría el aviso. *Recomiendo* sin «Deshacer».
9. **Lo que no tiene dibujo:** el reformer de la que faltó en la figura de celular (contorno tierra con cruz, como el círculo), el lugar apartado para la lista de espera (como ocupado, con su etiqueta) y el boleto dentro de una lista (foto chica). *Recomiendo* así, y que Fable lo mire al comparar (ola 4a).
10. **El ícono de la hoja «Reservar por una alumna»**: el dibujo no trae círculo y D-33 lo pide. *Recomiendo* el calendario con «+».
16. **El día al reservar desde la ficha** («Reservarle», Alumnas): la spec pone la pista en «el día al reservar», pero no dice cuántos días se ofrecen. *Recomiendo* la pista con los días que pase Alumnas («Lun 23», hasta cinco) y, si son más de cinco (no caben en un renglón), flechas de día anterior y siguiente con el día al centro. Cuántos días ofrece lo decide el plan de Alumnas.

**Para el usuario, parte B** (**contestadas el 2026-12-08**: todas con la recomendación, menos la 18, que va con el dibujo):

17. **«La que sigue» arriba del día** (B3, paso 4b, trae los dos caminos con su código, sus pruebas y sus capturas; era la 11). La spec la deja (6.2, «Agregar una clase»: «ver la lista de la que sigue»), la variante elegida del dibujo es `sigue` y está dibujada en celular y en computadora. *Recomiendo* ponerla, con el puntito «En clase / Ya terminó / Empieza en …» de las tarjetas de hoy (`p1-linea.js:58`).
18. **El color de los botones que no tienen vuelta** («Sí, cancelar la reserva» de B8, «Sí, cancelar la clase» de B10, «Sí, cerrar…» de B12). El dibujo los pinta en carbón; la spec 3 pide lo irreversible en `#a23b2d`. Hoy el plan sigue el dibujo, con un comentario en cada uno. *Recomendaba* `variant="destructive"` en los tres. **Contestada: carbón, como el dibujo** (el usuario, 2026-12-08); el plan ya lo hace así.
19. **Cerrar hoy cuando ya empezó alguna clase** (B3 y B12). El dibujo (`p1-linea.js:347-350`) deja a la vista la clase empezada, con «Hoy quedó cerrado desde las 9:00 AM.» y «Volver a abrir el día» arriba; el plan la esconde y dice «Hoy el estudio está cerrado». *Recomiendo* seguir el dibujo: un cambio a B3 (con `cierre === 'dia'` y alguna clase `programada` a la vista, la lista del día con ese renglón arriba). Mientras no se decida, B12 manda solo la parte que queda (`parteQueSeManda`) y el «Listo» lo dice aunque el botón decía «el día».
20. **En computadora, ¿se abre una clase sola al llegar?** (era la 12). El dibujo enseña la columna de la clase siempre llena. *Recomiendo* no: el día ocupa todo el ancho hasta que se toca una clase (la dirección del Inicio sí abre la suya).
21. **La hora en que se canceló una clase y quién dejó la nota** («La canceló Ximena · 8:40», «la dejó Dani»; era la 13): la lectura no los trae. *Recomiendo* quitarlos (poco texto, D-54). Si los quieres, B1 suma `cancelada.a` y `notaDe` a `ClaseEquipo` (sin migración).
22. **«Las alumnas ven hasta … Lo demás se abre solo…»** en la semana (`b1-wl`; era la 14): cada día que aún no ven ya dice «Se abre el …». *Recomiendo* quitarlo (D-54).
23. **Volver a abrir un día cerrado** pide `clases.abrir`, y cerrarlo `clases.cancelar` (servidor de la 2b; era la 15). *Recomiendo* enseñar «Volver a abrir…» solo a quien tenga `clases.abrir` (hoy, Gerencia).
24. **«Mañana» y «Tarde» en computadora.** El dibujo pone en ancho una sola rejilla sin esos títulos, con «Abrir ya» en su renglón arriba a la derecha (`p6-linea.js:61-64`); el plan deja los turnos en los dos anchos. *Recomiendo* seguir el dibujo en ancho.
25. **Qué dice el «Deshacer» de «Abrir ya toda la semana» si un día ya tenía reservas** (texto nuevo; la spec 11 solo dice que esos días se quedan abiertos). *Recomiendo* «Listo. El viernes 18 se queda abierto: ya tiene reservas.» (con dos o más, «Listo. El jueves 17 y el viernes 18 se quedan abiertos: ya tienen reservas.»). B6 ya lo trae (`textoDeshacerSemana`, con el cambio a A1 aprobado); si prefieres otro texto, solo cambia esa función y su prueba.
26. **«Cambiar la hora» o «Mover la clase» en los tres puntos de la clase.** El dibujo dice «Mover la clase» (`p1-linea.js:99` y `114`) y la spec, «mover»; B5 dice «Cambiar la hora» y la hoja de B11 se titula «Mover la clase». *Recomiendo* «Mover la clase», como el dibujo. Si se acepta, cambian el texto de B5 y, en B11, `desdeElMenu` (dos veces) y `menu('Cambiar la hora')` (tres).
27. **El mensaje de cancelar o cerrar no les llega a las alumnas** (B10, B12): el servidor lo guarda (`cancel_reason`), pero el aviso `claseCancelada` no lo lleva. *Recomiendo:* pedirle a la 2b que el aviso lo lleve, también desde `closeDay` (sin migración; abajo, «Pedidos a otras sesiones»); enseñar el campo con la etiqueta «Qué les decimos», sin «(lo ven las alumnas)», solo cuando el aviso lo lleve; y, si no llega antes de unir Clases, quitar la liga y el campo por ahora.
28. **Esconder la pista «Todo el día / La mañana / La tarde» cuando solo una parte tiene qué cerrar** (B12; el dibujo siempre la enseña). Elegir una parte vacía solo apagaría el botón. *Recomiendo* esconderla y que Fable la mire en la comparación de B13.
29. **«No se abrió: a esa hora ya hay otra clase.»** (B12; texto nuevo): volver a abrir no falla si todas las clases chocan con otra a esa hora (`reabiertas: 0`). *Recomiendo* esa frase.
30. **Volver a abrir con hoja** (B12; la hoja no tiene dibujo). La otra salida, «Volver a abrir» sin hoja con «Listo» y «Deshacer», pide una acción nueva a la 2b (volver a cerrar avisaría otra vez a la coach). *Recomiendo* quedarse con la hoja y que Fable la mire en B13.
31. **`NoSeLeyo` con un solo botón** (B7; cuando el servidor dice qué pasa, como «Este día ya pasó.», reintentar no sirve y solo queda «Mejor no»). No está en el dibujo. *Recomiendo* el botón lleno, porque es lo único que se puede hacer.
32. **El renglón de abajo del boleto de cancelar una clase** («con … · N de M» y la figura chica; B10): se siguió el dibujo. *Recomiendo* dejarlo.
33. **`aria-expanded` cuando la ventana pasa de computadora a celular con una alumna abierta en la lista** (B8): el botón se queda en `true` hasta que se vuelve a tocar. *Recomiendo* dejarlo así (pasa poco y no se ve), sin escuchar el ancho.
34. **«A la que ya llegó no se le cancela», solo en Vitest** (A7 y el servidor): en el navegador, la única «Llegó» está en una clase ya empezada, donde no se ofrece cancelar a nadie. *Recomiendo* dejarlo así; para verlo en el navegador, B2 tendría que preparar una reserva «Llegó» en una clase sin empezar.
35. **«Solo esta clase / Toda la tarde» al cambiar de coach** (B11; está en el dibujo, `moverP`): el servidor cambia una clase a la vez, y hacerlo con varias llamadas desde la pantalla dejaría la tarde a medias si una falla. *Recomiendo* dejarlo fuera de B11 y pedirle a la 2b una acción que cambie la tarde en una sola transacción, con su aviso.
36. **El «Listo» de cancelar una clase** (B10; ni la spec ni el dibujo lo traen). *Recomiendo* «Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.», como los de mover y cerrar; el número sale de lo que regresa el servidor (`returned`).
37. **El segundo número de cancelar una clase** («clases regresan a sus paquetes», B10): `ClaseEquipo` no dice quién trae Ilimitado, y a esa no se le regresa clase. *Recomiendo* «reservas se les regresan», como pone B10. La otra salida es que la 2b sume a `ReservaEquipo` si su paquete es Ilimitado.
38. **«No se podrá reservar hasta que lo abras.»** (cerrar el día, en el dibujo; B12): no está en la tabla de la sección 3, y el día tachado con «Volver a abrir el día» ya lo dice. *Recomiendo* quitarlo (D-54); B12 lo quita.
39. **Los renglones bajo el título de mover y de cambiar de coach** («con Andrea · 4 alumnas», «Hoy a las 7:00 PM · la da Mary Tere»; B11): el dibujo los pone en los dos tamaños. *Recomiendo* solo en computadora, como D-52; B11 así lo hace.
40. **Sin `clases.devolver` no hay cuenta en las pruebas de navegador** (B8): la plantilla de Recepción lo trae. «Regresarle la clase lo decide Gerencia.» queda probado solo con Vitest (`tests/cancelar-reserva.test.tsx`). *Recomiendo* dejarlo así y sumar después una cuenta de prueba sin ese permiso, si quieres verlo en el navegador.
41. **Sin otra coach libre a esa hora** (B11): «¿Quién da la clase?» no tiene qué ofrecer. B11 dice «No hay otra coach libre a esa hora.» como renglón de apoyo (sin alerta, sin meneo, sin «Intentar de nuevo») y un solo botón, «No, dejarla como está». No está en el dibujo ni en la spec. *Recomiendo* ese texto y que lo vea Fable.

**Contestadas por el usuario el 2026-12-08, de la parte B:** los cuatro cambios que la parte B le pedía a la parte A, todos aceptados (cambio aceptado 24): la letra 14 de la alumna solo en la lista de computadora (no en toda la hoja), `className` en `CuerpoHojaD33`, «Lugar sin reservar» en la leyenda y `hecho` en `avisarListo`.

**Cambios del 2026-12-09 pedidos por el plan de Alumnas y aprobados por el usuario** (cambio aceptado 25): (1) A8 suma `cambiar.alCambiar?: (r: CambioHecho) => void`, con `CambioHecho = { bookingId: string; reformerNumber: number; time: string }` (si viene, A8 no avisa «Listo» y le pasa la reserva nueva a quien la cambió: el «Deshacer» de «Cambiarla», D-37), y `cambiar.alDejarla?: () => void` («No, dejarla donde está»; sin él, cierra); con `cambiar`, los textos del bloque 2 tomados de `cambiarP` (`p2-linea.js:334-352`). Eran las dudas D-T12 y D-T12b de la tarea 12 del plan de Alumnas, que ya no toca `hoja-reservar.tsx`. (2) B5: en una clase de hoy que no ha terminado (no cancelada, con `reservas.alumnas`), «Reservar por una alumna» abre `ENTRADAS_ALUMNAS.LlegoSinReserva` si existe; si no, o en otra clase, el reservar de siempre (con la entrada vacía, todo igual que antes, y la prueba lo dice). (3) A6: el comentario de `recibirAlumnaAction` ya dice lo que pide su zod (`alumna: { tipo: 'existe', studentId } | { tipo: 'nueva', datos }`), no «sin `tipo`». La parte B no usa `cambiar` (B9 reserva sin él; el «No, dejarla donde está» de B11 es de mover la clase): no cambia nada más.

**Cambios del 2026-12-09 pedidos por las revisiones del plan de Alumnas y aprobados por el usuario** (cambio aceptado 26): (1) A8: sin red, al guardar (reservar o cambiarla) o al volver a leer la clase tras «lugar ganado» o «llena», la hoja no deja que la promesa rechazada suba al `error.tsx` (React 19): `guardarReserva` da `sin-red` y la hoja dice «No se pudo cambiar. …» o «No se pudo reservar. …» (`textoSinRed`) con lo elegido intacto; con su prueba. (2) A7 y B8: «Cambiarla» sale solo si `datos.puede.cancelar === 'a_tiempo'` (`accionesDeAlumna`, que B8 ya llama; con su prueba), y por eso `claseDeMuestra` (A1) elige una clase a tiempo, para que el muestrario de A9 lo siga enseñando a cualquier hora. (3) A1: `NumerosGrandes` suma `enFila?: boolean` (en celular, los números en renglón: `b1-nf`, la hoja de ajustar de Alumnas); con su prueba, y B12 lo usa en lugar de su envoltorio. (4) A6: «Llegó sin reserva» manda `llegada: true` solo si la clase ya empezó o su reserva ya cerró; si no, `llegada: false` (reserva normal, con aviso a la alumna), y lo decide la tarea 13 del plan de Alumnas. B5 no cambia.

**Pedidos a otras sesiones** (no son del usuario; se pasan al escribirse el plan):

- **A la 2b:** (1) en `abrirClase`, revisar el salón (`seEncima`) antes que la coach, para que dos personas que agregan a la misma hora con la coach del turno lean el error de la spec («Alguien acaba de agregar una clase a las …»), no «… ya da otra clase a esa hora» (`7a19ac2:src/lib/booking/clase-extra.ts:121-126`); (2) que `notices.claseCancelada` reciba `reason?: string` y lo ponga en el cuerpo, y que `cancelClassInTx` se lo pase, también desde `closeDay` (sin migración; duda 27); (3) si el usuario acepta la recomendación de la duda 35, una acción que cambie de coach toda la tarde en una sola transacción; (4) avisarle que B11 crea `coachesParaClase` y `coachesDeLaClaseAction` (sin migración): si prefiere hacerlos ella, que lo diga antes de la tanda B-4.
- **A la 3d:** que su `loading.tsx` del panel use `Forma` (A1) y no `.luma-skel` («Decidido en el plan sin preguntar»).
- **Al Inicio:** su clase cancelada de prueba de esta noche (tarea 10, paso 1) con **Andrea**, no con Angelia; la cuenta `RECEPCION` con ese nombre si llega después de B2; y `ligasDeTelefono` (`src/lib/panel/telefono.ts`, A7) en su tarea 11, en vez de `digitosDeTelefono`.

**Decidido en el plan sin preguntar** (técnico o ya dicho por la spec; se puede cambiar):

- `clases.nota_todas` no existe aún: la nota, la lista y la salud siguen a lo que la clase dice que se puede (`ClaseEquipo.acceso`); el permiso lo crea el plan de Ajustes.
- Los días de celular piden una lectura corta (`ventanaDeDiasAction`, B1), no la semana varias veces; `ClaseEquipo.cancelada` se suma a la lectura del día con las columnas de la 0023 (sin migración).
- Las últimas alumnas abiertas, en el aparato (`localStorage`), sin correo ni teléfono.
- La dirección suma `&vista=semana&semana=<lunes>` sin tocar el contrato con el Inicio.
- Los nombres internos de la 2b que dicen «abrir» (`alguienAbrio`, `abrirClaseAction`) se quedan; los textos de pantalla dicen «agregar». Si al cumplirse S1 el error de carrera aún dice «abrir una clase», se le avisa a la 2b (no se cambia aquí).
- El hueso de cargando respira en 1,4 s, como el dibujo: es un bucle de carga, no una transición (con movimiento reducido no se mueve); con la curva única (`CURVA_UI`), de ida y vuelta.
- **Cargando en el panel = `Forma`** (el hueso que respira). Se le avisa a la 3d que su `loading.tsx` del panel (paso 6) use `Forma` y no `.luma-skel`, para que el panel no tenga dos formas de cargar; el desplegable de Avisos (5.19) puede quedarse con la suya hasta entonces. Si el usuario prefiere el brillo que corre, es al revés y `Forma` lo toma.
- La cuenta de Recepción y la coach de Clases para las pruebas son nuevas (B2); cada cuenta nueva entra con una IP de mentira (`x-real-ip`) por el límite de 5 entradas por minuto. Al cambiar de coach en B11 se usa `CLASES_E2E.coachNueva` (Yuridia, instructora sin cuenta que crea B2; Valeria no sirve: el servidor solo acepta `kind='instructora'`).
- Las pruebas de Clases no se corren cruzando la medianoche (o con `test:e2e:hora` a una hora fija).
- `error.tsx` en Next 16: la firma (`reset` o su nombre nuevo) se toma de `node_modules/next/dist/docs/01-app/` en el paso 1 de B2.
- Cada cuenta nueva de prueba entra con una IP de mentira (`x-real-ip`, que ya lee `client-ip.ts`) en `preparar.setup.ts`, en vez de esperar un minuto.
- `ofreceLugar` sale de `modoEspera(...) === 'turnos'` y no solo de `canOffer`: con `esperaSinTurnos` el lugar tampoco pasa a la primera en espera.
- La base nueva de la red del panel se pide una sola vez, en B13.

## Qué revisar al cumplirse S1

Este plan se escribió con la 2b sin unir (`7a19ac2`, rama `reservas-panel-ajustes`). Al cumplirse S1, antes de empezar:

1. Correr las búsquedas de la tabla de «Antes de empezar» en `reservas-2`: que existan con la misma firma las 10 acciones nuevas de la 2b (`semanaAction`, `cuadroAbrirAction`, `alumnaDeLaClaseAction`, `abrirClaseAction`, `deshacerClaseExtraAction`, `abrirDiaAction`, `abrirSemanaAction`, `deshacerSemanaAction`, `reabrirAction`, `cancelarTardeYRegresarAction`) y los tipos `SemanaEquipo`, `DiaDeLaSemana`, `ClaseDeLaSemana`, `CuadroAbrir`, `HoraParaAbrir`, `AlumnaDeLaClase`, `MOTIVOS_DEVOLVER`, `DIAS_VENCIDO`, `CancelOrigen`, y las columnas `cancelledBy` y `cancelOrigen`.
2. Que la 2b haya hecho lo de D-55: el error de carrera dice «Alguien acaba de agregar una clase a las …» y el permiso, «Agregar una clase o abrir un día antes».
3. Que `cuadroAbrirAction` dé las horas de 6:00 AM a 9:00 PM con `deSiempre` y `libre`, y que `abrirClase` ya no pida el horario de atención (bloque 6).
4. Que la 2b no haya sumado `cancelada` a `ClaseEquipo` ni una lectura de la ventana de días: si lo hizo, B1 usa lo suyo y no lo repite.
5. Que `reservas.clases_hasta` (o como se llame lo armado por el reloj) siga donde lo lee B1.
6. Si cambió un nombre: se ajusta la tarea que lo usa, se anota en su commit y se avisa a la sesión de la 2b si el cambio contradice la spec.
7. `Recibir` sigue siendo `{ classId, reformerId?, alumna: { studentId } | { nueva }, paquete?, llegada }` (A6) y `recibirAlumna` sigue pidiendo `alumnas.alta` para la nueva y `paquetes.vender` o `paquetes.cortesia` para vender (A8).
8. `NoCreditError` sigue diciendo «No te quedan clases…» y `paraEquipo` lo cambia a «No le quedan…»; `PlaceTakenError` y `ClassFullError`, con su texto (A8; lo amarra `tests/hoja-reservar.test.tsx`).
9. `Acceso` tiene los mismos 11 campos (las pruebas de A8 arman uno entero) y `ClaseEquipo` no sumó campos. Si la 2b ya sumó `cancelada`, el armador de `tests/hoja-reservar.test.tsx` necesita `cancelada: null` desde A8; si no, lo suma B1 (está en su fila de «Archivos»).
10. **Lo que la parte B lee de la 2b:** `deshacerSemana` con `{ cerrados, siguenAbiertos }` (`src/lib/booking/abrir-dias.ts:130`, B6), `reabrir` con `reabiertas` (B12), `closeDay` con `classIds` y `cancel_origen` (B12) y `cuadroAbrirAction` con `deSiempre` y `libre` (B7). Si alguno cambió de forma, se ajusta la tarea que lo usa. Y que `modoEspera` y `esperaSinTurnos` (ya en `reservas-2`, `src/lib/booking/decide.ts:433`; para `ofreceLugar`) sigan con esa firma.
11. **Los pedidos a la 2b** («Dudas», «Pedidos a otras sesiones»): si `abrirClase` ya revisa el salón antes que la coach, B7 deja de necesitar que `tachaLaHora` tache también con « ya da otra clase a esa hora.» (puede quedarse); si `claseCancelada` ya lleva `reason`, B10 y B12 enseñan el campo del mensaje (duda 27). Si la 2b hizo su propia lectura de las coaches de una clase, B11 usa la suya y no crea `coaches-clase.ts` ni `coachesDeLaClaseAction`.
12. **`alguienAbrio`** y los demás nombres internos de la 2b que dicen «abrir» siguen igual (internos); que los textos de pantalla del error de carrera ya digan «agregar» (punto 2).

## Revisión propia contra la spec

Hecha el 2026-12-08 con el plan ya junto (partes A y B), punto por punto de la spec 6.2 (renglones 333-483 de `2026-12-07-panel-reservas-parte-1-design.md`). Cada punto tiene su tarea; lo que no sale como dice la spec es una duda abierta o una decisión anotada.

| Spec 6.2 | Tarea | Cómo queda |
|---|---|---|
| Permisos por puesto (pasar lista, salud, reservar o cancelar por una alumna, lo de Gerencia, la coach solo lo suyo) | B2 (contexto con los permisos y `puedeVerClases`), B3 a B12 (cada botón con su permiso), A7 (salud y teléfono por puesto) | Las pruebas de navegador entran como Gerencia, Recepción y Coach Clases (B2); Recepción sin salud (B5, «Ver como») |
| Direcciones `?dia`, `&clase` (contrato con el Inicio) | B2 (`leerDireccion`, `hrefClases` igual a `hrefDelDia`/`hrefDeClase`, `clases-direcciones.spec.ts`) | Probadas: la del Inicio abre la clase, una clase que no ve abre el día, una fecha inválida abre hoy |
| El día: botones de días, boleto y figura, nota bajo la hora, cancelada tachada y quién la canceló | B3 (con B1: `ClaseEquipo.cancelada`) | Sin la hora de la cancelación ni quién dejó la nota (duda 21) |
| El día cerrado completo, o la mañana o la tarde | B3 (renglón y «Volver a abrir…»), B12 (la hoja) | Con una clase ya empezada, duda 19 |
| «Agregar una clase» de Gerencia (última ficha en computadora; en celular al final, junto a «Cerrar este día»; nunca en un día pasado) | B3 y B4 (las entradas), B7 (la hoja) | — |
| «Día \| Semana» bajo el título en computadora | B3 (pista de la 3d, 4.2) | — |
| Vacío (no hay, no hubo, no das, no diste; «Elige otro día arriba.»; «El domingo el estudio descansa.») | B2 (`fraseVacio`), B1 (`VentanaDeDias.descansa`), B3 | — |
| A 1024 la foto de la coach (`d-ft`) | B3 (con la regla §6) | Comprobación visual a 1024 con el menú abierto |
| Los días en celular: 30 días atrás, hasta lo armado, «Volver a hoy», día pasado con «Llegaron N» y «Este día ya pasó.», «Sin abrir», «Las listas se abren el día de la clase.» | B1 (`ventanaDeDiasAction`), B4 (la tira), B3 (lo de cada día) | «Llegaron» = reservas menos faltas (decisión 10) |
| «Abrir ya» (hoja con «También se abre…», «Se abren hoy», sus dos renglones y botones; error solo; «Listo» sin «Deshacer») | B4 (`hoja-abrir-ya.tsx`, la usa también B6) | — |
| Agregar una clase: de 6:00 AM a 9:00 PM, «De siempre» primero, «Otra hora», tachadas (con clase, encimadas, y las de hoy antes de `cierraMinutos`), coaches con foto y «Da la mañana / Da la tarde / Libre» o sol y luna, el boleto, textos, botones, errores y «Listo» con «Deshacer» | B7 | Coaches: hay una instructora más que en el dibujo (Yuridia, de prueba); el error de carrera depende del pedido a la 2b (orden de las revisiones) |
| Una clase y pasar lista: marcas, lista desde `listaAbreMinutos`, corregir con `lista.corregir`, «Esa clase ya se le devolvió.», nota de 140 con «No escribas datos de salud aquí», salud de `saludDiasAtras`, vacío, tres puntos | B5 | `clases.nota_todas` aún no existe: la nota sigue a `ClaseEquipo.acceso` («Decidido»); el texto del menú, duda 26 |
| La semana: seis tarjetas con la foto y el resumen, hoy en arena, cinco círculos, coach con sus clases seguidas, «Se abre el …» | B6 | Sin «Las alumnas ven hasta…» (duda 22) |
| Huecos de Gerencia, «Abrir ya», «Abrir ya toda la semana» con «Deshacer» | B6 (abre B7 con la hora; usa la hoja de B4) | El texto del «Deshacer» con días que se quedan, duda 25 |
| Semanas pasadas: flechas sin límite, «Volver a esta semana», «La semana pasada / Hace dos semanas», resumen (a la coach «Diste…»), quién llegó y quién faltó con leyenda, menos de 860 sin la foto de la coach | B6 (con `LeyendaLugares` de A3 y «Lugar sin reservar») | — |
| La alumna desde la clase: paquete, lugar, teléfono con llamar y WhatsApp (la coach no), salud por permiso, «Su ficha» y «Cambiarla» | A7 (la pieza), B8 (en la lista en computadora, hoja en celular) | Letra 14 solo en la lista (cambio aceptado 24) |
| Cancelar su reserva a tiempo y tarde («Se le descuenta / Se le regresa», «¿Por qué?» en la pista, sin `clases.devolver`, Ilimitado, renglón solo en computadora, error solo, los dos «Listo», sin «Deshacer») | B8 (con B1: `ofreceLugar` para «Su lugar pasa a …») | A una alumna ya marcada «Llegó» no se le ofrece (A7; en el navegador, duda 34); el color del botón, duda 18 |
| Reservar por una alumna: buscar, clase, lugar; lugar ganado, sin clases, clase llena; desde la ficha | A8 (la pieza), B9 (desde Clases) | Vender sin salir de reservar y «Es una alumna nueva» los enciende el plan de Alumnas (A6) |
| Cancelar una clase: cuántas tenía, a quiénes se avisa, el mensaje opcional; quién no recibió el aviso va en Inicio | B10 | El mensaje no llega hoy a las alumnas (duda 27); «Listo» y segundo número, dudas 36 y 37 |
| Mover (otra hora del mismo día, hasta que empieza, tachadas) y cambiar de coach (hasta que termina) | B11 (con `coachesDeLaClaseAction`, nuevo y sin migración) | «Toda la tarde», duda 35; sin otra coach libre, duda 41 |
| Cerrar un día (todo, mañana o tarde; qué pasa; el mensaje; tachadas; solo las que no empezaron) y volver a abrir (vacías, sin reservar ni avisar; bitácora) | B12 | La bitácora la escribe el servidor de la 2b; dudas 19, 23, 28, 29 y 30 |
| Accesibilidad y los cuatro anchos (sección 3) | Cada tarea de pantalla (comprobación visual a 390, 1024, 1280 y 1440), B13 (`accesibilidad.spec.ts`, axe, navegador completo, redes y Fable) | — |

**Qué no está en este plan, a propósito:** vender sin salir de reservar, «Es una alumna nueva», «Su ficha», «Cambiarla» y «Llegó sin reserva» (plan de Alumnas, por `ENTRADAS_ALUMNAS`); el permiso `clases.nota_todas` (plan de Ajustes); a quién no le llegó el aviso (Inicio); los servidores de la 2b (se leen de `7a19ac2`; «Qué revisar al cumplirse S1»).
