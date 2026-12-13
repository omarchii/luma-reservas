# Base compartida, pasos 6 y 7 (la 4b): unir lo duplicado sin que cambie nada, y la regla — plan

> **Para quien lo ejecute:** SUB-SKILL REQUERIDO: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutarlo tarea por tarea. Los pasos usan casillas (`- [ ]`).

> **Pruebas y uniones (2026-12-09, mandan sobre lo que diga este plan, en cada tarea y al cerrar cada tanda):** `AGENTS.md`, «Pruebas y uniones», y en `luma\RUTA-EJECUCION-2.md`, «Pruebas y uniones: las reglas». El navegador completo y las dos redes corren en GitHub; cada commit se prueba una vez y se une con `--ff-only`. **Nada se une a `reservas-2` desde este plan:** su unión es el lote 6, con Ajustes, y la hace la sesión que abre el lote.

**Objetivo:** que lo que el panel y la app de la alumna tienen copiado viva en un solo lugar (fechas y textos, rutas, consultas de pantalla, lo que oye el lector, la foto de la coach del panel y lo repetido dentro de la alumna), **sin que cambie un píxel ni un comportamiento**, y dejar escrita la regla para que no vuelva a pasar (`DESIGN_RULES.md` y una prueba que falla si reaparece una copia).

**Arquitectura:** commits chicos, uno por tarea, sobre `reservas-base-67`. Lo común sin estilo se muda a `src/lib/` (funciones puras con su prueba de Vitest, o ganchos `use…`) y cada copia pasa a importarlo; lo repetido dentro de una cara se vuelve una pieza de esa cara. **Las pieles no se tocan:** hojas, avisos, botón, campos, ligas, ruedas, foto de la coach entre caras y esqueletos son distintos a propósito (cada uno sale de su dibujo) o unirlos cambiaría lo que se ve; quedan en «Lo que no se une» con su motivo. Cada tarea demuestra con una prueba que la salida de antes y la de después es la misma, y la Red de las dos caras lo confirma al subir.

**Herramientas:** Next.js 16, React 19, TypeScript, Tailwind 4 (`cn` con tailwind-merge), Base UI, Vitest (entorno `node`, sin librería de componentes; `renderToStaticMarkup` para comparar HTML), Playwright, la Red de GitHub (`red.yml`) y `pnpm red`.

**Modelo y esfuerzo:** sesión que ejecuta: **Opus high** (no toca dinero ni migración). Agentes, con `model` y esfuerzo explícitos: código de cada tarea **Opus high** (tareas 1 a 9, como pidió el usuario al encargar este plan); pruebas sin dibujo **Sonnet medium** (tarea 10); revisión de cada tarea **Opus high**, en agente aparte; la regla en `DESIGN_RULES.md` (tarea 11) la escribe la sesión. **No hay comparación de Fable:** no hay nada nuevo que se vea; si la Red marca una foto, esa tarea se aparta y se pregunta (abajo). Si una tarea ve que necesita migración, se detiene y avisa.

**Fuentes:** `luma\research\revisiones\inventario-base-compartida-2026-12-06.md` (§4, §8 pasos 6 y 7, §9 y §10), `luma\research\revisiones\decisiones-base-compartida-2026-12-07.md` (4, 6, 15, 16), y la medición de hoy, 2026-12-13, sobre `reservas-2` = `24bac33d` (lote 5 y lote 5b de N2 adentro), hecha por tres agentes Opus high de solo lectura: el estado de cada pieza está en «Qué pasó con cada pieza del inventario».

---

## Cuándo y dónde corre

- **Va después de E6 (C4, E1 y F1), nunca a la vez:** E6 toca pantallas de Ajustes y las tres comparten `components/ui`, `components/kit` y lo que importa la alumna. N2 (lote 5b) ya está unida en `24bac33d`. **Su unión es el lote 6, con Ajustes** (`reservas-ajustes-c`, E5 y E6); la hace la sesión que abre el lote. Al terminar, esta rama se anota en «Listas, esperando lote» de `HOJA-DE-RUTA.md` y se dice «Lista, espera el lote 6».
- **Punto de partida:** la punta de `reservas-ajustes-e6` el día que E6 quede «Lista, espera el lote 6» (trae `reservas-ajustes-c`, E5, E6 y `24bac33d`). Si el lote 6 ya entró a `reservas-2` cuando arranque, sale de `reservas-2`.
- **Worktree de la sesión:** `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-base-67`, rama `reservas-base-67`, `E2E_PORT=3125`. **Agentes de código:** un worktree cada uno, `r-b67-1`, `r-b67-2` y `r-b67-3`, con `E2E_PORT` 3126, 3127 y 3128, rama `b67-t<N>` salida de la punta de `reservas-base-67` en ese momento. Los cuatro puertos estaban libres el 2026-12-13; la tarea 0 lo vuelve a mirar (`Get-NetTCPConnection -LocalPort <p> -State Listen`). Rutas absolutas, **sin `cd`**.
- **Comandos:** el Node global es 22.12 y no se cambia. `P <…>` quiere decir `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir <worktree> <…>`. Antes de cualquier corrida de navegador: `tsc` y `lint` en verde y 6 GB libres; si no los hay, se sigue con otra tarea y se corre después.
- **Commits** en español, uno por tarea, **sin la palabra «Claude», sin coautor y sin la línea `Claude-Session`**. Después de cada commit, `git log --format=%B -1 | grep -ci claude` da 0; antes de subir, `git log <punto de partida>..HEAD --format=%B | grep -ci claude` da 0. Repo público: «Mientras esté abierto» de `HOJA-DE-RUTA.md` (sin precios, llaves ni datos reales en código, pruebas o mensajes).

## La regla de este plan: no se mueve ninguna foto

1. **Ninguna tarea cambia lo que se ve.** Cada tarea dice qué fotos de la Red podrían cambiar si algo sale mal. El resultado esperado de las dos redes, panel y alumna, es **0 fotos distintas por obra de la 4b**.
2. **Si una foto cambia, esa tarea se aparta** (se revierte su commit de `reservas-base-67`) **y se le pregunta al usuario**, con la foto de antes y la de después (`pnpm red:fotos <id>`). No se acepta la foto, no se «arregla» la pieza para que se vea como antes por otro camino y no se sigue con esa tarea sin su respuesta (`CLAUDE.md`, «Nada que se vea se programa sin dibujo aprobado»). **Con ella se apartan las que dependen de ella**, revirtiendo en orden inverso (la última primero): la 1 arrastra a la 2 y a la 6; la 2, a la 6; la 3 o la 7, a la 8; la 4, a la 9; cualquiera, a la 10 (sus guardas nombran lo que dejan las demás). Después de revertir, `P exec tsc --noEmit -p .` y `P test` otra vez, en verde, antes de seguir. Las demás tareas siguen.
3. **Cómo se lee la Red de esta rama** (la Red de GitHub compara contra el punto de partida de la rama en `reservas-2`, ver `.github/workflows/red.yml:9-10`):
   - **Si la 4b salió de `reservas-2`:** la Red de la rama debe decir 0 distintas, 0 faltan y 0 sobran en los dos lados (más las inestables conocidas de `RUTA-EJECUCION-2.md`, «Leer la Red», con su cuenta de siempre).
   - **Si salió de `reservas-ajustes-e6`** (lo normal): la Red de la rama trae también los cambios de E6. La lista (`gh run view <corrida> -R omarchii/luma-reservas --log | grep -E "=== RED|  (distinta|falta|sobra) "`) debe ser **idéntica, renglón por renglón y con la misma cuenta de píxeles**, a la de la última Red aprobada de la punta de E6 (la corrida se anota en la tarea 0). Una foto de más, una de menos o una cuenta distinta es un cambio de la 4b: se ubica con `P red <lado> --solo <patrón>` en `r-base-67`, con la base sacada en la tarea 0 de la punta de E6, y se aplica el punto 2.
4. **«No se pudo comparar» no cuenta como pasada.** Una prueba que a veces falla es una falla (`CLAUDE.md`, «Pruebas y uniones», 5).

## Qué pasó con cada pieza del inventario (medido el 2026-12-13 en `24bac33d`)

Marcas: **unida antes** (pasos 1 a 5) · **ya unida por N2** (lote 5b; la 4b no la toca, a pedido del usuario) · **aquí** (tarea que la une) · **no se une** (con motivo; las que cambiarían lo que se ve, apartadas para el usuario).

| Pieza (inventario §4) | Estado hoy | Qué hace la 4b |
|---|---|---|
| A. Hoja: arrastre (`useSheetDrag`) | unida antes (paso 1; `kit/use-sheet-drag.ts`, la usan `kit/sheet`, `confirm-dialog` y `alumna/sheet`) | nada |
| A. Hoja: armazón `Sheet` contra `ASheet`/`AModal` | distintas a propósito: velo, sombra, radio, título, ✕ y animación salen de dibujos distintos (panel D-66, `kit/sheet.tsx:14-20`; alumna D-61 y D-32, `alumna/sheet.tsx:10-15`); las 49 hojas del panel ya van por `HojaD33` sobre `Sheet`, y «Más» también | **no se une** (cambiaría todas las hojas de las dos caras) |
| A. Hoja: la ✕ en círculo de la alumna | ya es una sola (`CERRAR_CIRCULO`, `alumna/cerrar-circulo.ts`) | unida antes · nada |
| A. Hoja: el espacio de abajo que reserva la barra | ya es uno solo (`--bottom-h: var(--a-bottom)`, `alumna.css:35`) | unida antes · nada |
| A. Hoja: velo y foco al título **dentro de la alumna** | el velo está igual, letra por letra, en `alumna/sheet.tsx:103` y `alumna/modal.tsx:40`; el foco al título, en `ASheetHeader` y copiado en `cancelar.tsx` y `quitar-pausa.tsx` | **aquí: tarea 7** |
| A. Hoja: `prevOpen`, velo y manija repetidos entre `kit/sheet.tsx` y `kit/confirm-dialog.tsx` | iguales, pero `confirm-dialog.tsx` es archivo de N2 | **ya unida por N2: no se toca** (anotado para cuando se vuelva a abrir ese archivo) |
| Confirmar: `ConfirmDialog` contra `ASheet size="pregunta"` | distintas a propósito (alertdialog con foco en Cancelar contra dialog con ✕ y foco al título; dibujos hojas.css D-66 y mas-2c/2d) | **no se une** |
| B. Aviso en la página: `Notice` contra `ANotice` | distintos a propósito (panel sin caja, decisión 3; alumna con líneas arriba y abajo, `.nota` de linea.css) | **no se une** |
| B. `ConflictNotice` | solo panel; es caja de color (choca con el veto), vestirla cambia la vista | **no se une** (anotado: pide dibujo si se quiere vestir) |
| B. Aviso flotante: sonner y `undo-toast` contra `AvisoListo` | **ya unida por N2** (bloque 11, D-68: el del panel como su dibujo); el de la alumna sale de `e-av-*` (mas-3e-e.css): distinto a propósito | **no se toca** |
| B. Temporizador con pausa: panel contra alumna | distintos a propósito (7 s, foco y mínimo de 1 s en el panel; 6 s y solo cursor en la alumna; decisión 15, paso 6) | **no se une** (cambiaría el comportamiento) |
| B. Temporizador **dentro de la alumna** (`aviso-listo` y `oferta-aviso`) | el mismo código, con otra condición de pausa | **aquí: tarea 8** |
| B. El `Toaster` montado también en la alumna | nadie lo usa ahí, pero quitarlo cambia el árbol de accesibilidad | **no se une** (no es unión; anotado) |
| C. Barra de abajo | la lógica de esconder al bajar ya es común (`useEsconderAlBajar` en las dos); `isActive`/`isCurrent` ya usan `bajoRuta`; la piel es distinta a propósito | nada |
| D. Armazón: «ruta o hija» que queda en `lib/alumna` | cuatro copias de `bajoRuta` | **aquí: tarea 3** |
| D. Armazón: `matchMedia` a mano, `useOnClient` copiado, «instalada» repetida, el puente `alumna/use-desktop.ts` | copias de lo que ya vive en `lib/breakpoints.ts` y `lib/use-desktop.ts` | **aquí: tarea 4** |
| D. Armazón: `use-sign-out` ×2 | distintos de fondo (otro cliente de auth, otro destino, otro aviso) | **no se une** |
| D. «Saltar al contenido» solo en el panel | ponerlo en la alumna sería algo nuevo y visible al enfocar | **no se une** (pide dibujo) |
| D. `useRegresarDeslizando` | solo el panel; la alumna no tiene copia | nada |
| D. Área segura: `env(safe-area-inset-*)` repetido en unos 13 archivos de la alumna | cada lugar lleva la cuenta de su dibujo (+12, +16, +20, +24/+72, +80); el `+24px` de las hojas podría ser una variable, pero vale poco | **no se une** |
| E. Botón (decisión 16: un solo botón con los tipos de la alumna) | `ui/button.tsx` **ya unida por N2**; unirlo con `alumna/button.tsx` cambia alto, letra, relleno, aro, rueda y opacidades en las dos caras | **no se une: apartada, pregunta al usuario** (la decisión 16 sigue abierta; `ui/button.tsx:7-8` lo dice) |
| E. Variantes sin uso o iguales en `ui/button.tsx` (`tint`, `icon-sm`, `icon-lg`; `secondary` = `outline`) | se podrían quitar sin cambiar nada, pero es archivo de N2 | **ya unida por N2: no se toca** (anotado) |
| Liga de texto: `link`, `LIGA` y `aTextLink` | difieren en el espacio con el ícono (8 contra 6), el corte de línea, la transición, y la de la alumna en raya animada y aro | **no se une** |
| Cargando: `Aro` contra `Spinner` de la alumna | `spinner.tsx` **ya unida por N2**; las ruedas difieren a propósito (`spinner.tsx:12`) | **no se toca** |
| F. Campo: `Input`/`Textarea`/`Label`/`FieldMessage` contra `AInput`/`A_AREA`/`ALabel`/`AFieldError` | difieren en forma, alto, foco e ícono; ninguna cara importa los de la otra | **no se une** |
| F. `describedBy`: dos copias dentro de la alumna (`espera/mis-clases.tsx`, `espera/oferta.tsx`) | la misma cadena | **aquí: tarea 5** |
| F. `aria-invalid`/`aria-busy`/`aria-describedby` repetidos en cinco campos | son dos o tres atributos, no lógica; con `describedBy` ya común basta | **no se une** (no vale la pieza) |
| G. Teléfono | la lógica ya es común (`usePhoneInput`, paso 1); la piel y el selector de país son distintos por decisión del usuario del 2026-12-12 (`phone-field.tsx:28-30`) | nada (el `useOnClient` que queda, en la tarea 4) |
| H. Foto o inicial: `CoachAvatar` de la alumna contra la foto del panel | distintas (encuadre `50% 15%` contra `top`, otro DOM, la letra sin mayúscula) | **no se une** |
| H. La foto de la coach del panel, **cinco copias nuevas** (boleto, elegir, vista-clase, vista-día, vista-semana) | la misma lógica con clases propias | **aquí: tarea 6** |
| H. La inicial del panel (`trim` + mayúscula), unas diez veces | la misma | **aquí: tareas 2 y 6** |
| H. La inicial de la alumna (`side-menu`, `cuenta/page`, `coach-avatar`) | cada una distinta (sin `trim`, emoji, sin mayúscula) | **no se une** (cambiaría la letra con ciertos nombres) |
| H. Sí/No y segmentado: `Pista` contra `AYesNo` y los de la alumna | distintos de dibujo (D-49 contra `.opc2.mini`) | **no se une**; las flechas de `paquetes/elige.tsx` sí: **tarea 5** |
| H. Marca «LÜMA» | espaciado y renglón opuestos entre caras; dentro de la alumna ya es una pieza | **no se une** |
| H. Estado vacío: `EmptyState` contra los de la alumna | distintos (arco y título contra círculo blanco) | **no se une**; el vacío repetido **dentro de la alumna**: **tarea 9** |
| H. Esqueleto: `Forma`/`Hueso` y `.luma-skel` del panel; `.a-sk` y `esqueleto-datos` de la alumna | dos maneras dentro del panel y dos dentro de la alumna; juntarlas cambia la vista (y una cadena la fija `tokens.test.ts:62`) | **no se une: apartada** (pide dibujo) |
| H. Esqueleto: `kit/skeleton.tsx` | ya no existe en 24bac33d | unida antes · nada |
| H. Borde-anillo de la tarjeta | ya es uno solo (`shadow-line-ring`, `globals.css:92`) | unida antes · nada |
| H. Tarjeta base | ya en un solo lugar por cara (`ui/card`, `inicio/estilos.ts`, clases de la alumna) | nada |
| Tokens: `--a-*` | unidos antes (paso 2: alias de `globals.css`) | nada |
| Tokens: la animación `a-late` repetida | ya es una sola; la vigila `tests/tokens.test.ts:52-56` | unida antes · nada |
| Tokens: la curva de la alumna escrita a mano y dos `@keyframes` iguales en `alumna.css` | copias del mismo valor | **aquí: tarea 9** |
| Tokens: colores repetidos sin alias en `globals.css` (`--bg`/`--on-primary`, `--ink`/`--primary-ink`/`--dock`…) | mismo color con dos nombres, pero `globals.css` es de N2 | **ya unida por N2: no se toca** (anotado) |
| Aro de foco (decisión 6: la alumna toma el tierra en el paso 6) | la alumna lleva carbón (unos 53 aros en unos 40 archivos) y el panel mezcla tierra y carbón (unos 41 aros carbón) | **no se une: apartada, pregunta al usuario** (cambia la vista en las dos caras) |
| Nuevas desde el 2026-12-06: meses y días ×8, «martes 8 de diciembre» ×5, «3 de mayo» ×3, «miércoles 2» ×5 (más 9 en la alumna y en `panel/reservar.ts`, y una «martes 8 de diciembre» en `camino-vista.ts`), los días con mayúscula ×2 (más el `DIAS_TITULO` de la alumna), la hora ×2 | copias de lo mismo entre `lib/panel`, `lib/equipo` y `lib/alumna` | **aquí: tarea 1** |
| Nuevas: plural ×3, «a, b y c» ×2, primera letra en mayúscula ×14 | copias | **aquí: tarea 2** |
| Nuevas: «Hace N min» ×3 | distintas en cada caso («Ahora», con año, en minúscula) | **no se une** |
| `tests/tokens.test.ts` al día (inventario §8, paso 7) | título viejo («tres curvas»); `:230-244` hoy solo impide que la alumna use clases del kit | **aquí: tarea 10** (no se quita nada sin el usuario) |

**Para el usuario, al aprobar este plan** (nada de esto lo decide la 4b): (1) la decisión 16, un solo botón, ¿se descarta o espera un dibujo?; (2) la decisión 6, el aro de foco tierra en la alumna, ¿se descarta o espera un dibujo?; (3) `tokens.test.ts:230-244`, ¿se queda?; (4) el texto que llena la sección 0 de `DESIGN_RULES.md` (tarea 11); (5) Congelar (`pausa-form.tsx:210`, tarea 4) pasa de `(min-width: 64rem)` a `isDesktop()`, que lee `(width >= 64rem)`: en navegadores sin la sintaxis de rango (Safari anterior a 16.4) no responde igual. La app ya no funciona ahí por Tailwind 4; ¿se aprueba? Si no, se conserva `(min-width: 64rem)` como excepción con motivo en `tests/consultas-a-mano.test.ts`.

## Nombres compartidos (los usan varias tareas; no se cambian sin cambiar todas)

Manda el detalle de la tarea que crea cada nombre.

- `src/lib/fechas-es.ts` (tarea 1; nuevo, sin `db`, se importa también en el navegador): `MESES`, `DIAS` (lunes a domingo), `DIAS_ABREV` (`'Lun'…'Dom'`; **no** `DIAS_CORTOS`, que en `lib/panel/clases/dia.ts:11` es `'LUN'…` y se queda), `nombreDelDia`, `diaConNumero` («miércoles 2»), `diaDeMes` («3 de mayo») y `fechaLarga` («martes 8 de diciembre») y `DIAS_TITULO` (`'Lunes'…'Domingo'`, calculado de `DIAS` como lo hacía la alumna; `string[]`). Los nombres de antes quedan como reexportación (`weekdayDateLabel`, `birthdayLabel`, `cumpleanos`, `diaMesLargo`, `diaLargo`, `elDia`, `diaDelVencimiento`, `DAYS_SHORT`, `DAYS` de `settings/hours.ts`, el `DIAS_TITULO` de `alumna/fechas.ts`, el `DIAS` y el `DIAS_CORTOS` de `ajustes/horario/logica.ts`, el `DIAS` de `equipo/horario.ts`): ningún import de fuera cambia.
- `timeLabel` vive en `src/lib/dates.ts` y `src/lib/booking/time.ts` la reexporta (tarea 1): se va la copia `timeAmPm` sin ciclo de importación.
- `src/lib/text.ts` (tarea 2): `joinEs` (ya estaba), `plural(n, una, varias)`, `capitalizar(s)` (`charAt(0).toUpperCase() + slice(1)`, exacto) e `inicial(s)` (`s.trim().charAt(0).toUpperCase()`, la del panel). `juntar`, `conMayuscula` y `mayuscula` quedan como reexportación donde las pruebas o pantallas las importan.
- `src/lib/rutas.ts`: `bajoRuta` (ya estaba; la tarea 3 la pone en seis copias más).
- `src/lib/use-en-cliente.ts` (tarea 4): `useEnCliente(): boolean`. `src/lib/alumna/instalada.ts` (tarea 4): `estaInstalada()` e `INSTALADA_MQ`. El puente `src/components/alumna/use-desktop.ts` se borra: todos importan `@/lib/use-desktop`.
- `src/lib/teclas.ts` (tarea 5): `moverEn` (sale de `kit/pista.tsx`, que lo reexporta).
- `src/components/panel/foto-coach.tsx` (tarea 6): `FotoDeCoach({ coach, className, letra, lazy?, marca? })`. En `vista-clase.tsx` la función local de ese nombre pasa a `FotoEnArco`.
- `src/components/alumna/velo.ts` (tarea 7): `VELO`. `src/components/alumna/use-titulo-con-foco.ts` (tarea 7): `useTituloConFoco(ref, { respetarCampo? })` (no `useFocoAlTitulo`, que es del panel y se queda).
- `src/components/alumna/use-cuenta-pausable.ts` (tarea 8): `useCuentaPausable(ms, parado, alAcabar)` y la función pura `cuentaPausable`.
- La curva de la alumna escrita a mano pasa a `var(--e-ui)` (tarea 9); `@keyframes a-pagina` se va y `.a-pagina` usa `a-sube`.
- Pruebas nuevas: `tests/fechas-es.test.ts` (1), `tests/text.test.ts` (2), `tests/rutas-copias.test.ts` (3), `tests/use-en-cliente.test.tsx`, `tests/instalada.test.ts` y `tests/consultas-a-mano.test.ts` (4), `tests/teclas.test.ts` (5), `tests/foto-coach.test.tsx` (6), `tests/alumna-una-vez.test.ts` (7 y 8), `tests/sin-copias.test.ts` (10).

## Tareas, dependencias y archivos

Rutas relativas al worktree. Lo que dos tareas tocan a la vez va en fila (marcado con su dependencia).

| Tarea | Qué | Depende de | Archivos que toca |
|---|---|---|---|
| **0** | Punto de partida, puertos, medir otra vez con lo que trae E6, base local de la Red | E6 «Lista, espera el lote 6» | ninguno de `src/` |
| **1** | Meses, días y fechas en palabras en `lib/fechas-es.ts`; la hora una sola | 0 | crea `src/lib/fechas-es.ts`, `tests/fechas-es.test.ts`; `src/lib/alumna/{fechas,calendario-pausa,cambio-vista,mis-clases-textos,clase,espera-textos,mis-clases-vista,camino-vista}.ts`, `src/components/alumna/congelar/pausa-estado.tsx`, `src/lib/panel/reservar.ts`, `src/lib/equipo/inicio/fechas.ts`, `src/lib/equipo/horario.ts`, `src/lib/panel/alumnas/{devolver,ficha,secciones}.ts`, `src/lib/panel/clases/{dia,semana}.ts`, `src/lib/panel/hoy-en-entrar.ts`, `src/lib/booking/{notices,time}.ts`, `src/lib/settings/hours.ts`, `src/app/panel/ajustes/horario/logica.ts`, `src/lib/avisos/bandeja-vista.ts`, `src/lib/dates.ts` |
| **2** | Plural, «a, b y c», primera letra e inicial en `lib/text.ts` | 1 (mismos archivos) | crea `tests/text.test.ts`; `src/lib/text.ts`, `src/lib/fechas-es.ts` (`DIAS_TITULO`), `src/lib/alumna/{clase,calendario-pausa,fechas,horario,mis-clases-textos,camino-vista}.ts`, `src/lib/equipo/inicio/textos.ts`, `src/lib/equipo/historial.ts`, `src/lib/panel/clases/{semana,dia}.ts`, `src/lib/panel/alumnas/devolver.ts`, `src/lib/permissions/describe.ts`, `src/lib/publish/diff.ts`, `src/app/panel/usuarios/puestos/logica.ts`, `src/app/panel/ajustes/{horario,reformers}/logica.ts`, `src/app/panel/clases/tira-horas.tsx`, `src/app/panel/inicio/te-esperan-textos.ts`, `src/components/publish/history-list.tsx`, `src/components/alumna/horario/{fecha-columna,horario-view}.tsx`, `src/components/kit/{avatar,arch-portrait}.tsx`, `src/components/shell/person-avatar.tsx`, `src/components/panel/figura-lugares.tsx` |
| **3** | «Ruta o hija»: seis copias usan `bajoRuta` | 0 | crea `tests/rutas-copias.test.ts`; `src/lib/alumna/{host,menu,safe-return}.ts`, `src/components/alumna/espera/oferta-aviso.tsx` (renglón 100), `src/proxy.ts`, `src/lib/notifications/service.ts` |
| **4** | Consultas de pantalla, movimiento, «en el cliente» e «instalada» a `lib`; se borra el puente de `useDesktop` | 0 | crea `src/lib/use-en-cliente.ts`, `src/lib/alumna/instalada.ts`, `tests/{use-en-cliente.test.tsx,instalada.test.ts,consultas-a-mano.test.ts}`; `src/app/panel/clases/dias-celular.tsx`, `src/app/panel/inicio/te-esperan.tsx`, `src/components/use-phone-input.ts`, `src/components/alumna/{phone-field.tsx,congelar/pausa-form.tsx,mis-clases/camino-linea.tsx,avisos/campana.tsx,avisos/push-cliente.ts,reservar/pon-luma.tsx,instalar/instalar-vista.tsx}`; borra `src/components/alumna/use-desktop.ts` y cambia el import de sus 11 importadores (lista en la tarea; entre ellos `avisos/elegir.tsx`) |
| **5** | Dos copias de `describedBy` y las flechas de `paquetes/elige` (`moverEn` a `lib/teclas.ts`) | 0 | crea `src/lib/teclas.ts`, `tests/teclas.test.ts`; `src/components/kit/pista.tsx`, `src/components/alumna/paquetes/elige.tsx`, `src/components/alumna/espera/{mis-clases,oferta}.tsx`, `tests/aria-campo.test.ts` |
| **6** | La foto de la coach del panel, una pieza (cuatro copias; vista-semana solo la inicial) | 2 (`inicial`) | crea `src/components/panel/foto-coach.tsx`, `tests/foto-coach.test.tsx`; `src/components/panel/boleto-clase.tsx`, `src/app/panel/clases/{elegir,vista-clase,vista-dia,vista-semana}.tsx` |
| **7** | Alumna: el velo y el foco al título, una vez | 0 | crea `src/components/alumna/{velo.ts,use-titulo-con-foco.ts}`, `tests/alumna-una-vez.test.ts`; `src/components/alumna/{sheet,modal}.tsx`, `src/components/alumna/mis-clases/{cancelar,quitar-pausa}.tsx` |
| **8** | Alumna: el temporizador con pausa, una vez | 3 (`oferta-aviso.tsx`) y 7 (`alumna-una-vez.test.ts`) | crea `src/components/alumna/use-cuenta-pausable.ts`; `src/components/alumna/aviso-listo.tsx`, `src/components/alumna/espera/oferta-aviso.tsx`, `tests/alumna-una-vez.test.ts` |
| **9** | Alumna: una sola animación de subir y la curva con su nombre (su vacío se queda) | 4 (`avisos/elegir.tsx`) | `src/app/alumna/alumna.css`, `src/components/alumna/{avisos/elegir,desplegable,escribenos/temas}.tsx`, `tests/tokens.test.ts`, `tests/e2e/armazon.alumna.ts` |
| **10** | Guardas que fallan si vuelve una copia; `tokens.test.ts` al día | 1 a 9 (9: `tokens.test.ts`) | crea `tests/sin-copias.test.ts`; `tests/tokens.test.ts` |
| **11** | La regla en `DESIGN_RULES.md` (luma-docs) y en `AGENTS.md`; después, la única subida de `reservas-base-67` (tanda D) | 1 a 10 | `luma\DESIGN_RULES.md`, `AGENTS.md` |
| **12** | Cierre: leer la Red de la subida de la tanda D, «Lista, espera el lote 6», limpiar (no sube) | 0 a 11 | `luma\HOJA-DE-RUTA.md`, estado |

**Sin migración** en ninguna tarea. **Archivos de N2 que nadie toca:** `ui/button.tsx`, `ui/sonner.tsx`, `kit/undo-toast.ts`, `publish/spinner.tsx`, `kit/confirm-dialog.tsx`, `shell/breadcrumbs.tsx`, `app/globals.css`.

## Tandas

Dentro de una tanda, hasta 3 agentes de código a la vez, una tarea cada uno, en su worktree (`r-b67-1` a `-3`, puertos 3126 a 3128), sin tocar el mismo archivo; la revisión de cada tarea (Opus high, agente aparte) corre mientras se programa la siguiente. Cada tarea aprobada se trae a `reservas-base-67` **en fila** (`git merge --ff-only` si sale de la punta; si no, `git rebase` sobre la punta en su worktree y luego `--ff-only`), con `tsc`, `lint` y Vitest de lo tocado otra vez en `r-base-67`. Las pruebas de navegador de un mismo worktree van en fila.

- **A:** 1, 3 y 4 (no comparten archivos).
- **B:** 2 (tras la 1), 5 y 7.
- **C:** 6 (tras la 2), 8 (tras la 3 y la 7) y 9 (tras la 4).
- **D:** 10 (Sonnet medium; tras todas) y luego 11 (la sesión), y **la única subida** de `reservas-base-67`.
- **E:** 12 (la sesión): leer la Red de esa subida, anotar y limpiar; no vuelve a subir.

**Una sola subida, al final de la tanda D:** las tandas A, B y C no suben; cada tarea se trae a `reservas-base-67` con `tsc`, `lint` y Vitest de lo tocado, y su navegador local de lo que cambia (paso 5 de cada tarea). La tarea 11 (la regla) se hace antes de subir, y la tanda D sube `reservas-base-67` **una sola vez**, con la 10 y el `AGENTS.md` de la 11 (el commit de `DESIGN_RULES.md` es de `luma-docs` y no sube a `reservas`). Se lee la Red como dice «La regla de este plan», punto 3 (tarea 12). Si una foto cambia, cada tarea es un commit y se ubica con `P red <lado> --solo <patrón>` en `r-base-67`; se aparta como dice el punto 2.

**Si se aparta una tarea** (regla, punto 2): se apartan también las que dependen de ella, en orden inverso (la 1 arrastra a la 2 y la 6; la 2 a la 6; la 3 o la 7 a la 8; la 4 a la 9; cualquiera a la 10), y se corren `tsc` y `P test` otra vez antes de seguir.

