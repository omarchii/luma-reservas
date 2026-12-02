# Reservas 2b (entrar y armazón): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que una alumna llegue a `reservas.lumapilates.mx`, vea el horario sin cuenta, entre con un código por correo o con Google, haga la primera vez (Tus datos y Conócete) y vea el armazón de la app en celular y en computadora, con lo de cada dirección cerrado para la otra.

**Architecture:** Un solo servidor atiende dos direcciones. `src/proxy.ts` mira la dirección de cada petición: por la de la alumna sirve `src/app/alumna/` sin ese prefijo, y lo que es de un lado responde 404 en el otro. Las alumnas tienen su propia instancia de Better Auth (`src/lib/alumna-auth.ts`, montada en `/api/alumna/auth`), con tablas, cookie y límites propios. La primera vez es un paso a paso armado desde una lista (`src/lib/alumna/first-time.ts`): el 2b pone «Tus datos» y «Conócete», y el 3 agrega «Tu plan». Las pantallas llevan la línea de la web: sus piezas viven en `src/components/alumna/` y sus valores en `src/app/alumna/alumna.css`.

**Tech Stack:** Next.js 16 (proxy y reescrituras), Better Auth 1.7.25 (segunda instancia y plugin `emailOTP`), Drizzle (PGlite en pruebas y local), Base UI (Dialog y Select), Tailwind 4, Vitest y Playwright. Dependencia nueva: `country-flag-icons` 1.6.20 (las banderas de la lada; solo se copian sus SVG a `public/`).

**Spec:** `docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`, cambiada el 2026-12-01: secciones «De dónde sale» y «Decisiones del usuario», 2 («Dos direcciones, un sistema», «Cuentas de alumna»), 3 (`student`, `student_health` y el script de carga), 5 (el armazón y «Entrar y cuenta nueva»), 6, 8 y 10 (paquete 2b).

**Reescrito el 2026-12-01** con la línea de la web y las respuestas del usuario a `research\diseno-ui-ux\alumna-linea-web-2026-11-28\CAMBIOS-SPEC-2A.md`. Las tareas del servidor (1 a 8, 10 y 14) casi no cambiaron; se reescribieron las de pantalla (9, 11, 12, 13 y 15) y se agregó la 16 (el horario real).

**Corregido el 2026-12-01, antes de la tarea 1** (las tres notas de «Ejecutar el 2b» en `RUTA-EJECUCION-2.md`):

1. **El manifiesto del panel.** `origin/main` ya se trajo a `reservas-2b`; trae `src/app/manifest.ts`, el manifiesto del panel. Por la dirección del panel `/manifest.webmanifest` responde ese (200); solo `/sw.js` y lo de `/alumna` dan 404. Por la de la alumna, el manifiesto es el suyo. Tareas 2, 3, 10 y 14.
2. **Lesión sin contestar.** `student_health.has_injury` (sí, no o vacío = no contestó) separa «No» de «no contestó»; `injury` queda solo para el «cuál». Tareas 1, 8 y 11. La 7 no cambia: no lee nada de salud.
3. **Para el 2c, solo las columnas:** `student.no_classes_notice_at` (cuándo le salió el aviso de «sin clases»; vacío si no) y `student.schedule_view` (`dia` o `semana`; vacío si no ha elegido). Tarea 1 y «Nombres que usan los paquetes siguientes».

## Avance de la ejecución (checkpoint del 2026-12-01)

**El 2b terminó el 2026-12-01 y está unido a `reservas-2` (`ea14249`, C4).** Lo que sigue es el registro de cómo se hizo.

**Para la sesión que sigue: leer esta sección antes que nada.** Se ejecuta con subagent-driven-development: un agente por tarea, revisión contra el plan y revisión de calidad (Opus en high, aparte), y arreglos con el mismo agente hasta que las dos pasen.

| Tarea | Estado | Commits |
|---|---|---|
| 1 Tablas y migración 0017 | Hecha y revisada | `8f8ae6c`, `7276ead` |
| 2 Dirección de la alumna | Hecha y revisada | `e6d6272`, `59c8bc2` |
| 3 Proxy | Hecha y revisada | `1e9c1ac` |
| 4 Límite de códigos | Hecha y revisada | `3be59ba`, `5b83b7a` |
| 5 Correo del código | Hecha y revisada | `07219a4` |
| 6 Cuentas de alumna (Better Auth) | Hecha y revisada | `1083c46`, `cfeede8`, `502211d` |
| 7 La alumna en el servidor | Hecha y revisada, con sus menores (2026-12-01) | `b7e2b44`, `a4f25ed`; menores `e68a246`, `b94ec09` |
| 8 Salud | Hecha y revisada | `51d2280`, `a02ca7e` |
| 9 Piezas de la línea | Hecha y revisada (en worktree aparte, unida) | `844bc96`, `1bcd4b4`, `ff89e20`, unión `68a90df` |
| 16 Horario real | Hecha y revisada (en worktree aparte, unida) | `a1c3571`, unión `410a4a4` |
| 10 Pruebas en las dos direcciones | Hecha y revisada (2026-12-01) | `2adab5a` |
| 11 La primera vez | Hecha y revisada | `403be42`, `b206505`; arreglos `465e5f3` |
| 12 Armazón y menú | Hecha y revisada | `b65b01c` |
| 13 Tu cuenta y cerrar sesión | Hecha y revisada | `73a3c53`, `32d4662`, `d275f23` |
| 14 App instalable | Hecha y revisada | `71ce85c`; menores `a6fea72` |
| 15 Fidelidad, README y CI | Hecha y revisada (más la revisión final de 10 a 15) | `c0b162d`, `0338541`, `a0262db`, `054bfd7` |
| Unión a `reservas-2` (**C4**) | 2026-12-01, árbol idéntico al de `reservas-2b` probado | `ea14249` |

**Cierre del 2b (2026-12-01, tareas 10 a 15).** Antes de la 10, `583d89a`: el error de OAuth pasa al registro solo en minúsculas («invalid_grant»), pedido por el usuario. Al final: lint 0 errores, `tsc` limpio, lógica 1289/1289, `test:pg` 13/13, `build` sale con 0, navegador 187 pasan y 33 se saltan (las capturas y los saltos por ancho del panel), sin 429.

Lo que cambió respecto al texto de las tareas 10 a 15:

- **T10:** son 10 pruebas de direcciones (5 por ancho), no 8.
- **T11:**
  - El `errorCallbackURL` de Google es `/entrar?volver=…`: Better Auth agrega su propio `?error=` y con `?error=google` llegaría una lista. Cualquier `error` enseña el mismo aviso fijo, y solo si Google está prendido.
  - `safeReturn` acepta cualquier cosa: lo que no es texto (un `volver` repetido) lleva a `/`.
  - Salir o caer en el respaldo conserva `volver`.
  - En este proyecto `rounded-xl` y `rounded-2xl` miden 28 px y `rounded-lg` 22 px (`globals.css`): las piezas usan `rounded-[Npx]` cuando el diseño da el radio.
- **T12:** `usePathname()` da la ruta del navegador aunque el proxy reescriba a `/alumna/…` (comprobado; las páginas de `(app)` son dinámicas). Al salir, `location.replace('/')`, para que «atrás» no regrese a la sesión.
- **T13:** la prueba de cerrar sesión vuelve a poner la cookie vieja y comprueba que el servidor ya no la acepta.
- **T14:** no se agrega `manifest` al `metadata`: el `<link rel="manifest">` que pone `src/app/manifest.ts` ya sale una vez y por la dirección de la alumna da el suyo. La caché del service worker lleva el hash de la página «Sin conexión» (`src/lib/alumna/offline-page.ts`) y solo atiende navegaciones `GET`.
- **T15:** el `foto()` de `capturas.alumna.ts` del plan se quedaba esperando un diálogo que no existe en `/` ni en `/cuenta`; el código cuenta antes los diálogos.

**Deuda que deja (anotada en las revisiones):**

- Un reenvío de código fallido pinta las casillas como si el código estuviera mal.
- «Ahora no…» de Conócete se apaga durante su acción y el foco se pierde.
- Con cuenta en pausa, entrar con Google enseña el aviso genérico de Google.
- Presupuesto de límites en las pruebas de navegador: unas 15 entradas con código por corrida contra 20 por minuto por IP. Si los paquetes siguientes agregan entradas, conviene una variable solo de pruebas que suba los límites.
- La sesión se renueva una vez por carga completa: una app instalada abierta varios días no la renueva hasta recargar. Se puede renovar con `visibilitychange`.
- Si falla borrar la sesión al salir, Better Auth responde éxito igual: la fila dura hasta que vence.
- Service worker: sin `navigationPreload`, y al activarse borra toda otra caché. Los dos los ve el 2e.
- El manifiesto fija `orientation: 'portrait'`, que traba las tabletas Android (pregunta de diseño).
- `Vitrina` trae fijos «50 minutos» y «máximo 5 personas»: el 2c debe leerlos de `schedule_slot.duration_minutes` y de los reformers.

**Para los paquetes siguientes:**

- **2c:** `requireAlumna` y la redirección del layout de `(app)` mandan a `/entrar` sin `volver`; al proteger `/clase/[id]`, pasarlo. El saldo va en `pass` del layout de `(app)`. La columna derecha (`<aside>`) necesitará su `aria-label`.
- **2e:** la campana va en `bell`. **Su plan (`reservas-2e-avisos`) quedó viejo:** dice `luma-sin-conexion-v1` y no trae la revisión de `GET`; debe importar `OFFLINE_HASH` de `@/lib/alumna/offline-page`.
- **2f:** el grupo «Tu cuenta» del menú aparece solo cuando `MENU` tenga renglones.

**Lo que cambió respecto al texto de las tareas** (ya está en el código; las tareas 10 a 15 lo deben respetar):

- **T1:** `student_health` lleva dos checks: el «cuál» solo con `has_injury` en sí, y no hay retiro de permiso sin permiso.
- **T2/T3:** `routeFor` decide con la ruta decodificada (una mal formada da 404) y el proxy lee la dirección con `requestHost` (`x-forwarded-host`, que es lo que documenta Railway). `ALUMNA_HOST` se valida: solo la dirección, sin `https://` ni barras.
- **T4:** el límite revisa primero la IP; si la IP ya no puede, no gasta el cupo del correo.
- **T6:**
  - Google enlaza solo correos verificados (sin `trustedProviders`, con `requireEmailVerification`), y un Google sin verificar no crea la fila `student`.
  - El código se guarda cifrado (`storeOTP: 'encrypted'`).
  - Pedir código con un `type` distinto de `sign-in` responde 400 antes de contar.
  - `/sign-in/email-otp` rechaza `image` y un `name` de más de 80.
  - El código fijo exige además una dirección local (`http://`).
  - Nada del correo, el código o el token llega al registro: el logger de Better Auth de la alumna limpia los errores.
- **T7:**
  - `saveProfileAction` lleva `sensitive`, y el registro solo recibe tipo de error y código de Postgres (`src/lib/alumna/safe-log.ts`).
  - `getAlumna` no renueva la sesión fuera de una acción (`disableRefresh`); la renueva `RefreshAlumnaSession`, que **monta la tarea 12** (ya está en su Step 8).
  - `safeReturn` normaliza con `new URL`.
  - `runAlumnaAction` deja pasar `redirect()` y `notFound()`.
  - `write-guard` tiene `ALUMNA_READ` por función, separa la app de la alumna del panel en los dos sentidos y reconoce `export const POST =`.
- **T8:** guardar salud es un solo `insert … on conflict do update` (dos «Guardar» a la vez ya no fallan).
- **T9:**
  - La hoja no le roba el foco a un campo.
  - El código, los campos con error y la lista de países muestran el foco.
  - `AButton` con `loading` usa `aria-disabled` (ver los ajustes al inicio de la tarea 11).

**Menores de la T7: hechos y revisados el 2026-12-01** (`e68a246` y los arreglos de la revisión en `b94ec09`; suite de lógica 1252/1252, `tsc` y lint sin errores). Dos diferencias con el texto, aceptadas en la revisión:

- `@/lib/action-result` y `@/lib/view-as` se permiten solo como `import type` (tres archivos de la alumna usan el tipo `ActionResult`); cualquier importación de valor falla.
- El logger de Better Auth de la alumna (`src/lib/alumna-auth.ts`) también resume los objetos con `errorSummary`: cuando Google rechaza el código, Better Auth registra un objeto y no un `Error`. `error_description` solo sale junto a un `error` válido.

Lo que pedía cada uno:

1. `getAlumna`: un `APIError` 401 de Better Auth (sesión borrada a media renovación) devuelve `null` en vez de `AlumnaSessionError`; poner `unstable_rethrow(err)` al principio de ese `catch`; un comentario sobre el dibujo que sigue a una acción (trae `next-action`).
2. `errorSummary` (`safe-log.ts`): agregar `status` y `body.code` cuando existan, y de un objeto dejar pasar solo `error` y `error_description` si son texto, para poder diagnosticar «Continuar con Google».
3. `write-guard`:
   - usar `isAlumna(rel)` en vez de `startsWith('app/alumna/')`;
   - sumar `@/lib/action-result` y `@/lib/view-as` a los módulos del equipo prohibidos;
   - rechazar importaciones relativas que salgan de las carpetas de la alumna.
4. `tests/alumna-session.test.ts`: no depender del formato interno del `digest` de Next. Usar `expect(() => unstable_rethrow(err)).toThrow()` y buscar solo `'/entrar'`.

**Antes de subir a `main` (despliegue, lo hace el usuario):**

- Poner `ALUMNA_HOST=reservas.lumapilates.mx` en Railway **antes** del push: sin ella el servidor no arranca y, como el proxy corre en casi todas las peticiones, se caería también el panel.
- Confirmar que no estén `ALUMNA_CODIGO_FIJO` ni una sola de las variables de Google, y que `EMAIL_PROVIDER` no sea `console` (escribiría los códigos al registro).
- `reservas.lumapilates.mx` sin la nube naranja de Cloudflare (si no, `X-Real-IP` no es la IP real y todas comparten 20 códigos cada 15 minutos).
- Después de desplegar: `https://reservas.lumapilates.mx/panel` debe dar 404.

**Decidido por el usuario el 2026-12-01 (spec, sección 5, «Tu salud»; lo construye el 2f):** con el permiso de salud retirado, nadie lee lesión ni embarazo. «Borrar mis datos de salud» los deja como «no contestó» (`has_injury` y `pregnant` vacíos, `injury` vacío), retira el permiso y conserva el contacto de emergencia; `getHealth` devuelve lesión y embarazo vacíos si el permiso está retirado. Hoy `getHealth` solo vacía `consentAt`: el 2f lo ajusta con su prueba.

**Dudas para las dueñas (sección 11 de la spec):**

- «Alumna desde» de las alumnas que cargó el script del 2a: ¿se rellena con su fecha de alta o lo capturan ellas?
- Riesgo aceptado: alguien puede dejar a una alumna 15 minutos sin poder pedir código si pide 5 con su correo.
- El reparto de coaches del horario sigue siendo de ejemplo (Cami, José, Ross y Andy no tienen ficha en el equipo).

**Para Fable (`PENDIENTES-FABLE.md`):**

- El código en el correo podría ir grande (28 a 32 px, con espacio entre números, sin espacios de verdad).
- Textos del correo: «con esta dirección» se confunde con la dirección del estudio (mejor «con este correo»), y «la app» debería ser «donde lo pediste».
- El 404 usa el layout raíz: revisar cómo se ve con la línea de la alumna.

**Para planes siguientes:**

- **2c:** `requireAlumna` manda a `/entrar` sin `volver`; si protege `/clase/[id]`, pasarle `volver`.
- **3:** el `applies` de «Tu plan» debe leer un dato fijo durante la primera vez, no «no trae clases», para que «Paso x de N» no cambie a la mitad. Y `key` como unión de textos.
- **Panel:**
  - Tiene la misma falla de renovación de cookie (`src/lib/session.ts`, 7 días).
  - Al «desactivar alumna», borrar también sus `student_session`.

**Deuda anotada:**

- El límite propio por IP no agrupa IPv6 por /64 (Better Auth sí).
- La instancia de la alumna comparte `BETTER_AUTH_SECRET` con la del equipo.
- Se puede saber si un correo es de una cuenta en pausa (decidido en el plan).
- El límite de códigos vive en memoria: con más de una réplica en Railway habría que pasarlo a la base.

**Cómo trabajar (lecciones de esta sesión):**

- Tareas independientes van en un worktree propio (`r-2b-<algo>`) y se unen al terminar: en el mismo worktree, `tsc` y las pruebas de un agente ven los archivos a medias del otro.
- La sesión que coordina no debe quedarse con su directorio en otro worktree: el guardia de worktrees bloquea a los agentes que reanuda.
- Pruebas de navegador: avisar al usuario antes de usar el puerto 3100.

---

## Reglas para todas las tareas

- **pnpm:** todo comando corre como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`. Aquí se abrevia **`P`**. El Node global (22.12) no se toca.
- **Carpeta y rama:** el worktree `luma\.worktrees\r-2b`, rama `reservas-2b`. En `luma\reservas` trabaja otra sesión: ahí no se cambia de rama ni se toca nada.
- **Commits:**
  - en español y en el estilo del repo;
  - sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`;
  - `git log --format=%B main..HEAD | grep -ci claude` debe dar 0.
