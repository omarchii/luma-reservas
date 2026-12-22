# Reportes y exportar a Excel (4b)

Escrita el 2026-12-22 con Opus high, con el usuario. Es la primera spec del sub-proyecto 4. Leída contra `reservas-2` en `2743bfeb`. Los reportes **solo leen**: ninguna pantalla de aquí cambia una reserva, un paquete ni un pago.

**Dos partes:**

- **Primera** (secciones 2 a 11): ocupación, faltas, alumnas inactivas, paquetes por vencer, renovación, muestra a paquete y exportar. No espera al 3d.
- **Segunda** (sección 12): ingresos, cuadre contra el banco y comisiones. Queda anotada; se diseña cuando el 3d esté unido.

**No se programa ninguna pantalla sin dibujo de Fable aprobado por el usuario.** La lista de lo que hay que dibujar está en la sección 13.

## 1. Decisiones y alcance

### Decisiones del usuario (2026-12-22)

| # | Decisión |
|---|---|
| 1 | Renovación y muestra a paquete van en la primera parte. |
| 2 | Las inactivas son dos grupos separados: «Sin venir» (el que ya existe, sin cambios) y «No han vuelto» (tuvieron paquete, se les acabó hace 30 días o más y no tienen otro). |
| 3 | Una alumna renovó si compra otro paquete a más tardar 30 días después de que se le acabó, o antes de que se acabe. No cuentan la muestra ni las cortesías. Mientras no pasa el plazo, está «todavía a tiempo». |
| 4 | Permiso nuevo «Ver los reportes», solo Gerencia de entrada. Cada número pide además el permiso que ya existe para ese dato. |
| 5 | Se exporta cada reporte y también todo. Permiso aparte «Exportar a Excel», solo Gerencia de entrada, y queda en la bitácora. |
| 6 | El cupo de cada clase se guarda cuando termina. Ese cambio de base puede unirse antes que los reportes. |
| 7 | Los números se calculan al momento, sin resúmenes guardados cada noche. |
| 8 | La retención mes a mes no se construye: es una duda para las dueñas (sección 14). |

### No entra

- **El reporte por forma de pago:** es del 3d (spec del dinero §11.3; D-70). Aquí no se repite.
- **El costo de coaches** y «Mis clases del mes»: esperan al 4c.
- **Reportes para la coach.** No ve Reportes.
- **Mandar el reporte por correo, programarlo o avisar.** Nadie lo ha pedido.
- **Lo de antes de abrir.** Acuity trae paquetes y reservas desde el corte, no la asistencia anterior (spec de Acuity §1). La historia empieza con la primera clase dada en LÜMA.

## 2. Lo que ya existe y se usa

| Pieza | Qué se toma |
|---|---|
| `src/lib/equipo/senas.ts`, `filtros-datos.ts` | `filtrosDe`, `ultimoDia`, `diasSinVenir`, `datosDeFiltros`. «Sin venir» y «Vencen pronto» salen de aquí, no se vuelven a definir (spec del panel, parte 2, §4) |
| `booking.status` | `tomada`, `falta`, `cancelada`, `cancelada_tarde`, `reservada` |
| `booking.attendance` | `llego`, `falta` o vacío (nadie la marcó) |
| `class_session` | `local_date`, `starts_at`, `coach_id` (quien la dio al final), `status`, `closed_at` |
| `student_package`, `credit_movement` | Paquetes, vigencia y saldo |
| `sale_line.cortesia` | Si un paquete fue de cortesía |
| `package_type.is_trial` | Si es la clase muestra |
| Reglas (`reglasReservas`) | `venceAvisoDias` (5), `sinVenirDias` (30), `nuevaDias` (30) |

**Dos cosas que hay que saber para no leer mal los números:**

- Al terminar una clase, la alumna que nadie marcó queda como `tomada` (regla 9 de la 2A). «Vino» incluye a quien nadie marcó.
- El sistema no guarda cuántos lugares tenía una clase. Hoy se cuenta con los reformers que están en uso en ese momento. Lo arregla la sección 3.

## 3. El cupo de cada clase

**Migración**, con el número que toque al programarla. En `class_session`:

