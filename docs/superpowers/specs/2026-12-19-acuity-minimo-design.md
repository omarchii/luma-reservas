# Traer a las alumnas de Acuity, versión mínima (3g-mínimo)

Escrita el 2026-12-19 con Opus xhigh, para la salida del **2026-12-30** (`RUTA-EJECUCION-3.md`, ola 1, carril «Acuity mínimo»). Es migración de datos que mueve clases pagadas: cuidado máximo. Plan: `docs/superpowers/plans/2026-12-19-acuity-minimo.md`.

**Todavía no hay export real de Acuity.** La spec usa el formato que Acuity documenta. Lo que depende del archivo real lleva la marca **[ABIERTO-n]** y se cierra en la sección 14 cuando llegue el archivo.

## 1. Qué entra y qué no

**Entra (el 30):**

- Las alumnas que tienen algo que traer: un paquete vigente con clases (o un Ilimitado vigente), o una reserva desde el primer día de clases en LÜMA (sección 5).
- Cada paquete vigente con **sus clases restantes y su vencimiento**.
- Sus **reservas desde el corte**: las de enero y, si el corte cae antes, también las de fin de diciembre.

**No entra:**

- El historial: clases tomadas, compras viejas y paquetes vencidos. Va en enero, con su propia spec.
- Las clientas sin nada que traer. Si un día entran, crean su cuenta con su correo, como cualquiera. En enero, con el historial, se pueden traer todas.
- Dinero. No se crean ventas, pagos, recibos ni movimientos de caja (sección 8).
- La lista de espera de Acuity, los certificados de regalo por monto o por minutos y las clases privadas. Salen en el informe con su cuenta, para que el estudio las atienda a mano (sección 7.4).
- Pantallas. No hay ninguna nueva y no cambia ningún texto que se vea (sección 11).

## 2. Lo que dice el código hoy y de qué depende la spec

Leído en `reservas-3a` (524b3c31):

| Pieza | Lo que importa aquí |
|---|---|
| `student.email` | `not null` y `unique`. Better Auth lo guarda en minúsculas; el panel compara con `lower(email)` (`alumna-datos.ts`, `mismoCorreo`). **Sin correo no hay alumna.** |
| Entrar | Por código al correo (`emailOTP`), y por Google con `accountLinking` habilitado (`alumna-auth.ts`). Si el correo de Google ya tiene cuenta, entra en esa cuenta, siempre que Google diga que está verificado. **La cuenta importada se reconoce solo por su correo exacto.** Que nunca haya tenido contraseña ya lo cubre el acceso (A1): «¿Sin contraseña? Entra con un código». |
| `student_package` | `startsOn`, `expiresOn` (último día en que se puede tomar clase), `validityDays` y `classes` (nulo en el Ilimitado). Su saldo no se guarda: es la suma de `credit_movement`. |
| `darPaqueteTx` | Con `startsOn` dado no entra en fila, y vence en `startsOn + validityDays`. Revisa la muestra (por cuenta y por celular). Escribe el movimiento `alta` por `classes`. |
| `insertBooking` | Escribe la reserva y su movimiento −1. Con `avisar: false` no avisa nada. Acomoda la fila. |
| Invariantes (`tests/helpers/invariantes-reservas.ts`) | 1: ninguna reserva fuera de la vigencia de su paquete. 3: saldo = clases − gastadas + ajustes, y nunca negativo. 5: vence en `startsOn + validityDays` (más pausas, o hasta su última clase). |
| Clases | Las crea el reloj hasta hoy + `abreDias` + 7 (`horizonteDias`), y anota hasta dónde en `reservas.clases_hasta`. Fuera de esa ventana no existen todavía. |
| El dinero (3a) | `sale`, `sale_line`, `payment`, recibos y corte. Un paquete sin venta aparece en el historial como «El estudio le dio …» (`historial.ts`). |

## 3. Lo que Acuity da (investigado el 2026-12-19)

Fuente: la ayuda y la referencia del API de Acuity. El informe completo, con las ligas, está en `research/revisiones/acuity-estado.md`, «Formato de Acuity».

- **Export de clientas** (Clients → Import/Export): CSV con nombre, correo, teléfono, notas y «días desde la última cita». No documenta si los nombres vienen en una columna o en dos, ni qué pasa con correos repetidos. Una clienta puede no tener correo. **[ABIERTO-1]**
- **Export de citas** (Reports → Import/Export): CSV filtrable por fechas y con o sin canceladas. Trae inicio y fin, zona horaria, nombre, correo, teléfono, tipo, calendario (la coach), precio, si está pagada, lo pagado en línea, el código usado, la fecha en que se reservó y el id de la cita. **Los nombres exactos de las columnas y el formato de fecha no están documentados.** **[ABIERTO-2]**
- **El saldo de los paquetes no sale en ningún CSV.** «View Orders → Export All» trae pedidos sin código ni saldo, y deja fuera los códigos dados a mano. El saldo solo se ve en pantalla o por el API.
- **El API** (`/certificates`) da por código: dueña (`email`, `name`), producto, restantes por tipo de cita (`remainingCounts`) o en minutos, y vencimiento (`expiration`). `/appointments` da cada cita con `datetime` ISO con zona, `certificate` (el código usado), `paid`, `amountPaid`, `dateCreated`, `classID` y `canceled`. **El API solo está en los planes Premium y Powerhouse** (10 consultas por segundo). **[ABIERTO-3]: qué plan pagan.**
- **Cuándo descuenta Acuity:** el código se aplica al reservar, y si la cita se cancela sin falta, la clase vuelve al código. La ayuda no dice con todas sus letras que «restantes» ya descuenta las citas futuras. **[ABIERTO-4]: se comprueba con un caso real** (sección 14).
- **Vencimiento:** «expira a los N días de la compra»; en blanco, no vence. No queda claro si el día de `expiration` todavía sirve. **[ABIERTO-5]**

