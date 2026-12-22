# Spec 3b · La alumna paga

**Fecha:** 2026-12-16. **Rama:** `reservas-spec-3b` (worktree `r-spec-3b`), sin unir. **Escrita con:** Fable, xhigh. **Estado:** **aprobada por el usuario el 2026-12-16**; revisada en un agente aparte (Opus, high: 1 bloqueante, 11 importantes y 10 menores, todos aplicados; `luma-docs`, `research\revisiones\spec-3b-revision-2026-12-16.md`).

Es la «spec 3b» de `PAQUETES-3-4-5.md` §3. Parte de la spec 3 (`2026-12-08-pagos-dinero-design.md`), que trae las tablas, los estados, la capa de pagos, el aviso de la pasarela y los candados: aquí no se repiten, se citan como «spec 3 §N». Donde esta spec le cambia algo, lo dice la sección 15.

**La pasarela no está decidida** (Conekta o Stripe). Todo lo de aquí vale para las dos; lo que depende de ella está **solo en la sección 12**, y ninguna otra sección lo da por hecho.

## De dónde sale

- `PAQUETES-3-4-5.md` §3 (3b y 3e), `mockups\PASARELAS.md` (esta spec no copia precios, comisiones ni estrategia).
- Spec 3, sobre todo §3, §4, §6 a §11.5, §13, §14 y §21.
- Spec 2A (`2026-11-25-reservas-2a-alumna-design.md`): reglas 1, 7, 14 y 15; §5 (Elegir lugar, Sin clases, Paquetes); §7 (avisos) y §11 (dudas).
- Dibujos: celular 96FYU… v6 y computadora SQ1Ee… v7 (Elige tu plan, Elige tu paquete, Pago, Pago listo, Sin clases); Qfe894A7… v3 (Paquetes); `ELECCIONES-4.md` («Tus compras» en Tu cuenta); `ELECCIONES-ACCESO.md` y `ELECCIONES-CRITICA-ALUMNA-1.md` del 2026-12-15 (el alta en dos pasos). Pagos y recibos solo existe en los prototipos de noviembre, sin la línea vigente.
- Código de `reservas-2` en `e56727b9`.

## Decisiones del usuario (2026-12-16)

1. **Se paga al final, ya con cuenta.** El alta se queda en sus dos pasos (nombre y salud). Sustituye a «Tu plan y pago» en medio del alta (2A, 2026-11-30).
2. **Al acabarse los 10 minutos** el lugar se suelta, no se vuelve a apartar, y ella puede terminar de comprar el paquete.
3. **Cada compra tiene su propia dirección** y la pantalla enseña cómo va según el servidor.
4. **La clase muestra en línea pide un código** de un solo uso que da el estudio. Es un interruptor y arranca encendido. Lo sugirieron las dueñas en la junta del 2026-12-15. La misma pieza sirve para descuentos y promociones.
5. **Junto al total:** cuánto dura el paquete y que no es reembolsable. La compra guarda la versión de los Términos.
6. **El recibo por correo sale siempre**, aunque ella haya apagado los correos de avisos.
7. **«Cobrar en línea» es un interruptor**, apagado al inicio, y **no se abre al público sin el 3d** (reembolsos).
8. **El 3b se parte en dos:** 3b-1 sin pasarela y 3b-2 con ella.

---

## 1. Alcance

**Entra:**

| Pieza | Sección |
|---|---|
| El camino de compra: escoger paquete, pagar y ver el resultado | 2 a 4 |
| El lugar apartado mientras paga | 5 |
| Entregar el paquete y la reserva | 6 |
| La clase muestra y los códigos | 7 |
| Pagos y recibos, el recibo, el PDF, el correo, «Pedir factura» y «Tus recibos» | 8 |
| «Por revisar», el lugar apartado en el panel y los ajustes | 9 y 10 |
| Seguridad | 11 |

**No entra:** SPEI, link de pago y pagos sin identificar (3f); la tarjeta de regalo (3e); devolver dinero (3d); guardar tarjetas, renovación automática y monedero; la factura CFDI (6; aquí solo el mensaje al estudio); reportes (4b).

**Se compra un paquete por compra.** Sin carrito ni cantidades.

## 2. El camino

**Uno solo para todas:** escoge su lugar → escoge paquete → paga → «Reserva hecha». Quien no tiene cuenta hace antes su alta. El paso a paso de la primera vez (`FIRST_TIME`) no cambia: no lleva paso de plan ni de pago.

| Entra desde | Qué toca | Llega a |
|---|---|---|
| Elegir lugar, sin paquete que le sirva (`nunca`, `terminado` o `vence_antes`) | «Elegir paquete», con el reformer que marcó | Elige tu paquete, con su clase y su lugar |
| El aviso «Uy, se acabaron tus clases.» o «Tu paquete venció.», sobre una clase | «Comprar otro igual» | Pago, con esa clase |
| Lo mismo | «Ver paquetes» | Elige tu paquete, con esa clase |
| Paquetes | Un paquete (celular) o su «Comprar» (computadora) | Pago, sin clase |
| La columna derecha de computadora | «Comprar paquete» | Elige tu paquete, sin clase |
| El horario sin cuenta | Un precio | Entrar o crear cuenta y, al volver, Elige tu paquete con ese ya marcado |
| La web del estudio (más adelante) | Una liga a un paquete | Lo mismo |

- **Las direcciones:** `/comprar` es Elige tu paquete (`?clase=`, `?lugar=` y `?paquete=`, todos opcionales); `/compra/[id]` es la compra, de Pago al resultado. Sin sesión, las dos mandan a Entrar con su `volver`, como hoy.
- **Abrir una dirección nunca crea una compra.** La compra nace con un toque (sección 3). Por eso, quien llega de un precio ve su paquete marcado y toca «Continuar»: una liga o una recarga no apartan lugares.
- **«Comprar otro igual»** (regla 15) toma el último paquete que recibió, de cualquier origen, menos la clase muestra. Si ese tipo ya no se vende, el botón no sale y queda «Ver paquetes». Lleva el precio de hoy, a la vista en el propio botón o junto a él.
- **Elige tu paquete** enseña lo mismo que vende Paquetes. «Elige tu *plan*» del dibujo deja de existir como pantalla aparte: queda una sola, «Elige tu *paquete*».
- **Cuando ya tiene uno:** si el nuevo va a esperar en fila (regla 1), Pago lo dice en un renglón: «Empieza cuando se acabe el que tienes.».
- **Si el paquete no cubre su clase**, se sabe antes de pagar. Cada paquete se prueba con `ventaLeSirve` contra la fecha de la clase; el que no sirve lo dice en su tarjeta («No alcanza para esta clase») y se puede comprar, pero sin apartar lugar. Si ninguno sirve (Ilimitado ya usado ese día, en pausa, uno por empezar), Elegir lugar sigue como hoy y no ofrece comprar para esa clase.
- **Si tiene una oferta viva de la lista de espera** en esa clase (2A §5: «Puede comprar y volver antes de que se acabe su tiempo»), la oferta ya le guarda el lugar: la compra va sin lugar apartado, la oferta conserva su tiempo, y al pagar el botón es «Tomar mi lugar».
- **Con «Cobrar en línea» apagado** nada de esto se pinta y la app se ve como hoy. Una compra ya abierta puede terminar.

## 3. Cómo nace una compra

**`empezarCompra`** (acción de la alumna, con todas las guardias de `runAlumnaAction`): recibe el `ventaId` que genera la pantalla, el paquete, lo que ella vio (`vio`: precio, clases y vigencia), la clase y el reformer si los hay, y el código si lo hay.

