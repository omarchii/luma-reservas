# Spec 3 · El dinero: base de pagos y caja (3a, 3c, 3d, 3e y 3f)

**Fecha:** 2026-12-08. **Rama:** `reservas-spec-3` (worktree `r-spec-3`), sin unir. **Escrita con:** Opus, xhigh. **Estado:** escrita con las decisiones del usuario y corregida con su revisión aparte (6 bloqueantes, 17 importantes y 11 menores, todos aplicados). **Aprobada por el usuario el 2026-12-08.** Corregida el 2026-12-21 con lo que decidió el usuario al planear el 3c (decisiones 11 y 13 a 15) y el 2026-12-22 al planear el 3d (decisión 16).

Es la «spec 3 · dinero» de `PAQUETES-3-4-5.md` §3. Se adelanta mientras se termina el 2 y **no cambia nada del 2**: dice qué hará el 3 cuando se programe (el código del 3a va después de la ola 4, porque trae migración).

## De dónde sale

- `PAQUETES-3-4-5.md` §1, §2, §3 (3a a 3g), §6 y §8.
- `HOJA-DE-RUTA.md`, «3 · Pagos y caja» y «Aparte de las olas».
- `mockups\PASARELAS.md` (comparativa y promoción de Conekta) y `mockups\ALCANCE.md` §3, §5, §6 y §10. Esta spec no copia precios ni estrategia.
- Spec del panel, parte 1 (`reservas-panel-spec`, `2026-12-07-panel-reservas-parte-1-design.md`), §8 «El dinero»: vender, pagos mixtos, cortesía, devolver y ajustar, y «Lo que queda para el sub-proyecto 3».
- Spec 2A (`2026-11-25-reservas-2a-alumna-design.md`): reglas 14 y 15, §3 y §11.
- Código de `reservas-2` en `6ece967`: migración `0022_panel-alumnas.sql` (`package_sale`, `package_sale_payment`, `package_adjustment`), `src/lib/equipo/ventas.ts`, `src/db/schema/booking.ts`, `src/lib/booking/rules.ts`, `src/lib/booking/core.ts` (candados), `src/lib/booking/clock.ts` y `offers.ts` (el reloj y las ofertas), el catálogo de permisos.
- Rama `reservas-panel-ajustes-venta` (2b, en curso): su `0023` es solo de horario; la venta suma la revisión de lo visto (`vio`: clases y vigencia) y la clase muestra una vez por persona (cuenta y celular). No trae tablas de dinero. **Corregido el 2026-12-09:** «¿Desde cuándo vale?» no es de la venta, es de Políticas (al cambiar una regla); la venta no deja elegir desde cuándo vale el paquete, y por eso se quitó también de las secciones 3.2, 7, 11.2 y 17.
- Memorias `luma-reglas-entrega-2` (regalo) y `luma-permisos`.
- Revisión aparte (Opus, xhigh, 2026-12-08): `luma-docs`, `research\revisiones\spec-3-revision-2026-12-08.md`. Cada corrección cita su hallazgo (B, I o M) donde ayuda a encontrarla.

## Decisiones del usuario (2026-12-08, al escribir esta spec)

1. **Tablas nuevas y copia de las ventas del 2** (opción A): las ventas del 2 pasan a las tablas del 3 con su mismo id; las del 2 quedan congeladas y se borran después.
2. **Venta con renglones**: una venta lleva uno o más renglones; los pagos van a la venta entera.
3. **El lugar apartado (regla 14) se define aquí** (datos y carreras); la 3b dibuja sus pantallas. **Nace al llegar a la pantalla de Pago, ya con el paquete elegido**; solo en el camino «sin clases»; uno por alumna.
4. **Corregir una venta** con tres operaciones (corregir formas, rehacer, anular), sin límite de tiempo y con permiso; también las del 2. Desde el 2026-12-22, corregir las formas otro día pide su propio permiso (sección 14).
5. **El reembolso solo devuelve dinero**: no hay «crédito» ligado a la venta. Compensar con clases es Devolver o Ajustar del 2, por su lado.
6. **Corte «desde el último corte»**, con fondo de caja y entradas y retiros de efectivo.
7. **Folios consecutivos sin huecos** con prefijo editable; devoluciones con su propia serie.
8. **Permisos de dinero**: el grupo «Caja» con 7 permisos (sección 14), aprobado tal cual. El 3c suma tres, aprobados el 2026-12-22.
9. Las tres partes del diseño (datos y estados; capa de pagos y carreras; lo de cada paquete, ajustes y dudas), aprobadas.

Al corregir con la revisión (2026-12-08):

10. **«Por revisar»:** una lista de Gerencia donde queda el dinero que no se pudo anotar como una venta normal (sección 7). El 3a deja lista la lectura; **Fable la dibuja con las pantallas del 3b y se construye con el 3b**, porque todo lo que cae ahí viene de la pasarela.
11. **Devolver espera al 3d, salvo anular regresando todo** (cambio del 2026-12-21). El 3c anula una venta de caja **regresando todo el dinero**, en efectivo, terminal o transferencia, con su devolución registrada y su comprobante «D-» (sección 11.2). Esperan al 3d: el corte, el reporte por forma de pago, devolver una parte, devolver a la tarjeta en línea y rehacer a un paquete más barato o a una cortesía. Antes decía: hasta el 3d, Anular solo ofrece «no se cobró» y Rehacer solo a un paquete del mismo precio o más caro; lo de Rehacer sigue igual.
12. **Arranque al estrenar el 3d:** su migración hace un segundo corte de arranque, y el primer corte de verdad pregunta con cuánto arranca la caja (secciones 11.3 y 16).

Decidido por el usuario el 2026-12-21, al planear el 3c (con lo que hacen otros puntos de venta: `luma-docs`, `research\tecnica\anular-ventas-pos-2026-12-21.md`):

13. **Anulada otro día:** el total del día en que se vendió no cambia; se resta el día en que se anula (sección 11.2, «El día del dinero en Caja»).
14. **Una venta que viene de un cambio sí se puede anular**, regresando todo lo que se pagó en las dos (sección 11.2).
15. **En qué forma se regresa:** sale recomendada la misma forma con que se pagó. Solo Gerencia puede elegir otra, con motivo escrito (sección 11.2).

Decidido por el usuario el 2026-12-22, al planear el 3d (`luma-docs`, `research\revisiones\plan-3c3d-estado.md`, «Sesión 6»):

16. **Las 17 respuestas del 3d.** Con Conekta un reembolso **nunca se repite a ciegas** (secciones 6, 7 y 9); no se saca del cajón más efectivo del que dice el sistema; el corte no se cierra si entró algo que la pantalla no vio, hasta revisar otra vez; una forma apagada con movimientos sale en el corte; lo corregido otro día cuenta el día en que se hizo; una devolución que el banco regresa no cambia el día pasado; una que falló no bloquea la venta y se puede pedir otra vez; a los 45 días naturales deja de ofrecerse la tarjeta; el reporte no lleva SPEI (el mismo día se decidió no cobrar por SPEI con la pasarela; quien transfiere le compra a Recepción con «transferencia»); devuelve Gerencia, y Soporte conserva todos sus permisos, también ese (el mismo día primero se dijo que se le quitaba). **La caja se abre cada día y en cada turno** (puede haber 2 o 3 recepcionistas al día): se anota con cuánto empieza el cajón, en su propia pantalla (falta su dibujo), y cada turno cierra con su corte. Donde esta spec dice que el corte arranca con el fondo que dejó el anterior, vale si nadie abrió la caja. Y de la vuelta chica del mismo día (versión `1797927650-94fc`): una venta pagada en línea se devuelve o se anula, pero nunca se corrige ni se cambia.

Lo que el dibujo aprobado de Caja cambia de las secciones 11.2, 13 y 14 (anular con clases reservadas, corregir solo el mismo día, ver las ventas de hoy, el cuadre) está en el plan del 3c, «Dónde el dibujo cambia la spec». El usuario aprobó ese plan el 2026-12-22 y esas secciones ya lo dicen.

---

## 1. Alcance

**Cubre:**

| Paquete | Qué define esta spec |
|---|---|
| 3a · Base del dinero | Tablas, estados, invariantes, capa de pagos con conductor simulado, aviso de la pasarela, entrega de lo comprado, folios y recibos, permisos, ajustes, bitácora, la lectura de «Por revisar», la migración con la copia de las ventas del 2 |
| 3b · La alumna paga | Solo lo de servidor que usa: el lugar apartado (datos, reglas y carreras), el pago tardío, la venta en línea y su vencimiento. Construye además la pantalla de «Por revisar» (decisión 10). **Sus pantallas y estados son de la spec 3b (Fable).** |
| 3c · Caja | Cobrar y dar, recibo e historial, corregir formas, rehacer y anular (también las ventas del 2). Anular puede regresar todo el dinero en caja; lo demás de devolver espera al 3d (decisión 11) |
| 3d · Corte y reembolsos | El corte con su segundo arranque, fondo, entradas y retiros, reporte por forma de pago, reembolsos (una parte, a la tarjeta en línea y los de Rehacer; el de Anular regresando todo ya llegó con el 3c, decisión 11) |
| 3e · Regalo y códigos | La tarjeta de regalo (compra, código, activación) y los códigos de descuento |
| 3f · SPEI, link y sin identificar | CLABE por alumna, link de pago, cola de pagos sin identificar |

**No cubre:** las pantallas (las diseña Fable antes de cada paquete); la spec 3b; Acuity (3g, spec propia); reportes de ingresos (4b); nómina (4c); el café (5; aquí solo su hueco, sección 19); la factura CFDI (sub-proyecto 6; «Pedir factura» de la 3b es un mensaje al estudio).

## 2. Reglas de fondo

1. **Dinero en centavos de peso** (`integer`), solo MXN. Una tarjeta extranjera se cobra en pesos.
2. **Nada se borra y los montos no se editan.** Una corrección es un movimiento nuevo con su motivo y quién la hizo. Los estados solo avanzan por las flechas de la sección 4.
3. **El dinero que llega nunca se pierde.** Un pago confirmado entrega lo comprado aunque la venta estuviera vencida o cancelada (salvo que otra compra en línea suya ya la haya reemplazado: pago de más, sección 7), y en lo que llega por la pasarela una entrega que no se puede hacer no deshace el cobro (en caja, la venta no se hace y se dice el error, como en el 2: la persona está enfrente). Si algo no cuadra (un pago de más, un aviso que no corresponde a nada, un renglón sin entregar), queda en «Por revisar» (sección 7), nunca tirado ni ignorado.
4. **Lo vendido se copia al venderse.** El renglón guarda nombre, clases, vigencia y precios; si después el estudio cambia o deja de vender ese paquete, lo comprado no cambia.
5. **Nunca se guarda el número de tarjeta.** De la pasarela solo la referencia, la marca, los últimos 4 dígitos, la cartera (Apple Pay o Google Pay) y los meses. El cobro con tarjeta pasa por la pieza o la página de la pasarela.
6. **El día del dinero es el de Cancún** (`America/Cancun`, sin horario de verano) en cortes, reportes y recibos.
7. **Todo lo que el estudio pueda querer cambiar es un ajuste** (sección 13), no una constante.
8. **Llamar a la pasarela nunca ocurre a media transacción**: primero se guarda, luego se llama con una clave que impide repetir, luego se anota el resultado (sección 7).

## 3. Datos

Los nombres de tablas y columnas van en inglés, como las del 2 (`package_sale`, `credit_movement`); los valores, en español. La migración de cada paquete crea lo suyo (sección 16).

**Las columnas de quién no llevan llave foránea** (I2): `sale.created_by`, `sale.voided_by`, `payment.registered_by`, `refund.created_by`, `cash_movement.created_by`, `cash_cut.created_by`, `money_review.reviewed_by` (sección 3.8), `unidentified_payment.decided_by` y quién creó y cambió un `discount_code` son `text` con el id de la cuenta, como `package_sale.sold_by` y `credit_movement.actor_id`. Con llave, borrar a alguien del equipo (las pruebas lo hacen) chocaría con los disparadores que impiden editar, y la copia fallaría con un `sold_by` de una cuenta ya borrada.

### 3.1 `sale` · la venta (3a)

| Columna | Qué es |
|---|---|
| `id` uuid PK, **sin valor por omisión** | El `ventaId` que manda la pantalla, como en el 2: la misma venta repetida devuelve la primera |
| `student_id` → `student`, puede ir vacío | A quién se le vende. Solo va vacío en un regalo comprado en caja por alguien sin cuenta |
| `buyer_name` texto (1 a 80), puede ir vacío | Quien compra, si no tiene cuenta. CHECK: `student_id` o `buyer_name` |
| `channel` | `caja` · `en_linea` · `link` |
| `status` | `abierta` · `pagada` · `vencida` · `cancelada` · `anulada` (sección 4) |
| `list_total_cents`, `discount_cents`, `total_cents` | ≥ 0; CHECK `total = lista − descuento`; son la suma de sus renglones (revisión diferida, sección 5.2) |
| `cortesia` boolean | Verdadero solo si **todos** sus renglones son cortesía (M1). CHECK: cortesía ⇒ total 0. Un código del 100 % también da 0 sin ser cortesía |
| `expires_at` | Hasta cuándo espera el pago una venta abierta (en línea o link). Con lugar apartado, el del lugar (sección 8). Una venta de caja nace pagada y no lo usa |
| `created_by` (texto, sin llave), puede ir vacío | Quien la registró; vacío si la hizo la alumna |
| `created_at`, `paid_at`, `closed_at` | Cuándo nació, se pagó, o venció o se canceló. `created_at` **sin valor por omisión**: lleva la hora `now` que pone el servicio, como hoy, porque «Llegó sin reserva» y `ventaHecha` reconocen la venta de una llegada por llevar la misma hora que su reserva (M6) |
| `voided_at`, `voided_by`, `void_kind`, `void_note`, `replaced_by` | La anulación: `void_kind` es `anulada` o `rehecha`; `replaced_by` apunta a la venta nueva si se rehízo |
| `migrated` boolean | `true` en las copiadas del 2 |

Índices: (`student_id`, `created_at`), (`status`, `expires_at`) para el reloj, (`created_at`).

### 3.2 `sale_line` · el renglón (3a)