**Qué va en fila y por qué:** la 2 tras la 1 (mismos archivos de `lib`); la 6 tras la 2 (`inicial`); la 8 tras la 3 (`oferta-aviso.tsx`) y la 7 (`tests/alumna-una-vez.test.ts`); la 9 tras la 4 (`avisos/elegir.tsx`); la 10 tras la 9 (`tokens.test.ts`) y tras todas (sus guardas nombran lo que las demás dejan); cada unión a `reservas-base-67`; el navegador y la Red local del mismo worktree.

---

### Tarea 0 · Punto de partida y la medición otra vez

Ninguna línea de `src/` cambia aquí. **Turno:** la sesión (Opus high).

- [ ] **Paso 1: E6 cerró.** En `luma\HOJA-DE-RUTA.md`, «Listas, esperando lote», debe estar E6 (`reservas-ajustes-e6`) como «Lista, espera el lote 6», con su Red aprobada por el usuario. Si no está, **no se arranca**: la 4b nunca corre a la vez que E6. Anota en `luma\research\revisiones\base-compartida-6-7-estado.md` el commit de la punta de E6 y el número de su última corrida «Red» aprobada.
- [ ] **Paso 2: el worktree.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/reservas fetch origin
git -C C:/Users/OMARCHI/Documents/Developer/luma/reservas worktree add C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base-67 -b reservas-base-67 origin/reservas-ajustes-e6
```

  (Si el lote 6 ya entró, `origin/reservas-2` en lugar de `origin/reservas-ajustes-e6`.) Trae este plan, que vive en la rama de documentos `reservas-plan-4b` (sale de `reservas-2` `24bac33d`; solo documentos, no se une sola): `git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base-67 cherry-pick <commit del plan en reservas-plan-4b>` (con las correcciones que traiga), y borra después el worktree `r-plan-4b` y su rama. Luego `P install --frozen-lockfile`, `P exec tsc --noEmit -p .`, `P lint` y `P test`: todo en verde antes de empezar. Si algo falla en el punto de partida, se anota y se le dice al usuario: no es de la 4b.
- [ ] **Paso 3: los puertos.** `Get-NetTCPConnection -LocalPort 3125,3126,3127,3128 -State Listen -ErrorAction SilentlyContinue` debe salir vacío. Si uno está ocupado, se toma el siguiente libre a partir de 3129 y se anota en el estado.
- [ ] **Paso 4: medir otra vez, con lo que trae E6.** Cada tarea dice en su «Paso 5» la búsqueda (`git grep`) que demuestra que no queda copia. Córrelas todas **antes de programar**, en `r-base-67`, y compara con lo que dice cada tarea:
  - Si E6 (o Ajustes C, o E5) **sumó una copia del mismo patrón** (otro arreglo de meses, otro `useSyncExternalStore(… () => true, () => false)`, otra foto de coach del panel), se suma a la tarea que le toca, con su renglón, antes de lanzarla.
  - Si un renglón citado **se movió**, se corrige el número en la tarea (el contenido manda, no el número).
  - Si apareció **una pieza duplicada de otro tipo** (por ejemplo, una hoja o un aviso nuevos que copien los de la otra cara), no se improvisa una tarea: se anota y se le pregunta al usuario.
  - Si E6 tocó un archivo de la tabla «Tareas, dependencias y archivos», revisa que el cambio que pide la tarea siga valiendo.
- [ ] **Paso 5: la base local de la Red** (solo si la 4b salió de `reservas-ajustes-e6`; con 6 GB libres y Docker abierto): `P red panel --base` y `P red alumna --base` en `r-base-67`, sin cambios. Sirve solo para ubicar con `--solo` una foto que la Red de GitHub marque de más (regla, punto 3). Si no hay memoria, se saca cuando haga falta, siempre de la punta de E6 (`git stash` no aplica: se saca antes de traer la primera tarea, o en un worktree aparte en ese commit).
- [ ] **Paso 6: estado.** En `base-compartida-6-7-estado.md`: punto de partida, Red de E6, puertos, lo que cambió la medición y qué corre a la vez (tanda A).

### Tarea 1 · Meses, días y fechas en palabras, en un solo lugar

**Depende de:** nada (abre la fila de las tareas 1 → 2 → 6) · **Turno:** código Opus high; revisión Opus high aparte · **Worktree del agente:** (lo pone la sesión)

Lo verificado en 24bac33d: `MESES` (los doce largos) está 8 veces, `DIAS` (lunes a domingo) 7 (más una que empieza en domingo), «martes 8 de diciembre» 6 veces, «3 de mayo» 3, «miércoles 2» 6 más 9 en la alumna y en `panel/reservar.ts` (`${DIAS[weekdayOf(d)]} ${Number(d.slice(8))}`, paso 3r), `nombreDelDia` 2, los días con mayúscula `'Lunes'…` 2 más el `DIAS_TITULO` calculado de la alumna, los días cortos `'Lun'…` 4, y la hora «7:00 AM» 2. Todas reciben un día de Cancún `"AAAA-MM-DD"` (cadena, sin hora ni zona). El día de la semana sale de `weekdayOf` (mediodía UTC, `getUTCDay`, lunes = 0) en todas menos `devolver.ts`, que usa `Date.UTC(a, m - 1, d).getUTCDay()` con un arreglo que empieza en domingo: para un día real es el mismo día, y la prueba lo demuestra en el barrido. El día del mes sale de `split('-').map(Number)`, `Number(slice(8))` o `Number(slice(8, 10))`: con `"AAAA-MM-DD"` dan lo mismo.

**Archivos:**
- Crear: `src/lib/fechas-es.ts`
- Modificar: `src/lib/alumna/fechas.ts:1,7,16-22,31,36-39` · `src/lib/equipo/inicio/fechas.ts` (entero, 1-17) · `src/lib/panel/alumnas/devolver.ts:156-171` · `src/lib/panel/alumnas/ficha.ts:1,31-41,293` · `src/lib/panel/alumnas/secciones.ts:65-71` · `src/lib/panel/clases/dia.ts:1,9,12,24,26` · `src/lib/panel/clases/semana.ts:14` · `src/lib/panel/hoy-en-entrar.ts:1,27-28,71` · `src/lib/booking/notices.ts:1,30,36` · `src/lib/alumna/calendario-pausa.ts:4,19,22-25,29` · `src/lib/alumna/cambio-vista.ts:1-2,17-18,28` · `src/lib/alumna/mis-clases-textos.ts:4,100,121,129,141-144,188,301,315,320` · `src/lib/alumna/camino-vista.ts:1,35` · `src/lib/alumna/clase.ts:9,13,101` · `src/lib/alumna/espera-textos.ts:6-7,229` · `src/lib/alumna/mis-clases-vista.ts:19,209,214,299` · `src/components/alumna/congelar/pausa-estado.tsx:14,17,28` · `src/lib/panel/reservar.ts:162` · `src/lib/equipo/horario.ts:45` · `src/lib/settings/hours.ts:11-12` · `src/app/panel/ajustes/horario/logica.ts:14-15` · `src/lib/avisos/bandeja-vista.ts:4` · `src/lib/dates.ts:57-61,84-85` · `src/lib/booking/time.ts:1,72-76,83`
- Prueba: `tests/fechas-es.test.ts` (nueva)

**Fotos que podrían cambiar si algo sale mal:** panel: `entrar` (`tests/e2e/capturas-panel.spec.ts:79`, la barra «Hoy, miércoles 9 de diciembre»; `tests/e2e/capturas-comun.ts:139`), el saludo del Inicio (`capturas-panel-inicio.spec.ts:18-20`, gerencia, recepción y coach; `capturas-inicio.spec.ts`), la ficha «Vence el lunes 14 de diciembre» y «Alumna desde …» (`capturas-alumnas-ficha.spec.ts`), el boleto «Miércoles 2 de diciembre» y «venció el sábado 5» (`capturas-alumnas-devolver.spec.ts`), el cumpleaños de «Sus datos» (`capturas-alumnas-secciones.spec.ts`), «el jueves 17», «Diciembre 2026», «Martes 8 AM» y «Del 7 al 12 de diciembre» (`capturas-clases-dia.spec.ts`, `capturas-clases-dias.spec.ts`, `capturas-clases-semana.spec.ts`, `capturas-clases-mover.spec.ts`, `capturas-clases-cerrar.spec.ts`), los días cortos y «Lun 14» (`capturas-ajustes-horario.spec.ts`), «Hoy, 3:20 PM» del último acceso (`capturas-ajustes-persona.spec.ts`, `capturas-permisos.spec.ts`). Alumna: cumpleaños y fechas de la cuenta (`capturas.alumna.ts`, `capturas-paginas.alumna.ts`), congelar y Mis clases (`capturas-2d.alumna.ts`), «Sáb 28» de la bandeja (`capturas-2e-avisos.alumna.ts`), cambiar de clase (`capturas-2c.alumna.ts`), `capturas-4c.alumna.ts`. Esperado: ninguna.

**Se queda, con motivo:**
- `src/lib/booking/time.ts:6` `DAYS` (`'Lun'…`): `fechas-es.ts` importa `weekdayOf` de `time.ts`; si `time.ts` importara `DIAS_ABREV` de `fechas-es.ts` quedaría una importación circular. Se queda la copia, con su comentario de por qué.
- `src/lib/panel/clases/dia.ts:11` `DIAS_CORTOS` (`'LUN'…`, en mayúsculas) y `src/lib/alumna/fechas.ts:34` `DOW` (`'LUN'`, calculado): no son los mismos textos que `'Lun'`.
- `diaCorto`: alumna `src/lib/alumna/cambio-vista.ts:13-15` da «mié 2», panel `src/lib/panel/clases/dia.ts:93` da «Mié 2»: distinta salida.
- `src/lib/dates.ts:52-55` `time12` («3:20 p. m.»): otra salida que `timeLabel`.
- `src/lib/dates.ts:3` y `src/lib/booking/time.ts:8` `MONTHS` (meses cortos): ya hay uno exportado (`time.ts`) y el de `dates.ts` no lo puede importar sin ciclo (`time.ts` importa `dates.ts`). Fuera de esta tarea; anotado en «Nombres que propongo cambiar».
- `src/lib/alumna/fechas.ts:34` `DOW`: se calcula de `DIAS` y sigue ahí (solo la alumna lo usa). `DIAS_TITULO` (`:32`) sí se muda a `fechas-es.ts` (paso 3s): `settings/hours.ts:11` `DAYS` y `ajustes/horario/logica.ts:14` `DIAS` son el mismo texto.
- `src/lib/panel/reservar.ts:95-96` (`Hoy, ${DIAS[w]} ${n}` contra `${DIAS_TITULO[w]} ${n}`): las dos ramas comparten `w` y `n` y una lleva mayúscula; partirla no ahorra nada. `src/lib/alumna/mis-clases-vista.ts:22` y `:34` llevan `DIAS_TITULO` (mayúscula, o tres letras): otra salida. `src/app/panel/ajustes/horario/logica.ts:209` añade el mes cuando es otro: otra salida. `src/components/alumna/horario/horario-view.tsx:263` y `week-grid.tsx:361` toman el número de otra variable ya calculada (`d`, `d.day`), no del día: no es la misma operación.
- `src/components/alumna/horario/fecha-columna.tsx:14` y `src/lib/alumna/horario.ts:90-95`: arman la fecha con mayúscula en medio de otra frase («Martes 8 de diciembre» con `dow` ya calculado): no es una de las cuatro funciones; la mayúscula la toca la tarea 2.

- [ ] **Paso 1: la prueba que falla.** Crea `tests/fechas-es.test.ts`. Las «viejas» son copia literal del código de 24bac33d (renglón citado en cada una): la prueba demuestra que cada función nueva o reexportada da la misma cadena que la vieja en 900 días seguidos (incluido el 29 de febrero de 2028) y en los 1440 minutos del día.

```ts
import { describe, expect, it } from 'vitest';
import { birthdayLabel, DIAS as DIAS_ALUMNA, DIAS_TITULO as DIAS_TITULO_ALUMNA, MESES as MESES_ALUMNA, weekdayDateLabel } from '@/lib/alumna/fechas';
import { diaLargo } from '@/lib/alumna/calendario-pausa';
import { diaMesLargo } from '@/lib/alumna/mis-clases-textos';
import { DIAS as DIAS_HORARIO, DIAS_CORTOS as DIAS_CORTOS_HORARIO } from '@/app/panel/ajustes/horario/logica';
import { addDays, studioInstant, timeLabel, weekdayOf } from '@/lib/booking/time';
import * as inicio from '@/lib/equipo/inicio/fechas';
import { DIAS, DIAS_ABREV, DIAS_TITULO, diaConNumero, diaDeMes, fechaLarga, MESES, nombreDelDia } from '@/lib/fechas-es';
import { diaDelVencimiento, fechaDelBoleto } from '@/lib/panel/alumnas/devolver';
import { cumpleanos } from '@/lib/panel/alumnas/secciones';
import { elDia, nombreDelDia as nombreDelDiaClases } from '@/lib/panel/clases/dia';
import { barraDeHoy } from '@/lib/panel/hoy-en-entrar';
import { DAYS, DAYS_SHORT } from '@/lib/settings/hours';

// Copias de 24bac33d: así escribía cada lugar las fechas antes de unirlas.
const DIAS_V = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_DOM_V = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_V = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const viejas = {
  // alumna/fechas.ts:19-22
  birthdayLabel: (iso: string) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${d} de ${MESES_V[m - 1]}`;
  },
  // alumna/fechas.ts:37-39
  weekdayDateLabel: (iso: string) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${DIAS_V[weekdayOf(iso)]} ${d} de ${MESES_V[m - 1]}`;
  },
  // equipo/inicio/fechas.ts:8 y 14; panel/clases/dia.ts:26 (elDia); calendario-pausa.ts:19 (diaYNumero); cambio-vista.ts:18
  diaConNumero: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8, 10))}`,
  // alumna/clase.ts:101 (diaCorto); mis-clases-textos.ts:121 (diaYNumero); espera-textos.ts:229; mis-clases-vista.ts:19, 209, 214 y 299;
  // congelar/pausa-estado.tsx:28 (claseDel); panel/reservar.ts:162; booking/notices.ts:36 (diaYHora, sin « a …»)
  diaConNumeroSlice8: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8))}`,
  fechaLarga: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8, 10))} de ${MESES_V[Number(date.slice(5, 7)) - 1]}`,
  // panel/alumnas/ficha.ts:38-41
  fechaLargaFicha: (date: string) => {
    const [, m, d] = date.split('-').map(Number);
    return `${DIAS_V[weekdayOf(date)]} ${d} de ${MESES_V[m - 1]}`;
  },
  // panel/alumnas/devolver.ts:158-171 (el arreglo empieza en domingo)
  fechaDelBoleto: (fecha: string) => {
    const [a, m, d] = fecha.split('-').map(Number);
    const dia = DIAS_DOM_V[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
    return `${dia[0].toUpperCase()}${dia.slice(1)} ${d} de ${MESES_V[m - 1]}`;
  },
  diaDelVencimiento: (fecha: string) => {
    const [a, m, d] = fecha.split('-').map(Number);
    return `${DIAS_DOM_V[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]} ${d}`;
  },
  // alumna/mis-clases-textos.ts:142-144
  diaMesLargo: (date: string) => `${Number(date.slice(8))} de ${MESES_V[Number(date.slice(5, 7)) - 1]}`,
  // alumna/calendario-pausa.ts:23-25 (con diaMesLargo)
  diaLargo: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8))} de ${MESES_V[Number(date.slice(5, 7)) - 1]}`,
  // panel/hoy-en-entrar.ts:71
  entrar: (dia: string) => `Hoy, ${DIAS_V[weekdayOf(dia)]} ${Number(dia.slice(8, 10))} de ${MESES_V[Number(dia.slice(5, 7)) - 1]}`,
  // dates.ts:58-61 (timeAmPm) y booking/time.ts:73-76 (timeLabel)
  hora: (time: string) => {
    const [h, m] = time.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  },
};

/** 900 días seguidos desde `desde`. */
const barrido = (desde: string) => Array.from({ length: 900 }, (_, i) => addDays(desde, i));
const DIAS_A_PROBAR = [...barrido('1995-01-01'), ...barrido('2027-06-01')];

