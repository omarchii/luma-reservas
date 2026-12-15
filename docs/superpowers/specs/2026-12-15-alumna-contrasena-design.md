# Spec · La contraseña de la alumna

**Fecha:** 2026-12-15. **Rama:** `reservas-acceso` (worktree `.worktrees\r-acceso`), salida de `reservas-2` en `6a6e4048`, sin subir. **Escrita con:** Opus, high (toca cuentas y sesiones). **Estado:** por aprobar. Solo la spec: el plan va aparte.

La alumna hoy entra con un código de 6 números por correo o con Google, y la sesión dura 90 días y se renueva con el uso. Las dueñas autorizaron la contraseña el 2026-12-15. Este paquete la agrega **sin quitar** el código ni Google.

## De dónde sale

- `luma-docs`, `research\diseno-ui-ux\alumna-acceso-2026-12-15\ELECCIONES-ACCESO.md`: lo aprobado. **Manda sobre todo lo demás.** Las passkeys (Face ID, huella) **se eliminaron** el mismo día: aquí no hay nada de ellas.
- Dibujos aprobados el 2026-12-15 («todo lo recomendado») y sus «Valores para programar»:
  - **Página 1 · Entrar**, versión `1797327728-f06f` (slug `d3fa26c1-…`): `LEEME-PAGINA-1.md`, sección «Vuelta 3». De la vuelta 2 vale solo lo que la vuelta 3 remite («Los demás estados, como en la vuelta 2»). Con **dos ajustes que se dibujan antes de programar** (ver «Antes de programar»).
  - **Página 2 · Tu cuenta**, versión `1797328445-6973` (slug `4a2293ea-…`): `pagina-2\LEEME-PAGINA-2.md`, sección «Vuelta 2».
- `ENCARGO.md`, decisiones 4, 5 y 8 (las 2, 6 y 7 quedaron sin efecto con las passkeys).
- Investigación: `research\tecnica\passkeys-contrasena-alumna-2026-12.md` §4 y §5 (lo de la contraseña; lo de passkeys no aplica).
- Código de `reservas-2` en `6a6e4048`: `src/lib/alumna-auth.ts`, `src/lib/alumna-auth-client.ts`, `src/lib/password-rules.ts`, `src/lib/alumna/code-limit.ts`, `src/lib/alumna/email-change.ts` (el modelo: acción de servidor con código, límite y aviso), `src/lib/alumna/auth-messages.ts`, `src/lib/email/templates.ts`, `src/app/alumna/entrar/*`, `src/app/alumna/(app)/cuenta/page.tsx`, `src/db/schema/student-auth.ts` y `booking.ts` (`student`), `node_modules/better-auth` 1.7.25.
- Spec 2A (`2026-11-25-reservas-2a-alumna-design.md`): «Entrar y cuenta nueva» y §11 («Entrar con contraseña», que este commit marca como resuelta).

**Medidas, aire, colores y anchos:** no se repiten aquí. Se toman del LEEME de cada página y del CSS del prototipo, como en toda pantalla con dibujo. Los textos de pantalla de esta spec van **tal cual** vienen en los LEEME.

## Lo decidido

1. **Solo contraseña** se suma. El código y Google se quedan. Nada de passkeys.
2. **Entrar** es una sola hoja: correo, contraseña con ojo, la liga «¿Sin contraseña? **Entra con un código**» pegada al campo, un renglón con «Entrar» y Google en **pastilla** (logo y «Google»), y al final «¿Primera vez? **Crea tu cuenta**».
3. **«¿Sin contraseña? Entra con un código»** sirve a quien nunca tuvo y a quien la olvidó: manda el código de siempre y sigue el paso del código aprobado. Ya no hay «¿La olvidaste?».
4. **Crea tu cuenta en dos pasos** en la misma hoja. Paso 1: correo y «Continuar» (Google al lado); si el correo ya tiene cuenta, lo dice: «Ese correo ya tiene cuenta. **Entrar**». Se acepta que esto deja saber si un correo está registrado; lleva **límite por IP y por correo**. Paso 2: la contraseña **dos veces** y «Crear mi cuenta», que manda el código; **la contraseña se guarda al confirmar el código**.
5. **«Crea tu contraseña» tras entrar con el código**, con ✕ y sin «Ahora no» (D-69), contraseña dos veces. Sale a quien no tenía, **una vez** (si la cierra, queda en Tu cuenta); a quien ya tenía, **cada vez** que entra con la liga del código (es su «olvidé mi contraseña»).
6. **Tu cuenta** trae un renglón «Contraseña» (sin página «Cómo entras»), con detalle «Crear una» / «Cambiarla». **Crear o cambiar desde Tu cuenta pide el código** (ENCARGO, 5).
7. **Sesiones:** al **cambiarla o restablecerla** se cierran sus otras sesiones y queda abierta donde la cambió (ENCARGO, 8); al **crearla**, no se cierra nada.
8. **Correos:** el código para tu contraseña, «Creaste tu contraseña de LÜMA» y «Cambiaste tu contraseña de LÜMA», con su «si no fuiste tú».

## Antes de programar

- **Dos ajustes de la página 1 sin dibujo final** (`ELECCIONES-ACCESO.md`, «APROBADO»): el aviso blanco «Listo…» en celular **con palomita** (como la página 2 y la 4c, `ge-pal`) y **la hoja con el teclado** dibujada como en la página 2. Fable los dibuja y quedan en el LEEME («Ajustes de la aprobación») antes de las tareas de pantalla de Entrar. El servidor, los correos y las pruebas sin pantalla pueden ir antes.
- Lo que la técnica pide y el dibujo no trae está en **«Por decidir»**: no se elige al programar.

## 1. Alcance

**Entra:** entrar con correo y contraseña; crear la cuenta con contraseña; crear o cambiar la contraseña tras entrar con código y desde Tu cuenta; los tres correos; límites; revisión de contraseñas filtradas; cierre de sesiones; pruebas y fotos de la Red.