| Columna | Qué es |
|---|---|
| `id`, `sale_id` → `sale`, `position` | |
| `kind` | `paquete` · `regalo`. **`producto` queda reservado para el café** (hueco, sección 19): no entra al CHECK hasta que se construya |
| `package_type_id` → `package_type` | El tipo que se vendió |
| `name`, `classes` (vacío = ilimitado), `validity_days`, `is_trial` | Copia del tipo al venderse |
| `list_price_cents`, `discount_cents`, `total_cents` | CHECK `0 ≤ descuento ≤ lista` y `total = lista − descuento` |
| `cortesia` boolean | Renglón dado sin cobrar (permiso `paquetes.cortesia`). En uno de cortesía, `discount_cents` = su precio de lista; los reportes separan cortesía de descuento por esta columna (M1) |
| ~~`starts_choice`~~ | **No va** (2026-12-09; es consecuencia y la confirma el plan del 3a): la venta no deja elegir desde cuándo vale. El paquete empieza según las reglas del 2 (hoy, o en la fila si ya tiene otro) al entregarse |
| `package_id` → `student_package`, **único**, puede ir vacío | El paquete que se dio. Se llena una sola vez, al entregar |
| `delivery_issue` texto corto, puede ir vacío | Por qué no se pudo entregar un renglón ya pagado (B5, sección 7). Se llena una sola vez |
| `gift_card_id`, `discount_code_id` | Los suma la migración del 3e |

CHECK: un renglón `regalo` no tiene `package_id`. CHECK: `delivery_issue` lleno ⇒ `package_id` vacío.

### 3.3 `payment` · el pago (3a)

| Columna | Qué es |
|---|---|
| `id` uuid PK | También es la clave que impide cobrar dos veces en la pasarela |
| `sale_id` → `sale` | |
| `method` | `efectivo` · `terminal` · `transferencia` (los tres de caja) · `en_linea` (tarjeta o cartera por la pasarela) · `spei` · `traspaso` (dinero que pasa de una venta rehecha). **`saldo` queda reservado para el café** (hueco) |
| `amount_cents` | > 0 |
| `status` | `pendiente` · `pagado` · `fallido` · `vencido` · `anulado` |
| `provider`, `provider_ref` | `simulado` · `conekta` · `stripe`; vacíos en caja. Único (`provider`, `provider_ref`). CHECK (M11): en `en_linea` y `spei`, `provider` siempre y `provider_ref` siempre que esté `pagado` (nace `pendiente` sin referencia y puede vencer sin llegar a tenerla) |
| `detail` jsonb | Marca, últimos 4, cartera, meses. Nunca el número |
| `failure_code` | El motivo del rechazo, traducido por el conductor |
| `excess` boolean | **Pago de más** (B2): falso al nacer; se pone una sola vez, en la transacción que lo pasa a `pagado`, si su venta ya estaba cubierta o `anulada` (sección 7) |
| `from_payment_id` → `payment` | En un `traspaso`: de qué pago de la venta vieja sale el dinero. CHECK: `traspaso` ⇔ `from_payment_id` lleno |
| `origin_payment_id` → `payment` | En un `traspaso`: el pago donde entró el dinero; en un traspaso de traspaso, el del primero (I3). Así el reembolso a la tarjeta no sigue la cadena |
| `correction_id` uuid | Agrupa una corrección de formas: los anulados y los nuevos llevan el mismo |
| `registered_by` (texto, sin llave), `created_at`, `paid_at`, `closed_at` | Los pagos nuevos de una corrección llevan `paid_at` = la hora de la corrección (I13) |

Los pagos de caja nacen `pagado`. Uno en línea nace `pendiente`. **Una venta tiene a lo más un pago `pendiente`** (único parcial `sale_id` donde `status = 'pendiente'`, B2): al reintentar, el anterior pasa a `vencido` y se llama `cancelarCobro`; si aun así se paga, entra como pago de más.

### 3.4 `refund` · el reembolso (3a la tabla; 3c el de anular regresando todo en caja; 3d lo demás)

| Columna | Qué es |
|---|---|
| `id` uuid PK | Lo pone la pantalla: repetir el envío no crea otro. **En Conekta no impide devolver dos veces**: su reembolso no acepta clave (sección 7) |
| `sale_id`, `sale_line_id` (puede ir vacío) | |
| `payment_id` → `payment` | Obligatorio si es a la pasarela: contra qué pago `en_linea` o `spei` se devuelve. Es de su venta o es el `origin_payment_id` de uno de sus traspasos (I3, sección 5.2) |
| `method` | `efectivo` · `terminal` (devuelto en la terminal del banco; cae en la línea de terminal del corte, I16) · `transferencia` · `pasarela` |
| `amount_cents` | > 0 |
| `status` | `pendiente` · `hecho` · `fallido`. Nace `hecho` en caja y cuando anota un reembolso externo o un contracargo (sección 7) |
| `provider`, `provider_ref`, `failure_code` | El `provider` es el del pago: con él se elige el conductor (sección 6) |
| `classes_effect`, `classes_removed` | `quitar_paquete` · `quitar_clases` (con cuántas) · `dejar`. Se aplica **una sola vez**, al crear el reembolso |
| `retry_of` → `refund`, puede ir vacío | El reembolso `fallido` que este vuelve a pedir, por el mismo monto y en una sola parte; único (3d). CHECK: con `retry_of`, `classes_effect = dejar` (las clases ya se quitaron la primera vez, I16) |
| `note` (1 a 280, obligatoria), `created_by` (texto, sin llave), `created_at`, `done_at` | Al anular regresando el dinero en otra forma, `note` lleva el motivo de esa forma; en la misma forma, la nota de la anulación (que siempre va en `sale.void_note`) |
| `form_reason` (1 a 140, 3d) | Por qué se regresa en otra forma, al devolver sin anular: ahí `note` ya lleva qué pasó |
| `requested_at`, `gateway_before` (3d) | Cuándo se le pidió a la pasarela y qué tenía devuelto antes. Se llenan una vez, antes de llamar: con `requested_at` puesto no se vuelve a pedir |
| `failed_at` (3d) | Cuándo falló o la regresó el banco: ese día vuelve a sumar el dinero |
| `source` (3d) | `sistema` · `externo` (hecho en el panel de la pasarela) · `contracargo` (uno por cobro) |

Un solo reembolso `pendiente` a la pasarela por cobro (único parcial, 3d): dos iguales no se distinguirían.

### 3.5 `cash_movement` · lo que suma el corte (3a)

Es lo único que suma el corte. Un pago en línea no crea movimiento de caja.

| `kind` | Signo | Cuándo nace |
|---|---|---|
| `cobro` | + | Cada pago de caja (`efectivo`, `terminal`, `transferencia`) |
| `cobro_anulado` | − | Al corregir formas o marcar «no se cobró» |
| `devolucion` | − | Reembolso en efectivo, terminal o transferencia |
| `entrada` | + | Efectivo que se mete al cajón, con motivo (solo efectivo) |
| `retiro` | − | Efectivo que se saca, con motivo (por ejemplo, al banco; solo efectivo) |

Columnas: `id`, `kind`, `method` (de caja), `amount_cents` con signo (CHECK por tipo), `payment_id`, `refund_id`, `sale_id`, `note` (obligatoria en entrada, retiro y «no se cobró»), `cut_id` → `cash_cut` (vacío hasta que un corte lo toma; se llena **una sola vez**), `created_by`, `created_at`.

**Dos tablas del 3d al lado, que no son movimientos y no suman como dinero que entró:**

- **`cash_opening` · abrir la caja** (usuario, 2026-12-22). Se cuenta con cuánto empieza el cajón, cada día y en cada turno. `id` (lo pone la pantalla), `counted_cents` (lo contado: es el fondo del corte de ese turno), `before_cents` (el efectivo que ya se había movido sin corte: va dentro de lo contado y no se cuenta dos veces), `expected_cents` (lo que debía haber; vacío si el sistema aún no sabía el fondo), la diferencia con lo que dejó el turno anterior, aparte de la del corte, con su nota si la hay, quién y cuándo, y `cut_id` cuando el corte la cierra. Una sola abierta a la vez.
- **`cash_first_count` · lo primero que contó** (usuario, 2026-12-22). Quien cuenta ve después si cuadra y puede contar otra vez; antes de decírselo se guarda lo primero que puso, con lo que debía haber en ese momento. Vale para el corte **y para abrir la caja**: una fila por persona, forma, turno y momento (`kind`: `apertura` o `corte`), para que lo contado al abrir no tape lo primero del corte. Al abrir solo hay efectivo. Se guarda aunque no coincida y la caja no se abra. No se edita, no se borra, no entra en ninguna cuenta, y ni el corte, ni abrir, ni el reporte lo miran.

### 3.6 `cash_cut` y `cash_cut_line` · el corte (3a la tabla, 3d la operación)

- `cash_cut`: `id` (clave del corte), `number` (consecutivo simple), `kind` (`arranque` · `corte`), `opening_float_cents` (fondo con que arrancó: el que dejó el corte anterior; el primer `corte` después de un `arranque` arranca con el que anota quien lo hace, sección 11.3), `float_left_cents` (lo que se queda en el cajón; en un `corte`, ≥ 0 y ≤ el efectivo contado, M10), `note`, `created_by` (texto, sin llave), `created_at`. No se edita.
- `cash_cut_line`, una por forma de caja con movimientos en el periodo o en `caja.formas`: una forma que se quitó del ajuste y tiene movimientos sigue saliendo (M10). `expected_cents` (lo que dice el sistema), `counted_cents` (lo contado; puede ir vacío en terminal y transferencia, salvo lo que dice la sección 11.3), `difference_cents`.
- Efectivo esperado = fondo con que arrancó + suma de sus movimientos de efectivo. La nota es obligatoria si alguna diferencia no es cero.
- **El fondo se pregunta** si el corte lleva efectivo y ningún `corte` lo ha llevado desde el último arranque; un corte sin efectivo no pregunta y deja el fondo como estaba (3d). El número que se lee cuenta solo los `corte`: el primero de verdad es el 1.
- **Un `arranque`** tiene lo contado igual a lo esperado, aunque salga negativo (pasa si se llevó correcciones de cobros que ya había tomado el arranque anterior), y deja fondo 0. Las revisiones del fondo solo valen para un `corte`: si no, el segundo arranque podría tumbar la migración del 3d.

### 3.7 `receipt` y `folio_counter` · recibos (3a)

- `receipt`: `id`, `kind` (`pago` · `devolucion`), `prefix` (copia del ajuste al emitirse), `number`, único (`kind`, `number`), `sale_id`, `refund_id`, `issued_at`, `snapshot` jsonb (lo que dijo el recibo, sección 10), `status` (`vigente` · `sustituido` · `cancelado`), `replaced_by` → `receipt`.
- `folio_counter`: una fila por `kind` con el siguiente número.

### 3.8 `gateway_event` · avisos de la pasarela (3a)

`id`, `provider`, `event_id` (único por pasarela), `type` (el normalizado, sección 6), `raw` jsonb (sin datos de tarjeta), `received_at`, `processed_at` (vacío hasta que se aplica; sección 7), `result` (`aplicado` · `ignorado` · `no_cuadra` · `error`), `payment_id`, `refund_id`, `note`, `attempts` y `next_try_at` (los reintentos de un aviso en `error`). `ignorado` es solo para lo que no mueve dinero o ya estaba aplicado (sección 7). `result` solo cambia de `error` a `aplicado` o `no_cuadra`, al reintentarse; lo demás se anota una vez, junto con `processed_at`.

**`money_review` · «Por revisar» (3a):** una fila por cada cosa que cae en la lista (sección 7). `id`, `kind` (`aviso_no_cuadra` · `aviso_error` · `pago_de_mas` · `sin_entregar` · `reembolso_fallido` · `reembolso_sin_respuesta`), lo que la causó (`gateway_event_id`, `sale_id`, `sale_line_id`, `payment_id`, `refund_id`, según el caso), `created_at` y el «Ya lo revisé» de Gerencia: `reviewed_by` (texto, sin llave), `reviewed_at`, `review_note` (1 a 280), que se llenan una sola vez. Nace en la misma transacción que su causa; un único parcial por causa sin revisar evita repetirla.

`simulated_charge` (3a): la tabla chica del conductor simulado (referencia, pago, monto, estado). En producción queda vacía.

### 3.9 Cambios a tablas del 2 (migración del 3a)

- `student_package.origin`: suma `venta` (dado por una venta pagada, de cualquier canal) y `regalo` (al activar una tarjeta). `script` y `recepcion` se quedan: los paquetes vendidos en el 2 conservan `recepcion` y su venta los liga.
- `student_package`: suma `voided_at`, `voided_by` (texto, sin llave), `void_reason`. Un paquete anulado no cuenta como vigente en ningún lado, ni para «La clase muestra es una sola vez» (M7). Hace falta la marca porque el Ilimitado no tiene clases que quitar.
- `credit_movement.reason`: suma `anulacion` (clases quitadas al anular o reembolsar). `devolucion` y `ajuste` ya los usa el 2 (`package_adjustment`); el 3 no los estrena.
- `package_sale` y `package_sale_payment`: se congelan (sección 16).

### 3.10 Tablas de los paquetes siguientes

**3c** (no son dinero ni tocan sus tablas):
- `cash_movement_check` · la marca de «¿Cuadra el día?»: `movement_id` PK → `cash_movement`, `checked_by`, `checked_at`. Quitar la marca borra la fila.
- `receipt_email` · cada recibo mandado desde caja: `id` (el del envío), `receipt_id`, `to_email`, `sent_by`, `created_at`, `sent_at`, `error`. `receipt.emailed_at` sigue siendo solo del correo automático en línea.
- `venta_vista` · la hoja que le sale una sola vez a la alumna: `sale_id` PK, `student_id`, `seen_at`.
- `credit_movement` admite la razón `cambio_paquete`: las clases reservadas que pasan de un paquete a otro al cambiar la venta.

**`payment_hold` · el lugar apartado (migración del 3b):** `id`, `class_id`, `reformer_id`, `student_id`, `sale_id`, `expires_at`, `status` (`apartado` · `usado` · `vencido` · `soltado`), `booking_id` (si se usó), `created_at`, `closed_at`. Únicos parciales con `status = 'apartado'`: (`class_id`, `reformer_id`) y (`student_id`).

