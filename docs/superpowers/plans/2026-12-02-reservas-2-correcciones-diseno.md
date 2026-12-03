# Correcciones de diseño en lo ya construido (2b y 2c): plan

> **Para agentes:** SUB-SKILL REQUERIDO: superpowers:subagent-driven-development. Los pasos usan casillas (`- [ ]`).

**Meta:** dejar el 2b y el 2c como el usuario los eligió en la primera pasada de Fable (puntos 1 a 19 de `CORRECCIONES-CODIGO.md`, tablas A y B, y lo «por confirmar» que contestó el 2026-12-02).

**Arquitectura:** cambios chicos en piezas que ya existen. Dos piezas nuevas compartidas: el aviso de botón que falló (`AButton failed` + `AButtonError`) y la plantilla de entrada de computadora (`template.tsx`). La única parte de servidor es el punto 3 (Better Auth, cuenta en pausa con Google).

**Stack:** Next.js 16, Better Auth, Tailwind 4, Base UI, Vitest, Playwright.

**Dónde:** worktree `luma\.worktrees\r-2-correcciones`, rama `reservas-2-correcciones` (sale de `reservas-2` en `b3ce1f3`). Comandos con `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm <cmd>` (abreviado aquí `pnpm <cmd>`).

**Cómo se ve cada cosa:** en `luma\research\diseno-ui-ux\alumna-compartidas-2026-12-01\`, `node herramientas\arma.cjs a2` → `_local-r2-2b-celular.html` (el 2b) y `node herramientas\arma.cjs b4` → `_local-r4-compartidas.html` (menú, 1024, Tu cuenta). La fuente de cada pantalla está en `fuente\mas-2b.js` (`entrarN`, `codigoN`, `datosN`, `conoceteN`, `listaPaises`) y `fuente\b4.js`. La guía: `research\diseno-ui-ux\alumna-linea-web-2026-11-28\LINEA-DE-DIRECCION.md`.

## Reglas de esta ejecución

- **Puerto 3100 prohibido** hasta que el usuario diga que la sesión del 2e-avisos (tarea 15) terminó. Cada tarea **escribe o ajusta** sus pruebas de navegador, pero **no las corre**: se corren todas juntas en la tarea 9, con aviso al usuario.
- Cuando la tarea 15 del 2e-avisos esté unida a `reservas-2`, el que coordina hace `git merge reservas-2` en esta rama antes de despachar la tarea siguiente (choques: se conservan las dos partes).
- Cada tarea corre al terminar: `pnpm exec tsc --noEmit`, `pnpm lint` (0 errores; hoy hay 30 avisos) y `pnpm test` (lo que toca). Commits en español, sin Claude como coautor ni la palabra en el mensaje.
- Textos en español de México, de tú, como están aquí. Sin cajas ni franjas de color para avisar (ícono, letra y línea fina). Sin negro: el tono más oscuro es `ink` (#2c2c2c); tierra oscura es `em`.

## Decisiones del usuario (2026-12-02) que este plan aplica

| Duda | Queda |
|---|---|
| 18 · Descripción del manifiesto | «Reserva tus clases de Pilates Reformer en LÜMA, Cancún.» |
| Ligas dentro de un texto, en computadora | En negritas; la línea sale al pasar el cursor. En celular, como hoy (con línea). |
| 8 · Permiso de Conócete, corto | «Acepto que LÜMA guarde estos datos de salud para cuidar mi clase.» Sin quién los ve; versión `2026-12`. |
| 5 · Texto de sin internet (solo la app de la alumna) | «Parece que no hay internet. Revisa tu conexión y vuelve a intentar.» |

Ya estaban así y no se tocan: 13 (contorno que se llena de tierra), código equivocado, la lista completa de países con banderas de librería y México, Estados Unidos y Canadá arriba.

---

### Tarea 0 · Preparar el worktree (el que coordina)

- [ ] Copiar `luma\reservas\.env.local` a este worktree y correr `pnpm install`.
- [ ] `pnpm exec tsc --noEmit && pnpm test` en verde antes de tocar nada (línea base).

### Tarea 1 · Textos, manifiesto y Reserva hecha (Sonnet, medium) — puntos 2, 14, 18, 19, correo incompleto, código vencido, permiso, sin internet

**Archivos:** `src/lib/alumna/auth-messages.ts`, `src/app/alumna/entrar/email-step.tsx` (solo el texto del correo incompleto), `src/app/alumna/manifest.webmanifest/route.ts`, `src/lib/alumna/hecha.ts`, `src/lib/legal/seed.ts`, `src/lib/alumna/legal.ts`; pruebas `tests/alumna-reservar.test.ts`, `tests/alumna-auth*.test.ts` o la que cubra `authMessage` (buscar con grep), `tests/e2e/instalable.alumna.ts`.

- [ ] Prueba primero (Vitest): `authMessage({ code: 'CUENTA_DESACTIVADA' })` da «Tu cuenta está en pausa, así que por ahora no puedes entrar. Escríbenos y lo vemos juntas.»; `OTP_EXPIRED` da «Ese código ya venció. Pide uno nuevo y listo.»; sin `status` da `ALUMNA_NETWORK_ERROR`. En `alumna-reservar.test.ts`, la `frase` esperada pasa a «Ya está en Mis clases. Te quedan 11 clases.» Correr y ver que fallan.
- [ ] `auth-messages.ts`: exportar `ACCOUNT_PAUSED` (el texto de arriba) y usarlo en `BY_CODE.CUENTA_DESACTIVADA`; `OTP_EXPIRED` con «y listo»; exportar `ALUMNA_NETWORK_ERROR = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.'` y usarlo en `authMessage` cuando no hay `status`. `NETWORK_ERROR` de `src/lib/messages.ts` **no cambia** (lo usa el panel).
- [ ] `email-step.tsx`: el error del campo pasa a «A ese correo le falta algo. ¿Lo revisas?».
- [ ] `hecha.ts:74`: `frase: ['Ya está en Mis clases.', q.frase].filter(Boolean).join(' ')`. (Con Ilimitado queda «Ya está en Mis clases.»; con la última, «Ya está en Mis clases. Era tu última clase.»)
- [ ] Manifiesto: `description: 'Reserva tus clases de Pilates Reformer en LÜMA, Cancún.'` y quitar `orientation`. En `instalable.alumna.ts`, que la prueba del manifiesto espere la descripción nueva y que **no** traiga `orientation`.
- [ ] Permiso: `seed.ts` → `texto: 'Acepto que LÜMA guarde estos datos de salud para cuidar mi clase.'` (se queda el comentario PROVISIONAL); `legal.ts` → `HEALTH_CONSENT_VERSION = '2026-12'`. Buscar con grep pruebas que tengan el texto viejo o `'2026-11'` del permiso y ajustarlas.
- [ ] tsc, lint, `pnpm test`; commit «Correcciones de diseño: textos de entrar, permiso corto, manifiesto y Reserva hecha sin correo».

