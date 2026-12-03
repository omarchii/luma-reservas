# Reservas 2f-cuenta (Mis datos, Tu salud, Escríbenos, Políticas e instalar): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar hecho en el servidor todo lo de la cuenta de la alumna (cambiar sus datos y su correo, Tu salud con «Borrar mis datos de salud», Escríbenos con el WhatsApp del estudio, los textos legales como ajuste editable) y, cuando Fable entregue sus dibujos, ponerle pantalla a cada cosa.

**Architecture:** Las reglas viven en `src/lib/alumna/` (salud, datos, cambio de correo, Escríbenos, Políticas) y en `src/lib/legal/` (los textos legales, que también usará el panel). Todo lo del estudio (teléfono, WhatsApp, correo, ciudad y horario) se lee de «Datos del estudio» (`setting`), nunca se escribe en el código. Los textos legales son un ajuste nuevo, `textosLegales`, con su esquema propio, como `reglasReservas`. El cambio de correo usa el plugin de códigos de Better Auth llamado desde acciones de servidor (con su límite y su aviso al correo de antes); sus rutas siguen apagadas por fuera. Las pantallas van al final, una tarea cada una, y esperan los dibujos de Fable.

**Tech Stack:** Next.js 16 (acciones de servidor), Better Auth 1.7.25 (plugin `emailOTP` con `changeEmail`), Drizzle (PGlite en pruebas), Zod 4, Vitest y Playwright. Sin dependencias nuevas, salvo `qrcode` en la tarea 15b (el QR de «LÜMA en tu celular» en Tu cuenta de computadora: decidido por el usuario el 2026-12-02; el 2026-12-01 había quedado fuera).

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, cambiada el 2026-12-01: «Decisiones del usuario», 2 («Cuentas de alumna»: cambiar el correo), 3 (`student_health` y `textosLegales`), 5 («Avisos y cuenta»), 6, 8, 9, 10 (paquete 2f) y 11.

**Plan del 2b** (`docs/superpowers/plans/2026-11-25-reservas-2b-entrar-y-armazon.md`): «Avance de la ejecución», «Nombres que usan los paquetes siguientes» y «Pendientes que deja este paquete», sobre todo lo decidido el 2026-12-01 para Tu salud.

**Qué mitad es.** Es la mitad «cuenta» del 2f (`..\..\RUTA-EJECUCION-2.md`, «Qué es cada mitad»). **No entran** «Elegir qué me avisan» (necesita el 2e-avisos, **C7**) ni el repaso de fidelidad de todas las pantallas (**C8**): son del 2f-cierre.

**Modelos** (tabla de las reglas del proyecto): tareas 1, 4, 5 y 7 (salud, cuentas y el permiso) con Opus en high; tareas 2, 3, 6, 8 y 9 con Sonnet en medium; la revisión contra el plan, con Opus en high en un agente aparte; las pantallas (11 a 15), con Sonnet en medium sobre el dibujo de Fable.

**Revisión en agente aparte (2026-12-01):** informe en `..\..\research\revisiones\plan-2f-cuenta-2026-12-01.md` (carpeta `luma`): 2 bloquean, 8 conviene arreglar y 12 menores. **Corregido el mismo día con las respuestas del usuario** (al final del informe, «Lo que decidió el usuario»): Términos y privacidad solo se abre desde Entrar (sin sesión) y desde el menú, y Conócete ya no lleva liga; lo del contacto se llama `contacto.ts`; Términos y Escríbenos fuera del menú de computadora; el cambio de correo con tope por alumna y el código enviado en segundo plano; sin QR. Listo para ejecutar las tareas 1 a 10.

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
- **Pruebas de navegador** (solo tareas 11 a 16): usan el puerto 3100 y una sola sesión las corre a la vez. **Antes de correrlas, avisar al usuario** (regla de `..\..\RUTA-EJECUCION-2.md`). Se corren con `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora <archivo>`.
- **Datos del estudio** (teléfono, WhatsApp, correo, dirección, horario de atención): siempre de los ajustes, con `loadStudioContact` (tarea 6, `src/lib/alumna/contacto.ts`). Ningún dato de contacto escrito en el código ni dentro de los textos legales (lo cuida una prueba de la tarea 7).
- **Datos de salud:** nunca van a la bitácora ni al registro del servidor (`console.*`), tampoco dentro de un error. Las acciones que tocan datos suyos llevan `{ sensitive: true }` (lo cuida una prueba de `tests/write-guard.test.ts`, tarea 1). Solo `src/lib/alumna/health.ts` lee la tabla `student_health` (lo cuida otra prueba de la tarea 1; ningún otro archivo de `src` la nombra, ni en un comentario).
- **Correos:** la alumna nunca ve un correo de otra persona ni se le dice si un correo ya tiene cuenta (salvo con un código válido, como hace Better Auth).
- **Textos:** se copian del diseño tal cual. Los de error, en tú y sin palabras técnicas. Los textos nuevos de este plan (correos del cambio de correo, errores) van a `PENDIENTES-FABLE.md` para que Fable los revise.
- **Migraciones:** este paquete **no crea tablas ni columnas**: usa `student`, `student_health` y `setting` como las dejó el 2b. Si una pantalla llegara a necesitar una columna, se agrega en el esquema de Drizzle y la migración se genera al ejecutar con `P db:generate --name=reservas-2f` (sin número a mano; ver «Si choca una migración»).

## Antes de empezar