**3e:**
- `discount_code`: `id`, `code` (único, en mayúsculas), `kind` (`porcentaje` · `monto`), `percent` (1 a 100) o `amount_cents`, `valid_from`, `valid_until`, `max_uses` (vacío = sin tope), `max_uses_per_student` (vacío = sin tope), `package_type_ids` (vacío = todos), `channels`, `active`, quién y cuándo lo creó y lo cambió. Se puede editar: el renglón guarda la copia de lo que valía.
- `discount_code_use`: `id`, `code_id`, `sale_line_id` (único), `student_id`, `status` (`apartado` · `usado` · `liberado`), `created_at`, `closed_at`.
- `gift_card`: `id`, `code` (único, sección 11.4), `sale_line_id` (único), copia del paquete (`package_type_id`, `name`, `classes`, `validity_days`), `buyer_student_id` o `buyer_name`, `status` (`sin_activar` · `activado` · `vencido` · `anulado`), `activate_by` (vacío = sin plazo), `activated_by` → `student`, `activated_at`, `package_id` (único).

**3f:**
- `student_clabe`: `student_id` PK, `provider`, `clabe` (única), `provider_ref`, `created_at`.
- `unidentified_payment`: `id`, `provider`, `provider_ref` (único con `provider`), `amount_cents`, `received_at`, `payer` jsonb (ordenante, banco, clave de rastreo), `clabe`, `status` (`por_asignar` · `asignado` · `devolver` · `devuelto`), `sale_id`, `payment_id`, `decided_by`, `decided_at`, `note`.
- `sale.link_token` (único, imposible de adivinar).

## 4. Estados

**Venta:**

```
abierta ──► pagada ──► anulada
   │          ▲
   ├─► vencida ┤   (si llega el pago tarde)
   └─► cancelada ┘
```

- Una venta de caja nace `pagada` en un solo paso; una en línea o por link nace `abierta`.
- `vencida`: el reloj la cierra al pasar `expires_at`. `cancelada`: Recepción cancela un link, o la alumna deja ese pago para empezar otro.
- Al vencer o cancelarse una venta, sus pagos `pendiente` pasan a `vencido` y se llama `cancelarCobro` (M5). Lo mismo si se paga por otro camino (un SPEI que llega mientras había un cobro con tarjeta pendiente).
- Si llega un pago confirmado a una venta `vencida` o `cancelada`, pasa a `pagada` y entrega (regla 3), salvo la `cancelada` o `vencida` con otra compra en línea suya ya pagada, creada desde la hora más temprana de esta, su creación o su cierre (en la vencida, siempre su creación): esa es pago de más (sección 7, `cobro.pagado`).
- Si llega a una venta ya `pagada` (otro pago la cubrió) o `anulada`, la venta no cambia y no se entrega otra vez: es un **pago de más** (B2, sección 7).
- `anulada` solo sale de `pagada`, con la operación Anular o Rehacer (sección 11.2).
- Un reembolso no cambia el estado de la venta.

**Pago:** `pendiente` → `pagado` · `fallido` · `vencido`; `fallido` o `vencido` → `pagado` si el aviso llega tarde (si su venta ya estaba cubierta, como pago de más); `pagado` → `anulado` solo al corregir formas de caja o al marcar «no se cobró». Un pago en línea pagado no se anula: se reembolsa.

**Reembolso:** `pendiente` → `hecho` · `fallido`. Nace `hecho` en caja y cuando anota un reembolso externo o un contracargo. `hecho` → `fallido` solo con el aviso `reembolso.revertido` de la pasarela (un reembolso que la pasarela regresa, o un contracargo que el estudio gana): su comprobante «D-» queda `cancelado` (sección 7). Un `fallido` se puede volver a pedir como reembolso nuevo, a la pasarela o en caja, siempre con `retry_of` y sin volver a tocar las clases.

## 5. Lo que cuida la base de datos

No basta con el código: la base lo impide.

1. **Disparadores de inmutabilidad**, como el de la `0022`:
   - Ninguna tabla de dinero se borra.
   - Los montos, las copias y quién y cuándo no se editan.
   - Solo cambian `status` y sus columnas de cierre, por las flechas de la sección 4; `package_id`, `provider_ref`, `cut_id`, `processed_at`, `delivery_issue`, las de «Ya lo revisé» de `money_review` y `gift_card.package_id` solo de vacío a lleno, una vez; `gateway_event.result` solo de `error` a `aplicado` o `no_cuadra` (con sus `attempts` y `next_try_at`); `excess` solo en la transacción que pasa el pago a `pagado`.
2. **Revisiones diferidas al final de cada transacción** (disparadores de restricción `DEFERRABLE INITIALLY DEFERRED`, con nombre, para poder revisarlas antes con `SET CONSTRAINTS … IMMEDIATE`, sección 16):
   - **La venta suma sus renglones** (lista, descuento y total; M1): la venta nace antes que sus renglones.
   - Una venta `pagada` suma en pagos `pagado` **sin exceso** (contando los `traspaso` que recibe) exactamente su total (B2).
   - **Dinero disponible** de una venta = pagado (con los pagos de más) − traspasado a otra − reembolsado (sin contar los `fallido`). Nunca es menor que cero. Los pagos de más cuentan aquí para poder reembolsarlos.
   - Un `traspaso` sale de un pago `pagado` de la venta que esta reemplaza (la vieja tiene `replaced_by` = esta venta). Su `origin_payment_id` es el pago de donde sale o, si ese también es un traspaso, el `origin_payment_id` de ese (I3).
   - Un reembolso a la pasarela va contra un pago `en_linea` o `spei` que es de su venta o es el `origin_payment_id` de uno de sus traspasos (I3).
   - Lo reembolsado a la pasarela contra un pago no pasa de su monto, sumando los reembolsos de todas las ventas por las que pasó ese dinero.

   **Que una venta anulada quede con disponible cero lo cuida la operación**, no la base (B3): Anular y Rehacer lo dejan así y una prueba lo comprueba. Si después un reembolso de esa venta queda `fallido`, la venta queda con dinero por devolver y sale en «Por revisar» (sección 7); se resuelve pidiendo otro reembolso o devolviéndolo en caja. Con la revisión en la base, ese aviso se rechazaría para siempre y el reembolso se quedaría `pendiente` aunque no se devolvió.
3. **Únicos:** un paquete sale de un solo renglón; un folio no se repite por tipo; un aviso no se aplica dos veces; un regalo da un solo paquete; un lugar apartado por reformer y por alumna; un solo pago `pendiente` por venta.

## 6. La capa de pagos (3a)

En `src/lib/pagos/`, con un conductor por pasarela. Las llaves van en variables de entorno, nunca en la base. Cambiar de pasarela es escribir otro conductor.

**Qué conductor se usa** (I10): `PAYMENTS_PROVIDER` (como `EMAIL_PROVIDER`) solo decide con cuál se crean los cobros nuevos. Para consultar, cancelar o reembolsar se usa el del `provider` guardado en el pago o el reembolso. Si el estudio cambia de pasarela, las llaves de la anterior se quedan mientras tenga pagos que se puedan reembolsar.

| Función | Recibe | Devuelve |
|---|---|---|
| `crearCobro` | pago (su id es la clave que impide repetir y va también en los metadatos del cobro como `pagoId`), monto, alumna (id, nombre, correo), descripción, vence, forma (`tarjeta` · `spei`) | referencia y lo que necesita la pantalla: datos para la pieza embebida o una dirección a la que mandarla |
| `consultarCobro` | referencia, o el id del pago (busca por `pagoId`) | estado normalizado, por si un aviso se perdió |
| `cancelarCobro` | referencia | si se pudo (no todas lo permiten) |
| `reembolsar` | referencia del pago, monto, id del reembolso | Desde el 3d: `recibido` · `rechazado` · `no_se_sabe`, con su referencia o motivo. **Nunca `hecho`:** eso lo dice una consulta (sección 7) |
| `leerAviso` | cuerpo crudo y encabezados | aviso normalizado o error si la firma no es válida |
| `capacidades` | — | embebido, Apple Pay, Google Pay, meses, SPEI, link, huella de tarjeta, reembolso parcial, parcial a meses y días para reembolsar |

**Aviso normalizado:** `eventoId`, `tipo` (`cobro.pagado` · `cobro.fallido` · `cobro.vencido` · `reembolso.hecho` · `reembolso.fallido` · `reembolso.externo` (hecho fuera del sistema, en el tablero de la pasarela) · `contracargo` · `reembolso.revertido` (un reembolso que la pasarela regresa, o un contracargo que el estudio gana) · `spei.recibido` · `otro`), `referencia`, `pagoId` (nuestro id, de los metadatos), `montoCents`, `moneda`, `detalle` (I8). **Un aviso que mueve dinero nunca es `otro`**: si el conductor no lo sabe traducir, lo marca como de dinero y queda `no_cuadra` (sección 7).

**La clave que impide repetir no dura para siempre** (I10): reintentar con la misma clave solo vale dentro de la ventana de la pasarela (Stripe: 24 h). Pasado ese tiempo, el reloj de pagos primero busca el cobro o el reembolso por nuestro id en los metadatos y solo lo vuelve a pedir si no existe. **Esto vale para cobros. Un reembolso de Conekta no lleva clave** (openapi: `Idempotency-Key` solo está en crear orden, checkout y cargos; `luma-docs`, `conekta-26-preguntas-B.md`, pregunta 20) y no se sabe si se puede buscar por nuestro id: nunca se vuelve a pedir (sección 7).

**Los ajustes solo ofrecen lo que la pasarela sabe hacer** (`capacidades`): sin pasarela elegida, en línea no se ofrece nada.

**Conductor simulado:**
- Guarda su estado en `simulated_charge`.
- Su página de prueba (`/dev/pasarela/[ref]`, solo con el simulado) tiene «Pagar», «Rechazar», «Que venza», «Mandar el aviso dos veces» y «Aviso con otro monto». Cada botón manda un aviso firmado con una llave de prueba **por la misma ruta que la pasarela real**, así que las pruebas recorren el camino de verdad.
- Simula también reembolsos (hecho, fallido, tarde), reembolso externo, contracargo, SPEI recibido (con y sin CLABE conocida) y link.
- **En producción se niega a arrancar** (solo con una variable de prueba explícita), y **aunque esa variable exista**, `/api/pagos/aviso/simulado` y `/dev/pasarela/[ref]` responden 404 (I9). La ruta del aviso solo acepta pasarelas con conductor configurado. La llave de prueba vive en una variable de entorno de las pruebas, no en el repo.

**Un aviso con firma válida no basta para crear dinero** (I9): antes de aplicar un `cobro.pagado` o un `spei.recibido`, el conductor real lo confirma con la pasarela (`consultarCobro`, o la consulta de la transferencia por su referencia; una llamada, fuera de la transacción). Vale igual cuando el reloj de pagos vuelve a aplicar un aviso desde `raw`. Un aviso falso o de otra cuenta no entrega: si la pasarela lo contradice, queda `no_cuadra`, con `processed_at`, y sale en «Por revisar».

## 7. Aviso de la pasarela y entrega (3a)

**Ruta:** `POST /api/pagos/aviso/[proveedor]`.

1. `leerAviso`. Con firma mala: 400 y nada más. Una pasarela sin conductor configurado (y `simulado` en producción): 404.
2. Se guarda en `gateway_event` con `insert … on conflict (provider, event_id) do nothing`, en una transacción corta (B4).
3. Un `cobro.pagado` o un `spei.recibido` se confirma con la pasarela (sección 6), fuera de transacción. Si la pasarela lo contradice: `no_cuadra`, con `processed_at`, y a «Por revisar».
4. Se aplica en otra transacción que **empieza bloqueando esa fila de `gateway_event`** (nadie más la bloquea; después, los candados de la sección 9). Si ya tiene `processed_at`: 200 y nada más. Si no: aplica y anota `processed_at` y `result` **en esa misma transacción**. Si se deshace, el aviso queda sin `processed_at` y el reintento de la pasarela, o el reloj de pagos, lo aplica.
5. Responde 200 aunque lo ignore; 500 solo ante una falla pasajera, para que la pasarela lo reintente. Si falla por algo que no es pasajero (un error del programa), se anota `result = error` en otra transacción, sin `processed_at`, y sale en «Por revisar». El reloj de pagos lo reintenta con espera creciente (`next_try_at`: 5 min, 30 min, 2 h y luego cada 6 h) y con su propio tope por vuelta, para que unos cuantos avisos en `error` no tapen a los nuevos. **«Ya lo revisé» sobre un aviso en `error` lo cierra** (le pone `processed_at`) y ya no se reintenta: si Gerencia lo resolvió a mano, corregir después el programa no debe volver a entregar.

Si el aviso se guardara y se aplicara en una sola cuenta, un reintento después de una falla a medias encontraría el `event_id` y lo daría por visto: dinero cobrado, sin paquete y sin anotar.

**Lo que no cuadra nunca se ignora** (I8): un aviso de dinero (`cobro.*`, `reembolso.*`, `contracargo`) cuyo pago o reembolso no se encuentra por referencia ni por `pagoId`, o que llega a algo que no lo espera, queda `no_cuadra` y sale en «Por revisar». `ignorado` es solo para un aviso ya aplicado, de tipo `otro`, o un `cobro.fallido` o `cobro.vencido` sobre un pago que ya no está `pendiente` (carrera 4: un pagado no retrocede, y no mueve dinero).

**`cobro.pagado`:**
- Busca el pago por referencia o por `pagoId`. Si no lo encuentra, o el monto o la moneda no cuadran: `no_cuadra`, nada cambia y sale en «Por revisar».
- `pendiente`, `fallido` o `vencido` → `pagado`. Si ya estaba `pagado`: ignorado. Si el pago se encontró por `pagoId` y no tenía referencia (se cayó la transacción que la anota), `provider_ref` se llena **en esa misma transacción**: el CHECK de la sección 3.3 lo exige al quedar `pagado`.
- Si su venta estaba `abierta`, `vencida` o `cancelada` y con eso queda cubierta: venta `pagada` y **entrega**, salvo que esté `cancelada` porque la alumna empezó otra compra en línea, o `vencida` porque la dejó vencer, y esa otra (o una posterior) ya esté `pagada` (otra venta suya en línea, `pagada`, con su `created_at` igual o posterior a la más temprana de las dos horas de esta, `created_at` y `closed_at`, porque cada venta lleva la hora en que empezó su petición y no la hora en que se guardó. En la `vencida` siempre es su creación —M1, 2026-12-20—: su cierre lo pone el reloj de pagos y la nueva pudo empezar unos segundos antes. En la `cancelada` —usuario, 2026-12-21— puede ser cualquiera de las dos: con dos aparatos a la vez, la que se paga pudo empezar antes que la que canceló a esta, o antes que esta misma): entonces también es **pago de más**, con `excess`, la venta sigue `cancelada` o `vencida`, nada se entrega ni se reserva y sale en «Por revisar» como `pago_de_mas` (respuestas del usuario, 2026-12-20: A1 la cancelada, M5 la vencida). Sin esa otra compra pagada, se entrega como cualquier pago tardío. Decide el orden en que pasan el candado de la alumna: si el pago tardío se aplica antes de que se pague la otra, se entregan las dos (sin cubrir, anotado). **Tampoco lo cubre** (usuario, 2026-12-21: se anota, no se programa) el caso de tres compras empezadas en la misma espera: la petición de la C empieza primero y se queda esperando a la pasarela (solo la espera si ya tenía otra compra abierta o un pago confirmándose); mientras, desde otro aparato nace la A y la B la cancela; la C termina, cancela a la B y se paga. La C lleva una hora anterior a las dos horas de la A, no cuenta como otra compra, y si llega un pago tardío de la A se entregan las dos. **Y al revés, hacia el lado seguro** (anotado, 2026-12-22): si otra compra nació y se pagó, o quedó cancelada y su pago tardío se aplicó, mientras la petición de esta esperaba a la pasarela, cuenta como la otra aunque no la haya reemplazado: el pago tardío de esta va a «Por revisar» y no se entrega. No se sabe si la pasarela puede cobrar algo cuya cancelación ya confirmó.
- Si su venta ya estaba `pagada` (otro pago la cubrió: un reintento, un link pagado en dos pestañas, dos SPEI) o `anulada`: es un **pago de más** (B2). Entra con `excess = true` por su monto completo, la venta no cambia, no se entrega nada otra vez y sale en «Por revisar».