| Columna | Qué es |
|---|---|
| `cupo` integer, puede ir vacía, `>= 0` | Cuántos lugares tuvo la clase |
| `cupo_aproximado` boolean, `false` por omisión | El cupo se calculó después, no al terminar |

- **Quién la llena:** `closeFinishedClasses` (`src/lib/booking/clock.ts`), en la misma transacción y el mismo `UPDATE` que pone `closed_at`.
- **Cuántos son:** los reformers en uso en ese momento, más los que estén fuera de uso y tengan en esa clase una reserva `tomada` o `falta`. Es la cuenta de `semana.ts`. Así nunca hay más alumnas que lugares.
- **Clases ya cerradas:** la migración las llena con esa cuenta y `cupo_aproximado = true`.
- **Clase cerrada con `cupo` vacío** (la cerró la versión anterior durante un despliegue): el reporte hace la misma cuenta al leer y la trata como aproximada.
- **No cambia después.** Corregir la lista o sacar un reformer no toca el cupo de una clase cerrada.
- **Nada se ve.** Es un paquete chico (R0, sección 15) que conviene unir en el primer lote que haya: cada semana sin él son clases con cupo aproximado.

## 4. Periodos

- **Se escoge:** esta semana (lunes a domingo), este mes, uno anterior, o dos fechas. Arranca en **este mes**. Máximo 366 días.
- **Los días son los de Cancún.** Una clase cuenta en su `local_date`.
- **Solo cuenta lo que ya pasó:** clases con `closed_at`. Un periodo en curso llega hasta hoy y lo dice.
- **Se compara con el periodo anterior:** un mes con el mes anterior, una semana con la anterior, dos fechas con los mismos días justo antes. Un periodo en curso se compara con **los mismos días** del anterior (del 1 al 12 de marzo contra del 1 al 12 de febrero). Si el anterior tiene menos días, llega hasta su último día.
- **Sin comparación** si el periodo anterior empieza antes de la primera clase cerrada. No se pone 0 ni «+100 %».
- **La parte Alumnas no lleva periodo:** siempre es de hoy. No hay foto guardada de cada día, así que no se puede saber quién estaba «Sin venir» el mes pasado.

## 5. Clases: ocupación y faltas

Entran las clases `programada` con `closed_at` del periodo, **también las que no tuvieron ninguna reserva**. Permiso: `clases.ver_todas`.

| Número | Cuenta |
|---|---|
| Lugares | Suma de `cupo` |
| Vinieron | Reservas `tomada` |
| Faltaron | Reservas `falta`. Cuenta aunque después se le haya devuelto la clase |
| Cancelaron tarde | Reservas `cancelada_tarde`. No ocupan lugar: otra pudo tomarlo |
| **Ocupación** | Vinieron ÷ lugares |
| Reservado | (Vinieron + faltaron) ÷ lugares. Va como apoyo: dice si una hora se llena pero no llegan |
| Faltas de cada 100 reservas | Faltaron ÷ (vinieron + faltaron) |
| Sin marcar | Reservas `tomada` con `attendance` vacío |
| Canceladas por el estudio | Clases `cancelada` del periodo. Fuera de todo lo de arriba |

**Reglas:**

- **Se suma y luego se divide.** El porcentaje de un grupo es la suma de las que vinieron entre la suma de los lugares, no el promedio de los porcentajes.
- **Siempre con los dos números:** «76 % · 38 de 50». Con lugares en 0 no hay porcentaje.
- **Sin marcar se dice** cuando hay alguna: «En 6 lugares nadie marcó si llegó; cuentan como que vinieron». En 0, no sale.
- **Aproximado se dice** cuando alguna clase del periodo tiene cupo aproximado.

**Por día y hora:** una celda por día de la semana y hora de inicio (la de Cancún, después de moverla si se movió). Cada celda trae cuántas clases fueron, vinieron y lugares. Una hora sin clases no es 0 %: no sale.

**Por coach:** agrupa por `coach_id`, quien dio la clase al final. Trae clases, vinieron, lugares y faltas. Van en orden de nombre, no de ocupación: la hora pesa más que la coach (quien da las 8:00 AM llena más), y un orden de mejor a peor diría algo que el dato no prueba. Cada coach se puede abrir para ver sus horas.

