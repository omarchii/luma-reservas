# Contraseña de la alumna · plan de implementación

> **Para quien ejecuta (agentes):** SUB-SKILL OBLIGATORIA: `superpowers:subagent-driven-development` (recomendada) o `superpowers:executing-plans`, tarea por tarea. Los pasos llevan casillas (`- [ ]`).
>
> **Mandan sobre este plan** (CLAUDE.md): «Nada que se vea se programa sin dibujo aprobado» (2026-12-11), «Pruebas y uniones en `reservas`» (2026-12-09), «Cada agente, con el modelo de su turno» (2026-12-12) y «Cuidar el contexto». Si el plan y el dibujo no dicen lo mismo, **se detiene esa parte y se pregunta**; no se elige por cuenta propia.

**Goal:** que la alumna entre con correo y contraseña, cree su cuenta con contraseña y la cree o la cambie tras entrar con código o desde Tu cuenta, sin quitar el código ni Google.

**Architecture:** Better Auth abre solo `/sign-in/email`, con un limitador de fallos propio en sus `hooks`. Todo lo que pone o cambia una contraseña pasa por una sola función de servidor (`guardarContrasena`) que exige un **pase** de 15 minutos atado a la sesión; el pase solo lo da un código correcto (al entrar con código, o el de Tu cuenta). Las pantallas reusan las piezas de la alumna (`ASheet`, `AField`, `AButton`, el paso del código de Mis datos) más un campo de contraseña con ojo y una hoja de dos campos que comparten Entrar y Tu cuenta.

**Tech Stack:** Next.js 16 (App Router, acciones de servidor), TypeScript, Drizzle (Postgres; PGlite en `vitest`), Better Auth 1.7.25 (`emailAndPassword`, `emailOTP`), Tailwind 4, Base UI, Lucide, Playwright, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-alumna-contrasena-design.md`, aprobada y cerrada en `d9dcd962` y `b56802ee` (con «Decidido (2026-12-15, el usuario)» al final y los ajustes del usuario al aprobar «Faltaban»), más los últimos estados del dibujo (`1797334543-26db`), en el commit que trae también estos cambios del plan. Los números «Decidido N» de este plan son los de esa sección.

**Modelo y esfuerzo:** uno por tarea, en «Tareas y tandas». Todo agente se lanza con `model` y esfuerzo explícitos y la sesión lo anota en su estado (`C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\acceso-contrasena-estado.md`, que crea la T0). La sesión que ejecuta: Opus, high.

**Escrito el** 2026-12-15 con Opus, xhigh (lleva una migración). Solo el plan: no se ejecutó nada.

---

## Fuentes (leer solo lo que la tarea pide, con `grep -n` y rangos)

`D` = `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\alumna-acceso-2026-12-15`.

| Qué | Dónde |
|---|---|
| Lo aprobado (manda) | `D\ELECCIONES-ACCESO.md` |
| Página 1 · Entrar, **vigente: `1797334543-26db`** (dibujo completo; `ELECCIONES-ACCESO.md`, «Últimos estados · APROBADOS») | `D\LEEME-PAGINA-1.md`: «Ajustes de la aprobación» (manda: palomita, teclado, pastilla fija) y «Vuelta 3» (con «Para Fable B» y «Valores para programar»). De la vuelta 2 solo lo que la 3 remite. Más **«Faltaban», aprobado en `1797332573-aaba`** (`ELECCIONES-ACCESO.md`, «"Faltaban" · APROBADO»; LEEME, sección «Faltaban»): `j-lim-*` (T9), `j-sgo-*` (T8 y T9), `j-pas-*` y `j-cod-*` (T11); y los últimos estados de la `1797334543-26db`: `j-lcod-*` (T8, puntos «En Entrar · Tocó … y el código no salió») y `j-ven-*` (T12, «7 en Entrar»), con «Dos avisos para programar» (a: la pausa; b: el campo). Donde el LEEME diga «SIN APROBAR» o «se programa con `ACCOUNT_PAUSED`», manda `ELECCIONES-ACCESO.md` (texto corto de la pausa). |
| Página 2 · Tu cuenta, aprobada en `1797328445-6973` | `D\pagina-2\LEEME-PAGINA-2.md`, «Vuelta 2» (renglón, mosaico, código, hoja, correos) |
| CSS del dibujo (los valores salen de aquí, no de la descripción) | `D\pagina-1\fuente\mas-3e-j.css` (64 renglones), `D\pagina-2\fuente\mas-3e-k.css` (79); el teclado y el aviso de la 4c: `D\pagina-2\fuente\mas-3e-i.css` (`gi-kb`, `--ge-kb`, `--ge-raya`) y `mas-3e-e.css` (`ge-pal`) |
| Textos y orden de cada estado | `D\pagina-1\fuente\mas-3e-j.js` (`T_*`, `COD_T`, `PINTA.gjent`, `PINTA.gjcta`, `PINTA.gjcre`, piezas `passJ`, `dosJ`, `filaJ`, `cabJ`) y `D\pagina-2\fuente\k-2-pantallas.js` (`PINTA.gkcta`, `PINTA.gkcon`, `PINTA.gkmail`) |
| Fotos del dibujo | `D\pagina-1\shots\a\j-ent-<ancho>-<estado>.png`, `j-cta-<ancho>-<estado>.png`, `j-cre-<ancho>-<sin\|olvido>-<estado>.png`, `j-lim-<ancho>-<con\|sin>.png` (con o sin teclado), `j-sgo-…`, `j-pas-…`, `j-cod-…`, `j-lcod-…`, `j-ven-…`; `D\pagina-2\shots\p2\k-cta-<ancho>[-contra=con].png`, `k-con-<ancho>-[cual=cambiar-]pasa=<estado>.png` (las que dicen `pagina` son de «Cómo entras», que **no va**). Anchos: 360, 390, 768, 1024, 1280, 1440 |
| Correos dibujados | `D\pagina-2\correos\cod.html` y `pw.html` (los arma `D\pagina-2\correos-p2.cjs` con la plantilla de la app) |
| Reglas | `C:\Users\OMARCHI\Documents\Developer\luma\CLAUDE.md` (las secciones de arriba) y `C:\Users\OMARCHI\Documents\Developer\luma\RUTA-EJECUCION-2.md` («Pruebas y uniones: las reglas», «Al ejecutar») |

## Qué entra y qué no

**Entra:** entrar con correo y contraseña; Crea tu cuenta en dos pasos; «Crea tu contraseña» / «Tu contraseña nueva» tras el código; Tu cuenta › Contraseña (renglón, tarjeta del mosaico, código y hoja); los tres correos; límites; revisión de contraseñas filtradas; cierre de las otras sesiones al cambiarla; la migración `0027`; pruebas y fotos de la Red.

**No entra:** passkeys; enlace por correo para restablecer; «Contraseña de hoy»; quitar la contraseña; nada en el panel; el aviso a las alumnas de Acuity; el «Enviarme un código» de **Mis datos › Cambiar correo** (es otro botón y no cambia).

## Dónde se ejecuta y qué espera

| | |
|---|---|
| Worktree (`W`) | `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acceso` |
| Rama | `reservas-acceso`, salida de `reservas-2` `6a6e4048`; spec en `a72029f1` y `d9dcd962` |
| Puerto e2e | **3164** (`--puerto 3164` en `pnpm fotos`; `$env:E2E_PORT='3164'` en `test:e2e`). Usados por otras sesiones o en sus notas: 3100 a 3163 salvo este, 3170 y 3196; 3151 a 3153 son de la crítica (`reservas-critica-*`) |
| Candado del navegador | `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acceso-navegador.lock` (lo toma `pnpm fotos`; `test:e2e` y `test:pg` miran que no exista antes de correr) |
| Postgres real | `P test:pg <archivo>` (embebido, puerto libre). **En fila con el navegador de este worktree** |
| Producción | va en la migración `0026`: al desplegar corre solo la `0027` |
| Se une | por lote (tabla «Cuándo se une cada cosa» de `HOJA-DE-RUTA.md`). Esta rama cierra con «**Lista, espera el lote**»; unir, subir `reservas-2` y todo lo de `main` piden el OK del usuario |

**Qué corre aquí y qué en GitHub:** aquí `tsc`, `lint`, `vitest` y `test:pg` de lo tocado, `pnpm fotos` para comparar, y `test:e2e` solo de los archivos tocados. En GitHub, al cerrar (T18): la CI completa (batería, Postgres, navegador) y la Red.

## Reglas para todas las tareas

- `P` = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acceso`. El Node global (22.12) no se cambia. Ejemplos: `P exec tsc --noEmit -p .`, `P lint`, `P test tests/alumna-contrasena.test.ts`, `P test:pg tests/pg/contrasena.pg.test.ts`, `P fotos zz-fotos-acceso-t8.alumna.ts --puerto 3164`.
- **Sin `cd`**: rutas absolutas y `git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acceso`.
- **Commits:** uno por tarea (o por paso, si el paso lo dice), en español, **sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`**. Antes de cada commit: `git -C <W> log --format=%B reservas-2..HEAD | grep -ci claude` da 0. Varios agentes comparten el worktree: cada uno hace `git add` **solo de sus archivos**; si `.git/index.lock` está tomado, espera unos segundos y reintenta.
- **No se sube** hasta la T18, y no se une nada sin el OK del usuario. Nada a `main`.
- **Next 16:** antes de escribir código de Next (acciones, páginas, `headers()`), leer la guía que toque en `node_modules/next/dist/docs/` (lo pide `AGENTS.md` del repo).
- **`tsc` y `lint` en verde antes de cualquier navegador** (`pnpm fotos`, `test:e2e`). Corridas pesadas: 6 GB libres al lanzar; con menos, se espera sin insistir y se sigue con otra cosa. Todas las capturas de una tanda en **una** invocación de `pnpm fotos`.
- **Textos:** tal cual los LEEME y `mas-3e-j.js` / `k-2-pantallas.js`. Ningún texto se inventa; si falta uno, se pregunta.
- **Valores visuales:** del CSS del dibujo (tabla de Fuentes) y de las piezas ya aprobadas de la app; nunca de la descripción del plan.
- **Una prueba que a veces falla es una falla** (RUTA, regla 5): se busca la causa; no se repite la corrida hasta que pase.
- Leer por pedazos: los LEEME, este plan y los archivos de más de 400 renglones no se leen enteros.
- Los archivos `tests/e2e/zz-*.alumna.ts` de las comprobaciones visuales son provisionales: **no se suben** (se borran antes del commit de la tarea).

## T0 · Antes de empezar (la sesión que ejecuta, Opus high)

- [ ] **1.** `git -C <W> status --short` limpio y `git -C <W> log --oneline -3` muestra `d9dcd962` (spec cerrada) y el commit de este plan.
- [ ] **2.** Instalar: `P install --frozen-lockfile` (el worktree no trae `node_modules`). Esperado: termina sin cambiar `pnpm-lock.yaml`.
- [ ] **3.** Línea base: `P exec tsc --noEmit -p .` y `P lint` en verde; `P test tests/alumna-auth.test.ts tests/alumna-entry.test.ts tests/alumna-menu.test.ts tests/env-check.test.ts tests/email-codigo.test.ts` en verde. Si algo ya falla, se anota en el estado y se avisa antes de tocar nada.
- [ ] **4.** Mirar que el dibujo siga como lo dice este plan: `grep -n "APROBAD" D\ELECCIONES-ACCESO.md` debe traer «Últimos estados · APROBADOS» con la página 1 en `1797334543-26db` y la página 2 en `1797328445-6973`. Si hay un renglón más nuevo, se lee y, si cambia algo de este plan, se detiene esa parte y se pregunta.
- [ ] **5.** Crear el estado `C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\acceso-contrasena-estado.md` con: rama, worktree, puerto 3164, qué tanda corre, cada agente lanzado con su modelo y esfuerzo, y lo que va en fila y por qué. Se actualiza al cerrar cada tarea.
- [ ] **6.** Puerto: `netstat -ano | grep ":3164 "` no da nada. Si está tomado, se elige otro libre fuera de la lista de arriba y se anota en el estado.

## Nombres compartidos (los usan varias tareas; no se renombran)

| Nombre | Dónde | Qué |
|---|---|---|
| `passwordOfferedAt` / `password_offered_at` | `src/db/schema/booking.ts` (`student`) | Cuándo se le ofreció «Crea tu contraseña» (T1) |
| `createFailLimiter`, `FailLimiter`, `createContrasenaLimites`, `ContrasenaLimites` | `src/lib/alumna/contrasena-limites.ts` | Límites en memoria (T2) |
| `PASE_MINUTOS`, `paseId`, `crearPase`, `hayPase`, `gastarPase`, `descartarPase`, `tieneContrasena`, `tieneContrasenaPorCorreo`, `contrasenaQueSigue` | `src/lib/alumna/contrasena-base.ts` | Lo que lee y escribe la base sin Better Auth (T2) |
| `ALUMNA_AUTH_ERRORS.tooManyTries` = `'DEMASIADOS_INTENTOS'`, `limitesDeLaAlumna()` | `src/lib/alumna-auth.ts` | (T2) |
| `RevisarFiltrada`, `createRevisarFiltrada`, `revisarDePrueba`, `revisarFiltradaDeLaApp`, `FILTRADAS_DE_PRUEBA` | `src/lib/alumna/contrasena-filtrada.ts` | (T3) |
| `SIN_CONTRASENA`, `SIN_CORREO_PARA_CODIGO`, `NO_COINCIDEN`, `VARIOS_INTENTOS`, `LIMITE_CREAR`, `PASO_TIEMPO_CREAR`, `PASO_TIEMPO_CAMBIAR`, `MUY_CORTA`, `FILTRADA`, `NO_SON_IGUALES`, `NO_SE_GUARDO`, `YA_TIENE_CUENTA`, `SE_CIERRAN_OTRAS`, `LISTO_CREADA`, `LISTO_CAMBIADA`, `EJEMPLO_CONTRASENA`, `ENVIANDO_CODIGO`, `VER_CONTRASENA`, `OCULTAR_CONTRASENA`, `PASE`, `AVISO_CONTRASENA` | `src/lib/alumna/contrasena-textos.ts` | Textos (T3) |
| `passwordCodeEmail`, `passwordCreatedEmail`, `passwordChangedEmail` | `src/lib/email/templates.ts` | Correos (T4) |
| `ContrasenaDeps`, `EstadoCorreoNuevo`, `revisarCorreoNuevo`, `revisarContrasenaNueva`, `guardarContrasena`, `pedirCodigoContrasena`, `confirmarCodigoContrasena`, `cuandoDeAhora` | `src/lib/alumna/contrasena.ts` | Lógica (T5) |
| `revisarCorreoNuevoAction`, `revisarContrasenaNuevaAction`, `guardarContrasenaAction`, `pedirCodigoContrasenaAction`, `confirmarCodigoContrasenaAction` | `src/app/alumna/_acciones/contrasena.ts` | Acciones (T5) |
| `EntryState.contrasena: 'crear' \| 'cambiar' \| null` | `src/app/alumna/_acciones/entrada.ts` | (T5) |
| `pxDelTeclado` | `src/lib/teclado.ts` (sale de `src/lib/panel/teclado.ts`) | (T7) |
| `useTeclado`, `ASheet` con `teclado` | `src/components/alumna/use-teclado.ts`, `sheet.tsx` | (T7) |
| `CampoContrasena`, `HojaContrasena` (con `vencido`, T12) | `src/components/alumna/campo-contrasena.tsx`, `hoja-contrasena.tsx` | (T7) |
| `ACCOUNT_PAUSED` = «Tu cuenta está en pausa. Escríbenos y lo vemos.» | `src/lib/alumna/auth-messages.ts` | El texto corto de la pausa, en toda la app (T3) |
| `PasoCodigo` | `src/components/alumna/paso-codigo.tsx` (sale de `hoja-correo.tsx`) | (T11) |
| `AvisoAlLlegar` | `src/components/alumna/aviso-tras-textos.tsx` | (T10) |
| `conTeclado(page, px)` | `tests/e2e/alumna-helpers.ts` | (T7; `pedirCodigo` lo cambia la T8) |

## Decidido en el plan sin preguntar

Lo que la spec deja al plan y no se ve, o se ve con piezas y estados ya aprobados. Fable lo revisa al comparar (T15); lo que se vea distinto se le enseña al usuario.

1. **Módulos:** el pase y las lecturas de la base en `contrasena-base.ts`, que no importa Better Auth (así `alumna-auth.ts` lo usa sin ciclo); los límites en `contrasena-limites.ts`; la lógica en `contrasena.ts`; las acciones en `_acciones/contrasena.ts`. La spec decía «`contrasena.ts`» para todo.
2. **Un solo juego de límites en memoria** (`limitesDeLaAlumna()` en `alumna-auth.ts`): Better Auth (fallos al entrar, códigos) y las acciones ven los mismos contadores. En pruebas, cada `createAlumnaAuth(db)` trae los suyos.
3. **Qué hoja sale tras entrar lo decide el servidor por el pase**, en `entryStateAction` (`contrasenaQueSigue`): con pase vivo y sin alta pendiente, `'cambiar'` si tiene contraseña; `'crear'` si no y nunca se le ofreció (marca `password_offered_at` en ese momento, con `where password_offered_at is null`: dos pestañas, una sola hoja); si no, nada. Con alta pendiente o sin nada que ofrecer, **el pase se descarta**. Así Google y la contraseña nunca abren la hoja, y no queda un pase vivo sin uso.
4. **«Ya tenía contraseña» con un paso de la primera vez pendiente** (raro): igual que la cuenta nueva (Decidido 3): el alta primero, sin hoja; la cambia en Tu cuenta.
5. **`revisarContrasenaNueva` (paso 2) con su límite agotado o con el servidor caído:** se sigue a mandar el código; `guardarContrasena` revisa otra vez. Así no aparece un estado sin dibujo. Si ahí sale «muy conocida», es la hoja de Decidido 5 con el error bajo el primer campo (estado dibujado `j-cre-*-sin-filtrada`).
6. **Error de campo de `guardarContrasena` en el paso 2** (corta o muy conocida): no se reintenta; se abre la hoja de Decidido 5 con ese error en su campo. El reintento único es para sin internet y el servidor.
7. **Tras guardar en la hoja de Decidido 5** (antes del alta): sigue al alta sin aviso «Listo» (el dibujo del paso 2 no lo trae; el alta sigue en la misma hoja).
8. **El código no sale.** Desde **la liga de Entrar**: `j-lcod-*`, aprobado (pegado a la liga, entre ella y el renglón de «Entrar»; textos `DEMASIADOS_CODIGOS`, `ALUMNA_NETWORK_ERROR`, `SERVER_ERROR`; la pausa, como la nota de siempre arriba del correo; al tocar la liga se baja el teclado). Desde **el paso 2** de Crea tu cuenta: bajo «Crear mi cuenta», donde el dibujo pone el «sin internet» (`j-cta-*-sinred2`), con el texto de `authMessage`, también la pausa (rara: el paso 1 ya la revisó; el paso 2 no tiene lugar dibujado para la nota con WhatsApp, así que va como los demás errores, bajo el botón). Fable lo mira en C2.
9. **En Entrar, si faltan las dos cosas**, primero el correo (de arriba abajo): sin correo o incompleto → `CORREO_INCOMPLETO` bajo el correo; con correo y sin contraseña → `SIN_CONTRASENA`.
10. **La nota de «Van varios intentos…»** (`DEMASIADOS_INTENTOS` o 429): apaga «Entrar» y Google hasta que cambie el correo escrito; la liga sigue viva.
11. **El campo de contraseña es una sola pieza** para las dos páginas (aprobado, «Dos avisos para programar», b): letra de 16 px, texto a la vista sin espaciado, puntos con `.12em`, ejemplo sin espaciado. No las `.14em` y `.02em` de la página 2.
12. **El aviso «Listo» tras la hoja de Entrar** viaja en `sessionStorage` (`dejarAviso`, llave `AVISO_CONTRASENA` = `'luma:aviso-contrasena'`) y lo pinta el armazón con el mismo componente que el de los textos, **sin `centrado`** (es el `ge-pal`, no el `p14-c`). En Tu cuenta no hay navegación: lo pinta la página con `AvisoListo`.
13. **`pxDelTeclado`** pasa de `src/lib/panel/teclado.ts` a `src/lib/teclado.ts` (lo usan las dos apps); los tres imports cambian y el panel no cambia en nada que se vea.
14. **El teclado en las pruebas** se simula achicando `window.visualViewport.height` y mandando `resize` (`conTeclado`).
15. **Cuentas sembradas:** todas llevan `password_offered_at` (si no, «Crea tu contraseña» taparía las pruebas de siempre que entran con código); las de este paquete se siembran después, aparte.
16. **Lista corta de contraseñas «conocidas» de las pruebas** (`ALUMNA_FILTRADAS_LOCAL=1`): `pilates123` (la del dibujo), `password1`, `12345678`, `qwerty123`.
17. **Pausa:** el texto corto del dibujo, «Tu cuenta está en pausa. Escríbenos y lo vemos.» con «Escribir por WhatsApp», **reemplaza `ACCOUNT_PAUSED` en toda la app** (decisión del usuario, 2026-12-15; T3). **Aviso de unión:** `reservas-critica-texto` (crítica del panel) cambia ese mismo texto a «…lo vemos contigo.»; al unir, gana el corto y se avisa a esa sesión (T18).
18. **El pase vencido en Entrar** (hoja «Ya entraste»): `j-ven-*`, aprobado en `1797334543-26db`. Lo programa la T12, justo después de la T10.
19. **La contraseña del paso 2** vive en la memoria de `EntrarFlow` (una referencia, no en el estado que se pinta) hasta que se guarda o ella cierra con la ✕; si la hoja de Decidido 5 sale, sus dos campos llegan llenos con ella (ajuste del usuario al aprobar «Faltaban»).

## Archivos

**Nuevos**
- `drizzle/0027_contrasena-ofrecida.sql` (+ `drizzle/meta/0027_snapshot.json`, `_journal.json`) — T1
- `src/lib/alumna/contrasena-limites.ts`, `src/lib/alumna/contrasena-base.ts` — T2
- `src/lib/alumna/contrasena-filtrada.ts`, `src/lib/alumna/contrasena-textos.ts` — T3
- `src/lib/alumna/contrasena.ts`, `src/app/alumna/_acciones/contrasena.ts` — T5
- `src/lib/teclado.ts`, `src/components/alumna/use-teclado.ts`, `src/components/alumna/campo-contrasena.tsx`, `src/components/alumna/hoja-contrasena.tsx` — T7
- `src/app/alumna/entrar/crear-cuenta-step.tsx` — T9
- `src/components/alumna/paso-codigo.tsx`, `src/components/alumna/cuenta/contrasena.tsx` — T11
- Pruebas: `tests/pg/migracion-0027.pg.test.ts` (T1), `tests/alumna-contrasena-limites.test.ts`, `tests/alumna-contrasena-auth.test.ts` (T2), `tests/alumna-contrasena-filtrada.test.ts` (T3), `tests/email-contrasena.test.ts` (T4), `tests/alumna-contrasena.test.ts` (T5 y T6), `tests/pg/contrasena.pg.test.ts` (T6), `tests/alumna-campo-contrasena.test.ts` (T7), `tests/e2e/contrasena.alumna.ts` y `tests/e2e/capturas-acceso.alumna.ts` (T14), `tests/pg/casos-fable-contrasena.pg.test.ts` (T16)

**Cambian**
- `src/db/schema/booking.ts` (T1)
- `src/lib/alumna-auth.ts` (T2 y T5, en fila)
- `src/lib/env-check.ts`, `tests/env-check.test.ts`, `playwright.config.ts`, `src/lib/alumna/auth-messages.ts` (`ACCOUNT_PAUSED`), `tests/alumna-entry.test.ts` (T3)
- `src/lib/email/templates.ts` (T4)
- `src/app/alumna/_acciones/entrada.ts` (T5)
- `src/components/alumna/sheet.tsx`, `src/components/panel/buscar-alumna.tsx`, `src/components/panel/hoja-d33.tsx`, `tests/botones-fijos.test.ts` (T7; se borra `src/lib/panel/teclado.ts`)
- `src/app/alumna/entrar/email-step.tsx`, `src/app/alumna/entrar/entrar-flow.tsx` (T8, T9 y T10, en fila)
- `src/components/alumna/aviso-tras-textos.tsx`, `src/app/alumna/(app)/layout.tsx` (T10)
- `src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx`, `src/app/alumna/(app)/cuenta/page.tsx`, `src/lib/alumna/menu.ts`, `src/components/alumna/cuenta/mosaico.tsx`, `tests/alumna-menu.test.ts` (T11)
- `tests/alumna-auth.test.ts` (T2)
- `scripts/e2e-prepare.ts` (T13a); `tests/e2e/alumna-helpers.ts` (`conTeclado` en T7, `pedirCodigo` en T8); `tests/e2e/entrar.alumna.ts`, `tests/e2e/errores.alumna.ts`, `tests/e2e/horario.alumna.ts` (T13b)

## Tareas y tandas

| # | Tarea | Modelo, esfuerzo | Depende de | Toca |
|---|---|---|---|---|
| T0 | Antes de empezar | la sesión (Opus, high) | — | estado |
| T1 | Migración `0027` `student.password_offered_at` | **Opus, xhigh** | T0 | schema, `drizzle/` |
| T2 | Better Auth: abre `/sign-in/email`, `emailAndPassword`, `customRules`, fallos, pase, `DEMASIADOS_INTENTOS` | Opus, high | T1 | `alumna-auth.ts`, `contrasena-limites.ts`, `contrasena-base.ts` |
| T3 | Filtradas (servicio, prueba local, `env-check`), textos, el texto corto de la pausa, variable del navegador | Sonnet, medium | T0 | `contrasena-filtrada.ts`, `contrasena-textos.ts`, `auth-messages.ts`, `env-check.ts`, `playwright.config.ts` |
| T4 | Los tres correos | Sonnet, medium | T0 | `templates.ts` |
| T5 | `contrasena.ts`, acciones, `entryStateAction`, código `forget-password` | Opus, high | T2, T3, T4 | `contrasena.ts`, `_acciones/`, `alumna-auth.ts` |
| T6 | Pruebas de servidor de la spec §14 (unidad y Postgres) | Sonnet, medium | T5 | solo `tests/` |
| T7 | Piezas: campo con ojo, hoja de dos campos, hoja con teclado | Opus, high (pantalla con dibujo) | T3 | `components/alumna/`, `lib/teclado.ts`, panel (imports) |
| T8 | Entrar, con y sin Google y el código de la liga que no sale (`j-ent-*`, `j-sgo-*`, `j-lcod-*`) | Opus, high | T5, T7 | `email-step.tsx`, `entrar-flow.tsx` |
| T9 | Crea tu cuenta en dos pasos (con el límite `j-lim-*` y sin Google) y el guardado tras el código | Opus, high | T8 | `crear-cuenta-step.tsx`, `entrar-flow.tsx` |
| T10 | «Crea tu contraseña» / «Tu contraseña nueva» tras el código, y el aviso | Opus, high | T9 | `entrar-flow.tsx`, aviso, layout |
| T11 | Tu cuenta › Contraseña (con `j-pas-*` y `j-cod-*`) | Opus, high | T5, T7 | cuenta, menú, mosaico, `paso-codigo.tsx` |
| T12 | El aviso del pase vencido en Entrar (`j-ven-*`; la hoja «Ya entraste» no se cierra) | Opus, high | T10 | `entrar-flow.tsx`, `hoja-contrasena.tsx` |
| T13 | Navegador, lo de siempre: **T13a** semillas; **T13b** `entrar`/`errores`/`horario` y las cuentas que vuelven a entrar | Sonnet, medium | T13a: T1 · T13b: T8 (y T10 para su paso 5) | T13a: `e2e-prepare.ts` · T13b: `tests/e2e/` |
| T14 | Navegador, lo nuevo: flujos y fotos de la Red | Sonnet, medium | T9, T10, T11, T13 | `tests/e2e/` |
| T15 | Comparar con el dibujo (C1, C2 y C3) | **Fable, medium** (agente aparte, solo lee) | cada tanda de pantallas | — |
| T16 | Casos para romper | **Fable, xhigh** (agente aparte) | T6, T10, T11 | `tests/pg/casos-fable-contrasena.pg.test.ts` |
| T17 | Revisión contra la spec | **Opus, high** (agente aparte, solo lee) | T14 | — |
| T18 | Cierre: CI, Red, lista leída, aviso de unión de la pausa, «Lista, espera el lote» | la sesión (Opus, high) | todo | — |

**T16 en xhigh:** la tabla de CLAUDE.md sube los casos de Fable a xhigh cuando hay migración, y Decidido 1 lo dejó escrito. Si el usuario prefiere high (la migración es una columna vacía), se cambia esta línea.

### Tandas (qué va a la vez y qué en fila, y por qué)

| Tanda | A la vez | En fila, y por qué |
|---|---|---|
| 0 | T0 | — |
| 1 | **T1 sola** | Migración: primero y sola (choca en `drizzle/meta` con cualquier otra) |
| 2 | T2 ∥ T3 ∥ T4 (3 agentes de código) | Archivos distintos. El `forget-password` de `sendVerificationOTP` necesita el correo de T4: va en T5, no en T2 |
| 3 | T5 ∥ T7 ∥ T13a (3 agentes de código) | T5 toca `alumna-auth.ts` después de T2 (mismo archivo); T7 no usa las acciones (la hoja recibe `onGuardar`); T13a solo toca `e2e-prepare.ts` y deja las cuentas antes de las fotos de la tanda 4 |
| 4 | T6 ∥ T8 ∥ T11 | Archivos distintos. **Corridas en fila:** el `test:pg` de T6 y los `pnpm fotos` de T8 y T11 usan el mismo worktree (navegador y Postgres en fila; dos navegadores, en fila por el candado). Al terminar T8 y T11: **C1** (T15, Fable) |
| 5 | T9 → T10 → T12 (en fila) ∥ T13b | T9, T10 y T12 tocan `entrar-flow.tsx` (T12 también `hoja-contrasena.tsx`). T13b solo toca `tests/e2e/` (su paso 5 y su corrida, después de T10). Navegador en fila. Al terminar T12: **C2** (T15, Fable) |
| 6 | T14 ∥ T16 ∥ T17 | T16 escribe solo su archivo de casos; T17 solo lee. `test:e2e` de T14 y `test:pg` de T16, en fila |
| 7 | arreglos de T15, T16 y T17 → **C3** (T15) → T18 | T18 espera todo |

Después de cada tanda, la sesión mira qué quedó destrabado y lo lanza (hasta 3 agentes de código; los que solo leen o comparan no cuentan), y lo anota en el estado.

## Cómo se cierra cada tarea de pantalla (comprobación visual, antes de su revisión)

Vale para T7 (a través de T8, T10 y T11), T8, T9, T10, T11 y T12. Las pruebas en verde no bastan: no miden si se parece.

1. `P exec tsc --noEmit -p .` y `P lint` en verde.
2. Un archivo provisional `tests/e2e/zz-fotos-acceso-t<N>.alumna.ts` que arma **la escena del dibujo** (el correo de Sofía `sofia@prueba.mx`, el Horario de fondo, los mismos valores escritos: `Reformer2026`, `Reformer2062`, `luma1`, `pilates123`) y saca, de cada estado que la tarea toca: **390 × 844**, **1280 × 800** y, donde hay campo, **360 × 740 con el teclado** (`conTeclado(page, 291)`; a 390 × 844, `conTeclado(page, 336)`). Tableta (768) y 1024/1440 en las tareas que lo dicen. Fotos a `test-results/zz-acceso/<tarea>/<ancho>-<estado>.png`.
3. `P fotos zz-fotos-acceso-t<N>.alumna.ts --puerto 3164` (una invocación por tanda).
4. Comparar cada foto con la del dibujo del mismo estado y ancho (Fuentes) y **medir** con `boundingBox()` en el mismo archivo los valores que la tarea lista (alto de la hoja, anchos del renglón, aire); los valores salen del CSS de la fuente. Toda diferencia se corrige o se anota para enseñarla; ninguna se queda como «ya estaba así».
5. Se borra el `zz-*` antes del commit; las mediciones que valga la pena guardar pasan a `contrasena.alumna.ts` (T14).

---

## T1 · Migración `0027`: `student.password_offered_at` (Opus, xhigh · tanda 1, sola)

**Archivos:** `src/db/schema/booking.ts`; nuevos `drizzle/0027_contrasena-ofrecida.sql`, `drizzle/meta/0027_snapshot.json`, `drizzle/meta/_journal.json` (los escribe drizzle-kit); `tests/pg/migracion-0027.pg.test.ts`.

Decidido 1: una columna vacía, sin tocar datos. Producción va en la `0026`; al desplegar corre solo esta.

- [ ] **Paso 1: la prueba que falla.** Crear `tests/pg/migracion-0027.pg.test.ts`:

```ts
// tests/pg/migracion-0027.pg.test.ts
import { rmSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La 0027 (contraseña de la alumna, Decidido 1) suma `student.password_offered_at`: cuándo se le ofreció «Crea tu
 * contraseña» tras entrar con código. Una columna vacía, sin tocar datos: las alumnas de antes quedan sin ofrecer.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0026: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0026 = carpetaAntesDe('contrasena-ofrecida');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0026, { recursive: true, force: true });
});