- **Nada se sube:** ni a GitHub ni a `main`. Un push a `main` despliega y migra en Railway en ese momento; se hace solo con el OK del usuario.
- **Next.js 16:** antes de tocar `src/proxy.ts`, un layout, una página o una ruta, leer su guía en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`). Las que tocan a este paquete: `01-app/03-api-reference/03-file-conventions/proxy.md`, `01-app/02-guides/progressive-web-apps.md` y `01-app/03-api-reference/04-functions/generate-metadata.md`.
- **Pruebas por tarea:** las suyas (`P test tests/<archivo>.test.ts`), más `P exec tsc --noEmit` y `P lint`.
- **Pruebas de navegador:** usan el puerto 3100 y una sola sesión las corre a la vez. **Antes de correrlas, avisar al usuario** (regla de `..\..\RUTA-EJECUCION-2.md`). Las de este paquete son los archivos `tests/e2e/*.alumna.ts`; se corren con `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora <archivo>`.
- **Textos:** se copian del diseño tal cual. Los de error, en tú y sin palabras técnicas.
- **El diseño (la referencia visual)** es la línea de la web, en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\`:
  - computadora: el artifact SQ1EewskWa6habf3MVkDzc (versión 7) con las elecciones de `ELECCIONES-V7.md`;
  - celular: WAqhytWRXdAYhPBUuapPiq (versión 11) y 96FYUUwqcbBpmSGNHifQUf (versión 6);
  - **las capturas y las medidas del 2b ya sacadas:** `referencia-2b\` (`compu-*.png` y `estilos-calculados.json`, con el tamaño de letra, los colores, los radios y los espacios que calcula el navegador en cada pieza). Se vuelven a sacar con `node herramientas\referencia-2b.cjs <carpeta>`.
  - El código de cada pieza está en `pantallas.js` (funciones `entrar`, `codigo`, `codigoErrPc`, `datosPaso`, `celH`, `conocete`, `pasoPc`, `pasoCab`, `menuLadoPc`, `saldoLadoPc`, `dockH`, `pubPc`) y sus estilos en `linea.css`.
- **En Entrar, el código, Tus datos y Conócete se usa lo de computadora en los dos anchos** (decidido por el usuario el 2026-12-01): en celular van en la hoja que sube, con las mismas piezas ajustadas a 390 px. Cómo quedan en celular lo revisa Fable después (`PENDIENTES-FABLE.md`); si Fable entrega su dibujo antes de ejecutar la tarea 11, manda el dibujo.
- **Lo que no está dibujado** (estados de error, enviando, dentro de Instagram, cuenta en pausa, sin conexión, 404, cerrar sesión en computadora, Tu cuenta en celular) se arma con las piezas de la línea y queda en `PENDIENTES-FABLE.md`. No se inventa una pieza nueva para eso.
- **Si el código y el diseño no coinciden**, se ajusta el código, salvo por accesibilidad o por lo que dice «Lecturas de este plan»; esas diferencias se anotan en el commit.
- **Tierra solo de acento; sin cajas ni franjas de color para avisar** (ícono, letra y línea fina); nada en negro puro.
- **Datos de salud:** nunca van a la bitácora ni al registro del servidor (`console.*`), tampoco dentro de un error.

## Antes de empezar

- [ ] Confirmar en `..\..\RUTA-EJECUCION-2.md` que **C1** y **C2** están cumplidos. Si falta alguno, decirle al usuario cuál y no empezar.
- [ ] Traer lo último de la integración: `git merge reservas-2`. (Al reescribir este plan ya se trajo, en `7f9474a`; esto solo trae lo que haya llegado después.) Si el 2a trajo otra migración, no hay choque todavía: la de este paquete se genera en la tarea 1.
- [ ] `P install --frozen-lockfile`
- [ ] `Copy-Item .env.example .env.local` y poner `BETTER_AUTH_SECRET` (cualquier texto largo sirve en local).
- [ ] `P test tests/schema-reservas-2a.test.ts` → pasa. Es la señal de que las tablas del 2a están.

## Puntos de aviso al usuario

La ruta de todo el sub-proyecto 2 está en `..\..\RUTA-EJECUCION-2.md` (carpeta `luma`).

| Cuándo | Punto | Qué se le dice |
|---|---|---|
| La tarea 15 terminó con todo en verde y `reservas-2b` está unida a `reservas-2` (en local) | **C4** | El armazón ya existe. Se pueden ejecutar a la vez, cada uno con su plan: 2c, 2d (menos «cambiar de clase»), 2e-avisos y 2f-cuenta. |

Si al unir a `reservas-2` otra rama ya unió una migración con el mismo número: borrar `drizzle/0017_reservas-2b.sql` y su `meta/0017_snapshot.json`, quitar su entrada de `drizzle/meta/_journal.json`, traer `reservas-2` y volver a correr `P db:generate --name=reservas-2b`.

Orden de las tareas: 1, 2, 4, 5, 9 y 16 se pueden hacer a la vez. La 3 va después de la 2. La 6 necesita 1, 2, 4 y 5. Siguen 7 y 8, en ese orden. De la 10 a la 15 van en fila (comparten el puerto 3100).

## Qué entra (y qué no)

| Pieza de la spec | Tarea |
|---|---|
| `student` completa, las tablas de Better Auth de la alumna y `student_health` | 1 |
| `ALUMNA_HOST` y qué se sirve en cada dirección | 2 |
| El proxy por dirección y el 404 cruzado | 3 |
| Límite de códigos por correo y por IP | 4 |
| El correo del código | 5 |
| Cuentas de alumna: código de 6 números, Google, sesión de 90 días, cuenta desactivada | 6 |
| Tus datos, términos aceptados, la sesión en el servidor y **el paso a paso de la primera vez, armado desde una lista** | 7 |
| Lo de salud (Conócete) con su permiso | 8 |
| Las piezas de la línea: botón, liga, campo, aviso, hoja o ventana, casillas del código, «No / Sí», la casilla del permiso, «Paso x de N», la lada con bandera | 9 |
| Pruebas de navegador en las dos direcciones | 10 |
| El horario sin cuenta (su marco) y la primera vez: Entrar, el código, Tus datos y Conócete | 11 |
| El armazón de celular y de computadora y el menú desde una sola lista | 12 |
| Tu cuenta y cerrar sesión | 13 |
| Manifiesto, íconos, service worker y «sin conexión» | 14 |
| Accesibilidad, fidelidad, README, CI y revisión completa | 15 |
| El horario real en `reservas:cargar` (spec, sección 3) | 16 |

**No entra en el 2b:**

- El horario con sus clases, los precios, elegir lugar, sin clases y Paquetes (2c). Aquí `/` sin cuenta es el marco del horario sin cuenta (la cabecera y, en computadora, la columna del estudio), y con cuenta solo el título «Horario».
- Mis clases, Tu camino y congelar (2d).
- La campana, Tus avisos, el push y sus escuchas en el service worker (2e). Dónde va la campana en computadora se decide en la primera pasada de Fable; el armazón deja el hueco `bell`.
- El saldo del menú de computadora y el pase «Tu paquete» de Tu cuenta (2c, que ya tiene el saldo del 2a). El armazón deja el hueco `pass`.
- «Tu plan» en el paso a paso, Elige tu plan, Pago y Pago listo (3).
- Mis datos, cambiar el correo, Tu salud con «Borrar mis datos de salud», Escríbenos, Términos y privacidad dentro de la app, la guía de instalar y «Cerrar en todos mis dispositivos» (2f). Cada uno agrega su renglón a la lista del menú.
- Las transiciones de vista entre pantallas (2f, en el pulido).
- Dar de alta `reservas.lumapilates.mx` en Cloudflare y Railway, y el proyecto de Google: lo hace el usuario (están en «Lo que el usuario puede adelantar» de la ruta). El README de la tarea 15 dice qué variables poner.

## Lecturas de este plan

Lo que la spec no decía y se resolvió al escribir. Si el usuario lo ve distinto, se cambia aquí antes de ejecutar.

1. **Sin Bienvenida.** Sin sesión, `/` es el horario sin cuenta y `/entrar` es ese mismo horario con Entrar encima (hoja en celular, ventana en computadora). Su botón «Entrar» lleva a `/entrar`; al cerrar Entrar se regresa a `/`.
2. **Nombre y apellido.** `student.name` guarda el nombre de pila y `student.last_name` el apellido. Con Google llega el nombre completo: se reparte en los dos campos de Tus datos para que ella lo corrija.
3. **Fecha de nacimiento.** Tres campos en un renglón: día, mes (lista) y año, como el diseño.
4. **Términos.** El renglón «Al continuar aceptas los Términos y el Aviso de privacidad» va en Entrar, como el diseño. Se guarda que los aceptó (cuándo y la versión `2026-11`) al terminar Tus datos, que es cuando queda creada su cuenta. Las dos ligas abren la web (`lumapilates.mx/terminos` y `/privacidad`) en otra pestaña, hasta que el 2f traiga la página propia.
5. **Ligas dentro de un texto** (Términos, Aviso de privacidad, Usar otro correo) llevan su línea abajo siempre, no solo al pasar el cursor como en el diseño: sin ella solo se distinguen por el color y la revisión de accesibilidad lo marca. Las ligas sueltas («Cambiar correo», «Ahora no, se lo digo a mi coach») sí dibujan la línea al pasar el cursor.
6. **Tus datos no se puede cerrar ni saltar** (decidido por el usuario el 2026-11-26): sin ✕, y ni Escape ni tocar afuera la cierran. Abajo dice con qué correo entró y trae «Usar otro correo», que cierra esa sesión y la regresa a escribir su correo. El paso dibujado no lo trae: queda en `PENDIENTES-FABLE.md`.
7. **El paso a paso sigue donde se quedó.** Mientras le falte un paso, cualquier pantalla con cuenta la manda a `/entrar`, que abre ese paso. El letrero «Paso x de N» cuenta los pasos que le tocan a ella; el 3 agrega «Tu plan» sin tocar las pantallas del 2b.
8. **Conócete.** «No / Sí» nacen sin marcar. Con «Sí» en la lesión sale el cuadro «Cuéntanos cuál»; si lo deja vacío, se le pide que lo escriba. Se puede guardar sin contestar «No / Sí» (queda «no contestó»: `has_injury` y `pregnant` vacíos, distinto de «No»). El botón dice «Guardar y elegir mi lugar» si llegó tocando una clase (`/entrar?volver=/clase/…`) y «Guardar» si no. «Ahora no, se lo digo a mi coach» la salta: no se le vuelve a pedir.
9. **El permiso de salud** está en la casilla; sin marcarla, «Guardar» le dice «Marca la casilla para guardar tus datos de salud.» (el botón no se apaga: el error se lee junto a la casilla).
10. **El celular de su contacto de emergencia** va en un campo simple (como el diseño); 10 números se toman como de México.
11. **Límites.** 5 códigos por correo y 20 por IP cada 15 minutos; 20 peticiones por minuto por IP al pedir código y al entrar; 3 intentos por código.
12. **Google** solo aparece si están `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. Sin ellas la app funciona con el código.
13. **Cuenta desactivada.** No se le manda código; ve «Tu cuenta está en pausa. Escríbenos y lo vemos.»
14. **«Alumna desde».** `student.member_since` se llena el día que completa sus datos. Al traer alumnas de antes, el script pondrá su fecha real.
15. **Menú de computadora.** Fijo de 248 px, sin botón para recogerlo (el diseño no lo trae): desde 1024 px siempre cabe. «Cerrar sesión» va como botón de ícono junto a su nombre (no está dibujado).
16. **Los renglones del menú de computadora** salen de la misma lista que Tu cuenta. Un renglón puede no salir en computadora (`desktop: false`).
17. **`/cuenta`** existe a cualquier ancho. En computadora nada lleva a ella: el menú de un lado hace su papel.
18. **Código fijo para las pruebas de navegador:** `ALUMNA_CODIGO_FIJO`. Fuera de producción hace que el código sea siempre ese; en producción el servidor no arranca si está puesta.
19. **Página «No encontramos esa página»**, nueva y en español, para las dos direcciones (hoy sale la de Next, en inglés).
20. **Fotos y banderas.** La foto de la columna del estudio sale de `..\..\web\public\images\` y se guarda en `public/reservas/`. Las banderas son las de `country-flag-icons`, copiadas a `public/reservas/banderas/` y recortadas en círculo.
21. **Fuera de lo dibujado:** los errores de campo van debajo del campo, con un ícono y letra en tierra; los avisos generales, con la pieza de aviso (ícono, letra y línea fina arriba y abajo).

## Nombres que usan los paquetes siguientes

Lo que el 2c, 2d, 2e, 2f y el 3 toman de aquí. No se renombra sin avisar.

| Nombre | Dónde | Qué es |
|---|---|---|
| `getAlumna()`, `requireAlumna()`, tipo `Alumna` | `src/lib/alumna/session.ts` | La alumna de la sesión. `requireAlumna` manda a `/entrar` si no hay sesión o le falta un paso de la primera vez. |
| `FIRST_TIME`, `firstTimeStep()`, `FirstTimeStepDef` | `src/lib/alumna/first-time.ts` | El paso a paso de la primera vez. **El 3 agrega aquí «Tu plan»** y su pantalla en `src/app/alumna/entrar/entrar-flow.tsx` (`STEP_SCREENS`). |
| `runAlumnaAction(fn, opts?)` | `src/lib/alumna/action.ts` | Envuelve cada acción de servidor de la alumna. |
| `alumnaAuthClient` | `src/lib/alumna-auth-client.ts` | Better Auth en el navegador (salir, pedir código). |
| `NAV`, `ACCOUNT_NAV`, `MENU`, `MenuItem`, `MenuGroup` | `src/lib/alumna/menu.ts` | La barra principal y el menú de la cuenta. **Cada paquete agrega su renglón a `MENU`.** |
| `AlumnaShell` con `pass` y `bell`; `AppColumns` | `src/components/alumna/shell.tsx` | El armazón. `pass` es el hueco del saldo (2c) y `bell` el de la campana (2e). `AppColumns` es el contenido de computadora con su columna derecha. |
| `Vitrina` | `src/components/alumna/vitrina.tsx` | El horario sin cuenta (su marco). El 2c le pone el horario y los precios como hijos. |
| `AButton`, `aButton`, `ATextLink`, `aTextLink`, `AField`, `AInput`, `ALabel`, `AFieldError`, `ANotice`, `ASheet`, `ASheetHeader`, `ASheetFooter`, `ACodeInput`, `AYesNo`, `AConsent`, `AStepHeader`, `APhoneField`, `Marca`, `useDesktop` | `src/components/alumna/` | Las piezas de la línea. |
| `ConoceteForm` | `src/components/alumna/conocete-form.tsx` | Los campos de Conócete. El 2f los usa en Tu salud. |
| `safeReturn(volver)` | `src/lib/alumna/safe-return.ts` | A dónde regresar al terminar de entrar: `/entrar?volver=/clase/<id>`. |
| `[data-alumna]`, `--a-*` | `src/app/alumna/alumna.css` | El ámbito de estilos y los valores de la línea. |
| `requestHost(headers)` | `src/lib/alumna/host.ts` | La dirección original de la petición (`x-forwarded-host`, si no `Host`). Agregado al ejecutar. |
| `RefreshAlumnaSession` | `src/components/alumna/refresh-session.tsx` | Renueva la cookie de 90 días una vez por carga. Va en el layout de `(app)` (tarea 12). Agregado al ejecutar. |
| `errorSummary`, `errorKind`, `pgCode` | `src/lib/alumna/safe-log.ts` | Lo único que va al registro cuando falla algo con datos de la alumna: tipo de error y código de Postgres. Agregado al ejecutar. |
| `ALUMNA_READ` | `tests/write-guard.test.ts` | Acciones de la alumna que solo leen (por función). Toda otra acción en `app/alumna` pasa por `runAlumnaAction`. Agregado al ejecutar. |
| `student.noClassesNoticeAt` | `src/db/schema/booking.ts` (columna `no_classes_notice_at`) | Cuándo le salió el aviso de «sin clases» (una sola vez). Vacío si no le ha salido. **La usa el 2c.** |
| `student.scheduleView` | `src/db/schema/booking.ts` (columna `schedule_view`) | Cómo prefiere ver el horario: `'dia'` o `'semana'`. Vacío si no ha elegido (el 2c decide con qué abre). **La usa el 2c.** |
| `studentHealth.hasInjury`, `Health.hasInjury` | `src/db/schema/student-auth.ts`, `src/lib/alumna/health.ts` | La lesión: `true` (Sí, con su «cuál» en `injury`), `false` (No) o vacío (no contestó). El 2f la usa en Tu salud. |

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
| `src/lib/alumna/first-time.ts` | El paso a paso de la primera vez. |
| `src/lib/alumna/session.ts`, `action.ts` | La sesión en el servidor y el envoltorio de acciones. |
| `src/lib/alumna/health.ts` | Leer, guardar y saltar lo de salud. |
| `src/lib/alumna/safe-return.ts`, `in-app.ts`, `menu.ts`, `auth-messages.ts` | A dónde regresar, navegador de Instagram o Facebook, las listas del menú y los mensajes de entrar. |
| `src/app/alumna/layout.tsx`, `alumna.css` | El layout y los valores de la línea. |
| `src/app/alumna/_acciones/perfil.ts`, `salud.ts`, `entrada.ts` | Acciones de servidor. |
| `src/app/alumna/entrar/` | Entrar, el código, Tus datos y Conócete. |
| `src/app/alumna/(app)/` | El armazón, `/` y `/cuenta`. |
| `src/app/alumna/manifest.webmanifest/route.ts`, `sw.js/route.ts`, `sin-conexion/route.ts` | Lo de app instalable. |
| `src/components/alumna/` | Las piezas de la línea, la vitrina, Conócete y el armazón. |
| `src/lib/booking/seed-data.ts`, `seed.ts` | El horario real. |
| `scripts/fotos-alumna.ts`, `scripts/banderas-alumna.ts`, `scripts/hacer-iconos.ts` | Foto, banderas e íconos de `public/reservas/`. |
| `tests/alumna-*.test.ts`, `tests/schema-reservas-2b.test.ts`, `tests/booking-seed.test.ts` | Pruebas de lógica. |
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
      noClassesNoticeAt: null,
      scheduleView: null,
      active: true,
    });
  });

  it('recuerda si ya le salió el aviso de «sin clases» y si ve el horario por día o por semana', async () => {
    const when = new Date('2026-12-03T14:00:00Z');
    await db.update(student).set({ noClassesNoticeAt: when, scheduleView: 'semana' }).where(eq(student.id, id));
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.noClassesNoticeAt?.toISOString()).toBe(when.toISOString());
    expect(s.scheduleView).toBe('semana');
    await db.update(student).set({ scheduleView: 'dia' }).where(eq(student.id, id));
    await expect(db.update(student).set({ scheduleView: 'mes' as 'dia' }).where(eq(student.id, id))).rejects.toThrow();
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
    await db.insert(studentHealth).values({ studentId: id, hasInjury: true, injury: 'Rodilla derecha operada en 2024' });

    await db.delete(student).where(eq(student.id, id));

    expect(await db.select().from(studentSession)).toHaveLength(0);
    expect(await db.select().from(studentAccount)).toHaveLength(0);
    expect(await db.select().from(studentHealth)).toHaveLength(0);
  });

  it('una sola ficha de salud por alumna, que nace vacía (la lesión, «no contestó») y sin permiso', async () => {
    await db.insert(studentHealth).values({ studentId: id });
    const [h] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, id));
    expect(h).toMatchObject({ hasInjury: null, injury: '', pregnant: null, emergencyName: '', emergencyPhone: '', consentAt: null, consentVersion: null, consentWithdrawnAt: null });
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
  /** Cuándo le salió el aviso de «sin clases» (sale una sola vez). Vacío si no le ha salido. Lo usa el 2c. */
  noClassesNoticeAt: ts('no_classes_notice_at'),
  /** Cómo prefiere ver el horario: 'dia' o 'semana'. Vacío si no ha elegido. Lo usa el 2c. */
  scheduleView: text('schedule_view', { enum: ['dia', 'semana'] }),
  /** Una cuenta desactivada no entra ni reserva. */
  active: boolean('active').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [check('student_schedule_view_check', sql`${t.scheduleView} in ('dia', 'semana')`)]);
```

`date`, `boolean`, `check` y `sql` ya están importados en ese archivo (si `check` o `sql` no, agregarlos como en las otras tablas). El formato lo deja Prettier.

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
  /** ¿Tiene alguna lesión o molestia? Sí, No o vacío = no contestó (así «No» y «no contestó» no se confunden). */
  hasInjury: boolean('has_injury'),
  /** Cuál, en sus palabras. Solo con `hasInjury` en sí; si no, vacío. */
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
Expected: crea `drizzle/0017_reservas-2b.sql` y `drizzle/meta/0017_snapshot.json`, y agrega la entrada al `_journal.json`. El SQL trae nueve `ALTER TABLE "student" ADD COLUMN` (`last_name`, `phone`, `birth_date`, `terms_accepted_at`, `terms_version`, `health_asked_at`, `member_since`, `no_classes_notice_at` y `schedule_view`), el `ADD CONSTRAINT "student_schedule_view_check"` y cinco `CREATE TABLE` (`student_session`, `student_account`, `student_verification`, `student_rate_limit`, `student_health`). Si drizzle-kit pregunta si una columna se renombró, algo se borró por error en el Step 3: revisar antes de contestar.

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
- Por la de la alumna no existen `/panel` ni las `/api` del equipo. Por la del panel no existen las páginas de la alumna, `/api/alumna` ni el service worker (`/sw.js`).
- **Cada dirección tiene su manifiesto en `/manifest.webmanifest`:** por la del panel responde el del panel (`src/app/manifest.ts`, ya en producción desde `abdb10f`); por la de la alumna, el suyo (`src/app/alumna/manifest.webmanifest`, tarea 14).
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

  it.each(['/api/alumna/auth/get-session', '/api/salud', '/fotos/abc-sm.webp', '/favicon.ico', '/icon.svg', '/reservas/estudio-arcos.webp', '/entrar/logo-luma.svg', '/_next/static/chunks/a.js'])(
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

  // /manifest.webmanifest pasa: es el manifiesto del panel (src/app/manifest.ts).
  it.each(['/', '/entrar', '/api/auth/get-session', '/api/salud', '/fotos/abc-sm.webp', '/favicon.ico', '/_next/static/chunks/a.js', '/mis-clases', '/manifest.webmanifest'])('%s pasa igual', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'pass' });
  });

  it.each(['/alumna', '/alumna/entrar', '/alumna/manifest.webmanifest', '/api/alumna', '/api/alumna/auth/get-session', '/sw.js'])('%s no existe', (path) => {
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
/**
 * Los archivos de la alumna que viven en src/app/alumna con nombre de archivo. Por su dirección se traen de ahí.
 * Por la del panel, /manifest.webmanifest es el del panel (src/app/manifest.ts) y /sw.js no existe.
 */
const ALUMNA_FILES = new Set(['/manifest.webmanifest', '/sw.js']);
/** De esos, los que el panel no tiene: por su dirección dan 404. */
const ALUMNA_ONLY_FILES = new Set(['/sw.js']);
/** Termina en ".algo": un archivo de public/ o un ícono de src/app (favicon.ico, icon.svg, apple-icon.png). */
const FILE = /\.[a-z0-9]+$/i;

/** Qué hacer con una petición, según la dirección por la que llegó. */
export function routeFor(alumna: boolean, pathname: string): Route {
  // Los archivos de Next y sus rutas de desarrollo, en las dos.
  if (pathname.startsWith('/_next/') || pathname.startsWith('/__nextjs')) return { kind: 'pass' };
  // La carpeta donde viven las páginas de la alumna no es una dirección: escrita a mano no existe.
  if (under(pathname, '/alumna')) return { kind: 'not-found' };

  if (!alumna) {
    if (under(pathname, '/api/alumna') || ALUMNA_ONLY_FILES.has(pathname)) return { kind: 'not-found' };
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
import { isAlumnaHost, requestHost, routeFor } from '@/lib/alumna/host';

/** Una ruta que no existe: Next responde con «No encontramos esa página» y el código 404. */
const NOT_FOUND = '/_no-existe';

/**
 * Un solo sistema en dos direcciones: el panel y la app de las alumnas. Qué se sirve en cada una lo
 * decide routeFor (src/lib/alumna/host.ts); aquí solo se aplica.
 */
export function proxy(request: NextRequest) {
  // La dirección original: Railway la manda en x-forwarded-host (requestHost cae a Host si no viene).
  const route = routeFor(isAlumnaHost(requestHost(request.headers)), request.nextUrl.pathname);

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
code localhost:3000 /manifest.webmanifest      # 200 (el del panel, src/app/manifest.ts)
```

(Por la dirección de la alumna, `/manifest.webmanifest` da 404 hasta que la tarea 14 cree el suyo.)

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

La primera vez es un paso a paso armado desde una lista, `FIRST_TIME`: hoy Tus datos y Conócete (el 3 agrega «Tu plan»). Mientras le falte un paso, `requireAlumna` la manda a `/entrar`, que abre ese paso.