**Quién repite:** alumnas con cuenta activa con 2 o más faltas o cancelaciones tardías en el periodo, con cuántas de cada una. De más a menos; en empate, por nombre. Con `alumnas.ver`, su renglón lleva a su ficha.

## 6. Alumnas: inactivas y por vencer

De hoy. Solo cuentas activas. Permiso: `alumnas.ver`. Cuenta alumnas, no paquetes.

| Grupo | Quién entra |
|---|---|
| **Sin venir** | El filtro `sin_venir`, sin cambios |
| **No han vuelto** | Ningún paquete le sirve hoy ni después (`ultimoDia` vacío), tuvo al menos uno que no es muestra ni está anulado, y el más reciente se acabó hace `renuevaDias` días o más |
| **Vencen pronto** | El filtro `vencen_pronto`, sin cambios |
| **Vencen en 30 días** | La misma cuenta, con 30 días en lugar de `venceAvisoDias`. Incluye a las de «Vencen pronto». Si el ajuste es 30, este grupo no sale |

- «Sin venir» y «No han vuelto» **no se enciman**: una pide paquete que sirva y la otra que no haya ninguno.
- En «No han vuelto» un paquete de cortesía sí cuenta como paquete que tuvo: también dejó de venir.
- **Cada renglón:** nombre, desde cuándo, qué paquete tuvo o tiene, cuántas le quedan y su teléfono. «No han vuelto» va de la más reciente a la más vieja, porque es a quien más conviene llamar.
- **«No han vuelto» también es un filtro de Alumnas** (`no_han_vuelto`), definido en `senas.ts` como los demás. Así el número del reporte abre su lista, igual que los del Inicio. **No lleva seña en la lista:** esas alumnas ya dicen «Sin clases».

## 7. Paquetes: renovación y muestra a paquete

Permiso: `alumnas.ver`.

### 7.1 Cuándo se acabó un paquete

Una función pura, `finDePaquete`, que usan la sección 6 y esta. Los anulados no entran.

1. **Con saldo en 0** y sin reservas por venir: el día más reciente entre su última reserva que gastó clase (`tomada`, `falta` o `cancelada_tarde`) y su último movimiento de `ajuste`. Nunca después de `expires_on`.
2. **Con saldo, o Ilimitado:** `expires_on`, si ya pasó.
3. **Lo demás no se ha acabado:** sigue vigente, espera en fila o tiene una reserva por venir.

Si después se le devuelve una clase o se le ajusta el paquete, la fecha se recalcula y el mes puede moverse. Es correcto: ese paquete no se había acabado.

### 7.2 Renovación

**Entran** los paquetes que se acabaron en el periodo y no son muestra, cortesía ni anulados. Es cortesía si su `sale_line.cortesia` es verdadero. Un paquete sin venta, como los de Acuity, cuenta como comprado.

**El que sigue** es el primer paquete de la misma alumna que se le dio después (`created_at`; en empate, `starts_on` y luego `id`) y que no es muestra, cortesía ni anulado. Cada paquete renueva solo al que va justo antes.

| Resultado | Cuándo |
|---|---|
| **Renovó** | El que sigue se dio a más tardar `renuevaDias` días después del fin. También si se dio antes del fin |
| **Todavía a tiempo** | No hay uno que siga y no han pasado `renuevaDias` días desde el fin |
| **No renovó** | Ya pasó el plazo sin otro, o el que sigue llegó más tarde |

- **Se enseña** «12 de 20 renovaron · 5 todavía a tiempo».
- **Sin porcentaje mientras haya alguna a tiempo.** Quien renueva pronto se cuenta antes que quien no renueva, y el porcentaje saldría inflado. Con todas resueltas: «60 % · 12 de 20».
- **La comparación con el periodo anterior** solo sale si ninguno de los dos tiene alumnas a tiempo.
- Cuenta paquetes, no alumnas: quien acabó dos en el periodo cuenta dos veces.

### 7.3 De muestra a paquete

**Entran** las alumnas que tomaron su clase muestra en el periodo (reserva `tomada` con un paquete de muestra no anulado).

