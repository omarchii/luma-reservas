# Pago a coaches (4c)

Escrita el 2026-12-22 con Opus xhigh, con el usuario. **Aprobada por el usuario el 2026-12-22.** Leída contra `reservas-2` en `2743bfeb` y la spec del 4b en `5e6231fa`.

**Cambio del 2026-12-28, «cómo se pagó»: aprobado por el usuario ese mismo día.** Toca la decisión 7 y las secciones 1, 7, 10, 11, 12, 13, 15 y 16. Lo pidió al ver el dibujo (`ELECCIONES-NOM.md` §5); investigado en las notas 39 y 40.

**Segundo cambio del 2026-12-28, «lo que trajo el dibujo».** El usuario aprobó el dibujo ese día (versión 3, `1798513770-848f`) con lo recomendado en las 33 preguntas (`ELECCIONES-NOM.md` §1 y §2). Aquí queda lo que esta spec no decía o decía distinto; la sección 17 junta qué toca cada cosa. Lo que se ve lo manda el dibujo; las reglas, esta spec.

**El sistema calcula, no paga.** Suma lo que le toca a cada coach y lo deja guardado al cerrar. No mueve dinero, no toca la Caja y no calcula impuestos ni dice qué relación tiene la coach con el estudio. Por eso en pantalla se llama «Pago a coaches» y no «nómina»; en el código sí es `nomina`.

**No se programa ninguna pantalla sin dibujo de Fable aprobado por el usuario** (sección 13: qué ya está aprobado y qué falta).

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
| 7 | «Pagada» es una seña con la fecha. **Se puede anotar además cómo se pagó** (Transferencia, Efectivo u Otro) y una nota, las dos opcionales. **Un mismo pago se puede repartir entre dos formas distintas,** con cuánto fue de cada una, y suman exactamente su total. No hay abonos en días distintos ni saldo pendiente. (Cambiada por el usuario el 2026-12-28; antes: «sin forma de pago».) |
| 8 | Lo abierto se calcula al momento; al cerrar se guarda una foto que ya no cambia. |
| 9 | Una tarifa nueva vale desde el día que se escoja, según la fecha de cada clase. El sueldo solo cambia al empezar un periodo. |
| 10 | El sistema nunca divide un sueldo entre días. Si el periodo no es completo, Gerencia escribe cuánto toca. |
| 11 | La suplente cobra con su propia tarifa. |
| 12 | Se agrega corregir quién dio una clase ya terminada. |
| 13 | Un error ya cerrado (una tarifa mal escrita) se arregla con una corrección a mano, a favor o en contra, ligada a ese periodo y con su motivo. Entra al periodo abierto y la coach la ve. |

### No entra

- Impuestos, recibos y cualquier documento fiscal o laboral. Lo que haga falta lo dice su contador.
- Pagar desde el sistema, o anotar el pago en la Caja.
- Abonos: pagar una parte hoy y otra después, con saldo pendiente. Ningún programa leído lo documenta para pagarle a una persona (nota 39).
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
- **Gerencia puede quitar la seña** en una clase o en varias a la vez («No cuenta como suplencia») mientras el periodo siga abierto, y se puede deshacer. Hace falta porque la semana también se arma cambiando coaches desde Clases. Y cuando una coach se va, sus clases con alumnas se pasan a mano a otra: un horario nuevo no las toca. Por eso, al cerrar se dicen cuántas suplencias hay.

Nada se ve. Es N0 (sección 15) y conviene unirlo con R0 del 4b: lo que no se guarda ese día se pierde.

## 4. Lo que gana una coach

**Total** = sueldo + clases + bonos por regla + bonos a mano ± ajustes de periodos cerrados.

Todo en centavos enteros. No hay divisiones ni porcentajes, así que nada se redondea.

### 4.1 Tarifa y sueldo

- Cada coach tiene **tarifa por clase, sueldo fijo o los dos**.
- **La tarifa** lleva «desde qué día». Cada clase usa la que valía en su `local_date`.
- **El sueldo** lleva desde qué periodo y si es por semana o por quincena. Tiene que ser igual al periodo de la coach. Si cambia el periodo, el sueldo viejo no se convierte: Gerencia escribe el nuevo. **Ese vale desde el primer periodo de la frecuencia nueva que la coach tenga sin cerrar y en el que lleve sueldo, también si es corto,** sin escoger fecha y aunque se escriba cuando ese periodo ya empezó o ya terminó. Casi siempre es el primero del cambio; si estuvo fuera del equipo, es el de su regreso. Mientras falte, ese periodo no se cierra (sección 7); se escribe, o se le pone «Sin sueldo desde…».
- **En cada periodo vale el último sueldo de su misma frecuencia,** escrito desde que esa frecuencia empezó para ella. Uno de la otra frecuencia no cuenta ni lo tapa, aunque empiece el mismo día o después; uno de una vez anterior en que tuvo esa frecuencia, tampoco. «Sin sueldo desde…» vale para las dos. Si dos empiezan el mismo día, vale lo último que se escribió.
- **Mientras falte escribir el de la frecuencia nueva, cuenta como que tiene sueldo:** sale «Falta su sueldo», no «Sin tarifa», y una tarifa nueva sale de entrada desde hoy. Si no, se le pagarían las dos cosas.
- **La tarifa no puede cambiar un día ya cerrado para esa coach** (4.2). Sí se puede escribir una para días cerrados en los que no tenía tarifa ni sueldo: así se le paga una clase que se le anotó después. **Esa termina con el último de esos días** y no sigue sola a los abiertos. En los días abiertos empieza cuando sea, aunque ya pasaron, y la pantalla dice cuántas clases ya dadas cambian. De entrada sale puesto hoy. **A quien no tiene ninguna le sale el primer día que tiene sin cerrar** (usuario, 2026-12-28): si no, las clases que ya dio se quedarían «Sin tarifa». Es el primero ya pasado en que no tuvo tarifa ni sueldo; si no hay, hoy. Antes de «Empezar» (4.2), es el día de inicio puesto en esa pantalla. El día siempre se puede cambiar.
- **El sueldo** solo empieza en un periodo abierto. Se termina con «Sin sueldo desde…», también al empezar un periodo. La tarifa, con «Sin tarifa desde…», cualquier día abierto. **Si ya hay otra cantidad escrita para después, sigue valiendo desde su día,** y se dice cuál es (usuario, 2026-12-29).
- **No se edita: se agrega otra** con su fecha. Una que todavía no entra en ningún cierre se puede quitar.
- **Con sueldo y sin tarifa,** sus clases salen en la lista sin monto. Sí ganan bonos.
- **Sin ninguno de los dos,** sale «Sin tarifa» y el periodo no se cierra si tiene alguna clase en él, también cancelada; sin clases no frena. El $0 nunca se pone solo: si una coach no cobra por clase, Gerencia escribe $0.

### 4.2 Periodos

| Cada | Va |
|---|---|
| Semana | De lunes a domingo |
| Quincena | Del 1 al 15, y del 16 al último día del mes |