1. **Antes de bloquear nada**, mira si tiene otra compra en curso: una `abierta`, o una ya cerrada con un pago todavía confirmándose:
   - del mismo paquete, clase, lugar y código, y con tiempo: devuelve esa misma;
   - otra: pregunta a la pasarela cómo va (`consultarCobro`). **Ninguna compra se cancela sin haber preguntado.** Si ya se pagó, la aplica como un aviso y lleva a esa compra. Si está en proceso, no empieza otra y lleva a esa («Tienes un pago confirmándose»). Si no, sigue, y la de antes pasará a `cancelada`.
   - una ya cerrada (`vencida` o `cancelada`) con un pago `vencido` todavía confirmándose (su última respuesta fue `en_proceso` o `sin_respuesta`, o la pasarela no confirmó su cancelación) también cuenta como compra en curso mientras se siga consultando (24 horas desde la hora de esa compra, §6.6): pregunta a la pasarela por ese pago. Si ya se pagó, lo aplica como un aviso y lleva a esa compra. Si sigue sin confirmarse, no empieza otra y lleva a esa («Tienes un pago confirmándose»; caso 4). Si su cobro murió, o la pasarela confirmó su cancelación, sigue. En la transacción del paso 2 se vuelve a mirar: si apareció otro así, se repite desde el paso 1.
2. **En una transacción**, con los candados en el orden de la spec 3 §9 (clases ordenadas por id, la nueva y la del lugar que suelta; alumna; el celular, si es la muestra, siempre justo después de la alumna; ventas; código):
   - **vuelve a leer su compra abierta**. Si no es la misma que consultó en el paso 1, o ya está pagada, deshace todo y repite desde el paso 1, una vez; a la segunda, «Algo cambió. Intenta otra vez.»;
   - revisa que «Cobrar en línea» esté encendido, que no haya pasado los topes de la sección 11, que el paquete se venda y que `vio` siga igual. Si cambió: `PAQUETE_CAMBIO`, y la pantalla enseña lo nuevo para que lo acepte;
   - si es la clase muestra, revisa la sección 7;
   - cancela la compra abierta anterior, si había (venta `cancelada`, pago `vencido`, y `cancelarCobro` después, fuera de la transacción). Qué pasa con su lugar lo dice la sección 5, punto 4;
   - crea la venta (`en_linea`, `abierta`, `expires_at` = ahora + `enLinea.minutosCobro`, `terms_version`, y la clase y el reformer que pidió, aunque no se le aparten), su renglón con la copia del paquete, su pago `pendiente` y, si toca, el lugar apartado (sección 5).
3. **Fuera de la transacción**, `crearCobro` con el id del pago como clave; luego, en otra, anota `provider_ref`. Si la pasarela no contesta: «No pudimos abrir el pago. No se te cobró nada.», con «Intentar otra vez». La compra y el lugar siguen, con su mismo tiempo, y el reintento usa la misma clave.
4. Si el total queda en $0 (código del 100 %), no hay cobro: se paga y se entrega en el momento, sin recibo (spec 3 §11.4).

**Si el lugar ya no está** al tocar «Continuar», se le dice ahí, antes de la tarjeta, y no se crea nada:
- quedan otros lugares: regresa al salón con «Alguien acaba de tomar ese lugar. Elige otro.», y su paquete se recuerda;
- la clase se llenó, o ya no se puede reservar: lo dice, con «Comprar solo el paquete» y «Ver el horario».

**A `/compra/*` se entra y se sale con una carga completa de la página** (`location.assign` o una liga sin la navegación de Next): los permisos de seguridad del navegador son los de la página que se cargó. Con la navegación interna, al entrar la pieza quedaría bloqueada, y al salir los permisos abiertos seguirían en el resto de la app. Vale para todas las entradas: «Continuar», la campana, el horario, Elegir lugar y Pagos y recibos (sección 11).

## 4. La pantalla de la compra

La pantalla enseña lo que dice el servidor. `estadoDeCompra` es una función pura que recibe la venta, el pago (con lo último que dijo la pasarela, `gateway_state`), el lugar (con `close_reason`), el renglón y la hora, más tres cosas que calcula quien la llama: si vuelve de pagar, si su clase todavía tiene lugar y si tiene una oferta viva en ella. **La tabla va en orden: gana el primero que se cumple.**

| Estado | Cuándo | Qué enseña (los textos se afinan en el dibujo) | Qué puede hacer |
|---|---|---|---|
| **Pagada, sin entregar** | `pagada`, con `delivery_issue` | «Tu pago sí *pasó.* Falta un detalle con tu paquete y el estudio te va a escribir.» | Escribir al estudio |
| **Pagada, con reserva** | `pagada`, lugar `usado` | «Reserva hecha», la pantalla del 2, y «El recibo va en camino a tu correo.» | Ver mis clases, seguir en el horario |
| **Pagada, perdió el lugar** | `pagada`; se cobró a tiempo y la reserva no se pudo hacer | «Tu pago sí *pasó.* Tu lugar ya no estaba.» Su paquete ya está en su cuenta | Elegir otra hora |
| **Pagada, la clase quedó pendiente** | `pagada`, con clase pedida y sin reserva, por lo demás | «Pago listo», con su clase si todavía tiene lugar | «Reservar la de las 8:00 AM», «Tomar mi lugar» si tiene una oferta viva, o elegir otra |
| **Pagada, sin clase** | `pagada`, sin clase pedida | «Pago listo»: «Ya tienes tus *12 clases.*» | Elegir mi clase; ✕ |
| **Cobrada de más** | `vencida` o `cancelada`, con un pago cobrado de más: llegó tarde y otra compra ya se había pagado (spec 3 §7) | «Este pago sí se *cobró.*», con lo que se le devuelve o lo que ya se le devolvió. Nunca «No se te cobró nada.» | Ver sus pagos, escribir al estudio |
| **Confirmando** | El pago está `en_proceso`; o ella vuelve de pagar y aún no hay respuesta; o la compra se cerró y la última respuesta fue `en_proceso` o `sin_respuesta` | «Estamos confirmando tu *pago.*» A los 2 minutos: «Está tardando. Puedes cerrar: te avisamos en cuanto quede.» | «Revisar otra vez» |
| **Cerrada** | `vencida` o `cancelada` | «Esta compra se cerró. No se te cobró nada.» | Empezar otra vez, con el mismo paquete |
| **Muchos intentos** | `abierta`, con 5 rechazos en la última hora | «Van varios intentos. Espera una hora o escríbenos.» | Escribir al estudio |
| **No se abrió el pago** | `abierta`, con el pago sin referencia de la pasarela | «No pudimos abrir el pago. No se te cobró nada.» | «Intentar otra vez» |
| **No pasó** | `abierta`, y el último intento se rechazó | «No pasó tu pago. No se te cobró.» y el motivo (abajo). Si su lugar sigue apartado, con su tiempo | Intentar otra vez |
| **Por pagar, con lugar** | `abierta`, lugar `apartado` | Su paquete, su clase y su lugar, el total, el renglón de vigencia y «no reembolsable», y el tiempo que queda. Con el tiempo en cero y el pago sin resolver, «Revisando tu lugar…» en vez del tiempo | Pagar, cambiar de paquete, escribir un código, salir |
| **Por pagar, sin lugar** | `abierta`, lo demás | Lo mismo sin el lugar. Si lo tenía y lo perdió, por qué (abajo) | Lo mismo |

Una compra `anulada` por el estudio lleva a su recibo en Pagos y recibos (sección 8).

