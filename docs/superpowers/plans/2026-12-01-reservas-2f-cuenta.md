# Reservas 2f-cuenta (Mis datos, Tu salud, Escríbenos, Políticas e instalar): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar hecho en el servidor todo lo de la cuenta de la alumna (cambiar sus datos y su correo, Tu salud con «Borrar mis datos de salud», Escríbenos con el WhatsApp del estudio, los textos legales como ajuste editable) y ponerle pantalla a cada cosa como la dibujó Fable (2026-12-04): Mis datos con cambiar el correo, Tu salud, Términos y privacidad y `/instalar`; y Escríbenos (tarea 13), con su dibujo cerrado el 2026-12-02 en la primera pasada de pantallas compartidas (la sumó el usuario el 2026-12-06).

**Architecture:** Las reglas viven en `src/lib/alumna/` (salud, datos, cambio de correo, Escríbenos, Políticas) y en `src/lib/legal/` (los textos legales, que también usará el panel). Todo lo del estudio (teléfono, WhatsApp, correo, ciudad y horario) se lee de «Datos del estudio» (`setting`), nunca se escribe en el código. Los textos legales son un ajuste nuevo, `textosLegales`, con su esquema propio, como `reglasReservas`. El cambio de correo usa el plugin de códigos de Better Auth llamado desde acciones de servidor (con su límite y su aviso al correo de antes); sus rutas siguen apagadas por fuera. Las pantallas van al final, una tarea cada una, con el dibujo de Fable cerrado el 2026-12-04.

**Tech Stack:** Next.js 16 (acciones de servidor), Better Auth 1.7.25 (plugin `emailOTP` con `changeEmail`), Drizzle (PGlite en pruebas), Zod 4, Vitest y Playwright. Sin dependencias nuevas, salvo `qrcode` en la tarea 15b (el QR de «LÜMA en tu celular» en Tu cuenta de computadora: decidido por el usuario el 2026-12-02; el 2026-12-01 había quedado fuera).

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, cambiada el 2026-12-01: «Decisiones del usuario», 2 («Cuentas de alumna»: cambiar el correo), 3 (`student_health` y `textosLegales`), 5 («Avisos y cuenta»), 6, 8, 9, 10 (paquete 2f) y 11.

**Plan del 2b** (`docs/superpowers/plans/2026-11-25-reservas-2b-entrar-y-armazon.md`): «Avance de la ejecución», «Nombres que usan los paquetes siguientes» y «Pendientes que deja este paquete», sobre todo lo decidido el 2026-12-01 para Tu salud.

**Qué mitad es.** Es la mitad «cuenta» del 2f (`..\..\RUTA-EJECUCION-2.md`, «Qué es cada mitad»). **No entran** «Elegir qué me avisan» (necesita el 2e-avisos, **C7**) ni el repaso de fidelidad de todas las pantallas (**C8**): son del 2f-cierre.

**Modelos** (tabla de las reglas del proyecto): tareas 1, 4, 5 y 7 (salud, cuentas y el permiso) con Opus en high; tareas 2, 3, 6, 8 y 9 con Sonnet en medium; la revisión contra el plan, con Opus en high en un agente aparte. **Cambiado el 2026-12-04** (regla de `..\..\CLAUDE.md`, «Pantallas con dibujo»; antes, Sonnet en medium): las pantallas (10c, 10d, 11, 12, 14, 15c y 15) las construye **Opus en high**, cada una con su comprobación visual a 390 y 1280 px junto al dibujo antes de su revisión; la 10b (salud) también Opus en high; la revisión de cada tarea, con Opus en high en un agente aparte.

**Revisión en agente aparte (2026-12-01):** informe en `..\..\research\revisiones\plan-2f-cuenta-2026-12-01.md` (carpeta `luma`): 2 bloquean, 8 conviene arreglar y 12 menores. **Corregido el mismo día con las respuestas del usuario** (al final del informe, «Lo que decidió el usuario»): Términos y privacidad solo se abre desde Entrar (sin sesión) y desde el menú, y Conócete ya no lleva liga; lo del contacto se llama `contacto.ts`; Términos y Escríbenos fuera del menú de computadora; el cambio de correo con tope por alumna y el código enviado en segundo plano; sin QR. Listo para ejecutar las tareas 1 a 10.

**Puesto al día el 2026-12-04 con las pantallas dibujadas** (ver «Pantallas dibujadas (2026-12-04)»): las tareas 11, 12, 14 y 15 dejan de esperar a Fable y traen su código; se suman la 10b (lo que el dibujo le pide al servidor), la 10c (el aviso de «Listo», compartido con el 2d), la 10d (16 px de aire en los errores) y la 15c (la hoja ya construida con los textos de iOS 26). La spec 2A ya trae el cambio (`d382880`).

**Revisión en agente aparte (2026-12-04):** informe en `..\..\research\revisiones\plan-2f-cuenta-pantallas-2026-12-04.md` (carpeta `luma`): 1 bloqueaba, 9 convenía arreglar y 13 menores. **Corregido el mismo día** con las respuestas del usuario (al final del informe, «Corregido el 2026-12-04»): Tu salud en computadora pasa a `/cuenta/datos` con `router.replace` (no `history.replaceState`), el celular de Mis datos sin lada, Términos con 24 px a los lados y la barrita de Chrome para instalar se queda (sin `preventDefault()`). El C7 (el aviso de «Listo» compartido) quedó anotado en la ruta, en «Pantallas del 2d: construir». La spec dice ya que la dirección pasa a `/cuenta/datos` al abrir la ventana (`a285065`). **Aprobado por el usuario el 2026-12-04**: listo para ejecutar desde la 10b.

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2f`, rama `reservas-2f`. Ya trae `reservas-2` con el 2b terminado (`cd36a60`, sobre `741374a`). En `luma\reservas` y en los demás worktrees trabajan otras sesiones: ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo («Alumnas: …»);
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway en ese momento; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar una página, un layout o una acción, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las que tocan a este paquete: `01-app/01-getting-started/07-mutating-data.md` (acciones de servidor), `01-app/03-api-reference/04-functions/headers.md` y `01-app/03-api-reference/04-functions/redirect.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`.
- **Pruebas de navegador** (solo tareas 10c a 16): desde `535eecf` (reservas-2) el puerto sale de `E2E_PORT` (3100 si no se da), así que este paquete corre con el suyo y no espera a otras sesiones: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora <archivo>`. La base, las fotos y la sesión guardada son de la carpeta del worktree. Si el 3102 está ocupado (la segunda sesión no arranca), usar otro libre. La comprobación visual de cada pantalla usa el mismo servidor. En PowerShell el puerto se da antes: `$env:E2E_PORT = '3102'; P test:e2e …` (`test:e2e` es `playwright test`, así que es el mismo comando).
- **Datos del estudio** (teléfono, WhatsApp, correo, dirección, horario de atención): siempre de los ajustes, con `loadStudioContact` (tarea 6, `src/lib/alumna/contacto.ts`). Ningún dato de contacto escrito en el código ni dentro de los textos legales (lo cuida una prueba de la tarea 7).
- **Datos de salud:** nunca van a la bitácora ni al registro del servidor (`console.*`), tampoco dentro de un error. Las acciones que tocan datos suyos llevan `{ sensitive: true }` (lo cuida una prueba de `tests/write-guard.test.ts`, tarea 1). Solo `src/lib/alumna/health.ts` lee la tabla `student_health` (lo cuida otra prueba de la tarea 1; ningún otro archivo de `src` la nombra, ni en un comentario).
- **Correos:** la alumna nunca ve un correo de otra persona ni se le dice si un correo ya tiene cuenta (salvo con un código válido, como hace Better Auth).
- **Textos:** se copian del diseño tal cual. Los de error, en tú y sin palabras técnicas. Los textos nuevos de este plan (correos del cambio de correo, errores) van a `PENDIENTES-FABLE.md` para que Fable los revise.
- **Migraciones:** este paquete **no crea tablas ni columnas**: usa `student`, `student_health` y `setting` como las dejó el 2b. Si una pantalla llegara a necesitar una columna, se agrega en el esquema de Drizzle y la migración se genera al ejecutar con `P db:generate --name=reservas-2f` (sin número a mano; ver «Si choca una migración»).

## Antes de empezar

- [x] **C4** cumplido (2026-12-01, `ea14249`).
- [x] `reservas-2` traída el 2026-12-01 (`cd36a60`). Al empezar, `git merge reservas-2` otra vez por si se unió algo después (quizá el 2c, el 2d o el 2e-avisos).
- [x] Plan revisado contra lo que quedó del 2b (informe del 2026-12-01): cada nombre de la tabla existe con esa forma. Si se unió algo después, volver a correr las búsquedas; si algo cambió de nombre o de forma, corregir el plan antes de empezar y decírselo al usuario.
- [x] *(Al hacer las tareas 1 a 10 el 2c no estaba unido; ya lo está desde `b248a9e`, revisado el 2026-12-04.)* **Si el 2c ya está unido:** confirmar que su archivo `src/lib/alumna/estudio.ts` (`loadEstudio`) existe y que este plan no lo toca (lo del 2f va en `contacto.ts`). Existe, junto a `contacto.ts`.

| Lo que usa este plan | Dónde lo dejó el 2b | Búsqueda |
|---|---|---|
| `getHealth`, `saveHealth`, `skipHealth`, tipo `Health` con `hasInjury` | `src/lib/alumna/health.ts` | `grep -n "^export" src/lib/alumna/health.ts` |
| `student_health` con `has_injury`, `consent_withdrawn_at` y sus dos checks | `src/db/schema/student-auth.ts` | `grep -n "hasInjury\|consentWithdrawnAt\|check(" src/db/schema/student-auth.ts` |
| `ConoceteForm` con `initial`, y `conoceteInicial` | `src/components/alumna/conocete-form.tsx` | `grep -n "export" src/components/alumna/conocete-form.tsx` |
| `saveProfile`, `profileSchema`, `isProfileComplete` | `src/lib/alumna/profile.ts` | `grep -n "^export" src/lib/alumna/profile.ts` |
| `runAlumnaAction(fn, { sensitive })`, `getAlumna`, `requireAlumna`, tipo `Alumna` con `id`, `name`, `lastName`, `email`, `phone`, `birthDate` | `src/lib/alumna/action.ts`, `session.ts`, `student.ts` | `grep -n "export" src/lib/alumna/action.ts src/lib/alumna/session.ts src/lib/alumna/student.ts` |
| `createAlumnaAuth`, `alumnaAuth`, `AlumnaAuth`, `DISABLED_ALUMNA_AUTH_PATHS` con las dos rutas del cambio de correo, `CODE_MINUTES`, `ALUMNA_AUTH_ERRORS` | `src/lib/alumna-auth.ts` | `grep -n "email-change\|export" src/lib/alumna-auth.ts` |
| `createCodeLimiter`, `CODES_PER_EMAIL`, tipo `CodeLimiter` (el 2c le agrega un tope más alto con el código fijo: mantener esa firma) | `src/lib/alumna/code-limit.ts` | `grep -n "export" src/lib/alumna/code-limit.ts` |
| `authMessage` con `INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS` y `DEMASIADOS_CODIGOS` | `src/lib/alumna/auth-messages.ts` | `grep -n "INVALID_OTP\|DEMASIADOS" src/lib/alumna/auth-messages.ts` |
| `errorSummary` | `src/lib/alumna/safe-log.ts` | `grep -n "export const errorSummary" src/lib/alumna/safe-log.ts` |
| `TERMS_VERSION`, `HEALTH_CONSENT_VERSION`, `HEALTH_CONSENT_TEXT`, `TERMS_URL`, `PRIVACY_URL` | `src/lib/alumna/legal.ts` | `grep -n "export" src/lib/alumna/legal.ts` |
| `StepScreenProps` y `EntrarFlow` con sus `Props` | `src/app/alumna/entrar/entrar-flow.tsx` | `grep -n "StepScreenProps\|type Props" src/app/alumna/entrar/entrar-flow.tsx` |
| `MENU`, `MenuItem` (vacío hasta este paquete y el 2e) | `src/lib/alumna/menu.ts` | `grep -n "export const MENU" src/lib/alumna/menu.ts` |
| `AppColumns`, piezas `AButton`, `AField`, `ANotice`, `ASheet`, `ASheetHeader`, `ASheetFooter`, `ACodeInput`, `ATextLink` | `src/components/alumna/` | `grep -rn "^export" src/components/alumna/*.tsx` |
| `alumnaAuthClient.revokeSessions()` ya probado | `tests/alumna-auth.test.ts` | `grep -n "revoke-sessions" tests/alumna-auth.test.ts` |
| Ayudantes de navegador `ALUMNA`, `correoDe`, `pedirCodigo`, `escribirCodigo`, `visit`, `revisarAccesibilidad` | `tests/e2e/alumna-helpers.ts` | `grep -n "export" tests/e2e/alumna-helpers.ts` |
| `clientIp(request)`, `IP_HEADER` | `src/lib/client-ip.ts` | `grep -n "export" src/lib/client-ip.ts` |
| `codeEmail`, `renderEmail`, `loadEmailFooter`, `emailAssetsBase`, `whatsappDisplay`, `readAllSettings`, `getBookingRules` | `src/lib/email/`, `src/lib/phone.ts`, `src/lib/settings/service.ts`, `src/lib/booking/rules.ts` | `grep -n "export function codeEmail\|export async function loadEmailFooter\|export function whatsappDisplay\|export async function readAllSettings\|export async function getBookingRules" -r src/lib` |

- [x] Fable entregó los dibujos de Mis datos, cambiar el correo, Tu salud, Términos y `/instalar` el 2026-12-04 (ver «Pantallas dibujadas»). El de Escríbenos (tarea 13) estaba cerrado desde el 2026-12-02 (ver la tarea 13).
- [x] `P install --frozen-lockfile`
- [x] Si no existe, `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [x] `P test tests/alumna-health.test.ts tests/alumna-auth.test.ts tests/alumna-profile.test.ts` → pasan. Es la señal de que el 2b está.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`). El 2f-cuenta no tiene punto de control propio: es parte de **C8** (todo unido, para el repaso de fidelidad).

| Cuándo | Qué se le dice |
|---|---|
| La tarea 10 terminó con todo en verde y el servidor del 2f-cuenta está unido a `reservas-2` (en local) | El servidor de la cuenta está listo: el panel ya puede leer la salud con `getHealth` y editar los textos legales sobre `textosLegales`. Siguen las pantallas (10b a 15), con su dibujo ya cerrado. Anotarlo en la ruta, en «Después de C4» y en la tabla «Ramas y worktrees». |
| Las tareas 11 a 16 terminaron y están unidas | El 2f-cuenta está completo. Falta el 2f-cierre: «Elegir qué me avisan» (**C7**) y la fidelidad (**C8**). |

**Si choca una migración** al unir: este paquete no crea ninguna. Si una pantalla agregó una, borrar `drizzle/<número>_reservas-2f.sql` y su `meta/<número>_snapshot.json`, quitar su entrada de `drizzle/meta/_journal.json`, traer `reservas-2` y volver a correr `P db:generate --name=reservas-2f`.

**Orden de las tareas.** 1 a 9 son del servidor. 1, 2, 3 y 6 se pueden hacer a la vez, cada una en un worktree propio (`r-2f-<algo>`) que se une al terminar: en el mismo worktree, `tsc` y las pruebas de un agente ven los archivos a medias del otro. Después van en fila: 4 (después de la 3), 5, 7 (después de la 1 y la 2: toca `health.ts` y `profile.ts`), 8 y 9 (la 9 agrega a `src/lib/alumna/fechas.ts`, que crea la 2; las dos usan `contacto.ts` de la 6). La 9b es aparte y chica (toca Entrar); usa su puerto de pruebas (`E2E_PORT`). La 10 cierra el servidor y lo une. De la 11 a la 16, en fila (cada sesión con su `E2E_PORT`) y cada una con su dibujo de Fable.

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| Tu salud: con el permiso retirado nadie lee lesión ni embarazo; «Borrar mis datos de salud» (2b, decidido el 2026-12-01) | 1 |
| Mis datos: cambiar un dato sin tocar los demás; el cumpleaños como día y mes (spec, lectura 2) | 2 |
| Los correos del cambio de correo: el código al nuevo y el aviso al de antes | 3 |
| Cambiar el correo con un código en Better Auth (spec, sección 2) | 4 |
| Cambiar el correo: límite, errores y acciones de servidor | 5 |
| Los datos del estudio para la cuenta (teléfono, WhatsApp, correo, ciudad, horario), de los ajustes (`contacto.ts`) | 6 |
| Los textos legales como ajuste editable (`textosLegales`), con el permiso de salud y sus versiones; en `reservas:cargar` | 7 |
| Términos y privacidad: lo que lee la página | 8 |
| Escríbenos: temas, «Quizá ya está aquí» y el mensaje de WhatsApp ya escrito | 9 |
| Entrar › «Escribe tu código»: la ayuda si el código no llega («búscalo en Spam o Promociones»), decidido por el usuario el 2026-12-01 | 9b |
| Revisión del servidor y unir | 10 |
| Lo que el dibujo le pide al servidor: la fecha en que borró lo de salud (`withdrawnAt`) y la frase de más en el aviso al correo de antes | 10b |
| El aviso de «Listo» arriba, compartido con el 2d (`AvisoListo`, con `centrado` en computadora) | 10c |
| Cada error con 16 px de aire arriba y abajo (I15/H15) | 10d |
| Mis datos (renglones con «Cambiar» y su hoja), cambiar el correo en dos pasos, el recuadro Tu salud, «Cerrar en todos mis dispositivos» y «¿Quieres borrar tu cuenta? Escríbenos» (WhatsApp). **Dibujo cerrado** (pantallas A y B) | 11 |
| Tu salud (página en celular, ventana sobre Mis datos en computadora) y «Borrar mis datos de salud». **Dibujo cerrado** (pantalla C) | 12 |
| Escríbenos: los temas que se abren, «Quizá ya está aquí», el WhatsApp con el mensaje ya escrito, «¿Prefieres llamar?» en celular y la columna del estudio en computadora. **Dibujo cerrado** el 2026-12-02 (`esc3` y `esc3pc`) | 13 |
| Términos y privacidad: secciones que se abren en celular, índice fijo en computadora, negritas antes de los dos puntos. **Dibujo cerrado** (pantalla D) | 14 |
| La hoja «Pon LÜMA en tu inicio» ya construida, con los textos de iOS 26 (I7) | 15c |
| `/instalar`, pública: iPhone, dentro de otra app, Android (con «Instalar LÜMA» si el navegador lo ofrece), ya instalada y computadora con QR. **Dibujo cerrado** (pantalla E e `instpc`) | 15 |
| **Tu cuenta, rediseñada** (mosaico en computadora, tu paquete con fichas, tarjeta «LÜMA en tu celular» con QR). **Dibujo cerrado** (`ELECCIONES-3` y `ELECCIONES-4`): se puede construir sin esperar a Fable | 15b |
| README, revisión completa y unir | 16 |

**Orden de las pantallas (2026-12-04):** 10b, 10c, 10d, 11, 12, 14, 15c y 15, en fila (comparten `menu.ts`; las pruebas de navegador van con `E2E_PORT=3102`), y al final la 16. La 13 (Escríbenos) entró el 2026-12-06, después de la tarea 19 del 2e-avisos (que también toca `menu.ts`).

**No entra en el 2f-cuenta:**

- Los grupos F, G y H del dibujo del 2f (avisos en computadora y el ícono del aviso): son del 2e-avisos.
- «Elegir qué me avisan» y su renglón «Avisos» del menú (2f-cierre, después de **C7**; los interruptores son del 2e-avisos).
- El repaso de fidelidad de todas las pantallas y las transiciones de vista (2f-cierre, **C8**).
- Borrar la cuenta desde la app (spec, sección 1: se pide por Escríbenos).
- Editar los textos legales: la pantalla es del panel (carril del panel, «Textos legales»), con su permiso. Aquí quedan el ajuste, su esquema y su lectura.
- «Tus recibos» en «Quizá ya está aquí» y «Pagos y recibos» (3). «Mi lugar de siempre» e «Invita a una amiga» (4).
- Que la web (Astro) lea los textos legales del sistema: hoy siguen escritos en `web\src\pages\terminos.astro` y `privacidad.astro` (ver «Pendientes»).

## Correcciones para la spec 2A

Se pasan a la spec en la **tarea 10** (step 4), con el servidor que las usa, después de traer `reservas-2`: así el carril del panel lee la spec al día. Todas las aprobó el usuario el 2026-12-01.

1. **Sección 3, `textosLegales` (aprobada el 2026-12-01).** Además de Términos y Privacidad guarda **el texto del permiso de salud** y las versiones: `version` (la de Términos y Privacidad, que la alumna acepta junta en Tus datos) y `permisoSalud.version`. El contacto del estudio no va dentro del texto: la página lo arma con «Datos del estudio».
2. **Sección 5, «Términos y privacidad» (aprobada el 2026-12-01; afinada el mismo día).** `/cuenta/politicas` abre **también sin cuenta** (sin el armazón), porque Entrar lleva ahí: su renglón «Al continuar aceptas los Términos y el Aviso de privacidad» es como se aceptan al crear la cuenta, antes de que haya sesión. **Conócete ya no lleva liga al Aviso de privacidad** (ya lo aceptó en Entrar, y el Aviso ya dice que los datos de salud se guardan solo con su permiso); se queda su casilla, porque los datos de salud piden un permiso propio y por escrito. Así nada de la primera vez lleva a una página de la app con la sesión a medias. Con cuenta, se llega desde el menú. Sus pestañas van en la dirección (`?ver=privacidad`).
3. **Sección 5, «Escríbenos».** El tema «Una lesión o embarazo» lleva a **Tu salud** (`/cuenta/salud`), no a Mis datos (aprobado el 2026-12-01). El horario que sale arriba es el horario de atención de «Datos del estudio» (aprobado el 2026-12-01). Si las dueñas responden que contestan el WhatsApp en otro horario (duda de la sección 11, sigue abierta), se agrega un campo «Horario del WhatsApp» en «Datos del estudio» y Escríbenos lo lee.
4. **Sección 2, «Cambiar el correo» (aprobada el 2026-12-01).** Al confirmar, al correo de antes le llega «Cambió tu correo de LÜMA» (como en el panel), por si no fue ella.
5. **Sección 3, `textosLegales`, decidido por el usuario el 2026-12-01.** Cuando cambia el texto de Términos, de Privacidad o del permiso de salud, **no se le vuelve a pedir** a quien ya lo aceptó: conserva la versión que aceptó.
6. **Secciones 1 y 5, «Pon LÜMA en tu inicio» (decidido por el usuario el 2026-12-01).** **Sin QR en computadora**: se quitan `cel` y `celNo` y la dependencia `qrcode`. En computadora no sale «Pon LÜMA en tu inicio». **Cambiada por el usuario el 2026-12-02** (ya está en la spec, `c60e101`): la **página** sigue siendo solo de celular, pero Tu cuenta de computadora lleva la tarjeta «LÜMA en tu celular» con un QR que abre LÜMA en su celular. Se construye en la tarea 15b.
7. **Sección 2, «Cambiar el correo» (decidido por el usuario el 2026-12-01).** Además del tope por correo nuevo y por IP, **5 códigos por alumna cada 15 minutos**. Y el código sale en segundo plano en producción, para que la respuesta tarde lo mismo si el correo nuevo ya tiene cuenta (entonces no se manda nada).

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **Borrar lo de salud** deja `has_injury`, `pregnant` vacíos e `injury` en `''`, pone `consent_withdrawn_at` y conserva `consent_at` (la fecha en que lo dio; el check de la tabla lo pide) y el contacto de emergencia. No toca `student.health_asked_at`: no se le vuelve a pedir Conócete. Borrar dos veces conserva la primera fecha.
2. **Con el permiso retirado, `getHealth` devuelve** lesión y embarazo vacíos y `consentAt` vacío, aunque la base tuviera algo; el contacto de emergencia sí sale. Quien quiera leer salud (el panel, la ficha de la coach) usa `getHealth`: una prueba falla si otro archivo toca `student_health`.
3. **Mis datos cambia un dato a la vez** (nombre y apellido juntos, celular o cumpleaños) con `updateProfile`: lo que no llega no se toca, y lo que no es un dato suyo (correo, términos, «alumna desde») se ignora. No mueve la fecha de los términos.
4. **El cambio de correo se hace desde el servidor.** El plugin de códigos de Better Auth trae dos rutas para eso; aquí se enciende `changeEmail` en el plugin, pero sus rutas **siguen apagadas por fuera** (404) y se llaman con `alumnaAuth.api` desde dos acciones de servidor. Así pasan por `runAlumnaAction` (sesión de la alumna y cuenta activa), por un límite propio (5 códigos por alumna, 5 por correo nuevo y 20 por IP cada 15 minutos; corrección 7), y al terminar se le avisa al correo de antes. En producción los códigos salen en segundo plano (`advanced.backgroundTasks` de Better Auth), así que pedirlo tarda lo mismo aunque el correo nuevo ya tenga cuenta; en pruebas se espera el envío. El plan del 2b decía quitar las dos rutas de `DISABLED_ALUMNA_AUTH_PATHS`; esto lo cambia. **Aprobado por el usuario el 2026-12-01.**
5. **Si el correo nuevo ya tiene cuenta**, Better Auth no manda el código y responde igual que si lo hubiera mandado (no revela que existe). La pantalla dice que se lo mandamos; si no le llega, la hoja trae el texto de ayuda (tarea 11). Si alguien se queda con ese correo entre pedir y confirmar, al confirmar sale «Ese correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.»
6. **Con Google:** el correo cambia en su cuenta, pero su Google sigue ligado. Si después entra con «Continuar con Google» con el Gmail de antes, entra a la misma cuenta (con el correo nuevo). No se desliga Google. Lo único raro: si después ella misma crea otra cuenta con su Gmail de antes (con código), tendría dos. No es un riesgo; queda en «Pendientes».
7. **Los datos del estudio se leen de lo guardado** en «Datos del estudio» (no de la última publicación): en la app se ven al guardar; en la web, al publicar. Si falta el WhatsApp, Escríbenos no ofrece el botón y deja el teléfono; si falta todo, solo los temas y sus ligas.
8. **`textosLegales`** sigue el patrón de `reglasReservas`: fila propia en `setting`, esquema en `src/lib/legal/texts.ts`, fuera de `SETTING_SCHEMAS` (no sale en «Datos del estudio» ni en «Publicar»). Sin fila, o con una que no pasa el esquema, valen los de arranque. `reservas:cargar` la pone si no existe.
9. **Versiones.** Las de arranque son las de hoy (`TERMS_VERSION` y `HEALTH_CONSENT_VERSION`, `2026-11`): nadie que ya aceptó queda fuera. Tus datos guarda la `version` vigente y Conócete y Tu salud la de `permisoSalud`. Cuando el panel edite un texto, cambia su versión (ver «Para el panel»). **Un texto nuevo no se le vuelve a pedir a quien ya lo aceptó** (decidido por el usuario el 2026-12-01): ni Términos ni el permiso de salud la detienen al entrar. Su fila conserva la versión que aceptó. Si un día guarda Tu salud, marca la casilla con el texto vigente y el permiso queda con esa versión y fecha (así lo dejó el 2b).
10. **El texto del permiso de salud es provisional.** Se carga el de hoy (`Acepto que LÜMA guarde estos datos de salud…`) y queda marcado en el código y en «Pendientes»: **un abogado debe revisarlo** antes de la entrega. Al pasar al ajuste, cambiarlo ya no necesita un despliegue.
11. **El contacto dentro de Términos y Privacidad** es un bloque `{ tipo: 'contacto' }`: la página pone ahí «LÜMA Pilates», el correo, el WhatsApp y la ciudad de «Datos del estudio», como la web.
12. **Escríbenos** arma el mensaje con su nombre completo, el paquete con el que reservaría hoy («mi paquete de 12 clases», «mi paquete Ilimitado»: vigente, sin pausa y con clases; lo dice `loadPackages` y `coversDate` del 2a) y su clase reservada que todavía no termina, aunque ya haya empezado («mi clase de hoy a las 10:00 AM», «de mañana…», «del martes 8 de diciembre…»: si va tarde, es la que importa). Sin paquete o sin clase, la frase se acorta. «Tu paquete» de «Quizá ya está aquí» usa el saldo del 2c y se pone en la tarea 13 si el 2c ya está unido; el plazo para cancelar sale de `reglasReservas` (`cancelarHoras`).
13. **«Cerrar en todos mis dispositivos»** es `alumnaAuthClient.revokeSessions()` en el navegador (ya probado en el 2b) y luego `location.replace('/entrar')`, como «Cerrar sesión» del 2b: «atrás» no regresa a la cuenta. No necesita servidor nuevo.

## Pantallas dibujadas (2026-12-04)

Dibujo cerrado en dos vueltas: artifact X1Mvrd… versión 3; lo que eligió el usuario en `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\ELECCIONES-2F.md`; lo que le pide al código, en la sección I de `CORRECCIONES-CODIGO.md` de esa carpeta (I6 a I13 e I15). Para verlo: en esa carpeta, `node herramientas\arma.cjs f1` arma `_local-2f-pantallas.html` (fuente en `fuente\mas-2f.js`, `mas-2f.css` y `f1.js`). Los valores (espacios, tamaños, colores, letras) se toman de `mas-2f.css`, `mas-2d.css` y `mas.css`, no de este plan. De este plan son los grupos A a E; F, G y H son del 2e-avisos.

Lo que se confirmó contra el servidor al poner el plan al día:

- **Topes del cambio de correo:** 5 códigos por alumna, 5 por correo nuevo y 20 por IP cada 15 minutos (`createEmailChangeLimiter`); 3 intentos por código; el código vence en 10 minutos. Los «3 intentos» y «10 minutos» del dibujo eran de muestra y coinciden.
- **Los dos correos del servidor se quedan.** El del código lleva el código en la ficha y en el asunto, como ya está. Al aviso al correo de antes se le suma la frase «Tus clases, tu paquete y tus datos siguen igual.» (tarea 10b).
- **Los textos de error se quedan como en Entrar** (decidido por el usuario): «Ya te mandamos varios códigos. Espera unos minutos y pide otro.» y «Ese código ya no sirve. Pide uno nuevo.».
- **«Escríbenos» de estas pantallas abre el WhatsApp del estudio directo** (decidido por el usuario), con el mensaje ya escrito: al final de Mis datos («¿Quieres borrar tu cuenta? Escríbenos») y junto a «Ese correo ya tiene una cuenta…». Sin WhatsApp en «Datos del estudio», la línea va sin liga.
- **La tarea 13 (Escríbenos)** quedó fuera de la tanda del 2026-12-04 y entró el 2026-12-06: su dibujo es de la primera pasada de pantallas compartidas, cerrado el 2026-12-02 (ver la tarea 13). Las ligas «Escríbenos» de Mis datos y del cambio de correo siguen abriendo el WhatsApp directo.
- **`AvisoListo` es compartido con el 2d:** se crea aquí en `src/components/alumna/aviso-listo.tsx` (tarea 10c) con la misma API que el plan del 2d; el 2d lo importa en vez de crear el suyo.
- **Todos los avisos de «Listo» de la cuenta van arriba** (Mis datos, cambiar el correo y Tu salud, en los dos anchos); en computadora, centrados sobre el panel.
- **Tu salud en computadora es una ventana sobre Mis datos**, sin el renglón de quién la ve. Términos en celular, por secciones que se abren. `/instalar` en computadora, el mismo QR al centro. Textos de iPhone como iOS 26, también en la hoja ya construida (tarea 15c).

---

## Nombres que deja este paquete

Lo que el 2f-cierre, el panel y el 3 toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `getHealth()` (con el permiso retirado no da lesión ni embarazo), `withdrawHealth()` (devuelve `boolean`: `false` si no había fila) | `src/lib/alumna/health.ts` | **La única lectura de salud.** El panel (ficha de la alumna, lista de la coach) la usa; no lee `student_health` directo. |
| `updateProfile()`, `profileChangeSchema` | `src/lib/alumna/profile.ts` | Mis datos › «Cambiar». |
| `birthdayLabel()`, `weekdayDateLabel()`, `MESES` | `src/lib/alumna/fechas.ts` | Fechas en palabras que no había: «14 de marzo», «martes 8 de diciembre». La fecha completa usa `longDate` de `src/lib/dates.ts`. |
| `requestEmailChange()`, `confirmEmailChange()`, `createEmailChangeLimiter()`, `emailChangeLimiter`, tipo `EmailChangeLimiter`, `SAME_EMAIL`, `EMAIL_TAKEN` (desde la tarea 11 viven en `auth-messages.ts` y aquí se reexportan), `CODES_PER_STUDENT` | `src/lib/alumna/email-change.ts` | Cambiar el correo. |
| `emailChangeCodeEmail()`; `emailChangedEmail()` con `donde: 'app'` (`donde` es opcional: si no llega, vale `'panel'`) | `src/lib/email/templates.ts` | Los dos correos del cambio de correo (el aviso al de antes es el mismo del panel, con «la app de LÜMA»). |
| `clientIpFrom(headers)` | `src/lib/client-ip.ts` | La IP desde una acción de servidor (sin `Request`). |
| `CODE_NOT_ARRIVED` | `src/lib/alumna/auth-messages.ts` | «¿No te llega? Búscalo en Spam o en Promociones.»: Entrar (tarea 9b) y cambiar el correo (tarea 11). |
| `loadStudioContact()`, `studioContactFrom()`, `whatsappLink()`, tipo `StudioContact` | `src/lib/alumna/contacto.ts` (no `estudio.ts`: ese es del 2c) | Teléfono, WhatsApp, correo, ciudad y horario del estudio, de los ajustes. **El 2f-cierre y el 3** los usan donde haga falta el contacto. |
| `legalTextsSchema`, `legalDocumentSchema`, `legalBlockSchema`, `LEGAL_TEXTS_KEY` (`'textosLegales'`), `DEFAULT_LEGAL_TEXTS`, `getLegalTexts()`, `seedLegalTexts()`, tipos `LegalTexts`, `LegalDocument`, `LegalBlock` | `src/lib/legal/texts.ts` | Los textos legales. **El panel** los edita con este esquema. |
| `LEGAL_TEXTS_START` | `src/lib/legal/seed.ts` | Los textos de arranque (los de la web y el permiso de hoy), antes de pasar por el esquema. |
| `loadPoliticas()`, `politicasTab()`, tipos `PoliticasTab`, `PoliticaDoc` | `src/lib/alumna/politicas.ts` | Lo que lee la página de Términos y privacidad. |
| `TOPICS`, `topicMessage()`, `topicHints()`, `loadEscribenos()`, tipos `TopicId`, `Topic`, `TopicHint`, `MessageContext`, `Escribenos` (lo que devuelve `loadEscribenos`) | `src/lib/alumna/escribenos.ts` | Escríbenos. **El 3** agrega «Tus recibos» a `topicHints`. |
| `withdrawHealthAction`, `updateProfileAction`, `requestEmailChangeAction`, `confirmEmailChangeAction` | `src/app/alumna/_acciones/` | Las acciones de servidor. |
| `Health.withdrawnAt` (la fecha en que borró lo de salud) | `src/lib/alumna/health.ts` | Tu salud la muestra (tarea 10b). |
| `AvisoListo`, tipo `Aviso` (`{ texto, arriba, n }`), con `centrado` | `src/components/alumna/aviso-listo.tsx` | El aviso de «Listo». **El 2d** lo importa en vez de crear el suyo (tarea 10c). |
| `AFieldError` con `className`; `aireDelError`, `aireEntre`, `lugarDelAviso`, `alumnaLista`, `avisoArriba` | `src/components/alumna/field.tsx`, `tests/e2e/alumna-helpers.ts` | Los errores con 16 px de aire y sus medidas en las pruebas de navegador (tareas 10c, 10d y 11). |
| `correoCompleto()`, `CORREO_INCOMPLETO` | `src/lib/alumna/correo-valido.ts` | La revisión del correo de Entrar, compartida con cambiar el correo. |
| `DATOS`, `SALUD_TEXTOS`, `partesDeFecha()`, `fechaDePartes()`, los mensajes de WhatsApp, tipos `MisDatos` y `SaludVista` | `src/lib/alumna/mis-datos.ts` | Mis datos y Tu salud. |
| `CuentaCabeza` | `src/components/alumna/cuenta/cabeza.tsx` | La cabeza de una página de la cuenta («Regresar», la marca, la etiqueta y el título). |
| `EsqueletoDatos` | `src/components/alumna/cuenta/esqueleto-datos.tsx` | Mis datos mientras carga, con su cabeza (tareas 11 y 12). |
| `TuSaludForm`, `BorrarSalud` | `src/components/alumna/cuenta/` | Tu salud y la pregunta de borrar. |
| tamaño `ml` (540 px) de `ASheet` | `src/components/alumna/sheet.tsx` | La ventana de Tu salud en computadora. |
| `ADesplegable` | `src/components/alumna/desplegable.tsx` | Una sección que se abre (Términos en celular, «¿No te aparece…?»). |
| `anclaDe()`, `etiquetaDe()`; `PoliticasCuerpo`, `IndicePoliticas` | `src/lib/alumna/politicas.ts`, `src/components/alumna/politicas/` | Términos y privacidad. |
| `InstalarCaso`, `instalarCaso()`, `EVENTO_INSTALABLE`, `CAPTURA_INSTALAR` (sin `preventDefault()`) y los pasos de iOS 26 | `src/lib/alumna/instalar.ts` | `/instalar` y la hoja «Pon LÜMA en tu inicio» (tareas 15c y 15). |
| `GuionEnLinea` | `src/components/alumna/guion-en-linea.tsx` | Un guion en línea que corre una vez al cargar, sin el aviso de React (tarea 15). |
| `MenuItem.soloSinInstalar` | `src/lib/alumna/menu.ts` | El renglón no sale con la app instalada (CSS, `display-mode: standalone`; tarea 15). |
| `consentText` en `ConoceteForm`, `StepScreenProps` y `EntrarFlow` | `src/components/alumna/conocete-form.tsx`, `src/app/alumna/entrar/entrar-flow.tsx` | El texto del permiso llega del ajuste. |

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/alumna/health.ts` | `getHealth` respeta el permiso retirado; `withdrawHealth`; versión del permiso desde `textosLegales`. |
| `src/lib/alumna/profile.ts` | `updateProfile` y `profileChangeSchema`; la versión de los términos desde `textosLegales`. |
| `src/lib/alumna/fechas.ts` | Fechas en palabras (nuevo). |
| `src/lib/email/templates.ts` | `emailChangeCodeEmail`; `emailChangedEmail` con `donde`. |
| `scripts/vista-correos.ts` | Los dos correos nuevos en `pnpm correos:vista`. |
| `src/lib/alumna-auth.ts` | `changeEmail` encendido en el plugin; el código del correo nuevo; en producción, los códigos en segundo plano. |
| `src/lib/client-ip.ts` | `clientIpFrom(headers)`. |
| `src/lib/alumna/email-change.ts` | Pedir y confirmar el cambio de correo (nuevo). |
| `src/lib/alumna/contacto.ts` | Los datos del estudio para la cuenta (nuevo). |
| `src/lib/legal/texts.ts`, `src/lib/legal/seed.ts` | El ajuste `textosLegales` y sus textos de arranque (nuevos). |
| `src/lib/alumna/legal.ts` | Sale `HEALTH_CONSENT_TEXT` (pasa al ajuste); en la tarea 14, las ligas a la página propia y sale `PRIVACY_URL` de Conócete. |
| `src/components/alumna/conocete-form.tsx`, `src/app/alumna/entrar/entrar-flow.tsx`, `conocete-step.tsx`, `page.tsx` | El texto del permiso llega del ajuste (sin cambio visual). |
| `scripts/reservas-cargar.ts` | Pone los textos legales de arranque. |
| `src/lib/alumna/politicas.ts`, `src/lib/alumna/escribenos.ts` | Lo que leen Políticas y Escríbenos (nuevos). |
| `src/lib/alumna/auth-messages.ts`, `src/app/alumna/entrar/code-step.tsx` | `CODE_NOT_ARRIVED`: la ayuda si el código no llega, en Entrar (tarea 9b) y en cambiar el correo (tarea 11). Desde la tarea 11, también `SAME_EMAIL` y `EMAIL_TAKEN` (para reconocerlos por su texto en el cliente). |
| `src/app/alumna/_acciones/salud.ts`, `perfil.ts`, `correo.ts` | Acciones de servidor (`correo.ts` es nuevo). |
| `src/lib/alumna/menu.ts` | Los renglones de Mis datos, Escríbenos, Términos y privacidad e instalar (tareas 11, 13, 14 y 15); solo el de instalar con `desktop: false` (desde la cuarta vuelta, 2026-12-02, `desktopMenu()` arma las tarjetas del mosaico de Tu cuenta y el dibujo pone ahí Escríbenos y Términos). |
| `src/components/alumna/aviso-listo.tsx`, `field.tsx`, `button-error.tsx`, `consent.tsx`, `sheet.tsx`, `desplegable.tsx`, `src/app/alumna/alumna.css` | El aviso de «Listo», los errores con 16 px, la ventana de 540 px y la sección que se abre (tareas 10c, 10d, 12 y 14). |
| `src/lib/alumna/correo-valido.ts`, `src/lib/alumna/mis-datos.ts`, `src/app/alumna/entrar/email-step.tsx` | La revisión del correo compartida y los textos de Mis datos y Tu salud (tareas 11 y 12). |
| `src/components/alumna/cuenta/` (`cabeza.tsx`, `esqueleto-datos.tsx`, `tu-salud.tsx`, `borrar-salud.tsx`), `src/components/alumna/guion-en-linea.tsx`, `src/components/alumna/politicas/`, `src/components/alumna/instalar/instalar-vista.tsx` | Las piezas de las pantallas. |
| `src/app/alumna/(app)/cuenta/datos/`, `salud/`, `escribenos/`, `politicas/` | Las pantallas de la cuenta (tareas 11 a 14). `datos/abrir-salud.ts`: la marca con la que `/cuenta/salud` abre la ventana de Tu salud en computadora (tarea 12). |
| `src/app/alumna/instalar/page.tsx`, `src/app/alumna/layout.tsx`, `src/lib/alumna/instalar.ts`, `src/components/alumna/reservar/pon-luma.tsx` | `/instalar`, fuera de `(app)` y sin menú, y la hoja con los textos de iOS 26 (tareas 15c y 15). |
| `tests/alumna-health.test.ts`, `alumna-profile.test.ts`, `alumna-fechas.test.ts`, `email-codigo.test.ts`, `alumna-auth.test.ts`, `alumna-email-change.test.ts`, `client-ip.test.ts`, `alumna-contacto.test.ts`, `legal-texts.test.ts`, `write-guard.test.ts`, `alumna-politicas.test.ts`, `alumna-escribenos.test.ts` | Pruebas de lógica. |
| `tests/alumna-mis-datos.test.ts`, `alumna-instalar.test.ts`, `alumna-menu.test.ts` | Pruebas de lógica de las pantallas. |
| `tests/e2e/datos.alumna.ts`, `salud.alumna.ts`, `politicas.alumna.ts`, `instalar.alumna.ts`, `capturas-2f.alumna.ts`; cambian `alumna-helpers.ts` y `entrar.alumna.ts` | Pruebas de navegador y capturas para la comprobación visual (tareas 10c a 15). Las capturas de Mis datos y Tu salud (tareas 11 y 12) van en `capturas-2f.alumna.ts`; las de Términos y `/instalar` (tareas 14 y 15), en un `describe('capturas')` dentro de su propio archivo, porque usan sus ayudantes. Las dos formas corren solo con `CAPTURAS=1` y guardan en `fidelidad/alumna/`. |

---

### Task 1: Tu salud en el servidor: el permiso retirado y «Borrar mis datos de salud»

Decidido por el usuario el 2026-12-01 (spec, sección 5, «Tu salud»; plan del 2b, «Avance de la ejecución»): con el permiso retirado nadie lee lesión ni embarazo; borrar los deja como «no contestó», retira el permiso y conserva el contacto de emergencia. Hoy `getHealth` solo vacía `consentAt`.

**Files:**
- Modify: `src/lib/alumna/health.ts` (`getHealth`; nueva `withdrawHealth`)
- Modify: `src/app/alumna/_acciones/salud.ts` (nueva `withdrawHealthAction`)
- Test: `tests/alumna-health.test.ts`, `tests/write-guard.test.ts` (que ninguna acción con datos suyos olvide `sensitive`)

- [x] **Step 1: Las pruebas que fallan.** En `tests/alumna-health.test.ts`, cambiar la importación de `@/lib/alumna/health` y agregar las de `node:fs` y `node:path`:

```ts
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
```

```ts
import { getHealth, needsHealthPrompt, saveHealth, skipHealth, withdrawHealth } from '@/lib/alumna/health';
```

Y al final del archivo:

```ts
describe('borrar mis datos de salud', () => {
  it('deja lesión y embarazo como «no contestó», retira el permiso y conserva el contacto de emergencia', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await withdrawHealth(db, id, LATER)).toBe(true);
    const h = await row();
    expect(h).toMatchObject({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentVersion: HEALTH_CONSENT_VERSION });
    // La fecha en que lo dio se queda (el check de la tabla la pide para retirarlo); se anota cuándo lo retiró.
    expect(h.consentAt?.toISOString()).toBe(NOW.toISOString());
    expect(h.consentWithdrawnAt?.toISOString()).toBe(LATER.toISOString());
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null });
  });

  it('con el permiso retirado, nadie lee lesión ni embarazo aunque quedara algo en la base, y borrar lo limpia', async () => {
    await saveHealth(db, id, SALUD, NOW);
    // Como si algo se hubiera quedado: la fila con el permiso retirado pero con sus respuestas.
    await db.update(studentHealth).set({ consentWithdrawnAt: LATER }).where(eq(studentHealth.studentId, id));
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null });
    // «Borrar» borra de verdad, aunque el permiso ya estuviera retirado; la fecha en que lo retiró se queda.
    expect(await withdrawHealth(db, id, new Date('2026-12-09T15:00:00Z'))).toBe(true);
    expect(await row()).toMatchObject({ hasInjury: null, injury: '', pregnant: null });
    expect((await row()).consentWithdrawnAt?.toISOString()).toBe(LATER.toISOString());
  });

  it('sin datos guardados no hace nada', async () => {
    expect(await withdrawHealth(db, id, NOW)).toBe(false);
    expect(await row()).toBeUndefined();
  });

  it('borrar dos veces conserva la primera fecha', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    expect(await withdrawHealth(db, id, new Date('2026-12-09T15:00:00Z'))).toBe(true);
    expect((await row()).consentWithdrawnAt?.toISOString()).toBe(LATER.toISOString());
  });

  it('no se le vuelve a pedir Conócete', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(false);
  });

  it('después de borrar, guardar de nuevo da el permiso con fecha nueva', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    const NEXT = new Date('2026-12-09T15:00:00Z');
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '' }, NEXT);
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, pregnant: false, consentAt: NEXT });
    expect((await row()).consentWithdrawnAt).toBeNull();
  });
});

describe('quién lee lo de salud', () => {
  it('solo src/lib/alumna/health.ts toca la tabla de salud: así el permiso retirado vale para todos', () => {
    const src = join(__dirname, '..', 'src');
    const files = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.(ts|tsx)$/.test(f));
    const readers = files.filter((f) => !f.startsWith('db/schema/') && /\bstudentHealth\b|student_health/.test(readFileSync(join(src, f), 'utf8')));
    expect(readers).toEqual(['lib/alumna/health.ts']);
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-health.test.ts`
Expected: FAIL con «withdrawHealth is not a function» (y la segunda, porque `getHealth` todavía devuelve la lesión).

- [x] **Step 3: Implementar.** En `src/lib/alumna/health.ts`, cambiar el comentario de `consentAt` en el tipo `Health` y reemplazar `getHealth`:

```ts
  /** Cuándo dio el permiso que sigue en pie. Vacío si lo retiró (y entonces lesión y embarazo también salen vacíos). */
  consentAt: Date | null;
};

/**
 * Lo de salud de una alumna. **La única lectura de `student_health`**: el panel también pasa por aquí.
 * Con el permiso retirado nadie lee lesión ni embarazo, aunque quedara algo en la base (decidido por el usuario el
 * 2026-12-01); el contacto de emergencia sí se queda.
 */
export async function getHealth(db: DbOrTx, studentId: string): Promise<Health | null> {
  const [row] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, studentId));
  if (!row) return null;
  const withdrawn = row.consentWithdrawnAt !== null;
  return {
    hasInjury: withdrawn ? null : row.hasInjury,
    injury: withdrawn ? '' : row.injury,
    pregnant: withdrawn ? null : row.pregnant,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    consentAt: withdrawn ? null : row.consentAt,
  };
}
```

Y después de `skipHealth`:

```ts
/**
 * Tu salud › «Borrar mis datos de salud»: lesión y embarazo quedan como «no contestó», el permiso queda retirado con
 * su fecha y el contacto de emergencia se queda. No toca `healthAskedAt`: no se le vuelve a pedir Conócete.
 * Borra siempre, aunque el permiso ya estuviera retirado; si ya lo estaba, conserva la primera fecha.
 * Devuelve false si no había fila (nunca guardó nada).
 */
export async function withdrawHealth(db: DbOrTx, studentId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(studentHealth)
    .set({
      hasInjury: null,
      injury: '',
      pregnant: null,
      consentWithdrawnAt: sql`coalesce(${studentHealth.consentWithdrawnAt}, ${now.toISOString()}::timestamptz)`,
      updatedAt: now,
    })
    .where(eq(studentHealth.studentId, studentId))
    .returning({ studentId: studentHealth.studentId });
  return rows.length > 0;
}
```

(`sql`, `and` e `isNull` ya están importados; los dos últimos los sigue usando `skipHealth`.)

- [x] **Step 4: La acción.** En `src/app/alumna/_acciones/salud.ts`, cambiar la importación y agregar al final:

```ts
import { saveHealth, skipHealth, withdrawHealth } from '@/lib/alumna/health';
```

```ts
/** Tu salud › «Borrar mis datos de salud». `sensitive`: si falla, nada de su salud llega al registro del servidor. */
export async function withdrawHealthAction(): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await withdrawHealth(db, alumna.id, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}
```

- [x] **Step 5: Que ninguna acción con datos suyos olvide `sensitive`.** En `tests/write-guard.test.ts`, dentro de `describe('guardia de escritura en "Ver como"', …)`, después de «cada acción de ALUMNA_READ existe y no guarda nada»:

```ts
  // Si la base falla, runAlumnaAction escribe el error en el registro del servidor; con `sensitive`, solo su tipo.
  // Estos archivos reciben su celular, su correo o su salud: ninguna de sus acciones puede olvidarlo.
  const SENSITIVE_FILES = ['app/alumna/_acciones/perfil.ts', 'app/alumna/_acciones/salud.ts', 'app/alumna/_acciones/correo.ts'];
  /** Las que no reciben nada de ella. */
  const NO_DATA = new Set(['app/alumna/_acciones/salud.ts#skipHealthAction']);

  it('toda acción de perfil, salud y correo lleva { sensitive: true }', () => {
    for (const rel of SENSITIVE_FILES) {
      const f = files.find((x) => x.rel === rel);
      if (!f) continue; // correo.ts llega en la tarea 5
      for (const a of exportedActions(f.code)) {
        if (NO_DATA.has(`${rel}#${a.name}`)) continue;
        expect(/\bsensitive:\s*true\b/.test(a.body), `${rel}: ${a.name} no lleva sensitive: true`).toBe(true);
      }
    }
  });
```

Pasa con las acciones de hoy (`saveProfileAction`, `saveHealthAction`) y la nueva. Para comprobar que sí atrapa: quitarle un momento el `{ sensitive: true }` a `withdrawHealthAction`, verla fallar y regresarlo.

- [x] **Step 6: Correr y commit.**

Run: `P test tests/alumna-health.test.ts tests/write-guard.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/health.ts src/app/alumna/_acciones/salud.ts tests/alumna-health.test.ts tests/write-guard.test.ts
git commit -m "Alumnas: con el permiso de salud retirado nadie lee lesión ni embarazo, y «Borrar mis datos de salud»"
```

---

### Task 2: Mis datos: cambiar un dato sin tocar los demás

**Files:**
- Modify: `src/lib/alumna/profile.ts` (`assertBirthDate`, `profileChangeSchema`, `updateProfile`)
- Create: `src/lib/alumna/fechas.ts` (`birthdayLabel`)
- Modify: `src/app/alumna/_acciones/perfil.ts` (nueva `updateProfileAction`)
- Test: `tests/alumna-profile.test.ts`, `tests/alumna-fechas.test.ts`

- [x] **Step 1: Las pruebas que fallan.** En `tests/alumna-profile.test.ts`, cambiar la importación de `@/lib/alumna/profile`:

```ts
import { isProfileComplete, saveProfile, splitName, updateProfile } from '@/lib/alumna/profile';
```

Y agregar al final:

```ts
describe('Mis datos › Cambiar', () => {
  const LATER = new Date('2026-12-02T15:00:00Z');

  beforeEach(async () => {
    await saveProfile(db, id, DATOS, NOW);
  });

  it('cambia solo lo que llega', async () => {
    await updateProfile(db, id, { phone: '+1 415 555 0100' }, LATER);
    expect(await row()).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+1 415 555 0100', birthDate: '1995-03-14' });
    await updateProfile(db, id, { name: ' Sofi ', lastName: 'Martínez Ruiz' }, LATER);
    expect(await row()).toMatchObject({ name: 'Sofi', lastName: 'Martínez Ruiz', phone: '+1 415 555 0100' });
  });

  it('no mueve la fecha de los términos ni el «alumna desde»', async () => {
    const before = await row();
    await updateProfile(db, id, { birthDate: '1994-07-02' }, LATER);
    const after = await row();
    expect(after.birthDate).toBe('1994-07-02');
    expect(after.termsAcceptedAt).toEqual(before.termsAcceptedAt);
    expect(after.memberSince).toBe(before.memberSince);
  });

  it('lo que no es un dato suyo se ignora', async () => {
    await updateProfile(db, id, { name: 'Ana', email: 'otra@prueba.mx', termsVersion: 'x', active: false }, LATER);
    expect(await row()).toMatchObject({ name: 'Ana', email: 'sofia@prueba.mx', active: true });
  });

  it('revisa cada dato como Tus datos', async () => {
    await expect(updateProfile(db, id, { name: '  ' }, LATER)).rejects.toMatchObject({ field: 'name', message: 'Escribe tu nombre.' });
    await expect(updateProfile(db, id, { phone: '998 21' }, LATER)).rejects.toMatchObject({ field: 'phone' });
    await expect(updateProfile(db, id, { birthDate: '2027-01-01' }, LATER)).rejects.toMatchObject({ field: 'birthDate', message: 'Revisa tu fecha de nacimiento.' });
    await expect(updateProfile(db, id, { birthDate: '1995-02-30' }, LATER)).rejects.toMatchObject({ field: 'birthDate' });
    expect(await row()).toMatchObject({ name: 'Sofía', phone: '+52 998 214 5530', birthDate: '1995-03-14' });
  });

  it('sin ningún dato, el error va en español', async () => {
    await expect(updateProfile(db, id, {}, LATER)).rejects.toMatchObject({ message: 'Revisa los datos.' });
    await expect(updateProfile(db, id, null, LATER)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it('si la cuenta ya no existe, lo dice', async () => {
    await expect(updateProfile(db, 'no-existe', { name: 'Ana' }, LATER)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });
});
```

Crear `tests/alumna-fechas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { birthdayLabel } from '@/lib/alumna/fechas';

describe('fechas en palabras', () => {
  it('el cumpleaños va con día y mes (spec, lectura 2)', () => {
    expect(birthdayLabel('1995-03-14')).toBe('14 de marzo');
    expect(birthdayLabel('2000-12-01')).toBe('1 de diciembre');
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-profile.test.ts tests/alumna-fechas.test.ts`
Expected: FAIL con «updateProfile is not a function» y «Cannot find module '@/lib/alumna/fechas'».

- [x] **Step 3: Implementar.** En `src/lib/alumna/profile.ts`, después de `isRealDate`, agregar:

```ts
/** Un día de verdad, no del futuro (día de Cancún) ni de antes de 1900. */
function assertBirthDate(iso: string, now: Date): void {
  if (!isRealDate(iso) || iso > studioDate(now) || iso < '1900-01-01') {
    throw new UserFacingError('Revisa tu fecha de nacimiento.', 'birthDate');
  }
}
```

En `saveProfile`, cambiar las líneas de la fecha (sin cambiar lo que hace):

```ts
  const input = parseInput(profileSchema, raw);
  const today = studioDate(now);
  assertBirthDate(input.birthDate, now);
```

Y al final del archivo (antes de `isProfileComplete` o después, da igual):

```ts
/** Mis datos › «Cambiar»: uno o varios de sus datos. Lo que no llega no se toca; lo que no es un dato suyo se ignora. */
// Se arma de nuevo con `z.object` para que «no llegó un formulario» también diga «Revisa los datos.».
export const profileChangeSchema = z
  .object(profileSchema.partial().shape, { error: 'Revisa los datos.' })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Revisa los datos.' });

/**
 * Cambia sus datos desde Mis datos. No toca los términos aceptados ni «alumna desde» (eso pasa una vez, en Tus datos).
 */
export async function updateProfile(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(profileChangeSchema, raw);
  if (input.birthDate !== undefined) assertBirthDate(input.birthDate, now);
  // Drizzle no toca las columnas que llegan como undefined: solo cambia lo que mandó.
  const rows = await db
    .update(student)
    .set({ ...input, updatedAt: now })
    .where(eq(student.id, studentId))
    .returning({ id: student.id });
  if (rows.length === 0) throw new UserFacingError('No encontramos tu cuenta. Entra de nuevo.');
}
```

Crear `src/lib/alumna/fechas.ts`:

```ts
/*
 * Fechas en palabras para la cuenta de la alumna. Reciben días de Cancún ("1995-03-14"), sin hora.
 */

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export function birthdayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
```

- [x] **Step 4: La acción.** En `src/app/alumna/_acciones/perfil.ts`, cambiar la importación y agregar al final:

```ts
import { saveProfile, updateProfile } from '@/lib/alumna/profile';
```

```ts
/** Mis datos › «Cambiar». Sus datos no llegan al registro del servidor si la base falla. */
export async function updateProfileAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await updateProfile(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}
```

- [x] **Step 5: Correr y commit.**

Run: `P test tests/alumna-profile.test.ts tests/alumna-fechas.test.ts tests/write-guard.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/profile.ts src/lib/alumna/fechas.ts src/app/alumna/_acciones/perfil.ts tests/alumna-profile.test.ts tests/alumna-fechas.test.ts
git commit -m "Alumnas: Mis datos cambia un dato sin tocar los demás"
```

---

### Task 3: Los correos del cambio de correo

El código va al correo nuevo, como el de entrar (sin enlace; en iPhone un enlace abre Safari y deja sin sesión a la app instalada). Al terminar, al correo de antes le llega «Cambió tu correo de LÜMA»: **el mismo correo del panel** (`emailChangedEmail`), con un dato más, `donde`, que cambia «al panel» por «a la app de LÜMA». El panel no cambia (`donde` vale `'panel'` si no se pasa). Los textos nuevos van a `PENDIENTES-FABLE.md` en la tarea 10.

**Files:**
- Modify: `src/lib/email/templates.ts`
- Modify: `scripts/vista-correos.ts`
- Test: `tests/email-codigo.test.ts`

- [x] **Step 1: Las pruebas que fallan.** En `tests/email-codigo.test.ts`, cambiar la importación y agregar al final:

```ts
import { codeEmail, emailChangeCodeEmail, emailChangedEmail } from '@/lib/email/templates';
```

```ts
describe('emailChangeCodeEmail', () => {
  const m = emailChangeCodeEmail({ code: '482917', minutes: 10, footer, assetsBase });

  it('lleva el código en el asunto y en el cuerpo, y dice para qué es', () => {
    expect(m.subject).toBe('482917 es tu código para cambiar tu correo');
    expect(m.text).toContain('482917');
    expect(m.html).toContain('482917');
    expect(m.text).toContain('Mis datos');
  });

  it('dice cuándo vence y que sin el código nada cambia', () => {
    expect(m.text).toContain('10 minutos');
    expect(m.text).toContain('tu cuenta sigue con el correo de antes');
  });

  it('lleva el pie del estudio y ningún enlace para entrar', () => {
    expect(m.text).toContain('Av. Las Torres');
    expect(m.html).not.toContain('/api/');
    expect(m.html).not.toContain('reservas.');
  });
});

describe('emailChangedEmail para una alumna', () => {
  const m = emailChangedEmail({ name: 'Sofía', donde: 'app', footer, assetsBase });

  it('le avisa al correo de antes que ya no sirve para entrar a la app', () => {
    expect(m.subject).toBe('Cambió tu correo de LÜMA');
    expect(m.text).toContain('Hola, Sofía: desde hoy entras a la app de LÜMA con tu correo nuevo');
    expect(m.text).toContain('Este ya no sirve para entrar');
    expect(m.text).toContain('¿No fuiste tú?');
  });

  it('no lleva el correo nuevo ni un enlace', () => {
    expect(m.text).not.toContain('@');
    expect(m.html).not.toContain('/api/');
  });

  it('sin donde, sigue siendo el del panel', () => {
    expect(emailChangedEmail({ name: 'Ana', footer, assetsBase }).text).toContain('desde hoy entras al panel');
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/email-codigo.test.ts`
Expected: FAIL con «emailChangeCodeEmail is not a function».

- [x] **Step 3: Implementar.** En `src/lib/email/templates.ts`, después de `codeEmail`:

```ts
/** A una alumna, al correo nuevo: el código para cambiar su correo en Mis datos. Sin enlace, como el de entrar. */
export function emailChangeCodeEmail(opts: { code: string; minutes: number; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = `${opts.code} es tu código para cambiar tu correo`;
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Escríbelo en Mis datos para entrar a LÜMA con este correo. Vence en ${opts.minutes} minutos.`,
      eyebrow: 'Tu cuenta',
      heading: 'Tu código para cambiar tu correo',
      intro: ['Escribe este código en Mis datos, en la app de LÜMA. Desde ese momento entras con este correo.'],
      details: [
        { label: 'Código', value: opts.code },
        { label: 'Vence', value: `En ${opts.minutes} minutos` },
      ],
      after: ['Si no lo pediste, ignora este correo: tu cuenta sigue con el correo de antes.'],
      help: '¿Algo no cuadra?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque alguien quiere usarlo en su cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}

```

Y en `emailChangedEmail` (la del panel, más abajo en el mismo archivo), agregar `donde` y usarlo en sus dos frases; lo demás queda igual:

```ts
/** Al correo de antes, cuando el cambio ya quedó (del panel o de la app de la alumna). No dice cuál es el nuevo. */
export function emailChangedEmail(opts: { name: string; donde?: 'panel' | 'app'; footer: EmailFooter; assetsBase: string }): Omit<EmailMessage, 'to'> {
  const subject = 'Cambió tu correo de LÜMA';
  const a = opts.donde === 'app' ? 'a la app de LÜMA' : 'al panel';
  return {
    subject,
    ...renderEmail({
      subject,
      preheader: `Desde hoy entras ${a} con otro correo.`,
      eyebrow: 'Tu cuenta',
      heading: 'Cambió tu correo',
      intro: [`Hola, ${opts.name}: desde hoy entras ${a} con tu correo nuevo. Este ya no sirve para entrar.`],
      help: '¿No fuiste tú?',
      signoff: 'Nos vemos en el estudio,',
      reason: 'Recibes este correo porque era el de tu cuenta de LÜMA Pilates.',
      footer: opts.footer,
      assetsBase: opts.assetsBase,
    }),
  };
}
```

- [x] **Step 4: En la vista de correos.** En `scripts/vista-correos.ts`, cambiar la importación y agregar dos renglones a `correos`:

```ts
import { accountEmail, codeEmail, emailChangeCodeEmail, emailChangedEmail, requestEmail, tokenEmail } from '@/lib/email/templates';
```

(Si `emailChangedEmail` ya estaba importada, no repetirla.)

```ts
  'codigo-alumna': codeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
  'codigo-cambiar-correo': emailChangeCodeEmail({ code: '482917', minutes: 10, footer, assetsBase }),
  'correo-cambiado-alumna': emailChangedEmail({ name: 'Sofía', donde: 'app', footer, assetsBase }),
```

(Si el 2e-avisos ya agregó sus correos aquí, conservar los suyos.)

- [x] **Step 5: Correr, mirar y commit.**

Run: `P test tests/email-codigo.test.ts`, `P correos:vista`, `P exec tsc --noEmit` y `P lint`
Expected: PASS; abrir `.correos-vista/codigo-cambiar-correo.html` y `correo-cambiado-alumna.html` en el navegador: el código grande como en el de entrar y el pie del estudio.

```bash
git add src/lib/email/templates.ts scripts/vista-correos.ts tests/email-codigo.test.ts
git commit -m "Correos: el código para cambiar el correo de una alumna y el aviso al correo de antes"
```

---

### Task 4: Cambiar el correo en Better Auth (desde el servidor)

Se enciende `changeEmail` en el plugin de códigos y su correo sale con la plantilla de la tarea 3. Sus dos rutas **siguen apagadas por fuera** (lectura 4): `disabledPaths` solo cierra las peticiones HTTP (`onRequest` del router de Better Auth); `alumnaAuth.api` sí llega. Revisado en `node_modules/better-auth/dist/api/index.mjs` (líneas 168-171) y en `plugins/email-otp/routes.mjs` (`requestEmailChangeEmailOTP` y `changeEmailEmailOTP`, con `sensitiveSessionMiddleware`: sesión de la base, sin exigir que sea reciente).

**Files:**
- Modify: `src/lib/alumna-auth.ts`
- Test: `tests/alumna-auth.test.ts`

- [x] **Step 1: Las pruebas que fallan.** En `tests/alumna-auth.test.ts`, agregar al final:

```ts
describe('cambiar el correo (desde el servidor)', () => {
  const NUEVO = 'sofia.nueva@prueba.mx';

  it('el código llega al correo nuevo; hasta confirmarlo sigue el de antes, y con él cambia', async () => {
    const headers = new Headers({ cookie: cookieOf(await enter('sofia@prueba.mx')) });
    await auth.api.requestEmailChangeEmailOTP({ body: { newEmail: NUEVO }, headers });
    const sent = emailSpy.mock.calls.at(-1)![0];
    expect(sent.to).toBe(NUEVO);
    expect(sent.subject).toMatch(/^\d{6} es tu código para cambiar tu correo$/);
    expect((await db.select().from(student))[0].email).toBe('sofia@prueba.mx');

    await auth.api.changeEmailEmailOTP({ body: { newEmail: NUEVO, otp: lastCode() }, headers });
    expect((await db.select().from(student))[0]).toMatchObject({ email: NUEVO, emailVerified: true });
    // Con el correo nuevo entra a la misma cuenta.
    await enter(NUEVO);
    expect(await db.select().from(student)).toHaveLength(1);
  });

  it('por fuera, sus rutas siguen respondiendo 404', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    expect((await post('/email-otp/request-email-change', { newEmail: NUEVO }, { cookie })).status).toBe(404);
    expect((await post('/email-otp/change-email', { newEmail: NUEVO, otp: '123456' }, { cookie })).status).toBe(404);
    expect(DISABLED_ALUMNA_AUTH_PATHS).toEqual(expect.arrayContaining(['/email-otp/request-email-change', '/email-otp/change-email', '/change-email']));
  });

  it('a un correo que ya tiene cuenta no le manda código, y responde igual', async () => {
    await enter(NUEVO);
    const headers = new Headers({ cookie: cookieOf(await enter('sofia@prueba.mx')) });
    emailSpy.mockClear();
    await expect(auth.api.requestEmailChangeEmailOTP({ body: { newEmail: NUEVO }, headers })).resolves.toMatchObject({ success: true });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('sin sesión no se puede', async () => {
    await expect(auth.api.requestEmailChangeEmailOTP({ body: { newEmail: NUEVO }, headers: new Headers() })).rejects.toMatchObject({ statusCode: 401 });
  });

  it('en producción los códigos salen en segundo plano; en pruebas se esperan', () => {
    expect(auth.options.advanced?.backgroundTasks).toBeUndefined();
    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(typeof createAlumnaAuth(db).options.advanced?.backgroundTasks?.handler).toBe('function');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-auth.test.ts`
Expected: FAIL en la primera con «Change email with OTP is disabled» y en la de producción (las otras tres pueden pasar ya: lo confirman). Si `createAlumnaAuth` pide algo más en producción (por ejemplo `BETTER_AUTH_SECRET` o la URL), ponerlo con `vi.stubEnv` en esa misma prueba.

- [x] **Step 3: Implementar.** En `src/lib/alumna-auth.ts`:

1. Cambiar la importación de las plantillas:

```ts
import { codeEmail, emailChangeCodeEmail } from '@/lib/email/templates';
```

2. En `DISABLED_ALUMNA_AUTH_PATHS`, cambiar el comentario del bloque del plugin (las rutas se quedan):

```ts
  // Del plugin de códigos, lo que no es entrar. El cambio de correo está encendido, pero solo desde el servidor
  // (src/lib/alumna/email-change.ts, con su límite y su aviso al correo de antes): por fuera sus rutas dan 404.
```

3. En `emailOTP({ … })`, agregar `changeEmail` y cambiar `sendVerificationOTP`:

```ts
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: CODE_ATTEMPTS,
        storeOTP: 'encrypted',
        rateLimit: { window: 60, max: 20 },
        // Mis datos › Cambiar correo: el código va al correo nuevo. No se pide otro al de antes: ya tiene su sesión.
        changeEmail: { enabled: true, verifyCurrentEmail: false },
        ...(fixed ? { generateOTP: () => fixed } : {}),
        sendVerificationOTP: async ({ email, otp, type }) => {
          const make = type === 'sign-in' ? codeEmail : type === 'change-email' ? emailChangeCodeEmail : null;
          if (!make) return;
          try {
            const footer = await loadEmailFooter(database);
            await sendEmail({ to: email, ...make({ code: otp, minutes: CODE_MINUTES, footer, assetsBase: emailAssetsBase() }) });
          } catch (err) {
            // La ruta responde 200 de todos modos (Better Auth no revela si salió) y la pantalla ofrece «Reenviar».
            // Solo el tipo de error: su mensaje puede traer el cuerpo de la respuesta del proveedor (con el correo).
            // No se relanza: Better Auth lo atraparía y su registro escribiría el error completo, con ese mensaje.
            const what = type === 'sign-in' ? 'el código para entrar' : 'el código para cambiar el correo';
            console.error(`[correo] no salió ${what} de una alumna`, err instanceof Error ? err.name : 'error desconocido');
          }
        },
      }),
```

(Conservar los comentarios de `storeOTP` y `rateLimit` que ya están.)

4. En `advanced`, después de `ipAddress` (corrección 7):

```ts
      // En producción los correos con código salen en segundo plano: pedir un código tarda lo mismo aunque el correo
      // nuevo ya tenga cuenta (Better Auth entonces no manda nada) y no revela por el tiempo que existe. El envío ya
      // atrapa sus propios errores (sendVerificationOTP). En pruebas se espera el envío: leen el código enseguida.
      ...(process.env.NODE_ENV === 'production' ? { backgroundTasks: { handler: (p: Promise<unknown>) => void p.catch(() => undefined) } } : {}),
```

(Revisado en `node_modules/better-auth/dist/context/create-context.mjs`: con `backgroundTasks.handler`, `runInBackgroundOrAwait` no espera el envío; sin él, lo espera. El servidor de Railway es un Node que sigue corriendo, así que el envío termina después de responder.)

- [x] **Step 4: Correr y commit.**

Run: `P test tests/alumna-auth.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS (también «si el correo no sale, nada del registro del servidor trae el correo de la alumna ni el código» y «las rutas apagadas responden 404»).

```bash
git add src/lib/alumna-auth.ts tests/alumna-auth.test.ts
git commit -m "Alumnas: cambiar el correo con un código al correo nuevo, solo desde el servidor"
```

---

### Task 5: Cambiar el correo: límite, errores y acciones

**Files:**
- Modify: `src/lib/client-ip.ts` (nueva `clientIpFrom`)
- Create: `src/lib/alumna/email-change.ts`
- Create: `src/app/alumna/_acciones/correo.ts`
- Test: `tests/client-ip.test.ts`, `tests/alumna-email-change.test.ts`

- [x] **Step 1: La IP desde una acción.** En `tests/client-ip.test.ts`, agregar `clientIpFrom` a la importación de `@/lib/client-ip` y esta prueba:

```ts
describe('clientIpFrom', () => {
  it('lee la IP de los encabezados, como clientIp de la petición', () => {
    expect(clientIpFrom(new Headers({ 'x-real-ip': '10.0.0.7' }))).toBe('10.0.0.7');
    expect(clientIpFrom(new Headers({ 'x-real-ip': 'no es una ip' }))).toBe('local');
    expect(clientIpFrom(new Headers())).toBe('local');
  });
});
```

Si el archivo no importa `describe`, `expect` o `it` de `vitest`, agregarlos.

- [x] **Step 2: Las pruebas del cambio de correo.** Crear `tests/alumna-email-change.test.ts`:

```ts
import { inspect } from 'node:util';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { CODES_PER_EMAIL } from '@/lib/alumna/code-limit';
import { EMAIL_TAKEN, SAME_EMAIL, confirmEmailChange, createEmailChangeLimiter, requestEmailChange } from '@/lib/alumna/email-change';
import { createTestDb } from './helpers/db';

const BASE = 'http://reservas.localhost:3000';
const VIEJO = 'sofia@prueba.mx';
const NUEVO = 'sofia.nueva@prueba.mx';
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
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
});

/** Cada petición con su IP (el límite de Better Auth es por IP). */
function post(path: string, body: unknown) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.2.${Math.floor(n / 250)}.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
}
const lastMail = () => emailSpy.mock.calls.at(-1)![0];
const lastCode = () => lastMail().text.match(/\b\d{6}\b/)![0];

/** Entra con código y devuelve los encabezados de su sesión, como los recibe una acción de servidor. */
async function enter(email: string): Promise<Headers> {
  expect((await post('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
  const res = await post('/sign-in/email-otp', { email, otp: lastCode() });
  expect(res.status).toBe(200);
  return new Headers({ cookie: res.headers.get('set-cookie')!.split(';')[0], 'x-real-ip': '10.9.9.9' });
}

/** Sofía con su sesión: quién es (como `Alumna`) y sus encabezados. */
async function sofia() {
  const headers = await enter(VIEJO);
  const [row] = await db.select().from(student).where(eq(student.email, VIEJO));
  await db.update(student).set({ name: 'Sofía' }).where(eq(student.id, row.id));
  return { headers, who: { id: row.id, email: VIEJO, name: 'Sofía' } };
}

const email = async () => (await db.select({ email: student.email }).from(student))[0].email;

describe('pedir el código', () => {
  it('lo manda al correo nuevo, limpio; hasta confirmarlo sigue el de antes', async () => {
    const { headers, who } = await sofia();
    await requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: '  Sofia.Nueva@Prueba.MX ' }, headers });
    expect(lastMail().to).toBe(NUEVO);
    expect(await email()).toBe(VIEJO);
  });

  it('con su mismo correo, lo dice junto al campo y no manda nada', async () => {
    const { headers, who } = await sofia();
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: 'SOFIA@prueba.mx' }, headers })).rejects.toMatchObject({ message: SAME_EMAIL, field: 'newEmail' });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('un correo mal escrito, junto al campo', async () => {
    const { headers, who } = await sofia();
    await expect(requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: 'sofia@' }, headers })).rejects.toMatchObject({ message: 'Revisa el correo, parece que le falta algo.', field: 'newEmail' });
    await expect(requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: null, headers })).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it(`al código número ${CODES_PER_EMAIL + 1} para el mismo correo nuevo, pide esperar`, async () => {
    const { headers, who } = await sofia();
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) await requestEmailChange(auth, limiter, { who, raw: { newEmail: NUEVO }, headers });
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, limiter, { who, raw: { newEmail: NUEVO }, headers })).rejects.toMatchObject({
      message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
      field: 'newEmail',
    });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it(`una alumna no puede pedir más de ${CODES_PER_EMAIL} códigos aunque cambie de correo nuevo`, async () => {
    const { headers, who } = await sofia();
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) await requestEmailChange(auth, limiter, { who, raw: { newEmail: `otro${i}@prueba.mx` }, headers });
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, limiter, { who, raw: { newEmail: 'otro-mas@prueba.mx' }, headers })).rejects.toMatchObject({
      message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
      field: 'newEmail',
    });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('a un correo que ya tiene cuenta: responde igual, no manda nada y cuenta en el límite', async () => {
    await enter(NUEVO); // otra alumna ya entra con ese correo
    const { headers, who } = await sofia();
    const limiter = createEmailChangeLimiter();
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, limiter, { who, raw: { newEmail: NUEVO }, headers })).resolves.toBeUndefined();
    expect(emailSpy).not.toHaveBeenCalled();
    // Confirmar con cualquier código dice lo mismo que un código equivocado: nada revela que ese correo existe.
    await expect(confirmEmailChange(auth, db, { who, raw: { newEmail: NUEVO, otp: '123456' }, headers })).rejects.toMatchObject({
      message: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
      field: 'otp',
    });
    for (let i = 1; i < CODES_PER_EMAIL; i++) await requestEmailChange(auth, limiter, { who, raw: { newEmail: NUEVO }, headers });
    await expect(requestEmailChange(auth, limiter, { who, raw: { newEmail: NUEVO }, headers })).rejects.toMatchObject({ field: 'newEmail' });
  });
});

describe('confirmar con el código', () => {
  it('cambia el correo y le avisa al de antes', async () => {
    const { headers, who } = await sofia();
    await requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: NUEVO }, headers });
    expect(await confirmEmailChange(auth, db, { who, raw: { newEmail: NUEVO, otp: lastCode() }, headers })).toEqual({ email: NUEVO });
    expect(await email()).toBe(NUEVO);
    expect(lastMail()).toMatchObject({ to: VIEJO, subject: 'Cambió tu correo de LÜMA' });
  });

  it('un código equivocado lo dice junto al código, como al entrar', async () => {
    const { headers, who } = await sofia();
    await requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: NUEVO }, headers });
    const wrong = lastCode() === '111111' ? '222222' : '111111';
    await expect(confirmEmailChange(auth, db, { who, raw: { newEmail: NUEVO, otp: wrong }, headers })).rejects.toMatchObject({
      message: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
      field: 'otp',
    });
    await expect(confirmEmailChange(auth, db, { who, raw: { newEmail: NUEVO, otp: '12a' }, headers })).rejects.toMatchObject({ message: 'Escribe los 6 números del código.', field: 'otp' });
    expect(await email()).toBe(VIEJO);
  });

  it('si mientras tanto alguien se quedó con ese correo, lo dice', async () => {
    const { headers, who } = await sofia();
    await requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    await enter(NUEVO);
    await expect(confirmEmailChange(auth, db, { who, raw: { newEmail: NUEVO, otp: code }, headers })).rejects.toMatchObject({ message: EMAIL_TAKEN, field: 'newEmail' });
    expect(await db.select().from(student).where(eq(student.id, who.id))).toMatchObject([{ email: VIEJO }]);
  });

  it('si el aviso al de antes no sale, el cambio queda y el registro no trae ningún correo', async () => {
    const { headers, who } = await sofia();
    await requestEmailChange(auth, createEmailChangeLimiter(), { who, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    emailSpy.mockRejectedValueOnce(new Error(`Resend rechazó ${VIEJO}`));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await confirmEmailChange(auth, db, { who, raw: { newEmail: NUEVO, otp: code }, headers });
      expect(await email()).toBe(NUEVO);
      const logged = spy.mock.calls.flat().map((a) => inspect(a, { depth: 5 })).join('\n');
      expect(logged).toContain('aviso de correo cambiado');
      expect(logged).not.toContain('sofia');
    } finally {
      spy.mockRestore();
    }
  });
});
```

- [x] **Step 3: Correrlas y verlas fallar.**

Run: `P test tests/client-ip.test.ts tests/alumna-email-change.test.ts`
Expected: FAIL con «clientIpFrom is not a function» y «Cannot find module '@/lib/alumna/email-change'».

- [x] **Step 4: `clientIpFrom`.** En `src/lib/client-ip.ts`, reemplazar `clientIp` por:

```ts
/** IP real, o "local" si no hay (en la computadora no pasa por el proxy). Desde una acción de servidor, con sus encabezados. */
export function clientIpFrom(headers: Headers): string {
  const v = headers.get(IP_HEADER)?.trim();
  if (v && isIP(v)) return v;
  if (process.env.NODE_ENV === 'production' && !avisado) {
    avisado = true;
    console.warn(
      '[ip] Una petición llegó sin X-Real-IP: los límites de intentos se comparten entre todas las personas. Revisa que app.lumapilates.mx vaya sin la nube naranja de Cloudflare.',
    );
  }
  return 'local';
}

/** IP real de una petición, o "local" si no hay. */
export function clientIp(request: Request): string {
  return clientIpFrom(request.headers);
}
```

- [x] **Step 5: El cambio de correo.** Crear `src/lib/alumna/email-change.ts`:

```ts
import { isAPIError } from 'better-auth/api';
import { z } from 'zod';
import type { Db } from '@/db';
import { ALUMNA_AUTH_ERRORS, type AlumnaAuth } from '@/lib/alumna-auth';
import { authMessage } from '@/lib/alumna/auth-messages';
import { CODE_WINDOW_MS, CODES_PER_EMAIL, createCodeLimiter } from '@/lib/alumna/code-limit';
import { errorSummary } from '@/lib/alumna/safe-log';
import { clientIpFrom } from '@/lib/client-ip';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError } from '@/lib/errors';
import { createRateLimiter } from '@/lib/rate-limit';
import { parseInput } from '@/lib/validation';

/*
 * Mis datos › Cambiar correo. Se manda un código al correo nuevo y, con él, la cuenta cambia de correo; hasta
 * confirmarlo sigue entrando con el de antes (spec, sección 2). Usa el plugin de códigos de Better Auth desde el
 * servidor: sus rutas siguen apagadas por fuera (src/lib/alumna-auth.ts, lectura 4 del plan del 2f-cuenta).
 */

const BAD_EMAIL = 'Revisa el correo, parece que le falta algo.';
export const SAME_EMAIL = 'Ese ya es tu correo.';
export const EMAIL_TAKEN = 'Ese correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.';

const newEmail = z.string({ error: 'Revisa los datos.' }).trim().toLowerCase().max(254, BAD_EMAIL).pipe(z.email(BAD_EMAIL));
const requestSchema = z.object({ newEmail }, { error: 'Revisa los datos.' });
const confirmSchema = z.object(
  { newEmail, otp: z.string({ error: 'Revisa los datos.' }).trim().regex(/^\d{6}$/, 'Escribe los 6 números del código.') },
  { error: 'Revisa los datos.' },
);

export type EmailChangeLimiter = { allow(studentId: string, newEmail: string, ip: string, now?: number): boolean };

/**
 * Cuántos códigos para cambiar el correo cada 15 minutos: 5 por alumna (así nadie con cuenta manda correos de LÜMA
 * a muchos correos ajenos), y además 5 por correo nuevo y 20 por IP, como entrar. Primero la alumna: si ya no puede,
 * no gasta el cupo de la IP ni el del correo.
 */
export function createEmailChangeLimiter(): EmailChangeLimiter {
  const byStudent = createRateLimiter(CODES_PER_EMAIL, CODE_WINDOW_MS);
  const codes = createCodeLimiter();
  return { allow: (studentId, to, ip, now = Date.now()) => byStudent(studentId, now) && codes.allow(to, ip, now) };
}

export const emailChangeLimiter: EmailChangeLimiter = createEmailChangeLimiter();

type Who = { id: string; email: string; name: string };
type Input = { who: Who; raw: unknown; headers: Headers };

/** Un error de Better Auth en palabras para la alumna, junto al campo que toca. Lo que no conoce, sigue su camino. */
function toUserError(err: unknown): never {
  if (isAPIError(err)) {
    const code = typeof err.body?.code === 'string' ? err.body.code : undefined;
    if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED' || code === 'TOO_MANY_ATTEMPTS') throw new UserFacingError(authMessage({ code }), 'otp');
    if (code === 'EMAIL_ALREADY_IN_USE' || err.body?.message === 'Email already in use') throw new UserFacingError(EMAIL_TAKEN, 'newEmail');
  }
  throw err;
}

/**
 * Manda el código al correo nuevo. Si ese correo ya tiene cuenta, Better Auth no lo manda y responde igual
 * (no revela que existe).
 */
export async function requestEmailChange(auth: AlumnaAuth, limiter: EmailChangeLimiter, input: Input): Promise<void> {
  const { newEmail: to } = parseInput(requestSchema, input.raw);
  if (to === input.who.email.toLowerCase()) throw new UserFacingError(SAME_EMAIL, 'newEmail');
  if (!limiter.allow(input.who.id, to, clientIpFrom(input.headers))) throw new UserFacingError(authMessage({ code: ALUMNA_AUTH_ERRORS.tooManyCodes }), 'newEmail');
  try {
    await auth.api.requestEmailChangeEmailOTP({ body: { newEmail: to }, headers: input.headers });
  } catch (err) {
    toUserError(err);
  }
}

/** Con el código, la cuenta cambia de correo (y su cookie se renueva con él). Después se le avisa al de antes. */
export async function confirmEmailChange(auth: AlumnaAuth, db: Db, input: Input): Promise<{ email: string }> {
  const { newEmail: to, otp } = parseInput(confirmSchema, input.raw);
  try {
    await auth.api.changeEmailEmailOTP({ body: { newEmail: to, otp }, headers: input.headers });
  } catch (err) {
    toUserError(err);
  }
  await tellOldEmail(db, input.who);
  return { email: to };
}

/** «Cambió tu correo de LÜMA», al de antes, por si no fue ella. Si no sale, el cambio ya quedó: solo se anota el tipo de error. */
async function tellOldEmail(db: Db, who: Who): Promise<void> {
  try {
    const footer = await loadEmailFooter(db);
    await sendEmail({ to: who.email, ...emailChangedEmail({ name: who.name, donde: 'app', footer, assetsBase: emailAssetsBase() }) });
  } catch (err) {
    console.error('[correo] no salió el aviso de correo cambiado de una alumna', errorSummary(err));
  }
}
```

- [x] **Step 6: Las acciones.** Crear `src/app/alumna/_acciones/correo.ts`:

```ts
'use server';

import { headers } from 'next/headers';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { alumnaAuth } from '@/lib/alumna-auth';
import { runAlumnaAction } from '@/lib/alumna/action';
import { confirmEmailChange, emailChangeLimiter, requestEmailChange } from '@/lib/alumna/email-change';

/** Mis datos › Cambiar correo: manda el código al correo nuevo. Hasta confirmarlo sigue entrando con el de antes. */
export async function requestEmailChangeAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await requestEmailChange(alumnaAuth, emailChangeLimiter, { who: alumna, raw, headers: await headers() });
      return undefined;
    },
    { sensitive: true },
  );
}

/** Mis datos › el código del correo nuevo: con él la cuenta cambia de correo y al de antes le avisamos. */
export async function confirmEmailChangeAction(raw: unknown): Promise<ActionResult<{ email: string }>> {
  return runAlumnaAction((alumna) => confirmEmailChangeWith(alumna, raw), { sensitive: true });
}

async function confirmEmailChangeWith(alumna: { id: string; email: string; name: string }, raw: unknown) {
  return confirmEmailChange(alumnaAuth, db, { who: alumna, raw, headers: await headers() });
}
```

(`confirmEmailChangeWith` no se exporta: un archivo `'use server'` solo exporta acciones.)

- [x] **Step 7: Correr y commit.**

Run: `P test tests/client-ip.test.ts tests/alumna-email-change.test.ts tests/alumna-auth.test.ts tests/write-guard.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. Si «si mientras tanto alguien se quedó con ese correo» falla porque el error de Better Auth llega con otro `code` o mensaje, leer qué llega (`err.body`) y ajustar la condición de `toUserError`, no la prueba.

```bash
git add src/lib/client-ip.ts src/lib/alumna/email-change.ts src/app/alumna/_acciones/correo.ts tests/client-ip.test.ts tests/alumna-email-change.test.ts
git commit -m "Alumnas: cambiar el correo con su límite, sus errores en palabras y el aviso al correo de antes"
```

---

### Task 6: Los datos del estudio para la cuenta

Escríbenos y Términos y privacidad enseñan el teléfono, el WhatsApp, el correo, la ciudad y el horario de atención. Salen de «Datos del estudio» (`contacto`, `direccion` y `horario` de `setting`), nunca del código.

**El archivo se llama `contacto.ts`, no `estudio.ts`:** el 2c crea `src/lib/alumna/estudio.ts` (`loadEstudio`, la duración y el cupo de la vitrina) y `tests/alumna-estudio.test.ts`. No tocar esos dos.

**Files:**
- Create: `src/lib/alumna/contacto.ts`
- Test: `tests/alumna-contacto.test.ts`

- [x] **Step 1: Las pruebas que fallan.** Crear `tests/alumna-contacto.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { loadStudioContact, studioContactFrom, whatsappLink } from '@/lib/alumna/contacto';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { SETTING_SCHEMAS } from '@/lib/settings/schemas';
import { createTestDb } from './helpers/db';

/** Al leerse de la base, el horario pasa por su esquema (normalizeRows arma de nuevo sus textos). */
const HORARIO = SETTING_SCHEMAS.horario.parse(SEED_SETTINGS.horario).renglones.map((r) => `${r.dias} · ${r.horas}`);

describe('los datos del estudio', () => {
  it('salen de los ajustes, listos para la pantalla', () => {
    expect(studioContactFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, horario: SEED_SETTINGS.horario })).toEqual({
      telefono: { texto: '+52 998 407 8307', url: 'tel:+529984078307' },
      whatsapp: { texto: '+52 998 407 8307', digits: '529984078307' },
      correo: 'lumapilates.cun@gmail.com',
      ciudad: 'Cancún, Quintana Roo, México',
      horario: ['Lunes a Sábado · 6AM - 11AM · 5PM - 10PM', 'Domingo · Cerrado'],
    });
  });

  it('sin ajustes, nada', () => {
    expect(studioContactFrom({})).toEqual({ telefono: null, whatsapp: null, correo: null, ciudad: null, horario: [] });
  });

  it('se leen de la base', async () => {
    const db = await createTestDb();
    expect(await loadStudioContact(db)).toEqual({ telefono: null, whatsapp: null, correo: null, ciudad: null, horario: [] });
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'horario', value: SEED_SETTINGS.horario },
    ]);
    expect(await loadStudioContact(db)).toMatchObject({ whatsapp: { digits: '529984078307' }, ciudad: null, horario: HORARIO });
  });
});

describe('whatsappLink', () => {
  it('abre el chat con el mensaje ya escrito', () => {
    expect(whatsappLink('529984078307', 'Hola, soy Sofía Martínez. ¿Tienen lugar?')).toBe(
      'https://wa.me/529984078307?text=Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez.%20%C2%BFTienen%20lugar%3F',
    );
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-contacto.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/contacto'».

- [x] **Step 3: Implementar.** Crear `src/lib/alumna/contacto.ts`:

```ts
import type { DbOrTx } from '@/db';
import { whatsappDisplay } from '@/lib/phone';
import type { SettingValue } from '@/lib/settings/schemas';
import { readAllSettings } from '@/lib/settings/service';

/**
 * El contacto del estudio para la app de la alumna, de «Datos del estudio». Se lee lo guardado (no la última
 * publicación): en la app se ve al guardar. Un dato que falta sale vacío y su pieza no se pinta.
 */
export type StudioContact = {
  /** "+52 998 407 8307" y su liga para llamar. */
  telefono: { texto: string; url: string } | null;
  /** Para leerlo y para armar la liga de WhatsApp (`whatsappLink`). */
  whatsapp: { texto: string; digits: string } | null;
  correo: string | null;
  /** "Cancún, Quintana Roo, México", como la web. */
  ciudad: string | null;
  /** El horario de atención, un renglón por grupo de días: "Lunes a Sábado · 6AM - 11AM · 5PM - 10PM". */
  horario: string[];
};

type Settings = {
  contacto?: SettingValue<'contacto'> | null;
  direccion?: SettingValue<'direccion'> | null;
  horario?: SettingValue<'horario'> | null;
};

export function studioContactFrom(s: Settings): StudioContact {
  const tel = s.contacto?.telefono?.trim();
  const wa = s.contacto?.whatsapp?.trim();
  const ciudad = s.direccion?.ciudad?.trim();
  return {
    telefono: tel ? { texto: tel, url: `tel:${tel.replace(/[^\d+]/g, '')}` } : null,
    whatsapp: wa ? { texto: whatsappDisplay(wa), digits: wa } : null,
    correo: s.contacto?.correo?.trim() || null,
    ciudad: ciudad ? [ciudad, s.direccion?.estado?.trim(), 'México'].filter(Boolean).join(', ') : null,
    horario: (s.horario?.renglones ?? []).map((r) => `${r.dias} · ${r.horas}`),
  };
}

export async function loadStudioContact(db: DbOrTx): Promise<StudioContact> {
  const s = await readAllSettings(db);
  return studioContactFrom({ contacto: s.contacto?.value, direccion: s.direccion?.value, horario: s.horario?.value });
}

/** El chat de WhatsApp del estudio con el mensaje ya escrito (ella lo puede cambiar antes de mandarlo). */
export function whatsappLink(digits: string, text: string): string {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
```

- [x] **Step 4: Correr y commit.**

Run: `P test tests/alumna-contacto.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/contacto.ts tests/alumna-contacto.test.ts
git commit -m "Alumnas: el contacto y el horario del estudio, de los Datos del estudio"
```

---

### Task 7: Los textos legales como ajuste editable

Términos, Privacidad y el permiso de salud pasan a un ajuste, `textosLegales` (lecturas 8 a 11). Sus textos de arranque son los de la web (`web\src\pages\terminos.astro` y `privacidad.astro`, que el usuario puede leer en `..\..\web`) y el permiso de hoy. **El texto del permiso es provisional: falta que lo revise un abogado** (spec, sección 11).

**Files:**
- Create: `src/lib/legal/texts.ts`, `src/lib/legal/seed.ts`
- Modify: `src/lib/alumna/legal.ts` (sale `HEALTH_CONSENT_TEXT`)
- Modify: `src/lib/alumna/health.ts`, `src/lib/alumna/profile.ts` (la versión vigente)
- Modify: `src/components/alumna/conocete-form.tsx`, `src/app/alumna/entrar/entrar-flow.tsx`, `conocete-step.tsx`, `page.tsx` (el texto llega del ajuste; sin cambio visual)
- Modify: `scripts/reservas-cargar.ts`
- Test: `tests/legal-texts.test.ts`, `tests/alumna-profile.test.ts`, `tests/alumna-health.test.ts`

- [x] **Step 1: Las pruebas que fallan.** Crear `tests/legal-texts.test.ts`:

```ts
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { setting } from '@/db/schema';
import { HEALTH_CONSENT_VERSION, TERMS_VERSION } from '@/lib/alumna/legal';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts, legalTextsSchema, seedLegalTexts } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';

describe('los textos legales de arranque', () => {
  it('pasan su esquema y llevan las versiones de hoy: nadie que ya aceptó queda fuera', () => {
    expect(legalTextsSchema.safeParse(DEFAULT_LEGAL_TEXTS).success).toBe(true);
    expect(DEFAULT_LEGAL_TEXTS.version).toBe(TERMS_VERSION);
    expect(DEFAULT_LEGAL_TEXTS.permisoSalud.version).toBe(HEALTH_CONSENT_VERSION);
    expect(DEFAULT_LEGAL_TEXTS.permisoSalud.texto).toMatch(/^Acepto que LÜMA guarde estos datos de salud/);
  });

  it('son los de la web', () => {
    expect(DEFAULT_LEGAL_TEXTS.terminos.secciones.map((s) => s.titulo)).toEqual([
      'Reservaciones', 'Política de Cancelación', 'Paquetes', 'Salud y Seguridad', 'Código de Conducta', 'Qué Traer a Clase', 'Fotografías y Videos', 'Modificaciones', 'Contacto',
    ]);
    expect(DEFAULT_LEGAL_TEXTS.privacidad.secciones.map((s) => s.titulo)).toEqual([
      'Información que Recopilamos', 'Uso de la Información', 'Protección de Datos', 'Compartir Información', 'Tus Derechos', 'Cookies', 'Contacto',
    ]);
    expect(DEFAULT_LEGAL_TEXTS.terminos.actualizado).toBe('2026-10-31');
    expect(DEFAULT_LEGAL_TEXTS.privacidad.actualizado).toBe('2026-02-14');
  });

  it('no traen datos de contacto: los pone la página desde Datos del estudio', () => {
    const text = JSON.stringify(DEFAULT_LEGAL_TEXTS);
    for (const dato of [SEED_SETTINGS.contacto.correo, SEED_SETTINGS.contacto.whatsapp, '998', 'Las Torres', SEED_SETTINGS.direccion.cp]) expect(text).not.toContain(dato);
    const contacto = DEFAULT_LEGAL_TEXTS.terminos.secciones.at(-1)!.bloques;
    expect(contacto.at(-1)).toEqual({ tipo: 'contacto' });
  });
});

describe('leer y cargar', () => {
  it('sin fila, valen los de arranque (una copia)', async () => {
    const db = await createTestDb();
    const t = await getLegalTexts(db);
    expect(t).toEqual(DEFAULT_LEGAL_TEXTS);
    t.version = 'otra';
    expect((await getLegalTexts(db)).version).toBe(TERMS_VERSION);
  });

  it('con fila, vale la guardada', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, version: '2027-01' } });
    expect((await getLegalTexts(db)).version).toBe('2027-01');
  });

  it('con una fila que no pasa el esquema, valen los de arranque y el registro dice dónde', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { version: '' } });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(await getLegalTexts(db)).toEqual(DEFAULT_LEGAL_TEXTS);
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('la carga los pone una vez', async () => {
    const db = await createTestDb();
    expect(await seedLegalTexts(db)).toBe(true);
    expect(await seedLegalTexts(db)).toBe(false);
    expect(await getLegalTexts(db)).toEqual(DEFAULT_LEGAL_TEXTS);
  });
});

describe('el contacto del estudio no está escrito en el código', () => {
  it('nada de la app de la alumna ni de los textos legales trae el teléfono, el correo o la dirección del estudio', () => {
    // Salen de «Datos del estudio» (src/lib/alumna/contacto.ts). Los textos de prueba (tests/) sí pueden traerlos.
    const src = join(__dirname, '..', 'src');
    const dirs = ['lib/alumna', 'lib/legal', 'app/alumna', 'components/alumna'];
    const files = dirs
      .flatMap((d) => (readdirSync(join(src, d), { recursive: true }) as string[]).map((f) => `${d}/${f.replaceAll('\', '/')}`))
      .filter((f) => /\.(ts|tsx)$/.test(f));
    const found = files.filter((f) => /407 ?8307|4078307|lumapilates\.cun|Las Torres/.test(readFileSync(join(src, f), 'utf8')));
    expect(found).toEqual([]);
  });
});
```

En `tests/alumna-profile.test.ts`, agregar `setting` a la importación de `@/db/schema`, `DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY` de `@/lib/legal/texts`, y dentro de `describe('guardar sus datos', …)`:

```ts
  it('la versión que acepta es la de los textos legales vigentes', async () => {
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, version: '2027-01' } });
    await saveProfile(db, id, DATOS, NOW);
    expect((await row()).termsVersion).toBe('2027-01');
  });
```

En `tests/alumna-health.test.ts`, agregar `setting` a la importación de `@/db/schema`, `DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY` de `@/lib/legal/texts`, y dentro de `describe('guardar lo de salud', …)`:

```ts
  it('si el texto del permiso cambió en los textos legales, guardar lo renueva con su versión', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, permisoSalud: { version: '2027-01', texto: 'Texto revisado por el abogado.' } } });
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h).toMatchObject({ consentVersion: '2027-01', consentWithdrawnAt: null });
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
  });
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/legal-texts.test.ts tests/alumna-profile.test.ts tests/alumna-health.test.ts`
Expected: FAIL con «Cannot find module '@/lib/legal/texts'».

- [x] **Step 3: El esquema y la lectura.** Crear `src/lib/legal/texts.ts`:

```ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { LEGAL_TEXTS_START } from './seed';

/*
 * Términos y condiciones, Aviso de privacidad y el permiso de salud: un ajuste que el estudio edita desde su panel
 * (la pantalla llega con el panel). Sigue el patrón de `reglasReservas` (src/lib/booking/rules.ts): fila propia en
 * `setting`, fuera de SETTING_SCHEMAS (no es de «Datos del estudio» ni se publica en la web).
 */

const line = (max: number) => z.string().trim().min(1).max(max);

export const legalBlockSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('parrafo'), texto: line(2000) }),
  z.object({ tipo: z.literal('lista'), titulo: z.string().trim().max(120).default(''), items: z.array(line(400)).min(1).max(30) }),
  /** Aquí la página pone «LÜMA Pilates», el correo, el WhatsApp y la ciudad de «Datos del estudio». */
  z.object({ tipo: z.literal('contacto') }),
]);

export const legalDocumentSchema = z.object({
  /** Día de Cancún de la última versión ("2026-10-31"): sale como «Última actualización». */
  actualizado: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  intro: line(2000),
  secciones: z.array(z.object({ titulo: line(120), bloques: z.array(legalBlockSchema).min(1).max(20) })).min(1).max(30),
});

export const legalTextsSchema = z.object({
  /**
   * La versión de Términos y Privacidad que la alumna acepta junta en Tus datos (`student.terms_version`). Quien
   * edite cualquiera de los dos textos la cambia.
   */
  version: line(40),
  terminos: legalDocumentSchema,
  privacidad: legalDocumentSchema,
  /**
   * El permiso de Conócete y Tu salud. Su versión se guarda con el permiso de Tu salud y cambia cuando cambia el
   * texto. **Provisional: falta que lo revise un abogado** (spec, sección 11).
   */
  permisoSalud: z.object({ version: line(40), texto: line(600) }),
});

export type LegalBlock = z.output<typeof legalBlockSchema>;
export type LegalDocument = z.output<typeof legalDocumentSchema>;
export type LegalTexts = z.output<typeof legalTextsSchema>;

export const LEGAL_TEXTS_KEY = 'textosLegales';

/** Los de arranque: los de la web y el permiso de hoy. */
export const DEFAULT_LEGAL_TEXTS: LegalTexts = legalTextsSchema.parse(LEGAL_TEXTS_START);

/** Los vigentes. Sin fila, o con una que no pasa el esquema, valen los de arranque (una copia). */
export async function getLegalTexts(db: DbOrTx): Promise<LegalTexts> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
  if (!row) return structuredClone(DEFAULT_LEGAL_TEXTS);
  const parsed = legalTextsSchema.safeParse(row.value);
  if (!parsed.success) {
    // Solo dónde falla, no el texto.
    console.error('[textos legales] lo guardado no pasa su esquema; se usan los de arranque', parsed.error.issues.map((i) => i.path.join('.')));
    return structuredClone(DEFAULT_LEGAL_TEXTS);
  }
  return parsed.data;
}

/** Guarda los de arranque si todavía no hay. Devuelve true si los puso. */
export async function seedLegalTexts(db: DbOrTx): Promise<boolean> {
  const rows = await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: DEFAULT_LEGAL_TEXTS }).onConflictDoNothing().returning({ key: setting.key });
  return rows.length > 0;
}
```

- [x] **Step 4: Los textos de arranque.** Crear `src/lib/legal/seed.ts`, con los textos de la web tal cual (sin el bloque de contacto, que pone la página):

```ts
import { HEALTH_CONSENT_VERSION, TERMS_VERSION } from '@/lib/alumna/legal';

/*
 * Los textos legales de arranque. Copiados de web\src\pages\terminos.astro (31 de octubre de 2026) y
 * privacidad.astro (14 de febrero de 2026) el 2026-12-01. Las dueñas tienen pendiente revisarlos: hablan de un
 * paquete «Ilimitado» y de reservar «por WhatsApp» (spec, sección 11). Ningún dato de contacto va aquí.
 */

const lista = (items: string[], titulo = '') => ({ tipo: 'lista' as const, titulo, items });
const parrafo = (texto: string) => ({ tipo: 'parrafo' as const, texto });
const contacto = { tipo: 'contacto' as const };

export const LEGAL_TEXTS_START = {
  version: TERMS_VERSION,
  terminos: {
    actualizado: '2026-10-31',
    intro: 'Bienvenida a LÜMA Pilates. Al utilizar nuestros servicios, aceptas estos términos y condiciones. Te invitamos a leerlos cuidadosamente antes de reservar tu primera clase.',
    secciones: [
      {
        titulo: 'Reservaciones',
        bloques: [
          lista([
            'Las reservaciones se realizan a través de nuestra plataforma en línea o por WhatsApp',
            'Te recomendamos reservar con al menos 24 horas de anticipación',
            'Los espacios son limitados y se asignan por orden de reservación',
            'Por favor llega 10 minutos antes de tu clase para prepararte',
          ]),
        ],
      },
      {
        titulo: 'Política de Cancelación',
        bloques: [
          parrafo('Cancelaciones sin cargo: hasta 6 horas antes del inicio de la clase.'),
          lista([
            'Cancelaciones con menos de 6 horas: se pierde la clase del paquete',
            'No presentarse (no-show): se pierde la clase del paquete',
            'Llegadas tarde de más de 10 minutos: por seguridad, no podrás tomar la clase',
          ]),
        ],
      },
      {
        titulo: 'Paquetes',
        bloques: [
          lista([
            'Los paquetes de 8 clases, 12 clases e Ilimitado tienen una vigencia de 30 días; el de 16 clases, de 45 días, a partir de la compra',
            'Las clases no utilizadas no son reembolsables ni transferibles',
            'Sin contratos ni renovaciones automáticas: compras un paquete nuevo solo cuando tú quieras',
          ]),
        ],
      },
      {
        titulo: 'Salud y Seguridad',
        bloques: [
          lista([
            'Antes de tu primera clase, completa nuestro cuestionario de salud',
            'Informa a tu instructora sobre lesiones, embarazo o condiciones médicas',
            'Consulta a tu médico antes de comenzar cualquier programa de ejercicio',
            'LÜMA Pilates no se hace responsable por lesiones derivadas de no seguir las instrucciones',
          ]),
        ],
      },
      {
        titulo: 'Código de Conducta',
        bloques: [
          parrafo('LÜMA es un espacio seguro para todas. Esperamos que:'),
          lista(['Trates con respeto a instructoras y compañeras', 'Silencies tu celular durante las clases', 'Cuides el equipo del estudio', 'Mantengas una higiene personal adecuada']),
        ],
      },
      {
        titulo: 'Qué Traer a Clase',
        bloques: [
          lista(['Ropa cómoda y ajustada', 'Calcetines antideslizantes', 'Botella de agua', 'Toalla pequeña'], 'Trae contigo'),
          lista(['Equipo Reformer', 'Props (pelotas, bandas)', 'Calcetines (en venta)', 'Agua purificada'], 'Nosotros proporcionamos'),
        ],
      },
      {
        titulo: 'Fotografías y Videos',
        bloques: [
          parrafo(
            'Ocasionalmente tomamos fotografías o videos para nuestras redes sociales y materiales promocionales. Si prefieres no aparecer, por favor avísanos antes de la clase. Nunca publicaremos tu imagen sin tu consentimiento.',
          ),
        ],
      },
      {
        titulo: 'Modificaciones',
        bloques: [
          parrafo(
            'Nos reservamos el derecho de modificar estos términos en cualquier momento. Los cambios serán publicados en esta página y, si son significativos, te notificaremos por correo electrónico.',
          ),
        ],
      },
      { titulo: 'Contacto', bloques: [parrafo('¿Tienes preguntas sobre estos términos? Estamos aquí para ayudarte:'), contacto] },
    ],
  },
  privacidad: {
    actualizado: '2026-02-14',
    intro: 'En LÜMA Pilates, respetamos tu privacidad y nos comprometemos a proteger tus datos personales. Esta política describe cómo recopilamos, usamos y protegemos tu información cuando visitas nuestro sitio web o utilizas nuestros servicios.',
    secciones: [
      {
        titulo: 'Información que Recopilamos',
        bloques: [
          parrafo('Podemos recopilar los siguientes tipos de información:'),
          lista([
            'Datos de contacto: nombre, correo electrónico, número de teléfono',
            'Información de reservas: clases reservadas, historial de asistencia',
            'Datos de salud: información relevante para tu práctica de Pilates (solo con tu consentimiento)',
            'Datos técnicos: dirección IP, tipo de navegador, páginas visitadas',
          ]),
        ],
      },
      {
        titulo: 'Uso de la Información',
        bloques: [
          parrafo('Utilizamos tu información para:'),
          lista([
            'Gestionar tus reservas y membresías',
            'Enviarte confirmaciones y recordatorios de clases',
            'Personalizar tu experiencia en el estudio',
            'Enviarte información sobre promociones y eventos (solo si lo autorizas)',
            'Mejorar nuestros servicios y sitio web',
          ]),
        ],
      },
      {
        titulo: 'Protección de Datos',
        bloques: [
          parrafo(
            'Implementamos medidas de seguridad técnicas y organizativas para proteger tus datos personales contra acceso no autorizado, pérdida o alteración. Nuestro sitio web utiliza encriptación SSL para proteger la transmisión de datos.',
          ),
        ],
      },
      {
        titulo: 'Compartir Información',
        bloques: [
          parrafo(
            'No vendemos ni compartimos tu información personal con terceros, excepto cuando sea necesario para proporcionar nuestros servicios (por ejemplo, procesadores de pago) o cuando la ley lo requiera. Todos nuestros proveedores de servicios están obligados a mantener la confidencialidad de tus datos.',
          ),
        ],
      },
      {
        titulo: 'Tus Derechos',
        bloques: [
          parrafo('De acuerdo con la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP), tienes derecho a:'),
          lista([
            'Acceder a tus datos personales',
            'Rectificar datos inexactos o incompletos',
            'Cancelar tus datos cuando ya no sean necesarios',
            'Oponerte al tratamiento de tus datos para fines específicos',
          ]),
        ],
      },
      {
        titulo: 'Cookies',
        bloques: [
          parrafo(
            'Nuestro sitio web utiliza cookies para mejorar tu experiencia de navegación. Puedes configurar tu navegador para rechazar cookies, aunque esto puede afectar algunas funcionalidades del sitio.',
          ),
        ],
      },
      { titulo: 'Contacto', bloques: [parrafo('Para ejercer tus derechos ARCO o si tienes preguntas sobre esta política, contáctanos:'), contacto] },
    ],
  },
  permisoSalud: {
    version: HEALTH_CONSENT_VERSION,
    // PROVISIONAL: falta que lo revise un abogado (spec, sección 11). Al cambiarlo, cambiar también su versión.
    texto: 'Acepto que LÜMA guarde estos datos de salud para cuidar mi clase. Solo los ven mi coach y la gerencia, y puedo borrarlos cuando quiera.',
  },
};
```

- [x] **Step 5: `legal.ts` sin el texto del permiso.** En `src/lib/alumna/legal.ts`, borrar `HEALTH_CONSENT_TEXT` y cambiar los comentarios de las versiones:

```ts
/**
 * Versiones de arranque de Términos y Privacidad y del permiso de salud. Las vigentes salen del ajuste
 * `textosLegales` (src/lib/legal/texts.ts): Tus datos guarda la suya y Conócete y Tu salud la del permiso.
 * Cambiar un texto desde el panel cambia su versión. A quien ya lo aceptó no se le vuelve a pedir (decidido por el
 * usuario el 2026-12-01): conserva la versión que aceptó.
 */
export const TERMS_VERSION = '2026-11';
```

```ts
/** Versión de arranque del permiso de salud (su texto está en `textosLegales`). */
export const HEALTH_CONSENT_VERSION = '2026-11';
```

- [x] **Step 6: La versión vigente al guardar.** En `src/lib/alumna/profile.ts`, quitar la importación de `TERMS_VERSION`, agregar `import { getLegalTexts } from '@/lib/legal/texts';` y en `saveProfile`, después de leer `current`:

```ts
  if (!current) throw new UserFacingError('No encontramos tu cuenta. Entra de nuevo.');
  // Los términos se aceptan una vez, con la versión vigente de los textos legales. Cambiar un dato después no la mueve.
  const terms = current.termsAcceptedAt ? {} : { termsAcceptedAt: now, termsVersion: (await getLegalTexts(db)).version };
  await db
    .update(student)
    .set({ ...input, ...terms, memberSince: current.memberSince ?? today, updatedAt: now })
    .where(eq(student.id, studentId));
```

En `src/lib/alumna/health.ts`, quitar la importación de `HEALTH_CONSENT_VERSION`, agregar `import { getLegalTexts } from '@/lib/legal/texts';` y en `saveHealth` usar la versión vigente:

```ts
export async function saveHealth(db: Db, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(healthSchema, raw);
  // La versión del permiso vigente (textosLegales): si el texto cambió, el permiso de antes se renueva con fecha de hoy.
  const consentVersion = (await getLegalTexts(db)).permisoSalud.version;
  const data = { hasInjury: input.hasInjury, injury: input.injury, pregnant: input.pregnant, emergencyName: input.emergencyName, emergencyPhone: input.emergencyPhone };
  // ¿El permiso guardado sigue en pie? Se lee de la fila que ya está (no de `excluded`, que es lo que llega).
  const standing = sql`${studentHealth.consentAt} is not null and ${studentHealth.consentWithdrawnAt} is null and ${studentHealth.consentVersion} = ${consentVersion}`;
  await db.transaction(async (tx) => {
    await tx
      .insert(studentHealth)
      .values({ studentId, ...data, consentAt: now, consentVersion, updatedAt: now })
      .onConflictDoUpdate({
        target: studentHealth.studentId,
        set: {
          ...data,
          consentAt: sql`case when ${standing} then ${studentHealth.consentAt} else excluded.consent_at end`,
          consentVersion,
          consentWithdrawnAt: null,
          updatedAt: now,
        },
      });
    await markAsked(tx, studentId, now);
  });
}
```

- [x] **Step 7: El texto del permiso llega a Conócete (sin cambio visual).**

En `src/components/alumna/conocete-form.tsx`: la importación queda `import { PRIVACY_URL } from '@/lib/alumna/legal';`; a `Props` se agrega

```ts
  /** El texto del permiso, de los textos legales vigentes (lo lee la página en el servidor). */
  consentText: string;
```

la firma pasa a `export function ConoceteForm({ formId, initial, error, consentText, onSubmit }: Props)` y dentro de `AConsent`, `{HEALTH_CONSENT_TEXT}{' '}` pasa a `{consentText}{' '}`.

En `src/app/alumna/entrar/entrar-flow.tsx`: a `StepScreenProps` se agrega

```ts
  /** El texto del permiso de salud (Conócete). */
  consentText: string;
```

a `Props`, `consentText: string;`; la firma pasa a `export function EntrarFlow({ next, google, inApp, googleFailed: googleFailedAtLoad, start, backdrop, consentText }: Props)` y el paso se pinta con `<screen.Screen key={view.step.key} step={view.step} account={account} next={next} consentText={consentText} onDone={advance} onLeave={leave} />`.

En `src/app/alumna/entrar/conocete-step.tsx`: la firma pasa a `export function ConoceteStep({ step, next, consentText, onDone }: StepScreenProps)` y el formulario a `<ConoceteForm formId="conocete" consentText={consentText} error={busy === null ? error : null} onSubmit={save} />`.

En `src/app/alumna/entrar/page.tsx`: agregar `import { db } from '@/db';` e `import { getLegalTexts } from '@/lib/legal/texts';`, y a `<EntrarFlow …>` la prop `consentText={(await getLegalTexts(db)).permisoSalud.texto}`.

- [x] **Step 8: En `reservas:cargar`.** En `scripts/reservas-cargar.ts`, agregar `import { seedLegalTexts } from '../src/lib/legal/texts';` y en `main`:

```ts
    const r = await seedBooking(db);
    const legal = await seedLegalTexts(db);
    const classes = await generateSessions(db, new Date());
    console.log(
      `Reservas al día. Se agregaron: ${r.reformers} reformers, ${r.types} paquetes, ${r.slots} horas del horario y ${classes} clases de los próximos 14 días${r.rules ? ', más las reglas de arranque' : ''}${legal ? ', más los textos legales' : ''}.`,
    );
```

(Se queda fuera de `seedBooking` para no cambiar lo que devuelve: lo prueba `tests/booking-seed.test.ts` y lo toca el 2c.)

- [x] **Step 9: Correr y commit.**

Run: `P test tests/legal-texts.test.ts tests/alumna-profile.test.ts tests/alumna-health.test.ts tests/alumna-conocete.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. `grep -rn "HEALTH_CONSENT_TEXT" src tests scripts` no encuentra nada. **«solo src/lib/alumna/health.ts toca la tabla de salud» (tarea 1) tiene que seguir pasando sin tocarla:** si falla, es que un archivo nuevo nombra la tabla (también en un comentario); se cambia ese archivo, nunca la prueba.

Si el puerto 3100 está libre, **avisar al usuario** y correr `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`: Conócete enseña el mismo texto que antes. *(Corrida el 2026-12-02: 21 de 21 en verde, a 390 y 1440 px.)*

```bash
git add src/lib/legal src/lib/alumna/legal.ts src/lib/alumna/profile.ts src/lib/alumna/health.ts src/components/alumna/conocete-form.tsx src/app/alumna/entrar scripts/reservas-cargar.ts tests/legal-texts.test.ts tests/alumna-profile.test.ts tests/alumna-health.test.ts
git commit -m "Textos legales: Términos, Privacidad y el permiso de salud pasan a un ajuste editable, con sus versiones"
```

---

### Task 8: Términos y privacidad: lo que lee la página

**Files:**
- Create: `src/lib/alumna/politicas.ts`
- Test: `tests/alumna-politicas.test.ts`

La fecha completa («31 de octubre de 2026») ya la hace `longDate` de `src/lib/dates.ts`: no se escribe otra.

- [x] **Step 1: Las pruebas que fallan.** Crear `tests/alumna-politicas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { loadPoliticas, politicasTab } from '@/lib/alumna/politicas';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';

describe('la pestaña', () => {
  it('abre en Términos; con ?ver=privacidad, en Privacidad', () => {
    expect(politicasTab(undefined)).toBe('terminos');
    expect(politicasTab('privacidad')).toBe('privacidad');
    expect(politicasTab(['privacidad', 'terminos'])).toBe('terminos');
    expect(politicasTab('otra')).toBe('terminos');
  });
});

describe('loadPoliticas', () => {
  it('trae los textos vigentes con su fecha en palabras y el contacto de Datos del estudio', async () => {
    const db = await createTestDb();
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'direccion', value: SEED_SETTINGS.direccion },
      { key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, privacidad: { ...DEFAULT_LEGAL_TEXTS.privacidad, actualizado: '2027-01-05' } } },
    ]);
    const p = await loadPoliticas(db);
    expect(p.terminos).toMatchObject({ actualizadoTexto: '31 de octubre de 2026', secciones: DEFAULT_LEGAL_TEXTS.terminos.secciones });
    expect(p.privacidad.actualizadoTexto).toBe('5 de enero de 2027');
    expect(p.contacto).toMatchObject({ correo: 'lumapilates.cun@gmail.com', whatsapp: { texto: '+52 998 407 8307' }, ciudad: 'Cancún, Quintana Roo, México' });
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-politicas.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/politicas'».

- [x] **Step 3: Implementar.** Crear `src/lib/alumna/politicas.ts`:

```ts
import type { DbOrTx } from '@/db';
import { loadStudioContact, type StudioContact } from '@/lib/alumna/contacto';
import { studioInstant } from '@/lib/booking/time';
import { longDate } from '@/lib/dates';
import { getLegalTexts, type LegalDocument } from '@/lib/legal/texts';

/*
 * Términos y privacidad (`/cuenta/politicas`). Abre también sin cuenta: Entrar lleva aquí («Al continuar aceptas…»),
 * antes de que haya sesión. Con cuenta, desde el menú.
 */

export type PoliticasTab = 'terminos' | 'privacidad';

/** `?ver=privacidad` abre Privacidad; cualquier otra cosa, Términos. */
export function politicasTab(ver: string | string[] | undefined): PoliticasTab {
  return ver === 'privacidad' ? 'privacidad' : 'terminos';
}

export type PoliticaDoc = LegalDocument & { /** «31 de octubre de 2026». */ actualizadoTexto: string };

export async function loadPoliticas(db: DbOrTx): Promise<{ terminos: PoliticaDoc; privacidad: PoliticaDoc; contacto: StudioContact }> {
  const [textos, contacto] = await Promise.all([getLegalTexts(db), loadStudioContact(db)]);
  // A mediodía de Cancún: el día no se corre por la zona horaria.
  const doc = (d: LegalDocument): PoliticaDoc => ({ ...d, actualizadoTexto: longDate(studioInstant(d.actualizado, '12:00')) });
  return { terminos: doc(textos.terminos), privacidad: doc(textos.privacidad), contacto };
}
```

- [x] **Step 4: Correr y commit.**

Run: `P test tests/alumna-politicas.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/politicas.ts tests/alumna-politicas.test.ts
git commit -m "Alumnas: lo que lee Términos y privacidad, con el contacto de Datos del estudio"
```

---

### Task 9: Escríbenos: temas, «Quizá ya está aquí» y el mensaje ya escrito

Contenido de `escribe` y `escribe-tema` (celular, `c10.js`, `TEMAS`) y `ayuda` (computadora): cuatro temas; al abrir uno salen las ligas que quizá ya lo resuelven y el botón de WhatsApp con el mensaje ya escrito (lectura 12). El teléfono y el horario van al lado.

**Files:**
- Create: `src/lib/alumna/escribenos.ts`
- Modify: `src/lib/alumna/fechas.ts` (`weekdayDateLabel`)
- Test: `tests/alumna-escribenos.test.ts`, `tests/alumna-fechas.test.ts`

- [x] **Step 1: Las pruebas que fallan.** En `tests/alumna-fechas.test.ts`, agregar `weekdayDateLabel` a la importación y:

```ts
  it('el día de la semana con su fecha', () => {
    expect(weekdayDateLabel('2026-12-08')).toBe('martes 8 de diciembre');
    expect(weekdayDateLabel('2026-12-06')).toBe('domingo 6 de diciembre');
  });
```

Crear `tests/alumna-escribenos.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { setting, student } from '@/db/schema';
import { TOPICS, loadEscribenos, topicHints, topicMessage } from '@/lib/alumna/escribenos';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { SETTING_SCHEMAS } from '@/lib/settings/schemas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

// Lunes 30 de noviembre, 9:00 AM en Cancún.
const NOW = at('2026-11-30', '09:00');

describe('el mensaje ya escrito', () => {
  const base = { fullName: 'Sofía Martínez', paquete: null, clase: null, now: NOW };

  it('con su paquete y su siguiente clase', () => {
    expect(topicMessage('paquete', { ...base, paquete: { name: '12 clases', classes: 12 } })).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete de 12 clases.');
    expect(topicMessage('paquete', { ...base, paquete: { name: 'Ilimitado', classes: null } })).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete Ilimitado.');
    expect(topicMessage('paquete', { ...base, paquete: { name: 'Clase suelta', classes: 1 } })).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-11-30', '10:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de hoy a las 10:00 AM.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-12-01', '18:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de mañana a las 6:00 PM.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-12-08', '08:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase del martes 8 de diciembre a las 8:00 AM.');
  });

  it('sin paquete o sin clase, la frase se acorta', () => {
    expect(topicMessage('paquete', base)).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete.');
    expect(topicMessage('clase', base)).toBe('Hola, soy Sofía Martínez. Necesito ayuda con una clase.');
    expect(topicMessage('salud', base)).toBe('Hola, soy Sofía Martínez. Quiero contarles algo de mi salud antes de mi clase.');
    // «Otra cosa» deja el mensaje abierto para que ella siga escribiendo.
    expect(topicMessage('otra', base)).toBe('Hola, soy Sofía Martínez. ');
    expect(topicMessage('otra', { ...base, fullName: '' })).toBe('Hola. ');
  });
});

describe('«Quizá ya está aquí»', () => {
  it('el plazo para cancelar sale de las reglas', () => {
    expect(topicHints('clase', { cancelarHoras: 6 })).toEqual([{ title: 'Cambiar o cancelar', detail: 'Sin costo hasta 6 horas antes, en Mis clases', href: '/mis-clases' }]);
    expect(topicHints('clase', { cancelarHoras: 1 })[0].detail).toBe('Sin costo hasta 1 hora antes, en Mis clases');
    expect(topicHints('clase', { cancelarHoras: 0 })[0].detail).toBe('Sin costo hasta que empiece la clase, en Mis clases');
  });

  it('salud lleva a Tu salud; «Tu paquete» solo si llega su saldo; «Otra cosa» no trae nada', () => {
    expect(topicHints('salud', { cancelarHoras: 6 })).toEqual([{ title: 'Anotarlo tú misma', detail: 'En Tu salud; solo lo ven tu coach y la gerencia', href: '/cuenta/salud' }]);
    expect(topicHints('paquete', { cancelarHoras: 6 })).toEqual([]);
    expect(topicHints('paquete', { cancelarHoras: 6 }, { paquete: '7 clases te quedan · vence 30 dic' })).toEqual([{ title: 'Tu paquete', detail: '7 clases te quedan · vence 30 dic', href: '/mis-clases' }]);
    expect(topicHints('otra', { cancelarHoras: 6 })).toEqual([]);
  });

  it('los cuatro temas, en el orden del diseño', () => {
    expect(TOPICS.map((t) => [t.id, t.title, t.detail])).toEqual([
      ['paquete', 'Un pago o mi paquete', 'Cobros, recibos, vigencia'],
      ['clase', 'Cambiar o cancelar una clase', 'Si ya pasó el tiempo para hacerlo aquí'],
      ['salud', 'Una lesión o embarazo', 'Para que tu coach lo sepa'],
      ['otra', 'Otra cosa', 'Lo que necesites'],
    ]);
  });
});

describe('loadEscribenos', () => {
  it('arma cada tema con su mensaje, su liga de WhatsApp y el contacto del estudio', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const id = await makeStudent(db);
    await db.update(student).set({ lastName: 'Martínez' }).where(eq(student.id, id));
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'horario', value: SEED_SETTINGS.horario },
    ]);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    const manana = await makeClass(db, studio, '2026-12-01', '10:00');
    await book(db, alumna(id), { studentId: id, classId: manana }, NOW);

    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: 'Martínez' }, NOW);

    // Como lo deja el esquema del horario al leerlo (normalizeRows).
    expect(e.horario).toEqual(SETTING_SCHEMAS.horario.parse(SEED_SETTINGS.horario).renglones.map((r) => `${r.dias} · ${r.horas}`));
    expect(e.telefono).toEqual({ texto: '+52 998 407 8307', url: 'tel:+529984078307' });
    const [paquete, clase] = e.topics;
    expect(paquete.message).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete de 12 clases.');
    expect(clase.message).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de mañana a las 10:00 AM.');
    expect(clase.whatsappUrl).toBe(`https://wa.me/529984078307?text=${encodeURIComponent(clase.message)}`);
    expect(clase.hints[0].detail).toBe('Sin costo hasta 6 horas antes, en Mis clases');

    // Si ya empezó y no ha terminado (va tarde, la razón más común para escribir), el mensaje habla de esa clase.
    const tarde = await loadEscribenos(db, { id, name: 'Sofía', lastName: 'Martínez' }, at('2026-12-01', '10:20'));
    expect(tarde.topics[1].message).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de hoy a las 10:00 AM.');
  });

  it('el paquete es el que le sirve hoy: vencido o sin vigencia aún, no se nombra', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const id = await makeStudent(db);
    // Empieza mañana: hoy no le sirve.
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12', startsOn: '2026-12-01' }, NOW);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete.');
  });

  it('sin WhatsApp en Datos del estudio, no hay botón', async () => {
    const db = await createTestDb();
    const id = await makeStudent(db);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics.every((t) => t.whatsappUrl === null)).toBe(true);
    expect(e.telefono).toBeNull();
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete.');
  });
});
```

- [x] **Step 2: Correrlas y verlas fallar.**

Run: `P test tests/alumna-fechas.test.ts tests/alumna-escribenos.test.ts`
Expected: FAIL con «weekdayDateLabel is not a function» y «Cannot find module '@/lib/alumna/escribenos'».

- [x] **Step 3: La fecha con su día.** En `src/lib/alumna/fechas.ts`, agregar `import { weekdayOf } from '@/lib/booking/time';` arriba y:

```ts
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** "2026-12-08" → "martes 8 de diciembre". */
export function weekdayDateLabel(iso: string): string {
  return `${DIAS[weekdayOf(iso)]} ${birthdayLabel(iso)}`;
}
```

- [x] **Step 4: Escríbenos.** Crear `src/lib/alumna/escribenos.ts`:

```ts
import { and, asc, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { loadStudioContact, whatsappLink, type StudioContact } from '@/lib/alumna/contacto';
import { weekdayDateLabel } from '@/lib/alumna/fechas';
import { loadPackages } from '@/lib/booking/core';
import { coversDate } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, timeLabel } from '@/lib/booking/time';

/*
 * Escríbenos (`escribe`, `escribe-tema` y `ayuda` del diseño). Cada tema abre «Quizá ya está aquí» y el WhatsApp del
 * estudio con el mensaje ya escrito. El teléfono, el WhatsApp y el horario salen de «Datos del estudio».
 */

export type TopicId = 'paquete' | 'clase' | 'salud' | 'otra';
export type TopicHint = { title: string; detail: string; href: string };
export type Topic = { id: TopicId; title: string; detail: string; message: string; /** Sin WhatsApp en Datos del estudio, null. */ whatsappUrl: string | null; hints: TopicHint[] };

/** Los temas, en el orden del diseño. El ícono de cada uno lo pone la pantalla. */
export const TOPICS: { id: TopicId; title: string; detail: string }[] = [
  { id: 'paquete', title: 'Un pago o mi paquete', detail: 'Cobros, recibos, vigencia' },
  { id: 'clase', title: 'Cambiar o cancelar una clase', detail: 'Si ya pasó el tiempo para hacerlo aquí' },
  { id: 'salud', title: 'Una lesión o embarazo', detail: 'Para que tu coach lo sepa' },
  { id: 'otra', title: 'Otra cosa', detail: 'Lo que necesites' },
];

export type MessageContext = {
  fullName: string;
  /** Su paquete vigente. `classes` vacío = Ilimitado. */
  paquete: { name: string; classes: number | null } | null;
  /** Su siguiente clase reservada. */
  clase: { startsAt: Date } | null;
  now: Date;
};

function paqueteFrase(p: MessageContext['paquete']): string {
  if (!p) return '';
  if (p.classes === null) return ` ${p.name}`;
  return /^\d+ clases$/i.test(p.name) ? ` de ${p.name}` : '';
}

function claseFrase(startsAt: Date, now: Date): string {
  const day = studioDate(startsAt);
  const today = studioDate(now);
  const hora = timeLabel(studioTime(startsAt));
  if (day === today) return `de hoy a las ${hora}`;
  if (day === addDays(today, 1)) return `de mañana a las ${hora}`;
  return `del ${weekdayDateLabel(day)} a las ${hora}`;
}

/** El mensaje de WhatsApp de cada tema (lectura 12). Ella lo puede cambiar antes de mandarlo. */
export function topicMessage(id: TopicId, ctx: MessageContext): string {
  const hola = ctx.fullName.trim() ? `Hola, soy ${ctx.fullName.trim()}.` : 'Hola.';
  switch (id) {
    case 'paquete':
      return `${hola} Tengo una duda sobre mi paquete${paqueteFrase(ctx.paquete)}.`;
    case 'clase':
      return `${hola} Necesito ayuda con ${ctx.clase ? `mi clase ${claseFrase(ctx.clase.startsAt, ctx.now)}` : 'una clase'}.`;
    case 'salud':
      return `${hola} Quiero contarles algo de mi salud antes de mi clase.`;
    default:
      // Abierto: ella sigue escribiendo.
      return `${hola} `;
  }
}

/**
 * «Quizá ya está aquí». `extra.paquete` es la línea de su saldo (la arma la pantalla con el saldo del 2c); sin ella,
 * «Tu paquete» no sale. **El 3** agrega aquí «Tus recibos».
 */
export function topicHints(id: TopicId, rules: Pick<BookingRules, 'cancelarHoras'>, extra: { paquete?: string } = {}): TopicHint[] {
  switch (id) {
    case 'paquete':
      return extra.paquete ? [{ title: 'Tu paquete', detail: extra.paquete, href: '/mis-clases' }] : [];
    case 'clase': {
      const h = rules.cancelarHoras;
      const plazo = h === 0 ? 'hasta que empiece la clase' : `hasta ${h} ${h === 1 ? 'hora' : 'horas'} antes`;
      return [{ title: 'Cambiar o cancelar', detail: `Sin costo ${plazo}, en Mis clases`, href: '/mis-clases' }];
    }
    case 'salud':
      return [{ title: 'Anotarlo tú misma', detail: 'En Tu salud; solo lo ven tu coach y la gerencia', href: '/cuenta/salud' }];
    default:
      return [];
  }
}

/**
 * El paquete que le sirve hoy, como lo ve el 2a: vigente, fuera de sus pausas y con clases (o Ilimitado). Si hay
 * varios, el que vence primero. Sin ninguno, null (el mensaje se acorta).
 */
async function paqueteDeHoy(db: DbOrTx, studentId: string, today: string): Promise<MessageContext['paquete']> {
  const [p] = (await loadPackages(db, studentId))
    .filter((x) => coversDate(x, today) && (x.classes === null || x.balance > 0))
    .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.id.localeCompare(b.id));
  if (!p) return null;
  const [row] = await db.select({ name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.id, p.id));
  return row ? { name: row.name, classes: p.classes } : null;
}

export type Escribenos = { horario: string[]; telefono: StudioContact['telefono']; topics: Topic[] };

/** Todo lo que enseña Escríbenos para esta alumna. */
export async function loadEscribenos(
  db: DbOrTx,
  who: { id: string; name: string; lastName: string },
  now: Date,
  extra: { paquete?: string } = {},
): Promise<Escribenos> {
  const today = studioDate(now);
  const [contact, rules, paquete, [clase]] = await Promise.all([
    loadStudioContact(db),
    getBookingRules(db),
    paqueteDeHoy(db, who.id, today),
    // La que todavía no termina: también la que ya empezó (si va tarde, de esa quiere hablar).
    db
      .select({ startsAt: classSession.startsAt })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(
        and(
          eq(booking.studentId, who.id),
          eq(booking.status, 'reservada'),
          eq(classSession.status, 'programada'),
          sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${now.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(asc(classSession.startsAt))
      .limit(1),
  ]);
  const ctx: MessageContext = { fullName: `${who.name} ${who.lastName}`.trim(), paquete, clase: clase ?? null, now };
  const topics = TOPICS.map((t) => {
    const message = topicMessage(t.id, ctx);
    return { ...t, message, whatsappUrl: contact.whatsapp ? whatsappLink(contact.whatsapp.digits, message) : null, hints: topicHints(t.id, rules, extra) };
  });
  return { horario: contact.horario, telefono: contact.telefono, topics };
}
```

- [x] **Step 5: Correr y commit.**

Run: `P test tests/alumna-fechas.test.ts tests/alumna-escribenos.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/escribenos.ts src/lib/alumna/fechas.ts tests/alumna-escribenos.test.ts tests/alumna-fechas.test.ts
git commit -m "Alumnas: Escríbenos, con sus temas, lo que quizá ya lo resuelve y el WhatsApp del estudio con el mensaje escrito"
```

---

### Task 9b: Entrar › ayuda si el código no llega

Decidido por el usuario el 2026-12-01: a veces el código cae en Spam o en Promociones (Outlook ya lo hace con los correos del estudio: `..\..\HOJA-DE-RUTA.md`, «No deseado en Outlook»). Hoy «Escribe tu código» ofrece «Enviarme otro código» y «Cambiar correo», pero no dice dónde buscarlo. Se agrega una línea chica, sin caja de color, debajo de esas dos ligas, visible desde el principio (es cuando la alumna lo busca). Es un texto nuevo: va a `PENDIENTES-FABLE.md` en la tarea 10 para que Fable revise texto y lugar. **No se agrega contraseña** (lo pensó el usuario y se descartó: para crear cuenta o recuperar una contraseña también hace falta que llegue un correo).

**Files:**
- Modify: `src/lib/alumna/auth-messages.ts` (nueva `CODE_NOT_ARRIVED`)
- Modify: `src/app/alumna/entrar/code-step.tsx`
- Test: `tests/e2e/entrar.alumna.ts`

- [x] **Step 1: La prueba que falla.** En `tests/e2e/entrar.alumna.ts`, dentro de `test.describe('Entrar', …)`:

```ts
  test('«Escribe tu código» dice dónde buscarlo si no llega', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'spam'));
    await expect(page.getByText('¿No te llega? Búscalo en Spam o en Promociones.')).toBeVisible();
  });
```

(`visit`, `pedirCodigo` y `correoDe` ya están en la importación. Pide un código más por ancho: cuenta para el límite de Better Auth de 20 por minuto por IP; si salen 429, ver la tarea 11.)

Correr con el puerto propio (`E2E_PORT=3102`, ver «Pruebas de navegador» arriba):

Run: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
Expected: FAIL en la prueba nueva.

- [x] **Step 2: Implementar.** En `src/lib/alumna/auth-messages.ts`, después de `GOOGLE_FAILED`:

```ts
/** Debajo de «Escribe tu código» y del código para cambiar el correo: dónde buscarlo si no llega. */
export const CODE_NOT_ARRIVED = '¿No te llega? Búscalo en Spam o en Promociones.';
```

En `src/app/alumna/entrar/code-step.tsx`, agregar `CODE_NOT_ARRIVED` a la importación de `@/lib/alumna/auth-messages` y, después del `<div>` de «Enviarme otro código» y «Cambiar correo»:

```tsx
      <p className="text-center text-sm leading-normal text-(--a-txt2)">{CODE_NOT_ARRIVED}</p>
```

- [x] **Step 3: Correr, mirar y commit.**

Run: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar «Escribe tu código» a 390 y 1440 px: la línea no empuja nada fuera de la hoja. *(Corrida el 2026-12-02: 21 de 21 en verde. Mirada a 390 y 1440 px: la línea queda dentro de la hoja, centrada y sin caja.)*

```bash
git add src/lib/alumna/auth-messages.ts src/app/alumna/entrar/code-step.tsx tests/e2e/entrar.alumna.ts
git commit -m "Alumnas: «Escribe tu código» dice que lo busque en Spam o en Promociones"
```

---

### Task 10: Revisión del servidor y unir

- [x] **Step 1: Todo en verde.**

Run: `P test`, `P exec tsc --noEmit` y `P lint`
Expected: la suite de lógica completa pasa, sin errores. (Las pruebas de navegador no cambian en las tareas 1 a 9, salvo la de Conócete de la 7 y la de Entrar de la 9b.)

- [x] **Step 2: Revisión aparte.** Un agente aparte (Opus en high) revisa las tareas 1 a 9 contra este plan y la spec, con foco en:
  - que nada de salud ni de correos llegue a `console.*`, y que toda acción de `perfil.ts`, `salud.ts` y `correo.ts` lleve `sensitive` (prueba de `tests/write-guard.test.ts`);
  - que `getHealth` sea la única lectura de `student_health` (prueba de la tarea 1, sin aflojarla);
  - que las rutas del cambio de correo sigan en 404 por fuera, que un correo con cuenta no se distinga de uno libre (pruebas de las tareas 4 y 5) y que el tope por alumna funcione;
  - que ningún dato de contacto esté escrito en lo de la alumna (prueba «el contacto del estudio no está escrito en el código», tarea 7);
  - que `src/lib/alumna/estudio.ts` del 2c no se haya tocado.

  Los arreglos los hace el mismo agente que implementó, hasta que la revisión pase.

- [x] **Step 3: Para Fable.** Agregar a `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, en la parte del 2f:
  - Los dos correos nuevos (`P correos:vista`: `codigo-cambiar-correo` y `correo-cambiado-alumna`): textos y si el código va grande como en el de entrar.
  - Los errores nuevos: «Ese ya es tu correo.», «Ese correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.», «Escribe los 6 números del código.».
  - En la hoja de cambiar el correo: qué decir si el código no llega (puede que ese correo ya tenga cuenta; lectura 5). De base va `CODE_NOT_ARRIVED`, como en Entrar.
  - La línea nueva de «Escribe tu código» (tarea 9b): «¿No te llega? Búscalo en Spam o en Promociones.», su texto y su lugar.
  - Términos y privacidad: si las palabras antes de los dos puntos («Datos de contacto:», «Acceder») van en negritas, como en la web (hoy son texto llano en `textosLegales`).
  - Conócete pierde la liga «Aviso de privacidad» de su casilla (ya lo aceptó en Entrar; decidido por el usuario el 2026-12-01): la casilla se queda con su texto. Se quita en la tarea 14.
  - En computadora no hay «Pon LÜMA en tu inicio» ni QR (decidido por el usuario), y Términos y privacidad y Escríbenos no están en el menú de un lado (la spec pone ahí Mis datos, Avisos y Pagos): dibujar dónde van en computadora.

- [x] **Step 4: La spec.** Desde este worktree, `git merge reservas-2` (trae lo último) y pasar las siete «Correcciones para la spec 2A» de este plan a `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, todas aprobadas. Commit: «Spec 2A: las correcciones del 2f-cuenta (textos legales, Términos sin cuenta, Escríbenos, cambiar el correo, sin QR)».

  *Hecho el 2026-12-01:* `git merge reservas-2` trajo el servidor del 2d (`9ba0dd7`); con él, `de80ce3` cambió un comentario de `src/lib/booking/freeze-list.ts` que nombraba la tabla de salud (la prueba no se aflojó) y `bb8008d` ajustó la prueba del contacto. Spec en `2b54754`.

- [x] **Step 5: Unir a `reservas-2` (en local).** *(Hecho el 2026-12-01 con el OK del usuario en su prompt: `4822719`, `--no-ff`, en `luma\reservas`.)* `git checkout reservas-2` no se hace aquí (otra carpeta lo tiene): correr otra vez el Step 1 y después, en la carpeta donde esté `reservas-2`, unir `reservas-2f` **solo si el usuario lo aprueba** en ese momento. Si no hay carpeta con `reservas-2` libre, avisar al usuario y dejarlo para la tarea 16. Nada se sube ni va a `main`.

- [x] **Step 6: Anotar.** *(Hecho: luma-docs `79f3ef0`.)* En `..\..\RUTA-EJECUCION-2.md`, en «Después de C4» y en la tabla «Ramas y worktrees», anotar: «Servidor del 2f-cuenta hecho (fecha, commit); las pantallas esperan a Fable». Commit en `luma-docs` (la carpeta `luma`) solo de ese archivo.

---

### Task 10b: El servidor que pide el dibujo: la fecha del borrado en Tu salud y «siguen igual» en el aviso del cambio de correo

**Modelo:** Opus en high. **Revisión:** Opus en high, en un agente aparte, contra esta tarea, la spec (sección 5, «Tu salud»; sección 2, «Cambiar el correo») e I13 de `CORRECCIONES-CODIGO.md`.

El dibujo cerrado (`ELECCIONES-2F.md`, I13) pone arriba de Tu salud «Nos diste tu permiso el 12 de octubre de 2026.» o, si lo borró, «Borraste tus datos de salud el 20 de noviembre. Si quieres, cuéntanos de nuevo.». La primera fecha ya sale (`consentAt`); la del borrado está guardada (`student_health.consent_withdrawn_at`, la pone `withdrawHealth`) pero `getHealth` no la entrega. Y el aviso al correo de antes, cuando el cambio sale de la app, suma un párrafo (spec, sección 2, 2026-12-04). **Sin migración:** la columna ya existe. El correo del código (`emailChangeCodeEmail`) y los textos de error del servidor **no cambian**.

Ya comprobado al escribir esta tarea (2026-12-04): `saveHealth` pone `consentWithdrawnAt: null` en el `onConflictDoUpdate` y el insert lo deja en null por omisión, así que al guardar de nuevo la fecha del borrado se va sola. Quien usa el tipo `Health` fuera de `health.ts`: `conoceteInicial` (con `Pick<Health, 'hasInjury' | 'injury' | 'pregnant'>`, no le afecta) y `ConoceteForm` (`initial?: Health | null`, un campo más no le estorba). Nadie más arma un `Health` a mano ni hace `toEqual` sobre `getHealth`, salvo dos pruebas de `tests/alumna-health.test.ts` (Step 1).

**Files:**
- Modify: `src/lib/alumna/health.ts` (tipo `Health` y `getHealth`)
- Modify: `src/lib/email/templates.ts` (`emailChangedEmail`)
- Test: `tests/alumna-health.test.ts`, `tests/email-codigo.test.ts`

- [ ] **Step 1: Confirmar que nadie más depende de la forma de `Health`.**

Run: `git grep -n -w -e getHealth -e Health -- src tests scripts`
Expected: solo `src/lib/alumna/health.ts`, `src/components/alumna/conocete-form.tsx` (`conoceteInicial` y `initial?: Health | null`) y `tests/alumna-health.test.ts`. Si salió otro archivo (el panel o una pantalla unida después), revisar si hace `toEqual` sobre lo que devuelve `getHealth` o arma un `Health` a mano, y sumarle `withdrawnAt` con el mismo criterio que abajo.

- [ ] **Step 2: Las pruebas que fallan (salud).** En `tests/alumna-health.test.ts`, las dos pruebas que comparan `getHealth` con `toEqual` suman el campo nuevo. En «deja lesión y embarazo como «no contestó», retira el permiso y conserva el contacto de emergencia», cambiar:

```ts
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null });
```

por:

```ts
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null, withdrawnAt: LATER });
```

Y en «con el permiso retirado, nadie lee lesión ni embarazo aunque quedara algo en la base, y borrar lo limpia», la misma línea (la fila se marcó a mano con `consentWithdrawnAt: LATER`) queda igual que la de arriba:

```ts
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null, withdrawnAt: LATER });
```

En «después de borrar, guardar de nuevo da el permiso con fecha nueva», cambiar:

```ts
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, pregnant: false, consentAt: NEXT });
```

por:

```ts
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, pregnant: false, consentAt: NEXT, withdrawnAt: null });
```

Y al final del archivo:

```ts
describe('las fechas de Tu salud (I13)', () => {
  it('con el permiso en pie entrega su fecha y ninguna de borrado', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await getHealth(db, id)).toMatchObject({ consentAt: NOW, withdrawnAt: null });
  });

  it('al borrar entrega la fecha del borrado, y borrar otra vez no la mueve', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    expect(await getHealth(db, id)).toMatchObject({ consentAt: null, withdrawnAt: LATER });
    await withdrawHealth(db, id, new Date('2026-12-09T15:00:00Z'));
    expect((await getHealth(db, id))?.withdrawnAt?.toISOString()).toBe(LATER.toISOString());
  });

  it('si nunca guardó nada no hay fechas: no hay fila', async () => {
    await skipHealth(db, id, NOW);
    expect(await getHealth(db, id)).toBeNull();
  });
});
```

- [ ] **Step 3: La prueba que falla (correo).** En `tests/email-codigo.test.ts`, dentro de `describe('emailChangedEmail para una alumna', …)`, después de «sin donde, sigue siendo el del panel»:

```ts
  it('desde la app dice que lo demás sigue igual; el del panel no', () => {
    expect(m.text).toContain('Tus clases, tu paquete y tus datos siguen igual.');
    expect(m.html).toContain('Tus clases, tu paquete y tus datos siguen igual.');
    expect(emailChangedEmail({ name: 'Ana', footer, assetsBase }).text).not.toContain('siguen igual');
  });

  it('el correo del código no cambia', () => {
    expect(emailChangeCodeEmail({ code: '482917', minutes: 10, footer, assetsBase }).text).not.toContain('siguen igual');
  });
```

- [ ] **Step 4: Correrlas y verlas fallar.**

Run: `P test tests/alumna-health.test.ts tests/email-codigo.test.ts`
Expected: FAIL. En salud, las dos `toEqual` (falta `withdrawnAt`) y las de `toMatchObject` con `withdrawnAt` (llega `undefined`); en el correo, «desde la app dice que lo demás sigue igual» (no trae el párrafo). «el correo del código no cambia» y «si nunca guardó nada…» ya pasan.

- [ ] **Step 5: Implementar en `src/lib/alumna/health.ts`.** En el tipo `Health`, después de `consentAt`:

```ts
  /** Cuándo dio el permiso que sigue en pie. Vacío si lo retiró (y entonces lesión y embarazo también salen vacíos). */
  consentAt: Date | null;
  /**
   * Cuándo borró sus datos de salud: Tu salud dice «Borraste tus datos de salud el 20 de noviembre.» (I13). Vacío si
   * nunca los borró o si después los volvió a guardar (`saveHealth` lo deja en null). Si borró dos veces, la primera.
   */
  withdrawnAt: Date | null;
};
```

Y en `getHealth`, el objeto que devuelve queda así:

```ts
  return {
    hasInjury: withdrawn ? null : row.hasInjury,
    injury: withdrawn ? '' : row.injury,
    pregnant: withdrawn ? null : row.pregnant,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    consentAt: withdrawn ? null : row.consentAt,
    withdrawnAt: row.consentWithdrawnAt,
  };
```

- [ ] **Step 6: Implementar en `src/lib/email/templates.ts`.** En `emailChangedEmail`, solo cambia `intro`; lo demás queda igual:

```ts
      intro: [
        `Hola, ${opts.name}: desde hoy entras ${a} con tu correo nuevo. Este ya no sirve para entrar.`,
        // Desde la app (2f, 2026-12-04): que no se preocupe por lo demás. El del panel no lo lleva.
        ...(opts.donde === 'app' ? ['Tus clases, tu paquete y tus datos siguen igual.'] : []),
      ],
```

`scripts/vista-correos.ts` ya trae `correo-cambiado-alumna` con `donde: 'app'` (tarea 3): no se toca.

- [ ] **Step 7: Correr, mirar y commit.**

Run: `P test tests/alumna-health.test.ts tests/email-codigo.test.ts tests/email-change.test.ts tests/alumna-email-change.test.ts`, `P correos:vista`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. En `.correos-vista/correo-cambiado-alumna.html`, el párrafo nuevo va después de «Hola, Sofía: …» y antes de «¿No fuiste tú?». (El del panel no está en la vista de correos; que siga sin el párrafo lo cuida la prueba del Step 3.)

```bash
git add src/lib/alumna/health.ts src/lib/email/templates.ts tests/alumna-health.test.ts tests/email-codigo.test.ts
git commit -m "Alumnas: Tu salud entrega la fecha en que borró sus datos y el aviso del cambio de correo desde la app dice que lo demás sigue igual"
```

---

### Task 10c: El aviso de «Listo», compartido (arriba y centrado en la cuenta)

**Modelo:** Opus en high (pieza de pantalla con dibujo cerrado). **Revisión:** Opus en high, en un agente aparte, con los valores de `fuente\mas-2d.css` (`.d2-av`, `.d2-av.arr`) y `fuente\mas-2f.css` (la última regla) a la vista.

Los avisos de «Listo» de la cuenta salen **arriba** (I10; spec, sección 5): en celular, a 14 px del borde de arriba; en computadora, centrados sobre el panel (sin el menú) y a 6 px de arriba. El 2d (H17) usa la misma tarjeta abajo y, para «ya canceló», arriba a la derecha. Esta tarea crea **una sola pieza para los dos**, con la misma API que el plan del 2d (`AvisoListo` y `Aviso`), en `src/components/alumna/aviso-listo.tsx` (no en `mis-clases/`, porque es de toda la app). El 2d, al construir, la importa de aquí en vez de crear la suya (Step 6).

**Los valores, del CSS del dibujo** (y dónde el plan del 2d se apartaba de él; aquí manda el CSS):

| Qué | CSS del dibujo | Plan del 2d | Aquí |
|---|---|---|---|
| Tarjeta | `.d2-av`: fondo tarjeta, radio 20, `padding:14px 14px 14px 18px`, `gap:12px`, sombra `0 12px 40px rgba(44,44,44,.2)` y línea `inset 0 0 0 1px rgba(44,44,44,.1)`, letra `--l-s-ch` (14) con 500 y `line-height:1.4` | igual | igual |
| Celular, abajo | `left/right: var(--l-m)` (20), `bottom:104px` | `inset-x-5`, `bottom: safe + 104px` | igual que el 2d |
| Celular, arriba | `.d2-av.arr{top:14px}` | `top: safe + 16px` | **`top: safe + 14px`** |
| Computadora, abajo | `right:40px; bottom:32px; width:440px` | `right-10 bottom-8 w-[440px]` | igual |
| Computadora, arriba (2d) | `.ln.pc .d2-av.arr{top:24px; right:96px}` | `top-8` (32) y `right-10` (40) | **`top-6` (24) y `right-24` (96)** |
| Computadora, centrado (2f) | `.ln.pc.f2-dat .d2-av.arr{top:6px; right:auto; left:calc(50% + var(--l-lado-w,232px)/2 - 220px)}` | no existe | `centrado`: `top-1.5` (6) y `left: calc(50% + var(--a-menu)/2 - 220px)` |
| La ✕ | `.circ.s`: 36 px, fondo transparente, letra carbón, línea `inset 0 0 0 1px rgba(44,44,44,.2)` | 44 px (`size-11`) | **36 px visibles** (`size-9`) con el área táctil a 44 (`after:-inset-1`, como `coach-filter.tsx`): DESIGN_RULES pide 44 |
| Animación | abajo `d2-sube` (sube 16 px, .5 s, `cubic-bezier(.16,1,.3,1)`); arriba `d2-baja` (baja 16 px) | `a-sube` del 2c (sube 24 px) para los dos | **`a-aviso-sube` y `a-aviso-baja`**, nuevas, de 16 px; con `--a-ease` (la misma curva) y solo con `motion-safe` |

**El ancho del menú** sale de `AlumnaShell` (`src/components/alumna/shell.tsx`): `lg:max-[1200px]:grid-cols-[76px_…]` y `min-[1200px]:grid-cols-[232px_…]`, o sea 76 px de 1024 a 1199 px y 232 px desde 1200. Se pone en una variable, `--a-menu` (0 sin armazón y en celular), con los mismos cortes: así el aviso se centra sobre el panel en los dos anchos de computadora. A 1440 px: el panel va de 232 a 1440, su centro es 836 y el aviso va de 616 a 1056.

**Sin prueba sin navegador:** el repo no tiene pruebas de componentes (Vitest corre en `node` y solo toma `tests/**/*.test.ts`; no hay `@testing-library` ni `jsdom`). La comprobación queda en las pruebas de navegador de las tareas 11 y 12, con el ayudante `lugarDelAviso` (Step 4).

**Files:**
- Create: `src/components/alumna/aviso-listo.tsx`
- Modify: `src/app/alumna/alumna.css` (`--a-menu` y las dos animaciones)
- Modify: `tests/e2e/alumna-helpers.ts` (`lugarDelAviso`)

- [ ] **Step 1: Confirmar los cortes del menú.**

Run: `git grep -n "grid-cols" -- src/components/alumna/shell.tsx`
Expected: `lg:max-[1200px]:grid-cols-[76px_minmax(0,1fr)] min-[1200px]:grid-cols-[232px_minmax(0,1fr)]`. Si cambiaron, usar esos anchos y cortes en el Step 2.

- [ ] **Step 2: La variable y las animaciones.** En `src/app/alumna/alumna.css`, justo después del bloque `@media (width < 64rem) { :root:has([data-alumna-shell]) { … } }` (antes de «Las piezas suben al entrar a una pantalla»; así no choca con lo que el 2d agrega al final):

```css
/*
 * El ancho del menú de computadora, con los mismos cortes que `AlumnaShell` (shell.tsx): 76 px de 1024 a 1199 px y
 * 232 px desde 1200. Sin armazón (o en celular), 0. Lo usa el aviso de «Listo» para centrarse sobre el panel
 * (`--l-lado-w` en mas-2f.css).
 */
:root:has([data-alumna]) {
  --a-menu: 0px;
}
@media (width >= 64rem) {
  :root:has([data-alumna-shell]) {
    --a-menu: 76px;
  }
}
@media (width >= 1200px) {
  :root:has([data-alumna-shell]) {
    --a-menu: 232px;
  }
}

/* El aviso de «Listo» (`.d2-av` de mas-2d.css): abajo sube 16 px (`d2-sube`); arriba baja 16 px (`d2-baja`). */
@keyframes a-aviso-sube {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
@keyframes a-aviso-baja {
  from {
    opacity: 0;
    transform: translateY(-16px);
  }
}
```

(Las animaciones se encienden desde el componente con `motion-safe:`; con «reducir movimiento» el aviso sale quieto y no hace falta tocar el bloque `prefers-reduced-motion` del final.)

- [ ] **Step 3: La pieza.** Create `src/components/alumna/aviso-listo.tsx`:

```tsx
'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** `n` cambia con cada aviso: si sale el mismo texto dos veces, se vuelve a animar. */
export type Aviso = { texto: string; arriba: boolean; n: number };

const ARRIBA_CEL = 'top-[calc(env(safe-area-inset-top)+14px)]';
const ABAJO_CEL = 'bottom-[calc(env(safe-area-inset-bottom)+104px)]';
/** Centrado sobre el panel: la mitad de la pantalla, más la mitad del menú (`--a-menu`, alumna.css), menos la mitad del aviso. */
const CENTRADO_PC = 'lg:right-auto lg:left-[calc(50%_+_var(--a-menu)/2_-_220px)]';

/** Dónde va, con los valores de mas-2d.css (`.d2-av`, `.d2-av.arr`) y mas-2f.css (`.ln.pc.f2-dat .d2-av.arr`). */
function lugar(arriba: boolean, centrado: boolean): string {
  if (centrado) return cn(arriba ? `${ARRIBA_CEL} lg:top-1.5` : `${ABAJO_CEL} lg:bottom-8`, CENTRADO_PC);
  return arriba ? `${ARRIBA_CEL} lg:top-6 lg:right-24 lg:left-auto` : `${ABAJO_CEL} lg:right-10 lg:bottom-8 lg:left-auto`;
}

/**
 * El aviso de «Listo» (H17 del 2d, I10 del 2f): tarjeta blanca con línea fina, palomita y ✕, sin color. Abajo (sobre
 * la barra en celular; a la derecha en computadora), salvo `arriba`. `centrado` es la cuenta en computadora (Mis datos,
 * cambiar el correo y Tu salud): arriba y al centro del panel, sin contar el menú. El contenedor está siempre puesto
 * para que el lector de pantalla diga el texto al aparecer. Lo usan el 2f y el 2d (Mis clases).
 */
export function AvisoListo({ aviso, onClose, centrado = false }: { aviso: Aviso | null; onClose: () => void; centrado?: boolean }) {
  return (
    // `absolute` (no `contents`): fuera del flujo, así no suma un `gap` en la columna, y conserva su rol; con
    // `display: contents` algunos lectores (VoiceOver en Safari) pierden el `role="status"`. El aviso es `fixed`.
    <div role="status" className="absolute">
      {aviso ? (
        <div
          key={aviso.n}
          data-aviso={aviso.arriba ? 'arriba' : 'abajo'}
          className={cn(
            'fixed inset-x-5 z-[60] flex items-center gap-3 rounded-[20px] bg-(--a-card) py-3.5 pr-3.5 pl-[18px] text-sm leading-[1.4] font-medium text-ink shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)]',
            'lg:w-[440px]',
            lugar(aviso.arriba, centrado),
            aviso.arriba ? 'motion-safe:animate-[a-aviso-baja_0.5s_var(--a-ease)_both]' : 'motion-safe:animate-[a-aviso-sube_0.5s_var(--a-ease)_both]',
          )}
        >
          <Check aria-hidden className="size-5 shrink-0" strokeWidth={1.8} />
          <span className="min-w-0 flex-1">{aviso.texto}</span>
          <button
            type="button"
            aria-label="Cerrar el aviso"
            onClick={onClose}
            className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)] outline-none after:absolute after:-inset-1 focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
```

Por qué `z-[60]` y no `z-50`: en el dibujo el aviso (`z-index:9`) va encima de la hoja (`8`); las hojas y ventanas de la app usan `z-50`. Las pantallas del 2f cierran su hoja antes de enseñar el aviso (I12), así que no se ven juntos; el `z-[60]` solo cuida que nunca quede debajo.

- [ ] **Step 4: El ayudante para las pruebas de navegador.** Al final de `tests/e2e/alumna-helpers.ts` (si `Locator` aún no está en la importación de `@playwright/test`, sumarlo como `type Locator`; la tarea 10d también lo necesita):

```ts
/**
 * I10: dónde quedó el aviso de «Listo». `top` es su borde de arriba ya quieto; `centro` y `panel`, el centro del aviso
 * y el del panel (`main`, sin el menú). En computadora, centrado: `centro` y `panel` iguales (±1) y `top` 6.
 */
export async function lugarDelAviso(page: Page): Promise<{ lado: string | null; top: number; centro: number; panel: number }> {
  const aviso = page.locator('[data-aviso]');
  await expect(aviso).toBeVisible();
  // Se mide quieto: la animación lo mueve 16 px al salir.
  await aviso.evaluate((a) => Promise.all(a.getAnimations().map((x) => x.finished)));
  return aviso.evaluate((a) => {
    const c = a.getBoundingClientRect();
    const m = document.querySelector('main')!.getBoundingClientRect();
    return { lado: a.getAttribute('data-aviso'), top: Math.round(c.top), centro: Math.round(c.left + c.width / 2), panel: Math.round(m.left + m.width / 2) };
  });
}
```

Las tareas 11 y 12 lo usan así después de cada «Listo» (guardar un dato, cambiar el correo, guardar y borrar lo de salud):

```ts
    const l = await lugarDelAviso(page);
    expect(l.lado).toBe('arriba');
    if (esComputadora(page)) {
      expect(l.top).toBe(6);
      expect(Math.abs(l.centro - l.panel)).toBeLessThanOrEqual(1);
    } else {
      expect(l.top).toBe(14);
    }
```

(A 390 px, Chromium no tiene zona segura: `env(safe-area-inset-top)` vale 0.)

- [ ] **Step 5: Revisar y commit.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores. Todavía nadie usa la pieza: la comprobación visual (captura a 390 y a 1280 px junto a `node herramientas\arma.cjs f1`, Mis datos con el aviso) va en la tarea 11, con la primera pantalla que la usa.

```bash
git add src/components/alumna/aviso-listo.tsx src/app/alumna/alumna.css tests/e2e/alumna-helpers.ts
git commit -m "Alumnas: el aviso de «Listo» compartido, arriba y centrado sobre el panel en la cuenta, con los valores del dibujo"
```

- [ ] **Step 6: Anotarlo para el 2d.** En «Pendientes que deja este paquete» de este plan, agregar:

  - **Para el 2d (al unir o al construir su tarea 12):** el aviso de «Listo» ya existe en `src/components/alumna/aviso-listo.tsx` (`AvisoListo`, `Aviso`, con la misma API más `centrado`). El 2d no crea `src/components/alumna/mis-clases/aviso-listo.tsx`: importa este (`@/components/alumna/aviso-listo`) en `MisClasesVista`, en el aviso de «cambiaste de clase» y en el de «retiraste tu solicitud». Sus valores siguen el CSS del dibujo, no el plan del 2d: arriba en celular a 14 px (no 16), arriba en computadora a 24 px y 96 px de la derecha (no 32 y 40), la ✕ de 36 px con área de 44, y animaciones propias de 16 px (`a-aviso-sube` y `a-aviso-baja`, no `a-sube`). Su prueba que mide el aviso arriba («`toBeLessThan(200)`») sigue valiendo.

Commit en la misma rama, solo del plan: «Plan del 2f: el 2d usa el aviso de «Listo» compartido».

---

### Task 10d: Los errores con 16 px de aire (I15 y H15)

**Modelo:** Opus en high (pieza de pantalla con dibujo cerrado). **Revisión:** Opus en high, en un agente aparte, con `fuente\mas-2d.css` (las reglas de `.e2-err`), `fuente\mas-2f.css` («el aire de los errores») y `herramientas\mide-errores.cjs` a la vista.

**Lo que pide el dibujo:** cada aviso de error junto a un botón va con **16 px arriba y abajo** (H15, dos veces por el usuario), también el de la casilla del permiso (I15). En el prototipo el aire sale del `gap:8px` de `.pie` más un margen de 8 (`.btn+.campo-m.e2-err{margin-top:8px}` y `margin-bottom:8px` cuando hay otro botón debajo); en la casilla, del `gap:10px` de `.pv-q` más `.casilla+.campo-m{margin-top:8px}`. `mide-errores.cjs` mide solo lo que tiene un botón arriba o abajo (`previousElementSibling` / `nextElementSibling`).

**Lo que hay en el código (revisado el 2026-12-04):**
- No está la regla vieja del prototipo (`.btn.falla+.campo-m{margin-top:-6px}`): ningún error de `src/components/alumna/` ni de `src/app/alumna/` lleva margen negativo (Step 1 lo comprueba).
- `AButtonError` y `ASinInternet` (`src/components/alumna/button-error.tsx`) son un `AFieldError` (`src/components/alumna/field.tsx`): `<p role="alert">` sin margen. Todos sus padres son `flex flex-col gap-2`: quedan a **8 px** del botón. Los usan `email-step.tsx` (dos), `code-step.tsx` (dos), `conocete-step.tsx` (dos), `in-app-step.tsx`, `profile-step.tsx` (Entrar), `reservar/lugar-panel.tsx` (Elegir lugar, 2c) y `sign-out-button.tsx` (Tu cuenta).
- `AConsent` (`src/components/alumna/consent.tsx`) pone su error en un `flex flex-col gap-2`: queda a **8 px** del renglón de la casilla. Lo usa `ConoceteForm` (Conócete en Entrar y, en la tarea 12, Tu salud).
- Los errores de un campo (`AField`, `APhoneField`, el «cuál» de `ConoceteForm`) van pegados a su campo (8 px), como `.campo-m` del dibujo: **no cambian**. Tampoco el error del código (`codigo-error` de `code-step.tsx`, pegado a las casillas con `gap-3`).

**El arreglo** es el mismo que escribió el plan del 2d en su tarea 27, **con el mismo código letra por letra** (así, al unir las dos ramas, `field.tsx` y `button-error.tsx` traen el mismo cambio y no chocan): `AFieldError` acepta `className` y `AButtonError` suma `my-2` (en flex el margen se suma al `gap`: 8 + 8 = 16, arriba y abajo). El 2f suma una sola cosa que el 2d no toca: el error de la casilla lleva `mt-2` (8 + 8 = 16). Cambia a la vez Entrar, Elegir lugar y Tu cuenta, que es lo que pide H15 («en todas las pantallas»).

**Qué queda aquí y qué en las tareas 11 y 12:** aquí, lo común (las tres piezas, los dos ayudantes que miden y una prueba sobre errores que ya existen en Entrar). Cada pantalla del 2f pone sus errores con estas piezas y los mide en su propia prueba (al final de esta tarea, «Para las tareas 11 y 12»).

**Files:**
- Modify: `src/components/alumna/field.tsx` (`AFieldError` con `className`)
- Modify: `src/components/alumna/button-error.tsx` (`my-2`)
- Modify: `src/components/alumna/consent.tsx` (el error con `mt-2`)
- Modify: `tests/e2e/alumna-helpers.ts` (`aireDelError`, `aireEntre`)
- Test: `tests/e2e/entrar.alumna.ts` (dos medidas en pruebas que ya existen)

- [ ] **Step 1: Confirmar que no hay márgenes negativos en los errores ni usos nuevos.**

Run: `git grep -n -e "-mt-" -e "mt-\[-" -- src/components/alumna src/app/alumna`
Expected: ningún renglón de un error (`AFieldError`, `AButtonError`, `ASinInternet`, `role="alert"`). El 2026-12-04 salían seis, ninguno de un error: `rail-inicio.tsx` (`-mt-2`), `country-list.tsx` (`scroll-mt-[62px]`), `paquetes/boleto.tsx` (el `ANotice` de la pausa, `-mt-1`), `paquetes/elige.tsx` (`-mt-3`) y dos fotos de `reservar/hecha.tsx`. Si sale uno de un error, quitar ese margen en este mismo commit.

Run: `git grep -n -e "<AButtonError" -e "<ASinInternet" -e "<AConsent" -- src`
Expected: los usos de la lista de arriba. Si se unió algo después (2d, 2e) y sale un uso nuevo, revisar que su padre sea `flex flex-col gap-2`; si no, anotarlo para la revisión (la medida de su propia prueba lo dirá).

- [ ] **Step 2: Los ayudantes que miden.** Al final de `tests/e2e/alumna-helpers.ts`. El primero es **el mismo del plan del 2d** (tarea 27), con su firma y su código exactos: el 2d crea el mismo en el mismo archivo y, al unir, se queda uno solo. El segundo es del 2f, para lo que no tiene un botón al lado (la casilla del permiso).

```ts
/**
 * H15: el aire entre el aviso de un botón que falló y los botones de junto (como `mide-errores.cjs` del diseño).
 * `arriba`: del botón de antes al aviso; `abajo`: del aviso al botón de después. null si junto no hay botón.
 */
export async function aireDelError(error: Locator): Promise<{ arriba: number | null; abajo: number | null }> {
  return error.evaluate((e) => {
    const caja = (x: Element) => x.getBoundingClientRect();
    const esBoton = (x: Element | null): x is Element => !!x && x.matches('button, a') && caja(x).height > 0;
    const c = caja(e);
    const antes = e.previousElementSibling;
    const despues = e.nextElementSibling;
    return {
      arriba: esBoton(antes) ? Math.round(c.top - caja(antes).bottom) : null,
      abajo: esBoton(despues) ? Math.round(caja(despues).top - c.bottom) : null,
    };
  });
}

/**
 * I15: el aire, en px, del borde de abajo de `arriba` al borde de arriba de `abajo`. Para lo que no es un botón junto
 * al error: el renglón de la casilla del permiso, o del error al botón que queda fuera de su grupo.
 */
export async function aireEntre(arriba: Locator, abajo: Locator): Promise<number> {
  const a = await arriba.boundingBox();
  const b = await abajo.boundingBox();
  if (!a || !b) throw new Error('aireEntre: uno de los dos no se ve');
  return Math.round(b.y - (a.y + a.height));
}
```

y en la primera importación del archivo, `type Locator` (si la tarea 10c ya lo puso, no repetirlo):

```ts
import { expect, type Locator, type Page } from '@playwright/test';
```

- [ ] **Step 3: Las pruebas que fallan.** En `tests/e2e/entrar.alumna.ts`, sumar `aireDelError` y `aireEntre` a la importación de `./alumna-helpers`:

```ts
import { CODIGO, PANEL_URL, PUERTO, aireDelError, aireEntre, correoDe, esComputadora, escribirCodigo, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';
```

(`PUERTO` se queda: el archivo lo usa en varias pruebas. Si la importación trae más nombres que estos, conservarlos: solo se suman los dos.)

En «cuenta nueva: código, Tus datos y Conócete, de punta a punta», después de:

```ts
    await expect(hoja.getByText('Marca la casilla para guardar tus datos de salud.')).toBeVisible();
```

agregar:

```ts
    // I15: el aviso de la casilla va a 16 px de su renglón (el renglón es el padre de la casilla, que está oculta a la vista).
    const renglon = hoja.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ }).locator('..');
    const sinPermiso = hoja.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar tus datos de salud.' });
    expect(await aireEntre(renglon, sinPermiso)).toBe(16);
```

Y en «sin internet al pedir el código: el botón queda marcado y el aviso va abajo», después del `toHaveAccessibleDescription`:

```ts
      // H15: 16 px entre el botón y su aviso. Debajo no hay botón.
      expect(await aireDelError(hoja.getByRole('alert').filter({ hasText: 'Parece que no hay internet.' }))).toEqual({ arriba: 16, abajo: null });
```

Correr con el puerto propio (`E2E_PORT=3102`, ver «Pruebas de navegador» arriba):

Run: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
Expected: FAIL en las dos, en los dos anchos: `Expected: 16`, `Received: 8` (y `arriba: 8` en la de sin internet).

- [ ] **Step 4: El arreglo.** `src/components/alumna/field.tsx`: `AFieldError` acepta `className` (nada más cambia; los campos no lo pasan):

```tsx
export function AFieldError({ id, icon: Icon = Info, className, children }: { id: string; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className={cn('flex items-center gap-2 text-sm leading-[1.4] font-medium text-em', className)}>
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
      {children}
    </p>
  );
}
```

(`cn` ya está importado en `field.tsx`: lo usa `A_SELECT`.)

`src/components/alumna/button-error.tsx` completo:

```tsx
import { WifiOff, type LucideIcon } from 'lucide-react';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { AFieldError } from './field';

/**
 * El aviso del botón que falló (`.falla` del diseño): un renglón junto al botón, con ícono y letra en tierra, sin
 * líneas ni caja. El botón lo apunta con `aria-describedby={id}` y se marca con `failed`.
 *
 * H15 (2026-12-04): 16 px arriba y abajo. Sus padres son `flex flex-col gap-2` y en flex el margen se suma al gap:
 * 8 del gap + 8 de `my-2`. La prueba `tests/e2e/errores.alumna.ts` mide la distancia de verdad.
 */
export function AButtonError({ id, icon, children }: { id: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <AFieldError id={id} icon={icon} className="my-2">
      {children}
    </AFieldError>
  );
}

/** El aviso de «sin internet» de un botón: ya trae el ícono y el texto. */
export function ASinInternet({ id }: { id: string }) {
  return <AButtonError id={id} icon={WifiOff}>{ALUMNA_NETWORK_ERROR}</AButtonError>;
}
```

(El comentario nombra `tests/e2e/errores.alumna.ts`, la prueba del 2d, a propósito: es el mismo texto que el del 2d para que al unir no choque. Hasta que el 2d se una, la medida vive en `entrar.alumna.ts` y en las pruebas de las tareas 11 y 12.)

`src/components/alumna/consent.tsx`: solo cambia el renglón del error, y el comentario de la pieza suma una línea:

```tsx
/**
 * La casilla del permiso (`.casilla` de linea.css): 24 px, radio 8, marcada en carbón. Por dentro es una casilla
 * del navegador: se marca con el teclado y con el texto, y el lector de pantalla la lee como tal.
 * Su error va a 16 px del renglón (I15): 8 del gap más 8 de `mt-2`.
 */
```

```tsx
      {error ? <AFieldError id={`${id}-error`} className="mt-2">{error}</AFieldError> : null}
```

- [ ] **Step 5: Correr lo que usa estas piezas.** Correr con el puerto propio (`E2E_PORT=3102`, ver «Pruebas de navegador» arriba):

Run: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar reservar cuenta armazon sin-clases`
Expected: PASS en `alumna-telefono` y `alumna-computadora`. Entrar (correo, código, Tus datos, Conócete, dentro de Instagram), Elegir lugar (2c) y Tu cuenta siguen encontrando cada aviso por su texto y por `toHaveAccessibleDescription`; solo cambió el aire.

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 6: Comprobación visual.** Captura a 390 y a 1280 px de Entrar › «Enviarme un código» sin internet y de Conócete sin la casilla, junto a la página del dibujo (`node herramientas\arma.cjs f1`, Tu salud con «Falta el permiso», y Mis datos › una hoja con «sin internet»). El aviso queda a la misma distancia del botón y de la casilla que en el dibujo; nada más se movió.

- [ ] **Step 7: Commit.**

```bash
git add src/components/alumna/field.tsx src/components/alumna/button-error.tsx src/components/alumna/consent.tsx tests/e2e/alumna-helpers.ts tests/e2e/entrar.alumna.ts
git commit -m "Alumnas: los errores con 16 px de aire junto al botón y junto a la casilla del permiso (H15 e I15), con la medida en Entrar"
```

**Para las tareas 11 y 12** (se copia en su Step de la página y en su prueba):

- **Cada aviso de un botón** (`AButtonError` o `ASinInternet`) va **justo después de su botón, como hermano, dentro de un `flex flex-col gap-2`** que tenga también el botón que sigue. En la hoja de un dato (I9): `Guardar`, el aviso y `Cancelar` en el mismo grupo; así queda a 16 px de los dos (`.f2-ed .pie` del dibujo). Nunca dentro de otro `div` ni con otro `gap`.
- **Cada prueba que provoca un error** lo mide: con un botón debajo, `expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: 16 })`; sin botón debajo, `{ arriba: 16, abajo: null }`.
- **Tu salud (tarea 12):** el error de la casilla ya sale de `AConsent` a 16 px; la prueba lo mide como el Step 3 de esta tarea (`aireEntre(renglon, error)` → `16`) y, hacia el botón de guardar, `expect(await aireEntre(error, page.getByRole('button', { name: 'Guardar' }))).toBeGreaterThanOrEqual(16)`.
- **Cambiar el correo, paso 2 (tarea 11):** el error del código va pegado a las casillas, como en Entrar (`codigo-error`); si debajo hay un botón, entre ese error y el botón 16 px o más (`aireEntre`).
- **Los errores de un campo** (`AField`, `APhoneField`) se quedan pegados al campo: no se miden.

---

### Task 11: Mis datos, cambiar el correo y «Cerrar en todos mis dispositivos»

**Dibujo cerrado (2026-12-04):** pantallas A (`datos2f`) y B (`correo2f`) de `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\fuente\mas-2f.js`; valores de `mas-2f.css` (`.f2-col`, `.f2-a560`, `.f2-ls`, `.f2-fl`, `.f2-fl-i`, `.f2-sa`, `.f2-ct`, `.f2-bc`, `.f2-sk`, `.f2-edc`, `.hoja.f2-ed`, `.f2-mi`, `.f2-re`, `.f2-no`) y del aviso (`.d2-av.arr` de `mas-2d.css` y la última regla de `mas-2f.css`). Lo elegido: `ELECCIONES-2F.md` (los avisos arriba; en computadora, todo centrado). Lo del servidor ya está (tareas 2, 4, 5 y 10b); el aviso es el de la 10c y el aire de los errores el de la 10d.

**Modelo:** Opus en high (pantalla con dibujo). Revisión con Opus en high en un agente aparte, después de la comprobación visual (Step 12).

**Lo que dice el dibujo y decidió el usuario:**
- Cada dato es un renglón con su ícono, su etiqueta, su valor y «Cambiar» (`aria-label` «Cambiar nombre y apellido», «Cambiar celular», «Cambiar cumpleaños», «Cambiar correo»). «Cambiar» abre una hoja (ventana de 440 px en computadora, `ASheet size="md"`) con un solo campo, «Guardar» y «Cancelar». Al guardar, la hoja se cierra y sale arriba «Listo: cambiamos tu nombre.» (o «…tu celular.», «…tu cumpleaños.»).
- Cambiar el correo: dos pasos en la misma hoja. Hasta confirmarlo sigue entrando con el de antes. Al confirmar, la hoja se cierra y sale arriba «Listo. Desde ahora entras con <nuevo>.».
- Los errores del servidor salen tal cual (también el tope y el código vencido, con los textos de Entrar; decidido por el usuario). Con «Ese correo ya tiene una cuenta…», junto al error va «Escríbenos», que abre el WhatsApp del estudio con el mensaje escrito.
- El recuadro Tu salud: «Nos diste tu permiso el 12 de octubre de 2026.» y «Actualizar»; sin permiso (nunca lo dio, o lo borró) «Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.» y «Llenarlo». Los dos llevan a `/cuenta/salud` (en computadora, la tarea 12 los cambia para abrir la ventana ahí mismo).
- «Cerrar en todos mis dispositivos»: de contorno, no pregunta, «Cerrando…»; abajo «También cierra la sesión en este celular: vas a entrar otra vez con tu correo.» («esta computadora» en computadora). **Se decide por el ancho con CSS** (dos `span`, `lg:hidden` y `hidden lg:inline`), no con `useDesktop()`: así el servidor pinta el texto bien desde el principio.
- Al final, «¿Quieres borrar tu cuenta? Escríbenos»: «Escríbenos» abre el WhatsApp del estudio (no lleva a `/cuenta/escribenos`, que no entra en esta tanda) con «Hola, soy <nombre completo>. Quiero borrar mi cuenta de LÜMA.». Sin WhatsApp en «Datos del estudio», la palabra va sin liga.
- En computadora, la columna de 560 px va al centro y el aviso, arriba y centrado sobre el panel (`centrado` de `AvisoListo`).
- Cargando: el esqueleto del dibujo (`.f2-sk`: renglones de `rgba(44,44,44,.09)` que laten de .45 a 1 en 1.2 s; sin animación con «reducir movimiento»).
- Los títulos llevan `<em>` en el dibujo («Mis <em>datos</em>»), pero `--l-c-tit-ac` es carbón (`#2c2c2c`) y `.ln em` no va en cursiva: no se ve distinto. Van sin `em`.

**Por qué las ligas de WhatsApp se arman en el servidor:** `whatsappLink` vive en `src/lib/alumna/contacto.ts`, que importa `readAllSettings` (la base). Una pieza de cliente no puede importarlo; la página las arma y las pasa ya hechas.

**Files:**
- Create: `src/lib/alumna/correo-valido.ts` (la revisión del correo de Entrar, compartida)
- Modify: `src/app/alumna/entrar/email-step.tsx` (la importa; nada cambia en lo que hace)
- Create: `src/lib/alumna/mis-datos.ts` (los textos del dibujo, los mensajes de WhatsApp, la fecha en tres partes y el tipo `MisDatos`)
- Create: `src/components/alumna/cuenta/cabeza.tsx` (`CuentaCabeza`: «Regresar», la marca, la etiqueta y el título de una página de la cuenta)
- Create: `src/components/alumna/cuenta/esqueleto-datos.tsx` (`EsqueletoDatos`: Mis datos mientras carga; lo usan los dos `loading.tsx` y la ruta de Tu salud)
- Create: `src/app/alumna/(app)/cuenta/datos/cargar.ts` (`loadMisDatos`), `page.tsx`, `loading.tsx`, `mis-datos-vista.tsx`, `hoja-dato.tsx`, `hoja-correo.tsx`, `cerrar-todos.tsx`
- Modify: `src/lib/alumna/menu.ts` (renglón `datos`)
- Modify: `src/lib/alumna/auth-messages.ts` (llegan `SAME_EMAIL` y `EMAIL_TAKEN`) y `src/lib/alumna/email-change.ts` (las importa y las reexporta)
- Modify: `tests/e2e/alumna-helpers.ts` (mover ahí `cuentaNueva` y `llenarDatos` de `entrar.alumna.ts`; sumar `alumnaLista` y `avisoArriba`), `tests/e2e/entrar.alumna.ts` (las importa)
- Test: `tests/alumna-mis-datos.test.ts`, `tests/e2e/datos.alumna.ts`

- [ ] **Step 1: Confirmar lo que usa.**

Run (en el worktree):
`git grep -n "withdrawnAt" src/lib/alumna/health.ts` → el campo de la 10b.
`git grep -n "export function AvisoListo\|export type Aviso" src/components/alumna/aviso-listo.tsx` → la pieza de la 10c.
`git grep -n "export async function aireDelError\|export async function lugarDelAviso\|export async function aireEntre" tests/e2e/alumna-helpers.ts` → los ayudantes de la 10c y la 10d.
`git grep -n "export async function updateProfileAction" src/app/alumna/_acciones/perfil.ts` y `git grep -n "export async function requestEmailChangeAction\|export async function confirmEmailChangeAction" src/app/alumna/_acciones/correo.ts`.
Expected: cada búsqueda da un renglón. Si falta uno, la tarea de la que sale no está hecha: no seguir.

Leer `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/loading.md` (el esqueleto) antes del Step 8.

- [ ] **Step 2: Las pruebas de lógica, que fallan.** Create `tests/alumna-mis-datos.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import { DATOS, SALUD_TEXTOS, correoListo, fechaDePartes, mensajeBorrarCuenta, mensajeCorreoTomado, partesDeFecha } from '@/lib/alumna/mis-datos';

describe('la revisión del correo, la misma de Entrar', () => {
  it('pide algo antes y después de la arroba y un punto', () => {
    expect(correoCompleto('sofi.mtz@outlook.com')).toBe(true);
    expect(correoCompleto('sofi.mtz@outlook')).toBe(false);
    expect(correoCompleto('sofi mtz@outlook.com')).toBe(false);
    expect(correoCompleto('')).toBe(false);
    expect(CORREO_INCOMPLETO).toBe('A ese correo le falta algo. ¿Lo revisas?');
  });
});

describe('Mis datos: los textos del dibujo', () => {
  it('cada dato con su etiqueta, su título y su aviso', () => {
    expect(DATOS.nombre).toEqual({ etiqueta: 'Nombre y apellido', titulo: 'Tu nombre', listo: 'Listo: cambiamos tu nombre.' });
    expect(DATOS.cel.listo).toBe('Listo: cambiamos tu celular.');
    expect(DATOS.cumple.listo).toBe('Listo: cambiamos tu cumpleaños.');
    expect(correoListo('sofi.mtz@outlook.com')).toBe('Listo. Desde ahora entras con sofi.mtz@outlook.com.');
  });

  it('los mensajes de WhatsApp van con su nombre completo', () => {
    expect(mensajeBorrarCuenta('Sofía Martínez')).toBe('Hola, soy Sofía Martínez. Quiero borrar mi cuenta de LÜMA.');
    expect(mensajeCorreoTomado('Sofía Martínez')).toBe('Hola, soy Sofía Martínez. Quiero cambiar mi correo de LÜMA y me dice que ya tiene una cuenta.');
  });

  it('Tu salud: los textos del dibujo', () => {
    expect(SALUD_TEXTOS).toEqual({
      guardada: 'Listo: guardamos lo de tu salud.',
      borrada: 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.',
      sinPermiso: 'Para guardar falta tu permiso. Márcalo y listo.',
      noGuardo: 'No pudimos guardar. Inténtalo de nuevo.',
      noBorro: 'No pudimos borrarlos. Inténtalo de nuevo.',
    });
  });
});

describe('la fecha de nacimiento en tres campos', () => {
  it('se parte para llenar la hoja', () => {
    expect(partesDeFecha('1995-03-14')).toEqual({ dia: '14', mes: '03', anio: '1995' });
    expect(partesDeFecha('2000-12-01')).toEqual({ dia: '1', mes: '12', anio: '2000' });
    expect(partesDeFecha(null)).toEqual({ dia: '', mes: '', anio: '' });
  });

  it('se junta al guardar; incompleta va vacía (el servidor contesta)', () => {
    expect(fechaDePartes('4', '05', '1995')).toBe('1995-05-04');
    expect(fechaDePartes('14', '', '1995')).toBe('');
    expect(fechaDePartes('14', '03', '95')).toBe('');
  });
});
```

Run: `P test tests/alumna-mis-datos.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/correo-valido'».

- [ ] **Step 3: La revisión del correo, compartida.** Create `src/lib/alumna/correo-valido.ts`:

```ts
/*
 * La revisión del correo en la pantalla, antes de pedir un código: Entrar y Mis datos › cambiar el correo usan la
 * misma regla y el mismo texto. El servidor revisa otra vez con la suya.
 */

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CORREO_INCOMPLETO = 'A ese correo le falta algo. ¿Lo revisas?';

/** ¿Tiene algo antes y después de la arroba, y un punto después? Recibe el correo ya limpio (sin espacios, en minúsculas). */
export function correoCompleto(valor: string): boolean {
  return CORREO.test(valor);
}
```

En `src/app/alumna/entrar/email-step.tsx`: quitar `const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;`, sumar la importación

```ts
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
```

y en `send` cambiar solo estas líneas (lo demás queda igual):

```ts
    if (!correoCompleto(value)) {
      setFieldError(CORREO_INCOMPLETO);
      return;
    }
```

- [ ] **Step 4: Los textos de Mis datos y Tu salud.** Create `src/lib/alumna/mis-datos.ts`:

```ts
/*
 * Mis datos y Tu salud (pantallas A, B y C del 2f): los textos del dibujo y lo que se arma con ellos. Sin base ni
 * servidor: lo usan las piezas de cliente, la página y su prueba (tests/alumna-mis-datos.test.ts).
 */

export type DatoId = 'nombre' | 'cel' | 'cumple';

/** Cada dato que se cambia con su hoja: la etiqueta del renglón, el título de la hoja y el aviso al guardar. */
export const DATOS: Record<DatoId, { etiqueta: string; titulo: string; listo: string }> = {
  nombre: { etiqueta: 'Nombre y apellido', titulo: 'Tu nombre', listo: 'Listo: cambiamos tu nombre.' },
  cel: { etiqueta: 'Celular', titulo: 'Tu celular', listo: 'Listo: cambiamos tu celular.' },
  cumple: { etiqueta: 'Cumpleaños', titulo: 'Tu cumpleaños', listo: 'Listo: cambiamos tu cumpleaños.' },
};

export const correoListo = (correo: string) => `Listo. Desde ahora entras con ${correo}.`;

/** «¿Quieres borrar tu cuenta? Escríbenos»: el mensaje ya escrito para el WhatsApp del estudio. */
export const mensajeBorrarCuenta = (nombre: string) => `Hola, soy ${nombre}. Quiero borrar mi cuenta de LÜMA.`;

/** Junto a «Ese correo ya tiene una cuenta en LÜMA…»: el mensaje ya escrito para el WhatsApp del estudio. */
export const mensajeCorreoTomado = (nombre: string) => `Hola, soy ${nombre}. Quiero cambiar mi correo de LÜMA y me dice que ya tiene una cuenta.`;

/** Tu salud (pantalla C): los avisos de arriba y los errores. `sinPermiso` es solo de Tu salud: Conócete se queda con el del servidor. */
export const SALUD_TEXTOS = {
  guardada: 'Listo: guardamos lo de tu salud.',
  borrada: 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.',
  sinPermiso: 'Para guardar falta tu permiso. Márcalo y listo.',
  noGuardo: 'No pudimos guardar. Inténtalo de nuevo.',
  noBorro: 'No pudimos borrarlos. Inténtalo de nuevo.',
} as const;

/** "1995-03-14" → { dia: '14', mes: '03', anio: '1995' }, para llenar los tres campos. Sin fecha, vacíos. */
export function partesDeFecha(iso: string | null): { dia: string; mes: string; anio: string } {
  if (!iso) return { dia: '', mes: '', anio: '' };
  const [anio, mes, dia] = iso.split('-');
  return { dia: String(Number(dia)), mes, anio };
}

/** Al revés, como Tus datos: incompleta va vacía y el servidor contesta «Escribe tu fecha de nacimiento.» o la revisa. */
export function fechaDePartes(dia: string, mes: string, anio: string): string {
  return dia && mes && anio.length === 4 ? `${anio}-${mes}-${dia.padStart(2, '0')}` : '';
}

/** Lo que la página de Mis datos le pasa a sus piezas de cliente, ya en palabras. */
export type MisDatos = {
  name: string;
  lastName: string;
  /** «Sofía Martínez». */
  nombreCompleto: string;
  /** Como está guardado ("+52 998 214 5530"), para llenar la hoja; null si no hay. */
  phone: string | null;
  /** Para leerlo en el renglón, con `displayPhone`: «998 214 5530», sin lada si es de México, como en Tu cuenta (decidido por el usuario el 2026-12-04; el dibujo traía «+52»). */
  celular: string | null;
  /** "1995-03-14", para llenar la hoja. */
  birthDate: string | null;
  /** «14 de marzo». */
  cumple: string | null;
  correo: string;
  /** «12 de octubre de 2026»: el permiso de salud que sigue en pie; null si nunca lo dio o lo borró. */
  permisoEl: string | null;
  /** El WhatsApp del estudio con el mensaje ya escrito; null si «Datos del estudio» no trae WhatsApp. */
  waBorrarCuenta: string | null;
  waCorreoTomado: string | null;
};
```

Run: `P test tests/alumna-mis-datos.test.ts`
Expected: PASS.

- [ ] **Step 5: La cabeza de una página de la cuenta.** En celular (`pagF` de `mas-2f.js`): arriba «Regresar» (círculo carbón de 40 px, `.circ`) y la marca; abajo la etiqueta (`.et`) y el título. En computadora no hay «Regresar»: la etiqueta dice «Cuenta · Mis datos», con «Cuenta» como liga. Create `src/components/alumna/cuenta/cabeza.tsx`:

```tsx
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { aInlineLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

type Props = {
  /** La etiqueta de arriba del título: «Mis datos», «Tu salud». */
  et: string;
  titulo: ReactNode;
  lead?: ReactNode;
  /** A dónde regresa: «Regresar» en celular y la liga de la etiqueta en computadora. */
  regresa: { href: string; nombre: string };
};

/**
 * La cabeza de una página de la cuenta (`pagF` en mas-2f.js). Celular: «Regresar» y la marca; debajo, la etiqueta
 * y el título. Computadora: «Cuenta · Mis datos» (la primera, liga) y el título de 40 px.
 */
export function CuentaCabeza({ et, titulo, lead, regresa }: Props) {
  return (
    <>
      <div className="flex min-h-[52px] items-center gap-3 lg:hidden">
        <Link
          href={regresa.href}
          aria-label={`Regresar a ${regresa.nombre}`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
        >
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <Marca className="ml-1" />
      </div>
      <div className="flex flex-col gap-1.5 lg:gap-2">
        <p className={ET}>
          <span className="lg:hidden">{et}</span>
          <span className="hidden lg:inline">
            <Link href={regresa.href} className={aInlineLink}>
              {regresa.nombre}
            </Link>{' '}
            · {et}
          </span>
        </p>
        <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">{titulo}</h1>
        {lead ? <p className="text-[17px] leading-normal text-(--a-txt2)">{lead}</p> : null}
      </div>
    </>
  );
}
```

(El tamaño del título y el alto del renglón de «Regresar» se confirman en el Step 12 contra `.t1` y `.cab` del dibujo.)

- [ ] **Step 6: Lo que lee la página.** Create `src/app/alumna/(app)/cuenta/datos/cargar.ts`:

```ts
import { db } from '@/db';
import { loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { birthdayLabel } from '@/lib/alumna/fechas';
import { getHealth, type Health } from '@/lib/alumna/health';
import { mensajeBorrarCuenta, mensajeCorreoTomado, type MisDatos } from '@/lib/alumna/mis-datos';
import type { Alumna } from '@/lib/alumna/session';
import { longDate } from '@/lib/dates';
import { displayPhone } from '@/lib/phone';

/**
 * Mis datos (y Tu salud en computadora, que es una ventana sobre esta página): sus datos ya en palabras, lo de salud
 * (solo con `getHealth`) y las ligas de WhatsApp ya armadas (contacto.ts lee la base: no va al cliente).
 */
export async function loadMisDatos(alumna: Alumna): Promise<{ datos: MisDatos; health: Health | null }> {
  const [health, contacto] = await Promise.all([getHealth(db, alumna.id), loadStudioContact(db)]);
  const nombreCompleto = [alumna.name, alumna.lastName].filter(Boolean).join(' ');
  const wa = contacto.whatsapp?.digits;
  return {
    health,
    datos: {
      name: alumna.name,
      lastName: alumna.lastName,
      nombreCompleto,
      phone: alumna.phone,
      celular: alumna.phone ? displayPhone(alumna.phone) : null,
      birthDate: alumna.birthDate,
      cumple: alumna.birthDate ? birthdayLabel(alumna.birthDate) : null,
      correo: alumna.email,
      permisoEl: health?.consentAt ? longDate(health.consentAt) : null,
      waBorrarCuenta: wa ? whatsappLink(wa, mensajeBorrarCuenta(nombreCompleto)) : null,
      waCorreoTomado: wa ? whatsappLink(wa, mensajeCorreoTomado(nombreCompleto)) : null,
    },
  };
}
```

- [ ] **Step 7: Las pruebas de navegador, que fallan.** En `tests/e2e/alumna-helpers.ts`: mover `cuentaNueva` y `llenarDatos` desde `tests/e2e/entrar.alumna.ts` (exportadas, sin cambiarlas; si falta `type Locator` en la primera importación, sumarlo). `cuentaNueva` usa `visit`, y `alumna-helpers.ts` hoy solo lo reexporta (`export { ready, revisarAccesibilidad, visit } from './helpers';`, que no crea el nombre dentro del archivo): sumar arriba `import { visit } from './helpers';` y dejar el reexport como está. Después, agregar al final:

```ts
/** Una alumna nueva con sus datos y sin Conócete, ya en la app. Para las pruebas que cambian sus datos (no tocan a Sofía). */
export async function alumnaLista(page: Page, nombre: string): Promise<string> {
  const hoja = await cuentaNueva(page, nombre);
  await llenarDatos(hoja);
  await hoja.getByRole('button', { name: 'Ahora no, se lo digo a mi coach' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return correoDe(page, nombre);
}

/** I10: el aviso de «Listo» de la cuenta, arriba (14 px en celular) y, en computadora, a 6 px y al centro del panel. */
export async function avisoArriba(page: Page) {
  const l = await lugarDelAviso(page);
  expect(l.lado).toBe('arriba');
  if (esComputadora(page)) {
    expect(l.top).toBe(6);
    expect(Math.abs(l.centro - l.panel)).toBeLessThanOrEqual(1);
  } else {
    expect(l.top).toBe(14);
  }
}
```

En `tests/e2e/entrar.alumna.ts`, quitar las dos funciones y sumar `cuentaNueva` y `llenarDatos` a su importación de `./alumna-helpers` (y quitar `type Locator` de `@playwright/test` si ya nadie lo usa ahí).

Create `tests/e2e/datos.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, CODIGO, aireDelError, alumnaLista, avisoArriba, correoDe, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Mis datos, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('enseña sus datos con «Cambiar», su salud, cerrar en todos y cómo borrar su cuenta', async ({ page }) => {
    await visit(page, '/cuenta/datos');
    await expect(page.getByRole('heading', { level: 1, name: 'Mis datos' })).toBeVisible();
    for (const nombre of ['Cambiar nombre y apellido', 'Cambiar celular', 'Cambiar cumpleaños', 'Cambiar correo']) {
      await expect(page.getByRole('button', { name: nombre })).toBeVisible();
    }
    await expect(page.getByText('Sofía Martínez', { exact: true })).toBeVisible();
    await expect(page.getByText('998 214 5530', { exact: true })).toBeVisible();
    await expect(page.getByText('14 de marzo')).toBeVisible();
    await expect(page.getByText('sofia@prueba.mx')).toBeVisible();
    await expect(page.getByText(/Nos diste tu permiso el|Aún no nos cuentas cómo llegas/)).toBeVisible();
    // Las dos palabras van en dos `span` (`lg:hidden` y `hidden lg:inline`): `getByText` no mira el CSS, así que se prueban por partes.
    await expect(page.getByText(/^También cierra la sesión en/)).toBeVisible();
    await expect(page.getByText(esComputadora(page) ? 'esta computadora' : 'este celular', { exact: true })).toBeVisible();
    await expect(page.getByText(esComputadora(page) ? 'este celular' : 'esta computadora', { exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' })).toBeVisible();
    // «Datos del estudio» de arranque trae WhatsApp: la liga abre el chat con el mensaje escrito, en otra pestaña.
    const wa = page.getByRole('link', { name: 'Escríbenos' });
    await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez\.%20Quiero%20borrar%20mi%20cuenta/);
    await expect(wa).toHaveAttribute('target', '_blank');
    await revisarAccesibilidad(page);
  });

  test('en computadora la columna va al centro del panel', async ({ page }) => {
    test.skip(!esComputadora(page), 'Solo en computadora');
    await visit(page, '/cuenta/datos');
    const col = await page.locator('[data-mis-datos]').boundingBox();
    const main = await page.locator('main').boundingBox();
    expect(col!.width).toBe(560);
    expect(Math.abs(col!.x + col!.width / 2 - (main!.x + main!.width / 2))).toBeLessThanOrEqual(1);
  });
});

// Una sola alumna nueva por ancho para todo lo que cambia datos: cada cuenta nueva entra con código, y Better Auth
// deja 20 por minuto por IP. El orden importa: cerrar en todos va al final.
test('Mis datos con una alumna propia: sus datos, su correo y cerrar en todos mis dispositivos', async ({ page, context }) => {
  const antes = await alumnaLista(page, 'datos');
  await visit(page, '/cuenta/datos');

  await test.step('el nombre: el error junto al campo, y al guardar el aviso arriba', async () => {
    await page.getByRole('button', { name: 'Cambiar nombre y apellido' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu nombre' });
    await revisarAccesibilidad(page);
    await hoja.getByLabel('Nombre', { exact: true }).fill('');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Escribe tu nombre.')).toBeVisible();
    await hoja.getByLabel('Nombre', { exact: true }).fill('Renata Sofía');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Listo: cambiamos tu nombre.')).toBeVisible();
    await avisoArriba(page);
    await expect(page.getByText('Renata Sofía Solís')).toBeVisible();
  });

  await test.step('el celular: sin internet, el aviso a 16 px de «Guardar» y de «Cancelar»', async () => {
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu celular' });
    await hoja.getByLabel('Celular', { exact: true }).fill('9983102244');
    await context.setOffline(true);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    const error = hoja.locator('#dato-falla');
    await expect(error).toBeVisible();
    expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: 16 });
    await context.setOffline(false);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: cambiamos tu celular.')).toBeVisible();
    await expect(page.getByText('998 310 2244', { exact: true })).toBeVisible();
  });

  await test.step('el cumpleaños, en sus tres campos', async () => {
    await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu cumpleaños' });
    await expect(hoja.getByLabel('Día')).toHaveValue('14');
    await hoja.getByLabel('Mes').selectOption('05');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: cambiamos tu cumpleaños.')).toBeVisible();
    await expect(page.getByText('14 de mayo')).toBeVisible();
  });

  await test.step('«Cancelar» cierra sin cambiar nada', async () => {
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    await page.getByRole('dialog', { name: 'Tu celular' }).getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await test.step('el correo: los errores del primer paso, el código equivocado y, con el bueno, el correo nuevo', async () => {
    const nuevo = correoDe(page, 'datos-nuevo');
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await expect(hoja.getByText(`Mientras, sigues entrando con ${antes}.`)).toBeVisible();
    await hoja.getByLabel('Tu correo nuevo').fill(antes);
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(hoja.getByText('Ese ya es tu correo.')).toBeVisible();
    await hoja.getByLabel('Tu correo nuevo').fill('datos-nuevo@prueba');
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(hoja.getByText('A ese correo le falta algo. ¿Lo revisas?')).toBeVisible();
    await hoja.getByLabel('Tu correo nuevo').fill(nuevo);
    await hoja.getByRole('button', { name: 'Enviarme un código' }).click();

    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    await expect(codigo.getByText(`Lo mandamos a ${nuevo}. Se confirma solo al sexto número.`)).toBeVisible();
    await expect(codigo.getByText(/^Reenviar en 0:\d\d$/)).toBeVisible();
    await expect(codigo.getByText(`Mientras, sigues entrando con ${antes}.`)).toBeVisible();
    await expect(codigo.getByText('¿No te llega? Búscalo en Spam o en Promociones.')).toBeVisible();
    await revisarAccesibilidad(page);
    await codigo.getByLabel('Tu código de 6 números').fill(CODIGO === '111111' ? '222222' : '111111');
    await expect(codigo.getByText('Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?')).toBeVisible();
    await expect(page.getByText(antes)).toBeVisible();

    await codigo.getByLabel('Tu código de 6 números').fill(CODIGO);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(`Listo. Desde ahora entras con ${nuevo}.`)).toBeVisible();
    await avisoArriba(page);
    await expect(page.getByLabel('Tus datos').getByText(nuevo)).toBeVisible();
  });

  await test.step('«Escribir otro correo» regresa al primer paso con lo escrito', async () => {
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await page.getByRole('dialog').getByLabel('Tu correo nuevo').fill(correoDe(page, 'datos-otro'));
    await page.getByRole('dialog').getByRole('button', { name: 'Enviarme un código' }).click();
    await page.getByRole('dialog', { name: 'Escribe tu código.' }).getByRole('button', { name: 'Escribir otro correo' }).click();
    await expect(page.getByRole('dialog', { name: 'Tu correo nuevo' }).getByLabel('Tu correo nuevo')).toHaveValue(correoDe(page, 'datos-otro'));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await test.step('«Cerrar en todos mis dispositivos» la saca, la manda a Entrar y «atrás» no regresa', async () => {
    await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/cuenta\/datos$/);
    await visit(page, '/cuenta/datos');
    await expect(page).toHaveURL(/\/entrar/);
  });
});
```

Si salen 429 al correr todas las pruebas de navegador, agregar la variable solo de pruebas que dice `..\..\RUTA-EJECUCION-2.md` para subir ese límite en `alumna-preparar`, y decírselo al usuario.

Con un puerto propio (`E2E_PORT`, ver `playwright.config.ts` y `scripts/e2e-next.cjs`): así no hace falta esperar a otras sesiones con navegador. En PowerShell:

Run: `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora datos` (en bash, `E2E_PORT=3102 P test:e2e …`)
Expected: FAIL (`/cuenta/datos` da 404).

- [ ] **Step 8: El esqueleto.** Create `src/components/alumna/cuenta/esqueleto-datos.tsx` (`.f2-sk` de `mas-2f.css`: la cabeza de Mis datos, un renglón por dato con su círculo de 40 px y dos barras, y el recuadro de Tu salud). Va en un archivo de componentes, no dentro de `loading.tsx`: lo usan los `loading.tsx` de `datos` y de `salud` y la ruta de Tu salud (tarea 12), y un archivo especial de Next solo exporta su `default`.

```tsx
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { cn } from '@/lib/utils';

const CARD = 'rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)';

/** `.f2-sk`: late de .45 a 1 en 1.2 s, ida y vuelta; con «reducir movimiento», quieto. Círculo o barra con puntas redondas. */
function Sk({ w, h, round = false }: { w: number; h: number; round?: boolean }) {
  return <i aria-hidden style={{ width: w, height: h }} className={cn('block shrink-0 bg-ink/9 motion-safe:animate-[a-late_1.2s_ease-in-out_infinite_alternate]', round ? 'rounded-full' : 'rounded-md')} />;
}

/**
 * Mis datos mientras carga (`datosArm` con «Cargando»): la cabeza ya va puesta (como en el dibujo), así no salta al
 * llegar la página. También lo usa `/cuenta/salud` en computadora mientras pasa a Mis datos (tarea 12).
 */
export function EsqueletoDatos() {
  return (
    <div data-mis-datos className="flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[560px] lg:gap-6" aria-busy="true">
      <CuentaCabeza et="Mis datos" titulo="Mis datos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
      <span className="sr-only" role="status">
        Cargando tus datos…
      </span>
      <div className={cn(CARD, 'px-4 py-1')}>
        {[150, 170, 110, 210].map((w) => (
          <div key={w} className="flex min-h-[68px] items-center gap-3 py-2.5 [&+&]:border-t [&+&]:border-(--a-hair)">
            <Sk w={40} h={40} round />
            <span className="flex flex-col gap-1.5">
              <Sk w={72} h={10} />
              <Sk w={w} h={16} />
            </span>
          </div>
        ))}
      </div>
      <div className={cn(CARD, 'flex items-center gap-3 p-4')}>
        <Sk w={40} h={40} round />
        <span className="flex flex-col gap-1.5">
          <Sk w={80} h={16} />
          <Sk w={220} h={10} />
        </span>
      </div>
    </div>
  );
}
```

Create `src/app/alumna/(app)/cuenta/datos/loading.tsx`:

```tsx
import { EsqueletoDatos } from '@/components/alumna/cuenta/esqueleto-datos';
import { AppColumns } from '@/components/alumna/shell';

export default function Loading() {
  return (
    <AppColumns>
      <EsqueletoDatos />
    </AppColumns>
  );
}
```

Y en `src/app/alumna/alumna.css`, junto a las demás `@keyframes` (después de `a-sube`):

```css
/* El esqueleto de la cuenta (`.f2-sk` de mas-2f.css). */
@keyframes a-late {
  from {
    opacity: 0.45;
  }
  to {
    opacity: 1;
  }
}
```

(`bg-ink/9` es `rgb(44 44 44 / .09)` de `.f2-sk`. Si Tailwind no acepta `/9`, usar `bg-[rgb(44_44_44/0.09)]`.)

- [ ] **Step 9: La hoja de un dato.** Create `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`. Cada error va junto a su campo (el `field` del `ActionResult`); sin internet, `ASinInternet` entre «Guardar» y «Cancelar», los tres en `ASheetFooter` (un `flex flex-col gap-2`: con el `my-2` de la 10d quedan los 16 px de `.f2-ed .pie`). El celular abre la lista de países en la misma hoja, como Tus datos.

```tsx
'use client';

import { ArrowLeft, Cake, Smartphone, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { updateProfileAction } from '@/app/alumna/_acciones/perfil';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { CountryList } from '@/components/alumna/country-list';
import { ET } from '@/components/alumna/et';
import { AField, AFieldError, AInput, A_SELECT } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { MESES } from '@/lib/alumna/fechas';
import { DATOS, fechaDePartes, partesDeFecha, type DatoId, type MisDatos } from '@/lib/alumna/mis-datos';
import { countryOptions, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const digits = (v: string) => v.replace(/\D/g, '');

type Props = {
  /** El dato que se está cambiando; null con la hoja cerrada. */
  dato: DatoId | null;
  datos: MisDatos;
  onClose: () => void;
  /** Guardó: la página cierra la hoja, se vuelve a leer y enseña el aviso. */
  onListo: (dato: DatoId) => void;
};

/** Mis datos › «Cambiar» (pantalla A, `.hoja.f2-ed`): un solo campo, «Guardar» y «Cancelar». 440 px en computadora. */
export function HojaDato({ dato, datos, onClose, onListo }: Props) {
  return (
    <ASheet open={dato !== null} onClose={onClose} size="md">
      {dato ? <CuerpoDato key={dato} dato={dato} datos={datos} onClose={onClose} onListo={onListo} /> : null}
    </ASheet>
  );
}

function CuerpoDato({ dato, datos, onClose, onListo }: Props & { dato: DatoId }) {
  const [name, setName] = useState(datos.name);
  const [lastName, setLastName] = useState(datos.lastName);
  const [phone, setPhone] = useState(datos.phone ?? '');
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(datos.phone ?? '').country);
  const inicio = partesDeFecha(datos.birthDate);
  const [dia, setDia] = useState(inicio.dia);
  const [mes, setMes] = useState(inicio.mes);
  const [anio, setAnio] = useState(inicio.anio);
  const [view, setView] = useState<'dato' | 'paises'>('dato');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const options = useMemo(() => (typeof window === 'undefined' ? [] : countryOptions()), []);
  const { country, national } = splitPhone(phone, prefer);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  // Al regresar de la lista de países, el foco vuelve a la lada (como Tus datos: dos cuadros, por Base UI).
  const seen = useRef(view);
  useEffect(() => {
    const back = seen.current === 'paises' && view === 'dato';
    seen.current = view;
    if (!back) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => document.getElementById('dato-celular-pais')?.focus());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [view]);

  function pickCountry(next: CountryCode) {
    setPrefer(next);
    setPhone(joinPhone(next, national));
    setView('dato');
  }

  function cambios() {
    if (dato === 'nombre') return { name, lastName };
    if (dato === 'cel') return { phone };
    return { birthDate: fechaDePartes(dia, mes, anio) };
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await updateProfileAction(cambios()).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      return;
    }
    onListo(dato);
  }

  if (view === 'paises') {
    return (
      <div
        className="flex flex-col gap-4"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setView('dato');
          }
        }}
      >
        <ASheetHeader title="¿De dónde es tu número?" />
        <button
          type="button"
          aria-label="Regresar a tu celular"
          onClick={() => setView('dato')}
          className="grid size-11 shrink-0 place-items-center self-start rounded-full border border-(--a-field) bg-(--a-card) text-ink outline-none transition-colors hover:border-ink focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
        >
          <ArrowLeft aria-hidden className="size-[18px]" strokeWidth={1.6} />
        </button>
        <CountryList options={options} selected={country} onPick={pickCountry} variant="hoja" />
      </div>
    );
  }

  const birthError = errorOf('birthDate');
  const general = error && !error.offline && !error.field ? error.message : null;
  return (
    <>
      <ASheetHeader step={<p className={ET}>Mis datos</p>} title={DATOS[dato].titulo} />
      {/* `.f2-edc`: 14 px entre piezas, 4 arriba y 8 abajo. */}
      <form id="dato-form" onSubmit={guardar} noValidate className="flex flex-col gap-3.5 pt-1 pb-2">
        {dato === 'nombre' ? (
          <div className="grid grid-cols-2 gap-3">
            <AField id="dato-nombre" label="Nombre" icon={User} placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
            <AField id="dato-apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
          </div>
        ) : null}
        {dato === 'cel' ? (
          <APhoneField id="dato-celular" label="Celular" icon={Smartphone} value={phone} onChange={setPhone} country={prefer} onCountryChange={setPrefer} onOpenList={() => setView('paises')} error={errorOf('phone')} />
        ) : null}
        {dato === 'cumple' ? (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
              <Cake aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} />
              Fecha de nacimiento
            </legend>
            <div className="grid grid-cols-[minmax(0,90fr)_minmax(0,169fr)_minmax(0,112fr)] gap-2.5">
              <AInput aria-label="Día" inputMode="numeric" autoComplete="bday-day" placeholder="Día" maxLength={2} value={dia} onChange={(e) => setDia(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className="px-4" />
              <select aria-label="Mes" autoComplete="bday-month" value={mes} onChange={(e) => setMes(e.target.value)} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className={cn(A_SELECT, !mes && 'text-ink/50')}>
                <option value="">Mes</option>
                {MESES.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, '0')}>
                    {m[0].toUpperCase() + m.slice(1)}
                  </option>
                ))}
              </select>
              <AInput aria-label="Año" inputMode="numeric" autoComplete="bday-year" placeholder="Año" maxLength={4} value={anio} onChange={(e) => setAnio(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'dato-nacimiento-error' : undefined} className="px-4" />
            </div>
            {birthError ? <AFieldError id="dato-nacimiento-error">{birthError}</AFieldError> : null}
          </fieldset>
        ) : null}
        {general ? <ANotice tone="error">{general}</ANotice> : null}
      </form>
      <ASheetFooter>
        <AButton type="submit" form="dato-form" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'dato-falla' : undefined}>
          {busy ? 'Guardando…' : 'Guardar'}
        </AButton>
        {error?.offline ? <ASinInternet id="dato-falla" /> : null}
        <ATextLink onClick={onClose} disabled={busy}>
          Cancelar
        </ATextLink>
      </ASheetFooter>
    </>
  );
}
```

Los textos de error del dibujo («A tu celular le faltan números: son 10.», «Esa fecha no existe. ¿La revisas?») eran de muestra: salen los del servidor (`profileSchema` y `assertBirthDate`), los mismos de Tus datos.

- [ ] **Step 10: La hoja del correo.** Create `src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx`. Primer paso: el correo nuevo, revisado en la pantalla con la regla de Entrar; segundo: el código, que se confirma solo al sexto número, con la cuenta atrás y los casos de `code-step.tsx` (casillas apagadas y «Enviarme otro código» si venció o se acabaron los intentos). El servidor devuelve el mensaje y el campo, no el código de Better Auth: el código vencido o sin intentos se reconoce por su texto (`authMessage` es la misma lista de textos que usa el servidor), y «ese correo ya tiene cuenta» también por su texto, `EMAIL_TAKEN` (no por `field: 'newEmail'`, que comparten el tope y «es el mismo correo»: revisión del 2026-12-04).

Antes, **mover `SAME_EMAIL` y `EMAIL_TAKEN` a `src/lib/alumna/auth-messages.ts`** (que ya se importa en el cliente), con los mismos textos. En `src/lib/alumna/email-change.ts`, quitar las dos `const`, importarlas de `./auth-messages` y reexportarlas (`export { EMAIL_TAKEN, SAME_EMAIL } from './auth-messages';`): así `tests/alumna-email-change.test.ts` y quien las use desde ahí no cambian. `email-change.ts` lee la base y no puede ir al cliente.

```tsx
'use client';

import { Clock, Info, Loader2, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { confirmEmailChangeAction, requestEmailChangeAction } from '@/app/alumna/_acciones/correo';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ACodeInput } from '@/components/alumna/code-input';
import { ET } from '@/components/alumna/et';
import { AField } from '@/components/alumna/field';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink, aTextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR, CODE_NOT_ARRIVED, EMAIL_TAKEN, authMessage } from '@/lib/alumna/auth-messages';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';

/** Cuánto espera para poder pedir otro código (como Entrar). */
const RESEND_SECONDS = 30;
const VENCIDO = authMessage({ code: 'OTP_EXPIRED' });
/** Con estos el código ya no sirve: las casillas se apagan y toca pedir otro. */
const MUERTO = new Set([VENCIDO, authMessage({ code: 'TOO_MANY_ATTEMPTS' })]);

type Props = {
  open: boolean;
  /** El correo con el que entra hoy: «Mientras, sigues entrando con…». */
  actual: string;
  /** El WhatsApp del estudio con el mensaje escrito, para «Escríbenos» junto a «Ese correo ya tiene una cuenta…». */
  waTomado: string | null;
  onClose: () => void;
  /** Ya cambió: la página cierra la hoja, se vuelve a leer y enseña el aviso con el correo nuevo. */
  onListo: (nuevo: string) => void;
};

/** Mis datos › «Cambiar correo» (pantalla B, `.f2-ed.f2-co`): dos pasos en la misma hoja. */
export function HojaCorreo({ open, actual, waTomado, onClose, onListo }: Props) {
  return (
    <ASheet open={open} onClose={onClose} size="md">
      {open ? <CuerpoCorreo actual={actual} waTomado={waTomado} onListo={onListo} /> : null}
    </ASheet>
  );
}

function Mientras({ actual, className }: { actual: string; className?: string }) {
  return (
    <p className={className}>
      Mientras, sigues entrando con <b className="font-medium text-ink [overflow-wrap:anywhere]">{actual}</b>.
    </p>
  );
}

function CuerpoCorreo({ actual, waTomado, onListo }: Pick<Props, 'actual' | 'waTomado' | 'onListo'>) {
  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo');
  const [nuevo, setNuevo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinRed, setSinRed] = useState(false);

  async function pedir(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const valor = nuevo.trim().toLowerCase();
    setError(null);
    setSinRed(false);
    if (!correoCompleto(valor)) {
      setError(CORREO_INCOMPLETO);
      return;
    }
    setEnviando(true);
    const result = await requestEmailChangeAction({ newEmail: valor }).catch(() => null);
    setEnviando(false);
    if (!result) return setSinRed(true);
    if (!result.ok) return setError(result.message);
    setNuevo(valor);
    setPaso('codigo');
  }

  if (paso === 'codigo') return <PasoCodigo nuevo={nuevo} actual={actual} waTomado={waTomado} onOtroCorreo={() => setPaso('correo')} onListo={onListo} />;
  return (
    <>
      <ASheetHeader step={<p className={ET}>Mis datos</p>} title="Tu correo nuevo" lead="Te mandamos un código a ese correo para confirmar que es tuyo." />
      <form id="correo-form" onSubmit={pedir} noValidate className="flex flex-col gap-3.5 pt-1 pb-2">
        <AField id="correo-nuevo" label="Tu correo nuevo" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="nombre@correo.com" maxLength={254} value={nuevo} onChange={(e) => setNuevo(e.target.value)} error={error ?? undefined} />
      </form>
      <ASheetFooter>
        <AButton type="submit" form="correo-form" block loading={enviando} failed={sinRed} aria-describedby={sinRed ? 'correo-falla' : undefined}>
          {enviando ? 'Enviando…' : 'Enviarme un código'}
        </AButton>
        {sinRed ? <ASinInternet id="correo-falla" /> : null}
        {/* `.f2-mi`: al centro, 8 px más abajo. */}
        <Mientras actual={actual} className="mt-2 text-center text-sm leading-[1.45] text-(--a-txt2)" />
      </ASheetFooter>
    </>
  );
}

type Falla = { texto: string; icono: 'info' | 'reloj' | 'red' };

function PasoCodigo({ nuevo, actual, waTomado, onOtroCorreo, onListo }: { nuevo: string; actual: string; waTomado: string | null; onOtroCorreo: () => void; onListo: (nuevo: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Falla | null>(null);
  // Al confirmar, alguien ya tenía ese correo: junto al error va «Escríbenos».
  const [tomado, setTomado] = useState(false);
  const [dead, setDead] = useState(false);
  const [shake, setShake] = useState(0);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const [resendFailed, setResendFailed] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Al vencer el código, el foco va al botón que lo reemplaza; al reenviar bien, vuelve a las casillas.
  const wasDead = useRef(false);
  useEffect(() => {
    if (dead) document.getElementById('otro-codigo')?.focus();
    else if (wasDead.current) document.getElementById('codigo')?.focus();
    wasDead.current = dead;
  }, [dead]);

  async function check(value: string) {
    setBusy(true);
    setError(null);
    setTomado(false);
    setResendFailed(false);
    setSentAgain(false);
    const result = await confirmEmailChangeAction({ newEmail: nuevo, otp: value }).catch(() => null);
    if (result?.ok) {
      // Sigue «Revisando…» hasta que la página cierre la hoja.
      onListo(result.data.email);
      return;
    }
    setBusy(false);
    setShake((n) => n + 1);
    if (!result) {
      setError({ texto: ALUMNA_NETWORK_ERROR, icono: 'red' });
      return;
    }
    setError({ texto: result.message, icono: result.message === VENCIDO ? 'reloj' : 'info' });
    setTomado(result.message === EMAIL_TAKEN);
    if (MUERTO.has(result.message)) {
      setDead(true);
      return;
    }
    // Los números se quedan a la vista y seleccionados: al escribir, el primero los reemplaza.
    requestAnimationFrame(() => {
      const el = document.getElementById('codigo') as HTMLInputElement | null;
      el?.focus();
      el?.select();
    });
  }

  function type(value: string) {
    if (error) setError(null);
    setCode(value);
  }

  async function reenviar() {
    if (resending) return;
    setResending(true);
    setResendFailed(false);
    const result = await requestEmailChangeAction({ newEmail: nuevo }).catch(() => null);
    setResending(false);
    if (!result) return setResendFailed(true);
    if (!result.ok) {
      // El tope de códigos u otro error del servidor: bajo las casillas.
      setError({ texto: result.message, icono: 'info' });
      setTomado(false);
      return;
    }
    setError(null);
    setTomado(false);
    setDead(false);
    setCode('');
    setSentAgain(true);
    setWait(RESEND_SECONDS);
  }

  const Icono = error?.icono === 'red' ? WifiOff : error?.icono === 'reloj' ? Clock : Info;
  return (
    <>
      <ASheetHeader step={<p className={ET}>Mis datos</p>} title="Escribe tu código." lead={`Lo mandamos a ${nuevo}. Se confirma solo al sexto número.`} />
      <div className="flex flex-col gap-3">
        <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy || dead} dim={dead} error={!!error} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        {error ? (
          <p id="codigo-error" role="alert" className="flex items-center justify-center gap-2 text-center text-sm leading-[1.4] font-medium text-em">
            <Icono aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            {error.texto}
          </p>
        ) : (
          <p role="status" className="flex items-center justify-center gap-2 text-center text-sm text-(--a-txt2) empty:hidden">
            {busy ? (
              <>
                <Loader2 aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" strokeWidth={1.8} />
                Revisando…
              </>
            ) : sentAgain ? (
              'Te mandamos un código nuevo.'
            ) : null}
          </p>
        )}
      </div>
      {dead ? (
        // `.f2-co .cod-m + .btn`: 2 px de más sobre el gap; el aviso sin internet, a 16 px (10d).
        <div className="mt-0.5 flex flex-col gap-2">
          <AButton id="otro-codigo" block onClick={reenviar} loading={resending} failed={resendFailed} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
            Enviarme otro código
          </AButton>
          {resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
        </div>
      ) : null}
      {/* `.entre.f2-re`: 14 px arriba, lo de la izquierda y «Escribir otro correo» a los lados. */}
      <div className="mt-3.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          {dead ? null : wait > 0 && !error ? (
            <span className="text-sm text-(--a-txt2)">Reenviar en 0:{String(wait).padStart(2, '0')}</span>
          ) : (
            <ATextLink onClick={reenviar} disabled={busy} className={resendFailed ? 'text-em' : undefined} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
              Enviarme otro código
            </ATextLink>
          )}
          <ATextLink onClick={onOtroCorreo} disabled={busy}>
            Escribir otro correo
          </ATextLink>
          {tomado && waTomado ? (
            <a href={waTomado} target="_blank" rel="noreferrer" className={aTextLink}>
              <span>Escríbenos</span>
            </a>
          ) : null}
        </div>
        {!dead && resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
      </div>
      {/* `.f2-no`: línea fina arriba, 16 px de margen, 14 de relleno y 6 entre renglones, al centro. */}
      <div className="mt-4 flex flex-col gap-1.5 border-t border-(--a-hair) pt-3.5 text-center text-sm leading-[1.45] text-(--a-txt2)">
        <Mientras actual={actual} />
        <p>{CODE_NOT_ARRIVED}</p>
      </div>
    </>
  );
}
```

(Al volver con «Escribir otro correo», `CuerpoCorreo` conserva `nuevo`: el campo sale con lo que había escrito.)

- [ ] **Step 11: «Cerrar en todos mis dispositivos», la vista y la página.**

Create `src/app/alumna/(app)/cuenta/datos/cerrar-todos.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { setBadge } from '@/components/alumna/avisos/push-cliente';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, type AuthError } from '@/lib/alumna/auth-messages';

/**
 * Mis datos › «Cerrar en todos mis dispositivos» (`.f2-ct`): no pregunta. Cierra todas sus sesiones, esta también, y
 * la manda a Entrar con `replace` (como «Cerrar sesión»: «atrás» no regresa a la cuenta).
 */
export function CerrarTodos() {
  const [cerrando, setCerrando] = useState(false);
  const [falla, setFalla] = useState<{ red: boolean; texto: string } | null>(null);

  async function cerrar() {
    if (cerrando) return;
    setCerrando(true);
    setFalla(null);
    const { error } = await alumnaAuthClient.revokeSessions().catch((): { error: AuthError } => ({ error: {} }));
    if (error) {
      setCerrando(false);
      setFalla({ red: !error.status, texto: authMessage(error) });
      return;
    }
    setBadge(0);
    window.location.replace('/entrar');
  }

  return (
    <div className="flex flex-col gap-2.5 text-center lg:items-start lg:text-left">
      <div className="flex flex-col gap-2 lg:items-start">
        <AButton variant="outline" block className="lg:w-auto" onClick={cerrar} loading={cerrando} failed={!!falla} aria-describedby={falla ? 'cerrar-falla' : undefined}>
          {cerrando ? 'Cerrando…' : 'Cerrar en todos mis dispositivos'}
        </AButton>
        {falla?.red ? <ASinInternet id="cerrar-falla" /> : falla ? <AButtonError id="cerrar-falla">{falla.texto}</AButtonError> : null}
      </div>
      <p className="text-sm leading-[1.45] text-(--a-txt2)">
        También cierra la sesión en <span className="lg:hidden">este celular</span>
        <span className="hidden lg:inline">esta computadora</span>: vas a entrar otra vez con tu correo.
      </p>
    </div>
  );
}
```

Create `src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx`:

```tsx
'use client';

import { Cake, Heart, Mail, Smartphone, User, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { aInlineLink, aTextLink } from '@/components/alumna/text-link';
import { DATOS, correoListo, type DatoId, type MisDatos } from '@/lib/alumna/mis-datos';
import { cn } from '@/lib/utils';
import { CerrarTodos } from './cerrar-todos';
import { HojaCorreo } from './hoja-correo';
import { HojaDato } from './hoja-dato';

const CARD = 'rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)';

/** El correo se parte antes de la arroba (`<wbr>` de `datosArm`; «se parte antes de la arroba» en mas-2f.css). */
function correoPartible(correo: string): ReactNode {
  const i = correo.lastIndexOf('@');
  return i > 0 ? (
    <>
      {correo.slice(0, i)}
      <wbr />
      {correo.slice(i)}
    </>
  ) : (
    correo
  );
}

/** Un renglón (`.f2-fl`): ícono en círculo marfil, etiqueta chica, el dato y «Cambiar». */
function Renglon({ icon: Icon, etiqueta, valor, onCambiar }: { icon: LucideIcon; etiqueta: string; valor: ReactNode; onCambiar: () => void }) {
  return (
    <div className="flex min-h-[68px] items-center gap-2.5 py-2.5 lg:gap-3 [&+&]:border-t [&+&]:border-(--a-hair)">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-ink lg:size-10">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{etiqueta}</span>
        <b className="text-base leading-normal font-medium [overflow-wrap:break-word] lg:[overflow-wrap:anywhere]">{valor}</b>
      </span>
      <button type="button" aria-label={`Cambiar ${etiqueta.toLowerCase()}`} onClick={onCambiar} className={aTextLink}>
        <span>Cambiar</span>
      </button>
    </div>
  );
}

/** Mis datos (pantalla A): sus datos con «Cambiar», Tu salud, cerrar en todos y cómo borrar su cuenta. */
export function MisDatosVista({ datos }: { datos: MisDatos }) {
  const router = useRouter();
  const [dato, setDato] = useState<DatoId | null>(null);
  const [correo, setCorreo] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = (texto: string) => setAviso({ texto, arriba: true, n: Date.now() });

  return (
    <div data-mis-datos className="flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[560px] lg:gap-6">
      <CuentaCabeza et="Mis datos" titulo="Mis datos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
      {/* `.f2-ls`: 4 px arriba y abajo, 16 a los lados; una línea fina entre renglones. */}
      <section aria-label="Tus datos" className={cn(CARD, 'px-4 py-1')}>
        <Renglon icon={User} etiqueta={DATOS.nombre.etiqueta} valor={datos.nombreCompleto} onCambiar={() => setDato('nombre')} />
        <Renglon icon={Smartphone} etiqueta={DATOS.cel.etiqueta} valor={datos.celular ?? 'Sin celular'} onCambiar={() => setDato('cel')} />
        <Renglon icon={Cake} etiqueta={DATOS.cumple.etiqueta} valor={datos.cumple ?? 'Sin cumpleaños'} onCambiar={() => setDato('cumple')} />
        <Renglon icon={Mail} etiqueta="Correo" valor={correoPartible(datos.correo)} onCambiar={() => setCorreo(true)} />
      </section>
      {/* `.f2-sa`: el ícono con aro fino y corazón tierra, el texto y la liga. */}
      <section aria-label="Tu salud" className={cn(CARD, 'flex items-center gap-3 p-4')}>
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full text-em shadow-[inset_0_0_0_1px_rgb(44_44_44/0.14)]">
          <Heart className="size-[18px]" strokeWidth={1.6} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-base leading-normal font-medium">Tu salud</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{datos.permisoEl ? `Nos diste tu permiso el ${datos.permisoEl}.` : 'Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.'}</span>
        </span>
        <Link href="/cuenta/salud" className={aTextLink}>
          <span>{datos.permisoEl ? 'Actualizar' : 'Llenarlo'}</span>
        </Link>
      </section>
      <CerrarTodos />
      <p className="text-center text-sm leading-[1.45] text-(--a-txt2) lg:text-left">
        ¿Quieres borrar tu cuenta?{' '}
        {datos.waBorrarCuenta ? (
          <a href={datos.waBorrarCuenta} target="_blank" rel="noreferrer" className={aInlineLink}>
            Escríbenos
          </a>
        ) : (
          'Escríbenos'
        )}
      </p>
      <HojaDato
        dato={dato}
        datos={datos}
        onClose={() => setDato(null)}
        onListo={(d) => {
          setDato(null);
          router.refresh();
          avisar(DATOS[d].listo);
        }}
      />
      <HojaCorreo
        open={correo}
        actual={datos.correo}
        waTomado={datos.waCorreoTomado}
        onClose={() => setCorreo(false)}
        onListo={(nuevo) => {
          setCorreo(false);
          router.refresh();
          avisar(correoListo(nuevo));
        }}
      />
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} centrado />
    </div>
  );
}
```

Create `src/app/alumna/(app)/cuenta/datos/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { AppColumns } from '@/components/alumna/shell';
import { requireAlumna } from '@/lib/alumna/session';
import { loadMisDatos } from './cargar';
import { MisDatosVista } from './mis-datos-vista';

export const metadata: Metadata = { title: 'Mis datos' };

/** Mis datos (pantalla A del 2f). En computadora, la columna de 560 px al centro (I8). */
export default async function MisDatosPage() {
  const alumna = await requireAlumna();
  const { datos } = await loadMisDatos(alumna);
  return (
    <AppColumns>
      <MisDatosVista datos={datos} />
    </AppColumns>
  );
}
```

En `src/lib/alumna/menu.ts`, en `MENU` (`User` ya está importado; si otra tarea ya puso renglones, conservarlos):

```ts
export const MENU: MenuItem[] = [
  { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo, tu teléfono y tu salud', icon: User, order: 10 },
];
```

Con el renglón, la cabecera de Tu cuenta (15b) ya lleva a Mis datos (`datosItem()`): correr también `cuenta` en el Step 13 y, si su prueba decía que sin el renglón no hay liga, cambiarla para que la busque.

- [ ] **Step 12: Comprobación visual antes de la revisión.** Las pruebas en verde no bastan: no miden si se parece.
  1. En `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\`: `node herramientas\arma.cjs f1` y abrir `_local-2f-pantallas.html`. Grupo **A · Mis datos** (`datos2f`) con «Qué pasa» en: «Lo que toques», «Cargando», «Cambiar el celular», «Cambiar el nombre», «Cambiar el cumpleaños», «Sin internet al guardar», «Guardó: aviso arriba» y «Cerrando en todos…», y «El recuadro Tu salud» en las dos opciones. Grupo **B · Cambiar el correo** (`correo2f`) con «En qué va» en: «1 · Lo que toques», «1 · Escribió el mismo correo», «2 · Escribe tu código», «2 · Código equivocado», «2 · Código vencido», «2 · Ese correo ya tiene cuenta» y «Listo».
  2. Las capturas de la app: copiar `tests/e2e/capturas-2c.alumna.ts` a `tests/e2e/capturas-2f.alumna.ts` (mismo destino y forma) con `/cuenta/datos` (Sofía), cada hoja abierta, el esqueleto (con `page.route` que demore la página) y los dos pasos del correo, a **390 y 1280 px**. Se corren con el mismo puerto propio (`$env:E2E_PORT = '3102'`).
  3. Poner cada captura junto a la misma pantalla del dibujo y medir con las herramientas del navegador. Los valores salen del CSS, no de este plan: `.f2-col` (24 px entre piezas en computadora), `.f2-a560`, `.f2-ls` (4 × 16), `.f2-fl` (alto mínimo 68, 10 arriba y abajo, 12 entre piezas; 10 y círculo de 36 en celular), `.f2-fl-i` y `.f2-fl-i.ti`, `.f2-sa`, `.f2-ct` (10 entre piezas; a la izquierda y botón a su ancho en computadora), `.f2-bc`, `.f2-edc` (14 y 4/8), `.hoja.f2-ed` (440), `.f2-mi`, `.f2-re` (14), `.f2-no` (16, 14 y 6), `.f2-sk`, `.d2-av.arr` y la última regla de `mas-2f.css` (el aviso), y de `linea.css` `.t1`, `.et`, `.cab`, `.circ`, `.tj`. Lo que no coincida se arregla en el código (no en el dibujo) y se vuelve a capturar.
  4. Anotar en el mensaje del commit lo que se dejó distinto a propósito (por accesibilidad o por la spec).

- [ ] **Step 13: Correr y commit.**

Con un puerto propio (`E2E_PORT`, ver `playwright.config.ts` y `scripts/e2e-next.cjs`): así no hace falta esperar a otras sesiones con navegador. En PowerShell:

Run: `P test tests/alumna-mis-datos.test.ts`, `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora datos entrar cuenta`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

```bash
git add src/lib/alumna/correo-valido.ts src/lib/alumna/mis-datos.ts src/lib/alumna/auth-messages.ts src/lib/alumna/email-change.ts src/app/alumna/entrar/email-step.tsx src/components/alumna/cuenta/cabeza.tsx src/components/alumna/cuenta/esqueleto-datos.tsx "src/app/alumna/(app)/cuenta/datos" src/app/alumna/alumna.css src/lib/alumna/menu.ts tests/alumna-mis-datos.test.ts tests/e2e/alumna-helpers.ts tests/e2e/entrar.alumna.ts tests/e2e/datos.alumna.ts tests/e2e/capturas-2f.alumna.ts
git commit -m "Alumnas: Mis datos con su Cambiar, cambiar el correo en dos pasos y cerrar en todos mis dispositivos, como lo dibujó Fable"
```


---

### Task 12: Tu salud y «Borrar mis datos de salud»

**Dibujo cerrado (2026-12-04):** pantalla C (`salud2f` de `mas-2f.js`, con `saludForm`); valores de `mas-2f.css` (`.f2-sft`, `.f2-sf`, `.f2-pe`, `.f2-spie`, `.f2-bb`, `.hoja.f2-sv`, `.f2-sv .f2-sf`, `.f2-bol`, `.ln.f2 .f2-sf .perm .casilla+.campo-m`) y la pregunta de borrar de `mas-2d.css` (`.qp-h`, `.d2-ca`, `.d2-qpb`, `.d2-us`). Lo elegido (`ELECCIONES-2F.md`): **en computadora, Tu salud es una ventana sobre Mis datos**; los avisos van arriba; **sin el renglón «Lo ven la coach de tu clase y Gerencia. Nadie más.»** Lo del servidor ya está (tareas 1, 7 y 10b).

**Modelo:** Opus en high (pantalla con dibujo y datos de salud). Revisión con Opus en high en un agente aparte, después de la comprobación visual (Step 8).

**Lo que dice el dibujo y decidió el usuario:**
- **Celular:** página propia, `/cuenta/salud`, con «Regresar a Mis datos». Etiqueta «Tu salud», título «Tu salud» y «Cuéntale a tu coach cómo llegas.». El formulario va en una tarjeta (`.f2-sft`: 18 × 16) y abajo «Guardar» y «Borrar mis datos de salud».
- **Computadora:** ventana de **540 px** (`.hoja.f2-sv`) sobre Mis datos, con «Mis datos» arriba del título. «Actualizar» (o «Llenarlo») de Mis datos la abre ahí mismo, sin navegar. Si se abre `/cuenta/salud` en computadora, pasa enseguida a `/cuenta/datos` con `router.replace` (sin recargar; «atrás» no regresa a `/cuenta/salud`) y Mis datos abre la ventana al llegar. **No se usa `window.history.replaceState`** (revisión del 2026-12-04, B1): Next 16 lo integra conservando el árbol de antes, y el `router.refresh()` que sigue a guardar o borrar pide la página de `datos` sobre la de `salud`; React monta la vista otra vez y el aviso de «Listo» se pierde. Con `router.replace` toda la vida de la ventana pasa en la vista de `datos`.
- **Nunca dos formularios montados a la vez:** en `/cuenta/salud` se pinta la página de Tu salud solo en celular; en computadora, y mientras `useDesktop()` vale null (servidor e hidratación), sale el esqueleto de Mis datos (en computadora, hasta que `router.replace` llega a `/cuenta/datos`). En `/cuenta/datos` la ventana solo se monta abierta (Base UI desmonta su contenido al cerrar y además va dentro de `{abierta ? … : null}`).
- **Formulario:** `ConoceteForm` con lo guardado (`initial`) y el texto del permiso vigente (`consentText` de `getLegalTexts`). Arriba, con palomita, «Nos diste tu permiso el 12 de octubre de 2026.» (`longDate(consentAt)`), o, con ícono de información, «Borraste tus datos de salud el 20 de noviembre. Si quieres, cuéntanos de nuevo.» (`longDateShort(withdrawnAt)`, el campo de la 10b). La casilla nace sin marcar cada vez; si falta, «Para guardar falta tu permiso. Márcalo y listo.» junto a la casilla, a 16 px (I15), **sin llamar al servidor** (Conócete se queda con el texto del servidor, «Marca la casilla para guardar tus datos de salud.»). «Guardar» → «Guardando…»; si falla, «No pudimos guardar. Inténtalo de nuevo.» bajo el botón (sin internet, el aviso de siempre).
- **«Borrar mis datos de salud»** (liga, al centro bajo «Guardar») solo si tiene datos con permiso. Pregunta en una ventana sola (en computadora primero se cierra la de Tu salud): «¿Borrar tus datos de salud?», tres renglones en una tarjeta («Se borran tu lesión y lo de embarazo. No se pueden recuperar.», «Tu contacto de emergencia se queda.», «Tu coach ya no lo verá antes de tu clase.», con sus íconos en tierra), «No, dejarlos» primero (principal) y «Sí, borrar» (de contorno) → «Borrando…»; si falla, «No pudimos borrarlos. Inténtalo de nuevo.». «No, dejarlos» regresa a Tu salud (en computadora, la ventana se abre otra vez).
- **Avisos arriba:** «Listo: guardamos lo de tu salud.» y «Borramos tus datos de salud. Tu contacto de emergencia se quedó.». En computadora, la ventana se cierra y el aviso sale centrado sobre Mis datos; en celular se queda en la página, con el formulario puesto al día.

**Files:**
- Modify: `src/components/alumna/sheet.tsx` (tamaño `ml`, 540 px)
- Modify: `src/lib/alumna/mis-datos.ts` (tipo `SaludVista`)
- Modify: `src/app/alumna/(app)/cuenta/datos/cargar.ts` (`loadTuSalud`), `page.tsx`, `mis-datos-vista.tsx` (la ventana y la pregunta)
- Create: `src/app/alumna/(app)/cuenta/datos/abrir-salud.ts` (la marca «abre la ventana al llegar», para `/cuenta/salud` en computadora)
- Create: `src/components/alumna/cuenta/tu-salud.tsx` (`TuSaludForm`), `src/components/alumna/cuenta/borrar-salud.tsx` (`BorrarSalud`)
- Create: `src/app/alumna/(app)/cuenta/salud/page.tsx`, `salud-ruta.tsx`, `loading.tsx`
- Modify: `src/components/alumna/cuenta/esqueleto-datos.tsx` (`EsqueletoTuSalud`)
- Test: `tests/e2e/salud.alumna.ts`

- [ ] **Step 1: Confirmar lo que usa.**

Run: `git grep -n "withdrawnAt" src/lib/alumna/health.ts`, `git grep -n "export async function getLegalTexts" src/lib/legal/texts.ts`, `git grep -n "export async function withdrawHealthAction\|export async function saveHealthAction" src/app/alumna/_acciones/salud.ts` y `git grep -n "export function MisDatosVista\|export async function loadMisDatos" "src/app/alumna/(app)/cuenta/datos"`
Expected: un renglón cada una (10b, tarea 7, tarea 1 y tarea 11). Si falta, no seguir.

- [ ] **Step 2: Las pruebas de navegador, que fallan.** Create `tests/e2e/salud.alumna.ts`:

```ts
import { expect, test, type Locator } from '@playwright/test';
import { ALUMNA, aireDelError, aireEntre, alumnaLista, avisoArriba, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test('Tu salud: llenarla, guardarla con su permiso y borrarla', async ({ page, context }) => {
  await alumnaLista(page, 'salud');
  await visit(page, '/cuenta/datos');
  await page.getByRole('link', { name: 'Llenarlo' }).click();

  // En computadora, la ventana sobre Mis datos (sin navegar); en celular, su página.
  let tuSalud: Locator;
  if (esComputadora(page)) {
    tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
    await expect(tuSalud).toBeVisible();
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    expect((await tuSalud.boundingBox())!.width).toBe(540);
  } else {
    await expect(page).toHaveURL(/\/cuenta\/salud$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
    tuSalud = page.locator('main');
  }
  await expect(tuSalud.getByText('Cuéntale a tu coach cómo llegas.')).toBeVisible();
  await expect(tuSalud.getByText('Lo ven la coach de tu clase y Gerencia. Nadie más.')).toHaveCount(0);
  await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toHaveCount(0);
  await revisarAccesibilidad(page);

  const lesion = tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
  await lesion.getByRole('button', { name: 'Sí' }).click();
  await tuSalud.getByLabel('Cuéntanos cuál').fill('Rodilla derecha');
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');

  await test.step('sin la casilla no se guarda: el aviso a 16 px de la casilla', async () => {
    await tuSalud.getByRole('button', { name: 'Guardar' }).click();
    const sinPermiso = tuSalud.getByText('Para guardar falta tu permiso. Márcalo y listo.');
    await expect(sinPermiso).toBeVisible();
    // Desde el renglón de la casilla (su padre), como en la 10d: el texto puede ser más bajo que la casilla de 26 px.
    expect(await aireEntre(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ }).locator('..'), sinPermiso)).toBe(16);
    expect(await aireEntre(sinPermiso, tuSalud.getByRole('button', { name: 'Guardar' }))).toBeGreaterThanOrEqual(16);
  });

  await test.step('sin internet, el aviso bajo «Guardar» a 16 px', async () => {
    await tuSalud.getByText(/Acepto que LÜMA guarde estos datos de salud/).click();
    await context.setOffline(true);
    await tuSalud.getByRole('button', { name: 'Guardar' }).click();
    const error = tuSalud.locator('#salud-falla');
    await expect(error).toBeVisible();
    expect((await aireDelError(error)).arriba).toBe(16);
    await context.setOffline(false);
  });

  await test.step('guarda: el aviso arriba y la fecha del permiso', async () => {
    await tuSalud.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: guardamos lo de tu salud.')).toBeVisible();
    await avisoArriba(page);
    if (esComputadora(page)) {
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
      await page.getByRole('link', { name: 'Actualizar' }).click();
    }
    await expect(tuSalud.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');
  });

  await test.step('borrar pregunta antes; «No, dejarlos» no toca nada', async () => {
    await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
    const pregunta = page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' });
    await expect(pregunta).toBeVisible();
    // Una ventana sola: en computadora la de Tu salud ya se cerró.
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(pregunta.getByText('Tu contacto de emergencia se queda.')).toBeVisible();
    await revisarAccesibilidad(page);
    await pregunta.getByRole('button', { name: 'No, dejarlos' }).click();
    await expect(pregunta).toHaveCount(0);
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');
  });

  await test.step('«Sí, borrar»: el aviso arriba, lesión y embarazo sin marcar y el contacto se queda', async () => {
    await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
    await page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' }).getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(page.getByText('Borramos tus datos de salud. Tu contacto de emergencia se quedó.')).toBeVisible();
    await avisoArriba(page);
    if (esComputadora(page)) {
      await expect(page.getByText('Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.')).toBeVisible();
      await page.getByRole('link', { name: 'Llenarlo' }).click();
    }
    await expect(tuSalud.getByText(/^Borraste tus datos de salud el \d+ de \w+\. Si quieres, cuéntanos de nuevo\.$/)).toBeVisible();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'false');
    await expect(lesion.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'false');
    await expect(tuSalud.getByLabel('Su nombre')).toHaveValue('Laura Martínez');
    await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toHaveCount(0);
  });
});

test.describe('la dirección /cuenta/salud, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('en computadora pasa a /cuenta/datos sin recargar, con la ventana abierta; al cerrarla, Mis datos', async ({ page }) => {
    test.skip(!esComputadora(page), 'Solo en computadora');
    await visit(page, '/cuenta/salud');
    await expect(page.getByRole('dialog', { name: 'Tu salud' })).toBeVisible();
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    // Un solo formulario montado.
    await expect(page.locator('form#tu-salud')).toHaveCount(1);
    // Una marca en la ventana: si algo recargara la página, se perdería.
    await page.evaluate(() => ((window as unknown as { sinRecargar: string }).sinRecargar = 'misma'));
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mis datos' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { sinRecargar?: unknown }).sinRecargar)).toBe('misma');
  });
});

// B1 de la revisión del 2026-12-04: llegar por /cuenta/salud, guardar y que el aviso de «Listo» se quede (con una
// alumna propia: guarda datos de salud y no se toca a Sofía).
test('en computadora, por /cuenta/salud: guarda, el aviso se queda y el siguiente cambio también avisa', async ({ page }) => {
  test.skip(!esComputadora(page), 'Solo en computadora');
  await alumnaLista(page, 'salud-ruta');
  await visit(page, '/cuenta/salud');
  const tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
  await expect(tuSalud).toBeVisible();
  await tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'No' }).click();
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos de salud/).click();
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  const listo = page.getByText('Listo: guardamos lo de tu salud.');
  await expect(listo).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Ya llegó lo leído de nuevo (la fecha del permiso) y el aviso sigue ahí: la vista no se volvió a montar.
  await expect(page.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
  await expect(listo).toBeVisible();
  await avisoArriba(page);

  await page.getByRole('button', { name: 'Cambiar nombre y apellido' }).click();
  const hoja = page.getByRole('dialog', { name: 'Tu nombre' });
  await hoja.getByLabel('Nombre', { exact: true }).fill('Renata Sofía');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: cambiamos tu nombre.')).toBeVisible();
  await expect(page.getByText('Renata Sofía Solís')).toBeVisible();
  await expect(page.getByText('Listo: cambiamos tu nombre.')).toBeVisible();
});

test.describe('la dirección /cuenta/salud en celular, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('en celular es su página, con «Regresar a Mis datos»', async ({ page }) => {
    test.skip(esComputadora(page), 'Solo en celular');
    await visit(page, '/cuenta/salud');
    await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
    await expect(page.locator('form#tu-salud')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Regresar a Mis datos' })).toHaveAttribute('href', '/cuenta/datos');
    await revisarAccesibilidad(page);
  });
});
```

Con un puerto propio (`E2E_PORT`, ver `playwright.config.ts` y `scripts/e2e-next.cjs`): así no hace falta esperar a otras sesiones con navegador. En PowerShell:

Run: `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora salud` (en bash, `E2E_PORT=3102 P test:e2e …`)
Expected: FAIL (`/cuenta/salud` da 404 y en computadora «Llenarlo» navega).

- [ ] **Step 3: La ventana de 540 px.** En `src/components/alumna/sheet.tsx`, en `SIZE` (los demás no cambian):

```ts
/** El ancho de la ventana en computadora, como el diseño: 400 (Entrar, código), 440 (Tus datos), 540 (Tu salud) y 560 (Conócete). */
const SIZE = {
  sm: 'lg:w-[400px] lg:px-[26px] lg:pt-6 lg:pb-5',
  md: 'lg:w-[440px] lg:px-[26px] lg:pt-6 lg:pb-5',
  ml: 'lg:w-[540px] lg:px-9 lg:pt-8 lg:pb-7',
  lg: 'lg:w-[560px] lg:px-9 lg:pt-8 lg:pb-7',
} as const;
```

(El relleno de `ml` se confirma en el Step 8 contra `.ln.pc .hoja` del dibujo; `.hoja.f2-sv` solo cambia el ancho.)

- [ ] **Step 4: Lo que lee Tu salud.** En `src/lib/alumna/mis-datos.ts`, sumar arriba `import type { Health } from '@/lib/alumna/health';` (solo el tipo: el cliente no carga `health.ts`) y al final:

```ts
/** Tu salud: lo guardado (solo de `getHealth`), el texto del permiso vigente y las dos fechas ya en palabras. */
export type SaludVista = {
  health: Health | null;
  /** `textosLegales.permisoSalud.texto`. */
  consentText: string;
  /** «12 de octubre de 2026»: el permiso que sigue en pie; null si nunca lo dio o lo borró. */
  permisoEl: string | null;
  /** «20 de noviembre» (con el año si es de otro): cuándo borró sus datos de salud; null si no los ha borrado. */
  borradoEl: string | null;
};
```

En `src/app/alumna/(app)/cuenta/datos/cargar.ts`, sumar a las importaciones `getLegalTexts` de `@/lib/legal/texts`, `longDateShort` a la de `@/lib/dates` y `SaludVista` a la de `@/lib/alumna/mis-datos`, y al final:

```ts
/** Mis datos con lo de Tu salud: lo usan las dos páginas (en computadora Tu salud es una ventana sobre Mis datos). */
export async function loadTuSalud(alumna: Alumna): Promise<{ datos: MisDatos; salud: SaludVista }> {
  const [{ datos, health }, legales] = await Promise.all([loadMisDatos(alumna), getLegalTexts(db)]);
  return {
    datos,
    salud: {
      health,
      consentText: legales.permisoSalud.texto,
      permisoEl: datos.permisoEl,
      borradoEl: health?.withdrawnAt ? longDateShort(health.withdrawnAt) : null,
    },
  };
}
```

- [ ] **Step 5: El formulario y la pregunta.** Create `src/components/alumna/cuenta/tu-salud.tsx`:

```tsx
'use client';

import { Check, Info } from 'lucide-react';
import { useState } from 'react';
import { saveHealthAction } from '@/app/alumna/_acciones/salud';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ATextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { SALUD_TEXTOS, type SaludVista } from '@/lib/alumna/mis-datos';
import { GENERIC_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';

type Props = {
  salud: SaludVista;
  /** En la ventana de computadora el pie va al centro; en la página de celular, a lo ancho. */
  enVentana?: boolean;
  /** El marco del formulario: la tarjeta en la página de celular (`.f2-sft`), nada en la ventana. */
  cuerpoClassName?: string;
  onGuardada: () => void;
  onBorrar: () => void;
};

/**
 * Tu salud (pantalla C, `saludForm`): la fecha del permiso o la del borrado, los campos de Conócete con lo guardado
 * y la casilla sin marcar, «Guardar» y, si tiene datos con permiso, «Borrar mis datos de salud». Nada de lo escrito
 * va a la consola (src/lib/alumna/health.ts).
 */
export function TuSaludForm({ salud, enVentana = false, cuerpoClassName, onGuardada, onBorrar }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);

  async function guardar(data: ConoceteData) {
    if (busy) return;
    // Sin la casilla no se manda nada: el texto es el del dibujo (Conócete sigue con el del servidor).
    if (!data.consent) {
      setError({ field: 'consent', message: SALUD_TEXTOS.sinPermiso });
      return;
    }
    setBusy(true);
    setError(null);
    const result = await saveHealthAction(data).catch(() => null);
    setBusy(false);
    if (!result) return setError({ message: ALUMNA_NETWORK_ERROR, offline: true });
    // Sin campo: el error genérico del servidor pasa a «No pudimos guardar…» (el texto del dibujo); los demás (la
    // sesión se cerró, la cuenta no está…) se dicen tal cual, para que no lo intente otra vez sin remedio (M4).
    if (!result.ok) return setError(result.field ? { field: result.field, message: result.message } : { message: result.message === GENERIC_ERROR ? SALUD_TEXTOS.noGuardo : result.message });
    onGuardada();
  }

  // Solo los errores de un campo van al formulario; los demás, bajo «Guardar».
  const deCampo = error?.field ? { field: error.field, message: error.message } : null;
  const delBoton = error && !error.field ? error : null;
  return (
    <>
      {/* `.f2-sf`: 18 px entre piezas. */}
      <div className={cn('flex flex-col gap-[18px]', cuerpoClassName)}>
        {salud.permisoEl ? (
          <p className="flex items-center gap-2 text-sm leading-[1.45] text-(--a-txt2)">
            <Check aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            <span>Nos diste tu permiso el {salud.permisoEl}.</span>
          </p>
        ) : salud.borradoEl ? (
          <p className="flex items-center gap-2 text-sm leading-[1.45] text-(--a-txt2)">
            <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            <span>Borraste tus datos de salud el {salud.borradoEl}. Si quieres, cuéntanos de nuevo.</span>
          </p>
        ) : null}
        <ConoceteForm formId="tu-salud" initial={salud.health} error={deCampo} consentText={salud.consentText} onSubmit={guardar} />
      </div>
      {/* `.f2-spie`: 8 px entre piezas; el aviso del botón, a 16 (10d). */}
      <div className={cn('flex flex-col gap-2', enVentana ? 'pt-3' : null)}>
        <AButton type="submit" form="tu-salud" block loading={busy} failed={!!delBoton} aria-describedby={delBoton ? 'salud-falla' : undefined}>
          {busy ? 'Guardando…' : 'Guardar'}
        </AButton>
        {delBoton?.offline ? <ASinInternet id="salud-falla" /> : delBoton ? <AButtonError id="salud-falla">{delBoton.message}</AButtonError> : null}
        {salud.permisoEl ? (
          // `.f2-bb`: al centro, 8 px más abajo.
          <div className="flex justify-center pt-2">
            <ATextLink onClick={onBorrar} disabled={busy}>
              Borrar mis datos de salud
            </ATextLink>
          </div>
        ) : null}
      </div>
    </>
  );
}
```

Create `src/components/alumna/cuenta/borrar-salud.tsx`:

```tsx
'use client';

import { Smartphone, User, X } from 'lucide-react';
import { useState } from 'react';
import { withdrawHealthAction } from '@/app/alumna/_acciones/salud';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { SALUD_TEXTOS } from '@/lib/alumna/mis-datos';

type Props = {
  open: boolean;
  /** «No, dejarlos», la ✕ o Esc: regresa a Tu salud. */
  onClose: () => void;
  /** Ya se borró: quien la abrió se vuelve a leer y enseña el aviso. */
  onBorrada: () => void;
};

const RENGLONES = [
  { icon: X, texto: 'Se borran tu lesión y lo de embarazo. No se pueden recuperar.' },
  { icon: Smartphone, texto: 'Tu contacto de emergencia se queda.' },
  { icon: User, texto: 'Tu coach ya no lo verá antes de tu clase.' },
];

/** Tu salud › «Borrar mis datos de salud»: la pregunta antes (`.f2-bo`), con el botón seguro primero. */
export function BorrarSalud({ open, onClose, onBorrada }: Props) {
  const [borrando, setBorrando] = useState(false);
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);

  async function borrar() {
    if (borrando) return;
    setBorrando(true);
    setFalla(null);
    const result = await withdrawHealthAction().catch(() => null);
    setBorrando(false);
    if (result?.ok) return onBorrada();
    setFalla(result ? 'servidor' : 'red');
  }

  return (
    <ASheet
      open={open}
      onClose={
        borrando
          ? undefined
          : () => {
              setFalla(null);
              onClose();
            }
      }
      size="md"
    >
      {/* `.hoja.d2-ca .hoja-c` (mas-2d.css:314): la cabeza al centro. */}
      <ASheetHeader center title="¿Borrar tus datos de salud?" />
      {/* `.tj.d2-qpb.f2-bol`: una tarjeta, 12 px entre renglones, el ícono en tierra arriba. */}
      <div className="mt-4 flex flex-col gap-3 rounded-[24px] bg-(--a-card) p-4 text-left shadow-(--a-card-shadow)">
        {RENGLONES.map(({ icon: Icon, texto }) => (
          <p key={texto} className="flex items-start gap-2.5 text-sm leading-[1.45] text-(--a-txt2)">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-em" strokeWidth={1.8} />
            <span>{texto}</span>
          </p>
        ))}
      </div>
      <ASheetFooter>
        <AButton block onClick={onClose} disabled={borrando}>
          No, dejarlos
        </AButton>
        <AButton variant="outline" block onClick={borrar} loading={borrando} failed={!!falla} aria-describedby={falla ? 'borrar-falla' : undefined}>
          {borrando ? 'Borrando…' : 'Sí, borrar'}
        </AButton>
        {falla === 'red' ? <ASinInternet id="borrar-falla" /> : falla ? <AButtonError id="borrar-falla">{SALUD_TEXTOS.noBorro}</AButtonError> : null}
      </ASheetFooter>
    </ASheet>
  );
}
```

(Decidido al revisar el plan, 2026-12-04: el título va al centro porque la hoja lleva `.d2-ca`, y `.hoja.d2-ca .hoja-c` centra la cabeza (`mas-2d.css:314-316`). En computadora, `.qp-h` la hace de 460 px (`mas-2c.css:36`) y `md` es de 440: mirarlo en el Step 8 y, si se nota, sumar un tamaño a `SIZE`. Mientras borra, `onClose` vale `undefined` y la ✕ se quita, como en las demás hojas que esperan al servidor: mirar en el Step 8 que la cabeza no brinque; si brinca, dejar la ✕ apagada en vez de quitarla.)

- [ ] **Step 6: La ventana en Mis datos.** En `src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx`:

1. Sumar a las importaciones:

```ts
import { BorrarSalud } from '@/components/alumna/cuenta/borrar-salud';
import { TuSaludForm } from '@/components/alumna/cuenta/tu-salud';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
```

y `SALUD_TEXTOS` y `type SaludVista` a la de `@/lib/alumna/mis-datos`, `useEffect` a la de `react` e `import { abrirSalud } from './abrir-salud';`.

Antes, create `src/app/alumna/(app)/cuenta/datos/abrir-salud.ts`:

```ts
/**
 * Se llegó por /cuenta/salud en computadora: `SaludRuta` la prende y pasa a /cuenta/datos con `router.replace`, y
 * Mis datos abre la ventana de Tu salud al montarse. Vive solo en el navegador (el servidor nunca la cambia, así que
 * una carga completa de /cuenta/datos la ve apagada y no hay diferencia al hidratar). No es `window.history`: ver B1
 * de la revisión del 2026-12-04.
 */
export const abrirSalud = { pendiente: false };
```

2. Cambiar la firma y sumar el estado, después de `const avisar = …`:

```tsx
export function MisDatosVista({ datos, salud }: { datos: MisDatos; salud: SaludVista }) {
```

```tsx
  const desktop = useDesktop();
  // Tu salud en computadora: la ventana sobre esta página (abierta de entrada si se llegó por /cuenta/salud).
  const [saludAbierta, setSaludAbierta] = useState(() => abrirSalud.pendiente);
  const [borrar, setBorrar] = useState(false);
  useEffect(() => {
    abrirSalud.pendiente = false;
  }, []);

  /** Cierra la ventana. La dirección ya es /cuenta/datos: no se toca (B1). */
  function cerrarSalud() {
    setSaludAbierta(false);
  }
```

3. La liga de Tu salud abre la ventana en computadora (en celular navega a la página):

```tsx
        <Link
          href="/cuenta/salud"
          className={aTextLink}
          onClick={(e) => {
            if (!desktop) return;
            e.preventDefault();
            setSaludAbierta(true);
          }}
        >
          <span>{datos.permisoEl ? 'Actualizar' : 'Llenarlo'}</span>
        </Link>
```

4. Antes de `<AvisoListo …/>`:

```tsx
      {/* `.hoja.f2-sv`: 540 px, con «Mis datos» arriba del título; el formulario con 14 px arriba y 6 abajo. */}
      <ASheet open={saludAbierta} onClose={cerrarSalud} size="ml">
        {saludAbierta ? (
          <>
            <ASheetHeader step={<p className={ET}>Mis datos</p>} title="Tu salud" lead="Cuéntale a tu coach cómo llegas." />
            <TuSaludForm
              salud={salud}
              enVentana
              cuerpoClassName="pt-3.5 pb-1.5"
              onGuardada={() => {
                cerrarSalud();
                router.refresh();
                avisar(SALUD_TEXTOS.guardada);
              }}
              onBorrar={() => {
                // Una ventana a la vez: primero se cierra la de Tu salud.
                cerrarSalud();
                setBorrar(true);
              }}
            />
          </>
        ) : null}
      </ASheet>
      <BorrarSalud
        open={borrar}
        onClose={() => {
          setBorrar(false);
          setSaludAbierta(true);
        }}
        onBorrada={() => {
          setBorrar(false);
          router.refresh();
          avisar(SALUD_TEXTOS.borrada);
        }}
      />
```

En `src/app/alumna/(app)/cuenta/datos/page.tsx`, leer con `loadTuSalud` (cambiar la importación de `./cargar`):

```tsx
  const { datos, salud } = await loadTuSalud(alumna);
  return (
    <AppColumns>
      <MisDatosVista datos={datos} salud={salud} />
    </AppColumns>
  );
```

(`loadMisDatos` queda: la usa `loadTuSalud`.)

- [ ] **Step 7: La página `/cuenta/salud`.** Create `src/app/alumna/(app)/cuenta/salud/salud-ruta.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { BorrarSalud } from '@/components/alumna/cuenta/borrar-salud';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { EsqueletoDatos, EsqueletoTuSalud } from '@/components/alumna/cuenta/esqueleto-datos';
import { TuSaludForm } from '@/components/alumna/cuenta/tu-salud';
import { useDesktop } from '@/components/alumna/use-desktop';
import { SALUD_TEXTOS, type SaludVista } from '@/lib/alumna/mis-datos';
import { abrirSalud } from '../datos/abrir-salud';

type Props = { salud: SaludVista };

/**
 * /cuenta/salud: en celular, la página de Tu salud. En computadora pasa a /cuenta/datos con `router.replace` (sin
 * recargar), y Mis datos abre ahí la ventana (`abrirSalud`): así guardar, borrar y cualquier cambio después pasan en la
 * vista de `datos` y su aviso de «Listo» no se pierde (B1 de la revisión del 2026-12-04). Mientras no se sabe el ancho,
 * y en computadora hasta que llega Mis datos, el esqueleto de Mis datos. Nunca dos formularios a la vez.
 */
export function SaludRuta({ salud }: Props) {
  const desktop = useDesktop();
  const router = useRouter();
  useEffect(() => {
    if (!desktop) return;
    abrirSalud.pendiente = true;
    router.replace('/cuenta/datos', { scroll: false });
  }, [desktop, router]);
  if (desktop === null) return <EsqueletoTuSalud />;
  if (desktop) return <EsqueletoDatos />;
  return <TuSaludPagina salud={salud} />;
}

function TuSaludPagina({ salud }: { salud: SaludVista }) {
  const router = useRouter();
  const [borrar, setBorrar] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  // El formulario se vuelve a montar cuando llega lo leído de nuevo (`router.refresh()` trae otro objeto `salud`), con
  // lo guardado. Se cuenta con un número y no con los datos: la lesión no va dentro de una `key` (revisión del
  // 2026-12-04, M3). Es el patrón de «guardar el prop de antes» de React, sin efecto.
  const [visto, setVisto] = useState(salud);
  const [vuelta, setVuelta] = useState(0);
  if (salud !== visto) {
    setVisto(salud);
    setVuelta((n) => n + 1);
  }
  const listo = (texto: string) => {
    router.refresh();
    setAviso({ texto, arriba: true, n: Date.now() });
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <CuentaCabeza et="Tu salud" titulo="Tu salud" lead="Cuéntale a tu coach cómo llegas." regresa={{ href: '/cuenta/datos', nombre: 'Mis datos' }} />
      <TuSaludForm
        key={vuelta}
        salud={salud}
        cuerpoClassName="rounded-[24px] bg-(--a-card) px-4 py-[18px] shadow-(--a-card-shadow)"
        onGuardada={() => listo(SALUD_TEXTOS.guardada)}
        onBorrar={() => setBorrar(true)}
      />
      <BorrarSalud
        open={borrar}
        onClose={() => setBorrar(false)}
        onBorrada={() => {
          setBorrar(false);
          listo(SALUD_TEXTOS.borrada);
        }}
      />
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} centrado />
    </div>
  );
}
```

Create `src/app/alumna/(app)/cuenta/salud/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { AppColumns } from '@/components/alumna/shell';
import { requireAlumna } from '@/lib/alumna/session';
import { loadTuSalud } from '../datos/cargar';
import { SaludRuta } from './salud-ruta';

export const metadata: Metadata = { title: 'Tu salud' };

/** Tu salud (pantalla C del 2f): página en celular, ventana sobre Mis datos en computadora. */
export default async function TuSaludPage() {
  const alumna = await requireAlumna();
  const { salud } = await loadTuSalud(alumna);
  return (
    <AppColumns>
      <SaludRuta salud={salud} />
    </AppColumns>
  );
}
```

Create `src/app/alumna/(app)/cuenta/salud/loading.tsx` (las carpetas son hermanas: no hereda el de `datos`):

```tsx
import { EsqueletoTuSalud } from '@/components/alumna/cuenta/esqueleto-datos';
import { AppColumns } from '@/components/alumna/shell';

export default function Loading() {
  return (
    <AppColumns>
      <EsqueletoTuSalud />
    </AppColumns>
  );
}
```

Y al final de `src/components/alumna/cuenta/esqueleto-datos.tsx` (tarea 11), el esqueleto de `/cuenta/salud`, que se decide por el ancho con CSS (el servidor no sabe el ancho):

```tsx
/** `/cuenta/salud` mientras carga: en celular, Tu salud (su cabeza y la tarjeta del formulario); en computadora, Mis datos, a donde pasa. */
export function EsqueletoTuSalud() {
  return (
    <>
      <div className="flex w-full flex-col gap-4 lg:hidden" aria-busy="true">
        <CuentaCabeza et="Tu salud" titulo="Tu salud" lead="Cuéntale a tu coach cómo llegas." regresa={{ href: '/cuenta/datos', nombre: 'Mis datos' }} />
        <span className="sr-only" role="status">
          Cargando lo de tu salud…
        </span>
        <div className={cn(CARD, 'flex flex-col gap-[18px] px-4 py-[18px]')}>
          {[200, 150, 230, 180].map((w) => (
            <span key={w} className="flex flex-col gap-2">
              <Sk w={w} h={16} />
              <Sk w={300} h={44} />
            </span>
          ))}
        </div>
      </div>
      <div className="hidden w-full lg:flex">
        <EsqueletoDatos />
      </div>
    </>
  );
}
```

(`SaludRuta` usa el mismo `EsqueletoTuSalud` en vez de `EsqueletoDatos` mientras `useDesktop()` vale null; en computadora, ya sabido el ancho, `EsqueletoDatos`.)

- [ ] **Step 8: Comprobación visual antes de la revisión.** Las pruebas en verde no bastan.
  1. En `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01\`: `node herramientas\arma.cjs f1` y abrir `_local-2f-pantallas.html`, grupo **C · Tu salud** (`salud2f`), en celular y en computadora, con «Lo que tiene guardado» en «Con datos y permiso», «Nunca la llenó» y «Borró sus datos antes», y «Qué pasa» en «Lo que toques», «Falta marcar la casilla», «Guardando…», «Falló al guardar», «Guardó: aviso arriba», «Borrar: la pregunta», «Borrando…», «Falló al borrar» y «Ya borró: aviso arriba».
  2. Capturas de la app a **390 y 1280 px** con `tests/e2e/capturas-2f.alumna.ts` (de la tarea 11): `/cuenta/salud` en celular y Mis datos con la ventana en computadora, con una alumna con datos y otra que los borró, la casilla sin marcar, la pregunta y los dos avisos. Con el puerto propio (`$env:E2E_PORT = '3102'`).
  3. Medir junto al dibujo con los valores del CSS: `.f2-sft` (18 × 16), `.f2-sf` (18 entre piezas), `.f2-pe` (8 entre ícono de 16 y texto), `.f2-spie` (8), `.f2-bb` (8 arriba, al centro), `.hoja.f2-sv` (540) y `.f2-sv .f2-sf` (14 arriba, 6 abajo), `.f2-bol` (12; ícono en `--l-tierra-o`, arriba), la regla `.casilla+.campo-m` (8 + el gap de `AConsent` = 16) y la pregunta (`.qp-h`, `.d2-ca`, `.d2-qpb`, `.d2-us` de `mas-2d.css`). Lo que no coincida se arregla en el código y se vuelve a capturar.
  4. En el mensaje del commit, lo que se dejó distinto a propósito.

- [ ] **Step 9: Correr y commit.**

Con el puerto propio (así no hace falta esperar a otras sesiones), en PowerShell:

Run: `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora salud datos entrar`, `P test tests/alumna-health.test.ts tests/write-guard.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. (`entrar` porque Conócete usa `ConoceteForm` y `AConsent`.)

```bash
git add src/components/alumna/sheet.tsx src/lib/alumna/mis-datos.ts "src/app/alumna/(app)/cuenta/datos" "src/app/alumna/(app)/cuenta/salud" src/components/alumna/cuenta/tu-salud.tsx src/components/alumna/cuenta/borrar-salud.tsx src/components/alumna/cuenta/esqueleto-datos.tsx tests/e2e/salud.alumna.ts tests/e2e/capturas-2f.alumna.ts
git commit -m "Alumnas: Tu salud con la fecha del permiso y la del borrado, y borrar mis datos de salud; en computadora, ventana sobre Mis datos, como lo dibujó Fable"
```

**Deuda que sigue (va a «Pendientes»):** la versión del permiso se lee al guardar y el texto al pintar; si el panel cambia el texto entre los dos, queda guardada una versión que ella no vio. Se resuelve mandando `permisoSalud.version` con el formulario y comprobándola en `saveHealth` (cambio de servidor con su prueba; no entra aquí para no tocar la acción ni Conócete).

---

### Task 13: Escríbenos

**Modelo:** Opus en high (pantalla con dibujo cerrado), con la comprobación visual a 390 y 1280 px (y 1024 y 1440).

**El dibujo está cerrado desde el 2026-12-02** (primera pasada de pantallas compartidas, tres vueltas). Carpeta `..\..\research\diseno-ui-ux\alumna-compartidas-2026-12-01`:

- Lo que eligió el usuario: `ELECCIONES-1.md` (notas 13 y 14: el número se veía feo en celular; en computadora, el WhatsApp como botón, el teléfono que se pueda tocar y «Dónde» que abra Maps), `ELECCIONES-2.md` (10 y 11, con su tabla: en celular el teléfono es un botón de contorno «Llamar al 998 …» bajo «¿Prefieres llamar?»; en computadora la columna del estudio lleva la foto y tres renglones que se tocan, «Abrir el chat», «Llamar» y «Abrir en Maps», con el número siempre escrito), `ELECCIONES-3.md` (los íconos en tierra: los de los temas en los dos anchos y los tres del estudio en computadora) y `ELECCIONES-2F.md` («Ya cerrado, no se redibujó»). En `CORRECCIONES-CODIGO.md`, secciones C y D. El botón de WhatsApp es el principal, en carbón (`ELECCIONES-1.md`, tabla).
- Para verlo: `node herramientas\arma.cjs b3` arma `_local-r3-compartidas.html`; pantallas `escribe-cel` (tipo `esc3`) y `escribe-pc` (`esc3pc`, que es `pgEsc` con `ladoEsc: 'acciones'`), con `icoC` en tierra. **Ojo:** `arma.cjs b3` también reescribe `r3-compartidas.html`; regresarlo con `git checkout` en `luma-docs`.
- El código del dibujo: `fuente\mas-comp.js` (`temasEsc`, `temasH`, `cuGrupos`), `fuente\mas-comp2.js` (`pgEsc`, `telBloque('boton')`), `fuente\mas-comp3.js` (`esc3`, `esc3pc`) y `fuente\mas-comp4.js` (la tarjeta «Escríbenos» del mosaico de Tu cuenta). Los valores salen de `mas-comp.css` (`.es-t`, `.es-ya`, `.es-r`, `.es-wa`, `.esc-p`, `.cf-i`, `.cf-x`), `mas-comp2.css` (`.es-tel.tb`, `.es-f`, `.es-al`, `.es-a`, `.es-ax`, `.es-aq`), `mas-comp3.css` (`.ico-tierra`) y `..\alumna-linea-web-2026-11-28\linea.css`.

**Qué se decidió al ponerla en esta tanda (el usuario, 2026-12-06):**

1. Todo lo del estudio (WhatsApp, teléfono, dirección y enlace del mapa) se lee de «Datos del estudio». `StudioContact` suma `donde` (la calle y la ciudad, y el enlace del mapa; sin enlace, una búsqueda de Google Maps con la dirección guardada; sin calle, «Dónde» no sale). Sin teléfono no sale «¿Prefieres llamar?» ni «Llamar»; sin WhatsApp, ni el botón ni «Abrir el chat».
2. El número se escribe sin lada («998 123 4567», con `displayPhone`, como Mis datos); las ligas `tel:` y de WhatsApp conservan el +52.
3. «Anotarlo tú misma» dice «En Mis datos; solo lo ven tu coach y la gerencia», como el dibujo; su liga sigue siendo `/cuenta/salud`.
4. «Tu paquete» va con el saldo del 2c, en la forma del dibujo: «Vence el 30 de diciembre y te quedan 7». Sin paquete, no sale. «Tus recibos» es del 3. Los títulos de los temas se quedan como `TOPICS`.
5. «Abrir el chat» de la columna derecha lleva el mensaje de «Otra cosa».
6. La foto de la columna es la fija de la vitrina, `/reservas/estudio-arcos.webp`, con el alt del dibujo. **Deuda:** cuando la app lea la galería, cambia.
7. El horario de atención no sale en el dibujo final: `loadEscribenos` lo sigue entregando, pero la pantalla no lo pinta. La duda «en qué horario contestan» sigue en «Pendientes».
8. Entrada desde Tu cuenta: un renglón del menú (grupo «Ayuda», entre «Pon LÜMA en tu inicio» y «Términos»), también en el mosaico de computadora. El detalle, de `cuGrupos`: «Te contestamos por WhatsApp».

**Files:**
- Create: `src/app/alumna/(app)/cuenta/escribenos/page.tsx` y su pieza de cliente
- Modify: `src/lib/alumna/menu.ts` (renglón «Escríbenos»), `src/lib/alumna/contacto.ts` (`donde`), `src/lib/alumna/escribenos.ts` (texto de salud, «Tu paquete», el contacto sin lada) y sus pruebas
- Test: `tests/e2e/escribenos.alumna.ts`

- [x] **Step 1: El dibujo, a la vista.** Ya está cerrado (arriba). Armarlo con `arma.cjs b3`, capturar `escribe-cel` y `escribe-pc` a 390 y 1280 px con un tema cerrado y uno abierto, y sacar sus valores del CSS. Antes de la página, el servidor (decisiones 1 a 4), con sus pruebas primero.

- [x] **Step 2: Las pruebas de navegador, que fallan.** Crear `tests/e2e/escribenos.alumna.ts` (lo de abajo es el punto de partida; la prueba final sigue la pantalla real, en los dos anchos, y suma «sin cuenta», la columna del estudio y la entrada desde Tu cuenta):

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, revisarAccesibilidad, visit } from './alumna-helpers';

test.use({ storageState: ALUMNA });

test('cada tema abre lo que quizá ya lo resuelve y el WhatsApp con el mensaje escrito', async ({ page }) => {
  await visit(page, '/cuenta/escribenos');
  await expect(page.getByRole('heading', { level: 1, name: 'Escríbenos' })).toBeVisible();
  await revisarAccesibilidad(page);

  await page.getByRole('button', { name: /Cambiar o cancelar una clase/ }).click();
  await expect(page.getByText('Quizá ya está aquí')).toBeVisible();
  await expect(page.getByRole('link', { name: /Cambiar o cancelar/ })).toHaveAttribute('href', '/mis-clases');
  const wa = page.getByRole('link', { name: /WhatsApp/ });
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=Hola%2C%20soy%20Sof%C3%ADa/);

  await page.getByRole('button', { name: /Una lesión o embarazo/ }).click();
  await expect(page.getByRole('link', { name: /Anotarlo tú misma/ })).toHaveAttribute('href', '/cuenta/salud');
  await expect(page.getByRole('link', { name: /Llamar|\+52/ })).toHaveAttribute('href', /^tel:\+52/);
  await revisarAccesibilidad(page);
});
```

(La preparación de las pruebas de navegador del 2b ya carga «Datos del estudio»; si no, agregar `contacto` y `horario` de `SEED_SETTINGS` en `scripts/e2e-prepare.ts`.)

Correr con el puerto propio (`E2E_PORT=3102`, ver «Pruebas de navegador» arriba):

Run: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora escribenos`
Expected: FAIL (`/cuenta/escribenos` da 404).

- [x] **Step 3: La página.** (Hecho de otra forma: `getAlumna()` y, sin cuenta, `redirect('/entrar?volver=%2Fcuenta%2Fescribenos')`, como `/cuenta/avisos`; `loadEscribenos(db, alumna, new Date())` ya lee el saldo y arma «Tu paquete» con `saldoLinea`; íconos `Layers`, `ArrowLeftRight`, `Cross` e `Info`, los de la app para los del dibujo; el horario no se pinta. Ver «Avance».) Lo escrito antes: `src/app/alumna/(app)/cuenta/escribenos/page.tsx`: `requireAlumna()` y `loadEscribenos(db, alumna, new Date(), extra)`. **Si el 2c ya está unido**, `extra.paquete` sale de su saldo: `const t = saldoTexto(await loadSaldo(db, alumna.id, new Date()));` y `extra = { paquete: \`${t.big} ${t.title} · ${t.sub}\` }` (o la forma que pida el dibujo); si no, sin `extra`. Cada tema abre en su lugar (`aria-expanded`), con sus ligas y el botón de WhatsApp (`<a href={topic.whatsappUrl} target="_blank" rel="noreferrer">`; si es `null`, no sale). El teléfono (`telefono.url`) y el horario (`horario`) al lado. Íconos por `id` (lucide: `CreditCard`, `Repeat`, `HeartPulse`, `MessageCircle`), salvo que el dibujo diga otros.

- [x] **Step 4: El renglón o la tarjeta.** Hecho con el detalle y el ícono del dibujo (`cuGrupos`): `detail: 'Te contestamos por WhatsApp'`, `icon: Whats` (`src/components/alumna/whats.tsx`, el trazo de `IC.whats` con `createLucideIcon`, como `Copo`). Lo escrito antes: en `MENU`: `{ id: 'escribenos', group: 'ayuda', href: '/cuenta/escribenos', title: 'Escríbenos', detail: 'Dudas de una reserva, un pago o tu paquete', icon: MessageCircle, order: 20 }` (importar `MessageCircle`; `order: 20` porque el 10 es de «Pon LÜMA en tu inicio», tarea 15, y el 30 de Términos, tarea 14: el orden del dibujo, `cuGrupos` de mas-comp.js). Al sumarlo, la prueba «trae «Pon LÜMA en tu inicio», solo en celular» de `tests/alumna-menu.test.ts` (tarea 15) pasa a esperar `['instalar', 'escribenos', 'politicas']`; **sin `desktop: false`**: desde la cuarta vuelta (2026-12-02) el menú de computadora lleva solo las cuatro secciones y `desktopMenu()` arma las tarjetas del mosaico de Tu cuenta (tarea 15b), donde el dibujo pone Escríbenos.

- [x] **Step 5: Correr, mirar y commit.** (Se miró a 390, 1280, 1024 y 1440, junto a `escribe-cel` y `escribe-pc`; capturas en `tests/e2e/capturas-2f.alumna.ts`.)

Run: `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora escribenos cuenta`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar a 390 y 1440 px contra el dibujo.

```bash
git add "src/app/alumna/(app)/cuenta" src/lib/alumna/menu.ts tests/e2e/escribenos.alumna.ts
git commit -m "Alumnas: Escríbenos, como lo dibujó Fable"
```

---

### Task 14: Términos y privacidad (pantalla D)

**Modelo:** Opus en high (pantalla con dibujo cerrado). **Revisión:** Opus en high, en un agente aparte, contra esta tarea, la spec (sección 5, «Términos y privacidad») y `fuente\mas-2f.css` («Términos y privacidad») a la vista.

**Lo que pide el dibujo** (`PINTA.pol2f` en `fuente\mas-2f.js`; spec, sección 5, 2026-12-04):

- **Dos pestañas cortas, «Términos» y «Privacidad», que son ligas** (`/cuenta/politicas` y `?ver=privacidad`), la abierta con `aria-current="page"`. No son `role="tab"`: eso pediría un panel y `aria-selected`.
- **El título:** «Términos y condiciones» o «Aviso de privacidad». Debajo, «Última actualización: <fecha>», y la intro.
- **Las palabras antes de los dos puntos van en negritas.** Las pone la página, no el texto guardado: al inicio de un párrafo o de un punto, de 2 a 42 letras, sin punto antes (la misma regla que `neg()` del dibujo).
- **En celular, secciones que se abren**, todas cerradas al llegar. Sin índice ni «Volver arriba».
- **En computadora, todo corrido** en una columna de 620 px, con el índice «En esta página» fijo a la derecha, que marca la sección que se está leyendo.
- **Con cuenta** va dentro del armazón:
  - en celular, con «Regresar a Tu cuenta» y la marca;
  - en computadora, con «Cuenta · Términos y privacidad» arriba y el índice en la columna derecha.
- **Sin cuenta** (desde Entrar), sin armazón: la marca y «Entrar». En computadora, la columna y el índice van juntos al centro (620 + 260 px, separados por 72).
- **El contacto** («LÜMA Pilates», el correo, el WhatsApp y la ciudad) sale de «Datos del estudio» (`loadPoliticas` ya lo trae). Sin un dato, ese renglón no sale.
- **Conócete ya no lleva liga** al Aviso de privacidad (corrección 2). Las ligas de Entrar llevan a esta página.

**Los valores, del CSS del dibujo** (`mas-2f.css` y `linea.css`, medidos con `referencia-2c\estilos-calculados.json`). Lo marcado *medir* se confirma en el Step 9.

| Qué | CSS del dibujo | Aquí |
|---|---|---|
| Pestañas | `.f2-tabs`: `gap:24px`, línea de abajo `1px rgba(44,44,44,.14)`; cada una 17 px, 500, `rgba(.75)`, `min-height:44px`, borde de abajo 2 px transparente; la abierta en carbón, 600, borde `--l-tierra-o` | `gap-6 border-b border-[rgb(44_44_44/0.14)]`; `-mb-px min-h-11 border-b-2 text-[17px]`; abierta `border-em font-semibold text-ink` |
| Título | celular `.t2`, computadora `.t1` | celular `text-[24px]` (como «Más clases»), computadora `text-[40px] tracking-[-0.025em]` (como Paquetes). *Medir* |
| Fecha | `.ch.p`: 14 px, `line-height:1.45`, `rgba(.75)`; a 8 px del título (`gap:8px`) | `text-sm leading-[1.45] text-(--a-txt2)`; `gap-2` |
| Intro | `.p.f2-in`: `rgba(.75)` | `text-(--a-txt2)` |
| Celular: entre partes | `.f2-pag{gap:16px}` | `gap-4` |
| Celular: secciones | `.f2-acs{gap:10px}`; `.ac`: tarjeta blanca, radio 16; `.ac-b`: `padding:20px 24px`, 500, `gap:16px`; `.circ` de 40 px carbón con la flecha, que gira 180° | `ADesplegable` (Step 4): `gap-2.5`, `rounded-[16px] bg-(--a-card)`, `px-6 py-5 font-medium gap-4`, `size-10 bg-ink` |
| Celular: texto de una sección | `.f2-acs .f2-tx`: `gap:10px`, 16 px, `line-height:1.6`, `padding:2px 2px 6px` | `gap-2.5 text-base leading-[1.6]` dentro de `px-6 pb-5` (decidido, ver abajo) |
| Computadora: columna | `.f2-lee{max-width:620px; gap:24px}` | `lg:max-w-[620px] lg:gap-6` |
| Computadora: secciones | `.ln.pc.f2-pol .f2-tx{gap:36px}`; `section{gap:10px}`; título `.t3` (20 px en computadora, `line-height:1.2`) | `gap-9`; `gap-2.5`; `text-[20px] leading-[1.2]`. *Medir* |
| Texto | `.f2-tx`: 17 px, `line-height:1.6`, carbón; `ul{gap:8px}`; `li{padding-left:18px}` con punto de 6 px en `--l-tierra` a `left:2px; top:.62em`; título de lista `.f2-lt{font-weight:600}` | `text-[17px] leading-[1.6] text-ink`; `gap-2`; `pl-[18px] before:size-1.5 before:bg-luma-tierra before:left-0.5 before:top-[.62em]`; `font-semibold` |
| Negritas | `<b class="fu">`: 500, carbón | `font-medium` |
| Contacto | `.f2-cn`: sin cursiva, `gap:2px`; «LÜMA Pilates» en 500 | `not-italic gap-0.5`; `font-medium` |
| Índice | `.f2-esp`: `gap:8px`; «En esta página» en `.et`; cada liga 15 px, `rgba(.75)`, borde izquierdo `2px rgba(44,44,44,.12)`, `padding:7px 0 7px 14px`; la marcada en carbón, 600, borde `--l-tierra-o`; `transition:.3s` | `gap-2`; `ET`; `border-l-2 py-[7px] pl-3.5 text-[15px]`; marcada `border-em font-semibold text-ink`; `duration-300` |
| Índice fijo | `.pc-rail{position:sticky; top:32px}` | la `nav` con `lg:sticky lg:top-8` |
| Sin cuenta, computadora | `.f2-pols-g`: `grid-template-columns:minmax(0,620px) 260px; gap:72px; justify-content:center; padding-top:32px` | `lg:grid-cols-[minmax(0,620px)_260px] lg:gap-[72px] lg:justify-center lg:pt-8` |
| Con cuenta, computadora | `.f2-miga{margin-bottom:-8px}` en un `.pag` de `gap:24px` | `lg:-mb-2` (las piezas de `AppColumns` van a `gap-6`) |
| «Entrar» sin cuenta | `btn('sec xs')`: de contorno, `padding:11px 16px` | `aButton({ variant: 'outline', size: 'sm' })` con `px-4` |

**El texto de una sección en celular (decidido por el usuario el 2026-12-04).** El dibujo sí lo pega: `.ac-c > div` no tiene relleno (`linea.css:126`) y `.f2-acs .f2-tx` solo `padding:2px 2px 6px` (`mas-2f.css:94`), así que el texto queda a 2 px del borde de la tarjeta, mientras el botón de la sección tiene 24. Va con el mismo margen que «¿No te aparece…?»: **`px-6 pb-5`** (24 a los lados). Queda anotado en «Pendientes que deja este paquete», «Para Fable».

**Files:**
- Modify: `src/lib/alumna/politicas.ts` (`anclaDe`, `etiquetaDe`)
- Create: `src/components/alumna/desplegable.tsx` (`ADesplegable`, que usan también la tarea 15c y la 15)
- Create: `src/components/alumna/politicas/cuerpo.tsx` (`PoliticasCuerpo`)
- Create: `src/components/alumna/politicas/indice.tsx` (`IndicePoliticas`)
- Create: `src/app/alumna/(app)/cuenta/politicas/page.tsx`
- Modify: `src/lib/alumna/legal.ts` (`TERMS_URL` y `PRIVACY_URL` a la página propia)
- Modify: `src/app/alumna/entrar/legal-line.tsx` (solo el comentario)
- Modify: `src/components/alumna/conocete-form.tsx` (sale la liga)
- Modify: `src/lib/alumna/menu.ts` (el renglón)
- Test: `tests/alumna-politicas.test.ts`, `tests/alumna-menu.test.ts`, `tests/e2e/politicas.alumna.ts` (nuevo), `tests/e2e/entrar.alumna.ts`

- [ ] **Step 1: Las pruebas que fallan (lógica).** Al final de `tests/alumna-politicas.test.ts`, y `anclaDe` y `etiquetaDe` en la importación de `@/lib/alumna/politicas`:

```ts
import { anclaDe, etiquetaDe, loadPoliticas, politicasTab } from '@/lib/alumna/politicas';
```

```ts
describe('el id de cada sección (el índice de computadora)', () => {
  it('sin acentos ni mayúsculas, con guiones', () => {
    expect(anclaDe('Política de Cancelación')).toBe('politica-de-cancelacion');
    expect(anclaDe('Qué Traer a Clase')).toBe('que-traer-a-clase');
    expect(anclaDe('Información que Recopilamos')).toBe('informacion-que-recopilamos');
    expect(anclaDe('  Salud y Seguridad ')).toBe('salud-y-seguridad');
  });

  it('dentro de cada texto no se repite ninguno', () => {
    for (const doc of [DEFAULT_LEGAL_TEXTS.terminos, DEFAULT_LEGAL_TEXTS.privacidad]) {
      const ids = doc.secciones.map((s) => anclaDe(s.titulo));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('las palabras antes de los dos puntos (en negritas)', () => {
  it('al inicio de un párrafo o de un punto', () => {
    expect(etiquetaDe('Cancelaciones sin cargo: hasta 6 horas antes del inicio de la clase.')).toEqual({ etiqueta: 'Cancelaciones sin cargo:', resto: 'hasta 6 horas antes del inicio de la clase.' });
    expect(etiquetaDe('No presentarse (no-show): se pierde la clase del paquete')).toEqual({ etiqueta: 'No presentarse (no-show):', resto: 'se pierde la clase del paquete' });
  });

  it('no si hay un punto antes, si es muy largo o si los dos puntos van al final', () => {
    expect(etiquetaDe('LÜMA es un espacio seguro para todas. Esperamos que:')).toBeNull();
    expect(etiquetaDe('Podemos recopilar los siguientes tipos de información:')).toBeNull();
    expect(etiquetaDe('Nos reservamos el derecho de modificar estos términos: en cualquier momento')).toBeNull();
    expect(etiquetaDe('Las reservaciones se realizan a través de nuestra plataforma en línea o por WhatsApp')).toBeNull();
  });

  // Cinco en Términos: «Sin contratos ni renovaciones automáticas:» (Paquetes) también cumple la regla, y el dibujo (`neg()`) también la pone en negritas.
  it('en los textos de arranque: cinco en Términos y cuatro en Privacidad', () => {
    const etiquetas = (doc: typeof DEFAULT_LEGAL_TEXTS.terminos) =>
      doc.secciones
        .flatMap((s) => s.bloques)
        .flatMap((b) => (b.tipo === 'parrafo' ? [b.texto] : b.tipo === 'lista' ? b.items : []))
        .map((t) => etiquetaDe(t)?.etiqueta)
        .filter(Boolean);
    expect(etiquetas(DEFAULT_LEGAL_TEXTS.terminos)).toEqual(['Cancelaciones sin cargo:', 'Cancelaciones con menos de 6 horas:', 'No presentarse (no-show):', 'Llegadas tarde de más de 10 minutos:', 'Sin contratos ni renovaciones automáticas:']);
    expect(etiquetas(DEFAULT_LEGAL_TEXTS.privacidad)).toEqual(['Datos de contacto:', 'Información de reservas:', 'Datos de salud:', 'Datos técnicos:']);
  });
});
```

En `tests/alumna-menu.test.ts`, sumar `MENU` a la importación de `@/lib/alumna/menu` (si no está) y, dentro de `describe('el menú de la cuenta', …)`:

```ts
  it('trae Términos y privacidad, también en computadora (tarea 14)', () => {
    expect(MENU.find((i) => i.id === 'politicas')).toMatchObject({ group: 'ayuda', href: '/cuenta/politicas', title: 'Términos y privacidad', detail: 'Los mismos de la web', order: 30 });
    expect(desktopMenu().map((i) => i.id)).toContain('politicas');
  });
```

Run: `P test tests/alumna-politicas.test.ts tests/alumna-menu.test.ts`
Expected: FAIL. `anclaDe` y `etiquetaDe` no existen, y `MENU` no trae `politicas`.

- [ ] **Step 2: Lo que lee la página.** Al final de `src/lib/alumna/politicas.ts`:

```ts
/** El id de una sección, para el índice de computadora: «Política de Cancelación» → «politica-de-cancelacion». */
export function anclaDe(titulo: string): string {
  return titulo
    .normalize('NFD')
    // Sin acentos: `\p{M}` (las marcas que deja NFD), como `src/lib/phone.ts`; sin escribir los signos combinados a mano.
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Las palabras antes de los dos puntos, que la página pone en negritas (spec, sección 5, 2026-12-04): al inicio de un
 * párrafo o de un punto, de 2 a 42 letras y sin punto antes. Es la regla de `neg()` del dibujo (mas-2f.js). Lo guardado
 * no lleva negritas: así el panel edita texto llano.
 */
const ETIQUETA = /^([^:.]{2,42}):\s(.+)$/;

export function etiquetaDe(texto: string): { etiqueta: string; resto: string } | null {
  const m = ETIQUETA.exec(texto);
  return m ? { etiqueta: `${m[1]}:`, resto: m[2] } : null;
}
```

`MENU` en `src/lib/alumna/menu.ts`: **agregar** este renglón a la lista (la tarea 11 ya puso el de Mis datos; no se quita nada) y `FileText` a la importación de `lucide-react`:

```ts
  // Tarea 14 (2f). Texto e ícono del dibujo (`cuGrupos` de mas-comp.js: «doc», «Los mismos de la web»). Sale también en el mosaico de computadora.
  { id: 'politicas', group: 'ayuda', href: '/cuenta/politicas', title: 'Términos y privacidad', detail: 'Los mismos de la web', icon: FileText, order: 30 },
```

(El orden 30 deja el 10 a «Pon LÜMA en tu inicio» (tarea 15) y el 20 a Escríbenos (tarea 13), como en el dibujo.)

Run: `P test tests/alumna-politicas.test.ts tests/alumna-menu.test.ts`
Expected: PASS.

- [ ] **Step 3: Las pruebas de navegador, que fallan.** Crear `tests/e2e/politicas.alumna.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/** En celular abre la sección (cerrada al llegar); en computadora ya se ve, no hay nada que abrir. */
async function abrirSeccion(page: Page, titulo: string) {
  if (esComputadora(page)) return;
  const boton = page.getByRole('heading', { level: 2 }).getByRole('button', { name: titulo, exact: true });
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
}

/** Lo que se ve: en el DOM van las dos formas (secciones que se abren y texto corrido), una oculta por ancho. */
const visible = (page: Page, texto: string | RegExp) => page.getByText(texto).filter({ visible: true });

test.describe('sin cuenta', () => {
  test('Términos: sus pestañas, la fecha, las negritas y el contacto del estudio, sin armazón', async ({ page }) => {
    await visit(page, '/cuenta/politicas');
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    const pestanas = page.getByRole('navigation', { name: 'Términos y privacidad' });
    await expect(pestanas.getByRole('link', { name: 'Términos' })).toHaveAttribute('aria-current', 'page');
    await expect(pestanas.getByRole('link', { name: 'Privacidad' })).not.toHaveAttribute('aria-current');
    await expect(page.getByText('Última actualización: 31 de octubre de 2026')).toBeVisible();
    // Sin cuenta: la marca y «Entrar»; ni barra ni menú.
    await expect(page.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Menú' })).toHaveCount(0);
    await revisarAccesibilidad(page);

    await abrirSeccion(page, 'Política de Cancelación');
    await expect(page.locator('b').filter({ hasText: /^Cancelaciones sin cargo:$/ }).filter({ visible: true })).toBeVisible();
    await abrirSeccion(page, 'Contacto');
    await expect(visible(page, 'LÜMA Pilates')).toBeVisible();
    await expect(visible(page, 'lumapilates.cun@gmail.com')).toBeVisible();
    await expect(visible(page, /^WhatsApp \+52 998/)).toBeVisible();
  });

  test('Privacidad: la pestaña va en la dirección', async ({ page }) => {
    await visit(page, '/cuenta/politicas');
    await page.getByRole('navigation', { name: 'Términos y privacidad' }).getByRole('link', { name: 'Privacidad' }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas\?ver=privacidad$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Términos y privacidad' }).getByRole('link', { name: 'Privacidad' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Última actualización: 14 de febrero de 2026')).toBeVisible();
    await abrirSeccion(page, 'Información que Recopilamos');
    await expect(page.locator('b').filter({ hasText: /^Datos de salud:$/ }).filter({ visible: true })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('en celular: una sección por renglón, todas cerradas al llegar, sin índice', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora va todo corrido');
    await visit(page, '/cuenta/politicas');
    const botones = page.getByRole('heading', { level: 2 }).getByRole('button');
    await expect(botones).toHaveCount(9);
    for (const b of await botones.all()) await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('navigation', { name: 'En esta página' })).toBeHidden();
    // Se abre y se cierra.
    await abrirSeccion(page, 'Paquetes');
    await expect(visible(page, /^Las clases no utilizadas no son reembolsables/)).toBeVisible();
    await botones.filter({ hasText: 'Paquetes' }).click();
    await expect(visible(page, /^Las clases no utilizadas no son reembolsables/)).toHaveCount(0);
  });

  test('en computadora: todo corrido, columna de 620 y el índice fijo que marca lo que se lee', async ({ page }) => {
    test.skip(!esComputadora(page), 'En celular no hay índice');
    await visit(page, '/cuenta/politicas');
    const indice = page.getByRole('navigation', { name: 'En esta página' });
    await expect(indice.getByRole('link')).toHaveCount(9);
    await expect(indice.getByRole('link', { name: 'Reservaciones' })).toHaveAttribute('aria-current', 'true');
    // Medidas del dibujo (mas-2f.css, .f2-pols-g): 620 de texto, 72 de aire y 260 de índice.
    const col = (await page.locator('[data-politicas]').boundingBox())!;
    const ind = (await indice.boundingBox())!;
    expect(Math.round(col.width)).toBe(620);
    expect(Math.round(ind.width)).toBe(260);
    expect(Math.round(ind.x - (col.x + col.width))).toBe(72);

    // Tocar «Contacto» baja hasta él y lo marca; el índice se queda arriba, a 32 px.
    await indice.getByRole('link', { name: 'Contacto' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Contacto' })).toBeInViewport();
    await expect(indice.getByRole('link', { name: 'Contacto' })).toHaveAttribute('aria-current', 'true');
    expect(Math.round((await indice.boundingBox())!.y)).toBe(32);

    // Al moverse ella misma (la rueda), marca la sección cuyo título ya pasó.
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, -50);
    await page.evaluate(() => document.getElementById('salud-y-seguridad')!.scrollIntoView({ block: 'start' }));
    await expect(indice.getByRole('link', { name: 'Salud y Seguridad' })).toHaveAttribute('aria-current', 'true');
    await expect(indice.getByRole('link', { name: 'Contacto' })).not.toHaveAttribute('aria-current');
    await revisarAccesibilidad(page);
  });
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('desde Tu cuenta, dentro del armazón, y de regreso', async ({ page }) => {
    await visit(page, '/cuenta');
    // Renglón en celular, tarjeta del mosaico en computadora: las dos están en el DOM.
    await page.getByRole('link', { name: /Términos y privacidad/ }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Entrar' })).toHaveCount(0);
    await revisarAccesibilidad(page);
    if (esComputadora(page)) {
      await expect(page.getByRole('navigation', { name: 'En esta página' })).toBeVisible();
      await page.getByRole('main').getByRole('link', { name: 'Cuenta', exact: true }).click();
    } else {
      await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
      await page.getByRole('link', { name: 'Regresar a Tu cuenta' }).click();
    }
    await expect(page).toHaveURL(/\/cuenta$/);
  });
});

// Para la comprobación visual (Step 9). Solo con CAPTURAS=1; quedan en fidelidad/alumna/ (no va a git).
test.describe('capturas', () => {
  test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');

  async function foto(page: Page, nombre: string) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/2f-${nombre}.png`, fullPage: true });
  }

  test('sin cuenta', async ({ page }) => {
    if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/cuenta/politicas');
    await foto(page, 'terminos-sin-cuenta');
    await abrirSeccion(page, 'Política de Cancelación');
    await foto(page, 'terminos-abierta');
    await visit(page, '/cuenta/politicas?ver=privacidad');
    await foto(page, 'privacidad-sin-cuenta');
  });

  test.describe('con cuenta', () => {
    test.use({ storageState: ALUMNA });
    test('con cuenta', async ({ page }) => {
      if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
      await visit(page, '/cuenta/politicas');
      await foto(page, 'terminos-con-cuenta');
    });
  });
});
```

En `tests/e2e/entrar.alumna.ts`, en «sin cuenta se ve el horario, y Entrar va encima», después de `await expect(hoja.getByText(/Al continuar aceptas los/)).toBeVisible();`:

```ts
    // Las ligas abren Términos y privacidad de la app, sin cuenta y en otra pestaña (así no pierde Entrar).
    const [pol] = await Promise.all([page.context().waitForEvent('page'), hoja.getByRole('link', { name: 'Términos' }).click()]);
    await pol.waitForLoadState();
    await expect(pol).toHaveURL(/\/cuenta\/politicas$/);
    await expect(pol.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    await pol.close();
    await expect(hoja.getByRole('link', { name: 'Aviso de privacidad' })).toHaveAttribute('href', '/cuenta/politicas?ver=privacidad');
```

Y en «cuenta nueva: código, Tus datos y Conócete, de punta a punta», después de `await expect(hoja.getByText('Paso 2 de 2 · Conócete')).toBeVisible();`:

```ts
    // Conócete ya no lleva liga al Aviso de privacidad (corrección 2): con la sesión a medias, la página la mandaría a Entrar.
    await expect(hoja.getByRole('link', { name: /privacidad/i })).toHaveCount(0);
```

Correr con un puerto propio. Así no hace falta esperar a que otra sesión suelte el 3100 (README, «Varias sesiones a la vez»). En el ejemplo va 3102; usar uno que no tenga otra sesión.

Run (PowerShell): `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora politicas entrar`
Expected: FAIL. `/cuenta/politicas` da 404, y en Entrar la liga lleva a la web.

- [ ] **Step 4: Lo que se abre al tocarlo.** Create `src/components/alumna/desplegable.tsx`. Es la misma pieza que hoy está escrita a mano en `pon-luma.tsx` («¿No te aparece…?», tarea 15c), con las mismas clases, para que la hoja del 2c no cambie:

```tsx
'use client';

import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Lo que se abre al tocarlo (`.ac` de linea.css): tarjeta blanca de radio 16. El renglón va con la pregunta a 20 y
 * 24 px, y con el círculo carbón de 40 px y su flecha, que gira al abrir. Cerrado, lo de dentro no está para nadie
 * (`hidden`). Lo usan:
 * - Términos y privacidad en celular (una sección cada uno, con `nivel={2}`);
 * - «Pon LÜMA en tu inicio» («¿No te aparece…?» y «¿No pasa nada al tocarlo?»).
 * `nivel` pone el renglón dentro de un título, para que el lector de pantalla lo encuentre entre los títulos.
 */
export function ADesplegable({
  id,
  pregunta,
  nivel,
  className,
  children,
}: {
  /** El id de lo de dentro (`aria-controls`). */
  id: string;
  pregunta: ReactNode;
  nivel?: 2 | 3;
  /** Lo de dentro: se suma a `px-6 pb-5`. */
  className?: string;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const boton = (
    <button
      type="button"
      aria-expanded={abierto}
      aria-controls={id}
      onClick={() => setAbierto((v) => !v)}
      className="flex w-full items-center justify-between gap-4 rounded-[16px] px-6 py-5 text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      <span>{pregunta}</span>
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background">
        <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} />
      </span>
    </button>
  );
  const Titulo = nivel === 2 ? 'h2' : nivel === 3 ? 'h3' : null;
  return (
    <div className="rounded-[16px] bg-(--a-card)">
      {/* Los h2 de la app van en Young Serif (globals.css): aquí el título es el renglón, en la letra del texto. */}
      {Titulo ? <Titulo className="font-sans text-[17px] leading-normal font-medium tracking-normal">{boton}</Titulo> : boton}
      <div id={id} hidden={!abierto} className={cn('px-6 pb-5', className)}>
        {children}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: El cuerpo de la página.** Create `src/components/alumna/politicas/cuerpo.tsx`:

```tsx
import Link from 'next/link';
import { ADesplegable } from '@/components/alumna/desplegable';
import type { StudioContact } from '@/lib/alumna/contacto';
import { anclaDe, etiquetaDe, type PoliticaDoc, type PoliticasTab } from '@/lib/alumna/politicas';
import type { LegalBlock } from '@/lib/legal/texts';
import { cn } from '@/lib/utils';

const PESTANAS: { id: PoliticasTab; label: string; href: string }[] = [
  { id: 'terminos', label: 'Términos', href: '/cuenta/politicas' },
  { id: 'privacidad', label: 'Privacidad', href: '/cuenta/politicas?ver=privacidad' },
];

const TITULO: Record<PoliticasTab, string> = { terminos: 'Términos y condiciones', privacidad: 'Aviso de privacidad' };

/** Un texto con las palabras antes de los dos puntos en negritas (`etiquetaDe`). */
function ConEtiqueta({ texto }: { texto: string }) {
  const e = etiquetaDe(texto);
  if (!e) return texto;
  return (
    <>
      <b className="font-medium">{e.etiqueta}</b> {e.resto}
    </>
  );
}

/** Un bloque de una sección: párrafo, lista (con su título) o el contacto del estudio. */
function Bloque({ bloque, contacto }: { bloque: LegalBlock; contacto: StudioContact }) {
  if (bloque.tipo === 'parrafo') {
    return (
      <p>
        <ConEtiqueta texto={bloque.texto} />
      </p>
    );
  }
  if (bloque.tipo === 'lista') {
    return (
      <>
        {bloque.titulo ? <p className="font-semibold">{bloque.titulo}</p> : null}
        <ul className="flex flex-col gap-2">
          {bloque.items.map((item, i) => (
            <li key={i} className="relative pl-[18px] before:absolute before:top-[.62em] before:left-0.5 before:size-1.5 before:rounded-full before:bg-luma-tierra">
              <ConEtiqueta texto={item} />
            </li>
          ))}
        </ul>
      </>
    );
  }
  // El contacto sale de «Datos del estudio»: sin un dato, ese renglón no sale.
  return (
    <address className="flex flex-col gap-0.5 not-italic">
      <b className="font-medium">LÜMA Pilates</b>
      {contacto.correo ? <span>{contacto.correo}</span> : null}
      {contacto.whatsapp ? <span>WhatsApp {contacto.whatsapp.texto}</span> : null}
      {contacto.ciudad ? <span>{contacto.ciudad}</span> : null}
    </address>
  );
}

/**
 * Términos y privacidad (pantalla D del 2f): las pestañas, que son ligas; el título, la fecha y la intro; y las
 * secciones. En celular, una por renglón, que se abre (todas cerradas al llegar). En computadora, todo corrido en
 * 620 px: cada sección con el id de `anclaDe`, que el índice de la derecha usa. Las dos formas van en el DOM y el ancho
 * esconde una. Sirve con y sin cuenta: quien la pone decide el marco.
 */
export function PoliticasCuerpo({ tab, doc, contacto }: { tab: PoliticasTab; doc: PoliticaDoc; contacto: StudioContact }) {
  return (
    <div data-politicas className="flex min-w-0 flex-col gap-4 lg:max-w-[620px] lg:gap-6">
      <nav aria-label="Términos y privacidad" className="flex gap-6 border-b border-[rgb(44_44_44/0.14)]">
        {PESTANAS.map((p) => {
          const on = p.id === tab;
          return (
            <Link
              key={p.id}
              href={p.href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                '-mb-px flex min-h-11 items-center border-b-2 text-[17px] outline-none focus-visible:ring-2 focus-visible:ring-ink',
                on ? 'border-em font-semibold text-ink' : 'border-transparent font-medium text-(--a-txt2) hover:text-ink',
              )}
            >
              {p.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-[24px] leading-[1.1] tracking-normal lg:text-[40px] lg:tracking-[-0.025em]">{TITULO[tab]}</h1>
        <p className="text-sm leading-[1.45] text-(--a-txt2)">Última actualización: {doc.actualizadoTexto}</p>
      </div>
      <p className="text-(--a-txt2)">{doc.intro}</p>

      {/* Celular: una sección por renglón, que se abre. */}
      <div className="flex flex-col gap-2.5 lg:hidden">
        {doc.secciones.map((s, i) => (
          <ADesplegable key={i} id={`abre-${anclaDe(s.titulo)}`} pregunta={s.titulo} nivel={2}>
            <div className="flex flex-col gap-2.5 text-base leading-[1.6] text-ink">
              {s.bloques.map((b, j) => (
                <Bloque key={j} bloque={b} contacto={contacto} />
              ))}
            </div>
          </ADesplegable>
        ))}
      </div>

      {/* Computadora: todo corrido. El título recibe el foco al llegar desde el índice. */}
      <div className="hidden flex-col gap-9 text-[17px] leading-[1.6] text-ink lg:flex">
        {doc.secciones.map((s, i) => {
          const id = anclaDe(s.titulo);
          return (
            <section key={i} id={id} aria-labelledby={`${id}-t`} className="flex scroll-mt-8 flex-col gap-2.5">
              <h2 id={`${id}-t`} tabIndex={-1} className="font-heading text-[20px] leading-[1.2] tracking-normal outline-none">
                {s.titulo}
              </h2>
              {s.bloques.map((b, j) => (
                <Bloque key={j} bloque={b} contacto={contacto} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 6: El índice que sigue la lectura.** Create `src/components/alumna/politicas/indice.tsx`:

```tsx
'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ET } from '@/components/alumna/et';
import { cn } from '@/lib/utils';

/** La sección cuyo título ya pasó esta altura (px desde arriba) es la que se está leyendo. */
const LINEA = 120;

/**
 * «En esta página» (`.f2-esp` del dibujo): solo en computadora, fijo a 32 px de arriba. Marca la sección que se está
 * leyendo (`aria-current="true"`); al final de la página, la última. Al tocar una, baja hasta ella (sin animación si
 * pidió reducir el movimiento), la deja marcada aunque no alcance a subir hasta arriba, y le pasa el foco a su título.
 * Esa marca se suelta en cuanto ella se mueve sola (rueda, dedo o teclado).
 */
export function IndicePoliticas({ secciones, className }: { secciones: { id: string; titulo: string }[]; className?: string }) {
  const ids = secciones.map((s) => s.id).join(' ');
  const [actual, setActual] = useState(secciones[0]?.id ?? '');
  const fijado = useRef<string | null>(null);

  useEffect(() => {
    const lista = ids.split(' ');
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      if (fijado.current) return setActual(fijado.current);
      let id = lista[0];
      for (const x of lista) if ((document.getElementById(x)?.getBoundingClientRect().top ?? Infinity) <= LINEA) id = x;
      const alFinal = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setActual(alFinal ? lista[lista.length - 1] : id);
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    const suelta = () => {
      fijado.current = null;
    };
    pedir();
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    window.addEventListener('wheel', suelta, { passive: true });
    window.addEventListener('touchstart', suelta, { passive: true });
    window.addEventListener('keydown', suelta);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', pedir);
      window.removeEventListener('wheel', suelta);
      window.removeEventListener('touchstart', suelta);
      window.removeEventListener('keydown', suelta);
    };
  }, [ids]);

  function ir(e: MouseEvent<HTMLAnchorElement>, id: string) {
    const destino = document.getElementById(id);
    if (!destino) return;
    e.preventDefault();
    fijado.current = id;
    setActual(id);
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    destino.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    // Solo cambia el ancla (la ruta y `?ver=` se quedan): Next lo integra sin cambiar de segmento, y aquí no sigue
    // ningún `router.refresh()` (lo que rompía Tu salud, B1 de la revisión del 2026-12-04). `replace`: «atrás» no se llena de anclas.
    window.history.replaceState(null, '', `#${id}`);
    destino.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  return (
    <nav aria-label="En esta página" className={cn('flex flex-col gap-2 lg:sticky lg:top-8', className)}>
      <p className={ET}>En esta página</p>
      <ol className="flex flex-col">
        {secciones.map((s) => {
          const on = actual === s.id;
          return (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={(e) => ir(e, s.id)}
                aria-current={on ? 'true' : undefined}
                className={cn(
                  'block border-l-2 py-[7px] pl-3.5 text-[15px] leading-normal outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
                  on ? 'border-em font-semibold text-ink' : 'border-[rgb(44_44_44/0.12)] text-(--a-txt2) hover:text-ink',
                )}
              >
                {s.titulo}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
```

(El primer cálculo va con `requestAnimationFrame` y no directo en el efecto: así el lint de React no se queja de cambiar el estado dentro de un efecto.)

- [ ] **Step 7: La página.** Antes, leer en `node_modules/next/dist/docs/` la guía de páginas y `searchParams` (Next 16: llega como `Promise`, igual que en `paquetes/page.tsx`). Create `src/app/alumna/(app)/cuenta/politicas/page.tsx`:

```tsx
import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { PoliticasCuerpo } from '@/components/alumna/politicas/cuerpo';
import { IndicePoliticas } from '@/components/alumna/politicas/indice';
import { AppColumns } from '@/components/alumna/shell';
import { aTextLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { anclaDe, loadPoliticas, politicasTab } from '@/lib/alumna/politicas';
import { getAlumna } from '@/lib/alumna/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Términos y privacidad' };

/**
 * Términos y privacidad (`/cuenta/politicas`, `?ver=privacidad`). Abre también sin cuenta: Entrar lleva aquí antes
 * de que haya sesión. Por eso no llama `requireAlumna()`: el layout de `(app)` ya la deja sin armazón si no hay sesión,
 * y con la primera vez a medias la manda a Entrar (por eso Conócete no lleva aquí).
 */
export default async function PoliticasPage({ searchParams }: { searchParams: Promise<{ ver?: string | string[] }> }) {
  const [{ ver }, alumna] = await Promise.all([searchParams, getAlumna()]);
  const tab = politicasTab(ver);
  const { terminos, privacidad, contacto } = await loadPoliticas(db);
  const doc = tab === 'privacidad' ? privacidad : terminos;
  const secciones = doc.secciones.map((s) => ({ id: anclaDe(s.titulo), titulo: s.titulo }));
  const cuerpo = <PoliticasCuerpo tab={tab} doc={doc} contacto={contacto} />;

  if (!alumna) {
    // Sin cuenta: la marca y «Entrar» (`btn sec xs`), como la cabecera del horario sin cuenta (vitrina.tsx).
    return (
      <div className="min-h-dvh bg-background">
        <header className="mx-auto flex w-full max-w-[1280px] items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 lg:min-h-20 lg:px-20 lg:py-4">
          <Marca />
          <span className="flex-1" />
          <Link href="/entrar" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'px-4')}>
            Entrar
          </Link>
        </header>
        {/* `.f2-pols-g`: en computadora, el texto y el índice juntos al centro. */}
        <main className="mx-auto w-full px-5 pt-2 pb-10 lg:grid lg:max-w-[1200px] lg:grid-cols-[minmax(0,620px)_260px] lg:items-start lg:justify-center lg:gap-[72px] lg:px-10 lg:pt-8 lg:pb-[72px]">
          {cuerpo}
          <IndicePoliticas secciones={secciones} className="hidden lg:flex" />
        </main>
      </div>
    );
  }

  return (
    <AppColumns rail={<IndicePoliticas secciones={secciones} />} railLabel="Índice" railDesktopOnly>
      {/* Celular: regresar a Tu cuenta y la marca (`.cab` del dibujo). */}
      <div className="flex items-center gap-3 lg:hidden">
        <Link
          href="/cuenta"
          aria-label="Regresar a Tu cuenta"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
        >
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <Marca className="ml-1" />
      </div>
      {/* Computadora: «Cuenta · Términos y privacidad» (`.f2-miga`), a 16 px del texto. */}
      <p className={cn(ET, 'hidden lg:-mb-2 lg:block')}>
        <Link href="/cuenta" className={cn(aTextLink, 'min-h-0 align-baseline font-semibold')}>
          <span>Cuenta</span>
        </Link>{' '}
        · Términos y privacidad
      </p>
      {cuerpo}
    </AppColumns>
  );
}
```

Aquí no se usa `CuentaCabeza` (tarea 11): esa pieza trae su propio `h1`, y en Términos el título va dentro de `PoliticasCuerpo` y cambia con la pestaña. El círculo de «Regresar» lleva las mismas clases que el de `CuentaCabeza`; si una cambia en la comprobación visual, cambiar las dos.

- [ ] **Step 8: Las ligas, a la página propia; Conócete sin liga.** `src/lib/alumna/legal.ts`: quitar la importación de `SITE_URL` y la constante `web`, y cambiar las dos ligas:

```ts
/** Términos y privacidad en la app (`/cuenta/politicas`), que abre también sin cuenta (tarea 14 del 2f). */
export const TERMS_URL = '/cuenta/politicas';
export const PRIVACY_URL = '/cuenta/politicas?ver=privacidad';
```

`src/app/alumna/entrar/legal-line.tsx`: solo el comentario (las ligas siguen abriendo otra pestaña, para no perder Entrar a la mitad):

```tsx
/** «Al continuar aceptas…», al pie de Entrar. Las ligas abren Términos y privacidad de la app en otra pestaña, sin cuenta. */
```

`src/components/alumna/conocete-form.tsx`: la casilla queda solo con el texto del permiso.

```tsx
      <AConsent id={`${formId}-permiso`} checked={consent} onChange={setConsent} error={errorOf('consent')}>
        {consentText}
      </AConsent>
```

Y quitar las importaciones que quedan sin uso: `PRIVACY_URL` y, si nadie más la usa en el archivo, `aInlineLink` (`git grep -n aInlineLink -- src/components/alumna/conocete-form.tsx`).

Run (PowerShell): `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora politicas entrar cuenta`, `P test tests/alumna-politicas.test.ts tests/alumna-menu.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores, en `alumna-telefono` (390) y `alumna-computadora` (1440). Si `cuenta.alumna.ts` cuenta tarjetas del mosaico o renglones, sumar el nuevo en esa prueba.

- [ ] **Step 9: Comprobación visual, antes de la revisión.**

1. Armar el dibujo: en `luma\research\diseno-ui-ux\alumna-compartidas-2026-12-01`, correr `node herramientas\arma.cjs f1` y abrir `_local-2f-pantallas.html`, grupo **D** (`pol-cel-b` y `pol-pc`).
2. Sacar las capturas de la app: `$env:E2E_PORT = '3102'; $env:CAPTURAS = '1'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora politicas -g capturas`. Quedan en `fidelidad/alumna/celular/2f-*.png` (390) y `fidelidad/alumna/computadora/2f-*.png` (1280). Después, `Remove-Item Env:CAPTURAS`.
3. Ponerlas junto al dibujo con los mismos casos: «Qué se lee» en Términos y en Privacidad; «Desde dónde llega» con y sin cuenta; en celular, una sección abierta.
4. Medir en el dibujo con las herramientas del navegador (`getComputedStyle`), sin quitarle el zoom de la pantalla. Lo marcado *medir* en la tabla:
   - el tamaño del título a 390 y en computadora;
   - el del título de cada sección en computadora;
   - que el texto de una sección abierta quede a 24 px de los lados (`px-6`, decidido; el dibujo trae 2 px).
   Si no coincide con lo puesto, corregir la clase con el valor del dibujo.
5. Revisar también:
   - en las pestañas, la línea de 2 px en tierra bajo la abierta;
   - los puntos de las listas en tierra;
   - las negritas solo antes de los dos puntos;
   - en computadora, que el índice quede fijo al bajar y marque la sección;
   - que la flecha de una sección abierta gire.

Las pruebas en verde no bastan: no miden si se parece.

- [ ] **Step 10: Commit.**

```bash
git add src/lib/alumna/politicas.ts src/components/alumna/desplegable.tsx src/components/alumna/politicas "src/app/alumna/(app)/cuenta/politicas" src/lib/alumna/legal.ts src/app/alumna/entrar/legal-line.tsx src/components/alumna/conocete-form.tsx src/lib/alumna/menu.ts tests/alumna-politicas.test.ts tests/alumna-menu.test.ts tests/e2e/politicas.alumna.ts tests/e2e/entrar.alumna.ts
git commit -m "Alumnas: Términos y privacidad en la app, por secciones en celular y con el índice fijo en computadora, como lo dibujó Fable"
```

---

### Task 15c: La hoja «Pon LÜMA en tu inicio» con los textos de iOS 26 (I7)

**Modelo:** Opus en high (pieza de pantalla ya construida). **Revisión:** Opus en high, en un agente aparte, contra esta tarea y la spec (sección 5, «Instalar», último punto).

**Lo que cambia** (spec, sección 5, 2026-12-04; `PINTA.inst2f` con `n26 = true`): en iPhone, el tercer paso dice «Toca **Agregar a pantalla de inicio**» (antes, «Agregar a inicio»). El cuarto, «Toca **Agregar**», ahora explica «Deja encendido «Abrir como app web»» (antes, «Arriba, a la derecha»). «¿No te aparece…?» usa el mismo nombre nuevo en la pregunta y en su texto. Android no cambia. La hoja (`PonLumaSheet`, tras la primera reserva) sigue igual en todo lo demás.

**Cómo:**

- Los textos pasan de `pon-luma.tsx` a `src/lib/alumna/instalar.ts` (`INSTALL_STEPS`, `NO_APARECE`, `installLead`), para probarlos sin navegador: el repo no tiene pruebas de componentes.
- La hoja los pinta igual que hoy.
- Los pasos se parten en piezas que la tarea 15 reutiliza en `/instalar`:
  - `pasosDe` y `PasosLista`;
  - `NoAparece`, con `ADesplegable` de la tarea 14 y las mismas clases;
  - `estaInstalada`.
- `InstallSteps` y `PonLumaSheet` conservan su firma: `hecha.tsx` no se toca.

**Files:**
- Modify: `src/lib/alumna/instalar.ts`
- Modify: `src/components/alumna/reservar/pon-luma.tsx`
- Test: `tests/alumna-instalar.test.ts`

- [ ] **Step 1: La prueba que falla.** Al final de `tests/alumna-instalar.test.ts`, con la importación:

```ts
import { INSTALL_STEPS, NO_APARECE, installDevice, installLead } from '@/lib/alumna/instalar';
```

```ts
describe('los pasos, con los textos de iOS 26 (I7)', () => {
  const renglones = (device: 'iphone' | 'android') => INSTALL_STEPS[device].map((p) => `${p.verbo} ${p.que} · ${p.donde}`);

  it('iPhone: cuatro toques, «Agregar a pantalla de inicio» y «Abrir como app web» al final', () => {
    expect(renglones('iphone')).toEqual([
      'Toca ••• · Abajo, junto a la dirección',
      'Elige Compartir · Se abre una lista',
      'Toca Agregar a pantalla de inicio · Baja un poco en la lista',
      'Toca Agregar · Deja encendido «Abrir como app web»',
    ]);
    expect(installLead('iphone')).toBe('En iPhone · 4 toques');
  });

  it('si no le aparece, con el nombre de iOS 26; el de antes ya no sale', () => {
    expect(NO_APARECE).toEqual({
      pregunta: '¿No te aparece «Agregar a pantalla de inicio»?',
      titulo: 'Está al final de la lista',
      texto: 'Baja hasta el final y toca «Editar acciones». Ahí activa «Agregar a pantalla de inicio»: desde entonces te aparece en la lista.',
    });
    expect(JSON.stringify([INSTALL_STEPS, NO_APARECE])).not.toMatch(/Agregar a inicio/);
  });

  it('Android: tres toques, como estaban', () => {
    expect(renglones('android')).toEqual([
      'Toca los tres puntos · Arriba, a la derecha',
      'Elige Agregar a pantalla principal · En algunos teléfonos dice «Instalar app»',
      'Toca Instalar · Queda junto a tus otras apps',
    ]);
    expect(installLead('android')).toBe('En Android · 3 toques');
  });
});
```

Run: `P test tests/alumna-instalar.test.ts`
Expected: FAIL (`INSTALL_STEPS`, `NO_APARECE` e `installLead` no existen).

- [ ] **Step 2: Los textos.** Al final de `src/lib/alumna/instalar.ts`:

```ts
/** Un paso: lo que hace («Toca»), lo que toca (va en negritas) y dónde está. */
export type InstallStep = { verbo: string; que: string; donde: string };

/** El nombre de la acción en iOS 26 (2026-12-04; antes «Agregar a inicio»). */
const IPHONE_AGREGAR = 'Agregar a pantalla de inicio';

/** Los pasos de cada aparato (`instalar` de WAqhy… y `inst2f` del 2f). Los íconos los pone la pieza (pon-luma.tsx). */
export const INSTALL_STEPS: Record<InstallDevice, InstallStep[]> = {
  iphone: [
    { verbo: 'Toca', que: '•••', donde: 'Abajo, junto a la dirección' },
    { verbo: 'Elige', que: 'Compartir', donde: 'Se abre una lista' },
    { verbo: 'Toca', que: IPHONE_AGREGAR, donde: 'Baja un poco en la lista' },
    { verbo: 'Toca', que: 'Agregar', donde: 'Deja encendido «Abrir como app web»' },
  ],
  android: [
    { verbo: 'Toca', que: 'los tres puntos', donde: 'Arriba, a la derecha' },
    { verbo: 'Elige', que: 'Agregar a pantalla principal', donde: 'En algunos teléfonos dice «Instalar app»' },
    { verbo: 'Toca', que: 'Instalar', donde: 'Queda junto a tus otras apps' },
  ],
};

/** «¿No te aparece…?» de iPhone: la acción viene apagada en algunos iPhone. */
export const NO_APARECE = {
  pregunta: `¿No te aparece «${IPHONE_AGREGAR}»?`,
  titulo: 'Está al final de la lista',
  texto: `Baja hasta el final y toca «Editar acciones». Ahí activa «${IPHONE_AGREGAR}»: desde entonces te aparece en la lista.`,
};

/** «En iPhone · 4 toques». */
export function installLead(device: InstallDevice): string {
  return `${device === 'iphone' ? 'En iPhone' : 'En Android'} · ${INSTALL_STEPS[device].length} toques`;
}
```

Run: `P test tests/alumna-instalar.test.ts`
Expected: PASS.

- [ ] **Step 3: La pieza los pinta.** `src/components/alumna/reservar/pon-luma.tsx` completo. Las clases de cada renglón y de «¿No te aparece…?» quedan **iguales** a las de hoy:

```tsx
'use client';

import { Check, Ellipsis, EllipsisVertical, Share, SquarePlus, type LucideIcon } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { INSTALL_STEPS, NO_APARECE, installDevice, installLead, type InstallDevice } from '@/lib/alumna/instalar';

/** El ícono de cada paso, en el orden de INSTALL_STEPS (src/lib/alumna/instalar.ts). */
const ICONOS: Record<InstallDevice, LucideIcon[]> = {
  iphone: [Ellipsis, Share, SquarePlus, Check],
  android: [EllipsisVertical, SquarePlus, Check],
};

/** Un paso ya listo para pintarse. */
export type Paso = { que: ReactNode; donde: string; icon: LucideIcon };

/** Los pasos de un aparato, con lo que toca en negritas. */
export function pasosDe(device: InstallDevice): Paso[] {
  return INSTALL_STEPS[device].map((p, i) => ({
    que: (
      <>
        {p.verbo} <b className="font-medium">{p.que}</b>
      </>
    ),
    donde: p.donde,
    icon: ICONOS[device][i],
  }));
}

/** ¿Ya la abrió desde su inicio? (`display-mode: standalone`, o `navigator.standalone` en iPhone.) Solo en el navegador. */
export const estaInstalada = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** El aparato donde se puede instalar, o null (en el servidor, antes de hidratar, ya instalada o en computadora). */
export function useInstallDevice(): InstallDevice | null {
  return useSyncExternalStore(
    () => () => {},
    () => installDevice(navigator.userAgent, estaInstalada()),
    () => null,
  );
}

/** Pasos numerados (`.pasos` de linea.css). Los usan la hoja y `/instalar`. */
export function PasosLista({ pasos }: { pasos: Paso[] }) {
  return (
    <ol className="flex flex-col">
      {pasos.map((p, i) => (
        <li key={i} className="flex items-center gap-3.5 py-3 not-first:border-t not-first:border-(--a-hair)">
          <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
            {i + 1}
          </i>
          <span className="flex min-w-0 flex-1 flex-col">
            <span>{p.que}</span>
            <span className="text-sm text-(--a-txt2)">{p.donde}</span>
          </span>
          <p.icon aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
        </li>
      ))}
    </ol>
  );
}

/** «¿No te aparece «Agregar a pantalla de inicio»?», que se abre. Solo iPhone. */
export function NoAparece() {
  return (
    <ADesplegable id="no-aparece" pregunta={NO_APARECE.pregunta} className="flex flex-col gap-1">
      <b className="font-medium">{NO_APARECE.titulo}</b>
      <p className="text-sm text-(--a-txt2)">{NO_APARECE.texto}</p>
    </ADesplegable>
  );
}

/** Los pasos para poner LÜMA en el inicio (`instalar` de WAqhy…, paso 11), con «¿No te aparece…?» en iPhone. */
export function InstallSteps({ device }: { device: InstallDevice }) {
  return (
    <>
      <PasosLista pasos={pasosDe(device)} />
      {device === 'iphone' ? <NoAparece /> : null}
    </>
  );
}

/** La hoja «Pon LÜMA en tu inicio.» */
export function PonLumaSheet({ open, device, onClose }: { open: boolean; device: InstallDevice; onClose: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader compact title="Pon LÜMA en tu inicio." lead={installLead(device)} />
      <InstallSteps device={device} />
      <AButton block onClick={onClose}>
        Entendido
      </AButton>
    </ASheet>
  );
}
```

- [ ] **Step 4: Correr lo que usa la hoja.**

Run (PowerShell): `P test tests/alumna-instalar.test.ts`, `P exec tsc --noEmit`, `P lint` y `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora reservar` (puerto propio: no hace falta esperar a otras sesiones)
Expected: PASS. En `reservar.alumna.ts`, la hoja de Android sigue diciendo «En Android · 3 toques» y se cierra con «Entendido».

- [ ] **Step 5: Comprobación visual.**
- La hoja cambia dos textos, no su forma, y solo sale tras la primera reserva. Abrirla en iPhone pide gastar la primera reserva de una cuenta de prueba.
- Por eso se mira en la **tarea 15**: `/instalar` en iPhone usa las mismas piezas (`PasosLista`, `NoAparece`). Su captura a 390 se pone junto a `inst-cel` del dibujo y junto a `referencia-2c\celular-pon-luma-en-tu-inicio.png`.
- En esa captura se revisa que el renglón y «¿No te aparece…?» midan igual que en la referencia del 2c. Si algo se movió, se corrige aquí.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/alumna/instalar.ts src/components/alumna/reservar/pon-luma.tsx tests/alumna-instalar.test.ts
git commit -m "Alumnas: la hoja «Pon LÜMA en tu inicio» con los textos de iOS 26 («Agregar a pantalla de inicio» y «Abrir como app web»)"
```

---

### Task 15: `/instalar` (pantalla E e `instpc`)

**Modelo:** Opus en high (pantalla con dibujo cerrado). **Revisión:** Opus en high, en un agente aparte, contra esta tarea, la spec (sección 5, «Instalar») y `fuente\mas-2f.css` («/instalar») a la vista.

**Lo que pide el dibujo** (`PINTA.inst2f` y `PINTA.instpc`; spec, sección 5, 2026-12-04):

- **Abre sin cuenta y sin menú**, con o sin sesión (2026-12-02). En iPhone, la app instalada no comparte la sesión con Safari. Por eso entra una sola vez, ya dentro de la app.
- **Va fuera de `(app)`**, en `src/app/alumna/instalar/page.tsx`, como Entrar. Así el layout de `(app)` no le pone el armazón ni la manda a Entrar.
- `routeFor` ya la sirve: toda ruta de la dirección de la alumna pasa a `/alumna/…`. No hay que tocar `host.ts`.
- Arriba, la marca sola. Después, el renglón chico del caso y «Pon LÜMA en tu inicio.».
- Según el aparato:

| Caso | Cuándo | Lo que sale |
|---|---|---|
| `iphone` | iPhone con Safari | «En iPhone · 4 toques», los pasos (tarea 15c), «Ábrela desde tu inicio. Te pedirá entrar una vez.», «¿No te aparece…?» y «¿La abriste desde Instagram? Ábrela en Safari.» con «Copiar la liga». Lo de Instagram es ayuda a la vista: no se detecta |
| `otra-app` | iPhone dentro de Instagram, Facebook, o en Chrome o Firefox de iPhone (cuando el navegador lo dice) | «Primero ábrela en Safari»; «Estás viendo LÜMA dentro de otra app (Instagram, Facebook o un lector de QR). Desde aquí no se puede poner en tu inicio.»; tres pasos y «Copiar la liga» |
| `android` con botón | el navegador ofreció instalar (`beforeinstallprompt`) | «En Android · 1 toque»; «Tu teléfono te pregunta si la quieres instalar. Di que sí y queda junto a tus otras apps.»; «Instalar LÜMA», el aviso de abajo y «¿No pasa nada al tocarlo?» |
| `android` sin botón | no lo ofreció | «En Android · 3 toques», los pasos y el aviso |
| `ya` | abierta desde el inicio | «Ya tienes LÜMA en tu inicio.», «Ábrela desde ahí: tus clases quedan a un toque.» e «Ir a reservar» |
| `computadora` | ni iPhone ni Android | al centro, el QR (el mismo de Tu cuenta), «Ábrela en tu celular.», el texto, la dirección escrita e «Ir al horario» |

**Cómo se decide:**
- El servidor calcula el caso con el agente de usuario (`instalarCaso`), y la página sale ya con él: sin parpadeo.
- En el navegador se afina: si está instalada, `ya`.
- El botón de Android depende del evento `beforeinstallprompt`. Chrome lo lanza una vez por carga, a veces antes de que React tome la página. Por eso lo atrapa un guion en línea en el layout de la alumna (`CAPTURA_INSTALAR`), que lo guarda en `window` para cuando la página lo pida. El guion va en el layout porque también se llega a `/instalar` desde Tu cuenta, sin recargar.
- **El guion no llama a `preventDefault()`** (decidido por el usuario el 2026-12-04): la barrita propia de Chrome («Agregar LÜMA a la pantalla principal») sigue saliendo en cualquier página. El evento guardado sirve igual para el botón «Instalar LÜMA» de `/instalar` (`prompt()` no pide `preventDefault()`; se puede llamar una sola vez).
- El guion se pinta con `GuionEnLinea` (componente de cliente, como `InlineScript` de la guía de Next `01-app/02-guides/preventing-flash-before-hydration.md`): en el servidor es `text/javascript` y corre al cargar; si React lo vuelve a crear en el navegador, sale `text/plain`, no corre dos veces y React no avisa «Encountered a script tag» en desarrollo.
- La CSP ya permite guiones en línea (`security-headers.ts`).
- Ningún navegador instala desde un enlace. `navigator.install` sigue en prueba y no se usa.

**Los valores, del CSS del dibujo** (`mas-2f.css`, «/instalar»; `linea.css`):

| Qué | CSS del dibujo | Aquí |
|---|---|---|
| Entre partes | `.f2-pag{gap:16px}`; el cuerpo `.col` con `gap:16px` | `gap-4` y `gap-4` |
| Renglón chico y título | `.tit{gap:6px}`; `.et`; `.t1` | `gap-1.5`; `ET`; `text-[30px] leading-[1.1] tracking-[-0.025em]` (como «Te esperamos» en celular, medido en referencia-2c). *Medir* |
| Pasos | `.pasos` (tarea 15c, sin cambios) | `PasosLista` |
| Aviso de abajo | `.nota.f2-fin{margin:0}` con ícono de información | `ANotice` |
| «¿La abriste desde Instagram?» | `.f2-ig`: columna, `gap:10px`, centrado, `padding-top:6px`; el texto en `.ch.p` | `gap-2.5 pt-1.5 text-center`; `text-sm leading-[1.45] text-(--a-txt2)` |
| Botones con ícono | `.f2-ins .btn .ic{18px}` | `[&_svg]:size-[18px]` |
| Ya instalada | `.f2-ya`: columna centrada, `gap:10px`, `padding-top:40px`; `.np-i` 56 px, tarjeta con sombra, ícono 24; el botón `margin-top:14px` | `items-center gap-2.5 pt-10 text-center`; `size-14 bg-(--a-card) shadow-(--a-card-shadow)`; `size-6`; `mt-3.5` |
| Computadora | `.f2-insp-m`: al centro del espacio bajo la cabecera; `.f2-insp-t`: `gap:40px; padding:40px; max-width:760px`, tarjeta | `grid flex-1 place-items-center`; `gap-10 p-10 max-w-[760px] rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)` |
| El QR | `.f2-qr`: 220 × 220, `padding:14px`, radio 24, fondo marfil, carbón | `size-[220px] p-3.5 rounded-[24px] bg-background text-ink` |
| Texto de computadora | `.col{gap:12px}`; título `.t2` (28 px en computadora, medido en referencia-2c) | `gap-3`; `text-[28px] leading-[1.1]` |

**Files:**
- Modify: `src/lib/alumna/instalar.ts` (`InstalarCaso`, `instalarCaso`, `EVENTO_INSTALABLE`, `CAPTURA_INSTALAR`)
- Modify: `src/app/alumna/layout.tsx` (el guion que atrapa el ofrecimiento de instalar)
- Create: `src/components/alumna/instalar/instalar-vista.tsx`
- Create: `src/app/alumna/instalar/page.tsx`
- Create: `src/components/alumna/guion-en-linea.tsx` (`GuionEnLinea`)
- Modify: `src/lib/alumna/menu.ts` (el renglón, solo celular, y el campo `soloSinInstalar` de `MenuItem`)
- Modify: `src/app/alumna/(app)/cuenta/page.tsx` (el renglón se esconde si ya está instalada, con CSS)
- Test: `tests/alumna-instalar.test.ts`, `tests/alumna-menu.test.ts`, `tests/e2e/instalar.alumna.ts` (nuevo)

- [ ] **Step 1: Las pruebas que fallan (lógica).** En `tests/alumna-instalar.test.ts`:
  - sumar a la importación `CAPTURA_INSTALAR`, `EVENTO_INSTALABLE` e `instalarCaso`, y `vi` a la de `vitest`;
  - agregar un agente de usuario debajo de los que ya están;
  - agregar al final los dos bloques de abajo.

```ts
const FACEBOOK_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0;]';
```

```ts
describe('qué enseña /instalar', () => {
  it('cada aparato, su caso', () => {
    expect(instalarCaso(IPHONE, false)).toBe('iphone');
    expect(instalarCaso(ANDROID, false)).toBe('android');
    expect(instalarCaso(TABLETA_ANDROID, false)).toBe('android');
    expect(instalarCaso(MAC, false)).toBe('computadora');
  });

  it('dentro de otra app en iPhone, primero Safari: Instagram, Facebook, Chrome y Firefox de iPhone', () => {
    for (const ua of [INSTAGRAM, FACEBOOK_IPHONE, CHROME_IPHONE, FIREFOX_IPHONE]) expect(instalarCaso(ua, false)).toBe('otra-app');
  });

  it('Facebook en Android: los pasos de Android (el dibujo solo tiene el caso de iPhone)', () => {
    expect(instalarCaso(FACEBOOK_ANDROID, false)).toBe('android');
  });

  it('un iPad nuevo se anuncia como Mac: le sale el QR', () => {
    expect(instalarCaso(IPAD, false)).toBe('computadora');
  });

  it('ya instalada, en cualquier aparato', () => {
    for (const ua of [IPHONE, ANDROID, MAC]) expect(instalarCaso(ua, true)).toBe('ya');
  });
});

describe('el guion que atrapa el ofrecimiento de instalar', () => {
  class EventoFalso {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  }

  it('lo guarda sin quitar la barra del navegador y avisa; al instalar, lo suelta y marca que ya está', () => {
    const oyentes: Record<string, (e: unknown) => void> = {};
    const w: Record<string, unknown> = {
      addEventListener: (t: string, f: (e: unknown) => void) => {
        oyentes[t] = f;
      },
      dispatchEvent: vi.fn(),
    };
    new Function('window', 'Event', CAPTURA_INSTALAR)(w, EventoFalso);

    const ofrecimiento = { preventDefault: vi.fn() };
    oyentes.beforeinstallprompt(ofrecimiento);
    // La barrita propia de Chrome se queda (decidido por el usuario el 2026-12-04).
    expect(ofrecimiento.preventDefault).not.toHaveBeenCalled();
    expect(w.__lumaInstalar).toBe(ofrecimiento);
    expect(w.dispatchEvent).toHaveBeenLastCalledWith(expect.objectContaining({ type: EVENTO_INSTALABLE }));

    oyentes.appinstalled({});
    expect(w.__lumaInstalar).toBeUndefined();
    expect(w.__lumaInstalada).toBe(true);
    expect(w.dispatchEvent).toHaveBeenCalledTimes(2);
  });
});
```

Y en `tests/alumna-menu.test.ts`, dentro de `describe('el menú de la cuenta', …)`:

```ts
  it('trae «Pon LÜMA en tu inicio», solo en celular (tarea 15)', () => {
    expect(MENU.find((i) => i.id === 'instalar')).toMatchObject({ group: 'ayuda', href: '/instalar', title: 'Pon LÜMA en tu inicio', detail: 'Para abrirla de un toque y recibir avisos', order: 10, desktop: false, soloSinInstalar: true });
    expect(desktopMenu().map((i) => i.id)).not.toContain('instalar');
    // Escríbenos (tarea 13) no entra en esta tanda; cuando entre, con `order: 20`, queda en medio (lo dice su Step 4).
    expect(menuGroups().find((g) => g.id === 'ayuda')?.items.map((i) => i.id)).toEqual(['instalar', 'politicas']);
  });
```

Run: `P test tests/alumna-instalar.test.ts tests/alumna-menu.test.ts`
Expected: FAIL. `instalarCaso`, `CAPTURA_INSTALAR` y `EVENTO_INSTALABLE` no existen, y `MENU` no trae `instalar`.

- [ ] **Step 2: El caso y el guion.** Al final de `src/lib/alumna/instalar.ts`:

```ts
/** Lo que enseña `/instalar` (pantalla E del 2f). */
export type InstalarCaso = 'ya' | 'iphone' | 'otra-app' | 'android' | 'computadora';

/**
 * El caso de `/instalar`. Un iPhone dentro de otra app (Instagram, Facebook) o en Chrome o Firefox de iPhone: primero
 * Safari. Android dentro de Facebook cae en `android`: el dibujo solo tiene el caso de iPhone, y ahí los pasos del menú
 * son los que hay. Un iPad nuevo se anuncia como Mac: le sale el QR, como a una computadora.
 */
export function instalarCaso(userAgent: string, installed: boolean): InstalarCaso {
  if (installed) return 'ya';
  const iphone = /iPhone|iPod/.test(userAgent);
  if (iphone && /CriOS|FxiOS|Instagram|FBAN|FBAV|FBIOS/.test(userAgent)) return 'otra-app';
  if (iphone) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return 'computadora';
}

/** El aviso que lanza `CAPTURA_INSTALAR` cuando cambia algo (se puede instalar, o ya se instaló). */
export const EVENTO_INSTALABLE = 'luma-instalable';

/**
 * Guion en línea del layout de la alumna. Chrome de Android ofrece instalar una sola vez por carga
 * (`beforeinstallprompt`), a veces antes de que React tome la página: aquí se guarda en `window.__lumaInstalar` para
 * el botón «Instalar LÜMA» de `/instalar`. **Sin `preventDefault()`**: la barrita propia de Chrome sigue saliendo
 * (decidido por el usuario el 2026-12-04), y el evento guardado sirve igual para `prompt()`. Al instalar
 * (`appinstalled`), `window.__lumaInstalada`.
 */
export const CAPTURA_INSTALAR = `(function(w){w.addEventListener('beforeinstallprompt',function(e){w.__lumaInstalar=e;w.dispatchEvent(new Event('${EVENTO_INSTALABLE}'))});w.addEventListener('appinstalled',function(){w.__lumaInstalar=undefined;w.__lumaInstalada=true;w.dispatchEvent(new Event('${EVENTO_INSTALABLE}'))})})(window)`;
```

En `MenuItem` (`src/lib/alumna/menu.ts`), después de `desktop?`:

```ts
  /**
   * true: no sale si LÜMA ya está instalada (el dibujo lo quita: `o.instalada !== 'si'` en `cuGrupos`). Se esconde con
   * CSS (`@media (display-mode: standalone)`, la app abierta desde el inicio): el servidor no sabe si está instalada y
   * así no parpadea.
   */
  soloSinInstalar?: boolean;
```

`MENU` en `src/lib/alumna/menu.ts`: **agregar** (y `Smartphone` a la importación de `lucide-react`):

```ts
  // Tarea 15 (2f). Texto e ícono del dibujo (`cuGrupos` de mas-comp.js). Solo celular: en computadora, Tu cuenta lleva la tarjeta con el QR.
  { id: 'instalar', group: 'ayuda', href: '/instalar', title: 'Pon LÜMA en tu inicio', detail: 'Para abrirla de un toque y recibir avisos', icon: Smartphone, order: 10, desktop: false, soloSinInstalar: true },
```

En `src/app/alumna/(app)/cuenta/page.tsx`, la lista del celular: sumar arriba

```ts
/**
 * Un renglón que no sale con la app instalada (`soloSinInstalar`). Si era el primero de su tarjeta, el que sigue pierde
 * su línea de arriba (si no, la tarjeta empezaría con una línea).
 */
const SOLO_SIN_INSTALAR = '[@media(display-mode:standalone)]:hidden [@media(display-mode:standalone)]:first:[&+*]:border-t-0';
```

y en el `Link` de cada renglón, `className={cn('flex min-h-16 …', item.soloSinInstalar && SOLO_SIN_INSTALAR)}` (las clases de hoy, sin cambiar). En la comprobación visual (Step 7), mirar las reglas en el CSS armado: `grep -o "display-mode:standalone[^}]*" .next/static/css/*.css` debe traer `display:none` y el `border-top-width:0`.

Run: `P test tests/alumna-instalar.test.ts tests/alumna-menu.test.ts`
Expected: PASS.

- [ ] **Step 3: El guion en el layout.** En `src/app/alumna/layout.tsx`, importar `CAPTURA_INSTALAR` de `@/lib/alumna/instalar` y ponerlo primero dentro del `div`:

```tsx
    <div data-alumna className="min-h-dvh bg-background text-[17px] leading-normal text-ink">
      {/* Atrapa el «¿instalar?» de Chrome de Android antes de que React tome la página (lo usa /instalar). */}
      <GuionEnLinea html={CAPTURA_INSTALAR} />
      {children}
```

e importar `GuionEnLinea` de `@/components/alumna/guion-en-linea`. Create `src/components/alumna/guion-en-linea.tsx` (lo pide la guía de Next `01-app/02-guides/preventing-flash-before-hydration.md`, «Extracting a reusable component»; leerla antes):

```tsx
'use client';

/**
 * Un guion en línea que corre una vez, al cargar la página. En el servidor sale `text/javascript` y el navegador lo
 * corre mientras lee el HTML. Si React lo vuelve a crear en el navegador, sale `text/plain`: no corre otra vez y React
 * no avisa «Encountered a script tag». `suppressHydrationWarning` acepta la diferencia del `type` al hidratar.
 */
export function GuionEnLinea({ html }: { html: string }) {
  return <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
```

- [ ] **Step 4: La prueba de navegador, que falla.** Crear `tests/e2e/instalar.alumna.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, aireDelError, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 26_0; es_MX)';
const FIN = 'Ábrela desde tu inicio. Te pedirá entrar una vez.';

/** Lo que hace Chrome de Android cuando se puede instalar. Si se toca «Instalar LÜMA», deja `__instalo` en true. */
async function ofrecerInstalar(page: Page) {
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    e.prompt = async () => {
      (window as unknown as { __instalo: boolean }).__instalo = true;
    };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
}

/** Sin menú ni barra: ni con cuenta ni sin ella. */
async function sinArmazon(page: Page) {
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Menú' })).toHaveCount(0);
}

test.describe('Android (el teléfono de las pruebas)', () => {
  test.beforeEach(({ page }) => {
    test.skip(esComputadora(page), 'Los pasos son del celular');
  });

  test('sin el botón: los tres toques y «Ábrela desde tu inicio»', async ({ page }) => {
    await visit(page, '/instalar');
    await expect(page.getByRole('heading', { level: 1, name: 'Pon LÜMA en tu inicio.' })).toBeVisible();
    await expect(page.getByText('En Android · 3 toques')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByText(FIN)).toBeVisible();
    await sinArmazon(page);
    await revisarAccesibilidad(page);
  });

  test('con el botón: «Instalar LÜMA» abre la ventana del teléfono y, si dice que sí, ya está', async ({ page }) => {
    await visit(page, '/instalar');
    await ofrecerInstalar(page);
    await expect(page.getByText('En Android · 1 toque')).toBeVisible();
    await expect(page.getByText(FIN)).toBeVisible();
    const ayuda = page.getByRole('button', { name: '¿No pasa nada al tocarlo?' });
    await ayuda.click();
    await expect(ayuda).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Toca los tres puntos de tu navegador y elige «Instalar app» o «Agregar a pantalla principal».')).toBeVisible();
    await revisarAccesibilidad(page);

    await page.getByRole('button', { name: 'Instalar LÜMA' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __instalo?: boolean }).__instalo)).toBe(true);
    await expect(page.getByText('Ya tienes LÜMA en tu inicio.')).toBeVisible();
  });

  test('ya instalada: lo dice y lleva a reservar', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await visit(page, '/instalar');
    await expect(page.getByText('Ya tienes LÜMA en tu inicio.')).toBeVisible();
    await expect(page.getByText('Ábrela desde ahí: tus clases quedan a un toque.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir a reservar' })).toHaveAttribute('href', '/');
    await revisarAccesibilidad(page);
  });
});

test.describe('iPhone con Safari', () => {
  test.use({ userAgent: IPHONE });

  test('cuatro toques con los textos de iOS 26, «¿No te aparece…?» y copiar la liga', async ({ page, context }) => {
    test.skip(esComputadora(page), 'Los pasos son del celular');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await visit(page, '/instalar');
    await expect(page.getByText('En iPhone · 4 toques')).toBeVisible();
    await expect(page.getByText('Agregar a pantalla de inicio', { exact: true })).toBeVisible();
    await expect(page.getByText('Deja encendido «Abrir como app web»')).toBeVisible();
    await expect(page.getByText(FIN)).toBeVisible();
    const noAparece = page.getByRole('button', { name: '¿No te aparece «Agregar a pantalla de inicio»?' });
    await expect(noAparece).toHaveAttribute('aria-expanded', 'false');
    await noAparece.click();
    await expect(page.getByText('Está al final de la lista')).toBeVisible();
    await expect(page.getByText('¿La abriste desde Instagram? Ábrela en Safari.')).toBeVisible();
    await revisarAccesibilidad(page);

    await page.getByRole('button', { name: 'Copiar la liga' }).click();
    await expect(page.getByRole('button', { name: 'Liga copiada' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^http:\/\/reservas\.localhost:\d+\/instalar$/);
  });
});

test.describe('iPhone con Safari, si no se puede copiar', () => {
  test.use({ userAgent: IPHONE });

  test('dice la liga escrita, a 16 px del botón', async ({ page }) => {
    test.skip(esComputadora(page), 'Es del celular');
    // Sin portapapeles: fallan el moderno y el viejo (como dentro de algunas apps).
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } });
      document.execCommand = () => false;
    });
    await visit(page, '/instalar');
    const boton = page.getByRole('button', { name: 'Copiar la liga' });
    await boton.click();
    const error = page.locator('#copiar-error');
    await expect(error).toHaveText(/^No se pudo copiar\. La liga es reservas\.localhost:\d+\/instalar$/);
    await expect(boton).toHaveAccessibleDescription(/No se pudo copiar/);
    expect(await aireDelError(error)).toEqual({ arriba: 16, abajo: null });
  });
});

test.describe('iPhone dentro de Instagram', () => {
  test.use({ userAgent: INSTAGRAM });

  test('primero ábrela en Safari, con tres pasos y copiar la liga', async ({ page }) => {
    test.skip(esComputadora(page), 'Es del celular');
    await visit(page, '/instalar');
    await expect(page.getByText('Primero ábrela en Safari')).toBeVisible();
    await expect(page.getByText('Estás viendo LÜMA dentro de otra app (Instagram, Facebook o un lector de QR). Desde aquí no se puede poner en tu inicio.')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Copiar la liga' })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

test('en computadora: el QR al centro, la dirección escrita e «Ir al horario»', async ({ page }) => {
  test.skip(!esComputadora(page), 'Es de computadora');
  await visit(page, '/instalar');
  await expect(page.getByRole('heading', { level: 1, name: 'Ábrela en tu celular.' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Código QR que abre reservas\.localhost:\d+\/instalar$/ })).toBeVisible();
  await expect(page.getByText(/^reservas\.localhost:\d+\/instalar$/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ir al horario' })).toHaveAttribute('href', '/');
  await sinArmazon(page);
  // Medidas del dibujo (mas-2f.css): el QR de 220 px; la tarjeta al centro de la pantalla.
  const qr = (await page.locator('[data-qr]').boundingBox())!;
  expect(Math.round(qr.width)).toBe(220);
  const tarjeta = (await page.getByRole('main').locator('section').boundingBox())!;
  expect(Math.abs(tarjeta.x + tarjeta.width / 2 - 720)).toBeLessThanOrEqual(1);
  await revisarAccesibilidad(page);
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('abre igual, sin menú; en celular se llega desde Tu cuenta, en computadora no está ahí', async ({ page }) => {
    await visit(page, '/cuenta');
    const fila = page.getByRole('link', { name: /Pon LÜMA en tu inicio/ }).filter({ visible: true });
    if (esComputadora(page)) {
      await expect(fila).toHaveCount(0);
      await visit(page, '/instalar');
    } else {
      // Con la app instalada no sale (CSS; Playwright no emula `display-mode`, así que se mira la clase).
      await expect(fila).toHaveClass(/display-mode:standalone\)\]:hidden/);
      await fila.click();
    }
    await expect(page).toHaveURL(/\/instalar$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await sinArmazon(page);
  });
});

// Para la comprobación visual (Step 7). Solo con CAPTURAS=1; quedan en fidelidad/alumna/ (no va a git).
test.describe('capturas', () => {
  test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');

  async function foto(page: Page, nombre: string) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/2f-${nombre}.png`, fullPage: true });
  }

  test('Android y computadora', async ({ page }) => {
    if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/instalar');
    await foto(page, esComputadora(page) ? 'instalar-computadora' : 'instalar-android');
    if (esComputadora(page)) return;
    await ofrecerInstalar(page);
    await foto(page, 'instalar-android-boton');
  });

  test.describe('iPhone', () => {
    test.use({ userAgent: IPHONE });
    test('iPhone', async ({ page }) => {
      test.skip(esComputadora(page), 'Es del celular');
      await visit(page, '/instalar');
      await foto(page, 'instalar-iphone');
      await page.getByRole('button', { name: /^¿No te aparece/ }).click();
      await foto(page, 'instalar-iphone-no-aparece');
    });
  });

  test.describe('Instagram', () => {
    test.use({ userAgent: INSTAGRAM });
    test('Instagram', async ({ page }) => {
      test.skip(esComputadora(page), 'Es del celular');
      await visit(page, '/instalar');
      await foto(page, 'instalar-otra-app');
    });
  });
});
```

Correr con un puerto propio: así no hace falta esperar a otras sesiones.

Run (PowerShell): `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora instalar`
Expected: FAIL (`/instalar` da 404).

- [ ] **Step 5: La vista.** Create `src/components/alumna/instalar/instalar-vista.tsx`:

```tsx
'use client';

import { Check, Copy, Download, Share } from 'lucide-react';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ET } from '@/components/alumna/et';
import { ANotice } from '@/components/alumna/notice';
import { NoAparece, PasosLista, estaInstalada, pasosDe, type Paso } from '@/components/alumna/reservar/pon-luma';
import { aTextLink } from '@/components/alumna/text-link';
import { EVENTO_INSTALABLE, installLead, instalarCaso, type InstalarCaso } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';

/** Lo que guarda `CAPTURA_INSTALAR` (src/lib/alumna/instalar.ts). */
type Ofrecimiento = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type ConInstalar = Window & { __lumaInstalar?: Ofrecimiento; __lumaInstalada?: boolean };
const w = () => window as ConInstalar;

function suscribir(cambio: () => void) {
  const standalone = window.matchMedia('(display-mode: standalone)');
  window.addEventListener(EVENTO_INSTALABLE, cambio);
  standalone.addEventListener('change', cambio);
  return () => {
    window.removeEventListener(EVENTO_INSTALABLE, cambio);
    standalone.removeEventListener('change', cambio);
  };
}

/** El caso, afinado en el navegador: ya instalada si se abrió desde el inicio o si acaba de instalarla. */
function useCaso(inicial: InstalarCaso): InstalarCaso {
  return useSyncExternalStore(
    suscribir,
    () => instalarCaso(navigator.userAgent, estaInstalada() || w().__lumaInstalada === true),
    () => inicial,
  );
}

/** ¿El navegador ofreció instalar? (Chrome de Android, `beforeinstallprompt`.) */
function usePuedeInstalar(): boolean {
  return useSyncExternalStore(suscribir, () => !!w().__lumaInstalar, () => false);
}

const FIN = 'Ábrela desde tu inicio. Te pedirá entrar una vez.';

/** Los tres pasos de quien la abrió dentro de otra app (`inapp` del dibujo). */
const PASOS_OTRA_APP: Paso[] = [
  { que: 'Copia la liga', donde: 'Con el botón de abajo', icon: Copy },
  {
    que: (
      <>
        Abre <b className="font-medium">Safari</b>
      </>
    ),
    donde: 'El navegador de tu iPhone',
    icon: Share,
  },
  { que: 'Pégala en la dirección', donde: 'Y ahí sigues los pasos', icon: Check },
];

/** Copia sin el portapapeles moderno (lo bloquean algunas apps por dentro). */
function copiaVieja(texto: string): boolean {
  const t = document.createElement('textarea');
  t.value = texto;
  t.setAttribute('readonly', '');
  t.style.position = 'fixed';
  t.style.opacity = '0';
  document.body.append(t);
  t.select();
  try {
    return document.execCommand('copy');
  } finally {
    t.remove();
  }
}

/** «Copiar la liga» (`btn sec w` del dibujo): pasa a «Liga copiada» con palomita. */
function CopiarLiga({ liga }: { liga: string }) {
  const [estado, setEstado] = useState<'listo' | 'copiada' | 'fallo'>('listo');
  async function copiar() {
    try {
      await navigator.clipboard.writeText(liga);
      setEstado('copiada');
    } catch {
      setEstado(copiaVieja(liga) ? 'copiada' : 'fallo');
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <AButton variant="outline" block onClick={copiar} failed={estado === 'fallo'} aria-describedby={estado === 'fallo' ? 'copiar-error' : undefined} className="[&_svg]:size-[18px]">
        {estado === 'copiada' ? <Check aria-hidden /> : <Copy aria-hidden />}
        {estado === 'copiada' ? 'Liga copiada' : 'Copiar la liga'}
      </AButton>
      {estado === 'fallo' ? <AButtonError id="copiar-error">No se pudo copiar. La liga es {liga.replace(/^https?:\/\//, '')}</AButtonError> : null}
      <span role="status" className="sr-only">
        {estado === 'copiada' ? 'Liga copiada' : ''}
      </span>
    </div>
  );
}

async function instalar() {
  const e = w().__lumaInstalar;
  if (!e) return;
  // Se usa una sola vez: si dice que no, quedan los pasos del menú.
  w().__lumaInstalar = undefined;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') w().__lumaInstalada = true;
  window.dispatchEvent(new Event(EVENTO_INSTALABLE));
}

function EnIPhone({ liga }: { liga: string }) {
  return (
    <div className="flex flex-col gap-4">
      <PasosLista pasos={pasosDe('iphone')} />
      <ANotice>{FIN}</ANotice>
      <NoAparece />
      {/* Ayuda a la vista: lo de Instagram no se puede detectar con certeza. */}
      <div className="flex flex-col gap-2.5 pt-1.5 text-center">
        <p className="text-sm leading-[1.45] text-(--a-txt2)">¿La abriste desde Instagram? Ábrela en Safari.</p>
        <CopiarLiga liga={liga} />
      </div>
    </div>
  );
}

function EnOtraApp({ liga }: { liga: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-(--a-txt2)">Estás viendo LÜMA dentro de otra app (Instagram, Facebook o un lector de QR). Desde aquí no se puede poner en tu inicio.</p>
      <PasosLista pasos={PASOS_OTRA_APP} />
      <CopiarLiga liga={liga} />
    </div>
  );
}

function AndroidConBoton() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-(--a-txt2)">Tu teléfono te pregunta si la quieres instalar. Di que sí y queda junto a tus otras apps.</p>
      <AButton block onClick={instalar} className="[&_svg]:size-[18px]">
        <Download aria-hidden />
        Instalar LÜMA
      </AButton>
      <ANotice>{FIN}</ANotice>
      <ADesplegable id="no-pasa" pregunta="¿No pasa nada al tocarlo?" className="flex flex-col gap-1">
        <b className="font-medium">Hazlo desde el menú</b>
        <p className="text-sm text-(--a-txt2)">Toca los tres puntos de tu navegador y elige «Instalar app» o «Agregar a pantalla principal».</p>
      </ADesplegable>
    </div>
  );
}

function AndroidPasos() {
  return (
    <div className="flex flex-col gap-4">
      <PasosLista pasos={pasosDe('android')} />
      <ANotice>{FIN}</ANotice>
    </div>
  );
}

function YaInstalada() {
  return (
    <div className="flex flex-col items-center gap-2.5 pt-10 text-center">
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow)">
        <Check className="size-6" strokeWidth={1.6} />
      </span>
      <p className="font-medium">Ya tienes LÜMA en tu inicio.</p>
      <p className="text-sm leading-[1.45] text-(--a-txt2)">Ábrela desde ahí: tus clases quedan a un toque.</p>
      <Link href="/" className={cn(aButton({ block: true }), 'mt-3.5')}>
        Ir a reservar
      </Link>
    </div>
  );
}

/** `instpc` del dibujo: el mismo QR de Tu cuenta, al centro. */
function EnComputadora({ host, qr }: { host: string; qr: string }) {
  return (
    <main className="grid flex-1 place-items-center px-10 py-10">
      <section aria-labelledby="instalar-t" className="flex max-w-[760px] items-center gap-10 rounded-[24px] bg-(--a-card) p-10 shadow-(--a-card-shadow)">
        <div data-qr className="size-[220px] shrink-0 rounded-[24px] bg-background p-3.5 text-ink [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="flex flex-col gap-3">
          <p className={ET}>Pon LÜMA en tu inicio</p>
          <h1 id="instalar-t" className="font-heading text-[28px] leading-[1.1] tracking-normal">
            Ábrela en tu celular.
          </h1>
          <p className="text-(--a-txt2)">Apunta la cámara de tu celular a este código. Ahí te decimos cómo ponerla en tu inicio.</p>
          <p className="text-sm leading-[1.45] text-(--a-txt2)">
            O escribe en su navegador: <b className="font-medium text-ink [overflow-wrap:anywhere]">{host}/instalar</b>
          </p>
          <div>
            <Link href="/" className={aTextLink}>
              <span>Ir al horario</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

/**
 * «Pon LÜMA en tu inicio» (`/instalar`, pantalla E del 2f). El servidor decide el caso con el agente de usuario
 * (`inicial`). Aquí se afina: ya instalada, y el botón de Android si el navegador ofreció instalar.
 * `liga` es la dirección completa para copiar; `host`, la que se escribe; `qr`, el SVG del QR (servidor).
 */
export function InstalarVista({ inicial, liga, host, qr }: { inicial: InstalarCaso; liga: string; host: string; qr: string }) {
  const caso = useCaso(inicial);
  const boton = usePuedeInstalar();
  if (caso === 'computadora') return <EnComputadora host={host} qr={qr} />;

  const lead = caso === 'iphone' ? installLead('iphone') : caso === 'otra-app' ? 'Primero ábrela en Safari' : caso === 'android' ? (boton ? 'En Android · 1 toque' : installLead('android')) : null;
  return (
    // Con ancho máximo: también la abren una tableta Android acostada o la app instalada en computadora (caso `ya`).
    <main className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-5 pt-2 pb-10">
      <div className="flex flex-col gap-1.5">
        {lead ? <p className={ET}>{lead}</p> : null}
        <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em]">Pon LÜMA en tu inicio.</h1>
      </div>
      {caso === 'ya' ? <YaInstalada /> : caso === 'otra-app' ? <EnOtraApp liga={liga} /> : caso === 'android' ? boton ? <AndroidConBoton /> : <AndroidPasos /> : <EnIPhone liga={liga} />}
    </main>
  );
}
```

**Un texto nuevo** que el dibujo no tiene: «No se pudo copiar. La liga es …». Sale solo si el portapapeles falla las dos veces. Anotarlo en «Pendientes que deja este paquete», «Para Fable», para que lo revise.

- [ ] **Step 6: La página.** Create `src/app/alumna/instalar/page.tsx` (antes, leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/headers.md`):

```tsx
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { InstalarVista } from '@/components/alumna/instalar/instalar-vista';
import { Marca } from '@/components/alumna/marca';
import { alumnaHost, alumnaOrigin } from '@/lib/alumna/host';
import { instalarCaso } from '@/lib/alumna/instalar';
import { qrSvg } from '@/lib/alumna/qr';

export const metadata: Metadata = { title: 'Pon LÜMA en tu inicio' };

/**
 * `/instalar` (pantalla E del 2f): abre sin cuenta y sin menú, con o sin sesión. Va fuera de `(app)`, como Entrar. El QR
 * de Tu cuenta en computadora lleva aquí, y la dirección es la misma (`alumnaOrigin`).
 */
export default async function InstalarPage() {
  const ua = (await headers()).get('user-agent') ?? '';
  const host = alumnaHost();
  const liga = `${alumnaOrigin()}/instalar`;
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {/* Solo la marca (`.cab` del dibujo), con el mismo aire que la cabecera del horario sin cuenta. */}
      <header className="mx-auto flex w-full max-w-[1280px] items-center px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 lg:min-h-20 lg:px-20 lg:py-4">
        <Marca />
      </header>
      <InstalarVista inicial={instalarCaso(ua, false)} liga={liga} host={host} qr={qrSvg(liga, `Código QR que abre ${host}/instalar`)} />
    </div>
  );
}
```

Run (PowerShell): `$env:E2E_PORT = '3102'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora instalar cuenta reservar instalable`, `P test tests/alumna-instalar.test.ts tests/alumna-menu.test.ts tests/alumna-qr.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores. `instalable.alumna.ts` sigue en verde: el guion del layout no cambia el manifiesto ni el service worker. `cuenta.alumna.ts` no cuenta renglones (revisado el 2026-12-04): el renglón nuevo no la cambia.

- [ ] **Step 7: Comprobación visual, antes de la revisión.**

1. Armar el dibujo: en `luma\research\diseno-ui-ux\alumna-compartidas-2026-12-01`, correr `node herramientas\arma.cjs f1` y abrir `_local-2f-pantallas.html`, grupo **E**:
   - `inst-cel`, con cada valor de «Desde qué aparato»;
   - `inst-pc`.
2. Sacar las capturas de la app: `$env:E2E_PORT = '3102'; $env:CAPTURAS = '1'; P test:e2e --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora instalar -g capturas`. Quedan en `fidelidad/alumna/celular/2f-instalar-*.png` (390) y `fidelidad/alumna/computadora/2f-instalar-computadora.png` (1280). Después, `Remove-Item Env:CAPTURAS`.
3. Ponerlas junto al dibujo, caso por caso:
   - iPhone y «¿No te aparece?» abierto;
   - dentro de otra app;
   - Android con y sin el botón;
   - computadora.
   «Ya instalada» se mira en la prueba (`ya instalada: lo dice…`) con `--headed`, o se captura igual con el `addInitScript` de esa prueba.
4. Medir en el dibujo con las herramientas del navegador lo marcado *medir* en la tabla (el título a 390). Si no coincide, corregir la clase con el valor del dibujo.
5. Revisar también:
   - la tarjeta de computadora al centro del espacio bajo la cabecera;
   - el QR de 220 con su margen marfil;
   - que «Copiar la liga» sea de contorno y a todo lo ancho;
   - el ícono de 18 px en «Instalar LÜMA».
6. **La tarea 15c se mira aquí.** Los pasos y «¿No te aparece…?» de iPhone, junto a `luma\research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2c\celular-pon-luma-en-tu-inicio.png` (la hoja del 2c): mismo renglón (60 px de alto, círculo de 28) y misma tarjeta que se abre.

Las pruebas en verde no bastan: no miden si se parece.

- [ ] **Step 8: Commit.**

```bash
git add src/lib/alumna/instalar.ts src/app/alumna/layout.tsx src/components/alumna/guion-en-linea.tsx src/components/alumna/instalar "src/app/alumna/instalar" "src/app/alumna/(app)/cuenta/page.tsx" src/lib/alumna/menu.ts tests/alumna-instalar.test.ts tests/alumna-menu.test.ts tests/e2e/instalar.alumna.ts
git commit -m "Alumnas: /instalar sin cuenta y sin menú, con los pasos de cada aparato, el botón de Android y el QR en computadora, como lo dibujó Fable"
```

- [ ] **Step 9: Anotar lo que queda.** En «Pendientes que deja este paquete» de este plan:

  - **Para el usuario:**
    - un iPad nuevo se anuncia como Mac, así que en `/instalar` le sale el QR de computadora («Ábrela en tu celular»);
    - Android dentro de Facebook o Instagram ve los pasos de Android (el dibujo solo tiene el caso de iPhone).
    Falta probar los pasos en un iPhone real (iOS 26) y el botón en un Android real.
  - **Para Fable:** el texto «No se pudo copiar. La liga es …», que sale si el portapapeles falla.

---

### Task 15b: Tu cuenta, rediseñada (mosaico, tu paquete con fichas y «LÜMA en tu celular» con QR)

**Por qué existe (2026-12-02).** El rediseño de Tu cuenta quedó cerrado en `ELECCIONES-3.md` y `ELECCIONES-4.md` y ninguna tarea de ningún plan lo construía: la página de la 2b (`src/app/alumna/(app)/cuenta/page.tsx`) es la vieja (lista por grupos para los dos anchos, pase con la tarjeta del saldo). **El dibujo está cerrado: no espera a Fable.** Se puede construir con Sonnet en medium.

**Dibujo (fuente de verdad, sin cambiar de rama):** `luma\research\diseno-ui-ux\alumna-compartidas-2026-12-01\` → `compartidas-v4.html` (pantallas 3, 4 y 7; se rearma con `node herramientas\arma.cjs b4`), `ELECCIONES-3.md`, `ELECCIONES-4.md` y `CORRECCIONES-CODIGO.md`, sección E.

**Lo que dice el dibujo:**
- **Computadora:** mosaico. Arriba, tú (inicial, nombre, correo, celular y «Mis datos») y tu paquete como **número con una ficha por clase**. Abajo, una tarjeta por cosa (Avisos, Pagos y recibos y Tarjeta de regalo con el 3, Mi lugar de siempre e Invita a una amiga con el 4, Escríbenos, Términos y privacidad), la tarjeta «LÜMA en tu celular» y «Cerrar sesión» con palabra. Las tarjetas salen de `desktopMenu()` (`src/lib/alumna/menu.ts`): cada paquete agrega la suya a `MENU`, aquí no se escribe ninguna a mano.
- **Celular:** tu nombre con tu inicial; tu paquete como número con una ficha por clase (**ya no el aro**); la lista por grupos de `menuGroups()`; «Cerrar sesión» de contorno; la campana arriba y la barra flotante.
- **La tarjeta «LÜMA en tu celular»** (solo computadora): «Apunta la cámara y ábrela ahí. Te decimos cómo ponerla en tu inicio.», con un QR. Sin la página «Pon LÜMA en tu inicio» en computadora.
- Sin cajas de color, tierra solo de acento, lenguaje amigable; con «reducir movimiento», sin animación.

**Lo que decidió el usuario al empezar (2026-12-02), y manda sobre lo de abajo:**
- **El QR lleva a `https://<ALUMNA_HOST>/instalar`** (`alumnaOrigin()` de `host.ts`), la página de la tarea 15, que pasa a abrir **sin cuenta** (ver la tarea 15). Hasta la 15 da 404; nadie usa la app mientras tanto.
- **El QR se dibuja en el servidor** con `qrcode`, como SVG. **Las fichas,** con la regla 3 de abajo.
- **Del dibujo entran también:** «Hola, <nombre>» arriba del título (computadora); la tarjeta «Tu próxima clase» con «Ver mi reserva» abajo del mosaico (si tiene una; la lectura es `loadRail().proxima`, `src/lib/alumna/rail.ts`); «Entraste con <correo>» junto a «Cerrar sesión» (computadora); y tocar tu paquete lleva a **Paquetes** (antes Mis clases), en los dos anchos.
- **Sale la línea «LÜMA Pilates · dirección · Cancún»** del pie de la página.
- **`MENU` hoy está vacío** (los renglones llegan con las tareas 11 a 15): la página lee de `menuGroups()` y `desktopMenu()` sin escribir tarjetas a mano; un grupo vacío no sale. «Mis datos» de la cabecera sale solo si `MENU` trae el renglón `datos` (para no llevar a un 404).

**Decisiones que esta tarea toma (al empezar, mostrárselas al usuario en una línea cada una):**
1. **A dónde lleva el QR:** a `https://<ALUMNA_HOST>/cuenta/instalar` (la página «Pon LÜMA en tu inicio», que ya trae los pasos de su aparato). El `ALUMNA_HOST` sale de `src/lib/alumna/host.ts`, no se escribe. Si en el celular no hay sesión, Entrar la devuelve ahí (`safe-return.ts`). **Confirmarlo con el usuario.**
2. **Cómo se dibuja el QR:** en el servidor, como SVG en la propia página (sin JavaScript de cliente), con `qrcode` (la única dependencia nueva del 2f; fijar la versión exacta al instalar, una que tenga más de dos semanas). Con `aria-label` y la dirección escrita debajo en letra chica, para quien no pueda escanear. Colores de la línea: tinta sobre marfil, nunca negro puro sobre blanco.
3. **Las fichas:** una ficha por clase del paquete. Con un solo paquete (`Saldo.de` conocido) se dibujan `de` fichas y `quedan` llenas. Con varios paquetes (`de === null`) se dibujan `quedan` fichas llenas. Si pasan de 16, se dibujan 16 y un «+N». Ilimitado: «∞» sin fichas. Sin paquete: «0», sin fichas. El número y las fichas se leen juntos para lector de pantalla («8 clases te quedan, de 8»), no ficha por ficha.

**Files:**
- Modify: `src/app/alumna/(app)/cuenta/page.tsx` (los dos anchos)
- Create: `src/components/alumna/cuenta/` (`fichas.tsx`, `mosaico.tsx`, `tarjeta-celular.tsx`; los nombres finales, los del dibujo)
- Create: `src/lib/alumna/qr.ts` (arma el SVG del QR; una función pura con su prueba)
- Modify: `src/lib/alumna/saldo.ts` (si hace falta, que `saldoTexto` entregue lo de las fichas: `total` y `llenas`)
- Modify: `package.json` y `pnpm-lock.yaml` (`qrcode` y `@types/qrcode`)
- Test: `tests/alumna-qr.test.ts`, `tests/alumna-saldo.test.ts` (fichas) y `tests/e2e/cuenta.alumna.ts`

- [ ] **Step 1: ¿Ya está?** Confirmar que `reservas-2` trae el menú de computadora de cuatro (`58ea0d8`) y que la spec ya dice que el QR sí va (`grep -n "LÜMA en tu celular" docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`). Abrir `_local-compartidas-v4.html` (`node herramientas\arma.cjs b4`) y mirar las pantallas 3, 4 y 7 antes de escribir. Si el dibujo no coincide con lo de arriba, decírselo al usuario y no seguir.

- [ ] **Step 2: Pruebas que fallan, de lógica.** `tests/alumna-saldo.test.ts`: las fichas (un paquete de 8 con 5 quedan: 8 fichas y 5 llenas; dos paquetes: solo las llenas; 20 clases: 16 y «+4»; ilimitado y sin paquete: ninguna). `tests/alumna-qr.test.ts`: que `qrSvg('https://reservas.lumapilates.mx/cuenta/instalar')` devuelva un `<svg` con `role="img"` y sin colores escritos a mano, y que dé el mismo resultado dos veces.
Run: `P test saldo qr`
Expected: FAIL.

- [ ] **Step 3: Lo mínimo para que pasen.** Instalar `qrcode` y `@types/qrcode`; `src/lib/alumna/qr.ts` con `qrSvg(url)`; las fichas en `saldo.ts`.
Run: `P test saldo qr`
Expected: PASS.

- [ ] **Step 4: Las piezas.** `fichas.tsx` (número + fichas), `mosaico.tsx` (computadora, desde `desktopMenu()`), `tarjeta-celular.tsx` (texto y QR). En `page.tsx`, celular y computadora salen de la misma página: el celular con `menuGroups()` y `lg:hidden`, el mosaico con `hidden lg:grid` (el corte es el del armazón, 1024 px). «Cerrar sesión» con la pieza que ya existe (`SignOutButton`). La dirección del QR se arma con el host de `host.ts`.

- [ ] **Step 5: La prueba de navegador.** En `tests/e2e/cuenta.alumna.ts`: en los dos anchos, el título, el número con sus fichas y «Cerrar sesión»; en computadora, la tarjeta «LÜMA en tu celular» con su QR (`img` con nombre) y el mosaico con las tarjetas de `desktopMenu()`; en celular, la lista por grupos y sin tarjeta del QR; la revisión de accesibilidad.
Correr con el puerto propio (`E2E_PORT=3102`, ver «Pruebas de navegador» arriba): `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora cuenta`
Expected: PASS. Mirar a 390 px y a 1280 px contra `compartidas-v4.html`.

- [ ] **Step 6: Todo en verde y commit.** `P test`, `P exec tsc --noEmit`, `P lint`.

```bash
git add package.json pnpm-lock.yaml src/lib/alumna/qr.ts src/lib/alumna/saldo.ts "src/app/alumna/(app)/cuenta/page.tsx" src/components/alumna/cuenta tests/alumna-qr.test.ts tests/alumna-saldo.test.ts tests/e2e/cuenta.alumna.ts
git commit -m "Alumnas: Tu cuenta rediseñada, con el mosaico en computadora, tu paquete con fichas y la tarjeta «LÜMA en tu celular» con QR"
```

---

### Task 16: README, revisión completa y unir

**Hecha el 2026-12-05.** Trajo `reservas-2` con el 2d (`974308f`; los choques, como dice «Al unir»). tsc, lint sin errores, Vitest 2416 y navegador 271 sin fallos (puerto 3102; las dos pruebas del sábado pasaron). README y spec en `13ada9d`; revisión aparte (Opus, high): lista para unir, sin críticos ni importantes; sus menores M1 y M2 corregidos y M3 anotado en `4c6ab34`. **Unida a `reservas-2` en `a1d9208`** (con el OK del usuario; sin migración, sin subir). Sigue el 2f-cierre: «Elegir qué me avisan» y la fidelidad (C8).

- [x] **Step 1: Todo en verde.** Correr `P test`, `P exec tsc --noEmit`, `P lint` y `E2E_PORT=3102 P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora`.
Expected: todo pasa, con la revisión de accesibilidad de cada pantalla nueva.

- [x] **Step 2: README.** En `README.md`, sección «La app de las alumnas», agregar:
  - **Textos legales:** viven en el ajuste `textosLegales` (`src/lib/legal/texts.ts`); `pnpm reservas:cargar` pone los de arranque. Al cambiar un texto, cambiar su versión. El permiso de salud es provisional hasta que lo revise un abogado.
  - **Cambiar el correo:** por código al correo nuevo, desde el servidor; sus rutas de Better Auth siguen en 404.
  - **Salud:** solo `getHealth` la lee; con el permiso retirado no da lesión ni embarazo.

- [x] **Step 3: La spec.** Las correcciones ya se pasaron en la tarea 10. Si una pantalla cambió algo de lo que dice la spec (con el OK del usuario), anotarlo ahora.

- [x] **Step 4: Revisión aparte y unir.** Un agente aparte (Opus en high) revisa la rama completa contra este plan. Con todo en verde, unir `reservas-2f` a `reservas-2` en local (con el OK del usuario si la tarea 10 no la unió) y decirle qué sigue: el 2f-cierre («Elegir qué me avisan», con **C7**; la fidelidad, con **C8**). `git log --format=%B main..HEAD | grep -ci claude` debe dar 0. Nada se sube ni va a `main`.

---

## Avance de la ejecución (2026-12-01)

**Hecho:** el servidor del 2f-cuenta, tareas 1 a 9b, cada una implementada y revisada en agente aparte.

- Solo el servidor: suite de lógica 118 archivos / 1358 pruebas en verde (antes 112 / 1289), `tsc` limpio, lint 0 errores (30 avisos, los mismos de antes).
- Con `reservas-2` traída (servidor del 2d, `9ba0dd7`): 126 archivos / 1439 pruebas en verde, `tsc` limpio, lint 0 errores (30 avisos).
- Commits de código (sin los que trajo `reservas-2`):
  - `5c81800` Alumnas: con el permiso de salud retirado nadie lee lesión ni embarazo, y «Borrar mis datos de salud»
  - `189d6fb` Alumnas: Mis datos cambia un dato sin tocar los demás
  - `ccbf127` Correos: el código para cambiar el correo de una alumna y el aviso al correo de antes
  - `4cf473c` Alumnas: cambiar el correo con un código al correo nuevo, solo desde el servidor
  - `ec28155` Alumnas: cambiar el correo con su límite, sus errores en palabras y el aviso al correo de antes
  - `efa1a9a` Alumnas: cambiar el correo dice que ya tiene cuenta también si dos lo confirman a la vez
  - `2769879` Alumnas: el contacto y el horario del estudio, de los Datos del estudio
  - `ab1024e` Textos legales: Términos, Privacidad y el permiso de salud pasan a un ajuste editable, con sus versiones
  - `094da96` Alumnas: lo que lee Términos y privacidad, con el contacto de Datos del estudio
  - `2b83c09` Alumnas: Escríbenos, con sus temas, lo que quizá ya lo resuelve y el WhatsApp del estudio con el mensaje escrito
  - `3c525da` Alumnas: Escríbenos nombra el paquete con el que reservaría hoy, con el mismo criterio que reservar
  - `787ca4d` Alumnas: Escríbenos nombra el Ilimitado aunque ya haya llegado a su tope de hoy
  - `e89f446` Alumnas: «Escribe tu código» dice que lo busque en Spam o en Promociones
  - `a030530` Alumnas: el comentario de paqueteDeHoy dice lo del segundo intento
  - `274be29` Alumnas: el tope de códigos por alumna con su propio nombre
  - `75a80ae` Pruebas: el contacto del estudio se busca con los datos de arranque
  - `de80ce3` Pausas: el comentario de la lista del panel ya no nombra la tabla de salud (la prueba del 2f solo deja nombrarla a health.ts)
  - `bb8008d` Pruebas: el contacto del estudio también se busca por la calle sola

**Lo que cambió respecto al plan:**

- La guía de acciones de servidor de Next 16.4.6 es `07-mutating-data.md` (la `08-updating-data.md` no existe); corregida en las reglas.
- Task 5: si dos alumnas confirman el mismo correo a la vez, la segunda ve «Ese correo ya tiene una cuenta» (la violación de unicidad se vuelve `EMAIL_TAKEN`). Se sumaron pruebas de código vencido y de intentos de más. `tests/write-guard.test.ts` ya no salta ninguno de los tres archivos de acciones si falta.
- Task 7: el ejemplo de un comentario de `contacto.ts` traía el teléfono real; se cambió.
- Task 9: «el paquete con el que reservaría hoy» usa `availablePackage`, el mismo criterio que reservar (desempate a favor del Ilimitado y su tope por día). Si el tope deja fuera todo, hace un segundo intento sin el tope para nombrar el Ilimitado.
- El tope por alumna tiene nombre propio, `CODES_PER_STUDENT`.
- La prueba del contacto («el contacto del estudio no está escrito en el código») se arma con los datos de arranque, y también busca la calle sola («Av. Las Torres»).

**Pruebas de navegador de `entrar`** (Conócete de la Task 7 y la línea nueva de la 9b): no se pudieron correr el 2026-12-01 porque el 2c tenía el puerto 3100; corridas el 2026-12-02 sobre `27312da`: 21 de 21 en verde, a 390 y 1440 px, y la línea nueva mirada en los dos anchos (dentro de la hoja, centrada, sin caja).

**Para unir con las otras ramas** (lo vio la revisión final con `git merge-tree`):

- (a) **2d: ya resuelto en esta rama** (`de80ce3`). `src/lib/booking/freeze-list.ts:13` decía «No lee `student_health`» en un comentario y rompía la prueba «quién lee lo de salud» de `tests/alumna-health.test.ts`; ahora dice «No lee la salud de la alumna». La prueba no se aflojó.
- (b) **2c:** choques de texto que se resuelven conservando las dos partes:
  - `src/lib/alumna-auth.ts`: `rateLimit` con `max: otpPerMinute()` y además `changeEmail: {...}`;
  - `src/app/alumna/entrar/page.tsx`: `backdrop={<VitrinaHorario />}` junto con `consentText`, y los imports `db` y `getLegalTexts`;
  - además, pasarle `codesPerIp()` del 2c a `createEmailChangeLimiter` (`src/lib/alumna/email-change.ts`), para que las pruebas de navegador del cambio de correo no topen con 20 por IP.
- (c) **2e-avisos:** `scripts/vista-correos.ts`, juntar los imports y las entradas de las dos ramas.
- (d) **Nombres de meses y días repetidos:** en esta rama ya hay dos copias (`src/lib/alumna/fechas.ts` y `src/lib/alumna/mis-clases-textos.ts` del 2d) y el 2c trajo la tercera (`horario.ts`, ya unido en `b248a9e`). Dejar una.

**Deuda menor (no bloquea):**

- La versión del permiso de salud se lee al guardar y el texto al pintar: si el panel cambia el texto entre los dos, queda guardada una versión que ella no vio. Al hacer la Task 12 o la pantalla del panel, mandar la versión con el formulario y comprobarla.
- `escribenos.ts` lee los paquetes dos veces en el segundo intento.
- `paqueteFrase` solo nombra paquetes «N clases» o Ilimitado.
- `exportedActions` de `write-guard` solo reconoce `export async function`.
- Las negritas de Políticas no caben en el esquema (va a Fable).

**Para Fable:** ya anotado en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, sección 4 (commit `5e271cd` en `luma-docs`).

**Tarea 13, Escríbenos (2026-12-06).** Entró en esta tanda con el dibujo de la primera pasada de pantallas compartidas (`esc3` y `esc3pc`, cerrado el 2026-12-02) y lo que decidió el usuario (en la tarea 13). Commits: `7864782` (el plan), `e757495` (servidor y spec 2A) y `3519132` (la pantalla y su renglón). Lo que cambió respecto al plan:

- `StudioContact` suma `donde` (la calle y la ciudad, y el enlace del mapa o una búsqueda de Google Maps con la dirección). `loadEscribenos` ya no recibe `extra`: lee el saldo (`loadSaldo`) y arma «Tu paquete» con `saldoLinea` («Vence el 30 de diciembre y te quedan 7»; Ilimitado, «Ilimitado, vence el …»; sin clases, «Ya no te quedan clases»; sin paquete, no sale). Devuelve también `whatsapp` («Abrir el chat», con el mensaje de «Otra cosa») y `donde`; los números, sin lada (`displayPhone`). «Anotarlo tú misma» dice «En Mis datos…», como el dibujo.
- El renglón del menú lleva el texto de `cuGrupos` («Te contestamos por WhatsApp», no el del plan) y el ícono `Whats` del dibujo.
- **Diferencias con el dibujo, a propósito:** (1) el detalle de un tema se parte en dos renglones en vez de cortarse con «…» (`.cf-x .ch` lo corta; DESIGN_RULES §6 dice no cortar): en celular «Si ya pasó el tiempo para hacerlo aquí» ocupa dos renglones; (2) la cabeza es `CuentaCabeza`, como Mis datos y Avisos: en computadora dice «Cuenta · Escríbenos» (el dibujo, anterior a esa cabeza, solo «Escríbenos») y va sin la campana, como las demás páginas de la cuenta; por eso los temas empiezan 28 px más abajo; (3) en celular, los 20 px de lado del armazón (el dibujo, 24) y el círculo de «Regresar» a 18 (16), como el resto de la app; (4) los íconos de los temas son los de la app para lo mismo (`Layers`, `ArrowLeftRight`, `Cross`, `Info`, `Phone`, `MapPin`), no los trazos del dibujo, salvo el de WhatsApp. Lo demás coincide con el CSS medido (tarjetas, 16 y 14 de relleno, círculo de 36, «Quizá ya está aquí», botones de 49, la columna del estudio al píxel).
- Pruebas: `tests/e2e/escribenos.alumna.ts` (cinco por ancho) y las capturas en `capturas-2f.alumna.ts` (390; 1280, 1024 y 1440).
- **Revisión aparte (aprobada, 2026-12-06), arreglos en `f03cb16`:** «Tu paquete» con el paquete terminado lleva a Paquetes, como Tu cuenta (`saldoHint`; en lo demás, a Mis clases; `topicHints` recibe `{ detail, href }`); un tema sin nada dentro va sin botón ni flecha; la página se partió en `EscribenosVista` (`src/components/alumna/escribenos/vista.tsx`) para probar sin contacto (`tests/alumna-escribenos-vista.test.tsx`: sin teléfono, dirección ni WhatsApp no salen «¿Prefieres llamar?» ni la columna); pruebas con la fecha exacta y con el paquete en pausa; `Topic` en vez de un `Pick` igual; el `<img>` con su `eslint-disable` como `not-found.tsx`; Escríbenos sale de «las pantallas que no se redibujaron» de la spec 2A. La línea de arriba de «Tu paquete» ya era recta (`rounded-sm` se quitó antes de `3519132`; las capturas de la revisión eran de antes): capturas sacadas de nuevo. Los textos nuevos de «Tu paquete» van en «Para Fable».
- **Comparación de Fable (medium, 2026-12-06; `research\revisiones\fable-compara-2f-cierre-2026-12-06.md` en luma-docs):** fiel al dibujo; sus tres ajustes en `e657efb` (aquí, 16 px de «Regresar» a la etiqueta). Decisiones del usuario: el primer tema se queda como en la app («Un pago o mi paquete» / «Cobros, recibos, vigencia»; el dibujo decía «Mi paquete»); **un tema sin nada que abrir ya no se enseña** (antes, tarjeta sin flecha); la campana en las páginas hijas, en el renglón de abajo (D-32).
- **La ✕ en el lugar de la campana en las páginas hijas (D-32, decisión del usuario del 2026-12-06; Opus high):** `561a09a` (las de Tu cuenta) y `bd7ae3f` (Tu camino y Todas mis clases). Las principales (las pestañas) siguen con la campana; una hija que es una vuelta hacia atrás lleva una ✕ en su lugar, que regresa a la madre y es la única salida (sin el círculo de «Regresar» a la izquierda). Pieza nueva `src/components/alumna/cerrar-hija.tsx`: `CerrarHija` (liga, 44 px, blanca con la sombra de tarjeta como `.camp`, la ✕ de 16 px y trazo 2 de `.ln .ic`, arena al pasar el cursor, nombre «Regresar a <madre>») y `CabeceraHija` (el renglón de celular de `CabeceraCel`, LÜMA y la ✕; aparte para no cargar la campana); las clases del círculo (`CIRCULO_CAMPANA`) y del renglón (`CABECERA_CEL`) las comparten con la campana. `CuentaCabeza` la lleva en los dos anchos (Mis datos y su esqueleto, Tu salud en celular, Escríbenos, Qué te avisamos en celular); Términos la pone a mano. **Dónde cae:** celular, la misma caja que la campana (x 326, y 16, 44 × 44 a 390); la etiqueta sigue a 84 y el título a 108, como antes. Computadora, al final del renglón del título (`ponCamp`), abajo con él: Escríbenos y Tu camino en la orilla de la columna del centro (r 868 a 1280, como la campana de Mis clases), Todas mis clases en la de la página sin columna (r 1240, como la de Tu cuenta; Tu camino y Todas mis clases quedan con la ✕ justo donde estaba su campana), Mis datos en la orilla de su columna de 560 (r 1036) y Términos al final del renglón de las migas, en la orilla de los 620 px del texto (y 44; su título va debajo de las pestañas). Las migas se quedan. **Casos dudosos:** (1) `/avisos` y `/cuenta/avisos` en computadora son la página de Tus avisos (la bandeja, a donde lleva la campana, con su estado dibujado `avpc-a`): se quedan con la campana; en celular `/cuenta/avisos` (Qué te avisamos) sí es hija y lleva la ✕ a Tu cuenta, y `/avisos` sigue con su ✕ carbón de 40 (`CerrarAvisos`, regresa a donde estaba). (2) Todas mis clases regresa a Tu camino, como ya lo hacían su círculo y su liga. (3) Tu salud: la página de celular regresa a Mis datos; en computadora sigue siendo la ventana dentro de Mis datos, sin cambio. Pruebas: `tests/alumna-cerrar-hija.test.tsx` (la pieza y la cabeza), `tests/e2e/cerrar-hija.alumna.ts` (sin campana, una sola liga para regresar, a la madre y en el lugar de la campana; Congelar con su campana), y al día `camino`, `avisos`, `politicas` y `salud`. Vitest 2588 (+2 `it.fails`), `tsc` y lint sin errores (30 avisos, los de antes); navegador con `E2E_PORT=3102` (`cerrar-hija cuenta datos salud politicas escribenos avisos camino mis-clases congelar casos-2f armazon`): 227 pasan; la única falla fue de la prueba nueva (medía la letra de la etiqueta, a 85, y no su párrafo, a 84), corregida: `cerrar-hija` 4 de 4. **Revisión aparte (Opus, aprobada con arreglos):** Todas mis clases en celular tenía dos salidas (la liga «Tu camino» de las migas y la ✕): las migas quedan solo en computadora, como en Tu camino, y la prueba lo mide; la decisión se renumeró a D-32 (otra sesión ya usaba D-31). Después decidió el usuario: Tus avisos en computadora se queda con campana; y, por recomendación de Fable que pidió aplicar, la ✕ de Tus avisos en celular pasa a la blanca de 44 de las hijas (D-32, punto 5; `campana.tsx`, el origen de `.a-avisos-crece` a 22 px; `avisos.alumna.ts` compara su caja, fondo y sombra con la de Qué te avisamos). Las ✕ de hojas, ventanas y la bandeja de computadora siguen en carbón. Queda para Fable validar la ✕ de Términos en computadora, en el renglón de las migas.

## Pendientes que deja este paquete

**Para el usuario y las dueñas:**

- **Un abogado debe revisar el texto del permiso de salud** antes de la entrega (spec, sección 11). Hoy va el provisional en `textosLegales.permisoSalud`; al cambiarlo, cambiar su versión.
- Los textos de la web (Términos y Privacidad) hablan de un paquete «Ilimitado» y de reservar «por WhatsApp» (spec, sección 11): se revisan en el ajuste, ya sin despliegue.
- «Escríbenos: en qué horario contestan» sigue abierta. Desde la tarea 13, Escríbenos no enseña ningún horario (el dibujo final no lo trae); `loadEscribenos` sigue entregando el de atención.
- **Escríbenos, la foto de la columna** es la fija de la vitrina (`/reservas/estudio-arcos.webp`): cuando la app lea la galería, sale de ahí.
- **Google ligado tras cambiar el correo** (lectura 6): si una alumna que entraba con Google cambia su correo y después crea otra cuenta con su Gmail de antes usando código, tendría dos cuentas. No es un riesgo; si llega a pasar, el panel une o borra la que sobra.

- **`/instalar` (tarea 15):**
  - un iPad nuevo se anuncia como Mac, así que en `/instalar` le sale el QR de computadora («Ábrela en tu celular»);
  - Android dentro de Facebook o Instagram ve los pasos de Android (el dibujo solo tiene el caso de iPhone);
  - falta probar los pasos en un iPhone real (iOS 26) y el botón «Instalar LÜMA» en un Android real.

- **La versión del permiso de salud** (deuda de la tarea 12): se lee al guardar y el texto al pintar; si el panel cambia el texto entre los dos, queda guardada una versión que ella no vio. Se resuelve mandando `permisoSalud.version` con el formulario y comprobándola en `saveHealth` (cambio de servidor con su prueba).

**Para el panel:**

- La pantalla «Textos legales» edita `textosLegales` con `legalTextsSchema`. Al guardar: si cambió el texto de Términos o de Privacidad, `version` nueva; si cambió el del permiso, `permisoSalud.version` nueva. Con su permiso por persona (memoria `luma-permisos`) y su entrada en la bitácora (sin el texto completo).
- La ficha de la alumna y la lista de la coach leen salud **solo** con `getHealth`.
- **Términos repite reglas que son ajustes:** 6 horas para cancelar, 10 minutos de tolerancia, 24 horas de anticipación y las vigencias de 30 y 45 días. Al guardar `reglasReservas` o un tipo de paquete con otro número, el panel avisa: «Términos y condiciones dice otro plazo: revísalo en Textos legales».

**Para la web:**

- `web\src\pages\terminos.astro` y `privacidad.astro` siguen escritos a mano. Para tener una sola fuente, la web puede leer `textosLegales` del endpoint público en cada build (como «Datos del estudio»). Se decide con el usuario; no frena nada.

**Para Fable:**

- **Escríbenos (tarea 13):** el detalle de un tema se parte en dos renglones en vez de cortarse con «…» (`.cf-x .ch` de mas-comp.css; regla «Todo se adapta», DESIGN_RULES §6), y en computadora la cabeza es la de la cuenta, «Cuenta · Escríbenos» sin campana (el dibujo de la tercera vuelta, anterior a esa cabeza, trae solo «Escríbenos» y la campana). Que lo confirme o lo corrija en el dibujo. Además, dos textos nuevos de «Tu paquete» que el dibujo no trae (solo «Vence el 30 de diciembre y te quedan 7»): «Ilimitado, vence el 30 de diciembre» y, sin clases, «Ya no te quedan clases» (este lleva a Paquetes). Y si un tema no trae nada dentro (sin ligas y sin WhatsApp en Datos del estudio), va sin botón ni flecha.
- **Términos en celular (tarea 14):** el dibujo pone el texto de una sección abierta a 2 px del borde de la tarjeta (`.f2-acs .f2-tx{padding:2px 2px 6px}` en `mas-2f.css:94`, sin el relleno de `.ac-i`). Se construyó con 24 px a los lados (`px-6 pb-5`, como «¿No te aparece…?»), decidido por el usuario el 2026-12-04. Que lo confirme o lo corrija en el dibujo.
- **Mis datos (tarea 11):** el celular va sin lada, «998 214 5530», como en Tu cuenta (decidido por el usuario el 2026-12-04); el dibujo traía «+52 998 214 5530».
- **`/instalar` (tarea 15):**
  - un texto nuevo, «No se pudo copiar. La liga es …», que sale solo si fallan las dos formas de copiar;
  - el ícono de 18 px de los botones («Instalar LÜMA», «Copiar la liga») lo pide `.f2-ins .btn .ic` pero su dibujo lo pinta en 16 (la regla no alcanza al botón); se construyó en 18;
  - lo que se abre en «¿No te aparece…?» y «¿No pasa nada al tocarlo?» sigue `.ac-i` de linea.css (14 px, interlínea 1.625, 12 px entre título y texto, 24 abajo; `AYUDA_ABIERTA` en `pon-luma.tsx`). Cambió también la hoja del 2c, que queda más cerca de su dibujo.

**Para el 2d (al unir o al construir su tarea 12):**

- El aviso de «Listo» ya existe en `src/components/alumna/aviso-listo.tsx` (`AvisoListo`, `Aviso`, con la misma API más `centrado`). El 2d no crea `src/components/alumna/mis-clases/aviso-listo.tsx`: importa este (`@/components/alumna/aviso-listo`) en `MisClasesVista`, en el aviso de «cambiaste de clase» y en el de «retiraste tu solicitud». Sus valores siguen el CSS del dibujo, no el plan del 2d: arriba en celular a 14 px (no 16), arriba en computadora a 24 px y 96 px de la derecha (no 32 y 40), la ✕ de 36 px con área de 44, y animaciones propias de 16 px (`a-aviso-sube` y `a-aviso-baja`, no `a-sube`). Su prueba que mide el aviso arriba («`toBeLessThan(200)`») sigue valiendo. En celular va a **20 px de los lados** (`inset-x-5`): el margen de la página de la app (`px-5` del armazón), que es lo que significa `var(--l-m)` en el dibujo (allí vale 24; esa diferencia de toda la app se le plantea al usuario aparte). Un valor más salió del CSS al construir (2026-12-05): la palomita lleva el trazo de 2 de `.ln .ic` (el de Lucide, no 1.8). El código entra con un solo commit (solo `aviso-listo.tsx`, `alumna.css` y `tests/e2e/alumna-helpers.ts`), para traerlo con `git cherry-pick`: el vigente es **`196bd5c`**.
- **El 2d ya trajo la versión vieja.** `reservas-2d` hizo cherry-pick de `5fe35ac` (el primer commit, con `inset-x-6` y un comentario que cita `estado.json`), que quedó allí como `93226aa`. Lo vigente es `196bd5c`. Para ponerse al día: en `src/components/alumna/aviso-listo.tsx`, cambiar `inset-x-6` por `inset-x-5` y el comentario de esas líneas, para que quede igual al de `196bd5c`. También se puede traer `196bd5c` y resolver el choque add/add quedándose con la versión del 2f. `alumna.css` y `tests/e2e/alumna-helpers.ts` son idénticos en los dos y no chocan.
- **Sus pruebas buscan el aviso por `[data-aviso]`, no por `getByRole('status')`.** El contenedor `role="status"` es `absolute` y mide 0×0 (su hijo es `fixed`), así que para Playwright no es visible. Las pruebas del plan del 2d que hacen `expect(page.getByRole('status').filter({ hasText: … })).toBeVisible()` (cerca de sus líneas 9258 y 9360: «Listo: ahora tienes el lugar…» y «Cancelaste tu clase del…») comprueban la visibilidad con `page.locator('[data-aviso]').filter({ hasText: … })` o con `getByText`. `getByRole('button', { name: 'Cerrar el aviso' })` sí sirve. La pieza no cambia: el contenedor es `absolute` para que VoiceOver conserve el `role="status"`.

**Para el 2f-cierre:**

- «Elegir qué me avisan» (`/cuenta/avisos`) con su renglón. (Hecho en la tarea 19 del 2e-avisos.) («Pon LÜMA en tu inicio» ya lo trae la tarea 15, escondido con CSS si la app está instalada.)
- El repaso de fidelidad y las transiciones de vista.

**Para el 3:**

- «Tus recibos» en `topicHints('paquete', …)` y «Pagos y recibos» en `MENU`.

**Al unir con otras ramas (choques esperados, sin lógica):**

- `scripts/vista-correos.ts` y `src/lib/email/templates.ts` (el 2e-avisos también agrega correos): conservar los de las dos.
- `src/lib/alumna/menu.ts` (`MENU`): conservar los renglones de todas.
- `src/lib/alumna/code-limit.ts`: el 2c sube el tope por IP con el código fijo; `createEmailChangeLimiter` usa `createCodeLimiter()` y toma lo que deje el 2c.
- `src/lib/alumna/estudio.ts` y `tests/alumna-estudio.test.ts` son **del 2c**; los del 2f son `contacto.ts` y `alumna-contacto.test.ts`. No deben chocar.

**Lo que dejaron la comparación y los casos de Fable (2026-12-05).** Informes en `luma\research\revisiones\fidelidad-2f-cuenta-2026-12-05.md` y `casos-2f-cuenta-2026-12-05.md` (luma-docs `e54a03b`). Arreglado con el OK del usuario en `efb7d77` (la cuenta atrás sigue tras un código equivocado), `5896a7a`, `415920a` y `df63fd9` (tanda 1: correo largo, el «Listo» viejo, el aviso que se va solo, el foco, la otra pestaña, `codesPerIp()` y la frase al correo de antes) y `f388bc0`, `c207323` y `10b93bf` (tanda 2: el error de Tu salud sobre el pie, «sin internet» a la izquierda, QR, `/instalar`, la casilla de 44 px con su aro, el ícono del error arriba, el celular de emergencia sin «+52» y los respaldos en Privacidad). Cada tanda, revisada aparte. Al unir:

- **`field.tsx` y `button-error.tsx` chocan con `reservas-2`** (la H15 llegó en `e342a6d` allá y en `e86e832` aquí): quedarse **entera con la versión del 2f**, que contiene la de `reservas-2` más el `className` opcional y el ícono arriba a 6 px (`.campo-m`). Un error de un renglón queda 2 px más a la izquierda en toda la app.
- **`AvisoListo` se va solo a los 6 s** (pausa con el cursor o el foco dentro) y entiende correos en el texto (`conCorreos`), con las mismas props. En Mis clases conviene repetir los casos 24 y 28 de Fable: allí abrir «Tu clase» no quita el aviso.
- **`jsqr`** es dependencia nueva de desarrollo: si choca `pnpm-lock.yaml`, correr `pnpm install`.
- **Textos legales:** `seedLegalTexts` no pisa una fila ya guardada; una base con `textosLegales` no recibe el párrafo de los respaldos ni la versión `2026-12` hasta editarlo desde el panel. La página `privacidad.astro` de la web (otro repo) sigue con el texto viejo. Si alguna vez se saca un respaldo a mano con datos de salud reales, borrarlo pasado un tiempo, o la frase deja de ser cierta.
- **Pruebas que dependen del día:** `horario.alumna.ts:22` y `reservar.alumna.ts:42` (del 2c) fallan en sábado, porque la tira empieza en el siguiente día con clases. No vienen del 2f.
- **Para el dibujo** (Fable): lo de «Corregir el dibujo» del informe de fidelidad.
- **Mis datos manda lo de salud al navegador en cada visita** (revisión de la tarea 16, M3): `cuenta/datos/page.tsx` llama a `loadTuSalud` también en celular, donde la ventana de Tu salud no se abre. Son sus datos con su sesión (no es fuga), pero es más de lo necesario; se puede cargar solo en computadora o al abrir la ventana.
