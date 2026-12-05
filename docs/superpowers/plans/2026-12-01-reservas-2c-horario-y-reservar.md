# Reservas 2c (horario y reservar): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que una alumna vea el horario (sin cuenta y con cuenta, por día y por semana, con su filtro de coach), elija su lugar en el salón, reserve, vea su reserva hecha y, la primera vez, le ofrezcamos los recordatorios y poner LÜMA en su inicio; con su saldo a la vista y sin que se le obligue a comprar cuando se queda sin clases.

**Architecture:** Todo lo que decide sale del módulo de reglas del 2a (`src/lib/booking/`): aquí no se escribe ninguna regla nueva. Encima va una capa de lectura para las pantallas en `src/lib/alumna/` (el horario de la semana, el saldo, los lugares de una clase, los precios, la columna derecha y la reserva hecha), con funciones puras probadas y cargadores que leen la base. Las pantallas viven en `src/components/alumna/horario/` y `src/components/alumna/reservar/`, con la línea de la web que dejó el 2b. El estado de la vista (día, Día o Semana, coach) va en la dirección (`?dia=`, `?vista=`, `?coach=`) y se cambia con `history.replaceState`, sin pedir nada al servidor; Día o Semana además se guarda en la cuenta. `/` es el horario; `/clase/[id]` es el mismo horario con «Elige tu lugar» encima (hoja en celular, columna derecha en computadora); `/clase/[id]/hecha` es la reserva hecha.

**Tech Stack:** Next.js 16 (App Router, acciones de servidor, `refresh()` de `next/cache`), Drizzle (PGlite en pruebas), Base UI (Dialog), Tailwind 4, lucide-react, Vitest y Playwright. Dependencia nueva: `@number-flow/react` 0.6.2 (el saldo que sube contando).

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, cambiada el 2026-12-01: «De dónde sale», «Decisiones del usuario», secciones 1, 3, 4, 5 («Horario y reservar» y «Paquetes»), 6, 7 y 10 (paquete 2c).

**Escrito el 2026-12-01** desde la rama `reservas-2c`, salida de `3ff0dc8` (el plan del 2b corregido), mientras otra sesión programa el 2b. **Antes de ejecutarlo hay que revisarlo contra lo que haya quedado del 2b** (sección «Antes de empezar»): este plan usa sus nombres y sus piezas tal como los dejó escritos su plan, y el 2b puede cambiarlos al programarse.

**Revisado el 2026-12-01** por un revisor aparte (informe en `luma\research\revisiones\plan-2c-2026-12-01.md`) y corregido con lo que decidió el usuario: el aviso de «sin clases» solo a quien se le acabaron, una vez cada vez que se le acaban (lectura 9); el horario enseña todo lo que ya se puede reservar, de hoy a hoy + `abreDias` (lectura 1); el último lugar ganado por otra deja la clase llena (lectura 10); una sola cuenta de lugares en `src/lib/booking/core.ts` (tarea 3); `volver` también con un paso pendiente de la primera vez (tarea 12); «lugar tomado» se prueba desde la tarea 12; C6 ya no espera a Fable.

**Puesto al día el 2026-12-02** con las pantallas del 2c cerradas (`ELECCIONES-2C.md`, artifact Qfe894A7… v3) y la spec cambiada (`cf97b22`). Las tareas 1 a 15 están hechas y unidas (`f8aacc6`). Las tareas 16 a 27 son nuevas o se reescribieron: ver «Las pantallas cerradas del 2c», con su orden, sus modelos y sus lecturas 22 a 32.

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2c`, rama `reservas-2c`. En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo;
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway en ese momento; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar una página, un layout o una acción, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las que tocan a este paquete: `01-app/03-api-reference/04-functions/refresh.md`, `use-search-params.md`, `use-router.md`, `not-found.md`, `redirect.md` y `01-app/03-api-reference/03-file-conventions/dynamic-routes.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`.
- **Pruebas de navegador:** usan el puerto 3100 y una sola sesión las corre a la vez. **Antes de correrlas, avisar al usuario** (regla de `..\..\RUTA-EJECUCION-2.md`). Las de la alumna son los archivos `tests/e2e/*.alumna.ts`; se corren con `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora <archivo>`.
- **Textos:** se copian del diseño tal cual. Donde el diseño usa datos de ejemplo (Sofía, Mary Tere, las 10:00, el reformer 3, 8 clases), van los reales.
- **El diseño (la referencia visual)** es la línea de la web, en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\`:
  - computadora: el artifact SQ1EewskWa6habf3MVkDzc (versión 7) con las elecciones de `ELECCIONES-V7.md`; renglones 1 y 9 a 16 de `PASOS` (`taller-compu.js`);
  - celular: WAqhytWRXdAYhPBUuapPiq (versión 11, «Mi línea de celular, cerrada») y 96FYUUwqcbBpmSGNHifQUf (versión 6: sin clases y la reserva hecha con foto);
  - **las capturas y las medidas del 2c ya sacadas:** `referencia-2c\` (`compu-*.png`, `celular-*.png` y `estilos-calculados.json`, con el tamaño de letra, los colores, los radios y los espacios que calcula el navegador en cada pieza). Se vuelven a sacar con `node herramientas\referencia-2c.cjs referencia-2c` (lee `_local-compu.html`, `_local.html` y `_local-cel2.html`).
  - El código de cada pieza está en `pantallas.js` (funciones `horario`, `clasesDe`, `estado`, `lugar`, `hechaP`, `hechaPc`, `avisos`, `avisosPc`, `instalar`, `sinclases`, `menuLadoPc`, `saldoLadoPc`, `rejaPc`, `diaPc`, `railPc`, `railReservaPc`, `horMainPc`, `coachPc`, `tabsPc`, `pubPc`, `papelitos`) y sus estilos en `linea.css`.
- **Si el código y el diseño no coinciden**, se ajusta el código, salvo por accesibilidad o por lo que dice «Lecturas de este plan»; esas diferencias se anotan en el commit.
- **Tierra solo de acento; sin cajas ni franjas de color para avisar** (ícono, letra y línea fina); nada en negro puro.
- **Lo del 3 y del 4 no se pinta:** comprar, regalar, «Comprar otro igual», «Tu último paquete», Elige tu paquete, las tarjetas «Comprar paquete» y «Regalar clases», «Mi lugar de siempre», invitada e «Invita a una amiga». Donde el diseño los tiene, queda un comentario que dice quién los pone y en qué renglón del diseño están. Ningún texto de «próximamente».
- **Datos de salud:** este paquete no los lee.

## Antes de empezar

El 2b se programó después de escribir este plan. Antes de la tarea 1:

- [ ] Confirmar en `..\..\RUTA-EJECUCION-2.md` que **C4** está cumplido (el 2b terminó y está unido a `reservas-2`). Si no, decirle al usuario y no empezar.
- [ ] Traer lo de la integración: `git merge reservas-2`. Trae el 2a, el 2b y lo que se haya unido después.
- [ ] **Revisar este plan contra lo que quedó del 2b.** Cada nombre de la tabla siguiente tiene que existir con esa forma. Para cada renglón, correr su búsqueda; si algo cambió de nombre o de forma, corregir el plan (todas las tareas que lo usan) antes de empezar, y decírselo al usuario.

| Lo que usa este plan | Dónde lo dejó el 2b | Búsqueda |
|---|---|---|
| `getAlumna()`, tipo `Alumna` con `id`, `name`, `lastName`, `email` | `src/lib/alumna/session.ts`, `student.ts` | `grep -n "export" src/lib/alumna/session.ts src/lib/alumna/student.ts` |
| `runAlumnaAction(fn)` que devuelve `ActionResult` | `src/lib/alumna/action.ts` | `grep -n "export async function runAlumnaAction" src/lib/alumna/action.ts` |
| `AlumnaShell` con `pass`; `AppColumns` con `rail` | `src/components/alumna/shell.tsx` | `grep -n "export function" src/components/alumna/shell.tsx` |
| `Vitrina({ children })` | `src/components/alumna/vitrina.tsx` | `grep -n "export function Vitrina" src/components/alumna/vitrina.tsx` |
| `AButton`, `aButton`, `ATextLink`, `aTextLink`, `ANotice`, `ASheet`, `ASheetHeader`, `ASheetFooter`, `Marca`, `useDesktop` | `src/components/alumna/` | `grep -rn "^export" src/components/alumna/*.tsx src/components/alumna/*.ts` |
| `NAV` con Reservar y `also: ['/clase']` | `src/lib/alumna/menu.ts` | `grep -n "'/clase'" src/lib/alumna/menu.ts` |
| `student.noClassesNoticeAt`, `student.scheduleView` | `src/db/schema/booking.ts` | `grep -n "noClassesNoticeAt\|scheduleView" src/db/schema/booking.ts` |
| `/clase/<id>` aceptado por `safeReturn` y Conócete con «Guardar y elegir mi lugar» | `src/lib/alumna/safe-return.ts`, `src/app/alumna/entrar/` | `grep -rn "elegir mi lugar" src/app/alumna/entrar` |
| Las páginas `/`, `/cuenta`, `/entrar` y el layout `(app)` | `src/app/alumna/(app)/page.tsx`, `layout.tsx`, `cuenta/page.tsx`, `src/app/alumna/entrar/page.tsx` | `ls "src/app/alumna/(app)" src/app/alumna/entrar` |
| Los valores `--a-card`, `--a-sand`, `--a-txt2`, `--a-hair`, `--a-veil`, `--a-card-shadow`, `--a-ease` | `src/app/alumna/alumna.css` | `grep -n "\-\-a-" src/app/alumna/alumna.css` |
| `createCodeLimiter`, `CODES_PER_IP`, `createAlumnaAuth`, `fixedCode` | `src/lib/alumna/code-limit.ts`, `src/lib/alumna-auth.ts` | `grep -n "createCodeLimiter\|fixedCode" src/lib/alumna-auth.ts src/lib/alumna/code-limit.ts` |
| La foto fija en `FOTOS` | `scripts/fotos-alumna.ts` | `grep -n "FOTOS" scripts/fotos-alumna.ts` |
| Ayudantes de navegador: `ALUMNA`, `SOFIA`, `esComputadora`, `pedirCodigo`, `escribirCodigo`, `visit`, `revisarAccesibilidad` | `tests/e2e/alumna-helpers.ts` | `grep -n "export" tests/e2e/alumna-helpers.ts` |
| La constante `datos` y las alumnas de prueba (Sofía, Carla) | `scripts/e2e-prepare.ts` | `grep -n "const datos\|sofia@prueba.mx" scripts/e2e-prepare.ts` |
| El proyecto `alumna-preparar` con `testMatch: /alumna\.setup\.ts/` | `playwright.config.ts` | `grep -n "alumna-preparar" playwright.config.ts` |
| Las pruebas que esperan «Horario» como título (la tarea 10 las cambia todas) | `tests/e2e/armazon.alumna.ts`, `entrar.alumna.ts` y las que agreguen las tareas 13 a 15 del 2b | `grep -n "name: 'Horario'" tests/e2e/*.alumna.ts` |
| `RefreshAlumnaSession` montado en el layout `(app)` (la tarea 10 lo deja ahí) | `src/app/alumna/(app)/layout.tsx` | `grep -n "RefreshAlumnaSession" "src/app/alumna/(app)/layout.tsx"` |
| El proxy reescribe la dirección de la alumna con `NextResponse.rewrite(url)` (la tarea 12 le agrega un encabezado) | `src/proxy.ts`, `src/lib/alumna/host.ts` | `grep -n "route.kind === 'rewrite'" -A4 src/proxy.ts` |
| Entrar respeta `volver` también a la mitad de la primera vez | `src/app/alumna/entrar/page.tsx` | `grep -n "safeReturn(volver)" src/app/alumna/entrar/page.tsx` |

- [ ] Revisar también si Fable ya entregó dibujos de `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md` (la pasada de pantallas compartidas estaba para el viernes 2026-12-04). Si los hay, mandan esos dibujos en las tareas marcadas con **⚑ Fable**.
- [ ] `P install --frozen-lockfile`
- [ ] Si no existe, `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [ ] `P test tests/schema-reservas-2b.test.ts tests/booking-seed.test.ts` → pasan. Es la señal de que están las columnas del 2c y el horario real.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`).

| Cuándo | Punto | Qué se le dice |
|---|---|---|
| La tarea 15 terminó con todo en verde y `reservas-2c` está unida a `reservas-2` (en local) | **C5** | El horario funciona y está unido: el 2d ya puede hacer «cambiar de clase». Si el 2d ya está unido, se cumple también **C6** (2e-espera). Quedan pendientes de Fable cómo se ve «lugar tomado» y la pestaña Paquetes (tareas 16 y 17); `/paquetes` da 404 hasta la 17. |
| Las tareas 16 a 27 terminaron y están unidas | (2c completo) | El 2c está completo. **C6** ya está cumplido (no las esperaba). El 2d ya puede hacer «Quitar la pausa» en `/paquetes?quitar=pausa`, y el 2e-espera cambiar la clase llena por la lista de espera. |

Si al unir a `reservas-2` choca una migración: este paquete **no crea migración** (las columnas que usa ya están en la 0017 del 2b). Si aparece una, es de otra rama.

Orden de las tareas: 1 a 7 son del servidor; 1, 2 y 6 se pueden hacer a la vez; la 3 va después de la 1 (las dos tocan `src/lib/booking/core.ts`); 4 y 5 van después de la 3, y la 7 después de la 5. La 8 (datos de prueba) y la 9 (piezas) se pueden hacer en cuanto estén 1 a 7. De la 10 a la 15 van en fila (comparten el puerto 3100). De la 16 a la 27, el orden está en «Las pantallas cerradas del 2c», «Orden y modelos».

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| Cómo se nombra a cada coach («Valeria», no «Valeria de Santiago Ruiz»); pendiente que dejó el 2a | 1 |
| El reparto de ejemplo con una coach por turno, como el estudio real | 2 |
| El horario de la semana en el servidor: días, clases, estados y coaches con foto | 3 |
| Tu saldo (menú de computadora y Tu cuenta) | 4 |
| Los lugares de una clase, el reformer sugerido y si tiene clase para esa fecha | 5 |
| Los precios y los paquetes que se enseñan | 6 |
| Reservar (con lugar tomado y clase llena), Día o Semana recordado, el aviso de «sin clases» una vez cada vez que se le acaban, la columna derecha y la reserva hecha | 7 |
| Datos para las pruebas de navegador | 8 |
| Las piezas nuevas de la línea: foto de coach, salón con sus reformers, saldo, ventana al centro, papelitos y efectos | 9 |
| Horario con cuenta (día, semana, coach, sin mosaico), la columna derecha y el saldo | 10 |
| Horario sin cuenta y precios (también detrás de Entrar) | 11 |
| Elegir lugar | 12 |
| Reserva hecha, y tras la primera reserva «¿Te recordamos tu clase?» y «Pon LÜMA en tu inicio» | 13 |
| Sin clases: el aviso una vez y las siguientes veces | 14 |
| Fidelidad, accesibilidad, README y unir (C5) | 15 |
| Lugar tomado, «Reservando…» y la nota en dos renglones | 16 |
| La pestaña Paquetes (tu paquete en el boleto, la lista, las fichas con nombre, Bueno saber) | 17 |
| La lectura de Paquetes: tu paquete en sus nueve casos, para qué alcanza y el nombre de la ficha | 18 |
| La lectura de «Ver movimientos» | 19 |
| La pantalla «Ver movimientos» | 20 |
| El botón apagado con su dato | 21 |
| La clase que ya no se puede reservar, con sus casos | 22 |
| El horario por día: «Reservas cerradas», el turno que ya pasó, la tira que se desliza y lo vacío al centro | 23 |
| La semana por páginas | 24 |
| El menú de coach que sale de la pastilla | 25 |
| El saldo del menú, «Tu camino» de la columna y «Tu paquete venció» | 26 |
| Fidelidad, accesibilidad, revisión y unir | 27 |

**No entra en el 2c:**

- Comprar, pagar, regalar, «Comprar otro igual», «Tu último paquete», Elige tu plan y Elige tu paquete (3). Elige tu plan y Elige tu paquete (renglones 5 y 17 de computadora, 96FYU…) son referencia visual de la tarea 17, no se programan.
- «Mi lugar de siempre», invitada, «Invita a una amiga» (4).
- La lista de espera: tocar una clase llena (2e-espera). Aquí una clase llena no se toca, y si se abre por su dirección dice «Esta clase está llena.» (lectura 28).
- «Quitar la pausa» (2d): la hoja «¿Quitamos la pausa?» y su acción. Aquí solo sus botones, que llevan a `/paquetes?quitar=pausa`.
- El interruptor «Se puede reservar» de cada clase (panel, 2B).
- Mis clases, cambiar de lugar o de clase, cancelar y Tu camino completo (2d). «Ver mis clases» lleva a `/mis-clases`, que existe cuando se une el 2d.
- Guardar el aparato para los avisos y mandar los avisos (2e). Aquí «Sí, avísame» solo pide el permiso del navegador.
- La página `/cuenta/instalar`, su renglón del menú y el QR de computadora (2f). Aquí solo la hoja «Pon LÜMA en tu inicio» tras la primera reserva y desde Reserva hecha.
- Las transiciones de vista entre pantallas (2f).

## Correcciones para la spec 2A

Se anotan aquí y se pasan a la spec en la tarea 15 (step 6), después de unir `reservas-2`, para no chocar con los cambios que el 2b le haga mientras tanto. La 3 y la 6 las aprobó el usuario el 2026-12-01; la 1, la 2, la 4 y la 5, el 2026-12-02. Todas están ya en la spec.

1. **«Pon LÜMA en tu inicio» (sección 5, «Horario y reservar»).** El renglón dice `instalar` (`cel2`) en celular. La pantalla ya está redibujada y cerrada en celular: **WAqhy… versión 11, paso 11** (función `instalar` de `pantallas.js`, con iPhone y Android). En computadora no existe. Cambiar «`instalar` (`cel2`)» por «Pon LÜMA en tu inicio (WAqhy…, paso 11)». En la sección «Avisos y cuenta», renglón `/cuenta/instalar`, la parte de celular también pasa a ser esa pieza, en página; `instalar9`, `noap9`, `cel` y `celNo` quedan solo como referencia de lo que falta (computadora con QR), que va a `PENDIENTES-FABLE.md`.
2. **A quién le toca.** La hoja que sale tras la primera reserva y desde Reserva hecha es del **2c**; la página `/cuenta/instalar`, su renglón en el menú y lo de computadora son del **2f**, que reutiliza la pieza `InstallSteps` que deja el 2c. Anotarlo en la sección 10 (paquetes 2c y 2f).
3. **Sin clases (secciones 1, 5 y «Decisiones del usuario»). Aprobada por el usuario el 2026-12-01.** El aviso al centro sale **a quien se le acabaron las clases** (tuvo paquete), **una vez cada vez que se le acaban**: si después recibe otro paquete y se le vuelve a acabar, le sale otra vez. Quien nunca ha tenido paquete llega directo a Elegir lugar con el botón apagado, «Todavía no tienes clases.» y «Ver paquetes» (lectura 9 de este plan). Cambiar «una sola vez» por eso en las secciones 1 y 5 y en la tabla de decisiones, y el comentario de `student.noClassesNoticeAt` en la sección 3 si lo nombra.
6. **Horario y reservar (sección 5).** «7 días» del horario quiere decir todo lo que ya se puede reservar: de hoy a hoy + `abreDias` (con 7, de martes 1 a martes 8; el mismo día de la semana sale dos veces). Decidido por el usuario el 2026-12-01: una clase se puede reservar desde que aparece en el horario, y la regla 3 del 2a no cambia.
4. **Dependencias (sección 2).** Los papelitos se hacen con CSS, como el diseño; `canvas-confetti` no hace falta en el 2c.
5. **Dudas para las dueñas (sección 11)**, nuevas: cómo se llama a cada coach en la app (nombre corto) y el reparto real por turno con las coaches que no tienen ficha (Cami, José, Ross y Andy). La segunda ya estaba («Coach de cada hora»); la primera es nueva.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **Qué días se ven** (decidido por el usuario el 2026-12-01). Todo lo que ya se puede reservar: de hoy a hoy + `abreDias`, sin los días que no tienen clases. Es la misma cuenta de la regla 3 del 2a (`bookingWindow`: se abre con `daysBetween <= abreDias`), así que una clase se puede reservar desde que aparece en el horario. Con el valor de arranque (7), si hoy es martes 1 se ve hasta el martes 8: el mismo día de la semana sale dos veces, en la tira y en el cuadro (normalmente 7 días con clases, porque el domingo no hay). Si el estudio sube `abreDias`, la tira y el cuadro crecen. Cómo se ven dos martes en la tira y en el cuadro, y que en celular quepan 7 botones (de unos 43 px de ancho), va a `PENDIENTES-FABLE.md` (tarea 15).
2. **Con qué vista abre.** Con cuenta, la que eligió (`student.scheduleView`); si no ha elegido, por día (lo aceptó el usuario en la línea de celular). Sin cuenta, como se cerró: celular por día, computadora por semana; no se guarda.
3. **El estado de la vista va en la dirección** (`?dia=2026-12-03`, `?vista=semana`, `?coach=<id>`) y se cambia sin pedir nada al servidor. Así, al cerrar Elegir lugar se regresa al mismo día y con el mismo filtro.
4. (Cambiada el 2026-12-02: en celular la pastilla abre un menú y el día enseña solo sus clases; ver lecturas 30 y la tarea 25.) **El filtro de coach** atenúa las clases de las demás (no las esconde) y dice «Solo las clases de Mary Tere. Ver todas.» como en computadora. En computadora son las caritas junto al título. En celular es el botón «Coach» de la cabecera, que abre una hoja con la lista («Todas las coaches» y cada coach con sus clases de la semana): la hoja no está dibujada y va a `PENDIENTES-FABLE.md`. No se guarda.
5. (Cambiada el 2026-12-02: «Reservas cerradas» en lugar de «Ya cerró»; tarea 23.) **Estados de una clase:** «N lugares», «Último lugar» (tierra, con punto), «Llena», «Tu lugar · N» y «Ya pasó». El diseño no dibuja «Ya pasó»: va como «Llena» (apagada y sin tocar), con su texto; si el estudio cierra la reserva antes de empezar (`cierraMinutos`), dice «Ya cerró». Las clases que el estudio canceló no salen.
6. **El nombre de la coach.** Si su nombre tiene una o dos palabras, va completo («Gaby», «Mary Tere»); con tres o más, la primera («Valeria», «Andrea»). En el cuadro de la semana, la primera palabra («Mary»). Sale de una sola función y la usan también los avisos (`classLabel`). Es la duda nueva para las dueñas (corrección 5).
7. **El reparto de ejemplo** pasa a una coach por turno, como el estudio real (memoria del horario real), con las coaches que tienen ficha. Sigue siendo de ejemplo.
8. **Turnos:** mañana antes de las 14:00 y tarde después. Si en un turno de un día hay más de una coach, en el cuadro de la semana salen sus caritas juntas, sin nombre.
9. **Sin clases** (aprobado por el usuario el 2026-12-01; corrección 3). Cuenta como «sin clases» quien no tiene un paquete con el que tomar esa clase (regla 1 y 2 del 2a). El aviso al centro sale solo a quien se le acabaron (tuvo paquete y hoy no le queda ninguno con clases), **una vez cada vez que se le acaban**: se anota cuándo salió (`student.noClassesNoticeAt`) y le vuelve a tocar si después recibió un paquete (`student_package.created_at` más nuevo que esa fecha). No hace falta columna nueva. Las siguientes veces, y en los otros casos, llega a Elegir lugar con el botón apagado y una frase: «Ya no te quedan clases.» (se le acabaron), «Todavía no tienes clases.» (nunca tuvo), «Tu paquete vence antes de esta clase.», «Ese día tu paquete está en pausa.» y «Con tu Ilimitado es una clase por día.». Las tres primeras traen «Ver paquetes»; las dos últimas no (comprar no lo arregla). Solo las dos primeras están dibujadas: las otras tres van a `PENDIENTES-FABLE.md`.
10. (Cómo se ve, cambiada el 2026-12-02: lectura 22 y tarea 16.) **Elegir lugar** abre con el reformer sugerido elegido (regla 11 del 2a). Tocar otro libre lo elige. Si alguien le gana el lugar mientras confirma, la pantalla trae el salón de nuevo, elige el sugerido y lo dice con la pieza de aviso («Alguien acaba de tomar ese lugar. Elige otro.») hasta que Fable dibuje «lugar tomado» (tarea 16). Si el que le ganaron era el **último** lugar (`book` lanza `ClassFullError`, no `PlaceTakenError`), la pantalla pasa a «Esta clase está llena.» con «Ver el horario», como la lectura 11. La prueba de navegador de los dos casos va en la tarea 12; la tarea 16 solo cambia cómo se ve.
11. (Dibujada el 2026-12-02: lectura 28 y tarea 22.) **Una clase que ya no se puede reservar** (llena, ya empezó, cancelada, aún no abre, o ya tiene lugar en ella) abierta por su dirección enseña Elegir lugar sin salón, con la razón y «Ver el horario». No está dibujado (`PENDIENTES-FABLE.md`). La llena la cambia el 2e por la lista de espera.
12. **Reserva hecha tiene dirección propia:** `/clase/<id>/hecha`. Se puede recargar, y «Reservar» sigue encendido en la barra y el menú. En celular es una página, con la barra de abajo; en computadora, una ventana sobre el horario. Celular: el boleto con foto y sello de 96FYU…, sin «A mi calendario» ni «Cómo llegar» (spec, sección 1). Computadora: el talón suelto en carbón que se corta mientras caen papelitos (`ELECCIONES-V7.md`).
13. **«¿Te recordamos tu clase?»** sale tras la **primera reserva de su vida** (tiene una sola reserva), una vez por aparato, si el navegador puede mandar avisos y todavía no se le preguntó (permiso «por decidir»). En celular, como hoja sobre Reserva hecha, cuando termina su entrada (1.2 s). En computadora, al dejar la ventana de Reserva hecha, como ventana sobre el horario; después sigue a donde iba. «Sí, avísame» pide el permiso del navegador; guardar el aparato y mandar los avisos es del 2e.
14. **«Pon LÜMA en tu inicio»** (WAqhy… v11, paso 11) sale solo en celular, en iPhone o Android, si la app no está instalada: tras «¿Te recordamos tu clase?» en la primera reserva (o en su lugar, si ese no sale) y desde la tarjeta «Pon LÜMA en tu celular» de Reserva hecha.
15. **El saldo.** Con un paquete: «7 · clases te quedan · de 8 · vence 30 dic». Con varios: la suma y el vencimiento más cercano, sin «de N». Ilimitado: «∞ · Ilimitado · vence 30 dic». Sin paquete vigente: «0 · Tu paquete se terminó» o «0 · Aún sin paquete». El número sube contando al entrar (`@number-flow/react`).
16. **La columna derecha** (computadora, con cuenta): fecha, «Buenos días, Sofía.» (o «Buenas tardes» o «Buenas noches», como el panel), «Tu próxima clase» (o «Aún no tienes clases reservadas. Elige una hora y aparta tu lugar.»), «N clases más esta semana · Ver mis clases» si tiene más, y «Tu camino» con sus metas. Las tarjetas «Comprar paquete» y «Regalar clases» son del 3.
17. **Precios sin cuenta:** no se tocan (llevar a elegir plan es del 3). El botón de «¿Primera vez en LÜMA?» («Registrarme y reservar») lleva a Entrar. «Tu clase muestra cuesta $150» sale del precio de la clase muestra; si el estudio la esconde, esa franja no sale.
18. **Paquetes con cuenta:** la clase muestra solo sale a quien nunca ha reservado ni ha tenido clase muestra.
19. **Títulos.** Celular: el título es el día («Hoy, lunes 30») o la semana («Semana del 30 al 5»), con el mes arriba. Computadora: «Horario», con las fechas arriba («30 nov – 5 dic»). Cambia la prueba `armazon.alumna.ts` del 2b, que esperaba «Horario» en los dos anchos.
20. **Reserva hecha dice «Te mandamos la confirmación a tu correo.»** como el diseño; ese correo lo manda el 2e. Nadie usa la app mientras se construye (memoria «Liberación al 90 %»).
21. **Pruebas de navegador:** las alumnas del 2c entran una vez, en la preparación. Con el código fijo de pruebas (`ALUMNA_CODIGO_FIJO`), el límite de códigos por IP sube a 200: todas las pruebas entran desde la misma IP y las del 2b y el 2c pasan de 20 en una corrida. En producción ese código no existe (el servidor no arranca con él).

## Nombres que deja este paquete

Lo que el 2d, 2e, 2f y el 3 toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `coachShortName()`, `coachFirstName()` | `src/lib/booking/coach-name.ts` | Cómo se nombra a una coach. `classLabel` ya la usa. |
| `loadHorario()`, `dayParts()`, `stateLabel()`, `coachViews()`, tipos `Horario`, `DayView`, `ClassView`, `CoachView` | `src/lib/alumna/horario.ts` | El horario de la semana. **El 2d** lo usa en «cambiar de clase»; **el 2e** cambia lo que pasa al tocar una clase llena. |
| `loadSaldo()`, `saldoResumen()`, `saldoTexto()`, tipo `Saldo` | `src/lib/alumna/saldo.ts` | El saldo. **El 2d** lo usa en Mis clases. |
| `loadClase()`, `creditFor()`, tipos `Clase`, `Seat`, `Credit` | `src/lib/alumna/clase.ts` | Los lugares de una clase y si tiene clase para esa fecha. **El 2d** los usa en «cambiar de lugar». |
| `loadPlans()`, `planFrom()`, `formatMXN()`, `trialPrice()`, `hasTakenClass()` | `src/lib/alumna/precios.ts` | Los precios. **El 3** agrega aquí lo de comprar. |
| `loadEstudio()`, tipo `Estudio` | `src/lib/alumna/estudio.ts` | Lo que dura una clase y cuántas caben (la vitrina). |
| `cityState()` | `src/lib/settings/address.ts` | Ciudad y estado del estudio, para la vitrina. |
| `MESES`, `DIAS`, `DIAS_TITULO`, `DOW`, `MES_CORTO` | `src/lib/alumna/fechas.ts` (`MES_CORTO` es `MONTHS` de `src/lib/booking/time.ts`) | **Los únicos** nombres de meses y días; sin `db`, se pueden importar en el navegador. |
| `ET` | `src/components/alumna/et.ts` | La clase del renglón chico en mayúsculas. |
| `AppColumns` con `railLabel` y `railDesktopOnly` | `src/components/alumna/shell.tsx` (del 2b) | El nombre de la columna derecha y si sale solo en computadora. |
| `takenReformers()` | `src/lib/booking/core.ts` | **La única cuenta de lugares**: reservas en pie y ofertas. La usan reservar (`freeReformers`), el horario y Elegir lugar. **El 3** suma aquí el lugar apartado mientras paga (regla 14 de la spec), y en ningún otro lado. |
| `reservar()`, `loadHecha()`, `loadRail()`, `readPreferences()`, `saveScheduleView()`, `noClassesNoticeDue()`, `markNoClassesNotice()`, `lastPackage()` | `src/lib/alumna/` | Reservar, la reserva hecha, la columna derecha, las preferencias, el aviso de «sin clases» (una vez cada vez que se le acaban) y el último paquete. |
| `ALUMNA_PATH_HEADER` | `src/lib/alumna/host.ts` | El encabezado con la ruta que pidió la alumna; lo pone el proxy y lo lee el layout `(app)` para el `volver` de Entrar. |
| `HorarioConCuenta` | `src/app/alumna/(app)/horario-con-cuenta.tsx` | El horario con cuenta, con hueco para la columna derecha (`rail`) y para lo que va encima (`overlay`). **El 2d** lo usa con el aviso «Elige tu nueva clase». |
| `HorarioView`, `useHorarioParam()` | `src/components/alumna/horario/` | La vista del horario y su estado en la dirección. |
| `CoachAvatar`, `Salon`, `SaldoCard`, `AModal`, `AModalTitle`, `Papelitos`, `Hora` | `src/components/alumna/` | Piezas nuevas de la línea. |
| `InstallSteps`, `useInstallDevice()`, `installDevice()` | `src/components/alumna/reservar/pon-luma.tsx`, `src/lib/alumna/instalar.ts` | Los pasos de instalar. **El 2f** los usa en `/cuenta/instalar`. |
| `pedirPermisoDeAvisos()` | `src/components/alumna/reservar/permiso-avisos.ts` | Lo que hace «Sí, avísame». **El 2e** le agrega guardar el aparato. |
| `ASheetHeader` con `compact` | `src/components/alumna/sheet.tsx` (del 2b) | Título de 24 px en celular, como las hojas del diseño. |
| `Vitrina` con `cabecera` y `abajo` | `src/components/alumna/vitrina.tsx` (del 2b) | Lo que va en la cabecera del horario sin cuenta y lo que va abajo, a todo lo ancho. |
| `loadTuPaquete()`, `tuPaquete()`, `tuPaqueteVista()`, `rangoLargo()`, tipos `TuPaquete`, `TuPaqueteVista`, `PieAccion` | `src/lib/alumna/tu-paquete.ts` (tarea 18) | Tu paquete en el boleto y su pie. **El 2d** agrega la hoja de `/paquetes?quitar=pausa`; **la 15b del 2f** puede leer de aquí el número de Tu cuenta. |
| `ritmo()`, `fichaNombre()` y en `Plan`: `classes`, `subtitle`, `ficha`, `ritmo`, `por`, `detalle`, `incluye`, `perClassCents`, `perClassLabel` | `src/lib/alumna/precios.ts` (tarea 18) | Lo de Paquetes. **El 3** agrega aquí lo de comprar. |
| `loadMovimientos()`, tipos `Movimientos`, `GrupoMov`, `FilaMov`, `IconoMov` | `src/lib/alumna/movimientos.ts` (tarea 19) | «Ver movimientos». **El 3** cambia «Recibiste» por «Compraste» con el precio (`origin` del paquete). |
| `TuPaqueteBoleto`, `Infinito`, `PlanesLista`, `Sello`, `SinPaquetes`, `PaquetesElige`, `BuenoSaber`, `buenoSaber()`, `VerMovimientos` | `src/components/alumna/paquetes/` (tareas 17 y 20) | Las piezas de Paquetes. |
| `Credit` con `frase` y `accion`; `horasTexto()`; `Clase` con `notaLineas`, `razon` y `abreEl`; tipo `Razon` | `src/lib/alumna/clase.ts` (tareas 16, 21 y 22) | `closed`, `text` y `paquetes` no cambian (los usa **el 2e-espera**). **El 2e-espera** cambia la razón `llena` por la lista de espera. |
| `SalonAviso`; `Salon` con `recien`, `sacude` y `aviso` | `src/components/alumna/reservar/salon.tsx` (tarea 16) | Lugar tomado. **El 2d** puede usar `aviso` en «cambiar de lugar». |
| `noPuedeTexto()`, `NoPuedeIcono`, `NoPuedeLead`, `NoPuedeBoton`; `ClaseNoEstaRail`, `ClaseNoEstaHoja` | `src/components/alumna/reservar/no-puede.tsx`, `clase-no-esta.tsx` (tarea 22) | La clase que ya no se puede reservar. |
| `ASheetHeader` con `center` e `icon` | `src/components/alumna/sheet.tsx` (del 2b; tarea 22) | La cabecera al centro, con su ícono. |
| `semanas()`, tipos `Semana`, `SemanaCol`; `Horario` con `hasta` y `abreDias`; `rangeLabel` y `weekTitle` en `fechas.ts` | `src/components/alumna/horario/semanas.ts`, `src/lib/alumna/horario.ts` (tarea 24) | La semana por páginas (`?semana=`). |
| `turnoPasado()` | `src/components/alumna/horario/day-list.tsx` (tarea 23) | Si ya pasó todo un turno. |
| `vencioTexto()`; `LastPackage` con `expiresOn` | `src/lib/alumna/sin-clases.ts` (tarea 26) | «Tu paquete venció» en computadora. |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/booking/coach-name.ts` | El nombre corto de una coach. |
| `src/lib/booking/core.ts` | `classLabel` usa el nombre corto; `takenReformers`, la única cuenta de lugares, y `freeReformers` sale de ella. |
| `src/proxy.ts`, `src/lib/alumna/host.ts` (del 2b) | El proxy pasa la ruta que pidió la alumna en `ALUMNA_PATH_HEADER`. |
| `src/db/schema/booking.ts` (del 2b) | Solo el comentario de `noClassesNoticeAt` (sin migración). |
| `src/lib/booking/seed-data.ts` | Reparto de ejemplo, una coach por turno. |
| `src/lib/alumna/horario.ts` | El horario de la semana para las pantallas. |
| `src/lib/alumna/saldo.ts` | El saldo. |
| `src/lib/alumna/clase.ts` | Los lugares de una clase y si tiene clase para esa fecha. |
| `src/lib/alumna/precios.ts` | Los precios. |
| `src/lib/alumna/estudio.ts` | Lo que dura una clase y cuántas caben (deuda del 2b). |
| `src/lib/alumna/reservar.ts`, `hecha.ts`, `rail.ts`, `preferencias.ts`, `sin-clases.ts`, `instalar.ts` | Reservar, la reserva hecha, la columna derecha, Día o Semana y el aviso, el último paquete y en qué aparato se instala. |
| `src/lib/alumna/code-limit.ts`, `src/lib/alumna-auth.ts` (del 2b) | El límite por IP más alto con el código fijo de pruebas. |
| `src/app/alumna/_acciones/horario.ts` | Acciones de servidor: reservar, Día o Semana, el aviso de sin clases. |
| `src/app/alumna/(app)/page.tsx`, `layout.tsx`, `cuenta/page.tsx` (del 2b) | El horario, el saldo en el menú y el pase de Tu cuenta. |
| `src/app/alumna/(app)/horario-con-cuenta.tsx`, `vitrina-horario.tsx`, `rail-inicio.tsx` | El horario con y sin cuenta, y la columna derecha. |
| `src/app/alumna/(app)/clase/[id]/page.tsx`, `clase/[id]/hecha/page.tsx` | Elegir lugar y la reserva hecha. |
| `src/app/alumna/(app)/paquetes/page.tsx` | Paquetes (tarea 17) y «Ver movimientos» encima (tarea 20). |
| `src/lib/alumna/tu-paquete.ts`, `movimientos.ts` | Tu paquete y sus movimientos (tareas 18 y 19). |
| `src/components/alumna/paquetes/` | `boleto.tsx`, `planes-lista.tsx`, `elige.tsx`, `bueno-saber.tsx`, `movimientos.tsx` (tareas 17 y 20). |
| `src/components/alumna/reservar/no-puede.tsx`, `clase-no-esta.tsx` | La clase que ya no se puede reservar (tarea 22). |
| `src/components/alumna/horario/semanas.ts` | La semana por páginas (tarea 24). |
| `src/app/alumna/entrar/page.tsx` (del 2b) | Detrás de Entrar, el horario sin cuenta completo. |
| `src/app/alumna/alumna.css` (del 2b) | Efectos nuevos: sello, brillo, talón, papelitos, palomitas, crecer. |
| `src/components/alumna/coach-avatar.tsx`, `hora.tsx`, `saldo-card.tsx`, `modal.tsx`, `papelitos.tsx` | Piezas nuevas. |
| `src/components/alumna/sheet.tsx`, `vitrina.tsx`, `shell.tsx` (del 2b) | `compact` en el título de la hoja; `cabecera`, `abajo`, `minutos` y `cupo` en la vitrina; `railLabel` y `railDesktopOnly` en `AppColumns`. |
| `src/components/alumna/horario/` | `params.ts`, `day-strip.tsx`, `view-toggle.tsx`, `coach-filter.tsx`, `day-list.tsx`, `week-grid.tsx`, `horario-view.tsx`, `precios.tsx`. |
| `src/components/alumna/reservar/` | `cama.tsx`, `salon.tsx`, `lugar-panel.tsx`, `lugar-sheet.tsx`, `sin-clases.tsx`, `hecha.tsx`, `te-recordamos.tsx`, `pon-luma.tsx`, `permiso-avisos.ts`, `visto.ts`. |
| `scripts/fotos-alumna.ts` (del 2b), `public/reservas/fundadoras.webp` | La foto del boleto. |
| `scripts/e2e-prepare.ts`, `playwright.config.ts` (del 2b) | El horario, los paquetes y las alumnas de las pruebas del 2c. |
| `tests/alumna-*.test.ts`, `tests/booking-coach-name.test.ts`, `tests/booking-taken.test.ts`, `tests/booking-seed.test.ts` | Pruebas de lógica. |
| `tests/e2e/paquetes.alumna.ts` | Paquetes y «Ver movimientos» (tareas 17 y 20). |
| `tests/alumna-tu-paquete.test.ts`, `alumna-precios.test.ts`, `alumna-movimientos.test.ts`, `alumna-semanas.test.ts` | Pruebas de lógica de las tareas 17 a 24. |
| `tests/e2e/reservar.alumna.setup.ts`, `tests/e2e/horario.alumna.ts`, `reservar.alumna.ts`, `sin-clases.alumna.ts`, `capturas-2c.alumna.ts`, `alumna-helpers.ts` | Pruebas de navegador. |

---

### Task 1: Cómo se nombra a una coach

Pendiente que dejó el 2a: `classLabel` usa el nombre de la ficha («Valeria de Santiago Ruiz») y el diseño dice «Valeria». Se decide aquí (lectura 6) y se cambia en un solo lugar.

**Files:**
- Create: `src/lib/booking/coach-name.ts`
- Modify: `src/lib/booking/core.ts` (`classLabel`)
- Test: `tests/booking-coach-name.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/booking-coach-name.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { teamMember } from '@/db/schema';
import { coachFirstName, coachShortName } from '@/lib/booking/coach-name';
import { classLabel } from '@/lib/booking/core';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';

describe('cómo se nombra a una coach en la app', () => {
  it.each([
    ['Mary Tere', 'Mary Tere'],
    ['Gaby', 'Gaby'],
    ['Valeria de Santiago Ruiz', 'Valeria'],
    ['Andrea Silva Tappan', 'Andrea'],
    ['  Vero  ', 'Vero'],
  ])('%s → %s', (name, short) => {
    expect(coachShortName(name)).toBe(short);
  });

  it('en el cuadro de la semana cabe una palabra', () => {
    expect(coachFirstName('Mary Tere')).toBe('Mary');
    expect(coachFirstName('Valeria de Santiago Ruiz')).toBe('Valeria');
    expect(coachFirstName('Gaby')).toBe('Gaby');
  });

  it('los avisos usan el nombre corto', async () => {
    const db = await createTestDb();
    const [coach] = await db.insert(teamMember).values({ name: 'Valeria de Santiago Ruiz', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
    const label = await classLabel(db, { localDate: '2026-11-30', startsAt: at('2026-11-30', '18:00'), coachId: coach.id });
    expect(label).toEqual({ when: 'Lun 30 nov · 6:00 PM', time: '6:00 PM', coach: 'Valeria' });
  });
});
```

Run: `P test tests/booking-coach-name.test.ts`
Expected: FAIL con «Cannot find module '@/lib/booking/coach-name'».

- [ ] **Step 2: El nombre corto.** Crear `src/lib/booking/coach-name.ts`:

```ts
/*
 * Cómo se nombra a una coach en la app de la alumna y en sus avisos (plan del 2c, lectura 6).
 * La ficha del equipo guarda el nombre completo; la app usa el de todos los días.
 */

const words = (name: string) => name.trim().split(/\s+/).filter(Boolean);

/**
 * Con una o dos palabras, completo («Gaby», «Mary Tere»); con tres o más, la primera
 * («Valeria de Santiago Ruiz» → «Valeria»). Si el estudio quiere otro, se pide en la sección 11 de la spec.
 */
export function coachShortName(name: string): string {
  const w = words(name);
  return w.length >= 3 ? w[0] : w.join(' ');
}

/** Donde cabe una palabra (el cuadro de la semana): «Mary». */
export function coachFirstName(name: string): string {
  return words(name)[0] ?? '';
}
```

- [ ] **Step 3: Los avisos.** En `src/lib/booking/core.ts`, agregar el import:

```ts
import { coachShortName } from './coach-name';
```

y en `classLabel`, cambiar `coach: coach?.name ?? 'tu coach'` por:

```ts
coach: coach ? coachShortName(coach.name) : 'tu coach'
```

- [ ] **Step 4: Correr las pruebas.**

Run: `P test tests/booking-coach-name.test.ts tests/booking-book.test.ts tests/booking-clock.test.ts tests/booking-class-cancel.test.ts`
Expected: PASS. (Las del 2a usan «Gaby», que no cambia.)

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/coach-name.ts src/lib/booking/core.ts tests/booking-coach-name.test.ts
git commit -m "Reservas: la app y los avisos llaman a cada coach por su nombre corto"
```

---

### Task 2: El reparto de ejemplo, una coach por turno

El estudio real tiene una sola coach por turno (memoria del horario real). El ejemplo del 2b cambia de coach cada hora, y el cuadro de la semana enseña una coach por turno y día. Las horas no cambian. Solo se carga en una base sin horario (`seedBooking`), así que no toca una base que ya lo tenga.

**Files:**
- Modify: `src/lib/booking/seed-data.ts`
- Test: `tests/booking-seed.test.ts`

- [ ] **Step 1: La prueba.** En `tests/booking-seed.test.ts`, dentro del primer `describe`, agregar:

```ts
  it('cada turno lo da una sola coach, como en el estudio', () => {
    for (let day = 0; day < 6; day++) {
      for (const turno of [['08:00', '09:00', '10:00'], ['18:00', '19:00', '20:00']]) {
        const names = new Set(turno.map((time) => SEED_SCHEDULE[time][day]).filter(Boolean));
        expect(names.size, `día ${day}, desde las ${turno[0]}`).toBeLessThanOrEqual(1);
      }
    }
  });
```

Run: `P test tests/booking-seed.test.ts`
Expected: FAIL: el lunes en la mañana hay tres coaches.

- [ ] **Step 2: El reparto.** En `src/lib/booking/seed-data.ts`, reemplazar el comentario y la constante `SEED_SCHEDULE` completos por:

```ts
/**
 * El horario semanal: por cada hora, la coach de lunes a sábado (6 lugares, como están en su ficha del equipo).
 * null = esa hora no hay clase. Las horas son las reales (spec 2A, sección 3): el viernes no hay de 8 PM y el
 * sábado no hay tarde. Cada turno lo da una sola coach, como en el estudio. DE EJEMPLO: quién da cada turno
 * falta confirmarlo con el estudio (spec 2A, sección 11).
 */
const MANANA = ['Mary Tere', 'Gaby', 'Valeria de Santiago Ruiz', 'Vero', 'Mary Tere', 'Gaby'];
const TARDE = ['Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Mary Tere', 'Andrea Silva Tappan', 'Gaby', null];

export const SEED_SCHEDULE: Record<string, (string | null)[]> = {
  '08:00': MANANA,
  '09:00': MANANA,
  '10:00': MANANA,
  '18:00': TARDE,
  '19:00': TARDE,
  '20:00': [...TARDE.slice(0, 4), null, null],
};
```

Run: `P test tests/booking-seed.test.ts`
Expected: PASS (sigue habiendo 32 horas y todas son de coaches del equipo).

- [ ] **Step 3: Revisar y commit.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

```bash
git add src/lib/booking/seed-data.ts tests/booking-seed.test.ts
git commit -m "Reservas: en el reparto de ejemplo, una coach por turno"
```

---

### Task 3: El horario de la semana, en el servidor

Lo que pintan el horario con cuenta, el horario sin cuenta y Elegir lugar: los días, sus clases con su estado y las coaches con su foto. Solo lee.

Antes, **una sola cuenta de lugares** en el módulo de reglas: hoy `freeReformers` (2a) cuenta a su manera, y el horario y Elegir lugar harían la suya. Con una sola función, lo que el horario enseña libre es lo que reservar acepta, y el 3 agrega el lugar apartado mientras paga (regla 14 de la spec) en un solo lugar.

Reglas (spec, sección 5; lecturas 1, 5 y 8):

- Los días van de hoy a hoy + `abreDias` (lectura 1); un día sin clases no sale; una clase cancelada no sale.
- Lugares libres de una clase: los reformers **en uso** que no están en `takenReformers` (reservas en pie y ofertas que siguen en pie). Una reserva o una oferta sobre un reformer que el estudio sacó de uso no resta un lugar.
- Estado: «Ya pasó» si ya empezó; «Tu lugar · N» si es suya; «Ya cerró» si la reserva se cerró antes de empezar; «Llena»; «Último lugar» con uno libre; «N lugares».

**Files:**
- Modify: `src/lib/booking/core.ts` (`takenReformers` nueva; `freeReformers` sale de ella)
- Create: `src/lib/alumna/horario.ts`
- Test: `tests/booking-taken.test.ts`, `tests/alumna-horario.test.ts`

- [ ] **Step 0: La cuenta de lugares, la prueba.** Crear `tests/booking-taken.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { reformer, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { freeReformers, takenReformers } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

describe('la cuenta de lugares', () => {
  it('reservas en pie y ofertas; con `now`, una oferta vencida ya no aparta', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const now = at('2026-11-30', '07:12');
    const cls = await makeClass(db, studio, '2026-11-30', '10:00');
    const otra = await makeClass(db, studio, '2026-11-30', '18:00');
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: studio.reformers[0].id }, now);
    const ana = await makeStudent(db, 'Ana');
    await db.insert(waitlistEntry).values({ id: randomUUID(), classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[4].id, offeredAt: now, offerExpiresAt: new Date(now.getTime() - 60_000) });

    const sinHora = await takenReformers(db, [cls, otra]);
    expect([...sinHora.get(cls)!].sort()).toEqual([studio.reformers[0].id, studio.reformers[4].id].sort());
    expect(sinHora.get(otra)!.size).toBe(0);
    expect([...(await takenReformers(db, [cls], { now })).get(cls)!]).toEqual([studio.reformers[0].id]);
    // reservar vence antes las ofertas de la clase (`expireDueOffers`); sin vencerla, la oferta sigue apartando.
    expect((await freeReformers(db, cls)).map((r) => r.number)).toEqual([2, 3, 4]);
    expect(await takenReformers(db, [])).toEqual(new Map());
  });

  it('un reformer fuera de uso no es lugar', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, '2026-11-30', '10:00');
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 2));
    expect((await freeReformers(db, cls)).map((r) => r.number)).toEqual([1, 3, 4, 5]);
  });
});
```

Run: `P test tests/booking-taken.test.ts`
Expected: FAIL: `takenReformers` no existe.

En `src/lib/booking/core.ts`, agregar `gt` al import de `drizzle-orm` y cambiar `freeReformers` completa por:

```ts
/**
 * Los reformers ocupados de cada clase: los de sus reservas en pie y los apartados por una oferta.
 * Es la única cuenta de lugares del sistema: la usan reservar (`freeReformers`), el horario y Elegir lugar (2c).
 * Con `now`, una oferta vencida ya no aparta (para lo que solo lee y no puede vencerla); sin `now`, cuenta toda oferta
 * en pie (las operaciones vencen antes las suyas con `expireDueOffers`). El 3 suma aquí el lugar apartado mientras
 * paga (regla 14 de la spec).
 */
export async function takenReformers(db: DbOrTx, classIds: string[], opts: { now?: Date } = {}): Promise<Map<string, Set<string>>> {
  const out = new Map(classIds.map((id) => [id, new Set<string>()]));
  if (classIds.length === 0) return out;
  const booked = await db
    .select({ classId: booking.classId, reformerId: booking.reformerId })
    .from(booking)
    .where(and(inArray(booking.classId, classIds), inArray(booking.status, HOLDING)));
  const held = await db
    .select({ classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
    .from(waitlistEntry)
    .where(and(inArray(waitlistEntry.classId, classIds), eq(waitlistEntry.status, 'ofrecida'), opts.now ? gt(waitlistEntry.offerExpiresAt, opts.now) : undefined));
  for (const r of [...booked, ...held]) if (r.reformerId) out.get(r.classId)?.add(r.reformerId);
  return out;
}

/** Los reformers en uso que nadie tiene en esa clase: ni reservados ni apartados por una oferta. En orden. */
export async function freeReformers(db: DbOrTx, classId: string): Promise<{ id: string; number: number }[]> {
  const all = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(reformer.number);
  const taken = (await takenReformers(db, [classId])).get(classId)!;
  return all.filter((r) => !taken.has(r.id));
}
```

Run: `P test tests/booking-taken.test.ts tests/booking-book.test.ts tests/booking-cancel.test.ts tests/booking-waitlist.test.ts tests/booking-offers.test.ts`
Expected: PASS. (Si alguno de esos archivos tiene otro nombre, correr `P test tests/booking-` completo: `freeReformers` la usan reservar, cambiar de reformer, la lista de espera y las ofertas.)

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-horario.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, waitlistEntry } from '@/db/schema';
import { classState, dayParts, loadHorario, rangeLabel, stateLabel, weekTitle } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const storage = { url: (key: string) => `/fotos/${key}` };

describe('los nombres de los días', () => {
  it('hoy y los demás', () => {
    expect(dayParts('2026-11-30', '2026-11-30')).toEqual({
      date: '2026-11-30',
      tag: 'HOY',
      day: 30,
      title: 'Hoy, lunes 30',
      short: 'Hoy 30',
      eyebrow: 'Hoy · lunes 30',
      long: 'Lunes 30 de noviembre',
      month: 'Noviembre 2026',
    });
    expect(dayParts('2026-12-02', '2026-11-30')).toMatchObject({ tag: 'MIÉ', title: 'Miércoles 2', short: 'Mié 2', eyebrow: 'Miércoles 2', long: 'Miércoles 2 de diciembre', month: 'Diciembre 2026' });
    expect(dayParts('2026-12-05', '2026-11-30')).toMatchObject({ tag: 'SÁB', short: 'Sáb 5' });
  });

  it('las fechas de la semana', () => {
    expect(rangeLabel('2026-11-30', '2026-12-05')).toBe('30 nov – 5 dic');
    expect(rangeLabel('2026-12-07', '2026-12-12')).toBe('7 – 12 dic');
    expect(weekTitle('2026-11-30', '2026-12-05')).toEqual({ eyebrow: 'Noviembre y diciembre', title: 'Semana del 30 al 5' });
    expect(weekTitle('2026-12-07', '2026-12-12')).toEqual({ eyebrow: 'Diciembre', title: 'Semana del 7 al 12' });
  });
});

describe('el estado de una clase', () => {
  const now = at('2026-11-30', '07:12');
  const rules = DEFAULT_BOOKING_RULES;
  const c = (time: string, free: number, mine: number | null = null) => ({ startsAt: at('2026-11-30', time), free, mine });

  it.each([
    [c('06:00', 5), 'paso'],
    [c('06:00', 5, 3), 'paso'],
    [c('10:00', 4, 3), 'mia'],
    [c('10:00', 0), 'llena'],
    [c('10:00', 1), 'ultimo'],
    [c('10:00', 3), 'libre'],
  ] as const)('%j es %s', (clase, state) => {
    expect(classState(clase, now, rules)).toBe(state);
  });

  it('si el estudio cierra la reserva antes de empezar, ya cerró', () => {
    expect(classState(c('07:30', 3), now, { ...rules, cierraMinutos: 30 })).toBe('cerrada');
  });

  it.each([
    [{ state: 'libre', free: 3, myReformer: null }, '3 lugares'],
    [{ state: 'ultimo', free: 1, myReformer: null }, 'Último lugar'],
    [{ state: 'llena', free: 0, myReformer: null }, 'Llena'],
    [{ state: 'mia', free: 4, myReformer: 3 }, 'Tu lugar · 3'],
    [{ state: 'paso', free: 5, myReformer: null }, 'Ya pasó'],
    [{ state: 'cerrada', free: 3, myReformer: null }, 'Ya cerró'],
  ] as const)('%j dice «%s»', (clase, text) => {
    expect(stateLabel(clase)).toBe(text);
  });
});

describe('el horario de la semana', () => {
  const NOW = at('2026-11-30', '07:12');
  let db: Db;
  let studio: Studio;
  let sofia: string;
  const ids: Record<string, string> = {};

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    for (const [key, date, time] of [
      ['6', '2026-11-30', '06:00'],
      ['8', '2026-11-30', '08:00'],
      ['9', '2026-11-30', '09:00'],
      ['10', '2026-11-30', '10:00'],
      ['18', '2026-11-30', '18:00'],
      ['manana', '2026-12-01', '08:00'],
      ['cancelada', '2026-12-02', '08:00'],
      ['domingo', '2026-12-06', '09:00'],
      // Hoy + 7 ya se puede reservar (regla 3 del 2a), así que sale; hoy + 8 todavía no.
      ['lunes7', '2026-12-07', '08:00'],
      ['fuera', '2026-12-08', '08:00'],
    ]) {
      ids[key] = await makeClass(db, studio, date, time);
    }
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, ids.cancelada));
    // A las 9:00 quedan 4 reservas: un lugar.
    for (let i = 0; i < 4; i++) {
      const id = await makeStudent(db, `Alumna ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: ids['9'] }, NOW);
    }
    await book(db, alumna(sofia), { studentId: sofia, classId: ids['10'] }, NOW);
    await fillClass(db, ids.manana, NOW);
    // Una oferta en pie aparta su reformer; una vencida no.
    const otra = await makeStudent(db, 'Mariana');
    const offer = (classId: string, reformerId: string, minutes: number) => ({
      id: randomUUID(),
      classId,
      studentId: otra,
      status: 'ofrecida',
      reformerId,
      offeredAt: NOW,
      offerExpiresAt: new Date(NOW.getTime() + minutes * 60_000),
    });
    await db.insert(waitlistEntry).values([offer(ids['18'], studio.reformers[4].id, 20), offer(ids['8'], studio.reformers[4].id, -5)]);
  });

  it('de hoy a hoy + 7 (lo que ya se puede reservar), sin días vacíos ni clases canceladas', async () => {
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.today).toBe('2026-11-30');
    expect(h.days.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-06', '2026-12-07']);
    expect(h.range).toBe('30 nov – 7 dic');
    expect(h.week).toEqual({ eyebrow: 'Noviembre y diciembre', title: 'Semana del 30 al 7' });
    expect(h.days[0]).toMatchObject({ tag: 'HOY', title: 'Hoy, lunes 30', mine: true });
    expect(h.days[1]).toMatchObject({ tag: 'MAR', mine: false });
  });

  it('cada clase con sus lugares y su estado', async () => {
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.days[0].classes.map((c) => [c.time, c.turno, c.free, c.state, c.myReformer])).toEqual([
      ['06:00', 'manana', 5, 'paso', null],
      ['08:00', 'manana', 5, 'libre', null],
      ['09:00', 'manana', 1, 'ultimo', null],
      ['10:00', 'manana', 4, 'mia', 3],
      ['18:00', 'tarde', 4, 'libre', null],
    ]);
    expect(h.days[0].classes.map((c) => c.label)).toEqual(['Ya pasó', '5 lugares', 'Último lugar', 'Tu lugar · 3', '4 lugares']);
    expect(h.days[1].classes[0]).toMatchObject({ free: 0, state: 'llena', label: 'Llena' });
  });

  it('un reformer fuera de uso no es lugar, aunque una oferta lo aparte', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, studio.reformers[4].id));
    const h = await loadHorario(db, sofia, NOW, { storage });
    // A las 18:00 la oferta aparta el 5, que ya no está en uso: quedan libres los otros 4.
    expect(h.days[0].classes.find((c) => c.time === '18:00')!.free).toBe(4);
    expect(h.days[0].classes.find((c) => c.time === '08:00')!.free).toBe(4);
  });

  it('las coaches, con su nombre corto y su foto si la tienen', async () => {
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.coaches).toEqual([{ id: studio.coachId, name: 'Gaby', short: 'Gaby', first: 'Gaby', photo: null }]);
    expect(h.days[0].classes[0].coachId).toBe(studio.coachId);
  });

  it('sin cuenta, ninguna clase es suya', async () => {
    const h = await loadHorario(db, null, NOW, { storage });
    expect(h.days[0].classes[3]).toMatchObject({ time: '10:00', state: 'libre', free: 4, myReformer: null });
    expect(h.days[0].mine).toBe(false);
  });

  it('sin clases, sin días', async () => {
    const vacia = await createTestDb();
    const h = await loadHorario(vacia, null, NOW, { storage });
    expect(h.days).toEqual([]);
    expect(h.range).toBe('');
  });
});
```

Run: `P test tests/alumna-horario.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/horario'».

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/horario.ts`:

```ts
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, teamMember } from '@/db/schema';
import { coachFirstName, coachShortName } from '@/lib/booking/coach-name';
import { HOLDING, takenReformers } from '@/lib/booking/core';
import { bookingWindow } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';
import { photoViews } from '@/lib/photos/service';
import { getPhotoStorage, type PhotoStorage } from '@/lib/photos/storage';

/*
 * El horario de la semana, como lo pintan las pantallas de la alumna (spec 2A, sección 5, «Horario y reservar»).
 * Solo lee: lo que decide (¿puede reservar?, ¿qué paquete?) es del módulo de reglas (src/lib/booking/).
 * Todo lo que sale de aquí se puede mandar al navegador (sin fechas de JavaScript), con sus textos ya puestos:
 * las piezas del navegador solo importan de aquí los tipos (`import type`), porque este archivo lee la base.
 */

export type CoachView = { id: string; name: string; short: string; first: string; photo: string | null };
export type ClassState = 'libre' | 'ultimo' | 'llena' | 'mia' | 'cerrada' | 'paso';
export type ClassView = {
  id: string;
  date: string;
  /** Hora de Cancún: "08:00". */
  time: string;
  coachId: string;
  turno: 'manana' | 'tarde';
  free: number;
  state: ClassState;
  /** Su reformer, si la clase es suya. */
  myReformer: number | null;
  /** Lo que dice en el horario por día: «3 lugares», «Último lugar», «Tu lugar · 3». */
  label: string;
};
export type DayParts = {
  date: string;
  /** «HOY», «MAR». */
  tag: string;
  day: number;
  /** «Hoy, lunes 30», «Martes 1». */
  title: string;
  /** «Hoy 30», «Mar 1». */
  short: string;
  /** «Hoy · lunes 30», «Martes 1». */
  eyebrow: string;
  /** «Lunes 30 de noviembre». */
  long: string;
  /** «Noviembre 2026». */
  month: string;
};
export type DayView = DayParts & { classes: ClassView[]; /** Tiene una clase suya ese día. */ mine: boolean };
export type Horario = {
  today: string;
  days: DayView[];
  coaches: CoachView[];
  /** «30 nov – 5 dic» (computadora). */
  range: string;
  /** «Noviembre y diciembre» y «Semana del 30 al 5» (celular, por semana). */
  week: { eyebrow: string; title: string };
};

const DOW = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
const DOW_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

/** Cómo se nombra un día en cada lugar de las pantallas. `today` es el día de Cancún de hoy. */
export function dayParts(date: string, today: string): DayParts {
  const w = weekdayOf(date);
  const [y, m, d] = parts(date);
  const hoy = date === today;
  return {
    date,
    tag: hoy ? 'HOY' : DOW[w],
    day: d,
    title: hoy ? `Hoy, ${DOW_LARGO[w]} ${d}` : `${cap(DOW_LARGO[w])} ${d}`,
    short: hoy ? `Hoy ${d}` : `${cap(DOW[w].toLowerCase())} ${d}`,
    eyebrow: hoy ? `Hoy · ${DOW_LARGO[w]} ${d}` : `${cap(DOW_LARGO[w])} ${d}`,
    long: `${cap(DOW_LARGO[w])} ${d} de ${MESES[m - 1]}`,
    month: `${cap(MESES[m - 1])} ${y}`,
  };
}

/** «30 nov – 5 dic»; en el mismo mes, «7 – 12 dic». */
export function rangeLabel(first: string, last: string): string {
  const [, m1, d1] = parts(first);
  const [, m2, d2] = parts(last);
  return m1 === m2 ? `${d1} – ${d2} ${MES_CORTO[m2 - 1]}` : `${d1} ${MES_CORTO[m1 - 1]} – ${d2} ${MES_CORTO[m2 - 1]}`;
}

/** Arriba del cuadro de la semana en celular: «Noviembre y diciembre» y «Semana del 30 al 5». */
export function weekTitle(first: string, last: string): { eyebrow: string; title: string } {
  const [, m1, d1] = parts(first);
  const [, m2, d2] = parts(last);
  return { eyebrow: m1 === m2 ? cap(MESES[m1 - 1]) : `${cap(MESES[m1 - 1])} y ${MESES[m2 - 1]}`, title: `Semana del ${d1} al ${d2}` };
}

/** El estado de una clase en el horario (lectura 5). */
export function classState(c: { startsAt: Date; free: number; mine: number | null }, now: Date, rules: Pick<BookingRules, 'abreDias' | 'cierraMinutos'>): ClassState {
  if (now.getTime() >= c.startsAt.getTime()) return 'paso';
  if (c.mine !== null) return 'mia';
  if (bookingWindow(c.startsAt, now, rules) === 'cerrada') return 'cerrada';
  if (c.free <= 0) return 'llena';
  return c.free === 1 ? 'ultimo' : 'libre';
}

/** Lo que dice una clase en el horario por día: «3 lugares», «Último lugar», «Tu lugar · 3». */
export function stateLabel(c: Pick<ClassView, 'state' | 'free' | 'myReformer'>): string {
  switch (c.state) {
    case 'mia':
      return `Tu lugar · ${c.myReformer}`;
    case 'ultimo':
      return 'Último lugar';
    case 'llena':
      return 'Llena';
    case 'paso':
      return 'Ya pasó';
    case 'cerrada':
      return 'Ya cerró';
    default:
      return `${c.free} lugares`;
  }
}

/** Las coaches, con su nombre corto y la foto de su ficha (la chica). En el orden en que se piden. */
export async function coachViews(db: DbOrTx, ids: string[], storage: Pick<PhotoStorage, 'url'> = getPhotoStorage()): Promise<CoachView[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await db.select({ id: teamMember.id, name: teamMember.name, photoId: teamMember.photoId }).from(teamMember).where(inArray(teamMember.id, unique));
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  const byId = new Map(
    rows.map((r) => [r.id, { id: r.id, name: r.name, short: coachShortName(r.name), first: coachFirstName(r.name), photo: (r.photoId ? photos.get(r.photoId)?.small : null) ?? null }]),
  );
  return unique.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
}

const turnoOf = (time: string): ClassView['turno'] => (Number(time.slice(0, 2)) < 14 ? 'manana' : 'tarde');

/**
 * El horario de hoy a hoy + abreDias: todo lo que ya se puede reservar (lectura 1; la misma cuenta que `bookingWindow`).
 * Con `studentId`, sus clases salen como suyas.
 */
export async function loadHorario(db: DbOrTx, studentId: string | null, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'>; rules?: BookingRules } = {}): Promise<Horario> {
  const rules = opts.rules ?? (await getBookingRules(db));
  const today = studioDate(now);
  const last = addDays(today, rules.abreDias);
  const rows = await db
    .select({ id: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), gte(classSession.localDate, today), lte(classSession.localDate, last)))
    .orderBy(asc(classSession.startsAt));
  if (rows.length === 0) return { today, days: [], coaches: [], range: '', week: { eyebrow: '', title: '' } };

  const ids = rows.map((r) => r.id);
  const inUse = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  // La única cuenta de lugares. Con `now`, una oferta vencida no aparta su reformer aunque el reloj aún no la haya
  // marcado (spec, sección 2, «El reloj»).
  const taken = await takenReformers(db, ids, { now });
  const mine = studentId
    ? await db
        .select({ classId: booking.classId, number: reformer.number })
        .from(booking)
        .innerJoin(reformer, eq(reformer.id, booking.reformerId))
        .where(and(eq(booking.studentId, studentId), inArray(booking.classId, ids), inArray(booking.status, HOLDING)))
    : [];

  const myReformer = new Map(mine.map((m) => [m.classId, m.number]));

  const days: DayView[] = [];
  for (const r of rows) {
    const busy = taken.get(r.id)!;
    const free = inUse.filter((x) => !busy.has(x.id)).length;
    const own = myReformer.get(r.id) ?? null;
    const time = studioTime(r.startsAt);
    const state = classState({ startsAt: r.startsAt, free, mine: own }, now, rules);
    const view: ClassView = { id: r.id, date: r.localDate, time, coachId: r.coachId, turno: turnoOf(time), free, state, myReformer: own, label: stateLabel({ state, free, myReformer: own }) };
    let day = days.at(-1);
    if (!day || day.date !== r.localDate) {
      day = { ...dayParts(r.localDate, today), classes: [], mine: false };
      days.push(day);
    }
    day.classes.push(view);
    if (view.state === 'mia') day.mine = true;
  }

  const first = days[0].date;
  const end = days.at(-1)!.date;
  return { today, days, coaches: await coachViews(db, rows.map((r) => r.coachId), opts.storage), range: rangeLabel(first, end), week: weekTitle(first, end) };
}
```

Si `getPhotoStorage` o `PhotoStorage` tienen otro nombre en `src/lib/photos/storage.ts`, usar los que haya (la interfaz con `url(key)`).

- [ ] **Step 3: Correrla y verla pasar.**

Run: `P test tests/booking-taken.test.ts tests/alumna-horario.test.ts` y `P test tests/booking-` (las del 2a que pasan por `freeReformers`)
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/booking/core.ts src/lib/alumna/horario.ts tests/booking-taken.test.ts tests/alumna-horario.test.ts
git commit -m "Reservas: una sola cuenta de lugares, y el horario de la semana para las pantallas con el estado de cada clase"
```

---

### Task 4: Tu saldo y la columna derecha

El saldo va en la tarjeta blanca del menú de computadora (`pass`) y en el pase de Tu cuenta (lectura 15). La columna derecha del horario en computadora trae tu próxima clase, cuántas más tienes esa semana y Tu camino (lectura 16).

**Files:**
- Create: `src/lib/alumna/saldo.ts`
- Create: `src/lib/alumna/rail.ts`
- Test: `tests/alumna-saldo.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-saldo.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { booking } from '@/db/schema';
import { caminoTexto, loadRail } from '@/lib/alumna/rail';
import { loadSaldo, saldoResumen, saldoTexto } from '@/lib/alumna/saldo';
import { book } from '@/lib/booking/book';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-30', balance: 7, pauses: [], ...o });
const HOY = '2026-11-30';

describe('el saldo', () => {
  it('sin paquetes, nunca ha tenido', () => {
    expect(saldoResumen([], HOY)).toEqual({ kind: 'nunca' });
  });

  it('con un paquete: lo que queda, de cuántas y cuándo vence', () => {
    expect(saldoResumen([pkg({})], HOY)).toEqual({ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' });
  });

  it('con varios: la suma y el vencimiento más cercano, sin «de N»', () => {
    expect(saldoResumen([pkg({}), pkg({ id: 'p2', classes: 12, balance: 2, expiresOn: '2026-12-10' })], HOY)).toEqual({ kind: 'clases', quedan: 9, de: null, vence: '2026-12-10' });
  });

  it('el Ilimitado vigente manda', () => {
    expect(saldoResumen([pkg({}), pkg({ id: 'p2', classes: null, balance: 0, expiresOn: '2026-12-20' })], HOY)).toEqual({ kind: 'ilimitado', vence: '2026-12-20' });
  });

  it('vencido o sin clases, se terminó', () => {
    expect(saldoResumen([pkg({ expiresOn: '2026-11-20' })], HOY)).toEqual({ kind: 'terminado' });
    expect(saldoResumen([pkg({ balance: 0 })], HOY)).toEqual({ kind: 'terminado' });
  });

  it.each([
    [{ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' }, { big: 7, title: 'clases te quedan', sub: 'de 8 · vence 30 dic' }],
    [{ kind: 'clases', quedan: 1, de: null, vence: '2026-12-10' }, { big: 1, title: 'clase te queda', sub: 'vence 10 dic' }],
    [{ kind: 'ilimitado', vence: '2026-12-20' }, { big: '∞', title: 'Ilimitado', sub: 'vence 20 dic' }],
    [{ kind: 'terminado' }, { big: 0, title: 'clases te quedan', sub: 'Tu paquete se terminó' }],
    [{ kind: 'nunca' }, { big: 0, title: 'clases te quedan', sub: 'Aún sin paquete' }],
  ] as const)('%j se dice %j', (saldo, texto) => {
    expect(saldoTexto(saldo)).toEqual(texto);
  });

  it('se lee de la base', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const sofia = await makeStudent(db);
    const now = at('2026-11-30', '07:12');
    expect(await loadSaldo(db, sofia, now)).toEqual({ kind: 'nunca' });
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    expect(await loadSaldo(db, sofia, now)).toEqual({ kind: 'clases', quedan: 12, de: 12, vence: '2026-12-30' });
  });
});

describe('la columna derecha', () => {
  it('Tu camino dice cuánto falta para la siguiente meta', () => {
    const metas = [1, 10, 25, 50, 75, 100];
    expect(caminoTexto(0, metas)).toBe('Te falta 1 para llegar a tu primera meta.');
    expect(caminoTexto(1, metas)).toBe('Te faltan 9 para llegar a tu siguiente meta.');
    expect(caminoTexto(24, metas)).toBe('Te falta 1 para llegar a tu siguiente meta.');
    expect(caminoTexto(100, metas)).toBe('Llegaste a tu meta de 100 clases.');
  });

  it('tu próxima clase, cuántas más esta semana y cuántas has tomado', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const sofia = await makeStudent(db);
    const now = at('2026-11-30', '07:12');
    expect(await loadRail(db, sofia, now, { storage: { url: (k) => k } })).toMatchObject({ proxima: null, mas: 0, tomadas: 0, metas: [1, 10, 25, 50, 75, 100] });

    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    const reservar = async (date: string, time: string) => book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, date, time) }, now);
    const hoy = await reservar('2026-11-30', '10:00');
    await reservar('2026-12-02', '09:00');
    await reservar('2026-12-05', '08:00');
    // Hoy + 7: ya se puede reservar (regla 3 del 2a), pero no es de esta semana.
    await reservar('2026-12-07', '08:00');
    const antes = await reservar('2026-11-30', '08:00');
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, antes.bookingId));

    const rail = await loadRail(db, sofia, now, { storage: { url: (k) => k } });
    expect(rail.proxima).toMatchObject({ time: '10:00', reformer: hoy.reformerNumber, day: { title: 'Hoy, lunes 30' }, coach: { short: 'Gaby' } });
    // El lunes 7 ya no es de esta semana (hoy a 6 días).
    expect(rail.mas).toBe(2);
    expect(rail.tomadas).toBe(1);
  });
});
```

Run: `P test tests/alumna-saldo.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/rail'».

- [ ] **Step 2: El saldo.** Crear `src/lib/alumna/saldo.ts`:

```ts
import type { DbOrTx } from '@/db';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { dayMonth, studioDate } from '@/lib/booking/time';

/** Lo que le queda (lectura 15). `vence` es un día de Cancún: "2026-12-30". */
export type Saldo =
  | { kind: 'nunca' }
  | { kind: 'terminado' }
  | { kind: 'clases'; quedan: number; /** Clases del paquete, si es uno solo. */ de: number | null; vence: string }
  | { kind: 'ilimitado'; vence: string };

/** El saldo de hoy, a partir de sus paquetes con su saldo ya sumado. */
export function saldoResumen(pkgs: PackageView[], today: string): Saldo {
  if (pkgs.length === 0) return { kind: 'nunca' };
  const vigentes = pkgs.filter((p) => p.expiresOn >= today);
  const ilimitado = vigentes.filter((p) => p.classes === null).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
  if (ilimitado) return { kind: 'ilimitado', vence: ilimitado.expiresOn };
  const con = vigentes.filter((p) => p.balance > 0).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
  if (con.length === 0) return { kind: 'terminado' };
  return { kind: 'clases', quedan: con.reduce((sum, p) => sum + p.balance, 0), de: con.length === 1 ? con[0].classes : null, vence: con[0].expiresOn };
}

export type SaldoTexto = { big: number | '∞'; title: string; sub: string };

/** Cómo se dice en la tarjeta: el número grande, «clases te quedan» y «de 8 · vence 30 dic» (`saldoLadoPc` del diseño). */
export function saldoTexto(s: Saldo): SaldoTexto {
  switch (s.kind) {
    case 'clases':
      return { big: s.quedan, title: s.quedan === 1 ? 'clase te queda' : 'clases te quedan', sub: `${s.de ? `de ${s.de} · ` : ''}vence ${dayMonth(s.vence)}` };
    case 'ilimitado':
      return { big: '∞', title: 'Ilimitado', sub: `vence ${dayMonth(s.vence)}` };
    case 'terminado':
      return { big: 0, title: 'clases te quedan', sub: 'Tu paquete se terminó' };
    default:
      return { big: 0, title: 'clases te quedan', sub: 'Aún sin paquete' };
  }
}

export async function loadSaldo(db: DbOrTx, studentId: string, now: Date): Promise<Saldo> {
  return saldoResumen(await loadPackages(db, studentId), studioDate(now));
}
```

- [ ] **Step 3: La columna derecha.** Crear `src/lib/alumna/rail.ts`:

```ts
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import type { PhotoStorage } from '@/lib/photos/storage';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';

export type Proxima = { classId: string; day: DayParts; time: string; coach: CoachView; reformer: number };
export type Rail = { proxima: Proxima | null; /** Las demás que tiene esta semana (hoy a 6 días). */ mas: number; tomadas: number; metas: number[] };

/** Abajo de las metas: cuánto le falta para la siguiente. */
export function caminoTexto(tomadas: number, metas: number[]): string {
  const i = metas.findIndex((m) => m > tomadas);
  if (i < 0) return `Llegaste a tu meta de ${metas.at(-1)} clases.`;
  const falta = metas[i] - tomadas;
  return `${falta === 1 ? 'Te falta 1' : `Te faltan ${falta}`} para llegar a tu ${i === 0 ? 'primera' : 'siguiente'} meta.`;
}

/** Lo de la columna derecha del horario en computadora (`railPc` del diseño). */
export async function loadRail(db: DbOrTx, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Rail> {
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const proximas = await db
    .select({ classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId, number: reformer.number })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt));
  const [{ tomadas }] = await db
    .select({ tomadas: sql<number>`count(*)::int` })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')));
  const first = proximas[0];
  const semana = proximas.filter((p) => p.localDate <= addDays(today, 6)).length;
  if (!first) return { proxima: null, mas: 0, tomadas, metas: rules.metas };
  const [coach] = await coachViews(db, [first.coachId], opts.storage);
  return {
    proxima: { classId: first.classId, day: dayParts(first.localDate, today), time: studioTime(first.startsAt), coach, reformer: first.number },
    mas: Math.max(0, semana - (first.localDate <= addDays(today, 6) ? 1 : 0)),
    tomadas,
    metas: rules.metas,
  };
}
```

- [ ] **Step 4: Correrla y verla pasar.**

Run: `P test tests/alumna-saldo.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/saldo.ts src/lib/alumna/rail.ts tests/alumna-saldo.test.ts
git commit -m "Alumnas: el saldo y la columna derecha del horario (tu próxima clase y Tu camino)"
```

---

### Task 5: Los lugares de una clase y si tiene clase para esa fecha

Lo que pinta Elegir lugar: el salón con cada reformer libre u ocupado, el sugerido (regla 11), por qué ya no se puede reservar (lectura 11) y, si no tiene clase para esa fecha, la frase que le toca (lectura 9).

**Files:**
- Create: `src/lib/alumna/clase.ts`
- Test: `tests/alumna-clase.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-clase.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { waitlistEntry } from '@/db/schema';
import { creditFor, loadClase } from '@/lib/alumna/clase';
import { book } from '@/lib/booking/book';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], ...o });
const rules = { ilimitadoPorDia: 1 };
const HOY = '2026-11-30';

describe('si tiene clase para esa fecha', () => {
  it('con clases: qué usa', () => {
    expect(creditFor([pkg({})], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa 1 de tus 3 clases' });
    expect(creditFor([pkg({ balance: 1 })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa tu última clase' });
    expect(creditFor([pkg({ classes: null, balance: 0 })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
  });

  it.each([
    ['nunca ha tenido', [], {}, 'nunca', 'Todavía no tienes clases.', true],
    ['se le acabaron', [pkg({ balance: 0 })], {}, 'terminado', 'Ya no te quedan clases.', true],
    ['su paquete venció', [pkg({ expiresOn: '2026-11-20' })], {}, 'terminado', 'Ya no te quedan clases.', true],
    ['vence antes de la clase', [pkg({ expiresOn: '2026-12-01' })], {}, 'vence_antes', 'Tu paquete vence antes de esta clase.', true],
    ['ese día está en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], {}, 'pausa', 'Ese día tu paquete está en pausa.', false],
    ['su Ilimitado ya tiene clase ese día', [pkg({ classes: null, balance: 0 })], { p1: 1 }, 'ilimitado_dia', 'Con tu Ilimitado es una clase por día.', false],
  ] as const)('%s', (_, pkgs, used, reason, text, paquetes) => {
    expect(creditFor([...pkgs], '2026-12-02', used, rules, HOY)).toEqual({ kind: 'sin', reason, text, paquetes });
  });
});

describe('los lugares de una clase', () => {
  const NOW = at('2026-11-30', '07:12');
  const storage = { url: (k: string) => k };
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let cls: string;
  const reformerId = (n: number) => studio.reformers[n - 1].id;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    cls = await makeClass(db, studio, '2026-11-30', '10:00');
  });

  const otra = async (n: number) => {
    const id = await makeStudent(db, `Otra ${n}`);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await book(db, alumna(id), { studentId: id, classId: cls, reformerId: reformerId(n) }, NOW);
  };

  it('todo libre: el sugerido es el del centro y puede reservar', async () => {
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c).toMatchObject({
      id: cls,
      date: '2026-11-30',
      time: '10:00',
      duration: 50,
      day: { short: 'Hoy 30', eyebrow: 'Hoy · lunes 30' },
      coach: { short: 'Gaby' },
      closed: null,
      mine: null,
      credit: { kind: 'ok', line: 'Usa 1 de tus 12 clases' },
      nota: 'Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.',
    });
    expect(c!.seats.map((s) => [s.number, s.free])).toEqual([
      [1, true],
      [2, true],
      [3, true],
      [4, true],
      [5, true],
    ]);
    expect(c!.suggestedId).toBe(reformerId(3));
  });

  it('un reformer tomado no está libre, y el sugerido es el libre más cercano al centro', async () => {
    await otra(3);
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c!.seats.find((s) => s.number === 3)!.free).toBe(false);
    expect(c!.suggestedId).toBe(reformerId(2));
  });

  it('una oferta en pie aparta su reformer; una vencida no', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    const offer = (reformer: number, minutes: number) => ({ id: randomUUID(), classId: cls, studentId: mariana, status: 'ofrecida', reformerId: reformerId(reformer), offeredAt: NOW, offerExpiresAt: new Date(NOW.getTime() + minutes * 60_000) });
    await db.insert(waitlistEntry).values([offer(5, 20)]);
    await db.insert(waitlistEntry).values([{ ...offer(1, -5), studentId: await makeStudent(db, 'Ana') }]);
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c!.seats.map((s) => s.free)).toEqual([true, true, true, true, false]);
  });

  it('si ya tiene lugar, lo dice', async () => {
    await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(4) }, NOW);
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c).toMatchObject({ closed: 'Ya tienes lugar en esta clase.', mine: 4 });
  });

  it('llena, ya empezada o cancelada, no se puede', async () => {
    await fillClass(db, cls, NOW);
    expect((await loadClase(db, cls, sofia, NOW, { storage }))!.closed).toBe('Esta clase está llena.');
    expect((await loadClase(db, cls, sofia, at('2026-11-30', '10:05'), { storage }))!.closed).toBe('Esta clase ya empezó.');
  });

  it('una clase que no existe no es nada', async () => {
    expect(await loadClase(db, 'x', sofia, NOW, { storage })).toBeNull();
    expect(await loadClase(db, randomUUID(), sofia, NOW, { storage })).toBeNull();
  });

  it('sin paquete, lo dice', async () => {
    const nora = await makeStudent(db, 'Nora');
    expect((await loadClase(db, cls, nora, NOW, { storage }))!.credit).toEqual({ kind: 'sin', reason: 'nunca', text: 'Todavía no tienes clases.', paquetes: true });
  });
});
```

Run: `P test tests/alumna-clase.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/clase'».

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/clase.ts`:

```ts
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { assertBookable } from '@/lib/booking/book';
import { HOLDING, loadPackages, reformerUse, takenReformers, usedThatDay } from '@/lib/booking/core';
import { coversDate, pickPackage, suggestReformer, type PackageView } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';

export type Seat = { id: string; number: number; free: boolean };
export type NoCreditReason = 'nunca' | 'terminado' | 'vence_antes' | 'pausa' | 'ilimitado_dia';
export type Credit =
  /** Puede reservar. `line` va abajo del botón: «Usa 1 de tus 8 clases». */
  | { kind: 'ok'; line: string }
  /** No tiene clase para esa fecha (lectura 9). `paquetes`: si trae «Ver paquetes». */
  | { kind: 'sin'; reason: NoCreditReason; text: string; paquetes: boolean };

/** Lo que pinta Elegir lugar. */
export type Clase = {
  id: string;
  date: string;
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  /** Por qué ya no se puede reservar (lectura 11), o null. */
  closed: string | null;
  /** Su reformer, si ya tiene lugar. */
  mine: number | null;
  seats: Seat[];
  suggestedId: string | null;
  credit: Credit;
  /** «Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.» (de las reglas). */
  nota: string;
};

const NO_CREDIT: Record<NoCreditReason, string> = {
  nunca: 'Todavía no tienes clases.',
  terminado: 'Ya no te quedan clases.',
  vence_antes: 'Tu paquete vence antes de esta clase.',
  pausa: 'Ese día tu paquete está en pausa.',
  ilimitado_dia: 'Con tu Ilimitado es una clase por día.',
};

const inPause = (p: Pick<PackageView, 'pauses'>, date: string) => p.pauses.some((x) => x.from <= date && date <= x.to);

/**
 * ¿Tiene clase para esa fecha? Con qué paquete (reglas 1 y 2 del 2a), o por qué no.
 * `used` es `usedThatDay` de esa fecha; `today`, el día de Cancún de hoy.
 */
export function creditFor(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): Credit {
  const pkg = pickPackage(pkgs, date, used, rules);
  if (pkg) return { kind: 'ok', line: pkg.classes === null ? 'Va con tu Ilimitado' : pkg.balance === 1 ? 'Usa tu última clase' : `Usa 1 de tus ${pkg.balance} clases` };
  const live = pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0));
  let reason: NoCreditReason;
  if (pkgs.length === 0) reason = 'nunca';
  else if (live.some((p) => p.classes === null && coversDate(p, date))) reason = 'ilimitado_dia';
  else if (live.some((p) => p.startsOn <= date && date <= p.expiresOn && inPause(p, date))) reason = 'pausa';
  else if (live.some((p) => p.expiresOn < date)) reason = 'vence_antes';
  else reason = 'terminado';
  return { kind: 'sin', reason, text: NO_CREDIT[reason], paquetes: reason !== 'pausa' && reason !== 'ilimitado_dia' };
}

/** Elegir lugar de una clase, para esa alumna. null si la clase no existe. */
export async function loadClase(db: DbOrTx, classId: string, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Clase | null> {
  if (!isUuid(classId)) return null;
  const [cls] = await db.select().from(classSession).where(eq(classSession.id, classId));
  if (!cls) return null;
  const rules = await getBookingRules(db);
  const today = studioDate(now);

  const all = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  // La misma cuenta que el horario y que reservar (tarea 3).
  const taken = (await takenReformers(db, [cls.id], { now })).get(cls.id)!;
  const seats = all.map((r) => ({ id: r.id, number: r.number, free: !taken.has(r.id) }));
  const free = seats.filter((s) => s.free);
  const suggested = free.length > 0 ? suggestReformer(free.map((s) => s.number), await reformerUse(db, studentId), all.map((r) => r.number)) : null;

  const [mine] = await db
    .select({ number: reformer.number })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.classId, cls.id), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));

  let closed: string | null = null;
  try {
    assertBookable(cls, now, rules);
  } catch (err) {
    if (!(err instanceof UserFacingError)) throw err;
    closed = err.message;
  }
  if (!closed && mine) closed = 'Ya tienes lugar en esta clase.';
  // El 2e cambia esto por «Esta clase está llena» con la lista de espera.
  if (!closed && free.length === 0) closed = 'Esta clase está llena.';

  const [coach] = await coachViews(db, [cls.coachId], opts.storage);
  return {
    id: cls.id,
    date: cls.localDate,
    time: studioTime(cls.startsAt),
    duration: cls.durationMinutes,
    day: dayParts(cls.localDate, today),
    coach,
    closed,
    mine: mine?.number ?? null,
    seats,
    suggestedId: seats.find((s) => s.number === suggested)?.id ?? null,
    credit: creditFor(await loadPackages(db, studentId), cls.localDate, await usedThatDay(db, studentId, cls.localDate), rules, today),
    nota: `Llega ${rules.llegaMinutosAntes} minutos antes. Cancela sin costo hasta ${rules.cancelarHoras} horas antes.`,
  };
}
```

- [ ] **Step 3: Correrla y verla pasar.**

Run: `P test tests/alumna-clase.test.ts`
Expected: PASS.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/alumna/clase.ts tests/alumna-clase.test.ts
git commit -m "Alumnas: los lugares de una clase, el reformer sugerido y si tiene clase para esa fecha"
```

---

### Task 6: Los precios

Los precios del horario sin cuenta (tarjetas de la web) y de la pestaña Paquetes (tarea 18). Salen de `package_type`: el estudio los cambia desde su panel (2B).

**Files:**
- Create: `src/lib/alumna/precios.ts`
- Test: `tests/alumna-precios.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-precios.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { packageType } from '@/db/schema';
import { formatMXN, hasTakenClass, loadPlans, planFrom, trialPrice } from '@/lib/alumna/precios';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const tipo = { id: 't', key: '8', name: '8 clases', subtitle: '', priceCents: 145000, classes: 8, validityDays: 30, isTrial: false, recommended: false };

describe('los precios', () => {
  it('en pesos, sin centavos', () => {
    expect(formatMXN(145000)).toBe('$1,450');
    expect(formatMXN(15000)).toBe('$150');
    expect(formatMXN(340000)).toBe('$3,400');
  });

  it('un paquete de varias clases dice cuánto sale cada una', () => {
    expect(planFrom(tipo)).toEqual({ id: 't', key: '8', name: '8 clases', price: '$1,450', mi: '$181 por clase', lines: ['8 clases de Reformer', 'Vigencia 30 días'], recommended: false, trial: false });
    expect(planFrom({ ...tipo, name: '16 clases', priceCents: 265000, classes: 16, validityDays: 45 }).mi).toBe('$166 por clase');
  });

  it('una sola clase y el Ilimitado, con su texto', () => {
    expect(planFrom({ ...tipo, key: 'muestra', name: 'Clase muestra', subtitle: 'Tu primera clase, una sola vez', priceCents: 15000, classes: 1, isTrial: true })).toMatchObject({
      mi: 'Tu primera clase, una sola vez',
      lines: ['1 clase de Reformer', 'Tu primera clase, una sola vez'],
      trial: true,
    });
    expect(planFrom({ ...tipo, key: 'ilimitado', name: 'Ilimitado', subtitle: 'Una clase por día', priceCents: 340000, classes: null })).toMatchObject({ mi: 'Una clase por día', lines: ['Clases ilimitadas', 'Vigencia 30 días'] });
  });

  it('salen los que se enseñan, en su orden, y la clase muestra solo si se pide', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    expect((await loadPlans(db, { trial: true })).map((p) => p.name)).toEqual(['Clase muestra', '12 clases', '3 clases', 'Ilimitado']);
    expect((await loadPlans(db, { trial: false })).map((p) => p.name)).toEqual(['12 clases', '3 clases', 'Ilimitado']);
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    expect((await loadPlans(db, { trial: false })).map((p) => p.name)).toEqual(['12 clases', 'Ilimitado']);
    expect(await trialPrice(db)).toBe('$150');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, 'muestra'));
    expect(await trialPrice(db)).toBeNull();
  });

  it('ya tomó clase quien reservó o tuvo clase muestra', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const now = at('2026-11-30', '07:12');
    const sofia = await makeStudent(db);
    expect(await hasTakenClass(db, sofia)).toBe(false);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    expect(await hasTakenClass(db, sofia)).toBe(false);
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-11-30', '10:00') }, now);
    expect(await hasTakenClass(db, sofia)).toBe(true);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, now);
    expect(await hasTakenClass(db, ana)).toBe(true);
  });
});
```

Run: `P test tests/alumna-precios.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/precios'».

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/precios.ts`:

```ts
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, packageType, studentPackage } from '@/db/schema';

/** Una tarjeta de precio (`tiraW` y `tarjeta` del diseño). */
export type Plan = {
  id: string;
  key: string;
  name: string;
  /** «$1,450». */
  price: string;
  /** Abajo del precio: «$181 por clase» o su texto («Tu primera clase, una sola vez»). */
  mi: string;
  /** Las dos palomitas: «8 clases de Reformer», «Vigencia 30 días». */
  lines: [string, string];
  recommended: boolean;
  trial: boolean;
};

type PlanType = Pick<typeof packageType.$inferSelect, 'id' | 'key' | 'name' | 'subtitle' | 'priceCents' | 'classes' | 'validityDays' | 'isTrial' | 'recommended'>;

/** «$1,450»: pesos sin centavos, como la web. */
export const formatMXN = (cents: number) => `$${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(Math.round(cents / 100))}`;

export function planFrom(t: PlanType): Plan {
  const vigencia = `Vigencia ${t.validityDays} días`;
  const base = { id: t.id, key: t.key, name: t.name, price: formatMXN(t.priceCents), recommended: t.recommended, trial: t.isTrial };
  if (t.classes === null) return { ...base, mi: t.subtitle || 'Clases ilimitadas', lines: ['Clases ilimitadas', vigencia] };
  if (t.classes === 1) return { ...base, mi: t.subtitle || vigencia, lines: ['1 clase de Reformer', t.subtitle || vigencia] };
  return { ...base, mi: `${formatMXN(t.priceCents / t.classes)} por clase`, lines: [`${t.classes} clases de Reformer`, vigencia] };
}

/** Los paquetes que el estudio enseña, en su orden. Sin `trial`, sin la clase muestra. */
export async function loadPlans(db: DbOrTx, opts: { trial: boolean }): Promise<Plan[]> {
  const rows = await db.select().from(packageType).where(eq(packageType.visible, true)).orderBy(asc(packageType.sortOrder));
  return rows.filter((t) => opts.trial || !t.isTrial).map(planFrom);
}

/** El precio de la clase muestra («¿Primera vez en LÜMA?»), o null si el estudio no la enseña. */
export async function trialPrice(db: DbOrTx): Promise<string | null> {
  const [t] = await db
    .select({ priceCents: packageType.priceCents })
    .from(packageType)
    .where(and(eq(packageType.isTrial, true), eq(packageType.visible, true)))
    .orderBy(asc(packageType.sortOrder))
    .limit(1);
  return t ? formatMXN(t.priceCents) : null;
}

/** ¿Ya tomó clase? Si reservó alguna vez (aunque la cancelara tarde) o tuvo clase muestra (lectura 18). */
export async function hasTakenClass(db: DbOrTx, studentId: string): Promise<boolean> {
  const [b] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, ['reservada', 'tomada', 'falta', 'cancelada_tarde'])))
    .limit(1);
  if (b) return true;
  const [t] = await db
    .select({ id: studentPackage.id })
    .from(studentPackage)
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true)))
    .limit(1);
  return !!t;
}
```

- [ ] **Step 3: Correrla y verla pasar.**

Run: `P test tests/alumna-precios.test.ts`
Expected: PASS. Si `formatMXN` da «$1 450» o «$1.450» (otra versión de ICU), cambiar el formato a `new Intl.NumberFormat('en-US', …)`: la web escribe «$1,450».

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 4: Commit.**

```bash
git add src/lib/alumna/precios.ts tests/alumna-precios.test.ts
git commit -m "Alumnas: los precios de los paquetes, con su precio por clase"
```

---

### Task 7: Reservar, la reserva hecha, Día o Semana y el aviso de «sin clases»

Las acciones de la alumna y lo que leen la reserva hecha y el aviso de «sin clases». Las reglas son las del 2a (`book`); aquí solo se envuelven.

**Files:**
- Create: `src/lib/alumna/reservar.ts`
- Create: `src/lib/alumna/hecha.ts`
- Create: `src/lib/alumna/preferencias.ts`
- Create: `src/lib/alumna/sin-clases.ts`
- Create: `src/app/alumna/_acciones/horario.ts`
- Modify: `src/db/schema/booking.ts` (del 2b; solo el comentario de `noClassesNoticeAt`)
- Test: `tests/alumna-reservar.test.ts`

- [ ] **Step 1: Prueba que falla.** Crear `tests/alumna-reservar.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { studentPackage } from '@/db/schema';
import { loadHecha, quedanDe } from '@/lib/alumna/hecha';
import { markNoClassesNotice, noClassesNoticeDue, readPreferences, saveScheduleView } from '@/lib/alumna/preferencias';
import { reservar } from '@/lib/alumna/reservar';
import { lastPackage, noClassesLead, palomitas } from '@/lib/alumna/sin-clases';
import { book } from '@/lib/booking/book';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-30', '07:12');
const storage = { url: (k: string) => k };
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
const reformerId = (n: number) => studio.reformers[n - 1].id;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-30', '10:00');
});

describe('reservar desde la app', () => {
  it('aparta el reformer que eligió', async () => {
    expect(await reservar(db, sofia, { classId: cls, reformerId: reformerId(4) }, NOW)).toEqual({ kind: 'hecha', classId: cls, reformerNumber: 4 });
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si alguien le ganó el lugar, regresa el salón de nuevo con otro sugerido', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: reformerId(3) }, NOW);
    const r = await reservar(db, sofia, { classId: cls, reformerId: reformerId(3) }, NOW);
    expect(r.kind).toBe('tomado');
    if (r.kind !== 'tomado') return;
    expect(r.seats.find((s) => s.number === 3)!.free).toBe(false);
    expect(r.suggestedId).toBe(reformerId(2));
    expect(r.llena).toBe(false);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('si otra le ganó el último lugar, la clase queda llena', async () => {
    // `book` no dice «lugar tomado» sino «llena» (`ClassFullError`) cuando ya no queda ninguno libre.
    for (let n = 1; n <= 5; n++) {
      const id = await makeStudent(db, `Otra ${n}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: cls, reformerId: reformerId(n) }, NOW);
    }
    const r = await reservar(db, sofia, { classId: cls, reformerId: reformerId(5) }, NOW);
    expect(r).toMatchObject({ kind: 'tomado', suggestedId: null, llena: true });
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('lo demás sale como error para la alumna', async () => {
    await expect(reservar(db, sofia, { nada: 1 }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    const nora = await makeStudent(db, 'Nora');
    await expect(reservar(db, nora, { classId: cls }, NOW)).rejects.toThrow('No te quedan clases para este día.');
  });
});

describe('la reserva hecha', () => {
  it('su clase, su reformer, lo que le queda y si fue la primera', async () => {
    await reservar(db, sofia, { classId: cls, reformerId: reformerId(3) }, NOW);
    const h = await loadHecha(db, cls, sofia, NOW, { storage });
    expect(h).toMatchObject({
      classId: cls,
      date: '2026-11-30',
      time: '10:00',
      duration: 50,
      day: { long: 'Lunes 30 de noviembre' },
      coach: { short: 'Gaby' },
      reformer: 3,
      quedan: { label: 'Te quedan', value: '11 clases' },
      frase: 'Te mandamos la confirmación a tu correo. Te quedan 11 clases.',
      first: true,
      notas: ['Llega 10 minutos antes.', 'Trae calcetas antiderrapantes y agua.', 'Cancela sin costo hasta 6 horas antes.'],
      ejemplo: 'Tu clase es hoy a las 10:00 AM con Gaby. Reformer 3.',
      recordatorioHoras: 3,
    });
    const otra = await makeClass(db, studio, '2026-12-01', '08:00');
    await reservar(db, sofia, { classId: otra }, NOW);
    expect(await loadHecha(db, otra, sofia, NOW, { storage })).toMatchObject({ first: false, ejemplo: 'Tu clase es mañana a las 8:00 AM con Gaby. Reformer 3.' });
  });

  it('sin una reserva suya en pie, no hay reserva hecha', async () => {
    expect(await loadHecha(db, cls, sofia, NOW, { storage })).toBeNull();
    expect(await loadHecha(db, 'x', sofia, NOW, { storage })).toBeNull();
  });

  it.each([
    [{ kind: 'clases', quedan: 1, de: 8, vence: '2026-12-30' }, { label: 'Te quedan', value: '1 clase', frase: 'Te queda 1 clase.' }],
    [{ kind: 'ilimitado', vence: '2026-12-30' }, { label: 'Paquete', value: 'Ilimitado', frase: '' }],
    [{ kind: 'terminado' }, { label: 'Te quedan', value: '0 clases', frase: 'Era tu última clase.' }],
  ] as const)('lo que le queda: %j', (saldo, quedan) => {
    expect(quedanDe(saldo)).toEqual(quedan);
  });
});

describe('Día o Semana, y el aviso de «sin clases»', () => {
  it('Día o Semana se guarda; otra cosa no', async () => {
    expect(await readPreferences(db, sofia)).toEqual({ scheduleView: null, noClassesNoticeAt: null });
    await saveScheduleView(db, sofia, 'semana');
    expect((await readPreferences(db, sofia)).scheduleView).toBe('semana');
    await expect(saveScheduleView(db, sofia, 'mes')).rejects.toBeInstanceOf(UserFacingError);
  });

  it('el aviso sale una vez cada vez que se le acaban las clases', async () => {
    // Los paquetes guardan la hora real en que se dieron (`created_at`): aquí se fija, para no depender del reloj.
    await db.update(studentPackage).set({ createdAt: at('2026-11-01', '09:00') }).where(eq(studentPackage.studentId, sofia));
    expect(await noClassesNoticeDue(db, sofia)).toBe(true);
    expect(await markNoClassesNotice(db, sofia, NOW)).toBe(true);
    expect(await noClassesNoticeDue(db, sofia)).toBe(false);
    // Dos pestañas a la vez: solo una lo anota.
    expect(await markNoClassesNotice(db, sofia, at('2026-12-01', '09:00'))).toBe(false);
    expect((await readPreferences(db, sofia)).noClassesNoticeAt?.toISOString()).toBe(NOW.toISOString());
    // Recibe otro paquete después del aviso: cuando se le acabe, le vuelve a salir.
    const otro = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, NOW);
    await db.update(studentPackage).set({ createdAt: at('2026-12-02', '09:00') }).where(eq(studentPackage.id, otro));
    expect(await noClassesNoticeDue(db, sofia)).toBe(true);
    expect(await markNoClassesNotice(db, sofia, at('2026-12-20', '09:00'))).toBe(true);
    expect(await noClassesNoticeDue(db, sofia)).toBe(false);
  });

  it('su último paquete, para el aviso', async () => {
    const lucia = await makeStudent(db, 'Lucía');
    expect(await lastPackage(db, lucia, NOW)).toBeNull();
    await grantPackage(db, SISTEMA, { studentId: lucia, typeKey: '3', startsOn: '2026-10-01' }, NOW);
    expect(await lastPackage(db, lucia, NOW)).toEqual({ name: '3 clases', classes: 3, used: 0, expired: true });
  });

  it.each([
    [null, 'Todavía no tienes clases. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: '8 clases', classes: 8, used: 8, expired: false }, 'Tu paquete de 8 clases se terminó. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: '8 clases', classes: 8, used: 5, expired: true }, 'Tu paquete de 8 clases venció. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: 'Clase suelta', classes: 1, used: 1, expired: false }, 'Ya tomaste tu clase. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: 'Ilimitado', classes: null, used: 0, expired: true }, 'Tu Ilimitado se terminó. Cuando quieras compras más y apartas tu lugar.'],
  ] as const)('el texto del aviso para %j', (last, text) => {
    expect(noClassesLead(last)).toBe(text);
  });

  it('las palomitas, solo con un paquete de 2 a 16 clases', () => {
    expect(palomitas({ name: '8 clases', classes: 8, used: 8, expired: false })).toEqual({ total: 8, tomadas: 8 });
    expect(palomitas({ name: 'Ilimitado', classes: null, used: 0, expired: true })).toBeNull();
    expect(palomitas({ name: 'Clase suelta', classes: 1, used: 1, expired: false })).toBeNull();
    expect(palomitas(null)).toBeNull();
  });
});
```

Run: `P test tests/alumna-reservar.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/hecha'».

- [ ] **Step 2: Reservar.** Crear `src/lib/alumna/reservar.ts`:

```ts
import { z } from 'zod';
import type { Db } from '@/db';
import { book } from '@/lib/booking/book';
import { ClassFullError, PlaceTakenError } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';
import { loadClase, type Seat } from './clase';

const reservarSchema = z.object({ classId: z.string({ error: 'Elige una clase.' }).min(1), reformerId: z.string().min(1).optional() });

export type ReservarResult =
  | { kind: 'hecha'; classId: string; reformerNumber: number }
  /**
   * Alguien le ganó el lugar mientras confirmaba: el salón de nuevo, con otro sugerido (lectura 10).
   * `llena`: era el último; la pantalla pasa a «Esta clase está llena.».
   */
  | { kind: 'tomado'; seats: Seat[]; suggestedId: string | null; llena: boolean };

/** Reservar desde la app, siempre por la alumna de la sesión. Las reglas son las del 2a (`book`). */
export async function reservar(db: Db, studentId: string, raw: unknown, now: Date): Promise<ReservarResult> {
  const input = parseInput(reservarSchema, raw);
  try {
    const r = await book(db, { kind: 'alumna', id: studentId }, { studentId, classId: input.classId, reformerId: input.reformerId }, now);
    return { kind: 'hecha', classId: input.classId, reformerNumber: r.reformerNumber };
  } catch (err) {
    // Con el reformer que eligió ocupado, `book` lanza PlaceTakenError; si ya no queda ninguno libre, ClassFullError.
    if (!(err instanceof PlaceTakenError) && !(err instanceof ClassFullError)) throw err;
    const clase = await loadClase(db, input.classId, studentId, now);
    const seats = clase?.seats ?? [];
    return { kind: 'tomado', seats, suggestedId: clase?.suggestedId ?? null, llena: !seats.some((s) => s.free) };
  }
}
```

Si la versión de zod del repo no acepta `{ error: … }` en `z.string`, usar `z.string().min(1, 'Elige una clase.')`.

- [ ] **Step 3: Preferencias y el aviso.** Crear `src/lib/alumna/preferencias.ts`:

```ts
import { and, eq, isNull, lt, max, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student, studentPackage } from '@/db/schema';
import { parseInput } from '@/lib/validation';

export type ScheduleView = 'dia' | 'semana';
const scheduleViewSchema = z.enum(['dia', 'semana'], { error: 'Elige día o semana.' });

/** Lo que la app recuerda de ella: Día o Semana, y si ya le salió el aviso de «sin clases». */
export async function readPreferences(db: DbOrTx, studentId: string): Promise<{ scheduleView: ScheduleView | null; noClassesNoticeAt: Date | null }> {
  const [row] = await db.select({ scheduleView: student.scheduleView, noClassesNoticeAt: student.noClassesNoticeAt }).from(student).where(eq(student.id, studentId));
  return { scheduleView: row?.scheduleView ?? null, noClassesNoticeAt: row?.noClassesNoticeAt ?? null };
}

export async function saveScheduleView(db: DbOrTx, studentId: string, raw: unknown): Promise<void> {
  const view = parseInput(scheduleViewSchema, raw);
  await db.update(student).set({ scheduleView: view, updatedAt: new Date() }).where(eq(student.id, studentId));
}

/*
 * El aviso de «sin clases» sale una vez cada vez que se le acaban (lectura 9, decidido por el usuario el 2026-12-01):
 * le toca si nunca le ha salido, o si le salió antes de su último paquete (lo recibió después y también se le acabó).
 * Sin columna nueva: se compara `student.no_classes_notice_at` con el `created_at` más nuevo de sus paquetes.
 */

/** La hora en que recibió su último paquete, como expresión de SQL (para comparar dentro de la misma consulta). */
const lastPackageAt = (studentId: string) =>
  sql<Date | null>`(select ${max(studentPackage.createdAt)} from ${studentPackage} where ${studentPackage.studentId} = ${studentId})`;

/** ¿Le toca el aviso de «sin clases»? Solo dice si ya le salió en esta vuelta; si tiene clases lo decide `creditFor`. */
export async function noClassesNoticeDue(db: DbOrTx, studentId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: student.id })
    .from(student)
    .where(and(eq(student.id, studentId), or(isNull(student.noClassesNoticeAt), lt(student.noClassesNoticeAt, lastPackageAt(studentId)))));
  return !!row;
}

/** Anota que ya le salió el aviso en esta vuelta. Devuelve true si lo anotó (si dos pestañas lo piden a la vez, solo una). */
export async function markNoClassesNotice(db: DbOrTx, studentId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(student)
    .set({ noClassesNoticeAt: now })
    .where(and(eq(student.id, studentId), or(isNull(student.noClassesNoticeAt), lt(student.noClassesNoticeAt, lastPackageAt(studentId)))))
    .returning({ id: student.id });
  return rows.length > 0;
}
```

Si `max(...)` de Drizzle no se deja meter en el `sql` de `lastPackageAt`, escribir la subconsulta a mano: `` sql`(select max(${studentPackage.createdAt}) from ${studentPackage} where ${studentPackage.studentId} = ${studentId})` ``.

En `src/db/schema/booking.ts` (del 2b), cambiar solo el comentario de `noClassesNoticeAt` (no cambia la columna ni hace falta migración) por:

```ts
    /** Cuándo le salió por última vez el aviso de «sin clases». Le vuelve a tocar si después recibe un paquete (2c, lectura 9). */
```

Crear `src/lib/alumna/sin-clases.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';

/** Su último paquete (el que vence al último), para el aviso de «sin clases». */
export type LastPackage = { name: string; classes: number | null; /** Las que usó. */ used: number; expired: boolean };

export async function lastPackage(db: DbOrTx, studentId: string, now: Date): Promise<LastPackage | null> {
  const pkgs = await loadPackages(db, studentId);
  if (pkgs.length === 0) return null;
  const [p] = [...pkgs].sort((a, b) => b.expiresOn.localeCompare(a.expiresOn));
  const [row] = await db.select({ name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.id, p.id));
  return { name: row.name, classes: p.classes, used: p.classes === null ? 0 : Math.max(0, p.classes - p.balance), expired: p.expiresOn < studioDate(now) };
}

const TAIL = ' Cuando quieras compras más y apartas tu lugar.';

/** El texto del aviso en celular («Tu paquete de 8 clases se terminó. Cuando quieras…»). */
export function noClassesLead(last: LastPackage | null): string {
  if (!last) return `Todavía no tienes clases.${TAIL}`;
  if (last.classes === null) return `Tu Ilimitado se terminó.${TAIL}`;
  const sobran = last.used < last.classes;
  if (last.classes === 1) return `${sobran ? 'Tu clase venció.' : 'Ya tomaste tu clase.'}${TAIL}`;
  return `Tu paquete de ${last.classes} clases ${sobran ? 'venció' : 'se terminó'}.${TAIL}`;
}

/** Las palomitas del aviso en computadora («8 de 8 clases tomadas»), o null para enseñar el aro en cero. */
export function palomitas(last: LastPackage | null): { total: number; tomadas: number } | null {
  if (!last || last.classes === null || last.classes < 2 || last.classes > 16) return null;
  return { total: last.classes, tomadas: last.used };
}
```

- [ ] **Step 4: La reserva hecha.** Crear `src/lib/alumna/hecha.ts`:

```ts
import { and, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';
import { loadSaldo, type Saldo } from './saldo';

export type Hecha = {
  classId: string;
  date: string;
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  reformer: number;
  /** El tercer dato del boleto en celular: «Te quedan · 7 clases». */
  quedan: { label: string; value: string };
  /** Abajo del boleto en computadora. */
  frase: string;
  /** Es su primera reserva (lectura 13). */
  first: boolean;
  /** Las notas de abajo en celular. */
  notas: string[];
  /** El aviso de ejemplo de «¿Te recordamos tu clase?». */
  ejemplo: string;
  recordatorioHoras: number;
};

export function quedanDe(s: Saldo): { label: string; value: string; frase: string } {
  if (s.kind === 'clases') return { label: 'Te quedan', value: `${s.quedan} ${s.quedan === 1 ? 'clase' : 'clases'}`, frase: s.quedan === 1 ? 'Te queda 1 clase.' : `Te quedan ${s.quedan} clases.` };
  if (s.kind === 'ilimitado') return { label: 'Paquete', value: 'Ilimitado', frase: '' };
  return { label: 'Te quedan', value: '0 clases', frase: 'Era tu última clase.' };
}

/** La reserva hecha de esa clase, si la alumna tiene ahí una reserva en pie. */
export async function loadHecha(db: DbOrTx, classId: string, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Hecha | null> {
  if (!isUuid(classId)) return null;
  const [row] = await db
    .select({ localDate: classSession.localDate, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, coachId: classSession.coachId, number: reformer.number })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), eq(booking.status, 'reservada')));
  if (!row) return null;
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const [coach] = await coachViews(db, [row.coachId], opts.storage);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(booking).where(eq(booking.studentId, studentId));
  const q = quedanDe(await loadSaldo(db, studentId, now));
  const time = studioTime(row.startsAt);
  const day = dayParts(row.localDate, today);
  const cuando = row.localDate === today ? 'hoy' : row.localDate === addDays(today, 1) ? 'mañana' : `el ${day.title.toLowerCase()}`;
  return {
    classId,
    date: row.localDate,
    time,
    duration: row.durationMinutes,
    day,
    coach,
    reformer: row.number,
    quedan: { label: q.label, value: q.value },
    frase: ['Te mandamos la confirmación a tu correo.', q.frase].filter(Boolean).join(' '),
    first: n === 1,
    notas: [`Llega ${rules.llegaMinutosAntes} minutos antes.`, 'Trae calcetas antiderrapantes y agua.', `Cancela sin costo hasta ${rules.cancelarHoras} horas antes.`],
    ejemplo: `Tu clase es ${cuando} a las ${timeLabel(time)} con ${coach.short}. Reformer ${row.number}.`,
    recordatorioHoras: rules.recordatorioHoras,
  };
}
```

- [ ] **Step 5: Correrla y verla pasar.**

Run: `P test tests/alumna-reservar.test.ts`
Expected: PASS.

- [ ] **Step 6: Las acciones.** Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/refresh.md`. Crear `src/app/alumna/_acciones/horario.ts`:

```ts
'use server';

import { refresh } from 'next/cache';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { markNoClassesNotice, saveScheduleView } from '@/lib/alumna/preferencias';
import { reservar, type ReservarResult } from '@/lib/alumna/reservar';

/** Reservar el lugar que eligió. Siempre por la alumna de la sesión. */
export async function reservarAction(raw: unknown): Promise<ActionResult<ReservarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await reservar(db, alumna.id, raw, new Date());
    // El saldo del menú y de Tu cuenta vive en el armazón, que no se vuelve a pedir al cambiar de página.
    if (r.kind === 'hecha') refresh();
    return r;
  });
}

/** Día o Semana: se recuerda en su cuenta. */
export async function saveScheduleViewAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await saveScheduleView(db, alumna.id, raw);
    return undefined;
  });
}

/** Ya le salió el aviso de «sin clases»: no se le vuelve a enseñar hasta que reciba otro paquete y se le acabe. */
export async function markNoClassesNoticeAction(): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await markNoClassesNotice(db, alumna.id, new Date());
    return undefined;
  });
}
```

- [ ] **Step 7: Revisar.**

Run: `P test tests/alumna-reservar.test.ts tests/booking-book.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 8: Commit.**

```bash
git add src/lib/alumna/reservar.ts src/lib/alumna/hecha.ts src/lib/alumna/preferencias.ts src/lib/alumna/sin-clases.ts src/app/alumna/_acciones/horario.ts src/db/schema/booking.ts tests/alumna-reservar.test.ts
git commit -m "Alumnas: reservar, la reserva hecha, Día o Semana y el aviso de «sin clases» una vez cada vez que se le acaban"
```

---

### Task 8: Datos para las pruebas de navegador

Las pruebas del 2c necesitan el horario con clases de verdad (de hoy a 14 días) y alumnas en cuatro situaciones: con paquete y reservas (Sofía), con paquete y sin ninguna reserva (Nueva), con el paquete vencido (Lucía) y sin paquete nunca (Nora). Nueva y Lucía van una por ancho, porque sus pruebas cambian su cuenta (lectura 21).

**Files:**
- Modify: `src/lib/alumna/code-limit.ts` (del 2b)
- Modify: `src/lib/alumna-auth.ts` (del 2b)
- Modify: `scripts/e2e-prepare.ts`
- Modify: `tests/e2e/alumna-helpers.ts`
- Create: `tests/e2e/reservar.alumna.setup.ts`
- Test: `tests/alumna-code-limit.test.ts` (se amplía)

- [ ] **Step 1: El límite por IP en pruebas, la prueba.** En `tests/alumna-code-limit.test.ts`, cambiar el import para traer también `CODES_PER_IP_PRUEBAS` y agregar al final del `describe`:

```ts
  it('con el límite de pruebas, una sola IP pide muchos más', () => {
    const limiter = createCodeLimiter({ perIp: CODES_PER_IP_PRUEBAS });
    for (let i = 0; i < 100; i++) expect(limiter.allow(`alumna${i}@prueba.mx`, '127.0.0.1', T)).toBe(true);
  });
```

Run: `P test tests/alumna-code-limit.test.ts`
Expected: FAIL: `CODES_PER_IP_PRUEBAS` no existe.

- [ ] **Step 2: Implementar.** En `src/lib/alumna/code-limit.ts`, después de `CODES_PER_IP`:

```ts
/**
 * Solo con el código fijo de las pruebas de navegador (ALUMNA_CODIGO_FIJO, que no existe en producción):
 * todas entran desde la misma IP, y las del 2b y el 2c pasan de 20 en una corrida.
 */
export const CODES_PER_IP_PRUEBAS = 200;
```

y cambiar la firma y la línea del límite por IP de `createCodeLimiter`:

```ts
export function createCodeLimiter(opts: { perIp?: number } = {}): CodeLimiter {
  const byEmail = createRateLimiter(CODES_PER_EMAIL, CODE_WINDOW_MS);
  const byIp = createRateLimiter(opts.perIp ?? CODES_PER_IP, CODE_WINDOW_MS);
```

En `src/lib/alumna-auth.ts`, dentro de `createAlumnaAuth`, cambiar `const limiter = opts.codeLimiter ?? createCodeLimiter();` por:

```ts
  const limiter = opts.codeLimiter ?? createCodeLimiter(fixedCode() ? { perIp: CODES_PER_IP_PRUEBAS } : {});
```

y agregar `CODES_PER_IP_PRUEBAS` al import de `@/lib/alumna/code-limit`.

Run: `P test tests/alumna-code-limit.test.ts tests/alumna-auth.test.ts`
Expected: PASS.

- [ ] **Step 3: Los datos.** En `scripts/e2e-prepare.ts`, cambiar el import de drizzle por:

```ts
import { desc, eq, lte } from 'drizzle-orm';
```

Y justo después del bloque del 2b que inserta a Sofía y a Carla (el que termina en `]);`), agregar:

```ts
    // El 2c: el horario real con sus clases (de hoy a 14 días), un paquete para Sofía y las alumnas de las pruebas de reservar.
    const { seedBooking } = await import('../src/lib/booking/seed');
    const { generateSessions } = await import('../src/lib/booking/clock');
    const { grantPackage } = await import('../src/lib/booking/packages');
    const { book } = await import('../src/lib/booking/book');
    const { addDays, studioDate } = await import('../src/lib/booking/time');
    const { classSession } = await import('../src/db/schema');
    const ahora = new Date();
    const hoy = studioDate(ahora);
    const sistema = { kind: 'sistema' } as const;
    await seedBooking(db);
    await generateSessions(db, ahora);
    const [sofia] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'sofia@prueba.mx'));
    await grantPackage(db, sistema, { studentId: sofia.id, typeKey: '12' }, ahora);
    // Sofía ya tiene una reserva (la última clase de la semana): así tiene «Tu próxima clase» y sus reservas no son la primera.
    const [ultima] = await db.select({ id: classSession.id }).from(classSession).where(lte(classSession.localDate, addDays(hoy, 6))).orderBy(desc(classSession.startsAt)).limit(1);
    await book(db, { kind: 'alumna', id: sofia.id }, { studentId: sofia.id, classId: ultima.id }, ahora);
    const otra = (email: string, name: string) => ({ id: randomUUID(), name, lastName: 'Prueba', email, ...datos });
    for (const ancho of ['cel', 'compu']) {
      const nueva = otra(`nueva-${ancho}@prueba.mx`, 'Nueva');
      const lucia = otra(`sinclases-${ancho}@prueba.mx`, 'Lucía');
      await db.insert(student).values([nueva, lucia]);
      // Nueva: un paquete y ninguna reserva. Su primera reserva pregunta por los recordatorios.
      await grantPackage(db, sistema, { studentId: nueva.id, typeKey: '12' }, ahora);
      // Lucía: un paquete de 8 que venció hace 10 días. Se le acabaron las clases.
      await grantPackage(db, sistema, { studentId: lucia.id, typeKey: '8', startsOn: addDays(hoy, -40) }, ahora);
    }
    // Nora nunca ha tenido paquete. Sus pruebas solo miran: la comparten los dos anchos.
    await db.insert(student).values(otra('nunca@prueba.mx', 'Nora'));
```

(`datos` y `randomUUID` ya están en ese archivo desde el 2b.)

- [ ] **Step 4: Los ayudantes.** En `tests/e2e/alumna-helpers.ts`, agregar al final:

```ts
/** Las sesiones de las alumnas del 2c. Las guarda reservar.alumna.setup.ts. */
export const NUEVA_CEL = 'tests/e2e/.auth/nueva-cel.json';
export const NUEVA_COMPU = 'tests/e2e/.auth/nueva-compu.json';
export const SIN_CLASES_CEL = 'tests/e2e/.auth/sinclases-cel.json';
export const SIN_CLASES_COMPU = 'tests/e2e/.auth/sinclases-compu.json';
export const NUNCA = 'tests/e2e/.auth/nunca.json';
export const CORREOS_2C: Record<string, string> = {
  [NUEVA_CEL]: 'nueva-cel@prueba.mx',
  [NUEVA_COMPU]: 'nueva-compu@prueba.mx',
  [SIN_CLASES_CEL]: 'sinclases-cel@prueba.mx',
  [SIN_CLASES_COMPU]: 'sinclases-compu@prueba.mx',
  [NUNCA]: 'nunca@prueba.mx',
};

/** Los dos proyectos de la alumna, con la sesión que le toca a cada ancho. */
export const ANCHOS = [
  ['alumna-telefono', 'cel'],
  ['alumna-computadora', 'compu'],
] as const;

/**
 * En el horario con cuenta: pasa a «Ver el día», elige el día `dia` de la tira (0 es hoy) y abre la primera
 * clase que se puede reservar. Devuelve la dirección de Elegir lugar.
 */
export async function abrirUnaClase(page: Page, dia = 1) {
  const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
  if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
  await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(dia).click();
  await page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/clase\/[0-9a-f-]{36}/);
  return page.url();
}
```

`filter({ visible: true })` necesita Playwright 1.51 o más; si el del repo es anterior, usar `.locator('visible=true')`.

- [ ] **Step 5: Entrar una sola vez.** Crear `tests/e2e/reservar.alumna.setup.ts` (su nombre termina en `alumna.setup.ts`, así corre en el proyecto `alumna-preparar` del 2b):

```ts
import { expect, test as setup } from '@playwright/test';
import { CORREOS_2C, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Las alumnas de las pruebas del 2c entran una sola vez y se guarda su sesión (plan del 2c, lectura 21).
for (const [archivo, correo] of Object.entries(CORREOS_2C)) {
  setup(`entra ${correo}`, async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.context().storageState({ path: archivo });
  });
}
```

- [ ] **Step 6: Correr la preparación.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar`
Expected: PASS: la entrada de Sofía (2b) y las 5 del 2c. Quedan los archivos en `tests/e2e/.auth/` (no van a git).

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 7: Commit.**

```bash
git add src/lib/alumna/code-limit.ts src/lib/alumna-auth.ts scripts/e2e-prepare.ts tests/e2e/alumna-helpers.ts tests/e2e/reservar.alumna.setup.ts tests/alumna-code-limit.test.ts
git commit -m "Pruebas de navegador: el horario con clases y las alumnas de las pruebas de reservar"
```

---

### Task 9: Las piezas nuevas de la línea

Lo que usan las pantallas del 2c y no estaba en el 2b: la foto de la coach, la hora, el saldo, la ventana al centro, los papelitos, el salón con sus reformers y los efectos (sello, brillo, talón que se corta, palomitas que se llenan, tarjetas que crecen). Los valores salen de `linea.css` y de `referencia-2c\estilos-calculados.json`.

Dos cambios pequeños a piezas del 2b, sin romper lo que ya usan: el título de la hoja en 24 px en celular (`compact`) y dos huecos en la vitrina (`cabecera` y `abajo`).

Estas piezas no llevan prueba propia: las prueban las pantallas que las usan (tareas 10 a 14).

**Regla para las piezas del navegador** (`'use client'`): de `src/lib/alumna/` y `src/lib/booking/` solo importan tipos (`import type`), salvo `src/lib/booking/time.ts` y `src/lib/alumna/instalar.ts`, que no leen la base. Los textos llegan ya hechos desde el servidor.

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml` (`@number-flow/react` 0.6.2)
- Modify: `src/app/alumna/alumna.css`
- Create: `src/components/alumna/coach-avatar.tsx`
- Create: `src/components/alumna/hora.tsx`
- Create: `src/components/alumna/saldo-card.tsx`
- Create: `src/components/alumna/modal.tsx`
- Create: `src/components/alumna/papelitos.tsx`
- Create: `src/components/alumna/reservar/cama.tsx`
- Create: `src/components/alumna/reservar/salon.tsx`
- Modify: `src/components/alumna/sheet.tsx` (del 2b)
- Modify: `src/components/alumna/vitrina.tsx` (del 2b)

- [ ] **Step 1: La dependencia.**

Run: `P add @number-flow/react@0.6.2`
Expected: aparece en `dependencies` de `package.json` con `0.6.2` exacto (si pnpm le pone `^`, quitarlo a mano y correr `P install`).

- [ ] **Step 2: Los efectos.** En `src/app/alumna/alumna.css`, antes del bloque `@media (prefers-reduced-motion: reduce)`, agregar:

```css
/* El sello de «Reserva confirmada»: la palomita cae girando (`bol-sello` de linea.css). */
@keyframes a-sello {
  0% {
    opacity: 0;
    transform: scale(2.1) rotate(-14deg);
  }
  70% {
    opacity: 1;
    transform: scale(0.92) rotate(0);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
.a-sello {
  animation: a-sello 0.55s cubic-bezier(0.2, 1.5, 0.4, 1) 0.55s both;
}

/* Un brillo que cruza el boleto (`bol-luz`). Va en un <span> vacío dentro de la pieza, que lleva `relative`. */
.a-luz {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
}
.a-luz::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: -70%;
  width: 55%;
  background: linear-gradient(100deg, transparent, rgb(227 219 201 / 0.85), transparent);
  transform: skewX(-12deg);
  animation: a-luz 1.1s ease 0.9s both;
}
@keyframes a-luz {
  from {
    left: -70%;
  }
  to {
    left: 125%;
  }
}

/* El talón suelto de Reserva hecha en computadora: se corta y queda ladeado, con su orilla picada (`.bt-b`, `bol-suelta`). */
.a-talon {
  transform: rotate(3.5deg) translate(10px, 6px);
  transform-origin: 0 100%;
  mask: radial-gradient(circle 5px at 0 50%, #0000 97%, #000) 0 0 / 100% 18px;
  animation: a-suelta 1s cubic-bezier(0.3, 0.7, 0.2, 1) 0.7s both;
}
@keyframes a-suelta {
  0% {
    transform: none;
  }
  55% {
    transform: rotate(7deg) translate(20px, 10px);
  }
  100% {
    transform: rotate(3.5deg) translate(10px, 6px);
  }
}

/* Los papelitos con los colores de LÜMA (`.cfs i`, `bol-cf`). */
.a-papel {
  position: absolute;
  top: -24px;
  width: var(--w);
  height: calc(var(--w) * 1.6);
  background: var(--c);
  border-radius: 2px;
  opacity: 0;
  transform: rotate(var(--r));
  animation: a-papel 2.1s cubic-bezier(0.3, 0.5, 0.4, 1) var(--t) both;
}
@keyframes a-papel {
  0% {
    opacity: 0;
    transform: translateY(0) rotate(var(--r));
  }
  8%,
  75% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(780px) rotate(calc(var(--r) + 540deg));
  }
}

/* Sin clases en computadora: los círculos se llenan con su palomita uno por uno (`.sc-tiras.fx-llena`). --i es el orden. */
.a-llena {
  animation: a-llena 0.4s cubic-bezier(0.2, 1.5, 0.4, 1) calc(0.5s + var(--i) * 0.14s) both;
}
.a-llena > svg {
  animation: a-pal 0.3s ease calc(0.6s + var(--i) * 0.14s) both;
}
@keyframes a-llena {
  from {
    background-color: transparent;
    box-shadow: inset 0 0 0 1.5px rgb(44 44 44 / 0.3);
    transform: scale(0.82);
  }
  to {
    box-shadow: inset 0 0 0 1.5px rgb(44 44 44 / 0);
  }
}
@keyframes a-pal {
  from {
    opacity: 0;
    transform: scale(0.3);
  }
}

/* Precios y planes en computadora: al pasar el cursor por uno, crece y los demás se apagan (`.fx-crece`). */
.a-crece > * {
  transition:
    transform 0.35s var(--a-ease),
    box-shadow 0.35s ease,
    opacity 0.35s ease;
}
@media (width >= 64rem) and (hover: hover) {
  .a-crece > *:hover {
    transform: scale(1.06);
    z-index: 2;
    box-shadow: 0 16px 48px rgb(178 102 90 / 0.16);
  }
  .a-crece:hover > *:not(:hover) {
    opacity: 0.5;
  }
}

/* Los reformers del salón (`.ref` de linea.css). El estado va en data-estado: libre, tuyo o tomado. */
.a-ref [data-ca],
.a-ref [data-hm] {
  fill: var(--a-card);
  stroke: var(--ink);
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}
.a-ref [data-hm] {
  stroke-width: 1.5;
}
.a-ref[data-estado='tuyo'] [data-ca],
.a-ref[data-estado='tuyo'] [data-hm] {
  fill: var(--em);
  stroke: var(--em);
}
.a-ref[data-estado='tuyo'] [data-hm] {
  stroke: var(--bg);
  opacity: 0.6;
}
.a-ref[data-estado='tomado'] svg {
  opacity: 0.35;
}
.a-ref[data-estado='tomado'] [data-ca] {
  fill: var(--a-sand);
  stroke: rgb(44 44 44 / 0.5);
}
@media (hover: hover) {
  .a-ref[data-estado='libre']:hover [data-ca] {
    fill: color-mix(in srgb, var(--em) 18%, var(--a-card));
  }
}
```

Y dentro del bloque `@media (prefers-reduced-motion: reduce)` que ya existe, agregar:

```css
  .a-sello,
  .a-luz::before,
  .a-talon,
  .a-llena,
  .a-llena > svg {
    animation: none;
  }
  .a-papel {
    display: none;
  }
  .a-crece > *,
  .a-ref [data-ca],
  .a-ref [data-hm] {
    transition: none;
  }
  .a-crece > *:hover {
    transform: none;
  }
```

- [ ] **Step 3: La foto de la coach y la hora.** Crear `src/components/alumna/coach-avatar.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element -- las fotos de las coaches ya salen recortadas de su ficha (/fotos o R2) */
import type { CoachView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';

const SIZE = {
  /** Las caritas del filtro: un círculo de 36 px. */
  xs: 'size-9 rounded-full text-[14px]',
  /** Un renglón del horario en computadora y el cuadro de la semana: arco de 30 × 40. */
  s: 'h-10 w-[30px] rounded-t-full rounded-b-[8px] text-[13px]',
  /** Una tarjeta del horario en celular: 48 × 64. */
  m: 'h-16 w-12 rounded-[12px] text-[18px]',
  /** Tu próxima clase, Tu reserva y el boleto: 76 × 101; en computadora, en arco. */
  l: 'h-[101px] w-[76px] rounded-[16px] text-[26px] lg:rounded-t-full',
} as const;

/** La foto de la coach, de su ficha del equipo (spec, sección 6). Sin foto, su inicial sobre arena. */
export function CoachAvatar({ coach, size, className }: { coach: Pick<CoachView, 'short' | 'photo'>; size: keyof typeof SIZE; className?: string }) {
  return (
    <span aria-hidden className={cn('relative grid shrink-0 place-items-center overflow-hidden bg-(--a-sand) font-heading text-ink', SIZE[size], className)}>
      {coach.photo ? <img src={coach.photo} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_15%]" /> : coach.short.slice(0, 1)}
    </span>
  );
}
```

Crear `src/components/alumna/hora.tsx`:

```tsx
import { cn } from '@/lib/utils';

/** La hora como en el diseño (`hora()` de pantallas.js): «10:00» en Young Serif y «AM» chica y espaciada. `time` es "10:00". */
export function Hora({ time, className }: { time: string; className?: string }) {
  const [h, m] = time.split(':').map(Number);
  return (
    <span className={cn('font-heading text-[30px] leading-[1.1] whitespace-nowrap', className)}>
      {h % 12 || 12}:{String(m).padStart(2, '0')}
      <small className="ml-1 font-sans text-xs font-semibold tracking-[.06em] text-(--a-txt2)">{h < 12 ? 'AM' : 'PM'}</small>
    </span>
  );
}
```

- [ ] **Step 4: El saldo.** Crear `src/components/alumna/saldo-card.tsx`:

```tsx
'use client';

import NumberFlow from '@number-flow/react';
import { useEffect, useState } from 'react';
import type { SaldoTexto } from '@/lib/alumna/saldo';
import { cn } from '@/lib/utils';

/**
 * Tu saldo en una tarjeta blanca (`saldoLadoPc` del diseño, forma «tarjeta»): el número grande, «clases te quedan»
 * y «de 8 · vence 30 dic». El número sube contando al entrar (con «reducir movimiento», NumberFlow no anima).
 */
export function SaldoCard({ texto, className }: { texto: SaldoTexto; className?: string }) {
  const { big, title, sub } = texto;
  const target = typeof big === 'number' ? big : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return (
    <div className={cn('flex items-center gap-3 rounded-[20px] bg-(--a-card) px-4 py-3.5', className)}>
      <span aria-hidden className="font-heading text-[38px] leading-none">
        {typeof big === 'number' ? <NumberFlow value={shown} /> : big}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 text-sm leading-[1.3] whitespace-nowrap">
        <b className="font-medium">
          <span className="sr-only">{big} </span>
          {title}
        </b>
        <span className="text-(--a-txt2)">{sub}</span>
      </span>
    </div>
  );
}
```

- [ ] **Step 5: La ventana al centro y los papelitos.** Leer los tipos de `node_modules/@base-ui/react/dialog/` (partes `Root`, `Portal`, `Backdrop`, `Popup`, `Title`, `Close`). Crear `src/components/alumna/modal.tsx`:

```tsx
'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  /** La ✕, Esc o tocar fuera. */
  onClose: () => void;
  /** El ancho y el relleno de computadora: `lg:w-[440px] lg:px-9 …`. */
  className?: string;
  /** Sin la ✕ (Reserva hecha no la trae; se cierra con sus botones o con Esc). */
  closeButton?: boolean;
  children: ReactNode;
};

/**
 * La ventana al centro en los dos anchos (`.modal` de linea.css y las ventanas de computadora): «Sin clases»,
 * Reserva hecha y «¿Te recordamos tu clase?» en computadora. En celular deja 24 px a los lados. Su título es
 * `AModalTitle`, que le da nombre a la ventana.
 */
export function AModal({ open, onClose, className, closeButton = true, children }: Props) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          className={cn(
            'fixed inset-x-6 top-1/2 z-50 flex max-h-[88dvh] -translate-y-1/2 flex-col overflow-y-auto overscroll-contain rounded-[24px] bg-background text-ink shadow-[0_16px_48px_rgb(44_44_44/0.25)] outline-none [scrollbar-width:none]',
            'transition-[opacity,scale] duration-[450ms] ease-(--a-ease) data-ending-style:scale-[.96] data-ending-style:opacity-0 data-starting-style:scale-[.96] data-starting-style:opacity-0 motion-reduce:transition-none',
            'lg:inset-x-auto lg:left-1/2 lg:-translate-x-1/2',
            className,
          )}
        >
          {closeButton ? (
            <Dialog.Close
              aria-label="Cerrar"
              className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
            >
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          ) : null}
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const AModalTitle = Dialog.Title;
export const AModalDescription = Dialog.Description;
```

Diferencia con el diseño, por accesibilidad: la ✕ mide 44 px (el diseño, 36).

Crear `src/components/alumna/papelitos.tsx`:

```tsx
import type { CSSProperties } from 'react';

const COLORES = ['#9c5449', '#e3dbc9', '#d4dec2', '#2c2c2c', '#b2665a', '#f1c48c'];

/** Papelitos con los colores de LÜMA que caen una vez al entrar (`papelitos()` de pantallas.js). Con «reducir movimiento» no salen. */
export function Papelitos({ n = 28 }: { n?: number }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className="a-papel"
          style={{ left: `${(i * 37 + 11) % 100}%`, '--c': COLORES[i % 6], '--r': `${(i * 53) % 360}deg`, '--t': `${(0.15 + (i % 7) * 0.09).toFixed(2)}s`, '--w': `${6 + (i % 3) * 3}px` } as CSSProperties}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 6: El salón.** Crear `src/components/alumna/reservar/cama.tsx`:

```tsx
/** El reformer visto desde arriba (`CAMA` de pantallas.js). Sus colores los pone `.a-ref` según el estado (alumna.css). */
export function CamaSvg() {
  return (
    <svg viewBox="0 0 60 140" aria-hidden focusable="false" className="block h-auto w-full overflow-visible fill-none [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]">
      <path className="stroke-ink" d="M13 16v118M47 16v118M9 134h42" />
      <path className="stroke-ink" d="M5 32V14h50v18" />
      <path className="stroke-ink opacity-50 [stroke-width:1.5]" d="M22 38v11M28 38v11M34 38v11M40 38v11" />
      <rect data-ca x="12" y="56" width="36" height="60" rx="7" />
      <rect data-hm x="16" y="100" width="8" height="9" rx="3" />
      <rect data-hm x="36" y="100" width="8" height="9" rx="3" />
      <rect data-hm x="24" y="110" width="12" height="4" rx="2" />
    </svg>
  );
}
```

Crear `src/components/alumna/reservar/salon.tsx`:

```tsx
'use client';

import { Check, User } from 'lucide-react';
import type { Seat } from '@/lib/alumna/clase';
import { cn } from '@/lib/utils';
import { CamaSvg } from './cama';

type Props = {
  seats: Seat[];
  chosen: string | null;
  onChoose: (id: string) => void;
  disabled?: boolean;
};

/**
 * El salón (`.salon` de linea.css): el frente, la coach y los reformers con su estado. El elegido va en tierra con
 * su palomita y dice «Tuyo»; uno ocupado va apagado y no se puede tocar.
 */
export function Salon({ seats, chosen, onChoose, disabled }: Props) {
  const number = seats.find((s) => s.id === chosen)?.number;
  return (
    <section aria-label="El salón" className="flex flex-col items-center gap-2.5 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:gap-3.5 lg:px-3">
      <div className="flex w-full justify-between text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
        <span>Frente del salón</span>
        <span>{seats.length} reformers</span>
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm leading-5 font-medium shadow-[inset_0_0_0_1px_rgb(44_44_44/0.14)]">
        <User aria-hidden className="size-4" strokeWidth={1.6} />
        Coach
      </span>
      <div role="group" aria-label="Elige tu reformer" className="grid w-full gap-1 [grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ '--n': seats.length } as React.CSSProperties}>
        {seats.map((s) => {
          const estado = !s.free ? 'tomado' : s.id === chosen ? 'tuyo' : 'libre';
          return (
            <button
              key={s.id}
              type="button"
              data-estado={estado}
              aria-pressed={estado === 'tuyo'}
              aria-label={`Reformer ${s.number}, ${estado === 'tomado' ? 'ocupado' : estado === 'tuyo' ? 'el tuyo' : 'libre'}`}
              disabled={!s.free || disabled}
              onClick={() => onChoose(s.id)}
              className={cn(
                'a-ref flex min-h-11 flex-col items-center gap-1 rounded-[12px] text-sm leading-[21px] text-(--a-txt2) outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:cursor-not-allowed',
                estado === 'tuyo' && 'font-medium text-ink',
              )}
            >
              <span className="relative block w-full max-w-[50px] lg:max-w-[46px]">
                <CamaSvg />
                <span aria-hidden className={cn('absolute inset-x-0 top-[56%] grid -translate-y-1/2 place-items-center font-heading text-[18px]', estado === 'tuyo' ? 'text-background' : estado === 'tomado' ? 'text-ink/45' : 'text-ink')}>
                  {estado === 'tuyo' ? <Check className="size-4" strokeWidth={2.2} /> : estado === 'tomado' ? <User className="size-4" strokeWidth={1.8} /> : s.number}
                </span>
              </span>
              <span aria-hidden>{estado === 'tomado' ? ' ' : estado === 'tuyo' ? 'Tuyo' : 'Libre'}</span>
            </button>
          );
        })}
      </div>
      {number ? (
        <p className="text-sm text-(--a-txt2)">
          Elegiste el <b className="font-medium text-ink">reformer {number}</b>
        </p>
      ) : null}
    </section>
  );
}
```

- [ ] **Step 7: El título de la hoja en celular.** En `src/components/alumna/sheet.tsx` (del 2b), en `ASheetHeader`:

- la firma pasa a `export function ASheetHeader({ step, title, lead, compact = false }: { step?: ReactNode; title: ReactNode; lead?: ReactNode; /** 24 px en celular, como las hojas del horario (Elegir lugar, «¿Te recordamos tu clase?»). */ compact?: boolean })`;
- en el `className` de `Dialog.Title`, cambiar `text-[28px]` por `${compact ? 'text-[24px] lg:text-[28px]' : 'text-[28px]'}` (con `cn(...)`, que ya está importado).

Las hojas del 2b no lo usan: no cambian.

- [ ] **Step 8: Los huecos de la vitrina.** En `src/components/alumna/vitrina.tsx` (del 2b):

- la firma pasa a `export function Vitrina({ children, cabecera, abajo, minutos = 50, cupo = 5 }: { children?: ReactNode; /** En la cabecera, antes de «Entrar» (el filtro de coach en celular). */ cabecera?: ReactNode; /** Abajo, a todo lo ancho (los precios). */ abajo?: ReactNode; /** Lo que dura una clase (de `loadEstudio`, tarea 11). */ minutos?: number; /** Cuántas personas caben (los reformers en uso). */ cupo?: number })`;
- en el `<header>`, justo antes del `<Link href="/entrar" …>`, poner `{cabecera}`;
- después del `<div className="mx-auto w-full max-w-[1200px] lg:grid …">…</div>` de las dos columnas, agregar `{abajo ? <div className="mx-auto w-full max-w-[1200px]">{abajo}</div> : null}`;
- **deuda del 2b** («Avance de la ejecución»: `Vitrina` trae fijos «50 minutos» y «máximo 5 personas»): el texto pasa a `` `Pilates Reformer en Cancún. Clases de ${minutos} minutos, máximo ${cupo} personas.` `` y las dos pastillas a `{minutos} min` y `Máx. {cupo} personas`. Los valores por omisión son los de hoy, para que nada cambie hasta la tarea 11.

- [ ] **Step 9: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 10: Commit.**

```bash
git add package.json pnpm-lock.yaml src/app/alumna/alumna.css src/components/alumna/coach-avatar.tsx src/components/alumna/hora.tsx src/components/alumna/saldo-card.tsx src/components/alumna/modal.tsx src/components/alumna/papelitos.tsx src/components/alumna/reservar src/components/alumna/sheet.tsx src/components/alumna/vitrina.tsx
git commit -m "Alumnas: piezas del horario y de reservar (foto de coach, salón, saldo, ventana, papelitos y efectos)"
```

---

### Task 10: El horario con cuenta, la columna derecha y el saldo

Renglones 9 y 10 de computadora (`compu-dia.png`, `compu-semana.png`, `compu-dia-mt.png`) y el Horario de WAqhy… (`celular-horario-dia.png`, `celular-horario-semana.png`), todo en `referencia-2c\`.

- **Celular:** arriba «LÜMA» y el botón «Coach»; el mes y el día («Noviembre 2026 · Hoy, lunes 30», 27 px) con Día o Semana a la derecha; la tira de días, que se queda arriba al bajar; las clases por turno («Mañana», «Tarde»), cada una en su tarjeta con la foto de la coach, la hora, «con Mary Tere» y su estado. Por semana, el cuadro: días arriba, la coach de cada turno y las horas a un lado, con cuántos lugares quedan.
- **Computadora:** «30 nov – 5 dic · Horario» con las caritas y Día o Semana; la tira; un renglón por clase con la hora, la foto, «con Mary Tere», su estado y «Reservar». Por semana, el cuadro con «3 lugares», «Último» y «Tuya». A la derecha, la columna de inicio (lectura 16). En el menú, el saldo.
- El pase «Tu paquete» de Tu cuenta (celular) usa la misma tarjeta del saldo.

**⚑ Fable (viernes):** la columna derecha (con el lugar de «Comprar paquete» y «Regalar clases» del 3) y el pase «Tu paquete» de Tu cuenta están en la primera pasada de pantallas compartidas (`PENDIENTES-FABLE.md`, sección 3). Si ese dibujo ya existe, los steps 8 y 9 lo siguen.

**Files:**
- Create: `src/components/alumna/horario/params.ts`
- Create: `src/components/alumna/horario/day-strip.tsx`
- Create: `src/components/alumna/horario/view-toggle.tsx`
- Create: `src/components/alumna/horario/coach-filter.tsx`
- Create: `src/components/alumna/horario/day-list.tsx`
- Create: `src/components/alumna/horario/week-grid.tsx`
- Create: `src/components/alumna/horario/horario-view.tsx`
- Create: `src/app/alumna/(app)/horario-con-cuenta.tsx`
- Create: `src/app/alumna/(app)/rail-inicio.tsx`
- Modify: `src/app/alumna/(app)/page.tsx`, `layout.tsx`, `cuenta/page.tsx` (del 2b)
- Modify: `src/components/alumna/shell.tsx` (del 2b: `railLabel` y `railDesktopOnly` en `AppColumns`)
- Modify: `tests/e2e/armazon.alumna.ts`, `tests/e2e/entrar.alumna.ts` (del 2b)
- Test: `tests/e2e/horario.alumna.ts`

- [ ] **Step 1: Pruebas de navegador, que fallan.** Crear `tests/e2e/horario.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El horario con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('por día: la tira, las clases y, en computadora, la columna derecha y el saldo', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Días' })).toBeVisible();
    await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(1).click();
    await expect(page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first()).toBeVisible();
    if (esComputadora(page)) {
      await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
      await expect(page.getByRole('heading', { name: /^Buen(os días|as tardes|as noches), Sofía\.$/ })).toBeVisible();
      await expect(page.getByText('Tu próxima clase')).toBeVisible();
      await expect(page.getByRole('complementary', { name: 'Menú' }).getByText(/clases? te queda/)).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('el filtro de coach deja ver solo sus clases', async ({ page }) => {
    await visit(page, '/');
    if (esComputadora(page)) {
      await page.getByRole('group', { name: 'Elegir coach' }).getByRole('button').first().click();
    } else {
      await page.getByRole('button', { name: 'Elegir coach' }).click();
      await page.getByRole('dialog').getByRole('button').filter({ hasText: /esta semana/ }).first().click();
    }
    const viendo = page.getByRole('status').filter({ hasText: 'Solo las clases de' });
    await expect(viendo).toBeVisible();
    await expect(page).toHaveURL(/coach=/);
    await viendo.getByRole('button', { name: 'Ver todas' }).click();
    await expect(viendo).toHaveCount(0);
  });

  test('Tu cuenta trae el pase con tu saldo', async ({ page }) => {
    await visit(page, '/cuenta');
    await expect(page.getByRole('link', { name: /^Tu paquete: / })).toBeVisible();
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Día o Semana se recuerda (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('Semana, y al volver sigue en Semana', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      const guardado = page.waitForResponse((r) => r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Ver la semana' }).click();
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await guardado;
      await visit(page, '/');
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await revisarAccesibilidad(page);
      const deVuelta = page.waitForResponse((r) => r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Ver el día' }).click();
      await deVuelta;
    });
  });
}
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario`
Expected: FAIL: `/` con cuenta solo trae el título «Horario».

- [ ] **Step 2: El estado en la dirección.** Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-search-params.md` (la parte de `window.history.pushState` y `replaceState`: Next las refleja en `useSearchParams` sin pedir nada al servidor). Crear `src/components/alumna/horario/params.ts`:

```ts
'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

export type HorarioParam = 'dia' | 'vista' | 'coach';

/**
 * Lo que la alumna está viendo (el día, Día o Semana, la coach) vive en la dirección: `?dia=2026-12-03` (lectura 3).
 * Se cambia con history.replaceState, sin pedir nada al servidor; Next lo refleja en useSearchParams.
 */
export function useHorarioParam(name: HorarioParam): [string | null, (value: string | null) => void] {
  const params = useSearchParams();
  const set = useCallback(
    (value: string | null) => {
      const next = new URLSearchParams(window.location.search);
      if (value === null) next.delete(name);
      else next.set(name, value);
      const q = next.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
    },
    [name],
  );
  return [params.get(name), set];
}

/** El horario en el día y con el filtro que estaba: para regresar de Elegir lugar. */
export function horarioHref(dia: string, coach: string | null): string {
  const q = new URLSearchParams({ dia });
  if (coach) q.set('coach', coach);
  return `/?${q.toString()}`;
}
```

- [ ] **Step 3: La tira de días y Día o Semana.** Crear `src/components/alumna/horario/day-strip.tsx`:

```tsx
'use client';

import type { CSSProperties } from 'react';
import type { DayView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';

/**
 * La tira de días (`.dias` del diseño). El elegido en carbón, que pasa por tierra al tocarlo; un puntito si ese día
 * tiene clase suya. En celular se queda arriba al bajar.
 */
export function DayStrip({ days, selected, onSelect }: { days: DayView[]; selected: string; onSelect: (date: string) => void }) {
  return (
    <div
      role="group"
      aria-label="Días"
      style={{ '--n': days.length } as CSSProperties}
      className="sticky top-0 z-10 -mx-5 grid gap-2 bg-background px-5 py-2 [grid-template-columns:repeat(var(--n),minmax(0,1fr))] lg:static lg:m-0 lg:p-0"
    >
      {days.map((d) => {
        const on = d.date === selected;
        return (
          <button
            key={d.date}
            type="button"
            aria-pressed={on}
            aria-label={`${d.title}${d.mine ? ', tienes clase' : ''}`}
            onClick={() => onSelect(d.date)}
            className={cn(
              'flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-full bg-(--a-card) pt-2.5 pb-3 outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
              on && 'a-elige bg-ink text-background',
            )}
          >
            <i className={cn('text-[11px] leading-none font-semibold tracking-[.06em] not-italic', on ? 'opacity-85' : 'text-(--a-txt2)')}>{d.tag}</i>
            <b className="font-heading text-xl leading-tight font-normal">{d.day}</b>
            {d.mine ? <u aria-hidden className="size-1 rounded-full bg-current" /> : null}
          </button>
        );
      })}
    </div>
  );
}
```

Crear `src/components/alumna/horario/view-toggle.tsx`:

```tsx
'use client';

import { Rows3, Table2 } from 'lucide-react';
import type { ScheduleView } from '@/lib/alumna/preferencias';
import { cn } from '@/lib/utils';

const OPCIONES = [
  ['dia', 'Ver el día', Rows3],
  ['semana', 'Ver la semana', Table2],
] as const;

/** Día o Semana, solo con íconos (`.seg` de celular y `.pc-tabs.ti-iconos` de computadora). Lo elegido en arena. */
export function ViewToggle({ value, onChange, className }: { value: ScheduleView; onChange: (v: ScheduleView) => void; className?: string }) {
  return (
    <div role="group" aria-label="Cómo ver las clases" className={cn('inline-flex shrink-0 gap-0.5 rounded-full bg-(--a-card) p-1 lg:gap-1 lg:shadow-[inset_0_0_0_1px_rgb(44_44_44/0.08)]', className)}>
      {OPCIONES.map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={label}
          title={label}
          onClick={() => onChange(v)}
          className="grid size-10 place-items-center rounded-full text-(--a-txt2) outline-none transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-pressed:bg-(--a-sand) aria-pressed:text-ink motion-reduce:transition-none"
        >
          <Icon aria-hidden className="size-[18px]" strokeWidth={1.7} />
        </button>
      ))}
    </div>
  );
}
```

Si los íconos de `lucide-react` se llaman distinto en la versión del repo (`Rows3`, `Table2`), elegir los más parecidos a los del diseño (`lista` y `semana` en `IC` de `pantallas.js`).

- [ ] **Step 4: El filtro de coach.** Crear `src/components/alumna/horario/coach-filter.tsx`:

```tsx
'use client';

import { Check, ChevronDown, Users } from 'lucide-react';
import { useState } from 'react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { CoachView, DayView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';
import { useHorarioParam } from './params';

const cuantas = (days: DayView[], id: string) => days.reduce((n, d) => n + d.classes.filter((c) => c.coachId === id).length, 0);

/** Computadora: las caritas junto al título (`coachPc`, forma «junto»). Tocar la elegida quita el filtro. */
export function CoachCaritas({ coaches }: { coaches: CoachView[] }) {
  const [coach, setCoach] = useHorarioParam('coach');
  return (
    <div role="group" aria-label="Elegir coach" className="hidden items-center pl-1.5 lg:flex">
      {coaches.map((c) => {
        const on = c.id === coach;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            aria-label={on ? `${c.short}: quitar el filtro` : c.short}
            title={c.short}
            onClick={() => setCoach(on ? null : c.id)}
            className={cn('relative -ml-1.5 rounded-full outline-none transition-transform duration-300 ease-(--a-ease) hover:z-[2] hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none', on && 'z-[1]')}
          >
            <CoachAvatar coach={c} size="xs" className={on ? 'shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--ink)]' : 'shadow-[0_0_0_2px_var(--bg)]'} />
          </button>
        );
      })}
    </div>
  );
}

/**
 * Celular: el botón «Coach» de la cabecera (las caritas y «Coach», como el Horario de WAqhy…) y la hoja con la lista.
 * La hoja no está dibujada: se arma con las piezas de la línea (PENDIENTES-FABLE.md).
 */
export function CoachButton({ coaches, days, className }: { coaches: CoachView[]; days: DayView[]; className?: string }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const [open, setOpen] = useState(false);
  const elegida = coaches.find((c) => c.id === coach) ?? null;
  const elegir = (id: string | null) => {
    setCoach(id);
    setOpen(false);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={elegida ? `Coach: ${elegida.short}. Cambiar` : 'Elegir coach'}
        className={cn('inline-flex min-h-11 items-center gap-2 rounded-full bg-(--a-card) py-1.5 pr-3.5 pl-1.5 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink', className)}
      >
        <span aria-hidden className="flex">
          {(elegida ? [elegida] : coaches.slice(0, 3)).map((c, i) => (
            <CoachAvatar key={c.id} coach={c} size="xs" className={cn('size-8 shadow-[0_0_0_2px_var(--a-card)]', i > 0 && '-ml-2.5')} />
          ))}
        </span>
        {elegida ? elegida.short : 'Coach'}
        <ChevronDown aria-hidden className="size-4" strokeWidth={1.8} />
      </button>
      <ASheet open={open} onClose={() => setOpen(false)}>
        <ASheetHeader compact title="Elige tu coach." lead="Ves solo sus clases; las demás quedan atenuadas." />
        <ul className="flex flex-col">
          {[null, ...coaches].map((c) => {
            const on = (c?.id ?? null) === coach;
            const n = c ? cuantas(days, c.id) : 0;
            return (
              <li key={c?.id ?? 'todas'} className="not-first:border-t not-first:border-(--a-hair)">
                <button type="button" aria-pressed={on} onClick={() => elegir(c?.id ?? null)} className="flex min-h-16 w-full items-center gap-3.5 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ink">
                  {c ? (
                    <CoachAvatar coach={c} size="xs" className="size-11" />
                  ) : (
                    <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-sand)">
                      <Users className="size-5" strokeWidth={1.6} />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="font-medium">{c ? c.short : 'Todas las coaches'}</b>
                    <span className="text-sm text-(--a-txt2)">{c ? `${n} ${n === 1 ? 'clase' : 'clases'} esta semana` : 'El horario completo'}</span>
                  </span>
                  {on ? <Check aria-hidden className="size-5" strokeWidth={2} /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </ASheet>
    </>
  );
}

/** «Solo las clases de Mary Tere. Ver todas.» (`.pc-viendo`). */
export function CoachViendo({ coaches }: { coaches: CoachView[] }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const elegida = coaches.find((c) => c.id === coach);
  if (!elegida) return null;
  return (
    <p role="status" className="-my-2 flex flex-wrap items-center gap-2 text-sm text-(--a-txt2)">
      <Users aria-hidden className="size-4 text-ink" strokeWidth={1.6} />
      <span>
        Solo las clases de <b className="font-medium text-ink">{elegida.short}</b>.
      </span>
      <ATextLink onClick={() => setCoach(null)} className="ml-1 text-sm">
        Ver todas
      </ATextLink>
    </p>
  );
}
```

- [ ] **Step 5: Las clases de un día.** Crear `src/components/alumna/horario/day-list.tsx`:

```tsx
'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import type { ClassView, CoachView, DayView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

function Estado({ c }: { c: ClassView }) {
  const acento = c.state === 'ultimo' || c.state === 'mia';
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap text-(--a-txt2)', acento && 'font-medium text-em')}>
      {c.state === 'mia' ? <Check aria-hidden className="size-3.5" strokeWidth={2} /> : null}
      {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
      {c.label}
    </span>
  );
}

/**
 * Una clase. Celular: su tarjeta (`.cl`) con la foto, la hora, «con Mary Tere» y su estado a la derecha.
 * Computadora: un renglón (`.pc-f`) con la hora, la foto, la coach con su estado y «Reservar». Es el mismo
 * marcado: en computadora el bloque de la hora se deshace (`lg:contents`) y sus piezas quedan en fila.
 */
function ClaseRow({ c, coach, href, selected, dimmed }: { c: ClassView; coach: CoachView; href: string; selected: boolean; dimmed: boolean }) {
  const reservable = (c.state === 'libre' || c.state === 'ultimo') && !dimmed;
  const apagada = c.state === 'llena' || c.state === 'paso' || c.state === 'cerrada';
  const body = (
    <>
      <CoachAvatar coach={coach} size="m" className="lg:hidden" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:contents">
        <Hora time={c.time} className="lg:min-w-32" />
        <span className="truncate text-sm text-(--a-txt2) lg:hidden">con {coach.short}</span>
      </span>
      <CoachAvatar coach={coach} size="s" className="hidden lg:grid" />
      <span className="hidden min-w-0 flex-1 flex-col gap-0.5 lg:flex">
        <b className="truncate font-medium">con {coach.short}</b>
        <Estado c={c} />
      </span>
      <span className="shrink-0 lg:hidden">
        <Estado c={c} />
      </span>
      {reservable ? (
        <span aria-hidden className={cn(aButton({ variant: selected ? 'primary' : 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex')}>
          {selected ? 'Elegida' : 'Reservar'}
        </span>
      ) : null}
    </>
  );
  const cls = cn(
    'flex items-center gap-3 rounded-[24px] bg-(--a-card) px-4 py-2.5 shadow-(--a-card-shadow)',
    'lg:min-h-[73px] lg:gap-4 lg:rounded-none lg:bg-transparent lg:px-0 lg:shadow-none lg:not-first:border-t lg:not-first:border-(--a-hair)',
    apagada && 'opacity-50 shadow-none lg:opacity-100 lg:[&>*]:opacity-45',
    dimmed && 'opacity-[.26] lg:opacity-[.26]',
    selected && 'lg:-mx-3 lg:rounded-[16px] lg:border-transparent lg:px-3 lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
  );
  if (!reservable) return <div className={cls}>{body}</div>;
  return (
    <Link
      href={href}
      aria-label={`${timeLabel(c.time)} con ${coach.short}, ${c.label}. Reservar`}
      className={cn(cls, 'outline-none transition-transform duration-300 ease-(--a-ease) hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink lg:hover:translate-y-0 motion-reduce:transition-none')}
    >
      {body}
    </Link>
  );
}

type Props = { day: DayView; coaches: CoachView[]; coach: string | null; href: (classId: string) => string; selectedId?: string };

/** Las clases de un día, por turno (`.turno` y `.pc-l`). Con filtro, las de otras coaches quedan atenuadas. */
export function DayList({ day, coaches, coach, href, selectedId }: Props) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const turnos = (['manana', 'tarde'] as const).map((t) => ({ t, classes: day.classes.filter((c) => c.turno === t) })).filter((x) => x.classes.length > 0);
  return (
    <div className="flex flex-col gap-6">
      {turnos.map(({ t, classes }) => (
        <section key={t} aria-labelledby={`turno-${t}`} className="flex flex-col gap-3">
          <p id={`turno-${t}`} className={ET}>
            {t === 'manana' ? 'Mañana' : 'Tarde'}
          </p>
          <div className="flex flex-col gap-3 lg:gap-0 lg:rounded-[24px] lg:bg-(--a-card) lg:px-5 lg:py-1.5 lg:shadow-(--a-card-shadow)">
            {classes.map((c) => {
              const quien = byId.get(c.coachId);
              if (!quien) return null;
              return <ClaseRow key={c.id} c={c} coach={quien} href={href(c.id)} selected={c.id === selectedId} dimmed={!!coach && c.coachId !== coach && c.state !== 'mia'} />;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
```

- [ ] **Step 6: La semana.** Crear `src/components/alumna/horario/week-grid.tsx`:

```tsx
'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { Fragment, type CSSProperties } from 'react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import type { ClassView, CoachView, DayView, Horario } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/** La primera columna es de las horas: 30 px en celular y 64 en computadora; luego un día por columna. */
const COLS = 'grid items-center gap-1.5 [grid-template-columns:30px_repeat(var(--n),minmax(0,1fr))] lg:gap-2 lg:[grid-template-columns:64px_repeat(var(--n),minmax(0,1fr))]';
const CELDA = 'flex h-11 flex-col items-center justify-center gap-[3px] rounded-[12px] font-heading text-base leading-none lg:flex-row lg:gap-1.5 lg:font-sans lg:text-[13px] lg:whitespace-nowrap';

function HoraCelda({ time }: { time: string }) {
  const [h, m] = time.split(':').map(Number);
  const h12 = h % 12 || 12;
  const mm = String(m).padStart(2, '0');
  return (
    <span className="font-heading text-[15px] leading-[1.1] lg:text-[17px] lg:whitespace-nowrap">
      <span className="lg:hidden">{m ? `${h12}:${mm}` : h12}</span>
      <span className="hidden lg:inline">
        {h12}:{mm}
      </span>
      <small className="block font-sans text-[9px] font-semibold tracking-[.06em] text-(--a-txt2) lg:ml-[3px] lg:inline lg:text-[10px]">{h < 12 ? 'AM' : 'PM'}</small>
    </span>
  );
}

/** La coach de ese turno ese día. Si son varias (lectura 8), sus caritas juntas y sin nombre. */
function CoachCelda({ coaches, dimmed }: { coaches: CoachView[]; dimmed: boolean }) {
  if (coaches.length === 0) return <span />;
  return (
    <span className={cn('flex min-w-0 flex-col items-center gap-0.5', dimmed && 'opacity-[.26]')}>
      {coaches.length === 1 ? (
        <>
          <CoachAvatar coach={coaches[0]} size="s" />
          <small className="max-w-full truncate text-[10px] leading-[1.2] text-(--a-txt2) lg:text-xs">{coaches[0].first}</small>
        </>
      ) : (
        <span className="flex">
          {coaches.slice(0, 2).map((c, i) => (
            <CoachAvatar key={c.id} coach={c} size="s" className={cn(i > 0 && '-ml-3')} />
          ))}
        </span>
      )}
    </span>
  );
}

function Celda({ day, c, quien, coach, href, selected }: { day: DayView; c: ClassView | undefined; quien: CoachView | undefined; coach: string | null; href: (id: string) => string; selected: boolean }) {
  if (!c) return <span aria-hidden className="h-11" />;
  const nombre = `${day.title}, ${timeLabel(c.time)}${quien ? ` con ${quien.short}` : ''}`;
  if (coach !== null && c.coachId !== coach && c.state !== 'mia') {
    return (
      <span aria-hidden className={cn(CELDA, 'opacity-[.26]')}>
        <span className="lg:hidden">{c.free || '–'}</span>
        <span className="hidden lg:inline">{c.free ? `${c.free} lugares` : c.label}</span>
      </span>
    );
  }
  if (c.state === 'mia') {
    return (
      <span className={cn(CELDA, 'bg-em text-background lg:font-medium')}>
        <Check aria-hidden className="size-4 lg:size-3.5" strokeWidth={2.2} />
        <span aria-hidden className="hidden lg:inline">
          Tuya
        </span>
        <span className="sr-only">{`${nombre}, ${c.label}`}</span>
      </span>
    );
  }
  if (c.state === 'libre' || c.state === 'ultimo') {
    return (
      <Link
        href={href(c.id)}
        aria-label={`${nombre}, ${c.label.toLowerCase()}. Reservar`}
        className={cn(
          CELDA,
          'bg-background outline-none transition-colors duration-300 hover:bg-ink hover:text-background focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
          c.state === 'ultimo' && 'lg:font-medium lg:text-em',
          selected && 'lg:bg-(--a-card) lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        )}
      >
        <span aria-hidden className="lg:hidden">
          {c.free}
        </span>
        {c.state === 'ultimo' ? <i aria-hidden className="size-[5px] rounded-full bg-em" /> : null}
        <span aria-hidden className="hidden lg:inline">
          {c.state === 'ultimo' ? 'Último' : `${c.free} lugares`}
        </span>
      </Link>
    );
  }
  return (
    <span className={cn(CELDA, 'bg-background text-ink/35 lg:bg-transparent lg:text-ink/40')}>
      <span aria-hidden className="lg:hidden">
        –
      </span>
      <span aria-hidden className="hidden lg:inline">
        {c.label}
      </span>
      <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}`}</span>
    </span>
  );
}

type Props = { horario: Horario; coach: string | null; href: (classId: string) => string; selectedId?: string };

/** La semana completa (`.sem` de celular, `rejaPc` de computadora): días arriba, la coach de cada turno y las horas a un lado. */
export function WeekGrid({ horario, coach, href, selectedId }: Props) {
  const { days } = horario;
  const byId = new Map(horario.coaches.map((c) => [c.id, c]));
  const style = { '--n': days.length } as CSSProperties;
  const turnos = (['manana', 'tarde'] as const)
    .map((t) => ({ t, horas: [...new Set(days.flatMap((d) => d.classes.filter((c) => c.turno === t).map((c) => c.time)))].sort() }))
    .filter((x) => x.horas.length > 0);
  return (
    <section aria-label="Las clases de la semana" className="flex flex-col gap-2.5 rounded-[24px] bg-(--a-card) p-3 shadow-(--a-card-shadow) lg:gap-3 lg:px-4 lg:py-5">
      <div className={COLS} style={style}>
        <span />
        {days.map((d) => (
          <span key={d.date} className={cn('flex flex-col items-center gap-px lg:gap-0.5', d.tag === 'HOY' && 'text-em')}>
            <i className={cn('text-[10px] font-semibold tracking-[.06em] not-italic lg:text-[11px] lg:tracking-[.08em]', d.tag !== 'HOY' && 'text-(--a-txt2)')}>{d.tag}</i>
            <b className="font-heading text-base font-normal lg:text-xl">{d.day}</b>
          </span>
        ))}
      </div>
      {turnos.map(({ t, horas }, ti) => (
        <Fragment key={t}>
          {ti > 0 ? <div aria-hidden className="h-px bg-(--a-hair)" /> : null}
          <div className={COLS} style={style}>
            <span />
            {days.map((d) => {
              const ids = [...new Set(d.classes.filter((c) => c.turno === t).map((c) => c.coachId))];
              const quienes = ids.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
              return <CoachCelda key={d.date} coaches={quienes} dimmed={coach !== null && !ids.includes(coach)} />;
            })}
            {horas.map((time) => (
              <Fragment key={time}>
                <HoraCelda time={time} />
                {days.map((d) => {
                  const c = d.classes.find((x) => x.time === time);
                  return <Celda key={d.date} day={d} c={c} quien={c ? byId.get(c.coachId) : undefined} coach={coach} href={href} selected={!!c && c.id === selectedId} />;
                })}
              </Fragment>
            ))}
          </div>
        </Fragment>
      ))}
      <div aria-hidden className="h-px bg-(--a-hair) lg:hidden" />
      <p className="text-xs leading-[1.4] text-(--a-txt2) lg:hidden">Toca una clase para apartar tu lugar. El número dice cuántos lugares quedan; con punto, es el último.</p>
    </section>
  );
}
```

- [ ] **Step 7: La vista del horario.** Crear `src/components/alumna/horario/horario-view.tsx`:

```tsx
'use client';

import { saveScheduleViewAction } from '@/app/alumna/_acciones/horario';
import type { DayView, Horario } from '@/lib/alumna/horario';
import type { ScheduleView } from '@/lib/alumna/preferencias';
import { cn } from '@/lib/utils';
import { CoachCaritas, CoachViendo } from './coach-filter';
import { DayList } from './day-list';
import { DayStrip } from './day-strip';
import { useHorarioParam } from './params';
import { ViewToggle } from './view-toggle';
import { WeekGrid } from './week-grid';

type Props = {
  horario: Horario;
  /** Con cuenta, tocar una clase lleva a Elegir lugar; sin cuenta, a Entrar y de ahí a esa clase. */
  cuenta: boolean;
  /** Con qué vista abre si la dirección no dice otra. null: por día en celular y por semana en computadora (lectura 2). */
  vista: ScheduleView | null;
  /** El día que abre si la dirección no dice otro (Elegir lugar abre en el día de su clase). */
  dia?: string;
  /** La clase abierta en Elegir lugar: va marcada. */
  selectedId?: string;
  /** Con cuenta el título es h1; dentro de la vitrina (sin cuenta), h2. */
  level: 1 | 2;
};

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

/** El horario (spec, sección 5): Día o Semana, el día elegido y el filtro de coach, todo en la dirección. */
export function HorarioView({ horario, cuenta, vista: inicial, dia, selectedId, level }: Props) {
  const [vistaParam, setVista] = useHorarioParam('vista');
  const [diaParam, setDia] = useHorarioParam('dia');
  const [coach] = useHorarioParam('coach');
  const vista: ScheduleView | null = vistaParam === 'dia' || vistaParam === 'semana' ? vistaParam : inicial;
  const day: DayView | undefined = horario.days.find((d) => d.date === (diaParam ?? dia)) ?? horario.days[0];
  const H = level === 1 ? 'h1' : 'h2';

  if (!day) {
    return (
      <div className="flex flex-col gap-3">
        <H className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</H>
        <p className="text-(--a-txt2)">Por ahora no hay clases en el horario. Vuelve pronto.</p>
      </div>
    );
  }

  const cambiar = (v: ScheduleView) => {
    setVista(v);
    if (cuenta) void saveScheduleViewAction(v).catch(() => undefined);
  };
  const href = (classId: string) => {
    const destino = `/clase/${classId}${coach ? `?coach=${coach}` : ''}`;
    return cuenta ? destino : `/entrar?volver=${encodeURIComponent(destino)}`;
  };

  const titulo = (v: ScheduleView) => {
    const t = v === 'semana' ? horario.week : { eyebrow: day.month, title: day.title };
    return (
      <div className="flex items-end justify-between gap-4 lg:gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <p className={ET}>
            <span className="lg:hidden">{t.eyebrow}</span>
            <span className="hidden lg:inline">{horario.range}</span>
          </p>
          <H className={cn('font-heading text-[27px] leading-[1.1] tracking-[-0.025em]', level === 2 && 'lg:text-[28px] lg:tracking-normal')}>
            <span className="lg:hidden">{t.title}</span>
            <span className="hidden lg:inline">Horario</span>
          </H>
        </div>
        <div className="flex shrink-0 items-center gap-5">
          <CoachCaritas coaches={horario.coaches} />
          <ViewToggle value={v} onChange={cambiar} />
        </div>
      </div>
    );
  };
  const porDia = (
    <>
      <DayStrip days={horario.days} selected={day.date} onSelect={setDia} />
      <DayList day={day} coaches={horario.coaches} coach={coach} href={href} selectedId={selectedId} />
    </>
  );
  const porSemana = <WeekGrid horario={horario} coach={coach} href={href} selectedId={selectedId} />;

  if (vista) {
    return (
      <div className="flex flex-col gap-6">
        {titulo(vista)}
        <CoachViendo coaches={horario.coaches} />
        {vista === 'dia' ? porDia : porSemana}
      </div>
    );
  }
  // Sin cuenta y sin elección: por día en celular y por semana en computadora.
  return (
    <>
      <div className="flex flex-col gap-6 lg:hidden">
        {titulo('dia')}
        <CoachViendo coaches={horario.coaches} />
        {porDia}
      </div>
      <div className="hidden flex-col gap-6 lg:flex">
        {titulo('semana')}
        <CoachViendo coaches={horario.coaches} />
        {porSemana}
      </div>
    </>
  );
}
```

- [ ] **Step 8: La columna derecha.** **⚑ Fable (viernes)**: si la primera pasada ya dibujó la columna derecha, se sigue ese dibujo. Crear `src/app/alumna/(app)/rail-inicio.tsx`:

```tsx
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { aTextLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { dayParts } from '@/lib/alumna/horario';
import { caminoTexto, loadRail } from '@/lib/alumna/rail';
import { studioDate } from '@/lib/booking/time';
import { greetingFor } from '@/lib/greeting';
import { cn } from '@/lib/utils';

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

/** La columna derecha del horario con cuenta, en computadora (`railPc`; lectura 16). */
export async function RailInicio({ alumna, now }: { alumna: { id: string; name: string }; now: Date }) {
  const rail = await loadRail(db, alumna.id, now);
  const today = studioDate(now);
  const p = rail.proxima;
  return (
    <>
      <header className="flex flex-col gap-2">
        <p className={ET}>{dayParts(today, today).long}</p>
        <h2 className="font-heading text-[28px] leading-[1.1]">
          {greetingFor(now)}, {alumna.name}.
        </h2>
      </header>
      <section aria-labelledby="rail-proxima" className="flex flex-col gap-3.5 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)">
        <p id="rail-proxima" className={ET}>
          Tu próxima clase
        </p>
        {p ? (
          <>
            <div className="flex items-center gap-4">
              <CoachAvatar coach={p.coach} size="l" />
              <span className="flex min-w-0 flex-col gap-0.5">
                <Hora time={p.time} />
                <b className="font-medium">{p.day.title}</b>
                <span className="text-sm text-(--a-txt2)">
                  Con {p.coach.short} · reformer {p.reformer}
                </span>
              </span>
            </div>
            <Link href="/mis-clases" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'self-start px-4')}>
              Ver mi reserva
            </Link>
          </>
        ) : (
          <p className="text-(--a-txt2)">Aún no tienes clases reservadas. Elige una hora y aparta tu lugar.</p>
        )}
      </section>
      {rail.mas > 0 ? (
        <div className="-mt-2 flex items-center justify-between gap-3 text-sm text-(--a-txt2)">
          <span>
            <b className="font-medium text-ink">
              {rail.mas} {rail.mas === 1 ? 'clase más' : 'clases más'}
            </b>{' '}
            esta semana
          </span>
          <Link href="/mis-clases" className={cn(aTextLink, 'text-sm')}>
            <span>Ver mis clases</span>
          </Link>
        </div>
      ) : null}
      <section aria-labelledby="rail-camino" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <p id="rail-camino" className={ET}>
            Tu camino
          </p>
          <span className="text-sm text-(--a-txt2)">
            {rail.tomadas} {rail.tomadas === 1 ? 'clase' : 'clases'}
          </span>
        </div>
        <ol aria-label="Tus metas" className="flex items-center gap-1.5">
          {rail.metas.map((m, i) => (
            <li key={m} className="contents">
              {i > 0 ? <i aria-hidden className="h-px flex-1 bg-ink/20" /> : null}
              <b className={cn('grid size-9 shrink-0 place-items-center rounded-full font-heading text-[13px] font-normal shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)]', rail.tomadas >= m && 'bg-ink text-background shadow-none')}>
                {m}
                <span className="sr-only">{rail.tomadas >= m ? ', lograda' : ''}</span>
              </b>
            </li>
          ))}
        </ol>
        <p className="text-sm text-(--a-txt2)">{caminoTexto(rail.tomadas, rail.metas)}</p>
      </section>
      {/* El 3 pone aquí «Comprar paquete» y «Regalar clases» (renglones 9 y 10 de computadora: `railPc`, abajo «los dos»). */}
    </>
  );
}
```

El diseño no dibuja una meta lograda en la columna: va en carbón (`PENDIENTES-FABLE.md`).

- [ ] **Step 9: El horario con cuenta, el saldo y el pase.** Crear `src/app/alumna/(app)/horario-con-cuenta.tsx`:

```tsx
import type { ReactNode } from 'react';
import { CoachButton } from '@/components/alumna/horario/coach-filter';
import { HorarioView } from '@/components/alumna/horario/horario-view';
import { Marca } from '@/components/alumna/marca';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadHorario } from '@/lib/alumna/horario';
import { readPreferences } from '@/lib/alumna/preferencias';
import { RailInicio } from './rail-inicio';

type Props = {
  alumna: { id: string; name: string };
  /** La columna derecha en computadora. Sin ella, la de inicio (saludo, tu próxima clase y Tu camino). */
  rail?: ReactNode;
  /** Lo que va encima: la hoja de Elegir lugar en celular, el aviso de «sin clases», la reserva hecha. */
  overlay?: ReactNode;
  /** El nombre de la columna derecha para el lector de pantalla. */
  railLabel?: string;
  /** El día que abre (el de la clase, en Elegir lugar). */
  dia?: string;
  selectedId?: string;
};

/**
 * El horario con cuenta (renglones 9 y 10 de computadora; Horario de WAqhy…). Lo usan `/`, `/clase/[id]` y
 * `/clase/[id]/hecha`. En celular la columna derecha no sale: en el diseño no existe.
 */
export async function HorarioConCuenta({ alumna, rail, railLabel = 'Tu día', overlay, dia, selectedId }: Props) {
  const now = new Date();
  const [horario, prefs] = await Promise.all([loadHorario(db, alumna.id, now), readPreferences(db, alumna.id)]);
  return (
    <AppColumns rail={rail ?? <RailInicio alumna={alumna} now={now} />} railLabel={railLabel} railDesktopOnly>
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <Marca />
        <CoachButton coaches={horario.coaches} days={horario.days} />
      </div>
      <HorarioView horario={horario} cuenta vista={prefs.scheduleView ?? 'dia'} dia={dia} selectedId={selectedId} level={1} />
      {overlay}
    </AppColumns>
  );
}
```

**`AppColumns` (del 2b, `src/components/alumna/shell.tsx`) recibe dos props nuevas** (pendiente del 2b, «Para los paquetes siguientes»: la columna derecha necesita su `aria-label`):

- la firma pasa a `export function AppColumns({ children, rail, railLabel, railDesktopOnly = false }: { children: ReactNode; rail?: ReactNode; /** El nombre de la columna derecha para el lector de pantalla («Tu día», «Tu reserva»). */ railLabel?: string; /** Sin columna derecha en celular (el horario: en el diseño no existe). */ railDesktopOnly?: boolean })`;
- el `<aside>` lleva `aria-label={railLabel}` y, con `railDesktopOnly`, su `flex` pasa a `hidden lg:flex` (con `cn(...)`). Así en celular no queda una región vacía con nombre.

Lo que ya usa `AppColumns` sin esas props no cambia.

En `src/app/alumna/(app)/page.tsx` (del 2b), cambiar el `return` de la alumna con cuenta (el que trae `<AppColumns>` con el título «Horario») por:

```tsx
  return <HorarioConCuenta alumna={alumna} />;
```

con el import `import { HorarioConCuenta } from './horario-con-cuenta';`, y quitar el import de `AppColumns` si ya no se usa. El caso sin cuenta (la `Vitrina`) se queda como está hasta la tarea 11.

En `src/app/alumna/(app)/layout.tsx` (del 2b), agregar los imports:

```tsx
import { SaldoCard } from '@/components/alumna/saldo-card';
import { db } from '@/db';
import { loadSaldo, saldoTexto } from '@/lib/alumna/saldo';
```

y en el `return` de la alumna con cuenta **solo agregar `pass`** al `AlumnaShell`. `RefreshAlumnaSession` se queda donde está: es lo que renueva la cookie de 90 días (plan del 2b, «Avance de la ejecución», T7) y la prueba «al abrir la app se renueva su sesión» de `armazon.alumna.ts` lo revisa. Queda así:

```tsx
  const saldo = saldoTexto(await loadSaldo(db, alumna.id, new Date()));
  return (
    <>
      {/* Renueva la cookie de 90 días una vez por carga (getAlumna no puede: corre en el servidor sin escribir cookies). */}
      <RefreshAlumnaSession />
      <AlumnaShell alumna={{ name: alumna.name, lastName: alumna.lastName }} pass={<SaldoCard texto={saldo} />}>
        {children}
      </AlumnaShell>
    </>
  );
```

Si el 2b dejó en ese `return` algo más que no está aquí, se conserva: este paso solo agrega `pass`.

En `src/app/alumna/(app)/cuenta/page.tsx` (del 2b) — **⚑ Fable (viernes):** Tu cuenta es pantalla compartida; si ya está su dibujo, el pase lo sigue —, agregar los imports:

```tsx
import { SaldoCard } from '@/components/alumna/saldo-card';
import { loadSaldo, saldoTexto } from '@/lib/alumna/saldo';
```

después de `const alumna = await requireAlumna();`:

```tsx
  const pase = saldoTexto(await loadSaldo(db, alumna.id, new Date()));
```

y cambiar el comentario `{/* El pase «Tu paquete» va aquí (lo pone el 2c). */}` por:

```tsx
      {/* El pase «Tu paquete» (cuenta de cel2): la tarjeta del saldo, que lleva a Mis clases (2d). */}
      <Link href="/mis-clases" aria-label={`Tu paquete: ${pase.big} ${pase.title}, ${pase.sub}. Ver mi paquete`} className="rounded-[20px] outline-none focus-visible:ring-2 focus-visible:ring-ink">
        <SaldoCard texto={pase} className="shadow-(--a-card-shadow)" />
      </Link>
```

- [ ] **Step 10: Las pruebas del 2b que esperan «Horario».** Con la lectura 19, en celular el título es el día. Buscar todas: `grep -n "name: 'Horario'" tests/e2e/*.alumna.ts`. Hoy son `armazon.alumna.ts` (una vez) y `entrar.alumna.ts` (dos, al terminar la primera vez y al saltar Conócete); las tareas 13 a 15 del 2b pueden haber agregado más. En cada una, cambiar `await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();` por:

```ts
    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
```

`alumna.setup.ts` también espera «Horario», pero corre a 1280 px (computadora): ahí no cambia.

- [ ] **Step 11: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario armazon cuenta entrar`
Expected: PASS. `horario`: 3 pruebas por ancho más la de Día o Semana de cada ancho (la del otro ancho sale como saltada). En `armazon`, también «al abrir la app se renueva su sesión de 90 días».

Si la revisión de accesibilidad marca algo, se corrige en la pieza; no se quita la revisión.

- [ ] **Step 12: Mirar las pantallas.** `P dev`, entrar por `http://reservas.localhost:3000` con una alumna con paquete (`P reservas:paquete --correo … --paquete 12` y `P reservas:cargar` si la base local no tiene horario) y comparar:

- a 1440 px, contra `compu-dia.png`, `compu-semana.png` y `compu-dia-mt.png` (el diseño mide 1280 × 800: se comparan las piezas, no la página): la tira (6 × 90 px, el día en carbón), el renglón de 73 px con la hora de 30 px y la foto en arco de 30 × 40, «Reservar» de contorno de 112 px, el cuadro con celdas de 44 px y radio 12, las caritas de 36 px, la columna de 372 px con su saludo de 28 px y la tarjeta del saldo en el menú (número de 38 px). Los valores exactos están en `estilos-calculados.json` (`compu-dia`, `compu-semana`, `compu-dia-mt`);
- a 390 px, contra `celular-horario-dia.png` y `celular-horario-semana.png`: el título de 27 px, la tira pegada arriba al bajar, la tarjeta de clase de 86 px con la foto de 48 × 64, el cuadro con celdas de 44 px.

Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 13: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 14: Commit.**

```bash
git add src/components/alumna/horario src/components/alumna/shell.tsx "src/app/alumna/(app)" tests/e2e/horario.alumna.ts tests/e2e/armazon.alumna.ts tests/e2e/entrar.alumna.ts
git commit -m "Alumnas: el horario con cuenta (día, semana y coach), la columna derecha y el saldo"
```

---

### Task 11: El horario sin cuenta y los precios

Renglón 1 de computadora (`compu-pub.png`) y el Horario sin cuenta de WAqhy… (`celular-horario-sin-cuenta.png`). El mismo horario va detrás de Entrar (`/entrar`).

- **Computadora:** el estudio en su columna (el marco del 2b) y el horario por semana; abajo, a todo lo ancho, «¿Primera vez en LÜMA?» en carbón, «Sin contratos, sin permanencia · Precios», las seis tarjetas en tira (crecen al pasar el cursor y las demás se apagan), las tres notas y el pie.
- **Celular:** la cabecera con «LÜMA», «Coach» y «Entrar»; el horario por día; abajo, «Precios · Elige tu plan» y las tarjetas de lado a lado.
- Tocar una clase lleva a Entrar y, al terminar, a esa clase (el 2b ya lo hace con `?volver=`). Los precios no se tocan (lectura 17).

**Files:**
- Create: `src/lib/alumna/estudio.ts`, `tests/alumna-estudio.test.ts`
- Create: `src/components/alumna/horario/precios.tsx`
- Create: `src/app/alumna/(app)/vitrina-horario.tsx`
- Modify: `src/app/alumna/(app)/page.tsx`
- Modify: `src/app/alumna/entrar/page.tsx` (del 2b)
- Test: `tests/e2e/horario.alumna.ts` (se amplía)

- [ ] **Step 1: Prueba de navegador, que falla.** En `tests/e2e/horario.alumna.ts`, agregar al final:

```ts
test.describe('El horario sin cuenta', () => {
  test('el horario, los precios y Entrar; tocar una clase lleva a Entrar', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: esComputadora(page) ? 'Precios' : 'Elige tu plan' })).toBeVisible();
    if (esComputadora(page)) {
      await expect(page.getByRole('region', { name: 'Las clases de la semana' })).toBeVisible();
      await expect(page.getByText('¿Primera vez en LÜMA?')).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
      await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(1).click();
    }
    await revisarAccesibilidad(page);
    await page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fclase%2F/);
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario`
Expected: FAIL en «El horario sin cuenta»: `/` sin cuenta todavía es solo el marco.

- [ ] **Step 2a: Lo que dura una clase y cuántas caben (deuda del 2b).** La vitrina y la franja de la clase muestra dejan de traer fijos «50 minutos» y «máximo 5 personas». Primero la prueba, en `tests/alumna-estudio.test.ts`, con la base de pruebas como las demás `tests/alumna-*.test.ts` (PGlite):

- con el horario de arranque (`reservas:cargar` o los datos de las pruebas): `minutos` es el `duration_minutes` de las horas activas (50) y `cupo` el número de reformers en uso;
- al poner un reformer `in_use = false`, `cupo` baja en uno;
- si las horas activas tienen duraciones distintas, sale la que más se repite (en empate, la menor);
- sin horas activas, `minutos` es 50; sin reformers en uso, `cupo` es 0.

Run: `P test tests/alumna-estudio.test.ts` → FAIL (no existe el módulo).

Después, `src/lib/alumna/estudio.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { reformer, scheduleSlot } from '@/db/schema';

export type Estudio = { /** Lo que dura una clase, en minutos. */ minutos: number; /** Cuántas personas caben: los reformers en uso. */ cupo: number };

/** Lo que la vitrina dice del estudio (`Vitrina`, `Precios`). Sale de las horas activas y de los reformers en uso, no de constantes. */
export async function loadEstudio(db: DbOrTx): Promise<Estudio> {
  const [slots, reformers] = await Promise.all([
    db.select({ minutos: scheduleSlot.durationMinutes }).from(scheduleSlot).where(eq(scheduleSlot.active, true)),
    db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)),
  ]);
  return { minutos: masComun(slots.map((s) => s.minutos)) ?? 50, cupo: reformers.length };
}

/** La que más se repite; en empate, la menor. */
function masComun(xs: number[]): number | null {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  let best: number | null = null;
  for (const [x, c] of n) if (best == null || c > n.get(best)! || (c === n.get(best)! && x < best)) best = x;
  return best;
}
```

Si `@/db/schema` no exporta `reformer` y `scheduleSlot` con esos nombres, tomarlos de `src/db/schema/booking.ts`.

Run: `P test tests/alumna-estudio.test.ts` → PASS.

- [ ] **Step 2: Los precios.** Crear `src/components/alumna/horario/precios.tsx`:

```tsx
import { Check } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { aInlineLink } from '@/components/alumna/text-link';
import type { Plan } from '@/lib/alumna/precios';
import { cn } from '@/lib/utils';

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

/**
 * Las tarjetas de precio (`tiraW` de computadora y `tarjeta` del carrusel de celular). En celular van de lado a lado;
 * en computadora, en tira de seis: al pasar el cursor una crece y las demás se apagan. No se tocan: comprar es del 3.
 * El recomendado va en carbón en computadora (en celular se cerró blanco, con su sello).
 */
export function PlanCards({ plans, className }: { plans: Plan[]; className?: string }) {
  return (
    <ul className={cn('a-crece flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pt-4 pb-2 [scrollbar-width:none]', className)}>
      {plans.map((p) => (
        <li
          key={p.id}
          className={cn(
            'relative flex w-[232px] shrink-0 snap-start flex-col rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:w-auto lg:rounded-[20px] lg:px-4 lg:pt-[22px] lg:pb-[18px]',
            p.recommended && 'lg:bg-ink lg:text-background lg:shadow-[0_8px_40px_rgb(44_44_44/0.25)]',
          )}
        >
          {p.recommended ? <span className="absolute -top-3 left-4 rounded-full bg-em px-4 py-1 text-xs leading-4 font-medium tracking-[.025em] text-white uppercase">Recomendado</span> : null}
          <p className={cn('mb-3 truncate text-[11px] leading-4 font-semibold tracking-[.12em] text-(--a-txt2) uppercase', p.recommended && 'lg:text-background/80')}>{p.name}</p>
          <span className="font-heading text-2xl leading-8 lg:text-[26px]">{p.price}</span>
          <p className={cn('mt-0.5 mb-4 text-sm text-(--a-txt2)', p.recommended && 'lg:text-background/80')}>{p.mi}</p>
          <div aria-hidden className={cn('mb-4 h-px bg-(--a-hair)', p.recommended && 'lg:bg-white/15')} />
          <ul className="flex flex-col gap-2">
            {p.lines.map((l) => (
              <li key={l} className={cn('flex items-start gap-2 text-[13px] leading-[1.35] text-(--a-txt2)', p.recommended && 'lg:text-background/80')}>
                <i aria-hidden className="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-em/15 text-em">
                  <Check className="size-2.5" strokeWidth={3} />
                </i>
                {l}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** «Antes de venir», «Si no puedes ir» y «Si viajas» (`.pc-3n`), con los valores de las reglas. */
export function TresNotas({ llega, cancelar, pausa, className }: { llega: number; cancelar: number; pausa: number; className?: string }) {
  const notas = [
    ['Antes de venir', `Llega ${llega} minutos antes y trae calcetas antiderrapantes y agua.`],
    ['Si no puedes ir', `Cancela o cambia tu clase sin costo hasta ${cancelar} horas antes.`],
    ['Si viajas', `Puedes congelar tu paquete hasta ${pausa} días.`],
  ];
  return (
    <div className={cn('grid gap-6 lg:grid-cols-3 lg:gap-8', className)}>
      {notas.map(([t, p]) => (
        <div key={t} className="flex flex-col gap-1">
          <b className="font-medium">{t}</b>
          <p className="text-sm text-(--a-txt2)">{p}</p>
        </div>
      ))}
    </div>
  );
}

type Props = { plans: Plan[]; trial: string | null; lugar: string; minutos: number; notas: { llega: number; cancelar: number; pausa: number } };

/** Abajo del horario sin cuenta (`pubPc`, abajo «como la cerrada», y el carrusel de celular). */
export function Precios({ plans, trial, lugar, minutos, notas }: Props) {
  return (
    <section aria-labelledby="precios" className="flex flex-col gap-3 pb-10 lg:gap-7 lg:px-10 lg:pt-10 lg:pb-[88px]">
      {trial ? (
        <div className="hidden items-center justify-between gap-6 rounded-[24px] bg-ink px-7 py-[22px] lg:flex">
          <div className="flex flex-col gap-1">
            <p className="font-heading text-xl leading-6 text-background">¿Primera vez en LÜMA?</p>
            <p className="text-background/80">Tu clase muestra cuesta {trial} y dura {minutos} minutos.</p>
          </div>
          <Link href="/entrar" className={cn(aButton(), 'border-transparent bg-background text-ink not-disabled:hover:bg-em not-disabled:hover:text-background')}>
            Registrarme y reservar
          </Link>
        </div>
      ) : null}
      <div className="flex flex-col gap-3 px-6 lg:gap-2 lg:px-0">
        <p className={ET}>
          <span className="lg:hidden">Precios</span>
          <span className="hidden lg:inline">Sin contratos, sin permanencia</span>
        </p>
        <h2 id="precios" className="font-heading text-[24px] leading-[1.1] lg:text-[28px]">
          <span className="lg:hidden">Elige tu plan</span>
          <span className="hidden lg:inline">Precios</span>
        </h2>
        <p className="text-(--a-txt2) lg:hidden">Paquetes flexibles que se adaptan a tu ritmo. Sin contratos, sin permanencia.</p>
      </div>
      {/* El 3 hace que se toquen y lleven a elegir plan (renglón 1 de computadora, `precioToca`). */}
      <PlanCards plans={plans} className="lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0 lg:pt-3.5" />
      <TresNotas {...notas} className="hidden lg:grid" />
      <div className="hidden justify-between gap-6 border-t border-ink/12 pt-5 text-sm text-(--a-txt2) lg:flex">
        <span>{lugar}</span>
        <span>
          ¿Ya eres alumna?{' '}
          <Link href="/entrar" className={aInlineLink}>
            Entra a tu cuenta
          </Link>
        </span>
      </div>
    </section>
  );
}
```

- [ ] **Step 3: El horario sin cuenta.** Crear `src/app/alumna/(app)/vitrina-horario.tsx`:

```tsx
import { CoachButton } from '@/components/alumna/horario/coach-filter';
import { HorarioView } from '@/components/alumna/horario/horario-view';
import { Precios } from '@/components/alumna/horario/precios';
import { Vitrina } from '@/components/alumna/vitrina';
import { db } from '@/db';
import { loadEstudio } from '@/lib/alumna/estudio';
import { loadHorario } from '@/lib/alumna/horario';
import { loadPlans, trialPrice } from '@/lib/alumna/precios';
import { getBookingRules } from '@/lib/booking/rules';
import { getSetting } from '@/lib/settings/service';

/** El horario sin cuenta (renglón 1 de computadora; Horario sin cuenta de WAqhy…). También va detrás de Entrar. */
export async function VitrinaHorario() {
  const now = new Date();
  const [rules, address] = await Promise.all([getBookingRules(db), getSetting(db, 'direccion')]);
  const [horario, plans, trial, estudio] = await Promise.all([loadHorario(db, null, now, { rules }), loadPlans(db, { trial: true }), trialPrice(db), loadEstudio(db)]);
  const ciudad = [address?.value?.ciudad, address?.value?.estado].filter(Boolean).join(', ');
  return (
    <Vitrina
      minutos={estudio.minutos}
      cupo={estudio.cupo}
      cabecera={<CoachButton coaches={horario.coaches} days={horario.days} className="lg:hidden" />}
      abajo={<Precios plans={plans} trial={trial} lugar={['LÜMA Pilates', ciudad].filter(Boolean).join(' · ')} minutos={estudio.minutos} notas={{ llega: rules.llegaMinutosAntes, cancelar: rules.cancelarHoras, pausa: rules.pausaDiasMax }} />}
    >
      <div className="flex flex-col gap-6 px-5 pt-2 pb-8 lg:p-0">
        <HorarioView horario={horario} cuenta={false} vista={null} level={2} />
      </div>
    </Vitrina>
  );
}
```

Si `getSetting(db, 'direccion')` devuelve otra forma, seguir la que usa `cuenta/page.tsx` del 2b.

En `src/app/alumna/(app)/page.tsx`, cambiar el caso sin cuenta (el `return` con `<Vitrina>` y el `h2` «Horario» oculto) por:

```tsx
  // Sin Bienvenida: de la web se llega directo al horario sin cuenta.
  if (!alumna) return <VitrinaHorario />;
```

con el import `import { VitrinaHorario } from './vitrina-horario';`, y quitar el import de `Vitrina`.

En `src/app/alumna/entrar/page.tsx` (del 2b), cambiar el `backdrop={<Vitrina>…</Vitrina>}` por `backdrop={<VitrinaHorario />}`, con el import `import { VitrinaHorario } from '../(app)/vitrina-horario';`, y quitar el de `Vitrina`.

- [ ] **Step 4: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario entrar`
Expected: PASS: `horario` y las de `entrar` del 2b, ahora con el horario completo detrás.

- [ ] **Step 5: Mirar las pantallas.** `P dev`, sin sesión, `http://reservas.localhost:3000`:

- a 1440 px contra `compu-pub.png` y `estilos-calculados.json` (`compu-pub`): la cabecera con «Entrar» de 45 px, el estudio de 284 px con su título de 34 px y la foto de 424 px de alto, el cuadro por semana, la franja de 98 px de alto, las seis tarjetas (radio 20, precio de 26 px, el recomendado en carbón con su sello tierra), las tres notas en tres columnas y el pie con su línea fina arriba; pasar el cursor por una tarjeta: crece y las demás se apagan;
- a 390 px contra `celular-horario-sin-cuenta.png`: la cabecera con «Coach» y «Entrar», el horario por día y las tarjetas de 232 px de lado a lado.

Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 6: Revisar y commit.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

```bash
git add src/lib/alumna/estudio.ts tests/alumna-estudio.test.ts src/components/alumna/horario/precios.tsx "src/app/alumna/(app)/vitrina-horario.tsx" "src/app/alumna/(app)/page.tsx" src/app/alumna/entrar/page.tsx tests/e2e/horario.alumna.ts
git commit -m "Alumnas: el horario sin cuenta con los precios, también detrás de Entrar"
```

---

### Task 12: Elegir lugar

Renglón 11 de computadora (`compu-lugar.png`: la columna derecha se vuelve «Tu reserva» y la clase queda marcada en el horario) y Elegir lugar de WAqhy… (`celular-elegir-lugar.png`: hoja que sube sobre el horario). Dirección: `/clase/[id]`. Sin cuenta, primero Entrar y de regreso aquí.

- Arriba (hoja): «Hoy 30 · 10:00 AM», «Elige tu lugar.», la ✕; la coach con su foto y «50 min». (Columna): «Tu reserva · Cerrar», la foto de la coach, «Hoy · lunes 30», la hora, «Con Mary Tere · 50 minutos» y «Elige tu lugar».
- El salón con el sugerido elegido; la nota con el reloj; «Reservar el lugar 3» y abajo «Usa 1 de tus 8 clases».
- Sin clase para esa fecha: el botón apagado, la frase y, si toca, «Ver paquetes» (`celular-sin-clases-despues.png`, `compu-despues.png`; lectura 9). El aviso al centro de la primera vez es la tarea 14.
- Ya no se puede reservar: la razón y «Ver el horario» (lectura 11).
- Lugar tomado: la pieza de aviso hasta el dibujo de Fable (lectura 10; tarea 16). Si era el último lugar, «Esta clase está llena.». Su prueba de navegador va aquí; la tarea 16 solo cambia cómo se ve.
- Con sesión y un paso pendiente de la primera vez, Entrar también regresa a la clase: el proxy pasa la ruta pedida y el layout arma el `volver` (pendiente que dejó el 2b en «Para planes siguientes»).

**⚑ Fable (viernes):** en computadora Elegir lugar vive en la columna derecha del armazón, que entra en la primera pasada de pantallas compartidas (`PENDIENTES-FABLE.md`, sección 3). Si ese dibujo cambia la columna, se ajustan los steps 3 y 4 (`LugarRail`); la hoja de celular (`LugarSheet`) no está en esa pasada.

**Files:**
- Create: `src/components/alumna/reservar/lugar-panel.tsx`
- Create: `src/components/alumna/reservar/lugar-sheet.tsx`
- Create: `src/app/alumna/(app)/clase/[id]/page.tsx`
- Modify: `src/proxy.ts`, `src/lib/alumna/host.ts`, `src/app/alumna/(app)/layout.tsx` (del 2b)
- Test: `tests/e2e/reservar.alumna.ts`

- [ ] **Step 1: Pruebas de navegador, que fallan.** Crear `tests/e2e/reservar.alumna.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, NUNCA, abrirUnaClase, correoDe, escribirCodigo, esComputadora, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

/** Elegir lugar: la hoja en celular, la columna derecha («Tu reserva») en computadora. */
const panel = (page: Page) => (esComputadora(page) ? page.getByRole('region', { name: 'Tu reserva' }) : page.getByRole('dialog'));

test.describe('Elegir lugar', () => {
  test.use({ storageState: ALUMNA });

  test('abre con el sugerido; se elige otro y se reserva', async ({ page }) => {
    await visit(page, '/');
    // Cada ancho reserva un día distinto: Sofía no puede tener dos lugares en la misma clase.
    await abrirUnaClase(page, esComputadora(page) ? 2 : 1);
    const p = panel(page);
    await expect(p.getByRole('heading', { name: /Elige tu lugar/ })).toBeVisible();
    await expect(p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { pressed: true })).toHaveCount(1);
    await revisarAccesibilidad(page);
    const libre = p.getByRole('button', { name: /, libre$/ }).first();
    const n = (await libre.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];
    await libre.click();
    await expect(p.getByRole('button', { name: `Reformer ${n}, el tuyo` })).toBeVisible();
    await p.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
    await expect(page).toHaveURL(/\/clase\/[0-9a-f-]{36}\/hecha$/);
  });

  test('cerrar regresa al horario, en ese día', async ({ page }) => {
    await visit(page, '/');
    await abrirUnaClase(page, 3);
    if (esComputadora(page)) await panel(page).getByRole('link', { name: 'Cerrar' }).click();
    else await panel(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/\?dia=\d{4}-\d{2}-\d{2}/);
  });
});

test.describe('Quien nunca ha tenido paquete', () => {
  test.use({ storageState: NUNCA });

  test('llega a Elegir lugar con el botón apagado y «Todavía no tienes clases.»', async ({ page }) => {
    await visit(page, '/');
    await abrirUnaClase(page);
    const p = panel(page);
    await expect(p.getByRole('button', { name: /Reservar el lugar/ })).toBeDisabled();
    await expect(p.getByText('Todavía no tienes clases.')).toBeVisible();
    await expect(p.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

// Lugar tomado (lectura 10). Cómo se ve lo cambia la tarea 16 con el dibujo de Fable; lo que hace se prueba desde aquí.
// Va antes de «La primera reserva» (tarea 13): Nueva pierde el lugar y no reserva, así que su primera reserva sigue pendiente.
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Lugar tomado (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('si alguien le gana el lugar mientras confirma, elige otro', async ({ page, browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      // Un día distinto por ancho: Sofía toma el lugar en los dos y no puede tener dos lugares en la misma clase.
      // Sofía ya reservó en los días 1 y 2 (arriba); el 3 es el de «cerrar».
      const url = await abrirUnaClase(page, ancho === 'cel' ? 4 : 5);
      const p = panel(page);
      const elegido = p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { pressed: true });
      const n = (await elegido.getAttribute('aria-label'))!.match(/Reformer (\d+)/)![1];

      // Sofía, en otra ventana, toma ese mismo reformer.
      const otra = await browser.newPage({ storageState: ALUMNA, viewport: info.project.use.viewport, baseURL: info.project.use.baseURL });
      await otra.goto(url);
      const q = esComputadora(otra) ? otra.getByRole('region', { name: 'Tu reserva' }) : otra.getByRole('dialog');
      await q.getByRole('button', { name: new RegExp(`^Reformer ${n}, `) }).click();
      await q.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
      await expect(otra).toHaveURL(/\/hecha$/);
      await otra.close();

      await p.getByRole('button', { name: `Reservar el lugar ${n}` }).click();
      await expect(p.getByText('Alguien acaba de tomar ese lugar. Elige otro.')).toBeVisible();
      await expect(p.getByRole('button', { name: `Reformer ${n}, ocupado` })).toBeDisabled();
      await expect(p.getByRole('button', { name: /^Reservar el lugar \d+$/ })).toBeEnabled();
      await revisarAccesibilidad(page);
    });
  });
}

test.describe('Con un paso pendiente de la primera vez', () => {
  test('Entrar regresa a la clase que abrió', async ({ page }) => {
    // Sin cuenta, toca una clase: Entrar con `volver`.
    await visit(page, '/');
    if (!esComputadora(page)) await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(1).click();
    await page.getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fclase%2F/);
    const clase = decodeURIComponent(new URL(page.url()).searchParams.get('volver')!);
    // Entra con un correo nuevo y se queda en Tus datos: ya tiene sesión, pero le falta un paso.
    await pedirCodigo(page, correoDe(page, 'pendiente'));
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    // Abre la clase por su dirección: el layout la manda a terminar, y Entrar sabe a dónde regresar.
    await page.goto(clase);
    await expect(page).toHaveURL(new RegExp(`/entrar\\?volver=${encodeURIComponent(clase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar`
Expected: FAIL: `/clase/<id>` responde 404.

- [ ] **Step 2: Reservar, en la hoja o en la columna.** Crear `src/components/alumna/reservar/lugar-panel.tsx`:

```tsx
'use client';

import { Clock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { reservarAction } from '@/app/alumna/_acciones/horario';
import { AButton, aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ANotice } from '@/components/alumna/notice';
import { aTextLink } from '@/components/alumna/text-link';
import type { Clase } from '@/lib/alumna/clase';
import { NETWORK_ERROR } from '@/lib/messages';
import { Salon } from './salon';

export const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

/** Elegir y reservar: lo mismo en la hoja (celular) y en la columna derecha (computadora). */
export function useReservar(clase: Clase) {
  const router = useRouter();
  const [seats, setSeats] = useState(clase.seats);
  const [chosen, setChosen] = useState<string | null>(clase.suggestedId);
  const [tomado, setTomado] = useState(false);
  /** Le ganaron el último lugar: la clase quedó llena (lectura 10). */
  const [llena, setLlena] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reservar() {
    if (!chosen) return;
    setError(null);
    startTransition(async () => {
      const r = await reservarAction({ classId: clase.id, reformerId: chosen }).catch(() => ({ ok: false as const, message: NETWORK_ERROR }));
      if (!r.ok) {
        setError(r.message);
        return;
      }
      if (r.data.kind === 'tomado') {
        // Lectura 10: el salón de nuevo, con el sugerido elegido.
        setSeats(r.data.seats);
        setChosen(r.data.suggestedId);
        setTomado(true);
        setLlena(r.data.llena);
        return;
      }
      router.push(`/clase/${clase.id}/hecha`);
    });
  }

  const choose = (id: string) => {
    setChosen(id);
    setTomado(false);
  };
  return { seats, chosen, choose, tomado, llena, error, pending, reservar };
}

/** El salón, la nota y el botón (`lugar()` y `railReservaPc` de pantallas.js). */
export function LugarCuerpo({ clase, r }: { clase: Clase; r: ReturnType<typeof useReservar> }) {
  const [coach] = useHorarioParam('coach');
  // Si le ganaron el último lugar mientras confirmaba, la clase ya está llena aunque la página se haya abierto con lugar.
  const closed = r.llena ? 'Esta clase está llena.' : clase.closed;
  if (closed) {
    return (
      <>
        <ANotice>{closed}</ANotice>
        <Link href={clase.mine ? '/mis-clases' : horarioHref(clase.date, coach)} className={aButton({ variant: 'outline', block: true })}>
          {clase.mine ? 'Ver mis clases' : 'Ver el horario'}
        </Link>
      </>
    );
  }
  const number = r.seats.find((s) => s.id === r.chosen)?.number;
  return (
    <>
      <Salon seats={r.seats} chosen={r.chosen} onChoose={r.choose} disabled={r.pending} />
      {/* Lugar tomado (tarea 16, pendiente de Fable): hasta su dibujo, el aviso de la línea. */}
      {r.tomado ? <ANotice tone="error">Alguien acaba de tomar ese lugar. Elige otro.</ANotice> : null}
      <ANotice icon={Clock}>{clase.nota}</ANotice>
      {r.error ? <ANotice tone="error">{r.error}</ANotice> : null}
      <div className="flex flex-col items-center gap-2 pt-3">
        {clase.credit.kind === 'ok' ? (
          <>
            <AButton block loading={r.pending} disabled={!r.chosen} onClick={r.reservar}>
              Reservar el lugar {number ?? ''}
            </AButton>
            <small className="text-sm text-(--a-txt2)">{clase.credit.line}</small>
          </>
        ) : (
          <>
            <AButton block disabled>
              Reservar el lugar {number ?? ''}
            </AButton>
            <div className="flex w-full items-center justify-between gap-3">
              <span className="text-sm text-(--a-txt2)">{clase.credit.text}</span>
              {clase.credit.paquetes ? (
                <Link href="/paquetes" className={aButton({ variant: 'outline', size: 'sm' })}>
                  Ver paquetes
                </Link>
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Computadora: la columna derecha se vuelve «Tu reserva» (`railReservaPc`). */
export function LugarRail({ clase }: { clase: Clase }) {
  const r = useReservar(clase);
  const [coach] = useHorarioParam('coach');
  return (
    <section aria-labelledby="tu-reserva" className="flex flex-col gap-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p id="tu-reserva" className={ET}>
          Tu reserva
        </p>
        <Link href={horarioHref(clase.date, coach)} className={aTextLink}>
          <span>Cerrar</span>
        </Link>
      </div>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={clase.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={ET}>{clase.day.eyebrow}</span>
          <Hora time={clase.time} />
          <span className="text-sm text-(--a-txt2)">
            Con {clase.coach.short} · {clase.duration} minutos
          </span>
        </span>
      </div>
      <h2 className="font-heading text-xl leading-6">Elige tu lugar</h2>
      <LugarCuerpo clase={clase} r={r} />
    </section>
  );
}
```

Crear `src/components/alumna/reservar/lugar-sheet.tsx`:

```tsx
'use client';

import { Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { Clase } from '@/lib/alumna/clase';
import { timeLabel } from '@/lib/booking/time';
import { ET, LugarCuerpo, useReservar } from './lugar-panel';

/** Celular: Elegir lugar en la hoja que sube sobre el horario (`lugar()` de WAqhy…). En computadora no se abre: va en la columna. */
export function LugarSheet({ clase }: { clase: Clase }) {
  const desktop = useDesktop();
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const r = useReservar(clase);
  return (
    <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
      <ASheetHeader compact step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title="Elige tu lugar." />
      <div className="flex flex-wrap gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-1.5 pr-4 pl-1.5 text-sm font-medium">
          <CoachAvatar coach={clase.coach} size="xs" className="size-6" />
          {clase.coach.short}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm font-medium">
          <Clock aria-hidden className="size-4" strokeWidth={1.6} />
          {clase.duration} min
        </span>
      </div>
      <LugarCuerpo clase={clase} r={r} />
    </ASheet>
  );
}
```

- [ ] **Step 3: La página.** Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md` y `04-functions/not-found.md`. Crear `src/app/alumna/(app)/clase/[id]/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { LugarRail } from '@/components/alumna/reservar/lugar-panel';
import { LugarSheet } from '@/components/alumna/reservar/lugar-sheet';
import { db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { getAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from '../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Elige tu lugar' };

/** Elegir lugar: el horario con la clase marcada, y encima la hoja (celular) o en la columna derecha (computadora). */
export default async function ClasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar; al terminar regresa aquí (Conócete dice «Guardar y elegir mi lugar»).
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}`)}`);
  const clase = await loadClase(db, id, alumna.id, new Date());
  if (!clase) notFound();
  return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<LugarRail clase={clase} />} railLabel="Tu reserva" overlay={<LugarSheet clase={clase} />} />;
}
```

- [ ] **Step 3b: `volver` también con un paso pendiente.** El layout de `(app)` (del 2b) manda a `/entrar` sin `volver` a quien tiene sesión y le falta un paso de la primera vez, y un layout de Next no recibe la ruta. El proxy ya la conoce al reescribir: se la pasa en un encabezado. Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (la parte de pasar encabezados a la petición con `NextResponse.rewrite(url, { request: { headers } })`).

En `src/lib/alumna/host.ts` (del 2b), agregar:

```ts
/**
 * La ruta que pidió la alumna («/clase/…?dia=…»), que el proxy pasa a la app al reescribirla. La lee el layout de
 * `(app)` para el `volver` de Entrar. El proxy siempre la pisa: la que mande el navegador no llega.
 */
export const ALUMNA_PATH_HEADER = 'x-alumna-ruta';
```

En `src/proxy.ts` (del 2b), importar `ALUMNA_PATH_HEADER` de `@/lib/alumna/host` y cambiar el bloque `if (route.kind === 'rewrite')` por:

```ts
  if (route.kind === 'rewrite') {
    const url = request.nextUrl.clone();
    url.pathname = route.to;
    // La ruta que pidió, para el `volver` de Entrar (plan del 2c, tarea 12). Se pone siempre: pisa la del navegador.
    const headers = new Headers(request.headers);
    headers.set(ALUMNA_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.rewrite(url, { request: { headers } });
  }
```

En `src/app/alumna/(app)/layout.tsx` (del 2b), agregar los imports `import { headers } from 'next/headers';`, `import { ALUMNA_PATH_HEADER } from '@/lib/alumna/host';` y `import { safeReturn } from '@/lib/alumna/safe-return';`, y cambiar `if (alumna.firstTime) redirect('/entrar');` por:

```tsx
  if (alumna.firstTime) {
    // Le falta un paso: a terminarlo, y de ahí de regreso a donde iba (safeReturn deja pasar solo rutas de la app).
    const volver = safeReturn((await headers()).get(ALUMNA_PATH_HEADER));
    redirect(volver === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(volver)}`);
  }
```

Si `src/proxy.ts` o el layout ya no tienen esa forma cuando el 2b termine, aplicar la misma idea a lo que haya y decirlo en el commit. Correr las pruebas del proxy del 2b (`P test tests/alumna-host.test.ts` y, si existe, la del proxy) para ver que nada más cambió.

- [ ] **Step 4: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar horario direcciones entrar`
Expected: PASS: Elegir lugar, quien nunca ha tenido paquete, lugar tomado en los dos anchos (con la pieza de aviso hasta la tarea 16) y Entrar con un paso pendiente; `direcciones` y `entrar` del 2b siguen igual. La reserva termina en `/clase/<id>/hecha`, que todavía responde con «No encontramos esa página» (tarea 13).

- [ ] **Step 5: Mirar las pantallas.** `P dev`, con una alumna con paquete:

- a 390 px contra `celular-elegir-lugar.png` y `celular-sin-clases-despues.png` (`estilos-calculados.json`: `celular-elegir-lugar`): la hoja de 24 px de radio arriba, el título de 24 px, los reformers de 50 px de ancho con «Libre» y «Tuyo», la nota entre líneas finas, el botón de 49 px;
- a 1440 px contra `compu-lugar.png` y `compu-despues.png` (`compu-lugar`): la columna con la foto en arco, «Elige tu lugar» de 20 px, el salón de 308 px con reformers de 46 px, el renglón de la clase marcado con su borde carbón en el horario («Elegida» en carbón) o su celda con borde en el cuadro.

Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 6: Revisar y commit.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

```bash
git add src/components/alumna/reservar "src/app/alumna/(app)/clase" "src/app/alumna/(app)/layout.tsx" src/proxy.ts src/lib/alumna/host.ts tests/e2e/reservar.alumna.ts
git commit -m "Alumnas: elegir lugar, con el reformer sugerido, lugar tomado y clase llena; Entrar regresa a la clase también a la mitad de la primera vez"
```

---

### Task 13: Reserva hecha, y lo que sale tras la primera

Dirección `/clase/[id]/hecha` (lectura 12).

- **Celular** (`celular-reserva-hecha-96FYU.png`): la palomita que se sella, «Reserva confirmada · Te esperamos, Sofía.», el boleto con la foto de las dos amigas, la coach, la hora, el corte con sus muescas y «Lugar · Dura · Te quedan», el brillo que lo cruza; «Ver mis clases»; la tarjeta «Pon LÜMA en tu celular» (si se puede instalar); las tres notas. Con la barra de abajo. Sin «A mi calendario» ni «Cómo llegar».
- **Computadora** (`compu-hecha.png`): ventana de 760 px sobre el horario: el boleto con la foto, el sello y la clase, y el talón suelto en carbón con el número del reformer en su arco, que se corta mientras caen papelitos; «Te mandamos la confirmación a tu correo. Te quedan 7 clases.»; «Ver mis clases» y «Seguir en el horario».
- **Tras la primera reserva** (lecturas 13 y 14): «¿Te recordamos tu clase?» (`celular-te-recordamos.png`, `compu-avisos.png`) y, en celular, «Pon LÜMA en tu inicio» (`celular-pon-luma-en-tu-inicio.png`, WAqhy… v11, paso 11).

**⚑ Fable (viernes):** Reserva hecha está en la primera pasada de pantallas compartidas por el lugar de «Invita a una amiga» (4) (`PENDIENTES-FABLE.md`, sección 3). Si ese dibujo cambia el boleto o dónde va lo del 4, se ajustan los steps 4 y 5 (`HechaCelular`, `HechaVentana`). «¿Te recordamos tu clase?» y «Pon LÜMA en tu inicio» no están en esa pasada.

**Files:**
- Create: `src/lib/alumna/instalar.ts`
- Create: `src/components/alumna/reservar/visto.ts`
- Create: `src/components/alumna/reservar/permiso-avisos.ts`
- Create: `src/components/alumna/reservar/te-recordamos.tsx`
- Create: `src/components/alumna/reservar/pon-luma.tsx`
- Create: `src/components/alumna/reservar/hecha.tsx`
- Create: `src/app/alumna/(app)/clase/[id]/hecha/page.tsx`
- Modify: `scripts/fotos-alumna.ts` (del 2b); Create: `public/reservas/fundadoras.webp` (la genera el script)
- Test: `tests/alumna-instalar.test.ts`, `tests/e2e/reservar.alumna.ts` (se amplía)

- [ ] **Step 1: En qué aparato se instala, la prueba.** Crear `tests/alumna-instalar.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { installDevice } from '@/lib/alumna/instalar';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

describe('en qué aparato se instala', () => {
  it('iPhone y Android, si no está instalada', () => {
    expect(installDevice(IPHONE, false)).toBe('iphone');
    expect(installDevice(ANDROID, false)).toBe('android');
  });

  it('ya instalada o en computadora, no se ofrece', () => {
    expect(installDevice(IPHONE, true)).toBeNull();
    expect(installDevice(MAC, false)).toBeNull();
  });
});
```

Run: `P test tests/alumna-instalar.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/instalar'».

- [ ] **Step 2: Implementar.** Crear `src/lib/alumna/instalar.ts` (no lee la base: lo usan piezas del navegador):

```ts
export type InstallDevice = 'iphone' | 'android';

/** En qué aparato se instala, para enseñar sus pasos (lectura 14). null: ya instalada, computadora u otro aparato. */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return null;
}
```

Run: `P test tests/alumna-instalar.test.ts`
Expected: PASS.

Crear `src/components/alumna/reservar/visto.ts`:

```ts
/** Lo que ya le salió en este aparato tras su primera reserva. Si el navegador no guarda nada, puede volver a salir. */
const KEY = { recordatorio: 'luma-alumna-recordatorio', instalar: 'luma-alumna-instalar' } as const;

export function visto(k: keyof typeof KEY): boolean {
  try {
    return localStorage.getItem(KEY[k]) === '1';
  } catch {
    return false;
  }
}

export function marcarVisto(k: keyof typeof KEY): void {
  try {
    localStorage.setItem(KEY[k], '1');
  } catch {
    // Sin almacenamiento: no pasa nada, solo puede volver a salir.
  }
}
```

Crear `src/components/alumna/reservar/permiso-avisos.ts`:

```ts
/** ¿El navegador puede mandar avisos y todavía no se le preguntó? (lectura 13). */
export function puedePreguntarAvisos(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default';
}

/**
 * «Sí, avísame»: pide el permiso del navegador, con un toque y nunca al abrir (spec, sección 2).
 * **El 2e** agrega aquí guardar el aparato (`push_subscription`) cuando el permiso se da.
 */
export async function pedirPermisoDeAvisos(): Promise<NotificationPermission | 'no-disponible'> {
  if (!('Notification' in window)) return 'no-disponible';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'default';
  }
}
```

- [ ] **Step 3: «¿Te recordamos tu clase?» y «Pon LÜMA en tu inicio».** Crear `src/components/alumna/reservar/te-recordamos.tsx`:

```tsx
'use client';

import { Bell } from 'lucide-react';
import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import type { Hecha } from '@/lib/alumna/hecha';
import { cn } from '@/lib/utils';
import { pedirPermisoDeAvisos } from './permiso-avisos';

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

/** El cuadrito con la «Ü» del ícono de la app (`.icoapp`). */
export function IcoApp({ className }: { className?: string }) {
  return <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-[12px] bg-ink font-heading text-2xl text-background', className)}>Ü</span>;
}

/** El aviso de ejemplo, como sale en una Mac o en Windows (`.os-n`). */
function Ejemplo({ sistema, texto }: { sistema: 'mac' | 'windows'; texto: string }) {
  const mac = sistema === 'mac';
  return (
    <div
      className={cn(
        'flex w-full max-w-[360px] items-start gap-3 px-3.5 py-3 text-left text-[#1d1d1f]',
        mac
          ? 'rounded-[18px] bg-[rgb(246_246_246/0.94)] font-[-apple-system,BlinkMacSystemFont,"Helvetica_Neue",sans-serif] shadow-[0_8px_28px_rgb(0_0_0/0.18),0_0_0_0.5px_rgb(0_0_0/0.14)]'
          : 'rounded-[8px] bg-[#f3f3f3] font-["Segoe_UI",system-ui,sans-serif] shadow-[0_8px_24px_rgb(0_0_0/0.22),0_0_0_1px_rgb(0_0_0/0.08)]',
      )}
    >
      <IcoApp className={mac ? 'size-9 rounded-[9px] text-xl' : 'size-8 rounded-[4px] text-lg'} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px] leading-[1.35]">
        <b className="flex justify-between gap-3 font-semibold">
          LÜMA<i className="text-xs font-normal text-[rgb(0_0_0/0.5)] not-italic">{mac ? 'ahora' : 'reservas.lumapilates.mx'}</i>
        </b>
        {texto}
      </span>
    </div>
  );
}

type Props = { open: boolean; desktop: boolean; hecha: Hecha; onDone: () => void };

/** «¿Te recordamos tu clase?» (`avisos` y `avisosPc`): hoja en celular, ventana de 520 px en computadora. */
export function TeRecordamos({ open, desktop, hecha, onDone }: Props) {
  const [pidiendo, setPidiendo] = useState(false);
  const lead = `Te avisamos ${hecha.recordatorioHoras} horas antes y si el estudio cambia o cancela tu clase. Nada de promociones.`;
  const si = async () => {
    setPidiendo(true);
    await pedirPermisoDeAvisos();
    setPidiendo(false);
    onDone();
  };
  const botones = (
    <div className="flex flex-col gap-2 pt-1">
      <AButton block loading={pidiendo} onClick={si}>
        <Bell aria-hidden strokeWidth={1.6} />
        Sí, avísame
      </AButton>
      <AButton block variant="outline" onClick={onDone}>
        Ahora no
      </AButton>
    </div>
  );
  if (desktop) {
    const mac = !/Windows/.test(navigator.userAgent);
    return (
      <AModal open={open} onClose={onDone} className="lg:w-[520px]">
        <div className="flex flex-col gap-4 px-9 pt-8 pb-7">
          <div className="flex flex-col gap-2 pr-12">
            <p className={ET}>En esta computadora</p>
            <AModalTitle className="font-heading text-[28px] leading-[1.1]">¿Te recordamos tu clase?</AModalTitle>
            <AModalDescription className="text-(--a-txt2)">{lead}</AModalDescription>
          </div>
          <div className="flex flex-col items-center gap-2.5 rounded-[16px] border border-ink/14 px-4 pt-3.5 pb-[18px]">
            <p className="text-sm text-(--a-txt2)">Así se ve en {mac ? 'tu Mac' : 'Windows'}</p>
            <Ejemplo sistema={mac ? 'mac' : 'windows'} texto={hecha.ejemplo} />
          </div>
          {botones}
        </div>
      </AModal>
    );
  }
  return (
    <ASheet open={open} onClose={onDone}>
      <ASheetHeader compact step={<p className={ET}>Con la app en tu inicio</p>} title="¿Te recordamos tu clase?" lead={lead} />
      <div className="flex items-center gap-3 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)">
        <IcoApp />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm text-(--a-txt2)">
          <b className="flex justify-between gap-2 text-base font-medium text-ink">
            LÜMA<i className="text-sm font-normal text-(--a-txt2) not-italic">ahora</i>
          </b>
          {hecha.ejemplo}
        </span>
      </div>
      {botones}
    </ASheet>
  );
}
```

Crear `src/components/alumna/reservar/pon-luma.tsx`:

```tsx
'use client';

import { Check, ChevronDown, Ellipsis, EllipsisVertical, Share, SquarePlus, type LucideIcon } from 'lucide-react';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { installDevice, type InstallDevice } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';

const PASOS: Record<InstallDevice, [ReactNode, string, LucideIcon][]> = {
  iphone: [
    [<>Toca <b className="font-medium">•••</b></>, 'Abajo, junto a la dirección', Ellipsis],
    [<>Elige <b className="font-medium">Compartir</b></>, 'Se abre una lista', Share],
    [<>Toca <b className="font-medium">Agregar a inicio</b></>, 'Baja un poco en la lista', SquarePlus],
    [<>Toca <b className="font-medium">Agregar</b></>, 'Arriba, a la derecha', Check],
  ],
  android: [
    [<>Toca <b className="font-medium">los tres puntos</b></>, 'Arriba, a la derecha', EllipsisVertical],
    [<>Elige <b className="font-medium">Agregar a pantalla principal</b></>, 'En algunos teléfonos dice «Instalar app»', SquarePlus],
    [<>Toca <b className="font-medium">Instalar</b></>, 'Queda junto a tus otras apps', Check],
  ],
};

const instalada = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** El aparato donde se puede instalar, o null (en el servidor, antes de hidratar, ya instalada o en computadora). */
export function useInstallDevice(): InstallDevice | null {
  return useSyncExternalStore(
    () => () => {},
    () => installDevice(navigator.userAgent, instalada()),
    () => null,
  );
}

/**
 * Los pasos para poner LÜMA en el inicio (`instalar` de WAqhy…, paso 11), con «¿No te aparece…?» en iPhone.
 * **El 2f** los usa en `/cuenta/instalar`.
 */
export function InstallSteps({ device }: { device: InstallDevice }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <ol className="flex flex-col">
        {PASOS[device].map(([que, donde, Icon], i) => (
          <li key={i} className="flex items-center gap-3.5 py-3 not-first:border-t not-first:border-(--a-hair)">
            <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
              {i + 1}
            </i>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{que}</span>
              <span className="text-sm text-(--a-txt2)">{donde}</span>
            </span>
            <Icon aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
          </li>
        ))}
      </ol>
      {device === 'iphone' ? (
        <div className="rounded-[16px] bg-(--a-card)">
          <button type="button" aria-expanded={abierto} aria-controls="no-aparece" onClick={() => setAbierto((v) => !v)} className="flex w-full items-center justify-between gap-4 rounded-[16px] px-6 py-5 text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink">
            <span>¿No te aparece «Agregar a inicio»?</span>
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background">
              <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} />
            </span>
          </button>
          <div id="no-aparece" hidden={!abierto} className="flex flex-col gap-1 px-6 pb-5">
            <b className="font-medium">Está al final de la lista</b>
            <p className="text-sm text-(--a-txt2)">Baja hasta el final y toca «Editar acciones». Ahí activa «Agregar a inicio»: desde entonces te aparece en la lista.</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** La hoja «Pon LÜMA en tu inicio.» */
export function PonLumaSheet({ open, device, onClose }: { open: boolean; device: InstallDevice; onClose: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader compact title="Pon LÜMA en tu inicio." lead={device === 'iphone' ? 'En iPhone · 4 toques' : 'En Android · 3 toques'} />
      <InstallSteps device={device} />
      <AButton block onClick={onClose}>
        Entendido
      </AButton>
    </ASheet>
  );
}
```

Si algún ícono no existe con ese nombre en la versión de `lucide-react` del repo, usar el más parecido a los de `IC` en `pantallas.js` (`puntos`, `compartir`, `mas`, `check`).

- [ ] **Step 4: La foto del boleto.** En `scripts/fotos-alumna.ts` (del 2b), agregar a `FOTOS`:

```ts
  // El boleto de Reserva hecha (`fundadoras.webp` del diseño: dos amigas brindando en el estudio).
  ['public/images/estudio/fundadoras-estudio-pilates.webp', 'fundadoras.webp', 900],
```

y en su comentario de arriba, la línea `- fundadoras.webp: la foto del boleto de Reserva hecha.`

Run: `P exec tsx scripts/fotos-alumna.ts ../../web`
Expected: `estudio-arcos.webp: …` y `fundadoras.webp: …`, y el archivo en `public/reservas/`. Compararlo con `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\img\fundadoras.webp`: si no es la misma foto, buscar en `..\..\web\public\images\` la de las dos amigas brindando y usar esa.

- [ ] **Step 5: Reserva hecha.** Crear `src/components/alumna/reservar/hecha.tsx`:

```tsx
'use client';

/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/reservas (scripts/fotos-alumna.ts) */
import { Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type CSSProperties } from 'react';
import { AButton, aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { AModal, AModalTitle } from '@/components/alumna/modal';
import { Papelitos } from '@/components/alumna/papelitos';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { Hecha } from '@/lib/alumna/hecha';
import type { InstallDevice } from '@/lib/alumna/instalar';
import { puedePreguntarAvisos } from './permiso-avisos';
import { PonLumaSheet, useInstallDevice } from './pon-luma';
import { IcoApp, TeRecordamos } from './te-recordamos';
import { marcarVisto, visto } from './visto';

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';
const FOTO = { src: '/reservas/fundadoras.webp', alt: 'Dos amigas brindando en el estudio' };

/** La palomita de «Reserva confirmada», que se sella al entrar. */
function Sello() {
  return (
    <span aria-hidden className="a-sello grid size-12 shrink-0 place-items-center rounded-full bg-(--sage)">
      <Check className="size-6" strokeWidth={2} />
    </span>
  );
}

/** Celular: el boleto con foto y sello (96FYU…), sin atajos. */
function Boleto({ hecha }: { hecha: Hecha }) {
  return (
    <section aria-label="Tu boleto" className="a-sube relative flex flex-col rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)" style={{ '--i': 1 } as CSSProperties}>
      <span aria-hidden className="a-luz" />
      <figure className="-mx-4 -mt-4 mb-4 h-32 overflow-hidden rounded-t-[24px]">
        <img src={FOTO.src} alt={FOTO.alt} className="size-full object-cover object-[50%_26%]" />
      </figure>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={hecha.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-1">
          <span className={ET}>{hecha.day.long}</span>
          <Hora time={hecha.time} />
          <span className="text-(--a-txt2)">con {hecha.coach.short}</span>
        </span>
      </div>
      <div
        aria-hidden
        className="relative -mx-4 my-[18px] border-t border-dashed border-ink/30 before:absolute before:-top-2.5 before:-left-2.5 before:size-5 before:rounded-full before:bg-background after:absolute after:-top-2.5 after:-right-2.5 after:size-5 after:rounded-full after:bg-background"
      />
      <dl className="grid grid-cols-3 gap-x-3 gap-y-3.5">
        {[
          ['Lugar', `Reformer ${hecha.reformer}`],
          ['Dura', `${hecha.duration} min`],
          [hecha.quedan.label, hecha.quedan.value],
        ].map(([dt, dd]) => (
          <div key={dt}>
            <dt className="text-xs leading-[18px] font-semibold tracking-[.15em] text-(--a-txt2) uppercase">{dt}</dt>
            <dd className="mt-0.5 font-medium">{dd}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function HechaCelular({ hecha, name, device, onInstalar }: { hecha: Hecha; name: string; device: InstallDevice | null; onInstalar: () => void }) {
  return (
    <div className="flex flex-col gap-6 px-6 pt-[calc(env(safe-area-inset-top)+24px)] pb-8 lg:hidden">
      <div className="a-sube flex items-center gap-3.5">
        <Sello />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={ET}>Reserva confirmada</p>
          <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em]">Te esperamos, {name}.</h1>
        </div>
      </div>
      <Boleto hecha={hecha} />
      <Link href="/mis-clases" className={aButton({ block: true })}>
        Ver mis clases
      </Link>
      {device ? (
        <button type="button" onClick={onInstalar} className="a-sube flex items-center gap-3 rounded-[24px] bg-(--a-card) p-4 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink" style={{ '--i': 2 } as CSSProperties}>
          <IcoApp />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="font-medium">Pon LÜMA en tu celular</b>
            <span className="text-sm text-(--a-txt2)">Tus clases a un toque. Te decimos cómo.</span>
          </span>
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-background">
            <ChevronRight className="size-4" />
          </span>
        </button>
      ) : null}
      <ul className="flex flex-col gap-3">
        {hecha.notas.map((n) => (
          <li key={n} className="flex items-center gap-3 rounded-[16px] bg-(--a-card) px-4 py-3 text-sm font-medium">
            <i aria-hidden className="size-2 shrink-0 rounded-full bg-em-photo" />
            {n}
          </li>
        ))}
      </ul>
      {/* El 4 pone aquí «Invita a una amiga» (spec, sección 1: `hecha`). */}
    </div>
  );
}

/** Computadora: la ventana con el talón suelto en carbón que se corta (`hechaPc`, forma «suelto», entrada «rompe»). */
function HechaVentana({ hecha, name, open, onLeave }: { hecha: Hecha; name: string; open: boolean; onLeave: (to: string) => void }) {
  return (
    <AModal open={open} onClose={() => onLeave(`/?dia=${hecha.date}`)} closeButton={false} className="lg:w-[760px]">
      <div className="flex flex-col gap-[18px] px-9 pt-8 pb-7">
        <div className="grid grid-cols-[minmax(0,1fr)_184px] items-stretch">
          <div className="relative flex flex-col gap-[18px] overflow-hidden rounded-l-[24px] bg-(--a-card) px-7 py-[26px] shadow-(--a-card-shadow)">
            <figure className="-mx-7 -mt-[26px] h-[118px] overflow-hidden">
              <img src={FOTO.src} alt={FOTO.alt} className="size-full object-cover object-[50%_26%]" />
            </figure>
            <div className="flex items-center gap-3.5">
              <Sello />
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className={ET}>Reserva confirmada</p>
                <AModalTitle className="font-heading text-[32px] leading-[1.1] tracking-[-0.025em]">Te esperamos, {name}.</AModalTitle>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <CoachAvatar coach={hecha.coach} size="l" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className={ET}>{hecha.day.long}</span>
                <Hora time={hecha.time} />
                <span className="text-(--a-txt2)">
                  con {hecha.coach.short} · {hecha.duration} minutos
                </span>
              </span>
            </div>
          </div>
          <div className="a-talon flex flex-col items-center justify-center gap-2.5 rounded-[4px_24px_24px_4px] bg-ink">
            <span className="grid h-28 w-24 place-items-center rounded-t-full rounded-b-[14px] bg-background">
              <span className="font-heading text-[60px] leading-none">{hecha.reformer}</span>
            </span>
            <p className="text-xs leading-[18px] font-semibold tracking-[.2em] text-background/80 uppercase">Tu reformer</p>
          </div>
        </div>
        <p className="text-sm text-(--a-txt2)">{hecha.frase}</p>
        <div className="grid grid-cols-2 gap-3">
          <AButton onClick={() => onLeave('/mis-clases')}>Ver mis clases</AButton>
          <AButton variant="outline" onClick={() => onLeave(`/?dia=${hecha.date}`)}>
            Seguir en el horario
          </AButton>
        </div>
        {/* El 4 pone aquí «Invita a una amiga» (spec, sección 1). */}
      </div>
    </AModal>
  );
}

/**
 * Reserva hecha y, tras la primera reserva, «¿Te recordamos tu clase?» y «Pon LÜMA en tu inicio» (lecturas 12 a 14).
 * Celular: lo que sigue sale solo cuando termina la entrada. Computadora: al dejar la ventana, y luego sigue a donde iba.
 */
export function ReservaHecha({ hecha, name }: { hecha: Hecha; name: string }) {
  const desktop = useDesktop();
  const router = useRouter();
  const device = useInstallDevice();
  const [ventana, setVentana] = useState(true);
  const [paso, setPaso] = useState<'nada' | 'avisos' | 'instalar'>('nada');
  const [destino, setDestino] = useState<string | null>(null);

  useEffect(() => {
    if (desktop !== false || !hecha.first) return;
    const t = setTimeout(() => {
      if (puedePreguntarAvisos() && !visto('recordatorio')) setPaso('avisos');
      else if (device !== null && !visto('instalar')) setPaso('instalar');
    }, 1200);
    return () => clearTimeout(t);
  }, [desktop, hecha.first, device]);

  function leave(to: string) {
    setVentana(false);
    if (hecha.first && puedePreguntarAvisos() && !visto('recordatorio')) {
      setDestino(to);
      setPaso('avisos');
    } else {
      router.push(to);
    }
  }

  function avisosListos() {
    marcarVisto('recordatorio');
    if (desktop) {
      setPaso('nada');
      router.push(destino ?? `/?dia=${hecha.date}`);
      return;
    }
    setPaso(device !== null && !visto('instalar') ? 'instalar' : 'nada');
  }

  function instalarListo() {
    marcarVisto('instalar');
    setPaso('nada');
  }

  return (
    <>
      <HechaCelular hecha={hecha} name={name} device={device} onInstalar={() => setPaso('instalar')} />
      {desktop ? (
        <>
          <HechaVentana hecha={hecha} name={name} open={ventana} onLeave={leave} />
          {ventana ? <Papelitos /> : null}
        </>
      ) : null}
      <TeRecordamos open={paso === 'avisos'} desktop={desktop === true} hecha={hecha} onDone={avisosListos} />
      {device ? <PonLumaSheet open={paso === 'instalar'} device={device} onClose={instalarListo} /> : null}
    </>
  );
}
```

- [ ] **Step 6: La página.** Crear `src/app/alumna/(app)/clase/[id]/hecha/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReservaHecha } from '@/components/alumna/reservar/hecha';
import { db } from '@/db';
import { loadHecha } from '@/lib/alumna/hecha';
import { getAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from '../../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Reserva confirmada' };

/** Reserva hecha (lectura 12): en celular es la página; en computadora, la ventana sobre el horario. */
export default async function HechaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const alumna = await getAlumna();
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}`)}`);
  const hecha = await loadHecha(db, id, alumna.id, new Date());
  // Sin una reserva suya en pie en esa clase, no hay reserva hecha: a elegir su lugar.
  if (!hecha) redirect(`/clase/${id}`);
  return (
    <>
      <div className="hidden lg:contents">
        <HorarioConCuenta alumna={alumna} dia={hecha.date} />
      </div>
      <ReservaHecha hecha={hecha} name={alumna.name} />
    </>
  );
}
```

- [ ] **Step 7: Pruebas de navegador.** En `tests/e2e/reservar.alumna.ts` (`ANCHOS`, `NUEVA_CEL` y `NUEVA_COMPU` ya están en el import desde la tarea 12), agregar al final, después de «Lugar tomado»:

```ts
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`La primera reserva (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU });

    test('reserva hecha; después «¿Te recordamos tu clase?» y, en celular, «Pon LÜMA en tu inicio»', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      // El navegador de pruebas puede traer los avisos ya negados: aquí es como si nunca se le hubiera preguntado.
      await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', { get: () => 'default' });
        Notification.requestPermission = async () => 'denied';
      });
      await visit(page, '/');
      await abrirUnaClase(page);
      await panel(page).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);

      const avisos = page.getByRole('dialog', { name: '¿Te recordamos tu clase?' });
      if (esComputadora(page)) {
        const ventana = page.getByRole('dialog', { name: 'Te esperamos, Nueva.' });
        await expect(ventana).toBeVisible();
        await expect(ventana.getByText('Tu reformer')).toBeVisible();
        await revisarAccesibilidad(page);
        await ventana.getByRole('button', { name: 'Seguir en el horario' }).click();
        await expect(avisos).toBeVisible();
        await expect(avisos.getByText(/^Así se ve en/)).toBeVisible();
        await avisos.getByRole('button', { name: 'Ahora no' }).click();
        await expect(page).toHaveURL(/\/\?dia=/);
      } else {
        await expect(page.getByRole('heading', { level: 1, name: 'Te esperamos, Nueva.' })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
        await revisarAccesibilidad(page);
        await expect(avisos).toBeVisible();
        await avisos.getByRole('button', { name: 'Sí, avísame' }).click();
        const instalar = page.getByRole('dialog', { name: 'Pon LÜMA en tu inicio.' });
        await expect(instalar.getByText('En Android · 3 toques')).toBeVisible();
        await instalar.getByRole('button', { name: 'Entendido' }).click();
        await expect(instalar).toHaveCount(0);
      }
    });
  });
}
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar`
Expected: PASS. La reserva de Sofía (prueba «Elegir lugar») termina en Reserva hecha sin preguntar nada: no es su primera.

- [ ] **Step 8: Mirar las pantallas.** `P dev`, con una alumna con paquete y sin reservas:

- a 390 px contra `celular-reserva-hecha-96FYU.png` (`celular-reserva-hecha-96FYU`): el sello de 48 px en verde arcilla, el título de 30 px, la foto de 128 px de alto, la foto de la coach de 76 × 101, el corte punteado con sus muescas, los tres datos en tres columnas, las notas en pastillas blancas con su punto tierra; luego `celular-te-recordamos.png` y `celular-pon-luma-en-tu-inicio.png`;
- a 1440 px contra `compu-hecha.png` (`compu-hecha`): la ventana de 760 px, el boleto de 504 px con la foto de 118 px, el talón de 184 px en carbón con el arco marfil de 96 × 112 y el número de 60 px, ladeado; los papelitos caen; luego `compu-avisos.png` (ventana de 520 px, el ejemplo de Mac).

Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 9: Revisar y commit.**

Run: `P test tests/alumna-instalar.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/instalar.ts src/components/alumna/reservar "src/app/alumna/(app)/clase" scripts/fotos-alumna.ts public/reservas/fundadoras.webp tests/alumna-instalar.test.ts tests/e2e/reservar.alumna.ts
git commit -m "Alumnas: reserva hecha y, tras la primera, «¿Te recordamos tu clase?» y «Pon LÜMA en tu inicio»"
```

---

### Task 14: Sin clases: el aviso una vez y las siguientes veces

Renglones 15 y 16 de computadora (`compu-aviso.png`, `compu-despues.png`) y 96FYU… (`celular-sin-clases-aviso.png`, `celular-sin-clases-despues.png`). Las siguientes veces ya las hace la tarea 12 (el botón apagado con su frase). Aquí: el aviso al centro, solo a quien se le acabaron las clases y una vez cada vez que se le acaban (lectura 9; decidido por el usuario el 2026-12-01).

- **Celular:** el aro en cero, «Uy, se acabaron tus clases.», «Tu paquete de 8 clases se terminó. Cuando quieras compras más y apartas tu lugar.» (letra de 15 px), «Ver paquetes» y «Ahora no».
- **Computadora:** las palomitas de su último paquete que se llenan una por una, «8 de 8 clases tomadas», «¿Lista para otra ronda?», sin texto abajo, «Ver paquetes» y «Ahora no».
- «Tu último paquete · Comprar otro igual» es del 3: no se pinta.

**Files:**
- Create: `src/components/alumna/reservar/sin-clases.tsx`
- Modify: `src/app/alumna/(app)/clase/[id]/page.tsx`
- Test: `tests/e2e/sin-clases.alumna.ts`

- [ ] **Step 1: Pruebas de navegador, que fallan.** Crear `tests/e2e/sin-clases.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ANCHOS, SIN_CLASES_CEL, SIN_CLASES_COMPU, abrirUnaClase, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Sin clases (${ancho})`, () => {
    test.use({ storageState: ancho === 'cel' ? SIN_CLASES_CEL : SIN_CLASES_COMPU });

    test('el aviso sale una vez (hasta que reciba otro paquete); después, Elegir lugar con el botón apagado', async ({ page }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      await visit(page, '/');
      // El aviso anota que ya salió (una acción del servidor): se espera a que llegue.
      const anotado = page.waitForResponse((r) => r.request().method() === 'POST');
      await abrirUnaClase(page);
      const aviso = page.getByRole('dialog', { name: esComputadora(page) ? '¿Lista para otra ronda?' : 'Uy, se acabaron tus clases.' });
      await expect(aviso).toBeVisible();
      await expect(aviso.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
      await anotado;
      await revisarAccesibilidad(page);
      await aviso.getByRole('button', { name: 'Ahora no' }).click();
      await expect(page).toHaveURL(/\/\?dia=/);

      await abrirUnaClase(page);
      await expect(page.getByRole('dialog', { name: /se acabaron|otra ronda/ })).toHaveCount(0);
      const p = esComputadora(page) ? page.getByRole('region', { name: 'Tu reserva' }) : page.getByRole('dialog');
      await expect(p.getByRole('button', { name: /Reservar el lugar/ })).toBeDisabled();
      await expect(p.getByText('Ya no te quedan clases.')).toBeVisible();
      await expect(p.getByRole('link', { name: 'Ver paquetes' })).toBeVisible();
    });
  });
}
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora sin-clases`
Expected: FAIL: no sale ningún aviso (llega directo a Elegir lugar).

- [ ] **Step 2: El aviso.** Crear `src/components/alumna/reservar/sin-clases.tsx`:

```tsx
'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type CSSProperties } from 'react';
import { markNoClassesNoticeAction } from '@/app/alumna/_acciones/horario';
import { aButton } from '@/components/alumna/button';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { ATextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

/** El aro del saldo en cero (`.aro` de linea.css). */
function Aro({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('relative grid size-[92px] place-items-center', className)}>
      <svg viewBox="0 0 92 92" className="absolute inset-0 -rotate-90">
        <circle cx="46" cy="46" r="40" fill="none" strokeWidth="7" className="stroke-ink/10" />
      </svg>
      <b className="font-heading text-4xl leading-none font-normal">0</b>
    </span>
  );
}

/** Las palomitas de su último paquete, que se llenan una por una (`.sc-tiras.fx-llena`). */
function Palomitas({ total, tomadas, className }: { total: number; tomadas: number; className?: string }) {
  return (
    <div className={cn('flex-col items-center gap-2.5', className)}>
      <div aria-hidden className="grid gap-1.5 [grid-template-columns:repeat(var(--n),28px)]" style={{ '--n': Math.min(total, 8) } as CSSProperties}>
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={cn('grid size-7 place-items-center rounded-full not-italic', i < tomadas ? 'a-llena bg-(--a-sand)' : 'shadow-[inset_0_0_0_1.5px_rgb(44_44_44/0.3)]')} style={{ '--i': i } as CSSProperties}>
            {i < tomadas ? <Check className="size-3.5" strokeWidth={2.4} /> : null}
          </i>
        ))}
      </div>
      <span className="text-sm text-(--a-txt2)">
        {tomadas} de {total} clases tomadas
      </span>
    </div>
  );
}

type Props = {
  /** El texto de celular («Tu paquete de 8 clases se terminó. Cuando quieras…»). */
  lead: string;
  /** Las palomitas de computadora, o null para el aro. */
  palomitas: { total: number; tomadas: number } | null;
  /** A dónde regresa con «Ahora no»: el horario en el día de la clase. */
  volver: string;
};

/** «Sin clases: el aviso» (96FYU… y renglón 15), una vez cada vez que se le acaban. Al enseñarse, se anota que ya salió. */
export function SinClasesAviso({ lead, palomitas, volver }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  useEffect(() => {
    void markNoClassesNoticeAction().catch(() => undefined);
  }, []);
  const ahoraNo = () => {
    setOpen(false);
    router.push(volver);
  };
  return (
    <AModal open={open} onClose={ahoraNo} className="lg:w-[440px]">
      <div className="flex flex-col items-center gap-4 px-5 pt-7 pb-4 text-center text-[15px] lg:px-9 lg:pt-9 lg:pb-6 lg:text-[17px]">
        <Aro className={palomitas ? 'lg:hidden' : undefined} />
        {palomitas ? <Palomitas {...palomitas} className="hidden lg:flex" /> : null}
        <div className="flex flex-col gap-2">
          <AModalTitle className="font-heading text-[24px] leading-[1.1] lg:text-[28px]">
            <span className="lg:hidden">Uy, se acabaron tus clases.</span>
            <span className="hidden lg:inline">¿Lista para otra ronda?</span>
          </AModalTitle>
          <AModalDescription className="text-(--a-txt2) lg:hidden">{lead}</AModalDescription>
        </div>
        {/* El 3 pone aquí «Tu último paquete» con «Comprar otro igual» (96FYU…; renglón 15 de computadora, en tarjeta blanca). */}
        <div className="flex w-full flex-col items-center gap-2">
          <Link href="/paquetes" className={aButton({ block: true })}>
            Ver paquetes
          </Link>
          <ATextLink onClick={ahoraNo}>Ahora no</ATextLink>
        </div>
      </div>
    </AModal>
  );
}
```

- [ ] **Step 3: Cuándo sale.** En `src/app/alumna/(app)/clase/[id]/page.tsx`, agregar los imports:

```tsx
import { SinClasesAviso } from '@/components/alumna/reservar/sin-clases';
import { noClassesNoticeDue } from '@/lib/alumna/preferencias';
import { lastPackage, noClassesLead, palomitas } from '@/lib/alumna/sin-clases';
```

y antes del `return`:

```tsx
  // Lectura 9: el aviso al centro a quien se le acabaron las clases, una vez cada vez que se le acaban. Las siguientes
  // veces, el botón apagado. Quien nunca ha tenido paquete no lo ve (corrección 3, aprobada por el usuario).
  if (!clase.closed && clase.credit.kind === 'sin' && clase.credit.reason === 'terminado' && (await noClassesNoticeDue(db, alumna.id))) {
    const last = await lastPackage(db, alumna.id, new Date());
    return <HorarioConCuenta alumna={alumna} dia={clase.date} overlay={<SinClasesAviso lead={noClassesLead(last)} palomitas={palomitas(last)} volver={`/?dia=${clase.date}`} />} />;
  }
```

- [ ] **Step 4: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora sin-clases reservar`
Expected: PASS.

- [ ] **Step 5: Mirar las pantallas.** `P dev`, con una alumna con su paquete vencido (`P reservas:paquete --correo … --paquete 8 --desde <hace 40 días>`):

- a 390 px contra `celular-sin-clases-aviso.png` (`celular-sin-clases-aviso`): ventana de 342 px con relleno 28 · 20 · 16, el aro de 92 px, el título de 24 px, la letra de 15 px; abrir otra clase: `celular-sin-clases-despues.png`;
- a 1440 px contra `compu-aviso.png` (`compu-aviso`): ventana de 440 px, las palomitas de 28 px que se llenan una por una, el título de 28 px; abrir otra clase: `compu-despues.png` (el botón al 50 %, «Ya no te quedan clases.» y «Ver paquetes»).

Para volver a ver el aviso en local: `update student set no_classes_notice_at = null where email = '…'` en la base local, o darle otro paquete y que se le acabe. Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 6: Revisar y commit.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

```bash
git add src/components/alumna/reservar/sin-clases.tsx "src/app/alumna/(app)/clase/[id]/page.tsx" tests/e2e/sin-clases.alumna.ts
git commit -m "Alumnas: sin clases, el aviso al centro una vez cada vez que se le acaban; después, Elegir lugar con el botón apagado"
```

---

### Task 15: Fidelidad, accesibilidad, README, revisión completa y unir (C5)

**Files:**
- Create: `tests/e2e/capturas-2c.alumna.ts`
- Modify: `README.md`
- Modify: `..\..\RUTA-EJECUCION-2.md` y `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md` (fuera del repo, en la carpeta `luma`)

- [ ] **Step 1: Las capturas para comparar.** Crear `tests/e2e/capturas-2c.alumna.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, ANCHOS, NUEVA_CEL, NUEVA_COMPU, SIN_CLASES_CEL, SIN_CLASES_COMPU, abrirUnaClase, esComputadora, visit } from './alumna-helpers';

// Capturas de cada pantalla del 2c, para compararlas con referencia-2c (spec, sección 9, «Fidelidad»).
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');

async function foto(page: Page, nombre: string) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/2c-${nombre}.png` });
  const baja = await page
    .getByRole('dialog')
    .evaluate((el) => el.scrollHeight - el.clientHeight)
    .catch(() => 0);
  if (baja > 2) console.log(`${esComputadora(page) ? 'computadora' : 'celular'} · ${nombre}: hay que bajar ${baja} px`);
}

test('sin cuenta', async ({ page }) => {
  await visit(page, '/');
  await foto(page, 'horario-sin-cuenta');
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('el horario y elegir lugar', async ({ page }) => {
    await visit(page, '/');
    await foto(page, 'horario-dia');
    await page.getByRole('button', { name: 'Ver la semana' }).click();
    await foto(page, 'horario-semana');
    await page.getByRole('button', { name: 'Ver el día' }).click();
    await abrirUnaClase(page);
    await foto(page, 'elegir-lugar');
  });
});

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`la primera reserva y sin clases (${ancho})`, () => {
    test('reserva hecha y lo que sigue', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const page = await browser.newPage({ storageState: ancho === 'cel' ? NUEVA_CEL : NUEVA_COMPU, viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL });
      await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'default' }));
      await visit(page, '/');
      await abrirUnaClase(page);
      await page.getByRole(esComputadora(page) ? 'region' : 'dialog', esComputadora(page) ? { name: 'Tu reserva' } : {}).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
      await expect(page).toHaveURL(/\/hecha$/);
      await foto(page, 'reserva-hecha');
      if (esComputadora(page)) await page.getByRole('button', { name: 'Seguir en el horario' }).click();
      await expect(page.getByRole('dialog', { name: '¿Te recordamos tu clase?' })).toBeVisible();
      await foto(page, 'te-recordamos');
      if (!esComputadora(page)) {
        await page.getByRole('button', { name: 'Ahora no' }).click();
        await foto(page, 'pon-luma-en-tu-inicio');
      }
      await page.close();
    });

    test('sin clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const page = await browser.newPage({ storageState: ancho === 'cel' ? SIN_CLASES_CEL : SIN_CLASES_COMPU, viewport: info.project.use.viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL });
      await visit(page, '/');
      await abrirUnaClase(page);
      await foto(page, 'sin-clases-aviso');
      await page.getByRole('button', { name: 'Ahora no' }).click();
      await abrirUnaClase(page);
      await foto(page, 'sin-clases-despues');
      await page.close();
    });
  });
}
```

- [ ] **Step 2: Comparar cada pantalla contra el diseño.** Avisar al usuario (puerto 3100).

Run (PowerShell): `$env:CAPTURAS='1'; npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2c; Remove-Item Env:CAPTURAS`
Expected: pasan, y quedan las capturas `2c-*.png` en `fidelidad/alumna/celular/` y `fidelidad/alumna/computadora/`; la terminal dice qué hojas piden bajar.

Comparar contra `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2c\` (el diseño mide 1280 × 800 en computadora y 390 de ancho en celular; la prueba, 1440 × 900 y 390 × 844: se comparan las piezas, no la página entera). Las medidas exactas de cada pieza están en `estilos-calculados.json`; si hace falta, con las herramientas de desarrollo del navegador se lee el estilo calculado de la app y se compara contra ese archivo.

| Captura de la app | Diseño |
|---|---|
| `2c-horario-sin-cuenta` | `compu-pub.png` · `celular-horario-sin-cuenta.png` |
| `2c-horario-dia` | `compu-dia.png` · `celular-horario-dia.png` |
| `2c-horario-semana` | `compu-semana.png` · `celular-horario-semana.png` |
| `2c-elegir-lugar` | `compu-lugar.png` · `celular-elegir-lugar.png` |
| `2c-reserva-hecha` | `compu-hecha.png` · `celular-reserva-hecha-96FYU.png` |
| `2c-te-recordamos` | `compu-avisos.png` · `celular-te-recordamos.png` |
| `2c-pon-luma-en-tu-inicio` (celular) | `celular-pon-luma-en-tu-inicio.png` |
| `2c-sin-clases-aviso` | `compu-aviso.png` · `celular-sin-clases-aviso.png` |
| `2c-sin-clases-despues` | `compu-despues.png` · `celular-sin-clases-despues.png` |

Lo que no coincida se corrige en la pieza, en su propio commit, con las diferencias que se dejan a propósito anotadas en el mensaje (accesibilidad, lecturas de este plan, datos reales en vez de los de ejemplo).

- [ ] **Step 3: README.** En la sección «La app de las alumnas» del `README.md` (la agregó el 2b), agregar al final:

```markdown
- **Horario y reservar.** El horario de la semana sale de `loadHorario` (`src/lib/alumna/horario.ts`) y Elegir lugar de `loadClase` (`src/lib/alumna/clase.ts`); solo leen: las reglas son las de `src/lib/booking/`. El día, Día o Semana y la coach que se ven van en la dirección (`?dia=`, `?vista=`, `?coach=`, `useHorarioParam`); Día o Semana además se guarda en la cuenta. `/clase/<id>` es el horario con Elegir lugar encima (hoja en celular, columna derecha en computadora) y `/clase/<id>/hecha` la reserva hecha. Las piezas del navegador solo importan tipos de `src/lib/alumna/` y `src/lib/booking/` (salvo `booking/time.ts` y `alumna/instalar.ts`).
- **Pruebas de navegador del 2c.** Las alumnas de las pruebas de reservar entran una vez en `tests/e2e/reservar.alumna.setup.ts`; con `ALUMNA_CODIGO_FIJO` el límite de códigos por IP sube a 200 (`CODES_PER_IP_PRUEBAS`). La preparación (`scripts/e2e-prepare.ts`) carga el horario real con sus clases de hoy a 14 días.
```

En «Mapa de carpetas», después de la línea de `src/components/alumna/`:

```
src/components/alumna/horario/  el horario (día, semana, coach) y los precios
src/components/alumna/reservar/ elegir lugar, reserva hecha, sin clases, recordatorios e instalar
```

- [ ] **Step 4: Revisión completa.** Avisar al usuario: se va a usar el puerto 3100 un buen rato.

Run, una por una:

```
P lint
P exec tsc --noEmit
P test
P test:pg
P build
P test:e2e
```

Expected: todo en verde. En `P test:e2e`, las del panel y las del 2b pasan igual que antes; las de `capturas` salen como saltadas.

Run: `git log --format=%B main..HEAD | grep -ci claude`
Expected: `0`.

Run: `grep -rn "from '@/lib/alumna/\(horario\|saldo\|clase\|precios\|hecha\|rail\|reservar\|preferencias\|sin-clases\)'" src/components | grep -v "import type"`
Expected: ninguna línea (las piezas del navegador solo importan tipos de ahí).

- [ ] **Step 5: Commit.**

```bash
git add tests/e2e/capturas-2c.alumna.ts README.md
git commit -m "Alumnas: capturas de fidelidad del horario y reservar, y el README"
```

- [ ] **Step 6: Lo que va a Fable.** En `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md` (no es del repo), agregar una sección «4. Del 2c, armado con las piezas de la línea» con lo que este paquete pintó sin dibujo:

- la hoja de celular para elegir coach (botón «Coach»);
- el horario de hoy a hoy + 7 (lectura 1): el mismo día de la semana dos veces en la tira y en el cuadro, y 7 botones de día en celular (unos 43 px de ancho cada uno);
- «Esta clase está llena.» en Elegir lugar, al abrirla por su dirección o cuando le ganan el último lugar;
- los estados «Ya pasó» y «Ya cerró» en el horario (por día y por semana);
- en el cuadro de la semana, un turno con dos coaches el mismo día;
- «Por ahora no hay clases en el horario.»;
- Elegir lugar cuando ya no se puede (llena, ya empezó, cancelada, ya tienes lugar) y las tres frases sin dibujo de «sin clases» («Tu paquete vence antes de esta clase.», «Ese día tu paquete está en pausa.», «Con tu Ilimitado es una clase por día.»);
- quien nunca ha tenido paquete llega al botón apagado con «Todavía no tienes clases.» (decidido por el usuario el 2026-12-01; no lleva aviso al centro);
- el saldo con varios paquetes y con Ilimitado (∞), y una meta lograda en «Tu camino» de la columna derecha;
- el pase «Tu paquete» de Tu cuenta (va con la tarjeta del saldo).

- [ ] **Step 6b: Las correcciones a la spec.** Traer otra vez la integración (`git merge reservas-2`, así no choca con lo que el 2b le haya cambiado a la spec) y pasar a `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md` las correcciones aprobadas de «Correcciones para la spec 2A» (hoy la 3 y la 6, del 2026-12-01). Las que sigan sin OK del usuario se le recuerdan en el aviso de abajo y no se tocan. Commit: `git add docs/superpowers/specs && git commit -m "Spec 2A: sin clases, el aviso a quien se le acabaron, una vez cada vez; el horario enseña todo lo que ya se puede reservar"`.

- [ ] **Step 7: Unir a `reservas-2` (en local) y avisar.**

```bash
git switch reservas-2
git merge --no-ff reservas-2c -m "Reservas 2c: el horario, elegir lugar, la reserva hecha y sin clases"
git switch reservas-2c
```

Ojo: `reservas-2` no se cambia de rama en `luma\reservas` si otra sesión trabaja ahí; si esa carpeta la tiene sacada, la unión se hace desde ella con permiso del usuario, o con `git worktree` aparte.

Después de unir: `P test` otra vez en `reservas-2`.

Marcar **C5** en `..\..\RUTA-EJECUCION-2.md` con la fecha y el commit de la unión (`[x] AAAA-MM-DD · <commit>`). Si el 2d ya está unido a `reservas-2`, marcar también **C6** (la lista de espera usa el horario y Elegir lugar; no espera las tareas 16 y 17).

Decirle al usuario, en ese momento:

- El horario funciona y está unido a `reservas-2`. Nada se subió.
- **C5 cumplido:** el 2d ya puede hacer «cambiar de clase» (usa `HorarioConCuenta`, `loadClase` y `loadHorario`). **C6** se cumple en cuanto el 2d esté unido (o ya, si lo está): desbloquea 2e-espera.
- Quedan del 2c, esperando a Fable: cómo se ve «lugar tomado» (tarea 16; ya funciona y está probado con la pieza de aviso) y la pestaña Paquetes (tarea 17). **`/paquetes` da 404 a propósito hasta la tarea 17**, aunque la barra, el menú y «Ver paquetes» ya llevan ahí.
- Las correcciones a la spec que sigan sin su OK.
- Las diferencias con el diseño que se dejaron a propósito, qué hojas piden bajar en celular y lo que se agregó a `PENDIENTES-FABLE.md`.

---

## Las pantallas cerradas del 2c (tareas 16 a 27)

**Puesto al día el 2026-12-02**, cuando las pantallas del 2c quedaron cerradas. El diseño: `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2C.md`, la sección F de `CORRECCIONES-CODIGO.md` de esa carpeta y el artifact Qfe894A7UzRmeU1fLYapUW, **versión 3** (16 pantallas). Para verlo en local: en esa carpeta, `node herramientas\arma.cjs c1` arma `2c-pantallas.html`, que abre como eligió el usuario (fuente: `fuente\mas-2c.js`, `fuente\mas-2c.css` y `fuente\c1.js`; lo que ya venía de la primera pasada, en `fuente\mas-comp*.js` y `.css`). La spec ya está al día (`cf97b22`).

### Antes de la tarea 16

- [ ] `git merge reservas-2` en `reservas-2c`. **Ojo con el 2e-espera:** su servidor (tareas 1 a 9) toca `src/lib/alumna/horario.ts` (le agrega `lista` a `ClassView`). Si ya está unido a `reservas-2`, llega con este merge. Si se une después que el 2c, quien se una segundo resuelve el choque: aquí se agregan `hasta` y `abreDias` a `Horario` y cambia `stateLabel`; allá, `lista` en `ClassView`. Las dos cosas se quedan.
- [ ] Correr la prueba del diseño: en la carpeta del diseño, `node herramientas\prueba-c1.cjs` → 65 de 65. Así se sabe que el dibujo que se abre es el cerrado.
- [ ] `P test` y `P exec tsc --noEmit` en verde antes de empezar.

### Orden y modelos

| Tarea | Qué | Modelo | Va después de |
|---|---|---|---|
| 16 | Lugar tomado y la nota en dos renglones | Sonnet, medium | — |
| 18 | La lectura de Paquetes (tu paquete, ritmo, nombre de la ficha) | Opus, high | — |
| 17 | La pestaña Paquetes | Sonnet, medium | 18 |
| 19 | La lectura de «Ver movimientos» | Opus, high | 18 |
| 20 | La pantalla «Ver movimientos» | Sonnet, medium | 17 y 19 |
| 21 | El botón apagado con su dato | Opus (servidor) y Sonnet (pantalla) | 16 |
| 22 | La clase que ya no se puede reservar | Opus (servidor) y Sonnet (pantalla) | 21 |
| 23 | El horario por día: «Reservas cerradas», el turno que ya pasó, la tira que se desliza y lo vacío al centro | Sonnet, medium | — |
| 24 | La semana por páginas | Sonnet, medium | 23 |
| 25 | El menú de coach que sale de la pastilla | Sonnet, medium | 23 |
| 26 | El saldo del menú, «Tu camino» de la columna y «Tu paquete venció» | Sonnet, medium | — |
| 27 | Fidelidad, accesibilidad, revisión y unir | Fable (comparar) y Opus (revisar) | todas |

**Van en fila, en `r-2c`**, en el orden de la tabla (16, 18, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27). No se reparten en worktrees: varias tocan los mismos archivos (la 24 y la 25 `horario-view.tsx`; la 23 y la 25 `day-list.tsx` y `day-strip.tsx`; la 22 y la 26 `clase/[id]/page.tsx`; la 16, la 21 y la 22 `lugar-panel.tsx`) y todas usan el puerto 3100.

Cada tarea se revisa contra la spec con Opus en high, en agente aparte. Las pruebas de navegador usan el puerto 3100: avisar al usuario antes de correrlas.

**No se planea aquí** (decidido por el usuario el 2026-12-02):

- **Quitar la pausa** es del 2d: la hoja «¿Quitamos la pausa?» y su acción en el servidor. El 2c solo deja la entrada: el botón «Quitar la pausa» del pie del boleto y el del botón apagado llevan a `/paquetes?quitar=pausa`; el 2d hace que esa dirección abra su hoja (ver «Pendientes que deja este paquete»).
- **El interruptor «Se puede reservar»** de cada clase es del panel (2B, spec 2A sección 8). Cuando exista su columna, `classState` la lee y la clase sale con «Reservas cerradas».

### Lo que dejó la revisión del plan (2026-12-02)

Revisión en agente aparte: `..\..\research\revisiones\plan-2c-pantallas-2026-12-02.md`. Lo que bloqueaba (7) y los importantes 8 a 13 ya están corregidos en las tareas. Los menores se aplican al llegar a su tarea:

- **Tarea 16:** si `book` dice «llena» pero al releer sale un lugar recién soltado, marcar en el navegador todos los reformers como ocupados (la spec dice «todo ocupado»). Corregir el comentario de `reservar.ts:21` («la pantalla pasa a "Esta clase está llena."»), que deja de ser cierto.
- **Tareas 17 y 20:** que el lector de pantalla diga del boleto sin paquete «Tu paquete: aún sin paquete. Elige el tuyo» (sin el 0). El azul del copo, como valor de `alumna.css` (`--a-copo: #557a96`), no escrito a mano. «Paquete anterior» con `aria-controls` hacia su lista. En la tarjeta grande de computadora, `aria-live` solo en el título, no en toda la tarjeta.
- **Tarea 21:** la columna de computadora también se aprieta arriba y abajo con el botón apagado (`.pc-rail:has(.ap-r)`: 28 px).
- **Tareas 21 y 22:** el espacio que no parte el renglón se escribe `' $1'`, no con un espacio que no se ve.
- **Tarea 23:** imports de `CalendarDays`, `Link` y `aButton` en `horario-view.tsx`, y `useEffect` y `useRef` en `day-strip.tsx`. «Escríbenos» lleva a `/cuenta/escribenos`, que hace el 2f (anotado en «Pendientes»). La pastilla «Coach» tampoco sale sin clases en `vitrina-horario.tsx`.
- **Tarea 24:** con una semana de un solo mes, el renglón de arriba dice «Diciembre 2026» (con el año), como el dibujo; `weekTitle` hoy da «Diciembre».
- **Tarea 25:** `CoachButton` pasa a ser un `<span>` con el botón adentro: el `className` que le pasa `vitrina-horario.tsx` (`lg:hidden`) va al `span`, no al botón. El menú se cierra con Tab al salir de él.
- **Tarea 26:** importar `vencioTexto` en la prueba.
- **Confirmado con el usuario el 2026-12-02:** en «Ver movimientos» va en tierra solo lo que regresó a su paquete (el «+12» del paquete recibido va en carbón, aunque el dibujo lo pinte en tierra; `regreso` de la tarea 19); sale cerrado solo el último paquete que terminó (lectura 25; la spec ya lo dice); y la pausa dice en todos lados el día en que sigue, «Sigue el 16 dic» en el boleto y «sigue el miércoles 16» en el botón apagado (lectura 23, tarea 21).

### Lecturas de las pantallas cerradas

Siguen la numeración de «Lecturas de este plan». Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

22. **Lugar tomado** (cambia la lectura 10): nada se cierra. El reformer que le ganaron dice «Ocupado» en tierra mientras siga en la pantalla, aunque elija otro. El aviso reemplaza el renglón «Elegiste el reformer N» dentro del salón y se quita al elegir otro. Si era el último lugar, el salón se queda (todo ocupado) en vez de pasar a «Esta clase está llena.».
23. **La pausa en el boleto:** la pausa va del día `from` al día `to`, los dos incluidos. «Sigue el 16 dic» es el día después de `to`, y el botón apagado dice la misma fecha: «Tu paquete está en pausa y sigue el miércoles 16. Quítala y reservas.» (decidido por el usuario el 2026-12-02: una sola fecha en todos lados, la del día en que puede volver a reservar; «hasta el 15» se lee de dos maneras). Una pausa aceptada que todavía no empieza no cambia lo que dice el boleto, pero el pie ya dice «Quitar la pausa».
24. **Varios paquetes:** el número grande es la suma de las clases de los paquetes de clases. Si uno de ellos es Ilimitado, el talón dice ∞ y «Paquete ilimitado · y 1 paquete más». No está dibujado: casi no pasa.
25. **«Ver movimientos»:**
    - Salen los paquetes en uso (lo más nuevo arriba) y, cerrado, solo el último que terminó («Paquete anterior»). Los más viejos no salen.
    - Cambiar de clase deja dos movimientos (`cambio`, +1 y −1): sale uno solo, «Cambiaste de clase», sin número.
    - La nota que escribe el equipo en un ajuste no sale (puede ser interna).
    - La pausa sale de la solicitud aceptada: «El estudio aceptó tu solicitud» (el día que se aceptó) y «Tu paquete entró en pausa» (el día que empezó, si ya empezó).
    - Cada paquete enseña hasta 5 renglones; con más, «Ver los N movimientos» abre los demás ahí mismo.
26. **El botón apagado, si el paquete venció con clases sin usar:** «Tu paquete venció el lunes 30. Con otro paquete apartas este lugar.» No está dibujado; «Ya usaste todas tus clases» sería falso.
27. **El Ilimitado con su clase de otro día:** «…y el jueves 3 ya tienes la de las 8:00 AM.»; si la clase es de hoy, «…y hoy ya tienes…».
28. **La clase llena abierta por su dirección:** hasta la tarea 10 del 2e-espera sigue la pantalla de «no se puede», con «Esta clase está llena.», «Elige otra hora.» y «Ver el horario». El 2e la cambia por la lista de espera. Una clase que ya no existe (borrada) sale como «Esa clase ya no está en el horario», sin el renglón de la clase. Una dirección que no es de una clase sigue dando 404.
29. **La semana por páginas:**
    - Cada página es una semana de calendario, de lunes a sábado; el domingo solo si alguna clase de la ventana cae en domingo.
    - Los días antes de hoy y los que todavía no se abren salen apagados y sin clases.
    - «Los días que faltan se abren N días antes de cada clase.» sale solo si hay días que todavía no se abren.
    - La página va en la dirección (`?semana=1`). Abre en la que tiene el día de la clase elegida, o en la de hoy.
30. **El menú de coach en celular** esconde las clases de las demás. Su clase («Tu lugar») sigue a la vista aunque sea de otra coach. En computadora se atenúan, como hoy.
31. **«Tu camino» de la columna:** con justo 100 (la última meta), «¡Llegaste a 100 clases! ¡Qué constancia!»; con más, «Más de 100 clases. ¡Qué constancia!». El dibujo solo trae el segundo.
32. **Lo vacío sin cuenta:** sin el botón «Escríbenos» (Escríbenos es de la cuenta) y sin «o escríbenos» en la frase.

---

### Task 16: Lugar tomado y la nota en dos renglones

Lo que hace ya está desde la tarea 12 (lectura 10). Aquí cambia cómo se ve, como lo cerró el usuario (lectura 22; spec, sección 5, «Reservar y lugar tomado»):

- «Reservar» carga y dice «Reservando…».
- Si le ganaron el lugar, se sacude todo el salón y el reformer que le ganaron dice «Ocupado» en tierra.
- Queda marcado el sugerido, y el aviso va dentro del salón, al centro y en dos renglones.

Dibujo: grupo A del artifact («Le ganaron el lugar», celular y computadora; control «Qué pasó»).

**Files:**
- Modify: `src/lib/alumna/clase.ts` (`notaLineas` en `Clase`)
- Modify: `src/components/alumna/reservar/salon.tsx`, `src/components/alumna/reservar/lugar-panel.tsx`
- Modify: `src/app/alumna/alumna.css` (`a-sacude`)
- Test: `tests/alumna-clase.test.ts`, `tests/e2e/reservar.alumna.ts`

- [ ] **Step 1: La nota en dos renglones, prueba que falla.** En `tests/alumna-clase.test.ts`, en «todo libre: el sugerido es el del centro y puede reservar», agregar al `toMatchObject`:

```ts
      notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo hasta 6 horas antes.'],
```

Run: `P test tests/alumna-clase.test.ts`
Expected: FAIL (`notaLineas` no existe).

- [ ] **Step 2: `notaLineas`.** En `src/lib/alumna/clase.ts`, en el tipo `Clase`, abajo de `nota`:

```ts
  /** La misma nota, una frase por renglón (Elegir lugar la pinta en dos renglones; spec, sección 5). */
  notaLineas: [string, string];
```

y en el `return` de `loadClase`, abajo de `nota: notaClase(rules),`:

```ts
    notaLineas: (({ llega, cancela }) => [llega, cancela] as [string, string])(notaPartes(rules)),
```

Run: `P test tests/alumna-clase.test.ts` → PASS.

- [ ] **Step 3: Las pruebas de navegador piden lo cerrado.** En `tests/e2e/reservar.alumna.ts`:

En «si alguien le gana el lugar mientras confirma, elige otro», cambiar las líneas 75 y 76 por:

```ts
      // Lectura 22: el aviso va dentro del salón, en dos renglones; el que le ganaron dice «Ocupado».
      const salon = p.getByRole('region', { name: 'El salón' });
      await expect(salon.getByRole('alert')).toContainText('Alguien acaba de tomar ese lugar.');
      await expect(salon.getByRole('alert')).toContainText('Elige otro.');
      await expect(p.getByRole('button', { name: `Reformer ${n}, se acaba de ocupar` })).toBeDisabled();
      await expect(salon.getByText('Ocupado', { exact: true })).toBeVisible();
      await expect(salon.getByText(/^Elegiste el reformer/)).toHaveCount(0);
```

En «si le ganan el último lugar…», cambiar el nombre de la prueba por `'si le ganan el último lugar, el salón se queda lleno y la manda al horario'` y la línea 121 por:

```ts
      await expect(p.getByRole('region', { name: 'El salón' }).getByRole('alert')).toHaveText('Alguien tomó el último lugar y la clase se llenó.');
      await expect(p.getByText('No se usó ninguna clase de tu paquete.')).toBeVisible();
      await expect(p.getByRole('group', { name: 'Elige tu reformer' }).getByRole('button', { name: /, libre$/ })).toHaveCount(0);
```

(las líneas 122 a 127 se quedan: «Ver el horario» con el foco y sin botón de reservar).

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar`
Expected: FAIL en «Lugar tomado» y «Clase llena» (el aviso todavía va fuera del salón y la llena dice «Esta clase está llena.»).

- [ ] **Step 4: El sacudido.** En `src/app/alumna/alumna.css`, abajo de `.a-tiembla { … }`:

```css
/* Le ganaron el lugar: se sacude todo el salón, una vez (`l-sacude` de mas-2c.css). */
@keyframes a-sacude {
  0%,
  100% {
    transform: translateX(0);
  }
  15% {
    transform: translateX(-5px);
  }
  30% {
    transform: translateX(5px);
  }
  45% {
    transform: translateX(-4px);
  }
  60% {
    transform: translateX(4px);
  }
  75% {
    transform: translateX(-2px);
  }
  90% {
    transform: translateX(2px);
  }
}
.a-sacude {
  animation: a-sacude 0.6s cubic-bezier(0.36, 0.07, 0.19, 0.97) 0.2s both;
}
```

y en el bloque `@media (prefers-reduced-motion: reduce)` del final, en la primera lista (`.a-sube, .a-tiembla, .a-elige`), agregar `.a-sacude`.

- [ ] **Step 5: El salón.** En `src/components/alumna/reservar/salon.tsx`:

Cambiar los imports y `Props`:

```tsx
import { Check, Info, User } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Seat } from '@/lib/alumna/clase';
import { cn } from '@/lib/utils';
import { CamaSvg } from './cama';

type Props = {
  seats: Seat[];
  chosen: string | null;
  onChoose: (id: string) => void;
  disabled?: boolean;
  /** El reformer que le acaban de ganar: dice «Ocupado» en tierra (lectura 22). */
  recien?: string | null;
  /** Cuántas veces le han ganado el lugar: cada vez que sube, el salón se sacude una vez. */
  sacude?: number;
  /** Lo que va abajo de los reformers en lugar de «Elegiste el reformer N» (el aviso de lugar tomado). */
  aviso?: ReactNode;
};

/** El aviso dentro del salón: al centro, ícono y letra en tierra, sin línea (`.nota.err.sin-l`). Una frase por renglón. */
export function SalonAviso({ lineas }: { lineas: string[] }) {
  return (
    <p role="alert" className="flex w-full items-center justify-center gap-2 text-center text-sm leading-normal text-em [text-wrap:balance]">
      <Info aria-hidden className="size-[18px] shrink-0" strokeWidth={1.6} />
      <span>
        {lineas.map((l) => (
          <span key={l} className="block">
            {l}
          </span>
        ))}
      </span>
    </p>
  );
}
```

Cambiar la firma, el `<section>` y el estado de cada reformer:

```tsx
export function Salon({ seats, chosen, onChoose, disabled, recien = null, sacude = 0, aviso }: Props) {
  const number = seats.find((s) => s.id === chosen && s.free)?.number;
  return (
    // `key`: cada vez que le ganan el lugar se vuelve a montar y el sacudido corre otra vez.
    <section
      key={sacude}
      aria-label="El salón"
      className={cn('flex flex-col items-center gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:gap-3.5 lg:px-3', sacude > 0 && 'a-sacude')}
    >
```

En el `map`, el estado y su texto:

```tsx
          const estado = !s.free ? (s.id === recien ? 'recien' : 'tomado') : s.id === chosen ? 'tuyo' : 'libre';
          const ocupado = estado === 'tomado' || estado === 'recien';
```

y en el botón: `aria-label={`Reformer ${s.number}, ${estado === 'recien' ? 'se acaba de ocupar' : estado === 'tomado' ? 'ocupado' : estado === 'tuyo' ? 'el tuyo' : 'libre'}`}`, `disabled={ocupado || disabled}`; el número: `estado === 'tuyo' ? <Check …/> : ocupado ? <User …/> : s.number` con el color `ocupado ? 'text-ink/45'`; y el renglón de abajo:

```tsx
              <span aria-hidden className={cn(estado === 'recien' && 'font-medium whitespace-nowrap text-em')}>
                {estado === 'recien' ? 'Ocupado' : estado === 'tomado' ? ' ' : estado === 'tuyo' ? 'Tuyo' : 'Libre'}
              </span>
```

Al final, el renglón «Elegiste…» cede su lugar al aviso:

```tsx
      {aviso ??
        (number ? (
          <p className="text-sm leading-[1.45] text-(--a-txt2)">
            Elegiste el <b className="font-medium text-ink">reformer {number}</b>
          </p>
        ) : null)}
```

- [ ] **Step 6: Reservar carga, el aviso dentro del salón y el último lugar.** En `src/components/alumna/reservar/lugar-panel.tsx`:

En `useReservar`, abajo de `const [tomado, setTomado] = useState(false);`:

```ts
  /** El reformer que le acaban de ganar (lectura 22) y cuántas veces ha pasado (cada una sacude el salón). */
  const [recien, setRecien] = useState<string | null>(null);
  const [sacude, setSacude] = useState(0);
```

en la rama `if (r.data.kind === 'tomado')`, antes de `setSeats`:

```ts
        setRecien(chosen);
        setSacude((n) => n + 1);
```

y el `return` del hook: `return { seats, chosen, choose, tomado, llena, recien, sacude, error, offline, pending: pending || hecha, reservar };`

En `LugarCuerpo`:
- `const closed = clase.closed;` (la llena por carrera ya no es `closed`: el salón se queda, lectura 22). El `useEffect` del foco sigue igual (`r.llena`).
- El salón y la nota:

```tsx
  const aviso = r.llena ? <SalonAviso lineas={['Alguien tomó el último lugar y la clase se llenó.']} /> : r.tomado ? <SalonAviso lineas={['Alguien acaba de tomar ese lugar.', 'Elige otro.']} /> : undefined;
  return (
    <>
      <Salon seats={r.seats} chosen={r.chosen} onChoose={r.choose} disabled={r.pending || r.llena} recien={r.recien} sacude={r.sacude} aviso={aviso} />
      <ANotice icon={Clock}>
        {clase.notaLineas.map((l) => (
          <span key={l} className="block">
            {l}
          </span>
        ))}
      </ANotice>
      {r.error ? <ANotice tone="error">{r.error}</ANotice> : null}
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {r.llena ? (
          <>
            <Link ref={salida} href={horarioHref(clase.date, coach)} className={aButton({ block: true })}>
              Ver el horario
            </Link>
            <small className="text-sm leading-[21px] text-(--a-txt2)">No se usó ninguna clase de tu paquete.</small>
          </>
        ) : clase.credit.kind === 'ok' ? (
          <>
            <AButton block loading={r.pending} disabled={!r.chosen} onClick={r.reservar} failed={r.offline} aria-describedby={r.offline ? fallaId : undefined}>
              {r.pending ? 'Reservando…' : `Reservar el lugar ${number ?? ''}`}
            </AButton>
            {r.offline ? <ASinInternet id={fallaId} /> : null}
            <small className="text-sm leading-[21px] text-(--a-txt2)">{clase.credit.line}</small>
          </>
        ) : (
          // El botón apagado: igual que hoy (lo cambia la tarea 21).
          <>
            <AButton block disabled>
              Reservar el lugar {number ?? ''}
            </AButton>
            <div className="flex w-full items-center justify-between gap-3">
              <span className="text-sm text-(--a-txt2)">{clase.credit.text}</span>
              {clase.credit.paquetes ? (
                <Link href="/paquetes" className={aButton({ variant: 'outline', size: 'sm' })}>
                  Ver paquetes
                </Link>
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
```

  Importar `SalonAviso` de `./salon`. El bloque `if (closed) { … }` se queda como está (lo cambia la tarea 22); quitar de él el `aria-describedby`/`avisoId` solo si `tsc` o el lint lo piden.

- [ ] **Step 7: Correr y mirar.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar`, `P test tests/alumna-clase.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

Mirar a 390 y 1440 px contra el grupo A del artifact: el aviso al centro y en dos renglones dentro del salón; «Ocupado» en tierra; el salón se sacude una vez (quieto con «reducir movimiento»); «Reservando…» con su aro; la nota de llegada en dos renglones también en la hoja normal.

- [ ] **Step 8: Commit.**

```bash
git add src/lib/alumna/clase.ts src/components/alumna/reservar/salon.tsx src/components/alumna/reservar/lugar-panel.tsx src/app/alumna/alumna.css tests/alumna-clase.test.ts tests/e2e/reservar.alumna.ts
git commit -m "Alumnas: lugar tomado como se cerró (el salón se sacude, «Ocupado» en tierra, el aviso dentro del salón y el último lugar), «Reservando…» y la nota en dos renglones"
```

---

### Task 17: La pestaña Paquetes

Dibujo: grupo B del artifact («Paquetes», celular y computadora; controles «Cómo está su paquete», «Los paquetes que vende el estudio» y «Quién la ve»). Usa la lectura de la tarea 18 (`loadTuPaquete`, y `Plan` con `ficha`, `ritmo`, `por`, `detalle`, `incluye` y `perClassLabel`). «Ver movimientos» abre su pantalla en la tarea 20. Spec, sección 5, «Paquetes».

- **Celular:** el boleto arriba, sin título; «Sin contratos, sin permanencia» y «Más clases» (o «Elige tu paquete»); la lista; «Bueno saber» en una tarjeta con los tres.
- **Computadora:** al centro, «Paquetes», las fichas «¿Cuántas clases quieres?», el elegido en grande y «Lo que te sale cada clase». A la derecha, «Tu paquete» y «Bueno saber».
- **El recomendado** lleva su sello tierra y no va en carbón, en toda la app. Eso cambia también la tira de precios del horario sin cuenta.

**Files:**
- Create: `src/components/alumna/paquetes/boleto.tsx`, `planes-lista.tsx`, `elige.tsx`, `bueno-saber.tsx`
- Create: `src/app/alumna/(app)/paquetes/page.tsx`
- Modify: `src/components/alumna/horario/precios.tsx` (el recomendado sin carbón)
- Test: `tests/e2e/paquetes.alumna.ts`

- [ ] **Step 1: Pruebas de navegador, que fallan.** Crear `tests/e2e/paquetes.alumna.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, NUNCA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/**
 * Tu paquete: en celular, su sección arriba de la página; en computadora, la columna derecha. La página pinta las dos
 * versiones y esconde una con CSS: `getByRole` no ve la escondida, `getByText` sí (por eso los `filter({ visible: true })`).
 */
const tuPaquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

test.describe('Paquetes, con quien ya tomó clase', () => {
  test.use({ storageState: ALUMNA });

  test('su paquete en el boleto, con «Ver movimientos» y «Congelar», y lo que vende el estudio sin comprar', async ({ page }) => {
    await visit(page, '/paquetes');
    const tu = tuPaquete(page);
    await expect(tu.getByText(/^clases? te queda/)).toBeVisible();
    await expect(tu.getByText(/^de 12 · vence \d+ \w+$/)).toBeVisible();
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveAttribute('href', '/paquetes?ver=movimientos');
    await expect(tu.getByRole('link', { name: 'Congelar' })).toHaveAttribute('href', '/congelar');
    await expect(page.getByText('Bueno saber', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Si viajas', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Comprar/ })).toHaveCount(0);
    await expect(page.getByText('Clase muestra')).toHaveCount(0);
    if (esComputadora(page)) {
      const fichas = page.getByRole('radiogroup', { name: '¿Cuántas clases quieres?' });
      // Abre con el recomendado elegido.
      await expect(fichas.getByRole('radio', { checked: true })).toHaveCount(1);
      await expect(page.getByText('Recomendado').filter({ visible: true })).toBeVisible();
      await fichas.getByRole('radio', { name: '16 clases' }).click();
      await expect(fichas.getByRole('radio', { name: '16 clases' })).toBeChecked();
      await expect(page.getByRole('heading', { name: 'Para venir 2 o 3 veces por semana.' })).toBeVisible();
      await expect(page.getByText('Lo que te sale cada clase')).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'Más clases' })).toBeVisible();
      await expect(page.getByText('12 clases', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });
});

test.describe('Paquetes, con quien nunca ha tenido paquete', () => {
  test.use({ storageState: NUNCA });

  test('«Aún sin paquete», sin pie, y sale la clase muestra', async ({ page }) => {
    await visit(page, '/paquetes');
    const tu = tuPaquete(page);
    await expect(tu.getByText('Aún sin paquete')).toBeVisible();
    await expect(tu.getByText('Elige el tuyo')).toBeVisible();
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveCount(0);
    if (esComputadora(page)) await expect(page.getByRole('radio', { name: 'Clase muestra' })).toBeVisible();
    else {
      await expect(page.getByRole('heading', { name: 'Elige tu paquete' })).toBeVisible();
      await expect(page.getByText('Clase muestra', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });
});
```

Si los nombres o precios de `scripts/e2e-prepare.ts` (los de `seed-data.ts`) no traen «16 clases» con 45 días, ajustar la ficha y la frase de la prueba a un paquete que sí esté, sin cambiar lo que prueba.

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora paquetes`
Expected: FAIL: `/paquetes` responde 404.

- [ ] **Step 2: El boleto.** Crear `src/components/alumna/paquetes/boleto.tsx` (`boleto2` con talón carbón y `pase-pie` de `mas-comp2.css`; medidas: tarjeta de radio 20, talón de 96 px de ancho con el número de 44 px y «CLASES» en 10 px espaciado, línea punteada marfil a la derecha del talón, renglones de 20 px de aire; el pie de 48 px con una línea fina arriba y entre los dos botones):

```tsx
import { CalendarDays, List, Snowflake } from 'lucide-react';
import Link from 'next/link';
import { ANotice } from '@/components/alumna/notice';
import type { PieAccion, TuPaqueteVista } from '@/lib/alumna/tu-paquete';
import { cn } from '@/lib/utils';

/** El ∞ del diseño (`INF` de mas-comp.js). */
export function Infinito({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 24" aria-hidden className={cn('h-5 w-10 fill-none stroke-current [stroke-width:2.2]', className)}>
      <path d="M24 12c-3.5-5-6.5-7.5-10.5-7.5a7.5 7.5 0 0 0 0 15c4 0 7-2.5 10.5-7.5zm0 0c3.5 5 6.5 7.5 10.5 7.5a7.5 7.5 0 0 0 0-15c-4 0-7 2.5-10.5 7.5z" />
    </svg>
  );
}

const ICONO: Record<PieAccion['id'], typeof List> = { movimientos: List, congelar: Snowflake, quitar: Snowflake, solicitud: Snowflake };

/**
 * Tu paquete (`tuPaq` de mas-2c.js): el boleto con el talón carbón, los paquetes si son varios, el pie con lo que
 * puede hacer y, abajo, el aviso de la solicitud en revisión o del paquete que empieza otro día. Solo pinta: los
 * textos salen de `tuPaqueteVista` (tarea 18).
 */
export function TuPaqueteBoleto({ vista }: { vista: TuPaqueteVista }) {
  const v = vista;
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-[20px] bg-(--a-card) shadow-(--a-card-shadow)">
        <div aria-label={v.aria} role="group" className="flex items-stretch gap-4">
          <span
            aria-hidden
            className={cn(
              "relative flex w-24 shrink-0 flex-col items-center justify-center gap-0.5 bg-ink px-2.5 py-3 text-background after:absolute after:inset-y-2 after:-right-px after:border-r-2 after:border-dashed after:border-(--a-card) after:content-['']",
              v.apagado && '[&>b]:opacity-45',
            )}
          >
            {v.big === null ? <Infinito /> : <b className="font-heading text-[44px] leading-none font-normal">{v.big}</b>}
            <i className="text-[10px] font-semibold tracking-[.15em] uppercase not-italic opacity-75">{v.unidad}</i>
          </span>
          <span aria-hidden className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-5 pr-5 text-[17px] leading-[1.3]">
            <b className="font-medium">{v.titulo}</b>
            <span className="flex flex-wrap items-center gap-[5px] text-sm text-(--a-txt2)">
              {v.copo ? <Snowflake className="size-3.5 text-[#557a96]" strokeWidth={1.8} /> : null}
              {v.sub}
              {v.acento ? <b className="font-medium text-em">{v.acento}</b> : null}
            </span>
          </span>
        </div>
        {v.renglones.length > 0 ? (
          <>
            <ul className="flex flex-col px-5 pt-0.5">
              {v.renglones.map((r) => (
                <li key={`${r.titulo}-${r.sub}`} className="flex items-baseline justify-between gap-3 border-t border-(--a-hair) py-2.5">
                  <b className="font-medium">{r.titulo}</b>
                  <span className="text-sm text-(--a-txt2)">{r.sub}</span>
                </li>
              ))}
            </ul>
            {v.nota ? <p className="px-5 pb-3.5 text-sm text-(--a-txt2)">{v.nota}</p> : null}
          </>
        ) : null}
        {v.pie.length > 0 ? (
          <div className="flex border-t border-(--a-hair)">
            {v.pie.map((a) => {
              const Icon = ICONO[a.id];
              return (
                <Link key={a.id} href={a.href} className="flex min-h-12 flex-1 items-center justify-center gap-2 text-sm font-medium outline-none not-first:border-l not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background">
                  <Icon aria-hidden className={cn('size-4', a.id !== 'movimientos' && 'text-[#557a96]')} strokeWidth={1.7} />
                  {a.label}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
      {v.aviso ? (
        <ANotice icon={v.aviso.icono === 'copo' ? Snowflake : CalendarDays} className="-mt-1">
          {v.aviso.texto}
        </ANotice>
      ) : null}
    </div>
  );
}
```

  Si el dibujo pinta el copo del pie en carbón y no en azul, manda el dibujo: mirar `.pase-pie .ic` y `ic(a[0], a[2])` con la clase `copo` en `linea.css`.

- [ ] **Step 3: La lista de celular y «Bueno saber».** Crear `src/components/alumna/paquetes/planes-lista.tsx` (`paqCelX`, `.pq-r` de `mas-comp.css`):

```tsx
import { Layers } from 'lucide-react';
import type { Plan } from '@/lib/alumna/precios';
import { cn } from '@/lib/utils';

/** El sello del recomendado: tierra, sin carbón en la tarjeta (en toda la app). */
export function Sello({ className }: { className?: string }) {
  return <span className={cn('absolute -top-3 rounded-full bg-em px-4 py-1 text-xs leading-4 font-medium tracking-[.025em] whitespace-nowrap text-white uppercase', className)}>Recomendado</span>;
}

/** «Por ahora no hay paquetes a la venta.» (`sinPaquetes`). */
export function SinPaquetes() {
  return (
    <div className="flex items-center gap-3.5 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-background">
        <Layers className="size-5" strokeWidth={1.6} />
      </span>
      <span className="flex flex-col gap-0.5">
        <b className="font-medium">Por ahora no hay paquetes a la venta.</b>
        <span className="text-sm text-(--a-txt2)">Escríbenos y te ayudamos a conseguir el tuyo.</span>
      </span>
    </div>
  );
}

/** Celular: un renglón por paquete, en tarjeta. Con el 3 cada renglón abre la compra (y lleva su flecha). */
export function PlanesLista({ plans }: { plans: Plan[] }) {
  if (plans.length === 0) return <SinPaquetes />;
  return (
    <ul className="flex flex-col gap-2.5">
      {plans.map((p) => (
        <li key={p.id} className={cn('relative flex items-center gap-3 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)', p.recommended && 'mt-3')}>
          {p.recommended ? <Sello className="left-4" /> : null}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="font-heading text-xl leading-6 font-normal">{p.name}</b>
            <span className="text-sm text-(--a-txt2)">{p.detalle}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            <b className="font-heading text-xl leading-6 font-normal">{p.price}</b>
            <span className="text-sm text-(--a-txt2)">{p.por}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
```

Crear `src/components/alumna/paquetes/bueno-saber.tsx` (`sabeTj`, `.sb-t` y `.sb-r`; los textos de `NOTAS_PQ`, con los valores de las reglas):

```tsx
import { ArrowLeftRight, Clock, Snowflake } from 'lucide-react';
import type { BookingRules } from '@/lib/booking/rules';

/** Las tres notas de Paquetes, en una tarjeta. Los números salen de las reglas, con sus casos en cero. */
export function buenoSaber(rules: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'>): [string, string][] {
  const llega = rules.llegaMinutosAntes === 0 ? 'Llega puntual' : `Llega ${rules.llegaMinutosAntes} ${rules.llegaMinutosAntes === 1 ? 'minuto' : 'minutos'} antes`;
  const cancela = rules.cancelarHoras === 0 ? 'Cancela sin costo hasta que empiece' : `Cancela sin costo hasta ${rules.cancelarHoras} ${rules.cancelarHoras === 1 ? 'hora' : 'horas'} antes`;
  return [
    ['Antes de venir', `${llega} y trae calcetas antiderrapantes y agua.`],
    ['Si no puedes ir', `${cancela} y tu clase regresa a tu paquete.`],
    ['Si viajas', 'Si viajas o te enfermas, tus días dejan de correr y tu paquete te espera.'],
  ];
}

const ICONOS = [Clock, ArrowLeftRight, Snowflake];

export function BuenoSaber({ rules }: { rules: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'> }) {
  return (
    <div className="rounded-[24px] bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow) lg:px-[18px] lg:py-0.5">
      {buenoSaber(rules).map(([t, p], i) => {
        const Icon = ICONOS[i];
        return (
          <div key={t} className="flex gap-3.5 py-3.5 not-first:border-t not-first:border-(--a-hair)">
            <span aria-hidden className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-background">
              <Icon className="size-[18px]" strokeWidth={1.6} />
            </span>
            <span className="flex flex-col gap-0.5">
              <b className="font-medium">{t}</b>
              <span className="text-sm text-(--a-txt2)">{p}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
```

Agregar a `tests/alumna-precios.test.ts` (ya existe; el import va arriba, con los demás):

```ts
import { buenoSaber } from '@/components/alumna/paquetes/bueno-saber';

describe('Bueno saber', () => {
  it('con las reglas de hoy y con ceros', () => {
    expect(buenoSaber({ llegaMinutosAntes: 10, cancelarHoras: 6 })[0][1]).toBe('Llega 10 minutos antes y trae calcetas antiderrapantes y agua.');
    expect(buenoSaber({ llegaMinutosAntes: 0, cancelarHoras: 0 })[1][1]).toBe('Cancela sin costo hasta que empiece y tu clase regresa a tu paquete.');
  });
});
```

- [ ] **Step 4: Elegir en computadora.** Crear `src/components/alumna/paquetes/elige.tsx` (`pgPaq2c`; `.pe-s`, `.pe-o`, `.pe-d` y `.pe-bar` de `mas-comp2.css`: fichas de 84 px de alto y radio 20 con 10 px entre ellas; la elegida en carbón; el punto tierra del recomendado arriba a la derecha; la tarjeta grande de 28 px de aire con la columna del precio de 200 px; las barras de 6 px, la elegida en tierra):

```tsx
'use client';

import { Check } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { ET } from '@/components/alumna/et';
import type { Plan } from '@/lib/alumna/precios';
import { cn } from '@/lib/utils';
import { Infinito } from './boleto';
import { Sello, SinPaquetes } from './planes-lista';

/**
 * Computadora: «¿Cuántas clases quieres?» con una ficha por paquete (el número y su nombre sin el número), el elegido en
 * grande con «Para venir N veces por semana» y «Lo que te sale cada clase». Abre con el recomendado. Sin comprar: el 3
 * pone «Comprar» en la tarjeta grande.
 */
export function PaquetesElige({ plans }: { plans: Plan[] }) {
  const inicial = Math.max(0, plans.findIndex((p) => p.recommended));
  const [sel, setSel] = useState(inicial);
  const fichas = useRef<(HTMLButtonElement | null)[]>([]);
  if (plans.length === 0) return <SinPaquetes />;
  const p = plans[Math.min(sel, plans.length - 1)];
  const tope = Math.max(...plans.map((x) => x.perClassCents ?? 0));
  const columnas = plans.length > 6 ? Math.ceil(plans.length / 2) : plans.length;
  const mover = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + plans.length) % plans.length;
    setSel(j);
    fichas.current[j]?.focus();
  };
  return (
    <div className="flex flex-col gap-6">
      <p id="cuantas" className="font-medium">
        ¿Cuántas clases quieres?
      </p>
      <div role="radiogroup" aria-labelledby="cuantas" className="-mt-3 grid gap-2.5" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
        {plans.map((x, i) => {
          const on = x === p;
          return (
            <button
              key={x.id}
              ref={(el) => {
                fichas.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={x.name}
              tabIndex={on ? 0 : -1}
              onClick={() => setSel(i)}
              onKeyDown={(e) => mover(e, i)}
              className={cn(
                'relative flex min-h-[84px] flex-col items-center justify-center gap-0.5 rounded-[20px] bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-[background-color,color,transform] duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
                on ? 'bg-ink text-background' : 'hover:-translate-y-[3px] motion-reduce:hover:translate-y-0',
              )}
            >
              {x.classes === null ? <Infinito /> : <b className="font-heading text-[30px] leading-none font-normal">{x.classes}</b>}
              <i className={cn('px-1.5 text-center text-[10px] leading-[1.35] font-semibold tracking-[.14em] uppercase not-italic', on ? 'text-background/75' : 'text-(--a-txt2)')}>{x.ficha}</i>
              {x.recommended ? <u aria-hidden className="absolute top-2.5 right-3 size-2 rounded-full bg-em" /> : null}
            </button>
          );
        })}
      </div>
      <section aria-live="polite" className={cn('relative grid grid-cols-[minmax(0,1fr)_200px] items-center gap-6 rounded-[24px] bg-(--a-card) p-7 shadow-(--a-card-shadow)', p.recommended && 'mt-2')}>
        {p.recommended ? <Sello className="left-7" /> : null}
        <div className="flex flex-col gap-2">
          <p className={ET}>{p.name}</p>
          <h2 className="font-heading text-[28px] leading-[1.1] tracking-normal">{`${p.ritmo ?? (p.subtitle || p.name)}.`}</h2>
          <ul className="flex flex-col gap-2 pt-1">
            {p.incluye.map((l) => (
              <li key={l} className="flex items-center gap-2 text-sm text-(--a-txt2)">
                <Check aria-hidden className="size-4 text-em-photo" strokeWidth={2.4} />
                {l}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <b className="font-heading text-[32px] leading-none font-normal">{p.price}</b>
          <span className="text-sm text-(--a-txt2)">{p.por}</span>
          {/* El 3 pone aquí «Comprar» (`btn('sec xs w', 'Comprar')` en pgPaq2c). */}
        </div>
      </section>
      <section aria-labelledby="cada-clase" className="flex flex-col gap-2.5">
        <p id="cada-clase" className={ET}>
          Lo que te sale cada clase
        </p>
        <ul className="flex flex-col gap-2">
          {plans
            .filter((x) => x.perClassCents)
            .map((x) => (
              <li key={x.id} className={cn('grid grid-cols-[110px_minmax(0,1fr)_52px] items-center gap-3 text-sm text-(--a-txt2)', x === p && 'font-medium text-ink')}>
                <span className="truncate">{x.name}</span>
                <i aria-hidden className="h-1.5 rounded-[3px] bg-ink/8">
                  <b className={cn('block h-full rounded-[3px]', x === p ? 'bg-em' : 'bg-ink/30')} style={{ width: `${((x.perClassCents! / tope) * 100).toFixed(1)}%` }} />
                </i>
                <span className="text-right font-heading text-[15px]">{x.perClassLabel}</span>
              </li>
            ))}
        </ul>
        {plans.some((x) => x.classes === null) ? <p className="text-sm text-(--a-txt2)">El ilimitado no tiene precio por clase: depende de cuántas vengas.</p> : null}
      </section>
    </div>
  );
}
```

- [ ] **Step 5: La página.** Crear `src/app/alumna/(app)/paquetes/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { TuPaqueteBoleto } from '@/components/alumna/paquetes/boleto';
import { BuenoSaber } from '@/components/alumna/paquetes/bueno-saber';
import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { hasTakenClass, loadPlans } from '@/lib/alumna/precios';
import { getAlumna } from '@/lib/alumna/session';
import { loadTuPaquete } from '@/lib/alumna/tu-paquete';
import { getBookingRules } from '@/lib/booking/rules';

export const metadata: Metadata = { title: 'Paquetes' };

/**
 * Paquetes (spec, sección 5; Qfe894A7… v3, grupo B): tu paquete en el boleto, con lo que puede hacer en su pie, y lo
 * que vende el estudio, sin comprar (el 3 agrega la compra, «Regala clases» y «Actívala aquí»).
 */
export default async function PaquetesPage() {
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar y de regreso aquí. Con un paso pendiente, lo hace el layout.
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent('/paquetes')}`);
  const now = new Date();
  const [rules, taken, tu] = await Promise.all([getBookingRules(db), hasTakenClass(db, alumna.id), loadTuPaquete(db, alumna.id, now)]);
  const plans = await loadPlans(db, { trial: !taken });
  const nada = tu.t.kind === 'sin';
  return (
    <AppColumns
      railLabel="Tu paquete"
      railDesktopOnly
      rail={
        <>
          <section aria-labelledby="rail-paquete" className="flex flex-col gap-3">
            <h2 id="rail-paquete" className={ET}>
              Tu paquete
            </h2>
            <TuPaqueteBoleto vista={tu.vista} />
          </section>
          {/* El 3 pone aquí «Regala clases» y «¿Te regalaron una? Actívala aquí» (`regala2c`). */}
          <section aria-labelledby="rail-saber" className="flex flex-col gap-3">
            <h2 id="rail-saber" className={ET}>
              Bueno saber
            </h2>
            <BuenoSaber rules={rules} />
          </section>
        </>
      }
    >
      <Marca className="lg:hidden" />
      <header className="hidden flex-col gap-1.5 lg:flex">
        <p className={ET}>Sin contratos, sin permanencia</p>
        <h1 className="font-heading text-[40px] leading-[1.1] tracking-[-0.025em]">Paquetes</h1>
      </header>
      <h1 className="sr-only lg:hidden">Paquetes</h1>
      <section aria-label="Tu paquete" className="lg:hidden">
        <TuPaqueteBoleto vista={tu.vista} />
      </section>
      <section aria-labelledby="mas-clases" className="flex flex-col gap-3 lg:hidden">
        <div className="flex flex-col gap-1">
          <p className={ET}>Sin contratos, sin permanencia</p>
          <h2 id="mas-clases" className="font-heading text-[28px] leading-[1.1] tracking-normal">
            {nada ? 'Elige tu paquete' : 'Más clases'}
          </h2>
        </div>
        {/* El 3 hace que cada renglón abra la compra. */}
        <PlanesLista plans={plans} />
      </section>
      {/* El 3 pone aquí «Para alguien más · Regala clases» (`regalaT`). */}
      <section aria-labelledby="saber" className="flex flex-col gap-3 lg:hidden">
        <h2 id="saber" className={ET}>
          Bueno saber
        </h2>
        <BuenoSaber rules={rules} />
      </section>
      <div className="hidden lg:block">
        <PaquetesElige plans={plans} />
      </div>
    </AppColumns>
  );
}
```

  Si `revisarAccesibilidad` se queja de dos `h1`, quitar el `sr-only` y dejar un solo `h1` con `className="sr-only lg:not-sr-only …"`.

- [ ] **Step 6: El recomendado sin carbón, también en el horario sin cuenta.** En `src/components/alumna/horario/precios.tsx`, en `PlanCards`, quitar `p.recommended && 'lg:bg-ink lg:text-background lg:shadow-[0_8px_40px_rgb(44_44_44/0.25)]'` del `<li>` y los `p.recommended && 'lg:text-background/60'`, `'lg:bg-white/10'`, `'lg:text-background/80'` y `'lg:bg-em-photo/30 lg:text-background'` de sus piezas; el sello se queda. Cambiar el comentario: «El recomendado lleva su sello tierra y no va en carbón, en toda la app (`CORRECCIONES-CODIGO.md`, sección D).»

- [ ] **Step 7: Correr, mirar y commit.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora paquetes horario`, `P test`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

Mirar a 390 y 1440 px contra el grupo B del artifact, con «Cómo está su paquete» en sus nueve casos (se arman en local con `P reservas:paquete` y las fechas a mano, o con una prueba de capturas) y «Los paquetes que vende el estudio» con «ninguno» (vaciar `visible` en local).

```bash
git add "src/app/alumna/(app)/paquetes" src/components/alumna/paquetes src/components/alumna/horario/precios.tsx tests/e2e/paquetes.alumna.ts tests/alumna-precios.test.ts
git commit -m "Alumnas: la pestaña Paquetes como se cerró (tu paquete en el boleto con su pie, la lista en celular, las fichas con nombre en computadora y Bueno saber); el recomendado sin carbón en toda la app"
```

---

### Task 18: La lectura de Paquetes

Lo que pinta el boleto en cada caso (spec, sección 5, «Paquetes»; lecturas 23 y 24) y lo que le falta a `Plan` para las fichas y la lista. Usa `loadPausas` del 2d (`src/lib/alumna/congelar.ts`), que ya dice si un paquete está en pausa o tiene una solicitud en revisión.

**Files:**
- Create: `src/lib/alumna/tu-paquete.ts`
- Modify: `src/lib/alumna/precios.ts` (`Plan`, `planFrom`, `ritmo`, `fichaNombre`)
- Test: `tests/alumna-tu-paquete.test.ts`, `tests/alumna-precios.test.ts`

- [ ] **Step 1: Pruebas que fallan, de `Plan`.** `tests/alumna-precios.test.ts` ya existe, con `const tipo = { … }` (un objeto) y su import de `@/lib/alumna/precios`:
  - sumar `fichaNombre` y `ritmo` a ese import (no repetir `planFrom`);
  - en «un paquete de varias clases dice cuánto sale cada una», el primer `toEqual(...)` pasa a `toMatchObject(...)` (el plan gana campos nuevos);
  - agregar al final del archivo:

```ts
/** Un tipo de paquete de prueba, a partir del `tipo` de arriba. */
const tipoDe = (o: Partial<typeof tipo> & { classes?: number | null }) => ({ ...tipo, ...o });

describe('para qué alcanza un paquete (F5)', () => {
  it.each([
    [8, 30, 'Para venir 2 veces por semana'],
    [12, 30, 'Para venir 3 veces por semana'],
    [16, 45, 'Para venir 2 o 3 veces por semana'],
    [4, 15, 'Para venir 2 veces por semana'],
    [2, 30, 'Para venir 1 vez por semana'],
    [null, 30, 'Para venir las veces que quieras'],
    [1, 30, null],
  ] as const)('%s clases en %s días', (classes, dias, texto) => {
    expect(ritmo(classes, dias)).toBe(texto);
  });
});

describe('el nombre de cada ficha (F6)', () => {
  it.each([
    ['8 clases', 8, 'clases'],
    ['8 clases de mañana', 8, 'clases de mañana'],
    ['Clase muestra', 1, 'muestra'],
    ['Clase suelta', 1, 'suelta'],
    ['Ilimitado', null, 'sin límite'],
    ['Ilimitado de tres meses', null, 'de tres meses'],
  ] as const)('%s', (name, classes, ficha) => {
    expect(fichaNombre(name, classes)).toBe(ficha);
  });
});

describe('lo que trae cada plan para Paquetes', () => {
  it('uno de clases', () => {
    expect(planFrom(tipoDe({}))).toMatchObject({ classes: 8, ficha: 'clases', ritmo: 'Para venir 2 veces por semana', por: '$181 por clase', detalle: 'Vigencia 30 días', incluye: ['8 clases de Reformer', 'Vigencia 30 días'], perClassCents: 18125, perClassLabel: '$181' });
  });
  it('la clase muestra y el Ilimitado', () => {
    expect(planFrom(tipoDe({ name: 'Clase muestra', classes: 1, priceCents: 15000, subtitle: 'Tu primera clase', isTrial: true }))).toMatchObject({ ficha: 'muestra', ritmo: null, por: 'una clase', detalle: 'Tu primera clase', perClassCents: 15000, perClassLabel: '$150' });
    expect(planFrom(tipoDe({ name: 'Ilimitado', classes: null, priceCents: 340000 }))).toMatchObject({ ficha: 'sin límite', ritmo: 'Para venir las veces que quieras', por: 'sin límite', perClassCents: null, perClassLabel: null });
  });
});
```

Run: `P test tests/alumna-precios.test.ts`
Expected: FAIL (`ritmo` y `fichaNombre` no existen).

- [ ] **Step 2: `Plan` con lo de Paquetes.** En `src/lib/alumna/precios.ts`:

En el tipo `Plan`, abajo de `trial`:

```ts
  /** Vacío = ilimitado. */
  classes: number | null;
  subtitle: string;
  /** El nombre de la ficha de computadora: el del paquete sin su número (F6). */
  ficha: string;
  /** «Para venir 2 veces por semana», o null con una sola clase (F5). */
  ritmo: string | null;
  /** A la derecha del precio en Paquetes: «$181 por clase», «una clase» o «sin límite». */
  por: string;
  /** Abajo del nombre en la lista de celular: la vigencia, o el subtítulo con una sola clase. */
  detalle: string;
  /** Las palomitas de la tarjeta grande de computadora, todas («8 clases de Reformer», «Vigencia 30 días»). */
  incluye: string[];
  /** Lo que sale cada clase, en centavos, para las barras; null en el Ilimitado. */
  perClassCents: number | null;
  /** El mismo, escrito: «$181». */
  perClassLabel: string | null;
```

Abajo de `formatMXN`:

```ts
/**
 * Para qué alcanza (F5): las clases entre las semanas de vigencia. Parte decimal menor a 0.3, hacia abajo; mayor a
 * 0.7, hacia arriba; en medio, «N o N+1». Ilimitado: «las veces que quieras». Una sola clase: null.
 */
export function ritmo(classes: number | null, validityDays: number): string | null {
  if (classes === null) return 'Para venir las veces que quieras';
  if (classes < 2) return null;
  const r = classes / (validityDays / 7);
  const a = Math.floor(r);
  const f = r - a;
  let v = f < 0.3 ? [a] : f > 0.7 ? [a + 1] : [a, a + 1];
  if (v[0] < 1) v = [1];
  const veces = v.length > 1 ? `${v[0]} o ${v[1]} veces` : v[0] === 1 ? '1 vez' : `${v[0]} veces`;
  return `Para venir ${veces} por semana`;
}

/** El nombre de la ficha (F6): sin su número; «Clase muestra» → «muestra»; «Ilimitado» → «sin límite». */
export function fichaNombre(name: string, classes: number | null): string {
  let s = name.replace(/^\d+\s*/, '');
  if (classes === 1) s = s.replace(/^clase\s+/i, '');
  if (classes === null) s = s.replace(/^ilimitado\s*/i, '') || 'sin límite';
  return s;
}
```

En `planFrom`, la base gana los campos nuevos. Reemplazar el cuerpo por:

```ts
export function planFrom(t: PlanType): Plan {
  const vigencia = `Vigencia ${t.validityDays} ${t.validityDays === 1 ? 'día' : 'días'}`;
  const perClassCents = t.classes === null || t.classes <= 0 ? null : Math.round(t.priceCents / t.classes);
  const base = {
    id: t.id,
    key: t.key,
    name: t.name,
    price: formatMXN(t.priceCents),
    recommended: t.recommended,
    trial: t.isTrial,
    classes: t.classes,
    subtitle: t.subtitle,
    ficha: fichaNombre(t.name, t.classes),
    ritmo: ritmo(t.classes, t.validityDays),
    por: t.classes === null ? 'sin límite' : t.classes === 1 ? 'una clase' : perClassCents ? `${formatMXN(perClassCents)} por clase` : vigencia,
    detalle: t.classes === 1 ? t.subtitle || vigencia : vigencia,
    perClassCents,
    perClassLabel: perClassCents ? formatMXN(perClassCents) : null,
  };
  // Lo que ya dice abajo del precio no se repite en las palomitas de la tira del horario (`lines`); `incluye` las lleva todas.
  const plan = (mi: string, incluye: string[]): Plan => ({ ...base, mi, lines: incluye.filter((l) => l !== mi), incluye });
  if (t.classes === null) return plan(t.subtitle || 'Clases ilimitadas', ['Clases ilimitadas', vigencia]);
  if (t.classes === 1) return plan(t.subtitle || vigencia, ['1 clase de Reformer', t.subtitle || vigencia]);
  // Un tipo sin clases (dato mal capturado) no saca precio por clase: va como la clase suelta, sin «1 clase».
  if (t.classes <= 0) return plan(t.subtitle || vigencia, [vigencia]);
  return plan(`${formatMXN(t.priceCents / t.classes)} por clase`, [`${t.classes} clases de Reformer`, vigencia]);
}
```

Run: `P test tests/alumna-precios.test.ts tests/alumna-horario.test.ts` → PASS (las pruebas viejas de `planFrom` siguen: `mi` y `lines` no cambian).

- [ ] **Step 3: Pruebas que fallan, de tu paquete.** Crear `tests/alumna-tu-paquete.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import type { Pausa } from '@/lib/alumna/congelar';
import { loadTuPaquete, tuPaquete, tuPaqueteVista } from '@/lib/alumna/tu-paquete';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const HOY = '2026-11-30';
const rules = { venceAvisoDias: 5 };
const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-15', expiresOn: '2026-12-30', balance: 7, pauses: [], ...o });
const pausa = (from: string, to: string): Pausa => ({ estado: 'pausa', requestId: 'r', from, to, vence: '2026-12-30', reservas: [] });
const revision = (from: string, to: string): Pausa => ({ estado: 'revision', requestId: 'r', from, to, dias: 8, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-07', reservas: [] });
const vista = (pkgs: PackageView[], pz: [string, Pausa][] = []) => tuPaqueteVista(tuPaquete(pkgs, new Map(pz), HOY, rules), HOY);
const ids = (v: ReturnType<typeof vista>) => v.pie.map((a) => a.id);

describe('tu paquete en el boleto', () => {
  it('le quedan 7 de 8', () => {
    const v = vista([pkg({})]);
    expect(v).toMatchObject({ big: 7, unidad: 'clases', titulo: 'clases te quedan', sub: 'de 8 · vence 30 dic', acento: null, aviso: null, resumen: 'Te quedan 7 de 8 · vence 30 dic' });
    expect(ids(v)).toEqual(['movimientos', 'congelar']);
  });

  it('por vencer: la fecha cambia por «vence en 5 días», en tierra', () => {
    expect(vista([pkg({ balance: 2, expiresOn: '2026-12-05' })])).toMatchObject({ big: 2, sub: 'de 8 · ', acento: 'vence en 5 días' });
    expect(vista([pkg({ balance: 2, expiresOn: '2026-12-01' })]).acento).toBe('vence mañana');
    expect(vista([pkg({ balance: 2, expiresOn: HOY })]).acento).toBe('vence hoy');
  });

  it('Ilimitado', () => {
    expect(vista([pkg({ classes: null, balance: 0 })])).toMatchObject({ big: null, unidad: 'sin límite', titulo: 'Paquete ilimitado', sub: 'vence 30 dic', resumen: 'Ilimitado · vence 30 dic' });
  });

  it('en pausa: «Sigue» el día después de la pausa, con el copo y «Quitar la pausa»', () => {
    const v = vista([pkg({})], [['p1', pausa('2026-11-28', '2026-12-15')]]);
    expect(v).toMatchObject({ big: 7, titulo: 'clases, en pausa', sub: 'Sigue el 16 dic', copo: true, apagado: true, resumen: 'En pausa · sigue el 16 dic' });
    expect(v.pie.map((a) => [a.label, a.href])).toEqual([
      ['Ver movimientos', '/paquetes?ver=movimientos'],
      ['Quitar la pausa', '/paquetes?quitar=pausa'],
    ]);
  });

  it('una pausa aceptada que todavía no empieza: el boleto igual, y el pie ya ofrece quitarla (lectura 23)', () => {
    const v = vista([pkg({})], [['p1', pausa('2026-12-08', '2026-12-15')]]);
    expect(v).toMatchObject({ titulo: 'clases te quedan', copo: false });
    expect(ids(v)).toEqual(['movimientos', 'quitar']);
  });

  it('con una solicitud en revisión: el aviso abajo y «Ver mi solicitud»', () => {
    const v = vista([pkg({})], [['p1', revision('2026-12-08', '2026-12-15')]]);
    expect(v.aviso).toEqual({ icono: 'copo', texto: 'Pediste congelarlo del 8 al 15 de diciembre. Te avisamos en cuanto el estudio lo acepte.' });
    expect(v.pie.map((a) => [a.label, a.href])).toEqual([
      ['Ver movimientos', '/paquetes?ver=movimientos'],
      ['Ver mi solicitud', '/mis-clases'],
    ]);
    expect(vista([pkg({})], [['p1', revision('2026-11-28', '2026-12-03')]]).aviso!.texto).toBe('Pediste congelarlo del 28 de noviembre al 3 de diciembre. Te avisamos en cuanto el estudio lo acepte.');
  });

  it('se le terminó: «Se terminó», solo «Ver movimientos»', () => {
    const v = vista([pkg({ balance: 0 })]);
    expect(v).toMatchObject({ big: 0, titulo: 'clases te quedan', sub: 'Se terminó', resumen: 'Tu paquete se terminó' });
    expect(ids(v)).toEqual(['movimientos']);
    expect(vista([pkg({ expiresOn: '2026-11-20' })]).sub).toBe('Se terminó');
  });

  it('nunca ha tenido: «Aún sin paquete · Elige el tuyo», sin pie', () => {
    const v = vista([]);
    expect(v).toMatchObject({ big: 0, titulo: 'Aún sin paquete', sub: 'Elige el tuyo', pie: [] });
  });

  it('dos paquetes a la vez: la suma, uno por renglón y cuál se usa primero', () => {
    const v = vista([pkg({ balance: 2, expiresOn: '2026-12-12' }), pkg({ id: 'p2', classes: 12, balance: 12, startsOn: HOY, expiresOn: '2027-01-11' })]);
    expect(v).toMatchObject({ big: 14, titulo: 'clases te quedan', sub: 'en 2 paquetes', nota: 'Se usan primero las que vencen antes.', resumen: 'Te quedan 14 en 2 paquetes' });
    expect(v.renglones).toEqual([
      { titulo: '2 de 8 clases', sub: 'vencen el 12 dic' },
      { titulo: '12 de 12 clases', sub: 'vencen el 11 ene' },
    ]);
    expect(ids(v)).toEqual(['movimientos', 'congelar']);
  });

  it('empieza otro día: «clases te esperan», el aviso con la fecha y solo «Ver movimientos»', () => {
    const v = vista([pkg({ balance: 8, startsOn: '2026-12-07', expiresOn: '2027-01-06' })]);
    expect(v).toMatchObject({ big: 8, titulo: 'clases te esperan', sub: 'Empieza el 7 dic' });
    expect(v.aviso).toEqual({ icono: 'cal', texto: 'Empieza el lunes 7 de diciembre. Ya puedes apartar clases de ese día en adelante.' });
    expect(ids(v)).toEqual(['movimientos']);
  });
});

describe('tu paquete, desde la base', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });

  it('lee sus paquetes y sus pausas', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    expect((await loadTuPaquete(db, sofia, at(HOY, '09:00'))).t).toEqual({ kind: 'sin' });
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at(HOY, '09:00'));
    const { vista: v } = await loadTuPaquete(db, sofia, at(HOY, '09:00'));
    expect(v).toMatchObject({ big: 12, titulo: 'clases te quedan', sub: 'de 12 · vence 30 dic' });
  });
});
```

(`createTestDb` no trae tipos de paquete: los pone `makeStudio`, solo `muestra`, `12`, `3` e `ilimitado`, todos de 30 días. Importar `makeStudio` de `./helpers/booking`.)

Run: `P test tests/alumna-tu-paquete.test.ts`
Expected: FAIL (el módulo no existe).

- [ ] **Step 4: `tu-paquete.ts`.** Crear `src/lib/alumna/tu-paquete.ts`:

```ts
import type { DbOrTx } from '@/db';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, dayMonth, daysBetween, studioDate } from '@/lib/booking/time';
import { loadPausas, type Pausa } from './congelar';
import { MESES, weekdayDateLabel } from './fechas';

/*
 * Tu paquete, como lo pinta el boleto de Paquetes (spec, sección 5; `tuPaq` y `PAQ` del diseño). Solo lee. Vigente es
 * `expiresOn >= hoy` (como el saldo); «con clases» es Ilimitado o saldo mayor a cero.
 */

type Uno = { quedan: number | null; de: number | null; empieza: string; vence: string; venceEnDias: number | null };
export type TuPaquete =
  | { kind: 'sin' }
  | { kind: 'terminado' }
  | (Uno & { kind: 'uno'; pausa: { from: string; to: string; ya: boolean } | null; revision: { from: string; to: string } | null })
  | { kind: 'varios'; quedan: number; ilimitado: boolean; paquetes: Pick<Uno, 'quedan' | 'de' | 'vence'>[] };

export function tuPaquete(pkgs: PackageView[], pausas: Map<string, Pausa>, today: string, rules: Pick<BookingRules, 'venceAvisoDias'>): TuPaquete {
  if (pkgs.length === 0) return { kind: 'sin' };
  const vivos = pkgs
    .filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0))
    .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.startsOn.localeCompare(b.startsOn));
  if (vivos.length === 0) return { kind: 'terminado' };
  const quedan = (p: PackageView) => (p.classes === null ? null : p.balance);
  if (vivos.length > 1) {
    return {
      kind: 'varios',
      quedan: vivos.reduce((n, p) => n + (p.classes === null ? 0 : p.balance), 0),
      ilimitado: vivos.some((p) => p.classes === null),
      paquetes: vivos.map((p) => ({ quedan: quedan(p), de: p.classes, vence: p.expiresOn })),
    };
  }
  const p = vivos[0];
  const pz = pausas.get(p.id);
  const dias = daysBetween(today, p.expiresOn);
  return {
    kind: 'uno',
    quedan: quedan(p),
    de: p.classes,
    empieza: p.startsOn,
    vence: p.expiresOn,
    venceEnDias: p.startsOn <= today && dias <= rules.venceAvisoDias ? dias : null,
    pausa: pz?.estado === 'pausa' ? { from: pz.from, to: pz.to, ya: pz.from <= today } : null,
    revision: pz?.estado === 'revision' ? { from: pz.from, to: pz.to } : null,
  };
}

export type PieAccion = { id: 'movimientos' | 'congelar' | 'quitar' | 'solicitud'; label: string; href: string };
export type TuPaqueteVista = {
  /** El número del talón; null = ∞. */
  big: number | null;
  /** Abajo del número: «clases», «clase» o «sin límite». */
  unidad: string;
  titulo: string;
  sub: string;
  /** Lo que va en tierra después de `sub` («vence en 5 días»). */
  acento: string | null;
  /** El copo junto a `sub` (en pausa). */
  copo: boolean;
  /** El número apagado (en pausa). */
  apagado: boolean;
  /** Con varios paquetes: uno por renglón. */
  renglones: { titulo: string; sub: string }[];
  nota: string | null;
  /** Abajo del boleto: la solicitud en revisión o el paquete que empieza otro día. */
  aviso: { icono: 'copo' | 'cal'; texto: string } | null;
  pie: PieAccion[];
  /** Abajo del título de «Ver movimientos»: «Te quedan 7 de 8 · vence 30 dic». */
  resumen: string;
  /** Lo que dice el lector de pantalla del boleto. */
  aria: string;
};

const MOV: PieAccion = { id: 'movimientos', label: 'Ver movimientos', href: '/paquetes?ver=movimientos' };
const CONGELAR: PieAccion = { id: 'congelar', label: 'Congelar', href: '/congelar' };
/** La hoja «¿Quitamos la pausa?» es del 2d: se abre en esta dirección (ver «Pendientes que deja este paquete»). */
const QUITAR: PieAccion = { id: 'quitar', label: 'Quitar la pausa', href: '/paquetes?quitar=pausa' };
const SOLICITUD: PieAccion = { id: 'solicitud', label: 'Ver mi solicitud', href: '/mis-clases' };

const clases = (n: number) => (n === 1 ? 'clase' : 'clases');
const venceEn = (n: number) => (n === 0 ? 'vence hoy' : n === 1 ? 'vence mañana' : `vence en ${n} días`);

/** «del 8 al 15 de diciembre»; en meses distintos, «del 28 de noviembre al 3 de diciembre». */
export function rangoLargo(from: string, to: string): string {
  const [, m1, d1] = from.split('-').map(Number);
  const [, m2, d2] = to.split('-').map(Number);
  return m1 === m2 ? `del ${d1} al ${d2} de ${MESES[m2 - 1]}` : `del ${d1} de ${MESES[m1 - 1]} al ${d2} de ${MESES[m2 - 1]}`;
}

const vacia: Pick<TuPaqueteVista, 'acento' | 'copo' | 'apagado' | 'renglones' | 'nota' | 'aviso'> = { acento: null, copo: false, apagado: false, renglones: [], nota: null, aviso: null };

/** Los textos del boleto (`PAQ` de mas-comp.js y mas-2c.js) y lo que lleva su pie (F2). */
export function tuPaqueteVista(t: TuPaquete, today: string): TuPaqueteVista {
  const armar = (v: Omit<TuPaqueteVista, 'aria'>): TuPaqueteVista => ({ ...v, aria: `Tu paquete: ${v.big === null ? 'ilimitado' : `${v.big} ${v.titulo}`}, ${v.sub}${v.acento ?? ''}` });
  switch (t.kind) {
    case 'sin':
      return armar({ ...vacia, big: 0, unidad: 'clases', titulo: 'Aún sin paquete', sub: 'Elige el tuyo', pie: [], resumen: '' });
    case 'terminado':
      return armar({ ...vacia, big: 0, unidad: 'clases', titulo: 'clases te quedan', sub: 'Se terminó', pie: [MOV], resumen: 'Tu paquete se terminó' });
    case 'varios': {
      const n = t.paquetes.length;
      return armar({
        ...vacia,
        big: t.ilimitado ? null : t.quedan,
        unidad: t.ilimitado ? 'sin límite' : clases(t.quedan),
        titulo: t.ilimitado ? 'Paquete ilimitado' : `${clases(t.quedan)} te ${t.quedan === 1 ? 'queda' : 'quedan'}`,
        sub: t.ilimitado ? `y ${n - 1} ${n - 1 === 1 ? 'paquete' : 'paquetes'} más` : `en ${n} paquetes`,
        renglones: t.paquetes.map((p) => ({
          titulo: p.quedan === null ? 'Ilimitado' : `${p.quedan} de ${p.de} ${clases(p.de!)}`,
          sub: `${p.quedan === null || p.quedan === 1 ? 'vence' : 'vencen'} el ${dayMonth(p.vence)}`,
        })),
        nota: 'Se usan primero las que vencen antes.',
        pie: [MOV, CONGELAR],
        resumen: t.ilimitado ? `Ilimitado y ${n - 1} ${n - 1 === 1 ? 'paquete' : 'paquetes'} más` : `Te quedan ${t.quedan} en ${n} paquetes`,
      });
    }
    case 'uno': {
      const il = t.quedan === null;
      const big = t.quedan;
      const unidad = il ? 'sin límite' : clases(t.quedan!);
      if (t.empieza > today) {
        return armar({
          ...vacia,
          big,
          unidad,
          titulo: il ? 'Paquete ilimitado' : `${clases(t.quedan!)} te ${t.quedan === 1 ? 'espera' : 'esperan'}`,
          sub: `Empieza el ${dayMonth(t.empieza)}`,
          aviso: { icono: 'cal', texto: `Empieza el ${weekdayDateLabel(t.empieza)}. Ya puedes apartar clases de ese día en adelante.` },
          pie: [MOV],
          resumen: `Empieza el ${dayMonth(t.empieza)} · vence ${dayMonth(t.vence)}`,
        });
      }
      if (t.pausa?.ya) {
        const sigue = dayMonth(addDays(t.pausa.to, 1));
        return armar({
          ...vacia,
          big,
          unidad,
          titulo: il ? 'Ilimitado, en pausa' : `${clases(t.quedan!)}, en pausa`,
          sub: `Sigue el ${sigue}`,
          copo: true,
          apagado: true,
          pie: [MOV, QUITAR],
          resumen: `En pausa · sigue el ${sigue}`,
        });
      }
      const acento = t.venceEnDias === null ? null : venceEn(t.venceEnDias);
      const fecha = acento ? '' : `vence ${dayMonth(t.vence)}`;
      return armar({
        ...vacia,
        big,
        unidad,
        titulo: il ? 'Paquete ilimitado' : `${clases(t.quedan!)} te ${t.quedan === 1 ? 'queda' : 'quedan'}`,
        sub: il ? fecha || '' : `de ${t.de} · ${fecha}`,
        acento,
        aviso: t.revision ? { icono: 'copo', texto: `Pediste congelarlo ${rangoLargo(t.revision.from, t.revision.to)}. Te avisamos en cuanto el estudio lo acepte.` } : null,
        pie: [MOV, t.pausa ? QUITAR : t.revision ? SOLICITUD : CONGELAR],
        resumen: il ? `Ilimitado · vence ${dayMonth(t.vence)}` : `Te quedan ${t.quedan} de ${t.de} · vence ${dayMonth(t.vence)}`,
      });
    }
  }
}

/** Tu paquete de hoy, con sus textos. */
export async function loadTuPaquete(db: DbOrTx, studentId: string, now: Date): Promise<{ t: TuPaquete; vista: TuPaqueteVista }> {
  const today = studioDate(now);
  const [pkgs, pausas, rules] = await Promise.all([loadPackages(db, studentId), loadPausas(db, studentId, now), getBookingRules(db)]);
  const t = tuPaquete(pkgs, pausas, today, rules);
  return { t, vista: tuPaqueteVista(t, today) };
}
```

  Ojo con el «por vencer» del Ilimitado: `sub` queda vacío y el acento lo dice todo («vence en 5 días»). Si la prueba de la línea `de 8 · ` pide el espacio final, se queda así: el acento va pegado en el diseño (`'de 8 · '` y `<b class="acn">`).

Run: `P test tests/alumna-tu-paquete.test.ts tests/alumna-precios.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/tu-paquete.ts src/lib/alumna/precios.ts tests/alumna-tu-paquete.test.ts tests/alumna-precios.test.ts
git commit -m "Alumnas: la lectura de Paquetes (tu paquete en sus nueve casos y su pie) y lo que le falta a cada plan (ritmo, nombre de la ficha, precio por clase)"
```

---

### Task 19: La lectura de «Ver movimientos»

Todo lo que sumó o restó clases, por paquete (F4; spec, sección 5, «Ver movimientos»; lectura 25). Los movimientos ya están en `credit_movement` (2a), con su reserva; la pausa sale de `freeze_request`.

**Files:**
- Create: `src/lib/alumna/movimientos.ts`
- Test: `tests/alumna-movimientos.test.ts`

- [ ] **Step 1: Pruebas que fallan.** Crear `tests/alumna-movimientos.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest } from '@/db/schema';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

describe('Ver movimientos', () => {
  const NOW = at('2026-11-30', '07:12');
  let db: Db;
  let studio: Studio;
  let sofia: string;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
  });

  const reservar = async (date: string, time: string, now = NOW) => {
    const cls = await makeClass(db, studio, date, time);
    return (await book(db, alumna(sofia), { studentId: sofia, classId: cls }, now)).bookingId;
  };

  it('sin paquetes, nada', async () => {
    expect(await loadMovimientos(db, sofia, NOW)).toEqual({ grupos: [] });
  });

  it('lo que recibió, lo que reservó y lo que regresó, lo más nuevo arriba', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await reservar('2026-11-30', '10:00');
    const tarde = await reservar('2026-12-01', '08:00');
    const aTiempo = await reservar('2026-12-02', '18:00');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: aTiempo, expected: 'a_tiempo' }, at('2026-11-30', '08:00'));
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: tarde, expected: 'tarde' }, at('2026-12-01', '07:00'));

    const { grupos } = await loadMovimientos(db, sofia, at('2026-12-01', '07:30'));
    expect(grupos).toHaveLength(1);
    expect(grupos[0]).toMatchObject({ titulo: 'Paquete de 12 clases', derecha: 'te quedan 10', anterior: null });
    expect(grupos[0].filas.map((f) => [f.titulo, f.delta, f.regreso])).toEqual([
      ['Cancelaste tarde', null, false],
      ['Cancelaste a tiempo', 1, true],
      ['Reservaste una clase', -1, false],
      ['Reservaste una clase', -1, false],
      ['Reservaste una clase', -1, false],
      ['Recibiste tu paquete de 12 clases', 12, false],
    ]);
    expect(grupos[0].filas[0].detalle).toBe('Hoy, 8:00 AM · esa clase no regresa');
    expect(grupos[0].filas[1].detalle).toBe('Mié 2 dic, 6:00 PM · regresó a tu paquete');
    expect(grupos[0].filas[5].detalle).toBe('Te lo registró el estudio · vence el 30 dic');
    // `cuando` sale de `created_at`, que pone la base con su hora real (no la `now` de la prueba): solo su forma.
    for (const f of grupos[0].filas) expect(f.cuando).toMatch(/^(Hoy|\d{1,2} [a-z]{3})$/);
  });

  it('el estudio canceló la clase: regresó', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const cls = await makeClass(db, studio, '2026-12-01', '09:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelClass(db, { kind: 'sistema' }, { classId: cls }, NOW);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas[0]).toMatchObject({ titulo: 'El estudio canceló una clase', delta: 1, regreso: true });
  });

  it('un Ilimitado no lleva números', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'ilimitado' }, NOW);
    await reservar('2026-11-30', '10:00');
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g).toMatchObject({ titulo: 'Paquete ilimitado', derecha: 'sin límite' });
    expect(g.filas.map((f) => [f.titulo, f.delta])).toEqual([
      ['Reservaste una clase', null],
      ['Recibiste tu paquete ilimitado', null],
    ]);
  });

  it('la pausa aceptada sale de su solicitud', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-15', '09:00'));
    await db.insert(freezeRequest).values({ packageId: p, studentId: sofia, fromDate: '2026-11-28', toDate: '2026-12-15', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-27', '12:00') });
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    // El `alta` lleva la hora real de la base, así que aquí no se prueba su lugar en la lista: solo los dos de la pausa, en su orden.
    const pausa = g.filas.filter((f) => f.icono === 'pausa');
    expect(pausa.map((f) => [f.titulo, f.detalle, f.cuando])).toEqual([
      ['Tu paquete entró en pausa', 'Hasta el 15 dic · tus días no corren', '28 nov'],
      ['El estudio aceptó tu solicitud', 'Congelar del 28 nov al 15 dic', '27 nov'],
    ]);
  });

  it('el paquete anterior va aparte, cerrado, y solo el último', async () => {
    const viejo = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, at('2026-11-01', '09:00'));
    await reservar('2026-11-02', '10:00', at('2026-11-01', '10:00'));
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { grupos } = await loadMovimientos(db, sofia, NOW);
    expect(grupos.map((g) => g.titulo)).toEqual(['Paquete de 12 clases', 'Clase muestra']);
    expect(grupos[1]).toMatchObject({ id: viejo, derecha: null });
    // El día sale de su último movimiento, que lleva la hora real de la base.
    expect(grupos[1].anterior).toMatch(/^1 clase · la terminaste el \d{1,2} [a-z]{3}$/);
  });

  it('cambiar de clase sale una sola vez, sin número', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await reservar('2026-12-01', '08:00');
    const otra = await makeClass(db, studio, '2026-12-02', '08:00');
    const { moveBooking } = await import('@/lib/booking/move');
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: b, toClassId: otra }, NOW);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas.map((f) => [f.titulo, f.delta])).toEqual([
      ['Cambiaste de clase', null],
      ['Reservaste una clase', -1],
      ['Recibiste tu paquete de 12 clases', 12],
    ]);
    expect(g.filas[0].detalle).toMatch(/^Ahora: Mié 2 dic, 8:00 AM con /);
  });
});
```

Antes de correr, confirmar los nombres: `grep -n "export async function" src/lib/booking/cancel.ts src/lib/booking/class-cancel.ts src/lib/booking/move.ts` y la forma de su entrada (`cancelBooking` con `expected`, `cancelClass` con `classId`, `moveBooking` con `toClassId`). Si alguno se llama distinto, cambiar solo la prueba. `createTestDb` no trae tipos de paquete: los pone `makeStudio`, solo `muestra`, `12`, `3` e `ilimitado`, todos de 30 días (`tests/helpers/booking.ts`). El paquete anterior es la clase muestra: con `3` le quedarían 2 clases y saldría en uso.

Run: `P test tests/alumna-movimientos.test.ts`
Expected: FAIL (el módulo no existe).

- [ ] **Step 2: `movimientos.ts`.** Crear `src/lib/alumna/movimientos.ts`:

```ts
import { and, asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, studentPackage, teamMember } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { loadPackages } from '@/lib/booking/core';
import { dayLabelShort, dayMonth, studioDate, studioInstant, studioTime, timeLabel } from '@/lib/booking/time';

/*
 * «Ver movimientos» (F4; spec, sección 5): todo lo que sumó o restó clases, por paquete, lo más nuevo arriba
 * (lectura 25). Solo lee. Los movimientos son de `credit_movement` (2a); la pausa, de su solicitud aceptada.
 */

export type IconoMov = 'paquete' | 'reserva' | 'regreso' | 'tarde' | 'pausa' | 'ajuste' | 'cambio';
export type FilaMov = { id: string; icono: IconoMov; titulo: string; detalle: string; /** Solo lo que cambió; null si no cambió nada. */ delta: number | null; /** En tierra: lo que regresó a su paquete. */ regreso: boolean; cuando: string };
export type GrupoMov = {
  id: string;
  titulo: string;
  /** «te quedan 7» o «sin límite»; null si ya terminó. */
  derecha: string | null;
  /** «8 clases · lo terminaste el 27 nov» si es el paquete anterior (va cerrado); null si está en uso. */
  anterior: string | null;
  filas: FilaMov[];
};
export type Movimientos = { grupos: GrupoMov[] };

const clasesDe = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;

export async function loadMovimientos(db: DbOrTx, studentId: string, now: Date): Promise<Movimientos> {
  const today = studioDate(now);
  const pkgs = await loadPackages(db, studentId);
  if (pkgs.length === 0) return { grupos: [] };
  const info = await db
    .select({ id: studentPackage.id, name: studentPackage.name, createdAt: studentPackage.createdAt })
    .from(studentPackage)
    .where(eq(studentPackage.studentId, studentId));
  const nombre = new Map(info.map((p) => [p.id, p]));

  const movs = await db
    .select({
      id: creditMovement.id,
      packageId: creditMovement.packageId,
      delta: creditMovement.delta,
      reason: creditMovement.reason,
      bookingId: creditMovement.bookingId,
      createdAt: creditMovement.createdAt,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      coach: teamMember.name,
    })
    .from(creditMovement)
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .leftJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(eq(creditMovement.studentId, studentId))
    .orderBy(asc(creditMovement.createdAt));
  const pausas = await db
    .select({ id: freezeRequest.id, packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate, decidedAt: freezeRequest.decidedAt })
    .from(freezeRequest)
    .where(and(eq(freezeRequest.studentId, studentId), eq(freezeRequest.status, 'aceptada')));

  // Cambiar de clase deja dos `cambio`: el que suelta la vieja (+1) y el que toma la nueva (−1). Sale solo el que
  // toma la nueva, que es el primer movimiento de su reserva (lectura 25).
  const primero = new Map<string, string>();
  for (const m of movs) if (m.bookingId && !primero.has(m.bookingId)) primero.set(m.bookingId, m.id);

  const cuando = (d: Date) => (studioDate(d) === today ? 'Hoy' : dayMonth(studioDate(d)));
  const clase = (m: (typeof movs)[number], conCoach: boolean) => {
    if (!m.date || !m.startsAt) return 'Una clase';
    const dia = m.date === today ? `Hoy, ${timeLabel(studioTime(m.startsAt))}` : `${dayLabelShort(m.date)}, ${timeLabel(studioTime(m.startsAt))}`;
    return conCoach && m.coach ? `${dia} con ${coachShortName(m.coach)}` : dia;
  };

  type Con = FilaMov & { at: number; packageId: string };
  const filas: Con[] = [];
  for (const m of movs) {
    const pkg = pkgs.find((p) => p.id === m.packageId)!;
    const il = pkg.classes === null;
    const d = m.delta === 0 ? null : m.delta;
    const base = { id: m.id, packageId: m.packageId, at: m.createdAt.getTime(), cuando: cuando(m.createdAt), regreso: false };
    const regreso = (titulo: string): Con => ({ ...base, icono: 'regreso', titulo, detalle: il ? clase(m, true) : `${clase(m, false)} · regresó a tu paquete`, delta: d, regreso: !il });
    switch (m.reason) {
      case 'alta': {
        const n = nombre.get(m.packageId)!.name;
        const titulo = il ? 'Recibiste tu paquete ilimitado' : pkg.classes === 1 ? `Recibiste tu ${n.toLowerCase()}` : `Recibiste tu paquete de ${clasesDe(pkg.classes!)}`;
        filas.push({ ...base, icono: 'paquete', titulo, detalle: `Te lo registró el estudio · vence el ${dayMonth(pkg.expiresOn)}`, delta: d });
        break;
      }
      case 'reserva':
        filas.push({ ...base, icono: 'reserva', titulo: 'Reservaste una clase', detalle: clase(m, true), delta: d });
        break;
      case 'cambio':
        if (m.bookingId && primero.get(m.bookingId) === m.id) filas.push({ ...base, icono: 'cambio', titulo: 'Cambiaste de clase', detalle: `Ahora: ${clase(m, true)}`, delta: null });
        break;
      case 'cancelacion':
        filas.push(regreso('Cancelaste a tiempo'));
        break;
      case 'cancelacion_tarde':
        filas.push({ ...base, icono: 'tarde', titulo: 'Cancelaste tarde', detalle: `${clase(m, false)} · esa clase no regresa`, delta: null });
        break;
      case 'clase_cancelada':
        filas.push(regreso('El estudio canceló una clase'));
        break;
      case 'pausa':
        filas.push(regreso('Tu pausa regresó una clase'));
        break;
      case 'devolucion':
        filas.push({ ...base, icono: 'regreso', titulo: 'El estudio te regresó una clase', detalle: m.date ? clase(m, false) : 'Te la regresó el estudio', delta: d, regreso: !il && (d ?? 0) > 0 });
        break;
      default:
        // `ajuste`: la nota del equipo no sale (puede ser interna).
        filas.push({ ...base, icono: 'ajuste', titulo: 'El estudio ajustó tus clases', detalle: 'Lo hizo el estudio', delta: d, regreso: !il && (d ?? 0) > 0 });
    }
  }
  for (const p of pausas) {
    if (p.decidedAt) filas.push({ id: `${p.id}-ok`, packageId: p.packageId, at: p.decidedAt.getTime(), cuando: cuando(p.decidedAt), icono: 'pausa', titulo: 'El estudio aceptó tu solicitud', detalle: `Congelar del ${dayMonth(p.from)} al ${dayMonth(p.to)}`, delta: null, regreso: false });
    if (p.from <= today) {
      const inicio = studioInstant(p.from, '00:00');
      filas.push({ id: `${p.id}-en`, packageId: p.packageId, at: inicio.getTime(), cuando: p.from === today ? 'Hoy' : dayMonth(p.from), icono: 'pausa', titulo: 'Tu paquete entró en pausa', detalle: p.to >= today ? `Hasta el ${dayMonth(p.to)} · tus días no corren` : `Hasta el ${dayMonth(p.to)}`, delta: null, regreso: false });
    }
  }

  const enUso = (p: (typeof pkgs)[number]) => p.expiresOn >= today && (p.classes === null || p.balance > 0);
  const creado = (id: string) => nombre.get(id)!.createdAt.getTime();
  const usados = pkgs.filter(enUso).sort((a, b) => creado(b.id) - creado(a.id));
  const terminados = pkgs.filter((p) => !enUso(p)).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn) || creado(b.id) - creado(a.id));
  const grupo = (p: (typeof pkgs)[number], anterior: boolean): GrupoMov => {
    // Lo más nuevo arriba. Dos movimientos de la misma transacción tienen la misma hora: entre ellos manda el orden
    // en que se escribieron (el de la consulta), al revés.
    const suyas = filas
      .map((f, i) => [f, i] as const)
      .filter(([f]) => f.packageId === p.id)
      .sort(([a, i], [b, j]) => b.at - a.at || j - i)
      .map(([f]) => f);
    const titulo = p.classes === null ? 'Paquete ilimitado' : p.classes === 1 ? nombre.get(p.id)!.name : `Paquete de ${clasesDe(p.classes)}`;
    let fin: string | null = null;
    if (anterior) {
      const ultima = suyas[0] ? studioDate(new Date(suyas[0].at)) : p.expiresOn;
      const terminada = p.classes !== null && p.balance <= 0;
      fin = `${p.classes === null ? 'Ilimitado' : clasesDe(p.classes)} · ${terminada ? `${p.classes === 1 ? 'la' : 'lo'} terminaste el ${dayMonth(ultima)}` : `venció el ${dayMonth(p.expiresOn)}`}`;
    }
    return {
      id: p.id,
      titulo,
      derecha: anterior ? null : p.classes === null ? 'sin límite' : `te ${p.balance === 1 ? 'queda' : 'quedan'} ${p.balance}`,
      anterior: fin,
      filas: suyas.map((f): FilaMov => ({ id: f.id, icono: f.icono, titulo: f.titulo, detalle: f.detalle, delta: f.delta, regreso: f.regreso, cuando: f.cuando })),
    };
  };
  return { grupos: [...usados.map((p) => grupo(p, false)), ...terminados.slice(0, 1).map((p) => grupo(p, true))] };
}
```

  `created_at` lo pone la base con su hora real (`defaultNow()`), no la `now` de quien escribe: en producción es lo mismo; en las pruebas por eso no se compara `cuando` de los movimientos.

Run: `P test tests/alumna-movimientos.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 3: Commit.**

```bash
git add src/lib/alumna/movimientos.ts tests/alumna-movimientos.test.ts
git commit -m "Alumnas: la lectura de «Ver movimientos» (por paquete, lo más nuevo arriba, la pausa de su solicitud y el paquete anterior)"
```

---

### Task 20: La pantalla «Ver movimientos»

Dibujo: grupo B del artifact («Ver movimientos», celular y computadora; control «Qué tiene»). Hoja que sube en celular, ventana de 560 px al centro en computadora, con Paquetes detrás. Se abre desde el pie del boleto (`/paquetes?ver=movimientos`) y se cierra de regreso a `/paquetes`.

**Files:**
- Create: `src/components/alumna/paquetes/movimientos.tsx`
- Modify: `src/app/alumna/(app)/paquetes/page.tsx`
- Test: `tests/e2e/paquetes.alumna.ts`

- [ ] **Step 1: Prueba de navegador, que falla.** En `tests/e2e/paquetes.alumna.ts`, dentro de «Paquetes, con quien ya tomó clase»:

```ts
  test('«Ver movimientos» abre la lista y se cierra de regreso', async ({ page }) => {
    await visit(page, '/paquetes');
    await tuPaquete(page).getByRole('link', { name: 'Ver movimientos' }).click();
    const hoja = page.getByRole('dialog', { name: /movimientos/ });
    await expect(hoja.getByText('Tus movimientos.')).toBeVisible();
    await expect(hoja.getByText(/^Te quedan \d+ de 12 · vence \d+ \w+$/)).toBeVisible();
    await expect(hoja.getByText('Paquete de 12 clases', { exact: true })).toBeVisible();
    await expect(hoja.getByText('Recibiste tu paquete de 12 clases')).toBeVisible();
    await expect(hoja.getByText('Reservaste una clase').first()).toBeVisible();
    await expect(hoja.getByText('Aquí sale cada clase que reservas o cancelas y cada paquete que recibes.')).toBeVisible();
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/paquetes$/);
  });
```

Avisar al usuario (puerto 3100). Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora paquetes` → FAIL (no se abre nada).

- [ ] **Step 2: La pantalla.** Crear `src/components/alumna/paquetes/movimientos.tsx` (`movHoja`, `.mv-*` de `mas-2c.css`: cada paquete en su tarjeta blanca de radio 24 con 16 px a los lados; renglones de 12 px de aire con una línea fina entre ellos; el ícono en un círculo de 36 px color marfil; a la derecha el número en Young Serif de 20 px, en tierra si regresó, y abajo cuándo; «Paquete anterior» como tarjeta que se abre, con su flecha que gira):

```tsx
'use client';

import { ArrowLeftRight, CalendarDays, ChevronDown, Clock, Info, Layers, Snowflake, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ET } from '@/components/alumna/et';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { ANotice } from '@/components/alumna/notice';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { FilaMov, GrupoMov, IconoMov } from '@/lib/alumna/movimientos';
import { cn } from '@/lib/utils';

const ICONO: Record<IconoMov, LucideIcon> = { paquete: Layers, reserva: CalendarDays, regreso: ArrowLeftRight, tarde: Clock, pausa: Snowflake, ajuste: SlidersHorizontal, cambio: ArrowLeftRight };
const MAX = 5;

function Fila({ f }: { f: FilaMov }) {
  const Icon = ICONO[f.icono];
  return (
    <li className="flex items-center gap-3 py-3 not-first:border-t not-first:border-(--a-hair)">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-medium">{f.titulo}</b>
        <span className="text-sm text-(--a-txt2)">{f.detalle}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
        {f.delta !== null ? (
          <b className={cn('font-heading text-xl leading-none font-normal', f.regreso && 'text-em')}>
            <span className="sr-only">{f.delta > 0 ? 'suma' : 'resta'} </span>
            {f.delta > 0 ? `+${f.delta}` : `−${-f.delta}`}
          </b>
        ) : null}
        <span className="text-sm text-(--a-txt2)">{f.cuando}</span>
      </span>
    </li>
  );
}

function Lista({ filas }: { filas: FilaMov[] }) {
  const [todas, setTodas] = useState(false);
  const vistas = todas ? filas : filas.slice(0, MAX);
  return (
    <>
      <ul className="flex flex-col rounded-[24px] bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow)">
        {vistas.map((f) => (
          <Fila key={f.id} f={f} />
        ))}
      </ul>
      {filas.length > MAX && !todas ? (
        <ATextLink onClick={() => setTodas(true)} className="self-start pt-1 text-sm">
          {`Ver los ${filas.length} movimientos`}
        </ATextLink>
      ) : null}
    </>
  );
}

function Grupo({ g }: { g: GrupoMov }) {
  const [abierto, setAbierto] = useState(false);
  if (g.anterior) {
    return (
      <section className="flex flex-col gap-2.5">
        <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="flex w-full items-center justify-between gap-3 rounded-[24px] bg-(--a-card) px-4 py-3 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink">
          <span className="flex flex-col gap-0.5">
            <span className={ET}>Paquete anterior</span>
            <span className="text-sm text-(--a-txt2)">{g.anterior}</span>
          </span>
          <span aria-hidden className="grid size-9 place-items-center rounded-full bg-background">
            <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} strokeWidth={1.8} />
          </span>
        </button>
        {abierto ? <Lista filas={g.filas} /> : null}
      </section>
    );
  }
  return (
    <section aria-label={g.titulo} className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className={ET}>{g.titulo}</p>
        {g.derecha ? <span className="text-sm text-(--a-txt2)">{g.derecha}</span> : null}
      </div>
      <Lista filas={g.filas} />
    </section>
  );
}

function Cuerpo({ grupos }: { grupos: GrupoMov[] }) {
  return (
    <>
      {grupos.map((g) => (
        <Grupo key={g.id} g={g} />
      ))}
      <ANotice icon={Info}>Aquí sale cada clase que reservas o cancelas y cada paquete que recibes.</ANotice>
    </>
  );
}

/** «Ver movimientos» (F4): hoja en celular, ventana de 560 px en computadora. Se cierra de regreso a Paquetes. */
export function VerMovimientos({ resumen, grupos }: { resumen: string; grupos: GrupoMov[] }) {
  const router = useRouter();
  const desktop = useDesktop();
  const cerrar = () => router.replace('/paquetes', { scroll: false });
  if (desktop) {
    return (
      <AModal open onClose={cerrar} className="lg:w-[560px]">
        <div className="flex max-h-[85dvh] flex-col gap-5 overflow-y-auto px-8 pt-8 pb-6">
          <div className="flex flex-col gap-2 pr-12">
            <p className={ET}>Tu paquete</p>
            <AModalTitle className="font-heading text-[28px] leading-[1.1] tracking-normal">Tus movimientos.</AModalTitle>
            <AModalDescription className="text-(--a-txt2)">{resumen}</AModalDescription>
          </div>
          <Cuerpo grupos={grupos} />
        </div>
      </AModal>
    );
  }
  return (
    <ASheet open={desktop === false} onClose={cerrar} tall>
      <ASheetHeader compact step={<p className={ET}>Tu paquete</p>} title="Tus movimientos." lead={resumen} />
      <Cuerpo grupos={grupos} />
    </ASheet>
  );
}
```

  Antes de escribirlo, abrir `src/components/alumna/modal.tsx` y `sheet.tsx`: el nombre accesible del diálogo debe incluir «movimientos» (la prueba lo busca así). Si `AModal` no lo toma de `AModalTitle`, pasarle `aria-label="Movimientos de tu paquete"` como lo pide su API, y lo mismo con `ASheet`.

- [ ] **Step 3: La página la abre.** En `src/app/alumna/(app)/paquetes/page.tsx`: la firma pasa a `export default async function PaquetesPage({ searchParams }: { searchParams: Promise<{ ver?: string }> })`; arriba del `return`:

```tsx
  const { ver } = await searchParams;
  // «Ver movimientos» (tarea 20): solo se lee cuando se abre. Sin paquete no hay pie, así que no se abre.
  const movimientos = ver === 'movimientos' && tu.t.kind !== 'sin' ? await loadMovimientos(db, alumna.id, now) : null;
```

y como último hijo de `AppColumns`: `{movimientos ? <VerMovimientos resumen={tu.vista.resumen} grupos={movimientos.grupos} /> : null}`. Importar `loadMovimientos` de `@/lib/alumna/movimientos` y `VerMovimientos` de `@/components/alumna/paquetes/movimientos`. Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md` (los `searchParams` son una promesa).

- [ ] **Step 4: Correr, mirar y commit.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora paquetes`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. Mirar a 390 y 1440 px contra «Ver movimientos» con sus cinco casos.

```bash
git add src/components/alumna/paquetes/movimientos.tsx "src/app/alumna/(app)/paquetes/page.tsx" tests/e2e/paquetes.alumna.ts
git commit -m "Alumnas: «Ver movimientos», hoja en celular y ventana en computadora"
```

---

### Task 21: El botón apagado con su dato

Hoy `Credit` manda la frase corta («Tu paquete vence antes de esta clase.»). El diseño pide la frase con el dato y un botón para resolverla (grupo D del artifact, «El botón apagado»; spec, sección 5; lecturas 26 y 27). `text` y `paquetes` se quedan como están (el 2e-espera los usa); se agregan `frase` y `accion`.

**Files:**
- Modify: `src/lib/alumna/clase.ts` (`Credit`, `creditFor`, `loadClase`)
- Modify: `src/components/alumna/reservar/lugar-panel.tsx`
- Test: `tests/alumna-clase.test.ts`, `tests/e2e/reservar.alumna.ts`

- [ ] **Step 1: Pruebas que fallan.** En `tests/alumna-clase.test.ts`, cambiar el `it.each` de los siete casos por:

```ts
  const VER = { label: 'Ver paquetes', href: '/paquetes' };
  it.each([
    ['nunca ha tenido', [], {}, [], 'nunca', 'Todavía no tienes clases.', true, 'Todavía no tienes paquete. Elige uno y aparta este lugar.', VER],
    ['se le acabaron', [pkg({ balance: 0 })], {}, [], 'terminado', 'Ya no te quedan clases.', true, 'Ya usaste todas tus clases. Con otro paquete apartas este lugar.', VER],
    ['su paquete venció con clases', [pkg({ expiresOn: '2026-11-20' })], {}, [], 'terminado', 'Ya no te quedan clases.', true, 'Tu paquete venció el viernes 20. Con otro paquete apartas este lugar.', VER],
    ['vence antes de la clase', [pkg({ expiresOn: '2026-12-01' })], {}, [], 'vence_antes', 'Tu paquete vence antes de esta clase.', true, 'Tu paquete vence el martes 1, antes de esta clase.', VER],
    ['empieza después de la clase', [pkg({ startsOn: '2026-12-05' })], {}, [], 'empieza_despues', 'Tu paquete empieza después de esta clase.', true, 'Tu paquete empieza el sábado 5, después de esta clase.', VER],
    ['ese día está en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], {}, [], 'pausa', 'Ese día tu paquete está en pausa.', false, 'Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.', { label: 'Quitar la pausa', href: '/paquetes?quitar=pausa' }],
    ['su Ilimitado ya tiene clase ese día', [pkg({ classes: null, balance: 0 })], { p1: 1 }, ['08:00'], 'ilimitado_dia', 'Con tu Ilimitado es una clase por día.', false, 'Con tu Ilimitado va una clase por día, y el miércoles 2 ya tienes la de las 8:00 AM.', { label: 'Ver mi reserva', href: '/mis-clases' }],
  ] as const)('%s', (_, pkgs, used, mismoDia, reason, text, paquetes, frase, accion) => {
    expect(creditFor([...pkgs], '2026-12-02', used, rules, HOY, { mismoDia: [...mismoDia] })).toEqual({ kind: 'sin', reason, text, paquetes, frase, accion });
  });

  it('el Ilimitado de dos por día, hoy', () => {
    const c = creditFor([pkg({ classes: null, balance: 0 })], HOY, { p1: 2 }, { ilimitadoPorDia: 2 }, HOY, { mismoDia: ['08:00', '09:00'] });
    expect(c).toMatchObject({ frase: 'Con tu Ilimitado van 2 clases por día, y hoy ya tienes las de 8:00 y 9:00 AM.' });
    expect(creditFor([pkg({ classes: null, balance: 0 })], HOY, { p1: 2 }, { ilimitadoPorDia: 2 }, HOY, { mismoDia: ['09:00', '18:00'] })).toMatchObject({ frase: 'Con tu Ilimitado van 2 clases por día, y hoy ya tienes las de 9:00 AM y 6:00 PM.' });
  });
```

y en «con Ilimitado de más de una por día, lo dice con su número», el primer `toEqual` pasa a `toMatchObject({ kind: 'sin', reason: 'ilimitado_dia', text: 'Con tu Ilimitado son 2 clases por día.', paquetes: false })`.

En el mismo archivo, dos pruebas de `loadClase` comparan `credit` completo y también cambian:
- la de Lía (el Ilimitado con su clase de las 8:00): `toEqual({ kind: 'sin', reason: 'ilimitado_dia', … })` pasa a `toMatchObject({ kind: 'sin', reason: 'ilimitado_dia', text: 'Con tu Ilimitado es una clase por día.', paquetes: false, frase: 'Con tu Ilimitado va una clase por día, y hoy ya tienes la de las 8:00 AM.', accion: { label: 'Ver mi reserva', href: '/mis-clases' } })` (prueba también que `loadClase` manda las horas de ese día);
- «sin paquete, lo dice»: `toEqual` pasa a `toMatchObject({ kind: 'sin', reason: 'nunca', text: 'Todavía no tienes clases.', paquetes: true, frase: 'Todavía no tienes paquete. Elige uno y aparta este lugar.' })`.

Run: `P test tests/alumna-clase.test.ts`
Expected: FAIL (no hay `frase` ni `accion`).

- [ ] **Step 2: `Credit` con su dato.** En `src/lib/alumna/clase.ts`:

```ts
import { DIAS } from './fechas';
// En la línea que ya existe, sumando addDays: import { addDays, studioDate, studioTime, timeLabel, weekdayOf } from '@/lib/booking/time';

/** Lo que resuelve el botón apagado: a dónde lleva su botón. */
export type CreditAccion = { label: string; href: string };
export type Credit =
  /** Puede reservar. `line` va abajo del botón: «Usa 1 de tus 8 clases». */
  | { kind: 'ok'; line: string }
  /**
   * No tiene clase para esa fecha (lectura 9). `text` es la frase corta (la usa el 2e-espera); `frase`, la del botón
   * apagado, con su dato (lecturas 26 y 27); `accion`, su botón. `paquetes`: si `accion` lleva a Paquetes.
   */
  | { kind: 'sin'; reason: NoCreditReason; text: string; paquetes: boolean; frase: string; accion: CreditAccion };

/** «miércoles 2». */
const diaCorto = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;

/** «8:00 AM»; dos, «8:00 y 9:00 AM»; con mañana y tarde, «9:00 AM y 6:00 PM». */
export function horasTexto(times: string[]): string {
  const t = [...times].sort().map(timeLabel);
  const mismo = t.every((x) => x.slice(-2) === t[0].slice(-2));
  const partes = mismo ? [...t.slice(0, -1).map((x) => x.slice(0, -3)), t.at(-1)!] : t;
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

const VER_PAQUETES: CreditAccion = { label: 'Ver paquetes', href: '/paquetes' };
```

`creditFor` gana un último parámetro `opts: { mismoDia?: string[] } = {}` (las horas de sus clases de ese día) y, en lugar del `return` final:

```ts
  const text = noCreditText(reason, rules.ilimitadoPorDia);
  const paquetes = reason !== 'pausa' && reason !== 'ilimitado_dia';
  let frase: string;
  let accion = VER_PAQUETES;
  switch (reason) {
    case 'nunca':
      frase = 'Todavía no tienes paquete. Elige uno y aparta este lugar.';
      break;
    case 'terminado': {
      // Lectura 26: si venció con clases sin usar, no se dice que las usó.
      const ultimo = [...pkgs].sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
      const sobran = ultimo.expiresOn < today && (ultimo.classes === null || ultimo.balance > 0);
      frase = sobran ? `Tu paquete venció el ${diaCorto(ultimo.expiresOn)}. Con otro paquete apartas este lugar.` : 'Ya usaste todas tus clases. Con otro paquete apartas este lugar.';
      break;
    }
    case 'vence_antes': {
      const p = live.filter((x) => x.expiresOn < date).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
      frase = `Tu paquete vence el ${diaCorto(p.expiresOn)}, antes de esta clase.`;
      break;
    }
    case 'empieza_despues': {
      const p = live.filter((x) => x.startsOn > date).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
      frase = p ? `Tu paquete empieza el ${diaCorto(p.startsOn)}, después de esta clase.` : text;
      break;
    }
    case 'pausa': {
      const pz = live.flatMap((x) => x.pauses).find((x) => x.from <= date && date <= x.to)!;
      // Lectura 23: la misma fecha que el boleto, el día en que sigue (el siguiente a `to`).
      frase = `Tu paquete está en pausa y sigue el ${diaCorto(addDays(pz.to, 1))}. Quítala y reservas.`;
      accion = { label: 'Quitar la pausa', href: '/paquetes?quitar=pausa' };
      break;
    }
    default: {
      // Lectura 27: «hoy» si la clase es de hoy; si no, el día.
      const cuando = date === today ? 'hoy' : `el ${diaCorto(date)}`;
      const n = rules.ilimitadoPorDia;
      const inicio = n === 1 ? 'Con tu Ilimitado va una clase por día' : `Con tu Ilimitado van ${n} clases por día`;
      // Sin las horas (quien llama sin `mismoDia`), sin la hora: «…y hoy ya la tienes.».
      const horas = opts.mismoDia?.length ? horasTexto(opts.mismoDia) : null;
      frase = horas ? `${inicio}, y ${cuando} ya tienes ${n === 1 ? 'la de las' : 'las de'} ${horas}.` : `${inicio}, y ${cuando} ya ${n === 1 ? 'la tienes' : 'las tienes'}.`;
      accion = { label: 'Ver mi reserva', href: '/mis-clases' };
    }
  }
  return { kind: 'sin', reason, text, paquetes, frase, accion };
```

  Los imports nuevos de `@/lib/booking/time` (`timeLabel`, `weekdayOf`) van en la misma línea que ya trae `studioDate` y `studioTime`.

En `loadClase`, antes del `return`, las horas de sus otras clases de ese día:

```ts
  const mismoDia = (
    await db
      .select({ startsAt: classSession.startsAt })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.studentId, studentId), eq(classSession.localDate, cls.localDate), inArray(booking.status, HOLDING)))
  ).map((r) => studioTime(r.startsAt));
```

y la línea de `credit:` pasa a `credit: creditFor(await loadPackages(db, studentId), cls.localDate, await usedThatDay(db, studentId, cls.localDate), rules, today, { mismoDia }),`.

Run: `P test tests/alumna-clase.test.ts` → PASS.

- [ ] **Step 3: La pantalla.** En `src/components/alumna/reservar/lugar-panel.tsx`, la rama del botón apagado (dibujo: `.ap-r`, la frase a la izquierda con `text-wrap: balance` y el botón de contorno chico a la derecha):

```tsx
          <>
            <AButton block disabled>
              Reservar el lugar {number ?? ''}
            </AButton>
            <div className="flex w-full items-center justify-between gap-3 text-left">
              <span className="text-sm text-(--a-txt2) [text-wrap:balance]">{fijaN(clase.credit.frase)}</span>
              <Link href={clase.credit.accion.href} className={cn(aButton({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
                {clase.credit.accion.label}
              </Link>
            </div>
          </>
```

con, arriba del archivo:

```ts
/** Los números no se separan de su palabra («miércoles 2», «8:00 AM»): un espacio que no parte el renglón (`fijaN`). */
const fijaN = (t: string) => t.replace(/ (\d)/g, ' $1');
```

(el segundo espacio es U+00A0; escribirlo como `' $1'` para que se vea). Importar `cn`.

En `LugarRail`, la columna se aprieta con el botón apagado (`.pc-rail:has(.ap-r)`, 16 px entre piezas): `className={cn('flex flex-col', clase.credit.kind === 'sin' && !clase.closed ? 'gap-4' : 'gap-6')}`.

- [ ] **Step 4: Las pruebas de navegador.**
  - En `tests/e2e/reservar.alumna.ts`, «Quien nunca ha tenido paquete»: la línea 43 pasa a `await expect(p.getByText('Todavía no tienes paquete. Elige uno y aparta este lugar.')).toBeVisible();`.
  - En `tests/e2e/sin-clases.alumna.ts`, línea 30 (Lucía, las siguientes veces): `await expect(p.getByText('Ya usaste todas tus clases. Con otro paquete apartas este lugar.')).toBeVisible();`.

Avisar al usuario (puerto 3100). Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar sin-clases`, `P exec tsc --noEmit` y `P lint` → PASS. Mirar a 390 y 1440 contra «El botón apagado» con sus siete frases: «miércoles 2» no se parte; en computadora cabe sin bajar.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/clase.ts src/components/alumna/reservar/lugar-panel.tsx tests/alumna-clase.test.ts tests/e2e/reservar.alumna.ts
git commit -m "Alumnas: el botón apagado dice por qué con su dato y trae el botón que lo resuelve"
```

---

### Task 22: La clase que ya no se puede reservar

Dibujo: grupo D del artifact («La clase ya no se puede reservar», celular y computadora; control «Qué pasó con la clase»). Sin salón: un ícono en círculo, la frase al centro y un solo botón. Spec, sección 5; lectura 28. `closed` (el texto corto) se queda: lo usa el 2e-espera; se agregan `razon` y `abreEl`.

**Files:**
- Modify: `src/lib/alumna/clase.ts`
- Create: `src/components/alumna/reservar/no-puede.tsx`, `src/components/alumna/reservar/clase-no-esta.tsx`
- Modify: `src/components/alumna/reservar/lugar-panel.tsx`, `lugar-sheet.tsx`, `src/components/alumna/sheet.tsx` (`ASheetHeader` con `center` e `icon`)
- Modify: `src/app/alumna/(app)/clase/[id]/page.tsx`
- Test: `tests/alumna-clase.test.ts`, `tests/e2e/reservar.alumna.ts`

- [ ] **Step 1: Pruebas que fallan.** En `tests/alumna-clase.test.ts`:

En «si ya tiene lugar, lo dice»: `expect(c).toMatchObject({ closed: 'Ya tienes lugar en esta clase.', razon: 'mia', mine: 4 });`

Reemplazar «llena, ya empezada o cancelada, no se puede» por:

```ts
  it('llena, ya empezada, cerrada o cancelada: su razón', async () => {
    await fillClass(db, cls, NOW);
    expect(await loadClase(db, cls, sofia, NOW, { storage })).toMatchObject({ closed: 'Esta clase está llena.', razon: 'llena', suggestedId: null });
    expect(await loadClase(db, cls, sofia, at('2026-11-30', '10:05'), { storage })).toMatchObject({ closed: 'Esta clase ya empezó.', razon: 'empezo' });
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await loadClase(db, cls, sofia, NOW, { storage })).toMatchObject({ closed: 'El estudio canceló esta clase.', razon: 'quito' });
  });

  it('con las reservas cerradas antes de empezar, «cerro»', async () => {
    // Como `tests/booking-book.test.ts`: `createTestDb` no trae el renglón de las reglas, se inserta.
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    expect(await loadClase(db, cls, sofia, at('2026-11-30', '09:30'), { storage })).toMatchObject({ razon: 'cerro' });
  });
```

Imports nuevos en la prueba: `setting` de `@/db/schema` (junto a `classSession`) y `BOOKING_RULES_KEY`, `DEFAULT_BOOKING_RULES` de `@/lib/booking/rules`.

En «una que todavía no abre, lo dice»: `expect(await loadClase(db, masLejos, sofia, NOW, { storage })).toMatchObject({ closed: 'Esta clase se abre 7 días antes.', razon: 'abre', abreEl: '2026-12-01' });` y para `lejos`, `toMatchObject({ closed: null, razon: null, abreEl: null })`.

Run: `P test tests/alumna-clase.test.ts` → FAIL.

- [ ] **Step 2: `razon` y `abreEl`.** En `src/lib/alumna/clase.ts`:

```ts
/** Por qué ya no se puede reservar (lectura 28). `llena` la cambia el 2e-espera por la lista de espera. */
export type Razon = 'empezo' | 'cerro' | 'abre' | 'quito' | 'mia' | 'llena';
```

En `Clase`, abajo de `closed`:

```ts
  /** La misma razón, para pintarla (lectura 28); null si se puede reservar. */
  razon: Razon | null;
  /** Con `abre`, el día en que se abre (la fecha de la clase menos `abreDias`). */
  abreEl: string | null;
```

En `loadClase`, después de calcular `closed` (que no cambia), la razón sale de los hechos, en el mismo orden que `closed` (no de su texto: el 2e-espera puede cambiar la frase de la llena):

```ts
  let razon: Razon | null = null;
  const ventana = bookingWindow(cls.startsAt, now, rules);
  if (cls.status !== 'programada') razon = 'quito';
  else if (ventana === 'aun_no') razon = 'abre';
  else if (ventana === 'cerrada') razon = now.getTime() >= cls.startsAt.getTime() ? 'empezo' : 'cerro';
  else if (mine) razon = 'mia';
  else if (free.length === 0) razon = 'llena';
```

y en el `return`: `razon, abreEl: razon === 'abre' ? addDays(cls.localDate, -rules.abreDias) : null,`. Importar `bookingWindow` de `@/lib/booking/decide` y `addDays` de `@/lib/booking/time`.

Run: `P test tests/alumna-clase.test.ts` → PASS.

- [ ] **Step 3: La cabecera al centro.** En `src/components/alumna/sheet.tsx`, `ASheetHeader` gana `center?: boolean` e `icon?: ReactNode` (lo que va arriba del título; `.np-h .hoja-c` de mas-2c.css: al centro, 16 px entre piezas, 12 px de más arriba y la ✕ arriba a la derecha). Sin `center`, nada cambia. La función completa:

```tsx
export function ASheetHeader({
  step,
  title,
  lead,
  compact = false,
  center = false,
  icon,
}: {
  step?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  /** 24 px en celular, como las hojas del horario (Elegir lugar, «¿Te recordamos tu clase?»). */
  compact?: boolean;
  /** Todo al centro, con la ✕ arriba a la derecha (la clase que ya no se puede reservar). */
  center?: boolean;
  /** Lo que va arriba del título, al centro (su ícono en círculo). */
  icon?: ReactNode;
}) {
  const { closable, heading } = useSheet();
  // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo.
  // Si ya hay un campo con el foco dentro de la hoja (el código, por ejemplo), no se lo quita.
  useEffect(() => {
    const active = document.activeElement;
    const inField = active instanceof HTMLElement && active.closest('[role="dialog"]') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    if (!inField) heading.current?.focus();
  }, [heading]);
  return (
    <>
      {/* Sin `compact`, el paso va arriba de todo (las hojas de Entrar). Con `compact` va dentro de la columna del título, como
          `.hoja-c` del diseño: así la ✕ queda a la altura de ese renglón y no a la del título. */}
      {compact ? null : step}
      <div className={cn('flex items-start justify-between gap-4', center && 'relative justify-center pt-3')}>
        <div className={cn('flex min-w-0 flex-col gap-2', center && 'items-center gap-4 text-center')}>
          {icon}
          <div className={cn('flex flex-col gap-2', center && 'items-center gap-1.5')}>
            {compact ? step : null}
            <Dialog.Title ref={heading} tabIndex={-1} className={cn('font-heading leading-[1.1] tracking-normal text-ink outline-none', compact ? 'text-[24px] lg:text-[28px]' : 'text-[28px]')}>
              {title}
            </Dialog.Title>
            {lead ? <Dialog.Description className={cn('text-[17px] leading-normal text-(--a-txt2)', center && '[text-wrap:balance]')}>{lead}</Dialog.Description> : null}
          </div>
        </div>
        {closable ? (
          <Dialog.Close
            aria-label="Cerrar"
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
              center && 'absolute top-0 right-0',
            )}
          >
            <X aria-hidden className="size-[18px]" />
          </Dialog.Close>
        ) : null}
      </div>
    </>
  );
}
```

  Correr `P exec playwright test --project=alumna-preparar --project=alumna-telefono entrar` después (las hojas de Entrar usan esta pieza) y avisar antes (puerto 3100).

- [ ] **Step 4: La pieza.** Crear `src/components/alumna/reservar/no-puede.tsx` (`nopuede` de mas-2c.js; `.np-i` de 56 px, blanco con sombra y el ícono de 24 px; con «ya tienes lugar», en carbón y con letra marfil):

```tsx
import { CalendarDays, Check, Clock, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import type { Clase, Razon } from '@/lib/alumna/clase';
import { weekdayDateLabel } from '@/lib/alumna/fechas';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

type Texto = { icono: LucideIcon; titulo: string; lead: string[]; boton: string; mia?: boolean };

/** Los textos de cada caso (`NP` de mas-2c.js). `lead` va una frase por renglón. */
export function noPuedeTexto(c: Pick<Clase, 'razon' | 'time' | 'mine' | 'abreEl'>): Texto {
  switch (c.razon as Razon) {
    case 'empezo':
      return { icono: Clock, titulo: 'Esta clase ya empezó.', lead: [`Empezó a las ${timeLabel(c.time)}.`, 'Elige otra hora.'], boton: 'Ver el horario' };
    case 'cerro':
      return { icono: Clock, titulo: 'Ya no se puede reservar.', lead: ['Las reservas de esta clase ya cerraron.', 'Elige otra hora.'], boton: 'Ver el horario' };
    case 'mia':
      return { icono: Check, titulo: 'Ya tienes lugar en esta clase.', lead: [`Tu reformer es el ${c.mine}.`, 'Te esperamos.'], boton: 'Ver mi reserva', mia: true };
    case 'abre':
      return { icono: CalendarDays, titulo: 'Todavía no se puede reservar.', lead: [`Esta clase se abre el ${weekdayDateLabel(c.abreEl!)}.`, 'Vuelve ese día.'], boton: 'Ver el horario' };
    case 'llena':
      // Lectura 28: hasta la tarea 10 del 2e-espera, que la cambia por la lista de espera.
      return { icono: Users, titulo: 'Esta clase está llena.', lead: ['Elige otra hora.'], boton: 'Ver el horario' };
    default:
      return { icono: CalendarDays, titulo: 'Esa clase ya no está en el horario.', lead: ['El estudio la quitó o la cambió de hora.', 'Mira cómo quedó.'], boton: 'Ver el horario' };
  }
}

export function NoPuedeIcono({ t }: { t: Texto }) {
  const Icon = t.icono;
  return (
    <span aria-hidden className={cn('grid size-14 shrink-0 place-items-center rounded-full shadow-(--a-card-shadow)', t.mia ? 'bg-ink text-background' : 'bg-(--a-card) text-ink')}>
      <Icon className="size-6" strokeWidth={1.6} />
    </span>
  );
}

export function NoPuedeLead({ t }: { t: Texto }) {
  return (
    <>
      {t.lead.map((l) => (
        <span key={l} className="block">
          {l.replace(/ (\d)/g, ' $1')}
        </span>
      ))}
    </>
  );
}

/** El único botón: a Mis clases si ya tiene lugar; si no, al horario en ese día. */
export function NoPuedeBoton({ t, horario }: { t: Texto; horario: string }) {
  return (
    <Link href={t.mia ? '/mis-clases' : horario} className={aButton({ block: true })}>
      {t.boton}
    </Link>
  );
}
```

- [ ] **Step 5: En la hoja y en la columna.** En `src/components/alumna/reservar/lugar-sheet.tsx`, si `clase.razon`:

```tsx
  if (clase.razon) {
    const t = noPuedeTexto(clase);
    return (
      <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
        <ASheetHeader compact center icon={<NoPuedeIcono t={t} />} step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title={t.titulo} lead={<NoPuedeLead t={t} />} />
        <div className="flex flex-wrap justify-center gap-3">…las dos pastillas de hoy (coach y minutos)…</div>
        <div className="pt-3">
          <NoPuedeBoton t={t} horario={horarioHref(clase.date, coach)} />
        </div>
      </ASheet>
    );
  }
```

(sacar las dos pastillas a una función `Datos` dentro del archivo para no repetirlas). El `useReservar(clase)` se llama antes del `if` (regla de los hooks).

En `lugar-panel.tsx`, `LugarRail`: debajo del bloque de la coach, si `clase.razon`, en lugar del título «Elige tu lugar» y de `LugarCuerpo`:

```tsx
      {clase.razon ? (
        <>
          <div className="mt-1 flex flex-col items-center gap-2.5 py-2 text-center">
            <NoPuedeIcono t={t} />
            <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl leading-6 outline-none">
              {t.titulo}
            </h2>
            <p className="text-(--a-txt2) [text-wrap:balance]">
              <NoPuedeLead t={t} />
            </p>
          </div>
          <NoPuedeBoton t={t} horario={horarioHref(clase.date, coach)} />
        </>
      ) : (
        …el título y `LugarCuerpo` de hoy…
      )}
```

con `const t = clase.razon ? noPuedeTexto(clase) : null;` (usar `t!` dentro de la rama). En `LugarCuerpo`, el bloque `if (closed) { … }` ya no se alcanza: la hoja y la columna pintan la razón antes de llegar a `LugarCuerpo`, y la llena por carrera se quedó en el salón (tarea 16). Quitar ese bloque, `closed` y `avisoId`.

- [ ] **Step 6: La clase que ya no existe.** En `src/app/alumna/(app)/clase/[id]/page.tsx`, en lugar de `if (!clase) notFound();`:

```tsx
  if (!clase) {
    // Lectura 28: una dirección que no es de una clase da 404; una clase que ya no existe sale como «ya no está en el horario».
    if (!isUuid(id)) notFound();
    return <HorarioConCuenta alumna={alumna} rail={<ClaseNoEstaRail />} railLabel="Tu reserva" overlay={<ClaseNoEstaHoja />} />;
  }
```

Importar `isUuid` de `@/lib/validation`. Las dos piezas, en un archivo propio del navegador, `src/components/alumna/reservar/clase-no-esta.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from './no-puede';

/** La clase ya no existe: «Esa clase ya no está en el horario», sin el renglón de la clase (lectura 28). */
const t = noPuedeTexto({ razon: 'quito', time: '00:00', mine: null, abreEl: null });

export function ClaseNoEstaRail() {
  return (
    <div className="flex flex-col items-center gap-4 pt-2 text-center">
      <NoPuedeIcono t={t} />
      <h2 className="font-heading text-xl leading-6">{t.titulo}</h2>
      <p className="text-(--a-txt2) [text-wrap:balance]">
        <NoPuedeLead t={t} />
      </p>
      <NoPuedeBoton t={t} horario="/" />
    </div>
  );
}

export function ClaseNoEstaHoja() {
  const desktop = useDesktop();
  const router = useRouter();
  return (
    <ASheet open={desktop === false} onClose={() => router.push('/')}>
      <ASheetHeader compact center icon={<NoPuedeIcono t={t} />} title={t.titulo} lead={<NoPuedeLead t={t} />} />
      <div className="pt-3">
        <NoPuedeBoton t={t} horario="/" />
      </div>
    </ASheet>
  );
}
```

`no-puede.tsx` no lleva `'use client'` (no tiene estado), así que se puede usar desde aquí y desde la columna.

- [ ] **Step 6b: Si la clase cambió mientras la veía** (spec, sección 5: «…o porque cambió mientras la veía»). Si al tocar «Reservar» la clase ya empezó, cerró, la quitaron o ya tiene lugar, `book` lanza un `UserFacingError` y hoy sale como error junto al salón. La pantalla se vuelve a leer para que caiga en su razón. En `useReservar` (`lugar-panel.tsx`), la rama del error:

```ts
      if (!r.ok) {
        if ('offline' in r) setOffline(true);
        else {
          setError(r.message);
          // Algo cambió en la clase o en su paquete: se vuelve a leer la página. Si la clase ya no se puede reservar,
          // la hoja y la columna pasan a su razón (`clase.razon`); si fue su paquete, el botón apagado dice por qué.
          router.refresh();
        }
        return;
      }
```

  Leer antes `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-router.md` (`router.refresh()`). Prueba: no hay forma de cancelar o cerrar una clase desde la app de la alumna en las pruebas de navegador (lo hará el panel), así que se comprueba a mano en la tarea 27: abrir una clase, cancelarla en la base local (`update class_session set status='cancelada'`) y tocar «Reservar» → sale «Esa clase ya no está en el horario.».

- [ ] **Step 7: Prueba de navegador.** En `tests/e2e/reservar.alumna.ts`, dentro de «Elegir lugar»:

```ts
  test('una clase que ya no existe dice que ya no está en el horario', async ({ page }) => {
    await visit(page, '/clase/00000000-0000-4000-8000-000000000000');
    const p = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
    await expect(p.getByText('Esa clase ya no está en el horario.')).toBeVisible();
    await expect(p.getByRole('link', { name: 'Ver el horario' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('si ya tiene lugar, «Ver mi reserva»', async ({ page }) => {
    await visit(page, '/');
    // Un día que no usan las demás pruebas de Sofía (1 y 2 reservan, 3 es «cerrar», 4 y 5 son «lugar tomado»):
    // el 6 en celular; en computadora, el 3, que «cerrar» abre sin reservar.
    const url = await abrirUnaClase(page, esComputadora(page) ? 3 : 6);
    await panel(page).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
    await expect(page).toHaveURL(/\/hecha$/);
    await page.goto(url);
    await expect(panel(page).getByText('Ya tienes lugar en esta clase.')).toBeVisible();
    await expect(panel(page).getByRole('link', { name: 'Ver mi reserva' })).toHaveAttribute('href', '/mis-clases');
    await revisarAccesibilidad(page);
  });
```

Si el horario de pruebas tiene menos de siete días con clases, usar el último día que haya y decirlo en el commit.

Avisar al usuario (puerto 3100). Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar entrar`, `P test`, `P exec tsc --noEmit` y `P lint` → PASS. Mirar a 390 y 1440 contra «La clase ya no se puede reservar» con sus cinco casos.

- [ ] **Step 8: Commit.**

```bash
git add src/lib/alumna/clase.ts src/components/alumna/reservar src/components/alumna/sheet.tsx "src/app/alumna/(app)/clase/[id]/page.tsx" tests/alumna-clase.test.ts tests/e2e/reservar.alumna.ts
git commit -m "Alumnas: la clase que ya no se puede reservar, al centro con su ícono y un solo botón, también la que ya no existe"
```

---

### Task 23: El horario por día

Dibujo: grupo C del artifact («Reservar, por día» y «Horario, por día»; controles «La hora en que lo abre» y «El horario»). Cuatro correcciones a lo que ya construyó el 2c:

- «Reservas cerradas» en lugar de «Ya cerró».
- Cuando ya pasó todo un turno, un renglón («Las clases de la mañana ya pasaron.»), solo por día. Mientras quede una clase del turno por dar, cada una sigue en su tarjeta, apagada.
- La tira de días se desliza: en celular seis a la vista y el séptimo asomado; en computadora caben los siete.
- El horario vacío va al centro, con su ícono y «Escríbenos» (lectura 32).

**Files:**
- Modify: `src/lib/alumna/horario.ts` (`stateLabel`)
- Modify: `src/components/alumna/horario/day-list.tsx`, `day-strip.tsx`, `horario-view.tsx`
- Modify: `src/app/alumna/(app)/horario-con-cuenta.tsx` (sin pastilla «Coach» si no hay clases)
- Test: `tests/alumna-horario.test.ts`, `tests/e2e/horario.alumna.ts`

- [ ] **Step 1: «Reservas cerradas», prueba que falla.** En `tests/alumna-horario.test.ts`, el renglón `[{ state: 'cerrada', free: 3, myReformer: null }, 'Ya cerró']` pasa a `'Reservas cerradas'`, y el nombre de la prueba de la línea 55 a `'si el estudio cierra la reserva antes de empezar, «Reservas cerradas»'`.

Run: `P test tests/alumna-horario.test.ts` → FAIL. En `stateLabel` (`src/lib/alumna/horario.ts`), `case 'cerrada': return 'Reservas cerradas';` y cambiar «Ya cerró» por «Reservas cerradas» en el comentario de `ClassView.label`. Run → PASS. Buscar `Ya cerró` en `tests/e2e` y cambiarlo igual.

- [ ] **Step 2: Pruebas de navegador, que fallan.** En `tests/e2e/horario.alumna.ts` (con `ALUMNA`), agregar:

```ts
test('la tira de días se desliza en celular y caben todos en computadora', async ({ page }) => {
  await visit(page, '/?vista=dia');
  const tira = page.getByRole('group', { name: 'Días' });
  const dias = tira.getByRole('button');
  const ancho = await tira.evaluate((el) => el.getBoundingClientRect().width);
  const boton = await dias.first().evaluate((el) => el.getBoundingClientRect().width);
  if (esComputadora(page)) expect(boton * (await dias.count())).toBeLessThanOrEqual(ancho + 1);
  else {
    // Seis a la vista: cada botón mide (ancho − 5 huecos de 8) / 6, al menos 44 px.
    expect(boton).toBeGreaterThanOrEqual(44);
    // Solo se desliza con más de seis días (en domingo hay seis: no se desliza).
    if ((await dias.count()) > 6) expect(await tira.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  }
});
```

y para lo vacío, en `tests/alumna-horario.test.ts` no hace falta (es pantalla): se mira con el control «El horario: El estudio aún no publica clases» del artifact y con una base local sin clases.

Para el turno que ya pasó, la prueba de navegador dependería de la hora a la que corre: se prueba la función pura `turnoPasado` del Step 3 en `tests/alumna-horario.test.ts` (Vitest solo toma `tests/**/*.test.ts`):

```ts
import { turnoPasado } from '@/components/alumna/horario/day-list';
import type { ClassView } from '@/lib/alumna/horario';

it('un turno ya pasó solo si pasaron todas sus clases', () => {
  const c = (state: ClassView['state']) => ({ state }) as ClassView;
  expect(turnoPasado([c('paso'), c('paso')])).toBe(true);
  expect(turnoPasado([c('paso'), c('libre')])).toBe(false);
  expect(turnoPasado([])).toBe(false);
});
```

Avisar al usuario (puerto 3100). Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario` y `P test tests/alumna-horario.test.ts` → FAIL.

- [ ] **Step 3: El turno que ya pasó.** En `src/components/alumna/horario/day-list.tsx`:

```tsx
import { Clock } from 'lucide-react';

/** Ya pasaron todas las clases de un turno (`todoPaso` de mas-2c.js). */
export function turnoPasado(classes: Pick<ClassView, 'state'>[]): boolean {
  return classes.length > 0 && classes.every((c) => c.state === 'paso');
}

function YaPasaron({ turno, className }: { turno: 'manana' | 'tarde'; className?: string }) {
  return (
    <p className={cn('flex items-center gap-2 px-1 text-sm text-(--a-txt2)', className)}>
      <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
      <span>{`Las clases de la ${turno === 'manana' ? 'mañana' : 'tarde'} ya pasaron.`}</span>
    </p>
  );
}
```

y en `DayList`, dentro de cada `<section>` de turno, debajo del `<p>` del turno, la lista se cambia por el renglón cuando ya pasaron todas:

```tsx
          {turnoPasado(classes) ? (
            <YaPasaron turno={t} />
          ) : (
            <div className="flex flex-col gap-3 lg:gap-0 lg:rounded-[24px] lg:border lg:border-transparent lg:bg-(--a-card) lg:px-5 lg:py-1.5 lg:shadow-(--a-card-shadow)">
              {/* …las `ClaseRow` de hoy, sin cambios… */}
            </div>
          )}
```

(el `div` y su `map` son los de hoy; solo quedan dentro de la rama). La tarea 25 reescribe `DayList` completo con esto y con el filtro de coach de celular.

- [ ] **Step 4: La tira que se desliza.** En `src/components/alumna/horario/day-strip.tsx` (`.h2-tira.h2-desliza` de mas-2c.css: `display:flex; gap:8px; overflow-x:auto; scroll-snap-type:x proximity`, sin barra; cada botón `flex: 0 0 calc((100% - 40px)/6)` en celular y `calc((100% - 48px)/7)` en computadora, o `calc((100% - 56px)/7.5)` si son más de siete):

```tsx
      className={cn(
        'sticky top-0 z-10 -mx-5 flex snap-x snap-proximity scroll-px-5 gap-2 overflow-x-auto bg-background px-5 py-2 [scrollbar-width:none] lg:static lg:m-0 lg:p-0 [&::-webkit-scrollbar]:hidden',
      )}
```

y cada botón: `'shrink-0 grow-0 basis-[calc((100%-40px)/6)] snap-start lg:basis-[calc((100%-48px)/7)]'` más, si `days.length > 7`, `lg:basis-[calc((100%-56px)/7.5)]`. Quitar el `style` con `--n` y la clase `grid …`. El día elegido se trae a la vista al abrir y al cambiar:

```tsx
  const elegido = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    elegido.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
```

(`ref={on ? elegido : undefined}` en el botón).

- [ ] **Step 5: Lo vacío, al centro.** En `src/components/alumna/horario/horario-view.tsx`, el bloque `if (!day)`:

```tsx
  if (!day) {
    return (
      <div className="flex flex-col gap-3">
        <H className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</H>
        <div className="flex flex-col items-center gap-3 px-3 pt-10 pb-2 text-center">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-card)">
            <CalendarDays className="size-5" strokeWidth={1.6} />
          </span>
          <p className="font-heading text-xl leading-6">Todavía no hay clases en el horario</p>
          <p className="text-(--a-txt2) [text-wrap:balance]">{cuenta ? 'El estudio las publica pronto. Date una vuelta más tarde o escríbenos.' : 'El estudio las publica pronto. Date una vuelta más tarde.'}</p>
          {cuenta ? (
            <Link href="/cuenta/escribenos" className={aButton({ variant: 'outline', size: 'sm' })}>
              Escríbenos
            </Link>
          ) : null}
        </div>
      </div>
    );
  }
```

En `src/app/alumna/(app)/horario-con-cuenta.tsx`, la pastilla «Coach» solo si hay clases: `{horario.days.length > 0 ? <CoachButton … /> : null}`.

- [ ] **Step 6: Correr, mirar y commit.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario reservar`, `P test`, `P exec tsc --noEmit` y `P lint` → PASS. Mirar a 390 y 1440 contra «Reservar, por día» y «Horario, por día» a las 8:50 y a las 11:00 (en local, con el reloj de la máquina o una clase de hace un rato).

```bash
git add src/lib/alumna/horario.ts src/components/alumna/horario "src/app/alumna/(app)/horario-con-cuenta.tsx" tests/alumna-horario.test.ts tests/e2e/horario.alumna.ts
git commit -m "Alumnas: «Reservas cerradas», el turno que ya pasó en un renglón, la tira que se desliza y el horario vacío al centro"
```

---

### Task 24: La semana por páginas

Dibujo: grupo C («Reservar, por semana» y «Horario, por semana»; controles «La semana», «Con cuántos días se abre una clase» y «Coaches en un turno»). Semana por semana, con flechas; los días que no se abren, apagados; lo que ya pasó o ya cerró, un punto gris (celular) o «Ya pasó» y «Cerrada» (computadora); dos coaches con «Dos» o sus dos nombres. Lectura 29.

**Files:**
- Modify: `src/lib/alumna/fechas.ts` (recibe `rangeLabel` y `weekTitle`), `src/lib/alumna/horario.ts` (`hasta` y `abreDias` en `Horario`)
- Create: `src/components/alumna/horario/semanas.ts`
- Modify: `src/components/alumna/horario/params.ts` (`semana`), `week-grid.tsx`, `horario-view.tsx`
- Test: `tests/alumna-semanas.test.ts`, `tests/alumna-horario.test.ts`, `tests/e2e/horario.alumna.ts`

- [ ] **Step 1: Los nombres de las fechas, a `fechas.ts`.** `rangeLabel` y `weekTitle` son puras y las necesita el navegador: moverlas de `horario.ts` a `src/lib/alumna/fechas.ts` (con `cap` y `parts` como funciones locales) y en `horario.ts` dejar `import { rangeLabel, weekTitle } from './fechas';` (los usa `loadHorario`) y `export { rangeLabel, weekTitle };` para no cambiar sus nombres (un `export … from` solo no crea los nombres dentro del archivo). `P test tests/alumna-horario.test.ts` → PASS sin tocar la prueba.

- [ ] **Step 2: `hasta` y `abreDias`.** En `Horario` (`horario.ts`):

```ts
  /** El último día que ya se puede reservar: hoy + `abreDias` (lectura 1). */
  hasta: string;
  abreDias: number;
```

En `loadHorario`, los dos `return` llevan `hasta: last, abreDias: rules.abreDias`. Agregar a la prueba de `loadHorario` de `tests/alumna-horario.test.ts`: `expect(h).toMatchObject({ hasta: '2026-12-07', abreDias: 7 })` (con su `NOW`). Run → PASS.

- [ ] **Step 3: Las páginas, prueba que falla.** Crear `tests/alumna-semanas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { semanas } from '@/components/alumna/horario/semanas';
import type { DayView } from '@/lib/alumna/horario';

const dia = (date: string) => ({ date, classes: [] }) as unknown as DayView;

describe('la semana por páginas (lectura 29)', () => {
  it('hoy es lunes 30 y se abre 7 días: esta semana y la que sigue', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', days: ['2026-11-30', '2026-12-01', '2026-12-05', '2026-12-07'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo, x.rango, x.falta])).toEqual([
      ['Esta semana', 'Semana del 30 al 5', '30 nov – 5 dic', false],
      ['La semana que sigue', 'Semana del 7 al 12', '7 – 12 dic', true],
    ]);
    expect(s[0].eyebrow).toBe('Noviembre y diciembre');
    expect(s[1].cols.map((c) => [c.tag, c.day, c.fuera])).toEqual([
      ['LUN', 7, false],
      ['MAR', 8, true],
      ['MIÉ', 9, true],
      ['JUE', 10, true],
      ['VIE', 11, true],
      ['SÁB', 12, true],
    ]);
    expect(s[0].cols[0]).toMatchObject({ hoy: true, dia: { date: '2026-11-30' } });
  });

  it('a media semana: los días que ya pasaron, apagados', () => {
    const [s] = semanas({ today: '2026-12-02', hasta: '2026-12-09', days: [dia('2026-12-02')] });
    expect(s.cols.slice(0, 3).map((c) => c.fuera)).toEqual([true, true, false]);
  });

  it('con una clase en domingo, la semana trae domingo', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', days: [dia('2026-12-06')] });
    expect(s[0].cols).toHaveLength(7);
    expect(s[0].cols[6].tag).toBe('DOM');
  });

  it('en domingo (sin clases ese día), empieza en la semana que sigue', () => {
    const s = semanas({ today: '2026-12-06', hasta: '2026-12-13', days: ['2026-12-07', '2026-12-12'].map(dia) });
    expect(s.map((x) => x.titulo)).toEqual(['Semana del 7 al 12']);
    expect(s[0]).toMatchObject({ nombre: 'Esta semana', falta: false });
  });

  it('sin clases, ninguna', () => {
    expect(semanas({ today: '2026-11-30', hasta: '2026-12-07', days: [] })).toEqual([]);
  });

  it('con 14 días, tres páginas', () => {
    expect(semanas({ today: '2026-11-30', hasta: '2026-12-14', days: [dia('2026-11-30')] }).map((x) => x.nombre)).toEqual(['Esta semana', 'La semana que sigue', 'En dos semanas']);
  });
});
```

Run: `P test tests/alumna-semanas.test.ts` → FAIL.

- [ ] **Step 4: `semanas.ts`.** Crear `src/components/alumna/horario/semanas.ts` (puro, sin `db`: lo usa el navegador):

```ts
import type { DayView, Horario } from '@/lib/alumna/horario';
import { DOW, rangeLabel, weekTitle } from '@/lib/alumna/fechas';
import { addDays, weekdayOf } from '@/lib/booking/time';

export type SemanaCol = { date: string; tag: string; day: number; hoy: boolean; /** Antes de hoy o después de `hasta`: sin clases y apagado. */ fuera: boolean; dia: DayView | null };
export type Semana = { nombre: string; eyebrow: string; titulo: string; rango: string; cols: SemanaCol[]; /** Hay días que todavía no se abren. */ falta: boolean };

const NOMBRES = ['Esta semana', 'La semana que sigue', 'En dos semanas'];

/** Las semanas de calendario que tocan lo que ya se puede reservar (lectura 29): de lunes a sábado, y domingo si hay clase en domingo. */
export function semanas(h: Pick<Horario, 'today' | 'hasta' | 'days'>): Semana[] {
  if (h.days.length === 0) return [];
  const domingo = h.days.some((d) => weekdayOf(d.date) === 6);
  const porFecha = new Map(h.days.map((d) => [d.date, d]));
  const out: Semana[] = [];
  // Desde el lunes de la semana del primer día con clases: un domingo sin clases no abre en la semana que ya pasó.
  const primero = h.days[0].date;
  for (let lunes = addDays(primero, -weekdayOf(primero)); lunes <= h.hasta; lunes = addDays(lunes, 7)) {
    const cols = Array.from({ length: domingo ? 7 : 6 }, (_, i) => {
      const date = addDays(lunes, i);
      return { date, tag: DOW[i], day: Number(date.slice(8)), hoy: date === h.today, fuera: date < h.today || date > h.hasta, dia: porFecha.get(date) ?? null };
    });
    const first = cols[0].date;
    const last = cols.at(-1)!.date;
    const { eyebrow, title } = weekTitle(first, last);
    out.push({ nombre: NOMBRES[out.length] ?? `En ${out.length} semanas`, eyebrow, titulo: title, rango: rangeLabel(first, last), cols, falta: cols.some((c) => c.date > h.hasta) });
  }
  return out;
}
```

Run: `P test tests/alumna-semanas.test.ts` → PASS.

- [ ] **Step 5: La semana en la dirección.** En `params.ts`: `export type HorarioParam = 'dia' | 'vista' | 'coach' | 'semana';`.

- [ ] **Step 6: El cuadro por páginas.** En `src/components/alumna/horario/week-grid.tsx` se quedan `COLS`, `CELDA` y `HoraCelda`. Lo demás pasa a esto:

```tsx
import type { Semana, SemanaCol } from './semanas';

/** La coach de ese turno ese día. Con dos (lectura 8): sus caritas juntas, y «Dos» en celular o sus nombres en computadora. */
function CoachCelda({ coaches, dimmed }: { coaches: CoachView[]; dimmed: boolean }) {
  if (coaches.length === 0) return <span />;
  return (
    <span className={cn('flex min-w-0 flex-col items-center gap-0.5', dimmed && 'opacity-[.26]')}>
      <span className="flex">
        {coaches.slice(0, 2).map((c, i) => (
          <CoachAvatar key={c.id} coach={c} size="s" className={cn(i > 0 && '-ml-3 shadow-[0_0_0_2px_var(--a-card)]')} />
        ))}
      </span>
      <small className="max-w-full truncate text-center text-[10px] leading-[1.2] text-(--a-txt2) lg:text-xs lg:leading-normal">
        {coaches.length === 1 ? (
          coaches[0].first
        ) : (
          <>
            <span className="lg:hidden">Dos</span>
            <span className="hidden lg:inline">{coaches.slice(0, 2).map((c) => c.first).join(' y ')}</span>
          </>
        )}
      </small>
    </span>
  );
}

function Celda({ col, c, quien, coach, href, selected }: { col: SemanaCol; c: ClassView | undefined; quien: CoachView | undefined; coach: string | null; href: (id: string) => string; selected: boolean }) {
  if (!c || !col.dia) return <span aria-hidden className="h-11" />;
  const nombre = `${col.dia.title}, ${timeLabel(c.time)}${quien ? ` con ${quien.short}` : ''}`;
  if (coach !== null && c.coachId !== coach && c.state !== 'mia') {
    return (
      <span className={cn(CELDA, 'opacity-[.26]')}>
        <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}, de otra coach`}</span>
        <span aria-hidden className="lg:hidden">
          {c.free || '–'}
        </span>
        <span aria-hidden className="hidden lg:inline">
          {c.free ? `${c.free} lugares` : c.label}
        </span>
      </span>
    );
  }
  if (c.state === 'mia') {
    return (
      <span className={cn(CELDA, 'bg-em text-background lg:font-medium')}>
        <Check aria-hidden className="size-4 lg:size-3.5" strokeWidth={2.2} />
        <span aria-hidden className="hidden lg:inline">
          Tuya
        </span>
        <span className="sr-only">{`${nombre}, ${c.label}`}</span>
      </span>
    );
  }
  if (c.state === 'libre' || c.state === 'ultimo') {
    return (
      <Link
        href={href(c.id)}
        aria-label={`${nombre}, ${c.label.toLowerCase()}. Reservar`}
        className={cn(
          CELDA,
          'bg-background outline-none transition-colors duration-300 hover:bg-[color-mix(in_srgb,var(--em)_16%,var(--background))] lg:hover:bg-ink lg:hover:text-background focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
          c.state === 'ultimo' && 'lg:font-medium lg:text-em',
          selected && 'lg:bg-(--a-card) lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        )}
      >
        <span aria-hidden className="lg:hidden">
          {c.free}
        </span>
        {c.state === 'ultimo' ? <i aria-hidden className="size-[5px] rounded-full bg-em" /> : null}
        <span aria-hidden className="hidden lg:inline">
          {c.state === 'ultimo' ? 'Último' : `${c.free} lugares`}
        </span>
      </Link>
    );
  }
  if (c.state === 'paso' || c.state === 'cerrada') {
    // Celular: un punto gris, sin número. Computadora: «Ya pasó» y «Cerrada» (`cuadroPc`).
    return (
      <span className={cn(CELDA, 'bg-transparent lg:text-ink/65')}>
        <i aria-hidden className="size-[5px] rounded-full bg-ink/30 lg:hidden" />
        <span aria-hidden className="hidden lg:inline">
          {c.state === 'paso' ? 'Ya pasó' : 'Cerrada'}
        </span>
        <span className="sr-only">{`${nombre}, ${c.state === 'paso' ? 'ya pasó' : 'reservas cerradas'}`}</span>
      </span>
    );
  }
  return (
    <span className={cn(CELDA, 'bg-background text-ink/35 lg:bg-transparent lg:text-ink/65')}>
      <span aria-hidden className="lg:hidden">
        –
      </span>
      <span aria-hidden className="hidden lg:inline">
        {c.label}
      </span>
      <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}`}</span>
    </span>
  );
}

type Props = { semana: Semana; coaches: CoachView[]; coach: string | null; href: (classId: string) => string; selectedId?: string; abreDias: number };

/** Una semana del cuadro (`cuadroCel` y `cuadroPc` de mas-2c.js): días arriba, la coach de cada turno y las horas a un lado. */
export function WeekGrid({ semana, coaches, coach, href, selectedId, abreDias }: Props) {
  const { cols } = semana;
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const style = { '--n': cols.length } as CSSProperties;
  const todas = cols.flatMap((c) => c.dia?.classes ?? []);
  const turnos = (['manana', 'tarde'] as const)
    .map((t) => ({ t, horas: [...new Set(todas.filter((c) => c.turno === t).map((c) => c.time))].sort() }))
    .filter((x) => x.horas.length > 0);
  const gris = todas.some((x) => x.state === 'paso' || x.state === 'cerrada');
  const falta = semana.falta ? `Los días que faltan se abren ${abreDias} días antes de cada clase.` : '';
  return (
    <section aria-label="Las clases de la semana" className="flex flex-col gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-3 shadow-(--a-card-shadow) lg:gap-3 lg:px-4 lg:py-5">
      <div className={COLS} style={style}>
        <span />
        {cols.map((d) => (
          <span key={d.date} className={cn('flex flex-col items-center gap-px lg:gap-0.5', d.hoy && 'text-em', d.fuera && 'opacity-40')}>
            <i className={cn('text-[10px] font-semibold tracking-[.06em] not-italic lg:text-[11px] lg:tracking-[.08em]', !d.hoy && 'text-(--a-txt2)')}>{d.hoy ? 'HOY' : d.tag}</i>
            <b className="font-heading text-base font-normal lg:text-[20px]">{d.day}</b>
          </span>
        ))}
      </div>
      {turnos.map(({ t, horas }, ti) => (
        <Fragment key={t}>
          {ti > 0 ? <div aria-hidden className="h-px bg-(--a-hair)" /> : null}
          <div className={COLS} style={style}>
            <span />
            {cols.map((d) => {
              const ids = [...new Set((d.dia?.classes ?? []).filter((c) => c.turno === t).map((c) => c.coachId))];
              const quienes = ids.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
              return <CoachCelda key={d.date} coaches={quienes} dimmed={coach !== null && !ids.includes(coach)} />;
            })}
            {horas.map((time) => (
              <Fragment key={time}>
                <HoraCelda time={time} />
                {cols.map((d) => {
                  const c = d.dia?.classes.find((x) => x.time === time);
                  return <Celda key={d.date} col={d} c={c} quien={c ? byId.get(c.coachId) : undefined} coach={coach} href={href} selected={!!c && c.id === selectedId} />;
                })}
              </Fragment>
            ))}
          </div>
        </Fragment>
      ))}
      <div aria-hidden className="h-px bg-(--a-hair) lg:hidden" />
      <p className="text-xs leading-[1.4] text-(--a-txt2) lg:hidden">
        {`Toca una clase para apartar tu lugar. El número dice cuántos lugares quedan; con punto, es el último. ${gris ? 'Con un punto gris, ya pasó o ya cerró. ' : ''}${falta}`.trim()}
      </p>
      {falta ? (
        <>
          <div aria-hidden className="hidden h-px bg-(--a-hair) lg:block" />
          <p className="hidden text-sm text-(--a-txt2) lg:block">{falta}</p>
        </>
      ) : null}
    </section>
  );
}
```

  Quitar los imports que ya no se usan (`DayView`, `Horario`). En el día de hoy la cabecera dice «HOY» como antes (`DayView.tag`).

- [ ] **Step 7: Las flechas y el título.** En `horario-view.tsx`, junto a los otros `useHorarioParam`, **antes** del `if (!day)` (un hook después de un `return` rompe `react-hooks/rules-of-hooks`). Importar `ChevronLeft` y `ChevronRight` de `lucide-react`, y `semanas` y `type Semana` de `./semanas`:

```tsx
  const [semanaParam, setSemana] = useHorarioParam('semana');
  const paginas = semanas(horario);
  const base = paginas.findIndex((s) => s.cols.some((c) => c.date === (diaParam ?? dia ?? horario.today)));
  const pagina = Math.min(Math.max(semanaParam !== null ? Number(semanaParam) || 0 : Math.max(base, 0), 0), Math.max(paginas.length - 1, 0));
  const semana = paginas[pagina];
```

  En `titulo('semana')`: el renglón de arriba en celular es `semana.eyebrow`, el título `semana.titulo` y en computadora el renglón de arriba `semana.rango` (por día sigue `horario.range`). Arriba del cuadro (`.h2-sn`: en celular las flechas a los extremos; en computadora juntas a la izquierda, 16 px entre piezas):

```tsx
function Flechas({ semana, pagina, total, onChange }: { semana: Semana; pagina: number; total: number; onChange: (n: number) => void }) {
  const flecha = (dir: -1 | 1) => (
    <button type="button" aria-label={dir < 0 ? 'Semana anterior' : 'Semana siguiente'} disabled={dir < 0 ? pagina === 0 : pagina >= total - 1} onClick={() => onChange(pagina + dir)} className="grid size-11 place-items-center rounded-full bg-(--a-card) outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-35">
      {dir < 0 ? <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} /> : <ChevronRight aria-hidden className="size-[18px]" strokeWidth={1.8} />}
    </button>
  );
  return (
    <div className="flex items-center justify-between gap-3 lg:justify-start lg:gap-4">
      {flecha(-1)}
      <b aria-live="polite" className="font-medium">{semana.nombre}</b>
      {flecha(1)}
    </div>
  );
}
```

  `porSemana` pasa a `<><Flechas … onChange={(n) => setSemana(String(n))} /><WeekGrid semana={semana} coaches={horario.coaches} coach={coach} href={href} selectedId={selectedId} abreDias={horario.abreDias} /></>`.

- [ ] **Step 8: Prueba de navegador.** En `tests/e2e/horario.alumna.ts`:

```ts
test('la semana va por páginas, con flechas', async ({ page }) => {
  await visit(page, '/?vista=semana');
  await expect(page.getByText('Esta semana', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Semana anterior' })).toBeDisabled();
  const siguiente = page.getByRole('button', { name: 'Semana siguiente' });
  // En domingo la ventana cabe en una sola semana: no hay a dónde ir.
  test.skip(await siguiente.isDisabled(), 'La ventana cabe en una sola semana (hoy es domingo)');
  await siguiente.click();
  await expect(page.getByText('La semana que sigue', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/semana=1/);
  // La nota solo sale si quedan días por abrir (en sábado la semana que sigue cabe entera).
  const sinAbrir = await page.getByRole('region', { name: 'Las clases de la semana' }).locator('.opacity-40').count();
  if (sinAbrir > 0) await expect(page.getByText(/Los días que faltan se abren \d+ días antes de cada clase\./).filter({ visible: true })).toBeVisible();
  await revisarAccesibilidad(page);
});
```

  Si alguna prueba vieja contaba las columnas del cuadro o buscaba un día de la semana que sigue en la primera página, cambiarla para que pase por la flecha.

Avisar al usuario (puerto 3100). Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario`, `P test`, `P exec tsc --noEmit` y `P lint` → PASS. Mirar a 390 y 1440 contra «Reservar, por semana» y «Horario, por semana».

- [ ] **Step 9: Commit.**

```bash
git add src/lib/alumna/fechas.ts src/lib/alumna/horario.ts src/components/alumna/horario tests/alumna-semanas.test.ts tests/alumna-horario.test.ts tests/e2e/horario.alumna.ts
git commit -m "Alumnas: la semana por páginas con flechas, lo que ya pasó en gris y dos coaches con su nombre"
```

---

### Task 25: El menú de coach que sale de la pastilla

Dibujo: grupo C («Elegir coach»; control «Qué eligió»). En celular la pastilla «Coach» se queda y de ella sale un menú del mismo color (ya no la hoja). Al elegir:

- el menú se cierra y su carita queda en la pastilla;
- el día enseña solo sus clases;
- en la tira se apagan los días en que no da clase;
- «Ver todas» va a la altura del primer turno;
- si no da clase ese día, el aviso va al centro.

En computadora no cambia (las caritas atenúan). Lectura 30.

**Files:**
- Modify: `src/components/alumna/horario/coach-filter.tsx`, `day-list.tsx`, `day-strip.tsx`, `horario-view.tsx`
- Modify: `src/app/alumna/alumna.css` (`a-co-m`)
- Test: `tests/e2e/horario.alumna.ts`

- [ ] **Step 1: Prueba de navegador, que falla.** En `tests/e2e/horario.alumna.ts`, una prueba solo de celular (`test.skip(esComputadora(page))`):

```ts
test('el menú de coach sale de la pastilla y el día enseña solo sus clases', async ({ page }) => {
  test.skip(esComputadora(page), 'En computadora son las caritas');
  await visit(page, '/?vista=dia');
  const pastilla = page.getByRole('button', { name: 'Elegir coach' });
  await pastilla.click();
  await expect(pastilla).toHaveAttribute('aria-expanded', 'true');
  const menu = page.getByRole('menu', { name: 'Ver las clases de' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const una = menu.getByRole('menuitemradio').nth(1);
  const nombre = (await una.locator('b').textContent())!;
  await una.click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { name: `Coach: ${nombre}. Cambiar` })).toBeVisible();
  await expect(page).toHaveURL(/coach=/);
  // Solo sus clases (las tarjetas visibles dicen «con <su nombre>»), o el aviso al centro si ese día no da clase.
  // Se cuentan tarjetas, no enlaces: una clase atenuada tampoco era enlace antes.
  const tarjetas = page.getByRole('main').getByText(/^con /).filter({ visible: true });
  const ajenas = tarjetas.filter({ hasNotText: nombre });
  // Su propia clase («Tu lugar») sale aunque sea de otra coach (lectura 30): solo esas pueden ser ajenas.
  const suyas = page.getByRole('main').getByText(/^Tu lugar/).filter({ visible: true });
  expect(await ajenas.count()).toBeLessThanOrEqual(await suyas.count());
  if ((await tarjetas.count()) === 0) await expect(page.getByText(`${nombre} no da clase este día.`)).toBeVisible();
  await page.getByRole('button', { name: 'Ver todas' }).filter({ visible: true }).first().click();
  await expect(page).not.toHaveURL(/coach=/);
  await expect(page.getByRole('button', { name: 'Elegir coach' })).toBeVisible();
  await revisarAccesibilidad(page);
});
```

  **La prueba vieja del filtro** («el filtro de coach deja ver solo sus clases», `tests/e2e/horario.alumna.ts`, líneas 28 a 41) busca en celular la hoja y el renglón «Solo las clases de…», que dejan de existir ahí. Su rama de celular pasa a:

```ts
    } else {
      await page.getByRole('button', { name: 'Elegir coach' }).click();
      await page.getByRole('menu', { name: 'Ver las clases de' }).getByRole('menuitemradio').nth(1).click();
      await expect(page).toHaveURL(/coach=/);
      await page.getByRole('button', { name: 'Ver todas' }).filter({ visible: true }).first().click();
      await expect(page).not.toHaveURL(/coach=/);
      return;
    }
```

  (la rama de computadora, con «Solo las clases de…», se queda como está).

Avisar al usuario (puerto 3100). Run → FAIL (sale la hoja).

- [ ] **Step 2: El menú.** En `src/components/alumna/horario/coach-filter.tsx`, `CoachButton` deja de usar `ASheet` (`.co-w`, `.co-m` de mas-2c.css: 252 px, 8 px de aire, radio 24, del color de la pastilla, sombra `0 16px 48px rgb(44 44 44 / .2)`; renglones de 48 px con radio 16; el elegido en marfil; foto de 36; la flecha de la pastilla gira):

```tsx
export function CoachButton({ coaches, days, className }: { coaches: CoachView[]; days: DayView[]; className?: string }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const [open, setOpen] = useState(false);
  const pastilla = useRef<HTMLButtonElement>(null);
  const primero = useRef<HTMLButtonElement>(null);
  const elegida = coaches.find((c) => c.id === coach) ?? null;
  useEffect(() => {
    if (!open) return;
    primero.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      pastilla.current?.focus();
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);
  const elegir = (id: string | null) => {
    setCoach(id);
    setOpen(false);
    pastilla.current?.focus();
  };
  return (
    <span className="relative inline-flex">
      <button
        ref={pastilla}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={elegida ? `Coach: ${elegida.short}. Cambiar` : 'Elegir coach'}
        // La pastilla mide 36 px como `.dato`; el `after` deja 44 px de alto para el dedo.
        className={cn(
          'relative inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-2 pr-4 pl-2 text-sm leading-5 font-medium whitespace-nowrap outline-none after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:ring-2 focus-visible:ring-ink',
          open && 'z-[31]',
          className,
        )}
      >
        <span aria-hidden className="flex">
          {(elegida ? [elegida] : coaches.slice(0, 3)).map((c, i) => (
            <CoachAvatar key={c.id} coach={c} size="xs" className={cn('-my-0.5 size-6 text-[11px] shadow-[0_0_0_2px_var(--a-card)]', i > 0 && '-ml-2')} />
          ))}
        </span>
        {elegida ? elegida.short : 'Coach'}
        <ChevronDown aria-hidden className={cn('size-4 transition-transform duration-300 motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.8} />
      </button>
      {open ? (
        <>
          {/* Un velo sin color: tocar fuera cierra. */}
          <div aria-hidden className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <ul role="menu" aria-label="Ver las clases de" className="a-co-m absolute top-[calc(100%+8px)] right-0 z-[31] flex w-[252px] flex-col gap-0.5 rounded-[24px] bg-(--a-card) p-2 shadow-[0_16px_48px_rgb(44_44_44/0.2)]">
            {[null, ...coaches].map((c, i) => {
              const on = (c?.id ?? null) === coach;
              const n = c ? cuantas(days, c.id) : 0;
              return (
                <li key={c?.id ?? 'todas'} role="none">
                  <button ref={i === 0 ? primero : undefined} type="button" role="menuitemradio" aria-checked={on} onClick={() => elegir(c?.id ?? null)} className={cn('flex min-h-12 w-full items-center gap-3 rounded-[16px] py-1.5 pr-3.5 pl-2 text-left outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ink', on && 'bg-background')}>
                    {c ? (
                      <CoachAvatar coach={c} size="xs" className="size-9" />
                    ) : (
                      <span aria-hidden className={cn('grid size-9 place-items-center rounded-full', on ? 'bg-(--a-card)' : 'bg-background')}>
                        <Users className="size-[18px]" strokeWidth={1.6} />
                      </span>
                    )}
                    <b className="mr-auto font-medium">{c ? c.short : 'Todas'}</b>
                    {c ? <span className="text-sm text-(--a-txt2)">{`${n} ${n === 1 ? 'clase' : 'clases'}`}</span> : on ? <Check aria-hidden className="size-[18px]" strokeWidth={2} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </span>
  );
}
```

  Flechas arriba y abajo entre los renglones del menú (`role="menu"` lo pide), en el `<ul>`:

```tsx
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
              e.preventDefault();
              const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
              const i = items.indexOf(document.activeElement as HTMLButtonElement);
              items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
            }}
```

  Importar `useEffect` y `useRef`. Quitar el import de `ASheet` y `ASheetHeader`.

En `alumna.css`:

```css
/* El menú de coach sale de la pastilla (`l-co-m`). */
@keyframes a-co-m {
  from {
    opacity: 0;
    transform: scale(0.9) translateY(-8px);
  }
}
.a-co-m {
  transform-origin: 100% 0;
  animation: a-co-m 0.24s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
```

  y `.a-co-m` en la lista de `prefers-reduced-motion`.

- [ ] **Step 3: Solo sus clases en celular.** En `day-list.tsx`, en `ClaseRow`, la clase de una clase atenuada pasa de `dimmed && 'opacity-[.26] lg:opacity-[.26]'` a `dimmed && 'max-lg:hidden lg:opacity-[.26]'` (en celular no sale; en computadora se atenúa). `DayList` completo:

```tsx
type Props = { day: DayView; coaches: CoachView[]; coach: string | null; href: (classId: string) => string; selectedId?: string; /** Quita el filtro de coach. */ onVerTodas: () => void };

/**
 * Las clases de un día, por turno (`.turno` y `.pc-l`). Con filtro de coach: en celular solo las suyas (lectura 30),
 * con «Ver todas» a la altura del primer turno; en computadora las demás se atenúan. Un turno que ya pasó completo es un
 * renglón (tarea 23); en celular se cuenta con las que se ven.
 */
export function DayList({ day, coaches, coach, href, selectedId, onVerTodas }: Props) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const suyas = (classes: ClassView[]) => (coach ? classes.filter((c) => c.coachId === coach || c.state === 'mia') : classes);
  const turnos = (['manana', 'tarde'] as const).map((t) => ({ t, classes: day.classes.filter((c) => c.turno === t) })).filter((x) => x.classes.length > 0);
  const quien = coach ? byId.get(coach) : undefined;
  const primeroCel = turnos.findIndex(({ classes }) => suyas(classes).length > 0);
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {quien && primeroCel < 0 ? (
        <div className="flex flex-col items-center gap-3 px-3 pt-10 pb-2 text-center lg:hidden">
          <p className="text-(--a-txt2) [text-wrap:balance]">
            <b className="font-medium text-ink">{`${quien.short} no da clase este día.`}</b> Arriba se apagan los días en que no da clase.
          </p>
          <ATextLink onClick={onVerTodas} className="text-sm">
            Ver todas
          </ATextLink>
        </div>
      ) : null}
      {turnos.map(({ t, classes }, i) => {
        const cel = suyas(classes);
        const pasoPc = turnoPasado(classes);
        const pasoCel = turnoPasado(cel);
        return (
          <section key={t} aria-labelledby={`turno-${t}`} className={cn('flex flex-col gap-3', cel.length === 0 && 'max-lg:hidden')}>
            <div className="flex items-center justify-between gap-3">
              <p id={`turno-${t}`} className={ET}>
                {t === 'manana' ? 'Mañana' : 'Tarde'}
              </p>
              {coach && i === primeroCel ? (
                <ATextLink onClick={onVerTodas} className="text-sm lg:hidden">
                  Ver todas
                </ATextLink>
              ) : null}
            </div>
            {pasoCel ? <YaPasaron turno={t} className="lg:hidden" /> : null}
            {pasoPc ? <YaPasaron turno={t} className="max-lg:hidden" /> : null}
            {pasoCel && pasoPc ? null : (
              <div className={cn('flex flex-col gap-3 lg:gap-0 lg:rounded-[24px] lg:border lg:border-transparent lg:bg-(--a-card) lg:px-5 lg:py-1.5 lg:shadow-(--a-card-shadow)', pasoCel && 'max-lg:hidden', pasoPc && 'lg:hidden')}>
                {classes.map((c) => {
                  const q = byId.get(c.coachId);
                  if (!q) return null;
                  return <ClaseRow key={c.id} c={c} coach={q} href={href(c.id)} selected={c.id === selectedId} dimmed={!!coach && c.coachId !== coach && c.state !== 'mia'} />;
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
```

  Importar `ATextLink` de `@/components/alumna/text-link`. En `horario-view.tsx`, `<DayList … onVerTodas={() => setCoach(null)} />` con `const [coachParam, setCoach] = useHorarioParam('coach');`.

- [ ] **Step 4: Los días sin sus clases, apagados.** `DayStrip` recibe `apagados?: Set<string>`. Esos días llevan `opacity-40` y su `aria-label` suma `, sin clases de esta coach`. En `horario-view.tsx`:

```tsx
  const apagados = new Set(coach ? horario.days.filter((d) => !d.classes.some((c) => c.coachId === coach)).map((d) => d.date) : []);
```

  `CoachViendo` («Solo las clases de…») queda solo en computadora: `className={elegida ? 'hidden … lg:flex' : 'sr-only'}`.

- [ ] **Step 5: Correr, mirar y commit.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora horario reservar`, `P exec tsc --noEmit` y `P lint` → PASS. Mirar a 390 contra «Elegir coach» con sus cinco casos, y a 1440 que nada cambió.

```bash
git add src/components/alumna/horario src/app/alumna/alumna.css tests/e2e/horario.alumna.ts
git commit -m "Alumnas: el menú de coach sale de la pastilla; en celular el día enseña solo sus clases y se apagan los días en que no da"
```

---

### Task 26: El saldo del menú, «Tu camino» de la columna y «Tu paquete venció»

Tres pantallas que el usuario dejó «como abre» y que el código pinta distinto:

- **El saldo del menú de 232 px:** sin paquete dice «Aún sin paquete · Elige el tuyo», y terminado, «Se terminó».
- **«Tu camino» de la columna derecha** (`camino2c`): la meta recién lograda con su aro tierra y las líneas entre metas logradas en carbón. Sus frases: «¡Llegaste a 10 clases! Tu siguiente meta: 25.», «Te faltan 3 para llegar a 10.», «Más de 100 clases. ¡Qué constancia!». Lectura 31.
- **«Tu paquete venció» en computadora** (`fin2c`, «suave»): si venció con clases sin usar, sin palomitas ni cuenta. Dice «Tu paquete venció.» y «Venció el 28 de noviembre. Elige el siguiente y aparta tu lugar.».

**Files:**
- Modify: `src/lib/alumna/saldo.ts`, `src/lib/alumna/rail.ts`, `src/app/alumna/(app)/rail-inicio.tsx`, `src/lib/alumna/sin-clases.ts`, `src/components/alumna/reservar/sin-clases.tsx`, `src/app/alumna/(app)/clase/[id]/page.tsx`
- Test: `tests/alumna-saldo.test.ts`, `tests/alumna-reservar.test.ts`

- [ ] **Step 1: Pruebas que fallan.** En `tests/alumna-saldo.test.ts`:
  - los dos renglones de `saldoTexto` pasan a `[{ kind: 'terminado' }, { big: 0, title: 'clases te quedan', sub: 'Se terminó' }]` y `[{ kind: 'nunca' }, { big: 0, title: 'Aún sin paquete', sub: 'Elige el tuyo' }]`;
  - las de `caminoTexto` (líneas 66 a 69), por:

```ts
  it.each([
    [0, 'Te falta 1 para llegar a tu primera meta.'],
    [1, '¡Llegaste a 1 clase! Tu siguiente meta: 10.'],
    [7, 'Te faltan 3 para llegar a 10.'],
    [9, 'Te falta 1 para llegar a 10.'],
    [10, '¡Llegaste a 10 clases! Tu siguiente meta: 25.'],
    [100, '¡Llegaste a 100 clases! ¡Qué constancia!'],
    [120, 'Más de 100 clases. ¡Qué constancia!'],
  ])('Tu camino con %i', (n, texto) => {
    expect(caminoTexto(n, [1, 10, 25, 50, 75, 100])).toBe(texto);
  });
```

En `tests/alumna-reservar.test.ts`, donde se prueba `lastPackage` (líneas 208 a 227): agregar que `lastPackage` devuelve `expiresOn`, y una prueba de `vencioTexto`:

```ts
  it('«Tu paquete venció» solo si venció con clases sin usar', () => {
    expect(vencioTexto({ name: '8 clases', classes: 8, used: 3, expired: true, expiresOn: '2026-11-28' })).toBe('Venció el 28 de noviembre. Elige el siguiente y aparta tu lugar.');
    expect(vencioTexto({ name: '8 clases', classes: 8, used: 8, expired: true, expiresOn: '2026-11-28' })).toBeNull();
    expect(vencioTexto({ name: 'Ilimitado', classes: null, used: 0, expired: true, expiresOn: '2026-11-28' })).toBe('Venció el 28 de noviembre. Elige el siguiente y aparta tu lugar.');
    expect(vencioTexto(null)).toBeNull();
  });
```

Run: `P test tests/alumna-saldo.test.ts tests/alumna-reservar.test.ts` → FAIL.

- [ ] **Step 2: El saldo.** En `saldoTexto` (`saldo.ts`): `case 'terminado': return { big: 0, title: 'clases te quedan', sub: 'Se terminó' };` y `default: return { big: 0, title: 'Aún sin paquete', sub: 'Elige el tuyo' };`. (Tu cuenta usa la misma; la tarea 15b del 2f la rehace.)

- [ ] **Step 3: «Tu camino».** En `rail.ts`:

```ts
/** Abajo de las metas (`camino2c` de mas-2c.js; lectura 31). */
export function caminoTexto(tomadas: number, metas: number[]): string {
  const { siguiente, faltan } = metasDe(tomadas, metas);
  const ultima = metas.at(-1)!;
  if (siguiente === null) return tomadas === ultima ? `¡Llegaste a ${ultima} clases! ¡Qué constancia!` : `Más de ${ultima} clases. ¡Qué constancia!`;
  if (metas.includes(tomadas)) return `¡Llegaste a ${tomadas} ${tomadas === 1 ? 'clase' : 'clases'}! Tu siguiente meta: ${siguiente}.`;
  if (tomadas === 0) return `${faltan === 1 ? 'Te falta 1' : `Te faltan ${faltan}`} para llegar a tu primera meta.`;
  return `${faltan === 1 ? 'Te falta 1' : `Te faltan ${faltan}`} para llegar a ${siguiente}.`;
}
```

  Con `metas[0]` mayor a 1 y 0 tomadas, «Te faltan 5 para llegar a tu primera meta.». Leer antes `metasDe` (`src/lib/alumna/camino.ts`) para confirmar que `faltan` y `siguiente` dicen eso.

  En `rail-inicio.tsx`:
  - A la derecha: `{rail.tomadas > rail.metas.at(-1)! ? `Más de ${rail.metas.at(-1)}` : rail.tomadas} {rail.tomadas === 1 ? 'clase' : 'clases'}`.
  - La línea entre metas logradas en carbón: `<i … className={cn('h-px flex-1', rail.tomadas >= m ? 'bg-ink' : 'bg-ink/20')} />`.
  - La recién lograda con su aro tierra: `rail.tomadas === m && 'shadow-[0_0_0_2px_var(--background),0_0_0_3px_var(--em)]'`.
  - El texto en carbón y en negrita si acaba de lograr una meta: `<p className={cn('text-sm text-(--a-txt2)', rail.metas.includes(rail.tomadas) && 'font-medium text-ink')}>`.

- [ ] **Step 4: «Tu paquete venció».** En `sin-clases.ts`, `LastPackage` gana `expiresOn: string` (en `lastPackage`, `expiresOn: p.expiresOn`) y:

```ts
/** Computadora: si su paquete venció con clases sin usar, sin palomitas ni cuenta (`fin2c`, «suave»); null si no. */
export function vencioTexto(last: LastPackage | null): string | null {
  if (!last || !last.expired) return null;
  if (last.classes !== null && last.used >= last.classes) return null;
  const [, m, d] = last.expiresOn.split('-').map(Number);
  return `Venció el ${d} de ${MESES[m - 1]}. Elige el siguiente y aparta tu lugar.`;
}
```

  (importar `MESES` de `./fechas`). En `SinClasesAviso`: nueva prop `vencio: string | null`. Con `vencio`, en computadora no salen las palomitas (`palomitas` se pasa como `null` desde la página) y el aro sigue solo en celular (`className="lg:hidden"`). El título de computadora pasa a `{vencio ? 'Tu paquete venció.' : '¿Lista para otra ronda?'}`. La descripción:

```tsx
          {desktop === false ? <AModalDescription className="text-(--a-txt2)">{lead}</AModalDescription> : vencio ? <AModalDescription className="text-(--a-txt2)">{vencio}</AModalDescription> : null}
```

  En la página de la clase: `const vencio = vencioTexto(last);` y `<SinClasesAviso lead={noClassesLead(last)} palomitas={vencio ? null : palomitas(last)} vencio={vencio} dia={clase.date} />`. Con `palomitas` en null, el `Aro` va con `lg:hidden` solo si hay `vencio`. Revisar la clase del `Aro` para que en computadora no salga nada arriba del título.

Run: `P test tests/alumna-saldo.test.ts tests/alumna-reservar.test.ts`, `P exec tsc --noEmit` y `P lint` → PASS. Avisar al usuario (puerto 3100) y correr `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora sin-clases armazon horario` → PASS (si alguna esperaba «Tu paquete se terminó» o «Aún sin paquete» en el menú, cambiarla a los textos nuevos).

- [ ] **Step 5: Commit.**

```bash
git add src/lib/alumna/saldo.ts src/lib/alumna/rail.ts "src/app/alumna/(app)/rail-inicio.tsx" src/lib/alumna/sin-clases.ts src/components/alumna/reservar/sin-clases.tsx "src/app/alumna/(app)/clase/[id]/page.tsx" tests
git commit -m "Alumnas: el saldo del menú dice «Elige el tuyo» y «Se terminó», «Tu camino» festeja la meta, y «Tu paquete venció» sin palomitas"
```

---

### Task 27: Fidelidad, accesibilidad, revisión y unir

- [ ] **Step 1: Todo en verde.** Avisar al usuario (puerto 3100).

Run: `P lint`, `P exec tsc --noEmit`, `P test`, `P test:pg`, `P build` y `P test:e2e`
Expected: todo pasa.

- [ ] **Step 2: Comparar con el prototipo (Fable, medium, en agente aparte).** Pantalla por pantalla, a 390 y a 1440 px, la app contra las 16 del artifact Qfe894A7… v3 (`2c-pantallas.html`), con sus controles en cada caso. Las capturas de la app, con `tests/e2e/capturas-2c.alumna.ts` (agregarle Paquetes, «Ver movimientos», el botón apagado, la clase que ya no se puede reservar, la semana que sigue y el menú de coach abierto). **Enseñarle al usuario las diferencias antes de corregirlas.**

- [ ] **Step 3: Revisión de la rama (Opus, high, en agente aparte)** contra la spec 2A (sección 5, «Horario y reservar» y «Paquetes») y estas tareas. Corregir lo que encuentre, con su commit.

- [ ] **Step 4: Unir.** Con el OK del usuario, como en la tarea 15: `git switch reservas-2`, `git merge --no-ff reservas-2c -m "Reservas 2c: las pantallas cerradas (lugar tomado, Paquetes, Ver movimientos, el botón apagado, la clase que ya no se puede reservar y las correcciones del horario)"`, `git switch reservas-2c`. Si el servidor del 2e-espera ya está unido, resolver el choque de `horario.ts` como dice «Antes de la tarea 16». Después, `P test` otra vez en `reservas-2`.

- [ ] **Step 5: Avisar.** Marcar el avance en `..\..\RUTA-EJECUCION-2.md` (tabla de ramas y «Avance»): el 2c está completo. Decirle al usuario:
  - qué quedó y que nada se subió;
  - que «Quitar la pausa» lleva a `/paquetes?quitar=pausa` y espera al 2d;
  - que el 2e-espera ya puede cambiar la clase llena por la lista de espera (lectura 28);
  - las diferencias con el dibujo que se dejaron a propósito.

---

## Pendientes que deja este paquete

**Aprobado por el usuario el 2026-12-02** (lo que se resolvió al ejecutar y esperaba su OK):

- Las frases «Tu paquete empieza después de esta clase.» (paquete que empieza en el futuro) y «Llega puntual. Cancela sin costo hasta que empiece.» (reglas en cero). Siguen sin dibujo (`PENDIENTES-FABLE.md`, sección 5).
- Con el código fijo de pruebas también sube el límite de Better Auth para pedir código y entrar (`otpPerMinute`, de 20 a 200 por minuto); en producción no puede activarse.
- «Primera reserva» cuenta todas sus reservas, en cualquier estado: si la primera la hizo recepción o vino de Acuity, no le salen «¿Te recordamos tu clase?» ni «Pon LÜMA en tu inicio».
- «N de M clases tomadas» del aviso de sin clases es clases menos saldo (incluye las reservas que aún no pasan).
- Las dos Valerias del equipo no dan clase las dos: el nombre corto no las confunde.

Para los paquetes que siguen:

- ~~**2e-avisos, tarea 15 (al unirse el 2c, 2026-12-02):** `pedirPermisoDeAvisos` (`src/components/alumna/reservar/permiso-avisos.ts`) todavía solo pide el permiso del navegador; el Step 1 de esa tarea (guardar el aparato con `saveAfterPermission`) ya se puede hacer. `puedePreguntarAvisos` se queda igual.~~ **Hecho el 2026-12-02** en `reservas-2e-avisos` (`f044df1`, `b9afa7f`): con el permiso dado, `pedirPermisoDeAvisos` guarda el aparato sin que el botón espere.

- **2d:** «cambiar de clase» usa `HorarioConCuenta` con su aviso «Elige tu nueva clase» en `overlay` y, para la clase nueva, `loadClase`; «cambiar de lugar» usa `Salon`. Las tarjetas de Mis clases salen de `paquetes` (plan del 2d), no de `loadSaldo`; `loadSaldo` y `saldoTexto` son del menú y del pase de Tu cuenta. `/mis-clases` es a donde llevan «Ver mis clases», «Ver mi reserva», el pase de Tu cuenta y «2 clases más esta semana».
- **2e:** tocar una clase llena (hoy no se toca) lleva a «Esta clase está llena» con la lista de espera; `loadClase` hoy dice «Esta clase está llena.» en `closed`: cambiarlo ahí. «Sí, avísame» llama a `pedirPermisoDeAvisos()` (`src/components/alumna/reservar/permiso-avisos.ts`), que ya guarda el aparato cuando el permiso se da (tarea 15 del 2e-avisos, 2026-12-02). Los correos de «Reserva hecha» (la ventana ya dice «Te mandamos la confirmación a tu correo»). Una oferta para ella en esa clase (la que aparta su reformer) aún no sale en Elegir lugar.
- **2d, Quitar la pausa** (decidido por el usuario el 2026-12-02; regla 8 de la spec): la hoja «¿Quitamos la pausa?» y una acción de la alumna, sin revisión del equipo. Las dos entradas del 2c llevan a `/paquetes?quitar=pausa` (el pie del boleto en pausa, `tu-paquete.ts`, y el botón apagado, `creditFor` en `clase.ts`). El 2d hace que esa dirección abra su hoja sobre Paquetes y, al quitarla, que el boleto se vuelva a leer. Textos en la spec, sección 5, «Mis clases, Tu camino y congelar». Lo que cambia en el servidor: si la pausa ya empezó, `to` pasa a ayer; si no, se quita entera; `expiresOn` se recorre de regreso los días que no usó (y esos días vuelven a sus 15, porque `pausedDays` suma de `from` a `to`). «Congelar» lleva a `/congelar` y «Ver mi solicitud» a `/mis-clases`.
- **2e-espera:**
  - La razón `llena` de `loadClase` (`razon`, tarea 22) la cambia la tarea 10 del 2e-espera por «Esta clase está llena» con la lista de espera; `closed` sigue diciendo «Esta clase está llena.».
  - La prueba «Clase llena» de `tests/e2e/reservar.alumna.ts` ya no espera «Esta clase está llena.»: ahora el salón se queda lleno, con «Alguien tomó el último lugar y la clase se llenó.» (tarea 16). Hay que corregir en el plan del 2e-espera la línea 1833 y la 1831 («"Ya pasó" y "Ya cerró" siguen sin tocarse»: ahora es «Reservas cerradas»).
- **2f:** «Escríbenos» del horario vacío (tarea 23) lleva a `/cuenta/escribenos`.
  - `Credit` ganó `frase` y `accion`; `text` y `paquetes` no cambiaron.
- **Panel (2B):** el interruptor «Se puede reservar» de cada clase (spec, sección 8). Cuando exista su columna, `classState` (`horario.ts`) la lee: con el interruptor apagado, la clase sale con «Reservas cerradas», y `loadClase` le da la razón `cerro`.
- **2f:** `/cuenta/instalar` usa `InstallSteps` y `useInstallDevice` (`src/components/alumna/reservar/pon-luma.tsx`) y agrega su renglón a `MENU`; lo de computadora (QR) está por dibujar. Las transiciones de vista entre el horario, Elegir lugar y Reserva hecha. El repaso de fidelidad de todas las pantallas.
- **3:** el lugar apartado mientras paga (regla 14 de la spec) se cuenta en `takenReformers` (`src/lib/booking/core.ts`) y en ningún otro lado: así el horario, Elegir lugar y reservar lo ven igual. En el horario sin cuenta, los precios se tocan y llevan a elegir plan (`PlanCards`); «Comprar paquete» y «Regalar clases» en la columna derecha (`rail-inicio.tsx`); «Tu último paquete» con «Comprar otro igual» en el aviso de sin clases (`sin-clases.tsx`); comprar en Paquetes; «Pagos y recibos» en el menú. Cada lugar tiene su comentario.
- **4:** «Invita a una amiga» en Reserva hecha (`hecha.tsx`, dos lugares con comentario); «Mi lugar de siempre» reemplaza al sugerido (`suggestReformer` en `loadClase`).

Para Fable (`..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`):

- ~~Lugar tomado (tarea 16) y la pestaña Paquetes (tarea 17).~~ **Dibujadas y cerradas el 2026-12-02** (Qfe894A7… v3), con «Ver movimientos», el botón apagado, la clase que ya no se puede reservar y lo que el horario resolvió sin dibujo (tareas 16 a 26).
- Para el 2d: lo conmemorativo de Tu camino (animación, o bronce, plata y oro, fuera de la paleta; `ELECCIONES-2C.md`, sección 7).
- Lo que la tarea 15 agrega en la sección 4 de ese archivo (estados y hojas armados con las piezas de la línea).
- En la primera pasada de pantallas compartidas: la columna derecha (tarea 10, step 8), el pase de Tu cuenta (tarea 10, step 9), Elegir lugar en la columna (tarea 12) y Reserva hecha con el lugar de lo del 4 (tarea 13).

Para el usuario o para la entrega:

- Las correcciones a la spec 2A de arriba («Correcciones para la spec 2A»), con su OK.
- Las dudas nuevas para las dueñas (sección 11 de la spec): el nombre corto de cada coach y el reparto real por turno; y, del 2026-12-02, a qué hora cierran las reservas, el paquete que vence antes de la clase, los días de pausa que no usó, congelar un Ilimitado y el interruptor «Se puede reservar».
- Probar en un iPhone real: «¿Te recordamos tu clase?» solo sale con la app instalada (en Safari sin instalar no hay avisos), y los pasos de «Pon LÜMA en tu inicio» con iOS 26.
- Las coaches sin foto en su ficha salen con su inicial: conviene que todas tengan foto antes de la entrega.
