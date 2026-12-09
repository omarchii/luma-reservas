# Hoy y Clases del panel (spec del panel, parte 1, sección 6): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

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
- **Lo que llega al navegador:** un `.tsx` de cliente solo importa **tipos** (`import type`) de `src/lib/equipo/*`; valores, solo de módulos puros (`src/lib/panel/*`, `@/lib/booking/time`). Los archivos que leen la base arrastran `node:fs` y rompen el navegador; ni `tsc` ni Vitest lo ven: sale en el navegador o en `P build`.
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
- `src/components/panel/listo.ts` (**A1**): `avisarListo(texto: string, deshacer?: () => Promise<ActionResult<unknown>>): void`, el «Listo» blanco de arriba (sonner con la ropa de la 3d); con `deshacer`, usa `showUndo`.
- `src/components/panel/forma.tsx` (**A1**): `Forma({ alto?: number, renglones?: number, className? })`, cargando con la forma de lo que viene (el hueso que respira, apagado con movimiento reducido). El plan del Inicio la llama `Forma`.
- `src/components/panel/boleto-clase.tsx` (**A2**): `BoletoClase({ dia?: string, hora: string | null, coach: CoachView | null, cancelada?: boolean, detalle?: ReactNode, textoCancelada?: string, tamano?: 'hoja' | 'lista', como?: 'div' | 'span' })`: hora en Young Serif (`null` dice «Elige la hora»), la foto de la coach o su inicial, «Cancelada» (o `textoCancelada`: «Se canceló», «Pasó de las … a las …», para el Inicio) tachada y la foto en gris; `como="span"` para ponerlo dentro de un botón.
- `src/lib/panel/lugares.ts` (**A3**, puro): `type EstadoLugar = 'libre' | 'ocupado' | 'elegido' | 'apartado' | 'llego' | 'falto'`, `type Lugar = { numero: number; etiqueta: string; estado: EstadoLugar; reformerId: string | null; reservaId: string | null }`, `lugaresDeClase(clase: Pick<ClaseEquipo, 'lugares' | 'terminada'>, elegido?: string | null): Lugar[]`, `lugaresDeSemana(c: Pick<ClaseDeLaSemana, 'ocupados' | 'cupo' | 'faltaron' | 'terminada'>): Lugar[]` y `llegaron(clase: Pick<ClaseEquipo, 'lugares'>): number` (decisión 10: las reservas menos las faltas; las canceladas no están en `lugares`).
- `src/components/panel/figura-lugares.tsx` (**A3**): `FiguraLugares({ lugares: Lugar[], forma?: 'auto' | 'circulos' | 'reformers', alElegir?: (l: Lugar) => void, leyenda?: boolean, tamano?: 'chica' | 'grande', etiqueta: string })`. `auto`: círculos en computadora y reformers en celular, con container query.
- `src/lib/panel/ultimas-alumnas.ts` (**A4**, puro sobre `localStorage`): `ULTIMAS_KEY = 'luma_ultimas_alumnas'`, `ULTIMAS_MAX = 5`, `leerUltimas(almacen?)`, `recordarAlumna(a, almacen?)`, `olvidarUltimas(almacen?)` (al cerrar sesión; cambio 19). Por aparato, sin servidor («Decidido en el plan sin preguntar»).
- `src/components/panel/buscar-alumna.tsx` (**A4**): `BuscarAlumnaPaso({ alElegir: (a: AlumnaEncontrada) => void, pie?: ReactNode })`, el paso de buscar (para meterlo en una hoja), y `BuscarAlumna({ open, onOpenChange, titulo, alElegir, pie? })`, la hoja **alta** con ese paso. `AlumnaEncontrada` = lo que devuelve `buscarAlumnasAction` (se toma su tipo, no se copia).
- `src/components/shell/hija-abierta.tsx` (**A5**; duda 2): `HijaAbiertaProvider` (lo monta el armazón) y `useHijaAbierta(hija: { migas: Miga[]; alCerrar: () => void } | null)`: una pantalla del menú que abre una hija **dentro de sí** (la clase junto al día en Clases; la ficha junto a la lista en Alumnas) se lo dice al armazón; en computadora salen sus «dónde estás» arriba del título y tocar el primer paso llama `alCerrar`; en celular la cabecera pasa a «LÜMA» con la ✕ (sin campana) y la ✕ y el gesto de regresar llaman `alCerrar`. Lo leen `useHijaEnPantalla()` en `breadcrumbs.tsx`, `top-bars.tsx` y `use-regresar.ts`.
- `src/lib/panel/entradas-alumnas.ts` (**A6**): `type EntradasDeAlumnas` y `ENTRADAS_ALUMNAS`, el registro de los lugares que enciende el plan de Alumnas: `suFicha: ((alumnaId: string) => string) | null` (a dónde lleva «Su ficha»), `Cambiarla: ComponentType<CambiarlaProps> | null`, `VenderYReservar: ComponentType<VenderYReservarProps> | null` (la rama de `vender6`), `AlumnaNueva: ComponentType<AlumnaNuevaProps> | null` y `LlegoSinReserva: ComponentType<LlegoSinReservaProps> | null`. Este plan los deja en `null` y define sus props; **un lugar vacío no pinta su botón**.
- `src/components/panel/hoja-alumna-clase.tsx` (**A7**): `HojaAlumnaClase({ open, onOpenChange, clase: ClaseEquipo, reserva: ReservaEquipo, permisos: ReadonlySet<PermissionKey>, cancelar?: (ctx: CtxCancelar) => ReactNode, entradas?: EntradasDeAlumnas /* solo el muestrario */ })`; exporta también `TelefonoConLigas({ telefono, nombre })` (el teléfono con llamar y WhatsApp como una pieza; lo usan las tareas 11 y 12 del Inicio): lee `alumnaDeLaClaseAction` y enseña su paquete, su lugar, el teléfono con llamar y WhatsApp (la coach no lo ve: llega `null`), la salud si llega, «Su ficha» y «Cambiarla» desde `ENTRADAS_ALUMNAS`, y «Cancelar su reserva» si `cancelar` existe y la reserva no está marcada «Llegó». `cancelar` es el paso de cancelar que pone la B8 dentro de la misma hoja (`CtxCancelar = { alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void }`).
- `src/components/panel/hoja-reservar.tsx` (**A8**): `HojaReservar({ open, onOpenChange, dia: string, dias?: string[], clase?: ClaseEquipo, alumna?: AlumnaEncontrada, cambiar?: { bookingId: string; studentId: string }, permisos, alTerminar?: () => void })`: buscar a la alumna (si no viene), elegir la clase del día (si no viene; con `dias`, desde la ficha, la pista del día arriba) y el lugar con `FiguraLugares`; casos «lugar ganado», «sin clases» (con `ENTRADAS_ALUMNAS.VenderYReservar` **y** `paquetes.vender` o `paquetes.cortesia`; si no, solo «Elegir a otra alumna») y «clase llena»; con `cambiar`, usa `cambiarPorAlumnaAction`. «Es una alumna nueva» sale si `ENTRADAS_ALUMNAS.AlumnaNueva` existe **y** hay `alumnas.alta`.
- El muestrario (duda 3), que **solo existe en pruebas** (fuera de `E2E=1` da `notFound()`): la puerta (`src/lib/panel/muestrario.ts`, `existeElMuestrario`; `src/app/panel/muestrario/layout.tsx`; `src/app/panel/muestrario/datos.ts`, `puertaDelMuestrario` y `claseDeMuestra`; `E2E: '1'` en `playwright.config.ts`) la crea **A1**; **cada pieza crea su propia página** `src/app/panel/muestrario/<pieza>/page.tsx` (`hoja-d33` A1, `boleto` A2, `lugares` A3, `buscar` A4, `hija` A5, `alumna` A7, `reservar` A8) y sus capturas `tests/e2e/capturas-piezas-<pieza>.spec.ts` (con `tests/e2e/capturas-piezas-comun.ts`, A1); **A9** hace el índice (`src/app/panel/muestrario/page.tsx`), la de las entradas de prueba (`entradas/`) y `tests/e2e/piezas.spec.ts`.

**Parte B (Clases):**