### Tarea 2 · Cuenta en pausa que entra con Google (Opus, high) — punto 3

**Archivos:** `src/lib/alumna-auth.ts` (el `databaseHooks.session.create.before`, ~línea 143), `src/app/alumna/entrar/page.tsx`, `src/app/alumna/entrar/entrar-flow.tsx` (solo la prop), `tests/alumna-auth.test.ts` (o la de Postgres que ya cubra el inicio con Google; buscar).

Hoy el gancho regresa `false`, Better Auth vuelve a `errorCallbackURL` con un `?error=` genérico y la página enseña `GOOGLE_FAILED`. Debe enseñar `ACCOUNT_PAUSED`.

- [ ] Leer en `node_modules/better-auth` cómo el callback de OAuth convierte un error del gancho en el `?error=` de la redirección (versión instalada; no adivinar). Elegir la forma que dé un código propio y estable, por ejemplo lanzar `new APIError('FORBIDDEN', { code: ALUMNA_AUTH_ERRORS.inactive, ... })` si el callback lo pasa a `?error=`; si no lo pasa, otra vía igual de segura (nunca decir si un correo tiene cuenta a quien no entró: aquí sí entró con Google, así que decir «en pausa» está bien).
- [ ] Prueba primero: una alumna con `active = false` que vuelve de Google termina en `/entrar?…&error=<código de pausa>` y sin sesión; una activa sigue entrando; un error de Google cualquiera sigue dando el genérico.
- [ ] `page.tsx`: en vez de `googleFailed: boolean`, pasar `googleError: 'pausa' | 'fallo' | null` según `error`. `EntrarFlow` lo recibe y se lo da a `EmailStep` (la Tarea 3 lo pinta; aquí basta con que `'pausa'` muestre `ACCOUNT_PAUSED` donde hoy sale `GOOGLE_FAILED`).
- [ ] La red de seguridad no se debilita: una cuenta desactivada **no** abre sesión por ninguna vía. tsc, lint, `pnpm test` y `pnpm test:pg` si se tocó una de Postgres; commit «Entrar con Google: una cuenta en pausa ve el aviso de cuenta en pausa».