**`cobro.fallido` y `cobro.vencido`:** solo mueven un pago `pendiente`. Un pago pagado no retrocede.

**`reembolso.hecho` y `reembolso.fallido`** (3d, 2026-12-22): el aviso solo provoca la consulta del cobro (`consultarCobro`); la consulta es la que mueve el reembolso `pendiente`. Al quedar `hecho`, sale su comprobante (sección 10).

**`reembolso.externo` y `contracargo`:** nunca cambian nada solos: quedan `no_cuadra` y salen en «Por revisar» (abajo). **Salvo que sea lo nuestro** (3d): Conekta avisa igual lo que pidió el sistema que lo hecho en su panel. Si hay un reembolso nuestro ya pedido de ese cobro y monto, el aviso solo provoca la consulta que lo confirma; si ya está `hecho` y la pasarela no tiene nada de más, se ignora.

**`reembolso.revertido`** (y un `reembolso.fallido` que llega a un reembolso ya `hecho`): el dinero volvió al estudio. El reembolso pasa de `hecho` a `fallido`, su comprobante «D-» queda `cancelado` y sale en «Por revisar», donde se decide si se devuelve otra vez. Si no encuentra el reembolso: `no_cuadra`.

**Entrega.** **La entrega nunca deshace el cobro** (B5). En la transacción del aviso, primero el pago pasa a `pagado` y la venta a `pagada`; luego se entrega renglón por renglón, con la alumna bloqueada con `lockStudentRow`, **sin exigir cuenta activa**: el paquete es suyo aunque su cuenta esté desactivada. Si un renglón no se puede entregar por una regla del 2 (la clase muestra ya tomada, por cuenta o por celular), queda sin `package_id`, con `delivery_issue`, y sale en «Por revisar» para que Gerencia la reembolse o le dé otra cosa. Solo una falla pasajera (candados, conexión) deshace todo y responde 500. **En caja es distinto:** la entrega va en la misma transacción que el cobro y, si no se puede, la venta no se hace y se dice el error, como en el 2, porque la persona está enfrente.

En orden:
1. Cada renglón `paquete`: se da el paquete con las reglas del 2 (`grantPackageTx` o su sucesora, que recibe a la alumna ya bloqueada, sección 9; con la fila), a partir de **la copia del renglón**, con origen `venta`, y se liga con `package_id`. Si el tipo ya no se vende o cambió, se entrega lo que se compró.
2. Cada renglón `regalo`: nace su `gift_card` (3e).
3. Usos de código `apartado` → `usado` (3e). En un pago tardío, el uso que se había liberado pasa de `liberado` a `usado` aunque el código ya llegó a su tope (regla 3; M4).
4. Folio y recibo (sección 10), si el total es mayor que cero.
5. Si había lugar apartado (3b), sección 8.
6. Bitácora.

**Después de guardar**, por los avisos del 2: el recibo por correo, y el aviso a la alumna si su lugar no se pudo reservar.

**Primero guardar, luego llamar:**
- **Cobrar:** transacción 1, venta y pago `pendiente`; fuera de transacción, `crearCobro` con el id del pago como clave; transacción 2, anota `provider_ref`.
- **Reembolsar** (cambiado el 2026-12-22; una sola llamada por reembolso, porque nada en Conekta protege de pedirlo dos veces):
  1. se consulta el cobro; si la pasarela no contesta, no dice cuánto lleva devuelto, o lleva más de lo anotado, no se crea nada;
  2. transacción 1, reembolso `pendiente`;
  3. transacción 2, corta: `requested_at`, solo si estaba vacío, y lo que ya tenía devuelto;
  4. se llama, **una vez**;
  5. `hecho` solo si una consulta dice que lo devuelto creció justo en ese monto y que nada sigue pendiente; `fallido` solo si la pasarela contestó claramente que no; lo demás sigue `pendiente`. Un 200, un `status` que no conocemos o un aviso no bastan.
- **Cancelar o vencer:** la transacción pasa los pagos `pendiente` a `vencido`; `cancelarCobro` va después, fuera de ella.
- Si el servidor se cae entre un paso y otro, el reloj de pagos (abajo) reintenta **el cobro** con la misma clave, dentro de la ventana de la pasarela (sección 6): no cobra dos veces. **Un reembolso ya pedido no se reintenta:** solo se consulta.

**El reloj de pagos** (I11): los pasos que llaman a la pasarela van en un reloj propio (`pagos.reloj`, cada minuto, con su propio `claim`, un tope de 10 s por llamada y un tope de cosas por vuelta), **no en el de reservas** (`clock.ts`): con la pasarela lenta o caída, el de reservas seguiría sin vencer ofertas ni cerrar clases.
- **Ventas abiertas vencidas** (una venta con lugar apartado vence con su lugar, sección 8): si tiene un pago `pendiente`, primero `consultarCobro`. Si sí se pagó, aplica como un aviso. Si no: pagos `pendiente` → `vencido`, venta `vencida`, usos de código liberados y, si había lugar apartado, se vence en la misma transacción (sección 8, punto 7); luego `cancelarCobro` si se puede. Si la pasarela no responde, la vence igual dos minutos después de su hora; si el pago llega luego, es pago tardío.
- **Pagos sin referencia** después de unos minutos, solo de ventas `abierta` (M5): reintenta `crearCobro` con la misma clave (pasada la ventana, primero busca por `pagoId`), o lo vence con su venta. Nunca reintenta el cobro de una venta que ya no espera.
- **Reembolsos `pendiente` viejos** (cambiado el 2026-12-22): el que nunca se pidió (`requested_at` vacío) se pide por el mismo camino. El ya pedido **solo se consulta**. Si no se puede afirmar que la pasarela lo tiene, sale en «Por revisar» desde la primera vuelta; el que la pasarela sí tiene pendiente, a los 3 días. Una persona lo resuelve mirando el panel de la pasarela, y el sistema consulta antes de anotarlo.
- **Avisos sin `processed_at`** con más de 5 minutos (los que están en `error`, cuando llega su `next_try_at`): los vuelve a aplicar desde `raw` (B4), confirmando antes con la pasarela lo que crea dinero (sección 6).
- Cada cosa en su propia transacción; si una falla, se anota y siguen las demás (como `forEachClass`).

El reloj de reservas solo suma lo que no llama a la pasarela: soltar un lugar apartado que el reloj de pagos no pudo vencer a tiempo (sección 8, punto 7).

### «Por revisar» (decisión 10; B2, B3, B5, I8)

La lista de Gerencia con el dinero que no se pudo anotar como una venta normal. Se ve con `caja.ingresos`. **El 3a deja lista la lectura; la pantalla, y el aviso en el Inicio cuando entra algo nuevo, los dibuja Fable con las pantallas del 3b y se construyen con el 3b**: todo lo que cae aquí viene de la pasarela. Cada cosa es una fila de `money_review` (sección 3.8), que nace en la misma transacción que su causa:

| Qué sale (`kind`) | Cuándo nace |
|---|---|
| `aviso_no_cuadra` | Un aviso queda `no_cuadra`: no encuentra su pago o reembolso, no cuadra el monto, la pasarela lo contradice, o es un `reembolso.externo` o un `contracargo` |
| `aviso_error` | Un aviso queda `error` (sigue reintentándose, sección 7) |
| `pago_de_mas` | Un pago entra con `excess` (también el pago tardío de una compra cancelada o vencida con otra ya pagada, sección 7) |
| `sin_entregar` | Un renglón pagado queda con `delivery_issue` |
| `reembolso_fallido` | Un reembolso queda `fallido`, también por `reembolso.revertido`. Si su venta está anulada, queda con dinero por devolver (B3) |
| `reembolso_sin_respuesta` | El reloj de pagos ve un reembolso ya pedido que no puede afirmar si salió, o uno que lleva más de 3 días pendiente |

- **Nada sale de la lista solo:** sale cuando Gerencia la marca «Ya lo revisé», con nota. Junto a cada cosa, la lista enseña cómo está hoy el dinero (lo que le queda a la venta por devolver, si ya hay otro reembolso que lo vuelve a pedir, si el aviso ya se aplicó), para saber cuándo ya se resolvió. Así no hace falta medir solo cuándo un pago de más quedó devuelto, y lo que se resolvió por fuera (la alumna renunció, se arregló en el tablero de la pasarela) también se puede cerrar.
- **Un `reembolso.externo` o un `contracargo`** se anota como un reembolso `pasarela` ya `hecho` (sin llamar a la pasarela), con su nota y su efecto en clases, en la venta de ese cobro (una venta en línea nunca se rehace, así que el dinero no se mueve de ahí). Así el dinero disponible dice la verdad. Si no cabe (ese dinero ya se devolvió, o el disponible no alcanza), no se anota como reembolso: queda en la nota del «Ya lo revisé», y los ingresos del 4b leen los contracargos de los avisos.
- Devolver pide `caja.reembolsar`; «Ya lo revisé» también, porque cierra algo de dinero (solo Gerencia, sin permiso nuevo).
- Lo que cae aquí deja su frase en la bitácora (sección 15).

## 8. El lugar apartado mientras paga (datos aquí; lo programa el 3b)

Regla 14 de la spec 2A, con las decisiones del usuario del 2026-12-08:

1. **Solo en el camino «sin clases»:** la alumna toca una clase sin paquete con clases disponibles, y la app la lleva a elegir paquete y pagar. Con clases disponibles reserva como en el 2, sin apartar.
2. **Nace al llegar a la pantalla de Pago, ya con el paquete elegido**, junto con la venta abierta, con la clase bloqueada. Dura `minutosApartado` (ajuste, 10), y **la venta vence con él** (`expires_at` = el del lugar; M5). Si su lugar se ocupó mientras elegía, se le dice ahí, antes de meter la tarjeta, y escoge otro.
3. **Una alumna aparta un solo lugar a la vez:** si empieza otro, el anterior pasa a `soltado` y su venta a `cancelada` (con sus pagos `pendiente`, sección 4). Empezar otro bloquea la clase nueva y la del lugar que suelta, ordenadas por id (`lockClasses`), antes que a la alumna (I1).
4. **Cuenta como ocupado**, igual que una oferta de la lista de espera: al reservar, al ofrecer lugares de la fila (2e) y en «podría tomarlo» (`couldTake`). Quien lo apartó no puede apartar ni reservar otro lugar en la misma clase. **Toda función del 2 que trata las ofertas `ofrecida` trata también los lugares apartados** (hoy son 13 archivos: `class-cancel.ts`, `class-move.ts`, `freeze.ts`, `equipo/dia.ts`, `waitlist.ts`, `offers.ts`, `core.ts`, `alumna/horario.ts`…); el plan del 3b los lista con una búsqueda (I12).
5. **Un pago rechazado no lo suelta:** puede reintentar mientras le quede tiempo. Al reintentar, el pago anterior pasa a `vencido` y se llama `cancelarCobro` (una venta tiene un solo pago `pendiente`, sección 3.3); si aun así se paga, entra como pago de más (B2).
6. **Al confirmarse el pago a tiempo:** en la misma transacción de la entrega, el lugar apartado se vuelve reserva (con su paquete nuevo; movimiento `reserva`) y pasa a `usado`. Antes se revisa como al reservar (I12): clase `programada`, reserva abierta (no empezó ni cerró) y la alumna sin otra reserva en esa clase. Si no se cumple, sigue el camino del pago tardío (punto 8).
7. **Al vencer:** primero el reloj de pagos, que consulta si se pagó (sección 7) y, si no, vence pago, venta y lugar en una transacción (M5). Si a los dos minutos de su hora sigue `apartado` (la pasarela o el reloj de pagos fallaron), el reloj de reservas lo suelta solo, sin tocar la venta. En los dos casos, clase por clase y con la clase bloqueada (el mismo camino que las ofertas), pasa a `vencido` y el lugar se ofrece a la fila como cualquier lugar que se libera. Si los dos relojes llegan a la vez, el de pagos encuentra el lugar ya `vencido` y sigue con la venta sin fallar.
8. **Pago tardío** (llega con el lugar ya vencido o soltado): el paquete se entrega siempre, salvo la compra `cancelada` o `vencida` con otra ya pagada, creada desde la hora más temprana de esta, su creación o su cierre (en la vencida, siempre su creación): pago de más (§7, `cobro.pagado`). Se intenta reservar esa clase con las reglas del 2 (reserva abierta, lugar libre, preferencia por el mismo reformer). Si no se puede, se le avisa que su paquete ya está y su lugar no. El texto es de la 3b.
9. **Cancelar una clase o cerrar el día** pasa sus lugares apartados a `soltado`, con aviso a la alumna. Qué pasa con su venta abierta lo decide la spec 3b (I12).
10. **El SPEI (3f) usa lo mismo** con sus minutos (`speiApartaMinutos`; vacío = no aparta).

## 9. Candados y carreras

**Orden único de candados**, en toda operación con dinero (las de reservas del 2 ya van clase → alumna):