- **Empieza a contar** el día que Gerencia escoja la primera vez. De entrada, por quincena y desde que empezó la que va en curso; por semana, desde su lunes. «Empezar» no pide tarifas: a quien le falte sale «Sin tarifa», y eso frena el cierre. Antes de ese día no hay periodos. **Mientras no haya ningún cierre,** el día de inicio, la frecuencia y las excepciones se cambian sin más, también desde el primer día. Lo ya escrito no se pierde: **el sueldo que empezaba con el primer periodo se mueve con el inicio,** para atrás o para adelante, y los demás conservan su periodo (usuario, 2026-12-28); cada sueldo sigue contando solo en su frecuencia; lo escrito para un periodo vale solo si sigue habiendo uno con esas mismas fechas; y un bono cae en el periodo que tenga su día (5.4). La tarifa no se mueve: empieza el día que alguien escogió. De las reglas, solo se mueve «Dio N clases o más», si empezaba con el primer periodo (usuario, 2026-12-29); las que se pagan por clase, no. **No deja mover el inicio a un día que deje fuera un bono ya escrito:** dice cuál es, para quitarlo y escribirlo en un día que sí cuente (usuario, 2026-12-28).
- Los periodos de una coach van **uno tras otro, sin huecos ni días repetidos**.
- **Después, cambiar de semana a quincena, o al revés,** vale desde el día siguiente al fin del periodo en curso. Si ese día no es inicio natural del nuevo, sale un **periodo corto** hasta el siguiente corte. Ejemplo: la semana acaba el domingo 10; el corto va del 11 al 15 y la quincena normal empieza el 16. El corto ya es de la frecuencia nueva.
- **La excepción de una coach empieza igual:** al acabar su periodo en curso, con su corto si hace falta. Regresarla al de todas cuando ya empezó es otro cambio, con la misma regla.
- **Mientras no llegue su primer día, un cambio o una excepción se puede quitar,** y todo sigue como iba. **Los sueldos que ya se escribieron para la frecuencia nueva se quitan junto** (usuario, 2026-12-28), en la misma transacción, con lo escrito para su periodo corto, si lo hubiera (4.3: antes de que empiece no se escribe): vuelve a valer el de antes. Si los hay, la pantalla lo dice primero, con cada coach y su cantidad. Se quitan solo los de las coaches que, sin ese cambio, ya no van a tener esa frecuencia: con un cambio de todas y una excepción a la vez, quitar uno no toca a quien sigue igual por el otro. Un aumento programado en la frecuencia de antes sigue, y también una regla o un «Sin sueldo desde…» puestos desde ese día; ese último, la pantalla también lo dice, con la coach.
- **Al cambiarla,** la pantalla dice qué sueldos hay que escribir de nuevo y qué reglas de «N clases o más» dejan de contar.
- **Un día está cerrado para una coach** si ya se cerró el periodo que a ella le tocaba ese día, haya tenido algo o no. A cada coach le toca un solo periodo cada día, así que una clase nunca cuenta en dos.
- **Periodo de una coach distinta:** su periodo se cierra aparte del de las demás. Si llega a tener las mismas fechas y la misma frecuencia, es el mismo y se cierra junto.

### 4.3 El sueldo de un periodo incompleto

Gerencia escribe cuánto toca (puede ser completo) y, sin eso, el periodo no se cierra. Pasa cuando:

1. el periodo es corto: el primero de todos, o uno de cambio;
2. no tenía sueldo y se le puso con el periodo ya empezado, menos en el primero de todos. Un aumento no cuenta, y escribir tarde el de la frecuencia nueva tampoco: ya tenía uno;
3. salió del equipo durante el periodo, aunque ya haya vuelto;
4. vuelve a tener sueldo después de un periodo sin él.

**En el periodo corto de un cambio van dos pasos:** primero el sueldo nuevo, que sigue para adelante, y después cuánto toca en ese corto. También en el de una coach que regresa cuando ya cambió la frecuencia.

**Lo escrito a mano para un periodo guarda sobre qué se escribió:** el sueldo y los días que estuvo fuera del equipo en ese periodo. Si antes de cerrar cambia uno de los dos, la cantidad se queda a la vista, no se usa y el periodo no se cierra hasta confirmarla o cambiarla (usuario, 2026-12-29). Si todo vuelve a como estaba, vale otra vez sola. Un cambio que no mueve ninguno de los dos no la marca. **Quitar un sueldo, o poner «Sin sueldo desde…», no la borra** (usuario, 2026-12-29): mientras no lleve sueldo no se usa, y si vuelve a llevarlo, vale esta misma regla.

Desde el periodo que sigue a su salida ya no lleva sueldo. La salida y el regreso se guardan aparte (`nomina_salida`): devolverla al equipo borra `removed_at` y se perdería. En un periodo completo, Gerencia también puede cambiar el sueldo de ese periodo, con su motivo, que la coach ve. Lo de un periodo incompleto se escribe sin motivo. **Las dos cosas, solo cuando ese periodo ya empezó** (así está en el dibujo aprobado el 2026-12-29); el sueldo nuevo sí se puede escribir desde antes.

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
- **La decisión de Gerencia** sobre una clase vacía o cancelada es pagar o no pagar la tarifa, con su motivo, que la coach ve en esa clase. Pagar una vacía la deja como el segundo renglón; no pagarla, como el tercero. Otra cantidad se da con un bono a mano. Con sueldo y sin tarifa, en una vacía se decide si cuenta o no, porque de eso dependen sus bonos; en una cancelada no hay nada que decidir.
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
- Al armar una regla, la pantalla enseña **un ejemplo que se mueve:** una clase inventada, con la regla nueva y las que ya existen, donde Gerencia sube y baja cuántas vinieron, de 0 a los lugares de la clase. «Un sábado con 5 alumnas: $120 de bonos». Dice cuál no se suma. El de «Dio N clases o más» usa las clases que lleva cada coach en el periodo en curso. **Sale de `reglas.ts`, el mismo cálculo del pago,** y no guarda nada.

### 5.3 Desde cuándo vale una regla

- Las que se pagan por clase valen desde el día que se escoja; «Dio N clases o más», desde que empieza un periodo y hasta que termina otro. Ninguna puede empezar en un día ya cerrado para alguna de sus coaches.
- **Cambiar una regla** es terminar la de antes y empezar otra con la fecha nueva. **Quitarla** es ponerle último día, nunca antes del último día cerrado. Los días cerrados no cambian. Una que todavía no entra en ningún cierre se puede borrar.
- **«Dio N clases o más» se termina de dos formas:** «este periodo es el último» (de entrada) o «en este periodo ya no cuenta», que la deja hasta el anterior y dice quién ya la había ganado. Si empezó en este mismo periodo, lo segundo es borrarla.
- **Una regla paga más de $0.** La tarifa sí puede ser de $0.
- En un periodo corto, «Dio N clases o más» cuenta solo los días de ese periodo.

### 5.4 Bonos a mano

- Coach, cantidad mayor a cero y motivo (1 a 140 letras). Un doble toque guarda uno solo (clave única por envío). Van a un periodo abierto y se pueden quitar mientras siga abierto; antes, pregunta. Guardan un día: hoy o, si ese periodo ya terminó, el último.
- **La coach ve el motivo, y sale en el Excel.** El campo lo dice al escribirlo.

### 5.5 Un ejemplo completo

Cantidades inventadas. Cami, del 1 al 15 de enero de 2027. Tarifa de $250, y de $270 desde el sábado 9. Reglas: 4 o más, $50; 5 o más, $80; sábado, $40; cubrió, $60; 4 clases o más en la quincena, $200.