- **Compró:** tiene un paquete que no es muestra, cortesía ni anulado, dado a más tardar `nuevaDias` días después de esa clase. También si lo compró antes de tomarla.
- **Todavía a tiempo** y **no compró**, como en la renovación. También sin porcentaje mientras haya alguna a tiempo.
- El plazo es `nuevaDias` porque es el que ya usa «Solo su muestra»: quien sale de esa lista sin comprar pasa a «no compró».
- **Una diferencia a propósito:** con un paquete de cortesía, una alumna deja «Solo su muestra», pero aquí no cuenta como que compró.

### 7.4 El ajuste nuevo

`renuevaDias` en `reglasReservas`, sin migración. Arranca en 30, de 7 a 90. Se cambia en Políticas › Para seguimiento, con `politicas.editar`. Si se cambia, los periodos pasados se vuelven a contar con el plazo nuevo; su hoja lo dice.

## 8. Permisos

| Clave | Nombre | Qué dice | De entrada |
|---|---|---|---|
| `reportes.ver` | Ver los reportes | Cómo va el estudio: ocupación, faltas, alumnas y paquetes. De cada cosa ve solo lo que ya puede ver en el panel. | Gerencia |
| `reportes.exportar` | Exportar a Excel | Baja a su aparato los reportes y los datos de las alumnas, con su teléfono y su correo. | Gerencia |

**Qué permiso ve cada número**, además de `reportes.ver`:

| Número | Permiso |
|---|---|
| Ocupación, reservado, faltas, sin marcar, canceladas por el estudio, por día y hora, por coach, quién repite | `clases.ver_todas` |
| Sin venir, no han vuelto, vencen pronto, vencen en 30 días, renovación, muestra a paquete | `alumnas.ver` |
| Ingresos, cuadre y comisiones (segunda parte) | `caja.ingresos` |

- **Reportes sale en el menú** con `reportes.ver` y al menos uno de esos permisos. La parte sin su permiso no sale. Se revisa en el servidor, no solo al pintar.
- **Con `clases.ver_todas` y sin `alumnas.ver`,** «Quién repite» trae el nombre, que ya se ve en Clases, sin teléfono ni liga.
- **Cuentas que ya existen:** los dos permisos se reparten con un lote de `repartirPermisosNuevos`, como los de Caja. A un puesto agregado no le llegan solos.
- **Soporte** los recibe con la regla de hoy (todos menos los de salud). Lo que exporte queda en la bitácora como lo de cualquiera.
- **En Permisos** forman un grupo nuevo, «Reportes», entre Caja y Ajustes.

## 9. Dónde vive

- **Rutas:** `/panel/reportes` (portada), `/panel/reportes/clases`, `/panel/reportes/alumnas` y `/panel/reportes/paquetes`. El periodo va en la dirección, para volver atrás sin perderlo. Un periodo que no se entiende abre este mes.
- **Menú:** entra en `PARTES` después de Alumnas (después de Caja, cuando exista) y antes de Ajustes. En computadora va abajo, con Ajustes, como dice la nota 28 de la investigación. En celular, dentro de «Más».
- **Portada:** un número por parte: ocupación del mes; «Sin venir» y «No han vuelto»; renovación del mes. Cada uno lleva a su parte.
- **El Inicio no cambia.** «Cómo va el estudio» y «Para seguimiento» se quedan igual y dan los mismos números que aquí, porque usan la misma función.
- **El buscador del panel** suma sus destinos (`buscador-destinos.ts`).

**Estados de cada parte:** cargando, con datos, periodo sin clases, estudio recién abierto (sin periodo anterior), no se pudo cargar y sin permiso.

## 10. Exportar

### 10.1 Qué se baja

**Cada reporte** baja lo que se está viendo, con el mismo periodo:

| Archivo | Hojas |
|---|---|
| Clases | Por día y hora · Por coach · Quién repite |
| Alumnas | Sin venir · No han vuelto · Por vencer |
| Paquetes | Renovación, con un renglón por paquete y su resultado · Muestra a paquete |

**«Bajar todo»** da un solo archivo con todo lo guardado hasta ese momento, sin periodo:

| Hoja | Columnas |
|---|---|
| Alumnas | Clave, nombre, apellido, celular, correo, cumpleaños (día y mes), alumna desde, cuenta activa |
| Paquetes | Clave, clave y nombre de la alumna, paquete, clases, le quedan, empieza, vence, cómo llegó (Compra, Cortesía, Regalo, Lo dio el estudio), anulado |
| Clases | Clave, fecha, hora, duración, coach, estado, lugares, vinieron, faltaron, cancelaron tarde |
| Reservas | Clave, clave de la clase, fecha, hora, coach, clave y nombre de la alumna, reformer, clave del paquete, estado, cuándo se hizo, cuándo se canceló |

- Incluye las cuentas desactivadas, los paquetes anulados y las clases canceladas, con su estado. Es la copia completa.
- **El dinero no va** en la primera parte. La hoja de Ventas llega con la segunda y pide `caja.ingresos`.
- Todos los archivos llevan al final una hoja **Notas**: cuándo se bajó, el periodo y qué cuenta cada número.

### 10.2 Lo que no se exporta nunca

| Dato | Por qué |
|---|---|
| Lesión, embarazo y su permiso de salud (`student_health`) | Salud |
| Contacto de emergencia | Va con lo de salud, y es de otra persona |
| **Motivo de una pausa** (`reason`, `reason_note`) | Dice «Enfermedad» |
| **Motivos de devolver, cancelar y ajustar** (`credit_movement.note` y los textos de la bitácora) | Dicen «Se enfermó» |
| Nota de la alumna y nota de la clase | Son internas y pueden traer algo de salud |
| Otros textos libres: motivo de cancelar una clase, de anular un paquete o una venta, respuesta a una pausa | Nadie controla qué se escribió ahí |
| Año de nacimiento | El equipo ve cumpleaños sin edad ni año (panel, parte 2) |
| Datos de tarjeta, contraseñas, sesiones, códigos y avisos | No le sirven al estudio y son delicados |

**Cómo se asegura:**

- Las columnas están en **una sola lista** (`columnas.ts`) que nombra cada campo permitido. Nunca se vuelca una fila entera de la base.
- **Prueba con señuelos:** se siembra un texto distinto en cada campo prohibido, se arma cada archivo, se abre y no debe aparecer ninguno. Un campo nuevo de texto libre en las tablas que se leen rompe la prueba hasta que alguien lo clasifique.

### 10.3 Cómo se baja

- **`POST /api/panel/reportes/exportar`** con qué archivo y qué periodo. Es `POST` porque deja rastro: una liga que el navegador abra sola no debe exportar.
- **Pide** `reportes.ver`, `reportes.exportar` y el permiso de cada dato. «Bajar todo» pide además `clases.ver_todas` y `alumnas.ver`; si falta uno, no se ofrece. Un archivo no sale a medias sin decirlo.
- **Con «Ver como» no se exporta,** tampoco si ya venció y sigue abierto. El botón sale apagado y el servidor lo rechaza.
- **Bitácora:** entidad `exportacion`, «Bajó a Excel todos los datos: 132 alumnas». Sin nombres de alumnas. Se escribe antes de mandar el archivo; si no se puede escribir, no hay archivo. En `PERMISO_DE_ENTIDAD` va en `null`: no sale en «Lo último».
- **Se ve en la hoja de «Bajar todo»:** las últimas cinco veces que alguien exportó, con quién y cuándo. Hoy ninguna pantalla enseña la bitácora completa; sin esto, el rastro no lo vería nadie.
- **Tope:** 20 archivos por hora y persona, con `rate-limit.ts`.
- El archivo no se guarda en el servidor. La respuesta lleva `Cache-Control: no-store`.

### 10.4 El archivo

- **`.xlsx` de verdad,** no CSV: con CSV, Excel cambia los teléfonos con «+» y puede romper los acentos.
- **Librería: `write-excel-file`** (MIT, corre en Node 18 o más, da un `Buffer` y varias hojas). Se descartó `exceljs`, que no se publica desde 2024, y `xlsx`, cuya versión en npm es vieja. El plan fija la versión exacta y revisa sus dependencias; se prefiere una con al menos dos semanas publicada.
- **Tipos:** las fechas van como fecha, los números como número, y teléfono y claves como texto.
- **Un nombre que empiece con «=»** va como texto y Excel no lo ejecuta. Lleva prueba.
- **El día no se recorre** al abrirlo en otra zona horaria. Lleva prueba.
- **Nombre:** `luma-clases-2027-01.xlsx`, `luma-todo-2027-01-15.xlsx`.
- Se arma en memoria. El plan lo mide con 50,000 reservas, unos cuatro años al ritmo de mil al mes.