- [x] **C4** cumplido (2026-12-01, `ea14249`).
- [x] `reservas-2` traída el 2026-12-01 (`cd36a60`). Al empezar, `git merge reservas-2` otra vez por si se unió algo después (quizá el 2c, el 2d o el 2e-avisos).
- [x] Plan revisado contra lo que quedó del 2b (informe del 2026-12-01): cada nombre de la tabla existe con esa forma. Si se unió algo después, volver a correr las búsquedas; si algo cambió de nombre o de forma, corregir el plan antes de empezar y decírselo al usuario.
- [ ] *(No aplicó: al hacer las tareas 1 a 10 el 2c no estaba unido.)* **Si el 2c ya está unido:** confirmar que su archivo `src/lib/alumna/estudio.ts` (`loadEstudio`) existe y que este plan no lo toca (lo del 2f va en `contacto.ts`).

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

- [ ] *(No aplica a las tareas 1 a 10.)* Revisar si Fable ya entregó dibujos de `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md` (Mis datos, cambiar el correo, Tu salud, Escríbenos, Políticas). Solo importan a las tareas 11 a 15.
- [x] `P install --frozen-lockfile`
- [x] Si no existe, `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [x] `P test tests/alumna-health.test.ts tests/alumna-auth.test.ts tests/alumna-profile.test.ts` → pasan. Es la señal de que el 2b está.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`). El 2f-cuenta no tiene punto de control propio: es parte de **C8** (todo unido, para el repaso de fidelidad).

| Cuándo | Qué se le dice |
|---|---|
| La tarea 10 terminó con todo en verde y el servidor del 2f-cuenta está unido a `reservas-2` (en local) | El servidor de la cuenta está listo: el panel ya puede leer la salud con `getHealth` y editar los textos legales sobre `textosLegales`. Las pantallas (11 a 15) esperan a Fable. Anotarlo en la ruta, en «Después de C4» y en la tabla «Ramas y worktrees». |
| Las tareas 11 a 16 terminaron y están unidas | El 2f-cuenta está completo. Falta el 2f-cierre: «Elegir qué me avisan» (**C7**) y la fidelidad (**C8**). |

**Si choca una migración** al unir: este paquete no crea ninguna. Si una pantalla agregó una, borrar `drizzle/<número>_reservas-2f.sql` y su `meta/<número>_snapshot.json`, quitar su entrada de `drizzle/meta/_journal.json`, traer `reservas-2` y volver a correr `P db:generate --name=reservas-2f`.

**Orden de las tareas.** 1 a 9 son del servidor. 1, 2, 3 y 6 se pueden hacer a la vez, cada una en un worktree propio (`r-2f-<algo>`) que se une al terminar: en el mismo worktree, `tsc` y las pruebas de un agente ven los archivos a medias del otro. Después van en fila: 4 (después de la 3), 5, 7 (después de la 1 y la 2: toca `health.ts` y `profile.ts`), 8 y 9 (la 9 agrega a `src/lib/alumna/fechas.ts`, que crea la 2; las dos usan `contacto.ts` de la 6). La 9b es aparte y chica (toca Entrar); usa el puerto 3100. La 10 cierra el servidor y lo une. De la 11 a la 16, en fila (puerto 3100) y cada una con su dibujo de Fable.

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
| **Pendiente de Fable:** Mis datos, cambiar el correo y «Cerrar en todos mis dispositivos» | 11 |
| **Pendiente de Fable:** Tu salud y «Borrar mis datos de salud» | 12 |
| **Pendiente de Fable:** Escríbenos | 13 |
| **Pendiente de Fable:** Términos y privacidad | 14 |
| **Pendiente de Fable:** Pon LÜMA en tu inicio (la página es solo de celular; en computadora va la tarjeta con QR de la 15b) | 15 |
| **Tu cuenta, rediseñada** (mosaico en computadora, tu paquete con fichas, tarjeta «LÜMA en tu celular» con QR). **Dibujo cerrado** (`ELECCIONES-3` y `ELECCIONES-4`): se puede construir sin esperar a Fable | 15b |
| README, revisión completa y unir | 16 |

**No entra en el 2f-cuenta:**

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

---

## Nombres que deja este paquete