- `src/lib/panel/clases/direccion.ts` (**B2**, puro): `type DireccionClases = { dia: string; clase: string | null; vista: 'dia' | 'semana'; semana: string | null }`, `leerDireccion(sp: Record<string, string | string[] | undefined>, hoy: string): DireccionClases` (una fecha inválida da `hoy`; `vista` solo `semana` o `dia`; `semana` es un lunes o `null`) y `hrefClases(d: Partial<DireccionClases>): string`, que para `{dia}` y `{dia, clase}` da **lo mismo** que `hrefDelDia` y `hrefDeClase` (contrato; se prueba). `&vista=semana&semana=<lunes>` es nuevo y solo suma («Decidido en el plan sin preguntar»).
- `src/lib/panel/clases/dia.ts` (**B2**, puro): `turnosDe(clases)` (mañana y tarde, para «Abrir ya» en el primer turno y para cerrar), `cierreDelDia(clases): 'dia' | 'manana' | 'tarde' | null` (con `ClaseEquipo.cancelada.origen`), `fraseVacio({ pasado, esCoach, descansa, nombreDia })`, `nombreDeClase(clase): string` («Martes 8 AM», para «dónde estás»).
- `src/lib/panel/clases/ventana.ts` (**B1**, servidor) y `ventanaDeDiasAction()` en `src/app/panel/clases/actions.ts` (**B1**; «Decidido en el plan sin preguntar»): `VentanaDeDias = { hoy: string; desde: string /* hoy − 30 */; vistaHasta: string; abiertosAntes: string[]; armadoHasta: string /* hoy + abreDias + 7 */ }`.
- `ClaseEquipo.cancelada: { origen: CancelOrigen | null; por: string | null } | null` (**B1**, en `src/lib/equipo/dia.ts`; «Decidido en el plan sin preguntar»): lo mismo que ya trae `ClaseDeLaSemana` de la 2b, para pintar «quién la canceló» y saber si se cerró el día, la mañana o la tarde.
- `src/app/panel/clases/page.tsx` (**B2**, servidor) y `clases-vista.tsx` (**B2**, cliente): la página lee la dirección, los permisos y los datos del día (o de la semana) y monta `ClasesVista`, que decide qué vista va (día o semana; en celular, los días que se recorren) y qué hoja está abierta. Las hojas se abren con `useHojasDeClases()` (`src/app/panel/clases/hojas.tsx`, **B2**): `abrir(h: HojaDeClases)` con `type HojaDeClases = { tipo: 'agregar', dia, hora? } | { tipo: 'alumna', clase, reserva } | { tipo: 'reservar', dia, clase? } | { tipo: 'cancelar-clase', clase } | { tipo: 'mover', clase } | { tipo: 'coach', clase } | { tipo: 'cerrar-dia', dia } | { tipo: 'reabrir', dia, parte } | { tipo: 'abrir-ya', dia }`. «Abrir ya toda la semana» no es hoja: la vista de la semana (B6) llama la acción y avisa «Listo» con «Deshacer». **B2 crea un archivo por hoja** con un componente vacío que devuelve `null`; cada tarea llena **solo el suyo**: `hoja-agregar.tsx` (`agregar`, B7), `hoja-alumna.tsx` (`alumna`, B8), `hoja-reservar-clases.tsx` (`reservar`, B9), `hoja-cancelar-clase.tsx` (`cancelar-clase`, B10), `hoja-mover.tsx` (`mover` y `coach`, B11), `hoja-cerrar-dia.tsx` (`cerrar-dia` y `reabrir`, B12) y `hoja-abrir-ya.tsx` (`abrir-ya`, B4; la usa también la semana, B6).
- Vistas, un archivo cada una, que B2 deja vacías y llena su tarea: `vista-dia.tsx` (**B3**), `dias-celular.tsx` (**B4**), `vista-clase.tsx` (**B5**), `vista-semana.tsx` (**B6**).
- Datos de prueba: **B2** suma de una vez a `scripts/e2e-prepare.ts` todo lo que usan las pruebas de navegador de B3 a B12 (y la cuenta de Recepción, si aún no la sumó el Inicio), para que ninguna otra tarea toque ese archivo.
- Pruebas de navegador, un archivo por tarea: `tests/e2e/clases-<tarea>.spec.ts`; capturas, un archivo por tarea: `tests/e2e/capturas-clases-<tarea>.spec.ts`, con la forma de `capturas-panel.spec.ts` (`CAPTURAS=1`, `ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 }`, `fidelidad/clases/<ancho>/<estado>.png`).

### Cambios aceptados al escribir las tareas (mandan sobre lo de arriba)

Las tareas se escribieron leyendo el código y el CSS; donde no cabía lo de arriba, lo cambiaron así (2026-12-08):

1. **`Lugar` suma `alumna: string | null`** y `FiguraLugares` suma `paraQuien?: string` (la figura grande escribe el nombre bajo cada lugar, `p1-linea.js:297`).
2. **`FiguraLugares forma="auto"` decide por el corte del armazón (`lg`, 1024), no por container query:** la regla es «reformers en celular, círculos en computadora», es decir, por aparato.
3. **`BotonesHoja` va como manda el CSS** (`libre-d.css:610-614`): en celular uno sobre otro; en computadora en un renglón, el principal a la derecha. Suma `enFila?`: en celular, el secundario chico a la izquierda (D-55, `p6-linea.css:31-34`), para «Agregar una clase».
4. **`AlumnaElegida = { id, name, lastName }`** (`src/lib/panel/ultimas-alumnas.ts`) es lo que dan `alElegir`, `HojaReservar.alumna` y las entradas de Alumnas: las últimas abiertas quedan en el aparato y no guardan correo ni teléfono. `AlumnaEncontrada` cabe donde se pide `AlumnaElegida`. `BuscarAlumna` y `BuscarAlumnaPaso` suman `etiqueta?` («¿Para quién?»).
5. **`hoja-d33.tsx` exporta además** `CuerpoHojaD33`, `CambiaEncabezado` (cambia ícono, título y alto sin cerrar la hoja), `Pie`, `Tropiezo`, `NumerosGrandes` y `FotoHoja`; `NumeroGrande` suma `icono?`. A1 crea `src/lib/panel/lectura.ts` y `src/components/panel/use-lectura.ts` (`useLectura`, una lectura que no se pisa), que usan A4, A7 y A8.
6. **Las entradas de Alumnas de contenido no llevan `open`:** `Cambiarla`, `VenderYReservar` y `AlumnaNueva` se pintan dentro de la hoja ya abierta, con `volver` y `cerrar` (`alCrear` la nueva); solo `LlegoSinReserva` es hoja propia.
7. **`hoja-reservar.tsx` exporta `PasosReservar`** (los pasos dentro de una hoja abierta; los usa «Cambiarla»), `PasoSinClases` y `PasoLlena`; **`HojaReservar` y `PasosReservar` sí llevan `permisos`**: con él se decide si salen «Venderle un paquete» (`paquetes.vender` o `paquetes.cortesia`) y «Es una alumna nueva» (`alumnas.alta`); la reserva la vuelve a revisar el servidor (`reservas.alumnas`) y cada clase trae `acceso`. (Corregido el 2026-12-08 con la revisión: antes decía que no los llevaba.)
8. **`hoja-alumna-clase.tsx` exporta `DetalleAlumnaClase`**, `accionesDeAlumna` y `CuerpoAlumnaClase`: en computadora la alumna se abre **dentro de la columna de la clase** (`p1-linea.css:162-165`), no en un cuadro encima; B8 la pone ahí.
9. **`HijaAbiertaProvider` suma `inicial?`** (solo pruebas); `hija-abierta.tsx` exporta `migasEnPantalla`, `esPantallaHija`, `alTocarMiga` y `claveDeMigas`.
10. **Nuevos de la parte A:** `src/lib/panel/telefono.ts` (`ligasDeTelefono`; el plan del Inicio, tarea 11, debería usarlo en vez de `digitosDeTelefono`, que vive en un archivo que lee la base), `src/lib/panel/reservar.ts`, `src/lib/panel/muestrario.ts` y `E2E: '1'` en `playwright.config.ts` (los dos de A1).
11. **`ClaseEquipo.cancelada = { origen: CancelOrigen; por: string | null } | null`**, sin `null` en `origen`, como `ClaseDeLaSemana` de la 2b (una cancelada de antes de la 0023 cuenta como `'clase'`).
12. **`VentanaDeDias` suma `descansa: number[]`** (los días sin horario de atención, para «El domingo el estudio descansa.»); si lo armado está vacío o atrás, `armadoHasta` = hoy + `abreDias` + 7. `ventana.ts` lleva `import 'server-only'` (lee la base); el cliente solo importa su tipo.
13. **Lo puro de Clases suma funciones** (solo suma): `lunesDe` en `direccion.ts`; en `dia.ts`, `puedeVerClases`, `nombreDelDia`, `elDia`, `fechaLarga`, `mesDe`, `rangoDeSemana`, `juntar`, `estadoDelDia`, `clasesALaVista`, `quienCerro`, `etiquetaDeLugares`, `diasDeLaTira`, `intermediosDe`, `cuandoEmpieza`, `nombreCorto`, `marcaDe`, `DIAS_CORTOS`; `fraseVacio` devuelve `{ titulo, texto }`; archivo nuevo `src/lib/panel/clases/semana.ts` (`tituloDeSemana`, `rangoLargo`, `resumenDeSemana`, `resumenDelDia`, `gruposPorCoach`).
14. **El contexto de las hojas va en `src/app/panel/clases/contexto.ts`** (`HojaDeClases`, `PropsDeHoja<T>`, `useHojasDeClases`, `useContextoDeClases`), para que no haya ciclo con `hojas.tsx`; las hojas importan de `./contexto` y reciben `{ hoja, open, onOpenChange }`.
15. **Las vistas** conservan su raíz con marca (`data-vista="dia|clase|semana|dias"` con `data-dia`, `data-clase` o `data-semana`) y sus props son las de B2 (`VistaDia({ dia, clases, error, claseAbierta })`, `DiasCelular({ dia })`, `VistaClase({ clase, error, alCerrar })`, `VistaSemana({ semana, error, lunes, dia, foto })`); los permisos y la ventana llegan por `useContextoDeClases()`.
16. **`&fallar=dia|clase|semana`** en la página, solo con `E2E=1`, para capturar los errores.
17. **Las capturas de Clases piden además `CAPTURAS_CLASES=1`**: con la red sola (`CAPTURAS=1`) no se crea ningún dato de Clases y la red de la alumna no cambia.
18. **Datos de prueba** (B2): `RECEPCION` (`recepcion@prueba.mx`, «Recepción Prueba»), `COACH_CLASES` (`coach-clases@prueba.mx`, «Coach Clases», ficha de Angelia), `CLASES_E2E`, `datosClases()`, `DatosClases` y `enClases()` en `tests/e2e/helpers.ts`, y `tests/e2e/fixtures/clases.json` (`lista`, `tarde`, `aTiempo`, `pasado`, `coachSinClases`, `visto`, `abrirYa`, `agregar`, `sinAbrir`, `semanaAbrir`, `reservar`, `cambios`, `cerrar`, `cerradoTarde`, `cerradoTodo`, `sinClases`, `alumnas`). Ninguna otra tarea toca `scripts/e2e-prepare.ts`. El Inicio (su tarea 10) usa `RECEPCION` con este nombre si llega después, y su clase cancelada de esta noche va con **Andrea**, no con Angelia.
19. **Las últimas alumnas se borran al cerrar sesión** (la tableta de recepción la usan varias personas): A4 exporta `olvidarUltimas(almacen?)` y suma su llamada en `src/lib/hooks/use-sign-out.ts`, con su prueba. Lo toca también la 5.13 de la 3d: **no se espera**; si al traer `reservas-2` ya lo cambió, se resuelve el choque al unir, conservando lo de la 3d y sumando solo el import y la llamada.
20. **El muestrario (A9) prueba las entradas de Alumnas con una de mentira:** con una `Cambiarla` de prueba, la hoja de la alumna cambia de contenido **sin bajar y volver a subir**; y `LlegoSinReserva`, que es hoja propia, se abre sin que la de abajo parpadee. Para ponerlas, `HojaAlumnaClase` acepta `entradas?` (A7; lo más simple: el registro no se toca y solo la página `muestrario/entradas` lo usa). Si no pasa, el contrato de `ENTRADAS_ALUMNAS` se corrige ahí, antes de unir las piezas, no cuando el plan de Alumnas ya lo use.
21. **`E2E: '1'`** (A1, en `webServer.env` de `playwright.config.ts`) es la señal de pruebas del muestrario y de `&fallar=`; siempre junto con «no es producción», como ya hace `src/app/panel/vista-previa-prueba/page.tsx:32`.