## 11. El servidor y las pruebas

**Archivos**, en `src/lib/reportes/`. Cada uno separa la cuenta (función pura) de la lectura:

| Archivo | Qué hace |
|---|---|
| `periodo.ts` | Periodo, el anterior y sus días |
| `clases.ts` | Ocupación, faltas, por hora, por coach, quién repite |
| `fin-de-paquete.ts` | Cuándo se acabó un paquete |
| `paquetes.ts` | Renovación y muestra a paquete |
| `alumnas.ts` | Los cuatro grupos, con `senas.ts` |
| `columnas.ts`, `exportar.ts` | La lista de columnas y el archivo |

- **Consultas agrupadas,** nunca una por alumna o por clase. El plan mide cada parte con 50,000 reservas; meta, menos de un segundo. Si hace falta un índice, va en la migración de R1.
- **Leen en paralelo del pool,** como `leerNumeros`. No toman candados: un reporte nunca frena una reserva.

**Pruebas:**

1. **Cuadre:** la suma por hora, la suma por coach y el total dan lo mismo.
2. **Mismo número en todos lados:** «Sin venir» y «Vencen pronto» dan igual aquí, en Alumnas y en el Inicio.
3. **Cupo:** se guarda al cerrar; sacar un reformer después no lo cambia; uno fuera de uso con alumna sí cuenta.
4. **Clase vacía** baja la ocupación. **Clase cancelada** no cuenta. **Suplente:** cuenta para quien la dio.
5. **Fin de paquete:** por clases, por fecha, Ilimitado, con pausa, en fila, ajustado a 0, devuelta después y anulado.
6. **Renovación:** antes del fin, el día 30, el día 31, a tiempo, cortesía en medio, venta rehecha, dos en fila y dos de Acuity dados a la misma hora.
7. **Cambio de mes y de día** a la hora de Cancún.
8. **Permisos:** cada parte y cada archivo, con y sin su permiso, y con «Ver como».
9. **Señuelos** de la sección 10.2.
10. **Solo leen:** pedir cada reporte no cambia ninguna tabla. Exportar solo suma su renglón en la bitácora y su cuenta del tope.

## 12. Segunda parte: el dinero, después del 3d

Se diseña con su propia sección cuando el 3d esté unido, en xhigh. Aquí queda lo que ya se sabe. **Nada de esto se programa con esta spec.**

| Reporte | Qué es | Lo que falta |
|---|---|---|
| **Ingresos por paquete** | Lo cobrado por cada tipo de paquete en el periodo, con cortesías, descuentos y devoluciones aparte. Sale de `sale` y `sale_line` | Que el 3d fije en qué día resta una devolución o una anulación: aquí se usa la misma regla. Un `traspaso` nunca suma (spec del dinero §11.3) |
| **Cuadrar contra el banco** | Lo cobrado en línea contra lo que depositó Conekta, y lo de la terminal contra su depósito | De dónde sale cada depósito y qué cobros trae |
| **Comisiones** | Cuánto se quedó la pasarela o la terminal, y lo neto | **El sistema no guarda hoy la comisión de un pago.** Falta saber si Conekta la da por cobro, en qué campo y cuándo |

- **Dinero: nunca suponer.** Antes de diseñarla se investiga cada dato de Conekta en su documentación, con la fecha. Lo que no esté escrito va al mensaje para Conekta. Ya hay una contradicción anotada: la ayuda dice que al devolver regresa parte de la comisión y los términos dicen que no (`conekta-seccion-12.md`).
- **La comisión no se calcula con un porcentaje escrito a mano** para presentarla como cobrada.
- **Lo de Acuity no es ingreso:** entró sin venta a propósito.
- **Permiso:** `caja.ingresos`, además de `reportes.ver`.

## 13. Lo que dibuja Fable