**Files:**
- Create: `src/lib/alumna/legal.ts`
- Create: `src/lib/alumna/profile.ts`
- Create: `src/lib/alumna/first-time.ts`
- Create: `src/lib/alumna/student.ts`
- Create: `src/lib/alumna/session.ts`
- Create: `src/lib/alumna/action.ts`
- Create: `src/lib/alumna/safe-return.ts`
- Create: `src/lib/alumna/in-app.ts`
- Create: `src/app/alumna/_acciones/perfil.ts`
- Create: `src/app/alumna/_acciones/entrada.ts`
- Test: `tests/alumna-profile.test.ts`
- Test: `tests/alumna-entry.test.ts`
- Test: `tests/alumna-first-time.test.ts`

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
    expect(await loadAlumna(db, id)).toMatchObject({ id, email: 'sofia@prueba.mx', name: '', profileComplete: false, healthAskedAt: null, firstTime: { key: 'datos', name: 'Tus datos', n: 1, of: 2 } });
    await saveProfile(db, id, DATOS, NOW);
    expect(await loadAlumna(db, id)).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', memberSince: '2026-11-25', profileComplete: true, firstTime: { key: 'conocete', name: 'Conócete', n: 2, of: 2 } });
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
export const HEALTH_CONSENT_TEXT = 'Acepto que LÜMA guarde estos datos de salud para cuidar mi clase. Solo los ven mi coach y la gerencia, y puedo borrarlos cuando quiera.';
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

- [ ] **Step 5: El paso a paso de la primera vez, que falla.** Crear `tests/alumna-first-time.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { FIRST_TIME, firstTimeStep, type FirstTimeStepDef } from '@/lib/alumna/first-time';

const nueva = { profileComplete: false, healthAskedAt: null };
const conDatos = { profileComplete: true, healthAskedAt: null };
const termino = { profileComplete: true, healthAskedAt: new Date('2026-12-01T15:00:00Z') };

describe('el paso a paso de la primera vez', () => {
  it('trae Tus datos y Conócete, en ese orden', () => {
    expect(FIRST_TIME.map((s) => [s.key, s.name])).toEqual([
      ['datos', 'Tus datos'],
      ['conocete', 'Conócete'],
    ]);
  });

  it('una alumna nueva empieza en Tus datos: paso 1 de 2', () => {
    expect(firstTimeStep(nueva)).toEqual({ key: 'datos', name: 'Tus datos', n: 1, of: 2 });
  });

  it('con sus datos sigue Conócete: paso 2 de 2', () => {
    expect(firstTimeStep(conDatos)).toEqual({ key: 'conocete', name: 'Conócete', n: 2, of: 2 });
  });

  it('si ya guardó o saltó Conócete, terminó', () => {
    expect(firstTimeStep(termino)).toBeNull();
  });

  it('un paso que se agrega en medio (como «Tu plan» del 3) entra en la cuenta', () => {
    const plan: FirstTimeStepDef = { key: 'plan', name: 'Tu plan', order: 50, applies: () => true, done: () => false };
    expect(firstTimeStep(conDatos, [...FIRST_TIME, plan])).toEqual({ key: 'plan', name: 'Tu plan', n: 2, of: 3 });
    expect(firstTimeStep(nueva, [...FIRST_TIME, plan])).toEqual({ key: 'datos', name: 'Tus datos', n: 1, of: 3 });
  });

  it('un paso que no le toca no cuenta (quien ya trae clases no ve «Tu plan»)', () => {
    const plan: FirstTimeStepDef = { key: 'plan', name: 'Tu plan', order: 50, applies: () => false, done: () => false };
    expect(firstTimeStep(conDatos, [...FIRST_TIME, plan])).toEqual({ key: 'conocete', name: 'Conócete', n: 2, of: 2 });
  });
});
```

Run: `P test tests/alumna-first-time.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/first-time'».

- [ ] **Step 6: El paso a paso.** Crear `src/lib/alumna/first-time.ts`:

```ts
/*
 * La primera vez de una alumna es un paso a paso (spec 2A, sección 2): Tus datos → Tu plan y pago (3) → Conócete.
 * Se arma desde esta lista, igual que el menú: el 2b pone «Tus datos» y «Conócete»; el 3 agrega «Tu plan» en medio.
 * El letrero «Paso x de N» sale de aquí. Mientras le falte un paso, toda pantalla con cuenta la manda a /entrar,
 * que abre ese paso (src/app/alumna/entrar/entrar-flow.tsx, STEP_SCREENS).
 */

/** Lo que hace falta saber de la alumna para decidir sus pasos. El 3 le agrega lo suyo (si ya trae clases). */
export type FirstTimeFacts = { profileComplete: boolean; healthAskedAt: Date | null };

export type FirstTimeStepDef = {
  key: string;
  /** Como sale en el letrero: «Paso 2 de 3 · Tu plan». */
  name: string;
  /** Su lugar en la fila: Tus datos 10, Conócete 90. «Tu plan» va en medio. */
  order: number;
  /**
   * ¿Este paso le toca? Tiene que dar lo mismo de principio a fin de su primera vez: si cambiara a la mitad
   * (por ejemplo, al pagar), el letrero «Paso x de N» cambiaría de cuenta.
   */
  applies: (a: FirstTimeFacts) => boolean;
  /** ¿Ya lo hizo? */
  done: (a: FirstTimeFacts) => boolean;
};

export const FIRST_TIME: FirstTimeStepDef[] = [
  { key: 'datos', name: 'Tus datos', order: 10, applies: () => true, done: (a) => a.profileComplete },
  // Guardarla o saltarla («Ahora no, se lo digo a mi coach») deja la fecha: ya no se le pide.
  { key: 'conocete', name: 'Conócete', order: 90, applies: () => true, done: (a) => a.healthAskedAt !== null },
];

export type FirstTimeStep = { key: string; name: string; n: number; of: number };

/** El paso que le falta, con su lugar en la cuenta («Paso n de of»), o null si ya terminó la primera vez. */
export function firstTimeStep(a: FirstTimeFacts, steps: FirstTimeStepDef[] = FIRST_TIME): FirstTimeStep | null {
  const mine = steps.filter((s) => s.applies(a)).sort((x, y) => x.order - y.order);
  const i = mine.findIndex((s) => !s.done(a));
  return i < 0 ? null : { key: mine[i].key, name: mine[i].name, n: i + 1, of: mine.length };
}
```

Run: `P test tests/alumna-first-time.test.ts`
Expected: PASS.

- [ ] **Step 7: Leer a la alumna.** Crear `src/lib/alumna/student.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { firstTimeStep, type FirstTimeStep } from '@/lib/alumna/first-time';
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
  /** El paso de la primera vez que le falta (Tus datos, Conócete…); null si ya terminó. */
  firstTime: FirstTimeStep | null;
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
    firstTime: firstTimeStep({ profileComplete: isProfileComplete(row), healthAskedAt: row.healthAskedAt }),
  };
}
```

- [ ] **Step 8: Correrla y verla pasar.**

Run: `P test tests/alumna-profile.test.ts`
Expected: PASS.

- [ ] **Step 9: Prueba de «a dónde regresar» y del navegador de Instagram, que falla.** Crear `tests/alumna-entry.test.ts`:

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

- [ ] **Step 10: Implementar las dos.** Crear `src/lib/alumna/safe-return.ts`:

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

- [ ] **Step 11: La sesión.** Crear `src/lib/alumna/session.ts`:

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

/** Para las pantallas que piden cuenta. Sin sesión, o si le falta un paso de la primera vez, va a Entrar, que abre ese paso. */
export async function requireAlumna(): Promise<Alumna> {
  const alumna = await getAlumna();
  if (!alumna || alumna.firstTime) redirect('/entrar');
  return alumna;
}
```

- [ ] **Step 12: El envoltorio de las acciones.** Crear `src/lib/alumna/action.ts`:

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

- [ ] **Step 13: Las dos acciones de la entrada.** Crear `src/app/alumna/_acciones/perfil.ts`:

```ts
'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { saveProfile } from '@/lib/alumna/profile';

/** Tus datos: guarda sus datos y, la primera vez, que aceptó Términos y Privacidad. */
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

import type { FirstTimeStep } from '@/lib/alumna/first-time';
import { splitName } from '@/lib/alumna/profile';
import { getAlumna } from '@/lib/alumna/session';

export type EntryState = { step: FirstTimeStep | null; email: string; name: string; lastName: string } | null;

/**
 * Después de entrar o de terminar un paso: ¿qué paso de la primera vez le falta? `step` es null si ya terminó.
 * Sin sesión, null. Con Google el nombre llega completo en `name`: se reparte para que lo corrija en Tus datos.
 */
export async function entryStateAction(): Promise<EntryState> {
  const alumna = await getAlumna();
  if (!alumna) return null;
  const names = alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name);
  return { step: alumna.firstTime, email: alumna.email, ...names };
}
```

- [ ] **Step 14: Revisar.**

Run: `P test tests/alumna-profile.test.ts tests/alumna-entry.test.ts tests/alumna-first-time.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 15: Commit.**

```bash
git add src/lib/alumna/legal.ts src/lib/alumna/profile.ts src/lib/alumna/first-time.ts src/lib/alumna/student.ts src/lib/alumna/session.ts src/lib/alumna/action.ts src/lib/alumna/safe-return.ts src/lib/alumna/in-app.ts src/app/alumna/_acciones/perfil.ts src/app/alumna/_acciones/entrada.ts tests/alumna-profile.test.ts tests/alumna-entry.test.ts tests/alumna-first-time.test.ts
git commit -m "Alumnas: sus datos, los términos aceptados, la primera vez y su sesión en el servidor"
```

---

### Task 8: Lo de salud (Conócete), con su permiso

Reglas (spec, sección 2 y 3):

- Para guardar hay que marcar el permiso. Se guarda cuándo lo dio y con qué versión del texto.
- Es Conócete, el último paso de la primera vez (su pantalla está en la tarea 11).
- Se puede saltar. Llenarla o saltarla deja anotado que ya se le pidió, y no se le vuelve a pedir.
- La lesión tiene tres respuestas: Sí (con su «cuál», obligatorio), No o sin contestar. Se guardan distintas (`has_injury` en sí, no o vacío); con No o sin contestar, `injury` queda vacío aunque llegue texto.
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
const SALUD = { hasInjury: true, injury: ' Rodilla derecha operada en 2024 ', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '998 310 2244', consent: true };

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
    expect(await row()).toMatchObject({ hasInjury: true, injury: 'Rodilla derecha operada en 2024', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
    expect((await row()).consentAt?.toISOString()).toBe(NOW.toISOString());
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: true, injury: 'Rodilla derecha operada en 2024', consentAt: NOW });
  });

  it('sin contestar la lesión queda «no contestó», distinto de «No»', async () => {
    await saveHealth(db, id, { ...SALUD, hasInjury: null, injury: '', pregnant: null }, NOW);
    expect(await row()).toMatchObject({ hasInjury: null, injury: '', pregnant: null });
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: null, injury: '' });
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '' }, LATER);
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, injury: '' });
  });

  it('con «Sí» pide cuál; con «No» o sin contestar no guarda el texto', async () => {
    await expect(saveHealth(db, id, { ...SALUD, injury: '   ' }, NOW)).rejects.toMatchObject({ field: 'injury', message: 'Cuéntanos cuál, en pocas palabras.' });
    expect(await row()).toBeUndefined();
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: 'quedó escrito antes de marcar No' }, NOW);
    expect(await row()).toMatchObject({ hasInjury: false, injury: '' });
    await saveHealth(db, id, { ...SALUD, hasInjury: null, injury: 'quedó escrito' }, LATER);
    expect(await row()).toMatchObject({ hasInjury: null, injury: '' });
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
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '', pregnant: true }, LATER);
    const h = await row();
    expect(h).toMatchObject({ hasInjury: false, injury: '', pregnant: true });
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

export const healthSchema = z
  .object({
  /** ¿Tiene alguna lesión o molestia? null = no contestó (distinto de «No»). */
  hasInjury: z.boolean({ error: 'Revisa los datos.' }).nullable(),
  /** Cuál. Solo cuenta con «Sí»; con «No» o sin contestar se guarda vacío. */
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
  })
  // Con «Sí», el cuál es obligatorio (la pantalla lo pide antes; esto cuida al servidor).
  .refine((v) => v.hasInjury !== true || v.injury !== '', { path: ['injury'], message: 'Cuéntanos cuál, en pocas palabras.' })
  .transform((v) => ({ ...v, injury: v.hasInjury === true ? v.injury : '' }));
// (El formato del objeto lo deja Prettier.) Ojo: el `refine` corre solo si los campos pasaron; si el
// permiso falta y la lesión también, el error que sale primero es el del permiso, como hoy.

export type HealthInput = z.input<typeof healthSchema>;

export type Health = {
  /** Sí, No o null (no contestó). */
  hasInjury: boolean | null;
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
    hasInjury: row.hasInjury,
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
  const data = { hasInjury: input.hasInjury, injury: input.injury, pregnant: input.pregnant, emergencyName: input.emergencyName, emergencyPhone: input.emergencyPhone };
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

/** «Ahora no, se lo digo a mi coach»: no guarda nada. */
export async function skipHealth(db: DbOrTx, studentId: string, now: Date): Promise<void> {
  await markAsked(db, studentId, now);
}

/** ¿Falta Conócete? Es el último paso de la primera vez (src/lib/alumna/first-time.ts mira lo mismo). */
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

/** Conócete › Guardar. `sensitive`: si falla, lo escrito no llega al registro del servidor. */
export async function saveHealthAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveHealth(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}

/** «Ahora no, se lo digo a mi coach»: no se le vuelve a pedir. */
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

### Task 9: Las piezas de la línea

Leer antes, en `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/`, `generate-metadata.md` (títulos con `template`) y `generate-viewport.md` (`themeColor` y `viewportFit`). Para la lada: los tipos de `node_modules/@base-ui/react/select/` (partes `Root`, `Trigger`, `Portal`, `Positioner`, `Popup`, `Item`, `ItemText`, `ItemIndicator`; atributos `data-highlighted` y `data-selected`).

La app de la alumna lleva la línea de la web, no la del panel. Los valores salen de «como abre» en los artifacts y ya están medidos en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2b\estilos-calculados.json`. Lo esencial:

| Pieza | Valores |
|---|---|
| Fondo y letra | marfil `#f9f3e8` (`--bg`), carbón `#2c2c2c` (`--ink`); texto Outfit de 17 px; secundario `rgba(44,44,44,.75)` |
| Títulos | Young Serif; en hoja y ventana, 28 px con alto de línea 1.1 |
| Etiqueta chica | 12 px, 600, mayúsculas, espaciado `.2em`, secundario |
| Botón principal | pastilla carbón, letra marfil de 14 px y 500, relleno 13 × 32; pasa a tierra `#9c5449` al pasar el cursor o al tocarlo; se hunde a 97 % al tocarlo |
| Botón de contorno | borde carbón de 1 px; al pasar el cursor se llena de tierra con letra marfil |
| Campo | pastilla blanca de 54 px, borde `rgba(44,44,44,.55)` de 1 px, relleno a los lados de 20 px, letra de 16; etiqueta de 14 y 500 con su ícono de 15 px |
| Hoja (celular) | marfil, radio 24 arriba, relleno 12 · 24 · 24, separación 16, manija de 40 × 4; sombra `0 -8px 40px rgba(44,44,44,.18)` |
| Ventana (computadora) | radio 24, sombra `0 24px 80px rgba(44,44,44,.22)`, velo `rgba(44,44,44,.45)`; anchos: 400 (Entrar y código, relleno 24 · 26 · 20), 440 (Tus datos, el mismo relleno) y 560 (Conócete, relleno 32 · 36 · 28) |
| Casillas del código | seis de 60 px de alto, radio 16, blancas, separación 8; vacía con borde gris, llena con borde carbón, la que sigue con un anillo carbón de 2 px; con error, borde tierra y se sacuden |
| «No / Sí» | pastillas de contorno de 44 px; lo elegido en carbón, que pasa por tierra al tocarlo |
| Casilla del permiso | 24 px, radio 8; marcada en carbón |
| «Paso x de N» | barras de 3 px (las hechas y la actual en carbón) y la etiqueta chica |
| Aviso | ícono de 18 px, letra de 14 en secundario, líneas finas `rgba(44,44,44,.1)` arriba y abajo; el de error, en tierra |

Las hojas suben desde abajo en celular y son una ventana al centro desde 1024 px. **En Entrar, el código, Tus datos y Conócete el contenido es el mismo en los dos anchos** (decisión del usuario del 2026-12-01): lo único que cambia es el contenedor.

Estas piezas no llevan prueba propia: las prueban las pantallas que las usan (tareas 11 a 13).

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml` (`country-flag-icons` como dependencia de desarrollo)
- Create: `src/app/alumna/alumna.css`
- Create: `src/app/alumna/layout.tsx`
- Create: `src/components/alumna/use-desktop.ts`
- Create: `src/components/alumna/marca.tsx`
- Create: `src/components/alumna/button.tsx`
- Create: `src/components/alumna/text-link.tsx`
- Create: `src/components/alumna/field.tsx`
- Create: `src/components/alumna/notice.tsx`
- Create: `src/components/alumna/sheet.tsx`
- Create: `src/components/alumna/code-input.tsx`
- Create: `src/components/alumna/yes-no.tsx`
- Create: `src/components/alumna/consent.tsx`
- Create: `src/components/alumna/step-header.tsx`
- Create: `src/components/alumna/phone-field.tsx`
- Create: `scripts/fotos-alumna.ts`, `scripts/banderas-alumna.ts`
- Create: `public/reservas/estudio-arcos.webp`, `public/reservas/banderas/*.svg` (los generan los scripts)

- [ ] **Step 1: La dependencia de las banderas.**

Run: `P add -D country-flag-icons@1.6.20`
Expected: aparece en `devDependencies` de `package.json` con `1.6.20` exacto (si pnpm le pone `^`, quitarlo a mano y correr `P install`). Solo la usa `scripts/banderas-alumna.ts`: la app no la importa.

- [ ] **Step 2: Los valores de la línea.** Crear `src/app/alumna/alumna.css`:

```css
/*
 * La app de la alumna con la línea de la web. Los valores son los de «como abre» en los artifacts
 * (research\diseno-ui-ux\alumna-linea-web-2026-11-28: linea.css y referencia-2b\estilos-calculados.json).
 * Marfil (--bg), carbón (--ink) y tierra (--em, #9c5449) ya están en globals.css.
 * Las variables van en :root (con :has) y no en [data-alumna]: las hojas y ventanas se pintan fuera de él.
 */
:root:has([data-alumna]) {
  --a-card: #ffffff;
  /* Arena: lo elegido en el menú y en la barra de abajo. */
  --a-sand: #e3dbc9;
  --a-txt2: rgb(44 44 44 / 0.75);
  /* El contorno de los campos. */
  --a-field: rgb(44 44 44 / 0.55);
  /* La línea fina. */
  --a-hair: rgb(44 44 44 / 0.1);
  --a-veil: rgb(44 44 44 / 0.45);
  --a-win: 0 24px 80px rgb(44 44 44 / 0.22);
  --a-up: 0 -8px 40px rgb(44 44 44 / 0.18);
  --a-card-shadow: 0 4px 24px rgb(178 102 90 / 0.06);
  --a-ease: cubic-bezier(0.16, 1, 0.3, 1);
  /* Lo que ocupa abajo la barra del celular (components/alumna/dock.tsx): el contenido deja ese espacio. */
  --a-bottom: 0px;
}

@media (width < 64rem) {
  :root:has([data-alumna-shell]) {
    --a-bottom: calc(76px + env(safe-area-inset-bottom));
    /* Los avisos (sonner) flotan arriba de la barra: usan la misma variable que el panel. */
    --bottom-h: calc(76px + env(safe-area-inset-bottom));
  }
}

/* Las piezas suben al entrar a una pantalla. --i es el orden: cada una 80 ms después. */
@keyframes a-sube {
  from {
    opacity: 0;
    transform: translateY(24px);
  }
}
.a-sube {
  animation: a-sube 0.6s var(--a-ease) calc(var(--i, 0) * 80ms) both;
}

/* Las casillas del código se sacuden si el código no es. */
@keyframes a-tiembla {
  10%,
  90% {
    transform: translateX(-2px);
  }
  20%,
  80% {
    transform: translateX(4px);
  }
  30%,
  50%,
  70% {
    transform: translateX(-7px);
  }
  40%,
  60% {
    transform: translateX(7px);
  }
}
.a-tiembla {
  animation: a-tiembla 0.45s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

/* Lo elegido pasa por tierra al tocarlo y se queda en su color. */
@keyframes a-elige {
  0%,
  40% {
    background-color: var(--em);
    border-color: var(--em);
    color: var(--bg);
  }
}
.a-elige {
  animation: a-elige 0.55s ease both;
}

/* El subrayado que se dibuja al pasar el cursor (.hover-underline de la web). El texto va en un <span>. */
.a-lnk > span {
  position: relative;
  display: inline-block;
}
.a-lnk > span::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: bottom right;
  transition: transform 0.4s cubic-bezier(0.86, 0, 0.07, 1);
}
.a-lnk:hover > span::after,
.a-lnk:focus-visible > span::after {
  transform: scaleX(1);
  transform-origin: bottom left;
}

@media (prefers-reduced-motion: reduce) {
  .a-sube,
  .a-tiembla,
  .a-elige {
    animation: none;
  }
  .a-lnk > span::after {
    transition: none;
  }
}
```

- [ ] **Step 3: El layout.** Crear `src/app/alumna/layout.tsx`:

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
    // La letra de lectura de la línea es de 17 px.
    <div data-alumna className="min-h-dvh bg-background text-[17px] leading-normal text-ink">
      {children}
      {/* Las pruebas de navegador esperan esta marca antes de tocar algo (tests/e2e/helpers.ts). */}
      <HydrationMarker />
    </div>
  );
}
```