1. Caja, compartido (`pg_advisory_xact_lock_shared`): solo lo que crea movimientos de caja.
2. Clases, ordenadas por id (`lockClass`).
3. Alumna (`lockStudentRow` o `lockStudent`).
4. Ventas, ordenadas por id.
5. Pagos y reembolsos.
6. Código o regalo.
7. Contador de folio.

El corte toma el candado de caja **exclusivo** y ningún otro. **Abrir la caja y sacar efectivo, también** (3d): entre que se suma lo ya cobrado y se guarda lo contado no debe entrar un cobro, y dos retiros a la vez no deben pasar los dos. Meter efectivo va con el compartido.

Cómo se cumple (I1):
- **Ventas, pagos y reembolsos se bloquean con `FOR NO KEY UPDATE`**, como clases y alumnas en el 2 (comentario de `core.ts`): con `FOR UPDATE`, cada alta con llave a la venta (renglón, pago, reembolso, movimiento de caja, recibo) chocaría con el candado.
- **Leer primero, bloquear después.** Una operación que no sabe de antemano qué clases o alumnas toca (el aviso, el reloj de pagos, rehacer a otra alumna, empezar otro lugar apartado) primero lee sin candado lo que necesita (pago → venta → lugar apartado → clase), luego bloquea en el orden de arriba y vuelve a leer. Si algo cambió, empieza de nuevo una vez o sigue por el camino del pago tardío.
- **Varias clases:** ordenadas por id (`lockClasses`), antes que a la alumna (sección 8, punto 3).
- **Varias alumnas:** rehacer a otra alumna bloquea a las dos, ordenadas por id. La sucesora de `grantPackageTx` recibe a la alumna ya bloqueada.
- **Caja primero en las tres entradas que venden** (vender, el alta con paquete y «Llegó sin reserva»): quien llama toma el candado de caja compartido antes de `lockClass`. `venderEnTx` no lo toma por dentro: si lo tomara, en «Llegó sin reserva» quedaría caja después de clase, al revés del orden, y con el corte esperando en medio.
- El candado de la fila de `gateway_event` (sección 7) va antes de todos: solo lo toman el aviso y el reloj que lo vuelve a aplicar.

Postgres detecta un interbloqueo e `inBookingTx` reintenta (40P01), pero saldrían errores a la vista y avisos con 500: el orden los evita.

| # | Carrera | Qué pasa | Cómo se cuida |
|---|---|---|---|
| 1 | Doble toque o red caída en caja | Se devuelve la primera venta | Mismo `ventaId` (`ventaHecha` y `unaSolaVez` del 2, ahora sobre `sale`); con otros datos, `VENTA_REPETIDA` |
| 2 | Aviso repetido | Se ignora | `event_id` único |
| 3 | Aviso «pagado» y el reloj venciendo a la vez | El segundo ve lo que dejó el primero; si ya estaba vencido y llega «pagado», entra como pago tardío (o como pago de más si ya se pagó otra compra en línea suya creada desde que se creó esta, sección 7) | Venta y pago bloqueados |
| 4 | Avisos fuera de orden («fallido» después de «pagado») | Se ignora | Un pagado no retrocede |
| 5 | Pago tardío con el lugar ya vencido | Paquete sí; clase solo si el lugar sigue libre | Sección 8, punto 8 |
| 6 | Dos reembolsos a la vez de la misma venta | El segundo ve lo ya devuelto | Venta bloqueada y revisión diferida |
| 7 | Caída entre guardar el reembolso y llamar a la pasarela | Si no se había marcado como pedido, el reloj lo pide; si ya estaba marcado, no se sabe si salió: solo se consulta y va a «Por revisar» | `requested_at`, que se llena una sola vez antes de llamar |
| 8 | Corte mientras se cobra | El corte espera los cobros en curso; los siguientes esperan al corte. Si entró un cobro que la pantalla del corte no enseñó, no se guarda y se dice (I14) | Candado de caja y lo que vio la pantalla (sección 11.3) |
| 9 | Corregir un pago que ya estaba en un corte cerrado | El cerrado no cambia; el negativo cae en el abierto | `cash_movement` nuevo |
| 10 | Último uso de un código, dos compras a la vez | Una se queda sin código y se le dice | Fila del código bloqueada; los `apartado` cuentan |
| 11 | Activar el mismo regalo dos veces o dos personas | Solo una | Fila del regalo bloqueada; `package_id` único |
| 12 | Clase muestra en dos pestañas, o en caja y en línea a la vez | La segunda: «La clase muestra es una sola vez.» | Candado de la alumna, contando las ventas abiertas de muestra y los paquetes de muestra no anulados (y el celular de la 2b). No cuenta ventas `pagada`: una muestra reembolsada con «quitar el paquete» deja su venta `pagada` y no debe seguir frenando |
| 13 | Cambia el precio a media venta | Caja: «El precio de ese paquete cambió…» (2). En línea se cobra lo que decía la venta al abrirse | `precioVisto` y `vio` del 2; copia en el renglón |
| 14 | Anular mientras ella reserva con ese paquete | Gana la primera. Si reservó antes, a quien anula se le avisa que la venta cambió, con esa reserva a la vista; si sigue, la reserva se cancela y se le avisa (sección 11.2); si se anuló, no reserva | Candado de la alumna y lo que vio la pantalla |
| 15 | Servidor viejo vendiendo a media publicación del 3a | Falla a la vista, no se pierde | La tabla del 2 rechaza altas (sección 16) |
| 16 | Dos ventas piden folio a la vez | Sin huecos ni repetidos; si una falla, su número no se gasta | Contador bloqueado en la misma transacción |
| 17 | Cancelar un link mientras ella paga | Gana el pago | Regla 3 |
| 18 | Llega un SPEI y hay dos ventas abiertas de ese monto | Va a la cola | Se aplica solo si cuadra exactamente con una |
| 19 | Dos alumnas apartan el mismo reformer, o una lo aparta mientras otra lo reserva o se lo ofrecen | Solo una | Clase bloqueada en las tres; únicos parciales |
| 20 | Llega el pago de una venta con lugar apartado mientras ella empieza otro lugar | Si ganó el pago, el lugar se vuelve reserva; si ganó el lugar nuevo, entra como pago tardío | Los dos bloquean primero la clase vieja (leer primero, bloquear después) |
| 21 | Rehacer de Ana a Bea mientras Bea reserva, o dos rehaceres cruzados (Ana a Bea y Bea a Ana) | Gana la primera | Candados de las alumnas ordenados por id |
| 22 | Un link pagado en dos pestañas, un reintento que se paga junto con el anterior, o un pago rezagado a una venta anulada | La venta se cubre una vez; el otro entra como pago de más y sale en «Por revisar» | Venta bloqueada, `excess` y un solo pago `pendiente` por venta (B2) |

## 10. Folios y recibos (3a)

- **Consecutivo sin huecos por tipo:** `pago` (prefijo `prefijoPagos`, «L-») y `devolucion` (`prefijoDevoluciones`, «D-»). El número sale de `folio_counter` bloqueado en la misma transacción que cobra o devuelve; si la transacción se deshace, el número no se gasta. No reinicia por año.
- **Cuándo:** al quedar `pagada` una venta con total mayor que cero, y al quedar `hecho` un reembolso. La cortesía y una venta de $0 no llevan recibo.
- **Lo que guarda (`snapshot`):**
  - el estudio: nombre y dirección, más razón social y RFC si el ajuste los trae;
  - folio y fecha (Cancún); alumna o comprador;
  - renglones con precio, descuento y total; formas de pago con monto (y marca y últimos 4 en línea);
  - el IVA según el ajuste del momento; el total.

  Se ve igual siempre, aunque cambien los ajustes o los precios. El `snapshot` lleva su versión (`v: 1`) y se lee con un esquema zod (M11).
- **IVA** (M2): `incluido` (un renglón «Incluye IVA $…»), `desglosado` (subtotal, IVA y total) o `no_mostrar`. Todo en enteros, sin punto flotante: base = total × 100 ÷ (100 + tasa), redondeada al centavo con la mitad hacia arriba; IVA = total − base. Se calcula sobre el total del recibo. El precio no cambia: el IVA solo se enseña. El comprobante «D-» enseña el IVA con el mismo modo.
- **Correcciones:**
  - al corregir formas, el recibo queda `sustituido` por uno nuevo, con folio nuevo y los mismos renglones;
  - al rehacer, el viejo queda `sustituido` por el de la venta nueva; si la nueva es cortesía (sin recibo), el viejo queda `cancelado` (M1);
  - al anular, `cancelado`.
- **Migradas del 2:** reciben folio en la migración, en orden de fecha, con el `snapshot` armado con los datos de ese momento y la fecha de su venta. Ese `snapshot` se arma en SQL, sin el código del recibo, y `reglasDinero` aún no existe cuando corre la migración: usa los prefijos de arranque («L-» y «D-») y los datos del estudio de la fila de Estudio que ya está en `setting`. Una prueba lo lee con el mismo esquema zod del recibo (M11).
- **Mandarlo por correo:** desde caja, al correo que se escoja y las veces que haga falta, con su propio dibujo (usuario, 2026-12-22); en línea, solo al pagar (3b). WhatsApp es del 4a.

## 11. Las operaciones

Los nombres de funciones son de guía; los fija cada plan. Todas: permiso primero (sin permiso, el error de siempre antes de decir si algo existe), una clave que impide repetir, bitácora y candados en el orden de la sección 9.

### 11.1 3a · Base

- La capa de pagos, el aviso, la entrega, el reloj de pagos y los recibos (secciones 6, 7 y 10).
- La tabla `money_review` y la lectura de «Por revisar» (sección 7), sin pantalla: la pantalla llega con el 3b.
- Las tablas, las revisiones de la sección 5, los permisos con su reparto y los ajustes.
- La venta del 2 (`venderEnTx`, `ventaHecha`, `unaSolaVez`) pasa a escribir y leer las tablas nuevas, con la misma entrada y los mismos errores (sección 17).

### 11.2 3c · Caja

**Cobrar y dar** (`paquetes.vender`; la cortesía, `paquetes.cortesia`):
- Es la venta del 2 con la misma entrada: `ventaId`, paquete, pago con `precioVisto` y formas, y `vio`.
- Escribe la venta `pagada`, su renglón, sus pagos (la forma «tarjeta» del 2 es `terminal`), un `cobro` de caja por forma, la entrega, el folio y el recibo.
- Paquetes y clase suelta (la suelta es un paquete más). El regalo en caja llega con el 3e; los códigos, con el 3e.
- La cortesía: renglón y venta en $0, con su precio de lista, sin pagos y sin recibo.

**Recibo e historial:** las compras de una alumna en su ficha (`alumnas.ver`); ver el recibo y mandarlo por correo.

**Corregir las formas de pago:** el mismo día, `caja.corregir`; otro día, `caja.corregir.otros` (usuario, 2026-12-22). Mismo total, otro reparto o otra forma, solo entre formas de caja (los traspasos no se tocan).
- Una forma apagada en Ajustes no se ofrece, salvo la que esa venta ya tenía. El servidor acepta cualquiera de caja, también al vender: el dinero ya se recibió.
- Los pagos viejos quedan `anulado`, nacen los nuevos (mismo `correction_id`, `paid_at` = la hora de la corrección) y en caja entran `cobro_anulado` por los viejos y `cobro` por los nuevos.
- El recibo queda sustituido. Sirve aunque el corte de los viejos ya esté cerrado; el corte lo enseña aparte (sección 11.3).

**Rehacer la venta** (`caja.anular`): otro paquete, otra alumna o los dos.
- Solo si el paquete no se ha usado (usuario, 2026-12-22): sin clases tomadas, faltas ni cancelaciones tarde, y sin ajustes, aunque se hayan deshecho. Una clase que ya empezó y nadie marcó cuenta como usada. **Las reservas a futuro y la lista de espera no lo impiden:** si solo cambia el paquete, pasan al nuevo; si pasa a otra alumna, se cancelan y se avisa. Un paquete con menos clases que las reservadas no se puede escoger.
- No se cambia ni se pasa un paquete vencido, ni uno con pausa aceptada o pedida sin contestar. Tampoco se cambia si el nuevo empezaría hoy y la alumna ya tiene otro corriendo, ni una muestra por un paquete normal si tiene otro en pie. Todos se pueden anular.
- **A otra alumna con el mismo paquete:** se copia como se vendió (nombre, clases, vigencia y total), sin cobrar ni regresar nada, aunque hoy cueste otra cosa.
- Pide además `paquetes.vender` si la venta es pagada, cobre o no una diferencia, `caja.reembolsar` si se devuelve y `paquetes.cortesia` si la nueva es cortesía (M9).
- **Hasta el 3d** (decisión 11), solo a un paquete del mismo precio o más caro: el total de la nueva es mayor o igual que el dinero disponible de la vieja (de cortesía a cortesía también se puede: no mueve dinero). Con el 3d, también a uno más barato o a una cortesía, devolviendo la diferencia.
- En un paso (B1):
  - la vieja queda `anulada` (`rehecha`, `replaced_by`) y su paquete anulado (clases quitadas con `anulacion`; la fila, abajo);
  - nace la nueva, `pagada`. Pasa de la vieja a la nueva lo que se puede usar: **T = mínimo(dinero disponible de la vieja, total de la nueva)**, en pagos `traspaso` (`from_payment_id`, `origin_payment_id`). Se toman los pagos `pagado` de la vieja en este orden: primero los de la pasarela (`en_linea`, `spei`), luego transferencia, terminal y efectivo; cada uno, hasta lo que le queda sin traspasar ni reembolsar. Así, lo que sobra queda en caja y se devuelve fácil;
  - si el total de la nueva es mayor que T, la diferencia se cobra en la nueva con pagos de caja (con su `cobro`);
  - si el disponible de la vieja es mayor que T (solo con el 3d), la diferencia se devuelve **en la venta vieja** (reembolso de la sección 11.3, con `sale_id` = la vieja y `classes_effect = dejar`, porque el paquete viejo ya se anuló con `anulacion`), en la misma operación;
  - al terminar, la vieja queda con disponible cero y la nueva suma exactamente su total.
- Ningún dinero sale ni vuelve a entrar a caja por el traspaso.
- Ejemplo: vieja de $2,100 = $1,000 en efectivo + $1,100 en terminal, rehecha a un paquete de $1,500. Traspasos de $1,100 (terminal) y $400 (efectivo) = $1,500; reembolso de $600 en efectivo en la vieja. Vieja: 2,100 − 1,500 − 600 = 0. Nueva: 1,500. Corte: −$600 de efectivo. Sin el mínimo, la nueva sumaría $2,100 en pagos y la revisión la rechazaría; relajar la revisión a «al menos su total» abriría la puerta a inventar dinero.