**Por qué perdió el lugar** (sale de `close_reason`; un renglón, y con él no sale ningún otro de apoyo):
- se acabó el tiempo: «Se acabó el tiempo de tu lugar. Puedes comprar tu paquete y reservar después.»;
- el estudio canceló la clase: «El estudio canceló esa clase. Tu paquete sí lo puedes comprar.»;
- el estudio la movió: «El estudio cambió la hora de esa clase.»;
- el reformer salió de uso y no quedó otro: «Ese lugar salió de uso y la clase se llenó.».

**Motivos de un rechazo.** Son seis, nuestros; cada conductor traduce los suyos a estos (`failure_code`):

| Clave | Texto |
|---|---|
| `fondos` | «Tu tarjeta no tiene saldo suficiente.» |
| `datos` | «Revisa el número, la fecha y el código.» |
| `vencida` | «Esa tarjeta ya venció.» |
| `verificacion` | «No se completó la verificación de tu banco.» |
| `banco` | «Tu banco no autorizó el pago. Llámale o usa otra tarjeta.» También los de fraude: nunca se dice que es por eso |
| `tecnico` | «No pudimos cobrar. Intenta otra vez.» Y cualquier motivo que el conductor no conozca |

**Cómo se entera la pantalla:**
- **El navegador nunca dice «pagado»; solo pide revisar.** Al terminar la pieza, al volver del banco o al recuperar la señal, llama a `revisarCompra`, que pregunta a la pasarela y, si se pagó, lo aplica por el mismo camino que un aviso (spec 3 §7). Gana el primero que llega; el otro no hace nada.
- Mientras confirma, pregunta cada 2 segundos los primeros 20 y después cada 5, hasta los 2 minutos. El servidor consulta a la pasarela como mucho una vez cada 10 segundos por compra (`payment.checked_at`); entre una y otra contesta con lo guardado.
- **Sin internet:** lo dice y no borra nada. Al volver la señal, revisa sola.
- **El tiempo del lugar** se calcula con la hora del servidor, no con la del aparato. Con «reducir movimiento», solo cambian los números.
- Se avisa a los 2 minutos y al acabarse, también para lector de pantalla, y no se lee cada segundo. Al acabarse no se pierde lo que haya escrito: por eso la compra dura más que el lugar (WCAG 2.2.1).
- En dos pestañas o dos aparatos es la misma compra y el mismo cobro.
- **Con la pieza abierta también se revisa:** cada 15 segundos y al volver a la pantalla. Si la compra ya no está `abierta` (la pagó en otro aparato, la cerró el reloj, se la vendieron en recepción), la pieza se quita en ese momento.

**Salir:** la ✕ no suelta el lugar ni cancela nada, igual que en una oferta de la lista de espera, así que no pregunta (D-69). Mientras quede tiempo, su clase en el horario y en Elegir lugar dice que su lugar está apartado y la regresa a su compra. «Regresar» lleva a Elige tu paquete.

**El código de descuento** se escribe en Pago, arriba de la tarjeta («¿Tienes un código?»). Como el monto de un cobro no cambia, aplicarlo o quitarlo empieza otra compra igual con el precio nuevo, con el mismo lugar y su mismo tiempo (sección 5, punto 4). Ella solo ve cambiar el total.

## 5. El lugar apartado

Los datos son `payment_hold` (spec 3 §3.10). Lo que sigue manda sobre la spec 3 §8 donde no coinciden.

1. **Lugar y compra llevan tiempos separados:** el lugar `reglasReservas.minutosApartado` (10) y la compra `enLinea.minutosCobro` (30). **Perder el lugar nunca cierra la compra.**
2. **Cuándo se aparta:** al nacer una compra con clase, si el paquete cubre la clase, la reserva está abierta, ella no tiene reserva ni oferta en esa clase, y el reformer está libre.
3. **Diez minutos por alumna y por clase, contados desde la primera vez.** Su `expires_at` es el menor entre el primer `created_at` de sus lugares en esa clase (de los que no acabaron `usado`) más `minutosApartado`, y el cierre de la reserva. Si ese momento ya pasó, la compra sigue sin lugar. Así, cambiar de paquete, escribir un código, salir y volver, o alternar entre dos clases no da más tiempo.
4. **Una alumna aparta un solo lugar a la vez**, y al empezar otra compra:
   - **en la misma clase** (otro paquete, un código, otro reformer): el lugar pasa a la compra nueva en la misma transacción, con su mismo tiempo, y nunca se ofrece a la fila en medio. Si cambió de reformer, el que deja sí se ofrece;
   - **sin clase**, desde Paquetes: se lleva su clase y su lugar, si el paquete la cubre, y Pago los enseña;
   - **en otra clase**, o con un paquete que no cubre la suya: el anterior pasa a `soltado` y se ofrece a la fila.
5. **Cuenta como ocupado por su estado, no por su hora.** Mientras siga `apartado` nadie más lo toma, aunque su tiempo haya pasado: solo lo cierran el reloj de pagos, el de reservas o `revisarCompra`. Es distinto a las ofertas, que `takenReformers` deja de contar al vencer, porque aquí puede haber un pago en camino.
6. **Al llegar a cero:** la pantalla llama a `revisarCompra`, o lo hace el reloj de pagos al minuto. Se pregunta a la pasarela:
   - se pagó: se aplica, y su lugar se vuelve reserva;
   - está en proceso (la está verificando su banco) o la pasarela no contesta: se espera hasta 2 minutos más;
   - no: pasa a `vencido` y se ofrece a la fila como cualquier lugar que se libera.

   Si a los 2 minutos sigue `apartado`, el reloj de reservas lo pasa a `vencido` (spec 3 §8.7), no a `soltado`: si sí pagó a tiempo, todavía se intenta reservar. Nadie tiene un lugar detenido más de 13 minutos: 10, 2 de espera y 1 del reloj.
7. **Cuando el estudio cambia algo:**
   - cancela la clase o cierra el día: `soltado`;
   - mueve la clase de hora: `soltado`. Nunca queda reservada a una hora que no aceptó;
   - saca de uso ese reformer: pasa a otro libre y la pantalla enseña el número nuevo; si no hay otro, `soltado`. Una reserva le gana el lugar a uno apartado, igual que a una oferta.

   En los tres casos la compra sigue `abierta` y su pantalla se lo dice. No le llega otro aviso: todavía no tiene una reserva.
8. **Si consigue clases por otro lado** (el estudio le da un paquete) y reserva esa clase, usa su lugar apartado, que pasa a `soltado`. Su compra sigue, sin lugar.

**Quién lo tiene que conocer.** El plan lo vuelve a buscar sobre el código de ese día. En `e56727b9`, además del esquema:

| Archivo | Qué cambia |
|---|---|
| `booking/core.ts` | `takenReformers` suma los apartados. Es la cuenta que usan casi todos los demás |
| `booking/offers.ts` | `heldReformer` y `reformerForStudent` (el suyo no cuenta como ocupado para ella). `couldTake` se salta a quien ya tiene un lugar apartado en esa clase |
| `booking/move.ts`, `equipo/llegada.ts`, `equipo/reservas.ts` | Cambiarse, recibir a alguien o reservar por ella no puede caer en un lugar apartado |
| `equipo/entrega.ts`, `avisos/vigencia.ts` | Tratan ofertas, no lugares: el plan confirma que no les toca |
| `booking/clock.ts` | Soltar el que nadie cerró; no ofrecer un lugar apartado |
| `booking/class-cancel.ts`, `class-move.ts`, `reformer-fuera.ts` | Punto 7 |
| `booking/horario-cambio.ts` | Cuenta como clase con alumnas |
| `booking/waitlist.ts` | Aceptar una oferta y anotarse, con lugares apartados en la clase |
| `booking/freeze.ts` | No le toca (quien aparta no tiene un paquete que cubra esa clase); una prueba lo comprueba |
| `equipo/dia.ts`, `equipo/para-mover.ts` | Tienen su propia consulta de ofertas: el salón del panel y los lugares al mover |
| `alumna/horario.ts`, `alumna/espera.ts`, `alumna/clase.ts` | Su propio lugar apartado, para enseñárselo a ella |