- [ ] **Step 4: Saber si es computadora.** Crear `src/components/alumna/use-desktop.ts`:

```ts
'use client';

import { useSyncExternalStore } from 'react';
import { DESKTOP_MQ } from '@/lib/breakpoints';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** ¿La ventana mide 1024 px o más? Decide el ancho de la ventana, no el aparato. Vale null en el servidor y antes de hidratar. */
export function useDesktop(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_MQ).matches,
    () => null,
  );
}
```

- [ ] **Step 5: La marca.** Crear `src/components/alumna/marca.tsx`:

```tsx
import { cn } from '@/lib/utils';

/** «LÜMA» en Young Serif de 24 px, como la cabecera y el menú del diseño (`.marca` de linea.css). */
export function Marca({ className }: { className?: string }) {
  return <span className={cn('font-heading text-2xl leading-8 tracking-[-0.025em] text-ink', className)}>LÜMA</span>;
}
```

- [ ] **Step 6: El botón.** Crear `src/components/alumna/button.tsx`:

```tsx
import { cva, type VariantProps } from 'class-variance-authority';
import { Spinner } from '@/components/publish/spinner';
import { cn } from '@/lib/utils';

/**
 * El botón de la línea de la web (`.btn` de linea.css): pastilla carbón que pasa a tierra al pasar el cursor
 * o al tocarlo, o de contorno, que se llena de tierra. Se hunde un poco al tocarlo. `aButton(...)` da las
 * mismas clases para un <Link>.
 */
export const aButton = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-full border text-sm font-medium whitespace-nowrap no-underline outline-none select-none',
    'transition-[background-color,border-color,color,transform] duration-300 ease-out active:scale-[.97]',
    'focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 aria-busy:cursor-progress',
    'motion-reduce:transition-none motion-reduce:active:scale-100',
    '[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        /** Lo principal: carbón con letra marfil. */
        primary: 'border-transparent bg-ink text-background not-disabled:hover:bg-em not-disabled:active:bg-em',
        /** De contorno: se llena de tierra. */
        outline:
          'border-ink bg-transparent text-ink not-disabled:hover:border-em not-disabled:hover:bg-em not-disabled:hover:text-background not-disabled:active:border-em not-disabled:active:bg-em not-disabled:active:text-background',
      },
      size: {
        md: 'min-h-12 px-8 py-[13px]',
        sm: 'min-h-11 px-6 py-[11px]',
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

- [ ] **Step 7: Las ligas.** Crear `src/components/alumna/text-link.tsx`:

```tsx
import { cn } from '@/lib/utils';

/**
 * Una liga suelta («Cambiar correo», «Ahora no…»): carbón, 500, y la línea se dibuja al pasar el cursor
 * (`.a-lnk` en alumna.css). Para un <Link>, usar `aTextLink` y poner el texto dentro de un <span>.
 */
export const aTextLink =
  'a-lnk inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50';

export function ATextLink({ className, type = 'button', children, ...props }: React.ComponentProps<'button'>) {
  return (
    <button type={type} className={cn(aTextLink, className)} {...props}>
      <span>{children}</span>
    </button>
  );
}

/** Una liga dentro de un texto: con su línea siempre, para que no se distinga solo por el color (lectura 5 del plan). */
export const aInlineLink = 'rounded-sm font-medium text-ink underline decoration-1 underline-offset-[3px] outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ink';
```

- [ ] **Step 8: El campo y el aviso.** Crear `src/components/alumna/field.tsx`:

```tsx
import { Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** El campo de la línea: pastilla blanca de 54 px con borde fino (`.inp` de linea.css). */
export const A_INPUT =
  'h-[54px] w-full min-w-0 rounded-full border border-(--a-field) bg-(--a-card) px-5 text-base text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-ink/50 hover:border-ink focus-visible:border-ink focus-visible:shadow-[0_0_0_1px_var(--ink)] aria-invalid:border-em motion-reduce:transition-none';

/** La misma pieza para una lista (`select-chevron` está en globals.css). */
export const A_SELECT = cn(A_INPUT, 'select-chevron appearance-none pr-10 pl-4');

/** El cuadro para escribir varias líneas. */
export const A_AREA = cn(A_INPUT, 'h-auto min-h-[84px] resize-none rounded-[20px] py-3.5');

/** La etiqueta: 14 px y 500, con su ícono de línea a la izquierda si lo lleva. */
export function ALabel({ htmlFor, icon: Icon, children }: { htmlFor: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
      {Icon ? <Icon aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} /> : null}
      {children}
    </label>
  );
}

/** Lo que falta o está mal en un campo: debajo de él, con un ícono y en tierra (sin caja de color). */
export function AFieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-center gap-2 text-sm leading-[1.4] font-medium text-em">
      <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
      {children}
    </p>
  );
}

export function AInput({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(A_INPUT, className)} {...props} />;
}

type FieldProps = Omit<React.ComponentProps<'input'>, 'id'> & { id: string; label: string; icon?: LucideIcon; error?: string };