**Anular la venta** (`caja.anular`): con las mismas condiciones de no uso. Lo reservado a futuro con ese paquete se cancela y se avisa, y sale de las listas de espera que ya no podría tomar con otro. Si tenía una pausa pedida sin contestar, se le avisa que ya no va.
- La venta queda `anulada`, su paquete anulado, la fila se reacomoda (abajo) y el recibo queda `cancelado`.
- Con el dinero:
  - **«no se cobró»**: el dinero nunca entró, así que sus pagos de caja quedan `anulado` y entra `cobro_anulado` al corte abierto, con nota obligatoria. Solo con pagos de caja de la misma venta (no con traspasos) y solo si la venta no tiene reembolsos (M9);
  - **regresarlo todo** (adelantado al 3c el 2026-12-21, decisión 11): pide además `caja.reembolsar`. Se regresa **todo** el dinero disponible de la venta, en efectivo, terminal o transferencia. Los pagos se quedan `pagado` y nace **un reembolso `hecho` por forma** (`classes_effect = dejar`, porque el paquete ya se anuló con `anulacion`), con su `devolucion` en el corte abierto y su comprobante «D-». Un comprobante lleva una sola forma (sección 10): una venta pagada con dos formas y regresada igual da dos «D-»;
  - regresar **una parte** al anular no existe: o no se cobró, o se regresa todo. Devolver una parte sin anular es del 3d.
- **En qué forma** (decisión 15): sale recomendada la misma con que se pagó, forma por forma; en un `traspaso`, la forma de su pago de origen (`origin_payment_id`). Si lo que se regresa por forma no es lo que se pagó por forma, se pide `caja.reembolsar` y un motivo escrito, que queda en `refund.note`. Visa pide devolver a la misma tarjeta siempre que se pueda y limita el efectivo; Mastercard, American Express y el contrato de la terminal **no se saben** (`research\tecnica\anular-ventas-pos-2026-12-21.md`, parte C). El sistema anota la devolución: no la hace en la terminal ni en el banco.
- **Una venta que viene de un cambio** (decisión 14; reemplaza a M9 en Anular): se anula **solo regresando todo**, lo que se cobró en ella y lo que le llegó por `traspaso`. «No se cobró» no se le ofrece: un `traspaso` no se puede marcar `anulado` (CHECK de la 0030). La venta vieja se queda `anulada` (`rehecha`) y no se reabre.
- **Una venta con dinero de la pasarela** (canal `en_linea` o `link`, un pago `en_linea` o `spei`, o un `traspaso` que viene de uno) no se corrige, no se rehace ni se anula en el 3c. Con el 3d se devuelve a la tarjeta y se anula, pero **nunca se corrige ni se rehace** (usuario, 2026-12-22); hasta entonces, se devuelve desde el panel de Conekta (`RUTA-EJECUCION-3.md`).
- **Una venta con un reembolso** que no quedó `fallido` ya no se corrige, no se rehace ni se anula (decidido por el usuario el 2026-12-20 con el dibujo del 3d, D-70).
- Al terminar, la venta queda con disponible cero (lo cuida la operación, sección 5.2).
- Un regalo ya activado no se anula: es el paquete de otra persona. Va a las dudas de reembolsos.

**El día del dinero en Caja** (decisión 13): el total de un día es la suma de `cash_movement` (`cobro`, `cobro_anulado` y `devolucion`) por el día de Cancún de su `created_at`; `entrada` y `retiro` no cuentan. Así, lo que se anula, se corrige o se regresa otro día se resta (o cambia de forma) el día en que se hace, y el día en que se vendió no cambia; es la misma cuenta del corte y del reporte (sección 11.3). Un `traspaso` no suma: no tiene movimiento de caja.

**La fila** (I17): al anular un paquete que otro espera en fila, el que esperaba pasa a esperar al de adelante del anulado (`follows_id` = el `follows_id` del anulado, o vacío) y `acomodarFila` lo recalcula; si ya no espera a nadie, empieza hoy. `ultimoDeLaFila`, `filaFechas`, `enFila` y `paquetesAlSoltar` dejan fuera los anulados. «Con la función del 2» no basta: esas funciones no saben de anulados, y el de atrás seguiría esperando a que venza uno que ya no existe.

**La fila al cambiar solo el paquete** (usuario, 2026-12-22): el nuevo toma el lugar del viejo; quien esperaba al viejo espera al nuevo, y `acomodarFila` recalcula.

**Candados:** rehacer a otra alumna bloquea a las dos, ordenadas por id (sección 9).

Las ventas copiadas del 2 se corrigen igual. **Con esto se cierra el hueco conocido** de la spec del panel, §8.6.

### 11.3 3d · Corte y reembolsos

**El arranque del 3d** (decisión 12; I5): desde el 3a cada cobro de caja crea su `cobro`, pero el corte llega con el 3d. Para que el primer corte no se lleve de golpe todo lo cobrado desde el 3a (con el cajón vaciado al banco sin ningún `retiro` anotado, y una diferencia enorme que ya no se corrige):
- la migración del 3d hace un segundo corte de `arranque`, ya cuadrado, que se lleva todos los movimientos sin corte hasta ese momento (sección 16);
- **el primer corte de verdad** después de un arranque pregunta con cuánto arranca la caja (el fondo real del cajón; el texto es de Fable) y lo guarda como su `opening_float_cents`. Con fondo 0, daría un sobrante falso.

**Abrir la caja** (`caja.abrir`; usuario, 2026-12-22; su pantalla necesita dibujo):
- Cada turno empieza contando el cajón y cierra con su corte: puede haber varios al día. Lo contado es el fondo de ese corte. La primera vez no hay con qué compararlo.
- Si no es lo que dejó el turno anterior, se avisa antes de guardar para contar otra vez; si así es, se guarda la diferencia aparte, con quién contó, y no se mezcla con la del turno. A quien no hace el corte ni ve los ingresos se le dice que no coincide, sin decirle por cuánto.
- **Queda lo primero que contó al abrir** (usuario, 2026-12-22): si puso $400, se le avisó que no coincidía y volvió a contar $500, la caja abre sin diferencia y queda guardado que la primera vez eran $400 (`cash_first_count`), también si al final nadie la abrió. Solo lo recibe quien tiene `caja.ingresos`, con el corte ya cerrado; dónde se ve necesita dibujo.
- No hay dos abiertas a la vez. Si quedó abierta de ayer, primero se cierra. Una caja abierta se puede cortar aunque no se haya vendido nada.
- **Con la caja sin contar también se cobra** (usuario, 2026-12-22): el cobro queda a nombre de quien lo hizo y el turno está «sin contar», con quién hizo su primer movimiento y a qué hora. Se puede contar después: lo ya cobrado va dentro de lo contado. Si nadie contó, el corte arranca con lo que dejó el anterior y lo dice. No hay un botón que la abra sin contar: no cambiaría ningún número y escondería un faltante de antes.

**Hacer el corte** (`caja.corte`):
- Se anotan lo contado por forma (el efectivo obligatorio; la terminal y la transferencia, si se cuentan), el fondo que se queda (no más que el efectivo contado) y la nota si hay diferencia.
- **La pantalla manda lo que enseñó** (I14): el id del último movimiento que vio (o cuántos eran y su suma). Con el candado de caja exclusivo, el servidor toma todos los `cash_movement` sin corte; si hay alguno que la pantalla no vio (un cobro que entró mientras se contaba), no guarda y lo dice (texto de Fable, por ejemplo «Entró un cobro mientras contabas. Revisa antes de cerrar.»). Hay que volver a ver si cuadra con lo nuevo antes de cerrar (usuario, 2026-12-22). Con el conteo a ciegas, igual: se compara con lo que había al empezar a contar. Si no, calcula lo esperado, guarda el corte y sus líneas y les pone su `cut_id`.
- **Lo corregido sale aparte** (I15): las correcciones de formas y los «no se cobró» del periodo, con quién y de qué folio. Si en el periodo una corrección pasó dinero a terminal o a transferencia, el conteo de esa forma deja de ser opcional en ese corte. Una corrección de un pago que estaba en un corte cerrado sale como «De cortes pasados», para que se entienda la diferencia que deja. No cambia los permisos aprobados: solo que se vea.
- El siguiente corte arranca con el fondo que quedó.
- Recepción ve solo el corte abierto; los pasados, quien tiene `caja.ingresos`.
- **Recepción cuenta a ciegas** (dibujo aprobado, D-70): el servidor no le manda lo esperado, ni el fondo, hasta que manda lo contado. Quien tiene `caja.ingresos` lo ve desde el principio.
- **Contar otra vez se puede, y queda lo primero que contó** (usuario, 2026-12-22): si puso $1,550, vio que faltaban $50 y volvió a contar $1,600, el corte cuadra y queda guardado que la primera vez eran $1,550 (`cash_first_count`). Solo lo recibe quien tiene `caja.ingresos`; dónde se ve necesita dibujo.
- Sin movimientos desde el último corte no hay nada que contar. Sin efectivo, se cuenta al menos una forma.

**Entrada o retiro de efectivo** (`caja.corte`): monto y motivo; cae en el corte abierto. **No se saca más de lo que dice el sistema** (fondo más movimientos; usuario, 2026-12-22): si en el cajón hay más, se anota con «Meter efectivo» o se hace el corte. Mientras nadie abra la caja ni haga el primer corte, el fondo no se sabe: el tope es lo que entró desde el arranque y la salida es abrir la caja o hacer el corte. A quien no tiene `caja.ingresos` no se le dice cuánto hay.

**Reporte por forma de pago** (`caja.ingresos`): por día o rango, días de Cancún, caja y en línea juntos (I13):
- **Formas de caja:** sale de `cash_movement` por su `created_at`: cobrado = `cobro`; corregido o «no se cobró» = `cobro_anulado`; devuelto = `devolucion`. Así reporte y corte dicen lo mismo.
- **En línea,** en su renglón (todo pago que no es de caja ni `traspaso`): pagos `pagado` por `paid_at` y reembolsos a la pasarela por `done_at`. Uno que se hizo y el banco regresó sigue restando su día y vuelve a sumar el de `failed_at` (usuario, 2026-12-22). Lo en línea se concilia contra los depósitos de la pasarela, fuera del corte.
- **Un `traspaso` nunca suma como cobrado:** ese dinero ya se contó cuando entró. Lo mismo vale para los ingresos del 4b.
- Por forma: cobrado, corregido o «no se cobró», devuelto y neto.

**Reembolsar** (`caja.reembolsar`; anular regresando todo en caja ya llegó con el 3c, sección 11.2):
- Monto (parcial o total, hasta el dinero disponible), forma y nota. La forma, como al anular: sale recomendada la misma con que se pagó; otra pide motivo escrito (decisión 15). Si a su tarjeta ya no se puede (pasó el plazo, o solo se puede todo), no se pregunta: lo escribe el sistema.
- Qué pasa con las clases (I16), aplicado una sola vez, al crear el reembolso:
  - **quitar el paquete** (anulado): sus clases reservadas a futuro **se cancelan ahí mismo**, en la misma operación, y **se le avisa a la alumna**; ya no se pide cancelarlas antes desde Clases (cambio del 2026-12-20: lo decidió el usuario al aprobar el dibujo del 3d, `ELECCIONES-P17.md`, versión `1797790680-42f1`, D-70, igual que al anular una venta desde el 2026-12-17). Solo se cancela lo que salió de ese paquete: una clase que usó otro paquete se queda. Si otro paquete lo espera en fila, sigue «La fila» de la sección 11.2;
  - **quitar N clases** (movimiento `anulacion`): no más que las clases libres (saldo sin reservas en pie);
  - **dejarlo**.
- En efectivo, terminal (devuelto en la terminal del banco) o transferencia: nace `hecho`, entra `devolucion` a caja en la línea de su forma y sale comprobante «D-».
- A la tarjeta (con el 3b): nace `pendiente` y sigue la sección 7. Al quedar `hecho`, sale el comprobante y se le avisa a la alumna; en camino, no. El reembolso parcial a la tarjeta solo se ofrece si `capacidades` lo permite (en Conekta, apagado hasta probarlo); si no, efectivo, terminal o transferencia. A los 45 días naturales del pago ya no se ofrece la tarjeta (términos de Conekta, Suplemento de Tarjetas; si valen igual por API no se sabe).
- **Con dos formas,** un reembolso y un «D-» por forma; el efecto en las clases lo lleva uno solo.
- **Un cobro doble** es la única devolución que da el estudio: se devuelve solo el pago de más y el paquete no se toca. Hasta tener su dibujo no se ofrece desde Caja.
- **Con algo devuelto por fuera o un contracargo sin anotar, o si la pasarela no contesta o enseña un estado que no conocemos,** esa venta no se devuelve en ninguna forma, tampoco en efectivo: ese dinero quizá ya salió.
- **Si queda `fallido`:** sale en «Por revisar» y se puede pedir de nuevo (un reembolso nuevo con `retry_of`, que no vuelve a tocar las clases) o devolver en caja, también con `retry_of`, para que la lista enseñe que ya se devolvió. No se puede si después de esa alguien hizo otra devolución de la venta que sigue en pie: el dinero saldría dos veces. Si era de una venta anulada, esa venta queda con dinero por devolver hasta entonces (B3).
- No hay crédito ligado: dar clases es Devolver o Ajustar del 2.

**Lo que el 3d le suma a la caja** (decisión 11): Rehacer puede ir a un paquete más barato o a una cortesía, devolviendo la diferencia en la venta vieja (sección 11.2), y las ventas con dinero de la pasarela ya se pueden anular, devolviendo a la tarjeta (nunca rehacer; usuario, 2026-12-22). Anular regresando todo en caja llegó con el 3c.

### 11.4 3e · Regalo y códigos

**Regalo** (reglas del 2026-11-24, memoria `luma-reglas-entrega-2`):
- **Se regala un paquete, no un monto.** Es un renglón `regalo` en línea (3b) o en caja (`paquetes.vender`). En caja lo puede comprar alguien sin cuenta, solo con su nombre.
- Al pagarse nace la `gift_card` con:
  - un código de 12 caracteres con el alfabeto de Crockford (32 símbolos, sin I, L, O ni U): 60 bits, imposible de adivinar. Al leerlo se acepta O como 0 e I o L como 1 (M3);
  - la copia del paquete;
  - `activate_by` según `regaloDiasParaActivar` (vacío = sin plazo).