const columna = async (db: Db) =>
  (
    await db.execute<{ tipo: string; nula: string }>(
      sql`select data_type as tipo, is_nullable as nula from information_schema.columns where table_name = 'student' and column_name = 'password_offered_at'`,
    )
  ).rows;

describe('0027: student.password_offered_at', () => {
  it('con todas las migraciones, la columna existe, lleva zona horaria y admite vacío', async () => {
    expect(await columna(ctx.db)).toEqual([{ tipo: 'timestamp with time zone', nula: 'YES' }]);
  });

  it('sobre una base en la 0026 con alumnas, entra sola y las deja sin ofrecer', async () => {
    await ctx.db.execute(sql.raw('create database "hasta0026"'));
    const db = createDb(ctx.url.replace(/\/luma$/, '/hasta0026'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0026 });
    expect(await columna(db)).toEqual([]);
    await db.execute(sql`insert into student (id, name, email, email_verified) values ('a1', 'Sofía', 'sofia@prueba.mx', true)`);

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

    expect(await columna(db)).toHaveLength(1);
    const r = await db.execute<{ v: Date | null }>(sql`select password_offered_at as v from student where id = 'a1'`);
    expect(r.rows).toEqual([{ v: null }]);
  });
});
```

- [ ] **Paso 2:** `P test:pg tests/pg/migracion-0027.pg.test.ts` → FALLA (`carpetaAntesDe` no encuentra `contrasena-ofrecida`, o la columna no existe).
- [ ] **Paso 3: el esquema.** En `src/db/schema/booking.ts`, en `student`, justo después de `noClassesNoticeAt`:

```ts
    /**
     * Cuándo se le ofreció «Crea tu contraseña» al entrar con código (contraseña de la alumna, Decidido 1). Sale una sola
     * vez en todos sus aparatos; vacío si nunca.
     */
    passwordOfferedAt: ts('password_offered_at'),
```

- [ ] **Paso 4: la migración.** `P exec drizzle-kit generate --name contrasena-ofrecida`. Esperado: `drizzle/0027_contrasena-ofrecida.sql` con **un solo** renglón:

```sql
ALTER TABLE "student" ADD COLUMN "password_offered_at" timestamp with time zone;
```

  y `_journal.json` con `"idx": 27, "tag": "0027_contrasena-ofrecida"`. Si sale cualquier otra sentencia, **se detiene** y se avisa (el esquema y la base no estaban iguales).
- [ ] **Paso 5:** `P test:pg tests/pg/migracion-0027.pg.test.ts` → PASA. Además `P test tests/alumna-entry.test.ts` (PGlite migra con la carpeta) en verde y `P exec tsc --noEmit -p .`.
- [ ] **Paso 6: commit.** `git -C <W> add src/db/schema/booking.ts drizzle/0027_contrasena-ofrecida.sql drizzle/meta/0027_snapshot.json drizzle/meta/_journal.json tests/pg/migracion-0027.pg.test.ts` y `git -C <W> commit -m "Migración 0027: student.password_offered_at, para ofrecer «Crea tu contraseña» una sola vez"`.

## T2 · Better Auth: entrar con contraseña, fallos y pase (Opus, high · tanda 2)

**Archivos:** nuevos `src/lib/alumna/contrasena-limites.ts`, `src/lib/alumna/contrasena-base.ts`, `tests/alumna-contrasena-limites.test.ts`, `tests/alumna-contrasena-auth.test.ts`; cambian `src/lib/alumna-auth.ts`, `tests/alumna-auth.test.ts`.

Spec §3, §4, §7, §9 y §13. Verificado en Better Auth 1.7.25 (`node_modules/better-auth/dist`): `/sign-in/email` responde `401` con `code: 'INVALID_EMAIL_OR_PASSWORD'` por correo inexistente, cuenta sin fila `credential` o contraseña mal, y calcula un hash aunque no exista (mismo tiempo); los `hooks.after` corren también cuando la ruta lanza (`api/dispatch.mjs`: `context.returned` es el `APIError`); `ctx.context.newSession` trae `{ session, user }` al abrir sesión; el límite de Better Auth vive solo en el `onRequest` del router (las llamadas `auth.api.*` del servidor no lo pasan) y por omisión deja 3 cada 10 s en `/sign-in/*`; `disabledPaths` solo cierra la entrada por HTTP.

- [ ] **Paso 1: los límites, con su prueba.** Crear `tests/alumna-contrasena-limites.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { FALLOS_POR_CORREO, FALLOS_POR_IP, VENTANA_MS, createContrasenaLimites, createFailLimiter } from '@/lib/alumna/contrasena-limites';

describe('fallos al entrar con contraseña', () => {
  it('cinco fallos por correo y el sexto intento ya no pasa; mirar no gasta', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_CORREO; i++) {
      expect(f.blocked('Ana@Prueba.mx ', '1.1.1.1', 0)).toBe(false);
      f.fail('ana@prueba.mx', '1.1.1.1', 0);
    }
    expect(f.blocked('ana@prueba.mx', '1.1.1.2', 0)).toBe(true); // otra IP, mismo correo
    expect(f.blocked('otra@prueba.mx', '1.1.1.1', 0)).toBe(false);
  });

  it('por IP: veinte fallos con correos distintos frenan esa IP', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_IP; i++) f.fail(`a${i}@prueba.mx`, '2.2.2.2', 0);
    expect(f.blocked('nueva@prueba.mx', '2.2.2.2', 0)).toBe(true);
    expect(f.blocked('nueva@prueba.mx', '2.2.2.3', 0)).toBe(false);
  });

  it('entrar bien borra los del correo; la ventana es de 15 minutos', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_CORREO; i++) f.fail('ana@prueba.mx', '3.3.3.3', 0);
    f.clear('ANA@prueba.mx');
    expect(f.blocked('ana@prueba.mx', '3.3.3.4', 0)).toBe(false);
    for (let i = 0; i < FALLOS_POR_CORREO; i++) f.fail('eva@prueba.mx', '3.3.3.5', 0);
    expect(f.blocked('eva@prueba.mx', '3.3.3.6', VENTANA_MS - 1)).toBe(true);
    expect(f.blocked('eva@prueba.mx', '3.3.3.6', VENTANA_MS)).toBe(false);
  });

  it('con el código fijo de las pruebas, la IP aguanta 200', () => {
    const f = createFailLimiter({ perIp: 200 });
    for (let i = 0; i < 199; i++) f.fail(`b${i}@prueba.mx`, '4.4.4.4', 0);
    expect(f.blocked('nueva@prueba.mx', '4.4.4.4', 0)).toBe(false);
  });
});

describe('los demás límites de la contraseña', () => {
  it('paso 1: primero la IP (veinte) y luego el correo (cinco)', () => {
    const l = createContrasenaLimites();
    for (let i = 0; i < 5; i++) expect(l.correoNuevo('ana@prueba.mx', '5.5.5.5', 0)).toBe(true);
    expect(l.correoNuevo('ana@prueba.mx', '5.5.5.6', 0)).toBe(false);
    for (let i = 0; i < 14; i++) l.correoNuevo(`c${i}@prueba.mx`, '5.5.5.5', 0);
    expect(l.correoNuevo('z@prueba.mx', '5.5.5.5', 0)).toBe(false); // la IP ya llevó 20
  });

  it('por alumna: cinco códigos, diez confirmaciones, diez guardados; paso 2: treinta por IP', () => {
    const l = createContrasenaLimites();
    for (let i = 0; i < 5; i++) expect(l.pedirCodigo('a1', 0)).toBe(true);
    expect(l.pedirCodigo('a1', 0)).toBe(false);
    for (let i = 0; i < 10; i++) expect(l.confirmar('a1', 0)).toBe(true);
    expect(l.confirmar('a1', 0)).toBe(false);
    for (let i = 0; i < 10; i++) expect(l.guardar('a1', 0)).toBe(true);
    expect(l.guardar('a1', 0)).toBe(false);
    for (let i = 0; i < 30; i++) expect(l.contrasenaNueva('6.6.6.6', 0)).toBe(true);
    expect(l.contrasenaNueva('6.6.6.6', 0)).toBe(false);
  });
});
```

- [ ] **Paso 2:** `P test tests/alumna-contrasena-limites.test.ts` → FALLA (no existe el módulo).
- [ ] **Paso 3:** crear `src/lib/alumna/contrasena-limites.ts`:

```ts
import { createRateLimiter } from '@/lib/rate-limit';

/*
 * Los límites de la contraseña de la alumna (spec, §7). En memoria, como code-limit.ts: se reinician en cada despliegue y
 * alcanzan con una sola instancia. Ninguno es un candado fijo (uno fijo dejaría a cualquiera bloquearle la cuenta a otra).
 */

export const FALLOS_POR_CORREO = 5;
export const FALLOS_POR_IP = 20;
/** Solo con el código fijo de las pruebas (la misma condición que codesPerIp en alumna-auth.ts). */
export const POR_IP_PRUEBAS = 200;
export const VENTANA_MS = 15 * 60_000;
const MAX_LLAVES = 5000;
const DEJAR_LLAVES = 4000;

/** Fallos al entrar con contraseña. Solo cuentan los «no coinciden»; mirar no gasta y entrar bien borra los del correo. */
export type FailLimiter = {
  blocked(email: string, ip: string, now?: number): boolean;
  fail(email: string, ip: string, now?: number): void;
  clear(email: string): void;
};

type Cuenta = { n: number; reset: number };
const limpio = (email: string) => email.trim().toLowerCase();

function podar(m: Map<string, Cuenta>, now: number) {
  for (const [k, c] of m) if (c.reset <= now) m.delete(k);
  let sobran = m.size - DEJAR_LLAVES;
  for (const k of m.keys()) {
    if (sobran-- <= 0) break;
    m.delete(k);
  }
}

function vivo(m: Map<string, Cuenta>, k: string, now: number): Cuenta | undefined {
  const c = m.get(k);
  if (c && c.reset <= now) {
    m.delete(k);
    return undefined;
  }
  return c;
}

function sumar(m: Map<string, Cuenta>, k: string, now: number) {
  const c = vivo(m, k, now);
  if (c) {
    c.n += 1;
    return;
  }
  if (m.size >= MAX_LLAVES) podar(m, now);
  m.set(k, { n: 1, reset: now + VENTANA_MS });
}

export function createFailLimiter(opts: { perIp?: number } = {}): FailLimiter {
  const perIp = opts.perIp ?? FALLOS_POR_IP;
  const porCorreo = new Map<string, Cuenta>();
  const porIp = new Map<string, Cuenta>();
  return {
    blocked(email, ip, now = Date.now()) {
      // Primero la IP, como code-limit.ts. El correo es el escrito, exista o no: no se lee la base (no revela nada).
      return (vivo(porIp, ip, now)?.n ?? 0) >= perIp || (vivo(porCorreo, limpio(email), now)?.n ?? 0) >= FALLOS_POR_CORREO;
    },
    fail(email, ip, now = Date.now()) {
      sumar(porIp, ip, now);
      sumar(porCorreo, limpio(email), now);
    },
    clear(email) {
      porCorreo.delete(limpio(email));
    },
  };
}

export type ContrasenaLimites = {
  fallos: FailLimiter;
  /** Paso 1, «¿ya tiene cuenta?»: 5 por correo y 20 por IP. */
  correoNuevo(email: string, ip: string, now?: number): boolean;
  /** Paso 2, revisar la contraseña: 30 por IP. */
  contrasenaNueva(ip: string, now?: number): boolean;
  /** Tu cuenta: 5 códigos por alumna (además del createCodeLimiter de hoy). */
  pedirCodigo(alumnaId: string, now?: number): boolean;
  /** Tu cuenta: 10 confirmaciones por alumna (además de los 3 intentos por código del plugin). */
  confirmar(alumnaId: string, now?: number): boolean;
  /** guardarContrasena: 10 por alumna. */
  guardar(alumnaId: string, now?: number): boolean;
};

export function createContrasenaLimites(opts: { pruebas?: boolean } = {}): ContrasenaLimites {
  const porIp = (n: number) => (opts.pruebas ? POR_IP_PRUEBAS : n);
  const correoIp = createRateLimiter(porIp(20), VENTANA_MS);
  const correoCorreo = createRateLimiter(5, VENTANA_MS);
  const nuevaIp = createRateLimiter(porIp(30), VENTANA_MS);
  const codigo = createRateLimiter(5, VENTANA_MS);
  const confirma = createRateLimiter(10, VENTANA_MS);
  const guarda = createRateLimiter(10, VENTANA_MS);
  return {
    fallos: createFailLimiter({ perIp: porIp(FALLOS_POR_IP) }),
    // Primero la IP: si ya no puede, no gasta el cupo del correo de otra.
    correoNuevo: (email, ip, now = Date.now()) => correoIp(ip, now) && correoCorreo(limpio(email), now),
    contrasenaNueva: (ip, now = Date.now()) => nuevaIp(ip, now),
    pedirCodigo: (id, now = Date.now()) => codigo(id, now),
    confirmar: (id, now = Date.now()) => confirma(id, now),
    guardar: (id, now = Date.now()) => guarda(id, now),
  };
}
```

- [ ] **Paso 4:** `P test tests/alumna-contrasena-limites.test.ts` → PASA.
- [ ] **Paso 5: lo de la base, sin Better Auth.** Crear `src/lib/alumna/contrasena-base.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student, studentAccount, studentVerification } from '@/db/schema';

/*
 * El pase de la contraseña (spec, §2 y §3): solo un código correcto lo da (al entrar con código o el de Tu cuenta), dura
 * 15 minutos, es de UNA sesión y se gasta al usarse. Vive en student_verification (la de Better Auth) con su propio
 * identificador. Este módulo no importa Better Auth: lo usa alumna-auth.ts sin ciclo.
 */

export const PASE_MINUTOS = 15;
export const paseId = (sessionId: string) => `contrasena:${sessionId}`;

/** Deja el pase de esta sesión: quita el que hubiera y pone uno nuevo de 15 minutos. */
export async function crearPase(db: DbOrTx, sessionId: string, studentId: string, now = new Date()) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
  await db.insert(studentVerification).values({
    id: randomUUID(),
    identifier: paseId(sessionId),
    value: studentId,
    expiresAt: new Date(now.getTime() + PASE_MINUTOS * 60_000),
  });
}

/** ¿Hay un pase vivo de esta sesión y de esta alumna? No lo gasta. */
export async function hayPase(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentVerification.id })
    .from(studentVerification)
    .where(and(eq(studentVerification.identifier, paseId(sessionId)), eq(studentVerification.value, studentId), gt(studentVerification.expiresAt, sql`now()`)));
  return rows.length > 0;
}

