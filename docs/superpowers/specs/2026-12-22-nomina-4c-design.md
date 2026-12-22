# Pago a coaches (4c)

Escrita el 2026-12-22 con Opus xhigh, con el usuario. **Falta su aprobación de este texto;** el diseño lo aprobó en dos partes el mismo día. Leída contra `reservas-2` en `2743bfeb` y la spec del 4b en `5e6231fa`.

**El sistema calcula, no paga.** Suma lo que le toca a cada coach y lo deja guardado al cerrar. No mueve dinero, no toca la Caja y no calcula impuestos ni dice qué relación tiene la coach con el estudio. Por eso en pantalla se llama «Pago a coaches» y no «nómina»; en el código sí es `nomina`.

**No se programa ninguna pantalla sin dibujo de Fable aprobado por el usuario** (lista en la sección 13).

## 1. Decisiones y alcance

### La base (usuario, 2026-12-22, `PAQUETES-3-4-5.md`)

Tarifa por clase y por coach. Sueldo fijo semanal o quincenal. Bonos a mano con su motivo. Reglas de bono que Gerencia agrega escogiendo condición y cantidad, sin fórmulas. Cobra quien dio la clase, también de suplente. Clase cancelada por el estudio, sin pago salvo que Gerencia lo cambie. Excel. Cada coach ve solo lo suyo. Lo cerrado no cambia.

### Decisiones de esta spec (usuario, 2026-12-22)

| # | Decisión |
|---|---|
| 1 | El periodo es uno para todas, semanal o quincenal, en un ajuste. Una coach puede tener el suyo, distinto. |
| 2 | La lista cerrada tiene seis condiciones (sección 5). |
| 3 | De la misma condición gana una sola regla: la que más le da a la coach. Las de condición distinta se suman. |
| 4 | Para los bonos cuentan las alumnas que vinieron. Un ajuste permite contar también a las que faltaron. La que canceló tarde no cuenta nunca. |
| 5 | Una clase a la que no vino nadie se paga, sin bonos de alumnas, y sale marcada. Un ajuste lo cambia a «no se paga». En una clase suelta Gerencia decide distinto, con su motivo. |
| 6 | Si algo cambia después de cerrar, el sistema enseña la diferencia y Gerencia decide: pasa como ajuste a un periodo abierto o se deja así. Nada se suma ni se descuenta solo. |
| 7 | «Pagada» es una seña con la fecha, sin forma de pago. |
| 8 | Lo abierto se calcula al momento; al cerrar se guarda una foto que ya no cambia. |
| 9 | Una tarifa nueva vale desde el día que se escoja, según la fecha de cada clase. El sueldo solo cambia al empezar un periodo. |
| 10 | El sistema nunca divide un sueldo entre días. Si el periodo no es completo, Gerencia escribe cuánto toca. |
| 11 | La suplente cobra con su propia tarifa. |
| 12 | Se agrega corregir quién dio una clase ya terminada. |
| 13 | Un error ya cerrado (una tarifa mal escrita) se arregla con una corrección a mano, a favor o en contra, ligada a ese periodo y con su motivo. Entra al periodo abierto y la coach la ve. |

### No entra

- Impuestos, recibos y cualquier documento fiscal o laboral. Lo que haga falta lo dice su contador.
- Pagar desde el sistema, o anotar el pago en la Caja.
- Porcentaje de lo vendido: con paquetes, una clase no tiene un precio propio y habría que suponerlo.
- Propinas, comisión por ventas y bono porque una muestra compre.
- Descuentos por préstamos o adelantos. Es una duda para las dueñas (sección 14). Una corrección solo arregla un periodo ya cerrado.
- Sueldos de quien no es coach.
- **Costo de coaches contra lo vendido:** va en la segunda parte del 4b. La foto ya trae lo que costó cada clase.
- El Inicio no cambia.

## 2. Lo que ya existe y lo que falta

| Pieza | Qué se toma |
|---|---|
| `class_session` | `coach_id` (quien la da), `local_date`, `starts_at`, `status`, `closed_at`, `cancel_origen` |
| `booking.status` | `tomada`, `falta`, `cancelada`, `cancelada_tarde` |
| `booking.attendance` | `llego`, `falta` o vacío. Vacío en una clase terminada es «nadie la marcó» y cuenta como que vino (regla 9 de la 2A) |
| `class_session.cupo` | Los lugares de la clase. Lo agrega R0 del 4b |
| `team_member` con `kind = 'instructora'` | La coach. Es una ficha, no una cuenta: puede no tener cuenta. No se borra, se marca `removed_at` |

**Tres huecos del código de hoy:**

1. **Terminada la clase no se puede cambiar quién la dio** (`changeCoachInTx`: «Esta clase ya terminó.»). Si llegó una suplente y nadie la cambió a tiempo, cobraría la equivocada. Lo arregla la sección 6.
2. **No se guarda de quién era la clase.** El cambio escribe encima de `coach_id`. Lo arregla la sección 3.
3. **Una clase sin alumnas queda igual que una con gente:** `programada` y con `closed_at`. Se distingue contando sus reservas.