- **Quien regala entrega la tarjeta** (imagen, enlace o su WhatsApp); LÜMA no la manda ni la programa.
- **Activar** (la alumna, desde su cuenta, con el código):
  - con la fila del regalo bloqueada nace el paquete, origen `regalo`, y su vigencia empieza ese día (o en fila, con las reglas del 2);
  - los intentos fallidos cuentan como los de un código de entrada (tope por cuenta y por hora, ajuste del 2 si existe; si no, el plan lo pone).
- La clase muestra no se regala.
- Sin activar al vencer su plazo: el reloj lo pasa a `vencido`. Qué pasa con ese dinero es una duda (sección 20).

**Códigos de descuento** (`codigos.editar` para crearlos y cambiarlos):
- Porcentaje o monto, vigencia, usos totales y por alumna, para qué paquetes y en qué canales.
- Al aplicarlo:
  - la fila del código bloqueada;
  - cuenta los usos `apartado` y `usado`;
  - el renglón guarda la copia del descuento;
  - el uso queda `apartado` mientras la venta está abierta y `usado` al pagar.
- El uso se libera si la venta vence, se cancela o se anula; con un reembolso no. Si llega un pago tardío, vuelve a `usado` (sección 7, entrega).
- Un código no hace un descuento mayor que el precio. No se combina con otro en el mismo renglón: uno por renglón.
- El descuento en porcentaje se redondea al centavo, la mitad hacia arriba (M4).
- Una venta en línea que queda en $0 (código del 100 %) se paga y se entrega en el momento, sin llamar a la pasarela y sin recibo (M4).

### 11.5 3f · SPEI, link y sin identificar

**SPEI** (si las dueñas lo quieren):
- Una CLABE por alumna, reutilizable, que se pide a la pasarela la primera vez.
- Al llegar `spei.recibido`: si la CLABE es de una alumna y **exactamente una** venta abierta suya cuadra con el monto, entra como pago `spei` `pagado` y sigue la entrega; si esa venta ya tenía su pago `spei` `pendiente`, se cierra ese en vez de crear otro (M5). Si no, va a la cola.
- El lugar apartado con SPEI usa `speiApartaMinutos`.

**Link de pago** (`paquetes.vender`):
- Recepción arma una venta `abierta` canal `link` para una alumna, con `expires_at` = ahora + `linkHoras`, y copia el enlace para mandarlo desde su WhatsApp (el envío automático es del 4a).
- La alumna paga en la pieza de la pasarela o en su página.
- Cancelarlo deja la venta `cancelada` y llama a `cancelarCobro`. Si el pago llega de todos modos, se entrega (regla 3).

**Pagos sin identificar** (`pagos.asignar`): Gerencia asigna cada uno:
- a una venta abierta de una alumna;
- a una venta nueva que arma ahí;
- o lo marca para devolver (reembolso desde la pasarela o por transferencia).

El dinero asignado nunca se divide entre dos ventas.

Si las dueñas dicen que no a SPEI, queda solo el link.

## 12. Lo que el reloj y el corte no hacen

- El corte no cierra solo: lo hace una persona. La hora sugerida es una duda; si la dan, se puede recordar en el Inicio (dibujo de Fable).
- Un corte no se edita ni se reabre. Un error en él se corrige en el siguiente, con su nota.

## 13. Ajustes

**`reglasDinero`** (clave nueva de `setting`, esquema zod con valores de arranque, editable desde Ajustes del panel; sus pantallas en el paquete que las use):

| Ajuste | Arranca en | Quién lo usa |
|---|---|---|
| `iva.modo` | `incluido` | Recibo (3a) |
| `iva.tasa` | 16 (entero de 0 a 100) | Recibo |
| `recibo.prefijoPagos`, `recibo.prefijoDevoluciones` | «L-», «D-» | Folios |
| `recibo.razonSocial`, `recibo.rfc` | vacíos | Recibo (el nombre y la dirección salen de Estudio) |
| `caja.formas` | efectivo, terminal, transferencia | Caja (3c) |
| `caja.nombreTerminal` | vacío | Caja y corte |
| `enLinea.formas` | solo lo que diga `capacidades` | 3b |
| `enLinea.minutosCobro` | 30 | Cuánto espera una venta en línea sin lugar apartado (con lugar apartado, vence con él) |
| `linkHoras` | 48 | 3f |
| `speiApartaMinutos` | vacío (no aparta) | 3f |
| `regaloDiasParaActivar` | vacío (sin plazo) | 3e |

**`reglasReservas.minutosApartado`** = 10: va en `reglasReservas`, como dice la regla 14 de la 2A.

**Ajustes › Cobros y recibos** (usuario, 2026-12-22) edita `iva`, `recibo.prefijoPagos`, `razonSocial` (hasta 80 letras), `rfc`, `caja.formas` y `caja.nombreTerminal` (hasta 24); pide `cobros.editar`. **Ajustes › Paquetes:** hasta 10 a la venta, contando la muestra y la suelta, con nombres de hasta 30 letras; los más largos que ya existen no se tocan.

**No son ajustes, son datos:** los precios y lo que se vende (Ajustes › Paquetes, 2b) y los códigos (su tabla).

Cambiar un ajuste nunca cambia un recibo ya emitido ni una venta ya abierta: las dos guardan su copia.

## 14. Permisos

Aprobados por el usuario el 2026-12-08. Grupo nuevo **«Caja»**:

| Clave | Nombre | Gerencia | Recepción | Coach |
|---|---|---|---|---|
| `caja.hoy` | Ver las ventas de hoy, sin el total (3c) | sí | sí | no |
| `caja.corregir` | Corregir cómo pagó, el mismo día | sí | sí | no |
| `caja.corregir.otros` | Corregir ventas de otros días (3c) | sí | no | no |
| `cobros.editar` | Cambiar los cobros y recibos (3c) | sí | no | no |
| `caja.anular` | Cambiar o anular una venta | sí | no | no |
| `caja.reembolsar` | Devolver dinero | sí | no | no |
| `caja.abrir` | Contar con cuánto empieza la caja en cada turno (3d; usuario, 2026-12-22). Su nombre y su texto en Permisos necesitan dibujo | sí | sí | no |
| `caja.corte` | Hacer el corte, el fondo y las entradas y retiros de efectivo | sí | sí | no |
| `caja.ingresos` | Ver todas las ventas y el total (también los cortes pasados y el reporte por forma de pago, 3d) | sí | no | no |
| `codigos.editar` | Crear y cambiar códigos de descuento | sí | no | no |
| `pagos.asignar` | Asignar los pagos sin identificar | sí | no | no |

- **`paquetes.vender`** (Gerencia y Recepción) pasa a llamarse «Cobrar y dar un paquete», sin cambiar su clave. También cubre el link de pago, el regalo en caja y vender con código.
- **`paquetes.cortesia`** (Gerencia) no cambia.
- Recepción ve las compras de cada alumna en su ficha con `alumnas.ver`, y desde ahí abre ventas de cualquier día, sin totales (usuario, 2026-12-22).
- **Rehacer** pide, además de `caja.anular`, `paquetes.vender` si la venta es pagada, `caja.reembolsar` si devuelve y `paquetes.cortesia` si la nueva es cortesía; Anular regresando el dinero pide `caja.reembolsar` (M9), también para regresarlo en otra forma (decisión 15). Con permisos por persona, alguien con solo `caja.anular` no debe poder devolver dinero.
- **«Por revisar»** (sección 7) se ve con `caja.ingresos`; devolver y «Ya lo revisé» piden `caja.reembolsar`. No hace falta un permiso nuevo.
- `caja.reembolsar` se usa desde el 3c, para anular regresando todo (decisión 11, 2026-12-21); lo demás de devolver, desde el 3d. Se creó con los demás en el 3a y ya está repartido a Gerencia. Soporte lo conserva (usuario, 2026-12-22).
- **Reparto:** plantillas por puesto (los puestos ya son datos, spec del panel, parte 1) y, una vez, a las cuentas que ya existen, con un lote en `scripts/release.ts`, como `LOTE_ALUMNAS`. **`caja.abrir`** llega con el 3d, con su propio lote: a quien en ese momento puede hacer el corte y a nadie más, también a un puesto agregado y a una cuenta con permisos propios. Soporte lo tiene.
- Al programarlos se anotan en la memoria `luma-permisos`.

## 15. Bitácora y lo que ve cada quien

- **Bitácora:** cada operación con dinero deja su frase en `audit_log` («Lo que ha pasado»). Por ejemplo: «Le vendió 8 clases a Ana · $… en efectivo», «Corrigió las formas de pago de L-0042», «Anuló L-0042», «Devolvió $… a Ana (D-0007)», «Hizo el corte 12: diferencia de $… en efectivo», «Retiró $… del cajón: al banco», «Creó el código BIENVENIDA», «Asignó un SPEI de $… a Ana», «Llegó un pago de más de $… de Ana» (sistema), «Revisó el aviso de la pasarela: …». Las tablas de dinero, que no se editan, son el libro de cuentas; la bitácora es para leerlo en llano.
- **La alumna:**
  - sus compras, recibos y reembolsos en «Pagos y recibos» (3b);
  - un paquete anulado o un reembolso con clases quitadas sale en «Tus movimientos»;
  - al venderle en caja, también una cortesía, un aviso en su celular y en la campana, y una hoja que sale una sola vez (usuario, 2026-12-22);
  - si al anular o pasar la venta se le cancela algo, un aviso, también por correo si no lo apagó;
  - en «Tus movimientos», «Compraste» con el precio en lo vendido en el estudio;
  - por correo, además, el recibo cuando ella paga en línea o cuando caja se lo manda.

## 16. Migraciones

**Número:** el que siga a la última unida a `reservas-2` cuando se programe (hoy vienen la `0023` de la 2b y la de los puestos). La regla de la ruta se mantiene: la segunda rama en unirse regenera la suya.

### Migración del 3a (esquema y datos)

1. Crea `sale`, `sale_line`, `payment`, `refund`, `cash_movement`, `cash_cut`, `cash_cut_line`, `receipt`, `folio_counter`, `gateway_event`, `money_review` y `simulated_charge`, con sus CHECK, únicos, disparadores de inmutabilidad y revisiones diferidas (con nombre).
2. Cambia `student_package` (orígenes y marca de anulado) y `credit_movement` (razón `anulacion`).
3. **Congela y bloquea las tablas del 2, antes de copiar** (B6): su disparador pasa a rechazar también las altas, con «La caja cambió: vuelve a abrir «Vender paquete».», y se bloquean con `LOCK TABLE "package_sale", "package_sale_payment" IN SHARE ROW EXCLUSIVE MODE`. Desde ahí, una venta del servidor viejo espera a que termine la migración y luego la rechaza el disparador: falla a la vista en vez de perderse. Si se congelara después de copiar, una venta guardada entre la comprobación y el congelado quedaría solo en la tabla vieja, fuera de los cortes, y se perdería al borrarla.
4. **Copia las ventas del 2**, en orden (`created_at`, `id`):
   - una `sale` por `package_sale`, con el mismo `id`: canal `caja`, `pagada`, `migrated = true`, `paid_at = created_at`, `created_by = sold_by` tal cual (sin llave, aunque la cuenta ya no exista; sección 3);
   - un `sale_line` con la copia del paquete que se dio (`student_package`: nombre, clases, vigencia) y el `package_id`;
   - el precio de lista y el total de `package_sale`; la cortesía, como renglón en $0 con su precio de lista y `discount_cents` igual a él (M1);
   - un `payment` `pagado` por cada `package_sale_payment`, **con su mismo id** (M11; `tarjeta` pasa a `terminal`), y su `cobro` de caja.
5. **Corte de arranque:** un `cash_cut` de tipo `arranque`, ya cuadrado (contado = esperado, fondo 0), se lleva todos esos cobros. Así el primer corte real empieza limpio.
6. **Folios** a las ventas copiadas con total mayor que cero, en el mismo orden, y `folio_counter` al siguiente (sección 10, «Migradas del 2»).
7. **Revisión y comprobación** (I6):
   - `SET CONSTRAINTS <las revisiones diferidas del 3a, por nombre> IMMEDIATE;`: lo copiado se revisa ahí y no quedan eventos pendientes para lo que siga en el lote;
   - cuántas ventas, cuántos pagos y las sumas por forma deben coincidir con las tablas del 2, y venta por venta, la suma de sus pagos debe ser su total y una cortesía no debe tener pagos (el 2 nunca lo revisó en la base). Si no, `RAISE` **con los ids que fallan** y la migración entera se deshace.
8. Las tablas del 2 no se borran en esta migración: lo hace una posterior, una vez comprobada la copia en producción (a más tardar con la del 3g).

**El paso de datos (3 a 7) va al final del archivo**, después de todo el DDL (I6): el migrador de drizzle (0.45.4) corre todas las migraciones pendientes en una sola transacción, y un `ALTER TABLE` posterior sobre `sale`, `payment`, `refund` o `cash_movement` con revisiones pendientes falla con «cannot ALTER TABLE … because it has pending trigger events», sea del mismo archivo o de otra migración del mismo lote.

**La publicación del 3a** (I7):
- El código del 3a que escribe en las tablas nuevas sale en **la misma publicación** que esta migración (`pnpm release` la corre antes de que arranque el código nuevo).
- **Solo hacia adelante.** Antes de publicar, la migración y el código nuevo se prueban sobre una copia restaurada de un respaldo de producción. Si el código nuevo falla, se corrige hacia adelante: no se regresa al anterior, que ya no puede vender con las tablas congeladas.
- `packageSale` y `packageSalePayment` se quedan en `src/db/schema` hasta la migración que las borra: si se quitan antes, `drizzle-kit generate` mete un `DROP TABLE` en la del 3a, al revés del paso 8.
- Las pruebas que dan de alta en `package_sale` (`tests/equipo-ventas.test.ts`, `tests/equipo-llegada.test.ts`, `tests/panel-alumnas-esquema.test.ts`, `tests/pg/panel-alumnas.pg.test.ts`) pasan a las tablas nuevas o prueban el congelado.
- El servidor viejo no traduce el error del disparador: la persona ve el error general, no «La caja cambió…». Basta con que falle a la vista.

### Las de los paquetes siguientes