describe('los nombres de meses y días, en un solo lugar (fechas-es.ts)', () => {
  it('los mismos doce meses y siete días (lunes primero) que tenía cada copia', () => {
    expect([...MESES]).toEqual(MESES_V);
    expect([...DIAS]).toEqual(DIAS_V);
    expect([...DIAS_ABREV]).toEqual(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    // settings/hours.ts:11 (DAYS) y ajustes/horario/logica.ts:14 (DIAS), letra por letra; alumna/fechas.ts:32 lo calculaba así
    expect([...DIAS_TITULO]).toEqual(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']);
    expect(DIAS_TITULO).toEqual(DIAS_V.map((d) => d.charAt(0).toUpperCase() + d.slice(1)));
  });
  it('la alumna, Ajustes › Horario y el horario de atención reexportan los mismos arreglos (también los días con mayúscula)', () => {
    expect(MESES_ALUMNA).toBe(MESES);
    expect(DIAS_ALUMNA).toBe(DIAS);
    expect(DIAS_CORTOS_HORARIO).toBe(DIAS_ABREV);
    expect(DAYS_SHORT).toBe(DIAS_ABREV);
    expect(DIAS_TITULO_ALUMNA).toBe(DIAS_TITULO);
    expect(DAYS).toBe(DIAS_TITULO);
    expect(DIAS_HORARIO).toBe(DIAS_TITULO);
  });
  it('el barrido incluye el 29 de febrero de 2028', () => {
    expect(DIAS_A_PROBAR).toContain('2028-02-29');
  });
});

describe('cada fecha en palabras da la misma cadena que su copia vieja, día por día', () => {
  it('las cuatro funciones nuevas', () => {
    for (const f of DIAS_A_PROBAR) {
      expect(fechaLarga(f)).toBe(viejas.fechaLarga(f));
      expect(diaDeMes(f)).toBe(viejas.birthdayLabel(f));
      expect(diaConNumero(f)).toBe(viejas.diaConNumero(f));
      expect(diaConNumero(f)).toBe(viejas.diaConNumeroSlice8(f));
      expect(nombreDelDia(f)).toBe(DIAS_V[weekdayOf(f)]);
    }
  });
  it('los nombres de siempre, que ahora salen de fechas-es.ts', () => {
    for (const f of DIAS_A_PROBAR) {
      expect(weekdayDateLabel(f)).toBe(viejas.weekdayDateLabel(f));
      expect(birthdayLabel(f)).toBe(viejas.birthdayLabel(f));
      expect(cumpleanos(f)).toBe(viejas.birthdayLabel(f));
      expect(diaMesLargo(f)).toBe(viejas.diaMesLargo(f));
      expect(diaLargo(f)).toBe(viejas.diaLargo(f));
      expect(inicio.fechaLarga(f)).toBe(viejas.fechaLarga(f));
      expect(inicio.fechaLarga(f)).toBe(viejas.fechaLargaFicha(f));
      expect(inicio.diaConNumero(f)).toBe(viejas.diaConNumero(f));
      expect(inicio.nombreDelDia(f)).toBe(DIAS_V[weekdayOf(f)]);
      expect(elDia(f)).toBe(viejas.diaConNumero(f));
      expect(nombreDelDiaClases(f)).toBe(DIAS_V[weekdayOf(f)]);
      expect(fechaDelBoleto(f)).toBe(viejas.fechaDelBoleto(f));
      expect(diaDelVencimiento(f)).toBe(viejas.diaDelVencimiento(f));
    }
  });
  it('la barra de Entrar escribe «Hoy, …» igual que antes', () => {
    for (const f of DIAS_A_PROBAR) expect(barraDeHoy([], studioInstant(f, '10:00')).fecha).toBe(viejas.entrar(f));
  });
  it('la hora «7:00 AM» es una sola: timeLabel, en los 1440 minutos', () => {
    for (let min = 0; min < 1440; min++) {
      const t = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      expect(timeLabel(t)).toBe(viejas.hora(t));
    }
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.** `P test tests/fechas-es.test.ts`. Esperado: FALLA al importar, `Failed to resolve import "@/lib/fechas-es"`.

- [ ] **Paso 3: el código.**

**3a. Crea `src/lib/fechas-es.ts`:**

```ts
import { weekdayOf } from '@/lib/booking/time';

/*
 * Los nombres de meses y días en español, y los días en palabras, para el panel y la app de la alumna. Reciben días de
 * Cancún ("2026-12-08"), sin hora. Sin `db` ni `drizzle`: se puede importar desde el navegador. Viven aquí y en ningún
 * otro lado; `src/lib/alumna/fechas.ts` los reexporta con los nombres que ya usa la alumna. Los días cortos de
 * `src/lib/booking/time.ts` (`DAYS`) se quedan allá: este archivo importa `weekdayOf` de ahí y no puede haber ciclo.
 */

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
/** Lunes primero, como `weekdayOf` (lunes = 0). */
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
/** «Lun», «Mié», «Sáb»: el horario de atención, Ajustes › Horario y la bandeja de avisos. */
export const DIAS_ABREV = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
/** «Lunes», «Miércoles», «Sábado»: calculado como lo calculaba `src/lib/alumna/fechas.ts:32`. Lo usan la alumna, el horario de atención (`DAYS`) y Ajustes › Horario (`DIAS`). */
export const DIAS_TITULO = DIAS.map((d) => d.charAt(0).toUpperCase() + d.slice(1));

/** "2026-12-10" → "jueves". */
export const nombreDelDia = (iso: string) => DIAS[weekdayOf(iso)];

/** "2026-12-02" → "miércoles 2". */
export const diaConNumero = (iso: string) => `${nombreDelDia(iso)} ${Number(iso.slice(8, 10))}`;

/** "1995-05-03" → "3 de mayo". */
export const diaDeMes = (iso: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;

/** "2026-12-08" → "martes 8 de diciembre". */
export const fechaLarga = (iso: string) => `${nombreDelDia(iso)} ${diaDeMes(iso)}`;
```

**3b. `src/lib/alumna/fechas.ts`.**
- Renglón 1, antes: `import { MONTHS, weekdayOf } from '@/lib/booking/time';` · después:
```ts
import { MONTHS } from '@/lib/booking/time';
import { DIAS, DIAS_TITULO, MESES, diaDeMes, fechaLarga } from '@/lib/fechas-es';
```
- Renglón 7, antes: `/* Los nombres de meses y días viven aquí y en ningún otro lado. Sin `db` ni `drizzle`: se puede importar desde el navegador. */` · después:
```ts
/* Los nombres de meses y días viven en `src/lib/fechas-es.ts` (panel y alumna) y en ningún otro lado: aquí se reexportan con los nombres de siempre. Sin `db` ni `drizzle`: se puede importar desde el navegador. */
```
- Renglones 16-22, antes:
```ts
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export function birthdayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
```
después:
```ts
export { DIAS, MESES };

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export const birthdayLabel = diaDeMes;
```
- Renglón 31, quita: `export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];`
- Renglón 32, antes: `export const DIAS_TITULO = DIAS.map((d) => d.charAt(0).toUpperCase() + d.slice(1));` · después: `export { DIAS_TITULO };` (se calcula igual en `fechas-es.ts`, 3a). `DOW` (renglones 33-34) se queda igual: usa el `DIAS` importado.
- Renglones 36-39, antes:
```ts
/** "2026-12-08" → "martes 8 de diciembre". */
export function weekdayDateLabel(iso: string): string {
  return `${DIAS[weekdayOf(iso)]} ${birthdayLabel(iso)}`;
}
```
después:
```ts
/** "2026-12-08" → "martes 8 de diciembre". */
export const weekdayDateLabel = fechaLarga;
```

**3c. `src/lib/equipo/inicio/fechas.ts`, entero:**
```ts
/** Los días en palabras del Inicio: '2026-12-10' → 'jueves 10', 'jueves', 'miércoles 9 de diciembre'. Viven en `src/lib/fechas-es.ts`. */
export { diaConNumero, fechaLarga, nombreDelDia } from '@/lib/fechas-es';

// El saludo según la hora del estudio (hasta las 12, hasta las 19 y después) ya existe: `greetingFor(now)` en
// `src/lib/greeting.ts`, con su prueba en `tests/greeting.test.ts`. No se repite aquí.
```

**3d. `src/lib/panel/alumnas/devolver.ts`, renglones 156-171.** Antes:
```ts
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const partes = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return { d, m, dia: DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] };
};
/** «Miércoles 2 de diciembre», arriba de la hora en el boleto (p2-linea.js:228). */
export function fechaDelBoleto(fecha: string): string {
  const { d, m, dia } = partes(fecha);
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${d} de ${MESES[m - 1]}`;
}
/** «sábado 5», en «Su paquete venció el sábado 5: dale días.» (p2-linea.js:229, devven). */
export function diaDelVencimiento(fecha: string): string {
  const { d, dia } = partes(fecha);
  return `${dia} ${d}`;
}
```
después:
```ts
/** «Miércoles 2 de diciembre», arriba de la hora en el boleto (p2-linea.js:228). */
export function fechaDelBoleto(fecha: string): string {
  const larga = fechaLarga(fecha);
  return larga.charAt(0).toUpperCase() + larga.slice(1);
}
/** «sábado 5», en «Su paquete venció el sábado 5: dale días.» (p2-linea.js:229, devven). */
export const diaDelVencimiento = diaConNumero;
```
y agrega a los `import` del archivo: `import { diaConNumero, fechaLarga } from '@/lib/fechas-es';`. (`diaDelVencimiento` se usa en los renglones 86 y 93 antes de su declaración, dentro de funciones: una `const` no se lee hasta que se llaman, igual que hoy.)

**3e. `src/lib/panel/alumnas/ficha.ts`.**
- Renglón 1, antes: `import { addDays, dayLabelShort, timeLabel, weekdayOf } from '@/lib/booking/time';` · después:
```ts
import { addDays, dayLabelShort, timeLabel } from '@/lib/booking/time';
```
  y agrega `import { fechaLarga, MESES } from '@/lib/fechas-es';` en orden alfabético de ruta (después de `@/lib/equipo/ficha`).
- Renglones 31-41, antes: los dos arreglos `DIAS_LARGOS` y `MESES_LARGOS`, el comentario «jueves 31 de diciembre…» y `export function fechaLarga(...)`. Después (solo el comentario, para que no se pierda de dónde sale):
```ts
// «jueves 31 de diciembre» (`fechaLarga`, de `src/lib/fechas-es.ts`): la fecha del renglón del paquete como la escribe el
// dibujo (`fl`, `p2-linea.js:12`: «Vence el lunes 14 de diciembre»). El plan decía «31 dic»; manda el dibujo.
```
- Renglón 293, antes: `return \`Alumna desde ${MESES_LARGOS[m - 1]}…` · después: `MESES_LARGOS` → `MESES` (lo demás del renglón igual).
- `fechaLarga` ya no se exporta desde `ficha.ts`: en 24bac33d nadie la importa de ahí (`git grep -n "fechaLarga" -- src tests` solo da `equipo/inicio`, `saludo.ts`, `inicio.spec.ts` e `inicio-fechas.test.ts`).

**3f. `src/lib/panel/alumnas/secciones.ts`, renglones 65-71.** Antes:
```ts
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «1995-05-03» → «3 de mayo» (sin el año, como el dibujo, p2-linea.js:25). */
export function cumpleanos(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
```
después:
```ts
/** «1995-05-03» → «3 de mayo» (sin el año, como el dibujo, p2-linea.js:25). */
export const cumpleanos = diaDeMes;
```
y agrega `import { diaDeMes } from '@/lib/fechas-es';` a los `import`.

**3g. `src/lib/panel/clases/dia.ts`.**
- Después del renglón 7 agrega `import { DIAS, diaConNumero, MESES, nombreDelDia } from '@/lib/fechas-es';` (orden de ruta: entre `@/lib/equipo/dia` y `@/lib/panel/lugares`).
- Quita el renglón 9 (`const DIAS = [...] as const;`) y el 12 (`const MESES = [...] as const;`). El 11 (`DIAS_CORTOS` en mayúsculas) se queda.
- Renglones 23-26, antes:
```ts
/** «martes». */
export const nombreDelDia = (fecha: string) => DIAS[weekdayOf(fecha)];
/** «jueves 17»: para «¿Abrir ya el jueves 17?», «Se abre el jueves 17». */
export const elDia = (fecha: string) => `${DIAS[weekdayOf(fecha)]} ${numero(fecha)}`;
```
después:
```ts
/** «martes». */
export { nombreDelDia };
/** «jueves 17»: para «¿Abrir ya el jueves 17?», «Se abre el jueves 17». */
export const elDia = diaConNumero;
```
  (`numero`, `mes`, `mayuscula` y los usos de `DIAS` y `MESES` en `mes` y `nombreDeClase` siguen igual, con los importados.)

**3h. `src/lib/panel/clases/semana.ts`.** Quita el renglón 14 (`const MESES = [...] as const;`) y agrega `import { MESES } from '@/lib/fechas-es';` después del `import` de `@/lib/equipo/semana` (renglón 4).

**3i. `src/lib/panel/hoy-en-entrar.ts`.**
- Renglón 1, antes: `import { addDays, studioDate, studioInstant, studioTime, timeLabel, weekdayOf } from '@/lib/booking/time';` · después:
```ts
import { addDays, studioDate, studioInstant, studioTime, timeLabel } from '@/lib/booking/time';
```
  y después del renglón 2 (`import { turnoDe } from '@/lib/booking/turno';`, que se queda) agrega `import { fechaLarga } from '@/lib/fechas-es';`.
- Quita los renglones 27-28 (`DIAS` y `MESES`).
- Renglón 71, antes: ``    fecha: `Hoy, ${DIAS[weekdayOf(dia)]} ${Number(dia.slice(8, 10))} de ${MESES[Number(dia.slice(5, 7)) - 1]}`,`` · después:
```ts
    fecha: `Hoy, ${fechaLarga(dia)}`,
```

**3j. `src/lib/booking/notices.ts`.**
- Renglón 1, antes: `import { addDays, dayMonth, laHora, studioTime, weekdayOf } from './time';` · después:
```ts
import { diaConNumero } from '@/lib/fechas-es';
import { addDays, dayMonth, laHora, studioTime } from './time';
```
- Quita el renglón 30 (`const DIAS = [...]`).
- Renglón 36, antes: ``const diaYHora = (date: string, time: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))} a ${laHora(time)}`;`` · después:
```ts
const diaYHora = (date: string, time: string) => `${diaConNumero(date)} a ${laHora(time)}`;
```

**3k. `src/lib/alumna/calendario-pausa.ts`.**
- Renglón 4, antes: `import { DIAS } from './fechas';` · después: quítalo y agrega, después del renglón 2, `import { diaConNumero, fechaLarga } from '@/lib/fechas-es';`.
- Quita el renglón 19 (`const diaYNumero = …`).
- Renglones 22-25, antes:
```ts
/** "2026-12-02" → "miércoles 2 de diciembre". */
export function diaLargo(date: string): string {
  return `${DIAS[weekdayOf(date)]} ${diaMesLargo(date)}`;
}
```
después:
```ts
/** "2026-12-02" → "miércoles 2 de diciembre". */
export const diaLargo = fechaLarga;
```
- Renglón 29 (en `rangoTexto`), antes: ``  return mes(from) === mes(to) ? `del ${diaYNumero(from)} al ${diaLargo(to)}` : `del ${diaLargo(from)} al ${diaLargo(to)}`;`` · después:
```ts
  return mes(from) === mes(to) ? `del ${diaConNumero(from)} al ${diaLargo(to)}` : `del ${diaLargo(from)} al ${diaLargo(to)}`;
```
  (`weekdayOf` y `diaMesLargo` siguen en uso en el resto del archivo.)

**3l. `src/lib/alumna/cambio-vista.ts`.**
- Renglones 1-2, antes: `import { addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';` / `import { DIAS } from './fechas';` · después:
```ts
import { addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import { diaConNumero } from '@/lib/fechas-es';
import { DIAS } from './fechas';
```
- Quita los renglones 17-18 (`/** "2026-12-02" → "miércoles 2". */` y `const diaLargo = …`).
- Renglón 28, antes: ``  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${diaLargo(c.date)}`;`` · después:
```ts
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${diaConNumero(c.date)}`;
```

**3m. `src/lib/alumna/mis-clases-textos.ts`.**
- Renglón 4, antes: `import { DIAS, DIAS_TITULO, MESES } from './fechas';` · después:
```ts
import { diaConNumero, diaDeMes, fechaLarga } from '@/lib/fechas-es';
import { DIAS_TITULO } from './fechas';
```
  (el de `fechas-es` va con los `@/lib/…`, antes de `import type { Pausa } from './congelar';`. `DIAS` ya no se usa aquí: sus dos usos, 121 y 188, pasan abajo; `weekdayOf` se queda, lo usa el 184.)
- Renglón 121, quita: ``const diaYNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;`` y en sus cinco usos (renglones 100, 129, 301, 315 y 320) `diaYNumero(` → `diaConNumero(` (lo demás de cada renglón igual).
- Renglones 141-144, antes:
```ts
/** "2026-08-20" → "20 de agosto". */
export function diaMesLargo(date: string): string {
  return `${Number(date.slice(8))} de ${MESES[Number(date.slice(5, 7)) - 1]}`;
}
```
después:
```ts
/** "2026-08-20" → "20 de agosto". */
export const diaMesLargo = diaDeMes;
```
  (`calendario-pausa.ts:5` y `camino-vista.ts:4` lo siguen importando con su nombre. Ojo: `diaMesLargo` se usa en `rangoCorto` (renglón 192) y en otros renglones de este archivo, todos dentro de funciones: la `const` ya está lista cuando se llaman.)
- Renglón 188, antes: ``const diaLargo = (date: string) => `${DIAS[weekdayOf(date)]} ${diaMesLargo(date)}`;`` · después: `const diaLargo = fechaLarga;` (es la misma cadena que `calendario-pausa.ts` `diaLargo`, que la prueba ya compara; sus usos 226, 277 y 282 siguen igual).

**3n. `src/lib/equipo/horario.ts`, renglón 45.** Antes: `export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;` · después:
```ts
export { DIAS };
```
y agrega a los `import` (orden de ruta, después de `@/lib/booking/core`): `import { DIAS } from '@/lib/fechas-es';`. (El archivo lo usa en 3 renglones más y `lib/team/lo-que-da.ts:6` lo importa de aquí.)

**3ñ. `src/lib/settings/hours.ts`, renglones 11-12.** Antes:
```ts
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;
export const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
```
después:
```ts
export const DAYS = DIAS_TITULO;
export const DAYS_SHORT = DIAS_ABREV;
```
y en el renglón 1 del archivo (no tiene `import` hoy) agrega `import { DIAS_ABREV, DIAS_TITULO } from '@/lib/fechas-es';` seguido de un renglón en blanco. (`DAYS` deja de ser una tupla `as const` y pasa a `string[]`, como el `DIAS_TITULO` de la alumna: medido en 24bac33d, nadie usa su tipo literal (`git grep -n "typeof DAYS" -- src tests` da nada); sus usos (`hours.ts:62-63,87`, `estudio/hours-dialog.tsx:133,219,260,262`) solo leen el texto. Si `tsc` marca algo, esta parte (solo `DAYS`) se queda, con su motivo.)

**3o. `src/app/panel/ajustes/horario/logica.ts`, renglones 14-15.** Antes:
```ts
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
```
después:
```ts
export const DIAS = DIAS_TITULO;
export const DIAS_CORTOS = DIAS_ABREV;
```
(conservan su nombre: los usan el archivo, `hoja-turno.tsx` y `vista-horario.tsx`; `DIAS` pasa a `string[]` como en 3ñ, sin uso de su tipo literal; si `tsc` marca algo, solo `DIAS` se queda, con su motivo) y agrega `import { DIAS_ABREV, DIAS_TITULO } from '@/lib/fechas-es';` después del renglón 5 (`import type { … } from '@/lib/equipo/horario';`).

**3p. `src/lib/avisos/bandeja-vista.ts`, renglón 4.** Quita `const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];` y agrega después del renglón 2: `import { DIAS_ABREV as DIAS_CORTOS } from '@/lib/fechas-es';` (el archivo sigue diciendo `DIAS_CORTOS`).

**3q. La hora, una sola (`src/lib/dates.ts` y `src/lib/booking/time.ts`).** `timeLabel` pasa a `dates.ts` (del que `time.ts` ya depende) y `time.ts` la reexporta, como ya hace con `laOLas`.
- `src/lib/dates.ts`, renglones 57-61, antes:
```ts
/** "3:20 PM" (hora de Cancún): como el resto del panel (`booking/time.ts`, `timeLabel`) y los dibujos de Personas («hoy, 7:40 AM»). */
function timeAmPm(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
```
después:
```ts
/** "07:00" → "7:00 AM". Vive aquí para que este archivo la use («Hoy, 3:20 PM» de Personas) sin ciclo; `booking/time.ts` la vuelve a exportar. */
export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
```
- `src/lib/dates.ts`, renglones 84-85: `timeAmPm(` → `timeLabel(` (dos veces; lo demás igual).
- `src/lib/booking/time.ts`, renglón 1, antes: `import { STUDIO_TZ, laOLas } from '@/lib/dates';` · después: `import { STUDIO_TZ, laOLas, timeLabel } from '@/lib/dates';`
- `src/lib/booking/time.ts`, renglones 72-76, antes:
```ts
/** "07:00" → "7:00 AM". */
export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
```
después:
```ts
/** "07:00" → "7:00 AM". Vive en `src/lib/dates.ts` (que también la usa); se exporta aquí para que nadie cambie su `import`. */
export { timeLabel };
```
- `src/lib/booking/time.ts`, renglón 83: se queda `export { laOLas };` como está.

**3r. «miércoles 2» en la alumna y en `panel/reservar.ts`** (las nueve copias son `${DIAS[weekdayOf(d)]} ${Number(d.slice(8))}`, la misma cadena que `diaConNumero`; la prueba lo demuestra con `viejas.diaConNumeroSlice8`). Las de `mis-clases-textos.ts` ya van en 3m.
- `src/lib/alumna/clase.ts`: renglón 9, quita `weekdayOf` del `import` de `@/lib/booking/time` (solo lo usaba el 101); renglón 13, `import { DIAS, laOLas } from './fechas';` → `import { laOLas } from './fechas';`; después del renglón 10 (`@/lib/errors`) agrega `import { diaConNumero } from '@/lib/fechas-es';`. Renglón 101, antes: ``const diaCorto = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;`` · después: `const diaCorto = diaConNumero;` (sus cinco usos, 171-202, siguen igual).
- `src/lib/alumna/espera-textos.ts`: renglón 6, `import { laHora, timeLabel, weekdayOf } from '@/lib/booking/time';` → `import { laHora, timeLabel } from '@/lib/booking/time';` seguido de `import { diaConNumero } from '@/lib/fechas-es';`; quita el renglón 7 (`import { DIAS } from './fechas';`). Renglón 229, antes: ``  return date === today ? 'de hoy' : `del ${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;`` · después: ``  return date === today ? 'de hoy' : `del ${diaConNumero(date)}`;``
- `src/lib/alumna/mis-clases-vista.ts`: renglón 5, `import { DIAS, DIAS_TITULO } from './fechas';` → `import { DIAS_TITULO } from './fechas';` (`weekdayOf` se queda: lo usan el 22 y el 34); después del renglón 3 (`@/lib/booking/time`) agrega `import { diaConNumero } from '@/lib/fechas-es';`. Y:
  - Renglón 19: ``  const dia = `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;`` → `  const dia = diaConNumero(date);`
  - Renglón 209: ``  return `Empieza el ${faltan <= 14 ? `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}` : dayMonth(date)}`;`` → ``  return `Empieza el ${faltan <= 14 ? diaConNumero(date) : dayMonth(date)}`;``
  - Renglón 214: ``… : `Vence el ${DIAS[weekdayOf(p.expiresOn)]} ${Number(p.expiresOn.slice(8))}`;`` → ``… : `Vence el ${diaConNumero(p.expiresOn)}`;`` (la primera mitad del renglón igual)
  - Renglón 299: ``const desdeTexto = (date: string, today: string) => `${date === addDays(today, 1) ? 'mañana, ' : 'el '}${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;`` → ``const desdeTexto = (date: string, today: string) => `${date === addDays(today, 1) ? 'mañana, ' : 'el '}${diaConNumero(date)}`;``
- `src/components/alumna/congelar/pausa-estado.tsx`: quita el renglón 14 (`import { DIAS } from '@/lib/alumna/fechas';`) y cambia el 17 (`import { weekdayOf } from '@/lib/booking/time';`, solo lo usaba el 28) por `import { diaConNumero } from '@/lib/fechas-es';`. Renglón 28, antes: ``const claseDel = (date: string) => `Tu clase del ${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;`` · después: ``const claseDel = (date: string) => `Tu clase del ${diaConNumero(date)}`;``
- `src/lib/alumna/camino-vista.ts:35` (no venía en la revisión; sale en la misma búsqueda y es `fechaLarga` letra por letra, la que la prueba ya compara): después del renglón 1 agrega `import { fechaLarga } from '@/lib/fechas-es';` (`DIAS`, `weekdayOf` y `diaMesLargo` se quedan: los usan el 90 y el 36). Antes: ``  if (tomadas === 1) return `Tu primera clase fue el ${DIAS[weekdayOf(desde)]} ${diaMesLargo(desde)}${otroAnio}.`;`` · después: ``  if (tomadas === 1) return `Tu primera clase fue el ${fechaLarga(desde)}${otroAnio}.`;``
- `src/lib/panel/reservar.ts`: después del renglón 3 (`@/lib/equipo/dia`) agrega `import { diaConNumero } from '@/lib/fechas-es';` (`DIAS` y `weekdayOf` se quedan: los usan el 95 y el 96). Renglón 162, antes: ``  const dia = g.dia === hoy ? 'hoy' : `el ${DIAS[weekdayOf(g.dia)]} ${Number(g.dia.slice(8))}`;`` · después: ``  const dia = g.dia === hoy ? 'hoy' : `el ${diaConNumero(g.dia)}`;``

- [ ] **Paso 4: pruebas en verde.** `P test tests/fechas-es.test.ts tests/alumna-fechas.test.ts tests/inicio-fechas.test.ts tests/alumnas-devolver.test.ts tests/clases-dia.test.ts tests/booking-time.test.ts tests/dates.test.ts tests/alumna-mis-clases-textos.test.ts`. Esperado: todas PASAN, sin tocar ninguna prueba vieja.

- [ ] **Paso 5: comprobaciones.**
  - `P exec tsc --noEmit -p .` y `P lint`: limpios.
  - `P test`: completo en verde (las fechas se usan en muchas pruebas de textos).
  - Que no quede copia:
    - `git grep -n "'enero', 'febrero'" -- src` → un solo renglón: `src/lib/fechas-es.ts`.
    - `git grep -n "'lunes', 'martes'" -- src` → un solo renglón: `src/lib/fechas-es.ts`.
    - `git grep -n "'domingo', 'lunes'" -- src` → nada.
    - `git grep -n "'Lun', 'Mar'" -- src` → dos renglones: `src/lib/fechas-es.ts` y `src/lib/booking/time.ts:6` (se queda, por el ciclo).
    - `git grep -n "h < 12 ? 'AM' : 'PM'" -- src/lib/dates.ts src/lib/booking/time.ts` → un solo renglón, en `src/lib/dates.ts`. (Los de `panel/clases/dia.ts:40` y `hoy-en-entrar.ts` arman otra cosa: «8 AM» sin minutos y el reloj partido; no son `timeLabel`.)
    - `git grep -n "timeAmPm\|MESES_LARGOS\|DIAS_LARGOS\|diaYNumero" -- src` → nada.
    - `git grep -n "'Lunes', 'Martes'" -- src` → nada (`DIAS_TITULO` se calcula).
    - `git grep -n 'DIAS\[weekdayOf(' -- src` → siete renglones, los que se quedan: `src/lib/fechas-es.ts` (`nombreDelDia`), `src/app/panel/ajustes/horario/logica.ts:209`, `src/components/alumna/horario/horario-view.tsx:263`, `src/components/alumna/horario/week-grid.tsx:361`, `src/lib/alumna/cambio-vista.ts:14`, `src/lib/alumna/camino-vista.ts:90` y `src/lib/panel/clases/dia.ts:40`.

- [ ] **Paso 6: commit.**
```
git add src/lib/fechas-es.ts src/lib/alumna/fechas.ts src/lib/equipo/inicio/fechas.ts src/lib/panel/alumnas/devolver.ts src/lib/panel/alumnas/ficha.ts src/lib/panel/alumnas/secciones.ts src/lib/panel/clases/dia.ts src/lib/panel/clases/semana.ts src/lib/panel/hoy-en-entrar.ts src/lib/booking/notices.ts src/lib/alumna/calendario-pausa.ts src/lib/alumna/cambio-vista.ts src/lib/alumna/mis-clases-textos.ts src/lib/equipo/horario.ts src/lib/settings/hours.ts src/app/panel/ajustes/horario/logica.ts src/lib/avisos/bandeja-vista.ts src/lib/dates.ts src/lib/booking/time.ts src/lib/alumna/clase.ts src/lib/alumna/espera-textos.ts src/lib/alumna/mis-clases-vista.ts src/lib/alumna/camino-vista.ts src/components/alumna/congelar/pausa-estado.tsx src/lib/panel/reservar.ts tests/fechas-es.test.ts
git commit -m "Base compartida, paso 6: meses, días y fechas en palabras en un solo lugar (fechas-es.ts) para el panel y la alumna, y la hora en timeLabel, sin cambiar ningún texto"
```

- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas en los dos lados). Si sale una foto distinta en las de arriba, la tarea se aparta y se pregunta al usuario; no se acepta la foto.

---

### Tarea 2 · Plural, «a, b y c», primera letra e inicial, en `lib/text.ts`

**Depende de:** la tarea 1 (tocan los mismos archivos: `devolver.ts`, `dia.ts`, `semana.ts`, `calendario-pausa.ts`, `mis-clases-textos.ts`, `alumna/fechas.ts`, `ajustes/horario/logica.ts`, `clase.ts`, `camino-vista.ts`, y `fechas-es.ts`, que crea la 1; va en fila; los renglones de esta tarea son de 24bac33d: tras la 1 se ubican con `grep -n`, manda el contenido) · **Turno:** código Opus high; revisión Opus high aparte · **Worktree del agente:** (lo pone la sesión)

Lo verificado en 24bac33d: `plural` está 3 veces con la misma salida (`${n} ${n === 1 ? una : varias}`; `cuenta` de `semana.ts` da `1 uno` con 1, que es lo mismo); «a, b y c» está 2 veces fuera de `joinEs` y las dos dan lo mismo que `joinEs` con 0, 1 o más; la primera letra en mayúscula con `charAt(0).toUpperCase()` + `slice(1)` está 9 veces como función y 8 en línea; la inicial del panel `s.trim().charAt(0).toUpperCase()` está en las cuatro piezas de esta tarea (y cinco más que cambia la tarea 6). Las que dicen `mis-clases-textos.ts:12`, `buscador-destinos.ts:36` y `avisos/elegir.tsx:28` en el inventario son `toLowerCase` (minúscula), no mayúscula: no son de esta tarea.

**Archivos:**
- Modificar: `src/lib/text.ts` (al final)
- `plural`: `src/lib/alumna/clase.ts:82` · `src/lib/equipo/inicio/textos.ts:9` · `src/lib/panel/clases/semana.ts:18,20` (y los usos de `cuenta`)
- «a, b y c»: `src/lib/panel/clases/dia.ts:34-35` · `src/app/panel/usuarios/puestos/logica.ts:27-31`
- `capitalizar` (funciones): `src/app/panel/ajustes/horario/logica.ts:82` (usos 164-173) · `src/app/panel/ajustes/reformers/logica.ts:24` · `src/app/panel/clases/tira-horas.tsx:10` (uso 95) · `src/lib/panel/clases/dia.ts:13` · `src/lib/equipo/historial.ts:58` · `src/components/publish/history-list.tsx:21` (uso 64) · `src/lib/publish/diff.ts:70` (usos 151, 188) · `src/lib/alumna/calendario-pausa.ts:38` · `src/lib/alumna/fechas.ts:41` y `src/lib/fechas-es.ts` (`DIAS_TITULO`, que era `alumna/fechas.ts:32`; lo mudó la tarea 1) · `src/lib/alumna/horario.ts:78` · `src/lib/alumna/mis-clases-textos.ts:196`
- `capitalizar` (en línea): `src/lib/panel/alumnas/devolver.ts` (`fechaDelBoleto`, de la tarea 1) · `src/lib/permissions/describe.ts:122-123` · `src/app/panel/inicio/te-esperan-textos.ts:29` · `src/components/alumna/horario/fecha-columna.tsx:14` · `src/components/alumna/horario/horario-view.tsx:253` · `src/lib/alumna/camino-vista.ts:79` · `src/lib/alumna/mis-clases-textos.ts:176,178`
- `inicial`: `src/components/kit/avatar.tsx:14` · `src/components/shell/person-avatar.tsx:28` · `src/components/kit/arch-portrait.tsx:18,26-27` · `src/components/panel/figura-lugares.tsx:109`
- Prueba: `tests/text.test.ts` (nueva)

**Fotos que podrían cambiar si algo sale mal:** panel: «Hoy hay 3 clases» y «Tu semana · N clases» del Inicio (`capturas-panel-inicio.spec.ts:18-20`, `capturas-inicio.spec.ts`), la semana «1 faltó» (`capturas-clases-semana.spec.ts`), «También se abre el …» (`capturas-clases-dias.spec.ts`), «Va a ver N partes del panel» (`capturas-puesto.spec.ts`, `capturas-ajustes-permisos-puestos.spec.ts`), los avisos de Ajustes › Horario (`capturas-ajustes-horario.spec.ts`), los reformers (`capturas-ajustes-reformers.spec.ts`), la tira de horas al mover (`capturas-clases-mover.spec.ts`), el historial (`capturas-alumnas-ficha.spec.ts`), «Diciembre 2026» (`capturas-clases-dia.spec.ts`), la inicial en avatares y retratos (`capturas-panel.spec.ts`, `capturas-ajustes-persona.spec.ts`, `capturas-ajustes-agregar-persona.spec.ts`), la figura de lugares (`capturas-piezas-lugares.spec.ts`, `capturas-clases-reservar.spec.ts`), la página publicada (historial de publicaciones, `capturas-panel.spec.ts`). Alumna: «Llega 10 minutos antes.» (`capturas.alumna.ts`), el horario y sus títulos (`capturas-paginas.alumna.ts`), congelar y Mis clases (`capturas-2d.alumna.ts`), Tu camino (`capturas-2d.alumna.ts`). Esperado: ninguna.

**Se queda, con motivo:**
- Iniciales de la alumna: `src/components/alumna/side-menu.tsx:37`, `src/app/alumna/(app)/cuenta/page.tsx:46`, `src/components/alumna/coach-avatar.tsx:21`: distinta salida que `inicial` (sin `trim`, o con espacio, emoji o minúscula).
- `src/app/alumna/(app)/cuenta/datos/hoja-dato.tsx:115` `m[0].toUpperCase() + m.slice(1)`: con cadena vacía `m[0]` truena y `charAt(0)` no; no es la misma función para toda entrada.
- `src/lib/puestos/nombres.ts:52` `toLocaleUpperCase('es-MX')`: otra función.
- `src/lib/alumna/mis-clases-textos.ts:12` `lower`, `src/lib/panel/buscador-destinos.ts:36`, `src/app/alumna/(app)/avisos/elegir.tsx:28` (y `src/lib/equipo/historial.ts:59`) `minuscula`: son la primera letra en minúscula; no hay nombre fijado en el plan (ver «Nombres que propongo cambiar»).
- `src/lib/alumna/horario.ts:91` `cap(DOW[w].toLowerCase())` y `src/lib/panel/clases/dia.ts:93` `mayuscula(DIAS_CORTOS[…].toLowerCase())`: se cambia solo el nombre de la función a `capitalizar`; la expresión se queda.
- Las iniciales de `boleto-clase.tsx`, `elegir.tsx`, `vista-clase.tsx`, `vista-dia.tsx` y `vista-semana.tsx`: las cambia la tarea 6.

- [ ] **Paso 1: la prueba que falla.** Crea `tests/text.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { juntar as juntarPuestos } from '@/app/panel/usuarios/puestos/logica';
import { plural as pluralInicio } from '@/lib/equipo/inicio/textos';
import { juntar } from '@/lib/panel/clases/dia';
import { capitalizar, inicial, joinEs, plural } from '@/lib/text';

// Copias de 24bac33d.
const viejas = {
  plural: (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`, // alumna/clase.ts:82, equipo/inicio/textos.ts:9
  cuenta: (k: number, uno: string, varios: string) => (k === 1 ? `1 ${uno}` : `${k} ${varios}`), // panel/clases/semana.ts:18
  juntar: (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`), // panel/clases/dia.ts:35
  juntarPuestos: (partes: readonly string[]) => (partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`), // usuarios/puestos/logica.ts:29-31
  mayuscula: (s: string) => s.charAt(0).toUpperCase() + s.slice(1), // las 9 funciones y las 8 en línea
  inicial: (s: string) => s.trim().charAt(0).toUpperCase(), // kit/avatar.tsx:14, shell/person-avatar.tsx:28, kit/arch-portrait.tsx:18, panel/figura-lugares.tsx:109
};

const PALABRAS = ['', ' ', '  ana', 'ana', 'Ana', 'élite', 'ñandú', 'über', '1 clase', '¿Abrir?', 'ß', 'ǆ', '😀 hola', 'a', 'junto al ventanal', ' trailing '];
const LISTAS: string[][] = [[], ['a'], ['a', 'b'], ['a', 'b', 'c'], ['Inicio', 'Clases', 'Alumnas', 'Cuenta'], ['', ''], ['x', '']];

describe('lo común de los textos (lib/text.ts)', () => {
  it('plural: «1 clase», «0 clases», «3 clases», igual que sus tres copias', () => {
    for (let n = -3; n <= 250; n++) {
      expect(plural(n, 'clase', 'clases')).toBe(viejas.plural(n, 'clase', 'clases'));
      expect(plural(n, 'faltó', 'faltaron')).toBe(viejas.cuenta(n, 'faltó', 'faltaron'));
      expect(pluralInicio(n, 'alumna', 'alumnas')).toBe(viejas.plural(n, 'alumna', 'alumnas'));
    }
    expect(plural(1, 'clase', 'clases')).toBe('1 clase');
  });
  it('«a, b y c»: juntar del panel y de puestos son joinEs', () => {
    for (const xs of LISTAS) {
      expect(joinEs(xs)).toBe(viejas.juntar(xs));
      expect(joinEs(xs)).toBe(viejas.juntarPuestos(xs));
      expect(juntar(xs)).toBe(viejas.juntar(xs));
      expect(juntarPuestos(xs)).toBe(viejas.juntarPuestos(xs));
    }
  });
  it('capitalizar: solo la primera letra, el resto igual', () => {
    for (const s of PALABRAS) expect(capitalizar(s)).toBe(viejas.mayuscula(s));
    expect(capitalizar('diciembre')).toBe('Diciembre');
  });
  it('inicial: sin espacios y en mayúscula, la del panel', () => {
    for (const s of PALABRAS) expect(inicial(s)).toBe(viejas.inicial(s));
    expect(inicial('  camila')).toBe('C');
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.** `P test tests/text.test.ts`. Esperado: FALLA, `plural`, `capitalizar` e `inicial` no existen en `@/lib/text` (`TypeError: … is not a function`).

- [ ] **Paso 3: el código.**

**3a. Al final de `src/lib/text.ts`:**
```ts

/** «1 clase», «3 clases», «0 clases»: el número y la palabra que le toca. */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

/** «diciembre» → «Diciembre»: solo la primera letra en mayúscula; lo demás se queda como está. */
export const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «  camila» → «C»: la letra que va en la foto sin foto o en el círculo, en el panel. */
export const inicial = (s: string) => s.trim().charAt(0).toUpperCase();
```

**3b. `plural`.**
- `src/lib/alumna/clase.ts`: quita el renglón 82 (`const plural = (n: number, one: string, many: string) => …;`) y agrega a los `import` (orden de ruta, con los `@/lib/…`): `import { plural } from '@/lib/text';`.
- `src/lib/equipo/inicio/textos.ts`, renglón 9, antes: ``export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;`` · después:
```ts
export { plural };
```
  y agrega `import { plural } from '@/lib/text';` después del renglón 3. (`clases-hoy.tsx:14` y `te-esperan-textos.ts:7` lo siguen importando de aquí.)
- `src/lib/panel/clases/semana.ts`: quita el renglón 18 (`const cuenta = …`), cambia `cuenta(` por `plural(` en el resto del archivo (4 usos: renglón 20 en `faltas` y los tres que dé `grep -n "cuenta(" src/lib/panel/clases/semana.ts`), y agrega `import { plural } from '@/lib/text';` después del `import` de `@/lib/fechas-es`.

**3c. «a, b y c».**
- `src/lib/panel/clases/dia.ts`, renglones 34-35, antes:
```ts
/** «a», «a y b», «a, b y c». */
export const juntar = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
```
después:
```ts
/** «a», «a y b», «a, b y c» (`joinEs`). Con este nombre lo usan `abrir-ya.ts` y sus pruebas. */
export { joinEs as juntar } from '@/lib/text';
```
- `src/app/panel/usuarios/puestos/logica.ts`, renglones 27-31, antes:
```ts
/** «Inicio», «Inicio y Cuenta», «Inicio, Clases y Cuenta». */
export function juntar(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}
```
después:
```ts
/** «Inicio», «Inicio y Cuenta», «Inicio, Clases y Cuenta» (`joinEs`). */
export { juntar };
```
  y agrega a los `import`: `import { joinEs as juntar } from '@/lib/text';` (el archivo lo usa en el renglón 38).

**3d. `capitalizar`, donde había una función.** En cada archivo: quita la función, agrega el `import` y cambia el nombre en sus usos (nada más cambia en esos renglones).

| Archivo | Quita | `import` | Usos |
|---|---|---|---|
| `src/app/panel/ajustes/horario/logica.ts` | renglón 82 `const mayuscula = …` | renglón 6 `import { joinEs } from '@/lib/text';` → `import { capitalizar, joinEs } from '@/lib/text';` | `mayuscula(` → `capitalizar(` en 164, 165, 172, 173 |
| `src/app/panel/clases/tira-horas.tsx` | renglón 10 `const conMayuscula = …` | `import { capitalizar } from '@/lib/text';` | renglón 95 `conMayuscula(porque)` → `capitalizar(porque)` |
| `src/lib/panel/clases/dia.ts` | renglón 13 `const mayuscula = …` | `import { capitalizar } from '@/lib/text';` | `mayuscula(` → `capitalizar(` en 28 (`mesDe`), 40 (`nombreDeClase`), 93 (`diaCorto`) |
| `src/lib/equipo/historial.ts` | renglón 58 `const mayuscula = …` (el 59, `minuscula`, se queda) | `import { capitalizar } from '@/lib/text';` | `mayuscula(` → `capitalizar(` en 191 y 194 |
| `src/components/publish/history-list.tsx` | renglón 21 `const capital = …` | `import { capitalizar } from '@/lib/text';` | renglón 64 `capital(r.when)` → `capitalizar(r.when)` |
| `src/lib/publish/diff.ts` | renglón 70 `const capitalize = …` | `import { capitalizar } from '@/lib/text';` | `capitalize(` → `capitalizar(` en 151 y 188 |
| `src/lib/alumna/horario.ts` | renglón 78 `const cap = …` | `import { capitalizar } from '@/lib/text';` | `cap(` → `capitalizar(` en 90-95 (siete usos) |
| `src/lib/alumna/fechas.ts` | renglón 41 `const cap = …` | `import { capitalizar } from '@/lib/text';` | renglón 55 `cap(` → `capitalizar(` (dos usos). (El renglón 32, `DIAS_TITULO`, ya no está aquí: la tarea 1 lo mudó a `fechas-es.ts`; va en el renglón siguiente.) |
| `src/lib/fechas-es.ts` (lo crea la tarea 1) | — | `import { capitalizar } from '@/lib/text';` (`text.ts` no importa nada: no hay ciclo) | `DIAS_TITULO`: `DIAS.map((d) => d.charAt(0).toUpperCase() + d.slice(1))` → `DIAS.map((d) => capitalizar(d))` |
| `src/lib/alumna/mis-clases-textos.ts` | renglón 196 `const mayuscula = …` | `import { capitalizar } from '@/lib/text';` | renglón 199 `mayuscula(rangoCorto(from, to))` → `capitalizar(rangoCorto(from, to))` |

Los dos que se exportan y se importan de fuera se quedan con su nombre:
- `src/app/panel/ajustes/reformers/logica.ts`, renglón 24, antes: `export const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);` · después: `export { conMayuscula };` y agrega `import { capitalizar as conMayuscula } from '@/lib/text';` a los `import` (lo usa el renglón 33 y `tests/ajustes-reformers.test.ts:8`).
- `src/lib/alumna/calendario-pausa.ts`, renglón 38, antes: `export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);` · después:
```ts
export { capitalizar as mayuscula } from '@/lib/text';
```
  (lo importa `components/alumna/congelar/pausa-estado.tsx:12`; dentro del archivo no se usa.)

**3e. `capitalizar`, donde estaba en línea** (`x.charAt(0).toUpperCase()` + `x.slice(1)`, la misma operación). Agrega `import { capitalizar } from '@/lib/text';` en cada archivo (en `describe.ts`, al `import { joinEs }` del renglón 3; en `mis-clases-textos.ts` ya quedó en 3d):
- `src/lib/panel/alumnas/devolver.ts` (`fechaDelBoleto` de la tarea 1), antes:
```ts
export function fechaDelBoleto(fecha: string): string {
  const larga = fechaLarga(fecha);
  return larga.charAt(0).toUpperCase() + larga.slice(1);
}
```
  después:
```ts
export const fechaDelBoleto = (fecha: string) => capitalizar(fechaLarga(fecha));
```
- `src/lib/permissions/describe.ts:123`, antes: `  return text.charAt(0).toUpperCase() + text.slice(1);` · después: `  return capitalizar(text);`
- `src/app/panel/inicio/te-esperan-textos.ts:29`, antes: ``  return `${dias.charAt(0).toUpperCase()}${dias.slice(1)}${reason === 'viaje' ? ', por viaje' : ''}`;`` · después:
```ts
  return `${capitalizar(dias)}${reason === 'viaje' ? ', por viaje' : ''}`;
```
- `src/components/alumna/horario/fecha-columna.tsx:14`, antes: ``  return `${dow.charAt(0).toUpperCase()}${dow.slice(1)} ${day.day} de ${MESES[Number(day.date.slice(5, 7)) - 1]}`;`` · después:
```ts
  return `${capitalizar(dow)} ${day.day} de ${MESES[Number(day.date.slice(5, 7)) - 1]}`;
```
- `src/components/alumna/horario/horario-view.tsx:253`, antes: ``    const mes = `${MESES[m - 1].charAt(0).toUpperCase()}${MESES[m - 1].slice(1)} ${y}`;`` · después:
```ts
    const mes = `${capitalizar(MESES[m - 1])} ${y}`;
```
- `src/lib/alumna/camino-vista.ts:79`, antes: ``      const titulo = nombre.charAt(0).toUpperCase() + nombre.slice(1) + (anio(month) === anio(today) ? '' : ` ${anio(month)}`);`` · después:
```ts
      const titulo = capitalizar(nombre) + (anio(month) === anio(today) ? '' : ` ${anio(month)}`);
```
- `src/lib/alumna/mis-clases-textos.ts:176`, antes: ``body: `${frase.charAt(0).toUpperCase()}${frase.slice(1)} Gracias por hacerlo aquí.` `` · después: ``body: `${capitalizar(frase)} Gracias por hacerlo aquí.` ``
- `src/lib/alumna/mis-clases-textos.ts:178`, antes: ``  const frase = desde ? `Desde ${desde}, ${veces}.` : `${veces.charAt(0).toUpperCase()}${veces.slice(1)}.`;`` · después:
```ts
  const frase = desde ? `Desde ${desde}, ${veces}.` : `${capitalizar(veces)}.`;
```

**3f. `inicial`** (las cuatro de esta tarea). Agrega `import { inicial } from '@/lib/text';` en cada una, después de `import { cn } from '@/lib/utils';` (orden de ruta: `@/lib/text` va antes de `@/lib/utils`).
- `src/components/kit/avatar.tsx:14`, antes: `      {name.trim().charAt(0).toUpperCase()}` · después: `      {inicial(name)}`
- `src/components/shell/person-avatar.tsx:28`, antes: `      {person.name.trim().charAt(0).toUpperCase()}` · después: `      {inicial(person.name)}`
- `src/components/kit/arch-portrait.tsx`: la variable local se llamaba `inicial`, como la función: pasa a `letra`.
  - Renglón 18, antes: `  const inicial = nombre?.trim().charAt(0).toUpperCase();` · después: `  const letra = nombre ? inicial(nombre) : undefined;` (con `''`, `'  '` o sin nombre, las dos dan algo vacío y se pinta el ícono, igual que hoy).
  - Renglón 26: `{inicial ? (` → `{letra ? (`
  - Renglón 27: `…>{inicial}</b>` → `…>{letra}</b>` (lo demás del renglón igual).
- `src/components/panel/figura-lugares.tsx:109`: quita `const inicial = (s: string) => s.trim().charAt(0).toUpperCase();` (el renglón 144 la sigue usando, ya importada).

- [ ] **Paso 4: pruebas en verde.** `P test tests/text.test.ts tests/fechas-es.test.ts tests/ajustes-reformers.test.ts tests/clases-dia.test.ts tests/alumnas-devolver.test.ts tests/alumna-mis-clases-textos.test.ts tests/equipo-textos.test.ts tests/alumna-fechas.test.ts`. Esperado: PASAN.

- [ ] **Paso 5: comprobaciones.**
  - `P exec tsc --noEmit -p .`, `P lint`, `P test` (completo): limpios.
  - Que no quede copia:
    - `git grep -n "charAt(0).toUpperCase() + .*slice(1)" -- src` → un solo renglón: `src/lib/text.ts`.
    - `git grep -n 'charAt(0).toUpperCase()}' -- src` → nada (las que estaban en línea dentro de una plantilla).
    - `git grep -n "charAt(0).toUpperCase()" -- src` → `src/lib/text.ts` (dos: `capitalizar` e `inicial`), los seis de la tarea 6 y los que se quedan con motivo (ninguno más).
    - `git grep -n "n === 1 ? \|k === 1 ? \`1 " -- src/lib/alumna/clase.ts src/lib/equipo/inicio/textos.ts src/lib/panel/clases/semana.ts` → nada.
    - `git grep -n "slice(0, -1).join(', ')" -- src` → un solo renglón: `src/lib/text.ts`.
    - `git grep -n "trim().charAt(0).toUpperCase()" -- src` → `src/lib/text.ts` y solo los de la tarea 6: `components/panel/boleto-clase.tsx:79`, `app/panel/clases/elegir.tsx:109`, `vista-clase.tsx:206`, `vista-clase.tsx:549`, `vista-dia.tsx:367`, `vista-semana.tsx:494`.

- [ ] **Paso 6: commit.**
```
git add src/lib/text.ts src/lib/fechas-es.ts src/lib/alumna/clase.ts src/lib/equipo/inicio/textos.ts src/lib/panel/clases/semana.ts src/lib/panel/clases/dia.ts src/app/panel/usuarios/puestos/logica.ts src/app/panel/ajustes/horario/logica.ts src/app/panel/ajustes/reformers/logica.ts src/app/panel/clases/tira-horas.tsx src/lib/equipo/historial.ts src/components/publish/history-list.tsx src/lib/publish/diff.ts src/lib/alumna/calendario-pausa.ts src/lib/alumna/fechas.ts src/lib/alumna/horario.ts src/lib/alumna/mis-clases-textos.ts src/lib/panel/alumnas/devolver.ts src/lib/permissions/describe.ts src/app/panel/inicio/te-esperan-textos.ts src/components/alumna/horario/fecha-columna.tsx src/components/alumna/horario/horario-view.tsx src/lib/alumna/camino-vista.ts src/components/kit/avatar.tsx src/components/shell/person-avatar.tsx src/components/kit/arch-portrait.tsx src/components/panel/figura-lugares.tsx tests/text.test.ts
git commit -m "Base compartida, paso 6: plural, «a, b y c», primera letra en mayúscula e inicial en lib/text.ts, sin cambiar ningún texto"
```

- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas en los dos lados). Si sale una foto distinta en las de arriba, la tarea se aparta y se pregunta al usuario; no se acepta la foto.

---

### Tarea 3 · «Ruta o hija»: las copias que quedan usan `bajoRuta`

**Depende de:** nada (bajoRuta ya está en `src/lib/rutas.ts`) · **Turno:** código Opus high; revisión Opus high aparte · **Worktree del agente:** (lo pone la sesión)

Lo real: seis copias de «`x === base || x.startsWith(base + '/')`» (cinco con esa forma y una negada). Todas comparan solo la ruta (sin `?` ni `#` aparte), igual que `bajoRuta`: con `?` o `#` pegado, la vieja y la nueva dan lo mismo (`'/mis-clases?x'` no es igual a `'/mis-clases'` ni empieza con `'/mis-clases/'`, en las dos). `rutas.ts` no importa nada: se puede usar en el proxy.

**Archivos:**
- Modificar: `src/lib/alumna/host.ts:1` (import), `:60` (se borra `under`), `:97`, `:100`, `:101`, `:105`, `:106`
- Modificar: `src/lib/alumna/menu.ts:46`
- Modificar: `src/lib/alumna/safe-return.ts:1` (import), `:26`
- Modificar: `src/components/alumna/espera/oferta-aviso.tsx:11-12` (import), `:100`
- Modificar: `src/proxy.ts:4` (import), `:26`
- Modificar: `src/lib/notifications/service.ts:6` (import), `:20` (copia negada; no venía en la lista del plan, la encontré con el `git grep`)
- Prueba: Crear `tests/rutas-copias.test.ts`. Ya cubren: `tests/alumna-host.test.ts`, `tests/alumna-proxy.test.ts`, `tests/alumna-menu.test.ts`, `tests/alumna-entry.test.ts`, `tests/rutas.test.ts`, `tests/panel-proxy-sesion.test.ts`, `tests/notifications.test.ts`

**Fotos que podrían cambiar si algo sale mal:** todas las de la alumna pasan por `routeFor` (el proxy); las que dependen de una de estas copias: la barra de abajo en Congelar y Cambiar (`tests/e2e/capturas-2d.alumna.ts:240` y `:326`, `capturas-4c.alumna.ts:374` y `:399`, `capturas-2e-avisos.alumna.ts:176`); el aviso «Se liberó tu lugar» (`capturas-2e.alumna.ts:245-254`, `oferta-aviso-dos`, `oferta-tomando`, `oferta-sin-internet`). Esperado: ninguna.

**Se queda, con motivo:**
- `src/lib/safe-next.ts:6`: acepta además `'/panel?…'` (`startsWith('/panel?')`), porque recibe la dirección con su búsqueda; `bajoRuta('/panel?x', '/panel')` da false. No es la misma regla.
- `src/lib/alumna/host.ts:105`, `path.startsWith('/fotos/')`: no acepta `/fotos` sola; `bajoRuta` sí.
- `src/components/alumna/espera/oferta-aviso.tsx:100`, `pathname.startsWith('/clase/')`: tampoco acepta `/clase` sola. Se queda en el mismo renglón; solo cambia la parte de `/mis-clases`.
- `src/lib/puestos/direccion.ts:34`: pide una hija con algo después de la barra (`length > … + 1`) y nunca la base. Otra regla.
- `src/lib/notifications/service.ts:20` sí entra (`n.href !== '/panel' && !n.href.startsWith('/panel/')` es exactamente `!bajoRuta(n.href, '/panel')`).

- [ ] **Paso 1: la prueba que falla.** Crea `tests/rutas-copias.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { conBarra } from '@/lib/alumna/menu';
import { safeReturn } from '@/lib/alumna/safe-return';
import { bajoRuta } from '@/lib/rutas';

/*
 * Las copias como estaban en 24bac33d, tal cual, de testigo: para cualquier ruta, bajoRuta debe dar lo mismo.
 * host.ts:60, menu.ts:46 y safe-return.ts:26 tenían la misma forma; oferta-aviso.tsx:100 y proxy.ts:26, con la base
 * escrita; service.ts:20, negada.
 */
const underAntes = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);
const misClasesAntes = (pathname: string) => pathname === '/mis-clases' || pathname.startsWith('/mis-clases/');
const panelAntes = (pathname: string) => pathname === '/panel' || pathname.startsWith('/panel/');
const avisoNoValeAntes = (href: string) => href !== '/panel' && !href.startsWith('/panel/');

const BASES = ['/', '/alumna', '/api', '/api/alumna', '/panel', '/congelar', '/mis-clases', '/mis-clases/cambiar', '/entrar', '/_next', '/sw.js', '/manifest.webmanifest', '/sin-conexion'];
const RUTAS = [
  '',
  '/',
  '//',
  '///',
  '/mis-clases',
  '/mis-clases/',
  '/mis-clases/1',
  '/mis-clasesx',
  '/mis-clases-otra',
  '/mis-clases?x=1',
  '/mis-clases/?x=1',
  '/mis-clases#a',
  '/mis-clases/#a',
  '/Mis-Clases',
  '/panel',
  '/panel/',
  '/panel/equipo',
  '/panel?volver=/x',
  '/panel#arriba',
  '/panelx',
  '//panel',
  'panel',
  '/clase/1',
  ...BASES.flatMap((b) => [b, `${b}/`, `${b}/1`, `${b}x`, `${b}?q=1`, `${b}#a`, b.toUpperCase()]),
];

describe('bajoRuta da lo mismo que cada copia que reemplaza', () => {
  it('la forma general (host.ts, menu.ts, safe-return.ts)', () => {
    for (const base of BASES) for (const ruta of RUTAS) expect(bajoRuta(ruta, base), `${ruta} bajo ${base}`).toBe(underAntes(ruta, base));
  });
  it('Mis clases (oferta-aviso.tsx), el panel (proxy.ts) y el aviso que no lleva al panel (service.ts)', () => {
    for (const ruta of RUTAS) {
      expect(bajoRuta(ruta, '/mis-clases'), ruta).toBe(misClasesAntes(ruta));
      expect(bajoRuta(ruta, '/panel'), ruta).toBe(panelAntes(ruta));
      expect(!bajoRuta(ruta, '/panel'), ruta).toBe(avisoNoValeAntes(ruta));
    }
  });
  it('conBarra y safeReturn siguen igual en los bordes', () => {
    expect(conBarra('/congelar')).toBe(false);
    expect(conBarra('/congelar/')).toBe(false);
    expect(conBarra('/congelarx')).toBe(true);
    expect(conBarra('/mis-clases/cambiar/3')).toBe(false);
    expect(conBarra('/mis-clases/cambiarx')).toBe(true);
    expect(conBarra('/mis-clases')).toBe(true);
    expect(safeReturn('/panel')).toBe('/');
    expect(safeReturn('/panel/x?y=1')).toBe('/');
    expect(safeReturn('/panelx?y=1#z')).toBe('/panelx?y=1#z');
    expect(safeReturn('/entrar?volver=/x')).toBe('/');
    expect(safeReturn('/entrarx')).toBe('/entrarx');
    expect(safeReturn('/clase/1?dia=2#lugar')).toBe('/clase/1?dia=2#lugar');
  });
});

/** Los archivos de src (con su ruta con «/»). */
const SRC = fileURLToPath(new URL('../src', import.meta.url));
const ARCHIVOS = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => f.replaceAll('\\', '/'));
const conPatron = (re: RegExp) => ARCHIVOS.filter((f) => readFileSync(join(SRC, f), 'utf8').split('\n').some((l) => re.test(l))).map((f) => `src/${f}`);

describe('no queda otra copia de «la ruta o una hija»', () => {
  it('solo rutas.ts la escribe; safe-next.ts acepta además «?» y es otra regla', () => {
    // El argumento de startsWith tiene que ser la misma base más «/» ('/panel' y '/panel/', o base y `${base}/`): así no
    // entran host.ts:105 ('/api/salud' contra '/fotos/', se queda a propósito), auth.ts:148 ni panel/alumnas/venta.ts:139.
    const forma = /([\w.]+) === (?:'([^']*)' \|\| \1\.startsWith\('\2\/'\)|(\w+) \|\| \1\.startsWith\(`\$\{\3\}\/`\))/;
    const negada = /([\w.]+) !== (?:'([^']*)' && !\1\.startsWith\('\2\/'\)|(\w+) && !\1\.startsWith\(`\$\{\3\}\/`\))/;
    const fuera = new Set(['src/lib/rutas.ts', 'src/lib/safe-next.ts']);
    expect([...conPatron(forma), ...conPatron(negada)].filter((f) => !fuera.has(f))).toEqual([]);
  });
});
```

- [ ] **Paso 2: que falle.** `P test tests/rutas-copias.test.ts`. Esperado: FALLA solo el último `it`, con la lista `src/components/alumna/espera/oferta-aviso.tsx`, `src/lib/alumna/host.ts`, `src/lib/alumna/menu.ts`, `src/lib/alumna/safe-return.ts`, `src/lib/notifications/service.ts`, `src/proxy.ts` (en el orden en que los dé el sistema de archivos; `host.ts` por su renglón 60, `under`). Medido en 24bac33d con estas dos búsquedas: dan esos seis más `src/lib/rutas.ts:4` y `src/lib/safe-next.ts:6`, que la prueba deja fuera; `host.ts:105`, `auth.ts:148` y `panel/alumnas/venta.ts:139` ya no salen. Los tres primeros `it` pasan: prueban que el cambio es seguro.
- [ ] **Paso 3: el código.**
  - `src/lib/alumna/host.ts`, renglón 1 (antes `type Env = …`): agrega arriba `import { bajoRuta } from '@/lib/rutas';` y un renglón en blanco. Borra el renglón 60 (`const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(\`${base}/\`);`). En los renglones 97, 100, 101, 105 y 106 cambia cada `under(` por `bajoRuta(` (mismos argumentos). Quedan:

```ts
  if (bajoRuta(path, '/alumna')) return { kind: 'not-found' };
```
```ts
    if (bajoRuta(path, '/api/alumna') || ALUMNA_ONLY_FILES.has(path)) return { kind: 'not-found' };
    if (bajoRuta(path, '/panel')) return { kind: 'panel' };
```
```ts
  if (path === '/api/salud' || path.startsWith('/fotos/') || bajoRuta(path, '/api/alumna')) return { kind: 'pass' };
  if (bajoRuta(path, '/api') || bajoRuta(path, '/panel')) return { kind: 'not-found' };
```

  - `src/lib/alumna/menu.ts:46` (ya importa `bajoRuta`). Antes: `return !SIN_BARRA.some((base) => pathname === base || pathname.startsWith(\`${base}/\`));` Después:

```ts
  return !SIN_BARRA.some((base) => bajoRuta(pathname, base));
```

  - `src/lib/alumna/safe-return.ts`: arriba de todo, `import { bajoRuta } from '@/lib/rutas';` y un renglón en blanco. Renglón 26 (27 tras el import). Antes: `if (CLOSED.some((c) => u.pathname === c || u.pathname.startsWith(\`${c}/\`))) return '/';` Después:

```ts
  if (CLOSED.some((c) => bajoRuta(u.pathname, c))) return '/';
```

  - `src/components/alumna/espera/oferta-aviso.tsx`: entre el renglón 11 (`@/lib/breakpoints`) y el 12 (`@/lib/utils`), `import { bajoRuta } from '@/lib/rutas';`. Renglón 100 (101 tras el import). Antes: `const sinAviso = (pathname: string) => pathname.startsWith('/clase/') || pathname === '/mis-clases' || pathname.startsWith('/mis-clases/');` Después:

```ts
const sinAviso = (pathname: string) => pathname.startsWith('/clase/') || bajoRuta(pathname, '/mis-clases');
```

  - `src/proxy.ts`: después del renglón 4 (`@/lib/panel/volver`), `import { bajoRuta } from '@/lib/rutas';`. Renglón 26 (27). Antes: `return de.origin === request.nextUrl.origin && (de.pathname === '/panel' || de.pathname.startsWith('/panel/'));` Después:

```ts
    return de.origin === request.nextUrl.origin && bajoRuta(de.pathname, '/panel');
```

  - `src/lib/notifications/service.ts`: después del renglón 5 (`@/lib/audit`), `import { bajoRuta } from '@/lib/rutas';`. Renglón 20 (21). Antes: `if (n.href !== '/panel' && !n.href.startsWith('/panel/')) throw new Error(\`Un aviso solo puede llevar a /panel, no a ${n.href}\`);` Después:

```ts
  if (!bajoRuta(n.href, '/panel')) throw new Error(`Un aviso solo puede llevar a /panel, no a ${n.href}`);
```

- [ ] **Paso 4: que pase.** `P test tests/rutas-copias.test.ts tests/alumna-host.test.ts tests/alumna-proxy.test.ts tests/alumna-menu.test.ts tests/alumna-entry.test.ts tests/rutas.test.ts tests/panel-proxy-sesion.test.ts tests/notifications.test.ts`. Esperado: PASAN todas.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint` y `P test` limpios. `P test tests/rutas-copias.test.ts` en verde (el último `it` ya sin lista: tras el paso 3 la búsqueda estricta solo da `rutas.ts:4` y `safe-next.ts:6`). La búsqueda amplia `git grep -nE "([a-zA-Z.]+) === \S+ \|\| \1\.startsWith\(" -- src` da cinco renglones: `src/lib/rutas.ts:4`, `src/lib/safe-next.ts:6`, `src/lib/alumna/host.ts:105` (`'/api/salud'` contra `'/fotos/'`: dos bases distintas, se queda), `src/lib/auth.ts:148` y `src/lib/panel/alumnas/venta.ts:139` (no son «la ruta o una hija»: otra base y un texto de error); `git grep -n "under(" -- src/lib/alumna/host.ts` no da nada. Navegador (solo con 6 GB libres): `E2E_PORT=<el del agente> P exec playwright test tests/e2e/sesion-vencida.spec.ts --project=computadora` (el `desdeElPanel` del proxy), `tests/e2e/congelar.alumna.ts tests/e2e/espera.alumna.ts --project=alumna-telefono` (la barra de abajo y el aviso de la oferta).
- [ ] **Paso 6: commit.** `git add tests/rutas-copias.test.ts src/lib/alumna/host.ts src/lib/alumna/menu.ts src/lib/alumna/safe-return.ts src/components/alumna/espera/oferta-aviso.tsx src/proxy.ts src/lib/notifications/service.ts` y `git commit -m "Base compartida, paso 6: las copias de «la ruta o una hija» usan bajoRuta (proxy, menú, volver, oferta y avisos), sin cambiar a dónde lleva nada"`.
- [ ] **Paso 7: la Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas en los dos lados). Si sale distinta una de las fotos de arriba, la tarea se aparta y se pregunta al usuario; no se acepta la foto.

---

### Tarea 4 · Pantalla, movimiento e instalada: las consultas a mano pasan a `lib`

**Depende de:** nada · **Turno:** código Opus high; revisión Opus high aparte · **Worktree del agente:** (lo pone la sesión)

Lo real: dos consultas en línea que ya tienen su función (`prefersReducedMotion`, `isDesktop`), dos ganchos que copian `useDesktop`/`useVentana` con otro valor en el servidor, tres copias de «ya estoy en el navegador», dos de «¿está instalada?» y el puente `alumna/use-desktop.ts`.

Hidratación, revisada copia por copia: `useSyncExternalStore` usa el valor del servidor en el render del servidor **y** en el primer render del cliente al hidratar; después lee el del navegador. `useDesktop()`/`useVentana()` dan `null` en esos dos renders: `useDesktop() ?? false` y `useVentana() === false` dan `false`, lo mismo que daban `useComputadora` y el `celular` de phone-field. Después de hidratar, el valor del navegador es el mismo (misma frontera). La única diferencia: con el `null` de servidor, React siempre vuelve a pintar una vez al terminar de hidratar (antes, solo si el valor del navegador era `true`); ese render sale igual que el anterior cuando el valor es `false`, así que no se ve.

Consultas: `(min-width: 64rem)` es lo mismo que `(width >= 64rem)` (Media Queries 4, la forma de rango es otra manera de escribir `min-width`), y `(width < 64rem)` es lo contrario exacto de `(width >= 64rem)`; igual `(width < 37.5rem)` y `(width >= 37.5rem)`. Valen igual en todo navegador que entienda la forma de rango (Chrome 104, Safari 16.4, Firefox 63), que es lo mismo que pide Tailwind 4: sus `lg:` y `ventana:` del CSS ya se escriben así.

**Archivos:**
- Crear: `src/lib/use-en-cliente.ts`, `src/lib/alumna/instalada.ts`
- Modificar: `src/app/panel/clases/dias-celular.tsx:8` (import), `:62`
- Modificar: `src/app/panel/inicio/te-esperan.tsx:6`, `:12`, `:16` (imports), `:125`, `:267-276`
- Modificar: `src/components/alumna/congelar/pausa-form.tsx:5`, `:17` (imports), `:138`, `:174`, `:210`
- Modificar: `src/components/alumna/mis-clases/camino-linea.tsx:7` (import), `:35`
- Modificar: `src/components/alumna/phone-field.tsx:5`, `:11` (imports), `:32-39`, `:72`
- Modificar: `src/components/use-phone-input.ts:3`, `:5` (imports), `:7-9`, `:19`
- Modificar: `src/components/alumna/avisos/campana.tsx:6`, `:13` (imports), `:47-48`, `:57`
- Modificar: `src/components/alumna/avisos/push-cliente.ts:1` (import), `:23`
- Modificar: `src/components/alumna/reservar/pon-luma.tsx:8` (import), `:63-64`
- Modificar: `src/components/alumna/instalar/instalar-vista.tsx:11`, `:13` (imports), `:22`
- Modificar (solo la ruta del import, `@/components/alumna/use-desktop` → `@/lib/use-desktop`): `src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx:15`, `src/app/alumna/(app)/cuenta/salud/salud-ruta.tsx:10`, `src/components/alumna/avisos/avisos-pagina.tsx:14`, `src/components/alumna/avisos/elegir.tsx:12`, `src/components/alumna/espera/clase-espera.tsx:17`, `src/components/alumna/horario/carrusel.tsx:4`, `src/components/alumna/mis-clases/cambio-lugar.tsx:20`, `src/components/alumna/reservar/clase-no-esta.tsx:9`, `src/components/alumna/reservar/hecha.tsx:15`, `src/components/alumna/reservar/lugar-sheet.tsx:9`, `src/components/alumna/reservar/sin-clases.tsx:12`
- Borrar: `src/components/alumna/use-desktop.ts`
- Prueba: Crear `tests/use-en-cliente.test.tsx`, `tests/instalada.test.ts`, `tests/consultas-a-mano.test.ts`. Ya cubren: `tests/breakpoints.test.ts`, `tests/alumna-push-cliente.test.ts`, `tests/alumna-instalar.test.ts`, `tests/phone.test.ts`

**Fotos que podrían cambiar si algo sale mal:** panel: la tira de días del celular (`tests/e2e/capturas-clases-dias.spec.ts`), Te esperan del Inicio (`capturas-inicio.spec.ts:80`, `capturas-panel-inicio.spec.ts`), el campo de celular del panel, que usa `use-phone-input` (`capturas-alumnas-alta.spec.ts`, `capturas-ajustes-agregar-persona.spec.ts`, `capturas-alumnas-apartados.spec.ts:81`). Alumna: Congelar (`capturas-2d.alumna.ts:326`, `capturas-4c.alumna.ts:374` y `:399`, `capturas-2e-avisos.alumna.ts:176`), Tu camino (`capturas-2d.alumna.ts:448`), «Tu celular» (`capturas-2f.alumna.ts:48` y `:89`, `capturas-4c.alumna.ts:87` y `:134`), la campana y Tus avisos (`capturas-2e-avisos.alumna.ts:69` y `:120`, `capturas-4c.alumna.ts:229`), «En la app» (`capturas-2e-avisos.alumna.ts:248`); el cambio del puente toca a todas las de la alumna que usan `useDesktop` (mismo código, otra ruta de import). Esperado: ninguna.

**Se queda, con motivo:**
- `src/app/panel/inicio/piezas-de-hoja.tsx:114-141` (`CELULAR_MQ = '(width < 600px)'`, en el servidor `true`): en px, no en rem. Con otra letra del navegador la frontera de 600px no es la de 37.5rem: cambiarlo a `VENTANA_MQ` la mueve. Además su valor de servidor es `true`, no `false`.
- `src/components/alumna/instalar/instalar-vista.tsx:22`: se suscribe a `change`, necesita el objeto de `matchMedia`, no el valor; solo pasa a usar la constante `INSTALADA_MQ` (misma cadena).
- `src/components/alumna/reservar/pon-luma.tsx:68-72` (`useInstallDevice`, con `() => () => {}`): no es «ya estoy en el navegador» (devuelve el aparato, no `true`); se queda.
- Los `matchMedia(DESKTOP_MQ)`/`(VENTANA_MQ)` que se suscriben a `change` (en `src/lib/use-*.ts`, `command-palette.tsx`, `publish-provider.tsx`, `team-list.tsx`, `save-bar.tsx`): ya usan la constante y necesitan el objeto.

- [ ] **Paso 1: las pruebas que fallan.** Crea `tests/use-en-cliente.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useEnCliente } from '@/lib/use-en-cliente';