Todo en los anchos de `DESIGN_RULES.md` §11, con datos reales del estudio (cinco reformers, sus horas y sus coaches), y con poco texto.

1. **Portada de Reportes:** sus números, a un mes de abrir y con el estudio recién abierto.
2. **Escoger el periodo:** semana, mes, anteriores y dos fechas; en curso y con comparación. En celular es hoja; en tableta, ventana al centro.
3. **Clases, por día y hora:** cómo se lee de un vistazo qué hora se llena. Sin cajas rellenas de color y con la tierra solo de acento. A 390 px caben seis días por cuatro o más horas.
4. **Clases, por coach:** la lista y una coach abierta con sus horas.
5. **Clases, faltas:** faltaron, cancelaron tarde y quién repite.
6. **Los avisos chicos:** lugares sin marcar, cupo aproximado y clases canceladas por el estudio.
7. **Alumnas:** los cuatro grupos, su lista y cómo se llama o se escribe a una.
8. **Paquetes:** renovación y muestra a paquete, con «todavía a tiempo» y ya con porcentaje.
9. **Bajar un reporte:** el botón, preparando, listo y no se pudo.
10. **«Bajar todo»:** su hoja, con lo que trae, lo que no trae y las últimas cinco veces.
11. **Estados:** cargando, sin clases en el periodo, sin nadie en un grupo, no se pudo cargar, una sola parte por permisos y «Ver como».
12. **Lo que cambia en lo que ya existe:** Reportes en el menú y en «Más»; el grupo «Reportes» en Permisos; el filtro «No han vuelto» en Alumnas; el ajuste «Renovación» en Políticas › Para seguimiento.

## 14. Dudas para las dueñas

Pasan a la sección 11 de la 2A. Ninguna frena la spec ni el dibujo.

| Duda | Recomendación (lo que hace el sistema mientras) |
|---|---|
| ¿Qué números quieren ver primero? | Ocupación, sin venir y no han vuelto, y renovación |
| ¿Quieren saber cuántas de las que vinieron un mes vuelven al siguiente (retención)? | No por ahora: la renovación responde casi lo mismo. Se agrega si lo piden, con al menos tres meses de datos |
| ¿Cuántos días tiene una alumna para que cuente como que renovó? | 30, y se cambia en Políticas |
| ¿Quién puede bajar los datos de las alumnas? | Solo Gerencia |
| ¿Recepción debe ver Reportes? | No: ya ve a quién llamar en Inicio y Alumnas |
| ¿Su aviso de privacidad cubre que el estudio baje los datos a un archivo? | Que lo revise quien les lleve lo legal |

## 15. Paquetes

| Paquete | Qué | Depende de | Modelo |
|---|---|---|---|
| **R0** | El cupo de cada clase (sección 3). No se ve | Nada | Opus high (toca el cierre de clases) |
| **R1** | Las cuentas, los permisos con su reparto y el ajuste, en el servidor | R0 | Opus high |
| **R2** | Pantallas y lo que cambia en las que ya existen | R1 y el dibujo aprobado | Opus high |
| **R3** | Exportar | R1; su botón y su hoja, el dibujo | Opus high (datos personales) |

- **R0 se puede hacer ya.** R1 y la parte de servidor de R3 no esperan al dibujo.
- **Los permisos nuevos no se ven hasta R2:** mientras no haya pantalla, no salen en Permisos ni se reparten. Se suman al catálogo junto con su grupo dibujado.
- Revisión contra la spec: Opus high, aparte. Comparar con el dibujo: Fable medium.

## 16. Lecturas de esta spec

Lo que no se preguntó y se resolvió al escribir. Se cambia aquí si el usuario lo ve distinto.

1. Una falta sigue contando como falta aunque se le haya devuelto la clase.
2. Las coaches van por nombre, no de mejor a peor.
3. «Quién repite» empieza en 2 en el periodo.
4. «Vencen en 30 días» se agrega a «Vencen pronto», que son 5 días y sirve para avisar, no para planear el mes.
5. «No han vuelto» se vuelve también un filtro de Alumnas.
6. Un regalo activado (3e) cuenta como paquete comprado: alguien lo pagó.
7. Las últimas cinco exportaciones se ven en la hoja de «Bajar todo».