## 3. De quién era la clase

**Migración**, en `class_session`:

| Columna | Qué es |
|---|---|
| `coach_titular_id` uuid, puede ir vacía, a `team_member` | A quién le tocaba la clase |

- **Al crear la clase** es la misma que `coach_id`. Lo llena la base al insertar (disparador), para que no dependa de que cada camino se acuerde: el reloj, una clase extra y un horario nuevo crean clases por separado.
- **Un horario nuevo** que cambia la coach (`manual: false`) cambia las dos: la clase ya es de la nueva.
- **Cambiarla desde Clases** (`manual: true`) o corregir quién la dio (sección 6) cambia solo `coach_id`.
- **Es suplencia** si las dos están llenas y son distintas. Si vuelve a su coach, deja de serlo.
- **Clases que ya existen:** la migración pone `coach_id`, menos en las que tienen `ajustada_at`. Esas quedan vacías: no se sabe, y no cuentan como suplencia.
- **Gerencia puede quitar la seña** en una clase o en varias a la vez («No cuenta como suplencia») mientras el periodo siga abierto. Hace falta porque la semana también se arma cambiando coaches desde Clases. Y cuando una coach se va, sus clases con alumnas se pasan a mano a otra: un horario nuevo no las toca. Por eso, al cerrar se dicen cuántas suplencias hay.

Nada se ve. Es N0 (sección 15) y conviene unirlo con R0 del 4b: lo que no se guarda ese día se pierde.

## 4. Lo que gana una coach

**Total** = sueldo + clases + bonos por regla + bonos a mano ± ajustes de periodos cerrados.

Todo en centavos enteros. No hay divisiones ni porcentajes, así que nada se redondea.

### 4.1 Tarifa y sueldo

- Cada coach tiene **tarifa por clase, sueldo fijo o los dos**.
- **La tarifa** lleva «desde qué día». Cada clase usa la que valía en su `local_date`.
- **El sueldo** lleva desde qué periodo y si es por semana o por quincena. Tiene que ser igual al periodo de la coach. Si cambia el periodo, el sueldo viejo no se convierte: Gerencia escribe el nuevo.
- **La tarifa no puede cambiar un día ya cerrado para esa coach** (4.2). Sí se puede escribir una para días cerrados en los que no tenía tarifa ni sueldo: así se le paga una clase que se le anotó después. **Esa termina con el último de esos días** y no sigue sola a los abiertos. En los días abiertos empieza cuando sea, aunque ya pasaron, y la pantalla dice cuántas clases ya dadas cambian.
- **El sueldo** solo empieza en un periodo abierto. Se termina con «Sin sueldo desde…», también al empezar un periodo. La tarifa, con «Sin tarifa desde…», cualquier día abierto.
- **No se edita: se agrega otra** con su fecha. Una que todavía no entra en ningún cierre se puede quitar.
- **Con sueldo y sin tarifa,** sus clases salen en la lista sin monto. Sí ganan bonos.
- **Sin ninguno de los dos,** sale «Sin tarifa» y el periodo no se cierra. El $0 nunca se pone solo: si una coach no cobra por clase, Gerencia escribe $0.

### 4.2 Periodos

| Cada | Va |
|---|---|
| Semana | De lunes a domingo |
| Quincena | Del 1 al 15, y del 16 al último día del mes |

- **Empieza a contar** el día que Gerencia escoja la primera vez. Antes de ese día no hay periodos. **Mientras no haya ningún cierre,** el día de inicio, la frecuencia y las excepciones se cambian sin más, también desde el primer día.
- Los periodos de una coach van **uno tras otro, sin huecos ni días repetidos**.
- **Después, cambiar de semana a quincena, o al revés,** vale desde el día siguiente al fin del periodo en curso. Si ese día no es inicio natural del nuevo, sale un **periodo corto** hasta el siguiente corte. Ejemplo: la semana acaba el domingo 10; el corto va del 11 al 15 y la quincena normal empieza el 16. El corto ya es de la frecuencia nueva.
- **Al cambiarla,** la pantalla dice qué sueldos hay que escribir de nuevo y qué reglas de «N clases o más» dejan de contar.
- **Un día está cerrado para una coach** si ya se cerró el periodo que a ella le tocaba ese día, haya tenido algo o no. A cada coach le toca un solo periodo cada día, así que una clase nunca cuenta en dos.
- **Periodo de una coach distinta:** su periodo se cierra aparte del de las demás.

### 4.3 El sueldo de un periodo incompleto

Gerencia escribe cuánto toca (puede ser completo) y, sin eso, el periodo no se cierra. Pasa cuando:

1. el periodo es corto: el primero de todos, o uno de cambio;
2. no tenía sueldo y se le puso con el periodo ya empezado, menos en el primero de todos. Un aumento no cuenta;
3. salió del equipo durante el periodo, aunque ya haya vuelto;
4. vuelve a tener sueldo después de un periodo sin él.