**No entra:** passkeys; enlace por correo para restablecer (todo va con código); cambiar la contraseña escribiendo la de hoy (no hay campo «Contraseña de hoy»: el código la reemplaza); quitar la contraseña; nada en el panel del equipo (no ve ni toca la contraseña de una alumna); el aviso a las alumnas de Acuity (lo manda el estudio; el LEEME pide que diga «entra con tu correo y toca Entra con un código»).

## 2. La idea de fondo: el código da un pase de 15 minutos

Todo lo que pone o cambia una contraseña pasa por **un solo camino de servidor** (`guardarContrasena`), y ese camino solo funciona si la sesión trae un **pase** reciente que solo da un código correcto:

- **Al entrar con código** (`/sign-in/email-otp` con éxito, por Entrar o por Crea tu cuenta), el servidor deja un pase atado a **esa sesión**.
- **Desde Tu cuenta**, al escribir bien el código que se pidió ahí, el servidor deja el pase atado a la sesión de hoy.
- El pase **dura 15 minutos y se gasta al usarse**. Entrar con contraseña o con Google **no** da pase: así quien sepa la contraseña (o agarre un teléfono con la sesión abierta) no puede cambiarla sin el correo.

Así no hace falta abrir las rutas de restablecer de Better Auth (`/email-otp/request-password-reset`, `/email-otp/reset-password`) por HTTP, como proponía la investigación §4: el único camino que se abre hacia fuera es `/sign-in/email`. Las razones:

1. El dibujo pide el código **antes** de las contraseñas («Con el código bien pasa sola a la contraseña, en la misma hoja»), y `/email-otp/reset-password` las pide juntas.
2. `revokeSessionsOnPasswordReset` cierra **todas** las sesiones, también la de ella, y al crear no se debe cerrar ninguna (decisión 7).
3. Tras entrar con el código ya se probó el correo: pedir un segundo código para «Crea tu contraseña» sería un paso que el dibujo no tiene.

## 3. Qué guarda el servidor y dónde

**Sin tabla nueva.**

| Qué | Dónde | Cómo |
|---|---|---|
| La contraseña | `student_account`, fila con `provider_id = 'credential'`, `account_id = <id de la alumna>`, `password` = hash | La de Better Auth: con su mismo hasheador (`(await alumnaAuth.$context).password.hash`, scrypt hoy), para que `/sign-in/email` la reconozca. Si ya hay fila, se cambia el hash; si no, se crea. Una alumna con Google tiene además su fila `google`: conviven. |
| El pase | `student_verification` (la de Better Auth, ya existe): `identifier = 'contrasena:<id de la sesión>'`, `value = <id de la alumna>`, `expires_at = ahora + 15 min` | Se crea en el `hooks.after` de `/sign-in/email-otp` (de `ctx.context.newSession`) y en la acción que confirma el código de Tu cuenta. Se **borra al usarse**, dentro de la misma transacción que guarda la contraseña (`delete … returning`: dos guardados a la vez, solo uno gana). |
| Que ya se le ofreció «Crea tu contraseña» | **Por decidir 1**: una columna nueva `student.password_offered_at` (migración) o recordarlo en el aparato (sin migración) | Lo pide la regla «sale una vez». |

El código de Tu cuenta usa el tipo `forget-password` del plugin de códigos (identificador `forget-password-otp-<correo>`, cifrado como hoy, 10 minutos, 3 intentos). La contraseña **nunca** se guarda antes de tener cuenta: en Crea tu cuenta vive solo en la hoja del navegador hasta que el código abre la sesión.

## 4. Better Auth: configuración y rutas

En `createAlumnaAuth` (`src/lib/alumna-auth.ts`):

```ts
emailAndPassword: {
  enabled: true,
  disableSignUp: true,            // nadie crea cuenta por /sign-up/email: se nace por código o Google
  minPasswordLength: 8,
  maxPasswordLength: 128,         // PASSWORD_MAX_LENGTH de password-rules.ts
  revokeSessionsOnPasswordReset: true, // no se usa (restablecer va por guardarContrasena), pero si algún día se abre, cierra
},
rateLimit: { …como hoy, customRules: { '/sign-in/email': { window: 60, max: otpPerMinute() } } },
```

- `customRules`: sin esto, Better Auth deja 3 cada 10 s por IP en `/sign-in/*`, y en el estudio todas salen por el mismo wifi. 20 por minuto, 200 solo con el código fijo de las pruebas (la misma condición de `otpPerMinute`).
- `disableSignUp`: sin esto, alguien apartaría `ana@…` con su contraseña y, cuando Ana entrara con código o Google, heredaría una cuenta con contraseña ajena.
- `sendVerificationOTP`: el tipo `forget-password` deja de ignorarse y manda «el código para tu contraseña» (§10). Su registro de error dice «el código para la contraseña».

**`DISABLED_ALUMNA_AUTH_PATHS`:**

| Se abre (sale de la lista) | Se quedan cerradas (404 por HTTP) |
|---|---|
| `/sign-in/email` | `/sign-up/email` (además `disableSignUp`) |
| | `/request-password-reset`, `/reset-password` (el camino con enlace) |
| | `/change-password` (cambiar va por acción de servidor, con pase) |
| | `/set-password` (es de servidor de todos modos; no se usa) |
| | `/verify-password` (adivinar sin límite) |
| | `/email-otp/request-password-reset`, `/email-otp/reset-password`, `/forget-password/email-otp`, `/email-otp/check-verification-otp` (se llaman solo desde el servidor) |
| | Todo lo demás de hoy, sin cambio |

`disabledPaths` solo cierra la entrada por HTTP: las acciones de servidor llaman `alumnaAuth.api.requestPasswordResetEmailOTP` y `checkVerificationOTP` igual que `email-change.ts` llama las del cambio de correo. Ojo: esas llamadas **no pasan** el límite de Better Auth (vive en `onRequest`): cada acción lleva el suyo (§7).

**`hooks.before`**, además de lo de hoy:
- `/sign-in/email`: revisa el limitador de fallos (§7) **sin leer la base** (por el correo escrito, exista o no). Si ya no puede, `TOO_MANY_REQUESTS` con el código propio `DEMASIADOS_INTENTOS`. **No** revisa si la cuenta está en pausa: eso le diría a cualquiera, sin contraseña, que el correo existe. La pausa la sigue diciendo el `databaseHooks.session.create` de hoy, y solo llega ahí quien escribió la contraseña correcta.