Faltaban en la lista de 13 de la spec 3: `horario-cambio.ts`, `reformer-fuera.ts` y `equipo/para-mover.ts`, posteriores a ella.

**Por qué se cerró** (`close_reason`): `tiempo` · `clase_cancelada` · `clase_movida` · `reformer_fuera` · `reservo_aparte` · `otra_compra` · `venta_en_caja`.

## 6. Al confirmarse el pago

Es la entrega de la spec 3 §7, en una transacción. Lo propio de la compra en línea:

1. **El paquete se da siempre**, desde la copia del renglón y con origen `venta`. Hoy `grantPackageTx` lee el tipo vivo y exige cuenta activa: se usa la sucesora que escribe el 3a, que recibe a la alumna ya bloqueada.
2. **La reserva**, según cómo esté el lugar al aplicar el pago:

| Lugar | Cuándo se cobró | Qué pasa |
|---|---|---|
| `apartado` | Cualquiera | Se reserva en ese reformer y pasa a `usado` |
| `vencido` | Hasta su cierre (`closed_at`) | Pagó a tiempo y la noticia llegó tarde: se intenta reservar, con preferencia por su mismo reformer. Si el estudio movió la clase después (la hora de inicio ya no es la que vio al apartar, `class_starts_at`), solo el paquete, como en §5.7: nunca queda reservada a una hora que no aceptó, y la pantalla dice «clase pendiente» porque el estudio cambió la hora, no «perdió el lugar» |
| `vencido` | Después | Solo el paquete; la pantalla le ofrece reservar esa clase si sigue libre |
| `soltado`, o sin lugar | Cualquiera | Solo el paquete |

   «Cuándo se cobró» es `payment.paid_at`; «hasta su cierre» cuenta mientras el lugar estuvo apartado (`paid_at <= closed_at` del lugar `vencido`; decisión 3 de la ejecución del 3b-1): la hora que da la pasarela (`cobradoEn`) o, si no la da, la del aviso.

3. **Reservar** aquí es lo mismo que `bookTx`, sin sus candados y sin contar su propio lugar como ocupado: clase `programada`, reserva abierta, sin otra reserva suya en esa clase, cuenta activa y un paquete que cubra la fecha. **Si algo no se cumple, no deshace el cobro ni el paquete:** la compra queda «Pagada, perdió el lugar» (salvo la clase movida de la tabla, que queda «clase pendiente»).
4. Si hace la reserva, cierra sus entradas en la lista de espera de esa clase, como al reservar.
5. **Cuenta desactivada a media compra:** recibe su paquete y su recibo, sin reserva.
6. **Vencer la compra:** el reloj de pagos pregunta antes. Con el pago `en_proceso` espera hasta 2 minutos después de los `minutosCobro` y entonces la vence; si luego se paga, es un pago tardío y se entrega, salvo que ya se haya pagado otra compra en línea suya creada desde que se creó esta (no desde que venció: M1): entonces es pago de más y sale en «Por revisar» (spec 3 §7; M5 y M1, 2026-12-20). Una compra cerrada cuya última respuesta fue `en_proceso` o `sin_respuesta` se sigue consultando cada 10 minutos hasta por 24 horas; mientras, su pantalla no dice que no se le cobró.
7. **Después de guardar:** el recibo por correo (sección 8) y, si hace falta, un aviso:

| Aviso | Cuándo | Correo | App | Interruptor |
|---|---|---|---|---|
| `compra_lista` | Se confirmó más de 2 minutos después del cobro, o con la compra ya `vencida` o `cancelada` (no si otra compra suya en línea ya pagada la reemplazó: ese pago es pago de más y no entrega; desde qué hora cuenta la otra, en la spec 3 §7) | no (ya va el recibo) | sí | solo los de canal |
| `compra_sin_lugar` | Pagó a tiempo y la reserva no se pudo hacer | sí | sí | solo los de canal |
| `compra_sin_entregar` | Quedó con `delivery_issue` | sí | sí | solo los de canal |

   Con el correo apagado no salen por correo, como los demás avisos. Los tres llevan a su compra.

   **R21 y R23 (2026-12-20):** si la compra reservó la clase, «Reserva confirmada» (`reserva_hecha`) sale siempre: sola si se confirmó a tiempo y, si fue tarde, además de `compra_lista`, que queda arriba. Todos estos avisos salen también como aviso emergente en el celular o la computadora (los de la campana de la alumna, sin correo salvo donde dice la tabla).

## 7. La clase muestra y los códigos

### Quién puede comprar la muestra en línea

Se ofrece y se cobra con **la misma regla** (hoy la pantalla y el servidor usan dos distintas, `hasTakenClass` y `grantPackageTx`):
- no tiene ni tuvo una clase reservada (una cancelada a tiempo no cuenta, como hoy), y no tiene ni tuvo un paquete de muestra sin anular, en su cuenta o en otra con su mismo celular;
- no hay otra compra `abierta` de muestra, suya o de otra cuenta con su mismo celular. Se revisa con `candadoCelularMuestra`;
- con **«La muestra pide código»** encendido, trae un código de muestra válido.

Se revisa al nacer la compra y otra vez al entregar. Si al entregar ya no se puede (la compró en recepción mientras pagaba), el cobro se queda, el renglón lleva `delivery_issue` y sale en «Por revisar».

**En recepción, la persona está enfrente:** el interruptor no cuenta, y una compra en línea abierta no frena la venta (la spec 3, carrera 12, la frenaría hasta media hora). Al venderle la muestra en caja se pregunta a la pasarela por esa compra: si ya se pagó o está en proceso, se le dice a Recepción y no se vende otra vez; si no, la compra en línea queda `cancelada` y su lugar `soltado` (y se ofrece a la fila), en la misma transacción de la venta, y después se llama a `cancelarCobro`. Los candados van en el orden de la spec 3 §9: caja, la clase de ese lugar, la alumna, el celular, la venta; si al bloquear la compra ya cambió, se vuelve a preguntar. Si entre la pregunta y la cancelación ella alcanza a pagar, es un pago tardío sin nada que entregar: «Por revisar».

### Los códigos

Amplía el `discount_code` de la spec 3 §3.10 y §11.4, que sigue valiendo entero:

- **Un tipo más, `acceso`:** no descuenta, solo da permiso de comprar.
- **A nombre de quién:** `issued_name`, `issued_phone`, `issued_by` e `issued_at`, para los que se dan a una persona. Vacíos en uno de promoción.
- **Código de muestra** es el que tiene nombre y celular, sirve solo para la muestra y se usa una vez. Con el interruptor encendido, la muestra solo acepta uno así; un código de promoción no la abre.
- **Cómo es:** 8 caracteres del alfabeto de Crockford, en dos grupos («K7QM-2XPD»). Los de promoción los escribe Gerencia («BIENVENIDA»). Al leer cualquiera no importan mayúsculas, espacios ni guion. Primero se busca tal cual; si no existe, se busca otra vez con O como 0 e I o L como 1, solo entre los de muestra.
- **Intentos:** 10 códigos equivocados por hora y por alumna. Todos los errores dicen lo mismo («Ese código no es válido.»), salvo uno que ella ya usó (tiene un uso suyo en `discount_code_use`), que dice «Ya usaste ese código.», y uno de muestra dado a su celular que ya venció, que dice «Tu código venció. Pide otro.».