Lo que el 2f-cierre, el panel y el 3 toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `getHealth()` (con el permiso retirado no da lesión ni embarazo), `withdrawHealth()` (devuelve `boolean`: `false` si no había fila) | `src/lib/alumna/health.ts` | **La única lectura de salud.** El panel (ficha de la alumna, lista de la coach) la usa; no lee `student_health` directo. |
| `updateProfile()`, `profileChangeSchema` | `src/lib/alumna/profile.ts` | Mis datos › «Cambiar». |
| `birthdayLabel()`, `weekdayDateLabel()`, `MESES` | `src/lib/alumna/fechas.ts` | Fechas en palabras que no había: «14 de marzo», «martes 8 de diciembre». La fecha completa usa `longDate` de `src/lib/dates.ts`. |
| `requestEmailChange()`, `confirmEmailChange()`, `createEmailChangeLimiter()`, `emailChangeLimiter`, tipo `EmailChangeLimiter`, `SAME_EMAIL`, `EMAIL_TAKEN`, `CODES_PER_STUDENT` | `src/lib/alumna/email-change.ts` | Cambiar el correo. |
| `emailChangeCodeEmail()`; `emailChangedEmail()` con `donde: 'app'` (`donde` es opcional: si no llega, vale `'panel'`) | `src/lib/email/templates.ts` | Los dos correos del cambio de correo (el aviso al de antes es el mismo del panel, con «la app de LÜMA»). |
| `clientIpFrom(headers)` | `src/lib/client-ip.ts` | La IP desde una acción de servidor (sin `Request`). |
| `CODE_NOT_ARRIVED` | `src/lib/alumna/auth-messages.ts` | «¿No te llega? Búscalo en Spam o en Promociones.»: Entrar (tarea 9b) y cambiar el correo (tarea 11). |
| `loadStudioContact()`, `studioContactFrom()`, `whatsappLink()`, tipo `StudioContact` | `src/lib/alumna/contacto.ts` (no `estudio.ts`: ese es del 2c) | Teléfono, WhatsApp, correo, ciudad y horario del estudio, de los ajustes. **El 2f-cierre y el 3** los usan donde haga falta el contacto. |
| `legalTextsSchema`, `legalDocumentSchema`, `legalBlockSchema`, `LEGAL_TEXTS_KEY` (`'textosLegales'`), `DEFAULT_LEGAL_TEXTS`, `getLegalTexts()`, `seedLegalTexts()`, tipos `LegalTexts`, `LegalDocument`, `LegalBlock` | `src/lib/legal/texts.ts` | Los textos legales. **El panel** los edita con este esquema. |
| `LEGAL_TEXTS_START` | `src/lib/legal/seed.ts` | Los textos de arranque (los de la web y el permiso de hoy), antes de pasar por el esquema. |
| `loadPoliticas()`, `politicasTab()`, tipos `PoliticasTab`, `PoliticaDoc` | `src/lib/alumna/politicas.ts` | Lo que lee la página de Términos y privacidad. |
| `TOPICS`, `topicMessage()`, `topicHints()`, `loadEscribenos()`, tipos `TopicId`, `Topic`, `TopicHint`, `MessageContext`, `Escribenos` (lo que devuelve `loadEscribenos`) | `src/lib/alumna/escribenos.ts` | Escríbenos. **El 3** agrega «Tus recibos» a `topicHints`. |
| `withdrawHealthAction`, `updateProfileAction`, `requestEmailChangeAction`, `confirmEmailChangeAction` | `src/app/alumna/_acciones/` | Las acciones de servidor. |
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
| `src/lib/alumna/auth-messages.ts`, `src/app/alumna/entrar/code-step.tsx` | `CODE_NOT_ARRIVED`: la ayuda si el código no llega, en Entrar (tarea 9b) y en cambiar el correo (tarea 11). |
| `src/app/alumna/_acciones/salud.ts`, `perfil.ts`, `correo.ts` | Acciones de servidor (`correo.ts` es nuevo). |
| `src/lib/alumna/menu.ts` | Los renglones de Mis datos, Escríbenos, Términos y privacidad e instalar (tareas 11, 13, 14 y 15); solo el de instalar con `desktop: false` (desde la cuarta vuelta, 2026-12-02, `desktopMenu()` arma las tarjetas del mosaico de Tu cuenta y el dibujo pone ahí Escríbenos y Términos). |
| `src/app/alumna/(app)/cuenta/datos/`, `salud/`, `escribenos/`, `politicas/`, `instalar/` | Las pantallas (tareas 11 a 15). |
| `tests/alumna-health.test.ts`, `alumna-profile.test.ts`, `alumna-fechas.test.ts`, `email-codigo.test.ts`, `alumna-auth.test.ts`, `alumna-email-change.test.ts`, `client-ip.test.ts`, `alumna-contacto.test.ts`, `legal-texts.test.ts`, `write-guard.test.ts`, `alumna-politicas.test.ts`, `alumna-escribenos.test.ts` | Pruebas de lógica. |
| `tests/e2e/datos.alumna.ts`, `salud.alumna.ts`, `escribenos.alumna.ts`, `politicas.alumna.ts`, `instalar.alumna.ts` | Pruebas de navegador (tareas 11 a 15). |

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

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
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

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`, `P exec tsc --noEmit` y `P lint`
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

- [x] **Step 5: Unir a `reservas-2` (en local).** *(Hecho el 2026-12-01 con el OK del usuario en su prompt: `4822719`, `--no-ff`, en `lumaeservas`.)* `git checkout reservas-2` no se hace aquí (otra carpeta lo tiene): correr otra vez el Step 1 y después, en la carpeta donde esté `reservas-2`, unir `reservas-2f` **solo si el usuario lo aprueba** en ese momento. Si no hay carpeta con `reservas-2` libre, avisar al usuario y dejarlo para la tarea 16. Nada se sube ni va a `main`.

- [x] **Step 6: Anotar.** *(Hecho: luma-docs `79f3ef0`.)* En `..\..\RUTA-EJECUCION-2.md`, en «Después de C4» y en la tabla «Ramas y worktrees», anotar: «Servidor del 2f-cuenta hecho (fecha, commit); las pantallas esperan a Fable». Commit en `luma-docs` (la carpeta `luma`) solo de ese archivo.

---

### Task 11: Mis datos, cambiar el correo y «Cerrar en todos mis dispositivos» — **pendiente de Fable**

**No se programa sin su dibujo.** Mis datos y cambiar el correo no están redibujados con la línea (spec, «De dónde sale»). Referencia de contenido: `datos9` y `cod10` (hoja) en `cel2`, `datos` y `datos-cod` en `app` (prototipos del 24 de noviembre). Lo del servidor ya está (tareas 2, 4 y 5).

Contenido (spec, sección 5; lecturas 3 y 13):
- Cada dato con «Cambiar»: nombre y apellido, celular (con lada, como Tus datos: `APhoneField`), cumpleaños (`birthdayLabel`) y correo. Cada «Cambiar» abre la hoja (celular) o la ventana (computadora) con su campo; guarda con `updateProfileAction` (o el cambio de correo). Los errores, junto al campo (`field` del `ActionResult`).
- Correo: «Cambiar» pide el nuevo (`requestEmailChangeAction`) y luego el código (`ACodeInput`, `confirmEmailChangeAction`), con `CODE_NOT_ARRIVED` debajo, como en Entrar (tarea 9b); hasta confirmarlo, Mis datos sigue enseñando el de antes.
- El recuadro «Tu salud» con la fecha del permiso a la vista (`getHealth(...).consentAt` con `longDateShort` de `src/lib/dates.ts`) y «Actualizar» a `/cuenta/salud`. Sin permiso: lo dice y ofrece llenarlo.
- Al final, «Cerrar en todos mis dispositivos» como botón de contorno: `alumnaAuthClient.revokeSessions()` y luego `window.location.replace('/entrar')`, como «Cerrar sesión» del 2b (así «atrás» no regresa a la cuenta).

**Files:**
- Create: `src/app/alumna/(app)/cuenta/datos/page.tsx` y sus piezas de cliente en la misma carpeta (según el dibujo)
- Modify: `src/lib/alumna/menu.ts` (renglón «Mis datos»)
- Modify: `tests/e2e/alumna-helpers.ts` (mover ahí `cuentaNueva` y `llenarDatos` de `entrar.alumna.ts`, y agregar `alumnaLista`)
- Test: `tests/e2e/datos.alumna.ts`

- [ ] **Step 1: ¿Ya está el dibujo?** Buscar en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\` y en `PENDIENTES-FABLE.md` el dibujo de Mis datos y del cambio de correo (celular y computadora). Si no está, decírselo al usuario y no seguir sin su respuesta.

- [ ] **Step 2: Un ayudante para alumnas propias.** En `tests/e2e/alumna-helpers.ts`, mover `cuentaNueva` y `llenarDatos` desde `tests/e2e/entrar.alumna.ts` (exportadas, sin cambiarlas; `entrar.alumna.ts` las importa de aquí) y agregar:

```ts
/** Una alumna nueva con sus datos y sin Conócete, ya en la app. Para las pruebas que cambian sus datos (no tocan a Sofía). */
export async function alumnaLista(page: Page, nombre: string): Promise<string> {
  const hoja = await cuentaNueva(page, nombre);
  await llenarDatos(hoja);
  await hoja.getByRole('button', { name: 'Ahora no, se lo digo a mi coach' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return correoDe(page, nombre);
}
```

(Agregar a la importación de `@playwright/test` el tipo `Locator`.)

- [ ] **Step 3: Las pruebas de navegador, que fallan.** Crear `tests/e2e/datos.alumna.ts` con lo que pide el contenido; los nombres de botones y títulos salen del dibujo:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, CODIGO, alumnaLista, correoDe, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Mis datos, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('enseña sus datos, su cumpleaños y su salud', async ({ page }) => {
    await visit(page, '/cuenta/datos');
    await expect(page.getByRole('heading', { level: 1, name: 'Mis datos' })).toBeVisible();
    await expect(page.getByText('sofia@prueba.mx')).toBeVisible();
    await expect(page.getByText('+52 998 214 5530')).toBeVisible();
    await expect(page.getByText('14 de marzo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

// Una sola alumna nueva por ancho para todo lo que cambia datos: cada cuenta nueva entra con código, y Better Auth
// deja 20 por minuto por IP (el 2b ya usa unas 15). El orden importa: cerrar en todos va al final.
test('Mis datos con una alumna propia: celular, correo y cerrar en todos mis dispositivos', async ({ page }) => {
  const antes = await alumnaLista(page, 'datos');

  await test.step('cambia su celular', async () => {
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: /Cambiar.*celular/i }).click();
    await page.getByLabel('Celular', { exact: true }).fill('9983102244');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('+52 998 310 2244')).toBeVisible();
  });

  await test.step('cambia su correo con el código; hasta confirmarlo sigue el de antes', async () => {
    const nuevo = correoDe(page, 'datos-nuevo');
    await page.getByRole('button', { name: /Cambiar.*correo/i }).click();
    await page.getByLabel('Tu correo nuevo').fill(nuevo);
    await page.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(page.getByText(antes)).toBeVisible();
    await page.getByLabel('Tu código de 6 números').fill(CODIGO);
    await expect(page.getByText(nuevo)).toBeVisible();
    await revisarAccesibilidad(page);
  });

  await test.step('«Cerrar en todos mis dispositivos» la saca, la manda a Entrar y «atrás» no regresa', async () => {
    await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/cuenta\/datos$/);
    await visit(page, '/cuenta/datos');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
```

Si aun así salen 429 al correr todas las pruebas de navegador, agregar la variable solo de pruebas que dice `..\..\RUTA-EJECUCION-2.md` para subir ese límite en `alumna-preparar`, y decírselo al usuario.

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora datos`
Expected: FAIL (`/cuenta/datos` da 404).

- [ ] **Step 4: La página.** Crear `src/app/alumna/(app)/cuenta/datos/page.tsx`: un componente de servidor que llama `requireAlumna()`, lee `getHealth(db, alumna.id)`, y pasa a la pieza de cliente los datos ya en palabras (`birthdayLabel(alumna.birthDate)`, `longDateShort(health.consentAt)`). Las piezas de cliente usan `updateProfileAction`, `requestEmailChangeAction`, `confirmEmailChangeAction` y `alumnaAuthClient.revokeSessions()`, con las piezas de la línea (`AButton`, `AField`, `APhoneField`, `ACodeInput`, `ASheet`, `ANotice`) y `router.refresh()` al guardar. La forma (hoja o ventana, tarjetas, orden) es la del dibujo de Fable.

- [ ] **Step 5: El renglón del menú.** En `src/lib/alumna/menu.ts`, agregar `User` ya importado y, en `MENU`:

```ts
export const MENU: MenuItem[] = [
  { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo, tu teléfono y tu salud', icon: User, order: 10 },
];
```

(Si el 2e ya agregó su renglón «Avisos», conservarlo.)

- [ ] **Step 6: Correr, mirar y commit.**

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora datos entrar cuenta`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar a 390 y 1440 px contra el dibujo.

```bash
git add "src/app/alumna/(app)/cuenta/datos" src/lib/alumna/menu.ts tests/e2e/alumna-helpers.ts tests/e2e/entrar.alumna.ts tests/e2e/datos.alumna.ts
git commit -m "Alumnas: Mis datos, cambiar el correo y cerrar en todos mis dispositivos, como lo dibujó Fable"
```

---

### Task 12: Tu salud y «Borrar mis datos de salud» — **pendiente de Fable**

**No se programa sin su dibujo.** Referencia de contenido: `salud` y `datos9-borra` (`cel2`); en computadora, el recuadro «Tu salud» de `datos` con «Actualizar» y `datos-borra` (`app`). Lo del servidor ya está (tareas 1 y 7).

Contenido (spec, sección 5): los mismos campos de Conócete con lo guardado (`ConoceteForm` con `initial={getHealth(...)}` y `consentText` de `getLegalTexts`); guarda con `saveHealthAction` (el permiso se confirma cada vez: la casilla empieza sin marcar). «Borrar mis datos de salud» pregunta antes y llama `withdrawHealthAction`; después, lesión y embarazo salen sin marcar, el contacto de emergencia sigue y el permiso dice que no está.

**Files:**
- Create: `src/app/alumna/(app)/cuenta/salud/page.tsx` y su pieza de cliente
- Test: `tests/e2e/salud.alumna.ts`

- [ ] **Step 1: ¿Ya está el dibujo?** Como la tarea 11. Si no está, decírselo al usuario y no seguir.

- [ ] **Step 2: Las pruebas de navegador, que fallan.** Crear `tests/e2e/salud.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { alumnaLista, revisarAccesibilidad, visit } from './alumna-helpers';

test('Tu salud: guardar, ver lo guardado y borrarlo', async ({ page }) => {
  await alumnaLista(page, 'salud');
  await visit(page, '/cuenta/salud');
  await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
  await revisarAccesibilidad(page);

  const lesion = page.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
  await lesion.getByRole('button', { name: 'Sí' }).click();
  await page.getByLabel('Cuéntanos cuál').fill('Rodilla derecha');
  await page.getByLabel('Su nombre').fill('Laura Martínez');
  await page.getByText(/Acepto que LÜMA guarde estos datos de salud/).click();
  await page.getByRole('button', { name: 'Guardar' }).click();

  await visit(page, '/cuenta/salud');
  await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');

  await page.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Borrar/ }).click();
  await visit(page, '/cuenta/salud');
  await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'false');
  await expect(lesion.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Su nombre')).toHaveValue('Laura Martínez');
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora salud`
Expected: FAIL (`/cuenta/salud` da 404).

- [ ] **Step 3: La página.** `src/app/alumna/(app)/cuenta/salud/page.tsx`: `requireAlumna()`, `getHealth(db, alumna.id)` y `(await getLegalTexts(db)).permisoSalud.texto`, a la pieza de cliente con `ConoceteForm` y los botones del dibujo. La pregunta antes de borrar, con `ASheet` (sin cajas de color). En computadora, según el dibujo: página propia o el recuadro de Mis datos con «Actualizar».

- [ ] **Step 4: Correr, mirar y commit.**

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora salud datos`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar a 390 y 1440 px contra el dibujo.

```bash
git add "src/app/alumna/(app)/cuenta/salud" tests/e2e/salud.alumna.ts
git commit -m "Alumnas: Tu salud y borrar mis datos de salud, como lo dibujó Fable"
```

---

### Task 13: Escríbenos — **pendiente de Fable**

**No se programa sin su dibujo.** Está en la primera pasada de pantallas compartidas (`PENDIENTES-FABLE.md`, por «Tus recibos» del 3). Referencia de contenido: `escribe` y `escribe-tema` (`cel2`, `c10.js`) y `ayuda` (`app`). En celular, la entrada a Escríbenos en Tu cuenta es una tarjeta aparte («Por WhatsApp, …», `c11.js`), no un renglón: lo decide el dibujo. Lo del servidor ya está (tareas 6 y 9).

**Files:**
- Create: `src/app/alumna/(app)/cuenta/escribenos/page.tsx` y su pieza de cliente
- Modify: `src/lib/alumna/menu.ts` (renglón «Escríbenos», si el dibujo lo pone en la lista)
- Test: `tests/e2e/escribenos.alumna.ts`

- [ ] **Step 1: ¿Ya está el dibujo?** Como la tarea 11.

- [ ] **Step 2: Las pruebas de navegador, que fallan.** Crear `tests/e2e/escribenos.alumna.ts`:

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

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora escribenos`
Expected: FAIL (`/cuenta/escribenos` da 404).

- [ ] **Step 3: La página.** `src/app/alumna/(app)/cuenta/escribenos/page.tsx`: `requireAlumna()` y `loadEscribenos(db, alumna, new Date(), extra)`. **Si el 2c ya está unido**, `extra.paquete` sale de su saldo: `const t = saldoTexto(await loadSaldo(db, alumna.id, new Date()));` y `extra = { paquete: \`${t.big} ${t.title} · ${t.sub}\` }` (o la forma que pida el dibujo); si no, sin `extra`. Cada tema abre en su lugar (`aria-expanded`), con sus ligas y el botón de WhatsApp (`<a href={topic.whatsappUrl} target="_blank" rel="noreferrer">`; si es `null`, no sale). El teléfono (`telefono.url`) y el horario (`horario`) al lado. Íconos por `id` (lucide: `CreditCard`, `Repeat`, `HeartPulse`, `MessageCircle`), salvo que el dibujo diga otros.

- [ ] **Step 4: El renglón o la tarjeta.** Si el dibujo lo pone en la lista del menú, en `MENU`: `{ id: 'escribenos', group: 'ayuda', href: '/cuenta/escribenos', title: 'Escríbenos', detail: 'Dudas de una reserva, un pago o tu paquete', icon: MessageCircle, order: 10 }` (importar `MessageCircle`), **sin `desktop: false`**: desde la cuarta vuelta (2026-12-02) el menú de computadora lleva solo las cuatro secciones y `desktopMenu()` arma las tarjetas del mosaico de Tu cuenta (tarea 15b), donde el dibujo pone Escríbenos.

- [ ] **Step 5: Correr, mirar y commit.**

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora escribenos cuenta`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar a 390 y 1440 px contra el dibujo.

```bash
git add "src/app/alumna/(app)/cuenta" src/lib/alumna/menu.ts tests/e2e/escribenos.alumna.ts
git commit -m "Alumnas: Escríbenos, como lo dibujó Fable"
```

---

### Task 14: Términos y privacidad — **pendiente de Fable**

**No se programa sin su dibujo.** Referencia de contenido: `pol11` y `pol11-priv` (`cel2`, `c11.js`) y `pol` (`app`): los textos de la web en página propia, con pestañas cortas y cada título en un renglón. Lo del servidor ya está (tareas 7 y 8). **Abre también sin cuenta** (corrección 2): se llega desde Entrar, antes de que haya sesión, y con cuenta desde el menú. **Conócete ya no lleva liga** al Aviso de privacidad: si la llevara, con la sesión a medias el layout de `(app)` la mandaría de regreso a Entrar.

**Files:**
- Create: `src/app/alumna/(app)/cuenta/politicas/page.tsx`
- Modify: `src/lib/alumna/legal.ts` (`TERMS_URL` y `PRIVACY_URL` a la página propia)
- Modify: `src/components/alumna/conocete-form.tsx` (sale la liga «Aviso de privacidad»)
- Modify: `src/lib/alumna/menu.ts` (renglón «Términos y privacidad», sin computadora)
- Test: `tests/e2e/politicas.alumna.ts`

- [ ] **Step 1: ¿Ya está el dibujo?** Como la tarea 11.

- [ ] **Step 2: Las pruebas de navegador, que fallan.** Crear `tests/e2e/politicas.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, cuentaNueva, esComputadora, llenarDatos, revisarAccesibilidad, visit } from './alumna-helpers';

test('sin cuenta: se lee desde Entrar, con sus dos pestañas y el contacto del estudio', async ({ page }) => {
  await visit(page, '/entrar');
  // La liga abre otra pestaña (así no pierde Entrar): se revisa en la nueva.
  const [pol] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('link', { name: 'Términos' }).click()]);
  await pol.waitForLoadState();
  await expect(pol).toHaveURL(/\/cuenta\/politicas$/);
  await expect(pol.getByRole('heading', { name: 'Reservaciones' })).toBeVisible();
  await expect(pol.getByText('Última actualización: 31 de octubre de 2026')).toBeVisible();
  await revisarAccesibilidad(pol);

  await pol.getByRole('link', { name: /Privacidad/ }).click();
  await expect(pol).toHaveURL(/\?ver=privacidad$/);
  await expect(pol.getByRole('heading', { name: 'Tus Derechos' })).toBeVisible();
  await expect(pol.getByText('lumapilates.cun@gmail.com')).toBeVisible();
});