Desde el periodo que sigue a su salida ya no lleva sueldo. La salida y el regreso se guardan aparte (`nomina_salida`): devolverla al equipo borra `removed_at` y se perdería. En un periodo completo, Gerencia también puede cambiar el sueldo de ese periodo, con su motivo.

### 4.4 Qué se paga de cada clase

La clase cuenta en su `local_date` y para quien esté en `coach_id`. Antes de que termine no suma nada.

| Cómo quedó | Tarifa | Bonos | Cuenta para «N clases o más» |
|---|---|---|---|
| Dada, vino al menos una | Sí | Todos los que cumpla | Sí |
| **No vino nadie**, con el ajuste en «se paga» | Sí | Solo «cubrió» y «día u hora» | Sí |
| No vino nadie, con el ajuste en «no se paga» | $0 | Ninguno | No |
| **Cancelada por el estudio** | $0 | Ninguno | No |
| Cancelada, y Gerencia decide pagarla | Sí | Ninguno | No |
| Quitada por un horario nuevo (`cancel_origen = 'horario'`) | No sale en la lista | — | — |

- **«No vino nadie»** es una clase `programada`, con `closed_at` y sin ninguna reserva `tomada`. Da igual si nadie reservó o si todas faltaron, y no depende del ajuste de contar faltas.
- **La decisión de Gerencia** sobre una clase vacía o cancelada es pagar o no pagar la tarifa, con su motivo. Pagar una vacía la deja como el segundo renglón; no pagarla, como el tercero. Otra cantidad se da con un bono a mano. Con sueldo y sin tarifa, en una vacía se decide si cuenta o no, porque de eso dependen sus bonos; en una cancelada no hay nada que decidir.
- **Se decide cuando ya pasó la hora de la clase,** no antes: una clase por venir todavía puede cambiar con el horario.
- **Una decisión vale para la clase como estaba.** Si después cambia de coach, se vuelve a abrir o llega alguien al corregir la lista, la decisión se anula y la clase se calcula de nuevo. Lo mismo la seña de suplencia quitada, si cambia de coach. Una decisión anulada no revive aunque la clase vuelva a quedar igual: hay que decidir otra vez. La anula la base en el mismo cambio (disparador), sin tomar el candado del pago. **En un periodo cerrado manda la foto:** mientras la clase esté como en ella, vale la decisión de la foto.
- **Las listas sin pasar** se dicen en la clase: «3 sin marcar». Cuentan como que vinieron, igual que en Reportes.

## 5. Bonos

### 5.1 La lista cerrada de condiciones

| Condición | Qué se escoge | Cuándo se paga |
|---|---|---|
| **Vinieron N o más** | N | Una vez por clase |
| **Por cada alumna desde la N** | N | Por clase: la cantidad por cada alumna, contando la N. Desde la 4.ª y con 5 alumnas, son dos |
| **La clase se llenó** | — | Por clase, si las que cuentan llegan al `cupo` y el cupo es 1 o más |
| **Cierto día u hora** | Días, horas de inicio, o los dos | Por clase. Con días y horas, tiene que cumplir los dos. Usa la hora en que quedó la clase |
| **Cubrió a otra coach** | — | Por clase que sea suplencia (sección 3) |
| **Dio N clases o más** | N, y si es en la semana o en la quincena | Una vez por periodo. Solo a las coaches con ese periodo |

En todas se escoge además **cuánto** y **para quién**: todas, también las que lleguen después, o algunas.

**Si la clase no tiene `cupo` guardado,** se hace la cuenta de R0 (4b, sección 3) y el renglón dice que es aproximado.

**Quién cuenta como alumna:** las reservas `tomada`. Con el ajuste prendido, también las `falta`. La `cancelada_tarde` nunca: su lugar lo pudo tomar otra.

### 5.2 Dos reglas a la vez

- **Misma condición: gana una sola, la que más dinero le da** en esa clase o ese periodo. Con «4 o más: $50» y «5 o más: $80», una clase de 5 da $80, no $130.
- **Condiciones distintas: se suman.**
- Primero se quitan las reglas que no son para esa coach o no valen ese día, y luego se escoge. En empate gana la más antigua; el dinero es el mismo.
- El renglón dice **cuál regla contó**.
- Al armar una regla, la pantalla enseña **un ejemplo con las que ya existen**: «Un sábado con 5 alumnas: $120 de bonos».

### 5.3 Desde cuándo vale una regla

- Las que se pagan por clase valen desde el día que se escoja; «Dio N clases o más», desde que empieza un periodo y hasta que termina otro. Ninguna puede empezar en un día ya cerrado para alguna de sus coaches.
- **Cambiar una regla** es terminar la de antes y empezar otra con la fecha nueva. **Quitarla** es ponerle último día, nunca antes del último día cerrado. Los días cerrados no cambian. Una que todavía no entra en ningún cierre se puede borrar.
- En un periodo corto, «Dio N clases o más» cuenta solo los días de ese periodo.