/** Gasta el pase. Dentro de la transacción de guardarContrasena: con dos guardados a la vez, solo uno lo encuentra. */
export async function gastarPase(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .delete(studentVerification)
    .where(and(eq(studentVerification.identifier, paseId(sessionId)), eq(studentVerification.value, studentId), gt(studentVerification.expiresAt, sql`now()`)))
    .returning({ id: studentVerification.id });
  return rows.length > 0;
}

export async function descartarPase(db: DbOrTx, sessionId: string) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
}

/** ¿Tiene contraseña? (fila `credential` de Better Auth). */
export async function tieneContrasena(db: DbOrTx, studentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentAccount.id })
    .from(studentAccount)
    .where(and(eq(studentAccount.userId, studentId), eq(studentAccount.providerId, 'credential')));
  return rows.length > 0;
}

/** Lo mismo, por correo: lo usa el correo del código para decir «crear» o «cambiar». */
export async function tieneContrasenaPorCorreo(db: DbOrTx, email: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentAccount.id })
    .from(studentAccount)
    .innerJoin(student, eq(student.id, studentAccount.userId))
    .where(and(eq(student.email, email.trim().toLowerCase()), eq(studentAccount.providerId, 'credential')));
  return rows.length > 0;
}

/**
 * Tras entrar o terminar un paso: ¿qué hoja de contraseña le toca? (Decidido en el plan 3.) Solo con pase vivo, que solo
 * deja entrar con código. Con alta pendiente, ninguna (Decidido 3) y el pase se descarta. Si ya tiene, «cambiar» cada vez;
 * si no, «crear» una sola vez en todos sus aparatos (Decidido 1).
 */
export async function contrasenaQueSigue(
  db: DbOrTx,
  q: { alumnaId: string; sessionId: string; enAlta: boolean },
  now = new Date(),
): Promise<'crear' | 'cambiar' | null> {
  if (!(await hayPase(db, q.sessionId, q.alumnaId))) return null;
  if (q.enAlta) {
    await descartarPase(db, q.sessionId);
    return null;
  }
  if (await tieneContrasena(db, q.alumnaId)) return 'cambiar';
  // `is null` en la misma sentencia: con dos pestañas a la vez, solo una enseña la hoja.
  const marcada = await db
    .update(student)
    .set({ passwordOfferedAt: now })
    .where(and(eq(student.id, q.alumnaId), isNull(student.passwordOfferedAt)))
    .returning({ id: student.id });
  if (marcada.length) return 'crear';
  await descartarPase(db, q.sessionId);
  return null;
}
```

- [ ] **Paso 6: las pruebas de Better Auth que fallan.** Crear `tests/alumna-contrasena-auth.test.ts`. Su arranque es copia de `tests/alumna-auth.test.ts`, renglones 1 a 84 (`BASE`, `emailSpy` con `vi.mock('@/lib/email')`, `createTestDb`, `send`, `post`, `lastCode`, `cookieOf`, `askCode`, `enter`), con un cambio: `send` y `post` reciben en sus opciones una `ip` (`'x-real-ip': opts.ip ?? <la de hoy>`). Luego:

```ts
import { eq } from 'drizzle-orm';
import { student, studentAccount, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS } from '@/lib/alumna-auth';
import { paseId } from '@/lib/alumna/contrasena-base';

/** Una alumna con contraseña, como si la hubiera creado (hash con el hasheador de Better Auth). */
async function conContrasena(email: string, password: string) {
  await enter(email); // nace por código
  const [s] = await db.select({ id: student.id }).from(student).where(eq(student.email, email));
  const hash = await (await auth.$context).password.hash(password);
  await db.insert(studentAccount).values({ id: `cred-${s.id}`, accountId: s.id, providerId: 'credential', userId: s.id, password: hash });
  return s.id;
}
const entrarCon = (email: string, password: string, ip?: string) => post('/sign-in/email', { email, password }, { ip });
const codigoDe = async (res: Response) => ((await res.json()) as { code?: string }).code;

describe('entrar con contraseña', () => {
  it('bien: abre sesión y no deja pase', async () => {
    const id = await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const res = await entrarCon('sofia@prueba.mx', 'Reformer2026');
    expect(res.status).toBe(200);
    const s = await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) });
    expect(s?.user.id).toBe(id);
    expect(await db.select().from(studentVerification).where(eq(studentVerification.identifier, paseId(s!.session.id)))).toEqual([]);
  });

  it('contraseña mal, correo sin cuenta y cuenta sin contraseña: la misma respuesta', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    await enter('sincontra@prueba.mx');
    for (const [email, pw] of [['sofia@prueba.mx', 'otra-cosa-1'], ['nadie@prueba.mx', 'Reformer2026'], ['sincontra@prueba.mx', 'Reformer2026']]) {
      const res = await entrarCon(email, pw);
      expect(res.status, email).toBe(401);
      expect(await codigoDe(res), email).toBe('INVALID_EMAIL_OR_PASSWORD');
    }
  });

  it('cuenta en pausa: con la correcta dice pausa y no abre sesión; con la mala, «no coinciden»', async () => {
    const id = await conContrasena('pausa@prueba.mx', 'Reformer2026');
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    const bien = await entrarCon('pausa@prueba.mx', 'Reformer2026');
    expect(bien.status).toBe(403);
    expect(await codigoDe(bien)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(bien.headers.get('set-cookie') ?? '').not.toContain('session_token=');
    expect(await codigoDe(await entrarCon('pausa@prueba.mx', 'otra-cosa-1'))).toBe('INVALID_EMAIL_OR_PASSWORD');
  });

  it('el sexto intento da DEMASIADOS_INTENTOS aunque sea la correcta; el código sigue sirviendo', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    for (let i = 0; i < 5; i++) expect((await entrarCon('sofia@prueba.mx', `mala-${i}-xx`)).status).toBe(401);
    const sexto = await entrarCon('sofia@prueba.mx', 'Reformer2026');
    expect(sexto.status).toBe(429);
    expect(await codigoDe(sexto)).toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
    expect((await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: await askCode('sofia@prueba.mx') })).status).toBe(200);
  });

  it('entrar bien borra los fallos de ese correo', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    for (let i = 0; i < 4; i++) await entrarCon('sofia@prueba.mx', `mala-${i}-xx`);
    expect((await entrarCon('sofia@prueba.mx', 'Reformer2026')).status).toBe(200);
    for (let i = 0; i < 4; i++) await entrarCon('sofia@prueba.mx', `mala-${i}-yy`);
    expect((await entrarCon('sofia@prueba.mx', 'Reformer2026')).status).toBe(200);
  });

  it('veintiuna entradas en un minuto desde la misma IP: la 21 da 429 (customRules)', async () => {
    const ip = '10.9.9.9';
    for (let i = 0; i < 20; i++) expect((await entrarCon(`x${i}@prueba.mx`, 'Reformer2026', ip)).status).not.toBe(429);
    expect((await entrarCon('x21@prueba.mx', 'Reformer2026', ip)).status).toBe(429);
  });

  it('no se crea cuenta por /sign-up/email', async () => {
    expect((await post('/sign-up/email', { email: 'nueva@prueba.mx', password: 'Reformer2026', name: 'Ana' })).status).toBe(404);
    expect(await db.select().from(student)).toEqual([]);
  });
});

describe('el pase', () => {
  it('entrar con código deja un pase de 15 minutos atado a esa sesión', async () => {
    const res = await enter('sofia@prueba.mx');
    const s = await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) });
    const [p] = await db.select().from(studentVerification).where(eq(studentVerification.identifier, paseId(s!.session.id)));
    expect(p.value).toBe(s!.user.id);
    const min = (p.expiresAt.getTime() - Date.now()) / 60_000;
    expect(min).toBeGreaterThan(14);
    expect(min).toBeLessThanOrEqual(15);
  });
});
```

  El caso de 21 entradas va sin `ALUMNA_CODIGO_FIJO` (con él el tope sube a 200; el `afterEach` de la copia ya borra la variable).
- [ ] **Paso 7:** `P test tests/alumna-contrasena-auth.test.ts` → FALLA (404 en `/sign-in/email`).
- [ ] **Paso 8: `alumna-auth.ts`.** Cambios, en este orden:

  a) Imports: `import { FALLOS_POR_IP, POR_IP_PRUEBAS, createContrasenaLimites, createFailLimiter, type ContrasenaLimites, type FailLimiter } from '@/lib/alumna/contrasena-limites';`, `import { crearPase } from '@/lib/alumna/contrasena-base';` e `import { PASSWORD_MAX_LENGTH } from '@/lib/password-rules';`.

  b) `ALUMNA_AUTH_ERRORS` suma `tooManyTries: 'DEMASIADOS_INTENTOS'` (comentario: «demasiados fallos al entrar con contraseña; la pantalla enseña la nota con reloj»).

  c) `DISABLED_ALUMNA_AUTH_PATHS`: **solo** se quita `'/sign-in/email'`. Encima, un comentario con lo de la spec §4: qué sigue cerrado y por qué (`/sign-up/email`, el camino con enlace, `/change-password`, `/set-password`, `/verify-password`, y los de `email-otp` que se llaman solo desde el servidor).

  d) `createAlumnaAuth(database, opts: { codeLimiter?: CodeLimiter; fallos?: FailLimiter } = {})`; arriba de todo: `const fixed = fixedCode();` (sube de renglón) y `const fallos = opts.fallos ?? createFailLimiter({ perIp: fixed ? POR_IP_PRUEBAS : FALLOS_POR_IP });`. Antes del `return betterAuth(…)`:

```ts
  const correoDe = (body: unknown) => {
    const e = (body as { email?: unknown } | undefined)?.email;
    return typeof e === 'string' ? e.trim().toLowerCase() : '';
  };
  const ipDe = (ctx: { request?: Request }) => (ctx.request ? clientIp(ctx.request) : 'local');
```

  e) En lugar de `emailAndPassword: { enabled: false }`:

```ts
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
```

  f) `rateLimit` suma `customRules: { '/sign-in/email': { window: 60, max: otpPerMinute() } }`, con el comentario «sin esto, 3 cada 10 s por IP, y en el estudio todas salen por el mismo wifi».

  g) `hooks.before`: al principio de la función, antes de `const asking = …`:

```ts
        if (ctx.path === '/sign-in/email') {
          // Sin leer la base: por el correo escrito, exista o no. La pausa no se revisa aquí (le diría a cualquiera, sin
          // contraseña, que el correo existe): la dice databaseHooks.session.create, y solo llega ahí la contraseña correcta.
          if (fallos.blocked(correoDe(ctx.body), ipDe(ctx))) {
            throw new APIError('TOO_MANY_REQUESTS', { code: ALUMNA_AUTH_ERRORS.tooManyTries, message: 'Demasiados intentos' });
          }
          return;
        }
```

  h) `hooks.after`, nuevo, junto a `before`:

```ts
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-in/email') {
          // `returned` es el APIError cuando la ruta lanzó (better-auth/dist/api/dispatch.mjs).
          const codigo = (ctx.context.returned as { body?: { code?: unknown } } | undefined)?.body?.code;
          if (codigo === 'INVALID_EMAIL_OR_PASSWORD') fallos.fail(correoDe(ctx.body), ipDe(ctx));
          else if (ctx.context.newSession) fallos.clear(correoDe(ctx.body));
          return;
        }
        // Entró con código: el pase de 15 minutos para poner o cambiar la contraseña desde esta sesión (spec, §2).
        if (ctx.path === '/sign-in/email-otp' && ctx.context.newSession) {
          const { session, user } = ctx.context.newSession;
          await crearPase(database, session.id, user.id);
        }
      }),
```

  i) Los límites compartidos (Decidido en el plan 2), y `getAlumnaAuth` los usa:

```ts
const globalForLimites = globalThis as unknown as { __lumaAlumnaLimites?: { codigos: CodeLimiter; contrasena: ContrasenaLimites } };

/** Un solo juego de límites en memoria: Better Auth y las acciones de la contraseña cuentan en los mismos. */
export function limitesDeLaAlumna() {
  return (globalForLimites.__lumaAlumnaLimites ??= {
    codigos: createCodeLimiter({ perIp: codesPerIp() }),
    contrasena: createContrasenaLimites({ pruebas: !!fixedCode() }),
  });
}

export function getAlumnaAuth(): AlumnaAuth {
  const l = limitesDeLaAlumna();
  return (globalForAuth.__lumaAlumnaAuth ??= createAlumnaAuth(db, { codeLimiter: l.codigos, fallos: l.contrasena.fallos }));
}
```

- [ ] **Paso 9: `tests/alumna-auth.test.ts`.** El caso «no hay contraseñas» (renglón 273) pasa a «no se crea cuenta con contraseña»: `/sign-up/email` sigue en 404 y `/sign-in/email` **ya no** (da 401 con un correo sin cuenta). «Las rutas apagadas responden 404» no cambia (recorre la lista). Un caso nuevo fija la lista de la spec §4:

```ts
  it('lo de la contraseña que sigue cerrado por HTTP (spec, §4)', () => {
    expect(DISABLED_ALUMNA_AUTH_PATHS).not.toContain('/sign-in/email');
    expect(DISABLED_ALUMNA_AUTH_PATHS).toEqual(
      expect.arrayContaining([
        '/sign-up/email', '/request-password-reset', '/reset-password', '/change-password', '/set-password', '/verify-password',
        '/email-otp/request-password-reset', '/email-otp/reset-password', '/forget-password/email-otp', '/email-otp/check-verification-otp',
      ]),
    );
  });
```

- [ ] **Paso 10:** `P test tests/alumna-contrasena-auth.test.ts tests/alumna-auth.test.ts tests/alumna-contrasena-limites.test.ts` → PASAN. Si el sexto intento falla porque el `after` no ve el código, **se detiene**: se imprime la forma de `ctx.context.returned` y se avisa; no se cuenta en el `before` (contaría también las entradas buenas).
- [ ] **Paso 11:** `P exec tsc --noEmit -p .` y `P lint` en verde. Commit: `git -C <W> add src/lib/alumna-auth.ts src/lib/alumna/contrasena-limites.ts src/lib/alumna/contrasena-base.ts tests/alumna-contrasena-limites.test.ts tests/alumna-contrasena-auth.test.ts tests/alumna-auth.test.ts` y `git -C <W> commit -m "Alumna: entrar con contraseña en Better Auth, con límite de fallos por correo e IP y el pase de 15 minutos al entrar con código"`.

## T3 · Contraseñas filtradas, textos y la variable de pruebas (Sonnet, medium · tanda 2)

**Archivos:** nuevos `src/lib/alumna/contrasena-filtrada.ts`, `src/lib/alumna/contrasena-textos.ts`, `tests/alumna-contrasena-filtrada.test.ts`; cambian `src/lib/env-check.ts`, `tests/env-check.test.ts`, `playwright.config.ts` (y los otros arranques del servidor de pruebas que armen su propio `env`).

Spec §6 y §8; Decidido 2 y 4.

- [ ] **Paso 1: los textos.** Crear `src/lib/alumna/contrasena-textos.ts` (tal cual `mas-3e-j.js` y los LEEME; **no se agrega ninguno más**):

```ts
/*
 * Los textos de la contraseña de la alumna, tal cual los dibujos aprobados (acceso, 2026-12-15: página 1 en
 * 1797334543-26db, con «Faltaban» y los últimos estados; página 2 en 1797328445-6973). Los de src/lib/password-rules.ts son
 * del panel y no se tocan. Se reusan, de otros módulos: CORREO_INCOMPLETO, ALUMNA_NETWORK_ERROR, ACCOUNT_PAUSED,
 * GOOGLE_FAILED, SERVER_ERROR y los de auth-messages.ts para el código.
 */
export const SIN_CONTRASENA = 'Escribe tu contraseña o entra con un código.';
export const SIN_CORREO_PARA_CODIGO = 'Escribe tu correo y te mandamos el código.';
export const NO_COINCIDEN = 'Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?';
/** Entrar: fallos de contraseña o el límite por minuto (Decidido 10). */
export const VARIOS_INTENTOS = 'Van varios intentos. Espera 15 minutos o entra con un código.';
/** Crea tu cuenta, paso 1, con el límite agotado (Decidido 4, `j-lim-*`): sin la parte del código. */
export const LIMITE_CREAR = 'Van varios intentos. Espera 15 minutos.';
/** Entrar, hoja «Ya entraste»: el pase venció (`j-ven`). Bajo el botón, que se apaga; la ✕ es la salida. */
export const PASO_TIEMPO_CREAR = 'Pasó mucho tiempo. Créala desde Tu cuenta.';
export const PASO_TIEMPO_CAMBIAR = 'Pasó mucho tiempo. Cámbiala desde Tu cuenta.';
export const MUY_CORTA = 'Muy corta: pon 8 caracteres o más.';
export const FILTRADA = 'Esa es muy conocida y fácil de adivinar. Elige otra.';
export const NO_SON_IGUALES = 'No son iguales. Revísalas.';
export const NO_SE_GUARDO = 'No pudimos guardarla. Intenta de nuevo.';
/** Va seguido de la liga «Entrar» (paso 1 de Crea tu cuenta). */
export const YA_TIENE_CUENTA = 'Ese correo ya tiene cuenta.';
export const SE_CIERRAN_OTRAS = 'Se cerrará tu sesión en tus otros aparatos.';
export const LISTO_CREADA = 'Listo: ya tienes contraseña.';
export const LISTO_CAMBIADA = 'Listo: contraseña cambiada.';
export const EJEMPLO_CONTRASENA = '8 caracteres o más';
export const ENVIANDO_CODIGO = 'Enviando tu código…';
export const VER_CONTRASENA = 'Ver la contraseña';
export const OCULTAR_CONTRASENA = 'Ocultar la contraseña';
/** El campo del error de pase vencido o perdido (Decidido 7): la pantalla no enseña ese texto, actúa. */
export const PASE = 'pase';
/** La llave del aviso «Listo» que pasa de Entrar a la página siguiente (Decidido en el plan 12). */
export const AVISO_CONTRASENA = 'luma:aviso-contrasena';
```

- [ ] **Paso 1b: el texto corto de la pausa, en toda la app** (decisión del usuario, 2026-12-15). Primero la prueba: en `tests/alumna-entry.test.ts`, renglón 61, el texto esperado pasa a `'Tu cuenta está en pausa. Escríbenos y lo vemos.'`; `P test tests/alumna-entry.test.ts` → FALLA. Luego, en `src/lib/alumna/auth-messages.ts`:

```ts
/**
 * La nota de cuenta en pausa, con «Escribir por WhatsApp». El texto corto del dibujo del acceso (1797334543-26db), que el
 * usuario eligió el 2026-12-15 para toda la app (reemplaza al largo del 2026-12-01). Al unir con `reservas-critica-texto`,
 * que trae «…lo vemos contigo.», gana este.
 */
export const ACCOUNT_PAUSED = 'Tu cuenta está en pausa. Escríbenos y lo vemos.';
```

  `P test tests/alumna-entry.test.ts` → PASA. Después: `grep -rn "en pausa, así que\|lo vemos juntas\|lo vemos contigo" src tests` debe dar vacío (si algo trae el texto escrito a mano en vez de `ACCOUNT_PAUSED`, se cambia por la constante). Revisado al planear: lo usan Entrar (`email-step.tsx`), el código (`code-step.tsx`), Google que regresa y Mis datos por `authMessage`; ninguna foto de la Red de hoy enseña la nota de pausa (las nuevas de la T14 sí).
- [ ] **Paso 2: la prueba que falla.** Crear `tests/alumna-contrasena-filtrada.test.ts`:- [ ] **Paso 2: la prueba que falla.** Crear `tests/alumna-contrasena-filtrada.test.ts`:

```ts
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { FILTRADAS_DE_PRUEBA, createRevisarFiltrada, revisarDePrueba, usaLaListaDePrueba } from '@/lib/alumna/contrasena-filtrada';

const sha = (s: string) => createHash('sha1').update(s, 'utf8').digest('hex').toUpperCase();
const respuesta = (cuerpo: string, status = 200) => new Response(cuerpo, { status });
const como = (f: unknown) => f as typeof fetch;