| Clase | Qué pasó | Tarifa | Bonos | Suma |
|---|---|---|---|---|
| mar 5, 8:00 AM | Vinieron 4 | $250 | $50 | $300 |
| sáb 9, 8:00 AM | Vinieron 5 | $270 | $80 + $40 | $390 |
| mar 12, 9:00 AM | No vino nadie | $270 | — | $270 |
| mar 12, 10:00 AM | La canceló el estudio | $0 | — | $0 |
| mié 13, 6:00 PM | Cubrió a Renata, vinieron 3 | $270 | $60 | $330 |
| | 4 clases en la quincena | | $200 | $200 |
| | Bono a mano, «porque sí» | | $100 | $100 |
| **Total** | | | | **$1,590** |

Este ejemplo es también una prueba.

## 6. Corregir quién dio una clase

- **Pide** `nomina.editar`. Sirve en una clase `programada` que ya terminó, de cualquier fecha. Antes de que termine se usa el cambio de siempre.
- **Cambia `class_session.coach_id`,** no una copia para el pago: así Clases, Reportes y lo que ve la alumna dicen lo mismo. `coach_titular_id` no se toca.
- **Se escoge** cualquier ficha de instructora, también una que ya no está en el equipo. Una suplente de fuera necesita su ficha en Equipo; puede quedar oculta de la página.
- **A las alumnas no se les avisa.** A las dos coaches sí, en la campana: qué clase es y si quedó a su nombre o ya no. **No dice a quién pasó ni de quién era.** Queda en la bitácora.
- **Con el periodo ya cerrado también se puede:** la foto no cambia y sale como diferencia (sección 8). Si los periodos de las dos están cerrados, salen dos diferencias, una por coach.
- **Lo de salud de esa clase** lo gana quien la dio y lo pierde la otra, con la regla de siempre (`acceso`: de los últimos días).
- Bloquea la clase como los demás cambios (`lockClass`).

## 7. Cerrar

**Se cierra un periodo completo,** con todas las coaches que lo tienen. En la foto entran las que tengan clases, sueldo, bonos o ajustes en esos días, aunque ya no estén en el equipo. Si antes quedó sin cerrar un periodo de esas coaches en el que nadie tuvo nada, de la frecuencia que sea, se cierra con este, en $0.

**No deja cerrar:**

1. si el último día no ha terminado, o alguna clase `programada` todavía no tiene `closed_at` (las canceladas casi nunca lo tienen y no se les pide);
2. si alguna de sus coaches tiene un periodo anterior abierto con algo que pagar;
3. si hay una coach «Sin tarifa»;
4. si falta escribir el sueldo de un periodo incompleto, si lo escrito a mano está por confirmar (4.3), o si su sueldo es de otra frecuencia;
5. si el total de una coach queda en menos de cero. La diferencia que lo causa se regresa a «Por decidir», y una corrección a mano se baja a lo que quepa, o se quita si no cabe nada. La pantalla dice cuánto falta y que se escribe en otro periodo; **el sistema no lo recuerda.**

**Avisa y deja cerrar:** listas sin marcar, clases vacías, canceladas, suplencias, cupo aproximado y diferencias por decidir.

**Al confirmar:**

- Se manda el total que se estaba viendo. Si ya no coincide, no se cierra: se enseña qué coaches cambiaron, antes y ahora, y el total nuevo. Ahí mismo se cierra con ese total, que se vuelve a comprobar, o se deja para revisarlo.
- En una sola transacción, con un candado propio y leyendo todo en un mismo instante (`repeatable read`), se vuelve a calcular y se guarda la foto. Dos personas a la vez cierran una sola vez. **La segunda no ve un error:** ve quién lo cerró, a qué hora y con cuánto y, si el total es otro, también el que ella veía. Dice el nombre de quien haya sido.
- **El candado va antes de que se congele la lectura.** En `repeatable read`, la primera consulta la congela, y `select pg_advisory_xact_lock(…)`, que es como el repo toma los suyos, ya es una consulta: mientras espera, no vería un bono recién guardado. Aquí se toma con `LOCK TABLE` como primera instrucción, o fuera de la transacción. El plan escoge y lo prueba.
- **La foto trae todo para explicarse sola:** nombre de la coach, cada renglón con su fecha, hora, cuántas vinieron, lugares, tarifa, regla y motivo; y, del periodo, todas las reglas que valían y los dos ajustes (contar faltas, pagar vacías) como estaban.
- **La base no deja cambiarla ni borrarla,** con disparadores como los de la 0030. «Pagada» y cómo se pagó van en una tabla aparte (`nomina_pago`), así que de la foto no cambia nada.
- Va a la bitácora, y a cada coach con cuenta le llega un aviso a la campana, **sin el monto**.

**No se vuelve a abrir.** Si faltó o sobró algo, está la sección 8.

**Los dos ajustes** (contar faltas y pagar vacías) valen para todo lo que no esté cerrado, también para clases ya dadas. **Antes de cambiar uno,** la pantalla lo dice y enseña cada periodo sin cerrar con su total de hoy y el que quedaría. «Deshacer» lo regresa a como estaba.

### Pagada

En un periodo cerrado, Gerencia marca a una coach o a todas con la fecha (hoy por omisión, nunca una futura; hacia atrás, cualquier día). Un total de $0 no se marca. **No mueve dinero ni toca la Caja:** si el efectivo salió del cajón, se anota allá como salida. La pantalla no lo recuerda (usuario, 2026-12-28).

**Cómo se pagó** (usuario, 2026-12-28). Todo es opcional: se puede marcar solo con la fecha.

- **La forma** es de una lista fija: Transferencia, Efectivo u Otro. Con una sola, no se escribe cantidad: es el total.
- **Repartido:** un mismo pago, en una misma fecha, entre **dos formas distintas**, con cuánto fue de cada una. Las dos son mayores a cero y **suman exactamente el total** de la coach en ese periodo. Se escribe una y la otra se llena sola con lo que falta. El servidor lo vuelve a comprobar; si no cuadra, no se guarda. Ejemplo: de $1,590, Transferencia $1,000 y Efectivo $590.
- **La nota** es una para todo el pago (1 a 140 letras, sin contar espacios a los lados; vacía es sin nota). Sirve con forma o sin ella. **La coach la ve y sale en el Excel,** y el campo lo dice al escribirla. Si la coach no tiene cuenta, dice solo que sale en el Excel.

**Marcar todas:** una sola fecha, y **cada coach con su propia forma.** Entran las que faltan de marcar y tienen un total mayor a cero. Se guardan solo las que estaban en la lista que se veía, todas o ninguna. **En esa lista va solo la forma,** opcional: el reparto y la nota se anotan después, al corregir a esa coach (usuario, 2026-12-28).

**Corregir:** la fecha, la forma, el reparto y la nota se cambian sin quitar «Pagada». No lleva «Deshacer»: se corrige otra vez. Marcar sí lo lleva, y es lo mismo que quitar.

**Quitar «Pagada»** borra junto la fecha, la forma, el reparto y la nota. Si se vuelve a marcar, empieza vacía.

**Dos personas a la vez:** marcar a una, marcar todas, corregir y quitar mandan lo que se estaba viendo. Si ya no coincide, no se guarda nada y se enseña lo nuevo. **Un doble toque** guarda una sola vez, deja un solo renglón en la bitácora y sale como guardado, no como «cambió» (clave única por envío, como en 5.4).

**Bitácora:** marcar, corregir y quitar dejan cada una su renglón, uno por coach también al marcar todas. Marcar dice lo que se anotó; corregir, cómo estaba y cómo quedó; quitar, lo que decía. Con la coach, el periodo, la fecha, cada forma con su cantidad y la nota. Se escribe en la misma transacción. Quién la marcó o la corrigió se ve en el periodo; quién la quitó y lo que decía queda solo en la bitácora de la base, que hoy no se enseña en ninguna pantalla.