### 5.4 Bonos a mano

- Coach, cantidad mayor a cero y motivo (1 a 140 letras). Un doble toque guarda uno solo (clave única por envío). Van a un periodo abierto y se pueden quitar mientras siga abierto.
- **La coach ve el motivo, y sale en el Excel.** El campo lo dice al escribirlo.

### 5.5 Un ejemplo completo

Cantidades inventadas. Cami, del 1 al 15 de enero de 2027. Tarifa de $250, y de $270 desde el sábado 9. Reglas: 4 o más, $50; 5 o más, $80; sábado, $40; cubrió, $60; 4 clases o más en la quincena, $200.

| Clase | Qué pasó | Tarifa | Bonos | Suma |
|---|---|---|---|---|
| mar 5, 8:00 AM | Vinieron 4 | $250 | $50 | $300 |
| sáb 9, 8:00 AM | Vinieron 5 | $270 | $80 + $40 | $390 |
| mar 12, 9:00 AM | No vino nadie | $270 | — | $270 |
| mar 12, 10:00 AM | La canceló el estudio | $0 | — | $0 |
| mié 13, 6:00 PM | Cubrió a Mary Tere, vinieron 3 | $270 | $60 | $330 |
| | 4 clases en la quincena | | $200 | $200 |
| | Bono a mano, «porque sí» | | $100 | $100 |
| **Total** | | | | **$1,590** |

Este ejemplo es también una prueba.

## 6. Corregir quién dio una clase

- **Pide** `nomina.editar`. Sirve en una clase `programada` que ya terminó, de cualquier fecha. Antes de que termine se usa el cambio de siempre.
- **Cambia `class_session.coach_id`,** no una copia para el pago: así Clases, Reportes y lo que ve la alumna dicen lo mismo. `coach_titular_id` no se toca.
- **Se escoge** cualquier ficha de instructora, también una que ya no está en el equipo. Una suplente de fuera necesita su ficha en Equipo; puede quedar oculta de la página.
- **A las alumnas no se les avisa.** A las dos coaches sí, en la campana. Queda en la bitácora.
- **Con el periodo ya cerrado también se puede:** la foto no cambia y sale como diferencia (sección 8). Si los periodos de las dos están cerrados, salen dos diferencias, una por coach.
- **Lo de salud de esa clase** lo gana quien la dio y lo pierde la otra, con la regla de siempre (`acceso`: de los últimos días).
- Bloquea la clase como los demás cambios (`lockClass`).

## 7. Cerrar

**Se cierra un periodo completo,** con todas las coaches que lo tienen. En la foto entran las que tengan clases, sueldo, bonos o ajustes en esos días, aunque ya no estén en el equipo. Si antes quedó sin cerrar un periodo de la misma frecuencia en el que nadie tuvo nada, se cierra con este, en $0.

**No deja cerrar:**

1. si el último día no ha terminado, o alguna clase `programada` todavía no tiene `closed_at` (las canceladas casi nunca lo tienen y no se les pide);
2. si alguna de sus coaches tiene un periodo anterior abierto con algo que pagar;
3. si hay una coach «Sin tarifa»;
4. si falta escribir el sueldo de un periodo incompleto, o su sueldo es de otra frecuencia;
5. si el total de una coach queda en menos de cero. La diferencia que lo causa se regresa a «Por decidir», y una corrección a mano se baja a lo que quepa; lo demás se escribe en otro periodo.

**Avisa y deja cerrar:** listas sin marcar, clases vacías, canceladas, suplencias, cupo aproximado y diferencias por decidir.

**Al confirmar:**

- Se manda el total que se estaba viendo. Si ya no coincide, no se cierra y se enseña lo nuevo.
- En una sola transacción, con un candado propio y leyendo todo en un mismo instante (`repeatable read`), se vuelve a calcular y se guarda la foto. Dos personas a la vez cierran una sola vez.
- **El candado va antes de que se congele la lectura.** En `repeatable read`, la primera consulta la congela, y `select pg_advisory_xact_lock(…)`, que es como el repo toma los suyos, ya es una consulta: mientras espera, no vería un bono recién guardado. Aquí se toma con `LOCK TABLE` como primera instrucción, o fuera de la transacción. El plan escoge y lo prueba.
- **La foto trae todo para explicarse sola:** nombre de la coach, cada renglón con su fecha, hora, cuántas vinieron, lugares, tarifa, regla y motivo; y, del periodo, todas las reglas que valían y los dos ajustes (contar faltas, pagar vacías) como estaban.
- **La base no deja cambiarla ni borrarla,** con disparadores como los de la 0030. Lo único que cambia es la seña de pagada.
- Va a la bitácora, y a cada coach con cuenta le llega un aviso a la campana, **sin el monto**.

**No se vuelve a abrir.** Si faltó o sobró algo, está la sección 8.

**Los dos ajustes** (contar faltas y pagar vacías) valen para todo lo que no esté cerrado, también para clases ya dadas. La pantalla lo dice al cambiarlos.