**`hooks.after`:**
- `/sign-in/email`: si regresó `INVALID_EMAIL_OR_PASSWORD`, suma un fallo al correo y a la IP; si entró, borra los fallos de ese correo.
- `/sign-in/email-otp`: si abrió sesión, crea el pase (§3).

`ALUMNA_AUTH_ERRORS` suma `tooManyTries: 'DEMASIADOS_INTENTOS'`.

## 5. Los flujos

Las pantallas, sus estados y sus medidas son las de los LEEME. Aquí va qué hace cada toque.

### 5.1 Entrar con contraseña (`j-ent-*`)

1. Escribe correo y contraseña y toca «Entrar» (o Enter). Si falta la contraseña, no se llama al servidor: «Escribe tu contraseña o entra con un código.» bajo ese campo. Si el correo no tiene forma de correo, el texto aprobado `CORREO_INCOMPLETO` («A ese correo le falta algo. ¿Lo revisas?»).
2. «Entrando…» y lo demás apagado. El navegador llama `alumnaAuthClient.signIn.email({ email, password })` (sin `rememberMe`: dura los 90 días de siempre).
3. Entró: lo mismo que hoy tras el código (`advance()`: si le falta un paso de la primera vez, ese paso; si no, a donde iba). Entrar con contraseña no da pase: no sale «Crea tu contraseña».
4. Respuestas (§6): no coinciden; demasiados intentos; cuenta en pausa; sin internet; el servidor falló.

La contraseña no se borra al fallar. Atributos para los gestores de contraseñas (no se ven): correo `autocomplete="username"` y `type="email"`; contraseña `autocomplete="current-password"`.

**Google:** la pastilla hace lo de hoy («Continuar con Google» pasa a la pastilla, `aria-label` «Entrar con Google»): el logo gira, «Entrar» se apaga; al fallar, «No pudimos entrar con Google. Intenta de nuevo o usa tu correo.» bajo el renglón. Si Google está apagado (sin sus variables) o dentro de Instagram, Facebook o WhatsApp, la pastilla no sale (**Por decidir 6**).

### 5.2 «¿Sin contraseña? Entra con un código»

1. Toca la liga. Sin correo: «Escribe tu correo y te mandamos el código.» bajo el correo, sin llamar al servidor.
2. En lugar de la liga, «Enviando tu código…» con su giro; lo demás apagado. Se pide el código como hoy (`emailOtp.sendVerificationOtp`, tipo `sign-in`, con su tope de códigos y su revisión de cuenta en pausa).
3. El paso del código aprobado, **sin cambios**. Al entrar, el servidor deja el pase.
4. Después de entrar, Entrar pregunta qué sigue (`entryStateAction`, que suma el estado de la contraseña):
   - Le falta un paso de la primera vez: ese paso primero (**Por decidir 3** para la cuenta nueva que nace por aquí).
   - **Ya tenía contraseña:** la hoja «Tu contraseña *nueva.*» (§5.5), cada vez.
   - **No tenía y no se le ha ofrecido:** «Crea tu *contraseña.*» (§5.5), y se marca como ofrecida al enseñarla.
   - Si no: a donde iba.

Una cuenta que no existe nace por aquí, como hoy (pedir código no revela si el correo existe).

### 5.3 Crea tu cuenta · paso 1 (`j-cta-*`)

Se llega desde «¿Primera vez? **Crea tu cuenta**». Título «Crea tu *cuenta.*»; «Tu correo»; «Continuar» con Google al lado (`aria-label` «Crear mi cuenta con Google»); «¿Ya tienes cuenta? **Entra**» regresa a Entrar con el correo puesto.

«Continuar» llama la acción de servidor `revisarCorreoNuevo({ email })`:
1. El botón dice «Revisando…» y Google se apaga.
2. El servidor revisa la forma del correo, el límite (§7) y busca `student` por correo (minúsculas, sin espacios). Responde uno de:
   - `libre` → paso 2.
   - `tiene-cuenta` → bajo el campo, en tierra y solo: «Ese correo ya tiene cuenta. **Entrar**». «Entrar» lleva a Entrar con el correo puesto. Vale igual si la cuenta nació por código, por Google o la creó el estudio (las de Acuity): con o sin contraseña, esa alumna entra por Entrar.
   - `en-pausa` → la nota aprobada arriba del correo, con «Escribir por WhatsApp» (la misma de Entrar).
   - `correo-incompleto` → «A ese correo le falta algo. ¿Lo revisas?».
   - `demasiadas` → **Por decidir 4** (no está dibujado).
3. Sin respuesta: el texto aprobado de sin internet bajo el renglón.

**Lo que revela:** que un correo tiene cuenta y si está en pausa (lo segundo ya lo revelaba pedir un código). Decisión del usuario. Por eso el límite.

### 5.4 Crea tu cuenta · paso 2 y el código

Título «Crea tu *contraseña.*» con ✕; «Tu contraseña» (ejemplo «8 caracteres o más», ojo) y «Escríbela otra vez»; «Crear mi cuenta» a todo lo ancho, sin Google; abajo su correo en gris y «Cambiar», que regresa al paso 1 con el correo puesto y el campo enfocado.

«Crear mi cuenta»:
1. En el navegador: menos de 8 → «Muy corta: pon 8 caracteres o más.» bajo el primero; distintas → «No son iguales. Revísalas.» bajo el segundo (solo ese campo marcado).
2. Acción `revisarContrasenaNueva({ password })`: largo (8 a 128) y si está filtrada (§8). Filtrada → «Esa es muy conocida y fácil de adivinar. Elige otra.» bajo el primero. No escribe nada ni sabe de qué correo es.
3. Se pide el código de entrar de siempre (tipo `sign-in`): el botón dice «Enviando tu código…». Sin internet: bajo el botón.
4. El paso del código aprobado, sin cambios. Con el código, `signIn.emailOtp` **crea la cuenta y abre la sesión** (como hoy) y el servidor deja el pase.
5. Enseguida, todavía en el paso del código (que sigue en «Entrando…»), el navegador llama `guardarContrasena({ password })` (§5.7) con la contraseña que guardó la hoja, y la borra de la memoria.
6. Sigue el alta aprobada (Tus datos, Conócete) con `advance()`. No sale «Crea tu contraseña».