### Tarea 3 · Entrar: Instagram primero, Google no pudo, sin internet, código vencido y cuenta en pausa (Sonnet, medium) — puntos 1, 2, 4, 5 (Entrar)

**Archivos:** crear `src/components/alumna/button-error.tsx`; modificar `src/components/alumna/button.tsx`, `src/app/alumna/entrar/email-step.tsx`, `src/app/alumna/entrar/code-step.tsx`, `src/app/alumna/entrar/entrar-flow.tsx`, `src/app/alumna/entrar/page.tsx`; crear `src/app/alumna/entrar/in-app-step.tsx`; pruebas `tests/e2e/entrar.alumna.ts`.

- [ ] **Pieza compartida «el botón que falló»** (forma `.falla` + `campoM` del dibujo, sin líneas): `AButton` recibe `failed?: boolean`; con él, el principal lleva aro tierra (`ring-2 ring-em ring-offset-2 ring-offset-background`) y el de contorno su borde en tierra (`border-em`). `AButtonError({ id, children })` en `button-error.tsx`: el renglón justo abajo, ícono `WifiOff` (sin internet) o `Info` de 16 y letra de 14 en `text-em`, `role="alert"`, sin bordes (como `AFieldError`). El botón apunta a él con `aria-describedby`. Al volver a tocar, se quita.
- [ ] **Correo:** con `ALUMNA_NETWORK_ERROR` (error sin `status`), el botón «Enviarme un código» queda `failed` y el aviso va abajo; los demás errores del correo siguen en el `ANotice` de arriba.
- [ ] **Google no pudo (4):** sin `ANotice` arriba: «Continuar con Google» queda `failed` y `GOOGLE_FAILED` va abajo con `AButtonError`. Igual si falla al tocarlo (sin internet: con `ALUMNA_NETWORK_ERROR`).
- [ ] **Cuenta en pausa (2):** `googleError === 'pausa'` o el código `CUENTA_DESACTIVADA` del correo: `ANotice tone="error"` arriba del correo (forma `avisoL('pausa', …)` del dibujo, con su línea fina) con `ACCOUNT_PAUSED` y la liga «Escribir por WhatsApp» al `wa.me/<dígitos>` del ajuste `contacto.whatsapp` (la página lo lee en el servidor con `getSetting(db, 'contacto')` y lo pasa; sin WhatsApp guardado, sin liga).
- [ ] **Instagram o Facebook (1):** si `inApp` y no ha elegido seguir, la hoja enseña primero `InAppStep` (dibujo `entrarN` con `instaF: 'primero'`): título «Ábrela en tu navegador.», texto «Dentro de Instagram no podemos guardar tu sesión ni recordarte tu clase.» (o «Facebook»), dos pasos numerados («Toca ⋯ arriba, a la derecha.» y «Elige Abrir en el navegador.»), botón principal «Copiar la dirección» (copia `window.location.href`; al copiar dice «Listo, copiada.» en un `role="status"`) y abajo la liga «Prefiero seguir aquí con mi correo», que pasa a la hoja de correo **sin Google** y sin el aviso viejo de Instagram (se borra).
- [ ] **Código vencido** (`OTP_EXPIRED` y `TOO_MANY_ATTEMPTS`): las casillas se apagan, el aviso pegado a ellas y un botón principal a lo ancho «Enviarme otro código» (llama a `resend`); abajo solo «Cambiar correo». El reenvío sin internet usa el aviso del botón que falló.
- [ ] E2e (sin correrlas): ajustar «Entrar, dentro de Instagram» (primero la hoja nueva, luego «Prefiero seguir aquí con mi correo» da el correo sin Google); agregar «sin internet al pedir el código: el botón queda marcado y el aviso va abajo» con `context.setOffline(true)` después de cargar.
- [ ] tsc, lint, `pnpm test`; commit «Entrar: Ábrela en tu navegador primero, avisos de botón que falló y código vencido con su botón».