**Pedirlo** (alumna): al escoger la muestra se le pide su código. «Pedir mi código» abre el WhatsApp del estudio con el mensaje escrito y su nombre. Sin WhatsApp en Datos del estudio, lleva a Escríbenos.

**Darlo** (equipo, permiso nuevo `codigos.dar`): escribe nombre y celular, tenga o no cuenta. El sistema contesta:
- ese celular ya tomó la muestra, o ya usó su código: lo dice y no da otro. Con quién, solo a quien tiene `alumnas.ver`, como en la venta (decidido por el usuario el 2026-12-09);
- ya tiene uno sin usar: enseña ese mismo, para volver a mandarlo;
- si no: lo crea, con «Copiar» y «Mandar por WhatsApp».

Qué hace ese código lo decide Gerencia en Ajustes, una vez para todos: pagar la muestra a su precio (arranque), con un descuento, o gratis; y cuántos días vale (15).

**Lo que un código no garantiza:** asegura que cada código se use una sola vez. Si alguien pide otro con otro nombre y otro celular, lo tiene que reconocer quien lo da.

**Se construyen antes que el 3b-1** (sección 13): no necesitan la pasarela, y en caja sirven desde antes.

## 8. Pagos y recibos

**Dónde:** Tu cuenta, grupo «Tus compras», en celular y computadora (`ELECCIONES-4.md`). No es renglón del menú de computadora. Direcciones: `/cuenta/pagos` y `/cuenta/pagos/[venta]`.

**La lista:** sus compras con recibo, la más nueva arriba, de cualquier canal, también las de recepción y las que se copiaron del 2. Las cortesías y las de $0 no salen aquí: están en «Ver movimientos». Cada renglón lleva el paquete, la fecha, el total y cómo está:
- vigente, con lo que le queda; en espera («empieza cuando se acabe el que tienes»); terminado; vencido; anulado;
- lo devuelto, si hubo;
- pagado y sin entregar: «Falta un detalle. El estudio te va a escribir.»;
- «Cobrado de más», sin recibo ni folio: el pago tardío de una compra cancelada o vencida cuando otra ya se pagó (spec 3 §7), con lo que se le devuelve; va en la fecha de su compra;
- un pago confirmándose va hasta arriba y abre su compra.

Sin compras: un estado vacío con «Ver paquetes».

**El recibo** se pinta solo con el `snapshot` (spec 3 §10), nunca con datos de hoy. De uno `sustituido` se enseña el que lo reemplazó, **solo si es de la misma alumna**; si la venta se rehízo a nombre de otra, dice «Este recibo se canceló.» y nada más. Uno `cancelado` también lo dice. Los comprobantes de devolución salen dentro de su compra.

**Descargar:** un PDF hecho en el momento desde el `snapshot`, en `/api/alumna/recibos/[venta]`, solo para su dueña y sin guardarlo. Va por `/api/alumna` porque en la dirección de la alumna una ruta con extensión no llega a sus páginas. Con la app instalada en iPhone se abre la hoja de compartir: un PDF abierto en la misma ventana la dejaría sin forma de regresar.

**Pedir factura:** WhatsApp del estudio con folio, fecha, paquete y total ya escritos. El timbrado es del 6.

**Por correo:** sale una vez al quedar `pagada` una compra en línea con total mayor que cero, al correo de su cuenta, con el contenido del recibo y la liga a él. No es un aviso: va directo, como el código para entrar, y no mira los interruptores. Solo lo manda el reloj de pagos, que toma cada recibo con `FOR UPDATE SKIP LOCKED` para no mandarlo dos veces; si falla, lo intenta tres veces más en 24 horas (`email_attempts`, `email_next_try_at`, `emailed_at`). El recibo siempre está en la app.

**Tus recibos** en Escríbenos («Un pago o mi paquete»): sale en «Quizá ya está aquí» solo si tiene alguno.

**En «Ver movimientos»**, el paquete comprado en línea dice «Compraste» en vez de «Recibiste».

## 9. En el panel

### «Por revisar»

Los datos y cuándo nace cada cosa son de la spec 3 §7. Se ve con `caja.ingresos`, dentro de Caja, y **el Inicio lo avisa** mientras haya algo sin revisar, con cuántas cosas son.

Cada cosa dice, en este orden: qué pasó en una frase, de quién es, cuánto, cuándo, y cómo está hoy ese dinero.

| Tipo | La frase |
|---|---|
| `sin_entregar` | «Sofía pagó la clase muestra, pero ya la había tomado.» |
| `pago_de_mas` | «Sofía pagó dos veces la misma compra.» |
| `aviso_no_cuadra` | «Llegó un pago que no reconocemos.», «Se devolvió dinero desde la pasarela.» o «El banco de Sofía reclamó un pago.», según el aviso |
| `aviso_error` | «Un pago no se pudo anotar. Lo seguimos intentando.» |
| `reembolso_fallido` | «No se pudo devolver el dinero a Sofía.» |
| `reembolso_sin_respuesta` | «La devolución de Sofía lleva más de 3 días sin respuesta.» |

**Lo que se puede hacer:** abrir la ficha de la alumna o la venta; «Ya lo revisé» con su nota (`caja.reembolsar`), que la saca de la lista; «Devolver», que llega con el 3d. Nada sale solo. Lo revisado se puede consultar, con su nota y quién.

### El lugar apartado

En el salón de Hoy y Clases sale como «Apartado mientras paga», con quién y hasta qué hora. No se puede reservar ahí a otra alumna, igual que con una oferta. Al cancelar o mover la clase, o sacar el reformer, cuenta entre lo que se ve afectado.

### Las ventas en línea

Salen en la ficha y en las ventas con el canal «En línea» y, en la bitácora, hechas por la alumna. No entran al corte (spec 3 §3.5).

## 10. Ajustes y permisos

| Ajuste | Arranca en | Límites |
|---|---|---|
| `reglasDinero.enLinea.activo` · «Cobrar en línea» | apagado | No se enciende sin una pasarela configurada y con llaves reales |
| `reglasDinero.enLinea.formas` | lo que diga `capacidades` | Al menos una, si está encendido |
| `reglasDinero.enLinea.minutosCobro` | 30 | 15 a 60 |
| `reglasReservas.minutosApartado` | 10 | 5 a 20, y nunca más que `minutosCobro` |
| `reglasDinero.muestra.pideCodigo` · «La muestra pide código» | encendido | |
| `reglasDinero.muestra.codigo` | acceso, 15 días | Acceso, porcentaje o monto; 1 a 90 días |

- Se cambian con `politicas.editar`, que suma «y el cobro en línea» a su descripción.
- Cambiar los minutos no toca las compras ya abiertas.
- **Apagar «Cobrar en línea»** quita los botones al momento; las compras abiertas terminan.

**Permiso nuevo:** `codigos.dar`, «Dar un código de clase muestra» (Gerencia sí, Recepción sí, Coach no), en el grupo «Caja». Crear y cambiar códigos de promoción sigue siendo `codigos.editar`.

## 11. Seguridad