Si en el paso 5 algo falla, la cuenta ya existe sin contraseña: **Por decidir 5**.

Si entre el paso 1 y el código alguien más creó la cuenta (otra pestaña, Google), el código entra a esa cuenta: es la misma persona, ya probó su correo. Si esa cuenta ya tenía contraseña, `guardarContrasena` la trata como un **cambio** (cierra las otras sesiones y manda «Cambiaste…»). Si ya terminó su primera vez, se salta el alta, como hoy.

Atributos (no se ven): un campo de correo oculto con `autocomplete="username"` y su valor, para que el gestor de contraseñas guarde la pareja; los dos campos con `autocomplete="new-password"`.

### 5.5 «Crea tu contraseña» tras entrar con el código (`j-cre-*`)

La hoja de la página 1 («Para Fable B»), sobre el Horario, en la misma hoja de Entrar (una vista más de `EntrarFlow`), con el rótulo «Ya entraste»:

- Título «Crea tu *contraseña.*» si no tenía; «Tu contraseña *nueva.*» si ya tenía. ✕ arriba (D-69). Mientras guarda, sin ✕.
- Solo si ya tenía: el renglón «Se cerrará tu sesión en tus otros aparatos.». Con error se va.
- «Contraseña nueva» (ejemplo «8 caracteres o más», un solo ojo que enseña las dos) y «Escríbela otra vez». «Guardar contraseña»; guardando, «Guardando…».
- Errores, solos: bajo el primero «Muy corta: pon 8 caracteres o más.» y «Esa es muy conocida y fácil de adivinar. Elige otra.»; bajo el segundo «No son iguales. Revísalas.»; bajo el botón «No pudimos guardarla. Intenta de nuevo.» y «Parece que no hay internet. Revisa tu conexión y vuelve a intentar.».
- Guardó: la hoja baja, sale el aviso blanco «Listo: ya tienes contraseña.» o «Listo: contraseña cambiada.» (con palomita, ajuste por dibujar) y sigue a donde iba. Como Entrar navega con la página completa, el aviso se pasa a la página siguiente (el plan elige cómo; no se ve).
- La ✕ cierra sin guardar y sigue a donde iba. Si no tenía, la hoja ya quedó marcada como ofrecida: no vuelve a salir sola; queda el renglón de Tu cuenta.
- **Pase vencido** (dejó la hoja abierta más de 15 minutos): «No pudimos guardarla. Intenta de nuevo.» no sirve, porque reintentar falla igual (**Por decidir 7**).

### 5.6 Tu cuenta › Contraseña (`k-cta-*`, `k-con-*`)

**El renglón:** en celular y tableta, en el grupo «Tú», entre Mis datos y Avisos: ícono `lock-keyhole`, «Contraseña», detalle «Crear una» (sin contraseña) o «Cambiarla» (con). En computadora, **primera tarjeta** del mosaico, que pasa a **cuatro en una fila**: Contraseña, Avisos, Escríbenos, Términos y privacidad. Cuál detalle sale lo lee la página en el servidor (hay o no fila `credential`).

**Al tocarlo:**
1. El detalle dice «Enviando tu código…» con el giro de 18; el renglón no se toca (`aria-busy`). Acción `pedirCodigoContrasena()`: límite (§7), y `alumnaAuth.api.requestPasswordResetEmailOTP({ body: { email: <el suyo> } })` desde el servidor. Llega «el código para tu contraseña» (§10).
2. Se abre la hoja en el paso del código aprobado, sobre Tu cuenta, con rótulo «Tu cuenta», «Escribe tu código.», «Lo mandamos a <correo>.», seis casillas, «Reenviar en 0:21», ✕, **sin «Escribir otro correo»**. «Reenviar» vuelve a llamar `pedirCodigoContrasena`.
3. Con los seis números, acción `confirmarCodigoContrasena({ otp })`: `alumnaAuth.api.checkVerificationOTP({ body: { email, type: 'forget-password', otp } })` (cuenta los intentos: 3 y el código deja de servir); si está bien, borra el código y deja el pase. Errores del código: los aprobados de hoy (`INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS`).
4. Pasa sola, en la misma hoja, a la de la contraseña: la misma pieza que §5.5, con rótulo «Tu cuenta». Mismos títulos, renglón de apoyo, campos, botón, errores y aviso.
5. Guardó: la hoja baja, el aviso blanco, y el renglón ya dice «Cambiarla». La ✕ (en el código o en la contraseña) cierra sin guardar y deja Tu cuenta como estaba.

Si `pedirCodigoContrasena` falla (sin internet, demasiados códigos, el servidor): **Por decidir 8** (no está dibujado).

**El teclado sobre la hoja** (celular): lo de `LEEME-PAGINA-2.md` (se van el rótulo y el renglón de apoyo, la hoja mide 336, el botón se ve entero a 390 × 844 y a 360 × 740). Vale también para la hoja de la página 1 (es el ajuste por dibujar).

### 5.7 Guardar la contraseña (común a 5.4, 5.5 y 5.6)

Acción de servidor `guardarContrasena({ password })`, en `src/lib/alumna/contrasena.ts`, con el mismo molde que `email-change.ts` (recibe `auth`, `db`, límites y cabeceras; errores como `UserFacingError` con su campo):