El total de la foto no cambia nunca, así que un reparto que cuadró sigue cuadrando. Lo que Gerencia decida pasar después (sección 8) entra al periodo abierto; lo ya pagado no se toca.

## 8. Lo que cambia después de cerrar

### 8.1 La diferencia que encuentra el sistema

Sale por corregir una lista o corregir quién dio la clase.

- **Cómo se encuentra:** se vuelve a calcular el periodo cerrado con las listas y las coaches de hoy, y con las tarifas, los lugares, las reglas, las decisiones y los dos ajustes de la foto. En una clase que no estaba en la foto de esa coach valen las decisiones de hoy (`nomina_clase`). **Se cuenta aparte cada clase y cada bono de periodo:** lo que falta = lo recalculado − (lo de la foto + lo que ya se pasó). **Se compara el contenido, no la hora en que cambió:** una corrección que se guardó mientras alguien cerraba también aparece.
- **Una clase que no estaba en la foto de esa coach** (la suplente que nadie anotó) usa su tarifa de ese día. Si no tiene tarifa ni sueldo, la diferencia sale «Sin tarifa» y no se pasa hasta escribirla. Antes de pasarla se puede quitar la seña de suplencia y, si no vino nadie, no pagarla.
- **«No pagarla» sale solo en una clase vacía que no estaba en la foto de esa coach.** Si ya estaba, su diferencia se pasa, se deja así o se arregla con una corrección a mano. Pide motivo. Es la decisión de 4.4 y se guarda igual (`nomina_clase`): la clase queda en $0, sin bonos, y no cuenta para «N clases o más». Sale en «Ya decididas» con quién, cuándo y el motivo, y se puede regresar siempre: se quita la decisión y la diferencia vuelve a salir. **Solo vale para esa clase:** si a esa coach le falta o le sobra algo más en ese periodo, eso sigue por decidir. **La coach la ve** (usuario, 2026-12-28): en «De periodos cerrados» de su periodo abierto más antiguo, en $0, con la clase y el motivo. Es el único renglón de $0 que sale ahí, y no suma nada.
- **Solo cuenta en el periodo que a ella le tocaba ese día.** Si ese periodo sigue abierto, no hay diferencia: la clase entra ahí y ya.
- **Se enseña y se decide** por coach y periodo: cuánto, con cada clase o bono que lo causa en su renglón. Si el dinero no cambia, no sale nada; tampoco si sus clases se compensan y suma $0. **Salvo dos casos, en que sí sale aunque sume $0:** falta una tarifa, o una de esas clases está vacía y se puede no pagar (usuario, 2026-12-29).
- **Gerencia escoge:** «Pasar al periodo abierto» crea un ajuste en el periodo abierto más antiguo de esa coach, aunque ya no esté en el equipo, y puede ser negativo; «Dejarlo así» no mueve dinero. **Ninguna de las dos pregunta antes,** salvo pasarla a un periodo que ya tiene una corrección (8.2). Van a «Ya decididas», con quién y cuándo, y se deshacen en el momento o se regresan después.
- **Lo dejado así solo tapa esa clase o ese bono, hasta esa cantidad.** Si la diferencia crece, sale lo que se pasa; si cambia de signo, sale completa; si la clase se corrige de regreso, no sale nada. Ejemplo: Cami tiene $250 en la foto, la clase pasa a José y se deja así (−$250). Si vuelve a ser de Cami, no se le debe nada: ya tiene sus $250. Y si en otra clase suya se corrige la lista, esos +$50 salen solos.
- **Si ya se había pasado,** al corregir de regreso sale al revés, porque ese ajuste sí movió dinero.
- **Al pasarla se vuelve a calcular con el candado puesto,** y si ya no es la que se veía, no se pasa. Así dos personas no pasan la misma dos veces.
- **Lo que la coach lee de una diferencia que se pasó** dice qué cambió en su pago, sin decir quién dio la clase ni a quién pasó: «La clase del lunes 22, 9:00 AM ya no está a tu nombre» (usuario, 2026-12-28; cambia el texto del dibujo). Igual en el Excel. El nombre lo ve Gerencia, en la diferencia.
- **Lo decidido se puede regresar** a «Por decidir»: lo pasado, mientras el periodo que lo recibió siga abierto; lo dejado así, siempre.
- **No frena el cierre siguiente,** pero se avisa.
- No tiene tope de antigüedad.

### 8.2 La corrección a mano

Para lo que el sistema no puede ver: una tarifa, un sueldo o una regla mal escritos.

- **Se escoge** la coach y el periodo cerrado, cuánto se suma o se resta, y el motivo (1 a 140 letras). Entra al periodo abierto como «Corrección del 1 al 15 de enero».
- **La coach la ve,** con su motivo, y sale en el Excel.
- **Si deja el total del periodo abierto en menos de cero, lo avisa antes de guardar.** Se puede guardar: ese total todavía cambia, y lo que frena es el cierre (sección 7).
- **Con una diferencia en el mismo periodo, cada una enseña la otra antes de guardar,** para no arreglar lo mismo dos veces. La diferencia usa la tarifa de la foto, también si estaba mal: con $2,700 en vez de $270 ya corregidos, quitarle una clase saldría en −$2,700 y no en −$270. Por eso, si el periodo tiene una corrección, «Pasar» lo avisa y ofrece dejarla así y escribir la corrección correcta.
- Se puede quitar mientras el periodo que la recibió siga abierto; antes, pregunta. Un doble toque guarda una sola.
- Nada se resta solo: siempre lo escribe una persona.

## 9. Permisos

| Clave | Nombre | Qué dice | De entrada |
|---|---|---|---|
| `nomina.ver` | Ver el pago a coaches | Cuánto le toca a cada coach, en lo abierto y lo cerrado. | Gerencia |
| `nomina.editar` | Cambiar el pago a coaches | Tarifas, sueldos, bonos y reglas; corregir quién dio una clase, cerrar y marcar pagada. | Gerencia |
| `nomina.propia` | Ver lo que le toca | Sus clases, sus bonos y su total. Solo lo suyo. | Coach |

- `nomina.editar` pide también `nomina.ver`. **En Permisos van amarrados:** al prender «Cambiar» se prende «Ver», al apagar «Ver» se apaga «Cambiar», y la pantalla lo dice. El servidor guarda los dos en la misma transacción, cada uno con su renglón en la bitácora. Igual en la página de un puesto.
- **«Ver lo que le toca» solo sale en la cuenta de quien tiene ligada una ficha de instructora.** En las demás se esconde, sin explicarlo. Una ficha de fundadora no cuenta. Esconderlo no lo apaga: sin esa ficha no abre nada, y al ligarla sale como estaba. En la página de un puesto y en «Al empezar va a poder» sale siempre: un puesto no es una persona. Cuántos permisos tiene y cuántos cambió se cuentan solo con los que se ven.
- **Recepción** no recibe ninguno.
- **Soporte:** su regla está en los documentos internos del proyecto.
- **`nomina.propia` sale de la ficha de instructora ligada a la cuenta.** `coachIdDe` no sirve sola: también da una de fundadora, y la usan otras partes. Aquí va una consulta propia que pide `kind = 'instructora'`. La consulta siempre filtra por esa ficha en el servidor; la dirección no acepta la de otra. Sin ficha ligada, no sale en el menú. **Una coach que sale del equipo** pierde su cuenta ligada y ya no ve su último periodo aquí: Gerencia se lo dice o le pasa su total.
- **«Ver como»:** lo que le toca a una coach solo sale si la cuenta real tiene `nomina.ver`, igual que salud. Si no, quien maneja cuentas vería sueldos sin tener el permiso. No deja cambiar nada, como siempre.
- **Cuentas que ya existen:** un lote propio de `repartirPermisosNuevos` para los dos de Gerencia y otro para `nomina.propia`, que nace después (sección 15).
- **En Permisos** forman un grupo nuevo, «Pago a coaches», después de Reportes. En celular, los grupos se abren uno a la vez. Así están ya dentro de la hoja de una persona, y **sus dos pestañas, «Su cuenta» y «Permisos», se quedan** (usuario, 2026-12-28): «Pago a coaches» entra como un grupo más.
- **Bitácora:** entidad `nomina`, en `null` en `PERMISO_DE_ENTIDAD`: el dinero no sale en «Lo último». Todo lo que se quita, se baja, se deshace o se regresa deja su renglón con lo que decía. Quién cerró, decidió o marcó se ve en el propio periodo.