1. **El precio nunca viene del navegador:** sale de la venta.
2. **Una compra solo la ve y la mueve su dueña;** para otra, es una página que no existe. Igual el recibo y su PDF.
3. **El número de la tarjeta nunca pasa por nuestro servidor** ni por nuestros registros. La página de la compra no carga nada de terceros que no sea la pasarela.
4. **Los permisos del navegador (CSP) se abren solo en `/compra/*`** y solo para los dominios que declara el conductor (`origenes`), separados por directiva: `script-src`, `frame-src`, `connect-src`, `img-src` y `form-action` (hoy `'self'`, que frenaría una verificación del banco mandada por formulario). El resto de la app sigue como hoy. Por eso se entra y se sale con carga completa (sección 3).
5. **La regla que impide meter la app en un marco no se toca** (`frame-ancestors 'none'`): el regreso del banco tiene que ser a la ventana completa. Si regresa con una petición que no es GET, el navegador no manda la sesión y vale el punto 6 (sección 12, renglón 5).
6. **Si vuelve del banco sin sesión** (por ejemplo, la app instalada abrió otra ventana), ve «Regresa a la app de LÜMA para ver tu pago.», sin ningún dato. El pago se confirma igual por el aviso.
7. **Topes contra quien prueba tarjetas robadas o códigos**, por alumna y en la última hora: 5 rechazos, 20 compras nuevas y 10 códigos equivocados. Se cuentan con filas que llevan su hora (`payment_attempt`, `sale` y `code_attempt`), no en la memoria del servidor, que se borra en cada despliegue. **Al quinto rechazo** el pago pasa a `vencido`, se llama a `cancelarCobro` y la pieza se quita, para que tampoco se siga intentando dentro de ella; puede pagar otra vez cuando haya menos de 5 en la última hora, con un cobro nuevo. Con 20 compras, «Continuar» dice lo mismo que «Muchos intentos».
8. **El aviso de la pasarela** entra por la dirección del panel (`app.`): en la de la alumna, `/api/pagos` no existe.
9. **Llaves de prueba en producción:** el conductor dice si sus llaves son de prueba. Con ellas, «Cobrar en línea» no se enciende en producción.
10. **«No pasó» no da pistas:** un rechazo por sospecha de fraude se ve como `banco`.

## 12. Lo que depende de la pasarela

**La única lista.** Al decidirse, se contesta aquí, renglón por renglón, antes de escribir el plan del 3b-2.

| # | Qué falta saber | Quién lo contesta | Mientras tanto | Qué toca al saberlo |
|---|---|---|---|---|
| 1 | Cuál es, y la cuenta aprobada a nombre del estudio. La promoción de Conekta pide la aprobación a más tardar el 2027-01-15 | Las dueñas (se espera hoy o mañana, 2026-12-16 o 17) | Conductor simulado | Escribir el conductor; `PAYMENTS_PROVIDER` y sus llaves |
| 2 | Si la tarjeta se escribe dentro de nuestra pantalla o en la página de la pasarela, y si lo de adentro entra en la promoción de Conekta | Conekta | `crearCobro` devuelve una pieza o una dirección; la compra funciona con las dos | El dibujo de Pago |
| 3 | Cómo se ve la pieza, qué se le puede cambiar, y si el botón «Pagar» es nuestro o va dentro | Documentación y una cuenta de prueba | Se dibuja todo menos ese hueco | El dibujo de Pago |
| 4 | Si tras un rechazo se reintenta en el mismo cobro | Documentación | Se aceptan las dos formas (`reintentoMismoCobro`) | El conductor |
| 5 | Cómo verifica el banco (3D Secure): dentro de la pieza o saliendo y volviendo; si regresa con GET; y cómo se comporta con la app instalada en iPhone y dentro de Instagram | Documentación y prueba en teléfono | Al volver cae en «Confirmando» | El conductor y las pruebas |
| 6 | Apple Pay y Google Pay: si se ofrecen, registrar el dominio, y cómo se pagan en computadora | Las dueñas y la pasarela | No se enseñan | El dibujo de Pago y `enLinea.formas` |
| 7 | Meses sin intereses | Las dueñas | No se enseñan | El dibujo de Pago y un ajuste |
| 8 | Si reconoce una tarjeta que ya pagó una muestra | La pasarela | Código, cuenta y celular | Una revisión más en la sección 7, solo si las dueñas la quieren |
| 9 | Sus motivos de rechazo | Documentación | Los seis de la sección 4 | La tabla de traducción del conductor |
| 10 | Los dominios que necesita cargar | Documentación | Ninguno | `origenes` |
| 11 | Si da la hora del cobro, si tiene estado «en proceso», si deja cancelar un cobro, cuánto dura su clave contra repetidos y cuál es el vencimiento mínimo de un cobro | Documentación | El simulado cubre todas las variantes | El conductor; y `minutosCobro`, si el mínimo es mayor |
| 12 | Sus avisos: firma, nombres, orden y cuánto tardan | Documentación y cuenta de prueba | Los normalizados de la spec 3 §6 | El conductor y dar de alta la dirección del aviso |
| 13 | Con qué nombre sale el cargo en el estado de cuenta, y si el tope por operación alcanza para el paquete más caro | Alta de la cuenta | Nada | Se pide al dar de alta |
| 14 | Cómo se prueba: cuenta de prueba, tarjetas de prueba y qué carteras solo se prueban con tarjeta real | Documentación | El simulado | El plan de pruebas del 3b-2 |

SPEI, el link de pago y el costo de devolver son del 3f y del 3d.

## 13. Cómo se parte y en qué orden

| Paquete | Qué trae | Espera |
|---|---|---|
| **Códigos** (sale del 3e) | `discount_code` con lo de la sección 7, crearlos, darlos, y usarlos en caja | 3a y 3c |
| **3b-1 · La compra, sin pasarela** | Todo lo de esta spec con el conductor simulado: compra, lugar apartado, entrega, Pagos y recibos, «Por revisar», ajustes | 3a, códigos y sus dibujos |
| **3b-2 · La pasarela** | El conductor real, su pieza en Pago, carteras si van, y los pagos reales de prueba | 3b-1 y la sección 12 contestada |

**Orden:** 3a → 3c → 3d → códigos → 3b-1 → 3b-2. El regalo y el 3f van después. El 3b-1 puede ir antes que el 3d si conviene: mientras tanto, «Por revisar» no trae «Devolver» y un reembolso se hace en el tablero de la pasarela.

**Migraciones:** la de códigos crea `discount_code` y `discount_code_use` con las columnas nuevas. La del 3b-1:
- crea `payment_hold` (con `close_reason`), `payment_attempt` (pago, alumna, motivo y hora de cada rechazo) y `code_attempt` (alumna y hora de cada código equivocado);
- `sale` suma `class_id`, `reformer_id` (lo que pidió, vacíos si no llevaba clase) y `terms_version`, que se llenan al nacer y no cambian;
- `payment` suma `gateway_state` (vacío, `en_proceso`, `rechazado`, `no_pagado` o `sin_respuesta`) y `checked_at`. Se pueden cambiar mientras el pago no esté `pagado`; `failure_code`, también;
- `receipt` suma `emailed_at` (de vacío a lleno), `email_attempts` y `email_next_try_at`.

**Antes de encender «Cobrar en línea» para el público:**
1. el 3d en producción;
2. la sección 12 contestada, las llaves reales y la dirección del aviso dada de alta;
3. un pago real y su devolución real, hechos por el usuario, con su recibo recibido;
4. los Términos revisados por las dueñas en lo de reembolsos y vigencia;
5. los datos del recibo (razón social, RFC, dirección) y el WhatsApp del estudio, puestos;
6. al menos una persona con `caja.ingresos` que sepa usar «Por revisar».

## 14. Lo que se dibuja antes de programar

Lo dibuja Fable y lo aprueba el usuario (regla de `CLAUDE.md`). Cada pantalla, en celular (390 × 844), tableta (768) y computadora. **Todo menos el hueco de la pieza se puede dibujar ya.**