/** Etiqueta, campo y, si lo hay, su error debajo (lo anuncia el lector de pantalla). */
export function AField({ id, label, icon, error, ...input }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ALabel htmlFor={id} icon={icon}>
        {label}
      </ALabel>
      <AInput id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...input} />
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}
```

Crear `src/components/alumna/notice.tsx`:

```tsx
import { Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Un aviso de la línea (`.nota` de linea.css): ícono, letra y una línea fina arriba y otra abajo. Sin caja
 * ni franja de color. El de error va en tierra y lo anuncia el lector de pantalla.
 */
export function ANotice({ tone = 'info', icon: Icon = Info, className, children }: { tone?: 'info' | 'error'; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  const error = tone === 'error';
  return (
    <div role={error ? 'alert' : undefined} className={cn('flex items-center gap-3 border-y py-3.5 text-sm leading-normal', error ? 'border-em/35 text-em' : 'border-(--a-hair) text-(--a-txt2)', className)}>
      <Icon aria-hidden className={cn('size-[18px] shrink-0', error ? 'text-em' : 'text-ink')} strokeWidth={1.6} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
```

- [ ] **Step 9: La hoja (celular) o ventana (computadora).** Crear `src/components/alumna/sheet.tsx`:

```tsx
'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { sheetDragOffset, shouldCloseOnDrag } from '@/components/kit/sheet-drag';
import { cn } from '@/lib/utils';

/** El ancho de la ventana en computadora, como el diseño: 400 (Entrar, código), 440 (Tus datos) y 560 (Conócete). */
const SIZE = {
  sm: 'lg:w-[400px] lg:px-[26px] lg:pt-6 lg:pb-5',
  md: 'lg:w-[440px] lg:px-[26px] lg:pt-6 lg:pb-5',
  lg: 'lg:w-[560px] lg:px-9 lg:pt-8 lg:pb-7',
} as const;

export type ASheetSize = keyof typeof SIZE;

type SheetContext = { closable: boolean; heading: RefObject<HTMLHeadingElement | null> };
const Context = createContext<SheetContext | null>(null);

function useSheet(): SheetContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('Esta pieza va dentro de <ASheet>');
  return ctx;
}

export type ASheetProps = {
  open: boolean;
  /** Al pedir cerrarla (la ✕, Esc, tocar fuera o arrastrarla hacia abajo). Sin esto no se cierra. */
  onClose?: () => void;
  size?: ASheetSize;
  /** <ASheetHeader>, el contenido y, si lleva, <ASheetFooter>. */
  children: ReactNode;
};

/**
 * La hoja que sube en el celular (`.hoja` de linea.css) y la ventana al centro en computadora (`.ln.pc .hoja`).
 * Todo su contenido se desplaza junto si no cabe. Puede cambiar de contenido sin cerrarse: cada paso pone su encabezado.
 */
export function ASheet({ open, onClose, size = 'sm', children }: ASheetProps) {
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
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={heading}
          data-dragging={drag?.dragging ? '' : undefined}
          style={dragStyle}
          className={cn(
            // Celular: la hoja pegada abajo.
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[24px] bg-background px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] text-[17px] leading-normal text-ink shadow-(--a-up) outline-none [scrollbar-width:none]',
            'transition-[translate,opacity] duration-500 ease-(--a-ease) data-dragging:transition-none motion-reduce:transition-none',
            'data-ending-style:translate-y-[105%] data-starting-style:translate-y-[105%]',
            // Computadora: la ventana al centro, que sube un poco al abrir.
            'lg:inset-0 lg:m-auto lg:h-fit lg:max-h-[90dvh] lg:rounded-[24px] lg:shadow-(--a-win)',
            'lg:data-ending-style:translate-y-6 lg:data-ending-style:opacity-0 lg:data-starting-style:translate-y-6 lg:data-starting-style:opacity-0',
            SIZE[size],
          )}
        >
          {/* La manija, para arrastrar hacia abajo (solo celular). La ✕ hace lo mismo para quien no arrastra. */}
          <div
            aria-hidden
            className={cn('-mt-1 flex h-4 shrink-0 touch-none items-center justify-center lg:hidden', closable && 'cursor-grab')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onLostPointerCapture={onPointerEnd}
          >
            <span className="h-1 w-10 rounded-full bg-ink/20" />
          </div>
          <Context.Provider value={{ closable, heading }}>{children}</Context.Provider>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** «Paso x de N» si lo lleva, el título en Young Serif de 28 px, el texto de abajo y la ✕ en un círculo carbón si se puede cerrar. */
export function ASheetHeader({ step, title, lead }: { step?: ReactNode; title: ReactNode; lead?: ReactNode }) {
  const { closable, heading } = useSheet();
  // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo.
  useEffect(() => {
    heading.current?.focus();
  }, [heading]);
  return (
    <>
      {step}
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Dialog.Title ref={heading} tabIndex={-1} className="font-heading text-[28px] leading-[1.1] text-ink outline-none">
            {title}
          </Dialog.Title>
          {lead ? <Dialog.Description className="text-[17px] leading-normal text-(--a-txt2)">{lead}</Dialog.Description> : null}
        </div>
        {closable ? (
          <Dialog.Close
            aria-label="Cerrar"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
          >
            <X aria-hidden className="size-[18px]" />
          </Dialog.Close>
        ) : null}
      </div>
    </>
  );
}

/** El pie (`.pie` de linea.css): centrado, con 8 px entre piezas. */
export function ASheetFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-center gap-2 text-center">{children}</div>;
}
```

Diferencia con el diseño, por accesibilidad: la ✕ mide 44 px (el diseño, 40).

- [ ] **Step 10: Las casillas del código.** Crear `src/components/alumna/code-input.tsx`:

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
  /** El código no era: las casillas van en tierra. */
  error?: boolean;
  /** Sube con cada error, para que las casillas se sacudan otra vez. */
  shake?: number;
  /** El id del mensaje de error, si lo hay. */
  errorId?: string;
};

/**
 * Seis casillas para el código (`.cod` de linea.css). Por dentro es un solo campo, transparente y encima de
 * las casillas: así el teléfono ofrece pegar el código del correo y el lector de pantalla lee un campo.
 */
export function ACodeInput({ value, onChange, onComplete, disabled, error, shake = 0, errorId }: Props) {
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
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className="peer absolute inset-0 z-10 size-full cursor-text text-base opacity-0 disabled:cursor-progress"
      />
      {/* La key cambia con cada error: así la animación de sacudirse corre otra vez. */}
      <div aria-hidden key={shake} className={cn('flex gap-2 peer-focus:[&>[data-next]]:shadow-[0_0_0_2px_var(--ink)]', shake > 0 && error && 'a-tiembla')}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            data-next={!disabled && !error && i === value.length ? '' : undefined}
            className={cn(
              'grid h-[60px] min-w-0 flex-1 place-items-center rounded-2xl border bg-(--a-card) font-heading text-2xl leading-none text-ink transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none',
              error ? 'border-em' : value[i] ? 'border-ink' : 'border-(--a-field)',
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

- [ ] **Step 11: «No / Sí», la casilla del permiso y «Paso x de N».** Crear `src/components/alumna/yes-no.tsx`:

```tsx
'use client';

import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  question: string;
  icon?: LucideIcon;
  /** null = todavía no contesta (nacen sin marcar). */
  value: boolean | null;
  onChange: (value: boolean) => void;
};

/**
 * Una pregunta con «No / Sí» en el mismo renglón (Conócete: `.pv-qr` y `.opc2.mini` de linea.css). Lo elegido va
 * en carbón y, al tocarlo, pasa por tierra (`.a-elige`).
 */
export function AYesNo({ id, question, icon: Icon, value, onChange }: Props) {
  // Solo lo que se acaba de tocar pasa por tierra; lo que ya venía elegido no.
  const [touched, setTouched] = useState<boolean | null>(null);
  return (
    <div className="flex items-center justify-between gap-3">
      <p id={id} className="flex min-w-0 items-center gap-2.5 text-[17px] leading-normal font-medium text-ink">
        {Icon ? <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.6} /> : null}
        {question}
      </p>
      <div role="group" aria-labelledby={id} className="flex shrink-0 gap-2">
        {(
          [
            [false, 'No'],
            [true, 'Sí'],
          ] as const
        ).map(([option, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={value === option}
            onClick={() => {
              setTouched(option);
              onChange(option);
            }}
            className={cn(
              'min-h-11 min-w-[60px] rounded-full border border-ink px-[18px] text-sm font-medium text-ink outline-none transition-[background-color,border-color,color] duration-300',
              'active:border-em active:bg-em active:text-background focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
              'aria-pressed:bg-ink aria-pressed:text-background',
              value === option && touched === option && 'a-elige',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
```

Crear `src/components/alumna/consent.tsx`:

```tsx
import { Check } from 'lucide-react';
import { AFieldError } from '@/components/alumna/field';

type Props = {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  /** El texto del permiso. Puede llevar una liga: va fuera del control, dentro de la etiqueta. */
  children: React.ReactNode;
};

/**
 * La casilla del permiso (`.casilla` de linea.css): 24 px, radio 8, marcada en carbón. Por dentro es una casilla
 * del navegador: se marca con el teclado y con el texto, y el lector de pantalla la lee como tal.
 */
export function AConsent({ id, checked, onChange, error, children }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          aria-hidden
          className="mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-lg border border-(--a-field) text-transparent transition-colors duration-300 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-aria-invalid:border-em motion-reduce:transition-none"
        >
          <Check className="size-4" strokeWidth={2.4} />
        </label>
        <label htmlFor={id} className="min-w-0 cursor-pointer text-sm leading-normal text-(--a-txt2)">
          {children}
        </label>
      </div>
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}
```

Crear `src/components/alumna/step-header.tsx`:

```tsx
import { cn } from '@/lib/utils';

/** «Paso 2 de 3 · Tu plan», con sus barras arriba (`pasoCab` en pantallas.js, forma «barras»). */
export function AStepHeader({ n, of, name }: { n: number; of: number; name: string }) {
  return (
    <div className="flex flex-col gap-3.5">
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: of }, (_, i) => (
          <i key={i} className={cn('h-[3px] flex-1 rounded-sm', i < n ? 'bg-ink' : 'bg-ink/15')} />
        ))}
      </div>
      <p className="text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
        Paso {n} de {of} · {name}
      </p>
    </div>
  );
}
```

- [ ] **Step 12: El celular con su lada.** Crear `src/components/alumna/phone-field.tsx`:

```tsx
'use client';

import { Select } from '@base-ui/react/select';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AFieldError, ALabel } from '@/components/alumna/field';
import { callingCode, countryOptions, digitsOf, formatNational, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const noop = () => () => {};
/** Los nombres de los países los da cada navegador y no siempre son los del servidor: la lista se arma ya en la pantalla. */
const useOnClient = () => useSyncExternalStore(noop, () => true, () => false);

/** La bandera en círculo (`.band` de linea.css). Si un país no trae bandera, el círculo queda vacío. */
function Bandera({ code }: { code: CountryCode }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG chico ya en public/reservas/banderas (scripts/banderas-alumna.ts)
    <img
      src={`/reservas/banderas/${code}.svg`}
      alt=""
      width={22}
      height={22}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
      className="size-[22px] shrink-0 rounded-full bg-(--a-sand) object-cover shadow-[0_0_0_1px_rgb(44_44_44/.16)]"
    />
  );
}

type Props = {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** "+52 998 214 5530" o vacío. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

/**
 * El celular con su país (`celH` en pantallas.js, forma «bandera»): la bandera y la lada a la izquierda, que abren
 * la lista de países (nace en México; México, Estados Unidos y Canadá arriba), y el número, que se acomoda solo con
 * sus espacios. Guarda en formato internacional: "+52 998 214 5530". La lógica es la del campo del panel
 * (src/components/phone-field.tsx y src/lib/phone.ts); aquí cambia la pieza.
 */
export function APhoneField({ id, label, icon, value, onChange, error }: Props) {
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(value).country);
  const { country, national } = splitPhone(value, prefer);
  const shown = formatNational(country, national);
  const onClient = useOnClient();
  const options = useMemo(() => (onClient ? countryOptions() : []), [onClient]);
  const name = options.find((o) => o.code === country)?.name ?? country;
  const input = useRef<HTMLInputElement>(null);
  // Cuántos dígitos quedan antes del cursor: al acomodar los espacios, el cursor no salta al final.
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = input.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    let pos = 0;
    for (let seen = 0; pos < shown.length && seen < caret.current; pos++) if (/\d/.test(shown[pos])) seen++;
    caret.current = null;
    el.setSelectionRange(pos, pos);
  });

  function type(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    // Pegaron el número completo: la lada pasa a su lugar.
    if (raw.trim().startsWith('+')) {
      const pasted = splitPhone(raw, country);
      setPrefer(pasted.country);
      onChange(joinPhone(pasted.country, pasted.national));
      return;
    }
    caret.current = digitsOf(raw.slice(0, e.target.selectionStart ?? raw.length)).length;
    onChange(joinPhone(country, raw));
  }

  function pick(next: CountryCode) {
    setPrefer(next);
    onChange(joinPhone(next, national));
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ALabel htmlFor={id} icon={icon}>
        {label}
      </ALabel>
      <div
        className={cn(
          'flex h-[54px] w-full items-stretch rounded-full border bg-(--a-card) transition-[border-color,box-shadow] duration-200 hover:border-ink has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_1px_var(--ink)] motion-reduce:transition-none',
          error ? 'border-em' : 'border-(--a-field)',
        )}
      >
        <Select.Root value={country} onValueChange={(next) => next && pick(next as CountryCode)}>
          <Select.Trigger
            aria-label={`País: ${name}, +${callingCode(country)}. Cambiar`}
            className="flex shrink-0 items-center gap-2 rounded-l-full border-r border-(--a-hair) pr-3 pl-4 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-inset"
          >
            <Bandera code={country} />
            <span className="tabular-nums">+{callingCode(country)}</span>
            <ChevronDown aria-hidden className="size-4 text-(--a-txt2)" strokeWidth={1.6} />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} align="start" alignItemWithTrigger={false} className="z-50 outline-none">
              <Select.Popup className="max-h-[min(360px,var(--available-height))] w-[min(calc(100vw-32px),300px)] overflow-y-auto rounded-[18px] bg-(--a-card) p-1.5 shadow-[0_16px_48px_rgb(44_44_44/.18),0_0_0_1px_rgb(44_44_44/.06)] outline-none">
                {options.map((o) => (
                  <Select.Item
                    key={o.code}
                    value={o.code}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl pr-3 pl-2 text-[15px] text-ink outline-none select-none data-highlighted:bg-[color-mix(in_srgb,var(--a-sand)_50%,var(--a-card))] data-selected:bg-background"
                  >
                    <Bandera code={o.code} />
                    <Select.ItemText className="min-w-0 flex-1 truncate">{o.name}</Select.ItemText>
                    <span className="text-(--a-txt2) tabular-nums">+{o.calling}</span>
                    <Select.ItemIndicator>
                      <Check aria-hidden className="size-4" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        <input
          ref={input}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={shown}
          onChange={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-w-0 flex-1 rounded-r-full bg-transparent px-3.5 text-base text-ink tabular-nums outline-none"
        />
      </div>
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}
```

Si los tipos de `Select` no aceptan algo de lo de arriba (por ejemplo `align` en `Positioner`), revisar sus `.d.ts` en `node_modules/@base-ui/react/select/` y ajustar el nombre del atributo, no la forma.

- [ ] **Step 13: La foto y las banderas.** Crear `scripts/fotos-alumna.ts`:

```ts
/**
 * La foto fija de la app de la alumna (public/reservas), a partir de las de la web. Se corre a mano cuando cambie:
 *   pnpm exec tsx scripts/fotos-alumna.ts <carpeta de la web>
 * - estudio-arcos.webp: la columna del estudio en el horario sin cuenta de computadora (`pubPc` en el diseño).
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const FOTOS = [['public/images/studio/studio-arcos.webp', 'estudio-arcos.webp', 900]] as const;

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

Crear `scripts/banderas-alumna.ts`:

```ts
/**
 * Las banderas de la lada (public/reservas/banderas/<país>.svg), copiadas de country-flag-icons. Se usan las
 * cuadradas (1x1) si el paquete las trae, porque se recortan en círculo; si no, las de 3x2. Se corre a mano
 * cuando se actualice el paquete:
 *   pnpm exec tsx scripts/banderas-alumna.ts
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getCountries } from 'libphonenumber-js/min';

const base = resolve('node_modules/country-flag-icons');
const from = existsSync(resolve(base, '1x1')) ? resolve(base, '1x1') : resolve(base, '3x2');
const out = resolve('public/reservas/banderas');
mkdirSync(out, { recursive: true });

let copied = 0;
const missing: string[] = [];
for (const code of getCountries()) {
  const file = resolve(from, `${code}.svg`);
  if (!existsSync(file)) {
    missing.push(code);
    continue;
  }
  copyFileSync(file, resolve(out, `${code}.svg`));
  copied++;
}
console.log(`${copied} banderas en public/reservas/banderas (de ${from.endsWith('1x1') ? '1x1' : '3x2'})`);
if (missing.length) console.log(`Sin bandera (su círculo queda vacío): ${missing.join(', ')}`);
```

Run: `P exec tsx scripts/fotos-alumna.ts ../../web`
Expected: `estudio-arcos.webp: …` y el archivo en `public/reservas/`. Desde este worktree la carpeta de la web es `../../web`.

Run: `P exec tsx scripts/banderas-alumna.ts`
Expected: unas 240 banderas en `public/reservas/banderas/` (`MX.svg`, `US.svg`, `CA.svg`…) y, si hay, la lista de los países sin bandera.

- [ ] **Step 14: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 15: Commit.**

```bash
git add package.json pnpm-lock.yaml src/app/alumna/alumna.css src/app/alumna/layout.tsx src/components/alumna scripts/fotos-alumna.ts scripts/banderas-alumna.ts public/reservas
git commit -m "Alumnas: las piezas de la línea de la web (botón, campo, hoja o ventana, código, No / Sí, permiso, pasos y lada)"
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
    // La app de las alumnas. Sofía ya terminó la primera vez (sus datos y Conócete): con ella entra alumna.setup.ts.
    // Carla también: es solo para la prueba de cerrar sesión (cuenta.alumna.ts), que deja su sesión sin valor.
    const datos = { emailVerified: true, phone: '+52 998 214 5530', birthDate: '1995-03-14', termsAcceptedAt: new Date(), termsVersion: '2026-11', memberSince: '2026-08-03', healthAskedAt: new Date() };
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

/** En Entrar: escribe el correo y pide el código. */
export async function pedirCodigo(page: Page, correo: string) {
  await page.getByLabel('Tu correo').fill(correo);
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
    for (const path of ['/alumna', '/alumna/entrar', '/alumna/manifest.webmanifest', '/api/alumna/auth/ok', '/sw.js', '/mis-clases', '/cuenta']) {
      expect(await codigoDe(page, `${PANEL_URL}${path}`), path).toBe(404);
    }
  });

  test('por la dirección del panel, el manifiesto es el del panel', async ({ page }) => {
    // Con page.request y no con pedir(): es otra dirección y un fetch desde la página chocaría con CORS.
    const res = await page.request.get(`${PANEL_URL}/manifest.webmanifest`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'LÜMA Pilates · Panel', start_url: '/panel' });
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

### Task 11: La primera vez: Entrar, el código, Tus datos y Conócete

Todo vive en `/entrar`, que es el horario sin cuenta con una sola hoja (celular) o ventana (computadora) encima. La hoja cambia de contenido sin cerrarse (spec, sección 5, «Entrar y cuenta nueva»):

| Lo que se ve | Renglón del diseño (computadora) | Ventana | Se cierra |
|---|---|---|---|
| Entrar: «Qué gusto verte.» | 2 · Entrar (`compu-2-entrar.png`) | 400 px | Sí: lleva a `/` |
| Escribe tu código | 3 · Código (`compu-3-codigo.png` y `compu-3-codigo-equivocado.png`) | 400 px | Sí: regresa a Entrar |
| Paso 1 · Tus datos | 4 · Tus datos (`compu-4-tus-datos.png`) | 440 px | No |
| Paso N · Conócete | 7 · Conócete (`compu-7-conocete.png`) | 560 px | No (se salta con «Ahora no…») |

Las capturas están en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2b\`. En celular es el mismo contenido en la hoja que sube.

**Ajustes que trajo la ejecución de las tareas 1 a 9 (leer antes de empezar):**

- **Google:** «Continuar con Google» manda `errorCallbackURL` a una pantalla propia (por ejemplo `/entrar?error=google`). Si la cuenta está en pausa o el correo de Google no está verificado, Better Auth regresa con `?error=…` (`unable_to_create_user`, `unable_to_create_session`); sin `errorCallbackURL` caería en `/api/alumna/auth/error`. Mostrar un aviso amable con las piezas que hay.
- **Pedir código** siempre con `type: 'sign-in'` (otro tipo responde 400). **Entrar** con `signIn.emailOtp({ email, otp })` sin `name` ni `image` (si llega `image`, responde 400).
- **Botón ocupado:** `AButton` con `loading` ya no se apaga (usa `aria-disabled` y bloquea el clic, para no perder el foco). Donde este plan pasa además `disabled={busy !== null}` al botón principal (Entrar, Conócete), pasarlo solo al **otro** botón.
- **El código:** la hoja ya no le roba el foco al campo del código; la prueba de navegador debe comprobar que al pasar de Entrar al código se puede teclear de inmediato.
- **Conócete:** «no contestó» se manda como `null` (no omitir el campo: si falta, responde «Revisa los datos.»).

Cómo se mueve:

- Sin sesión, `/entrar` empieza en Entrar. Con sesión y un paso pendiente, empieza en ese paso. Con sesión y sin pasos pendientes, manda a donde iba.
- Después del código, y después de cada paso, pregunta al servidor qué sigue (`entryStateAction`): el paso que falta o, si ya no hay, la página se va completa a su destino (`window.location.assign`), así el armazón se pinta ya con su sesión.
- Qué pantalla corresponde a cada paso lo dice `STEP_SCREENS` en `entrar-flow.tsx`. El 3 agrega ahí «plan».
- Tus datos no se cierra: su salida es «Usar otro correo», que cierra la sesión y vuelve a Entrar.
- El texto del código equivocado es el del usuario: «Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?» (la captura de referencia todavía dice «¿Lo intentas otra vez?»).

Además, esta tarea deja `/` en su forma mínima: sin cuenta, el marco del horario sin cuenta (`Vitrina`); con cuenta, el título «Horario». El armazón llega en la tarea 12 y el horario, en el 2c.

**Files:**
- Create: `src/lib/alumna/auth-messages.ts`
- Create: `src/components/alumna/vitrina.tsx`
- Create: `src/components/alumna/conocete-form.tsx`
- Create: `src/app/alumna/entrar/page.tsx`
- Create: `src/app/alumna/entrar/entrar-flow.tsx`
- Create: `src/app/alumna/entrar/email-step.tsx`
- Create: `src/app/alumna/entrar/code-step.tsx`
- Create: `src/app/alumna/entrar/profile-step.tsx`
- Create: `src/app/alumna/entrar/conocete-step.tsx`
- Create: `src/app/alumna/entrar/legal-line.tsx`
- Create: `src/app/alumna/(app)/layout.tsx`
- Create: `src/app/alumna/(app)/page.tsx`
- Test: `tests/alumna-entry.test.ts` (se amplía)
- Test: `tests/alumna-conocete.test.ts`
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
    [{ status: 400, code: 'INVALID_OTP' }, 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?'],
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
  // El texto que eligió el usuario el 2026-12-01.
  INVALID_OTP: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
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

// Sofía ya terminó la primera vez (scripts/e2e-prepare.ts): entra una vez y las demás pruebas usan su sesión.
setup('sesión de la alumna', async ({ page }) => {
  await visit(page, '/entrar');
  await pedirCodigo(page, SOFIA);
  await escribirCodigo(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible({ timeout: 60_000 });
  await page.context().storageState({ path: ALUMNA });
});
```

Crear `tests/e2e/entrar.alumna.ts`:

```ts
import { expect, test, type Locator, type Page } from '@playwright/test';
import { CODIGO, PANEL_URL, correoDe, escribirCodigo, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

/** Entra con un correo nuevo y llega a Tus datos. */
async function cuentaNueva(page: Page, nombre: string, entrar = '/entrar'): Promise<Locator> {
  await visit(page, entrar);
  await pedirCodigo(page, correoDe(page, nombre));
  await escribirCodigo(page);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  return hoja;
}

/** Llena Tus datos y sigue. */
async function llenarDatos(hoja: Locator) {
  await hoja.getByLabel('Nombre', { exact: true }).fill('Renata');
  await hoja.getByLabel('Apellido').fill('Solís');
  await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
  await hoja.getByLabel('Día').fill('14');
  await hoja.getByLabel('Mes').selectOption('03');
  await hoja.getByLabel('Año').fill('1995');
  await hoja.getByRole('button', { name: 'Continuar' }).click();
  await expect(hoja.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
}

test.describe('Entrar', () => {
  test('sin cuenta se ve el horario, y Entrar va encima', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await revisarAccesibilidad(page);

    await page.getByRole('link', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    await expect(hoja.getByText('Con tu correo entras a tu cuenta o creas una nueva.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Continuar con Google' })).toBeVisible();
    await expect(hoja.getByText(/Al continuar aceptas los/)).toBeVisible();
    await revisarAccesibilidad(page);

    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/3100\/$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('cuenta nueva: código, Tus datos y Conócete, de punta a punta', async ({ page }) => {
    const correo = correoDe(page, 'nueva');
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await expect(page.getByText(`Lo mandamos a ${correo}.`)).toBeVisible();
    await revisarAccesibilidad(page);

    await escribirCodigo(page);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByText('Paso 1 de 2 · Tus datos')).toBeVisible();
    await revisarAccesibilidad(page);

    // Sin sus datos no pasa, y dice qué falta junto al campo.
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByText('Escribe tu nombre.')).toBeVisible();
    await llenarDatos(hoja);

    await expect(hoja.getByText('Paso 2 de 2 · Conócete')).toBeVisible();
    await revisarAccesibilidad(page);
    const lesion = hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
    await lesion.getByRole('button', { name: 'Sí' }).click();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
    await hoja.getByLabel('Cuéntanos cuál').fill('Rodilla derecha operada en 2024');
    await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
    await hoja.getByLabel('Su nombre').fill('Laura Martínez');
    await hoja.getByLabel('Su celular').fill('998 310 2244');

    // Sin la casilla no guarda, y lo dice junto a ella.
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('Marca la casilla para guardar tus datos de salud.')).toBeVisible();
    await hoja.getByText(/Acepto que LÜMA guarde estos datos de salud/).click();
    await expect(hoja.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).toBeChecked();
    await hoja.getByRole('button', { name: 'Guardar' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
    await expect(page).toHaveURL(/3100\/$/);
    // Ya terminó la primera vez: Entrar no se le vuelve a enseñar.
    await page.goto('/entrar');
    await expect(page).toHaveURL(/3100\/$/);
  });

  test('Conócete se puede saltar y no se le vuelve a pedir', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'salta');
    await llenarDatos(hoja);
    await hoja.getByRole('button', { name: 'Ahora no, se lo digo a mi coach' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
    await page.goto('/entrar');
    await expect(page).toHaveURL(/3100\/$/);
  });

  test('si cierra a la mitad, al volver sigue en el paso donde se quedó', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'mitad');
    await llenarDatos(hoja);
    await page.goto('/');
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
    await expect(page.getByText('Paso 2 de 2 · Conócete')).toBeVisible();
  });

  test('si llegó tocando una clase, Conócete la lleva a elegir su lugar', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'clase', '/entrar?volver=/clase/demo');
    await llenarDatos(hoja);
    await expect(hoja.getByRole('button', { name: 'Guardar y elegir mi lugar' })).toBeVisible();
  });

  test('un código equivocado: las casillas se sacuden y lo dice pegado a ellas', async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, 'equivocado'));
    await escribirCodigo(page, '000000');
    await expect(page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviarme otro código' })).toBeVisible();
    await escribirCodigo(page, CODIGO);
    await expect(page.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  });

  test('Tus datos no se puede cerrar; «Usar otro correo» la saca de esa cuenta', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'otro-correo');
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await expect(hoja.getByText(correoDe(page, 'otro-correo'))).toBeVisible();

    await hoja.getByRole('button', { name: 'Usar otro correo' }).click();
    await expect(page.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    // Ya sin sesión: la dirección sola vuelve a ser el horario sin cuenta.
    await page.goto('/');
    await expect(page).toHaveURL(/3100\/$/);
  });

  test('cada dirección tiene su propia entrada', async ({ page }) => {
    await page.goto(`${PANEL_URL}/entrar`);
    await expect(page.locator('#password')).toBeVisible();
    await visit(page, '/entrar');
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
    await expect(page.locator('#password')).toHaveCount(0);
  });
});

test.describe('Entrar, dentro de Instagram', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 18_1; es_MX)' });

  test('solo ofrece el código y dice cómo abrirla en el navegador', async ({ page }) => {
    await visit(page, '/entrar');
    await expect(page.getByText('Estás dentro de Instagram.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar con Google' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviarme un código' })).toBeVisible();
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
Expected: FAIL. `alumna.setup.ts` no llega a «Horario»: `/entrar` todavía responde 404.

- [ ] **Step 4: El horario sin cuenta (su marco).** Crear `src/components/alumna/vitrina.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/reservas (scripts/fotos-alumna.ts) */
import { Clock, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { Marca } from '@/components/alumna/marca';

/** Una pastilla blanca de dato (`.dato` de linea.css). */
function Dato({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm leading-5 font-medium whitespace-nowrap">
      <Icon aria-hidden className="size-4" strokeWidth={1.6} />
      {children}
    </span>
  );
}

/**
 * El horario sin cuenta (renglón 1 de computadora, `pubPc` en el diseño; `compu-1-horario-sin-cuenta.png`): la
 * cabecera con un solo botón «Entrar» y, en computadora, la columna del estudio con su foto alta. El 2b trae
 * solo este marco; el 2c le pone dentro (como hijos) el horario de la semana y, abajo, los precios.
 */
export function Vitrina({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex w-full max-w-[1280px] items-center gap-4 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 lg:gap-8 lg:px-20 lg:py-4">
        <Marca />
        <span className="hidden text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase lg:inline">Pilates Reformer · Cancún</span>
        <span className="flex-1" />
        <Link href="/entrar" className={aButton({ size: 'sm' })}>
          Entrar
        </Link>
      </header>
      <div className="mx-auto w-full max-w-[1200px] lg:grid lg:grid-cols-[284px_minmax(0,1fr)] lg:gap-12 lg:px-10 lg:pt-6 lg:pb-16">
        <aside className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            {/* En celular el título lo pone el horario (2c); aquí queda solo para el lector de pantalla. */}
            <h1 className="sr-only lg:not-sr-only lg:font-heading lg:text-[34px] lg:leading-[1.1] lg:tracking-[-0.025em]">Tu lugar en el reformer.</h1>
            <p className="hidden text-base leading-[1.625] text-(--a-txt2) lg:block">Pilates Reformer en Cancún. Clases de 50 minutos, máximo 5 personas.</p>
          </div>
          <div className="hidden flex-wrap gap-3 lg:flex">
            <Dato icon={Clock}>50 min</Dato>
            <Dato icon={Users}>Máx. 5 personas</Dato>
          </div>
          <img src="/reservas/estudio-arcos.webp" alt="El salón del estudio, con sus espejos de arco" className="hidden aspect-[284/424] w-full rounded-[24px] object-cover lg:block" />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: El renglón legal.** Crear `src/app/alumna/entrar/legal-line.tsx`:

```tsx
import { aInlineLink } from '@/components/alumna/text-link';
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';

/** «Al continuar aceptas…», al pie de Entrar. Las ligas abren la web del estudio en otra pestaña (el 2f trae la página propia). */
export function LegalLine() {
  return (
    <p className="text-sm leading-normal text-(--a-txt2)">
      Al continuar aceptas los{' '}
      <a href={TERMS_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
        Términos
      </a>{' '}
      y el{' '}
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
        Aviso de privacidad
      </a>
      .
    </p>
  );
}
```

- [ ] **Step 6: Entrar.** Crear `src/app/alumna/entrar/email-step.tsx`:

```tsx
'use client';

import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { AField } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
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
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

type Props = {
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

/**
 * Entrar (renglón 2 de computadora, con `ELECCIONES-V7.md`): una sola bienvenida para quien ya tiene cuenta y para
 * quien llega por primera vez. Primero el correo, después Google, y lo legal abajo. Sin foto.
 */
export function EmailStep({ google, inApp, email, onEmail, onSent, next, googleFailed }: Props) {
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
    const { error } = await alumnaAuthClient.signIn.social({ provider: 'google', callbackURL: `/entrar?volver=${encodeURIComponent(next)}`, errorCallbackURL: '/entrar?error=google' }).catch(offline);
    // Si salió bien, el navegador ya va camino a Google: el botón se queda «cargando».
    if (error) {
      setBusy(null);
      setNotice(GOOGLE_FAILED);
    }
  }

  return (
    <>
      <ASheetHeader title="Qué gusto verte." lead="Con tu correo entras a tu cuenta o creas una nueva." />
      {notice ? <ANotice tone="error">{notice}</ANotice> : null}
      <form onSubmit={send} noValidate className="flex flex-col gap-4">
        <AField
          id="correo"
          label="Tu correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nombre@correo.com"
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          error={fieldError ?? undefined}
        />
        <AButton type="submit" block loading={busy === 'correo'} disabled={busy !== null}>
          Enviarme un código
        </AButton>
      </form>
      {google && !inApp ? (
        <>
          <p className="text-center text-sm text-(--a-txt2)">o</p>
          <AButton variant="outline" block loading={busy === 'google'} disabled={busy !== null} onClick={withGoogle}>
            <GoogleMark />
            Continuar con Google
          </AButton>
        </>
      ) : null}
      {google && inApp ? (
        <ANotice>
          <b className="font-medium text-ink">Estás dentro de {inApp === 'instagram' ? 'Instagram' : 'Facebook'}.</b> Para entrar con Google, ábrela en tu navegador: toca los tres puntos y elige «Abrir en el navegador». Con tu correo puedes seguir aquí.
        </ANotice>
      ) : null}
      <ASheetFooter>
        <LegalLine />
      </ASheetFooter>
    </>
  );
}
```

- [ ] **Step 7: Escribe tu código.** Crear `src/app/alumna/entrar/code-step.tsx`:

```tsx
'use client';

import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ACodeInput } from '@/components/alumna/code-input';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, type AuthError } from '@/lib/alumna/auth-messages';

/** Cuánto espera para poder pedir otro código. */
const RESEND_SECONDS = 30;
const offline = (): { error: AuthError } => ({ error: {} });

type Props = {
  email: string;
  onChangeEmail: () => void;
  /** El código era el bueno y ya hay sesión. */
  onEntered: () => Promise<void>;
};

/**
 * Escribe tu código (renglón 3 de computadora). Al sexto número entra sola, sin botón. Si el código no es, las
 * casillas se sacuden y el aviso va pegado a ellas, en tierra (`codigoErrPc` con «pegado a las casillas»).
 */
export function CodeStep({ email, onChangeEmail, onEntered }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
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
      setError(authMessage(failed));
      setShake((n) => n + 1);
      // Los números se quedan a la vista y seleccionados: al escribir, el primero los reemplaza.
      requestAnimationFrame(() => {
        const el = document.getElementById('codigo') as HTMLInputElement | null;
        el?.focus();
        el?.select();
      });
      return;
    }
    // Sigue «Entrando…» hasta que la hoja cambie de paso o la página se vaya.
    await onEntered();
  }

  function type(value: string) {
    if (error) setError(null);
    setCode(value);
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
      <ASheetHeader title="Escribe tu código." lead={`Lo mandamos a ${email}.`} />
      <div className="flex flex-col gap-3">
        <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy} error={!!error} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        {error ? (
          <p id="codigo-error" role="alert" className="flex items-center justify-center gap-2 text-center text-sm leading-[1.4] font-medium text-em">
            <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            {error}
          </p>
        ) : null}
      </div>
      <p role="status" className="text-center text-sm text-(--a-txt2) empty:hidden">
        {busy ? 'Entrando…' : sentAgain ? 'Te mandamos un código nuevo.' : ''}
      </p>
      <div className="flex items-center justify-between gap-3">
        {wait > 0 && !error ? (
          <span className="text-sm text-(--a-txt2)">Reenviar en 0:{String(wait).padStart(2, '0')}</span>
        ) : (
          <ATextLink onClick={resend} disabled={busy}>
            Enviarme otro código
          </ATextLink>
        )}
        <ATextLink onClick={onChangeEmail} disabled={busy}>
          Cambiar correo
        </ATextLink>
      </div>
    </>
  );
}
```

- [ ] **Step 8: Tus datos.** Crear `src/app/alumna/entrar/profile-step.tsx`:

```tsx
'use client';

import { Cake, Smartphone, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { AField, AFieldError, AInput, A_SELECT } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { aInlineLink } from '@/components/alumna/text-link';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { saveProfileAction } from '../_acciones/perfil';
import type { StepScreenProps } from './entrar-flow';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const digits = (v: string) => v.replace(/\D/g, '');

/**
 * Tus datos (renglón 4 de computadora, `datosPaso` con lada «bandera» e íconos en la etiqueta): nombre y apellido
 * lado a lado, celular con su país y la fecha de nacimiento en tres campos. Al continuar acepta Términos y Privacidad;
 * el servidor guarda cuándo y qué versión. No se puede cerrar: quien entró con un correo que no era sale con
 * «Usar otro correo» (no está dibujado; PENDIENTES-FABLE.md).
 */
export function ProfileStep({ step, account, onDone, onLeave }: StepScreenProps) {
  const [name, setName] = useState(account.name);
  const [lastName, setLastName] = useState(account.lastName);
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
    // Sigue «cargando» hasta que se pinte el paso que sigue.
    await onDone();
  }

  const birthError = errorOf('birthDate');
  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="¿Cómo te llamas?" />
      <form id="datos" onSubmit={save} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <AField id="nombre" label="Nombre" icon={User} placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
          <AField id="apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
        </div>
        <APhoneField id="celular" label="Celular" icon={Smartphone} value={phone} onChange={setPhone} error={errorOf('phone')} />
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
            <Cake aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} />
            Fecha de nacimiento
          </legend>
          <div className="grid grid-cols-[minmax(0,90fr)_minmax(0,169fr)_minmax(0,112fr)] gap-2.5">
            <AInput aria-label="Día" inputMode="numeric" autoComplete="bday-day" placeholder="Día" maxLength={2} value={day} onChange={(e) => setDay(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'nacimiento-error' : undefined} className="px-4" />
            <select aria-label="Mes" autoComplete="bday-month" value={month} onChange={(e) => setMonth(e.target.value)} aria-invalid={birthError ? true : undefined} className={cn(A_SELECT, !month && 'text-ink/50')}>
              <option value="">Mes</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
            <AInput aria-label="Año" inputMode="numeric" autoComplete="bday-year" placeholder="Año" maxLength={4} value={year} onChange={(e) => setYear(digits(e.target.value))} aria-invalid={birthError ? true : undefined} className="px-4" />
          </div>
          {birthError ? <AFieldError id="nacimiento-error">{birthError}</AFieldError> : null}
        </fieldset>
        {error && !error.field ? <ANotice tone="error">{error.message}</ANotice> : null}
        <AButton type="submit" block loading={busy}>
          Continuar
        </AButton>
      </form>
      <ASheetFooter>
        <p className="text-sm leading-normal text-(--a-txt2)">
          Entraste con <b className="font-medium break-all text-ink">{account.email}</b>.{' '}
          <button type="button" onClick={onLeave} disabled={busy} className={aInlineLink}>
            Usar otro correo
          </button>
        </p>
      </ASheetFooter>
    </>
  );
}
```

- [ ] **Step 9: Los campos de Conócete.** Van aparte porque el 2f los usa en Tu salud.

Primero la prueba de cómo salen «No / Sí» con lo guardado (falla: el archivo no existe). Crear `tests/alumna-conocete.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { conoceteInicial } from '@/components/alumna/conocete-form';

describe('Conócete con lo guardado', () => {
  it('la primera vez, todo sin marcar', () => {
    expect(conoceteInicial(null)).toEqual({ hasInjury: null, injury: '', pregnant: null });
    expect(conoceteInicial(undefined)).toEqual({ hasInjury: null, injury: '', pregnant: null });
  });

  it('si no contestó, sale sin marcar (no como «No»)', () => {
    expect(conoceteInicial({ hasInjury: null, injury: '', pregnant: null })).toEqual({ hasInjury: null, injury: '', pregnant: null });
  });

  it('«No» sale como «No», y «Sí» con su cuál', () => {
    expect(conoceteInicial({ hasInjury: false, injury: '', pregnant: false })).toEqual({ hasInjury: false, injury: '', pregnant: false });
    expect(conoceteInicial({ hasInjury: true, injury: 'Rodilla derecha', pregnant: true })).toEqual({ hasInjury: true, injury: 'Rodilla derecha', pregnant: true });
  });
});
```

Run: `P test tests/alumna-conocete.test.ts` → FAIL (no existe el módulo). Después de crear el archivo de abajo → PASS.

Crear `src/components/alumna/conocete-form.tsx`:

```tsx
'use client';

import { Cross, Heart, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AConsent } from '@/components/alumna/consent';
import { AField, AFieldError, A_AREA } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { aInlineLink } from '@/components/alumna/text-link';
import { AYesNo } from '@/components/alumna/yes-no';
import type { Health } from '@/lib/alumna/health';
import { HEALTH_CONSENT_TEXT, PRIVACY_URL } from '@/lib/alumna/legal';

export type ConoceteData = { hasInjury: boolean | null; injury: string; pregnant: boolean | null; emergencyName: string; emergencyPhone: string; consent: boolean };

/**
 * Cómo salen «No / Sí» con lo guardado. Lo que no contestó sale sin marcar (no como «No»); la primera vez, todo sin
 * marcar. El 2f lo usa al abrir Tu salud.
 */
export function conoceteInicial(initial?: Pick<Health, 'hasInjury' | 'injury' | 'pregnant'> | null) {
  return { hasInjury: initial?.hasInjury ?? null, injury: initial?.hasInjury ? initial.injury : '', pregnant: initial?.pregnant ?? null };
}

type Props = {
  /** El id del formulario: el botón de guardar puede ir fuera (`form={formId}`). */
  formId: string;
  /** Lo que ya tenía guardado, para actualizarlo. La primera vez, nada. */
  initial?: Health | null;
  /** El error que devolvió el servidor. */
  error: { field?: string; message: string } | null;
  onSubmit: (data: ConoceteData) => void;
};

/**
 * Los campos de Conócete (renglón 7 de computadora, `conocete` en pantallas.js): lesión o molestia y embarazo con
 * «No / Sí» sin nada marcado y su ícono, el contacto de emergencia y la casilla del permiso. Lo escrito aquí nunca
 * se manda a console.* (ver src/lib/alumna/health.ts).
 */
export function ConoceteForm({ formId, initial, error, onSubmit }: Props) {
  const start = conoceteInicial(initial);
  const [hasInjury, setHasInjury] = useState<boolean | null>(start.hasInjury);
  const [injury, setInjury] = useState(start.injury);
  const [pregnant, setPregnant] = useState<boolean | null>(start.pregnant);
  const [emergencyName, setEmergencyName] = useState(initial?.emergencyName ?? '');
  const [emergencyPhone, setEmergencyPhone] = useState(initial?.emergencyPhone ?? '');
  // El permiso empieza siempre sin marcar, también al actualizar: cada vez que guarda, lo confirma.
  const [consent, setConsent] = useState(false);
  const [missing, setMissing] = useState(false);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (hasInjury && !injury.trim()) {
      setMissing(true);
      return;
    }
    setMissing(false);
    // La respuesta va tal cual (Sí, No o sin contestar); el cuál, solo con Sí.
    onSubmit({ hasInjury, injury: hasInjury ? injury : '', pregnant, emergencyName, emergencyPhone, consent });
  }

  const injuryError = missing ? 'Cuéntanos cuál, en pocas palabras.' : errorOf('injury');
  const general = error && !['injury', 'emergencyName', 'emergencyPhone', 'consent'].includes(error.field ?? '') ? error.message : null;
  return (
    <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <AYesNo id={`${formId}-lesion`} icon={Cross} question="¿Tienes alguna lesión o molestia?" value={hasInjury} onChange={setHasInjury} />
        {hasInjury ? (
          <div className="flex flex-col gap-2">
            <textarea
              aria-label="Cuéntanos cuál"
              rows={2}
              maxLength={500}
              placeholder="Por ejemplo: rodilla operada o dolor de espalda"
              value={injury}
              onChange={(e) => setInjury(e.target.value)}
              aria-invalid={injuryError ? true : undefined}
              aria-describedby={injuryError ? `${formId}-cual-error` : undefined}
              className={A_AREA}
            />
            {injuryError ? <AFieldError id={`${formId}-cual-error`}>{injuryError}</AFieldError> : null}
          </div>
        ) : null}
      </div>
      <AYesNo id={`${formId}-embarazo`} icon={Heart} question="¿Estás embarazada?" value={pregnant} onChange={setPregnant} />
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-3 flex items-center gap-2.5 text-[17px] leading-normal font-medium text-ink">
          <Smartphone aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
          ¿A quién le avisamos en una emergencia?
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <AField id={`${formId}-contacto`} label="Su nombre" placeholder="Nombre" autoComplete="off" maxLength={80} value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} error={errorOf('emergencyName')} />
          <AField id={`${formId}-contacto-celular`} label="Su celular" placeholder="998 000 0000" type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} error={errorOf('emergencyPhone')} />
        </div>
      </fieldset>
      <AConsent id={`${formId}-permiso`} checked={consent} onChange={setConsent} error={errorOf('consent')}>
        {HEALTH_CONSENT_TEXT}{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
          Aviso de privacidad
        </a>
      </AConsent>
      {general ? <ANotice tone="error">{general}</ANotice> : null}
    </form>
  );
}
```

Crear `src/app/alumna/entrar/conocete-step.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { ATextLink } from '@/components/alumna/text-link';
import { NETWORK_ERROR } from '@/lib/messages';
import { saveHealthAction, skipHealthAction } from '../_acciones/salud';
import type { StepScreenProps } from './entrar-flow';

/**
 * Conócete, el último paso de la primera vez (spec, sección 2). Viene de pagar (cuando exista el pago), así que no
 * lleva «Atrás»: abajo del botón va «Ahora no, se lo digo a mi coach», que la salta para siempre.
 */
export function ConoceteStep({ step, next, onDone }: StepScreenProps) {
  const [busy, setBusy] = useState<'guardar' | 'saltar' | null>(null);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  async function save(data: ConoceteData) {
    setBusy('guardar');
    setError(null);
    const result = await saveHealthAction(data).catch(() => ({ ok: false as const, message: NETWORK_ERROR, field: undefined }));
    if (!result.ok) {
      setBusy(null);
      setError({ field: result.field, message: result.message });
      return;
    }
    await onDone();
  }

  async function skip() {
    setBusy('saltar');
    setError(null);
    const result = await skipHealthAction().catch(() => ({ ok: false as const, message: NETWORK_ERROR }));
    if (!result.ok) {
      setBusy(null);
      setError({ message: result.message });
      return;
    }
    await onDone();
  }

  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="Cuéntale a tu coach cómo llegas." />
      <ConoceteForm formId="conocete" error={busy === null ? error : null} onSubmit={save} />
      <ASheetFooter>
        <AButton type="submit" form="conocete" block loading={busy === 'guardar'} disabled={busy !== null}>
          {next.startsWith('/clase/') ? 'Guardar y elegir mi lugar' : 'Guardar'}
        </AButton>
        <ATextLink onClick={skip} disabled={busy !== null}>
          Ahora no, se lo digo a mi coach
        </ATextLink>
      </ASheetFooter>
    </>
  );
}
```

- [ ] **Step 10: El flujo.** Crear `src/app/alumna/entrar/entrar-flow.tsx`:

```tsx
'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import { ASheet, type ASheetSize } from '@/components/alumna/sheet';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import type { FirstTimeStep } from '@/lib/alumna/first-time';
import type { InApp } from '@/lib/alumna/in-app';
import { entryStateAction } from '../_acciones/entrada';
import { CodeStep } from './code-step';
import { ConoceteStep } from './conocete-step';
import { EmailStep } from './email-step';
import { ProfileStep } from './profile-step';

export type Account = { email: string; name: string; lastName: string };

/** Lo que recibe la pantalla de un paso de la primera vez. */
export type StepScreenProps = {
  step: FirstTimeStep;
  account: Account;
  /** A dónde va al terminar (ya revisado con safeReturn). */
  next: string;
  /** Terminó su paso: pregunta qué sigue. */
  onDone: () => Promise<void>;
  /** «Usar otro correo»: cierra la sesión y vuelve a Entrar. */
  onLeave: () => Promise<void>;
};

/**
 * La pantalla y el ancho de ventana de cada paso de la primera vez (src/lib/alumna/first-time.ts).
 * **El 3 agrega aquí «plan»** (Elige tu plan y Pago).
 */
export const STEP_SCREENS: Record<string, { size: ASheetSize; Screen: ComponentType<StepScreenProps> }> = {
  datos: { size: 'md', Screen: ProfileStep },
  conocete: { size: 'lg', Screen: ConoceteStep },
};

type View = { kind: 'correo' } | { kind: 'codigo' } | { kind: 'paso'; step: FirstTimeStep };

type Props = {
  next: string;
  google: boolean;
  inApp: InApp;
  googleFailed: boolean;
  /** Ya tiene sesión y le falta un paso: empieza en ese paso. */
  start: { account: Account; step: FirstTimeStep } | null;
  /** El horario sin cuenta, que se ve detrás. */
  backdrop: ReactNode;
};

export function EntrarFlow({ next, google, inApp, googleFailed, start, backdrop }: Props) {
  const [view, setView] = useState<View>(start ? { kind: 'paso', step: start.step } : { kind: 'correo' });
  const [email, setEmail] = useState(start?.account.email ?? '');
  const [account, setAccount] = useState<Account>(start?.account ?? { email: '', name: '', lastName: '' });

  // Con la página completa, no con el enrutador: así lo que sigue se pinta ya con (o sin) su sesión.
  const go = (to: string) => window.location.assign(to);

  /** Después de entrar o de terminar un paso: el paso que sigue o, si ya no hay, a donde iba. */
  async function advance() {
    const state = await entryStateAction().catch(() => null);
    if (!state) return go('/entrar');
    if (!state.step) return go(next);
    setAccount({ email: state.email, name: state.name, lastName: state.lastName });
    setView({ kind: 'paso', step: state.step });
  }

  async function leave() {
    await alumnaAuthClient.signOut().catch(() => undefined);
    go('/entrar');
  }

  // Los pasos de la primera vez no se cierran: esto solo corre en Entrar y en el código.
  function close() {
    if (view.kind === 'codigo') setView({ kind: 'correo' });
    else go('/');
  }

  const screen = view.kind === 'paso' ? STEP_SCREENS[view.step.key] : null;
  if (view.kind === 'paso' && !screen) throw new Error(`Falta la pantalla del paso «${view.step.key}» en STEP_SCREENS`);

  return (
    <>
      {backdrop}
      <ASheet open onClose={view.kind === 'paso' ? undefined : close} size={screen?.size ?? 'sm'}>
        {view.kind === 'correo' ? (
          <EmailStep
            google={google}
            inApp={inApp}
            email={email}
            onEmail={setEmail}
            onSent={(value) => {
              setEmail(value);
              setView({ kind: 'codigo' });
            }}
            next={next}
            googleFailed={googleFailed}
          />
        ) : null}
        {view.kind === 'codigo' ? <CodeStep email={email} onChangeEmail={() => setView({ kind: 'correo' })} onEntered={advance} /> : null}
        {view.kind === 'paso' && screen ? <screen.Screen key={view.step.key} step={view.step} account={account} next={next} onDone={advance} onLeave={leave} /> : null}
      </ASheet>
    </>
  );
}
```

- [ ] **Step 11: La página.** Crear `src/app/alumna/entrar/page.tsx`:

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
import { EntrarFlow } from './entrar-flow';

export const metadata: Metadata = { title: 'Entrar' };

type Search = { volver?: string; error?: string };

export default async function EntrarPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { volver, error } = await searchParams;
  const next = safeReturn(volver);
  const alumna = await getAlumna();
  // Ya terminó la primera vez: no tiene que volver a entrar.
  if (alumna && !alumna.firstTime) redirect(next);

  // Con Google el nombre llega completo en `name`: se reparte para que lo corrija.
  const start = alumna?.firstTime
    ? { step: alumna.firstTime, account: { email: alumna.email, ...(alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name)) } }
    : null;

  return (
    <EntrarFlow
      next={next}
      google={googleEnabled()}
      inApp={inAppBrowser((await headers()).get('user-agent') ?? '')}
      googleFailed={error === 'google'}
      start={start}
      backdrop={
        <Vitrina>
          {/* El 2c pone aquí el horario de la semana y los precios. */}
          <h2 className="sr-only">Horario</h2>
        </Vitrina>
      }
    />
  );
}
```

En `src/app/alumna/_acciones/entrada.ts` (tarea 7), el nombre ya llega repartido; aquí se reparte igual para el primer pintado.

- [ ] **Step 12: `/`, en su forma mínima.** Crear `src/app/alumna/(app)/layout.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { getAlumna } from '@/lib/alumna/session';

/**
 * Las pantallas de la app. Sin cuenta, cada página decide (el horario sin cuenta o mandar a Entrar).
 * Con cuenta y un paso pendiente de la primera vez, primero ese paso. El armazón se pone aquí (tarea 12).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (alumna?.firstTime) redirect('/entrar');
  return children;
}
```

Crear `src/app/alumna/(app)/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { Vitrina } from '@/components/alumna/vitrina';
import { getAlumna } from '@/lib/alumna/session';

export const metadata: Metadata = { title: 'Horario' };

export default async function HorarioPage() {
  const alumna = await getAlumna();
  if (!alumna) {
    // Sin Bienvenida: de la web se llega directo al horario sin cuenta.
    return (
      <Vitrina>
        {/* El 2c pone aquí el horario de la semana y los precios. */}
        <h2 className="sr-only">Horario</h2>
      </Vitrina>
    );
  }
  // El 2c pone aquí el horario con cuenta (renglones 9 y 10 de computadora).
  return (
    <div className="px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-8 lg:px-10 lg:pt-11">
      <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</h1>
    </div>
  );
}
```

- [ ] **Step 13: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora entrar`
Expected: PASS: la preparación (1) y 18 pruebas (9 por ancho).

Si la revisión de accesibilidad marca algo, se corrige en la pieza (contraste, nombre de un botón, un campo sin etiqueta); no se quita la revisión.

- [ ] **Step 14: Mirar las pantallas.** `P dev` y abrir en el navegador `http://reservas.localhost:3000/entrar` a 1440 px y luego a 390 px. El código sale en la terminal de `P dev`. A 1440, comparar contra `referencia-2b\compu-2-entrar.png`, `compu-3-codigo.png`, `compu-3-codigo-equivocado.png`, `compu-4-tus-datos.png` y `compu-7-conocete.png`: tamaños de letra, anchos de ventana, alturas de campos y botones, separaciones y colores (los valores exactos están en `estilos-calculados.json`). Corregir lo que no coincida. A 390, revisar que nada se corte y anotar si Conócete pide bajar para verla completa (lo revisa Fable; `PENDIENTES-FABLE.md`). Detener `P dev`.

- [ ] **Step 15: Revisar.**

Run: `P test tests/alumna-entry.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

Run: `grep -rn "console\." src/components/alumna/conocete-form.tsx src/app/alumna/entrar/conocete-step.tsx`
Expected: ninguna línea.

- [ ] **Step 16: Commit.**

```bash
git add src/lib/alumna/auth-messages.ts src/components/alumna/vitrina.tsx src/components/alumna/conocete-form.tsx src/app/alumna/entrar "src/app/alumna/(app)" tests/alumna-entry.test.ts tests/alumna-conocete.test.ts tests/e2e/alumna.setup.ts tests/e2e/entrar.alumna.ts
git commit -m "Alumnas: la primera vez (entrar con Google o con un código, Tus datos y Conócete)"
```

---

### Task 12: El armazón y el menú desde una sola lista

Spec, sección 5: con menos de 1024 px, la barra de abajo (Reservar, Mis clases, Paquetes, Cuenta); desde 1024 px, el menú a un lado. Decide el ancho de la ventana.

Referencias: `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2b\compu-9-armazon.png` (el menú de computadora y las dos columnas; medidas en `estilos-calculados.json`, bloque `dia5`) y, en `pantallas.js`, `menuLadoPc`, `saldoLadoPc`, `shellPc` y `dockH`; sus estilos son `.lado`, `.lado-p`, `.lado-yo`, `.pc-hoja`, `.pc-main`, `.pc-rail` y `.dock` en `linea.css`.

Lo que queda decidido aquí:

- **La barra principal** (`NAV`) trae ya sus tres secciones (Reservar, Mis clases y Paquetes), aunque sus pantallas lleguen con el 2c y el 2d: así esos paquetes no tocan el armazón.
- **El menú de la cuenta** (`MENU`) empieza vacío. Cada paquete agrega su renglón a esa lista y sale solo en los dos lados: en Tu cuenta (celular, por grupos) y en el menú de computadora, bajo «Tu cuenta» (Mis datos, Avisos, Pagos y recibos en el diseño). Un renglón puede no salir en computadora (`desktop: false`).
- **El menú de computadora** (diseño, renglón 9): marfil, 248 px, con una línea fina a la derecha. Arriba «LÜMA»; las secciones en renglones de 44 px, en pastilla; la que está abierta va en arena (`#e3dbc9`) y en negrita. Abajo, el hueco del saldo (`pass`, 2c: una tarjeta blanca con el número grande) y su nombre con la inicial en un círculo carbón. «Cerrar sesión» va como botón de ícono junto a su nombre (no está dibujado).
- **La barra de abajo** (celular cerrado): del color del fondo, con una línea fina arriba; cada sección con su ícono y su nombre; la abierta en arena y en negrita.
- **Huecos:** `pass` (el saldo, 2c) y `bell` (la campana, 2e). Dónde va la campana en computadora se decide en la primera pasada de Fable: el armazón solo la pinta donde la pongan.
- **`AppColumns`**: el contenido de computadora al centro y, si lo hay, la columna derecha de 372 px (en el horario, tu próxima clase y Tu camino; los pone el 2c). Nada crece con el monitor: el contenido llega a 1192 px y se centra.

**Files:**
- Create: `src/lib/alumna/menu.ts`
- Create: `src/components/alumna/use-sign-out.ts`
- Create: `src/components/alumna/dock.tsx`
- Create: `src/components/alumna/side-menu.tsx`
- Create: `src/components/alumna/shell.tsx`
- Modify: `src/app/alumna/(app)/layout.tsx`
- Modify: `src/app/alumna/(app)/page.tsx`
- Test: `tests/alumna-menu.test.ts`
- Test: `tests/e2e/armazon.alumna.ts`

- [ ] **Step 1: Prueba de las listas, que falla.** Crear `tests/alumna-menu.test.ts`:

```ts
import { Bell, User } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_NAV, NAV, desktopMenu, isCurrent, menuGroups, type MenuGroup, type MenuItem } from '@/lib/alumna/menu';

const row = (id: string, group: MenuGroup, order: number, desktop?: boolean): MenuItem => ({ id, group, href: `/cuenta/${id}`, title: id, detail: '', icon: id === 'avisos' ? Bell : User, order, desktop });

describe('la barra principal', () => {
  it('trae Reservar, Mis clases y Paquetes, y en celular también Cuenta', () => {
    expect(NAV.map((n) => [n.href, n.label])).toEqual([
      ['/', 'Reservar'],
      ['/mis-clases', 'Mis clases'],
      ['/paquetes', 'Paquetes'],
    ]);
    expect(ACCOUNT_NAV).toMatchObject({ href: '/cuenta', label: 'Cuenta' });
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
  const items = [row('pol', 'ayuda', 20), row('avisos', 'tu', 30), row('datos', 'tu', 10), row('pagos', 'compras', 10), row('instalar', 'ayuda', 10, false)];

  it('en celular va en sus grupos, en orden, y sin los que están vacíos', () => {
    expect(menuGroups(items).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Tú', ['datos', 'avisos']],
      ['Tus compras', ['pagos']],
      ['Ayuda', ['instalar', 'pol']],
    ]);
  });

  it('en computadora va en una sola lista, en el orden de los grupos, sin los que no salen ahí', () => {
    expect(desktopMenu(items).map((i) => i.id)).toEqual(['datos', 'avisos', 'pagos', 'pol']);
  });

  it('sin renglones no hay nada', () => {
    expect(menuGroups([])).toEqual([]);
    expect(desktopMenu([])).toEqual([]);
  });
});
```

Run: `P test tests/alumna-menu.test.ts`
Expected: FAIL con «Cannot find module '@/lib/alumna/menu'».

- [ ] **Step 2: Las listas.** Crear `src/lib/alumna/menu.ts`:

```ts
import { CalendarDays, Layers, Ticket, User, type LucideIcon } from 'lucide-react';

/*
 * Lo que arma el armazón de la app de la alumna: la barra principal y el menú de la cuenta.
 * De aquí salen la barra de abajo (celular), el menú de un lado (computadora) y la pantalla Tu cuenta.
 */

export type NavItem = {
  href: string;
  /** El mismo nombre en la barra de abajo y en el menú de un lado. */
  label: string;
  icon: LucideIcon;
  /** Otras direcciones que también son de esta sección. */
  also?: string[];
};

/** Las tres secciones (`dockH` y `menuLadoPc` en el diseño). Sus pantallas llegan con el 2c (Horario y Paquetes) y el 2d (Mis clases). */
export const NAV: NavItem[] = [
  { href: '/', label: 'Reservar', icon: CalendarDays, also: ['/clase'] },
  { href: '/mis-clases', label: 'Mis clases', icon: Ticket, also: ['/congelar'] },
  { href: '/paquetes', label: 'Paquetes', icon: Layers },
];

/** La cuarta de la barra de abajo. En computadora su papel lo hace el menú de un lado. */
export const ACCOUNT_NAV: NavItem = { href: '/cuenta', label: 'Cuenta', icon: User, also: ['/avisos'] };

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
  /** «Mis datos». */
  title: string;
  /** Debajo del título, en Tu cuenta (celular): «Tu nombre, tu correo, tu teléfono y tu salud». */
  detail: string;
  icon: LucideIcon;
  /** Orden dentro de su grupo. */
  order: number;
  /** false: no sale en el menú de computadora (solo en Tu cuenta del celular). */
  desktop?: boolean;
};

/**
 * El menú de la cuenta. **Cada paquete agrega aquí su renglón** y sale solo en Tu cuenta y en el menú de un lado.
 * Así se ve uno (el de Mis datos, que trae el 2f):
 *
 *   { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo, tu teléfono y tu salud', icon: User, order: 10 },
 */
export const MENU: MenuItem[] = [];

const GROUPS: { id: MenuGroup; label: string }[] = [
  { id: 'tu', label: 'Tú' },
  { id: 'compras', label: 'Tus compras' },
  { id: 'compartir', label: 'Para compartir' },
  { id: 'ayuda', label: 'Ayuda' },
];

const inGroup = (items: MenuItem[], group: MenuGroup) => items.filter((i) => i.group === group).sort((a, b) => a.order - b.order);

/** Tu cuenta (celular): los grupos con sus renglones en orden. Un grupo vacío no sale. */
export function menuGroups(items: MenuItem[] = MENU): { id: MenuGroup; label: string; items: MenuItem[] }[] {
  return GROUPS.map((g) => ({ ...g, items: inGroup(items, g.id) })).filter((g) => g.items.length > 0);
}

/** El menú de un lado (computadora): una sola lista bajo «Tu cuenta», en el orden de los grupos. */
export function desktopMenu(items: MenuItem[] = MENU): MenuItem[] {
  return GROUPS.flatMap((g) => inGroup(items, g.id)).filter((i) => i.desktop !== false);
}
```

Run: `P test tests/alumna-menu.test.ts`
Expected: PASS.

- [ ] **Step 3: Pruebas de navegador, que fallan.** Crear `tests/e2e/armazon.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El armazón', () => {
  test.use({ storageState: ALUMNA });

  test('barra de abajo en celular, menú a un lado en computadora', async ({ page }) => {
    await visit(page, '/');
    await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible();
    const menu = page.getByRole('complementary', { name: 'Menú' });
    // Solo una de las dos navegaciones existe a cada ancho (la otra está oculta).
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await expect(secciones).toHaveCount(1);
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    await expect(secciones.getByRole('link', { name: 'Mis clases' })).toBeVisible();
    await expect(secciones.getByRole('link', { name: 'Paquetes' })).toBeVisible();
    if (esComputadora(page)) {
      await expect(menu).toBeVisible();
      await expect(menu.getByText('Sofía Martínez')).toBeVisible();
      await expect(menu.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
      await expect(secciones.getByRole('link', { name: 'Cuenta' })).toHaveCount(0);
    } else {
      await expect(menu).toBeHidden();
      await expect(secciones.getByRole('link', { name: 'Cuenta' })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('con sesión, Entrar lleva a donde iba', async ({ page }) => {
    await page.goto('/entrar?volver=/paquetes');
    await expect(page).toHaveURL(/\/paquetes$/);
  });
});
```

`/paquetes` responde 404 hasta el 2c; la prueba solo mira la dirección.

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora armazon`
Expected: FAIL: no hay menú ni barra.

- [ ] **Step 4: Cerrar sesión.** Crear `src/components/alumna/use-sign-out.ts`:

```ts
'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { NETWORK_ERROR } from '@/lib/messages';

/** Cierra la sesión de este aparato y regresa al horario sin cuenta. `leaving` mientras espera (para el botón). */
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
    window.location.assign('/');
  }

  return { signOut, leaving };
}
```

- [ ] **Step 5: La barra de abajo.** Crear `src/components/alumna/dock.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ACCOUNT_NAV, NAV, isCurrent } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

const ITEMS = [...NAV, ACCOUNT_NAV];

/**
 * La barra de abajo del celular, como se cerró (`.dock` de linea.css con fondo igual a la pantalla, orilla en línea
 * y la sección abierta marcada): cuatro secciones; la abierta en arena y en negrita. El espacio que ocupa lo deja el
 * contenido con --a-bottom (src/app/alumna/alumna.css).
 */
export function Dock() {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-(--a-hair) bg-background px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+14px)] lg:hidden">
      {ITEMS.map(({ href, label, icon: Icon, also }) => {
        const on = isCurrent(pathname, { href, also });
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'flex min-h-[52px] flex-col items-center justify-center gap-[3px] rounded-full text-xs font-medium text-(--a-txt2) outline-none',
              'transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
              on && 'bg-(--a-sand) font-semibold text-ink',
            )}
          >
            <Icon aria-hidden className="size-[22px]" strokeWidth={on ? 2 : 1.6} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
```

- [ ] **Step 6: El menú de computadora.** Crear `src/components/alumna/side-menu.tsx`:

```tsx
'use client';

import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Marca } from '@/components/alumna/marca';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';
import { NAV, desktopMenu, isCurrent } from '@/lib/alumna/menu';