## 10. Pantallas

- **Gerencia:** `/panel/pago-coaches`, con el periodo abierto. De ahí, una coach, los periodos cerrados, tarifas y sueldos, reglas, y los ajustes (periodo, contar faltas, pagar vacías). «Regla nueva» y «Corrección a mano» son páginas, no hojas.
- **«Falta pagar»,** arriba en el periodo abierto: lo cerrado sin marcar, un renglón por coach. Con dos o más periodos, un renglón por periodo. Sin nada que pagar, no sale.
- **Coach:** `/panel/lo-que-me-toca`. El periodo en curso «hasta hoy», y sus cerrados con «Pagada el…», cuánto fue de cada forma y la nota, si se anotaron. Escoge entre sus últimos 6 periodos, contando los que siguen abiertos. Un aviso de la campana abre el periodo del que habla, aunque ya no esté entre esos 6.
- **La coach ve** cada clase con su monto y cuántas vinieron, sus bonos con regla o motivo, su sueldo y sus ajustes. **Ve el motivo** de un bono a mano, de un sueldo cambiado, de una clase que se decidió pagar o no y de una corrección; el campo lo avisa al escribirlo, y no lo promete si ella no puede verlo (sin cuenta ligada, sin `nomina.propia` o fuera del equipo). **No ve** lo de otras coaches (en una suplencia, sí a quién cubrió), nombres de alumnas, diferencias por decidir, reglas que no ganó ni quién marcó su pago.
- Un periodo en curso puede bajar o subir, y dice que todavía no está cerrado.
- **Menú:** en Gerencia va después de Caja y Reportes; en celular, dentro de «Más». En el de la coach, «Lo que me toca» es una parte más; en la barra del celular dice «Me toca».
- **El buscador del panel** suma «Pago a coaches», «Periodos cerrados», «Tarifas y sueldos» y «Reglas de bono» para Gerencia, y «Lo que me toca» para la coach. Los ajustes del pago no entran.

**Estados:** sin configurar, periodo sin clases, en curso, listo para cerrar, con cosas que faltan, cerrado, con unas pagadas y otras no, pagado (sin forma, con una, repartido y con nota), con diferencias, no se pudo cargar, no se pudo cerrar porque cambió, otra persona ya lo cerró, dos periodos abiertos a la vez, no se pudo guardar «Pagada» porque cambió, sin permiso y «Ver como».

## 11. El servidor

**Tablas nuevas:**

| Tabla | Qué guarda |
|---|---|
| `nomina_frecuencia` | Semana o quincena, desde qué día, y la coach si es excepción. Una que todavía no empieza se puede borrar |
| `nomina_tarifa`, `nomina_sueldo` | Coach, cantidad y desde cuándo; el sueldo, además, si es por semana o por quincena |
| `nomina_sueldo_periodo` | El sueldo escrito a mano para un periodo, con su motivo; en uno incompleto va vacío |
| `nomina_regla` | Condición, sus datos, cantidad, para quién, desde y hasta |
| `nomina_bono`, `nomina_correccion` | Bono a mano; corrección de un periodo cerrado, con signo |
| `nomina_salida` | Cuándo salió una coach del equipo y cuándo volvió |
| `nomina_clase` | Lo que Gerencia decidió de una clase: pagar o no, con su motivo, quién y cuándo, y si no cuenta como suplencia; con la coach y el estado que tenía, y si ya se anuló. También la de una clase que se le anotó a una coach en un periodo ya cerrado |
| `nomina_cierre`, `nomina_cierre_coach`, `nomina_cierre_renglon` | La foto |
| `nomina_pago` | «Pagada»: una fila por coach y periodo cerrado, con la fecha, cómo se pagó, la nota, y quién y cuándo la marcó y la corrigió. Quitar «Pagada» borra la fila; lo que decía queda en la bitácora |
| `nomina_diferencia` | Cada diferencia decidida: cuánto, su detalle, si pasó, se dejó así o no se paga la clase (en $0), a qué periodo, y quién y cuándo. Regresarla borra la fila; lo que decía queda en la bitácora |

- Los dos ajustes y el día de inicio van en `setting`, en una fila propia (`reglasNomina`), como `reglasDinero`.
- **La base cuida** que una coach no tenga dos cierres del mismo día, que la condición de una regla sea de la lista, traiga solo sus datos y pague más de $0, y que una tarifa no baje de $0. **«No pagarla» en un periodo cerrado:** la decisión vive solo en `nomina_clase`, y de ahí sale la cuenta. `nomina_diferencia` guarda un renglón de $0 ligado a ella, que solo dice en qué periodo lo ve la coach. Si la decisión se regresa o se anula, ese renglón ya no sale en lo abierto; si ese periodo ya se cerró, su foto no cambia.
- **`nomina_pago`, por dentro.** Tres cantidades en centavos que pueden ir vacías: `transferencia_cents`, `efectivo_cents` y `otro_cents`. Las tres vacías es «no se anotó»; una llena es una sola forma; dos, repartido. La base cuida, sin depender de la pantalla:
  - una sola fila por coach y periodo cerrado, y esa liga nunca va vacía;
  - cada cantidad llena es mayor a cero, y son dos como mucho;
  - si hay alguna, suman el total. Las vacías cuentan como 0 en la suma (`coalesce`): sin eso, Postgres da por buena una cuenta con algo vacío;
  - la fila lleva copiado ese total, nunca vacío, atado al de la foto con una llave compuesta (liga y total), para que no pueda ser otro. `nomina_cierre_coach` necesita `unique()` en esas dos columnas, como restricción y no como índice aparte: la llave la pide ya creada. Sería la primera llave compuesta del repo; el plan prueba la migración en un Postgres real;
  - el total es mayor a cero, y la nota, de 1 a 140 letras o vacía.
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
| Resumen | Coach, clases, suplencias, sueldo, por clases, bonos por regla, bonos a mano, ajustes, total, pagada el, transferencia, efectivo, otro, nota del pago |
| Detalle | Coach, fecha, hora, concepto, vinieron, lugares, detalle, monto |
| Notas | Periodo, si está abierto o quién lo cerró y cuándo, los dos ajustes, y que es un cálculo interno del estudio |