**Alumna:**
- Elegir lugar con «Elegir paquete», y su propio lugar apartado en el horario y en Elegir lugar.
- Elige tu paquete: con clase, sin clase, uno que no alcanza para la clase, la muestra que pide código, y el recomendado con su sello (el dibujo de computadora lo trae en carbón, de antes).
- El código: pedirlo, escribirlo, equivocado, ya usado, vencido; y el de descuento en Pago.
- Pago con todos los estados de la sección 4, el hueco de la pieza y los seis motivos; el tiempo en sus tres momentos (normal, 2 minutos, se acabó). El dibujo de hoy trae «Transferencia», que no va en el 3b, y Apple Pay, que espera.
- «Pago listo», con clase pendiente y sin clase (✕ en vez de «Ahora no», D-69), perdió el lugar, sin entregar, cerrada, y regreso sin sesión.
- Sin clases y «Tu paquete venció.» con «Comprar otro igual» (hoy el dibujo lleva ✕ y «Ahora no» a la vez).
- Los botones de comprar en Paquetes y la tarjeta de la columna derecha (sin «Regalar clases», que llega con el regalo).
- Pagos y recibos (lista, vacía, confirmándose), el recibo (vigente, sustituido, cancelado, con devolución), el PDF y el correo del recibo. Nunca se vistieron con la línea vigente.
- Los tres avisos de la sección 6.

**Panel:** «Por revisar» (lista, vacía, cada tipo, «Ya lo revisé», lo ya revisado) y su aviso en el Inicio; dar un código de muestra y sus tres respuestas; la lista de códigos y crear uno; el lugar apartado en el salón; los ajustes.

Para el dibujo: entre Elige tu paquete y Pago hay una carga de página, así que no puede haber una animación que dependa de las dos.

## 15. Cambios a otras specs

**A la spec 3.** Si el 3a todavía no se programa, su plan los toma desde el inicio:

| # | Dónde | Qué cambia |
|---|---|---|
| 1 | §3.1, §7 (reloj), §8.2, §8.7, §13 | La venta **ya no vence con su lugar**: cada uno lleva su tiempo. El reloj de pagos los cierra por separado, y una venta con el pago `en_proceso` espera 2 minutos más |
| 2 | §6, aviso normalizado | Suma `cobro.rechazado`: un intento no pasó pero el cobro sigue vivo. No cambia el estado del pago; deja su fila en `payment_attempt` y anota `failure_code`. Sobre un pago que ya no está `pendiente` queda `ignorado`, como `cobro.fallido`, pero si no está `pagado` deja igual su fila en `payment_attempt` cuando ese rechazo no se había contado: cada rechazo cuenta una sola vez para el tope, lo vea primero la consulta o el aviso (llave: el pago y su intento, `payment_attempt.attempt_ref`; F1 del 3b-1). `cobro.fallido` queda para el cobro que ya no sirve |
| 3 | §6, `consultarCobro` y avisos | Suman el estado `en_proceso` y `cobradoEn`, la hora del cobro, que es la que guarda `payment.paid_at` en los pagos en línea |
| 4 | §6, `crearCobro` | Recibe `volverA`, la dirección de la compra |
| 5 | §6, `capacidades` | Suma `reintentoMismoCobro`, `origenes` y `modo` (prueba o real) |
| 6 | §6, conductor simulado | Suma «en proceso», rechazo con cobro vivo y con cobro muerto, cada uno de los seis motivos, confirmación tardía con `cobradoEn` anterior, y no contestar |
| 7 | §8.3, §8.4 | Otra compra en la misma clase se lleva el lugar sin ofrecerlo. La lista de archivos es la de la sección 5 |
| 8 | §8.5 | Con `reintentoMismoCobro`, reintentar no crea otro pago |
| 9 | §8.8 | Solo intenta reservar si el cobro fue a tiempo (sección 6) |
| 10 | §8.9 | La compra de una clase cancelada sigue abierta, sin lugar. El aviso a la alumna es su propia pantalla |
| 11 | §7, «Después de guardar» | El recibo no va por los avisos del 2: va directo y siempre |
| 12 | §3.10, §11.4, §14, §21 | Los códigos: tipo `acceso`, a nombre de quién, `codigos.dar`, y se construyen antes que el 3b |
| 13 | §3.1, §3.3, §3.7, §3.10, §5.1 | Las columnas y tablas nuevas de la sección 13, y qué dejan cambiar los disparadores |
| 14 | §9, carrera 12 | La revisión de la muestra es la de la sección 7, igual para ofrecer, cobrar y entregar. Una compra en línea abierta ya no frena la venta en caja: la cancela, salvo que esté pagada o en proceso |

**A la spec 2A:** «Tu plan y pago» sale del paso a paso (decisiones, §2 y §5); la regla 14 lleva los dos tiempos y «una vez por clase»; §7 suma el recibo como segunda excepción a los interruptores, y los tres avisos nuevos.

**A `PAQUETES-3-4-5.md` y la hoja de ruta:** la partición y el orden de la sección 13.

## 16. Pruebas

- **Funciones puras:** `estadoDeCompra` (cada renglón de la sección 4 y las combinaciones que no deben existir), el vencimiento del lugar, la regla de la muestra, leer y escribir un código, los montos con descuento.
- **Postgres real**, con dos conexiones a la vez: las carreras de la sección 17 marcadas con **P**.
- **Navegador con el conductor simulado**, en celular y computadora: el camino completo desde una clase y desde Paquetes, cada motivo de rechazo, el tiempo que se acaba, volver del banco, sin señal, la muestra con código, descargar el recibo, y «Por revisar». También a otra hora (`test:e2e:hora`): el tiempo del lugar cruzando la medianoche y una clase que empieza en 5 minutos.
- **Seguridad:** la CSP abierta solo en `/compra/*`; la compra, el recibo y el PDF de otra alumna responden 404; el simulado no existe en producción.
- **Con la pasarela (3b-2):** todo lo anterior con su cuenta de prueba, más un iPhone con la app instalada, Safari, Chrome en Android y el navegador de Instagram.

## 17. Casos para romperlo

Los escribe esta spec en lugar de una sesión aparte (`PAQUETES-3-4-5.md` §1, punto 4). Cada uno es una prueba con su resultado.

**Cobrar una sola vez**

| # | Caso | Debe pasar |
|---|---|---|
| 1 **P** | Dos toques a «Continuar» | Una compra, un cobro |
| 2 | La misma compra en dos pestañas, y paga en las dos | Un cobro. Si la pasarela cobrara dos, el segundo es pago de más, en «Por revisar» |
| 3 | Paga, se va la señal antes de la respuesta y recarga | «Confirmando», y luego pagada. Nunca el formulario otra vez mientras no se sepa |
| 4 | Con un pago en proceso, empieza otra compra desde otro aparato | No la empieza; la lleva a la que está confirmándose |
| 5 **P** | El aviso y `revisarCompra` llegan a la vez | Un paquete, una reserva, un folio, un recibo |
| 6 | El servidor se cae entre guardar la compra y llamar a la pasarela | El reintento usa la misma clave; un solo cobro |
| 7 | Escribe el código cuando ya había abierto el pago | El cobro viejo se cancela; si aun así se paga, es un pago tardío y se entrega lo que pagó, salvo que la compra nueva (o una posterior) ya esté `pagada`: entonces es pago de más, la vieja sigue `cancelada`, nada se entrega y sale en «Por revisar» (spec 3 §7, `cobro.pagado`; respuesta del usuario, 2026-12-20). También con dos aparatos a la vez, si la que se paga empezó antes y se guardó después (2026-12-21; lo que no cubre, en la spec 3 §7). Igual si la vieja se dejó vencer (`vencida`) y la nueva, creada después que ella (aunque sea segundos antes de que el reloj la venciera), ya está pagada (M5 y M1, 2026-12-20) |

**El lugar**