1. Sesión de alumna válida y activa. Sin sesión: «No pudimos guardarla. Intenta de nuevo.» (la pantalla no lo distingue).
2. Límite por alumna (§7).
3. Largo 8 a 128 (`passwordRules` y `PASSWORD_MAX_LENGTH`). Las dos iguales ya las revisó el navegador; el servidor recibe una.
4. Filtrada (§8), **antes** de abrir la transacción.
5. Hash con el hasheador de Better Auth.
6. Una transacción: gasta el pase de **esta** sesión (`delete … where identifier = 'contrasena:<sesión>' and expires_at > now() returning`; si no hay, error de pase y no se escribe nada); si ya tenía fila `credential`, borra **sus otras** sesiones (`student_session` de la alumna menos la de hoy) y cambia el hash; si no tenía, crea la fila y no toca sesiones.
7. Después de la transacción: el correo «Creaste…» o «Cambiaste…» (si no sale, solo se anota el tipo de error; lo guardado se queda) y se borran los fallos de entrar de ese correo.
8. Devuelve `{ creada: boolean }` para el texto del aviso.

Sin «cookie cache» en la sesión de la alumna (hoy no está encendido): borrar las filas de `student_session` saca a los otros aparatos en su siguiente pedido. Si algún día se enciende, este paso cambia.

## 6. Errores y textos

| Dónde | Situación | Texto (tal cual del LEEME) | Lugar |
|---|---|---|---|
| Entrar | Correo o contraseña mal, correo sin cuenta o cuenta sin contraseña (Google, código) | «Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?» | Pegado a la liga; los dos campos en tierra. **Un solo mensaje** para los tres casos |
| Entrar | «Entrar» sin contraseña | «Escribe tu contraseña o entra con un código.» | Bajo la contraseña |
| Entrar | La liga sin correo | «Escribe tu correo y te mandamos el código.» | Bajo el correo |
| Entrar | Demasiados intentos (`DEMASIADOS_INTENTOS`) | Nota con reloj: «Van varios intentos. Espera 15 minutos o entra con un código.» | «Entrar» y Google apagados; la liga sigue viva |
| Entrar | Contraseña correcta, cuenta en pausa (`CUENTA_DESACTIVADA`) | La nota aprobada (`ACCOUNT_PAUSED`) con «Escribir por WhatsApp» | Arriba del correo |
| Entrar y Crea tu cuenta | Sin internet | «Parece que no hay internet. Revisa tu conexión y vuelve a intentar.» (`ALUMNA_NETWORK_ERROR`) | Bajo el renglón o el botón |
| Entrar | El servidor falló (500) | El aviso de servidor de hoy (`SERVER_ERROR`), donde Entrar ya lo pone | Arriba del campo |
| Entrar y paso 1 | Google falló | «No pudimos entrar con Google. Intenta de nuevo o usa tu correo.» | Bajo el renglón |
| Paso 1 | Correo con cuenta | «Ese correo ya tiene cuenta. **Entrar**» | Bajo el campo |
| Paso 1 | Correo incompleto | «A ese correo le falta algo. ¿Lo revisas?» | Bajo el campo |
| Paso 2 y hojas | Menos de 8 | «Muy corta: pon 8 caracteres o más.» | Bajo el primer campo |
| Paso 2 y hojas | Filtrada | «Esa es muy conocida y fácil de adivinar. Elige otra.» | Bajo el primer campo |
| Paso 2 y hojas | Distintas | «No son iguales. Revísalas.» | Bajo el segundo, solo ese marcado |
| Hojas | No se pudo guardar | «No pudimos guardarla. Intenta de nuevo.» | Bajo el botón |
| Código | Los de hoy | Los aprobados de `auth-messages.ts` | Pegados a las casillas |

Los textos nuevos van en un módulo propio de la alumna (`src/lib/alumna/contrasena-textos.ts`); los de `password-rules.ts` son del panel y no se cambian. Se reusan `passwordRules`, `PASSWORD_MAX_LENGTH`, `CORREO_INCOMPLETO`, `ALUMNA_NETWORK_ERROR`, `ACCOUNT_PAUSED` y `GOOGLE_FAILED`.

## 7. Límites

Better Auth limita por IP y no bloquea por cuenta. Los propios van en memoria (`createRateLimiter` de `src/lib/rate-limit.ts`, como `code-limit.ts`): se reinician en cada despliegue y alcanzan con una sola instancia. Ninguno es un candado fijo: uno fijo dejaría a cualquiera bloquearle la cuenta a otra. Con el código fijo de las pruebas (`fixedCode`), lo de IP sube a 200, con la misma condición de hoy.

| Qué | Por correo o alumna | Por IP | Ventana |
|---|---|---|---|
| Fallos al entrar con contraseña (`hooks.before` y `after` de `/sign-in/email`) | 5 por correo escrito, exista o no | 20 | 15 min |
| `/sign-in/email` (Better Auth, en la base) | — | 20 por minuto | 1 min |
| Paso 1, «¿ya tiene cuenta?» (`revisarCorreoNuevo`) | 5 por correo | 20 | 15 min |
| Paso 2, revisar la contraseña (`revisarContrasenaNueva`) | — | 30 | 15 min |
| Código de Tu cuenta (`pedirCodigoContrasena`) | 5 por alumna, y el `createCodeLimiter` de hoy (5 por correo, 20 por IP) | | 15 min |
| `confirmarCodigoContrasena` | 3 intentos por código (plugin) y 10 por alumna | — | 15 min |
| `guardarContrasena` | 10 por alumna | — | 15 min |

- El de fallos cuenta solo `INVALID_EMAIL_OR_PASSWORD`; entrar bien borra los de ese correo. Al tope, el código sigue abierto (es lo que dice la nota).
- Primero la IP, como `code-limit.ts`: una IP agotada no sigue gastando el cupo de los correos de otras.
- El de IP del paso 1 es lo que frena barrer correos. Desde muchas IP se puede barrer igual, más despacio: se acepta (decisión del usuario).

## 8. Contraseñas filtradas