- Pide `nomina.ver` y `reportes.exportar`. No va dentro de «Bajar todo».
- Un periodo abierto se puede bajar, y el archivo dice que todavía puede cambiar.
- **Cómo se pagó:** cada forma en su columna, con su cantidad, para que se puedan sumar. Con una sola forma, esa lleva el total. Si no se anotó, las tres van vacías, no en $0. En un periodo abierto van vacías, igual que «pagada el».
- **Sin nombres de alumnas.** Los motivos de un bono, de un sueldo, de una decisión y de una corrección, y la nota del pago, sí van: los escribe Gerencia para esto. El motivo de cancelar una clase no va, como en el 4b.
- **Una clase vacía de un periodo cerrado que se decidió no pagar** sale en «Detalle» del periodo que la recibe, en $0 y con su motivo.
- **El permiso «Exportar a Excel» cambia su texto** cuando esto se pueda bajar (N4): «Baja a su aparato los reportes, los datos de las alumnas (con su teléfono y su correo) y el pago a coaches, si puede verlo.»
- `luma-pago-coaches-2027-01-01-a-01-15.xlsx`.

### Pruebas

1. **El ejemplo de 5.5,** centavo por centavo, y que la suma de los renglones sea el total en la pantalla, la vista de la coach, la foto y el Excel.
2. **Las seis condiciones,** en el límite: N − 1, N y N + 1. Dos y tres de la misma condición, distintas juntas, empate, para algunas y para todas.
3. **Quién cuenta:** vino, sin marcar, faltó con y sin el ajuste, canceló a tiempo y canceló tarde.
4. **Clase vacía:** sin reservas y con todas faltando, con el ajuste en los dos lados y con una decisión que deja de valer. Con «contar faltas» prendido sigue siendo vacía.
5. **Cancelada:** sola, por día, ya terminada, por horario nuevo, pagada por decisión, y vuelta a abrir y a cancelar: la decisión no revive.
6. **Suplencia:** cambio desde Clases, por horario nuevo, de regreso a su coach, clase extra, corregida después, con la seña quitada y de antes de la migración.
7. **Tarifa a media quincena:** el día de antes, el mismo día y el siguiente, a la hora de Cancún. En un día cerrado que ya tenía tarifa o sueldo se rechaza; una para días cerrados sin nada no sigue al periodo abierto. «Sin tarifa desde…».
8. **Periodos:** meses de 28, 29, 30 y 31 días, semana que cruza de mes y de año, los dos cambios de frecuencia con su periodo corto, coaches con frecuencias distintas, cambiar el arranque sin cierres con sueldos ya escritos, y con un bono de antes del inicio nuevo (se rechaza), mover el inicio para atrás y para adelante con sueldo y tarifa (se mueven el sueldo y la regla de «N clases o más» del primer periodo; la tarifa y las demás reglas, no), quitar un cambio y una excepción antes de su primer día (y que ese día ya no se pueda), una excepción que empieza con un corto y otra que termina, y que nunca haya un hueco, un día repetido ni una clase en dos periodos.
9. **Sueldo:** los cuatro casos de 4.3, un aumento a medio periodo, «Sin sueldo desde…», salir y volver, y sueldo de otra frecuencia: el nuevo escrito antes, durante y después de su primer periodo vale desde el mismo día y no pide otro paso; en un corto, los dos pasos. Quitar el cambio quita también esos sueldos, deja el de antes y no toca el de quien sigue en esa frecuencia por una excepción o por el cambio de todas. Un aumento y un sueldo de la frecuencia nueva que empiezan el mismo día; una coach que sale, cambia la frecuencia y regresa: su periodo se puede cerrar. Volver a una frecuencia que ya tuvo pide el sueldo otra vez. Una tarifa escrita mientras falta el sueldo nuevo sale desde hoy. Quitar un cambio con un «Sin sueldo desde…» puesto desde ese día: se queda. La primera tarifa de quien no tiene nada sale desde lo no cerrado, también si tuvo una solo para días cerrados; la de quien ya tiene tarifa o sueldo, desde hoy.
10. **Cerrar:** cada motivo que lo frena, dos a la vez (la segunda ve quién lo cerró, sea quien sea), un total que cambió y cerrarlo ahí con el nuevo, una lista corregida mientras se cierra, y **un bono guardado mientras el cierre espera el candado**: el cierre lo ve o se rechaza. También una quincena con una clase cancelada, y un periodo anterior en $0.
11. **La foto no cambia:** editar o borrar falla en la base; cambiar una tarifa, una regla, un ajuste o el nombre de la coach no la mueve.
12. **Diferencias:** a favor, en contra, dos coaches por una clase, una que no estaba en la foto, con y sin tarifa, un reformer sacado después, sin cambio de dinero, dos clases que se compensan (solas, con «Sin tarifa» y con una vacía), corregida de regreso después de dejarla así y después de pasarla, dejada así y vuelta a cambiar, regresada a «Por decidir» (la pasada y la dejada así), y dos personas que la pasan a la vez. Una clase vacía que no estaba en la foto: no pagarla, con otra causa en la misma diferencia, regresarla antes y después de cerrar el periodo que la recibió, y corregir después su lista para que ya no esté vacía. La coach la ve en $0 y el total no cambia. Con dos clases a la vez, una dejada así y otra por decidir. Con una corrección a mano en el mismo periodo. Una lista cambiada y regresada en una clase vacía ya decidida: si la decisión está en la foto, no sale nada; si es un «No pagarla» de después del cierre, la decisión se anuló y la diferencia vuelve a salir. Ninguna combinación paga una clase dos veces.
13. **Permisos:** cada ruta y cada acción sin su permiso; una coach que pide lo de otra; «Ver como» con y sin `nomina.ver`. Apagar «Ver» apaga «Cambiar» en la misma transacción. «Ver lo que le toca» no sale sin ficha ni con una de fundadora, y sí con la de instructora.
14. **No estorba:** pasar lista mientras alguien cierra no espera.
15. **Pagada:** solo con la fecha (también una de antes del periodo), con cada forma, con nota y sin forma, y cada par de formas. Se rechazan, en el servidor y en la base: un reparto que suma un centavo de más o de menos, una parte en cero o negativa, tres formas, un total de $0 y una nota de 141 letras. En la base, también un total copiado vacío o distinto al de la foto. Una nota de puros espacios se guarda como sin nota. El servidor rechaza además una fecha futura (con el día de Cancún), la misma forma dos veces y un periodo abierto.
16. **Marcar todas, corregir y quitar:** cada coach con su forma o sin ella, y el servidor rechaza ahí un reparto o una nota; una ya marcada, o a la que le quitaron la seña, mientras se veía la lista: no se guarda ninguna; doble toque: un solo guardado y un solo renglón; dos que marcan o corrigen a la misma, y una que quita mientras otra corrige; quitar y volver a marcar empieza vacía; la foto queda igual en todos los casos, y la bitácora trae lo de antes y lo de después. Lo mismo se ve en la pantalla, la vista de la coach y el Excel.
17. **Reglas:** el ejemplo da lo mismo que `calcular.ts` con esa clase, de 0 a los lugares; una regla de $0 se rechaza en el servidor y en la base; «N clases o más» terminada de las dos formas.
18. **Lo que recibe la coach:** el servidor no le manda quién marcó su pago ni una diferencia por decidir, aunque la pantalla no lo pinte. Tampoco, en una diferencia pasada, quién dio la clase. Un aviso de un periodo fuera de los últimos 6 lo abre; uno de otra coach, no.

## 13. Lo que dibuja Fable

**Dibujado y aprobado por el usuario el 2026-12-28: versión 3, `1798513770-848f`** (`ELECCIONES-NOM.md` §1). La lista de abajo es lo que se pidió y ya está.