| # | Caso | Debe pasar |
|---|---|---|
| 8 **P** | Escribe un código con lista de espera en su clase | Conserva su lugar; a la fila no se le ofrece |
| 9 | Entra a su compra desde la campana, el horario o Pagos y recibos | La pieza carga igual en las tres; al salir, los permisos del navegador vuelven a ser los de siempre |
| 10 **P** | Empieza otra compra justo cuando se paga la primera en otra pestaña | No la cancela: la lleva a la pagada |
| 11 | A los 30 minutos su banco sigue verificando | «Confirmando», nunca «no se te cobró»; si se paga, se entrega |
| 12 **P** | Dos alumnas tocan «Continuar» por el mismo reformer | Una lo aparta; a la otra se le dice antes de la tarjeta |
| 13 **P** | Una lo aparta mientras otra lo reserva con su paquete | Solo una |
| 14 **P** | Paga en el segundo 9:59 y el reloj lo suelta en ese momento | Tiene su reserva, o «perdió el lugar» si la fila ya lo tomó. Siempre su paquete |
| 15 | Su banco la verifica del minuto 9:30 al 11:00 | El lugar la espera hasta 2 minutos más y queda reservada |
| 16 | Se acaba el tiempo con la tarjeta a medio escribir | Sigue escrita; paga el paquete y puede reservar después |
| 17 | Deja vencer el tiempo, sale y vuelve a tocar la misma clase | La compra va sin lugar |
| 18 | Alterna entre dos clases para guardar las dos | Nunca dos a la vez, y cada una con sus 10 minutos desde la primera vez |
| 19 | Aparta en una clase que empieza en 4 minutos | El lugar vence al empezar la clase, no a los 10 minutos |
| 20 **P** | El estudio cancela la clase mientras el banco cobra | Paquete sí, reserva no; se le dice que la canceló el estudio |
| 21 **P** | El estudio mueve la clase una hora mientras paga | No queda reservada a la hora nueva |
| 22 **P** | Sacan de uso su reformer y hay otro libre | Cambia de número en su pantalla y al pagar queda en ese |
| 23 | Vence el lugar de una clase con lista de espera | Se ofrece a la primera de la fila, una vez |
| 24 | La pasarela no contesta cuando el lugar llega a cero | Se suelta a más tardar a los 13 minutos, aunque el reloj de pagos esté caído |

**La entrega**

| # | Caso | Debe pasar |
|---|---|---|
| 25 | Paga con la compra ya cerrada (30 minutos) | Paquete, recibo y `compra_lista`; con otra compra suya ya pagada que la reemplazó, pago de más (spec 3 §7) |
| 26 | El estudio cambia el precio o deja de vender ese paquete mientras paga | Recibe lo que compró, al precio que vio |
| 27 | Compra con otro paquete todavía vigente | Entra en fila; si su clase no la cubre el nuevo, se supo antes de pagar |
| 28 | El estudio le da un paquete mientras paga | Los dos quedan, en fila, y su clase reservada una vez |
| 29 | Desactivan su cuenta mientras paga | Paquete y recibo, sin reserva |
| 30 | Falla algo a media entrega | Se deshace entera y el reintento la aplica; nunca cobrada sin paquete y sin anotar |
| 31 | El correo del recibo falla | Se reintenta; no toca la compra |

**La muestra y los códigos**

| # | Caso | Debe pasar |
|---|---|---|
| 32 **P** | Dos cuentas con el mismo celular compran la muestra a la vez | Solo una abre la compra |
| 33 **P** | Recepción le vende la muestra en caja con una compra en línea abierta | Sin pagar: la de línea se cancela y la de caja se hace. Pagada o en proceso: a Recepción se le dice y no se vende. Si el pago en línea llega después: el cobro se queda, «sin entregar», en «Por revisar» |
| 34 **P** | Dos personas usan el mismo código a la vez | Solo una |
| 35 | Usa el código, no paga y la compra se cierra | El código vuelve a servir |
| 36 | Escribe un código de promoción para abrir la muestra | No la abre |
| 37 | Apagan «La muestra pide código» con una compra abierta | Esa compra sigue igual |
| 38 | Prueba códigos al azar | Se detiene a los 10 por hora, sin decir cuáles existen |

**Quien quiere hacer trampa**

| # | Caso | Debe pasar |
|---|---|---|
| 39 | Cambia el precio, el paquete o la dueña en lo que manda el navegador | El servidor usa lo suyo, o 404 |
| 40 | Abre la compra o el recibo de otra alumna, o el suyo después de que la venta se rehízo a otra | 404; el suyo dice que se canceló, sin datos de la otra |
| 41 | Un aviso falso de «pagado» a nuestra dirección | No entrega nada (spec 3 §6) |
| 42 | Un aviso verdadero con otro monto | No entrega; «Por revisar» |
| 43 | Prueba seis tarjetas seguidas | A la quinta rechazada se cierra el pago por una hora |
| 44 | Escribe `/compra/[id]` de una compra ya pagada | Ve cómo quedó; no puede pagar otra vez |

## 18. Dudas para las dueñas

Pasan a la sección 11 de la spec 2A, la lista única, al unir esta. Las de la pasarela, Apple Pay, meses sin intereses, IVA, reembolsos y datos del recibo ya están ahí.

1. **Código de la muestra:** si quien lo pide paga el precio de siempre, uno especial o nada, y cuántos días vale. Mientras: precio de siempre, 15 días. Frena a quien llega de noche, cuando nadie contesta; si lo ven, se apaga en Ajustes.
2. **Los minutos del lugar:** si 10 les parecen bien. Mientras: 10.
3. **Quién atiende «Por revisar»** y qué tan seguido lo ve.

## 19. Lecturas de esta spec

Lo que no estaba dicho y se resolvió al escribir. Se cambia aquí si el usuario lo ve distinto.

1. Quien llega de un precio ve Elige tu paquete con ese marcado y toca «Continuar». Al enseñar el diseño se dijo que llegaba directo a Pago; se cambió porque abrir una liga no debe crear una compra.
2. Dar un código de muestra lleva permiso propio, `codigos.dar`, para que Recepción lo tenga sin poder crear descuentos.
3. El código de muestra se da a un nombre y un celular, pero lo puede usar una cuenta con otro celular: si lo anotaron mal, ella no se queda sin su clase. El celular de su cuenta se revisa aparte.
4. Si su banco la está verificando cuando el tiempo llega a cero, el lugar la espera hasta 2 minutos más. Es una espera para no soltar un pago en camino; no se le ofrece ni se le enseña como más tiempo.
5. Si el estudio mueve la clase mientras paga, su lugar se suelta aunque la hora nueva le quedara bien.
6. Pagos y recibos no enseña cortesías.
7. «Cobrar en línea» y lo de la muestra se cambian con `politicas.editar`.
8. El alta con salud antes de pagar deja sin efecto «cuando exista el pago, después de pagar» de la 2A §2 (Conócete).

## 20. Para quien escriba los planes

- **Tres planes:** códigos, 3b-1 y 3b-2. Opus en xhigh los tres. El cobro, la entrega y el lugar apartado los programa Opus en high; las pantallas, también (tabla de `CLAUDE.md`).
- **El plan del 3a se escribe con la sección 15 a la vista:** los cambios 1 a 6 tocan la capa de pagos y cuestan menos antes que después.
- **El 3b-1 empieza** por `estadoDeCompra` y el lugar apartado con sus carreras en Postgres, antes que cualquier pantalla.
- El plan del 3b-1 vuelve a buscar quién trata ofertas (`ofrecida`) y quién calcula lugares libres, sobre el código de ese día.
- El 3b-2 no se planea hasta contestar la sección 12.
- Antes de subir, revisión de Fable en xhigh, en agente aparte (tabla de `CLAUDE.md`, pagos).