### Pagada

En un periodo cerrado, Gerencia marca a una coach o a todas con la fecha (hoy por omisión, nunca una futura). Se puede quitar, y las dos cosas quedan en la bitácora. Un total de $0 no se marca. **No mueve dinero:** si el efectivo salió de la Caja, se anota allá como salida.

## 8. Lo que cambia después de cerrar

### 8.1 La diferencia que encuentra el sistema

Sale por corregir una lista o corregir quién dio la clase.

- **Cómo se encuentra:** se vuelve a calcular el periodo cerrado con las listas y las coaches de hoy, y con las tarifas, los lugares, las reglas, las decisiones y los dos ajustes de la foto. **Se cuenta aparte cada clase y cada bono de periodo:** lo que falta = lo recalculado − (lo de la foto + lo que ya se pasó). **Se compara el contenido, no la hora en que cambió:** una corrección que se guardó mientras alguien cerraba también aparece.
- **Una clase que no estaba en la foto de esa coach** (la suplente que nadie anotó) usa su tarifa de ese día. Si no tiene tarifa ni sueldo, la diferencia sale «Sin tarifa» y no se pasa hasta escribirla. Antes de pasarla se puede quitar la seña de suplencia y, si no vino nadie, decidir si se paga.
- **Solo cuenta en el periodo que a ella le tocaba ese día.** Si ese periodo sigue abierto, no hay diferencia: la clase entra ahí y ya.
- **Se enseña** por coach y periodo: cuánto, y qué clases o bonos lo causan. Si el dinero no cambia, no sale nada.
- **Gerencia escoge:** «Pasar al periodo abierto» crea un ajuste en el periodo abierto más antiguo de esa coach, aunque ya no esté en el equipo, y puede ser negativo; «Dejarlo así» lo esconde. Queda anotado quién y cuándo.
- **Lo dejado así solo tapa esa clase o ese bono, hasta esa cantidad.** Si la diferencia crece, sale lo que se pasa; si cambia de signo, sale completa; si la clase se corrige de regreso, no sale nada. Ejemplo: Cami tiene $250 en la foto, la clase pasa a José y se deja así (−$250). Si vuelve a ser de Cami, no se le debe nada: ya tiene sus $250. Y si en otra clase suya se corrige la lista, esos +$50 salen solos.
- **Si ya se había pasado,** al corregir de regreso sale al revés, porque ese ajuste sí movió dinero.
- **Al pasarla se vuelve a calcular con el candado puesto,** y si ya no es la que se veía, no se pasa. Así dos personas no pasan la misma dos veces.
- **Un ajuste se puede regresar** a «Por decidir» mientras el periodo que lo recibió siga abierto.
- **No frena el cierre siguiente,** pero se avisa.
- No tiene tope de antigüedad.

### 8.2 La corrección a mano

Para lo que el sistema no puede ver: una tarifa, un sueldo o una regla mal escritos.

- **Se escoge** la coach y el periodo cerrado, cuánto se suma o se resta, y el motivo (1 a 140 letras). Entra al periodo abierto como «Corrección del 1 al 15 de enero».
- **La coach la ve,** con su motivo, y sale en el Excel.
- **Con una diferencia en el mismo periodo, cada una enseña la otra antes de guardar,** para no arreglar lo mismo dos veces. La diferencia usa la tarifa de la foto, también si estaba mal: con $2,700 en vez de $270 ya corregidos, quitarle una clase saldría en −$2,700 y no en −$270. Por eso, si el periodo tiene una corrección, «Pasar» lo avisa y ofrece dejarla así y escribir la corrección correcta.
- Se puede quitar mientras el periodo que la recibió siga abierto. Un doble toque guarda una sola.
- Nada se resta solo: siempre lo escribe una persona.

## 9. Permisos

| Clave | Nombre | Qué dice | De entrada |
|---|---|---|---|
| `nomina.ver` | Ver el pago a coaches | Cuánto le toca a cada coach, en lo abierto y lo cerrado. | Gerencia |
| `nomina.editar` | Cambiar el pago a coaches | Tarifas, sueldos, bonos y reglas; corregir quién dio una clase, cerrar y marcar pagada. | Gerencia |
| `nomina.propia` | Ver lo que le toca | Sus clases, sus bonos y su total. Solo lo suyo. | Coach |

- `nomina.editar` pide también `nomina.ver`.
- **Recepción** no recibe ninguno.
- **Soporte recibe los tres.** El usuario decidió el 2026-12-22 que Soporte conserva todo. Para el Excel también necesita `reportes.exportar`, que la spec del 4b le quita; esa parte se resuelve allá.
- **`nomina.propia` sale de la ficha ligada a la cuenta** (`coachIdDe`). La consulta siempre filtra por esa ficha en el servidor; la dirección no acepta la de otra. Sin ficha ligada, no sale en el menú. **Una coach que sale del equipo** pierde su cuenta ligada y ya no ve su último periodo aquí: Gerencia se lo dice o le pasa su total.
- **«Ver como»:** lo que le toca a una coach solo sale si la cuenta real tiene `nomina.ver`, igual que salud. Si no, quien maneja cuentas vería sueldos sin tener el permiso. No deja cambiar nada, como siempre.
- **Cuentas que ya existen:** un lote propio de `repartirPermisosNuevos` para los dos de Gerencia y otro para `nomina.propia`, que nace después (sección 15).
- **En Permisos** forman un grupo nuevo, «Pago a coaches», después de Reportes.
- **Bitácora:** entidad `nomina`, en `null` en `PERMISO_DE_ENTIDAD`: el dinero no sale en «Lo último». Quién cerró, decidió o marcó se ve en el propio periodo.