**Ocho puntos más, aprobados por el usuario el 2026-12-29: `1798525322-0e49`** (`ELECCIONES-NOM.md`, «Lo que faltaba dibujar»), sobre la versión 3, que no cambia: regresar a una coach al periodo de todas, volver a contar una suplencia, quitar un cambio con sueldos ya escritos, la clase en $0, «No pagarla» con más por decidir, corregir hacia una coach que ya no está, el texto sin nombre y el inicio que no se mueve por un bono. **El texto sin nombre manda sobre nueve estados de la versión 3** que todavía dicen quién dio la clase; la lista está ahí mismo.

**Falta dibujar.** Frena solo esa parte de N2:

- «Sin sueldo desde…» o «Sin tarifa desde…» cuando ya hay otra cantidad escrita para después: decir cuál y desde cuándo.
- Una diferencia que suma $0 y sale porque se puede no pagar una clase vacía.

En los anchos de `DESIGN_RULES.md` §11, con las coaches y el horario reales y cantidades inventadas, dichas como inventadas.

**Gerencia:**

1. **El periodo abierto:** cada coach con su total y lo que falta para cerrar. **Lo que falta marcar como pagado de un periodo ya cerrado (solo totales mayores a cero) se encuentra desde aquí, sin buscarlo:** en la versión 1 el usuario no lo encontró.
2. **Una coach:** sueldo, clases, bonos y ajustes, y el porqué de cada monto. Los casos: dada, no vino nadie, cancelada, suplencia (una y varias), sin marcar, cupo aproximado, sin tarifa.
3. **En una clase:** pagarla o no con su motivo, quitar la seña de suplencia y corregir quién la dio. También dónde se corrige desde Clases.
4. **Bono a mano:** agregar y quitar, con la nota de que ella ve el motivo.
5. **Sueldo de un periodo:** el incompleto que hay que escribir, y cambiar el de uno completo.
6. **Cerrar:** qué lo frena, qué avisa, confirmar, listo, y «cambió mientras lo veías».
7. **Cerrados:** la lista, uno abierto, marcar pagada una y todas, y quitar la seña. **Cómo se pagó:** sin forma, con una, repartido entre dos (con la segunda que se llena sola y cuando lo escrito pasa del total), la nota con su aviso de que ella la ve, «Marcar todas» con la forma de cada coach, corregir lo anotado, y «cambió mientras lo veías».
8. **Después de cerrar:** la diferencia y su porqué, pasarla, dejarla así, regresarla, «Sin tarifa» y cuando el periodo ya tiene una corrección; y la corrección a mano, a favor y en contra.
9. **Tarifas y sueldos:** lo de hoy, agregar uno con su fecha, cuántas clases ya dadas cambian, lo que valía antes, quitar uno, y «Sin tarifa desde…» y «Sin sueldo desde…».
10. **Reglas:** la lista, las seis condiciones, para quién, desde cuándo, el ejemplo con las que ya existen, terminar una y borrar una.
11. **Ajustes y la primera vez:** periodo, excepción de una coach, contar faltas, pagar vacías, desde qué día empieza, el aviso de que los ajustes valen para todo lo no cerrado, y el cambio de semana a quincena con lo que deja de contar.
12. **Bajar a Excel.**

**Coach:**

13. **Lo que me toca:** el periodo en curso, uno cerrado, uno pagado (sin forma, con una, repartido y con nota), uno sin clases y uno con una corrección en contra; y dónde se abre desde su menú.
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
| **N1** | Tablas, cálculo, cierre, diferencias, correcciones y «Pagada» con cómo se pagó, en el servidor; también lo de N1 en la sección 17. Nada los llama todavía | N0 y R0 | Opus high; plan en xhigh (dinero) |
| **N2** | Pantallas de Gerencia, `nomina.ver` y `nomina.editar` con su reparto, y corregir quién dio una clase | N1. El dibujo ya está aprobado; lo que falta, en la sección 13 | Opus high |
| **N3** | «Lo que me toca», `nomina.propia` con su reparto y a quién se le esconde, y los avisos | N2 | Opus high |
| **N4** | Excel, y el texto nuevo de «Exportar a Excel» | N2 y R3 del 4b | Opus high |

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
10. La regla de Soporte está en los documentos internos del proyecto.
11. Una clase que quitó un horario nuevo no sale en la lista: nadie contaba con ella.
12. Al cambiar de coach desde Clases no se pregunta si es suplencia: cuenta, y Gerencia lo quita antes de cerrar.
13. Quien sale del equipo ya no ve su último periodo en el panel.
14. **Del cambio del 2026-12-28:** la nota del pago es una sola, también con el pago repartido, de 140 letras como los motivos, y sale en el Excel.
15. «Otro» no obliga a escribir la nota: las dos cosas son opcionales.
16. Marcar, corregir o quitar «Pagada» no le manda aviso a la coach: lo ve en «Lo que me toca».
17. «Marcar todas» guarda todas o ninguna, y no escribe encima de lo que otra persona ya marcó.
18. Si la coach no tiene cuenta, el campo de la nota no dice que ella la ve.
19. **Del dibujo aprobado (2026-12-28):** el campo del motivo no promete que la coach lo ve si no puede verlo. El usuario lo aprobó para la nota del pago; aquí vale para todos los motivos.
20. Un sueldo de la frecuencia nueva escrito tarde no hace incompleto su periodo; solo el corto pide escribir cuánto toca.
21. Con «pagar vacías» apagado en la foto, una clase vacía que se le anota después a una coach vale $0: no sale diferencia. Si se le quiere pagar, es una corrección a mano.
22. «Dejarlo así» en una diferencia «Sin tarifa» tapa lo que vale sin tarifa. Si luego se le escribe una, lo que falta vuelve a salir por decidir.
23. En la página de un puesto y en «Al empezar va a poder», «Ver lo que le toca» sale siempre.
24. Los últimos 6 periodos de la coach cuentan también los abiertos, como en el dibujo.
25. La primera tarifa de quien ya tiene sueldo sale desde hoy, aunque nunca haya tenido tarifa: sus clases de antes van en su sueldo, y una tarifa hacia atrás las pagaría además.
26. Para «Ver lo que le toca», una ficha de fundadora no cuenta, y los contadores de permisos solo cuentan los que se ven.
27. Con el cambio que se quita se va también lo escrito para su periodo corto, no solo el sueldo.
28. La clase en $0 que ve la coach va al periodo abierto más antiguo, como los ajustes.
29. Dos periodos con las mismas fechas y la misma frecuencia son uno solo, aunque una coach llegue a él por una excepción.
30. Al mover el inicio para atrás, la tarifa no se mueve. Quien tenga sueldo y tarifa va a ver sus clases de antes de ese día sin monto, hasta que se le escriba una.
31. **Del plan de N1 (usuario, 2026-12-28):** al mover el inicio más allá de un aumento ya escrito, vale el aumento.
32. Quitar a una coach del equipo y regresarla el mismo día no hace incompleto su periodo: no hubo ningún día fuera.
33. Un sueldo escrito el mismo primer día del periodo cuenta completo; desde el segundo día, se pide cuánto toca (4.3).
34. Una tarifa para días cerrados que ya se usó en una diferencia que se pasó no se puede quitar: primero se regresa la diferencia.
35. **Del plan de N1 (usuario, 2026-12-29):** al mover el inicio, «Dio N clases o más» se mueve con él si empezaba con el primer periodo, como el sueldo.
36. Una diferencia que suma $0 no sale, salvo que falte una tarifa o que una de sus clases esté vacía y se pueda no pagar.
37. «Sin sueldo desde…» y «Sin tarifa desde…» no quitan otra cantidad ya escrita para después: sigue valiendo desde su día, y se dice.
38. Valen también las once «Lecturas de este plan» del plan de N1, aprobadas con él. La 7 precisa 4.2: al quitar un cambio, el sueldo de la frecuencia que la coach ya tenía se queda.
39. **De N1 (usuario, 2026-12-29, «van las 3»):** una cantidad escrita a mano para un periodo no se paga callada si después cambió el sueldo o la coach salió o volvió: se enseña y se confirma o se cambia antes de cerrar (4.3). Vale para los periodos incompletos y para los completos cambiados con su motivo.
40. Si lo último de una coach es «Sin sueldo» y tiene un sueldo de la otra frecuencia que empieza después de él y a más tardar el último día del periodo, sale «Falta su sueldo» y no se cierra: nunca queda en $0 sin decirlo.
41. Cuando una alumna pide que la borren, su nombre se quita también de los motivos del pago a coaches, aunque el periodo ya esté cerrado. Nunca cambia una cantidad ni una fecha.
42. **De N1 (usuario, 2026-12-29, «si van las dos»):** quitar un sueldo o poner «Sin sueldo desde…» ya no borra lo escrito a mano para sus periodos abiertos. Si se deshace y todo queda como estaba, vale otra vez; si cambió el sueldo o los días fuera, se confirma (39). Sustituye a la lectura 5 del plan. Quitar un cambio de frecuencia sí se lleva lo escrito para su periodo corto, como dice 4.2.
43. La 40 vale para cualquier sueldo que empieza a medio periodo cuando ninguno vale en ese periodo: también uno de la misma frecuencia después de «Sin sueldo», y también si la coach nunca tuvo sueldo. Sale «Falta su sueldo» y no se cierra. Frena aunque después, en el mismo periodo, empiece otro «Sin sueldo». Si estuvo fuera del equipo todo ese periodo, no frena: en el de su regreso se escribe cuánto toca (4.3, caso 4).