/** Un renglón del menú (`.lado nav button`): 44 px, en pastilla; el abierto en arena y en negrita. */
const ROW =
  'flex min-h-11 items-center gap-3 rounded-full px-3.5 text-[15px] text-(--a-txt2) outline-none transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-[current=page]:bg-(--a-sand) aria-[current=page]:font-semibold aria-[current=page]:text-ink motion-reduce:transition-none';

type Props = {
  alumna: { name: string; lastName: string };
  /** El saldo en su tarjeta blanca (lo pone el 2c). */
  pass?: ReactNode;
};

/**
 * El menú de computadora (renglón 9 del diseño, `menuLadoPc`): «LÜMA», las tres secciones, «Tu cuenta» con los
 * renglones de MENU, y abajo el saldo y su nombre. «Cerrar sesión» va junto a su nombre (no está dibujado).
 */
export function SideMenu({ alumna, pass }: Props) {
  const pathname = usePathname();
  const { signOut, leaving } = useAlumnaSignOut();
  const account = desktopMenu();

  return (
    <aside aria-label="Menú" className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto bg-background px-4 py-6 shadow-[1px_0_0_var(--a-hair)] lg:flex">
      <Marca className="mx-3 mt-2" />
      <nav aria-label="Secciones" className="flex flex-col gap-0.5">
        {NAV.map(({ href, label, icon: Icon, also }) => (
          <Link key={href} href={href} aria-current={isCurrent(pathname, { href, also }) ? 'page' : undefined} className={ROW}>
            <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
            {label}
          </Link>
        ))}
        {account.length > 0 ? (
          <>
            <p className="mx-3.5 mt-5 mb-2 text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">Tu cuenta</p>
            {account.map(({ id, href, title, icon: Icon }) => (
              <Link key={id} href={href} aria-current={isCurrent(pathname, { href }) ? 'page' : undefined} className={ROW}>
                <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
                {title}
              </Link>
            ))}
          </>
        ) : null}
      </nav>
      <div className="mt-auto flex flex-col gap-3">
        {pass}
        <div className="flex items-center gap-3 pl-2">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink font-heading text-[17px] leading-none text-background">
            {alumna.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate text-[15px]">
            {alumna.name} {alumna.lastName}
          </span>
          <button
            type="button"
            onClick={signOut}
            disabled={leaving}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="grid size-11 shrink-0 place-items-center rounded-full text-(--a-txt2) outline-none transition-colors duration-300 hover:bg-(--a-sand) hover:text-ink focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-50 motion-reduce:transition-none"
          >
            <LogOut aria-hidden className="size-[19px]" strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </aside>
  );
}
```

- [ ] **Step 7: El armazón.** Crear `src/components/alumna/shell.tsx`:

```tsx
import type { ReactNode } from 'react';
import { Dock } from '@/components/alumna/dock';
import { SideMenu } from '@/components/alumna/side-menu';
import { cn } from '@/lib/utils';

type Props = {
  alumna: { name: string; lastName: string };
  /** El saldo del menú de computadora y de Tu cuenta (lo pone el 2c). */
  pass?: ReactNode;
  /** La campana (la pone el 2e, donde la dibuje Fable). */
  bell?: ReactNode;
  children: ReactNode;
};

/**
 * El armazón de la app de la alumna. Celular: el contenido y la barra de abajo. Computadora (desde 1024 px): el menú
 * de 248 px a la izquierda y el contenido, todo en marfil (`shellPc` en el diseño).
 */
export function AlumnaShell({ alumna, pass, bell, children }: Props) {
  return (
    <div data-alumna-shell className="min-h-dvh bg-background lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <SideMenu alumna={alumna} pass={pass} />
      <div className="relative min-w-0">
        {bell}
        <main className="pb-(--a-bottom)">{children}</main>
      </div>
      <Dock />
    </div>
  );
}

/**
 * El contenido de una pantalla con cuenta (`.pc-hoja` del diseño): al centro y, si la hay, la columna derecha de
 * 372 px con una línea fina a su izquierda. En celular, uno abajo del otro. Nada crece con el monitor.
 */
export function AppColumns({ children, rail }: { children: ReactNode; rail?: ReactNode }) {
  return (
    <div className={cn('mx-auto w-full max-w-[1192px] lg:grid lg:min-h-dvh', rail ? 'lg:grid-cols-[minmax(0,1fr)_372px]' : null)}>
      <div className="flex min-w-0 flex-col gap-6 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-8 lg:px-10 lg:pt-11 lg:pb-16">{children}</div>
      {rail ? <aside className="flex flex-col gap-6 px-5 pb-8 lg:px-8 lg:pt-11 lg:pb-12 lg:shadow-[-1px_0_0_var(--a-hair)]">{rail}</aside> : null}
    </div>
  );
}
```

- [ ] **Step 8: Ponerlo en el layout.** Reemplazar todo `src/app/alumna/(app)/layout.tsx` por:

```tsx
import { redirect } from 'next/navigation';
import { AlumnaShell } from '@/components/alumna/shell';
import { getAlumna } from '@/lib/alumna/session';

/**
 * Las pantallas de la app, dentro del armazón. Sin cuenta no hay armazón: cada página decide (el horario sin cuenta
 * o mandar a Entrar). Con cuenta y un paso pendiente de la primera vez, primero ese paso.
 * Aquí se pasan los huecos del armazón: `pass` (el saldo, 2c) y `bell` (la campana, 2e).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (!alumna) return children;
  if (alumna.firstTime) redirect('/entrar');
  return (
    <>
      {/* Renueva la cookie de 90 días una vez por carga (getAlumna no puede: corre en el servidor sin escribir cookies). */}
      <RefreshAlumnaSession />
      <AlumnaShell alumna={{ name: alumna.name, lastName: alumna.lastName }}>{children}</AlumnaShell>
    </>
  );
}
```

Con el import `import { RefreshAlumnaSession } from '@/components/alumna/refresh-session';` (lo creó la tarea 7 en su arreglo, `a4f25ed`).

**Obligatorio (agregado al ejecutar):** sin `<RefreshAlumnaSession />` la cookie no se renueva y la alumna queda fuera a los 90 días aunque use la app a diario. Agregar a `tests/write-guard.test.ts` (o a `tests/alumna-menu.test.ts`) una prueba que falle si `src/app/alumna/(app)/layout.tsx` no importa `RefreshAlumnaSession`. Opcional: que también renueve al volver a la app (`visibilitychange`) si pasó más de un día.

En `src/app/alumna/(app)/page.tsx`, cambiar el `return` de la alumna con cuenta (el último) por:

```tsx
  // El 2c pone aquí el horario con cuenta (renglones 9 y 10 de computadora) y su columna derecha (`rail`).
  return (
    <AppColumns>
      <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</h1>
    </AppColumns>
  );