test('Conócete ya no lleva liga a privacidad: nada de la primera vez abre una página con la sesión a medias', async ({ page }) => {
  const hoja = await cuentaNueva(page, 'politicas');
  await llenarDatos(hoja);
  await expect(hoja.getByText(/Acepto que LÜMA guarde estos datos de salud/)).toBeVisible();
  await expect(hoja.getByRole('link', { name: /privacidad/i })).toHaveCount(0);
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('está en el menú de la cuenta', async ({ page }) => {
    // En los dos anchos: renglón en celular, tarjeta del mosaico en computadora (tarea 15b). Las dos copias están en el DOM.
    await visit(page, '/cuenta');
    await page.getByRole('link', { name: /Términos y privacidad/ }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas$/);
    await revisarAccesibilidad(page);
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora politicas`
Expected: FAIL.

- [ ] **Step 3: La página.** `src/app/alumna/(app)/cuenta/politicas/page.tsx` **no** llama `requireAlumna()` (abre sin cuenta; el layout `(app)` ya la deja sin armazón si no hay sesión). Recibe `searchParams.ver`, lo pasa por `politicasTab`, lee `loadPoliticas(db)` y pinta: las dos pestañas como **ligas** a `?ver=…` dentro de un `<nav aria-label="Términos y privacidad">`, la de la vista abierta con `aria-current="page"` (no `role="tab"`: eso pediría un panel y `aria-selected`), «Última actualización: {actualizadoTexto}», la intro, y cada sección con su título en un renglón y sus bloques (`parrafo` → `<p>`, `lista` → su título y `<ul>`, `contacto` → «LÜMA Pilates», correo, WhatsApp y ciudad de `contacto`, sin pintar el que falte).

- [ ] **Step 4: Las ligas, a la página propia.** En `src/lib/alumna/legal.ts`, quitar la importación de `SITE_URL` y la constante `web`, y cambiar:

```ts
/** Términos y privacidad en la app (`/cuenta/politicas`), que abre también sin cuenta. */
export const TERMS_URL = '/cuenta/politicas';
export const PRIVACY_URL = '/cuenta/politicas?ver=privacidad';
```

En `src/app/alumna/entrar/legal-line.tsx` las ligas siguen abriendo otra pestaña (`target="_blank" rel="noreferrer"`) para no perder Entrar a la mitad, salvo que el dibujo pida otra cosa.

En `src/components/alumna/conocete-form.tsx`, quitar la liga y la importación de `PRIVACY_URL`: la casilla queda solo con el texto del permiso (`{consentText}`). Si `PRIVACY_URL` ya no la usa nadie más que `legal-line.tsx`, se queda en `legal.ts`.

- [ ] **Step 5: El renglón del menú.** En `MENU`: `{ id: 'politicas', group: 'ayuda', href: '/cuenta/politicas', title: 'Términos y privacidad', detail: 'Cancelaciones, vigencias y qué guardamos', icon: Info, order: 30 }` (importar `Info`), **sin `desktop: false`**: en computadora sale como tarjeta del mosaico de Tu cuenta (cuarta vuelta, 2026-12-02; tarea 15b).

- [ ] **Step 6: Correr, mirar y commit.**

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora politicas entrar cuenta`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar a 390 y 1440 px contra el dibujo.

```bash
git add "src/app/alumna/(app)/cuenta/politicas" src/lib/alumna/legal.ts src/lib/alumna/menu.ts src/app/alumna/entrar/legal-line.tsx src/components/alumna/conocete-form.tsx tests/e2e/politicas.alumna.ts
git commit -m "Alumnas: Términos y privacidad en la app, desde los textos legales, como lo dibujó Fable"
```

---

### Task 15: Pon LÜMA en tu inicio — **pendiente de Fable** (y del 2c)

**Cambiado el 2026-12-02 (lo decidió el usuario al empezar la 15b): la página vive en `/instalar` y abre sin cuenta**, sin el armazón, como Términos. En iPhone la app instalada no comparte la sesión con Safari: pedir entrar antes de instalar la haría entrar dos veces. Ningún navegador instala desde un enlace, así que en Android, si el navegador ofrece `beforeinstallprompt`, va primero un botón «Instalar LÜMA» que abre la ventana del teléfono (al tocarlo), y los pasos quedan para cuando no; `navigator.install` sigue en prueba en Chrome y Safari no lo tiene: no se usa. Lo de abajo sigue escrito con `/cuenta/instalar`: al ejecutar, leerlo como `/instalar`, con la prueba sin sesión (`test.use({ storageState: { cookies: [], origins: [] } })`), sin `requireAlumna()`, la ruta pública en `routeFor` (`src/lib/alumna/host.ts`) y el renglón del menú con `href: '/instalar'`. El QR de Tu cuenta (15b) ya apunta ahí.

**No se programa sin su dibujo ni sin el 2c unido.** En celular ya está cerrada (WAqhy… v11, paso 11) y el 2c la programa como hoja tras la primera reserva: `InstallSteps` (`src/components/alumna/reservar/pon-luma.tsx`) e `installDevice()` (`src/lib/alumna/instalar.ts`). Aquí va su página, `/cuenta/instalar`, que los reutiliza. **La página es solo de celular**; en computadora la reemplaza la tarjeta con QR de Tu cuenta (tarea 15b; corrección 6, cambiada el 2026-12-02).

**Files:**
- Create: `src/app/alumna/(app)/cuenta/instalar/page.tsx`
- Modify: `src/lib/alumna/menu.ts` (renglón «Pon LÜMA en tu inicio», sin computadora)
- Test: `tests/e2e/instalar.alumna.ts`

- [ ] **Step 1: ¿Ya está?** Confirmar que el 2c está unido (`grep -n "export function installDevice" src/lib/alumna/instalar.ts` y `grep -n "export function InstallSteps" src/components/alumna/reservar/pon-luma.tsx`) y buscar el dibujo de la página en celular. Si falta algo, decírselo al usuario y no seguir.

- [ ] **Step 2: La prueba de navegador, que falla.** Crear `tests/e2e/instalar.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.use({ storageState: ALUMNA });

test('Pon LÜMA en tu inicio: los pasos de su aparato y el caso de «no me aparece»', async ({ page }) => {
  test.skip(esComputadora(page), 'En computadora no hay página «Pon LÜMA en tu inicio»: la reemplaza la tarjeta con QR de Tu cuenta (tarea 15b)');
  await visit(page, '/cuenta/instalar');
  await expect(page.getByRole('heading', { level: 1, name: /Pon LÜMA en tu inicio/ })).toBeVisible();
  await expect(page.getByText(/¿No te aparece/)).toBeVisible();
  await revisarAccesibilidad(page);
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora instalar`
Expected: FAIL (`/cuenta/instalar` da 404).

- [ ] **Step 3: La página.** `src/app/alumna/(app)/cuenta/instalar/page.tsx`: `requireAlumna()` y `InstallSteps` del 2c, con el caso «¿No te aparece Agregar a inicio?» (`noap9`) como lo dibuje Fable. Ya instalada (`display-mode: standalone`), lo dice.

- [ ] **Step 4: El renglón del menú.** En `MENU`: `{ id: 'instalar', group: 'ayuda', href: '/instalar', title: 'Pon LÜMA en tu inicio', detail: 'Tus clases a un toque', icon: Smartphone, order: 20, desktop: false }` (importar `Smartphone`).

- [ ] **Step 5: Correr, mirar y commit.**

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora instalar cuenta`, `P exec tsc --noEmit` y `P lint`
Expected: PASS. Mirar a 390 px contra el dibujo.

```bash
git add "src/app/alumna/(app)/cuenta/instalar" src/lib/alumna/menu.ts tests/e2e/instalar.alumna.ts
git commit -m "Alumnas: Pon LÜMA en tu inicio en la cuenta, como lo dibujó Fable"
```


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
Avisar al usuario (puerto 3100) y correr: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora cuenta`
Expected: PASS. Mirar a 390 px y a 1280 px contra `compartidas-v4.html`.

- [ ] **Step 6: Todo en verde y commit.** `P test`, `P exec tsc --noEmit`, `P lint`.

```bash
git add package.json pnpm-lock.yaml src/lib/alumna/qr.ts src/lib/alumna/saldo.ts "src/app/alumna/(app)/cuenta/page.tsx" src/components/alumna/cuenta tests/alumna-qr.test.ts tests/alumna-saldo.test.ts tests/e2e/cuenta.alumna.ts
git commit -m "Alumnas: Tu cuenta rediseñada, con el mosaico en computadora, tu paquete con fichas y la tarjeta «LÜMA en tu celular» con QR"
```

---

### Task 16: README, revisión completa y unir

- [ ] **Step 1: Todo en verde.** Avisar al usuario (puerto 3100) y correr `P test`, `P exec tsc --noEmit`, `P lint` y `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora`.
Expected: todo pasa, con la revisión de accesibilidad de cada pantalla nueva.

- [ ] **Step 2: README.** En `README.md`, sección «La app de las alumnas», agregar:
  - **Textos legales:** viven en el ajuste `textosLegales` (`src/lib/legal/texts.ts`); `pnpm reservas:cargar` pone los de arranque. Al cambiar un texto, cambiar su versión. El permiso de salud es provisional hasta que lo revise un abogado.
  - **Cambiar el correo:** por código al correo nuevo, desde el servidor; sus rutas de Better Auth siguen en 404.
  - **Salud:** solo `getHealth` la lee; con el permiso retirado no da lesión ni embarazo.

- [ ] **Step 3: La spec.** Las correcciones ya se pasaron en la tarea 10. Si una pantalla cambió algo de lo que dice la spec (con el OK del usuario), anotarlo ahora.

- [ ] **Step 4: Revisión aparte y unir.** Un agente aparte (Opus en high) revisa la rama completa contra este plan. Con todo en verde, unir `reservas-2f` a `reservas-2` en local (con el OK del usuario si la tarea 10 no la unió) y decirle qué sigue: el 2f-cierre («Elegir qué me avisan», con **C7**; la fidelidad, con **C8**). `git log --format=%B main..HEAD | grep -ci claude` debe dar 0. Nada se sube ni va a `main`.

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
- (d) **Nombres de meses y días repetidos:** en esta rama ya hay dos copias (`src/lib/alumna/fechas.ts` y `src/lib/alumna/mis-clases-textos.ts` del 2d) y el 2c traerá la tercera (`horario.ts`). Dejar una.

**Deuda menor (no bloquea):**

- La versión del permiso de salud se lee al guardar y el texto al pintar: si el panel cambia el texto entre los dos, queda guardada una versión que ella no vio. Al hacer la Task 12 o la pantalla del panel, mandar la versión con el formulario y comprobarla.
- `escribenos.ts` lee los paquetes dos veces en el segundo intento.
- `paqueteFrase` solo nombra paquetes «N clases» o Ilimitado.
- `exportedActions` de `write-guard` solo reconoce `export async function`.
- Las negritas de Políticas no caben en el esquema (va a Fable).

**Para Fable:** ya anotado en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`, sección 4 (commit `5e271cd` en `luma-docs`).

## Pendientes que deja este paquete

**Para el usuario y las dueñas:**

- **Un abogado debe revisar el texto del permiso de salud** antes de la entrega (spec, sección 11). Hoy va el provisional en `textosLegales.permisoSalud`; al cambiarlo, cambiar su versión.
- Los textos de la web (Términos y Privacidad) hablan de un paquete «Ilimitado» y de reservar «por WhatsApp» (spec, sección 11): se revisan en el ajuste, ya sin despliegue.
- «Escríbenos: en qué horario contestan» sigue abierta: hoy sale el horario de atención.
- **Google ligado tras cambiar el correo** (lectura 6): si una alumna que entraba con Google cambia su correo y después crea otra cuenta con su Gmail de antes usando código, tendría dos cuentas. No es un riesgo; si llega a pasar, el panel une o borra la que sobra.

**Para el panel:**

- La pantalla «Textos legales» edita `textosLegales` con `legalTextsSchema`. Al guardar: si cambió el texto de Términos o de Privacidad, `version` nueva; si cambió el del permiso, `permisoSalud.version` nueva. Con su permiso por persona (memoria `luma-permisos`) y su entrada en la bitácora (sin el texto completo).
- La ficha de la alumna y la lista de la coach leen salud **solo** con `getHealth`.
- **Términos repite reglas que son ajustes:** 6 horas para cancelar, 10 minutos de tolerancia, 24 horas de anticipación y las vigencias de 30 y 45 días. Al guardar `reglasReservas` o un tipo de paquete con otro número, el panel avisa: «Términos y condiciones dice otro plazo: revísalo en Textos legales».

**Para la web:**

- `web\src\pages\terminos.astro` y `privacidad.astro` siguen escritos a mano. Para tener una sola fuente, la web puede leer `textosLegales` del endpoint público en cada build (como «Datos del estudio»). Se decide con el usuario; no frena nada.

**Para el 2f-cierre:**

- «Elegir qué me avisan» (`/cuenta/avisos`) con su renglón, y «Pon LÜMA en tu inicio» ahí si no la tiene instalada (usa `installDevice` del 2c).
- El repaso de fidelidad y las transiciones de vista.

**Para el 3:**

- «Tus recibos» en `topicHints('paquete', …)` y «Pagos y recibos» en `MENU`.

**Al unir con otras ramas (choques esperados, sin lógica):**

- `scripts/vista-correos.ts` y `src/lib/email/templates.ts` (el 2e-avisos también agrega correos): conservar los de las dos.
- `src/lib/alumna/menu.ts` (`MENU`): conservar los renglones de todas.
- `src/lib/alumna/code-limit.ts`: el 2c sube el tope por IP con el código fijo; `createEmailChangeLimiter` usa `createCodeLimiter()` y toma lo que deje el 2c.
- `src/lib/alumna/estudio.ts` y `tests/alumna-estudio.test.ts` son **del 2c**; los del 2f son `contacto.ts` y `alumna-contacto.test.ts`. No deben chocar.