// Lo que recibe useSyncExternalStore, para mirar los dos valores sin un navegador (Vitest corre en node, sin DOM).
const visto = vi.hoisted(() => ({ args: [] as unknown[] }));
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return {
    ...react,
    useSyncExternalStore: (...args: Parameters<typeof react.useSyncExternalStore>) => {
      visto.args = args;
      return react.useSyncExternalStore(...args);
    },
  };
});

function Muestra() {
  return <i>{String(useEnCliente())}</i>;
}

describe('useEnCliente', () => {
  it('en el servidor (y al hidratar, que usa el mismo valor): false', () => {
    expect(renderToStaticMarkup(<Muestra />)).toBe('<i>false</i>');
  });
  it('en el navegador: true, y no avisa nunca de un cambio', () => {
    renderToStaticMarkup(<Muestra />);
    const [suscribir, delNavegador, delServidor] = visto.args as [(avisar: () => void) => () => void, () => boolean, () => boolean];
    expect(delNavegador()).toBe(true);
    expect(delServidor()).toBe(false);
    const avisar = vi.fn();
    const soltar = suscribir(avisar);
    expect(typeof soltar).toBe('function');
    soltar();
    expect(avisar).not.toHaveBeenCalled();
  });
});
```

Crea `tests/instalada.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserEnv } from '@/components/alumna/avisos/push-cliente';
import { INSTALADA_MQ, estaInstalada } from '@/lib/alumna/instalada';

afterEach(() => vi.unstubAllGlobals());

/** Una ventana y un navegador de mentira: qué consultas valen y si iPhone dice `standalone`. */
const aparato = (consultas: string[], standalone?: boolean) => {
  vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: consultas.includes(q) }) });
  vi.stubGlobal('navigator', { userAgent: 'x', maxTouchPoints: 0, ...(standalone === undefined ? {} : { standalone }) });
};

/** Como estaba en pon-luma.tsx:64 y push-cliente.ts:23 en 24bac33d, tal cual. */
const antes = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

describe('estaInstalada', () => {
  it('la consulta es la misma cadena de antes', () => {
    expect(INSTALADA_MQ).toBe('(display-mode: standalone)');
  });
  it('abierta desde el inicio, o iPhone con navigator.standalone; si no, no', () => {
    for (const consultas of [[], [INSTALADA_MQ]])
      for (const standalone of [undefined, false, true]) {
        aparato(consultas, standalone);
        expect(estaInstalada(), `${consultas.join()} ${standalone}`).toBe(antes());
        expect(browserEnv().standalone).toBe(antes());
      }
    aparato([INSTALADA_MQ]);
    expect(estaInstalada()).toBe(true);
    aparato([], true);
    expect(estaInstalada()).toBe(true);
    aparato([]);
    expect(estaInstalada()).toBe(false);
  });
});
```

Crea `tests/consultas-a-mano.test.ts`:

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const raiz = (d: string) => fileURLToPath(new URL(`../${d}`, import.meta.url));
const archivos = (d: string) => (readdirSync(raiz(d), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f.replaceAll('\\', '/')}`);
const SRC = archivos('src');
const conPatron = (lista: string[], re: RegExp) => lista.filter((f) => re.test(readFileSync(raiz(f), 'utf8')));

