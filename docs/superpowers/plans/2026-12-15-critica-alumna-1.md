# Primera crítica de la alumna · plan de implementación

> **Para quien ejecuta (agentes):** SUB-SKILL OBLIGATORIA: `superpowers:subagent-driven-development` (recomendada) o `superpowers:executing-plans`, tarea por tarea. Los pasos llevan casillas (`- [ ]`).
>
> **Mandan sobre este plan** (CLAUDE.md): «Nada que se vea se programa sin dibujo aprobado» (2026-12-11), «Hojas y ventanas» (D-64, D-67, D-69), «Pruebas y uniones en `reservas`» (2026-12-09), «Cada agente, con el modelo de su turno» (2026-12-12) y «Cuidar el contexto». Si el plan y el dibujo no dicen lo mismo, **se detiene esa parte y se pregunta**: no se elige por cuenta propia.

> **Cómo se verifica (2026-12-15, decidido por el usuario; `ELECCIONES-CRITICA-ALUMNA-1.md`, «Cómo se verifica», luma-docs `d822234`) · manda sobre todo el plan:** el usuario revisa a ojo. **Sin fotos** (`pnpm fotos`, `zz-*`, la comprobación visual de cada tarea), **sin comparación de Fable (T21 fuera)**, **sin Red local** y **sin navegador local** (T18 fuera; las pruebas de navegador que una tarea cambia se ajustan sin correrlas y corren en la CI), salvo la prueba que reproduce una falla si de verdad hace falta. Se quedan `tsc`, `lint`, las pruebas rápidas de lo tocado y la CI al subir, sin esperarla. Al cerrar cada tanda se le dice al usuario qué abrir para verlo. La Red de la unión se lee y sus fotos se aceptan como referencias nuevas, sin aprobarlas una por una. T20 queda en: los flujos nuevos y las fotos nuevas de la Red, escritos sin correrlos aquí. T22 (casos de Fable para la `0028`) se queda: son pruebas de base, no de dibujo.

**Goal:** arreglar lo que el usuario encontró al probar la app de la alumna en producción (primera crítica, 2026-12-15), como lo aprobó en el dibujo `1797337517-bda1`.

**Architecture:** la mayoría son cambios de pantalla sobre piezas que ya existen (`ASheet`, `AField`, el horario, el carrusel, la barra de abajo, la campana). Lo nuevo de fondo: la migración `0028` (el contacto de emergencia sale de `student_health` a `student`, la marca de cortesía ya vista y el borrado de los avisos viejos), un escalón de tamaño para monitores grandes (`zoom` de CSS con dos números, letra y ancho) y la hoja de cortesía al abrir. La hoja sobre el teclado **no se programa aquí**: es de `reservas-acceso` (`ASheet teclado`); este plan la trae y la usa.

**Tech Stack:** Next.js 16 (App Router, acciones de servidor), TypeScript, Drizzle (Postgres; PGlite en `vitest`), Tailwind 4, Base UI, Motion, Lucide, Playwright, Vitest.

**Lo aprobado:** `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\critica-alumna-2026-12-15\ELECCIONES-CRITICA-ALUMNA-1.md`, tabla «APROBADO (2026-12-15) · versión `1797337517-bda1`». **Esa tabla manda sobre `DIBUJO-l.md` y `DIBUJO-m.md`**: en dos filas el usuario no eligió lo recomendado (la letra del monitor es **×1.15**, no ×1.25; las celdas de la semana en celular van **como hoy: raya, ícono y punto, sin palabra**).

**Modelo y esfuerzo:** uno por tarea, en «Tareas y tandas». Todo agente se lanza con `model` y esfuerzo explícitos y la sesión lo anota en su estado (`C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\critica-alumna-estado.md`, que crea la T0). La sesión que ejecuta: Opus, high.

**Escrito el** 2026-12-15 con Opus, high (las secciones de tareas, con tres agentes Opus high; la migración, revisada en xhigh en su revisión). Solo el plan: no se ejecutó nada.

---

## Fuentes (leer solo lo que la tarea pide, con `grep -n` y rangos)

`D` = `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\critica-alumna-2026-12-15`.

| Qué | Dónde |
|---|---|
| Lo aprobado (manda) | `D\ELECCIONES-CRITICA-ALUMNA-1.md`: «Aprobado por texto», las tres tandas de respuestas y «APROBADO» |
| Medidas, comportamiento y textos, parte l (registro, hojas, cuenta, instalar, avisos, regalo) | `D\DIBUJO-l.md` (§3 hojas, §4 comportamiento, §5 pasos de iOS, §6 textos) |
| Medidas y textos, parte m (monitor, semana, paquetes, letra, pausa, barra, avisos) | `D\DIBUJO-m.md` (§4 textos, §5 medidas) |
| CSS del dibujo (los valores salen de aquí, no de la descripción) | `D\fuente\mas-3e-l.css` (153 renglones), `D\fuente\mas-3e-m.css` (79) |
| Textos y orden de cada estado | `D\fuente\mas-3e-l.js`, `D\fuente\mas-3e-m.js`; las pantallas y sus controles en `D\fuente\g1-l.js`, `D\fuente\g1-m.js` |
| Fotos del dibujo | `D\shots\l\l-<grupo>-<ancho>[-<estado>].png` (122), `D\shots\m\m-<grupo>-<ancho>.png` (52). **Salen con lo recomendado**: para el monitor (letra) y la semana (celda) se mide del CSS con la elección aprobada (`gmmon.letra = '1.15'`, `gmsem.cel = 'icono'`), o se saca la foto con esa elección (`D\ve.cjs`, `D\prueba-m.cjs`) |
| Ver el dibujo | `D\_local-critica-alumna-l.html` y `D\_local-critica-alumna-m.html` (con `SOLO=l node arma.cjs` / `SOLO=m`) |
| La hoja con teclado (de `reservas-acceso`) | `git -C <W> show reservas-acceso:src/components/alumna/sheet.tsx` (prop `teclado`, `data-teclado`), `…:src/components/alumna/use-teclado.ts`, `…:tests/e2e/alumna-helpers.ts` (`conTeclado`) |
| Reglas | `C:\Users\OMARCHI\Documents\Developer\luma\CLAUDE.md` y `C:\Users\OMARCHI\Documents\Developer\luma\RUTA-EJECUCION-2.md` («Pruebas y uniones: las reglas», «Al ejecutar»); hojas: `C:\Users\OMARCHI\Documents\Developer\luma\DESIGN_RULES.md` §6 |

## Qué entra y qué no

**Entra:** C1 (la ayuda de Spam a los 15 s), C2 (las hojas sobre el teclado, usando la pieza de `reservas-acceso`), C3 (la barra de abajo, alumna y panel), C4 y 2b (la semana sin textos de abajo y «Abre…» en la columna del día), C5 (Pon LÜMA en tu inicio, con «Ver más» e iPad), C6 (paquetes al centro), C7 (la letra en celulares de 360 a 430), C9 (la pausa aceptada en menos renglones), C10 (los avisos al abrir desde el inicio), G1 (la hoja de cortesía), G4 (fuera los avisos «Reserva confirmada» y «Cambiaste tu reserva», y se borran los viejos), PC1 (la fecha en tres campos), PC3 (monitor grande), PC4 (todos los errores a la vez), PC5 (el contacto de emergencia sale del alta y vive en Mis datos), y PC2 (Términos y Privacidad a la web) **solo si ya subió `web-horario-paquetes`** (T19).

**No entra:** los correos (C1, C8: la llave DKIM ya se borró; falta la prueba del usuario, no hay código); G2 (Paquetes no vende: es el 3b); G3 («Mi lugar de siempre»: es el 4d); G5 (congelar no cambia); la contraseña y todo Entrar que no esté en la tabla de reparto; nada del panel salvo la curva de su barra (C3) y leer el contacto de su nuevo lugar (sin cambio visible).

## Reparto con `reservas-acceso` (acordado el 2026-12-15 entre las dos sesiones)

| Qué | De quién | Cómo lo usa este plan |
|---|---|---|
| `ASheet` con `teclado`, `useTeclado`, `src/lib/teclado.ts`, `conTeclado` (`a47a4381`, borde en `9ebd1f43`) | `reservas-acceso` | No se tocan. La pieza no esconde nada por su cuenta: pega la hoja al teclado (tope de 85 %), le pone `data-teclado` y 12 px de aire abajo. Cada pieza de este plan esconde lo suyo con `in-data-[teclado]:hidden` (regla de `DIBUJO-l` §4) |
| `entrar-flow.tsx`, `email-step.tsx`, `crear-cuenta-step.tsx`, `paso-codigo.tsx`; `code-step.tsx` puede cambiar en su T9 | `reservas-acceso` (quedan quietos **tras su T12**; avisa con el commit) | Lo de este plan que toca el flujo de entrar (T11 a T15) va **después de traer `reservas-acceso`** (T10) |
| `src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx` (su T11 saca `PasoCodigo` de ahí) | `reservas-acceso` | No se toca hasta la T10 |
| Migración `0027` (`student.password_offered_at`) | `reservas-acceso` | La `0028` de este plan se genera **después** de la T10, sobre su snapshot |
| `ACCOUNT_PAUSED` («Tu cuenta está en pausa. Escríbenos y lo vemos.») | `reservas-acceso` (decisión del usuario) | No se cambia |
| `profile-step.tsx`, `conocete-step.tsx`, `conocete-form.tsx`, `first-time.ts`, el renglón de Spam de `code-step.tsx`, Mis datos (salvo `hoja-correo.tsx`), Tu salud | este plan | — |
| El `<ASheet teclado>` de `EntrarFlow` cubre las vistas `paso` (Tus datos, Conócete) | por confirmar con `reservas-acceso` al entregar su T8 | Si no las cubre, la T15 se lo pide a esa sesión (es su archivo), no lo cambia aquí |

**Orden de unión:** `reservas-acceso` primero, o las dos en una rama de unión. Lo decide el usuario. Esta rama no se une sola.

## Dónde se ejecuta y qué espera

| | |
|---|---|
| Worktree (`W`) | `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna` |
| Rama | `reservas-critica-alumna`, salida de `reservas-2` `e56727b9` (lote C1) |
| Puerto e2e | **3172** (`--puerto 3172` en `pnpm fotos`; `$env:E2E_PORT='3172'` en `test:e2e`). Usados en otras notas: 3100 a 3165, 3170, 3177 a 3198 (salteados) |
| Candado del navegador | `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna-navegador.lock` |
| Postgres real | `P test:pg <archivo>`, **en fila con el navegador de este worktree** |
| Producción | va en la `0026` (más la `0027` de `reservas-acceso`): al desplegar corre la `0028`, que **borra avisos y mueve el contacto**: Fable la ataca en la T22 y el usuario la ve antes de subir |
| Se une | por lote, con el OK del usuario. Esta rama cierra con «**Lista, espera el lote**» |

**Qué corre aquí y qué en GitHub:** aquí `tsc`, `lint`, `vitest` y `test:pg` de lo tocado, `pnpm fotos` para comparar y `test:e2e` solo de los archivos tocados. En GitHub, al cerrar (T24): la CI completa y la Red.

## Reglas para todas las tareas

- `P` = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna`. El Node global (22.12) no se cambia.
- **Sin `cd`**: rutas absolutas y `git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna`.
- **Commits:** uno por tarea, en español, **sin `Co-Authored-By`, sin la palabra «claude» y sin línea `Claude-Session`**. Antes de cada commit: `git -C <W> log --format=%B origin/reservas-2..HEAD | grep -ci claude` da 0. Varios agentes comparten el worktree: cada uno hace `git add` **solo de sus archivos**; si `.git/index.lock` está tomado, espera y reintenta.
- **No se sube** hasta la T24, y no se une nada sin el OK del usuario. Nada a `main`.
- **Next 16:** antes de escribir código de Next, leer la guía que toque en `node_modules/next/dist/docs/` (lo pide `AGENTS.md`).
- **`tsc` y `lint` en verde antes de cualquier navegador.** Corridas pesadas con 6 GB libres; todas las capturas de una tanda en **una** invocación de `pnpm fotos`.
- **Textos:** tal cual `DIBUJO-l.md` §6, `DIBUJO-m.md` §4 y `mas-3e-*.js`. Ningún texto se inventa; si falta uno, se pregunta.
- **Valores visuales:** del CSS del dibujo y de las piezas ya aprobadas; nunca de la descripción del plan.
- **Hojas** (CLAUDE.md, «Hojas y ventanas»): celular tope 85 % y un renglón de apoyo como máximo; tableta ventana al centro; la ✕ según D-69; en celular toda hoja baja deslizando; comparar a **390 × 844** y 360 × 740.
- **Una prueba que a veces falla es una falla:** se busca la causa.
- Los `tests/e2e/zz-*.alumna.ts` de las comprobaciones visuales son provisionales: se borran antes del commit de la tarea.

## Cómo se cierra cada tarea de pantalla (comprobación visual, antes de su revisión)

1. `P exec tsc --noEmit -p .` y `P lint` en verde.
2. Un archivo provisional `tests/e2e/zz-fotos-critica-<tarea>.alumna.ts` que arma **la escena del dibujo** (los mismos datos: saldo 7 de 8 que vence el 15 de enero, Sofía, la coach y la clase del dibujo; no vale «son datos de prueba») y saca cada estado que la tarea toca a **390 × 844**, **360 × 740** y **1280 × 800**, más 768 y los anchos que la tarea diga. Fotos a `test-results/zz-critica/<tarea>/<ancho>-<estado>.png`.
3. `P fotos zz-fotos-critica-<tarea>.alumna.ts --puerto 3172` (una invocación por tanda).
4. Comparar cada foto con la del dibujo del mismo estado y ancho y **medir** con `boundingBox()` los valores que la tarea lista. Toda diferencia se corrige o se anota para enseñarla; ninguna se queda como «ya estaba así».
5. Se borra el `zz-*` antes del commit; las mediciones que valga la pena guardar pasan a la prueba de navegador de la T20.

## Decidido en el plan sin preguntar

Lo que no se ve, o se ve con piezas y estados ya aprobados. Fable lo revisa al comparar; lo que se vea distinto se le enseña al usuario.

1. **El contacto de emergencia vive en `student`** (`emergency_name`, `emergency_phone`, texto, `not null default ''`). La `0028` copia lo de `student_health` y borra esas dos columnas de ahí, en la misma migración. El panel lo sigue leyendo con **el mismo permiso de hoy** (`src/lib/equipo/dia.ts`): solo cambia de dónde. Borrar los datos de salud ya no toca el contacto.
2. **Cortesías ya dadas:** la `0028` las deja todas como vistas. La hoja sale solo con las que se den después de desplegar: las de la carga inicial no la disparan. Dónde se guarda la marca: «Preguntas», 1.
3. **El mensaje del boleto:** el boleto aprobado trae un talón con mensaje y el panel no tiene dónde escribirlo; el panel no se toca sin dibujo. Se pregunta: «Preguntas», 2.
4. **Avisos viejos:** la `0028` borra los de `reserva_hecha` y los de `reserva_cambiada` cuyo título es exactamente «Cambiaste tu reserva». «El estudio cambió tu reserva» se queda. Los nuevos de cuando el estudio reserva por ella: «Preguntas», 3.
5. **PC2 espera a `web-horario-paquetes`.** Si al llegar a la T19 no está en `main` de `luma-web`, la T19 se aparta, se anota en el estado y se le dice al usuario.
6. **Pasos de instalar sin comprobar en un teléfono** (iOS 26, iOS 27 con barra Abajo o Arriba, iOS 18, iPad): se programan como el dibujo; quedan anotados para la prueba a mano.

## Nombres compartidos (los usan varias tareas; no se renombran)

| Nombre | Dónde | Lo crea |
|---|---|---|
| `student.emergencyName`, `student.emergencyPhone` | `src/db/schema/booking.ts` | T11 |
| La marca de cortesía vista (`cortesiaVista`, tabla aparte, o `packageSale.cortesiaVistaAt`) | `src/db/schema/booking.ts` | T11, según «Preguntas», 1 |
| `E2E_PORT=3172`, `tests/e2e/zz-fotos-critica-<tarea>.alumna.ts` | — | cada tarea de pantalla |

(Las secciones de tareas agregan aquí los suyos.)

## Tareas y tandas

Las etiquetas de tanda que trae cada tarea en su encabezado son de su parte («m1», «a2»…); **manda esta tabla**. Hasta 3 agentes de código a la vez; los que solo leen o comparan no cuentan. Navegador y Postgres de este worktree, siempre en fila.

| # | Tarea | Modelo, esfuerzo | Depende de |
|---|---|---|---|
| T0 | Antes de empezar | la sesión (Opus, high) | — |
| T1 | La barra de abajo, pareja (C3), alumna y panel | Opus, high | T0 |
| T2 | La letra del celular (C7) | Opus, high | T10, T12 a T16, T3, T4, T5 (toca unos 38 archivos de la alumna) |
| T3 | La semana sin textos de abajo y «Abre…» (C4, 2b) | Opus, high | T0 |
| T4 | Paquetes al centro (C6) | Opus, high | T0 |
| T5 | La pausa en un renglón y «¿Quitamos la pausa?» (C9) | Opus, high | las respuestas de «Preguntas» (pausa) y, si hace falta, el dibujo de Fable |
| T6 | Monitor grande (PC3, letra ×1.15) | Opus, high | T2 |
| T7 | Pon LÜMA en tu inicio (C5) | Opus, high | T0 |
| T8 | Los avisos al abrir desde el inicio (C10) | Opus, high | T0 |
| T9 | Fuera «Reserva confirmada» y «Cambiaste tu reserva» (G4, servidor) | Sonnet, medium | T0 |
| T10 | Traer `reservas-acceso` | la sesión (Opus, high) | el aviso de la contraseña: su T12 cerrada |
| T11 | Migración `0028` | **Opus, xhigh** | T10 y la respuesta de «Preguntas» 1 |
| T12 | El contacto sale del alta y vive en Mis datos (PC5) | Opus, high | T11 |
| T13 | La fecha en tres campos (PC1) | Opus, high | T12 (mismos `hoja-dato.tsx`, `mis-datos.ts`) |
| T14 | Todos los errores a la vez (PC4) | Opus, high | T13 (mismo `profile-step.tsx`) |
| T15 | El código: Spam a los 15 s (C1) | Opus, high | T10 |
| T16 | Las hojas sobre el teclado (C2) | Opus, high | T12 a T15 |
| T17 | Te regalamos clases (G1) | Opus, high | T11, T8 (mismo `layout.tsx`) y la respuesta de «Preguntas» 2 |
| T18 | Navegador, lo de siempre | Sonnet, medium | cada tanda |
| T19 | Términos y Privacidad a la web (PC2) | Sonnet, medium | `web-horario-paquetes` en `main` de la web (**hoy no está**: apartada), T17 |
| T20 | Navegador, lo nuevo, y fotos de la Red | Sonnet, medium | T2, T6, T17 |
| T21 | Comparar con el dibujo: C1, C2, C3 | **Fable, medium** (solo lee) | cada tanda de pantallas |
| T22 | Casos para romper | **Fable, xhigh** (migración) | T11, T17 |
| T23 | Revisión contra lo aprobado | Opus, high (solo lee) | T20 |
| T24 | Cierre | la sesión (Opus, high) | todo |

### Tandas

| Tanda | A la vez | En fila, y por qué |
|---|---|---|
| 1 | T0 | — |
| 2 | T1 ∥ T3 ∥ T4 | Archivos distintos (barra; semana; carrusel). El navegador de cada una, en fila |
| 3 | T7 ∥ T8 ∥ T9 | Archivos distintos. T9 no usa navegador. Al cerrar 2 y 3: **C1** (T21) de lo que ya esté |
| 4 | T5 | Espera las respuestas de la pausa; va sola por el cupo, no por archivos |
| 5 | **T10** sola | Espera el aviso de la contraseña (su T12). Si llega antes, las tandas 2 a 4 se detienen en un punto limpio y se trae |
| 6 | **T11** sola | Migración: sola |
| 7 | T12 ∥ T15 ∥ T17 | Archivos distintos; `entrar.alumna.ts` de T12 y T15 en fila (la de T15 después del commit de la T12) |
| 8 | T13 → T14 | Mismo `profile-step.tsx` |
| 9 | T16 | Toca lo de T12 a T14. Al cerrar 7 a 9: **C2** (T21) y T22 |
| 10 | T2 | Toca unos 38 archivos de la alumna: después de todo lo que los cambia |
| 11 | T6 | `alumna.css`, `sheet.tsx`, `modal.tsx` tras la T2 |
| 12 | T19 (si ya se puede) ∥ T20 ∥ T23 | T23 solo lee |
| 13 | arreglos de T21, T22, T23 → **C3** → T24 | T24 espera todo |

## Preguntas para el usuario (antes de programar lo que frenan) y lo decidido sin preguntar

Juntas de las tres partes; el detalle de cada una está en «Choques y preguntas» al final de su parte. **Lo que se responda aquí manda** sobre esas listas y sobre el código de la tarea: si una respuesta cambia una tarea, la sesión la ajusta en el plan antes de lanzarla.

| # | Pregunta | Frena | Lo que recomiendo |
|---|---|---|---|
| 1 | Dónde se marca que ya vio su cortesía. `package_sale` es de solo agregar (el disparador `package_sale_no_change` de la `0022` rechaza todo cambio) | T11, T17 | **Una tabla aparte `cortesia_vista`** (la venta, la alumna, cuándo), a la que solo se agrega: no abre el candado de las ventas. La `0028` la llena con las cortesías ya dadas. Las partes a y b traen la otra forma (abrir el disparador solo para esa columna): se cambia si se elige la tabla |
| 2 | El boleto aprobado trae un talón con mensaje («Feliz cumpleaños, Sofía…») y el panel no tiene dónde escribirlo | T17 | Boleto **sin talón por ahora** (453 de alto a 390, 503 con dos regalos) y el mensaje cuando Fable dibuje dónde lo escribe el equipo. Es distinto del dibujo: Fable lo enseña al comparar. Si prefieres esperar el dibujo del panel, la T17 espera |
| 3 | «Reserva confirmada» cuando **el estudio** reserva por ella | T9, T11 | Se queda, como «El estudio cambió tu reserva». Las de ella, incluida la lista de espera, se van. Los viejos se borran todos, también los del estudio (no se distinguen) |
| 4a | «¿Quitamos la pausa?» antes de que empiece pierde «Ya no podrás congelarlo otra vez.», y quitarla sí gasta la pausa | T5 | Conservarlo (D-69: si algo se pierde, se dice); Fable lo dibuja |
| 4b | Con la pausa corriendo, «En pausa» sale dos veces (cabeza y renglón) | T5 | La cabeza como el dibujo: «Vence el 15 ene» |
| 4c | La hoja de una pausa que ya corre dice «Dejarla como está» | T5 | «No, dejarla», igual que la nueva |
| 4d | Faltan dibujos del renglón de la pausa: un solo día, un rango que cruza de mes y a 768 | T5 | Fable los dibuja con el 4a, corto, antes de la T5 |
| 5 | Borrar la salud: se quita «Tu contacto de emergencia se queda.», pero el dibujo no trae el texto nuevo | T12 | Quitar ese renglón; el aviso de computadora dice «Listo: borramos lo de tu salud.», como el de celular |
| 6 | La fecha con dos partes vacías (sin dibujo) | T14 | Marcar las dos y decir la primera («Falta el día.») |
| 7 | Sin ✕ mientras guarda: el dibujo lo pone en la hoja del contacto | T12 | Solo en esa, como está dibujado; las demás de Mis datos, como hoy |
| 8 | Términos y privacidad (T19, apartada hasta que suba `web-horario-paquetes`) | T19 | El renglón de Tu cuenta también va a la web; `/cuenta/politicas` se queda hasta entonces |
| 9 | iPad: `/instalar` dibujado a 768 cambiaría también las tabletas Android (sin dibujo) | T7 | El dibujo de iPad solo en iPad; Android como hoy. La hoja «Pon LÜMA» tras reservar no sale en iPad (no está dibujada) |
| 10 | El carrusel cambia de tamaño al desplazar (`view(inline)`) y DESIGN_RULES §9 prohíbe efectos de scroll | T4 | Está en lo aprobado: se programa y se anota la excepción en §9 |
| 11 | La semana **en computadora** también pierde sus textos de abajo (así lo dibuja la 2b a 1280; tu C4 hablaba del celular) | T3 | Como el dibujo |
| 12 | El código de Tu cuenta (`paso-codigo.tsx`, de la contraseña): el dibujo no le pone los 15 s | — | Dejarlo así |

**Respuestas del usuario (2026-12-15) · mandan sobre todo lo de abajo:**

| # | Respuesta | Qué cambia en el plan |
|---|---|---|
| 1 | Tabla aparte | La marca va en una tabla nueva `cortesia_vista` (`sale_id` llave, `student_id`, `seen_at`), solo de agregar; **el disparador `package_sale_no_change` no se toca** y `package_sale` no lleva columna nueva. La `0028` la llena con las cortesías ya dadas. T11 y T17 se ajustan a esto al lanzarlas (la sesión se lo dice a su agente) |
| 2 | Boleto sin talón por ahora | T17 sin mensaje: 453 a 390, 503 con dos regalos |
| 3 | De acuerdo | Como lo recomendado |
| 4a | No hace falta: se ve bien | «Ya no podrás congelarlo otra vez.» **no** se agrega; la hoja como el dibujo |
| 4b | De acuerdo | La cabeza: «Vence el 15 ene» |
| 4c | De acuerdo | «No, dejarla» también en la hoja de una pausa que ya corre |
| 4d | Sin dibujo: con el estilo que ya tenemos | Un día, cruce de mes y 768 con el mismo renglón y sus reglas (aprobado por texto) |
| 5, 6, 7 | De acuerdo | Como lo recomendado |
| 8 | «No íbamos a cambiar Términos y Privacidad de la web: los íbamos a conservar y adoptar» | **T19 en pausa**: antes de programarla se le confirma al usuario cómo queda (el texto de la web se queda; la app liga a él) y qué pasa con la versión aceptada que guarda la app |
| 9, 10, 12 | De acuerdo | Como lo recomendado |
| 11 | La computadora también | La semana en computadora pierde sus textos de abajo, como la 2b |

**Decidido sin preguntar** (Fable lo mira al comparar; si algo no te gusta, se cambia):

- Al abrir, una hoja por vez, en este orden: lugar liberado, meta, regalo y avisos.
- La hoja «¿Te recordamos tu clase?» tras reservar sigue como hoy.
- Las cortesías de Ilimitado y las que se dan como ajuste (no son venta) no sacan la hoja: el boleto enseña un número y no está dibujado para ellas.
- La tarjeta de ejemplo de los avisos usa la hora y la coach de la siguiente clase del estudio, no «Valeria», que no es coach del estudio.
- El hueco de la ✕ mientras el iPhone pregunta mide 44, como la ✕ de la app (el dibujo pone 40), para que el título no se mueva.
- La lista de países del teléfono lleva el mismo zoom que las ventanas en monitor grande.
- En monitor ancho y bajo, escalones de alto de 20 px, para que salga la medida exacta del dibujo.
- La barra sigue la curva del CSS aprobado: a los 100 ms va en 21 %, no en el «40 a 50 %» que dice DIBUJO-m.
- `DESIGN_RULES.md` §6 pasa de 0.36 s a 0.42 s para la barra.
- Qué baja con la letra del celular: la lista de la T2, paso 3. Los números grandes, el logo, las iniciales y el número del día no bajan.
- El celular del contacto se escribe sin lada, como en el dibujo.

**Para la sesión de la contraseña** (se le pide, no se cambia aquí): que el `<ASheet teclado>` de `EntrarFlow` cubra las vistas `paso` y `codigo`, con el aire del dibujo (12 entre piezas, 8 a 360; 8 abajo en el código). Se confirma en la T10, paso 5.

---

## T0 · Antes de empezar (la sesión que ejecuta, Opus high)

- [ ] **1.** `git -C <W> status --short` limpio; `git -C <W> log --oneline -2` muestra el commit de este plan sobre `e56727b9`.
- [ ] **2.** Instalar: `P install --frozen-lockfile`. Esperado: termina sin cambiar `pnpm-lock.yaml`.
- [ ] **3.** Línea base: `P exec tsc --noEmit -p .` y `P lint` en verde; `P test` en verde. Si algo ya falla, se anota en el estado y se avisa antes de tocar nada.
- [ ] **4.** El dibujo sigue como lo dice este plan: `grep -n "APROBADO" D\ELECCIONES-CRITICA-ALUMNA-1.md` trae «APROBADO (2026-12-15) · versión `1797337517-bda1`». Si hay un renglón más nuevo, se lee y, si cambia algo de este plan, se detiene esa parte y se pregunta.
- [ ] **5.** Puerto: `netstat -ano | grep ":3172 "` no da nada; si está tomado, otro libre fuera de la lista y se anota.
- [ ] **6.** El estado (`research\revisiones\critica-alumna-estado.md`) dice qué tanda corre, cada agente con su modelo y esfuerzo, y lo que va en fila y por qué. Se actualiza al cerrar cada tarea.

## Parte m · monitor, semana, paquetes, letra, pausa y barra

Fuente de todo lo de esta parte: `D\DIBUJO-m.md` (§4 textos, §5 medidas) y `D\fuente\mas-3e-m.css` (los valores), con lo **APROBADO** de `D\ELECCIONES-CRITICA-ALUMNA-1.md`, que manda: la letra del monitor es **×1.15** (no ×1.25) y la celda de la semana va **como hoy: raya, ícono y punto, sin palabra** (`gmsem.cel = 'icono'`). Las fotos de `D\shots\m\` salen con lo recomendado: para esas dos cosas se mide del CSS con lo aprobado, no de la foto.

**Regla para leer el dibujo de esta parte:** cambia solo lo que el dibujo cambia entre «como está hoy» y «propuesta». Donde la pantalla «hoy» del dibujo ya difiere de la app (por ejemplo, el relleno de 18 de las tarjetas del carrusel, o el día apagado al 50 % en la semana de computadora), es aproximación del taller y **no** se programa.

**Orden y qué va a la vez** (archivos en la tabla de cada tarea):

| Tanda | Tareas | Por qué así |
|---|---|---|
| m1 | T1, T3, T4 a la vez | archivos distintos |
| m2 | T5 | cupo de 3 agentes de código; no choca con m1 |
| m3 | T2 | **después de la T10** (trae `reservas-acceso`: toca `sheet.tsx` y barre sus piezas nuevas) y de T3, T4 y T5 (mismos archivos: `horario-view.tsx`, `precios.tsx`, `quitar-pausa.tsx`) |
| m4 | T6 | después de T2, T3 y T4 (`alumna.css`, `marco.tsx`, `sheet.tsx`, `modal.tsx`, `week-grid.tsx`, `precios.tsx`) |

Las fotos `zz` de una tanda van en **una** invocación de `P fotos`, en fila con el navegador de este worktree.

---

## T1 · La barra de abajo pareja, 0.42 s (Opus, high · tanda m1)

**Archivos:** cambian `src/app/globals.css`, `src/components/alumna/dock.tsx`, `src/components/shell/dock.tsx`, `src/lib/curva.ts` (solo el comentario), `tests/tokens.test.ts`, `tests/e2e/armazon.alumna.ts`, `tests/e2e/armazon.spec.ts`. Fuera del worktree: `C:\Users\OMARCHI\Documents\Developer\luma\DESIGN_RULES.md` (luma-docs; lo sube la T24).

**Dibujo:** grupo 6 (`m-bar-hoy-390`, `m-bar-390`, `m-bar-430`). CSS: `mas-3e-m.css` renglón 75 (`.gm-cv-pareja .dock{transition:translate .42s cubic-bezier(.4,0,.2,1)}`). La del panel «lleva lo mismo» (`DIBUJO-m` §5, «Barra»).

| Pieza | Valor |
|---|---|
| Barra de la alumna, celular | `transition: translate 420ms cubic-bezier(0.4, 0, 0.2, 1)`; con «reducir movimiento», sin transición (como hoy) |
| Barra del panel, celular | `translate, opacity` en 420 ms con la misma curva |
| Camino a los 100 ms (de la curva) | 21 % (≈ 20 de los 96 px que baja: 68 + 28); a los 200 ms, 74 %. `DIBUJO-m` dice «cerca de 40 a 50 %» medido en el taller; manda el CSS (ver «Choques», 9) |
| Tableta (600 a 1023) | sin cambio: no se esconde |

- [ ] **Paso 1: la prueba que falla.** En `tests/tokens.test.ts`, renglón 29, agregar `'e-barra'` a la lista (`['e-out', 'e-in', 'e-spring', 'e-glide', 'e-ui', 'e-barra', 't-press', …]`) y, en `it('las dos curvas siguen, cada una con su valor', …)` (renglón 94), después de `expect(token('e-out'))…`:

```ts
    // La barra de abajo (crítica 1 de la alumna, C3): pareja, para que se alcance a ver irse. Alumna y panel.
    expect(token('e-barra')).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
```

`P test tests/tokens.test.ts` → falla (`e-barra` no existe).

- [ ] **Paso 2: el token.** En `src/app/globals.css`, después del renglón 34 (`--e-glide: cubic-bezier(0.16, 1, 0.3, 1);`):

```css
  /* La barra de abajo al esconderse y al volver (crítica 1 de la alumna, C3; `gm-cv-pareja` de mas-3e-m.css): pareja y de
     0.42 s, para que se alcance a ver irse. Es la única curva aparte de --e-glide y la usan las dos barras (alumna y panel). */
  --e-barra: cubic-bezier(0.4, 0, 0.2, 1);
```

En `src/lib/curva.ts`, al final del comentario de arriba (antes de `*/`), un renglón: ` * Excepción: la barra de abajo va con --e-barra (globals.css, crítica 1 de la alumna).`

`P test tests/tokens.test.ts tests/sin-copias.test.ts` → en verde.

- [ ] **Paso 3: la barra de la alumna.** En `src/components/alumna/dock.tsx`, renglón 34:

```tsx
        'max-[600px]:focus-within:translate-y-0 max-[600px]:motion-safe:transition-[translate] max-[600px]:motion-safe:duration-[420ms] max-[600px]:motion-safe:ease-(--e-barra)',
```

y en el comentario (renglones 18 y 19) «se va bajando su alto + 28 px en 360 ms» pasa a «se va bajando su alto + 28 px en 420 ms con la curva pareja (`--e-barra`, crítica 1, C3)».

- [ ] **Paso 4: la del panel.** En `src/components/shell/dock.tsx`, renglón 44, `motion-safe:duration-[360ms] motion-safe:ease-(--e-ui)` pasa a `motion-safe:duration-[420ms] motion-safe:ease-(--e-barra)`; el comentario de los renglones 39 y 40 queda: `{/* Se esconde en .42 s con la curva pareja (--e-barra; crítica 1 de la alumna, C3: «la del panel lleva lo mismo»). Con el foco adentro vuelve. */}`. `ITEM` (renglón 18) no cambia: es la respuesta al toque.

- [ ] **Paso 5: las pruebas de navegador.** En `tests/e2e/armazon.alumna.ts`, después del renglón 45 (`backdrop-filter`):

```ts
      // C3 (crítica 1): pareja, 0.42 s.
      await expect(barra).toHaveCSS('transition-duration', '0.42s');
      await expect(barra).toHaveCSS('transition-timing-function', 'cubic-bezier(0.4, 0, 0.2, 1)');
```

En `tests/e2e/armazon.spec.ts`, en `la barra se esconde al bajar y vuelve al subir` (renglón 70), después de `const barra = …`:

```ts
    await expect(barra).toHaveCSS('transition-timing-function', 'cubic-bezier(0.4, 0, 0.2, 1)');
    await expect(barra).toHaveCSS('transition-duration', '0.42s, 0.42s');
```

Las esperas de 450 ms de `armazon.alumna.ts` (renglones 59, 93, 103) miden que **no** se mueva: siguen valiendo.

- [ ] **Paso 6: comprobación visual.** `P exec tsc --noEmit -p .` y `P lint` en verde. `tests/e2e/zz-fotos-critica-t1.alumna.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ALUMNA, visit } from './alumna-helpers';

test.use({ storageState: ALUMNA });

// Fotos de la barra a media salida (grupo 6) y el camino a los 100 ms, con la transición detenida.
test('zz T1: la barra pareja', async ({ page }) => {
  for (const [w, h] of [[390, 844], [430, 932], [360, 740]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await visit(page, '/cuenta');
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    const y0 = (await barra.boundingBox())!.y;
    await page.evaluate(() => window.scrollTo(0, 120));
    await expect.poll(() => barra.evaluate((b) => b.getAnimations().length)).toBeGreaterThan(0);
    const camino = await barra.evaluate((b) => {
      const [a] = b.getAnimations();
      a.pause();
      a.currentTime = 100;
      return b.getBoundingClientRect().y;
    });
    console.log(`a ${w}: a los 100 ms bajó ${Math.round(camino - y0)} de 96`);
    await page.screenshot({ path: `test-results/zz-critica/t1/${w}-a-100ms.png` });
  }
});
```

`P fotos zz-fotos-critica-t1.alumna.ts --puerto 3172` (en la tanda m1, junto con las de T3 y T4). Se mide: a los 100 ms bajó 18 a 22 px (21 % de 96); `transition-duration` 0.42 s en 390 y 430; en 768 la barra no se mueve. En el panel, a 390 × 500, `P test:e2e tests/e2e/armazon.spec.ts --grep "la barra se esconde" --project telefono` con `$env:E2E_PORT='3172'`.

- [ ] **Paso 7: la regla.** En `DESIGN_RULES.md` §6, «Movimiento» (renglón 133), «la barra que se esconde al bajar (0,36 s)» pasa a «la barra que se esconde al bajar (0,42 s, con su curva pareja `--e-barra`; crítica 1 de la alumna, 2026-12-15)». Es de luma-docs: se anota en el estado y lo sube la T24.

- [ ] **Paso 8: commit.** Se borra el `zz`. `git -C <W> add src/app/globals.css src/components/alumna/dock.tsx src/components/shell/dock.tsx src/lib/curva.ts tests/tokens.test.ts tests/e2e/armazon.alumna.ts tests/e2e/armazon.spec.ts` y `git -C <W> commit -m "Crítica de la alumna, C3: la barra de abajo se esconde pareja, en 0.42 s, en la alumna y en el panel"`.

---

## T2 · La letra del celular: un paso menos de 360 a 400 (Opus, high · tanda m3)

**Va después de la T10** (`sheet.tsx` y las piezas nuevas de `reservas-acceso` quedan en esta rama) y de T3, T4 y T5.

**Archivos:** cambian `src/app/alumna/alumna.css` y los de la tabla del paso 3 (`marco.tsx`, `modal.tsx`, `sheet.tsx`, `hora.tsx`, `cabecera.tsx`, `desplegable.tsx`, `yes-no.tsx`, `conocete-form.tsx`, `cuenta/cabeza.tsx`, `cuenta/tu-salud.tsx`, `avisos/avisos-pagina.tsx`, `camino/camino-vista.tsx`, `camino/lista-meses.tsx`, `camino/meta-lograda.tsx`, `congelar/pausa-estado.tsx`, `congelar/pausa-form.tsx`, `espera/clase-espera.tsx`, `espera/mis-clases.tsx`, `horario/horario-view.tsx`, `horario/precios.tsx`, `instalar/instalar-vista.tsx`, `mis-clases/cambio-encabezado.tsx`, `mis-clases/cambio-lugar.tsx`, `mis-clases/cancelar.tsx`, `mis-clases/clases.tsx`, `mis-clases/quitar-pausa.tsx`, `paquetes/boleto.tsx`, `paquetes/planes-lista.tsx`, `politicas/cuerpo.tsx`, `reservar/clase-no-esta.tsx`, `reservar/hecha.tsx`, `reservar/lugar-panel.tsx`, `reservar/sin-clases.tsx` en `src/components/alumna/`; y en `src/app/alumna/`: `(app)/cuenta/page.tsx`, `(app)/paquetes/page.tsx`, `(app)/mis-clases/cambiar/[bookingId]/page.tsx`, `textos/hojas-textos.tsx`); nuevo `tests/alumna-letra-celular.test.ts`. `conocete-form.tsx` también lo tocan T11 a T15 (parte l): en fila con ellas.

**Dibujo:** grupo 4 (`m-let-hoy-*` y `m-let-*`, Inicio, Mis clases y Paquetes a 393 y 360; Inicio a 430). CSS: `mas-3e-m.css` renglones 68 y 69 (`.gm-menos`); fórmula y tabla en `DIBUJO-m` §5, «Letra del celular». Los papeles salen del CSS base de la línea: `--l-s-txt` 17, `--l-s-h1` 30, `--l-s-h2` 24, `--l-s-h3` 20, `--l-s-hora` 30; `.hor-t .t1` 27; el precio del carrusel 24.

**Lo que baja y lo que no.** Bajan solo los siete papeles de la tabla, en celular de menos de 430. No bajan: lo de 14 o menos; los números grandes y las iniciales (el sello y el «7» del saldo, la cuenta de clases de Elige, el reloj, los dígitos del código, los números del salón, las iniciales de las caritas y del menú); el logo «LÜMA»; lo que solo existe en computadora (prefijo `lg:` o dentro de un bloque `hidden lg:flex`). «Entrada» (18) no tiene pieza en la app de la alumna (ver «Choques», 7).

| Papel (token) | 360 a 400 | 402 | 412 | 430 o más, tableta y computadora | Fórmula (`clamp`) |
|---|---|---|---|---|---|
| Texto (`--a-l-txt`) | 16 | 16.1 | 16.4 | 17 | `clamp(16px, 16px + (100vw - 400px) * 1 / 30, 17px)` |
| Título (`--a-l-h1`) | 27 | 27.2 | 28.2 | 30 | `… 27px … * 3 / 30, 30px` |
| Título de la fecha (`--a-l-fecha`) | 24 | 24.2 | 25.2 | 27 | `… 24px … * 3 / 30, 27px` |
| Subtítulo (`--a-l-h2`) | 22 | 22.1 | 22.8 | 24 | `… 22px … * 2 / 30, 24px` |
| Tercero (`--a-l-h3`) | 18 | 18.1 | 18.8 | 20 | `… 18px … * 2 / 30, 20px` |
| Hora (`--a-l-hora`) | 26 | 26.3 | 27.6 | 30 | `… 26px … * 4 / 30, 30px` |
| Precio del carrusel (`--a-l-precio`) | 22 | 22.1 | 22.8 | 24 | `… 22px … * 2 / 30, 24px` |

- [ ] **Paso 1: la prueba que falla.** Crear `tests/alumna-letra-celular.test.ts`:

```ts
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/alumna/alumna.css', 'utf8');
/** Los papeles del celular (crítica 1, C7; DIBUJO-m §5): chica de 360 a 400, grande desde 430, en medio sin salto. */
const TABLA: Record<string, [number, number, number, number]> = {
  txt: [16, 16.1, 16.4, 17],
  h1: [27, 27.2, 28.2, 30],
  fecha: [24, 24.2, 25.2, 27],
  h2: [22, 22.1, 22.8, 24],
  h3: [18, 18.1, 18.8, 20],
  hora: [26, 26.3, 27.6, 30],
  precio: [22, 22.1, 22.8, 24],
};

function clamps(): Map<string, (vw: number) => number> {
  const bloque = css.match(/@media \(width < 430px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{([^}]*)\}/)?.[1] ?? '';
  const out = new Map<string, (vw: number) => number>();
  for (const m of bloque.matchAll(/--a-l-(\w+):\s*clamp\((\d+)px,\s*\2px \+ \(100vw - 400px\) \* (\d+) \/ 30,\s*(\d+)px\);/g)) {
    const [chica, paso, grande] = [+m[2], +m[3], +m[4]];
    expect(grande - chica, `--a-l-${m[1]}: el paso es grande − chica`).toBe(paso);
    out.set(m[1], (vw) => Math.min(grande, Math.max(chica, chica + ((vw - 400) * paso) / 30)));
  }
  return out;
}

describe('la letra del celular (crítica 1, C7)', () => {
  it('cada papel, a 360, 400, 402, 412 y 430, como la tabla de DIBUJO-m', () => {
    const c = clamps();
    expect([...c.keys()].sort()).toEqual(Object.keys(TABLA).sort());
    for (const [k, [chica, a402, a412, grande]] of Object.entries(TABLA)) {
      const f = c.get(k)!;
      expect(f(360), k).toBe(chica);
      expect(f(400), k).toBe(chica);
      expect(f(402), k).toBeCloseTo(a402, 1);
      expect(f(412), k).toBeCloseTo(a412, 1);
      expect(f(430), k).toBe(grande);
    }
  });

  it('desde 430, en tableta y en computadora, como hoy', () => {
    const base = css.match(/:root:has\(\[data-alumna\]\)\s*\{\s*--a-l-txt[^}]*\}/)?.[0] ?? '';
    for (const [k, v] of Object.entries(TABLA)) expect(base, k).toContain(`--a-l-${k}: ${v[3]}px;`);
  });

  it('ningún 17, 27 o 30 escrito a mano en celular, salvo los números y lo de computadora', () => {
    const PERMITIDOS = ['camino/sello.tsx', 'paquetes/elige.tsx', 'side-menu.tsx'];
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : f.endsWith('.tsx') ? [join(d, f)] : []));
    const malos = [...archivos('src/components/alumna'), ...archivos('src/app/alumna')]
      .filter((f) => !PERMITIDOS.some((p) => f.replaceAll('\\', '/').endsWith(p)))
      .filter((f) => /(?<![\w:[-])text-\[(17px|27px|30px|1\.6875rem)\]/.test(readFileSync(f, 'utf8')));
    expect(malos).toEqual([]);
  });
});
```

`P test tests/alumna-letra-celular.test.ts` → falla (no hay bloque).

- [ ] **Paso 2: los tokens.** En `src/app/alumna/alumna.css`, después del bloque `:root:has([data-alumna]) {…}` que termina en el renglón 28:

```css
/*
 * La letra del celular (crítica 1 de la alumna, C7; DIBUJO-m §5, decidido el 2026-12-15): hasta 400 px de ancho, un paso
 * menos; desde 430, como hoy; entre 400 y 430 crece poco a poco, sin salto (402 es el iPhone 16 Pro y 412 muchos Android).
 * En tableta y computadora no cambia. Lo de 14 o menos no baja: aquí solo van los papeles de la línea, no los números
 * grandes ni el logo. Fórmula: clamp(chica, chica + (100vw − 400px) × (grande − chica) / 30, grande).
 * Las piezas lo usan con `text-(length:--a-l-…)`. Lo comprueba tests/alumna-letra-celular.test.ts.
 */
:root:has([data-alumna]) {
  --a-l-txt: 17px;
  --a-l-h1: 30px;
  --a-l-fecha: 27px;
  --a-l-h2: 24px;
  --a-l-h3: 20px;
  --a-l-hora: 30px;
  --a-l-precio: 24px;
}
@media (width < 430px) {
  :root:has([data-alumna]) {
    --a-l-txt: clamp(16px, 16px + (100vw - 400px) * 1 / 30, 17px);
    --a-l-h1: clamp(27px, 27px + (100vw - 400px) * 3 / 30, 30px);
    --a-l-fecha: clamp(24px, 24px + (100vw - 400px) * 3 / 30, 27px);
    --a-l-h2: clamp(22px, 22px + (100vw - 400px) * 2 / 30, 24px);
    --a-l-h3: clamp(18px, 18px + (100vw - 400px) * 2 / 30, 20px);
    --a-l-hora: clamp(26px, 26px + (100vw - 400px) * 4 / 30, 30px);
    --a-l-precio: clamp(22px, 22px + (100vw - 400px) * 2 / 30, 24px);
  }
}
```

`text-(length:--x)` (con el tipo) y no `text-(--x)`: sin el tipo, Tailwind 4 lo toma como color, y `tailwind-merge` 3 lo junta bien con los `text-[…]` de un `className` que llega.

- [ ] **Paso 3: cada pieza a su papel.** Se busca el texto, no el número de renglón (la T10 y T3 a T5 movieron algunos). Solo cambia la clase de tamaño; lo demás del renglón queda igual.

| Archivo (`src/components/alumna/` salvo que diga `app/`) | Renglón hoy | Antes | Después |
|---|---|---|---|
| `marco.tsx` | 11 | `text-[17px]` | `text-(length:--a-l-txt)` |
| `modal.tsx` | 45 | `text-[17px]` | `text-(length:--a-l-txt)` |
| `sheet.tsx` | 130 (la hoja) | `text-[17px]` | `text-(length:--a-l-txt)` |
| `sheet.tsx` | 231 (el título) | `text-[24px]` | `text-(length:--a-l-h2)` (`lg:text-[28px]` se queda) |
| `sheet.tsx` | 306 (el renglón de apoyo) | `'text-[17px] leading-normal …'` | `'text-(length:--a-l-txt) leading-normal …'` |
| `cuenta/cabeza.tsx` | 36 / 37 | `text-[30px]` / `text-[17px]` | `text-(length:--a-l-h1)` / `text-(length:--a-l-txt)` |
| `cuenta/tu-salud.tsx` | 343 | `text-[17px]` | `text-(length:--a-l-txt)` (`lg:text-[1.0625rem]` se queda) |
| `desplegable.tsx` | 67 | `text-[17px]` | `text-(length:--a-l-txt)` |
| `conocete-form.tsx` | 234 | `text-[17px]` | `text-(length:--a-l-txt)` |
| `mis-clases/cambio-encabezado.tsx` | 29 / 56 | `text-[17px]` / `text-xl` | `text-(length:--a-l-txt)` / `text-(length:--a-l-h3)` |
| `paquetes/boleto.tsx` | 43 | `text-[17px]` | `text-(length:--a-l-txt)` |
| `politicas/cuerpo.tsx` | 35, 65 / 46 | `text-[17px]` / `text-[24px]` | `text-(length:--a-l-txt)` / `text-(length:--a-l-h2)` |
| `yes-no.tsx` | 33 | `text-[17px]` | `text-(length:--a-l-txt)` |
| `cabecera.tsx` | 20 (`H1`) | `text-[30px]` | `text-(length:--a-l-h1)` |
| `avisos/avisos-pagina.tsx` | 55 | `text-[30px]` | `text-(length:--a-l-h1)` |
| `camino/meta-lograda.tsx` | 48 | `text-[30px]` | `text-(length:--a-l-h1)` |
| `instalar/instalar-vista.tsx` | 236 | `text-[30px]` | `text-(length:--a-l-h1)` |
| `reservar/hecha.tsx` | 91 | `text-[30px]` | `text-(length:--a-l-h1)` |
| `hora.tsx` | 11 | `text-[30px]` | `text-(length:--a-l-hora)` |
| `horario/horario-view.tsx` | 256, 357 | `text-[1.6875rem]` | `text-(length:--a-l-fecha)` |
| `app/alumna/(app)/mis-clases/cambiar/[bookingId]/page.tsx` | 33 | `text-[27px]` | `text-(length:--a-l-fecha)` |
| `congelar/pausa-estado.tsx` | 255 | `text-[24px]` | `text-(length:--a-l-h2)` |
| `horario/precios.tsx` | 92 / 30 | `text-[24px]` / `text-2xl` | `text-(length:--a-l-h2)` / `text-(length:--a-l-precio)` (`lg:text-[26px]` se queda) |
| `mis-clases/cancelar.tsx` | 111 | `text-[24px]` | `text-(length:--a-l-h2)` |
| `mis-clases/quitar-pausa.tsx` | 73 / la tarjeta de la T5 | `text-[24px]` / `text-[17px]` | `text-(length:--a-l-h2)` / `text-(length:--a-l-txt)` |
| `reservar/sin-clases.tsx` | 80 | `text-[24px]` | `text-(length:--a-l-h2)` |
| `app/alumna/(app)/cuenta/page.tsx` | 49 (el nombre) | `text-[24px]` | `text-(length:--a-l-h2)` |
| `app/alumna/textos/hojas-textos.tsx` | 62 | `text-[24px]` | `text-(length:--a-l-h2)` |
| `app/alumna/(app)/paquetes/page.tsx` | 80 | `text-2xl` | `text-(length:--a-l-h2)` |
| `espera/mis-clases.tsx` / `mis-clases/clases.tsx` | 431 / 130 (`<Hora className="text-[24px] …">`) | `text-[24px]` | `text-(length:--a-l-h2)` |
| `camino/camino-vista.tsx` | 21 (`H2`) | `text-xl` | `text-(length:--a-l-h3)` |
| `camino/lista-meses.tsx` | 23 | `text-xl` | `text-(length:--a-l-h3)` |
| `congelar/pausa-form.tsx` | 32 (`H2`) | `text-xl` | `text-(length:--a-l-h3)` |
| `espera/clase-espera.tsx` | 227 | `text-xl` | `text-(length:--a-l-h3)` |
| `espera/mis-clases.tsx` | 174, 491 | `text-[20px]` | `text-(length:--a-l-h3)` |
| `horario/horario-view.tsx` | 371 | `text-xl` | `text-(length:--a-l-h3)` |
| `mis-clases/cambio-lugar.tsx` | 346, 357 | `text-xl` | `text-(length:--a-l-h3)` |
| `mis-clases/clases.tsx` | 83 | `text-[20px]` | `text-(length:--a-l-h3)` |
| `paquetes/planes-lista.tsx` | 34 / 38 | `text-xl` / `text-2xl` | `text-(length:--a-l-h3)` / `text-(length:--a-l-precio)` |
| `reservar/clase-no-esta.tsx` | 30 | `text-xl` | `text-(length:--a-l-h3)` |
| `reservar/lugar-panel.tsx` | 216, 227 | `text-xl` | `text-(length:--a-l-h3)` |

No se tocan (números, logo, iniciales o solo computadora): `camino/sello.tsx:26`, `paquetes/elige.tsx:60`, `paquetes/movimientos.tsx:45`, `camino/camino-vista.tsx:135`, `camino/lista-meses.tsx:34`, `espera/reloj.tsx:78`, `code-input.tsx:112`, `reservar/salon.tsx:124`, `coach-avatar.tsx`, `app/alumna/(app)/cuenta/page.tsx:45`, `marca.tsx:9`, `horario/day-strip.tsx:200` (el número del día), `side-menu.tsx`, `avisos/campana.tsx` (el panel de computadora), `espera/mis-clases.tsx:197` y `horario/precios.tsx:79` (computadora), `app/alumna/textos/textos-cuerpo.tsx:159` (22, no es papel de la tabla), y la 404 compartida `src/components/pagina-no-existe.tsx` (ver «Choques», 7).

- [ ] **Paso 4: las piezas que trajo la T10.** `grep -rnE "(^|[\"' \`])text-(\[(17px|20px|24px|27px|30px)\]|xl|2xl)" src/components/alumna src/app/alumna` con `git -C <W> diff --stat <commit de la T10>~1 <commit de la T10>`: lo que llegó de `reservas-acceso` (`campo-contrasena.tsx`, `hoja-contrasena.tsx`, los pasos de entrar) se pasa a su papel con la misma regla. La tercera prueba del paso 1 atrapa los 17, 27 y 30 que falten.

- [ ] **Paso 5: las pruebas.** `P test tests/alumna-letra-celular.test.ts` en verde; `P exec tsc --noEmit -p .` y `P lint` en verde. Las pruebas de navegador del proyecto `alumna-telefono` corren a 390: los títulos que median 33 de alto (30 × 1.1) ahora miden 29.7. Se corren las de las pantallas del grupo 4 y las que miden altos de texto: `$env:E2E_PORT='3172'; P test:e2e tests/e2e/horario.alumna.ts tests/e2e/mis-clases.alumna.ts tests/e2e/paquetes.alumna.ts tests/e2e/armazon.alumna.ts tests/e2e/congelar.alumna.ts --project alumna-telefono`. Lo que falle por la letra se ajusta al valor nuevo de la tabla (con el ancho dicho en el mensaje); lo que falle por otra cosa es falla. La 404 (`armazon.alumna.ts`, «la 404 con las medidas de su dibujo») no cambia. Lo demás del navegador corre en la CI de la T24.

- [ ] **Paso 6: comprobación visual.** `tests/e2e/zz-fotos-critica-t2.alumna.ts`: con `ALUMNA` (Sofía, 7 de 8), saca `/` (Inicio), `/mis-clases` y `/paquetes` a 393 × 852, 360 × 740, 430 × 932, 390 × 844, 402 × 874, 412 × 915 y 768 × 1024, y en cada una anota el `font-size` calculado de: el título de la fecha del Inicio (`h1` o `h2` de «Del … al …»), el `h1` de Mis clases y de Paquetes, la hora de «Tu próxima clase», el texto de una tarjeta y el precio de la lista de Paquetes:

```ts
import { test } from '@playwright/test';
import { ALUMNA, visit } from './alumna-helpers';

test.use({ storageState: ALUMNA });

const ANCHOS = [[393, 852], [360, 740], [430, 932], [390, 844], [402, 874], [412, 915], [768, 1024]] as const;

test('zz T2: la letra del celular', async ({ page }) => {
  for (const [w, h] of ANCHOS) {
    await page.setViewportSize({ width: w, height: h });
    for (const [ruta, nombre] of [['/', 'hor'], ['/mis-clases', 'mis'], ['/paquetes', 'paq']] as const) {
      await visit(page, ruta);
      const tam = await page.evaluate(() =>
        [...document.querySelectorAll('h1, h2, b, p, span')]
          .filter((e) => e.checkVisibility() && e.childElementCount === 0 && e.textContent!.trim())
          .slice(0, 40)
          .map((e) => `${getComputedStyle(e).fontSize} ${e.textContent!.trim().slice(0, 24)}`),
      );
      console.log(`${nombre} a ${w}:\n${tam.join('\n')}`);
      await page.screenshot({ path: `test-results/zz-critica/t2/${w}-${nombre}.png`, fullPage: false });
    }
  }
});
```

`P fotos zz-fotos-critica-t2.alumna.ts --puerto 3172`. Se compara con `m-let-hoy-*` y `m-let-*` (393 y 360) y `m-let-hor-430`, y se mide: a 393 y 360, texto 16, título 27, fecha 24, subtítulo 22, tercero 18, hora 26, precio 22; a 402, 16.07 / 27.2 / 24.2; a 412, 16.4 / 28.2 / 25.2; a 430 y 768, como hoy (17, 30, 27, 24, 20, 30, 24); lo de 14 o menos igual en todos; los números grandes (el «7»), el logo y las iniciales igual que hoy. Ninguna palabra partida ni texto cortado a 360 (la escena del dibujo: «12 clases de Reformer» en un renglón).

- [ ] **Paso 7: commit.** Se borra el `zz`. `git -C <W> add` de `src/app/alumna/alumna.css`, los archivos de la tabla del paso 3, los del paso 4 y `tests/alumna-letra-celular.test.ts` (y las pruebas de navegador ajustadas en el paso 5); `git -C <W> commit -m "Crítica de la alumna, C7: en celulares de 360 a 400 la letra baja un paso y crece sin salto hasta 430"`.

---

## T3 · La semana sin los textos de abajo y «Abre…» en la columna del día (Opus, high · tanda m1)

**Archivos:** cambian `src/components/alumna/horario/week-grid.tsx`, `src/components/alumna/horario/semanas.ts`, `src/components/alumna/horario/horario-view.tsx` (solo el renglón 432), `src/lib/alumna/fechas.ts`, `src/lib/alumna/clase.ts` (renglón 311 y su import), `tests/alumna-semanas.test.ts`, `tests/e2e/horario.alumna.ts`, `tests/e2e/espera.alumna.ts`; nuevo `tests/alumna-abre-dia.test.ts`.

**Dibujo:** grupo 2 (`m-sem-hoy-390`, `m-sem-390`, `m-sem-360`, `m-sem-768`) y 2b (`m-dia-hoy-390`, `m-dia-390`, `m-dia-360`, `m-dia-hoy-1280`, `m-dia-1280`). CSS: `mas-3e-m.css` renglones 49 a 51 (`.gm-ab`); `mas-3e-m.js` renglones 15 a 21 (`DSIG`, `abreM`) y 107 a 125 (`semCelM`). **La celda queda como hoy** (`gmsem.cel = 'icono'`): los renglones 44 y 45 del CSS (`.gm-w`, la palabra) **no** se programan.

| Pieza | Valor |
|---|---|
| Abajo del cuadro | nada: fuera `notaNum`, `notaPc`, `ley` y la raya de abajo; ningún `<p>` dentro del cuadro, en celular ni en computadora |
| Celdas | como hoy (número, raya, ícono y punto, 44 de alto); su nombre para el lector se queda |
| «Abre…» | una sola pieza por columna de un día que todavía no abre, en el primer turno: del alto de la fila de la coach más sus horas, al centro (`align-self: center`), dos renglones: «Abre» y el día |
| Letra | 11 px, interlínea 1.15, `--a-txt2`, sin cortar (`nowrap`), 3 px entre renglones; el día en 500 y carbón. Computadora: 13 px |
| Qué dice | celular: «mañana» si la columna mide 42 o más; si no, el día («mié 16», «jue 17»); computadora: «mañana» o «el jue 17» |
| La tarde de esos días | vacía, como hoy |
| El día de arriba | apagado como hoy (`opacity-40`) y su nombre para el lector («…, aún sin clases abiertas») igual |
| Ancho de la columna | a 390, 43; a 360, 38 (con 6 columnas): «Abre mañana» a 390, «Abre mié 16» a 360, como el dibujo |

- [ ] **Paso 1: la prueba que falla.** Crear `tests/alumna-abre-dia.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { abreDiaTexto, abreElDia } from '@/lib/alumna/fechas';

describe('«Abre…» de un día que todavía no abre (crítica 1, 2b)', () => {
  // Como el dibujo: hoy es martes 15 de diciembre y los días se abren 7 antes.
  const HOY = '2026-12-15';
  it('la fecha es la de la clase menos abreDias, la misma cuenta de `abreEl`', () => {
    expect(abreElDia('2026-12-23', 7)).toBe('2026-12-16');
    expect(abreElDia('2027-01-03', 7)).toBe('2026-12-27');
  });
  it('mañana, o el día corto; en computadora con «el»', () => {
    expect(abreDiaTexto('2026-12-23', 7, HOY)).toEqual({ manana: true, dia: 'mié 16', diaPc: 'el mié 16' });
    expect(abreDiaTexto('2026-12-24', 7, HOY)).toEqual({ manana: false, dia: 'jue 17', diaPc: 'el jue 17' });
    expect(abreDiaTexto('2026-12-26', 7, HOY)).toMatchObject({ manana: false, dia: 'sáb 19' });
    expect(abreDiaTexto('2026-12-28', 7, HOY)).toMatchObject({ dia: 'lun 21' });
  });
  it('cruzando el año y con abreDias de 1', () => {
    expect(abreDiaTexto('2027-01-07', 7, '2026-12-30')).toEqual({ manana: true, dia: 'jue 31', diaPc: 'el jue 31' });
    expect(abreDiaTexto('2026-12-17', 1, HOY)).toEqual({ manana: true, dia: 'mié 16', diaPc: 'el mié 16' });
  });
});
```

`P test tests/alumna-abre-dia.test.ts` → falla.

- [ ] **Paso 2: la cuenta, una sola vez.** En `src/lib/alumna/fechas.ts`, el renglón 1 pasa a `import { MONTHS, addDays, weekdayOf } from '@/lib/booking/time';` y al final:

```ts
/** El día en que se abre una clase para reservar: su fecha menos `abreDias` (lectura 1). Lo usan Elige tu lugar (`abreEl`) y la semana («Abre…»). */
export const abreElDia = (date: string, abreDias: number): string => addDays(date, -abreDias);

/**
 * «Abre…» de un día que todavía no abre (crítica 1, 2b): `manana` si se abre mañana; `dia`, «jue 17» (celular); `diaPc`,
 * «el jue 17» (computadora). Si cabe «mañana» lo decide la pantalla (la columna de 42 o más).
 */
export function abreDiaTexto(date: string, abreDias: number, today: string): { manana: boolean; dia: string; diaPc: string } {
  const abre = abreElDia(date, abreDias);
  const dia = `${DIAS[weekdayOf(abre)].slice(0, 3)} ${Number(abre.slice(8))}`;
  return { manana: abre === addDays(today, 1), dia, diaPc: `el ${dia}` };
}
```

En `src/lib/alumna/clase.ts`, renglón 311: `abreEl: razon === 'abre' ? abreElDia(cls.localDate, rules.abreDias) : null,` y el renglón 15 pasa a `import { abreElDia, laOLas } from './fechas';` (`addDays` sigue en el import: lo usa el renglón 196). `P test tests/alumna-abre-dia.test.ts tests/alumna-clase.test.ts` → en verde.

- [ ] **Paso 3: fuera `falta`.** En `src/components/alumna/horario/semanas.ts`: renglón 6, `Semana` queda `{ nombre: string; eyebrow: string; titulo: string; rango: string; cols: SemanaCol[] }`; renglón 35, sin `, falta: cols.some((c) => c.fuera)`. En `tests/alumna-semanas.test.ts`, cada `x.falta` (renglones 10, 51 y 79) pasa a `x.cols.some((c) => c.fuera)` (los valores esperados no cambian); el renglón 37 queda `expect(s[0]).toMatchObject({ titulo: 'Del 2 al 8' });` seguido de `expect(s[0].cols.some((c) => c.fuera)).toBe(false);`, y el 40, `expect(s[1].cols.some((c) => c.fuera)).toBe(true);`. El comentario del 38 dice «del 10 en adelante, apagados y con «Abre…» en su columna».

- [ ] **Paso 4: la semana.** En `src/components/alumna/horario/week-grid.tsx`:
  - `import` (renglón 9): `import { DIAS, abreDiaTexto } from '@/lib/alumna/fechas';`.
  - `Props` (renglón 318): después de `abreDias: number;`, `/** Hoy en Cancún: para decir «Abre mañana». */ today: string;`.
  - Antes de `type Props` (renglón 310), la pieza nueva:

```tsx
/**
 * «Abre…» en la columna de un día que todavía no abre (crítica 1, 2b; `.gm-ab` de mas-3e-m.css): una sola vez, del alto del
 * primer turno (la fila de la coach y sus horas), al centro y en dos renglones; la tarde queda vacía. 11 px en celular y 13
 * en computadora, el día en carbón y 500. «mañana» solo si la columna mide 42 o más (a 360 mide 38 y «mañana», 41): si no,
 * el día. Tiene su lugar fijo en la rejilla: las celdas de los demás días se acomodan solas alrededor.
 */
function AbreCelda({ col, columna, filas, abreDias, today }: { col: SemanaCol; columna: number; filas: number; abreDias: number; today: string }) {
  const t = abreDiaTexto(col.date, abreDias, today);
  const DIA = 'font-medium text-ink';
  return (
    <span
      className="@container flex min-w-0 flex-col items-center justify-center gap-[3px] self-center text-[11px] leading-[1.15] whitespace-nowrap text-(--a-txt2) lg:text-[13px]"
      style={{ gridColumn: columna, gridRow: `1 / span ${filas}` }}
    >
      <span>Abre</span>
      {t.manana ? (
        <>
          <b className={cn(DIA, '@max-[42px]:hidden')}>mañana</b>
          <b className={cn(DIA, 'hidden @max-[42px]:inline')}>{t.dia}</b>
        </>
      ) : (
        <b className={DIA}>
          <span className="lg:hidden">{t.dia}</span>
          <span className="hidden lg:inline">{t.diaPc}</span>
        </b>
      )}
    </span>
  );
}
```

  - `WeekGrid` (renglones 324 a 409) queda así (el encabezado de días, renglones 356 a 368, no cambia):

```tsx
export function WeekGrid({ semana, coaches, coach, href, selectedId, verbo = 'Reservar', abreDias, today, lista }: Props) {
  const { cols } = semana;
  const cuadro = useRef<HTMLElement>(null);
  useIconosQueCaben(cuadro);
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const style = { '--n': cols.length } as CSSProperties;
  const todas = cols.flatMap((c) => c.dia?.classes ?? []);
  const turnos = (['manana', 'tarde'] as const)
    .map((t) => ({ t, horas: [...new Set(todas.filter((c) => c.turno === t).map((c) => c.time))].sort() }))
    .filter((x) => x.horas.length > 0);
  // C4 (crítica 1): sin textos abajo; cada celda se entiende sola y su nombre lo oye el lector. 2b: cuándo abre cada día va
  // en su columna, en el primer turno; ahí sus celdas no se pintan.
  const abre = (ti: number, d: SemanaCol) => ti === 0 && d.fuera;
  return (
    // D-31: el cuadro es el contenedor `sem` y lleva su número de días: con eso globals.css decide si van números o palabras.
    <section
      ref={cuadro}
      aria-label="Las clases de la semana"
      data-dias={cols.length}
      className="@container/sem flex flex-col gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-3 shadow-(--a-card-shadow) lg:gap-3 lg:px-4 lg:py-5"
    >
      {/* …el encabezado de días, sin cambios… */}
      {turnos.map(({ t, horas }, ti) => (
        <Fragment key={t}>
          {ti > 0 ? <div aria-hidden className="h-px bg-(--a-hair)" /> : null}
          <div className={COLS} style={style}>
            <span />
            {cols.map((d, i) => (abre(ti, d) ? <AbreCelda key={`abre-${d.date}`} col={d} columna={i + 2} filas={horas.length + 1} abreDias={abreDias} today={today} /> : null))}
            {cols.map((d) => {
              if (abre(ti, d)) return null;
              const ids = [...new Set((d.dia?.classes ?? []).filter((c) => c.turno === t).map((c) => c.coachId))];
              const quienes = ids.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
              return <CoachCelda key={d.date} coaches={quienes} dimmed={coach !== null && !ids.includes(coach)} />;
            })}
            {horas.map((time) => (
              <Fragment key={time}>
                <HoraCelda time={time} />
                {cols.map((d) => {
                  if (abre(ti, d)) return null;
                  const c = d.dia?.classes.find((x) => x.time === time);
                  return <Celda key={d.date} col={d} c={c} quien={c ? byId.get(c.coachId) : undefined} coach={coach} href={href} selected={!!c && c.id === selectedId} verbo={verbo} lista={lista} />;
                })}
              </Fragment>
            ))}
          </div>
        </Fragment>
      ))}
    </section>
  );
}
```

  Se borran las constantes que ya no se usan (`gris`, `falta`, `suya`, `ley`, `notaListaCel`, `notaListaPc`, `notaNum`, `notaPc`). `Ticket` y `Users` siguen en el import (los usan las celdas).
  - En `src/components/alumna/horario/horario-view.tsx`, renglón 432: `<WeekGrid … abreDias={horario.abreDias} today={horario.today} lista={conLista} />`.

- [ ] **Paso 5: las pruebas que dependían de los textos.**
  - `tests/e2e/horario.alumna.ts`, renglones 487 a 489, quedan:

```ts
    // 2b (crítica 1): cada día que todavía no abre dice «Abre…» una sola vez en su columna; abajo ya no hay nota (C4).
    const region = page.getByRole('region', { name: 'Las clases de la semana' });
    const sinAbrir = await region.locator('.opacity-40').count();
    await expect(region.getByText('Abre', { exact: true }).filter({ visible: true })).toHaveCount(sinAbrir);
    await expect(region.locator('p')).toHaveCount(0);
```

  - `tests/e2e/espera.alumna.ts`: el renglón 196 (`semana.getByText('Estás en la lista de espera')…`) pasa a `await expect(semana.locator('p'), 'C4: sin leyenda abajo').toHaveCount(0);`; los renglones 1039 a 1041 (leyenda, `El número dice…`, `Toca una clase`) pasan a ese mismo renglón; los 1048 y 1049 (leyenda y nota por ancho) se borran y en su lugar va `await expect(semana.locator('p')).toHaveCount(0);`; el 1057 (la leyenda en el bucle de los umbrales) se borra y queda solo el de la celda (1058). Los comentarios de los renglones 192 y 1013 a 1015 dejan de hablar de «la leyenda»; el nombre del test de 1016 queda `'la semana a 1024 y 1200: con celdas angostas, la forma del celular; cambia con el ancho de la celda'`.
  - `P test tests/alumna-semanas.test.ts tests/alumna-abre-dia.test.ts`, `P exec tsc --noEmit -p .` y `P lint` en verde; luego `$env:E2E_PORT='3172'; P test:e2e tests/e2e/horario.alumna.ts tests/e2e/espera.alumna.ts`.

- [ ] **Paso 6: comprobación visual.** `tests/e2e/zz-fotos-critica-t3.alumna.ts` (con `ALUMNA` para la semana de Sofía con su lista de espera, y `ESPERA_CEL` si la de Sofía no trae una clase en lista; la escena del dibujo: una tuya, una llena, una en lista, un último lugar y una que ya pasó):

```ts
import { test } from '@playwright/test';
import { ALUMNA, visit } from './alumna-helpers';

test.use({ storageState: ALUMNA });

test('zz T3: la semana y los días que no abren', async ({ page }) => {
  const anchos = [[390, 844], [360, 740], [768, 1024], [1280, 800]] as const;
  for (const [w, h] of anchos) {
    await page.setViewportSize({ width: w, height: h });
    for (const [q, nombre] of [['?vista=semana', 'sem'], ['?vista=semana&semana=1', 'dia']] as const) {
      await visit(page, `/${q}`);
      const region = page.getByRole('region', { name: 'Las clases de la semana' });
      const medidas = await region.evaluate((s) => ({
        p: s.querySelectorAll('p').length,
        abre: [...s.querySelectorAll('span')].filter((e) => e.firstElementChild?.textContent === 'Abre').map((e) => {
          const r = e.getBoundingClientRect();
          const dia = [...e.querySelectorAll('b')].find((b) => b.checkVisibility())!;
          return { ancho: Math.round(r.width * 10) / 10, alto: Math.round(r.height), texto: dia.textContent, letra: getComputedStyle(e).fontSize };
        }),
      }));
      console.log(`${nombre} a ${w}:`, JSON.stringify(medidas));
      await region.screenshot({ path: `test-results/zz-critica/t3/${w}-${nombre}.png` });
    }
  }
});
```

`P fotos zz-fotos-critica-t3.alumna.ts --puerto 3172` (tanda m1). Se compara con `m-sem-*` (sin la palabra: la celda va como `m-sem-hoy-390`) y `m-dia-*`, y se mide: `p` = 0 en todos; a 390 la columna mide 42 o más y dice «mañana»; a 360, 38 y «mié 16»; a 1280, «mañana» o «el jue 17» a 13 px; a 390 y 360, 11 px; «Abre» centrado en el alto del turno de la mañana (su centro a ±1 del centro del bloque de coach más horas); la tarde de esos días vacía; las celdas siguen de 44; el día de arriba apagado igual que hoy.

- [ ] **Paso 7: commit.** Se borra el `zz`. `git -C <W> add src/components/alumna/horario/week-grid.tsx src/components/alumna/horario/semanas.ts src/components/alumna/horario/horario-view.tsx src/lib/alumna/fechas.ts src/lib/alumna/clase.ts tests/alumna-semanas.test.ts tests/alumna-abre-dia.test.ts tests/e2e/horario.alumna.ts tests/e2e/espera.alumna.ts`; `git -C <W> commit -m "Crítica de la alumna, C4 y 2b: la semana sin los textos de abajo y «Abre…» en la columna del día que todavía no abre"`.

---

## T4 · Paquetes al centro (Opus, high · tanda m1)

**Archivos:** cambian `src/components/alumna/horario/precios.tsx`, `src/components/alumna/horario/carrusel.tsx`, `src/app/alumna/alumna.css`; nuevo `tests/alumna-carrusel-paquetes.test.tsx`.

**Dibujo:** grupo 3 (`m-car-hoy-390`, `m-car-390`, `m-car-360`, `m-car-430`), en el horario sin cuenta. CSS: `mas-3e-m.css` renglones 56 a 65 (`gm-ca-parte`, aprobada la tarjeta de 210: «una parte»).

| Pieza | Valor |
|---|---|
| Tarjeta | `54cqw` del ancho de la página: 194.4 a 360, 210.6 a 390, 232.2 a 430 |
| Entre tarjetas | 12 (como hoy) |
| Relleno a los lados del carrusel | `(100cqw − 54cqw) / 2` = `23cqw`: la primera y la última también quedan al centro |
| Se detiene | al centro (`scroll-snap-align: center`, `snap-mandatory`) |
| Al abrir | con el recomendado al centro (±1 px) |
| Vecinas | de cada una se ve 37 % (77.7 de 210.6 a 390); van más chicas y más claras según su lugar (`view(inline)`): fotograma 0 % y 100 % a `scale .94; opacity .7`, 50 % a 1. Quietas, la vecina queda en ≈ .955 y ≈ .78 (está a 37 % del recorrido) |
| Sin `animation-timeline` o con «reducir movimiento» | todas a 1 y 1 |
| Computadora | sin cambio (la tira de seis) |

- [ ] **Paso 1: la prueba que falla.** Crear `tests/alumna-carrusel-paquetes.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlanCards } from '@/components/alumna/horario/precios';
import type { Plan } from '@/lib/alumna/precios';

const plan = (id: string, recommended = false) => ({ id, key: id, name: `Paquete ${id}`, price: '$1,450', mi: '$181 por clase', lines: [], recommended }) as unknown as Plan;

describe('los paquetes al centro (crítica 1, C6)', () => {
  it('cada tarjeta de 54cqw y se detiene al centro; el recomendado lleva su marca para abrir ahí', () => {
    const h = renderToStaticMarkup(<PlanCards plans={[plan('1'), plan('8', true), plan('12')]} />);
    expect(h.match(/data-recomendado=""/g)).toHaveLength(1);
    expect(h).toMatch(/<li[^>]*data-recomendado=""[^>]*>[\s\S]*Paquete 8/);
    expect(h.match(/w-\[54cqw\]/g)).toHaveLength(3);
    expect(h.match(/snap-center/g)).toHaveLength(3);
    expect(h).not.toContain('snap-start');
    expect(h).toContain('px-[23cqw]');
  });
});
```

(Si `Plan` trae otros campos obligatorios, se agregan al objeto con valores de ejemplo; el `as unknown as Plan` es solo para la prueba.) `P test tests/alumna-carrusel-paquetes.test.tsx` → falla.

- [ ] **Paso 2: el carrusel abre en el recomendado.** `src/components/alumna/horario/carrusel.tsx` completo:

```tsx
'use client';

import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { useDesktop } from '@/lib/use-desktop';

/**
 * La lista de tarjetas: en celular se desplaza y por eso se enfoca con el tabulador; en computadora no. `data-desliza`:
 * recorrerla no regresa de pantalla (`useRegresarDeslizando`). `alCentro` (crítica 1, C6): en celular abre con la tarjeta
 * `data-recomendado` al centro; cada tarjeta se detiene al centro con su `snap-center`.
 */
export function Carrusel({ alCentro = false, ...props }: ComponentProps<'ul'> & { alCentro?: boolean }) {
  const desktop = useDesktop();
  const lista = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const ul = lista.current;
    const li = ul?.querySelector<HTMLElement>(':scope > [data-recomendado]');
    // `null` antes de hidratar: se espera a saber el ancho.
    if (!alCentro || desktop !== false || !ul || !li) return;
    const [u, l] = [ul.getBoundingClientRect(), li.getBoundingClientRect()];
    ul.scrollLeft += l.left + l.width / 2 - (u.left + u.width / 2);
  }, [alCentro, desktop]);
  return <ul data-desliza="" {...props} ref={lista} tabIndex={desktop ? undefined : 0} />;
}
```

(El centro de la caja no cambia con el `scale` de las vecinas: crece y se encoge desde su centro.)

- [ ] **Paso 3: las tarjetas.** En `src/components/alumna/horario/precios.tsx`:
  - Renglón 21: `<Carrusel alCentro aria-label="Los paquetes" className={cn('a-crece flex rounded-[24px] outline-none focus-visible:ring-2 focus-visible:ring-ink snap-x snap-mandatory gap-3 overflow-x-auto px-[23cqw] pt-4 pb-2 [scrollbar-width:none]', className)}>` (fuera `scroll-px-6`; `px-6` pasa a `px-[23cqw]`; en computadora manda el `lg:px-0` que llega en `className`).
  - Renglones 23 a 26: el `<li>` lleva `data-recomendado={p.recommended || undefined}` y su clase queda `"a-plan relative flex w-[54cqw] shrink-0 snap-center flex-col rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:w-auto lg:rounded-[20px] lg:px-4 lg:pt-[22px] lg:pb-[18px]"`.
  - Renglón 75: la `<section>` empieza con `@container ` (`className="@container flex flex-col gap-4 pb-10 …"`): de ella miden `54cqw` y `23cqw` (en celular, el ancho de la página).
  - El comentario de `PlanCards` (renglones 14 a 18) suma: «En celular, la tarjeta mide 54 % de la página, se detiene al centro y abre con el recomendado al centro; las de los lados, más chicas y claras (crítica 1, C6).»

- [ ] **Paso 4: las vecinas.** En `src/app/alumna/alumna.css`, al final:

```css
/*
 * Los paquetes del horario sin cuenta (crítica 1, C6; `gm-ca-parte` y `gm-cen` de mas-3e-m.css): en celular la tarjeta del
 * centro a su tamaño y las de los lados al 94 % y más claras, según dónde van al deslizar (`view(inline)`). Sin
 * `animation-timeline` o con «reducir movimiento», todas iguales: el `@supports` hace falta porque, sin línea de tiempo, la
 * animación de 0 s se quedaría en su último fotograma (94 %).
 */
@keyframes a-plan-centro {
  0%,
  100% {
    scale: 0.94;
    opacity: 0.7;
  }
  50% {
    scale: 1;
    opacity: 1;
  }
}
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) and (width < 64rem) {
    .a-plan {
      animation: a-plan-centro linear both;
      animation-timeline: view(inline);
    }
  }
}
```

- [ ] **Paso 5: las pruebas.** `P test tests/alumna-carrusel-paquetes.test.tsx`, `P exec tsc --noEmit -p .` y `P lint` en verde. Ninguna prueba de navegador mide hoy el carrusel (se buscó `Los paquetes`, `232` y `snap`); `tests/e2e/horario.alumna.ts`, «el horario, los precios y Entrar», se corre con `$env:E2E_PORT='3172'; P test:e2e tests/e2e/horario.alumna.ts --grep "precios"`.

- [ ] **Paso 6: comprobación visual.** `tests/e2e/zz-fotos-critica-t4.alumna.ts` (sin cuenta):

```ts
import { test } from '@playwright/test';
import { visit } from './alumna-helpers';

test('zz T4: los paquetes al centro', async ({ page }) => {
  for (const [w, h] of [[390, 844], [360, 740], [430, 932]] as const) {
    for (const reducido of [false, true]) {
      await page.emulateMedia({ reducedMotion: reducido ? 'reduce' : 'no-preference' });
      await page.setViewportSize({ width: w, height: h });
      await visit(page, '/');
      const lista = page.getByRole('list', { name: 'Los paquetes' });
      await lista.scrollIntoViewIfNeeded();
      const m = await lista.evaluate((ul) => {
        const u = ul.getBoundingClientRect();
        return [...ul.children].map((li) => {
          const r = li.getBoundingClientRect();
          const cs = getComputedStyle(li);
          return { rec: li.hasAttribute('data-recomendado'), ancho: Math.round((li as HTMLElement).offsetWidth * 10) / 10, centro: Math.round(r.left + r.width / 2 - (u.left + u.width / 2)), scale: cs.scale, opacity: cs.opacity };
        });
      });
      console.log(`a ${w}${reducido ? ' (reducido)' : ''}:`, JSON.stringify(m));
      await page.screenshot({ path: `test-results/zz-critica/t4/${w}${reducido ? '-reducido' : ''}.png` });
    }
  }
});
```

`P fotos zz-fotos-critica-t4.alumna.ts --puerto 3172` (tanda m1). Se compara con `m-car-390`, `m-car-360` y `m-car-430` y se mide: ancho 194.4 / 210.6 / 232.2; el recomendado con `centro` 0 (±1); hueco 12; de cada vecina se ven 37 % a 390 (77.7 px); la del centro a `scale 1` y `opacity 1`, las vecinas ≈ .955 y ≈ .78; con «reducir movimiento», todas a 1; «12 clases de Reformer» en un renglón a 360; la tira de computadora (1280) sin cambio. Al deslizar a mano (en la foto no se ve): cada tarjeta se detiene al centro.

- [ ] **Paso 7: commit.** Se borra el `zz`. `git -C <W> add src/components/alumna/horario/precios.tsx src/components/alumna/horario/carrusel.tsx src/app/alumna/alumna.css tests/alumna-carrusel-paquetes.test.tsx`; `git -C <W> commit -m "Crítica de la alumna, C6: los paquetes se detienen al centro y abren con el recomendado al centro"`.

---

## T5 · La pausa aceptada en un renglón y «¿Quitamos la pausa?» antes de que empiece (Opus, high · tanda m2)

**Archivos:** cambian `src/lib/alumna/mis-clases-textos.ts`, `src/lib/alumna/mis-clases-vista.ts`, `src/components/alumna/mis-clases/paquete.tsx`, `src/components/alumna/mis-clases/quitar-pausa.tsx`, `src/components/alumna/mis-clases/mis-clases-vista.tsx`, `src/app/alumna/(app)/mis-clases/page.tsx`, `tests/alumna-mis-clases-textos.test.ts`, `tests/alumna-mis-clases-vista.test.ts`, `tests/e2e/congelar.alumna.ts`.

**Antes de empezar, se pregunta al usuario** los choques 1 a 4 (la tarjeta de la hoja, el aviso de «ya no podrás congelarlo», la cabeza «En pausa» y el «No, dejarla» de la que ya corre). Los pasos de abajo programan **lo que dibuja la versión aprobada**; si el usuario contesta otra cosa, cambia solo esa pieza.

**Dibujo:** grupo 5 (`m-pau-hoy-390`, `m-pau-390`, `m-pau-360`, `m-pau-q-390`, `m-pau-q-360`). CSS: `mas-3e-m.css` renglón 72 (`.gm-pz`); la tarjeta de la hoja, `.tj.d2-qpb` (`alumna-4c-2026-12-11\fuente`: `gap:12px; padding:16px 18px; text-align:center; box-shadow: var(--l-sombra)`, el texto con `.p`, la fecha con `.fu`). Textos: `DIBUJO-m` §4 y `mas-3e-m.js` renglones 155 a 172.

| Pieza | Valor |
|---|---|
| Renglón (celular y tableta) | 51 de alto: línea fina arriba (1, `--a-hair`), 6 de aire, «Quitar» de 44; 8 entre piezas; 8 menos abajo (`margin-bottom: -8px`) |
| Copo | 18, trazo 1.5, `--a-copo` |
| Texto | 15 px; las fechas en 500 |
| «Quitar» | 44 × 44 mínimo, 500, carbón, sin raya; el lector oye «Quitar la pausa» |
| Textos | todavía no empieza: «Pausa **del 21 al 25 dic**»; ya corre: «En pausa. **Sigue el 19 dic**» |
| Computadora | sin cambio (el pie de botones y `PausaTexto`) |
| Hoja «¿Quitamos la pausa?», pausa que no ha empezado | etiqueta «Se pausa el 21 dic»; título en dos renglones; sin renglón de apoyo; la tarjeta blanca (radio 24, 16 y 18 de relleno, al centro, sombra de tarjeta): «Tu paquete sigue como está y vence el **15 de enero**.»; «Quitar la pausa»; «No, dejarla»; sin ✕ |
| Alto de esa hoja | 362 a 390 × 844 (43 %) y 362 a 360 × 740 (49 %) |
| Hoja de una pausa que ya corre | como hoy |

- [ ] **Paso 1: las pruebas que fallan.** En `tests/alumna-mis-clases-textos.test.ts`, agregar `pausaRenglon` al `import` y, al final del `describe('los estados de la pausa en Mis clases (H5) y quitarla (H6)', …)`:

```ts
  it('C9 (crítica 1): la pausa aceptada en un renglón de celular, con fechas cortas', () => {
    const p = { from: '2026-12-21', to: '2026-12-25', sigue: '2026-12-26' };
    expect(pausaRenglon(p, '2026-12-15')).toEqual({ antes: 'Pausa ', fechas: 'del 21 al 25 dic' });
    expect(pausaRenglon({ ...p, from: '2026-12-15', to: '2026-12-18', sigue: '2026-12-19' }, '2026-12-15')).toEqual({ antes: 'En pausa. ', fechas: 'Sigue el 19 dic' });
    expect(pausaRenglon({ from: '2026-12-21', to: '2026-12-21', sigue: '2026-12-22' }, '2026-12-15')).toEqual({ antes: 'Pausa ', fechas: 'el 21 dic' });
    expect(pausaRenglon({ from: '2026-12-30', to: '2027-01-03', sigue: '2027-01-04' }, '2026-12-15')).toEqual({ antes: 'Pausa ', fechas: 'del 30 dic al 3 ene' });
  });

  it('quitar una pausa que todavía no empieza: «Se pausa el…», su tarjeta y «No, dejarla» (crítica 1)', () => {
    expect(quitarTextos('2027-01-15', '2026-12-21')).toEqual({
      eyebrow: 'Se pausa el 21 dic',
      title: '¿Quitamos la pausa?',
      nota: null,
      tarjeta: { antes: 'Tu paquete sigue como está y vence el ', fecha: '15 de enero' },
      confirm: 'Quitar la pausa',
      ocupado: 'Quitando la pausa…',
      keep: 'No, dejarla',
      error: 'No pudimos quitar la pausa. Inténtalo de nuevo.',
    });
  });
```

y en el `toEqual` de `quitarTextos('2027-01-03')` (renglón 246), agregar `tarjeta: null,` después de `nota`. En `tests/alumna-mis-clases-vista.test.ts`: en «en pausa: …» (renglón 170), `expect(v.renglon).toEqual({ antes: 'En pausa. ', fechas: 'Sigue el 6 dic' });`; en «aceptada y todavía sin empezar…» (renglón 190), `expect(v.renglon).toEqual({ antes: 'Pausa ', fechas: 'del 8 al 12 dic' });`; en «en revisión…» (renglón 160) y «no se pudo…», `expect(v.renglon).toBeNull();`. `P test tests/alumna-mis-clases-textos.test.ts tests/alumna-mis-clases-vista.test.ts` → fallan.

- [ ] **Paso 2: los textos.** En `src/lib/alumna/mis-clases-textos.ts` (ya importa `dayMonth` y `diaMesLargo` está en el renglón 142), después de `pausaFechas` (renglón 195):

```ts
/** Del 21 al 25 dic, el 21 dic, o del 30 dic al 3 ene: las fechas cortas del renglón de la pausa (crítica 1, C9). */
function rangoDiaMes(from: string, to: string): string {
  if (from === to) return `el ${dayMonth(from)}`;
  return from.slice(0, 7) === to.slice(0, 7) ? `del ${Number(from.slice(8))} al ${dayMonth(to)}` : `del ${dayMonth(from)} al ${dayMonth(to)}`;
}

/**
 * La pausa aceptada en un solo renglón de celular (crítica 1, C9; `.gm-pz` de mas-3e-m.css). `fechas` va en negritas.
 * Todavía no empieza: «Pausa del 21 al 25 dic»; ya corre: «En pausa. Sigue el 19 dic».
 */
export function pausaRenglon(p: { from: string; to: string; sigue: string }, today: string): { antes: string; fechas: string } {
  if (p.from > today) return { antes: 'Pausa ', fechas: rangoDiaMes(p.from, p.to) };
  return { antes: 'En pausa. ', fechas: `Sigue el ${dayMonth(p.sigue)}` };
}
```

y `quitarTextos` (renglones 243 a 253) queda:

```ts
export function quitarTextos(venceSiQuita: string, empieza: string | null = null) {
  const comun = { title: '¿Quitamos la pausa?', confirm: 'Quitar la pausa', ocupado: 'Quitando la pausa…', error: 'No pudimos quitar la pausa. Inténtalo de nuevo.' };
  // Crítica 1 (m-pau-q): la pausa todavía no empieza. Sin renglón de apoyo; lo que pasa va en su tarjeta.
  if (empieza) {
    return {
      eyebrow: `Se pausa el ${dayMonth(empieza)}`,
      ...comun,
      nota: null,
      tarjeta: { antes: 'Tu paquete sigue como está y vence el ', fecha: diaMesLargo(venceSiQuita) },
      keep: 'No, dejarla',
    };
  }
  return { eyebrow: `Vencerá el ${diaMesLargo(venceSiQuita)}`, ...comun, nota: 'Ya no podrás congelarlo otra vez.', tarjeta: null, keep: 'Dejarla como está' };
}
```

(El orden de las llaves no importa a `toEqual`.) El comentario de arriba (renglones 238 a 242) suma: «Si todavía no empieza (crítica 1, aprobado el 2026-12-15), la etiqueta dice cuándo se pausa y una tarjeta dice que el paquete sigue como está.»

- [ ] **Paso 3: la vista.** En `src/lib/alumna/mis-clases-vista.ts`: en `PaqueteVista`, después de `pausa` (renglón 137):

```ts
  /** C9 (crítica 1): la pausa aceptada, empiece o no, en un renglón de celular. null sin pausa aceptada. */
  renglon: { antes: string; fechas: string } | null;
```

en `paqueteVista` (renglón 232, después de `pausa: …`): `renglon: pz?.estado === 'pausa' ? pausaRenglon(pz, today) : null,` y `pausaRenglon` al `import` de `./mis-clases-textos`. `P test tests/alumna-mis-clases-textos.test.ts tests/alumna-mis-clases-vista.test.ts tests/casos-fable-2d-pantallas.test.ts` → en verde (si alguna prueba compara la vista entera con `toEqual`, se le agrega `renglon`).

- [ ] **Paso 4: el renglón.** En `src/components/alumna/mis-clases/paquete.tsx`, en `PausaCelular`, antes de `if (v.pausa.icono === null) {` (renglón 242):

```tsx
  // C9 (crítica 1; `.gm-pz` de mas-3e-m.css): la pausa aceptada, empiece o no, en un renglón de 51 (la línea fina, 6 de
  // aire y «Quitar» de 44): el copo de 18, las fechas en 15 y «Quitar» a la derecha, sin raya. El lector oye «Quitar la pausa».
  if (v.renglon) {
    const quitar = v.acciones.find((a) => a.id === 'quitar');
    return (
      <div className="-mb-2 flex items-center gap-2 border-t border-(--a-hair) pt-1.5 text-[15px] leading-normal">
        <Copo aria-hidden className="size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
        <span className="min-w-0 flex-1">
          {v.renglon.antes}
          <b className="font-medium">{v.renglon.fechas}</b>
        </span>
        {quitar?.id === 'quitar' ? (
          <Link
            href={quitar.href}
            scroll={false}
            aria-label={quitar.label}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-sm text-[14px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            Quitar
          </Link>
        ) : null}
      </div>
    );
  }
```

El comentario de `PausaCelular` (renglones 225 a 229) cambia su primera frase a «La pausa aceptada (empiece o no), en un solo renglón con «Quitar» (crítica 1, C9).» La rama `icono === null` queda para lo que no es una pausa aceptada (hoy no llega ninguna; no se borra para no tocar computadora).

- [ ] **Paso 5: la hoja.** En `src/app/alumna/(app)/mis-clases/page.tsx`, renglón 40: `quitar={pausa ? { requestId: pausa.requestId, venceSiQuita: pausa.venceSiQuita, empieza: pausa.from > today ? pausa.from : null } : null}`. En `src/components/alumna/mis-clases/mis-clases-vista.tsx`, renglón 33: `quitar: { requestId: string; venceSiQuita: string; empieza: string | null } | null;` y renglón 185: `<QuitarPausa key={quitar.requestId} requestId={quitar.requestId} venceSiQuita={quitar.venceSiQuita} empieza={quitar.empieza} onHecho={(t) => avisar(t)} />`. En `src/components/alumna/mis-clases/quitar-pausa.tsx`:
  - Renglón 30: `export function QuitarPausa({ requestId, venceSiQuita, empieza, onHecho }: { requestId: string; venceSiQuita: string; /** El primer día de la pausa si todavía no empieza (crítica 1). */ empieza: string | null; onHecho: (texto: string) => void }) {`
  - Renglón 39: `const t = quitarTextos(vence, empieza);`
  - Renglones 77 a 83 quedan:

```tsx
      {/* Con un error, el error va solo. Pausa que todavía no empieza (crítica 1, `m-pau-q`): sin renglón de apoyo, lo que pasa
          va en su tarjeta (`.tj.d2-qpb`: 16 y 18 de relleno, al centro, la sombra de las tarjetas). Ya en pausa (`.ge-qp-a`
          de la 4c): el copo de 18 y el renglón, al centro. */}
      {falla ? null : t.tarjeta ? (
        <Dialog.Description className="rounded-[24px] bg-(--a-card) px-[18px] py-4 text-center text-[17px] leading-normal text-(--a-txt2) shadow-(--a-card-shadow)">
          {t.tarjeta.antes}
          <b className="font-medium text-ink">{t.tarjeta.fecha}</b>.
        </Dialog.Description>
      ) : (
        <Dialog.Description className="flex items-start justify-center gap-2 text-sm leading-[1.45] text-(--a-txt2)">
          <Copo aria-hidden className="mt-px size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
          <span className="text-left">{t.nota}</span>
        </Dialog.Description>
      )}
```

  - El comentario de los renglones 68 a 70 dice «Sin ✕: «Dejarla como está» o «No, dejarla» ya es la salida (D-67, D-69)». (La T2 cambia luego el `text-[17px]` de la tarjeta por `text-(length:--a-l-txt)`.)

- [ ] **Paso 6: las pruebas de navegador.** En `tests/e2e/congelar.alumna.ts`:
  - «en Mis clases y en el boleto de Paquetes…» (renglones 439 a 443): las dos primeras esperas quedan solo para computadora, y en celular:

```ts
    if (esComputadora(page)) {
      await expect(page.getByText('Pausa aceptada', { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(/^(Del .+ al|El) \d+ de [a-z]+\.$/).filter({ visible: true })).toHaveCount(1);
    } else {
      // C9 (crítica 1): en un renglón, «Pausa del 21 al 25 dic» y «Quitar».
      await expect(page.getByText(/^Pausa (del \d+( [a-z]{3})? al \d+ [a-z]{3}|el \d+ [a-z]{3})$/).filter({ visible: true })).toHaveCount(1);
      await expect(page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true })).toHaveText('Quitar');
    }
```

  - ««Quitar la pausa» de la segunda tarjeta…» (renglones 538 a 542, la de la primera tarjeta, que no ha empezado): `getByText(/^Vencerá el …/)` pasa a `page.getByRole('dialog').getByText(/^Se pausa el \d+ [a-z]{3}$/)`; se agrega `await expect(page.getByRole('dialog').getByText(/^Tu paquete sigue como está y vence el \d+ de [a-z]+\.$/)).toBeVisible();`, `await expect(page.getByRole('dialog').getByText('Ya no podrás congelarlo otra vez.')).toHaveCount(0);` y `await expect(page.getByRole('dialog').getByRole('button', { name: 'No, dejarla' })).toBeVisible();`.
  - «en pausa: «En pausa» en el lugar de «Vence el…»…» (renglones 546 a 562): `sigue` pasa a `page.getByText(/^En pausa\. Sigue el \d+ [a-z]{3}$/).filter({ visible: true })` en celular (en computadora se queda la de hoy); el botón, `page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true }).nth(1)`, a la derecha y centrado como hoy, con `b.height >= 44` y `b.width >= 44`; y el renglón (`sigue.locator('xpath=..')`) mide `toBeCloseTo(51, 0)` en vez de `< 80`. El nombre del test: `'en pausa: «En pausa» en el lugar de «Vence el…» y, en celular, «En pausa. Sigue el…» y «Quitar» en un renglón de 51'`.
  - `P exec tsc --noEmit -p .`, `P lint`; `$env:E2E_PORT='3172'; P test:e2e tests/e2e/congelar.alumna.ts tests/e2e/avisos-2d.alumna.ts`.

- [ ] **Paso 7: comprobación visual.** `tests/e2e/zz-fotos-critica-t5.alumna.ts` con `auth2d('congela-aceptada')` (la aceptada que no empieza, saldo con «Vence el…») y `auth2d('quita-dos')` (la que ya corre):

```ts
import { test } from '@playwright/test';
import { auth2d, visit } from './alumna-helpers';

for (const [sesion, caso] of [['congela-aceptada', 'acep'], ['quita-dos', 'dos']] as const) {
  test.describe(caso, () => {
    test.use({ storageState: auth2d(sesion) });
    test(`zz T5: la pausa (${caso})`, async ({ page }) => {
      for (const [w, h] of [[390, 844], [360, 740], [768, 1024]] as const) {
        await page.setViewportSize({ width: w, height: h });
        await visit(page, '/mis-clases');
        const quitar = page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true }).first();
        const renglon = quitar.locator('xpath=..');
        console.log(`${caso} a ${w}:`, JSON.stringify({ renglon: await renglon.boundingBox(), quitar: await quitar.boundingBox(), texto: await renglon.innerText() }));
        await page.screenshot({ path: `test-results/zz-critica/t5/${w}-${caso}.png` });
        await quitar.click();
        const hoja = page.getByRole('dialog');
        await hoja.getByRole('heading', { name: '¿Quitamos la pausa?' }).waitFor();
        await page.waitForTimeout(600);
        console.log(`${caso} hoja a ${w}:`, JSON.stringify(await hoja.boundingBox()));
        await page.screenshot({ path: `test-results/zz-critica/t5/${w}-${caso}-hoja.png` });
      }
    });
  });
}
```

`P fotos zz-fotos-critica-t5.alumna.ts --puerto 3172` (tanda m2). Se compara con `m-pau-390`, `m-pau-360`, `m-pau-q-390`, `m-pau-q-360` y `m-pau-hoy-390`, y se mide: renglón de 51; copo de 18; texto de 15 y fechas en 500; «Quitar» de 44 × 44 o más, sin raya, a la derecha y centrado en el renglón; la tarjeta del paquete 8 menos alta abajo que hoy; la hoja de la que no empieza mide 362 (±2) a 390 × 844 y a 360 × 740, sin ✕, con su tarjeta de 16/18 de relleno y radio 24; la de la que ya corre, igual que hoy; a 768 el mismo renglón (sin dibujo a ese ancho: se le enseña al usuario con la comparación).

- [ ] **Paso 8: commit.** Se borra el `zz`. `git -C <W> add src/lib/alumna/mis-clases-textos.ts src/lib/alumna/mis-clases-vista.ts src/components/alumna/mis-clases/paquete.tsx src/components/alumna/mis-clases/quitar-pausa.tsx src/components/alumna/mis-clases/mis-clases-vista.tsx "src/app/alumna/(app)/mis-clases/page.tsx" tests/alumna-mis-clases-textos.test.ts tests/alumna-mis-clases-vista.test.ts tests/e2e/congelar.alumna.ts`; `git -C <W> commit -m "Crítica de la alumna, C9: la pausa aceptada en un renglón con «Quitar», y la pregunta de una pausa que todavía no empieza"`.

---

## T6 · Monitor grande: crece el ancho y la letra ×1.15 (Opus, high · tanda m4)

**Va después de T2, T3 y T4** (mismos archivos) y de la T10 (`sheet.tsx`).

**Archivos:** cambian `src/app/alumna/alumna.css`, `src/components/alumna/marco.tsx`, `src/components/alumna/shell.tsx`, `src/components/alumna/side-menu.tsx`, `src/components/alumna/vitrina.tsx`, `src/components/alumna/horario/week-grid.tsx`, `src/components/alumna/horario/precios.tsx`, `src/components/alumna/horario/horario-view.tsx`, `src/components/alumna/horario/fecha-columna.tsx`, `src/components/alumna/correo-mandado.tsx`, `src/components/alumna/politicas/indice.tsx`, `src/components/alumna/sheet.tsx`, `src/components/alumna/modal.tsx`, `src/components/alumna/avisos/campana.tsx`, `src/app/alumna/textos/hojas-textos.tsx`, `src/app/alumna/textos/page.tsx`, `src/app/alumna/instalar/page.tsx`, `src/app/alumna/(app)/cuenta/politicas/page.tsx`; nuevos `src/lib/zoom.ts` y `tests/alumna-monitor.test.ts`.

**Dibujo:** grupos 1a a 1e (horario sin cuenta, horario con cuenta, Mis clases, Entrar, Elige tu lugar) a 2512 × 1328, 2240 × 1180, 1920 × 950, 1728 × 990 y, de 1a y 1d, 2512 × 950. CSS: `mas-3e-m.css` renglones 11 a 40; la cuenta, `creceM` de `mas-3e-m.js` (renglones 50 a 53). **Letra ×1.15 y ventana ×1.15 (APROBADO)**; las fotos de `D\shots\m\` salen con ×1.25: sirven para el acomodo, no para la letra.

**La cuenta** (`p` = (ancho − 1920) ÷ 592, entre 0 y 1; `tope` = alto ÷ 800, nunca menos de 1):
- ancho `A = 1 + 0.5 p`; letra `L = 1 + 0.15 p`; `--gz = min(L, tope)` (el `zoom` del marco); `--ge = A ÷ --gz` (lo que además se ensancha); `--gh = max(1, min(A, tope) ÷ --gz)` (lo que además se alarga); `--gv = --gz` (las ventanas, ×1.15 como la letra).
- Escalones (CSS no divide px entre px en todos los navegadores), en su orilla de abajo: ancho desde 2080, 2240, 2400 y 2512; alto, cada 40 px de 840 a 1200. De 2079 para abajo nada cambia.

| Marco | `--gz` | `--ge` | `--gh` | Contenido sin cuenta / con cuenta | Lectura / título (16 / 36) | Celda (44) | Foto (424) | Ventana (520) |
|---|---|---|---|---|---|---|---|---|
| 2512 × 1328 | 1.15 | 1.3043 | 1.3043 | 1680 / 1812 | 18.4 / 41.4 | 66 | 636 | 598 |
| 2240 × 1180 | 1.0811 | 1.175 | 1.175 | 1423 / 1534.5 | 17.3 / 38.9 | 55.9 | 538.6 | 562 |
| 1920 × 950 y 1728 × 990 | 1 | 1 | 1 | 1120 / 1208 | 16 / 36 | 44 | 424 | 520 |
| 2512 × 950 (ancho y bajo) | 1.15 | 1.3043 | 1 | 1680 / 1812 | 18.4 / 41.4 | 50.6 | 487.6 | 598 |

(Todo en px de pantalla. La letra que da `getComputedStyle` no cambia: se multiplica por `currentCSSZoom`. A 2512 × 950 el dibujo, con la cuenta exacta, da celda de 52 y foto de 504: ver «Choques», 8.)

Qué se ensancha con `--ge` y qué se alarga con `--gh` (de `mas-3e-m.css`): el tope del contenido (1120 sin cuenta, 1208 con cuenta), la columna del estudio (284) y su hueco (48), la columna derecha (372; 280 en Mis clases), el relleno a los lados (40 del centro, 32 de la derecha, 24 en Mis clases), las seis tarjetas de precio (hueco 12, relleno 16); el cuadro de la semana (relleno 16 a los lados y 20 arriba y abajo, 12 entre bloques), su primera columna (64), sus huecos (8 y 8), la celda (44), las caritas de la coach (30 × 40), la foto del estudio (424) y el hueco entre piezas del centro (24). El menú de la izquierda (232) solo crece con la letra.

- [ ] **Paso 1: la prueba que falla.** Crear `tests/alumna-monitor.test.ts`:

```ts
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/alumna/alumna.css', 'utf8');
const anchos = [...css.matchAll(/@media \(width >= (\d+)px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{\s*--g-ancho:\s*([\d.]+);\s*--g-letra:\s*([\d.]+);\s*\}\s*\}/g)].map((m) => ({ desde: +m[1], ancho: +m[2], letra: +m[3] }));
const altos = [...css.matchAll(/@media \(height < (\d+)px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{\s*--g-tope:\s*([\d.]+);\s*\}\s*\}/g)].map((m) => ({ hasta: +m[1], tope: +m[2] }));

/** `creceM` de mas-3e-m.js con letra ×1.15, en el escalón de cada ancho y alto (lo que hace el CSS). */
const p = (w: number) => Math.min(1, Math.max(0, (w - 1920) / 592));
function crece(w: number, h: number) {
  const a = [...anchos].reverse().find((x) => w >= x.desde) ?? { ancho: 1, letra: 1 };
  const t = altos.filter((x) => h < x.hasta).at(-1)?.tope ?? 1.5;
  const z = Math.min(a.letra, t);
  return { z, e: a.ancho / z, h: Math.max(1, Math.min(a.ancho, t) / z) };
}

describe('monitor grande (crítica 1, PC3; letra ×1.15 aprobada)', () => {
  it('cada escalón de ancho es la cuenta del dibujo en su orilla de abajo', () => {
    expect(anchos.map((x) => x.desde)).toEqual([2080, 2240, 2400, 2512]);
    for (const x of anchos) {
      expect(x.ancho, `ancho desde ${x.desde}`).toBeCloseTo(1 + 0.5 * p(x.desde), 4);
      expect(x.letra, `letra desde ${x.desde}`).toBeCloseTo(1 + 0.15 * p(x.desde), 4);
    }
  });

  it('cada escalón de alto: el tope es su orilla de abajo entre 800', () => {
    expect(altos.map((x) => x.hasta)).toEqual([1200, 1160, 1120, 1080, 1040, 1000, 960, 920, 880, 840]);
    for (const x of altos) expect(x.tope).toBeCloseTo(Math.max(1, (x.hasta - 40) / 800), 4);
  });

  it('los marcos del dibujo', () => {
    const m = crece(2512, 1328);
    expect(m.z).toBeCloseTo(1.15, 4);
    expect(1120 * m.e * m.z).toBeCloseTo(1680, 0);
    expect(1208 * m.e * m.z).toBeCloseTo(1812, 0);
    expect(16 * m.z).toBeCloseTo(18.4, 1);
    expect(36 * m.z).toBeCloseTo(41.4, 1);
    expect(44 * m.h * m.z).toBeCloseTo(66, 0);
    expect(520 * m.z).toBeCloseTo(598, 0);
    const n = crece(2240, 1180);
    expect(1120 * n.e * n.z).toBeCloseTo(1423, 0);
    expect(1208 * n.e * n.z).toBeCloseTo(1534.5, 0);
    expect(520 * n.z).toBeCloseTo(562, 0);
    for (const [w, h] of [[1920, 950], [1728, 990], [2079, 1328]]) expect(crece(w, h), `${w} × ${h}`).toEqual({ z: 1, e: 1, h: 1 });
    // Ancho y bajo: se ensancha sin alargarse.
    const b = crece(2512, 950);
    expect(b.z).toBeCloseTo(1.15, 4);
    expect(1120 * b.e * b.z).toBeCloseTo(1680, 0);
    expect(b.h).toBe(1);
  });

  it('el zoom va en el marco y en las ventanas desde 2080, y los altos de pantalla se dividen', () => {
    expect(css).toMatch(/--gz:\s*min\(var\(--g-letra\), var\(--g-tope\)\);/);
    expect(css).toMatch(/--a-alto:\s*calc\(100dvh \/ var\(--gz\)\);/);
    expect(css).toMatch(/@media \(width >= 2080px\)\s*\{\s*\[data-a-marco\]\s*\{\s*zoom:\s*var\(--gz\);\s*\}\s*\[data-a-ventana\]\s*\{\s*zoom:\s*var\(--gv\);\s*\}\s*\}/);
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : f.endsWith('.tsx') ? [join(d, f)] : []));
    const conDvh = [...archivos('src/components/alumna'), ...archivos('src/app/alumna')].filter((f) => /(?<![\w-])(min-h-dvh|h-dvh)\b/.test(readFileSync(f, 'utf8')));
    expect(conDvh, 'con zoom, 100dvh crece: va --a-alto').toEqual([]);
  });
});
```

`P test tests/alumna-monitor.test.ts` → falla.

- [ ] **Paso 2: los números.** En `src/app/alumna/alumna.css`, al final:

```css
/*
 * Monitor grande (crítica 1 de la alumna, PC3; `gm-mon` de mas-3e-m.css y `creceM` de mas-3e-m.js). Hasta 2079 px de ancho
 * no cambia nada. De ahí a 2512 el contenido se ensancha ×1.5 (1120 → 1680 sin cuenta; 1208 → 1812 con cuenta) y la letra
 * crece ×1.15 (aprobado el 2026-12-15: lectura 18.4, título 41.4). Dos números: --gz es la letra y va como `zoom` en el
 * marco (agranda letra, íconos, botones y aire de una vez); --ge es lo que además se ensancha (ancho ÷ letra) y --gh lo que
 * además se alarga (celda, foto, caritas, huecos). El alto manda: la letra y los altos nunca pasan de alto ÷ 800 (--g-tope);
 * el ancho sí llega. Las ventanas se pintan fuera del marco y llevan su propio zoom (--gv, ×1.15 como la letra). Con `zoom`,
 * 100dvh crece también: los altos de pantalla van con --a-alto. CSS no divide px entre px en todos los navegadores: por eso
 * escalones, en su orilla de abajo. Los números los comprueba tests/alumna-monitor.test.ts con la cuenta del dibujo.
 */
:root:has([data-alumna]) {
  --g-ancho: 1;
  --g-letra: 1;
  --g-tope: 1.5;
  --gz: min(var(--g-letra), var(--g-tope));
  --ge: calc(var(--g-ancho) / var(--gz));
  --gh: max(1, calc(min(var(--g-ancho), var(--g-tope)) / var(--gz)));
  --gv: var(--gz);
  --a-alto: calc(100dvh / var(--gz));
}
@media (width >= 2080px) { :root:has([data-alumna]) { --g-ancho: 1.1351; --g-letra: 1.0405; } }
@media (width >= 2240px) { :root:has([data-alumna]) { --g-ancho: 1.2703; --g-letra: 1.0811; } }
@media (width >= 2400px) { :root:has([data-alumna]) { --g-ancho: 1.4054; --g-letra: 1.1216; } }
@media (width >= 2512px) { :root:has([data-alumna]) { --g-ancho: 1.5; --g-letra: 1.15; } }
@media (height < 1200px) { :root:has([data-alumna]) { --g-tope: 1.45; } }
@media (height < 1160px) { :root:has([data-alumna]) { --g-tope: 1.4; } }
@media (height < 1120px) { :root:has([data-alumna]) { --g-tope: 1.35; } }
@media (height < 1080px) { :root:has([data-alumna]) { --g-tope: 1.3; } }
@media (height < 1040px) { :root:has([data-alumna]) { --g-tope: 1.25; } }
@media (height < 1000px) { :root:has([data-alumna]) { --g-tope: 1.2; } }
@media (height < 960px) { :root:has([data-alumna]) { --g-tope: 1.15; } }
@media (height < 920px) { :root:has([data-alumna]) { --g-tope: 1.1; } }
@media (height < 880px) { :root:has([data-alumna]) { --g-tope: 1.05; } }
@media (height < 840px) { :root:has([data-alumna]) { --g-tope: 1; } }
/* `data-a-marco` y no `data-alumna`: la ficha del panel también lleva un `data-alumna` (con el id). */
@media (width >= 2080px) {
  [data-a-marco] { zoom: var(--gz); }
  [data-a-ventana] { zoom: var(--gv); }
}
```

Si el formateador parte los bloques de una línea, las expresiones de la prueba ya aceptan los saltos. `P test tests/alumna-monitor.test.ts`: pasan las tres primeras; la cuarta, después del paso 9.

- [ ] **Paso 3: el marco.** `src/components/alumna/marco.tsx`, renglón 11: `<div data-alumna data-a-marco className="min-h-(--a-alto) bg-background text-(length:--a-l-txt) leading-normal text-ink max-lg:mx-auto max-lg:max-w-[560px]">`. El comentario suma: «En monitor grande lleva el `zoom` de la letra (`data-a-marco`, alumna.css, crítica 1, PC3): por eso su alto es --a-alto y no 100dvh.»

- [ ] **Paso 4: el armazón con cuenta.** `src/components/alumna/shell.tsx`:
  - Renglón 19: `min-h-dvh` → `min-h-(--a-alto)`.
  - `RAIL` (renglones 30 a 37):

```tsx
const RAIL = {
  normal: { rejilla: 'lg:grid-cols-[minmax(0,1fr)_calc(372px*var(--ge,1))]', aire: 'lg:px-[calc(32px*var(--ge,1))]' },
  siempre: { rejilla: 'lg:grid-cols-[minmax(0,1fr)_calc(280px*var(--ge,1))]', aire: 'lg:gap-5 lg:px-[calc(24px*var(--ge,1))]' },
  'menu-angosto': {
    rejilla: 'lg:max-[1200px]:grid-cols-[minmax(0,1fr)_280px] min-[1200px]:grid-cols-[minmax(0,1fr)_calc(372px*var(--ge,1))]',
    aire: 'lg:max-[1200px]:gap-5 lg:max-[1200px]:px-6 min-[1200px]:px-[calc(32px*var(--ge,1))]',
  },
} as const;
```

  - Renglón 71: `'mx-auto w-full max-w-[calc(1208px*var(--ge,1))] lg:grid lg:min-h-(--a-alto)'`.
  - Renglón 72: en la columna del centro, `lg:px-10` → `lg:gap-[calc(24px*var(--gh,1))] lg:px-[calc(40px*var(--ge,1))]`.
  - El comentario de `AppColumns` (renglón 41), «Nada crece con el monitor: tope de 1208…», pasa a «Tope de 1208 hasta 2079 px; en monitor grande se ensancha con --ge (crítica 1, PC3, alumna.css)…».
  - `src/components/alumna/side-menu.tsx`, renglón 40: `h-dvh` → `h-(--a-alto)`.

- [ ] **Paso 5: el horario sin cuenta.** `src/components/alumna/vitrina.tsx`:
  - Renglón 27: `min-h-dvh` → `min-h-(--a-alto)`.
  - Renglón 29: `max-w-[1280px]` → `max-w-[calc(1120px*var(--ge,1)+160px)]` (lo de adentro, a la orilla del contenido).
  - Renglón 41: `max-w-[1200px] lg:grid lg:grid-cols-[284px_minmax(0,1fr)] lg:gap-12` → `max-w-[calc(1120px*var(--ge,1)+80px)] lg:grid lg:grid-cols-[calc(284px*var(--ge,1))_minmax(0,1fr)] lg:gap-[calc(48px*var(--ge,1))]`.
  - Renglón 54 (la foto): `aspect-[284/424] w-full` → `w-full lg:h-[calc(424px*var(--gh,1))]` (a ×1 mide igual: 284 × 424).
  - Renglón 58: `max-w-[1200px]` → `max-w-[calc(1120px*var(--ge,1)+80px)]`.
  - `src/components/alumna/horario/precios.tsx`: en el `className` de `PlanCards` del renglón 99, agregar `lg:gap-[calc(12px*var(--ge,1))]`; en el `<li>`, `lg:px-4` → `lg:px-[calc(16px*var(--ge,1))]`.

- [ ] **Paso 6: la semana.** `src/components/alumna/horario/week-grid.tsx`:
  - `COLS` (renglón 15): `lg:gap-2 lg:[grid-template-columns:64px_repeat(var(--n),minmax(0,1fr))]` → `lg:gap-x-[calc(8px*var(--ge,1))] lg:gap-y-[calc(8px*var(--gh,1))] lg:[grid-template-columns:calc(64px*var(--ge,1))_repeat(var(--n),minmax(0,1fr))]`.
  - `CELDA` (renglón 23): después de `h-11`, `lg:h-[calc(44px*var(--gh,1))]`; lo mismo en el renglón 196 (`<span aria-hidden className="h-11 lg:h-[calc(44px*var(--gh,1))]" />`).
  - La `<section>` (el `className` de `WeekGrid`): `lg:gap-3 lg:px-4 lg:py-5` → `lg:gap-[calc(12px*var(--gh,1))] lg:px-[calc(16px*var(--ge,1))] lg:py-[calc(20px*var(--gh,1))]`.
  - `CoachCelda`, la carita: `className={cn(i > 0 && '-ml-3 shadow-[0_0_0_2px_var(--a-card)]', 'lg:h-[calc(40px*var(--gh,1))] lg:w-[calc(30px*var(--gh,1))]')}`.

- [ ] **Paso 7: las ventanas.** Se pintan fuera del marco (Base UI las lleva al `body`):
  - `src/components/alumna/sheet.tsx`: el `Dialog.Popup` lleva `data-a-ventana=""`; `min-[600px]:max-h-[90dvh]` → `min-[600px]:max-h-[calc(90dvh/var(--gv,1))]`.
  - `src/components/alumna/modal.tsx`: el `Dialog.Popup` lleva `data-a-ventana=""`; los dos `max-h-[88dvh]` (renglones 51 y 52) → `max-h-[calc(88dvh/var(--gv,1))]`.
  - `src/app/alumna/textos/hojas-textos.tsx`, renglón 95: `min-[600px]:max-h-[86dvh]` → `min-[600px]:max-h-[calc(86dvh/var(--gv,1))]`.
  - `src/components/alumna/avisos/campana.tsx`, renglón 195 (el panel va dentro del marco): `max-h-[calc(100dvh-150px)]` → `max-h-[calc(100dvh/var(--gz,1)-150px)]`.
  - `src/components/alumna/congelar/pausa-estado.tsx:232` lleva `100dvh` pero solo bajo 1024 (`max-lg:`): no cambia. El país del teléfono (`phone-field.tsx`, `Popover.Portal`) no se toca: ver «Choques», 9.

- [ ] **Paso 8: lo que se mide en JS dentro del marco.** Con `zoom`, `getBoundingClientRect` da px de pantalla y `getComputedStyle` da px sin zoom: cada comparación se hace en px de pantalla. Crear `src/lib/zoom.ts`:

```ts
/**
 * El zoom de CSS que le toca a un elemento (el marco de la alumna en monitor grande, crítica 1, PC3). `getBoundingClientRect`
 * ya lo trae; lo de `getComputedStyle`, una constante o `measureText` se multiplica por él para compararlos. 1 si el navegador
 * no da `currentCSSZoom` (Chrome 128+, Firefox 126+).
 */
export function zoomDe(el: Element): number {
  return (el as Element & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
}
```

  - `week-grid.tsx`, en `useIconosQueCaben` (renglón 106): `const z = zoomDe(celda);` y `const necesita = palabra.getBoundingClientRect().width + ((parseFloat(estilo.columnGap) || 0) + parseFloat(getComputedStyle(icono).width) + 2 * (contorno + AIRE)) * z;`.
  - `horario/horario-view.tsx`, renglones 155 a 158: `const z = zoomDe(renglon);`, `const [huecoRenglon, huecoGrupo] = [renglon, grupo].map((e) => (parseFloat(getComputedStyle(e).columnGap) || 0) * z);` y `setDos(todo > renglon.getBoundingClientRect().width + 0.5);`.
  - `horario/fecha-columna.tsx`, renglón 33: `setCabe(m.getBoundingClientRect().width <= c.getBoundingClientRect().width + 0.5)` (si `c` lleva borde, se resta `2 × borde × zoomDe(c)`).
  - `correo-mandado.tsx`, renglón 25: `setSolo(ctx.measureText(frase).width * zoomDe(el) > el.getBoundingClientRect().width + 0.5);`.
  - `politicas/indice.tsx`, renglón 29: `for (const x of lista) { const e = document.getElementById(x); if ((e?.getBoundingClientRect().top ?? Infinity) <= LINEA * (e ? zoomDe(e) : 1)) id = x; }`.
  - Las demás medidas de la alumna comparan caja con caja (`oferta-aviso.tsx`, `tu-salud.tsx`, `inclina.ts`) o solo corren en celular (`day-strip.tsx`, `sheet.tsx` al arrastrar): no cambian.

- [ ] **Paso 9: los altos de pantalla de las demás páginas.** `min-h-dvh` → `min-h-(--a-alto)` en `src/app/alumna/textos/page.tsx:40`, `src/app/alumna/instalar/page.tsx:20` y `src/app/alumna/(app)/cuenta/politicas/page.tsx:37`. Los `4vh`, `6vh` y `8vh` de aire de Textos crecen con la letra, como el resto del aire: se quedan. `P test tests/alumna-monitor.test.ts` en verde (las cuatro); `P exec tsc --noEmit -p .` y `P lint` en verde; las pruebas de navegador de computadora corren a 1440 y no cambian: `$env:E2E_PORT='3172'; P test:e2e tests/e2e/armazon.alumna.ts tests/e2e/horario.alumna.ts --project alumna-computadora`.

- [ ] **Paso 10: comprobación visual.** `tests/e2e/zz-fotos-critica-t6.alumna.ts`:

```ts
import { type Page, test } from '@playwright/test';
import { ALUMNA, visit } from './alumna-helpers';

const MARCOS = [[2512, 1328], [2240, 1180], [1920, 950], [1728, 990], [2512, 950]] as const;

async function mide(page: Page, nombre: string, w: number, h: number) {
  const m = await page.evaluate(() => {
    const marco = document.querySelector<HTMLElement>('[data-a-marco]')!;
    const z = (marco as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    const caja = (s: string) => document.querySelector(s)?.getBoundingClientRect();
    const celda = document.querySelector('section[aria-label="Las clases de la semana"] a')?.getBoundingClientRect();
    const foto = caja('img[src*="estudio-arcos"]');
    const ventana = caja('[data-a-ventana]');
    return {
      zoom: z,
      lectura: parseFloat(getComputedStyle(document.querySelector('main p') ?? marco).fontSize) * z,
      contenido: Math.round((caja('main')?.width ?? 0) * 10) / 10,
      celda: celda && Math.round(celda.height * 10) / 10,
      foto: foto && Math.round(foto.height * 10) / 10,
      ventana: ventana && { ancho: Math.round(ventana.width), arriba: Math.round(ventana.top), abajo: Math.round(innerHeight - ventana.bottom) },
      rueda: document.documentElement.scrollWidth > innerWidth,
      alto: document.documentElement.scrollHeight,
    };
  });
  console.log(`${nombre} a ${w} × ${h}:`, JSON.stringify(m));
  await page.screenshot({ path: `test-results/zz-critica/t6/${nombre}-${w}x${h}.png` });
}

test('zz T6: sin cuenta y Entrar', async ({ page }) => {
  for (const [w, h] of MARCOS) {
    await page.setViewportSize({ width: w, height: h });
    await visit(page, '/');
    await mide(page, 'pub', w, h);
    await visit(page, '/entrar');
    await mide(page, 'ent', w, h);
  }
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });
  test('zz T6: horario, Mis clases y Elige tu lugar', async ({ page }) => {
    for (const [w, h] of MARCOS.slice(0, 4)) {
      await page.setViewportSize({ width: w, height: h });
      await visit(page, '/');
      await mide(page, 'cta', w, h);
      await visit(page, '/mis-clases');
      await mide(page, 'mis', w, h);
      await page.locator('section[aria-label="Las clases de la semana"] a').first().click().catch(() => {});
      await mide(page, 'lug', w, h);
    }
  });
});
```

`P fotos zz-fotos-critica-t6.alumna.ts --puerto 3172` (tanda m4; necesita 6 GB libres: las capturas de 2512 pesan). Se compara el acomodo con `m-cta-*`, `m-mis-*`, `m-lug-*` y `m-hoy-*` (la letra de esas fotos es ×1.25: no se compara) y se mide contra la tabla de arriba: zoom 1.15 / 1.0811 / 1 / 1 / 1.15; contenido sin cuenta 1680 / 1423 / 1120 / 1120 / 1680 (±2; `main` de la vitrina, o la rejilla si `main` es solo la columna); con cuenta 1812 / 1534.5 / 1208 (±2); celda 66 / 55.9 / 44 / 44 / 50.6 (±1); foto 636 / 538.6 / 424 / 424 / 487.6 (±1); ventana de Entrar 598 / 562 / 520 / 520 / 598 (±1), al centro (arriba y abajo a ±1) y nunca más de 90 % del alto; sin rueda de lado a lado; una página corta no rueda de más (alto = el de la pantalla); el menú de la izquierda mide 266.8 a 2512 (232 × 1.15); la semana a 2512 con «palabras» y sin íconos apretados (`data-apretada` solo donde no cabe, como a 1920). A 1920 y 1728, foto por foto igual que hoy (la Red de computadora corre a 1280 y 1440: no debe cambiar).

- [ ] **Paso 11: commit.** Se borra el `zz`. `git -C <W> add` de los archivos de la lista de arriba, `src/lib/zoom.ts` y `tests/alumna-monitor.test.ts`; `git -C <W> commit -m "Crítica de la alumna, PC3: en monitor grande el contenido se ensancha hasta 1680 y la letra crece ×1.15, con el alto mandando"`.

---

## Nombres compartidos de esta parte

| Nombre | Dónde | Lo crea | Lo usan |
|---|---|---|---|
| `--e-barra` (`cubic-bezier(0.4, 0, 0.2, 1)`) | `src/app/globals.css` | T1 | las dos barras de abajo |
| `--a-l-txt`, `--a-l-h1`, `--a-l-fecha`, `--a-l-h2`, `--a-l-h3`, `--a-l-hora`, `--a-l-precio` (con `text-(length:…)`) | `src/app/alumna/alumna.css` | T2 | toda pieza de la alumna con esos papeles; las piezas nuevas de este plan (T11 a T19) van con ellos, no con `text-[17px]` |
| `abreElDia(date, abreDias)`, `abreDiaTexto(date, abreDias, today)` | `src/lib/alumna/fechas.ts` | T3 | `WeekGrid`, `clase.ts` (`abreEl`) |
| `WeekGrid` prop `today` | `src/components/alumna/horario/week-grid.tsx` | T3 | `horario-view.tsx` |
| `Semana` sin `falta` | `src/components/alumna/horario/semanas.ts` | T3 | — |
| `Carrusel` prop `alCentro`, `data-recomendado`, clase `a-plan` | `carrusel.tsx`, `precios.tsx`, `alumna.css` | T4 | — |
| `pausaRenglon(p, today)`, `quitarTextos(venceSiQuita, empieza)` (con `tarjeta`) | `src/lib/alumna/mis-clases-textos.ts` | T5 | `paquete.tsx`, `quitar-pausa.tsx` |
| `PaqueteVista.renglon`, `QuitarPausa` prop `empieza` | `mis-clases-vista.ts`, `quitar-pausa.tsx` | T5 | `mis-clases-vista.tsx`, `page.tsx` |
| `--g-ancho`, `--g-letra`, `--g-tope`, `--gz`, `--ge`, `--gh`, `--gv`, `--a-alto` | `src/app/alumna/alumna.css` | T6 | el armazón; toda página nueva usa `min-h-(--a-alto)` y no `min-h-dvh` (lo comprueba `tests/alumna-monitor.test.ts`) |
| `data-a-marco`, `data-a-ventana` | `marco.tsx`; `sheet.tsx` y `modal.tsx` | T6 | toda ventana nueva de la alumna que no use `ASheet` ni `AModal` lleva `data-a-ventana` |
| `zoomDe(el)` | `src/lib/zoom.ts` | T6 | toda medida en JS dentro del marco que mezcle cajas con estilos o constantes |

## Choques y preguntas (para el usuario)

1. **La hoja «¿Quitamos la pausa?» antes de que empiece: ¿con tarjeta o como la 4c?** El dibujo aprobado (`m-pau-q-390`) la trae con una tarjeta blanca, «Tu paquete sigue como está y vence el 15 de enero.». Pero ese dibujo se armó con la hoja vieja (la del 2d), y la 4c aprobó otra cosa, que es lo que hay hoy en la app: sin tarjeta y con un renglón con su copo. La T5 programa la tarjeta (el dibujo está aprobado). Si la quiere como la 4c, solo se cambia esa pieza.
2. **Antes de que empiece, la hoja ya no avisa que no podrá congelarlo otra vez.** El dibujo quita «Ya no podrás congelarlo otra vez.» (y el renglón «Cada paquete se congela una sola vez…»). La regla no cambió: quitar una pausa antes de que empiece también la gasta (`usadaTexto`: «Quitaste su pausa antes de que empezara.»). Si se pierde algo, D-69 pide decirlo. ¿Se queda sin el aviso o se agrega? Si se agrega, hace falta dibujo.
3. **«En pausa» puede salir dos veces.** Con la pausa ya corriendo, el renglón nuevo dice «En pausa. Sigue el 19 dic», pero la cabeza de la tarjeta hoy ya dice «de 8 · ❄ En pausa». El dibujo de ese caso se armó sobre la aceptada y su cabeza dice «Vence el 15 ene». ¿La cabeza cambia a «Vence…», se queda «En pausa» (y se repite), o el renglón dice solo «Sigue el 19 dic»? La T5 deja la cabeza como hoy hasta que conteste.
4. **La hoja de una pausa que ya corre: ¿también «No, dejarla»?** El dibujo solo cambia la de una pausa que no ha empezado. La que ya corre sigue con «Dejarla como está», aunque D-69 pide el «No…» cuando algo se pierde.
5. **Textos del renglón sin dibujo:** una pausa de un solo día («Pausa el 21 dic») y una que cruza de mes («Pausa del 30 dic al 3 ene»). La T5 los escribe así, siguiendo el mismo patrón. Tampoco está dibujado el renglón en tableta (768): va el mismo que en celular.
6. **El carrusel usa un efecto de desplazamiento.** La tarjeta de los lados se encoge y se aclara según dónde va al deslizar (`animation-timeline: view(inline)`). DESIGN_RULES §9 prohíbe los «efectos de scroll», pero el dibujo aprobado lo trae. La T4 lo programa. ¿Se anota la excepción en DESIGN_RULES?
7. **La letra del celular, qué baja.** La T2 baja solo los siete papeles de la tabla. No bajan los números grandes (el «7» del saldo, el sello, el reloj, los dígitos del código, los números del salón), el logo, las iniciales, ni el número del día en la tira. Tres dudas:
   - Las horas de 24 de las listas de Mis clases van como subtítulo (24 → 22).
   - «Entrada» (18) solo aparece en la 404 compartida (`pagina-no-existe.tsx`, que sale en la alumna con 30 y 18 y tiene su prueba). No se toca.
   - ¿Está bien así?
8. **Monitor ancho y bajo, escalones de 40 px de alto.** A 2512 × 950 la celda mide 50.6 y la foto 488. El dibujo, con la cuenta exacta, da 52 y 504. Para acercarse, los escalones tendrían que ser de 20 px (el doble de reglas). ¿Se quedan en 40?
9. **Lo que flota fuera del marco en monitor.** La lista de países del teléfono (`Popover.Portal`) se queda a ×1 en un monitor grande, junto a una página a ×1.15. No está dibujada. ¿Lleva también el zoom de las ventanas?
10. **`sheet.tsx` es de `reservas-acceso`.** La T2 le cambia la letra (17 y 24) y la T6 le pone el zoom y el tope de alto de la ventana, sin tocar lo del teclado. Por eso las dos van después de la T10. Conviene avisarle a esa sesión para que no lo cambie otra vez sin traer esto.
11. **La barra a los 100 ms.** `DIBUJO-m` dice que la barra pareja va «cerca de 40 a 50 %» del camino a los 100 ms. Con la curva del CSS aprobado (0.42 s, `cubic-bezier(.4, 0, .2, 1)`), a los 100 ms va en 21 % y a los 200 ms en 74 %. Manda el CSS. Lo digo por si esperaba ver que se va más rápido al principio.
12. **La semana en computadora también pierde sus textos de abajo.** Se van la leyenda de la lista de espera (entre 1024 y 1200, con la forma del celular) y «Toca una clase llena para anotarte en su lista de espera.» (con palabras). Así lo pide `DIBUJO-m` («fuera `notaNum`, `notaPc` y `ley`») y así lo dibuja la 2b a 1280. Lo digo porque el pedido (C4) hablaba del celular.

## Parte b · instalar, avisos, cortesía y Términos

Cinco tareas: T7 (Pon LÜMA en tu inicio, C5), T8 (los avisos al abrir desde el inicio, C10), T9 (fuera «Reserva confirmada» y «Cambiaste tu reserva», G4), T17 (Te regalamos clases, G1) y T19 (Términos y Privacidad a la web, PC2). Las tandas de los encabezados son provisionales: las acomoda quien junta el plan. Lo que esta parte no decide está al final, en «Choques y preguntas (para el usuario)».

**Qué va a la vez.** T7, T8 y T9 no comparten archivos: pueden ir juntas (T9 no usa navegador). En fila, por `src/app/alumna/(app)/layout.tsx`: T8, después T17 y al último T19. T17 espera a la T11 (la `0028`, con el disparador de `package_sale` cambiado: «Choques», 2). T19 espera a que `web-horario-paquetes` esté en `main` de la web (Decidido 5).

---

## T7 · Pon LÜMA en tu inicio: los pasos con su pedazo de pantalla, por versión, e iPad (Opus, high · tanda 2)

**Archivos:** cambian `src/lib/alumna/instalar.ts`, `src/components/alumna/reservar/pon-luma.tsx`, `src/components/alumna/instalar/instalar-vista.tsx`, `src/app/alumna/instalar/page.tsx`, `tests/alumna-instalar.test.ts`, `tests/alumna-pon-luma.test.tsx`, `tests/e2e/instalar.alumna.ts`, `tests/e2e/paginas-comun.ts` (suma `IPAD`), `tests/e2e/reservar.alumna.ts` (solo los casos de `ponLumaEnIPhone`). Provisional: `tests/e2e/zz-fotos-critica-t7.alumna.ts`. No toca `hecha.tsx`: la hoja de Reserva hecha cambia por dentro de `PonLumaSheet`.

**Dibujo:** grupo 6 de `DIBUJO-l` (`l-ins` la página a 390 y 360; `l-pon` la hoja a 390 y 360; `l-ipa` iPad a 768) y §5 (qué pasos en cada caso). Lo aprobado: «los dos íconos en el paso 1» (`glbarra = 'dos'`): **sin** la liga «Mi Safari se ve distinto». Textos: `DIBUJO-l` §6 y `listaPasosL` de `D\fuente\mas-3e-l.js` (renglones 278 a 288). CSS: `D\fuente\mas-3e-l.css` renglones 82 a 103. Fotos: `D\shots\l\l-ins-390.png`, `l-ins-390-26.png`, `l-ins-390-18.png`, `l-ins-390-ns.png`, `l-ins-360.png`, `l-ins-390-otra.png`, `l-pon-390.png`, `l-pon-360.png`, `l-ipa-768.png` (las `-liga` no: no se eligió).

**Valores que se miden** (del CSS del dibujo):

| Pieza | Valor |
|---|---|
| Renglón del paso (`.gl-pasos li`) | en la página: alto mínimo 60, 8 arriba y abajo, 12 entre número, texto y pedazo; en la hoja (`.gl-pon`): 56 y 6; con la lista a 330 o menos (`@container`): 48 y 4 |
| Texto del paso | 17 px; lo que toca en negritas 500 y sin partirse (`b{white-space:nowrap}`); el «dónde» 14/1.45, gris, `text-wrap: balance`; sin «dónde» no hay renglón |
| Círculo (`.gl-ped u`) | 36 × 36, blanco, línea `0 0 0 1px rgba(44,44,44,.14)`, ícono 17 con trazo 1.9 en carbón; dos círculos con «o» en medio: 14 px gris, 6 de aire |
| Renglón del menú (`.gl-men`) | 36 de alto, radio 10, 0 × 10 de relleno, 7 entre ícono y palabra, letra del sistema 400 12/1; con la lista a 330 o menos: 36 × 36 y sin palabra |
| «Ver más» (`.gl-vm`) | columna, 3 de aire, letra del sistema 11/1; su círculo 30 (36 sin palabra, a 330 o menos) |
| «Agregar» (`.gl-agr`) | 36 de alto, radio 18, 0 × 16, letra del sistema 600 12/1 |
| Hoja «Pon LÜMA» (`DIBUJO-l` §3) | 390 × 844: **653** (iOS 27 y 26), **657** (no se sabe); 360 × 740: **629** (tope de 85 %), rueda de 24 a 28 px con «Entendido» siempre a la vista; un renglón de apoyo («En iPhone · 5 toques») |
| iPad a 768 (`l-ipa-768`) | «EN IPAD · 4 TOQUES»; marca y contenido a 128 px de la orilla, contenido de 512 (hoy: marca a 20, contenido de 520 a 124: ver «Choques», 9) |

- [ ] **Paso 1: los pasos, en datos y con la detección de iPad.** Reemplazar `src/lib/alumna/instalar.ts` entero por:

```ts
/**
 * El aparato donde se instala, que decide los pasos. En iPhone cambian con la versión de Safari (D-62; crítica 1,
 * `DIBUJO-l` §5): 27, 26, 18 o anterior, e `ios` si la versión no se conoce (19 a 25). El iPad solo lo distingue el
 * navegador (se anuncia como Mac y su pantalla se toca): ese caso es de `/instalar` (`InstalarCaso`).
 */
export type InstallDevice = 'ios27' | 'ios26' | 'ios18' | 'ios' | 'android';
/** Los que llevan los pasos con su pedazo de pantalla (`.gl-pasos` de la crítica 1): iPhone e iPad. */
export type IphoneDevice = Exclude<InstallDevice, 'android'> | 'ipad';

/** Lo que abren Instagram y Facebook por dentro. */
const INSTAGRAM_O_FACEBOOK = /Instagram|FBAN|FBAV|FBIOS/;

/**
 * Lo demás de iPhone que no es Safari: navegadores (Chrome, Firefox, Edge, Opera, Opera GX, Brave, DuckDuckGo, la app de Google) y apps
 * que abren la página por dentro (TikTok, Threads, LinkedIn, Snapchat, Pinterest). Varios copian el «Version/» de Safari.
 */
const OTROS_DE_IPHONE = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|OPX\/|Brave|GSA\/|DuckDuckGo|Ddg\/|musical_ly|trill|BytedanceWebview|Barcelona|LinkedInApp|Snapchat|Pinterest/;

/**
 * Los pasos de un iPhone, por la versión de Safari («Version/27.0»), o null si no es Safari o no la dice: ahí, primero
 * Safari. El «iPhone OS 18_x» no sirve: Safari lo dejó congelado. De la 18 pasó a la 26: una de en medio no se conoce.
 */
function iosDe(userAgent: string): Exclude<InstallDevice, 'android'> | null {
  const version = Number(/Version\/(\d+)/.exec(userAgent)?.[1]);
  if (Number.isNaN(version) || INSTAGRAM_O_FACEBOOK.test(userAgent) || OTROS_DE_IPHONE.test(userAgent)) return null;
  if (version >= 27) return 'ios27';
  if (version === 26) return 'ios26';
  if (version <= 18) return 'ios18';
  return 'ios';
}

/**
 * ¿Es un iPad? El viejo dice «iPad»; desde iPadOS 13 se anuncia como Mac, pero su pantalla se toca (`maxTouchPoints > 1`,
 * como `push-cliente.ts`). Una Mac da 0. En el servidor no se sabe el toque: ahí `toques` es 0.
 */
export function esIPad(userAgent: string, toques: number): boolean {
  return /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && toques > 1);
}

/**
 * En qué aparato se ofrece la hoja «Pon LÜMA en tu inicio» de Reserva hecha (lectura 14). null: ya instalada,
 * computadora, iPad (la hoja no está dibujada en iPad; su página sí, `instalarCaso`) o un navegador donde esos pasos no sirven.
 */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/iPhone|iPod/.test(userAgent)) return iosDe(userAgent);
  if (/Android/.test(userAgent)) return INSTAGRAM_O_FACEBOOK.test(userAgent) ? null : 'android';
  return null;
}

/** Un paso de Android: lo que hace («Toca»), lo que toca (va en negritas) y dónde está. El ícono lo pone la pieza. */
export type InstallStep = { verbo: string; que: string; donde: string };

/** El nombre de la acción en el iPhone en español de México (D-62). */
const IPHONE_AGREGAR = 'Agregar a Inicio';

/** Android, como estaba (la crítica 1 no lo cambia). */
export const ANDROID_STEPS: InstallStep[] = [
  { verbo: 'Toca', que: 'los tres puntos', donde: 'Arriba, a la derecha' },
  { verbo: 'Elige', que: 'Agregar a pantalla principal', donde: 'En algunos teléfonos dice «Instalar app»' },
  { verbo: 'Toca', que: 'Instalar', donde: 'Queda junto a tus otras apps' },
];

/** Los íconos de la barra de Safari: las tres líneas (27), los tres puntos (26) y Compartir. */
export type IconoSafari = 'lineas' | 'puntos' | 'compartir';

/**
 * Lo que se toca, como se ve en la pantalla (`.gl-ped` de mas-3e-l.css): uno o dos círculos de la barra, un renglón del
 * menú con su ícono y su nombre, el círculo «Ver más» o el botón «Agregar».
 */
export type Pedazo =
  | { tipo: 'circulos'; iconos: IconoSafari[] }
  | { tipo: 'menu'; icono: 'compartir' | 'agregar'; texto: string }
  | { tipo: 'ver-mas' }
  | { tipo: 'agregar' };

/** Un paso de iPhone o iPad: lo que hace, con lo que toca en negritas (`{ b }`), dónde está ('' sin renglón) y su pedazo. */
export type PasoIphone = { que: (string | { b: string })[]; donde: string; pedazo: Pedazo };

const b = (t: string) => ({ b: t });
const VER_MAS: PasoIphone = { que: ['Toca ', b('Ver más')], donde: 'El último círculo, abajo', pedazo: { tipo: 'ver-mas' } };
const VER_MAS_SI_SALE: PasoIphone = { ...VER_MAS, donde: 'Si te sale' };
const AGREGAR_A_INICIO: PasoIphone = { que: ['Toca ', b(IPHONE_AGREGAR)], donde: 'Baja un poco en la lista', pedazo: { tipo: 'menu', icono: 'agregar', texto: IPHONE_AGREGAR } };
const AGREGAR: PasoIphone = { que: ['Toca ', b('Agregar')], donde: '', pedazo: { tipo: 'agregar' } };

/**
 * iOS 26 y 27: cada quien escoge su barra (Compacta, Abajo o Arriba) y la app no puede saber cuál. El paso 1 enseña los dos
 * íconos y ella toca el que vea (aprobado el 2026-12-15, `glbarra = 'dos'`); si ya tocó Compartir, salta al 3.
 */
const conElMenu = (menu: 'lineas' | 'puntos'): PasoIphone[] => [
  {
    que: ['Toca ', menu === 'lineas' ? 'las ' : 'los ', b(menu === 'lineas' ? 'tres líneas' : 'tres puntos'), ' o ', b('Compartir')],
    donde: 'El que veas en la barra',
    pedazo: { tipo: 'circulos', iconos: [menu, 'compartir'] },
  },
  { que: ['Elige ', b('Compartir')], donde: 'Si ya lo tocaste, sigue al 3', pedazo: { tipo: 'menu', icono: 'compartir', texto: 'Compartir' } },
  VER_MAS,
  AGREGAR_A_INICIO,
  AGREGAR,
];

/**
 * Los pasos de cada caso (`DIBUJO-l` §5). iOS 27 compacta está comprobado (capturas del usuario, 15 Pro Max, iOS 27.2.1);
 * los demás se programan como el dibujo y quedan para la prueba a mano (Decidido 6).
 */
export const PASOS_IPHONE: Record<IphoneDevice, PasoIphone[]> = {
  ios27: conElMenu('lineas'),
  ios26: conElMenu('puntos'),
  ios18: [
    { que: ['Toca ', b('Compartir')], donde: 'Abajo, al centro', pedazo: { tipo: 'circulos', iconos: ['compartir'] } },
    AGREGAR_A_INICIO,
    { ...AGREGAR, donde: 'Arriba, a la derecha' },
  ],
  ios: [
    { que: ['Busca ', b('Compartir')], donde: 'En la barra, en las tres líneas o en los tres puntos', pedazo: { tipo: 'circulos', iconos: ['compartir'] } },
    VER_MAS_SI_SALE,
    AGREGAR_A_INICIO,
    AGREGAR,
  ],
  ipad: [
    { que: ['Toca ', b('Compartir')], donde: 'Arriba, a la derecha', pedazo: { tipo: 'circulos', iconos: ['compartir'] } },
    VER_MAS_SI_SALE,
    AGREGAR_A_INICIO,
    AGREGAR,
  ],
};

/** «¿No te aparece…?» de iPhone: la acción viene apagada en algunos iPhone. */
export const NO_APARECE = {
  pregunta: `¿No te aparece «${IPHONE_AGREGAR}»?`,
  titulo: 'Está al final de la lista',
  texto: 'Baja hasta el final y toca «Editar acciones». Ahí agrégala: desde entonces te aparece en la lista.',
};

/** «En iPhone · 5 toques», «En iPad · 4 toques», «En Android · 3 toques». */
export function installLead(device: InstallDevice | 'ipad'): string {
  const n = device === 'android' ? ANDROID_STEPS.length : PASOS_IPHONE[device].length;
  return `${device === 'android' ? 'En Android' : device === 'ipad' ? 'En iPad' : 'En iPhone'} · ${n} toques`;
}

/** Lo que enseña `/instalar` (pantalla E del 2f): los pasos del aparato, u otra cosa. */
export type InstalarCaso = InstallDevice | 'ipad' | 'ya' | 'otra-app' | 'computadora';

/**
 * El caso de `/instalar`. Un iPhone o un iPad dentro de otra app, en un navegador que no es Safari o sin versión que leer:
 * primero Safari. Android dentro de Facebook cae en `android`. `toques`: `navigator.maxTouchPoints` (0 en el servidor: ahí
 * un iPad nuevo da `computadora` y el navegador lo corrige al hidratar).
 */
export function instalarCaso(userAgent: string, installed: boolean, toques = 0): InstalarCaso {
  if (installed) return 'ya';
  if (/iPhone|iPod/.test(userAgent)) return iosDe(userAgent) ?? 'otra-app';
  if (esIPad(userAgent, toques)) return iosDe(userAgent) === null ? 'otra-app' : 'ipad';
  if (/Android/.test(userAgent)) return 'android';
  return 'computadora';
}

/** El aviso que lanza `CAPTURA_INSTALAR` cuando cambia algo (se puede instalar, o ya se instaló). */
export const EVENTO_INSTALABLE = 'luma-instalable';
```

y, debajo, **`CAPTURA_INSTALAR` con su comentario tal cual está hoy** (renglones 104 a 111 del archivo actual). `INSTALL_STEPS` desaparece: lo usan solo `pon-luma.tsx` y las pruebas, que cambian en los pasos 3 y 2.

- [ ] **Paso 2: las pruebas de la detección y de los pasos, que fallan.** En `tests/alumna-instalar.test.ts`:
  - El import pasa a `import { ANDROID_STEPS, CAPTURA_INSTALAR, EVENTO_INSTALABLE, NO_APARECE, PASOS_IPHONE, esIPad, installDevice, installLead, instalarCaso, type IphoneDevice } from '@/lib/alumna/instalar';` y se suma, junto a `IPAD_VIEJO`, `const CHROME_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';`.
  - El `describe('en qué aparato se instala')` se queda igual (ya cubre 16, 18, 19 a 25, 26, 27 y 28). Su caso «un iPad nuevo se anuncia como Mac: no se distingue, no se ofrece» cambia de nombre a «la hoja de Reserva hecha no sale en iPad: no está dibujada», con la misma comprobación.
  - El `describe('los pasos, con los textos de iOS 26 y 27 (D-62)')` se reemplaza entero por:

```ts
describe('los pasos de iPhone y iPad (crítica 1, DIBUJO-l §5)', () => {
  const renglones = (d: IphoneDevice) => PASOS_IPHONE[d].map((p) => `${p.que.map((x) => (typeof x === 'string' ? x : x.b)).join('')} · ${p.donde}`);
  const DESDE_COMPARTIR = ['Elige Compartir · Si ya lo tocaste, sigue al 3', 'Toca Ver más · El último círculo, abajo', 'Toca Agregar a Inicio · Baja un poco en la lista', 'Toca Agregar · '];

  it('iOS 27: cinco toques; el primero enseña las tres líneas o Compartir (los dos íconos, aprobado)', () => {
    expect(renglones('ios27')).toEqual(['Toca las tres líneas o Compartir · El que veas en la barra', ...DESDE_COMPARTIR]);
    expect(PASOS_IPHONE.ios27[0].pedazo).toEqual({ tipo: 'circulos', iconos: ['lineas', 'compartir'] });
    expect(installLead('ios27')).toBe('En iPhone · 5 toques');
  });

  it('iOS 26: los mismos, con los tres puntos', () => {
    expect(renglones('ios26')).toEqual(['Toca los tres puntos o Compartir · El que veas en la barra', ...DESDE_COMPARTIR]);
    expect(PASOS_IPHONE.ios26[0].pedazo).toEqual({ tipo: 'circulos', iconos: ['puntos', 'compartir'] });
    expect(installLead('ios26')).toBe('En iPhone · 5 toques');
  });

  it('iOS 18 o anterior: tres toques, sin «Ver más»', () => {
    expect(renglones('ios18')).toEqual(['Toca Compartir · Abajo, al centro', 'Toca Agregar a Inicio · Baja un poco en la lista', 'Toca Agregar · Arriba, a la derecha']);
    expect(installLead('ios18')).toBe('En iPhone · 3 toques');
  });

  it('sin versión conocida: busca Compartir, y «Ver más» si te sale', () => {
    expect(renglones('ios')).toEqual([
      'Busca Compartir · En la barra, en las tres líneas o en los tres puntos',
      'Toca Ver más · Si te sale',
      'Toca Agregar a Inicio · Baja un poco en la lista',
      'Toca Agregar · ',
    ]);
    expect(installLead('ios')).toBe('En iPhone · 4 toques');
  });

  it('iPad: Compartir arriba a la derecha', () => {
    expect(renglones('ipad')).toEqual(['Toca Compartir · Arriba, a la derecha', 'Toca Ver más · Si te sale', 'Toca Agregar a Inicio · Baja un poco en la lista', 'Toca Agregar · ']);
    expect(installLead('ipad')).toBe('En iPad · 4 toques');
  });

  it('cada paso trae su pedazo de pantalla; ninguno pide encender «Abrir como app web»', () => {
    for (const d of Object.keys(PASOS_IPHONE) as IphoneDevice[]) for (const p of PASOS_IPHONE[d]) expect(p.pedazo.tipo).toMatch(/^(circulos|menu|ver-mas|agregar)$/);
    expect(JSON.stringify(PASOS_IPHONE)).not.toMatch(/Abrir como app web|menú de la página|•••/);
  });

  it('si no le aparece, con el nombre que usa Apple; el de antes ya no sale', () => {
    expect(NO_APARECE).toEqual({
      pregunta: '¿No te aparece «Agregar a Inicio»?',
      titulo: 'Está al final de la lista',
      texto: 'Baja hasta el final y toca «Editar acciones». Ahí agrégala: desde entonces te aparece en la lista.',
    });
    expect(JSON.stringify([PASOS_IPHONE, ANDROID_STEPS, NO_APARECE])).not.toMatch(/pantalla de inicio/);
  });

  it('Android: tres toques, como estaban', () => {
    expect(ANDROID_STEPS.map((p) => `${p.verbo} ${p.que} · ${p.donde}`)).toEqual([
      'Toca los tres puntos · Arriba, a la derecha',
      'Elige Agregar a pantalla principal · En algunos teléfonos dice «Instalar app»',
      'Toca Instalar · Queda junto a tus otras apps',
    ]);
    expect(installLead('android')).toBe('En Android · 3 toques');
  });
});
```

  - En `describe('qué enseña /instalar')`, el caso «un iPad nuevo se anuncia como Mac: le sale el QR» se reemplaza por:

```ts
  it('el iPad: con el toque (navegador), sus pasos; sin saberlo (servidor), el QR; dentro de otra app, primero Safari', () => {
    expect(esIPad(IPAD, 5)).toBe(true);
    expect(esIPad(IPAD, 0)).toBe(false);
    expect(esIPad(MAC, 0)).toBe(false);
    expect(esIPad(IPAD_VIEJO, 0)).toBe(true);
    expect(esIPad(IPHONE, 5)).toBe(false);
    expect(instalarCaso(IPAD, false, 5)).toBe('ipad');
    expect(instalarCaso(IPAD, false)).toBe('computadora');
    expect(instalarCaso(IPAD_VIEJO, false)).toBe('ipad');
    expect(instalarCaso(CHROME_IPAD, false, 5)).toBe('otra-app');
    expect(instalarCaso(IPAD, true, 5)).toBe('ya');
    expect(instalarCaso(MAC, false, 0)).toBe('computadora');
  });
```

`P test tests/alumna-instalar.test.ts`: antes del paso 1, falla (no existen `PASOS_IPHONE` ni `esIPad`); después, en verde.

- [ ] **Paso 3: la pieza de los pasos.** En `src/components/alumna/reservar/pon-luma.tsx`:
  - Los import de arriba quedan:

```tsx
import { Check, ChevronDown, Ellipsis, EllipsisVertical, Share, SquarePlus, createLucideIcon, type LucideIcon } from 'lucide-react';
import { Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { estaInstalada } from '@/lib/alumna/instalada';
import { ANDROID_STEPS, NO_APARECE, PASOS_IPHONE, installDevice, installLead, type IconoSafari, type InstallDevice, type IphoneDevice, type Pedazo } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';
```

  - Se borran `MenuDeLaPagina`, `TresPuntos`, `ICONOS`, `loQueToca` y `pasosDe`. En su lugar:

```tsx
/** Las tres líneas de Safari 27 (`lineas` de mas-3e-l.js): dos largas y una corta, como en el iPhone del usuario. Lucide no la trae así. */
const TresLineas = createLucideIcon('tres-lineas', [
  ['path', { d: 'M3 6h18', key: 'l1' }],
  ['path', { d: 'M3 12h18', key: 'l2' }],
  ['path', { d: 'M3 18h12', key: 'l3' }],
]);

/** Los íconos de Android, en el orden de ANDROID_STEPS (src/lib/alumna/instalar.ts). */
const ICONOS_ANDROID: LucideIcon[] = [EllipsisVertical, SquarePlus, Check];

/** Un paso ya listo para pintarse con `PasosLista` (Android y «Desde otra app»). */
export type Paso = { que: ReactNode; donde: string; icon: LucideIcon };

/** Los pasos de Android, con lo que toca en negritas. */
export function pasosDeAndroid(): Paso[] {
  return ANDROID_STEPS.map((p, i) => ({
    que: (
      <>
        {p.verbo} <b className="font-medium">{p.que}</b>
      </>
    ),
    donde: p.donde,
    icon: ICONOS_ANDROID[i],
  }));
}

const ICONO_SAFARI: Record<IconoSafari | 'agregar', LucideIcon> = { lineas: TresLineas, puntos: Ellipsis, compartir: Share, agregar: SquarePlus };
/** La letra de lo que copia la pantalla del iPhone (`font: … system-ui, -apple-system, sans-serif`). */
const SISTEMA = 'font-[system-ui,-apple-system,sans-serif]';
/** Blanco con su línea fina, como los botones de Safari (`.gl-ped u`, `.gl-men`, `.gl-agr`). */
const PIEZA = 'bg-(--a-card) text-ink shadow-[0_0_0_1px_rgb(44_44_44/0.14)]';
const CIRCULO = cn('grid size-9 shrink-0 place-items-center rounded-full', PIEZA);

/** El ícono de 17 con trazo 1.9 (`.gl-pasos .gl-ped .ic`). */
function IconoPedazo({ n }: { n: IconoSafari | 'agregar' }) {
  const I = ICONO_SAFARI[n];
  return <I aria-hidden className="size-[17px] shrink-0" strokeWidth={1.9} />;
}

/** El pedazo de pantalla donde se toca (`.gl-ped`). Con la lista a 330 px o menos se va la palabra y queda el ícono. */
function PedazoDe({ p }: { p: Pedazo }) {
  switch (p.tipo) {
    case 'circulos':
      return (
        <span className="flex items-center gap-1.5 text-sm text-(--a-txt2)">
          {p.iconos.map((n, i) => (
            <Fragment key={n}>
              {i > 0 ? <em className="not-italic">o</em> : null}
              <span className={CIRCULO}>
                <IconoPedazo n={n} />
              </span>
            </Fragment>
          ))}
        </span>
      );
    case 'menu':
      return (
        <span className={cn('flex h-9 items-center gap-[7px] rounded-[10px] px-2.5 text-xs leading-none font-normal', PIEZA, SISTEMA, '@max-[330px]:w-9 @max-[330px]:justify-center @max-[330px]:px-0')}>
          <IconoPedazo n={p.icono} />
          <em className="whitespace-nowrap not-italic @max-[330px]:hidden">{p.texto}</em>
        </span>
      );
    case 'ver-mas':
      return (
        <span className={cn('flex flex-col items-center gap-[3px] text-[11px] leading-none text-ink', SISTEMA)}>
          <span className={cn(CIRCULO, 'size-[30px] @max-[330px]:size-9')}>
            <ChevronDown aria-hidden className="size-[17px] shrink-0" strokeWidth={1.9} />
          </span>
          <em className="whitespace-nowrap not-italic @max-[330px]:hidden">Ver más</em>
        </span>
      );
    case 'agregar':
      return <span className={cn('flex h-9 items-center rounded-[18px] px-4 text-xs leading-none font-semibold', PIEZA, SISTEMA)}>Agregar</span>;
  }
}

/**
 * Los pasos de iPhone y iPad (`.gl-pasos` de la crítica 1): cada uno con su número, lo que hace (lo que toca en negritas y
 * sin partirse), dónde está y, a la derecha, el pedazo de pantalla donde se toca. La lista es contenedor: a 330 px o
 * menos (la hoja a 360) los renglones se juntan y el pedazo queda en su ícono. `junto`: en la hoja (`.gl-pon`), 56 y 6.
 * El pedazo no se lee (`aria-hidden`): repite lo que dice el paso.
 */
export function PasosIphone({ device, junto = false }: { device: IphoneDevice; junto?: boolean }) {
  return (
    // `role="list"`: sin los números del navegador, VoiceOver deja de decir que es una lista.
    <ol role="list" className="@container flex shrink-0 flex-col">
      {PASOS_IPHONE[device].map((p, i) => (
        <li
          key={i}
          className={cn(
            'flex items-center gap-3 not-first:border-t not-first:border-(--a-hair)',
            junto ? 'min-h-14 py-1.5' : 'min-h-[60px] py-2',
            '@max-[330px]:min-h-12 @max-[330px]:py-1',
          )}
        >
          <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
            {i + 1}
          </i>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="[&_b]:font-medium [&_b]:whitespace-nowrap">
              {p.que.map((x, j) => (typeof x === 'string' ? <Fragment key={j}>{x}</Fragment> : <b key={j}>{x.b}</b>))}
            </span>
            {p.donde ? <span className="text-sm leading-[1.45] text-balance text-(--a-txt2)">{p.donde}</span> : null}
          </span>
          {/* Un `div` (no `span`): las pruebas quitan lo que va en `aria-hidden` hasta su cierre, y aquí no hay otro `div` dentro. */}
          <div aria-hidden className="flex shrink-0 flex-col items-end">
            <PedazoDe p={p.pedazo} />
          </div>
        </li>
      ))}
    </ol>
  );
}
```

  - En `PonLumaSheet`, la lista pasa a `{device === 'android' ? <PasosLista junto pasos={pasosDeAndroid()} /> : <PasosIphone junto device={device} />}`. Lo demás de la hoja (cabeza, «¿No te aparece…?», «Entendido» pegado abajo) no cambia. Su comentario: «"En iPhone · 5 toques" es su único renglón de apoyo; a 360 × 740 llega al tope de 85 % y lo de dentro rueda».
  - `useInstallDevice`, `PasosLista`, `AYUDA_ABIERTA` y `NoAparece` se quedan como están.

- [ ] **Paso 4: la página, con iPad.** En `src/components/alumna/instalar/instalar-vista.tsx`:
  - Import: `import { AYUDA_ABIERTA, NoAparece, PasosIphone, PasosLista, pasosDeAndroid, type Paso } from '@/components/alumna/reservar/pon-luma';` y `import { EVENTO_INSTALABLE, installLead, instalarCaso, type InstalarCaso, type IphoneDevice } from '@/lib/alumna/instalar';`.
  - `useCaso`: el valor del navegador pasa a `instalarCaso(navigator.userAgent, estaInstalada() || w().__lumaInstalada === true, navigator.maxTouchPoints)`. Su comentario suma: «y el iPad, que el servidor no distingue de una Mac (aquí sí: su pantalla se toca)».
  - `EnIPhone({ device, liga }: { device: IphoneDevice; liga: string })` pinta `<PasosIphone device={device} />` en lugar de `<PasosLista pasos={pasosDe(device)} />`.
  - `AndroidPasos` pinta `<PasosLista pasos={pasosDeAndroid()} />`.
  - El `<main>` suma, al final de su `className`, `min-[600px]:max-lg:max-w-[512px] min-[600px]:max-lg:px-0` (iPad a 768: contenido de 512 a 128 de la orilla, `l-ipa-768`).
  - En `src/app/alumna/instalar/page.tsx`, el `<header>` suma `min-[600px]:max-lg:max-w-[512px] min-[600px]:max-lg:px-0` (la marca alineada con el contenido en tableta). Antes de dejarlo, se mide la foto `l-ipa-768.png` (marca a 128, arriba a 22 aprox.): si no coincide, se corrige con lo que dé la foto y se anota. Ver «Choques», 9.
  - El texto de ayuda de la página sigue igual («¿La abriste desde otra app? Ábrela en Safari.», «Copiar la liga»): así está en `l-ipa-768`.

- [ ] **Paso 5: la prueba de la pieza, al día.** `tests/alumna-pon-luma.test.tsx` queda:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InstalarVista } from '@/components/alumna/instalar/instalar-vista';
import { PasosIphone, PasosLista, pasosDeAndroid } from '@/components/alumna/reservar/pon-luma';
import type { IphoneDevice } from '@/lib/alumna/instalar';

const html = (d: IphoneDevice, junto = false) => renderToStaticMarkup(<PasosIphone device={d} junto={junto} />);
/** Lo que dice el lector de pantalla: sin lo que va en `aria-hidden` y sin etiquetas. */
const leido = (h: string) => h.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/g, '').replace(/<\/li>/g, '|').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').split('|').map((t) => t.trim()).filter(Boolean);

describe('los pasos de iPhone, para el lector de pantalla', () => {
  it('se lee lo que hace y dónde; el pedazo de pantalla no se lee', () => {
    expect(leido(html('ios27'))).toEqual([
      'Toca las tres líneas o Compartir El que veas en la barra',
      'Elige Compartir Si ya lo tocaste, sigue al 3',
      'Toca Ver más El último círculo, abajo',
      'Toca Agregar a Inicio Baja un poco en la lista',
      'Toca Agregar',
    ]);
    expect(leido(html('ios26'))[0]).toBe('Toca los tres puntos o Compartir El que veas en la barra');
    expect(leido(html('ipad'))[0]).toBe('Toca Compartir Arriba, a la derecha');
  });

  it('el paso 1 de iOS 26 y 27 enseña dos círculos; los íconos van de 17 con trazo 1.9', () => {
    for (const d of ['ios27', 'ios26'] as const) expect(html(d).split('</li>')[0].match(/<svg/g)).toHaveLength(2);
    for (const s of html('ios27').match(/<svg[^>]*>/g) ?? []) expect(s).toContain('stroke-width="1.9"');
    expect(html('ios27')).toContain('Ver más');
    expect(html('ios27')).toContain('Agregar a Inicio');
  });

  it('es una lista y es contenedor (a 330 o menos se va la palabra del pedazo)', () => {
    expect(html('ios27')).toMatch(/^<ol role="list" class="@container/);
    expect(html('ios27')).toContain('@max-[330px]:hidden');
  });

  it('en la hoja, los renglones más juntos (56 y 6)', () => {
    expect(html('ios27', true)).toContain('min-h-14 py-1.5');
    expect(html('ios27')).toContain('min-h-[60px] py-2');
  });

  it('Android sigue con sus íconos de trazo 2', () => {
    const h = renderToStaticMarkup(<PasosLista pasos={pasosDeAndroid()} />);
    expect(leido(h)[0]).toBe('Toca los tres puntos Arriba, a la derecha');
    for (const s of h.match(/<svg[^>]*>/g) ?? []) expect(s).toContain('stroke-width="2"');
  });
});

describe('/instalar en iPhone e iPad', () => {
  const vista = (inicial: Parameters<typeof InstalarVista>[0]['inicial']) => renderToStaticMarkup(<InstalarVista inicial={inicial} liga="https://prueba.mx/instalar" host="prueba.mx" qr="" />);

  it('los pasos dicen «¿La abriste desde otra app? Ábrela en Safari.» con «Copiar la liga», sin Instagram; desde otra app sigue «Primero ábrela en Safari»', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios', 'ipad'] as const) {
      expect(vista(d)).toMatch(/¿La abriste desde otra app\? Ábrela en Safari\.<\/p>.*Copiar la liga/);
      expect(vista(d)).not.toContain('Instagram');
    }
    expect(vista('otra-app')).toContain('Primero ábrela en Safari');
  });

  it('el iPad dice «En iPad · 4 toques»', () => {
    expect(vista('ipad')).toContain('En iPad · 4 toques');
  });

  it('«Ábrela desde tu inicio. Te pedirá entrar una vez.» va en dos frases que no se parten', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios', 'ipad'] as const) {
      expect(vista(d)).toContain('<span class="inline-block">Ábrela desde tu inicio.</span> <span class="inline-block">Te pedirá entrar una vez.</span>');
    }
  });
});
```

`P test tests/alumna-pon-luma.test.tsx tests/alumna-instalar.test.ts` en verde. Después `P exec tsc --noEmit -p .` y `P lint` en verde (si `tsc` señala otro uso de `pasosDe` o `INSTALL_STEPS`, se cambia por `pasosDeAndroid()` o `PASOS_IPHONE`; hoy no hay otro).

- [ ] **Paso 6: las pruebas de navegador que cambian.**
  - `tests/e2e/paginas-comun.ts`: suma `export const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';` con el comentario «iPad con iPadOS 13 o más: se anuncia como Mac (su pantalla se toca: `maxTouchPoints`)».
  - `tests/e2e/instalar.alumna.ts`, «iPhone con Safari» (`IPHONE` es Safari 26): el nombre pasa a «cinco toques con los textos de iOS 26…»; `'En iPhone · 4 toques'` → `'En iPhone · 5 toques'`; la lista → `['Toca los tres puntos o Compartir', 'Elige Compartir', 'Toca Ver más', 'Toca Agregar a Inicio', 'Toca Agregar']`; `await expect(page.getByText('Deja encendido «Abrir como app web»')).toBeVisible();` → `await expect(page.getByText('Abrir como app web')).toHaveCount(0);`.
  - El `for` de Safari 27 y 18: el de 27 pasa a `toques: ['Toca las tres líneas o Compartir', 'Elige Compartir', 'Toca Ver más', 'Toca Agregar a Inicio', 'Toca Agregar']` y `await expect(page.getByText('Abrir como app web')).toHaveCount(0);` para los dos (ya no depende de `safari`).
  - Nuevo, al final del archivo (suma `IPAD` al import de `./paginas-comun`):

```ts
test.describe('iPad con Safari (se anuncia como Mac)', () => {
  test.use({ userAgent: IPAD, viewport: { width: 768, height: 1024 }, isMobile: false, hasTouch: true });

  test('sus cuatro toques, no el QR de la computadora', async ({ page }, info) => {
    test.skip(info.project.name === 'alumna-computadora', 'Con una vez basta: el ancho lo fija la prueba');
    await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    await visit(page, '/instalar');
    await expect(page.getByText('En iPad · 4 toques')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toContainText(['Toca Compartir', 'Toca Ver más', 'Toca Agregar a Inicio', 'Toca Agregar']);
    await expect(page.locator('[data-qr]')).toHaveCount(0);
    await revisarAccesibilidad(page);
  });
});
```

  - `tests/e2e/reservar.alumna.ts`, `ponLumaEnIPhone`: los casos cambian así (el alto cerrado ahora depende del ancho):

```ts
  const casos = [
    { ua: IPHONE_27, toques: 5, cerrada: { 360: 629, 390: 653, 768: TABLETA_27 }, primero: 'Toca las tres líneas o Compartir' },
    { ua: IPHONE, toques: 5, cerrada: { 360: 629, 390: 653, 768: TABLETA_26 }, primero: 'Toca los tres puntos o Compartir' },
    { ua: IPHONE_SIN_VERSION, toques: 4, cerrada: { 360: SIN_360, 390: 657, 768: TABLETA_SIN }, primero: 'Busca Compartir' },
    { ua: IPHONE_18, toques: 3, cerrada: { 360: IOS18_360, 390: IOS18_390, 768: TABLETA_18 }, primero: 'Toca Compartir' },
  ];
```

  Los nombres en mayúsculas son constantes del archivo que se escriben **con lo que mide la corrida** (con un decimal, como las de hoy) y se anotan en el estado para Fable: el dibujo da solo 653 y 657 a 390 y 629 a 360 con 5 toques; la tableta y la hoja abierta no están dibujadas. `c.abierta` se quita: con la ayuda abierta se mide que **la hoja rueda si y solo si llegó a su tope** (`expect(await rueda()).toBe((await caja()).height >= ALTO[w] * (w === 768 ? 0.9 : 0.85) - 0.5)`) y que «Entendido» sigue a la vista. Con la ayuda cerrada: `await altoCerca(c.cerrada[w])` y `expect(await rueda()).toBe(w === 360 && c.toques === 5)` (a 360 con 5 toques ya rueda de 24 a 28 px, `DIBUJO-l` §3). Lo demás del ayudante (sin ✕, un renglón de apoyo, ventana de 520 en tableta) no cambia.

- [ ] **Paso 7: comprobación visual.** `P exec tsc --noEmit -p .` y `P lint` en verde. `tests/e2e/zz-fotos-critica-t7.alumna.ts` (provisional) saca:
  - la página `/instalar` (sin sesión) con `IPHONE_27`, `IPHONE` (26), `IPHONE_18`, `IPHONE_27.replace('Version/27.0', 'Version/22.0')` (no se sabe) e `INSTAGRAM` (otra app), a 390 × 844 y 360 × 740: `test-results/zz-critica/t7/<ancho>-ins-<caso>.png`;
  - la hoja: Reserva hecha con la sesión de la alumna que reservó y el toque a «Pon LÜMA en tu inicio», como lo hace `ponLumaEnIPhone` en `reservar.alumna.ts`, con `IPHONE_27`, a 390 × 844 y 360 × 740, con la ayuda cerrada: `<ancho>-pon-ios27.png`;
  - iPad: `IPAD`, 768 × 1024, `hasTouch`, `maxTouchPoints` 5 (como el paso 6): `768-ipa.png`.

  `P fotos zz-fotos-critica-t7.alumna.ts --puerto 3172`. Se compara cada una con `l-ins-390.png`, `l-ins-390-26.png`, `l-ins-390-18.png`, `l-ins-390-ns.png`, `l-ins-390-otra.png`, `l-ins-360.png`, `l-pon-390.png`, `l-pon-360.png` y `l-ipa-768.png`, y se miden con `boundingBox()` los valores de la tabla: alto de cada renglón (60 / 56 / 48), círculos de 36, «Ver más» de 30, «Agregar» de 36, ícono de 17, alto de la hoja (653 a 390; 629 a 360 y su `scrollHeight - clientHeight` entre 24 y 28), y en iPad la marca y el contenido a 128 con 512 de ancho. Toda diferencia se corrige o se anota para enseñarla. Se borra el `zz-*`.

- [ ] **Paso 8: las corridas de lo tocado.** `$env:E2E_PORT='3172'; P test:e2e tests/e2e/instalar.alumna.ts` y `$env:E2E_PORT='3172'; P test:e2e tests/e2e/reservar.alumna.ts --grep "Pon LÜMA"` (con 6 GB libres, una a la vez en este worktree), en verde. Los números medidos del paso 6 quedan escritos.

- [ ] **Paso 9: commit.**

```
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna add src/lib/alumna/instalar.ts src/components/alumna/reservar/pon-luma.tsx src/components/alumna/instalar/instalar-vista.tsx src/app/alumna/instalar/page.tsx tests/alumna-instalar.test.ts tests/alumna-pon-luma.test.tsx tests/e2e/instalar.alumna.ts tests/e2e/paginas-comun.ts tests/e2e/reservar.alumna.ts
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna commit -m "Pon LÜMA en tu inicio: cada paso con lo que se toca, «Ver más» en iOS 26 y 27, los dos íconos en el paso 1, pasos de iOS 18, de versión desconocida y de iPad (C5)"
```

---

## T8 · Los avisos al abrir LÜMA desde su inicio (Opus, high · tanda 2)

**Archivos:** nuevos `src/lib/alumna/avisos-al-abrir.ts` (puro), `src/lib/alumna/ejemplo-aviso.ts` (servidor), `src/components/alumna/avisos/avisos-al-abrir.tsx`, `tests/alumna-avisos-al-abrir.test.ts`; cambian `src/app/alumna/_acciones/avisos.ts` (una acción), `src/components/alumna/reservar/te-recordamos.tsx` (saca la tarjeta del ejemplo, sin cambio que se vea), `src/components/alumna/reservar/visto.ts`, `src/components/alumna/aviso-listo.tsx` (el ícono del aviso), `src/components/alumna/aviso-tras-textos.tsx` (exporta `columnaVisible`), `src/app/alumna/(app)/layout.tsx`. Provisional: `tests/e2e/zz-fotos-critica-t8.alumna.ts`.

**Dibujo:** grupo 7 de `DIBUJO-l` (`l-avs` a 390, 360 y 768) y §4 «Avisos»; textos §6 «Avisos». En `mas-3e-l.js`, `PINTA.glavs` (renglones 316 a 323) y `cabL`, `botL` (53 a 56). CSS: `mas-3e-l.css` renglones 3 (el ícono del botón), 6 a 8 (cabeza y hueco de la ✕). Fotos: `l-avs-390.png`, `l-avs-390-pide.png`, `l-avs-390-si.png`, `l-avs-390-no.png`, `l-avs-360.png`, `l-avs-768.png`, `l-avs-768-no.png`.

**Valores que se miden:**

| Pieza | Valor |
|---|---|
| Hoja | **351** de alto a 390 × 844 (41.6 %) y a 360 × 740 (47.4 %); un renglón de apoyo («3 horas antes, y si algo cambia.»); en tableta, ventana de 520 al centro |
| Cabeza | etiqueta «LÜMA YA ESTÁ EN TU INICIO» (`ET`), título «¿Te recordamos tus clases?» 24 px; ✕ en el renglón de la etiqueta y el título |
| Mientras el iPhone pregunta | sin ✕; **su hueco se guarda**: el título no cambia de ancho ni de renglones (se mide el ancho del título con y sin ✕); «Sí, avísame» ocupado (`aria-busy`, girando) |
| Tarjeta del ejemplo | la de Reserva hecha en celular: radio 24, 16 de relleno, 12 entre ícono y texto; «LÜMA» 16/24 500 y a la derecha **«ejemplo»** 14 gris; el texto 14/21 gris |
| «Sí, avísame» | a todo el ancho, la campana de **20 con trazo 1.5** (`.ln.gl .hoja .btn .ic`), 16 de aire sobre él (sin el pie de 12 de más) |
| El aviso al contestar | arriba y al centro, la pieza de «Listo» (`AvisoListo`): con palomita «Listo: te avisamos 3 horas antes.»; con **campana** «Sin avisos. Préndelos en Cuenta, Avisos.» (una frase por renglón en celular) |

- [ ] **Paso 1: lo que decide si sale, puro, con su prueba que falla.** Crear `tests/alumna-avisos-al-abrir.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { avisoTrasPermiso, avisosAlAbrir, horasDe, type AlAbrir } from '@/lib/alumna/avisos-al-abrir';

const BASE: AlAbrir = { instalada: true, permiso: 'default', yaPreguntado: false, computadora: false, otraHoja: false, espero: null, hoy: '2026-12-15' };

describe('«¿Te recordamos tus clases?» al abrir desde el inicio (C10)', () => {
  it('la primera vez que la abre instalada, sin haber reservado: pregunta', () => {
    expect(avisosAlAbrir(BASE)).toBe('preguntar');
  });

  it('no sale si no está instalada, en computadora, si ya se le preguntó o si el permiso ya está dado o negado', () => {
    expect(avisosAlAbrir({ ...BASE, instalada: false })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, computadora: true })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, yaPreguntado: true })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, permiso: 'granted' })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, permiso: 'denied' })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, permiso: null })).toBe('nada');
  });

  it('si ese día sale otra hoja (el regalo, la meta, el lugar liberado), espera a otro día', () => {
    expect(avisosAlAbrir({ ...BASE, otraHoja: true })).toBe('esperar');
    expect(avisosAlAbrir({ ...BASE, espero: '2026-12-15' })).toBe('nada');
    expect(avisosAlAbrir({ ...BASE, espero: '2026-12-14' })).toBe('preguntar');
  });

  it('lo que dice al contestar', () => {
    expect(avisoTrasPermiso('granted', horasDe(3))).toBe('Listo: te avisamos 3 horas antes.');
    expect(avisoTrasPermiso('granted', horasDe(1))).toBe('Listo: te avisamos 1 hora antes.');
    expect(avisoTrasPermiso('denied', horasDe(3))).toBe('Sin avisos. Préndelos en Cuenta, Avisos.');
    expect(avisoTrasPermiso('default', horasDe(3))).toBe('Sin avisos. Préndelos en Cuenta, Avisos.');
    expect(avisoTrasPermiso('no-disponible', horasDe(3))).toBeNull();
  });
});
```

`P test tests/alumna-avisos-al-abrir.test.ts` falla (no existe el módulo).

- [ ] **Paso 2: el módulo puro.** Crear `src/lib/alumna/avisos-al-abrir.ts`:

```ts
/**
 * «¿Te recordamos tus clases?» al abrir LÜMA desde su inicio (C10 de la crítica 1, `l-avs` de `DIBUJO-l`): sale una sola
 * vez, la primera vez que la abre instalada, aunque no haya reservado. El iPhone solo deja pedir el permiso con la app
 * instalada y tras un toque: por eso la hoja y su botón. Si al abrir sale otra hoja (el lugar que se liberó, la meta o el
 * regalo), los avisos esperan a otro día (`DIBUJO-l` §4). En computadora no sale: no está dibujada ahí.
 */
export type AlAbrir = {
  instalada: boolean;
  /** `Notification.permission`, o null si el navegador no tiene avisos. */
  permiso: NotificationPermission | null;
  /** Ya se le preguntó en este aparato, aquí o en Reserva hecha (la misma marca, `visto('recordatorio')`). */
  yaPreguntado: boolean;
  computadora: boolean;
  /** Al abrir sale otra hoja. */
  otraHoja: boolean;
  /** El día de Cancún en que otra hoja la hizo esperar, o null. */
  espero: string | null;
  hoy: string;
};

export type QuePasaAlAbrir = 'preguntar' | 'esperar' | 'nada';

export function avisosAlAbrir(a: AlAbrir): QuePasaAlAbrir {
  if (!a.instalada || a.computadora || a.permiso !== 'default' || a.yaPreguntado) return 'nada';
  if (a.otraHoja) return 'esperar';
  return a.espero === a.hoy ? 'nada' : 'preguntar';
}

/** «3 horas», «1 hora»: las del recordatorio (ajuste del estudio). */
export const horasDe = (n: number) => `${n} ${n === 1 ? 'hora' : 'horas'}`;

/**
 * El aviso al contestar la pregunta del iPhone (`DIBUJO-l` §6). Si la cierra sin contestar, como si dijera que no. Sin avisos
 * en el navegador, nada.
 */
export function avisoTrasPermiso(permiso: NotificationPermission | 'no-disponible', horas: string): string | null {
  if (permiso === 'granted') return `Listo: te avisamos ${horas} antes.`;
  if (permiso === 'denied' || permiso === 'default') return 'Sin avisos. Préndelos en Cuenta, Avisos.';
  return null;
}
```

`P test tests/alumna-avisos-al-abrir.test.ts` en verde.

- [ ] **Paso 3: lo que se lee en el servidor.** Antes, leer en `node_modules/next/dist/docs/` la guía de acciones de servidor (lo pide `AGENTS.md`). Crear `src/lib/alumna/ejemplo-aviso.ts`:

```ts
import 'server-only';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { coachViews } from '@/lib/alumna/horario';
import { laOLas, studioTime, timeLabel } from '@/lib/booking/time';

/**
 * El aviso de ejemplo de «¿Te recordamos tus clases?» al abrir desde el inicio, cuando todavía no reserva: con la hora y la
 * coach de la siguiente clase del estudio y el reformer del dibujo («Reformer 3»). Lleva «ejemplo» a la derecha: nadie
 * cree que ya tiene clase. Sin clases programadas, el del dibujo sin coach. VER «Choques y preguntas», 5.
 */
export async function ejemploDeAviso(db: DbOrTx, now: Date): Promise<string> {
  const [c] = await db
    .select({ startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt))
    .limit(1);
  if (!c) return 'Tu clase es hoy a las 6:00 PM. Reformer 3.';
  const [coach] = await coachViews(db, [c.coachId]);
  const time = studioTime(c.startsAt);
  return `Tu clase es hoy a ${laOLas(time)} ${timeLabel(time)}${coach ? ` con ${coach.short}` : ''}. Reformer 3.`;
}
```

En `src/app/alumna/_acciones/avisos.ts`, sumar los import `import { ejemploDeAviso } from '@/lib/alumna/ejemplo-aviso';`, `import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';`, `import { getBookingRules } from '@/lib/booking/rules';` y, al final:

```ts
/**
 * Lo que pinta «¿Te recordamos tus clases?» al abrir desde el inicio (C10): las horas del recordatorio, el aviso de ejemplo y
 * el ícono elegido en Ajustes. Solo se pide cuando la hoja va a salir (no en cada carga del armazón).
 */
export async function avisosAlAbrirAction(): Promise<ActionResult<{ horas: number; ejemplo: string; icono: string }>> {
  return runAlumnaAction(async () => {
    const now = new Date();
    const [rules, ejemplo, icono] = await Promise.all([getBookingRules(db), ejemploDeAviso(db, now), iconoParaServir(db)]);
    return { horas: rules.recordatorioHoras, ejemplo, icono: archivosIcono(icono).apple };
  });
}
```

- [ ] **Paso 4: las piezas que se comparten.**
  - `src/components/alumna/reservar/visto.ts`, al final:

```ts
const ESPERA_AVISOS = 'luma-alumna-avisos-espera';

/** El día (de Cancún) en que otra hoja al abrir hizo esperar a «¿Te recordamos tus clases?», o null. */
export function esperoAvisos(): string | null {
  try {
    return localStorage.getItem(ESPERA_AVISOS);
  } catch {
    return null;
  }
}

/** Ese día los avisos esperan: el regalo (o la meta, o el lugar liberado) va primero y los avisos otro día (`DIBUJO-l` §4). */
export function marcarEsperaAvisos(hoy: string): void {
  try {
    localStorage.setItem(ESPERA_AVISOS, hoy);
  } catch {
    // Sin almacenamiento: puede salir el mismo día, después de la otra hoja.
  }
}
```

  - `src/components/alumna/reservar/te-recordamos.tsx`: la tarjeta de celular (renglones 96 a 104) se saca a una pieza exportada, sin cambiar nada de lo que se ve, y en `TeRecordamos` queda `<TarjetaEjemplo icono={icono} texto={hecha.ejemplo} etiqueta="ahora" />`:

```tsx
/**
 * El aviso de ejemplo en celular y tableta (`.tj.noti`): el ícono, «LÜMA» y a la derecha `etiqueta` («ahora» en Reserva
 * hecha; «ejemplo» al abrir desde el inicio, `l-avs`, para que nadie crea que ya tiene clase).
 */
export function TarjetaEjemplo({ icono, texto, etiqueta }: { icono: string; texto: string; etiqueta: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <IconoApp src={icono} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm leading-[21px] text-(--a-txt2)">
        <b className="flex justify-between gap-2 text-base leading-6 font-medium text-ink">
          LÜMA<i className="text-sm font-normal text-(--a-txt2) not-italic">{etiqueta}</i>
        </b>
        {texto}
      </span>
    </div>
  );
}
```

  `P test tests/te-recordamos.test.tsx` sigue en verde sin tocarla.
  - `src/components/alumna/aviso-listo.tsx`: `Aviso` suma `/** El ícono, si no es la palomita (la campana de «Sin avisos…», `l-avs-*-no`). */ icono?: LucideIcon;` (import `type LucideIcon` de `lucide-react`). En `Tarjeta`, `const Icono = aviso.icono ?? Check;` y el `<Check …/>` pasa a `<Icono …/>` con las mismas clases. Los avisos de hoy no mandan `icono`: no cambia nada que se vea.
  - `src/components/alumna/aviso-tras-textos.tsx`: `function columnaVisible()` pasa a `export function columnaVisible()`; nada más.

- [ ] **Paso 5: la hoja.** Crear `src/components/alumna/avisos/avisos-al-abrir.tsx`:

```tsx
'use client';

import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { avisosAlAbrirAction } from '@/app/alumna/_acciones/avisos';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { columnaVisible } from '@/components/alumna/aviso-tras-textos';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { pedirPermisoDeAvisos } from '@/components/alumna/reservar/permiso-avisos';
import { TarjetaEjemplo } from '@/components/alumna/reservar/te-recordamos';
import { esperoAvisos, marcarEsperaAvisos, marcarVisto, visto } from '@/components/alumna/reservar/visto';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { avisoTrasPermiso, avisosAlAbrir, horasDe } from '@/lib/alumna/avisos-al-abrir';
import { estaInstalada } from '@/lib/alumna/instalada';
import { studioDate } from '@/lib/booking/time';
import { useDesktop } from '@/lib/use-desktop';

type Datos = { horas: number; ejemplo: string; icono: string };

/**
 * «¿Te recordamos tus clases?» la primera vez que abre LÜMA desde su inicio, aunque no haya reservado (C10; `l-avs`). Con ✕
 * y sin «Ahora no» (D-69: no se pierde nada). Mientras el iPhone pregunta, la ✕ se va y su hueco se guarda (el título no
 * brinca); se sigue bajando deslizando. Sale una vez por aparato: se anota al salir, con la misma marca que Reserva hecha
 * (así esa ya no pregunta). `otraHoja`: al abrir sale otra (el lugar liberado, la meta o el regalo): espera a otro día.
 * Al contestar, el aviso de «Listo» arriba de la columna, como `AvisoTrasTextos`.
 */
export function AvisosAlAbrir({ otraHoja }: { otraHoja: boolean }) {
  const desktop = useDesktop();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [open, setOpen] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [columna, setColumna] = useState<Element | null>(null);
  const salio = useRef(false);

  useEffect(() => {
    if (desktop === null || salio.current) return;
    const hoy = studioDate(new Date());
    const que = avisosAlAbrir({
      instalada: estaInstalada(),
      permiso: 'Notification' in window ? Notification.permission : null,
      yaPreguntado: visto('recordatorio'),
      computadora: desktop,
      otraHoja,
      espero: esperoAvisos(),
      hoy,
    });
    if (que === 'esperar') marcarEsperaAvisos(hoy);
    if (que !== 'preguntar') return;
    salio.current = true;
    let vivo = true;
    void avisosAlAbrirAction()
      .then((r) => {
        if (!vivo || !r.ok) return;
        // Una sola vez por aparato: se anota al salir, aunque cierre la app con la hoja abierta.
        marcarVisto('recordatorio');
        setDatos(r.data);
        setOpen(true);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [desktop, otraHoja]);

  const si = async () => {
    setPidiendo(true);
    const permiso = await pedirPermisoDeAvisos();
    setPidiendo(false);
    setOpen(false);
    const texto = datos ? avisoTrasPermiso(permiso, horasDe(datos.horas)) : null;
    if (!texto) return;
    setColumna(columnaVisible());
    // Un cuadro después: el contenedor (`role="status"`) ya está en la columna cuando llega el texto.
    requestAnimationFrame(() => setAviso({ texto, n: Date.now(), icono: permiso === 'granted' ? undefined : Bell }));
  };

  const nodo = <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />;
  return (
    <>
      {datos ? (
        <ASheet open={open} onClose={() => setOpen(false)}>
          <ASheetHeader
            compact
            sinCerrar={pidiendo}
            // El hueco de la ✕ (44 en celular y tableta, 40 en computadora, más los 16 de aire): el título no cambia de ancho.
            className={pidiendo ? 'pr-[60px] lg:pr-14' : undefined}
            step={<p className={ET}>LÜMA ya está en tu inicio</p>}
            title="¿Te recordamos tus clases?"
            lead={`${horasDe(datos.horas)} antes, y si algo cambia.`}
          />
          <TarjetaEjemplo icono={datos.icono} texto={datos.ejemplo} etiqueta="ejemplo" />
          {/* El botón va suelto, a 16 del ejemplo (`botL` del dibujo, sin el pie de 12 de más). Campana de 20 con trazo 1.5. */}
          <AButton block loading={pidiendo} onClick={si} className="shrink-0">
            <Bell aria-hidden strokeWidth={1.5} />
            Sí, avísame
          </AButton>
        </ASheet>
      ) : null}
      {columna?.isConnected ? createPortal(nodo, columna) : nodo}
    </>
  );
}
```

  Si al medir (paso 7) el hueco de 60 no deja el título igual, se toma el ancho real de la ✕ de `ASheetHeader` (`size-11 lg:size-10` más su `gap-4`) y se anota. `sheet.tsx` **no se toca** (es de `reservas-acceso`).

- [ ] **Paso 6: dónde se monta.** En `src/app/alumna/(app)/layout.tsx`, import `import { AvisosAlAbrir } from '@/components/alumna/avisos/avisos-al-abrir';`. Antes del `return`: `const oferta = metaEspera(ofertas, now.getTime());` y la lectura de la meta pasa a usarlo (`const meta = oferta ? null : await pendingGoal(…)`, igual que hoy). Dentro de `AlumnaShell`, después de `MetaLograda`:

```tsx
            {/* «¿Te recordamos tus clases?» la primera vez que la abre desde su inicio (C10). Si sale otra hoja, otro día. */}
            <AvisosAlAbrir otraHoja={oferta || !!meta} />
```

  (La T17 suma el regalo a `otraHoja`.) El flujo de Reserva hecha (`hecha.tsx`, `TeRecordamos`) no cambia: sigue preguntando en computadora y en Android sin instalar; en un iPhone instalado ya no pregunta porque la marca quedó puesta al abrir. Ver «Choques», 7.

- [ ] **Paso 7: comprobación visual.** `P exec tsc --noEmit -p .` y `P lint` en verde. `tests/e2e/zz-fotos-critica-t8.alumna.ts` (provisional): la escena del dibujo es el Horario de quien todavía no reserva, con su paquete de 8 (`cap2e-ninguno-cel@prueba.mx`, sin reservas ni ofertas). Cada estado en una página nueva (`browser.newPage` con `userAgent: IPHONE_27`), entrando con el código como `como()` de `capturas-2e-avisos.alumna.ts`, y **antes de entrar**:

```ts
await page.addInitScript((p) => {
  Object.defineProperty(navigator, 'standalone', { value: true });
  Notification.requestPermission = p === 'pide' ? () => new Promise<NotificationPermission>(() => {}) : async () => p as NotificationPermission;
}, estado); // 'pide' | 'granted' | 'denied'
```

  Estados y anchos: al abrir (390 × 844, 360 × 740, 768 × 1024), tocó «Sí, avísame» con el iPhone preguntando (390; la pregunta es del sistema y no sale en la foto: se compara el hueco de la ✕ y el botón ocupado), aceptó (390) y no quiso (390 y 768). Fotos a `test-results/zz-critica/t8/<ancho>-<estado>.png`. `P fotos zz-fotos-critica-t8.alumna.ts --puerto 3172`. Se compara con `l-avs-390.png`, `-pide`, `-si`, `-no`, `l-avs-360.png`, `l-avs-768.png`, `l-avs-768-no.png` y se miden: alto de la hoja (351 a 390 y a 360), ventana de 520 centrada a 768, el ancho y la altura del título con ✕ y mientras pregunta (iguales), la campana del botón (20), «ejemplo» a la derecha, 16 entre el ejemplo y el botón, el aviso arriba con su ícono (palomita o campana). Toda diferencia se corrige o se anota. Se borra el `zz-*`.

- [ ] **Paso 8: lo que ya existe sigue igual.** `P test tests/te-recordamos.test.tsx tests/alumna-avisos-al-abrir.test.ts` en verde y `$env:E2E_PORT='3172'; P test:e2e tests/e2e/reservar.alumna.ts --grep "Te recordamos"` en verde (el flujo de Reserva hecha no cambió: sus pestañas no están instaladas).

- [ ] **Paso 9: commit.**

```
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna add src/lib/alumna/avisos-al-abrir.ts src/lib/alumna/ejemplo-aviso.ts src/components/alumna/avisos/avisos-al-abrir.tsx tests/alumna-avisos-al-abrir.test.ts src/app/alumna/_acciones/avisos.ts src/components/alumna/reservar/te-recordamos.tsx src/components/alumna/reservar/visto.ts src/components/alumna/aviso-listo.tsx src/components/alumna/aviso-tras-textos.tsx "src/app/alumna/(app)/layout.tsx"
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna commit -m "Avisos: «¿Te recordamos tus clases?» la primera vez que abre LÜMA desde su inicio, sin esperar a que reserve; si sale otra hoja, otro día (C10)"
```

---

## T9 · Fuera «Reserva confirmada» y «Cambiaste tu reserva» de la campana (Sonnet, medium · tanda 1)

Solo servidor y pruebas: no se ve nada nuevo. El borrado de los avisos viejos **no es de aquí**: va en la `0028` (T11, Decidido 4).

**Archivos:** `src/lib/booking/notices.ts`, `src/lib/booking/book.ts`, `src/lib/booking/cancel.ts`, `src/lib/booking/move.ts`, `src/lib/booking/waitlist.ts`, `src/lib/avisos/vigencia.ts` (solo el comentario), `scripts/e2e-prepare.ts` (un renglón), y las pruebas `tests/booking-book.test.ts`, `tests/booking-cancel.test.ts`, `tests/booking-move.test.ts`, `tests/booking-waitlist.test.ts`, `tests/booking-class-move.test.ts`, `tests/avisos-entrega.test.ts`, `tests/avisos-vigencia.test.ts`, `tests/casos-fable-2e-avisos.test.ts`, `tests/equipo-nota.test.ts`, `tests/equipo-reservas.test.ts`, `tests/inicio-no-se-entero.test.ts`. No cambian: `bandeja-vista.ts`, `canales.ts` y sus pruebas (los tipos `reserva_hecha` y `reserva_cambiada` siguen existiendo para lo que hace el estudio), `booking-llegada.test.ts` (reserva `SISTEMA`: el aviso sigue).

**Regla** (aprobado por texto, G4: «ya están en Mis clases»): lo que hace **ella** no deja aviso; lo que hace el estudio por ella sí. Tomar su lugar de la lista de espera (`acceptOffer`) lo hace ella siempre (solo la llama `src/lib/alumna/espera.ts` con su sesión): también se va. Lo que hace el estudio al reservar por ella queda pendiente de respuesta («Choques», 3): este plan lo deja.

- [ ] **Paso 1: las pruebas, primero.** Cada una, como queda:
  - `tests/booking-book.test.ts`, «aparta el reformer sugerido…» (renglón 43): `const [n] = …; expect(n).toMatchObject(…)` → `expect(await db.select().from(studentNotification)).toEqual([]);` y el nombre pasa a «aparta el reformer sugerido y descuenta una clase; sin aviso: ya está en Mis clases». Caso nuevo debajo:

```ts
  it('si reserva el estudio por ella, sí le deja «Reserva confirmada»', async () => {
    const r = await book(db, SISTEMA, { studentId: sofia, classId: cls }, NOW);
    expect(r.reformerNumber).toBe(3);
    const [n] = await db.select().from(studentNotification);
    expect(n).toMatchObject({ kind: 'reserva_hecha', title: 'Reserva confirmada', body: 'Mié 25 nov · 7:00 AM con Gaby · Reformer 3' });
  });
```

  - Mismo archivo: renglón 109 → `toEqual(['pocas_clases'])`; renglón 158 → `toEqual([])`.
  - `tests/booking-cancel.test.ts`, renglón 177: `expect(kinds).toContain('reserva_cambiada')` → `expect(kinds).not.toContain('reserva_cambiada')` y el nombre suma «, sin aviso (lo hizo ella)». Los renglones 190 y 204 se quedan.
  - `tests/booking-move.test.ts`, renglones 49 y 50 → `expect((await db.select().from(studentNotification)).filter((x) => x.kind === 'reserva_cambiada')).toHaveLength(0);`.
  - `tests/booking-waitlist.test.ts`, renglón 300 → `toHaveLength(0)`.
  - `tests/casos-fable-2e-avisos.test.ts`: renglón 187 → `toHaveLength(0)`; en los casos de los renglones 202 y 246 se borra `expect(vista.items.map((i) => i.title)).toContain('Reserva confirmada');` y su nombre pasa de «…en la campana solo queda «Reserva confirmada»» a «…en la campana no queda «Se acabó el tiempo»».
  - `tests/equipo-nota.test.ts`, renglón 311: `['reserva_hecha', 'recordatorio', 'clase_cancelada']` → `['recordatorio', 'clase_cancelada']` (las dos reservas de ahí son de la alumna).
  - `tests/equipo-reservas.test.ts`, caso del renglón 373: nombre «lo que hace la alumna sola no deja aviso: ni de cancelación ni de cambio, y nada en la bitácora»; el renglón 380 → `expect(avisos.filter((n) => n.kind === 'reserva_cambiada' || n.kind === 'reserva_hecha')).toEqual([]);`. El caso del renglón 359 («El estudio cambió tu reserva») se queda igual.
  - `tests/avisos-vigencia.test.ts`, caso del renglón 89: nombre «El estudio cambió tu reserva» apunta a la reserva nueva…; el cambio lo hace el estudio: `moveBooking(db, { kind: 'equipo', id: (await makeEquipo(db, 'recepcion')).id }, { studentId: sofia, bookingId: viejaId, toClassId: nueva }, NOW)` (import `makeEquipo` de `./helpers/equipo`) y el `throw` dice «No entró «El estudio cambió tu reserva» a la bandeja.». Los casos de los renglones 56 a 75 se quedan: arman sus avisos a mano.
  - `tests/booking-class-move.test.ts`, caso del renglón 185: el aviso de la alumna llena se arma a mano, porque ella ya no lo recibe al reservar: antes de `const hecha = …`, `await notifyStudent(db, llena[0].studentId, notices.reservaHecha(llena[0].bookingId, etiqueta, 1));`; y al final la reserva de Sofía la hace el estudio: `await book(db, SISTEMA, { studentId: sofia, classId: cls }, at('2026-11-24', '10:03'));`. Nombre: «…«Reserva confirmada» (del estudio) y el recordatorio…».
  - Mismo archivo, caso del renglón 206: nombre «El estudio cambió tu reserva» que no había salido…; los dos `moveBooking` van con `const recepcion = { kind: 'equipo' as const, id: (await makeEquipo(db, 'recepcion')).id };` en lugar de `alumna(llena[n].studentId)`.
  - `tests/inicio-no-se-entero.test.ts`, caso del renglón 73: antes del `select`, `await notifyStudent(db, llena[0].studentId, notices.reservaHecha(llena[0].bookingId, { when: 'Mié 25 nov · 8:00 AM', time: '8:00 AM', coach: 'Gaby' }, llena[0].reformerNumber));` (import `notifyStudent` de `@/lib/booking/core` y `notices` de `@/lib/booking/notices`).
  - `tests/avisos-entrega.test.ts`, `reservaConRecordatorio` (renglón 74): `book(db, alumna(sofia), …)` → `book(db, SISTEMA, …)`, y su comentario: «Reserva la clase de hoy a las 6 PM por el estudio (deja «Reserva confirmada»: los de ella ya no dejan, G4)…». Los casos de los renglones 92 y 595 quedan como están.

  `P test tests/booking-book.test.ts tests/booking-cancel.test.ts tests/booking-move.test.ts tests/booking-waitlist.test.ts tests/casos-fable-2e-avisos.test.ts tests/equipo-nota.test.ts tests/equipo-reservas.test.ts`: fallan los que esperan que ella ya no reciba aviso.

- [ ] **Paso 2: los avisos.** `src/lib/booking/notices.ts`:

```ts
  /**
   * Solo cuando reserva el estudio por ella (panel, llegada con aviso): lo que reserva ella ya está en Mis clases y no
   * va a la campana (G4 de la crítica 1, aprobado el 2026-12-15).
   */
  reservaHecha: (bookingId: string, c: ClassLabel, reformerNumber: number): Notice => ({
    kind: 'reserva_hecha',
    title: 'Reserva confirmada',
    body: `${c.when} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `reserva:${bookingId}`,
  }),
  /**
   * Cuando el estudio le cambia la reserva (otra clase u otro reformer). «Cambiaste tu reserva», lo que cambiaba ella, ya no
   * existe (G4): ya está en Mis clases. La `0028` borra los viejos.
   */
  reservaCambiada: (bookingId: string, c: ClassLabel, reformerNumber: number, now: Date): Notice => ({
    kind: 'reserva_cambiada',
    title: 'El estudio cambió tu reserva',
    body: `${c.when} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `cambio:${bookingId}:${now.getTime()}`,
  }),
```

- [ ] **Paso 3: quién avisa.**
  - `src/lib/booking/book.ts`, renglón 126:

```ts
  // Lo que reserva ella ya está en Mis clases (G4): el aviso solo si reserva el estudio por ella.
  if (avisar && actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
```

  y en el comentario de `bookTx` («Con `avisar: false` no encola «reserva hecha»…») se suma: «Si la reserva es de ella, «reserva hecha» no va nunca (G4)».
  - `src/lib/booking/cancel.ts` (`changeReformer`), renglón 151:

```ts
      // Cambiarse de reformer ella ya está en Mis clases (G4): solo si lo cambia el estudio.
      if (actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaCambiada(b.id, await classLabel(tx, cls), chosen.number, now));
```

  - `src/lib/booking/move.ts`, renglón 111:

```ts
      // «El estudio cambió tu reserva»; si la cambió ella, nada (G4: ya está en Mis clases).
      if (actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaCambiada(result.bookingId, await classLabel(tx, to), chosen.number, now));
```

  - `src/lib/booking/waitlist.ts` (`acceptOffer`), renglón 163:

```ts
      // Tomó su lugar ella: ya está en Mis clases (G4), sin «Reserva confirmada».
      if (actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
```

  - `src/lib/avisos/vigencia.ts`, renglones 141 a 144 del comentario: «Reserva confirmada» y «Cambiaste tu reserva» → «Reserva confirmada» y «El estudio cambió tu reserva» (los dos, ahora, solo del estudio). El código no cambia.

  `P exec tsc --noEmit -p .` (si señala otra llamada con el quinto argumento de `reservaCambiada`, se le quita: hoy solo `move.ts`).

- [ ] **Paso 4: la siembra de las fotos.** En `scripts/e2e-prepare.ts`, renglón 288, se quita `n(\`e2e:cap2e:${clave}:hecha\`, 'reserva_hecha', 'Reservaste tu clase', …)`: ese aviso ya no existiría. Cambian las fotos de la campana del 2e en la Red (un renglón menos): se anota en el estado para leerlo en la lista de la Red (T24). Ver «Choques», 4.

- [ ] **Paso 5: en verde.** `P test tests/booking-book.test.ts tests/booking-cancel.test.ts tests/booking-move.test.ts tests/booking-waitlist.test.ts tests/booking-class-move.test.ts tests/booking-llegada.test.ts tests/avisos-entrega.test.ts tests/avisos-vigencia.test.ts tests/avisos-bandeja-vista.test.ts tests/avisos-canales.test.ts tests/casos-fable-2e-avisos.test.ts tests/equipo-nota.test.ts tests/equipo-reservas.test.ts tests/inicio-no-se-entero.test.ts` en verde; luego `P test` entero (por si otra prueba contaba avisos), `P exec tsc --noEmit -p .` y `P lint`. Una que no estaba en la lista y falla por esto: se ajusta con la misma regla (lo de ella sin aviso; lo del estudio con el suyo) y se anota.

- [ ] **Paso 6: commit.**

```
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna add src/lib/booking/notices.ts src/lib/booking/book.ts src/lib/booking/cancel.ts src/lib/booking/move.ts src/lib/booking/waitlist.ts src/lib/avisos/vigencia.ts scripts/e2e-prepare.ts tests/booking-book.test.ts tests/booking-cancel.test.ts tests/booking-move.test.ts tests/booking-waitlist.test.ts tests/booking-class-move.test.ts tests/avisos-entrega.test.ts tests/avisos-vigencia.test.ts tests/casos-fable-2e-avisos.test.ts tests/equipo-nota.test.ts tests/equipo-reservas.test.ts tests/inicio-no-se-entero.test.ts
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna commit -m "Avisos: lo que reserva o cambia la alumna ya no va a la campana (ya está en Mis clases); se queda «El estudio cambió tu reserva» (G4)"
```

---

## T17 · Te regalamos clases (Opus, high · tras la T11)

**Depende de la T11:** la `0028` agrega `package_sale.cortesia_vista_at` (`packageSale.cortesiaVistaAt`, `timestamp` sin `not null`; null = no la ha visto), marca como vistas las que ya existen **y cambia el disparador `package_sale_no_change()`** para que deje pasar solo la marca. Sin ese cambio la marca falla: hoy el disparador no deja editar ninguna venta («Choques», 2, con el SQL propuesto). Antes de empezar: `git -C <W> show HEAD:drizzle/0028_*.sql` trae el `CREATE OR REPLACE FUNCTION package_sale_no_change()`; si no, se detiene y se le dice a quien hizo la T11.

**Archivos:** nuevos `src/lib/alumna/regalo-texto.ts` (puro, lo usa la pantalla), `src/lib/alumna/cortesia.ts` (servidor), `src/app/alumna/_acciones/regalo.ts`, `src/components/alumna/regalo/te-regalamos.tsx`, `tests/alumna-regalo.test.ts`, `tests/pg/cortesia.pg.test.ts`; cambian `src/components/alumna/papelitos.tsx`, `src/app/alumna/alumna.css`, `src/app/alumna/(app)/layout.tsx`, `scripts/e2e-prepare.ts` (la escena). Provisional: `tests/e2e/zz-fotos-critica-t17.alumna.ts`.

**Dibujo:** grupo 8 de `DIBUJO-l` (`l-cor` a 390, 360, 768 y 1280), §3 (alto), §4 «Regalo», §6 «Regalo». Aprobado: **el boleto** (`glcor = 'boleto'`). En `mas-3e-l.js`, renglones 325 a 343 (`confetiL`, `QUI_L`, `CASO_L`, `PINTA.glcor`). CSS: `mas-3e-l.css` renglones 111 a 147 (sin los de la foto, 148 a 153, ni el talón del mensaje, 133 a 136: ver «Choques», 1). Fotos: `l-cor-390-sin.png` (la que se programa), `l-cor-390.png`, `l-cor-390-una.png`, `l-cor-390-dos.png`, `l-cor-360.png`, `l-cor-360-dos.png`, `l-cor-768.png`, `l-cor-1280.png`, `l-cor-1280-una.png` (estas llevan el mensaje: se comparan sin el talón).

**Valores que se miden:**

| Pieza | Valor |
|---|---|
| Hoja | un solo botón «¡Gracias!», **sin ✕**, baja deslizando (`DIBUJO-l` grupo 8); un renglón de apoyo («Ya están en tu cuenta.»). Alto **sin mensaje**: 453 a 390 × 844 (`l-cor-390-sin`); 503 con dos regalos (581 del dibujo menos los 78 del talón); a 360, 768 y 1280 se toma de la foto del dibujo con «Sin mensaje» (`D\ve.cjs`, `glcor.msg = 'sin'`) |
| Franja del boleto (`.gl-bz`) | a todo el ancho de la hoja (−20 a los lados en celular, −36 en la ventana), 4 arriba, relleno 8 arriba, 12 abajo, **60** a los lados a 390, **40** a 360, **100** en la ventana: boleto de 270 a 390, 280 a 360, 320 en la ventana de 520 |
| Boleto (`.gl-bol-a`) | blanco, radio 24, relleno 20, 4 entre piezas, sombra `drop-shadow(0 8px 20px rgba(44,44,44,.12))`; regalo de 26 con trazo 1.5 en tierra oscura (`--em`, #9c5449); «DE LÜMA PARA TI» (`ET`); el número **88** en Young Serif 400, interlínea 1, `-0.03em`; «clases» 17 / 500 con 6 abajo; «Vencen el 14 de enero» 14/1.45 gris |
| Dos regalos (`.gl-fs`) | renglones a todo el ancho del boleto, 6 arriba y abajo, 15 px, línea `rgba(44,44,44,.1)` entre ellos; a la izquierda «8 clases» 500, a la derecha «Vencen el 14 de enero» 14 gris |
| Texto (`.gl-tx`) | centrado, 6 de aire; título 24 en Young Serif «Te regalamos clases.» (o «… una clase.»), apoyo 17 gris |
| Papelitos quietos (`.gl-q`) | 12, de 7 × 12, radio 2, girados, en los lugares de `QUI_L`; se ven también con «reducir movimiento» |
| Confeti (`.gl-cf`) | 44 papelitos sobre toda la pantalla, colores `#9c5449 #e3dbc9 #d4dec2 #b2665a #f1c48c #c9b79c`; caen 860 px en 2.4 s con `cubic-bezier(.25,.5,.45,1)`, se corren `--x` y giran 420°; el boleto entra en 0.7 s (desde −40 px y −7°), el número en 0.5 s desde `scale(.5)`. Con «reducir movimiento», nada se mueve ni cae |

- [ ] **Paso 1: los textos, puros, con su prueba que falla.** Crear `tests/alumna-regalo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { textoRegalo, type Regalo } from '@/lib/alumna/regalo-texto';

const ocho: Regalo = { saleId: 'a', clases: 8, vence: '2027-01-14' };
const una: Regalo = { saleId: 'b', clases: 1, vence: '2026-12-30' };

describe('Te regalamos clases (G1, DIBUJO-l §6)', () => {
  it('un paquete de 8: el número, «clases», cuándo vencen y en plural', () => {
    expect(textoRegalo([ocho])).toEqual({
      n: 8, unidad: 'clases', titulo: 'Te regalamos clases.', nombre: 'Te regalamos 8 clases', lead: 'Ya están en tu cuenta.', vence: 'Vencen el 14 de enero', filas: null,
    });
  });

  it('una sola clase: en singular', () => {
    expect(textoRegalo([{ ...una, vence: '2027-01-14' }])).toMatchObject({ n: 1, unidad: 'clase', titulo: 'Te regalamos una clase.', nombre: 'Te regalamos una clase', lead: 'Ya está en tu cuenta.', vence: 'Vence el 14 de enero', filas: null });
  });

  it('dos regalos: suma las clases y enseña cuándo vence cada uno', () => {
    expect(textoRegalo([ocho, una])).toEqual({
      n: 9, unidad: 'clases', titulo: 'Te regalamos clases.', nombre: 'Te regalamos 9 clases', lead: 'Ya están en tu cuenta.', vence: null,
      filas: [
        { id: 'a', que: '8 clases', vence: 'Vencen el 14 de enero' },
        { id: 'b', que: '1 clase', vence: 'Vence el 30 de diciembre' },
      ],
    });
  });
});
```

`P test tests/alumna-regalo.test.ts` falla. Crear `src/lib/alumna/regalo-texto.ts`:

```ts
import { diaDeMes } from '@/lib/fechas-es';

/** Una cortesía que todavía no ve: su venta, sus clases y su último día (`expires_on` del paquete). */
export type Regalo = { saleId: string; clases: number; vence: string };

/** Lo que dice la hoja del regalo (`CASO_L` de mas-3e-l.js). `nombre`: el de la hoja para el lector de pantalla, con el número. */
export type TextoRegalo = {
  n: number;
  unidad: 'clase' | 'clases';
  titulo: string;
  nombre: string;
  lead: string;
  /** Con un regalo, cuándo vence; con dos o más, null (va en `filas`). */
  vence: string | null;
  filas: { id: string; que: string; vence: string }[] | null;
};

const venceDe = (clases: number, dia: string) => `${clases === 1 ? 'Vence' : 'Vencen'} el ${diaDeMes(dia)}`;

/** Con dos regalos suma las clases y enseña cuándo vence cada uno (`DIBUJO-l` §4). */
export function textoRegalo(regalos: Regalo[]): TextoRegalo {
  const n = regalos.reduce((s, r) => s + r.clases, 0);
  const una = n === 1;
  return {
    n,
    unidad: una ? 'clase' : 'clases',
    titulo: una ? 'Te regalamos una clase.' : 'Te regalamos clases.',
    nombre: una ? 'Te regalamos una clase' : `Te regalamos ${n} clases`,
    lead: una ? 'Ya está en tu cuenta.' : 'Ya están en tu cuenta.',
    vence: regalos.length === 1 ? venceDe(regalos[0].clases, regalos[0].vence) : null,
    filas: regalos.length > 1 ? regalos.map((r) => ({ id: r.saleId, que: `${r.clases} ${r.clases === 1 ? 'clase' : 'clases'}`, vence: venceDe(r.clases, r.vence) })) : null,
  };
}
```

`P test tests/alumna-regalo.test.ts` en verde.

- [ ] **Paso 2: leer y marcar, con Postgres real.** Crear `tests/pg/cortesia.pg.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { packageSale, packageType } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { venderPaquete } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));
const { cortesiasSinVer, marcarCortesiasVistas } = await import('@/lib/alumna/cortesia');

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
const NOW = at('2026-12-15', '10:00');
const HOY = '2026-12-15';

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db); // paquetes muestra, 12, 3 e Ilimitado
  gerencia = await makeEquipo(ctx.db, 'duena');
});
afterAll(async () => ctx?.stop());

const regalar = async (studentId: string, typeKey: string, now = NOW) =>
  (await venderPaquete(ctx.db, gerencia, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: true } }, now)).ventaId;
const vender = async (studentId: string, typeKey: string) => {
  const [{ precio }] = await ctx.db.select({ precio: packageType.priceCents }).from(packageType).where(eq(packageType.key, typeKey));
  return (await venderPaquete(ctx.db, gerencia, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: precio }] } }, NOW)).ventaId;
};
/** El texto de un error de la base (Drizzle lo envuelve en `cause`). */
const error = (p: Promise<unknown>) => p.then(() => 'sin error', (e: { message?: string; cause?: { message?: string } }) => `${e.message ?? ''} ${e.cause?.message ?? ''}`);

describe('las cortesías que no ha visto (G1)', () => {
  it('solo las suyas, sin ver, con sus clases y su último día; no las pagadas, ni las de otra, ni Ilimitado, ni vencidas', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    const doce = await regalar(sofia, '12');
    await vender(sofia, '3');
    await regalar(ana, '3');
    await regalar(sofia, 'ilimitado'); // sin dibujo: «Choques», 10
    await regalar(sofia, '3', at('2026-09-01', '10:00')); // ya venció
    const r = await cortesiasSinVer(ctx.db, sofia, HOY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ saleId: doce, clases: 12 });
    expect(r[0].vence >= HOY).toBe(true);
  });

  it('marcarlas: dejan de salir, solo las suyas, y una segunda vez no cambia nada', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    const suya = await regalar(sofia, '12');
    const deAna = await regalar(ana, '12');
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: [suya, deAna] }, NOW)).toBe(1);
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
    expect((await cortesiasSinVer(ctx.db, ana, HOY)).map((x) => x.saleId)).toEqual([deAna]);
    const [fila] = await ctx.db.select().from(packageSale).where(eq(packageSale.id, suya));
    expect(fila.cortesiaVistaAt).toEqual(NOW);
    expect(fila).toMatchObject({ cortesia: true, totalCents: 0 });
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: [suya] }, at('2026-12-16', '10:00'))).toBe(0);
    const [otra] = await ctx.db.select().from(packageSale).where(eq(packageSale.id, suya));
    expect(otra.cortesiaVistaAt).toEqual(NOW);
  });

  it('dos pestañas a la vez: las dos terminan bien y queda marcada una vez', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const id = await regalar(sofia, '12');
    const r = await Promise.all([marcarCortesiasVistas(ctx.newDb(), sofia, { ids: [id] }, NOW), marcarCortesiasVistas(ctx.newDb(), sofia, { ids: [id] }, NOW)]);
    expect(r.sort()).toEqual([0, 1]);
  });

  it('el disparador sigue cuidando lo demás: ni el total, ni borrar la marca, ni marcar y cambiar a la vez, ni borrar la venta', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const id = await regalar(sofia, '12');
    expect(await error(ctx.db.update(packageSale).set({ listPriceCents: 1 }).where(eq(packageSale.id, id)))).toMatch(/no se editan ni se borran/);
    expect(await error(ctx.db.update(packageSale).set({ cortesiaVistaAt: NOW, soldBy: 'otra' }).where(eq(packageSale.id, id)))).toMatch(/no se editan ni se borran/);
    await marcarCortesiasVistas(ctx.db, sofia, { ids: [id] }, NOW);
    expect(await error(ctx.db.update(packageSale).set({ cortesiaVistaAt: null }).where(eq(packageSale.id, id)))).toMatch(/no se editan ni se borran/);
    expect(await error(ctx.db.delete(packageSale).where(eq(packageSale.id, id)))).toMatch(/no se editan ni se borran/);
  });

  it('ids que no son de venta: «No encontramos ese regalo.»', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await expect(marcarCortesiasVistas(ctx.db, sofia, { ids: ['no-es-uuid'] }, NOW)).rejects.toThrow('No encontramos ese regalo.');
    await expect(marcarCortesiasVistas(ctx.db, sofia, { ids: [] }, NOW)).rejects.toThrow('No encontramos ese regalo.');
  });
});
```

(Si `makeStudio` nombra al Ilimitado con otra clave, se usa la suya: `select key from package_type where classes is null`.) `P test:pg tests/pg/cortesia.pg.test.ts` falla: no existe el módulo.

- [ ] **Paso 3: el servidor.** Crear `src/lib/alumna/cortesia.ts`:

```ts
import 'server-only';
import { and, asc, eq, gte, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { packageSale, studentPackage } from '@/db/schema';
import { parseInput } from '@/lib/validation';
import type { Regalo } from './regalo-texto';

/**
 * Las cortesías que el estudio le dio y todavía no ve (G1): ventas con `cortesia` y sin `cortesia_vista_at`, cuyo paquete no
 * ha vencido (`hoy`, día de Cancún). Sin Ilimitado: el boleto enseña un número y no está dibujado sin él («Choques», 10).
 * Las de antes de la `0028` ya están marcadas (Decidido 2). En el orden en que se dieron.
 */
export async function cortesiasSinVer(db: DbOrTx, studentId: string, hoy: string): Promise<Regalo[]> {
  const rows = await db
    .select({ saleId: packageSale.id, clases: studentPackage.classes, vence: studentPackage.expiresOn })
    .from(packageSale)
    .innerJoin(studentPackage, eq(studentPackage.id, packageSale.packageId))
    .where(
      and(
        eq(packageSale.studentId, studentId),
        eq(packageSale.cortesia, true),
        isNull(packageSale.cortesiaVistaAt),
        isNotNull(studentPackage.classes),
        gte(studentPackage.expiresOn, hoy),
      ),
    )
    .orderBy(asc(packageSale.createdAt), asc(packageSale.id));
  return rows.map((r) => ({ saleId: r.saleId, clases: r.clases ?? 0, vence: r.vence }));
}

const NO_ENCONTRADO = 'No encontramos ese regalo.';
const vistaSchema = z.object({ ids: z.array(z.guid({ error: NO_ENCONTRADO })).min(1, NO_ENCONTRADO).max(20, NO_ENCONTRADO) });

/**
 * «¡Gracias!» (o bajarla deslizando): ya vio esos regalos. Solo los suyos, solo cortesías y solo una vez (la segunda no
 * cambia la fecha). Devuelve cuántos marcó. El disparador de `package_sale` deja pasar solo este cambio (la `0028`).
 */
export async function marcarCortesiasVistas(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<number> {
  const { ids } = parseInput(vistaSchema, raw);
  const marcadas = await db
    .update(packageSale)
    .set({ cortesiaVistaAt: now })
    .where(and(inArray(packageSale.id, ids), eq(packageSale.studentId, studentId), eq(packageSale.cortesia, true), isNull(packageSale.cortesiaVistaAt)))
    .returning({ id: packageSale.id });
  return marcadas.length;
}
```

(Si `parseInput` lanza otro texto que el del esquema, se ajusta la prueba al de `parseInput`; el texto del esquema es el que se ve.) `P test:pg tests/pg/cortesia.pg.test.ts` en verde, **en fila con el navegador de este worktree**. Antes, leer en `node_modules/next/dist/docs/` la guía de acciones de servidor. Crear `src/app/alumna/_acciones/regalo.ts`:

```ts
'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { marcarCortesiasVistas } from '@/lib/alumna/cortesia';

/**
 * Ya vio su regalo (G1): «¡Gracias!», o bajar la hoja deslizando. Siempre por la alumna de la sesión. Sin `refresh()`: la
 * hoja se cierra sola; si la marca falla, la vuelve a ver la próxima vez que abra (mejor eso que perderla).
 */
export async function cortesiaVistaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await marcarCortesiasVistas(db, alumna.id, raw, new Date());
    return undefined;
  });
}
```

- [ ] **Paso 4: el confeti del regalo.** El proyecto ya tiene `Papelitos` (`src/components/alumna/papelitos.tsx`, el de la meta): se usa, con los valores del dibujo. Sus props pasan a `{ n = 28, regalo = false }: { n?: number; regalo?: boolean }`; arriba, `const COLORES_REGALO = ['#9c5449', '#e3dbc9', '#d4dec2', '#b2665a', '#f1c48c', '#c9b79c'];` (los de `CF_L`); y cada `<i>`:

```tsx
        <i
          key={i}
          className={regalo ? 'a-papel a-papel-regalo' : 'a-papel'}
          style={
            (regalo
              ? { left: `${(i * 37 + 11) % 100}%`, '--c': COLORES_REGALO[i % 6], '--r': `${(i * 53) % 360}deg`, '--t': `${(0.25 + (i % 9) * 0.07).toFixed(2)}s`, '--x': `${((i * 29) % 80) - 40}px`, '--w': `${6 + (i % 3) * 3}px` }
              : { left: `${(i * 37 + 11) % 100}%`, '--c': COLORES[i % 6], '--r': `${(i * 53) % 360}deg`, '--t': `${(0.15 + (i % 7) * 0.09).toFixed(2)}s`, '--w': `${6 + (i % 3) * 3}px` }) as CSSProperties
          }
        />
```

La meta (`regalo` en false) queda idéntica. En `src/app/alumna/alumna.css`, después de `@keyframes a-papel`:

```css
/* Los del regalo (`.gl-cf i` de mas-3e-l.css): 2.4 s, caen 860 px, se corren de lado (--x) y giran 420°. */
.a-papel-regalo {
  animation: a-papel-regalo 2.4s cubic-bezier(0.25, 0.5, 0.45, 1) var(--t) both;
}
@keyframes a-papel-regalo {
  0% {
    opacity: 0;
    transform: translate(0, 0) rotate(var(--r));
  }
  8%,
  80% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(var(--x), 860px) rotate(calc(var(--r) + 420deg));
  }
}
/* El boleto entra de arriba y ladeado; el número crece (`gl-bol`, `gl-num`). */
.a-boleto {
  animation: a-boleto 0.7s cubic-bezier(0.2, 1.2, 0.35, 1) 0.2s both;
}
@keyframes a-boleto {
  from {
    opacity: 0;
    transform: translateY(-40px) rotate(-7deg);
  }
}
.a-boleto-n {
  animation: a-boleto-n 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) 0.55s both;
}
@keyframes a-boleto-n {
  from {
    opacity: 0;
    transform: scale(0.5);
  }
}
```

y en el bloque `@media (prefers-reduced-motion: reduce)` que ya esconde `.a-papel` (renglón 637: los del regalo llevan también esa clase y se van igual), suma `.a-boleto, .a-boleto-n { animation: none; }`.

- [ ] **Paso 5: la hoja.** Crear `src/components/alumna/regalo/te-regalamos.tsx`:

```tsx
'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Gift } from 'lucide-react';
import { useRef, useState } from 'react';
import { cortesiaVistaAction } from '@/app/alumna/_acciones/regalo';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { Papelitos } from '@/components/alumna/papelitos';
import { ASheet, useASheetHeading } from '@/components/alumna/sheet';
import { textoRegalo, type Regalo, type TextoRegalo } from '@/lib/alumna/regalo-texto';

/** Los colores de los papelitos (`CF_L` de mas-3e-l.js). */
const COLORES = ['#9c5449', '#e3dbc9', '#d4dec2', '#b2665a', '#f1c48c', '#c9b79c'];
/** Los papelitos quietos alrededor del boleto (`QUI_L`): izquierda %, arriba %, giro. Se ven también con «reducir movimiento». */
const QUIETOS: [number, number, number][] = [[3, 12, 20], [9, 62, -30], [12, 34, 60], [90, 22, 10], [91, 82, -20], [88, 44, 45], [95, 66, 15], [94, 8, -50], [4, 90, 80], [10, 78, 30], [5, 46, -15], [85, 92, 25]];

/**
 * El boleto (`.gl-bz` y `.gl-bol` de mas-3e-l.css), sin el talón del mensaje («Choques», 1): a todo el ancho de la hoja con
 * 60 de aire a los lados (40 a menos de 390, 100 en la ventana), el regalo, «De LÜMA para ti», el número grande y cuándo vence.
 */
function Boleto({ t }: { t: TextoRegalo }) {
  return (
    <div className="relative -mx-5 mt-1 shrink-0 px-[60px] pt-2 pb-3 max-[389px]:px-10 min-[600px]:-mx-9 min-[600px]:px-[100px]">
      <span aria-hidden className="pointer-events-none absolute inset-0">
        {QUIETOS.map(([x, y, r], i) => (
          <i key={i} className="absolute h-3 w-[7px] rounded-[2px]" style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${r}deg)`, background: COLORES[(i * 5) % 6] }} />
        ))}
      </span>
      <div className="a-boleto relative text-center drop-shadow-[0_8px_20px_rgb(44_44_44/0.12)]">
        <div className="flex flex-col items-center gap-1 rounded-[24px] bg-(--a-card) p-5">
          <Gift aria-hidden className="size-[26px] text-em" strokeWidth={1.5} />
          <p className={ET}>De LÜMA para ti</p>
          <p className="flex flex-col items-center leading-none">
            <b className="a-boleto-n font-heading text-[88px] leading-none font-normal tracking-[-0.03em]">{t.n}</b>
            <span className="mb-1.5 text-[17px] font-medium">{t.unidad}</span>
          </p>
          {t.filas ? (
            <ul className="flex flex-col self-stretch">
              {t.filas.map((f) => (
                <li key={f.id} className="flex items-baseline justify-between gap-3 border-t border-ink/10 py-1.5 text-[15px] first:border-t-0">
                  <b className="font-medium">{f.que}</b>
                  <span className="text-sm leading-[1.45] text-(--a-txt2)">{f.vence}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-[1.45] text-(--a-txt2)">{t.vence}</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** El título y su apoyo (`.gl-tx`), al centro. El nombre de la hoja lleva el número: «Te regalamos 8 clases». */
function Texto({ t }: { t: TextoRegalo }) {
  const heading = useASheetHeading();
  return (
    <div className="flex shrink-0 flex-col gap-1.5 text-center">
      <Dialog.Title ref={heading} tabIndex={-1} aria-label={t.nombre} className="font-heading text-[24px] leading-[1.1] tracking-normal text-ink outline-none lg:text-[28px]">
        {t.titulo}
      </Dialog.Title>
      <Dialog.Description className="text-[17px] leading-normal text-(--a-txt2)">{t.lead}</Dialog.Description>
    </div>
  );
}

/**
 * «Te regalamos clases» (G1, `l-cor`, el boleto aprobado): sale al abrir la app, una vez por regalo, con confeti de marca y un
 * solo botón. Las clases ya están en su cuenta: el botón celebra, no activa. Sin ✕ (un solo botón, como el dibujo); en
 * celular baja deslizando, con Esc o tocando fuera, y cualquiera de esas la anota como vista. Con «reducir movimiento» no cae
 * confeti ni se mueve el boleto; los papelitos quietos se quedan.
 */
export function TeRegalamos({ regalos }: { regalos: Regalo[] }) {
  const [open, setOpen] = useState(true);
  const anotada = useRef(false);
  const t = textoRegalo(regalos);
  const cerrar = () => {
    if (!anotada.current) {
      anotada.current = true;
      void cortesiaVistaAction({ ids: regalos.map((r) => r.saleId) }).catch(() => undefined);
    }
    setOpen(false);
  };
  return (
    <ASheet open={open} onClose={cerrar} className="overflow-x-hidden">
      {open ? <Papelitos regalo n={44} /> : null}
      <Boleto t={t} />
      <Texto t={t} />
      {/* Suelto, a 16 del texto (`botL`): sin el pie de 12 de más. */}
      <AButton block onClick={cerrar} className="shrink-0">
        ¡Gracias!
      </AButton>
    </ASheet>
  );
}
```

- [ ] **Paso 6: dónde se monta y qué hoja va primero.** En `src/app/alumna/(app)/layout.tsx` (después de la T8): import `TeRegalamos`, `cortesiasSinVer` (de `@/lib/alumna/cortesia`), `type Regalo` (de `@/lib/alumna/regalo-texto`) y `studioDate` (de `@/lib/booking/time`). Después de leer la meta:

```ts
  // El regalo del estudio (G1): después del lugar liberado y de la meta. Si sale una de esas, espera a otra apertura: ni se
  // lee ni se anota como visto. Si la lectura falla, la página sale sin la hoja.
  const regalos: Regalo[] =
    oferta || meta
      ? []
      : await cortesiasSinVer(db, alumna.id, studioDate(now)).catch((err: unknown) => {
          console.error('[alumna] no se pudo leer el regalo:', errorSummary(err));
          return [];
        });
```

y dentro de `AlumnaShell`, entre `MetaLograda` y `AvisosAlAbrir`:

```tsx
            {regalos.length > 0 ? <TeRegalamos key={regalos.map((r) => r.saleId).join()} regalos={regalos} /> : null}
            {/* Primero el regalo y los avisos otro día (`DIBUJO-l` §4). */}
            <AvisosAlAbrir otraHoja={oferta || !!meta || regalos.length > 0} />
```

El orden (lugar liberado, meta, regalo, avisos) es el de esta parte: solo «regalo antes que avisos» está aprobado («Choques», 6).

- [ ] **Paso 7: la escena en la siembra.** En `scripts/e2e-prepare.ts`, después de `cap2e-ninguno-cel` (renglón 302), alumnas sin reservas con su cortesía sin ver; la usa también la prueba de navegador de la T20. Vence a los 30 días: hoy 15 de diciembre da el 14 de enero del dibujo.

```ts
    // La hoja del regalo (G1, crítica 1): sin reservas y con cortesías sin ver. La de «dos» con dos (8 y una), la de «una» con una.
    const regalo = async (correo: string, paquetes: [string, number][]) => {
      const a = otra(correo, 'Sofía');
      await db.insert(student).values({ ...a, lastName: 'Martínez' });
      for (const [typeKey, dias] of paquetes) {
        const packageId = await grantPackage(db, sistema, { studentId: a.id, typeKey }, ahora);
        await db.update(studentPackage).set({ expiresOn: addDays(hoy, dias) }).where(eq(studentPackage.id, packageId));
        await db.insert(packageSale).values({ id: randomUUID(), packageId, studentId: a.id, totalCents: 0, listPriceCents: 0, cortesia: true, soldBy: null, createdAt: ahora });
      }
    };
    for (const ancho of ['cel', 'compu'] as const) {
      await regalo(`regalo-${ancho}@prueba.mx`, [['8', 30]]);
      await regalo(`regalo-dos-${ancho}@prueba.mx`, [['8', 30], ['suelta', 15]]);
    }
    await regalo('regalo-una-cel@prueba.mx', [['suelta', 30]]);
```

(Se suman a los import lo que falte: `packageSale`, `studentPackage`, `eq`, `addDays`, `randomUUID`. Si la siembra no tiene el tipo `suelta`, se usa el de una clase que tenga y no sea la muestra.) Revisar que ninguna alumna de las pruebas de la alumna reciba una cortesía en la siembra ni en las pruebas del panel (`grep -n "cortesia: true" scripts/e2e-prepare.ts tests/e2e/*.ts`): hoy solo las alumnas del panel (Carmen, Marisol, Maricela), que no entran a la app; si alguna entrara, se le marca vista en la siembra.

- [ ] **Paso 8: comprobación visual.** `P exec tsc --noEmit -p .` y `P lint` en verde. `tests/e2e/zz-fotos-critica-t17.alumna.ts` (provisional) entra con el código (como `como()` de `capturas-2e-avisos.alumna.ts`) con `regalo-cel`, `regalo-dos-cel` y `regalo-una-cel` (celular) y `regalo-compu` (1280), espera la hoja (`getByRole('dialog', { name: 'Te regalamos 8 clases' })`) y que terminen sus animaciones, y saca, **sin tocar «¡Gracias!»** (la marcaría y no volvería a salir), cambiando el tamaño en la misma página: 390 × 844, 360 × 740, 768 × 1024 y 1280 × 800 (`regalo-cel` y `regalo-compu`), 390 y 360 (`dos`), 390 (`una`), y con `page.emulateMedia({ reducedMotion: 'reduce' })` a 390 (sin confeti, con los quietos). Fotos a `test-results/zz-critica/t17/<ancho>-<caso>.png`. Al final toca «¡Gracias!» en una, recarga y comprueba que ya no sale. `P fotos zz-fotos-critica-t17.alumna.ts --puerto 3172` (después, para volver a sacarlas, la siembra se vuelve a correr). Se compara con `l-cor-390-sin.png` (la de 390 sin mensaje) y, sin el talón, con `l-cor-360.png`, `l-cor-390-dos.png`, `l-cor-360-dos.png`, `l-cor-390-una.png`, `l-cor-768.png`, `l-cor-1280.png`; se miden los valores de la tabla: alto de la hoja (453 a 390; 503 con dos), ancho y lugar del boleto (270 a 60; 280 a 40; 320 a 100 en la ventana), número de 88, regalo de 26, renglones de 6 con línea, título y apoyo al centro, sin ✕, el confeti cayendo (una foto a medio segundo) y quieto con «reducir movimiento». Toda diferencia se corrige o se anota. Se borra el `zz-*`.

- [ ] **Paso 9: lo que ya existe sigue igual.** `P test tests/alumna-regalo.test.ts` y `P test:pg tests/pg/cortesia.pg.test.ts` en verde; `$env:E2E_PORT='3172'; P test:e2e tests/e2e/capturas-2d.alumna.ts --grep "meta"` (la meta con sus papelitos de siempre) en verde. Las mediciones que valga la pena guardar pasan a la T20.

- [ ] **Paso 10: commit.**

```
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna add src/lib/alumna/regalo-texto.ts src/lib/alumna/cortesia.ts src/app/alumna/_acciones/regalo.ts src/components/alumna/regalo/te-regalamos.tsx src/components/alumna/papelitos.tsx src/app/alumna/alumna.css "src/app/alumna/(app)/layout.tsx" scripts/e2e-prepare.ts tests/alumna-regalo.test.ts tests/pg/cortesia.pg.test.ts
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna commit -m "Te regalamos clases: al abrir la app, el boleto con el número, confeti de marca y «¡Gracias!», una vez por regalo; con dos, suma y enseña cuándo vence cada uno (G1)"
```

---

## T19 · Términos y Privacidad, a la web (Sonnet, medium · al final)

**Archivos:** `src/lib/alumna/legal.ts`, `src/app/alumna/(app)/layout.tsx` (un renglón), `tests/alumna-legal.test.ts` (nuevo), `tests/e2e/entrar.alumna.ts`. Por las constantes, cambian solas las ligas de Tus datos (`profile-step.tsx`, renglones 109 y 114) y la del permiso de salud (`conocete-form.tsx`, renglón 146): esos archivos **no se tocan**. No cambian: `/textos` (donde acepta los textos nuevos: los lee en la app, con el mismo texto que queda registrado), la página `/cuenta/politicas` y el renglón de Tu cuenta («Choques», 12).

**Dibujo:** ninguno nuevo; aprobado por texto (PC2): «las ligas van a la web, después de subir `web-horario-paquetes`». Lo que se ve no cambia: la misma liga, que se abre en otra pestaña.

- [ ] **Paso 1: ¿ya está en la web?** 

```
git -C C:\Users\OMARCHI\Documents\Developer\luma\web fetch origin
git -C C:\Users\OMARCHI\Documents\Developer\luma\web merge-base --is-ancestor origin/web-horario-paquetes origin/main; $LASTEXITCODE
curl.exe -s -o NUL -w "%{http_code}" https://lumapilates.mx/terminos/
curl.exe -s -o NUL -w "%{http_code}" https://lumapilates.mx/privacidad/
```

Lo esperado para seguir: `0` (la rama está en `main`) y `200` en las dos. Si no: **la tarea se aparta**, se anota en el estado («T19 apartada: `web-horario-paquetes` no está en `main` de la web») y se le dice al usuario (Decidido 5). Revisado al escribir este plan (2026-12-15): `origin/main` de la web está en `ed053fd` y `web-horario-paquetes` (`d16dda1`) solo está en su rama: hoy se aparta. Las rutas de la web son `/terminos/` y `/privacidad/` (`src/pages/terminos.astro` y `privacidad.astro` de la rama; Astro sirve con la diagonal final).

- [ ] **Paso 2: la prueba, que falla.** Crear `tests/alumna-legal.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { POLITICAS_APP, PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';
import { SITE_URL } from '@/lib/site-url';

describe('Términos y Privacidad (PC2)', () => {
  it('las ligas llevan a la web, que lee el mismo texto del sistema', () => {
    expect(TERMS_URL).toBe(`${SITE_URL}/terminos/`);
    expect(PRIVACY_URL).toBe(`${SITE_URL}/privacidad/`);
  });

  it('la página de la app sigue en su lugar', () => {
    expect(POLITICAS_APP).toBe('/cuenta/politicas');
  });
});
```

`P test tests/alumna-legal.test.ts` falla.

- [ ] **Paso 3: las constantes.** En `src/lib/alumna/legal.ts`, import `import { SITE_URL } from '@/lib/site-url';` y los renglones 9 a 11 quedan:

```ts
/**
 * Términos y Privacidad en la web (PC2, crítica 1): las ligas de Tus datos y del permiso de salud llevan ahí. La web los lee
 * del sistema en cada build (`web-horario-paquetes`): es el mismo texto que queda registrado como aceptado.
 */
export const TERMS_URL = `${SITE_URL}/terminos/`;
export const PRIVACY_URL = `${SITE_URL}/privacidad/`;
/** La página de la app (`/cuenta/politicas`), que abre también sin cuenta y con la primera vez a medias (tarea 14 del 2f). */
export const POLITICAS_APP = '/cuenta/politicas';
```

En `src/app/alumna/(app)/layout.tsx`: el import pasa a `POLITICAS_APP` y el renglón 52 a `if (volver.split('?')[0] === POLITICAS_APP) return children;`. `P test tests/alumna-legal.test.ts tests/alumna-session.test.ts` en verde; `P exec tsc --noEmit -p .` y `P lint` en verde.

- [ ] **Paso 4: la prueba de navegador.** En `tests/e2e/entrar.alumna.ts`:
  - Renglón 176: `await expect(privacidad).toHaveAttribute('href', /\/privacidad\/$/);` y debajo `await expect(privacidad).toHaveAttribute('target', '_blank');`; el comentario de arriba: «…abre el Aviso de privacidad de la web en otra pestaña (PC2)».
  - Renglones 270 a 283: las ligas ya no se siguen (la prueba no sale a la web; en CI no hay red a `lumapilates.mx`). El arreglo queda `[['Términos', /\/terminos\/$/], ['Aviso de privacidad', /\/privacidad\/$/]] as const`, y en el ciclo se quedan el nombre accesible, el peso 600, sin raya y 14 px; en lugar del clic y lo que mira en la pestaña nueva: `await expect(l).toHaveAttribute('href', ruta); await expect(l).toHaveAttribute('target', '_blank');`. Su comentario: «Las ligas: cada una abre su texto de la web en otra pestaña (PC2) y no marca la casilla».

  `$env:E2E_PORT='3172'; P test:e2e tests/e2e/entrar.alumna.ts` en verde (después de la T10, por los archivos de Entrar que trae `reservas-acceso`).

- [ ] **Paso 5: commit.**

```
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna add src/lib/alumna/legal.ts "src/app/alumna/(app)/layout.tsx" tests/alumna-legal.test.ts tests/e2e/entrar.alumna.ts
git -C C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-critica-alumna commit -m "Términos y Privacidad: las ligas de Tus datos y del permiso de salud llevan a la web, que lee el mismo texto del sistema (PC2)"
```

---

## Nombres compartidos de esta parte

| Nombre | Dónde | Lo crea |
|---|---|---|
| `IphoneDevice`, `PasoIphone`, `Pedazo`, `IconoSafari`, `PASOS_IPHONE`, `ANDROID_STEPS`, `esIPad`; `InstalarCaso` suma `'ipad'`; `instalarCaso(ua, installed, toques)` | `src/lib/alumna/instalar.ts` | T7 |
| `PasosIphone`, `pasosDeAndroid` (se van `pasosDe`, `INSTALL_STEPS`) | `src/components/alumna/reservar/pon-luma.tsx` | T7 |
| `IPAD` | `tests/e2e/paginas-comun.ts` | T7 |
| `avisosAlAbrir`, `AlAbrir`, `avisoTrasPermiso`, `horasDe` | `src/lib/alumna/avisos-al-abrir.ts` | T8 |
| `ejemploDeAviso` | `src/lib/alumna/ejemplo-aviso.ts` | T8 |
| `avisosAlAbrirAction` | `src/app/alumna/_acciones/avisos.ts` | T8 |
| `AvisosAlAbrir` (prop `otraHoja`) | `src/components/alumna/avisos/avisos-al-abrir.tsx` | T8 |
| `TarjetaEjemplo` | `src/components/alumna/reservar/te-recordamos.tsx` | T8 |
| `esperoAvisos`, `marcarEsperaAvisos` (`localStorage` `luma-alumna-avisos-espera`) | `src/components/alumna/reservar/visto.ts` | T8 |
| `Aviso.icono` | `src/components/alumna/aviso-listo.tsx` | T8 |
| `columnaVisible` (ahora exportada) | `src/components/alumna/aviso-tras-textos.tsx` | T8 |
| `oferta` (variable del armazón: hay lugar liberado en pie) | `src/app/alumna/(app)/layout.tsx` | T8 |
| `notices.reservaCambiada(bookingId, c, reformerNumber, now)` sin `porElEstudio` | `src/lib/booking/notices.ts` | T9 |
| `Regalo`, `TextoRegalo`, `textoRegalo` | `src/lib/alumna/regalo-texto.ts` | T17 |
| `cortesiasSinVer`, `marcarCortesiasVistas` | `src/lib/alumna/cortesia.ts` | T17 |
| `cortesiaVistaAction` | `src/app/alumna/_acciones/regalo.ts` | T17 |
| `TeRegalamos` | `src/components/alumna/regalo/te-regalamos.tsx` | T17 |
| `Papelitos` prop `regalo`; `.a-papel-regalo`, `.a-boleto`, `.a-boleto-n` | `papelitos.tsx`, `alumna.css` | T17 |
| `regalo-cel`, `regalo-compu`, `regalo-dos-cel`, `regalo-dos-compu`, `regalo-una-cel` (`@prueba.mx`) | `scripts/e2e-prepare.ts` | T17 |
| `POLITICAS_APP`; `TERMS_URL` y `PRIVACY_URL` pasan a la web | `src/lib/alumna/legal.ts` | T19 |

## Choques y preguntas (para el usuario)

1. **El boleto trae un renglón de mensaje de quien lo dio (Decidido 3: detenerse y preguntar).** `PINTA.glcor` de `mas-3e-l.js` tiene el control «El mensaje del estudio: con / sin», y el dibujo abre **con** mensaje («Feliz cumpleaños, Sofía. Nos encanta tenerte aquí.», en el talón del boleto). Los altos de `DIBUJO-l` §3 (531 y 581) son con mensaje. Además, el boleto **no firma** «El equipo de LÜMA» (solo la variante de la foto, que no se eligió), aunque el Decidido 3 dice que sí. Hoy el panel no tiene dónde escribir el mensaje. El plan programa el boleto **sin mensaje y sin firma** (453 a 390, `l-cor-390-sin`). ¿Así, o quiere el mensaje? Si lo quiere, falta dibujar dónde lo escribe el equipo en el panel.
2. **El disparador de `package_sale` no deja marcar la cortesía (afecta a la T11).** `package_sale_no_change()` (`drizzle/0022_panel-alumnas.sql`, renglones 77 a 82) rechaza todo `UPDATE`: ni la `0028` podría marcar las viejas con `UPDATE`, ni la T17 marcar las nuevas. Propuesta para la `0028`: (a) agregar la columna con `ADD COLUMN "cortesia_vista_at" timestamp with time zone DEFAULT now()` y enseguida `ALTER COLUMN "cortesia_vista_at" DROP DEFAULT` (las existentes quedan vistas sin disparar el `UPDATE`; las nuevas, en null); (b) cambiar la función para que deje pasar solo esa marca:
   ```sql
   CREATE OR REPLACE FUNCTION package_sale_no_change() RETURNS trigger AS $$
   BEGIN
     -- Lo único que se edita: marcar como vista una cortesía (G1), una sola vez y sin tocar nada más.
     IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'package_sale'
        AND OLD.cortesia_vista_at IS NULL AND NEW.cortesia_vista_at IS NOT NULL
        AND (to_jsonb(NEW) - 'cortesia_vista_at') = (to_jsonb(OLD) - 'cortesia_vista_at') THEN
       RETURN NEW;
     END IF;
     RAISE EXCEPTION 'Las ventas y sus pagos no se editan ni se borran';
   END;
   $$ LANGUAGE plpgsql;
   ```
   La prueba de Postgres de la T17 (paso 2, último caso) comprueba que lo demás sigue cerrado. Es de dinero: que lo vea Fable en la T22.
3. **«Reserva confirmada» cuando reserva el estudio por ella.** Lo aprobado dice «fuera «Reserva confirmada»» sin distinguir; el encargo dice «cuando lo hizo ella». El plan quita el de ella (también al tomar su lugar de la lista de espera) y **deja** el que nace cuando el estudio reserva por ella (panel, llegada con aviso), como se queda «El estudio cambió tu reserva». Pero la `0028` (Decidido 4) borra **todos** los `reserva_hecha` viejos, también los del estudio. ¿Se quita también el del estudio? Si sí, en la T9 se borra `notices.reservaHecha` y sus dos `if`.
4. **La siembra de las fotos trae «Reservaste tu clase» en la campana** (`scripts/e2e-prepare.ts:288`). La T9 lo quita: las fotos de la campana del 2e en la Red tendrán un renglón menos.
5. **El aviso de ejemplo al abrir desde el inicio.** El dibujo dice «Tu clase es hoy a las 6:00 PM con Valeria. Reformer 3.», pero ella todavía no tiene clase y Valeria no es coach del estudio. El plan arma el ejemplo con la hora y la coach de la siguiente clase del estudio y «Reformer 3»; sin clases, «Tu clase es hoy a las 6:00 PM. Reformer 3.». ¿Así, o un texto fijo?
6. **Qué hoja sale primero al abrir.** Solo «primero el regalo y los avisos otro día» está aprobado. El plan pone: lugar liberado, meta, regalo y avisos, una por apertura (el regalo espera sin marcarse; los avisos esperan a otro día).
7. **«¿Te recordamos tu clase?» de Reserva hecha se queda como hoy** (título «tu clase», etiqueta «Con la app en tu inicio», ejemplo con «ahora»): sigue saliendo en computadora y en Android sin instalar; en un iPhone instalado ya no sale, porque se preguntó al abrir. ¿Se iguala a la nueva («tus clases», «ejemplo»)? No está dibujado. Tampoco está dibujada la hoja nueva en computadora instalada: ahí no sale.
8. **iPad.** La hoja «Pon LÜMA» de Reserva hecha no está dibujada en iPad (ventana de tableta): en iPad no sale, como hoy; solo la página `/instalar` lleva sus pasos. Un iPad dentro de Chrome u otra app ve «Primero ábrela en Safari», con «El navegador de tu iPhone» en el paso 2 (texto de hoy).
9. **`/instalar` en tableta.** En `l-ipa-768` la marca y el contenido van a 128 de la orilla con 512 de ancho; hoy la marca va a 20 y el contenido mide 520 a 124. El plan lo pone como el dibujo de 600 a 1023 px, lo que cambia también la página en tabletas Android (no dibujadas).
10. **Cortesía de Ilimitado.** El boleto enseña un número de clases y no está dibujado sin él: esas cortesías no sacan la hoja (ni se marcan). ¿Se dibuja?
11. **Cortesía por ajuste** (clases agregadas a un paquete con motivo «cortesía», `package_adjustment`) no es una venta: no saca la hoja. Lo aprobado habla de «dar un paquete de cortesía».
12. **Términos y Privacidad.** `web-horario-paquetes` todavía no está en `main` de la web (revisado el 2026-12-15): la T19 se aparta hasta que suba. Además: el renglón «Términos y privacidad · Los mismos de la web» de Tu cuenta, ¿también lleva a la web? Si sí, la página `/cuenta/politicas` queda sin ligas: ¿se borra? El plan solo cambia las ligas de Tus datos y del permiso de salud.
13. **El hueco de la ✕ mientras pregunta el iPhone.** El dibujo lo pone de 40 (`.gl-hueco`), pero la ✕ de la app en celular mide 44: el plan guarda 44 (más su aire) para que el título no se mueva, que es lo que pide el dibujo.

## T10 · Traer `reservas-acceso` (la sesión, Opus high · sola, cuando la contraseña cierre su T12)

Espera el aviso de la sesión «Contraseña de la alumna» con el commit de su T12 (o mirar `git -C <W> log --oneline -5 reservas-acceso`). Hasta entonces corren las tandas que no la necesitan.

- [ ] **Paso 1:** `git -C <W> status --short` limpio (las tareas de antes, con su commit).
- [ ] **Paso 2:** `git -C <W> merge --no-ff reservas-acceso -m "Trae reservas-acceso (<commit>, contraseña de la alumna tras su T12) a la primera crítica de la alumna"`. Es una mezcla de trabajo dentro de la rama (no una unión a `reservas-2`): lleva su commit propio. Si choca, se resuelve dejando **lo de `reservas-acceso`** en sus archivos del reparto, y lo de esta rama en los suyos. Si choca en un archivo que los dos tocan sin estar en el reparto, se detiene y se pregunta.
- [ ] **Paso 3:** `P install --frozen-lockfile` (por si cambió el lockfile), `P exec tsc --noEmit -p .`, `P lint`, `P test` en verde.
- [ ] **Paso 4:** `ls <W>\drizzle\*.sql | tail -2` termina en la `0027`; ninguna otra rama trajo una `0028` a `origin/reservas-2` (`git -C <W> fetch origin` y `git -C <W> ls-tree --name-only origin/reservas-2 drizzle/ | tail -3`). Si ya hay una `0028` en `reservas-2`, se detiene y se avisa: la de esta rama se renumera con el OK del usuario.
- [ ] **Paso 5:** confirmar en el código que el `<ASheet teclado>` de `EntrarFlow` cubre las vistas `paso` (`grep -n "ASheet" <W>\src\app\alumna\entrar\entrar-flow.tsx`). Se anota en el estado; si no, se le pide a la sesión de la contraseña (T16 lo necesita).
- [ ] **Paso 6:** el estado: commit de la mezcla y lo de los pasos 4 y 5.

## Parte a · migración, registro y cuenta

Todas estas tareas van **después de la T10** (traer `reservas-acceso`). Antes de empezar cada una, `git -C <W> log --oneline -1 reservas-acceso` y `git -C <W> merge-base --is-ancestor reservas-acceso HEAD` (debe dar 0): si no, la T10 no está hecha y la tarea espera.

Las tandas de esta parte (a1 a a5) se cuentan aparte de las del resto del plan; el orden y lo que va a la vez está en la tabla de cada tarea y al final, en «Nombres compartidos de esta parte».

| Tarea | Tanda | Va a la vez con | Por qué en fila |
|---|---|---|---|
| T11 | a1, sola | nada | migración: una a la vez en el worktree |
| T12 | a2 | T15 (solo el código; las fotos en fila) | — |
| T15 | a2 | T12 | — |
| T13 | a3 | nada de esta parte | toca `hoja-dato.tsx` y `mis-datos.ts`, que deja la T12 |
| T14 | a4 | nada de esta parte | toca `profile-step.tsx`, que deja la T13 |
| T16 | a5 | nada de esta parte | toca `profile-step.tsx`, `conocete-step.tsx` y `hoja-dato.tsx` |

---

## T11 · Migración `0028`: el contacto pasa a `student`, la cortesía vista y los avisos viejos (Opus, xhigh · tanda a1, sola)

**Archivos:** `src/db/schema/booking.ts`, `src/db/schema/student-auth.ts`; nuevos `drizzle/0028_contacto-y-cortesia.sql`, `drizzle/meta/0028_snapshot.json`, `drizzle/meta/_journal.json` (los escribe drizzle-kit; el SQL se completa a mano); nuevo `src/lib/alumna/contacto-emergencia.ts`; cambian `src/lib/alumna/health.ts`, `src/lib/alumna/student.ts`, `src/lib/equipo/dia.ts`, `scripts/e2e-prepare.ts`; pruebas: nuevas `tests/pg/migracion-0028.pg.test.ts`, `tests/alumna-contacto-emergencia.test.ts`, `tests/helpers/contacto.ts`; cambian `tests/alumna-health.test.ts`, `tests/casos-fable-2f.test.ts`, `tests/schema-reservas-2b.test.ts`, `tests/panel-alumnas-esquema.test.ts`, `tests/alumna-session.test.ts`, `tests/alumna-primera-vez-textos.test.ts`, `tests/equipo-dia.test.ts`, `tests/equipo-ficha.test.ts`, `tests/equipo-alumna-clase.test.ts`, `tests/equipo-clases.test.ts`, `tests/equipo-reservas.test.ts`, `tests/equipo-acciones.test.ts`, `tests/equipo-acciones-alumnas.test.ts`.

**Dibujo:** no hay nada que se vea. Decidido 1, 2 y 4 del plan. El panel enseña el contacto **con el mismo permiso de hoy** (`saludDe`, que llaman `dia.ts`, `ficha.ts` y `alumna-clase.ts` solo con el permiso de salud): cambia de dónde se lee, no quién lo ve.

**Choque abierto (ver «Choques y preguntas», 1):** `package_sale` es de solo agregar (disparador `package_sale_no_change` de la `0022`: ningún UPDATE ni DELETE). Marcar una cortesía como vista es un UPDATE. Este paso escribe la salida que se propone (el disparador deja cambiar **solo** `cortesia_vista_at`, de vacío a una hora, y solo en cortesías); **no se ejecuta el Paso 4 sin la respuesta del usuario**. Si elige otra forma (columna en `student_package` o tabla aparte), se reescriben los pasos 3, 4 y 5 con ella antes de seguir.

- [ ] **Paso 1: la prueba de la migración, que falla.** Crear `tests/pg/migracion-0028.pg.test.ts`:

```ts
// tests/pg/migracion-0028.pg.test.ts
import { rmSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La 0028 (primera crítica de la alumna, Decidido 1, 2 y 4): el contacto de emergencia pasa de `student_health` a `student`
 * (se copia y se borran las columnas viejas), `package_sale.cortesia_vista_at` con las cortesías que ya existen marcadas
 * como vistas (el disparador de solo agregar deja cambiar solo eso) y fuera los avisos «Reserva confirmada» y
 * «Cambiaste tu reserva». «El estudio cambió tu reserva», del mismo tipo, se queda.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0027: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0027 = carpetaAntesDe('contacto-y-cortesia');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0027, { recursive: true, force: true });
});

const columnas = async (db: Db, tabla: string) =>
  (
    await db.execute<{ c: string }>(
      sql`select column_name as c from information_schema.columns where table_name = ${tabla} and column_name in ('emergency_name', 'emergency_phone', 'cortesia_vista_at') order by column_name`,
    )
  ).rows.map((r) => r.c);

const PT = '00000000-0000-4000-8000-000000000001';
const PK = (n: number) => `00000000-0000-4000-8000-00000000001${n}`;
const VENTA = (n: number) => `00000000-0000-4000-8000-00000000002${n}`;

describe('0028: el contacto a student, la cortesía vista y los avisos viejos', () => {
  it('con todas las migraciones: el contacto vive en student y la venta trae cortesia_vista_at', async () => {
    expect(await columnas(ctx.db, 'student')).toEqual(['emergency_name', 'emergency_phone']);
    expect(await columnas(ctx.db, 'student_health')).toEqual([]);
    expect(await columnas(ctx.db, 'package_sale')).toEqual(['cortesia_vista_at']);
  });

  it('sobre una base en la 0027 con datos: copia el contacto, marca las cortesías y borra solo los dos avisos', async () => {
    await ctx.db.execute(sql.raw('create database "hasta0027"'));
    const db = createDb(ctx.url.replace(/\/luma$/, '/hasta0027'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0027 });
    expect(await columnas(db, 'student')).toEqual([]);

    await db.execute(sql`insert into student (id, name, email, email_verified) values ('a1', 'Sofía', 'sofia@prueba.mx', true), ('a2', 'Carla', 'carla@prueba.mx', true), ('a3', 'Elsa', 'elsa@prueba.mx', true)`);
    // a1 con contacto; a2 con salud y sin contacto; a3 sin fila de salud.
    await db.execute(sql`insert into student_health (student_id, has_injury, injury, pregnant, emergency_name, emergency_phone) values ('a1', false, '', false, 'Laura Martínez', '+52 998 301 7722'), ('a2', true, 'Rodilla', false, '', '')`);
    await db.execute(sql`insert into package_type (id, key, name, price_cents, classes, validity_days, sort_order) values (${PT}, 'p8', '8 clases', 210000, 8, 30, 1)`);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(1)}, 'a1', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion'), (${PK(2)}, 'a2', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
    // Una cortesía y una venta cobrada.
    await db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values (${VENTA(1)}, ${PK(1)}, 'a1', 0, 210000, true, now()), (${VENTA(2)}, ${PK(2)}, 'a2', 210000, 210000, false, now())`);
    await db.execute(sql`insert into student_notification (student_id, kind, title, href, dedupe_key) values
      ('a1', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:1'),
      ('a1', 'reserva_cambiada', 'Cambiaste tu reserva', '/mis-clases', 'cambio:1:1'),
      ('a1', 'reserva_cambiada', 'El estudio cambió tu reserva', '/mis-clases', 'cambio:1:2'),
      ('a2', 'recordatorio', 'Tu clase es mañana', '/mis-clases', 'recordatorio:1')`);

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

    const contactos = await db.execute<{ id: string; n: string; t: string }>(sql`select id, emergency_name as n, emergency_phone as t from student order by id`);
    expect(contactos.rows).toEqual([
      { id: 'a1', n: 'Laura Martínez', t: '+52 998 301 7722' },
      { id: 'a2', n: '', t: '' },
      { id: 'a3', n: '', t: '' },
    ]);
    expect(await columnas(db, 'student_health')).toEqual([]);
    // Lo demás de su salud no se tocó.
    const salud = await db.execute<{ id: string; i: string }>(sql`select student_id as id, injury as i from student_health order by student_id`);
    expect(salud.rows).toEqual([{ id: 'a1', i: '' }, { id: 'a2', i: 'Rodilla' }]);

    const ventas = await db.execute<{ id: string; vista: boolean }>(sql`select id::text, cortesia_vista_at is not null as vista from package_sale order by id`);
    expect(ventas.rows).toEqual([{ id: VENTA(1), vista: true }, { id: VENTA(2), vista: false }]);

    const avisos = await db.execute<{ t: string }>(sql`select title as t from student_notification order by title`);
    expect(avisos.rows.map((r) => r.t)).toEqual(['El estudio cambió tu reserva', 'Tu clase es mañana']);
  });

  it('el disparador: una cortesía se marca vista una sola vez; lo demás de la venta sigue sin cambiar ni borrarse', async () => {
    const db = createDb(ctx.url.replace(/\/luma$/, '/hasta0027'));
    abiertas.push(db);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(3)}, 'a3', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
    await db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values (${VENTA(3)}, ${PK(3)}, 'a3', 0, 210000, true, now())`);
    const cambia = (q: ReturnType<typeof sql>) => db.execute(q);
    // La nueva sale sin ver; se marca una vez.
    await cambia(sql`update package_sale set cortesia_vista_at = now() where id = ${VENTA(3)}`);
    // Otra vez, a otra hora: no.
    await expect(cambia(sql`update package_sale set cortesia_vista_at = now() + interval '1 day' where id = ${VENTA(3)}`)).rejects.toThrow(/no se editan ni se borran/);
    // De vuelta a vacío: no.
    await expect(cambia(sql`update package_sale set cortesia_vista_at = null where id = ${VENTA(3)}`)).rejects.toThrow(/no se editan ni se borran/);
    // Una venta cobrada no se marca.
    await expect(cambia(sql`update package_sale set cortesia_vista_at = now() where id = ${VENTA(2)}`)).rejects.toThrow(/no se editan ni se borran/);
    // Marcarla y de paso cambiar otra columna: no.
    await expect(cambia(sql`update package_sale set cortesia_vista_at = now(), list_price_cents = 1 where id = ${VENTA(2)}`)).rejects.toThrow(/no se editan ni se borran/);
    // Ni editar ni borrar, como siempre.
    await expect(cambia(sql`update package_sale set list_price_cents = 1 where id = ${VENTA(3)}`)).rejects.toThrow(/no se editan ni se borran/);
    await expect(cambia(sql`delete from package_sale where id = ${VENTA(3)}`)).rejects.toThrow(/no se editan ni se borran/);
  });
});
```

  `rejects.toThrow(/…/)`: con `db.execute` el texto del disparador puede venir en `cause` (Drizzle lo envuelve: «Failed query: …»). Si `toThrow` no lo encuentra, usar `rejects.toMatchObject({ cause: { message: expect.stringMatching(/no se editan ni se borran/) } })`, como `tests/panel-alumnas-esquema.test.ts`.

- [ ] **Paso 2:** `P test:pg tests/pg/migracion-0028.pg.test.ts` → FALLA (`No encontré la migración contacto-y-cortesia`).

- [ ] **Paso 3: el esquema.** En `src/db/schema/booking.ts`, en `student`, después de `passwordOfferedAt` (lo trae la `0027` de la T10; si el nombre quedó otro, después de esa columna):

```ts
    /**
     * Su contacto de emergencia (primera crítica de la alumna, PC5; Decidido 1): vive aquí, aparte de su salud, y lo cambia
     * en Mis datos. Vacío si no lo ha dado. Lo lee el equipo con el permiso de salud (`saludDe`); borrar su salud no lo toca.
     */
    emergencyName: text('emergency_name').notNull().default(''),
    /** Con lada de país, como `phone`: "+52 998 301 7722". */
    emergencyPhone: text('emergency_phone').notNull().default(''),
```

  En `packageSale`, después de `soldBy`:

```ts
    /**
     * Cuándo vio la alumna su cortesía (la hoja «Te regalamos clases», primera crítica, G1; Decidido 2). Vacío: aún no la ve.
     * Es lo único que el disparador deja cambiar en una venta, una vez y solo en cortesías (`package_sale_solo_vista`, 0028).
     */
    cortesiaVistaAt: ts('cortesia_vista_at'),
```

  Y cambiar la última frase del comentario de `packageSale` («Solo de agregar: un disparador impide editarla o borrarla.») por «Solo de agregar: un disparador impide editarla o borrarla, salvo marcar la cortesía vista (`cortesiaVistaAt`).».

  En `src/db/schema/student-auth.ts`, en `studentHealth`, borrar las dos líneas `emergencyName: …` y `emergencyPhone: …`.

- [ ] **Paso 4: la migración.** `P exec drizzle-kit generate --name contacto-y-cortesia`. drizzle-kit **no** pregunta por renombrar (las columnas nuevas y las que se van están en tablas distintas); si pregunta, **se detiene** y se avisa. Esperado: `drizzle/0028_contacto-y-cortesia.sql` con estas cinco sentencias (el orden puede variar) y `_journal.json` con `"idx": 28, "tag": "0028_contacto-y-cortesia"`:

```sql
ALTER TABLE "package_sale" ADD COLUMN "cortesia_vista_at" timestamp with time zone;
ALTER TABLE "student" ADD COLUMN "emergency_name" text DEFAULT '' NOT NULL;
ALTER TABLE "student" ADD COLUMN "emergency_phone" text DEFAULT '' NOT NULL;
ALTER TABLE "student_health" DROP COLUMN "emergency_name";
ALTER TABLE "student_health" DROP COLUMN "emergency_phone";
```

  Si sale cualquier otra sentencia, **se detiene** y se avisa (el esquema y la base no estaban iguales). Luego se reescribe el archivo a mano, **en este orden** (los datos se copian antes de borrar las columnas viejas, el disparador cambia antes de marcar las cortesías):

```sql
ALTER TABLE "student" ADD COLUMN "emergency_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "emergency_phone" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "package_sale" ADD COLUMN "cortesia_vista_at" timestamp with time zone;--> statement-breakpoint
-- Paso de datos escrito a mano (primera crítica de la alumna, T11; Decidido 1, 2 y 4). Si se vuelve a generar esta migración, pegar de nuevo las sentencias de aquí hasta el DELETE en el mismo lugar: entre los ADD COLUMN y los DROP COLUMN.
-- 1. El contacto de emergencia pasa a student (antes de borrar sus columnas de student_health).
UPDATE "student" SET "emergency_name" = h."emergency_name", "emergency_phone" = h."emergency_phone" FROM "student_health" h WHERE h."student_id" = "student"."id" AND (h."emergency_name" <> '' OR h."emergency_phone" <> '');--> statement-breakpoint
-- 2. La venta sigue siendo de solo agregar, salvo marcar una cortesía como vista: de vacío a una hora, una vez, y nada más en esa fila.
CREATE FUNCTION package_sale_solo_vista() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.cortesia AND OLD.cortesia_vista_at IS NULL AND NEW.cortesia_vista_at IS NOT NULL
     AND (to_jsonb(NEW) - 'cortesia_vista_at') = (to_jsonb(OLD) - 'cortesia_vista_at') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Las ventas y sus pagos no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER "package_sale_no_change" ON "package_sale";--> statement-breakpoint
CREATE TRIGGER package_sale_no_change BEFORE UPDATE OR DELETE ON "package_sale" FOR EACH ROW EXECUTE FUNCTION package_sale_solo_vista();--> statement-breakpoint
-- 3. Las cortesías que ya existen cuentan como vistas: la hoja sale solo con las que se den después (Decidido 2).
UPDATE "package_sale" SET "cortesia_vista_at" = now() WHERE "cortesia" AND "cortesia_vista_at" IS NULL;--> statement-breakpoint
-- 4. Fuera los avisos «Reserva confirmada» y «Cambiaste tu reserva» (G4). «El estudio cambió tu reserva» es del mismo tipo y se queda (Decidido 4).
DELETE FROM "student_notification" WHERE "kind" = 'reserva_hecha' OR ("kind" = 'reserva_cambiada' AND "title" = 'Cambiaste tu reserva');--> statement-breakpoint
ALTER TABLE "student_health" DROP COLUMN "emergency_name";--> statement-breakpoint
ALTER TABLE "student_health" DROP COLUMN "emergency_phone";
```

  `package_sale_payment` sigue con `package_sale_no_change()` (la función de la `0022` no se toca). El `snapshot` no sabe de disparadores: no se edita.

- [ ] **Paso 5:** `P test:pg tests/pg/migracion-0028.pg.test.ts` → PASA. Además `P test tests/panel-alumnas-esquema.test.ts tests/schema-reservas-2b.test.ts` (PGlite migra con la carpeta) tras el Paso 9.

- [ ] **Paso 6: el contacto, en su propio archivo.** Crear `src/lib/alumna/contacto-emergencia.ts`:

```ts
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

/*
 * El contacto de emergencia de la alumna (primera crítica, PC5; Decidido 1). Vive en `student`, aparte de su salud: lo
 * escribe ella en Mis datos y el equipo lo lee con el permiso de salud (`saludDe`, src/lib/equipo/dia.ts). Borrar sus datos
 * de salud no lo toca. Nada de aquí va a la bitácora ni al registro del servidor.
 */

/** Nombre hasta 80 letras y celular que se pueda leer; los dos pueden ir vacíos (así se quita). La revisión de siempre. */
export const contactoSchema = z.object(
  {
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
  },
  { error: 'Revisa los datos.' },
);

export type ContactoEmergencia = { nombre: string; telefono: string };

/** Mis datos › «Tu contacto de emergencia» › «Guardar». */
export async function saveEmergencyContact(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(contactoSchema, raw);
  const rows = await db.update(student).set({ ...input, updatedAt: now }).where(eq(student.id, studentId)).returning({ id: student.id });
  if (rows.length === 0) throw new UserFacingError('No encontramos tu cuenta. Entra de nuevo.');
}

/** El contacto de varias alumnas, para el equipo (`saludDe`). Las que no tienen no vienen. */
export async function getEmergencyContacts(db: DbOrTx, studentIds: string[]): Promise<Map<string, ContactoEmergencia>> {
  if (studentIds.length === 0) return new Map();
  const rows = await db
    .select({ id: student.id, nombre: student.emergencyName, telefono: student.emergencyPhone })
    .from(student)
    .where(inArray(student.id, [...new Set(studentIds)]));
  return new Map(rows.filter((r) => r.nombre || r.telefono).map((r) => [r.id, { nombre: r.nombre, telefono: r.telefono }]));
}
```

- [ ] **Paso 7: la salud, sin el contacto.** En `src/lib/alumna/health.ts`:
  - En `healthSchema`, borrar `emergencyName` y `emergencyPhone` (el bloque de `emergencyPhone` entero). `normalizePhone` deja de usarse: quitar su `import`.
  - En el comentario de `saveHealthSchema`, quitar «; el contacto de emergencia puede ir vacío».
  - En `type Health`, borrar `emergencyName: string;` y `emergencyPhone: string;`.
  - En `toHealth`, borrar sus dos renglones, y cambiar el comentario a «Con el permiso retirado nadie lee lesión ni embarazo (2026-12-01).».
  - En el comentario de `getHealth`, borrar «; el contacto de emergencia sí se queda».
  - En `saveHealth`, `data` queda `{ hasInjury: input.hasInjury, injury: input.injury, pregnant: input.pregnant }`.
  - En el comentario de `withdrawHealth`, «y el contacto de emergencia se queda» pasa a «(el contacto de emergencia vive en `student` y no se toca)».

  Una petición vieja que todavía mande `emergencyName` o `emergencyPhone` a `saveHealthAction` no falla: `z.object` quita lo que no conoce.

- [ ] **Paso 8: la alumna lo trae, y el panel lo lee de su lugar.**
  - `src/lib/alumna/student.ts`: en `type Alumna`, después de `birthDate`, agregar:

```ts
  /** Su contacto de emergencia (Mis datos); vacíos si no lo ha dado. */
  emergencyName: string;
  emergencyPhone: string;
```

    y en `loadAlumna`, después de `birthDate: row.birthDate,`: `emergencyName: row.emergencyName,` y `emergencyPhone: row.emergencyPhone,`.
  - `src/lib/equipo/dia.ts`: `import { getEmergencyContacts } from '@/lib/alumna/contacto-emergencia';` junto a `getHealthMany`, y `saludDe` queda así (el mismo permiso: quien la llama ya lo revisó):

```ts
/**
 * Lo de salud para el equipo: lesión y embarazo por `getHealthMany` (la única lectura de la salud), solo con el permiso en
 * pie (`getHealth` ya los vacía si lo retiró); el contacto de emergencia, de `student` (0028), aunque haya retirado el permiso
 * o nunca haya llenado su salud (decisión 7). Lo llama quien ya revisó el permiso de salud. Si no queda nada que enseñar, no
 * viene. Nada de esto va al registro, a la bitácora ni a un error.
 */
export async function saludDe(db: DbOrTx, ids: string[]): Promise<Map<string, SaludParaEquipo>> {
  const out = new Map<string, SaludParaEquipo>();
  if (ids.length === 0) return out;
  const [saludes, contactos] = await Promise.all([getHealthMany(db, ids), getEmergencyContacts(db, ids)]);
  for (const id of new Set(ids)) {
    const h = saludes.get(id);
    const conPermiso = !!h && h.consentAt !== null;
    const s: SaludParaEquipo = {
      lesion: conPermiso && h.hasInjury === true && h.injury ? h.injury : null,
      embarazo: conPermiso && h.pregnant === true,
      emergencia: contactos.get(id) ?? null,
    };
    if (s.lesion || s.embarazo || s.emergencia) out.set(id, s);
  }
  return out;
}
```

    (TypeScript no estrecha `h` dentro de `conPermiso &&`: si `tsc` se queja, `conPermiso && h!.hasInjury === true && h!.injury ? h!.injury : null` y `conPermiso && h!.pregnant === true`.)
  - `grep -rn "emergencyName\|emergencyPhone\|emergency_name" src` debe dar solo `src/db/schema/booking.ts`, `src/lib/alumna/contacto-emergencia.ts`, `src/lib/alumna/student.ts`, y los de la pantalla que cambia la T12 (`conocete-form.tsx`, `conocete-step.tsx`). Esos dos siguen compilando (mandan llaves de más que el servidor ignora) y **hasta la T12 el contacto que se escriba en el alta no se guarda**: la T12 va enseguida y la rama no se une en medio.

- [ ] **Paso 9: las semillas.** En `scripts/e2e-prepare.ts` (leer los renglones tal como quedaron tras la T10, que también toca este archivo; buscar con `grep -n "emergencyName" scripts/e2e-prepare.ts`):
  - En el bloque de Sofía y Carla (`for (const email of ['sofia@prueba.mx', 'carla@prueba.mx'])`), el `insert(studentHealth)` pierde `emergencyName: '', emergencyPhone: '', `.
  - El de Fany (`studentId: fany.id`) pierde `emergencyName: 'Luis', emergencyPhone: '+52 998 000 0000', ` y, en el renglón siguiente, `await db.update(student).set({ emergencyName: 'Luis', emergencyPhone: '+52 998 000 0000' }).where(eq(student.id, fany.id));`.
  - El de Laura (`studentId: enP8.Laura.id`) pierde `emergencyName: 'Marta', emergencyPhone: '+52 998 000 0001', ` y, en el renglón siguiente, `await db.update(student).set({ emergencyName: 'Marta', emergencyPhone: '+52 998 000 0001' }).where(eq(student.id, enP8.Laura.id));`.
  - La función `salud` (la que inserta en `saludA`) queda:

```ts
    const salud = async (studentId: string, s: { hasInjury: boolean; injury?: string; pregnant: boolean; emergencyName: string; emergencyPhone: string }) => {
      // El contacto vive en `student` desde la 0028; lo demás, en su salud.
      const { emergencyName, emergencyPhone, ...h } = s;
      await db.update(student).set({ emergencyName, emergencyPhone }).where(eq(student.id, studentId));
      return db.insert(saludA).values({ studentId, injury: '', ...h, consentAt: ahora, consentVersion: (await legalesA(db)).permisoSalud.version });
    };
```

    (sus llamadas, la de Sofía del panel, Lucía, Mariana y Sara, no cambian). `student` y `eq` ya están importados arriba.
  - `grep -n "emergency" scripts/e2e-prepare.ts` → solo los renglones de arriba.

- [ ] **Paso 10: las pruebas que leían el contacto en la salud.** Crear `tests/helpers/contacto.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';

/** El contacto de emergencia de una alumna de prueba: vive en `student` desde la 0028 (primera crítica de la alumna). */
export const ponContacto = (db: DbOrTx, studentId: string, emergencyName: string, emergencyPhone: string) =>
  db.update(student).set({ emergencyName, emergencyPhone }).where(eq(student.id, studentId));
```

  Y en cada prueba, todo `insert(studentHealth).values({ … emergencyName: X, emergencyPhone: Y, … })` pierde esas dos llaves; si X o Y no están vacíos, va enseguida `await ponContacto(db, <su studentId>, X, Y);` (importado de `./helpers/contacto`). Los lugares de hoy (`grep -rn "emergency" tests --include=*.ts`):

| Archivo | Renglones de hoy | Qué cambia |
|---|---|---|
| `tests/equipo-dia.test.ts` | 45 (`saludDeLaPrimera`), 95 a 101, 118, 180 | `saludDeLaPrimera` pasa a `async () => { await db.insert(studentHealth).values({ …sin contacto… }); await ponContacto(db, llena[0].studentId, 'Luis', '998 000 0000'); }`. En 95 a 101: contacto de `a` (Luis) y `c3` (Rosa) con `ponContacto`; `b` y `d` sin nada. 118 y 180, igual. Las aserciones de `emergencia` (106, 108, 170, 182) no cambian |
| `tests/equipo-ficha.test.ts` | 44 | `ponContacto(db, ana, 'Luis', '998 000 0000')` |
| `tests/equipo-alumna-clase.test.ts` | 58 | `ponContacto(db, ana, 'Luis', '998 000 0000')` |
| `tests/equipo-clases.test.ts` | 269 | `ponContacto(db, primera.studentId, 'Luis', '998 000 0000')` |
| `tests/equipo-reservas.test.ts` | 385 | `ponContacto(db, ana, 'Luis', <el celular de ese renglón>)` |
| `tests/equipo-acciones.test.ts` | 67, 145 | igual, con su `studentId` |
| `tests/equipo-acciones-alumnas.test.ts` | 39 y 40 | igual, con `ana` |
| `tests/schema-reservas-2b.test.ts` | 75 | el `toMatchObject` pierde `emergencyName: '', emergencyPhone: ''` |
| `tests/alumna-session.test.ts` | 333, 342 | las llamadas a `saveHealthAction` pierden `emergencyName: '', emergencyPhone: ''` |
| `tests/alumna-primera-vez-textos.test.ts` | 67 | igual |
| `tests/alumna-health.test.ts` | 17, 36, 82 a 86, 150 a 162, 170 a 186 | ver abajo |
| `tests/casos-fable-2f.test.ts` | 311 a 341 | ver abajo |

  `tests/alumna-health.test.ts`:
  - `SALUD` (17) pierde `emergencyName` y `emergencyPhone`; el `toMatchObject` de 36 también.
  - Se borra la prueba «el contacto de emergencia puede ir vacío, pero no con un celular a medias» (82 a 86) y «el contacto, si viene, se revisa como siempre…» (157 a 162): pasan a `tests/alumna-contacto-emergencia.test.ts` (Paso 11). En 152 a 154 («con «No» y «No», la casilla y el contacto vacío…»), el título pasa a «con «No» y «No» y la casilla, guarda y termina el alta» y el `toMatchObject` pierde las dos llaves.
  - «deja lesión y embarazo como «no contestó», retira el permiso y conserva el contacto de emergencia» (170): título «deja lesión y embarazo como «no contestó» y retira el permiso; el contacto, en `student`, ni se toca»; antes de `saveHealth`, `await ponContacto(db, id, 'Laura Martínez', '+52 998 112 2244');`; los dos `toMatchObject`/`toEqual` pierden las llaves del contacto; al final, `expect((await db.select({ n: student.emergencyName }).from(student).where(eq(student.id, id)))[0].n).toBe('Laura Martínez');`.
  - El `toEqual` de 185 pierde las dos llaves.

  `tests/casos-fable-2f.test.ts`, «borrar mis datos de salud»: `salud(injury)` pierde las dos llaves; antes del primer `saveHealth`, `await saveEmergencyContact(db, id, { emergencyName: CONTACTO, emergencyPhone: '998 112 2244' }, new Date('2026-11-25T15:00:00Z'));` (import de `@/lib/alumna/contacto-emergencia`); el `it` pasa a «…; el contacto sí, solo en student»; las dos aserciones `toEqual(['student_health'])` del `CONTACTO-MARCA` pasan a `toEqual(['student'])`; el `toMatchObject` final de `getHealth` pierde `emergencyName: CONTACTO`. El comentario de arriba («El contacto de emergencia se queda, y solo en su tabla.») pasa a «El contacto de emergencia vive en `student` y no se toca.».

- [ ] **Paso 11: la prueba del contacto y del panel.** Crear `tests/alumna-contacto-emergencia.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { getEmergencyContacts, saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';
import { saveHealth, withdrawHealth } from '@/lib/alumna/health';
import { saludDe } from '@/lib/equipo/dia';
import { createTestDb } from './helpers/db';

const NOW = new Date('2026-12-15T15:00:00Z');
let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

const fila = async () => (await db.select({ n: student.emergencyName, t: student.emergencyPhone }).from(student).where(eq(student.id, id)))[0];

describe('el contacto de emergencia, en student', () => {
  it('guarda el nombre limpio y el celular con su lada', async () => {
    await saveEmergencyContact(db, id, { emergencyName: ' Laura Martínez ', emergencyPhone: '998 301 7722' }, NOW);
    expect(await fila()).toEqual({ n: 'Laura Martínez', t: '+52 998 301 7722' });
  });

  it('puede ir vacío (así se quita), pero no con un celular a medias ni un nombre de más de 80', async () => {
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    await saveEmergencyContact(db, id, { emergencyName: '', emergencyPhone: '' }, NOW);
    expect(await fila()).toEqual({ n: '', t: '' });
    await expect(saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 31' }, NOW)).rejects.toMatchObject({ field: 'emergencyPhone' });
    await expect(saveEmergencyContact(db, id, { emergencyName: 'x'.repeat(81), emergencyPhone: '' }, NOW)).rejects.toMatchObject({ field: 'emergencyName', message: 'Es muy largo. Usa hasta 80 letras.' });
    await expect(saveEmergencyContact(db, id, null, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it('sin cuenta, lo dice', async () => {
    await expect(saveEmergencyContact(db, 'nadie', { emergencyName: 'Laura', emergencyPhone: '' }, NOW)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });

  it('borrar su salud no lo toca', async () => {
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    await saveHealth(db, id, { hasInjury: false, injury: '', pregnant: false, consent: true }, NOW);
    expect(await withdrawHealth(db, id, NOW)).toBe(true);
    expect(await fila()).toEqual({ n: 'Laura', t: '+52 998 301 7722' });
  });

  it('el equipo lo ve aunque no haya llenado su salud, y no ve a quien no lo dio', async () => {
    const otra = randomUUID();
    await db.insert(student).values({ id: otra, name: 'Carla', email: 'carla@prueba.mx' });
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    expect(await db.select().from(studentHealth)).toHaveLength(0);
    expect([...(await getEmergencyContacts(db, [id, otra])).keys()]).toEqual([id]);
    const s = await saludDe(db, [id, otra, id]);
    expect([...s.keys()]).toEqual([id]);
    expect(s.get(id)).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Laura', telefono: '+52 998 301 7722' } });
    expect(await saludDe(db, [])).toEqual(new Map());
  });
});
```

  Y en `tests/panel-alumnas-esquema.test.ts`, al final de «los pagos: … ventas y pagos no se editan ni se borran», antes de los dos `toHaveLength`:

```ts
    // 0028 (Decidido 2): de la venta solo se marca la cortesía vista, una vez; lo demás sigue sin cambiar.
    await db.update(packageSale).set({ cortesiaVistaAt: NOW }).where(eq(packageSale.id, cortesiaId));
    await expect(db.update(packageSale).set({ cortesiaVistaAt: null }).where(eq(packageSale.id, cortesiaId))).rejects.toMatchObject(blocked);
    await expect(db.update(packageSale).set({ cortesiaVistaAt: NOW }).where(eq(packageSale.id, saleId))).rejects.toMatchObject(blocked);
```

- [ ] **Paso 12: verde.** `P exec tsc --noEmit -p .`, `P lint`, `P test` (todas las de `vitest`: las de arriba y las que leen la salud), y `P test:pg tests/pg/migracion-0028.pg.test.ts tests/pg/panel.pg.test.ts tests/pg/panel-alumnas.pg.test.ts` (en fila con el navegador de este worktree). Esperado: todo en verde. `grep -rn "emergency" tests --include=*.ts` solo trae los renglones cambiados y los de las pruebas de navegador del alta y de Tu salud (las cambia la T12).

- [ ] **Paso 13: commit.** `git -C <W> add src/db/schema/booking.ts src/db/schema/student-auth.ts drizzle/0028_contacto-y-cortesia.sql drizzle/meta/0028_snapshot.json drizzle/meta/_journal.json src/lib/alumna/contacto-emergencia.ts src/lib/alumna/health.ts src/lib/alumna/student.ts src/lib/equipo/dia.ts scripts/e2e-prepare.ts tests/helpers/contacto.ts tests/pg/migracion-0028.pg.test.ts tests/alumna-contacto-emergencia.test.ts` más las pruebas de la tabla del Paso 10, y `git -C <W> commit -m "Migración 0028: el contacto de emergencia pasa a student, la cortesía vista y fuera los avisos «Reserva confirmada» y «Cambiaste tu reserva»"`.

---

## T12 · El contacto de emergencia sale del alta y vive en Mis datos (Opus, high · tanda a2, a la vez con T15)

**Archivos:** `src/lib/alumna/first-time.ts`, `src/app/alumna/entrar/conocete-step.tsx`, `src/components/alumna/conocete-form.tsx`, `src/components/alumna/cuenta/tu-salud.tsx` (solo comentarios), `src/components/alumna/cuenta/borrar-salud.tsx` y `src/lib/alumna/mis-datos.ts` (**solo con la respuesta del Choque 2**), `src/app/alumna/_acciones/perfil.ts`, `src/app/alumna/(app)/cuenta/datos/cargar.ts`, `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`, `src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx`; pruebas: `tests/alumna-first-time.test.ts`, `tests/alumna-mis-datos.test.ts`, `tests/e2e/alumna-helpers.ts` (`terminarConocete`), `tests/e2e/entrar.alumna.ts`, `tests/e2e/salud.alumna.ts`, `tests/e2e/casos-2f.alumna.ts`, `tests/e2e/capturas-2f.alumna.ts`, `tests/e2e/datos.alumna.ts`; provisional `tests/e2e/zz-fotos-critica-t12.alumna.ts`.

**Dibujo:** grupo 3 de `DIBUJO-l` (`l-con`, `l-mis`, `l-hco`, `l-sal`), §4 «Contacto», §6 «Contacto». Fuente: `mas-3e-l.js` renglones 205 a 236 (`saludL`, `contactoL`, `misDatL`, `hojaDatoL`, `ctoL`, `saludCtaL`). Fotos: `D\shots\l\l-con-*.png`, `l-mis-*.png`, `l-hco-*.png`, `l-sal-*.png`.

**Valores que se miden:**

| Pieza | Valor (del dibujo) |
|---|---|
| Conócete (alta) | una página: «Paso 2 de 2 · Tu salud», «Cuéntale a tu coach cómo llegas.», las dos preguntas, la casilla y el botón «Guardar y elegir mi lugar» (si viene de una clase) o «Guardar»; sin «Ahora no» ni la parte del contacto |
| Alto de Conócete | 390 × 844: abre 426, la más alta (con «Sí» y su cuadro) 520; 360 × 740: 433 / 527 (§3) |
| Tus datos | el letrero dice «Paso 1 de 2 · Tus datos» |
| Renglón de Mis datos | el último de la tarjeta «Tus datos» (después de Correo): ícono `Phone` (Lucide) en su círculo, «Contacto de emergencia», y «Sin contacto» con «Agregar», o «Laura Martínez» y el celular sin lada («998 301 7722») en peso normal y gris (`--a-txt2`), que no se parte, con «Cambiar» (`.gl-cto b i`) |
| Nombre de la liga para el lector | «Agregar tu contacto de emergencia» / «Cambiar tu contacto de emergencia» |
| Hoja del contacto | rótulo «Mis datos», título «Tu contacto de emergencia», ✕; «Su nombre» (ejemplo «Nombre») y «Su celular» (ejemplo «998 000 0000», teclado de teléfono), **uno por renglón**, 14 px entre los dos (`.gl-edc`); «Guardar»; guardando: «Guardando…», los campos quietos y sin ✕ (ver Choque 5 para el hueco) |
| Alto de la hoja | 390 × 844: 396 (vacía y llena) y 423 con el error; 360 × 740: 396 / 423 (§3) |
| Error del celular corto | «A su celular le faltan números: son 10.» bajo «Su celular» |
| Aviso al guardar | «Listo: guardamos tu contacto.» (el mismo aviso de arriba de los demás datos) |
| Tu salud de la cuenta | sin «Tu contacto de emergencia»; solo la fecha del permiso, las preguntas, la casilla y «Guardar» |
| Tableta y computadora | ventana de 520 al centro; en computadora el renglón va en la misma tarjeta (`l-mis-1280`); en tableta, en su columna (`l-mis-768`) |

- [ ] **Paso 1: la primera vez, en dos pasos.** En `src/lib/alumna/first-time.ts`:
  - el comentario de `pages` termina en «… una sola página con el nombre del paso. Conócete es una sola página, «Tu salud» (primera crítica, PC5: el contacto pasó a Mis datos).»
  - la fila de Conócete queda `{ key: 'conocete', name: 'Conócete', order: 90, applies: () => true, done: (a) => a.healthAskedAt !== null, pages: ['Tu salud'] },` y su comentario de arriba «Guardarla deja la fecha: ya no se le pide. No se salta: lesión, embarazo y la casilla son obligatorios.».
  - el comentario de `FirstTimeStep` («`pages`: el nombre de cada una (la segunda es la `n + 1`)») queda igual.

  En `tests/alumna-first-time.test.ts`: «una alumna nueva empieza en Tus datos: paso 1 de 2» con `{ key: 'datos', name: 'Tus datos', n: 1, of: 2, pages: ['Tus datos'] }`; «con sus datos sigue Conócete, en una página: «Paso 2 de 2 · Tu salud»» con `{ key: 'conocete', name: 'Conócete', n: 2, of: 2, pages: ['Tu salud'] }`; en «un paso que se agrega en medio», `of: 3` en las dos primeras y `{ key: 'conocete', name: 'Conócete', n: 3, of: 3, pages: ['Tu salud'] }`; en «un paso que no le toca», `{ key: 'conocete', name: 'Conócete', n: 2, of: 2, pages: ['Tu salud'] }`. `P test tests/alumna-first-time.test.ts` → FALLA antes del cambio, PASA después.

- [ ] **Paso 2: el formulario de salud, sin contacto.** En `src/components/alumna/conocete-form.tsx`:
  - `ConoceteData` queda `{ hasInjury: boolean | null; injury: string; pregnant: boolean | null; consent: boolean }`.
  - Se borran `CONOCETE_CELULAR_CORTO`, `celularCorto`, los estados `emergencyName` y `emergencyPhone`, el bloque `if (parte === 'contacto') { … }` entero, el `fieldset` de «Tu contacto de emergencia» (`{contacto ? (…) : null}`), la constante `contacto` y el `import` de `Smartphone`, `ALabel`, `AInput` y `displayPhone` si ya no se usan.
  - `local` queda `useState<{ field: 'consent'; message: string } | null>(null)`; en `submit` se borra el renglón `if (parte === 'contacto' && celularCorto(…)) …` y el `onSubmit` manda `{ hasInjury, injury: hasInjury ? injury : '', pregnant, consent }`; `general` revisa `!['injury', 'consent'].includes(error.field ?? '')`.
  - `parte?: 'todo' | 'salud'`, con el comentario: «Conócete de la primera vez (`salud`): las dos preguntas y el permiso, con su liga al Aviso de privacidad. `todo`, Tu salud de la cuenta: lo mismo, con el aviso de la casilla colgado de ella de 768 para arriba. El contacto de emergencia vive en Mis datos (primera crítica, PC5).». `const salud = parte !== 'contacto'` desaparece: las preguntas van siempre (el `if (salud)` del `submit` se quita y su cuerpo queda).
  - El comentario de `ConoceteForm` pierde «el contacto de emergencia».

  `grep -rn "CONOCETE_CELULAR_CORTO\|parte=\"contacto\"" src tests` → nada.

- [ ] **Paso 3: Conócete en una página.** `src/app/alumna/entrar/conocete-step.tsx` queda:

```tsx
'use client';

import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { saveHealthAction } from '../_acciones/salud';
import type { StepScreenProps } from './entrar-flow';

/**
 * Conócete, el último paso de la primera vez, en una sola página (primera crítica de la alumna, PC5; `l-con`): «Paso 2 de 2 ·
 * Tu salud», las dos preguntas y el permiso. El contacto de emergencia ya no se pide aquí: vive en Mis datos. Viene de pagar
 * (cuando exista el pago), así que no lleva «Atrás» ni ✕. Lo de salud no se salta (decidido por el usuario el 2026-12-11):
 * el botón guarda y termina; si llegó tocando una clase, la lleva a elegir su lugar.
 */
export function ConoceteStep({ step, next, consentText, onDone }: StepScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [offline, setOffline] = useState(false);

  async function save(data: ConoceteData) {
    setBusy(true);
    setError(null);
    setOffline(false);
    const result = await saveHealthAction(data).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(false);
      if ('offline' in result) setOffline(true);
      else setError({ field: result.field, message: result.message });
      return;
    }
    // Sigue «cargando» hasta que se pinte lo que sigue.
    await onDone();
  }

  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.pages[0] ?? step.name} />} title="Cuéntale a tu coach cómo llegas." />
      <ConoceteForm formId="conocete" parte="salud" consentText={consentText} error={busy ? null : error} onSubmit={save} />
      <ASheetFooter>
        {/* A todo el ancho de la hoja, como el dibujo: el pie centra lo que lleva y sin esto el botón mide lo que su palabra. */}
        <div className="flex w-full flex-col gap-2">
          <AButton type="submit" form="conocete" block loading={busy} failed={offline} aria-describedby={offline ? 'conocete-falla' : undefined}>
            {next.startsWith('/clase/') ? 'Guardar y elegir mi lugar' : 'Guardar'}
          </AButton>
          {/* `.gh-con .pie .e2-err`: al centro y con el texto al centro. */}
          {offline ? <ASinInternet id="conocete-falla" al="centro-texto" /> : null}
        </div>
      </ASheetFooter>
    </>
  );
}
```

- [ ] **Paso 4: la acción de servidor.** En `src/app/alumna/_acciones/perfil.ts`, agregar el `import { saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';` y:

```ts
/** Mis datos › «Tu contacto de emergencia» › «Guardar» (primera crítica, PC5). Nombre y celular no llegan al registro del servidor si la base falla. */
export async function saveEmergencyContactAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveEmergencyContact(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}
```

  `tests/write-guard.test.ts` la revisa sola (pasa por `runAlumnaAction` y el archivo está en `SENSITIVE_FILES`): `P test tests/write-guard.test.ts` en verde.

- [ ] **Paso 5: los textos y los datos de Mis datos.** En `src/lib/alumna/mis-datos.ts`:
  - `export type DatoId = 'nombre' | 'cel' | 'cumple' | 'contacto';`
  - en `DATOS`: `contacto: { etiqueta: 'Contacto de emergencia', titulo: 'Tu contacto de emergencia', listo: 'Listo: guardamos tu contacto.' },`
  - después de `DATOS`:

```ts
/** La hoja del contacto: lo que se revisa aquí mismo, antes de mandarlo (`ctoL` de `mas-3e-l.js`). */
export const CONTACTO_CELULAR_CORTO = 'A su celular le faltan números: son 10.';

/** Un celular de México sin lada al que le faltan números (con «+», el servidor revisa el de otro país). */
export function contactoCelularCorto(v: string): boolean {
  const t = v.trim();
  if (!t || t.startsWith('+')) return false;
  const n = t.replace(/\D/g, '').length;
  return n > 0 && n < 10;
}
```

  - en `MisDatos`, después de `cumple`:

```ts
  /**
   * Su contacto de emergencia; null si no lo ha dado. `telefono` como está guardado ("+52 998 301 7722"), para llenar la
   * hoja; `celular`, como se lee en el renglón: sin lada si es de México («998 301 7722», `l-mis`), con la suya si no.
   */
  contacto: { nombre: string; telefono: string; celular: string } | null;
```

  En `src/app/alumna/(app)/cuenta/datos/cargar.ts`, `import { displayPhone, phoneWithCode } from '@/lib/phone';` y, después de `cumple: …,`:

```ts
      contacto:
        alumna.emergencyName || alumna.emergencyPhone
          ? { nombre: alumna.emergencyName, telefono: alumna.emergencyPhone, celular: alumna.emergencyPhone ? displayPhone(alumna.emergencyPhone) : '' }
          : null,
```

  En `tests/alumna-mis-datos.test.ts`, en «cada dato con su etiqueta…»: `expect(DATOS.contacto).toEqual({ etiqueta: 'Contacto de emergencia', titulo: 'Tu contacto de emergencia', listo: 'Listo: guardamos tu contacto.' });` y una prueba nueva:

```ts
  it('el celular del contacto: le faltan números solo si es de México, sin lada y con menos de 10', () => {
    expect(CONTACTO_CELULAR_CORTO).toBe('A su celular le faltan números: son 10.');
    expect(contactoCelularCorto('998 301 77')).toBe(true);
    expect(contactoCelularCorto('998 301 7722')).toBe(false);
    expect(contactoCelularCorto('+1 415 555')).toBe(false);
    expect(contactoCelularCorto('')).toBe(false);
  });
```

- [ ] **Paso 6: la hoja del contacto.** En `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`:
  - imports: `import { saveEmergencyContactAction, updateProfileAction } from '@/app/alumna/_acciones/perfil';`, `CONTACTO_CELULAR_CORTO` y `contactoCelularCorto` de `@/lib/alumna/mis-datos`, `displayPhone` de `@/lib/phone`.
  - en `CuerpoDato`, después de los estados de la fecha:

```tsx
  const [emergencyName, setEmergencyName] = useState(datos.contacto?.nombre ?? '');
  // El de México sin la lada, como en el renglón; el de otro país, con la suya. Al guardar, el servidor lo escribe completo.
  const [emergencyPhone, setEmergencyPhone] = useState(datos.contacto?.telefono ? displayPhone(datos.contacto.telefono) : '');
```

  - `guardar` queda:

```tsx
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    // El celular del contacto a medias se dice aquí, sin ir al servidor (`ctoL`, «corto»).
    if (dato === 'contacto' && contactoCelularCorto(emergencyPhone)) return setError({ field: 'emergencyPhone', message: CONTACTO_CELULAR_CORTO });
    setBusy(true);
    setError(null);
    const mandar = dato === 'contacto' ? () => saveEmergencyContactAction({ emergencyName, emergencyPhone }) : () => updateProfileAction(cambios());
    const result = await mandar().catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      return;
    }
    onListo(dato);
  }
```

    y `cambios()` no cambia (el contacto no pasa por ahí).
  - en el formulario, después del bloque de `cumple`:

```tsx
        {dato === 'contacto' ? (
          // `ctoL` de `mas-3e-l.js`: uno por renglón, para que el nombre quepa completo; 14 px entre los dos (`.gl-edc`).
          <>
            <AField id="dato-contacto" label="Su nombre" placeholder="Nombre" autoComplete="off" maxLength={80} readOnly={busy} value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} error={errorOf('emergencyName')} />
            <AField
              id="dato-contacto-celular"
              label="Su celular"
              placeholder="998 000 0000"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={40}
              readOnly={busy}
              value={emergencyPhone}
              onChange={(e) => {
                setEmergencyPhone(e.target.value);
                if (error?.field === 'emergencyPhone') setError(null);
              }}
              error={errorOf('emergencyPhone')}
            />
          </>
        ) : null}
```

  - el comentario de `HojaDato` suma: «El contacto de emergencia (primera crítica, PC5; `l-hco`) usa esta misma hoja: nombre y celular, «Guardar» y la ✕.».

- [ ] **Paso 7: el renglón en Mis datos.** En `src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx`:
  - `import { Cake, Heart, Mail, Phone, Smartphone, User, type LucideIcon } from 'lucide-react';`
  - `Renglon` suma `liga = 'Cambiar'` y `ligaLabel`: firma `{ icon: Icon, etiqueta, valor, onCambiar, liga = 'Cambiar', ligaLabel }: { icon: LucideIcon; etiqueta: string; valor: ReactNode; onCambiar: () => void; liga?: string; ligaLabel?: string }`; el botón lleva `aria-label={ligaLabel ?? \`Cambiar ${etiqueta.toLowerCase()}\`}` y `<span>{liga}</span>`.
  - después del renglón de Correo:

```tsx
        {/* `contactoL` (primera crítica, PC5): sin contacto, «Sin contacto» y «Agregar»; con él, el nombre y el celular en gris, que
            no se parte (`.gl-cto b i`), y «Cambiar». */}
        <Renglon
          icon={Phone}
          etiqueta={DATOS.contacto.etiqueta}
          valor={
            datos.contacto ? (
              <>
                {datos.contacto.nombre}
                {datos.contacto.nombre && datos.contacto.celular ? ' ' : null}
                {datos.contacto.celular ? <span className="font-normal whitespace-nowrap text-(--a-txt2)">{datos.contacto.celular}</span> : null}
              </>
            ) : (
              'Sin contacto'
            )
          }
          liga={datos.contacto ? 'Cambiar' : 'Agregar'}
          ligaLabel={datos.contacto ? 'Cambiar tu contacto de emergencia' : 'Agregar tu contacto de emergencia'}
          onCambiar={() => abrirDato('contacto')}
        />
```

  - `onListo` de `HojaDato` ya avisa con `DATOS[d].listo`: no cambia.

- [ ] **Paso 8: borrar la salud ya no habla del contacto. Solo con la respuesta del Choque 2.** Hoy la pregunta trae el renglón «Tu contacto de emergencia se queda.» (`borrar-salud.tsx`, `RENGLONES`) y el aviso de computadora dice «Borramos tus datos de salud. Tu contacto de emergencia se quedó.» (`SALUD_TEXTOS.borradaPc`). El dibujo pide acortarlo y **no trae el texto nuevo**. Lo que se propone (y se aplica solo si el usuario lo aprueba): en `borrar-salud.tsx`, quitar el renglón de `Smartphone` (la pregunta queda con dos) y su `import`; en `mis-datos.ts`, `borradaPc: 'Listo: borramos lo de tu salud.'` (el texto ya aprobado de celular) y, en `mis-datos-vista.tsx`, `avisar(SALUD_TEXTOS.borradaPc, true)` pasa a `avisar(SALUD_TEXTOS.borradaPc)` (ya no es el aviso largo). Si el usuario da otro texto, se usa ese. Las pruebas: `tests/alumna-mis-datos.test.ts:34`, `tests/e2e/salud.alumna.ts` (105, 116), `tests/e2e/casos-2f.alumna.ts:29`, `tests/e2e/capturas-2f.alumna.ts:221`, con el texto que quede.

- [ ] **Paso 9: Tu salud de la cuenta.** El contacto ya no sale (lo quitó el Paso 2). En `src/components/alumna/cuenta/tu-salud.tsx` solo cambian los comentarios: `tarjetaClassName` «lleva la fecha y las preguntas; la casilla…»; en `VENTANA.medio`, «Las preguntas (17) y los letreros de los campos (renglón de 1.5).» y se quita `lg:[&_legend]:text-[1.0625rem]` (ya no hay `legend`).

- [ ] **Paso 10: las pruebas de navegador.**
  - `tests/e2e/alumna-helpers.ts`, `terminarConocete`: el comentario queda «Termina Conócete con lo mínimo: «No», «No», la casilla y «Guardar» (lo de salud no se salta; el contacto vive en Mis datos).»; el cuerpo, después de la casilla: `await hoja.getByRole('button', { name: /^Guardar/ }).click();` y `await expect(hoja.page().getByRole('dialog')).toHaveCount(0);` (se borran el `heading` «Tu contacto de emergencia.» y «Ahora no»).
  - `tests/e2e/entrar.alumna.ts` (los renglones son los de hoy; tras la T10 buscarlos con `grep -n "Paso\|Tu contacto\|Su nombre\|Ahora no" tests/e2e/entrar.alumna.ts`):
    - «cuenta nueva: código, Tus datos y Conócete, de punta a punta» (147): «Paso 1 de 3 · Tus datos» → «Paso 1 de 2 · Tus datos»; «Paso 2 de 3 · Tu salud» → «Paso 2 de 2 · Tu salud»; lo de «Tu contacto» (205 a 215) se borra y el botón de Conócete es «Guardar»; se suma `await expect(hoja.getByLabel('Su nombre')).toHaveCount(0);` en Conócete.
    - «Conócete no se salta…» (331): «Paso 2 de 3» → «Paso 2 de 2»; el título pasa a «Conócete no se salta: sin contestar lesión y embarazo no sigue»; lo de «Tu contacto» (373 a 380) se borra y termina con «Guardar».
    - «si cierra a la mitad…» (386): «Paso 2 de 3 · Tu salud» → «Paso 2 de 2 · Tu salud».
    - «si llegó tocando una clase…» (395): el botón es «Guardar y elegir mi lugar» en Conócete, sin pasar por «Tu contacto».
    - ««Ahora no» en Tu contacto…» (406): se borra entera (ya no existe esa página).
    - «a 360 × 740, las dos páginas de Conócete caben…» (424): pasa a «a 360 × 740, Conócete cabe sin pasar de 85 %, también con «Sí» en la lesión»; se queda la parte de «Tu salud», con los altos del dibujo (433 abierta, 527 con «Sí», `toBeLessThanOrEqual(629)`), y se borra la de «Tu contacto» (443 a 450).
  - `tests/e2e/salud.alumna.ts` (Tu salud ya no trae el contacto):
    - 24, 32, 35 a 37: se borran los renglones de «Su nombre» y «Su celular» y el comentario dice «Lo que guardó Conócete: «No», «No» y su permiso con fecha.»; 96 y 134: se borran.
    - 105 y 116: dependen del Paso 8 (Choque 2).
    - 168 y 398 y 399 y 453 y 454: se borran los `fill` del contacto.
    - 205 (««No / Sí»…»): la aserción de «Tu contacto de emergencia» pasa a `toHaveCount(0)`.
    - 221 a 242 («el contacto de emergencia: a 390 lado a lado; a 360 uno debajo del otro…»): se borra; la reemplaza la de Mis datos de abajo.
    - 253 a 264 (el celular de otro país): se borran los dos `fill` y su `toHaveValue`; el de otro país se prueba en la hoja del contacto (abajo).
    - 585 (`caja('#tu-salud-contacto')`): se borra ese renglón y lo que lo usa.
    - Las de la ventana de computadora (389, 440, 486 a 614) miden altos y si rueda: con el contacto fuera la ventana es más baja. Se corren y, **donde un número cambie por eso**, se pone el que mide ahora y se anota en el estado con el de antes; donde el caso ya no se da (por ejemplo, «rueda lo de en medio» y ya no rueda), se le enseña a Fable en la comparación de esta tarea y se pregunta antes de cambiar la prueba.
  - `tests/e2e/capturas-2f.alumna.ts` (169 y 170) y `tests/e2e/casos-2f.alumna.ts`: se borran los `fill` del contacto en Tu salud.
  - `tests/e2e/datos.alumna.ts`, en «Mis datos, con Sofía», una prueba nueva:

```ts
  // Primera crítica, PC5 (`l-mis`, `l-hco`): el contacto de emergencia es un renglón de Mis datos con su hoja.
  test('el contacto de emergencia: «Agregar», su hoja con nombre y celular, el error del celular corto y «Cambiar»', async ({ page }) => {
    await visit(page, '/cuenta/datos');
    const datos = page.getByRole('region', { name: 'Tus datos' });
    await expect(datos.getByText('Sin contacto', { exact: true })).toBeVisible();
    await datos.getByRole('button', { name: 'Agregar tu contacto de emergencia' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu contacto de emergencia' });
    const nombre = hoja.getByLabel('Su nombre');
    const cel = hoja.getByLabel('Su celular');
    // Uno por renglón (`l-hco`).
    expect((await cel.boundingBox())!.y).toBeGreaterThan((await nombre.boundingBox())!.y + 40);
    await nombre.fill('Laura Martínez');
    await cel.fill('998 301 77');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByText('A su celular le faltan números: son 10.')).toBeVisible();
    await cel.fill('998 301 7722');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: guardamos tu contacto.')).toBeVisible();
    await expect(datos.getByText('998 301 7722', { exact: true })).toBeVisible();
    await expect(datos.getByText('Laura Martínez', { exact: false })).toBeVisible();
    // Uno de otro país se guarda con su lada.
    await datos.getByRole('button', { name: 'Cambiar tu contacto de emergencia' }).click();
    await expect(hoja.getByLabel('Su nombre')).toHaveValue('Laura Martínez');
    await hoja.getByLabel('Su celular').fill('+1 415 555 2671');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(datos.getByText('+1 415 555 2671', { exact: true })).toBeVisible();
    // Se quita vaciando los dos: vuelve a «Sin contacto» (así Sofía queda como estaba).
    await datos.getByRole('button', { name: 'Cambiar tu contacto de emergencia' }).click();
    await hoja.getByLabel('Su nombre').fill('');
    await hoja.getByLabel('Su celular').fill('');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(datos.getByText('Sin contacto', { exact: true })).toBeVisible();
  });
```

    Como cambia a Sofía, va dentro de `test.describe.serial` si el archivo corre en paralelo con otra prueba que lea sus datos (mirar `fullyParallel` en `playwright.config.ts`; si las de Sofía de ese `describe` ya corren en fila, no hace falta).

- [ ] **Paso 11: verde sin navegador.** `P exec tsc --noEmit -p .`, `P lint`, `P test` → verde. `grep -rln "emergencyName" src` → solo `src/db/schema/booking.ts`, `src/lib/alumna/contacto-emergencia.ts`, `src/lib/alumna/student.ts`, `src/app/alumna/(app)/cuenta/datos/cargar.ts` y `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`.

- [ ] **Paso 12: comprobación visual.** Crear `tests/e2e/zz-fotos-critica-t12.alumna.ts`:

```ts
// Provisional (T12): se borra antes del commit.
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, cuentaNueva, esComputadora, llenarDatos, visit } from './alumna-helpers';

const CARPETA = 'test-results/zz-critica/t12';
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CARPETA}/${nombre}.png` });
const alto = async (page: Page) => Math.round((await page.getByRole('dialog').boundingBox())!.height);
const CEL = [[390, 844], [360, 740], [768, 1024]] as const;

test('Conócete en una página (l-con)', async ({ page }) => {
  test.skip(esComputadora(page), 'celular y tableta');
  for (const [w, h] of CEL) {
    await page.setViewportSize({ width: w, height: h });
    const hoja = await cuentaNueva(page, `t12-con-${w}`);
    await llenarDatos(hoja);
    await expect(hoja.getByText('Paso 2 de 2 · Tu salud')).toBeVisible();
    await foto(page, `${w}-con`);
    console.log(`l-con ${w}: abre ${await alto(page)}`);
    await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
    await foto(page, `${w}-con-les`);
    console.log(`l-con ${w}: con «Sí» ${await alto(page)}`);
    await hoja.getByRole('button', { name: /^Guardar/ }).click();
    await foto(page, `${w}-con-nada`);
  }
});

test.describe('con Sofía', () => {
  test.use({ storageState: ALUMNA });

test('Mis datos y la hoja del contacto (l-mis, l-hco) y Tu salud (l-sal)', async ({ page }) => {
  const anchos = esComputadora(page) ? ([[1280, 800]] as const) : CEL;
  for (const [w, h] of anchos) {
    await page.setViewportSize({ width: w, height: h });
    await visit(page, '/cuenta/datos');
    const datos = page.getByRole('region', { name: 'Tus datos' });
    await foto(page, `${w}-mis-vacio`);
    await datos.getByRole('button', { name: 'Agregar tu contacto de emergencia' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu contacto de emergencia' });
    await foto(page, `${w}-hco-vacia`);
    console.log(`l-hco ${w}: vacía ${await alto(page)}`);
    await hoja.getByLabel('Su nombre').fill('Laura Martínez');
    await hoja.getByLabel('Su celular').fill('998 301 77');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await foto(page, `${w}-hco-corto`);
    console.log(`l-hco ${w}: con el error ${await alto(page)}`);
    await hoja.getByLabel('Su celular').fill('998 301 7722');
    await foto(page, `${w}-hco-llena`);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: guardamos tu contacto.')).toBeVisible();
    await foto(page, `${w}-mis-listo`);
    await page.getByText('Listo: guardamos tu contacto.').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
    await foto(page, `${w}-mis-lleno`);
    // Tu salud, sin el contacto: en celular y tableta la página; en computadora, la ventana.
    if (w === 1280) await page.getByRole('link', { name: /tu salud/ }).click();
    else await visit(page, '/cuenta/salud');
    await foto(page, `${w}-sal`);
    // Sofía queda como estaba.
    await visit(page, '/cuenta/datos');
    await datos.getByRole('button', { name: 'Cambiar tu contacto de emergencia' }).click();
    await hoja.getByLabel('Su nombre').fill('');
    await hoja.getByLabel('Su celular').fill('');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(datos.getByText('Sin contacto', { exact: true })).toBeVisible();
  }
});
});
```

  (La primera prueba crea su propia cuenta, sin sesión; la segunda es Sofía.) El estado «guardando» (`l-hco-390-oc`) se saca con la red lenta: antes de tocar «Guardar», `await page.route('**/*', async (r) => { if (r.request().method() === 'POST') await new Promise((s) => setTimeout(s, 1500)); await r.continue(); });` y la foto `390-hco-ocup` a los 300 ms.

  `P fotos zz-fotos-critica-t12.alumna.ts --puerto 3172` (una invocación). Comparar cada foto con `D\shots\l\l-con-*`, `l-mis-*`, `l-hco-*` y `l-sal-*` del mismo ancho y medir: los altos de la tabla de arriba (del `console.log`), el renglón (círculo 36 en celular y 40 en computadora, 68 de alto como los demás, el celular en gris), los dos campos uno sobre otro con 14 entre ellos, y que guardando no haya ✕ y el título no se mueva (Choque 5). Toda diferencia se corrige o se anota para enseñarla.

- [ ] **Paso 13: las pruebas de navegador tocadas.** `$env:E2E_PORT='3172'; P test:e2e tests/e2e/entrar.alumna.ts tests/e2e/salud.alumna.ts tests/e2e/datos.alumna.ts tests/e2e/casos-2f.alumna.ts` (6 GB libres; candado del navegador). Esperado: verde. `capturas-2f.alumna.ts` es de fotos: corre en la Red al cerrar la rama.

- [ ] **Paso 14: commit.** Borrar `tests/e2e/zz-fotos-critica-t12.alumna.ts`. `git -C <W> add` de los archivos de la lista de arriba (los del Paso 8 solo si se aplicó) y `git -C <W> commit -m "Alumna: el contacto de emergencia sale del alta (Conócete en una página) y vive en Mis datos, con su hoja"`.

---

## T13 · La fecha de nacimiento en tres campos: el mes se escribe o se escoge (Opus, high · tanda a3)

**Archivos:** nuevos `src/lib/alumna/fecha-nacimiento.ts`, `src/components/alumna/campo-fecha.tsx`, `tests/alumna-fecha-nacimiento.test.ts`; cambian `src/app/alumna/entrar/profile-step.tsx`, `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`, `src/lib/alumna/mis-datos.ts` (salen `partesDeFecha` y `fechaDePartes`), `src/app/alumna/alumna.css` (una animación al final); pruebas: `tests/alumna-mis-datos.test.ts`, `tests/e2e/alumna-helpers.ts` (`llenarDatos`), `tests/e2e/entrar.alumna.ts`, `tests/e2e/datos.alumna.ts`, `tests/e2e/casos-2f.alumna.ts`, `tests/e2e/capturas.alumna.ts`, `tests/e2e/capturas-4c.alumna.ts`; provisional `tests/e2e/zz-fotos-critica-t13.alumna.ts`.

**Dibujo:** grupo 1 de `DIBUJO-l` (`l-fec`, `l-cum`), §4 «Fecha», §6 «Fecha». Aprobado: «tres campos, el mes se escribe o se escoge». Fuente del comportamiento: `mas-3e-l.js` renglones 113 a 163 (`mesesL`, `fechaL` y «el tecleo»); del aspecto: `mas-3e-l.css` renglones 11 a 35. Fotos: `D\shots\l\l-fec-*.png` (sin las `-uno`, que son la otra forma) y `l-cum-*.png`.

**Valores que se miden:**

| Pieza | Valor (del CSS del dibujo) |
|---|---|
| Rótulo | «Fecha de nacimiento», 14 px y 500, renglón de 1.5; con el pastel en Tus datos, sin él en Tu cumpleaños |
| Los tres | proporción `.8fr 1.6fr 1fr` (día, mes, año); la separación de hoy (10 px en Tus datos, 8 en la hoja de Mis datos) |
| Día y año | la pastilla de siempre (`A_INPUT`), ejemplos «Día» y «Año», teclado de números, día hasta 2 y año hasta 4 |
| Mes | la pastilla con `padding: 0 4px 0 16px` y la flecha dentro: 40 × 44, redonda, `margin-left: -8px`, gris (`--a-txt2`), ícono de 16 con trazo 1.8; ejemplo «Mes»; el aro carbón de 2 px cuando el campo o la flecha tienen el foco |
| Ejemplos | `rgba(44,44,44,.6)` (`placeholder:text-ink/60`, como hoy) |
| Lista de meses | 4 columnas, 4 px entre columnas y 0 entre renglones; botones de 44 de alto, redondos, 14 px y 500, carbón, al centro, sin partirse; al pasar, fondo `rgba(44,44,44,.06)`; el escogido con aro de 1 px carbón; abre en 0.22 s con `cubic-bezier(.2,.7,.2,1)` (alto de 0 a lo suyo y de −8 a 0 arriba); con movimiento reducido, sin transición |
| Sacudida | 0.24 s `ease-in-out`, −4 px al 25 % y +4 px al 75 %; con movimiento reducido no se sacude |
| Aviso | bajo los tres, con el ícono `Info` (`AFieldError`), baja 4 px en 0.22 s al salir (`gl-baja`) |
| Altos de celular (§3) | Tus datos: abre 590 (390 × 844 y 360 × 740); con los doce meses 717 (390) y 629 (360), los dos al tope, y lo de dentro rueda 13 px (390) y 101 (360) con el botón a la vista. Tu cumpleaños: 272 al abrir y 412 con los doce meses (en los dos anchos) |
| Ventanas | 520 de ancho en tableta; Tus datos con los doce meses: 734 a 768 y 720 a 1280 (ahí rueda 19 px) |

**Textos** (`DIBUJO-l` §6 y `mas-3e-l.js`): «Falta el día.», «Falta el mes.», «Falta el año.» (los usa la T14), «Abril tiene 30 días.» (y su igual de cada mes), «Febrero de 1995 tiene 28 días.», «Esa fecha todavía no llega.» (de `revisa()` en `mas-3e-l.js`; Choque 4), «Escribe tu fecha de nacimiento.» (ya existe). Nombres de los meses con mayúscula: «Enero»…«Diciembre». La flecha se llama «Ver los meses»; la lista, «Meses».

- [ ] **Paso 1: la prueba de la lógica, que falla.** Crear `tests/alumna-fecha-nacimiento.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  FECHA_VACIA,
  MESES_NOMBRE,
  avisoDeFecha,
  diasDelMes,
  faltaDeFecha,
  fechaIso,
  mesAlSalir,
  mesesPosibles,
  partesDeIso,
  prefijoDeAnio,
  teclearAnio,
  teclearDia,
  teclearMes,
} from '@/lib/alumna/fecha-nacimiento';

const HOY = '2026-12-15';
const f = (dia: string, mes: number, anio: string) => ({ dia, mes, mesTexto: mes ? MESES_NOMBRE[mes - 1] : '', anio });

describe('la fecha de nacimiento en tres campos', () => {
  it('los días de cada mes; febrero sin año puede ser bisiesto', () => {
    expect(diasDelMes(0)).toBe(31);
    expect(diasDelMes(4)).toBe(30);
    expect(diasDelMes(2)).toBe(29);
    expect(diasDelMes(2, 1995)).toBe(28);
    expect(diasDelMes(2, 2000)).toBe(29);
    expect(diasDelMes(2, 1900)).toBe(28);
  });

  it('el mes acepta «9», «09», «sep» y «septiembre»; con «1» espera; «0» abre del 1 al 9', () => {
    expect(mesesPosibles('9')).toEqual([9]);
    expect(mesesPosibles('09')).toEqual([9]);
    expect(mesesPosibles('sep')).toEqual([9]);
    expect(mesesPosibles('Septiembre')).toEqual([9]);
    expect(mesesPosibles('1')).toEqual([1, 10, 11, 12]);
    expect(mesesPosibles('0')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(mesesPosibles('ma')).toEqual([3, 5]);
    expect(mesesPosibles('')).toHaveLength(12);
    expect(mesesPosibles('13')).toEqual([]);
    expect(mesesPosibles('00')).toEqual([]);
    expect(mesesPosibles('x')).toEqual([]);
  });

  it('teclear el mes: lo que ya es uno solo se escoge; con una letra, la lista; lo que no puede ser no entra', () => {
    expect(teclearMes('9')).toEqual({ acepta: true, mes: 9, texto: 'Septiembre', lista: null });
    expect(teclearMes('sep')).toEqual({ acepta: true, mes: 9, texto: 'Septiembre', lista: null });
    expect(teclearMes('s')).toEqual({ acepta: true, mes: 0, texto: 's', lista: [9] });
    expect(teclearMes('1')).toEqual({ acepta: true, mes: 0, texto: '1', lista: [1, 10, 11, 12] });
    expect(teclearMes('12')).toEqual({ acepta: true, mes: 12, texto: 'Diciembre', lista: null });
    expect(teclearMes('13')).toEqual({ acepta: false });
    expect(teclearMes('Marzoo')).toEqual({ acepta: false });
    expect(teclearMes('')).toEqual({ acepta: true, mes: 0, texto: '', lista: null });
  });

  it('al salir del mes: uno solo se escoge, y «1» es enero', () => {
    expect(mesAlSalir('s')).toBe(9);
    expect(mesAlSalir('1')).toBe(1);
    expect(mesAlSalir('ma')).toBeNull();
    expect(mesAlSalir('')).toBeNull();
  });

  it('teclear el día: 1 a 31 y limitado al mes; al completarlo pasa al mes', () => {
    expect(teclearDia('1', 0, '')).toEqual({ valor: '1', acepta: true, pasa: false });
    expect(teclearDia('14', 0, '')).toEqual({ valor: '14', acepta: true, pasa: true });
    expect(teclearDia('5', 0, '')).toEqual({ valor: '5', acepta: true, pasa: true });
    expect(teclearDia('32', 0, '')).toEqual({ valor: '3', acepta: false, pasa: false });
    expect(teclearDia('00', 0, '')).toEqual({ valor: '0', acepta: false, pasa: false });
    expect(teclearDia('31', 4, '')).toEqual({ valor: '3', acepta: false, pasa: false });
    expect(teclearDia('29', 2, '1995')).toEqual({ valor: '2', acepta: false, pasa: false });
    expect(teclearDia('29', 2, '')).toEqual({ valor: '29', acepta: true, pasa: true });
    expect(teclearDia('1a', 0, '')).toEqual({ valor: '1', acepta: true, pasa: false });
  });

  it('teclear el año: de 1900 a hoy, y lo que no puede llegar a serlo no entra', () => {
    expect(prefijoDeAnio('19', 2026)).toBe(true);
    expect(prefijoDeAnio('203', 2026)).toBe(false);
    expect(prefijoDeAnio('18', 2026)).toBe(false);
    expect(teclearAnio('1994', 2026)).toEqual({ valor: '1994', acepta: true, completo: true });
    expect(teclearAnio('2031', 2026)).toEqual({ valor: '20', acepta: false, completo: false });
    expect(teclearAnio('2027', 2026)).toEqual({ valor: '202', acepta: false, completo: false });
    expect(teclearAnio('3', 2026)).toEqual({ valor: '', acepta: false, completo: false });
    expect(teclearAnio('19', 2026)).toEqual({ valor: '19', acepta: true, completo: false });
  });

  it('lo que dice mientras escribe: el día que no cabe en el mes, o una fecha que todavía no llega', () => {
    expect(avisoDeFecha(f('31', 4, '1994'), HOY)).toEqual({ campo: 'dia', texto: 'Abril tiene 30 días.' });
    expect(avisoDeFecha(f('29', 2, '1995'), HOY)).toEqual({ campo: 'dia', texto: 'Febrero de 1995 tiene 28 días.' });
    expect(avisoDeFecha(f('30', 2, ''), HOY)).toEqual({ campo: 'dia', texto: 'Febrero tiene 29 días.' });
    expect(avisoDeFecha(f('16', 12, '2026'), HOY)).toEqual({ campo: 'anio', texto: 'Esa fecha todavía no llega.' });
    expect(avisoDeFecha(f('15', 12, '2026'), HOY)).toBeNull();
    expect(avisoDeFecha(f('14', 3, '1994'), HOY)).toBeNull();
  });

  it('al tocar el botón: qué parte falta', () => {
    expect(faltaDeFecha(FECHA_VACIA)).toEqual({ partes: ['dia', 'mes', 'anio'], texto: 'Escribe tu fecha de nacimiento.' });
    expect(faltaDeFecha(f('', 3, '1994'))).toEqual({ partes: ['dia'], texto: 'Falta el día.' });
    expect(faltaDeFecha(f('14', 0, '1994'))).toEqual({ partes: ['mes'], texto: 'Falta el mes.' });
    expect(faltaDeFecha(f('14', 3, '19'))).toEqual({ partes: ['anio'], texto: 'Falta el año.' });
    expect(faltaDeFecha({ ...f('14', 0, '1994'), mesTexto: 'ma' })).toEqual({ partes: ['mes'], texto: 'Falta el mes.' });
    expect(faltaDeFecha(f('14', 3, '1994'))).toBeNull();
  });

  it('se junta y se parte', () => {
    expect(fechaIso(f('4', 5, '1995'))).toBe('1995-05-04');
    expect(fechaIso(f('', 5, '1995'))).toBe('');
    expect(fechaIso(f('14', 3, '95'))).toBe('');
    expect(partesDeIso('1995-03-14')).toEqual({ dia: '14', mes: 3, mesTexto: 'Marzo', anio: '1995' });
    expect(partesDeIso('2000-12-01')).toEqual({ dia: '1', mes: 12, mesTexto: 'Diciembre', anio: '2000' });
    expect(partesDeIso(null)).toEqual(FECHA_VACIA);
  });
});
```

  La prueba de dos partes faltantes **no va** hasta la respuesta del Choque 3.

- [ ] **Paso 2:** `P test tests/alumna-fecha-nacimiento.test.ts` → FALLA (no existe el archivo).

- [ ] **Paso 3: la lógica.** Crear `src/lib/alumna/fecha-nacimiento.ts`:

```ts
import { MESES } from '@/lib/fechas-es';
import { capitalizar } from '@/lib/text';

/*
 * La fecha de nacimiento en tres campos (primera crítica de la alumna, PC1; aprobado: «tres campos, el mes se escribe o se
 * escoge»). Lo que cada campo deja escribir y lo que dice, sin pantalla: lo usan `CampoFecha` y su prueba. Se porta como
 * «el tecleo» de `mas-3e-l.js`: lo que no cabe no entra (y el campo se sacude), al completar pasa al siguiente y con «1» en
 * el mes espera (puede ser 1, 10, 11 o 12).
 */

/** «Enero»…«Diciembre». */
export const MESES_NOMBRE: string[] = MESES.map((m) => capitalizar(m));
export const ANIO_MIN = 1900;

export type Parte = 'dia' | 'mes' | 'anio';
/** Lo escrito. `mes`: el número ya escogido (0 si aún no); `mesTexto`: lo que se ve en su campo (el nombre, si ya escogió). */
export type PartesFecha = { dia: string; mes: number; mesTexto: string; anio: string };
export const FECHA_VACIA: PartesFecha = { dia: '', mes: 0, mesTexto: '', anio: '' };

const digitos = (v: string) => v.replace(/\D/g, '');

/** Cuántos días tiene el mes. Sin mes, 31; febrero sin año, 29 (puede ser bisiesto). */
export function diasDelMes(mes: number, anio = 0): number {
  if (!mes) return 31;
  if (mes === 2) return anio ? (anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0) ? 29 : 28) : 29;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

/** Los meses que pueden ser con lo escrito: «9» o «09» → 9; «1» → 1, 10, 11 y 12; «0» → del 1 al 9; «sep» → 9; vacío → los doce. */
export function mesesPosibles(texto: string): number[] {
  const q = texto.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  const todos = MESES_NOMBRE.map((_, i) => i + 1);
  if (!q) return todos;
  if (/^\d+$/.test(q)) {
    if (q === '0') return [1, 2, 3, 4, 5, 6, 7, 8, 9];
    if (q === '1') return [1, 10, 11, 12];
    const n = Number(q);
    return n >= 1 && n <= 12 && q.length < 3 ? [n] : [];
  }
  return todos.filter((n) => MESES_NOMBRE[n - 1].toLowerCase().normalize('NFD').startsWith(q));
}

export type TecleoMes = { acepta: false } | { acepta: true; mes: number; texto: string; lista: number[] | null };

/**
 * Lo que se escribió en el mes. Si ya es uno solo (un número, o tres letras o más), se escoge y se ve su nombre; si no, la
 * lista con los que pueden ser. Lo que no puede ser ningún mes no entra (`acepta: false`: el campo se queda como estaba).
 */
export function teclearMes(escrito: string): TecleoMes {
  const t = escrito.trim();
  if (!t) return { acepta: true, mes: 0, texto: '', lista: null };
  const ns = mesesPosibles(t);
  if (ns.length === 0) return { acepta: false };
  if (ns.length === 1 && (/^\d+$/.test(t) || t.length >= 3)) return { acepta: true, mes: ns[0], texto: MESES_NOMBRE[ns[0] - 1], lista: null };
  return { acepta: true, mes: 0, texto: escrito, lista: ns };
}

/** Al dejar el mes con algo escrito sin escoger: si solo puede ser uno, ese; «1» es enero. */
export function mesAlSalir(texto: string): number | null {
  const t = texto.trim();
  if (!t) return null;
  const ns = mesesPosibles(t);
  return ns.length === 1 || t === '1' ? ns[0] : null;
}

export type Tecleo = { valor: string; acepta: boolean };

/** El día: 1 a 31 y limitado al mes (y al año, si ya está). Pasa al mes con dos números o con uno de 4 a 9. */
export function teclearDia(escrito: string, mes: number, anio: string): Tecleo & { pasa: boolean } {
  const s = digitos(escrito).slice(0, 2);
  const tope = diasDelMes(mes, anio.length === 4 ? Number(anio) : 0);
  if (s === '00' || Number(s) > tope) return { valor: s.slice(0, 1), acepta: false, pasa: false };
  return { valor: s, acepta: true, pasa: s.length === 2 || Number(s) > 3 };
}

/** ¿Lo escrito puede llegar a ser un año de 1900 a `hasta`? */
export function prefijoDeAnio(s: string, hasta: number): boolean {
  if (!s) return true;
  for (let y = ANIO_MIN; y <= hasta; y++) if (String(y).startsWith(s)) return true;
  return false;
}

/** El año: se quitan los números del final que ya no pueden ser un año de 1900 a hoy. Con cuatro, está completo. */
export function teclearAnio(escrito: string, hasta: number): Tecleo & { completo: boolean } {
  const y0 = digitos(escrito).slice(0, 4);
  let y = y0;
  while (y && !prefijoDeAnio(y, hasta)) y = y.slice(0, -1);
  return { valor: y, acepta: y === y0, completo: y.length === 4 };
}

export type AvisoFecha = { campo: 'dia' | 'anio'; texto: string };

/** Lo que dice mientras escribe, sin esperar al botón: el día que no cabe en el mes, o una fecha que todavía no llega. */
export function avisoDeFecha(p: PartesFecha, hoy: string): AvisoFecha | null {
  const d = Number(p.dia) || 0;
  const a = p.anio.length === 4 ? Number(p.anio) : 0;
  const m = p.mes;
  if (d && m && d > diasDelMes(m, a)) return { campo: 'dia', texto: `${MESES_NOMBRE[m - 1]}${m === 2 && a ? ` de ${a}` : ''} tiene ${diasDelMes(m, a)} días.` };
  const [hy, hm, hd] = hoy.split('-').map(Number);
  if (a === hy && m && (m > hm || (m === hm && d > hd))) return { campo: 'anio', texto: 'Esa fecha todavía no llega.' };
  return null;
}

/** Al tocar el botón: qué partes faltan y qué dice. Todas: «Escribe tu fecha de nacimiento.»; una: «Falta el día.» y sus iguales. */
export function faltaDeFecha(p: PartesFecha): { partes: Parte[]; texto: string } | null {
  const partes = (['dia', 'mes', 'anio'] as const).filter((k) => (k === 'dia' ? !(Number(p.dia) >= 1) : k === 'mes' ? !p.mes : p.anio.length !== 4));
  if (partes.length === 0) return null;
  if (partes.length === 3) return { partes: [...partes], texto: 'Escribe tu fecha de nacimiento.' };
  // Dos partes: ver «Choques y preguntas», 3 (se marcan las dos y dice la primera, hasta que el usuario conteste).
  return { partes: [...partes], texto: { dia: 'Falta el día.', mes: 'Falta el mes.', anio: 'Falta el año.' }[partes[0]] };
}

/** "1995-05-04", o vacío si falta algo. */
export function fechaIso(p: PartesFecha): string {
  if (!(Number(p.dia) >= 1) || !p.mes || p.anio.length !== 4) return '';
  return `${p.anio}-${String(p.mes).padStart(2, '0')}-${p.dia.padStart(2, '0')}`;
}

/** "1995-03-14" → los tres campos llenos (Tu cumpleaños abre con la suya). Sin fecha, vacíos. */
export function partesDeIso(iso: string | null): PartesFecha {
  if (!iso) return FECHA_VACIA;
  const [anio, mes, dia] = iso.split('-');
  const m = Number(mes);
  return { dia: String(Number(dia)), mes: m, mesTexto: MESES_NOMBRE[m - 1], anio };
}
```

  (En `teclearAnio('2031', 2026)`: «203» no puede ser año hasta 2026, así que queda «20»; la prueba lo dice así.)

- [ ] **Paso 4:** `P test tests/alumna-fecha-nacimiento.test.ts` → PASA.

- [ ] **Paso 5: la animación del aviso.** Al final de `src/app/alumna/alumna.css`:

```css
/* Primera crítica de la alumna (`gl-baja` de mas-3e-l.css): el aviso de la fecha baja 4 px al salir. */
@keyframes a-baja {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
```

- [ ] **Paso 6: la pieza.** Crear `src/components/alumna/campo-fecha.tsx`:

```tsx
'use client';

import { Cake, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { AFieldError, A_INPUT } from '@/components/alumna/field';
import { MESES_NOMBRE, avisoDeFecha, mesAlSalir, mesesPosibles, teclearAnio, teclearDia, teclearMes, type Parte, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { cn } from '@/lib/utils';

/** Lo que marcó el botón (o el servidor): qué partes van en tierra y su texto. Gana al aviso de mientras escribe. */
export type ErroresFecha = { partes: Parte[]; texto: string };

type Props = {
  /** Base de los ids: `<id>-dia`, `<id>-mes`, `<id>-anio`, `<id>-meses`, `<id>-rotulo` y `<id>-error`. */
  id: string;
  value: PartesFecha;
  onChange: (v: PartesFecha) => void;
  errores?: ErroresFecha | null;
  /** El pastel junto al rótulo: en Tus datos sí; en Tu cumpleaños no (`fechaL` con `ico: false`). */
  icono?: boolean;
  /** 8 px entre los tres (la hoja de Mis datos) en vez de 10 (Tus datos), como hoy. */
  compacta?: boolean;
  /** "2026-12-15", hoy en Cancún: el año no pasa de aquí. */
  hoy: string;
};

/** La sacudida de lo que no entra (`gl-no`: 0.24 s, −4 y +4 px). Con movimiento reducido, nada. */
function sacudir(el: Element | null) {
  if (!(el instanceof HTMLElement) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)', offset: 0.25 }, { transform: 'translateX(4px)', offset: 0.75 }, { transform: 'translateX(0)' }], { duration: 240, easing: 'ease-in-out' });
}

/**
 * La fecha de nacimiento (primera crítica de la alumna, PC1; `l-fec` y `l-cum`): día, mes y año. El mes se escribe («9»,
 * «09», «sep», «septiembre») o se escoge de la lista de cuatro columnas, que abre bajo los tres y hace crecer la hoja (nunca
 * queda debajo del botón). Lo que no cabe no entra y el campo se sacude; al completar pasa solo al siguiente; borrar en un
 * campo vacío regresa al anterior. El día que no cabe en el mes y la fecha que todavía no llega se dicen al escribir.
 */
export function CampoFecha({ id, value, onChange, errores, icono = false, compacta = false, hoy }: Props) {
  const dia = useRef<HTMLInputElement>(null);
  const mes = useRef<HTMLInputElement>(null);
  const anio = useRef<HTMLInputElement>(null);
  const cajaMes = useRef<HTMLSpanElement>(null);
  const flecha = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  // Los meses que se enseñan; null: cerrada. Al cerrarse se quedan los últimos, para que la lista se vaya con ellos.
  const [meses, setMeses] = useState<number[] | null>(null);
  const [ultimos, setUltimos] = useState<number[]>([]);
  const hasta = Number(hoy.slice(0, 4));

  function abrir(ns: number[] | null) {
    setMeses(ns);
    if (ns) setUltimos(ns);
  }

  // Al abrir, la lista queda a la vista dentro de lo que rueda (`ensena()`), otra vez al terminar de crecer.
  useEffect(() => {
    if (!meses) return;
    const ve = () => lista.current?.scrollIntoView({ block: 'nearest' });
    ve();
    const t = window.setTimeout(ve, 240);
    return () => window.clearTimeout(t);
  }, [meses]);

  function ponMes(n: number, sigue: boolean) {
    onChange({ ...value, mes: n, mesTexto: MESES_NOMBRE[n - 1] });
    abrir(null);
    if (sigue) anio.current?.focus();
  }

  function cambiaDia(escrito: string) {
    const r = teclearDia(escrito, value.mes, value.anio);
    if (!r.acepta) sacudir(dia.current);
    onChange({ ...value, dia: r.valor });
    if (r.pasa) mes.current?.focus();
  }

  function cambiaMes(escrito: string) {
    const r = teclearMes(escrito);
    if (!r.acepta) return sacudir(cajaMes.current);
    if (r.mes) return ponMes(r.mes, true);
    onChange({ ...value, mes: 0, mesTexto: r.texto });
    abrir(r.lista);
  }

  function cambiaAnio(escrito: string) {
    const r = teclearAnio(escrito, hasta);
    if (!r.acepta) sacudir(anio.current);
    onChange({ ...value, anio: r.valor });
    if (r.completo) anio.current?.blur();
  }

  function teclaMes(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !e.currentTarget.value) {
      e.preventDefault();
      dia.current?.focus();
    } else if (e.key === 'Backspace' && value.mes) {
      // El mes escogido se borra completo.
      e.preventDefault();
      onChange({ ...value, mes: 0, mesTexto: '' });
    } else if (e.key === 'Enter' && meses?.length) {
      e.preventDefault();
      ponMes(meses[0], true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      abrir(mesesPosibles(value.mes ? '' : value.mesTexto));
    } else if (e.key === 'Escape' && meses) {
      // Cierra solo la lista: la hoja no se cierra (`ASheet` respeta el Esc ya usado, como la lista de países).
      e.preventDefault();
      e.stopPropagation();
      abrir(null);
    }
  }

  function teclaAnio(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !e.currentTarget.value) {
      e.preventDefault();
      mes.current?.focus();
    }
  }

  function salirDelMes(e: FocusEvent<HTMLInputElement>) {
    const a = e.relatedTarget;
    if (a instanceof Node && (lista.current?.contains(a) || flecha.current?.contains(a))) return;
    if (value.mes) return;
    const n = mesAlSalir(value.mesTexto);
    if (n) ponMes(n, false);
  }

  const aviso = errores ? null : avisoDeFecha(value, hoy);
  const marcadas: Parte[] = errores ? errores.partes : aviso ? [aviso.campo] : [];
  const texto = errores?.texto ?? aviso?.texto ?? null;
  const errorId = texto ? `${id}-error` : undefined;
  const marca = (p: Parte) => (marcadas.includes(p) ? true : undefined);

  return (
    <div role="group" aria-labelledby={`${id}-rotulo`} className="flex min-w-0 flex-col gap-2">
      <span id={`${id}-rotulo`} className="flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
        {icono ? <Cake aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} /> : null}
        Fecha de nacimiento
      </span>
      <div className={cn('grid grid-cols-[minmax(0,.8fr)_minmax(0,1.6fr)_minmax(0,1fr)]', compacta ? 'gap-2' : 'gap-2.5')}>
        <input
          ref={dia}
          id={`${id}-dia`}
          aria-label="Día"
          inputMode="numeric"
          autoComplete="bday-day"
          placeholder="Día"
          maxLength={2}
          value={value.dia}
          onChange={(e) => cambiaDia(e.target.value)}
          aria-invalid={marca('dia')}
          aria-describedby={errorId}
          className={cn(A_INPUT, 'px-4')}
        />
        {/* `.inp.gl-mes`: la pastilla con el campo y la flecha dentro; el aro sale si cualquiera de los dos tiene el foco. */}
        <span
          ref={cajaMes}
          className={cn(
            A_INPUT,
            'flex items-center gap-0 pr-1 pl-4 focus-within:border-ink focus-within:shadow-[0_0_0_2px_var(--ink)]',
            marca('mes') && 'border-em shadow-[0_0_0_1px_var(--em)]',
          )}
        >
          <input
            ref={mes}
            id={`${id}-mes`}
            role="combobox"
            aria-label="Mes"
            aria-expanded={!!meses}
            aria-controls={`${id}-meses`}
            aria-autocomplete="list"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Mes"
            value={value.mesTexto}
            onChange={(e) => cambiaMes(e.target.value)}
            onKeyDown={teclaMes}
            onBlur={salirDelMes}
            aria-invalid={marca('mes')}
            aria-describedby={errorId}
            className="h-full w-full min-w-0 flex-1 bg-transparent py-3.5 outline-none placeholder:text-ink/60"
          />
          <button
            ref={flecha}
            type="button"
            aria-label="Ver los meses"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              abrir(meses ? null : mesesPosibles(''));
              mes.current?.focus();
            }}
            className="-ml-2 grid h-11 w-10 shrink-0 place-items-center rounded-full text-(--a-txt2)"
          >
            <ChevronDown aria-hidden className="size-4" strokeWidth={1.8} />
          </button>
        </span>
        <input
          ref={anio}
          id={`${id}-anio`}
          aria-label="Año"
          inputMode="numeric"
          autoComplete="bday-year"
          placeholder="Año"
          maxLength={4}
          value={value.anio}
          onChange={(e) => cambiaAnio(e.target.value)}
          onKeyDown={teclaAnio}
          aria-invalid={marca('anio')}
          aria-describedby={errorId}
          className={cn(A_INPUT, 'px-4')}
        />
      </div>
      {/* `.gl-ms`: crece de 0 a lo suyo y sube de −8 a 0 (cerrada no deja aire); 4 columnas de botones de 44. */}
      <div
        data-abierta={meses ? '' : undefined}
        className="invisible -mt-2 grid grid-rows-[0fr] transition-[grid-template-rows,margin-top,visibility] duration-[220ms] ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:transition-none data-abierta:visible data-abierta:mt-0 data-abierta:grid-rows-[1fr]"
      >
        <div ref={lista} id={`${id}-meses`} role="listbox" aria-label="Meses" className="grid min-h-0 scroll-mb-2 grid-cols-4 gap-x-1 overflow-hidden">
          {(meses ?? ultimos).map((n) => (
            <button
              key={n}
              type="button"
              role="option"
              aria-selected={n === value.mes}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ponMes(n, true)}
              className="h-11 rounded-full text-sm font-medium whitespace-nowrap text-ink hover:bg-ink/6 aria-selected:shadow-[inset_0_0_0_1px_var(--ink)]"
            >
              {MESES_NOMBRE[n - 1]}
            </button>
          ))}
        </div>
      </div>
      {texto ? (
        <AFieldError id={`${id}-error`} className="motion-safe:animate-[a-baja_.22s_ease-out_both]">
          {texto}
        </AFieldError>
      ) : null}
    </div>
  );
}
```

  Notas para quien programa: los nombres de las variables de color (`--ink`, `--em`, `--a-txt2`) y de `AFieldError` (si acepta `id` y `className`) se confirman en `field.tsx` y `alumna.css`; si `AFieldError` no acepta `className`, se envuelve en un `div` con la animación. Si `hover:bg-ink/6` no da `rgba(44,44,44,.06)`, usar `hover:bg-[rgb(44_44_44/0.06)]`. El `scroll-mb-2` es el «+ 8» de `ensena()`. El aro de error del mes copia el de `A_INPUT` con `aria-invalid` (mirar su clase y usar la misma, no la de aquí si difiere).

- [ ] **Paso 7: Tus datos con la pieza.** En `src/app/alumna/entrar/profile-step.tsx`:
  - imports: fuera `Cake`, `A_SELECT` y lo que ya no se use; dentro `import { CampoFecha, type ErroresFecha } from '@/components/alumna/campo-fecha';`, `import { FECHA_VACIA, avisoDeFecha, fechaIso, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';` y `studioDate` (de donde lo exporte hoy el repo: `grep -rn "export function studioDate" src`). Se borran `MONTHS` y `digits`.
  - los estados `day`, `month` y `year` pasan a:

```tsx
  const [fecha, setFecha] = useState<PartesFecha>(FECHA_VACIA);
  // Hoy en Cancún: el año no pasa de aquí. Solo lo usan los campos al teclear (no se pinta).
  const [hoy] = useState(() => studioDate(new Date()));
```

  - en `save`, en lugar del renglón de `birthDate`:

```tsx
    // El día que no cabe en el mes o la fecha que todavía no llega ya se dicen junto a la fecha: no se manda.
    const aviso = avisoDeFecha(fecha, hoy);
    if (aviso) return document.getElementById(`nacimiento-${aviso.campo}`)?.focus();
    // Incompleta va vacía: el servidor contesta «Escribe tu fecha de nacimiento.» (la T14 lo revisa aquí antes).
    const birthDate = fechaIso(fecha);
```

  - el `fieldset` de la fecha pasa a:

```tsx
        <CampoFecha
          id="nacimiento"
          icono
          hoy={hoy}
          value={fecha}
          onChange={(v) => {
            setFecha(v);
            if (error?.field === 'birthDate') setError(null);
          }}
          // Lo que contestó el servidor marca los tres (no dice cuál parte).
          errores={error?.field === 'birthDate' ? ({ partes: ['dia', 'mes', 'anio'], texto: error.message } satisfies ErroresFecha) : null}
        />
```

  - el comentario de `ProfileStep` cambia «la fecha de nacimiento en tres campos» por «la fecha de nacimiento en tres campos, con el mes que se escribe o se escoge (`CampoFecha`, primera crítica, PC1)».

- [ ] **Paso 8: Tu cumpleaños con la pieza.** En `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`:
  - imports: fuera `A_SELECT`, `MESES`, `fechaDePartes`, `partesDeFecha`, `digits` y lo que ya no se use; dentro `CampoFecha` y `ErroresFecha` de `@/components/alumna/campo-fecha`, `avisoDeFecha`, `faltaDeFecha`, `fechaIso`, `partesDeIso`, `type PartesFecha` de `@/lib/alumna/fecha-nacimiento` y `studioDate`.
  - los estados `dia`, `mes`, `anio` (y su `inicio`) pasan a `const [fecha, setFecha] = useState<PartesFecha>(() => partesDeIso(datos.birthDate));`, `const [hoy] = useState(() => studioDate(new Date()));` y `const [fechaError, setFechaError] = useState<ErroresFecha | null>(null);`.
  - `cambios()`: el último `return` pasa a `return { birthDate: fechaIso(fecha) };`.
  - en `guardar`, después del `if (busy) return;` (y del renglón del contacto de la T12):

```tsx
    if (dato === 'cumple') {
      // Lo que falta o no puede ser se dice aquí, junto a la fecha, sin ir al servidor (`l-cum`).
      const falta = faltaDeFecha(fecha);
      if (falta) return setFechaError(falta);
      if (avisoDeFecha(fecha, hoy)) return;
    }
```

    y donde se pone el error del servidor, antes del `setError(…)` de siempre: `if (result.field === 'birthDate') setFechaError({ partes: ['dia', 'mes', 'anio'], texto: result.message });`.
  - el `fieldset` de `cumple` pasa a:

```tsx
        {dato === 'cumple' ? (
          <CampoFecha
            id="dato-nacimiento"
            compacta
            hoy={hoy}
            value={fecha}
            onChange={(v) => {
              setFecha(v);
              setFechaError(null);
            }}
            errores={fechaError}
          />
        ) : null}
```

    y `const birthError = errorOf('birthDate');` se borra.
  - En `src/lib/alumna/mis-datos.ts` se borran `partesDeFecha` y `fechaDePartes` (los reemplazan `partesDeIso` y `fechaIso`); en `tests/alumna-mis-datos.test.ts` se borra el `describe('la fecha de nacimiento en tres campos')` entero y los dos nombres del `import`.

- [ ] **Paso 9: las pruebas de navegador que escogían el mes de la lista.** El mes ya no es un `select`: se escribe. `getByLabel('Mes')` sin `exact` también encontraría «Ver los meses» y «Meses»: siempre `{ exact: true }`.
  - `tests/e2e/alumna-helpers.ts`, `llenarDatos` (renglón 401 de hoy): `await hoja.getByLabel('Mes', { exact: true }).fill('3');` en lugar del `selectOption('03')`.
  - `tests/e2e/entrar.alumna.ts:247`, `tests/e2e/capturas.alumna.ts:49` y `tests/e2e/capturas-4c.alumna.ts:67`: igual, `fill('3')`.
  - `tests/e2e/datos.alumna.ts:246` y `tests/e2e/casos-2f.alumna.ts:590`: `await hoja.getByLabel('Mes', { exact: true }).fill('5');` en lugar del `selectOption('05')` (el texto sigue «14 de mayo»). En `datos.alumna.ts`, después del `toHaveValue('14')` del día, se suma `await expect(hoja.getByLabel('Mes', { exact: true })).toHaveValue('Marzo');`.
  - Una prueba nueva en `tests/e2e/entrar.alumna.ts`, junto a la de la lada:

```ts
  // Primera crítica, PC1 (`l-fec`): el mes se escribe o se escoge; lo que no cabe no entra; pasa solo al siguiente.
  test('la fecha de nacimiento: tres campos, el mes se escribe o se escoge, y lo que no cabe no entra', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'fecha-tres');
    const dia = hoja.getByLabel('Día', { exact: true });
    const mes = hoja.getByLabel('Mes', { exact: true });
    const anio = hoja.getByLabel('Año', { exact: true });
    await dia.pressSequentially('32');
    await expect(dia).toHaveValue('3');
    await dia.fill('');
    await dia.pressSequentially('14');
    await expect(mes).toBeFocused();
    // «1» espera: puede ser 1, 10, 11 o 12.
    await mes.pressSequentially('1');
    await expect(hoja.getByRole('listbox', { name: 'Meses' }).getByRole('option')).toHaveText(['Enero', 'Octubre', 'Noviembre', 'Diciembre']);
    await expect(mes).toBeFocused();
    await mes.fill('');
    await mes.pressSequentially('sep');
    await expect(mes).toHaveValue('Septiembre');
    await expect(anio).toBeFocused();
    await anio.pressSequentially('2031');
    await expect(anio).toHaveValue('20');
    // Borrar en vacío regresa al anterior; ahí el mes escogido se borra completo.
    await anio.fill('');
    await anio.press('Backspace');
    await expect(mes).toBeFocused();
    await mes.press('Backspace');
    await expect(mes).toHaveValue('');
    // La flecha abre los doce, en cuatro columnas, y escoger pasa al año.
    await hoja.getByRole('button', { name: 'Ver los meses' }).click();
    const opciones = hoja.getByRole('listbox', { name: 'Meses' }).getByRole('option');
    await expect(opciones).toHaveCount(12);
    const [ene, may] = await Promise.all([opciones.nth(0).boundingBox(), opciones.nth(4).boundingBox()]);
    expect(Math.round(may!.y)).toBeGreaterThan(Math.round(ene!.y));
    expect(Math.round(ene!.height)).toBe(44);
    await opciones.nth(3).click();
    await expect(mes).toHaveValue('Abril');
    await expect(anio).toBeFocused();
    await anio.fill('1994');
    await dia.fill('31');
    await expect(hoja.getByText('Abril tiene 30 días.')).toBeVisible();
    await expect(dia).toHaveAttribute('aria-invalid', 'true');
  });
```

    (`dia.fill('31')` con abril ya escogido: la pieza no deja entrar «31» y queda «3». Si es así, la prueba lo dice: `await expect(dia).toHaveValue('3')` y el aviso se prueba al revés: primero el día 31, luego el mes 4 con `mes.fill('4')`, y ahí sale «Abril tiene 30 días.». Quien programa deja la versión que corresponda a la pieza, sin cambiar la pieza por la prueba.)

- [ ] **Paso 10: verde sin navegador.** `P exec tsc --noEmit -p .`, `P lint`, `P test` → verde.

- [ ] **Paso 11: comprobación visual.** Crear `tests/e2e/zz-fotos-critica-t13.alumna.ts`:

```ts
// Provisional (T13): se borra antes del commit.
import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, cuentaNueva, esComputadora, visit } from './alumna-helpers';

const CARPETA = 'test-results/zz-critica/t13';
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CARPETA}/${nombre}.png` });
const medir = async (page: Page, que: string) => {
  const h = page.getByRole('dialog');
  const caja = (await h.boundingBox())!;
  const rueda = await h.evaluate((el) => [...el.querySelectorAll<HTMLElement>('*'), el as HTMLElement].map((n) => n.scrollHeight - n.clientHeight).filter((d) => d > 1));
  console.log(`${que}: alto ${Math.round(caja.height)}, ancho ${Math.round(caja.width)}, rueda ${JSON.stringify(rueda)}`);
};
const ANCHOS = (page: Page) => (esComputadora(page) ? ([[1280, 800]] as const) : ([[390, 844], [360, 740], [768, 1024]] as const));

test('Tus datos con la fecha (l-fec)', async ({ page }) => {
  for (const [w, h] of ANCHOS(page)) {
    await page.setViewportSize({ width: w, height: h });
    const hoja = await cuentaNueva(page, `t13-fec-${w}`);
    await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
    await hoja.getByLabel('Apellido').fill('Martínez');
    await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
    await foto(page, `${w}-fec-vacia`);
    await medir(page, `l-fec ${w} vacía`);
    await hoja.getByLabel('Día', { exact: true }).fill('14');
    await hoja.getByLabel('Mes', { exact: true }).pressSequentially('m');
    await foto(page, `${w}-fec-mes`);
    await hoja.getByLabel('Mes', { exact: true }).fill('');
    await hoja.getByRole('button', { name: 'Ver los meses' }).click();
    await page.waitForTimeout(300);
    await foto(page, `${w}-fec-lista`);
    await medir(page, `l-fec ${w} con los doce`);
    await hoja.getByRole('option', { name: 'Marzo' }).click();
    await hoja.getByLabel('Año', { exact: true }).fill('1994');
    await foto(page, `${w}-fec-llena`);
  }
});

test.describe('con Sofía', () => {
  test.use({ storageState: ALUMNA });
  test('Tu cumpleaños (l-cum)', async ({ page }) => {
    for (const [w, h] of ANCHOS(page)) {
      await page.setViewportSize({ width: w, height: h });
      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
      const hoja = page.getByRole('dialog', { name: 'Tu cumpleaños' });
      await expect(hoja.getByLabel('Mes', { exact: true })).toHaveValue('Marzo');
      await foto(page, `${w}-cum-abre`);
      await medir(page, `l-cum ${w} abre`);
      await hoja.getByRole('button', { name: 'Ver los meses' }).click();
      await page.waitForTimeout(300);
      await foto(page, `${w}-cum-lista`);
      await medir(page, `l-cum ${w} con los doce`);
      await hoja.getByLabel('Mes', { exact: true }).press('Escape');
      await hoja.getByLabel('Mes', { exact: true }).press('Backspace');
      await hoja.getByLabel('Mes', { exact: true }).pressSequentially('ma');
      await foto(page, `${w}-cum-mes`);
      await hoja.getByRole('button', { name: 'Cerrar' }).click();
    }
  });
});
```

  `P fotos zz-fotos-critica-t13.alumna.ts --puerto 3172` (una invocación). Comparar con `D\shots\l\l-fec-*` y `l-cum-*` del mismo ancho y estado; medir los altos y lo que rueda de la tabla de arriba (del `console.log`), los 44 de los botones de la lista, sus 4 columnas, la flecha de 40 × 44, la proporción de los tres y que con la lista abierta el último renglón de meses quede a la vista sobre «Continuar» o «Guardar». Toda diferencia se corrige o se anota para enseñarla.

- [ ] **Paso 12: las pruebas de navegador tocadas.** `$env:E2E_PORT='3172'; P test:e2e tests/e2e/entrar.alumna.ts tests/e2e/datos.alumna.ts tests/e2e/casos-2f.alumna.ts` → verde.

- [ ] **Paso 13: commit.** Borrar `tests/e2e/zz-fotos-critica-t13.alumna.ts`. `git -C <W> add src/lib/alumna/fecha-nacimiento.ts src/components/alumna/campo-fecha.tsx src/app/alumna/entrar/profile-step.tsx "src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx" src/lib/alumna/mis-datos.ts src/app/alumna/alumna.css tests/alumna-fecha-nacimiento.test.ts tests/alumna-mis-datos.test.ts tests/e2e/alumna-helpers.ts tests/e2e/entrar.alumna.ts tests/e2e/datos.alumna.ts tests/e2e/casos-2f.alumna.ts tests/e2e/capturas.alumna.ts tests/e2e/capturas-4c.alumna.ts` y `git -C <W> commit -m "Alumna: la fecha de nacimiento en tres campos, con el mes que se escribe o se escoge, en Tus datos y en Tu cumpleaños"`.

---

## T14 · Tus datos: todos los errores a la vez, cada uno en lo suyo (Opus, high · tanda a4)

**Archivos:** nuevos `src/lib/alumna/tus-datos.ts` y `tests/alumna-tus-datos.test.ts`; cambian `src/app/alumna/entrar/profile-step.tsx`, `src/lib/alumna/profile.ts` (sus textos pasan al archivo nuevo y se reexportan), `src/components/alumna/field.tsx` y `src/components/alumna/phone-field.tsx` (solo `data-campo` en su raíz), `src/components/alumna/campo-fecha.tsx` (`data-campo`); pruebas: `tests/e2e/entrar.alumna.ts`; provisional `tests/e2e/zz-fotos-critica-t14.alumna.ts`.

**Dibujo:** grupo 2 de `DIBUJO-l` (`l-err`), §4 «Errores». Fuente: `mas-3e-l.js` renglones 194 a 203 (`glerr`: «dia», «todo», «imp»); `mas-3e-l.css` renglones 37 a 50. Fotos: `D\shots\l\l-err-*.png`.

**Lo que contesta el servidor hoy:** `saveProfile` usa `parseInput` (`src/lib/validation.ts`), que devuelve **el primer error**; la fecha llega como un solo valor y su error marca los tres campos. Eso no cambia: la pantalla revisa todo antes de mandar (con los mismos textos del servidor) y solo si pasa, manda. Lo que el servidor conteste después (por ejemplo, un celular que la pantalla dejó pasar o los Términos que cambiaron) sale como hoy, en su campo o arriba del botón. Salud (Conócete y Tu salud) ya marca todo a la vez (`conocete-form.tsx`): no se toca.

**Valores que se miden:**

| Pieza | Valor (del dibujo) |
|---|---|
| Cuándo | al tocar «Continuar»: todo lo que falta, a la vez; el foco a lo primero que falta (nombre, apellido, celular, la parte de la fecha, la casilla); cada aviso se va al cambiar lo suyo, como en Conócete |
| Dónde | cada aviso bajo lo suyo; nombre y apellido alineados arriba (`.gl-dat .dos{align-items:start}`) aunque solo uno tenga aviso |
| Textos | «Escribe tu nombre.», «Escribe tu apellido.», «Escribe tu celular.» (o «A tu celular le faltan números: son 10.» o «Revisa tu celular: le faltan o le sobran números.»), los de la fecha de la T13, «Marca la casilla para crear tu cuenta.» |
| Con avisos | 6 px entre el rótulo, el campo y su aviso (`.gl-err .campo{gap:6px}`) |
| Con todo vacío | 12 px entre piezas (`.gl-err-todo .hoja{gap:12px}`); a 360 × 740: 8 entre piezas, 4 dentro de cada campo, 16 abajo y **sin** la liga del correo (`.tel.a360 .ln.gl-err-todo`) |
| Altos (§3) | 390 × 844: 644 con el caso del usuario (falta el día y la casilla) y 671 con todo vacío; 360 × 740: 629 (el tope) con todo vacío, rueda de 8 a 17 px por dentro y **ningún aviso queda bajo el botón** |
| Fecha imposible | «31 de abril»: el día en tierra y «Abril tiene 30 días.» (`imp`) |

- [ ] **Paso 1: la prueba que falla.** Crear `tests/alumna-tus-datos.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { FECHA_VACIA, MESES_NOMBRE } from '@/lib/alumna/fecha-nacimiento';
import { CELULAR_CORTO, CELULAR_REVISA, MARCA_TERMINOS, primeroQueFalta, revisarTusDatos } from '@/lib/alumna/tus-datos';

const HOY = '2026-12-15';
const fecha = (dia: string, mes: number, anio: string) => ({ dia, mes, mesTexto: mes ? MESES_NOMBRE[mes - 1] : '', anio });
const LLENOS = { name: 'Sofía', lastName: 'Martínez', phone: '998 214 5530', fecha: fecha('14', 3, '1994'), terminos: true, pideTerminos: true };

describe('Tus datos: todo lo que falta, a la vez', () => {
  it('con todo bien, nada', () => {
    expect(revisarTusDatos(LLENOS, HOY)).toEqual({});
  });

  it('con todo vacío, un aviso en cada cosa', () => {
    expect(revisarTusDatos({ name: ' ', lastName: '', phone: '', fecha: FECHA_VACIA, terminos: false, pideTerminos: true }, HOY)).toEqual({
      name: 'Escribe tu nombre.',
      lastName: 'Escribe tu apellido.',
      phone: 'Escribe tu celular.',
      fecha: { partes: ['dia', 'mes', 'anio'], texto: 'Escribe tu fecha de nacimiento.' },
      aceptaTerminos: MARCA_TERMINOS,
    });
  });

  it('el caso del usuario: falta el día y la casilla; solo esas dos', () => {
    expect(revisarTusDatos({ ...LLENOS, fecha: fecha('', 3, '1994'), terminos: false }, HOY)).toEqual({
      fecha: { partes: ['dia'], texto: 'Falta el día.' },
      aceptaTerminos: MARCA_TERMINOS,
    });
  });

  it('una fecha que no existe se dice en el día; quien ya aceptó los Términos no ve la casilla', () => {
    expect(revisarTusDatos({ ...LLENOS, fecha: fecha('31', 4, '1994'), terminos: false, pideTerminos: false }, HOY)).toEqual({ fecha: { partes: ['dia'], texto: 'Abril tiene 30 días.' } });
  });

  it('el celular, con los textos del servidor', () => {
    expect(CELULAR_CORTO).toBe('A tu celular le faltan números: son 10.');
    expect(revisarTusDatos({ ...LLENOS, phone: '998 21' }, HOY)).toEqual({ phone: CELULAR_CORTO });
    expect(revisarTusDatos({ ...LLENOS, phone: '998 21x' }, HOY)).toEqual({ phone: CELULAR_REVISA });
    expect(revisarTusDatos({ ...LLENOS, phone: '+1 415 555 2671' }, HOY)).toEqual({});
  });

  it('el foco va a lo primero que falta, en el orden de la pantalla', () => {
    expect(primeroQueFalta({ phone: 'x', aceptaTerminos: 'y' })).toBe('celular');
    expect(primeroQueFalta({ fecha: { partes: ['mes', 'anio'], texto: 'z' }, aceptaTerminos: 'y' })).toBe('nacimiento-mes');
    expect(primeroQueFalta({ aceptaTerminos: 'y' })).toBe('terminos');
    expect(primeroQueFalta({})).toBeNull();
  });
});
```

  (Los ids `nombre`, `apellido`, `celular` y `terminos` son los de `profile-step.tsx` hoy; si alguno es otro, la prueba y `primeroQueFalta` usan el real.)

- [ ] **Paso 2:** `P test tests/alumna-tus-datos.test.ts` → FALLA.

- [ ] **Paso 3: la revisión, sin pantalla.** Crear `src/lib/alumna/tus-datos.ts`:

```ts
import { avisoDeFecha, faltaDeFecha, type Parte, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { normalizePhone, splitPhone } from '@/lib/phone';

/*
 * Tus datos (primera crítica de la alumna, PC4; `l-err`): al tocar «Continuar» se revisa todo a la vez y cada aviso va bajo lo
 * suyo. Con los mismos textos que el servidor (`src/lib/alumna/profile.ts` los toma de aquí), que sigue revisando todo.
 */

/** El celular de México al que le faltan números (el campo no deja escribir más de 10). */
export const CELULAR_CORTO = 'A tu celular le faltan números: son 10.';
export const CELULAR_REVISA = 'Revisa tu celular: le faltan o le sobran números.';
export const MARCA_TERMINOS = 'Marca la casilla para crear tu cuenta.';

export type ErroresTusDatos = {
  name?: string;
  lastName?: string;
  phone?: string;
  fecha?: { partes: Parte[]; texto: string };
  aceptaTerminos?: string;
};

/** ¿El celular no se puede guardar? Su texto, el mismo del servidor (`profileSchema`); null si está bien. */
export function errorDeCelular(v: string): string | null {
  const t = v.trim();
  if (!t) return 'Escribe tu celular.';
  const raro = /[^+\d\s().-]/.test(t) || t.length > 40;
  if (!raro && normalizePhone(t)) return null;
  if (raro) return CELULAR_REVISA;
  const { country, national } = splitPhone(t);
  return country === 'MX' && national.length < 10 ? CELULAR_CORTO : CELULAR_REVISA;
}

export function revisarTusDatos(
  d: { name: string; lastName: string; phone: string; fecha: PartesFecha; terminos: boolean; pideTerminos: boolean },
  hoy: string,
): ErroresTusDatos {
  const e: ErroresTusDatos = {};
  if (!d.name.trim()) e.name = 'Escribe tu nombre.';
  if (!d.lastName.trim()) e.lastName = 'Escribe tu apellido.';
  const cel = errorDeCelular(d.phone);
  if (cel) e.phone = cel;
  const falta = faltaDeFecha(d.fecha);
  const aviso = falta ? null : avisoDeFecha(d.fecha, hoy);
  if (falta) e.fecha = falta;
  else if (aviso) e.fecha = { partes: [aviso.campo], texto: aviso.texto };
  if (d.pideTerminos && !d.terminos) e.aceptaTerminos = MARCA_TERMINOS;
  return e;
}

/** El id de lo primero que falta, en el orden de la pantalla (el foco va ahí); null si nada. */
export function primeroQueFalta(e: ErroresTusDatos): string | null {
  if (e.name) return 'nombre';
  if (e.lastName) return 'apellido';
  if (e.phone) return 'celular';
  if (e.fecha) return `nacimiento-${e.fecha.partes[0]}`;
  if (e.aceptaTerminos) return 'terminos';
  return null;
}
```

  `errorDeCelular` debe dar **lo mismo** que el `transform` del celular en `profileSchema` (`src/lib/alumna/profile.ts`): antes de escribirla, leer ese `transform` y copiar su orden de revisión (si usa `splitPhone` u otra función para decidir «corto», usar la misma; los nombres de arriba son los de hoy y se confirman con `grep -n "export function" src/lib/phone.ts`). Los textos de «Escribe tu nombre.», «Escribe tu apellido.» y «Escribe tu celular.» también se confirman contra `profileSchema`; si allá dicen otra cosa, se usa la de allá.

  En `src/lib/alumna/profile.ts`: se borran las constantes `CELULAR_CORTO` y `MARCA_TERMINOS` (y su comentario), arriba va `import { CELULAR_CORTO, CELULAR_REVISA, MARCA_TERMINOS } from '@/lib/alumna/tus-datos';` y `export { CELULAR_CORTO, MARCA_TERMINOS };` (quien las importa de `profile.ts` sigue igual). En `profileSchema`, `'Revisa tu celular: le faltan o le sobran números.'` pasa a `CELULAR_REVISA`. `P test tests/alumna-tus-datos.test.ts tests/alumna-profile.test.ts tests/alumna-session.test.ts` → PASA (los nombres de las pruebas de perfil se confirman con `ls tests | grep -i profile`).

- [ ] **Paso 4: el gancho para el aire de los campos con aviso.** En `src/components/alumna/field.tsx`, el `div` raíz de `AField` lleva `data-campo=""`; en `src/components/alumna/phone-field.tsx`, el `div` raíz también; en `src/components/alumna/campo-fecha.tsx`, el `div` de `role="group"`. No cambia nada que se vea: solo deja que Tus datos le dé 6 px a sus campos cuando hay avisos.

- [ ] **Paso 5: Tus datos revisa todo.** En `src/app/alumna/entrar/profile-step.tsx`:
  - imports: `import { primeroQueFalta, revisarTusDatos, type ErroresTusDatos } from '@/lib/alumna/tus-datos';` y `cn` de `@/lib/utils` si no está.
  - estado nuevo, junto a `error`: `const [faltan, setFaltan] = useState<ErroresTusDatos>({});` y un ayudante para quitar el aviso de lo que cambia:

```tsx
  // Cada aviso se va al cambiar lo suyo, como en Conócete (`h-con-*`); el del servidor también.
  const quita = (k: keyof ErroresTusDatos) => {
    setFaltan((f) => ({ ...f, [k]: undefined }));
    if (error?.field === (k === 'fecha' ? 'birthDate' : k)) setError(null);
  };
```

  - `save` empieza así (lo de la T13 sobre `avisoDeFecha` se quita: ya lo revisa `revisarTusDatos`):

```tsx
  async function save(e: FormEvent) {
    e.preventDefault();
    // Todo a la vez, cada aviso en lo suyo (`l-err`); el foco, a lo primero que falta. Nada se manda hasta que pase.
    const todo = revisarTusDatos({ name, lastName, phone, fecha, terminos: terms, pideTerminos: !account.terminosAceptados }, hoy);
    setFaltan(todo);
    const primero = primeroQueFalta(todo);
    if (primero) return document.getElementById(primero)?.focus();
    const birthDate = fechaIso(fecha);
    // …desde aquí, lo de siempre (`setBusy(true)`, `setError(null)`, la acción y su respuesta)…
  }
```

    (`terms` y `account.terminosAceptados` son los nombres de hoy; si la T10 los cambió, se usan los nuevos.)
  - lo que se enseña, después de `save`:

```tsx
  // El aviso de cada cosa: el de la pantalla o, si pasó y el servidor contestó otro, el del servidor.
  const avisoDe = (k: 'name' | 'lastName' | 'phone' | 'aceptaTerminos') => faltan[k] ?? errorOf(k);
  const errorFecha: ErroresFecha | null = faltan.fecha ?? (error?.field === 'birthDate' ? { partes: ['dia', 'mes', 'anio'], texto: error.message } : null);
  const hayAvisos = Object.values(faltan).some(Boolean) || !!error?.field;
  // «Todo vacío» (`gl-err-todo`): cada cosa que se ve tiene su aviso.
  const todos = !!(faltan.name && faltan.lastName && faltan.phone && faltan.fecha && (account.terminosAceptados || faltan.aceptaTerminos));
```

  - el `form`:

```tsx
      <form
        id="datos"
        onSubmit={save}
        noValidate
        data-errores={hayAvisos ? '' : undefined}
        data-errores-todo={todos ? '' : undefined}
        className={cn(
          'flex flex-col gap-4',
          // `.gl-err .campo{gap:6px}`: con avisos, 6 px entre el rótulo, el campo y su aviso.
          'data-errores:[&_[data-campo]]:gap-1.5',
          // `.gl-err-todo .hoja{gap:12px}`: 12 entre piezas; los 16 de la hoja sobre el formulario se acortan a 12 (y a 8 a 360,
          // con 4 dentro de cada campo y 16 abajo en vez de 24: `.tel.a360 .ln.gl-err-todo`).
          'data-errores-todo:-mt-1 data-errores-todo:gap-3',
          'max-[380px]:data-errores-todo:-mt-2 max-[380px]:data-errores-todo:-mb-2 max-[380px]:data-errores-todo:gap-2 max-[380px]:data-errores-todo:[&_[data-campo]]:gap-1',
        )}
      >
```

  - nombre y apellido: su rejilla suma `items-start`; `error={avisoDe('name')}` / `error={avisoDe('lastName')}`, con `onChange={(e) => { setName(e.target.value); quita('name'); }}` (y lo mismo con `lastName`).
  - celular: `error={avisoDe('phone')}` y `onChange={(v) => { setPhone(v); quita('phone'); }}`.
  - fecha: `errores={errorFecha}` y `onChange={(v) => { setFecha(v); quita('fecha'); }}`.
  - casilla: `error={avisoDe('aceptaTerminos')}` y en su `onChange`, `quita('aceptaTerminos')` en lugar del `if (error?.field === 'aceptaTerminos') setError(null);`.
  - la liga del correo (el `ASheetFooter`): a su `className` de hoy se suma `todos && 'max-[380px]:hidden'` (con `cn`).
  - el foco de la casilla tras el error del servidor se queda.

- [ ] **Paso 6: la prueba de navegador.** En `tests/e2e/entrar.alumna.ts`, junto a «la casilla de Términos…»:

```ts
  // Primera crítica, PC4 (`l-err`): al tocar «Continuar» se marca todo lo que falta, cada aviso bajo lo suyo.
  test('Tus datos: todo lo que falta se marca a la vez, cada aviso bajo lo suyo, y nada queda bajo el botón', async ({ page }) => {
    const hoja = await cuentaNueva(page, 'errores-juntos');
    await hoja.getByLabel('Nombre', { exact: true }).fill('');
    await hoja.getByLabel('Apellido').fill('');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    for (const t of ['Escribe tu nombre.', 'Escribe tu apellido.', 'Escribe tu celular.', 'Escribe tu fecha de nacimiento.', 'Marca la casilla para crear tu cuenta.']) {
      await expect(hoja.getByText(t, { exact: true })).toBeVisible();
    }
    await expect(hoja.getByLabel('Nombre', { exact: true })).toBeFocused();
    // Ningún aviso bajo el botón.
    const boton = (await hoja.getByRole('button', { name: 'Continuar' }).boundingBox())!;
    for (const aviso of await hoja.getByRole('alert').all()) expect((await aviso.boundingBox())!.y).toBeLessThan(boton.y);
    // El caso del usuario: solo falta el día y la casilla; solo esos dos se marcan.
    await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
    await hoja.getByLabel('Apellido').fill('Martínez');
    await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
    await hoja.getByLabel('Mes', { exact: true }).fill('3');
    await hoja.getByLabel('Año', { exact: true }).fill('1994');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByText('Falta el día.')).toBeVisible();
    await expect(hoja.getByText('Marca la casilla para crear tu cuenta.')).toBeVisible();
    await expect(hoja.getByRole('alert')).toHaveCount(2);
    await expect(hoja.getByLabel('Día', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(hoja.getByLabel('Mes', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');
    await expect(hoja.getByLabel('Día', { exact: true })).toBeFocused();
  });
```

  (Si `AFieldError` no lleva `role="alert"`, se cuentan los avisos por su texto o por `[id$="-error"]`.) Y en «la casilla de Términos: sin marcarla no pasa…»: con los demás llenos sigue saliendo solo el aviso de la casilla; si la prueba esperaba la ida al servidor (por ejemplo, «Continuar» ocupado), ya no va: se ajusta a que el aviso sale sin ir al servidor.

- [ ] **Paso 7: verde sin navegador.** `P exec tsc --noEmit -p .`, `P lint`, `P test` → verde.

- [ ] **Paso 8: comprobación visual.** Crear `tests/e2e/zz-fotos-critica-t14.alumna.ts`:

```ts
// Provisional (T14): se borra antes del commit.
import { test, type Page } from '@playwright/test';
import { cuentaNueva, esComputadora, marcarTerminos } from './alumna-helpers';

const CARPETA = 'test-results/zz-critica/t14';
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CARPETA}/${nombre}.png` });
const medir = async (page: Page, que: string) => {
  const h = page.getByRole('dialog');
  const alto = Math.round((await h.boundingBox())!.height);
  const rueda = await h.evaluate((el) => [...el.querySelectorAll<HTMLElement>('*'), el as HTMLElement].map((n) => n.scrollHeight - n.clientHeight).filter((d) => d > 1));
  const boton = (await h.getByRole('button', { name: 'Continuar' }).boundingBox())!;
  const errores = await h.locator('[id$="-error"], [role="alert"]').all();
  const debajo = (await Promise.all(errores.map((a) => a.boundingBox()))).filter((b) => b && b.y > boton.y).length;
  console.log(`${que}: alto ${alto}, rueda ${JSON.stringify(rueda)}, avisos bajo el botón ${debajo}`);
};
const ANCHOS = (page: Page) => (esComputadora(page) ? ([[1280, 800]] as const) : ([[390, 844], [360, 740], [768, 1024]] as const));

test('Tus datos con errores (l-err)', async ({ page }) => {
  for (const [w, h] of ANCHOS(page)) {
    await page.setViewportSize({ width: w, height: h });
    // Todo vacío.
    let hoja = await cuentaNueva(page, `t14-todo-${w}`);
    await hoja.getByLabel('Nombre', { exact: true }).fill('');
    await hoja.getByLabel('Apellido').fill('');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await page.waitForTimeout(300);
    await foto(page, `${w}-err-todo`);
    await medir(page, `l-err ${w} todo`);
    // El caso del usuario: falta el día y la casilla.
    hoja = await cuentaNueva(page, `t14-dia-${w}`);
    await hoja.getByLabel('Nombre', { exact: true }).fill('Sofía');
    await hoja.getByLabel('Apellido').fill('Martínez');
    await hoja.getByLabel('Celular', { exact: true }).fill('9982145530');
    await hoja.getByLabel('Mes', { exact: true }).fill('3');
    await hoja.getByLabel('Año', { exact: true }).fill('1994');
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await page.waitForTimeout(300);
    await foto(page, `${w}-err-dia`);
    await medir(page, `l-err ${w} día y casilla`);
    // 31 de abril.
    await hoja.getByLabel('Día', { exact: true }).fill('31');
    await hoja.getByLabel('Mes', { exact: true }).fill('4');
    await marcarTerminos(hoja);
    await foto(page, `${w}-err-imp`);
  }
});
```

  `P fotos zz-fotos-critica-t14.alumna.ts --puerto 3172`. Comparar con `D\shots\l\l-err-390.png`, `l-err-390-todo.png`, `l-err-390-imp.png`, `l-err-360*.png`, `l-err-768-todo.png` y `l-err-1280*.png`; medir los altos de la tabla (644, 671, 629), lo que rueda a 360 (8 a 17), «avisos bajo el botón 0» en todos, los 6 px (4 a 360 con todo vacío) entre rótulo, campo y aviso, y que a 360 con todo vacío no esté la liga del correo. Si los 12 y 8 px entre piezas o los 16 de abajo no se logran desde `ProfileStep` (los da la hoja de `EntrarFlow`), **no se toca `entrar-flow.tsx`**: se anota en el estado con la medida y se pide a la sesión de la contraseña (Choque 10).

- [ ] **Paso 9: las pruebas de navegador tocadas.** `$env:E2E_PORT='3172'; P test:e2e tests/e2e/entrar.alumna.ts` → verde.

- [ ] **Paso 10: commit.** Borrar `tests/e2e/zz-fotos-critica-t14.alumna.ts`. `git -C <W> add src/lib/alumna/tus-datos.ts src/lib/alumna/profile.ts src/app/alumna/entrar/profile-step.tsx src/components/alumna/field.tsx src/components/alumna/phone-field.tsx src/components/alumna/campo-fecha.tsx tests/alumna-tus-datos.test.ts tests/e2e/entrar.alumna.ts` y `git -C <W> commit -m "Alumna: Tus datos marca todo lo que falta a la vez, cada aviso bajo lo suyo"`.

---

## T15 · El código que no llega: a los 15 segundos, «¿No llega? Búscalo en Spam.» (Opus, high · tanda a2, a la vez con T12)

**Archivos:** nuevos `src/lib/alumna/codigo-apoyo.ts` y `tests/alumna-codigo-apoyo.test.ts`; cambian `src/app/alumna/entrar/code-step.tsx`, `src/app/alumna/alumna.css` (una animación al final); pruebas: `tests/e2e/entrar.alumna.ts`; provisional `tests/e2e/zz-fotos-critica-t15.alumna.ts`.

**Dibujo:** grupo 4 de `DIBUJO-l` (`l-cod`), §4 «Código», §6 «Código». Aprobado: «toma el lugar del renglón con el correo». Fuente: `mas-3e-l.js` renglones 238 a 245 (`codL`); `mas-3e-l.css` renglones 56 a 65 (`gl-ent`: aparece en 0.35 s `ease-out`). Fotos: `D\shots\l\l-cod-*.png`.

**Antes de programar:** leer `src/app/alumna/entrar/code-step.tsx` **tal como quedó tras la T10** (`reservas-acceso` lo pudo cambiar: quizá una prop `alEntrar`). Lo de abajo usa lo de hoy (`RESEND_SECONDS`, `wait`, `sentAgain`, el `lead` de `ASheetHeader` con `CorreoMandado`); si cambió de nombre, se usa el nuevo sin cambiar lo que hace. `paso-codigo.tsx` (el código de Tu cuenta) **no se toca** (Choque 7).

**Valores que se miden:**

| Pieza | Valor (del dibujo) |
|---|---|
| Recién mandado | «Lo mandamos a sofia.martinez@gmail.com.»; a 360, solo el correo (ya lo hace `CorreoMandado`) |
| A los 15 s | el mismo renglón dice «¿No llega? Búscalo en Spam.», en el mismo lugar; aparece en 0.35 s `ease-out` (`gl-ent`); con movimiento reducido, sin animación; lo anuncia el lector (`role="status"`) |
| El alto | la hoja no cambia de alto: 266 a 390 × 844 y a 360 × 740 (§3); 283 con error |
| El reloj | sigue: «Reenviar en 0:15» a los 15 s |
| Pidió otro | «Te mandamos otro. Búscalo en Spam.» (ya existe) |
| Con error | el error va solo; el renglón se esconde (ya existe: `leadClassName={error ? 'hidden' : undefined}`) |

- [ ] **Paso 1: la prueba que falla.** Crear `tests/alumna-codigo-apoyo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { NO_LLEGA, OTRO_MANDADO, SPAM_A_LOS, apoyoDelCodigo } from '@/lib/alumna/codigo-apoyo';

describe('el renglón de apoyo de «Escribe tu código»', () => {
  it('a quién se mandó; a los 15 segundos, que lo busque en Spam; al pedir otro, que lo busque ahí', () => {
    expect(SPAM_A_LOS).toBe(15);
    expect(NO_LLEGA).toBe('¿No llega? Búscalo en Spam.');
    expect(OTRO_MANDADO).toBe('Te mandamos otro. Búscalo en Spam.');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 0 })).toBe('correo');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 14 })).toBe('correo');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 15 })).toBe('spam');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 30 })).toBe('spam');
    expect(apoyoDelCodigo({ otroMandado: true, segundos: 2 })).toBe('otro');
  });
});
```

- [ ] **Paso 2:** `P test tests/alumna-codigo-apoyo.test.ts` → FALLA.

- [ ] **Paso 3: la lógica.** Crear `src/lib/alumna/codigo-apoyo.ts`:

```ts
/*
 * El renglón de apoyo de «Escribe tu código» (primera crítica de la alumna, C1; aprobado: «toma el lugar del renglón con el
 * correo»): a quién se mandó; a los 15 segundos, que lo busque en Spam, en el mismo lugar; al pedir otro, que lo busque ahí.
 */

export const SPAM_A_LOS = 15;
export const NO_LLEGA = '¿No llega? Búscalo en Spam.';
export const OTRO_MANDADO = 'Te mandamos otro. Búscalo en Spam.';

export function apoyoDelCodigo(o: { otroMandado: boolean; segundos: number }): 'correo' | 'spam' | 'otro' {
  if (o.otroMandado) return 'otro';
  return o.segundos >= SPAM_A_LOS ? 'spam' : 'correo';
}
```

- [ ] **Paso 4:** `P test tests/alumna-codigo-apoyo.test.ts` → PASA.

- [ ] **Paso 5: la animación.** Al final de `src/app/alumna/alumna.css` (después de `a-baja` si la T13 ya la puso; esta tarea puede ir antes):

```css
/* Primera crítica de la alumna (`gl-ent` de mas-3e-l.css): el renglón del código que cambia a los 15 s aparece. */
@keyframes a-viene {
  from {
    opacity: 0;
  }
}
```

- [ ] **Paso 6: el renglón.** En `src/app/alumna/entrar/code-step.tsx`:
  - `import { NO_LLEGA, OTRO_MANDADO, apoyoDelCodigo } from '@/lib/alumna/codigo-apoyo';`
  - antes del `return`:

```tsx
  // A los 15 segundos de mandado (el reloj de «Reenviar» empieza en 30), el renglón cambia a Spam en su lugar (`l-cod`).
  const apoyo = apoyoDelCodigo({ otroMandado: sentAgain, segundos: RESEND_SECONDS - wait });
```

  - el `lead` de `ASheetHeader` pasa a:

```tsx
        lead={
          apoyo === 'otro' ? (
            OTRO_MANDADO
          ) : apoyo === 'spam' ? (
            // `role="status"`: el lector lo dice al cambiar. Aparece sin mover nada (`gl-ent`); con movimiento reducido, de golpe.
            <span role="status" className="block truncate motion-safe:animate-[a-viene_.35s_ease-out_both]">
              {NO_LLEGA}
            </span>
          ) : (
            <CorreoMandado email={email} />
          )
        }
```

  - el comentario de arriba del `ASheetHeader` suma: «A los 15 segundos, si no ha pedido otro, el renglón dice que lo busque en Spam (primera crítica, C1).»; el de abajo («Lo de Spam sale hasta que pide otro código…») pasa a «Lo de Spam sale a los 15 segundos o al pedir otro código, en el renglón de arriba.».
  - Si `wait` no vuelve a 30 al pedir otro (porque `sentAgain` ya manda), no importa: con `sentAgain` el renglón es «otro».

- [ ] **Paso 7: la prueba de navegador.** En `tests/e2e/entrar.alumna.ts`, después de ««Escribe tu código» dice dónde buscarlo al pedir otro…»:

```ts
  // Primera crítica, C1 (`l-cod`): a los 15 s el renglón cambia a Spam en su lugar; la hoja no cambia de alto y el reloj sigue.
  test('«Escribe tu código»: a los 15 segundos dice que lo busque en Spam, en el mismo renglón y sin cambiar el alto', async ({ page }) => {
    await page.clock.install();
    await visit(page, '/entrar');
    const correo = correoDe(page, 'spam-15');
    await pedirCodigo(page, correo);
    const hoja = page.getByRole('dialog');
    const alto = async () => Math.round((await hoja.boundingBox())!.height);
    const antes = await alto();
    await page.clock.runFor(14_000);
    await expect(hoja.getByText('¿No llega? Búscalo en Spam.')).toHaveCount(0);
    await page.clock.runFor(1_000);
    const spam = hoja.getByText('¿No llega? Búscalo en Spam.');
    await expect(spam).toBeVisible();
    await expect(hoja.getByText(correo, { exact: false })).toHaveCount(0);
    await expect(hoja.getByText('Reenviar en 0:15')).toBeVisible();
    expect(await alto()).toBe(antes);
    if (!esComputadora(page)) await enUnRenglonAloAncho(hoja, spam);
  });
```

  (`enUnRenglonAloAncho` ya existe en ese archivo; «Reenviar en 0:15» es el texto del reloj de hoy: confirmar con `grep -n "Reenviar en" src/app/alumna/entrar/code-step.tsx`. Si `page.clock.install()` antes de `visit` estorba al servidor de desarrollo, se instala después de `visit` y antes de `pedirCodigo`.) La prueba de hoy ««Escribe tu código» dice dónde buscarlo al pedir otro…» espera 35 s reales para «Enviarme otro código»: con el cambio sigue igual, pero ahora entre los 15 y los 30 s el renglón dice Spam; su `expect(renglon).toBeVisible()` va antes de los 15 s y no cambia.

- [ ] **Paso 8: verde sin navegador.** `P exec tsc --noEmit -p .`, `P lint`, `P test` → verde.

- [ ] **Paso 9: comprobación visual.** Crear `tests/e2e/zz-fotos-critica-t15.alumna.ts`:

```ts
// Provisional (T15): se borra antes del commit.
import { test, type Page } from '@playwright/test';
import { CODIGO, correoDe, esComputadora, pedirCodigo, visit } from './alumna-helpers';

const CARPETA = 'test-results/zz-critica/t15';
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CARPETA}/${nombre}.png` });
const alto = async (page: Page) => Math.round((await page.getByRole('dialog').boundingBox())!.height);
const ANCHOS = (page: Page) => (esComputadora(page) ? ([[1280, 800]] as const) : ([[390, 844], [360, 740], [768, 1024]] as const));

test('el código a los 15 segundos (l-cod)', async ({ page }) => {
  for (const [w, h] of ANCHOS(page)) {
    await page.setViewportSize({ width: w, height: h });
    await page.clock.install();
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, `t15-${w}`));
    await foto(page, `${w}-cod-nuevo`);
    console.log(`l-cod ${w}: recién mandado ${await alto(page)}`);
    await page.clock.runFor(15_000);
    await page.waitForTimeout(400);
    await foto(page, `${w}-cod-quince`);
    console.log(`l-cod ${w}: a los 15 s ${await alto(page)}`);
    await page.getByLabel('Tu código de 6 números').fill(CODIGO.replace(/\d$/, (d) => String((Number(d) + 1) % 10)));
    await page.waitForTimeout(600);
    await foto(page, `${w}-cod-mal`);
    console.log(`l-cod ${w}: con error ${await alto(page)}`);
  }
});
```

  (El nombre del campo del código se confirma con `grep -n "aria-label\|label=" src/app/alumna/entrar/code-step.tsx`.) `P fotos zz-fotos-critica-t15.alumna.ts --puerto 3172`. Comparar con `D\shots\l\l-cod-390.png` (a los 15 s), `l-cod-390-nuevo.png`, `l-cod-390-mal.png`, `l-cod-360*.png`, `l-cod-768.png` y `l-cod-1280.png`; medir 266 (sin error, antes y a los 15 s: el mismo) y 283 con error, el renglón en una línea a todo el ancho en celular y «Reenviar en 0:15». Toda diferencia se corrige o se anota para enseñarla.

- [ ] **Paso 10:** `$env:E2E_PORT='3172'; P test:e2e tests/e2e/entrar.alumna.ts -g "Escribe tu código"` → verde.

- [ ] **Paso 11: commit.** Borrar `tests/e2e/zz-fotos-critica-t15.alumna.ts`. `git -C <W> add src/lib/alumna/codigo-apoyo.ts src/app/alumna/entrar/code-step.tsx src/app/alumna/alumna.css tests/alumna-codigo-apoyo.test.ts tests/e2e/entrar.alumna.ts` y `git -C <W> commit -m "Alumna: a los 15 segundos, «Escribe tu código» dice que lo busque en Spam, en el mismo renglón"`. Si la T12 corre a la vez, `tests/e2e/entrar.alumna.ts` va en fila: la T15 agrega su prueba a ese archivo después del commit de la T12.

---

## T16 · Las hojas sobre el teclado: lo que se esconde y lo que rueda (Opus, high · tanda a5)

**Archivos:** nuevos `src/components/alumna/rueda-teclado.ts`, `src/components/alumna/use-campo-a-la-vista.ts`; cambian `src/app/alumna/entrar/profile-step.tsx`, `src/app/alumna/entrar/conocete-step.tsx`, `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`; pruebas: `tests/e2e/datos.alumna.ts`; provisional `tests/e2e/zz-fotos-critica-t16.alumna.ts`. **No toca** `sheet.tsx`, `use-teclado.ts`, `teclado.ts`, `entrar-flow.tsx`, `email-step.tsx`, `crear-cuenta-step.tsx`, `paso-codigo.tsx` ni `hoja-correo.tsx`.

**Dibujo:** grupo 5 de `DIBUJO-l` (`l-tec-cod`, `l-tec-dat`, `l-tec-sal`, `l-tec-cum`, `l-tec-cto`), §4 «Teclado» y §3 «Con el teclado abierto». Fuente: `mas-3e-l.css` renglones 67 a 79 (`gl-kb`, `gl-rueda`); `mas-3e-l.js` renglones 248 a 264 (`tecL`). Fotos: `D\shots\l\l-tec-*.png` (390 y 360; las `-h` son las de hoy).

**Qué hojas:** las que tienen un campo de texto en la alumna: las vistas `paso` de `EntrarFlow` (Tus datos y Conócete, que lleva el cuadro de «Cuéntanos cuál»), el código (`l-tec-cod`, vista `codigo`) y las de Mis datos con `HojaDato` (Tu nombre, Tu celular, Tu cumpleaños y Tu contacto de emergencia). Tu salud de la cuenta **no**: en celular es página (`/cuenta/salud`) y en computadora la ventana no sube con el teclado (desde 600 la pieza no hace nada; Choque 9). La del correo (`hoja-correo.tsx`) y Entrar son de `reservas-acceso`. Congelar (`pausa-form.tsx`) es página. Tu nombre y Tu celular no tienen dibujo propio con teclado: siguen la regla de §4 (Choque 8).

**Antes de programar:** leer `git -C <W> show HEAD:src/app/alumna/entrar/entrar-flow.tsx` (ya trae lo de la T10), `src/components/alumna/sheet.tsx` (cómo pone `data-teclado` y si su raíz es `group/hoja`) y `src/components/alumna/use-teclado.ts`, tal como quedaron. Si el `<ASheet>` de `EntrarFlow` **no** lleva `teclado` también en las vistas `paso` y `codigo`, lo de Tus datos, Conócete y el código **se programa igual** (las clases no hacen nada sin `data-teclado`), pero su comprobación con teclado queda pendiente: se anota en el estado y se pide a la sesión de la contraseña, **sin cambiar `entrar-flow.tsx`** (Choque 6). Si la variante de grupo no se llama `group-data-[teclado]/hoja`, se usa la que defina `sheet.tsx` (`hoja-contrasena.tsx` es el modelo de cómo una pieza se adapta).

**Valores que se miden:**

| Pieza | Valor (del CSS del dibujo) |
|---|---|
| Regla | se quedan el título, el campo donde escribe, el botón y la ✕ (si la lleva); se esconden «Paso x de N», el rótulo de arriba («Mis datos»), los renglones de apoyo y las ligas de abajo (en Tus datos, el correo y «Usar otro correo»); lo demás rueda en medio |
| La hoja | `padding-bottom: 12px` (lo pone la pieza: `data-teclado:pb-3`); 12 px entre piezas a 390 y 8 a 360; en el código, 8 abajo |
| Lo que rueda (`gl-rueda`) | `flex: 0 1 auto; min-height: 0; overflow-y: auto`, sin barra; 14 px entre piezas (8 a 360); `margin: -4px -4px 0; padding: 4px 4px 8px` (abajo 4 a 360); a 360, 4 px entre rótulo y campo |
| El campo donde escribe | a la vista dentro de lo que rueda, con 12 px abajo (`rueda()`) |
| Altos sobre el teclado | código 238 (390 × 844, teclado de 336) y 226 (360 × 740, teclado de 291); Tus datos 381 / 338 (al tope); Conócete con «Sí» y su cuadro 381 / 338 (al tope); Tu cumpleaños 244 / 220 a 224; Tu contacto 354 / 324 |
| El código | no se esconde nada: no lleva botón (entra solo con el sexto número) |

- [ ] **Paso 1: las clases de lo que rueda.** Crear `src/components/alumna/rueda-teclado.ts`:

```ts
/**
 * `.gl-rueda` de la primera crítica de la alumna (mas-3e-l.css): con el teclado arriba (`data-teclado` de la hoja, que pone
 * `ASheet teclado`), lo de en medio rueda por dentro y el título y el botón se quedan quietos. 14 px entre piezas (8 a 360),
 * 4 px de más a los lados y arriba para que el aro del foco no se corte, 8 abajo (4 a 360). Sin teclado no cambia nada.
 * Van escritas enteras para que Tailwind las encuentre.
 */
export const RUEDA_TECLADO =
  'group-data-[teclado]/hoja:-mx-1 group-data-[teclado]/hoja:-mt-1 group-data-[teclado]/hoja:min-h-0 group-data-[teclado]/hoja:shrink group-data-[teclado]/hoja:overflow-y-auto group-data-[teclado]/hoja:px-1 group-data-[teclado]/hoja:pt-1 group-data-[teclado]/hoja:pb-2 group-data-[teclado]/hoja:gap-3.5 group-data-[teclado]/hoja:[scrollbar-width:none] max-[380px]:group-data-[teclado]/hoja:gap-2 max-[380px]:group-data-[teclado]/hoja:pb-1 max-[380px]:group-data-[teclado]/hoja:[&_[data-campo]]:gap-1 [&>*]:shrink-0';

/** Lo que no rueda (el título, el botón): no se achica. */
export const FIJO_TECLADO = 'group-data-[teclado]/hoja:shrink-0';

/** Para la hoja que se arma aquí (`HojaDato`): 12 px entre piezas con el teclado (8 a 360), como `.gl-kb .hoja`. */
export const HOJA_TECLADO = 'data-teclado:gap-3 max-[380px]:data-teclado:gap-2';
```

  Y `src/components/alumna/use-campo-a-la-vista.ts`:

```ts
'use client';

import { useEffect } from 'react';
import { useTeclado } from '@/components/alumna/use-teclado';

/**
 * Con el teclado arriba, el campo donde escribe queda a la vista dentro de lo que rueda, con 12 px abajo (`rueda()` de
 * mas-3e-l.js). Lo usa la pantalla que va dentro de una `ASheet teclado`.
 */
export function useCampoALaVista(activo = true) {
  const kb = useTeclado(activo);
  useEffect(() => {
    if (kb <= 0) return;
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || !el.closest('[data-teclado]')) return;
    const campo = el.closest<HTMLElement>('[data-campo]') ?? el;
    campo.style.scrollMarginBottom = '12px';
    campo.scrollIntoView({ block: 'nearest' });
  }, [kb]);
}
```

  (`useTeclado` es de `reservas-acceso`: se usa, no se cambia. Si tras la T10 se llama distinto, recibe otros argumentos o vive en otro archivo, se importa y se llama como esté.)

- [ ] **Paso 2: Tus datos.** En `src/app/alumna/entrar/profile-step.tsx`:
  - imports: `RUEDA_TECLADO` y `FIJO_TECLADO` de `@/components/alumna/rueda-teclado`, `useCampoALaVista` de `@/components/alumna/use-campo-a-la-vista`; en el cuerpo, `useCampoALaVista();`.
  - el paso se esconde: `step={<div className="in-data-[teclado]:hidden"><AStepHeader n={step.n} of={step.of} name={step.name} /></div>}`.
  - el formulario se parte en lo que rueda y el botón. Sin teclado, el aire queda **igual que hoy** (medir antes con la foto de la T14 y que no cambie):

```tsx
      <form
        id="datos"
        onSubmit={save}
        noValidate
        data-errores={hayAvisos ? '' : undefined}
        data-errores-todo={todos ? '' : undefined}
        className={cn(
          /* …las clases de la T14… */
          'group-data-[teclado]/hoja:min-h-0 group-data-[teclado]/hoja:shrink group-data-[teclado]/hoja:gap-3 max-[380px]:group-data-[teclado]/hoja:gap-2',
        )}
      >
        {/* Sin teclado no cuenta (`contents`); con él, lo que rueda: los campos y la casilla (`l-tec-dat`). */}
        <div className={cn('contents group-data-[teclado]/hoja:flex group-data-[teclado]/hoja:flex-col', RUEDA_TECLADO)}>
          {/* …nombre y apellido, celular, fecha, el aviso general y la casilla, como estaban… */}
        </div>
        <div className={cn('flex flex-col gap-2', FIJO_TECLADO)}>
          {/* …el botón «Continuar» y su `ASinInternet`, como estaban (con el margen de arriba que traían)… */}
        </div>
      </form>
```

    Si hoy la casilla y el botón comparten un envoltorio con su margen propio, la casilla pasa al `div` que rueda con el mismo margen de arriba (y `group-data-[teclado]/hoja:mt-0`), y el botón al de abajo con el suyo (y `group-data-[teclado]/hoja:mt-0`). Lo que se mide: sin teclado, la foto de Tus datos es igual píxel a píxel a la de antes del cambio.
  - la liga del correo: al `className` del `ASheetFooter` se suma `in-data-[teclado]:hidden` (junto a lo de la T14).

- [ ] **Paso 3: Conócete.** En `src/app/alumna/entrar/conocete-step.tsx`:
  - `useCampoALaVista();`; el paso, `step={<div className="in-data-[teclado]:hidden"><AStepHeader … /></div>}`.
  - `ConoceteForm` recibe `className={RUEDA_TECLADO}` (si no acepta `className`, se le agrega la prop en `conocete-form.tsx` y se pasa a su `form`: el formulario es lo que rueda, con las preguntas, el cuadro y la casilla).
  - el pie: `<ASheetFooter className={cn('in-data-[teclado]:pt-0', FIJO_TECLADO)}>` (con el teclado, el aire entre lo que rueda y el botón es el de la hoja, 12).

- [ ] **Paso 4: Mis datos.** En `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx`:
  - `<ASheet open={dato !== null} onClose={busy ? undefined : onClose} size="dato" teclado className={HOJA_TECLADO}>` (si `ASheet` no acepta `className`, se deja sin él y los 12 / 8 se anotan como pendientes de `reservas-acceso`).
  - en `CuerpoDato`: `useCampoALaVista();`; el rótulo, `step={<p className={cn(ET, 'in-data-[teclado]:hidden')}>Mis datos</p>}`.
  - el formulario: `className={cn('flex flex-col gap-3.5 pt-1 pb-2', RUEDA_TECLADO)}`.
  - el pie: `<ASheetFooter className={cn('in-data-[teclado]:pt-0', FIJO_TECLADO)}>`.
  - el comentario de `HojaDato` suma: «Sube sobre el teclado (`teclado`, primera crítica, C2): se va «Mis datos» y lo de en medio rueda; el título, la ✕ y «Guardar» se quedan.».

- [ ] **Paso 5: la prueba de navegador.** En `tests/e2e/datos.alumna.ts`, en «Mis datos, con Sofía» (`conTeclado` es de `alumna-helpers.ts`, de la T10):

```ts
  // Primera crítica, C2 (`l-tec-cum`): con el teclado, la hoja se sienta encima; se va «Mis datos»; la ✕, el campo y «Guardar» se ven.
  test('Tu cumpleaños con el teclado: la hoja encima, sin «Mis datos», con la ✕ y «Guardar» a la vista', async ({ page }) => {
    test.skip(esComputadora(page), 'el teclado es de celular');
    for (const [width, height, kb, altos] of [[390, 844, 336, [244, 244]], [360, 740, 291, [220, 224]]] as const) {
      await page.setViewportSize({ width, height });
      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
      const hoja = page.getByRole('dialog', { name: 'Tu cumpleaños' });
      await hoja.getByLabel('Año', { exact: true }).focus();
      await conTeclado(page, kb);
      await expect(hoja).toHaveAttribute('data-teclado', /.*/);
      await expect(hoja.getByText('Mis datos', { exact: true })).toBeHidden();
      const caja = (await hoja.boundingBox())!;
      expect(Math.round(caja.y + caja.height)).toBe(height - kb);
      expect(Math.round(caja.height)).toBeGreaterThanOrEqual(altos[0]);
      expect(Math.round(caja.height)).toBeLessThanOrEqual(altos[1]);
      for (const visible of [hoja.getByRole('button', { name: 'Cerrar' }), hoja.getByLabel('Año', { exact: true }), hoja.getByRole('button', { name: 'Guardar' })]) {
        const b = (await visible.boundingBox())!;
        expect(b.y).toBeGreaterThanOrEqual(caja.y);
        expect(b.y + b.height).toBeLessThanOrEqual(caja.y + caja.height);
      }
      await page.reload();
    }
  });
```

  (Si `data-teclado` lo lleva otro elemento que el `dialog`, se busca ahí: `page.locator('[data-teclado]')`. Si `conTeclado` necesita que el teclado se quite antes de recargar, se llama `conTeclado(page, 0)` antes de `reload`.)

- [ ] **Paso 6: verde sin navegador.** `P exec tsc --noEmit -p .`, `P lint`, `P test` → verde.

- [ ] **Paso 7: comprobación visual.** Crear `tests/e2e/zz-fotos-critica-t16.alumna.ts`:

```ts
// Provisional (T16): se borra antes del commit.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, conTeclado, correoDe, cuentaNueva, esComputadora, llenarDatos, pedirCodigo, visit } from './alumna-helpers';

const CARPETA = 'test-results/zz-critica/t16';
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CARPETA}/${nombre}.png` });
const CEL = [[390, 844, 336], [360, 740, 291]] as const;
async function medir(page: Page, hoja: Locator, que: string) {
  const c = (await hoja.boundingBox())!;
  const vp = page.viewportSize()!;
  const rueda = await hoja.evaluate((el) => [...el.querySelectorAll<HTMLElement>('*')].filter((n) => n.scrollHeight > n.clientHeight + 1 && getComputedStyle(n).overflowY === 'auto').map((n) => n.scrollHeight - n.clientHeight));
  const teclado = await page.locator('[data-teclado]').count();
  console.log(`${que}: alto ${Math.round(c.height)}, abajo ${Math.round(vp.height - c.y - c.height)}, ruedan ${JSON.stringify(rueda)}, data-teclado ${teclado}`);
}

test('Entrar con el teclado: código, Tus datos y Conócete (l-tec-cod, l-tec-dat, l-tec-sal)', async ({ page }) => {
  test.skip(esComputadora(page), 'celular');
  for (const [w, h, kb] of CEL) {
    await page.setViewportSize({ width: w, height: h });
    await visit(page, '/entrar');
    await pedirCodigo(page, correoDe(page, `t16-${w}`));
    const hoja = page.getByRole('dialog');
    await page.getByLabel('Tu código de 6 números').focus();
    await conTeclado(page, kb);
    await foto(page, `${w}-tec-cod`);
    await medir(page, hoja, `l-tec-cod ${w}`);
    await conTeclado(page, 0);
    const datos = await cuentaNueva(page, `t16-dat-${w}`);
    await datos.getByLabel('Nombre', { exact: true }).fill('Sofía');
    await datos.getByLabel('Apellido').fill('Martínez');
    await datos.getByLabel('Celular', { exact: true }).focus();
    await conTeclado(page, kb);
    await foto(page, `${w}-tec-dat-cel`);
    await medir(page, datos, `l-tec-dat ${w} celular`);
    await datos.getByLabel('Año', { exact: true }).focus();
    await foto(page, `${w}-tec-dat-fec`);
    await conTeclado(page, 0);
    await llenarDatos(await cuentaNueva(page, `t16-sal-${w}`));
    const sal = page.getByRole('dialog');
    await sal.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
    await sal.getByLabel('Cuéntanos cuál').focus();
    await conTeclado(page, kb);
    await foto(page, `${w}-tec-sal`);
    await medir(page, sal, `l-tec-sal ${w}`);
    await conTeclado(page, 0);
  }
});

test.describe('con Sofía', () => {
  test.use({ storageState: ALUMNA });
  test('Mis datos con el teclado: Tu cumpleaños y Tu contacto (l-tec-cum, l-tec-cto)', async ({ page }) => {
    test.skip(esComputadora(page), 'celular');
    for (const [w, h, kb] of CEL) {
      await page.setViewportSize({ width: w, height: h });
      await visit(page, '/cuenta/datos');
      await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
      const cum = page.getByRole('dialog', { name: 'Tu cumpleaños' });
      await cum.getByLabel('Año', { exact: true }).focus();
      await conTeclado(page, kb);
      await foto(page, `${w}-tec-cum`);
      await medir(page, cum, `l-tec-cum ${w}`);
      await conTeclado(page, 0);
      await cum.getByRole('button', { name: 'Cerrar' }).click();
      await page.getByRole('button', { name: /tu contacto de emergencia$/ }).click();
      const cto = page.getByRole('dialog', { name: 'Tu contacto de emergencia' });
      await cto.getByLabel('Su nombre').fill('Laura Martínez');
      await cto.getByLabel('Su celular').fill('998 301 7722');
      await cto.getByLabel('Su nombre').focus();
      await conTeclado(page, kb);
      await foto(page, `${w}-tec-cto`);
      await medir(page, cto, `l-tec-cto ${w}`);
      await conTeclado(page, 0);
      await cto.getByRole('button', { name: 'Cerrar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
});
```

  (Los nombres de los rótulos «Cuéntanos cuál» y del grupo de la lesión se confirman en `conocete-form.tsx`.) `P fotos zz-fotos-critica-t16.alumna.ts --puerto 3172`. Comparar con `D\shots\l\l-tec-cod-390.png`, `l-tec-dat-390.png`, `l-tec-dat-390-fec.png`, `l-tec-sal-390.png`, `l-tec-cum-390.png`, `l-tec-cto-390.png` y sus `-360`; medir los altos de la tabla (con «abajo» igual al teclado), que `data-teclado` esté puesto, qué se escondió y qué se ve (título, campo con el foco entero, botón, ✕) y los 12 / 8 px. Lo que dependa de la hoja de `EntrarFlow` (el aire entre la cabeza y lo que rueda en Tus datos y Conócete, los 8 de abajo del código, o que esas vistas ni lleven `data-teclado`) **no se arregla aquí**: se anota en el estado con la medida y se pide a la sesión de la contraseña (Choque 6).

- [ ] **Paso 8:** `$env:E2E_PORT='3172'; P test:e2e tests/e2e/datos.alumna.ts tests/e2e/entrar.alumna.ts` → verde (sin teclado nada cambió: las pruebas de antes siguen igual).

- [ ] **Paso 9: commit.** Borrar `tests/e2e/zz-fotos-critica-t16.alumna.ts`. `git -C <W> add src/components/alumna/rueda-teclado.ts src/components/alumna/use-campo-a-la-vista.ts src/app/alumna/entrar/profile-step.tsx src/app/alumna/entrar/conocete-step.tsx "src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx" tests/e2e/datos.alumna.ts` (y `src/components/alumna/conocete-form.tsx` si se le agregó `className`) y `git -C <W> commit -m "Alumna: Tus datos, Conócete y las hojas de Mis datos sobre el teclado: el título y el botón quietos, lo de en medio rueda"`.

---

## Nombres compartidos de esta parte

| Nombre | Dónde | Lo crea | Lo usan |
|---|---|---|---|
| `student.emergencyName`, `student.emergencyPhone` | `src/db/schema/booking.ts` | T11 | T12, el panel (`saludDe`) |
| `packageSale.cortesiaVistaAt`, disparador con `package_sale_solo_vista()` | `booking.ts`, `drizzle/0028_contacto-y-cortesia.sql` | T11 (forma pendiente del Choque 1) | la hoja de cortesía (otra parte del plan): marcar vista es `update(packageSale).set({ cortesiaVistaAt: now })` sobre una cortesía sin ver; cualquier otro cambio lo rechaza la base |
| `saveEmergencyContact`, `getEmergencyContacts`, `contactoSchema`, `ContactoEmergencia` | `src/lib/alumna/contacto-emergencia.ts` | T11 | T12, `dia.ts` |
| `Alumna.emergencyName`, `Alumna.emergencyPhone` | `src/lib/alumna/student.ts` | T11 | T12 (`cargar.ts`) |
| `ponContacto` | `tests/helpers/contacto.ts` | T11 | pruebas del panel |
| `saveEmergencyContactAction` | `src/app/alumna/_acciones/perfil.ts` | T12 | `hoja-dato.tsx` |
| `DatoId` `'contacto'`, `DATOS.contacto`, `CONTACTO_CELULAR_CORTO`, `contactoCelularCorto`, `MisDatos.contacto` | `src/lib/alumna/mis-datos.ts` | T12 | `hoja-dato.tsx`, `mis-datos-vista.tsx` |
| Conócete en una página (`pages: ['Tu salud']`): el alta es de **2** pasos | `src/lib/alumna/first-time.ts` | T12 | toda prueba de la alumna que diga «Paso x de 3» |
| `PartesFecha`, `FECHA_VACIA`, `MESES_NOMBRE`, `partesDeIso`, `fechaIso`, `faltaDeFecha`, `avisoDeFecha`, `teclear*` | `src/lib/alumna/fecha-nacimiento.ts` | T13 | T14 |
| `CampoFecha`, `ErroresFecha` (ids `<id>-dia`, `<id>-mes`, `<id>-anio`) | `src/components/alumna/campo-fecha.tsx` | T13 | T14, T16 |
| `@keyframes a-baja`, `@keyframes a-viene` | `src/app/alumna/alumna.css` (al final) | T13, T15 | — |
| `revisarTusDatos`, `primeroQueFalta`, `errorDeCelular`, `CELULAR_CORTO`, `CELULAR_REVISA`, `MARCA_TERMINOS` | `src/lib/alumna/tus-datos.ts` (`profile.ts` reexporta dos) | T14 | — |
| `data-campo` en la raíz de `AField`, `APhoneField` y `CampoFecha` | `field.tsx`, `phone-field.tsx`, `campo-fecha.tsx` | T14 | T14, T16 |
| `apoyoDelCodigo`, `NO_LLEGA`, `OTRO_MANDADO`, `SPAM_A_LOS` | `src/lib/alumna/codigo-apoyo.ts` | T15 | — |
| `RUEDA_TECLADO`, `FIJO_TECLADO`, `HOJA_TECLADO` | `src/components/alumna/rueda-teclado.ts` | T16 | otras hojas con campo que se sumen |
| `useCampoALaVista` | `src/components/alumna/use-campo-a-la-vista.ts` | T16 | — |
| Archivos que se cruzan con otras partes del plan | `src/app/alumna/alumna.css` (T13 y T15 agregan al final), `tests/e2e/alumna-helpers.ts` (T12, T13), `tests/e2e/entrar.alumna.ts` (T12 a T15), `scripts/e2e-prepare.ts` (T11) | — | si otra tarea los toca en la misma tanda, va en fila para ese archivo (se hace su commit primero) |

## Choques y preguntas (para el usuario)

1. **La venta de cortesía no se puede marcar como vista sin tocar su candado.** `package_sale` es de solo agregar: el disparador `package_sale_no_change` (migración `0022`) rechaza todo UPDATE y DELETE, y el plan pone la marca en `package_sale.cortesia_vista_at` (Decidido 2 y «Nombres compartidos»). La T11 propone cambiar el disparador de las ventas para que deje cambiar **solo** esa columna, de vacío a una hora, una vez y solo en cortesías (los pagos siguen con el de siempre). Otras formas: la columna en `student_package` (sin candado), o una tabla aparte `cortesia_vista` (`package_id`, `vista_at`). Toca la tabla de ventas (dinero): se pregunta antes del Paso 4 de la T11.
2. **El aviso de borrar la salud no tiene texto nuevo en el dibujo.** `DIBUJO-l` pide acortarlo (el contacto ya no está en la salud), pero ni §6 ni `mas-3e-l.js` traen el texto. Hoy son dos lugares: el renglón «Tu contacto de emergencia se queda.» en la pregunta de borrar y el aviso de computadora «Borramos tus datos de salud. Tu contacto de emergencia se quedó.». Propuesta (T12, Paso 8): quitar ese renglón (la pregunta queda con dos) y en computadora usar «Listo: borramos lo de tu salud.», el de celular. Es un cambio que se ve sin dibujo: necesita su OK o el texto que prefiera.
3. **La fecha con dos partes vacías.** El dibujo trae «Falta el día.» (una parte) y «Escribe tu fecha de nacimiento.» (las tres). Con dos (por ejemplo, día y mes) no dice. Propuesta (T13): se marcan las dos y el texto es el de la primera («Falta el día.»). Alternativa: «Escribe tu fecha de nacimiento.» con las dos marcadas.
4. **«Esa fecha todavía no llega.»** sale de `revisa()` en `mas-3e-l.js`, no de §6. Como el año no deja pasar de hoy, solo aparece con una fecha de este año que aún no llega. Se programa tal cual; se avisa por si no la quiere.
5. **El hueco de la ✕ mientras guarda.** En `l-hco` (guardando), la ✕ se va pero su lugar se guarda (`gl-hueco`, 40 × 40) para que el título no brinque; las demás hojas de Mis datos (Tu nombre, Tu celular, Tu cumpleaños) hoy quitan la ✕ sin dejar hueco. ¿Se guarda el hueco solo en la del contacto, en todas las de Mis datos, o en ninguna? Además, el hueco del dibujo es de 40 y la ✕ de celular mide 44. La T12 no lo programa hasta la respuesta (la hoja queda como las demás: sin ✕ y sin hueco).
6. **La hoja de Entrar con el teclado es de `reservas-acceso`.** Para Tus datos, Conócete y el código hace falta que el `<ASheet>` de `EntrarFlow` lleve `teclado` también en las vistas `paso` y `codigo`, y que con el teclado tenga 12 px entre piezas (8 a 360) y, en el código, 8 abajo. Eso es de `entrar-flow.tsx`, que este plan no toca: si al llegar a la T16 no lo trae, se le pide a esa sesión.
7. **El código de Tu cuenta (`paso-codigo.tsx`).** El dibujo solo trae los 15 s en el código de Entrar (`l-cod`). ¿El de Tu cuenta (cambiar el correo o la contraseña) también cambia a «¿No llega? Búscalo en Spam.» a los 15 s? Si sí, es de `reservas-acceso` (su archivo) y necesita su dibujo o el OK de que es igual.
8. **Tu nombre y Tu celular con el teclado.** No tienen foto propia con teclado; la T16 les aplica la regla de §4 porque comparten `HojaDato` con Tu cumpleaños y Tu contacto. Se avisa por si quiere verlas antes.
9. **Tu salud de la cuenta no lleva `teclado`.** En celular es página y en computadora ventana (la pieza no hace nada desde 600 px). `l-tec-sal` es el Conócete del alta. Solo informativo.
10. **El aire de Tus datos con todo vacío.** `.gl-err-todo .hoja{gap:12px}` y, a 360, `gap:8px; padding-bottom:16px` son de la hoja de `EntrarFlow`. La T14 lo intenta desde `ProfileStep` con márgenes negativos; si la medida no da 671 (390) y 629 (360), se pide a `reservas-acceso` que su `<ASheet>` acepte la clase, sin tocar su archivo.
11. **El celular del contacto se lee sin lada** («998 301 7722», `l-mis`), mientras el renglón «Celular» de Mis datos va siempre con lada (D-60). Es como el dibujo aprobado; se avisa por si quiere que los dos se lean igual.
12. **Las pruebas de la ventana de Tu salud** (`tests/e2e/salud.alumna.ts`, bloque 14) miden altos y si rueda lo de en medio: sin el contacto la ventana es más baja y algún caso puede dejar de darse («rueda lo de en medio»). La T12 cambia los números que se muevan y anota cada uno; si un caso deja de existir, se le enseña a Fable y se pregunta antes de cambiar la prueba.
13. **Fotos de la Red que van a cambiar.** El alta en dos pasos, Conócete sin contacto, Mis datos con su renglón nuevo, Tu salud sin contacto, la fecha en tres campos y el código cambian fotos de la Red de la alumna. La lista nueva se le enseña al usuario al cerrar (regla 4 de «Pruebas y uniones»).

## T18 · Navegador, lo de siempre (Sonnet, medium · tras cada tanda de pantallas, en fila con el navegador)

Las pruebas de navegador que ya existen y que cada tarea dijo que cambian (cada tarea las lista en su sección). La tarea de pantalla ajusta las suyas en su mismo commit; T18 corre, al cerrar cada tanda, **solo los archivos tocados por esa tanda** y arregla lo que una tarea haya dejado roto en un archivo de otra.

- [ ] **Paso 1:** `tsc` y `lint` en verde.
- [ ] **Paso 2:** `$env:E2E_PORT='3172'; P test:e2e <los archivos de la tanda>` (en fila con `pnpm fotos` y `test:pg` de este worktree).
- [ ] **Paso 3:** cada falla: si la prueba espera lo de antes de lo aprobado, se ajusta a lo aprobado (con el texto o la medida del dibujo); si es la app, la arregla quien hizo la tarea. Una prueba que a veces falla es una falla: se busca la causa.
- [ ] **Paso 4:** commit `git -C <W> commit -m "Pruebas del navegador de la tanda <N> de la primera crítica de la alumna"` con solo los archivos de prueba.

## T20 · Navegador, lo nuevo, y las fotos de la Red (Sonnet, medium · tras T17)

**Archivos:** nuevo `tests/e2e/critica-alumna.alumna.ts` (flujos), nuevo `tests/e2e/capturas-critica-alumna.alumna.ts` (fotos de la Red; el nombre empieza con `capturas-` para que la Red lo tome).

- [ ] **Paso 1: los flujos**, uno por `test`, con la escena del dibujo: las mediciones que cada tarea marcó «para la T20» (alto de las hojas a 390 × 844 y 360 × 740, con y sin teclado; el carrusel abre en el recomendado; la regla de «mañana»; la letra a 360, 402, 412 y 430; el monitor a 1920 sin cambio y a 2512 con 1680 de contenido); el alta en dos pasos sin contacto; el contacto en Mis datos (agregar, cambiar, «Listo: guardamos tu contacto.»); la fecha en tres campos (las dos formas de escribir el mes, lo que no entra, borrar regresa); todos los errores a la vez; el renglón de Spam a los 15 s (con reloj falso de Playwright, `page.clock`); la hoja de cortesía una sola vez; los avisos al abrir desde el inicio (con `display-mode: standalone` simulado como lo haga la T8); ya no sale «Reserva confirmada» en la campana.
- [ ] **Paso 2: las fotos de la Red** (`capturas-critica-alumna.alumna.ts`): una por estado aprobado nuevo que no esté en otra foto, a 390 y 1280 (y 768 donde la ventana cambia; 2512 para el monitor).
- [ ] **Paso 3: las fotos que cambian a propósito.** Cada tarea de pantalla anotó en el estado qué fotos de la Red de hoy cambia (la letra del celular y la barra cambian muchas). **Solo esas** deben salir distintas, más las nuevas («sobra» la primera vez). Cualquier otra distinta es una falla: se busca la causa. Se anota en el estado la lista exacta.
- [ ] **Paso 4:** `tsc`, `lint`; en fila con el navegador, `$env:E2E_PORT='3172'; P test:e2e tests/e2e/critica-alumna.alumna.ts tests/e2e/capturas-critica-alumna.alumna.ts`.
- [ ] **Paso 5:** commit: `git -C <W> add tests/e2e/critica-alumna.alumna.ts tests/e2e/capturas-critica-alumna.alumna.ts` y `git -C <W> commit -m "Pruebas del navegador de la primera crítica de la alumna y sus fotos de la Red"`.

## T21 · Comparar con el dibujo: C1, C2 y C3 (Fable, medium · agente aparte, solo lee)

Prompt para el agente (Fable, `model` y esfuerzo explícitos; la sesión lo anota en el estado):

> Compara lo construido con el dibujo aprobado de la primera crítica de la alumna de LÜMA. Worktree `<W>`, rama `reservas-critica-alumna`. Dibujo: `D` (versión `1797337517-bda1`; `ELECCIONES-CRITICA-ALUMNA-1.md`, «APROBADO», manda: letra del monitor ×1.15 y celdas de la semana como hoy, sin palabra). Medidas en `DIBUJO-l.md` y `DIBUJO-m.md`, valores en `fuente\mas-3e-l.css` y `mas-3e-m.css`. Fotos de la app: [la sesión pone la carpeta de `pnpm fotos` de esta tanda]. Lee solo lo de los grupos de esta tanda [la sesión pone la lista]. Por cada diferencia que se vea: qué es, foto de la app y del dibujo, y si es error de la app o una pregunta para el usuario. Mide; no digas «se parece». No programes.

- **C1** (tras T1 a T8): barra, letra del celular, semana y «Abre…», paquetes, pausa, monitor, Pon LÜMA, avisos al abrir.
- **C2** (tras T12 a T17): el alta en dos pasos, Mis datos con el contacto, la fecha, los errores, el código a los 15 s, las hojas sobre el teclado, la cortesía.
- **C3** (tras los arreglos): todas, con las fotos finales de la Red.

Cada diferencia: la arregla quien hizo la tarea (con su modelo) o se le enseña al usuario. Ninguna se queda como «ya estaba así», «lo pide el plan» o «es gusto».

## T22 · Casos para romper (Fable, xhigh, por la migración · agente aparte)

Escribe casos, no todas las pruebas: `tests/pg/casos-fable-critica-alumna.pg.test.ts` (y, si hace falta navegador, `tests/e2e/casos-critica-alumna.alumna.ts`). Para empezar (puede sumar):

1. La `0028` sobre una copia de la base con alumnas con y sin salud, con contacto y sin él, con salud borrada (permiso retirado), cortesías viejas y avisos de los tres títulos: el contacto llega entero, nadie pierde nada, solo se borran los dos avisos acordados.
2. Borrar los datos de salud después de la `0028`: el contacto se queda.
3. El panel sin el permiso de salud no ve el contacto, como antes; con el permiso, sí.
4. Una cortesía dada mientras ella tiene la app abierta, dos cortesías a la vez, una cortesía devuelta o ajustada antes de verla: la hoja sale una vez y con lo de verdad.
5. Marcar como vista una cortesía de otra alumna (mandando su id directo a la acción): no se puede.
6. La hoja de cortesía y la de avisos el mismo día: primero el regalo, los avisos otro día.
7. Mover y cancelar una reserva por ella y por el estudio: solo «El estudio cambió tu reserva» llega a la campana.
8. La fecha: 29 de febrero en año bisiesto y no bisiesto, 31 en un mes de 30, año 1899 y del futuro, mandados directo a la acción.
9. El contacto con 81 letras o un celular corto mandado directo a la acción: se rechaza con su texto.
10. El agente de usuario de un iPad con Safari de escritorio, de Chrome en iOS y de un iOS que no existe todavía: los pasos que el dibujo da a cada uno.

Cada caso que falle se le da a la sesión con su prueba; lo arregla quien hizo la tarea. En el estado se anota cuántos casos encontraron algo.

## T23 · Revisión contra lo aprobado (Opus, high · agente aparte, solo lee)

Prompt: «Revisa la rama `reservas-critica-alumna` (worktree `<W>`) contra lo aprobado (`D\ELECCIONES-CRITICA-ALUMNA-1.md`, “Aprobado por texto” y “APROBADO”), `D\DIBUJO-l.md`, `D\DIBUJO-m.md` y este plan. Punto por punto (C1 a C10, G1, G4, PC1 a PC5), di qué cumple, qué falta y qué hace distinto, con archivo y renglón. Mira sobre todo la `0028`, el permiso del contacto en el panel, la acción de la cortesía y que nada se vea sin dibujo aprobado. No programes.» Lo que encuentre se arregla antes de C3.

## T24 · Cierre (la sesión, Opus high)

- [ ] **Paso 1:** todas las tareas hechas (T19 hecha o apartada y anotada).
- [ ] **Paso 2:** `P exec tsc --noEmit -p .`, `P lint`, `P test`, `P test:pg` en verde; `git -C <W> status` sin `zz-*` ni archivos sueltos.
- [ ] **Paso 3:** `git -C <W> log --format=%B origin/reservas-2..HEAD | grep -ci claude` → **0**.
- [ ] **Paso 4:** traer `reservas-2` (`git -C <W> fetch origin` y `git -C <W> merge origin/reservas-2`; con la mezcla de la T10 no se rebasa). Si `reservas-acceso` ya entró a `reservas-2`, la mezcla solo trae lo demás. Si choca la migración, se detiene y se avisa.
- [ ] **Paso 5:** subir la rama **una sola vez** (`git -C <W> push -u origin reservas-critica-alumna`) y esperar CI y Red con `gh run watch` (sin `/loop`). Mientras corre, otra cosa.
- [ ] **Paso 6:** **leer la lista de la Red** (`gh run view <corrida> -R omarchii/luma-reservas --log | grep -E "=== RED|  (distinta|falta|sobra) "`): debe ser **exactamente** la de la T20, paso 3. «No se pudo comparar» no cuenta.
- [ ] **Paso 7:** C3 hecha y sus diferencias arregladas o enseñadas.
- [ ] **Paso 8:** el estado con commits, corridas, lista de la Red, lo de T21, T22 y T23, y el reparto de modelos (`python C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\herramientas-uso\uso-por-modelo.py 2026-12-15`); en `HOJA-DE-RUTA.md`, «Listas, esperando lote»: «Primera crítica de la alumna — `reservas-critica-alumna` <commit> (trae `reservas-acceso`; migración `0028`)».
- [ ] **Paso 9:** decirle al usuario **«Lista, espera el lote»**. No se une sin su OK; nada a `main`. Al desplegar, la `0028` borra avisos y mueve el contacto: se le recuerda.