### Tarea 4 · Sin internet en los demás botones (Sonnet, medium) — punto 5

**Archivos:** `src/app/alumna/entrar/profile-step.tsx`, `src/app/alumna/entrar/conocete-step.tsx`, `src/components/alumna/conocete-form.tsx`, `src/components/alumna/reservar/lugar-panel.tsx`, `src/components/alumna/reservar/sin-clases.tsx`, `src/components/alumna/use-sign-out.ts`, `src/components/alumna/sign-out-button.tsx`.

- [ ] En cada `.catch(() => ({ ok: false, message: NETWORK_ERROR … }))` de la app de la alumna: marcar el error como de red (`offline: true`) en lugar de usar `NETWORK_ERROR`, y pintar el botón tocado con `failed` y `AButtonError` con `ALUMNA_NETWORK_ERROR` abajo. Los errores del servidor se quedan donde están. Conócete: «Guardar» y «Ahora no, se lo digo a mi coach» por separado (el que se tocó).
- [ ] Cerrar sesión: `useAlumnaSignOut` deja de usar `toast` y regresa `failed`; `SignOutButton` dice «Saliendo…» mientras sale (además del círculo) y, si falla, aro y aviso abajo.
- [ ] Buscar con grep que en `src/components/alumna` y `src/app/alumna` ya no quede `NETWORK_ERROR` ni `toast`.
- [ ] tsc, lint, `pnpm test`; commit «Sin internet al tocar un botón: el botón queda marcado y el aviso va abajo, en toda la app».

### Tarea 5 · La lada: buscador y, en celular, la hoja cambia a la lista (Sonnet, medium) — punto 6

**Archivos:** `src/components/alumna/phone-field.tsx`, `src/lib/phone.ts` (solo si hace falta un filtro), `src/app/alumna/entrar/profile-step.tsx`; prueba `tests/` de `countryOptions` si se agrega el filtro; e2e en `tests/e2e/entrar.alumna.ts`.

Dibujo: `listaPaises` y `datosN` (`ladaF: 'cambia'`) en `mas-2b.js`.

- [ ] Filtro puro y probado (`filterCountries(options, query)`: sin acentos ni mayúsculas, por nombre o por lada «52»/«+52»; México, Estados Unidos y Canadá arriba y luego la línea; con texto, sin la línea).
- [ ] Computadora (`lg`): la lista sigue flotando bajo el campo, 300 de ancho, ahora con el buscador «Busca tu país» (ícono de lupa) arriba y foco en él al abrir. Cambiar el `Select` de Base UI por `Popover` + `listbox` si el `Select` no deja meter un campo de texto; teclado: flechas, Enter, Escape.
- [ ] Celular: tocar la lada **cambia el contenido de la hoja** a «¿De dónde es tu número?» con un botón circular «Regresar a tus datos» y la lista completa con buscador; al elegir (o al regresar) vuelve a Tus datos con lo escrito intacto. `ProfileStep` sabe en qué vista está; `APhoneField` avisa con `onOpenList` en celular (`useDesktop` ya existe en `src/components/alumna/use-desktop.ts`).
- [ ] E2e (sin correrlas): en celular, tocar la lada, buscar «can», elegir Canadá y volver con «+1».
- [ ] tsc, lint, `pnpm test`; commit «La lada: buscador y, en celular, la hoja cambia a la lista de países».

### Tarea 6 · Tus datos y Conócete (Sonnet, medium) — puntos 7, 8, 9, «Usar otro correo» y ligas en computadora

**Archivos:** `src/app/alumna/entrar/page.tsx`, `src/app/alumna/(app)/vitrina-horario.tsx`, `src/components/alumna/vitrina.tsx`, `src/components/alumna/sheet.tsx`, `src/app/alumna/entrar/entrar-flow.tsx`, `src/components/alumna/yes-no.tsx`, `src/components/alumna/conocete-form.tsx`, `src/app/alumna/entrar/profile-step.tsx`, `src/components/alumna/text-link.tsx`.

