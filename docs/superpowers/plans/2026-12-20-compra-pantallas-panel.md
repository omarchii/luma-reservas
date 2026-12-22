# Plan: pantallas de la compra en el panel (H7 y H8 del plan del 3b) y el pago tardío a «Por revisar»

> **Para quien lo ejecute:** se ejecuta con superpowers:subagent-driven-development, una tarea por agente, hasta 3 agentes de código a la vez. Los pasos usan casillas (`- [ ]`).

**Meta:** que el equipo vea y cierre «Por revisar» (página propia, su aviso en el Inicio, «Ya lo revisé» y lo ya revisado), que el salón enseñe el lugar «Apartado mientras paga», y que el pago tardío de una compra cancelada, con otra compra ya pagada, vaya a «Por revisar».

**Arquitectura:** primero el servidor (la lectura del panel, el choque de «Ya lo revisé», el pago tardío y los datos del lugar apartado), luego las pantallas, cada una contra su dibujo. Las frases de cada tarjeta salen de un archivo puro, así cada texto se compara con el dibujo en un solo lugar.

**Tecnología:** Next.js 16, TypeScript, Drizzle, Postgres (PGlite en Vitest, Postgres real en `test:pg`), Tailwind 4, Base UI, Motion, Lucide.

Escrito el 2026-12-20 por la sesión «Pantallas de la compra, el panel» (Opus high). Rama `reservas-compra-panel`, salida de `reservas-3b-1` `d2b61f0a`. **Lote U4** (junto con `reservas-compra-alumna`). No se une nada desde esta sesión.

---

## Cómo se ejecuta