## Archivos

| Archivo | Tarea | Qué hace |
|---|---|---|
| `src/components/panel/hoja-d33.tsx`, `listo.ts`, `forma.tsx`, `use-lectura.ts`; `src/lib/panel/lectura.ts`; la puerta del muestrario: `src/lib/panel/muestrario.ts`, `src/app/panel/muestrario/{layout.tsx,datos.ts}`, `playwright.config.ts` (`E2E: '1'`); su página `src/app/panel/muestrario/hoja-d33/`; `tests/hoja-d33.test.tsx`, `tests/muestrario.test.ts`, `tests/e2e/capturas-piezas-comun.ts`, `tests/e2e/capturas-piezas-hoja-d33.spec.ts` | A1 | La hoja D-33, el «Listo», cargando con forma, la lectura que no se pisa y la puerta del muestrario |
| `src/components/panel/boleto-clase.tsx`; `src/app/panel/muestrario/boleto/`; `tests/boleto-clase.test.tsx`, `tests/e2e/capturas-piezas-boleto.spec.ts` | A2 | El boleto |
| `src/lib/panel/lugares.ts`, `src/components/panel/figura-lugares.tsx`; `src/app/panel/muestrario/lugares/`; `tests/lugares.test.ts`, `tests/figura-lugares.test.tsx`, `tests/e2e/capturas-piezas-lugares.spec.ts` | A3 | La figura de lugares |
| `src/lib/panel/ultimas-alumnas.ts`, `src/components/panel/buscar-alumna.tsx`, `src/lib/hooks/use-sign-out.ts` (suma `olvidarUltimas()`); `src/app/panel/muestrario/buscar/`; `tests/ultimas-alumnas.test.ts`, `tests/buscar-alumna.test.tsx`, `tests/e2e/capturas-piezas-buscar.spec.ts` | A4 | Buscar una alumna |
| `src/components/shell/hija-abierta.tsx` (nuevo); `src/components/shell/{breadcrumbs.tsx,top-bars.tsx,use-regresar.ts,shell.tsx}` (lo mínimo); `src/app/panel/muestrario/hija/`; `tests/hija-abierta.test.tsx`, `tests/e2e/capturas-piezas-hija.spec.ts` | A5 | La hija dentro de una pantalla del menú |
| `src/lib/panel/entradas-alumnas.ts`; `tests/entradas-alumnas.test.ts` | A6 | El registro de las entradas de Alumnas (sin página) |
| `src/components/panel/hoja-alumna-clase.tsx`, `src/lib/panel/telefono.ts`; `src/app/panel/muestrario/alumna/`; `tests/hoja-alumna-clase.test.tsx`, `tests/e2e/capturas-piezas-alumna.spec.ts` | A7 | La alumna desde la clase |
| `src/components/panel/hoja-reservar.tsx`, `src/lib/panel/reservar.ts`; `src/app/panel/muestrario/reservar/`; `tests/hoja-reservar.test.tsx`, `tests/e2e/capturas-piezas-reservar.spec.ts` | A8 | Reservar por una alumna |
| `src/app/panel/muestrario/page.tsx` (el índice), `src/app/panel/muestrario/entradas/`, `tests/e2e/piezas.spec.ts` | A9 | El índice, las entradas de prueba, el navegador de todas y la unión |
| `src/lib/equipo/dia.ts` (cambia), `src/lib/panel/clases/ventana.ts`, `src/app/panel/clases/actions.ts` (suma `ventanaDeDiasAction`); `tests/equipo-dia.test.ts` (suma), `tests/clases-ventana.test.ts`, `tests/hoja-reservar.test.tsx` (su armador de `ClaseEquipo` suma `cancelada: null`) | B1 | Lo que les falta a las lecturas |
| `src/components/shell/nav-items.ts` (Clases `existe: true`), `tests/nav.test.ts`; `src/lib/panel/clases/{direccion,dia}.ts`, `tests/clases-direccion.test.ts`, `tests/clases-dia.test.ts`; `src/app/panel/clases/{page,loading,error,clases-vista,hojas}.tsx` y los archivos vacíos de vistas y hojas; `scripts/e2e-prepare.ts`, `tests/e2e/{preparar.setup.ts,helpers.ts}`; `tests/e2e/clases-direcciones.spec.ts` | B2 | Encender Clases, la dirección, el esqueleto y los datos de prueba |
| `src/app/panel/clases/vista-dia.tsx`; `tests/e2e/clases-dia.spec.ts`, `tests/e2e/capturas-clases-dia.spec.ts` | B3 | El día |
| `src/app/panel/clases/dias-celular.tsx`, `hoja-abrir-ya.tsx`; `tests/e2e/clases-dias-celular.spec.ts`, `capturas-clases-dias.spec.ts` | B4 | Los días en celular y «Abrir ya» |
| `src/app/panel/clases/vista-clase.tsx`; `tests/e2e/clases-clase.spec.ts`, `capturas-clases-clase.spec.ts` | B5 | Una clase y pasar lista |
| `src/app/panel/clases/vista-semana.tsx`; `tests/e2e/clases-semana.spec.ts`, `capturas-clases-semana.spec.ts` | B6 | La semana y las semanas pasadas |
| `src/app/panel/clases/hoja-agregar.tsx`; `tests/e2e/clases-agregar.spec.ts`, `capturas-clases-agregar.spec.ts` | B7 | Agregar una clase |
| `src/app/panel/clases/hoja-alumna.tsx`, `cancelar-reserva.tsx`; `tests/cancelar-reserva.test.tsx`, `tests/e2e/clases-alumna.spec.ts`, `capturas-clases-alumna.spec.ts` | B8 | La alumna desde la clase y cancelar su reserva |
| `src/app/panel/clases/hoja-reservar-clases.tsx`; `tests/e2e/clases-reservar.spec.ts`, `capturas-clases-reservar.spec.ts` | B9 | Reservar por una alumna desde Clases |
| `src/app/panel/clases/hoja-cancelar-clase.tsx`; `tests/e2e/clases-cancelar.spec.ts`, `capturas-clases-cancelar.spec.ts` | B10 | Cancelar una clase |
| `src/app/panel/clases/hoja-mover.tsx`; `tests/e2e/clases-mover.spec.ts`, `capturas-clases-mover.spec.ts` | B11 | Mover una clase o cambiar de coach |
| `src/app/panel/clases/hoja-cerrar-dia.tsx`; `tests/e2e/clases-cerrar.spec.ts`, `capturas-clases-cerrar.spec.ts` | B12 | Cerrar un día y volver a abrirlo |
| `tests/e2e/accesibilidad.spec.ts` (suma Clases), las pruebas de navegador que rompa encender Clases | B13 | Cierre |