- [ ] 7: `Vitrina` recibe `sinEntrar?: boolean`; `VitrinaHorario` lo pasa; la página de Entrar lo pone cuando `start` existe (ya tiene cuenta). Así detrás de Tus datos y Conócete no sale «Entrar».
- [ ] 8: `ASheet` recibe `tall?: boolean` (solo celular: `max-h-dvh` y sin el hueco de arriba, con su radio); `STEP_SCREENS.conocete` lo pide. Computadora no cambia.
- [ ] 9: en `AYesNo` y en la leyenda de emergencia de `ConoceteForm`, el ícono en `text-em`, sin círculo. Los íconos de las etiquetas de Tus datos se quedan en carbón.
- [ ] «Usar otro correo» (dibujo `datosN`, `otro`): abajo del botón «Continuar», en un renglón: el correo en gris (`text-(--a-txt2)`, `break-all`) y la liga «Usar otro correo»; sin «Entraste con».
- [ ] Ligas dentro de un texto: `aInlineLink` → en celular como hoy (subrayada); en computadora `lg:font-semibold lg:no-underline lg:hover:underline lg:focus-visible:underline`.
- [ ] E2e (sin correrlas): en Tus datos no hay botón «Entrar» visible detrás.
- [ ] tsc, lint, `pnpm test`; commit «Tus datos y Conócete: sin Entrar detrás, hoja hasta arriba, íconos en tierra, Usar otro correo abajo y ligas en negritas en computadora».

### Tarea 7 · «No encontramos esa página» y «Sin conexión» (Sonnet, medium) — puntos 10, 11, 12

**Archivos:** `src/app/not-found.tsx`, `src/lib/alumna/offline-page.ts`, el service worker (`grep -rln "SERVICE_WORKER =" src`), crear `public/reservas/fuentes/young-serif-400.woff2`; pruebas `tests/alumna-sw.test.ts`, `tests/e2e/instalable.alumna.ts`, `tests/e2e/direcciones.alumna.ts` (o la que pruebe el 404).

- [ ] 10 (las dos direcciones, los dos anchos; dibujo `p404` con `forma: foto`, `titulo: ups`, `et: con`): todo al centro; la foto del estudio `/reservas/estudio-arcos.webp` arriba (radio 24, ancho de la columna, `alt` como en `vitrina.tsx`); la etiqueta «Página no encontrada» (mayúsculas, 12, 600, `.2em`); el título «Uy, aquí no hay nada.» en Young Serif; el texto de hoy; el botón «Ir al inicio» como el principal de la app (carbón que pasa a tierra).
- [ ] 11: la fuente Young Serif 400 latina en `public/reservas/fuentes/young-serif-400.woff2` (sacarla del paquete `@fontsource/young-serif` como dependencia de desarrollo, o de Google Fonts, con su licencia OFL en un comentario del script o del archivo). El service worker la guarda junto con `/sin-conexion` al instalarse (`cache.addAll`) y la sirve desde la caché sin red. `OFFLINE_HTML`: `@font-face` con esa dirección, `h1` en Young Serif, título «Sin conexión.», texto «Tus reservas están a salvo. Revisa tu internet y vuelve a intentar.», todo al centro.
- [ ] 12: «Intentar de nuevo» vuelve a cargar la misma página: `<a href="" onclick="location.reload();return false">` o un `<button>` con `location.reload()`; que siga siendo un enlace o botón con ese nombre para la prueba.
- [ ] Vitest: el service worker guarda las dos direcciones; `OFFLINE_HASH` cambia con el HTML. E2e (sin correrlas): el 404 enseña la etiqueta y «Uy, aquí no hay nada.»; «Sin conexión.» sigue saliendo.
- [ ] tsc, lint, `pnpm test`; commit «No encontramos esa página con la foto del estudio y Sin conexión al centro, con Young Serif guardada y volver a cargar».

### Tarea 8 · El menú de computadora (Sonnet, medium) — puntos 15, 16, 17

**Archivos:** `src/lib/alumna/menu.ts`, `src/components/alumna/side-menu.tsx`, `src/components/alumna/shell.tsx`, `src/components/alumna/dock.tsx`, `src/components/alumna/saldo-card.tsx` (si hace falta su forma chica), crear `src/app/alumna/(app)/template.tsx`, `src/app/alumna/alumna.css`; pruebas `tests/alumna-menu.test.ts`, `tests/e2e/armazon.alumna.ts`.

Dibujo: `b4` (pantallas 3 y 4: el menú y el de 1024).