describe('las consultas de pantalla, movimiento e instalada viven en lib', () => {
  it('nadie escribe la consulta dentro de matchMedia', () => {
    expect(conPatron(SRC, /matchMedia\(\s*['"`]/)).toEqual([]);
  });
  it('las consultas con nombre solo en breakpoints.ts e instalada.ts; piezas-de-hoja.tsx se queda (600px, no 37.5rem)', () => {
    const fuera = new Set(['src/lib/breakpoints.ts', 'src/lib/alumna/instalada.ts', 'src/app/panel/inicio/piezas-de-hoja.tsx']);
    expect(conPatron(SRC, /_MQ\s*=\s*['"`]\(/).filter((f) => !fuera.has(f))).toEqual([]);
  });
  it('«ya estoy en el navegador» solo en use-en-cliente.ts', () => {
    expect(conPatron(SRC, /useSyncExternalStore\(\s*\w+,\s*\(\) => true,\s*\(\) => false\s*\)/)).toEqual(['src/lib/use-en-cliente.ts']);
  });
  it('sin el puente alumna/use-desktop', () => {
    expect(existsSync(raiz('src/components/alumna/use-desktop.ts'))).toBe(false);
    expect(conPatron([...SRC, ...archivos('tests')], /components\/alumna\/use-desktop/).filter((f) => f !== 'tests/consultas-a-mano.test.ts')).toEqual([]);
  });
});
```

- [ ] **Paso 2: que fallen.** `P test tests/use-en-cliente.test.tsx tests/instalada.test.ts tests/consultas-a-mano.test.ts`. Esperado: FALLAN `use-en-cliente` e `instalada` (no existen `@/lib/use-en-cliente` ni `@/lib/alumna/instalada`); en `consultas-a-mano`, el primer `it` lista `dias-celular.tsx`, `push-cliente.ts`, `pausa-form.tsx`, `instalar-vista.tsx`, `camino-linea.tsx`, `pon-luma.tsx`; el segundo, `src/components/alumna/phone-field.tsx`; el tercero, `use-phone-input.ts`, `campana.tsx` y `pausa-form.tsx`; el cuarto, el archivo que existe y sus 11 importadores.
- [ ] **Paso 3: el código.**
  - Crea `src/lib/use-en-cliente.ts`:

```ts
'use client';

import { useSyncExternalStore } from 'react';

const sinCambios = () => () => {};

/**
 * ¿Ya se pinta en el navegador? false en el servidor y al hidratar (entrada directa o recarga), true cuando se monta
 * ya en el navegador (al navegar dentro de la app). No cambia después. Para leer algo del navegador al montar sin
 * descuadrar la hidratación.
 */
export function useEnCliente(): boolean {
  return useSyncExternalStore(sinCambios, () => true, () => false);
}
```

  - Crea `src/lib/alumna/instalada.ts`:

```ts
/** La app abierta desde el inicio del teléfono o de la computadora (instalada). */
export const INSTALADA_MQ = '(display-mode: standalone)';

/** ¿Ya la abrió desde su inicio? (`display-mode: standalone`, o `navigator.standalone` en iPhone.) Solo en el navegador. */
export const estaInstalada = () => window.matchMedia(INSTALADA_MQ).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
```

  - `src/app/panel/clases/dias-celular.tsx`: entre el renglón 7 (`@/components/ui/button`) y el 8 (`@/lib/booking/time`), `import { prefersReducedMotion } from '@/lib/breakpoints';`. Renglón 62 (63). Antes: `const deGolpe = otra || window.matchMedia('(prefers-reduced-motion: reduce)').matches;` Después:

```ts
    const deGolpe = otra || prefersReducedMotion();
```

  - `src/app/panel/inicio/te-esperan.tsx`:
    - Renglón 6: quita `useSyncExternalStore, ` → `import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';`
    - Renglón 12: borra `import { DESKTOP_MQ } from '@/lib/breakpoints';`.
    - Antes del renglón 16 (`import { cn } from '@/lib/utils';`): `import { useDesktop } from '@/lib/use-desktop';`.
    - Renglón 125. Antes: `const computadora = useComputadora();` Después:

```tsx
  // ¿Ancho de computadora? Para el texto del error, que cambia con el ancho; en el servidor y al hidratar, no (el error solo sale después de tocar).
  const computadora = useDesktop() ?? false;
```

    - Borra los renglones 267 a 277 (de `const alCambiarElAncho = (avisar: () => void) => {` hasta el `}` de `useComputadora` y el renglón en blanco que le sigue).
  - `src/components/alumna/congelar/pausa-form.tsx`:
    - Renglón 5: quita `useSyncExternalStore, ` → `import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react';`
    - Renglón 17. Antes: `import { prefersReducedMotion } from '@/lib/breakpoints';` Después: `import { isDesktop, prefersReducedMotion } from '@/lib/breakpoints';`. Entre el renglón 18 (`@/lib/messages`) y el 19 (`@/lib/utils`): `import { useEnCliente } from '@/lib/use-en-cliente';`.
    - Borra el renglón 138 (`const sinCambios = () => () => {};`) y el renglón en blanco que le sigue.
    - Renglón 174. Antes: `const enCliente = useSyncExternalStore(sinCambios, () => true, () => false);` Después: `const enCliente = useEnCliente();` (el comentario de arriba se queda igual).
    - Renglón 210. Antes: `const celular = !window.matchMedia('(min-width: 64rem)').matches;` Después:

```ts
    const celular = !isDesktop();
```
    **Pregunta para el usuario (punto 5 de «Para el usuario, al aprobar este plan»):** `isDesktop()` lee `(width >= 64rem)`; en navegadores sin la sintaxis de rango (Safari anterior a 16.4) esa consulta no responde igual que `(min-width: 64rem)`. La app ya no funciona ahí por Tailwind 4, pero lo decide el usuario. Si no lo aprueba, este renglón se queda como está (`(min-width: 64rem)`) y en `tests/consultas-a-mano.test.ts` el primer `it` deja fuera ese archivo con su motivo: ``expect(conPatron(SRC, /matchMedia\(\s*['"`]/).filter((f) => f !== 'src/components/alumna/congelar/pausa-form.tsx')).toEqual([]); // (min-width: 64rem): Safari < 16.4, decisión del usuario``. (Y el `git grep` de `matchMedia` del paso 5 da ese renglón.)

  - `src/components/alumna/mis-clases/camino-linea.tsx`: después del renglón 7 (`@/lib/alumna/mis-clases-textos`), `import { isDesktop } from '@/lib/breakpoints';`. Renglón 35 (36). Antes: `const abajo = window.matchMedia('(width < 64rem)').matches ? BARRA_CEL : 0;` Después:

```ts
    const abajo = isDesktop() ? 0 : BARRA_CEL;
```

  - `src/components/alumna/phone-field.tsx`:
    - Renglón 5: quita `useSyncExternalStore, ` → `import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';`
    - Antes del renglón 11 (`import { cn } from '@/lib/utils';`): `import { useVentana } from '@/lib/use-ventana';`.
    - Borra los renglones 32 a 39 (el comentario `/** Celular: lo que no es ventana … */`, `const CELULAR_MQ = '(width < 37.5rem)';`, la función `alCambiarAncho` entera y el renglón en blanco que le sigue).
    - Renglón 72. Antes: `const celular = useSyncExternalStore(alCambiarAncho, () => window.matchMedia(CELULAR_MQ).matches, () => false);` Después:

```tsx
  // Celular: lo que no es ventana (la hoja sube de abajo por debajo de 600 px, como `ASheet`); en el servidor y al hidratar, no.
  const celular = useVentana() === false;
```

  - `src/components/use-phone-input.ts`:
    - Renglón 3: `import { useLayoutEffect, useMemo, useRef } from 'react';`
    - Después del renglón 5 (`@/lib/phone-caret`): `import { useEnCliente } from '@/lib/use-en-cliente';`.
    - Borra los renglones 7 a 9 (`const noop …`, el comentario y `const useOnClient …`) y el renglón en blanco que les sigue.
    - Renglón 19. Antes: `const onClient = useOnClient();` Después:

```ts
  // Los nombres de los países los da cada navegador y no siempre son los del servidor: la lista se arma ya en la pantalla.
  const onClient = useEnCliente();
```

  - `src/components/alumna/avisos/campana.tsx`:
    - Renglón 6: `import { useEffect, useId, useRef, useState } from 'react';`
    - Entre el renglón 13 (`@/lib/avisos/bandeja-vista`) y el 14 (`@/lib/utils`): `import { useEnCliente } from '@/lib/use-en-cliente';`.
    - Borra el renglón 47 (`const sinCambios = () => () => {};`) y el renglón en blanco que le sigue.
    - Renglón 57. Antes: `const enCliente = useSyncExternalStore(sinCambios, () => true, () => false);` Después: `const enCliente = useEnCliente();`
  - `src/components/alumna/avisos/push-cliente.ts`: arriba de todo (hoy no tiene imports), `import { estaInstalada } from '@/lib/alumna/instalada';` y un renglón en blanco. Renglón 23 (25). Antes: `standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,` Después:

```ts
    standalone: estaInstalada(),
```

    (`nav` es el mismo `navigator`; se sigue usando en los demás renglones.)
  - `src/components/alumna/reservar/pon-luma.tsx`: antes del renglón 8 (`@/lib/alumna/instalar`), `import { estaInstalada } from '@/lib/alumna/instalada';`. Borra los renglones 63 y 64 (el comentario y `export const estaInstalada = …`) y el renglón en blanco que les sigue. `useInstallDevice` sigue llamando `estaInstalada()`.
  - `src/components/alumna/instalar/instalar-vista.tsx`:
    - Renglón 11. Antes: `import { AYUDA_ABIERTA, NoAparece, PasosLista, estaInstalada, pasosDe, type Paso } from '@/components/alumna/reservar/pon-luma';` Después: `import { AYUDA_ABIERTA, NoAparece, PasosLista, pasosDe, type Paso } from '@/components/alumna/reservar/pon-luma';`
    - Antes del renglón 13 (`@/lib/alumna/instalar`): `import { INSTALADA_MQ, estaInstalada } from '@/lib/alumna/instalada';`.
    - Renglón 22. Antes: `const standalone = window.matchMedia('(display-mode: standalone)');` Después: `const standalone = window.matchMedia(INSTALADA_MQ);`
  - El puente: en los 11 archivos de la lista, cambia `from '@/components/alumna/use-desktop'` por `from '@/lib/use-desktop'` (mismo renglón, mismo nombre importado). Luego `git rm src/components/alumna/use-desktop.ts`.
- [ ] **Paso 4: que pasen.** `P test tests/use-en-cliente.test.tsx tests/instalada.test.ts tests/consultas-a-mano.test.ts tests/breakpoints.test.ts tests/alumna-push-cliente.test.ts tests/alumna-instalar.test.ts tests/phone.test.ts`. Esperado: PASAN.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint` y `P test` limpios. `git grep -nE "matchMedia\(['\"\`]" -- src` no da nada; `git grep -n "() => true, () => false" -- src` da solo `src/lib/use-en-cliente.ts`; `git grep -n "alumna/use-desktop" -- src tests` da solo el texto de `tests/consultas-a-mano.test.ts`; `git grep -nE "_MQ = '" -- src` da solo `src/lib/breakpoints.ts` (tres), `src/lib/alumna/instalada.ts` (una) y `src/app/panel/inicio/piezas-de-hoja.tsx:114`. Navegador (solo con 6 GB libres; `tsc` y `lint` antes): `E2E_PORT=<el del agente> P exec playwright test tests/e2e/clases-dias-celular.spec.ts --project=telefono`, `tests/e2e/inicio.spec.ts --project=computadora --project=telefono`, `tests/e2e/alumnas-alta.spec.ts --project=telefono` (el celular del panel), y `tests/e2e/congelar.alumna.ts tests/e2e/camino.alumna.ts tests/e2e/datos.alumna.ts tests/e2e/avisos.alumna.ts tests/e2e/instalar.alumna.ts tests/e2e/instalable.alumna.ts --project=alumna-telefono --project=alumna-computadora`, todo en una sola invocación por cara.
- [ ] **Paso 5b: a mano** (las fotos no lo ven). Con «reducir movimiento» emulado en Chrome, la tira de días del panel en celular salta sin deslizarse. En Congelar, a 390 un error sacude el calendario y el resumen; a 1280, solo el calendario. En «Tu celular» de Mis datos, a 390 la lista de países va dentro de la hoja; a 768, flota.
- [ ] **Paso 6: commit.** `git add -A src/lib/use-en-cliente.ts src/lib/alumna/instalada.ts src/app/panel/clases/dias-celular.tsx src/app/panel/inicio/te-esperan.tsx src/components/alumna/congelar/pausa-form.tsx src/components/alumna/mis-clases/camino-linea.tsx src/components/alumna/phone-field.tsx src/components/use-phone-input.ts src/components/alumna/avisos/campana.tsx src/components/alumna/avisos/push-cliente.ts src/components/alumna/reservar/pon-luma.tsx src/components/alumna/instalar/instalar-vista.tsx src/components/alumna/use-desktop.ts "src/app/alumna/(app)/cuenta" src/components/alumna/avisos src/components/alumna/espera/clase-espera.tsx src/components/alumna/horario/carrusel.tsx src/components/alumna/mis-clases/cambio-lugar.tsx src/components/alumna/reservar tests/use-en-cliente.test.tsx tests/instalada.test.ts tests/consultas-a-mano.test.ts` y `git commit -m "Base compartida, paso 6: pantalla, movimiento, instalada y «ya en el navegador» en lib (useEnCliente, estaInstalada), sin el puente alumna/use-desktop"`. Antes de confirmar, `git status` no debe traer nada fuera de esta tarea.
- [ ] **Paso 7: la Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas en los dos lados). Si sale distinta una de las fotos de arriba, la tarea se aparta y se pregunta al usuario; no se acepta la foto.

---

### Tarea 5 · Lo que oye el lector y las flechas: dos copias de `describedBy` y una de `moverEn`

**Depende de:** nada · **Turno:** código Opus high; revisión Opus high aparte · **Worktree del agente:** (lo pone la sesión)

Lo real: dos renglones que escriben `describedBy` a mano y una función de flechas que hace lo mismo que `moverEn`. Revisado tecla por tecla: el `mover` de `elige.tsx:25-39` maneja exactamente las de `moverEn`: `ArrowRight` y `ArrowDown` avanzan, `ArrowLeft` y `ArrowUp` regresan, las dos dan la vuelta (`(i + d + n) % n` con `i` de 0 a n-1 es lo mismo que «de la última a la primera» y «de la primera a la última», también con un solo paquete), `Home` va a la primera, `End` a la última; con cualquier otra tecla no hace nada (ni `preventDefault`). Ninguno cambia las flechas en derecha a izquierda. El orden queda igual: `preventDefault` → `setSel` → `focus`.

**Archivos:**
- Crear: `src/lib/teclas.ts`
- Modificar: `src/components/kit/pista.tsx:1-18` (la función se muda; se importa y se reexporta)
- Modificar: `src/components/alumna/paquetes/elige.tsx:4-9` (import), `:25-39`
- Modificar: `src/components/alumna/espera/mis-clases.tsx:33` (import), `:348`
- Modificar: `src/components/alumna/espera/oferta.tsx:34` (import), `:238`
- Prueba: Crear `tests/teclas.test.ts`; Modificar `tests/aria-campo.test.ts` (al final). Ya cubre: `tests/pista.test.tsx`

**Fotos que podrían cambiar si algo sale mal:** Paquetes en computadora (`tests/e2e/capturas-2c.alumna.ts:70` y `:88`, `capturas-4c.alumna.ts:134` y `:358`); la lista de espera en Mis clases y la ventana de la oferta (`capturas-2e.alumna.ts`, entre ellas `oferta-aviso-dos`, `oferta-tomando` y `oferta-sin-internet` en `:245-254`). Panel: las piezas con `Pista` siguen con la misma función (reexportada). Esperado: ninguna.

**Se queda, con motivo:**
- `src/components/alumna/horario/coach-filter.tsx:105-109`: solo arriba y abajo (izquierda y derecha no mueven), sin elegida (`i < 0` con `ArrowUp` va a la última y con `ArrowDown` a la primera) y busca los botones en la página. Otra regla.
- Los tres que ya importan `moverEn` de `@/components/kit/pista` (`app/panel/ajustes/horario/hoja-turno.tsx:8`, `app/panel/clases/elegir.tsx:7`, `components/panel/alumnas/elegir-paquete.tsx:6`) se quedan como están: la reexporta `pista.tsx` y es la misma función.

- [ ] **Paso 1: las pruebas que fallan.** Crea `tests/teclas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { moverEn as moverEnPista } from '@/components/kit/pista';
import { moverEn } from '@/lib/teclas';

/** Lo que hacía `mover` de src/components/alumna/paquetes/elige.tsx:25-39 en 24bac33d, tal cual, con su evento, setSel y las fichas de mentira. */
function antes(key: string, i: number, n: number): string[] {
  const pasos: string[] = [];
  const plans = { length: n };
  const fichas = { current: Array.from({ length: n }, (_, k) => ({ focus: () => pasos.push(`foco ${k}`) })) };
  const setSel = (j: number) => pasos.push(`elige ${j}`);
  const e = { key, preventDefault: () => pasos.push('preventDefault') };
  // ↓ copiado del original
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    const j = e.key === 'Home' ? 0 : plans.length - 1;
    setSel(j);
    fichas.current[j]?.focus();
    return pasos;
  }
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!d) return pasos;
  e.preventDefault();
  const j = (i + d + plans.length) % plans.length;
  setSel(j);
  fichas.current[j]?.focus();
  return pasos;
}

/** El `mover` nuevo de elige.tsx, con las mismas piezas de mentira. */
function despues(key: string, i: number, n: number): string[] {
  const pasos: string[] = [];
  const plans = { length: n };
  const fichas = { current: Array.from({ length: n }, (_, k) => ({ focus: () => pasos.push(`foco ${k}`) })) };
  const setSel = (j: number) => pasos.push(`elige ${j}`);
  const e = { key, preventDefault: () => pasos.push('preventDefault') };
  // ↓ igual que en elige.tsx
  const j = moverEn(e.key, i, plans.length - 1);
  if (j === null) return pasos;
  e.preventDefault();
  setSel(j);
  fichas.current[j]?.focus();
  return pasos;
}

const TECLAS = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' ', 'Tab', 'Escape', 'PageUp', 'PageDown', 'a', ''];

describe('moverEn vive en lib/teclas', () => {
  it('la pista reexporta la misma función', () => {
    expect(moverEnPista).toBe(moverEn);
  });
  it('las flechas de Paquetes (computadora) hacen lo mismo que antes, en el mismo orden, con 1 a 8 paquetes', () => {
    for (let n = 1; n <= 8; n++)
      for (let i = 0; i < n; i++)
        for (const tecla of TECLAS) expect(despues(tecla, i, n), `${tecla} desde ${i} de ${n}`).toEqual(antes(tecla, i, n));
  });
});
```

Al final de `tests/aria-campo.test.ts`, agrega (usa los `describe`, `expect`, `it` y `describedBy` que ya importa):

```ts
describe('describedBy: la lista de espera de la alumna oye lo mismo que antes', () => {
  const errores = [null, { en: 'tomar' as const }, { en: 'soltar' as const }];
  it('Mis clases (espera/mis-clases.tsx:348): «Tomar mi lugar» y «Ya no quiero esperar»', () => {
    const id = (que: 'error' | 'sin', pc: boolean) => `b-${que}-${pc ? 'pc' : 'cel'}`;
    for (const error of errores)
      for (const sinVisible of [false, true])
        for (const en of ['tomar', 'soltar'] as const)
          for (const pc of [false, true]) {
            const antes = [error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null].filter(Boolean).join(' ') || undefined;
            expect(describedBy(error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null)).toBe(antes);
          }
  });
  it('la ventana de la oferta (espera/oferta.tsx:238): «Tomar mi lugar»', () => {
    for (const error of errores)
      for (const sinClase of [false, true]) {
        const antes = [error?.en === 'tomar' ? 'e' : null, sinClase ? 's' : null].filter(Boolean).join(' ') || undefined;
        expect(describedBy(error?.en === 'tomar' ? 'e' : null, sinClase ? 's' : null)).toBe(antes);
      }
  });
});

describe('nadie más escribe describedBy a mano', () => {
  it('solo src/lib/aria-campo.ts junta ids con «filter(Boolean).join(\' \') || undefined»', () => {
    const src = fileURLToPath(new URL('../src', import.meta.url));
    const con = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && /\.filter\(Boolean\)\.join\(' '\)\s*\|\|\s*undefined/.test(readFileSync(join(src, f), 'utf8')))
      .map((f) => `src/${f.replaceAll('\\', '/')}`);
    expect(con).toEqual(['src/lib/aria-campo.ts']);
  });
});
```

y arriba de `tests/aria-campo.test.ts`, antes del `import` de `vitest` (renglón 1):

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
```

- [ ] **Paso 2: que fallen.** `P test tests/teclas.test.ts tests/aria-campo.test.ts`. Esperado: FALLA `teclas.test.ts` (no existe `@/lib/teclas`); en `aria-campo.test.ts` falla solo «nadie más escribe describedBy a mano», con `src/components/alumna/espera/mis-clases.tsx` y `src/components/alumna/espera/oferta.tsx` en la lista. Los de la lista de espera pasan: prueban que el cambio es seguro.
- [ ] **Paso 3: el código.**
  - Crea `src/lib/teclas.ts` (la función, tal cual estaba en `kit/pista.tsx:11-18`):

```ts
/** A qué opción lleva una tecla desde la `i` (null: esa tecla no mueve). Las flechas dan la vuelta. */
export function moverEn(tecla: string, i: number, ultimo: number): number | null {
  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') return i === ultimo ? 0 : i + 1;
  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') return i === 0 ? ultimo : i - 1;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return ultimo;
  return null;
}
```

  - `src/components/kit/pista.tsx`: borra los renglones 11 a 18 (el comentario y la función `moverEn`) y el renglón en blanco que les sigue. Después del renglón 6 (`import { cn } from '@/lib/utils';`), antes de `./pista-estilos`, agrega `import { moverEn } from '@/lib/teclas';`. Después del renglón `export type PistaOpcion<T extends string> = …`, agrega:

```ts
/** Se mudó a lib (la alumna lo usa sin traer este archivo, que trae motion); sigue saliendo de aquí para quien ya lo importa. */
export { moverEn };
```

  - `src/components/alumna/paquetes/elige.tsx`: después del renglón 7 (`import type { Plan } from '@/lib/alumna/precios';`), `import { moverEn } from '@/lib/teclas';`. Reemplaza los renglones 25 a 39 (de `const mover = (e: KeyboardEvent, i: number) => {` al `};` que lo cierra) por:

```tsx
  // Las flechas dan la vuelta; Inicio y Fin van a la primera y a la última (como la pista del panel).
  const mover = (e: KeyboardEvent, i: number) => {
    const j = moverEn(e.key, i, plans.length - 1);
    if (j === null) return;
    e.preventDefault();
    setSel(j);
    fichas.current[j]?.focus();
  };
```

  - `src/components/alumna/espera/mis-clases.tsx`: entre el renglón 31 (`@/lib/alumna/mis-clases-vista`) y el 32 (`@/lib/booking/time`), `import { describedBy } from '@/lib/aria-campo';`. Renglón 348 (349). Antes:

```tsx
  const describe = (en: 'tomar' | 'soltar', pc: boolean) => [error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null].filter(Boolean).join(' ') || undefined;
```

Después:

```tsx
  const describe = (en: 'tomar' | 'soltar', pc: boolean) => describedBy(error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null);
```

  - `src/components/alumna/espera/oferta.tsx`: antes del renglón 34 (`import { timeLabel } from '@/lib/booking/time';`), `import { describedBy } from '@/lib/aria-campo';`. Renglón 238 (239). Antes:

```tsx
  const describeTomar = [error?.en === 'tomar' ? errorId : null, o.oferta.sinClase ? sinId : null].filter(Boolean).join(' ') || undefined;
```

Después:

```tsx
  const describeTomar = describedBy(error?.en === 'tomar' ? errorId : null, o.oferta.sinClase ? sinId : null);
```

- [ ] **Paso 4: que pasen.** `P test tests/teclas.test.ts tests/aria-campo.test.ts tests/pista.test.tsx tests/elegir-paquete.test.tsx`. Esperado: PASAN.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint` y `P test` limpios. `git grep -nE "filter\(Boolean\)\.join\(' '\) \|\| undefined" -- src` da solo `src/lib/aria-campo.ts:3`; `git grep -n "function moverEn" -- src` da solo `src/lib/teclas.ts`; `git grep -n "kit/pista" -- src/components/alumna` no da nada. Navegador (solo con 6 GB libres): `E2E_PORT=<el del agente> P exec playwright test tests/e2e/paquetes.alumna.ts tests/e2e/espera.alumna.ts tests/e2e/casos-fable-2e-espera.alumna.ts --project=alumna-computadora --project=alumna-telefono`.
- [ ] **Paso 5b: a mano** (ninguna prueba de navegador toca las flechas de Paquetes). En `/paquetes` a 1280: Tab entra al recomendado; derecha, izquierda, arriba y abajo cambian de ficha y la de la orilla da la vuelta; Inicio y Fin van a la primera y a la última; la tarjeta grande cambia con cada una. Con el lector (VoiceOver o NVDA), «Tomar mi lugar» apagado en una oferta sin clase lee su porqué, igual que antes.
- [ ] **Paso 6: commit.** `git add src/lib/teclas.ts src/components/kit/pista.tsx src/components/alumna/paquetes/elige.tsx src/components/alumna/espera/mis-clases.tsx src/components/alumna/espera/oferta.tsx tests/teclas.test.ts tests/aria-campo.test.ts` y `git commit -m "Base compartida, paso 7: moverEn en lib/teclas (Paquetes de la alumna lo usa) y la lista de espera con describedBy, sin cambiar lo que oye el lector ni lo que hacen las flechas"`.
- [ ] **Paso 7: la Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas en los dos lados). Si sale distinta una de las fotos de arriba, la tarea se aparta y se pregunta al usuario; no se acepta la foto.

---

### Tarea 6 · La foto de la coach del panel, una sola pieza

**Depende de:** la tarea 2 (`inicial`) · **Turno:** código Opus high; revisión Opus high aparte · **Worktree del agente:** (lo pone la sesión)

Lo verificado en 24bac33d: cuatro copias arman el mismo HTML (`<img src alt="" [loading="lazy"] decoding="async" class>` con foto; sin foto `<span aria-hidden class><b class>INICIAL</b></span>`), con estas diferencias: `loading="lazy"` en `boleto-clase.tsx:76` y `elegir.tsx:106`, no en `vista-clase.tsx:203` ni `vista-dia.tsx:364`; `data-foto-coach` (que React escribe `data-foto-coach="true"`) solo en `vista-dia.tsx:364-366`; coach `null` (span vacío) solo en el boleto; clases propias en cada una, calculadas en su sitio. La pieza recibe las clases ya armadas, así que cada una sale idéntica. La quinta, `vista-semana.tsx:487-496`, **se aparta**: ver «Se queda».

**Archivos:**
- Crear: `src/components/panel/foto-coach.tsx`
- Modificar: `src/components/panel/boleto-clase.tsx:67-82` · `src/app/panel/clases/elegir.tsx:103-112` · `src/app/panel/clases/vista-clase.tsx:149,195-210,549` · `src/app/panel/clases/vista-dia.tsx:354-370` · `src/app/panel/clases/vista-semana.tsx:494`
- Prueba: `tests/foto-coach.test.tsx` (nueva)

**Fotos que podrían cambiar si algo sale mal:** `boleto` (`tests/e2e/capturas-piezas-boleto.spec.ts:15`), el boleto en devolver y cambiar (`capturas-alumnas-devolver.spec.ts`, `capturas-alumnas-cambiar.spec.ts`), las clases de hoy del Inicio (`capturas-panel-inicio.spec.ts:18-20`, `capturas-inicio.spec.ts`), elegir coach y mover (`capturas-clases-mover.spec.ts`, `capturas-clases-agregar.spec.ts`), la clase (`capturas-clases-clase.spec.ts`, `capturas-clases-alumnas.spec.ts`), el día y «La que sigue» (`capturas-clases-dia.spec.ts`), la semana (`capturas-clases-semana.spec.ts`). Esperado: ninguna.

**Se queda, con motivo:**
- `src/app/panel/clases/vista-semana.tsx:487-496` (`CabezaDeGrupo`): no lleva `<b>` (la inicial va directo en el `span`), el `img` y el `span` llevan clases distintas entre sí (`cn(arco, 'object-cover object-top')` contra `cn('grid place-items-center font-heading text-base', arco)`) y escribe `data-foto-coach=""` en lugar de `"true"`. Para dar ese HTML exacto la pieza necesitaría tres opciones que solo usa esta llamada (sin `<b>`, clase de foto aparte de clase de inicial, valor de la marca): más código que el que ahorra. Solo cambia su inicial a `inicial(coach.first)`.
- Las iniciales de la alumna (`components/alumna/coach-avatar.tsx:21` y demás): otra salida (tarea 2).

- [ ] **Paso 1: la prueba que falla.** Crea `tests/foto-coach.test.tsx`. Las cuatro «antes» son copia literal del código de 24bac33d; la prueba compara el HTML de la pieza (como la llama cada lugar después del cambio) con el de su copia, en todas las combinaciones, y además fija el HTML esperado escrito a mano de cada copia sin foto. Para el boleto y elegir compara también las funciones exportadas de verdad (`Foto` y `FotoCoach`), que después del cambio usan la pieza.

```tsx
/* eslint-disable @next/next/no-img-element -- copias de las fotos de hoy, para comparar */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FotoCoach as FotoDeElegir } from '@/app/panel/clases/elegir';
import { Foto as FotoDelBoleto } from '@/components/panel/boleto-clase';
import { FotoDeCoach } from '@/components/panel/foto-coach';
import type { CoachView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';

const cami: CoachView = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: '/fotos/cami-sm.webp' };
const sinFoto: CoachView = { ...cami, photo: null };
const conEspacio: CoachView = { ...sinFoto, first: '  ross' };
const COACHES = [cami, sinFoto, conEspacio];
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

// ---- Antes (24bac33d) ----
// components/panel/boleto-clase.tsx:68-82
function BoletoAntes({ coach, cancelada, lista }: { coach: CoachView | null; cancelada: boolean; lista: boolean }) {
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
      {coach ? <b className={cn('font-heading font-normal', lista ? 'text-[1.25rem] lg:text-base' : 'text-[1.625rem]')}>{coach.first.trim().charAt(0).toUpperCase()}</b> : null}
    </span>
  );
}
// app/panel/clases/elegir.tsx:104-112
function ElegirAntes({ coach }: { coach: CoachView }) {
  const cls = 'grid h-[4.25rem] w-[3.25rem] max-w-full shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]';
  if (coach.photo) return <img src={coach.photo} alt="" loading="lazy" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className="font-heading text-[1.625rem] font-normal">{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}
// app/panel/clases/vista-clase.tsx:196-210
const CLS_CLASE = (gris: boolean) =>
  cn(
    'grid h-[5.75rem] w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[999px_999px_0.875rem_0.875rem] bg-surface object-cover object-top lg:h-[5.125rem] lg:w-16',
    '@max-[20rem]/clase:hidden',
    gris && 'opacity-70 grayscale',
  );
const B_CLASE = 'font-heading text-[2.375rem] font-normal lg:text-[2.125rem]';
function ClaseAntes({ coach, gris }: { coach: CoachView; gris: boolean }) {
  const cls = CLS_CLASE(gris);
  if (coach.photo) return <img src={coach.photo} alt="" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className={B_CLASE}>{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}
// app/panel/clases/vista-dia.tsx:354-370 (CON_FOTO, renglón 59)
const CON_FOTO = '@max-[19rem]/dia:hidden';
const CLS_DIA = (xl: boolean | undefined, fondo: string, gris: boolean | undefined) =>
  cn(
    'grid shrink-0 place-items-center object-cover object-top',
    xl
      ? 'h-[7.75rem] w-24 self-end rounded-[999px_999px_0.875rem_0.875rem] lg:h-[6.75rem] lg:w-[5.25rem] lg:self-center'
      : 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]',
    fondo,
    gris && 'opacity-70 grayscale',
    CON_FOTO,
  );
const B_DIA = (xl: boolean | undefined) => cn('font-heading font-normal', xl ? 'text-[2.375rem] lg:text-[2.125rem]' : 'text-[1.25rem] lg:text-[1rem]');
function DiaAntes({ coach, gris, xl, fondo }: { coach: CoachView; gris?: boolean; xl?: boolean; fondo: string }) {
  const cls = CLS_DIA(xl, fondo, gris);
  if (coach.photo) return <img data-foto-coach src={coach.photo} alt="" decoding="async" className={cls} />;
  return (
    <span data-foto-coach aria-hidden className={cls}>
      <b className={B_DIA(xl)}>{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}

describe('la foto de la coach del panel, una sola pieza', () => {
  it('el boleto (también las clases del Inicio): con foto, sin foto, sin coach, en lista y cancelada', () => {
    for (const coach of [...COACHES, null])
      for (const lista of [false, true])
        for (const cancelada of [false, true]) {
          expect(html(<FotoDelBoleto coach={coach} cancelada={cancelada} lista={lista} />)).toBe(html(<BoletoAntes coach={coach} cancelada={cancelada} lista={lista} />));
        }
  });
  it('elegir coach (también mover)', () => {
    for (const coach of COACHES) expect(html(<FotoDeElegir coach={coach} />)).toBe(html(<ElegirAntes coach={coach} />));
  });
  it('la clase: como la llama vista-clase.tsx', () => {
    for (const coach of COACHES)
      for (const gris of [false, true]) {
        expect(html(<FotoDeCoach coach={coach} className={CLS_CLASE(gris)} letra={B_CLASE} />)).toBe(html(<ClaseAntes coach={coach} gris={gris} />));
      }
  });
  it('el día: como la llama vista-dia.tsx, con su marca', () => {
    for (const coach of COACHES)
      for (const xl of [false, true])
        for (const gris of [false, true])
          for (const fondo of ['bg-card', 'bg-card lg:bg-arena', 'bg-arena']) {
            expect(html(<FotoDeCoach coach={coach} className={CLS_DIA(xl, fondo, gris)} letra={B_DIA(xl)} marca />)).toBe(
              html(<DiaAntes coach={coach} xl={xl} gris={gris} fondo={fondo} />),
            );
          }
  });
  it('el HTML de hoy, escrito a mano', () => {
    expect(html(<FotoDelBoleto coach={null} cancelada={false} lista={false} />)).toContain(
      '<span aria-hidden="true" class="grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]"></span>',
    );
    expect(html(<FotoDelBoleto coach={sinFoto} cancelada lista />)).toContain(
      '<span aria-hidden="true" class="grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem] opacity-70 grayscale"><b class="font-heading font-normal text-[1.25rem] lg:text-base">C</b></span>',
    );
    expect(html(<FotoDelBoleto coach={cami} cancelada={false} lista={false} />)).toContain(
      '<img src="/fotos/cami-sm.webp" alt="" loading="lazy" decoding="async" class="grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]"/>',
    );
    expect(html(<FotoDeElegir coach={conEspacio} />)).toContain(
      '<span aria-hidden="true" class="grid h-[4.25rem] w-[3.25rem] max-w-full shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]"><b class="font-heading text-[1.625rem] font-normal">R</b></span>',
    );
    expect(html(<FotoDeCoach coach={sinFoto} className={CLS_CLASE(false)} letra={B_CLASE} />)).toContain(
      '<span aria-hidden="true" class="grid h-[5.75rem] w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[999px_999px_0.875rem_0.875rem] bg-surface object-cover object-top lg:h-[5.125rem] lg:w-16 @max-[20rem]/clase:hidden"><b class="font-heading text-[2.375rem] font-normal lg:text-[2.125rem]">C</b></span>',
    );
    expect(html(<FotoDeCoach coach={cami} className={CLS_CLASE(false)} letra={B_CLASE} />)).not.toContain('loading=');
    expect(html(<FotoDeCoach coach={sinFoto} className={CLS_DIA(false, 'bg-card', false)} letra={B_DIA(false)} marca />)).toContain(
      '<span data-foto-coach="true" aria-hidden="true" class="grid shrink-0 place-items-center object-cover object-top h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem] bg-card @max-[19rem]/dia:hidden"><b class="font-heading font-normal text-[1.25rem] lg:text-[1rem]">C</b></span>',
    );
  });
});
```

Si un HTML escrito a mano no coincide con lo que da su copia «antes» (por ejemplo, si React escribiera la marca de otra forma), se corrige **el texto escrito a mano** a lo que da la copia «antes» de 24bac33d, nunca la pieza: la que manda es la comparación con la copia.

- [ ] **Paso 2: correrla y verla fallar.** `P test tests/foto-coach.test.tsx`. Esperado: FALLA al importar, `Failed to resolve import "@/components/panel/foto-coach"`.

- [ ] **Paso 3: el código.**

**3a. Crea `src/components/panel/foto-coach.tsx`:**
```tsx
/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { inicial } from '@/lib/text';

/**
 * La foto de una coach en el panel; sin foto, su inicial en serif sobre el fondo que traiga `className`. Cada lugar arma sus
 * clases (tamaño, esquinas o arco, gris si está cancelada) y las pasa ya hechas: la pieza solo pone el HTML, igual en todos.
 * La usan el boleto (`boleto-clase.tsx`, también las clases del Inicio), elegir coach (`elegir.tsx`, también mover), la
 * clase (`vista-clase.tsx`) y el día (`vista-dia.tsx`). La cabeza de grupo de la semana (`vista-semana.tsx`) tiene otro
 * HTML (sin `<b>`) y se queda con el suyo.
 *
 * `coach` null: el lugar vacío, sin letra (el boleto sin coach). `letra`: las clases de la inicial. `lazy`: la foto se carga
 * al acercarse (las listas largas). `marca`: `data-foto-coach`, con el que el día esconde las fotos cuando no caben.
 */
export function FotoDeCoach({
  coach,
  className,
  letra,
  lazy = false,
  marca = false,
}: {
  coach: { first: string; photo: string | null } | null;
  className: string;
  letra: string;
  lazy?: boolean;
  marca?: boolean;
}) {
  if (coach?.photo)
    return <img data-foto-coach={marca || undefined} src={coach.photo} alt="" loading={lazy ? 'lazy' : undefined} decoding="async" className={className} />;
  return (
    <span data-foto-coach={marca || undefined} aria-hidden className={className}>
      {coach ? <b className={letra}>{inicial(coach.first)}</b> : null}
    </span>
  );
}
```

**3b. `src/components/panel/boleto-clase.tsx`, renglones 68-82** (el comentario del 67 se queda). Antes: la función `Foto` entera (citada en la prueba, `BoletoAntes`). Después:
```tsx
export function Foto({ coach, cancelada, lista }: { coach: CoachView | null; cancelada: boolean; lista: boolean }) {
  const cls = cn(
    'grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top',
    lista
      ? 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]'
      : 'h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]',
    cancelada && 'opacity-70 grayscale',
  );
  return <FotoDeCoach coach={coach} className={cls} letra={cn('font-heading font-normal', lista ? 'text-[1.25rem] lg:text-base' : 'text-[1.625rem]')} lazy />;
}
```
y agrega `import { FotoDeCoach } from './foto-coach';` al final de los `import`. El `eslint-disable` del renglón 1 se queda si el archivo tiene otro `<img>`; si `P lint` dice que ya no hace falta (regla «unused eslint-disable»), se quita.

**3c. `src/app/panel/clases/elegir.tsx`, renglones 104-112.** Antes: `FotoCoach` entera (citada en la prueba, `ElegirAntes`). Después:
```tsx
export function FotoCoach({ coach }: { coach: CoachView }) {
  const cls = 'grid h-[4.25rem] w-[3.25rem] max-w-full shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]';
  return <FotoDeCoach coach={coach} className={cls} letra="font-heading text-[1.625rem] font-normal" lazy />;
}
```
y agrega `import { FotoDeCoach } from '@/components/panel/foto-coach';` con los `@/components/…`. Mismo criterio para el `eslint-disable` del renglón 3.

**3d. `src/app/panel/clases/vista-clase.tsx`.** La función local se llama `FotoDeCoach`, como la pieza: pasa a `FotoEnArco`.
- Renglón 149, antes: `      {!soloSuyas && <FotoDeCoach coach={c.coach} gris={cancelada} />}` · después: `      {!soloSuyas && <FotoEnArco coach={c.coach} gris={cancelada} />}`
- Renglones 196-210, antes: la función `FotoDeCoach` local (citada en la prueba, `ClaseAntes`). Después:
```tsx
function FotoEnArco({ coach, gris }: { coach: ClaseEquipo['coach']; gris: boolean }) {
  const cls = cn(
    'grid h-[5.75rem] w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[999px_999px_0.875rem_0.875rem] bg-surface object-cover object-top lg:h-[5.125rem] lg:w-16',
    // Sin lugar junto a la hora y los tres puntos (letra grande en celular), se va la foto: «con Cami» ya dice quién.
    '@max-[20rem]/clase:hidden',
    gris && 'opacity-70 grayscale',
  );
  return <FotoDeCoach coach={coach} className={cls} letra="font-heading text-[2.375rem] font-normal lg:text-[2.125rem]" />;
}
```
- Renglón 549, antes: `      {l.reserva?.alumna.name.trim().charAt(0).toUpperCase()}` · después: `      {l.reserva ? inicial(l.reserva.alumna.name) : undefined}` (sin reserva, nada, como hoy).
- `import`: `import { FotoDeCoach } from '@/components/panel/foto-coach';` con los `@/components/…` e `import { inicial } from '@/lib/text';` antes de `import { cn } from '@/lib/utils';` (renglón 26).

**3e. `src/app/panel/clases/vista-dia.tsx`, renglones 354-370.** Antes: `FotoCoach` local (citada en la prueba, `DiaAntes`). Después:
```tsx
function FotoCoach({ coach, gris, xl, fondo }: { coach: ClaseEquipo['coach']; gris?: boolean; xl?: boolean; fondo: string }) {
  const cls = cn(
    'grid shrink-0 place-items-center object-cover object-top',
    xl
      ? 'h-[7.75rem] w-24 self-end rounded-[999px_999px_0.875rem_0.875rem] lg:h-[6.75rem] lg:w-[5.25rem] lg:self-center'
      : 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]',
    fondo,
    gris && 'opacity-70 grayscale',
    CON_FOTO,
  );
  return <FotoDeCoach coach={coach} className={cls} letra={cn('font-heading font-normal', xl ? 'text-[2.375rem] lg:text-[2.125rem]' : 'text-[1.25rem] lg:text-[1rem]')} marca />;
}
```
y agrega `import { FotoDeCoach } from '@/components/panel/foto-coach';` con los `@/components/…`. Sus llamadas (410, 461, 481) no cambian.

**3f. `src/app/panel/clases/vista-semana.tsx:494`.** Antes: `          {coach.first.trim().charAt(0).toUpperCase()}` · después: `          {inicial(coach.first)}`, y agrega `import { inicial } from '@/lib/text';` antes de `import { cn } from '@/lib/utils';` (renglón 40). Nada más cambia en `CabezaDeGrupo`.

En los cuatro archivos de 3b-3e, si `P lint` marca el `/* eslint-disable @next/next/no-img-element … */` de arriba como ya innecesario (el archivo ya no tiene `<img>` propio), se quita ese renglón; si no lo marca, se queda. `vista-clase.tsx` y `vista-dia.tsx`: revisa con `grep -n "<img" <archivo>` antes de decidir.

- [ ] **Paso 4: pruebas en verde.** `P test tests/foto-coach.test.tsx tests/boleto-clase.test.tsx tests/clases-elegir.test.tsx tests/text.test.ts`. Esperado: PASAN.

- [ ] **Paso 5: comprobaciones.**
  - `P exec tsc --noEmit -p .`, `P lint`, `P test` (completo): limpios.
  - Que no quede copia:
    - `git grep -n "trim().charAt(0).toUpperCase()" -- src` → un solo renglón: `src/lib/text.ts`.
    - `git grep -n "decoding=\"async\"" -- src/components/panel/boleto-clase.tsx src/app/panel/clases/elegir.tsx src/app/panel/clases/vista-clase.tsx src/app/panel/clases/vista-dia.tsx` → nada (la foto de la coach ya solo la pinta `foto-coach.tsx`; si alguno de esos archivos tiene otro `<img>` que no sea de coach, debe ser el único renglón que salga y se anota en el commit).
    - `git grep -n "data-foto-coach" -- src` → `src/components/panel/foto-coach.tsx`, `src/app/panel/clases/vista-semana.tsx` (los dos de `CabezaDeGrupo`, que se queda) y los selectores CSS o de prueba que ya existían (sin cambio).

- [ ] **Paso 6: commit.**
```
git add src/components/panel/foto-coach.tsx src/components/panel/boleto-clase.tsx src/app/panel/clases/elegir.tsx src/app/panel/clases/vista-clase.tsx src/app/panel/clases/vista-dia.tsx src/app/panel/clases/vista-semana.tsx tests/foto-coach.test.tsx
git commit -m "Base compartida, paso 6: la foto de la coach del panel en una sola pieza (FotoDeCoach) para el boleto, elegir, la clase y el día, con el mismo HTML"
```

- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas en los dos lados). Si sale una foto distinta en las de arriba, la tarea se aparta y se pregunta al usuario; no se acepta la foto.

---

### Tarea 7 · Hojas de la alumna: el velo y el foco al título, una vez
**Depende de:** nada de las tareas 1 a 6, salvo que alguna toque `components/alumna/sheet.tsx` o `modal.tsx`: en ese caso va después de ella. **No toca `espera/mis-clases.tsx`.** · **Turno:** Opus high (piezas de pantallas con dibujo cerrado); revisión Opus high · **Worktree del agente:** (lo pone la sesión)
**Archivos:** Crear: `src/components/alumna/velo.ts`, `src/components/alumna/use-titulo-con-foco.ts`, `tests/alumna-una-vez.test.ts` · Modificar: `src/components/alumna/modal.tsx:1-7,40`, `src/components/alumna/sheet.tsx:1-8,103,222-235`, `src/components/alumna/mis-clases/cancelar.tsx:6,64-69`, `src/components/alumna/mis-clases/quitar-pausa.tsx:5,43-48` · Prueba: `tests/alumna-una-vez.test.ts`
**Fotos que podrían cambiar si algo sale mal:** el velo está detrás de **todas** las hojas y ventanas de la alumna. Las más directas: `cancelar-a-tiempo`, `cancelar-falla`, `cancelar-ya-tarde`, `cancelar-tarde` (`tests/e2e/capturas-2d.alumna.ts:169-191`), `quitar-pausa-*` (`capturas-2d.alumna.ts:151`), `reserva-hecha` (una `AModal`; `capturas-2c.alumna.ts:148`, `:159`; `capturas-4c.alumna.ts:225`) y `sin-clases-aviso` (`capturas-2c.alumna.ts:170`). Esperado: ninguna.
**Se queda, con motivo:**
- `espera/clase-espera.tsx:202` (`EsperaRail`), `mis-clases/cambio-lugar.tsx:315` (`CambioLugarRail`), `reservar/lugar-panel.tsx:188` (`LugarRail`) y `reservar/clase-no-esta.tsx:18` (`ClaseNoEstaRail`) son `useEffect(() => titulo.current?.focus(), [...])`: **enfocan una vez, sin el segundo intento en el cuadro siguiente**. Son columnas de computadora, no hojas, así que nada les devuelve el foco. Pasarlas al gancho les sumaría ese segundo `focus()` un cuadro después, y si la alumna ya tocó otra cosa, le quitaría el foco: eso es comportamiento distinto. Además cada una trae su propia lista (`[props.pantalla, props.momento]`, `[vista]`, `[]`), y pasar una lista que no esté escrita en el renglón la marca `react-hooks/exhaustive-deps`. Es un renglón cada una.
- `espera/mis-clases.tsx:484` (`NoSePudoTarjeta`): es la misma forma sin cuadro siguiente, y además otra tarea toca ese archivo. No se toca.
- `espera/oferta.tsx:105-110`, `mis-clases/cambio-lugar.tsx:223-229` y `reservar/lugar-panel.tsx:109-115`: tienen el cuadro siguiente, pero enfocan **otra cosa** (`verMisClases`, `salida`) y solo con una condición (`if (!yaTomado || final) return;`, `if (c.estado !== 'llena') return;`, `if (!r.llena) return;`), con su propia lista. No son la misma pieza.
- `useFocoAlTitulo` del panel (`components/panel/alumnas/use-pasos-hoja.ts:58-67`): enfoca con `preventScroll` y puede mover el desplazamiento de otra forma. Es del panel y no se une.

**La revisión del campo: como opción, no siempre.** En `ASheetHeader` (`sheet.tsx:226-228`), la revisión mira si `document.activeElement` es un campo dentro de **cualquier** `[role="dialog"]` de la página, no solo de la hoja propia. Cancelar y Quitar la pausa no tienen campos: lo confirma el grep de `<input|<textarea|<select|AInput|Field` en los dos archivos, que solo devuelve imports de otras cosas. Pero desde el código no se puede probar que nunca haya otra hoja con un campo enfocado cuando se abren. Por eso va como opción, `respetarCampo` (por omisión `false`), y solo `ASheetHeader` la pide: cuesta un booleano y deja a las dos ventanas exactamente como hoy.

- [ ] **Paso 1: la prueba que falla.** Crea `tests/alumna-una-vez.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Efecto = { fn: () => void | (() => void); deps: readonly unknown[] | undefined };

/* React de mentira, solo con lo que usan estos ganchos (como tests/hoja-coach.test.tsx): sin DOM ni librería de
   componentes. El efecto se guarda y `montar` lo corre como React: después de pintar, y otra vez solo si cambió algo de
   su lista, limpiando antes el anterior. Las refs y los eventos de efecto duran mientras dura el montaje. */
const h = vi.hoisted(() => ({
  efectos: [] as { fn: () => void | (() => void); deps: readonly unknown[] | undefined }[],
  refs: [] as { current: unknown }[],
  eventos: [] as { fn: (...a: unknown[]) => unknown }[],
  i: 0,
  j: 0,
}));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    h.efectos.push({ fn, deps });
  },
  useRef: (inicial: unknown) => (h.refs[h.i++] ??= { current: inicial }),
  // Como el de React: devuelve siempre una función que llama a la última que se le dio.
  useEffectEvent: (fn: (...a: unknown[]) => unknown) => {
    const caja = (h.eventos[h.j++] ??= { fn });
    caja.fn = fn;
    return (...a: unknown[]) => caja.fn(...a);
  },
}));

import { useTituloConFoco } from '@/components/alumna/use-titulo-con-foco';
import { VELO } from '@/components/alumna/velo';

function montar(pinta: () => void) {
  h.refs.length = 0;
  h.eventos.length = 0;
  let antes: Efecto | undefined;
  let limpiar: void | (() => void);
  const pintar = () => {
    h.i = 0;
    h.j = 0;
    h.efectos.length = 0;
    pinta();
    expect(h.efectos).toHaveLength(1);
    const ahora = h.efectos[0];
    const prev = antes?.deps;
    const cambio = !prev || !ahora.deps || ahora.deps.length !== prev.length || ahora.deps.some((d, k) => !Object.is(d, prev[k]));
    if (cambio) {
      limpiar?.();
      limpiar = ahora.fn();
    }
    antes = ahora;
  };
  pintar();
  return { pintar, desmontar: () => limpiar?.() };
}

describe('el velo de la alumna, una vez', () => {
  it('es el de siempre, carácter por carácter', () => {
    expect(VELO).toBe(
      'fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none',
    );
  });
  it('la hoja y la ventana lo usan y ya no lo escriben', () => {
    for (const r of ['sheet.tsx', 'modal.tsx']) {
      const f = readFileSync(join(__dirname, '..', 'src', 'components', 'alumna', r), 'utf8');
      expect(f, r).toContain('<Dialog.Backdrop className={VELO} />');
      expect(f, r).not.toContain('bg-(--a-veil)');
    }
  });
});

describe('el foco al título de las hojas de la alumna (useTituloConFoco)', () => {
  // Un elemento de mentira: lo justo para `instanceof HTMLElement`, `tagName` y `closest('[role="dialog"]')`.
  class ElementoFalso {
    tagName: string;
    enHoja: boolean;
    constructor(tagName: string, enHoja: boolean) {
      this.tagName = tagName;
      this.enHoja = enHoja;
    }
    closest(sel: string) {
      return sel === '[role="dialog"]' && this.enHoja ? this : null;
    }
  }
  const doc = { activeElement: null as unknown };
  let cuadros: Map<number, () => void>;
  const siguienteCuadro = () => {
    const pendientes = [...cuadros.values()];
    cuadros.clear();
    pendientes.forEach((f) => f());
  };
  let focus: ReturnType<typeof vi.fn>;
  let titulo: RefObject<HTMLElement | null>;
  function Escena({ respetarCampo }: { respetarCampo?: boolean }) {
    useTituloConFoco(titulo, respetarCampo === undefined ? undefined : { respetarCampo });
    return null;
  }

  beforeEach(() => {
    cuadros = new Map();
    let n = 0;
    doc.activeElement = null;
    vi.stubGlobal('HTMLElement', ElementoFalso);
    vi.stubGlobal('document', doc);
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
      cuadros.set(++n, fn);
      return n;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      cuadros.delete(id);
    });
    focus = vi.fn();
    titulo = { current: { focus } } as unknown as RefObject<HTMLElement | null>;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('enfoca el título al montar y otra vez en el cuadro siguiente', () => {
    montar(() => Escena({}));
    expect(focus).toHaveBeenCalledTimes(1);
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('si se desmonta antes del cuadro siguiente, ya no vuelve a enfocar', () => {
    const e = montar(() => Escena({}));
    e.desmontar();
    expect(cuadros.size).toBe(0);
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(1);
  });
  it('solo al montar: volver a pintar no lo enfoca otra vez', () => {
    const e = montar(() => Escena({}));
    e.pintar();
    e.pintar();
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('sin respetarCampo (Cancelar, Quitar la pausa), enfoca aunque haya un campo con el foco, como antes', () => {
    doc.activeElement = new ElementoFalso('INPUT', true);
    montar(() => Escena({}));
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('con respetarCampo (ASheetHeader), no le quita el foco a un campo de una hoja, ni en el cuadro siguiente', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
      focus.mockClear();
      doc.activeElement = new ElementoFalso(tag, true);
      montar(() => Escena({ respetarCampo: true }));
      siguienteCuadro();
      expect(focus, tag).not.toHaveBeenCalled();
    }
  });
  it('con respetarCampo, sí enfoca si el campo está fuera de una hoja o si lo que tiene el foco no es un campo', () => {
    doc.activeElement = new ElementoFalso('INPUT', false);
    montar(() => Escena({ respetarCampo: true }));
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
    focus.mockClear();
    doc.activeElement = new ElementoFalso('BUTTON', true);
    montar(() => Escena({ respetarCampo: true }));
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('con respetarCampo, revisa otra vez en el cuadro siguiente (el campo pudo tomar el foco entre los dos)', () => {
    montar(() => Escena({ respetarCampo: true }));
    expect(focus).toHaveBeenCalledTimes(1);
    doc.activeElement = new ElementoFalso('INPUT', true);
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Paso 2: correrla y verla fallar.** `P test tests/alumna-una-vez.test.ts`. Esperado: FALLA, no existen `@/components/alumna/velo` ni `@/components/alumna/use-titulo-con-foco`.
- [ ] **Paso 3: el código.**

  Crea `src/components/alumna/velo.ts`:

```ts
/**
 * El velo detrás de las hojas y las ventanas de la alumna (`ASheet` en sheet.tsx y `AModal` en modal.tsx): el color
 * `--a-veil`, encima de la página y debajo de la hoja (z-40), y su fundido de 300 ms al abrir y al cerrar. Va en el
 * `className` de `Dialog.Backdrop`. El del panel es otro (`bg-scrim`, kit/sheet.tsx).
 */
export const VELO =
  'fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none';
```

  Crea `src/components/alumna/use-titulo-con-foco.ts`:

```ts
'use client';

import { useEffect, type RefObject } from 'react';

/** ¿Tiene el foco un campo (input, textarea o select) dentro de una hoja o ventana? */
function campoConFoco() {
  const active = document.activeElement;
  return active instanceof HTMLElement && !!active.closest('[role="dialog"]') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
}

/**
 * Al abrir una hoja de la alumna (o al cambiar de paso sin cerrarla), el lector de pantalla y el teclado empiezan en su
 * título (`ref`, con `tabIndex={-1}`). Se enfoca al montar y otra vez en el cuadro siguiente: si el paso cambió porque
 * desapareció el botón que tenía el foco, la hoja se devuelve el foco a sí misma y el segundo intento lo regresa al título.
 *
 * `respetarCampo`: si ya hay un campo con el foco dentro de una hoja (el código, por ejemplo), no se lo quita, ni en el
 * cuadro siguiente. Lo pide `ASheetHeader`. Cancelar y Quitar la pausa no tienen campos y no lo piden.
 *
 * El del panel es otro (`useFocoAlTitulo`, components/panel/alumnas/use-pasos-hoja.ts), con `preventScroll`.
 */
export function useTituloConFoco(ref: RefObject<HTMLElement | null>, { respetarCampo = false }: { respetarCampo?: boolean } = {}) {
  useEffect(() => {
    const enfocar = () => {
      if (respetarCampo && campoConFoco()) return;
      ref.current?.focus();
    };
    enfocar();
    const frame = requestAnimationFrame(enfocar);
    return () => cancelAnimationFrame(frame);
  }, [ref, respetarCampo]);
}
```

  (La lista `[ref, respetarCampo]` no cambia mientras la hoja está abierta: la ref es la misma de `useRef` y el booleano está escrito en cada llamada. Por eso corre solo al montar, como el `[]` de Cancelar y el `[heading]` de `ASheetHeader`.)

  `src/components/alumna/sheet.tsx`:
  - Imports, después de `import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';` (renglón 6): agrega `import { useTituloConFoco } from '@/components/alumna/use-titulo-con-foco';` y `import { VELO } from '@/components/alumna/velo';`. Deja `useEffect` en el import de React: la cabeza fija (renglón 239) lo sigue usando.
  - Renglón 103. Antes:
    ```tsx
            <Dialog.Backdrop className="fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
    ```
    Después:
    ```tsx
            <Dialog.Backdrop className={VELO} />
    ```
  - Renglones 222-235. Antes:
    ```tsx
      // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo.
      // Si ya hay un campo con el foco dentro de la hoja (el código, por ejemplo), no se lo quita.
      useEffect(() => {
        const enfocar = () => {
          const active = document.activeElement;
          const inField = active instanceof HTMLElement && active.closest('[role="dialog"]') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
          if (!inField) heading.current?.focus();
        };
        enfocar();
        // Si el paso cambió porque desapareció el botón que tenía el foco (reservar falló y la clase se volvió a leer), la hoja
        // se devuelve el foco a sí misma: se reafirma en el cuadro siguiente, como «Ver el horario» en `LugarCuerpo`.
        const frame = requestAnimationFrame(enfocar);
        return () => cancelAnimationFrame(frame);
      }, [heading]);
    ```
    Después (en el mismo lugar, antes de `const cabeza = useRef…`, para que los efectos corran en el mismo orden):
    ```tsx
      // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo (y otra vez en el
      // cuadro siguiente: reservar falló y la clase se volvió a leer). Si ya hay un campo con el foco, no se lo quita.
      useTituloConFoco(heading, { respetarCampo: true });
    ```

  `src/components/alumna/modal.tsx`:
  - Imports: después de `import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';` agrega `import { VELO } from '@/components/alumna/velo';`.
  - Renglón 40: el mismo cambio de arriba: `<Dialog.Backdrop className={VELO} />`.

  `src/components/alumna/mis-clases/cancelar.tsx`:
  - Renglón 6. Antes: `import { useEffect, useRef, useState, useTransition } from 'react';` Después: `import { useRef, useState, useTransition } from 'react';`. Antes de esto, `grep -n "useEffect" src/components/alumna/mis-clases/cancelar.tsx` debe dar solo los renglones 6 y 65. Si da otro, se deja `useEffect`.
  - Agrega `import { useTituloConFoco } from '@/components/alumna/use-titulo-con-foco';` después de `import { ATextLink } from '@/components/alumna/text-link';`.
  - Renglones 64-69. Antes:
    ```tsx
      // El lector de pantalla y el teclado empiezan en el título, como en las demás hojas (`ASheetHeader`).
      useEffect(() => {
        titulo.current?.focus();
        const f = requestAnimationFrame(() => titulo.current?.focus());
        return () => cancelAnimationFrame(f);
      }, []);
    ```
    Después:
    ```tsx
      // El lector de pantalla y el teclado empiezan en el título, como en las demás hojas (`ASheetHeader`).
      useTituloConFoco(titulo);
    ```

  `src/components/alumna/mis-clases/quitar-pausa.tsx`: lo mismo. Renglón 5 → `import { useRef, useState, useTransition } from 'react';` (con la misma revisión de `grep -n useEffect`). Agrega el import del gancho después de `import { ATextLink } from '@/components/alumna/text-link';`. Renglones 43-48 → los dos renglones de arriba (el comentario y `useTituloConFoco(titulo);`).
- [ ] **Paso 4: pruebas en verde.** `P test tests/alumna-una-vez.test.ts`. Esperado: PASA, 9 pruebas.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint`, `P test tests/alumna-una-vez.test.ts tests/sheet.test.ts tests/tokens.test.ts`.
  - Que no quede copia: `git grep -n "bg-(--a-veil)" -- src` da solo `src/components/alumna/velo.ts`. `git grep -n "requestAnimationFrame(() => titulo.current?.focus())" -- src` da nada. `git grep -n "useTituloConFoco" -- src` da el gancho, `sheet.tsx`, `cancelar.tsx` y `quitar-pausa.tsx`.
  - Navegador, solo con 6 GB libres y con `tsc` y `lint` en verde: con `git grep -ln "Cancelar\|Quitamos la pausa\|toBeFocused" tests/e2e/*.alumna.ts`, toma los archivos de comportamiento (no los `capturas-*`) y córrelos en una sola invocación: `E2E_PORT=<el del agente> P test:e2e <esos archivos> --project=alumna-telefono --project=alumna-computadora`. Como mínimo van `tests/e2e/avisos-2d.alumna.ts` y `tests/e2e/casos-2f.alumna.ts`. Esperado: en verde. Si una prueba de foco falla, la tarea se aparta: no se ajusta la prueba.
- [ ] **Paso 6: commit.** `git add src/components/alumna/velo.ts src/components/alumna/use-titulo-con-foco.ts src/components/alumna/sheet.tsx src/components/alumna/modal.tsx src/components/alumna/mis-clases/cancelar.tsx src/components/alumna/mis-clases/quitar-pausa.tsx tests/alumna-una-vez.test.ts` y `git commit -m "Base compartida 4b, tarea 7: el velo de la alumna (VELO) y el foco al título de sus hojas (useTituloConFoco), una vez, sin cambiar cómo se ve ni cómo se mueve el foco"`.
- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas). Si sale distinta una de las fotos de arriba, la tarea se aparta y se le pregunta al usuario. No se acepta la foto.

---

### Tarea 8 · El temporizador con pausa de la alumna, una vez
**Depende de:** tarea 3 (toca `espera/oferta-aviso.tsx:100`, la ruta) y tarea 7 (crea `tests/alumna-una-vez.test.ts` con el React de mentira). Los cambios de abajo van en bloques que no tocan el renglón 100 y se ubican por su texto, no por número: la tarea 3 puede moverlos. · **Turno:** Opus high (avisos con dibujo cerrado y temporizador); revisión Opus high · **Worktree del agente:** (lo pone la sesión)
**Archivos:** Crear: `src/components/alumna/use-cuenta-pausable.ts` · Modificar: `src/components/alumna/aviso-listo.tsx:4,63-80`, `src/components/alumna/espera/oferta-aviso.tsx:6,304,348,371,375-383` · Prueba: `tests/alumna-una-vez.test.ts` (se le suma un `describe`)
**Fotos que podrían cambiar si algo sale mal:** `aviso-listo` (`tests/e2e/capturas-2f.alumna.ts:104`, `capturas-4c.alumna.ts:127`), `oferta-flota-dos` (`capturas-2e.alumna.ts:266`). Las fotos no ven el tiempo: lo cuidan las pruebas de abajo y las de navegador del paso 5. Esperado: ninguna.
**Se queda, con motivo:**
- El temporizador del panel (`kit/undo-toast.ts`, `ui/sonner.tsx`): queda fuera del plan.
- `espera/oferta-aviso.tsx:263`, la espera de 400 ms (`FLOTA_ESPERA_MS`): es un `setTimeout` sin pausa ni cuenta de lo que queda, no esta pieza.

**Las tres revisiones que pide el plan:**
1. **Un solo booleano da lo mismo.** En los dos originales, cuando la pausa es verdadera el efecto sale antes, sin poner temporizador y **sin devolver limpieza**. Así que mientras `pausa || saliendo` siga verdadero, cualquier cambio de una de las dos (por ejemplo, `saliendo` de `'sube'` a `'punto'`, o `pausado` que va y viene mientras sale) vuelve a correr un efecto que no hace nada y no limpia nada. Cuando el combinado es falso, las dos valen exactamente lo mismo cada vez: `encima` y `saliendo` son booleanos en `aviso-listo.tsx:65-66`; `pausado` es booleano y `saliendo` es `false | 'punto' | 'sube'` en `oferta-aviso.tsx:295`, cuyo único valor falso es `false`. Por eso `parado = pausado || saliendo !== false` cambia exactamente en los mismos momentos en que el original pone o quita su temporizador.
2. **La lista del efecto.** El original mira `[encima, saliendo]` / `[pausado, saliendo]`; el gancho mira `[parado]`, y por (1) da los mismos temporizadores. `irse` nunca estuvo en la lista porque era un evento de efecto, y `alAcabar` tampoco lo está.
3. **`alAcabar` no reinicia la cuenta.** El gancho lo envuelve en `useEffectEvent`, como hacía cada archivo con `irse`: se llama siempre al último y no entra en la lista. Así, los componentes pasan una función normal. Un evento de efecto no se le pasa a otro gancho: la regla de React lo prohíbe y `react-hooks` lo marca. Una prueba lo comprueba («un alAcabar nuevo en cada pintada…»).

- [ ] **Paso 1: la prueba que falla.** En `tests/alumna-una-vez.test.ts`, agrega al bloque de imports (después de `import { useTituloConFoco } …`):

```ts
import { cuentaPausable, useCuentaPausable } from '@/components/alumna/use-cuenta-pausable';
```

  y al final del archivo:

```ts
describe('la cuenta con pausa de los avisos de la alumna (useCuentaPausable)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  function Escena({ ms, parado, alAcabar }: { ms: number; parado: boolean; alAcabar: () => void }) {
    useCuentaPausable(ms, parado, alAcabar);
    return null;
  }

  it('cuentaPausable: corre lo que queda y, al pararla, descuenta lo que pasó', () => {
    const quedan = { current: 6000 };
    const acabar = vi.fn();
    const parar = cuentaPausable(quedan, acabar);
    vi.advanceTimersByTime(2500);
    parar();
    expect(quedan.current).toBe(3500);
    vi.advanceTimersByTime(60_000);
    expect(acabar).not.toHaveBeenCalled();
    cuentaPausable(quedan, acabar);
    vi.advanceTimersByTime(3499);
    expect(acabar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(acabar).toHaveBeenCalledOnce();
  });
  it('cuentaPausable: si ya no queda nada (o menos de cero), acaba en el turno siguiente, no antes', () => {
    const acabar = vi.fn();
    cuentaPausable({ current: -40 }, acabar);
    expect(acabar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(acabar).toHaveBeenCalledOnce();
  });
  it('acaba a los ms si nada la para', () => {
    const acabar = vi.fn();
    montar(() => Escena({ ms: 6000, parado: false, alAcabar: acabar }));
    vi.advanceTimersByTime(5999);
    expect(acabar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(acabar).toHaveBeenCalledOnce();
  });
  it('parada no cuenta, y al seguir le queda lo mismo que antes de parar', () => {
    let parado = false;
    const acabar = vi.fn();
    const e = montar(() => Escena({ ms: 6000, parado, alAcabar: acabar }));
    vi.advanceTimersByTime(2000);
    parado = true;
    e.pintar();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    parado = false;
    e.pintar();
    vi.advanceTimersByTime(3999);
    expect(acabar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(acabar).toHaveBeenCalledOnce();
  });
  it('parada desde el principio, no pone temporizador', () => {
    const acabar = vi.fn();
    montar(() => Escena({ ms: 6000, parado: true, alAcabar: acabar }));
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(acabar).not.toHaveBeenCalled();
  });
  it('un alAcabar nuevo en cada pintada no reinicia la cuenta, y se llama el último', () => {
    const llamadas: number[] = [];
    let yo = 1;
    const e = montar(() => Escena({ ms: 6000, parado: false, alAcabar: () => llamadas.push(yo) }));
    vi.advanceTimersByTime(3000);
    yo = 2;
    e.pintar();
    vi.advanceTimersByTime(2999);
    yo = 3;
    e.pintar();
    expect(llamadas).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(llamadas).toEqual([3]);
  });
  it('al desmontarse, quita su temporizador', () => {
    const acabar = vi.fn();
    const e = montar(() => Escena({ ms: 6000, parado: false, alAcabar: acabar }));
    e.desmontar();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(acabar).not.toHaveBeenCalled();
  });
});
```

  (Ojo con el caso del «último»: `alAcabar` cierra sobre `yo`, que se lee al llamarlo. Lo que se mide es que no se reinició, porque acaba a los 6000 contados desde el montaje, y que se llama la función de la última pintada. Los temporizadores falsos de Vitest también fingen `Date.now()`, que es lo que descuenta la pausa.)
- [ ] **Paso 2: correrla y verla fallar.** `P test tests/alumna-una-vez.test.ts`. Esperado: FALLA, no existe `@/components/alumna/use-cuenta-pausable`.
- [ ] **Paso 3: el código.**

  Crea `src/components/alumna/use-cuenta-pausable.ts`:

```ts
'use client';

import { useEffect, useEffectEvent, useRef } from 'react';

/**
 * Corre la cuenta con lo que le queda (`quedan.current`, en ms) y devuelve con qué pararla: al pararla, descuenta lo que
 * pasó. Si ya no queda nada, acaba en el turno siguiente. Es lo que hace `useCuentaPausable` en cada tramo sin pausa,
 * suelto para probarlo sin React.
 */
export function cuentaPausable(quedan: { current: number }, alAcabar: () => void): () => void {
  const desde = Date.now();
  const timer = setTimeout(() => alAcabar(), Math.max(quedan.current, 0));
  return () => {
    clearTimeout(timer);
    quedan.current -= Date.now() - desde;
  };
}

/**
 * Una cuenta de `ms` que se pausa mientras `parado` es verdadero y sigue con lo que le quedaba (WCAG 2.2.1): la de los
 * avisos de la alumna (`aviso-listo.tsx`, con el puntero encima o ya saliendo) y la del aviso de la oferta que flota
 * (`espera/oferta-aviso.tsx`, tapado, con el puntero o el foco encima, o ya saliendo). Al acabar llama a `alAcabar`, siempre
 * al último que se le dio: cambiarlo no reinicia la cuenta. `ms` se lee solo al montar: un aviso nuevo es otro montaje
 * (su `key`).
 */
export function useCuentaPausable(ms: number, parado: boolean, alAcabar: () => void) {
  const quedan = useRef(ms);
  const acabar = useEffectEvent(alAcabar);
  useEffect(() => {
    if (parado) return;
    return cuentaPausable(quedan, () => acabar());
  }, [parado]);
}
```

  (El original pone el temporizador con `setTimeout(() => irse(), …)` y en la limpieza lo quita y descuenta. `cuentaPausable` hace lo mismo, en el mismo orden.)

  `src/components/alumna/aviso-listo.tsx`:
  - Renglón 4. Antes: `import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react';` Después: `import { Fragment, useState } from 'react';`. Hoy `useEffect`, `useEffectEvent` y `useRef` solo se usan en los renglones 67-80; confírmalo con `grep -n "useEffect\|useRef" src/components/alumna/aviso-listo.tsx`.
  - Agrega `import { useCuentaPausable } from '@/components/alumna/use-cuenta-pausable';` después de `import { conCorreos } from '@/components/alumna/correo-entero';`.
  - Renglones 67-80. Antes:
    ```tsx
      const quedan = useRef(AVISO_DURA_MS);
      const irse = useEffectEvent(() => {
        if (prefersReducedMotion()) onClose();
        else setSaliendo(true);
      });
      useEffect(() => {
        if (encima || saliendo) return;
        const desde = Date.now();
        const timer = setTimeout(() => irse(), Math.max(quedan.current, 0));
        return () => {
          clearTimeout(timer);
          quedan.current -= Date.now() - desde;
        };
      }, [encima, saliendo]);
    ```
    Después:
    ```tsx
      // Con el puntero encima, la cuenta se pausa y sigue al salir; ya saliendo, no cuenta.
      useCuentaPausable(AVISO_DURA_MS, encima || saliendo, () => {
        if (prefersReducedMotion()) onClose();
        else setSaliendo(true);
      });
    ```

  `src/components/alumna/espera/oferta-aviso.tsx` (cuatro bloques, ninguno en el renglón 100):
  - Import de React (renglón 6). Antes: `import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';` Después: lo mismo sin `useEffectEvent`. Hoy solo se usa en el renglón 348; confírmalo con `grep -c useEffectEvent`, que debe dar 2. **Si la tarea 3 u otra cambió este import** (por ejemplo, quitó `useSyncExternalStore`), solo se quita `useEffectEvent` y lo demás se deja como lo dejó ella. Agrega `import { useCuentaPausable } from '@/components/alumna/use-cuenta-pausable';` después de `import { useHorarioParam } from '@/components/alumna/horario/params';`.
  - Renglón 304. Antes: `  const quedan = useRef(FLOTA_DURA_MS);` Después: se borra el renglón (`conFoco`, en el 305, se queda).
  - Renglón 348. Antes: `  const irse = useEffectEvent(() => {` Después: `  const irse = () => {`. Y su cierre, renglón 371. Antes: `  });` (justo antes de `// También mientras lo tapa una hoja o un menú…`). Después: `  };`. El cuerpo, renglones 349-370, no cambia.
  - Renglones 375-383. Antes:
    ```tsx
      useEffect(() => {
        if (pausado || saliendo) return;
        const desde = Date.now();
        const timer = setTimeout(() => irse(), Math.max(quedan.current, 0));
        return () => {
          clearTimeout(timer);
          quedan.current -= Date.now() - desde;
        };
      }, [pausado, saliendo]);
    ```
    Después (en el mismo lugar, después de `const pausado = …`, para que su efecto corra en el mismo orden respecto a los demás):
    ```tsx
      // Parada mientras está pausada o ya saliendo (`saliendo` solo es falso con `false`).
      useCuentaPausable(FLOTA_DURA_MS, pausado || saliendo !== false, irse);
    ```
- [ ] **Paso 4: pruebas en verde.** `P test tests/alumna-una-vez.test.ts`. Esperado: PASA, 16 pruebas.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint` (sin avisos nuevos de `react-hooks` en los dos archivos), `P test tests/alumna-una-vez.test.ts`.
  - Que no quede copia: `git grep -n "quedan.current -= Date.now()" -- src` da solo `src/components/alumna/use-cuenta-pausable.ts`.
  - Navegador, solo con 6 GB libres, en una sola invocación: `E2E_PORT=<el del agente> P test:e2e tests/e2e/avisos-2d.alumna.ts tests/e2e/casos-fable-2e-espera.alumna.ts --project=alumna-telefono --project=alumna-computadora`. Son el aviso que se pausa con el puntero y el aviso de la oferta que flota. Antes, `git grep -ln "data-aviso\|flota" tests/e2e/*.alumna.ts`, por si hay otro archivo de comportamiento del tiempo de los avisos que no sea `capturas-*`; si lo hay, se suma a la misma invocación.
- [ ] **Paso 6: commit.** `git add src/components/alumna/use-cuenta-pausable.ts src/components/alumna/aviso-listo.tsx src/components/alumna/espera/oferta-aviso.tsx tests/alumna-una-vez.test.ts` y `git commit -m "Base compartida 4b, tarea 8: la cuenta con pausa de los avisos de la alumna en un gancho (useCuentaPausable), con los mismos tiempos"`.
- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas). Si sale distinta una de las fotos de arriba, la tarea se aparta y se le pregunta al usuario. No se acepta la foto.

---

### Tarea 9 · Lo demás de la alumna: una animación repetida y la curva escrita a mano (su vacío se queda)
**Depende de:** la tarea 4 (las dos tocan `avisos/elegir.tsx`; va en fila tras ella), y puede ir junto con la 7 (no comparten archivos). Va **antes de la 10**, porque las dos tocan `tests/tokens.test.ts`. · **Turno:** Opus high (CSS de pantallas con dibujo cerrado); revisión Opus high · **Worktree del agente:** (lo pone la sesión)
**Archivos:** Modificar: `src/app/alumna/alumna.css:196-207,602,627,659,662`, `src/components/alumna/avisos/elegir.tsx:63`, `src/components/alumna/desplegable.tsx:73-74`, `src/components/alumna/escribenos/temas.tsx:90-91`, `tests/e2e/armazon.alumna.ts:163,167,171,175` · Prueba: `tests/tokens.test.ts` (un `describe` nuevo)
**Fotos que podrían cambiar si algo sale mal:** la Red congela las animaciones, así que no ve ni las curvas ni los cuadros clave. Lo cuidan la prueba de texto y `armazon.alumna.ts`. Fotos donde están las piezas: `bandeja-*` y `pagina-nuevos-campana-abierta` (la campana que crece, `capturas-2e-avisos.alumna.ts:100-154`), `camino-linea` (las barras que crecen, `capturas-2d.alumna.ts:461`), `escribenos` y `escribenos-abierto` (temas, `capturas-2f.alumna.ts:236-239`), y la entrada de página en todas las de `alumna-computadora`. Esperado: ninguna.
**Se queda, con motivo:**
- **(a) El vacío.** `SinClases` (`components/alumna/mis-clases/clases.tsx:158-174`) y el vacío de `app/alumna/(app)/mis-clases/camino/lista/page.tsx:45-55` no dan las mismas clases. `cn(TARJETA, 'items-center gap-3.5 py-7 text-center')`, comprobado con `twMerge` en node, da `flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) items-center gap-3.5 py-7 text-center`: `twMerge` **conserva `p-4` y añade `py-7`**. `SinClases` lleva `px-4 py-7`, en otro orden. El cálculo de CSS es el mismo, porque en Tailwind 4 `py-7` va después de `p-4` y gana el alto, pero el atributo `class` del HTML cambiaría en una de las dos pantallas, y la regla pide mismas clases. Además el texto y la acción de `SinClases` salen de `vacio()` y los de la lista están escritos en la página, y el ícono de la lista trae `strokeWidth={2}` escrito. No se une.
- Las curvas del dibujo, distintas de la de la alumna: `cubic-bezier(0.2, 0.8, 0.2, 1)` (`alumna.css:218`), `(0.36, 0.07, 0.19, 0.97)` (`:242`, `:271`), `(0.86, 0, 0.07, 1)` (`:302`), `(0.3, 0.7, 0.2, 1)` (`:378`, `:401`), `(0.3, 0.5, 0.4, 1)` (`:425`), `(0.2, 1.5, 0.4, 1)` (`:444`), `(0.2, 0.7, 0.2, 1)` (`:652`), `(0.2, 1.4, 0.4, 1)` (`:655`).
- Los cuatro `var(--a-ease)` que ya hay en `alumna.css` (`.a-sube`, `.a-pagina` y otros) y los 13 `ease-(--a-ease)` de los componentes no se cambian: ya son token, no copias.

**Por qué `var(--e-ui)` y no `var(--a-ease)`:** `--e-ui` está en el `:root` de `globals.css:36` **y** en el `:root:has([data-alumna])` de `alumna.css:25`, y en los dos vale `var(--e-glide)`. `--a-ease` solo existe donde está la alumna. `tokens.test.ts` («una sola curva con nombre común…») ya fijó `--e-ui` como el nombre común de las dos apps, `src/lib/curva.ts` dice «en clases y CSS se usa el token», y `--a-ease` queda como alias viejo (prueba de «capas»). El valor resuelto es el mismo: `--e-ui` → `--e-glide` → `cubic-bezier(0.16, 1, 0.3, 1)`, y lo prueba el paso 1.

**Ojo con `a-pagina`:** `tests/e2e/armazon.alumna.ts:158-175` mide la entrada de página por su nombre (`getComputedStyle(el).animationName`). Con un solo `@keyframes a-sube`, el nombre pasa a `a-sube`: la prueba de `:175` fallaría y las de `:163`, `:167` y `:171` pasarían siempre, sin medir nada. Por eso se cambian en el mismo commit a `'a-sube'`. Siguen midiendo lo mismo: el `[data-pagina]` solo recibe animación por la clase `.a-pagina`, y las animaciones no se heredan. En `src` nadie más lee el nombre: `git grep -n "a-pagina\|animationName" -- src` solo da la clase en `template.tsx:24` y un comentario. Los píxeles y los tiempos no cambian: mismo `from`, 0.7 s, `var(--a-ease)`, `backwards`.

- [ ] **Paso 1: la prueba que falla.** Al final de `tests/tokens.test.ts`:

```ts
describe('la alumna: una sola animación de subir y la curva con su nombre (4b, tarea 9)', () => {
  // Las capturas no ven ni cuadros clave ni curvas (la red congela las animaciones): esta prueba es la que los cuida.
  const sinComentarios = alumna.replace(/\/\*[\s\S]*?\*\//g, '');
  const regla = (nombre: string) => sinComentarios.match(new RegExp(`\\.${nombre}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  const componente = (ruta: string) => readFileSync(join(__dirname, '..', 'src', 'components', 'alumna', ...ruta.split('/')), 'utf8');

  it('las piezas que suben y la página que entra usan el mismo @keyframes, con el cuerpo de siempre', () => {
    expect(sinComentarios.match(/@keyframes a-pagina\b/g)).toBeNull();
    expect(sinComentarios.match(/@keyframes a-sube\b/g)).toHaveLength(1);
    expect(sinComentarios).toMatch(/@keyframes a-sube\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateY\(24px\);\s*\}\s*\}/);
    expect(regla('a-sube')).toMatch(/^\s*animation:\s*a-sube 0\.6s var\(--a-ease\) calc\(var\(--i, 0\) \* 80ms\) both;\s*$/);
    expect(regla('a-pagina')).toMatch(/^\s*animation:\s*a-sube 0\.7s var\(--a-ease\) backwards;\s*$/);
  });
  it('la curva de la alumna va con su nombre (--e-ui), que vale lo mismo en las dos raíces', () => {
    expect(sinComentarios).not.toMatch(/cubic-bezier\(\s*0?\.16\s*,\s*1\s*,\s*0?\.3\s*,\s*1\s*\)/);
    expect(regla('a-campana-crece')).toContain('animation: a-campana-crece 0.28s var(--e-ui) both;');
    expect(regla('a-avisos-crece')).toContain('animation: a-campana-crece 0.5s var(--e-ui) backwards;');
    expect(regla('a-d2-crece')).toContain('animation: a-d2-crece 0.6s var(--e-ui) var(--a-d, 0.4s) both;');
    expect(regla('a-aparece')).toContain('animation: a-aparece 0.6s var(--e-ui) var(--a-d, 1s) both;');
    // El mismo valor que la curva escrita: --e-ui → --e-glide → cubic-bezier(0.16, 1, 0.3, 1), dentro y fuera de la alumna.
    expect(enAlumna('e-ui')).toBe('var(--e-glide)');
    expect(token('e-ui')).toBe('var(--e-glide)');
    expect(token('e-glide')).toBe(CURVA_UI_CSS);
    expect(CURVA_UI_CSS).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
  });
  it('en las clases de la alumna, también: var(--e-ui) en vez de la curva escrita', () => {
    expect(componente('avisos/elegir.tsx')).toContain(clase('‹transition:transform_.3s_var(--e-ui),background-color_.3s_ease›'));
    for (const r of ['desplegable.tsx', 'escribenos/temas.tsx']) {
      const f = componente(r);
      expect(f, r).toContain(clase("'visible grid-rows-‹1fr› ‹transition:grid-template-rows_.35s_var(--e-ui)›'"));
      expect(f, r).toContain(clase("'invisible grid-rows-‹0fr› ‹transition:grid-template-rows_.35s_var(--e-ui),visibility_0s_linear_.35s›'"));
    }
    for (const r of ['avisos/elegir.tsx', 'desplegable.tsx', 'escribenos/temas.tsx']) expect(componente(r), r).not.toMatch(/\.16,1,\.3,1/);
  });
});
```

  (Las clases de ejemplo van con ‹ ›, como pide el encabezado del archivo, para que Tailwind no las meta al CSS. `CURVA_UI_CSS` y `readFileSync` ya están importados arriba.)
- [ ] **Paso 2: correrla y verla fallar.** `P test tests/tokens.test.ts`. Esperado: FALLAN las tres pruebas nuevas; las demás, en verde.
- [ ] **Paso 3: el código.**

  `src/app/alumna/alumna.css`, renglones 196-207. Antes:
  ```css
  /* Al cambiar de página en computadora el contenido sube. `backwards`: al terminar no queda `transform` (lo `fixed` de dentro no se descoloca). */
  @keyframes a-pagina {
    from {
      opacity: 0;
      transform: translateY(24px);
    }
  }
  @media (width >= 64rem) and (prefers-reduced-motion: no-preference) {
    .a-pagina {
      animation: a-pagina 0.7s var(--a-ease) backwards;
    }
  }
  ```
  Después:
  ```css
  /* Al cambiar de página en computadora el contenido sube, con los mismos cuadros que las piezas (`a-sube`, arriba). `backwards`:
     al terminar no queda `transform` (lo `fixed` de dentro no se descoloca). */
  @media (width >= 64rem) and (prefers-reduced-motion: no-preference) {
    .a-pagina {
      animation: a-sube 0.7s var(--a-ease) backwards;
    }
  }
  ```
  Renglón 602. Antes: `  animation: a-campana-crece 0.28s cubic-bezier(0.16, 1, 0.3, 1) both;` Después: `  animation: a-campana-crece 0.28s var(--e-ui) both;`
  Renglón 627. Antes: `    animation: a-campana-crece 0.5s cubic-bezier(0.16, 1, 0.3, 1) backwards;` Después: `    animation: a-campana-crece 0.5s var(--e-ui) backwards;`
  Renglón 659. Antes: `    animation: a-d2-crece 0.6s cubic-bezier(0.16, 1, 0.3, 1) var(--a-d, 0.4s) both;` Después: `    animation: a-d2-crece 0.6s var(--e-ui) var(--a-d, 0.4s) both;`
  Renglón 662. Antes: `    animation: a-aparece 0.6s cubic-bezier(0.16, 1, 0.3, 1) var(--a-d, 1s) both;` Después: `    animation: a-aparece 0.6s var(--e-ui) var(--a-d, 1s) both;`
  (Los números cuentan como si los renglones 196-207 no se hubieran movido. Si el agente borra primero el bloque de arriba, se ubican por el texto de «Antes».)

  `src/components/alumna/avisos/elegir.tsx:63`: en la cadena, `[transition:transform_.3s_cubic-bezier(.16,1,.3,1),background-color_.3s_ease]` → `[transition:transform_.3s_var(--e-ui),background-color_.3s_ease]`. El resto del renglón no cambia.

  `src/components/alumna/desplegable.tsx:73-74` y `src/components/alumna/escribenos/temas.tsx:90-91` (el mismo cambio en los dos):
  - `[transition:grid-template-rows_.35s_cubic-bezier(.16,1,.3,1)]` → `[transition:grid-template-rows_.35s_var(--e-ui)]`
  - `[transition:grid-template-rows_.35s_cubic-bezier(.16,1,.3,1),visibility_0s_linear_.35s]` → `[transition:grid-template-rows_.35s_var(--e-ui),visibility_0s_linear_.35s]`

  Con `cn` no cambia nada: `twMerge` agrupa las propiedades entre corchetes por su nombre (`transition`), no por su valor.

  `tests/e2e/armazon.alumna.ts`: en los renglones 163, 167 y 171, `expect(await animacion()).not.toBe('a-pagina');` → `expect(await animacion()).not.toBe('a-sube');`. En el 175, `await expect.poll(animacion).toBe('a-pagina');` → `await expect.poll(animacion).toBe('a-sube');`. Y arriba de la prueba (después del renglón 155), un comentario: `// La entrada de página usa los cuadros de las piezas (\`a-sube\`, alumna.css): el [data-pagina] solo la recibe por \`.a-pagina\`.`
- [ ] **Paso 4: pruebas en verde.** `P test tests/tokens.test.ts`. Esperado: PASA todo.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint`, `P test tests/tokens.test.ts`, `P build` (que Tailwind arme las tres clases nuevas con corchetes; búscalas en el CSS de `.next/static/css`, con `grep -o "grid-template-rows .35s var(--e-ui)" -r .next/static/css | head -2`).
  - Que no quede copia: `git grep -n "cubic-bezier(0.16, 1, 0.3, 1)\|16,1,.3,1" -- src` da solo `src/app/globals.css:34` (`--e-glide`) y `src/lib/curva.ts:7`. `git grep -n "@keyframes a-pagina" -- src` da nada.
  - Navegador, solo con 6 GB libres: `E2E_PORT=<el del agente> P test:e2e tests/e2e/armazon.alumna.ts --project=alumna-computadora --grep "la página sube"`. Esperado: en verde.
  - **A mano, en Chrome**, porque las fotos no lo ven, a 1440 y a 390: abrir la campana (crece desde ella), Tu camino (las barras crecen), la meta lograda (aparece), Escríbenos con un tema abierto y cerrado, el interruptor de Avisos, y cambiar de sección en computadora (la página sube). Debe verse igual que en `reservas-2`.
- [ ] **Paso 6: commit.** `git add src/app/alumna/alumna.css src/components/alumna/avisos/elegir.tsx src/components/alumna/desplegable.tsx src/components/alumna/escribenos/temas.tsx tests/tokens.test.ts tests/e2e/armazon.alumna.ts` y `git commit -m "Base compartida 4b, tarea 9: la alumna con un solo @keyframes de subir y la curva por su nombre (var(--e-ui)) en vez de escrita a mano, con los mismos valores"`.
- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida, al final de la tanda D, y la lee la tarea 12 (CI «Red»: 0 distintas). Si sale distinta una de las fotos de arriba, la tarea se aparta y se le pregunta al usuario. No se acepta la foto.

---

### Tarea 10 · Guardas para no volver a copiar y `tokens.test.ts` al día (paso 7, la parte de código)

> **Ya juntado en este plan:** la guarda de «en el cliente» vive en la tarea 4 (`tests/consultas-a-mano.test.ts`), la de «ruta o hija» en la 3 (`tests/rutas-copias.test.ts`) y la de `describedBy` en la 5 (`tests/aria-campo.test.ts`); por eso `sin-copias.test.ts` trae solo cuatro guardas (meses, curva, velo y mayúscula) y no repite ninguna. `EXCEPCIONES` ya va escrita, vacía: medido, tras las tareas 1 a 9 no queda ningún archivo que caiga en estas cuatro búsquedas fuera de su lugar común.

**Depende de:** todas las demás (tareas 1 a 9); corre al final. · **Turno:** pruebas sin dibujo: **Sonnet medium**; revisión Opus high · **Worktree del agente:** (lo pone la sesión)
**Archivos:** Crear: `tests/sin-copias.test.ts` · Modificar: `tests/tokens.test.ts:28-30,230-233` · Prueba: las dos
**Fotos que podrían cambiar si algo sale mal:** ninguna; solo toca pruebas. Esperado: ninguna.
**Se queda, con motivo:** la prueba «la alumna no lee ningún token que cambia el paso 3» (`tokens.test.ts:230-244`) **no se quita**: solo se pone al día su comentario. Pregunta para el usuario, que se anota en el estado: *el paso 3 ya terminó. Hoy esta prueba ya no cuida un cambio en curso: impide que la alumna use los tokens y el kit del panel (`bg-surface`, `shadow-line-ring`, `border-border`…). ¿Se queda como regla («la alumna tiene su capa y no usa la del panel») o se quita?*

- [ ] **Paso 1: las guardas.** Crea `tests/sin-copias.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/* Guardas del plan 4b (base compartida, pasos 6 y 7): cada una falla si vuelve a aparecer una copia de algo que el plan
   dejó en un solo lugar. Recorren src sin git, como «nadie escribe el velo a mano» de tests/tokens.test.ts. Las clases de
   ejemplo van con ‹ › (Tailwind lee tests/; ver el encabezado de tokens.test.ts). */
const raiz = join(__dirname, '..', 'src');
const archivos = (readdirSync(raiz, { recursive: true }) as string[]).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => f.replaceAll('\\', '/'));
const leer = (f: string) => readFileSync(join(raiz, f), 'utf8');
const clase = (s: string) => s.replaceAll('‹', '[').replaceAll('›', ']');
/** Los archivos de src (fuera de `fuera`) donde está el patrón. */
const copias = (patron: RegExp, fuera: readonly string[]) => archivos.filter((f) => !fuera.includes(f) && patron.test(leer(f)));

/**
 * Archivos que pueden tener la copia, con su motivo. Medido sobre 24bac33d con las tareas 1 a 9: quedan vacías. La inicial
 * de `app/alumna/(app)/cuenta/datos/hoja-dato.tsx:115` usa `m[0]` y CAPITALIZAR no la ve; `MONTHS` de `lib/booking/time.ts`
 * son los meses cortos y MESES no los ve; la tarea 9 cambió las cuatro curvas de alumna.css y las tres de componentes; la
 * tarea 7 dejó el velo solo en velo.ts. Un archivo nuevo que caiga en una guarda no se suma aquí: se usa la pieza común.
 */
const EXCEPCIONES: Record<'meses' | 'curva' | 'velo' | 'capitalizar', string[]> = {
  meses: [],
  curva: [],
  velo: [],
  capitalizar: [],
};

const MESES = /(['"`])enero\1\s*,\s*(['"`])febrero\2/;
/** La curva de la alumna, como función de CSS (con espacios o guiones bajos de Tailwind) o como arreglo de Motion. */
const CURVA = /cubic-bezier\(\s*0?\.16[\s_]*,[\s_]*1[\s_]*,[\s_]*0?\.3[\s_]*,[\s_]*1[\s_]*\)|\[\s*0?\.16\s*,\s*1\s*,\s*0?\.3\s*,\s*1\s*\]/;
const VELO = /bg-(?:\(--a-veil\)|\[var\(--a-veil\)\])/;
const CAPITALIZAR = /charAt\(0\)\.toUpperCase\(\)\s*\+\s*[\w.$?()[\]]*\.slice\(1\)/;

describe('las búsquedas encuentran las copias escritas de varias maneras', () => {
  it('los meses', () => {
    for (const s of ["['enero', 'febrero', 'marzo']", '["enero","febrero"]', "[`enero`,\n  `febrero`]"]) expect(s).toMatch(MESES);
    for (const s of ["'enero'", "['febrero', 'enero']", "'Enero', 'Febrero'"]) expect(s).not.toMatch(MESES);
  });
  it('la curva', () => {
    for (const s of ['cubic-bezier(0.16, 1, 0.3, 1)', 'cubic-bezier(.16,1,.3,1)', clase('‹transition:transform_.3s_cubic-bezier(0.16,_1,_0.3,_1)›'), 'ease: [0.16, 1, 0.3, 1]'])
      expect(s).toMatch(CURVA);
    for (const s of ['cubic-bezier(0.22, 1, 0.36, 1)', 'cubic-bezier(0.16, 1, 0.3, 0.9)', 'var(--e-ui)', 'ease-(--a-ease)']) expect(s).not.toMatch(CURVA);
  });
  it('el velo de la alumna', () => {
    for (const s of ['bg-(--a-veil)', clase('bg-‹var(--a-veil)›')]) expect(s).toMatch(VELO);
    for (const s of ['--a-veil: var(--veil);', 'bg-scrim']) expect(s).not.toMatch(VELO);
  });
  it('la primera letra en mayúscula', () => {
    for (const s of ['s.charAt(0).toUpperCase() + s.slice(1)', 'dia.charAt(0).toUpperCase()+dia.slice(1)', 'x.nombre.charAt(0).toUpperCase() + x.nombre.slice(1)'])
      expect(s).toMatch(CAPITALIZAR);
    for (const s of ['s.charAt(0).toUpperCase()', 's.toUpperCase()', 'capitalizar(s)']) expect(s).not.toMatch(CAPITALIZAR);
  });
});

describe('nadie vuelve a copiar lo que el plan 4b dejó en un solo lugar', () => {
  it('los meses en español solo en lib/fechas-es.ts', () => {
    expect(copias(MESES, ['lib/fechas-es.ts', ...EXCEPCIONES.meses])).toEqual([]);
  });
  it('la curva solo en lib/curva.ts y en --e-glide de globals.css', () => {
    expect(copias(CURVA, ['lib/curva.ts', 'app/globals.css', ...EXCEPCIONES.curva])).toEqual([]);
    // En globals.css, solo su declaración: sin ella, no queda ninguna.
    const globals = leer('app/globals.css');
    expect(globals.match(/--e-glide:\s*cubic-bezier\(0\.16, 1, 0\.3, 1\);/g)).toHaveLength(1);
    expect(globals.replace(/--e-glide:\s*cubic-bezier\(0\.16, 1, 0\.3, 1\);/, '')).not.toMatch(CURVA);
  });
  it('el velo de la alumna solo en components/alumna/velo.ts', () => {
    expect(copias(VELO, ['components/alumna/velo.ts', ...EXCEPCIONES.velo])).toEqual([]);
  });
  it('la primera letra en mayúscula solo en lib/text.ts', () => {
    expect(copias(CAPITALIZAR, ['lib/text.ts', ...EXCEPCIONES.capitalizar])).toEqual([]);
  });
  it('cada excepción existe y todavía tiene su copia (si ya no, se borra de la lista)', () => {
    const patrones = { meses: MESES, curva: CURVA, velo: VELO, capitalizar: CAPITALIZAR };
    for (const [guarda, lista] of Object.entries(EXCEPCIONES) as [keyof typeof patrones, string[]][])
      for (const f of lista) {
        expect(archivos, `${guarda}: ${f}`).toContain(f);
        expect(leer(f), `${guarda}: ${f}`).toMatch(patrones[guarda]);
      }
  });
});
```

  `EXCEPCIONES` va vacía, como está escrita. Si una tarea se apartó (regla, punto 2), su copia vuelve: se pone su archivo en la lista de esa guarda, con el motivo «tarea N apartada, espera al usuario». Si los nombres comunes que dejaron las tareas 1, 2, 7 y 9 no son `lib/fechas-es.ts`, `lib/text.ts`, `components/alumna/velo.ts` o la curva de `globals.css`, se cambia la ruta en la guarda, no se agrega excepción.
- [ ] **Paso 2: verlas fallar.** Primero, `P test tests/sin-copias.test.ts`: las búsquedas y las guardas en verde. Si una guarda sale roja, una tarea dejó una copia sin anotarla: se pregunta a la sesión, no se suma a `EXCEPCIONES` por cuenta propia. Luego se planta una copia de cada una en un archivo de prueba:
  ```
  printf "%s\n" "const m = ['enero', 'febrero'];" "const v = 'bg-(--a-veil)';" "const c = 'cubic-bezier(.16,1,.3,1)';" "const t = s.charAt(0).toUpperCase() + s.slice(1);" > <worktree>/src/copia-plantada.ts
  ```
  `P test tests/sin-copias.test.ts`. Esperado: FALLAN las cuatro guardas, cada una con `['copia-plantada.ts']`. Luego `rm <worktree>/src/copia-plantada.ts` y `git status --short` limpio.
- [ ] **Paso 3: `tokens.test.ts` al día.**
  - Renglones 28-30. Antes:
    ```ts
      it('tiene las tres curvas y las cinco duraciones', () => {
        for (const t of ['e-out', 'e-in', 'e-spring', 't-press', 't-fast', 't-base', 't-sheet', 't-slow']) expect(token(t)).toBeTruthy();
      });
    ```
    Después:
    ```ts
      it('tiene sus curvas (las del panel, la de la alumna y la común) y las cinco duraciones', () => {
        for (const t of ['e-out', 'e-in', 'e-spring', 'e-glide', 'e-ui', 't-press', 't-fast', 't-base', 't-sheet', 't-slow']) expect(token(t)).toBeTruthy();
      });
    ```
  - Renglones 230-233 (el comentario de «la alumna no lee ningún token que cambia el paso 3»; la prueba no cambia). Antes:
    ```ts
      it('la alumna no lee ningún token que cambia el paso 3', () => {
        // Fuera de estas carpetas, la alumna importa también `components/publish/spinner.tsx`, que usa `border-border`.
    ```
    Después:
    ```ts
      it('la alumna no lee ningún token que cambia el paso 3', () => {
        // El paso 3 ya terminó: hoy esta prueba no cuida un cambio en curso, sino que la alumna no use los tokens ni el kit del
        // panel (su capa es la suya, alumna.css). Si se queda como regla o se quita lo decide el usuario (plan 4b, tarea 10).
        // Fuera de estas carpetas, la alumna importa también `components/publish/spinner.tsx`, que usa `border-border`.
    ```
- [ ] **Paso 4: pruebas en verde.** `P test tests/sin-copias.test.ts tests/tokens.test.ts`. Esperado: PASA todo.
- [ ] **Paso 5: comprobar.** `P exec tsc --noEmit -p .`, `P lint`, `P test` (todo Vitest: estas pruebas leen todo `src`, y otra tarea pudo dejar algo). Sin navegador: no toca pantallas.
- [ ] **Paso 6: commit.** `git add tests/sin-copias.test.ts tests/tokens.test.ts` y `git commit -m "Base compartida 4b, tarea 10: guardas que fallan si vuelve una copia (meses, curva, velo, mayúscula) y tokens.test.ts al día"`.
- [ ] **Paso 7: Red de panel y de alumna sin cambios.** Se cumple en la única subida (tanda D, al terminar la 11; la lee la tarea 12). Esta tarea no puede cambiar ninguna foto. Si sale una distinta, viene de otra tarea: se aparta esa (con las que dependen de ella) y se le pregunta al usuario.

---

### Tarea 11 · La regla, en `DESIGN_RULES.md` y en `AGENTS.md` (paso 7, la parte escrita)

**Depende de:** las tareas 1 a 10 unidas en `reservas-base-67` (la regla nombra los archivos que ellas crean). **Turno:** la sesión (Opus high); no es código. **Archivos:** `C:\Users\OMARCHI\Documents\Developer\luma\DESIGN_RULES.md` (repo `luma-docs`, no `reservas`) y `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-base-67\AGENTS.md`. **Fotos que podrían cambiar:** ninguna (solo documentos).

- [ ] **Paso 1: la sección 0 de `DESIGN_RULES.md`.** Tres de sus cinco renglones ya tienen respuesta en `CLAUDE.md` y en el código; se llenan **con el texto que el usuario aprobó junto con este plan** (si lo cambió, manda el suyo):

```markdown
- Librería de componentes del panel: shadcn/ui sobre Base UI (`reservas\src\components\ui`), con las piezas propias del panel en `reservas\src\components\kit` y `reservas\src\components\panel`.
- Ruta del archivo de tokens (variables CSS): `reservas\src\app\globals.css` (los de la alumna son alias en `reservas\src\app\alumna\alumna.css`).
- Carpeta única de componentes compartidos: no hay piezas con piel compartida entre el panel y la app de la alumna (cada una sale de su dibujo). Lo común sin estilo vive en `reservas\src\lib` (fechas y textos, rutas, consultas de pantalla, lo que oye el lector, la curva); ver §6, «Una cosa, un solo lugar».
```

  Los otros dos renglones (valores de marca y URL del landing) siguen `[PENDIENTE]`.
- [ ] **Paso 2: la regla, en §6, después de «Componentes».** Texto:

```markdown
### Una cosa, un solo lugar (2026-12-13, 4b; firme)
Lo que el panel y la app de la alumna hacen igual se escribe una vez. Antes de escribir una función, un gancho o una pieza, se busca si ya existe (`git grep`); si existe, se usa o se extiende.
- **Lo que no se ve** (fechas y días en palabras, plural, «a, b y c», primera letra, inicial, rutas, consultas de pantalla, movimiento reducido, «en el cliente», lo que oye el lector, las flechas de un grupo, la curva) vive en `reservas\src\lib` y lo importan las dos caras. Los nombres están en `src\lib\fechas-es.ts`, `text.ts`, `rutas.ts`, `breakpoints.ts`, `use-desktop.ts`, `use-ventana.ts`, `use-en-cliente.ts`, `teclas.ts`, `aria-campo.ts` y `curva.ts`.
- **Lo que se ve no se comparte entre caras** salvo que un dibujo aprobado lo pida: la hoja, el aviso, el botón, los campos, las ligas, la rueda, la foto de la coach y los esqueletos de cada cara salen de su dibujo (D-61 y D-66, entre otros). Dentro de una misma cara, lo que se repite se vuelve una pieza de esa cara.
- **Unir dos copias no puede cambiar lo que se ve.** Si para unirlas habría que cambiar una, se deja como está y se le pregunta al usuario; no se elige la de una cara para las dos.
- `reservas\tests\sin-copias.test.ts` falla si vuelve una copia de lo que ya se unió; la lista de excepciones lleva el motivo de cada una.
```

- [ ] **Paso 3: `AGENTS.md` de `reservas`** (repo público: sin precios ni estrategia). Al final del archivo (hoy tiene «This is NOT the Next.js you know» y «Pruebas y uniones»), una sección corta:

```markdown
## Antes de escribir una función o una pieza
Busca si ya existe (`git grep`). Lo que el panel y la app de la alumna hacen igual vive una vez en `src/lib` (`fechas-es.ts`, `text.ts`, `rutas.ts`, `breakpoints.ts`, `use-desktop.ts`, `use-ventana.ts`, `use-en-cliente.ts`, `teclas.ts`, `aria-campo.ts`, `curva.ts`). Las pieles de cada cara no se comparten: salen de su dibujo. `tests/sin-copias.test.ts` falla si vuelve una copia.
```

- [ ] **Paso 4: commits.** En `luma-docs`: `git -C C:/Users/OMARCHI/Documents/Developer/luma add DESIGN_RULES.md` y commit «Regla: una cosa, un solo lugar (4b, paso 7) y la sección 0 llenada». En `r-base-67`: `AGENTS.md`, commit «Base compartida, paso 7: antes de escribir una función o una pieza, buscarla». Los dos con `grep -ci claude` en 0.
- [ ] **Paso 5: la única subida (cierra la tanda D).** En `r-base-67`, `P exec tsc --noEmit -p .`, `P lint`, `P test` en verde; `git log <punto de partida>..HEAD --format=%B | grep -ci claude` da 0. Subir la rama (solo la rama de la sesión, sin pedir OK, como dice la regla), una sola vez, con las tareas 1 a 10 y el `AGENTS.md` de este paso 4: `git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base-67 push origin reservas-base-67`. El commit de `DESIGN_RULES.md` es de `luma-docs`: no sube a `reservas`. Esperar la CI y la Red con `gh run watch <id> -R omarchii/luma-reservas` en segundo plano; **nunca con `/loop`**. Mientras, se sigue con el estado.

### Tarea 12 · Cierre: leer la Red y dejarla lista para el lote 6

**Depende de:** las tareas 0 a 11 y la subida de la tanda D (tarea 11, paso 5). **Turno:** la sesión (Opus high). **No sube nada:** la rama ya subió una vez; solo se vuelve a subir si la Red obliga a apartar una tarea (regla, punto 2), y entonces una sola vez, con todo lo apartado.

- [ ] **Paso 1: leer** la corrida de la subida de la tanda D. CI en verde y sin «flaky» (`gh run view <id> -R omarchii/luma-reservas --log | grep -i flaky` vacío). La Red, como dice «La regla de este plan», punto 3. Si una foto cambió por la 4b, se aplica el punto 2 (se aparta la tarea y se pregunta).
- [ ] **Paso 2: anotar.** Fila «4b» de `luma\HOJA-DE-RUTA.md` y renglón en «Listas, esperando lote»: «`reservas-base-67` `<commit>` · Lista, espera el lote 6 · CI y Red de la rama en verde, 0 fotos de la 4b». En `RUTA-EJECUCION-2.md`, si hay punto de control de la 4b, marcarlo con fecha y commit. **No se une a `reservas-2` ni se sube `reservas-2`:** lo hace la sesión del lote 6, con el OK del usuario.
- [ ] **Paso 3: el reparto por modelo.** `python C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\herramientas-uso\uso-por-modelo.py <fecha de inicio>` y anotar en el estado el reparto y cualquier agente que corrió con otro modelo, con el motivo.
- [ ] **Paso 4: limpiar.** Borrar los worktrees `r-b67-1` a `r-b67-3` y sus ramas `b67-t*` ya juntadas (no `r-base-67`, que espera el lote). Cerrar los procesos que la sesión dejó sueltos. Si se usó Docker: detener el contenedor propio, `docker ps`, y `wsl --shutdown` solo si no queda ningún contenedor ni candado de otra sesión.


---

## Notas de quien escribió las tareas (para quien las ejecute)

### Tareas 1, 2 y 6

#### Nombres que propongo cambiar

- **`DIAS_ABREV` en `src/lib/fechas-es.ts`: resuelto.** Se propuso `DIAS_CORTOS` (el de `ajustes/horario/logica.ts:15`), pero `src/lib/panel/clases/dia.ts:11` tiene otro `DIAS_CORTOS` con `'LUN'…`; se quedó `DIAS_ABREV` (así está en la tarea 1 y en «Nombres compartidos»). `ajustes/horario/logica.ts` y `bandeja-vista.ts` siguen diciendo `DIAS_CORTOS` por reexportación.
- **`plural(n, una, varias)`**: firma de las copias reales (número primero, singular, plural; devuelve «3 clases» con el número). No hizo falta cambiarla.
- **`diaDeMes`**: lo fija el plan y encaja; en el código se llamaba `birthdayLabel`, `diaMesLargo` y `cumpleanos`, que se quedan como reexportación.
- Sin nombre en el plan y fuera de estas tareas, por si se quieren en otra: `minuscula(s)` (la primera en minúscula: `alumna/mis-clases-textos.ts:12` `lower`, `panel/buscador-destinos.ts:36`, `alumna/(app)/avisos/elegir.tsx:28`, `equipo/historial.ts:59`; cuatro copias iguales), y `MESES_CORTOS` (`dates.ts:3` es copia de `booking/time.ts:8` `MONTHS`; no se puede importar de `time.ts` sin ciclo, se tendría que mover a `fechas-es.ts` o a `dates.ts`).

#### Lo que no verifiqué

- No corrí nada (encargo de solo lectura): ni `tsc`, ni `lint`, ni las pruebas. En particular:
  - Que pasar `MESES` y `DIAS` de la alumna a `as const` (tuplas de solo lectura) no rompa un tipo en algún consumidor que espere `string[]` mutable. Busqué `(DIAS)`/`(MESES)` como argumento y no hay; `tsc` lo confirma en el paso 5. Si alguno falla, la salida es tipar ese parámetro como `readonly string[]` (no cambia nada que se vea) y anotarlo en el commit. Al revés con `DIAS_TITULO` (`string[]`, calculado): `DAYS` de `settings/hours.ts` y `DIAS` de `ajustes/horario/logica.ts` dejan de ser tuplas `as const`; nadie usa su tipo literal (medido en 24bac33d), y si `tsc` marca algo, ese nombre se queda con su arreglo, con motivo (3ñ y 3o).
  - Que las pruebas nuevas puedan importar todos esos módulos en el entorno `node` de Vitest sin base de datos: `devolver.ts`, `clases/dia.ts`, `inicio/fechas.ts`, `alumna/fechas.ts` y `mis-clases-textos.ts` ya los importan pruebas que existen; `secciones.ts`, `hoy-en-entrar.ts`, `settings/hours.ts`, `ajustes/horario/logica.ts`, `calendario-pausa.ts`, `usuarios/puestos/logica.ts`, `app/panel/clases/elegir.tsx` y `components/panel/boleto-clase.tsx` no los revisé uno por uno (de `boleto-clase.tsx` y `elegir.tsx` sí hay pruebas, `tests/boleto-clase.test.tsx` y `tests/clases-elegir.test.tsx`). Si uno arrastra `@/db`, se quita de la prueba esa comparación y se compara la función de `fechas-es.ts` con la copia vieja (que ya está en la prueba).
  - Que React escriba `data-foto-coach="true"` para `data-foto-coach` sin valor, y no agregue nada más alrededor de un `<img>` en `renderToStaticMarkup`: por eso los textos escritos a mano usan `toContain` y lo que manda es la comparación con las copias «antes».
  - Los usos exactos de `cuenta(` en `semana.ts` (conté 5 apariciones con la definición) y de `cap(` en `alumna/horario.ts:90-95`: el paso los cambia todos en el archivo.
  - Las fotos de la Red: nombré los archivos de captura donde salen esos textos y piezas, pero no listé el nombre de cada captura dentro de cada archivo (solo `entrar`, `boleto` y los tres puestos del Inicio).
  - El orden de los `import` que pide el lint del repo: indiqué dónde va cada uno por orden de ruta; si el lint ordena distinto, se acomoda con `P lint --fix` sin tocar otra cosa.
  - `src/lib/booking/notices.ts` y las nueve copias de 3r usaban `Number(date.slice(8))` y ahora `diaConNumero` usa `slice(8, 10)`: iguales con `"AAAA-MM-DD"`; si alguna llamada le pasara una fecha con hora pegada («2026-12-08T…»), la vieja daría `NaN` y la nueva el día. No encontré llamadas así, pero no las revisé todas.

#### Archivos que toca cada tarea (para las tandas)

**Tarea 1** (crea 2): `src/lib/fechas-es.ts` (nuevo), `tests/fechas-es.test.ts` (nuevo), `src/lib/alumna/fechas.ts`, `src/lib/equipo/inicio/fechas.ts`, `src/lib/panel/alumnas/devolver.ts`, `src/lib/panel/alumnas/ficha.ts`, `src/lib/panel/alumnas/secciones.ts`, `src/lib/panel/clases/dia.ts`, `src/lib/panel/clases/semana.ts`, `src/lib/panel/hoy-en-entrar.ts`, `src/lib/booking/notices.ts`, `src/lib/alumna/calendario-pausa.ts`, `src/lib/alumna/cambio-vista.ts`, `src/lib/alumna/mis-clases-textos.ts`, `src/lib/alumna/clase.ts`, `src/lib/alumna/espera-textos.ts`, `src/lib/alumna/mis-clases-vista.ts`, `src/lib/alumna/camino-vista.ts`, `src/components/alumna/congelar/pausa-estado.tsx`, `src/lib/panel/reservar.ts`, `src/lib/equipo/horario.ts`, `src/lib/settings/hours.ts`, `src/app/panel/ajustes/horario/logica.ts`, `src/lib/avisos/bandeja-vista.ts`, `src/lib/dates.ts`, `src/lib/booking/time.ts`. Ninguno de los seis que sumó la revisión (`espera-textos.ts`, `mis-clases-vista.ts`, `pausa-estado.tsx`, `reservar.ts`, y `clase.ts` y `camino-vista.ts`, que son también de la 2) lo tocan la 3 ni la 4.

**Tarea 2** (crea 1): `tests/text.test.ts` (nuevo), `src/lib/text.ts`, `src/lib/fechas-es.ts`*, `src/lib/alumna/clase.ts`*, `src/lib/equipo/inicio/textos.ts`, `src/lib/panel/clases/semana.ts`*, `src/lib/panel/clases/dia.ts`*, `src/app/panel/usuarios/puestos/logica.ts`, `src/app/panel/ajustes/horario/logica.ts`*, `src/app/panel/ajustes/reformers/logica.ts`, `src/app/panel/clases/tira-horas.tsx`, `src/lib/equipo/historial.ts`, `src/components/publish/history-list.tsx`, `src/lib/publish/diff.ts`, `src/lib/alumna/calendario-pausa.ts`*, `src/lib/alumna/fechas.ts`*, `src/lib/alumna/horario.ts`, `src/lib/alumna/mis-clases-textos.ts`*, `src/lib/panel/alumnas/devolver.ts`*, `src/lib/permissions/describe.ts`, `src/app/panel/inicio/te-esperan-textos.ts`, `src/components/alumna/horario/fecha-columna.tsx`, `src/components/alumna/horario/horario-view.tsx`, `src/lib/alumna/camino-vista.ts`*, `src/components/kit/avatar.tsx`, `src/components/shell/person-avatar.tsx`, `src/components/kit/arch-portrait.tsx`, `src/components/panel/figura-lugares.tsx`. (* también los toca la tarea 1: por eso va en fila.)

**Tarea 6** (crea 2): `src/components/panel/foto-coach.tsx` (nuevo), `tests/foto-coach.test.tsx` (nuevo), `src/components/panel/boleto-clase.tsx`, `src/app/panel/clases/elegir.tsx`, `src/app/panel/clases/vista-clase.tsx`, `src/app/panel/clases/vista-dia.tsx`, `src/app/panel/clases/vista-semana.tsx`. Ninguno lo tocan la 1 ni la 2; depende de la 2 solo por `inicial` en `src/lib/text.ts`. Fuera de alcance respetado: no toca `ui/button.tsx`, `ui/sonner.tsx`, `kit/undo-toast.ts`, `publish/spinner.tsx`, `kit/confirm-dialog.tsx`, `shell/breadcrumbs.tsx` ni `globals.css`.

### Tareas 3, 4 y 5

#### Nombres que propongo cambiar

- Ninguno de los que fija el plan: `useEnCliente`, `src/lib/use-en-cliente.ts`, `moverEn` en `src/lib/teclas.ts` y `estaInstalada` en `src/lib/alumna/instalada.ts` sirven tal cual.
- Uno nuevo que agrega la Tarea 4: `INSTALADA_MQ` (la cadena `'(display-mode: standalone)'`) en `src/lib/alumna/instalada.ts`. Hace falta porque `instalar-vista.tsx:22` se suscribe a `change` y necesita la consulta, no el valor. Sigue el estilo de `DESKTOP_MQ`/`VENTANA_MQ`.

#### Lo que no verifiqué

- **Navegadores sin la forma de rango** (Safari antes de 16.4, Chrome antes de 104). Ahí `(width >= 64rem)` y `(width < 64rem)` no valen nunca, y `(min-width: 64rem)` sí vale. En Congelar (`pausa-form.tsx:210`) y Tu camino (`camino-linea.tsx:35`), y en el campo de celular (`phone-field.tsx:72`), el resultado cambiaría solo en esos navegadores. Allí ya se ve todo como celular, porque los `lg:` y `ventana:` de Tailwind 4 se escriben igual, así que el cambio pone el JS de acuerdo con el CSS. En los navegadores que soporta el proyecto da lo mismo. No lo probé en un navegador viejo.
- **El render de más al hidratar** en `te-esperan.tsx` y `phone-field.tsx` (el `null` de servidor de `useDesktop`/`useVentana` frente al `false` de antes). Es un render extra, idéntico al anterior cuando el valor es `false`. No lo medí con el Profiler.
- **`vi.mock('react')` en `tests/use-en-cliente.test.tsx`.** Supuse que `react-dom/server` (fuera de Vite) y el `src` (dentro) comparten el mismo React, porque el mock reparte las exportaciones reales. Si Vitest no lo resuelve así, el segundo `it` falla por la herramienta y no por el código. El primer `it`, el render del servidor, no depende del mock.
- **No corrí ninguna prueba.** Leí los archivos en 24bac33d, y los números de renglón son de ese commit. Si otra tarea de la misma tanda toca uno de estos archivos antes, hay que volver a ubicarlos con `grep -n`.
- **Las líneas `git add` de la Tarea 4** suben carpetas enteras para el puente (por ejemplo `src/components/alumna/avisos` y `src/components/alumna/reservar`). Si otra tarea de la tanda tiene cambios sin confirmar en esas carpetas dentro del mismo worktree, hay que nombrar los 11 archivos uno por uno (están en «Archivos»).

#### Archivos que toca cada tarea (para las tandas)

**Tarea 3:** `src/lib/alumna/host.ts`, `src/lib/alumna/menu.ts`, `src/lib/alumna/safe-return.ts`, `src/components/alumna/espera/oferta-aviso.tsx`, `src/proxy.ts`, `src/lib/notifications/service.ts`, `tests/rutas-copias.test.ts` (nuevo).

**Tarea 4:** `src/lib/use-en-cliente.ts` (nuevo), `src/lib/alumna/instalada.ts` (nuevo), `src/app/panel/clases/dias-celular.tsx`, `src/app/panel/inicio/te-esperan.tsx`, `src/components/alumna/congelar/pausa-form.tsx`, `src/components/alumna/mis-clases/camino-linea.tsx`, `src/components/alumna/phone-field.tsx`, `src/components/use-phone-input.ts`, `src/components/alumna/avisos/campana.tsx`, `src/components/alumna/avisos/push-cliente.ts`, `src/components/alumna/reservar/pon-luma.tsx`, `src/components/alumna/instalar/instalar-vista.tsx`, `src/components/alumna/use-desktop.ts` (se borra), `src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx`, `src/app/alumna/(app)/cuenta/salud/salud-ruta.tsx`, `src/components/alumna/avisos/avisos-pagina.tsx`, `src/components/alumna/avisos/elegir.tsx`, `src/components/alumna/espera/clase-espera.tsx`, `src/components/alumna/horario/carrusel.tsx`, `src/components/alumna/mis-clases/cambio-lugar.tsx`, `src/components/alumna/reservar/clase-no-esta.tsx`, `src/components/alumna/reservar/hecha.tsx`, `src/components/alumna/reservar/lugar-sheet.tsx`, `src/components/alumna/reservar/sin-clases.tsx`, `tests/use-en-cliente.test.tsx` (nuevo), `tests/instalada.test.ts` (nuevo), `tests/consultas-a-mano.test.ts` (nuevo).

**Tarea 5:** `src/lib/teclas.ts` (nuevo), `src/components/kit/pista.tsx`, `src/components/alumna/paquetes/elige.tsx`, `src/components/alumna/espera/mis-clases.tsx`, `src/components/alumna/espera/oferta.tsx`, `tests/teclas.test.ts` (nuevo), `tests/aria-campo.test.ts`.

**Choques entre las tres:** ningún archivo se repite entre las Tareas 3, 4 y 5. Las tres pueden ir a la vez. Ojo con las otras tareas del plan: `oferta-aviso.tsx` (3) importa de `@/lib/breakpoints`, y `espera/mis-clases.tsx` y `espera/oferta.tsx` (5) están junto a `clase-espera.tsx` (4) en la misma carpeta, pero son archivos distintos.

### Tareas 7 a 10

#### Nombres que propongo cambiar

- Ninguno de los que fija el plan. `VELO`, `useTituloConFoco` y `useCuentaPausable(ms, parado, alAcabar)` sirven tal cual. `useTituloConFoco` lleva un segundo argumento opcional, `{ respetarCampo }`.
- Nombres nuevos que no fija el plan: la prueba de las tareas 7 y 8 es `tests/alumna-una-vez.test.ts`, y la función pura de la tarea 8 es `cuentaPausable(quedan, alAcabar)`, como sugería el encargo. Si la sesión prefiere `tests/alumna-ganchos.test.ts`, se cambia en las dos tareas.

#### Lo que no verifiqué

- Si alguna de las tareas 1 a 6 toca `components/alumna/sheet.tsx`, `modal.tsx`, `aviso-listo.tsx`, `alumna.css` o `tests/tokens.test.ts`. Con eso cambian el orden y los números de renglón; el «Antes» de cada cambio sirve para ubicarlos.
- Qué archivos de `tests/e2e` comprueban el foco al abrir Cancelar y Quitar la pausa, y cuáles el tiempo de los avisos. Di los que encontré con grep (`avisos-2d`, `casos-2f`, `casos-fable-2e-espera`) y el grep para completar la lista; no los abrí.
- El renglón exacto de las fotos de la meta lograda (`a-aparece`), del interruptor de Avisos (`avisos/elegir.tsx`) y de dónde sale `desplegable.tsx`. Igual las animaciones salen congeladas en la Red.
- Que `vi.mock('react')` intercepte el `react` que importan `use-titulo-con-foco.ts` y `use-cuenta-pausable.ts` con React 19.3. Ya funciona así en `tests/hoja-coach.test.tsx`, pero no corrí las pruebas nuevas.
- Que `P lint` no marque nada en el React de mentira. `hoja-coach.test.tsx` hace lo mismo sin desactivar reglas, y aquí los ganchos solo se llaman desde componentes con mayúscula.
- Que Tailwind 4 arme las clases de `velo.ts` desde un `.ts`. Debería, porque lee todo `src` y la cadena no cambia; el paso 7 (la Red) lo confirma.
- Los nombres que dejan las tareas 1 a 6 (`lib/fechas-es.ts`, `lib/use-en-cliente.ts`, la función de `lib/text.ts`): los tomé del encargo.

#### Archivos que toca cada tarea

- **Tarea 7:** crea `src/components/alumna/velo.ts`, `src/components/alumna/use-titulo-con-foco.ts` y `tests/alumna-una-vez.test.ts`; modifica `src/components/alumna/sheet.tsx`, `src/components/alumna/modal.tsx`, `src/components/alumna/mis-clases/cancelar.tsx` y `src/components/alumna/mis-clases/quitar-pausa.tsx`.
- **Tarea 8:** crea `src/components/alumna/use-cuenta-pausable.ts`; modifica `src/components/alumna/aviso-listo.tsx`, `src/components/alumna/espera/oferta-aviso.tsx` (después de la tarea 3) y `tests/alumna-una-vez.test.ts`.
- **Tarea 9:** modifica `src/app/alumna/alumna.css`, `src/components/alumna/avisos/elegir.tsx`, `src/components/alumna/desplegable.tsx`, `src/components/alumna/escribenos/temas.tsx`, `tests/tokens.test.ts` y `tests/e2e/armazon.alumna.ts`.
- **Tarea 10:** crea `tests/sin-copias.test.ts`; modifica `tests/tokens.test.ts`.

#### Decidido al juntar

- Resuelto: `DIAS_ABREV` en lugar de `DIAS_CORTOS` en `fechas-es.ts` (choque con `lib/panel/clases/dia.ts:11`); `DIAS_CORTOS` ya no se propone en ningún lado.
- Las dos copias que la tarea 1 deja sin nombre (`minuscula`, 4 copias iguales, y `MESES_CORTOS` de `dates.ts:3`, copia de `MONTHS`) no entran en esta 4b: no estaban medidas al escribir el plan. Si la tarea 0 confirma que son copias exactas, se le preguntan al usuario antes de sumarlas.
- En navegadores sin la sintaxis de rango de las consultas (Safari anterior a 16.4), tres consultas de la tarea 4 darían otro valor. No lo decide la 4b: es la pregunta (5) de «Para el usuario, al aprobar este plan» (`pausa-form.tsx:210`; si no la aprueba, ese renglón se conserva como excepción en `tests/consultas-a-mano.test.ts`).