describe('contraseñas filtradas (spec, §8)', () => {
  it('manda solo los 5 primeros del SHA-1, con relleno, y encuentra el resto', async () => {
    const h = sha('pilates123');
    const f = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respuesta(`0000000000000000000000000000000000A:0\r\n${h.slice(5)}:42\r\n`));
    expect(await createRevisarFiltrada({ fetch: como(f) })('pilates123')).toBe('filtrada');
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`);
    expect(String(url)).not.toContain(h.slice(5));
    expect(new Headers(init?.headers).get('Add-Padding')).toBe('true');
  });

  it('el relleno (cuenta 0) no cuenta; una que no está, limpia', async () => {
    const h = sha('Reformer2026');
    const f = async () => respuesta(`${h.slice(5)}:0\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:3\r\n`);
    expect(await createRevisarFiltrada({ fetch: como(f) })('Reformer2026')).toBe('limpia');
  });

  it('sin respuesta a tiempo, con error o con estado malo: «sin-respuesta»', async () => {
    const colgada = (_u: unknown, init?: RequestInit) =>
      new Promise<Response>((_, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('abort'))));
    expect(await createRevisarFiltrada({ fetch: como(colgada), timeoutMs: 20 })('x12345678')).toBe('sin-respuesta');
    expect(await createRevisarFiltrada({ fetch: como(async () => respuesta('', 503)) })('x12345678')).toBe('sin-respuesta');
    expect(await createRevisarFiltrada({ fetch: como(async () => { throw new TypeError('fetch failed'); }) })('x12345678')).toBe('sin-respuesta');
  });

  it('la lista de prueba conoce la del dibujo', async () => {
    expect(FILTRADAS_DE_PRUEBA).toContain('pilates123');
    expect(await revisarDePrueba()('pilates123')).toBe('filtrada');
    expect(await revisarDePrueba()('Reformer2026')).toBe('limpia');
  });

  it('la lista de prueba solo vale con la variable y el código fijo (nunca en producción)', () => {
    const base = { ALUMNA_FILTRADAS_LOCAL: '1', ALUMNA_CODIGO_FIJO: '482917', ALUMNA_HOST: 'reservas.localhost:3164', NODE_ENV: 'test' };
    expect(usaLaListaDePrueba(base)).toBe(true);
    expect(usaLaListaDePrueba({ ...base, ALUMNA_FILTRADAS_LOCAL: undefined })).toBe(false);
    expect(usaLaListaDePrueba({ ...base, NODE_ENV: 'production' })).toBe(false);
    expect(usaLaListaDePrueba({ ...base, ALUMNA_CODIGO_FIJO: undefined })).toBe(false);
  });
});
```

  Antes de cerrar el paso: leer `alumnaOrigin` (`src/lib/alumna/host.ts`) para ver qué variable da `https://` y sumar ese caso (debe dar `false`).
- [ ] **Paso 3:** `P test tests/alumna-contrasena-filtrada.test.ts` → FALLA.
- [ ] **Paso 4:** crear `src/lib/alumna/contrasena-filtrada.ts`:

```ts
import { createHash } from 'node:crypto';
import { fixedCode } from '@/lib/alumna-auth';

/*
 * ¿La contraseña salió en filtraciones? (spec, §8). Con el rango de Have I Been Pwned (k-anonimato): sale solo el inicio
 * del SHA-1, nunca la contraseña, y con `Add-Padding` la respuesta trae relleno (cuenta 0) para que no se sepa cuántas hay.
 * No es el plugin de Better Auth: ese revisa solo sus rutas HTTP y aquí todo va por acciones de servidor.
 */

export type Revision = 'filtrada' | 'limpia' | 'sin-respuesta';
export type RevisarFiltrada = (password: string) => Promise<Revision>;

export const FILTRADAS_URL = 'https://api.pwnedpasswords.com/range/';
/** El servicio no trae tiempo máximo: una espera colgada dejaría la hoja en «Guardando…». */
export const FILTRADAS_TIEMPO_MS = 3000;
/** Solo en pruebas (ALUMNA_FILTRADAS_LOCAL=1 con el código fijo): la del dibujo y otras tres. */
export const FILTRADAS_DE_PRUEBA = ['pilates123', 'password1', '12345678', 'qwerty123'] as const;

export function createRevisarFiltrada(opts: { fetch?: typeof fetch; timeoutMs?: number } = {}): RevisarFiltrada {
  const pedir = opts.fetch ?? fetch;
  return async (password) => {
    const h = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
    try {
      const res = await pedir(FILTRADAS_URL + h.slice(0, 5), {
        headers: { 'Add-Padding': 'true', 'User-Agent': 'LUMA-Pilates-reservas' },
        signal: AbortSignal.timeout(opts.timeoutMs ?? FILTRADAS_TIEMPO_MS),
        cache: 'no-store',
      });
      if (!res.ok) return 'sin-respuesta';
      const resto = h.slice(5);
      for (const renglon of (await res.text()).split('\n')) {
        const [sufijo, veces] = renglon.trim().split(':');
        // Con relleno, los inventados traen 0: no cuentan.
        if (sufijo === resto && Number(veces) > 0) return 'filtrada';
      }
      return 'limpia';
    } catch {
      return 'sin-respuesta';
    }
  };
}

export function revisarDePrueba(): RevisarFiltrada {
  const lista = new Set<string>(FILTRADAS_DE_PRUEBA);
  return async (password) => (lista.has(password.toLowerCase()) ? 'filtrada' : 'limpia');
}

type Env = Record<string, string | undefined>;

/** La lista de prueba solo con ALUMNA_FILTRADAS_LOCAL=1 y con el código fijo (que ya exige no producción y http:// local). */
export function usaLaListaDePrueba(env: Env = process.env): boolean {
  return env.ALUMNA_FILTRADAS_LOCAL === '1' && !!fixedCode(env);
}

let servicio: RevisarFiltrada | undefined;

/** La que usa la app: la lista corta en el navegador de pruebas y en la CI (no salen a internet), el servicio en lo demás. */
export function revisarFiltradaDeLaApp(env: Env = process.env): RevisarFiltrada {
  if (usaLaListaDePrueba(env)) return revisarDePrueba();
  return (servicio ??= createRevisarFiltrada());
}
```

- [ ] **Paso 5:** `P test tests/alumna-contrasena-filtrada.test.ts` → PASA.
- [ ] **Paso 6: `env-check`.** En `src/lib/env-check.ts`, junto a la de `ALUMNA_CODIGO_FIJO` (renglón 32): `if (env.ALUMNA_FILTRADAS_LOCAL) throw new Error('ALUMNA_FILTRADAS_LOCAL es solo para pruebas: quítala en producción');`. En `tests/env-check.test.ts`, junto al caso del renglón 97: `expect(() => checkEnv({ ...prod, ALUMNA_FILTRADAS_LOCAL: '1' })).toThrow('ALUMNA_FILTRADAS_LOCAL es solo para pruebas');`. `P test tests/env-check.test.ts` → PASA.
- [ ] **Paso 7: el navegador.** En `playwright.config.ts`, en el `env` del `webServer`, junto a `ALUMNA_CODIGO_FIJO: '482917'`: `ALUMNA_FILTRADAS_LOCAL: '1',` con el comentario «la lista corta de contraseñas conocidas: el navegador y la CI no salen a internet (contraseña de la alumna, §8)». Con `grep -rn "ALUMNA_CODIGO_FIJO" playwright*.ts scripts .github/workflows` se ve si otro arranque (`playwright.fotos.config.ts`, `e2e-hora`, la Red) arma su propio `env`; donde lo arme, se suma igual.
- [ ] **Paso 8:** `P exec tsc --noEmit -p .`, `P lint`. Commit: `git -C <W> add src/lib/alumna/contrasena-filtrada.ts src/lib/alumna/contrasena-textos.ts tests/alumna-contrasena-filtrada.test.ts src/lib/env-check.ts tests/env-check.test.ts playwright.config.ts src/lib/alumna/auth-messages.ts tests/alumna-entry.test.ts` (más los arranques que tocó) y `git -C <W> commit -m "Alumna: revisión de contraseñas filtradas con tiempo máximo y lista de prueba, los textos de la contraseña y el texto corto de la cuenta en pausa"`.

## T4 · Los tres correos (Sonnet, medium · tanda 2)

**Archivos:** `src/lib/email/templates.ts`; nuevo `tests/email-contrasena.test.ts`.

Textos: `LEEME-PAGINA-2.md`, «Los correos», y `D\pagina-2\correos-p2.cjs` (de ahí salen `cod.html` y `pw.html`; el «Dónde» es «Tu cuenta»: no hay página «Cómo entras»). Plantilla `renderEmail`, sin cambiarla.

- [ ] **Paso 1: la prueba que falla.** Crear `tests/email-contrasena.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { EmailFooter } from '@/lib/email/footer';
import { passwordChangedEmail, passwordCodeEmail, passwordCreatedEmail } from '@/lib/email/templates';

const footer: EmailFooter = { whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' }, direccion: 'Av. Las Torres' };
const assetsBase = 'https://app.lumapilates.mx/correo';
const cuando = 'Martes 15 de diciembre, 7:12 PM';

describe('passwordCodeEmail', () => {
  it('para crear: el código en el asunto, «crear» y «sigue sin contraseña»', () => {
    const m = passwordCodeEmail({ code: '482916', minutes: 10, tiene: false, footer, assetsBase });
    expect(m.subject).toBe('482916 es tu código para tu contraseña de LÜMA');
    expect(m.text).toContain('Tu código para tu contraseña');
    expect(m.text).toContain('Escribe este código en la app de LÜMA para crear tu contraseña.');
    expect(m.text).toContain('En 10 minutos');
    expect(m.text).toContain('Si no lo pediste, ignora este correo: tu cuenta sigue sin contraseña.');
    expect(m.html).not.toContain('/api/');
  });

  it('para cambiar: «cambiar» y «sigue igual»', () => {
    const m = passwordCodeEmail({ code: '482916', minutes: 10, tiene: true, footer, assetsBase });
    expect(m.text).toContain('para cambiar tu contraseña.');
    expect(m.text).toContain('tu contraseña sigue igual.');
  });
});

describe('avisos de la contraseña', () => {
  it('«Creaste tu contraseña de LÜMA», con nombre, cuándo y qué hacer si no fue ella', () => {
    const m = passwordCreatedEmail({ name: 'Sofía', cuando, footer, assetsBase });
    expect(m.subject).toBe('Creaste tu contraseña de LÜMA');
    expect(m.text).toContain('Hola, Sofía: ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.');
    expect(m.text).toContain('Si un día la olvidas, entras con un código a tu correo.');
    expect(m.text).toContain(cuando);
    expect(m.text).toContain('Si no fuiste tú, entra con un código a tu correo, cámbiala en Tu cuenta y escríbenos.');
    expect(m.text).not.toContain('sesión');
  });

  it('«Cambiaste tu contraseña de LÜMA» dice que se cerraron las otras sesiones', () => {
    const m = passwordChangedEmail({ name: 'Sofía', cuando, footer, assetsBase });
    expect(m.subject).toBe('Cambiaste tu contraseña de LÜMA');
    expect(m.text).toContain('Hola, Sofía: desde hoy entras a la app de LÜMA con tu contraseña nueva.');
    expect(m.text).toContain('Cerramos tu sesión en tus otros aparatos; ahí entras de nuevo. Tus clases, tu paquete y tus datos siguen igual.');
  });

  it('sin nombre (la carrera del paso 2): «Hola:»', () => {
    expect(passwordChangedEmail({ name: '', cuando, footer, assetsBase }).text).toContain('Hola: desde hoy entras');
    expect(passwordCreatedEmail({ name: '', cuando, footer, assetsBase }).text).toContain('Hola: ya puedes entrar');
  });
});
```

- [ ] **Paso 2:** `P test tests/email-contrasena.test.ts` → FALLA.
- [ ] **Paso 3:** en `src/lib/email/templates.ts`, después de `codeEmail`:

```ts
/** A una alumna: el código para crear o cambiar su contraseña (acceso, página 2, «Los correos»). Sin enlace, como el de entrar. */
export function passwordCodeEmail(opts: { code: string; minutes: number; tiene: boolean; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const verbo = opts.tiene ? 'cambiar' : 'crear';
  // El código va en el asunto: se alcanza a leer en el aviso del teléfono sin abrir el correo.
  const subject = `${opts.code} es tu código para tu contraseña de LÜMA`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en la app para ${verbo} tu contraseña. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Tu código para tu contraseña',
      intro: [`Escribe este código en la app de LÜMA para ${verbo} tu contraseña.`],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      after: [`Si no lo pediste, ignora este correo: ${opts.tiene ? 'tu contraseña sigue igual.' : 'tu cuenta sigue sin contraseña.'}`],
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: `Recibes este correo porque alguien pidió ${verbo} la contraseña de esta cuenta de LÜMA Pilates.`,
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

type AvisoDeContrasena = { name: string; cuando: string; footer: EmailFooter; assetsBase: string };
const hola = (name: string) => (name ? `Hola, ${name}:` : 'Hola:');
const NO_FUISTE = 'Si no fuiste tú, entra con un código a tu correo, cámbiala en Tu cuenta y escríbenos.';

/** A una alumna: creó su contraseña (en el alta no sale: contraseña, Decidido 9). */
export function passwordCreatedEmail(opts: AvisoDeContrasena): Omit<EmailMessage, 'to'> {
  const subject = 'Creaste tu contraseña de LÜMA';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: 'Ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.',
      eyebrow: 'Tu cuenta',
      heading: 'Creaste tu contraseña',
      intro: [`${hola(opts.name)} ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.`, 'Si un día la olvidas, entras con un código a tu correo.'],
      details: [{ label: 'Cuándo', value: opts.cuando }],
      after: [NO_FUISTE],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque es el de tu cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

/** A una alumna: cambió su contraseña; sus otras sesiones se cerraron. */
export function passwordChangedEmail(opts: AvisoDeContrasena): Omit<EmailMessage, 'to'> {
  const subject = 'Cambiaste tu contraseña de LÜMA';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: 'Desde hoy entras a la app de LÜMA con tu contraseña nueva.',
      eyebrow: 'Tu cuenta',
      heading: 'Cambiaste tu contraseña',
      intro: [
        `${hola(opts.name)} desde hoy entras a la app de LÜMA con tu contraseña nueva.`,
        'Cerramos tu sesión en tus otros aparatos; ahí entras de nuevo. Tus clases, tu paquete y tus datos siguen igual.',
      ],
      details: [{ label: 'Cuándo', value: opts.cuando }],
      after: [NO_FUISTE],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque es el de tu cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}
```

  Antes de dar por buenos los textos: compararlos renglón por renglón con `correos-p2.cjs` (`C.cod` y `C.pw`, con `[[CREAR]]`, `[[SIGUE]]`, `[[CAMBIASTE]]`, `[[PRE]]`, `[[DESDE]]`, `[[OTROS]]`, `[[DONDE]]` = «Tu cuenta», y su `PINTA.gkmail` en `k-2-pantallas.js`). Cualquier diferencia se corrige hacia el dibujo.
- [ ] **Paso 4:** `P test tests/email-contrasena.test.ts tests/email-codigo.test.ts` → PASAN. `P exec tsc --noEmit -p .`, `P lint`.
- [ ] **Paso 5:** commit: `git -C <W> add src/lib/email/templates.ts tests/email-contrasena.test.ts` y `git -C <W> commit -m "Correos de la contraseña de la alumna: el código, «Creaste» y «Cambiaste»"`.

## T5 · El servidor de la contraseña (Opus, high · tanda 3)

**Archivos:** nuevos `src/lib/alumna/contrasena.ts`, `src/app/alumna/_acciones/contrasena.ts`, `tests/alumna-contrasena.test.ts`; cambian `src/lib/alumna-auth.ts` (el tipo `forget-password`), `src/app/alumna/_acciones/entrada.ts`.

Spec §5.2 a §5.7, §7, §9 y §10; Decididos 2, 3, 9 y 11; Decidido en el plan 3, 5 y 6. Lo que hace la pantalla con el pase vencido (Decidido 7) es de T10, T11 y T12: el servidor solo responde con el campo `PASE`.

- [ ] **Paso 1: las pruebas que fallan (lo central; la T6 completa la matriz).** Crear `tests/alumna-contrasena.test.ts` con el arranque de `tests/alumna-contrasena-auth.test.ts` (la copia de `alumna-auth.test.ts`, `post` con `ip`, `conContrasena`), y además:

```ts
import { eq } from 'drizzle-orm';
import { student, studentSession, studentVerification } from '@/db/schema';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { confirmarCodigoContrasena, cuandoDeAhora, guardarContrasena, pedirCodigoContrasena, revisarCorreoNuevo, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { contrasenaQueSigue, paseId } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { FILTRADA, MUY_CORTA, NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';

let limites: ReturnType<typeof createContrasenaLimites>;
beforeEach(() => {
  limites = createContrasenaLimites();
});
const deps = (over: Partial<ContrasenaDeps> = {}): ContrasenaDeps => ({ auth, db, limites, codigos: createCodeLimiter(), revisar: revisarDePrueba(), ...over });

/** Entra con código: la cookie, la sesión y la alumna (con el pase que deja el código). */
async function sesionPorCodigo(email: string) {
  const res = await enter(email);
  const cookie = cookieOf(res);
  const s = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!;
  return { cookie, sessionId: s.session.id, alumnaId: s.user.id };
}
const sesiones = (id: string) => db.select().from(studentSession).where(eq(studentSession.userId, id));
const guardar = (q: { alumnaId: string; sessionId: string }, password: string, enAlta = false, d = deps()) =>
  guardarContrasena(d, { alumnaId: q.alumnaId, sessionId: q.sessionId, enAlta, raw: { password } });

describe('guardarContrasena', () => {
  it('crear: escribe la fila credential, no cierra sesiones, gasta el pase y entra con ella', async () => {
    await sesionPorCodigo('sofia@prueba.mx');
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
    expect(await sesiones(hoy.alumnaId)).toHaveLength(2);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(200);
    await expect(guardar(hoy, 'Reformer2027')).rejects.toMatchObject({ message: NO_SE_GUARDO, field: PASE });
  });

  it('cambiar: cierra las otras sesiones y deja la de hoy; la vieja ya no entra', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const otra = await sesionPorCodigo('sofia@prueba.mx');
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Pilates2027')).toEqual({ creada: false });
    expect((await sesiones(hoy.alumnaId)).map((s) => s.id)).toEqual([hoy.sessionId]);
    expect(await auth.api.getSession({ headers: new Headers({ cookie: otra.cookie }) })).toBeNull();
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(401);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Pilates2027' })).status).toBe(200);
  });

  it('rechaza corta, más de 128 y muy conocida, sin gastar el pase', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await expect(guardar(hoy, 'luma1')).rejects.toMatchObject({ message: MUY_CORTA, field: 'password' });
    await expect(guardar(hoy, 'a'.repeat(129))).rejects.toMatchObject({ message: NO_SE_GUARDO });
    await expect(guardar(hoy, 'pilates123')).rejects.toMatchObject({ message: FILTRADA, field: 'password' });
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
  });

  it('si el servicio de filtradas no responde, guarda y lo anota sin la contraseña (Decidido 2)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Reformer2026', false, deps({ revisar: async () => 'sin-respuesta' }))).toEqual({ creada: true });
    const anotado = warn.mock.calls.flat().join(' ');
    expect(anotado).toContain('[contraseña] no se pudo revisar si es conocida');
    expect(anotado).not.toContain('Reformer2026');
    warn.mockRestore();
  });

  it('en el alta no manda «Creaste…»; después sí (Decidido 9)', async () => {
    const a = await sesionPorCodigo('nueva@prueba.mx');
    emailSpy.mockClear();
    await guardar(a, 'Reformer2026', true);
    expect(emailSpy).not.toHaveBeenCalled();
    const b = await sesionPorCodigo('otra@prueba.mx');
    emailSpy.mockClear();
    await guardar(b, 'Reformer2026');
    expect(emailSpy.mock.calls.at(-1)![0].subject).toBe('Creaste tu contraseña de LÜMA');
  });
});

describe('la hoja que sigue tras entrar (contrasenaQueSigue)', () => {
  it('sin contraseña: «crear» una sola vez; con contraseña: «cambiar» cada vez; con alta pendiente: nada y descarta el pase', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    const b = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...b, enAlta: false })).toBeNull();
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const c = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c, enAlta: false })).toBe('cambiar');
    const c2 = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c2, enAlta: false })).toBe('cambiar');
    const d = await sesionPorCodigo('eva@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...d, enAlta: true })).toBeNull();
    await expect(guardar(d, 'Reformer2026', true)).rejects.toMatchObject({ field: PASE });
  });

  it('entrar con contraseña no da pase: no sale ninguna hoja', async () => {
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const res = await post('/sign-in/email', { email: 'ana@prueba.mx', password: 'Reformer2026' });
    const s = (await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) }))!;
    expect(await contrasenaQueSigue(db, { alumnaId: s.user.id, sessionId: s.session.id, enAlta: false })).toBeNull();
  });
});

describe('Tu cuenta: el código de la contraseña', () => {
  it('pide el código forget-password, lo confirma (y lo borra), deja el pase y guarda', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(hoy.sessionId))); // sin el pase del código de entrar
    const alumna = { id: hoy.alumnaId, email: 'sofia@prueba.mx' };
    emailSpy.mockClear();
    await pedirCodigoContrasena(deps(), { alumna, headers: new Headers({ 'x-real-ip': '10.3.3.3' }) });
    const msg = emailSpy.mock.calls.at(-1)![0];
    expect(msg.subject).toMatch(/^\d{6} es tu código para tu contraseña de LÜMA$/);
    const otp = msg.text.match(/\b\d{6}\b/)![0];
    await confirmarCodigoContrasena(deps(), { alumna, sessionId: hoy.sessionId, raw: { otp } });
    expect(await db.select().from(studentVerification).where(eq(studentVerification.identifier, 'forget-password-otp-sofia@prueba.mx'))).toEqual([]);
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
  });
});

describe('paso 1: revisarCorreoNuevo', () => {
  it('libre, tiene cuenta, en pausa y correo incompleto', async () => {
    const h = new Headers({ 'x-real-ip': '10.4.4.4' });
    expect(await revisarCorreoNuevo(deps(), { raw: { email: 'nueva@prueba.mx' }, headers: h })).toBe('libre');
    const { alumnaId } = await sesionPorCodigo('sofia@prueba.mx');
    expect(await revisarCorreoNuevo(deps(), { raw: { email: ' Sofia@Prueba.mx ' }, headers: h })).toBe('tiene-cuenta');
    await db.update(student).set({ active: false }).where(eq(student.id, alumnaId));
    expect(await revisarCorreoNuevo(deps(), { raw: { email: 'sofia@prueba.mx' }, headers: h })).toBe('en-pausa');
    await expect(revisarCorreoNuevo(deps(), { raw: { email: 'sofia@prueba' }, headers: h })).rejects.toMatchObject({ field: 'email' });
  });
});

it('«Cuándo» con la hora de Cancún', () => {
  expect(cuandoDeAhora(new Date('2026-12-16T01:12:00Z'))).toBe('Martes 15 de diciembre, 8:12 PM');
});
```

- [ ] **Paso 2:** `P test tests/alumna-contrasena.test.ts` → FALLA.
- [ ] **Paso 3:** crear `src/lib/alumna/contrasena.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db';
import { student, studentAccount, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS, type AlumnaAuth } from '@/lib/alumna-auth';
import { authMessage } from '@/lib/alumna/auth-messages';
import type { CodeLimiter } from '@/lib/alumna/code-limit';
import { crearPase, gastarPase } from '@/lib/alumna/contrasena-base';
import type { RevisarFiltrada } from '@/lib/alumna/contrasena-filtrada';
import type { ContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { FILTRADA, MUY_CORTA, NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import { errorSummary } from '@/lib/alumna/safe-log';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { clientIpFrom } from '@/lib/client-ip';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { passwordChangedEmail, passwordCreatedEmail } from '@/lib/email/templates';
import { UserFacingError } from '@/lib/errors';
import { fechaLarga } from '@/lib/fechas-es';
import { PASSWORD_MAX_LENGTH, passwordRules } from '@/lib/password-rules';
import { capitalizar } from '@/lib/text';
import { parseInput } from '@/lib/validation';

/*
 * La contraseña de la alumna (spec 2026-12-15). Todo lo que la pone o la cambia pasa por guardarContrasena, que exige el
 * pase de esta sesión (contrasena-base.ts). Molde de email-change.ts: recibe auth, base, límites y cabeceras; los errores
 * para la pantalla son UserFacingError con su campo. Nunca se anota la contraseña, el hash, el código ni el correo.
 */

export type ContrasenaDeps = { auth: AlumnaAuth; db: Db; limites: ContrasenaLimites; codigos: CodeLimiter; revisar: RevisarFiltrada };
export type EstadoCorreoNuevo = 'libre' | 'tiene-cuenta' | 'en-pausa' | 'demasiadas';
type QuienAlumna = { id: string; email: string };

const correoSchema = z.object({ email: z.string().trim().toLowerCase().max(254) });
// El tope de 128 se revisa aparte, con su texto; este solo evita cuerpos enormes.
const contrasenaSchema = z.object({ password: z.string().max(1024) });
const codigoSchema = z.object({ otp: z.string().regex(/^\d{6}$/, authMessage({ code: 'INVALID_OTP' })) });

function revisarLargo(password: string) {
  if (!passwordRules(password).ok) throw new UserFacingError(MUY_CORTA, 'password');
  // El campo no deja escribir más (maxLength); si llega, «No pudimos guardarla…» (Decidido 11).
  if (password.length > PASSWORD_MAX_LENGTH) throw new UserFacingError(NO_SE_GUARDO);
}

/** «Martes 15 de diciembre, 7:12 PM», con la hora de Cancún (la ficha «Cuándo» de los correos). */
export function cuandoDeAhora(now = new Date()): string {
  return `${capitalizar(fechaLarga(studioDate(now)))}, ${timeLabel(studioTime(now))}`;
}

/** Paso 1 de Crea tu cuenta. Revela si el correo tiene cuenta, a propósito (spec, §5.3), con su límite. */
export async function revisarCorreoNuevo(deps: ContrasenaDeps, input: { raw: unknown; headers: Headers }): Promise<EstadoCorreoNuevo> {
  const { email } = parseInput(correoSchema, input.raw);
  if (!correoCompleto(email)) throw new UserFacingError(CORREO_INCOMPLETO, 'email');
  if (!deps.limites.correoNuevo(email, clientIpFrom(input.headers))) return 'demasiadas';
  const [row] = await deps.db.select({ active: student.active }).from(student).where(eq(student.email, email));
  if (!row) return 'libre';
  return row.active ? 'tiene-cuenta' : 'en-pausa';
}

/** Paso 2: largo y si es muy conocida. No escribe nada ni sabe de qué correo es. */
export async function revisarContrasenaNueva(deps: ContrasenaDeps, input: { raw: unknown; headers: Headers }): Promise<'ok'> {
  const { password } = parseInput(contrasenaSchema, input.raw);
  revisarLargo(password);
  // Con el límite agotado no se pregunta afuera y se sigue: guardarContrasena revisa otra vez (Decidido en el plan 5).
  if (!deps.limites.contrasenaNueva(clientIpFrom(input.headers))) return 'ok';
  if ((await deps.revisar(password)) === 'filtrada') throw new UserFacingError(FILTRADA, 'password');
  return 'ok';
}

/**
 * El único camino que pone o cambia una contraseña (spec, §5.7). Sin pase vivo de ESTA sesión no escribe nada (error
 * con campo PASE: la pantalla actúa, Decidido 7). Crear no toca sesiones; cambiar cierra las demás de la alumna.
 */
export async function guardarContrasena(
  deps: ContrasenaDeps,
  input: { alumnaId: string; sessionId: string; enAlta: boolean; raw: unknown },
): Promise<{ creada: boolean }> {
  if (!deps.limites.guardar(input.alumnaId)) throw new UserFacingError(NO_SE_GUARDO);
  const { password } = parseInput(contrasenaSchema, input.raw);
  revisarLargo(password);
  // Antes de abrir la transacción: una espera de afuera no deja candados puestos.
  const revision = await deps.revisar(password);
  if (revision === 'filtrada') throw new UserFacingError(FILTRADA, 'password');
  if (revision === 'sin-respuesta') console.warn('[contraseña] no se pudo revisar si es conocida; se guardó sin revisar (Decidido 2)');
  const hash = await (await deps.auth.$context).password.hash(password);

  const r = await deps.db.transaction(async (tx) => {
    if (!(await gastarPase(tx, input.sessionId, input.alumnaId))) throw new UserFacingError(NO_SE_GUARDO, PASE);
    // La fila de la alumna con candado: dos guardados de sesiones distintas van uno tras otro, y el segundo ve la fila
    // `credential` del primero (es un cambio, no otra contraseña).
    const [s] = await tx
      .select({ active: student.active, email: student.email, name: student.name })
      .from(student)
      .where(eq(student.id, input.alumnaId))
      .for('update');
    if (!s?.active) throw new UserFacingError(NO_SE_GUARDO);
    const [cuenta] = await tx
      .select({ id: studentAccount.id })
      .from(studentAccount)
      .where(and(eq(studentAccount.userId, input.alumnaId), eq(studentAccount.providerId, 'credential')));
    if (cuenta) {
      await tx.update(studentAccount).set({ password: hash, updatedAt: new Date() }).where(eq(studentAccount.id, cuenta.id));
      // Sin cookie cache en la sesión de la alumna: borrar las filas saca a los otros aparatos en su siguiente pedido.
      await tx.delete(studentSession).where(and(eq(studentSession.userId, input.alumnaId), ne(studentSession.id, input.sessionId)));
      return { creada: false, email: s.email, name: s.name };
    }
    await tx.insert(studentAccount).values({ id: randomUUID(), accountId: input.alumnaId, providerId: 'credential', userId: input.alumnaId, password: hash });
    return { creada: true, email: s.email, name: s.name };
  });

  deps.limites.fallos.clear(r.email);
  // «Creaste…» no sale en el alta (Decidido 9); «Cambiaste…» sale siempre.
  if (!(r.creada && input.enAlta)) await avisarPorCorreo(deps.db, r);
  return { creada: r.creada };
}

async function avisarPorCorreo(db: Db, r: { creada: boolean; email: string; name: string }) {
  try {
    const footer = await loadEmailFooter(db);
    const base = { name: r.name, cuando: cuandoDeAhora(), footer, assetsBase: emailAssetsBase() };
    await sendEmail({ to: r.email, ...(r.creada ? passwordCreatedEmail(base) : passwordChangedEmail(base)) });
  } catch (err) {
    // Lo guardado se queda; solo el tipo de error (el mensaje puede traer el correo).
    console.error('[correo] no salió el aviso de la contraseña de una alumna', errorSummary(err));
  }
}

const muchosCodigos = () => new UserFacingError(authMessage({ code: ALUMNA_AUTH_ERRORS.tooManyCodes }));

/** Tu cuenta: manda «el código para tu contraseña» (tipo forget-password del plugin) a su correo. */
export async function pedirCodigoContrasena(deps: ContrasenaDeps, input: { alumna: QuienAlumna; headers: Headers }): Promise<void> {
  if (!deps.limites.pedirCodigo(input.alumna.id)) throw muchosCodigos();
  if (!deps.codigos.allow(input.alumna.email, clientIpFrom(input.headers))) throw muchosCodigos();
  // Desde el servidor: la ruta está cerrada por HTTP (disabledPaths) y esta llamada no pasa el límite de Better Auth.
  await deps.auth.api.requestPasswordResetEmailOTP({ body: { email: input.alumna.email }, headers: input.headers });
}

/** Tu cuenta: el código bien deja el pase de esta sesión. 3 intentos por código (plugin) y 10 por alumna. */
export async function confirmarCodigoContrasena(deps: ContrasenaDeps, input: { alumna: QuienAlumna; sessionId: string; raw: unknown }): Promise<void> {
  if (!deps.limites.confirmar(input.alumna.id)) throw new UserFacingError(authMessage({ code: 'TOO_MANY_ATTEMPTS' }), 'otp');
  const { otp } = parseInput(codigoSchema, input.raw);
  const email = input.alumna.email.toLowerCase();
  try {
    await deps.auth.api.checkVerificationOTP({ body: { email, type: 'forget-password', otp } });
  } catch (err) {
    const code = (err as { body?: { code?: unknown } }).body?.code;
    if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED' || code === 'TOO_MANY_ATTEMPTS') throw new UserFacingError(authMessage({ code }), 'otp');
    throw err;
  }
  // checkVerificationOTP deja el código vivo («restore»): se borra aquí, ya usado.
  await deps.db.delete(studentVerification).where(eq(studentVerification.identifier, `forget-password-otp-${email}`));
  await crearPase(deps.db, input.sessionId, input.alumna.id);
}
```

  Antes de dar por buena `cuandoDeAhora`: `grep -n "export function studioTime\|export function studioDate" src/lib/booking/time.ts` y leer las dos. Si `studioTime` no regresa `"HH:MM"`, se ajusta la llamada, no la prueba. Si `authMessage` no acepta un `code` fuera de su tipo, se le pasa con el tipo que pide (`{ code: string }`).
- [ ] **Paso 4: el código `forget-password` en Better Auth.** En `src/lib/alumna-auth.ts`, `sendVerificationOTP` (renglones ~213 a 226) queda así (importar `passwordCodeEmail` y `tieneContrasenaPorCorreo`):

```ts
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (type !== 'sign-in' && type !== 'change-email' && type !== 'forget-password') return;
          try {
            const footer = await loadEmailFooter(database);
            const base = { code: otp, minutes: CODE_MINUTES, footer, assetsBase: emailAssetsBase() };
            const msg =
              type === 'sign-in'
                ? codeEmail(base)
                : type === 'change-email'
                  ? emailChangeCodeEmail(base)
                  : passwordCodeEmail({ ...base, tiene: await tieneContrasenaPorCorreo(database, email) });
            await sendEmail({ to: email, ...msg });
          } catch (err) {
            // (el comentario de hoy, sin cambio)
            const what = type === 'sign-in' ? 'el código para entrar' : type === 'change-email' ? 'el código para cambiar el correo' : 'el código para la contraseña';
            console.error(`[correo] no salió ${what} de una alumna`, err instanceof Error ? err.name : 'error desconocido');
          }
        },
```

  El `hooks.before` de hoy sigue rechazando por HTTP un `send-verification-otp` con tipo distinto de `sign-in`: el `forget-password` solo nace en `requestPasswordResetEmailOTP`, desde el servidor.
- [ ] **Paso 5: las acciones.** Antes, leer en `node_modules/next/dist/docs/` lo de acciones de servidor y `headers()`. Crear `src/app/alumna/_acciones/contrasena.ts`:

```ts
'use server';

import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { alumnaAuth, limitesDeLaAlumna } from '@/lib/alumna-auth';
import { runAlumnaAction } from '@/lib/alumna/action';
import {
  confirmarCodigoContrasena,
  guardarContrasena,
  pedirCodigoContrasena,
  revisarContrasenaNueva,
  revisarCorreoNuevo,
  type ContrasenaDeps,
  type EstadoCorreoNuevo,
} from '@/lib/alumna/contrasena';
import { revisarFiltradaDeLaApp } from '@/lib/alumna/contrasena-filtrada';
import { NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { errorSummary } from '@/lib/alumna/safe-log';
import { alumnaSessionId } from '@/lib/alumna/session';
import { UserFacingError } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';

function deps(): ContrasenaDeps {
  const l = limitesDeLaAlumna();
  return { auth: alumnaAuth, db, limites: l.contrasena, codigos: l.codigos, revisar: revisarFiltradaDeLaApp() };
}

/** Las dos de Crea tu cuenta corren sin sesión (aún no la tiene). Nada de lo que reciben va al registro. */
async function sinSesion<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof UserFacingError) return { ok: false, message: err.message, field: err.field };
    console.error('[alumna] falló una acción de la contraseña:', errorSummary(err));
    return { ok: false, message: GENERIC_ERROR };
  }
}

export async function revisarCorreoNuevoAction(raw: unknown): Promise<ActionResult<EstadoCorreoNuevo>> {
  return sinSesion(async () => revisarCorreoNuevo(deps(), { raw, headers: await headers() }));
}

export async function revisarContrasenaNuevaAction(raw: unknown): Promise<ActionResult<'ok'>> {
  return sinSesion(async () => revisarContrasenaNueva(deps(), { raw, headers: await headers() }));
}

/** Con sesión; también durante el alta (Crea tu cuenta y Decidido 5): allowIncomplete. */
export async function guardarContrasenaAction(raw: unknown): Promise<ActionResult<{ creada: boolean }>> {
  return runAlumnaAction(
    async (alumna) => {
      const sessionId = await alumnaSessionId();
      if (!sessionId) throw new UserFacingError(NO_SE_GUARDO, PASE);
      return guardarContrasena(deps(), { alumnaId: alumna.id, sessionId, enAlta: alumna.firstTime !== null || !alumna.profileComplete, raw });
    },
    { sensitive: true, allowIncomplete: true, allowTextosPendientes: true },
  );
}

export async function pedirCodigoContrasenaAction(): Promise<ActionResult<undefined>> {
  return runAlumnaAction(
    async (alumna) => {
      await pedirCodigoContrasena(deps(), { alumna, headers: await headers() });
      return undefined;
    },
    { sensitive: true },
  );
}

export async function confirmarCodigoContrasenaAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAlumnaAction(
    async (alumna) => {
      const sessionId = await alumnaSessionId();
      if (!sessionId) throw new UserFacingError(NO_SE_GUARDO);
      await confirmarCodigoContrasena(deps(), { alumna, sessionId, raw });
      return undefined;
    },
    { sensitive: true },
  );
}
```

- [ ] **Paso 6: `entryStateAction`.** En `src/app/alumna/_acciones/entrada.ts`: `EntryState` suma `contrasena: 'crear' | 'cambiar' | null` (importar `db`, `alumnaSessionId` y `contrasenaQueSigue`), y:

```ts
export async function entryStateAction(): Promise<EntryState> {
  const alumna = await getAlumna();
  if (!alumna) return null;
  const names = alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name);
  // ¿Le toca la hoja de la contraseña? Solo con el pase que deja entrar con código (Decidido en el plan 3).
  const sessionId = await alumnaSessionId();
  const contrasena = sessionId ? await contrasenaQueSigue(db, { alumnaId: alumna.id, sessionId, enAlta: alumna.firstTime !== null }) : null;
  return { step: alumna.firstTime, email: alumna.email, ...names, terminosAceptados: alumna.terminosAceptados, contrasena };
}
```

  Luego `grep -rn "entryStateAction\|EntryState" src tests` y ajustar quien arme un `EntryState` a mano (pruebas incluidas) con `contrasena: null`.
- [ ] **Paso 7:** `P test tests/alumna-contrasena.test.ts tests/alumna-contrasena-auth.test.ts tests/alumna-auth.test.ts tests/alumna-entry.test.ts tests/alumna-email-change.test.ts` → PASAN. `P exec tsc --noEmit -p .`, `P lint`.
- [ ] **Paso 8:** commit: `git -C <W> add src/lib/alumna/contrasena.ts src/app/alumna/_acciones/contrasena.ts src/app/alumna/_acciones/entrada.ts src/lib/alumna-auth.ts tests/alumna-contrasena.test.ts` (más las pruebas del paso 6) y `git -C <W> commit -m "Alumna: guardar la contraseña con pase, el código de Tu cuenta, los dos pasos de Crea tu cuenta y qué hoja sigue al entrar"`.

## T6 · Pruebas de servidor de la spec §14 (Sonnet, medium · tanda 4)

**Archivos:** `tests/alumna-contrasena.test.ts` (suma casos), nuevo `tests/pg/contrasena.pg.test.ts`. Solo pruebas: **si una falla por el código, no se arregla el código**: se anota y se avisa a la sesión (lo arregla quien hizo la tarea, con su modelo).

Antes de `P test:pg`: que no exista `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acceso-navegador.lock` (si existe, otra tarea tiene el navegador: se escribe lo demás y se corre después).

- [ ] **Paso 1: casos de unidad que faltan** (en `tests/alumna-contrasena.test.ts`, con los ayudantes de la T5), uno por `it`:
  1. `guardarContrasena` con la cuenta en pausa (`active = false` después de entrar): rechaza con `NO_SE_GUARDO`, no escribe fila `credential` y el pase sigue (la transacción se deshizo: `hayPase` da `true`).
  2. El pase de **otra sesión** no sirve: dos sesiones por código; `guardarContrasena` con `sessionId` de la A y `alumnaId` correcto gasta el de la A; luego con el de la B funciona una vez; un pase de la alumna X usado con `alumnaId` de la Y da `PASE`.
  3. El pase vence: `update student_verification set expires_at = now() - interval '1 second'` y `guardarContrasena` da `PASE`.
  4. Google sigue entrando tras crear la contraseña: crear la cuenta con una fila `google` a mano (`providerId: 'google'`, `accountId: 'g-123'`), guardar contraseña y comprobar que siguen las dos filas.
  5. `pedirCodigoContrasena`: el sexto en 15 minutos da el texto de `DEMASIADOS_CODIGOS` y no manda correo; el correo dice «crear» sin contraseña y «cambiar» con contraseña (lee `tiene`).
  6. `confirmarCodigoContrasena`: código mal da el texto de `INVALID_OTP` con campo `otp`; tres mal y el bueno ya no sirve (`TOO_MANY_ATTEMPTS`); vencido (`expires_at` al pasado) da `OTP_EXPIRED`; el undécimo intento de la alumna da el de `TOO_MANY_ATTEMPTS` sin llamar al plugin.
  7. El código de entrar no sirve como código de contraseña y al revés: `askCode` (tipo `sign-in`) y ese número en `confirmarCodigoContrasena` da `INVALID_OTP`; el de `pedirCodigoContrasena` en `/sign-in/email-otp` da 400 `INVALID_OTP`.
  8. `revisarCorreoNuevo`: cuenta nacida por Google sin sesión (fila `student` + fila `google`) y cuenta del estudio (solo fila `student`, sin cuentas) dan `tiene-cuenta`; el sexto del mismo correo da `demasiadas`; con 20 de una IP, el siguiente de otro correo da `demasiadas`.
  9. `revisarContrasenaNueva`: corta da `MUY_CORTA`; `pilates123` da `FILTRADA`; con el límite de IP agotado (31 llamadas) regresa `'ok'` sin llamar al revisor (un `vi.fn` que no se llama).
  10. `guardarContrasena` borra los fallos de entrar de ese correo: cinco fallos en `/sign-in/email`, guardar con el pase, y la siguiente entrada con la contraseña nueva da 200 (necesita `limites` compartidos: crear el `auth` de esa prueba con `createAlumnaAuth(db, { fallos: limites.fallos })`).
- [ ] **Paso 2: Postgres real.** Crear `tests/pg/contrasena.pg.test.ts` con `startRealPostgres()` (como `tests/pg/smoke.pg.test.ts`), `process.env.ALUMNA_HOST = 'reservas.localhost:3000'` en `beforeAll`, `vi.mock('@/lib/email', …)` como en la unidad, y `auth = createAlumnaAuth(ctx.db)`. Casos:
  1. **Dos guardados a la vez con el mismo pase: uno gana.** `Promise.allSettled([guardar(hoy, 'Reformer2026'), guardar(hoy, 'Pilates2027')])`: uno `fulfilled`, otro `rejected` con campo `PASE`; hay **una** fila `credential`.
  2. **Dos sesiones con pase guardan a la vez:** las dos terminan; hay una sola fila `credential`; la segunda contó como cambio (la sesión de la primera quedó cerrada).
  3. **El paso 2 de punta a punta en el servidor:** `revisarCorreoNuevo` → `'libre'`; código `sign-in` → `/sign-in/email-otp` crea la cuenta y deja pase → `guardarContrasena(…, enAlta: true)` → fila `credential` y `/sign-in/email` con la nueva da 200; ningún correo «Creaste…».
  4. **La carrera de §5.4:** la cuenta ya tenía contraseña y otra sesión abierta; el paso 2 entra por código y guarda: queda como cambio, cierra la otra sesión y sale «Cambiaste…».
  5. **Por HTTP, 404:** `/sign-up/email`, `/change-password`, `/set-password`, `/verify-password`, `/email-otp/reset-password`, `/email-otp/request-password-reset`, `/email-otp/check-verification-otp`, `/reset-password`; y `/sign-in/email` **no** da 404.
  6. **La pausa con contraseña correcta** no crea fila en `student_session`.
- [ ] **Paso 3:** `P test tests/alumna-contrasena.test.ts` y `P test:pg tests/pg/contrasena.pg.test.ts` → PASAN. Si una prueba pasa y falla entre corridas, es una falla: se busca la causa.
- [ ] **Paso 4:** `P exec tsc --noEmit -p .`, `P lint`. Commit: `git -C <W> add tests/alumna-contrasena.test.ts tests/pg/contrasena.pg.test.ts` y `git -C <W> commit -m "Pruebas de la contraseña de la alumna: pase, sesiones, límites, carreras y rutas cerradas, también con Postgres"`.

## T7 · Piezas: campo con ojo, hoja de dos campos y la hoja con el teclado (Opus, high · tanda 3)

**Archivos:** nuevos `src/lib/teclado.ts`, `src/components/alumna/use-teclado.ts`, `src/components/alumna/campo-contrasena.tsx`, `src/components/alumna/hoja-contrasena.tsx`, `tests/alumna-campo-contrasena.test.ts`; cambian `src/components/alumna/sheet.tsx`, `src/components/panel/buscar-alumna.tsx`, `src/components/panel/hoja-d33.tsx`, `tests/botones-fijos.test.ts`, `tests/e2e/alumna-helpers.ts` (`conTeclado`); se borra `src/lib/panel/teclado.ts`.

Dibujo: «Para Fable B» y «Ajustes de la aprobación» (`LEEME-PAGINA-1.md`), «3 · La hoja de la contraseña» (`LEEME-PAGINA-2.md`). CSS: `mas-3e-j.css` renglones 5 a 14 (`.gj-pw`, `.gj-ojo`), 44 a 64 (teclado y `gj-rueda`); `mas-3e-i.css` (`gi-kb`, `--ge-kb`, `--ge-raya`). La comprobación visual de estas piezas se hace en T8, T10 y T11 (donde se ven), con estos valores:

| Pieza | Valor (del CSS) |
|---|---|
| Campo con ojo | caja: `padding: 0 4px 0 20px; gap: 4px`; texto `padding: 14px 0`, **16 px**; puntos con `letter-spacing: .12em` solo con algo escrito y oculto; texto a la vista y ejemplo **sin espaciado** (aprobado, «Dos avisos», b); mismo borde, aro de foco (carbón 2 px) y error (tierra 1 px) que `A_INPUT` |
| Ojo | 44 × 44, redondo, color `--l-txt2`; al pasar, fondo `rgba(44,44,44,.06)`; ícono 20 con trazo 1.5; apretado, carbón; `aria-label` «Ver la contraseña» / «Ocultar la contraseña», `aria-pressed` |
| Hoja de dos campos | `gap: 12px` entre piezas; 8 entre rótulo y campo; rótulo «Ya entraste» / «Tu cuenta» (`ET`); ✕ de 44 (40 en computadora); sin ✕ mientras guarda |
| Con teclado (celular) | la hoja sube a `bottom: <teclado>` y su alto máximo es el que deja `mas-3e-i.css` (`calc(100% - var(--ge-kb) - var(--ge-raya,83px))`); se van rótulo y renglón de apoyo; aire 12 bajo el título, 8 entre piezas, 12 abajo; `gj-rueda`: el bloque de campos con `flex: 0 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; gap: 8px`, que esconde por arriba lo que no cabe |
| Altos con teclado (verificar) | «Crea tu contraseña» y paso 2: 336 a 390 × 844 con teclado de 336; paso 1: 266; Entrar: 364; a 360 × 740 con teclado de 291, Entrar llega al tope (338) y esconde 26 px (el rótulo «Tu correo») |

- [ ] **Paso 1: mover `pxDelTeclado`.** `git -C <W> mv src/lib/panel/teclado.ts src/lib/teclado.ts`; en `buscar-alumna.tsx`, `hoja-d33.tsx` y `tests/botones-fijos.test.ts`, el import pasa a `@/lib/teclado`. `P exec tsc --noEmit -p .` y `P test tests/botones-fijos.test.ts` en verde (el panel no cambia en nada que se vea).
- [ ] **Paso 2: el gancho.** Crear `src/components/alumna/use-teclado.ts`:

```ts
'use client';

import { useEffect, useState } from 'react';
import { pxDelTeclado } from '@/lib/teclado';

/** Los px que tapa el teclado del celular mientras está arriba (0 sin él). Escucha `visualViewport`. */
export function useTeclado(activo = true): number {
  const [px, setPx] = useState(0);
  useEffect(() => {
    const v = typeof window === 'undefined' ? null : window.visualViewport;
    if (!activo || !v) {
      setPx(0);
      return;
    }
    const mide = () => setPx(pxDelTeclado());
    mide();
    v.addEventListener('resize', mide);
    v.addEventListener('scroll', mide);
    return () => {
      v.removeEventListener('resize', mide);
      v.removeEventListener('scroll', mide);
    };
  }, [activo]);
  return px;
}
```

- [ ] **Paso 3: `ASheet` con teclado.** En `src/components/alumna/sheet.tsx`, `ASheetProps` suma `teclado?: boolean` («la hoja sube sobre el teclado del celular: acceso, Ajustes de la aprobación»). En `ASheet`: `const kb = useTeclado(open && !!teclado);` y, solo si `kb > 0` y el ancho es de celular (`window.innerWidth < 600`), el `Dialog.Popup` lleva `data-teclado=""` y un estilo con `bottom: kb` y el alto máximo del CSS (`maxHeight: \`calc(100dvh - ${kb}px - <raya>px)\``, con la raya que dice `mas-3e-i.css`; si el valor del dibujo no da los altos de la tabla en las medidas de T8, se ajusta hasta que los dé y se anota). Con `data-teclado`, `padding-bottom: 12px` (`data-teclado:pb-3`). Las piezas que se van con el teclado llevan `in-data-[teclado]:hidden` (rótulo y renglón de apoyo en `ASheetHeader` cuando la hoja lo pide; la liga de abajo de Entrar y del paso 2, en T8 y T9). Sin `teclado`, `ASheet` queda **idéntica** (las fotos de la Red de las demás hojas no deben cambiar).
- [ ] **Paso 4: la prueba de la pieza, que falla.** Crear `tests/alumna-campo-contrasena.test.ts` (`renderToStaticMarkup`, como las demás pruebas de piezas):

```ts
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CampoContrasena } from '@/components/alumna/campo-contrasena';

const html = (p: Partial<Parameters<typeof CampoContrasena>[0]> = {}) =>
  renderToStaticMarkup(<CampoContrasena id="pw" label="Tu contraseña" value="" onChange={() => {}} autoComplete="current-password" ve={false} onVe={() => {}} {...p} />);

describe('CampoContrasena', () => {
  it('oculta, con su autocompletar, tope de 128 y el ojo «Ver la contraseña»', () => {
    const h = html();
    expect(h).toContain('type="password"');
    // React escribe los atributos en minúsculas.
    expect(h).toContain('autocomplete="current-password"');
    expect(h).toContain('maxlength="128"');
    expect(h).toContain('aria-label="Ver la contraseña"');
    expect(h).toContain('aria-pressed="false"');
  });

  it('con el ojo apretado se ve, y el botón dice «Ocultar la contraseña»', () => {
    const h = html({ ve: true });
    expect(h).toContain('type="text"');
    expect(h).toContain('aria-label="Ocultar la contraseña"');
    expect(h).toContain('aria-pressed="true"');
  });

  it('sin `onVe` no hay ojo (el segundo campo)', () => {
    expect(html({ onVe: undefined })).not.toContain('aria-pressed');
  });

  it('con error: campo marcado y el texto ligado', () => {
    const h = html({ error: 'Muy corta: pon 8 caracteres o más.' });
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain('aria-describedby="pw-error"');
    expect(h).toContain('Muy corta: pon 8 caracteres o más.');
  });
});
```

- [ ] **Paso 5:** `P test tests/alumna-campo-contrasena.test.ts` → FALLA.
- [ ] **Paso 6: el campo.** Crear `src/components/alumna/campo-contrasena.tsx`. Estructura (las clases se toman de `A_INPUT` para borde, foco y error, y de la tabla de arriba para lo demás):

```tsx
'use client';

import { Eye, EyeOff } from 'lucide-react';
import type { Ref } from 'react';
import { AFieldError, ALabel } from '@/components/alumna/field';
import { OCULTAR_CONTRASENA, VER_CONTRASENA } from '@/lib/alumna/contrasena-textos';
import { PASSWORD_MAX_LENGTH } from '@/lib/password-rules';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  /** ¿Se ve lo escrito? Un solo ojo puede enseñar los dos campos de la hoja (LEEME, «Para Fable B»). */
  ve: boolean;
  /** Sin esto, el campo no lleva ojo (el segundo de la hoja). */
  onVe?: () => void;
  placeholder?: string;
  error?: string;
  /** Mientras guarda: no se escribe, se ve igual (el dibujo no lo apaga). */
  readOnly?: boolean;
  inputRef?: Ref<HTMLInputElement>;
};

/** El campo de contraseña de la alumna (`gj-pw` de la página 1; `gk-pwc` de la 2 es la misma pieza). */
export function CampoContrasena({ id, label, value, onChange, autoComplete, ve, onVe, placeholder, error, readOnly, inputRef }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ALabel htmlFor={id}>{label}</ALabel>
      <div
        className={cn(
          // El borde, el foco y el error de A_INPUT, sobre la caja (el foco es del campo de adentro).
          'flex h-[54px] w-full min-w-0 items-center gap-1 rounded-full border border-(--a-field) bg-(--a-card) pr-1 pl-5 text-base text-ink transition-[border-color,box-shadow] duration-200 hover:border-ink focus-within:border-ink focus-within:shadow-[0_0_0_2px_var(--ink)] motion-reduce:transition-none',
          error && 'border-em shadow-[0_0_0_1px_var(--em)] focus-within:border-ink focus-within:shadow-[0_0_0_2px_var(--ink)]',
        )}>
        <input
          ref={inputRef}
          id={id}
          type={ve ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          maxLength={PASSWORD_MAX_LENGTH}
          placeholder={placeholder}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn('min-w-0 flex-1 bg-transparent py-3.5 outline-none placeholder:text-ink/60', !ve && 'not-placeholder-shown:tracking-[.12em]')}
        />
        {onVe ? (
          <button
            type="button"
            onClick={onVe}
            aria-label={ve ? OCULTAR_CONTRASENA : VER_CONTRASENA}
            aria-pressed={ve}
            className="grid size-11 shrink-0 place-items-center rounded-full text-(--a-txt2) hover:bg-[rgba(44,44,44,.06)] aria-pressed:text-ink">
            {ve ? <EyeOff aria-hidden className="size-5" strokeWidth={1.5} /> : <Eye aria-hidden className="size-5" strokeWidth={1.5} />}
          </button>
        ) : null}
      </div>
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}
```

  Antes de cerrar: comparar el campo con `AField` de hoy (mismo alto, mismo radio, mismo color de texto y de ejemplo) y con `mas-3e-j.css`; si la variante de Tailwind `not-placeholder-shown:` no existe en la versión del repo, usar `[&:not(:placeholder-shown)]:tracking-[.12em]`.
- [ ] **Paso 7:** `P test tests/alumna-campo-contrasena.test.ts` → PASA.
- [ ] **Paso 8: la hoja de dos campos.** Crear `src/components/alumna/hoja-contrasena.tsx`: el **contenido** de la hoja (no la `ASheet`, que pone quien la usa), una sola pieza para Entrar («Ya entraste») y Tu cuenta («Tu cuenta»):

```tsx
'use client';

import { useRef, useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CampoContrasena } from '@/components/alumna/campo-contrasena';
import { ET } from '@/components/alumna/et';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { EJEMPLO_CONTRASENA, MUY_CORTA, NO_SE_GUARDO, NO_SON_IGUALES, PASE, SE_CIERRAN_OTRAS } from '@/lib/alumna/contrasena-textos';
import { passwordRules } from '@/lib/password-rules';

export type ResultadoGuardar = { ok: true; creada: boolean } | { ok: false; message: string; field?: string };

type Props = {
  rotulo: 'Ya entraste' | 'Tu cuenta';
  modo: 'crear' | 'cambiar';
  /** Para el gestor de contraseñas: guarda la pareja correo y contraseña. */
  email: string;
  onGuardar: (password: string) => Promise<ResultadoGuardar>;
  onListo: (creada: boolean) => void;
  /** Mientras guarda, la ASheet de quien la usa no se deja cerrar (su `onClose` contesta `false`) y la ✕ se va. */
  onGuardando: (guardando: boolean) => void;
  /** El pase venció o se perdió (Decidido 7): quien la usa decide (Tu cuenta: al código; Entrar: pasa `vencido`, T12). */
  onPaseVencido: () => void;
  /**
   * Decidido 5: llega con la contraseña del paso 2 en los dos campos y su error: bajo el botón (no se guardó, sin
   * internet) o bajo el primero (`campo: 'p1'`: corta o muy conocida, Decidido en el plan 6).
   */
  inicial?: { password: string; error: string; campo?: 'p1' | 'boton' };
};

type Falla = { campo: 'p1' | 'p2' | 'boton'; texto: string } | null;

export function HojaContrasena({ rotulo, modo, email, onGuardar, onListo, onGuardando, onPaseVencido, inicial }: Props) {
  const [p1, setP1] = useState(inicial?.password ?? '');
  const [p2, setP2] = useState(inicial?.password ?? '');
  const [ve, setVe] = useState(false);
  const [error, setError] = useState<Falla>(inicial ? { campo: inicial.campo ?? 'boton', texto: inicial.error } : null);
  const [guardando, setGuardando] = useState(false);
  const primero = useRef<HTMLInputElement>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    if (!passwordRules(p1).ok) return setError({ campo: 'p1', texto: MUY_CORTA });
    if (p1 !== p2) return setError({ campo: 'p2', texto: NO_SON_IGUALES });
    setError(null);
    setGuardando(true);
    onGuardando(true);
    try {
      const r = await onGuardar(p1);
      if (r.ok) return onListo(r.creada);
      if (r.field === PASE) return onPaseVencido();
      if (r.field === 'password') setError({ campo: 'p1', texto: r.message });
      else setError({ campo: 'boton', texto: NO_SE_GUARDO });
    } catch {
      setError({ campo: 'boton', texto: ALUMNA_NETWORK_ERROR });
    } finally {
      setGuardando(false);
      onGuardando(false);
    }
  }

  const titulo = modo === 'crear' ? <>Crea tu <em>contraseña.</em></> : <>Tu contraseña <em>nueva.</em></>;
  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-3">
      <ASheetHeader
        step={<p className={ET}>{rotulo}</p>}
        title={titulo}
        // Solo si ya tenía; con error se va (D-54 y «Para Fable B»).
        lead={modo === 'cambiar' && !error ? SE_CIERRAN_OTRAS : undefined}
        // La ✕ la da la ASheet de quien la usa (su `onClose`); mientras guarda no sale.
        sinCerrar={guardando}
      />
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <CampoContrasena id="contrasena-nueva" label="Contraseña nueva" value={p1} onChange={setP1} autoComplete="new-password" placeholder={EJEMPLO_CONTRASENA}
        ve={ve} onVe={() => setVe((v) => !v)} error={error?.campo === 'p1' ? error.texto : undefined} readOnly={guardando} inputRef={primero} />
      <CampoContrasena id="contrasena-otra" label="Escríbela otra vez" value={p2} onChange={setP2} autoComplete="new-password"
        ve={ve} error={error?.campo === 'p2' ? error.texto : undefined} readOnly={guardando} />
      <AButton type="submit" block loading={guardando} failed={error?.campo === 'boton'}>
        {guardando ? 'Guardando…' : 'Guardar contraseña'}
      </AButton>
      {error?.campo === 'boton' ? (
        error.texto === ALUMNA_NETWORK_ERROR ? <ASinInternet id="contrasena-falla" /> : <AButtonError id="contrasena-falla">{error.texto}</AButtonError>
      ) : null}
    </form>
  );
}
```

  Lo que se mira en la app antes de cerrar este paso: la ✕ sale de `useSheet()` (la `onClose` de la `ASheet`), no de la cabecera; si las fotos `k-con-*` y `j-cre-*` traen el renglón «Se cerrará tu sesión…» a todo lo ancho bajo el título en celular, se suma `leadAncho` (pieza de hoy, `sheet.tsx` renglón ~218), y si no, no; con error el renglón de apoyo se va (D-54). El orden y los textos se comparan con `PINTA.gjcre` (`mas-3e-j.js`, renglones ~150 a 170) y `PINTA.gkcon` (`k-2-pantallas.js`, 156 a 173): **ahí manda el dibujo**.
- [ ] **Paso 9: el teclado en las pruebas** (lo usan las fotos de T8 a T12 y la T14). En `tests/e2e/alumna-helpers.ts`, junto a `pedirCodigo`:

```ts
/**
 * Simula el teclado del celular: achica `visualViewport` y avisa con `resize`, que es lo que escucha `useTeclado`
 * (Decidido en el plan 14). 336 a 390 × 844 y 291 a 360 × 740, como los dibujos.
 */
export async function conTeclado(page: Page, px: number) {
  await page.evaluate((alto) => {
    const v = window.visualViewport;
    if (!v) throw new Error('Sin visualViewport');
    const h = window.innerHeight - alto;
    Object.defineProperty(v, 'height', { configurable: true, get: () => h });
    v.dispatchEvent(new Event('resize'));
  }, px);
}
```

  Antes, leer `src/lib/teclado.ts` (`pxDelTeclado`): si mide también con `offsetTop` u otra cosa, la simulación la pone igual.
- [ ] **Paso 10:** `P exec tsc --noEmit -p .`, `P lint`, `P test tests/alumna-campo-contrasena.test.ts tests/botones-fijos.test.ts`. Commit: `git -C <W> add tests/e2e/alumna-helpers.ts src/lib/teclado.ts src/lib/panel/teclado.ts src/components/alumna/use-teclado.ts src/components/alumna/campo-contrasena.tsx src/components/alumna/hoja-contrasena.tsx src/components/alumna/sheet.tsx src/components/panel/buscar-alumna.tsx src/components/panel/hoja-d33.tsx tests/botones-fijos.test.ts tests/alumna-campo-contrasena.test.ts` y `git -C <W> commit -m "Alumna: campo de contraseña con ojo, la hoja de dos campos y la hoja que sube sobre el teclado"`.

## T8 · Entrar, con y sin Google (Opus, high · tanda 4)

**Archivos:** `src/app/alumna/entrar/email-step.tsx` (se reescribe), `src/app/alumna/entrar/entrar-flow.tsx` (props nuevas); provisional `tests/e2e/zz-fotos-acceso-t8.alumna.ts`.

Dibujo: `j-ent-*` (página 1, «Vuelta 3» punto 1 y «Ajustes de la aprobación») y `j-sgo-*` («Faltaban», 6). Fuente: `PINTA.gjent` y `filaJ` en `mas-3e-j.js` (orden y textos de cada estado), `mas-3e-j.css`.

**Lo que se pinta, en orden** (a 12 px; `.gj-ent .hoja{gap:12px}`): título «Qué gusto *verte.*» con ✕, **sin** renglón de apoyo y **sin** «o»; la nota de pausa (si toca) arriba del correo; «Tu correo» (`AField`, `type="email"`, `autoComplete="username"`); «Tu contraseña» (`CampoContrasena`, `current-password`, ojo, sin ejemplo); la liga **«<i>¿Sin contraseña?</i> Entra con un código»** (un solo botón, 14 px, a la izquierda, `margin-top: -12px`; la parte en cursiva con peso 400 y `--l-txt2`); el renglón `display:flex; gap:12px` con «Entrar» (`flex:1`, `padding-inline:16`) y la pastilla de Google (`padding-inline:18`, `gap:8`, logo y «Google», `aria-label` «Entrar con Google», 111 × 49 a 390, ancho fijo); al final «<i>¿Primera vez?</i> **Crea tu cuenta**» (`margin-top:-10px; margin-bottom:-12px`). Entra con `gj-abre` (260 ms, 6 px, `cubic-bezier(.2,.7,.2,1)`).

**Sin Google** (`google` falso o `inApp`): la pastilla no sale y «Entrar» toma el renglón (350 a 390, 320 a 360, 448 en la ventana de 520; alto 49); nada más se mueve.

**Estados** (los de `OPC.gjent` y `OPC.gjlcod`): escribiendo y ojo; «Entrando…» (todo apagado); «Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?» con los dos campos en tierra, pegado a la liga (orden exacto de `PINTA.gjent`); «Escribe tu contraseña o entra con un código.» bajo la contraseña; «Escribe tu correo y te mandamos el código.» bajo el correo (al tocar la liga sin correo); «Enviando tu código…» en lugar de la liga (`gj-env`: `gap:8px; min-height:44px`, giro de 14), lo demás apagado; Google con giro de 18 y «Entrar» apagado, y su falla bajo el renglón; intentos: la nota con reloj «Van varios intentos. Espera 15 minutos o entra con un código.» con «Entrar» y Google apagados y la liga viva (Decidido en el plan 10); pausa (la nota de arriba del correo, con el texto corto de la T3); sin internet al entrar, bajo el renglón; servidor, el aviso de hoy arriba del campo; **el código de la liga no salió** (`j-lcod`): la hoja como estaba (liga, «Entrar» y Google vivos, ningún campo en tierra) y el error **pegado a la liga**, entre ella y el renglón de «Entrar» (`campo-m`, en tierra con el círculo con «i»; la liga conserva su `margin: -12px 0`, el error empieza donde acaba su área de toque de 44 y deja 12 hasta «Entrar»), con `DEMASIADOS_CODIGOS`, `ALUMNA_NETWORK_ERROR` o `SERVER_ERROR`; con la cuenta en pausa, la nota de arriba del correo, no un error junto a la liga.

**Valores que se miden** (comprobación visual): alto de la hoja 418 a 390 × 844 (49.5 %) y a 360 × 740 (56.4 %); la más alta (intentos o pausa) 502; ventana de 520: 426 a 768, 422 en computadora; con teclado 364 a 390 × 844 (teclado 336) y, a 360 × 740 (teclado 291), tope 338 con 26 px escondidos (el rótulo «Tu correo»), sin la liga de abajo; anchos del renglón (Entrar 227 y Google 111 a 390; 197 y 111 a 360); aire de 12 entre piezas; `j-lcod`: hoja de **469** (55.5 % a 390 × 844, 63.3 % a 360 × 740; el error en dos renglones), ventana de **457** a 768 y **453** en computadora (un renglón); con la pausa (texto corto), **502** en celular (la ventana se mide contra la foto `j-ent` de la pausa).

- [ ] **Paso 1:** leer `email-step.tsx` y `entrar-flow.tsx` enteros (166 y 136 renglones) y `PINTA.gjent`/`filaJ`/`ligaJ` de `mas-3e-j.js` (renglones 47 y 77 a 115).
- [ ] **Paso 2: reescribir `email-step.tsx`** con lo de arriba. Lógica:
  - Estado: `correo`, `contrasena`, `ve`, `ocupado: 'entrar' | 'codigo' | 'google' | null`, `campoError: { campo: 'correo' | 'contrasena'; texto } | null`, `noCoinciden: boolean`, `intentos: boolean`, `nota` (pausa o servidor, como hoy), `falla` (sin internet o Google, como hoy).
  - «Entrar» (submit, también con Enter): correo incompleto → `CORREO_INCOMPLETO` bajo el correo; sin contraseña → `SIN_CONTRASENA` bajo la contraseña (Decidido en el plan 9). Si no, `alumnaAuthClient.signIn.email({ email, password })`:
    - `error.code === 'INVALID_EMAIL_OR_PASSWORD'` (o 401) → `noCoinciden` (los dos campos con `aria-invalid`, el texto pegado a la liga); la contraseña **no se borra**.
    - 429 (`DEMASIADOS_INTENTOS` o el límite por minuto) → `intentos` hasta que cambie el correo.
    - `CUENTA_DESACTIVADA` → la nota de pausa (`ACCOUNT_PAUSED`, ya con el texto corto, con «Escribir por WhatsApp»).
    - con estado ≥ 500 → el aviso de servidor de hoy; sin estado → sin internet bajo el renglón.
    - sin error → `onEntered()` (nueva prop) y `EntrarFlow` hace `advance()`.
  - La liga: sin correo → `SIN_CORREO_PARA_CODIGO` bajo el correo; incompleto → `CORREO_INCOMPLETO`; si no, lo de hoy de «Enviarme un código» (mismo `sendVerificationOtp`, mismos errores con `authMessage` y la pausa), mostrando «Enviando tu código…» en su lugar. Al tocarla, `(document.activeElement as HTMLElement | null)?.blur()`: el teclado baja y, si el envío falla, no vuelve a subir. Si falla (`j-lcod`): `CUENTA_DESACTIVADA` → la nota de pausa arriba del correo; cualquier otro → su texto (`authMessage`, o `ALUMNA_NETWORK_ERROR` sin respuesta) en el error pegado a la liga, con `aria-describedby` de la liga hacia él (Decidido en el plan 8). El error se quita al volver a tocar la liga o al cambiar el correo.
  - «Crea tu cuenta» → `onCrear(correo)` (nueva prop); `EntrarFlow` cambia a la vista `{ kind: 'crear', email }` que pinta la T9.
  - `ASheet` de Entrar con `teclado`: la liga de abajo lleva `in-data-[teclado]:hidden`; el bloque de campos va dentro del contenedor `gj-rueda` (ver T7).
- [ ] **Paso 2b: el ayudante que entra.** En `tests/e2e/alumna-helpers.ts`, `pedirCodigo` (renglón 31) pasa a `await page.getByRole('button', { name: /Entra con un código$/ }).click();`. Va en el mismo commit que la liga: `alumna.setup.ts` entra con él y, sin el cambio, ninguna prueba del navegador puede entrar.
- [ ] **Paso 3:** `entrar-flow.tsx`: las props `onEntered={advance}` y `onCrear={(email) => setView({ kind: 'crear', email })}`; el tipo `View` suma `{ kind: 'crear'; email: string }` (sin pintar hasta T9).
- [ ] **Paso 4: comprobación visual** («Cómo se cierra cada tarea de pantalla»): `zz-fotos-acceso-t8.alumna.ts` con `j-ent-<390|360|768|1280>-<vacio|escribe|ve|carga|mal|sinpass|sincorreo|envia|goo|goofalla|muchos|pausa|sinred>` y `j-sgo-<390|360|1280>`, más `j-lcod-<390|360|768|1280>-<muchos|sinred|servidor|pausa>` (muchos: seis pedidos del mismo correo; sin internet: `context.setOffline(true)` antes de tocar; servidor: `page.route` a la petición del código con 500; pausa: una cuenta sembrada en pausa). Para «sin Google»: un `page.route` que no se puede usar aquí (Google se decide en el servidor): se saca con la vista de dentro de Instagram (`inApp`, con el `userAgent` de Instagram y «quedarse aquí», como hacen hoy las pruebas de `in-app-step`), y se anota que es el mismo renglón que con Google apagado. Comparar con `D\pagina-1\shots\a\` y medir la tabla de arriba.
- [ ] **Paso 5:** `P exec tsc --noEmit -p .`, `P lint`. Las pruebas de `entrar.alumna.ts` que hoy buscan «Enviarme un código» van a fallar: las cambia la T13 (no se tocan aquí). Commit sin el `zz`: `git -C <W> add src/app/alumna/entrar/email-step.tsx src/app/alumna/entrar/entrar-flow.tsx tests/e2e/alumna-helpers.ts` y `git -C <W> commit -m "Entrar: correo y contraseña, la liga del código, Google en pastilla y sin Google a todo lo ancho"`.

## T9 · Crea tu cuenta en dos pasos y el guardado tras el código (Opus, high · tanda 5)

**Archivos:** nuevo `src/app/alumna/entrar/crear-cuenta-step.tsx`; cambia `src/app/alumna/entrar/entrar-flow.tsx`; provisional `tests/e2e/zz-fotos-acceso-t9.alumna.ts`.

Dibujo: `j-cta-*` («Vuelta 3», punto 2), `j-lim-*` y `j-sgo-*` («Faltaban», 4 y 6), y `j-cre-*` con «No tenía contraseña» + «No se pudo guardar» / «Sin internet» (Decidido 5). Fuente: `PINTA.gjcta` y `PINTA.gjlim` en `mas-3e-j.js`.

**Paso 1 de la hoja:** «Crea tu *cuenta.*» con ✕; «Tu correo»; el renglón «Continuar» + pastilla (`aria-label` «Crear mi cuenta con Google»); «<i>¿Ya tienes cuenta?</i> **Entra**» (regresa a Entrar con el correo). «Continuar» → «Revisando…» y Google apagado → `revisarCorreoNuevoAction({ email })`:
- `libre` → paso 2.
- `tiene-cuenta` → bajo el campo, en tierra y solo: «Ese correo ya tiene cuenta. **Entrar**» (`YA_TIENE_CUENTA` + botón-liga «Entrar» que lleva a Entrar con el correo puesto).
- `en-pausa` → la nota de pausa de hoy arriba del correo.
- campo `email` → `CORREO_INCOMPLETO` bajo el campo.
- `demasiadas` → **nota con reloj** `LIMITE_CREAR` («Van varios intentos. Espera 15 minutos.») entre el renglón y la liga; el campo **no** se pinta de tierra y conserva el correo; «Continuar» y Google apagados; la liga «Entra» viva (`j-lim-*`). Se quita si cambia el correo.
- sin respuesta → sin internet bajo el renglón. Otro error → el aviso de servidor de hoy.

**Paso 2:** «Crea tu *contraseña.*» con ✕; el correo oculto `autocomplete="username"`; «Tu contraseña» (ejemplo «8 caracteres o más», ojo que enseña las dos) y «Escríbela otra vez»; «Crear mi cuenta» a todo lo ancho, sin Google; abajo el correo en gris y «Cambiar» (con puntos suspensivos si no cabe). «Cambiar» regresa al paso 1 con el correo puesto y enfocado, y **borra** las dos contraseñas (Decidido 11). «Crear mi cuenta»: corta → `MUY_CORTA` bajo el primero; distintas → `NO_SON_IGUALES` bajo el segundo (solo ese marcado); `revisarContrasenaNuevaAction` → campo `password` → su texto bajo el primero; cualquier otra respuesta sigue (Decidido en el plan 5); luego `sendVerificationOtp` (tipo `sign-in`) con «Enviando tu código…» en el botón; sus errores bajo el botón (Decidido en el plan 8); si sale, `onSent(email)` y la contraseña se guarda en una **referencia** de `EntrarFlow` (`pendiente.current = password`; Decidido en el plan 19).

**Tras el código** (en `EntrarFlow`, cuando el paso del código entra y `pendiente.current` tiene algo): el paso del código sigue en «Entrando…» mientras `guardarContrasenaAction({ password })`:
- bien → `pendiente.current = null` y `advance()` (alta), sin aviso (Decidido en el plan 7).
- campo `password` (corta o muy conocida) → vista `{ kind: 'contrasena', modo: 'crear', despues: 'alta', inicial: { password, error: <el message de la acción>, campo: 'p1' } }` (Decidido en el plan 6; la hoja pinta el error bajo el primer campo).
- sin internet o servidor → **un** reintento; si vuelve a fallar → la misma vista con `inicial: { password, error: NO_SE_GUARDO }` (o `ALUMNA_NETWORK_ERROR` si fue sin internet), los dos campos llenos (Decidido 5).
- En esa hoja, guardar o cerrar con la ✕ → `pendiente.current = null` y `advance()`.
- Si el paso del código regresa sin entrar, `pendiente.current` se queda hasta que ella regrese al paso 1 («Cambiar» la borra) o cierre la hoja.

La vista `{ kind: 'contrasena' }` la pinta la T10 (aquí se deja el tipo y la llamada); la T9 y la T10 se comparan juntas en C2.

**Valores que se miden:** paso 1: 286 (con «ya tiene cuenta» 314, pausa 370, límite **349** a 390 y a 360), con teclado 266 (límite 325, cabe sin rodar, se queda la liga de abajo); ventana de 520: 294 a 768, 290 en computadora (límite 357 y 353); paso 2: 390 (46.2 % a 390, 52.7 % a 360), sin internet 435, con teclado 336, sin la liga de abajo; ventana 398 / 394; sin Google, «Continuar» a todo lo ancho (350 a 390).

- [ ] **Paso 1:** leer `PINTA.gjcta` y `PINTA.gjlim` (`mas-3e-j.js`) y el paso del código (`code-step.tsx`, 191 renglones: cómo avisa que entró y si puede esperar a una promesa con «Entrando…»).
- [ ] **Paso 2:** crear `crear-cuenta-step.tsx` con los dos pasos de arriba (un componente, `paso: 1 | 2` en su estado; la hoja es la misma `ASheet` de `EntrarFlow`, con `teclado`).
- [ ] **Paso 3:** `entrar-flow.tsx`: pintar `view.kind === 'crear'`, la referencia `pendiente`, el guardado tras el código con su reintento y la vista `contrasena` con `inicial` (Decidido 5). Si `code-step.tsx` no deja esperar una promesa antes de soltar «Entrando…», se le suma una prop (`alEntrar?: () => Promise<void>`) sin cambiar lo que pinta.
- [ ] **Paso 4: comprobación visual:** `j-cta-<390|360|768|1280>-<vacio|escribe1|revisa|yatiene|malcorreo|pausa|sinred|p2|escribe|ve|corta|filtrada|distinta|envia|sinred2|vuelve>`, `j-lim-<390|360|768|1280>-<sin|con>` (con = teclado) y `j-sgo` del paso 1. Para `j-lim`: 6 «Continuar» seguidos con el mismo correo desde la prueba (el límite de pruebas por IP es 200; el de correo es 5). Comparar con `D\pagina-1\shots\a\` y medir la tabla.
- [ ] **Paso 5:** `P exec tsc --noEmit -p .`, `P lint`. Commit (sin `zz`): `git -C <W> add src/app/alumna/entrar/crear-cuenta-step.tsx src/app/alumna/entrar/entrar-flow.tsx` (y `code-step.tsx` si cambió) y `git -C <W> commit -m "Crea tu cuenta en dos pasos: correo con su revisión y límite, la contraseña dos veces y el guardado tras el código"`.

## T10 · «Crea tu contraseña» / «Tu contraseña nueva» tras el código, y el aviso (Opus, high · tanda 5, después de T9)

> **Cambió (2026-12-16, el fondo de «Ya entraste», opción A aprobada; `research\revisiones\acceso-fondo-ya-entraste-plan.md`):** la hoja de quien entra con el código ya no es una vista de `EntrarFlow`. Entrar va a donde iba; `contrasenaQueSigue` deja la marca `ya-entraste:<sesión>` y el armazón (`(app)/layout.tsx`) pinta `src/components/alumna/hoja-ya-entraste.tsx` sobre esa página. El «Listo» sale ahí sin recargar (`avisarAhora` en `aviso-al-volver.tsx`). En `EntrarFlow` la vista `contrasena` queda solo para la hoja del alta (Decidido 5), sin `despues` ni `modo`. Spec §5.5.

**Archivos:** `src/app/alumna/entrar/entrar-flow.tsx`, `src/components/alumna/aviso-tras-textos.tsx`, `src/app/alumna/(app)/layout.tsx`; provisional `tests/e2e/zz-fotos-acceso-t10.alumna.ts`.

Dibujo: `j-cre-*` («Para Fable B», «Vuelta 3» y «Ajustes de la aprobación»: el aviso blanco con palomita `ge-pal`, la hoja con teclado). Fuente: `PINTA.gjcre` en `mas-3e-j.js`; el aviso, `mas-3e-j.css` (`ge-pal`) y la regla única de la 4c (`tests/e2e/alumna-helpers.ts`, renglón ~434).

**Cómo queda `EntrarFlow`:**

```ts
type View =
  | { kind: 'correo' }
  | { kind: 'codigo' }
  | { kind: 'crear'; email: string }
  | {
      kind: 'contrasena';
      modo: 'crear' | 'cambiar';
      /** 'ir': tras guardar o cerrar, a donde iba. 'alta': la hoja de Decidido 5, sigue el alta. */
      despues: 'ir' | 'alta';
      inicial?: { password: string; error: string; campo?: 'p1' | 'boton' };
    }
  | { kind: 'paso'; step: FirstTimeStep };
```

- `advance()`: tras `entryStateAction()`, **antes** de mirar `state.step`: `if (state.contrasena && !state.step) return setView({ kind: 'contrasena', modo: state.contrasena, despues: 'ir' });` (con alta pendiente el servidor ya regresa `null`: Decidido 3).
- La vista `contrasena` pinta `<HojaContrasena rotulo="Ya entraste" modo={…} email={email} inicial={view.inicial} onGuardar={(p) => guardarContrasenaAction({ password: p }).then(aResultado)} onListo={…} onGuardando={setGuardando} onPaseVencido={…} />` (`aResultado` pasa el `ActionResult` de la acción a `ResultadoGuardar`; sin respuesta, lanza, y la hoja pone sin internet).
- `onListo(creada)`: con `despues: 'ir'`, `dejarAviso(creada ? LISTO_CREADA : LISTO_CAMBIADA, AVISO_CONTRASENA)` y `go(next)`; con `despues: 'alta'`, `pendiente.current = null` y `advance()` (sin aviso: Decidido en el plan 7).
- `close()`: en la vista `contrasena`, mientras guarda `return false`; con `despues: 'alta'`, `pendiente.current = null; void advance(); return false`; con `despues: 'ir'`, `go(next)` **sin** volver a `advance()` (con «Tu contraseña nueva» el pase sigue vivo y la hoja saldría otra vez).
- `onPaseVencido` en Entrar: lo programa la **T12**, justo después de esta tarea (Decidido en el plan 18). Aquí queda vacío (la hoja se queda abierta como está).
- La vista `contrasena` de la T9 (Decidido 5) usa `despues: 'alta'` e `inicial`.

**El aviso al llegar:** en `aviso-tras-textos.tsx`, se saca la parte que no es de los textos a `AvisoAlLlegar({ clave, centrado, marca })` (la misma lógica: `useAvisoAlVolver`, `columnaVisible`, el observador, el portal). `AvisoTrasTextos` queda como `<AvisoAlLlegar clave={AVISO_TEXTOS} centrado marca="textos" />` y pinta **exactamente** lo de hoy (con su `data-aviso-textos`; `marca` solo pone ese atributo). En `(app)/layout.tsx`, junto a `<AvisoTrasTextos />` (renglón 91): `<AvisoAlLlegar clave={AVISO_CONTRASENA} />` (sin `centrado`: es el `ge-pal`, Decidido en el plan 12). Antes de cerrar: `grep -rn "AvisoTrasTextos\|data-aviso-textos" src tests` y que todo lo de los textos siga igual.

**Valores que se miden:** la hoja 394 a 390 (crear) y la de cambiar con su renglón; con teclado 336 a 390 × 844 y, a 360 × 740, «Guardar contraseña» entero sobre el teclado; ventana 402 / 398; el aviso con la regla única de la 4c (arriba y al centro, palomita, a 16 de arriba en celular, a 20 en computadora).

- [ ] **Paso 1:** leer `PINTA.gjcre` (`mas-3e-j.js`) y las fotos `j-cre-*` (con `--sin` y `--olvido`).
- [ ] **Paso 2:** el `View`, `advance`, `close` y la vista `contrasena` como arriba.
- [ ] **Paso 3:** `AvisoAlLlegar` y el armazón.
- [ ] **Paso 4: comprobación visual:** `j-cre-<390|360|768|1280>-<sin|olvido>-<vacio|escribe|ve|corta|filtrada|distinta|guardando|nose|sinred|teclado>` y el aviso `j-cre-<ancho>-<sin|olvido>-listo` sobre el Horario. Para `sin`: `acceso-sin@prueba.mx` (sin contraseña y sin `password_offered_at`, sembrada por la T13a; la hoja sale una sola vez por cuenta: el `zz` saca todos los anchos de `sin` en la misma visita, cambiando el tamaño de la ventana, o vuelve a dejar `password_offered_at` vacío con `P exec tsx scripts/e2e-prepare.ts` entre corridas). Para `olvido`: `acceso-con@prueba.mx`. Comparar y medir.
- [ ] **Paso 5:** `P exec tsc --noEmit -p .`, `P lint`, `P test tests/alumna-entry.test.ts`. Commit (sin `zz`): `git -C <W> add src/app/alumna/entrar/entrar-flow.tsx src/components/alumna/aviso-tras-textos.tsx "src/app/alumna/(app)/layout.tsx"` y `git -C <W> commit -m "Entrar: «Crea tu contraseña» o «Tu contraseña nueva» tras el código, y el aviso «Listo» en la página a la que iba"`.
- [ ] **Paso 6:** al terminar T9 y T10, **C2** (T15).

## T11 · Tu cuenta › Contraseña (Opus, high · tanda 4)

**Archivos:** nuevos `src/components/alumna/paso-codigo.tsx`, `src/components/alumna/cuenta/contrasena.tsx`; cambian `src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx`, `src/app/alumna/(app)/cuenta/page.tsx`, `src/lib/alumna/menu.ts`, `src/components/alumna/cuenta/mosaico.tsx`, `tests/alumna-menu.test.ts`; provisional `tests/e2e/zz-fotos-acceso-t11.alumna.ts`.

Dibujo: página 2 (`k-cta-*`, `k-con-*`, «Vuelta 2»: renglón, mosaico de cuatro, «Enviando tu código…», la hoja del código sin «Escribir otro correo», la de la contraseña con «Tu cuenta», el teclado) y «Faltaban» (`j-pas-*`: pase vencido; `j-cod-*`: no salió el código). Fuente: `k-2-pantallas.js` (`PINTA.gkcta`, `PINTA.gkcon`), `mas-3e-k.css`; `mas-3e-j.js` (`PINTA.gjpas`, `PINTA.gjcod`).

**Valores que se miden:** el renglón 72 de alto y 316 de ancho a 390; el giro de 18 con «Enviando tu código…» en el detalle; las tarjetas del mosaico 208 × 121 a 1024, 233 × 102 a 1280 y 273 × 95 a 1440, cuatro en una fila; la hoja del código 268 a 390 (286 con un error), `j-cod` **310** en celular y ventana de **294** a 768 y **298** en computadora; la hoja de la contraseña con «Se cerrará tu sesión…» (y con teclado, 336).

- [ ] **Paso 1: el menú.** En `src/lib/alumna/menu.ts`, el renglón `contrasena` en el grupo «Tú», entre Mis datos y Avisos (orden 15), ícono `LockKeyhole`, título «Contraseña», **sin** `href` (abre la hoja) y con el detalle lo da la página. En computadora, primera tarjeta del mosaico: cuatro en una fila (Contraseña, Avisos, Escríbenos, Términos y privacidad). Antes, `grep -n "MENU\|menuGroups\|desktopMenu\|mosaicoFilas" src/lib/alumna/menu.ts src/app/alumna/\(app\)/cuenta/page.tsx src/components/alumna/cuenta/mosaico.tsx` y leer cómo se pinta un renglón con `href`; el de contraseña se pinta con el mismo renglón, como botón. En `tests/alumna-menu.test.ts`: el orden del grupo «Tú» y la fila del mosaico (primero que falle, luego el cambio).
- [ ] **Paso 2: `PasoCodigo`, sacado de Mis datos sin cambiarla.** Mover `PasoCodigo` (`hoja-correo.tsx`, renglones 131 a ~310) a `src/components/alumna/paso-codigo.tsx` con estas props, y que `hoja-correo.tsx` la use con lo de hoy:

```ts
export type PasoCodigoProps = {
  /** «Mis datos» o «Tu cuenta». */
  rotulo: string;
  /** El título tal cual el dibujo de cada hoja (Mis datos: «Escribe tu código.»). */
  titulo: ReactNode;
  /** A dónde se mandó (el «Lo mandamos a…»). */
  correo: string;
  confirmar: (otp: string) => Promise<ActionResult<unknown> | null>;
  reenviar: () => Promise<ActionResult<unknown> | null>;
  onListo: () => void;
  /** Solo Mis datos: «Escribir otro correo». Sin esto no sale (Tu cuenta, `k-cta`). */
  onOtroCorreo?: () => void;
  /** Solo Mis datos: lo que va junto al error (el «Escríbenos» de un correo tomado). */
  extra?: (mensaje: string) => ReactNode;
  /**
   * Cómo empieza: 'enviado' (lo de hoy); 'reenviado' (`j-pas`: «Te mandamos otro. Búscalo en Spam.» y «Reenviar en 0:21»);
   * o `{ falla }` (`j-cod`: sin renglón de apoyo, casillas vacías en tierra con la primera enfocada, el error pegado a
   * las casillas y «Enviarme otro código» ya disponible).
   */
  inicio?: 'enviado' | 'reenviado' | { falla: string };
};
```

  Lo de Mis datos (`confirmEmailChangeAction`, `requestEmailChangeAction`, `EMAIL_TAKEN`, `waTomado`) se queda en `hoja-correo.tsx` y entra por `confirmar`, `reenviar`, `onListo` y `extra`. **Las fotos de Mis datos no deben cambiar**: `P fotos` de las de `capturas-2f` que toman la hoja del correo, antes y después, y que salgan iguales; `datos.alumna.ts` y `casos-2f.alumna.ts` en verde (se corren en la T13 o al final de esta tarea, en fila con el navegador).
- [ ] **Paso 3: la pieza de Tu cuenta.** Crear `src/components/alumna/cuenta/contrasena.tsx` (cliente): el renglón (y la tarjeta en computadora) con su detalle «Crear una» / «Cambiarla» y la hoja (`ASheet` con `teclado`), con este flujo:
  - Tocar → el detalle dice «Enviando tu código…» con el giro de 18 y `aria-busy` → `pedirCodigoContrasenaAction()`. Bien → la hoja en `PasoCodigo` (`rotulo="Tu cuenta"`, `inicio: 'enviado'`). Falla (sin respuesta → `ALUMNA_NETWORK_ERROR`; `ok: false` → su `message`) → la hoja igual, con `inicio: { falla }` (`j-cod-*`, Decidido 8), y el renglón vuelve a su detalle.
  - `confirmar` = `confirmarCodigoContrasenaAction({ otp })`; `reenviar` = `pedirCodigoContrasenaAction()`; `onListo` → la misma hoja pasa a `HojaContrasena` (`rotulo="Tu cuenta"`, `modo` según el detalle).
  - `onListo(creada)` de la contraseña → la hoja baja, `AvisoListo` de la página con `LISTO_CREADA` o `LISTO_CAMBIADA` y `router.refresh()` (el detalle pasa a «Cambiarla»).
  - `onPaseVencido` → `pedirCodigoContrasenaAction()` y la hoja regresa a `PasoCodigo` con `inicio: 'reenviado'` (`j-pas-*`); si no sale, con `inicio: { falla }`. Con el código bien, la hoja de la contraseña **vacía**.
  - La ✕ (en el código o en la contraseña) cierra y deja Tu cuenta como estaba; mientras guarda, no se cierra (`onGuardando`).
- [ ] **Paso 4: la página.** En `cuenta/page.tsx` (servidor): `const tiene = await tieneContrasena(db, alumna.id);` y la pieza recibe `tiene`. Lee `getAlumna()` como hoy.
- [ ] **Paso 5: comprobación visual:** `k-cta-<390|360|768|1024|1280|1440>-<base|enviando|codigo|teclado>`, `k-con-<ancho>-[cual=cambiar-]pasa=<vacio|escribe|corta|filtrada|distinta|guardando|nose|sinred|listo>`, `j-pas-<390|768|1280>` y `j-cod-<390|768|1280>-<muchos|sinred|servidor>` (el de muchos con seis pedidos seguidos; sin internet con `context.setOffline(true)` antes de tocar; servidor con `page.route` a la acción que regrese 500). Para `j-pas`: la acción de guardar con el pase ya vencido (el `zz` borra el pase con el ayudante de base de `tests/e2e/helpers.ts`, si lo hay; si no, se saca con un `page.route` que responda el error de campo `PASE` y se anota). Comparar y medir.
- [ ] **Paso 6:** `P exec tsc --noEmit -p .`, `P lint`, `P test tests/alumna-menu.test.ts`. Commit (sin `zz`): `git -C <W> add src/components/alumna/paso-codigo.tsx src/components/alumna/cuenta/contrasena.tsx "src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx" "src/app/alumna/(app)/cuenta/page.tsx" src/lib/alumna/menu.ts src/components/alumna/cuenta/mosaico.tsx tests/alumna-menu.test.ts` y `git -C <W> commit -m "Tu cuenta: el renglón Contraseña con su código, la hoja para crearla o cambiarla, el pase vencido y el código que no sale"`.
- [ ] **Paso 7:** al terminar T8 y T11, **C1** (T15).

## T12 · El aviso del pase vencido en Entrar (Opus, high · tanda 5, después de T10)

> **Cambió (2026-12-16, el fondo de «Ya entraste»):** el `j-ven` de la hoja de entrada vive en `hoja-ya-entraste.tsx` (mismo `HojaContrasena` con `vencido`; la ✕ solo cierra). El de la hoja del alta se queda en `EntrarFlow`.

**Archivos:** `src/components/alumna/hoja-contrasena.tsx` (prop `vencido`), `src/app/alumna/entrar/entrar-flow.tsx` (la vista `contrasena`); el caso en `tests/e2e/contrasena.alumna.ts` (lo deja escrito esta tarea; la T14 suma los demás); provisional `tests/e2e/zz-fotos-acceso-t12.alumna.ts`.

Dibujo: `j-ven-*`, aprobado en `1797334543-26db` (`LEEME-PAGINA-1.md`, «Faltaban», punto «7 en Entrar»; fuente `PINTA.gjven` en `mas-3e-j.js`, tipo `gjven`, control «Quién entró con el código»). Textos de la T3: `PASO_TIEMPO_CREAR` y `PASO_TIEMPO_CAMBIAR`.

**Lo que pinta:** dejó la hoja «Ya entraste» abierta más de 15 minutos y tocó «Guardar contraseña». La hoja **no se cierra** y queda como estaba: rótulo, título («Crea tu *contraseña.*» o «Tu contraseña *nueva.*»), ✕ y los dos campos con lo que escribió, ocultos y quietos (`readonly`). Bajo el botón, **en el mismo lugar y a la misma distancia que «No pudimos guardarla…»** (`.btn + .campo-m`, `margin-top: -6px`), solo y en tierra con su círculo con «i», en un renglón en todos los anchos: «Pasó mucho tiempo. Créala desde Tu cuenta.» (no tenía) o «Pasó mucho tiempo. Cámbiala desde Tu cuenta.» (ya tenía). «Guardar contraseña» **se queda y se apaga** (`disabled` de verdad, sin el aro de falla ni giro). Sin renglón de apoyo (se va «Se cerrará tu sesión…»). Sin teclado. **La ✕ es la salida**: cierra sin guardar y sin aviso «Listo». No se agrega otro botón ni liga.

**Valores que se miden:** las medidas de «No se pudo guardar»: hoja de **390** (46.2 % a 390 × 844, 52.7 % a 360 × 740); ventana de 520: **398** a 768 y **402** en computadora; el aviso en un renglón a 360.

- [ ] **Paso 1:** leer el punto «7 en Entrar» del LEEME (`grep -n "7 en Entrar" D\LEEME-PAGINA-1.md` y unos 12 renglones) y `PINTA.gjven` (`grep -n "gjven" D\pagina-1\fuente\mas-3e-j.js`).
- [ ] **Paso 2: la prueba que falla.** En `tests/e2e/contrasena.alumna.ts` (si aún no existe, se crea con el arranque de `entrar.alumna.ts`), el caso «el pase vence con «Crea tu contraseña» abierta»: entra con código `acceso-sin@prueba.mx` (sembrada por la T13a), escribe `Reformer2026` dos veces, **borra el pase** con el ayudante de base de `tests/e2e/helpers.ts` (`delete from student_verification where identifier like 'contrasena:%' and value = <id de la alumna>`; si ese archivo no trae ayudante de base, el que usen hoy las pruebas que cambian datos a mano), toca «Guardar contraseña» y espera: el texto `PASO_TIEMPO_CREAR` bajo el botón, el botón `toBeDisabled()`, los dos campos con `readonly` y su valor, la hoja abierta; luego la ✕ lleva a donde iba **sin** «Listo». La variante «Cámbiala…» con `acceso-con@prueba.mx`. Con `tsc` y `lint` en verde, `P test:e2e tests/e2e/contrasena.alumna.ts --grep "pase vence"` → FALLA.
- [ ] **Paso 3: la pieza.** En `HojaContrasena`, la prop `vencido?: string` («Entrar: el pase venció; la hoja se queda quieta con este aviso»). Con `vencido`: `ASheetHeader` sin `lead`; los dos `CampoContrasena` con `readOnly`; `AButton` con `disabled` (no `loading`, no `failed`); bajo el botón, `<AButtonError id="contrasena-falla">{vencido}</AButtonError>` (la misma pieza y el mismo lugar que `NO_SE_GUARDO`) y ningún otro error; `sinCerrar` falso (la ✕ se ve). Al pasar a `vencido`, `blur()` del campo activo (baja el teclado).
- [ ] **Paso 4: Entrar.** En `entrar-flow.tsx`, la vista `contrasena` suma `vencido?: string`; `onPaseVencido={() => setView((v) => (v.kind === 'contrasena' ? { ...v, vencido: v.modo === 'crear' ? PASO_TIEMPO_CREAR : PASO_TIEMPO_CAMBIAR } : v))}` y la hoja recibe `vencido={view.vencido}` (sin cambiar su `key`: los campos conservan lo escrito). La ✕ hace lo de la T10: con `despues: 'ir'`, a donde iba sin aviso; con `despues: 'alta'` (hoja de Decidido 5), sigue el alta.
- [ ] **Paso 5:** `P test:e2e tests/e2e/contrasena.alumna.ts --grep "pase vence"` → PASA.
- [ ] **Paso 6: comprobación visual** («Cómo se cierra…»): `j-ven-<390|360|768|1280>-<crear|cambiar>` contra `D\pagina-1\shots\a\j-ven-*`; medir la tabla de arriba.
- [ ] **Paso 7:** `P exec tsc --noEmit -p .`, `P lint`. Commit (sin `zz`): `git -C <W> add src/components/alumna/hoja-contrasena.tsx src/app/alumna/entrar/entrar-flow.tsx tests/e2e/contrasena.alumna.ts` y `git -C <W> commit -m "Entrar: el aviso del pase vencido en «Ya entraste», con el botón apagado y la ✕ como salida"`.
- [ ] **Paso 8:** entra en **C2** (T15).

## T13 · Navegador, lo de siempre (Sonnet, medium · T13a en la tanda 3, T13b en la tanda 5)

**Archivos:** T13a: `scripts/e2e-prepare.ts`. T13b: `tests/e2e/entrar.alumna.ts`, `tests/e2e/errores.alumna.ts`, `tests/e2e/horario.alumna.ts` y los que diga el paso 5. (`pedirCodigo` lo cambia la T8 en el mismo commit que la liga, porque `alumna.setup.ts` entra con él; `conTeclado` lo pone la T7.)

Lo que la spec §14 dice que cambia por la liga nueva. **No cambian** (son de Mis datos, cuyo botón sigue diciendo «Enviarme un código»): `capturas-2f.alumna.ts` (69, 73, 112), `capturas-4c.alumna.ts` (159), `casos-2f.alumna.ts` (74), `datos.alumna.ts` (283 a 340). Si alguna falla, es un error de la T11, no de la prueba.

- [ ] **Paso 1 (T13a):** leer `scripts/e2e-prepare.ts` solo por partes: `grep -n "async function main\|db.insert(student)\|CAPTURAS\|function datos\|import" scripts/e2e-prepare.ts` (1919 renglones; no se lee entero).
- [ ] **Paso 2 (T13a): las semillas.** En `scripts/e2e-prepare.ts`, en `main()`, al final del bloque que siembra (antes del bloque `if (!process.env.CAPTURAS)` de la primera vez), una sola sentencia:

```ts
    // Contraseña de la alumna (Decidido en el plan 15): a todas las sembradas ya se les ofreció «Crea tu contraseña»; si
    // no, la hoja taparía las pruebas de siempre que entran con código.
    await db.update(student).set({ passwordOfferedAt: new Date() }).where(isNull(student.passwordOfferedAt));
```

  y después, las tres de este paquete (con `hashPassword` de `better-auth/crypto`, el mismo hasheador que usa Better Auth):

```ts
    // Las cuentas de la contraseña (contrasena.alumna.ts y capturas-acceso.alumna.ts).
    const conContrasena = async (email: string, name: string, password: string | null, ofrecida: boolean) => {
      const id = randomUUID();
      await db.insert(student).values({ id, name, lastName: 'Acceso', email, ...datos(), passwordOfferedAt: ofrecida ? new Date() : null });
      if (password) {
        await db.insert(studentAccount).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await hashPassword(password) });
      }
    };
    await conContrasena('acceso-con@prueba.mx', 'Valeria', 'Reformer2026', true);
    await conContrasena('acceso-sin@prueba.mx', 'Mariana', null, false);
    await conContrasena('acceso-cambia@prueba.mx', 'Daniela', 'Reformer2026', true);
```

  `datos()` es el ayudante que ya usa el archivo para una alumna con el alta completa (renglón ~146); si se llama distinto, el de esas alumnas. Comprobar con `P exec tsx scripts/e2e-prepare.ts` sobre la base de pruebas del worktree (en fila con el navegador) que corre sin error. Commit de T13a: `git -C <W> add scripts/e2e-prepare.ts` y `git -C <W> commit -m "Semillas de las pruebas: a las alumnas sembradas ya se les ofreció la contraseña, y tres cuentas para probarla"`. Así las fotos de T8, T10 y T11 ya tienen sus cuentas y `alumna.setup.ts` no ve la hoja nueva.
- [ ] **Paso 3 (T13b, tras la T8): `entrar.alumna.ts`.** Renglón 55 y 774: `'Continuar con Google'` → `'Entrar con Google'`. Renglones 79, 85, 749, 775, 786 y 788: `'Enviarme un código'` → `/Entra con un código$/` (la descripción del 788, «Parece que no hay internet…», ahora es la del error **pegado a la liga**, `j-lcod`: la liga la lleva con `aria-describedby`). Lo que el test diga de la estructura (botón a todo lo ancho, «o», renglón de apoyo) se cambia por lo del dibujo: título sin renglón de apoyo, renglón con «Entrar» y Google.
- [ ] **Paso 4: `errores.alumna.ts`** (19 a 25): el título del caso pasa a «Entrar: la liga del código sin internet» y el clic a la liga. **`horario.alumna.ts`** (440): la liga.
- [ ] **Paso 5 (T13b, tras la T10): cuentas creadas en la corrida que vuelven a entrar con código.** `grep -n "alumnaLista\|cuentaNueva" tests/e2e/*.ts` y, en cada archivo, ver si la misma cuenta vuelve a pasar por `pedirCodigo` + `escribirCodigo` después del alta (salir y entrar). Ahí, la primera vez sale «Crea tu contraseña» (es lo que pide la spec): el test la cierra con la ✕ de forma explícita (`await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()`), nunca con un «si sale». Si son muchas, un ayudante `cerrarCreaTuContrasena(page)` en `alumna-helpers.ts` que **espera** la hoja y la cierra.
- [ ] **Paso 6:** `tsc` y `lint` en verde; luego, en fila con el navegador, `P test:e2e tests/e2e/entrar.alumna.ts tests/e2e/errores.alumna.ts tests/e2e/horario.alumna.ts tests/e2e/datos.alumna.ts tests/e2e/casos-2f.alumna.ts --grep-invert @hora` (con el puerto 3164 que ya fija el worktree) y los archivos del paso 5. Una prueba que a veces pasa y a veces no es una falla: se busca la causa.
- [ ] **Paso 7:** commit de T13b: `git -C <W> add tests/e2e/` y `git -C <W> commit -m "Pruebas del navegador con la liga «Entra con un código» y la hoja de la contraseña en las cuentas que vuelven a entrar"`.

## T14 · Navegador, lo nuevo, y las fotos de la Red (Sonnet, medium · tanda 6)

**Archivos:** `tests/e2e/contrasena.alumna.ts` (lo empezó la T12 con el pase vencido; aquí se suman los demás casos), nuevo `tests/e2e/capturas-acceso.alumna.ts`; las fotos de la Red (`pnpm red:fotos`).

- [ ] **Paso 1: los flujos** (`contrasena.alumna.ts`), uno por `test`, con las cuentas de la T13 y la escena del dibujo:
  1. Entrar con contraseña: bien (`acceso-con@prueba.mx` / `Reformer2026`) → el Horario con su sesión; mal → «Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?» y la contraseña sigue escrita; sin contraseña → «Escribe tu contraseña o entra con un código.»; la liga sin correo → «Escribe tu correo y te mandamos el código.»; cinco fallos y el sexto con la buena → la nota con reloj y «Entrar» apagado; la liga sigue y el código entra.
  2. Crea tu cuenta: «Crea tu cuenta» desde Entrar; correo con cuenta → «Ese correo ya tiene cuenta.» y «Entrar» lleva a Entrar con el correo; correo libre → paso 2; corta, distintas y `pilates123` con su texto; «Cambiar» regresa con el correo y las contraseñas vacías al volver; «Crear mi cuenta» → código → «¿Cómo te llamas?» → alta → Horario, **sin** aviso «Listo»; salir y entrar con esa contraseña funciona.
  3. Tras el código, sin contraseña (`acceso-sin@prueba.mx`): «Crea tu contraseña.» con «Ya entraste»; guardar → el Horario con «Listo: ya tienes contraseña.» (regla única de la 4c); salir, entrar con código → no sale la hoja.
  4. Tras el código, con contraseña (`acceso-con@prueba.mx`): «Tu contraseña nueva.» con «Se cerrará tu sesión en tus otros aparatos.»; la ✕ cierra y sigue a donde iba; otra vez con código → sale otra vez.
  5. Tu cuenta (`acceso-cambia@prueba.mx`, dos contextos con sesión): «Contraseña» › «Cambiarla» → «Enviando tu código…» → el código (el fijo `482917` de las pruebas) → «Tu contraseña nueva.» → guardar → «Listo: contraseña cambiada.»; el otro contexto, al recargar, ya no tiene sesión; entrar con la vieja da «no coinciden» y con la nueva entra.
  6. Tu cuenta sin contraseña: el detalle «Crear una» y, tras crearla, «Cambiarla».
  7. Teclado: a 390 × 844 con `conTeclado(page, 336)` y a 360 × 740 con `conTeclado(page, 291)`, en «Crea tu contraseña» y en Entrar, el botón principal se ve entero sobre el teclado (su `boundingBox` termina antes de `innerHeight - px`) y lo que el dibujo esconde no se ve.
  8. Las mediciones de las tareas de pantalla que valga la pena fijar (alto de Entrar 418 a 390, renglón Entrar/Google 227 + 111, tarjetas del mosaico).
  9. La liga cuyo código no sale (`j-lcod`): sin internet, el error pegado a la liga (entre ella y el renglón de «Entrar») y descrito por ella, con «Entrar» y Google vivos; una cuenta en pausa, la nota de arriba del correo con «Tu cuenta está en pausa. Escríbenos y lo vemos.» y «Escribir por WhatsApp».
  10. El pase vencido en Entrar (`j-ven`): ya lo escribió la T12; aquí solo se revisa que siga en verde.
- [ ] **Paso 2: las fotos de la Red** (`capturas-acceso.alumna.ts`): una por estado aprobado que no esté ya en otra foto: Entrar (`vacio`, `mal`, `muchos`, sin Google, la pausa con el texto corto, `j-lcod` con un error), Crea tu cuenta (paso 1, `yatiene`, `j-lim`, paso 2), «Crea tu contraseña» y «Tu contraseña nueva» (con y sin teclado, y `j-ven`), Tu cuenta (renglón, código, `j-cod`, `j-pas`, contraseña), a 390 y 1280 (y 768 donde la ventana cambia). El nombre del archivo empieza con `capturas-` para que la Red lo tome (`DE_CAPTURAS`).
- [ ] **Paso 3: las fotos que cambian a propósito.** Con `P red:fotos` (o lo que diga `RUTA-EJECUCION-2.md` para regenerar), **solo** estas deben salir distintas:
  - `capturas.alumna.ts`: `2-entrar` (Entrar nueva) y `cuenta` (el renglón Contraseña en celular; el mosaico de cuatro en computadora).
  - `capturas-4c.alumna.ts`: `entrar` a 768.
  - `capturas-2e-avisos.alumna.ts`: `cuenta`.
  - y las nuevas de `capturas-acceso.alumna.ts` («sobra» la primera vez).
  - **El texto corto de la pausa no cambia ninguna foto de hoy** (ninguna enseña la nota de pausa; revisado al planear con `grep`): si alguna sale distinta por eso, se mira cuál y se suma a esta lista con el motivo.
  
  **Cualquier otra foto distinta es una falla** (la hoja con teclado o `PasoCodigo` cambiaron algo de otra pantalla): se busca la causa y se arregla, no se acepta. Se anota en el estado la lista exacta.
- [ ] **Paso 4:** `tsc`, `lint`; en fila con el navegador, `P test:e2e tests/e2e/contrasena.alumna.ts tests/e2e/capturas-acceso.alumna.ts`.
- [ ] **Paso 5:** commit: `git -C <W> add tests/e2e/contrasena.alumna.ts tests/e2e/capturas-acceso.alumna.ts` (más las fotos que la Red pida guardar) y `git -C <W> commit -m "Pruebas del navegador de la contraseña de la alumna y sus fotos de la Red"`.

## T15 · Comparar con el dibujo: C1, C2 y C3 (Fable, medium · agente aparte, solo lee)

Prompt para el agente (Fable, `model` y esfuerzo explícitos; la sesión lo anota en el estado):

> Compara lo construido con el dibujo aprobado de la contraseña de la alumna de LÜMA. Worktree `<W>`, rama `reservas-acceso`. Dibujo: `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\alumna-acceso-2026-12-15` (página 1 vigente `1797334543-26db`, con «Ajustes de la aprobación», «Vuelta 3» y «Faltaban» con sus últimos estados y «Dos avisos para programar»; página 2 en `1797328445-6973`, «Vuelta 2»; decisiones en `ELECCIONES-ACCESO.md`, que manda: la pausa va con el texto corto). Fotos de la app: [la sesión pone aquí la carpeta que dejó `pnpm fotos` en esta tanda]. Lee solo las secciones del LEEME y las fotos de los estados de esta tanda [la sesión pone la lista: C1, C2 o C3, abajo]. Mide con las fotos: altos, anchos, aire, textos, colores, qué se esconde con el teclado. Revisa también los «Decidido en el plan» 8, 11 y 17 del plan (`docs/superpowers/plans/2026-12-15-alumna-contrasena.md`). Devuelve una lista: cada diferencia con su foto, su valor medido y el del dibujo; nada de «se ve bien». No programes.

- **C1** (tras T8 y T11): Entrar, sin Google, `j-lcod` y la pausa, Tu cuenta (renglón, mosaico, código, `j-cod`, `j-pas`, contraseña).
- **C2** (tras T9, T10 y T12): Crea tu cuenta (los dos pasos, `j-lim`), la hoja tras el código, el aviso, la hoja de Decidido 5 y `j-ven`.
- **C3** (tras los arreglos): todas, con las fotos finales de la Red.

Cada diferencia: la arregla quien hizo la tarea (con su modelo) o, si es una pregunta, se le enseña al usuario. Ninguna se queda como «ya estaba así», «lo pide el plan» o «es gusto».

## T16 · Casos para romper (Fable, xhigh · agente aparte)

Escribe casos, no todas las pruebas: un archivo `tests/pg/casos-fable-contrasena.pg.test.ts` (y, si hace falta navegador, `tests/e2e/casos-contrasena.alumna.ts`). Prompt: lo delicado de la spec (§2, §4, §7, §9, §13), el código de T2 y T5, y esta lista para empezar (puede sumar):

1. Entrar con la contraseña mientras otra pestaña la cambia: la vieja ya no entra después del cambio; la sesión que la cambió sigue.
2. Dos «Guardar» seguidos (doble clic) en la misma hoja: un solo cambio, un solo correo, sin error para ella.
3. Un pase creado para la sesión A usado con la cookie de la sesión B de la misma alumna: rechaza.
4. El código de Tu cuenta pedido por una alumna, confirmado con la sesión de otra que conoce el correo: no hay forma (la acción usa el correo de la sesión).
5. Cambiar la contraseña desde un aparato cuya sesión ya se borró (por otro cambio): «No pudimos guardarla» sin escribir nada.
6. La cuenta pasa a pausa entre el código y el guardar: no se escribe.
7. Fallos repartidos: 4 fallos por correo desde 5 IPs (20 en total) no bloquean el correo pero sí la IP 21; el correo con fallos no bloquea a otro correo.
8. Correo con mayúsculas y espacios en Entrar, en el paso 1 y en los límites: el mismo contador.
9. Más de 128 caracteres mandados directo a la acción (sin el `maxLength`): «No pudimos guardarla.» y nada escrito.
10. El servicio de filtradas tarda 10 s: la hoja no se queda en «Guardando…» más de lo que dice `FILTRADAS_TIEMPO_MS` más el guardado; guarda y lo anota.
11. Rutas de Better Auth que no deben abrir nada: `/sign-up/email` con un correo existente, `/set-password`, `/change-password` con la cookie de una alumna, `/email-otp/reset-password` con un código bueno de Tu cuenta.
12. `/sign-in/email` con `callbackURL` o `rememberMe` raros: no cambia la sesión ni lleva a otro sitio.
13. Lo que se anota en el registro del servidor durante todos los casos: ni contraseña, ni hash, ni código, ni correo.
14. La migración `0027` sobre una copia de la base con alumnas, sesiones y códigos vivos: entra sola y las sesiones siguen.

Cada caso que falle se le da a la sesión con su prueba; lo arregla quien hizo la tarea. En el estado se anota cuántos casos encontraron algo (CLAUDE.md: se mide si valen la pena).

## T17 · Revisión contra la spec (Opus, high · agente aparte, solo lee)

Prompt: «Revisa la rama `reservas-acceso` (worktree `<W>`) contra la spec `docs/superpowers/specs/2026-12-15-alumna-contrasena-design.md` (con su «Decidido (2026-12-15, el usuario)») y el plan `docs/superpowers/plans/2026-12-15-alumna-contrasena.md`. Sección por sección, di qué cumple, qué falta y qué hace distinto, con archivo y renglón. Mira sobre todo: §4 (qué sigue cerrado por HTTP), §7 (límites), §9 (sesiones), §13 (registros), los Decididos 1 a 11 y que nada se vea sin dibujo aprobado. No programes.» Lo que encuentre se arregla en la tanda 7.

## T18 · Cierre (la sesión, Opus high)

- [ ] **Paso 1:** todas las tareas hechas, T12 incluida.
- [ ] **Paso 2:** `P exec tsc --noEmit -p .`, `P lint`, `P test`, `P test:pg` en verde; `git -C <W> status` sin `zz-*` ni archivos sueltos.
- [ ] **Paso 3:** `git -C <W> log --format=%B origin/reservas-2..HEAD | grep -ci claude` → **0**.
- [ ] **Paso 4:** traer `reservas-2` a la rama (`git -C <W> fetch origin reservas-2` y `git -C <W> rebase origin/reservas-2`, o lo que diga `RUTA-EJECUCION-2.md`, «Pruebas y uniones: las reglas»); si choca la migración (otra rama trajo una `0027`), **se detiene** y se avisa: se renumera con el OK del usuario.
- [ ] **Paso 5:** subir la rama (`git -C <W> push -u origin reservas-acceso`), **una sola vez**, y esperar CI y Red con `gh run watch` (sin `/loop`). Mientras corre, otra cosa.
- [ ] **Paso 6:** **leer la lista de la Red**: `gh run view <corrida> -R omarchii/luma-reservas --log | grep -E "=== RED|  (distinta|falta|sobra) "`. Debe ser **exactamente** la lista de la T14, paso 3. «No se pudo comparar» no cuenta. Cualquier otra: falla, se arregla.
- [ ] **Paso 7:** **C3** hecha con las fotos finales (T15) y sus diferencias arregladas o enseñadas.
- [ ] **Paso 8:** el estado: `research\revisiones\acceso-contrasena-estado.md` con commits, corridas, lista de la Red, lo de T15/T16/T17, el reparto de modelos (`python C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\herramientas-uso\uso-por-modelo.py 2026-12-15`) y cualquier agente que corrió con otro modelo; en `HOJA-DE-RUTA.md`, «Listas, esperando lote»: «Contraseña de la alumna — `reservas-acceso` <commit>».
- [ ] **Paso 8b: aviso de unión.** En el estado y en «Listas, esperando lote» de `HOJA-DE-RUTA.md`: «`ACCOUNT_PAUSED` choca con `reservas-critica-texto` (“…lo vemos contigo.”); gana el texto corto de esta rama, «Tu cuenta está en pausa. Escríbenos y lo vemos.» (decisión del usuario, 2026-12-15)». Si `reservas-critica-texto` ya entró a `reservas-2` cuando esta rama trae `reservas-2` (paso 4), el choque sale ahí: se deja el corto y se le avisa a esa sesión.
- [ ] **Paso 9:** decirle al usuario: **«Lista, espera el lote»** (con el número que diga la tabla «Cuándo se une cada cosa» de `HOJA-DE-RUTA.md`). **No se une** sin su OK; **nada a `main`**. Al desplegar (cuando toque), la `0027` corre sola; `ALUMNA_FILTRADAS_LOCAL` no debe estar en Railway (`env-check` lo impide).

---

## Choques entre spec, dibujo y plan (para el usuario)

Resueltos por el usuario el 2026-12-15 (ya en la spec y en este plan): el pase vencido en Entrar (`j-ven`, T12 sin bloqueo); el error del código de la liga, pegado a ella (`j-lcod`); el texto corto de la pausa para toda la app; el campo de contraseña único (16 px, `.12em` solo en los puntos); la «bitácora» de Decidido 2 es el registro del servidor, sin datos; el error de «No salió el código» de Tu cuenta, en la hoja del código (`j-cod`).

Quedan:

1. **Aviso de unión, `ACCOUNT_PAUSED`:** la crítica del panel (`reservas-critica-texto`) lo cambia a «…lo vemos contigo.»; esta rama, al corto. Gana el corto (decisión del usuario); se avisa a esa sesión antes de unir (T18, paso 8b).
2. **T16 en xhigh** (CLAUDE.md: Fable xhigh con migración) y no high como decía el encargo de este plan; se baja si el usuario lo prefiere.
3. **Cuentas sembradas de las pruebas** llevan `password_offered_at` (si no, la hoja taparía las pruebas de siempre); las cuentas que las pruebas crean y vuelven a entrar con código ven la hoja una vez y la cierran (T13b, paso 5).
4. **El código del paso 2 de Crea tu cuenta que no sale con la cuenta en pausa** (raro: el paso 1 ya la revisó): no hay lugar dibujado para la nota con WhatsApp en el paso 2; el plan pone su texto bajo «Crear mi cuenta», como los demás errores de envío (Decidido en el plan 8). Fable lo mira en C2.

## Revisión propia del plan contra la spec

| Spec | Dónde en el plan |
|---|---|
| §2 el pase (15 min, una sesión, se gasta) | T2 (`contrasena-base.ts`, `hooks.after`), T5 (`gastarPase` en la transacción), T6 (casos 2 y 3), T16 (3, 5) |
| §3 la columna `password_offered_at` (Decidido 1) | T1; T2 (`contrasenaQueSigue`); T13 (semillas) |
| §4 Better Auth: qué se abre y qué sigue cerrado | T2 (pasos 8 y 9), T6 (pg 5), T16 (11, 12) |
| §5.1 Entrar (con y sin Google, intentos, liga) | T8; T13; T14 (1) |
| §5.2 la liga y el código que no sale (`j-lcod`) | T8; T13b; T14 (2) |
| §5.2 tras entrar con código (Decidido 3) | T5 (`entryStateAction`), T10 |
| §5.3 paso 1 (ya tiene cuenta, pausa, límite `j-lim`) | T5 (`revisarCorreoNuevo`), T9, T14 (2) |
| §5.4 paso 2 y el guardado tras el código (Decididos 5 y 11) | T9, T10 (`despues: 'alta'`), T6 (pg 3 y 4) |
| §5.5 «Crea tu contraseña» / «nueva», aviso, ✕, pase vencido | T7 (`HojaContrasena`), T10, T11 (`j-pas`), T12 (`j-ven`) |
| §5.6 Tu cuenta (renglón, mosaico, código, `j-cod`, teclado) | T11, T14 (5 y 6) |
| §5.7 guardar (límite, largo, filtrada antes, transacción, sesiones, correo) | T5, T6, T16 (1, 2, 6, 9) |
| §6 textos | T3 (`contrasena-textos.ts`, con `PASO_TIEMPO_*`, y `ACCOUNT_PAUSED` corto en `auth-messages.ts`) |
| §7 límites | T2, T5, T6 (8 a 10), T16 (7, 8) |
| §8 filtradas (Decidido 2) | T3, T5, T16 (10) |
| §9 sesiones | T5, T6 (pg 2 y 4), T14 (5), T16 (1, 5) |
| §10 correos (Decidido 9) | T4, T5 |
| §13 registros | T5 (`errorSummary`, sin datos), T16 (13) |
| §14 pruebas y archivos que cambian | T6, T13, T14 |
| §15 modelos y tandas | «Tareas y tandas» |

Revisado también: nombres iguales en todas las tareas (tabla «Nombres compartidos»: `HojaContrasena` con `onGuardando` y `onPaseVencido`, `PasoCodigo` con `inicio`, `View` con `despues`); ningún texto inventado (los de T3 salen de `mas-3e-j.js`, los LEEME y `ELECCIONES-ACCESO.md`); `tsc` y `lint` antes de cada navegador; navegador y Postgres del worktree en fila; puerto 3164.