## 10. Pantallas

- **Gerencia:** `/panel/pago-coaches`, con el periodo abierto. De ahí, una coach, los periodos cerrados, tarifas y sueldos, reglas, y los ajustes (periodo, contar faltas, pagar vacías).
- **Coach:** `/panel/lo-que-me-toca`. El periodo en curso «hasta hoy», y sus cerrados con «Pagada el…».
- **La coach ve** cada clase con su monto y cuántas vinieron, sus bonos con regla o motivo, su sueldo y sus ajustes. **No ve** a otras coaches, nombres de alumnas, diferencias por decidir ni reglas que no ganó.
- Un periodo en curso puede bajar o subir, y dice que todavía no está cerrado.
- **Menú:** en Gerencia va después de Caja y Reportes; en celular, dentro de «Más». Dónde va en el de la coach lo decide el dibujo.
- **El buscador del panel** suma sus destinos.

**Estados:** sin configurar, periodo sin clases, en curso, listo para cerrar, con cosas que faltan, cerrado, pagado, con diferencias, no se pudo cargar, no se pudo cerrar porque cambió, sin permiso y «Ver como».

## 11. El servidor

**Tablas nuevas:**

| Tabla | Qué guarda |
|---|---|
| `nomina_frecuencia` | Semana o quincena, desde qué día, y la coach si es excepción |
| `nomina_tarifa`, `nomina_sueldo` | Coach, cantidad y desde cuándo |
| `nomina_sueldo_periodo` | El sueldo escrito a mano para un periodo, con su motivo |
| `nomina_regla` | Condición, sus datos, cantidad, para quién, desde y hasta |
| `nomina_bono`, `nomina_correccion` | Bono a mano; corrección de un periodo cerrado, con signo |
| `nomina_salida` | Cuándo salió una coach del equipo y cuándo volvió |
| `nomina_clase` | Lo que Gerencia decidió de una clase: pagar o no, y si no cuenta como suplencia; con la coach y el estado que tenía, y si ya se anuló |
| `nomina_cierre`, `nomina_cierre_coach`, `nomina_cierre_renglon` | La foto |
| `nomina_diferencia` | Cada diferencia decidida: cuánto, su detalle, si pasó o se dejó así, y a qué periodo |

- Los dos ajustes y el día de inicio van en `setting`, en una fila propia (`reglasNomina`), como `reglasDinero`.
- **La base cuida** que una coach no tenga dos cierres del mismo día, y que la condición de una regla sea de la lista y traiga solo sus datos.
- **Quién hizo algo** se guarda con su nombre y sin llave a la cuenta, como en el dinero.

**Archivos**, en `src/lib/nomina/`. Las cuentas son funciones puras, aparte de la lectura:

| Archivo | Qué hace |
|---|---|
| `periodos.ts` | Los periodos de una coach, cortos y cambios de frecuencia |
| `reglas.ts` | Las seis condiciones y cuál gana |
| `calcular.ts` | De los datos de un periodo a los renglones y el total |
| `leer.ts` | Trae los datos de un periodo, con consultas agrupadas |
| `cerrar.ts`, `diferencias.ts` | La foto y lo que cambió después |

- **Un solo cálculo:** la pantalla, la vista de la coach, el Excel, el cierre y las diferencias usan `calcular.ts`.
- **Candados:** todo lo que escribe en estas tablas o en `reglasNomina` toma primero el candado de la sección 7 y después las clases. **Pasar lista y reservar no lo toman nunca.** Leer tampoco.
- Meta: menos de un segundo con dos años de periodos. El plan lo mide, también la búsqueda de diferencias.

## 12. Excel y pruebas

### Excel

Usa lo que arma el 4b (`write-excel-file`, la lista única de columnas, `POST`, `no-store`, el tope de 20 por hora y su bitácora).

| Hoja | Columnas |
|---|---|
| Resumen | Coach, clases, suplencias, sueldo, por clases, bonos por regla, bonos a mano, ajustes, total, pagada el |
| Detalle | Coach, fecha, hora, concepto, vinieron, lugares, detalle, monto |
| Notas | Periodo, si está abierto o quién lo cerró y cuándo, los dos ajustes, y que es un cálculo interno del estudio |