## 4. De dónde salen los datos: dos caminos y un solo formato

El importador **no lee los archivos de Acuity directamente**. Lee tres archivos en un formato propio y fijo (sección 4.1). Para llegar a ellos hay dos caminos:

- **A · Con API (recomendado).** `pnpm acuity:sacar` consulta el API en solo lectura (`/certificates`, `/products`, `/appointment-types` y `/appointments` desde el corte) y escribe los tres archivos. Es el único camino que trae el saldo de cada código sin capturarlo a mano. Si el estudio tiene el plan Standard, conviene subir **un mes** a Premium para la migración.
- **B · Sin API.** Se usan el CSV de clientas y el de citas, más una **hoja de saldos** que el estudio llena a mano desde la pantalla de cada paquete (código, correo, restantes y vence). `pnpm acuity:normalizar` arma los tres archivos con un mapa de columnas que se fija con el archivo real **[ABIERTO-2]**. La hoja de saldos es la parte frágil: se cuadra contra la pantalla de Acuity en el ensayo (sección 10).

Los archivos con datos de alumnas viven **fuera del repo**, en `luma\respaldos\acuity\<fecha>\` (los respaldos nunca van a git, y `luma-reservas` es público). Los scripts se niegan a leer o escribir dentro del repo.

### 4.1 El formato propio (contrato del importador)

CSV en UTF-8, coma, con encabezado. Las horas son de Cancún (America/Cancun, UTC−5 todo el año).

`clientas.csv`: `correo, nombre, apellido, telefono`. Una fila por clienta de Acuity, tal como viene. El correo puede estar vacío.

`paquetes.csv`: `codigo, correo, nombre_de_quien, producto, restantes, vence_el, comprado_el, tipos`.

- `restantes` es un número (`0` o más) o `ilimitado`.
- `vence_el` y `comprado_el` son fechas `AAAA-MM-DD`, o vacías.
- `tipos` dice entre qué tipos de cita se reparten los restantes, separados por `|`.

`reservas.csv`: `id_acuity, correo, nombre, apellido, telefono, inicio, tipo, coach, codigo, pagada, pagado_en_linea, reservada_el, cancelada`.

- `inicio` va como `AAAA-MM-DD HH:mm` en hora de Cancún; `reservada_el`, como fecha y hora ISO.
- `pagada` y `cancelada` son `si` o `no`.
- `pagado_en_linea` va en centavos.

Dos archivos de decisiones, que llenan el usuario y las dueñas:

`mapa-paquetes.csv`: `producto, tipo_luma, nombre_en_luma`. Cada producto de Acuity va con la `key` de su `package_type` en LÜMA (`suelta`, `8`, `12`, `16`, `ilimitado`, `muestra`) o con `no_se_trae` y su motivo. `nombre_en_luma` es el nombre con que la alumna verá ese paquete; si va vacío, se usa el del tipo.

`decisiones.csv`: `caso, clave, decision, dato`. Ahí van los correos que faltan, las cuentas que se juntan o no, el mapa de horas y los casos raros (secciones 6 y 7).

El lector valida todo, de la primera fila a la última, y junta todos los errores en una sola lista con archivo, renglón y motivo. Si falta una columna, sobra otra, una fecha o una hora no existen, o un código o un `id_acuity` se repiten, **no sigue**.

## 5. La fecha de corte

Tres momentos:

- **T0 · congelado de Acuity.** Desde ese instante, Acuity no vende paquetes ni acepta reservas o cancelaciones de las clientas. El export se saca después de T0.
- **C · primer día de clases en LÜMA.** Cada clase desde C la lleva LÜMA; las de antes, Acuity.
- **D · día del cambio**, el **2026-12-30**: la web apunta a reservas y se abre a todas.

**Recomendación: C = D = 2026-12-30, y T0 la noche del 29, después de la última clase.** Así ninguna clase vive en dos sistemas. Si Acuity llevara el 30 y el 31 mientras las alumnas ya reservan enero en LÜMA:

- Una cancelación en Acuity después del export le regresaría una clase allá que LÜMA no conoce.
- LÜMA tendría que esconder esas fechas (cerrar el día en el panel) para que nadie reserve dos veces la misma hora.
- Habría dos congelados.

El importador recibe `--corte AAAA-MM-DD` y sirve igual con C = primer día de enero, si las dueñas lo prefieren. En ese caso, antes de abrir, se cierran en LÜMA los días anteriores a C con «Cerrar el día» (esos días no tienen reservas, así que no se le avisa a nadie). **[PREGUNTA-1]**

La regla que sostiene el corte: **después de T0, Acuity no cambia.** Lo que el estudio cambie a mano en Acuity después del export (una cancelación, una clase devuelta) no lo ve LÜMA. Para eso está `pnpm acuity:comparar` (sección 10.3), que compara dos exports y lista las diferencias para corregirlas en el panel con «Ajustar».

## 6. Juntar cuentas

Primero se arma, para cada correo, todo lo que trae: filas de clientas, paquetes (por su `correo`) y reservas (por su `correo`).

**Regla 1 · el correo manda, y se compara exacto.** Se limpia (espacios fuera, minúsculas) y se compara letra por letra. El correo es con lo que ella entra: el código llega a ese correo, y Google enlaza por ese correo. Dos filas de Acuity con el mismo correo son **una sola alumna**:

- El nombre y el teléfono salen de la fila con la reserva o la compra más reciente.
- Si las filas no coinciden en nombre o teléfono, el informe lo dice (aviso, no bloqueo).

**No se juntan solos** los correos que solo se parecen. Por ejemplo, `ana.p@gmail.com` y `anap@gmail.com` llegan al mismo buzón de Gmail, pero Google le devuelve a LÜMA el que ella escribió al crear su cuenta, y LÜMA no puede saber cuál es.

**Regla 2 · la alumna que ya existe en LÜMA.** Si el correo ya tiene cuenta en LÜMA (alguien de confianza que entró antes, o una cuenta dada de alta en el estudio), los paquetes y reservas van **a esa cuenta**:

- No se tocan su nombre, su teléfono ni nada de lo que ya tiene.
- Si la cuenta está desactivada, **no se importa** y queda pendiente.

**Regla 3 · sin correo.** Una clienta sin correo y con algo que traer queda **pendiente**: recepción consigue su correo y lo escribe en `decisiones.csv` (`caso=correo`). Sin nada que traer, no se importa.

**Regla 4 · dos correos, la misma persona.** El informe arma pares de «posible misma persona» cuando dos correos con algo que traer comparten:

- el mismo teléfono normalizado (`normalizePhone`), o
- el mismo nombre completo (sin acentos, mayúsculas ni espacios de más), o
- el mismo Gmail sin puntos ni lo que va después de `+`.

Cada par se decide en `decisiones.csv` (`caso=par`) con una de dos respuestas:

- `juntar` y el correo que se queda: todo va a una sola cuenta con ese correo.
- `separadas`: van como dos cuentas.

**La corrida real no arranca mientras haya un pendiente** de las reglas 2 (cuenta desactivada), 3 (sin correo) y 4 (par sin decidir). El seco sí corre y los lista. Lo que se pierde si se aplicara sin decidir: una alumna con su saldo partido en dos cuentas, y sin forma de juntarlas desde el panel.

**El teléfono no junta nada por sí mismo**: en un estudio de Cancún es común que una mamá y su hija compartan teléfono. Se guarda normalizado; si no se puede normalizar, se guarda vacío y el informe lo dice. Ella lo completa al entrar, con «completa tus datos».

**Los datos de la alumna nueva:** `name` y `lastName` de Acuity, el correo limpio, el teléfono normalizado y `emailVerified = false` (lo verifica ella al entrar con su código o con Google). No se llenan términos, salud ni «desde cuándo» (`memberSince`): se piden en su primera entrada, como a cualquiera.

## 7. Paquetes y saldos

### 7.1 Qué paquete se trae

Se trae un código de `paquetes.csv` cuando cumple las cuatro condiciones:

- Su producto está en `mapa-paquetes.csv` con un `tipo_luma`.
- Está vigente en C: `vence_el` vacío o `vence_el ≥ C` (con la duda del día exacto, **[ABIERTO-5]**: se toma el día de `vence_el` como último día útil, que es lo que no le quita nada a nadie).
- Le quedan clases (`restantes > 0`), es `ilimitado`, o tiene reservas desde C.
- Su dueña tiene correo (o su correo ya se decidió).

Los productos `no_se_trae` (regalo por monto, minutos, privadas) salen en el informe con su dueña y lo que le queda.

**Los restantes de varios tipos de cita.** En Acuity, cada tipo de cita lleva su propio contador. Se suman solo los tipos de clase de grupo. Si un código tiene contador en más de un tipo, el informe lo marca para revisarlo **[ABIERTO-6]**: si el estudio configuró «mañana» y «tarde» como tipos distintos, sumar podría duplicar.

### 7.2 La cuenta de cada paquete

Para cada código que se trae:

- `R` = sus restantes en Acuity, al momento del export.
- `N` = sus reservas desde C hechas con ese código (`reservas.csv`, `codigo` igual, sin cancelar).
- Si Acuity descuenta al reservar (**[ABIERTO-4]**, lo que dice la ayuda), esas `N` clases ya están fuera de `R`. Entonces se le dan **`R + N` clases**, y cada reserva importada gasta una. Su saldo final es **`R` + las reservas que no entraron** (7.4): **nadie pierde una clase**.
- Si el caso real dice que Acuity descuenta al tomar la clase, se le dan `R` y nada más. El cambio es un solo renglón (`ACUITY_DESCUENTA_AL_RESERVAR`), con su prueba en los dos sentidos.

En LÜMA, el paquete queda así:

| Campo | Valor |
|---|---|
| `typeId` | El del `tipo_luma` del mapa. |
| `name` | `nombre_en_luma`, o el del tipo. |
| `classes` | `R + N` (nulo en Ilimitado). Es lo que se le da hoy, no lo que compró hace semanas: así se cumple el invariante 3 sin movimientos de más, y el historial no inventa clases tomadas. El historial dice «El estudio le dio» con estas clases (por ejemplo, 7, aunque el paquete se llame «8 clases»). |
| `startsOn` | `comprado_el`, o C si no se sabe. Nunca después de C. |
| `expiresOn` | El último día útil: `vence_el` o, sin vencimiento, C + la vigencia del tipo de LÜMA **[PREGUNTA-2]**. Si una reserva de Acuity hecha con ese código cae después, se recorre hasta esa reserva: Acuity la aceptó, y el estudio la respeta. |
| `validityDays` | `expiresOn − startsOn`, en días. Así cuadra con el invariante 5, y una pausa recorre bien el vencimiento. |
| `origin` | `script`. Es el origen del sistema que ya existe. El vínculo con Acuity se guarda aparte (sección 9). |
| Movimiento | `alta` por `R + N`, con actor `sistema` y sin nota (`darPaqueteTx` no la recibe). El código queda en `acuity_import_package`. |

Se da con `darPaqueteTx` (con `startsOn` dado, no entra en fila), así pasa por la misma revisión de la muestra que cualquier paquete.

**Dos paquetes vigentes a la vez.** Acuity no tiene fila: dos códigos pueden estar vivos juntos. Se traen los dos, cada uno con sus fechas, sin fila. LÜMA usa primero el que vence antes, como hoy. El informe lista a quién le pasa.

### 7.3 Reservas sin código

- **Pagada en línea** (`pagado_en_linea > 0`, sin código): se le da un paquete `suelta` de una clase, que empieza en C y vence el día de la clase, y se le importa la reserva. Si la reserva no entra, la suelta queda con su clase y vence a C + la vigencia de la suelta. Lo pagado no se pierde.
- **Sin pagar y sin código:** no se importa. Va a la lista de recepción («no tiene con qué pagar la clase»): se le vende en el estudio y se le reserva desde el panel.
- **Con un código de otra persona** (una amiga le prestó su paquete): no se importa. Va a la lista de recepción. La clase vuelve al saldo de la dueña del código, porque Acuity se la descontó a ella.

### 7.4 Las reservas que no entran

Una reserva de Acuity desde C entra en la clase de LÜMA que empieza **a la misma hora del mismo día** (el instante exacto en Cancún), si esa clase cumple todo esto:

1. Existe y está `programada`.
2. Todavía no empieza al aplicar.
3. Tiene un reformer libre.
4. Su paquete le alcanza ese día: vigente en esa fecha y, en el Ilimitado, la regla de una clase por día (`pickPackage` con solo ese paquete).
5. Ella no tiene ya lugar en esa clase (`assertNotBooked`).

La coach no tiene que coincidir: manda la hora. Si cambió, el informe lo anota.

Si no entra, **no se mueve sola a otra clase**. Se queda fuera con su motivo:

| Motivo | Cuándo |
|---|---|
| `sin_clase` | No hay clase en pie a esa hora (el horario nuevo de enero la quitó o la movió). |
| `llena` | Más reservas que reformers en uso. Entran primero las que se reservaron antes en Acuity (`reservada_el`); las demás quedan fuera. |
| `regla_del_paquete` | Su paquete no le alcanza ese día (por ejemplo, la segunda clase del mismo día con Ilimitado). |
| `ya_tiene_lugar` | Ya reservó esa clase en LÜMA (alguien de confianza que entró antes). |
| `ya_paso` | La clase ya empezó al aplicar. |
| `sin_pago` y `codigo_ajeno` | Los de 7.3. |

**Por qué no se mueve sola:** una alumna que reservó a las 7:00 y amanece con una clase a las 8:00 que no eligió puede no llegar. Con la regla de cancelar a tiempo, perdería la clase. Si queda fuera, la clase **se queda en su saldo** (7.2) y recepción le ofrece la más cercana con lugar: el informe trae hasta dos clases del mismo día con lugar, la más cercana primero.

**El mapa de horas.** Si las dueñas cambian el horario de enero de forma pareja (por ejemplo, «todas las de las 7:00 pasan a las 8:00»), escriben ese cambio en `decisiones.csv` (`caso=hora`, `clave=<día de la semana> <hora de Acuity>`, `dato=<hora de LÜMA>`). Así lo deciden ellas, a la vista y en bloque. El importador busca la clase en la hora nueva; lo que aun así no entra queda fuera, con su motivo. El informe agrupa las `sin_clase` por día de la semana y hora, para que se vea si hace falta un mapa. **[PREGUNTA-3]**: horario de enero.

### 7.5 Las clases de las fechas que el reloj todavía no crea

Las reservas de enero pueden pasar de hoy + `horizonteDias`. Al aplicar, dentro de la misma transacción y con el candado del horario (`luma:horario`, el de `generateSessionsIfDue`), se crean las clases desde el día siguiente a `reservas.clases_hasta` hasta la fecha de la última reserva (`generateSessions`). Después `clases_hasta` sube a esa fecha (nunca baja). Así se cumple la regla de `armarHorizonte`: toda fecha con clases queda en o antes de `clases_hasta`, y el reloj no crea dobles.

## 8. Sin dinero, a propósito

Lo que se trae son **clases ya pagadas** en Acuity o en el estudio. El cobro pasó antes del corte y lo cuadran las dueñas con Acuity y su banco.

- No se crea `sale`, `payment`, recibo ni movimiento de caja: el corte (3d) y los reportes de ingresos (4b) contarían como ingreso de enero dinero que entró en diciembre.
- El paquete importado se ve en el historial como «El estudio le dio …», el texto que ya existe para un paquete sin venta.
- Que no haya dinero no baja el cuidado: la sección 10 cuadra cada clase.

## 9. Lo que se guarda de la importación

Cuatro tablas nuevas, solo de agregar. Ninguna pantalla las lee.

- `acuity_import_run`: una por corrida aplicada. Guarda `id`, `plan_hash` (único), el corte C, la hora del export (T0), cuándo se aplicó y los conteos (`jsonb`).
- `acuity_import_student`: `run_id`, `student_id`, `email` y `created` (`true` si se creó, `false` si ya existía).
- `acuity_import_package`: `run_id`, `package_id` (único), `code` (único), `remaining` (`R`, nulo en Ilimitado), `bookings_from_cut` (`N`), `expected_balance`, `acuity_expires_on` y `product`.
- `acuity_import_booking`: `run_id`, `acuity_id` (único), `student_id`, `package_id`, `booking_id` (nulo si no entró), `outcome` (`entro` o `no_entro`) y `reason`.

Sirven para tres cosas: que una corrida nunca se aplique dos veces (código e id de Acuity únicos), para el cuadre de después y para el historial de enero. **No se escribe `audit_log`**: «Lo último que cambió» del Inicio se llenaría con cientos de altas, y ese renglón sería un texto nuevo a la vista.

## 10. Seco, aplicar y cuadrar

### 10.1 El seco

`pnpm acuity:seco --datos <carpeta> --corte <C> [--export-hora <T0>]` **solo lee**:

1. Lee los cinco archivos.
2. Lee de la base lo que necesita: alumnas por correo, tipos de paquete, reformers en uso, reglas, clases desde C y lo que ya tienen las alumnas que coinciden.
3. Arma el **plan** completo: alumnas, paquetes, reservas que entran y las que no.
4. Escribe en `<carpeta>/informe-<hora>/` estos archivos:
   - `resumen.md`: conteos, pendientes y avisos.
   - `alumnas.csv`, `paquetes.csv`, `reservas-entran.csv` y `reservas-no-entran.csv`, con dos clases cercanas por fila.
   - `pendientes.csv`: lo que bloquea la corrida real.
   - `plan.json`, con su `plan_hash`.

El seco nunca abre una transacción de escritura. Contra producción, lo corre **el usuario** por el túnel (`railway connect`). **Ningún agente se conecta a producción.**

**El plan sale de una función pura:** archivos + foto de la base → plan. Se prueba sin base, y la misma función la usan el seco y la corrida real.

### 10.2 Aplicar

`pnpm acuity:aplicar --datos <carpeta> --corte <C> --plan <hash>` hace todo en **una sola transacción**, en este orden:

1. Se niega en cualquiera de estos casos:
   - Hay pendientes.
   - Ese `plan_hash` ya se aplicó.
   - Sin `--plan`.
2. Toma el candado del horario y, ya con él, revisa que ese `plan_hash` no se haya aplicado. Crea las clases que faltan (7.5).
3. Bloquea, en este orden, las clases de las reservas que entran (`lockClasses`, de menor a mayor) y luego a cada alumna existente. Es el mismo orden de la app (clase, luego alumna), así no se traba con una reserva que llegue a la vez.
4. **Ya con los candados, vuelve a armar el plan con la base de ese momento.** Si su `plan_hash` no es el aprobado (alguien reservó o se dio de alta entre el seco y la corrida), se detiene, deshace todo y enseña la diferencia. Lo que se escribe es exactamente lo que se revisó.
5. Por alumna:
   - La crea o la encuentra.
   - Le da sus paquetes (`darPaqueteTx`).
   - Le importa sus reservas en orden de hora, con `insertBooking` y `avisar: false`, sobre el paquete de su código.
6. Escribe las cuatro tablas de la sección 9.
7. **Cuadra** (10.3), dentro de la misma transacción. Si algo no cuadra, lanza el error y la base queda como estaba.
8. Confirma y escribe `aplicado-<hora>.md` con el resultado y la lista de recepción.

**Sin avisos:** ni «reserva hecha», ni «te quedan pocas clases», ni correos. El estudio les avisa por su cuenta (WhatsApp) y con el texto acordado en el acceso: «entra con tu correo y toca Entra con un código».

**Si hay que echar atrás** antes de abrir, se restaura la base al minuto anterior a la corrida: el respaldo a un punto en el tiempo de Railway está activado (`CLAUDE.md`). Por eso la corrida real va **antes** de que entren las alumnas, y con la copia de seguridad que pide R3. No hay un «deshacer» en código: deshacer a mano 200 alumnas con reservas es más riesgoso que restaurar.

### 10.3 Cuadrar

Va dentro de la corrida y también suelto, en solo lectura (`pnpm acuity:cuadre --corrida <id>`). Revisa siete cosas:

1. Por cada paquete de clases traído: su saldo (suma de movimientos) = `R` + las reservas con su código que no entraron, **incluidas** las de `codigo_ajeno` (Acuity se las descontó a la dueña) y **sin** las de `ya_paso` (ver §16, R3). En un Ilimitado, el saldo esperado es 0. En la suelta, R = 0 y N = 1.
2. Por cada paquete traído: su vencimiento = el del plan, y `startsOn + validityDays = expiresOn`.
3. Cada reserva `entro` existe, está `reservada`, en la clase y el paquete del plan, con un reformer en uso.
4. Las cuentas totales: Σ saldos de lo traído = Σ `R` + Σ reservas que no entraron con paquete. Σ reservas `entro` + Σ `no_entro` = Σ reservas desde C del export (sin canceladas).
5. Los invariantes de reservas (1 a 8) de cada alumna tocada, con la misma lógica de `tests/helpers/invariantes-reservas.ts`, que pasa a `src/lib/booking/invariantes.ts` para usarla aquí y en las pruebas.
6. Ninguna alumna importada tiene avisos nuevos.
7. Ninguna `sale` ni `payment` nueva.

**Contra Acuity, después de abrir:** `pnpm acuity:comparar --antes <carpeta> --despues <carpeta>` compara dos exports normalizados, sin base. Lista los códigos cuyos restantes cambiaron y las citas desde C que aparecieron, se cancelaron o cambiaron de hora después de T0. Es la lista para corregir en el panel («Ajustar» con motivo «Corrección», reservar o cancelar). Se corre con un export sacado el 30 por la mañana.

## 11. Pantallas y textos

**Ninguna pantalla nueva y ningún texto nuevo a la vista** de la alumna ni del panel. Lo que se ve de lo importado sale por lo que ya existe:

- Su saldo, sus paquetes y sus reservas.
- «El estudio le dio …» en el historial.

Los informes son archivos para el usuario y las dueñas, no parte de la app. Si a media construcción algo pidiera un texto o un estado a la vista, se aparta y se pregunta (`CLAUDE.md`, dibujo aprobado primero). PAQUETES dejaba abierta «quizá una vista para revisar coincidencias» en el panel: no hace falta, la cubren `pendientes.csv` y `decisiones.csv`.

## 12. Seguridad y datos

- Ningún archivo con datos de alumnas entra al repo. Los scripts se niegan a escribir o leer dentro del worktree.
- Las pruebas usan datos inventados. Ningún correo real va en código, pruebas ni commits.
- Las llaves del API de Acuity van en variables de entorno de la consola (`ACUITY_USER_ID`, `ACUITY_API_KEY`), nunca en `.env` del repo. `acuity:sacar` solo hace `GET`, a menos de 10 consultas por segundo, y pagina por fechas.
- Contra producción, todo lo corre el usuario por `railway connect` (`PAQUETES-3-4-5.md` §3g: túnel cifrado, sin abrir la base al público). `aplicar` pide `--produccion` cuando la base no es local, y repite en pantalla el `plan_hash` y los conteos antes de escribir.

## 13. El día del cambio, en orden

| Cuándo | Quién | Qué |
|---|---|---|
| Ola 3 (23 al 27) | sesión de código | **Ensayo general** con el export real sobre una copia de producción: seco → decisiones → aplicar → cuadre → abrir la app con 3 cuentas importadas y mirarlas. |
| 27 | dueñas | `mapa-paquetes.csv`, `decisiones.csv` y el horario de enero cerrados. |
| 29, después de la última clase | dueñas | **T0:** en Acuity, apagar la venta de paquetes y que las clientas reserven, cambien o cancelen. |
| 29, noche | usuario | Sacar el export (`acuity:sacar`, o los CSV y la hoja de saldos). Copia de seguridad. `acuity:seco` contra producción. Leer `resumen.md` y `pendientes.csv`. |
| 29, noche | usuario | `acuity:aplicar --produccion --plan <hash>`. Leer `aplicado-<hora>.md`. Entrar como 2 alumnas de prueba con código. |
| 30, mañana | recepción | Llamar a las de `reservas-no-entran.csv`. `acuity:comparar` con un export nuevo, si hubo cambios. |
| 30 | estudio | Mensaje en tandas de 40 al día (guía del cambio, paso 14; usuario, 2026-12-24): «entra con tu correo y toca Entra con un código». La web apunta a reservas. |

## 14. Abierto: lo que se cierra con el archivo real

| Marca | Qué falta | Cómo se cierra |
|---|---|---|
| ABIERTO-1 | Columnas del CSV de clientas; nombre en una o dos columnas; repetidos | Primera fila del export real |
| ABIERTO-2 | Columnas y formato de fecha del CSV de citas; cómo marca las canceladas; si trae el código usado | Export real de citas, de hoy al 31 de enero, con canceladas |
| ABIERTO-3 | Plan de Acuity (¿hay API?) | Preguntar a las dueñas; si es Standard, decidir si suben un mes a Premium |
| ABIERTO-4 | Si «restantes» ya descuenta las citas futuras | Caso real: una cita de prueba con código; ver los restantes antes, después de reservar y después de cancelar |
| ABIERTO-5 | Si el día de `expiration` todavía sirve | Un paquete real: preguntar a las dueñas qué le dicen a la alumna, o reservar de prueba ese día |
| ABIERTO-6 | Contadores por tipo de cita: cuántos tipos de clase de grupo hay | `/appointment-types` y `/products` del estudio |
| ABIERTO-7 | Cuántas alumnas, paquetes vigentes y reservas desde C | El primer seco con el export real |

## 15. Preguntas

Para el usuario y las dueñas, juntas en `research/revisiones/acuity-estado.md`:

- **PREGUNTA-1:** corte C = 30 de diciembre (recomendado) o primer día de enero, y si el estudio da clases el 30, el 31 y el 1.
- **PREGUNTA-2:** un paquete sin vencimiento en Acuity: ¿cuánto dura en LÜMA desde el corte? Recomendado: la vigencia de su tipo.
- **PREGUNTA-3:** el horario de enero, y si cambia de forma pareja (para el mapa de horas).
- **PREGUNTA-4:** traer solo a quien tiene algo (recomendado) o a todas las clientas.
- **PREGUNTA-5:** los certificados de regalo por monto y los paquetes de privadas: ¿cuántos hay y cómo se honran?
- **PREGUNTA-6:** el plan de Acuity (ABIERTO-3).

## 16. Correcciones de la revisión aparte (2026-12-19, Opus high)

**Esta sección manda sobre lo anterior** donde no coincida. Cada renglón responde a un hallazgo de la revisión, con su número (R1 a R25). Las secciones 7.2, 10.2 y 10.3 ya están corregidas en su lugar.

**Saldos** (que nadie pierda ni gane clases):

- **R1 · Todas las citas futuras, no solo enero.** Acuity descuenta de `R` todas las citas futuras con el código, también las de febrero. El export de citas va **desde C sin fecha final** (en el API, `maxDate` = C + 1 año, paginado por semanas). Se importan todas las reservas desde C; las clases que falten se crean hasta la última (7.5). El seco falla si `paquetes.csv` y `reservas.csv` no salieron del mismo corte (los dos llevan la hora del export).
- **R2 · El código usado por otra persona es un pendiente, no `codigo_ajeno` automático.** El correo de un código en Acuity es el de quien lo compró. Un paquete regalado o una alumna que reserva con otro correo caerían mal. Cada código con reservas de otro correo es un pendiente `codigo`, que se decide en `decisiones.csv` (`caso=codigo`, `clave=<código>`) con una de dos respuestas:
  - `de_quien_reserva`: el paquete pasa a quien reserva. Si lo usan dos personas distintas, se nombra a quién (`dato=<correo>`).
  - `de_quien_compro`: queda como `codigo_ajeno`; la clase vuelve al saldo de quien compró.

  Los correos de quien reserva entran a la búsqueda de pares.
- **R3 · `ya_paso` no da clase.** Una clase desde C que ya empezó al aplicar la tomó (o la perdió) la alumna en el estudio. No suma a `classes`: se le dan `R + N − (sus ya_paso)`. El cuadre la descuenta, y el informe pide a recepción «verificar si vino». Con C = D y la corrida la noche del 29 no debería haber ninguna; si el seco ve alguna, lo avisa arriba del resumen.
- **R4 · Ilimitado y suelta en el cuadre.** El saldo esperado de un Ilimitado es **0**, y va fuera de la suma del punto 4. En la suelta `suelta:<id>`, R = 0 y N = 1.
- **R6 · Pagada en el estudio.** Una cita sin código con `pagada=si` (pagó en efectivo o con tarjeta en recepción, aunque `pagado_en_linea` sea 0) recibe su suelta, como la pagada en línea. Solo `pagada=no` y sin código es `sin_pago`.
- **R9 · La suelta no vence el día de su clase.** Su vencimiento es siempre `max(día de la reserva, C + vigencia de la suelta)`, entre o no la reserva. Así no pierde lo pagado si cancela a tiempo.

**Qué entra y con qué motivo:**

- **R5 · Motivos que faltaban.** `MotivoFuera` suma dos, con su texto para recepción:
  - `codigo_no_traido`: su producto es `no_se_trae`, no está en la hoja de saldos, o el código venció antes del corte y no se trae (ver «Decisiones del usuario (2026-12-20)», abajo: un vencido con reservas propias de su dueña sí se trae, también el Ilimitado, como paquete de clases con solo sus citas). Texto: «Su reserva usaba un paquete que no se trajo (<motivo>): revisar con ella».
  - `cuenta_no_traida`: su cuenta quedó con `no_traer`. Texto: «Su cuenta no se trajo: atenderla a mano».

  Van también en el CHECK de `acuity_import_booking` y en el punto 4 del cuadre, para que Σ entro + Σ no_entro = Σ del export siempre.
- **R7 · Solo las citas de clase de grupo.** `decisiones.csv` lleva la lista de tipos de grupo (`caso=tipo_grupo`, `clave=<tipo de Acuity>`), que se cierra con [ABIERTO-6]. Las citas de otros tipos (privadas y demás) no entran al plan ni cuentan en N. Salen aparte, en `reservas-otras.csv`. Sin ningún `tipo_grupo` decidido, el seco se niega.

**Cuentas:**

- **R10 · La decisión de correo va por código y por id de cita**, no por nombre: `caso=correo`, `clave=<código>` o `clave=<id_acuity>`, `dato=<correo>`. `paquetes.csv` no trae teléfono, y dos clientas con el mismo nombre chocarían.
- **R11 · Pares también contra LÜMA.** Se buscan teléfono, nombre y Gmail canónico también contra las cuentas que ya existen en LÜMA (la foto), y dan pendiente `par`. Una cuenta de LÜMA con mayúsculas en el correo no se alcanza al entrar por código, que busca el correo en minúsculas exactas. Por eso es pendiente `correo_en_mayusculas`, y se arregla antes en el panel con «Corregir datos», que lo guarda en minúsculas.
- **R12 · Cuenta desactivada.** Solo dos decisiones:
  - `no_traer`: su reserva sale con `cuenta_no_traida`.
  - Reactivarla antes en el panel.

  No hay «usar». Si una cuenta se desactiva entre el seco y la corrida, el error de `lockStudent` se convierte en un `ErrorAcuity` que lo dice.
- **R13 · La muestra dentro del mismo export.** El plan revisa la muestra también entre filas del export: dos cuentas nuevas con el mismo celular, o dos códigos de muestra de la misma alumna. La segunda va a `fuera` con «ya tomó su clase muestra», y no truena a media corrida.
- **R23 · Las de `sin_pago` no crean cuenta.** Si una clienta solo trae una reserva `sin_pago`, no se le crea cuenta ni entra a pares. Su fila de `acuity_import_booking` va con `student_id` nulo, y el informe la nombra con los datos de Acuity.

**Corrida y entorno:**

- **R8 · Avisos del reloj la misma noche.** El cuadre no puede evitar lo que el reloj manda después de confirmar: «tu paquete vence» y los recordatorios de las clases del 30. Esto es **[PREGUNTA-7]**. Recomendado: el mensaje del estudio sale en T0, la tarde del 29 («desde mañana reservas en la app»), y los avisos del reloj se dejan, porque son los de siempre.
- **R15 · Cómo llegan los scripts a producción.** `railway connect` abre `psql` y no le da `DATABASE_URL` a un script. El camino que ya usan los scripts de producción es `USAR_URL_PUBLICA=1` con `DATABASE_PUBLIC_URL` (`scripts/_env.ts`). **[PREGUNTA-8]**: usarlo esa noche, o encender el acceso público solo durante la corrida y apagarlo después. La guía (T12) escribe el comando real, y el ensayo (T14) lo prueba.
- **R16 · La hoja de saldos se llena después de T0**, en el camino B. Si se llena antes, lo que cambie entre la hoja y T0 rompe R + N. El seco cruza cada código usado en las citas contra la hoja, y la tabla de §13 pone el llenado después del congelado.
- **R24 · Una segunda corrida.**
  - La foto lee los códigos e ids ya importados (`acuity_import_package.code` y `acuity_import_booking.acuity_id`). Si el seco encuentra uno, da el error «El código P-1 ya se trajo en la corrida del <fecha>», en vez de dejar que reviente el índice único.
  - `acuity:cuadre` suelto vale **antes de abrir**: después, las reservas de las alumnas cambian los saldos. La guía lo dice.
- **R25 · La lista de espera.** Al importar una reserva se cierran las entradas de espera de esa alumna en esa clase, como en `bookTx` (`closeOwnEntries`, y luego `retryOffers` u `offerFreePlaces`). La foto no cuenta como ocupado el reformer que su propia oferta le aparta.

**Detalles del código:**

- **R18:** la foto lee la muestra con su propia consulta (sin anulados), porque `muestraTomadaTx` pide `Tx`.
- **R19:** sin nota en el movimiento (corregido en 7.2).
- **R20:** el historial dice «El estudio le dio» con `R + N` clases. Que el nombre del paquete diga otro número que el total traído es **[PREGUNTA-9]**. Cambiar lo que se ve pide un dibujo; por omisión se queda así.
- **R21:** el tope del Ilimitado por día cuenta todas sus clases de ese día, en LÜMA y en el plan, no solo las del paquete importado. La reserva sale del paquete que usó en Acuity (decisión del 2026-12-20, abajo).
- **R22:** la prueba de falla a media corrida usa un gancho de prueba (`_fallarEn`), no `vi.spyOn` sobre una exportación.

**Respuestas del usuario (2026-12-19):**

- **PREGUNTA-7:** se dejan los avisos del reloj, y el estudio manda su mensaje en T0 (cambió el 2026-12-24: la invitación va en tandas desde el 30; guía del cambio, paso 14).
- **PREGUNTA-8:** la corrida usa `USAR_URL_PUBLICA=1` con `DATABASE_PUBLIC_URL`.
- **PREGUNTA-9:** el nombre y el total se quedan así.

**Decisiones del usuario (2026-12-20)** (mandan sobre R5 y R21 donde no coincidan):

- **Código vencido antes del corte, con citas desde el corte que Acuity aceptó.** Se trae con R = 0 y clases = N, y vence el día de la última de esas citas (§7.2: «Acuity la aceptó, el estudio la respeta»). Deja de ser `codigo_no_traido`. Una reserva suya que no entra (llena, sin clase) vuelve a su saldo hasta ese día.
  - **N cuenta solo las reservas de su dueña** (quien se queda el paquete, R2), y solo ellas recorren el vencimiento (decisión A).
  - **Las reservas de otras personas con ese código** no cuentan en N ni en el saldo de la dueña: van a la lista de recepción sin darle la clase a nadie. Salen `codigo_ajeno` (o `ya_paso`, o `cuenta_no_traida`) **sin paquete**, con el aviso «Usaba el paquete <código> de <dueña>, que venció el <día> en Acuity: la clase no se le da a nadie». Recepción lee «…; venderle o reservarle con su propio paquete».
  - **Si su dueña no reserva con él desde el corte**, no se trae: va a `paquetes-fuera` («…su dueña no reserva con él desde el corte; las reservas de otras con él van a la lista de recepción»), y las de otras salen `codigo_no_traido`.
  - **Si todas sus reservas propias ya pasaron**, tampoco se trae (sería un paquete vacío y ya vencido): va a `paquetes-fuera` y sus reservas quedan `ya_paso` sin paquete. Su cuenta se trae igual, para anotar esas `ya_paso` (el CHECK pide `student_id`).
  - **Un Ilimitado vencido, igual: solo sus citas** (decisión del usuario del 2026-12-20, para no regalarle días sin límite hasta su última cita). Se trae como paquete de clases: R = 0 y `classes` = N (menos las que ya pasaron), sin el tope por día del Ilimitado, y vence el día de su última cita propia. Su tipo sigue siendo el Ilimitado, pero se llama como cualquier paquete de clases, con las clases que se le dan: «1 clase», «3 clases» (`nombre_en_luma` no manda: diría «Ilimitado» con clases). En el cuadre cuenta como paquete de clases, no con la R4. Lleva el aviso «Era Ilimitado: se trae como paquete de clases, sin el tope por día». Las de otras con su código, la decisión A de arriba.
- **R21 = `false`.** La reserva sale del paquete que usó en Acuity: `pickPackage` con `among` = {el del código} solo pide que ese paquete le alcance ese día. El tope del Ilimitado sigue contando todos sus paquetes, los de LÜMA y los del plan.
- **[ABIERTO-4]** lo contesta la prueba de las dueñas en su Acuity. Mientras tanto, `armarPlan` recibe `descuentaAlReservar` (el seco pasa `ACUITY_DESCUENTA_AL_RESERVAR`; la corrida real, la misma con que cuadra).

**Arreglos de la revisión del plan (2026-12-20):**

- **Pendiente `lista_de_espera`.** Una importada que ya espera en LÜMA, o tiene una oferta, en una clase del plan (una donde cae alguna reserva del plan que no ya pasó) sin una reserva suya que entre ahí, es pendiente: se cierra a mano en el panel (reservarle o sacarla de la lista) y se vuelve a correr el seco. R25 solo cierra su lugar donde la importación le da la clase. La foto lee `enEspera` (`esperando` u `ofrecida`, venza cuando venza).
- **Códigos con «:».** El lector los rechaza en `paquetes.csv` y `reservas.csv`: el importador nombra la clase suelta `suelta:<id>`, y un código real así chocaría.
- **`paquetes.csv`** avisa «Falta decidir de quién es (ver pendientes.csv)» en el paquete con pendiente `codigo`.