- **3b:** `payment_hold`.
- **3c:** `cash_movement_check`, `receipt_email`, `venta_vista` y la razón `cambio_paquete` (sección 3.10). Marca como vistas las ventas de caja que ya existen y las cortesías Ilimitadas de antes, para que a nadie le salga una hoja de una compra vieja.
- **3d** (decisión 12; I5): un segundo corte de `arranque`, ya cuadrado (contado = esperado, fondo 0), con el candado de caja exclusivo, que se lleva todos los movimientos sin corte hasta ese momento. El primer corte real con efectivo pregunta el fondo (sección 11.3). Crea `cash_opening` y `cash_first_count` (sección 3.5), suma a `refund` las columnas y los únicos de la sección 3.4, y una revisión diferida que cuida las cuentas de cada `corte`.
- **3e:** `discount_code`, `discount_code_use`, `gift_card`, y en `sale_line` las columnas `gift_card_id` y `discount_code_id`.
- **3f:** `student_clabe`, `unidentified_payment` y `sale.link_token`.

Cada una con su prueba en Postgres real.

## 17. Encaje con el dinero del 2

**Hoy no cambia nada del 2.** Al programar el 3a:

- **La venta del 2 sigue igual por fuera:**
  - `venderPaqueteAction` y las otras dos entradas que venden (el alta con paquete y «Llegó sin reserva») conservan su entrada, sus textos y sus errores (`PRECIO_CAMBIO`, `PAGOS_NO_SUMAN`, `PAGOS_REPETIDOS`, `VENTA_REPETIDA`, «Ese paquete ya no se vende.», «La clase muestra es una sola vez.», y los dos de la 2b: `PAQUETE_CAMBIO`, «Ese paquete cambió. Revísalo antes de seguir.», y el de la muestra tomada con otra cuenta, `muestraOtraCuenta`; M6);
  - por dentro escriben las tablas nuevas;
  - quien llama toma el candado de caja compartido antes de `lockClass`; `venderEnTx` no lo toma por dentro (sección 9).
- **La forma «tarjeta» de la pantalla del 2 es `terminal`** en las tablas. El texto en pantalla no cambia. `ventaHecha`, que compara las formas de pago de una venta repetida, lee `tarjeta` como `terminal`.
- **`sale.created_at` lleva la hora `now` del servicio** (sección 3.1): `llegada.ts` y `ventaHecha` reconocen la venta de una llegada por llevar la misma hora que su reserva.
- **Los lectores de ventas pasan a las tablas nuevas.** En `6ece967` leen `package_sale` y `package_sale_payment`: `src/lib/equipo/ventas.ts`, `historial.ts` y `llegada.ts`. `inicio/ultimo.ts` solo usa `sinElCobro`, que en la 2b se mueve; `saldo.ts`, `alumna/movimientos.ts` y `booking/notas.ts` no las leen (M6). El plan del 3a rehace la búsqueda sobre la `reservas-2` de ese día.
- **Los lectores de paquetes vigentes** (horario, reservar, ficha, Inicio, filas, `couldTake`) dejan fuera los paquetes anulados. El plan los lista con una búsqueda; es el cambio más extendido del 3a. Entre ellos:
  - «La clase muestra es una sola vez» (`grantPackageTx` y `muestraConMismoCelular` de la 2b): un paquete de muestra anulado no cuenta (M7);
  - la fila (`ultimoDeLaFila`, `filaFechas`, `enFila`, `paquetesAlSoltar`, `acomodarFila`), sección 11.2 (I17).
- **`package_adjustment`** (devolver y ajustar) sigue igual: no mueve dinero y no entra al corte. Devolver una clase y Ajustar no aceptan un paquete anulado («Ese paquete se anuló.», texto de Fable; M8); va en la lista de lectores del plan del 3a.
- **Un paquete de $0 no se vende,** solo se da como cortesía (regla del 2).
- **La 2b** agrega `vio` a la venta: pasa tal cual (2026-12-09: sin «¿Desde cuándo vale?», que es de Políticas).
- **`vio` es obligatorio desde Ajustes C4** (2026-12-13): las tres entradas que venden lo piden siempre y el servidor lo compara con el paquete de hoy (`PAQUETE_CAMBIO`). El plan del 3a no lo regresa a opcional.
- **Las dudas del 2 que esta spec resuelve:** «Deshacer una venta» (sección 11.2) y «Formas de pago en mostrador» (ya decidido: varias a la vez; aquí solo se suma qué terminal).

## 18. Pruebas

- **Postgres real** (como la `0022`), cada carrera de la sección 9 con dos conexiones a la vez, más:
  - la migración del 3a sobre una base con ventas del 2: cortesía, pagos mixtos, varias alumnas y fila de paquetes;
  - las sumas iguales y el corte de arranque cuadrado;
  - una alta en `package_sale` rechazada después de migrar, y una venta del servidor viejo **a media migración** que espera y luego se rechaza (B6);
  - la migración del 3a seguida, en el mismo lote, de otra con un `ALTER TABLE` sobre `sale` (I6), y una venta del 2 que no suma, rechazada con su id;
  - las revisiones diferidas rechazando una venta que no suma, un reembolso de más, un traspaso desde una venta ajena y un reembolso a la tarjeta de otra venta (I3);
  - anular regresando todo (3c): en la misma forma, repartida, en otra forma con su motivo, una venta que viene de un cambio, una de otro día (el total de aquel día no cambia) y dos a la vez sobre la misma venta;
  - rehacer de $2,100 mixto a $1,500 y luego reembolsar todo; rehacer después de un reembolso parcial; rehacer a uno más caro (B1);
  - un pago tardío a una venta ya pagada y a una anulada: pago de más, en «Por revisar» (B2);
  - un pago tardío a una venta en línea cancelada o vencida con otra compra en línea suya ya pagada, creada desde la hora más temprana de esta, su creación o su cierre (en la vencida, siempre su creación): pago de más, sin entregar, en «Por revisar»; una compra de caja no cuenta (A1, M5, M1). Con la vencida, la otra creada unos segundos antes de que el reloj la cierre; con la cancelada, dos aparatos a la vez y la petición que empezó antes guardada después (usuario, 2026-12-21);
  - un reembolso a la tarjeta de una venta anulada que queda `fallido`: se anota y sale en «Por revisar» (B3); y uno `hecho` que la pasarela revierte;
  - un contracargo sobre dinero que ya pasó a otra venta al rehacer, y uno que ya no cabe;
  - un aviso en `error` que Gerencia cierra con «Ya lo revisé» y ya no se reintenta;
  - el segundo arranque del 3d con correcciones de cobros que ya se llevó el primero (efectivo esperado negativo);
  - un aviso cuya aplicación falla a medias: el reintento lo aplica (B4);
  - un pago que llega con la cuenta desactivada (se entrega) y una muestra ya tomada (`delivery_issue`, el cobro se queda) (B5);
  - anular el paquete de en medio de una fila de tres, con reservas en el de atrás (I17);
  - un cobro que entra mientras se cuenta el corte (I14).
- **Unidad:** estados (toda flecha permitida y las prohibidas), IVA (redondeos en enteros), folios, códigos (porcentaje y monto, topes, redondeo), código del regalo (alfabeto y lectura), entrega a partir de la copia, el `snapshot` de un recibo migrado leído con su esquema.
- **Navegador con el conductor simulado:** cobrar, rechazar, vencer, aviso doble, aviso con otro monto, pago tardío, pago de más, reembolso hecho y fallido, reembolso externo y contracargo, link, SPEI con y sin CLABE.
- **En producción**, `/api/pagos/aviso/simulado` y `/dev/pasarela/[ref]` responden 404 aunque exista la variable de prueba (I9).
- **Casos para romper de Fable en xhigh** en 3c, 3d, 3e y 3f (tabla de `CLAUDE.md`). El 3a no lleva casos propios: los cubre el 3c, el primero que usa sus reglas (`PAQUETES-3-4-5.md` §1).

## 19. El hueco del café

**No se sabe si va el café** (UMAMI, sub-proyecto 5). Esta spec deja marcado, sin construir:

- `sale_line.kind = 'producto'` y `payment.method = 'saldo'` (monedero): reservados. Sumarlos es cambiar un CHECK, no rehacer tablas.
- **Corte aparte** si el café factura con otro RFC: haría falta una columna «caja» (`estudio` o `cafe`) en `cash_movement` y `cash_cut`, con `estudio` como valor de arranque. No se crea hasta saberlo.
- El monedero (saldo en pesos) **no** se construye en el 3. Los reembolsos devuelven dinero, sin crédito (decisión 5).

## 20. Dudas para las dueñas

**No se decidieron aquí.** **Ya pasaron a la sección 11 de la spec 2A** (la lista única) al unir esta spec a `reservas-2`, el 2026-12-09: las nuevas, en «Salieron de la spec 3, el dinero»; a las marcadas con † se les sumó lo nuevo donde ya estaban. Una respuesta de las dueñas se anota allá; esta tabla queda como referencia de qué frena cada una.

| # | Duda | Qué frena |
|---|---|---|
| 1 | **Pasarela** (Conekta o Stripe) y su alta aprobada, con los datos fiscales y la cuenta bancaria del estudio. **La promoción de Conekta («Arranca 2027») pide la cuenta aprobada a más tardar el 2027-01-15** (altas aprobadas desde el 2026-11-24; una vez por RFC; tiene tope de volumen mensual) | 3b, 3f y devolver a tarjeta (3d) |
| 2 | **Cobro dentro de la pantalla:** la promoción cubre Checkout, Link de pago o plugin; por API o SDK se cobra el precio normal, y los términos no nombran el Checkout embebido. Hay que preguntárselo a Conekta. Si no entra: mandarla a la página de Conekta, o precio normal | Spec 3b (la pantalla de Pago, dentro o fuera) |
| 3 | **SPEI** sí o no; cuánto tarda en confirmarse (ninguna pasarela lo publica) y si la transferencia aparta lugar y por cuánto | Plan del 3f |
| 4 | **Apple Pay y Google Pay** † (si los ofrecen). **Apple Pay en computadora:** la 2A dice que solo sale en Safari; Conekta documenta, en Chrome, Edge y Firefox, pagar escaneando un código con el iPhone; Stripe pide registrar el dominio. Además, las pruebas de carteras de Conekta solo se hacen con tarjetas reales | Spec 3b |
| 5 | **Meses sin intereses:** en Conekta se activan con un ejecutivo, no entran en la promoción y la sobretasa la paga el estudio | Spec 3b |
| 6 | **Clase muestra:** qué tan estricta † (solo Stripe confirmó la huella de tarjeta; la 2b ya la limita por cuenta y por celular) | Spec 3b |
| 7 | **IVA en el recibo:** incluido, desglosado o sin mostrar, y la tasa; con su contador (régimen, retenciones de plataformas, factura de paquetes prepagados) | Nada: arranca como ajuste en «incluido, 16 %» |
| 8 | **Reembolsos:** si los hay (la web dice hoy que las clases no son reembolsables), en qué casos, qué pasa con las clases que quedan y si un regalo ya activado se devuelve. Quién autoriza ya está en los permisos (solo Gerencia) | Plan del 3d |
| 9 | **Corte:** a qué hora, quién lo hace y si dejan fondo en el cajón | Nada (el dibujo de Fable del 3d) |
| 10 | **Regalo:** plazo para activarlo; si choca con «no transferibles»; regalar desde el horario †; qué pasa con el dinero si no se activa a tiempo; si quien lo compra lo puede activar para sí | Plan del 3e |
| 11 | **Descuentos:** cuáles darían (porcentaje o monto, a quién); si se combinan con otros; si valen para la clase muestra; si Recepción puede poner un descuento a mano en caja (hoy no: solo códigos y cortesía) | Plan del 3e (y el 4e) |
| 12 | **Formas de pago en mostrador** † (ya decidido: varias a la vez) **y qué terminal** usan (BBVA o Clip; solo se registra, no se conecta) | Nada (ajuste) |
| 13 | **Datos del recibo:** razón social, RFC y dirección que debe llevar | Nada (ajuste) |
| 14 | **Si va el café** (y su RFC): hueco marcado en la sección 19 | Solo el 5 |

**Pendientes de pagos que esta spec deja anotados** (ya están en la sección 11 de la 2A desde el 2026-12-09): **SPEI** (duda 3), **Apple Pay en computadora** (duda 4) y **la fecha de Conekta** (duda 1).

## 21. Para quien escriba los planes

- **Orden:**
  - el 3a primero (Opus xhigh el plan, Opus high el código), después de la ola 4 (migración);
  - el 3c con el panel del 2 construido (decisión 11, cambiada el 2026-12-21): Anular con «no se cobró» o regresando todo en efectivo, terminal o transferencia, con su comprobante «D-»; Rehacer solo a un paquete del mismo precio o más caro;
  - el 3d con caja: el corte, el reporte por forma de pago, devolver una parte, devolver a la tarjeta en línea (con el 3b) y rehacer a un paquete más barato o a una cortesía; reusa el reembolso en caja del 3c y su migración hace el segundo arranque (decisión 12);
  - el 3e vendido en caja sin pasarela;
  - el 3b y el 3f con la pasarela; el 3b construye además la pantalla de «Por revisar» y su aviso en el Inicio (decisión 10).

  Así lo dice `PAQUETES-3-4-5.md` §6, con los cambios de las decisiones 10 a 12.
- **El plan del 3a:**
  - lista con una búsqueda todos los lectores de `package_sale`, `package_sale_payment` y de «paquetes vigentes» (sección 17, con la muestra, la fila y Devolver y Ajustar);
  - prueba la migración en Postgres real con datos del 2 antes de cualquier otra tarea, y sobre una copia restaurada de un respaldo de producción antes de publicar (sección 16, «La publicación del 3a»);
  - deja el conductor simulado y su página antes de tocar la caja;
  - el reloj de pagos va aparte del de reservas (sección 7).
- **La spec 3b (Fable)** parte de las secciones 3, 4, 6, 7 y 8: lugar apartado, pago tardío, venta en línea, lo que la pasarela sabe hacer y «Por revisar». Al escribirla, Fable revisa la interfaz de la capa de pagos (sección 6) y puede proponer cambios. Decide también qué pasa con la venta abierta de un lugar apartado cuya clase se cancela (sección 8, punto 9). Su plan lista con una búsqueda las funciones del 2 que tratan las ofertas `ofrecida`, para que traten también los lugares apartados (sección 8, punto 4).
- **Las pantallas** (Caja, corte con su arranque, reembolsos, códigos, regalo en el panel, pagos sin identificar, «Por revisar») las diseña Fable antes de cada paquete; esta spec no las dibuja. Los textos nuevos que pide esta spec también son suyos: «¿Con cuánto arranca la caja?», «Entró un cobro mientras contabas…» y «Ese paquete se anuló.».