- [ ] `menu.ts`: exportar `MAIN_NAV = [...NAV, ACCOUNT_NAV]` (las cuatro) y usarla en el `Dock` y en el `SideMenu`. `desktopMenu` y `desktop` se quedan (el 2f los usará en Tu cuenta de computadora); corregir sus comentarios: ya no hablan del menú de un lado. Prueba primero: `MAIN_NAV` da Reservar, Mis clases, Paquetes y Cuenta en ese orden.
- [ ] 15: `SideMenu` sin el grupo «Tu cuenta» y sin el botón de salir; las cuatro secciones; «Cuenta» se marca en `/cuenta`, `/cuenta/...` y `/avisos` (ya lo hace `isCurrent`). Abajo el saldo y el nombre con su inicial, que **no** es botón ni liga. El armazón pasa a `232px`. Borrar el uso de `useAlumnaSignOut` aquí. «Cerrar sesión» ya está dentro de Tu cuenta (`/cuenta`).
- [ ] 16: entre 1024 y 1199 (`lg` y `max-[1199px]`): columna de 72, solo íconos centrados, cada liga con `aria-label` y `title` con su nombre, «LÜMA» como su inicial o la marca chica del dibujo, el saldo como solo número y el nombre como solo el círculo. Desde 1200, como en el punto 15. La columna derecha (`AppColumns`) no cambia.
- [ ] 17: `template.tsx` en `(app)` envuelve cada página en un `div` con la entrada de las pantallas (la animación `a-sube` de `alumna.css`: sube 24 px y aparece en 0.7 s) **solo desde `lg`**; con `prefers-reduced-motion`, quieto. En celular, nada.
- [ ] E2e (sin correrlas): a 1280, el menú tiene cuatro ligas, «Cuenta» lleva a Tu cuenta y se marca, no hay botón «Cerrar sesión» en el menú y sí en Tu cuenta («Saliendo…» al tocarlo); a 1100, las cuatro ligas existen con su nombre accesible y sin texto visible.
- [ ] tsc, lint, `pnpm test`; commit «El menú de computadora con las cuatro del celular, 232 de ancho, en puros íconos de 1024 a 1199 y con entrada al cambiar de página».

### Tarea 9 · Spec 2A y pruebas completas (el que coordina)

- [ ] Spec 2A (`docs/superpowers/specs/2026-11-25-reservas-2a-alumna-design.md`), con las dos decisiones del usuario del 2026-12-02: (a) el menú de computadora lleva las mismas cuatro del celular (Reservar, Mis clases, Paquetes y Cuenta), «Cuenta» abre Tu cuenta y ahí va «Cerrar sesión»; sin el grupo «Tu cuenta» en el menú; 232 de ancho; (b) la tarjeta «LÜMA en tu celular» con QR sí va en Tu cuenta de computadora (se quita «no hay QR» de las líneas 38, 52, 154, 375 y 385 y de la tabla de pantallas; el QR lleva a `/cuenta/instalar` como lo natural, **por confirmar** con el usuario; cómo se dibuja el QR lo decide el plan del 2f: dependencia nueva permitida). Esa tarjeta no se construye aquí. Commit aparte.
- [ ] Traer `reservas-2` otra vez (`git merge reservas-2`), resolver choques conservando las dos partes, y otra vez tsc, lint, `pnpm test`, `pnpm test:pg`.
- [ ] **Avisar al usuario y esperar su OK** para el puerto 3100 (solo si la sesión del 2e-avisos ya terminó). Correr `pnpm test:e2e` completo. Arreglar lo que falle.

### Tarea 10 · Revisión final (Opus, high, agente aparte) y unión

- [ ] Revisión de toda la rama contra `CORRECCIONES-CODIGO.md` (A y B), este plan y la guía; lo que encuentre se arregla y se vuelve a probar.
- [ ] Traer `reservas-2` una última vez, resolver choques conservando las dos partes, todo en verde.
- [ ] Unir en local: desde `luma\reservas` (limpia, en `reservas-2`), `git merge --no-ff reservas-2-correcciones`. Nada se sube ni toca `main`. `git log --format=%B reservas-2 | grep -ci claude` debe dar 0 en los commits nuevos.
- [ ] Anotar en `luma\RUTA-EJECUCION-2.md` (tabla de ramas y «Correcciones de diseño en lo ya construido») y en `CORRECCIONES-CODIGO.md` qué quedó, con el commit.