```

Y agregar el import: `import { AppColumns } from '@/components/alumna/shell';`

- [ ] **Step 9: Correr las pruebas de navegador.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora armazon entrar`
Expected: PASS: `armazon`, 4 pruebas (2 por ancho); `entrar` sigue en verde con el armazón puesto.

Si en `/mis-clases` se enciende «Reservar» en vez de «Mis clases»: `usePathname()` está dando la ruta de adentro (`/alumna/…`) y no la que ve la alumna. Leer `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-pathname.md` (reescrituras) y, si hace falta, quitar el prefijo `/alumna` en `Dock` y `SideMenu` antes de llamar a `isCurrent`.

- [ ] **Step 10: Mirar las pantallas.** `P dev`, entrar por `http://reservas.localhost:3000` y comparar a 1440 px contra `referencia-2b\compu-9-armazon.png`: el menú (ancho, «LÜMA», los renglones de 44 px, Reservar en arena, el nombre abajo con su círculo carbón) y el título «Horario» de 27 px con sus márgenes (44 arriba, 40 a los lados). A 390 px, la barra de abajo: fondo marfil, línea fina arriba, Reservar en arena. Corregir lo que no coincida. Detener `P dev`.

- [ ] **Step 11: Revisar.**

Run: `P test tests/alumna-menu.test.ts`, `P exec tsc --noEmit` y `P lint`
Expected: PASS y sin errores.

- [ ] **Step 12: Commit.**

```bash
git add src/lib/alumna/menu.ts src/components/alumna "src/app/alumna/(app)" tests/alumna-menu.test.ts tests/e2e/armazon.alumna.ts
git commit -m "Alumnas: el armazón de celular y de computadora, con el menú desde una sola lista"
```

---

### Task 13: Tu cuenta y cerrar sesión