- **Abrir con:** Opus, esfuerzo high. Toda tarea la programa **Opus high** (dinero y pantallas con dibujo; `CLAUDE.md`). Cada tarea lleva **revisión aparte Opus high** (contra este plan y la spec, y luego la calidad). Cada tanda de pantallas la compara **Fable medium** en agente aparte, con fotos que arman la escena del dibujo. Antes de subir, **Fable xhigh** revisa en agente aparte lo que toca dinero (T1 y T2; regla del plan del 3b, «Cómo se ejecuta», y la tabla de `CLAUDE.md` para pagos). **Todo agente con `model` y esfuerzo explícitos**; la sesión anota cada uno en el estado.
- **Worktree** `W` = `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-compra-panel`. **Puerto 3188** (`E2E_PORT=3188`); la base es la PGlite de la carpeta del worktree (`.pglite-e2e`).
- `P` = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-compra-panel`. Rutas absolutas, **sin `cd`**.
- Pruebas por tarea: `P test tests/<archivo>`; `P exec tsc --noEmit -p .`; `P lint`. Postgres real: `P test:pg tests/pg/<archivo>` (en fila con el navegador). Navegador: `$env:E2E_PORT='3188'; P test:e2e tests/e2e/<archivo>.spec.ts` (nunca sin archivo). **Antes de cualquier corrida de navegador, `tsc` y `lint` en verde**, y 6 GB libres.
- Prueba que falla primero, luego el código y luego la prueba en verde (superpowers:test-driven-development).
- Commits en español con su prefijo y la tarea al final: «Panel: … (T4)», «Compra: … (T1)». **Ninguno lleva `Co-Authored-By` ni la palabra «claude»**; antes de subir, `git -C W log --format=%B origin/reservas-3b-1..HEAD | grep -ci claude` debe dar 0.
- **Antes de empezar cada tarea:** todo nombre existente se busca con `git -C W grep -n`; si no está o cambió de firma, **para y avisa**: no se inventa.
- **Dinero: nunca suponer** (`CLAUDE.md`). T1 no supone nada de Conekta: solo decide qué hacer con un pago ya confirmado.
- **Piezas compartidas:** este plan **no toca** `src/components/kit/*` ni `src/app/globals.css`. Si una tarea lo necesita, para: la sesión avisa a la coordinación antes (la sesión de la alumna puede estar tocando lo mismo).
- **Textos:** solo los del dibujo aprobado (`ELECCIONES-COMPRA.md`, versión `1797668936-f6db`; `DIBUJO-q.md` y `fuente\p16.js`), los de la respuesta 3 del usuario en ese ELECCIONES y los que la sección «Apartado» de abajo diga que ya aprobó el usuario. **Un texto que no esté ahí no se programa**: se para y se pregunta.

### De dónde salen los valores

- El dibujo: `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\fuente\p16.css` (medidas, colores y efectos), `p16.js` (estructura y textos) y `p16-conf.js`; encima van las piezas de la línea que nombra p16.css (`d-tj`, `d-pe`, `d-al`, `b1-cp`, `d-lug-c`), que ya están construidas en el panel. **Los valores se toman del CSS, no de esta descripción.**
- Las fotos del dibujo: `node C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\panel-reservas-2026-12-05\herramientas\arma.cjs p16` arma `p16-pantallas.html`; `node …\herramientas\foto-p16.cjs <carpeta> <id>[:control=valor,…][#ancho] …` saca las fotos (todas en una corrida). Ids: `p16rev-cel`, `p16rev-tab`, `p16rev-pc`, `p16ini-cel`, `p16ini-pc`, `p16sal-cel`, `p16sal-pc`.
- **La pista «Por revisar · N | Ya revisado» va al centro en celular y tableta** (la pista al centro de la pantalla y cada letrero al centro de su pastilla; `p16.css`, `.pn.p16:not(.pc) .p16-ps`). En computadora, a la derecha del título, como abre.

### Comprobación visual de cada tarea con pantalla

Antes de su revisión, cada tarea con pantalla saca **en una sola corrida** las capturas a **390 × 844, 768 y 1280**, con la escena del dibujo (las mismas personas, montos y estados; `feedback-fotos-con-escena-del-dibujo`), y las pone junto a las del dibujo. Se miden con el inspector los espacios, tamaños, colores y letras contra `p16.css`. Las pruebas en verde no bastan. Tableta (768): el dibujo de «Por revisar» trae su ancho (`p16rev-tab`); el del aviso del Inicio y el del salón solo traen 390 y 1280, así que a 768 se mira que se acomode como el resto del panel en tableta, sin cortar ni encimar.

---

## Lo que este plan NO programa (y por qué)

| Qué | Por qué |
|---|---|
| **H9, el ajuste «Cobrar en línea» con sus minutos**, y la descripción de `politicas.editar` con «y el cobro en línea» | **No tiene dibujo** (no está en `DIBUJO-q.md`, ni en el bloque 15 «Cobros y recibos», ni en ningún ELECCIONES). `CLAUDE.md`: nada que se vea sin dibujo aprobado. El servidor (`guardarCobroEnLinea`, `puedeEncenderCobros`) ya está hecho por el 3b-1; falta la pantalla. |
| El lugar **ofrecido** de la lista de espera en el salón | Se dibujó solo «para comparar» y aprobarlo es aparte (`ELECCIONES-COMPRA.md`). |
| «Devolver» en «Por revisar» | Llega con el 3d (`DIBUJO-q.md` §6). |
| El menú con «Caja» | No se toca el armazón (`DIBUJO-q.md` §6). |

## Respuestas del usuario (2026-12-20, al enseñarle el plan) · mandan sobre todo lo de abajo

1. **A1 · pago de más.** El pago tardío de una compra cancelada por otra ya pagada no se entrega: `excess`, la venta sigue `cancelada`, «Por revisar» `pago_de_mas`. El orden contrario (A pagada antes que B) queda sin cubrir y anotado.
2. **A2 · Fable escribe lo que falta y dibuja H9**, en una vuelta chica, y el usuario lo aprueba: las frases de tarjeta que faltan (arreglo 5 incluido), **lo que ve la alumna en la compra A** (arreglo 11) y el ajuste «Cobrar en línea» (H9). La sesión le da al usuario el prompt para pegar; mientras, se programa lo demás. Al aprobarse, se suma la tarea de H9 a este plan y lo de la compra A se coordina con la sesión de la alumna (`estado.ts` es suyo).
3. **A3 · el PDF del recibo** en una ruta del equipo (T8), con la pieza de H4. Si no existe al cerrar, la rama sale sin la liga y se dice.
4. **A4 · «Reservar por una alumna» como hoy:** sigue saliendo con la clase llena. El lugar en pago solo cambia las cuentas. Manda sobre T6 («no sale “Reservar por una alumna”» ya no va).

## Apartado: lo que esperaba una respuesta del usuario (ya contestado arriba)

- **A1 · El pago tardío (T1):** ¿se trata como **pago de más** (no se entrega el segundo paquete, la venta cancelada no cambia y va a «Por revisar» con la tarjeta de «pagó dos veces»)? Recomendado. La otra opción es entregarlo y además mandarlo a «Por revisar», que pide un tipo nuevo, una migración y una frase sin dibujo.
- **A2 · Frases de tarjeta que el dibujo no trae (T3):** el dibujo trae 8 casos. Faltan: (a) un aviso que no cuadra **con** venta conocida (otro monto, la pasarela lo contradice, otra referencia, el banco reclamó un pago que ya no cabe en la venta); (b) un aviso en error **que ya se anotó solo**; (c) `sin_entregar` que no es de la clase muestra (`DIBUJO-q.md` §6 propone «Regina pagó 12 clases, pero no se le pudieron cargar.», sin aprobar). Opciones: Fable los escribe en una vuelta chica y el usuario los aprueba (recomendado), o el usuario aprueba aquí unos textos.
- **A3 · «Ver la venta» (T8):** no hay en el panel ninguna página de venta ni de recibo, ni una lectura del recibo con permiso del equipo. Abrir «el recibo de esa venta» puede ser el **PDF del recibo** (lo hace H4 en la rama de la alumna) en una ruta del equipo, o quitar la liga hasta Caja.

---

## Archivos

| Archivo | Qué hace | Tarea |
|---|---|---|
| `src/lib/pagos/aplicar.ts` (cambia) | `cobroPagadoTx`: el pago tardío de una venta cancelada con otra compra pagada es pago de más | T1 |
| `tests/pg/compra-tardio-cancelada.pg.test.ts` (nuevo) | La carrera en Postgres real | T1 |
| `tests/pagos-aplicar-cancelada.test.ts` (nuevo) | Los casos en PGlite | T1 |
| `docs/superpowers/specs/2026-12-08-pagos-dinero-design.md` (cambia) | Spec 3 §7 (`cobro.pagado` y la tabla de «Por revisar») | T1 |
| `src/lib/dinero/revisar.ts` (cambia) | `yaRevisadas`, `CosaPorRevisar.aviso.siguienteIntento`, el choque de «Ya lo revisé», quién revisó | T2 |
| `tests/dinero-revisar.test.ts` (cambia) | Sus pruebas | T2 |
| `src/lib/panel/por-revisar/frases.ts` (nuevo) | Puro: de una cosa a lo que dice su tarjeta | T3 |
| `tests/por-revisar-frases.test.ts` (nuevo) | Cada caso contra el texto del dibujo | T3 |
| `src/app/panel/por-revisar/page.tsx`, `loading.tsx`, `vista.tsx`, `tarjeta.tsx`, `hoja-revisado.tsx`, `actions.ts` (nuevos) | La página, sus tarjetas, la hoja y la acción | T4 |
| `src/lib/panel/donde-estas.ts` (cambia) | Migas «‹ Inicio» de `/panel/por-revisar` | T4 |
| `src/app/panel/muestrario/por-revisar/{page,muestra}.tsx` (nuevos) | La escena del dibujo para las fotos | T4 |
| `src/lib/equipo/inicio/te-esperan.ts`, `src/app/panel/inicio/te-esperan.tsx`, `te-esperan-textos.ts` (cambian) | La tarjeta «Hay N pagos por revisar» | T5 |
| `src/lib/equipo/dia.ts` (cambia) | `LugarEquipo.enPago` con nombre y hora | T6 |
| `src/lib/panel/lugares.ts`, `src/lib/panel/reservar.ts`, `src/lib/panel/clases/dia.ts`, `src/lib/panel/clases/clase.ts`, `src/app/panel/clases/vista-clase.tsx`, `src/components/panel/figura-lugares.tsx`, `src/app/panel/inicio/clases-hoy.tsx` (cambian) | El lugar en pago cuenta como ocupado en toda la pantalla, y su renglón y su círculo | T6 |
| `src/lib/equipo/para-mover.ts`, `src/lib/equipo/reformers.ts`, `src/app/panel/clases/hoja-cancelar-clase.tsx`, `hoja-mover.tsx`, `src/app/panel/ajustes/reformers/hojas-reformer.tsx` (cambian) | El renglón del lugar apartado entre lo afectado | T7 |
| `tests/e2e/capturas-panel-compra.spec.ts` (nuevo) | Las fotos de la Red de lo nuevo | T4 a T7 |

---

## Tareas y tandas

| Tanda | Tareas a la vez | En fila, y por qué |
|---|---|---|
| A | **T2**, **T5**, **T6** | Archivos distintos. T5 es la dueña de `inicio/te-esperan.tsx` (también exporta `NadaTeEspera`, que T4 usa). |
| B | **T3 → T4** (un agente, en orden), **T7**, **T1** (si ya hay respuesta A1) | T4 usa T2, T3 y la exportación de T5; T7 usa T6. T1 y T2 no corren `test:pg` a la vez (misma base de pruebas). |
| C | **T8** (si A3 lo pide) y las fotos de la Red | Al final: una sola corrida de capturas. |

**Cada tarea con pantalla escribe su propio archivo de capturas** (`tests/e2e/capturas-panel-por-revisar.spec.ts` T4, `capturas-panel-inicio-pagos.spec.ts` T5, `capturas-panel-salon-pago.spec.ts` T6, `capturas-panel-hojas-pago.spec.ts` T7): ninguna toca el de otra. Las capturas se sacan juntas al cerrar cada tanda, en una sola corrida.

## Lo que corrigió la revisión del plan (Opus high, 2026-12-20)

Manda sobre las tareas de abajo donde choquen.

1. **T2 hace también `porDevolverCents` con `cancelada`** (`revisar.ts:212-215`): una venta `cancelada` con un pago de más devuelve todo lo disponible, como `anulada` (si no, la tarjeta diría «Sobran $0»). Con su prueba (una venta cancelada con un pago `excess` armada a mano; no espera a T1).
2. **T2: quién revisó.** `reviewed_by` es el id de la **cuenta** (`user.id`; `acceso.ts:117`). El nombre corto sale del miembro del equipo de esa cuenta; para Soporte (sin miembro), lo que ya enseñe el panel en la bitácora para Soporte (`shownName`, `src/lib/audit.ts:8`, y donde se pinte). Si no hay precedente visible, **para y pregunta**.
3. **T2 suma `CosaPorRevisar.reembolso.pedidoEn`** (cuándo se pidió el reembolso) para «Pedida el sábado 5…».
4. **T2: `NOTA_VACIA` y `NOTA_LARGA` nunca se enseñan:** la hoja apaga «Guardar» antes (vacía o pasada) y enseña el texto del dibujo; si el servidor las devuelve igual (otra pestaña), la hoja enseña el del dibujo para la nota larga y apaga el botón para la vacía.
5. **T3: «Ya está anotado en su venta» no se puede saber en el 3b-1** (contracargo y reembolso externo siempre quedan `no_cuadra` sin anotar, `aplicar.ts:89-92`). Esas dos frases de estado pasan al apartado A2; la frase de arriba («El banco de {Nombre} reclamó un pago.», «Se devolvió dinero desde Conekta.») sí está dibujada. El monto de «Sobran {monto}» es `venta.porDevolverCents` (tras el arreglo 1); «de la clase muestra» se reconoce por el tipo del renglón (`renglon`; búscalo en `sale_line`/`delivery_issue`, no lo supongas).
6. **T4: la acción va con `runAction`** (`src/lib/action-result.ts:62`), como las demás que leen la sesión; `tests/write-guard.test.ts` lo exige.
7. **T4:** `NadaTeEspera` se exporta **con props** (título y renglón) desde T5, sin cambiar lo que enseña el Inicio; en «Por revisar» va dentro de una tarjeta (`d-tj p16-vc`). En computadora la hoja también es **ventana al centro**. Con el choque, el error va solo en la hoja **y la tarjeta sale de la lista**. «‹ Inicio»: `migasDe` excluye `/panel` de `PARTES`; hace falta un caso propio para `/panel/por-revisar`, no solo `NOMBRES_DE_HIJAS`.
8. **T6:** `tests/compra-barrido.test.ts:264` espera `enPago: true`: se ajusta. La **semana** también cuenta el lugar en pago (`ClaseDeLaSemana.ocupados`, `src/lib/equipo/semana.ts:179`; `lugaresDeSemana`, «llenas», «quedan», `vista-semana.tsx`), y `vista-dia.tsx`, `hoja-reservar.tsx`, `inicio-cancelar.ts:40` e `inicio/hoja-cancelar.tsx:208` se revisan (varios se arreglan solos por las funciones de ayuda). El texto del lector de pantalla para `'pago'` (`TEXTO_LUGAR`, `resumenLugares`) es el del dibujo, «Apartado mientras paga». **En el selector de lugar** (`hoja-reservar`, `ParaElegir`) el círculo del cronómetro no tiene dibujo: ahí el lugar en pago se enseña **como un lugar tomado, con la pieza que ya existe**, sin ícono nuevo. Pruebas: `tests/clases-*`, `tests/equipo-*`, `tests/inicio-*` (no `tests/panel-`).
9. **T7, sacar un reformer:** `planReformerFuera` no calcula los apartados; los mueve `sacarReformerEnTx` con `freeReformers` después de mover las reservas y con `cedidos` (`reformer-fuera.ts:170-183`). Se saca ese reparto a una función pura que usen **los dos** (la vista previa y la acción), con su prueba; nunca dos cálculos. `lista-no-cabe.tsx` y `logica.ts` (`estadoHojaSacar`) entran en la lista de archivos. Pruebas: `tests/ajustes-reformers*`, `tests/equipo-reformers*`, `tests/clases-*`.
10. **T1, spec:** la excepción va **en** el renglón de la §7 que dice «`abierta`, `vencida` o `cancelada` … entrega» (l. ~286), no debajo. La spec 3b (l. ~232, `venta_en_caja`) ya manda a «Por revisar» el pago tardío de una compra cancelada al vender en caja; T1 no lo cubre (es del 3c): se anota para Caja. **La prueba de Postgres** decide por el orden en que se confirmó cada pago: si B quedó `pagada` antes de que se aplique A, A es pago de más; si A se aplicó primero, las dos se entregan (lo de hoy, anotado). Los candados bastan: los dos caminos toman `lockStudentRow` de la misma alumna (`aplicar.ts:142`) y una venta en línea solo pasa a `pagada` en `aplicar.ts:207`.
11. **Bloqueante de T1: qué ve la alumna en la compra cancelada.** Su pago vencido queda `en_proceso` o `sin_respuesta` (`marcaAlVencer`) y, pagado, ya no cambia (`payment_inmutable`): con la venta `cancelada`, `estadoDeCompra` (`src/lib/compra/estado.ts:137-150`) la deja en «Confirmando» y su lista de recibos también, 25 h. Y «Esta compra se cerró. No se te cobró nada.» (spec 3b §4) sería falso. **Es un estado sin dibujo:** va en el apartado A1, y `estado.ts` es de la sesión de la alumna (se coordina antes de tocarlo).

Fable medium compara al cerrar la tanda B (todas sus pantallas en una corrida) y otra vez al cerrar la C. Fable xhigh revisa T1 y T2 antes de subir.

---

### Tarea T1: el pago tardío de una compra cancelada, con otra compra ya pagada, va a «Por revisar»

El usuario dijo que sí el 2026-12-20 (`compra-3b-estado.md`, «Cierre de la sesión 6», duda 1). **Espera la respuesta A1**; lo de abajo es la opción recomendada.

**Archivos:** `src/lib/pagos/aplicar.ts` (`cobroPagadoTx`, cerca de `const deMas = …`); pruebas nuevas `tests/pagos-aplicar-cancelada.test.ts` y `tests/pg/compra-tardio-cancelada.pg.test.ts`; spec 3 §7.

**La regla:** un `cobro.pagado` ya confirmado que cubre una venta `cancelada` es **pago de más** (como una venta `pagada` o `anulada`: `excess = true`, la venta no cambia, nada se entrega ni se reserva, y nace `money_review` `pago_de_mas`) **si** existe otra venta de la misma alumna, `channel = 'en_linea'`, `status = 'pagada'`, con `created_at >= venta.closed_at`. Por qué esa condición: `crearTx` (`src/lib/compra/empezar.ts`, «`status: 'cancelada', closedAt: now`») cancela la anterior y crea la nueva con el mismo `now`. Así entra también la cadena (la 1 la canceló la 2, la 2 la canceló la 3, se pagó la 3) y no entra una compra vieja de otro mes. Sin esa otra venta pagada, todo sigue como hoy (se entrega).

- [ ] **Paso 1.** Antes de empezar: `git -C W grep -n "cancelada" -- src/lib` para confirmar que `crearTx` es el único lugar que cancela una venta en línea; si hay otro, **para y avisa**. Lee el CHECK de `money_review` para `pago_de_mas` (`src/db/schema/dinero.ts`, cerca de la l. 517) y `payment_excess_check` (l. 260): deben aceptar una venta `cancelada`. Si no, **para y avisa** (sería una migración).
- [ ] **Paso 2 · pruebas en rojo** (`tests/pagos-aplicar-cancelada.test.ts`, con los ayudantes de `tests/pagos-aplicar*.test.ts` y `compraDePrueba`):
  1. La venta A cancelada por la B (misma `now`), la B `pagada`, llega el cobro de A: el pago de A queda `pagado` con `excess = true`; A sigue `cancelada`; ningún paquete nuevo (`student_package` cuenta 1); nace un `money_review` `pago_de_mas` con `payment_id` del pago de A y `sale_id` de A; la bitácora dice `venta.pago_de_mas`; no hay reserva ni aviso a la alumna (`avisarCompraTx` no se llamó).
  2. La cadena A → B → C con la C pagada y el cobro tardío de A: pago de más.
  3. A cancelada por la B y la B **sin pagar** (`abierta` o `vencida`): como hoy, A queda `pagada` y se entrega.
  4. La alumna tiene una venta en línea `pagada` **de antes** de A (`created_at < A.closed_at`) y A cancelada: como hoy, se entrega.
  5. Una venta `pagada` de **otra** alumna no cuenta.
  6. El mismo aviso dos veces: la segunda vez sale `ignorado`, sin otro `money_review`.
- [ ] **Paso 3.** Correr `P test tests/pagos-aplicar-cancelada.test.ts`: los casos 1 y 2 fallan (hoy se entrega).
- [ ] **Paso 4 · el código.** En `cobroPagadoTx`, con la venta ya bloqueada:

```ts
// Spec 3 §7 (2026-12-20, respuesta del usuario): el pago tardío de una compra que se canceló porque ella empezó otra,
// cuando esa otra (o una posterior) ya se pagó, no se entrega: es pago de más y va a «Por revisar» para que Gerencia lo
// devuelva desde Conekta. Sin otra pagada, se entrega como siempre.
const canceladaConOtraPagada =
  venta.status === 'cancelada' && venta.channel === 'en_linea' && venta.studentId && venta.closedAt
    ? await hayOtraCompraPagada(tx, { studentId: venta.studentId, ventaId: venta.id, desde: venta.closedAt })
    : false;
const deMas = venta.status === 'pagada' || venta.status === 'anulada' || canceladaConOtraPagada;
```

  Con `hayOtraCompraPagada` en el mismo archivo: `select 1 from sale where student_id = $1 and id <> $2 and channel = 'en_linea' and status = 'pagada' and created_at >= $3 limit 1`. Las ventas de la alumna ya están protegidas por `lockStudentRow` (la otra compra no puede cambiar de estado a media lectura sin pasar por ese candado; confírmalo en `entregarVentaTx` y en `cobroPagadoTx` de la otra venta; si no lo pasa, **para y avisa**). `bloquearVentas` debe traer `channel`, `studentId` y `closedAt`; si no los trae, se suman a su `select`.
- [ ] **Paso 5.** `P test tests/pagos-aplicar-cancelada.test.ts` en verde, y luego `P test tests/pagos-aplicar` y `P test tests/compra-` completos.
- [ ] **Paso 6 · Postgres real** (`tests/pg/compra-tardio-cancelada.pg.test.ts`, como `tests/pg/compra-*.pg.test.ts`): dos transacciones a la vez, el aviso tardío de A y el de B (la B `abierta` con su pago pendiente). Sea cual sea el orden en que tomen los candados, al final **hay un solo paquete entregado** por ese par cuando B ganó primero, o dos entregados cuando A ganó primero y B todavía no estaba pagada (caso 3, el de hoy). Lo que no puede pasar es que las dos vean a la otra «sin pagar» y entreguen dos con un `money_review` de menos: si la prueba lo encuentra, **para y avisa**, sin arreglarlo por cuenta propia. `P test:pg tests/pg/compra-tardio-cancelada.pg.test.ts`.
- [ ] **Paso 7 · spec 3 §7**, en `cobro.pagado`, después de «Si su venta ya estaba `pagada`…»: «**Si su venta está `cancelada` porque la alumna empezó otra compra en línea, y esa otra (o una posterior) ya está `pagada`** (otra venta suya en línea, `pagada`, creada desde que se canceló esta): también es pago de más, con `excess`, la venta sigue `cancelada`, nada se entrega ni se reserva y sale en «Por revisar» como `pago_de_mas` (respuesta del usuario, 2026-12-20). Sin esa otra compra pagada, se entrega como cualquier pago tardío.» En la tabla de «Por revisar», en `pago_de_mas`: «Un pago entra con `excess` (también el pago tardío de una compra cancelada por otra ya pagada)». Busca con `git -C W grep -n "cancelada" -- docs/superpowers/specs/2026-12-16-alumna-paga-design.md` si la spec 3b dice lo contrario en §6; si lo dice, ajústala con la misma frase y anótalo en el estado.
- [ ] **Paso 8.** `tsc` y `lint` en verde. Commit: «Compra: el pago tardío de una compra cancelada por otra ya pagada es pago de más y va a Por revisar (T1)».

**Anotado, fuera de esta tarea:** si el cobro tardío de A llega **antes** de que se pague la B, A se entrega y luego la B también (dos paquetes, sin «Por revisar»). Es la carrera que K2 achica con «confirmando»; esta tarea no la cierra. Va al estado como duda para el usuario.

---

### Tarea T2: lo que «Por revisar» necesita del servidor

**Archivos:** `src/lib/dinero/revisar.ts`; `tests/dinero-revisar.test.ts`.

- [ ] **Paso 1 · pruebas en rojo:**
  1. `yaRevisadas(db, e, { limite: 50 })` pide `caja.ingresos` (lanza sin él, como `porRevisar`), trae solo filas con `reviewed_at`, **de la más reciente a la más vieja por `reviewed_at`**, con el mismo `CosaPorRevisar` más `revision: { nota, porNombre, en }`. `porNombre` es el **nombre corto** del miembro del equipo (`reviewed_by` es su id: busca cómo `src/lib/equipo/*` da el nombre corto, `short`, y úsalo; si `reviewed_by` no es un id de miembro, **para y avisa**).
  2. `CosaPorRevisar.aviso` suma `siguienteIntento: Date | null` (el `next_try_at` de `gateway_event`).
  3. **El choque:** si otra persona ya la revisó, `yaLoRevise` lanza `UserFacingError('<Nombre corto> ya lo revisó.')` (texto aprobado en `ELECCIONES-COMPRA.md`, respuestas del usuario, 3: «Ximena ya lo revisó.»), sin cambiar nada. Si la revisó la misma persona (doble toque), regresa sin error. Hoy regresa sin error en los dos casos (`revisar.ts:300`): la prueba que lo dice se cambia.
  4. `porRevisar` sigue igual en todo lo demás.
- [ ] **Paso 2.** `P test tests/dinero-revisar.test.ts`: fallan 1 a 3.
- [ ] **Paso 3.** El código. `yaRevisadas` usa la misma transacción de solo lectura que `porRevisar` y el mismo armado de cada cosa (sácalo a una función común si hoy está dentro de `porRevisar`; no copies). El índice: si `money_review` no tiene uno que sirva a `reviewed_at desc`, no se agrega en esta tarea (son pocas filas) y se anota.
- [ ] **Paso 4.** En verde, y `P test tests/compra-revisar.test.ts tests/pagos-` sin regresiones. `tsc`, `lint`. Commit: «Dinero: lo ya revisado, el siguiente intento del aviso y el choque de Ya lo revisé (T2)».

---

### Tarea T3: las frases de cada tarjeta (puro)

**Archivos:** `src/lib/panel/por-revisar/frases.ts`; `tests/por-revisar-frases.test.ts`.

```ts
export type TarjetaPorRevisar = {
  id: string;
  /** La frase de arriba («Mariana pagó dos veces la misma compra.»). */
  que: string;
  /** null: «No sabemos de quién es», con el círculo de línea y sin ligas. */
  alumna: { id: string; nombre: string } | null;
  montoCents: number;
  cuando: Date;
  /** Cómo está hoy ese dinero: su ícono Lucide y su frase. */
  estado: { icono: 'banknote' | 'landmark' | 'circle-help' | 'rotate-cw' | 'timer'; frase: string };
  ventaId: string | null;
};
export function tarjetaDe(c: CosaPorRevisar, now: Date): TarjetaPorRevisar | null; // null = caso sin frase aprobada (apartado A2)
```

Los textos, **copiados de `p16.js` (`P16C`) con el nombre de pila de la alumna en lugar del de ejemplo**:

| Caso (de `CosaPorRevisar`) | `que` | `estado` (ícono · frase) |
|---|---|---|
| `sin_entregar` de la clase muestra | «{Nombre} pagó la clase muestra, pero ya la había tomado.» | banknote · «Cobrado. No se ha devuelto.» |
| `pago_de_mas` | «{Nombre} pagó dos veces la misma compra.» | banknote · «Sobran {monto}. No se han devuelto.» |
| `aviso_no_cuadra` de un contracargo, anotado en su venta | «El banco de {Nombre} reclamó un pago.» | landmark · «Lo retuvo el banco. Ya está anotado en su venta.» |
| `aviso_no_cuadra` sin pago ni venta | «Llegó un pago que no reconocemos.» | circle-help · «Está en Conekta, sin venta.» |
| `aviso_error` sin aplicar | «Un pago no se pudo anotar. Lo seguimos intentando.» | rotate-cw · «Sin anotar. Se intenta otra vez a las {h:mm AM}.» |
| `aviso_no_cuadra` de un reembolso externo, anotado | «Se devolvió dinero desde Conekta.» | banknote · «Ya salió de la cuenta. Está anotado en su venta.» |
| `reembolso_fallido` | «No se pudo devolver el dinero a {Nombre}.» | banknote · «Sigue en la cuenta del estudio.» |
| `reembolso_sin_respuesta` | «La devolución de {Nombre} lleva más de 3 días sin respuesta.» | timer (el «reloj» del dibujo) · «Pedida el {día y número}. El banco no ha contestado.» |

El ícono «reloj» del dibujo es el reloj de la línea: búscalo en `p16-lucide.js` y usa el mismo de Lucide. Todo lo demás (los casos del apartado A2) da `null` y **la página no lo esconde**: hasta la respuesta, la tarea T4 no se cierra sin ellos (el dinero que no cuadra nunca se oculta). Los formatos de monto, hora y día se toman de los ayudantes que ya usa el panel (`formatMXN` y los de fecha de `src/lib/panel/*`; búscalos, no los inventes) y deben dar lo del dibujo: «Hoy, 8:14 AM», «Ayer, 7:42 PM», «Lunes 7, 9:20 PM» y «2 de diciembre, 6:15 PM» (lo ya revisado).

- [ ] **Paso 1.** Una prueba por renglón de la tabla, con el texto exacto, y una que diga `null` para cada caso de A2. Más: cuándo es «Hoy», «Ayer», día de la semana dentro de 7 días y fecha larga después (hora de Cancún, `studioDate`).
- [ ] **Paso 2.** En rojo; el código; en verde. `tsc`, `lint`. Commit: «Panel: las frases de Por revisar, del dibujo (T3)».

---

### Tarea T4: la página «Por revisar» y la hoja «Ya lo revisé»

**Dibujo:** `p16rev-cel`, `p16rev-tab`, `p16rev-pc`; `DIBUJO-q.md` §3 y §4 (1 a 11 y 15); `p16.css` (Q1, la tarjeta, lo ya revisado y la hoja); `p16.js` l. 34-93.

**Ruta:** `/panel/por-revisar` (`?ver=revisado` para la segunda vista). Página hija: en celular y tableta la ✕ la pone sola `top-bars.tsx` (la ruta no es del menú); en computadora, «‹ Inicio» arriba y la etiqueta «Dinero» sobre el título (`PageHead` con `Eyebrow`). Sumar `/panel/por-revisar` a `migasDe` / `NOMBRES_DE_HIJAS` de `src/lib/panel/donde-estas.ts` con su prueba en `tests/donde-estas*.test.ts`.

**Permisos (sin permisos nuevos):** la página pide `caja.ingresos` (sin él, `<NoAccess/>` como `equipo/solicitudes/[id]/page.tsx`); «Ya lo revisé» solo sale con `caja.reembolsar`. Sin ese permiso, la misma lista con las ligas y sin el botón, sin explicar por qué.

Lo que se construye, como el dibujo:
- **Celular (390):** título «Por revisar» (Young Serif 30 px, `p16-tit`), la pista **a lo ancho y al centro**, con cada letrero al centro de su pastilla (`Pista` de `src/components/kit/pista.tsx`; el centrado va con `className` en esta página, no se cambia la pieza del kit), y las tarjetas de una en una con 14 px entre ellas.
- **Tableta (600 a 1023):** columna de 560 px al centro; pista al centro; la hoja es **ventana al centro, sin asa**.
- **Computadora (1024 a 1440):** tarjetas de dos en dos (`minmax(400px,1fr)`, 20 px); de una en una cuando no caben dos (1024 con el menú abierto); con una sola cosa, una columna de 560 como máximo; la pista a la derecha del título.
- **La tarjeta** (`p16-co` sobre `d-tj`): la frase (18 px, 500), quién con su inicial en el círculo arena de 44 px y, a la derecha, el monto en letra de título (24 px); debajo cuándo (14 px, `--t2`); tras una línea fina, el estado con su ícono en tierra (18 px), sin caja ni pastilla. Abajo, «Ver su ficha» (a `/panel/alumnas/{id}`) y «Ver la venta» (T8) como ligas sin raya con su chevrón, y «Ya lo revisé» como botón secundario a la derecha. Sin alumna: «No sabemos de quién es», con el círculo de línea y el ícono `circle-help`, y sin ligas.
- **Lo ya revisado:** la misma tarjeta; en lugar del estado, la nota en letra de título (17 px) y debajo `circle-check` con «{Nombre corto} · {3 de diciembre, 10:15 AM}». Sin botón.
- **Vacía:** la pieza de «Nada te espera» del Inicio (`NadaTeEspera`, hoy privada en `te-esperan.tsx`: se exporta, sin cambiarla) con «Nada por revisar» y «Si un pago no cuadra, aparece aquí.».
- **Cargando y «no cargó»** (respuesta del usuario 3): `loading.tsx` con los huesos del panel (`Forma`/`Hueso`, como `ajustes/politicas/loading.tsx`) y el error de página que ya existe (`NoSeCargo`).
- **La hoja «Ya lo revisé»** (`Sheet` del kit; formulario: **✕ y sin negación**, D-69; se cierra con la ✕, tocando fuera y, en celular, deslizando hacia abajo; tope 85 %): título «Ya lo revisé»; arriba el resumen (la frase, y «{Nombre} · {monto}»); el campo «Qué se hizo» (`LimitedField`, `multiline`, obligatorio, tope 280, ejemplo en gris «Por ejemplo: se le devolvió desde Conekta.», alto mínimo 96 px); **un** renglón de apoyo «Sale de la lista y queda en “Ya revisado”.»; «Guardar» apagado con la nota vacía o pasada. Estados del dibujo: escrita; **no cabe** («Te pasaste por {n} letras. Acórtala para guardar.», bajo el campo, y el renglón de apoyo se quita); **guardando** (el botón con aro y «Guardando…»); **no se pudo guardar** («No se guardó. Revisa tu internet e intenta de nuevo.», el error toma el lugar del renglón de apoyo); **ya la revisó otra persona** (el error que da T2, solo, dentro de la hoja; respuesta del usuario 3); **guardado** (la hoja se cierra, `avisarListo('Listo.')` y la tarjeta sale de la lista). Los altos de celular deben quedar como `DIBUJO-q.md` §3 (391 a 533 px a 390 × 844).
- **La acción** (`actions.ts`): `yaLoReviseAccion({ id, nota })` con `requireMember`, llama a `yaLoRevise` y devuelve `{ ok: true } | { ok: false; error: string; campo?: 'nota' }`. Guarda: va en la guardia de escritura del panel como las demás acciones (`tests/write-guard.test.ts` no cambia si la acción pide sesión del equipo; confírmalo). Después de guardar, `revalidatePath('/panel/por-revisar')` y `revalidatePath('/panel')`.
- **Efectos:** las tarjetas entran de abajo (8 px, 220 ms, escalonadas 40 ms) con Motion o con la clase de entrada que ya usa el panel (`kit/entra.tsx`); se apagan con «menos movimiento».
- **Muestrario** `/panel/muestrario/por-revisar` con la escena del dibujo (Regina Canul, Mariana Ortiz, Karla Sosa, «No sabemos de quién es», Sofía Herrera; y lo ya revisado de Paola Rivero, el pago no reconocido y Elena Koh), con controles por URL para la vista, la hoja y sus pasos y el permiso.

Pasos:
- [ ] **Paso 1.** Pruebas de vista en rojo (`tests/por-revisar-vista.test.tsx`, con Testing Library como `tests/inicio-te-esperan-vista.test.tsx`): la pista con «Por revisar · 5» y «Ya revisado»; sin `caja.reembolsar` no hay botón; sin alumna no hay ligas; vacía; lo ya revisado con su nota y quién; la hoja: «Guardar» apagado vacío y con 281 letras, el mensaje de «no cabe» con la cuenta, el error en lugar del renglón de apoyo, la ✕ y ningún «No…».
- [ ] **Paso 2.** El código hasta que pasen. `tsc`, `lint`.
- [ ] **Paso 3 · comprobación visual** (arriba), con el muestrario y con la página de verdad sembrada: 390 × 844, 600, 768, 1023, 1024, 1280 y 1440 de la página; la hoja en celular (sus cuatro altos) y en tableta. Junto a `p16rev-*` del dibujo.
- [ ] **Paso 4.** Capturas de la Red en `tests/e2e/capturas-panel-compra.spec.ts` (las de esta tarea, a los anchos de `DESIGN_RULES.md` §11 que use la Red del panel). Commit: «Panel: la página Por revisar y la hoja Ya lo revisé (T4)».

---

### Tarea T5: el aviso en el Inicio

**Dibujo:** `p16ini-cel`, `p16ini-pc`; `DIBUJO-q.md` §4.1; `p16.js` l. 96-104.

- [ ] **Paso 1 · pruebas en rojo** (`tests/inicio-te-esperan.test.ts` y `-vista.test.tsx`): con `caja.ingresos` y 5 cosas, `leerTeEsperan` da una tarjeta nueva de tipo `pagos` con `cuantas: 5`, **la primera** de «Te esperan» (antes que las de clase); con 1, «Hay 1 pago por revisar»; con 0 o sin permiso, no sale. Texto: «Hay {n} pagos por revisar» / «Hay 1 pago por revisar»; renglón «Llegaron de la app y no cuadran» (en celular la tarjeta no lleva renglón, como las demás); botón «Revisar», que lleva a `/panel/por-revisar`; ícono `Banknote`. Un error de esa fuente no tumba las otras tarjetas (como las fuentes de hoy).
- [ ] **Paso 2.** El código: el tipo en `Tarjeta`, la fuente en `FUENTES` con `cuantasPorRevisar`, el orden en `ordenarTarjetas` (primero), `textoDeTarjeta`, `claveDe`, `ICONO` y `Accion` (una liga). La cuenta de «Te esperan» suma 1 por la tarjeta (no 5): compruébalo en el dibujo (`p16ini-*`) y, si dice otra cosa, **para y pregunta**.
- [ ] **Paso 3.** El muestrario `muestrario/inicio` suma el caso con la escena del dibujo. Comprobación visual a 390, 768 y 1280 junto a `p16ini-cel` y `p16ini-pc`. Capturas de la Red. Commit: «Panel: el aviso Hay N pagos por revisar en el Inicio (T5)».

---

### Tarea T6: «Apartado mientras paga» en el salón

**Dibujo:** `p16sal-cel` (la clase en celular) y `p16sal-pc` (Clases en computadora), con sus estados «con otro lugar libre», «era el último» y «sin apartado»; `DIBUJO-q.md` §4.12 y §5; `p16.css` (Q3); `p16.js` l. 106-139.

**Servidor:** `LugarEquipo.enPago` (hoy `true`, `src/lib/equipo/dia.ts:46`) pasa a `{ alumna: { id: string; nombre: string }; hasta: Date }` (nombre completo, como el dibujo: «Sofía Martínez»; `hasta` es el `expires_at` del `payment_hold` `apartado`). Nadie lo consume todavía (confírmalo con `git -C W grep -n "enPago" -- src tests`). Prueba en `tests/equipo-dia*.test.ts`.

**Cuenta como ocupado en toda la pantalla y no entre las que vienen:**
- `EstadoLugar` (`src/lib/panel/lugares.ts`) suma `'pago'`; `hayLugarLibre` (`src/lib/panel/reservar.ts:22`) da `false` con `enPago`; `textoLugares` («Queda 1 lugar», «Llena»), `etiquetaDeLugares` y `quedanDeClase` (`src/lib/panel/clases/dia.ts`), `lugaresDe` de `src/app/panel/inicio/clases-hoy.tsx` y el «{n} de {m}» del boleto lo cuentan. `vienenAlumnas` (`src/lib/panel/clases/clase.ts:29`) **no** lo cuenta («Vienen 3 alumnas.»).
- Si el apartado era el último: la clase dice «Llena» y **no sale «Reservar por una alumna»** (mira cómo decide hoy `vista-clase.tsx:100-111` con una clase llena y haz que el lugar en pago cuente igual; si hoy con la clase llena sí sale, **para y pregunta**).
- Antes de cambiar `ClaseEquipo.ocupados`, busca todos sus usos (`git -C W grep -n "\.ocupados" -- src`): donde sea la cuenta que se ve, suma los lugares en pago; donde sea lógica de reservas (quién se queda sin clase, avisos), no. Lista los usos y la decisión de cada uno en el informe de la tarea.

**La vista:**
- **El renglón** (`p16-ap` sobre `d-al`): al final de la lista de la clase, la misma tarjeta que una alumna; en lugar de su inicial, un círculo punteado de 40 px (`1.5px dashed var(--ln2)`) con el ícono `timer` en tierra (20 px); «{Nombre}» (16 px, 500) y «Apartado mientras paga» (14 px, `--t2`); a la derecha «hasta las» (13 px) y «{9:02 AM}» (15 px, 500). Alto mínimo 64 px. **No se toca**: no es botón ni liga y no abre nada.
- **En la fila de círculos** (`Lugar` de `vista-clase.tsx` y `FiguraLugares`): su círculo, punteado con el `timer` (16 px), en el lugar de su reformer.
- **El tiempo no corre:** se dice con la hora.

- [ ] **Paso 1.** Pruebas en rojo: el lector con nombre y hora; las cuentas (4 de 5, «Queda 1 lugar», «Vienen 3 alumnas.», «Llena» con el último, sin «Reservar por una alumna»); la vista con el renglón (sin rol de botón) y el círculo.
- [ ] **Paso 2.** El código. `tsc`, `lint`, y `P test tests/panel-` y `tests/equipo-` sin regresiones.
- [ ] **Paso 3.** Muestrario `/panel/muestrario/lugares` (o uno nuevo, `salon-pago`) con la escena del dibujo: la clase de las 9:00 con Mariana Ortiz, Karla Sosa, Lucía Pérez (y Regina Canul en «era el último») y Sofía Martínez apartada hasta las 9:02 AM. Comprobación visual a 390, 768 y 1280 junto a `p16sal-cel` y `p16sal-pc`, en sus tres estados. Capturas de la Red. Commit: «Panel: Apartado mientras paga en el salón (T6)».

---

### Tarea T7: el lugar apartado entre lo afectado al cancelar, mover o sacar un reformer

Sin dibujo propio; **lo permite la respuesta 3 del usuario** en `ELECCIONES-COMPRA.md`: «Un renglón más entre lo afectado, con la forma del renglón aprobado en el salón (Q3)». Nada más que ese renglón.

- **Cancelar la clase** (`hoja-cancelar-clase.tsx`): bajo «{n} alumnas se quedan sin esta clase», el renglón de T6 por cada lugar en pago (el apartado se suelta con `clase_cancelada`). El número grande no lo cuenta (sigue siendo de reservas).
- **Mover la clase** (`hoja-mover.tsx`): `ParaMover` da los lugares en pago con nombre y hora (hoy solo `lugaresEnPago: number`, `src/lib/equipo/para-mover.ts:17`); el renglón entre lo afectado, en el paso donde hoy dice a quiénes les llega el aviso.
- **Sacar un reformer de uso** (`hojas-reformer.tsx`, `ListaNoCabe`): `PreviaSacar` suma `apartadosFuera: { alumna: string; cuando: string; hasta: Date }[]`, **solo los que no caben en otro reformer** (el servidor mueve los demás: `src/lib/booking/reformer-fuera.ts:174-183`; usa el mismo cálculo, `planReformerFuera`, no otro), con el renglón de T6 al final de la lista.
- Las hojas siguen en el tope de 85 % a 390 × 844 con un apartado de más; si no caben, **para y pregunta** (no se corta ni se encima).

- [ ] **Paso 1.** Pruebas en rojo de los tres lectores y de las tres hojas (el renglón sale con un lugar en pago, no sale sin él, y el número grande no cambia).
- [ ] **Paso 2.** El código. `tsc`, `lint`, sin regresiones en `tests/panel-clases*`, `tests/reformers*`.
- [ ] **Paso 3.** Comprobación visual a 390, 768 y 1280 de las tres hojas con un lugar en pago, junto al renglón de `p16sal-*`. Capturas de la Red (muestrario `sacar-reformer` y el de cancelar o mover que ya exista). Commit: «Panel: el lugar apartado entre lo afectado al cancelar, mover o sacar un reformer (T7)».

---

### Tarea T8: «Ver la venta» abre el recibo (espera la respuesta A3)

Respuesta del usuario del 2026-12-19: «Ver la venta» abre el recibo de esa venta. Con la opción recomendada en A3: una ruta del equipo `GET /api/panel/recibos/[venta]` que pide `caja.ingresos`, lee el recibo vigente de esa venta (`reciboVigente`, `src/lib/dinero/recibo.ts:177`) y lo entrega como el **PDF que arma H4** (rama `reservas-compra-alumna`), en una pestaña nueva. Sin recibo (venta de $0, o sin venta), la liga no sale. Esta tarea se escribe completa cuando el usuario conteste y cuando la pieza del PDF de H4 exista; si al cerrar las demás no existe, la rama se cierra sin la liga y se dice.

---

### Tarea H9: el grupo «Cobro en línea» en Ajustes › Políticas y la descripción de politicas.editar

**Dibujo aprobado** el 2026-12-20, versión `1797790293-4a3b` (`ELECCIONES-COMPRA.md`, «Panel (parte s: R1, R2 y R3): APROBADO»): **como abre**, con el grupo **primero**. Descripción: `DIBUJO-s.md` §4 (R2), §5 (R3), §6 y §7. Valores: `panel-reservas-2026-12-05\fuente\p16b.css` (R2: `.p16b-mo`, `.p16b-fs`, la columna de 560 en tableta) y `p16b.js` (`p16cob`, `P16MOT`, `p16num`, `p16per`); las piezas de siempre de Políticas (`b3-r`, `b3-sw`, `b3-num`, `p3-linea.css`) y de las hojas (`hoja-d33`). Fotos del dibujo: `p16cob-cel`, `p16cob-tab`, `p16cob-pc` y `p16per-cel`, `p16per-pc`. Las frases de «Por revisar» (R1) son de T3, no de esta tarea.

**Servidor (ya hecho por el 3b-1; no cambia su conducta):** `guardarCobroEnLinea` y `puedeEncenderCobros` (`src/lib/compra/encender.ts`), `guardarReglasTx` (`src/lib/booking/rules.ts`, revisa que el lugar no pase del cobro). Esta tarea **solo suma** (archivo nuevo `src/lib/compra/ajuste-cobro.ts`):
- `leerCobroEnLinea(db, e, opts)`: lo guardado (`activo`, `formas`, `minutosCobro`, `minutosApartado`), lo que ofrece la pasarela hoy (`ofrece`, de `capacidades()`; sin pasarela, nada) y el motivo para no encender (`puedeEncenderCobros` con lo guardado; null si se puede). Pide `ajustes.ver` o `politicas.editar`, como `leerPoliticas`. Para eso `encender.ts` exporta, sin cambiarlas, `formasDe` y `conductorSeguro`.
- `cambiarCobroEnLinea(db, e, cambio, now, opts)`: un campo a la vez (`activo`, `formas` o `minutosCobro`) sobre lo guardado ahora, por `guardarCobroEnLinea`. Sus claves de error se vuelven las frases del dibujo (con los minutos de ahora en el choque); el campo del error dice cuál fue (`sin_pasarela`, `llaves_de_prueba`, `sin_formas`, `minutosCobro`).
- `guardarMinutosApartado(db, e, minutos, now)`: por `guardarReglasTx` (5 a 20; la revisión contra el cobro ya está ahí), con `politicas.editar` y su renglón de bitácora como las reglas de Políticas.
- Acciones en `src/app/panel/ajustes/politicas/actions-cobro.ts` (archivo propio: no se toca `ajustes/actions.ts`).

**La pantalla** (`src/app/panel/ajustes/politicas/`: `page.tsx`, `politicas-vista.tsx` (el grupo, `RenglonesCobro`), nuevo `hojas-cobro.tsx`; textos puros en `src/lib/panel/ajustes/cobro-en-linea.ts`):
- El grupo «Cobro en línea» (ícono `CreditCard`), **primero**; en celular es el que abre al llegar. Cuatro renglones con las piezas de Políticas: «Cobrar en línea» (interruptor), «Formas de pago» («Tarjeta» · «Tarjeta y Apple Pay» · «Tarjeta y 2 más» · «Ninguna»), «Tiempo para pagar» y «Tiempo del lugar apartado» («30 min», «10 min»).
- **Estados:** apagado; encendido; los cuatro motivos de `puedeEncenderCobros` (`sin_pasarela`, `llaves_de_prueba`, `sin_formas`, `minutos`), con el interruptor apagado y sin tocar y el motivo bajo el título (`.p16b-mo`: ícono de aviso 16 en tierra, 14/1.35 carbón, 6 de espacio, 3 arriba; sin caja). «Formas de pago» solo se toca si Conekta ofrece más de una o no hay ninguna elegida (sin pasarela no hay nada que elegir: no se toca; con una elegida que ya no ofrece, sí, para quitarla). Recepción: «Solo Gerencia las cambia.», sin flechas, sin motivo, el interruptor sin tocar.
- **Hojas** (celular: sube de abajo, tope 85 %, un renglón de apoyo; tableta y computadora: ventana al centro): «¿Encender el cobro en línea?» y «¿Apagar el cobro en línea?» son preguntas, con «Sí, …» / «No, dejarlo …» y **sin ✕**, guardando «Encendiendo…» / «Apagando…»; «¿Con qué pueden pagar?», «¿Cuánto tiene para pagar?» (15 a 60, de 5 en 5, nunca menos que el lugar apartado) y «¿Cuánto se le guarda su lugar?» (5 a 20, de 5 en 5, nunca más que el pago) son formularios, **con ✕** y sin negación; en su tope, el «−» o el «+» apagado y el renglón de apoyo dice por qué cuando el tope lo pone el otro número.
- **Errores**, siempre solos en lugar del apoyo: no se pudo guardar; al encender ya no se podía (el motivo y «Sí, encender» apagado); alguien cambió el otro número; una forma que Conekta dejó de ofrecer. **Avisos de «Listo»**: los cinco del dibujo; «Deshacer» solo en los dos de minutos.
- **Anchos:** 390, 768 (en tableta, la columna de 560 al centro: `.p13-tab.p16b`), 1024, 1280 y 1440 (dos columnas, el grupo primero).
- **R3:** `politicas.editar`, «Las reglas para cancelar, la lista de espera, las pausas, los avisos y el cobro en línea.» en `src/lib/permissions/catalog.ts` y en la página del puesto (`src/lib/permissions/groups.ts`, la que reemplaza `p16per`); se ajusta `tests/permissions-ajustes.test.ts`.

**Escena de las fotos:** solo en pruebas (`existeElMuestrario`), `?cobro=apag|enc|sinp|prueba|sinf|min`, `?ofrece=varias` y `?pago=`, `?lugar=` (los topes) arman en `page.tsx` lo de `p16cob` (30 min y 10 min; «Tarjeta y Apple Pay» con varias; 15 y 20 en `min`), sin tocar la base.

- [ ] **Paso 1.** Pruebas en rojo: `tests/compra-ajuste-cobro.test.ts` (la lectura con y sin pasarela, el motivo, cambiar un campo sin tocar los otros, las frases de los errores con los minutos de ahora, los minutos del lugar 5 a 20 y contra el cobro, permisos); `tests/ajustes-cobro-en-linea.test.ts` (textos puros: formas, pasos y topes, botones); `tests/ajustes-cobro-pantalla.test.tsx` (el grupo primero, los estados, Recepción, las hojas con y sin ✕); la descripción en `tests/permissions-ajustes.test.ts`.
- [ ] **Paso 2.** El código. `tsc`, `lint`, sin regresiones en `tests/ajustes-politicas*`, `tests/equipo-politicas*`, `tests/compra-encender.test.ts`, `tests/permissions*`.
- [ ] **Paso 3.** Capturas en `tests/e2e/capturas-panel-cobro-en-linea.spec.ts` (escena de arriba, 390, 768, 1024, 1280 y 1440; con hoja, a 390 lo que mide), junto a `P16_ARCHIVO=p16b-pantallas.html node herramientas\foto-p16.cjs` con `p16cob-cel`, `p16cob-tab`, `p16cob-pc`, `p16per-cel` y `p16per-pc`. Commits: «Panel: el grupo Cobro en línea en Políticas (H9)» y los que haga falta.

---

## Cierre de la rama

- [ ] `P exec tsc --noEmit -p .`, `P lint`, `P test` completos en verde.
- [ ] Fable xhigh, agente aparte, sobre T1 y T2 (romper el pago tardío y el choque de «Ya lo revisé»); sus IMPORTANTES se cierran antes de subir.
- [ ] Fable medium: comparación final de todo lo construido contra el dibujo (todas las fotos en una corrida).
- [ ] `git -C W log --format=%B origin/reservas-3b-1..HEAD | grep -ci claude` da 0. **Se sube una vez.** CI y Red en segundo plano (`gh run watch`); la lista de fotos de la Red debe ser **solo las nuevas del panel** de este plan; cualquier otra foto cambiada es una falla. Si dice «No se pudo comparar», no cuenta.
- [ ] `HOJA-DE-RUTA.md`, «Listas, esperando lote»: «Lista, espera el lote U4» con el commit. Aviso a la sesión «Coordinación sub-proyecto 3 de LÜMA». **No se une nada.**
- [ ] Estado en `C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\compra-panel-estado.md`: tareas con su commit, agentes con su modelo y esfuerzo, qué corrió a la vez, lo apartado y las dudas; y `uso-por-modelo.py 2026-12-20`.