## Tareas, dependencias y tareas de la 3d

| Tarea | Qué | Depende de (este plan) | De la 3d | Archivos que toca |
|---|---|---|---|---|
| **A1** | Hoja D-33, `NumeroGrande`, `BotonesHoja`, `avisarListo`, `Forma`, `useLectura`; la puerta del muestrario y su página | — | 4.7 (`Sheet`, `ConfirmDialog`), 5.1 (`Sheet.icon`), 4.8 (ropa del «Listo»), 4.4 (botones), 4.3 (`.mece`), 3.1 (`CURVA_UI`) | `components/panel/{hoja-d33.tsx,listo.ts,forma.tsx,use-lectura.ts}`, `lib/panel/{lectura,muestrario}.ts`, `app/panel/muestrario/{layout.tsx,datos.ts,hoja-d33/}`, `playwright.config.ts`, `tests/{hoja-d33.test.tsx,muestrario.test.ts}`, `tests/e2e/capturas-piezas-{comun.ts,hoja-d33.spec.ts}` |
| **A2** | Boleto de la clase | A1 (solo su página y capturas) | 3.1 (tokens) | `components/panel/boleto-clase.tsx`, `app/panel/muestrario/boleto/`, `tests/boleto-clase.test.tsx`, `tests/e2e/capturas-piezas-boleto.spec.ts` |
| **A3** | Figura de lugares | A1 (solo su página y capturas) | 3.1 (tokens `--arena`, `--line`) | `lib/panel/lugares.ts`, `components/panel/figura-lugares.tsx`, `app/panel/muestrario/lugares/`, 2 pruebas, `tests/e2e/capturas-piezas-lugares.spec.ts` |
| **A4** | Buscar una alumna (hoja alta, últimas abiertas, se olvidan al cerrar sesión) | A1 | 4.5 (campos), 4.6 (`Avatar`, `EmptyState`) | `lib/panel/ultimas-alumnas.ts`, `components/panel/buscar-alumna.tsx`, `lib/hooks/use-sign-out.ts` (también lo toca la 5.13: no se espera, ver A5), `app/panel/muestrario/buscar/`, 2 pruebas, `tests/e2e/capturas-piezas-buscar.spec.ts` |
| **A5** | La hija abierta en una pantalla del menú | A1 (solo su página y capturas) | 3.4 (`migasDe`, `Breadcrumbs`, `useRegresar`), 3.5 y 3.6 (`top-bars`, `shell`). **No espera a la 5.13 ni a la 5.17**: si ya cambiaron estos archivos, el choque se resuelve al unir (lo de la 3d se queda; se suma lo mínimo de A5) | `components/shell/hija-abierta.tsx` y lo mínimo de `breadcrumbs.tsx`, `top-bars.tsx`, `use-regresar.ts`, `shell.tsx`; `app/panel/muestrario/hija/`; `tests/hija-abierta.test.tsx`, `tests/e2e/capturas-piezas-hija.spec.ts` |
| **A6** | Registro `ENTRADAS_ALUMNAS` (sin página) | A4 (solo el tipo `AlumnaElegida`) | — | `lib/panel/entradas-alumnas.ts`, `tests/entradas-alumnas.test.ts` |
| **A7** | Hoja de la alumna desde la clase (sin cancelar) | A1, A6 | 4.6, 4.4 | `components/panel/hoja-alumna-clase.tsx`, `lib/panel/telefono.ts`, `app/panel/muestrario/alumna/`, `tests/hoja-alumna-clase.test.tsx`, `tests/e2e/capturas-piezas-alumna.spec.ts` |
| **A8** | Hoja de reservar por una alumna | A1, A2, A3, A4, A6 | 4.2 (`Pista`, el día al reservar desde la ficha), 4.4, 4.6 | `lib/panel/reservar.ts`, `components/panel/hoja-reservar.tsx`, `app/panel/muestrario/reservar/`, `tests/hoja-reservar.test.tsx`, `tests/e2e/capturas-piezas-reservar.spec.ts` |
| **A9** | Índice del muestrario, entradas de prueba, navegador de todas, capturas juntas, red, revisión y **unión de las piezas** | A1 a A8 | — | `app/panel/muestrario/{page.tsx,entradas/}`, `tests/e2e/piezas.spec.ts` |
| **B1** | `ClaseEquipo.cancelada` y `ventanaDeDiasAction` | A9 unida | — | `lib/equipo/dia.ts`, `lib/panel/clases/ventana.ts`, `app/panel/clases/actions.ts`, 2 pruebas, `tests/hoja-reservar.test.tsx` (`cancelada: null` en su armador) |
| **B2** | Encender Clases, la dirección, el esqueleto, las hojas vacías y los datos de prueba | A9 unida (corre a la vez que B1: no comparten archivos) | 3.2 (`PARTES`), 5.21 (el buscador suma Clases solo con `existe`) | `components/shell/nav-items.ts`, `tests/nav.test.ts`, `lib/panel/clases/{direccion,dia}.ts`, `app/panel/clases/*.tsx` (nuevos), `scripts/e2e-prepare.ts`, `tests/e2e/{preparar.setup,helpers}.ts`, `tests/e2e/clases-direcciones.spec.ts`, 2 pruebas |
| **B3** | El día (computadora y celular) | B1, B2 | 5.1 (`ConLado`, `Entra`, `PageHead`), 4.2 (`Pista` «Día \| Semana») | `app/panel/clases/vista-dia.tsx`, 2 e2e |
| **B4** | Los días en celular y «Abrir ya» | B1, B2 | 3.4 (`data-desliza`) | `app/panel/clases/{dias-celular,hoja-abrir-ya}.tsx`, 2 e2e |
| **B5** | Una clase y pasar lista (nota y salud) | B2; A5 | 4.5 (campo de la nota) | `app/panel/clases/vista-clase.tsx`, 2 e2e |
| **B6** | La semana (computadora), huecos, «Abrir ya», «Abrir ya toda la semana» y semanas pasadas | B2 | 5.1 | `app/panel/clases/vista-semana.tsx`, 2 e2e |
| **B7** | Agregar una clase | B2, B3 (sus entradas) | 4.2 (`Pista` de la hora si cabe; si no, rejilla) | `app/panel/clases/hoja-agregar.tsx`, 2 e2e |
| **B8** | La alumna desde la clase y cancelar su reserva (a tiempo, tarde, regresar) | B5 | 4.2 (`Pista` del motivo) | `app/panel/clases/{hoja-alumna,cancelar-reserva}.tsx`, 1 prueba, 2 e2e |
| **B9** | Reservar por una alumna desde Clases | B3, B5 | — | `app/panel/clases/hoja-reservar-clases.tsx`, 2 e2e |
| **B10** | Cancelar una clase | B5 | — | `app/panel/clases/hoja-cancelar-clase.tsx`, 2 e2e |
| **B11** | Mover una clase o cambiar de coach | B5 | — | `app/panel/clases/hoja-mover.tsx`, 2 e2e |
| **B12** | Cerrar un día y volver a abrirlo | B3, B4 | 4.2 (`Pista` «Todo el día / La mañana / La tarde») | `app/panel/clases/hoja-cerrar-dia.tsx`, 2 e2e |
| **B13** | Cierre: accesibilidad, corrida completa, red del panel y de la alumna, comparación de Fable y pedir OK | todas | — | `tests/e2e/accesibilidad.spec.ts` y lo que haya roto encender Clases |

## Tandas

Dentro de una tanda, hasta 3 agentes de código a la vez, una tarea cada uno y cada uno en su worktree (`r-pc-1` a `r-pc-3`), sin tocar el mismo archivo, cada tarea con su revisión aparte (la revisión de una corre mientras se programa la siguiente). La sesión une en fila a `reservas-panel-clases`. **Siempre en fila**, en `r-panel-clases`: las pruebas de navegador, las capturas, la red y la comprobación visual de cada tarea (un puerto y una base), aunque el código se haya escrito a la vez.