Tu cuenta es la cuarta sección de la barra del celular. **No está redibujada con la línea:** es pantalla compartida entre paquetes y Fable la dibuja en la primera pasada (`PENDIENTES-FABLE.md`). Si ese dibujo llega antes de ejecutar esta tarea, manda el dibujo. Mientras, se arma con las piezas de la línea y el contenido de los prototipos `cuenta` y `cuenta-fin` (`..\..\research\diseno-ui-ux\reservas-celular-desde-compu\shots\cel2\`): su correo, los renglones de `MENU` por grupos (hoy ninguno), «Cerrar sesión» y el pie con el estudio. El pase «Tu paquete» lo pone el 2c.

En computadora nada lleva a `/cuenta`: el menú de un lado hace su papel. Si alguien la abre, se ve igual, dentro del armazón.

**Files:**
- Create: `src/components/alumna/sign-out-button.tsx`
- Create: `src/app/alumna/(app)/cuenta/page.tsx`
- Test: `tests/e2e/cuenta.alumna.ts`

- [ ] **Step 1: Pruebas de navegador, que fallan.** Crear `tests/e2e/cuenta.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, CARLA, SOFIA, esComputadora, escribirCodigo, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Tu cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('su correo y cerrar sesión', async ({ page }) => {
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
});

test.describe('Cerrar sesión', () => {
  // Con su propia cuenta: cerrar la sesión de Sofía dejaría sin sesión a las demás pruebas.
  test('entra, regresa a donde iba, y al salir la sesión deja de valer', async ({ page }) => {
    await visit(page, '/entrar?volver=/cuenta');
    await pedirCodigo(page, CARLA);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();

    const donde = esComputadora(page) ? page.getByRole('complementary', { name: 'Menú' }) : page.getByRole('main');
    await donde.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/3100\/$/);
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();

    await page.goto('/cuenta');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
```

Avisar al usuario (puerto 3100) y correr:

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora cuenta`
Expected: FAIL: `/cuenta` responde 404.

- [ ] **Step 2: El botón.** Crear `src/components/alumna/sign-out-button.tsx`:

```tsx
'use client';

import { LogOut } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';

/** «Cerrar sesión» de Tu cuenta: botón de contorno a lo ancho. */
export function SignOutButton() {
  const { signOut, leaving } = useAlumnaSignOut();
  return (
    <AButton variant="outline" block loading={leaving} onClick={signOut}>
      <LogOut aria-hidden strokeWidth={1.6} />
      Cerrar sesión
    </AButton>
  );
}
```

- [ ] **Step 3: La pantalla.** Crear `src/app/alumna/(app)/cuenta/page.tsx`:

```tsx
import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Marca } from '@/components/alumna/marca';
import { AppColumns } from '@/components/alumna/shell';
import { SignOutButton } from '@/components/alumna/sign-out-button';
import { db } from '@/db';
import { menuGroups } from '@/lib/alumna/menu';
import { requireAlumna } from '@/lib/alumna/session';
import { getSetting } from '@/lib/settings/service';

export const metadata: Metadata = { title: 'Tu cuenta' };

/**
 * Tu cuenta: el menú del celular. Los renglones salen de MENU (src/lib/alumna/menu.ts): cada paquete agrega el suyo.
 * No está redibujada con la línea (PENDIENTES-FABLE.md): va con sus piezas, tarjetas blancas sobre marfil.
 */
export default async function CuentaPage() {
  const alumna = await requireAlumna();
  const address = (await getSetting(db, 'direccion'))?.value;
  const studio = ['LÜMA Pilates', address?.direccion, address?.ciudad].filter(Boolean).join(' · ');

  return (
    <AppColumns>
      <Marca className="lg:hidden" />
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">Tu cuenta</h1>
        <p className="text-base break-all text-(--a-txt2)">{alumna.email}</p>
      </header>

      {/* El pase «Tu paquete» va aquí (lo pone el 2c). */}

      {menuGroups().map((group) => (
        <section key={group.id} aria-labelledby={`grupo-${group.id}`} className="flex flex-col gap-2">
          <h2 id={`grupo-${group.id}`} className="px-1 font-sans text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
            {group.label}
          </h2>
          <div className="overflow-hidden rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)">
            {group.items.map((item) => (
              <Link key={item.id} href={item.href} className="flex min-h-16 items-center gap-3.5 px-4 py-3 outline-none not-first:border-t not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background">
                <item.icon aria-hidden className="size-[22px] shrink-0" strokeWidth={1.6} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.title}</span>
                  <span className="block text-sm text-(--a-txt2)">{item.detail}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <SignOutButton />
      <p className="text-center text-sm text-(--a-txt2)">{studio}</p>
    </AppColumns>
  );
}
```

- [ ] **Step 4: Correr las pruebas.** Avisar al usuario (puerto 3100).

Run: `P exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora cuenta armazon`
Expected: PASS: `cuenta`, 4 pruebas; `armazon`, 4.

- [ ] **Step 5: Revisar.**

Run: `P exec tsc --noEmit` y `P lint`
Expected: sin errores.

- [ ] **Step 6: Commit.**

```bash
git add src/components/alumna/sign-out-button.tsx "src/app/alumna/(app)/cuenta" tests/e2e/cuenta.alumna.ts
git commit -m "Alumnas: Tu cuenta y cerrar sesión"
```

---

### Task 14: App instalable: manifiesto, íconos y service worker

Leer antes `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`.

Spec, secciones 2 y 6:

- El manifiesto de la alumna y el service worker **solo se sirven por su dirección**. Son rutas dentro de `src/app/alumna/` y el proxy las trae desde `/manifest.webmanifest` y `/sw.js` (ya está en `routeFor`, tarea 2). `src/app/manifest.ts` **es el del panel** (está en producción desde `abdb10f`) y no se toca: por la dirección del panel sigue respondiendo en `/manifest.webmanifest`; por la de la alumna nunca se alcanza, porque el proxy reescribe antes. Nada va en `public/sw.js` (saldría en las dos).
- **Un solo `<link rel="manifest">`.** `src/app/manifest.ts` ya hace que Next ponga `<link rel="manifest" href="/manifest.webmanifest">` en todas las páginas, también en las de la alumna, y por su dirección esa misma ruta da el suyo. Antes de poner `manifest` en el `metadata` de `src/app/alumna/layout.tsx` (Step 7), revisar en la página si el link ya sale: si sale, no repetirlo. La prueba pide exactamente uno.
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
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');

    // Por la dirección de la alumna es el suyo, no el del panel (src/app/manifest.ts).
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
// /manifest.webmanifest. Por la del panel, esa dirección da el del panel (src/app/manifest.ts).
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
  h1 em { font-style: normal; }
  p { margin: 0 0 24px; color: #5b524a; }
  /* El botón de la línea: pastilla carbón que pasa a tierra. */
  a { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 32px; border-radius: 999px; background: #2c2c2c; color: #f9f3e8; font-size: 14px; font-weight: 500; text-decoration: none; transition: background-color .3s; }
  a:hover, a:active { background: #9c5449; }
  a:focus-visible { outline: 2px solid #2c2c2c; outline-offset: 3px; }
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
  // Quitar esta línea si src/app/manifest.ts ya pone el link (ver arriba, «Un solo <link rel="manifest">»).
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

// Capturas de cada pantalla del 2b, para compararlas con el diseño (spec, sección 9, «Fidelidad»).
// No corren con las demás pruebas: solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');

async function foto(page: Page, nombre: string) {
  // A que terminen las entradas (la hoja que sube, la ventana).
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/${nombre}.png` });
  // ¿La hoja o ventana pide bajar para verla completa? Lo revisa Fable en celular (PENDIENTES-FABLE.md).
  const baja = await page
    .getByRole('dialog')
    .evaluate((el) => el.scrollHeight - el.clientHeight)
    .catch(() => 0);
  if (baja > 2) console.log(`${esComputadora(page) ? 'computadora' : 'celular'} · ${nombre}: hay que bajar ${baja} px`);
}

test('la primera vez', async ({ page }) => {
  await visit(page, '/');
  await foto(page, '1-horario-sin-cuenta');

  await visit(page, '/entrar');
  await foto(page, '2-entrar');

  await pedirCodigo(page, correoDe(page, 'capturas'));
  await page.getByLabel('Tu código de 6 números').fill('4829');
  await foto(page, '3-codigo');
  await escribirCodigo(page, '000000');
  await expect(page.getByRole('alert').filter({ hasText: 'Mmm, ese código no coincide.' })).toBeVisible();
  await foto(page, '3-codigo-equivocado');

  await escribirCodigo(page);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
  await hoja.getByLabel('Apellido').fill('Martínez');
  await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
  await hoja.getByLabel('Día').fill('14');
  await hoja.getByLabel('Mes').selectOption('03');
  await hoja.getByLabel('Año').fill('1994');
  await foto(page, '4-tus-datos');
  await hoja.getByRole('button', { name: 'Continuar' }).click();

  await expect(hoja.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
  await foto(page, '7-conocete');
});

test.describe('con sesión', () => {
  test.use({ storageState: ALUMNA });

  test('el armazón y Tu cuenta', async ({ page }) => {
    await visit(page, '/');
    await foto(page, '9-armazon');
    await visit(page, '/cuenta');
    await foto(page, 'cuenta');
  });
});
```

- [ ] **Step 2: Comparar cada pantalla contra el diseño.** Avisar al usuario (puerto 3100).

Run (PowerShell): `$env:CAPTURAS='1'; npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas; Remove-Item Env:CAPTURAS`
Expected: 4 pruebas pasan, quedan 16 capturas (8 por ancho) en `fidelidad/alumna/celular/` y `fidelidad/alumna/computadora/`, y la terminal dice qué hojas piden bajar.

Comparar las de computadora con las del diseño, que están en `..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2b\` (el diseño mide 1280 × 800 y la prueba 1440 × 900: se comparan las piezas, no la página entera). Las medidas exactas de cada pieza están en `estilos-calculados.json`; si hace falta, con las herramientas de desarrollo del navegador se lee el estilo calculado de la app y se compara contra ese archivo.

| Captura de la app | Diseño |
|---|---|
| `1-horario-sin-cuenta.png` | `compu-1-horario-sin-cuenta.png` (la cabecera y la columna del estudio; el horario y los precios son del 2c) |
| `2-entrar.png` | `compu-2-entrar.png` |
| `3-codigo.png` | `compu-3-codigo.png` |
| `3-codigo-equivocado.png` | `compu-3-codigo-equivocado.png` (el texto del diseño todavía dice «¿Lo intentas otra vez?»; va el del usuario) |
| `4-tus-datos.png` | `compu-4-tus-datos.png` (más «Usar otro correo» abajo) |
| `7-conocete.png` | `compu-7-conocete.png` |
| `9-armazon.png` | `compu-9-armazon.png` (el menú y el título; sin el saldo, las clases ni la columna derecha, que son del 2c) |
| `cuenta.png` | No hay: Fable la dibuja en la primera pasada |

Corregir en el código lo que no coincida y volver a capturar hasta que cada pareja se vea igual. Lo que se queda distinto a propósito está en «Lecturas de este plan» (la ✕ de 44 px, las ligas dentro de un texto con su línea, «Usar otro correo», «Cerrar sesión» junto al nombre); cualquier otra diferencia que se decida dejar se anota en el commit.

Las de celular no tienen contra qué compararse todavía (Fable las revisa: `PENDIENTES-FABLE.md`). Revisar solo que nada se corte ni se encime a 390 px, y **anotar en el mensaje final para el usuario qué hojas piden bajar** (sobre todo Conócete).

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
- `CAPTURAS=1` con esos proyectos y el archivo `capturas` deja en `fidelidad/alumna/` una captura de cada pantalla, para compararla con el diseño (`research\diseno-ui-ux\alumna-linea-web-2026-11-28\referencia-2b\` en la carpeta `luma`).
```

Agregar una sección nueva antes de «## Vista previa»:

```markdown
## La app de las alumnas

Un solo sistema en dos direcciones: el panel (`app.lumapilates.mx`) y la app de las alumnas (`reservas.lumapilates.mx`, variable `ALUMNA_HOST`).

- **Rutas.** Sus páginas viven en `src/app/alumna/` y se sirven sin ese prefijo: `/cuenta` muestra `src/app/alumna/(app)/cuenta`. Qué se sirve en cada dirección lo decide `routeFor` (`src/lib/alumna/host.ts`) y lo aplica `src/proxy.ts`. Escribir `/alumna/...` a mano da 404 en las dos.
- **Cuentas.** Una segunda instancia de Better Auth (`src/lib/alumna-auth.ts`, en `/api/alumna/auth`), con tablas propias (`student`, `student_session`, `student_account`, `student_verification`, `student_rate_limit`) y otra cookie (`luma-alumna.*`). No comparte nada con las cuentas del equipo: una coach que toma clases tiene dos cuentas con el mismo correo.
- **Entrar.** Con Google o con un código de 6 números por correo (10 minutos, 3 intentos); sin contraseña. Límites: 5 códigos por correo y 20 por IP cada 15 minutos (`src/lib/alumna/code-limit.ts`). La sesión dura 90 días.
- **La primera vez.** Un paso a paso armado desde una lista (`FIRST_TIME` en `src/lib/alumna/first-time.ts`): hoy Tus datos y Conócete. Cada paso tiene su pantalla en `STEP_SCREENS` (`src/app/alumna/entrar/entrar-flow.tsx`). Mientras le falte un paso, toda pantalla con cuenta la manda a `/entrar`.
- **Quién es.** `getAlumna()` y `requireAlumna()` (`src/lib/alumna/session.ts`). Toda acción de servidor va dentro de `runAlumnaAction` (`src/lib/alumna/action.ts`), que saca a la alumna de su sesión.
- **Salud (Conócete).** `src/lib/alumna/health.ts`. Nada de eso va a la bitácora ni a `console.*`.
- **La línea de la web.** Las piezas están en `src/components/alumna/` y sus valores en `src/app/alumna/alumna.css`. El diseño de referencia vive en `research\diseno-ui-ux\alumna-linea-web-2026-11-28\` (carpeta `luma`).
- **Armazón.** `src/components/alumna/shell.tsx`: barra de abajo con menos de 1024 px y menú a un lado desde 1024 px. El menú de la cuenta sale de `MENU` (`src/lib/alumna/menu.ts`): cada función nueva agrega ahí su renglón.
- **Instalable.** El manifiesto, el service worker y «Sin conexión» son rutas de `src/app/alumna/` (`manifest.webmanifest`, `sw.js`, `sin-conexion`), para que solo existan en su dirección. El panel tiene su propio manifiesto (`src/app/manifest.ts`), en la misma dirección `/manifest.webmanifest` pero por la suya. Íconos: `pnpm exec tsx scripts/hacer-iconos.ts`. Foto fija: `pnpm exec tsx scripts/fotos-alumna.ts ../web`. Banderas de la lada: `pnpm exec tsx scripts/banderas-alumna.ts`.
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
src/components/alumna/ las piezas de la línea de la web, la primera vez y el armazón
src/lib/alumna/     su dirección, su sesión, sus datos, la primera vez, lo de salud y el menú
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

Run: `grep -rn "console\." src/lib/alumna/health.ts src/app/alumna/_acciones/salud.ts src/components/alumna/conocete-form.tsx src/app/alumna/entrar/conocete-step.tsx`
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
git merge --no-ff reservas-2b -m "Reservas 2b: entrar, la primera vez y el armazón de la app de la alumna"
git switch reservas-2b
```

Ojo: `reservas-2` no se cambia de rama en `luma\reservas` si otra sesión trabaja ahí; si esa carpeta la tiene sacada, la unión se hace desde ella con permiso del usuario, o con `git worktree` aparte.

Si choca la migración (otra rama ya unió una `0017`): seguir «Puntos de aviso al usuario», arriba. Después de resolver, `P test` otra vez.

Marcar **C4** en `..\..\RUTA-EJECUCION-2.md` con la fecha y el commit de la unión (`[x] AAAA-MM-DD · <commit>`).

Decirle al usuario, en ese momento:

- El 2b terminó y está unido a `reservas-2`. Nada se subió.
- Puede abrir a la vez, cada uno con su plan, **2c**, **2d** (menos «cambiar de clase»), **2e-avisos** y **2f-cuenta**, con las plantillas del final de la ruta.
- Lo que le toca a él para verlo en producción: la dirección `reservas.lumapilates.mx` y el proyecto de Google (README, «La dirección de las alumnas»).
- Las diferencias con el diseño que se dejaron a propósito, y qué hojas piden bajar en celular (para Fable).

---

### Task 16: El horario real en `reservas:cargar`

Spec, sección 3: el horario real es de 8, 9 y 10 AM y de 6, 7 y 8 PM, de lunes a sábado; el viernes sin la de 8 PM y el sábado sin tarde. El 2a lo cargó con 7 AM y todas las tardes. La coach de cada hora sigue siendo un reparto de ejemplo (duda de la sección 11).

No necesita nada de las demás tareas: se puede hacer en cualquier momento antes de la 15.

**Files:**
- Modify: `src/lib/booking/seed-data.ts`
- Modify: `src/lib/booking/seed.ts`
- Test: `tests/booking-seed.test.ts`

- [ ] **Step 1: Cambiar la prueba.** En `tests/booking-seed.test.ts`, reemplazar la prueba `'el horario es de lunes a sábado, 7 a 10 AM y 6 a 8 PM, con coaches que están en el equipo'` completa por:

```ts
  it('el horario es el real: 8 a 10 AM y 6 a 8 PM, el viernes sin 8 PM y el sábado sin tarde', () => {
    expect(Object.keys(SEED_SCHEDULE)).toEqual(['08:00', '09:00', '10:00', '18:00', '19:00', '20:00']);
    const instructoras = SEED_TEAM.filter((t) => t.kind === 'instructora').map((t) => t.name);
    for (const [time, coaches] of Object.entries(SEED_SCHEDULE)) {
      expect(coaches, time).toHaveLength(6);
      for (const name of coaches) if (name) expect(instructoras, `${time}: ${name}`).toContain(name);
    }
    // Lunes es el 0 y sábado el 5. Sin clase: null.
    expect(SEED_SCHEDULE['20:00'][4]).toBeNull();
    for (const time of ['18:00', '19:00', '20:00']) expect(SEED_SCHEDULE[time][5], time).toBeNull();
    expect(Object.values(SEED_SCHEDULE).flat().filter(Boolean)).toHaveLength(32);
  });
```

Y en `describe('pnpm reservas:cargar', …)`:

- en la primera prueba, cambiar `slots: 42` por `slots: 32`, y las dos últimas líneas (`lunes7`) por:

```ts
    const ocho = await db.select().from(scheduleSlot).where(eq(scheduleSlot.startTime, '08:00'));
    expect(ocho.map((s) => s.weekday).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(await db.select().from(scheduleSlot).where(eq(scheduleSlot.startTime, '07:00'))).toHaveLength(0);
```

- en la segunda, cambiar `toHaveLength(41)` por `toHaveLength(31)`;
- en la tercera, cambiar el comentario y la cuenta por:

```ts
    // Lunes 23 de noviembre, 10:00 AM: de hoy quedan las 3 de la tarde; el resto de la semana (martes a jueves 6,
    // viernes 5, sábado 3), una semana entera (32) y el lunes 7 completo (6).
    expect(await generateSessions(db, at('2026-11-23', '10:00'))).toBe(3 + 26 + 32 + 6);
```

Run: `P test tests/booking-seed.test.ts`
Expected: FAIL: las horas todavía empiezan en `07:00` y hay 42.

- [ ] **Step 2: El horario.** En `src/lib/booking/seed-data.ts`, reemplazar el comentario y la constante `SEED_SCHEDULE` completos por:

```ts
/**
 * El horario semanal: por cada hora, la coach de lunes a sábado (6 lugares, como están en su ficha del equipo).
 * null = esa hora no hay clase. Las horas son las reales (spec 2A, sección 3): el viernes no hay de 8 PM y el
 * sábado no hay tarde. DE EJEMPLO: qué coach da cada una falta confirmarlo con el estudio.
 */
export const SEED_SCHEDULE: Record<string, (string | null)[]> = {
  '08:00': ['Mary Tere', 'Gaby', 'Vero', 'Gaby', 'Vero', 'Gaby'],
  '09:00': ['Gaby', 'Vero', 'Mary Tere', 'Vero', 'Mary Tere', 'Vero'],
  '10:00': ['Vero', 'Mary Tere', 'Gaby', 'Mary Tere', 'Gaby', 'Vero'],
  '18:00': ['Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', null],
  '19:00': ['Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan', null],
  '20:00': ['Vero', 'Gaby', 'Mary Tere', 'Gaby', null, null],
};
```

- [ ] **Step 3: Saltar las horas sin clase.** En `src/lib/booking/seed.ts`, dentro del `for` que arma el horario, cambiar:

```ts
        coaches.forEach((name, weekday) => {
          const coachId = byName.get(name);
```

por:

```ts
        coaches.forEach((name, weekday) => {
          // Esa hora, ese día, no hay clase.
          if (name === null) return;
          const coachId = byName.get(name);
```

Run: `P test tests/booking-seed.test.ts`
Expected: PASS.

- [ ] **Step 4: Revisar.**

Run: `P test`, `P exec tsc --noEmit` y `P lint`
Expected: todo en verde. Si otra prueba contaba 42 horas o clases de las 7:00 (`grep -rn "07:00\|42" tests/booking*`), se ajusta a 32 y a las 8:00 con el mismo cálculo.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/booking/seed-data.ts src/lib/booking/seed.ts tests/booking-seed.test.ts
git commit -m "Reservas: el horario real en la carga (8 a 10 AM y 6 a 8 PM, viernes y sábado más cortos)"
```

---

## Pendientes que deja este paquete

Para los paquetes que siguen:

- **2c:** pone el horario y los precios dentro de `Vitrina` (sin cuenta) y en `src/app/alumna/(app)/page.tsx` con `AppColumns` y su columna derecha (con cuenta); pasa el saldo a `AlumnaShell` (`pass`: la tarjeta blanca del menú de computadora) y el pase «Tu paquete» a Tu cuenta; al tocar una clase sin cuenta, manda a `/entrar?volver=/clase/<id>` (Conócete ya dice «Guardar y elegir mi lugar» en ese caso); usa `student.noClassesNoticeAt` para que el aviso de «sin clases» salga una sola vez y `student.scheduleView` para recordar Día o Semana (las columnas ya están en la 0017; el 2c pone cuándo se llenan y con qué abre si están vacías).
- **2e:** pone la campana donde la dibuje Fable (`bell` en `AlumnaShell`) y en Tu cuenta; agrega al service worker (`src/app/alumna/sw.js/route.ts`) recibir los avisos; agrega a `MENU` el renglón de Avisos.
- **2f:** agrega a `MENU` los renglones de Mis datos, Pon LÜMA en tu inicio, Términos y privacidad y Escríbenos; Tu salud usa `ConoceteForm` con lo guardado (`initial`; lo que no contestó sale sin marcar, por `conoceteInicial`) y trae «Borrar mis datos de salud» (`consent_withdrawn_at` ya existe); cambia `TERMS_URL` y `PRIVACY_URL` por su página propia; enciende el cambio de correo por código (quitar `/email-otp/request-email-change` y `/email-otp/change-email` de `DISABLED_ALUMNA_AUTH_PATHS` y poner `changeEmail` en el plugin); «Cerrar en todos mis dispositivos» (`alumnaAuthClient.revokeSessions()`, ya probado en `tests/alumna-auth.test.ts`); las transiciones de vista.
- **3:** agrega «Tu plan» a `FIRST_TIME` (`order` entre 10 y 90; su `applies` no debe cambiar a mitad de la primera vez: si deja de aplicar al pagar, «Paso x de N» cambia de cuenta) y su pantalla a `STEP_SCREENS`; «Pagos y recibos» a `MENU`; las tarjetas «Comprar paquete» y «Regalar clases» a la columna derecha.

Para Fable (`..\..\research\diseno-ui-ux\alumna-linea-web-2026-11-28\PENDIENTES-FABLE.md`):

- Cómo quedan en celular Entrar, el código, Tus datos y Conócete con las piezas de computadora, y si Conócete cabe sin bajar.
- Los estados no dibujados, «Usar otro correo», «Cerrar sesión» en computadora, la lista de países completa y Tu cuenta en celular.
- La campana en computadora, en la primera pasada de pantallas compartidas.

Para el usuario o para la entrega:

- Dar de alta `reservas.lumapilates.mx` (README).
- El proyecto de Google (README) espera a que el usuario hable con las dueñas: va con la cuenta de Google del estudio (spec, sección 11). No frena este paquete: sin sus dos variables, el botón de Google no aparece y se entra con el código.
- Con el proyecto de Google listo, probar «Continuar con Google» de punta a punta: una cuenta nueva, y que un correo que ya entró con código quede en la misma cuenta. Sin un Google de verdad no se puede probar; aquí solo quedó configurado (`accountLinking` en `src/lib/alumna-auth.ts`).
- Probar en un iPhone real: que el teléfono ofrezca pegar el código del correo, que la lista de países abra bien y que la app instalada conserve la sesión.
- Decidir si la app de las alumnas debe salir en buscadores. Hoy hereda `noindex` del layout raíz.
- Las sesiones y los códigos vencidos de las alumnas no se limpian solos (tampoco los del equipo): Better Auth los ignora, pero las filas se quedan. Si llega a pesar, se agrega a la limpieza diaria (`src/lib/maintenance/cleanup.ts`).