- Módulo propio `src/lib/alumna/contrasena-filtrada.ts` (no el plugin `haveIBeenPwned`: el plugin revisa solo rutas HTTP de Better Auth, y aquí todo pasa por acciones). Manda a `https://api.pwnedpasswords.com/range/<5 primeros del SHA-1>` con `Add-Padding: true` (k-anonimato: la contraseña nunca sale) y busca el resto en la respuesta. Una sola aparición basta para rechazarla.
- **Tiempo máximo:** 3 s (`AbortSignal.timeout`). El plugin no trae tiempo máximo y una espera colgada dejaría la hoja en «Guardando…».
- **Si el servicio no responde o responde mal:** **Por decidir 2** (recomendado: dejar pasar y anotar en el registro).
- **Pruebas y CI:** el revisor se inyecta (como `codeLimiter` en `createAlumnaAuth`). En las de unidad y Postgres, uno falso. En el navegador y en CI, una variable de entorno (`ALUMNA_FILTRADAS_LOCAL=1`, por ejemplo) cambia el servicio por una lista corta conocida (que trae, por lo menos, la contraseña con la que la prueba busca el error); vale solo con la condición de `fixedCode` (nunca en producción, nunca fuera de `http://` local) y `env-check` no deja arrancar producción con ella. Así la CI no sale a internet y una caída del servicio no tumba las pruebas.

## 9. Sesiones

| Qué pasa | Sesiones |
|---|---|
| Entrar con contraseña | Abre una de 90 días, como el código y Google |
| Crear la contraseña (paso 2, «Crea tu contraseña», Tu cuenta sin contraseña) | No se cierra ninguna |
| Cambiarla (con contraseña: «Tu contraseña nueva» tras el código, o Tu cuenta) | Se cierran **todas las demás**; queda la de hoy |
| Cuenta en pausa | La sesión no se crea, como hoy (`databaseHooks.session.create`) |

«Cerrar sesión en todos» de Mis datos sigue igual. Lo de la sesión no cambia el pase: cada pase es de una sola sesión.

## 10. Correos

Con `renderEmail` y la plantilla de hoy, sin cambiarla. Textos de `LEEME-PAGINA-2.md`, «Los correos». Tres funciones nuevas en `src/lib/email/templates.ts`:

1. **`passwordCodeEmail({ code, minutes, tiene, … })`** (tipo `forget-password` del plugin): asunto «<código> es tu código para tu contraseña de LÜMA»; titular «Tu código para tu contraseña»; «Escribe este código en la app de LÜMA para crear / cambiar tu contraseña.»; ficha Código y «Vence: En 10 minutos»; «Si no lo pediste, ignora este correo: tu cuenta sigue sin contraseña. / tu contraseña sigue igual.». `tiene` sale de buscar la fila `credential` dentro de `sendVerificationOTP`. Como hoy, en producción sale en segundo plano y un fallo solo se anota.
2. **`passwordCreatedEmail({ name, cuando, … })`**: asunto «Creaste tu contraseña de LÜMA»; «Hola, <nombre>: ya puedes entrar a la app de LÜMA con tu correo y tu contraseña.» · «Si un día la olvidas, entras con un código a tu correo.» · ficha «Cuándo» · «¿No fuiste tú?» · «Si no fuiste tú, entra con un código a tu correo, cámbiala en Tu cuenta y escríbenos.».
3. **`passwordChangedEmail({ name, cuando, … })`**: asunto «Cambiaste tu contraseña de LÜMA»; «Hola, <nombre>: desde hoy entras a la app de LÜMA con tu contraseña nueva.» · «Cerramos tu sesión en tus otros aparatos; ahí entras de nuevo. Tus clases, tu paquete y tus datos siguen igual.» · ficha «Cuándo» · «¿No fuiste tú?» · el mismo renglón de arriba.

Los dos avisos van al correo de la cuenta. «Cuándo» con la hora de Cancún. Si la alumna aún no tiene nombre (cuenta recién nacida en el paso 2), ver **Por decidir 9**.

## 11. Google, el cambio de correo y la pausa

- **Google y contraseña en la misma cuenta:** pueden convivir (fila `google` y fila `credential`). Entrar con Google no pide ni toca la contraseña. Quien solo tiene Google y escribe una contraseña recibe «no coinciden», igual que cualquiera; la liga del código está a la mano. Puede crearla desde Tu cuenta o tras entrar con código.
- **Cambiar el correo** (Mis datos): la contraseña sigue; desde el cambio entra con el correo nuevo y la misma contraseña (`/sign-in/email` busca por `student.email`). No hace falta tocar `email-change.ts`.
- **Cuenta en pausa:** Entrar con contraseña solo lo dice si la contraseña era correcta. Pedir código y el paso 1 lo dicen como hoy (decidido antes). `guardarContrasena` revisa que la cuenta esté activa.
- **Las cuentas del estudio** (Acuity, 3g): nacen sin contraseña; el paso 1 les dice «ya tiene cuenta» y entran con la liga del código.

## 12. Permisos, bitácora y registro

- **Sin permisos nuevos:** la alumna solo actúa sobre su cuenta. El panel no cambia.
- **Sin bitácora:** `audit_log` (`src/lib/audit.ts`) es de lo que hace el equipo, con `actorId` de una cuenta del panel; el cambio de correo de la alumna tampoco escribe ahí. Si el estudio quiere ver «cambió su contraseña» en la ficha, es otro paquete.
- **Registro del servidor:** nunca la contraseña, el hash, el código ni el correo. Solo el tipo de error (`errorSummary`), como hoy. El `logger` de Better Auth ya filtra.

## 13. Qué revela cada camino (enumeración)

| Camino | ¿Dice si el correo existe? |
|---|---|
| Entrar con contraseña | No: un solo mensaje; Better Auth calcula un hash aunque el correo no exista (mismo tiempo); el límite cuenta por el correo escrito sin leer la base; la pausa solo con la contraseña correcta |
| Pedir código (Entrar) | No, salvo la pausa (como hoy) |
| Crea tu cuenta, paso 1 | **Sí**, a propósito (decisión del usuario), con límite |
| Tu cuenta | Ya tiene sesión: no aplica |

## 14. Pruebas

**Unidad (`vitest`):**
- Lista de rutas: `/sign-in/email` fuera; todas las de la tabla de §4 dentro (`tests/alumna-auth.test.ts` se actualiza).
- Limitadores: fallos por correo y por IP, el orden IP primero, borrar al entrar bien, la ventana de 15 minutos; los de §7.
- `contrasena-filtrada`: encontrada, no encontrada, con relleno (`Add-Padding`), tiempo máximo, respuesta rota; la variable de pruebas no vale con `NODE_ENV=production` ni con dirección `https://`; `env-check` la rechaza.
- Textos: cada error en su campo (§6); las tres plantillas de correo con sus variantes (crear / cambiar, con y sin nombre).