## 17. Lo que cambió con el dibujo

Las 33 respuestas se compararon una por una con esta spec. Estas son las que decía distinto o no decía. **La base no gana tablas nuevas:** cambian columnas y reglas de las que N1 ya iba a crear, así que no hay migración aparte.

| Resp. | Qué queda | Base | Bitácora | Lo que ve la coach | Excel | Paquete |
|---|---|---|---|---|---|---|
| 2 | Lo dejado así también se regresa, siempre (8.1) | Se borra su fila de `nomina_diferencia` | Lo que decía | — | — | N1, N2 |
| 9 | Un cambio de periodo o una excepción se quita antes de empezar (4.2) | Se borran su fila de `nomina_frecuencia` y los sueldos escritos para ella | Lo que decía, y cada sueldo quitado | — | — | N1, N2 |
| 14 | Ve los motivos, y el campo lo avisa (10) | La foto ya los guarda | — | El motivo de un bono, un sueldo, una clase y una corrección | Ya iban | N1, N2, N3 |
| 18 | «Ver» y «Cambiar» van amarrados; en celular, grupos que se abren y las dos pestañas se quedan (9) | — | Un renglón por permiso | — | — | N2 |
| 19 | «Ver lo que le toca» se esconde a quien no es instructora, y la ruta tampoco le abre (9) | — | — | — | — | N3 |
| 22 | Escoge entre sus últimos 6 periodos (10) | — | — | Los últimos 6 | — | N3 |
| 23 | El ejemplo de una regla se mueve (5.2) | — | — | — | — | N1, N2 |
| 25 | «No pagarla» en una clase vacía que se le anotó a una coach en un periodo ya cerrado (8.1) | `nomina_clase`, con motivo, quién y cuándo; un renglón de $0 en `nomina_diferencia` | Decidirla y regresarla | La clase en $0 y su motivo, en «De periodos cerrados» | En «Detalle», en $0 y con su motivo | N1, N2, N3, N4 |
| 26 | El sueldo nuevo vale desde el primer periodo de su frecuencia, y en cada periodo cuenta solo el de su frecuencia (4.1) | `nomina_sueldo` dice si es por semana o por quincena | Como cualquier sueldo | — | — | N1, N2 |
| 27 | En el corto de un cambio, dos pasos (4.3) | `nomina_sueldo_periodo` sin motivo en un incompleto | Un renglón por paso | Su sueldo «por definir» hasta el segundo | — | N1, N2 |
| 33 | Quien llega tarde a cerrar ve quién cerró, sea quien sea (7) | El cierre ya guarda el nombre | — | — | «Notas» ya dice quién lo cerró | N1, N2 |

**Las otras 22 no la contradecían.** Estas la precisan y quedaron en su sección: 3 (fecha hacia atrás), 4 y 6 (el total en contra), 5 (cerrar con el total nuevo), 7 y 8 (lo que sale de entrada), 10 y 11 (terminar una regla y la de $0), 12 (los dos totales antes de cambiar un ajuste), 13 y 21 (menú y buscador), 16 y 31 (qué pregunta y qué se deshace), 17 y 32 (lo que no se le dice a la coach), 20 (el texto de «Exportar a Excel»), 24 (páginas y no hojas) y 28 («Falta pagar» con dos periodos). La 1, la 15, la 29 y la 30 ya coincidían o son solo del dibujo.

**Huecos de dinero que el dibujo no resolvía, contestados por el usuario el 2026-12-28.** Páginas oficiales leídas ese día:

| Hueco | Qué queda | Qué hacen otros |
|---|---|---|
| Quitar un cambio de periodo con sueldos nuevos ya escritos (9 con 26) | Se quitan junto y vuelve el de antes (4.2) | [Gusto](https://support.gusto.com/article/106622082100000) deja cancelar un sueldo programado hasta correr una nómina con él. Qué pasa al deshacer un cambio de frecuencia: no se sabe |
| Primera tarifa con clases ya dadas (7 con 8) | Sale desde el primer día sin cerrar (4.1) | [Connecteam](https://help.connecteam.com/en/articles/6091866-pay-rates) deja escoger el periodo actual, el ingreso u otra fecha. Cuál sale marcada: no se sabe |
| Dónde ve la coach el motivo de «No pagarla» en un periodo cerrado (14 con 25) | En «De periodos cerrados», en $0, y en el Excel (8.1, 12) | [QuickBooks](https://quickbooks.intuit.com/learn-support/en-us/help-article/time-tracking/reject-time-entry-quickbooks-online/L3OJTe7Z0_US_en_US) avisa el motivo al rechazar horas. En programas de estudios: no se sabe |
| «No pagarla» cuando esa coach tiene más por decidir (1 con 25) | Solo vale para esa clase; lo demás sigue por decidir (8.1) | [Pike13](https://help.pike13.com/hc/en-us/articles/205838603-Running-Payroll) aprueba o rechaza cada pago por separado |
| Mover el inicio con un bono escrito antes de ese día (8) | No deja, y dice cuál es (4.2) | No necesita investigación: es no perder algo ya escrito |
| Mover el inicio con sueldos ya escritos (8) | El que empezaba con el primer periodo se mueve con él (4.2) | No necesita investigación: es respetar «desde el primer periodo» |

Y dos que no son de dinero: en celular, las dos pestañas de la cuenta de una persona se quedan (9); y lo que la coach lee de una diferencia no dice quién dio la clase (8.1), como el aviso de la respuesta 17.