- **Parte A:**
  - **A-1:** A1, A2 y A3. Las piezas se programan a la vez; **A1 se une primero** a `reservas-panel-clases`, porque la puerta del muestrario (`layout.tsx`, `datos.ts`, `capturas-piezas-comun.ts`) es suya; las páginas del muestrario, las capturas y la comprobación visual de A2 y A3 van después, en `r-panel-clases`, en fila.
  - **A-2:** A4, A5 y A6 (A4 espera a A1; A6 usa el tipo de A4: su `tsc`, después de unir A4). **A5 no espera a la 5.13 ni a la 5.17 de la 3d**, ni A4 a la 5.13: si al traer `reservas-2` ya cambiaron `shell.tsx`, `top-bars.tsx`, `breadcrumbs.tsx`, `use-regresar.ts` o `use-sign-out.ts`, se resuelve el choque al unir, conservando lo de la 3d y sumando solo lo de A5 (un proveedor y una lectura del contexto) o de A4 (un import y una llamada).
  - **A-3:** A7 y A8 (cada una con su página: no tocan el mismo archivo).
  - **A-4:** A9 sola (el índice, las entradas de prueba, el navegador de todas, las capturas juntas y la red). Después: revisión de las piezas juntas (Opus high), y **pedir OK para unir a `reservas-2`**. Al unirse se avisa a las sesiones de Alumnas, Ajustes y del Inicio (tareas 10 a 17): el Inicio usa `HojaD33`, `BoletoClase`, `avisarListo` y `Forma` con estos nombres.
- **Parte B:**
  - **B-1:** B1 y B2.
  - **B-2:** B3, B5 y B6.
  - **B-3:** B4, B7 y B8.
  - **B-4:** B9, B10 y B11.
  - **B-5:** B12.
  - **B-6:** B13 sola. Después: Fable (medium) compara todo Clases contra el dibujo (ola 4a) y sus arreglos; base nueva de la red solo con el OK del usuario; marcar la ola en la hoja y la ruta; **pedir OK para unir a `reservas-2`**.

## Cómo se cierra cada tarea de pantalla (comprobación visual)

**Antes de la primera** (A1 para las piezas; B3 para las pantallas):

- Armar el dibujo: `node C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\herramientas\arma.cjs p1` (bloque 1, 16 pantallas, `p1-pantallas.html`) y `… arma.cjs p6` (bloque 6, `p6-pantallas.html`). Para el bloque 5 (la pista, «Listo»), `… arma.cjs p5`.
- Captura de una pantalla del dibujo: bloque 6, `$env:P6_ARCHIVO='p6-pantallas.html'; node …\herramientas\capta-p6.cjs <carpeta> abrir6-cel@390x844#abrir-390 abrir6-pc@1280x800#abrir-1280` (un trabajo es `id[,ruta=valor…][@anchoxalto][#nombre][!selector que se toca antes]`). Bloque 1: no hay `capta-p1`; probar `$env:P5_ARCHIVO='p1-pantallas.html'; node …\herramientas\capta-p5.cjs <carpeta> clases-cel` y, si no sale, abrir `p1-pantallas.html` en el navegador con sus controles y capturar a mano. Ids del bloque 1: `clases-cel` (p1), `clase-cel` (p2), `clases-pc` (p3), `sem-pc` (p4), `alumna-cel`/`-pc` (p5, p6), `reservar-cel`/`-pc` (p7, p8), `cancelar-cel`/`-pc` (p9, p10), `mover-cel`/`-pc` (p11, p12), `cerrar-cel`/`-pc` (p13, p14). Del bloque 6: `vender6`, `regresa6`, `abrir6`, `sem6` (solo computadora), `dias6` (solo celular).
- **El CSS del dibujo**, en este orden de capas (lo de después pisa): `fuente\libre-linea.css`, `libre-c.css`, `libre-d.css`, `p1-linea.css` para el bloque 1; para el bloque 6, además `p2` a `p5` (`p5-linea.css`, `p5-v2.css`) y `p6-linea.css`. La pista: `p5-v2.css`, `b5x-ps` (renglones 167 a 176) con los colores elegidos de `b5y-inv` (299 a 302). Antes de tomar un valor, mirar en `fuente\p1-linea-conf.js` (y `p6-linea-conf.js`) qué variante está elegida (`G.fig`: `abre` celular = reformers, computadora = puntos): el CSS trae varias y solo vale la elegida. El mapa con archivo:renglón de cada pieza está en `luma\research\revisiones\plan-hoy-clases-mapa-dibujo.md`, sección 4; **manda el CSS**, no el mapa ni este plan.
- Si la base compartida ya dejó un token con el mismo valor (`--surface`, `--line`, `--arena`, `--hueso`, `--card-shadow`, `shadow-line-ring`, `bg-scrim`, `text-irreversible`), se usa el token.

**Para las piezas** (A1 a A8, menos A6, que no tiene dibujo): cada una se mira en **su** página del muestrario (`/panel/muestrario/<pieza>`). El paso 1 de abajo es `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; P exec playwright test tests/e2e/capturas-piezas-<pieza>.spec.ts --project=preparar --project=telefono --project=computadora` → `fidelidad/piezas/<ancho>/<nombre>.png` (sin `CAPTURAS_CLASES`). Las capturas del dibujo de cada tarea van a `W\fidelidad\dibujo-piezas`, con los ids que dice la tarea: bloque 1, `$env:P5_ARCHIVO='p1-pantallas.html'; node …\herramientas\capta-p5.cjs W\fidelidad\dibujo-piezas <trabajos>` (si no sale, `p1-pantallas.html` con sus controles y a mano); bloque 6, `$env:P6_ARCHIVO='p6-pantallas.html'; node …\herramientas\capta-p6.cjs W\fidelidad\dibujo-piezas <trabajos>`. Los pasos 2 a 5, igual. El 6: `P red panel` en cada tarea (ninguna pieza cambia una pantalla de hoy: 0 cambios; la que más importa es A5, que toca el armazón); `P red alumna`, solo en A9, antes de unir. Lo que no coincide va en el commit de la tarea, y su revisión mira las capturas junto al dibujo.

**En cada tarea de pantalla** (antes de su revisión):

1. Correr sus capturas: `$env:E2E_PORT='3112'; $env:CAPTURAS='1'; $env:CAPTURAS_CLASES='1'; P exec playwright test tests/e2e/capturas-clases-<tarea>.spec.ts --project=preparar --project=telefono --project=computadora` → `fidelidad/clases/<ancho>/<estado>.png` a 390, 1024 (con el menú abierto), 1280 y 1440.
2. Ponerlas junto a la página del dibujo (390 con la de celular; 1024, 1280 y 1440 con la de computadora) y mirar: espacios, tamaños, colores, letras, radios, sombras, orden y qué sale y qué no. Los valores, del CSS (archivo:renglón en el commit).
3. A 1024 y 1440 (el dibujo es de 1280) y a 768: nada cortado, encimado ni tapado; si no cabe, se quita primero lo secundario.
4. Contar el texto de apoyo (D-54) y decir por qué se queda cada renglón; decir qué efecto lleva cada parte que se toca o cambia (D-47).
5. Anotar en el commit lo que no coincide y por qué (accesibilidad o lo que la spec dice distinto: el nombre «Agregar una clase», el error que va solo, la pista en lugar de `b1-seg`); lo demás se arregla en el código.
6. La red, con la regla «La red y las pruebas largas, sin vueltas de más» de `RUTA-EJECUCION-2.md` (2026-12-08), que **manda sobre este plan**:
   - **`P red panel`** (el lado que cambia) **en cada tarea**: decir qué capturas cambian y por qué (al encender Clases cambian el menú, la barra y «Más»); la base nueva, **solo con el OK del usuario**.
   - **`P red alumna`** (el lado que no debe cambiar, ~30 min) **solo en la tarea que tocó algo compartido** (`globals.css`, `components/ui`, `components/kit` o un `lib` que use la alumna; en este plan **ninguna tarea de la parte A** toca algo compartido —`components/panel`, `lib/panel` y `components/shell` son del panel, y `use-sign-out.ts` solo lo usa el panel—, así que en la parte A solo corre en A9, antes de unir; en la parte B, B1 por `src/lib/equipo/dia.ts`) **y siempre antes de cada unión a `reservas-2`** (A9 y B13): 0 cambios.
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
import { BotonesHoja, CuerpoHojaD33, NumeroGrande, Pie, Tropiezo } from '@/components/panel/hoja-d33';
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