**Con Postgres (`vitest.pg`):**
- Entrar con contraseña: bien; mal; correo inexistente y cuenta sin contraseña dan **la misma respuesta** que la contraseña mal; cuenta en pausa con contraseña correcta da `CUENTA_DESACTIVADA` y no crea sesión; con contraseña mal da «no coinciden».
- El sexto fallo da `DEMASIADOS_INTENTOS` aunque la contraseña sea correcta; el código sigue sirviendo.
- `/sign-up/email`, `/change-password`, `/set-password`, `/verify-password`, `/email-otp/reset-password`, `/email-otp/request-password-reset`, `/email-otp/check-verification-otp` y `/reset-password` responden 404 por HTTP.
- Pase: lo crea entrar con código; no lo crea entrar con contraseña ni con Google; vence a los 15 minutos; se gasta una vez (dos guardados a la vez: uno gana); es de una sola sesión (el de otra sesión no sirve).
- `guardarContrasena`: crear no borra sesiones; cambiar borra las otras y deja la de hoy; la contraseña nueva entra por `/sign-in/email` y la vieja no; Google sigue entrando; rechaza menos de 8 y más de 128; rechaza la filtrada; sin pase no escribe nada; cuenta en pausa no escribe.
- Tu cuenta: `pedirCodigoContrasena` respeta su límite; `confirmarCodigoContrasena` con 3 intentos y vencido; el código de entrar no sirve como código de contraseña ni al revés.
- Paso 1: `libre`, `tiene-cuenta` (cuenta por código, por Google y del estudio sin sesión), `en-pausa`, y el límite por IP y por correo.
- Paso 2 de punta a punta en el servidor: código → cuenta nueva → `guardarContrasena` → la fila `credential` existe y entra con contraseña. La carrera de §5.4 (la cuenta ya tenía contraseña) cierra las otras sesiones.

**Navegador (`*.alumna.ts`, celular y computadora):**
- Entrar con contraseña de punta a punta; «no coinciden»; los tres apoyos (sin contraseña, sin correo, Enviando tu código…); pausa; demasiados intentos.
- «Entra con un código» sin contraseña → «Crea tu contraseña» sale **una vez**: la ✕ y, en la siguiente entrada con código, ya no sale.
- Con contraseña, «Entra con un código» → «Tu contraseña nueva» → guardar → en un segundo contexto con sesión, la sesión se cerró; la vieja ya no entra.
- Crea tu cuenta: paso 1 con correo libre, con correo con cuenta (y «Entrar» lleva a Entrar con el correo), «Cambiar» del paso 2; paso 2 con las tres validaciones; código; alta; después entra con contraseña.
- Tu cuenta: el renglón en celular y la tarjeta en computadora, con «Crear una» y «Cambiarla»; código, contraseña, aviso, y el detalle cambia.
- **Los archivos que hoy tocan «Enviarme un código»** (`alumna-helpers.ts` y siete `*.alumna.ts`: `capturas-2f`, `capturas-4c`, `casos-2f`, `datos`, `entrar`, `errores`, `horario`) pasan a la liga «Entra con un código». Las sesiones de `alumna.setup.ts` y demás `*.setup.ts` siguen entrando por código.
- La hoja con el teclado no se prueba en el navegador (no hay teclado virtual): se mide con el alto de la ventana reducido, como ya se hace en la 4c, si el plan lo ve útil.

**La Red de fotos:** cambian o se suman **Entrar** (vacía, «no coinciden», intentos, pausa, Enviando tu código, Google con giro y falla), **Crea tu cuenta** (paso 1 vacío, ya tiene cuenta, Revisando, pausa; paso 2 vacío y sus errores), **la hoja de la contraseña** (crear, nueva con renglón de apoyo, errores, guardando) con los dos rótulos, **Tu cuenta** (renglón en celular y tableta; mosaico de cuatro en 1024, 1280 y 1440; «Enviando tu código…»; el paso del código con rótulo «Tu cuenta») y el **aviso blanco** con palomita. Cada foto arma la escena del dibujo (correo de Sofía, Horario de fondo). La lista nueva se lee antes de unir, como manda la regla 4.

**A mano, antes de cerrar:** el gestor de contraseñas de iPhone (Safari y app instalada) y de Android ofrece guardar la contraseña al crear la cuenta y la llena en Entrar.

## 15. Tareas (aproximado; el plan las parte y las ordena)

| # | Tarea | Modelo y esfuerzo |
|---|---|---|
| 0 | Fable dibuja los dos ajustes de la página 1 (palomita y teclado) y lo que salga aprobado de «Por decidir» que pida dibujo (4, 6, 7, 8) | Fable, high |
| 1 | Migración `student.password_offered_at`, **solo si se aprueba** el Por decidir 1 | Opus, high (el plan de esa parte en xhigh) |
| 2 | Better Auth: `emailAndPassword`, rutas, `customRules`, `hooks` (limitador de fallos, pase), `DEMASIADOS_INTENTOS`, tipo `forget-password` en `sendVerificationOTP` | Opus, high |
| 3 | `contrasena.ts`: pase, `guardarContrasena` (transacción y sesiones), `pedirCodigoContrasena`, `confirmarCodigoContrasena`, `revisarCorreoNuevo`, `revisarContrasenaNueva`, sus limitadores y `entryStateAction` con el estado de la contraseña | Opus, high |
| 4 | `contrasena-filtrada.ts` con tiempo máximo, la lista local de pruebas y `env-check` | Sonnet, medium |
| 5 | Los tres correos y sus pruebas | Sonnet, medium (textos del LEEME; Fable los compara con `gkmail`) |
| 6 | Pruebas de unidad y con Postgres de 2 a 5 | Sonnet, medium |
| 7 | Pieza compartida: campo de contraseña con ojo y la hoja de dos campos (una sola pieza para páginas 1 y 2, `gj-pw`/`gk-pwc`), con el teclado | Opus, high, con comprobación visual |
| 8 | Entrar: renglón con Google en pastilla, contraseña, la liga, estados | Opus, high, con comprobación visual |
| 9 | Crea tu cuenta en dos pasos y el guardado tras el código | Opus, high, con comprobación visual |
| 10 | «Crea tu contraseña» tras el código (vista en `EntrarFlow`, aviso en la página siguiente) | Opus, high, con comprobación visual |
| 11 | Tu cuenta: renglón, mosaico de cuatro, código y hoja | Opus, high, con comprobación visual |
| 12 | Navegador: flujos nuevos y el cambio de los archivos con «Enviarme un código»; lista de la Red | Sonnet, medium |
| 13 | Comparar con los dibujos (cada tanda de pantallas, en cuanto está lista) | Fable, medium |
| 14 | Casos para romper (enumeración, pase, sesiones, límites, carreras) | Fable, en agente aparte, high (xhigh si hay migración) |
| 15 | Revisión contra esta spec | Opus, en agente aparte, high |

