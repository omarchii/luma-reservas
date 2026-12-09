# Base compartida, pasos 3 a 5 (la 3d): vestir el panel con la línea — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Pruebas y uniones (2026-12-09, manda sobre lo que diga este plan, en cada tarea y al cerrar cada tanda):** la regla está en `AGENTS.md`, «Pruebas y uniones», y el detalle en la ruta, «Pruebas y uniones: las reglas». El navegador completo y las dos redes corren en GitHub; cada commit se prueba una vez y se une con `--ff-only`.

**Goal:** que el panel del equipo lleve la ropa de la línea (D-29, D-30, bloque 5): el armazón completo con la página de Ajustes y su registro (paso 3), las piezas del kit con la pista (paso 4) y las pantallas que ya están en producción con la ropa del bloque 5 (paso 5).

**Architecture:** se cambia la piel donde vive (tokens de `globals.css`, `components/shell`, `components/kit`, `components/ui`); las pantallas no se reescriben salvo lo que el dibujo pide. La lógica nueva (qué partes ve cada quien, el registro de Ajustes, hija o madre, a dónde regresa la ✕) va en funciones puras con su prueba de Vitest; lo que se ve se comprueba con la red del panel y con la comprobación visual contra el dibujo.

**Tech Stack:** Next.js 16, React, TypeScript, Tailwind 4 (`@container`), Base UI (shadcn), Motion, Vitest, Playwright (red en el contenedor de `test:e2e:hora`).

**Modelo y esfuerzo:** sesión Opus high (plan y código; sin dinero ni migración). Agentes aparte: revisión del plan, Opus high; código de cada tarea, Opus high; revisión de cada tarea, Opus high; comparación con el dibujo al terminar cada paso, Fable medium; resúmenes de lectura, Haiku low. **Si una tarea ve que necesita migración, se detiene y avisa.**

---

## Dónde se trabaja y cómo se corre

- Worktree `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-base`, rama `reservas-base` (salió de `reservas-2` en `6ece967`). Rutas absolutas, **sin `cd`**.
- Todo comando de pnpm: `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base <script>` (abajo, «`pnpm <script>`» quiere decir eso).
- Comprobaciones: `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test` (Vitest), `pnpm build`.
- Navegador: `E2E_PORT=3109`. Red: `pnpm red panel` y `pnpm red alumna` (Docker Desktop encendido; corren en el contenedor a `RED_HORA`, por defecto `2026-12-09 11:00`). **La red del panel cambia a propósito en este plan; la de la alumna no debe cambiar nada.** Pruebas de navegador, red y Postgres van **siempre en fila** (un puerto y una base por worktree).
- Dibujo: carpeta `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05`. Bloque 5: `node herramientas\arma.cjs p5` (37 pantallas, `p5-pantallas.html`); una pantalla: `node herramientas\capta-p5.cjs <carpeta> <id>[@AnchoxAlto][#nombre]` (sin `@`: celular 390, computadora 1280). La línea (Entrar, armazón base): `node herramientas\arma.cjs libre-d`. Valores: los `.css` de `fuente\` en el orden de `CASOS.p5` de `arma.cjs` (lo que va después pisa); mapa de valores ya ubicados en `luma\research\revisiones\base-compartida-3d-mapa.md`, «Dibujo del bloque 5».
- Commits en español, **sin Claude como coautor y sin la palabra en el mensaje**.

## Decisiones que manda este plan

Del usuario, al escribirlo (2026-12-08):
1. **Usuarios / Permisos:** la 3d solo lo mueve a Ajustes › Permisos (sale del menú) y le pone la piel del kit (paso 4). El rediseño del bloque 5 (`perm`, `persona`, `invitar`, puestos) es del plan de Ajustes.
2. **Las direcciones no cambian:** `/panel/estudio`, `/panel/equipo`, `/panel/galeria`, `/panel/publicar`, `/panel/usuarios` siguen igual; el registro de Ajustes las agrupa y «dónde estás» dice «Ajustes › Estudio». En pantalla, Usuarios se llama «Permisos».
3. **El menú cerrado o abierto se guarda en una cookie** (`luma_menu`, por aparato, como `luma_letra`); sin migración.
4. **Entrar sin la barra de «Hoy»** en el paso 4: se visten Entrar, Olvidé, Poner contraseña y Confirmar correo con la línea y la foto; la barra de «Hoy» queda pendiente (anotar en `PENDIENTES-FABLE.md`/estado) para cuando exista el horario de siempre (2b).
5. **Respuestas a las dudas** (`luma\research\revisiones\base-compartida-3d-dudas.md`, 2026-12-08, sesión 2; mandan sobre cualquier otra cosa de este plan). Todas como se recomendó salvo la 17 y la 20; las 8 técnicas, aprobadas. Lo que cambia cada una:
   - **1.** Lo que llega o se va entero dura lo del dibujo (la hoja 0,5 s, la barra del celular que se esconde 0,36 s, la campanita 0,7 s); lo que responde a un toque, 250 ms o menos. Es excepción escrita en `DESIGN_RULES.md` §6, «Movimiento».
   - **2.** «Ajustes» no lleva número en el menú; el número va dentro, en el renglón de Equipo («1 cambio por revisar»), y en Avisos.
   - **3.** En computadora, «Ver mi página» y «Cerrar sesión» no van en el menú: quedan en Ajustes (cabecera de «Tu página»), en «Más» del celular y en Cuenta.
   - **4.** La pastilla «Publicar» sale de arriba desde ya: en computadora en la 3.5, en celular en la 3.6. A Publicar se llega por el renglón de Ajustes con su número, por el «Listo… Publicar» y por el Inicio; el panel lateral de Publicar se sigue abriendo desde el Inicio en computadora (lo monta `PublishReview`, 3.5).
   - **5.** «Ctrl K» con el beige claro del dibujo (`--hueso`, `#ece5d6`), no con la arena.
   - **6.** Se guarda con un botón al final de la pantalla (apagado con «Cambia algo primero», sin «Descartar») en Estudio, la ficha, Mi perfil y Cuenta; si sales con cambios sin guardar, pregunta, **una sola pregunta**: la hoja «¿Salir sin guardar?» de `PreguntaAlSalir`, igual por un enlace que por la ✕ o el gesto de regresar (`useRegresar` llama `pedirSalir`; el botón Atrás del navegador no pregunta y cerrar la pestaña deja el aviso del navegador). La 4.8 crea `BotonGuardar` y `PreguntaAlSalir` (`src/components/kit/guardar.tsx`); cada pantalla del paso 5 los estrena y, mientras tanto, la barra de hoy solo cambia de ropa; el paso 5 la borra cuando queda sin usos.
   - **7.** «Quitar del equipo» pregunta antes en una hoja; después sale «Listo» con la liga a Publicar.
   - **8.** Las solicitudes de cambio de una coach: la pantalla de hoy con la ropa nueva (si se quiere en hoja, se dibuja aparte con Fable).
   - **9.** «Invitar al panel» desde la ficha llega con el nombre ya escrito.
   - **10.** Horario de atención: en la pantalla, el resumen como el dibujo; «Cambiar» abre la ventana de hoy, día por día.
   - **11.** Cada publicación dice «· N cambios», como el dibujo (se cuenta en el servidor; cambio chico).
   - **12.** «Acomodar» una foto, en computadora, en la columna derecha.
   - **13.** El aviso «Listo» va arriba y baja al aparecer (en computadora al centro, y mientras está esconde la barra de buscar).
   - **14.** Los avisos de estado con ícono en tierra y letra en carbón o gris; el verde y el café se quitan en el paso 6; el rojo, solo para lo que no tiene vuelta.
   - **15.** Textos de Entrar y «Olvidé» como el dibujo, también el de la cuenta desactivada («Pídele a Gerencia que la active de nuevo»); «Te lo mandamos» no nombra el correo.
   - **16.** Avisos sin el filtro «Todos / Sin leer» ni botón por aviso: se toca el renglón, el punto tierra marca lo no leído y queda «Marcar todos como leídos».
   - **17. (distinta de lo recomendado)** Avisos con el tiempo en cada uno y sin títulos de día: del día, «Hace N min» / «Hace N h»; del día anterior, «Ayer»; más viejos, la fecha corta («Lun 7 dic»).
   - **18.** Mi perfil de la coach conserva «Ver mi tarjeta», corregir mientras Gerencia revisa, «Corregir y mandar otra vez» y «Hoy / Como quedaría» (en pista), y suma «Ver mi página» abajo.
   - **19.** Cuenta: «Cambiar» el nombre abre una hoja «Cambiar tu nombre», como la de la contraseña.
   - **20. (distinta de lo recomendado)** Cambiar la contraseña con los tres campos del dibujo: «La de hoy», «La nueva», «La nueva, otra vez».
   - **21.** Cuenta: «Quitar» la foto, como liga junto a «Cambiar».
   - **22.** Cuenta de Gerencia: el correo sin «Cambiar», con el renglón «Para cambiarlo, pídeselo a Soporte».
   - **23.** Cuando «Ver como» termina solo: la misma tarjeta de abajo con «"Ver como" terminó» y «Volver a mi panel».
   - **24.** «Tu página» va primero en Ajustes y también en el buscador.
   - **25.** Mi perfil conserva, con la ropa nueva, el renglón de qué cambio se mandó y en qué quedó.
   - **Además:** «Ver cómo se ve» de Estudio queda solo en computadora, como el dibujo (la 5.3 lo quita del celular).
   - **Técnica 1.** «Más» aún no sale con nadie (Clases y Alumnas sin pantalla): se compara a mano con el dibujo y se revisa cuando la 2b prenda Clases (anotado en la ruta).
   - **Técnica 2.** Avisos en computadora sin «dónde estás» mientras siga siendo página; en el paso 5 pasa a la hoja de la campana.
   - **Técnica 3.** Regresar deslizando: empieza a menos de 24 px de la orilla, recorre 72 px y se mueve el doble de lado que de alto; se ajusta tras probarlo en un iPhone y un Android.
   - **Técnica 4.** Entre el paso 3 y el 4, «dónde estás» y el título chico se repiten en Estudio, Equipo y las demás; lo arregla el paso 4.
   - **Técnica 5.** La captura del dibujo de Entrar (`libre-d`) se mira abierta en el navegador; no se le suma captura automática.
   - **Técnica 6.** Poner contraseña y Confirmar correo (sin dibujo): mismo armazón y piezas que Entrar, avisos al centro (D-30) y sus textos de hoy.
   - **Técnica 7.** La tarjeta del Inicio solo pierde el `#fffdf8` y su anillo pasa a pieza con nombre; lo demás, hasta el Inicio dibujado.
   - **Técnica 8.** **Una sola curva, la de la alumna** (`cubic-bezier(0.16, 1, 0.3, 1)`, `--e-glide`): en CSS, `--e-ui` (Tailwind `ease-ui`); en código (Motion o `el.animate`), `CURVA_UI` (arreglo) y `CURVA_UI_CSS` (texto) de `src/lib/curva.ts`, que crea la 3.1 con su prueba. Ningún efecto escribe una curva a mano; la del dibujo (`[0.22, 1, 0.36, 1]`, `--cv`) no se usa.

Ya decididas (no se preguntan): D-29, D-30, D-45 a D-49, D-54 (poco texto, el error va solo), **D-55** («dónde estás» en computadora en toda pantalla que no se abre desde el menú), **D-56** y `DESIGN_RULES.md` §6 («la ✕ regresa de donde venía», también en el panel), la regla «Regresar con un gesto» y las de `luma\research\revisiones\decisiones-base-compartida-2026-12-07.md`: el panel conserva la letra grande (tokens nuevos en `rem`); una sola curva, `--e-ui` (en código, `CURVA_UI` / `CURVA_UI_CSS`; técnica 8), que en el panel pasa a la de la alumna en el paso 3; `text-muted-ink` se arregla en el paso 3; estados `ok`/`warn`/`err` en letra o ícono, nunca en cajas, el rojo `#a23b2d` solo para lo que no tiene vuelta; aro de foco tierra; el panel solo con `#9c5449`; `--on-hi` a marfil y los fondos `#fffdf8` a blanco; la arena solo para lo elegido, lo activo y lo ocupado; los campos en blanco con contorno.

**Fuera de este plan, con motivo:** la barra de la alumna que se esconde al bajar y el regresar deslizando de la alumna (pregunta 12 y regla del 2026-12-07): el gancho queda común y listo, pero la alumna lo adopta en C8/3b, que es la sesión que cambia la alumna (si lo pone la 3d, cambia la red de la alumna y choca con la 3b). Las copias de «ruta o hija» y de `describedBy` dentro de `src/lib/alumna` y `src/components/alumna`, por la misma razón. Temporizador común de los avisos (paso 6). Unir piezas repetidas del kit y de la alumna (pasos 6 y 7, ola 4b).

## Nombres compartidos (los usan varias tareas; no se cambian sin cambiar todas)

Al juntar las cuatro partes (2026-12-08) se comprobaron contra el detalle de cada tarea; lo que se unificó está en `luma\research\revisiones\base-compartida-3d-juntar.md`. Manda el detalle de la tarea que crea cada nombre.

**Paso 3: armazón**

- `src/lib/panel/ajustes-registro.ts` (lo crea la **3.2**, porque `partesDe` necesita `veAjustes`; la 3.3 le suma `avisoDeRenglon`):
  - `GRUPOS_AJUSTES` en orden: «Tu página», «Las clases», «Lo que vendes», «Las reglas», «La app y el equipo» («Tu página» arriba, como el dibujo, `p5-v2.js:76`). `type GrupoAjustes`.
  - `RENGLONES_AJUSTES: readonly RenglonAjustes[]` con `{ clave, grupo, etiqueta, href, anyOf, icono: NavIcon, existe }`. La 3d pone: Tu página → Estudio (`estudio.ver`, `/panel/estudio`), Equipo (`equipo.editar`, `perfil.aprobar`), Galería (`galeria.editar`), Publicar (`web.publicar`); La app y el equipo → Permisos (`cuentas.gestionar`, `/panel/usuarios`). Cada plan siguiente suma los suyos aquí.
  - `renglonesPara(perms, lista?)`, `gruposPara(perms): GrupoVisible[]` (`{ grupo, renglones }`, sin grupos vacíos) y `veAjustes(perms)`.
  - `ajusteDe(pathname)`: el renglón al que pertenece una ruta (para «dónde estás»: `Ajustes › Estudio`).
  - `avisoDeRenglon(clave, { porRevisar, porPublicar }): AvisoDeRenglon | null` (3.3): lo único que dice un renglón además de su nombre («N cambios por revisar» de Equipo; el número de Publicar). Los números del menú se quitan en la 3.2.
- `src/components/shell/nav-items.ts` (3.2):
  - `type NavIcon` (un ícono por destino; los dibuja `NAV_ICONS` en `nav-icons.ts`), `type Parte = 'inicio' | 'clases' | 'alumnas' | 'mi-perfil' | 'ajustes' | 'cuenta'` y `PARTES: readonly ParteDef[]` con `{ parte, href, etiqueta, icono, anyOf, existe }`, en el orden de `partesDe` del dibujo (`fuente\p5-cuentas.js:19-26`). `existe: false` para Clases y Alumnas (aún sin pantalla): no salen. `AVISOS_HREF`, `isActive`.
  - `partesDe(perms, { conPendientes? })` (Ajustes sale si `veAjustes(perms)`; Clases dice «Mis clases» a quien no ve todas).
  - `barraDe(partes): { barra; mas }`: cuatro o menos, todas; más, las tres primeras y «Más». `menuDe(partes): { arriba; abajo }` (abajo, tras la línea, Ajustes y Cuenta).
  - `esDelMenu(pathname)`, `parteDe(pathname)` (la parte encendida; en un renglón de Ajustes, Ajustes), `iconoDeRuta(href)`.
  - `searchSections` y `searchesPeople` los deja la 3.2 y **los borra la 5.21** (los reemplazan `destinosDeBusqueda` y `buscaPersonas`).
- `src/lib/panel/donde-estas.ts` (3.4): `type Miga = { etiqueta; href? }`, `NOMBRES_DE_HIJAS` (los que antes eran `CHILD_LABELS`), `migasDe(pathname, nombre?)` (`[]` para las del menú; D-55) y `madreDe(pathname)` (D-56). Usa `bajoRuta` de la 2c.
- `src/lib/panel/regresar.ts` (3.4): la pila de rutas en `sessionStorage` (`PILA_KEY = 'luma_pila'`, `PILA_MAX`, `leerPila`, `iniciarPila`, `apilar`, `hayAnterior`). `src/components/shell/use-regresar.ts`: `usePilaDeRutas()` (el armazón alimenta la pila) y `useRegresar()` (la ✕ y el gesto: `router.back()` si hay pantalla anterior en el panel; si no, `router.push(madreDe(pathname))`; desde la 4.8, antes de salir pide `pedirSalir`, y con cambios sin guardar pregunta con la hoja de `PreguntaAlSalir`).
- `src/lib/use-esconder-al-bajar.ts` (3.4): `useEsconderAlBajar({ umbral?, activo? }): boolean` (`true` = escondida), con `escondidaTras` y `UMBRAL_BAJAR`; con menos movimiento no se esconde. Común: la alumna lo podrá usar en C8.
- `src/lib/use-regresar-deslizando.ts` (3.4): `useRegresarDeslizando(alRegresar, { activo })`, con `esDeslizarParaRegresar`, `ORILLA` (24) y `DISTANCIA`; no se activa con una hoja abierta ni dentro de `[data-desliza]`.
- `src/lib/panel/menu-cookie.ts` (3.5): `MENU_COOKIE = 'luma_menu'`, `menuCerradoDe(valor)`, `cookieDelMenu(cerrado)`; la lee `src/app/panel/layout.tsx`.
- `--menu-w` (3.5): en el `style` de la raíz del armazón (`div[data-shell]`), `14.5rem` abierto y `6rem` cerrado (en rem, como la columna del menú: con la letra grande o más grande la columna crece y `--menu-w` con ella); la barra de guardar del paso 4 se centra con él, con respaldo `var(--menu-w,14.5rem)` (no `232px`).
- `src/components/kit/renglon-liga.tsx` (3.3): `RenglonLiga({ href, icono?, titulo, detalle?, numero?, ariaLabel?, className? })`, el renglón que se toca y se pinta (Ajustes; la ficha en la 5.5). Las dos columnas sin huecos no son pieza: Ajustes usa columnas de CSS.
- Tokens (3.1), **alias** de los neutros que ya existen (el valor vive una vez): `--surface: var(--paper)`, `--line: var(--hair)`, `--line-2: var(--edge)` (`--color-line-2`), `--arena: var(--sand)` (`bg-arena`), `--muted-ink: var(--ink-soft)` con `--color-muted-ink` (no se crea `--t2`), `--card-shadow: var(--sh-card)` (`shadow-card` ya existía), `--on-hi: var(--bg)` (marfil), `--e-ui` del panel = `var(--e-glide)` (Tailwind `ease-ui`); y en `@theme inline`, `--color-line` y `--color-hi` (al juntar: `border-line` y `text-hi` hoy no pintan). Nuevos con valor: `--hueso: #ece5d6` (`bg-hueso`; **solo aquí**: el 4.3 y la 5.1 ya no lo crean) y la animación `@keyframes luma-entra` (sube 8 px). Los nombres de la 2c siguen: `shadow-line-ring`, `bg-scrim`, `isDesktop`, `prefersReducedMotion`, `useDesktop`, `describedBy`, `bajoRuta`, `CERRAR_CIRCULO`. `text-irreversible` (`#a23b2d`) ya existe hoy (`globals.css:40,64`).
- `src/lib/curva.ts` (3.1; técnica 8): `CURVA_UI = [0.16, 1, 0.3, 1] as const` (la de la alumna, `--e-glide`) y `CURVA_UI_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)'`. **La única curva de los efectos del panel:** en clases, `ease-(--e-ui)` / `ease-ui`; en `@keyframes` y `animation`, `var(--e-ui)`; en Motion (`animate`, `transition.ease`), `CURVA_UI`; en `el.animate`, `CURVA_UI_CSS`. Ninguna tarea escribe `cubic-bezier(…)` ni un arreglo de curva a mano; `tests/tokens.test.ts` comprueba que `CURVA_UI` y `--e-glide` digan lo mismo.
- `PublishReview` (3.5, en `components/publish/publish-header.tsx`; respuesta 4): monta solo el panel lateral de Publicar (`PublishDrawer`), que abren el Inicio y las solicitudes con `openReview`. `PublishPill` y `PillBody` se borran en la 3.6; `pillText` se queda.

**Paso 4: kit**

- `src/components/kit/pista.tsx` (4.2): `Pista` (sustituye a `Segmented`; mismas props de radiogroup), `type PistaOpcion`, `moverEn`; `pista-estilos.ts`: `PISTA`, `PISTA_OPCION`, `PISTA_OPCION_ON`, `PISTA_OPCION_OFF`, `PISTA_ELEGIDA`, `PISTA_ELEGIDA_LIGA`. `segmented.tsx` y `segmented-styles.ts` se borran.
- `src/lib/utils.ts` (4.1): `esMezclaDeSombras`; `cn` reconoce `shadow-soft`, `shadow-lift` y las mezclas.
- `buttonVariants` (4.4): variante nueva `icono`; tamaño `icon` = 44; `link` es la liga de texto (`.c-tx`).
- `globals.css` (4.3): `.rise` = `luma-entra` (de la 3.1) en .25 s con `--i` × 50 ms (`@keyframes luma-rise` se borra); `.mece` (`luma-mece`). `.luma-skel` y `luma-shimmer` **se quedan** (los usa la 5.19); `.shake` se va.
- `src/components/kit/arco.tsx` (4.6): `Arco({ icon?, enTarjeta?, className? })`, el arco con su ícono; lo usan `EmptyState` (4.6), Galería (5.6) y Publicar al día (5.7). `EmptyState` (4.6) es el vacío con el arco; la 5.14 le suma `enTarjeta` y `sinArco`.
- `src/components/kit/guardar.tsx` (4.8; respuesta 6): `BotonGuardar({ cambios, guardando, apagado?, texto?, textoGuardando?, sinCambios?, form?, className? })`, `PreguntaAlSalir({ cambios, form? })`, `textoGuardar(…)`, `destinoAlSalir(clic, enlace, aqui): string | null`, `enfocarElError()`, `CAMBIA_ALGO_PRIMERO`, `GUARDAR_ATTR` (`data-guardar`), y **una sola pregunta al salir**: `registrarSalida(pregunta: (salir: () => void) => void): () => void` (lo llama `PreguntaAlSalir` mientras hay cambios) y `pedirSalir(salir: () => void): boolean` (lo llama `useRegresar`: con cambios abre la misma hoja «¿Salir sin guardar?» que un enlace y da `true`; sin cambios, `false` y se sale). La 4.8 también suma `pedirSalir` a `useRegresar` (3.4); la 5.17 le quita la rama de la barra. En el panel no hay `window.confirm`.
- `src/components/auth-layout.tsx` (4.9): `AUTH_FORMA`, `AUTH_CAMPO`, `AUTH_BOTON`, `AUTH_LIGA`; `AuthHeading` con `centered`.

**Paso 5: pantallas**

- 5.1: `ConLado` (`kit/con-lado.tsx`; la usan Equipo, Galería, Publicar y Mi perfil en la 5.20), `Entra` (`kit/entra.tsx`: solo pone `.rise` con `--i`; no es otra animación), `PageHead` con `eyebrowPhoneOnly`, `Sheet` con `icon` (el círculo de D-33; no lo pone el 4.7), `listoPublicar`/`SALE_AL_PUBLICAR`/`GERENCIA_PUBLICA` y `useListoPublicar` (`components/publish/`).
- 5.11: `RenglonDato`, `RENGLONES`, `TITULO_TARJETA` y `LIGA` (`kit/renglon-dato.tsx`). `LIGA` es la liga suelta; dentro de `Button` es `variant="link"` (4.4), con los mismos valores.
- 5.12 y 5.13: `mecidaDe`, `esPrimeraVez`, `olvidarCampana`, `almacenDeSesion`, `CLAVE_CAMPANA` (`lib/panel/campanita.ts`); `useCampanita`, `EVENTO_CAMPANA`, `CAMPANA`, `nombreCampana`, `useCampanaQueSeMece`.
- 5.14: `NoAccess({ icono?, titulo?, texto?, ir? })` sobre `EmptyState`.
- 5.15: `MasContenido`; `MoreSheet` conserva la firma de la 3.2 (`{ open, onOpenChange, items, pathname, person }`).
- 5.16: `cuandoAviso(at, ahora)` («Hace N min», «Ayer», «Lun 7 dic»; respuesta 17), `avisosDe(items, ahora, urlDeFoto)`, `hayNuevos`, `AvisoFila` (con `cuando`, sin títulos de día; `lib/panel/avisos-fila.ts`), `AvisosLista({ avisos, alAbrir })`, `MarkAllReadButton({ titleId, alTerminar })`.
- 5.19: `avisosDeLaCampanaAction`, `AvisosDesplegable`; `NotificationBell({ count, modo })`.
- 5.21: `destinosDeBusqueda(perms)` y `buscaPersonas(perms)` (`lib/panel/buscador-destinos.ts`); el buscador pone «Tu página» **primero**, como Ajustes (respuesta 24; su dibujo, `BU5`, la ponía al final).

## Tareas, dependencias y archivos

Rutas relativas a `src/` y `tests/` del worktree. «Paso N unido» = todas sus tareas con su revisión y la comparación de Fable.

| Tarea | Qué | Depende de | Archivos que toca |
|---|---|---|---|
| **3.1** | Tokens de la línea (alias, `--hueso`, `luma-entra`, `--on-hi`, curva) y la curva en código (`CURVA_UI`) | — | `src/app/globals.css`, `tests/tokens.test.ts`, crea `src/lib/curva.ts` |
| **3.2** | Partes del menú y de la barra por permisos; el registro de Ajustes; Usuarios sale del menú; sin números en el menú | — | crea `src/lib/panel/ajustes-registro.ts`, `tests/ajustes-registro.test.ts`; reescribe `src/components/shell/{nav-items.ts,nav-icons.ts,dock.tsx,more-sheet.tsx,phone-bottom.tsx}`, `tests/nav.test.ts`; toca `src/components/shell/{side-nav,shell,breadcrumbs,command-palette}.tsx`, `src/app/panel/layout.tsx`, `tests/rutas.test.ts`, `tests/e2e/capturas-panel.spec.ts` |
| **3.3** | La página de Ajustes y `RenglonLiga` | 3.2 | `src/lib/panel/ajustes-registro.ts` (`avisoDeRenglon`), `tests/ajustes-registro.test.ts`, crea `src/app/panel/ajustes/{page,ajustes-lista}.tsx`, `src/components/kit/renglon-liga.tsx`; `tests/e2e/capturas-panel.spec.ts` |
| **3.4** | «Dónde estás» (D-55), la pila y la ✕ (D-56), esconder al bajar y regresar deslizando (lógica y ganchos) | 3.2, 3.3 | crea `src/lib/panel/{donde-estas,regresar}.ts`, `src/components/shell/use-regresar.ts`, `src/lib/use-esconder-al-bajar.ts`, `src/lib/use-regresar-deslizando.ts`, `tests/{donde-estas,regresar}.test.ts`; toca `src/components/shell/breadcrumbs.tsx` |
| **3.5** | Armazón de computadora: menú 232/96 con la cookie y `--menu-w`, sin marco beige, la campana y «Buscar o ir a…» (sin la pastilla de Publicar), 108 de aire, migas | 3.1, 3.2, 3.4 | crea `src/lib/panel/menu-cookie.ts`, `tests/menu-cookie.test.ts`; reescribe `src/components/shell/{side-nav,shell}.tsx`; toca `top-bars.tsx`, `command-palette.tsx` (solo el botón), `src/components/publish/publish-header.tsx` (`PublishReview`), `src/app/panel/layout.tsx`, `tests/e2e/capturas-panel.spec.ts` |
| **3.6** | Armazón de celular: cabecera de 72 (sin la pastilla de Publicar), barra flotante blanca que se esconde al bajar, regresar deslizando | 3.1, 3.2, 3.4, 3.5 (mismo `shell.tsx`) | reescribe `src/components/shell/dock.tsx`; toca `top-bars.tsx`, `breadcrumbs.tsx`, `shell.tsx`, `src/components/publish/publish-header.tsx` (borra `PublishPill`), `src/app/globals.css` (`--bottom-h`) |
| **3.7** | Pruebas de navegador y red del paso 3 | 3.3, 3.5, 3.6 | crea `tests/e2e/armazon.spec.ts`; toca `tests/e2e/{contenido,inicio,cuenta,arrastre,usuarios,publicar}.spec.ts`, `tableta.tableta.ts`, `solicitudes.flujo.ts` |
| **4.1** | La tarjeta y `cn` con mezclas de sombras | paso 3 unido | `src/lib/utils.ts`, `tests/utils.test.ts`, `src/components/ui/card.tsx`, `src/app/panel/inicio/estilos.ts`, `tests/tokens.test.ts` |
| **4.2** | La pista (D-49) en sus 7 usos y en los filtros de Avisos | paso 3 unido | `src/components/kit/pista.tsx`, `src/components/kit/pista-estilos.ts`, `tests/pista.test.tsx`, `src/app/panel/cuenta/text-size-picker.tsx`, `src/app/panel/equipo/add-member-sheet.tsx`, `src/app/panel/equipo/solicitudes/[id]/review-parts.tsx`, `src/app/panel/galeria/gallery-editor.tsx`, `src/app/panel/mi-perfil/card-preview.tsx`, `src/app/panel/usuarios/users-view.tsx`, `src/app/panel/usuarios/[id]/permissions-card.tsx`, `src/app/panel/avisos/filter-chips.tsx`; borra `src/components/kit/segmented.tsx` y `segmented-styles.ts` |
| **4.3** | Efectos comunes en `globals.css` | paso 3 unido | `src/app/globals.css`, `tests/efectos.test.ts` |
| **4.4** | Botones | paso 3 unido | `src/components/ui/button.tsx`, `tests/boton.test.ts` |
| **4.5** | Campos, lista, interruptor y casilla | 4.3 (`.mece`) | `src/components/ui/input.tsx`, `textarea.tsx`, `switch.tsx`, `checkbox.tsx`, `label.tsx`, `src/components/kit/select-class.ts`, `field-message.tsx`, `limit-ring.tsx`, `src/components/password-input.tsx`, `src/components/phone-field.tsx` |
| **4.6** | Estados sin cajas, vacíos y avatares | 4.3 (`.mece`) | `src/components/kit/notice.tsx`, `seal.tsx`, `empty-state.tsx`, `avatar.tsx`, `arco.tsx` (nuevo), `src/components/ui/badge.tsx`, `src/components/shell/person-avatar.tsx` |
| **4.7** | La hoja y el cuadro | 4.1 (`cn`), 4.4 (`icono`) | `src/components/kit/sheet.tsx`, `src/components/kit/confirm-dialog.tsx`, `src/app/panel/estudio/hours-dialog.tsx` |
| **4.8** | El aviso «Listo» arriba con «Deshacer», `BotonGuardar` y `PreguntaAlSalir` (una sola pregunta al salir: enlace, ✕ y gesto), y la barra de hoy con ropa nueva | 4.3 (`globals.css`), 4.4; 3.4 (`useRegresar`) | `src/components/ui/sonner.tsx`, `src/app/globals.css`, crea `src/components/kit/guardar.tsx` y `tests/guardar.test.tsx`, `src/components/kit/save-bar.tsx`, `src/components/shell/use-regresar.ts` (`pedirSalir`) |
| **4.9** | Entrar, Olvidé, Poner contraseña y Confirmar correo (sin la barra de «Hoy») | 4.4, 4.5, 4.6 | `src/components/auth-layout.tsx`, `src/app/entrar/page.tsx`, `sign-in-form.tsx`, `src/app/olvide-mi-contrasena/page.tsx`, `src/app/poner-contrasena/expired-link.tsx`, `set-password-form.tsx`, `src/app/confirmar-correo/page.tsx`, `confirm-email-form.tsx`, `tests/e2e/usuarios.spec.ts` |
| **4.10** | Limpieza: lo que queda de `bg-tint`/`bg-sunk` y `#fffdf8`, las dos copias de `describedBy` | 4.1 a 4.9 | `tests/panel-limpieza.test.ts`, `src/app/panel/usuarios/[id]/email-editor.tsx`, `src/app/panel/usuarios/[id]/member-editor.tsx`, `src/app/panel/inicio/portada.tsx`, `src/components/kit/photo-hero.tsx` |
| **4.11** | Captura nueva (la hoja), red del panel y de la alumna | 4.1 a 4.10 | `tests/e2e/capturas-panel.spec.ts` |
| **5.1** | Piezas que faltan y el «Listo» con «Publicar» | 4.x unido | crea `src/components/kit/{con-lado,entra}.tsx`, `src/components/publish/{listo-publicar,use-listo-publicar}.ts`, `tests/listo-publicar.test.ts`; toca `src/components/kit/page-head.tsx`, `src/components/kit/sheet.tsx` (`icon`), `src/components/publish/unpublished-note.tsx` |
| **5.2** | Permisos: moverlo y vestirlo; «Agregar persona» con la ficha preelegida | 5.1 | `usuarios/*`, `lib/accounts/ficha-inicial.ts`, 2 pruebas (`tests/ficha-inicial.test.ts` nueva y casos en `tests/donde-estas.test.ts`; `lib/panel/donde-estas.ts` solo si esos casos fallan) |
| **5.3** | Estudio (`estudio`) | 5.1; 4.8 (`BotonGuardar`, `PreguntaAlSalir`) | `estudio/*`, `web-preview/footer.tsx`, `web-preview/contact.tsx`, 2 pruebas |
| **5.4** | Equipo (`equipo`) y las solicitudes | 5.1 | `equipo/{page,team-list,team-aside,add-member-sheet}.tsx`, `equipo/solicitudes/[id]/*` |
| **5.5** | La ficha (`ficha`) y «Agregar al equipo» | 5.1; 4.8 (`BotonGuardar`, `PreguntaAlSalir`); 5.2 (para que «Invitar al panel» llegue con la ficha elegida y el nombre escrito) | `equipo/{team-member-form.tsx,[id]/page.tsx,nueva/page.tsx}`, `lib/team/cuenta-ficha.ts`, `lib/hooks/use-versioned-form.ts`, 2 pruebas |
| **5.6** | Galería (`galeria`) | 5.1 | `galeria/*`, `components/photo-picker.tsx` |
| **5.7** | Publicar (`publicar`), con «· N cambios» en lo publicado | 5.1 | `components/publish/{publish-review,change-list,history-list,publish-states}.tsx`, `lib/publish/{area,history,view-types,messages}.ts`, `app/panel/publicar/actions.ts`, 2 pruebas |
| **5.8** | Pruebas de navegador, capturas nuevas y red **de lo que cambian 5.1 a 5.7** | 5.2 a 5.7; 5.10 (al juntar: también toca `capturas-panel.spec.ts`). Va **antes** de la tanda D | `tests/e2e/{contenido,publicar,usuarios,accesibilidad,capturas-panel,publicar-coach,acomodar-ciclo,arrastre}.spec.ts`, `tests/e2e/helpers.ts`, `src/lib/messages.ts` |
| (5.9) | No hay: hueco de numeración entre las dos mitades (no falta contenido) | — | — |
| **5.10** | Capturas nuevas de esta mitad en la red | pasos 3 y 4 unidos; antes de la 5.8 (las dos tocan `capturas-panel.spec.ts`: tanda A) | `tests/e2e/capturas-panel.spec.ts` |
| **5.11** | Pieza `RenglonDato` (+ `RENGLONES`, `TITULO_TARJETA`, `LIGA`) | paso 4 | `src/components/kit/renglon-dato.tsx`, `tests/renglon-dato.test.tsx` |
| **5.12** | La campanita: cuándo se mece (lógica) | — | `src/lib/panel/campanita.ts`, `tests/campanita.test.ts` |
| **5.13** | La campana con su ropa y la campanita en el armazón | 5.12, 3.5, 3.6 | `src/components/shell/use-campanita.ts`, `src/components/shell/notification-bell.tsx`, `src/components/shell/shell.tsx`, `src/lib/hooks/use-sign-out.ts` |
| **5.14** | «Sin acceso»: una sola página con el arco y el candado | paso 4 (`EmptyState` y `Arco` de la 4.6) | `src/components/kit/empty-state.tsx` (dos props), `src/components/shell/no-access.tsx`, `tests/sin-acceso.test.tsx` |
| **5.15** | «Más» del celular | 5.11, 3.6 | `src/components/shell/more-sheet.tsx`, `tests/mas.test.tsx` |
| **5.16** | Avisos, la pantalla (celular y entrada directa en computadora) | 5.11, 5.14 | `src/lib/panel/avisos-fila.ts`, `tests/avisos-fila.test.ts`, `src/app/panel/avisos/avisos-lista.tsx`, `src/app/panel/avisos/page.tsx`, `src/app/panel/avisos/mark-all-read-button.tsx`, borrar `src/app/panel/avisos/filter-chips.tsx` |
| **5.17** | «Ver como»: tarjeta que flota abajo; **borra la barra de guardar** | 5.11, 5.13 (mismo `shell.tsx`), 5.20 (la última que deja `useSaveBar`; antes 5.3, 5.5 y 5.6) | `src/components/shell/ver-como-tarjeta.tsx`, `src/components/shell/shell.tsx`, `src/components/shell/phone-bottom.tsx`, `src/components/shell/use-regresar.ts` (sale la rama de la barra; la pregunta ya es `pedirSalir` de la 4.8), `src/lib/hooks/use-unsaved-guard.ts` (comentario), borra `src/components/kit/save-bar.tsx` y `src/components/shell/save-bar-context.tsx`; `src/app/globals.css` y `src/components/ui/sonner.tsx` solo si aún nombran `--savebar-h` |
| **5.18** | Cuenta: «Tus datos» y «El panel» | 5.11, 5.12; 5.6 (las dos tocan `photo-picker.tsx`); 4.8 (`BotonGuardar`, `PreguntaAlSalir`) | `src/app/panel/cuenta/{page,account-photo,name-form,password-form,text-size-picker,request-email-toggle,sessions-card}.tsx`, `src/components/photo-picker.tsx`, `src/components/kit/confirm-dialog.tsx` (`cancelLabel`), `src/lib/password-rules.ts` y `tests/password-rules.test.ts` (los tres campos de la contraseña) |
| **5.19** | Avisos se despliega bajo la campana (computadora) | 5.13, 5.14, 5.16 | `src/app/panel/avisos/actions.ts`, `src/components/shell/avisos-desplegable.tsx`, `src/components/shell/notification-bell.tsx`, `src/components/shell/top-bars.tsx` |
| **5.20** | Mi perfil de la coach (y «Mi perfil es de las coaches») | 5.1 (`ConLado`), 5.11, 5.14, 4.8 (`BotonGuardar`, `PreguntaAlSalir`) | `src/app/panel/mi-perfil/{page,my-profile,adjust-notice,card-preview}.tsx`, `src/components/kit/proposal-steps.tsx` |
| **5.21** | El buscador: destinos que siguen al menú | 3.2, 3.3, 3.5, 4.8 | `src/lib/panel/buscador-destinos.ts`, `tests/buscador-destinos.test.ts`, `src/components/shell/command-palette.tsx`, `src/components/shell/nav-items.ts` y `tests/nav.test.ts` (salen `searchSections` y `searchesPeople`), `src/app/panel/buscar/actions.ts` (comentario) |
| **5.22** | Pruebas de navegador y red de esta mitad | todas, y la 5.8 (tocan `contenido`, `publicar` y `usuarios.spec.ts`: van en fila) | `tests/e2e/{avisos,cuenta,foto-cuenta,contenido,publicar,usuarios,inicio,accesibilidad}.spec.ts` (de `accesibilidad`, solo el `?ver=sin-leer`), `tests/e2e/solicitudes.flujo.ts` |

## Tandas

Dentro de una tanda, hasta 3 agentes de código a la vez, una tarea cada uno, sin tocar el mismo archivo, cada una con su revisión aparte (la revisión de una corre mientras se programa la siguiente). La comprobación visual, el navegador y la red de cada tarea van **siempre en fila** (un puerto, un contenedor y una base por worktree), aunque el código se haya escrito a la vez.

- **Paso 3:** A 3.1 y 3.2 (después, la red de la 3.1) · B 3.3 · C 3.4 · D 3.5 · E 3.6 · F 3.7 (navegador). Después: comparación de Fable (medium) del armazón contra el dibujo y sus arreglos; marcar la fila 3d; **pedir OK para unir a `reservas-2`** (destraba la 4a).
- **Paso 4:** A 4.1, 4.2 y 4.3 · B 4.4, 4.5 y 4.6 (4.5 y 4.6 esperan a la 4.3) · C 4.7, 4.8 y 4.9 (la 4.8 crea `BotonGuardar` y `PreguntaAlSalir`, que estrena cada pantalla del paso 5, y hace que la ✕ y el gesto pregunten con esa misma hoja (`pedirSalir` en `use-regresar.ts`, que no toca otra de la tanda); la barra de hoy solo se viste mientras tanto y la borra el paso 5) · D 4.10 · E 4.11 (navegador y red). Después: comparación de Fable de las piezas y de Entrar; base nueva de la red solo con el OK del usuario; anotar que la barra de «Hoy» de Entrar queda para la 2b.
- **Paso 5 (las dos mitades en una sola lista, al juntar):**
  - A: 5.1, 5.10 y 5.11 (5.11 va aquí, antes de las pantallas de la primera mitad, para que puedan usar `RenglonDato`).
  - B: 5.2, 5.3 y 5.6.
  - C: 5.4, 5.5 y 5.7.
  - C2: 5.8 sola, en fila (navegador), **antes de unir nada de la D**: con solo A a C en la rama, arregla todas las pruebas de navegador que rompen 5.1 a 5.7 y su corrida completa cierra en verde. El código de la D se puede ir escribiendo en su worktree, pero se une después del commit de la 5.8.
  - D: 5.12, 5.14 y 5.21.
  - E: 5.13, 5.16 y 5.20.
  - F: 5.15, 5.17 (después de 5.13: `shell.tsx`) y 5.18 (después de 5.6: `photo-picker.tsx`).
  - G: 5.19 (después de 5.13: `notification-bell.tsx`; usa lo de 5.16).
  - H: 5.22, en fila (navegador): arregla lo que rompen D a G (la 5.8 ya cerró lo de A a C). Las dos tocan `contenido`, `publicar` y `usuarios.spec.ts`, pero en orden y cada una lo suyo (qué cubre cada una: tabla «Tareas» del paso 5).
  - Después: comparación de Fable (medium) de las pantallas del paso 5 contra el dibujo y sus arreglos; base nueva de la red del panel solo con el OK del usuario. «Más» no se puede ver en la app hasta que la 2b prenda Clases (su CV queda pendiente).

## Cómo se cierra cada tarea de pantalla (comprobación visual)

> **Regla de la red (2026-12-08, manda sobre lo que diga cada tarea, aquí y en los pasos 3, 4 y 5):** `RUTA-EJECUCION-2.md`, «Cada red en su momento». `pnpm red panel` en cada tarea; `pnpm red alumna` **solo** en la tarea que toque algo compartido (`globals.css`, `components/ui`, `components/kit`, o un `lib` que use la alumna) y **siempre antes de cada unión**; el navegador completo al cerrar cada tanda y antes de cada unión. Si las tareas de una tanda van en worktrees propios, la red corre en `r-base`, en fila, después de traer cada tarea. Donde una tarea diga «`red alumna`: 0 cambios», léase «si tocó algo compartido». Si ya están unidas las herramientas de la red (3f), usar `--solo` al corregir y `--aceptar` para la base (con el OK del usuario).

1. Captura de la app a 390 y a 1280 (y a 1024 con el menú abierto) junto a la de su pantalla del dibujo (`capta-p5.cjs <carpeta> <id>` para el bloque 5; `arma.cjs libre-d` para la línea). Los valores (espacios, tamaños, colores, letra, radios, sombras) se toman del CSS del prototipo (`fuente\*.css`, con archivo:renglón en la tarea), no de la descripción.
2. Se revisan además 1440 y 768 (`DESIGN_RULES.md` §11; la captura de 768 sale con `CAP_768=1`, que suma la 3.3 a `capturas-panel.spec.ts`): sin desbordes ni cortes; si no cabe, se quita primero lo secundario.
3. Se cuenta el texto de apoyo (D-54) y se dice qué efecto lleva cada parte que se toca o cambia (regla «Efectos donde quepan»).
4. `pnpm red panel`: se le enseña al usuario qué capturas cambian y por qué; la base nueva se saca **solo con su OK** (`pnpm red panel --base --forzar`). `pnpm red alumna`: debe salir igual (0 cambios).

---

## Paso 3

### Base compartida, paso 3 (la 3d): el armazón — detalle de las tareas 3.1 a 3.7

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** vestir el armazón del panel con la línea (D-29, D-30, D-45, D-46, D-48, D-55, D-56): tokens, partes por permisos, la página de Ajustes con su registro, «dónde estás», la ✕ que regresa de donde venía, el menú que se cierra, la barra que se esconde y regresar deslizando.

**Architecture:** manda el esqueleto `docs/superpowers/plans/2026-12-08-base-compartida-pasos-3-5.md` (decisiones, nombres, dependencias). La lógica nueva va en funciones puras con Vitest (`nav-items.ts`, `ajustes-registro.ts`, `donde-estas.ts`, `regresar.ts`, `menu-cookie.ts` y la parte pura de los dos ganchos de gestos); el dibujo se pasa con clases de Tailwind en `rem` tomadas del CSS del prototipo (archivo:renglón en cada paso).

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, lucide-react 1.73, Vitest (entorno node), Playwright.

**Modelo y esfuerzo:** Opus high (código y revisión de cada tarea); comparación con el dibujo al cerrar el paso: Fable medium.

---

#### Cómo leer esta parte

- «`pnpm <script>`» = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base <script>`. Navegador con `E2E_PORT=3109` delante. Git con `git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base`. Sin `cd`.
- Carpeta del dibujo: `D = C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05` (fuente en `D/fuente`, herramientas en `D/herramientas`).
- 16 px = 1 rem: cada medida del CSS del dibujo va en `rem` (232 → `14.5rem`, 72 → `4.5rem`, 46 → `2.875rem`, 108 → `6.75rem`).
- Los renglones de los archivos que se modifican son los de `r-base` en `6ece967`; si una tarea anterior los movió, se ubican con `grep -n` por el texto citado.

#### Cambios al esqueleto (dichos aquí y en la respuesta)

1. **`ajustes-registro.ts` se crea en la 3.2, no en la 3.3:** `partesDe` necesita `veAjustes`. La 3.3 hace la página y suma `avisoDeRenglon`.
2. **`GRUPOS_AJUSTES` con «Tu página» primero:** el dibujo del bloque 5 la pone arriba (`D/fuente/p5-v2.js:76`, `sep()`: `[TP].concat(AJG)`; control de `p5-linea.js:320`: «con "Tu página" arriba»). El esqueleto la tenía al final.
3. **Los tokens nuevos son alias** de los neutros que ya existen en `globals.css` (el valor vive una vez): `--arena: var(--sand)`, `--line: var(--hair)`, `--line-2: var(--edge)`, `--surface: var(--paper)`, `--card-shadow: var(--sh-card)`, `--muted-ink: var(--ink-soft)` (no se crea `--t2`). `shadow-card` ya existía (`--shadow-card: var(--sh-card)`). Se suman `--hueso #ece5d6` (`bg-hueso`, atajo «Ctrl K» y fondo del botón del menú, `p5-v2.css:68,84`), `--color-muted-ink`, `--color-line-2` y la animación `luma-entra`.
4. **Nombres nuevos:** `menuDe`, `parteDe`, `iconoDeRuta`, la opción `partesDe(perms, { conPendientes })` (solo pruebas), `renglonesPara(perms, lista?)`, `GrupoVisible`, `avisoDeRenglon`, `Miga`, `NOMBRES_DE_HIJAS`, `PILA_KEY`, `PILA_MAX`, `leerPila`, `apilar`, `iniciarPila`, `hayAnterior`, `usePilaDeRutas`, `escondidaTras`, `UMBRAL_BAJAR`, `esDeslizarParaRegresar`, `ORILLA`, `DISTANCIA`, `MENU_COOKIE`, `menuCerradoDe`, `cookieDelMenu`, `RenglonLiga` (3.3, al juntar) y la variable `--menu-w` (3.5, al juntar: la pide la barra de guardar del paso 4). `NavIcon` cambia de valores.
5. **Los números del menú se quitan en la 3.2** (`badges`, `badgeText`, `pending` del layout): Equipo ya no está en el menú; su «por revisar» va al renglón de Ajustes (3.3). `NavBadge` se queda (lo usa `avisos/filter-chips.tsx`).
6. **Archivos que se mueven de tarea:** `more-sheet.tsx` y `phone-bottom.tsx` se cambian en la 3.2 (qué lleva «Más»), la 3.6 no los toca; `globals.css` también en la 3.6 (`--bottom-h`); `capturas-panel.spec.ts` se toca donde se rompe o se necesita para la comprobación (3.2, 3.3, 3.5, 3.6) y la 3.7 corre la red.
7. **La red:** una al cerrar la tanda A (3.1 + 3.2, para aislar los tokens) y la de cierre en la 3.7. En 3.3, 3.5 y 3.6 la comprobación visual se hace con capturas locales (`CAPTURAS=1`), sin base nueva.
8. **Respuestas a las dudas** (cabecera, «Decisiones que manda este plan», punto 5), lo que toca a este paso: la 3.1 crea `src/lib/curva.ts` con `CURVA_UI` y `CURVA_UI_CSS` (técnica 8) y la 3.5 la usa al recorrer el contenido; la pastilla de Publicar sale de arriba en la 3.5 (computadora) y la 3.6 (celular), y el panel lateral de Publicar queda montado por `PublishReview` (4); la barra del celular se esconde en 0,36 s (1, excepción de `DESIGN_RULES.md` §6) y lo que responde a un toque va en 250 ms o menos; sin número en «Ajustes» del menú, el de Equipo dentro de Ajustes (2); el menú de computadora sin «Ver mi página» ni «Cerrar sesión» (3); «Ctrl K» en `--hueso` (5); «Más» aún no sale con nadie (técnica 1); la captura de `libre-d` se mira en el navegador (técnica 5); el gesto con 24 / 72 / el doble de lado (técnica 3).

#### Mapa de archivos

| Archivo | Tarea | Qué |
|---|---|---|
| `src/app/globals.css` | 3.1, 3.6 | tokens, `luma-entra`; `--bottom-h` de la barra de 68 |
| `tests/tokens.test.ts` | 3.1 | lo que exige el paso 3 |
| `src/components/shell/nav-items.ts` | 3.2 | partes, barra, menú, buscador |
| `src/components/shell/nav-icons.ts` | 3.2 | íconos por destino |
| `src/lib/panel/ajustes-registro.ts` | 3.2, 3.3 | registro de Ajustes |
| `src/components/shell/{side-nav,dock,more-sheet,phone-bottom,shell,breadcrumbs,command-palette}.tsx`, `src/app/panel/layout.tsx` | 3.2 | pasar a la API nueva sin vestir |
| `src/app/panel/ajustes/page.tsx`, `ajustes-lista.tsx`, `src/components/kit/renglon-liga.tsx` | 3.3 | la página y el renglón que se pinta (`RenglonLiga`) |
| `src/lib/panel/donde-estas.ts`, `regresar.ts`, `src/components/shell/use-regresar.ts`, `src/lib/use-esconder-al-bajar.ts`, `src/lib/use-regresar-deslizando.ts` | 3.4 | lógica y ganchos |
| `src/lib/panel/menu-cookie.ts` | 3.5 | la cookie del menú |
| `shell.tsx`, `side-nav.tsx`, `top-bars.tsx`, `command-palette.tsx` (botón), `layout.tsx` | 3.5 | armazón de computadora |
| `shell.tsx`, `top-bars.tsx`, `dock.tsx`, `breadcrumbs.tsx` | 3.6 | armazón de celular |
| `tests/e2e/*.spec.ts`, `solicitudes.flujo.ts`, `tableta.tableta.ts`, `armazon.spec.ts` (nuevo) | 3.7 | navegador |

#### Comprobación visual (la usan 3.3, 3.5 y 3.6)

```bash
# 1) El dibujo (una vez por sesión; arma las 37 pantallas del bloque 5)
node C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05/herramientas/arma.cjs p5
# 2) Las pantallas del dibujo que pide la tarea (ids <pantalla>-cel / <pantalla>-pc; sin @: 390 y 1280)
node C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05/herramientas/capta-p5.cjs C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/fidelidad/dibujo-3d <ids de la tarea>
# 3) La app, local (no es la red: no compara, solo saca). CAP_768=1 suma 768 al teléfono (lo agrega la 3.3, paso 7; la red no lo usa)
CAPTURAS=1 CAP_768=1 CAP_SALIDA=fidelidad/app-3d E2E_PORT=3109 npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base test:e2e capturas-panel --project=preparar --project=computadora --project=telefono
```

Esperado: `fidelidad/dibujo-3d/*.png` y `fidelidad/app-3d/<ancho>/<nombre>.png`. Se miran lado a lado con la herramienta de lectura (imágenes) y se anota cada diferencia con su archivo:renglón del CSS del dibujo; lo que no sea del armazón (el contenido de Estudio, la ropa de la campana o del buscador por dentro) es del paso 4 o 5 y no se toca aquí. Se cuenta el texto de apoyo (D-54) y se dice qué efecto lleva cada parte que se tocó.

---

##### Task 3.1: Tokens de la línea

**Depende de:** nada. **Tanda A**, a la vez que la 3.2 (no comparten archivos).

**Files:**
- Modify: `src/app/globals.css:9,10,13,16,35-36` (`:root`), `:64` (`@theme inline`), después de `:237` (animación)
- Modify: `tests/tokens.test.ts:16,32-36,92-96` y un `describe` nuevo al final
- Create: `src/lib/curva.ts` (la curva única en código; técnica 8)

La alumna no cambia: `alumna.css` toma `--paper`, `--sand`, `--ink-soft`, `--edge`, `--hair`, `--veil`, `--copo`, `--sh-*` y `--e-glide` (renglones 9-25), que **no** cambian de valor; `--e-ui` ya lo fija en `--e-glide` (renglón 25). Ni `src/components/alumna` ni `src/app/alumna` usan `--surface`, `--line`, `--muted-ink`, `--on-hi`, `bg-surface`, `text-muted-*`, `border-border`, `bg-card` ni `shadow-line-ring` (revisado con grep; los `border` sueltos llevan siempre su color). La prueba nueva lo deja vigilado.

- [ ] **Paso 1: Escribir las pruebas que fallan.** En `tests/tokens.test.ts`:

Renglón 16, `expect(token('surface')).toBe('#fffdf8');` pasa a:

```ts
    expect(token('surface')).toBe('var(--paper)');
```

Renglones 32-36 (`it('el texto atenuado no se vuelve una superficie'…`) pasan a:

```ts
  it('el texto atenuado no se vuelve una superficie', () => {
    // Desde el paso 3 es la letra secundaria de la línea (--t2 del dibujo, rgba(44,44,44,.75)) y por fin genera CSS.
    expect(token('muted-ink')).toBe('var(--ink-soft)');
    expect(token('ink-soft')).toBe('rgb(44 44 44 / 0.75)');
    expect(css).toMatch(/--color-muted-ink:\s*var\(--muted-ink\)/);
    expect(token('muted-foreground')).toBe('var(--muted-ink)');
    expect(token('muted')).toBe('var(--sunk)');
  });
```

Renglones 92-96 (`it('una curva con nombre común…`) pasan a:

```ts
  it('una sola curva con nombre común: la de la alumna, también en el panel (paso 3)', () => {
    expect(token('e-ui')).toBe('var(--e-glide)');
    expect(enAlumna('e-ui')).toBe('var(--e-glide)');
    expect(css).toMatch(/--ease-ui:\s*var\(--e-ui\)/);
  });
  it('la curva en código (Motion, el.animate) es la misma del token (técnica 8)', () => {
    expect(token('e-glide')).toBe(CURVA_UI_CSS);
    expect(CURVA_UI_CSS).toBe(`cubic-bezier(${CURVA_UI.join(', ')})`);
  });
```

Y arriba, con los demás imports: `import { CURVA_UI, CURVA_UI_CSS } from '@/lib/curva';`.

Al final del archivo:

```ts
describe('la línea en el panel (paso 3; libre-linea.css:6-20)', () => {
  it('tarjetas y campos en blanco, la línea fina y la marcada', () => {
    expect(token('surface')).toBe('var(--paper)');
    expect(token('line')).toBe('var(--hair)');
    expect(token('line-2')).toBe('var(--edge)');
    expect(css).toMatch(/--color-line-2:\s*var\(--line-2\)/);
    expect(css).toMatch(/--color-line:\s*var\(--line\)/);
    expect(css).toMatch(/--color-hi:\s*var\(--hi\)/);
  });
  it('la arena para lo elegido y el hueso del atajo', () => {
    expect(token('arena')).toBe('var(--sand)');
    expect(css).toMatch(/--color-arena:\s*var\(--arena\)/);
    expect(token('hueso')).toBe('#ece5d6');
    expect(css).toMatch(/--color-hueso:\s*var\(--hueso\)/);
  });
  it('la sombra de la tarjeta, una sola', () => {
    expect(token('card-shadow')).toBe('var(--sh-card)');
    expect(css).toMatch(/--shadow-card:\s*var\(--sh-card\)/);
  });
  it('el número sobre tierra va en marfil', () => {
    expect(token('on-hi')).toBe('var(--bg)');
  });
  it('la entrada de la línea: sube 8 px y aparece (b5x-entra, p5-v2.css:224)', () => {
    expect(css).toMatch(/@keyframes luma-entra\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateY\(8px\);\s*\}\s*\}/);
  });
  it('la alumna no lee ningún token que cambia el paso 3', () => {
    // Fuera de estas carpetas, la alumna importa también `components/publish/spinner.tsx`, que usa `border-border`.
    // No se suma a la lista (la prueba fallaría): las cuatro llamadas de la alumna lo pisan con `border-current/30`.
    // Si una llamada nueva de la alumna no lo pisa, el spinner cambia con el paso 3: revisarlo a mano.
    const cambian =
      /var\(--(surface|line|muted-ink|muted-foreground|on-hi|card|popover|border)\)|\b(bg-surface|text-muted-ink|text-muted-foreground|border-border|bg-card|bg-popover|shadow-line-ring)\b/;
    const raices = [join(__dirname, '..', 'src', 'components', 'alumna'), join(__dirname, '..', 'src', 'app', 'alumna')];
    const usan = raices.flatMap((r) =>
      (readdirSync(r, { recursive: true }) as string[])
        .filter((f) => /\.(tsx?|css)$/.test(f))
        .filter((f) => cambian.test(readFileSync(join(r, f), 'utf8')))
        .map((f) => f.replaceAll('\\', '/')),
    );
    expect(usan).toEqual([]);
  });
});
```

- [ ] **Paso 2: Correr y ver que fallan.** `pnpm test tests/tokens.test.ts` → FAIL: no encuentra `@/lib/curva` (el archivo no existe aún); al crearlo vacío, FAIL en `surface`, `muted-ink`, `e-ui`, `line`, `arena`, `hueso`, `card-shadow`, `on-hi`, `luma-entra` y la curva en código. Pasa «la alumna no lee…» (ya hoy).

- [ ] **Paso 2b: Crear `src/lib/curva.ts`** (técnica 8 de las dudas: una sola curva, la de la alumna):

```ts
/**
 * La curva de todos los efectos del panel y de la alumna (--e-glide en globals.css; --e-ui la nombra, `ease-ui` en
 * Tailwind). En clases y CSS se usa el token; aquí, para lo que se anima desde código: Motion (`ease: CURVA_UI`)
 * y `el.animate` (`easing: CURVA_UI_CSS`). No se escribe otra curva a mano (la del dibujo, --cv, no se usa).
 */
export const CURVA_UI = [0.16, 1, 0.3, 1] as const;
export const CURVA_UI_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';
```

- [ ] **Paso 3: Cambiar `globals.css`.** Renglón 9: `--surface: #fffdf8;` → `--surface: var(--paper);`. Renglón 10: `--line: rgba(44, 44, 44, 0.13);` → `--line: var(--hair);`. Renglón 13: `--muted-ink: #5b524a;` → `--muted-ink: var(--ink-soft);`. Renglón 16: `--on-hi: #fffdf8;` → `--on-hi: var(--bg);`. Renglones 35-36 pasan a:

```css
  /* La curva con nombre común: desde el paso 3 de la base compartida, la misma en el panel y en la alumna (alumna.css la repite). */
  --e-ui: var(--e-glide);
  /*
   * La línea en el panel (D-29; libre-linea.css:6-20), como alias de los neutros de arriba: el valor vive una vez.
   * --arena: lo elegido, lo activo y lo ocupado. --line-2: el contorno de un campo o de un botón secundario.
   * --hueso: el atajo «Ctrl K» y el botón del menú al pasar el ratón (p5-v2.css:68,84). --card-shadow: la de la tarjeta.
   */
  --arena: var(--sand); --line-2: var(--edge); --hueso: #ece5d6; --card-shadow: var(--sh-card);
```

En `@theme inline`, después del renglón 64 (`--color-hair: …`):

```css
  --color-arena: var(--arena); --color-line-2: var(--line-2); --color-hueso: var(--hueso); --color-muted-ink: var(--muted-ink);
  --color-line: var(--line); --color-hi: var(--hi);
```

(Al juntar: `border-line` y `text-hi` los usan la 3.3 y las pantallas del paso 5, y hoy no pintan, igual que `text-muted-ink`: no había `--color-line` ni `--color-hi`. Hoy solo `estudio/hours-card.tsx` y `hours-dialog.tsx` usan `border-line`; la alumna, ninguno.)

Después del renglón 237 (`.luma-skel …`):

```css
/* La entrada de la línea (b5x-entra, p5-v2.css:224): sube 8 px y aparece. Las pantallas la usan con 250 ms y --e-ui. */
@keyframes luma-entra { from { opacity: 0; transform: translateY(8px); } }
```

- [ ] **Paso 4: Correr las pruebas.** `pnpm test tests/tokens.test.ts` → PASS. Luego `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test` → todo en verde.

- [ ] **Paso 5: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/globals.css src/lib/curva.ts tests/tokens.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: tokens de la línea en el panel (blanco, línea fina, arena, letra secundaria que sí pinta, curva común también en código y entrada)"
```

- [ ] **Paso 6 (al cerrar la tanda A, con la 3.2 en commit): red.** `pnpm red panel` y luego `pnpm red alumna`, en fila. Esperado: **alumna 0 cambios** (si cambia algo, parar: un token que lee la alumna se movió). Panel: cambian **todas** las capturas, a los cuatro anchos, por la 3.1:
  - `bg-surface` de `#fffdf8` a `#fff`: tarjetas, campos, pastillas y, en computadora, la hoja blanca del contenido (sale en la 3.5).
  - La línea de `.13` a `.1`: bordes y `shadow-line-ring` en todas.
  - La letra secundaria (`text-muted-foreground`) de `#5b524a` a `rgba(44,44,44,.75)`; y `text-muted-ink`, que antes no pintaba, ahora sí: «Panel del equipo», el puesto bajo el nombre del menú, las descripciones de «Más» y los grupos del buscador.
  - El número sobre tierra en marfil (`--on-hi`): la campana con avisos y Publicar con cambios.
  - `entrar` y `olvide-mi-contrasena` también (botón deshabilitado y letra secundaria).
  - La curva no se ve en una captura.
  
  Y por la 3.2: el menú y la barra (ver la 3.2), y `armazon-mas` desaparece. Se le enseña al usuario la lista con dos o tres capturas de ejemplo; **base nueva solo con su OK** (`pnpm red panel --base --forzar`).

---

##### Task 3.2: Partes del menú y de la barra por permisos; Usuarios sale del menú

**Depende de:** nada. **Tanda A**, a la vez que la 3.1.

**Files:**
- Create: `src/lib/panel/ajustes-registro.ts`, `tests/ajustes-registro.test.ts`
- Modify (reescribir): `src/components/shell/nav-items.ts`, `src/components/shell/nav-icons.ts`, `src/components/shell/dock.tsx`, `src/components/shell/more-sheet.tsx`, `src/components/shell/phone-bottom.tsx`, `tests/nav.test.ts`
- Modify: `src/components/shell/side-nav.tsx:11-13,26-28,37-72`, `src/components/shell/shell.tsx:11,26-47,67,99`, `src/components/shell/breadcrumbs.tsx:7,48-55`, `src/components/shell/command-palette.tsx:14-15,29-34`, `src/app/panel/layout.tsx:15-16,45-52,62`, `tests/rutas.test.ts:2,34,58`, `tests/e2e/capturas-panel.spec.ts:87-104`

Reglas (spec §4, «Barra flotante» y «Computadora»; `D/fuente/p5-cuentas.js:19-26`): partes en el orden Inicio, Clases o Mis clases, Alumnas, Mi perfil, Ajustes, Cuenta; Clases y Alumnas con `existe: false`; Ajustes si hay algún renglón; cuatro o menos van todas en la barra, más: tres y «Más». El menú de computadora va en dos grupos: arriba lo del trabajo y abajo Ajustes y Cuenta, separados por la línea (`D/fuente/p5-linea.js:36-42`, `libre-d.css:43`: `.d-nav2{margin-top:auto;padding-top:14px;border-top:1px solid var(--ln)}`).

- [ ] **Paso 1: Pruebas del registro que fallan.** Crear `tests/ajustes-registro.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { GRUPOS_AJUSTES, RENGLONES_AJUSTES, ajusteDe, gruposPara, renglonesPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const de = (role: keyof typeof DEFAULT_ROLE_TEMPLATES): ReadonlySet<PermissionKey> => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const con = (...keys: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(keys);

describe('el registro de Ajustes', () => {
  it('los grupos, con «Tu página» arriba como en el dibujo (p5-v2.js:76)', () => {
    expect(GRUPOS_AJUSTES).toEqual(['Tu página', 'Las clases', 'Lo que vendes', 'Las reglas', 'La app y el equipo']);
  });
  it('Gerencia: «Tu página» y Permisos', () => {
    expect(gruposPara(de('duena')).map((g) => [g.grupo, g.renglones.map((r) => r.etiqueta)])).toEqual([
      ['Tu página', ['Estudio', 'Equipo', 'Galería', 'Publicar']],
      ['La app y el equipo', ['Permisos']],
    ]);
  });
  it('sin grupos vacíos ni renglones sin permiso', () => {
    expect(gruposPara(con('galeria.editar')).map((g) => [g.grupo, g.renglones.map((r) => r.etiqueta)])).toEqual([['Tu página', ['Galería']]]);
  });
  it('Recepción y la coach, hoy, no tienen renglones: no ven Ajustes', () => {
    expect(veAjustes(de('recepcion'))).toBe(false);
    expect(veAjustes(de('coach'))).toBe(false);
    expect(veAjustes(con())).toBe(false);
    expect(veAjustes(de('duena'))).toBe(true);
  });
  it('Equipo lo abre quien edita el equipo o aprueba solicitudes', () => {
    expect(renglonesPara(con('perfil.aprobar')).map((r) => r.clave)).toEqual(['equipo']);
    expect(renglonesPara(con('equipo.editar')).map((r) => r.clave)).toEqual(['equipo']);
  });
  it('Usuarios se llama Permisos y su dirección no cambia', () => {
    const p = RENGLONES_AJUSTES.find((r) => r.clave === 'permisos')!;
    expect([p.etiqueta, p.href, p.grupo, p.anyOf]).toEqual(['Permisos', '/panel/usuarios', 'La app y el equipo', ['cuentas.gestionar']]);
  });
  it('un renglón cuya pantalla no existe no aparece', () => {
    const lista = RENGLONES_AJUSTES.map((r) => (r.clave === 'galeria' ? { ...r, existe: false } : r));
    expect(renglonesPara(de('duena'), lista).map((r) => r.clave)).not.toContain('galeria');
  });
  it('a qué renglón pertenece cada ruta, con sus hijas', () => {
    expect(ajusteDe('/panel/estudio')?.clave).toBe('estudio');
    expect(ajusteDe('/panel/equipo/abc')?.clave).toBe('equipo');
    expect(ajusteDe('/panel/equipo/solicitudes/1')?.clave).toBe('equipo');
    expect(ajusteDe('/panel/usuarios/nueva')?.clave).toBe('permisos');
    expect(ajusteDe('/panel/equipos')).toBeNull();
    expect(ajusteDe('/panel/avisos')).toBeNull();
    expect(ajusteDe('/panel/ajustes')).toBeNull();
  });
});
```

- [ ] **Paso 2: Pruebas del menú que fallan.** Reemplazar todo `tests/nav.test.ts` por:

```ts
import { describe, expect, it } from 'vitest';
import { PARTES, barraDe, esDelMenu, iconoDeRuta, menuDe, parteDe, partesDe, searchSections, searchesPeople, type ParteDef } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { matchItems } from '@/lib/search';

const de = (role: keyof typeof DEFAULT_ROLE_TEMPLATES): ReadonlySet<PermissionKey> => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const con = (...keys: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(keys);
const nombres = (ps: readonly ParteDef[]) => ps.map((p) => p.etiqueta);
const TODAS = { conPendientes: true };
// Sofi, de un puesto agregado («Redes»): datos del estudio, equipo y galería (p5-cuentas.js:12).
const SOFI = con('estudio.ver', 'equipo.editar', 'galeria.editar');
const SIN_PUESTO = con();
const COACH_CON_AJUSTES = con(...DEFAULT_ROLE_TEMPLATES.coach, 'galeria.editar');

describe('las partes del panel, por permisos (spec §4; p5-cuentas.js:19-26)', () => {
  it('hoy: Clases y Alumnas aún no tienen pantalla y no salen', () => {
    expect(nombres(partesDe(de('duena')))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
    expect(nombres(partesDe(de('recepcion')))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(de('coach')))).toEqual(['Inicio', 'Mi perfil', 'Cuenta']);
    expect(nombres(partesDe(SIN_PUESTO))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(SOFI))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
  });
  it('con todas las partes, en el orden del dibujo', () => {
    expect(nombres(partesDe(de('duena'), TODAS))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Ajustes', 'Cuenta']);
    // Recepción, hoy, no tiene ningún renglón de Ajustes: Paquetes y Políticas llegan con el plan de Ajustes.
    expect(nombres(partesDe(de('recepcion'), TODAS))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Cuenta']);
    expect(nombres(partesDe(de('coach'), TODAS))).toEqual(['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta']);
    expect(nombres(partesDe(SIN_PUESTO, TODAS))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(SOFI, TODAS))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
  });
  it('«Mis clases» a quien solo ve las suyas', () => {
    expect(nombres(partesDe(con('clases.ver_propias'), TODAS))).toContain('Mis clases');
    expect(nombres(partesDe(con('clases.ver_propias', 'clases.ver_todas'), TODAS))).toContain('Clases');
    expect(nombres(partesDe(con('lista.pasar'), TODAS))).not.toContain('Mis clases');
  });
  it('Ajustes sale con cualquier permiso de sus renglones, sin importar el puesto', () => {
    for (const k of ['estudio.ver', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'web.publicar', 'cuentas.gestionar'] as const) {
      expect(nombres(partesDe(con(k))), k).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
    }
  });
  it('Usuarios y Avisos ya no son partes del menú', () => {
    expect(PARTES.map((p) => p.href)).not.toContain('/panel/usuarios');
    expect(PARTES.map((p) => p.href)).not.toContain('/panel/avisos');
  });
});

describe('la barra del celular: cuatro o menos, todas; si no, tres y «Más»', () => {
  const barra = (perms: ReadonlySet<PermissionKey>, o = TODAS) => {
    const { barra: b, mas } = barraDe(partesDe(perms, o));
    return [nombres(b), nombres(mas)];
  };
  it('como en el dibujo', () => {
    expect(barra(de('duena'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Ajustes', 'Cuenta']]);
    expect(barra(de('recepcion'))).toEqual([['Inicio', 'Clases', 'Alumnas', 'Cuenta'], []]);
    expect(barra(de('coach'))).toEqual([['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta'], []]);
    expect(barra(SOFI)).toEqual([['Inicio', 'Ajustes', 'Cuenta'], []]);
    expect(barra(SIN_PUESTO)).toEqual([['Inicio', 'Cuenta'], []]);
    expect(barra(COACH_CON_AJUSTES)).toEqual([['Inicio', 'Mis clases', 'Mi perfil'], ['Ajustes', 'Cuenta']]);
  });
  it('hoy, Gerencia no tiene «Más»', () => {
    expect(barra(de('duena'), { conPendientes: false })).toEqual([['Inicio', 'Ajustes', 'Cuenta'], []]);
  });
});

describe('el menú de computadora: arriba el trabajo, abajo Ajustes y Cuenta', () => {
  const menu = (perms: ReadonlySet<PermissionKey>) => {
    const { arriba, abajo } = menuDe(partesDe(perms, TODAS));
    return [nombres(arriba), nombres(abajo)];
  };
  it('como en el dibujo (p5-linea.js:36-42)', () => {
    expect(menu(de('duena'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Ajustes', 'Cuenta']]);
    expect(menu(de('coach'))).toEqual([['Inicio', 'Mis clases', 'Mi perfil'], ['Cuenta']]);
    expect(menu(SOFI)).toEqual([['Inicio'], ['Ajustes', 'Cuenta']]);
  });
});

describe('dónde está cada ruta', () => {
  it('la parte encendida', () => {
    expect(parteDe('/panel')).toBe('inicio');
    expect(parteDe('/panel/ajustes')).toBe('ajustes');
    expect(parteDe('/panel/estudio')).toBe('ajustes');
    expect(parteDe('/panel/usuarios/7')).toBe('ajustes');
    expect(parteDe('/panel/cuenta')).toBe('cuenta');
    expect(parteDe('/panel/mi-perfil')).toBe('mi-perfil');
    expect(parteDe('/panel/avisos')).toBeNull();
  });
  it('las del menú son las madres; lo demás es hija', () => {
    for (const r of ['/panel', '/panel/ajustes', '/panel/cuenta', '/panel/mi-perfil', '/panel/clases', '/panel/alumnas']) expect(esDelMenu(r), r).toBe(true);
    for (const r of ['/panel/estudio', '/panel/avisos', '/panel/equipo/1', '/panel/usuarios', '/panel/'])
      expect(esDelMenu(r), r).toBe(false);
  });
});

describe('el buscador', () => {
  it('Gerencia: las partes, los renglones de Ajustes y Avisos; Permisos en vez de Usuarios', () => {
    const s = searchSections(de('duena'));
    expect(s.map((i) => i.label)).toEqual(['Inicio', 'Ajustes', 'Cuenta', 'Estudio', 'Equipo', 'Galería', 'Publicar', 'Permisos', 'Avisos']);
    expect(s.find((i) => i.label === 'Permisos')?.href).toBe('/panel/usuarios');
    expect(matchItems(s, 'permisos')[0]?.label).toBe('Permisos');
    expect(matchItems(s, 'contraseña')[0]?.label).toBe('Cuenta');
  });
  it('la coach', () => {
    expect(searchSections(de('coach')).map((i) => i.label)).toEqual(['Inicio', 'Mi perfil', 'Cuenta', 'Avisos']);
  });
  it('cada destino tiene su ícono', () => {
    for (const i of [...searchSections(de('duena')), ...searchSections(de('coach'))]) expect(iconoDeRuta(i.href), i.href).not.toBeNull();
  });
  it('busca personas quien edita el equipo o maneja cuentas', () => {
    expect(searchesPeople(de('duena'))).toBe(true);
    expect(searchesPeople(de('coach'))).toBe(false);
  });
});
```

- [ ] **Paso 3: Correr y ver que fallan.** `pnpm test tests/nav.test.ts tests/ajustes-registro.test.ts` → FAIL («Cannot find module '@/lib/panel/ajustes-registro'» y exportaciones que no existen).

- [ ] **Paso 4: Crear `src/lib/panel/ajustes-registro.ts`:**

```ts
import type { NavIcon } from '@/components/shell/nav-items';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { bajoRuta } from '@/lib/rutas';

/**
 * Los renglones de la página de Ajustes (spec del panel §4 «Registros» y §9 «La lista de Ajustes»; dibujo: bloque 5, `ajustes`).
 * Cada plan suma aquí los suyos; un renglón cuya pantalla todavía no existe va con `existe: false` y no aparece.
 * Las direcciones no cambian (decisión 2 del esqueleto): «dónde estás» dice «Ajustes › Estudio».
 */
export const GRUPOS_AJUSTES = ['Tu página', 'Las clases', 'Lo que vendes', 'Las reglas', 'La app y el equipo'] as const;
export type GrupoAjustes = (typeof GRUPOS_AJUSTES)[number];

export type RenglonAjustes = {
  clave: string;
  grupo: GrupoAjustes;
  etiqueta: string;
  href: string;
  /** Basta con uno de estos permisos. */
  anyOf: readonly PermissionKey[];
  icono: NavIcon;
  existe: boolean;
};

export const RENGLONES_AJUSTES: readonly RenglonAjustes[] = [
  { clave: 'estudio', grupo: 'Tu página', etiqueta: 'Estudio', href: '/panel/estudio', anyOf: ['estudio.ver'], icono: 'estudio', existe: true },
  { clave: 'equipo', grupo: 'Tu página', etiqueta: 'Equipo', href: '/panel/equipo', anyOf: ['equipo.editar', 'perfil.aprobar'], icono: 'equipo', existe: true },
  { clave: 'galeria', grupo: 'Tu página', etiqueta: 'Galería', href: '/panel/galeria', anyOf: ['galeria.editar'], icono: 'galeria', existe: true },
  { clave: 'publicar', grupo: 'Tu página', etiqueta: 'Publicar', href: '/panel/publicar', anyOf: ['web.publicar'], icono: 'publicar', existe: true },
  { clave: 'permisos', grupo: 'La app y el equipo', etiqueta: 'Permisos', href: '/panel/usuarios', anyOf: ['cuentas.gestionar'], icono: 'permisos', existe: true },
];

/** Los renglones que esta persona puede abrir, en el orden del registro. `lista` solo cambia en las pruebas. */
export function renglonesPara(perms: ReadonlySet<PermissionKey>, lista: readonly RenglonAjustes[] = RENGLONES_AJUSTES): RenglonAjustes[] {
  return lista.filter((r) => r.existe && r.anyOf.some((k) => perms.has(k)));
}

export type GrupoVisible = { grupo: GrupoAjustes; renglones: RenglonAjustes[] };

/** Los grupos de la página, sin grupos vacíos. */
export function gruposPara(perms: ReadonlySet<PermissionKey>): GrupoVisible[] {
  const rs = renglonesPara(perms);
  return GRUPOS_AJUSTES.map((grupo) => ({ grupo, renglones: rs.filter((r) => r.grupo === grupo) })).filter((g) => g.renglones.length > 0);
}

/** Sin ningún renglón no hay Ajustes: ni en el menú ni por la dirección. */
export function veAjustes(perms: ReadonlySet<PermissionKey>): boolean {
  return renglonesPara(perms).length > 0;
}

/** El renglón al que pertenece una ruta (la suya o una hija), para «dónde estás» y para encender Ajustes en el menú. */
export function ajusteDe(pathname: string): RenglonAjustes | null {
  return RENGLONES_AJUSTES.find((r) => bajoRuta(pathname, r.href)) ?? null;
}
```

- [ ] **Paso 5: Reescribir `src/components/shell/nav-items.ts`:**

```ts
import type { PermissionKey } from '@/lib/permissions/catalog';
import { RENGLONES_AJUSTES, ajusteDe, renglonesPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { bajoRuta } from '@/lib/rutas';
import type { SearchItem } from '@/lib/search';

/** Un ícono por destino: partes, renglones de Ajustes y Avisos (los dibuja nav-icons.ts). */
export type NavIcon = 'inicio' | 'clases' | 'alumnas' | 'mi-perfil' | 'ajustes' | 'cuenta' | 'estudio' | 'equipo' | 'galeria' | 'publicar' | 'permisos' | 'avisos';

export type Parte = 'inicio' | 'clases' | 'alumnas' | 'mi-perfil' | 'ajustes' | 'cuenta';

export type ParteDef = {
  parte: Parte;
  href: string;
  etiqueta: string;
  icono: NavIcon;
  /** null = todo el equipo; si no, basta con uno. Ajustes no lo usa: sale si la persona tiene algún renglón (`veAjustes`). */
  anyOf: readonly PermissionKey[] | null;
  /** false mientras la parte no tiene pantalla: no sale en el menú ni en la barra. */
  existe: boolean;
};

/**
 * Las partes del panel, en el orden de `partesDe` del dibujo (p5-cuentas.js:19-26). El menú y la barra se arman por permisos,
 * no por puesto (spec §4). Caja y Reportes entran aquí cuando existan: Caja entre Alumnas y Ajustes.
 */
export const PARTES: readonly ParteDef[] = [
  { parte: 'inicio', href: '/panel', etiqueta: 'Inicio', icono: 'inicio', anyOf: null, existe: true },
  { parte: 'clases', href: '/panel/clases', etiqueta: 'Clases', icono: 'clases', anyOf: ['clases.ver_todas', 'clases.ver_propias'], existe: false },
  { parte: 'alumnas', href: '/panel/alumnas', etiqueta: 'Alumnas', icono: 'alumnas', anyOf: ['alumnas.ver'], existe: false },
  { parte: 'mi-perfil', href: '/panel/mi-perfil', etiqueta: 'Mi perfil', icono: 'mi-perfil', anyOf: ['perfil.proponer'], existe: true },
  { parte: 'ajustes', href: '/panel/ajustes', etiqueta: 'Ajustes', icono: 'ajustes', anyOf: null, existe: true },
  { parte: 'cuenta', href: '/panel/cuenta', etiqueta: 'Cuenta', icono: 'cuenta', anyOf: null, existe: true },
];

export const AVISOS_HREF = '/panel/avisos';

/** La sección está abierta: la misma ruta o una página hija (Inicio solo en su ruta exacta). */
export function isActive(pathname: string, href: string) {
  return bajoRuta(pathname, href, { raiz: href === '/panel' });
}

function permite(p: ParteDef, perms: ReadonlySet<PermissionKey>) {
  if (p.parte === 'ajustes') return veAjustes(perms);
  return p.anyOf === null || p.anyOf.some((k) => perms.has(k));
}

/**
 * Las partes que le tocan a esta persona. Clases dice «Mis clases» a quien no ve todas.
 * `conPendientes` incluye las que todavía no tienen pantalla: solo para probar la regla completa.
 */
export function partesDe(perms: ReadonlySet<PermissionKey>, { conPendientes = false }: { conPendientes?: boolean } = {}): ParteDef[] {
  return PARTES.filter((p) => (p.existe || conPendientes) && permite(p, perms)).map((p) =>
    p.parte === 'clases' && !perms.has('clases.ver_todas') ? { ...p, etiqueta: 'Mis clases' } : p,
  );
}

const LUGARES = 4;

/** La barra del celular: cuatro o menos, todas; si son más, las tres primeras y «Más» con el resto (spec §4). */
export function barraDe(partes: readonly ParteDef[]): { barra: ParteDef[]; mas: ParteDef[] } {
  if (partes.length <= LUGARES) return { barra: [...partes], mas: [] };
  return { barra: partes.slice(0, LUGARES - 1), mas: partes.slice(LUGARES - 1) };
}

const ABAJO: readonly Parte[] = ['ajustes', 'cuenta'];

/** El menú de computadora: arriba lo del trabajo; abajo, tras la línea, Ajustes y Cuenta (p5-linea.js:36-42). */
export function menuDe(partes: readonly ParteDef[]): { arriba: ParteDef[]; abajo: ParteDef[] } {
  return { arriba: partes.filter((p) => !ABAJO.includes(p.parte)), abajo: partes.filter((p) => ABAJO.includes(p.parte)) };
}

/** ¿Se abre desde el menú? Esas son las madres: no llevan «dónde estás» ni ✕. */
export function esDelMenu(pathname: string): boolean {
  return PARTES.some((p) => p.href === pathname);
}

/** La parte encendida en el menú y en la barra: la de la ruta o, en un renglón de Ajustes y sus hijas, Ajustes. Avisos, ninguna. */
export function parteDe(pathname: string): Parte | null {
  const p = PARTES.find((x) => isActive(pathname, x.href));
  if (p) return p.parte;
  return ajusteDe(pathname) ? 'ajustes' : null;
}

/** El ícono de un destino (para el buscador). */
export function iconoDeRuta(href: string): NavIcon | null {
  return PARTES.find((p) => p.href === href)?.icono ?? RENGLONES_AJUSTES.find((r) => r.href === href)?.icono ?? (href === AVISOS_HREF ? 'avisos' : null);
}

/** Lo que el buscador lee a la derecha y en lo que también busca (las frases de antes, para que se encuentre igual). */
const PISTAS: Partial<Record<string, string>> = {
  '/panel/mi-perfil': 'Tu bio, tu certificación y tu foto',
  '/panel/ajustes': 'Tu página, las clases y los permisos',
  '/panel/cuenta': 'Tu contraseña, el tamaño de la letra y cerrar sesión',
  '/panel/estudio': 'Teléfono, dirección, horario y redes',
  '/panel/equipo': 'Coaches y fundadoras que salen en tu página',
  '/panel/galeria': 'Las fotos de tu página',
  '/panel/publicar': 'Revisa tus cambios y publícalos en tu página',
  '/panel/usuarios': 'Quién entra al panel y qué puede hacer',
  '/panel/avisos': 'Lo que pasó y te toca saber',
};

/** Las secciones que el buscador ofrece, sin preguntarle nada al servidor: las partes, los renglones de Ajustes y Avisos. */
export function searchSections(perms: ReadonlySet<PermissionKey>): SearchItem[] {
  const destinos = [
    ...partesDe(perms).map((p) => ({ label: p.etiqueta, href: p.href })),
    ...renglonesPara(perms).map((r) => ({ label: r.etiqueta, href: r.href })),
    { label: 'Avisos', href: AVISOS_HREF },
  ];
  return destinos.map((d) => ({ kind: 'seccion', label: d.label, href: d.href, ...(PISTAS[d.href] ? { hint: PISTAS[d.href] } : {}) }));
}

/** Además de secciones, encuentra personas: solo entonces hace falta pedir la lista. */
export function searchesPeople(perms: ReadonlySet<PermissionKey>) {
  return perms.has('equipo.editar') || perms.has('cuentas.gestionar');
}
```

- [ ] **Paso 6: Reescribir `src/components/shell/nav-icons.ts`** (íconos de `D/fuente/libre-c.js:7` `ICP` y `p3-linea.js:70-73`: home, cal, users, user, gear, cuenta, pin, img, globo, candado):

```ts
import { Bell, CalendarDays, CircleUserRound, Globe, House, Image, Lock, MapPin, Settings, User, Users, type LucideIcon } from 'lucide-react';
import type { NavIcon } from './nav-items';

/** Un ícono por destino (los del dibujo: ICP en libre-c.js:7 y los renglones de p3-linea.js:70-73). Trazo 1.8 donde se pintan. */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  inicio: House,
  clases: CalendarDays,
  alumnas: Users,
  'mi-perfil': User,
  ajustes: Settings,
  cuenta: CircleUserRound,
  estudio: MapPin,
  equipo: Users,
  galeria: Image,
  publicar: Globe,
  permisos: Lock,
  avisos: Bell,
};
```

- [ ] **Paso 7: Las pruebas puras pasan.** `pnpm test tests/nav.test.ts tests/ajustes-registro.test.ts` → PASS. (`tsc` todavía falla en los componentes: es el paso siguiente.)

- [ ] **Paso 8: Pasar los componentes a la API nueva, sin vestirlos.** `side-nav.tsx`: renglones 11-13 pasan a estos dos (el 14, `import { PersonAvatar } from './person-avatar';`, ya existe y se queda; no se repite, o `tsc` falla con TS2300)

```tsx
import { NAV_ICONS } from './nav-icons';
import { menuDe, parteDe, partesDe } from './nav-items';
```

renglones 26-28 a

```tsx
export function SideNav({ permissions, person }: { permissions: ReadonlySet<PermissionKey>; person: SidePerson }) {
  const pathname = usePathname();
  const { arriba, abajo } = menuDe(partesDe(permissions));
  const activa = parteDe(pathname);
```

y renglones 37-72 (el `<nav>` entero) a

```tsx
      <nav aria-label="Menú principal">
        {[arriba, abajo]
          .filter((grupo) => grupo.length > 0)
          .map((grupo, i) => (
            <ul key={i} className={cn('flex flex-col gap-1.5', i > 0 && 'mt-4.5 border-t border-border pt-4.5')}>
              {grupo.map((p) => {
                const Icon = NAV_ICONS[p.icono];
                const active = activa === p.parte;
                return (
                  <li key={p.parte}>
                    <Link
                      href={p.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 items-center gap-3 rounded-[var(--r-m)] px-3 font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,scale] motion-safe:duration-[var(--t-fast)] motion-safe:active:scale-[.98]',
                        active ? 'bg-surface shadow-[0_1px_2px_rgba(0,0,0,.08)]' : 'hover:bg-ink/6',
                      )}
                    >
                      <Icon className="size-5 shrink-0" aria-hidden />
                      <span>{p.etiqueta}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ))}
      </nav>
```

`breadcrumbs.tsx`: renglón 7 `import { NAV_ITEMS } from './nav-items';` → `import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';` y renglones 48-55 (`crumbsFor`) a

```tsx
export function crumbsFor(pathname: string, name: string | null): { label: string; href?: string }[] {
  const section = RENGLONES_AJUSTES.find((r) => pathname.startsWith(r.href + '/'));
  if (!section) return [];
  const rest = pathname.slice(section.href.length + 1).split('/').filter(Boolean);
  if (rest.length === 0) return [];
  const labels = CHILD_LABELS[section.href] ?? {};
  return [{ label: section.etiqueta, href: section.href }, { label: name ?? labels[rest[0]] ?? labels['*'] ?? section.etiqueta }];
}
```

`command-palette.tsx`: renglones 14-15 → `import { NAV_ICONS } from './nav-icons';` y `import { iconoDeRuta, searchSections, searchesPeople } from './nav-items';`; renglones 29-34 →

```tsx
function iconFor(item: SearchItem): LucideIcon {
  if (item.kind === 'persona') return UserRound;
  if (item.kind === 'cuenta') return KeyRound;
  const icono = iconoDeRuta(item.href);
  return icono ? NAV_ICONS[icono] : Search;
}
```

`shell.tsx`: quitar el renglón 11 (`import { AVISOS_HREF }…`); en las props (renglones 26-41) quitar `badges` y su comentario; quitar el renglón 46 (`navBadges`); renglón 67 → `<SideNav permissions={perms} person={person} />`; renglón 99 → `<PhoneBottom permissions={perms} person={person} />`.

`layout.tsx`: quitar el renglón 16 (`countPendingRequests`) y `can` del renglón 15 (`import { requirePanelSession } from '@/lib/session';`); en `Promise.all` (45-52) quitar el primer elemento y `pending` del destructurado (`const [unread, publish, textSize, photoUrl] = …`); quitar el renglón 62 (`badges={{ '/panel/equipo': pending }}`). El número de solicitudes por revisar pasa al renglón Equipo de Ajustes (3.3).

`phone-bottom.tsx` completo:

```tsx
'use client';

import type { PermissionKey } from '@/lib/permissions/catalog';
import { Dock } from './dock';
import { useSaveBarSlot } from './save-bar-context';
import type { SidePerson } from './side-nav';

/**
 * Lo que va abajo en el celular, en el espacio que reserva `--bottom-h` (globals.css).
 * Normalmente la barra de partes; con cambios sin guardar, la barra de guardar ocupa su lugar
 * (se cruzan; con movimiento reducido, de golpe). La barra de guardar es una sola para celular y
 * computadora y la pone el armazón (Shell); mientras se ve, pone su alto en --bottom-h.
 */
export function PhoneBottom(props: { permissions: ReadonlySet<PermissionKey>; person: SidePerson }) {
  const dirty = !!useSaveBarSlot().state?.dirty;
  return <Dock {...props} away={dirty} />;
}
```

`dock.tsx` completo (la ropa es de la 3.6; aquí solo qué lleva):

```tsx
'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { MoreSheet } from './more-sheet';
import { NAV_ICONS } from './nav-icons';
import { barraDe, parteDe, partesDe } from './nav-items';
import type { SidePerson } from './side-nav';

const ITEM =
  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[0.1875rem] rounded-[1.25rem] text-[0.8125rem] leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dock-on)] motion-safe:transition-[background-color,color,scale] motion-safe:duration-(--t-base) motion-safe:active:scale-[.93]';
const ON = 'bg-[var(--dock-on)] text-[var(--on-dock-on)]';

/**
 * Barra del celular: las partes de `barraDe` (cuatro o menos, todas; si no, tres y «Más»).
 * Con `away`, cede su lugar a la barra de guardar: se desvanece y no se puede tocar ni enfocar.
 */
export function Dock({ permissions, person, away = false }: { permissions: ReadonlySet<PermissionKey>; person: SidePerson; away?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { barra, mas } = barraDe(partesDe(permissions));
  const activa = parteDe(pathname);
  const masActiva = mas.some((p) => p.parte === activa);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(var(--dock-b)+2rem)] bg-linear-to-t from-background from-45% to-transparent lg:hidden" />
      <nav
        aria-label="Secciones"
        aria-hidden={away || undefined}
        inert={away}
        className={cn(
          'fixed inset-x-3 bottom-(--dock-b) z-30 flex h-[4.125rem] rounded-[1.625rem] bg-dock p-1.5 text-on-dock shadow-[0_18px_40px_-12px_rgba(0,0,0,.5)] motion-safe:transition-opacity motion-safe:duration-(--t-base) lg:hidden',
          away && 'pointer-events-none opacity-0',
        )}
      >
        <ul className="flex w-full">
          {barra.map((p) => {
            const Icon = NAV_ICONS[p.icono];
            const active = activa === p.parte;
            return (
              <li key={p.parte} className="flex min-w-0 flex-1">
                <Link href={p.href} aria-current={active ? 'page' : undefined} className={cn(ITEM, active ? ON : 'hover:bg-white/8')}>
                  <Icon className="size-[1.375rem] shrink-0" aria-hidden />
                  <span className="max-w-full px-0.5 text-center break-words">{p.etiqueta}</span>
                </Link>
              </li>
            );
          })}
          {mas.length > 0 && (
            <li className="flex min-w-0 flex-1">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-current={masActiva ? 'true' : undefined}
                onClick={() => setOpen(true)}
                className={cn(ITEM, masActiva ? ON : 'hover:bg-white/8')}
              >
                <Menu className="size-[1.375rem] shrink-0" aria-hidden />
                <span>Más</span>
              </button>
            </li>
          )}
        </ul>
      </nav>
      {mas.length > 0 && <MoreSheet open={open} onOpenChange={setOpen} items={mas} pathname={pathname} person={person} />}
    </>
  );
}
```

`more-sheet.tsx` completo (qué lleva «Más»: `D/fuente/p5-v2.js:17-23`, `mash5`: tu cuenta arriba; abajo lo que no cupo, «Ver mi página» y «Cerrar sesión»; sin el renglón de apoyo de cada parte, tampoco el de Ajustes, D-54 — ya decidido, «Sin descripciones en "Más"» de las dudas):

```tsx
'use client';

import { ChevronRight, ExternalLink, Globe, LogOut } from 'lucide-react';
import Link from 'next/link';
import { Sheet } from '@/components/kit/sheet';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { SITE_HOST, SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { parteDe, type ParteDef } from './nav-items';
import { PersonAvatar } from './person-avatar';
import type { SidePerson } from './side-nav';

const ROW =
  'flex min-h-16 items-center gap-4 rounded-[var(--r-m)] px-3 py-2.5 text-ink hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,scale] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.98]';

/**
 * «Más» del celular (bloque 5, `mas-cel`; p5-v2.js:17-23): lo que `barraDe` deja fuera de la barra.
 * Tu cuenta va arriba con tu foto y tu nombre; abajo, lo demás (Ajustes; Reportes cuando exista), «Ver mi página» y «Cerrar sesión».
 * Quien tiene cuatro partes o menos (la coach) no la tiene: cierra sesión desde Cuenta.
 */
export function MoreSheet({
  open,
  onOpenChange,
  items,
  pathname,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ParteDef[];
  pathname: string;
  person: SidePerson;
}) {
  const activa = parteDe(pathname);
  const account = items.find((i) => i.parte === 'cuenta');
  const rest = items.filter((i) => i.parte !== 'cuenta');
  const close = () => onOpenChange(false);
  const { signOut, leaving } = useSignOut();

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Más">
      <nav aria-label="Más secciones">
        {account && (
          <Link
            href={account.href}
            onClick={close}
            aria-label={`${person.name}, tu cuenta`}
            aria-current={activa === 'cuenta' ? 'page' : undefined}
            className={cn(ROW, 'mb-3', activa === 'cuenta' && 'bg-tint')}
          >
            <PersonAvatar person={person} className="w-12 text-lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] leading-tight font-medium">{person.name}</span>
              <span className="block text-base text-muted-ink">{person.role ? `${person.role} · Tu cuenta` : 'Tu cuenta'}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
          </Link>
        )}
        <ul className="flex flex-col gap-1 rounded-[var(--r-l)] bg-surface p-1.5 shadow-line-ring">
          {rest.map((p) => {
            const Icon = NAV_ICONS[p.icono];
            const active = activa === p.parte;
            return (
              <li key={p.parte}>
                <Link href={p.href} onClick={close} aria-current={active ? 'page' : undefined} className={cn(ROW, active && 'bg-tint')}>
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1 text-[1.0625rem] leading-tight font-medium">{p.etiqueta}</span>
                  <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
                </Link>
              </li>
            );
          })}
          <li>
            <a href={SITE_URL} target="_blank" rel="noopener" onClick={close} className={ROW}>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                <Globe className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[1.0625rem] leading-tight font-medium">Ver mi página</span>
                <span className="block text-base text-muted-ink">{SITE_HOST}</span>
              </span>
              <span className="sr-only">(se abre en otra pestaña)</span>
              <ExternalLink className="size-5 shrink-0 text-muted-ink" aria-hidden />
            </a>
          </li>
          <li>
            <button type="button" onClick={signOut} disabled={leaving} className={cn(ROW, 'w-full text-left disabled:opacity-60')}>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                <LogOut className="size-5" />
              </span>
              <span className="min-w-0 flex-1 text-[1.0625rem] leading-tight font-medium">{leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
            </button>
          </li>
        </ul>
      </nav>
    </Sheet>
  );
}
```

- [ ] **Paso 9: `tests/rutas.test.ts`.** Renglón 2 → `import { AVISOS_HREF, PARTES, isActive } from '@/components/shell/nav-items';` y, debajo de los imports, `import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';` más

```ts
/** Todos los destinos del panel: partes, renglones de Ajustes y Avisos. */
const PANEL = [...PARTES.map((p) => p.href), ...RENGLONES_AJUSTES.map((r) => r.href), AVISOS_HREF];
```

Renglón 34 → `const BASES = [...PANEL, ...MAIN_NAV.flatMap((i) => [i.href, ...(i.also ?? [])])];`. Renglón 58 → `for (const href of [...new Set([...PANEL, '/', '/panel/'])]) {`.

- [ ] **Paso 10: La captura que rompe «Más».** En `tests/e2e/capturas-panel.spec.ts`, renglones 87-104 (la prueba `el armazón: «Más» en el teléfono y el buscador en la computadora`) pasan a:

```ts
  test('el armazón: el buscador en la computadora', async ({ page }, info) => {
    // En el teléfono ya no hay «Más» que abrir: con Clases y Alumnas sin pantalla nadie tiene más de cuatro partes (barraDe).
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel');
      await page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await foto(page, ancho, 'armazon-buscador');
      await page.keyboard.press('Escape');
    }
  });
```

- [ ] **Paso 11: Comprobar.** `pnpm exec tsc --noEmit -p .` (sin errores), `pnpm lint`, `pnpm test` (todo en verde; `tests/nav.test.ts`, `tests/rutas.test.ts`, `tests/ajustes-registro.test.ts` incluidas). `grep -rn "NAV_ITEMS\|navGroups\|dockItems\|visibleNavItems\|badgeText" src tests` → sin resultados.

- [ ] **Paso 12: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/ajustes-registro.ts src/components/shell src/app/panel/layout.tsx tests/nav.test.ts tests/rutas.test.ts tests/ajustes-registro.test.ts tests/e2e/capturas-panel.spec.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: el menú y la barra salen de las partes por permisos; Usuarios pasa a Ajustes como Permisos y el registro de Ajustes"
```

Capturas que cambian por la 3.2 (se ven en la red del paso 6 de la 3.1): en computadora, el menú de Gerencia pasa de «Inicio / Tu página: Estudio, Equipo, Galería / Accesos: Usuarios / Para ti: Avisos, Mi cuenta» a «Inicio» arriba y «Ajustes, Cuenta» abajo (y «Ajustes» encendido en Estudio, Equipo, Galería, Publicar y Usuarios); la coach, «Inicio, Mi perfil» y «Cuenta». En el teléfono, la barra de Gerencia pasa a Inicio, Ajustes, Cuenta (sin «Más»); la de la coach, Inicio, Mi perfil, Cuenta. `armazon-mas` (390) ya no se saca. Las migas de las hijas de Usuarios dicen «Permisos».

---

##### Task 3.3: La página de Ajustes

**Depende de:** 3.2 (registro y `NAV_ICONS`). **Tanda B.** Usa los tokens de la 3.1 (`bg-surface`, `shadow-card`, `text-muted-ink`, `luma-entra`): sin la 3.1 unida compila igual, pero se ve con los valores viejos.

**Files:**
- Modify: `src/lib/panel/ajustes-registro.ts` (al final: `avisoDeRenglon`), `tests/ajustes-registro.test.ts` (al final y el import del renglón 2)
- Create: `src/app/panel/ajustes/page.tsx`, `src/app/panel/ajustes/ajustes-lista.tsx`, `src/components/kit/renglon-liga.tsx` (`RenglonLiga`: el renglón que se toca y se pinta; lo reusa la ficha en la 5.5)
- Modify: `tests/e2e/capturas-panel.spec.ts` (la pantalla `ajustes`, junto a la de `estudio`)

Las dos columnas sin huecos no son pieza aparte: Ajustes las hace con columnas de CSS (`[columns:2_18.75rem]` y `break-inside-avoid`) y nadie más las usa (al juntar se quitó `DosColumnas` del contrato del paso 4).

Del dibujo (bloque 5, `ajustes`; `D/fuente/p5-v2.js:65-83`, `p5-v2.css:23-30,86-87`, `p3-linea.css:41-52`, `libre-d.css:4,32-33,55-57`): eyebrow «El estudio» y título «Ajustes»; una tarjeta por grupo con su nombre arriba; renglones con ícono, nombre y flecha; en computadora dos columnas que se acomodan cada una por su lado; al pasar el ratón el renglón se pinta (marfil, 3 px arriba y abajo, 12 de lado) y la flecha avanza 4 px y se pone carbón; «Ver mi página» como liga en la cabecera de «Tu página»; Publicar con su número en serif tierra. Sin renglón de apoyo (D-54; ya decidido en las dudas): solo dice algo el renglón que tiene algo pendiente. El número de solicitudes por revisar vive aquí, en el renglón de Equipo, y no en «Ajustes» del menú (respuesta 2).

- [ ] **Paso 1: Prueba que falla.** Sumar `avisoDeRenglon` al import del renglón 2 de `tests/ajustes-registro.test.ts` y, al final:

```ts
describe('lo que dice un renglón de Ajustes, solo si hay algo pendiente', () => {
  const cuentas = (porRevisar: number, porPublicar: number) => ({ porRevisar, porPublicar });
  it('Equipo, con cambios de las coaches por revisar', () => {
    expect(avisoDeRenglon('equipo', cuentas(1, 0))).toEqual({ texto: '1 cambio por revisar' });
    expect(avisoDeRenglon('equipo', cuentas(3, 0))).toEqual({ texto: '3 cambios por revisar' });
    expect(avisoDeRenglon('equipo', cuentas(0, 5))).toBeNull();
  });
  it('Publicar, con su número', () => {
    expect(avisoDeRenglon('publicar', cuentas(0, 2))).toEqual({ numero: 2, etiqueta: '2 por publicar' });
    expect(avisoDeRenglon('publicar', cuentas(4, 0))).toBeNull();
  });
  it('los demás no dicen nada', () => {
    for (const c of ['estudio', 'galeria', 'permisos']) expect(avisoDeRenglon(c, cuentas(9, 9))).toBeNull();
  });
});
```

- [ ] **Paso 2: Correr y ver que falla.** `pnpm test tests/ajustes-registro.test.ts` → FAIL «avisoDeRenglon is not a function».

- [ ] **Paso 3: Al final de `src/lib/panel/ajustes-registro.ts`:**

```ts
export type AvisoDeRenglon = { texto: string } | { numero: number; etiqueta: string };

/**
 * Lo único que dice un renglón además de su nombre: algo pendiente (D-54).
 * Equipo: los cambios que mandaron las coaches. Publicar: los cambios que esperan salir, como número (p5-v2.js:81).
 */
export function avisoDeRenglon(clave: string, { porRevisar, porPublicar }: { porRevisar: number; porPublicar: number }): AvisoDeRenglon | null {
  if (clave === 'equipo' && porRevisar > 0) return { texto: `${porRevisar} ${porRevisar === 1 ? 'cambio' : 'cambios'} por revisar` };
  if (clave === 'publicar' && porPublicar > 0) return { numero: porPublicar, etiqueta: `${porPublicar} por publicar` };
  return null;
}
```

- [ ] **Paso 4: Correr.** `pnpm test tests/ajustes-registro.test.ts` → PASS.

- [ ] **Paso 5: Crear `src/app/panel/ajustes/page.tsx`:**

```tsx
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { gruposPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { can, requireMember } from '@/lib/session';
import { countPendingRequests } from '@/lib/team/requests';
import { AjustesLista } from './ajustes-lista';

/** Ajustes (spec del panel §9): sin ningún renglón no hay Ajustes, tampoco por la dirección. */
export default async function AjustesPage() {
  const member = await requireMember();
  if (!veAjustes(member.permissions)) return <NoAccess />;
  const porRevisar = can(member, 'perfil.aprobar') ? await countPendingRequests(db, member) : 0;
  return <AjustesLista grupos={gruposPara(member.permissions)} porRevisar={porRevisar} />;
}
```

- [ ] **Paso 6: Crear `src/app/panel/ajustes/ajustes-lista.tsx`:**

```tsx
'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePublish } from '@/components/publish/publish-provider';
import { NAV_ICONS } from '@/components/shell/nav-icons';
import { avisoDeRenglon, type AvisoDeRenglon, type GrupoVisible, type RenglonAjustes } from '@/lib/panel/ajustes-registro';
import { SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';

/** Entrada de la línea: cada tarjeta 50 ms después de la anterior (b5x-entra y su escalera, p5-v2.css:224,239-244). */
const ENTRA = 'motion-safe:animate-[luma-entra_250ms_var(--e-ui)_both]';
const entrada = (i: number) => ({ animationDelay: `${120 + 50 * i}ms` });
// font-sans: el h2 del grupo hereda Young Serif de globals.css (@layer base, h1/h2); el dibujo lo pone en Outfit (.d-et).
const ETIQUETA = 'font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';

/**
 * La lista de Ajustes (bloque 5, `ajustes`; spec §9). Una tarjeta por grupo; con lugar, dos columnas que se
 * acomodan cada una por su lado (cols5, p5-v2.js:59-64; aquí columnas de CSS de 300 px mínimo, sin huecos, solo
 * desde lg: en celular y a 768, una).
 */
export function AjustesLista({ grupos, porRevisar }: { grupos: GrupoVisible[]; porRevisar: number }) {
  const { view } = usePublish();
  const cuentas = { porRevisar, porPublicar: view.count };
  return (
    <div className="mx-auto w-full max-w-[1280px]">
      {/* libre-d.css:30-33: 16 de aire en celular (.d-cu), h1 con -.025em, alto de renglón 1.1 y 4 arriba. */}
      <header className={cn('mb-4 lg:mb-6', ENTRA)}>
        <p className={ETIQUETA}>El estudio</p>
        <h1 className="mt-1 font-heading text-[1.6875rem] leading-[1.1] tracking-[-.025em] lg:text-[2.5rem]">Ajustes</h1>
      </header>
      {/* Una columna en celular y a 768 (spec §9; cols5 parte en dos solo con S.pc, p5-v2.js:62); dos en computadora. */}
      <div className="lg:gap-x-5 lg:[columns:2_18.75rem]">
        {grupos.map((g, i) => (
          <section
            key={g.grupo}
            aria-labelledby={`grupo-${i}`}
            style={entrada(i)}
            className={cn('mb-4 break-inside-avoid rounded-card bg-surface px-5 py-2 shadow-card lg:mb-5 lg:px-6 lg:py-2.5', ENTRA)}
          >
            <div className="flex min-h-11 items-center justify-between gap-3 pt-3 pb-1">
              <h2 id={`grupo-${i}`} className={ETIQUETA}>
                {g.grupo}
              </h2>
              {g.grupo === 'Tu página' && (
                <a
                  href={SITE_URL}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink underline decoration-line-2 underline-offset-4 hover:text-hi focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {/* El globo de 18 con 6 de espacio (verPag(), p5-linea.js:76; .c-tx, libre-c.css:23). */}
                  <Globe className="size-[1.125rem]" strokeWidth={1.8} aria-hidden />
                  Ver mi página<span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
              )}
            </div>
            <ul>
              {g.renglones.map((r) => (
                <Renglon key={r.clave} r={r} aviso={avisoDeRenglon(r.clave, cuentas)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Renglon({ r, aviso }: { r: RenglonAjustes; aviso: AvisoDeRenglon | null }) {
  const Icon = NAV_ICONS[r.icono];
  const numero = aviso && 'numero' in aviso ? aviso : null;
  const texto = aviso && 'texto' in aviso ? aviso.texto : null;
  return (
    <li className="border-t border-border first:border-t-0">
      <RenglonLiga
        href={r.href}
        ariaLabel={numero ? `${r.etiqueta}, ${numero.etiqueta}` : undefined}
        icono={
          // El círculo del dibujo (ren() → ci(), p3-linea.js:57 y libre-d.js:20; .d-ci, libre-d.css:20-21): 40, marfil, línea fina, ícono de 20.
          <span className="grid size-10 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
            <Icon className="size-5" strokeWidth={1.8} />
          </span>
        }
        titulo={r.etiqueta}
        detalle={texto}
        numero={numero?.numero}
      />
    </li>
  );
}
```

En los imports de `ajustes-lista.tsx`, `ChevronRight` y `Link` salen, el de `lucide-react` queda en `import { Globe } from 'lucide-react';` y entra `import { RenglonLiga } from '@/components/kit/renglon-liga';`.

- [ ] **Paso 6b: Crear `src/components/kit/renglon-liga.tsx`** (la pieza que reusa la ficha en la 5.5; el paso 4 la nombra en su contrato):

```tsx
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * El renglón que se toca y se pinta (bloque 5; p3-linea.css:44-52, p5-v2.css:23-30): 64 de alto, lo de la izquierda
 * (un ícono o un círculo con ícono), el título, una línea de abajo si hay algo pendiente, un número en serif tierra
 * (Publicar) y la flecha. Al pasar el ratón se pinta (marfil, 3 px arriba y abajo, 12 de lado, radio 16) y la flecha
 * avanza 4 px y se pone carbón; al apretar se hunde. Con menos movimiento, sin transición.
 */
export function RenglonLiga({
  href,
  icono,
  titulo,
  detalle,
  numero,
  ariaLabel,
  className,
}: {
  href: string;
  icono?: ReactNode;
  titulo: ReactNode;
  detalle?: ReactNode;
  numero?: number;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn(
        'group relative flex min-h-16 items-center gap-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:active:scale-[.98]',
        className,
      )}
    >
      {/* Se pinta al pasar el ratón (p5-v2.css:23-27): 3 px arriba y abajo, 12 de lado, radio 16. */}
      {/* rounded-[1rem], no rounded-2xl: en este proyecto rounded-2xl mide 28 (globals.css:79). */}
      <span aria-hidden className="absolute -inset-x-3 inset-y-[3px] rounded-[1rem] bg-background opacity-0 group-hover:opacity-100 motion-safe:transition-opacity motion-safe:duration-250" />
      {icono ? (
        <span aria-hidden className="relative flex shrink-0">
          {icono}
        </span>
      ) : null}
      <span className="relative flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-base leading-[1.3] font-medium">{titulo}</span>
        {detalle ? <span className="text-sm leading-[1.35] text-muted-ink">{detalle}</span> : null}
      </span>
      {numero ? <strong className="relative font-heading text-xl font-normal text-hi">{numero}</strong> : null}
      <ChevronRight
        className="relative size-[1.125rem] shrink-0 text-muted-ink group-hover:translate-x-1 group-hover:text-ink motion-safe:transition-[translate,color] motion-safe:duration-250"
        aria-hidden
      />
    </Link>
  );
}
```

- [ ] **Paso 7: La captura.** En `tests/e2e/capturas-panel.spec.ts`, en la lista de pantallas de Gerencia donde está `estudio` (`grep -n "estudio" tests/e2e/capturas-panel.spec.ts`), sumar antes, con la misma forma que esa entrada, la pantalla `ajustes` con la ruta `/panel/ajustes`. En el mismo archivo, el ancho de 768 que pide `DESIGN_RULES.md` §11 para el panel (hoy solo conoce 390, 1024, 1280 y 1440), sin cambiar la red (`scripts/red.cjs` no pasa `CAP_768`):

```ts
const ALTO = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 } as const;
```

y en `anchosDe`, `if (info.project.name === 'telefono') return process.env.CAP_768 ? [390, 768] : [390];`. Al comentario de arriba («Anchos de DESIGN_RULES §11…») se le suma «; con CAP_768=1, también el teléfono a 768».

- [ ] **Paso 8: Comprobar.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`, `pnpm build` → en verde, con `/panel/ajustes` en la lista de rutas del build.

- [ ] **Paso 9: Comprobación visual** (sección de arriba): dibujo `ajustes-cel ajustes-pc ajustes-pc@1024x800#ajustes-1024`; app `fidelidad/app-3d/{390,768,1024,1280,1440}/ajustes.png`. Se mide contra `p5-v2.css:23-30,86-87` y `p3-linea.css:41-52`: tarjeta blanca de radio 24 con la sombra tierra suave; renglón de 64; ícono en un círculo de 40, marfil, con línea fina, ícono de 20 con trazo 1.8; flecha de 18; nombre del grupo en Outfit 12/600, no en serif; «Ver mi página» con su globo de 18; lo que se pinta al pasar el ratón con radio 16; dos columnas a 1024, 1280 y 1440, una a 390 y 768; el número de Publicar en serif tierra de 20. Pasar el ratón por un renglón (se pinta, la flecha avanza) y recargar (entrada); con movimiento reducido (DevTools) no hay entrada. Con la coach, `/panel/ajustes` enseña «Esta parte la lleva gerencia».

- [ ] **Paso 10: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/ajustes-registro.ts tests/ajustes-registro.test.ts src/app/panel/ajustes src/components/kit/renglon-liga.tsx tests/e2e/capturas-panel.spec.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: la página de Ajustes, en columnas, con lo pendiente de Equipo y de Publicar"
```

Capturas: `ajustes` es nueva, a los cuatro anchos; las demás no cambian por esta tarea.

---

##### Task 3.4: «Dónde estás», la pila de rutas y los ganchos de gestos

**Depende de:** 3.2, 3.3. **Tanda C.**

**Files:**
- Create: `src/lib/panel/donde-estas.ts`, `src/lib/panel/regresar.ts`, `src/components/shell/use-regresar.ts`, `src/lib/use-esconder-al-bajar.ts`, `src/lib/use-regresar-deslizando.ts`, `tests/donde-estas.test.ts`, `tests/regresar.test.ts`
- Modify: `src/components/shell/breadcrumbs.tsx:3-7,43-55,57-81,83-100`

D-55: toda pantalla que no se abre desde el menú lleva «dónde estás»; las de Ajustes empiezan con «Ajustes ›». D-56 y DESIGN_RULES §6: la ✕ regresa a donde venías; sin pantalla anterior, a la madre. La pila vive en `sessionStorage` (`luma_pila`): una pestaña nueva empieza de cero.

- [ ] **Paso 1: Pruebas que fallan.** Crear `tests/donde-estas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { madreDe, migasDe } from '@/lib/panel/donde-estas';

describe('dónde estás (D-55)', () => {
  it('las pantallas del menú no llevan', () => {
    for (const r of ['/panel', '/panel/ajustes', '/panel/cuenta', '/panel/mi-perfil']) expect(migasDe(r), r).toEqual([]);
  });
  it('un renglón de Ajustes empieza con «Ajustes ›»', () => {
    expect(migasDe('/panel/estudio')).toEqual([{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Estudio' }]);
    expect(migasDe('/panel/usuarios')).toEqual([{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Permisos' }]);
  });
  it('una hija de un renglón: con su nombre o, si la página no lo pone, el genérico', () => {
    expect(migasDe('/panel/equipo/abc', 'Vero')).toEqual([
      { etiqueta: 'Ajustes', href: '/panel/ajustes' },
      { etiqueta: 'Equipo', href: '/panel/equipo' },
      { etiqueta: 'Vero' },
    ]);
    expect(migasDe('/panel/equipo/nueva').at(-1)).toEqual({ etiqueta: 'Agregar al equipo' });
    expect(migasDe('/panel/equipo/solicitudes/7').at(-1)).toEqual({ etiqueta: 'Solicitud' });
    expect(migasDe('/panel/usuarios/u1').at(-1)).toEqual({ etiqueta: 'Persona' });
  });
  it('una hija de una parte del menú', () => {
    expect(migasDe('/panel/cuenta/clave', 'Contraseña')).toEqual([{ etiqueta: 'Cuenta', href: '/panel/cuenta' }, { etiqueta: 'Contraseña' }]);
  });
  it('Avisos no lleva (en el paso 5 se abre desde la campana)', () => {
    expect(migasDe('/panel/avisos')).toEqual([]);
  });
});

describe('la madre: a dónde va la ✕ sin pantalla anterior', () => {
  it('la miga anterior o, si no hay, Inicio', () => {
    expect(madreDe('/panel/estudio')).toBe('/panel/ajustes');
    expect(madreDe('/panel/equipo/abc')).toBe('/panel/equipo');
    expect(madreDe('/panel/avisos')).toBe('/panel');
    expect(madreDe('/panel/cuenta')).toBe('/panel');
  });
});
```

Crear `tests/regresar.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { PILA_MAX, apilar, hayAnterior, iniciarPila, leerPila } from '@/lib/panel/regresar';
import { escondidaTras } from '@/lib/use-esconder-al-bajar';
import { DISTANCIA, ORILLA, esDeslizarParaRegresar } from '@/lib/use-regresar-deslizando';

describe('la pila de rutas', () => {
  it('empieza con la pantalla en la que entras', () => {
    expect(iniciarPila('/panel/estudio')).toEqual(['/panel/estudio']);
    expect(hayAnterior(iniciarPila('/panel/estudio'))).toBe(false);
  });
  it('ir a otra pantalla la apila; regresar a la anterior la saca', () => {
    let p = iniciarPila('/panel');
    p = apilar(p, '/panel/ajustes');
    p = apilar(p, '/panel/estudio');
    expect(p).toEqual(['/panel', '/panel/ajustes', '/panel/estudio']);
    p = apilar(p, '/panel/ajustes');
    expect(p).toEqual(['/panel', '/panel/ajustes']);
    expect(hayAnterior(p)).toBe(true);
  });
  it('la misma pantalla otra vez no apila', () => {
    expect(apilar(['/panel'], '/panel')).toEqual(['/panel']);
  });
  it('no crece sin fin', () => {
    let p = iniciarPila('/panel/0');
    for (let i = 1; i < 100; i++) p = apilar(p, `/panel/${i}`);
    expect(p).toHaveLength(PILA_MAX);
    expect(p.at(-1)).toBe('/panel/99');
  });
  it('lo guardado que no es una lista de rutas se ignora', () => {
    expect(leerPila(null)).toEqual([]);
    expect(leerPila('{')).toEqual([]);
    expect(leerPila('[1,2]')).toEqual([]);
    expect(leerPila('["/panel","/panel/ajustes"]')).toEqual(['/panel', '/panel/ajustes']);
  });
});

describe('la barra se esconde al bajar', () => {
  it('bajar la esconde; subir la enseña; arriba de todo siempre se ve', () => {
    expect(escondidaTras(100, 140, false)).toBe(true);
    expect(escondidaTras(140, 100, true)).toBe(false);
    expect(escondidaTras(40, 0, true)).toBe(false);
  });
  it('un movimiento chico no la cambia', () => {
    expect(escondidaTras(100, 104, false)).toBe(false);
    expect(escondidaTras(100, 104, true)).toBe(true);
  });
});

describe('deslizar para regresar (DESIGN_RULES §6)', () => {
  it('desde la orilla izquierda, a la derecha y más de lado que de alto', () => {
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 10 + DISTANCIA, y: 310 })).toBe(true);
  });
  it('lejos de la orilla, corto o en diagonal, no', () => {
    expect(esDeslizarParaRegresar({ x: ORILLA + 1, y: 300 }, { x: 200, y: 300 })).toBe(false);
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 10 + DISTANCIA - 1, y: 300 })).toBe(false);
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 110, y: 380 })).toBe(false);
  });
});
```

- [ ] **Paso 2: Correr y ver que fallan.** `pnpm test tests/donde-estas.test.ts tests/regresar.test.ts` → FAIL (módulos que no existen).

- [ ] **Paso 3: Crear `src/lib/panel/donde-estas.ts`:**

```ts
import { PARTES, esDelMenu } from '@/components/shell/nav-items';
import { RENGLONES_AJUSTES } from './ajustes-registro';

export type Miga = { etiqueta: string; href?: string };

/** Nombre genérico de cada hija, por si la página no pone el suyo con `<CrumbName>`. */
export const NOMBRES_DE_HIJAS: Record<string, Record<string, string>> = {
  '/panel/equipo': { nueva: 'Agregar al equipo', solicitudes: 'Solicitud', '*': 'Ficha' },
  '/panel/usuarios': { nueva: 'Agregar persona', '*': 'Persona' },
};

const AJUSTES: Miga = { etiqueta: 'Ajustes', href: '/panel/ajustes' };

function hija(base: string, resto: string[], nombre: string | undefined, porDefecto: string): Miga {
  const fijos = NOMBRES_DE_HIJAS[base] ?? {};
  return { etiqueta: nombre ?? fijos[resto[0]] ?? fijos['*'] ?? porDefecto };
}

const resto = (pathname: string, base: string) => pathname.slice(base.length + 1).split('/').filter(Boolean);

/**
 * «Dónde estás» (D-55): toda pantalla que no se abre desde el menú; las de Ajustes empiezan con «Ajustes ›».
 * `nombre` es el de lo que muestra la pantalla (la coach, la persona). Avisos y las pantallas del menú no llevan.
 */
export function migasDe(pathname: string, nombre?: string): Miga[] {
  if (esDelMenu(pathname)) return [];
  const r = RENGLONES_AJUSTES.find((x) => pathname === x.href || pathname.startsWith(x.href + '/'));
  if (r) {
    const rs = resto(pathname, r.href);
    if (rs.length === 0) return [AJUSTES, { etiqueta: r.etiqueta }];
    return [AJUSTES, { etiqueta: r.etiqueta, href: r.href }, hija(r.href, rs, nombre, r.etiqueta)];
  }
  const p = PARTES.find((x) => x.href !== '/panel' && pathname.startsWith(x.href + '/'));
  if (p) return [{ etiqueta: p.etiqueta, href: p.href }, hija(p.href, resto(pathname, p.href), nombre, p.etiqueta)];
  return [];
}

/** La madre (D-56): a dónde va la ✕ si no hay pantalla anterior. La miga anterior o, si no hay, Inicio. */
export function madreDe(pathname: string): string {
  return migasDe(pathname).at(-2)?.href ?? '/panel';
}
```

- [ ] **Paso 4: Crear `src/lib/panel/regresar.ts`:**

```ts
/** La pila de rutas de esta pestaña (sessionStorage): con ella la ✕ sabe si hay pantalla anterior (D-56). */
export const PILA_KEY = 'luma_pila';
export const PILA_MAX = 30;

export function leerPila(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) && v.every((s) => typeof s === 'string') ? (v as string[]).slice(-PILA_MAX) : [];
  } catch {
    return [];
  }
}

export function iniciarPila(pathname: string): string[] {
  return [pathname];
}

/** Ir a otra pantalla la apila; si es la anterior (regresaste), la saca. */
export function apilar(pila: readonly string[], pathname: string): string[] {
  const n = pila.length;
  if (pila[n - 1] === pathname) return [...pila];
  if (n >= 2 && pila[n - 2] === pathname) return pila.slice(0, -1);
  return [...pila, pathname].slice(-PILA_MAX);
}

export function hayAnterior(pila: readonly string[]): boolean {
  return pila.length > 1;
}
```

- [ ] **Paso 5: Crear `src/lib/use-esconder-al-bajar.ts`:**

```ts
'use client';

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';

export const UMBRAL_BAJAR = 8;

/** ¿Escondida después de ir de `antes` a `ahora`? Bajar esconde, subir enseña, arriba de todo se ve; un movimiento chico no cambia. */
export function escondidaTras(antes: number, ahora: number, escondida: boolean, umbral = UMBRAL_BAJAR): boolean {
  if (ahora <= 0) return false;
  const d = ahora - antes;
  if (Math.abs(d) < umbral) return escondida;
  return d > 0;
}

/** La barra flotante del celular se esconde al bajar y vuelve al subir (spec §4). Con movimiento reducido no se esconde. */
export function useEsconderAlBajar({ umbral = UMBRAL_BAJAR, activo = true }: { umbral?: number; activo?: boolean } = {}): boolean {
  const [escondida, setEscondida] = useState(false);
  useEffect(() => {
    if (!activo || prefersReducedMotion()) {
      setEscondida(false);
      return;
    }
    let antes = window.scrollY;
    let pendiente = false;
    const alMover = () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => {
        pendiente = false;
        const ahora = window.scrollY;
        if (Math.abs(ahora - antes) < umbral && ahora > 0) return;
        const desde = antes;
        setEscondida((e) => escondidaTras(desde, ahora, e, umbral));
        antes = ahora;
      });
    };
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, [umbral, activo]);
  return escondida;
}
```

- [ ] **Paso 6: Crear `src/lib/use-regresar-deslizando.ts`:**

```ts
'use client';

import { useEffect, useRef } from 'react';

export const ORILLA = 24;
export const DISTANCIA = 72;

type Punto = { x: number; y: number };

/** Desde la orilla izquierda (24 px), a la derecha al menos 72 px y el doble de lado que de alto. */
export function esDeslizarParaRegresar(inicio: Punto, fin: Punto): boolean {
  if (inicio.x > ORILLA) return false;
  const dx = fin.x - inicio.x;
  return dx >= DISTANCIA && dx > Math.abs(fin.y - inicio.y) * 2;
}

/**
 * En celular, deslizar de izquierda a derecha regresa (DESIGN_RULES §6). No con una hoja abierta (`[role="dialog"]`)
 * ni dentro de algo que se desliza de lado (`[data-desliza]`). Si el navegador ya regresó con su propio gesto
 * (Safari), la dirección cambió y no se regresa otra vez.
 */
export function useRegresarDeslizando(alRegresar: () => void, { activo }: { activo: boolean }) {
  const regresar = useRef(alRegresar);
  useEffect(() => {
    regresar.current = alRegresar;
  }, [alRegresar]);
  useEffect(() => {
    if (!activo) return;
    let inicio: Punto | null = null;
    const alTocar = (e: TouchEvent) => {
      const t = e.touches[0];
      const el = e.target instanceof Element ? e.target : null;
      const libre = e.touches.length === 1 && t && !el?.closest('[data-desliza]') && !document.querySelector('[role="dialog"]');
      inicio = libre ? { x: t.clientX, y: t.clientY } : null;
    };
    const alSoltar = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const ok = !!inicio && !!t && esDeslizarParaRegresar(inicio, { x: t.clientX, y: t.clientY });
      inicio = null;
      if (!ok) return;
      const desde = location.href;
      window.setTimeout(() => {
        if (location.href === desde) regresar.current();
      }, 120);
    };
    const alCancelar = () => {
      inicio = null;
    };
    window.addEventListener('touchstart', alTocar, { passive: true });
    window.addEventListener('touchend', alSoltar, { passive: true });
    window.addEventListener('touchcancel', alCancelar, { passive: true });
    return () => {
      window.removeEventListener('touchstart', alTocar);
      window.removeEventListener('touchend', alSoltar);
      window.removeEventListener('touchcancel', alCancelar);
    };
  }, [activo]);
}
```

- [ ] **Paso 7: Crear `src/components/shell/use-regresar.ts`:**

```ts
'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { madreDe } from '@/lib/panel/donde-estas';
import { PILA_KEY, apilar, hayAnterior, iniciarPila, leerPila } from '@/lib/panel/regresar';
import { useSaveBarSlot } from './save-bar-context';

function leer() {
  try {
    return leerPila(sessionStorage.getItem(PILA_KEY));
  } catch {
    return [];
  }
}
function guardar(pila: string[]) {
  try {
    sessionStorage.setItem(PILA_KEY, JSON.stringify(pila));
  } catch {
    // Sin sessionStorage: la ✕ va a la madre.
  }
}

/** Lleva la pila de la pestaña; va una vez, en el armazón. Entrar con un enlace o escribiendo la dirección la empieza de cero; recargar no. */
export function usePilaDeRutas() {
  const pathname = usePathname();
  const primera = useRef(true);
  useEffect(() => {
    const tipo = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    const deCero = primera.current && tipo === 'navigate';
    primera.current = false;
    guardar(deCero ? iniciarPila(pathname) : apilar(leer(), pathname));
  }, [pathname]);
}

/** La ✕ y el gesto: con cambios sin guardar, la barra de guardar avisa; si hay pantalla anterior, a ella; si no, a la madre. */
export function useRegresar() {
  const router = useRouter();
  const pathname = usePathname();
  const { state, bump } = useSaveBarSlot();
  const sucio = !!state?.dirty;
  return useCallback(() => {
    if (sucio) {
      bump();
      return;
    }
    if (hayAnterior(leer())) router.back();
    else router.push(madreDe(pathname));
  }, [sucio, bump, router, pathname]);
}
```

- [ ] **Paso 8: Correr.** `pnpm test tests/donde-estas.test.ts tests/regresar.test.ts` → PASS.

- [ ] **Paso 9: `breadcrumbs.tsx` lee `migasDe`.** Renglones 3-7:

```tsx
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, use, useLayoutEffect, useState } from 'react';
import { migasDe } from '@/lib/panel/donde-estas';
```

Borrar `CHILD_LABELS` y `crumbsFor` (43-55): viven en `donde-estas.ts`. `Breadcrumbs` (57-81) pasa a (letra de `.d-et`, `libre-d.css:4`; `.b3-mi`, `p3-linea.css:30-31,37`):

```tsx
/** «Dónde estás» (D-55), en computadora arriba del título. En celular no va: ahí la ✕ regresa. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const named = use(CrumbContext)?.named ?? null;
  const migas = migasDe(pathname, named?.path === pathname ? named.name : undefined);
  if (migas.length === 0) return null;
  return (
    <nav aria-label="Dónde estás" className="mb-3 hidden text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase lg:block">
      <ol className="flex flex-wrap items-center gap-1.5">
        {migas.map((m) =>
          m.href ? (
            <li key={m.href} className="flex items-center gap-1.5">
              <Link href={m.href} className="inline-flex min-h-6 items-center rounded-sm hover:text-hi focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors">
                {m.etiqueta}
              </Link>
              {/* La flecha del dibujo, de 18 y en letra secundaria (ic('der','ch'), p3-linea.js:41; svg.i.ch, libre-d.css); solo lo actual va en carbón. */}
              <ChevronRight className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} aria-hidden />
            </li>
          ) : (
            <li key="actual" aria-current="page" className="min-w-0 truncate text-ink">
              {m.etiqueta}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}
```

`BackLink` (83-100) sigue hasta la 3.6, con la madre de `migasDe`:

```tsx
export function BackLink({ fallback }: { fallback: React.ReactNode }) {
  const madre = migasDe(usePathname()).at(-2);
  if (!madre?.href) return fallback;
  return (
    <Link
      href={madre.href}
      aria-label={`Volver a ${madre.etiqueta}`}
      className="-ml-2 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full pr-2.5 pl-1.5 font-medium hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <ChevronLeft className="size-6 shrink-0" aria-hidden />
      <span className="truncate">{madre.etiqueta}</span>
    </Link>
  );
}
```

- [ ] **Paso 10: Comprobar.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test` → en verde. `grep -rn "crumbsFor\|CHILD_LABELS" src tests` → nada.

- [ ] **Paso 11: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/donde-estas.ts src/lib/panel/regresar.ts src/components/shell/use-regresar.ts src/lib/use-esconder-al-bajar.ts src/lib/use-regresar-deslizando.ts src/components/shell/breadcrumbs.tsx tests/donde-estas.test.ts tests/regresar.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: dónde estás fuera del menú, la pila de rutas para la ✕ y los ganchos de la barra y del gesto"
```

Capturas: en computadora, las hijas (`estudio`, `equipo`, `galeria`, `publicar`, `usuarios` y sus fichas) dicen «AJUSTES › ESTUDIO…» en letra chica donde estaban las migas (en la barra de arriba; la 3.5 las baja sobre el título). En celular, `BackLink` dice «‹ Ajustes» en Estudio, Galería, Publicar y Usuarios (antes, la marca). Entre el paso 3 y el 4, «dónde estás» y el título chico de cada pantalla se repiten en Estudio, Equipo y las demás: se acepta así y lo arregla el paso 4 (técnica 4 de las dudas); no se corrige aquí.

---

##### Task 3.5: El armazón de computadora

**Depende de:** 3.1, 3.2, 3.4. **Tanda D.**

**Files:**
- Create: `src/lib/panel/menu-cookie.ts`, `tests/menu-cookie.test.ts`
- Modify (reescribir): `src/components/shell/side-nav.tsx`, `src/components/shell/shell.tsx`
- Modify: `src/components/shell/top-bars.tsx:5,6,10-28`, `src/components/shell/command-palette.tsx:218-226` (solo el botón), `src/components/publish/publish-header.tsx` (suma `PublishReview`), `src/app/panel/layout.tsx` (import y render), `tests/e2e/capturas-panel.spec.ts` (`ajustes-menu-cerrado`)

Respuestas de las dudas que mandan aquí: sin la pastilla de Publicar arriba (4), sin «Ver mi página» ni «Cerrar sesión» en el menú (3), «Ctrl K» en `--hueso` (5) y la curva de `src/lib/curva.ts` (técnica 8).

Del dibujo (bloque 5, `angosto-pc` y todas las de computadora; spec §4; D-46): menú de 232 con línea fina a la derecha (`libre-d.css:48`: padding 36 16 24, gap 32); arriba «LÜMA» de 26 (`libre-d.css:49`; 18 con el menú cerrado) y el botón de 32 (44 al tocar) con el ícono de panel (`p5-v2.css:63-73`); renglones de 48, píldora, letra 16 secundaria, ícono 22, encendido en arena y carbón 600 (`libre-d.css:41-46`); abajo, tras la línea, Ajustes y Cuenta; al fondo quien tiene la sesión (`libre-c.css:65-69`). Cerrado: 96, renglones en columna de 62 con letra 12 (`p5-linea.css:159-167`). Arriba del contenido, el buscador de 46 al centro y la campana a la derecha, a 24 del borde; 108 hasta el contenido (`p5-v2.css:6,80-84`; `p3-linea.css:7-9`). Sin marco beige ni hoja redondeada (D-29). Al cerrar o abrir, el contenido se recorre 18 px y aparece en 250 ms (`p5-v2.css:271-273`).

- [ ] **Paso 1: Prueba que falla.** Crear `tests/menu-cookie.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { MENU_COOKIE, cookieDelMenu, menuCerradoDe } from '@/lib/panel/menu-cookie';

describe('el menú cerrado es una preferencia de cada persona (spec §4)', () => {
  it('nace abierto: solo «cerrado» lo cierra', () => {
    expect(menuCerradoDe(undefined)).toBe(false);
    expect(menuCerradoDe('abierto')).toBe(false);
    expect(menuCerradoDe('x')).toBe(false);
    expect(menuCerradoDe('cerrado')).toBe(true);
  });
  it('la cookie dura un año en todo el sitio', () => {
    expect(MENU_COOKIE).toBe('luma_menu');
    expect(cookieDelMenu(true)).toBe('luma_menu=cerrado; path=/; max-age=31536000; samesite=lax');
    expect(cookieDelMenu(false)).toBe('luma_menu=abierto; path=/; max-age=31536000; samesite=lax');
  });
});
```

- [ ] **Paso 2: Correr y ver que falla.** `pnpm test tests/menu-cookie.test.ts` → FAIL (módulo que no existe).

- [ ] **Paso 3: Crear `src/lib/panel/menu-cookie.ts`:**

```ts
/** El menú de computadora cerrado a íconos: se guarda por navegador (como `luma_letra`) y el layout lo lee para no saltar al cargar. */
export const MENU_COOKIE = 'luma_menu';

export function menuCerradoDe(valor: string | undefined): boolean {
  return valor === 'cerrado';
}

export function cookieDelMenu(cerrado: boolean): string {
  return `${MENU_COOKIE}=${cerrado ? 'cerrado' : 'abierto'}; path=/; max-age=31536000; samesite=lax`;
}
```

- [ ] **Paso 4: Correr.** `pnpm test tests/menu-cookie.test.ts` → PASS.

- [ ] **Paso 5: Reescribir `src/components/shell/side-nav.tsx`:**

```tsx
'use client';

import { PanelLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { menuDe, parteDe, partesDe, type Parte, type ParteDef } from './nav-items';
import { PersonAvatar } from './person-avatar';

export type SidePerson = { name: string; role: string | null; photoUrl: string | null };

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/**
 * Menú de computadora (bloque 5; spec §4; D-46): nace completo (232) en cualquier ancho y el botón junto a «LÜMA» lo
 * cierra a íconos con su nombre (96). Arriba lo del trabajo; abajo, tras la línea, Ajustes y Cuenta; al fondo, tu cuenta.
 */
export function SideNav({
  permissions,
  person,
  cerrado,
  alAlternar,
}: {
  permissions: ReadonlySet<PermissionKey>;
  person: SidePerson;
  cerrado: boolean;
  alAlternar: () => void;
}) {
  const pathname = usePathname();
  const activa = parteDe(pathname);
  const { arriba, abajo } = menuDe(partesDe(permissions));
  return (
    // Un <div>: el punto de referencia para el lector de pantalla ya es el <nav> de adentro.
    <div
      className={cn(
        'hidden border-r border-border text-ink lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:pt-9 lg:pb-6',
        cerrado ? 'lg:gap-6 lg:px-2.5' : 'lg:gap-8 lg:px-4',
      )}
    >
      <div className={cn('flex min-h-9 items-center justify-between gap-2', cerrado && 'flex-col')}>
        <Link href="/panel" aria-label="LÜMA, ir a Inicio" className={cn('rounded-md font-heading leading-none tracking-[.02em]', FOCO, cerrado ? 'text-lg' : 'pl-4 text-[1.625rem]')}>
          LÜMA
        </Link>
        <button
          type="button"
          onClick={alAlternar}
          aria-expanded={!cerrado}
          aria-label={cerrado ? 'Abrir el menú' : 'Cerrar el menú'}
          className={cn(
            'group relative grid size-8 shrink-0 place-items-center rounded-[0.625rem] text-muted-ink after:absolute after:-inset-1.5 hover:bg-hueso hover:text-ink motion-safe:transition-[background-color,color,scale] motion-safe:active:scale-[.94]',
            FOCO,
          )}
        >
          <PanelLeft className="size-[1.125rem] group-hover:scale-[1.08] motion-safe:transition-transform" strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      <nav aria-label="Menú principal" className="flex flex-1 flex-col">
        <Grupo partes={arriba} activa={activa} cerrado={cerrado} />
        {abajo.length > 0 && (
          <div className="mt-auto border-t border-border pt-3.5">
            <Grupo partes={abajo} activa={activa} cerrado={cerrado} />
          </div>
        )}
      </nav>
      <Link
        href="/panel/cuenta"
        aria-label={`${person.name}, tu cuenta`}
        className={cn('flex items-center gap-2.5 rounded-full px-1.5 py-1 hover:bg-ink/5 motion-safe:transition-colors', FOCO, cerrado && 'justify-center')}
      >
        <PersonAvatar person={person} className="w-10" />
        {!cerrado && (
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{person.name}</span>
            {person.role && <span className="block truncate text-[0.8125rem] text-muted-ink">{person.role}</span>}
          </span>
        )}
      </Link>
    </div>
  );
}

function Grupo({ partes, activa, cerrado }: { partes: ParteDef[]; activa: Parte | null; cerrado: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {partes.map((p) => {
        const Icon = NAV_ICONS[p.icono];
        const on = activa === p.parte;
        return (
          <li key={p.parte}>
            <Link
              href={p.href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'flex items-center text-muted-ink hover:text-ink motion-safe:transition-[background-color,color,scale] motion-safe:duration-250 motion-safe:active:scale-[.98]',
                FOCO,
                cerrado ? 'min-h-[3.875rem] flex-col justify-center gap-[5px] rounded-[1.125rem] px-0.5 py-2 text-xs leading-[1.1]' : 'min-h-12 gap-3.5 rounded-full px-4 text-base',
                on && 'bg-arena font-semibold text-ink',
              )}
            >
              <Icon className="size-[1.375rem] shrink-0" strokeWidth={1.8} aria-hidden />
              <span>{p.etiqueta}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
```

- [ ] **Paso 5b: `PublishReview` en `publish-header.tsx`** (respuesta 4: la pastilla sale de arriba, pero el panel lateral de Publicar lo siguen abriendo el Inicio, `inicio/portada.tsx:108`, y las solicitudes, `equipo/solicitudes/[id]/answered.tsx:126`, con `openReview`; hoy lo monta la pastilla). Después de `PublishPill` (la 3.6 la borra), sumar:

```tsx
/**
 * El panel lateral de Publicar en computadora, sin la pastilla (respuesta 4 de las dudas de la 3d): lo abren el Inicio
 * y las solicitudes con `openReview`. En «Ver como» no se abre. Quien no publica no lo tiene.
 */
export function PublishReview() {
  const { view, reviewOpen, openReview, closeReview } = usePublish();
  if (!view.canPublish) return null;
  return <PublishDrawer open={reviewOpen && !view.readOnly} onOpenChange={(o) => (o ? openReview() : closeReview())} />;
}
```

- [ ] **Paso 6: `top-bars.tsx`, la barra de computadora.** Renglón 5 → `import { PublishPill, PublishReview } from '@/components/publish/publish-header';` (`PublishPill` lo usa aún el celular hasta la 3.6). Renglón 6 → `import { BackLink } from './breadcrumbs';`. Renglones 10-28 (`DesktopTopBar`) pasan a:

```tsx
/**
 * Arriba del contenido en computadora (D-46; p5-v2.css:6,80-84): el buscador al centro y, a la derecha, la campana,
 * a 24 px del borde de arriba. Sin la pastilla de Publicar (respuesta 4): a Publicar se llega por Ajustes, el «Listo» y
 * el Inicio; aquí solo se monta su panel lateral. «Dónde estás» ya no va aquí: va sobre el título (Shell).
 * El buscador se monta solo aquí: su atajo (Ctrl K / ⌘ K) vale en todo el panel, una vez.
 */
export function DesktopTopBar({ unreadCount, permissions }: { unreadCount: number; permissions: ReadonlySet<PermissionKey> }) {
  return (
    <div role="region" aria-label="Barra de arriba" className="mx-10 mt-6 hidden h-[2.875rem] grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center gap-3 lg:grid">
      <span aria-hidden />
      <CommandPalette permissions={permissions} />
      <div className="flex items-center gap-2.5 justify-self-end">
        <NotificationBell count={unreadCount} />
      </div>
      <PublishReview />
    </div>
  );
}
```

- [ ] **Paso 7: El botón del buscador** (solo el botón; por dentro es del paso 5). En `command-palette.tsx`, renglones 218-226 (de `className="flex min-h-11` a `</kbd>`) pasan a (`.b5-bus` con `p5-v2.css:80-84,286`: 46 de alto, contorno fino, sin sombra, «Buscar o ir a…» siempre, «Ctrl K» en hueso):

```tsx
        className="group flex h-[2.875rem] w-[13.75rem] shrink-0 items-center gap-2.5 rounded-full bg-surface pr-2.5 pl-4 text-[0.9375rem] text-muted-ink shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1px_var(--line-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-shadow motion-safe:duration-(--t-fast)"
      >
        {/* La lupa en letra secundaria (.b5-bus, p5-linea.css:4) y el texto en carbón (.b5-bus span, p5-v2.css:81). */}
        <Search className="size-[1.125rem] shrink-0 text-muted-ink" aria-hidden />
        <span className="truncate text-ink">Buscar o ir a…</span>
        {/* Radio 8 (p5-v2.css:84): rounded-[0.5rem], no rounded-lg, que aquí mide 22 (globals.css:77). */}
        <kbd aria-hidden className="ml-auto rounded-[0.5rem] bg-hueso px-[9px] py-1.5 font-sans text-xs leading-none font-medium text-ink group-hover:-translate-y-px motion-safe:transition-transform">
          {shortcut}
        </kbd>
```

- [ ] **Paso 8: Reescribir `src/components/shell/shell.tsx`** (sin marco ni hoja; la columna del menú cambia con la preferencia; «dónde estás» sobre el título; el celular sigue como está hasta la 3.6):

```tsx
'use client';

import { Eye } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { SaveBar, SaveBarGuard } from '@/components/kit/save-bar';
import { PublishFloat, useFloatCard } from '@/components/publish/publish-float';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { CURVA_UI_CSS } from '@/lib/curva';
import { cookieDelMenu } from '@/lib/panel/menu-cookie';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { Breadcrumbs, CrumbsProvider } from './breadcrumbs';
import { PhoneBottom } from './phone-bottom';
import { SaveBarProvider, useSaveBarSlot } from './save-bar-context';
import { SideNav, type SidePerson } from './side-nav';
import { DesktopTopBar, PhoneHeader } from './top-bars';
import { useUnreadCount, type UnreadStamp } from './use-unread-count';

export function Shell(props: React.ComponentProps<typeof ShellFrame>) {
  return (
    <SaveBarProvider>
      <ShellFrame {...props} />
    </SaveBarProvider>
  );
}

function ShellFrame({
  member,
  unread,
  viewAs,
  menuCerrado,
  children,
}: {
  member: { name: string; permissions: PermissionKey[] } & Omit<SidePerson, 'name'>;
  /** Avisos sin leer según el servidor y cuándo se calculó; el armazón lo mantiene al día. */
  unread: UnreadStamp;
  /** "Ver como": a quién se ve, o que terminó solo (venció o ya no vale) y hay que volver a la cuenta propia. */
  viewAs: { name: string } | { ended: true } | null;
  /** El menú de computadora cerrado a íconos (cookie `luma_menu`, la lee el layout). */
  menuCerrado: boolean;
  children: React.ReactNode;
}) {
  // Estable mientras no cambien los permisos: el buscador arma su lista con esto.
  const permsKey = member.permissions.join();
  const perms = useMemo(() => new Set(permsKey.split(',').filter(Boolean) as PermissionKey[]), [permsKey]);
  const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);
  const person = { name: member.name, role: member.role, photoUrl: member.photoUrl };
  // Con la tarjeta flotante del teléfono, el contenido y los avisos dejan también su espacio (--float-h).
  const floating = useFloatCard() !== null;
  // Con cambios sin guardar, en computadora el final de la pantalla deja lugar a la barra de guardar.
  const dirty = !!useSaveBarSlot().state?.dirty;
  const [cerrado, setCerrado] = useState(menuCerrado);
  const contenido = useRef<HTMLDivElement>(null);

  const alternarMenu = () => {
    const nuevo = !cerrado;
    setCerrado(nuevo);
    document.cookie = cookieDelMenu(nuevo);
    // El contenido se recorre con el menú y aparece (b5x-der / b5x-izq, p5-v2.css:271-273).
    if (!prefersReducedMotion()) {
      contenido.current?.animate([{ transform: `translateX(${nuevo ? 18 : -18}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], {
        duration: 250,
        // La curva única (técnica 8): la de la alumna, la misma de --e-ui, desde src/lib/curva.ts; no se escribe a mano.
        easing: CURVA_UI_CSS,
      });
    }
  };

  return (
    <CrumbsProvider>
      {/* data-shell y data-float fijan --bottom-h y --float-h (globals.css): el espacio que se deja abajo en el celular. */}
      {/* --menu-w: lo que mide el menú (14.5rem abierto, 6rem cerrado, en rem como su columna); la barra de guardar del paso 4 se centra con él. */}
      <div
        data-shell=""
        data-float={floating ? '' : undefined}
        style={{ '--menu-w': cerrado ? '6rem' : '14.5rem' } as React.CSSProperties}
        className={cn('min-h-dvh bg-background lg:grid', cerrado ? 'lg:grid-cols-[6rem_minmax(0,1fr)]' : 'lg:grid-cols-[14.5rem_minmax(0,1fr)]')}
      >
        <a
          href="#contenido"
          className="sr-only z-50 rounded-full bg-ink px-5 py-3 font-medium text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <p aria-live="polite" className="sr-only">
          {unreadMessage}
        </p>
        <SideNav permissions={perms} person={person} cerrado={cerrado} alAlternar={alternarMenu} />

        <div ref={contenido} className="flex min-h-dvh min-w-0 flex-col">
          {viewAs && (
            <div role="region" aria-label="Ver como" className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background lg:px-10">
              {'name' in viewAs ? (
                <p className="flex items-start gap-2.5">
                  <Eye className="mt-1 size-5 shrink-0" aria-hidden />
                  <span>
                    <strong className="font-semibold">Estás viendo el panel como {viewAs.name}.</strong> Solo puedes mirar; nada de lo que toques se guarda.
                  </span>
                </p>
              ) : (
                <p>&quot;Ver como&quot; terminó. Toca «Salir de esta vista» para seguir.</p>
              )}
              <form action={stopViewAsAction}>
                <button type="submit" className="min-h-12 rounded-full bg-background px-5 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background">
                  Salir de esta vista
                </button>
              </form>
            </div>
          )}
          <DesktopTopBar unreadCount={unreadCount} permissions={perms} />
          <PhoneHeader unreadCount={unreadCount} />

          {/* En computadora, 24 + 46 de la barra + 38 = 108 hasta el contenido (p5-v2.css:6). */}
          <main
            id="contenido"
            tabIndex={-1}
            className={cn(
              'flex-1 px-4 pt-6 outline-none lg:px-10 lg:pt-[2.375rem] lg:pb-10',
              dirty && 'lg:pb-32',
              floating ? 'pb-[calc(var(--bottom-h)+var(--float-h)+2rem)]' : 'pb-[calc(var(--bottom-h)+2rem)]',
            )}
          >
            <Breadcrumbs />
            {children}
          </main>
          <PublishFloat />
          <SaveBar />
          <SaveBarGuard />

          <PhoneBottom permissions={perms} person={person} />
        </div>
      </div>
    </CrumbsProvider>
  );
}
```

- [ ] **Paso 9: `layout.tsx` lee la cookie.** Arriba, con los imports: `import { cookies } from 'next/headers';` y `import { MENU_COOKIE, menuCerradoDe } from '@/lib/panel/menu-cookie';`. Antes del `return` (después de `const at = renderStamp();`): `const menuCerrado = menuCerradoDe((await cookies()).get(MENU_COOKIE)?.value);`. En `<Shell …>`, después de `viewAs={…}`: `menuCerrado={menuCerrado}`.

- [ ] **Paso 10: La captura del menú cerrado.** En `tests/e2e/capturas-panel.spec.ts`, después de la prueba `el armazón: el buscador en la computadora`:

```ts
  test('el armazón: el menú cerrado a íconos', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel/ajustes');
      await page.getByRole('button', { name: 'Cerrar el menú' }).click();
      await expect(page.getByRole('button', { name: 'Abrir el menú' })).toHaveAttribute('aria-expanded', 'false');
      await foto(page, ancho, 'ajustes-menu-cerrado');
      await page.getByRole('button', { name: 'Abrir el menú' }).click();
    }
    await context.clearCookies({ name: 'luma_menu' });
  });
```

- [ ] **Paso 11: Comprobar.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`, `pnpm build` → en verde.

- [ ] **Paso 12: Comprobación visual** (sección de arriba): dibujo `angosto-pc,p.angosto.que=cerrado@1100x800#angosto-cerrado angosto-pc@1100x800#angosto-abierto ajustes-pc ajustes-pc@1024x800#ajustes-1024`, y la línea con `node D/herramientas/arma.cjs libre-d` y `capta-p5` no aplica a ella: se abre `D/libre-d-pantallas.html` en el navegador de Playwright a 1280 y a 1024 con la herramienta de capturas (`node D/herramientas/capta-p5.cjs` no la conoce; decidido, técnica 5: se mira abierta, sin sumarle captura automática). App a 1024, 1280 y 1440, con el menú abierto y cerrado (`ajustes`, `ajustes-menu-cerrado`, `inicio`, `estudio`). Se mide: 232 y 96 de ancho, la línea fina, el botón de 32 con 44 al tocar, renglones de 48 y de 62, la arena del encendido, 108 del borde de arriba al título, el buscador de 46 al centro y la campana a 40 del borde derecho; «AJUSTES › ESTUDIO» sobre el título de Estudio. Se prueba a mano: cerrar el menú, ir a otra pantalla y recargar (sigue cerrado); el contenido se recorre al alternar; con movimiento reducido, sin recorrido. Arriba no hay pastilla de Publicar, y con cambios sin publicar «Revisar y publicar» del Inicio sigue abriendo el panel lateral (`PublishReview`).

- [ ] **Paso 13: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/menu-cookie.ts tests/menu-cookie.test.ts src/components/shell/side-nav.tsx src/components/shell/shell.tsx src/components/shell/top-bars.tsx src/components/shell/command-palette.tsx src/components/publish/publish-header.tsx src/app/panel/layout.tsx tests/e2e/capturas-panel.spec.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: el armazón de computadora sin marco, con el menú que se cierra a íconos y el buscador y la campana arriba"
```

Capturas: **todas** las de computadora (1024, 1280, 1440): sin marco beige ni hoja, menú de 232 con línea, sin «Panel del equipo» ni «Ver mi página», tu cuenta como liga al fondo, el contenido 108 abajo, el buscador nuevo («Buscar o ir a…» también a 1024), sin la pastilla de Publicar (respuesta 4; solo la campana a la derecha) y «dónde estás» sobre el título. `ajustes-menu-cerrado` es nueva. El teléfono no cambia.

---

##### Task 3.6: El armazón de celular

**Depende de:** 3.1, 3.2, 3.4, 3.5. **Tanda E.**

**Files:**
- Modify (reescribir): `src/components/shell/dock.tsx`
- Modify: `src/components/shell/top-bars.tsx` (imports y `PhoneHeader`), `src/components/shell/breadcrumbs.tsx` (quitar `BackLink` y `ChevronLeft`), `src/components/shell/shell.tsx` (imports, ganchos y `<main>`), `src/components/publish/publish-header.tsx` (borrar `PublishPill` y `PillBody`), `src/app/globals.css:109,115` (`--bottom-h`)

Respuestas de las dudas que mandan aquí: la pastilla de Publicar sale también de la cabecera del celular (4; a Publicar se llega por Ajustes, el «Listo» y el Inicio); la barra se esconde en 0,36 s, que es la excepción de lo que se va entero (1, `DESIGN_RULES.md` §6, «Movimiento»), y lo que responde a un toque va en 250 ms o menos; el gesto con 24 / 72 / el doble de lado (técnica 3); «Más» aún no sale con nadie (técnica 1).

Del dibujo (bloque 5, `mas-cel` y todas las de celular; spec §4; D-45, D-56): cabecera de 72 con padding 12 24 (`libre-d.css:28`); en las del menú «LÜMA» y la campana; en las hijas «LÜMA» y en el lugar de la campana una ✕ de 44 en blanco con sombra (`libre-c.css:26`, `libre-d.js:487-490`), sin campana; la ✕ regresa a donde venías o a la madre. Barra flotante de píldora: 12 de los lados y de abajo, 68 de alto, padding 6, blanca al 86 % con desenfoque 14 y la sombra de `libre-d.css:34`; renglón 12/500 secundario y encendido en arena, carbón 600 (`:36-37`); se esconde al bajar con `translateY(calc(100% + 28px))` en .36 s y vuelve con el foco (`:258-261`). Deslizar desde la orilla regresa en las hijas.

- [ ] **Paso 1: Reescribir `src/components/shell/dock.tsx`:**

```tsx
'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { useEsconderAlBajar } from '@/lib/use-esconder-al-bajar';
import { cn } from '@/lib/utils';
import { MoreSheet } from './more-sheet';
import { NAV_ICONS } from './nav-icons';
import { barraDe, parteDe, partesDe } from './nav-items';
import type { SidePerson } from './side-nav';

const ITEM =
  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full text-xs leading-none font-medium text-muted-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,color,scale] motion-safe:duration-250 motion-safe:ease-(--e-ui) motion-safe:active:scale-[.93]'; // un toque: 250 ms o menos (DESIGN_RULES §6)
const ON = 'bg-arena font-semibold text-ink';

/**
 * La barra flotante del celular (bloque 5; spec §4; libre-d.css:34-37,258-261): las partes de `barraDe` (cuatro o menos,
 * todas; si no, tres y «Más»). Se esconde al bajar y vuelve al subir o con el foco. Con `away`, cede su lugar a la barra de guardar.
 */
export function Dock({ permissions, person, away = false }: { permissions: ReadonlySet<PermissionKey>; person: SidePerson; away?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const escondida = useEsconderAlBajar({ activo: !away && !open });
  const { barra, mas } = barraDe(partesDe(permissions));
  const activa = parteDe(pathname);
  const masActiva = mas.some((p) => p.parte === activa);

  return (
    <>
      {/* Se esconde en .36 s (libre-d.css:258-261): lo que se va entero dura lo del dibujo, excepción escrita en
          DESIGN_RULES §6, «Movimiento» (respuesta 1 de las dudas de la 3d). */}
      <nav
        aria-label="Secciones"
        aria-hidden={away || undefined}
        inert={away}
        className={cn(
          'fixed inset-x-3 bottom-(--dock-b) z-30 flex h-[4.25rem] rounded-full bg-white/86 p-1.5 shadow-[0_0_0_1px_var(--line),0_12px_30px_-14px_rgba(70,48,24,.3)] backdrop-blur-[14px] focus-within:translate-y-0 motion-safe:transition-[translate,opacity] motion-safe:duration-[360ms] motion-safe:ease-(--e-ui) lg:hidden',
          escondida && 'translate-y-[calc(100%+1.75rem)]',
          away && 'pointer-events-none opacity-0',
        )}
      >
        <ul className="flex w-full">
          {barra.map((p) => {
            const Icon = NAV_ICONS[p.icono];
            const active = activa === p.parte;
            return (
              <li key={p.parte} className="flex min-w-0 flex-1">
                <Link href={p.href} aria-current={active ? 'page' : undefined} className={cn(ITEM, active ? ON : 'hover:text-ink')}>
                  <Icon className="size-[1.375rem] shrink-0" strokeWidth={1.8} aria-hidden />
                  <span className="max-w-full px-0.5 text-center break-words">{p.etiqueta}</span>
                </Link>
              </li>
            );
          })}
          {mas.length > 0 && (
            <li className="flex min-w-0 flex-1">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-current={masActiva ? 'true' : undefined}
                onClick={() => setOpen(true)}
                className={cn(ITEM, masActiva ? ON : 'hover:text-ink')}
              >
                <Menu className="size-[1.375rem] shrink-0" strokeWidth={1.8} aria-hidden />
                <span>Más</span>
              </button>
            </li>
          )}
        </ul>
      </nav>
      {mas.length > 0 && <MoreSheet open={open} onOpenChange={setOpen} items={mas} pathname={pathname} person={person} />}
    </>
  );
}
```

- [ ] **Paso 2: `--bottom-h` con la barra de 68.** En `globals.css`, renglón 109 `4.125rem de alto` → `4.25rem de alto`; renglón 115 `calc(4.125rem + var(--dock-b))` → `calc(4.25rem + var(--dock-b))`. `pnpm test tests/tokens.test.ts` → PASS (si alguna prueba fija 4.125, se cambia a 4.25 en la misma línea).

- [ ] **Paso 3: `PhoneHeader` con la ✕.** En `top-bars.tsx`, los imports (renglones 3-8) pasan a:

```tsx
import { X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PublishReview } from '@/components/publish/publish-header';
import { CommandPalette } from './command-palette';
import { esDelMenu } from './nav-items';
import { NotificationBell } from './notification-bell';
import { useRegresar } from './use-regresar';
```

y `PhoneHeader` (desde `/** Celular:` hasta el final del archivo) pasa a:

```tsx
/**
 * Celular (D-45; libre-d.css:28): en las pantallas del menú, «LÜMA» y la campana (sin la pastilla de Publicar, respuesta 4:
 * se llega por Ajustes, el «Listo» y el Inicio). En las hijas,
 * «LÜMA» y una ✕ en el lugar de la campana: regresa a donde venías o, si entraste directo, a la madre (D-56).
 */
export function PhoneHeader({ unreadCount }: { unreadCount: number }) {
  const hija = !esDelMenu(usePathname());
  const regresar = useRegresar();
  const marca = 'font-heading text-2xl leading-none tracking-[.02em]';
  return (
    <header className="flex min-h-[4.5rem] items-center gap-2.5 bg-background px-6 py-3 lg:hidden">
      <div className="flex min-w-0 flex-1 items-center">
        {hija ? (
          <span className={marca}>LÜMA</span>
        ) : (
          // La marca no crece con la letra grande (no es texto para leer): la campana cabe a 360 px con cualquier letra.
          <Link href="/panel" aria-label="LÜMA, ir a Inicio" className={`inline-flex min-h-11 items-center rounded-md ${marca} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink`}>
            LÜMA
          </Link>
        )}
      </div>
      {hija ? (
        <button
          type="button"
          onClick={regresar}
          aria-label="Cerrar y regresar a la pantalla anterior"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:active:scale-[.94]"
        >
          <X className="size-[1.375rem]" strokeWidth={1.8} aria-hidden />
        </button>
      ) : (
        <NotificationBell count={unreadCount} />
      )}
    </header>
  );
}
```

`DesktopTopBar` (de la 3.5) se queda igual; el import de `PublishPill` sale porque ya nadie la usa.

- [ ] **Paso 3b: Borrar la pastilla.** En `src/components/publish/publish-header.tsx`, borrar `PublishPill`, `PillBody`, `PILL`, `ACTION`, `PUBLISH_HREF` y los imports que queden sin uso (`Check`, `Link`, `usePathname`, `pillText`, `VIEW_AS_NO_PUBLISH`, `cn`); se queda solo `PublishReview` (3.5) con `PublishDrawer` y `usePublish`. `pillText` sigue en `lib/publish/messages.ts` (lo prueba `tests/save-bar.test.ts`). `grep -rn "PublishPill\|PillBody" src tests` → nada. (Si el archivo queda tan corto que su nombre confunde, se deja así: renombrarlo toca más archivos de los que vale.)

- [ ] **Paso 4: `breadcrumbs.tsx` sin `BackLink`.** Borrar la función `BackLink` (la del final) y, en el renglón del import de lucide, quitar `ChevronLeft` (si no queda nada de lucide, borrar el renglón). `grep -rn "BackLink" src` → nada.

- [ ] **Paso 5: `shell.tsx`, la pila y el gesto.** Imports: sumar `import { usePathname } from 'next/navigation';`, `import { useDesktop } from '@/lib/use-desktop';`, `import { useRegresarDeslizando } from '@/lib/use-regresar-deslizando';`, `import { esDelMenu } from './nav-items';` y `import { usePilaDeRutas, useRegresar } from './use-regresar';`. Después de `const contenido = useRef<HTMLDivElement>(null);`:

```tsx
  // La ✕ y el gesto saben si hay pantalla anterior (D-56). Deslizar regresa solo en celular y en las hijas (DESIGN_RULES §6).
  usePilaDeRutas();
  const pathname = usePathname();
  const regresar = useRegresar();
  useRegresarDeslizando(regresar, { activo: useDesktop() === false && !esDelMenu(pathname) });
```

y en `<main>`, la clase `'flex-1 px-4 pt-6 outline-none lg:px-10 lg:pt-[2.375rem] lg:pb-10'` → `'flex-1 px-6 pt-1 outline-none lg:px-10 lg:pt-[2.375rem] lg:pb-10'` (`libre-d.css:30`, `.d-cu`: padding 4 24).

- [ ] **Paso 6: Comprobar.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`, `pnpm build` → en verde.

- [ ] **Paso 7: Comprobación visual** (sección de arriba): dibujo `ajustes-cel estudio-cel mas-cel,p.mas.rol=ger` (los valores válidos son `ger` y `rec`, `p5-linea.js:343`) (y `inicio-cel` de `libre-d` como línea); app a 390 y 768 (`inicio`, `ajustes`, `estudio`, `mi-perfil` de la coach). Se mide: cabecera de 72, «LÜMA» de 24, ✕ de 44 blanca con sombra, la barra de 68 a 12 de los lados y de abajo, ítems de 12 px con el encendido en arena. «Más»: hoy nadie lo tiene (decidido, técnica 1: se compara a mano y se revisa cuando la 2b prenda Clases); para ver la hoja, en local, se pone `existe: true` a Clases y Alumnas **sin commit**, se saca `mas-cel` a 390 contra la app con «Más» abierto y se regresa el archivo (`git -C … checkout src/components/shell/nav-items.ts`). A mano en el emulador de Chrome (Pixel 7): bajar esconde la barra, subir la regresa, Tab la regresa; abrir Estudio desde Ajustes y tocar la ✕ (vuelve a Ajustes); abrir `/panel/estudio` en pestaña nueva y tocar la ✕ (va a Ajustes); deslizar desde la orilla en Estudio regresa; con la hoja «Ver cómo se ve» abierta, no. Con movimiento reducido la barra no se esconde. La barra tarda .36 s en irse (excepción de lo que se va entero) y los ítems responden al toque en 250 ms o menos. En la cabecera no hay pastilla de Publicar; con cambios sin publicar, el renglón Publicar de Ajustes trae su número. **En un iPhone y un Android de verdad** (DESIGN_RULES §6): el gesto no regresa dos veces (Safari tiene el suyo); se anota el resultado en la revisión.

- [ ] **Paso 8: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/components/shell/dock.tsx src/components/shell/top-bars.tsx src/components/shell/breadcrumbs.tsx src/components/shell/shell.tsx src/components/publish/publish-header.tsx src/app/globals.css
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: el armazón de celular con la ✕ que regresa, sin la pastilla de Publicar, la barra que se esconde al bajar y regresar deslizando"
```

Capturas: **todas** las de teléfono (390) y tableta: cabecera de 72 sin línea de abajo, la barra blanca translúcida de 68 con el encendido en arena (antes carbón, con degradado), contenido con 24 de lado; la pastilla de Publicar ya no sale en ninguna (respuesta 4); en las hijas la ✕ en vez de la campana. Computadora no cambia.

---

##### Task 3.7: Pruebas de navegador y red

**Depende de:** 3.3, 3.5, 3.6. **Tanda F.** Se corre en fila (un solo navegador y Postgres): una prueba a la vez con `E2E_PORT=3109`.

**Files:**
- Create: `tests/e2e/armazon.spec.ts`
- Modify: `tests/e2e/contenido.spec.ts:715-718,757-775`, `tests/e2e/inicio.spec.ts:46-98`, `tests/e2e/cuenta.spec.ts:44`, `tests/e2e/tableta.tableta.ts:8-22`, `tests/e2e/arrastre.spec.ts:25-45`, `tests/e2e/solicitudes.flujo.ts:62,137`, `tests/e2e/usuarios.spec.ts:110-112`, `tests/e2e/publicar.spec.ts:12-13,89-99,119-131` (sin la pastilla de Publicar, respuesta 4)

Regla: se cambian los selectores que rompe el armazón y se conservan los nombres accesibles donde se puede («Menú principal», «Secciones», «Barra de arriba», «Más», «${nombre}, tu cuenta», «Avisos…»).

- [ ] **Paso 1: Prueba nueva, `tests/e2e/armazon.spec.ts`:**

```ts
import { expect, test } from '@playwright/test';
import { COACH, DUENA, reload, visit } from './helpers';

test.describe('el armazón (paso 3)', () => {
  test.use({ storageState: DUENA });

  test('el menú cerrado se queda así al cambiar de pantalla y al recargar', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel');
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await expect(menu.getByRole('link', { name: 'Ajustes' })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar el menú' }).click();
    await menu.getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    await reload(page);
    await expect(page.getByRole('button', { name: 'Abrir el menú' })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
    await context.clearCookies({ name: 'luma_menu' });
  });

  test('dónde estás en una hija de Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/estudio');
    const donde = page.getByRole('navigation', { name: 'Dónde estás' });
    await expect(donde).toContainText('Ajustes');
    await donde.getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  });

  test('la ✕ regresa a donde venías y, si entraste directo, a la madre', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/ajustes');
    await page.getByRole('link', { name: /^Estudio/ }).click();
    await expect(page).toHaveURL(/\/panel\/estudio$/);
    // La campana es una liga (notification-bell.tsx): en las hijas no va, y «LÜMA» sí (D-45, spec §4).
    await expect(page.getByRole('banner').getByRole('link', { name: /^Avisos/ })).toHaveCount(0);
    await expect(page.getByRole('banner').getByText('LÜMA')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);

    await visit(page, '/panel');
    await page.evaluate(() => sessionStorage.clear());
    await visit(page, '/panel/estudio');
    await page.evaluate(() => sessionStorage.setItem('luma_pila', '["/panel/estudio"]'));
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  });

  test('la barra se esconde al bajar y vuelve al subir', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/ajustes');
    await page.setViewportSize({ width: 390, height: 500 });
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    const y0 = (await barra.boundingBox())!.y;
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await barra.boundingBox())!.y).toBeGreaterThan(y0 + 40);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => (await barra.boundingBox())!.y).toBeLessThanOrEqual(y0 + 1);
  });
});

test.describe('sin renglones de Ajustes', () => {
  test.use({ storageState: COACH });

  test('la coach no ve Ajustes y por la dirección le sale sin acceso', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('link', { name: 'Ajustes', exact: true })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    await expect(page.getByText('Esta parte la lleva gerencia')).toBeVisible();
  });
});
```

(Si `/panel/ajustes` no alcanza a bajar 400 px a 500 de alto, la prueba de la barra usa `/panel/usuarios`, que es más larga.)

- [ ] **Paso 2: Correr la nueva.** `E2E_PORT=3109 pnpm test:e2e armazon.spec` → PASS en computadora y teléfono. (Con solo `armazon` también toma `tests/e2e/armazon.alumna.ts`, que ya existe, y corre los proyectos de la alumna.)

- [ ] **Paso 3: Selectores que rompe el armazón.** En cada archivo, solo las líneas dichas:
  - `contenido.spec.ts:715-718` (Ver como): en el menú se buscaba «Usuarios»; ahora `page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ajustes' })`. `:757-775` (la coach): la barra es `['Inicio', 'Mi perfil', 'Cuenta']` y no hay «Más»: `await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link')).toHaveText(['Inicio', 'Mi perfil', 'Cuenta']);` y `await expect(page.getByRole('button', { name: 'Más' })).toHaveCount(0);`; en computadora, el menú `toHaveText(['Inicio', 'Mi perfil', 'Cuenta'])`.
  - `inicio.spec.ts:46-98`: «Panel del equipo» y «Ver mi página» ya no están en el menú (se quitan esas dos expectativas; «Ver mi página» se busca en `/panel/ajustes`: `page.getByRole('link', { name: /Ver mi página/ })`); en el teléfono, Gerencia y la coach no tienen «Más» (`toHaveCount(0)`), y la barra de Gerencia es `['Inicio', 'Ajustes', 'Cuenta']`; el botón `/, tu cuenta$/` pasa a `page.getByRole('link', { name: /, tu cuenta$/ })` y se espera `toHaveURL(/\/panel\/cuenta$/)` al tocarlo (ya no abre un menú con «Mi cuenta» y «Cerrar sesión»).
  - `cuenta.spec.ts:44`: `getByRole('button', { name: \`${name}, tu cuenta\` })` → `getByRole('link', { name: \`${name}, tu cuenta\` })`.
  - `tableta.tableta.ts:8-15`: en la barra ya no hay «Más» ni «Mi cuenta»: `await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' }).click();` y `toHaveURL(/\/panel\/cuenta$/)`. `:17-22` («la pastilla de arriba lleva a la página»): ya no hay pastilla (respuesta 4); el nombre pasa a `'Publicar: el renglón de Ajustes lleva a la página, no al panel lateral'` y la prueba a `await visit(page, '/panel/ajustes'); await page.getByRole('main').locator('a[href="/panel/publicar"]').click();` con los mismos dos `expect`.
  - `arrastre.spec.ts:25-45`: la hoja que se arrastraba era «Más»; ahora la de Estudio: `await visit(page, '/panel/estudio'); await page.getByRole('button', { name: 'Ver cómo se ve' }).click(); const hoja = page.getByRole('dialog', { name: 'Así se ve en tu página' });` y el mismo arrastre sobre `hoja`.
  - `solicitudes.flujo.ts:62` y `:137`: el número ya no está en el menú en «Equipo»; ahora (la página de la dueña se llama `duena` en ese archivo, 59-62 y 132-137) `await visit(duena, '/panel/ajustes'); await expect(duena.getByRole('link', { name: /^Equipo/ })).toContainText('1 cambio por revisar');` (y en `:137`, ya revisado, `not.toContainText('por revisar')`).
  - `usuarios.spec.ts:112` (prueba «con una coach», «no entra a Usuarios», 102-114): la coach no tiene Ajustes (`DEFAULT_ROLE_TEMPLATES.coach`), así que no se toca nada; solo el renglón 112 pasa a `await expect(menu.getByRole('link', { name: 'Ajustes' })).toHaveCount(0);`. Lo demás se queda, también el título «Esta parte la lleva gerencia».
  - `contenido.spec.ts:869` y `:873` («Barra de guardar, con la dueña», solo computadora): desde la 3.2 Equipo no está en el menú y Estudio no tiene otra liga a Equipo, así que los dos clics pasan a `page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ajustes' }).click()`, y el `toHaveURL` del final (874) a `toHaveURL(/\/panel\/ajustes$/)`.
  - `publicar.spec.ts` (respuesta 4: la pastilla de Publicar sale de arriba en computadora y en celular):
    - `:12-13`: el comentario y `PILL` se borran.
    - `:89-99` («en computadora, la cabecera abre el panel lateral») pasa a «en computadora, arriba ya no hay Publicar; el panel lateral se abre desde el Inicio»: después de `cambiarTelefono`, `await visit(page, '/panel');`, `await expect(page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Publicar/ })).toHaveCount(0);`, luego `const abrir = page.getByRole('region', { name: 'Tu página tiene cambios esperando.' }).getByRole('button', { name: 'Revisar y publicar' }); await abrir.click();` y lo mismo de antes (título «Vas a publicar…», el renglón, «Cerrar»), con el foco de vuelta en `abrir` (`toBeFocused()`).
    - `:119-131` («en el teléfono, Publicar está arriba, junto a la campanita») pasa a «en el teléfono, a Publicar se llega por Ajustes»: después de `cambiarTelefono`, la barra flotante sigue sin Publicar (el mismo `toHaveCount(0)`); `await visit(page, '/panel'); await expect(page.getByRole('banner').getByRole('link', { name: /^Publicar/ })).toHaveCount(0);`; luego `await visit(page, '/panel/ajustes'); const fila = page.getByRole('link', { name: /^Publicar, \d+ por publicar$/ }); await expect(fila).toBeVisible(); await fila.click();` y los mismos `toHaveURL(/\/panel\/publicar$/)` y `renglon(page)`.

- [ ] **Paso 4: Correr en fila.** Un archivo a la vez, con `E2E_PORT=3109 pnpm test:e2e <archivo>`: `contenido`, `inicio`, `cuenta`, `arrastre`, `usuarios`, `publicar`, `avisos`; luego `E2E_PORT=3109 pnpm test:e2e --project=tableta` y `E2E_PORT=3109 pnpm test:e2e --project=solicitudes`. Esperado: todo en verde. Al final, una vuelta completa: `E2E_PORT=3109 pnpm test:e2e` → sin fallos (los proyectos de la alumna incluidos).

- [ ] **Paso 5: La red.** `pnpm red panel`. Esperado: cambian todas (lista abajo), aparecen `ajustes` y `ajustes-menu-cerrado`, y desaparece `armazon-mas`. Se le enseña al usuario, por ancho, dos o tres pares de capturas y la lista de qué cambió y por qué; **la base nueva solo con su OK** (`pnpm red panel --base --forzar`). Luego `pnpm red alumna` → **0 cambios** (si cambia algo, parar y buscar qué token o componente compartido lo movió).

- [ ] **Paso 6: Commit.**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add tests/e2e
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida, paso 3: pruebas de navegador con el armazón nuevo (menú, ✕, barra, Ajustes) y sus capturas"
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base log --format=%B -n 12 | grep -ci claude
```

Esperado del último: `0`.

Después: comparación de Fable (medium) con `ajustes`, `angosto-pc`, `mas-cel` y la línea `libre-d`; marcar el renglón de la 3d; pedir el OK para unir a `reservas-2`.

---

#### Capturas del panel que cambian, por tarea

| Tarea | Cambian | Por qué |
|---|---|---|
| 3.1 | todas, a los 4 anchos (también `entrar`) | blanco en vez de `#fffdf8`, línea .1, letra secundaria .75 (y `text-muted-ink`, que no pintaba), número sobre tierra en marfil |
| 3.2 | menú de computadora y barra del teléfono en todas; migas de Usuarios | partes por permisos; Usuarios → Permisos en Ajustes; sin «Más» hoy; `armazon-mas` se va |
| 3.3 | `ajustes` (nueva) | — |
| 3.4 | hijas de Ajustes | «AJUSTES › …» en computadora; «‹ Ajustes» en el teléfono hasta la 3.6 |
| 3.5 | todas las de computadora; `ajustes-menu-cerrado` (nueva) | sin marco ni hoja, menú de 232, buscador nuevo, sin la pastilla de Publicar, 108 arriba, migas sobre el título |
| 3.6 | todas las de teléfono y tableta | cabecera de 72 sin la pastilla de Publicar, ✕ en hijas, barra blanca de 68 con arena, 24 de lado |
| 3.7 | ninguna nueva | corre la red y pide el OK |

---

## Paso 4

### Base compartida, paso 4 (la 3d): las piezas del kit — parte del plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que las piezas del kit del panel (`components/kit`, `components/ui`) lleven la ropa de la línea (D-29, D-30, D-49, bloque 5): la pista, los botones, la tarjeta, la hoja y el cuadro, los campos, los estados sin cajas, el aviso «Listo», los efectos comunes y Entrar con sus tres pantallas hermanas.

**Architecture:** se cambia la piel de cada pieza en su archivo; las pantallas del panel no se reescriben (solo cambian el import de `Segmented` a `Pista` y dos `aria-describedby`). Lo que tiene lógica (las flechas de la pista, las mezclas de sombras en `cn`, las listas de lo que falta vestir) va con su prueba de Vitest primero. Lo que se ve se cierra con la comprobación visual del esqueleto («Cómo se cierra cada tarea de pantalla») y con `pnpm red panel`.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, Base UI, Motion 14 (`motion/react`), sonner 2, tailwind-merge 3, Vitest (`renderToStaticMarkup` para las piezas), Playwright (red en el contenedor).

**Manda el esqueleto** (`../2026-12-08-base-compartida-pasos-3-5.md`): dónde se trabaja, cómo se corre (`pnpm <script>` = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base <script>`), sus decisiones y sus nombres compartidos. Cuando se ejecute esta parte, el paso 3 ya está unido: existen `bg-arena`, `--line` (.1), `--line-2` (.55), `--surface` blanco, `text-muted-ink` que sí pinta, `shadow-card`, `--e-ui` = la curva de la alumna (`ease-ui`), `--hueso` y `bg-hueso`, `--on-hi` en marfil (`var(--bg)`), la animación `luma-entra` (8 px), `--menu-w` en la raíz del armazón, `RenglonLiga`, el armazón nuevo y la página de Ajustes (todo de la 3.1, 3.3 y 3.5). Commits en español, sin Claude como coautor y sin la palabra en el mensaje. `git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base …`, sin `cd`.

**Rutas cortas de esta parte:** `R` = `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base`; `D` = `C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05`; `F` = `D/fuente`. Cada valor del dibujo lleva su `archivo:renglón` de `F`. Medidas en `rem` (16 px = 1rem), salvo grosores de línea y sombras.

---

#### Lo que esta parte decide (dentro de lo que ya mandan D-29, D-49 y las decisiones de la base)

1. **La pista se llama `Pista`** y tiene las mismas props que `Segmented` (radiogroup, flechas, `busyValue`, `selectOnFocus`): los 7 usos solo cambian el nombre. Los filtros de Avisos (enlaces, no radios) usan las mismas clases (`pista-estilos.ts`). El dibujo `avisos` no trae filtro y se quita (duda 16 de la lista junta, `research/revisiones/base-compartida-3d-dudas.md`; desde aquí, «duda N» es de esa lista): lo quita el paso 5 (5.16); hasta entonces solo cambia de ropa aquí. `segmented.tsx` y `segmented-styles.ts` se borran.
2. **El brinquito de la elegida** es el del dibujo (`b5x-pop`: de `scale(.9)` y opacidad .4 a su tamaño en .22 s, `F/p5-v2.css:226, 258`), hecho con Motion (`AnimatePresence` + `motion.span`), solo cuando cambia la elegida, nada al cargar y nada con menos movimiento (ya decidida: «El brinquito de la opción elegida en la pista», D-47).
3. **Los botones conservan sus nombres de variante** (`default`, `secondary`, `outline`, `tint`, `ghost`, `destructive`, `link`) para no tocar 42 archivos; `secondary`, `outline` y `tint` se ven igual (el secundario del dibujo). Se suma `icono` (el círculo blanco de 44). Quitar los nombres sobrantes es del paso 6 (decisión 16).
4. **Estados:** en letra o ícono, nunca en cajas. El dibujo pone **todos los íconos en tierra** (`c-err`, `c-aldia`, `b1-pie`); el error en tierra; el rojo `#a23b2d` solo en el botón de lo que no tiene vuelta. Decidido (duda 14): `ok` y `warn` sin verde ni café, con ícono en tierra y letra en carbón o gris (4.6); los tokens verde y café se borran en el paso 6.
5. **Efectos comunes:** la entrada de pantalla y «el error se mece una vez» van en CSS (`.rise` con los valores de `b5x-entra`, sobre la animación `luma-entra` que creó la 3.1; `.mece` con los de `b5x-mece`), porque las usan piezas de servidor (Notice) y 40 pantallas que ya llevan `.rise`. Motion solo donde cambia un estado (la pista). `.shake` y `luma-shake` se quitan (el temblor de Entrar pasa a `.mece` en su aviso). **`.luma-skel` y `luma-shimmer` se quedan** (al juntar: el desplegable de Avisos de la 5.19 los usa para «cargando»). **Tailwind 4 mueve con las propiedades `scale` y `translate`, no con `transform`:** una `transition-[transform,…]` no anima `active:scale-…` ni `translate-…`; cada transición de este paso nombra lo que de verdad cambia (`scale` en botones y pista, `translate` en hoja, interruptor y barra).
6. **El renglón que se pinta (`RenglonLiga`) lo crea el paso 3** (tarea 3.3, porque Ajustes lo necesita antes). Esta parte no lo toca; la ficha (5.5) lo reusa. Las dos columnas sin huecos no son pieza: Ajustes las hace con columnas de CSS. Su contrato está abajo.
7. **Inicio:** solo lo mecánico (la `CARD` con el anillo con nombre y los `#fffdf8`). Su tinte, su sombra y su tarjeta los decide su propio diseño (técnica de la lista junta, «La tarjeta del Inicio»). **Una excepción, porque es pieza del kit:** el vacío «Nada por revisar» (`inicio/por-revisar.tsx`, `EmptyState` de nivel 3) toma en la 4.6 el arco y el título nuevos; su relleno no cambia (lo fija su `className`, `pt-2 pb-1`).
8. **Respuestas a las dudas que mandan aquí** (cabecera, «Decisiones que manda este plan», punto 5):
   - **Duda 1:** la hoja sube en 0,5 s, como el dibujo (lo que llega entero; excepción escrita en `DESIGN_RULES.md` §6, «Movimiento»); lo que responde a un toque, 250 ms o menos (4.7).
   - **Duda 6:** se guarda con un botón al final de la pantalla, apagado con «Cambia algo primero» hasta que cambias algo y sin «Descartar»; si sales con cambios sin guardar, pregunta, siempre con la misma hoja «¿Salir sin guardar?» (un enlace, la ✕ y el gesto de regresar; la ✕ y el gesto llegan por `pedirSalir`, sin `window.confirm`). La 4.8 crea la pieza (`kit/guardar.tsx`: `BotonGuardar` y `PreguntaAlSalir`) y no la pone en ninguna pantalla: la estrena cada pantalla del paso 5 al dejar `useSaveBar`. Mientras tanto la barra de guardar de hoy solo cambia de ropa (4.8, paso 4); la borra el paso 5 cuando ya nadie la usa.
   - **Duda 13:** el aviso «Listo» va arriba y baja al aparecer; en computadora al centro, y mientras está se esconde el buscador (4.8).
   - **Duda 14:** estados con ícono en tierra y letra en carbón o gris, sin verde ni café; el rojo solo para lo que no tiene vuelta (4.6).
   - **Duda 15:** textos de Entrar y «Olvidé» como el dibujo, también el de la cuenta desactivada («Esta cuenta ya no tiene acceso al panel. Pídele a Gerencia que la active de nuevo.», `F/libre-d.js:108`); «Te lo mandamos» no nombra el correo (4.9).
   - **Técnicas 6, 7 y 8:** Poner contraseña y Confirmar correo con el armazón de Entrar (4.9); la tarjeta del Inicio solo pierde el `#fffdf8` y su anillo pasa a pieza con nombre (4.1, 4.10); una sola curva, la de la alumna: `ease-ui` / `var(--e-ui)` en clases y CSS, `CURVA_UI` de `src/lib/curva.ts` (la crea la 3.1) en Motion. Ningún efecto de este paso escribe una curva a mano.

#### Nombres compartidos que agrega esta parte

- `src/components/kit/pista.tsx`: `Pista<T>` (props de `Segmented`), `type PistaOpcion<T> = { value: T; label: string }`, `moverEn(tecla, i, ultimo): number | null`.
- `src/components/kit/pista-estilos.ts` (sin `'use client'`, lo importan piezas de servidor): `PISTA`, `PISTA_OPCION`, `PISTA_OPCION_ON`, `PISTA_OPCION_OFF`, `PISTA_ELEGIDA` (la pastilla que brinca), `PISTA_ELEGIDA_LIGA` (la elegida en un enlace).
- `src/lib/utils.ts`: `esMezclaDeSombras(valor)`; `cn` reconoce además `shadow-soft`, `shadow-lift` y las mezclas con coma.
- `buttonVariants`: variante nueva `icono`; tamaño `icon` = 44 (`size-11`).
- `globals.css`: `.rise` con los valores de `b5x-entra` (usa `luma-entra` de la 3.1; `@keyframes luma-rise` se borra); `.mece` (`@keyframes luma-mece`). `--hueso`/`bg-hueso` y `--on-hi` en marfil **no** son de aquí: los pone la 3.1.
- `src/components/kit/arco.tsx`: `Arco({ icon, enTarjeta?, className? })`, el arco con su ícono (al juntar: lo crea 4.6 para `EmptyState`; lo usan Publicar y Galería en la 5a).
- `src/components/kit/guardar.tsx` (4.8; duda 6; lo usan Estudio, la ficha, Mi perfil y Cuenta en el paso 5): `BotonGuardar({ cambios, guardando, apagado?, texto?, textoGuardando?, sinCambios?, form?, className? })` (el `submit` al final de la pantalla, al centro; apagado con «Cambia algo primero» sin cambios), `PreguntaAlSalir({ cambios, form? })` (con cambios, un enlace del panel, la ✕ y el gesto preguntan con la misma hoja «¿Salir sin guardar?»; cerrar la pestaña avisa; Ctrl S / ⌘ S envía `form`), `registrarSalida(pregunta): () => void` y `pedirSalir(salir): boolean` (la ✕ y el gesto de `useRegresar` piden salir por aquí; sin `window.confirm`), `textoGuardar(…)`, `destinoAlSalir(clic, enlace, aqui): string | null`, `enfocarElError()` (tras un guardado fallido: primer campo con `aria-invalid`, si no `data-savebar-focus`, si no el botón), `CAMBIA_ALGO_PRIMERO`, `GUARDAR_ATTR` (`data-guardar`).
- `src/components/auth-layout.tsx`: `AUTH_FORMA`, `AUTH_CAMPO`, `AUTH_BOTON`, `AUTH_LIGA`; `AuthHeading` con `centered`.
- **Lo pone el paso 3 (tarea 3.5):** `--menu-w` en la raíz del armazón (`style` del `div[data-shell]`) con el ancho del menú de computadora, en rem como su columna: `14.5rem` abierto, `6rem` cerrado. La barra de guardar se centra con él (`var(--menu-w, 14.5rem)`).

#### Contrato de lo que crea el paso 3 y reusan los pasos 4 y 5

Al juntar se comprobó contra `paso-3.md` y manda la forma del paso 3:

- `src/components/kit/renglon-liga.tsx` (3.3), `RenglonLiga({ href, icono?, titulo, detalle?, numero?, ariaLabel?, className? })`: un `Link` de 64 de alto (`min-h-16`), `gap-3`, `py-2` (`F/p3-linea.css:44-45`); `icono` es un nodo (un ícono suelto o un círculo con ícono); flecha en `text-muted-ink` (`:52`). Al pasar el ratón: un fondo marfil con esquinas de 16 que sale de 3 px arriba y abajo y 12 a los lados, de opacidad 0 a 1 en .25 s; la flecha avanza 4 px y pasa a carbón (`F/p5-v2.css:23-30`); al apretar se hunde a .98. Con menos movimiento, sin transición. La línea fina entre renglones la pone quien los apila (`border-t` en el `li`).
- Dos columnas sin huecos: no hay pieza `DosColumnas`. Ajustes (3.3) usa columnas de CSS (`[columns:2_18.75rem]` con `break-inside-avoid`); ninguna otra pantalla del plan las necesita.

#### Mapa de archivos

| Archivo | Tarea | Qué |
|---|---|---|
| `src/lib/utils.ts`, `tests/utils.test.ts` | 4.1 | `cn` con mezclas de sombras, `soft` y `lift` |
| `src/components/ui/card.tsx` | 4.1 | La tarjeta de la línea |
| `src/app/panel/inicio/estilos.ts`, `tests/tokens.test.ts` | 4.1 | `CARD` con `shadow-line-ring` |
| `src/components/kit/pista.tsx`, `pista-estilos.ts` (nuevos), `tests/pista.test.tsx` | 4.2 | La pista |
| 7 pantallas con `Segmented`, `src/app/panel/avisos/filter-chips.tsx` | 4.2 | Usan la pista |
| `src/components/kit/segmented.tsx`, `segmented-styles.ts` | 4.2 | Se borran |
| `src/app/globals.css`, `tests/efectos.test.ts` | 4.3 | Entrada (`.rise` sobre `luma-entra`) y mece |
| `src/components/ui/button.tsx`, `tests/boton.test.ts` | 4.4 | Botones |
| `src/components/ui/{input,textarea,switch,checkbox,label}.tsx`, `src/components/kit/{select-class.ts,field-message.tsx,limit-ring.tsx}`, `src/components/{password-input,phone-field}.tsx` | 4.5 | Campos |
| `src/components/kit/{notice,seal,empty-state,avatar}.tsx`, `src/components/kit/arco.tsx` (nuevo), `src/components/ui/badge.tsx`, `src/components/shell/person-avatar.tsx` | 4.6 | Estados, el arco y avatares |
| `src/components/kit/{sheet,confirm-dialog}.tsx`, `src/app/panel/estudio/hours-dialog.tsx` | 4.7 | Hoja y cuadro (y la ventana del horario, que traía su propio centrado) |
| `src/components/ui/sonner.tsx`, `src/app/globals.css` | 4.8 | Aviso «Listo» arriba (y el buscador escondido mientras está) |
| `src/components/kit/guardar.tsx` (nuevo), `tests/guardar.test.tsx` (nuevo) | 4.8 | Guardar al final de la pantalla y la pregunta al salir |
| `src/components/kit/save-bar.tsx` | 4.8 | La barra de hoy, solo con ropa nueva hasta que el paso 5 la deje sin usos |
| `src/components/shell/use-regresar.ts` (de la 3.4) | 4.8 | La ✕ y el gesto piden salir con `pedirSalir`: la misma hoja que un enlace |
| `src/components/auth-layout.tsx`, `src/app/{entrar,olvide-mi-contrasena,poner-contrasena,confirmar-correo}/*`, `tests/e2e/usuarios.spec.ts` | 4.9 | Entrar y sus tres |
| `tests/panel-limpieza.test.ts`, `src/app/panel/usuarios/[id]/{email-editor,member-editor}.tsx`, `src/app/panel/inicio/portada.tsx`, `src/components/kit/photo-hero.tsx` | 4.10 | Limpieza |
| `tests/e2e/capturas-panel.spec.ts` | 4.11 | Captura nueva y red |

**No se toca** nada de `src/app/alumna`, `src/components/alumna`, `src/lib/alumna` ni `alumna.css`: `pnpm red alumna` debe salir igual (0 cambios) en 4.1 (cambia `cn`, que la alumna también usa), 4.3, 4.8 y 4.11.

#### Tareas, dependencias y archivos

| Tarea | Qué | Depende de | Archivos que toca |
|---|---|---|---|
| **4.1** | La tarjeta y `cn` con mezclas de sombras | paso 3 unido | `src/lib/utils.ts`, `tests/utils.test.ts`, `src/components/ui/card.tsx`, `src/app/panel/inicio/estilos.ts`, `tests/tokens.test.ts` |
| **4.2** | La pista (D-49) en sus 7 usos y en los filtros de Avisos | paso 3 unido | `src/components/kit/pista.tsx`, `src/components/kit/pista-estilos.ts`, `tests/pista.test.tsx`, `src/app/panel/cuenta/text-size-picker.tsx`, `src/app/panel/equipo/add-member-sheet.tsx`, `src/app/panel/equipo/solicitudes/[id]/review-parts.tsx`, `src/app/panel/galeria/gallery-editor.tsx`, `src/app/panel/mi-perfil/card-preview.tsx`, `src/app/panel/usuarios/users-view.tsx`, `src/app/panel/usuarios/[id]/permissions-card.tsx`, `src/app/panel/avisos/filter-chips.tsx`; borra `src/components/kit/segmented.tsx` y `segmented-styles.ts` |
| **4.3** | Efectos comunes en `globals.css` | paso 3 unido | `src/app/globals.css`, `tests/efectos.test.ts` |
| **4.4** | Botones | paso 3 unido | `src/components/ui/button.tsx`, `tests/boton.test.ts` |
| **4.5** | Campos, lista, interruptor y casilla | 4.3 (`.mece`) | `src/components/ui/input.tsx`, `textarea.tsx`, `switch.tsx`, `checkbox.tsx`, `label.tsx`, `src/components/kit/select-class.ts`, `field-message.tsx`, `limit-ring.tsx`, `src/components/password-input.tsx`, `src/components/phone-field.tsx` |
| **4.6** | Estados sin cajas, vacíos y avatares | 4.3 (`.mece`) | `src/components/kit/notice.tsx`, `seal.tsx`, `empty-state.tsx`, `avatar.tsx`, `arco.tsx` (nuevo), `src/components/ui/badge.tsx`, `src/components/shell/person-avatar.tsx` |
| **4.7** | La hoja y el cuadro | 4.1 (`cn`), 4.4 (`icono`) | `src/components/kit/sheet.tsx`, `src/components/kit/confirm-dialog.tsx`, `src/app/panel/estudio/hours-dialog.tsx` |
| **4.8** | El aviso «Listo» arriba con «Deshacer», `BotonGuardar` y `PreguntaAlSalir` (una sola pregunta al salir: enlace, ✕ y gesto), y la barra de hoy con ropa nueva | 4.3 (`globals.css`), 4.4; 3.4 (`useRegresar`) | `src/components/ui/sonner.tsx`, `src/app/globals.css`, crea `src/components/kit/guardar.tsx` y `tests/guardar.test.tsx`, `src/components/kit/save-bar.tsx`, `src/components/shell/use-regresar.ts` (`pedirSalir`) |
| **4.9** | Entrar, Olvidé, Poner contraseña y Confirmar correo (sin la barra de «Hoy») | 4.4, 4.5, 4.6 | `src/components/auth-layout.tsx`, `src/app/entrar/page.tsx`, `sign-in-form.tsx`, `src/app/olvide-mi-contrasena/page.tsx`, `src/app/poner-contrasena/expired-link.tsx`, `set-password-form.tsx`, `src/app/confirmar-correo/page.tsx`, `confirm-email-form.tsx`, `tests/e2e/usuarios.spec.ts` |
| **4.10** | Limpieza: lo que queda de `bg-tint`/`bg-sunk` y `#fffdf8`, las dos copias de `describedBy` | 4.1 a 4.9 | `tests/panel-limpieza.test.ts`, `src/app/panel/usuarios/[id]/email-editor.tsx`, `src/app/panel/usuarios/[id]/member-editor.tsx`, `src/app/panel/inicio/portada.tsx`, `src/components/kit/photo-hero.tsx` |
| **4.11** | Captura nueva (la hoja), red del panel y de la alumna | 4.1 a 4.10 | `tests/e2e/capturas-panel.spec.ts` |

#### Tandas

Hasta 3 agentes de código a la vez, una tarea cada uno, cada una con su revisión aparte. **La comprobación visual y `pnpm red` de cada tarea van en fila** (un servidor y un contenedor por worktree): el agente termina código, Vitest, `tsc` y `lint`; la sesión corre la parte de navegador de cada tarea, una tras otra, al cerrarla.

- **Tanda A:** 4.1, 4.2 y 4.3 (no comparten archivo).
- **Tanda B:** 4.4, 4.5 y 4.6 (4.5 y 4.6 esperan a que 4.3 esté hecha; 4.4 puede adelantarse a la tanda A si hay un hueco). La 4.6 deja `ok` y `warn` sin verde ni café en `notice.tsx` y `badge.tsx` (duda 14).
- **Tanda C:** 4.7, 4.8 y 4.9 (no comparten archivo; la 4.8 toca `globals.css`, que la 4.3 ya cerró en la tanda A). La hoja de la 4.7 sube en 0,5 s (duda 1). La 4.8 pone el aviso arriba (duda 13), crea `BotonGuardar` y `PreguntaAlSalir` (duda 6), suma `pedirSalir` a `use-regresar.ts` (la ✕ y el gesto preguntan con la misma hoja; ni la 4.7 ni la 4.9 tocan ese archivo) y viste la barra de hoy; `PreguntaAlSalir` usa `ConfirmDialog` sin tocar su archivo, así que su comprobación visual va después de la de la 4.7. La 4.9 lleva los textos del dibujo (duda 15).
- **Tanda D:** 4.10.
- **Tanda E:** 4.11 (navegador y red, en fila).
- **Después:** comparación de Fable (medium) de las piezas y de Entrar contra el dibujo, y sus arreglos; enseñar al usuario las capturas que cambian; **la base nueva de la red solo con su OK** (`pnpm red panel --base --forzar`). La sesión principal anota en `PENDIENTES-FABLE.md` y en el estado que la barra de «Hoy» de Entrar queda pendiente hasta el horario de siempre (2b), decisión del usuario del 2026-12-08.

#### Cómo se ve el dibujo para comparar (lo usan las tareas)

```bash
node $D/herramientas/arma.cjs p5          # arma p5-pantallas.html (siempre las 37)
node $D/herramientas/capta-p5.cjs <carpeta> <id>-cel <id>-pc     # celular 390 y computadora 1280
node $D/herramientas/arma.cjs libre-d     # arma libre-d-pantallas.html (Entrar)
P5_ARCHIVO=libre-d-pantallas.html node $D/herramientas/capta-p5.cjs <carpeta> login-cel login-pc
```

`<carpeta>` va en el scratchpad de la sesión. Si `capta-p5.cjs` no abre `libre-d-pantallas.html`, se abre a mano en el navegador y se capturan `login-cel` y `login-pc`. Lo de la app: `pnpm red panel` deja las capturas en `R/fidelidad/despues/panel/<ancho>/<nombre>.png`; lo que la red no captura (el aviso, la barra de guardar, el cuadro de confirmar) se mira en el servidor de pruebas (`E2E_PORT=3109 pnpm e2e:server`) con la cuenta de la dueña de `tests/e2e/helpers.ts` (`DUENA`).

---

##### Tarea 4.1: La tarjeta y `cn` con mezclas de sombras

**Depende de:** paso 3 unido.

**Files:**
- Modify: `src/lib/utils.ts`
- Modify: `tests/utils.test.ts`
- Modify: `src/components/ui/card.tsx`
- Modify: `src/app/panel/inicio/estilos.ts:4`
- Modify: `tests/tokens.test.ts` (prueba «nadie escribe el borde-anillo a mano», hacia el renglón 150)

Valores: tarjeta blanca, radio 24, sombra `0 4px 24px rgba(178,102,90,.06)`, sin borde (`F/libre-linea.css:8-10`); relleno 18 en celular y 24 en computadora (`F/libre-c.css:4`, `F/libre-d.css:63`).

- [ ] **Paso 1: la prueba que falla.** Al final de `tests/utils.test.ts` (cambia también el `import` de arriba a `import { cn, esMezclaDeSombras } from '@/lib/utils';`):

```ts
/* Las clases de ejemplo van con ‹ › en vez de corchetes: Tailwind lee tests/ y las metería al CSS. */
const clase = (s: string) => s.replaceAll('‹', '[').replaceAll('›', ']');

describe('cn con las mezclas de sombras (paso 4)', () => {
  it('una mezcla después reemplaza al anillo con nombre', () => {
    const mezcla = clase('shadow-‹var(--shadow),0_0_0_1px_var(--line)›');
    expect(cn('shadow-line-ring', mezcla)).toBe(mezcla);
    expect(cn('shadow-card', mezcla)).toBe(mezcla);
  });
  it('un color con comas sigue siendo color', () => {
    const color = clase('shadow-‹rgba(0,0,0,.5)›');
    expect(cn('shadow-card', color)).toBe(`shadow-card ${color}`);
  });
  it('soft y lift también son sombras', () => {
    expect(cn('shadow-line-ring', 'shadow-lift')).toBe('shadow-lift');
    expect(cn('shadow-soft', 'shadow-none')).toBe('shadow-none');
  });
  it('esMezclaDeSombras solo cuenta la coma de afuera de los paréntesis', () => {
    expect(esMezclaDeSombras(clase('‹var(--a),0_0_0_1px_red›'))).toBe(true);
    expect(esMezclaDeSombras(clase('‹rgba(0,0,0,.5)›'))).toBe(false);
    expect(esMezclaDeSombras(clase('‹var(--a)›'))).toBe(false);
    expect(esMezclaDeSombras('card')).toBe(false);
  });
});
```

- [ ] **Paso 2: que falle.** `pnpm test tests/utils.test.ts` → FAIL: `esMezclaDeSombras` no existe.

- [ ] **Paso 3: el código.** `src/lib/utils.ts` completo:

```ts
import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * ¿Es una mezcla de sombras entre corchetes (`shadow-[var(--shadow),0_0_0_1px_var(--line)]`)? tailwind-merge toma por
 * color de sombra lo que empieza con `var(`. Una coma afuera de los paréntesis separa sombras; la de `rgba(…)`, no.
 */
export function esMezclaDeSombras(valor: string): boolean {
  if (!valor.startsWith("[") || !valor.endsWith("]")) return false
  let hondo = 0
  for (const c of valor.slice(1, -1)) {
    if (c === "(") hondo++
    else if (c === ")") hondo--
    else if (c === "," && hondo === 0) return true
  }
  return false
}

/** twMerge con las sombras y radios propios de globals.css (@theme) y las mezclas de sombras: sin esto los toma por colores y no los reemplaza. */
const twMerge = extendTailwindMerge({
  extend: { theme: { shadow: ["line-ring", "card", "win", "up", "soft", "lift", esMezclaDeSombras], radius: ["card"] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

- [ ] **Paso 4: que pase.** `pnpm test tests/utils.test.ts` → PASS (los casos de antes y los cuatro nuevos). Si «una mezcla después reemplaza al anillo» falla porque gana el color, el validador quedó después del de color: muévelo a `extend: { classGroups: { shadow: [{ shadow: [esMezclaDeSombras] }] } }` y vuelve a correr.

- [ ] **Paso 5: la `CARD` del Inicio con nombre** (nota de la 2c: ya puede, la mezcla de `inicio/mi-perfil.tsx:81` y `inicio/por-revisar.tsx:17` le gana en `cn`). En `src/app/panel/inicio/estilos.ts:4`, `shadow-[0_0_0_1px_var(--line)]` → `shadow-line-ring`. En `tests/tokens.test.ts`, la prueba «nadie escribe el borde-anillo a mano» queda:

```ts
  it('nadie escribe el borde-anillo a mano', () => {
    expect(aMano(ANILLO_A_MANO)).toEqual([]);
  });
```

- [ ] **Paso 6: la tarjeta.** `src/components/ui/card.tsx`: cambia el comentario de arriba y las clases de `Card`, `CardHeader` y `CardFooter` (lo demás igual):

```tsx
// La tarjeta de la línea (D-29): blanca, radio 24, sombra muy suave y sin borde (libre-linea.css:8-10, libre-c.css:4).
// Relleno 18 en celular y 24 en computadora (libre-c.css:4, libre-d.css:63). "raised" ya es igual a la normal.
// "sunk" ya no es hundida (el tinte es solo para lo elegido u ocupado): blanca con línea fina y sin sombra.
```

```tsx
        "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-card bg-surface py-(--card-spacing) text-base text-ink shadow-card [--card-spacing:1.125rem] lg:[--card-spacing:1.5rem] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:1rem] data-[size=sm]:has-data-[slot=card-footer]:pb-0 data-[variant=sunk]:shadow-line-ring *:[img:first-child]:rounded-t-card *:[img:last-child]:rounded-b-card",
```

  En `CardHeader`, `rounded-t-lg` → `rounded-t-card`. En `CardFooter`:

```tsx
        "flex items-center rounded-b-card border-t border-border p-(--card-spacing)",
```

- [ ] **Paso 7: comprobaciones.** `pnpm exec tsc --noEmit -p .` (sin errores), `pnpm lint` (sin errores), `pnpm test tests/utils.test.ts tests/tokens.test.ts` (PASS).

- [ ] **Paso 8: comprobación visual (en fila).** `node $D/herramientas/capta-p5.cjs <carpeta> cuenta-cel cuenta-pc equipo-pc` junto a `pnpm red panel` (`cuenta`, `equipo`, `equipo-ficha`, `galeria` a 390 y 1280; también 1024 y 1440). Radio 24, sin línea alrededor, sombra apenas tierra. **Capturas que cambian:** `cuenta`, `equipo`, `equipo-ficha`, `galeria` (las que usan `Card`). **No deben cambiar:** `inicio`, `coach-inicio` (la `CARD` pinta lo mismo). `pnpm red alumna`: **0 cambios** (la alumna también usa `cn`: `components/alumna/phone-field.tsx`, `sheet.tsx`). Efecto: la tarjeta no tiene; los que entran ya los da `.rise`.

- [ ] **Paso 9: commit.**

```bash
git -C $R add src/lib/utils.ts tests/utils.test.ts src/components/ui/card.tsx src/app/panel/inicio/estilos.ts tests/tokens.test.ts
git -C $R commit -m "Base compartida, paso 4: la tarjeta de la línea (blanca, radio 24, sombra suave) y cn que reconoce las mezclas de sombras; la tarjeta del Inicio con el anillo con nombre"
```

---

##### Tarea 4.2: La pista

**Depende de:** paso 3 unido.

**Files:**
- Create: `src/components/kit/pista-estilos.ts`, `src/components/kit/pista.tsx`, `tests/pista.test.tsx`
- Modify: las 7 pantallas de la tabla, `src/app/panel/avisos/filter-chips.tsx`
- Delete: `src/components/kit/segmented.tsx`, `src/components/kit/segmented-styles.ts`

Valores (D-49; spec del panel parte 1, sección 3, «Elegir entre pocas opciones: la pista» y «No parte en dos renglones»; fila «La pista» de la tabla de 6.1): pista `nowrap`, `gap 2px`, relleno 4, radio 999 (`F/p5-v2.css:167`) con los colores al revés: blanca y línea fina `inset 0 0 0 1px var(--ln)`, la elegida en arena y carbón sin sombra (`:301-302`); cada opción 44 de alto, 18 a los lados, `flex: 1 1 auto`, la letra secundaria en las demás (`:168`), al pasar el ratón la de las demás pasa a carbón (`:170`); en celular a todo lo ancho y 8 a los lados (`:172-173`); **sin desplazarse de lado**: si no cabe, va con menos palabras en esa pantalla (spec, «No parte en dos renglones»; `DESIGN_RULES.md` §11, sin scroll horizontal); cada palabra al centro (`:299`); 15/500 y sin partirse (`F/p1-linea.css:48`); al apretar se hunde a .94 en .16 s (`F/p5-v2.css:275, 277`); la elegida da un brinquito `b5x-pop` .22 s (`:226, 258`).

- [ ] **Paso 1: la prueba que falla.** `tests/pista.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { moverEn, Pista } from '@/components/kit/pista';

const OPCIONES = [
  { value: 'normal', label: 'Normal' },
  { value: 'grande', label: 'Grande' },
  { value: 'mas', label: 'Más grande' },
] as const;
type Valor = (typeof OPCIONES)[number]['value'];
const pinta = (value: Valor | null) =>
  renderToStaticMarkup(<Pista label="Tamaño de la letra" options={OPCIONES} value={value} onChange={() => {}} />);

describe('la pista: las flechas', () => {
  it('derecha y abajo avanzan, y de la última pasan a la primera', () => {
    expect(moverEn('ArrowRight', 0, 2)).toBe(1);
    expect(moverEn('ArrowDown', 2, 2)).toBe(0);
  });
  it('izquierda y arriba regresan, y de la primera pasan a la última', () => {
    expect(moverEn('ArrowLeft', 0, 2)).toBe(2);
    expect(moverEn('ArrowUp', 1, 2)).toBe(0);
  });
  it('Inicio y Fin van a la primera y a la última', () => {
    expect(moverEn('Home', 2, 2)).toBe(0);
    expect(moverEn('End', 0, 2)).toBe(2);
  });
  it('otra tecla no mueve', () => {
    expect(moverEn('a', 1, 2)).toBeNull();
    expect(moverEn('Enter', 1, 2)).toBeNull();
  });
});

describe('la pista: lo que pinta', () => {
  it('es un grupo de opciones con una sola elegida', () => {
    const html = pinta('grande');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Tamaño de la letra"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });
  it('solo la elegida lleva la pastilla arena', () => {
    const html = pinta('grande');
    expect(html.match(/bg-arena/g)).toHaveLength(1);
    expect(html).toMatch(/aria-checked="true"(?:(?!<\/button>).)*bg-arena/);
  });
  it('cada palabra va al centro y en un renglón', () => {
    const html = pinta('normal');
    expect(html).toContain('justify-center');
    expect(html).toContain('whitespace-nowrap');
  });
  it('sin elegida no hay pastilla y el Tab entra por la primera', () => {
    const html = pinta(null);
    expect(html).not.toContain('bg-arena');
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.indexOf('tabindex="0"')).toBeLessThan(html.indexOf('Grande'));
  });
});
```

- [ ] **Paso 2: que falle.** `pnpm test tests/pista.test.tsx` → FAIL: no encuentra `@/components/kit/pista`.

- [ ] **Paso 3: las clases.** `src/components/kit/pista-estilos.ts`:

```ts
/**
 * Clases de la pista (D-49), compartidas por Pista (radios) y por los filtros con enlaces (Avisos).
 * Sin 'use client': las importan piezas de servidor.
 * Pista blanca con línea fina, relleno 4, radio 999 (p5-v2.css:167, 301); en celular a todo lo ancho (:172).
 * Sin desplazarse de lado (spec, «No parte en dos renglones»; DESIGN_RULES §11): si no cabe, la pantalla acorta las palabras.
 */
export const PISTA =
  'flex w-full max-w-full flex-nowrap gap-0.5 rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--line)] lg:inline-flex lg:w-auto';
/** Cada opción: 44 de alto, 8 a los lados en celular y 18 en computadora, la palabra al centro y en un renglón, 15/500; al apretar se hunde a .94 (p5-v2.css:168, 173, 275, 277, 299; p1-linea.css:48). */
export const PISTA_OPCION =
  'relative inline-flex min-h-11 flex-[1_1_auto] items-center justify-center rounded-full px-2 text-center text-[0.9375rem] font-medium whitespace-nowrap outline-none transition-[scale,color] duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.94] aria-disabled:cursor-not-allowed aria-busy:cursor-progress motion-reduce:transition-none motion-reduce:active:scale-100 lg:px-[1.125rem]';
export const PISTA_OPCION_ON = 'text-ink';
/** Las demás, en letra secundaria; al pasar el ratón, carbón (p5-v2.css:168, 170). */
export const PISTA_OPCION_OFF = 'text-muted-ink hover:text-ink';
/** La pastilla arena de la elegida, detrás de la palabra (p5-v2.css:302). */
export const PISTA_ELEGIDA = 'absolute inset-0 rounded-full bg-arena';
/** La elegida cuando la opción es un enlace (sin brinquito: lo pinta el servidor). */
export const PISTA_ELEGIDA_LIGA = 'bg-arena text-ink';
```

- [ ] **Paso 4: la pieza.** `src/components/kit/pista.tsx`:

```tsx
'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';
import { PISTA, PISTA_ELEGIDA, PISTA_OPCION, PISTA_OPCION_OFF, PISTA_OPCION_ON } from './pista-estilos';

export type PistaOpcion<T extends string> = { value: T; label: string };

/** A qué opción lleva una tecla desde la `i` (null: esa tecla no mueve). Las flechas dan la vuelta. */
export function moverEn(tecla: string, i: number, ultimo: number): number | null {
  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') return i === ultimo ? 0 : i + 1;
  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') return i === 0 ? ultimo : i - 1;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return ultimo;
  return null;
}

/** El brinquito de la elegida (b5x-pop, p5-v2.css:226 y 258): de .9 y opacidad .4 a su tamaño, en .22 s con la curva única (técnica 8). */
const BRINCO = { initial: { opacity: 0.4, scale: 0.9 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0.22, ease: CURVA_UI } };

/**
 * Elegir entre pocas opciones (D-49): una pista blanca con línea fina; la elegida en una pastilla arena con la letra
 * carbón. Cada palabra al centro y sin partirse; en celular a todo lo ancho. La elegida da un brinquito al cambiar
 * (no al cargar; nada con menos movimiento). Es un grupo de opciones (radiogroup): Tab entra a la elegida y las flechas
 * cambian de opción (o solo mueven el foco, con selectOnFocus={false}; Espacio o Enter eligen).
 *
 * `disabled` no apaga los botones: los marca con aria-disabled e ignora los toques, así el foco no se pierde mientras se guarda.
 */
export function Pista<T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  describedBy,
  disabled = false,
  busyValue,
  selectOnFocus = true,
  className,
}: {
  options: readonly PistaOpcion<T>[];
  /** null: ninguna elegida todavía. */
  value: T | null;
  onChange: (value: T) => void;
  /** Nombre del grupo para el lector (si no hay un texto visible que lo nombre). */
  label?: string;
  labelledBy?: string;
  /** Id del texto que describe el grupo (por ejemplo, un mensaje de error). */
  describedBy?: string;
  disabled?: boolean;
  /** La opción que se está guardando: se marca como ocupada. */
  busyValue?: T | null;
  /** true: las flechas mueven y eligen. false: solo mueven el foco (para lo que se guarda solo, como el rol). */
  selectOnFocus?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const quieta = useReducedMotion();
  const current = options.findIndex((o) => o.value === value);
  const tabStop = current >= 0 ? current : 0;

  function pick(i: number) {
    if (disabled) return;
    const o = options[i];
    if (o.value !== value) onChange(o.value);
  }

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const to = moverEn(e.key, i, options.length - 1);
    if (to === null) return;
    e.preventDefault();
    if (disabled) return;
    refs.current[to]?.focus();
    if (selectOnFocus) pick(to);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      className={cn(PISTA, className)}
    >
      {options.map((o, i) => {
        const on = i === current;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={disabled || undefined}
            aria-busy={busyValue === o.value || undefined}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => pick(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(PISTA_OPCION, on ? PISTA_OPCION_ON : PISTA_OPCION_OFF)}
          >
            {/* initial={false}: la que ya estaba elegida al cargar no brinca; solo la que se elige después. */}
            <AnimatePresence initial={false}>
              {on && (
                <motion.span
                  key="elegida"
                  aria-hidden
                  className={PISTA_ELEGIDA}
                  initial={quieta ? false : BRINCO.initial}
                  animate={BRINCO.animate}
                  transition={BRINCO.transition}
                />
              )}
            </AnimatePresence>
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
```

- [ ] **Paso 5: que pase.** `pnpm test tests/pista.test.tsx` → PASS (8 casos).

- [ ] **Paso 6: los 7 usos.** Solo cambia el nombre (mismas props):

```bash
P=$R/src/app/panel
for f in cuenta/text-size-picker.tsx equipo/add-member-sheet.tsx "equipo/solicitudes/[id]/review-parts.tsx" galeria/gallery-editor.tsx mi-perfil/card-preview.tsx usuarios/users-view.tsx "usuarios/[id]/permissions-card.tsx"; do
  sed -i "s#import { Segmented } from '@/components/kit/segmented';#import { Pista } from '@/components/kit/pista';#; s#<Segmented\b#<Pista#g; s#</Segmented>#</Pista>#g" "$P/$f"
done
sed -i "s#en el Segmented del kit#en la Pista del kit#" "$P/cuenta/text-size-picker.tsx"   # el comentario del renglón 14
grep -rn "Segmented\|segmented" $R/src
```

  Esperado del `grep`: solo `src/components/kit/segmented.tsx`, `segmented-styles.ts` y `src/app/panel/avisos/filter-chips.tsx`.

- [ ] **Paso 7: los filtros de Avisos.** `src/app/panel/avisos/filter-chips.tsx` completo:

```tsx
import Link from 'next/link';
import { NavBadge } from '@/components/shell/nav-badge';
import { PISTA, PISTA_ELEGIDA_LIGA, PISTA_OPCION, PISTA_OPCION_OFF } from '@/components/kit/pista-estilos';
import { cn } from '@/lib/utils';

/** Filtro "Todos" / "Sin leer N" con la ropa de la pista (D-49). El elegido lleva aria-current; el filtro va en la dirección. */
export function FilterChips({ onlyUnread, unreadCount, order, className }: { onlyUnread: boolean; unreadCount: number; order?: number; className?: string }) {
  return (
    <nav aria-label="Filtrar avisos" className={cn(PISTA, 'self-start', className)} style={order === undefined ? undefined : ({ '--i': order } as React.CSSProperties)}>
      <Link href="/panel/avisos" scroll={false} aria-current={onlyUnread ? undefined : 'page'} className={cn(PISTA_OPCION, onlyUnread ? PISTA_OPCION_OFF : PISTA_ELEGIDA_LIGA)}>
        Todos
      </Link>
      <Link href="/panel/avisos?ver=sin-leer" scroll={false} aria-current={onlyUnread ? 'page' : undefined} className={cn(PISTA_OPCION, 'gap-2', onlyUnread ? PISTA_ELEGIDA_LIGA : PISTA_OPCION_OFF)}>
        Sin leer
        {unreadCount > 0 && (
          <>
            <span className="sr-only">{unreadCount}</span>
            <NavBadge n={unreadCount} />
          </>
        )}
      </Link>
    </nav>
  );
}
```

- [ ] **Paso 8: borrar lo viejo.** `git -C $R rm src/components/kit/segmented.tsx src/components/kit/segmented-styles.ts`; `grep -rn "Segmented\|segmented" $R/src` → nada.

- [ ] **Paso 9: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test` (todo PASS). En fila: `pnpm test:e2e -- cuenta.spec.ts usuarios.spec.ts avisos.spec.ts` (los radiogroups y sus nombres no cambiaron: deben pasar sin tocarlas).

- [ ] **Paso 10: comprobación visual (en fila).** Dibujo: `capta-p5.cjs <carpeta> galeria-cel galeria-pc cuenta-cel cuenta-pc persona-cel`. App: `pnpm red panel` (`cuenta`, `galeria`, `usuarios`, `usuarios-ficha`, `mi-perfil`, `coach-mi-perfil`, `avisos`) a 390, 1024, 1280 y 1440. Mirar: pista blanca con su línea, la elegida arena, palabras al centro, ninguna parte en dos; en celular a todo lo ancho; a 1024 con el menú abierto no se sale. En el servidor de pruebas (`E2E_PORT=3109 pnpm e2e:server`), a 768 (la red no lo captura; §11 lo pide) y a 390 con la letra «Más grande» (Mi cuenta), mirar las 7 pistas y la de Avisos: ninguna se sale ni se desplaza de lado (la pista ya no lo permite); la más justa es Galería con sus cuatro páginas. Si alguna no cabe, se acorta su texto en esa pantalla (spec, «No parte en dos renglones») y se anota en el commit. En el servidor de pruebas, tocar «Grande» en Mi cuenta: la pastilla da el brinquito una vez; con «reducir movimiento» del sistema, nada. Efectos: brinquito al elegir, hundirse al apretar, la letra de las demás a carbón al pasar el ratón. **Capturas que cambian:** `cuenta`, `galeria`, `usuarios`, `usuarios-ficha`, `mi-perfil`, `coach-mi-perfil`, `avisos`.

- [ ] **Paso 11: commit.**

```bash
git -C $R add src/components/kit/pista.tsx src/components/kit/pista-estilos.ts tests/pista.test.tsx src/app/panel
git -C $R commit -m "Base compartida, paso 4: la pista (D-49) en lugar del selector, en sus siete usos y en los filtros de Avisos; la elegida en arena da un brinquito"
```

---

##### Tarea 4.3: Efectos comunes en `globals.css`

**Depende de:** paso 3 unido.

**Files:**
- Modify: `src/app/globals.css`
- Create: `tests/efectos.test.ts`

Valores: entrada `b5x-entra`: de opacidad 0 y 8 px abajo, .25 s con la curva de la línea, 50 ms entre piezas (`F/p5-v2.css:224, 239-244`); el error se mece una vez: `b5x-mece` .25 s, -5 px al 30 % y 4 px al 65 % (`:231, 252`), con la curva única `var(--e-ui)` en vez del `ease-out` del dibujo (técnica 8: ningún efecto lleva otra curva).

**Al juntar:** la animación de la entrada es una sola, `luma-entra`, que creó la 3.1 con los mismos 8 px: `.rise` la usa y `@keyframes luma-rise` se borra. `--hueso`/`bg-hueso` y `--on-hi` en marfil ya los puso la 3.1 (no se repiten aquí). `.luma-skel` y `luma-shimmer` se quedan: los usa el desplegable de Avisos (5.19).

- [ ] **Paso 1: la prueba que falla.** `tests/efectos.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8');
const menosMovimiento = css.slice(css.indexOf('@media (prefers-reduced-motion'));

describe('efectos comunes del panel (paso 4)', () => {
  it('la entrada de pantalla es la del dibujo: luma-entra (3.1), .25 s y 50 ms entre piezas', () => {
    expect(css).not.toMatch(/@keyframes luma-rise/);
    expect(css).toMatch(/\.rise\s*\{\s*animation:\s*luma-entra 0\.25s var\(--e-ui\) both;\s*animation-delay:\s*calc\(var\(--i, 0\) \* 50ms\);\s*\}/);
  });
  it('el error se mece una vez', () => {
    // [\s\S]*? y no [^}]*: el 0%, 100% de antes del 30% ya cierra su propia llave.
    expect(css).toMatch(/@keyframes luma-mece\s*\{[\s\S]*?30%\s*\{\s*transform:\s*translateX\(-0\.3125rem\);/);
    expect(css).toMatch(/\.mece\s*\{\s*animation:\s*luma-mece 0\.25s var\(--e-ui\);\s*\}/);
  });
  it('con menos movimiento nada se mece', () => {
    expect(menosMovimiento).toMatch(/\.mece\s*\{\s*animation:\s*none;\s*\}/);
  });
  it('ya no queda el temblor viejo; el esqueleto de «cargando» se queda (lo usa la 5.19)', () => {
    expect(css).not.toMatch(/luma-shake|\.shake\b/);
    expect(css).toMatch(/\.luma-skel\s*\{/);
  });
});
```

- [ ] **Paso 2: que falle.** `pnpm test tests/efectos.test.ts` → FAIL en la entrada, en el mece y en el temblor.

- [ ] **Paso 3: el CSS.** En `src/app/globals.css`:
  - (`--hueso`, `--color-hueso` y `--on-hi` ya los puso la 3.1: no se tocan.)
  - Reemplaza la entrada escalonada (hoy `@keyframes luma-rise … .rise { … }`) por (la animación es `luma-entra`, de la 3.1):

```css
/* Entrada de pantalla (b5x-entra, p5-v2.css:224 y 239-244): las piezas suben 8 px (luma-entra, 3.1) en .25 s, 50 ms entre una y otra (--i). */
.rise { animation: luma-entra 0.25s var(--e-ui) both; animation-delay: calc(var(--i, 0) * 50ms); }
```

  - Reemplaza el temblor (`@keyframes luma-shake …` y `.shake { … }`) por:

```css
/* El error se mece una vez (b5x-mece, p5-v2.css:231 y 252): lo lleva el aviso de error al aparecer. */
@keyframes luma-mece { 0%, 100% { transform: translateX(0); } 30% { transform: translateX(-0.3125rem); } 65% { transform: translateX(0.25rem); } }
.mece { animation: luma-mece 0.25s var(--e-ui); }
```

  - `@keyframes luma-shimmer` y `.luma-skel { … }` se quedan como están (al juntar: los usa el desplegable de Avisos, 5.19).
  - En `@media (prefers-reduced-motion: reduce)`: borra `.settle, .shake { animation: none; }` (el «Quieto, con el tinte parejo.» con `.luma-skel { … }` se queda) y escribe en su lugar (una regla por renglón, como la lee la prueba):

```css
  .settle { animation: none; }
  .mece { animation: none; }
```

- [ ] **Paso 4: que pase.** `pnpm test tests/efectos.test.ts tests/tokens.test.ts` → PASS (la de tokens sigue: «con movimiento reducido no queda nada invisible esperando» lee `.glow`, `.luma-progress` y `animation-delay`, que siguen).

- [ ] **Paso 5: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm build` (el CSS compila). `grep -rn "shake" $R/src --include=*.tsx`: queda solo `src/app/entrar/sign-in-form.tsx` (lo quita 4.9; mientras, la clase no hace nada).

- [ ] **Paso 6: comprobación visual (en fila).** `pnpm red panel`: las capturas congelan las animaciones, así que `.rise` no cambia nada. **Capturas que cambian:** ninguna (el número sobre tierra en marfil ya cambió con la 3.1). `pnpm red alumna`: **0 cambios**. En el servidor de pruebas, entrar a Estudio: las tarjetas suben 8 px una tras otra, rápido (antes 16 px en .8 s).

- [ ] **Paso 7: commit.**

```bash
git -C $R add src/app/globals.css tests/efectos.test.ts
git -C $R commit -m "Base compartida, paso 4: la entrada de pantalla y el error que se mece con los valores del dibujo"
```

---

##### Tarea 4.4: Botones

**Depende de:** paso 3 unido.

**Files:**
- Modify: `src/components/ui/button.tsx`
- Create: `tests/boton.test.ts`

Valores: botón 48 de alto, 24 a los lados, radio 999, 15/500, `gap 8` (`F/libre-c.css:16`); principal carbón con letra marfil, tierra al pasar el ratón (`:17, 20`); apagado a .38 salvo cargando (`F/p1-linea.css:10`); secundario sin fondo con línea marcada, al pasar el ratón letra y línea en tierra (`F/libre-c.css:18, 21`); de texto `c-tx` 14/500 con subrayado `--ln2` a 4 px, tierra al pasar el ratón (`:23, 25`), sin subrayado fijo en computadora (spec parte 1, sección 3, «Sin subrayados fijos en computadora»); de ícono `c-ib` 44, blanco, sombra de tarjeta, tierra al pasar el ratón, ícono carbón (`F/libre-c.css:26-27`, `F/libre-d.css:254`); lo que no tiene vuelta en letra y línea `#a23b2d` (`F/p5-linea.css:350`); al apretar se hunde a .975 (`F/libre-d.css:536`) y el de ícono a .94 (`F/p5-v2.css:277`), en .16 s (`:275`).

- [ ] **Paso 1: la prueba que falla.** `tests/boton.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buttonVariants } from '@/components/ui/button';

describe('los botones de la línea', () => {
  it('el principal es carbón y apagado baja a .38', () => {
    const p = buttonVariants();
    expect(p).toContain('bg-primary');
    expect(p).toContain('opacity-38');
  });
  it('secundario, contorno y suave se ven igual: sin fondo y con línea marcada', () => {
    const s = buttonVariants({ variant: 'secondary' });
    expect(buttonVariants({ variant: 'outline' })).toBe(s);
    expect(buttonVariants({ variant: 'tint' })).toBe(s);
    expect(s).not.toMatch(/bg-tint|bg-sunk|bg-surface/);
    expect(s).toContain('bg-transparent');
    // Apagado pero enfocable (focusableWhenDisabled pone aria-disabled, no disabled): también se aclara.
    expect(s).toContain('aria-disabled:not-aria-busy:opacity-50');
  });
  it('la liga es de 14 aunque el tamaño sea el de 15', () => {
    expect(buttonVariants({ variant: 'link' })).toContain('text-[0.875rem]!');
  });
  it('lo que no tiene vuelta va en letra roja, sin fondo', () => {
    const d = buttonVariants({ variant: 'destructive' });
    expect(d).toContain('text-irreversible');
    expect(d).not.toMatch(/bg-err/);
  });
  it('el de ícono es un círculo blanco de 44 con sombra de tarjeta', () => {
    const i = buttonVariants({ variant: 'icono', size: 'icon' });
    expect(i).toContain('bg-surface');
    expect(i).toContain('shadow-card');
    expect(i).toContain('size-11');
  });
});
```

- [ ] **Paso 2: que falle.** `pnpm test tests/boton.test.ts` → FAIL (no hay `opacity-38`, `icono` no existe, `destructive` trae `bg-err`).

- [ ] **Paso 3: el código.** En `src/components/ui/button.tsx`, reemplaza desde el comentario `// Kit P3 (.btn)…` hasta el cierre de `buttonVariants` por:

```tsx
// Botones de la línea (libre-c.css:16-27): píldora de 48, 15/500; se hunden a .975 al apretar (libre-d.css:536),
// el de ícono a .94 (p5-v2.css:277), en .16 s (p5-v2.css:275). Los nombres viejos siguen; secondary, outline y tint
// ya se ven igual (se quitan en el paso 6, decisión 16).
// Secundario (libre-c.css:18, 21): sin fondo y con línea marcada; al pasar el ratón, letra y línea en tierra.
const SECUNDARIO =
  "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line-2)] not-disabled:not-aria-busy:hover:text-em not-disabled:not-aria-busy:hover:shadow-[inset_0_0_0_1px_var(--em)] aria-expanded:text-em disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding font-medium whitespace-nowrap no-underline outline-none select-none transition-[scale,background-color,color,box-shadow] duration-[160ms] ease-ui active:not-aria-[haspopup]:scale-[.975] focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:active:not-aria-[haspopup]:scale-100 aria-busy:cursor-progress aria-busy:active:not-aria-[haspopup]:scale-100 motion-reduce:transition-none motion-reduce:active:not-aria-[haspopup]:scale-100 aria-invalid:ring-2 aria-invalid:ring-(--em) [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        // Principal: carbón con letra marfil; tierra bajo el cursor (libre-c.css:17, 20); apagado a .38 (p1-linea.css:10).
        default:
          "bg-primary text-primary-foreground not-disabled:not-aria-busy:hover:bg-[var(--primary-hover)] disabled:not-aria-busy:opacity-38 aria-disabled:not-aria-busy:opacity-38",
        secondary: SECUNDARIO,
        outline: SECUNDARIO,
        tint: SECUNDARIO,
        // Botón de texto sin raya: carbón, tierra bajo el cursor.
        ghost: "bg-transparent text-ink not-disabled:not-aria-busy:hover:text-em aria-expanded:text-em disabled:opacity-50 aria-disabled:not-aria-busy:opacity-50",
        // Lo que no tiene vuelta (p5-linea.css:350): letra y línea en #a23b2d, sin fondo.
        destructive:
          "bg-transparent text-irreversible shadow-[inset_0_0_0_1px_var(--irreversible)] disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50",
        // De ícono (c-ib, libre-c.css:26-27; libre-d.css:254): círculo blanco con sombra de tarjeta, ícono carbón, tierra bajo el cursor.
        icono:
          "bg-surface text-ink shadow-card not-disabled:not-aria-busy:hover:text-em active:not-aria-[haspopup]:scale-[.94] disabled:opacity-50",
        // Enlace (c-tx, libre-c.css:23, 25): 14/500 con raya fina; en computadora la raya sale solo al pasar el ratón (spec, sección 3,
        // «Sin subrayados fijos en computadora»). La letra lleva ! porque el tamaño (default: 15) va después de la variante y, con
        // buttonVariants sin cn (las ligas de Entrar), quedarían las dos clases y decidiría el orden del CSS.
        link: "h-auto! min-h-11 rounded-md px-0! text-[0.875rem]! text-ink underline decoration-(--line-2) decoration-1 underline-offset-4 not-disabled:not-aria-busy:hover:text-em lg:no-underline lg:not-disabled:not-aria-busy:hover:underline active:not-aria-[haspopup]:scale-100 disabled:opacity-50",
      },
      size: {
        default:
          "h-12 px-6 text-[0.9375rem] has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        sm: "h-11 gap-1.5 px-[1.125rem] text-[0.9375rem] [&_svg:not([class*='size-'])]:size-4",
        lg: "h-14 px-[1.875rem] text-[1.0625rem]",
        icon: "size-11",
        "icon-sm": "size-11",
        "icon-lg": "size-14",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)
```

  Borra la constante `SOLID_DISABLED` (ya no se usa). `Button` no cambia.

- [ ] **Paso 4: que pase.** `pnpm test tests/boton.test.ts` → PASS.

- [ ] **Paso 5: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`.

- [ ] **Paso 6: comprobación visual (en fila).** Dibujo: `capta-p5.cjs <carpeta> ficha-cel ficha-pc persona-pc estudio-pc`. App: `pnpm red panel`, todas a 390, 1024, 1280 y 1440. Mirar: 48 de alto, principal carbón, secundario con línea gris marcada, sin botones con fondo beige, la liga sin raya en computadora. En el servidor de pruebas, pasar el ratón por un principal (tierra) y un secundario (letra y línea tierra); apretar (se hunde). **Capturas que cambian:** casi todas (`estudio`, `galeria`, `equipo`, `equipo-ficha`, `equipo-nueva`, `usuarios`, `usuarios-ficha`, `usuarios-nueva`, `mi-perfil`, `cuenta`, `avisos`, `publicar`, `inicio`, `coach-*`, `entrar`, `olvide-mi-contrasena`).

- [ ] **Paso 7: commit.**

```bash
git -C $R add src/components/ui/button.tsx tests/boton.test.ts
git -C $R commit -m "Base compartida, paso 4: los botones de la línea (principal carbón, secundario de línea, de ícono blanco, lo que no tiene vuelta en letra roja) y se hunden al apretar"
```

---

##### Tarea 4.5: Campos, lista, interruptor y casilla

**Depende de:** 4.3 (`.mece`).

**Files:** los diez de la tabla. Sin prueba de Vitest (solo piel); la red y la comprobación visual la cierran.

Valores: campo 52 de alto, 16 a los lados, radio 16 (`rounded-[1rem]`: en este proyecto `rounded-2xl` mide 28, `globals.css:78-79`), blanco con línea marcada `inset 1px --ln2`, 16 px (`F/libre-c.css:113`); escrito de ejemplo en letra secundaria al .8 (`:114`); con el foco, línea de 1.5 carbón (`:115`); con error, línea de 1.5 tierra (`:116`); apagado a .5 (`:117`); etiqueta 13/500, 6 de separación (`:111-112`); mensaje de error 14/500 en tierra con ícono de 20 y 8 de separación (`:118-119`), y se mece una vez (`F/p5-v2.css:252`); lista igual que el campo (`F/p1-linea.css:59`); interruptor 52×32, apagado marfil con línea de 1.5 `--ln2` y bolita `--ln2` de 24 a 4 de la orilla, prendido carbón con la bolita marfil corrida 20, apagado .45, área de toque 6 más, .2 s (`F/p3-linea.css:57-62`, `F/p5-v2.css:256-257`); el teléfono: la lada sobre hueso con línea fina a la derecha, 15 px, `0 10 0 16` (`F/p5-linea.css:289-291`). El aro de foco del teclado: tierra (decisión 6), aparte de la línea de 1.5 del foco.

- [ ] **Paso 1: el campo.** `src/components/ui/input.tsx`, la clase de `InputPrimitive`:

```tsx
        "h-13 w-full min-w-0 rounded-[1rem] bg-surface px-4 text-base text-ink shadow-[inset_0_0_0_1px_var(--line-2)] transition-[box-shadow,opacity] duration-200 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-base file:font-medium file:text-foreground placeholder:text-muted-ink placeholder:opacity-80 focus:shadow-[inset_0_0_0_1.5px_var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--em) disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 read-only:shadow-[inset_0_0_0_1px_var(--line)] read-only:text-muted-ink aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] aria-invalid:focus:shadow-[inset_0_0_0_1.5px_var(--em)] motion-reduce:transition-none",
```

- [ ] **Paso 2: el área de texto.** `src/components/ui/textarea.tsx`, la clase:

```tsx
        'min-h-32 w-full min-w-0 resize-y rounded-[1rem] bg-surface px-4 py-3.5 text-base leading-normal text-ink shadow-[inset_0_0_0_1px_var(--line-2)] transition-[box-shadow,opacity] duration-200 outline-none placeholder:text-muted-ink placeholder:opacity-80 focus:shadow-[inset_0_0_0_1.5px_var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--em) disabled:cursor-not-allowed disabled:opacity-50 read-only:shadow-[inset_0_0_0_1px_var(--line)] read-only:text-muted-ink aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] aria-invalid:focus:shadow-[inset_0_0_0_1.5px_var(--em)] motion-reduce:transition-none',
```

- [ ] **Paso 3: la lista.** `src/components/kit/select-class.ts` completo:

```ts
/** La lista desplegable (`<select>` nativo): la misma caja que los campos (b1-sel, p1-linea.css:59), con la flecha del kit (`select-chevron`, globals.css). */
export const SELECT_CLASS =
  'select-chevron h-13 w-full rounded-[1rem] bg-surface pl-4 pr-11 text-base text-ink shadow-[inset_0_0_0_1px_var(--line-2)] focus:shadow-[inset_0_0_0_1.5px_var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--em) disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)]';
```

- [ ] **Paso 4: la etiqueta.** `src/components/ui/label.tsx`, en la clase: `text-[15px] leading-snug font-medium` → `text-[0.8125rem] leading-snug font-medium` (c-cp>span, `F/libre-c.css:112`).

- [ ] **Paso 5: el mensaje de error.** `src/components/kit/field-message.tsx`, el `<p>`:

```tsx
    <p id={id} role="alert" className={cn('mece flex items-start gap-2 text-[0.875rem] leading-[1.35] font-medium text-em', className)}>
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <span>{children}</span>
    </p>
```

  Y en su comentario de arriba, suma: «En tierra (decisión 3: los errores de un campo, como en la alumna) y se mece una vez al aparecer (`.mece`).»

- [ ] **Paso 6: el interruptor.** `src/components/ui/switch.tsx`: cambia el comentario de arriba por

```tsx
// Interruptor de la línea (b3-sw, p3-linea.css:57-62): 52x32; apagado marfil con línea marcada y bolita gris de 24,
// prendido carbón con la bolita marfil corrida 20 (corre en .2 s, p5-v2.css:256-257). El after: agranda el área de toque.
```

  y las clases de `Root` y `Thumb`:

```tsx
          "peer group/switch relative inline-flex h-8 w-13 shrink-0 items-center rounded-full bg-background px-1 shadow-[inset_0_0_0_1.5px_var(--line-2)] transition-[background-color,box-shadow] duration-200 outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] data-checked:bg-primary data-checked:shadow-none data-disabled:cursor-not-allowed data-disabled:opacity-45 motion-reduce:transition-none",
```

```tsx
          className="pointer-events-none block size-6 rounded-full bg-(--line-2) transition-[translate,background-color] duration-200 ease-ui data-checked:translate-x-5 data-checked:bg-background motion-reduce:transition-none"
```

- [ ] **Paso 7: la casilla** (sin dibujo y sin uso hoy: solo los colores de la línea). `src/components/ui/checkbox.tsx`, en la clase: `border-[var(--field)]` → `border-(--line-2)`, `bg-surface` se queda, `hover:border-ink` se queda, `focus-visible:ring-[var(--em)]` se queda, `aria-invalid:border-err aria-invalid:ring-2 aria-invalid:ring-err/25` → `aria-invalid:border-(--em) aria-invalid:ring-2 aria-invalid:ring-(--em)/25`.

- [ ] **Paso 8: la contraseña.** `src/components/password-input.tsx:29`, el botón «Mostrar»: `h-12` → `h-13` (el campo mide 52), `text-primary` → `text-ink hover:text-em`, `focus-visible:ring-3 focus-visible:ring-ring/50` → `focus-visible:ring-2 focus-visible:ring-(--em)`.

- [ ] **Paso 9: el teléfono.** `src/components/phone-field.tsx`, las clases de la caja y de la lada (renglones 43-48):

```tsx
          'flex h-13 w-full overflow-hidden rounded-[1rem] bg-surface shadow-[inset_0_0_0_1px_var(--line-2)] transition-[box-shadow] duration-200 has-[input:focus]:shadow-[inset_0_0_0_1.5px_var(--ink)] has-[input:focus-visible,select:focus-visible]:outline-2 has-[input:focus-visible,select:focus-visible]:outline-offset-2 has-[input:focus-visible,select:focus-visible]:outline-(--em) motion-reduce:transition-none',
          error && 'shadow-[inset_0_0_0_1.5px_var(--em)] has-[input:focus]:shadow-[inset_0_0_0_1.5px_var(--em)]',
          readOnly && 'shadow-[inset_0_0_0_1px_var(--line)] text-muted-ink',
        )}
      >
        <div className={cn('relative flex shrink-0 items-center gap-1 border-r border-(--line) pr-2.5 pl-4 text-[0.9375rem]', !readOnly && 'bg-hueso')}>
```

  (La lada sobre hueso, `F/p5-linea.css:290`; la caja, `:289`.)

  Y su error (hoy un `<p>` propio en `text-err`, sin ícono ni mece, hacia el renglón 91) pasa a la pieza del kit: importa `FieldMessage` de `@/components/kit/field-message` y cambia el bloque `{error && (<p id={`${id}-error`} …>{error}</p>)}` por `<FieldMessage id={`${id}-error`}>{error}</FieldMessage>` (sin mensaje no pinta nada; el `id` es el mismo, así que `aria-describedby` no cambia).

- [ ] **Paso 9b: el contador de letras.** `src/components/kit/limit-ring.tsx`: al pasarse del límite, en tierra como los demás errores de un campo (decisión 3): renglón 46, `'font-semibold text-err'` → `'font-semibold text-em'`; renglón 54, `stroke={s.over > 0 ? 'var(--err)' : 'var(--em)'}` → `stroke="var(--em)"`.

- [ ] **Paso 10: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`. En fila: `pnpm test:e2e -- usuarios.spec.ts contenido.spec.ts cuenta.spec.ts` (los nombres de los campos no cambiaron: deben pasar).

- [ ] **Paso 11: comprobación visual (en fila).** Dibujo: `capta-p5.cjs <carpeta> invitar-cel invitar-pc ficha-cel estudio-cel`. App: `pnpm red panel` (`estudio`, `equipo-ficha`, `equipo-nueva`, `usuarios`, `usuarios-ficha`, `usuarios-nueva`, `mi-perfil`, `cuenta`, `entrar`, `olvide-mi-contrasena`) a los cuatro anchos. Mirar: campos blancos de 52 con línea marcada y radio 16 (no de píldora), etiqueta chica, interruptor como el del dibujo. En el servidor de pruebas, a 768 (la red no lo captura): Estudio y la cuenta de alguien, los campos sin salirse ni encimarse. También: Entrar con campos vacíos (el error en tierra se mece una vez), Tab a un campo (línea carbón y aro tierra), prender un interruptor en Estudio (la bolita corre). **Capturas que cambian:** las de la lista anterior.

- [ ] **Paso 12: commit.**

```bash
git -C $R add src/components/ui src/components/kit/select-class.ts src/components/kit/field-message.tsx src/components/kit/limit-ring.tsx src/components/password-input.tsx src/components/phone-field.tsx
git -C $R commit -m "Base compartida, paso 4: campos, lista, interruptor y teléfono de la línea (blancos con línea marcada); el error de un campo en tierra y se mece una vez"
```

---

##### Tarea 4.6: Estados sin cajas, vacíos y avatares

**Depende de:** 4.3 (`.mece`).

**Files:** los siete de la tabla (al juntar se sumó `src/components/kit/arco.tsx`, nuevo: el arco con su ícono es una pieza porque lo usan también Publicar y Galería en la 5a y «sin acceso» en la 5b). Sin prueba de Vitest (solo piel); la limpieza de 4.10 cuida que no vuelvan los fondos.

Valores: error con ícono y letra en tierra, 14/500, ícono de 20, 8 de separación (`F/libre-c.css:118-119`); lo que salió bien, ícono tierra y letra carbón 500 (`c-aldia`, `:51-52`); notas y esperas, ícono tierra y letra secundaria 14 (`b1-pie`, `F/p1-linea.css:43-44`); el ícono grande de un aviso de pantalla, 40 con trazo 1.5 en tierra y sin círculo (`c-fm-i`, `F/libre-c.css:110`); el vacío: arco blanco 76×96 con sombra de tarjeta y el ícono de 30 en tierra, dentro de una tarjeta en marfil y sin sombra (`F/p5-linea.css:14-17`), título 21, texto 15 secundario de 320 como máximo, 44 arriba y abajo, 8 de separación (`F/libre-c.css:44-48`); el avatar sin foto: arena, inicial 600 (`F/libre-c.css:6`); estados: letra y línea fina, nunca en cajas (spec parte 1, sección 3, «Lo irreversible va en `#a23b2d`; los estados…»; decisión 3).

- [ ] **Paso 1: el aviso.** `src/components/kit/notice.tsx` completo:

```tsx
import { CircleAlert, CircleCheck, Clock, Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Cada tono con su ícono; todos los íconos en tierra, como en el dibujo (c-err, c-aldia y b1-pie). */
const TONES = {
  err: { box: 'mece font-medium text-em', icon: CircleAlert },
  warn: { box: 'text-muted-ink [&>svg]:text-em', icon: Clock },
  ok: { box: 'font-medium text-ink [&>svg]:text-em', icon: CircleCheck },
  info: { box: 'text-muted-ink [&>svg]:text-em', icon: Info },
} satisfies Record<string, { box: string; icon: LucideIcon }>;

/**
 * Aviso dentro de la pantalla, sin caja (veto de cajas de color; decisión 3): ícono y letra.
 * err para lo que salió mal (tierra, se mece una vez al aparecer), warn para esperar, ok para lo que salió bien, info para notas.
 * No se anuncia solo: quien lo usa lo pone dentro de una región role="alert" o role="status".
 */
export function Notice({
  tone,
  icon,
  children,
  className,
}: {
  tone: keyof typeof TONES;
  icon?: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = icon ?? TONES[tone].icon;
  return (
    <div className={cn('flex items-start gap-2 text-[0.875rem] leading-[1.35]', TONES[tone].box, className)}>
      <Icon aria-hidden className="size-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
```

- [ ] **Paso 2: las pastillas.** `src/components/ui/badge.tsx`: cambia el comentario y las constantes y variantes (la base de `badgeVariants` se queda):

```tsx
// Estados de la línea (spec del panel, parte 1, sección 3; decisión 3): letra y línea fina, sin fondo de color.
// accent y err en tierra; los demás en carbón. Los nombres viejos (default, secondary, destructive, outline) siguen.
const LINEA = "bg-transparent shadow-[inset_0_0_0_1px_var(--line)]"
const NEUTRAL = `${LINEA} text-ink`
const ACCENT = `${LINEA} text-em`
const ERR = `${LINEA} text-em`
```

```tsx
        neutral: NEUTRAL,
        accent: ACCENT,
        ok: NEUTRAL,
        warn: NEUTRAL,
        err: ERR,
        // Solo contorno, marcado (kit .pill.line).
        line: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
        // Nombres anteriores.
        default: ACCENT,
        secondary: NEUTRAL,
        destructive: ERR,
        outline: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
        ghost: "bg-transparent text-ink [a]:hover:text-em",
        link: "bg-transparent px-0 text-em underline underline-offset-4 hover:decoration-2",
```

- [ ] **Paso 3: el sello.** `src/components/kit/seal.tsx` completo:

```tsx
import { cn } from '@/lib/utils';

/**
 * El ícono grande de las pantallas de un solo mensaje, como "Te lo mandamos" o "Este enlace ya no sirve" (c-fm-i,
 * libre-c.css:110): 40 px, trazo 1.5, en tierra y sin círculo de color. Decorativo: el título dice lo que pasa.
 * `tone` se queda por compatibilidad: en la línea todos van en tierra.
 */
export function Seal({ children, className }: { tone?: 'ok' | 'warn' | 'accent'; children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn('grid place-items-center text-em [&_svg]:size-10 [&_svg]:stroke-[1.5]', className)}>
      {children}
    </div>
  );
}
```

- [ ] **Paso 4: el vacío.** `src/components/kit/empty-state.tsx`: el comentario y el cuerpo de la función (las props no cambian):

```tsx
/**
 * Vacío de la línea (c-tro y b5-arco: libre-c.css:44-48, p5-linea.css:14-17): el arco blanco con su ícono en tierra,
 * el título, una línea y, si hace falta, un botón. `level` 2 para un vacío de pantalla, 3 dentro de una tarjeta
 * (el arco va en marfil y sin sombra, para que se vea), 1 cuando el vacío es toda la pantalla y no hay otro título.
 */
```

```tsx
  const Heading = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3';
  const enTarjeta = level === 3;
  return (
    <div className={cn('mx-auto flex max-w-[27.5rem] flex-col items-center gap-2 px-6 py-11 text-center', className)}>
      <Arco icon={icon} enTarjeta={enTarjeta} />
      <Heading className="font-heading text-[1.3125rem] leading-[1.2]">{title}</Heading>
      {children && <div className="max-w-[20rem] text-[0.9375rem] text-muted-ink">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
```

  Suma `import { Arco } from './arco';`. Y crea `src/components/kit/arco.tsx` (al juntar: la pieza vivía en la 5.1; se adelanta aquí porque `EmptyState` es el primero que la usa):

```tsx
import { cn } from '@/lib/utils';

/**
 * El arco con un ícono (dibujo `b5-arco`, p5-linea.css:14-17): 76×96, arriba redondo y abajo 14, ícono de 30 en tierra
 * con trazo 1.5. Blanco con sombra de tarjeta; dentro de una tarjeta (`enTarjeta`), marfil y sin sombra.
 * Lo usan `EmptyState` (y con él «sin acceso», 5.14), Publicar al día (5.7) y la Galería (5.6).
 */
export function Arco({ icon, enTarjeta = false, className }: { icon?: React.ReactNode; enTarjeta?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'mb-2 grid h-24 w-[4.75rem] place-items-center rounded-t-full rounded-b-[0.875rem] text-em [&_svg]:size-[1.875rem] [&_svg]:stroke-[1.5]',
        enTarjeta ? 'bg-background' : 'bg-surface shadow-card',
        className,
      )}
    >
      {icon}
    </span>
  );
}
```

- [ ] **Paso 5: los avatares.** `src/components/kit/avatar.tsx`, el `<span>` sin foto: `bg-tint font-medium text-em` → `bg-arena font-semibold text-ink`; en su comentario, «su inicial en tinte» → «su inicial sobre arena (c-av, libre-c.css:6)». `src/components/shell/person-avatar.tsx`, el `<span>`: `bg-tint font-medium` → `bg-arena font-semibold`.

- [ ] **Paso 6: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint` (si marca `tone` sin usar en `Seal`, no lo es: no se desestructura), `pnpm test`. En fila: `pnpm test:e2e -- usuarios.spec.ts avisos.spec.ts publicar.spec.ts` (buscan textos, no colores: deben pasar).

- [ ] **Paso 7: comprobación visual (en fila).** Dibujo: `capta-p5.cjs <carpeta> avisos-cel,p.avisos.que=vacio sinacc-cel equipo-cel ficha-cel,p.ficha.paso=error`. App: `pnpm red panel` (`estudio`, `galeria`, `equipo`, `equipo-ficha`, `usuarios`, `usuarios-ficha`, `mi-perfil`, `publicar`, `avisos`, `inicio`, `armazon-*`) a los cuatro anchos. Mirar: ningún aviso con fondo de color; pastillas de línea fina; el vacío con su arco blanco; avatares sin foto en arena. **Capturas que cambian:** las de la lista anterior.

- [ ] **Paso 8: commit.**

```bash
git -C $R add src/components/kit/notice.tsx src/components/kit/seal.tsx src/components/kit/empty-state.tsx src/components/kit/arco.tsx src/components/kit/avatar.tsx src/components/ui/badge.tsx src/components/shell/person-avatar.tsx
git -C $R commit -m "Base compartida, paso 4: los estados en letra e ícono, sin cajas de color; el vacío con su arco blanco y los avatares sin foto en arena"
```

---

##### Tarea 4.7: La hoja y el cuadro

**Depende de:** 4.1 (`cn`), 4.4 (variante `icono`).

**Files:**
- Modify: `src/components/kit/sheet.tsx`
- Modify: `src/components/kit/confirm-dialog.tsx`
- Modify: `src/app/panel/estudio/hours-dialog.tsx` (su `className` traía su propio centrado y entrada, que con la hoja nueva la descompone; está en producción)

Valores (D-29 (5); spec parte 1, sección 3, «Hojas»): celular, hoja que sube desde abajo, marfil, radio `24 24 0 0`, sombra `0 -10px 40px rgba(44,44,44,.12)`, 94 % de alto como máximo, relleno `12 24 28`, título 24/1.15, manija 40×4 en `--ln2` al .5; sube de 48 px abajo y opacidad 0 en .5 s con la curva única `ease-ui` (`F/libre-d.css:240-249`; duda 1: lo que llega entero dura lo del dibujo, excepción de `DESIGN_RULES.md` §6, «Movimiento»); computadora, cuadro al centro de 460, radio 24, relleno `32 32 28`, 86 % de alto, sombra `0 24px 60px -20px rgba(44,44,44,.3)`, aparece en opacidad .25 s (`:612, 546`); el velo aparece igual, sin desenfoque (`F/libre-c.css:81`, `F/libre-d.css:534`); la hoja y el velo suben al abrirse, no con cada toque (`F/p5-v2.css:246-247`); el botón de cerrar es el de ícono (`F/libre-c.css:26`). La pregunta de confirmar: en celular hoja, en computadora cuadro, título al centro, botones uno sobre otro de 230 al centro en celular y en un renglón al centro en computadora (`F/libre-d.css:608-614`). Los cuadros más anchos del dibujo (500, 540, 600, 660, 880: `F/p1-linea.css:21, 228`; `F/p3-linea.css:185-186`; `F/p5-linea.css:27`; `F/p2-linea.css:182`) los pide cada pantalla con `className` (`lg:w-[…]`) en el paso 5. La forma de D-33 (ícono en su círculo, título al centro, boleto) la pone el plan del panel sobre esta hoja (spec parte 1, 6.1).

- [ ] **Paso 1: la hoja.** `src/components/kit/sheet.tsx`: suma `import { buttonVariants } from '@/components/ui/button';`, cambia el comentario de `Sheet` y el JSX desde `<Dialog.Backdrop` hasta el cierre de `</Dialog.Popup>`:

```tsx
/**
 * Lo que se abre encima (D-29 (5)): en el celular una hoja que sube desde abajo (libre-d.css:240-249) y se cierra con
 * la ✕ o arrastrando la manija; en computadora un cuadro de 460 al centro (libre-d.css:612). Sube una vez al abrirse,
 * no con cada toque de adentro (p5-v2.css:246-247). Con "Reducir movimiento" solo aparece.
 * La forma de D-33 (ícono en su círculo, título al centro) la pone el plan del panel encima de esta hoja.
 */
```

```tsx
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim transition-opacity duration-[250ms] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={heading}
          finalFocus={finalFocus}
          onClickCapture={onClickCapture}
          data-dragging={drag.dragging ? '' : undefined}
          style={drag.style}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col rounded-t-[1.5rem] bg-background text-ink shadow-[0_-10px_40px_rgba(44,44,44,.12)] outline-none',
            'transition-[translate,opacity] duration-500 ease-ui data-dragging:transition-none motion-reduce:transition-none',
            'data-starting-style:translate-y-12 data-starting-style:opacity-0 data-ending-style:translate-y-12 data-ending-style:opacity-0',
            'lg:inset-auto lg:top-1/2 lg:left-1/2 lg:max-h-[86dvh] lg:w-[min(28.75rem,calc(100vw-2.5rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[1.5rem] lg:shadow-[0_24px_60px_-20px_rgba(44,44,44,.3)]',
            'lg:transition-opacity lg:duration-[250ms] lg:data-starting-style:-translate-y-1/2 lg:data-ending-style:-translate-y-1/2',
            className,
          )}
        >
          {/* Manija para arrastrar hacia abajo (solo celular). La ✕ hace lo mismo para quien no arrastra. */}
          <div aria-hidden className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center lg:hidden" {...drag.handle}>
            <span className="h-1 w-10 rounded-full bg-(--line-2) opacity-50" />
          </div>
          <div className="flex shrink-0 items-start gap-3 px-6 pb-3 lg:px-8 lg:pt-8 lg:pb-4">
            <div className="min-w-0 flex-1 pt-1.5">
              {eyebrow ? <p className={cn('mb-1.5', EYEBROW_CLASS)}>{eyebrow}</p> : null}
              <Dialog.Title ref={heading} tabIndex={-1} className="font-heading text-[1.5rem] leading-[1.15] outline-none">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-base text-muted-ink">{description}</Dialog.Description> : null}
            </div>
            {/* Con cn: la base se hunde a .975 y el de ícono a .94; sin cn quedarían las dos y decidiría el orden del CSS. */}
            <Dialog.Close aria-label="Cerrar" className={cn(buttonVariants({ variant: 'icono', size: 'icon' }))}>
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-7 lg:px-8">{children}</div>
          {footer ? (
            <div className="flex shrink-0 gap-2.5 border-t border-border bg-background px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] *:flex-1 lg:justify-end lg:px-8 lg:pt-4 lg:pb-7 lg:*:flex-none">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
```

  (Al arrastrar, `drag.style` pone el `translate` en línea y gana a las clases; al soltar abajo, `sheet-drag.ts` la termina de bajar como hoy.)

- [ ] **Paso 1b: la ventana del horario de Estudio.** `src/app/panel/estudio/hours-dialog.tsx:53` le pasa a `Sheet` su propio centrado (`lg:inset-0 lg:m-auto`) y su propia entrada (`lg:data-starting-style:translate-y-3`…). Con la hoja nueva, `cn` quita `top` y `left` pero deja `lg:-translate-x-1/2 lg:-translate-y-1/2`: la ventana de 940 quedaría corrida medio tamaño arriba y a la izquierda, y saltaría al abrirse. Su `className` queda solo con el ancho; el centrado y la entrada son los de la hoja:

```tsx
      className="lg:w-[min(58.75rem,calc(100vw-2.5rem))] lg:overflow-hidden"
```

- [ ] **Paso 2: la pregunta.** `src/components/kit/confirm-dialog.tsx`: el comentario y el JSX desde `<AlertDialog.Backdrop` hasta `</AlertDialog.Popup>`:

```tsx
/**
 * La pregunta antes de lo que no tiene Deshacer inmediato (por ejemplo, desactivar una cuenta): en el celular una hoja
 * que sube; en computadora un cuadro al centro (libre-d.css:608-614). Va en su propia capa, encima de las hojas.
 * Mientras confirma, los botones se quedan enfocables: el lector anuncia que está esperando.
 */
```

```tsx
        <AlertDialog.Backdrop className="fixed inset-0 z-[60] bg-scrim transition-opacity duration-[250ms] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialog.Popup
          finalFocus={finalFocus}
          className={cn(
            'fixed inset-x-0 bottom-0 z-[61] flex flex-col gap-[1.125rem] rounded-t-[1.5rem] bg-background px-6 pt-3 pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-ink shadow-[0_-10px_40px_rgba(44,44,44,.12)] outline-none',
            'transition-[translate,opacity] duration-500 ease-ui data-starting-style:translate-y-12 data-starting-style:opacity-0 data-ending-style:translate-y-12 data-ending-style:opacity-0 motion-reduce:transition-none',
            'lg:inset-auto lg:top-1/2 lg:left-1/2 lg:w-[min(28.75rem,calc(100vw-2.5rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[1.5rem] lg:px-8 lg:pt-8 lg:pb-7 lg:shadow-[0_24px_60px_-20px_rgba(44,44,44,.3)]',
            'lg:transition-opacity lg:duration-[250ms] lg:data-starting-style:-translate-y-1/2 lg:data-ending-style:-translate-y-1/2',
          )}
        >
          <span aria-hidden className="h-1 w-10 self-center rounded-full bg-(--line-2) opacity-50 lg:hidden" />
          <AlertDialog.Title className="text-center font-heading text-[1.5rem] leading-[1.15]">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-center text-base text-muted-ink">{body}</AlertDialog.Description>
          <div className="flex flex-col items-center gap-2.5 *:min-w-[14.375rem] lg:flex-row-reverse lg:justify-center lg:gap-3 lg:*:min-w-0">
            <Button variant={tone === 'danger' ? 'destructive' : 'default'} onClick={onConfirm} disabled={confirming} focusableWhenDisabled aria-busy={confirming || undefined}>
              {confirming ? <Spinner className="size-5 border-current/30 border-t-current" /> : null}
              {confirmLabel}
            </Button>
            <Button variant="secondary" onClick={onCancel} disabled={confirming} focusableWhenDisabled>
              Cancelar
            </Button>
          </div>
        </AlertDialog.Popup>
```

  Suma `import { cn } from '@/lib/utils';`.

- [ ] **Paso 3: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`. En fila: `pnpm test:e2e -- usuarios.spec.ts cuenta.spec.ts contenido.spec.ts arrastre.spec.ts` (abren hojas y la pregunta de desactivar; buscan por rol y nombre: deben pasar).

- [ ] **Paso 4: comprobación visual (en fila).** Dibujo: `capta-p5.cjs <carpeta> persona-cel persona-pc mas-cel`. App (`armazon-mas` ya no está en la red: la 3.2 la quitó porque hoy nadie tiene «Más»): en el servidor de pruebas, a 390 y a 768 «Ver cómo se ve» en Estudio (hoja que sube; en el celular «Agregar al equipo» es un enlace a una página, no una hoja), a 1024, 1280 y 1440 «Agregar al equipo» en Equipo (cuadro de 460 al centro) y «Cambiar horario» en Estudio (la ventana de 940 al centro, sin correrse, y entra sin saltar), y «Desactivar» en la cuenta de alguien (la pregunta: hoja en celular, cuadro en computadora, botones al centro). Mirar que la hoja sube una sola vez y que tocar adentro no la vuelve a animar; con «reducir movimiento», solo aparece. **Capturas que cambian:** ninguna de la red (al juntar: `armazon-mas` se fue en la 3.2). La captura nueva de la hoja la suma 4.11.

- [ ] **Paso 5: commit.**

```bash
git -C $R add src/components/kit/sheet.tsx src/components/kit/confirm-dialog.tsx src/app/panel/estudio/hours-dialog.tsx
git -C $R commit -m "Base compartida, paso 4: lo que se abre encima sube como hoja en el celular y es un cuadro de 460 al centro en computadora; la pregunta de confirmar, igual; la ventana del horario usa el centrado de la hoja"
```

---

##### Tarea 4.8: El aviso «Listo» arriba, guardar al final de la pantalla y la barra de hoy con ropa nueva

**Depende de:** 4.3 (`globals.css` ya cerrado), 4.4 (`Button` con `loading`), 3.4 (`useRegresar` en `shell/use-regresar.ts`, que esta tarea toca; ninguna otra tarea del paso 4 lo toca). `PreguntaAlSalir` usa `ConfirmDialog` sin tocar su archivo (lo viste la 4.7, en la misma tanda).

**Lo decidido** (cabecera, punto 5): el aviso va **arriba** y baja al aparecer; en computadora al centro, y mientras está se esconde el buscador (duda 13). Se guarda con un **botón al final de la pantalla**, apagado con «Cambia algo primero» hasta que cambias algo, sin «Descartar», y **si sales con cambios sin guardar, pregunta** (duda 6), **siempre con la misma hoja** «¿Salir sin guardar?»: por un enlace del panel, por la ✕ y por el gesto de regresar (los dos de `useRegresar`, que piden salir con `pedirSalir`; nada de `window.confirm` en el panel). Solo el botón Atrás del navegador sale sin preguntar; cerrar o recargar la pestaña deja el aviso del navegador. Esta tarea crea esa pieza y **no la pone en ninguna pantalla**: cada pantalla del paso 5 que hoy usa `useSaveBar` (Estudio `studio-settings.tsx`, la ficha `team-member-form.tsx`, Galería `gallery-editor.tsx` —que pasa a guardar al elegir—, Mi perfil `my-profile.tsx`) la cambia por `BotonGuardar` + `PreguntaAlSalir`, y Cuenta la estrena. Mientras llega el paso 5, la barra de hoy solo cambia de ropa (paso 4 de esta tarea). **La borra el paso 5**, en la tarea que deja sin usos `useSaveBar`: `kit/save-bar.tsx`, `shell/save-bar-context.tsx`, `<SaveBarProvider>`, `<SaveBar />` y `<SaveBarGuard />` de `shell/shell.tsx`, el `dirty` de la barra en `shell.tsx` y `phone-bottom.tsx`, `--savebar-h` y la ayuda de `tests/e2e/contenido.spec.ts:18`; `tests/save-bar.test.ts` se queda (prueba `link-guard.ts`, que `PreguntaAlSalir` sigue usando).

**Files:**
- Modify: `src/components/ui/sonner.tsx`
- Modify: `src/app/globals.css` (esconder el buscador mientras está el aviso, en computadora)
- Create: `src/components/kit/guardar.tsx`
- Create: `tests/guardar.test.tsx`
- Modify: `src/components/kit/save-bar.tsx` (solo ropa)
- Modify: `src/components/shell/use-regresar.ts` (la ✕ y el gesto piden salir con `pedirSalir`)

Valores: el aviso es una tarjeta blanca de 56 de alto como mínimo, relleno `8 16`, radio 20, sombra `0 0 0 1px var(--ln), 0 14px 30px -14px rgba(70,48,24,.35)`, 15/1.35, ícono en tierra, 10 de separación; en computadora al centro, de 600 como máximo (`F/p1-linea.css:23-27`); «Deshacer» es un botón de texto (`c-tx`, `F/libre-c.css:23`). **Arriba, como el dibujo** (duda 13; la spec decía abajo y se corrige con ella): en celular de orilla a orilla con 16 a cada lado y 14 arriba (`F/p1-linea.css:23`); en computadora al centro y 20 arriba (`:27`). **Baja al aparecer:** de opacidad 0 y 14 px más arriba, en .25 s (`b5x-baja`/`b5x-bajac`, `F/p5-v2.css:229-230, 249-250`) con la curva única (`var(--e-ui)`, técnica 8, no la `--cv` del dibujo); su ícono hace un pop al llegar (`d-pop` .25 s con .15 s de espera, `F/p5-v2.css:251`; aquí con `luma-pop`, que ya existe en `globals.css`). **En computadora, mientras está, el buscador se esconde** (`.pn.pc:has(.b1-toast) .b5-bus{visibility:hidden}`, `F/p5-linea.css:24`): `<Toaster>` vive fuera del armazón, así que la regla va en `globals.css` con `:has` y toma el botón del buscador por su `aria-keyshortcuts` (`command-palette.tsx`, que no se toca). El temporizador no cambia (paso 6). **El ancho:** el dibujo lo hace del ancho de su texto (`width:max-content`, `:27`), pero sonner fija uno solo para todos los avisos (`--width`); con 600 al centro de la pantalla, a 1024 con el menú abierto taparía 20 px del menú (`<Toaster>` está en `src/app/layout.tsx`, fuera de `div[data-shell]`, así que no puede leer `--menu-w`). Por eso, en computadora, el aviso no pasa del ancho de la pantalla menos dos menús abiertos (`100vw - 2 × 14.5rem - 2rem`): sigue al centro de la pantalla y nunca llega al menú. Arriba ya no hace falta esquivar la barra del celular, la tarjeta de Publicar ni la barra de guardar: se quitan los `offset` de abajo (`--bottom-h`, `--float-h`, `--savebar-h`, `--sticky-h`).

- [ ] **Paso 1: el aviso.** `src/components/ui/sonner.tsx`: el comentario de arriba, `position`, `offset` y `mobileOffset` (cambian), `className`, `style` y `toastOptions` (lo demás igual):

```tsx
/**
 * «Listo» con «Deshacer» (b1-toast, p1-linea.css:23-27): una tarjeta blanca ARRIBA que baja al llegar (b5x-baja,
 * p5-v2.css:229-230, .25 s con la curva única), con el ícono en tierra y «Deshacer» como botón de texto. Éxito y error
 * se ven igual de tarjeta: el ícono y el texto dicen qué pasó (sin cajas de color). En celular, de orilla a orilla; en
 * computadora al centro, sin llegar al menú abierto (14.5rem), y mientras está se esconde el buscador (globals.css).
 */
```

```tsx
        position="top-center"
        // Arriba: 14 en celular con 16 a los lados (p1-linea.css:23); 20 en computadora (:27).
        offset={{ top: "1.25rem" }}
        mobileOffset={{ top: "0.875rem", left: "1rem", right: "1rem" }}
        // sonner pone su --width en línea: se le pasa --aviso-w, que cambia con el ancho. En computadora, la pantalla
        // menos dos menús abiertos (14.5rem cada uno) y 2rem de aire: centrado en la pantalla, nunca tapa el menú.
        className="toaster group [--aviso-w:min(37.5rem,calc(100vw_-_2rem))] lg:[--aviso-w:min(37.5rem,calc(100vw_-_31rem))]"
```

```tsx
        style={
          {
            "--normal-bg": "var(--surface)",
            "--normal-text": "var(--ink)",
            "--normal-border": "transparent",
            "--border-radius": "1.25rem",
            "--width": "var(--aviso-w)",
          } as React.CSSProperties
        }
        toastOptions={{
          closeButtonAriaLabel: "Cerrar aviso",
          classNames: {
            toast:
              "cn-toast !min-h-14 !gap-2.5 !px-4 !py-2 !text-[0.9375rem] !leading-[1.35] !shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)] [&_[data-icon]]:!text-em" +
              // Baja al llegar (b5x-baja): sonner lo trae de -100 % en 400 ms; aquí de 14 px arriba en .25 s con la curva única.
              // Sus estilos no van en capa y ganan a las utilidades: por eso el «!». Al arrastrarlo (data-swiping) sonner
              // quita la transición: no se le pisa.
              " data-[mounted=false]:![--y:translateY(-0.875rem)] data-[swiping=false]:![transition:transform_.25s_var(--e-ui),opacity_.25s_var(--e-ui),height_.25s_var(--e-ui),box-shadow_.2s] motion-reduce:!transition-none" +
              // El ícono hace un pop al llegar (d-pop, p5-v2.css:251).
              " motion-safe:[&_[data-icon]]:animate-[luma-pop_.25s_.15s_var(--e-ui)_backwards]",
            success: "!bg-surface !text-ink !border-transparent",
            info: "!bg-surface !text-ink !border-transparent",
            warning: "!bg-surface !text-ink !border-transparent",
            error: "!bg-surface !text-em !border-transparent",
            actionButton:
              "!h-11 !min-h-11 !bg-transparent !px-2 !text-[0.875rem] !font-medium !text-ink !underline !decoration-(--line-2) !underline-offset-4 hover:!text-em",
            cancelButton: "!h-11 !min-h-11 !px-4 !text-[0.875rem]",
          },
        }}
```

- [ ] **Paso 2: el buscador se esconde mientras está el aviso** (computadora; `F/p5-linea.css:24`). En `src/app/globals.css`, junto a los demás efectos del panel (fuera de `@layer`, como las reglas de la 4.3):

```css
/* Mientras está el aviso «Listo» (arriba, al centro) el buscador de la barra de arriba se esconde (p5-linea.css:24).
   <Toaster> vive fuera del armazón: se mira desde body. El botón del buscador se toma por su atajo (command-palette.tsx). */
@media (width >= 64rem) {
  body:has([data-sonner-toast]:not([data-removed='true'])) [aria-keyshortcuts~='Control+K'] { visibility: hidden; }
}
```

- [ ] **Paso 3: la prueba de guardar primero.** `tests/guardar.test.tsx` (nuevo):

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BotonGuardar, CAMBIA_ALGO_PRIMERO, destinoAlSalir, pedirSalir, registrarSalida, textoGuardar } from '@/components/kit/guardar';

const AQUI = 'http://localhost:3000/panel/estudio';
const clic = (o: Partial<Parameters<typeof destinoAlSalir>[0]> = {}) => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, ...o });
const enlace = (href: string) => ({ href: new URL(href, AQUI).href, target: null, download: false });

describe('lo que dice el botón de guardar', () => {
  it('sin cambios pide cambiar algo; con cambios guarda; guardando espera', () => {
    expect(textoGuardar({ cambios: false, guardando: false })).toBe(CAMBIA_ALGO_PRIMERO);
    expect(CAMBIA_ALGO_PRIMERO).toBe('Cambia algo primero');
    expect(textoGuardar({ cambios: true, guardando: false })).toBe('Guardar');
    expect(textoGuardar({ cambios: true, guardando: true })).toBe('Guardando…');
    // Mi perfil «manda» en vez de guardar (p5-linea.js:236).
    expect(textoGuardar({ cambios: true, guardando: false, texto: 'Mandar a revisión', textoGuardando: 'Mandando…' })).toBe('Mandar a revisión');
    expect(textoGuardar({ cambios: true, guardando: true, texto: 'Mandar a revisión', textoGuardando: 'Mandando…' })).toBe('Mandando…');
  });

  it('es el submit de la pantalla, apagado sin cambios y sin «Descartar»', () => {
    const sin = renderToStaticMarkup(<BotonGuardar cambios={false} guardando={false} />);
    expect(sin).toContain('type="submit"');
    expect(sin).toContain('disabled');
    expect(sin).toContain('data-guardar');
    expect(sin).toContain(CAMBIA_ALGO_PRIMERO);
    expect(sin).not.toContain('Descartar');
    const con = renderToStaticMarkup(<BotonGuardar cambios guardando={false} />);
    expect(con).not.toMatch(/\sdisabled(=""|\s|>)/);
    expect(renderToStaticMarkup(<BotonGuardar cambios guardando={false} apagado />)).toContain('disabled');
  });
});

describe('salir con cambios sin guardar', () => {
  it('un enlace a otra pantalla del panel pregunta y da a dónde ir', () => {
    expect(destinoAlSalir(clic(), enlace('/panel/equipo'), AQUI)).toBe('/panel/equipo');
    expect(destinoAlSalir(clic(), enlace('/panel/estudio?x=1'), AQUI)).toBe('/panel/estudio?x=1');
  });

  it('lo que no cambia de pantalla o abre otra pestaña no pregunta', () => {
    expect(destinoAlSalir(clic(), enlace('/panel/estudio#contacto'), AQUI)).toBeNull();
    expect(destinoAlSalir(clic(), enlace('https://lumapilates.mx'), AQUI)).toBeNull();
    expect(destinoAlSalir(clic({ ctrlKey: true }), enlace('/panel/equipo'), AQUI)).toBeNull();
  });
});

describe('la ✕ y el gesto de regresar piden salir (la misma hoja que un enlace)', () => {
  it('sin cambios registrados no pregunta: quien llama sale', () => {
    const salir = vi.fn();
    expect(pedirSalir(salir)).toBe(false);
    expect(salir).not.toHaveBeenCalled();
  });

  it('con cambios abre la pregunta de la pantalla y sale solo si confirman', () => {
    const pregunta = vi.fn();
    const quitar = registrarSalida(pregunta);
    const salir = vi.fn();
    expect(pedirSalir(salir)).toBe(true);
    expect(pregunta).toHaveBeenCalledWith(salir);
    expect(salir).not.toHaveBeenCalled(); // corre cuando tocan «Salir sin guardar»
    quitar();
    expect(pedirSalir(vi.fn())).toBe(false);
  });

  it('quitar una pregunta vieja no quita la de la pantalla nueva', () => {
    const quitarVieja = registrarSalida(vi.fn());
    const nueva = vi.fn();
    const quitarNueva = registrarSalida(nueva);
    quitarVieja();
    expect(pedirSalir(vi.fn())).toBe(true);
    expect(nueva).toHaveBeenCalledOnce();
    quitarNueva();
  });
});
```

`pnpm test tests/guardar.test.tsx` → FAIL (no existe `@/components/kit/guardar`).

- [ ] **Paso 4: la pieza de guardar.** `src/components/kit/guardar.tsx` (nuevo). El botón es el principal de la línea (`b1bt('pri', …)`, `F/p5-linea.js:173, 236`; `F/p3-linea.js:276`), al centro y al final de la pantalla; no lleva «Descartar». La pregunta usa la de la 4.7 (`ConfirmDialog`: hoja en celular, cuadro en computadora); `tone="default"`, porque no es de lo que no tiene vuelta en el sentido del rojo (quitar a alguien, desactivar).

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { blocksNavigation, isSaveShortcut } from '@/components/shell/link-guard';
import { Button } from '@/components/ui/button';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { cn } from '@/lib/utils';

export const CAMBIA_ALGO_PRIMERO = 'Cambia algo primero';
/** Marca del botón de guardar: ahí va el foco si un guardado falla sin campo marcado. */
export const GUARDAR_ATTR = 'data-guardar';

type Textos = { texto?: string; textoGuardando?: string; sinCambios?: string };

/** Lo que dice el botón: guardando, con cambios o sin cambios. */
export function textoGuardar({ cambios, guardando, texto = 'Guardar', textoGuardando = 'Guardando…', sinCambios = CAMBIA_ALGO_PRIMERO }: { cambios: boolean; guardando: boolean } & Textos): string {
  if (guardando) return textoGuardando;
  return cambios ? texto : sinCambios;
}

/**
 * Guardar al final de la pantalla (duda 6; dibujo del bloque 5: Estudio, la ficha, Mi perfil y Cuenta): al centro, el
 * principal de la línea; apagado con «Cambia algo primero» mientras no hay cambios; sin «Descartar». Es el `submit`
 * del formulario de la pantalla (así pasan `required` y los límites de LimitedField); `form` es el id del formulario
 * si el botón queda fuera de él. `apagado`: otra razón para no guardar todavía (por ejemplo, un interruptor guardando).
 */
export function BotonGuardar({ cambios, guardando, apagado = false, form, className, ...textos }: { cambios: boolean; guardando: boolean; apagado?: boolean; form?: string; className?: string } & Textos) {
  return (
    <div className={cn('flex justify-center', className)}>
      <Button type="submit" form={form} disabled={!cambios || apagado} loading={guardando} data-guardar="">
        {textoGuardar({ cambios, guardando, ...textos })}
      </Button>
    </div>
  );
}

/** Después de un guardado que falló: el foco al primer campo marcado; si no hay, a un aviso que pide decidir algo (`data-savebar-focus`, el de cambio ajeno); si tampoco, al botón de guardar. */
export function enfocarElError() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('main [aria-invalid="true"]') ?? document.querySelector<HTMLElement>('main [data-savebar-focus]') ?? document.querySelector<HTMLElement>(`[${GUARDAR_ATTR}]`);
      el?.focus();
    }),
  );
}

/** ¿Este clic sale de la pantalla con cambios sin guardar? Da la dirección a la que iba (ruta, búsqueda y #), o null si no hay que preguntar. Sin navegador: se prueba. */
export function destinoAlSalir(clic: Parameters<typeof blocksNavigation>[0], enlace: Parameters<typeof blocksNavigation>[1], aqui: string): string | null {
  if (!blocksNavigation(clic, enlace, aqui)) return null;
  const a = new URL(enlace.href, aqui);
  return a.pathname + a.search + a.hash;
}

type Pregunta = (salir: () => void) => void;
/** La pregunta de la pantalla que hoy tiene cambios sin guardar (una a la vez; la registra su `PreguntaAlSalir`). */
let pregunta: Pregunta | null = null;

/** Lo llama `PreguntaAlSalir` mientras hay cambios. Devuelve con qué quitarla; quitar una vieja no quita la de otra pantalla. */
export function registrarSalida(p: Pregunta): () => void {
  pregunta = p;
  return () => {
    if (pregunta === p) pregunta = null;
  };
}

/**
 * La ✕ y el gesto de regresar (`useRegresar`, 3.4) salen por aquí: con cambios sin guardar, abre la misma hoja
 * «¿Salir sin guardar?» que un enlace y da `true` (`salir` corre solo si confirman); sin cambios da `false` y quien
 * llama sale. Sin navegador: se prueba.
 */
export function pedirSalir(salir: () => void): boolean {
  if (!pregunta) return false;
  pregunta(salir);
  return true;
}

/**
 * Con cambios sin guardar, salir pregunta (duda 6), siempre con la misma hoja «¿Salir sin guardar?»: un enlace del panel,
 * la ✕ y el gesto de regresar (por `pedirSalir`); cerrar o recargar la pestaña, el aviso del navegador; Ctrl S / ⌘ S
 * envía `form` (no con un diálogo abierto ni mientras se compone un acento). Una por pantalla, junto a su formulario (si
 * hay dos, como en Cuenta, sus `cambios` no van prendidos a la vez). Límite: el botón Atrás del navegador y lo que navega
 * desde código sin pasar por `useRegresar` (el buscador) no preguntan.
 */
export function PreguntaAlSalir({ cambios, form }: { cambios: boolean; form?: React.RefObject<HTMLFormElement | null> }) {
  const router = useRouter();
  // Lo que se hace si dicen «Salir sin guardar»: ir al enlace, o lo que pidió la ✕ o el gesto.
  const [salida, setSalida] = useState<(() => void) | null>(null);
  useUnsavedGuard(cambios, { links: false });

  useEffect(() => {
    if (!cambios) return;
    const quitar = registrarSalida((salir) => setSalida(() => salir));
    const alTocar = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      const ir = destinoAlSalir(e, { href: a.href, target: a.getAttribute('target'), download: a.hasAttribute('download') }, window.location.href);
      if (ir === null) return;
      e.preventDefault();
      e.stopPropagation();
      setSalida(() => () => router.push(ir));
    };
    const alTeclear = (e: KeyboardEvent) => {
      const dialogo = !!document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]');
      if (!isSaveShortcut(e, dialogo)) return;
      e.preventDefault();
      form?.current?.requestSubmit();
    };
    document.addEventListener('click', alTocar, true);
    window.addEventListener('keydown', alTeclear);
    return () => {
      quitar();
      document.removeEventListener('click', alTocar, true);
      window.removeEventListener('keydown', alTeclear);
    };
  }, [cambios, form, router]);

  return (
    <ConfirmDialog
      open={salida !== null}
      tone="default"
      title="¿Salir sin guardar?"
      body="Se pierde lo que cambiaste."
      confirmLabel="Salir sin guardar"
      onCancel={() => setSalida(null)}
      onConfirm={() => {
        const s = salida;
        setSalida(null);
        s?.();
      }}
    />
  );
}
```

  Cómo la usa una pantalla del paso 5 (en lugar de `useSaveBar`): el formulario con `ref={formRef}` y `onSubmit` propio que guarda (si falla, `enfocarElError()`; si sale bien, su «Listo»); al final, `<BotonGuardar cambios={dirty} guardando={saving} />`; y una vez, `<PreguntaAlSalir cambios={dirty} form={formRef} />`. Si `Button` no pasa `data-*` a su elemento (pasa `...props` a Base UI: sí los pasa), la prueba lo dice.

  `pnpm test tests/guardar.test.tsx` → PASS.

- [ ] **Paso 4b: la ✕ y el gesto preguntan con la misma hoja.** `src/components/shell/use-regresar.ts` (de la 3.4): `useRegresar` pide salir con `pedirSalir` antes de irse. Mientras viva la barra de hoy, su rama (`bump`) se queda para las pantallas que aún la usan; la quita la 5.17. Import nuevo `import { pedirSalir } from '@/components/kit/guardar';` y el gancho queda:

```ts
/** La ✕ y el gesto: con cambios sin guardar, preguntan (la barra de hoy avisa; con `PreguntaAlSalir`, su hoja «¿Salir sin guardar?»); si no, a la pantalla anterior o a la madre. */
export function useRegresar() {
  const router = useRouter();
  const pathname = usePathname();
  const { state, bump } = useSaveBarSlot();
  const sucio = !!state?.dirty;
  return useCallback(() => {
    if (sucio) {
      bump();
      return;
    }
    const salir = () => {
      if (hayAnterior(leer())) router.back();
      else router.push(madreDe(pathname));
    };
    if (!pedirSalir(salir)) salir();
  }, [sucio, bump, router, pathname]);
}
```

  Ninguna pantalla monta aún `PreguntaAlSalir`: hasta el paso 5 la ✕ se porta igual que hoy (lo cubre `tests/guardar.test.tsx`, la red no cambia).

- [ ] **Paso 5: la barra de hoy, solo con ropa nueva** (duda 6: deja de usarse en el paso 5; mientras, no desentona). `src/components/kit/save-bar.tsx`: el comentario (cambia «P3 `.savebar`» y «centrada en la hoja» por lo de abajo) y las clases del `return`:

```tsx
/**
 * Barra de guardar: "Tienes cambios sin guardar", Descartar y Guardar cambios. Tarjeta blanca que flota abajo, con la
 * ropa del aviso «Listo» (p1-linea.css:23): carbón solo en el botón (la línea no quiere carbón en superficies grandes).
 * En computadora va al centro del contenido (el menú mide --menu-w, lo pone el armazón); en el celular, en el lugar de
 * la barra de secciones. ...
 */
```

```tsx
      className={cn(
        'fixed z-30 flex flex-col gap-2 overflow-hidden rounded-[1.25rem] bg-surface p-2.5 pl-4.5 text-ink shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)] motion-safe:transition-[opacity,translate] motion-safe:duration-(--t-base)',
        // Celular: donde está la barra de secciones. Computadora: al centro del contenido, a la derecha del menú.
        'inset-x-3 bottom-(--dock-b)',
        'lg:right-auto lg:bottom-[26px] lg:left-[calc(50vw+var(--menu-w,14.5rem)/2)] lg:w-[min(42rem,calc(100vw-var(--menu-w,14.5rem)-60px))] lg:-translate-x-1/2 lg:flex-row lg:items-center lg:pl-5.5',
        error && 'text-em',
        shown ? 'opacity-100' : 'pointer-events-none opacity-0 lg:translate-y-[120px]',
      )}
```

  El punto: `error ? 'bg-err' : 'bg-[rgb(var(--glow))]'` → `error ? 'bg-em' : 'bg-[rgb(var(--glow))]'`. «Descartar»:

```tsx
          className={cn(BTN, 'px-4 hover:text-em focus-visible:outline-(--em)')}
```

  «Guardar cambios» (el principal de la línea, `F/libre-c.css:17, 20`):

```tsx
          className={cn(BTN, 'flex-1 bg-ink text-background hover:bg-em focus-visible:outline-(--em) lg:flex-none')}
```

  Y en `BTN`, `motion-safe:active:scale-[.97]` → `motion-safe:active:scale-[.975]`, y `motion-safe:transition-[background-color,transform]` → `motion-safe:transition-[background-color,color,scale]` (Tailwind 4 hunde con `scale`, no con `transform`; «Descartar» ahora cambia de letra al pasar el ratón).

- [ ] **Paso 6: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test` (`tests/guardar.test.tsx` nueva; `tests/save-bar.test.ts` prueba `link-guard.ts` y la pastilla: no cambia). En fila: `pnpm test:e2e -- contenido.spec.ts cuenta.spec.ts` (usan la barra y los avisos por texto y rol; el aviso arriba no cambia su rol ni su texto).

- [ ] **Paso 7: comprobación visual (en fila, después de la de la 4.7).** Dibujo: `capta-p5.cjs <carpeta> ficha-cel,p.ficha.paso=listo ficha-pc,p.ficha.paso=listo` (y `ficha-pc,p.ficha.paso=cambiada` para el botón de guardar). App, en el servidor de pruebas: Mi cuenta → apagar «avisos por correo» (sale «… Deshacer»), a 390, 768, 1024 con el menú abierto y 1280: tarjeta blanca **arriba** que baja al llegar, de orilla a orilla en celular (16 a los lados, 14 arriba), al centro y a 20 de arriba en computadora, ícono tierra con su pop; a 1024 con el menú abierto el aviso no lo toca; en computadora, mientras está, el buscador no se ve y vuelve al irse el aviso; con menos movimiento, aparece sin bajar. Cambiar algo en Estudio (sale la barra de hoy: blanca, con «Guardar cambios» carbón, centrada a la derecha del menú abierto y del cerrado). `BotonGuardar` y `PreguntaAlSalir` no tienen pantalla todavía: los mira la comprobación visual de cada pantalla del paso 5 que los estrena. `pnpm red panel` (no capturan el aviso ni la barra: nada debe cambiar por esta tarea) y `pnpm red alumna` (**0 cambios**: la alumna usa su propio aviso).

- [ ] **Paso 8: commit.**

```bash
git -C $R add src/components/ui/sonner.tsx src/app/globals.css src/components/kit/guardar.tsx tests/guardar.test.tsx src/components/kit/save-bar.tsx src/components/shell/use-regresar.ts
git -C $R commit -m "Base compartida, paso 4: el aviso «Listo» arriba y baja, guardar al final de la pantalla con la pregunta al salir, y la barra de hoy en tarjeta blanca"
```

---

##### Tarea 4.9: Entrar, Olvidé, Poner contraseña y Confirmar correo

**Depende de:** 4.4, 4.5, 4.6.

**Files:** los de la tabla.

Dibujo: `login-cel` y `login-pc` de `libre-d` (`F/libre-d.js:97-124`), **sin la barra de «Hoy»** (decisión del usuario; queda pendiente). D-30 (1) y `D/ELECCION-LINEA.md`, «Entrar». Valores: celular, relleno `16 22 28`, la foto crece hasta llenar con 96 de mínimo y radio 24, «LÜMA» 38 al centro y «Panel del equipo» 12/600 con .2em en mayúsculas en su renglón, `26 0 30` de margen (`F/libre-c.css:101-105`, `F/libre-d.css:416-421`); computadora, formulario a la izquierda en 540 con `0 96 24` de relleno y 34 de separación, centrado de arriba abajo; foto a la derecha con margen `20 20 20 0` y radio 28 (`F/libre-c.css:137-139`); «LÜMA» 26 y «Panel del equipo» 13 en letra secundaria, en un renglón (`:103-105`); formulario: 14 de separación, título 30/1.15, línea 15 secundaria de 360 como máximo y 6 más arriba (`:106-108`); en celular título y línea al centro (`F/libre-d.css:421`); en «¿Olvidaste…?» y «Te lo mandamos» al centro también en computadora (`:607`); el botón al centro, 190 de ancho mínimo y 18 de aire arriba (`F/libre-c.css:120`, `F/libre-d.css:66, 256`); la liga al centro, 6 más arriba (`F/libre-c.css:122`). Textos del dibujo para títulos, líneas, botones y ligas, y también el de la cuenta desactivada: «Esta cuenta ya no tiene acceso al panel. Pídele a Gerencia que la active de nuevo.» (`F/libre-d.js:108`; duda 15). Los demás mensajes de error se quedan como están. «Te lo mandamos» **no nombra el correo** (duda 15, por seguridad: el dibujo dice «Revisa ana@…», que confirma que ese correo tiene cuenta): «Si ese correo tiene cuenta en el panel, en unos minutos te llega un enlace para poner tu contraseña nueva. Sirve durante …». Poner contraseña y Confirmar correo no tienen dibujo: llevan el mismo armazón y las mismas piezas, y sus avisos al centro, como manda D-30 (1) (técnica de la lista junta, «Poner contraseña y Confirmar correo»).

- [ ] **Paso 1: el armazón.** `src/components/auth-layout.tsx` completo:

```tsx
/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/entrar */
import { cn } from '@/lib/utils';

const PHOTO = '/entrar/estudio.webp';
/** La misma foto a 800 px, para el celular. */
const PHOTO_PHONE = '/entrar/estudio-800.webp';
const PHOTO_ALT = 'Dos alumnas en clase de reformer frente a los espejos de arco del estudio LÜMA';

/** El formulario y sus piezas (c-fm, libre-c.css:106-122; libre-d.css:66, 256). */
export const AUTH_FORMA = 'flex w-full flex-col items-start gap-3.5';
export const AUTH_CAMPO = 'flex w-full flex-col gap-1.5';
export const AUTH_BOTON = 'mt-[1.125rem] min-w-[11.875rem] self-center';
export const AUTH_LIGA = '-mt-1.5 self-center';

/**
 * Armazón de Entrar, Olvidé, Poner contraseña y Confirmar correo (D-30 (1); dibujo `login-cel` y `login-pc` de libre-d).
 * Celular: la foto llena lo que sobra arriba, «LÜMA» al centro con «Panel del equipo» en su renglón, y el formulario.
 * Computadora: el formulario a la izquierda (540) y la foto a la derecha. Sin la barra de «Hoy»: llega con el horario
 * de siempre (decisión del usuario, 2026-12-08). El formulario va primero en el código (el lector y el Tab llegan
 * antes); la foto sube en el celular con `order-first`.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background px-[1.375rem] pt-4 pb-7 lg:grid lg:h-dvh lg:grid-cols-[33.75rem_minmax(0,1fr)] lg:p-0">
      <main className="flex flex-col lg:min-h-0 lg:justify-center lg:gap-[2.125rem] lg:overflow-y-auto lg:px-24 lg:pb-6">
        <p className="rise mt-[1.625rem] mb-[1.875rem] flex flex-col items-center gap-2 lg:m-0 lg:flex-row lg:items-baseline lg:gap-2.5" style={{ '--i': 1 } as React.CSSProperties}>
          <span className="font-heading text-[2.375rem] leading-none tracking-[.02em] lg:text-[1.625rem]">LÜMA</span>
          <span className="text-xs font-semibold tracking-[.2em] text-muted-ink uppercase lg:text-[0.8125rem] lg:font-normal lg:tracking-normal lg:normal-case">
            Panel del equipo
          </span>
        </p>
        <div className="rise w-full" style={{ '--i': 2 } as React.CSSProperties}>
          {children}
        </div>
      </main>
      <div className="relative order-first min-h-24 flex-[1_1_0] overflow-hidden rounded-[1.5rem] bg-hueso lg:order-none lg:m-5 lg:ml-0 lg:min-h-0 lg:rounded-[1.75rem]">
        <img
          src={PHOTO_PHONE}
          srcSet={`${PHOTO_PHONE} 800w, ${PHOTO} 2560w`}
          sizes="(width >= 64rem) 60vw, 100vw"
          alt={PHOTO_ALT}
          fetchPriority="high"
          decoding="async"
          className="size-full object-cover object-[50%_38%]"
        />
      </div>
    </div>
  );
}

/**
 * Título de las pantallas de entrar (c-fm h1 y c-fm-s): título y una línea. En el celular van al centro; en
 * computadora a la izquierda, salvo `centered` (los avisos: «Te lo mandamos», el enlace vencido; libre-d.css:607).
 */
export function AuthHeading({
  eyebrow,
  title,
  highlight,
  titleEnd,
  lead,
  id,
  focusable,
  centered = false,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  highlight?: string;
  titleEnd?: string;
  lead?: React.ReactNode;
  id?: string;
  /** El foco llega aquí al cambiar de vista (por ejemplo, al mandar el enlace). */
  focusable?: boolean;
  centered?: boolean;
}) {
  const lado = cn('self-center text-center', !centered && 'lg:self-start lg:text-left');
  return (
    <>
      {eyebrow && <p className={cn('text-[0.8125rem] font-medium text-em', lado)}>{eyebrow}</p>}
      <h1 id={id} tabIndex={focusable ? -1 : undefined} className={cn('font-heading text-[1.875rem] leading-[1.15] outline-none', lado)}>
        {[title, highlight].filter(Boolean).join(' ')}
        {titleEnd}
      </h1>
      {lead && <p className={cn('-mt-1.5 max-w-[22.5rem] text-[0.9375rem] text-muted-ink', lado)}>{lead}</p>}
    </>
  );
}
```

- [ ] **Paso 2: Entrar.** `src/app/entrar/page.tsx`, el `return`:

```tsx
  return (
    <AuthLayout>
      <div className={AUTH_FORMA}>
        {listo === '1' && (
          <div role="status">
            <Notice tone="ok">Listo, tu contraseña quedó guardada. Ya puedes entrar.</Notice>
          </div>
        )}
        <AuthHeading title="Entra al panel" id="t-entrar" lead="Con tu correo y tu contraseña del equipo." />
        <SignInForm next={next} />
      </div>
    </AuthLayout>
  );
```

  Y el import: `import { AUTH_FORMA, AuthHeading, AuthLayout } from '@/components/auth-layout';`.

- [ ] **Paso 3: el formulario de Entrar.** `src/app/entrar/sign-in-form.tsx`:
  - Borra `shakeKey`/`setShakeKey`, el `useEffect` del temblor (renglones 51-61), `formRef` y la llamada `setShakeKey((k) => k + 1);` (el aviso de error se vuelve a montar en cada intento, porque `onSubmit` hace `setAlert(null)` antes, y al montarse se mece: `.mece` de `Notice`).
  - Imports: suma `import { buttonVariants } from '@/components/ui/button';` junto a `Button`, y `import { AUTH_BOTON, AUTH_CAMPO, AUTH_FORMA, AUTH_LIGA } from '@/components/auth-layout';`.
  - La cuenta desactivada con el texto del dibujo (duda 15; `F/libre-d.js:108`), renglón 17: `const DISABLED = 'Esta cuenta ya no tiene acceso al panel. Pídele a Gerencia que la active de nuevo.';` (ninguna prueba busca el texto de hoy: `grep -rn "Habla con gerencia" src tests` solo lo halla aquí).
  - El `return` completo:

```tsx
  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="t-entrar" className={AUTH_FORMA}>
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      <div className={AUTH_CAMPO}>
        <Label htmlFor="email">Correo</Label>
        <Input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="tu correo"
          aria-invalid={fields.email || mismatch ? true : undefined}
          aria-describedby={fields.email ? 'email-msg' : showAlert ? 'form-error' : undefined}
          onChange={(e) => clearField('email', e.target.value)}
          required
        />
        <FieldMessage id="email-msg">{fields.email}</FieldMessage>
      </div>
      <div className={AUTH_CAMPO}>
        <Label htmlFor="password">Contraseña</Label>
        <PasswordInput
          ref={passwordRef}
          id="password"
          name="password"
          autoComplete="current-password"
          placeholder="tu contraseña"
          aria-invalid={fields.password || mismatch ? true : undefined}
          aria-describedby={fields.password ? 'password-msg' : showAlert ? 'form-error' : undefined}
          onChange={(e) => clearField('password', e.target.value)}
          required
        />
        <FieldMessage id="password-msg">{fields.password}</FieldMessage>
      </div>
      {/* El error va después de la contraseña y antes del botón (c-err, libre-d.js:113). */}
      <div role="alert" id="form-error" className="empty:sr-only">
        {alert?.kind === 'mismatch' && <Notice tone="err">{MISMATCH}</Notice>}
        {alert?.kind === 'blocked' && blocked && <Notice tone="warn">{TOO_MANY_ATTEMPTS}</Notice>}
        {alert?.kind === 'disabled' && <Notice tone="err">{DISABLED}</Notice>}
        {alert?.kind === 'network' && <Notice tone="err">{NETWORK_ERROR}</Notice>}
        {alert?.kind === 'server' && <Notice tone="err">{SERVER_ERROR}</Notice>}
      </div>
      <Button
        type="submit"
        loading={pending}
        disabled={blocked}
        // Bloqueado: sigue enfocable (aria-disabled) para que el foco no se pierda; se apaga a .38 como el disabled.
        focusableWhenDisabled={blocked}
        className={AUTH_BOTON}
      >
        {pending ? 'Entrando…' : blocked ? `Podrás intentar en ${clock}` : 'Entrar'}
      </Button>
      <Link href="/olvide-mi-contrasena" className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
        ¿Olvidaste tu contraseña?
      </Link>
    </form>
  );
```

  Si `PasswordInput` no pasa `placeholder` (pasa `...props` a `Input`: sí lo pasa), no hay nada más que tocar.

- [ ] **Paso 4: Olvidé.** `src/app/olvide-mi-contrasena/page.tsx`:
  - Imports: `ArrowLeft, MailCheck` → `ChevronLeft, CircleCheck`; `import { AUTH_BOTON, AUTH_CAMPO, AUTH_FORMA, AUTH_LIGA, AuthHeading, AuthLayout } from '@/components/auth-layout';`.
  - Suma `const [ultimo, setUltimo] = useState('');` junto a los demás estados, y donde hoy hace `setSentTo(email);`, antes: `setUltimo(email);`.
  - La rama `if (sentTo)` completa:

```tsx
  if (sentTo) {
    return (
      <AuthLayout>
        <div className={AUTH_FORMA}>
          <Seal className="self-center">
            <CircleCheck />
          </Seal>
          <AuthHeading
            centered
            title="Te lo mandamos"
            id="t-enviado"
            focusable
            lead={
              <>
                {/* Sin el correo (duda 15): no confirma si tiene cuenta. sentTo solo dice que ya se mandó. */}
                Si ese correo tiene cuenta en el panel, en unos minutos te llega un enlace para poner tu contraseña nueva. Sirve durante{' '}
                {resetLinkDurationText()}.
              </>
            }
          />
          <Link href="/entrar" className={buttonVariants({ className: AUTH_BOTON })}>
            Volver a entrar
          </Link>
          <button type="button" onClick={() => setSentTo(null)} className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
            No me llegó: mandarlo otra vez
          </button>
        </div>
      </AuthLayout>
    );
  }
```

  - El `return` del formulario completo:

```tsx
  return (
    <AuthLayout>
      <div className={AUTH_FORMA}>
        <AuthHeading centered title="¿Olvidaste tu contraseña?" id="t-olvide" lead="Escribe tu correo y te mandamos un enlace para poner una nueva." />
        <form onSubmit={onSubmit} noValidate aria-labelledby="t-olvide" className={AUTH_FORMA}>
          <div className={AUTH_CAMPO}>
            <Label htmlFor="email">Correo</Label>
            <Input
              ref={emailRef}
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={ultimo}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? 'email-msg' : alert ? 'form-error' : undefined}
              onChange={(e) => {
                if (fieldError && e.target.value) setFieldError(null);
              }}
              required
            />
            <FieldMessage id="email-msg">{fieldError}</FieldMessage>
          </div>
          <div role="alert" id="form-error" className="empty:sr-only">
            {alert && <Notice tone={alert.tone}>{alert.message}</Notice>}
          </div>
          <Button type="submit" className={AUTH_BOTON} loading={pending}>
            {pending ? 'Enviando…' : 'Mandar el enlace'}
          </Button>
          <Link href="/entrar" className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
            <ChevronLeft aria-hidden className="size-[1.125rem]" />
            Volver a entrar
          </Link>
        </form>
      </div>
    </AuthLayout>
  );
```

- [ ] **Paso 5: el enlace vencido.** `src/app/poner-contrasena/expired-link.tsx`, el `return` (import `AUTH_BOTON, AUTH_FORMA, AUTH_LIGA` junto a `AuthHeading`):

```tsx
  return (
    <div className={AUTH_FORMA}>
      <Seal className="self-center">
        <Clock />
      </Seal>
      <AuthHeading
        centered
        title="Este enlace ya"
        highlight="no sirve"
        id="t-vencido"
        focusable
        lead={`Los enlaces duran ${resetLinkDurationText()} y se usan una sola vez. Pide uno nuevo y te llega en unos minutos.`}
      />
      <Link href="/olvide-mi-contrasena" className={buttonVariants({ className: AUTH_BOTON })}>
        Pedir otro enlace
      </Link>
      <Link href="/entrar" className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
        Volver a entrar
      </Link>
    </div>
  );
```

- [ ] **Paso 6: Poner contraseña.** `src/app/poner-contrasena/set-password-form.tsx` (import `AUTH_BOTON, AUTH_CAMPO, AUTH_FORMA` junto a `AuthHeading`):
  - Envuelve el `return` en `<div className={AUTH_FORMA}>…</div>` en lugar del fragmento.
  - El `<form>`: `className="mt-6 flex flex-col gap-4 lg:mt-6.5 lg:gap-[18px]"` → `className={AUTH_FORMA}`.
  - El `<div className="flex flex-col gap-1.5">` del campo → `className={AUTH_CAMPO}`.
  - Mueve el `<div role="alert" id="form-error" …>` de arriba del formulario a después de la lista `password-rules` y antes del botón.
  - El botón: `<Button type="submit" size="lg" className="w-full" loading={pending}>` → `<Button type="submit" className={AUTH_BOTON} loading={pending}>`.
  - `Rule`: el círculo deja de rellenarse en verde (estados sin cajas):

```tsx
    <li className={cn('flex items-center gap-[9px] text-[0.875rem] transition-colors duration-200', ok ? 'text-ink' : 'text-muted-ink')}>
      <span
        aria-hidden
        className={cn(
          'grid size-[22px] flex-none place-items-center rounded-full transition-[color,box-shadow] duration-200 motion-reduce:transition-none',
          ok ? 'text-em shadow-[inset_0_0_0_1.5px_var(--em)]' : 'text-transparent shadow-[inset_0_0_0_1.5px_var(--line-2)]',
        )}
      >
```

  (lo demás de `Rule` igual.)

- [ ] **Paso 7: Confirmar correo.** `src/app/confirmar-correo/confirm-email-form.tsx` (import `AUTH_BOTON, AUTH_FORMA` junto a `AuthHeading`): la rama `done`:

```tsx
    return (
      <div className={AUTH_FORMA}>
        <Seal className="self-center">
          <Check />
        </Seal>
        <AuthHeading centered title="Listo," highlight={firstName} id="t-listo" focusable lead={`Desde hoy entras con ${email}. Tu contraseña es la misma.`} />
        <Link href="/entrar" className={buttonVariants({ className: AUTH_BOTON })}>
          Entrar
        </Link>
      </div>
    );
```

  y la otra:

```tsx
  return (
    <div className={AUTH_FORMA}>
      <AuthHeading title="Confirma tu" highlight="correo" id="t-confirmar" lead={`${firstName}, vas a entrar al panel con ${email}. Tu contraseña sigue igual.`} />
      {error && <Notice tone="err">{error}</Notice>}
      <Button className={AUTH_BOTON} onClick={() => void confirm()} loading={busy}>
        Confirmar mi correo
      </Button>
    </div>
  );
```

  `src/app/confirmar-correo/page.tsx`, la rama del enlace vencido (import `AUTH_BOTON, AUTH_FORMA` junto a `AuthHeading`):

```tsx
        <div className={AUTH_FORMA}>
          <Seal className="self-center">
            <Clock />
          </Seal>
          <AuthHeading
            centered
            title="Este enlace ya"
            highlight="no sirve"
            id="t-vencido"
            focusable
            lead={`Los enlaces duran ${resetLinkDurationText()} y se usan una sola vez. Pide en el estudio que te manden otro.`}
          />
          <Link href="/entrar" className={buttonVariants({ className: AUTH_BOTON })}>
            Ir a entrar
          </Link>
        </div>
```

- [ ] **Paso 8: las pruebas que buscan los textos viejos.** `tests/e2e/usuarios.spec.ts`: renglón 141, `'Olvidé mi contraseña'` → `'¿Olvidaste tu contraseña?'`; renglones 145 y 148, `'Mandarme el enlace'` → `'Mandar el enlace'`; renglón 150, `'Revisa tu correo'` → `'Te lo mandamos'`. Renglón 151: `'Si nadie@prueba.mx tiene cuenta en el panel'` → `'Si ese correo tiene cuenta en el panel'`, y se suma `await expect(page.getByText('nadie@prueba.mx')).toHaveCount(0);` (duda 15: «Te lo mandamos» no nombra el correo).

- [ ] **Paso 9: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`, `pnpm build`. `grep -rn "shake\|PhotoHero" $R/src/app/entrar $R/src/components/auth-layout.tsx` → nada. En fila: `pnpm test:e2e -- usuarios.spec.ts accesibilidad.spec.ts` (PASS; si axe marca el contraste del texto de ejemplo, súbelo de `placeholder:opacity-80` a `placeholder:opacity-100` en `ui/input.tsx` y avísalo en la revisión) y `pnpm test:e2e -- --project=preparar` (entra con «Entrar»: PASS).

- [ ] **Paso 10: comprobación visual (en fila).** Dibujo: `node $D/herramientas/arma.cjs libre-d` y `P5_ARCHIVO=libre-d-pantallas.html node $D/herramientas/capta-p5.cjs <carpeta> login-cel login-pc login-cel,p.login.que=olvido login-cel,p.login.que=enviado login-cel,p.login.que=mal` (la de computadora trae la barra de «Hoy»: se compara sin ella). App: `pnpm red panel` (`entrar` y `olvide-mi-contrasena` a 390, 1024, 1280 y 1440) y, en el servidor de pruebas, `/entrar` y `/olvide-mi-contrasena` a 768 (la red no lo captura; ahí sigue la forma de celular, que cambia en `lg:`: la foto arriba, nada estirado ni cortado), `/olvide-mi-contrasena` mandado, `/poner-contrasena?token=x` (vencido) y `/confirmar-correo` (vencido). Mirar: en celular la foto llena arriba y nada se corta a 390×844 ni a 390×667; a 1024 el formulario cabe en 540 y la foto llena el resto; el error de Entrar después de la contraseña, en tierra, se mece; el botón al centro. Efecto: «LÜMA» y el formulario entran uno tras otro (`.rise`). Texto de apoyo (D-54): una línea bajo el título y nada más. **Capturas que cambian:** `entrar`, `olvide-mi-contrasena`.

- [ ] **Paso 11: commit.**

```bash
git -C $R add src/components/auth-layout.tsx src/app/entrar src/app/olvide-mi-contrasena src/app/poner-contrasena src/app/confirmar-correo tests/e2e/usuarios.spec.ts
git -C $R commit -m "Base compartida, paso 4: Entrar, Olvidé, Poner contraseña y Confirmar correo con la línea (D-30): la foto, LÜMA y el formulario; sin la barra de «Hoy», que llega con el horario de siempre"
```

---

##### Tarea 4.10: Limpieza

**Depende de:** 4.1 a 4.9.

**Files:**
- Create: `tests/panel-limpieza.test.ts`
- Modify: `src/app/panel/usuarios/[id]/email-editor.tsx:94`, `src/app/panel/usuarios/[id]/member-editor.tsx:472`, `src/app/panel/inicio/portada.tsx`, `src/components/kit/photo-hero.tsx`

- [ ] **Paso 1: la prueba que falla.** `tests/panel-limpieza.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Lo que queda por vestir después del paso 4 de la base compartida. Cada lista solo se achica: el paso 5 quita el
// renglón de la pantalla que viste, y el Inicio el suyo cuando se diseñe. La alumna y los correos no cuentan.
const SRC = join(__dirname, '..', 'src');
const archivos = (readdirSync(SRC, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .filter((f) => !/(^|\/)alumna\//.test(f) && !f.startsWith('lib/email/'));
const con = (re: RegExp) => archivos.filter((f) => re.test(readFileSync(join(SRC, f), 'utf8')));

/** El tinte y lo hundido, solo para lo elegido u ocupado (decisión 8): estas pantallas todavía lo usan para otra cosa. */
const TINTE_PENDIENTE = [
  'app/panel/avisos/page.tsx',
  'app/panel/equipo/solicitudes/[id]/answered.tsx',
  'app/panel/equipo/solicitudes/[id]/page.tsx',
  'app/panel/equipo/solicitudes/[id]/review-parts.tsx',
  'app/panel/equipo/team-aside.tsx',
  'app/panel/equipo/team-list.tsx',
  'app/panel/estudio/hours-dialog.tsx',
  'app/panel/estudio/studio-settings.tsx',
  'app/panel/galeria/gallery-editor.tsx',
  'app/panel/inicio/atajos.tsx',
  'app/panel/inicio/mi-perfil.tsx',
  'app/panel/inicio/secciones.tsx',
  'app/panel/mi-perfil/card-preview.tsx',
  'app/panel/mi-perfil/page.tsx',
  'app/panel/usuarios/[id]/permissions-card.tsx',
  'app/panel/usuarios/nueva/new-member-form.tsx',
  'app/panel/usuarios/users-view.tsx',
  'components/kit/arch-portrait.tsx',
  'components/kit/proposal-steps.tsx',
  'components/photo-picker.tsx',
  'components/publish/change-list.tsx',
  'components/publish/history-list.tsx',
  'components/publish/publish-header.tsx',
  'components/publish/publish-states.tsx',
  'components/shell/breadcrumbs.tsx',
  'components/shell/command-palette.tsx',
  'components/shell/more-sheet.tsx',
  'components/shell/notification-bell.tsx',
];

/** #fffdf8 a mano (decisión 18): la letra sobre tierra a marfil, los fondos a blanco. */
const FFFDF8_PENDIENTE = [
  'app/panel/estudio/hours-dialog.tsx',
  'app/panel/galeria/gallery-editor.tsx',
  // components/kit/save-bar.tsx no va: la 4.8 la vistió de blanco (sin #fffdf8) y el paso 5 la borra.
];

describe('limpieza del kit del panel (base compartida, paso 4)', () => {
  it('el tinte y lo hundido solo quedan donde falta vestir', () => {
    expect(con(/\bbg-(tint|sunk)\b/).filter((f) => !TINTE_PENDIENTE.includes(f))).toEqual([]);
  });
  it('#fffdf8 a mano solo queda donde falta vestir', () => {
    expect(con(/#fffdf8|255,\s*253,\s*248/i).filter((f) => !FFFDF8_PENDIENTE.includes(f))).toEqual([]);
  });
  it('aria-describedby se arma con describedBy, no a mano', () => {
    expect(con(/aria-describedby=\{\[[^\]]*\]\.filter\(Boolean\)\.join/)).toEqual([]);
  });
});
```

- [ ] **Paso 2: que falle.** `pnpm test tests/panel-limpieza.test.ts` → FAIL: `#fffdf8` en `app/panel/inicio/portada.tsx` y `components/kit/photo-hero.tsx`; `describedBy` a mano en `email-editor.tsx` y `member-editor.tsx`. (Si falla con `components/kit/save-bar.tsx`, a la 4.8 se le quedó un `#fffdf8`: se arregla allá, no se suma a la lista.) Si la primera falla con otro archivo de `components/kit` o `components/ui`, una tarea de este paso dejó un `bg-tint` sin quitar: quítalo con la regla de la decisión 8 (blanco con línea fina, o arena si es lo elegido). Si falla con un archivo que creó el paso 3 (`app/panel/ajustes/*`, `components/shell/*`), avísalo en la revisión: no se suma a la lista sin decidirlo.

- [ ] **Paso 3: `describedBy`.** En `email-editor.tsx` suma `import { describedBy } from '@/lib/aria-campo';` y el renglón 94 queda `aria-describedby={describedBy('new-email-hint', error && 'new-email-error')}`. En `member-editor.tsx`, el mismo import y el renglón 472: `aria-describedby={describedBy('team-member-hint', withdrawsRequest && 'team-member-warning', teamError && 'team-member-error')}`. (Mismo orden de lectura; las dos llevan siempre su pista, así que nunca queda vacío.)

- [ ] **Paso 4: `#fffdf8`.** Sobre foto, la letra en marfil (`#f9f3e8`, como `d-ban`, `F/libre-d.css:70`) y los fondos en blanco:

```bash
sed -i 's/bg-\[#fffdf8\]/bg-white/g; s/text-\[#fffdf8\]/text-[#f9f3e8]/g; s/rgba(255,253,248,/rgba(255,255,255,/g' $R/src/app/panel/inicio/portada.tsx
sed -i 's/text-\[#fffdf8\]/text-[#f9f3e8]/g; s/rgba(255,253,248,/rgba(249,243,232,/g' $R/src/components/kit/photo-hero.tsx
# Lo que queda son aros de foco sobre la foto (portada.tsx:20 y :24, focus-visible:ring-…; photo-hero.tsx:58, …:outline-…): a marfil.
sed -i 's/#fffdf8/#f9f3e8/g' $R/src/app/panel/inicio/portada.tsx $R/src/components/kit/photo-hero.tsx
grep -n "fffdf8\|255,253,248" $R/src/app/panel/inicio/portada.tsx $R/src/components/kit/photo-hero.tsx
```

  Esperado del `grep`: nada. (En `photo-hero.tsx` lo que queda en `rgba(249,243,232,…)` es letra sobre la foto.)

- [ ] **Paso 5: que pase.** `pnpm test tests/panel-limpieza.test.ts` → PASS. `pnpm exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`.

- [ ] **Paso 6: comprobación visual (en fila).** `pnpm red panel`. **Capturas que cambian:** `inicio` y `coach-inicio` (los botones sobre la foto de blanco cálido a blanco, casi invisible). `usuarios-ficha` no cambia (`describedBy` no se ve).

- [ ] **Paso 7: commit.**

```bash
git -C $R add tests/panel-limpieza.test.ts "src/app/panel/usuarios/[id]/email-editor.tsx" "src/app/panel/usuarios/[id]/member-editor.tsx" src/app/panel/inicio/portada.tsx src/components/kit/photo-hero.tsx
git -C $R commit -m "Base compartida, paso 4: limpieza (sin #fffdf8 a mano en el Inicio ni en la foto, describedBy en Usuarios) y la lista de lo que el paso 5 tiene que vestir"
```

---

##### Tarea 4.11: La captura de la hoja y la red

**Depende de:** 4.1 a 4.10. Navegador y red, en fila.

**Files:**
- Modify: `tests/e2e/capturas-panel.spec.ts`

- [ ] **Paso 1: la captura nueva.** En `tests/e2e/capturas-panel.spec.ts`, dentro de `test.describe('dueña', …)`, después de «el armazón…»:

```ts
  test('las piezas: la hoja en el celular y el cuadro en computadora, con su pista', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      if (ancho === 390) {
        // En el celular «Agregar al equipo» es un enlace a una página (team-list.tsx): la hoja que sí sube es la de
        // Estudio, la misma que arrastra arrastre.spec.ts desde la 3.7.
        await visit(page, '/panel/estudio');
        await page.getByRole('button', { name: 'Ver cómo se ve' }).click();
        await expect(page.getByRole('dialog', { name: 'Así se ve en tu página' })).toBeVisible();
        await foto(page, ancho, 'hoja-estudio');
      } else {
        // En computadora, el cuadro de 460 con su pista (el botón del celular está escondido: max-lg:hidden).
        await visit(page, '/panel/equipo');
        await page.getByRole('button', { name: 'Agregar al equipo' }).click();
        await expect(page.getByRole('dialog', { name: 'Agregar al equipo' })).toBeVisible();
        await foto(page, ancho, 'hoja-agregar');
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
```

  (Si el paso 5 quita «Ver cómo se ve» de Estudio, la tarea que lo quite cambia aquí la hoja del celular por la de una tarjeta de Estudio, como en `arrastre.spec.ts`.)

- [ ] **Paso 2: comprobaciones.** `pnpm exec tsc --noEmit -p .`, `pnpm lint`.

- [ ] **Paso 3: la red del panel.** `pnpm red panel`. Esperado: cambian las capturas que listó cada tarea (todas las de configuración, `entrar`, `olvide-mi-contrasena`) y salen nuevas `hoja-estudio` (390) y `hoja-agregar` (1024, 1280 y 1440), que no están en la base. Se le enseñan al usuario, por grupo, con la razón de cada cambio. **La base nueva solo con su OK:** `pnpm red panel --base --forzar`.

- [ ] **Paso 4: la red de la alumna.** `pnpm red alumna` → **0 cambios**. Si cambia algo, se detiene: alguna pieza común tocó a la alumna (lo más probable, el aviso de `sonner` o `globals.css`); no se sigue sin entenderlo.

- [ ] **Paso 5: todas las pruebas, en fila.** `pnpm test` y `pnpm test:e2e:hora` (el panel y la alumna): PASS.

- [ ] **Paso 6: commit.**

```bash
git -C $R add tests/e2e/capturas-panel.spec.ts
git -C $R commit -m "Base compartida, paso 4: la red del panel captura la hoja (la de Estudio en el celular) y el cuadro (Agregar al equipo en computadora)"
```

- [ ] **Paso 7: comparación de Fable** (agente aparte, medium): las piezas (pista, botones, tarjeta, hoja y cuadro, campos, estados, aviso) y Entrar contra el dibujo, con las capturas de la red y las de `capta-p5.cjs`. Sus arreglos, como tareas nuevas de este paso.

---

#### Autorrevisión

- **Cobertura del encargo:** pista (4.2), botones (4.4), tarjeta y `Card` y la `CARD` del Inicio con el validador de `cn` (4.1), hoja y cuadro y `confirm-dialog` (4.7), campos, lista, interruptor y casilla con el error en tierra (4.5), estados en `notice`, `pill`/`badge`, `seal` (4.6), aviso «Listo» arriba, `BotonGuardar` y `PreguntaAlSalir`, y la barra de hoy con ropa nueva hasta que el paso 5 la borre (4.8), efectos comunes: entrada y mece (4.3), renglón que se pinta y dos columnas (contrato: los crea el paso 3), Entrar y sus tres sin la barra de «Hoy» (4.9), limpieza de `.luma-skel`/`luma-shimmer` (4.3), `describedBy` (4.10), `bg-tint`/`bg-sunk` (4.1, 4.4, 4.5, 4.6, 4.9 y la lista de 4.10), `#fffdf8` (4.3, 4.8, 4.9, 4.10). La alumna no se toca: `pnpm red alumna` en 4.1, 4.3, 4.8 y 4.11.
- **Nombres:** `Pista`/`PistaOpcion`/`moverEn` (4.2) los usan la prueba y los 7 usos; `PISTA_*` en `pista-estilos.ts` los usan `pista.tsx` y `filter-chips.tsx`; `AUTH_*` y `centered` los define el paso 1 de 4.9 y los usan sus pasos 2 a 7; `.mece` lo define 4.3 y lo usan 4.5 (`FieldMessage`) y 4.6 (`Notice`); `bg-hueso` lo define la 3.1 (al juntar; antes 4.3) y lo usan 4.5 (teléfono) y 4.9 (la foto); `icono` lo define 4.4 y lo usa 4.7; `Arco` lo define 4.6 (al juntar) y lo usan `EmptyState`, 5.6 y 5.7.

---

## Paso 5

### Paso 5, primera mitad: «Tu página» y Permisos (la 3d) — parte del plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que Estudio, Equipo (con su ficha, «Agregar al equipo» y las solicitudes), Galería, Publicar y Permisos lleven la ropa del bloque 5 y vivan bajo Ajustes, como dice la spec del panel, parte 1, §5.

**Architecture:** esta parte va **después** de los pasos 3 y 4 unidos (armazón, registro de Ajustes, «dónde estás», la ✕, la pista y las piezas del kit). Las pantallas se visten con esas piezas; lo nuevo con lógica (lo que se ve en cada tarjeta de Estudio, el «Listo» con «Publicar», de qué parte es un cambio, la ficha que llega preelegida) va en funciones puras con su prueba de Vitest. Lo que el dibujo cambia de comportamiento (Estudio por hojas, Galería que guarda al elegir, Publicar que pregunta antes de regresar) va en su tarea con su prueba de navegador en 5.8.

**Tech Stack:** Next.js 16, React, TypeScript, Tailwind 4 (`@container`), Base UI (shadcn), Motion, Vitest, Playwright (red en el contenedor de `test:e2e:hora`).

**Modelo y esfuerzo:** código de cada tarea, Opus high (son pantallas con dibujo cerrado); revisión de cada tarea, Opus high en agente aparte; comparación con el dibujo al cerrar la parte, Fable medium (la del esqueleto). Sin migración: **si una tarea ve que la necesita, se detiene y avisa.**

---

#### Antes de empezar

- [ ] Comprobar que los pasos 3 y 4 están unidos en `reservas-base` (deben existir):

```bash
ls C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit/pista.tsx C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/panel/ajustes-registro.ts C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/panel/donde-estas.ts C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/use-regresar.ts
```

Esperado: los cuatro existen. Si falta uno, no se empieza.

- [ ] Armar el dibujo del bloque 5 una vez (deja `p5-pantallas.html`, que usa `capta-p5.cjs`):

```bash
node C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05/herramientas/arma.cjs p5
```

- Abajo, `P` quiere decir `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base` (rutas absolutas, **sin `cd`**). `DIB` quiere decir `node C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05/herramientas/capta-p5.cjs C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/fidelidad/dibujo-5a` (la carpeta `fidelidad/` no va a git). En `capta-p5.cjs` cada pantalla tiene dos ids: `<clave>-cel` (celular, 390) y `<clave>-pc` (computadora, 1280); un estado se pide con `,p.<clave>.paso=<estado>` y un nombre con `#nombre`.

#### Lo que manda esta parte

- Spec del panel, parte 1 (`C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-panel-spec\docs\superpowers\specs\2026-12-07-panel-reservas-parte-1-design.md`), §5 (renglones 257-275) y §3 (118-202).
- Dibujo del bloque 5, cerrado (`ELECCIONES-P5.md`, tabla de los renglones 16-20): **Estudio, la ficha y Publicar son la propuesta** (`p5-linea.js`: `estudio5` 110-122, `ficha5` 166-182, `publicar5` 212-224; Estudio con la vista previa de `p5-v2.js` `web5` 115-123); **Equipo y Galería, como están construidas** con sus notas (`p5-v2.js`: `equipoH` 128-159, `galeriaH` 168-195). Permisos: solo moverlo y vestirlo (decisión del usuario); su rediseño (`perm`, `persona`, `invitar`, puestos) es del plan de Ajustes.
- D-45 a D-49, D-54 (poco texto; el error va solo), D-55, D-56 y `DESIGN_RULES.md` §6 («Efectos donde quepan», «Todo se adapta al espacio que tiene»).

##### Decisiones de esta parte (de la spec, el dibujo y las respuestas del usuario a la lista junta, `research/revisiones/base-compartida-3d-dudas.md`, 2026-12-08)

1. **Estudio por tarjetas, cada una con «Cambiar»** que abre una hoja con solo sus datos y «Guardar» / «No, dejarlo así». Sin barra de guardar. Las tarjetas: Contacto, Dirección, Horario de atención y Redes (`p5-linea.js:95-99`). En la hoja, «Guardar» va al final y apagado con «Cambia algo primero» mientras no cambie nada; sin «Descartar» (lista junta, duda 6). El horario de atención enseña en la tarjeta el resumen como el dibujo (un renglón por grupo de días, «Lunes a sábado … · Domingo cerrado») y su «Cambiar» abre la ventana de hoy, día por día (`hours-dialog.tsx`; lista junta, duda 10: así se puede seguir poniendo otro horario el sábado).
2. **«Enlace para reservar» sale de la pantalla** (spec §5 y `p5-linea.js:4`), pero **el dato se queda** en la base con su valor de hoy, sin tocarlo, porque la web lo exige hasta la 3g (spec §5, columna «Servidor»). Nadie lo borra ni lo cambia (ya decidido, lista junta, «Ya decididas»; si ese dato quedara mal, Publicar se detendría sin pantalla para arreglarlo: lo vigila Soporte hasta la 3g).
3. **«Así se ve en tu página», solo en computadora y solo el pie que sale de Estudio**: «Escríbenos» (WhatsApp), el correo, «Horarios» y «Síguenos» (D-47; `p5-v2.js:115-123`; `web\src\components\Footer.astro` @ `3412a51`). Debajo, un renglón: «El teléfono y la dirección salen en tu página de Contacto.» (lo pide la spec).
4. **El «Listo» de lo que sale en la página** (Estudio, Equipo, ficha, Galería): «Listo. … Sale en tu página cuando publiques.» con el botón «Publicar» (spec §5; `p5-linea.js:69`). A quien no puede publicar no le sale el botón (spec §3, «Sin permiso: la entrada no aparece») y el texto dice «Gerencia lo revisa y lo publica en tu página.» (el que ya usa el panel, `savedWaitText`).
5. **Equipo como está construida**: «Por revisar» en un renglón chico arriba; en computadora se arrastra de los puntitos (fuera las flechas), el nombre y la flecha abren la ficha; en celular «Cambiar el orden» y «Agregar al equipo» lado a lado (`ELECCIONES-P5.md:60,73,120`).
6. **La ficha**: la propuesta. Foto, «Lo que dice su tarjeta», «Se muestra en tu página» y el renglón de su cuenta: si entra al panel, «Entra al panel como {puesto}» lleva a su cuenta en Permisos; si no, «No entra al panel» con «Invitar al panel», que abre el «Agregar persona» de hoy (`/panel/usuarios/nueva`) **con su ficha ya elegida y su nombre ya escrito** (lista junta, duda 9). El «Agregar persona» nuevo (`invitar`) es del plan de Ajustes; cuando exista, «Invitar al panel» se cambia a él. «Guardar» va al final de la pantalla, apagado con «Cambia algo primero» mientras no cambie nada, sin «Descartar» y, si sales con cambios sin guardar, te pregunta (lista junta, duda 6). «Quitar del equipo» pregunta en una hoja, con «Sí, quitar del equipo» / «No»; después, el «Listo» con «Publicar» (lista junta, duda 7). Palabras que sirven para hombre y mujer (hay coaches hombres; ya decidido, `base-compartida-3d-dudas.md`, «Ya decididas»): nada de «Invitarla», «quitarla» ni «dejarla».
7. **Galería como está construida, con «Acomodar» y sin texto por foto** (`galeria.txt = no`, `ELECCIONES-P5.md:135`): las páginas en la pista; el plano con las fotos de verdad y la elegida con marco tierra; al elegir o acomodar una foto **se guarda al momento** y sale el «Listo» con «Publicar» (estados `subiendo` → `listo` y `acomodar` → `acomodada` del dibujo). La descripción guardada de cada lugar no se toca (ya decidido, lista junta, «Ya decididas»). «Acomodar», en computadora con la columna, se pinta en la columna derecha, donde ya está la foto elegida (`p5-v2.js:183-186`; lista junta, duda 12); sin columna (celular), en la hoja de hoy encima de la de la foto.
8. **Publicar**: la propuesta. «N cambios por publicar», cada uno con «Regresar», que pregunta en una hoja; el botón «Publicar N cambios»; a la derecha en computadora (abajo en celular), «Lo que se ha publicado», cada publicación con «· N cambios» como el dibujo (lista junta, duda 11): el número se cuenta en el servidor al leer, comparando su copia con la de la publicación lista anterior, **sin migración** (5.7). Sin la nota de «Describir la foto» (la galería ya no tiene descripción).
9. **Permisos**: el nombre en pantalla pasa a «Permisos» (el antetítulo, la hoja y la cuenta de una persona); «dónde estás» lo da el registro de Ajustes (3.3/3.4). Las direcciones no cambian (`/panel/usuarios`).
10. **«Dónde estás», la ✕ y «LÜMA» en las hijas los pone el armazón** (3.4 a 3.6). Estas pantallas solo ponen su título; en celular, el antetítulo «Ajustes» (o «Permisos» en la cuenta de una persona) que en computadora ocupan las migas (`p3-linea.js:40-43`).
11. **Solicitudes** (`/panel/equipo/solicitudes/[id]`): el dibujo revisa una propuesta en una hoja encima de Equipo y solo trae un cambio de texto; la pantalla de hoy revisa varias partes y la foto. Se queda la pantalla de hoy con la ropa nueva (la piel del kit; la pista en sus partes ya la pone el paso 4) (lista junta, duda 8). Si el usuario la quiere en hoja, se dibuja antes con Fable, con foto y varias partes.
12. **Efectos** (D-47, «Efectos donde quepan»): cada pantalla entra al llegar (sube 8 px y aparece, 0,22-0,25 s, `p5-v2.css:224-244`); al apretar, la pieza se hunde (0,98; íconos 0,94; `p5-v2.css:276-278`); al pasar el ratón, la foto del plano se acerca a 1,05 (`p5-v2.css:281-282`) y el renglón que se toca se pinta (pieza del kit); la hoja sube con su velo (pieza del kit); el error se mece una vez (pieza del kit). Solo `transform` y `opacity`; con movimiento reducido, nada. **Una sola curva, la de la alumna** (técnica 8 de la lista junta): en clases, `ease-ui` (`--e-ui`); en código (Motion), `CURVA_UI` de `src/lib/curva.ts`. Ninguna tarea de esta parte escribe una curva a mano.
13. **Estados y errores en tierra** (lista junta, duda 14; `c-err`, `libre-c.css:118`, pinta en `--ti`): el error de guardar, de quitar, de una foto o de publicar va con la pieza `Notice tone="err"` de la 4.6 (ícono y letra en tierra, se mece una vez) dentro de su región `role="alert"`, nunca en `text-err`; lo que salió bien y lo que espera, con ícono tierra. El rojo (`text-irreversible`) queda solo en el botón de lo que no tiene vuelta («Quitar del equipo»).

#### Piezas del kit que usa esta parte

| Pieza | Dónde vive | De quién |
|---|---|---|
| `Pista` | `src/components/kit/pista.tsx` | paso 4 (mismas props que `Segmented`) |
| La tarjeta `Card` | `src/components/ui/card.tsx` | paso 4 (blanca, radio 24, `shadow-card`) |
| La hoja `Sheet` (sube en celular, cuadro al centro en computadora, círculo con ícono, D-33) | `src/components/kit/sheet.tsx` | paso 4 (4.7). El paso 4 no le da `icon` (al juntar: no existe hoy en `sheet.tsx` ni lo pone 4.7); **la suma la 5.1, paso 5** (el círculo con ícono de D-33) |
| `Button`, `Switch`, campos (`TextField`, `PhoneField`, `LimitedField`, `SELECT_CLASS`) | `src/components/ui/*`, `src/components/*` | paso 4 |
| El aviso «Listo» (tarjeta blanca arriba, baja al aparecer; `toast` de sonner con `action`) | `src/components/ui/sonner.tsx` | paso 4 (4.8) |
| Guardar al final de la pantalla y la pregunta al salir: `BotonGuardar({ cambios, guardando, apagado?, texto?, textoGuardando?, sinCambios?, form?, className? })`, `PreguntaAlSalir({ cambios, form? })` (en `BotonGuardar`, `form` es el `id` del formulario, para un botón fuera de él; en `PreguntaAlSalir`, su `ref`, para Ctrl S), `enfocarElError()` | `src/components/kit/guardar.tsx` | 4.8 (duda 6); lo usan Estudio (5.3) y la ficha y «Agregar al equipo» (5.5) en lugar de `useSaveBar` y `useUnsavedGuard`. Galería guarda al elegir y no la usa. `save-bar.tsx` no se borra en esta parte: lo borra la última tarea de la segunda mitad que deje sin usos `useSaveBar` |
| El aviso dentro de la pantalla, `Notice` (`tone="err"` para los errores, en tierra) | `src/components/kit/notice.tsx` | 4.6 (duda 14) |
| El renglón que se toca y se pinta al pasar el ratón, `RenglonLiga` | `src/components/kit/renglon-liga.tsx` | 3.3 (al juntar); se usa en la ficha para «Entra al panel como…» (5.5) |
| El arco con su ícono, `Arco` (`icon`, `enTarjeta`) | `src/components/kit/arco.tsx` | 4.6 (al juntar; antes lo creaba la 5.1) |
| `RenglonDato` (renglón con círculo de ícono, etiqueta, título, apoyo y acción), `RENGLONES`, `TITULO_TARJETA`, `LIGA` | `src/components/kit/renglon-dato.tsx` | 5.11 (al juntar: va en la tanda A del paso 5, antes de estas pantallas). Donde esta parte arma a mano el mismo renglón con círculo (`DatoFila` en 5.3, `IconoCirculo`/`CuentaFila` en 5.5, los renglones de Publicar en 5.7, la nota de 5.1) o el título de tarjeta (`text-xs … tracking-[.2em] … uppercase`), quien programa usa estas piezas si dan lo mismo que el dibujo; si no, deja la suya y lo anota en su informe (se unen en el paso 6) |
| `--hueso` / `bg-hueso` | `globals.css` | 3.1 (al juntar; antes lo creaba la 5.1) |
| «Dónde estás», la ✕, `useRegresar`, `migasDe` | `src/lib/panel/donde-estas.ts`, `src/components/shell/*` | paso 3 |

**Piezas que el esqueleto no nombra y esta parte necesita** (las crea 5.1): `ConLado` (la página con su columna de 404 px a la derecha, `libre-d.css:52-54`; también la usa Mi perfil en la 5.20; con `corte="bajo"` y `SiHayLado` para Galería, que elige columna u hoja por el ancho del contenedor), `Entra` (entrar al llegar: una envoltura de la clase `.rise` del 4.3, que corre `luma-entra` de la 3.1; no es otra animación), el antetítulo solo de celular en `PageHead` (`eyebrowPhoneOnly`), la prop `icon` de `Sheet` y el «Listo» con «Publicar» (`useListoPublicar`). **Al juntar** salieron de la 5.1: `Arco` (lo crea 4.6; lo usan también «sin acceso» y Avisos vacío por `EmptyState`) y el token `--hueso` (lo crea la 3.1).

#### Archivos

| Archivo | Qué hace | Tarea |
|---|---|---|
| `src/components/publish/listo-publicar.ts` (nuevo) | Texto y botón del «Listo» de lo que sale en la página (puro) | 5.1 |
| `src/components/publish/use-listo-publicar.ts` (nuevo) | El gancho que lo muestra | 5.1 |
| `src/components/kit/con-lado.tsx`, `entra.tsx` (nuevos) | Piezas que faltan (`arco.tsx` ya lo crea 4.6) | 5.1 |
| `src/components/kit/page-head.tsx` | Prop `eyebrowPhoneOnly` | 5.1 |
| `src/components/kit/sheet.tsx` | Prop `icon` (D-33) | 5.1 |
| `src/components/publish/unpublished-note.tsx` | Sin caja de color, con el texto del dibujo `iniciop` | 5.1 |
| `tests/listo-publicar.test.ts` (nuevo) | Prueba del «Listo» | 5.1 |
| `src/app/panel/usuarios/{users-view.tsx,[id]/member-editor.tsx,nueva/page.tsx,nueva/new-member-form.tsx}` | Permisos: nombre y ficha preelegida | 5.2 |
| `src/lib/accounts/ficha-inicial.ts` (nuevo), `tests/ficha-inicial.test.ts` (nuevo), `tests/donde-estas.test.ts` | Ficha preelegida y migas de Permisos | 5.2 |
| `src/app/panel/estudio/{studio-settings.tsx,use-studio-form.ts,studio-form-utils.ts,hours-card.tsx,page.tsx}` | Estudio por tarjetas y hojas | 5.3 |
| `src/app/panel/estudio/estudio-vista.ts` (nuevo), `tests/estudio-vista.test.ts` (nuevo), `tests/studio-form-utils.test.ts` | Lo que dice cada tarjeta | 5.3 |
| `src/components/web-preview/footer.tsx` (nuevo), `src/components/web-preview/contact.tsx` (exporta el ícono) | El pie de la web | 5.3 |
| `src/app/panel/equipo/{page.tsx,team-list.tsx,team-aside.tsx,add-member-sheet.tsx}`, `src/app/panel/equipo/solicitudes/[id]/*` | Equipo y solicitudes | 5.4 |
| `src/app/panel/equipo/{team-member-form.tsx,[id]/page.tsx,nueva/page.tsx}` | La ficha y «Agregar al equipo» | 5.5 |
| `src/lib/team/cuenta-ficha.ts` (nuevo), `tests/cuenta-ficha.test.ts` (nuevo) | El renglón de su cuenta (puro) | 5.5 |
| `src/lib/hooks/use-versioned-form.ts`, `tests/use-versioned-form.test.ts` | `message: null` = sin aviso (el «Listo» lo pone la ficha) | 5.5 |
| `src/app/panel/galeria/{page.tsx,gallery-editor.tsx}`, `src/components/photo-picker.tsx` (`changeText`; `enLinea` y `onRecortando` para «Acomodar» en la columna) | Galería | 5.6 |
| `src/components/publish/{publish-review.tsx,change-list.tsx,history-list.tsx,publish-states.tsx}` | Publicar | 5.7 |
| `src/lib/publish/area.ts` (nuevo), `tests/publish-area.test.ts` (nuevo) | De qué parte es cada cambio | 5.7 |
| `src/lib/publish/{history.ts,view-types.ts,messages.ts}`, `src/app/panel/publicar/actions.ts`, `tests/publish-history.test.ts` | «· N cambios» de cada publicación, contado al leer (sin migración) | 5.7 |
| `tests/e2e/{contenido,publicar,usuarios,accesibilidad,capturas-panel,publicar-coach,acomodar-ciclo,arrastre}.spec.ts`, `tests/e2e/helpers.ts`, `src/lib/messages.ts` | Pruebas de navegador, capturas y red de lo que cambian 5.1 a 5.7 | 5.8 |

#### Tareas

| Tarea | Qué | Depende de | Archivos |
|---|---|---|---|
| **5.1** | Piezas que faltan y el «Listo» con «Publicar» | 4.x unido | ver tabla de arriba |
| **5.2** | Permisos: moverlo y vestirlo; «Agregar persona» con la ficha preelegida | 5.1 | `usuarios/*`, `lib/accounts/ficha-inicial.ts`, 2 pruebas (`tests/ficha-inicial.test.ts` nueva y casos en `tests/donde-estas.test.ts`; `lib/panel/donde-estas.ts` solo si esos casos fallan) |
| **5.3** | Estudio (`estudio`) | 5.1; 4.8 (`BotonGuardar`, `PreguntaAlSalir`) | `estudio/*`, `web-preview/footer.tsx`, `web-preview/contact.tsx`, 2 pruebas |
| **5.4** | Equipo (`equipo`) y las solicitudes | 5.1 | `equipo/{page,team-list,team-aside,add-member-sheet}.tsx`, `equipo/solicitudes/[id]/*` |
| **5.5** | La ficha (`ficha`) y «Agregar al equipo» | 5.1; 4.8 (`BotonGuardar`, `PreguntaAlSalir`); 5.2 (para que «Invitar al panel» llegue con la ficha elegida y el nombre escrito) | `equipo/{team-member-form.tsx,[id]/page.tsx,nueva/page.tsx}`, `lib/team/cuenta-ficha.ts`, `lib/hooks/use-versioned-form.ts`, 2 pruebas |
| **5.6** | Galería (`galeria`) | 5.1 | `galeria/*`, `components/photo-picker.tsx` |
| **5.7** | Publicar (`publicar`), con «· N cambios» en lo publicado | 5.1 | `components/publish/{publish-review,change-list,history-list,publish-states}.tsx`, `lib/publish/{area,history,view-types,messages}.ts`, `app/panel/publicar/actions.ts`, 2 pruebas |
| **5.8** | Pruebas de navegador, capturas nuevas y red **de lo que cambian 5.1 a 5.7** | 5.2 a 5.7; 5.10 (al juntar: también toca `capturas-panel.spec.ts`). Va **antes** de la tanda D | `tests/e2e/{contenido,publicar,usuarios,accesibilidad,capturas-panel,publicar-coach,acomodar-ciclo,arrastre}.spec.ts`, `tests/e2e/helpers.ts`, `src/lib/messages.ts` |

**Qué pruebas de navegador cubre cada una** (para que la 5.8 y la 5.22 no se pisen):
- **5.8** (con A a C en la rama): en `contenido.spec.ts`, los `describe` «Datos del estudio», «Equipo», «Equipo: lista y orden», «Acomodar la foto», «Galería», «Ficha de una coach», «Usuarios», «Barra de guardar» (va en `/panel/estudio`, que ya no tiene barra: se quita; lo escrito vive en la hoja y «No, dejarlo así» lo regresa, prueba nueva de la 5.8) y, de «Descartar y Deshacer», el de la dueña (la ficha); `publicar.spec.ts`; `usuarios.spec.ts` (Permisos); `accesibilidad.spec.ts` en `/panel/estudio`, `/panel/equipo`, la ficha, `/panel/galeria`, `/panel/publicar` y `/panel/usuarios`; `publicar-coach.spec.ts`; `acomodar-ciclo.spec.ts`; `arrastre.spec.ts` (la hoja de Estudio); `capturas-panel.spec.ts` (Estudio, Equipo, la ficha, Galería, Publicar, Permisos, la hoja a 390 de la 4.11 y las capturas nuevas de la 5.8); `helpers.ts` (`ensureGalleryDescribed` se va). Su corrida completa cierra en verde porque D a G todavía no están.
- **5.22** (después de D a G): lo que rompen la campana, «Más», Avisos, «Ver como», Cuenta, Mi perfil y el buscador: `avisos.spec.ts`, `cuenta.spec.ts`, `inicio.spec.ts`, `solicitudes.flujo.ts` y, en `contenido.spec.ts`, «Ver como», «con la coach», «Buscador» y «Descartar y Deshacer» con la coach (Mi perfil); en `publicar.spec.ts` y `usuarios.spec.ts`, solo lo que cambie por el armazón o el buscador de la 5b. Si la 5.22 encuentra rota una prueba de la lista de la 5.8, es una falla de D a G, no un pendiente de la 5.8.

(No hay 5.9: al juntar se vio que es un hueco de numeración, no una tarea perdida; la 5b empieza en 5.10. Se deja así para no descuadrar las dudas, que citan los números.)

#### Tandas

Hasta 3 agentes de código a la vez, una tarea cada uno, sin tocar el mismo archivo; cada tarea con su revisión aparte. **La comprobación visual de cada tarea usa el navegador y el contenedor: va en fila**, aunque el código se haya escrito a la vez.

**Al juntar, las tandas del paso 5 son una sola lista para las dos mitades** (la manda el plan, sección «Tandas»): A 5.1, 5.10 y 5.11 · B 5.2, 5.3 y 5.6 · C 5.4, 5.5 y 5.7 · C2 5.8 sola, en fila · D a G las de la 5b · H 5.22, en fila. Así cada tarea de navegador cierra en verde (antes la 5.8 iba después de D a G y su corrida completa no podía pasar: lo que rompen D a G lo arregla la 5.22):

- **Tanda A:** 5.1 (las demás de esta mitad la usan); junto a ella van 5.10 y 5.11 de la 5b, que no tocan sus archivos.
- **Tanda B:** 5.2, 5.3 y 5.6 (usuarios / estudio + web-preview / galería + photo-picker: sin archivos en común).
- **Tanda C:** 5.4, 5.5 y 5.7 (equipo lista + solicitudes / la ficha / publish, con `lib/publish/{history,view-types,messages}.ts` y `publicar/actions.ts` para el «· N cambios»: sin archivos en común; 5.4 y 5.5 están en la misma carpeta pero no comparten archivo). La 5.6 de la tanda B toca `photo-picker.tsx` (`changeText`, `enLinea`), que la ficha de la 5.5 usa sin cambiarlo.
- **Tanda C2: 5.8** (navegador, en fila) va justo después de la C y **antes de unir la D**; la 5.22 va al final, después de la G. Las dos tocan `contenido`, `publicar` y `usuarios.spec.ts`, cada una lo suyo (lista en «Tareas»).
- Después: la comparación de Fable (medium) de las seis pantallas contra el dibujo, sus arreglos, y seguir con lo que diga el plan.

#### Cómo se cierra cada tarea de pantalla (la comprobación visual del esqueleto, concreta)

1. Capturas del dibujo de su pantalla (los ids y estados van en cada tarea): `DIB <id> …`.
2. Capturas de la app: `P red panel` (deja `fidelidad/panel/{390,1024,1280,1440}/<nombre>.png`; 1024 sale con el menú abierto, que es como nace). Se miran junto a las del dibujo; los valores salen del CSS citado en la tarea (en la app, en `rem`: px / 16).
3. 768: con el servidor de pruebas levantado en segundo plano (`E2E_PORT=3109 P e2e:server`, después de una corrida que dejó `tests/e2e/.auth/duena.json`): `P exec playwright screenshot --load-storage=tests/e2e/.auth/duena.json --viewport-size=768,1024 --full-page http://localhost:3109/<ruta> fidelidad/5a/768-<nombre>.png`. Sin desbordes ni cortes; si no cabe, se quita primero lo secundario. Esa captura es solo la pantalla al llegar; en el mismo servidor, en el navegador y a 768, se miran también sus estados: la hoja abierta (Estudio, la ficha, Publicar), la foto elegida (Galería) y el error de guardar. Y, de `DESIGN_RULES.md` §11, en cada pantalla:
   - **zoom al 200 %** a 1280 (equivale a 640): nada cortado ni encimado, y se puede llegar a todo;
   - **recorrido con teclado** de arriba abajo: el orden sigue lo que se ve, el foco siempre se ve, las hojas atrapan el foco y lo devuelven al cerrarse;
   - **datos largos**: un correo y una calle largos en las tarjetas de Estudio y en el pie de la vista previa, un nombre largo en la ficha (título y «¿Quitar a … del equipo?») y en «Por revisar», y el título de un cambio largo en Publicar. Se parten o se cortan con «…», nunca se salen.
4. Se cuenta el texto de apoyo con la tabla «Conteo D-54» de la tarea y se dicen los efectos (decisión 12).
5. La red del panel cambia a propósito en estas pantallas: se le enseña al usuario qué capturas cambian y por qué; la base nueva **solo con su OK** (`P red panel --base --forzar`, en 5.8). `P red alumna` debe dar 0 cambios.

---

##### Task 5.1: Piezas que faltan y el «Listo» con «Publicar»

**Depende de:** pasos 3 y 4 unidos.

**Files:**
- Create: `src/components/publish/listo-publicar.ts`, `src/components/publish/use-listo-publicar.ts`, `src/components/kit/con-lado.tsx`, `src/components/kit/entra.tsx`, `tests/listo-publicar.test.ts`
- Modify: `src/components/kit/page-head.tsx`, `src/components/kit/sheet.tsx` (prop `icon`), `src/components/publish/unpublished-note.tsx`

(Al juntar: `--hueso` ya lo pone la 3.1 y `Arco` lo crea 4.6; esta tarea ya no toca `globals.css` ni `tests/tokens.test.ts`.)

- [ ] **Paso 1: la prueba que falla** (`tests/listo-publicar.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { GERENCIA_PUBLICA, SALE_AL_PUBLICAR, listoPublicar } from '@/components/publish/listo-publicar';

describe('listoPublicar', () => {
  it('a quien publica le dice que sale al publicar y le ofrece Publicar', () => {
    expect(listoPublicar('Listo.', true)).toEqual({
      mensaje: `Listo. ${SALE_AL_PUBLICAR}`,
      accion: { label: 'Publicar', href: '/panel/publicar' },
    });
    expect(SALE_AL_PUBLICAR).toBe('Sale en tu página cuando publiques.');
  });
  it('a quien no publica no le ofrece el botón y le dice quién lo publica', () => {
    expect(listoPublicar('Listo. Cambiaste la foto de «Cierre».', false)).toEqual({
      mensaje: `Listo. Cambiaste la foto de «Cierre». ${GERENCIA_PUBLICA}`,
      accion: null,
    });
  });
  it('no deja espacios dobles', () => {
    expect(listoPublicar('  Listo.  ', true).mensaje).toBe(`Listo. ${SALE_AL_PUBLICAR}`);
  });
});
```

- [ ] **Paso 2: correrla y ver que falla**

Run: `P test tests/listo-publicar.test.ts`
Expected: FAIL («Failed to resolve import "@/components/publish/listo-publicar"»).

- [ ] **Paso 3: el código** (`src/components/publish/listo-publicar.ts`)

```ts
/** El «Listo» de lo que sale en la página (spec del panel, parte 1, §5; dibujo `tPub`, p5-linea.js:69). */
export const SALE_AL_PUBLICAR = 'Sale en tu página cuando publiques.';
/** Quien guarda sin poder publicar: el texto que ya usa el panel (savedWaitText). */
export const GERENCIA_PUBLICA = 'Gerencia lo revisa y lo publica en tu página.';

export type ListoPublicar = { mensaje: string; accion: { label: 'Publicar'; href: '/panel/publicar' } | null };

/** `texto`: lo que pasó («Listo.», «Listo. Cambiaste la foto de «Cierre».»). Sin permiso de publicar no hay botón (spec §3). */
export function listoPublicar(texto: string, puedePublicar: boolean): ListoPublicar {
  const t = texto.trim();
  return puedePublicar
    ? { mensaje: `${t} ${SALE_AL_PUBLICAR}`, accion: { label: 'Publicar', href: '/panel/publicar' } }
    : { mensaje: `${t} ${GERENCIA_PUBLICA}`, accion: null };
}
```

`src/components/publish/use-listo-publicar.ts`:

```ts
'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { UNDO_MS } from '@/components/kit/undo-toast';
import { listoPublicar } from './listo-publicar';
import { usePublish } from './publish-provider';

/** Muestra el «Listo» (pieza común del paso 4) con «Publicar» a quien puede publicar. Dura lo que el aviso con «Deshacer» (`UNDO_MS`, 7 s): con teclado hay que alcanzar el botón. En «Ver como» nada se guarda: no se llama. */
export function useListoPublicar() {
  const router = useRouter();
  const { view } = usePublish();
  const puede = view.canPublish && !view.readOnly;
  return useCallback(
    (texto = 'Listo.') => {
      const l = listoPublicar(texto, puede);
      const accion = l.accion;
      toast.success(l.mensaje, accion ? { duration: UNDO_MS, action: { label: accion.label, onClick: () => router.push(accion.href) } } : undefined);
    },
    [router, puede],
  );
}
```

- [ ] **Paso 4: correrla y ver que pasa**

Run: `P test tests/listo-publicar.test.ts`
Expected: PASS (3).

- [ ] **Paso 5: la hoja con su ícono (D-33).** (Al juntar: este paso era el token `--hueso`, que ya pone la 3.1; la prop `icon` de `Sheet` no existe hoy ni la pone 4.7, y la usan 5.3, 5.6 y 5.7.) Valores: `b1em` (`p1-linea.js:23, 32-34`; `p1-linea.css:13-17`): círculo de 56 blanco con sombra de tarjeta, ícono de 26 en tierra con trazo 1.6, 12 hasta el título (16 de la hoja menos 4); con ícono, el título (y la línea de abajo) van al centro. En `src/components/kit/sheet.tsx` (el de 4.7):
  - suma a las props `icon?: React.ReactNode` (documentarla: «El ícono en su círculo arriba del título, D-33; con ícono el título va al centro»);
  - en la cabecera, si hay `icon`: antes del `<div className="min-w-0 flex-1 pt-1.5">` un `<span aria-hidden className="size-11 shrink-0" />` (equilibra la ✕ para que el centro sea el centro), ese `div` suma `flex flex-col items-center text-center`, y dentro, antes del antetítulo:

```tsx
{icon ? (
  <span aria-hidden className="mb-3 grid size-14 place-items-center rounded-full bg-surface text-em shadow-card [&_svg]:size-[1.625rem] [&_svg]:stroke-[1.6]">
    {icon}
  </span>
) : null}
```

  Sin `icon`, la hoja queda como la dejó 4.7. Comprobar con `P exec tsc --noEmit -p .` (los ocho usos de hoy no pasan `icon`).

- [ ] **Paso 6: `ConLado`** (`src/components/kit/con-lado.tsx`). Valores: `libre-d.css:52-54` (columna de 404 px = 25.25rem, línea fina a la izquierda, 32 px = 2rem de aire, 18 px = 1.125rem entre piezas). Se arma con *container query*: con el corte por omisión (`ancho`, 56rem), a 1024 con el menú abierto no cabe la columna (D-46) y lo de la derecha va abajo o se quita. Galería usa el corte `bajo` (43rem): su columna es el editor, no algo secundario, y el dibujo la deja a 1024 con el menú abierto (`p5-v2.css:164-165`). Lo que no se decide con CSS (abrir la foto en la columna o en una hoja) se decide **con el mismo corte, medido sobre el contenedor** (`useHayLado`, `SiHayLado`), nunca con `useDesktop`: así nunca queda un ancho en que ni la hoja ni la columna se pintan. Contenedor sin relleno propio (se mide su `clientWidth`).

```tsx
'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Dónde se parte en dos columnas, en rem (el rem crece con la letra de Mi cuenta, globals.css:100-101).
 * `ancho`: 56rem (por omisión). `bajo`: 43rem; a 1024 con el menú abierto y letra normal el contenedor mide
 * 1024 − 232 − 80 = 712 px y la columna se queda; con «grande» o «más grande» no cabe y lo de la derecha se va.
 * Las clases van escritas enteras: Tailwind no arma nombres de clase en tiempo de ejecución.
 */
const CORTES = {
  ancho: {
    rem: 56,
    rejilla: '@min-[56rem]:grid @min-[56rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[56rem]:items-start @min-[56rem]:gap-0',
    izquierda: '@min-[56rem]:pr-8',
    lado: '@min-[56rem]:sticky @min-[56rem]:top-6 @min-[56rem]:border-l @min-[56rem]:border-line @min-[56rem]:pl-8',
    arriba: 'order-first @min-[56rem]:order-none',
    no: 'hidden @min-[56rem]:flex',
  },
  bajo: {
    rem: 43,
    rejilla: '@min-[43rem]:grid @min-[43rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[43rem]:items-start @min-[43rem]:gap-0',
    izquierda: '@min-[43rem]:pr-8',
    lado: '@min-[43rem]:sticky @min-[43rem]:top-6 @min-[43rem]:border-l @min-[43rem]:border-line @min-[43rem]:pl-8',
    arriba: 'order-first @min-[43rem]:order-none',
    no: 'hidden @min-[43rem]:flex',
  },
} as const;

type Props = {
  children: React.ReactNode;
  lado: React.ReactNode;
  /** Nombre de la columna para el lector de pantalla. */
  ladoLabel?: string;
  /** Sin lugar para dos columnas: abajo (por omisión), arriba o no se muestra (lo secundario se quita primero, DESIGN_RULES §6). */
  enAngosto?: 'abajo' | 'arriba' | 'no';
  /** Dónde se parte (ver `CORTES`). `bajo` solo donde la columna es lo principal (Galería). */
  corte?: keyof typeof CORTES;
  className?: string;
};

/** ¿Se ve la columna? `null` antes de medir (el primer pintado). */
const HayLado = createContext<boolean | null>(null);

/** Lo de adentro de `ConLado` que no se decide con CSS (columna u hoja): el mismo corte que la rejilla. */
export function useHayLado() {
  return useContext(HayLado);
}

/** Pinta `children` solo si la columna se ve (`hay`) o solo si no se ve (`hay={false}`); antes de medir, nada. */
export function SiHayLado({ hay, children }: { hay: boolean; children: React.ReactNode }) {
  return useHayLado() === hay ? children : null;
}

/** La página con su columna a la derecha en computadora (dibujo `d-con`, libre-d.css:52-54). Las piezas de adentro pueden usar `@min-[56rem]:` (o `@min-[43rem]:` con `corte="bajo"`) del mismo contenedor. */
export function ConLado({ children, lado, ladoLabel, enAngosto = 'abajo', corte = 'ancho', className }: Props) {
  const c = CORTES[corte];
  const ref = useRef<HTMLDivElement>(null);
  const [hay, setHay] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setHay(el.clientWidth >= c.rem * parseFloat(getComputedStyle(document.documentElement).fontSize));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    // Cambiar la letra mueve el corte sin cambiar el ancho: también se vuelve a medir.
    const mo = new MutationObserver(medir);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-letra'] });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [c.rem]);
  return (
    <HayLado.Provider value={hay}>
      <div ref={ref} className={cn('@container', className)}>
        <div className={cn('flex flex-col gap-4', c.rejilla)}>
          <div className={cn('flex min-w-0 flex-col gap-4', c.izquierda)}>{children}</div>
          <aside aria-label={ladoLabel} className={cn('flex min-w-0 flex-col gap-[1.125rem]', c.lado, enAngosto === 'arriba' && c.arriba, enAngosto === 'no' && c.no)}>
            {lado}
          </aside>
        </div>
      </div>
    </HayLado.Provider>
  );
}
```

Con `corte` sin pasar, `ConLado` pinta lo mismo que antes (Estudio, Equipo, la ficha, Publicar y Mi perfil no cambian).

- [ ] **Paso 7: `Entra`** (`src/components/kit/entra.tsx`). Al juntar: la entrada es una sola en todo el plan, la clase `.rise` del 4.3 (corre `luma-entra` de la 3.1: 8 px, 0,25 s, 50 ms entre piezas con `--i`, `p5-v2.css:224-244`; con movimiento reducido, nada). `Entra` solo la pone en un `div`, para las pantallas que la quieren como pieza:

```tsx
import { cn } from '@/lib/utils';

/** Lo que entra al llegar a la vista (D-47): la clase `.rise` (4.3). `i`: su lugar, para entrar un poco después (hasta 4). */
export function Entra({ i = 0, className, children }: { i?: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rise', className)} style={{ '--i': Math.min(i, 4) } as React.CSSProperties}>
      {children}
    </div>
  );
}
```

- [ ] **Paso 8: `Arco`.** Al juntar se adelantó a la 4.6 (`src/components/kit/arco.tsx`, misma firma: `Arco({ icon, enTarjeta?, className? })`). Este paso se salta; 5.6 y 5.7 la importan de `@/components/kit/arco`.

- [ ] **Paso 9: antetítulo solo en celular.** En `src/components/kit/page-head.tsx`, agregar la prop `eyebrowPhoneOnly?: boolean` (documentarla: «En computadora las migas del armazón dicen dónde estás (D-55): el antetítulo solo va en celular, como `Ajustes` arriba del título en el dibujo, p3-linea.js:42») y, en el `<p>` del antetítulo, sumar `eyebrowPhoneOnly && 'lg:hidden'` a su `cn(...)`. En el `h1`, que lleva `mt-2.5` cuando hay `eyebrow`, sumar `eyebrowPhoneOnly && 'lg:mt-0'` a su `cn(...)`: con el antetítulo escondido en computadora no quedan 10 px de más entre las migas y el título.

- [ ] **Paso 10: la nota de quien no publica, sin caja.** `src/components/publish/unpublished-note.tsx` (regla «Sin cajas de color», 2026-11-26; texto del dibujo `iniciop`, `p5-cuentas.js:170`): un renglón con el ícono de globo en círculo, «Hay N cambios por publicar» (`N === 1` → «Hay 1 cambio por publicar») y debajo «Los publica Gerencia». Reemplazar el `return` por:

```tsx
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <Globe className="size-5 text-em" />
      </span>
      <span className="flex min-w-0 flex-col">
        <b className="font-medium">{count === 1 ? 'Hay 1 cambio por publicar' : `Hay ${count} cambios por publicar`}</b>
        <span className="text-[0.875rem] text-muted-ink">Los publica Gerencia</span>
      </span>
    </div>
  );
```

(importar `Globe` de `lucide-react` en lugar de `Lock`; quitar los `import` de `countText` y `savedWaitText` si quedan sin uso).

- [ ] **Paso 11: comprobar**

Run: `P exec tsc --noEmit -p .` · `P lint` · `P test`
Expected: sin errores; las pruebas pasan.

- [ ] **Paso 12: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/components/publish/listo-publicar.ts src/components/publish/use-listo-publicar.ts src/components/kit/con-lado.tsx src/components/kit/entra.tsx src/components/kit/page-head.tsx src/components/kit/sheet.tsx src/components/publish/unpublished-note.tsx tests/listo-publicar.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.1: el «Listo» con Publicar, la página con su columna, entrar al llegar y la hoja con su ícono"
```

---

##### Task 5.2: Permisos — moverlo y vestirlo; «Agregar persona» con la ficha preelegida

**Depende de:** 5.1 (y 3.3/3.4: el renglón Permisos del registro y `migasDe`).

**Files:**
- Create: `src/lib/accounts/ficha-inicial.ts`, `tests/ficha-inicial.test.ts`
- Modify: `src/app/panel/usuarios/users-view.tsx:63-66,190`, `src/app/panel/usuarios/[id]/member-editor.tsx:325`, `src/app/panel/usuarios/nueva/page.tsx`, `src/app/panel/usuarios/nueva/new-member-form.tsx:24,30-60`, `tests/donde-estas.test.ts` y, solo si el paso 7 falla, `src/lib/panel/donde-estas.ts`

- [ ] **Paso 1: la prueba que falla** (`tests/ficha-inicial.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { fichaInicial } from '@/lib/accounts/ficha-inicial';

const opciones = [
  { id: '7d2f5a1e-0000-4000-8000-000000000001', name: 'Mary Tere' },
  { id: '7d2f5a1e-0000-4000-8000-000000000002', name: 'Vero' },
];

const nada = { teamMemberId: '', nombre: '' };

describe('fichaInicial', () => {
  it('elige la ficha que viene en la dirección si se puede ligar, con su nombre ya escrito', () => {
    expect(fichaInicial('7d2f5a1e-0000-4000-8000-000000000002', opciones)).toEqual({ teamMemberId: '7d2f5a1e-0000-4000-8000-000000000002', nombre: 'Vero' });
  });
  it('sin ficha, con una que ya tiene cuenta o con algo raro, no elige ninguna ni escribe nombre', () => {
    expect(fichaInicial(undefined, opciones)).toEqual(nada);
    expect(fichaInicial('7d2f5a1e-0000-4000-8000-000000000009', opciones)).toEqual(nada);
    expect(fichaInicial(['a', 'b'], opciones)).toEqual(nada);
  });
});
```

- [ ] **Paso 2:** `P test tests/ficha-inicial.test.ts` → FAIL (no existe el módulo).

- [ ] **Paso 3: el código** (`src/lib/accounts/ficha-inicial.ts`)

```ts
/**
 * «Invitar al panel» desde la ficha del equipo llega con `?ficha=<id>`: se elige sola si esa ficha todavía no tiene
 * cuenta, y su nombre llega ya escrito (lista junta, duda 9). Si no, nada elegido y el nombre vacío.
 */
export function fichaInicial(param: string | string[] | undefined, opciones: readonly { id: string; name: string }[]): { teamMemberId: string; nombre: string } {
  const o = typeof param === 'string' ? opciones.find((x) => x.id === param) : undefined;
  return o ? { teamMemberId: o.id, nombre: o.name } : { teamMemberId: '', nombre: '' };
}
```

- [ ] **Paso 4:** `P test tests/ficha-inicial.test.ts` → PASS.

- [ ] **Paso 5: la ficha llega elegida y el nombre escrito.** En `new-member-form.tsx`: `export type NewMemberData = { templates: …; teamOptions: TeamOption[]; inicial?: { teamMemberId: string; nombre: string } };`, recibir `inicial` en `NewMemberForm` y cambiar `useState('')` del `teamMemberId` por `useState(inicial?.teamMemberId ?? '')` y el del `name` por `useState(inicial?.nombre ?? '')`. Lo que llegó escrito no cuenta como cambio: `dirty` pasa a `!pending && (name.trim() !== (inicial?.nombre ?? '') || email.trim() !== '')` (si no, salir sin tocar nada preguntaría). Si llega una ficha, el puesto por omisión debe tener ficha: dejar `useState<RoleKey>('coach')` (Coach está en `ROLES_WITH_CARD`). En `nueva/page.tsx`:

```tsx
export default async function NuevaPersonaPage({ searchParams }: { searchParams: Promise<{ ficha?: string | string[] }> }) {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [templates, teamOptions, { ficha }] = await Promise.all([getAllRoleTemplates(db), listLinkableTeamMembers(db), searchParams]);
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <PageHead eyebrow="Permisos" eyebrowPhoneOnly title="Agregar" highlight="persona" />
      <section className="rounded-card bg-surface p-5 shadow-card md:p-6">
        <NewMemberPage templates={templates} teamOptions={teamOptions} inicial={fichaInicial(ficha, teamOptions)} />
      </section>
    </div>
  );
}
```

- [ ] **Paso 6: el nombre «Permisos».** `users-view.tsx`: el `PageHead` pasa de `eyebrow="Accesos"` a `eyebrow="Ajustes" eyebrowPhoneOnly` (el título «Quién entra al panel» se queda, como en `p5-cuentas.js:219`); la hoja de agregar pasa de `eyebrow="Usuarios"` a `eyebrow="Permisos"`. `member-editor.tsx:325`: `eyebrow="Permisos" eyebrowPhoneOnly`. Nada más cambia: el filtro ya va en `Pista` (paso 4) y las hojas y tarjetas ya llevan la piel del kit.

- [ ] **Paso 7: las migas.** En `tests/donde-estas.test.ts` (de 3.4) agregar:

```ts
  it('Permisos vive en Ajustes aunque su dirección siga siendo /panel/usuarios', () => {
    expect(migasDe('/panel/usuarios').map((m) => m.etiqueta)).toEqual(['Ajustes', 'Permisos']);
    expect(migasDe('/panel/usuarios/abc', 'Dani').map((m) => m.etiqueta)).toEqual(['Ajustes', 'Permisos', 'Dani']);
    expect(migasDe('/panel/usuarios/nueva').map((m) => m.etiqueta)).toEqual(['Ajustes', 'Permisos', 'Agregar persona']);
  });
```

`P test tests/donde-estas.test.ts`. Si pasa, 3.4 ya lo resolvía. Si falla, la falla es de `migasDe` o de `NOMBRES_DE_HIJAS` (así se llama desde la 3.4): corregirlo en `src/lib/panel/donde-estas.ts` (el nombre genérico de `nueva` es «Agregar persona», `breadcrumbs.tsx:45` de hoy) y volver a correr.

- [ ] **Paso 8: el buscador.** `grep -n "Usuarios" src/components/shell/nav-items.ts src/components/shell/command-palette.tsx`. Si el buscador todavía ofrece «Usuarios», **no se toca aquí**: es de la 5b (`buscador-pc`, spec §5: «Permisos en vez de Usuarios»); anotarlo en la revisión de la tarea.

- [ ] **Paso 9: comprobación visual (en fila).** Dibujo: no aplica (`perm` es el rediseño del plan de Ajustes); se compara con la captura de hoy: `fidelidad/base/panel/<ancho>/usuarios*.png` contra `P red panel`. Debe verse igual salvo el antetítulo, las migas «Ajustes › Permisos» en computadora, la ✕ y «LÜMA» en celular (armazón) y la piel del kit. 390, 1024 (menú abierto), 1280, 1440 y 768: sin cortes. Conteo D-54: nada nuevo (la pantalla no cambia de texto). Efectos: los del kit.

- [ ] **Paso 10:** `P exec tsc --noEmit -p .` · `P lint` · `P test` → sin errores.

- [ ] **Paso 11: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/accounts/ficha-inicial.ts tests/ficha-inicial.test.ts tests/donde-estas.test.ts src/app/panel/usuarios
# solo si el paso 7 arregló «dónde estás»:
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/donde-estas.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.2: Usuarios se llama Permisos y vive en Ajustes; Agregar persona llega con la ficha elegida"
```

---

##### Task 5.3: Estudio (`estudio`)

**Depende de:** 5.1.

**Files:**
- Create: `src/app/panel/estudio/estudio-vista.ts`, `tests/estudio-vista.test.ts`, `src/components/web-preview/footer.tsx`
- Modify: `src/app/panel/estudio/studio-settings.tsx` (se reescribe), `src/app/panel/estudio/use-studio-form.ts` (suma `revert`), `src/app/panel/estudio/studio-form-utils.ts` (suma `withSavedGroups`), `src/app/panel/estudio/hours-card.tsx` (pasa a `HoursEditor`), `src/components/web-preview/contact.tsx` (exporta `ICON_PATHS`), `tests/studio-form-utils.test.ts`

**Dibujo:** `p5-linea.js:93-122` (tarjetas `ES5`, hojas `estForma`), `p5-v2.js:111-123` (la vista previa); valores: tarjeta `p3-linea.css:41-49` (relleno 8 20 / 10 24 en computadora; renglón 64 alto, 12 de separación, línea fina entre renglones), cabeza de tarjeta `p5-linea.css:47-48` (44 alto), dato `p5-linea.css:41-42` (etiqueta 13, valor 16), ícono en círculo `libre-d.css:20` (40, marfil, línea fina), el pie `p5-v2.css:89-104,147-149`, la cabecera de la vista previa `p5-linea.css:303-304`.

- [ ] **Paso 1: la prueba que falla** (`tests/estudio-vista.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { datosDe, instagramDe } from '@/app/panel/estudio/estudio-vista';
import type { Values } from '@/app/panel/estudio/studio-form-utils';
import { SEED_SETTINGS } from '@/lib/content/seed-data';

const base = (): Values => structuredClone(SEED_SETTINGS) as Values;

describe('instagramDe', () => {
  it('saca el usuario del enlace', () => {
    expect(instagramDe('https://instagram.com/lumapilates.cun')).toBe('@lumapilates.cun');
    expect(instagramDe('https://www.instagram.com/lumapilates.cun/')).toBe('@lumapilates.cun');
  });
  it('vacío no dice nada; algo que no es de Instagram se enseña tal cual', () => {
    expect(instagramDe('  ')).toBe('');
    expect(instagramDe('lumapilates')).toBe('lumapilates');
  });
});

describe('datosDe', () => {
  it('Contacto: con el mismo número, el WhatsApp dice «El mismo número»; sin correo, no hay renglón', () => {
    const v = base();
    v.contacto = { telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: '' };
    expect(datosDe('contacto', v)).toEqual([
      { icono: 'telefono', etiqueta: 'Teléfono', valor: '+52 998 407 8307' },
      { icono: 'whatsapp', etiqueta: 'WhatsApp', valor: 'El mismo número' },
    ]);
  });
  it('Dirección: la ciudad lleva el código postal y el estado; «Cómo llegar» solo con enlace', () => {
    const v = base();
    v.direccion = { ...v.direccion, direccion: 'Av. Las Torres', cp: '77535', ciudad: 'Cancún', estado: 'Quintana Roo', enlaceMapa: '' };
    expect(datosDe('direccion', v)).toEqual([
      { icono: 'calle', etiqueta: 'Calle y local', valor: 'Av. Las Torres' },
      { icono: 'ciudad', etiqueta: 'Ciudad', valor: '77535 Cancún, Quintana Roo' },
    ]);
    v.direccion.enlaceMapa = 'https://maps.app.goo.gl/x';
    expect(datosDe('direccion', v).at(-1)).toEqual({ icono: 'mapa', etiqueta: 'Cómo llegar', valor: 'Enlace de Google Maps' });
  });
  it('Horario: un renglón por grupo de días; «Cerrado» con su ícono', () => {
    const v = base();
    v.horario = { ...v.horario, renglones: [{ dias: 'Lunes a Sábado', horas: '6 a 11 AM · 5 a 10 PM' }, { dias: 'Domingo', horas: 'Cerrado' }] } as Values['horario'];
    expect(datosDe('horario', v).map((d) => [d.icono, d.etiqueta, d.valor])).toEqual([
      ['horario', 'Lunes a Sábado', '6 a 11 AM · 5 a 10 PM'],
      ['cerrado', 'Domingo', 'Cerrado'],
    ]);
  });
  it('Redes: el usuario de Instagram; sin Instagram, nada', () => {
    const v = base();
    v.redes = { instagram: 'https://instagram.com/lumapilates.cun' };
    expect(datosDe('redes', v)).toEqual([{ icono: 'instagram', etiqueta: 'Instagram', valor: '@lumapilates.cun' }]);
    v.redes = { instagram: '' };
    expect(datosDe('redes', v)).toEqual([]);
  });
});
```

Y en `tests/studio-form-utils.test.ts`:

```ts
describe('withSavedGroups', () => {
  it('regresa a lo guardado solo los grupos de la hoja que se cerró', () => {
    const saved = base();
    const now = { ...base(), contacto: { ...saved.contacto, correo: 'otro@correo.mx' }, redes: { instagram: 'https://instagram.com/otra' } };
    const next = withSavedGroups(now, saved, ['contacto']);
    expect(next.contacto).toEqual(saved.contacto);
    expect(next.redes).toEqual({ instagram: 'https://instagram.com/otra' });
  });
});
```

(sumar `withSavedGroups` al `import` de arriba).

- [ ] **Paso 2:** `P test tests/estudio-vista.test.ts tests/studio-form-utils.test.ts` → FAIL (faltan `estudio-vista` y `withSavedGroups`).

- [ ] **Paso 3: el código.** En `studio-form-utils.ts`:

```ts
/** Cerrar una hoja de Estudio sin guardar: sus grupos vuelven a lo guardado; lo demás se queda como está. */
export function withSavedGroups(values: Values, saved: Values, keys: readonly SettingKey[]): Values {
  const next = { ...values };
  for (const k of keys) (next as Record<SettingKey, unknown>)[k] = saved[k];
  return next;
}
```

`src/app/panel/estudio/estudio-vista.ts`:

```ts
import { digitsOf, whatsappDisplay } from '@/lib/phone';
import { panelTime } from '@/lib/settings/hours';
import type { Values } from './studio-form-utils';

export type TarjetaId = 'contacto' | 'direccion' | 'horario' | 'redes';
export type IconoDato = 'telefono' | 'whatsapp' | 'correo' | 'calle' | 'ciudad' | 'mapa' | 'horario' | 'cerrado' | 'instagram';
export type Dato = { icono: IconoDato; etiqueta: string; valor: string };

/** «https://instagram.com/lumapilates.cun» → «@lumapilates.cun» (dibujo, p5-linea.js:98). */
export function instagramDe(url: string): string {
  const t = url.trim();
  if (!t) return '';
  const m = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(t);
  return m ? `@${m[1]}` : t;
}

/** Lo que dice cada tarjeta de Estudio, ya guardado (dibujo ES5, p5-linea.js:94-98). */
export function datosDe(tarjeta: TarjetaId, v: Values): Dato[] {
  if (tarjeta === 'contacto') {
    const mismo = digitsOf(v.contacto.telefono) === v.contacto.whatsapp;
    const datos: Dato[] = [
      { icono: 'telefono', etiqueta: 'Teléfono', valor: v.contacto.telefono },
      { icono: 'whatsapp', etiqueta: 'WhatsApp', valor: mismo ? 'El mismo número' : whatsappDisplay(v.contacto.whatsapp) },
    ];
    if (v.contacto.correo.trim()) datos.push({ icono: 'correo', etiqueta: 'Correo', valor: v.contacto.correo.trim() });
    return datos;
  }
  if (tarjeta === 'direccion') {
    const d = v.direccion;
    const ciudad = [d.cp.trim(), d.ciudad.trim()].filter(Boolean).join(' ') + (d.estado.trim() ? `, ${d.estado.trim()}` : '');
    const datos: Dato[] = [
      { icono: 'calle', etiqueta: 'Calle y local', valor: d.direccion.trim() },
      { icono: 'ciudad', etiqueta: 'Ciudad', valor: ciudad },
    ];
    if (d.enlaceMapa.trim()) datos.push({ icono: 'mapa', etiqueta: 'Cómo llegar', valor: 'Enlace de Google Maps' });
    return datos;
  }
  if (tarjeta === 'horario') {
    return v.horario.renglones
      .filter((r) => r.dias.trim() || r.horas.trim())
      .map((r) => {
        const valor = r.turnos?.length ? r.turnos.map(([a, b]) => `${panelTime(a)} a ${panelTime(b)}`).join(' · ') : r.horas;
        return { icono: /cerrad/i.test(valor) ? 'cerrado' : 'horario', etiqueta: r.dias, valor };
      });
  }
  const ig = instagramDe(v.redes.instagram);
  return ig ? [{ icono: 'instagram', etiqueta: 'Instagram', valor: ig }] : [];
}
```

En `use-studio-form.ts`, sumar (y devolverlo en el objeto del final):

```ts
  /** Cerrar una hoja sin guardar («No, dejarlo así», la ✕ o el velo): sus grupos vuelven a lo guardado, sin aviso. */
  function revert(keys: readonly SettingKey[]) {
    generation.current += 1;
    setValues(withSavedGroups(latest.current, saved.values, keys));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([id]) => !keys.includes(groupOf(id)))));
    setFormError(null);
    setConflict(null);
    setAttempted(false);
  }
```

(importar `withSavedGroups` de `./studio-form-utils`).

- [ ] **Paso 4:** `P test tests/estudio-vista.test.ts tests/studio-form-utils.test.ts` → PASS.

- [ ] **Paso 5: el pie de la web** (`src/components/web-preview/footer.tsx`). En `contact.tsx` cambiar `const ICON_PATHS` por `export const ICON_PATHS`. Copia de `web\src\components\Footer.astro` @ `3412a51` (líneas 41-64 y 100-132), solo lo que sale de Estudio (D-47; `p5-v2.js:115-123`):

```tsx
// Copia de «Escríbenos», el correo, «Horarios» y «Síguenos» de web/src/components/Footer.astro @ 3412a51.
// Si cambia (git -C ../web log -1 --format=%h -- src/components/Footer.astro), revisar esto. Colores y letra del .astro;
// las medidas, las del pie achicado del dibujo (p5-v2.css:89-104 y 147-150: relleno 34 24 36, botones apilados y al
// centro con 14 entre ellos y 38 debajo, 30 entre grupos, 14 bajo cada título, horario en 16).
// Dentro de WebScope no se usan sm:/md:/lg: (miran la ventana real): se escriben web-sm:/web-md:/web-lg: (web-scope.tsx:10-11).
// Solo lo que sale de Estudio (D-47): sin «LÜMA», «Menú», «Ubicación» ni los derechos. Los enlaces van sin href.
import { whatsappDisplay } from '@/lib/phone';
import type { SettingValue } from '@/lib/settings/schemas';
import { cn } from '@/lib/utils';
import { ICON_PATHS } from './contact';
import { type FlashProps, flashIf, flashKeyOf, WEB_PHONE, WebScope } from './web-scope';

export const IG_PATH =
  'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z';

/** El ícono de Instagram de la web (lucide ya no trae marcas). */
export function IconoInstagram({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d={IG_PATH} />
    </svg>
  );
}

export type WebPieField = 'whatsapp' | 'correo' | 'renglones' | 'instagram';
type Props = {
  contacto: SettingValue<'contacto'>;
  horario: Pick<SettingValue<'horario'>, 'renglones'>;
  instagram: string;
  viewport?: number;
  className?: string;
} & FlashProps<WebPieField>;

/** La parte del pie de todas las páginas que sale de Estudio, como se ve en un celular. */
export function WebPie({ contacto, horario, instagram, viewport = WEB_PHONE, changed, flashKey, className }: Props) {
  const rows = horario.renglones.filter((r) => r.dias.trim() || r.horas.trim());
  return (
    <WebScope viewport={viewport} className={className}>
      <footer className="bg-luma-charcoal text-white overflow-hidden">
        <div className="container-luma pt-[2.125rem] pb-9">
          <div className="flex max-w-full flex-col items-center gap-3.5 mb-[2.375rem]">
            <span key={flashKeyOf(changed, 'whatsapp', flashKey)} className={cn('inline-flex min-h-[3.25rem] items-center justify-center gap-3 px-7 bg-white text-luma-charcoal rounded-full text-[0.9375rem] font-medium whitespace-nowrap', flashIf(changed, 'whatsapp'))}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICON_PATHS.whatsapp} />
              </svg>
              Escríbenos
              <span className="sr-only">{whatsappDisplay(contacto.whatsapp)}</span>
            </span>
            {contacto.correo && (
              <span key={flashKeyOf(changed, 'correo', flashKey)} className={cn('inline-flex min-h-[3.25rem] max-w-full items-center justify-center gap-3 px-7 border border-white/30 text-white rounded-full text-[0.9375rem] font-medium', flashIf(changed, 'correo'))}>
                <span className="min-w-0 break-all">{contacto.correo}</span>
              </span>
            )}
          </div>
          <div className="grid gap-[1.875rem]">
            {rows.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60 mb-3.5">Horarios</p>
                <div key={flashKeyOf(changed, 'renglones', flashKey)} className={cn('space-y-2', flashIf(changed, 'renglones'))}>
                  {rows.map((r, i) => (
                    <p key={i} className="text-base text-white/80">
                      {r.dias}: {r.horas}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {instagram.trim() && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60 mb-3.5">Síguenos</p>
                <span key={flashKeyOf(changed, 'instagram', flashKey)} className={cn('w-14 h-14 rounded-full border border-white/20 flex items-center justify-center text-white', flashIf(changed, 'instagram'))}>
                  <IconoInstagram className="w-6 h-6" />
                  <span className="sr-only">Instagram</span>
                </span>
              </div>
            )}
          </div>
        </div>
      </footer>
    </WebScope>
  );
}
```

- [ ] **Paso 6: el horario abre su ventana desde la tarjeta.** En `hours-card.tsx`: renombrar `HoursCard` a `HoursEditor`; quitar el `<dl>`, el «Todavía no hay horario.» y el botón «Cambiar horario» (lo que se ve lo pinta la tarjeta); sumar a sus props `children: (abrir: () => void, ref: React.Ref<HTMLButtonElement>) => React.ReactNode` y pintar `{canEdit && children(() => show(stored.week), trigger)}` donde estaba el botón; cambiar `toast.success(SAVED_FOR_PUBLISH)` por `listo()` con `const listo = useListoPublicar();` (quitar los `import` que queden sin uso). La ventana y su lógica no cambian.

- [ ] **Paso 7: la pantalla.** Reescribir `studio-settings.tsx` así (la lógica de los campos es la de hoy, movida a la hoja de su tarjeta):

```tsx
'use client';

import { CalendarX, Clock, ExternalLink, House, Lock, Mail, MapPin, MessageCircle, Navigation, Pencil, Phone } from 'lucide-react';
import { useRef, useState } from 'react';
import { ConflictNotice } from '@/components/conflict-notice';
import { ConLado } from '@/components/kit/con-lado';
import { Entra } from '@/components/kit/entra';
import { BotonGuardar, PreguntaAlSalir } from '@/components/kit/guardar';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { PhoneField } from '@/components/phone-field';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { useListoPublicar } from '@/components/publish/use-listo-publicar';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { IconoInstagram, WebPie } from '@/components/web-preview/footer';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { digitsOf } from '@/lib/phone';
import type { SettingKey } from '@/lib/settings/schemas';
import { datosDe, type IconoDato, type TarjetaId } from './estudio-vista';
import { HoursEditor } from './hours-card';
import { fieldId, useStudioForm, type Initial } from './use-studio-form';

/** Las tarjetas, en el orden del dibujo (ES5, p5-linea.js:94-98), con los grupos de ajustes de cada una. «Enlace para reservar» no va: el dato se queda hasta la 3g. */
const TARJETAS = [
  { id: 'contacto', titulo: 'Contacto', keys: ['contacto'], icono: Phone },
  { id: 'direccion', titulo: 'Dirección', keys: ['direccion'], icono: MapPin },
  { id: 'horario', titulo: 'Horario de atención', keys: ['horario'], icono: Clock },
  { id: 'redes', titulo: 'Redes', keys: ['redes'], icono: IconoInstagram },
] as const satisfies readonly { id: TarjetaId; titulo: string; keys: readonly SettingKey[]; icono: unknown }[];
type Tarjeta = (typeof TARJETAS)[number];

const ICONOS: Record<IconoDato, React.ComponentType<{ className?: string }>> = {
  telefono: Phone, whatsapp: MessageCircle, correo: Mail, calle: MapPin, ciudad: House, mapa: Navigation, horario: Clock, cerrado: CalendarX, instagram: IconoInstagram,
};

export function StudioSettings({ initial, canEdit }: { initial: Initial; canEdit: boolean }) {
  const f = useStudioForm(initial, canEdit);
  const listo = useListoPublicar();
  const formRef = useRef<HTMLFormElement>(null);
  const [abierta, setAbierta] = useState<Tarjeta | null>(null);
  const v = f.values;

  function cerrar() {
    if (abierta) f.revert(abierta.keys);
    setAbierta(null);
  }
  async function guardar(force = false) {
    if (isFormOverLimit(formRef.current)) return formRef.current!.requestSubmit();
    if (await f.save(force)) {
      setAbierta(null);
      listo('Listo.');
      return;
    }
    // Sin la barra de guardar (que hoy lleva el foco, save-bar-context.tsx:52-58), el foco va al primer campo que hay
    // que corregir (tras pintar, para que ya traiga `aria-invalid`). Con choque no hay campo marcado y `ConflictNotice` se
    // enfoca solo; no se lee `f.conflict` aquí, que después del `await` sería el valor de antes. (No `enfocarElError` de la
    // 4.8: sin campo marcado iría al botón y le quitaría el foco a `ConflictNotice`.)
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  const field = (key: SettingKey, name: string) => {
    const id = fieldId(key, name);
    return { id, readOnly: !canEdit, busy: f.saving, error: f.errors[id], onBlur: () => f.blur(key, name) };
  };
  // «WhatsApp es el mismo número»: mientras esté prendido, el WhatsApp sigue al teléfono (lo de hoy).
  const [splitNumbers, setSplitNumbers] = useState(false);
  const sameNumber = !splitNumbers && digitsOf(v.contacto.telefono) === v.contacto.whatsapp;
  function toggleSameNumber(on: boolean) {
    setSplitNumbers(!on);
    if (on) f.set('contacto', { ...v.contacto, whatsapp: digitsOf(v.contacto.telefono) }, 'whatsapp');
  }

  const cambiar = (t: Tarjeta) =>
    t.id === 'horario' ? (
      <HoursEditor rows={v.horario.renglones} canEdit={canEdit} saving={f.saving} save={f.saveHours} load={f.loadHours}>
        {(abrir, ref) => <CambiarBoton ref={ref} titulo={t.titulo} onClick={abrir} />}
      </HoursEditor>
    ) : (
      canEdit && <CambiarBoton titulo={t.titulo} onClick={() => setAbierta(t)} />
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Estudio" />
      <div className="empty:hidden">
        <UnpublishedNote canEdit={canEdit} area="estudio" />
      </div>
      <ConLado
        ladoLabel="Vista previa"
        enAngosto="no"
        lado={
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">Así se ve en tu página</p>
              <small className="text-[0.8125rem] text-muted-ink">Vista previa</small>
            </div>
            {/* El marco del navegador: p5-linea.css:308-311 (radio 20, tarjeta blanca; la barra 12 16, letra 13, línea fina abajo, puntos de 7). */}
            <div className="overflow-hidden rounded-[1.25rem] bg-surface shadow-card">
              <div aria-hidden className="flex items-center gap-1.5 border-b border-line px-4 py-3 text-[0.8125rem] text-muted-ink">
                <i className="size-[7px] rounded-full bg-(--line-2) opacity-40" />
                <i className="size-[7px] rounded-full bg-(--line-2) opacity-40" />
                <i className="size-[7px] rounded-full bg-(--line-2) opacity-40" />
                <span className="ml-2 inline-flex items-center gap-1.5">
                  <Lock className="size-3.5" />
                  lumapilates.mx
                </span>
              </div>
              <WebPie contacto={v.contacto} horario={v.horario} instagram={v.redes.instagram} changed={f.flash.changed as never} flashKey={f.flash.key} />
            </div>
            <p className="flex items-center gap-2 text-[0.875rem] text-muted-ink">
              <MapPin aria-hidden className="size-4 shrink-0 text-em" />
              El teléfono y la dirección salen en tu página de Contacto.
            </p>
          </>
        }
      >
        {TARJETAS.map((t, i) => (
          <Entra key={t.id} i={i}>
            {/* `Card` es un div: sin `role` el `aria-labelledby` no le da nombre (axe lo marca) y la prueba no la encuentra como región; igual que gallery-editor.tsx:272. */}
            <Card role="region" aria-labelledby={`${t.id}-title`} className="gap-0 px-5 py-2 lg:px-6 lg:py-2.5">
              <div className="flex min-h-11 items-center justify-between gap-3 pt-3 pb-1">
                <h2 id={`${t.id}-title`} tabIndex={-1} className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase outline-none">
                  {t.titulo}
                </h2>
                {cambiar(t)}
              </div>
              {datosDe(t.id, v).map((d) => (
                <DatoFila key={d.etiqueta} {...d} />
              ))}
              {t.id === 'horario' && datosDe('horario', v).length === 0 && <p className="py-3 text-muted-ink">Todavía no hay horario.</p>}
            </Card>
          </Entra>
        ))}
      </ConLado>

      <Sheet
        open={!!abierta}
        onOpenChange={(o) => !o && cerrar()}
        title={abierta?.titulo ?? ''}
        icon={abierta ? <abierta.icono className="size-6" /> : null}
        footer={
          <>
            {/* La pieza de la 4.8 (duda 6): apagado con «Cambia algo primero» mientras la hoja no cambie nada; sin «Descartar».
                Al cerrar una hoja sus grupos vuelven a lo guardado (`revert`), así que `f.dirty` es lo de la hoja abierta. */}
            <BotonGuardar cambios={f.dirty} guardando={f.saving} form="estudio-hoja" />
            {!f.saving && (
              <Button type="button" variant="secondary" onClick={cerrar}>
                No, dejarlo así
              </Button>
            )}
          </>
        }
      >
        <form
          id="estudio-hoja"
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
          className="flex flex-col gap-[1.125rem]"
        >
          {abierta?.id === 'contacto' && (
            <>
              <PhoneField {...field('contacto', 'telefono')} label="Teléfono" value={v.contacto.telefono} onChange={(t) => f.set('contacto', { ...v.contacto, telefono: t, ...(sameNumber && { whatsapp: digitsOf(t) }) }, 'telefono')} />
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                WhatsApp es el mismo número
                <Switch checked={sameNumber} onCheckedChange={toggleSameNumber} />
              </label>
              {!sameNumber && <PhoneField {...field('contacto', 'whatsapp')} label="WhatsApp" value={v.contacto.whatsapp} onChange={(t) => f.set('contacto', { ...v.contacto, whatsapp: digitsOf(t) }, 'whatsapp')} />}
              <TextField {...field('contacto', 'correo')} label="Correo" type="email" inputMode="email" value={v.contacto.correo} onChange={(t) => f.set('contacto', { ...v.contacto, correo: t }, 'correo')} />
            </>
          )}
          {abierta?.id === 'direccion' && (
            <>
              <LimitedField {...field('direccion', 'direccion')} label="Calle y local" multiline max={TEXT_LIMITS.address} value={v.direccion.direccion} onChange={(t) => f.set('direccion', { ...v.direccion, direccion: t }, 'direccion')} />
              <div className="grid grid-cols-2 gap-2.5">
                <TextField {...field('direccion', 'cp')} label="Código postal" inputMode="numeric" value={v.direccion.cp} onChange={(t) => f.set('direccion', { ...v.direccion, cp: t.replace(/\D/g, '').slice(0, 5) }, 'cp')} />
                <TextField {...field('direccion', 'ciudad')} label="Ciudad" value={v.direccion.ciudad} onChange={(t) => f.set('direccion', { ...v.direccion, ciudad: t }, 'ciudad')} />
              </div>
              <TextField {...field('direccion', 'estado')} label="Estado" value={v.direccion.estado} onChange={(t) => f.set('direccion', { ...v.direccion, estado: t }, 'estado')} />
              <TextField {...field('direccion', 'enlaceMapa')} label="Enlace de Google Maps" type="url" inputMode="url" value={v.direccion.enlaceMapa} onChange={(t) => f.set('direccion', { ...v.direccion, enlaceMapa: t }, 'enlaceMapa')} />
              {/^https:\/\/\S+$/.test(v.direccion.enlaceMapa.trim()) && (
                <a className="-mt-1.5 inline-flex min-h-11 items-center gap-1.5 self-start text-em" href={v.direccion.enlaceMapa.trim()} target="_blank" rel="noopener noreferrer">
                  <Navigation aria-hidden className="size-4" /> Probar el enlace <ExternalLink aria-hidden className="size-4" />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              )}
            </>
          )}
          {abierta?.id === 'redes' && (
            <TextField {...field('redes', 'instagram')} label="Instagram" type="url" inputMode="url" value={v.redes.instagram} onChange={(t) => f.set('redes', { instagram: t }, 'instagram')} />
          )}
          {/* El error va solo (D-54): toma el lugar de lo de apoyo, sin cerrar la hoja; lo escrito se queda. */}
          {f.conflict ? (
            <ConflictNotice key={f.conflict.n} primary busy={f.saving} onReload={() => void f.loadLatest()} onForce={() => void guardar(true)} />
          ) : (
            f.barError && (
              <div role="alert">
                <Notice tone="err">{f.barError}</Notice>
              </div>
            )
          )}
        </form>
      </Sheet>
      {/* Con la hoja abierta y cambios sin guardar, salir de Estudio pregunta (4.8; duda 6); cerrar la hoja no pregunta: «No, dejarlo así» es la respuesta. */}
      <PreguntaAlSalir cambios={f.dirty} form={formRef} />
    </div>
  );
}

function CambiarBoton({ titulo, onClick, ref }: { titulo: string; onClick: () => void; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    // La liga de texto del dibujo (`c-tx`, p5-linea.js:117; libre-c.css:23: 14 px, subrayado fino) es `variant="link"` (4.4).
    <Button ref={ref} type="button" variant="link" onClick={onClick} aria-label={`Cambiar ${titulo.toLowerCase()}`}>
      <Pencil aria-hidden className="size-4" /> Cambiar
    </Button>
  );
}

/** Un dato guardado (dibujo `dt5`: ícono en círculo, etiqueta 13, valor 16; p5-linea.css:41-42, libre-d.css:20). La línea fina va solo entre datos (`.b3-r+.b3-r`, p3-linea.css:45), no bajo la cabeza de la tarjeta. */
function DatoFila({ icono, etiqueta, valor }: { icono: IconoDato; etiqueta: string; valor: string }) {
  const I = ICONOS[icono];
  return (
    <div className="flex min-h-16 items-center gap-3 py-2 [&+&]:border-t [&+&]:border-line">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <I className="size-5 text-em" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-[0.8125rem] leading-[1.35] text-muted-ink">{etiqueta}</span>
        <b className="text-base leading-[1.3] font-medium [overflow-wrap:anywhere]">{valor}</b>
      </span>
    </div>
  );
}
```

Notas para quien programa: **se va el botón «Ver cómo se ve» del celular** (`studio-settings.tsx:93`) con su hoja: la vista previa es solo de computadora, como el dibujo (decisión 3; confirmado por el usuario en la lista junta). **Se va `useSaveBar`** (`studio-settings.tsx:13,43`) con su «Descartar»: guardar es `BotonGuardar` en la hoja y salir con cambios pregunta con `PreguntaAlSalir` (4.8; duda 6); `discard` del gancho queda sin uso en la pantalla (se puede quitar si nada más lo usa). Lo usan dos pruebas de navegador que no son de esta tarea: la captura de la hoja a 390 de la 4.11 (`capturas-panel.spec.ts`) y `arrastre.spec.ts` (de la 3.7). Las cambia la 5.8 a la hoja de una tarjeta («Cambiar contacto» → `dialog 'Contacto'`); hasta la 5.8, esas dos fallan a propósito. El aviso «Solo puedes ver estos datos…» de hoy se va (sin permiso de editar no hay «Cambiar»: se ve en la pantalla, D-54). `estudio.ver` sin `estudio.editar` sigue viendo las tarjetas. La prop `icon` de `Sheet` la pone la 5.1 (paso 5). Para que Instagram destelle en la vista previa como lo demás, en `use-studio-form.ts` sumar a `FLASH_FIELD` (`:19-22`, hoy solo `contacto` y `direccion`) `redes: (f) => f` (`WebPie` ya acepta `'instagram'`).

- [ ] **Paso 8:** `P exec tsc --noEmit -p .` · `P lint` · `P test` → sin errores.

- [ ] **Paso 9: comprobación visual (en fila).** Dibujo: `DIB estudio-cel estudio-pc estudio-cel,p.estudio.paso=editar#estudio-cel-hoja estudio-pc,p.estudio.paso=editar#estudio-pc-hoja estudio-pc,p.estudio.paso=error#estudio-pc-error estudio-pc,p.estudio.paso=listo#estudio-pc-listo`. App: `P red panel` (`estudio.png` a 390, 1024, 1280, 1440) y 768. Revisar: 1024 con el menú abierto no enseña la vista previa (se quita lo secundario) y las tarjetas no se cortan; 1280 y 1440 con la columna de 404.

  **Conteo D-54:**

  | Renglón | ¿Se queda? | Por qué |
  |---|---|---|
  | «Lo que ven tus alumnas para encontrarte y escribirte.» (bajo el título, hoy) | No | Repite el título; el dibujo no lo trae |
  | «La escribes una vez y sale igual…» (Dirección, hoy) | No | Explica lo que se ve; el dibujo no lo trae |
  | «Cuándo abre el estudio. El horario de clases se cambia en otra sección.» (hoy) | No | El dibujo lo cambió por «Ir al horario de siempre», que aún no existe (2b): se pondrá cuando exista |
  | Ayudas de «Enlace de Google Maps» y de Instagram (hoy) | No | El campo dice qué es; el dibujo no las trae |
  | «Sale en tu página cuando publiques.» dentro de la hoja (dibujo) | No (interpretación de Claude) | Lo dice el «Listo» al guardar |
  | «Es la parte del pie de tus páginas… Nada cambia hasta que publiques.» (dibujo) | No (interpretación de Claude) | «Así se ve en tu página» y el «Listo» ya lo dicen |
  | «El teléfono y la dirección salen en tu página de Contacto.» | Sí | Lo pide la spec: sin él buscaría el teléfono en el pie |

  **Efectos:** las tarjetas entran una tras otra (`Entra`); la hoja sube con su velo; el error se mece; el destello de la vista previa en lo que cambió (el de hoy); «Cambiar» se hunde al apretar (kit).

- [ ] **Paso 10: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/panel/estudio src/components/web-preview/footer.tsx src/components/web-preview/contact.tsx tests/estudio-vista.test.ts tests/studio-form-utils.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.3: Estudio por tarjetas con Cambiar, sin enlace para reservar a la vista, y el pie de la página a la derecha"
```

---

##### Task 5.4: Equipo (`equipo`) y las solicitudes

**Depende de:** 5.1.

**Files:**
- Modify: `src/app/panel/equipo/page.tsx`, `src/app/panel/equipo/team-list.tsx:53-110,175-260`, `src/app/panel/equipo/team-aside.tsx`, `src/app/panel/equipo/add-member-sheet.tsx` (solo `eyebrow`), `src/app/panel/equipo/solicitudes/[id]/page.tsx` (solo `PageHead`/título si lo tiene, piel del kit)

**Dibujo:** `p5-v2.js:128-159`; valores: lista `p5-linea.css:321-332` (tarjeta con 6 10 de relleno; renglón 8 4 con línea fina entre ellos; asa 30 de ancho; número 22 de ancho, 15; foto 48×64; nombre y rol con 14 de separación y 64 de alto), «Por revisar» chico `p5-v2.css:109-116` (12 14; avatar 38; 15 y 13; «Revisar» 40 de alto, 0 16, 14), dos botones `p5-v2.css:38-39`, la tira `p5-linea.css:334-338` (92×122, radio 14), cabecera de la vista previa `p5-linea.css:303-304`.

- [ ] **Paso 1: la cabeza.** En `team-list.tsx`, el `PageHead`: `eyebrow="Ajustes" eyebrowPhoneOnly`, `title="Tu" highlight="equipo"`, `description={<span className="max-lg:hidden">{lead}</span>}` (en celular sin renglón bajo el título, D-54). En `actions`:
  - todo dentro de `canEdit ? … : null`, como hoy (`team-list.tsx:61-83`): quien solo aprueba solicitudes (`perfil.aprobar`) no ve «Agregar al equipo» ni «Cambiar el orden»;
  - computadora: solo `<Button className="max-lg:hidden" onClick={() => setAdding(true)}><Plus /> Agregar al equipo</Button>`;
  - celular, los dos en un renglón, sin importar si está ordenando (`p5-v2.js:155-156`):

```tsx
actions={
  canEdit ? (
    <>
      <Button type="button" className="max-lg:hidden" onClick={() => setAdding(true)}>
        <Plus className="size-4" aria-hidden /> Agregar al equipo
      </Button>
      <div className="grid w-full grid-cols-2 gap-2 lg:hidden">
        {canOrder && (
          <Button type="button" variant="secondary" className="min-w-0 px-2.5 text-[0.9375rem] whitespace-nowrap" onClick={() => setOrdering((o) => !o)}>
            {ordering ? <Check className="size-4" aria-hidden /> : <Move className="size-4" aria-hidden />}
            {ordering ? 'Listo' : 'Cambiar el orden'}
          </Button>
        )}
        <Link href="/panel/equipo/nueva" className={cn(buttonVariants(), 'min-w-0 px-2.5 text-[0.9375rem] whitespace-nowrap', !canOrder && 'col-span-2')}>
          <Plus className="size-4" aria-hidden /> Agregar al equipo
        </Link>
      </div>
    </>
  ) : null
}
```

- [ ] **Paso 2: la página con su columna.** Cambiar la rejilla `grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]` por `ConLado` con `lado={<>{requests && <DesktopRequests requests={requests} />}{n > 0 && <Film items={order.items} moves={order.moves} />}</>}` y `ladoLabel={requests?.length ? 'Solicitudes y vista previa' : 'Vista previa'}`. «Por revisar» va arriba en angosto: en `team-aside.tsx`, `PhoneRequests` pasa de `lg:hidden` a `@min-[56rem]:hidden` y `DesktopRequests` de `max-lg:hidden` a `hidden @min-[56rem]:flex` (las dos viven dentro del contenedor de `ConLado`, así cambian donde cambia la columna y no a 1024).

- [ ] **Paso 3: la lista.** En `SortableRow`:
  - el asa solo en computadora: `cn('hidden lg:flex', 'size-12 shrink-0 … lg:w-[1.875rem]')` (`p5-linea.css:324`); en celular nunca (al ordenar van número y flechas);
  - el número: `ordering ? 'block' : 'hidden lg:block'`, `w-[1.375rem] text-[0.9375rem] font-normal` (`:326`);
  - las flechas: `ordering ? 'flex lg:hidden' : 'hidden'` (fuera en computadora, `ELECCIONES-P5.md:60`);
  - el nombre abre la ficha (ya lo hace `Who` con `href`) y la flecha `GoLink` se queda.
  - La tarjeta de la lista: `rounded-card bg-surface px-2.5 py-1.5 shadow-card` (radio 24, `--radio` de `libre-linea.css:10`; aquí `rounded-3xl` mide 33,6 px, `globals.css:79`) (hoy `rounded-lg … shadow-line-ring`); renglón `py-2 px-1 border-t border-line first:border-t-0`; retrato 48×64 (`ArchPortrait size="sm"` si mide eso; si no, `className="h-16 w-12"`); `Who` con `gap-3.5 min-h-16`.
  - La ayuda de computadora (`team-list.tsx:98-102`) pasa al texto del dibujo: «Arrastra de los puntitos para cambiar el orden. Con el teclado, enfócalos, presiona espacio y mueve con ↑ o ↓. Se guarda al momento.»; la de celular al ordenar (`:179`): «Se guarda al momento. Sale en tu página cuando publiques.».

- [ ] **Paso 4: «Por revisar» chico.** `PhoneRequests` (celular y angosto): una tarjeta por solicitud, un renglón (`p5-v2.js:153`, `p5-v2.css:109-115`):

```tsx
<li key={r.id} className="flex items-center gap-3 rounded-card bg-surface px-3.5 py-3 shadow-card">
  <span aria-hidden className="size-[2.375rem] shrink-0 overflow-hidden rounded-full bg-arena">
    {r.photoUrl && <img src={r.photoUrl} alt="" className="size-full object-cover object-[50%_18%]" />}
  </span>
  <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
    <b className="truncate text-[0.9375rem] font-medium">{r.title}</b>
    <span className="text-[0.8125rem] text-muted-ink">Por revisar · {r.when}</span>
  </span>
  <Link href={`/panel/equipo/solicitudes/${r.id}`} aria-label={`Revisar: ${r.title}`} className={cn(buttonVariants({ variant: 'secondary' }), 'min-h-10 shrink-0 px-4 text-[0.875rem]')}>
    Revisar
  </Link>
</li>
```

`DesktopRequests`: tarjeta `rounded-card bg-surface px-5 py-[1.125rem] shadow-card`; título «Por revisar · {N}» con la letra de antetítulo (12, 600, .2em, mayúsculas, `text-muted-ink`); cada solicitud un renglón como el de arriba con «{when}» sin «Por revisar ·», y su «Revisar» con el mismo `aria-label={\`Revisar: ${r.title}\`}` (hoy `team-aside.tsx:45`): con dos solicitudes no quedan dos ligas iguales. Sin solicitudes: «Por revisar» y debajo «No hay solicitudes.» (14, `text-muted-ink`).

- [ ] **Paso 5: la tira.** `Film`: cabecera con «Así salen en tu página» (antetítulo) y a la derecha «Vista previa» (13, `text-muted-ink`); cada retrato 92×122 (`w-[5.75rem] h-[7.625rem] rounded-[0.875rem]`) con el degradado y el nombre en blanco 14 (`p5-linea.css:335-337`). Si `Film` ya pinta así, solo los valores.

- [ ] **Paso 6: la hoja de agregar** (`add-member-sheet.tsx`): su `eyebrow` (si dice «Tu página» o «Equipo») se queda «Equipo» (es el antetítulo de la hoja, no el de la página). Al agregar, el aviso de hoy (`add-member-sheet.tsx:69`, `toast.success(\`Listo, agregaste a ${name}…\`)`) pasa al «Listo» con «Publicar» (decisión 4; spec §5, «Al guardar en Estudio, Equipo o Galería…»): `const listo = useListoPublicar();` y `listo(\`Listo. Agregaste a ${name}.\`)`. La hoja ya es la del kit.

- [ ] **Paso 7: las solicitudes.** `solicitudes/[id]/page.tsx`: la cabeza con `eyebrow="Ajustes" eyebrowPhoneOnly` donde hoy hay antetítulo (decisión 10: en celular el antetítulo de las hijas es siempre «Ajustes», `p3-linea.js:42`) (en computadora las migas dicen «Ajustes › Equipo › Solicitud»). El resto con la piel del kit (pista de sus partes ya del paso 4). **No se rediseña**: la pantalla de hoy con la ropa nueva (decisión 11; lista junta, duda 8).

- [ ] **Paso 8:** `P exec tsc --noEmit -p .` · `P lint` · `P test` → sin errores.

- [ ] **Paso 9: comprobación visual (en fila).** Dibujo: `DIB equipo-cel equipo-pc equipo-cel,p.equipo.ord=si#equipo-cel-orden equipo-pc,p.equipo.rev=sin#equipo-pc-sin equipo-pc,p.equipo.paso=aceptado#equipo-pc-listo`. App: `P red panel` (`equipo.png`) y 768. A 1024 con el menú abierto: «Por revisar» arriba de la lista en su renglón chico y la tira abajo.

  **Conteo D-54:**

  | Renglón | ¿Se queda? | Por qué |
  |---|---|---|
  | «8 personas, en el orden en que salen en tu página.» | Solo en computadora | Dice que el orden es el de la página (cambiarlo cambia la web); en celular se quita primero |
  | «Arrastra de los puntitos… Se guarda al momento.» (computadora) | Sí | Cómo se hace con el teclado (accesibilidad) y que no hay que guardar |
  | «Se guarda al momento. Sale en tu página cuando publiques.» (celular al ordenar) | Sí | Evita buscar un botón de guardar |
  | «Cuando una coach pida cambiar su perfil, aparecerá aquí.» (vacío) | No (interpretación de Claude) | Anuncia algo que se descubre |

  **Efectos:** las filas se deslizan al reordenar (lo de hoy, `SLIDE`); la tira se desliza igual; las tarjetas entran al llegar (`Entra` en «Por revisar», la lista y la tira); «Revisar» y los dos botones se hunden al apretar (kit).

- [ ] **Paso 10: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/panel/equipo/page.tsx src/app/panel/equipo/team-list.tsx src/app/panel/equipo/team-aside.tsx src/app/panel/equipo/add-member-sheet.tsx "src/app/panel/equipo/solicitudes/[id]"
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.4: Equipo con la línea, Por revisar chico y el orden de los puntitos en computadora"
```

---

##### Task 5.5: La ficha (`ficha`) y «Agregar al equipo»

**Depende de:** 5.1; 5.2 (para que «Invitar al panel» llegue con la ficha elegida).

**Files:**
- Create: `src/lib/team/cuenta-ficha.ts`, `tests/cuenta-ficha.test.ts`
- Modify: `src/app/panel/equipo/[id]/page.tsx`, `src/app/panel/equipo/team-member-form.tsx` (el `Ficha` y `NewMember`), `src/app/panel/equipo/nueva/page.tsx`, `src/lib/hooks/use-versioned-form.ts` (`message: null` = sin aviso), `tests/use-versioned-form.test.ts`

**Dibujo:** `p5-linea.js:166-182`; valores: foto `p5-linea.css:90-93` y `libre-d.css:310-313` (96×124 en celular, 84×108 en computadora, arco), campos `p5-linea.css:94`, «Quitar del equipo» `p5-linea.css:59`, botón al centro `p3-linea.css:73`, la tarjeta de la página `p5-linea.css:352-359`.

- [ ] **Paso 1: la prueba que falla** (`tests/cuenta-ficha.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { cuentaDeFicha } from '@/lib/team/cuenta-ficha';

describe('cuentaDeFicha', () => {
  it('con cuenta: dice con qué puesto entra y, a quien lleva Permisos, lo lleva a su cuenta', () => {
    expect(cuentaDeFicha({ cuenta: { id: 'u1', puesto: 'Gerencia' }, fichaId: 't1', puedeCuentas: true })).toEqual({
      titulo: 'Entra al panel como Gerencia',
      href: '/panel/usuarios/u1',
      invitar: null,
    });
    expect(cuentaDeFicha({ cuenta: { id: 'u1', puesto: 'Coach' }, fichaId: 't1', puedeCuentas: false }).href).toBeNull();
  });
  it('sin cuenta: «No entra al panel» y, a quien lleva Permisos, «Invitar al panel» con su ficha', () => {
    expect(cuentaDeFicha({ cuenta: null, fichaId: 't1', puedeCuentas: true })).toEqual({
      titulo: 'No entra al panel',
      href: null,
      invitar: '/panel/usuarios/nueva?ficha=t1',
    });
    expect(cuentaDeFicha({ cuenta: null, fichaId: 't1', puedeCuentas: false }).invitar).toBeNull();
  });
  it('una cuenta sin puesto lo dice así', () => {
    expect(cuentaDeFicha({ cuenta: { id: 'u1', puesto: null }, fichaId: 't1', puedeCuentas: true }).titulo).toBe('Entra al panel, sin puesto');
  });
});
```

- [ ] **Paso 2:** `P test tests/cuenta-ficha.test.ts` → FAIL.

- [ ] **Paso 3: el código** (`src/lib/team/cuenta-ficha.ts`)

```ts
/** El renglón de su cuenta, abajo en la ficha del equipo (dibujo, p5-linea.js:171-172). Sin permiso de cuentas, no hay liga ni botón (spec §3). */
export function cuentaDeFicha({ cuenta, fichaId, puedeCuentas }: { cuenta: { id: string; puesto: string | null } | null; fichaId: string; puedeCuentas: boolean }) {
  if (cuenta) {
    return {
      titulo: cuenta.puesto ? `Entra al panel como ${cuenta.puesto}` : 'Entra al panel, sin puesto',
      href: puedeCuentas ? `/panel/usuarios/${cuenta.id}` : null,
      invitar: null,
    };
  }
  return { titulo: 'No entra al panel', href: null, invitar: puedeCuentas ? `/panel/usuarios/nueva?ficha=${encodeURIComponent(fichaId)}` : null };
}
```

(«Entra al panel, sin puesto» es la cuenta que hoy dice «Sin rol»: interpretación de Claude, se confirma en la comprobación.)

- [ ] **Paso 4:** `P test tests/cuenta-ficha.test.ts` → PASS.

- [ ] **Paso 5: la página trae el puesto y el permiso.** `[id]/page.tsx`: la consulta pasa a `select({ id: user.id, role: user.role })`; `linkedAccount` pasa a `{ id, puesto } | null` con `const k = toRoleKey(role); const puesto = k ? ROLE_LABELS[k] : null;` (`toRoleKey` devuelve `RoleKey | null`, `catalog.ts:50-52`, y `ROLE_LABELS` es `Record<RoleKey, string>`: indexarlo con lo que puede ser `null` no compila, TS2538) (importar `ROLE_LABELS` y `toRoleKey` de `@/lib/permissions/catalog`, como `accounts/service.ts:13`); sumar la prop `puedeCuentas={can(member, 'cuentas.gestionar')}`. El tipo `Existing.linkedAccount` cambia a `{ id: string; puesto: string | null } | null`.

- [ ] **Paso 6: la ficha con la forma del dibujo.** En `Ficha` (`team-member-form.tsx:398-552`), el `return` queda así (la lógica de arriba no cambia salvo lo dicho en los pasos 7 y 8):

```tsx
  const cuenta = cuentaDeFicha({ cuenta: existing.linkedAccount, fichaId: existing.id, puedeCuentas });
  return (
    <div className="flex flex-col gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title={saved.name} />
      <ConLado
        ladoLabel="Su tarjeta en tu página"
        enAngosto="no"
        lado={
          <>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">Su tarjeta en tu página</h2>
              <small className="text-[0.8125rem] text-muted-ink">Vista previa</small>
            </div>
            {preview('desktop')}
          </>
        }
      >
        <form ref={formRef} noValidate onSubmit={onSubmit} className="flex min-w-0 flex-col gap-4">
          <Entra>
            <Card className="flex-row items-center gap-[1.125rem] px-5 lg:px-6">
              <ArchPortrait src={photoUrl} alt="" className="h-[7.75rem] w-24 lg:h-[6.75rem] lg:w-[5.25rem]" />
              <div className="flex flex-col items-start gap-2">
                <PhotoPicker
                  purpose="equipo"
                  aspect={3 / 4}
                  label="Foto"
                  labelHidden
                  hidePreview
                  hint="De pie o de medio cuerpo, con buena luz."
                  currentUrl={photoUrl}
                  recrop={recropOf(values.photoId, values.photoId ? sources[values.photoId] : null)}
                  sheetEyebrow={saved.name}
                  onUploaded={onPhoto}
                />
                <PhotoError message={errors.photoId} />
              </div>
            </Card>
          </Entra>
          <Entra i={1}>
            <Card className="gap-3 px-5 lg:px-6">
              <h2 className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">Lo que dice su tarjeta</h2>
              <CardFields values={values} errors={errors} saving={saving} set={set} />
            </Card>
          </Entra>
          <Entra i={2}>
            <Card className="gap-0 px-5 py-2 lg:px-6">
              <div className="flex min-h-16 items-center gap-3 py-2">
                <IconoCirculo>{shownVisible ? <Eye /> : <EyeOff />}</IconoCirculo>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b id="team-visible-label" className="font-medium">
                    {shownVisible ? 'Se muestra en tu página' : 'No se muestra en tu página'}
                  </b>
                  <span className="text-[0.875rem] text-muted-ink" aria-live="polite">
                    {pendingVisible !== null ? 'Guardando…' : shownVisible ? '' : 'Su tarjeta se queda guardada'}
                  </span>
                </span>
                <Switch aria-labelledby="team-visible-label" checked={shownVisible} disabled={pendingVisible !== null || saving} onCheckedChange={(on) => void toggleVisible(on)} />
              </div>
              <CuentaFila {...cuenta} />
            </Card>
          </Entra>
          {conflict > 0 ? (
            <ConflictNotice key={conflict} busy={saving} onReload={() => void form.loadLatest()} onForce={() => (isFormOverLimit(formRef.current) ? formRef.current!.requestSubmit() : void form.save(true))} />
          ) : (
            barError && (
              <div role="alert" className="flex justify-center">
                <Notice tone="err">{barError}</Notice>
              </div>
            )
          )}
          {/* La pieza de la 4.8 (duda 6): al final, al centro, apagada con «Cambia algo primero» sin cambios; sin «Descartar». */}
          <BotonGuardar cambios={dirty} guardando={saving} apagado={pendingVisible !== null} />
          <Button
            type="button"
            variant="ghost"
            className="self-center text-irreversible aria-disabled:opacity-60"
            disabled={saving || pendingVisible !== null}
            aria-disabled={dirty || undefined}
            aria-describedby={dirty ? 'team-remove-dirty' : undefined}
            onClick={() => !dirty && setQuitando(true)}
          >
            Quitar del equipo
          </Button>
          {dirty && (
            <p id="team-remove-dirty" className="-mt-2 text-center text-[0.875rem] text-muted-ink">
              Guarda tus cambios antes de quitar del equipo.
            </p>
          )}
        </form>
      </ConLado>
      <QuitarHoja open={quitando} name={saved.name} busy={removing} error={removeError} onYes={() => void removeFromTeam()} onNo={() => setQuitando(false)} />
      {/* Con cambios sin guardar, salir pregunta (4.8; duda 6). Ctrl S / ⌘ S guarda. */}
      <PreguntaAlSalir cambios={dirty} form={formRef} />
    </div>
  );
```

Con estas piezas locales en el mismo archivo (al juntar: suma `import { RenglonLiga } from '@/components/kit/renglon-liga';` y `import { Notice } from '@/components/kit/notice';`, y quita `ChevronRight` del import si queda sin uso):

```tsx
/** Ícono en círculo (dibujo `d-ci`, libre-d.css:20: 40, marfil, línea fina). */
function IconoCirculo({ children }: { children: React.ReactNode }) {
  return <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-em shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5">{children}</span>;
}

/** El renglón de su cuenta (cuentaDeFicha). Con liga, es `RenglonLiga` del kit (3.3: se pinta y su flecha avanza). */
function CuentaFila({ titulo, href, invitar }: { titulo: string; href: string | null; invitar: string | null }) {
  const cuerpo = (
    <>
      <IconoCirculo>
        <Lock />
      </IconoCirculo>
      <b className="min-w-0 flex-1 font-medium">{titulo}</b>
    </>
  );
  if (href)
    return (
      <RenglonLiga
        href={href}
        className="border-t border-line"
        icono={
          <IconoCirculo>
            <Lock />
          </IconoCirculo>
        }
        titulo={titulo}
      />
    );
  return (
    <div className="flex min-h-16 items-center gap-3 border-t border-line py-2">
      {cuerpo}
      {invitar && (
        <Link href={invitar} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0')}>
          Invitar al panel
        </Link>
      )}
    </div>
  );
}

/** «¿Quitar a … del equipo?» (dibujo, p5-linea.js:179). Con error, el error toma el lugar de los dos renglones (D-54). */
function QuitarHoja({ open, name, busy, error, onYes, onNo }: { open: boolean; name: string; busy: boolean; error: string | null; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && !busy && onNo()}
      title={`¿Quitar a ${name.trim().replace(/ /g, '\u00a0')} del equipo?`}
      icon={<TriangleAlert className="size-6" />}
      footer={
        <>
          <Button onClick={onYes} loading={busy}>
            {busy ? 'Quitando…' : 'Sí, quitar del equipo'}
          </Button>
          {!busy && (
            <Button variant="secondary" onClick={onNo}>
              No
            </Button>
          )}
        </>
      }
    >
      {error ? (
        <div role="alert">
          <Notice tone="err">{error}</Notice>
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-[0.875rem] text-muted-ink">
          <p className="flex items-center gap-2">
            <Globe aria-hidden className="size-4 shrink-0 text-em" /> Su tarjeta deja de salir cuando publiques.
          </p>
          <p className="flex items-center gap-2">
            <Calendar aria-hidden className="size-4 shrink-0 text-em" /> Sus clases y su cuenta del panel no cambian.
          </p>
        </div>
      )}
    </Sheet>
  );
}
```

`text-irreversible` es el rojo `#a23b2d` de lo que no tiene vuelta (decisiones de la base). Existe hoy (`--irreversible` y `--color-irreversible` en `globals.css:40,64`): no hace falta crearla.

- [ ] **Paso 7: «Guardar» al final de la pantalla, sin barra** (lista junta, duda 6). La pieza es la de la 4.8 (`src/components/kit/guardar.tsx`): `BotonGuardar` (al centro, apagado con «Cambia algo primero» sin cambios) y `PreguntaAlSalir` (con cambios, salir por un enlace del panel pregunta «¿Salir sin guardar?», cerrar la pestaña avisa y Ctrl S / ⌘ S guarda); ya van en el `return` del paso 6. Quitar `useSaveBar` del `Ficha` (y su `import`) y poner en su lugar:

```ts
  const listo = useListoPublicar();
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || pendingVisible !== null) return;
    savedOk.current = false;
    // Sin la barra, que llevaba el foco al error: al primer campo marcado, tras pintar. Con choque no hay campo marcado y
    // `ConflictNotice` se enfoca solo (por eso no `enfocarElError` de la 4.8, que iría al botón).
    if (!(await form.save())?.ok) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }
```

(importar `BotonGuardar` y `PreguntaAlSalir` de `@/components/kit/guardar`; si `form.save()` no devuelve `{ ok }`, se lee el resultado como lo lea el gancho hoy.)

y en `save` de `useVersionedForm` cambiar `message: SAVED_FOR_PUBLISH` por `message: null` y llamar `listo('Listo.')` justo antes del `return { ok: true, … }`. El gancho hoy saca su propio aviso aunque `message` falte (`use-versioned-form.ts:143`: `toast.success(r.data.message ?? DEFAULT_SAVED_MESSAGE)`), así que se cambia: en `src/lib/hooks/use-versioned-form.ts`, `SaveDone` pasa a `message?: string | null` (documentarlo: «`null`: sin aviso; quien guarda pone el suyo») y el renglón 143 a `if (r.data.message !== null) toast.success(r.data.message ?? DEFAULT_SAVED_MESSAGE);`. En `tests/use-versioned-form.test.ts`, un caso nuevo: con `message: null` no se llama a `toast.success` (con `message` sin poner, sí, con `DEFAULT_SAVED_MESSAGE`). Solo `team-member-form.tsx` usa el gancho (`use-studio-form.ts` importa de ahí solo `jsonSame`): no cambia nada más. Correr `P test tests/use-versioned-form.test.ts`. Se va el «Descartar» con su «Deshacer» (el dibujo no lo trae; duda 6); salir con cambios pregunta (`PreguntaAlSalir`). Con esto la ficha ya no usa `useSaveBar`.

- [ ] **Paso 8: quitar pregunta antes.** `removeFromTeam` deja de quitar al momento con «Deshacer»: con la hoja abierta llama a `removeTeamMemberAction` como hoy; si sale bien, `setQuitando(false)`, `router.push('/panel/equipo')` y `listo(\`Listo. Quitaste a ${name} del equipo.\`)`; si no, `setRemoveError(r.message)` (o `NETWORK_ERROR`) y la hoja se queda abierta. Estados nuevos: `const [quitando, setQuitando] = useState(false); const [removeError, setRemoveError] = useState<string | null>(null);` (se limpia al abrir). `restoreTeamMemberAction` deja de usarse aquí (la acción se queda: la usa «Regresar» de Publicar si aplica; no se borra).

- [ ] **Paso 9: limpiar lo que el dibujo quita.** Fuera: el botón «Ver su tarjeta» y su hoja en celular (el dibujo de celular no trae vista previa), el aviso «Oculta de tu página» (lo dice el interruptor, D-54), el párrafo «Ligada a la cuenta de…» / «Sin cuenta ligada… Usuarios» (lo dice `CuentaFila`), `VisibilityPill`. En `CardFields`, la etiqueta «Bio» pasa a «Presentación» (`p5-linea.js:175`).

- [ ] **Paso 10: «Agregar al equipo».** `NewMember`: la misma forma (tarjeta de la foto, tarjeta «Lo que dice su tarjeta», a la derecha su tarjeta con `ConLado`); el botón al centro dice «Ponle nombre primero» (apagado) mientras `values.name.trim() === ''` y «Agregar al equipo» con nombre (`p5-linea.js:173`): la misma pieza, `<BotonGuardar cambios={values.name.trim() !== ''} guardando={saving} texto="Agregar al equipo" textoGuardando="Agregando…" sinCambios="Ponle nombre primero" />`, y `<PreguntaAlSalir cambios={<lo que hoy marca como escrito>} form={formRef} />` (el `ref` de su formulario) en lugar de la barra o del `useUnsavedGuard` de hoy (duda 6). `nueva/page.tsx`: `PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Agregar al" highlight="equipo"` sin `description` (D-54; «Ajustes» por la decisión 10). Al agregar, el aviso de hoy (`team-member-form.tsx:153`, `message: \`Listo, agregaste a …\``) pasa al «Listo» con «Publicar» (decisión 4): en el `save` de `NewMember`, `listo(\`Listo. Agregaste a ${v.name.trim()}.\`)` antes del `return`, con `message: null` (sin el aviso por omisión: lo del paso 7).

- [ ] **Paso 11:** `P exec tsc --noEmit -p .` · `P lint` · `P test` → sin errores.

- [ ] **Paso 12: comprobación visual (en fila).** Dibujo: `DIB ficha-cel ficha-pc ficha-pc,p.ficha.paso=cambiada#ficha-pc-cambio ficha-pc,p.ficha.paso=error#ficha-pc-error ficha-cel,p.ficha.paso=quitar#ficha-cel-quitar ficha-pc,p.ficha.paso=nueva#ficha-pc-nueva`. App: `P red panel` (`equipo-ficha.png`, `equipo-nueva.png`) y 768. En celular: arriba «LÜMA» y la ✕ (armazón), la ✕ regresa a Equipo (D-56). En computadora: más aire entre la barra de buscar y las migas (`ELECCIONES-P5.md:41`, lo da 3.5).

  **Conteo D-54:**

  | Renglón | ¿Se queda? | Por qué |
  |---|---|---|
  | «De pie o de medio cuerpo, con buena luz.» | Sí (interpretación de Claude) | Evita una foto que no sirve para la tarjeta |
  | «Su tarjeta sale en «Nosotras»» (prendido) | No (interpretación de Claude) | Se ve en la tarjeta de la derecha |
  | «Su tarjeta se queda guardada» (apagado) | Sí | Evita creer que se borró |
  | «Todavía no tiene cuenta» / «Su cuenta está en Permisos» | No (interpretación de Claude) | Lo dicen el título del renglón y su flecha |
  | «Así se ve en lumapilates.mx/nosotras… Nada sale hasta que publiques.» | No (interpretación de Claude) | Lo dice el «Listo» |
  | «Guarda tus cambios antes de quitar del equipo.» (con cambios) | Sí | Dice por qué el botón no responde |
  | «Su tarjeta deja de salir cuando publiques.» / «Sus clases y su cuenta del panel no cambian.» (hoja de quitar) | Sí | No es al momento / evita creer que se borra su cuenta |

  **Efectos:** las tres tarjetas entran una tras otra; el interruptor corre; el destello de la tarjeta de la derecha (el de hoy); la hoja de quitar sube; el renglón de su cuenta se pinta y su flecha avanza al pasar el ratón.

- [ ] **Paso 13: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/team/cuenta-ficha.ts tests/cuenta-ficha.test.ts src/app/panel/equipo/team-member-form.tsx "src/app/panel/equipo/[id]/page.tsx" src/app/panel/equipo/nueva/page.tsx src/lib/hooks/use-versioned-form.ts tests/use-versioned-form.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.5: la ficha del equipo con su cuenta e Invitar al panel, Guardar en la pantalla y Quitar que pregunta"
```

---

##### Task 5.6: Galería (`galeria`)

**Depende de:** 5.1.

**Files:**
- Modify: `src/app/panel/galeria/page.tsx`, `src/app/panel/galeria/gallery-editor.tsx` (el componente principal, `Tile` y, en `PageMap`, sus cortes `lg:` pasan a los del plano; `Lines` se queda), `src/components/photo-picker.tsx` (props `changeText`, `enLinea` y `onRecortando`)

**Dibujo:** `p5-v2.js:168-195`; valores: plano `p5-linea.css:363` (16 de relleno, radio 24, hueso, 10 entre fotos), cada foto `p5-v2.css:151-162` (radio 16, rectas las de lado a lado), la elegida `p5-v2.css:154-155` (anillo tierra de 3 por dentro), su nombre `p5-v2.css:156-157` (12, 500, pastilla clara, solo la elegida o al pasar el ratón), la foto grande `p5-linea.css:119-121` (230 en celular, 280 en computadora, radio 16), la pista arriba `p5-v2.css:171-173` (`Pista`).

- [ ] **Paso 1: el botón «Elegir otra foto».** En `photo-picker.tsx`, sumar a `Props` `changeText?: string` («Lo que dice el botón cuando ya hay foto (por omisión, "Cambiar foto")») y en `:284` usar `{currentUrl ? (changeText ?? 'Cambiar foto') : chooseText}`.

- [ ] **Paso 1b: «Acomodar» en la columna** (lista junta, duda 12; dibujo `p5-v2.js:183-186`, estado `acomodar`). En `photo-picker.tsx`, sumar a `Props`:
  - `enLinea?: boolean` («El recortador se pinta aquí mismo, en lugar de los botones, y no en una hoja: Galería en computadora, con la columna. Por omisión, en la hoja de hoy»);
  - `onRecortando?: (abierto: boolean) => void` («Avisa cuando el recortador se abre o se cierra, para que quien lo usa cambie lo de alrededor»).

  Lo de adentro de la hoja de hoy (`:319-416`, el `div role="group"` con el recortador, la barra de acercar, las flechas, «Volver a como estaba» y el error) pasa a una función local `recortador()`, su pie (`:309-316`, «Cancelar» y «Usar así»), a `pie()`, y su `description` (`:300-306`), a una constante `descripcion`; la hoja los usa igual que hoy (importar `Move` de `lucide-react`). Con `enLinea` y `source` puesto, el `return` pinta, en lugar del renglón de los botones y la ayuda (`:278-291`) y sin la `Sheet`:

```tsx
<div className="rise flex flex-col gap-4">
  {recortador()}
  {/* Sin hoja no hay `description`: va como renglón de apoyo, como el `b1-pie` del dibujo (ícono tierra, 14). */}
  <p className="flex items-start gap-2 text-[0.875rem] text-muted-ink">
    <Move aria-hidden className="mt-0.5 size-4 shrink-0 text-em" /> {descripcion}
  </p>
  <div className="flex flex-col gap-2">{pie()}</div>
</div>
```

  Y en ese modo el pie dice lo del dibujo cuando se acomoda la que ya está: «Guardar» (`Acomodando…` mientras sube) y «Dejarla como estaba» (el `close` de hoy); con una foto nueva se queda «Usar así» / «Cancelar». Al abrirse, el foco va al `div role="group"` del recortador (`tabIndex={-1}`), como hoy lo pone la hoja; al cerrarse, a `returnFocus` (el botón «Acomodar» o el de elegir). `useEffect(() => { onRecortando?.(!!source); return () => onRecortando?.(false); }, [source])` (la limpieza cubre que se desmonte a medio acomodar: cambiar de foto, o pasar de la columna a la hoja al cerrar el menú o cambiar la letra; lo que se estaba acomodando se pierde sin guardar, como hoy al cerrar la hoja). Sin `enLinea`, nada cambia (la ficha, Mi perfil y el celular siguen con la hoja). Los valores del recortador no cambian (no se rediseña por dentro); el ancho lo da la columna de 404.

- [ ] **Paso 2: la página.** `page.tsx`: `PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Tu" highlight="galería"` sin `description` (D-54); quitar `suggestion` y `FALLBACK_SUGGESTION` (ya no hay sugerencia de descripción).

- [ ] **Paso 3: guardar al elegir.** En `gallery-editor.tsx`, el estado de cada foto pasa a `{ saved: Values; version: number | null; photo: Urls }` (sin `value` aparte: no hay nada sin guardar), `selected` pasa a `number | null` (nada elegido al llegar; al cambiar de página en la pista, `null`), y la barra de guardar, `saveAll`, «Descartar» y la descripción se van. Lo nuevo:

```tsx
  const listo = useListoPublicar();
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<{ slot: number; message: string } | null>(null);
  /** La foto que chocó con un cambio de otra persona: «Guardar lo mío» la vuelve a mandar. */
  const [choque, setChoque] = useState<{ slot: number; photoId: string; photo: Urls; how: PhotoChange } | null>(null);

  /** Elegir o acomodar una foto la guarda al momento (dibujo: subiendo → listo, acomodar → acomodada). La descripción del lugar no cambia. */
  async function guardarFoto(n: number, photoId: string, photo: Urls, how: PhotoChange, force = false) {
    const s = latest.current[n];
    const label = slots.find((x) => x.slot === n)!.label;
    setSaving(n);
    setError(null);
    try {
      const r = await saveGallerySlotAction(n, { photoId, alt: s.saved.alt }, s.version, force);
      if (r.ok) {
        patch(n, (x) => ({ ...x, saved: r.data.value, version: r.data.version, photo }));
        setChoque(null);
        setFlash((f) => ({ ...f, [n]: (f[n] ?? 0) + 1 }));
        listo(how === 'acomodada' ? `Listo. Acomodaste la foto de «${label}».` : `Listo. Cambiaste la foto de «${label}».`);
        return;
      }
      if (r.code === 'conflict') setChoque({ slot: n, photoId, photo, how });
      else setError({ slot: n, message: r.message });
    } catch {
      setError({ slot: n, message: NETWORK_ERROR });
    } finally {
      setSaving(null);
    }
  }
```

`loadLatest` se queda para «Ver lo nuevo» del choque (trae esa foto y borra `choque`). `PhotoChange` se importa de `@/components/photo-picker` (es el tipo de `how`; si tiene otro nombre, el de `onUploaded`).

- [ ] **Paso 4: lo de la foto elegida.** Un componente `Detalle` (en el mismo archivo) que se usa en la columna de la derecha (cuando la hay) y en una hoja (cuando no). Radio de la foto grande: 16 (`p5-v2.css:151`) = `rounded-[1rem]`; **no** `rounded-2xl`, que aquí mide 28 px (`globals.css:79`):

```tsx
function Detalle({ def, st, busy, error, choque, enLinea, recortando, onRecortando, onPhoto, onReload, onForce }: {
  def: Slot; st: SlotState; busy: boolean; error: string | null; choque: boolean;
  /** En la columna: «Acomodar» se pinta aquí (duda 12). En la hoja, `false`. */
  enLinea: boolean; recortando: boolean; onRecortando: (abierto: boolean) => void;
  onPhoto: (p: UploadedPhoto, how: PhotoChange) => void; onReload: () => void; onForce: () => void;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      {/* Mientras se acomoda en la columna, el recortador toma el lugar de la foto grande y del renglón de apoyo (dibujo, estado `acomodar`). */}
      {!(enLinea && recortando) && <>
      <span aria-hidden className={cn('block h-[14.375rem] overflow-hidden bg-arena lg:h-[17.5rem]', !def.square && 'rounded-[1rem]')}>
        {st.photo.url && <img src={st.photo.url} alt="" style={{ objectPosition: focusPosition(st.photo.focus) }} className="size-full object-cover" />}
      </span>
      {/* El error va solo (D-54): toma el lugar del renglón de apoyo. */}
      {choque ? (
        <ConflictNotice busy={busy} onReload={onReload} onForce={onForce} />
      ) : error ? (
        <div role="alert"><Notice tone="err">{error}</Notice></div>
      ) : (
        <p className="flex items-center gap-2 text-[0.875rem] text-muted-ink">
          <ImageIcon aria-hidden className="size-4 shrink-0 text-em" />
          De {def.minWidth.toLocaleString('es-MX')} puntos de ancho o más. JPG, PNG o WebP.
        </p>
      )}
      </>}
      <PhotoPicker
        purpose={def.purpose}
        aspect={def.aspect}
        frame={{ minWidth: def.minWidth, square: def.square }}
        label={def.label}
        labelHidden
        hidePreview
        hint=""
        changeText="Elegir otra foto"
        currentUrl={st.photo.url}
        disabled={busy}
        recrop={recropOf(st.saved.photoId, st.saved.photoId ? sources[st.saved.photoId] : null)}
        sheetEyebrow={def.label}
        recropLabel={`Acomodar ${def.label}`}
        recropAfter
        enLinea={enLinea}
        onRecortando={onRecortando}
        onUploaded={onPhoto}
      />
    </div>
  );
}
```

(`sources` y `remember` siguen como hoy; pasar `sources` por prop o dejar `Detalle` dentro del componente principal, como resulte más simple; `onPhoto` hace `remember(p.id, …)` y `void guardarFoto(n, p.id, { url: p.url, focus: p.focus }, how)`. Si `hint=""` pinta un renglón vacío, sumar a `PhotoPicker` que con `hint` vacío no pinte nada.)

- [ ] **Paso 5: el armado.** La columna se queda a 1024 con el menú abierto, como el dibujo (`p5-v2.css:164-165`): `ConLado` con `corte="bajo"`. Columna u hoja se decide **por el ancho del contenedor** (`SiHayLado`, el mismo corte que la rejilla), no por `useDesktop`: con `useDesktop`, entre 1024 y unos 1208 px (y a 1280 con letra «más grande») no se pintaba ni la hoja ni la columna y tocar una foto no abría nada. Sin columna (celular, 1024 con letra grande), la hoja. El `return` del principal:

```tsx
  const def = selected === null ? null : slots.find((s) => s.slot === selected)!;
  // En la columna, «Acomodar» se pinta ahí mismo y cambia el antetítulo (duda 12); en la hoja, abre la de PhotoPicker encima.
  const [recortando, setRecortando] = useState(false);
  const detalle = (enLinea: boolean) => def && (
    <Detalle def={def} st={state[def.slot]} busy={saving === def.slot} error={error?.slot === def.slot ? error.message : null} choque={choque?.slot === def.slot}
      enLinea={enLinea} recortando={recortando} onRecortando={setRecortando}
      onPhoto={(p, how) => { remember(p.id, { large: p.large, original: p.original, crop: p.crop }); void guardarFoto(def.slot, p.id, { url: p.url, focus: p.focus }, how); }}
      onReload={() => void loadLatest()} onForce={() => choque && void guardarFoto(choque.slot, choque.photoId, choque.photo, choque.how, true)} />
  );
  return (
    <ConLado
      ladoLabel="La foto elegida"
      enAngosto="no"
      corte="bajo"
      lado={
        def ? (
          <>
            <div>
              <p className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">{recortando ? 'Acomodar la foto de' : 'La foto de'}</p>
              <h2 ref={editorRef} tabIndex={-1} className="text-[1.625rem] leading-[1.15] outline-none">{def.label}</h2>
            </div>
            <SiHayLado hay>{detalle(true)}</SiHayLado>
          </>
        ) : (
          <div className="flex flex-col items-center py-14 text-center">
            <Arco icon={<ImageIcon />} />
            <h2 className="text-2xl">Toca una foto</h2>
          </div>
        )
      }
    >
      {/* Angosta (≤ 46rem de contenedor; dibujo: d-main ≤ 820), la pista a todo lo ancho (p5-v2.css:165). */}
      <Pista label="Página" className="self-stretch @min-[46rem]:self-start" options={GALLERY_PAGES.map((p) => ({ value: p.key, label: p.label }))} value={page} onChange={(p) => { setPage(p); setSelected(null); }} />
      {/* El plano: relleno 16, radio 24 (`rounded-card`; aquí `rounded-3xl` mide 33,6 px), hueso, 10 entre fotos (p5-linea.css:363). */}
      <section aria-label={`Las fotos de ${pageLabel(page)}`} className="@container/plano flex flex-col gap-2.5 rounded-card bg-hueso p-4">
        <PageMap page={page} tile={tile} />
      </section>
      <SiHayLado hay={false}>
        <Sheet open={!!def} onOpenChange={(o) => !o && setSelected(null)} eyebrow={def ? `En la página de ${pageLabel(def.page)}` : undefined} title={def?.label ?? ''} icon={<ImageIcon className="size-6" />}
          footer={<Button variant="ghost" onClick={() => setSelected(null)}>Cerrar</Button>}>
          {detalle(false)}
        </Sheet>
      </SiHayLado>
    </ConLado>
  );
```

`page` es un estado nuevo (`useState<GalleryPage>(slots[0].page)`): hoy la página sale de la foto elegida, y ahora puede no haber elegida. `Pista`, `Arco`, `Notice` (`@/components/kit/notice`), `ConLado` y `SiHayLado` (`@/components/kit/con-lado`), `Sheet`, `ImageIcon` (`Image` de lucide, importado como `ImageIcon`); `useDesktop` ya no se importa aquí. Con una foto elegida, si el contenedor cambia de ancho (abrir o cerrar el menú, cambiar la letra), la foto sigue elegida y pasa de la columna a la hoja o al revés.

El plano se acomoda por **su** ancho, no por el de la ventana: con la columna a 1024 mide lo de un celular y va como en celular (`p5-v2.css:165`: las fotos a lo ancho, el texto a todo lo ancho). En `PageMap`, cada `lg:` (`gallery-editor.tsx:422`, `:448`, `:471`: `lg:grid-cols-2`, `lg:items-center`, `lg:max-w-[240px]`, `lg:max-w-[260px]`) pasa a `@min-[22rem]/plano:` (dos columnas cuando el plano mide 352 px o más: 1024 con el menú cerrado sí, 1024 con el menú abierto no). `Lines` no cambia.

- [ ] **Paso 6: cada foto del plano.** `Tile` sin `dirty` ni `noAlt`; su `aria-label` es `def.label` y `aria-pressed={on}`; con foto, radio 16 (`p5-v2.css:151`: `rounded-[1rem]`, como hoy `rounded-[16px]`; **no** `rounded-2xl`, que aquí mide 28 px) salvo `def.square`; la elegida con el anillo tierra por dentro: `after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_3px_var(--em)] after:opacity-0 after:transition-opacity after:duration-200 after:ease-ui motion-reduce:after:transition-none` y `on && 'after:opacity-100'` (en lugar de `shadow-[0_0_0_3px_var(--em)]`); su nombre, una pastilla abajo a la izquierda, visible solo elegida, al pasar el ratón en computadora o con foco: `<small className="absolute bottom-2 left-2 z-1 max-w-[calc(100%-1rem)] truncate rounded-full bg-[rgba(255,253,248,.94)] px-2.5 py-1 text-xs font-medium text-ink opacity-0 transition-opacity ease-ui group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" data-on={on || undefined}>{def.label}</small>` con `data-[on]:opacity-100`; la foto se acerca a 1,05 al pasar el ratón (`group-hover:scale-[1.05]`, 0,25 s; hoy 1,03 y 0,8 s). Sin foto, se queda la caja punteada de hoy. Al apretar, `active:scale-[.98]`. **La transición:** en Tailwind 4, `scale-*` y `translate-*` mueven las propiedades `scale` y `translate`, no `transform`: una `transition-[transform]` no las anima. Usar `transition-transform` (que en Tailwind 4 cubre `transform, translate, scale, rotate`, como hoy en `gallery-editor.tsx:391`) o `transition-[scale]`, con `duration-250 ease-ui motion-reduce:transition-none` (la curva de la alumna, decisión 12); lo mismo para el `active:scale-[.98]` del botón.

- [ ] **Paso 7:** `P exec tsc --noEmit -p .` · `P lint` · `P test` → sin errores (si `tests/gallery.test.ts` probaba algo de la descripción en la pantalla, ajustarlo; el servidor no cambia).

- [ ] **Paso 8: comprobación visual (en fila).** Dibujo: `DIB galeria-cel galeria-pc galeria-cel,p.galeria.paso=elegida#galeria-cel-hoja galeria-pc,p.galeria.paso=elegida#galeria-pc-elegida galeria-pc,p.galeria.paso=error#galeria-pc-error galeria-pc,p.galeria.paso=listo#galeria-pc-listo galeria-pc,p.galeria.paso=acomodar#galeria-pc-acomodar`. App: `P red panel` (`galeria.png`) y 768. La pista no parte en dos renglones a 390 (D-49): si no cabe, va a todo lo ancho con menos relleno (`p5-v2.css:173`). Además, con el servidor de pruebas (como el punto 3 de «Cómo se cierra cada tarea de pantalla»; estas piden tocar una foto, así que se hacen en el navegador y se guardan en `fidelidad/5a/`; las automáticas las suma la 5.8 —captura `galeria-elegida` y la prueba de 1024—):
  - **1024 con el menú abierto y una foto elegida** (`galeria-1024-elegida`): la columna se queda con la foto y su «Elegir otra foto»; el plano va como en celular (fotos a lo ancho) y la pista a todo lo ancho. Se mira junto a `galeria-pc,p.galeria.paso=elegida` del dibujo.
  - **1024 y 1280 con la letra «más grande»** (`data-letra="mas-grande"` en `html`, o elegida en Mi cuenta), con una foto elegida: a 1024 no cabe la columna y la foto se abre en la hoja; a 1280, en la columna. En ningún ancho tocar una foto deja de abrir algo.
  - **1280 y 1024 con el menú abierto, «Acomodar» en la columna** (`galeria-pc-acomodar`): el antetítulo dice «Acomodar la foto de», el recortador toma el lugar de la foto grande, el renglón de apoyo y los botones; «Guardar» la guarda y sale el «Listo. Acomodaste la foto de «…».» con «Publicar»; «Dejarla como estaba» regresa a la foto con el foco en «Acomodar». Nada se corta en los 404 de la columna. Se mira junto a `galeria-pc-acomodar` del dibujo.
  - **768** con una foto elegida (la columna o la hoja, según quepa) y con el error.
  - **390, hoja sobre hoja:** con la hoja de la foto abierta, «Acomodar» abre la hoja de `PhotoPicker` (`photo-picker.tsx:299`) encima. Revisar: el foco entra a la de arriba y al cerrarla vuelve a «Acomodar»; arrastrar la foto mueve el recorte y no la hoja de abajo; Escape cierra solo la de arriba; el velo no se oscurece doble.

  **Conteo D-54:**

  | Renglón | ¿Se queda? | Por qué |
  |---|---|---|
  | «Las fotos de tu página, acomodadas como se ven. Las del equipo se cambian en Equipo.» | No (interpretación de Claude) | La primera parte se ve; la segunda no evita perder nada |
  | «Toca una foto para cambiarla.» (bajo el plano) | No | La columna de la derecha ya dice «Toca una foto» (y en celular se descubre al tocar) |
  | «Se recorta sola a su marco, al centro. Con «Acomodar» eliges qué parte se ve.» | No (ya decidido, lista junta, «Ya decididas») | Se descubre con «Acomodar»; si el usuario lo quiere de vuelta, se pone |
  | La ayuda del recortador en la columna («Muévela, acércala o aléjala dentro de su marco.», la `description` de hoy) | Sí | El dibujo trae la suya (`b1-pie`); dice cómo se usa, también con el teclado |
  | «De 1,200 puntos de ancho o más. JPG, PNG o WebP.» | Sí | Evita subir una foto que se rechaza |

  **Efectos:** las fotos del plano entran una tras otra (`p5-v2.css:239-244`, con `Entra` en cada renglón del plano); la elegida enciende su anillo (0,2 s); al pasar el ratón la foto se acerca; al apretar se hunde; la foto grande aparece al cambiar (`p5-v2.css:266`: aparecer, 0,25 s); el recortador entra en la columna al tocar «Acomodar» (la clase `rise` del 4.3); la hoja sube en celular.

- [ ] **Paso 9: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/panel/galeria src/components/photo-picker.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.6: Galería con la pista, el plano de verdad, la elegida en tierra y sin texto por foto; guarda al elegir"
```

---

##### Task 5.7: Publicar (`publicar`)

**Depende de:** 5.1.

**Files:**
- Create: `src/lib/publish/area.ts`, `tests/publish-area.test.ts`
- Modify: `src/components/publish/publish-review.tsx`, `src/components/publish/change-list.tsx`, `src/components/publish/history-list.tsx`, `src/components/publish/publish-states.tsx`
- Modify (servidor, sin migración; lista junta, duda 11): `src/lib/publish/history.ts` (cuenta los cambios de cada publicación), `src/lib/publish/view-types.ts` (`PublicationRow.cambios`), `src/lib/publish/messages.ts` (`publicationCountText`), `src/app/panel/publicar/actions.ts` (`historyAction` pasa `cambios`), `tests/publish-history.test.ts`

**Dibujo:** `p5-linea.js:211-224`; valores: renglón `libre-d.css:93-100` (64 alto, 14 de separación, línea fina, 16/14), el botón `p5-linea.css:126-127` (al centro, 18 arriba y 12 abajo, al menos 230 de ancho), la tarjeta al día `p5-linea.css:123-125` (36 20 de relleno, título 24, texto 15), el arco `p5-linea.css:14-17`, la liga de abajo `p5-linea.css:60`.

- [ ] **Paso 1: la prueba que falla** (`tests/publish-area.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { areaDe, detalleDe } from '@/lib/publish/area';

describe('areaDe', () => {
  it('cada cambio es de Estudio, Equipo o Galería', () => {
    expect(areaDe({ kind: 'setting', key: 'contacto', field: 'telefono' })).toBe('Estudio');
    expect(areaDe({ kind: 'member', id: 'x', field: 'bio' })).toBe('Equipo');
    expect(areaDe({ kind: 'visible', id: 'x' })).toBe('Equipo');
    expect(areaDe({ kind: 'order' })).toBe('Equipo');
    expect(areaDe({ kind: 'gallery', slot: 3, field: 'photo' })).toBe('Galería');
  });
});

describe('detalleDe', () => {
  it('la parte, cuándo y quién, sin huecos', () => {
    expect(detalleDe({ target: { kind: 'order' }, when: 'Ayer', who: 'Ximena' })).toBe('Equipo · Ayer · Ximena');
    expect(detalleDe({ target: { kind: 'gallery', slot: 1, field: 'photo' }, when: null, who: null })).toBe('Galería');
  });
});
```

- [ ] **Paso 2:** `P test tests/publish-area.test.ts` → FAIL.

- [ ] **Paso 3: el código** (`src/lib/publish/area.ts`)

```ts
import type { ChangeTarget } from './diff';

export type Area = 'Estudio' | 'Equipo' | 'Galería';

/** De qué parte de «Tu página» es un cambio (dibujo CAM5, p5-linea.js:209). */
export function areaDe(t: ChangeTarget): Area {
  if (t.kind === 'setting') return 'Estudio';
  if (t.kind === 'gallery') return 'Galería';
  return 'Equipo';
}

/** «Estudio · Hoy, 8:40 AM · Ximena» (dibujo, p5-linea.js:218). */
export function detalleDe(c: { target: ChangeTarget; when: string | null; who: string | null }): string {
  return [areaDe(c.target), c.when, c.who].filter(Boolean).join(' · ');
}
```

- [ ] **Paso 4:** `P test tests/publish-area.test.ts` → PASS.

- [ ] **Paso 5: cada cambio, un renglón.** `change-list.tsx`: `ChangeCard` pasa a renglón y entra uno tras otro al llegar (la clase `rise` del 4.3 con su lugar en `--i`, hasta 4; `ChangeList` le pasa `index`): `<li data-change-id … tabIndex={-1} className="rise flex min-h-16 items-center gap-3.5 border-t border-line py-2.5 first:border-t-0 outline-none focus-visible:ring-2 focus-visible:ring-(--em)" style={{ '--i': Math.min(index, 4) } as React.CSSProperties}>`: el ícono en círculo de su parte (`MapPin` Estudio, `Users` Equipo, `Image` Galería; 40, marfil, línea fina), `<span className="flex min-w-0 flex-1 flex-col leading-[1.35]"><b className="font-medium">{c.summary}</b><em className="text-[0.875rem] not-italic text-muted-ink">{detalleDe(c)}</em></span>` y, si `canRevert && c.canRevert`, un botón de texto «Regresar» (`<Button variant="link">`, la liga `c-tx` del dibujo; `aria-label={\`Regresar: ${c.summary}\`}`) que llama `onAsk(c)` (no regresa todavía). Fuera el antes y el ahora (`SideBox`, `photoAlt` se quedan exportados si otra prueba los usa; si no, se borran) y `WhoMark`. `ChangeList` cambia la prop `onRevert` por `onAsk`.

- [ ] **Paso 6: «¿Regresar este cambio?».** En `publish-review.tsx`, un estado `const [preguntar, setPreguntar] = useState<ChangeView | null>(null);` y la hoja (`p5-linea.js:220`):

```tsx
<Sheet
  open={!!preguntar}
  onOpenChange={(o) => !o && setPreguntar(null)}
  title="¿Regresar este cambio?"
  icon={<Undo2 className="size-6" />}
  footer={
    <>
      <Button onClick={() => { const c = preguntar!; setPreguntar(null); onRevert(c); }}>Sí, regresarlo</Button>
      <Button variant="secondary" onClick={() => setPreguntar(null)}>No, dejarlo</Button>
    </>
  }
>
  {preguntar && (
    <div className="flex flex-col gap-1.5 rounded-card bg-surface px-[1.125rem] py-4 text-[0.9375rem] leading-[1.45] shadow-card">
      <p className="font-sans text-xs font-semibold tracking-[.2em] text-muted-ink uppercase">{areaDe(preguntar.target)}</p>
      <p>{preguntar.summary}</p>
    </div>
  )}
</Sheet>
```

El regreso y su «Deshacer» son los de hoy (`publish-provider.tsx:239-264`); el foco después de regresar también (`pendingFocus`).

- [ ] **Paso 7: la pantalla.** `PublishPageHead`: siempre `<PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Publicar" />` (el número va en la tarjeta); `useReviewTitle` devuelve siempre `'Publicar'`. El cuerpo de `PublishReview`, con su `@container` de hoy y dos columnas a partir de `@min-[56rem]` (cabe también en el panel lateral de 480, donde va en una):

```tsx
  const fallo = !!failure || (!running && !!view.lastFailed);
  const cambios = (
    <section className="rise flex flex-col rounded-card bg-surface p-5 shadow-card lg:p-6">
      <h2 ref={intro} tabIndex={-1} className="text-[1.625rem] leading-tight outline-none">
        {view.count === 1 ? '1 cambio por publicar' : `${view.count} cambios por publicar`}
      </h2>
      <ChangeList changes={view.changes} busy={busy || view.readOnly} canRevert={!running} onAsk={setPreguntar} />
      {/* El error va solo (D-54): en lugar del renglón de apoyo. */}
      {/* En tierra, con la pieza de la 4.6 (decisión 13). */}
      {invalid.length > 0 ? (
        <div role="status" className="mt-3">
          <Notice tone="err">
            {invalidSettingsMessage(invalid)} <Link href="/panel/estudio" className="underline">Revisar Estudio</Link>
          </Notice>
        </div>
      ) : fallo ? (
        <div role="alert" ref={failHeading} tabIndex={-1} className="mt-3 outline-none">
          <Notice tone="err">No se pudo publicar. Tus cambios siguen guardados: vuelve a intentar.</Notice>
        </div>
      ) : null}
      <div className="mt-[1.125rem] mb-3 flex justify-center">
        <Button className="min-w-[14.375rem]" disabled={disabled || !!running} loading={busy || !!running} onClick={() => void publish()}>
          {busy || running ? 'Publicando…' : publishButtonText(view.count)}
        </Button>
      </div>
      {view.readOnly ? (
        <p className="text-center text-[0.875rem] text-muted-ink">{VIEW_AS_NO_PUBLISH}</p>
      ) : (
        !fallo && invalid.length === 0 && (
          <p className="flex items-center justify-center gap-2 text-[0.875rem] text-muted-ink">
            <Clock aria-hidden className="size-4 shrink-0 text-em" /> Tarda un par de minutos en verse en tu página.
          </p>
        )
      )}
    </section>
  );
  let centro: React.ReactNode;
  if (outcome?.type === 'ok') centro = <Done items={outcome.items} when={outcome.when} path={outcome.path} onBack={clearOutcome} />;
  else if (view.count === 0 && !view.running) centro = <UpToDate view={view} ref={upToDate} />;
  else centro = cambios;
  const alDia = outcome?.type === 'ok' || (view.count === 0 && !view.running);
  return (
    <div ref={box} className="@container">
      <p aria-live="polite" className="sr-only">{view.running && outcome?.type !== 'ok' ? 'Publicando tu página…' : ''}</p>
      <div className="flex flex-col gap-4 @min-[56rem]:grid @min-[56rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[56rem]:items-start @min-[56rem]:gap-8">
        <div className="min-w-0">{centro}</div>
        <div className="flex min-w-0 flex-col gap-4 @min-[56rem]:sticky @min-[56rem]:top-6">
          <HistoryList />
          {!alDia && (
            <a href={SITE_URL} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center gap-1.5 text-em">
              <Globe aria-hidden className="size-4" /> Ver mi página
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          )}
        </div>
      </div>
      {/* la hoja «¿Regresar este cambio?» del paso 6 */}
    </div>
  );
```

Se van: la nota de «Describir la foto» (`missing`), la tarjeta «Listo para salir» (`SummaryCard`), el botón pegado abajo (`useStickyHeight`, `stickyBar`), `Failed` y `Publishing` con sus pasos (`PublishSteps`): el dibujo los cambia por el botón «Publicando…» y el error en una frase. `failHeading` toma el foco una vez por falla con el `claimFailure` de hoy (su `useRef` pasa a `HTMLDivElement`; importar `Notice` de `@/components/kit/notice`). `steps.ts` y su prueba se quedan (sin uso en pantalla; se limpian en el paso 6 de la base, «unir piezas»).

- [ ] **Paso 7b: cuántos cambios llevó cada publicación (servidor, sin migración).** El dibujo pone «Publicación 6 · 25 de noviembre · 4 cambios» (`p5-linea.js:211-216`; lista junta, duda 11). Ese número no se guarda (`publication` tiene `snapshot`, `status`, `requestedBy` y fechas; `src/db/schema/publish.ts`), pero cada publicación guarda la copia completa de lo que salió: se cuenta **al leer**, comparando su copia con la de la publicación **lista** anterior con el mismo `diffSite` que arma «cambios por publicar». Sin columna ni tabla nueva. Una que falló cuenta lo que intentó publicar y no mueve la base (la siguiente se compara con la última lista). El arranque no lleva número. Cuenta también lo que cambió Soporte (la bitácora, `service.ts:132-138`, no lo cuenta a quien no es Soporte): es lo que de verdad salió; se dice en la revisión de la tarea.

  1. La prueba que falla, en `tests/publish-history.test.ts` (arriba, `import { diffSite } from '@/lib/publish/diff';`, `import { contarCambios } from '@/lib/publish/history';` y las fábricas `foto`, `persona` y `base()` copiadas de `tests/publish-diff.test.ts:6-24`):

```ts
describe('contarCambios', () => {
  it('cada publicación contra la lista anterior; la que falló no mueve la base; el arranque sin número', () => {
    const a = base();
    const b = structuredClone(a);
    b.equipo[0].bio = 'Otra presentación';
    const c = structuredClone(b);
    c.equipo[1].bio = 'Otra más';
    c.equipo[2].bio = 'Y otra';
    const n = contarCambios(
      [
        { numero: 4, status: 'lista', snapshot: c, startup: false },
        { numero: 3, status: 'fallo', snapshot: c, startup: false },
        { numero: 2, status: 'lista', snapshot: b, startup: false },
        { numero: 1, status: 'lista', snapshot: a, startup: true },
      ],
      null,
    );
    expect(diffSite(a, b).length).toBeGreaterThan(0);
    expect(n.get(1)).toBeNull();
    expect(n.get(2)).toBe(diffSite(a, b).length);
    expect(n.get(3)).toBe(diffSite(b, c).length);
    expect(n.get(4)).toBe(diffSite(b, c).length);
  });
  it('la más vieja de la lista se compara con la lista de antes (base); sin copia que comparar, sin número', () => {
    const a = base();
    const b = structuredClone(a);
    b.equipo[0].bio = 'Otra presentación';
    expect(contarCambios([{ numero: 9, status: 'lista', snapshot: b, startup: false }], a).get(9)).toBe(diffSite(a, b).length);
    expect(contarCambios([{ numero: 7, status: 'lista', snapshot: {}, startup: false }], a).get(7)).toBeNull();
    expect(contarCambios([{ numero: 8, status: 'lista', snapshot: b, startup: false }], null).get(8)).toBeNull();
  });
});
```

  2. `P test tests/publish-history.test.ts` → FAIL (`contarCambios` no existe).
  3. En `src/lib/publish/history.ts` (suma `and`, `lt` al `import` de `drizzle-orm`, `import { diffSite } from './diff';` e `import type { SiteSnapshot } from './site';`):

```ts
/** ¿Se puede comparar? Las copias de las pruebas viejas (`{}`) no traen equipo ni galería y `diffSite` se rompería. */
const esCopia = (s: unknown): s is SiteSnapshot => !!s && Array.isArray((s as SiteSnapshot).equipo) && Array.isArray((s as SiteSnapshot).galeria);

/**
 * «· N cambios» de cada publicación (dibujo, p5-linea.js:211-216), contado al leer y sin columna nueva: su copia contra la
 * de la publicación lista anterior. `filas`, de la más nueva a la más vieja; `base`, la copia lista de antes de la más vieja.
 * El arranque, o sin copia que comparar, da null (la pantalla no pone número).
 */
export function contarCambios(filas: { numero: number; status: string; snapshot: unknown; startup: boolean }[], base: unknown): Map<number, number | null> {
  const out = new Map<number, number | null>();
  let antes = base;
  for (const f of [...filas].reverse()) {
    out.set(f.numero, f.startup || !esCopia(antes) || !esCopia(f.snapshot) ? null : diffSite(antes, f.snapshot).length);
    if (f.status === 'lista') antes = f.snapshot;
  }
  return out;
}
```

  y `listPublications` suma `snapshot: publication.snapshot` a su `select`, busca la base (una consulta más) y devuelve `cambios` sin la copia:

```ts
  const filas = rows.map(({ requestedBy, ...r }) => ({ ...r, byName: r.byName ?? null, startup: requestedBy === null }));
  const vieja = filas.at(-1)?.numero;
  const [antes] =
    vieja === undefined
      ? []
      : await db.select({ snapshot: publication.snapshot }).from(publication).where(and(eq(publication.status, 'lista'), lt(publication.numero, vieja))).orderBy(desc(publication.numero)).limit(1);
  const cambios = contarCambios(filas, antes?.snapshot ?? null);
  return filas.map(({ snapshot: _copia, ...r }) => ({ ...r, cambios: cambios.get(r.numero) ?? null }));
```

  (Son 8 copias como máximo, `HISTORY_SIZE`, y solo se leen al abrir Publicar.) En `view-types.ts`, `PublicationRow` suma `cambios: number | null`; en `actions.ts`, `historyAction` pasa `cambios: r.cambios`. En `src/lib/publish/messages.ts`, junto a `publicationByText`:

```ts
/** El final del renglón de una publicación: «4 cambios» (dibujo); el arranque y la que está saliendo lo dicen con palabras. */
export function publicationCountText(r: { startup: boolean; status: string; cambios: number | null }): string | null {
  if (r.startup) return 'Publicación de arranque';
  if (r.status === 'publicando') return 'Publicando…';
  if (r.cambios === null) return null;
  return r.cambios === 1 ? '1 cambio' : `${r.cambios} cambios`;
}
```

  y su caso en `tests/publish-history.test.ts` (`'4 cambios'`, `'1 cambio'`, arranque, publicando y `null`).
  4. `P test tests/publish-history.test.ts` → PASS (las pruebas de hoy siguen: no miran `cambios`).

- [ ] **Paso 8: al día y recién publicado.** En `publish-states.tsx`:
  - `UpToDate`: tarjeta `rise flex flex-col items-center gap-1.5 rounded-card bg-surface px-5 py-9 text-center shadow-card` con `<Arco enTarjeta icon={<Check />} />`, `<h2 ref={ref} tabIndex={-1} className="text-2xl leading-tight outline-none">Tu página está al día</h2>`, si hay `view.lastDone` `<p className="mb-2.5 text-[0.9375rem] text-muted-ink">Última publicación: {view.lastDone.when}.</p>` y «Ver mi página» como botón secundario con `Globe` (enlace a `SITE_URL`, se abre en otra pestaña). Sin el texto «No hay cambios por publicar…» (D-54) y sin `HistoryList` adentro (ya va a la derecha).
  - `Done`: la misma tarjeta con «Ya va en camino» y «Tarda un par de minutos en verse en lumapilates.mx.»; el título toma el foco al llegar (como hoy); se queda el botón de `onBack` que ya tenía (lo usa el panel lateral).
  - `history-list.tsx`: tarjeta `rounded-card bg-surface p-5 shadow-card`, título «Lo que se ha publicado» con letra de antetítulo, y cada publicación un renglón como los de los cambios: ícono en círculo por cómo terminó (`Check` lista, `CircleAlert` falló, `Loader2` girando publicando; los tres en tierra, `text-em`, sin verde ni café ni rojo: decisión 13; su texto en `sr-only`), `<b>Publicación {r.numero}</b>` y `<em>{[capital(r.when), publicationCountText(r)].filter(Boolean).join(' · ')}</em>` («Hoy, 8:55 AM · 3 cambios», como el dibujo; el número lo da el paso 7b). Quitar `mx-auto max-w-[640px]` y el `import` de `publicationByText` si queda sin uso en el archivo (la función se queda: la usa su prueba).

- [ ] **Paso 9:** `P exec tsc --noEmit -p .` · `P lint` · `P test` → sin errores (si `tests/publish-*.test.ts` importaba algo que se fue de la pantalla, ajustarlo; la lógica de `follow.ts` y del proveedor no cambia).

- [ ] **Paso 10: comprobación visual (en fila).** Dibujo: `DIB publicar-cel publicar-pc publicar-cel,p.publicar.paso=regresar#publicar-cel-regresar publicar-pc,p.publicar.paso=publicando#publicar-pc-publicando publicar-pc,p.publicar.paso=error#publicar-pc-error publicar-pc,p.publicar.paso=listo#publicar-pc-listo publicar-pc,p.publicar.paso=aldia#publicar-pc-aldia`. App: `P red panel` (`publicar.png`) y 768; abrir también el panel lateral de revisar desde el Inicio en computadora (lo monta la 3.5 con `PublishReview`) y ver que en 480 va en una columna.

  **Conteo D-54:**

  | Renglón | ¿Se queda? | Por qué |
  |---|---|---|
  | «Revísalos con calma. Lo que no quieras…» (bajo el título, hoy) | No | El dibujo no lo trae; cada renglón tiene «Regresar» |
  | «Tarda un par de minutos en verse en tu página.» | Sí (interpretación de Claude) | Evita creer que falló y volver a publicar |
  | La explicación de qué vuelve a ser al regresar (dibujo, en la hoja) | No (interpretación de Claude) | Se deshace con «Deshacer» |
  | «Última publicación: …» (al día) | Sí | Lo trae el dibujo y responde «¿cuándo fue?» sin buscar |
  | «No hay cambios por publicar. Lo que edites aparecerá aquí…» (hoy) | No | Anuncia lo que se descubre |
  | «Puedes seguir en otra cosa. Te avisamos cuando termine.» (hoy, publicando) | No | El dibujo no lo trae; el aviso llega solo |

  **Efectos:** los renglones entran uno tras otro (la clase `rise` de hoy con `--i`); el renglón regresado se va con el `layout` de Motion; la hoja sube; el error se mece; el botón se hunde al apretar.

- [ ] **Paso 11: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/publish/area.ts tests/publish-area.test.ts src/components/publish src/lib/publish/history.ts src/lib/publish/view-types.ts src/lib/publish/messages.ts src/app/panel/publicar/actions.ts tests/publish-history.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.7: Publicar con la lista de cambios, Regresar que pregunta y lo publicado a la derecha con cuántos cambios llevó cada una"
```

---

##### Task 5.8: Pruebas de navegador, capturas nuevas y red

**Depende de:** 5.2 a 5.7 unidas en la rama, y 5.10 (al juntar: las dos tocan `capturas-panel.spec.ts`). **En fila** (navegador, contenedor), en la tanda C2: **antes de unir la D** (con D a G en la rama no podría cerrar en verde) y mucho antes de la 5.22 (tocan `contenido`, `publicar` y `usuarios.spec.ts`; qué cubre cada una, en la tabla «Tareas» del paso 5).

**Files:**
- Modify: `tests/e2e/contenido.spec.ts`, `tests/e2e/publicar.spec.ts`, `tests/e2e/usuarios.spec.ts`, `tests/e2e/accesibilidad.spec.ts`, `tests/e2e/helpers.ts`, `tests/e2e/capturas-panel.spec.ts`, `tests/e2e/publicar-coach.spec.ts`, `tests/e2e/acomodar-ciclo.spec.ts`, `tests/e2e/arrastre.spec.ts`, `src/lib/messages.ts`

- [ ] **Paso 1: correr y ver qué falla.**

Run: `E2E_PORT=3109 P test:e2e:hora "2026-12-09 11:00" --project=preparar --project=computadora --project=telefono contenido publicar usuarios accesibilidad inicio publicar-coach acomodar-ciclo arrastre capturas-panel`
Expected: fallan las de Estudio, Equipo (flechas en computadora), la ficha (barra, quitar), Galería (descripción, barra), Publicar (regresar, títulos), las que buscan «Usuarios», `publicar-coach` y `acomodar-ciclo` (barra y quitar), `arrastre` y la captura de la hoja a 390 («Ver cómo se ve» ya no existe).

- [ ] **Paso 2: lo que cambia en las pruebas** (selector de hoy → de ahora):

| Hoy | Ahora |
|---|---|
| `getByRole('region', { name: 'Contacto' })` + campo + `getByRole('button', { name: 'Guardar cambios' })` | `getByRole('button', { name: 'Cambiar contacto' })` → `getByRole('dialog', { name: 'Contacto' })` + campo + `getByRole('button', { name: 'Guardar' })` |
| `getByText(SAVED_FOR_PUBLISH, { exact: true })` | `getByText(\`Listo. ${SALE_AL_PUBLICAR}\`, { exact: true })` (de `src/components/publish/listo-publicar`) |
| switch «Es el mismo número» | switch «WhatsApp es el mismo número» |
| `getByRole('complementary', { name: 'Vista previa' })` con `+52 998 000 3333` | el pie no enseña el número: comprobar el valor en la tarjeta «Contacto» (renglón WhatsApp) |
| «Enlace para reservar» | ya no está en la pantalla: la prueba que lo cambiaba se quita |
| Equipo en computadora: `button 'Subir a …'` / `'Bajar a …'` | asa con el teclado: `getByRole('button', { name: 'Mover a Ximena' }).focus()`, `Space`, `ArrowDown`, `Space` |
| ficha: barra «Guardar cambios» / «Descartar» / «Deshacer» | botón «Guardar» al final de la pantalla (`BotonGuardar`); la prueba de «Descartar y Deshacer» de la ficha se quita |
| ficha: «Quitar del equipo» + «Deshacer» | «Quitar del equipo» → hoja «¿Quitar a … del equipo?» → «Sí, quitar del equipo» → en `/panel/equipo` sin esa persona y el «Listo» con «Publicar» |
| ficha en celular: «Ver su tarjeta» y su hoja (`contenido.spec.ts:302-305`) | se quita: el dibujo de celular no trae vista previa (5.5, paso 9) |
| `getByLabel('Bio', { exact: true })` (`contenido.spec.ts:311`, `:331`, `:660`, `:889`) | `getByLabel('Presentación', { exact: true })` |
| `getByText('Oculta de tu página.')` (`:342`, `:350`) | se quita: lo dice el interruptor (D-54); comprobar que el interruptor de mostrarla en la página quedó apagado (`not.toBeChecked()`, con el nombre que le dé la 5.5) |
| `toHaveAccessibleDescription('Guarda o descarta tus cambios para quitarla del equipo.')` (`:427`) | `toHaveAccessibleDescription('Guarda tus cambios antes de quitar del equipo.')` |
| ordenar en celular: `button 'Mover a Ximena'` visible (`:465`) | en celular ya no hay asa (5.4, como el dibujo): con «Cambiar el orden», las flechas `button 'Subir a …'` / `'Bajar a …'`; el asa solo en computadora |
| «Acomodar la foto» (`:472+`) en el proyecto `telefono` | antes de «Acomodar», tocar la foto para abrir su hoja (`getByRole('dialog', { name: … })`) y buscar «Acomodar …» dentro; la de `PhotoPicker` abre encima |
| «Acomodar la foto» de Galería en `computadora` (`dialog 'Acomodar la foto'`) | en la columna, sin hoja (5.6, paso 1b): `getByRole('complementary', { name: 'La foto elegida' }).getByRole('group', { name: 'Acomodar la foto: …' })`, «Guardar» → «Listo. Acomodaste la foto de «…».»; «Dejarla como estaba» regresa a la foto. La ficha sigue con la hoja |
| `publicar-coach.spec.ts`: importa `ensureGalleryDescribed` (`:6`); `region 'Contacto'` + «Guardar cambios» + `SAVED_FOR_PUBLISH` (`:19-22`); `heading 'Publicando tu página…'` (`:27`, `:41`); `heading PUBLISH_DONE` (`:45`) | sin `ensureGalleryDescribed`; «Cambiar contacto» → hoja → «Guardar» → `Listo. ${SALE_AL_PUBLICAR}`; botón «Publicando…»; `heading 'Ya va en camino'` |
| `acomodar-ciclo.spec.ts`: la barra de la ficha (`:32-33`, «Guardar cambios» y `SAVED_FOR_PUBLISH`) y el quitar sin pregunta (`:45-46`) | el botón «Guardar» de la pantalla y `Listo. ${SALE_AL_PUBLICAR}`; «Quitar del equipo» → «Sí, quitar del equipo» |
| `arrastre.spec.ts` y la captura de la hoja a 390 de la 4.11 (`capturas-panel.spec.ts`): `button 'Ver cómo se ve'` de Estudio | `button 'Cambiar contacto'` → `dialog 'Contacto'` (la hoja que se arrastra y se fotografía es la de la tarjeta) |
| Galería: `getByLabel('Descripción')`, barra, «Usar sugerencia» | sin descripción: elegir foto → «Listo. Cambiaste la foto de «…». …»; la prueba de Deshacer de la galería se quita |
| Galería: `getByRole('region', { name: 'Galería, arriba Inicio' })` | tocar `getByRole('button', { name: 'Galería, arriba' })` y buscar en la columna `getByRole('complementary', { name: 'La foto elegida' })` (computadora) o en `getByRole('dialog')` (celular) |
| Publicar: `heading level 1 /^Vas a publicar/` | `heading level 1 'Publicar'` y `heading level 2 /cambios? por publicar$/` |
| Publicar: «Regresar a como está en la página» | `button 'Regresar: <resumen>'` → `dialog '¿Regresar este cambio?'` → «Sí, regresarlo» |
| Publicar: `heading 'Publicando tu página…'` | botón «Publicando…» |
| Publicar: `heading PUBLISH_DONE` | `heading 'Ya va en camino'` |
| `ensureGalleryDescribed` (helpers) y «se puede publicar: la foto sale como decorativa» | se quitan: la galería ya no tiene descripción ni la nota de Publicar |
| «Usuarios» en títulos o antetítulos | «Permisos» (la cuenta y la hoja) / «Quién entra al panel» (la lista) |

Ejemplo completo de la primera de Estudio, para copiar el modo:

```ts
test('teléfono y WhatsApp: un solo formato, y pueden ser distintos', async ({ page }, info) => {
  soloComputadora(info);
  await visit(page, '/panel/estudio');
  await page.getByRole('button', { name: 'Cambiar contacto' }).click();
  const hoja = page.getByRole('dialog', { name: 'Contacto' });
  await hoja.getByLabel('Teléfono').fill('+52 998 000 1111');
  const same = hoja.getByRole('switch', { name: 'WhatsApp es el mismo número' });
  await expect(same).toBeChecked();
  await same.click();
  await hoja.getByLabel('WhatsApp').fill('9980003333999');
  await expect(hoja.getByLabel('WhatsApp')).toHaveValue('998 000 3333');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(`Listo. ${SALE_AL_PUBLICAR}`, { exact: true })).toBeVisible();
  await expect(hoja).toBeHidden();
  const tarjeta = page.getByRole('region', { name: 'Contacto' });
  await expect(tarjeta).toContainText('+52 998 000 3333');

  await reload(page);
  await expect(page.getByRole('region', { name: 'Contacto' })).toContainText('+52 998 000 3333');
  // Se juntan otra vez (las demás pruebas cambian solo el teléfono).
  await page.getByRole('button', { name: 'Cambiar contacto' }).click();
  await page.getByRole('dialog', { name: 'Contacto' }).getByRole('switch', { name: 'WhatsApp es el mismo número' }).click();
  await page.getByRole('dialog', { name: 'Contacto' }).getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(`Listo. ${SALE_AL_PUBLICAR}`, { exact: true })).toBeVisible();
});
```

(La tarjeta es `region` porque la 5.3 le pone `role="region"` y `aria-labelledby` de su título.)

Pruebas nuevas, una por cosa nueva:
- Estudio: «No, dejarlo así» regresa lo escrito (abrir Contacto, escribir otro correo, «No, dejarlo así», volver a abrir: está el correo de antes).
- Estudio: con un dato malo, el error sale en la hoja y la hoja no se cierra.
- Estudio: si guardar falla por un dato, el foco queda en ese campo de la hoja.
- Galería (solo computadora; cambia datos comunes): elegir una foto guarda al momento y el «Listo» lleva a Publicar con «Publicar».
- Galería a 1024 con el menú abierto (`page.setViewportSize({ width: 1024, height: 900 })`): tocar una foto la abre en la columna (`complementary 'La foto elegida'` con «Elegir otra foto»); con `data-letra="mas-grande"` en `html`, la misma foto se abre en la hoja (`dialog`). En ningún caso tocar una foto deja de abrir algo.
- La ficha: «Invitar al panel» abre «Agregar persona» con su ficha elegida (`getByLabel(/ficha/i)` tiene su nombre) y su nombre ya escrito (`getByLabel('Nombre')` lo tiene); salir de ahí sin tocar nada no pregunta.
- La ficha: al llegar, el botón dice «Cambia algo primero» y está apagado; al cambiar la presentación dice «Guardar»; con un cambio sin guardar, tocar «Equipo» en las migas pregunta «¿Salir sin guardar?» (de la 4.8); a 390, la ✕ abre esa misma hoja (`getByRole('alertdialog' o 'dialog', { name: '¿Salir sin guardar?' })`, como la monte `ConfirmDialog`) y el navegador no saca su cuadro (`page.on('dialog')` no se llama).
- La ficha: «Quitar del equipo» → «No» no quita (la persona sigue en Equipo).
- Galería (solo computadora): «Acomodar» se pinta en la columna (fila de arriba) y «Dejarla como estaba» deja la foto como estaba, con el foco en «Acomodar».
- Publicar: después de publicar, el renglón nuevo de «Lo que se ha publicado» termina en «· N cambios» (`/· \d+ cambios?$/`).
- Agregar al equipo (hoja de computadora y pantalla de celular): sale el «Listo. Agregaste a … Sale en tu página cuando publiques.» con «Publicar».
- Publicar: «No, dejarlo» no regresa nada.

- [ ] **Paso 3: el mensaje viejo.** `grep -rn "SAVED_FOR_PUBLISH" src tests`. Si solo queda en `save-bar-context.tsx` (por omisión de la barra), se queda; si ya no lo usa nadie, se borra de `src/lib/messages.ts`.

- [ ] **Paso 4: capturas nuevas.** En `capturas-panel.spec.ts`, en el recorrido de la dueña, sumar los estados nuevos (una función `abrir` cada uno): `estudio-hoja` (tocar «Cambiar contacto»), `galeria-elegida` (tocar la primera foto), `galeria-acomodar` (solo 1024 y 1280 y 1440, donde hay columna: tocar la primera foto y «Acomodar»), `publicar-regresar` (si hay cambios, tocar el primer «Regresar»; si no, se salta), `equipo-ficha-quitar` (en la ficha, «Quitar del equipo»; cerrar con «No» después de la foto). `galeria-elegida` sale a los cuatro anchos: a 1024 es la de la columna con el menú abierto (el caso que antes no abría nada).

- [ ] **Paso 5: correr todo.**

Run: `E2E_PORT=3109 P test:e2e:hora "2026-12-09 11:00" --project=preparar --project=computadora --project=telefono --project=tableta`
Expected: todas pasan (las que dependen de la hora, como en `luma-e2e-hora`). Pasan todas porque la 5.8 corre con solo A a C en la rama (tanda C2): si algo de D a G ya está unido, se para y se avisa, no se arregla aquí (es de la 5.22).

- [ ] **Paso 6: la red.** `P red panel`: enseñarle al usuario la lista de capturas que cambian (Estudio, Equipo, la ficha, «Agregar al equipo», Galería, Publicar, Usuarios y las nuevas) y por qué (esta parte). **Con su OK**, `P red panel --base --forzar`. `P red alumna`: 0 cambios; si cambia algo, se detiene y se busca qué tocó a la alumna.

- [ ] **Paso 7: commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add tests/e2e src/lib/messages.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Base compartida 5.8: pruebas de navegador y capturas de Estudio, Equipo, Galería, Publicar y Permisos con la línea"
```

---

#### Diferencias con el dibujo que quedan anotadas (no son dudas)

- **Estudio:** sin «Ir al horario de siempre» (`p5-linea.js:119`): la pantalla no existe todavía (2b); se pone cuando exista, desde el registro de Ajustes. Sin la marca «Por publicar» en el dato que cambió (`por5`, solo en el estado `listo` del dibujo): el «Listo» y el número del renglón Publicar en Ajustes ya lo dicen.
- **Equipo:** «Agregar al equipo» en computadora sigue abriendo la hoja de hoy (como está construida); en celular, su pantalla.
- **Permisos:** el filtro, «Agregar persona» al lado, los puestos y la cuenta de una persona nueva son del plan de Ajustes. El buscador que dice «Usuarios» es de la 5b. Los textos «pídele a gerencia que la ligue desde Usuarios» de `mi-perfil/page.tsx:20` e `inicio/mi-perfil.tsx:67` son de la 5b (Mi perfil): avisarle.
- **Galería, a 1024 con la letra «grande» o «más grande»:** la columna no cabe y la foto se abre en la hoja (el dibujo solo enseña la letra normal, donde la columna se queda).
- **Publicar pierde tres cosas que hoy tiene** (el dibujo no las trae y el plan quita `SideBox` y `Failed`; se le enseñan al usuario antes de construir):
  - el antes y el ahora de cada cambio, con la foto nueva (`change-list.tsx:86-88`): Gerencia ya no ve la foto que va a publicar;
  - en lo recién publicado, la lista «Ya está en vivo» y la liga a la página exacta de cada cambio (`publish-states.tsx:50-69`);
  - la pista según dónde falló la publicación (`FAIL_HINT`, `src/lib/publish/messages.ts:32-35`, «si vuelve a pasar, avísale a quien te ayuda con el panel»): queda el error en una frase.

---

### Base compartida, paso 5, segunda mitad: lo de cada persona y el armazón del bloque 5 — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** vestir con la ropa del bloque 5 lo que es de cada persona (Mi perfil, Avisos, Cuenta) y las piezas del armazón que el paso 3 dejó como estaban (la campana y su campanita, «Más», «Ver como», «sin acceso» y los destinos del buscador).

**Architecture:** parte del esqueleto `docs/superpowers/plans/2026-12-08-base-compartida-pasos-3-5.md` (manda en decisiones, nombres compartidos y forma de trabajar). Lo que es lógica va en funciones puras con su prueba de Vitest (la campanita, los destinos del buscador, las filas de los avisos); lo que se ve se comprueba contra el dibujo del bloque 5 y con la red del panel. El servidor no cambia: solo se suma una acción de lectura para el desplegable de Avisos.

**Tech Stack:** Next.js 16, React, TypeScript, Tailwind 4, Base UI (Popover, Dialog), Motion (`motion/react`), Vitest (`renderToStaticMarkup` para piezas), Playwright.

**Modelo y esfuerzo:** sesión Opus high. Código de cada tarea, Opus high (son pantallas con dibujo); revisión de cada tarea, Opus high en agente aparte; comparación con el dibujo al cerrar el paso, Fable medium.

---

#### Antes de empezar

- Esta mitad empieza con los pasos 3 y 4 unidos en `reservas-base`. **Al juntar** las dos mitades del paso 5 quedaron en una sola lista de tandas (la del plan): la primera mitad es 5.1 a 5.8 (no hay 5.9: hueco de numeración). Lo que comparten: `tests/e2e/capturas-panel.spec.ts` (5.10 y 5.8: la 5.10 va en la tanda A y la 5.8 al final), `contenido`, `publicar` y `usuarios.spec.ts` (5.8 y 5.22: la 5.22 va después de la 5.8), `src/components/photo-picker.tsx` (5.6 y 5.18: la 5.18 después) y las piezas `ConLado` y `Entra` de la 5.1 (5.20 depende de la 5.1).
- **Las dudas ya están contestadas** (lista junta, 2026-12-08, sesión 2) y aplicadas en cada tarea: 1 (la campanita se mece 0,7 s), 5 («Ctrl K» en `--hueso`), 6 (guardar con `BotonGuardar` al final; la 5.17 borra la barra), 16 y 17 (Avisos sin filtro ni títulos de día, cada uno con su tiempo), 18 a 25 (Mi perfil, Cuenta con la contraseña en tres campos, «Ver como» que termina solo, «Tu página» primero en el buscador) y las técnicas 1, 2, 3 y 8 (una sola curva, `CURVA_UI`).
- Comandos: `PNPM` quiere decir `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base`. Rutas absolutas, **sin `cd`**. Navegador, red y Postgres siempre en fila (`E2E_PORT=3109`, Docker Desktop encendido para la red).
- Commits en español, **sin coautor y sin nombrar al asistente** en el mensaje.

##### Firmas que deja lo anterior (verificar antes de la primera tarea)

Este plan usa lo que dejaron 3.2, 3.3, 3.5, 3.6 y el paso 4 por los nombres del esqueleto. Antes de mandar la tanda A, la sesión corre:

```bash
grep -n "export type ParteDef\|export const PARTES\|export function partesDe\|export function barraDe\|icono" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/nav-items.ts
grep -n "export const GRUPOS_AJUSTES\|export const RENGLONES_AJUSTES\|export function gruposPara\|export function renglonesPara\|icono\|grupo" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/panel/ajustes-registro.ts
grep -rn "MoreSheet\|NotificationBell\|CommandPalette" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell --include=*.tsx
grep -rln "export function Pista" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit
```

Lo que este plan da por hecho (si algo no es así, se corrige la línea que lo usa en la tarea, sin cambiar lo demás):
- `ParteDef` tiene `href: string`, `etiqueta: string` e `icono: NavIcon` (una clave de `NAV_ICONS`); `partesDe(perms)` ya quita las que tienen `existe: false`.
- `RenglonAjustes` tiene `href`, `etiqueta` e `icono: NavIcon`; `gruposPara(perms)` devuelve `{ grupo: string; renglones: RenglonAjustes[] }[]` en el orden de `GRUPOS_AJUSTES`, sin grupos vacíos.
- `MoreSheet` recibe de la barra (3.2, `dock.tsx`) `{ open, onOpenChange, items: ParteDef[], pathname, person }` (lo que no cabe en la barra; sin números: la 3.2 los quitó del menú). Al juntar se comprobó contra `paso-3.md`.
- El renglón de la campana de computadora (3.5) y la cabecera del celular (3.6) montan `<NotificationBell count={…} />` en `top-bars.tsx`.
- El paso 4 dejó: `Pista` (con las props de `Segmented`, ya en `text-size-picker.tsx` y `card-preview.tsx`), `Card` (`@/components/ui/card`) como la tarjeta de la línea (blanca, radio 24, `shadow-card`), `Sheet` como hoja en celular y cuadro centrado en computadora, `ConfirmDialog` como cuadro, `Button`/`buttonVariants` (`outline` = el secundario de borde fino, `.c-bt.sec`), los campos (`LimitedField`, `Input`, `PasswordInput`) y el aviso «Listo» (`toast`/`showUndo`).

##### Piezas que este plan crea porque el esqueleto no las nombra

- `RenglonDato` (5.11): el renglón con círculo de ícono, título, apoyo y acción, que no es liga (`.b3-r`). Con él van tres constantes: `RENGLONES` (la línea fina entre renglones), `TITULO_TARJETA` (`.d-et`) y `LIGA` (la liga de texto `.c-tx`). **Si el paso 4 ya trae alguna, se usa la suya y 5.11 solo crea lo que falte.**
- Sin pieza `ArcoVacio` (al juntar): el arco con su ícono, título, una frase y una acción ya es `EmptyState` del 4.6 (con `Arco`, también del 4.6). La 5.14 no crea pieza nueva: le suma a `EmptyState` dos props (`enTarjeta` y `sinArco`) y la usan «sin acceso», «Mi perfil es de las coaches», Avisos vacío y el desplegable de Avisos.
- La columna derecha de computadora (Mi perfil): es la misma que `ConLado` de la 5.1 (404 = `25.25rem`, línea fina a la izquierda). La 5.20 la usa en vez de su rejilla, con la nota que trae (`ConLado` decide por el ancho del contenido, no por el de la ventana).
- «Cargando con la forma de lo que viene» en el desplegable de Avisos: `.luma-skel` (está hoy en `globals.css` y al juntar el 4.3 lo deja).
- `LIGA` (5.11) es la liga de texto suelta (`.c-tx`); dentro de `Button`, la misma liga es `variant="link"` (4.4), con los mismos valores. Si se cambia una, se cambia la otra; se unen en el paso 6.

#### Cómo se comprueba cada pantalla (CV)

Lo pide el esqueleto («Cómo se cierra cada tarea de pantalla»). Cada tarea de pantalla dice qué ids del dibujo, qué capturas de la app, qué texto de apoyo y qué efectos. Los pasos son siempre estos:

1. El dibujo (una vez por sesión): `node C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05/herramientas/arma.cjs p5`. Cada pantalla: `node C:/Users/OMARCHI/Documents/Developer/luma/research/diseno-ui-ux/panel-reservas-2026-12-05/herramientas/capta-p5.cjs C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/fidelidad/dibujo-p5 <ids>` (sin `@`, celular a 390 y computadora a 1280; `id@1024x768` para la computadora angosta; `id,p.<tipo>.<control>=<valor>#nombre` para un estado).
2. La app: `PNPM red panel` (corre las capturas a 390, 1024, 1280 y 1440 en el contenedor y las compara con la base). Las de la tarea quedan en `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/fidelidad/panel/<ancho>/<nombre>.png`. A 1024 el menú va abierto (nace así). Se miran junto a las del dibujo, con los valores del CSS que la tarea cita.
3. 768: `PNPM dev` con `PORT=3109` y la pantalla en una ventana de 768 de ancho (herramientas del navegador, modo responsivo): nada se corta ni se encima. Se apaga el servidor al terminar.
4. Se cuenta el texto de apoyo (D-54) y se dice qué efecto lleva cada parte (regla «Efectos donde quepan»); la tarea trae la cuenta y los efectos: se confirma que así quedó.
5. `PNPM red alumna`: **0 cambios**. `PNPM red panel`: se anota qué capturas cambian y por qué en el informe de la tarea; **la base nueva no se saca aquí** (se pide el OK al usuario en 5.22).

Las pruebas de navegador que rompen por la tarea se anotan y se arreglan todas juntas en 5.22 (varias viven en el mismo archivo).

#### Tareas, dependencias y archivos

| Tarea | Qué | Depende de | Archivos |
|---|---|---|---|
| **5.10** | Capturas nuevas de esta mitad en la red | pasos 3 y 4 unidos; antes de la 5.8 (las dos tocan `capturas-panel.spec.ts`: tanda A) | `tests/e2e/capturas-panel.spec.ts` |
| **5.11** | Pieza `RenglonDato` (+ `RENGLONES`, `TITULO_TARJETA`, `LIGA`) | paso 4 | `src/components/kit/renglon-dato.tsx`, `tests/renglon-dato.test.tsx` |
| **5.12** | La campanita: cuándo se mece (lógica) | — | `src/lib/panel/campanita.ts`, `tests/campanita.test.ts` |
| **5.13** | La campana con su ropa y la campanita en el armazón | 5.12, 3.5, 3.6 | `src/components/shell/use-campanita.ts`, `src/components/shell/notification-bell.tsx`, `src/components/shell/shell.tsx`, `src/lib/hooks/use-sign-out.ts` |
| **5.14** | «Sin acceso»: una sola página con el arco y el candado | paso 4 (`EmptyState` y `Arco` de la 4.6) | `src/components/kit/empty-state.tsx` (dos props), `src/components/shell/no-access.tsx`, `tests/sin-acceso.test.tsx` |
| **5.15** | «Más» del celular | 5.11, 3.6 | `src/components/shell/more-sheet.tsx`, `tests/mas.test.tsx` |
| **5.16** | Avisos, la pantalla (celular y entrada directa en computadora) | 5.11, 5.14 | `src/lib/panel/avisos-fila.ts`, `tests/avisos-fila.test.ts`, `src/app/panel/avisos/avisos-lista.tsx`, `src/app/panel/avisos/page.tsx`, `src/app/panel/avisos/mark-all-read-button.tsx`, borrar `src/app/panel/avisos/filter-chips.tsx` |
| **5.17** | «Ver como»: tarjeta que flota abajo; **borra la barra de guardar** | 5.11, 5.13 (mismo `shell.tsx`), 5.20 (la última que deja `useSaveBar`; antes 5.3, 5.5 y 5.6) | `src/components/shell/ver-como-tarjeta.tsx`, `src/components/shell/shell.tsx`, `src/components/shell/phone-bottom.tsx`, `src/components/shell/use-regresar.ts` (sale la rama de la barra; la pregunta ya es `pedirSalir` de la 4.8), `src/lib/hooks/use-unsaved-guard.ts` (comentario), borra `src/components/kit/save-bar.tsx` y `src/components/shell/save-bar-context.tsx`; `src/app/globals.css` y `src/components/ui/sonner.tsx` solo si aún nombran `--savebar-h` |
| **5.18** | Cuenta: «Tus datos» y «El panel» | 5.11, 5.12; 5.6 (las dos tocan `photo-picker.tsx`); 4.8 (`BotonGuardar`, `PreguntaAlSalir`) | `src/app/panel/cuenta/{page,account-photo,name-form,password-form,text-size-picker,request-email-toggle,sessions-card}.tsx`, `src/components/photo-picker.tsx`, `src/components/kit/confirm-dialog.tsx` (`cancelLabel`), `src/lib/password-rules.ts` y `tests/password-rules.test.ts` (los tres campos de la contraseña) |
| **5.19** | Avisos se despliega bajo la campana (computadora) | 5.13, 5.14, 5.16 | `src/app/panel/avisos/actions.ts`, `src/components/shell/avisos-desplegable.tsx`, `src/components/shell/notification-bell.tsx`, `src/components/shell/top-bars.tsx` |
| **5.20** | Mi perfil de la coach (y «Mi perfil es de las coaches») | 5.1 (`ConLado`), 5.11, 5.14, 4.8 (`BotonGuardar`, `PreguntaAlSalir`) | `src/app/panel/mi-perfil/{page,my-profile,adjust-notice,card-preview}.tsx`, `src/components/kit/proposal-steps.tsx` |
| **5.21** | El buscador: destinos que siguen al menú | 3.2, 3.3, 3.5, 4.8 | `src/lib/panel/buscador-destinos.ts`, `tests/buscador-destinos.test.ts`, `src/components/shell/command-palette.tsx`, `src/components/shell/nav-items.ts` y `tests/nav.test.ts` (salen `searchSections` y `searchesPeople`), `src/app/panel/buscar/actions.ts` (comentario) |
| **5.22** | Pruebas de navegador y red de esta mitad | todas, y la 5.8 (tocan `contenido`, `publicar` y `usuarios.spec.ts`: van en fila) | `tests/e2e/{avisos,cuenta,foto-cuenta,contenido,publicar,usuarios,inicio,accesibilidad}.spec.ts` (de `accesibilidad`, solo el `?ver=sin-leer`), `tests/e2e/solicitudes.flujo.ts` |

#### Tandas

Hasta 3 agentes de código a la vez, una tarea cada uno, sin tocar el mismo archivo; la revisión de cada una corre aparte. La CV de cada tarea (navegador y red) va **en fila** aunque el código vaya a la vez.

Al juntar, las tandas del paso 5 son una sola lista para las dos mitades (manda la sección «Tandas» del plan):

- **Tanda A:** 5.1 (5a), 5.10, 5.11.
- **Tandas B y C:** las de la 5a (5.2, 5.3, 5.6 · 5.4, 5.5, 5.7).
- **Tanda C2:** 5.8 (5a) sola, en fila (navegador), **antes de unir nada de la D**: cierra en verde lo que rompen 5.1 a 5.7.
- **Tanda D:** 5.12, 5.14, 5.21.
- **Tanda E:** 5.13 (`shell.tsx`, `notification-bell.tsx`), 5.16, 5.20.
- **Tanda F:** 5.15, 5.17 (`shell.tsx`, después de 5.13; borra la barra de guardar, después de 5.20), 5.18 (`photo-picker.tsx`, después de 5.6).
- **Tanda G:** 5.19 (`notification-bell.tsx`, después de 5.13; usa lo de 5.16).
- **Tanda H:** 5.22 (navegador y red, en fila): arregla lo que rompen D a G (la 5.8 ya cerró lo de A a C).

Después: comparación de Fable (medium) de las ocho pantallas contra el dibujo y sus arreglos; marcar en la ruta lo que toque; pedir el OK para la base nueva de la red del panel.

---

##### Task 5.10: Capturas nuevas de esta mitad en la red

**Files:**
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/e2e/capturas-panel.spec.ts`

Las CV de esta mitad necesitan ver estados que hoy no se capturan: la campana tocada, «Ver como», «sin acceso» y la Cuenta de la coach. Se escriben para que sirvan antes y después de cada tarea (no dependen de los textos que cambian).

- [ ] **Step 1: Sumar la prueba de la dueña.** Dentro de `test.describe('dueña', …)`, después de la prueba «el armazón: «Más» en el teléfono y el buscador en la computadora», agregar:

```ts
  test('lo de cada persona: la campana y «Ver como»', async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, '/panel');
      // En computadora la campana despliega los avisos; en el teléfono lleva a Avisos.
      await page.getByLabel(/^Avisos, /).locator('visible=true').click();
      await expect(page.getByRole('heading', { name: 'Avisos', exact: true }).first()).toBeVisible();
      await foto(page, ancho, 'avisos-campana');
      await page.keyboard.press('Escape');
    }
    // «Ver como»: Gerencia mira el panel de la coach. El único botón de la tarjeta la regresa.
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const tarjeta = page.getByRole('region', { name: 'Ver como' });
    try {
      for (const ancho of anchosDe(info)) {
        await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(page, '/panel');
        await foto(page, ancho, 'ver-como');
      }
    } finally {
      await tarjeta.getByRole('button').click();
      await expect(tarjeta).toHaveCount(0);
    }
  });
```

- [ ] **Step 2: Sumar dos pantallas de la coach.** En `test('Inicio y Mi perfil de la coach', …)`, la lista de `recorrer` queda:

```ts
    await recorrer(page, info, [
      ['coach-inicio', async () => visit(page, '/panel')],
      ['coach-mi-perfil', async () => visit(page, '/panel/mi-perfil')],
      ['coach-cuenta', async () => visit(page, '/panel/cuenta')],
      ['coach-sin-acceso', async () => visit(page, '/panel/estudio')],
    ]);
```

- [ ] **Step 3: Revisar tipos y estilo.**

Run: `PNPM exec tsc --noEmit -p .` y `PNPM lint`
Expected: sin errores.

- [ ] **Step 4: Correr solo estas capturas una vez** (en fila con cualquier otra prueba de navegador).

Run: `PNPM red panel`
Expected: la red reporta como **nuevas** `avisos-campana`, `ver-como`, `coach-cuenta` y `coach-sin-acceso` (no tienen base) y ningún cambio en las demás. Se corre **antes de unir la 5.1** (va en la tanda A con ella y la 5.1 cambia `PageHead`, `Sheet` y `unpublished-note`); si la 5.1 ya está unida, los cambios que vienen de esas piezas se esperan y se anotan, no detienen. Si sale un cambio en otra captura que no venga de la 5.1, se detiene y se avisa.

- [ ] **Step 5: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add tests/e2e/capturas-panel.spec.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Red del panel: capturas de la campana, «Ver como», sin acceso y la Cuenta de la coach"
```

---

##### Task 5.11: Pieza `RenglonDato`

**Files:**
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit/renglon-dato.tsx`
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/renglon-dato.test.tsx`

Valores: `.b3-r` 64 de alto, `8 0`, gap 12 (`p3-linea.css:44`); línea entre dos (`:45`); título 16/500, apoyo 14 en `--t2` (`:47-48`); etiqueta arriba 13 (`p5-linea.css:41`); círculo `.d-ci` 40, fondo marfil, borde interior `--ln`, ícono 20 (`libre-d.css:20-21`); `.d-et` 12/600, `.2em`, mayúsculas, `--t2` (`libre-d.css:4`) con `12 0 4` dentro de la tarjeta (`p3-linea.css:43`); `.c-tx` 44 de alto, 14/500, subrayado `--ln2` a 4 (`libre-c.css:23`), en computadora solo al pasar el ratón (spec §3, «Palabras»); al apretar baja a `.6` (`p5-v2.css:279`).

- [ ] **Step 0: ¿Ya existe?** `grep -rn "b3-r\|RenglonDato\|c-tx" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit`. Si el paso 4 dejó una pieza igual, se anota su nombre en el informe, se usa ese nombre en las tareas siguientes y esta tarea termina aquí.

- [ ] **Step 1: La prueba que falla**

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RenglonDato } from '@/components/kit/renglon-dato';

describe('RenglonDato', () => {
  it('lleva el ícono escondido al lector, el título, su apoyo y la acción, en ese orden', () => {
    const html = renderToStaticMarkup(
      <RenglonDato icono={<svg data-i="" />} titulo="Contraseña" apoyo="La cambiaste el 3 nov" accion={<button type="button">Cambiar</button>} />,
    );
    expect(html).toMatch(/<span aria-hidden="true"[^>]*><svg data-i=""/);
    expect(html.indexOf('Contraseña')).toBeLessThan(html.indexOf('La cambiaste'));
    expect(html.indexOf('La cambiaste')).toBeLessThan(html.indexOf('Cambiar</button>'));
  });

  it('sin ícono va lo de inicio (una foto), la etiqueta arriba del título y lo de abajo al final del texto', () => {
    const html = renderToStaticMarkup(
      <RenglonDato inicio={<img alt="" src="/f.webp" />} etiqueta="Correo" titulo="ana@prueba.mx" abajo={<button type="button">Corregir</button>} />,
    );
    expect(html).not.toContain('aria-hidden');
    expect(html.indexOf('Correo')).toBeLessThan(html.indexOf('ana@prueba.mx'));
    expect(html.indexOf('ana@prueba.mx')).toBeLessThan(html.indexOf('Corregir'));
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `PNPM exec vitest run tests/renglon-dato.test.tsx`
Expected: FAIL, «Failed to resolve import "@/components/kit/renglon-dato"».

- [ ] **Step 3: La pieza**

```tsx
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Varios renglones seguidos, con la línea fina entre uno y otro (`.b3-r+.b3-r`, p3-linea.css:45). Bajo el título de la
 * tarjeta (`h2`) no va línea: `>h2+*` es más específico que `>*+*` y gana.
 */
export const RENGLONES = 'flex flex-col [&>*+*]:border-t [&>h2+*]:border-t-0';

/** El título de una tarjeta (`.d-et`, libre-d.css:4; dentro de la tarjeta, `12 0 4`, p3-linea.css:43). */
export const TITULO_TARJETA = 'pt-3 pb-1 text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';

/**
 * La liga de texto (`.c-tx`, libre-c.css:23): 44 de alto, 14/500. En el celular va subrayada; en computadora el subrayado
 * sale al pasar el ratón (spec del panel §3, «Palabras»). Al apretar se aclara (p5-v2.css:279).
 */
export const LIGA =
  'inline-flex min-h-11 flex-none items-center gap-1.5 text-sm font-medium underline decoration-[var(--line-2)] underline-offset-4 outline-none transition-[color,opacity] duration-200 hover:text-em focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:opacity-60 disabled:opacity-60 lg:no-underline lg:hover:underline';

/**
 * Un renglón que dice algo y no es liga (`.b3-r`, p3-linea.css:44-48): a la izquierda un círculo con ícono (`.d-ci`,
 * libre-d.css:20-21) o lo que se pase en `inicio` (una foto); en medio la etiqueta, el título, su apoyo y lo de abajo;
 * a la derecha, la acción. Es un `span` para poder ir dentro de un botón o de una liga.
 */
export function RenglonDato({
  icono,
  inicio,
  etiqueta,
  titulo,
  apoyo,
  abajo,
  accion,
  className,
  id,
}: {
  icono?: ReactNode;
  inicio?: ReactNode;
  etiqueta?: ReactNode;
  titulo: ReactNode;
  apoyo?: ReactNode;
  abajo?: ReactNode;
  accion?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <span id={id} className={cn('flex min-h-16 w-full items-center gap-3 py-2 text-left', className)}>
      {icono ? (
        <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&>svg]:size-5">
          {icono}
        </span>
      ) : (
        inicio
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        {etiqueta ? <span className="text-[0.8125rem] leading-[1.35] text-muted-ink">{etiqueta}</span> : null}
        <span className="text-base leading-[1.3] font-medium [overflow-wrap:anywhere]">{titulo}</span>
        {apoyo ? <span className="text-sm leading-[1.35] text-muted-ink">{apoyo}</span> : null}
        {abajo ? <span className="mt-1 flex flex-wrap gap-x-4">{abajo}</span> : null}
      </span>
      {accion}
    </span>
  );
}
```

- [ ] **Step 4: Correrla y ver que pasa**

Run: `PNPM exec vitest run tests/renglon-dato.test.tsx`
Expected: PASS (2).

- [ ] **Step 5: Tipos y estilo.** `PNPM exec tsc --noEmit -p .` y `PNPM lint`: sin errores.

- [ ] **Step 6: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/components/kit/renglon-dato.tsx tests/renglon-dato.test.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Kit: el renglón de dato, la liga de texto y el título de tarjeta de la línea"
```

---

##### Task 5.12: La campanita: cuándo se mece

**Files:**
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/panel/campanita.ts`
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/campanita.test.ts`

D-48 (confirmada): sin avisos sin leer no se mueve nunca. Con avisos, solo (1) al entrar al panel, **una vez por sesión**, y (2) **cuando sube la cuenta** de sin leer con el panel abierto; ahí además el número brinca. No al cambiar de pantalla, al regresar, al recargar ni al abrir algo encima. «Sesión» = la pestaña abierta (`sessionStorage`, como la pila `luma_pila` de 3.4); al cerrar sesión se borra la marca para que el siguiente «entrar» la mueva.

- [ ] **Step 1: La prueba que falla**

```ts
import { describe, expect, it } from 'vitest';
import { CLAVE_CAMPANA, esPrimeraVez, mecidaDe, olvidarCampana } from '@/lib/panel/campanita';

/** Un sessionStorage de mentira. */
function almacen(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('mecidaDe', () => {
  it('al entrar al panel con avisos sin leer, se mece', () => {
    expect(mecidaDe({ primeraVez: true, antes: null, ahora: 3 })).toBe('entra');
  });
  it('sin avisos sin leer no se mueve nunca', () => {
    expect(mecidaDe({ primeraVez: true, antes: null, ahora: 0 })).toBeNull();
    expect(mecidaDe({ primeraVez: false, antes: 2, ahora: 0 })).toBeNull();
  });
  it('cuando sube la cuenta con el panel abierto, se mece y brinca el número', () => {
    expect(mecidaDe({ primeraVez: false, antes: 2, ahora: 3 })).toBe('llega');
    expect(mecidaDe({ primeraVez: false, antes: 0, ahora: 1 })).toBe('llega');
  });
  it('al cambiar de pantalla (misma cuenta) o al leer (baja), quieta', () => {
    expect(mecidaDe({ primeraVez: false, antes: 3, ahora: 3 })).toBeNull();
    expect(mecidaDe({ primeraVez: false, antes: 3, ahora: 1 })).toBeNull();
  });
  it('al recargar en la misma sesión (sin cuenta anterior y ya entró), quieta', () => {
    expect(mecidaDe({ primeraVez: false, antes: null, ahora: 3 })).toBeNull();
  });
});

describe('esPrimeraVez', () => {
  it('es verdad la primera vez de la sesión y deja la marca; la segunda, no', () => {
    const s = almacen();
    expect(esPrimeraVez(s)).toBe(true);
    expect(s.getItem(CLAVE_CAMPANA)).toBe('1');
    expect(esPrimeraVez(s)).toBe(false);
  });
  it('sin almacenamiento (o si falla) no se mece: mejor quieta que dos veces', () => {
    expect(esPrimeraVez(null)).toBe(false);
    const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => {}, removeItem: () => {} };
    expect(esPrimeraVez(roto)).toBe(false);
  });
  it('al cerrar sesión se borra la marca: el siguiente «entrar» vuelve a ser la primera vez', () => {
    const s = almacen({ [CLAVE_CAMPANA]: '1' });
    olvidarCampana(s);
    expect(esPrimeraVez(s)).toBe(true);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `PNPM exec vitest run tests/campanita.test.ts`
Expected: FAIL, «Failed to resolve import "@/lib/panel/campanita"».

- [ ] **Step 3: La lógica**

```ts
/**
 * La campanita (D-48, confirmada el 2026-12-08). Sin avisos sin leer no se mueve nunca. Con avisos, solo en dos
 * momentos: al entrar al panel, una vez por sesión (no por pantalla), y cuando sube la cuenta de sin leer con el panel
 * abierto, donde esté; ahí además el número da un brinquito. «Sesión» es la pestaña: la marca vive en sessionStorage.
 */
export type Mecida = 'entra' | 'llega' | null;

export const CLAVE_CAMPANA = 'luma_campana';

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** `antes`: la cuenta anterior en esta pestaña (null = recién montado el armazón). */
export function mecidaDe({ primeraVez, antes, ahora }: { primeraVez: boolean; antes: number | null; ahora: number }): Mecida {
  if (ahora <= 0) return null;
  if (primeraVez) return 'entra';
  if (antes !== null && ahora > antes) return 'llega';
  return null;
}

/** ¿Es la primera vez que el armazón se monta en esta sesión? Deja la marca. Si el almacenamiento falla, no. */
export function esPrimeraVez(almacen: Almacen | null): boolean {
  if (!almacen) return false;
  try {
    if (almacen.getItem(CLAVE_CAMPANA) === '1') return false;
    almacen.setItem(CLAVE_CAMPANA, '1');
    return true;
  } catch {
    return false;
  }
}

/** Al cerrar sesión: el siguiente «entrar» en esta pestaña vuelve a mecerla. */
export function olvidarCampana(almacen: Almacen | null) {
  try {
    almacen?.removeItem(CLAVE_CAMPANA);
  } catch {
    // Sin almacenamiento no hay marca que borrar.
  }
}

/** El sessionStorage del navegador, o null si no se puede usar (Safari privado viejo, bloqueado). */
export function almacenDeSesion(): Almacen | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Correrla y ver que pasa**

Run: `PNPM exec vitest run tests/campanita.test.ts`
Expected: PASS (8).

- [ ] **Step 5: Tipos y estilo.** `PNPM exec tsc --noEmit -p .` y `PNPM lint`: sin errores.

- [ ] **Step 6: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/campanita.ts tests/campanita.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: cuándo se mece la campanita (una vez por sesión y cuando sube la cuenta)"
```

---

##### Task 5.13: La campana con su ropa y la campanita en el armazón

**Files:**
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/use-campanita.ts`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/notification-bell.tsx` (todo el archivo)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/shell.tsx` (una línea y un import)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/hooks/use-sign-out.ts`

Hay dos campanas montadas (computadora y celular; una escondida con CSS). Si cada una decidiera sola, la primera dejaría la marca y la otra no se movería. Por eso decide **el armazón** (dueño del número) y avisa a las dos con un evento de la ventana; cada campana se mece si se ve.

Valores: `.c-ib` 44, blanca, sombra de tarjeta, al pasar el ratón en computadora el ícono en tierra (`libre-c.css:26-27`). **Tiempos del dibujo** (lista junta, duda 1: la campanita se mece 0,7 s, la excepción para lo que llega entero ya escrita en `DESIGN_RULES.md` §6; lo que responde a un toque sigue en un cuarto de segundo o menos) y **la curva de la alumna** (técnica 8: `CURVA_UI` de `src/lib/curva.ts`, no la `--cv` del dibujo). Número `.c-camp b` 18 de alto y mínimo, `0 4`, radio 9, tierra, blanco, 12, arriba a la derecha a −2 (`libre-c.css:28`); ícono 22, trazo 1.8 (`libre-linea.css:29`); se mece `d-camp` (0 → 14° → −10° → 6° → 0, `.7s`, desde `50% 10%`, `libre-d.css:547`), al entrar con `.7s` de espera (`p5-v2.css:327`), al llegar sin espera (`:328`); el número `b5y-num` 1 → 1.35 → 1, `.25s` con `.12s` de espera (`p5-v2.css:325, 329`); al apretar, `.94` (`p5-v2.css:277`).

- [ ] **Step 1: El gancho del armazón**

```ts
'use client';

import { useEffect, useRef } from 'react';
import { almacenDeSesion, esPrimeraVez, mecidaDe, type Mecida } from '@/lib/panel/campanita';

/** El evento con el que el armazón le dice a las campanas que se mezan. `detail`: 'entra' o 'llega'. */
export const EVENTO_CAMPANA = 'luma:campana';

/**
 * Decide una sola vez por cambio de la cuenta si la campanita se mece (D-48) y avisa a las campanas. Las campanas
 * escuchan desde su efecto, que corre antes que este (los hijos primero), así que el aviso de «entra» no se pierde.
 * En modo estricto el efecto corre dos veces al montar: la segunda ya tiene `antes` y no vuelve a avisar.
 * `quien` es el nombre de la persona de «Ver como» (o `null`): al entrar o salir, la cuenta pasa a la de otra persona
 * sin que haya llegado nada, así que solo se anota (D-48: se mece al entrar y cuando llega un aviso).
 */
export function useCampanita(cuenta: number, quien: string | null) {
  const antes = useRef<number | null>(null);
  const deQuien = useRef(quien);
  useEffect(() => {
    if (deQuien.current !== quien) {
      deQuien.current = quien;
      antes.current = cuenta;
      return;
    }
    const primeraVez = antes.current === null && esPrimeraVez(almacenDeSesion());
    const tipo: Mecida = mecidaDe({ primeraVez, antes: antes.current, ahora: cuenta });
    antes.current = cuenta;
    if (tipo) window.dispatchEvent(new CustomEvent<Exclude<Mecida, null>>(EVENTO_CAMPANA, { detail: tipo }));
  }, [cuenta, quien]);
}
```

- [ ] **Step 2: La campana**

Reemplazar todo `notification-bell.tsx` por:

```tsx
'use client';

import { Bell } from 'lucide-react';
import { animate } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { CURVA_UI } from '@/lib/curva';
import type { Mecida } from '@/lib/panel/campanita';
import { EVENTO_CAMPANA } from './use-campanita';

/** `.c-ib.c-camp` (libre-c.css:26-28): 44, blanca con la sombra de tarjeta; al apretar se hunde. */
export const CAMPANA =
  'relative grid size-11 flex-none place-items-center rounded-full bg-surface text-ink shadow-card outline-none transition-[color,scale] duration-150 ease-ui focus-visible:ring-2 focus-visible:ring-em lg:hover:text-em motion-safe:active:scale-[.94]';

export const nombreCampana = (n: number) => (n === 0 ? 'Avisos, ninguno nuevo' : `Avisos, ${n} sin leer`);

/**
 * La campana con su número de sin leer. Se mece solo cuando el armazón lo pide (`useCampanita`) y solo si tiene número
 * y se ve. Con «menos movimiento», nunca.
 */
export function NotificationBell({ count }: { count: number }) {
  const here = usePathname() === '/panel/avisos';
  const contenido = useCampanaQueSeMece(count);
  return (
    <Link href="/panel/avisos" aria-label={nombreCampana(count)} aria-current={here ? 'page' : undefined} className={CAMPANA}>
      {contenido}
    </Link>
  );
}

/** El ícono y el número, con el efecto de mecerse. Lo usa también el desplegable de computadora (5.19). */
export function useCampanaQueSeMece(count: number) {
  const icono = useRef<HTMLSpanElement>(null);
  const numero = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const alMecer = (e: Event) => {
      const tipo = (e as CustomEvent<Exclude<Mecida, null>>).detail;
      const el = icono.current;
      // Sin número no se mueve; escondida (la campana del otro tamaño) tampoco.
      if (!el || !numero.current || prefersReducedMotion() || el.getClientRects().length === 0) return;
      // 0,7 s, como el dibujo: la campanita es de lo que llega entero, la excepción de DESIGN_RULES §6 (lista junta, duda 1).
      animate(el, { rotate: [0, 14, -10, 6, 0] }, { duration: 0.7, delay: tipo === 'entra' ? 0.7 : 0, ease: CURVA_UI });
      if (tipo === 'llega') animate(numero.current, { scale: [1, 1.35, 1] }, { duration: 0.25, delay: 0.12, ease: CURVA_UI });
    };
    window.addEventListener(EVENTO_CAMPANA, alMecer);
    return () => window.removeEventListener(EVENTO_CAMPANA, alMecer);
  }, []);
  return (
    <>
      <span ref={icono} data-campana-icono="" className="grid origin-[50%_10%] place-items-center">
        <Bell aria-hidden className="size-[1.375rem] stroke-[1.8]" />
      </span>
      {count > 0 && (
        <span
          ref={numero}
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-em px-1 text-xs leading-none font-bold text-white tabular-nums"
        >
          {count > 9 ? '9+' : count}
        </span>
      )}
    </>
  );
}
```

- [ ] **Step 3: El armazón decide.** En `shell.tsx`, junto a los imports del armazón: `import { useCampanita } from './use-campanita';`. Justo debajo de la línea `const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);` agregar:

```ts
  // La campanita: al entrar al panel (una vez por sesión) y cuando sube la cuenta (D-48); no al entrar o salir de «Ver como».
  useCampanita(unreadCount, viewAs && 'name' in viewAs ? viewAs.name : null);
```

- [ ] **Step 4: Al cerrar sesión se olvida la marca.** En `src/lib/hooks/use-sign-out.ts`, agregar `import { almacenDeSesion, olvidarCampana } from '@/lib/panel/campanita';` y, antes de `router.replace('/entrar');`:

```ts
      // El siguiente «entrar» en esta pestaña vuelve a mecer la campanita (D-48).
      olvidarCampana(almacenDeSesion());
```

- [ ] **Step 5: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test`: sin errores ni fallas.

- [ ] **Step 6: CV.** Dibujo: `campana-cel,p.campana.que=llega#campana-cel campana-pc,p.campana.que=llega#campana-pc campana-cel,p.campana.que=leidos#campana-leidos`. App: `inicio` y `coach-inicio` (390, 1024, 1280, 1440): la campana de 44 blanca con su sombra, el número de 18 en tierra; con cero, sin número. Además, a mano con `PNPM dev` (puerto 3109), sesión de la coach de prueba (2 sin leer) y el sistema **sin** «reducir movimiento»: al entrar se mece una vez a los 0.7 s; al pasar a Cuenta y regresar, quieta; al recargar, quieta; con la dueña, al entrar y al salir de «Ver como», quieta; al cerrar sesión y entrar de nuevo en la misma pestaña, se mece. Texto de apoyo: ninguno. Efectos: se mece (dos momentos), el número brinca al llegar, se hunde al apretar, el ícono a tierra al pasar el ratón.

Pruebas de navegador que rompen (se arreglan en 5.22): `avisos.spec.ts:22` (alto ≥ 48; ahora 44).

- [ ] **Step 7: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/components/shell/use-campanita.ts src/components/shell/notification-bell.tsx src/components/shell/shell.tsx src/lib/hooks/use-sign-out.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: la campana de la línea y la campanita que se mece solo al entrar y cuando llega un aviso"
```

---

##### Task 5.14: «Sin acceso»: una sola página con el arco y el candado

**Files:**
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit/empty-state.tsx` (dos props: `enTarjeta` y `sinArco`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/no-access.tsx` (todo el archivo)
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/sin-acceso.test.tsx`

**Al juntar:** esta tarea creaba `ArcoVacio` (arco, título, frase y acción), que es lo mismo que `EmptyState` vestido por la 4.6 con `Arco` (también de la 4.6). No se crea pieza nueva: `EmptyState` suma lo que le faltaba (el arco en marfil dentro de una tarjeta sin bajar el título a `h3`, y el ícono suelto sin arco) y la usan «sin acceso», «Mi perfil es de las coaches» (5.20), Avisos vacío (5.16) y el desplegable de Avisos (5.19).

Dibujo `sinacc` (`fuente\p5-linea.js:62-65`): arco con candado, «Esta parte no está en tu cuenta», «Si la necesitas para tu trabajo, pídesela a Gerencia.» y el botón secundario «Ir a Inicio». Valores: `.c-tro` en columna, al centro, gap 8, título 21/1.2, frase 15 en `--t2` con ancho máximo 320, botón con 8 arriba (`libre-c.css:44-48`; ya en `EmptyState`, 4.6); `.b5-sa` `64 24` y en computadora 120 arriba (`p5-linea.css:37-38`: `className="py-16 lg:pt-[7.5rem]"`); `.b5-arco` (`Arco`, 4.6); dentro de una tarjeta, fondo marfil y sin sombra (`:17`); en el desplegable de Avisos, `36 8` (`:150`: `className="px-2 py-9"`); sin arco, el ícono suelto de 34 (`libre-c.css:45`). La campana va en su renglón (lo pone el armazón, 3.5).

- [ ] **Step 1: La prueba que falla**

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState } from '@/components/kit/empty-state';
import { NoAccess } from '@/components/shell/no-access';

describe('sin acceso', () => {
  it('es la misma página en todo el panel: título de página, la frase y «Ir a Inicio»', () => {
    const html = renderToStaticMarkup(<NoAccess />);
    expect(html).toMatch(/<h1[^>]*>Esta parte no está en tu cuenta<\/h1>/);
    expect(html).toContain('Si la necesitas para tu trabajo, pídesela a Gerencia.');
    expect(html).toMatch(/<a[^>]*href="\/panel"[^>]*>Ir a Inicio<\/a>/);
    expect(html).toContain('shadow-card');
  });

  it('cambia el texto y a dónde lleva (Mi perfil para Gerencia)', () => {
    const html = renderToStaticMarkup(<NoAccess titulo="Mi perfil es de las coaches" texto="La ficha de cada quien la cambias tú, en Equipo." ir={{ href: '/panel/equipo', etiqueta: 'Ir a Equipo' }} />);
    expect(html).toMatch(/<a[^>]*href="\/panel\/equipo"[^>]*>Ir a Equipo<\/a>/);
  });

  it('dentro de una tarjeta, el arco va en marfil y sin sombra, sin bajar el título', () => {
    const html = renderToStaticMarkup(<EmptyState enTarjeta icon={<svg />} title="Todo en calma" />);
    expect(html).toContain('bg-background');
    expect(html).not.toContain('shadow-card');
    expect(html).toMatch(/<h2[^>]*>Todo en calma<\/h2>/);
  });

  it('sin arco, el ícono suelto', () => {
    const html = renderToStaticMarkup(<EmptyState sinArco icon={<svg />} title="No se pudieron cargar" />);
    expect(html).not.toContain('h-24');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `PNPM exec vitest run tests/sin-acceso.test.tsx`
Expected: FAIL (la página de hoy dice «Esta parte la lleva gerencia»; `enTarjeta` y `sinArco` no existen).

- [ ] **Step 3: Las dos props de `EmptyState`.** En `src/components/kit/empty-state.tsx` (como lo dejó la 4.6):
  - a las props suma `enTarjeta?: boolean` (documentarla: «El arco en marfil y sin sombra, para un vacío dentro de una tarjeta; por omisión, cuando `level` es 3») y `sinArco?: boolean` («El ícono suelto de 34, sin arco: libre-c.css:45»);
  - `const enTarjeta = level === 3;` pasa a `const marfil = enTarjeta ?? level === 3;` (desestructurando `enTarjeta` de las props) y `<Arco icon={icon} enTarjeta={enTarjeta} />` a:

```tsx
      {sinArco ? (
        <span aria-hidden className="text-em [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5]">
          {icon}
        </span>
      ) : (
        <Arco icon={icon} enTarjeta={marfil} />
      )}
```

- [ ] **Step 4: «Sin acceso».** Reemplazar todo `no-access.tsx` por:

```tsx
import { Lock } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/kit/empty-state';
import { buttonVariants } from '@/components/ui/button';

/**
 * La página «sin acceso» (bloque 5, `sinacc`): la misma en todo el panel, con el arco y el candado. Cada página la
 * devuelve cuando la persona no tiene el permiso. Mi perfil le cambia el texto para Gerencia (`miperfil`).
 */
export function NoAccess({
  icono = <Lock />,
  titulo = 'Esta parte no está en tu cuenta',
  texto = 'Si la necesitas para tu trabajo, pídesela a Gerencia.',
  ir = { href: '/panel', etiqueta: 'Ir a Inicio' },
}: {
  icono?: ReactNode;
  titulo?: string;
  texto?: string;
  ir?: { href: string; etiqueta: string };
}) {
  return (
    <EmptyState
      level={1}
      className="rise py-16 lg:pt-[7.5rem]"
      icon={icono}
      title={titulo}
      action={
        <Link href={ir.href} className={buttonVariants({ variant: 'outline' })}>
          {ir.etiqueta}
        </Link>
      }
    >
      <p>{texto}</p>
    </EmptyState>
  );
}
```

- [ ] **Step 5: Correr la prueba y ver que pasa**

Run: `PNPM exec vitest run tests/sin-acceso.test.tsx`
Expected: PASS (4).

- [ ] **Step 6: Tipos y estilo.** `PNPM exec tsc --noEmit -p .` y `PNPM lint`: sin errores. (Las 11 páginas que la usan no cambian: siguen con `return <NoAccess />`; los demás usos de `EmptyState` no pasan las props nuevas y quedan igual.)

- [ ] **Step 7: CV.** Dibujo: `sinacc-cel,p.sinacc.rol=coach#sinacc-cel sinacc-pc,p.sinacc.rol=coach#sinacc-pc sinacc-pc@1024x768,p.sinacc.rol=coach#sinacc-1024`. App: `coach-sin-acceso` (390, 1024, 1280, 1440). Texto de apoyo: 1 renglón («Si la necesitas…»); se queda porque dice cómo conseguirla (sin él, parece que el panel falla). Efectos: entra (`rise`), el botón se hunde al apretar (kit).

Pruebas de navegador que rompen (5.22): `contenido.spec.ts:755`, `publicar.spec.ts:176`, `usuarios.spec.ts:107` («Esta parte la lleva gerencia»).

- [ ] **Step 8: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/components/kit/empty-state.tsx src/components/shell/no-access.tsx tests/sin-acceso.test.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: la página «sin acceso» con el arco y el candado, la misma en todo el panel"
```

---

##### Task 5.15: «Más» del celular

**Files:**
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/more-sheet.tsx` (todo el archivo)
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/mas.test.tsx`

Dibujo `mas-cel` (`fuente\p5-v2.js:16-22`): hoja que sube, «Más» con su ✕, tu cuenta arriba (foto 48, nombre, «Gerencia · Tu cuenta», flecha) y una tarjeta con lo que no cabe en la barra, «Ver mi página» (con `lumapilates.mx` y la flecha de afuera) y «Cerrar sesión». Valores: `.b5v-mas` gap 12, 22 abajo; título 28 (`p5-v2.css:8-10`); `.b5v-mas-yo` 64 de alto, `4 8 4 4`, radio 18, foto 48 (`:11-13`); flecha de afuera girada −45° (`:14`); la tarjeta `.d-tj.b3-tj` `8 20` (`p3-linea.css:41`) con renglones `.b3-r` (5.11). La hoja y su ✕ son de la pieza `Sheet` del kit; si la hoja del kit no pone el título a 28 (`1.75rem`), se anota para la tarea del kit, no se cambia aquí.

**Hoy nadie ve «Más»:** con Clases y Alumnas sin pantalla (`existe: false`), Gerencia y la coach tienen tres partes y les caben en la barra (`barraDe`, 3.2). La pieza se prueba con Vitest, se compara a mano con el dibujo y su CV con la red queda para cuando la 2b prenda Clases (técnica 1 de la lista junta, aprobada; anotado en la ruta).

- [ ] **Step 1: La prueba que falla**

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasContenido } from '@/components/shell/more-sheet';
import { PARTES } from '@/components/shell/nav-items';

const persona = { name: 'Ximena', role: 'Gerencia', photoUrl: null };
const partes = PARTES.filter((p) => p.href === '/panel/ajustes' || p.href === '/panel/cuenta');

describe('«Más»', () => {
  const html = renderToStaticMarkup(
    <MasContenido partes={partes} pathname="/panel" person={persona} alElegir={() => {}} alCerrarSesion={() => {}} saliendo={false} />,
  );

  it('lleva tu cuenta arriba, una sola vez', () => {
    // `next/link` pinta lo que le pasas y al final el `href` (link.js: `...restProps, ...childProps`).
    expect(html).toMatch(/<a[^>]*aria-label="Ximena, Tu cuenta"[^>]*href="\/panel\/cuenta"/);
    expect(html.match(/href="\/panel\/cuenta"/g)).toHaveLength(1);
    expect(html).toContain('Gerencia · Tu cuenta');
  });

  it('lo que no cabe en la barra, «Ver mi página» en otra pestaña y «Cerrar sesión»', () => {
    expect(html).toMatch(/<a[^>]*href="\/panel\/ajustes"/);
    expect(html).toMatch(/<a[^>]*target="_blank"[^>]*>[\s\S]*Ver mi página/);
    expect(html).toMatch(/<button[^>]*>[\s\S]*Cerrar sesión/);
    expect(html.indexOf('Ajustes')).toBeLessThan(html.indexOf('Ver mi página'));
    expect(html.indexOf('Ver mi página')).toBeLessThan(html.indexOf('Cerrar sesión'));
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `PNPM exec vitest run tests/mas.test.tsx`
Expected: FAIL, «MasContenido is not exported» (o el import no resuelve).

- [ ] **Step 3: «Más».** Reemplazar todo `more-sheet.tsx` por (al juntar: `MoreSheet` conserva la firma que le dio la 3.2, `{ open, onOpenChange, items, pathname, person }`, sin números, porque `dock.tsx` la llama así):

```tsx
'use client';

import { ArrowUpRight, ChevronRight, Globe, LogOut } from 'lucide-react';
import Link from 'next/link';
import { RENGLONES, RenglonDato } from '@/components/kit/renglon-dato';
import { Sheet } from '@/components/kit/sheet';
import { Card } from '@/components/ui/card';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { SITE_HOST, SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { isActive, type ParteDef } from './nav-items';
import { PersonAvatar } from './person-avatar';
import type { SidePerson } from './side-nav';

const CUENTA_HREF = '/panel/cuenta';

/** Lo que se toca dentro de «Más»: se hunde un poco al apretar (p5-v2.css:276). */
const TOQUE =
  'block rounded-[1.125rem] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[.98]';

const Flecha = () => <ChevronRight aria-hidden className="size-[1.375rem] flex-none text-muted-ink" />;

/** Lo de adentro de «Más» (bloque 5, `mas-cel`), sin la hoja: así se prueba solo. */
export function MasContenido({
  partes,
  pathname,
  person,
  alElegir,
  alCerrarSesion,
  saliendo,
}: {
  partes: ParteDef[];
  pathname: string;
  person: SidePerson;
  alElegir: () => void;
  alCerrarSesion: () => void;
  saliendo: boolean;
}) {
  const resto = partes.filter((p) => p.href !== CUENTA_HREF);
  return (
    <nav aria-label="Más secciones" className="flex flex-col gap-3">
      <Link
        href={CUENTA_HREF}
        onClick={alElegir}
        aria-label={`${person.name}, Tu cuenta`}
        aria-current={isActive(pathname, CUENTA_HREF) ? 'page' : undefined}
        className={cn(TOQUE, 'flex min-h-16 items-center gap-3 py-1 pr-2 pl-1')}
      >
        <PersonAvatar person={person} className="w-12 flex-none text-lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="truncate text-base leading-[1.3] font-medium">{person.name}</span>
          <span className="text-sm text-muted-ink">{person.role ? `${person.role} · Tu cuenta` : 'Tu cuenta'}</span>
        </span>
        <Flecha />
      </Link>
      <Card className={cn(RENGLONES, 'gap-0 px-5 py-2')}>
        {resto.map((p) => {
          const Icono = NAV_ICONS[p.icono];
          return (
            <Link key={p.href} href={p.href} onClick={alElegir} aria-current={isActive(pathname, p.href) ? 'page' : undefined} className={TOQUE}>
              <RenglonDato icono={<Icono />} titulo={p.etiqueta} accion={<Flecha />} />
            </Link>
          );
        })}
        <a href={SITE_URL} target="_blank" rel="noopener" onClick={alElegir} className={TOQUE}>
          <RenglonDato
            icono={<Globe />}
            titulo="Ver mi página"
            apoyo={SITE_HOST}
            accion={
              <>
                <span className="sr-only">(se abre en otra pestaña)</span>
                <ArrowUpRight aria-hidden className="size-[1.375rem] flex-none text-muted-ink" />
              </>
            }
          />
        </a>
        <button type="button" onClick={alCerrarSesion} disabled={saliendo} className={cn(TOQUE, 'w-full disabled:opacity-60')}>
          <RenglonDato icono={<LogOut />} titulo={saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'} />
        </button>
      </Card>
    </nav>
  );
}

/**
 * «Más» del celular (bloque 5, `mas-cel`): la hoja del kit con tu cuenta arriba, lo que no cabe en la barra, «Ver mi
 * página» y «Cerrar sesión». Solo sale si la persona tiene más de cuatro partes (`barraDe`).
 */
export function MoreSheet({
  open,
  onOpenChange,
  items,
  pathname,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ParteDef[];
  pathname: string;
  person: SidePerson;
}) {
  const { signOut, leaving } = useSignOut();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Más">
      <MasContenido partes={items} pathname={pathname} person={person} alElegir={() => onOpenChange(false)} alCerrarSesion={signOut} saliendo={leaving} />
    </Sheet>
  );
}
```

La pista de Ajustes en «Más» («Tu página, las clases y los permisos» en el dibujo) no se pone: ya decidido en la lista junta (sin descripciones en «Más», D-54 y `DESIGN_RULES.md` §6).

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `PNPM exec vitest run tests/mas.test.tsx`
Expected: PASS (2).

- [ ] **Step 5: Tipos, estilo y Vitest completo.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test`.

- [ ] **Step 6: CV (parcial).** Dibujo: `mas-cel,p.mas.rol=ger#mas-ger mas-cel,p.mas.rol=rec#mas-rec`. App: hoy no hay quien la vea (ver arriba); se deja la captura del dibujo en `fidelidad/dibujo-p5` y la comparación se anota como pendiente para la 2b. Texto de apoyo: «Gerencia · Tu cuenta» (dice a dónde lleva tu foto) y `lumapilates.mx` (dice que sale del panel); los dos del dibujo. Efectos: la hoja sube (kit), cada renglón se hunde al apretar.

Pruebas de navegador: si 3.7 dejó alguna que abra «Más» y busque `link /Mi cuenta$/`, en 5.22 pasa a `/Tu cuenta$/`.

- [ ] **Step 7: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/components/shell/more-sheet.tsx tests/mas.test.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: «Más» del celular con la ropa del bloque 5"
```

---

##### Task 5.16: Avisos, la pantalla

**Files:**
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/panel/avisos-fila.ts`
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/avisos-fila.test.ts`
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/avisos/avisos-lista.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/avisos/page.tsx` (todo)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/avisos/mark-all-read-button.tsx` (todo)
- Delete: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/avisos/filter-chips.tsx`

Dibujo `avisos` en celular (`fuente\p5-linea.js:247-266`): pantalla hija («LÜMA» y ✕, los pone 3.6 porque `/panel/avisos` no es del menú), «Para ti» / «Avisos», «Marcar todos como leídos» a la derecha, una tarjeta con los avisos: círculo o foto, el aviso (600 si no se ha leído), cuándo, y el punto tierra de sin leer. Vacío: arco con campana, «Todo en calma», «Cuando haya algo para ti, te avisamos aquí y en la campana.». En computadora, si se llega por la dirección (un aviso, una liga), la misma pantalla con la tarjeta de 680 (`f === 'pagina'`, `p5-linea.js:264`; `.b5-avp`, `p5-linea.css:141`); lo normal en computadora es el desplegable (5.19). Valores: `.d-pe` 64 de alto, `10 0`, gap 14, título 16/500, cuándo 14 `--t2`, línea entre dos (`libre-d.css:95-99`); no leído 600 (`p5-linea.css:137`); punto 9, tierra (`:138`); «Marcar todos» a la derecha, `-8 0` (`:139`); la tarjeta `8` arriba y abajo (`:140`); al apretar, `.99` (`p5-v2.css:278`).

Decidido (lista junta, dudas 16 y 17): sin el filtro «Todos / Sin leer» y sin el botón de cada aviso (el renglón entero lo abre; el punto tierra dice cuáles faltan por leer; queda «Marcar todos como leídos»). **Sin títulos de día**, como el dibujo: cada aviso lleva su tiempo (`cuandoAviso`): del día, «Hace N min» / «Hace N h» (nunca menos de «Hace 1 min»); del día anterior, «Ayer»; más viejos, la fecha corta («Lun 7 dic»; de otro año, «Dom 7 dic 2025»). «Ayer» se cuenta por **día de Cancún** (`studioDate`), no por 24 h: un aviso de las 23:50 visto a las 00:10 dice «Ayer», y uno de hace 35 h que cayó ayer también. Para la red: `tests/e2e/capturas-comun.ts:32, 50` ya fija «Hace/hace N min|h» (`/\b([Hh]ace) \d+ (?:segundos?|minutos?|min|horas?|h)\b/g` → «Hace 1 min»), así que los avisos que siembra la corrida salen iguales en cada vuelta; «Ayer» y la fecha corta no dependen del tiempo corrido (la red corre a `RED_HORA`). En computadora, cuando se llega a la página por la dirección, va sin «dónde estás» (técnica 2 de la lista junta: lo normal ahí es el desplegable de la 5.19, donde D-55 no aplica). No hace falta tocar `capturas-comun.ts`: la sesión lo confirma con `grep -n "Hace" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/e2e/capturas-comun.ts` antes de la CV.

- [ ] **Step 1: La prueba que falla**

```ts
import { describe, expect, it } from 'vitest';
import { avisosDe, cuandoAviso, hayNuevos } from '@/lib/panel/avisos-fila';
import type { NotificationView } from '@/lib/notifications/service';

const ahora = new Date('2026-12-09T17:00:00Z'); // miércoles 9, 12:00 en Cancún (UTC−5)
const aviso = (id: string, creado: string, leido: boolean, actor: NotificationView['actor'] = null): NotificationView => ({
  id,
  message: `Aviso ${id}`,
  href: '/panel',
  readAt: leido ? new Date(creado) : null,
  createdAt: new Date(creado),
  actor,
});

describe('cuandoAviso', () => {
  const c = (creado: string, ya = ahora) => cuandoAviso(new Date(creado), ya);

  it('del día: «Hace N min» y «Hace N h», nunca menos de un minuto', () => {
    expect(c('2026-12-09T16:40:00Z')).toBe('Hace 20 min');
    expect(c('2026-12-09T16:59:40Z')).toBe('Hace 1 min');
    expect(c('2026-12-09T17:00:30Z')).toBe('Hace 1 min'); // reloj del servidor un poco adelantado
    expect(c('2026-12-09T16:00:00Z')).toBe('Hace 1 h');
    expect(c('2026-12-09T14:05:00Z')).toBe('Hace 2 h');
    expect(c('2026-12-09T05:10:00Z')).toBe('Hace 11 h'); // 00:10 en Cancún: sigue siendo hoy
  });

  it('«Ayer» por el día de Cancún, no por 24 h', () => {
    expect(c('2026-12-09T04:50:00Z')).toBe('Ayer'); // 23:50 del martes en Cancún (ya miércoles en UTC)
    expect(c('2026-12-09T04:50:00Z', new Date('2026-12-09T05:10:00Z'))).toBe('Ayer'); // hace 20 min, pero antes de medianoche
    expect(c('2026-12-08T06:00:00Z')).toBe('Ayer'); // hace 35 h, el martes a la 1:00
  });

  it('más viejos: la fecha corta; de otro año, con el año', () => {
    expect(c('2026-12-08T04:30:00Z')).toBe('Lun 7 dic'); // 23:30 del lunes en Cancún
    expect(c('2026-12-02T15:00:00Z')).toBe('Mié 2 dic');
    expect(c('2025-12-07T15:00:00Z')).toBe('Dom 7 dic 2025');
  });
});

describe('avisosDe', () => {
  const avisos = avisosDe(
    [aviso('a', '2026-12-09T16:40:00Z', false, { name: 'Gaby', photoKey: 'f/gaby.webp' }), aviso('b', '2026-12-09T14:05:00Z', true), aviso('c', '2026-12-08T23:05:00Z', false)],
    ahora,
    (k) => `https://fotos.test/${k}`,
  );

  it('una sola lista, en el orden que llega, cada uno con su tiempo', () => {
    expect(avisos.map((a) => a.cuando)).toEqual(['Hace 20 min', 'Hace 2 h', 'Ayer']);
  });

  it('cada aviso dice si está sin leer y trae la foto de quien lo originó', () => {
    expect(avisos[0]).toEqual({ id: 'a', mensaje: 'Aviso a', cuando: 'Hace 20 min', sinLeer: true, quien: { nombre: 'Gaby', foto: 'https://fotos.test/f/gaby.webp' } });
    expect(avisos[1]).toMatchObject({ sinLeer: false, quien: null });
  });

  it('sabe si queda alguno sin leer', () => {
    expect(hayNuevos(avisos)).toBe(true);
    expect(hayNuevos(avisosDe([aviso('b', '2026-12-09T14:05:00Z', true)], ahora, (k) => k))).toBe(false);
    expect(hayNuevos([])).toBe(false);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `PNPM exec vitest run tests/avisos-fila.test.ts`
Expected: FAIL, «Failed to resolve import "@/lib/panel/avisos-fila"».

- [ ] **Step 3: Las filas**

```ts
import { dayLabelShort, daysBetween, studioDate } from '@/lib/booking/time';
import type { NotificationView } from '@/lib/notifications/service';

/** Un aviso, ya listo para pintarse en el navegador (se puede mandar desde una acción: sin fechas). */
export type AvisoFila = { id: string; mensaje: string; cuando: string; sinLeer: boolean; quien: { nombre: string; foto: string | null } | null };

/**
 * Cuándo llegó un aviso (lista junta, duda 17): del día, «Hace 20 min» / «Hace 3 h» (nunca menos de un minuto: así no
 * hay un «Ahora» que la red no sepa fijar); del día anterior, «Ayer»; más viejo, «Lun 7 dic» («Dom 7 dic 2025» si es
 * de otro año). Hoy y ayer son días de Cancún (`studioDate`), no 24 h: a las 00:10, lo de las 23:50 ya es «Ayer».
 */
export function cuandoAviso(at: Date, ahora: Date): string {
  const dia = studioDate(at);
  const hoy = studioDate(ahora);
  const dias = daysBetween(dia, hoy);
  if (dias <= 0) {
    const min = Math.max(1, Math.floor((ahora.getTime() - at.getTime()) / 60_000));
    return min < 60 ? `Hace ${min} min` : `Hace ${Math.floor(min / 60)} h`;
  }
  if (dias === 1) return 'Ayer';
  const corto = dayLabelShort(dia);
  return dia.slice(0, 4) === hoy.slice(0, 4) ? corto : `${corto} ${dia.slice(0, 4)}`;
}

/** Los avisos en una sola lista (del más nuevo al más viejo, como llegan), sin títulos de día: cada uno con su tiempo. */
export function avisosDe(items: NotificationView[], ahora: Date, urlDeFoto: (key: string) => string): AvisoFila[] {
  return items.map((n) => ({
    id: n.id,
    mensaje: n.message,
    cuando: cuandoAviso(n.createdAt, ahora),
    sinLeer: !n.readAt,
    quien: n.actor ? { nombre: n.actor.name, foto: n.actor.photoKey ? urlDeFoto(n.actor.photoKey) : null } : null,
  }));
}

export const hayNuevos = (avisos: AvisoFila[]) => avisos.some((a) => a.sinLeer);
```

`groupByDay` y `timeLabel` de `src/lib/notifications/group.ts` se quedan (los usan `tests/notifications-group.test.ts` y, hasta esta tarea, la pantalla vieja): al terminar, `grep -rn "groupByDay" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src`; si ya nadie la usa, se anota en el informe para el paso 6 (no se borra aquí).

- [ ] **Step 4: Correrla y ver que pasa**

Run: `PNPM exec vitest run tests/avisos-fila.test.ts`
Expected: PASS (6).

- [ ] **Step 5: La lista** (la usan la pantalla y el desplegable de 5.19; sin `'use client'`: sirve en los dos lados)

```tsx
import { Bell } from 'lucide-react';
import { openNotificationAction } from '@/app/panel/avisos/actions';
import { Avatar } from '@/components/kit/avatar';
import type { AvisoFila } from '@/lib/panel/avisos-fila';
import { cn } from '@/lib/utils';

/**
 * Los avisos en una sola lista, sin títulos de día (bloque 5, `avisos`; lista junta, duda 17): cada uno es un botón que
 * lo abre (lo marca leído y lleva a lo que avisa; en «Ver como» solo lleva) y dice cuándo llegó («Hace 20 min», «Ayer»,
 * «Lun 7 dic»). Sin leer: la letra a 600, «Sin leer:» para el lector y el punto tierra. `alAbrir`: el desplegable de
 * 5.19 se cierra al tocar un aviso, también si lleva a la misma pantalla (ahí no cambia la ruta).
 */
export function AvisosLista({ avisos, alAbrir }: { avisos: AvisoFila[]; alAbrir?: () => void }) {
  return (
      <ul className="flex flex-col [&>li+li]:border-t">
        {avisos.map((a) => (
          <li key={a.id}>
            {/* React manda la acción en el `submit`; cerrar el desplegable ahí no la detiene. */}
            <form action={openNotificationAction.bind(null, a.id)} onSubmit={alAbrir}>
              <button
                type="submit"
                className="flex min-h-16 w-full items-center gap-3.5 rounded-[var(--r-m)] py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-em motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[.99]"
              >
                {a.quien ? (
                  <Avatar name={a.quien.nombre} src={a.quien.foto} className="size-10 flex-none" />
                ) : (
                  <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
                    <Bell className="size-5" />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
                  <span className={cn('text-base', a.sinLeer ? 'font-semibold' : 'font-medium')}>
                    {a.sinLeer && <span className="sr-only">Sin leer: </span>}
                    {a.mensaje}
                  </span>
                  <span className="text-sm text-muted-ink">{a.cuando}</span>
                </span>
                {a.sinLeer && <span aria-hidden className="size-[0.5625rem] flex-none rounded-full bg-em" />}
              </button>
            </form>
          </li>
        ))}
      </ul>
  );
}
```

- [ ] **Step 6: «Marcar todos como leídos».** Reemplazar todo `mark-all-read-button.tsx` por:

```tsx
'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { LIGA } from '@/components/kit/renglon-dato';
import { GENERIC_ERROR } from '@/lib/messages';
import { markAllReadAction } from './actions';

/** Liga de texto (`.c-tx`). Al terminar desaparece: el foco pasa al título para no perderse. `alTerminar`: el desplegable recarga. */
export function MarkAllReadButton({ titleId, alTerminar }: { titleId: string; alTerminar?: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className={LIGA}
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() =>
        startTransition(async () => {
          try {
            await markAllReadAction();
            alTerminar?.();
            document.getElementById(titleId)?.focus();
          } catch {
            toast.error(GENERIC_ERROR);
          }
        })
      }
    >
      {pending ? 'Marcando…' : 'Marcar todos como leídos'}
    </button>
  );
}
```

- [ ] **Step 7: La pantalla.** Reemplazar todo `page.tsx` por:

```tsx
import { Bell } from 'lucide-react';
import { EmptyState } from '@/components/kit/empty-state';
import { PageHead } from '@/components/kit/page-head';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { listNotifications } from '@/lib/notifications/service';
import { avisosDe, hayNuevos } from '@/lib/panel/avisos-fila';
import { getPhotoStorage } from '@/lib/photos/storage';
import { requirePanelSession } from '@/lib/session';
import { AvisosLista } from './avisos-lista';
import { MarkAllReadButton } from './mark-all-read-button';

const TITLE_ID = 'avisos-titulo';

/**
 * Avisos (bloque 5, `avisos`). En el celular es una pantalla hija («LÜMA» y ✕, del armazón). En computadora lo normal
 * es que se despliegue bajo la campana; aquí se llega por la dirección (una liga, un aviso, recargar).
 */
export default async function AvisosPage() {
  const { real, viewed, viewAsEnded } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real; // en "Ver como", los avisos de la persona vista, solo para mirar
  const storage = getPhotoStorage();
  const avisos = avisosDe(await listNotifications(db, member.id, 50), new Date(), (k) => storage.url(k));
  const marcar = !viewed && !viewAsEnded && hayNuevos(avisos);

  return (
    <div className="mx-auto flex w-full max-w-[42.5rem] flex-col gap-4">
      <PageHead id={TITLE_ID} eyebrow="Para ti" title="Avisos" className="rise" />
      {avisos.length === 0 ? (
        <Card className="rise gap-0 p-0" style={{ '--i': 1 } as React.CSSProperties}>
          <EmptyState enTarjeta className="py-16" icon={<Bell />} title="Todo en calma">
            <p>Cuando haya algo para ti, te avisamos aquí y en la campana.</p>
          </EmptyState>
        </Card>
      ) : (
        <>
          {/* Celular: sobre la tarjeta, a la derecha (`.b5-avt`, `-8 0`). Computadora: dentro de la tarjeta de 680, arriba
              de la lista y sin el margen (`.b5-avp .b5-avt`, p5-linea.css:142; `f === 'pagina'`, p5-linea.js:264). Una
              sola se ve a la vez; la escondida no cuenta para el lector. */}
          {marcar && (
            <div className="-my-2 flex justify-end lg:hidden">
              <MarkAllReadButton titleId={TITLE_ID} />
            </div>
          )}
          <Card className="rise gap-0 px-5 py-2 lg:px-6" style={{ '--i': 1 } as React.CSSProperties}>
            {marcar && (
              <div className="hidden justify-end lg:flex">
                <MarkAllReadButton titleId={TITLE_ID} />
              </div>
            )}
            <AvisosLista avisos={avisos} />
          </Card>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 8: Borrar el filtro.** `git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base rm src/app/panel/avisos/filter-chips.tsx`, y `grep -rn "filter-chips\|FilterChips" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src`: nada.

- [ ] **Step 9: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test`.

- [ ] **Step 10: CV.** Dibujo: `avisos-cel,p.avisos.rol=ger#avisos-cel avisos-cel,p.avisos.rol=ger,p.avisos.que=vacio#avisos-vacio avisos-cel,p.avisos.rol=coach,p.avisos.que=leidos#avisos-leidos`. App: `avisos` (dueña, vacío) a 390, 1024, 1280 y 1440, y a mano con la coach de prueba (dos sin leer) a 390 y 1280: sin títulos de día, cada aviso con «Hace N min» bajo el texto, como el dibujo. Texto de apoyo: ninguno; el de vacío es el del dibujo (spec §3). Efectos: la pantalla entra (`rise`), cada aviso se hunde al apretar, «Marcar todos» se aclara al apretar.

Pruebas de navegador que rompen (5.22): `avisos.spec.ts:20-69` (enlace de la campana, «Todo en calma.», «Volver al inicio», el filtro, «Marcar todo como leído», «No tienes avisos sin leer»; ahí mismo se suma que el aviso recién llegado dice «Hace N min» y que no hay título «Hoy»), `solicitudes.flujo.ts:66-69` (el botón «Revisar» de cada aviso) y `accesibilidad.spec.ts:10, 57-59` (abren `/panel/avisos?ver=sin-leer`: sin el filtro, el parámetro ya no hace nada y repiten la de `/panel/avisos`).

Pendiente anotado (no es función que se pierda): el dibujo trae Avisos «cargando» y «no se pudieron cargar» en celular (`p5-linea.js:253-254`). El panel no tiene `loading.tsx` ni `error.tsx` (hoy tampoco); queda para el paso 6, para todo el panel, y se anota en el informe de la tarea. La CV no los mira.

- [ ] **Step 11: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add -A src/lib/panel/avisos-fila.ts tests/avisos-fila.test.ts src/app/panel/avisos
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: Avisos con la ropa del bloque 5, sin filtro ni títulos de día, cada aviso con su tiempo y «Todo en calma» en el arco"
```

---

##### Task 5.17: «Ver como»: tarjeta que flota abajo

**Files:**
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/ver-como-tarjeta.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/shell.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/phone-bottom.tsx`, `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/use-regresar.ts`, `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/hooks/use-unsaved-guard.ts` (comentario) y, si aún nombran `--savebar-h`, `src/app/globals.css` y `src/components/ui/sonner.tsx` (Step 2b)
- Delete: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit/save-bar.tsx`, `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/save-bar-context.tsx` (Step 2b)

**Esta tarea borra la barra de guardar** (duda 6): va después de la 5.20, la última que deja de usar `useSaveBar` (Estudio, la ficha y Galería la dejan en 5.3, 5.5 y 5.6, tandas B y C), y de la 5.13 (`shell.tsx`, tanda E). La tarjeta ya no lee `useSaveBarSlot()`: no hay barra que esquivar.

Dibujo `vercomo` (`fuente\p5-linea.js:292-299`, forma `flota`): «Viendo como **Dani**» con el ojo en tierra y «Volver a mi panel» (liga en tierra). Valores: `.b5-vcf` gap 10, 14/1.3, ojo tierra, nombre 600, liga tierra de 40 (`p5-linea.css:172-176`); celular: 16 a los lados, 92 abajo (encima de la barra), mínimo 56, `6 16`, radio 20, blanca, sombra `0 0 0 1px --ln, 0 14px 30px -14px rgba(70,48,24,.35)` (`:182`); computadora: al centro, 24 abajo, lo que mide su texto, gap 14 (`:183`). Nada se guarda en ese modo: el servidor ya no escribe (`runEquipoAction`); aquí solo cambia el aviso. Se queda `role="region"` con nombre «Ver como» para el lector y las pruebas. Cuando «Ver como» termina solo (no está dibujado; lista junta, duda 23): la misma tarjeta, con «"Ver como" terminó» y el mismo «Volver a mi panel». La entrada usa la curva de la alumna (`CURVA_UI`, técnica 8), no la `--cv` del dibujo.

- [ ] **Step 1: La tarjeta**

```tsx
'use client';

import { Eye } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { LIGA } from '@/components/kit/renglon-dato';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';

/**
 * «Ver como» (bloque 5, `vercomo`): una tarjeta que flota abajo, en vez de la franja de arriba. En el celular va encima
 * de la barra (y de la tarjeta de Publicar, `--float-h`); en computadora, al centro. Ya no hay barra de guardar que
 * esquivar (duda 6: se guarda con el botón al final de cada pantalla). Entra subiendo 8 (`b5x-entra`, p5-v2.css:224),
 * sin movimiento si se pidió menos.
 */
export function VerComoTarjeta({ viewAs }: { viewAs: { name: string } | { ended: true } }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        role="region"
        aria-label="Ver como"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CURVA_UI }}
        className={cn(
          'fixed inset-x-4 bottom-[calc(5.75rem+var(--float-h,0px))] z-40 flex min-h-14 items-center gap-2.5 rounded-[1.25rem] bg-surface px-4 py-1.5 text-sm leading-[1.3] text-ink shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)]',
          'lg:right-auto lg:bottom-6 lg:left-1/2 lg:w-max lg:-translate-x-1/2 lg:gap-3.5',
        )}
      >
        <Eye aria-hidden className="size-[1.375rem] flex-none text-em" />
        <p className="min-w-0 flex-1">
          {'name' in viewAs ? (
            <>
              Viendo como <b className="font-semibold">{viewAs.name}</b>
            </>
          ) : (
            <>«Ver como» terminó</>
          )}
        </p>
        <form action={stopViewAsAction}>
          <button type="submit" className={cn(LIGA, 'min-h-10 text-em')}>
            Volver a mi panel
          </button>
        </form>
      </motion.div>
    </MotionConfig>
  );
}
```

- [ ] **Step 2: Quitar la franja del armazón.** En `shell.tsx`:
  - Borrar todo el bloque `{viewAs && ( <div role="region" aria-label="Ver como" …> … </div> )}` (hoy renglones 70-88; buscarlo con `grep -n 'aria-label="Ver como"'`).
  - Borrar los imports que solo usaba la franja: `Eye` de `lucide-react` y `stopViewAsAction`.
  - Agregar `import { VerComoTarjeta } from './ver-como-tarjeta';` y ponerla donde estaban `<SaveBar />` y `<SaveBarGuard />` (los borra el Step 2b): `{viewAs && <VerComoTarjeta viewAs={viewAs} />}`.
  - Para que la tarjeta no tape el final de la pantalla, en el `className` de `<main>` sumar al final de su `cn(…)`: `viewAs && 'pb-[calc(var(--bottom-h)+var(--float-h,0px)+6.5rem)] lg:pb-28'` (la tarjeta mide 56 o más y va a 24 del borde; en el celular ya suma `--float-h`, igual que la tarjeta).

- [ ] **Step 2b: Borrar la barra de guardar** (duda 6; desde la 5.20 ya nadie usa `useSaveBar`: Estudio, la ficha y Galería la dejaron en 5.3, 5.5 y 5.6, y Mi perfil en 5.20). Primero `grep -rn "useSaveBar\b\|useSaveBar(" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src`: **nada** (si sale algo, se detiene y se avisa: falta una pantalla). Después:
  - `git rm src/components/kit/save-bar.tsx src/components/shell/save-bar-context.tsx`.
  - `shell.tsx`: fuera `import { SaveBar, SaveBarGuard } …`, `import { SaveBarProvider, useSaveBarSlot } …`, el envoltorio `<SaveBarProvider>…</SaveBarProvider>` (queda su hijo), `const dirty = !!useSaveBarSlot().state?.dirty;`, `<SaveBar />`, `<SaveBarGuard />` y el `dirty && 'lg:pb-32'` de `<main>` (con `grep -n "dirty" …/shell.tsx`, que no quede ninguno de la barra).
  - `phone-bottom.tsx`: sin `useSaveBarSlot` ni `dirty`; queda `return <Dock {...props} />;` y el comentario sin la barra de guardar («Lo que va abajo en el celular, en el espacio que reserva `--bottom-h`: la barra de partes.»). Si `Dock` ya no recibe `away` de nadie más, se deja la prop (la usa esconder al bajar, 3.4); si solo la usaba la barra, se anota en el informe para el paso 6.
  - `use-regresar.ts` (3.4; la 4.8 le sumó `pedirSalir`): sale la rama de la barra. Fuera `import { useSaveBarSlot } …`, `const { state, bump } = useSaveBarSlot();`, `const sucio = …` y el `if (sucio) { bump(); return; }`; la lista de dependencias queda `[router, pathname]`. La ✕ y el gesto siguen preguntando solo con `pedirSalir`, es decir, con la misma hoja «¿Salir sin guardar?» de `PreguntaAlSalir` que abre un enlace (respuesta 6: una sola pregunta; nada de `window.confirm` ni `UNSAVED_LEAVE` aquí). El comentario del gancho: «La ✕ y el gesto: con cambios sin guardar, la hoja «¿Salir sin guardar?» de `PreguntaAlSalir`; si no, a la pantalla anterior o a la madre.»
  - `--savebar-h`: `grep -rn "savebar-h" …/src`; si queda en `globals.css` o en `sonner.tsx` (la 4.8 quitó los `offset` de abajo), se borra. `data-savebar-focus` (`conflict-notice.tsx`) se queda: lo lee `enfocarElError` de la 4.8.
  - `src/lib/hooks/use-unsaved-guard.ts`: el comentario de `links: false` deja de nombrar `useSaveBar` («lo usa `PreguntaAlSalir`, que pregunta con su propia hoja, también por la ✕ y el gesto»).
  - `tests/save-bar.test.ts` se queda (prueba `link-guard.ts`, que sigue usando `PreguntaAlSalir`). La ayuda de `tests/e2e/contenido.spec.ts:18` la corrige la 5.22 (va en fila después de la 5.8, que también toca ese archivo).
  - `grep -rn "save-bar\|SaveBar\|useSaveBarSlot" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src`: nada.

- [ ] **Step 3: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test`.

- [ ] **Step 4: CV.** Dibujo: `vercomo-cel vercomo-pc vercomo-pc@1024x768#vercomo-1024`. App: `ver-como` (390, 1024, 1280, 1440). A mano con `PNPM dev`: en «Ver como», Mi perfil de la coach en computadora: la tarjeta no tapa «Cambia algo primero» al final (el `lg:pb-28`); en el celular, con la tarjeta de Publicar, una sobre otra sin encimarse. Sin barra: en Mi perfil (sesión de la coach), cambiar un texto y tocar un enlace del menú abre «¿Salir sin guardar?»; en la ficha de una coach a 390, cambiar la presentación y tocar la ✕ (o regresar deslizando) abre **la misma hoja**, no el cuadro del navegador, y «Salir sin guardar» regresa; la barra de abajo del celular ya no se esconde al escribir. Texto de apoyo: ninguno («Viendo como …» es el aviso mismo). Efectos: la tarjeta entra subiendo; la liga se aclara al apretar.

Pruebas de navegador que rompen (5.22): `contenido.spec.ts:712-713, 737` y `cuenta.spec.ts:102-110` (el texto de la franja y «Salir de esta vista»), e `inicio.spec.ts:14` («Salir de esta vista» dentro de la región «Ver como»).

- [ ] **Step 5: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add -A src/components/shell src/components/kit/save-bar.tsx src/lib/hooks/use-unsaved-guard.ts src/app/globals.css src/components/ui/sonner.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: «Ver como» en una tarjeta que flota abajo, con «Volver a mi panel»; fuera la barra de guardar, que ya nadie usa"
```

---

##### Task 5.18: Cuenta: «Tus datos» y «El panel»

**Files:**
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/page.tsx` (todo)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/account-photo.tsx` (el `return`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/name-form.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/password-form.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/text-size-picker.tsx` (el `return`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/request-email-toggle.tsx` (el `return`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/cuenta/sessions-card.tsx` (todo)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/photo-picker.tsx` (prop `compact`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit/confirm-dialog.tsx` (prop `cancelLabel`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/password-rules.ts` (`revisarCambioDeContrasena` y sus textos)
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/password-rules.test.ts` (los tres campos)

Dibujo `cuenta` (`fuente\p5-v2.js:85-111`, forma `dos`): «Gerencia» / «Cuenta»; tarjeta «Tus datos»: Tu foto («Solo la ve tu equipo en el panel», «Cambiar»), Nombre («Cambiar»), Correo (sin «Cambiar» si no es suyo: candado y «Para cambiarlo, pídeselo a Gerencia»), Contraseña («La cambiaste …», «Cambiar» abre la hoja «Cambiar tu contraseña»); tarjeta «El panel»: «Tamaño de la letra» / «Solo para ti» con la pista debajo (cambia la letra al tocar), «Avisarme por correo» / «Cuando una coach propone un cambio» con su interruptor (quien revisa solicitudes), y abajo, tras una línea, «Cerrar sesión» y «Cerrar en todos mis dispositivos» (hoja «¿Cerrar en todos tus dispositivos?»). Lado a lado en computadora. Valores: tarjetas `.b3-aj` dos columnas, gap 20, arriba (`p3-linea.css:75`); `.d-tj.b3-tj` `8 20` / `10 24` (`:41-42`); la pista a todo lo ancho, `0 0 8`, también en computadora y sin sangría (es pista, `pista5()` en `p5-v2.js:167`: `p5-v2.css:174-176`, `.pn.pc .b5v-lt .b1-seg.b5x-ps{padding:4px}`, pisa los 52 de `:56`); la sesión: línea arriba, 16 arriba, 6 de margen, gap `6 20` (`p5-v2.css:21`); el candado y su texto 13 en tierra (`p3-linea.css:49`).

Decidido (lista junta): **19**, el nombre en una hoja «Cambiar tu nombre», igual a la de la contraseña; **20 (distinta de lo recomendado)**, la contraseña con **los tres campos del dibujo**, «La de hoy», «La nueva» y «La nueva, otra vez» (`p5-v2.js:102`): la tercera tiene que ser igual a la segunda y, si no, el error sale en ese campo (D-54: el error toma el lugar del texto de apoyo); **21**, «Quitar» la foto como liga junto a «Cambiar»; **22**, el correo de Gerencia sin «Cambiar», con «Para cambiarlo, pídeselo a Soporte»; **6**, en las dos hojas el botón de guardar va al final, sin «Descartar» (la hoja trae «No, dejarlo así» / «No, dejarla así», como el dibujo) y, con algo escrito sin guardar, salir de la pantalla pregunta (`PreguntaAlSalir` de la 4.8). En el nombre, el botón es `BotonGuardar` (apagado con «Cambia algo primero» mientras el nombre es el mismo); en la contraseña, «Guardar contraseña» va siempre prendido, como el dibujo, y lo que falta lo dice cada campo al tocarlo.

- [ ] **Step 1: El selector de foto en chico.** En `src/components/photo-picker.tsx`:
  - En `type Props`, agregar: `/** En un renglón: solo la liga «Cambiar», sin la foto, el nombre ni la frase de abajo. */ compact?: boolean;` y sumarlo a la desestructuración de `PhotoPicker`.
  - Importar `import { LIGA } from '@/components/kit/renglon-dato';`.
  - Reemplazar el `<Button ref={triggerRef} … </Button>` del renglón 283-285 por:

```tsx
            {compact ? (
              <button ref={triggerRef} type="button" className={LIGA} aria-label={`Cambiar ${label.toLowerCase()}`} onClick={() => inputRef.current?.click()} disabled={disabled}>
                Cambiar
              </button>
            ) : (
              <Button ref={triggerRef} type="button" variant="secondary" aria-describedby={labelId} onClick={() => inputRef.current?.click()} disabled={disabled}>
                <ImageUp aria-hidden /> {currentUrl ? (changeText ?? 'Cambiar foto') : chooseText}
              </Button>
            )}
```

    (La rama de siempre conserva el `changeText` que le sumó la 5.6; si al llegar aquí el renglón dice otra cosa, se deja el texto que trae.)

  - Reemplazar `<p className="text-base text-muted-foreground">{hint}</p>` por `{!compact && <p className="text-base text-muted-foreground">{hint}</p>}`.
  - El error, en chico: dentro de la acción del renglón saldría apretado a la derecha. Cambiar `{!source && errorText}` por `{!source && !compact && errorText}` y, en `showError`, después del `setError(…)`, sumar:

```tsx
    // En un renglón (`compact`) no hay lugar para el error debajo del botón: sin la hoja abierta, sale en el aviso.
    if (compact && !source) toast.error(text);
```

    (`toast` ya está importado. Con la hoja abierta el error sigue saliendo dentro de ella, como hoy.)

- [ ] **Step 2: Tu foto en un renglón.** En `account-photo.tsx`, cambiar los imports (`Trash2` y `Button` salen; entran `LIGA, RenglonDato`) y reemplazar el `return (…)` por:

```tsx
  return (
    <RenglonDato
      inicio={<Avatar name={name} src={shown} className="size-10 flex-none text-base" />}
      titulo="Tu foto"
      apoyo="Solo la ve tu equipo en el panel"
      accion={
        readOnly ? undefined : (
          <span className="flex flex-none items-center gap-4">
            {ownUrl && (
              <button type="button" className={LIGA} onClick={remove} disabled={pending}>
                Quitar
              </button>
            )}
            <PhotoPicker purpose="cuenta" aspect={1} label="Tu foto" labelHidden hidePreview compact currentUrl={ownUrl} disabled={pending} onUploaded={(p) => void save(p.id)} />
          </span>
        )
      }
    />
  );
```

- [ ] **Step 3: El nombre en su hoja.** En `name-form.tsx`:
  - `NameForm` recibe además `onSaved?: (name: string) => void` y `onCancel?: () => void`; en `if (r.ok) { … }`, después de `toast.success(…)`, llama `onSaved?.(r.data);`. Suma `const formRef = useRef<HTMLFormElement>(null);` (import `useRef`).
  - Su `return`, como la hoja de la contraseña (duda 19) y con la pieza de guardar (duda 6; imports `BotonGuardar, PreguntaAlSalir` de `@/components/kit/guardar`):

```tsx
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-label="Cambiar tu nombre" className="flex flex-col gap-4">
      <LimitedField
        id="c-n"
        label="Nombre"
        value={name}
        onChange={(v) => {
          setName(v);
          setError(undefined);
        }}
        quiet
        max={60}
        overMessage="Tu nombre puede tener hasta 60 letras."
        error={error}
        busy={pending}
        required
      />
      <div className="flex flex-wrap gap-2.5">
        {/* `contents`: el botón se acomoda en la fila de la hoja, no al centro de la pantalla. */}
        <BotonGuardar cambios={changed} guardando={pending} texto="Guardar nombre" className="contents" />
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          No, dejarlo así
        </Button>
      </div>
      <PreguntaAlSalir cambios={changed} form={formRef} />
    </form>
  );
```

  - Agregar al final del archivo (con los imports `UserRound` de `lucide-react`, `Sheet` de `@/components/kit/sheet` y `LIGA, RenglonDato` de `@/components/kit/renglon-dato`):

```tsx
/** Cuenta › Tus datos › Nombre: el renglón y, al tocar «Cambiar», la hoja «Cambiar tu nombre». En «Ver como», solo se ve. */
export function NombreRenglon({ initial, readOnly }: { initial: string; readOnly: boolean }) {
  const [nombre, setNombre] = useState(initial);
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <RenglonDato
        icono={<UserRound />}
        etiqueta="Nombre"
        titulo={nombre}
        accion={
          readOnly ? undefined : (
            <button type="button" className={LIGA} aria-label="Cambiar tu nombre" onClick={() => setAbierta(true)}>
              Cambiar
            </button>
          )
        }
      />
      {!readOnly && (
        <Sheet open={abierta} onOpenChange={setAbierta} title="Cambiar tu nombre">
          <NameForm
            initial={nombre}
            onSaved={(n) => {
              setNombre(n);
              setAbierta(false);
            }}
            onCancel={() => setAbierta(false)}
          />
        </Sheet>
      )}
    </>
  );
}
```

- [ ] **Step 4a: Qué falta al cambiar la contraseña (lógica, con su prueba).** Los tres campos del dibujo (duda 20). En `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/password-rules.test.ts`, sumar (con `revisarCambioDeContrasena`, `CONTRASENA_DE_HOY_FALTA`, `CONTRASENA_OTRA_VEZ_FALTA`, `CONTRASENA_NO_COINCIDE`, `PASSWORD_MISSING_RULE` y `PASSWORD_TOO_LONG` en el import de `@/lib/password-rules`):

```ts
describe('revisarCambioDeContrasena (Cuenta, tres campos)', () => {
  const r = (deHoy: string, nueva: string, otraVez: string) => revisarCambioDeContrasena({ deHoy, nueva, otraVez });

  it('con las tres bien, nada que decir', () => {
    expect(r('prueba-e2e-123', 'otra-clave-456', 'otra-clave-456')).toEqual({});
  });
  it('la de hoy vacía se dice en su campo', () => {
    expect(r('', 'otra-clave-456', 'otra-clave-456')).toEqual({ deHoy: CONTRASENA_DE_HOY_FALTA });
  });
  it('la nueva corta o larga se dice en la nueva; la tercera espera a que la nueva sirva', () => {
    expect(r('x', 'corta', 'otra')).toEqual({ nueva: PASSWORD_MISSING_RULE });
    expect(r('x', 'a'.repeat(129), 'a'.repeat(129))).toEqual({ nueva: PASSWORD_TOO_LONG });
  });
  it('la tercera: vacía o distinta de la nueva, el error va en ella', () => {
    expect(r('x', 'otra-clave-456', '')).toEqual({ otraVez: CONTRASENA_OTRA_VEZ_FALTA });
    expect(r('x', 'otra-clave-456', 'otra-clave-457')).toEqual({ otraVez: CONTRASENA_NO_COINCIDE });
  });
  it('varios a la vez: cada uno en su campo', () => {
    expect(r('', 'otra-clave-456', 'otra')).toEqual({ deHoy: CONTRASENA_DE_HOY_FALTA, otraVez: CONTRASENA_NO_COINCIDE });
  });
});
```

  Correr `PNPM exec vitest run tests/password-rules.test.ts` → FAIL (no existe `revisarCambioDeContrasena`). En `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/password-rules.ts`, al final:

```ts
/** Cuenta › Cambiar tu contraseña: lo que se dice bajo cada campo (duda 20; el de la de hoy mal, `p5-v2.js:102`). */
export const CONTRASENA_DE_HOY_FALTA = 'Escribe tu contraseña de hoy.';
export const CONTRASENA_DE_HOY_MAL = 'La contraseña de hoy no es esa. Revísala y vuelve a intentar.';
export const CONTRASENA_OTRA_VEZ_FALTA = 'Escribe la nueva otra vez.';
export const CONTRASENA_NO_COINCIDE = 'No es igual a la nueva. Revísala.';

export type CambioDeContrasena = { deHoy: string; nueva: string; otraVez: string };

/**
 * Cuenta › Cambiar tu contraseña (los tres campos del dibujo): lo que falta, campo por campo, sin preguntarle al
 * servidor. La tercera se revisa solo cuando la nueva ya sirve: un error a la vez en ese par.
 */
export function revisarCambioDeContrasena({ deHoy, nueva, otraVez }: CambioDeContrasena): Partial<Record<keyof CambioDeContrasena, string>> {
  const e: Partial<Record<keyof CambioDeContrasena, string>> = {};
  if (!deHoy) e.deHoy = CONTRASENA_DE_HOY_FALTA;
  if (!passwordRules(nueva).ok) e.nueva = PASSWORD_MISSING_RULE;
  else if (nueva.length > PASSWORD_MAX_LENGTH) e.nueva = PASSWORD_TOO_LONG;
  else if (!otraVez) e.otraVez = CONTRASENA_OTRA_VEZ_FALTA;
  else if (otraVez !== nueva) e.otraVez = CONTRASENA_NO_COINCIDE;
  return e;
}
```

  Correr otra vez → PASS (los 2 de antes y 5 nuevos).

- [ ] **Step 4: La contraseña en su hoja, con tres campos.** En `password-form.tsx`:
  - Imports: entran `Sheet` (`@/components/kit/sheet`), `PreguntaAlSalir` (`@/components/kit/guardar`), `LIGA, RenglonDato` (`@/components/kit/renglon-dato`) y, de `@/lib/password-rules`, `PASSWORD_RULE`, `PASSWORD_MISSING_RULE`, `PASSWORD_TOO_LONG`, `PASSWORD_MAX_LENGTH`, `CONTRASENA_DE_HOY_MAL` y `revisarCambioDeContrasena` (sale `passwordRules`); `Lock` se queda. Salen `MISSING_CURRENT` y `WRONG_CURRENT` (los reemplazan las constantes de 4a).
  - Estado: `type Errors = { deHoy?: string; nueva?: string; otraVez?: string };`; `current`/`next` pasan a `deHoy`/`nueva` y se suma `const [otraVez, setOtraVez] = useState('');` con su `otraVezRef`. `close()` limpia también `otraVez`. `const escrito = deHoy !== '' || nueva !== '' || otraVez !== '';` (para `PreguntaAlSalir`) y `const formRef = useRef<HTMLFormElement>(null);`.
  - `fail(e)`: el foco va al primer campo con error, en orden (`deHoy`, `nueva`, `otraVez`).
  - En `onSubmit`, la revisión de antes se cambia por `const found = revisarCambioDeContrasena({ deHoy, nueva, otraVez }); if (Object.keys(found).length) return fail(found);`; a `changePassword` van `currentPassword: deHoy, newPassword: nueva`; las respuestas del servidor quedan como hoy con los campos nuevos: `PASSWORD_TOO_SHORT` → `{ nueva: PASSWORD_MISSING_RULE }`; `PASSWORD_TOO_LONG` → `nueva.length > PASSWORD_MAX_LENGTH ? { nueva: PASSWORD_TOO_LONG } : { deHoy: CONTRASENA_DE_HOY_MAL }`; `INVALID_PASSWORD` → `{ deHoy: CONTRASENA_DE_HOY_MAL }`.
  - El efecto del foco queda solo para abrir (la hoja regresa el foco con `finalFocus`):

```ts
  useEffect(() => {
    if (open) deHoyRef.current?.focus();
  }, [open]);
```

    y se borra `wasOpen` (`currentRef` y `nextRef` pasan a `deHoyRef` y `nuevaRef`).
  - Reemplazar el bloque `if (!open) { return (…); }` y el `return (<form …>…</form>);` del final por un solo `return`. Los tres campos van en `flex flex-col gap-2.5` (`.b3-fo`, `p3-linea.css:174`); cada uno es el campo de la 4.5 (etiqueta 13/500, 6 de separación, 52 de alto, `F/libre-c.css:111-117`) con su `FieldMessage` debajo, que sale solo con error y en ese caso es lo único bajo el campo (D-54). «La nueva» lleva la regla como texto de ejemplo dentro del campo, como el dibujo (`placeholder`, `p5-v2.js:102`; el texto es `PASSWORD_RULE`, el mismo de Poner contraseña), y ya no el renglón de ayuda debajo:

```tsx
  return (
    <>
      <RenglonDato
        icono={<Lock />}
        titulo="Contraseña"
        apoyo={lastChanged ? `La cambiaste el ${lastChanged}` : 'Aún no la has cambiado'}
        accion={
          <button ref={openRef} type="button" className={LIGA} aria-label="Cambiar contraseña" onClick={() => setOpen(true)}>
            Cambiar
          </button>
        }
      />
      <Sheet open={open} onOpenChange={(o) => (o ? setOpen(true) : !pending && close())} title="Cambiar tu contraseña" finalFocus={openRef}>
        <form ref={formRef} onSubmit={onSubmit} noValidate aria-label="Cambiar contraseña" className="flex flex-col gap-4">
          <div className="flex flex-col gap-2.5">
            <Campo id="p1" etiqueta="La de hoy" error={errors.deHoy}>
              <PasswordInput
                ref={deHoyRef}
                id="p1"
                showLabel="Mostrar la de hoy"
                name="current-password"
                autoComplete="current-password"
                value={deHoy}
                onChange={(e) => {
                  setDeHoy(e.target.value);
                  setErrors((x) => ({ ...x, deHoy: undefined }));
                }}
                aria-invalid={errors.deHoy ? true : undefined}
                aria-describedby={errors.deHoy ? 'm-p1' : undefined}
                required
              />
            </Campo>
            <Campo id="p2" etiqueta="La nueva" error={errors.nueva}>
              <PasswordInput
                ref={nuevaRef}
                id="p2"
                showLabel="Mostrar la nueva"
                name="new-password"
                autoComplete="new-password"
                placeholder={PASSWORD_RULE}
                value={nueva}
                onChange={(e) => {
                  setNueva(e.target.value);
                  // Si la tercera ya decía que no coincide, puede que ahora sí: se revisa al guardar otra vez.
                  setErrors((x) => ({ ...x, nueva: undefined, otraVez: undefined }));
                }}
                aria-invalid={errors.nueva ? true : undefined}
                aria-describedby={errors.nueva ? 'm-p2' : undefined}
                required
              />
            </Campo>
            <Campo id="p3" etiqueta="La nueva, otra vez" error={errors.otraVez}>
              <PasswordInput
                ref={otraVezRef}
                id="p3"
                showLabel="Mostrar la nueva, otra vez"
                name="new-password-again"
                autoComplete="new-password"
                value={otraVez}
                onChange={(e) => {
                  setOtraVez(e.target.value);
                  setErrors((x) => ({ ...x, otraVez: undefined }));
                }}
                aria-invalid={errors.otraVez ? true : undefined}
                aria-describedby={errors.otraVez ? 'm-p3' : undefined}
                required
              />
            </Campo>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {/* Siempre prendido, como el dibujo: lo que falte lo dice cada campo al tocarlo. */}
            <Button type="submit" loading={pending}>
              Guardar contraseña
            </Button>
            <Button type="button" variant="outline" onClick={close} disabled={pending}>
              No, dejarla así
            </Button>
          </div>
          <PreguntaAlSalir cambios={open && escrito} form={formRef} />
        </form>
      </Sheet>
    </>
  );
```

    y, al final del archivo, la envoltura de cada campo (la etiqueta arriba y el error abajo; el campo lo viste la 4.5):

```tsx
/** Un campo de la hoja: etiqueta, el campo y, solo con error, su mensaje (`m-<id>`), que es lo único debajo (D-54). */
function Campo({ id, etiqueta, error, children }: { id: string; etiqueta: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      <FieldMessage id={`m-${id}`}>{error}</FieldMessage>
    </div>
  );
}
```

    (Si la 4.5 dejó una pieza de campo con etiqueta y mensaje, se usa esa en lugar de `Campo`: `grep -rn "FieldMessage" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit`.)

- [ ] **Step 5: La letra en un renglón con la pista.** En `text-size-picker.tsx`, reemplazar el `return (…)` por (la pieza `Pista` ya la puso el paso 4 en lugar de `Segmented`; si el import todavía dice `Segmented`, se cambia aquí a `Pista` de `@/components/kit/pista`):

```tsx
  return (
    <div className="flex flex-col pb-2">
      <RenglonDato icono={<ALargeSmall />} titulo={<span id={labelId}>Tamaño de la letra</span>} apoyo="Solo para ti" className="pb-1" />
      <Pista
        options={OPTIONS}
        value={value}
        onChange={choose}
        labelledBy={labelId}
        describedBy={error ? msgId : undefined}
        selectOnFocus={false}
        className="w-full"
      />
      <FieldMessage id={msgId}>{error}</FieldMessage>
    </div>
  );
```

    con los imports `ALargeSmall` (`lucide-react`) y `RenglonDato` (`@/components/kit/renglon-dato`). Se borra el renglón «Se queda así cada vez que entres…» (D-54: el dibujo dice «Solo para ti»).

- [ ] **Step 6: Avisarme por correo.** En `request-email-toggle.tsx`, reemplazar el `return (…)` por (imports: `Mail` de `lucide-react`, `RenglonDato`; `titleId` y `descId` ya no se usan: se borran):

```tsx
  return (
    <RenglonDato
      icono={<Mail />}
      titulo="Avisarme por correo"
      apoyo="Cuando una coach propone un cambio"
      accion={
        <Switch
          aria-label="Avisarme por correo cuando una coach propone un cambio"
          aria-busy={saving || undefined}
          checked={on}
          readOnly={saving}
          onCheckedChange={(checked) => void toggle(checked)}
        />
      }
    />
  );
```

- [ ] **Step 7: La sesión.** Primero, en `src/components/kit/confirm-dialog.tsx`: sumar a `ConfirmDialogProps` `/** Lo que dice el botón de no hacer nada (por omisión, «Cancelar»). */ cancelLabel?: string;`, desestructurarlo con `cancelLabel = 'Cancelar'` y poner `{cancelLabel}` en lugar del `Cancelar` fijo del botón secundario (el dibujo dice «No, dejarlo así», `p5-v2.js:104`; los demás `ConfirmDialog` no cambian). Después, reemplazar todo `sessions-card.tsx` por:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { LIGA } from '@/components/kit/renglon-dato';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { almacenDeSesion, olvidarCampana } from '@/lib/panel/campanita';
import { SignOutButton } from './account-actions';

/**
 * Cuenta › El panel, abajo (`.b5v-ss`, p5-v2.css:21): «Cerrar sesión» aquí o en todos lados (también aquí) y volver a
 * Entrar. En «Ver como» la página no la usa.
 */
export function SessionsCard() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [closing, setClosing] = useState(false);

  async function closeEverywhere() {
    setClosing(true);
    try {
      const { error } = await authClient.revokeSessions();
      if (error) {
        toast.error(!error.status ? NETWORK_ERROR : error.status === 429 ? TOO_MANY_ATTEMPTS : SERVER_ERROR);
        setClosing(false);
        return;
      }
      olvidarCampana(almacenDeSesion());
      // Sin setClosing(false): el botón sigue esperando hasta que cambie la página.
      router.replace('/entrar');
      router.refresh();
    } catch {
      toast.error(NETWORK_ERROR);
      setClosing(false);
    }
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t pt-4 pb-3">
      <SignOutButton />
      <button type="button" className={LIGA} onClick={() => setAsking(true)}>
        Cerrar en todos mis dispositivos
      </button>
      <ConfirmDialog
        open={asking}
        title="¿Cerrar en todos tus dispositivos?"
        body="Vas a tener que entrar de nuevo en cada uno, también en este."
        confirmLabel="Sí, cerrar en todos"
        cancelLabel="No, dejarlo así"
        onConfirm={closeEverywhere}
        onCancel={() => setAsking(false)}
        confirming={closing}
      />
    </div>
  );
}
```

- [ ] **Step 8: La pantalla.** Reemplazar todo `page.tsx` por:

```tsx
import { Lock, Mail } from 'lucide-react';
import { PageHead } from '@/components/kit/page-head';
import { RENGLONES, RenglonDato, TITULO_TARJETA } from '@/components/kit/renglon-dato';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { getMyPhotos } from '@/lib/accounts/photo';
import { getAccountExtras } from '@/lib/accounts/self';
import { getTextSize } from '@/lib/accounts/text-size';
import { isSupportUser } from '@/lib/audit';
import { longDateShort } from '@/lib/dates';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requirePanelSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import { AccountPhoto } from './account-photo';
import { NombreRenglon } from './name-form';
import { PasswordForm } from './password-form';
import { RequestEmailToggle } from './request-email-toggle';
import { SessionsCard } from './sessions-card';
import { showRequestEmailToggle } from './show-email-toggle';
import { TextSizePicker } from './text-size-picker';

const TARJETA = cn(RENGLONES, 'rise gap-0 px-5 py-2 lg:px-6 lg:py-2.5');

/** Cuenta (bloque 5, `cuenta`): de todos, en dos tarjetas, «Tus datos» y «El panel», lado a lado en computadora. */
export default async function CuentaPage() {
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real;
  // La letra es de la persona real con sesión, también en "Ver como" (igual que en el layout del panel).
  const [textSize, extras, photos, support] = await Promise.all([
    getTextSize(db, real.id),
    getAccountExtras(db, real.id),
    // La foto es de la persona que se ve (en "Ver como", la vista), como el nombre y el correo.
    getMyPhotos(db, getPhotoStorage(), member.id),
    isSupportUser(db, member.id),
  ]);
  // El de Gerencia lo cambia Soporte; el de los demás, Gerencia (src/lib/accounts/email-change.ts).
  const manager = member.role === 'duena' || can(member, 'cuentas.gestionar');
  const quienCambiaCorreo = support ? null : manager ? 'Soporte' : 'Gerencia';
  // Solo quien revisa solicitudes, y no en "Ver como" (es un ajuste de la persona real).
  const avisosPorCorreo = showRequestEmailToggle({ member: real, viewing: !!viewed });

  return (
    <div className="mx-auto flex w-full max-w-[60rem] flex-col gap-6">
      <PageHead eyebrow={member.role ? ROLE_LABELS[member.role] : undefined} title="Cuenta" className="rise" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
        <Card className={TARJETA} style={{ '--i': 1 } as React.CSSProperties}>
          <h2 className={TITULO_TARJETA}>Tus datos</h2>
          <AccountPhoto key={photos.own ?? ''} name={member.name} own={photos.own} team={photos.team} readOnly={!!viewed} />
          <NombreRenglon initial={member.name} readOnly={!!viewed} />
          <RenglonDato
            icono={<Mail />}
            etiqueta="Correo"
            titulo={member.email}
            apoyo={
              quienCambiaCorreo && (
                <span className="inline-flex items-center gap-1 text-[0.8125rem] text-em">
                  <Lock aria-hidden className="size-3.5" />
                  Para cambiarlo, pídeselo a {quienCambiaCorreo}
                </span>
              )
            }
          />
          {viewed ? (
            <RenglonDato icono={<Lock />} titulo="Contraseña" apoyo="En «Ver como» no se cambia la contraseña de nadie." />
          ) : (
            <PasswordForm lastChanged={extras.passwordChangedAt ? longDateShort(extras.passwordChangedAt) : null} />
          )}
        </Card>

        <Card className={TARJETA} style={{ '--i': 2 } as React.CSSProperties}>
          <h2 className={TITULO_TARJETA}>El panel</h2>
          {viewed ? <RenglonDato icono={<Lock />} titulo="Tamaño de la letra" apoyo="En «Ver como» no se cambia la letra." /> : <TextSizePicker initial={textSize} />}
          {avisosPorCorreo && <RequestEmailToggle initial={extras.emailOnRequests} />}
          {viewed ? <p className="border-t py-4 text-muted-ink">En «Ver como» no se sale. Usa «Volver a mi panel», abajo.</p> : <SessionsCard />}
        </Card>
      </div>
    </div>
  );
}
```

  (Salen `session`, `eq`, `sessionStartLabel`, `Input` y `Label`: «Entraste … desde este teléfono» no va, D-54 y el dibujo.)

- [ ] **Step 9: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test` (si `tests/account-*.test.ts` miran estos componentes, se ajustan a los textos nuevos).

- [ ] **Step 10: CV.** Dibujo: `cuenta-cel,p.cuenta.rol=ger#cuenta-cel cuenta-pc,p.cuenta.rol=ger#cuenta-pc cuenta-pc@1024x768,p.cuenta.rol=ger#cuenta-1024 cuenta-cel,p.cuenta.rol=coach#cuenta-coach cuenta-cel,p.cuenta.rol=ger,p.cuenta.paso=pass#cuenta-pass cuenta-cel,p.cuenta.rol=ger,p.cuenta.paso=error#cuenta-pass-error cuenta-cel,p.cuenta.rol=ger,p.cuenta.paso=todos#cuenta-todos`. A mano, la hoja de la contraseña con los tres campos («La de hoy», «La nueva» con la regla de ejemplo dentro, «La nueva, otra vez») a 10 entre sí; con la tercera distinta, «No es igual a la nueva. Revísala.» bajo la tercera, su línea en tierra y el foco en ella; con la de hoy mal, el error bajo la primera. La hoja «Cambiar tu nombre» igual a la de la contraseña, con «Cambia algo primero» apagado hasta cambiar el nombre; con algo escrito en una hoja, recargar la pestaña pregunta. App: `cuenta` (dueña) y `coach-cuenta`, a 390, 1024, 1280 y 1440 (a 1024 con el menú abierto las dos tarjetas caben lado a lado sin partir «Cerrar en todos mis dispositivos»; si no, «Cerrar sesión» y la liga van una bajo otra, que ya lo permite `flex-wrap`). A mano: «Grande» en la pista cambia la letra de la pantalla al tocarla; las dos hojas suben (celular) y salen al centro (computadora). Texto de apoyo (5): «Solo la ve tu equipo en el panel» (evita creer que sale en la web), «Para cambiarlo, pídeselo a …» (dice por qué no hay «Cambiar»), «La cambiaste el …» (estado), «Solo para ti» (evita creer que cambia para todo el equipo), «Cuando una coach propone un cambio» (dice qué avisa el interruptor). Salen: «Se queda así cada vez que entres…», «Para que no se quede esperando.», «Entraste … desde este teléfono…», «Si no subes una, se usa la de tu ficha» y el renglón «Al menos 8 letras, números o signos.» bajo la contraseña nueva (pasa a texto de ejemplo dentro del campo, como el dibujo). Efectos: entran las dos tarjetas, la pista da su brinquito, el interruptor corre, las hojas suben, las ligas se aclaran al apretar.

Pruebas de navegador que rompen (5.22): casi todo `cuenta.spec.ts`, el bloque «Mi cuenta» de `avisos.spec.ts` (ver la tabla de 5.22) y `foto-cuenta.spec.ts:11, 12, 15, 21, 26, 28` (la frase de la foto, la cabecera con foto, «Cambiar foto», «Subir foto» y «Quitar foto»).

Pendiente anotado (no es función que se pierda): el dibujo trae Cuenta «cargando» y «no se pudo cargar» (`p5-v2.js:95`, `carga3` y `nocarga3`). El panel no tiene `loading.tsx` ni `error.tsx` (hoy tampoco); queda pendiente para el paso 6, para todo el panel (`loading.tsx` con `.luma-skel` y `error.tsx` con `EmptyState sinArco`), y se anota en el informe de la tarea. La CV de esta tarea no los mira.

- [ ] **Step 11: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/panel/cuenta src/components/photo-picker.tsx src/components/kit/confirm-dialog.tsx src/lib/password-rules.ts tests/password-rules.test.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: Cuenta en dos tarjetas, «Tus datos» y «El panel», con la letra en la pista, el nombre en su hoja y la contraseña con tres campos"
```

---

##### Task 5.19: Avisos se despliega bajo la campana (computadora)

**Files:**
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/avisos/actions.ts` (una acción de lectura)
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/avisos-desplegable.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/notification-bell.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/top-bars.tsx` (la campana de computadora)

Dibujo `avisos` en computadora (`fuente\p5-linea.js:265`, forma `lista`): bajo la campana, un cuadro blanco de 400 con «Avisos», «Marcar todos como leídos» y su ✕; adentro la misma lista. Como la pantalla (5.16, dudas 16 y 17): sin títulos de día y cada aviso con su tiempo. Valores: `.b5-pop` 400, alto máximo `100% − 100`, `8 20 10`, radio 24, sombra `0 0 0 1px --ln, 0 24px 60px -20px rgba(44,44,44,.3)` (`p5-linea.css:144`); cabecera 56, gap 10, título 22 (`:145-146`); la ✕ de 40 con borde interior (`:147`); vacío `36 8` (`:150`); baja `b5x-baja` −14 y aparece en `.22s` (`p5-v2.css:229, 253`). Cargando: un renglón de 18 al 70 % y dos de 44 (`p5-linea.js:253`). Error: «No se pudieron cargar» / «Revisa tu internet y vuelve a intentar.» / «Intentar de nuevo» (`:254`). En el celular la campana sigue llevando a la pantalla (5.16).

La acción nueva solo **lee** (los mismos avisos que la pantalla): no hay migración ni cambio de reglas.

- [ ] **Step 1: La acción de lectura.** En `src/app/panel/avisos/actions.ts`, agregar los imports `import { toActionError, type ActionResult } from '@/lib/action-result';`, `import { listNotifications } from '@/lib/notifications/service';` (junto a los de ese módulo), `import { avisosDe, hayNuevos, type AvisoFila } from '@/lib/panel/avisos-fila';` y `import { getPhotoStorage } from '@/lib/photos/storage';`, y al final:

```ts
/** Lo que enseña el desplegable de la campana (computadora): los mismos avisos que la pantalla. Solo lee. */
export async function avisosDeLaCampanaAction(): Promise<ActionResult<{ avisos: AvisoFila[]; puedeMarcar: boolean }>> {
  const { real, viewed, viewAsEnded } = await requirePanelSession();
  const member = viewed ?? real;
  try {
    const storage = getPhotoStorage();
    const avisos = avisosDe(await listNotifications(db, member.id, 50), new Date(), (k) => storage.url(k));
    return { ok: true, data: { avisos, puedeMarcar: !viewed && !viewAsEnded && hayNuevos(avisos) } };
  } catch (err) {
    return toActionError(err);
  }
}
```

- [ ] **Step 2: El desplegable**

```tsx
'use client';

import { Popover } from '@base-ui/react/popover';
import { Bell, WifiOff, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { avisosDeLaCampanaAction } from '@/app/panel/avisos/actions';
import { AvisosLista } from '@/app/panel/avisos/avisos-lista';
import { MarkAllReadButton } from '@/app/panel/avisos/mark-all-read-button';
import { EmptyState } from '@/components/kit/empty-state';
import { buttonVariants } from '@/components/ui/button';
import type { AvisoFila } from '@/lib/panel/avisos-fila';

type Estado = { que: 'cargando' } | { que: 'error' } | { que: 'listo'; avisos: AvisoFila[]; puedeMarcar: boolean };

/**
 * Avisos en computadora (bloque 5, `avisos`): se despliegan bajo la campana. Se piden al abrir; al tocar un aviso se
 * cierra (`alAbrir`, aunque lleve a la misma pantalla) y también si cambia la pantalla por otro lado. Alto máximo, el
 * de la ventana menos 100 (`.b5-pop`, p5-linea.css:144). El foco regresa a la campana al cerrar (Popover).
 */
export function AvisosDesplegable({ etiqueta, className, children }: { etiqueta: string; className: string; children: React.ReactNode }) {
  const tituloId = useId();
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<Estado>({ que: 'cargando' });
  const pathname = usePathname();
  const [ruta, setRuta] = useState(pathname);
  if (pathname !== ruta) {
    setRuta(pathname);
    if (abierto) setAbierto(false);
  }

  async function cargar() {
    setEstado({ que: 'cargando' });
    try {
      const r = await avisosDeLaCampanaAction();
      setEstado(r.ok ? { que: 'listo', ...r.data } : { que: 'error' });
    } catch {
      setEstado({ que: 'error' });
    }
  }

  return (
    <Popover.Root
      open={abierto}
      onOpenChange={(o) => {
        setAbierto(o);
        if (o) void cargar();
      }}
    >
      <Popover.Trigger aria-label={etiqueta} className={className}>
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={12} className="z-[60]">
          <Popover.Popup className="flex max-h-[min(calc(100dvh-6.25rem),var(--available-height))] w-[25rem] flex-col overflow-y-auto overscroll-contain rounded-[1.5rem] bg-surface px-5 pt-2 pb-2.5 text-ink shadow-[0_0_0_1px_var(--line),0_24px_60px_-20px_rgba(44,44,44,.3)] outline-none transition-[opacity,translate] duration-[220ms] ease-ui data-starting-style:-translate-y-3.5 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none">
            <header className="flex min-h-14 items-center gap-2.5">
              <Popover.Title id={tituloId} tabIndex={-1} className="flex-1 font-heading text-[1.375rem] outline-none">
                Avisos
              </Popover.Title>
              {estado.que === 'listo' && estado.puedeMarcar && <MarkAllReadButton titleId={tituloId} alTerminar={() => void cargar()} />}
              <Popover.Close aria-label="Cerrar los avisos" className="grid size-10 flex-none place-items-center rounded-full shadow-[inset_0_0_0_1px_var(--line)] outline-none hover:text-em focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                <X aria-hidden className="size-5" />
              </Popover.Close>
            </header>
            {estado.que === 'cargando' ? (
              <div aria-busy="true" aria-label="Cargando" className="flex flex-col gap-2.5 py-2">
                <span className="luma-skel h-[1.125rem] w-[70%] rounded-full" />
                <span className="luma-skel h-11 rounded-[var(--r-m)]" />
                <span className="luma-skel h-11 rounded-[var(--r-m)]" />
              </div>
            ) : estado.que === 'error' ? (
              <EmptyState
                enTarjeta
                sinArco
                className="px-2 py-9"
                icon={<WifiOff />}
                title="No se pudieron cargar"
                action={
                  <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => void cargar()}>
                    Intentar de nuevo
                  </button>
                }
              >
                <p>Revisa tu internet y vuelve a intentar.</p>
              </EmptyState>
            ) : estado.avisos.length === 0 ? (
              <EmptyState enTarjeta className="px-2 py-9" icon={<Bell />} title="Todo en calma">
                <p>Cuando haya algo para ti, te avisamos aquí y en la campana.</p>
              </EmptyState>
            ) : (
              <AvisosLista avisos={estado.avisos} alAbrir={() => setAbierto(false)} />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
```

- [ ] **Step 3: La campana elige.** En `notification-bell.tsx` (de 5.13): importar `import { AvisosDesplegable } from './avisos-desplegable';` y cambiar `NotificationBell` por:

```tsx
/**
 * La campana con su número de sin leer. En el celular lleva a Avisos (`enlace`); en computadora los despliega
 * debajo (`despliega`). Se mece solo cuando el armazón lo pide (`useCampanita`).
 */
export function NotificationBell({ count, modo = 'enlace' }: { count: number; modo?: 'enlace' | 'despliega' }) {
  const here = usePathname() === '/panel/avisos';
  const contenido = useCampanaQueSeMece(count);
  if (modo === 'despliega') {
    return (
      <AvisosDesplegable etiqueta={nombreCampana(count)} className={CAMPANA}>
        {contenido}
      </AvisosDesplegable>
    );
  }
  return (
    <Link href="/panel/avisos" aria-label={nombreCampana(count)} aria-current={here ? 'page' : undefined} className={CAMPANA}>
      {contenido}
    </Link>
  );
}
```

- [ ] **Step 4: En computadora, despliega.** En `top-bars.tsx`, la campana de computadora (la del renglón de la campana que dejó 3.5) pasa a `<NotificationBell count={unreadCount} modo="despliega" />`. La del celular se queda sin `modo`.

- [ ] **Step 5: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test` (si `tests/action-result-keys.test.ts` revisa las acciones, la nueva debe pasar sin tocarla: devuelve `ActionResult`).

- [ ] **Step 6: CV.** Dibujo: `avisos-pc,p.avisos.rol=ger#avisos-pc avisos-pc@1024x768,p.avisos.rol=ger#avisos-pc-1024 avisos-pc,p.avisos.rol=ger,p.avisos.que=vacio#avisos-pc-vacio avisos-pc,p.avisos.rol=ger,p.avisos.que=carga#avisos-pc-carga avisos-pc,p.avisos.rol=ger,p.avisos.que=error#avisos-pc-error`. App: `avisos-campana` a 1024, 1280 y 1440 (dueña: «Todo en calma»); a mano con la coach (2 sin leer): abre, «Marcar todos como leídos» deja la lista sin puntos y quita el número de la campana; Esc y la ✕ cierran y el foco vuelve a la campana; tocar un aviso cierra y lleva a lo que avisa; a 1024 el cuadro no se sale de la ventana. Texto de apoyo: ninguno (los de vacío y error son del dibujo). Efectos: el cuadro baja al abrir, cargando con la forma de lo que viene, cada aviso se hunde al apretar.

Pruebas de navegador que rompen (5.22): en computadora, `avisos.spec.ts:20-31` (la campana ya no es enlace ni lleva a la pantalla), y `solicitudes.flujo.ts` entero (corre en «Desktop Chrome», a 1280: `playwright.config.ts:36`): `bell` de `:18` es `getByRole('link')` y falla en `:26, :61, :66, :112, :136, :141, :211, :228`; `:66-69` toca la campana y espera la pantalla de Avisos.

- [ ] **Step 7: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/panel/avisos/actions.ts src/components/shell/avisos-desplegable.tsx src/components/shell/notification-bell.tsx src/components/shell/top-bars.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: en computadora los avisos se despliegan bajo la campana"
```

---

##### Task 5.20: Mi perfil de la coach (y «Mi perfil es de las coaches»)

**Files:**
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/mi-perfil/page.tsx` (todo)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/mi-perfil/my-profile.tsx` (imports, sin `useSaveBar` ni `discard`, `onSubmit` y el `return`)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/mi-perfil/adjust-notice.tsx` (todo)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/app/panel/mi-perfil/card-preview.tsx` (la nota)
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/kit/proposal-steps.tsx` (tamaño `fila`)

Dibujo `miperfil` (`fuente\p5-linea.js:228-245`): «Mi perfil» / «Así te ven en LÜMA»; los tres pasos en fila (`.b5-ps`); si hay algo en camino, una tarjeta con un renglón («Gerencia lo está revisando» / «Lo mandaste hoy. Te avisamos en la campana.» / «Cancelarlo»; «Gerencia aceptó tus cambios» / «Salen en la página cuando la publique.»; «Gerencia no aceptó el cambio» / ««…» Puedes proponerlo otra vez.»); la foto en arco con «Elegir foto» y «De pie o de medio cuerpo, con buena luz.»; «Lo que dice tu tarjeta» con «Sales como **José, Instructor**. Tu nombre y lo que eres en LÜMA los cambia Gerencia.», Certificación y Presentación; en celular «Ver mi página» abajo; en computadora, a la derecha, «Tu tarjeta» y «Ver mi página». Para Gerencia: arco con persona, «Mi perfil es de las coaches», «La ficha de cada quien la cambias tú, en Equipo.», «Ir a Equipo» (`:230`). Valores: `.b5-ps` gap 6; cada paso al centro, 13/1.2 `--t2`, en computadora en fila, 14, gap 10; el de ahora carbón 600 con el círculo carbón y el ícono marfil (`p5-linea.css:130-134`); foto `.d-ft.xl` 96 × 124 en arco (`libre-d.css:310`, la del selector es 104: se queda la pieza); `.b5-fo` gap 18 (`p5-linea.css:90-93`); `.b5-fm` gap 12 (`:94`); `.b5-nt` 14 `--t2`, negritas 600 carbón (`:57-58`); `.b5-vpc` al centro (`:60`); columna derecha 404 con línea fina (`libre-d.css:52-54`).

Decidido (lista junta):
- **Duda 6, guardar:** sin barra. «Mandar a revisión» (o «Mandar corrección» si ya hay una en revisión) es `BotonGuardar` de la 4.8 (`@/components/kit/guardar`) al final del formulario, al centro, apagado con «Cambia algo primero» mientras no hay cambios, como el dibujo (`p5-linea.js:236`); sin «Descartar» (y sin su «Deshacer»); si sale con cambios sin mandar, `PreguntaAlSalir` pregunta. Con el texto pasado de largo, el botón sigue prendido: al tocarlo, el campo dice el error y toma el foco (como hoy; D-54, el error va solo).
- **Duda 18:** se quedan «Ver mi tarjeta» en el celular, corregir mientras Gerencia revisa (el botón dice «Cambia algo primero» hasta que corrige algo; el dibujo lo quitaba), «Corregir y mandar otra vez» y «Hoy / Como quedaría» en pista; se suma «Ver mi página» abajo.
- **Duda 25:** se queda el renglón que dice qué cambio mandó y en qué quedó, con la ropa nueva, con las palabras de hoy y sin pieza nueva: en revisión, «Pediste cambiar {open.changes} ({open.when}). Te avisamos en la campana.»; no aceptado, «A tu cambio de {adjust.changes} ({adjust.when}). «…» Puedes proponerlo otra vez.»; aceptado, «Tu cambio de {approved.changes} sale en la página cuando la publique.». Por eso en 5.22 las búsquedas de «Pediste cambiar…» de `solicitudes.flujo.ts:50, :57, :160, :220` no cambian.
- **La barra de guardar se queda sin usos con esta tarea** (Estudio, la ficha y Galería la dejaron en 5.3, 5.5 y 5.6). No se borra aquí: la 5.13, en la misma tanda, toca `shell.tsx`; la borra la 5.17 (tanda F), que ya toca `shell.tsx` después de las dos.

- [ ] **Step 1: Los pasos en fila.** En `proposal-steps.tsx`: el tipo de `size` pasa a `'md' | 'sm' | 'fila'`; la primera línea de `ProposalSteps` es `if (size === 'fila') return <PasosEnFila stage={stage} className={className} />;`; y al final del archivo:

```tsx
/**
 * Los tres pasos en una fila (Mi perfil, bloque 5; `.b5-ps`, p5-linea.css:130-134): cada uno con su círculo y su nombre,
 * sin la frase de abajo. El de ahora (o el que regresó a ella) va en carbón.
 */
function PasosEnFila({ stage, className }: { stage: ProposalStage; className?: string }) {
  const marks = MARKS[stage];
  const pasos: { icon: LucideIcon; title: string }[] = [
    { icon: Pencil, title: 'Tú propones' },
    { icon: Eye, title: 'Gerencia revisa' },
    { icon: Globe, title: 'Sale en la página' },
  ];
  return (
    <ol aria-label="Cómo llega tu cambio a la página" className={cn('flex gap-1.5', className)}>
      {pasos.map((p, i) => {
        const mark = marks[i];
        const aqui = mark === 'now' || mark === 'back';
        const Icon = p.icon;
        return (
          <li
            key={p.title}
            aria-current={aqui ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center text-[0.8125rem] leading-[1.2] text-muted-ink lg:flex-row lg:justify-center lg:gap-2.5 lg:text-sm',
              aqui && 'font-semibold text-ink',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'grid size-10 flex-none place-items-center rounded-full transition-[background-color,color] duration-200',
                aqui ? 'bg-ink text-background' : 'bg-background shadow-[inset_0_0_0_1px_var(--line)]',
              )}
            >
              <Icon className="size-5" />
            </span>
            <span>
              {p.title}
              {mark && <span className="sr-only"> ({SR[mark]})</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
```

- [ ] **Step 2: «No aceptó el cambio».** Reemplazar todo `adjust-notice.tsx` por:

```tsx
'use client';

import { MessageCircle } from 'lucide-react';
import { LIGA, RenglonDato } from '@/components/kit/renglon-dato';
import type { ProfileData } from './profile-data';

type Adjust = NonNullable<ProfileData['last']>;

/**
 * Gerencia no aceptó el cambio: quién, a qué cambio (duda 25: se queda), su mensaje y «Corregir y mandar otra vez»
 * (bloque 5, `miperfil`, «noacepto»).
 */
export function AdjustNotice({ adjust, disabled, onCorrect }: { adjust: Adjust; disabled: boolean; onCorrect: () => void }) {
  const aCual = `A tu cambio de ${adjust.changes} (${adjust.when}).`;
  return (
    <RenglonDato
      icono={<MessageCircle />}
      titulo={`${adjust.reviewer?.name ?? 'Gerencia'} no aceptó el cambio`}
      apoyo={adjust.reason ? <>{aCual} «{adjust.reason}» Puedes proponerlo otra vez.</> : `${aCual} Puedes proponerlo otra vez.`}
      abajo={
        <button type="button" className={LIGA} onClick={onCorrect} disabled={disabled}>
          Corregir y mandar otra vez
        </button>
      }
    />
  );
}
```

- [ ] **Step 3: La nota de la tarjeta, sin caja.** En `card-preview.tsx`, importar `Info` de `lucide-react` y reemplazar `{note && <p className="rounded-[var(--r-m)] bg-tint p-4 text-base">{note}</p>}` por:

```tsx
      {note && (
        <p className="flex items-start gap-2 text-sm text-muted-ink">
          <Info aria-hidden className="mt-0.5 size-4 flex-none" />
          {note}
        </p>
      )}
```

- [ ] **Step 4: La pantalla de la coach.** En `my-profile.tsx`:
  - Imports: salen `Undo2`, `Notice`, `useSaveBar` (`@/components/shell/save-bar-context`) y, si ya nadie los usa en el archivo, `showUndo`; entran `CircleCheck`, `Globe` (`lucide-react`), `Card` (`@/components/ui/card`), `ConLado` (`@/components/kit/con-lado`, de la 5.1), `BotonGuardar, PreguntaAlSalir, enfocarElError` (`@/components/kit/guardar`, de la 4.8), `LIGA, RenglonDato, TITULO_TARJETA` (`@/components/kit/renglon-dato`), `SITE_URL` (`@/lib/site-url`) y `cn` (`@/lib/utils`).
  - **Guardar sin barra (duda 6).** Se borran `discard()`, el `discardUndo` con `dropDiscardUndo()` (y sus llamadas en `update` y `send`) y todo `const bar = useSaveBar({…})`. En su lugar:

```tsx
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || busy !== null) return;
    // Si no se mandó, el foco va al campo con el error (o al botón): `send` ya pidió el del campo si lo dijo el servidor.
    if (!(await send())) enfocarElError();
  }
```

    (`send` no cambia salvo por quitar `dropDiscardUndo()`. Con el texto pasado de largo el botón sigue prendido y el servidor devuelve el error del campo, como hoy: `contenido.spec.ts:778-800` lo prueba.)
  - Arriba del archivo, junto a las constantes:

```tsx
/** «Ver mi página» (`.b5-vp`): la web en otra pestaña. */
function VerMiPagina() {
  return (
    <a href={SITE_URL} target="_blank" rel="noopener" className={LIGA}>
      <Globe aria-hidden className="size-[1.125rem]" />
      Ver mi página
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  );
}
```

  - Reemplazar todo el `return (…)` de `MyProfile` por:

```tsx
  const estado = open ? (
    <RenglonDato
      icono={<Clock />}
      titulo="Gerencia lo está revisando"
      // Qué cambio mandó y cuándo (duda 25: se queda, con las palabras de hoy). `formatWhen`: «hoy, 10:42», «3 dic, 10:42».
      apoyo={`Pediste cambiar ${open.changes} (${open.when}). Te avisamos en la campana.`}
      accion={
        <button type="button" className={LIGA} onClick={() => void withdraw()} disabled={busy !== null} aria-busy={busy === 'retirar' || undefined}>
          {busy === 'retirar' ? 'Cancelando…' : 'Cancelarlo'}
        </button>
      }
    />
  ) : adjust ? (
    <AdjustNotice adjust={adjust} disabled={busy !== null} onCorrect={correct} />
  ) : approved ? (
    <RenglonDato icono={<CircleCheck />} titulo="Gerencia aceptó tus cambios" apoyo={`Tu cambio de ${approved.changes} sale en la página cuando la publique.`} />
  ) : null;

  return (
    // `@container`: «Ver mi tarjeta» (en `PageHead`, fuera de `ConLado`) sigue la misma regla que la columna derecha.
    <div className="@container flex flex-col gap-6 lg:gap-8">
      <PageHead
        id="mi-perfil-title"
        eyebrow="Mi perfil"
        title="Así te ven en LÜMA"
        className="rise"
        actions={
          <Button type="button" variant="outline" className="@min-[56rem]:hidden" onClick={() => setSheetOpen(true)}>
            <Eye aria-hidden />
            Ver mi tarjeta
          </Button>
        }
      />

      {/*
        La columna derecha es `ConLado` de la 5.1 (404 con línea fina, libre-d.css:52-54). Decide por el ancho del
        contenido (`@min-[56rem]`), no por el de la ventana: a 1024 el contenido mide unos 712 con el menú abierto y 848
        con el menú cerrado, los dos bajo 56rem (896), así que ahí la columna no sale y la tarjeta queda a un toque en
        «Ver mi tarjeta» y en «Ver mi página» de abajo, que siguen la misma regla. La CV a 1024 lo comprueba (Step 7).
      */}
      <ConLado
        enAngosto="no"
        ladoLabel="Tu tarjeta"
        lado={
          <>
            <CardPreview profile={profile} values={values} show={show} onShow={setShow} headingId="perfil-tarjeta-title" />
            <div className="flex justify-center">
              <VerMiPagina />
            </div>
          </>
        }
      >
          <section aria-label="Tu propuesta" className="rise flex flex-col gap-4" style={{ '--i': 1 } as React.CSSProperties}>
            <ProposalSteps stage={stage} size="fila" />
            <span role="status" className="sr-only">
              {statusText}
            </span>
            {estado && <Card className="gap-0 px-5 py-2 lg:px-6 lg:py-2.5">{estado}</Card>}
          </section>

          <form ref={formRef} onSubmit={(e) => void onSubmit(e)} noValidate className="flex min-w-0 flex-col gap-4">
            <Card className="rise gap-2 p-5 lg:p-6" style={{ '--i': 2 } as React.CSSProperties}>
              <div id="perfil-photo">
                <PhotoPicker
                  purpose="equipo"
                  aspect={3 / 4}
                  label="Tu foto"
                  labelHidden
                  hint="De pie o de medio cuerpo, con buena luz."
                  currentUrl={values.photoUrl}
                  disabled={busy !== null}
                  onUploaded={(p) => setPhoto(p.id, p.url)}
                />
              </div>
              {values.photoId !== null && (
                <button
                  type="button"
                  className={cn(LIGA, 'self-start')}
                  disabled={busy !== null}
                  onClick={() => {
                    setPhoto(null, member.photoUrl);
                    setFocusRequest({ id: 'perfil-photo' });
                  }}
                >
                  Dejar mi foto actual
                </button>
              )}
              {errors.photoId && (
                <p id="perfil-photoId" tabIndex={-1} aria-invalid="true" className="text-err-ink outline-none">
                  {errors.photoId}
                </p>
              )}
            </Card>

            <Card className="rise gap-3 p-5 lg:p-6" style={{ '--i': 3 } as React.CSSProperties}>
              <h2 id="perfil-texto-title" className={cn(TITULO_TARJETA, 'pt-0')}>
                Lo que dice tu tarjeta
              </h2>
              <p className="text-sm leading-[1.4] text-muted-ink">
                Sales como <b className="font-semibold text-ink">{member.name}, {member.role}</b>. Tu nombre y lo que eres en LÜMA los cambia Gerencia.
              </p>
              <LimitedField
                id="perfil-certification"
                label="Certificación"
                max={TEXT_LIMITS.certification}
                value={values.certification}
                error={errors.certification}
                busy={busy === 'enviar'}
                onChange={(v) => set('certification', v)}
              />
              <LimitedField
                id="perfil-bio"
                label="Tu presentación"
                multiline
                max={TEXT_LIMITS.bio}
                value={values.bio}
                error={errors.bio}
                busy={busy === 'enviar'}
                onChange={(v) => set('bio', v)}
                overMessage="No cabe en la tarjeta. Quítale unas palabras para poder mandarla."
              />
            </Card>

            {/* Lo que antes decía la barra cuando falla sin campo (sin internet, por ejemplo). Con error en un campo, va solo
                ese (D-54). */}
            {formError && Object.keys(errors).length === 0 && (
              <p role="alert" className="text-center font-medium text-em">
                {formError}
              </p>
            )}
            {/* Al final, al centro (duda 6; `p5-linea.js:236`): apagado con «Cambia algo primero» sin cambios. */}
            <BotonGuardar
              cambios={dirty}
              guardando={busy === 'enviar'}
              apagado={busy === 'retirar'}
              texto={open ? 'Mandar corrección' : 'Mandar a revisión'}
              textoGuardando="Mandando…"
            />
          </form>
          <PreguntaAlSalir cambios={dirty} form={formRef} />

          <div className="flex justify-center @min-[56rem]:hidden">
            <VerMiPagina />
          </div>
      </ConLado>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title="Tu tarjeta">
        <CardPreview profile={profile} values={values} show={show} onShow={setShow} />
      </Sheet>
    </div>
  );
```

    (El `statusText` de arriba no cambia. El `label` del selector pasa de «Foto» a «Tu foto»: lo lee el lector.)

- [ ] **Step 5: Para quien no es coach.** Reemplazar todo `page.tsx` por:

```tsx
import { Link2Off, User } from 'lucide-react';
import { PageHead } from '@/components/kit/page-head';
import { RenglonDato } from '@/components/kit/renglon-dato';
import { NoAccess } from '@/components/shell/no-access';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { MyProfile } from './my-profile';
import { loadProfileData } from './profile-data';

export default async function MiPerfilPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.proponer')) {
    // Gerencia (quien edita las fichas) llega aquí por la dirección: le dice dónde se cambian (bloque 5, `miperfil`).
    return can(member, 'equipo.editar') ? (
      <NoAccess icono={<User />} titulo="Mi perfil es de las coaches" texto="La ficha de cada quien la cambias tú, en Equipo." ir={{ href: '/panel/equipo', etiqueta: 'Ir a Equipo' }} />
    ) : (
      <NoAccess />
    );
  }
  const data = await loadProfileData(db, member);

  return (
    <div className="mx-auto max-w-6xl">
      {!data ? (
        <div className="flex flex-col gap-6">
          <PageHead eyebrow="Mi perfil" title="Así te ven en LÜMA" className="rise" />
          <Card role="status" className="rise max-w-2xl gap-0 px-5 py-2 lg:px-6" style={{ '--i': 1 } as React.CSSProperties}>
            <RenglonDato icono={<Link2Off />} titulo="Tu cuenta todavía no está ligada a tu ficha del equipo." apoyo="Pídele a Gerencia que la ligue desde Permisos." />
          </Card>
        </div>
      ) : (
        <MyProfile initial={data} />
      )}
    </div>
  );
}
```

- [ ] **Step 6: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test`. `grep -rn "size=\"sm\"" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src --include=*.tsx | grep ProposalSteps`: el Inicio sigue con `sm` (no cambia).

- [ ] **Step 7: CV.** Dibujo: `miperfil-cel,p.miperfil.rol=coach#miperfil-cel miperfil-pc,p.miperfil.rol=coach#miperfil-pc miperfil-pc@1024x768,p.miperfil.rol=coach#miperfil-1024 miperfil-cel,p.miperfil.rol=coach,p.miperfil.paso=espera#miperfil-espera miperfil-cel,p.miperfil.rol=coach,p.miperfil.paso=aceptada#miperfil-aceptada miperfil-cel,p.miperfil.rol=coach,p.miperfil.paso=noacepto#miperfil-noacepto miperfil-pc,p.miperfil.rol=ger#miperfil-ger`. App: `coach-mi-perfil` y `mi-perfil` (dueña: «Mi perfil es de las coaches») a 390, 1024, 1280 y 1440; a 1024, con el menú abierto y cerrado, la columna de 404 no sale (el contenido mide menos de 56rem), «Ver mi tarjeta» arriba y «Ver mi página» abajo sí, y el formulario va a todo lo ancho sin cortar; a 1280 y 1440 sale la columna y esos dos se esconden. Es comprobación: la regla ya la pone `ConLado`. Texto de apoyo (4): «Sales como … los cambia Gerencia.» (evita intentar cambiar el nombre aquí), «De pie o de medio cuerpo, con buena luz.» (evita una foto que no aceptan), «Pediste cambiar … Te avisamos en la campana.» (qué mandó, duda 25, y dónde llega la respuesta), «Tu cambio de … sale en la página cuando la publique.» (evita creer que ya salió), «A tu cambio de …» (a qué dijeron que no). Salen: la frase bajo el título, las dos de ayuda de los campos, «Mientras tanto, en la página sigue tu perfil de siempre…» y los textos de la barra («Cambios sin mandar», «Tu texto no cabe todavía»: lo dice el campo). Al final, al centro, «Cambia algo primero» apagado; al escribir, «Mandar a revisión» (o «Mandar corrección»); salir por una liga con cambios pregunta «¿Salir sin guardar?». Efectos: entra por partes (`rise`), el paso de ahora cambia de color, la foto se acerca al pasar el ratón (pieza del selector), los botones se hunden, el botón de mandar se prende al cambiar algo.

Pruebas de navegador que rompen (5.22): `solicitudes.flujo.ts` (los textos de Mi perfil; `:50, :57, :160, :220`, «Pediste cambiar…», **no** rompen: el texto se queda, duda 25; `:235`, sin cambios ya no hay «Mandar a revisión» que contar: queda «Cambia algo primero» apagado), `contenido.spec.ts:721-728` si busca textos que cambian, `:787` y `:797-799` («Tu texto no cabe todavía» y «Descartar» en Mi perfil), `:834` (sin cambios, «Cambia algo primero» apagado) y la prueba «en Mi perfil, Deshacer devuelve lo escrito con la barra de mandar» (`:932-955`: sin «Descartar», se borra).

- [ ] **Step 8: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/app/panel/mi-perfil src/components/kit/proposal-steps.tsx
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: Mi perfil de la coach con la ropa del bloque 5 y «Mi perfil es de las coaches» para Gerencia"
```

---

##### Task 5.21: El buscador: destinos que siguen al menú

**Files:**
- Create: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/lib/panel/buscador-destinos.ts`
- Test: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/buscador-destinos.test.ts`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/command-palette.tsx`
- Modify: `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src/components/shell/nav-items.ts` y `tests/nav.test.ts` (salen `searchSections` y `searchesPeople`, al juntar), `src/app/panel/buscar/actions.ts` (comentario)

Spec §4 y §5: el cuadro como está construido, salvo que sus destinos siguen al menú: **Permisos en vez de Usuarios**. Lo que dice a la derecha cada destino sale del dibujo (`BU5`, `fuente\p5-linea.js:302-305`), y el orden también salvo «Tu página»: primero las partes del menú (Inicio, Clases o Mis clases, Alumnas…), luego los renglones de Ajustes por grupo en el orden de la página de Ajustes («Tu página · …» primero, luego «Ajustes · …»), luego Mi perfil, Avisos y Cuenta. **«Ajustes» no está en `BU5`**: se deja como destino porque es una parte del menú y la spec §5 dice que los destinos siguen al menú; va con las partes del menú, sin frase a la derecha (no hay pista del dibujo). La barra «Buscar o ir a…» la hizo 3.5.

Decidido (lista junta, duda 24): **«Tu página» va primero también en el buscador**, en el mismo orden que la página de Ajustes (`GRUPOS_AJUSTES`, 3.2), no al final como el dibujo del buscador (`BU5`). Y (duda 5) «Ctrl K» con el beige claro del dibujo, `--hueso` `#ece5d6`, no con la arena (la arena es solo para lo elegido, lo activo y lo ocupado).

- [ ] **Step 0: La barra de 3.5.** Mirar el botón del buscador en `command-palette.tsx` contra `p5-v2.css:80-84`: 46 de alto, `0 10 0 16`, gap 10, borde interior `--ln` y `--ln2` al pasar el ratón, sin sombra, el texto en carbón, «Ctrl K» a 16 del texto con `6 9`, radio 8 y fondo `--hueso #ece5d6` (`bg-hueso` o `bg-(--hueso)`, el token de la 3.1; duda 5). Si algo no coincide, se corrige solo ese `className` en esta tarea.

- [ ] **Step 1: La prueba que falla**

```ts
import { describe, expect, it } from 'vitest';
import { buscaPersonas, destinosDeBusqueda } from '@/lib/panel/buscador-destinos';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';

const gerencia = new Set(DEFAULT_ROLE_TEMPLATES.duena);
const coach = new Set(DEFAULT_ROLE_TEMPLATES.coach);

describe('destinos del buscador', () => {
  it('Gerencia: lo del menú, los renglones de Ajustes por grupo (Permisos, no Usuarios), Avisos y Cuenta', () => {
    const d = destinosDeBusqueda(gerencia);
    // Clases y Alumnas entran cuando tengan pantalla (`existe`): entonces esta lista las suma después de Inicio.
    // «Tu página» primero, como la página de Ajustes (duda 24).
    expect(d.map((x) => x.label)).toEqual(['Inicio', 'Ajustes', 'Estudio', 'Equipo', 'Galería', 'Publicar', 'Permisos', 'Avisos', 'Cuenta']);
    expect(d.find((x) => x.label === 'Permisos')).toEqual({ kind: 'seccion', label: 'Permisos', href: '/panel/usuarios', hint: 'Ajustes · quién entra y qué puede hacer' });
    expect(d.find((x) => x.label === 'Estudio')?.hint).toBe('Tu página · contacto, dirección y redes');
    expect(d.some((x) => x.label === 'Usuarios')).toBe(false);
  });

  it('la coach: Inicio, Mi perfil, Avisos y Cuenta', () => {
    expect(destinosDeBusqueda(coach).map((x) => x.label)).toEqual(['Inicio', 'Mi perfil', 'Avisos', 'Cuenta']);
  });

  it('busca personas solo con quien edita fichas o gestiona cuentas', () => {
    expect(buscaPersonas(gerencia)).toBe(true);
    expect(buscaPersonas(coach)).toBe(false);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `PNPM exec vitest run tests/buscador-destinos.test.ts`
Expected: FAIL, «Failed to resolve import "@/lib/panel/buscador-destinos"».

- [ ] **Step 3: Los destinos**

```ts
import { partesDe } from '@/components/shell/nav-items';
import { gruposPara } from '@/lib/panel/ajustes-registro';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { SearchItem } from '@/lib/search';

/** Lo que dice a la derecha cada destino: el dibujo del buscador (`BU5`, fuente\p5-linea.js:302-305). */
const PISTAS: Readonly<Record<string, string>> = {
  Inicio: 'Tu día de un vistazo',
  Clases: 'El día, la semana y la lista',
  'Mis clases': 'Las que das y su lista',
  Alumnas: 'Sus fichas y sus paquetes',
  Caja: 'Los cobros de hoy',
  Reportes: 'Cómo va el estudio',
  'El horario de siempre': 'Ajustes · las clases',
  Paquetes: 'Ajustes · lo que vendes',
  Políticas: 'Ajustes · las reglas',
  Permisos: 'Ajustes · quién entra y qué puede hacer',
  Estudio: 'Tu página · contacto, dirección y redes',
  Equipo: 'Tu página · las fichas',
  Galería: 'Tu página · las fotos',
  Publicar: 'Tu página · mandar los cambios',
  'Mi perfil': 'Tu foto y tu presentación',
  Avisos: 'Lo que te espera',
  Cuenta: 'Tus datos y tu contraseña',
};

const MI_PERFIL = '/panel/mi-perfil';
const CUENTA = '/panel/cuenta';

function seccion(etiqueta: string, href: string, grupo?: string): SearchItem {
  // Un renglón de Ajustes que el dibujo no trae dice su grupo: «Ajustes · las clases».
  const hint = PISTAS[etiqueta] ?? (grupo ? `Ajustes · ${grupo.charAt(0).toLowerCase()}${grupo.slice(1)}` : undefined);
  return { kind: 'seccion', label: etiqueta, href, ...(hint ? { hint } : {}) };
}

/**
 * Lo que el buscador ofrece sin preguntarle al servidor (spec del panel §5: sus destinos siguen al menú). En el orden del
 * dibujo: las partes del menú, los renglones de Ajustes por grupo, Mi perfil, Avisos y Cuenta.
 */
export function destinosDeBusqueda(perms: ReadonlySet<PermissionKey>): SearchItem[] {
  const partes = partesDe(perms);
  const de = (href: string) => partes.filter((p) => p.href === href).map((p) => seccion(p.etiqueta, p.href));
  return [
    ...partes.filter((p) => p.href !== MI_PERFIL && p.href !== CUENTA).map((p) => seccion(p.etiqueta, p.href)),
    // En el orden de la página de Ajustes (GRUPOS_AJUSTES, 3.2): «Tu página» primero (duda 24).
    ...gruposPara(perms).flatMap((g) => g.renglones.map((r) => seccion(r.etiqueta, r.href, g.grupo))),
    ...de(MI_PERFIL),
    seccion('Avisos', '/panel/avisos'),
    ...de(CUENTA),
  ];
}

/** Además de secciones, encuentra personas: solo entonces hace falta pedir la lista. */
export function buscaPersonas(perms: ReadonlySet<PermissionKey>) {
  return perms.has('equipo.editar') || perms.has('cuentas.gestionar');
}
```

- [ ] **Step 4: Correrla y ver que pasa**

Run: `PNPM exec vitest run tests/buscador-destinos.test.ts`
Expected: PASS (3).

- [ ] **Step 5: El buscador los usa.** En `command-palette.tsx`:
  - Imports: del `import { iconoDeRuta, searchSections, searchesPeople } from './nav-items';` que dejó la 3.2 salen `searchSections, searchesPeople` (queda `import { iconoDeRuta } from './nav-items';`); entra `import { buscaPersonas, destinosDeBusqueda } from '@/lib/panel/buscador-destinos';`.
  - `iconFor` **no se toca**: la 3.2 ya lo dejó con `iconoDeRuta`, que busca en las partes, en los renglones de Ajustes y da el de Avisos.
  - `const sections = useMemo(() => searchSections(permissions), [permissions]);` pasa a `const sections = useMemo(() => destinosDeBusqueda(permissions), [permissions]);` y `const wantsPeople = searchesPeople(permissions);` a `const wantsPeople = buscaPersonas(permissions);`.
  - `grep -rn "searchSections\|searchesPeople" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/src C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests` → nada. Al juntar: `searchSections` y `searchesPeople` (3.2) hacen lo mismo que `destinosDeBusqueda` y `buscaPersonas`, así que **se borran** de `nav-items.ts` (con su `PISTAS`) y sus pruebas salen de `tests/nav.test.ts` (del import y sus `it`): las cubre `tests/buscador-destinos.test.ts`. La de que cada destino tiene ícono (`iconoDeRuta(i.href)` no es `null`, de la 3.2) no se borra: recorre `destinosDeBusqueda` en vez de `searchSections`, importado de `@/lib/panel/buscador-destinos`. El comentario de `src/app/panel/buscar/actions.ts:13` dice `destinosDeBusqueda`.

  - **Pregunta al salir (respuesta del usuario, 2026-12-08):** con cambios sin guardar, saltar desde el buscador pregunta con la misma hoja «¿Salir sin guardar?» que la ✕ y los enlaces. En `go` (hoy `command-palette.tsx:82-89`): `setOpen(false); if (!pedirSalir(() => router.push(item.href))) router.push(item.href);` con `import { pedirSalir } from '@/components/kit/guardar';` (4.8). Sin cambios, `pedirSalir` devuelve `false` y se salta directo, como hoy. Prueba de navegador en la 5.22: en Estudio, cambiar el teléfono, abrir el buscador, elegir «Galería» → sale la hoja; «Salir sin guardar» lleva a Galería y cancelar se queda en Estudio con el cambio.
  - Por eso la 5.21 depende también de la 4.8.
- [ ] **Step 6: Tipos, estilo y Vitest.** `PNPM exec tsc --noEmit -p .`, `PNPM lint`, `PNPM test`.

- [ ] **Step 7: CV.** Dibujo: `buscador-pc,p.buscador.rol=ger#buscador-ger buscador-pc,p.buscador.rol=coach#buscador-coach` (el cuadro es «como está construido»: se mira que la barra y los destinos coincidan). App: `armazon-buscador` a 1024, 1280 y 1440: los de «Tu página» antes que «Permisos» (duda 24), «Permisos» con «Ajustes · quién entra y qué puede hacer»; no sale «Usuarios»; «Ctrl K» sobre `#ece5d6` (duda 5). Texto de apoyo: las pistas de la derecha son del dibujo. Efectos: los del cuadro como está (baja y aparece); el atajo sube 1 al pasar el ratón por la barra (`p5-v2.css:286`).

Pruebas de navegador: `contenido.spec.ts:851-855` no cambia (`combobox "Buscar"` sigue; el botón lo dejó 3.5).

- [ ] **Step 8: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add src/lib/panel/buscador-destinos.ts tests/buscador-destinos.test.ts src/components/shell/command-palette.tsx src/components/shell/nav-items.ts tests/nav.test.ts src/app/panel/buscar/actions.ts
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Panel: los destinos del buscador siguen al menú (Permisos en vez de Usuarios)"
```

---

##### Task 5.22: Pruebas de navegador y red de esta mitad

**Files:**
- Modify: `tests/e2e/avisos.spec.ts`, `tests/e2e/cuenta.spec.ts`, `tests/e2e/foto-cuenta.spec.ts`, `tests/e2e/contenido.spec.ts`, `tests/e2e/publicar.spec.ts`, `tests/e2e/usuarios.spec.ts`, `tests/e2e/inicio.spec.ts`, `tests/e2e/accesibilidad.spec.ts`, `tests/e2e/solicitudes.flujo.ts` (todos bajo `C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/`)

**Qué cubre (para no pisarse con la 5.8):** la 5.22 arregla **solo lo que rompen las tareas 5.10 a 5.21**; lo que rompen 5.1 a 5.7 lo arregla la 5.8, que va antes. Por archivo y renglón de hoy:
- `avisos.spec.ts`: `:13-31` (5.13 alto 44, 5.16 y 5.19 la campana), `:34-69` (5.16), el bloque «Mi cuenta» `:72+` (5.18).
- `cuenta.spec.ts`: todo lo de la tabla del Step 3 (5.18) y `:102-110` (5.17).
- `foto-cuenta.spec.ts`: `:11, 12, 15, 21, 26, 28` (5.18).
- `contenido.spec.ts`: `:713` y `:737` (5.17), `:755` (5.14), `:721-728` si buscan textos de Mi perfil (5.20).
- `publicar.spec.ts:176` y `usuarios.spec.ts:107` (5.14).
- `inicio.spec.ts:14` (5.17).
- `accesibilidad.spec.ts:10, 59-60`: solo el `?ver=sin-leer` (5.16). Si la 5.8 ya movió esos renglones, se buscan con `grep -n "sin-leer"`.
- `solicitudes.flujo.ts`: `:18` y todas las `bell(…)` (5.19), `:66-69` (5.16 y 5.19), `:50, :57, :160, :220` y demás textos de Mi perfil (5.20).
- Las de «Más» de cualquier archivo (`/Mi cuenta$/`, 5.15).
Si al correr sale una falla de un renglón que no está aquí ni en la 5.8, se mira qué tarea la causó antes de arreglarla y se anota.

Una sola tarea porque varias tareas rompen el mismo archivo. Va sola y en fila (navegador).

- **Suma (respuesta del usuario, 2026-12-08):** la prueba del buscador que pregunta antes de salir que pide la 5.21 (en `tests/e2e/contenido.spec.ts`, junto a las de Estudio): cambiar el teléfono, abrir el buscador, elegir «Galería» → sale «¿Salir sin guardar?»; «Salir sin guardar» lleva a Galería y cancelar se queda en Estudio con el cambio.

- [ ] **Step 1: Avisos, con la dueña** (`avisos.spec.ts:13-31`). La prueba queda:

```ts
  test('una sola campanita consulta el número; en computadora se despliega y está vacía', async ({ page, isMobile }) => {
    let calls = 0;
    // Solo las que terminan: en desarrollo React monta dos veces y la primera consulta se cancela.
    page.on('requestfinished', (r) => {
      if (new URL(r.url()).pathname === '/api/avisos') calls++;
    });
    await page.goto('/panel');
    const bell = page.getByLabel('Avisos, ninguno nuevo', { exact: true }).locator('visible=true');
    await expect(bell).toHaveCount(1);
    expect((await bell.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.poll(() => calls).toBe(1);
    await page.waitForTimeout(500);
    expect(calls).toBe(1);

    await bell.click();
    if (isMobile) {
      await expect(page).toHaveURL(/\/panel\/avisos$/);
      await expect(page.getByRole('heading', { name: 'Avisos', level: 1 })).toBeVisible();
    } else {
      const avisos = page.getByRole('dialog', { name: 'Avisos' });
      await expect(avisos).toBeVisible();
      await expect(avisos.getByRole('heading', { name: 'Todo en calma' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(avisos).toBeHidden();
      await expect(bell).toBeFocused();
      return;
    }
    await expect(page.getByRole('heading', { name: 'Todo en calma' })).toBeVisible();
  });
```

- [ ] **Step 2: Avisos, con la coach** (`avisos.spec.ts:34-69`). Se suma primero la campanita y se reescribe la de abrir y marcar:

```ts
  test('la campanita se mece al entrar y queda quieta al recargar', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Basta con un tamaño; va antes de gastar los avisos');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const icono = page.locator('[data-campana-icono]').locator('visible=true');
    const quieta = (t: string) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';
    async function seMueve() {
      const fin = Date.now() + 1800;
      while (Date.now() < fin) {
        if (!quieta(await icono.evaluate((el) => getComputedStyle(el).transform))) return true;
        await page.waitForTimeout(50);
      }
      return false;
    }
    await visit(page, '/panel');
    expect(await seMueve()).toBe(true);
    await reload(page);
    expect(await seMueve()).toBe(false);
  });

  test('abre un aviso y marca todos como leídos', async ({ page }, info) => {
    // Los avisos de prueba se gastan una vez: basta con un tamaño de pantalla.
    test.skip(info.project.name !== 'computadora', 'Usa los avisos de la base de prueba una sola vez');
    await page.goto('/panel/avisos');
    const bell = (name: string) => page.getByLabel(name, { exact: true }).locator('visible=true');
    const sinLeer = page.getByRole('main').getByRole('button', { name: /^Sin leer: / });
    await expect(bell('Avisos, 2 sin leer')).toBeVisible();
    await expect(sinLeer).toHaveCount(2);
    // Sin títulos de día (lista junta, duda 17): cada aviso dice cuándo llegó. `e2e-prepare.ts:51-52` los siembra al
    // arrancar la corrida, así que dicen «Hace N min» o «Hace N h» («Ayer» solo si la corrida cruzó la medianoche).
    await expect(page.getByRole('main').getByRole('heading', { name: 'Hoy', exact: true })).toHaveCount(0);
    await expect(sinLeer.first()).toContainText(/(Hace \d+ (min|h)|Ayer)$/);

    // Este aviso lleva a la misma pantalla: el número igual se actualiza.
    await page.getByRole('button', { name: /Revisa tu horario de la semana/ }).click();
    await expect(bell('Avisos, 1 sin leer')).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/avisos$/);
    await expect(sinLeer).toHaveCount(1);

    await page.getByRole('button', { name: 'Marcar todos como leídos' }).click();
    // Al marcar todo, la liga desaparece y el foco pasa al título.
    await expect(page.getByRole('heading', { name: 'Avisos', exact: true })).toBeFocused();
    await expect(sinLeer).toHaveCount(0);
    await expect(bell('Avisos, ninguno nuevo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar todos como leídos' })).toHaveCount(0);
  });
```

  (`reload` viene de `./helpers`, ya importado.)

- [ ] **Step 3: Cuenta** (`cuenta.spec.ts` y el bloque «Mi cuenta» de `avisos.spec.ts:72+`). Cambios uno por uno:

| Hoy | Queda |
|---|---|
| `getByRole('button', { name: 'Cambiar contraseña' })` | igual (es la liga «Cambiar» del renglón; abre la hoja «Cambiar tu contraseña») |
| `getByRole('button', { name: 'Cancelar' })` (en la contraseña) | `getByRole('button', { name: 'No, dejarla así' })` |
| `getByText(/^La cambiaste por última vez el /)` | `getByText(/^La cambiaste el /)` |
| `getByText('Aún no la has cambiado desde que entraste por primera vez.')` | `getByText('Aún no la has cambiado', { exact: true })` |
| antes de `getByLabel('Nombre', { exact: true })` | primero `await page.getByRole('button', { name: 'Cambiar tu nombre' }).click();` (la hoja «Cambiar tu nombre»; las dos veces que se cambia el nombre, porque al guardar la hoja se cierra) |
| `getByRole('button', { name: 'Guardar nombre' })).toBeDisabled()` (`cuenta.spec.ts:23`) | con la hoja abierta, `getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled()` (duda 6: `BotonGuardar`), y se cierra con `'No, dejarlo así'` |
| `changePassword` (`:8-15`): `'Contraseña de ahora'` y `'Contraseña nueva'` | `'La de hoy'` y `'La nueva'`, y se llena también `'La nueva, otra vez'` (duda 20). La ayuda recibe un cuarto parámetro `otraVez = next` para poder probar que no coinciden |
| `getByLabel('Contraseña de ahora', …)).toBeFocused()` (`:30`, `:60`) | `getByLabel('La de hoy', { exact: true })` |
| `getByText('Al menos 8 letras, números o signos.', { exact: true })` (`:31`) | `getByLabel('La nueva', { exact: true })).toHaveAttribute('placeholder', 'Al menos 8 letras, números o signos')` (la regla pasa a texto de ejemplo, como el dibujo) |
| `'Esa no es tu contraseña de ahora.'` (`:59`, `:70`) | `'La contraseña de hoy no es esa. Revísala y vuelve a intentar.'` |
| (nuevo, después del caso de la de hoy mal) | `changePassword(page, PASSWORD, OTHER, 'otra-clave-e2e-457')` → `form.getByText('No es igual a la nueva. Revísala.')` visible, `form.getByLabel('La nueva, otra vez', { exact: true })` con el foco, y se cierra con `'No, dejarla así'` (la contraseña no cambió) |
| `getByText('Con este correo entras. Para cambiarlo, contacta a Soporte.')` | `getByText('Para cambiarlo, pídeselo a Soporte', { exact: true })` |
| `getByText(/^Entraste (hoy\|ayer\|el)/)` | se borra la línea |
| `getByRole('alertdialog', { name: '¿Cerrar tu sesión en todos lados?' })` | `getByRole('alertdialog', { name: '¿Cerrar en todos tus dispositivos?' })` |
| `getByRole('button', { name: 'Cerrar en todos' })` | `getByRole('button', { name: 'Sí, cerrar en todos' })` |
| `getByRole('heading', { name: 'Avisos por correo' })` | se borra (ya no hay tarjeta); en «Ver como» se queda `toHaveCount(0)` del interruptor |
| `getByText('Para que no se quede esperando.', …)` | se borra |
| `getByRole('switch', { name: 'Cuando una coach propone un cambio' })` | `getByRole('switch', { name: 'Avisarme por correo cuando una coach propone un cambio' })` |
| `getByRole('heading', { name: 'Cómo se ve el panel' })` | `getByRole('heading', { name: 'El panel' })` |
| `banner.getByRole('button', { name: 'Salir de esta vista' })` | `banner.getByRole('button', { name: 'Volver a mi panel' })` |

  `getByRole('heading', { name: 'Tus datos' })`, `radiogroup 'Tamaño de la letra'`, `'Guardar nombre'` (con cambios), `'Guardar contraseña'` y `main … 'Cerrar sesión'` no cambian. Si alguna prueba busca «Quitar foto», pasa a `'Quitar'`. `usuarios.spec.ts:138` (`getByLabel('Contraseña nueva')` en Poner contraseña) no es de Cuenta: no cambia.

  `foto-cuenta.spec.ts` (la 5.18 deja la foto en un renglón; `section = getByRole('group', { name: 'Tu foto' })` y `uploadPhoto(section, …)` siguen sirviendo: el `PhotoPicker` en chico conserva su grupo y su `input`):

| Hoy | Queda |
|---|---|
| `:11` `getByText('Solo la ve tu equipo en el panel. Si no subes una, se usa la de tu ficha del equipo.')` | `getByText('Solo la ve tu equipo en el panel', { exact: true })` |
| `:12` y `:26` `getByRole('button', { name: 'Quitar foto' })` | `getByRole('button', { name: 'Quitar', exact: true })` |
| `:15` `page.locator('header').filter({ hasText: 'Mi cuenta' }).locator('img')` | `page.getByRole('main').locator('img').first()` (el `Avatar` del renglón «Tu foto»: es la primera foto de Cuenta; el selector en chico no pinta la suya) |
| `:21` `section.getByRole('button', { name: 'Cambiar foto' })` | `section.getByRole('button', { name: 'Cambiar tu foto' })` |
| `:28` `section.getByRole('button', { name: 'Subir foto' })` | `section.getByRole('button', { name: 'Cambiar tu foto' })` |

  El nombre del `describe` («Mi cuenta: tu foto») pasa a «Cuenta: tu foto».

- [ ] **Step 4: «Ver como» y «sin acceso»** (`contenido.spec.ts`, `publicar.spec.ts`, `usuarios.spec.ts`):
  - `contenido.spec.ts:713`: `toContainText('Estás viendo el panel como Coach Prueba. Solo puedes mirar; nada de lo que toques se guarda.')` → `toContainText('Viendo como Coach Prueba')`.
  - `contenido.spec.ts:737` e `inicio.spec.ts:14`: `'Salir de esta vista'` → `'Volver a mi panel'` (las dos lo buscan dentro de la región «Ver como», que se queda).
  - `contenido.spec.ts:755`, `publicar.spec.ts:176`, `usuarios.spec.ts:107`: `'Esta parte la lleva gerencia'` → `'Esta parte no está en tu cuenta'`. Antes de cambiar cada una, mirar quién entra y a qué ruta: si es alguien con `equipo.editar` en `/panel/mi-perfil`, el título es `'Mi perfil es de las coaches'`.

- [ ] **Step 5: Mi perfil** (`solicitudes.flujo.ts`, `contenido.spec.ts`). Con `grep -n` en los dos archivos, cada texto que sale de Mi perfil (`my-profile.tsx`, `adjust-notice.tsx`) cambia así; los que son el **texto de un aviso** (por ejemplo «Ximena te pidió un ajuste a tu cambio de la foto. Entra para leerlo.» o «Aprobaron tu cambio de … Se verá en la página cuando se publique.») no cambian:

| Hoy | Queda |
|---|---|
| `'Tu propuesta está en revisión.'` | `'Gerencia lo está revisando'` |
| `getByRole('button', { name: 'Retirar mi propuesta' })` | `getByRole('button', { name: 'Cancelarlo' })` |
| `'Ximena te pidió un ajuste.'` | `'Ximena no aceptó el cambio'` |
| `getByText('Ajuste pedido', { exact: true })` | se borra |
| `'Aprobaron tu cambio de …'` (el de Mi perfil) | `'Gerencia aceptó tus cambios'` |
| `solicitudes.flujo.ts:50, :57, :160, :220`: `getByText('Pediste cambiar …', { exact: false })` | **igual**: el renglón conserva «Pediste cambiar {cambios} ({cuándo}). Te avisamos en la campana.» (duda 25) |
| `solicitudes.flujo.ts:235`: `getByRole('button', { name: 'Mandar a revisión' })).toHaveCount(0)` | `getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled()` (duda 6: sin cambios, el botón está apagado, no se esconde) |
| `contenido.spec.ts:787`: `getByText('Tu texto no cabe todavía')` | se borra (era de la barra; lo dice el campo con «Te pasaste por 3», que ya se busca en `:785`) |
| `contenido.spec.ts:796-799`: «Descartar la deja como estaba» | se borran los cuatro renglones (sin «Descartar», duda 6); en su lugar, `await expect(page.getByRole('button', { name: 'Mandar a revisión' })).toBeEnabled();` (con cambios, el botón se queda prendido) |
| `contenido.spec.ts:834`: `getByRole('button', { name: 'Mandar a revisión' })).toHaveCount(0)` | `getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled()` |
| `contenido.spec.ts:932-955`: la prueba «en Mi perfil, Deshacer devuelve lo escrito con la barra de mandar» | se borra con su `describe('con la coach')` (sin «Descartar» no hay qué deshacer). Si la 5.8 ya borró el `describe('Descartar y Deshacer')` entero, nada que hacer aquí |
| `contenido.spec.ts:18`: la ayuda de la barra («Una barra por pantalla (save-bar.tsx): "Guardar cambios" y "Descartar".») | sin barra (la borra la 5.17): si la 5.8 no la cambió ya, el comentario y la ayuda pasan a buscar el botón al final (`BotonGuardar`, `[data-guardar]`) o se borran si ya nadie la llama (`grep -n` de su nombre en el archivo) |

  **La campana en `solicitudes.flujo.ts`** (corre a 1280, `playwright.config.ts:36`: ahí la campana despliega, 5.19):
  - `:18`: `const bell = (p: Page, name: string) => p.getByLabel(name, { exact: true }).locator('visible=true');` (ya no es `link`). Con eso pasan `:26, :61, :66, :112, :136, :141, :211, :228`.
  - `:66-69`: tras `bell(duena, 'Avisos, 1 sin leer').click()`, los avisos están en el desplegable y ya no hay botón «Revisar» (5.16: el renglón entero abre el aviso). Queda:

```ts
  await bell(duena, 'Avisos, 1 sin leer').click();
  // El aviso lleva la foto de quien lo originó; tocar el renglón abre la misma solicitud.
  const avisos = duena.getByRole('dialog', { name: 'Avisos' });
  await avisos.getByRole('button', { name: /Gaby corrigió su solicitud: ahora pide cambiar la presentación y la certificación/ }).click();
```

    (el comentario de `:70-72` sobre la espera larga se queda, con lo que sigue. Sin botón «Revisar» por aviso: duda 16, el renglón entero lo abre. El nombre del botón termina con el tiempo del aviso, «Hace N min», duda 17: por eso la búsqueda es con expresión y sin `$`.)

  `'Corregir y mandar otra vez'`, `'Retiraste tu propuesta. Tu perfil queda como estaba.'`, `'Así te ven en LÜMA'`, `'Ver mi tarjeta'`, `'Dejar mi foto actual'` y `list 'Cómo llega tu cambio a la página'` no cambian.

- [ ] **Step 6: «Más».** `grep -n "Mi cuenta\$/" C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base/tests/e2e/*.ts`: dentro de la hoja «Más», `/Mi cuenta$/` → `/Tu cuenta$/`.

  **`accesibilidad.spec.ts` y `?ver=sin-leer`** (5.16 quita el filtro: el parámetro ya no hace nada). En la lista de rutas de la dueña (`:10`) se borra `'/panel/avisos?ver=sin-leer'` (repetía `/panel/avisos`). La de la coach (`:57-61`) se queda, porque es la única que mira Avisos **con** avisos: su ruta pasa a `/panel/avisos`, su nombre a `'sin problemas de accesibilidad en /panel/avisos con avisos'` y el comentario a «Con avisos sin leer (los de la base de prueba): la lista, no el estado vacío. Solo mirar no los marca.». Se toca solo eso: lo demás del archivo es de la 5.8.

- [ ] **Step 7: Tipos y estilo.** `PNPM exec tsc --noEmit -p .` y `PNPM lint`.

- [ ] **Step 8: Correr las pruebas tocadas** (en fila; con el contenedor de la hora si alguna depende del día):

Run: `E2E_PORT=3109 PNPM test:e2e avisos cuenta contenido publicar usuarios inicio accesibilidad` (`cuenta` también corre `foto-cuenta.spec.ts`)
Expected: en verde. Luego `E2E_PORT=3109 PNPM test:e2e --project=solicitudes` (el flujo largo).

- [ ] **Step 9: Red.** `PNPM red alumna`: 0 cambios. `PNPM red panel`: se le enseña al usuario la lista de capturas que cambian (las de 5.13 a 5.21, más las nuevas de 5.10) con su porqué. **Solo con su OK:** `PNPM red panel --base --forzar`.

- [ ] **Step 10: Commit**

```bash
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base add tests/e2e
git -C C:/Users/OMARCHI/Documents/Developer/luma/.worktrees/r-base commit -m "Pruebas del panel al día con Avisos, Cuenta, Mi perfil, «Ver como» y sin acceso del bloque 5"
```

---

#### Revisión propia del plan

- Cada pieza pedida tiene tarea: Mi perfil (5.20), Avisos en celular (5.16) y en computadora (5.19), Cuenta (5.18), el buscador (5.21; la barra es de 3.5 y aquí se comprueba), «Más» (5.15), la campanita (5.12 y 5.13), «Ver como» (5.17), «sin acceso» (5.14).
- Lógica con prueba que falla primero: la campanita («una vez por sesión», «cuando sube la cuenta», recargar, cerrar sesión), las filas de los avisos, los destinos del buscador; las piezas (`RenglonDato`, `EmptyState` con `enTarjeta`/`sinArco`, `MasContenido`) con `renderToStaticMarkup`.
- Nombres que cruzan tareas: `RenglonDato`, `RENGLONES`, `TITULO_TARJETA`, `LIGA` (5.11); `mecidaDe`, `esPrimeraVez`, `olvidarCampana`, `almacenDeSesion`, `CLAVE_CAMPANA` (5.12); `EVENTO_CAMPANA`, `useCampanita`, `CAMPANA`, `nombreCampana`, `useCampanaQueSeMece` (5.13, usados en 5.19); `EmptyState` con `enTarjeta` y `sinArco` (4.6 + 5.14), `NoAccess({ icono, titulo, texto, ir })` (5.14, usados en 5.16, 5.19 y 5.20); `cuandoAviso`, `avisosDe`, `hayNuevos`, `AvisoFila`, `AvisosLista({ avisos, alAbrir })`, `MarkAllReadButton({ titleId, alTerminar })` (5.16, usados en 5.19); `useCampanita(cuenta, quien)` (5.13); `ConfirmDialog` con `cancelLabel`, `PhotoPicker` con `compact` y `revisarCambioDeContrasena` (5.18). De otras partes: `BotonGuardar`, `PreguntaAlSalir` y `enfocarElError` (4.8, en 5.18 y 5.20), `pedirSalir` (4.8, ya en `useRegresar`; la 5.17 solo quita la rama de la barra) y `CURVA_UI` (3.1, en 5.13 y 5.17). La barra de guardar (`SaveBar`, `useSaveBar`, `useSaveBarSlot`) la borra la 5.17.
- Fuera de esta mitad: el rediseño de Permisos, la cuenta de una persona y los puestos (plan de Ajustes); la barra «Buscar o ir a…» (3.5); qué partes van en la barra y en «Más» (3.2 y 3.6).

---

Dudas: research\revisiones\base-compartida-3d-dudas.md en luma-docs; contestadas y aplicadas a esta mitad el 2026-12-08.