- Pide `nomina.ver` y `reportes.exportar`. No va dentro de «Bajar todo».
- Un periodo abierto se puede bajar, y el archivo dice que todavía puede cambiar.
- **Sin nombres de alumnas.** Los motivos de un bono, de un sueldo y de una decisión sí van: los escribe Gerencia para esto. El motivo de cancelar una clase no va, como en el 4b.
- `luma-pago-coaches-2027-01-01-a-01-15.xlsx`.

### Pruebas

1. **El ejemplo de 5.5,** centavo por centavo, y que la suma de los renglones sea el total en la pantalla, la vista de la coach, la foto y el Excel.
2. **Las seis condiciones,** en el límite: N − 1, N y N + 1. Dos y tres de la misma condición, distintas juntas, empate, para algunas y para todas.
3. **Quién cuenta:** vino, sin marcar, faltó con y sin el ajuste, canceló a tiempo y canceló tarde.
4. **Clase vacía:** sin reservas y con todas faltando, con el ajuste en los dos lados y con una decisión que deja de valer. Con «contar faltas» prendido sigue siendo vacía.
5. **Cancelada:** sola, por día, ya terminada, por horario nuevo, pagada por decisión, y vuelta a abrir y a cancelar: la decisión no revive.
6. **Suplencia:** cambio desde Clases, por horario nuevo, de regreso a su coach, clase extra, corregida después, con la seña quitada y de antes de la migración.
7. **Tarifa a media quincena:** el día de antes, el mismo día y el siguiente, a la hora de Cancún. En un día cerrado que ya tenía tarifa o sueldo se rechaza; una para días cerrados sin nada no sigue al periodo abierto. «Sin tarifa desde…».
8. **Periodos:** meses de 28, 29, 30 y 31 días, semana que cruza de mes y de año, los dos cambios de frecuencia con su periodo corto, coaches con frecuencias distintas, cambiar el arranque sin cierres, y que nunca haya un hueco, un día repetido ni una clase en dos periodos.
9. **Sueldo:** los cuatro casos de 4.3, un aumento a medio periodo, «Sin sueldo desde…», salir y volver, y sueldo de otra frecuencia.
10. **Cerrar:** cada motivo que lo frena, dos a la vez, un total que cambió, una lista corregida mientras se cierra, y **un bono guardado mientras el cierre espera el candado**: el cierre lo ve o se rechaza. También una quincena con una clase cancelada, y un periodo anterior en $0.
11. **La foto no cambia:** editar o borrar falla en la base; cambiar una tarifa, una regla, un ajuste o el nombre de la coach no la mueve.
12. **Diferencias:** a favor, en contra, dos coaches por una clase, una que no estaba en la foto, con y sin tarifa, un reformer sacado después, sin cambio de dinero, corregida de regreso después de dejarla así y después de pasarla, dejada así y vuelta a cambiar, regresada a «Por decidir», y dos personas que la pasan a la vez. Con dos clases a la vez, una dejada así y otra por decidir. Con una corrección a mano en el mismo periodo. Una lista cambiada y regresada en una clase vacía ya decidida: no sale nada. Ninguna combinación paga una clase dos veces.
13. **Permisos:** cada ruta y cada acción sin su permiso; una coach que pide lo de otra; «Ver como» con y sin `nomina.ver`.
14. **No estorba:** pasar lista mientras alguien cierra no espera.

## 13. Lo que dibuja Fable

En los anchos de `DESIGN_RULES.md` §11, con las coaches y el horario reales y cantidades inventadas, dichas como inventadas.

**Gerencia:**

1. **El periodo abierto:** cada coach con su total y lo que falta para cerrar.
2. **Una coach:** sueldo, clases, bonos y ajustes, y el porqué de cada monto. Los casos: dada, no vino nadie, cancelada, suplencia (una y varias), sin marcar, cupo aproximado, sin tarifa.
3. **En una clase:** pagarla o no con su motivo, quitar la seña de suplencia y corregir quién la dio. También dónde se corrige desde Clases.
4. **Bono a mano:** agregar y quitar, con la nota de que ella ve el motivo.
5. **Sueldo de un periodo:** el incompleto que hay que escribir, y cambiar el de uno completo.
6. **Cerrar:** qué lo frena, qué avisa, confirmar, listo, y «cambió mientras lo veías».
7. **Cerrados:** la lista, uno abierto, marcar pagada una y todas, y quitar la seña.
8. **Después de cerrar:** la diferencia y su porqué, pasarla, dejarla así, regresarla, «Sin tarifa» y cuando el periodo ya tiene una corrección; y la corrección a mano, a favor y en contra.
9. **Tarifas y sueldos:** lo de hoy, agregar uno con su fecha, cuántas clases ya dadas cambian, lo que valía antes, quitar uno, y «Sin tarifa desde…» y «Sin sueldo desde…».
10. **Reglas:** la lista, las seis condiciones, para quién, desde cuándo, el ejemplo con las que ya existen, terminar una y borrar una.
11. **Ajustes y la primera vez:** periodo, excepción de una coach, contar faltas, pagar vacías, desde qué día empieza, el aviso de que los ajustes valen para todo lo no cerrado, y el cambio de semana a quincena con lo que deja de contar.
12. **Bajar a Excel.**