Lo que puede ir a la vez: 2 y 4 y 5 (archivos distintos); 3 después de 2; 7 antes de 8 a 11; 8 y 11 a la vez (archivos distintos), 9 y 10 después de 8 (comparten `EntrarFlow`). La migración, si va, primero y sola.

## 16. Cambios a otros documentos (en este commit)

- Spec 2A, §11: «Entrar con contraseña» queda **resuelta** (las dueñas autorizaron el 2026-12-15; el usuario quitó las passkeys el mismo día); remite aquí. En «Entrar y cuenta nueva», una nota dice que Entrar cambia con esta spec.

## Por decidir

Preguntas para el usuario, con lo que recomiendo. Nada de esto se elige al programar.

1. **¿Dónde se recuerda que ya se le ofreció «Crea tu contraseña»?** (la regla «sale una vez» a quien no tiene). **a)** Una columna `student.password_offered_at`, como ya se hace con `health_asked_at` y `no_classes_notice_at`: vale en todos sus aparatos. Es **migración** (chica: una columna vacía, sin tocar datos), y por la regla de la casa el plan de esa parte va en **xhigh** y Fable en xhigh. **b)** Recordarlo en el aparato (`localStorage`), sin migración: en un aparato nuevo se le vuelve a ofrecer una vez. **Recomiendo a**: es lo que dice el dibujo y no hay riesgo con los datos; si se quiere evitar la migración en este paquete, b es aceptable.
2. **Si el servicio de contraseñas filtradas no responde (3 s):** **a)** dejarla pasar y anotarlo en el registro; **b)** no dejar guardar («No pudimos guardarla. Intenta de nuevo.» en las hojas; en el paso 2 de Crea tu cuenta no hay texto dibujado para esto). **Recomiendo a**: el mínimo de 8 sigue, las caídas son raras, y frenar a una alumna nueva por un servicio ajeno le cuesta más al estudio que una contraseña floja de vez en cuando.
3. **Cuenta nueva que nace por la liga del código** (escribió un correo sin cuenta en Entrar y tocó «Entra con un código»): **recomiendo** que haga su alta como hoy y que «Crea tu contraseña» **no** salga durante el alta; se le ofrece la siguiente vez que entre con código (o la crea en Tu cuenta). La otra: ofrecérsela al terminar el alta (son dos hojas seguidas).
4. **Paso 1 con el límite agotado:** no está dibujado. **Recomiendo** la nota con reloj de Entrar con el texto «Van varios intentos. Espera 15 minutos y vuelve a intentar.» (sin la parte del código, que aquí no aplica), que Fable la dibuje y se apruebe.
5. **En Crea tu cuenta, la cuenta se creó con el código pero la contraseña no se guardó** (sin internet o el servidor falló justo ahí): no está dibujado. **Recomiendo** un reintento solo, y si falla otra vez, abrir la hoja «Crea tu *contraseña.*» (la de §5.5, rótulo «Ya entraste») con «No pudimos guardarla. Intenta de nuevo.» bajo el botón y la ✕, antes del alta; el pase sigue vivo 15 minutos. Requiere tu OK (es una combinación nueva de piezas dibujadas).
6. **Sin la pastilla de Google** (Google apagado, o dentro de Instagram, Facebook o WhatsApp): no está dibujado. **Recomiendo** «Entrar» y «Continuar» a todo lo ancho en el mismo renglón (el renglón ya da a «Entrar» lo que sobra). Fable lo confirma con una foto.
7. **El pase venció** (la hoja quedó abierta más de 15 minutos) o se perdió: reintentar no sirve. **Recomiendo**: en Tu cuenta, regresar la hoja al paso del código con un código nuevo enviado; tras entrar, cerrar la hoja y seguir (queda el renglón de Tu cuenta). Sin texto nuevo; si quieres un aviso, se dibuja.
8. **Al tocar el renglón «Contraseña», el código no salió** (sin internet, demasiados códigos o el servidor): no está dibujado. **Recomiendo** abrir igual la hoja en el paso del código con el error donde el paso del código aprobado ya pone sus errores de envío («Ya te mandamos varios códigos. Espera unos minutos y pide otro.», sin internet o el del servidor), con «Reenviar» disponible.
9. **«Creaste tu contraseña» al crear la cuenta** (paso 2): llega justo cuando acaba de escribir el código, y su cuenta aún no tiene nombre («Hola, <nombre>:»). **Recomiendo no mandarlo en el alta**: sí al crearla después (tras el código o en Tu cuenta). La otra: mandarlo con «Hola:» sin nombre.
10. **Demasiadas entradas desde la misma IP en un minuto** (el límite de Better Auth, no el de 15 minutos): **recomiendo** la misma nota con reloj de «Van varios intentos…» (decir «Espera 15 minutos» de más no daña) en vez de abrir otro texto.
11. **Menores, sin pantalla nueva:** la contraseña de más de 128 se corta en el campo (`maxLength`) y el servidor la rechaza con «No pudimos guardarla…»; al regresar del paso 2 al 1 con «Cambiar», las contraseñas escritas se borran. **Recomiendo** las dos.