/** El cuerpo de la hoja, sin la hoja: el orden de D-33 y el error que va solo. */
export function CuerpoHojaD33({ boleto, children, apoyo, secundarias, error, botones }: Pick<HojaD33Props, 'boleto' | 'children' | 'apoyo' | 'secundarias' | 'error' | 'botones'>) {
  return (
    <div className="flex flex-col gap-4">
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

/** Los números grandes en columnas iguales (b1-nums, p1-linea.css:37). */
export function NumerosGrandes({ children }: { children: ReactNode }) {
  return <div className="grid auto-cols-[minmax(0,1fr)] grid-flow-col gap-2">{children}</div>;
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
export function avisarListo(texto: string, deshacer?: () => Promise<ActionResult<unknown>>): void {
  if (deshacer) showUndo(texto, deshacer);
  else toast.success(texto);
}
```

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
| Número grande | radio 20, relleno 14 10, blanco con sombra; número 28/1.1 peso 400; texto 13/1.3 secundario; columnas iguales con 8 | `p1-linea.css:37-41` |
| Renglón chico | 14/1.35, secundario, 8 entre ícono y texto, ícono en tierra; dos seguidos a 8 | `p1-linea.css:43-45` |
| Botones | celular columna al centro, 10 entre ellos, 230 de ancho; computadora renglón al revés, 12; `enFila`: secundario de 44, `0 18`, 14 | `libre-d.css:610-614`; `p6-linea.css:31-34` |
| Botón | 48 de alto, `0 24`, 15/500, píldora | `libre-c.css:16-18` (lo pone `Button` de la 4.4) |
| Error | 14/500 en tierra, ícono de 20, 8; se mece una vez | `libre-c.css:118-119`; `p5-v2.css:231, 252` |
| Tropiezo | ícono 34 trazo 1.5 en tierra; título 21/1.2; texto 15 secundario de 320; relleno 4 0 | `libre-c.css:44-47`; `p1-linea.css:19` |
| Foto en lugar del ícono | 64 | `p1-linea.css:142` |
| Cargando | hueso `#ece5d6`, radio 8, 10 entre huesos, .55 a la mitad, 1,4 s | `libre-linea.css:18`; `libre-c.css:49, 53` |

Movimiento: la hoja sube una vez (la `Sheet`); el error se mece una vez; el hueso respira (1,4 s es del dibujo y es un bucle de carga, no una transición: excepción anotada en el commit). Con movimiento reducido, nada.

- [ ] **Paso 6: Correr.** `P test tests/hoja-d33.test.tsx` → PASA (11 casos). `P exec tsc --noEmit -p .` y `P lint` → en verde. Si `tsc` dice que `Sheet` no tiene `icon`, la 5.1 de la 3d no está unida: parar y avisar (antes de empezar, duda 1 del plan).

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

/** En los próximos 8 días de la semilla, una clase con alguien sin marcar «Llegó» y un lugar libre (A3, A7, A8). */
export async function claseDeMuestra(): Promise<DeMuestra> {
  const r = await runEquipoRead(async (e) => {
    const now = new Date();
    const hoy = studioDate(now);
    for (let i = 0; i < 8; i++) {
      const dia = addDays(hoy, i);
      const c = (await diaParaEquipo(db, e, dia, now)).find(
        (x) => x.status === 'programada' && !x.terminada && x.lugares.some((l) => l.reserva && l.reserva.attendance !== 'llego') && x.lugares.some((l) => !l.reserva && !l.apartado),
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

- [ ] **Paso 10: Commit.** `git -C W add src/components/panel/hoja-d33.tsx src/components/panel/listo.ts src/components/panel/forma.tsx src/components/panel/use-lectura.ts src/lib/panel/lectura.ts src/lib/panel/muestrario.ts src/app/panel/muestrario playwright.config.ts tests/hoja-d33.test.tsx tests/muestrario.test.ts tests/e2e/capturas-piezas-comun.ts tests/e2e/capturas-piezas-hoja-d33.spec.ts` · `git -C W commit -m "Panel: la hoja D-33 con el error que va solo, el «Listo» de arriba, cargando con forma, la lectura que no se pisa y la puerta del muestrario"`, con la lista de diferencias del paso 9. Revisión en agente aparte (Opus, high): contra este plan y la spec, luego la calidad, con las capturas del paso 8 junto al dibujo.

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

function Lista({ alumnas, alElegir }: { alumnas: (AlumnaElegida & { email?: string })[]; alElegir: (a: AlumnaElegida) => void }) {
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
4. **El botón Atrás del navegador:** la hija vive en la dirección. Si la pantalla la abre con `router.push(…&clase=…)`, Atrás quita el parámetro y la pantalla, al leer la dirección, la cierra (y llama `useHijaAbierta(null)`). Por eso `alCerrar` de Clases (B5) hace `router.back()` si la abrió ella misma, o `router.replace(<el día sin &clase>)` si se llegó directo con la clase en la dirección (un aviso, el Inicio): así la ✕, el gesto, el primer paso y Atrás dejan lo mismo, el día. Ejemplo para B5:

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

Hay dos clases de entrada. **Contenido** (`Cambiarla`, `VenderYReservar`, `AlumnaNueva`): se pinta **dentro** de la hoja que ya está abierta (la de la alumna o la de reservar), cambia el título con `CambiaEncabezado`, pone su cuerpo con `CuerpoHojaD33` y sus botones (con «Regresar» = `volver`); al terminar avisa «Listo» y llama `cerrar`. **Hoja propia** (`LlegoSinReserva`): la abre Clases desde una clase de hoy (B5), con `open`. Las de vender usan `recibirAlumnaAction` (`src/app/panel/alumnas/actions.ts:101`) con lo que pide `Recibir` (`src/lib/equipo/llegada.ts:18`): el tipo es `{ classId: string; reformerId?: string; alumna: { studentId: string } | { nueva: DatosAlumna }; paquete?: PaqueteAVender; llegada: boolean }` (sin `tipo`; `reformerId` opcional, no `null`). `VenderYReservar` manda `{ classId: clase.id, reformerId: reformerId ?? undefined, alumna: { studentId: alumna.id }, paquete, llegada: false }`; `LlegoSinReserva`, lo mismo con `llegada: true` (y `alumna: { nueva: datos }` si es nueva). El servidor pide `reservas.alumnas`, `alumnas.alta` si es nueva y `paquetes.vender` (o `paquetes.cortesia`) si lleva paquete (`recibirAlumna`, `llegada.ts:36-38`). **Un solo `CambiaEncabezado` montado a la vez:** una entrada de contenido que usa `PasosReservar` (que pone el suyo) no pone otro.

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
 * Vender y reservar: `recibirAlumnaAction` (app/panel/alumnas/actions.ts) con la forma de `Recibir`
 * (lib/equipo/llegada.ts): `llegada: false` aquí, `llegada: true` en «Llegó sin reserva».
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

/** Los círculos que salen, en el orden del dibujo. A una alumna marcada «Llegó» no se le cancela ni se le cambia. */
export function accionesDeAlumna(p: { datos: AlumnaDeLaClase; attendance: ReservaEquipo['attendance']; hayCancelar: boolean; puedeCambiar: boolean; entradas: EntradasDeAlumnas }): Accion[] {
  const llego = p.attendance === 'llego';
  const r: Accion[] = [];
  if (p.entradas.Cambiarla && p.puedeCambiar && !llego) r.push('cambiar');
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
export function DetalleAlumnaClase({ datos, pila }: { datos: AlumnaDeLaClase; pila: string }) {
  const p = datos.paquete;
  const conBarra = p.classes !== null && p.quedan !== null && p.classes > 0;
  const s = datos.salud;
  const cuidar = s ? [s.lesion, s.embarazo ? 'Está embarazada.' : null].filter(Boolean).join(' ') : '';
  return (
    <div className="flex flex-col gap-3 text-[0.9375rem] leading-[1.4]">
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

- [ ] **Paso 5: Correr.** `P test tests/hoja-alumna-clase.test.tsx` → PASA (12). `P exec tsc --noEmit -p .`, `P lint`.

- [ ] **Paso 6: Su página del muestrario y sus capturas** (con A1 traída). `src/app/panel/muestrario/alumna/page.tsx`: `await puertaDelMuestrario();`, `const { clase, permisos } = await claseDeMuestra();` y `<MuestraAlumna clase={clase} permisos={permisos} abierta={(await searchParams).abierta === '1'} />`. `muestra.tsx` (cliente): el título «La alumna desde la clase»; si no hay `clase` o reserva sin «Llegó» (`clase.lugares.find((l) => l.reserva && l.reserva.attendance !== 'llego')?.reserva`), un renglón «La semilla no tiene una clase con reservas en 8 días.»; si hay, un botón «La alumna desde la clase» y `<HojaAlumnaClase open={abierta} onOpenChange={setAbierta} clase={clase} reserva={reserva} permisos={new Set(permisos as PermissionKey[])} />` (el `Set` con `useMemo`). `tests/e2e/capturas-piezas-alumna.spec.ts`: `alumna` (`?abierta=1`; espera el paquete).

- [ ] **Paso 7: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `alumna-cel#alumna-390` y `alumna-pc#alumna-1280` (en computadora el dibujo la pone en la columna de la clase: aquí se compara el cuadro de `DetalleAlumnaClase`; la columna la pone B8). Mirar: la foto en lugar del ícono, el paquete con su barra, la salud, el teléfono con sus dos botones, los círculos (aquí solo «Cancelar reserva» no sale: no hay `cancelar`; «Su ficha» y «Cambiarla» esperan a Alumnas). Texto de apoyo: «Lugar N» bajo el nombre (dice qué lugar tiene). Efectos: la hoja sube una vez; los círculos se hunden al apretar; al cerrar, el contenido se queda mientras baja.

- [ ] **Paso 8: Commit.** `git -C W add src/components/panel/hoja-alumna-clase.tsx src/lib/panel/telefono.ts src/app/panel/muestrario/alumna tests/hoja-alumna-clase.test.tsx tests/e2e/capturas-piezas-alumna.spec.ts` · `git -C W commit -m "Panel: la alumna desde la clase (su paquete, salud y teléfono; Su ficha y Cambiarla esperan a Alumnas; cancelar solo si no llegó)"`, con las diferencias del paso 7. Revisión en agente aparte (Opus, high), que mira además que la salud solo sale de lo que manda el servidor y no va a ningún `console`, con las capturas junto al dibujo.

---

### Tarea A8: Reservar por una alumna

Spec: 6.1 («Reservar por una alumna») y 6.2 («Reservar por una alumna»: buscar, la clase, el lugar; lugar ganado, sin clases, clase llena; vender sin salir; «Es una alumna nueva»; cambiar con `cambiarPorAlumnaAction`). Dibujo: `reservarP` (`p1-linea.js:277-304`, p7 y p8) y la rama sin clases de `vender6` (`p6-linea.js:290-297`). De la 3d: 4.4, 4.6, 4.2 (`Pista`, el día al reservar desde la ficha). Servidor: `reservarPorAlumnaAction`, `cambiarPorAlumnaAction`, `diaAction`, `claseAction` (`src/app/panel/clases/actions.ts`); los errores salen de `book` y `paraEquipo` (`src/lib/booking/core.ts:38-58`, `src/lib/equipo/reservas.ts`). Depende de: A1, A2, A3, A4, A6.

**Files:**
- Create: `src/lib/panel/reservar.ts` (puro: pasos y qué dijo el servidor)
- Create: `src/components/panel/hoja-reservar.tsx` (`HojaReservar`, `PasosReservar`, `PasoSinClases`, `PasoLlena`)
- Create (su página del muestrario): `src/app/panel/muestrario/reservar/page.tsx` y `muestra.tsx`
- Test: `tests/hoja-reservar.test.tsx`, `tests/e2e/capturas-piezas-reservar.spec.ts`

**Los pasos.** Sin alumna: buscarla (hoja alta). Sin clase: elegirla entre las del día que se pueden reservar. Luego el lugar, con la figura grande. Desde una clase (Clases) llega la clase; desde la ficha («Reservarle», Alumnas), la alumna, el día y los días que se pueden elegir (`dias`): arriba de la lista de clases sale la pista del día (4.2; con más de cinco días no cabe en un renglón y van flechas, duda 16).

**Permisos (cambio aceptado 7, corregido).** `HojaReservar` y `PasosReservar` reciben `permisos`: «Venderle un paquete» sale solo con `ENTRADAS_ALUMNAS.VenderYReservar` **y** `paquetes.vender` o `paquetes.cortesia`; «Es una alumna nueva», solo con `ENTRADAS_ALUMNAS.AlumnaNueva` **y** `alumnas.alta` (lo que pide `recibirAlumna`, `src/lib/equipo/llegada.ts:36-38`). Reservar lo vuelve a revisar el servidor (`reservas.alumnas`) y cada clase trae `acceso.reservar`. **Lo que dice el servidor** solo llega como texto (`ActionResult` no trae el tipo de error): `queDijo` lo lee y la prueba lo amarra a los errores de verdad (`PlaceTakenError`, `ClassFullError`, `NoCreditError` con `paraEquipo`), así un cambio de texto en el servidor rompe la prueba y no la hoja.
- **Lugar ganado:** se vuelve a leer la clase (`claseAction`), la figura se refresca, el elegido se suelta y sale solo el error «Alguien acaba de tomar el lugar 4. Elige otro.» (dibujo, paso `error`). Si ya no queda libre, «llena».
- **Sin clases:** «A Regina no le quedan clases». Con `ENTRADAS_ALUMNAS.VenderYReservar`: «Véndele un paquete aquí mismo y queda reservada.», «Venderle un paquete» y «Elegir a otra alumna» (`vender6`); sin ella: «Para reservarle necesita un paquete.» y solo «Elegir a otra alumna».
- **Clase llena:** «Esta clase ya está llena», con «Ver las clases de este día» y «Elegir a otra alumna» (sin «Anotarla en la lista de espera»: duda 6).
- **Listo:** «Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.», sin «Deshacer» (duda 8).

- [ ] **Paso 1: La prueba que falla.** `tests/hoja-reservar.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), diaAction: vi.fn(), claseAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn() }));

import { PasoLlena, PasoSinClases, PasosReservar } from '@/components/panel/hoja-reservar';
import { ClassFullError, NoCreditError, PlaceTakenError } from '@/lib/booking/core';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { paraEquipo } from '@/lib/equipo/reservas';
import type { EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import { clasesParaReservar, hayLugarLibre, pasoTrasFallo, primerPaso, queDijo, textoGanado, textoListo, textoLugares } from '@/lib/panel/reservar';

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
import { clasesParaReservar, pasoTrasClase, pasoTrasFallo, primerPaso, queDijo, textoGanado, textoListo, textoLugares, type PasoReservar } from '@/lib/panel/reservar';
import type { PermissionKey } from '@/lib/permissions/catalog';

type Comun = {
  /** El día de la clase ("2026-12-09"): de él salen las clases si no llega una. */
  dia: string;
  /** Desde la ficha («Reservarle», Alumnas): los días que se pueden elegir; arriba de las clases sale la pista del día. */
  dias?: string[];
  clase?: ClaseEquipo;
  alumna?: AlumnaElegida;
  /** Cambiarla de clase o de lugar (con `alumna`): usa `cambiarPorAlumnaAction`. */
  cambiar?: { bookingId: string; studentId: string };
  /** Con él se decide si salen «Venderle un paquete» y «Es una alumna nueva»; la reserva la vuelve a revisar el servidor. */
  permisos: ReadonlySet<PermissionKey>;
  alTerminar?: () => void;
};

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
  const titulo = cambiar ? 'Cambiarla de clase' : 'Reservar por una alumna';
  const tituloDe: Record<PasoReservar, string> = { buscar: titulo, clase: '¿A qué clase?', lugar: titulo, 'sin-clases': titulo, llena: titulo };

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
      const r = cambiar
        ? await cambiarPorAlumnaAction({ studentId: cambiar.studentId, bookingId: cambiar.bookingId, toClassId: cual.id, reformerId: lugar })
        : await reservarPorAlumnaAction({ studentId: quien.id, classId: cual.id, reformerId: lugar });
      if (r.ok) {
        avisarListo(textoListo(quien.name, numero, cual.time));
        alTerminar?.();
        cerrar();
        return;
      }
      const q = queDijo(r.message);
      if (q === 'ganado' || q === 'llena') {
        const nueva = await claseAction(cual.id);
        if (nueva.ok) setCual(nueva.data);
        setLugar(null);
        setPaso(pasoTrasFallo(q, nueva.ok ? nueva.data : cual));
        setError(q === 'ganado' ? textoGanado(numero) : null);
        return;
      }
      setPaso(pasoTrasFallo(q, cual));
      setError(q === 'otro' ? r.message : null);
    });
  };

  return (
    <>
      <CambiaEncabezado icono={ICONO} titulo={tituloDe[paso]} alta={paso === 'buscar'} />
      {paso === 'buscar' ? (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          <BuscarAlumnaPaso
            alElegir={trasAlumna}
            pie={AlumnaNueva && puedeAlta ? <FilaNueva alTocar={() => setAparte('nueva')} /> : undefined}
          />
        </CuerpoHojaD33>
      ) : paso === 'clase' ? (
        <CuerpoHojaD33 botones={null}>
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
              {clasesParaReservar(clases.datos).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => (setCual(c), setLugar(null), setError(null), setPaso(pasoTrasClase(c)))}
                    className="w-full rounded-[1.5rem] text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:active:scale-[.98]"
                  >
                    <BoletoClase como="span" tamano="lista" hora={c.time} coach={c.coach} detalle={<><FiguraLugares lugares={lugaresDeClase(c)} etiqueta={`Clase de ${laHora(c.time)}`} />{textoLugares(c)}</>} />
                  </button>
                </li>
              ))}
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
                  {guardando ? 'Reservando…' : lugar ? `${cambiar ? 'Cambiar al' : 'Reservar en el'} lugar ${cual.lugares.find((l) => l.reformer.id === lugar)?.reformer.number}` : 'Elige un lugar'}
                </Button>
              }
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

- [ ] **Paso 5: Correr.** `P test tests/hoja-reservar.test.tsx` → PASA (13). `P exec tsc --noEmit -p .`, `P lint`.

- [ ] **Paso 6: Su página del muestrario y sus capturas** (con A1 traída). `src/app/panel/muestrario/reservar/page.tsx`: `await puertaDelMuestrario();`, `const { dia, clase, permisos } = await claseDeMuestra();` y `<MuestraReservar dia={dia} clase={clase} permisos={permisos} abierta={…} />` con `abierta` = `reservar`, `lugar` o `llena` (de `searchParams.abierta`; otro, `null`). `muestra.tsx` (cliente): el título «Reservar por una alumna»; sin `clase`, un renglón «La semilla no tiene una clase con reservas en 8 días.»; con ella, `const perms = useMemo(() => new Set(permisos as PermissionKey[]), [permisos])`, `const llena = { ...clase, lugares: clase.lugares.map((l) => (l.reserva ? l : { ...l, apartado: true })) }`, `const IVONNE = { id: 'muestra', name: 'Ivonne', lastName: 'Cruz' }` (no existe en la base: la hoja del lugar se mira, no se reserva), tres botones («Reservar por una alumna», «Reservar: el lugar», «Reservar: llena») y tres hojas: `<HojaReservar dia={dia} clase={clase} permisos={perms} …/>`, la misma con `alumna={IVONNE}` y la de `llena` con `alumna={IVONNE}`. Ninguna prueba aprieta «Reservar en el lugar …»: el muestrario no cambia la semilla. `tests/e2e/capturas-piezas-reservar.spec.ts`: `reservar` (`?abierta=reservar`, «¿Para quién?»), `reservar-lugar` (`?abierta=lugar`, tocar el `label` del primer libre; el botón encendido) y `reservar-llena` (`?abierta=llena`, «Esta clase ya está llena»).

- [ ] **Paso 7: Comprobación visual, antes de su revisión** («Cómo se cierra cada tarea de pantalla», «Para las piezas»). Dibujo: `reservar-cel,p.reservar.paso=buscar#buscar-390`, `reservar-cel,p.reservar.paso=lugar#lugar-390`, `reservar-cel,p.reservar.paso=error#ganado-390`, `reservar-cel,p.reservar.paso=llena#llena-390`, `reservar-pc,p.reservar.paso=buscar#buscar-1280`, `reservar-pc,p.reservar.paso=lugar#lugar-1280`, y del bloque 6 `vender6-cel,p.vender6.paso=sincl@390x844#sincl-390` y `vender6-pc,p.vender6.paso=sincl@1280x800#sincl-1280`. Mirar: el boleto blanco (bloque 6), el renglón de la alumna con «Cambiar», los cinco lugares, el aviso a la alumna, el tropiezo, los botones (celular uno sobre otro; computadora en un renglón), el error en el lugar del apoyo. Texto de apoyo, y por qué se queda cada renglón: «Le avisamos a … en su app y por correo.» (le llega a otra persona), «Véndele un paquete aquí mismo y queda reservada.» (spec 3), «Para reservarle necesita un paquete.» (dice por qué no se puede); «No hay clases que reservar» y «llena», sin frase. Efectos: la hoja sube una vez; los pasos cambian dentro sin volver a subir; el elegido da su brinquito; el error se mece; al apretar se hunde. En el commit, lo que no coincide y por qué: los botones de «llena» (sin lista de espera, duda 6), el ícono de reservar (duda 10), el error en el lugar del apoyo (D-54), «Hace poco» (duda 4), sin «Usa 1 clase…» (duda 5), sin «Deshacer» al reservar (duda 8).

- [ ] **Paso 8: Commit.** `git -C W add src/lib/panel/reservar.ts src/components/panel/hoja-reservar.tsx src/app/panel/muestrario/reservar tests/hoja-reservar.test.tsx tests/e2e/capturas-piezas-reservar.spec.ts` · `git -C W commit -m "Panel: reservar por una alumna (buscarla, la clase, el lugar; lugar ganado, sin clases y llena; vender y alumna nueva esperan a Alumnas y a su permiso)"`, con las diferencias del paso 7. Revisión en agente aparte (Opus, high), con las capturas junto al dibujo.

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

> **Pendiente:** la parte B (B1 a B13) se junta aquí después del OK del usuario a la parte A (2026-12-08). Sus tareas ya están escritas aparte y pasan por su propia revisión.

<!-- PARTE B1 -->

<!-- PARTE B2 -->

---

## Dudas (con recomendación; se contestan antes de aprobar el plan)

**Para el usuario** (cambian lo que se ve o el orden de trabajo):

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
11. **«La que sigue» arriba del día en computadora** (una variante del dibujo, `d-sig`): la spec no la nombra en Clases y el Inicio ya la tiene. *Recomiendo* no ponerla; antes de B3 se mira la captura del dibujo elegido y, si sale, se te pregunta.
12. **En computadora, ¿se abre una clase sola al llegar?** El dibujo enseña la columna de la clase siempre llena. *Recomiendo* no: el día ocupa todo el ancho hasta que se toca una clase (la dirección del Inicio sí abre la suya).
13. **La hora en que se canceló una clase y quién dejó la nota** («La canceló Ximena · 8:40», «la dejó Dani»): la lectura no los trae. *Recomiendo* quitarlos (poco texto). Si los quieres, B1 los suma a la lectura del día (sin migración).
14. **«Las alumnas ven hasta … Lo demás se abre solo…»** en la semana (`b1-wl`): cada día que aún no ven ya dice «Se abre el …». *Recomiendo* quitarlo (D-54).
15. **Volver a abrir un día cerrado** pide `clases.abrir` y cerrarlo `clases.cancelar` (servidor de la 2b). *Recomiendo* enseñar «Volver a abrir…» solo a quien tenga `clases.abrir` (hoy, Gerencia).
16. **El día al reservar desde la ficha** («Reservarle», Alumnas): la spec pone la pista en «el día al reservar», pero no dice cuántos días se ofrecen. *Recomiendo* la pista con los días que pase Alumnas («Lun 23», hasta cinco) y, si son más de cinco (no caben en un renglón), flechas de día anterior y siguiente con el día al centro. Cuántos días ofrece lo decide el plan de Alumnas.

**Decidido en el plan sin preguntar** (técnico o ya dicho por la spec; se puede cambiar):

- `clases.nota_todas` no existe aún: la nota, la lista y la salud siguen a lo que la clase dice que se puede (`ClaseEquipo.acceso`); el permiso lo crea el plan de Ajustes.
- Los días de celular piden una lectura corta (`ventanaDeDiasAction`, B1), no la semana varias veces; `ClaseEquipo.cancelada` se suma a la lectura del día con las columnas de la 0023 (sin migración).
- Las últimas alumnas abiertas, en el aparato (`localStorage`), sin correo ni teléfono.
- La dirección suma `&vista=semana&semana=<lunes>` sin tocar el contrato con el Inicio.
- Los nombres internos de la 2b que dicen «abrir» (`alguienAbrio`, `abrirClaseAction`) se quedan; los textos de pantalla dicen «agregar». Si al cumplirse S1 el error de carrera aún dice «abrir una clase», se le avisa a la 2b (no se cambia aquí).
- El hueso de cargando respira en 1,4 s, como el dibujo: es un bucle de carga, no una transición (con movimiento reducido no se mueve); con la curva única (`CURVA_UI`), de ida y vuelta.
- **Cargando en el panel = `Forma`** (el hueso que respira). Se le avisa a la 3d que su `loading.tsx` del panel (paso 6) use `Forma` y no `.luma-skel`, para que el panel no tenga dos formas de cargar; el desplegable de Avisos (5.19) puede quedarse con la suya hasta entonces. Si el usuario prefiere el brillo que corre, es al revés y `Forma` lo toma.
- La cuenta de Recepción y la coach de Clases para las pruebas son nuevas (B2); cada cuenta nueva entra con una IP de mentira (`x-real-ip`) por el límite de 5 entradas por minuto. Al cambiar de coach en B11 se usa Valeria (fundadora, sin cuenta de prueba).
- Las pruebas de Clases no se corren cruzando la medianoche (o con `test:e2e:hora` a una hora fija).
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

## Revisión propia contra la spec

<!-- REVISION -->