**Coach:**

13. **Lo que me toca:** el periodo en curso, uno cerrado, uno pagado, uno sin clases y uno con una corrección en contra; y dónde se abre desde su menú.
14. **Sus avisos en la campana:** periodo cerrado (sin monto) y clase corregida, para quien la pierde y para quien la gana.

**Lo que cambia en lo que ya existe:**

15. El menú y «Más»; el grupo «Pago a coaches» en Permisos; el texto de «Exportar a Excel», que ahora también baja esto; y los destinos del buscador.
16. Todos los estados de la sección 10.

## 14. Dudas para las dueñas

Pasan a la sección 11 de la 2A. **Ninguna frena la spec ni el dibujo:** todo es un ajuste o una cantidad que se escribe.

| Duda | Recomendación (lo que hace el sistema mientras) |
|---|---|
| ¿Cómo les pagan hoy: por clase, sueldo o los dos, y cuánto a cada una? | Se captura al empezar; sin eso no hay cálculo |
| ¿Semana o quincena? ¿Va de lunes a domingo, o del 1 al 15 y del 16 a fin de mes? | Quincena, con esos cortes |
| ¿Una alumna que falta cuenta para el bono de la coach? | No |
| Si no vino nadie, ¿se paga la clase? | Sí, completa y sin bonos de alumnas |
| Si el estudio cancela, ¿pagan algo? ¿Depende de con cuánto tiempo avisaron? | No; Gerencia puede pagarla caso por caso |
| ¿La suplente cobra su tarifa o la de quien faltó? ¿Lleva algo extra? | Su tarifa; el extra es una regla |
| ¿Pagan distinto los días festivos? | No; se puede dar un bono a mano |
| ¿Dan adelantos o préstamos que luego se descuentan? | El sistema no los lleva |
| Si a una coach se le pagó de más, ¿qué hacen? | Gerencia decide si lo resta después o lo deja así. Si se puede descontar, que lo diga su contador |
| ¿Quieren que la coach vea sus montos y el motivo de sus bonos? | Sí, solo los suyos |
| ¿Qué necesita su contador en el Excel? | Lo de la sección 12 |
| ¿Alguna dueña da clases y no cobra? | Se le escribe tarifa de $0 |

## 15. Paquetes

| Paquete | Qué | Depende de | Modelo |
|---|---|---|---|
| **N0** | De quién era cada clase (sección 3). No se ve | Nada; junto con R0 del 4b | Opus high (toca el cambio de coach y el horario) |
| **N1** | Tablas, cálculo, cierre, diferencias y correcciones, en el servidor. Nada los llama todavía | N0 y R0 | Opus high; plan en xhigh (dinero) |
| **N2** | Pantallas de Gerencia, `nomina.ver` y `nomina.editar` con su reparto, y corregir quién dio una clase | N1 y el dibujo aprobado | Opus high |
| **N3** | «Lo que me toca», `nomina.propia` con su reparto, y los avisos | N2 | Opus high |
| **N4** | Excel | N2 y R3 del 4b | Opus high |

- **N0 se puede hacer ya, y N1 no espera al dibujo.**
- **Cada permiso nace con su pantalla,** no antes: todo permiso del catálogo tiene que estar en un grupo que se ve. Los avisos de cerrar y de corregir una clase también esperan a N3, porque llevan a «Lo que me toca».
- Revisión contra la spec: Opus xhigh en N1 y high en lo demás, aparte. Comparar con el dibujo: Fable medium.

## 16. Lecturas de esta spec

Lo que no se preguntó y se resolvió al escribir. Se cambia aquí si el usuario lo ve distinto.

1. «Día u hora» es una sola condición: con «sábado: $40» y «8:00 AM: $30», un sábado a las 8:00 da $40, no $70.
2. «Vinieron N», «por cada alumna» y «se llenó» son condiciones distintas, así que se suman. El ejemplo al armar la regla lo deja ver.
3. Una clase vacía que se paga sí cuenta para «N clases o más»; una cancelada que Gerencia paga, no.
4. La decisión sobre una clase es pagar o no la tarifa, sin escribir otra cantidad.
5. Un periodo cerrado no se vuelve a abrir, ni recién cerrado.
6. Un total menor que cero no se cierra.
7. Los motivos de los bonos salen en el Excel.
8. A las dos coaches se les avisa cuando se corrige quién dio una clase.
9. Gerencia puede corregir quién dio una clase de cualquier fecha.
10. Soporte recibe los tres permisos, por su decisión del 2026-12-22. Cambia lo que decía la parte 2 del diseño.
11. Una clase que quitó un horario nuevo no sale en la lista: nadie contaba con ella.
12. Al cambiar de coach desde Clases no se pregunta si es suplencia: cuenta, y Gerencia lo quita antes de cerrar.
13. Quien sale del equipo ya no ve su último periodo en el panel.
