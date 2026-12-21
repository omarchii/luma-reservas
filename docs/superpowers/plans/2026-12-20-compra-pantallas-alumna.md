# Plan de las pantallas de la compra de la alumna (huecos H1 a H6 y H10 del 3b)

> **Para quien ejecuta:** SUB-SKILL OBLIGATORIA: superpowers:subagent-driven-development. Pasos con casillas (`- [ ]`).

**Meta:** que la alumna pueda elegir un paquete, pagarlo (con la pasarela simulada), ver el resultado, sus recibos y sus avisos, tal como el dibujo aprobado `1797668936-f6db` (2026-12-19), sobre el servidor del 3b-1 ya hecho.

**Arquitectura:** páginas nuevas bajo `src/app/alumna/(app)/` (`comprar`, `compra/[id]`, `cuenta/pagos`, `cuenta/pagos/[venta]`) y una ruta `GET /api/alumna/recibos/[venta]` (el PDF). Todo dato de dinero sale de las funciones del 3b-1 (`src/lib/compra/*`); las pantallas solo pintan claves con los textos de un archivo propio (`src/lib/alumna/compra-textos.ts`, H10). **Todo lo nuevo aparece solo con «Cobrar en línea» encendido** (`cobrarEnLineaActivo`): con él apagado, como hoy en producción y en todas las fotos de la Red actuales, cada pantalla existente queda igual letra por letra.

**Técnica:** Next.js 16 (App Router, Server Components y acciones), Tailwind 4, Motion, las piezas de `src/components/alumna/*`, Lucide (D-68), `@react-pdf/renderer` (dependencia nueva, solo servidor, para el PDF), Vitest con `renderToStaticMarkup`, Playwright.

---

## 0. Cómo se ejecuta

- **Abrir con: Opus, esfuerzo high.** La sesión dice con qué modelo y esfuerzo corre; si no coincide, se detiene.
- `W` = `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-compra-alumna` (rama `reservas-compra-alumna`, salida de `reservas-3b-1` `d2b61f0a`; **apilada**: no espera a U3). `P` = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-compra-alumna`. Rutas absolutas y **sin `cd`**.
- **Puerto 3184**; la base de pruebas es pglite en la carpeta del worktree (`.pglite-e2e`), ya propia.
- `DIB` = `C:\Users\OMARCHI\Documents\Developer\luma\research\diseno-ui-ux\alumna-compra-2026-12-19` (el dibujo). **Los valores (espacios, tamaños, colores, letras, radios, sombras, tiempos) se toman de su CSS**: `DIB\fuente\mas-3e-n.css` (parte n, armada de `fuente\n-piezas\{a,b,c}-mas.css`), `DIB\fuente\mas-3e-o.css` (parte o), `DIB\fuente\mas-3e-p.css` (parte p), y de las clases base que esos archivos heredan de la 4c y la crítica 1 (`..\alumna-4c-2026-12-11\fuente\`, `..\critica-alumna-2026-12-15\fuente\`). Nunca de la descripción del `DIBUJO-*.md`, que solo dice qué hay y por qué.
- **Ver una pantalla del dibujo** (para la comparación): desde `DIB`, `SOLO=<n|o|p> node arma.cjs` una vez y luego `SOLO=<n|o|p> node ve.cjs <id>:<ruta>=<valor>[,…][@nombre]` → `DIB\shots\<letra>\<id>[-nombre].png`. Las rutas de control son las del `DIBUJO-<letra>.md` (por ejemplo `o-pasa-390:p.gopage.est=nopaso,p.gopage.motivo=fondos`). Muchas fotos ya están en `DIB\shots\{n-a,n-b,n-c,o,p}`.
- **Modelos** (tabla de `CLAUDE.md`): toda tarea de pantalla con dibujo, **Opus high** (`model: opus`, esfuerzo high). Revisión aparte de cada tarea, **Opus high**, contra este plan, el dibujo y la spec 3b (etapa 1) y la calidad (etapa 2). Comparación de cada tanda con el dibujo, **Fable medium**, agente aparte, con la escena del dibujo. Antes de subir, revisión de **Fable xhigh** en agente aparte (toca dinero; tabla de `CLAUDE.md`, «pagos»). Todo agente con `model` y esfuerzo explícitos; la sesión los anota en `C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\compra-alumna-estado.md`.
- **Hasta 3 agentes de código a la vez** (tandas en §5). Navegador: 6 GB libres al lanzarse; `tsc` y `lint` en verde antes; todas las fotos de una tanda en una invocación de `P fotos`.
- **Dinero: nunca suponer** (`CLAUDE.md`). Ninguna pantalla da algo por pagado, cobrado o cancelado: lo dice solo `vista.estado` que devuelve el servidor (`compraParaAlumna`/`revisarCompraAccion`). Ningún texto dice «no se te cobró» fuera de los estados donde el dibujo lo pone (`no_paso`, `cerrada`).
- **Commits** en español con prefijo «Compra:» y la tarea al final («… (T3)»). **Ninguno lleva `Co-Authored-By` ni la palabra «claude»**; antes de subir: `git -C W log --format=%B origin/reservas-3b-1..HEAD | grep -ci claude` da 0.
- **Nada se une.** Al cerrar: «Lista, espera el lote U4».

### Antes de empezar cada tarea

Cada nombre existente que la tarea use se busca primero con `git -C W grep -n`. Si no está o cambió de firma, **para y avisa**: no se inventa. Las firmas de referencia están en §3.

### Cómo se cierra cada tarea de pantalla (comprobación visual, antes de su revisión)

1. `P exec tsc --noEmit -p .` y `P lint` en verde; `P test <archivos de la tarea>` en verde.
2. Un archivo provisional `W\tests\e2e\zz-fotos-compra-t<N>.alumna.ts` que arma **la escena del dibujo** (§2, T0) y saca, de **cada estado que la tarea toca**, foto a **390 × 844** y **1280 × 800**, y además a 360 × 740, 768 × 1024, 1024 × 768 o 1440 × 900 donde la tarea lo pide. Fotos a `W\test-results\zz-compra\t<N>\<ancho>-<estado>.png`.
3. `P fotos zz-fotos-compra-t<N>.alumna.ts --puerto 3184` (una invocación por tanda si van juntas).
4. Cada foto junto a la del dibujo del mismo estado y ancho (`ve.cjs`), y **medir** con `boundingBox()` y `getComputedStyle` lo que el CSS del dibujo fija (alto de hoja, anchos de columna, tamaños de letra, márgenes, alto del botón pegado). Toda diferencia que se ve se corrige o se anota para enseñarla; ninguna se queda como «ya estaba así», «lo pide el plan» o «es gusto».
5. El `zz-*` se borra antes del commit; lo que valga la pena medir siempre pasa a la prueba de la tarea.

---

## 1. Lo que manda, y lo que este plan decidió o pregunta

**Manda:** `DIB\ELECCIONES-COMPRA.md` (aprobado 2026-12-19, versión `1797668936-f6db`, y las «Respuestas del usuario al cierre», que mandan sobre lo de arriba donde no coincidan); luego los `DIBUJO-n.md`, `-o.md`, `-p.md`; luego el plan del 3b (`…\r-plan-3b\docs\superpowers\plans\2026-12-19-compra-3b.md`, «Nombres compartidos» y el apéndice «cambios de la ejecución (3b-1, 2026-12-20)»).

**Ya decidido por el usuario (no se vuelve a preguntar):**
- El tiempo se escribe igual en todos lados: **«Apartado · te quedan 8:47»** (Elige tu paquete, el horario, Elegir lugar y Pago); con menos de 2 minutos, en tierra. Donde el dibujo dice «Te quedan 6:12» o «Tu lugar, apartado 9:41», manda este texto. En computadora, junto a «Verlo» y al título «Horario», el dibujo lo acorta a «· 6:12» por espacio: se queda acortado **solo ahí** («Apartado · 6:12»), con la voz completa.
- Pago listo (`golisto`), todo al centro en cualquier ancho.
- Botón de pagar: el nuestro, pegado abajo en celular.
- N3: «Comprar otro igual · $…» en carbón y «Ver paquetes» de contorno.
- Quien nunca ha venido: el renglón «¿Es tu primera vez? Pide tu clase muestra por **WhatsApp**».

**Decisiones de este plan (sin cambiar el dibujo):**
- D1. **Todo lo nuevo solo con «Cobrar en línea» encendido.** Con él apagado: Elegir lugar sigue con «Ver paquetes», la ventana de sin clases sigue como hoy, Paquetes no se toca, el horario no lleva la tarjeta. Así las fotos actuales de la Red no cambian (la lista de la Red son solo las fotos nuevas de la compra) y producción, que tiene el cobro apagado hasta la 3b-2, no ve nada a medias.
- D2. **El PDF con `@react-pdf/renderer`** (H4 elige la librería): arma una hoja carta con letras propias (Young Serif y Outfit, de `public/`), sin navegador, en el servidor. Se carga solo en la ruta del PDF.
- D3. **Pruebas de la compra en su propio grupo de la CI** (como el grupo «acceso»): la siembra enciende el cobro solo con `E2E_ESCENA_COMPRA=1`, y la pasarela simulada recibe una llave inventada al arrancar cada corrida (nunca en el repo).
- D4. «Desde $1,450» de la tarjeta del horario: el paquete más barato que se vende en línea **con más de una clase** (así lo dibujó la parte c: «cuenta solo paquetes»).
- D5. El número de WhatsApp del renglón de N2 y de «Escribir al estudio» sale del ajuste del estudio que ya usa Escríbenos (`loadEscribenos`); no se escribe en el código.

**Preguntas para el usuario (se contestan antes de programar; cada una trae lo recomendado):** ver §7.

---

## 2. Archivos

Crear:
- `src/lib/alumna/compra-textos.ts` (T1): todos los textos de la compra, por clave (H10). Ninguna otra pieza escribe un texto de la compra.
- `src/components/alumna/compra/reloj-apartado.tsx` (T1): el reloj «Apartado · te quedan m:ss» (gris de apoyo con el número en carbón; todo en tierra con menos de 2 min; números de ancho fijo; voz completa). Lo usan N2, N5, Pago y la semana.
- `src/components/alumna/compra/ir-a-compra.ts` (T1): `irACompra(saleId)` = `window.location.assign('/compra/' + saleId)` (carga completa, spec 3b §3) y `motivoDeCompra(resultado)` que lleva cada `CompraEmpezada` a qué hacer (ir, hoja, error junto al botón).
- `src/app/alumna/(app)/comprar/page.tsx` y `src/components/alumna/compra/elige-paquete*.tsx` (T2): N2.
- `src/app/alumna/(app)/compra/[id]/page.tsx`, `src/components/alumna/compra/pago*.tsx`, `boleto-compra.tsx`, `pieza-cobro.tsx`, `use-revisar-compra.ts` (T3): O1 a O3.
- `src/components/alumna/compra/resultado*.tsx` (T4): O4.
- `src/app/alumna/(app)/cuenta/pagos/page.tsx`, `src/app/alumna/(app)/cuenta/pagos/[venta]/page.tsx`, `src/components/alumna/recibos/*.tsx` (T5): P1 a P3.
- `src/app/api/alumna/recibos/[venta]/route.ts`, `src/lib/compra/recibo-pdf.tsx` (T6): el PDF.
- `src/lib/email/recibo.ts` (T7): el correo del recibo.
- `scripts/e2e-datos-escena-compra.ts` (T0): la escena del dibujo.
- `tests/e2e/compra.alumna.ts` (cada tarea suma sus casos) y `tests/e2e/capturas-compra.alumna.ts` (T9, las fotos de la Red).

Modificar (cada tarea dice qué renglones):
- `playwright.config.ts`, `scripts/e2e-prepare.ts`, `scripts/red-filas.cjs`, `.github/workflows/ci.yml` (T0).
- `src/app/dev/pasarela/[ref]/page.tsx` y `botones.tsx` (T0: regresar a `?volver=`).
- `src/lib/pagos/simulado.ts` (T0, solo si el usuario dice sí a la pregunta 2 de §7).
- `src/components/alumna/reservar/lugar-panel.tsx`, `lugar-sheet.tsx`, `src/lib/alumna/clase.ts` (T8: N1 y N5).
- `src/components/alumna/reservar/sin-clases.tsx`, `src/lib/alumna/sin-clases.ts` (T8: N3).
- `src/components/alumna/paquetes/planes-lista.tsx`, `elige.tsx`, `src/app/alumna/(app)/paquetes/page.tsx` (T8: N4).
- `src/app/alumna/(app)/rail-inicio.tsx`, `horario-con-cuenta.tsx`, `src/components/alumna/horario/day-list.tsx`, `week-grid.tsx` (T8: N4 y N5).
- `src/lib/alumna/menu.ts` (T5: «Pagos y recibos» en «Tus compras»), `src/lib/alumna/escribenos.ts` (T7b: «Tus recibos»), `src/lib/alumna/movimientos.ts` y `src/components/alumna/paquetes/movimientos.tsx` (T7b: «Compraste»).
- `src/lib/booking/notices.ts`, `src/lib/avisos/bandeja-vista.ts`, `src/lib/compra/reservar.ts` (`AVISOS_COMPRA_LISTOS` → `true`), `src/lib/avisos/vigencia.ts` (T7b).
- `src/lib/pagos/reloj.ts` (T7: paso `recibos`), `src/lib/compra/recibos.ts` (T5: la vigencia en días), `src/lib/compra/revisar.ts` (T3: el vencido marcado sin referencia).

---

## 3. Lo que ya existe y se usa (firmas; si una no está, parar)

- `paquetesParaComprar(db, studentId, { classId? }, now): Promise<OpcionCompra[]>` y `ultimoParaRepetir(db, studentId, now)`, `opcionParaTipo(db, studentId, typeId, { classId? }, now)` (`src/lib/compra/opciones.ts`). `OpcionCompra = { typeId; name; classes: number|null; validityDays; priceCents; sirveParaClase: boolean|null; empiezaEnFila }`.
- `cobrarEnLineaActivo(db, { env? })` (`src/lib/compra/encender.ts:146`).
- `miLugarEnPago(db, studentId): Promise<{ classId; lugar: MiLugarEnPago }|null>`, `MiLugarEnPago = { saleId; reformerId; reformer; hasta /*ISO*/ }` (`src/lib/compra/lugar.ts:23,227`); `ClassView.pagando?` (`src/lib/alumna/horario.ts:48`), `Clase.pagando?` (`src/lib/alumna/clase.ts:73`), `Espera.pagando?` (`src/lib/alumna/espera.ts:171`).
- Acciones (`src/app/alumna/_acciones/compra.ts`, todas devuelven `ActionResult<…>` con claves, nunca texto): `empezarCompraAccion(raw)` → `CompraEmpezada`; `opcionesDeCompraAccion({ classId? })` → `OpcionCompra[]`; `revisarCompraAccion(saleId, vuelveDePagar)` → `CompraParaAlumna|null` (sin pieza); `reintentarCobroAccion(saleId)` → `{ abierta }|null`.
- `CompraEmpezada` = `{ ok: true; saleId; abierta }` | `{ ok: false; motivo: 'paquete_cambio'; nuevo: OpcionCompra }` | `{ ok: false; motivo: MotivoNoEmpieza; saleId? }`; `MotivoNoEmpieza` = `cobros_apagados | muestra_en_estudio | no_se_vende | muchas_compras | confirmando | ya_pagada | lugar_tomado | clase_llena | clase_cerrada | algo_cambio` (`src/lib/compra/empezar.ts:39-53`).
- `compraParaAlumna(db, studentId, saleId, now, { vuelveDePagar?, conductor?, conPieza? })` (`src/lib/compra/leer.ts:112`) → `CompraParaAlumna = { saleId; vista: VistaCompra; paquete; totalCents; empiezaEnFila; clase: { id; startsAt; coach }|null; lugar: { reformerNumber; hasta }|null; pantalla: PantallaCobro|null }`. **Solo la carga de la página pide la pieza** (`conPieza: true`).
- `VistaCompra = { estado; motivoRechazo; porQuePerdio; lugarHasta; revisandoLugar; claseDespues }` (`src/lib/compra/estado.ts:65`); estados: `pagada_sin_entregar`, `pagada_con_reserva`, `pagada_perdio_lugar`, `pagada_clase_pendiente`, `pagada_sin_clase`, `confirmando`, `cerrada`, `anulada`, `muchos_intentos`, `sin_abrir`, `no_paso`, `por_pagar_con_lugar`, `por_pagar_sin_lugar`. `AVISO_TARDA_MS = 120_000`. `MotivoRechazo = fondos | datos | vencida | verificacion | banco | tecnico`. `MotivoPerdioVisible = tiempo | clase_cancelada | clase_movida | reformer_fuera`.
- `PantallaCobro = { tipo: 'embebido'; datos } | { tipo: 'redirigir'; url }` (`src/lib/pagos/tipos.ts:130`). El simulado hoy siempre da `redirigir` a `/dev/pasarela/<ref>?volver=…` (`src/lib/pagos/simulado.ts:46`).
- `reservarAction(raw)` (`src/app/alumna/_acciones/horario.ts:11`) y `tomarLugarAction` (`_acciones/espera.ts:38`): los usa O4 «Reservar la de las 10:00 AM» / «Tomar mi lugar».
- `recibosDeAlumna`, `reciboDeAlumna` (`src/lib/compra/recibos.ts:36,122`), `leerRecibo` (`src/lib/dinero/recibo.ts:184`), `ReciboSnapshot` (`src/lib/dinero/recibo-esquema.ts`: `folio`, `fecha`, `estudio { nombre, direccion, razonSocial|null, rfc|null }`, `cliente`, `renglones[]`, `pagos[] { forma, montoCents, marca, ultimos4, … }`, `totalCents`, `tipo`).
- `mandarRecibosPendientes(db, now, { armar, enviar?, tope? })`, `ArmarCorreoRecibo` (`src/lib/compra/correo-recibo.ts:11,65`; liga `${alumnaOrigin()}/cuenta/pagos/${saleId}`); `runPagosTick` (`src/lib/pagos/reloj.ts:455`, arreglo `steps`).
- Correo: `src/lib/email/layout.ts` («El boleto»: `CorreoListo`, `BaseDelCorreo`, `PieDelCorreo`, `esc`, `safeUrl`, `plantillaCuenta`), `loadEmailFooter(db)`, `emailAssetsBase()`; frases prohibidas en `tests/helpers/correos.ts` (`LO_QUE_SALE`).
- Avisos: `notices` y `NoticeKind` (`src/lib/booking/notices.ts`), `notifyStudent` (`src/lib/booking/core.ts:378`), `ICONOS` (`src/lib/avisos/bandeja-vista.ts:18`), `AVISOS_COMPRA_LISTOS` y `avisarCompraTx` (`src/lib/compra/reservar.ts:163-186`), canales en `src/lib/avisos/canales.ts:49-51`.
- Piezas: `ASheet`/`ASheetHeader`/`ASheetFooter` (`src/components/alumna/sheet.tsx`), `AModal` (`modal.tsx`), `AButton` (`loading`, `apagado`), `ASinInternet`/`AButtonError` (`button-error.tsx`), `AvisoListo` y `dejarAviso` (`aviso-listo.tsx`, `aviso-al-volver.tsx`), `OfertaFlota`/`Flota` (`espera/oferta-aviso.tsx`), `useHoraServidor` y `segundosRestantes`/`relojTexto`/`relojVozFrase` (`espera/reloj.tsx`, `src/lib/alumna/espera-textos.ts`), `TuPaqueteBoleto` (`paquetes/boleto.tsx`), `PlanesLista`/`Sello` (`paquetes/planes-lista.tsx`), `PaquetesElige` (`paquetes/elige.tsx`), `ReservaHecha` (`reservar/hecha.tsx`), `HorarioConCuenta`, `getAlumna`/`requireAlumna` (`src/lib/alumna/session.ts`).

---

## 4. Las tareas

### T0 · La base: escena, simulado y grupo de pruebas (sin pantalla)

**Hueco:** ninguno; es lo que todas las demás necesitan. **Modelo:** Opus high (toca la pasarela y la CI).

**Archivos:** `playwright.config.ts`, `scripts/e2e-prepare.ts`, `scripts/e2e-datos-escena-compra.ts` (nuevo), `scripts/red-filas.cjs`, `.github/workflows/ci.yml`, `src/app/dev/pasarela/[ref]/page.tsx`, `src/app/dev/pasarela/[ref]/botones.tsx`; prueba `tests/dev-pasarela-volver.test.ts`.

- [ ] **Paso 1: la llave del simulado en cada corrida, nunca en el repo.** En `playwright.config.ts`, en el `env` del servidor: `PAYMENTS_PROVIDER: 'simulado'` y `PAGOS_SIMULADO_LLAVE: process.env.PAGOS_SIMULADO_LLAVE ?? randomBytes(24).toString('hex')` (48 letras, de `node:crypto`), **solo si `process.env.E2E_ESCENA_COMPRA === '1'`**. Sin esa bandera, el servidor arranca como hoy (las demás pruebas y fotos no cambian). Mismo cambio en `playwright.fotos.config.ts` si su servidor no hereda el `env`.
- [ ] **Paso 2: la escena del dibujo** en `scripts/e2e-datos-escena-compra.ts`, encendida en `scripts/e2e-prepare.ts` solo con `E2E_ESCENA_COMPRA=1` (como `CAPTURAS_ESCENA_ACCESO`, l.26). Siembra: `reglasDinero.enLinea.activo = true` (y los minutos por omisión); los cinco paquetes que se venden en línea con los precios de la fuente del dibujo (1 clase $200, 8 clases $1,450, 12 clases $2,100 con «Recomendado», 16 clases $2,650, Ilimitado $3,400; vigencias de la fuente: 12 clases 30 días, 16 clases 45 días) más el de «8 clases de tarde» ($1,300) solo para el caso `noalc`; la clase muestra ($150, no se vende en línea); **Sofía Martínez** con dos cuentas (teléfono y computadora, como `ESCENA_ACCESO`) en estos casos, cada uno con su correo: `terminado` (paquete de 8 clases del 15 de noviembre, 8 de 8 tomadas), `nunca` (sin paquete y sin clase tomada), `vence` (paquete que vence antes de la clase del viernes), `vigente` (con paquete, para «empieza cuando se acabe el que tienes»), y compras en línea sembradas en cada estado de `ESTADOS_COMPRA` que se fotografía (con `compraDePrueba` como guía, `tests/helpers/compra.ts:24-126`, pero escrito para la siembra; lo que esa función hace con `vi` no se copia). La clase: «hoy, 10:00 AM» con **Mary Tere** (con su foto), reformer 3, con lugares libres; y una llena y una cerrada para `llena` y `cerro`. Recibos: los de la lista de la parte p (12 clases $2,100 del 30 nov; 8 clases $1,450 del 15 nov y del 1 oct; clase suelta $200 del 12 sep; 16 clases $2,650 del 3 ago con devolución de $2,650), uno de recepción, uno sustituido y uno cancelado. Fechas relativas a «hoy» de la corrida (la Red corre a `RED_HORA`).
- [ ] **Paso 3: grupo propio en la CI y en la Red.** En `scripts/red-filas.cjs`, `LADOS.alumna.piezas`: `{ nombre: 'capturas-compra.alumna.ts', minutos: 3, env: { E2E_ESCENA_COMPRA: '1' } }`. En `.github/workflows/ci.yml`, un grupo de navegador «compra» (celular y computadora), copiado del grupo «acceso» (l.194-260), que corre `compra.alumna.ts` con `E2E_ESCENA_COMPRA=1`, y que el grupo «resto» excluya ese archivo. Ninguna prueba cuenta a mano cosas que crecen (regla 10).
- [ ] **Paso 4: la pasarela de prueba regresa a la compra.** Hoy `src/app/dev/pasarela/[ref]` no lee `?volver=`. Prueba primero (falla): tras `pagar`, `rechazar_intento` o `vencer`, la página lleva a la dirección de `volver` **solo si es de la app de la alumna** (`alumnaOrigin()` + `/compra/<uuid>`, con `safeUrl`); otra dirección se ignora. Luego el código. Sigue respondiendo 404 en producción.
- [ ] **Paso 5 (solo si el usuario dice sí a la pregunta 2 de §7): pieza de prueba dentro de la app.** `conductorSimulado({ embebido: true })` cuando `PAGOS_SIMULADO_PANTALLA=embebido` (variable que solo leen las pruebas y local): `capacidades().embebido = true` y `pantalla: { tipo: 'embebido', datos: { ref } }`. Con la variable ausente, como hoy. Prueba de las dos formas.
- [ ] **Paso 6:** `P test tests/dev-pasarela-volver.test.ts` y las de pagos que toque (`P test tests/pagos-simulado*.test.ts`), `tsc`, `lint`. Commit «Compra: escena del dibujo, simulado en las pruebas de la compra y regreso de la pasarela de prueba (T0)».

### T1 · Textos (H10), reloj e ida a la compra

**Hueco:** H10 y las piezas compartidas. **Modelo:** Opus high.

**Archivos:** `src/lib/alumna/compra-textos.ts`, `src/components/alumna/compra/reloj-apartado.tsx`, `src/components/alumna/compra/ir-a-compra.ts`; pruebas `tests/compra-textos.test.ts`, `tests/compra-reloj-apartado.test.tsx`, `tests/compra-ir.test.ts`.

- [ ] **Paso 1: prueba de textos (falla).** Cada clave de `MotivoNoEmpieza`, `paquete_cambio`, `MotivoRechazo`, `MotivoPerdioVisible`, `claseDespues` y cada `EstadoCompra` tiene texto, y **cada texto es literalmente el del dibujo** (tabla del Paso 2). Que un texto que el dibujo no tiene no exista: la prueba lista las claves sin texto aprobado y espera que den `null` (la pantalla las lleva a la forma genérica aprobada de su estado).
- [ ] **Paso 2: `compra-textos.ts`**, con los textos del dibujo, copiados de la fuente (`DIB\fuente\mas-3e-o.js`, `-n.js`, `-p.js`), no de memoria. Lo que ya se sabe que va:

| Clave | Texto (dibujo) |
|---|---|
| rechazo `fondos` / `datos` / `vencida` / `verificacion` / `banco` | los cinco motivos de `p.gopage.motivo` de la parte o (por ejemplo, `banco`: «Tu banco no autorizó el pago. Llámale o usa otra tarjeta.»), cada uno bajo la primera frase en negrita |
| rechazo `tecnico` | «No pudimos cobrar. No se te cobró.» / «Intenta otra vez.» |
| `sin_internet` (de la pantalla) | Pago: «Sin internet.» / «Lo que escribiste sigue aquí.»; N2 y N3: «Parece que no hay internet. Revisa tu conexión y vuelve a intentar.» |
| `clase_llena` | hoja «La clase se llenó.» · «Alguien tomó el último lugar.» |
| `clase_cerrada` | hoja «Ya no se puede reservar.» · «Las reservas ya cerraron.» |
| `lugar_tomado` | regresa a Elegir lugar: «Alguien acaba de tomar ese lugar. Elige otro.» |
| `confirmando` | título «Estamos confirmando tu *pago.*»; a los 2 min «Está tardando. Puedes cerrar: te avisamos en cuanto quede.» y «Revisar otra vez» |
| `cerrada` | título «Esta compra se *cerró.*», «No se te cobró nada.», «Empezar otra vez» |
| `muchos_intentos` | el de la parte o, con «Escribir al estudio» |
| `sin_abrir` | el de la parte o («No se abrió el pago»), con «Intentar otra vez» |
| perdió el lugar, por motivo | los renglones de `p.gopagt.tiempo` (tiempo, el estudio canceló, cambió la hora, salió de uso), y «Tu lugar cambió: el Reformer 3 salió de uso.» |
| redirigido | «Pagas en la página segura de Conekta y regresas aquí.» · «Ir a pagar · $2,100» |
| avisos | `compra_lista`: «Tu pago quedó» · «Ya tienes tus 12 clases»; `compra_sin_lugar`: «Tu pago sí pasó» · «Tu lugar ya no estaba. Elige otra hora»; `compra_sin_entregar`: «Tu pago sí pasó» · «Falta un detalle con tu paquete. El estudio te va a escribir» |

  `muchas_compras`, `no_se_vende`, `paquete_cambio`, `algo_cambio`, `ya_pagada` y `cobros_apagados` **no tienen texto en el dibujo**: no se inventa uno. `ya_pagada` y `confirmando` llevan a `/compra/<saleId>` (la página dice lo suyo); `paquete_cambio` actualiza el precio en la tarjeta y deja el botón con el nuevo precio sin hoja (la tarjeta ya lo enseña); `no_se_vende` y `cobros_apagados` recargan Elige tu paquete (la lista ya no lo trae); `algo_cambio` y `muchas_compras` usan el error genérico de la app que ya existe en `src/lib/messages.ts` (búscalo: el de «algo salió mal, intenta otra vez»). Si alguno de estos no se puede resolver así, **para y avisa** (va a §7).
- [ ] **Paso 3: `ReloJApartado`** = `({ hasta, ahora, corto? })`: usa `useHoraServidor(ahora)` y `segundosRestantes`; pinta «Apartado · te quedan m:ss» (con `corto`, «Apartado · m:ss»), `font-variant-numeric: tabular-nums`, color de apoyo con el número en carbón, y todo en tierra con `< 120` s, con transición de color de 200 ms (sin transición con menos movimiento). `aria-label` con `relojVozFrase`. Prueba con `renderToStaticMarkup` a 8:47, 1:48 y 0:00.
- [ ] **Paso 4: `ir-a-compra.ts`**: `irACompra(saleId)` y `queHacer(r: ActionResult<CompraEmpezada>)` → `{ ir: saleId } | { hoja: 'clase_llena'|'clase_cerrada' } | { salon: true } | { precioNuevo: OpcionCompra } | { recargar: true } | { error: 'red'|'generico' }`. Prueba de cada rama (incluido `ok: true, abierta: false`: va a la compra igual; la página enseña `sin_abrir`).
- [ ] **Paso 5:** pruebas en verde, `tsc`, `lint`. Commit «Compra: textos de la compra, reloj del lugar apartado y la ida a la compra (T1)».

### T2 · Elige tu paquete (N2, H1)

**Dibujo:** `n-b-paq-390`, `-360`, `-768`, `-1024`, `-1280`, `-1440`, `n-b-nva-390`, `n-b-nva-1280`; casos `p.gnbpaq.caso` = `clase`, `sin`, `marcado`, `noalc`, `volvio`, `toco`, `error`, `llena`, `cerro`. CSS: `DIB\fuente\n-piezas\b-mas.css` (y `mas-3e-n.css`). **Modelo:** Opus high.

**Archivos:** `src/app/alumna/(app)/comprar/page.tsx`, `src/components/alumna/compra/elige-paquete.tsx` (cliente), `elige-paquete-celular.tsx`, `elige-paquete-compu.tsx`, `hoja-clase-no-esta.tsx`; pruebas `tests/compra-elige-vista.test.tsx`, casos en `tests/e2e/compra.alumna.ts`.

- [ ] **Paso 1: página (servidor).** `requireAlumna()`; si `!cobrarEnLineaActivo(db)` → `redirect('/paquetes')`. Lee `?clase=`, `?lugar=` (reformerId) y `?paquete=` (typeId). Con clase: carga la clase (fecha, hora, coach con foto, número del reformer) y su `pagando` (para `volvio`). `paquetesParaComprar(db, alumna.id, { classId }, now)`. `loadEscribenos` para el WhatsApp (D5) y `hasTakenClass` para el renglón de quien nunca ha venido. Página hija con ✕ (D-32): sin campana ni barra de abajo en celular; en computadora el menú con «Paquetes» encendido y la columna derecha con «Tu clase» y «Bueno saber».
- [ ] **Paso 2: prueba de la vista (falla)**, con `renderToStaticMarkup`: abre sin ninguno marcado en celular («Elige un paquete», apagado) y con el recomendado en computadora; con `?paquete=` lo trae marcado; el botón de celular dice «Continuar · $2,100»; con `noalc` marcado dice «Este paquete no aparta tu lugar.» y la clase se apaga; con `volvio`, el reloj; con `error`, la frase sola junto al botón (el renglón de WhatsApp se quita); la ✕ apagada con `toco`.
- [ ] **Paso 3: la vista**, con las medidas del CSS del dibujo: título «Sin contratos, sin permanencia» y «Elige tu *paquete.*»; la clase chica arriba (foto, «Hoy, lunes 30 · 10:00 AM», «Con Mary Tere · Reformer 3», línea fina); tarjetas de Paquetes como opciones (`role="radio"`, contorno carbón de 2 y punto al marcar, 200 ms); botón pegado abajo en celular, justo bajo la lista en tableta (se pega solo si no cabe), «Continuar» en la tarjeta de detalle en computadora (fichas de `PaquetesElige`, reutilizadas, sin duplicarlas). «Continuar»: `empezarCompraAccion({ ventaId: crypto.randomUUID() guardado en un ref (el mismo en el doble toque), typeId, vio: { priceCents, classes, validityDays, startsAt? }, classId?, reformerId? })` y `queHacer` (T1): `ir` → `irACompra`; `hoja` → la hoja de la clase; `salon` → `router.replace('/clase/<id>?tomado=1')` (Elegir lugar ya pinta «Alguien acaba de tomar ese lugar. Elige otro.»: búscalo, y si no lo pinta con esa bandera, para y avisa); sin red → error junto al botón. Mientras carga: aro en el botón, ✕ apagada, las demás tarjetas al 55 % en 200 ms.
- [ ] **Paso 4: la hoja «La clase se llenó.» / «Ya no se puede reservar.»** (`ASheet` en celular, tope 85 %, un renglón de apoyo; ventana al centro de 520 en tableta y computadora): ✕, «Comprar solo el paquete» (quita la clase: misma página sin `?clase=`) y «Ver el horario». Sin negación (D-69). Baja deslizando.
- [ ] **Paso 5: e2e** en `compra.alumna.ts`: con la escena, de Elegir lugar sin crédito → «Elegir paquete» → marca 12 clases → «Continuar · $2,100» → llega a `/compra/<uuid>` con carga completa; con la clase llena, la hoja; sin red (`page.route` que aborta la acción), la frase.
- [ ] **Paso 6:** comprobación visual (§0) a 390, 360, 768, 1024, 1280 y 1440 de los nueve casos y `n-b-nva` a 390 y 1280. Revisión aparte. Commit «Compra: Elige tu paquete (T2)».

### T3 · Pago (O1 a O3, H2)

**Dibujo:** `o-pago-<ancho>` (390, 360, 768, 1024, 1280, 1440), `o-tiempo-<ancho>` (los mismos), `o-pasa-<ancho>` (390, 768, 1280); controles `p.gopago.cobro`, `p.gopago.tiene`, `p.gopagt.tiempo` (10 valores), `p.gopage.est` (10 valores), `p.gopage.motivo` (6). CSS: `DIB\fuente\mas-3e-o.css`. **Modelo:** Opus high.

**Archivos:** `src/app/alumna/(app)/compra/[id]/page.tsx`, `src/components/alumna/compra/pago.tsx` (cliente), `boleto-compra.tsx`, `pieza-cobro.tsx`, `use-revisar-compra.ts`; `src/lib/compra/revisar.ts` (Paso 6); pruebas `tests/compra-pago-vista.test.tsx`, `tests/compra-revisar-sondeo.test.ts`, casos en `compra.alumna.ts`.

- [ ] **Paso 1: página (servidor).** `requireAlumna()`; `compraParaAlumna(db, alumna.id, params.id, now, { vuelveDePagar: searchParams.volvio === '1', conPieza: true })`; null → `notFound()`. Pasa la compra, la hora del servidor (`ahora`, ISO) y el WhatsApp. Si `vista.estado` empieza con `pagada_` pinta el resultado (T4); si no, Pago.
- [ ] **Paso 2: prueba del sondeo (falla)**, en `use-revisar-compra.ts` como función pura `siguienteEspera(transcurridoMs, piezaAbierta)`: cada 2 s los primeros 20 s, luego cada 5 s, hasta 2 min; con la pieza abierta, cada 15 s; después de 2 min, para (queda «Revisar otra vez»). Y `debeSondear(estado)`: solo `confirmando`, `por_pagar_*`, `no_paso`, `sin_abrir` (con el lugar en cero, para ver si se cerró). El hook llama `revisarCompraAccion(saleId, vuelveDePagar)` con una sola llamada en vuelo (refs `enCurso`/`otraVez`, como `avisos-contexto.tsx:55-79`), vuelve a preguntar al regresar a la pestaña (`visibilitychange`), y si el estado pasa a `pagada_*` hace `window.location.reload()` para pintar el resultado con su carga completa. **Nunca decide nada por su cuenta**: solo pinta lo que devuelve el servidor.
- [ ] **Paso 3: prueba de la vista (falla)**, un caso por cada valor de `p.gopage.est`, de `p.gopagt.tiempo` y de los seis motivos: el error va entre el boleto y la pieza, sin caja, y **«no es reembolsable» siempre está**; mientras paga, «Regresar» y la ✕ se esconden guardando su lugar; en `no_paso` el botón dice «Intentar otra vez · $2,100»; en `sin_abrir` y `muchos_intentos` no hay pieza; `confirmando` cambia el título; con `redirigir`, el renglón y «Ir a pagar · $2,100»; con «ya tiene un paquete», «Empieza cuando se acabe el que tienes.».
- [ ] **Paso 4: la vista**, con las medidas de `mas-3e-o.css`: cabeza con «Regresar» y ✕ (en computadora «Regresar» con su palabra); título «Paga tu *paquete.*» y etiqueta «Para reservar tu clase» (se quita a 360 y cuando hay error o perdió el lugar); boleto (paquete y total; «Vigencia 30 días · no es reembolsable» en su renglón; punteada; la clase con foto, reformer y el reloj de T1 con «Apartado · te quedan m:ss»; en cero, aro chico y «Revisando tu lugar…»; con oferta viva, «Te lo guardamos hasta las 9:20 AM»); la pieza (`pieza-cobro.tsx`, Paso 5) con su margen de 16 en celular y 24 en tableta y computadora; nuestro botón pegado abajo en celular y bajo la pieza, de su ancho, en tableta y computadora. Computadora: el armazón de Paquetes (menú, columna de 550, riel «Tu compra» con el mismo boleto); a 1024 la columna mide 496. Textos de T1, ninguno escrito aquí.
- [ ] **Paso 5: `pieza-cobro.tsx`.** Con `pantalla.tipo === 'redirigir'`: sin pieza; el renglón de apoyo y «Ir a pagar · $…» que hace `window.location.assign(url)`. Con `embebido`: el lugar de la pieza con su tamaño medido (342 × 342 a 390; 312 × 342 a 360; 512 × 374 a 768; 496 × 374 a 1024; 550 × 374 desde 1280) y, por ahora, **la pieza de prueba del simulado** (si el usuario dijo sí a la pregunta 2) o nada (si dijo no). La pieza real de Conekta la monta la 3b-2 (Q4a, Q4b) en este mismo componente; aquí no se escribe nada de Conekta. «Pagar $…» manda el envío a la pieza (en el simulado, a sus botones); mientras, «Pagando…» con aro y la pieza al 45 %.
- [ ] **Paso 6: el vencido marcado sin referencia** (pendiente de F1, `compra-3b-estado.md`, tercera vuelta, MENOR 2): prueba primero (falla) en `tests/compra-revisar*.test.ts`: una venta cerrada con un pago `vencido` marcado `sin_respuesta` **sin referencia**, pasadas 24 h, `revisarCompra` lo consulta **por el id del pago** (`consultarPago`, que busca por `external_reference`) y con la respuesta lo desmarca o lo sigue; nunca se quita de `pagoEnElAire` sin consulta. Luego el código en `src/lib/compra/revisar.ts`. Esta parte toca dinero: su revisión aparte la mira con la regla «Dinero: nunca suponer».
- [ ] **Paso 7: e2e** en `compra.alumna.ts`: con la escena y el simulado, Pago → «Ir a pagar» (o la pieza de prueba) → `pagar` en la pasarela de prueba → regresa con `?volvio=1` → «Estamos confirmando tu pago» → llega el aviso → pinta Pago listo. Y: `rechazar_intento` con motivo `fondos` → el error con su motivo; `vencer` → «Esta compra se cerró»; sin red mientras paga → «Sin internet.» y el botón apagado. El reloj con `page.clock`.
- [ ] **Paso 8:** comprobación visual (§0) de O1 (seis anchos), O2 (los diez valores a 390, uno a 360 y uno a 1280), O3 (los diez estados a 390, cinco a 1280 y uno a 768) y los seis motivos a 390. Revisión aparte. Commit «Compra: Pago con sus estados y su tiempo (T3)».

### T4 · El resultado (O4, H3)

**Dibujo:** `o-listo-<ancho>` (390, 360, 768, 1024, 1280, 1440) con `p.golisto.est` = sin clase, clase pendiente, pendiente con oferta viva, perdió el lugar, no se entregó; `o-hecha-<ancho>` (390, 360, 768, 1280). CSS: `mas-3e-o.css` (Pago listo **todo al centro**, versión `1797668936-f6db`). **Modelo:** Opus high.

**Archivos:** `src/components/alumna/compra/resultado.tsx`, `resultado-clase.tsx`; la página de T3 lo elige por estado; pruebas `tests/compra-resultado-vista.test.tsx`, casos en `compra.alumna.ts`.

- [ ] **Paso 1: prueba (falla):** `pagada_sin_clase` → boleto cargado («12 · clases te quedan · de 12 · vence 30 dic»), «El recibo va en camino a tu correo.», «Elegir mi clase»; `pagada_clase_pendiente` con `claseDespues` `reservar` → tarjeta de la clase, «Reservar la de las 10:00 AM» y «Elegir otra clase»; `tomar_mi_lugar` → «Tomar mi lugar» y «Te lo guardamos hasta las 9:20 AM»; `elegir_otra` → solo «Elegir otra clase»; `pagada_perdio_lugar` → «Tu pago sí *pasó.*», «Tu lugar ya no estaba.», «Elegir otra hora»; `pagada_sin_entregar` → sin boleto cargado, lo que pagó y «Escribir al estudio»; `pagada_con_reserva` → la «Reserva hecha» de la 4c (`ReservaHecha`) con «El recibo va en camino a tu correo.» bajo el boleto, y en computadora la ventana con «La confirmación y tu recibo van en camino a tu correo. Te quedan 11 clases.». Todo con ✕ (D-69), sin «Ahora no».
- [ ] **Paso 2: la vista**, todo al centro en cualquier ancho (palomita arriba de la etiqueta y del título; título, boleto, tarjeta, renglón del recibo, botón y liga centrados; el talón oscuro del boleto se queda a la izquierda; en «no se entregó» el renglón del paquete y su precio repartido a los lados); en computadora la columna de 480 al centro del área entre el menú y el riel «Tu compra». Número del boleto de 0 a 12 en 700 ms (sale ya en 12 con menos movimiento). «Reservar la de las 10:00 AM» llama `reservarAction({ classId })` y con `hecha` va a `/clase/<id>/hecha`; «Tomar mi lugar» llama `tomarLugarAction`; sus errores, los que esas acciones ya traen.
- [ ] **Paso 3: e2e** de los cinco valores con la escena, y «Reservar la de las 10:00 AM» que termina en Reserva hecha.
- [ ] **Paso 4:** comprobación visual de los cinco valores a 390, de tres a 1280, y a 360, 768, 1024 y 1440; Reserva hecha a 390, 768 y 1280. Revisión aparte. Commit «Compra: Pago listo y sus resultados (T4)».

### T5 · Pagos y recibos (P1 a P3, H4)

**Dibujo:** `p-cta` (390, 1280), `p-pag` (390, 360, 768, 1024, 1280, 1440) con «Qué pasa» = varias, una sola, vacía, un pago confirmándose, pagó y no se entregó, una sola de recepción; `p-rec` (390, 768, 1280) con como cualquiera, con devolución, sustituido, cancelado. CSS: `DIB\fuente\mas-3e-p.css`. **Modelo:** Opus high.

**Archivos:** `src/lib/alumna/menu.ts`, `src/app/alumna/(app)/cuenta/pagos/page.tsx`, `src/app/alumna/(app)/cuenta/pagos/[venta]/page.tsx`, `src/components/alumna/recibos/lista.tsx`, `recibo.tsx`, `src/lib/compra/recibos.ts` (Paso 1); pruebas `tests/compra-recibos.test.ts` (suma), `tests/alumna-recibos-vista.test.tsx`, casos en `compra.alumna.ts`.

- [ ] **Paso 1: la vigencia en días** (el recibo dice «Vigencia · 30 días» y el snapshot no la trae): prueba primero en `tests/compra-recibos.test.ts`, luego `reciboDeAlumna` suma `vigenciaDias: number|null`, tomada de la copia del paquete en el renglón de la venta (`sale_line`, la que usa `entregarVentaTx`); null si no la hay (entonces el renglón no sale). Nada se calcula con la fecha de hoy.
- [ ] **Paso 2: la entrada en Tu cuenta.** `MENU` suma «Pagos y recibos» en el grupo `compras` («Lo que has comprado, con su recibo»), **solo si la alumna tiene al menos un recibo o `cobrarEnLineaActivo`** (con todo apagado y sin recibos, Tu cuenta queda igual que hoy: D1). En computadora, las cuatro fichas de dos en dos, en el orden del dibujo (Avisos, Pagos y recibos, Escríbenos, Términos y privacidad).
- [ ] **Paso 3: prueba de la vista (falla)** de la lista y del recibo: renglón de Tus movimientos con paquete y fecha a la izquierda, total y estado a la derecha («En espera», «Te quedan 6», «Terminado», «Vencido», «Anulado», «Pagado»); vivo en carbón, pasado en gris, sin pastillas; renglón extra solo en «en espera», con devolución y sin entregar (éste con ícono y letra en tierra); el confirmándose arriba y aparte con aro («Confirmando tu pago», «12 clases · $2,100»), que abre `/compra/<id>`; vacía: «Aquí van a salir tus *recibos.*» y «Ver paquetes»; computadora en columnas (Paquete, Fecha, Cómo está, Total) de 820 con «en línea»/«en el estudio». Recibo: tarjeta con forma de recibo (LÜMA y folio; fecha y hora, paquete, «Vigencia · 30 días», cómo pagó con «Tarjeta terminada en 4242»; total grande con centavos y «MXN»; datos del estudio al pie tras una punteada, con razón social y RFC **solo si el ajuste los tiene**), «Descargar» (carbón) y «Pedir factura» (contorno, abre WhatsApp con el folio); devolución dentro del recibo; sustituido con «Reemplaza al recibo R-…»; cancelado solo «Este recibo se canceló.».
- [ ] **Paso 4: las vistas** con `mas-3e-p.css`; páginas hijas con ✕ (del recibo a la lista, de la lista a Tu cuenta). `reciboDeAlumna` null → `notFound()`. «Descargar» abre `GET /api/alumna/recibos/<venta>` (T6): mientras, el botón con el aro de «Guardando…»; si falla, el error va solo con «Intentar otra vez» (patrón aprobado, ELECCIONES respuesta 3, **si el usuario lo confirma en la pregunta 1**).
- [ ] **Paso 5: e2e**: Tu cuenta → Pagos y recibos → recibo; otra alumna no ve el recibo (404).
- [ ] **Paso 6:** comprobación visual de P1 (390, 1280), P2 (los seis casos a 390 y 1280; «varias» a 360, 768, 1024 y 1440), P3 (cuatro casos a 390, 768 y 1280). Revisión aparte. Commit «Compra: Pagos y recibos (T5)».

### T6 · El PDF del recibo (P4, H4)

**Dibujo:** `p-pdf` (marco de 900 × 1140; hoja carta 816 × 1056, márgenes de 72, blanco y carbón, sin tierra). **Modelo:** Opus high.

**Archivos:** `package.json` (`@react-pdf/renderer`), `src/lib/compra/recibo-pdf.tsx`, `src/app/api/alumna/recibos/[venta]/route.ts`; pruebas `tests/compra-recibo-pdf.test.ts`, `tests/write-guard.test.ts` si aplica (es GET: no debería).

- [ ] **Paso 1:** `P add @react-pdf/renderer` (la versión que soporte React 19; anotar cuál en el commit). Registrar Young Serif y Outfit desde los archivos de `public/` (búscalos; si no están como TTF, para y avisa).
- [ ] **Paso 2: prueba (falla):** la ruta sin sesión da 401; con la venta de otra alumna, 404; con la suya, `200`, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="recibo-<folio>.pdf"`, `Cache-Control: no-store`, y el texto del PDF (sacado con `pdf-parse` en la prueba, o buscando las cadenas en el flujo sin comprimir: elegir uno y decirlo) trae el folio, «Recibimos de», el total y «Este recibo no es una factura. Si la necesitas, pídela por WhatsApp con este folio.». Un recibo cancelado da 404 (no hay qué descargar). Nunca lleva el número de tarjeta, solo los últimos 4.
- [ ] **Paso 3: el código.** `route.ts`: `getAlumna()` (null → 401), `reciboDeAlumna`, `renderToBuffer(<ReciboPdf …/>)`, cabeceras del Paso 2, `runtime = 'nodejs'`. `recibo-pdf.tsx`: el contenido y orden del dibujo (`DIB\fuente\g1-p.js`, la pantalla `p-pdf`, y sus medidas de `mas-3e-p.css`).
- [ ] **Paso 4:** comprobación visual: el PDF convertido a imagen (con el navegador de Playwright abriendo el PDF, o `pdftoppm` si está) junto a `p-pdf`. Revisión aparte. Commit «Compra: PDF del recibo (T6)».

### T7 · El correo del recibo y el paso `recibos` del reloj (P4, H5)

**Dibujo:** `p-cor` (marco de 760 × 1180). **Modelo:** Opus high.

**Archivos:** `src/lib/email/recibo.ts`, `src/lib/pagos/reloj.ts`; pruebas `tests/email-recibo.test.ts`, `tests/pagos-reloj.test.ts` (suma).

- [ ] **Paso 1: prueba (falla)** de `armarCorreoRecibo(base: BaseDelCorreo)` → `ArmarCorreoRecibo`: asunto «Tu recibo de LÜMA: 12 clases»; título «Tu recibo»; «Gracias por tu compra, Sofía. Ya tienes tus 12 clases.»; la ficha con folio, fecha, paquete, vigencia, cómo pagó y total; «Lo puedes ver y descargar cuando quieras en Pagos y recibos.» con la liga; el logo como imagen (`${assetsBase}/logo-carbon.png`), nunca escrito con letra; texto plano equivalente; ninguna frase de `LO_QUE_SALE`.
- [ ] **Paso 2: el código**, con la plantilla que el usuario diga en la pregunta 4 de §7 (recomendado: «El boleto», la vigente).
- [ ] **Paso 3: el paso `recibos` del reloj.** Prueba primero en `tests/pagos-reloj.test.ts`: `runPagosTick` suma `recibos` después de `seguimiento`, que carga `loadEmailFooter(db)` y `emailAssetsBase()` una vez por vuelta y llama `mandarRecibosPendientes(db, now, { armar: armarCorreoRecibo(base) })`; si falla, queda en −1 y los demás siguen. Luego el código.
- [ ] **Paso 4:** comprobación visual: el HTML del correo abierto en el navegador junto a `p-cor` (a 600 de tarjeta). Revisión aparte. Commit «Compra: correo del recibo y su paso en el reloj (T7)».

### T7b · Avisos de la compra, «Compraste» y «Tus recibos» (P5, H6)

**Dibujo:** `p-avi` (390 Tus avisos, 1280 la bandeja) con `compra_lista`, `compra_sin_lugar`, `compra_sin_entregar`. «Compraste» y «Tus recibos» con el patrón aprobado (ELECCIONES respuesta 3, **si el usuario lo confirma en la pregunta 1**). **Modelo:** Opus high.

**Archivos:** `src/lib/booking/notices.ts`, `src/lib/avisos/bandeja-vista.ts`, `src/lib/avisos/vigencia.ts`, `src/lib/compra/reservar.ts`, `src/lib/alumna/movimientos.ts`, `src/components/alumna/paquetes/movimientos.tsx`, `src/lib/alumna/escribenos.ts`; pruebas `tests/compra-reservar.test.ts` (cambia la de `:409`), `tests/email-avisos.test.ts`, `tests/alumna-movimientos*.test.ts`.

- [ ] **Paso 1: prueba (falla):** los tres avisos con título y cuerpo de T1, ícono (`compra_lista` tarjeta; los otros dos información; suma los íconos a `IconoAviso` si faltan, de Lucide) y liga (`compra_lista` y `compra_sin_entregar` a `/cuenta/pagos/<venta>`; `compra_sin_lugar` al horario); `compra_sin_lugar` y `compra_sin_entregar` también por correo (canales ya dicen `siempre`) con `plantillaCambioSencilla`; vigencia del aviso (`deliverableUntil`) de 24 h salvo que el plan del 3b diga otra (buscar en la spec 3b §6.7; si no la dice, 24 h, como hoy).
- [ ] **Paso 2:** `notices.compraLista/compraSinLugar/compraSinEntregar`, `avisarCompraTx` deja de lanzar, `AVISOS_COMPRA_LISTOS = true`. «Reservaste» con la reserva al pagar: **según la pregunta 5 de §7**.
- [ ] **Paso 3: «Compraste»** en Ver movimientos: un paquete con `origin = 'venta'` dice «Compraste tu paquete…» con el precio (de `sale_line`), en lugar de «Recibiste…» («Te lo registró el estudio» se queda para recepción). **«Tus recibos»** como un tema más de Escríbenos que lleva a `/cuenta/pagos`. Texto nuevo en piezas que ya existen; ningún componente nuevo.
- [ ] **Paso 4:** comprobación visual de `p-avi` a 390 y 1280 con los tres avisos, y de Ver movimientos con «Compraste». Revisión aparte. Commit «Compra: avisos de la compra, Compraste y Tus recibos (T7b)».

### T8 · Las entradas a la compra (N1, N3, N4, N5, H1)

**Dibujo:** N1 `n-a-lug-390/768/1280` (`p.gnalug.caso` = terminado, nunca, vence, uno, pausa, después); N5 `n-a-hor-390/1280` (`p.gnahor.caso` = tiempo, poco, fue, acabo) y `n-a-apa-390/1280` (`p.gnaapa.caso` = tiempo, poco, otro, acabo); N3 `n-c-fin-390/360/768/1280` (se le acabaron, venció, ya no se vende, tocó «Comprar otro igual», sin internet; precio corto y largo); N4 `n-c-paq-390/1280` (con paquete, sin paquete, al tocar, cargando, clase muestra) y `n-c-hor-1280` (con paquete, se le acabaron, cursor, cargando). CSS: `DIB\fuente\n-piezas\a-mas.css`, `c-mas.css`. **Modelo:** Opus high. Todo **solo con «Cobrar en línea» encendido** (D1).

**Archivos:** los de «Modificar» de §2 para N1, N3, N4 y N5; pruebas en `tests/alumna-clase*.test.ts`, `tests/alumna-sin-clases*.test.ts`, `tests/alumna-paquetes*.test.tsx` (las que existan; búscalas), y casos en `compra.alumna.ts`.

- [ ] **Paso 1 (N1): prueba (falla) y código.** `creditFor`/`loadClase` suman `comprar: { activo: boolean; vence?: string /*día legible*/ }`. Con `activo` y sin crédito por `terminado`, `nunca` o `vence`: botón vivo «Elegir paquete» que va a `/comprar?clase=<id>&lugar=<reformerId marcado>` (carga completa) y bajo él un solo renglón: «Ya no te quedan clases.», «Todavía no tienes paquete.», «Tu paquete vence el miércoles 2.»; sin «Ver paquetes»; el mismo renglón corto en los tres anchos. `uno`, `pausa`, `después`: como hoy. Sin `activo`: como hoy, igual letra por letra (la prueba compara contra lo de hoy).
- [ ] **Paso 2 (N5): prueba (falla) y código.** Con `pagando`: en el horario, el aviso que flota (pieza `Flota` de la 4c, 8 s, una vez por compra) con «Tu lugar está apartado», el reloj y «Pagar» (→ `/compra/<saleId>`); su clase en la lista del día con «Tu lugar apartado» y el reloj, que se toca entera (celular) o con «Verlo» (computadora) y abre Elegir lugar; en computadora el reloj corto («Apartado · 6:12») junto al título y a «Verlo». En Elegir lugar de esa clase: título «Tu lugar está apartado.», el reloj como único renglón de apoyo, su reformer «Tuyo», abajo «Apartaste el reformer 3» y «Seguir con mi compra» (→ `/compra/<saleId>`); si marca otro: «Nuevo», «Cambias al reformer 4» y «Seguir con el lugar 4», que llama `empezarCompraAccion` con el mismo paquete, la misma clase y el reformer nuevo (el servidor pasa el lugar, `pasarLugarTx`) y va a la compra que devuelva. Al acabarse el tiempo: en el horario, `AvisoListo` con el reloj en lugar de la palomita, «Se acabó el tiempo. Tu lugar quedó libre.», y la clase vuelve a «3 lugares» (150 ms); con Elegir lugar abierta, la hoja «Se acabó el tiempo.» (✕ y «Seguir con mi compra»). **La vista de semana y Mis clases** con la forma aprobada del horario (el reloj y «Apartado · te quedan x» donde hoy va la oferta) **si el usuario lo confirma en la pregunta 1**.
- [ ] **Paso 3 (N3): prueba (falla) y código.** Con `activo`: en celular hoja que sube (tope 85 %, baja deslizando), en tableta y computadora ventana al centro (520 y 440); títulos de hoy («Uy, se acabaron tus clases.» con el aro; «¿Vamos por otra ronda?» con las palomitas en computadora); «Tu paquete venció.» en los tres anchos, sin aro; un renglón de apoyo («Tu paquete de 8 clases se terminó.» / «Tu paquete de 8 clases venció el 28 de noviembre.»; en computadora «se le acabaron» sin renglón); «Comprar otro igual · $1,450» (carbón, `ultimoParaRepetir` → `empezarCompraAccion` con esa clase → `irACompra`) y «Ver paquetes» (contorno, → `/comprar?clase=<id>`); ya no se vende → solo «Ver paquetes» en carbón; mientras carga, aro en «Comprar otro igual», «Ver paquetes» apagado, ✕ escondida; sin internet, la frase en lugar del renglón. **Si lo último fue una clase suelta:** «Comprar otra igual · $200» **si el usuario lo confirma en la pregunta 1**. Sin `activo`: como hoy.
- [ ] **Paso 4 (N4): prueba (falla) y código.** Paquetes con `activo`: en celular cada tarjeta se toca (flecha de la fuente; al tocar se hunde a 0.98 y pierde la sombra en 150 ms; al soltar el aro toma el lugar de la flecha) → `empezarCompraAccion` sin clase → `irACompra`; la clase muestra sin flecha, solo línea fina, «Se paga en el estudio»; sin el regalo. En computadora «Comprar» de contorno bajo el precio de la tarjeta de detalle (cursor: se llena de carbón; carga: aro); la muestra dice «Se paga en el estudio» con el ícono de lugar. En el horario de computadora, la tarjeta acostada «Comprar paquete» · «Desde $1,450» (D4) con flecha, a todo el ancho de la columna (cursor: sube 4 px y el círculo pasa a tierra, 300 ms; carga: aro) → `/comprar`; también con lugar apartado (`n-c-hor-1280`). Sin `activo`: Paquetes y el horario como hoy.
- [ ] **Paso 5: e2e** de cada entrada con la escena (encendido) y una con el cobro apagado que comprueba que Elegir lugar dice «Ver paquetes» como hoy.
- [ ] **Paso 6:** comprobación visual de N1 (seis casos a 390, tres a 768 y 1280), N5 (ocho combinaciones a 390 y 1280), N3 (cinco casos a 390 y 360; tres a 768 y 1280; precio largo a 360), N4 (cinco casos a 390 y 1280; `n-c-hor-1280` en sus cuatro casos). Revisión aparte. Commit por parte («Compra: Elegir lugar con Elegir paquete (T8)», «… lugar apartado (T8)», «… sin clases (T8)», «… Paquetes y el horario (T8)»).

### T9 · Las fotos de la Red y el cierre

**Modelo:** Opus high (la sesión); revisión antes de subir: Fable xhigh, agente aparte.

- [ ] **Paso 1: `tests/e2e/capturas-compra.alumna.ts`** (empieza con `capturas-` para que la Red lo tome): `test.skip(!process.env.CAPTURAS)`, `deviceScaleFactor: 1`, `fotoFija(page, 'fidelidad/alumna/<celular|computadora>/compra-<estado>-<ancho>.png')`. Una foto por estado aprobado de cada tarea, a 390 y 1280 (y 768, 360, 1024 o 1440 donde la pantalla cambia de forma). La escena de T0.
- [ ] **Paso 2: la lista de fotos que deben cambiar: ninguna de las existentes** (D1). Toda foto existente que salga distinta es una falla y se busca su causa.
- [ ] **Paso 3:** `P exec tsc --noEmit -p .`, `P lint`, `P test` (Vitest completo) en verde. `git -C W log --format=%B origin/reservas-3b-1..HEAD | grep -ci claude` da 0. Revisión de Fable xhigh sobre toda la rama; sus BLOQUEANTES e IMPORTANTES, cerrados.
- [ ] **Paso 4:** subir `reservas-compra-alumna` una vez. Mientras GitHub corre, se sigue con lo que quede. Leer la CI (sin «flaky») y la Red (`pnpm red:fotos <id>`): **la lista son las fotos nuevas de la compra y nada más**.
- [ ] **Paso 5:** «Lista, espera el lote U4» en `C:\Users\OMARCHI\Documents\Developer\luma\HOJA-DE-RUTA.md` («Listas, esperando lote»), estado escrito, aviso a la sesión «Coordinación sub-proyecto 3 de LÜMA». No se une nada. `uso-por-modelo.py 2026-12-20` anotado en el estado.

---

## 5. Tandas: qué va a la vez y qué en fila

| Tanda | Va a la vez (hasta 3 de código) | Por qué así | Fable compara |
|---|---|---|---|
| 0 | **T0**, **T1** y **T10+T11** (tres agentes; T10 y T11 en fila dentro del suyo) | T0 toca config, siembra y CI; T1 solo archivos nuevos; T10/T11 solo `src/lib/compra/*` y `src/lib/alumna/clase.ts`. No comparten archivo | — (sin pantalla; el reloj se mira en T2) |
| 1 | **T2** (Elige tu paquete), **T3** (Pago), **T5** (Pagos y recibos) | Rutas y componentes distintos; las tres usan T0 y T1 ya unidos en la rama | al quedar las tres, con la escena del dibujo |
| 2 | **T4** (resultado; depende de T3), **T6** + **T7** (un agente, en fila: PDF y correo comparten los datos del recibo), **T7b** (avisos y movimientos) | T4 toca la página de T3; T6/T7 y T7b no tocan pantallas de otras | al quedar las tres |
| 3 | **T8** (entradas) | Toca Paquetes (que T2 reutiliza), el horario y Elegir lugar: va solo, después de T2 | al quedar |
| 4 | **T9** (cierre) | La rama completa | Fable xhigh antes de subir |

En fila siempre: el navegador del mismo worktree (las fotos `zz` de una tanda en una sola invocación, con el candado de `P fotos`); el `package.json` (solo T6 lo toca); `src/lib/compra/*` (T3 Paso 6, T5 Paso 1 y T7b no tocan el mismo archivo: `revisar.ts`, `recibos.ts`, `reservar.ts`). Cada agente hace commit de lo suyo; la sesión trae cada uno a la rama y corre `tsc` y `lint` antes de la siguiente tanda.

---

## 6. Lo que este plan no hace

- La pieza real de Conekta, sus errores bajo los campos y la verificación del banco (3b-2: Q4a, Q4b).
- El panel: «Por revisar», el lugar apartado en Hoy y Clases, los ajustes del cobro (H7, H8, H9; plan aparte de la sesión del panel).
- Apple Pay, Google Pay, meses, SPEI, códigos, regalo, clase muestra en línea (enero).

---

## 7. Preguntas para el usuario (antes de programar)

1. **Lo que no tiene dibujo.** El prompt de esta sesión dice que la lista «No tiene dibujo» de `ELECCIONES-COMPRA.md` se aparte. Pero tu respuesta 3 del 2026-12-19, en el mismo archivo, dice que esa lista se programa con lo ya aprobado, sin dibujo nuevo. Para la alumna son: «Descargar» mientras arma el PDF y si falla; el lugar apartado en la semana y en Mis clases; «Tus recibos» en Escríbenos y «Compraste» en Ver movimientos; «Comprar otra igual · $200» si lo último fue una clase suelta; la tarjeta «Comprar paquete» con lugar apartado; el logo en el correo; las ligas hacia Pago. **Recomendado: seguir tu respuesta 3** y programarlas con lo aprobado (Fable las compara al final).
2. **La pieza dentro de la app con el simulado.** La pasarela simulada hoy siempre manda a pagar a otra página («Ir a pagar»). Para construir y comparar ahora el acomodo de Pago con la pieza dentro (lo principal del dibujo), se puede sumar a la simulada una pieza de prueba: un recuadro del tamaño medido de la de Conekta, con los botones de la simulada. Solo existe en pruebas y en local (la simulada no arranca en producción); en la 3b-2 la reemplaza la de Conekta. **Recomendado: sí.** Sin ella, en esta rama solo se construye el caso «Ir a pagar» y el acomodo con la pieza se hace en la 3b-2.
3. **Un rechazo en los últimos 5 minutos y medio (duda 7, solo con Conekta).** Conekta no abre un cobro con menos de 5,5 min de vida, así que «Intentar otra vez» no abre nada hasta que la compra venza. **Recomendado:** se queda lo dibujado, «No se abrió el pago» con «Intentar otra vez»; al vencer, la página pasa sola a «Esta compra se cerró» con «Empezar otra vez». Sin pantalla ni texto nuevo, y sin dinero en juego (no hay cobro abierto).
4. **La plantilla del correo del recibo.** El dibujo `p-cor` se hizo con las medidas de una plantilla de correos que ya se retiró (lleva «¿Algo no cuadra?», hoy prohibido en las pruebas de correos). La vigente es «El boleto». **Recomendado: el correo con «El boleto»** y el contenido del dibujo (título, saludo, ficha, liga), sin «¿Algo no cuadra?».
5. **¿«Reservaste» además de «Tu pago quedó»?** Cuando paga y su clase queda reservada, hoy solo se manda «Tu pago quedó · Ya tienes tus 12 clases». **Recomendado: sí, mandar también «Reservaste»** (el aviso que ya existe, con su texto aprobado), para que sepa que su clase quedó aunque haya cerrado la app mientras se confirmaba.
6. **Errores que el dibujo no trae: muchas compras en una hora, «algo cambió» y el precio que cambió.** `muchas_compras` y `algo_cambio` no tienen texto; un genérico «intenta otra vez» engaña cuando el tope dura una hora. **Recomendado:** `muchas_compras` con el texto de «muchos intentos» de la parte o (con «Escribir al estudio»); `algo_cambio` recarga la pantalla con lo de ahora (sin texto); `paquete_cambio` pone el precio nuevo en la tarjeta y en el botón, sin hoja ni texto (lo ve antes de pagar, y Pago lo repite).
7. **Texto cuando alguien tomó su lugar.** La app ya dice «Alguien tomó ese lugar. Elige otro.» (aprobado antes, Elegir lugar); el dibujo de la compra escribe «Alguien acaba de tomar ese lugar. Elige otro.» y aclara que es la misma pantalla de Elegir lugar. **Recomendado: el de la app**, sin cambiarlo.
8. **Volver del banco sin sesión** (spec 3b §11.6, hueco H3). No tiene dibujo ni está en tu lista de la respuesta 3. Hoy, sin sesión, la app manda a Entrar y la regresa a la compra al entrar. **Recomendado: dejar eso** (Entrar ya está aprobado y la regresa a Pago, que le dice cómo quedó su pago), sin pantalla nueva.

---

## Apéndice: lo que cambió la revisión aparte del plan (Opus high, 2026-12-20) · manda sobre las tareas de arriba donde choquen

**R1 (bloqueante) · El vencido marcado sin referencia sale de T3 y es la tarea T10 (servidor, dinero).** T3 Paso 6 se borra. **T10:** `revisarCompra` (`src/lib/compra/revisar.ts`) toma el turno (`tomarTurnoDeConsulta`) también para un pago `vencido` marcado `sin_respuesta` **sin referencia**, pasadas las 24 h, y lo consulta con **`consultarVencido`** (`src/lib/compra/consultar.ts:267-279`; decisión 15 del apéndice del 3b), nunca con `consultarPago`. La marca solo se quita con un `true` de la pasarela; nunca se saca de `pagoEnElAire` sin consulta. Prueba que falla primero (Vitest y, si toca candados, `test:pg`), luego el código. Revisión aparte con la regla «Dinero: nunca suponer». Commit «Compra: revisar consulta el vencido marcado sin referencia (T10)».

**R2 (bloqueante) · A `/compra/*` se entra y se sale siempre con carga completa** (spec 3b §3 y §11.4, caso 9: la CSP abierta solo vive en esa página). T1 suma a `ir-a-compra.ts` `salirDeCompra(href)` = `window.location.assign(href)`. **Entradas** con `irACompra`: «Continuar» (N2), «Comprar otro igual» (N3), las tarjetas y «Comprar» (N4), «Pagar» y «Seguir con mi compra» (N5), el renglón «confirmándose» de P2. **Salidas** con `salirDeCompra` o `<a href>` normal (nunca `<Link>` ni `router.push`): «Regresar», la ✕, el menú y el riel de computadora, «Elegir mi clase», «Elegir otra hora», «Elegir otra clase», «Escribir al estudio», y la ida a `/clase/<id>/hecha` (T4). En la página de compra, el menú de computadora y la barra se pintan con `<a>` (un `prop` del armazón, sin tocar las demás páginas). Prueba e2e del caso 9 en T3: desde Pago, salir por cada camino da una página con la CSP cerrada (un solo `Content-Security-Policy`, sin los orígenes de la pasarela).

**R3 · Datos que faltaban: tarea T11 (servidor, sin pantalla), en fila después de T10 en el mismo agente.** Cada uno con su prueba que falla primero:
- `CompraParaAlumna` (`leer.ts`) suma `ofertaHasta: Date | null` (la hora hasta la que se guarda su oferta viva de la lista de espera en esa clase; O2 `oferta` y O4 `tomar_mi_lugar`) y `reformerCambio: { antes: number } | null` (O2 «Tu lugar cambió: el Reformer 3 salió de uso.»). **Si el servidor no guarda el reformer anterior, T11 para y avisa**: no se inventa (va al usuario).
- `ReciboEnLista` (`recibos.ts`) suma `canal: 'en_linea' | 'estudio'` (P2 en computadora). «Pagado» se amarra a `sin_entregar` (lo que pagó y aún no recibe), como en el dibujo.
- `MiLugarEnPago` (`lugar.ts`) suma `typeId` y lo que vio (`priceCents`, `classes`, `validityDays`) para «Seguir con el lugar 4» (N5), leído de la venta; y `Clase.comprar` (`clase.ts`, N1) con el día de vencimiento.

**R4 · El sondeo de Pago.** `siguienteEspera` cambia: con `confirmando`, cada 2 s los primeros 20 s, luego cada 5 s hasta `AVISO_TARDA_MS` (2 min), luego para y queda «Revisar otra vez»; con la pieza abierta, cada 15 s; con `por_pagar_*`, `no_paso` y `sin_abrir`, **además** una consulta al llegar el lugar a cero, otra cada 10 s durante la gracia (`ESPERA_LUGAR_MS`, 2 min), y otra al vencer la compra (`expires_at`), para que «Revisando tu lugar…», el cierre del lugar y «Esta compra se cerró» lleguen solos. Para eso la página recibe la hora de vencimiento de la compra (T11 la suma a `CompraParaAlumna` como `vence: Date` si no está).

**R5 · El `ventaId`.** T1 suma `useVentaId(eleccion)`: un `crypto.randomUUID()` que se conserva mientras la elección (typeId, classId, reformerId) sea la misma y se renueva al cambiarla. Lo usan N2, N3, N4 y N5. Prueba pura de la regla.

**R6 · Qué hace cada botón de Pago (T3).** «Intentar otra vez» (`no_paso`, `sin_abrir`): `reintentarCobroAccion(saleId)`; `{ abierta: true }` → recarga la página (carga completa, trae la pieza); `{ abierta: false }` → se queda en `sin_abrir`; `null` → recarga (la página dice cómo quedó). «Empezar otra vez» (`cerrada`): `empezarCompraAccion` con el mismo paquete, clase y reformer y un `ventaId` nuevo → `irACompra`. «Revisar otra vez»: `revisarCompraAccion`. «Regresar»: `salirDeCompra('/comprar?clase=…&lugar=…&paquete=…')` con lo de esta compra. `anulada`: la página lleva al recibo (`/cuenta/pagos/<saleId>`) con `redirect` del servidor.

**R7 · «Compraste» solo para lo comprado en línea** (T7b): la venta con canal `en_linea`, no `origin = 'venta'` (Caja también entrega con `venta`, `src/lib/dinero/entrega.ts:79`). Lo de recepción sigue como hoy.

**R8 · «Tus recibos» en Escríbenos** (T7b): una liga en «Quizá ya está aquí» del tema «Un pago o mi paquete», solo si tiene recibos (spec 3b §8). No es un tema nuevo.

**R9 · Aislar la escena en la CI, la Red y las fotos `zz`.** Red: `capturas-compra.alumna.ts` también en `gruposCI` como grupo solo (como `capturas-acceso`, `red-filas.cjs:43`). CI: la matriz de navegador suma un campo `env` que el paso exporta (`E2E_ESCENA_COMPRA=1` en el grupo «compra»), y los **dos** «resto» (celular y computadora) excluyen `compra-*.alumna.ts` y `capturas-compra.alumna.ts`. Fotos `zz` (§0, paso 3): `$env:E2E_ESCENA_COMPRA='1'; P fotos …`.

**R10 · Paradas resueltas.** T6: no hay TTF en `public/` (solo `young-serif-400.woff2`; Outfit llega por `next/font/google`). Las TTF de Young Serif y Outfit (licencia OFL) se bajan del repo `google/fonts` y se guardan en `src/lib/compra/fuentes/` con su licencia; las carga solo la ruta del PDF. T2: Elegir lugar no lee `?tomado=1`; T2 lo suma a `lugar-panel.tsx` (solo con el cobro encendido), con el texto que el usuario diga en la pregunta 7.

**R11 · La escena aguanta la hora de la Red.** La clase de la escena es **la primera de las 10:00 AM que viene** desde la hora de la corrida (como la escena de acceso), no «hoy 10:00». T0 deja en `scripts/e2e-datos-escena-compra.ts` una tabla exportada `ESCENA_COMPRA` con cada cuenta, su caso y su uso: **las cuentas de las fotos no las toca ninguna e2e**, y cada e2e que cambia datos usa la suya. Las fotos con reloj (O2, N5) se sacan con `page.clock` fijo (el reloj en 8:47 y en 1:48) para que no corran contra la hora (regla 5).

**R12 · Sin choques en una tanda.** Un archivo e2e por tarea: `compra-elige.alumna.ts` (T2), `compra-pago.alumna.ts` (T3), `compra-resultado.alumna.ts` (T4), `compra-recibos.alumna.ts` (T5, y el «Descargar» lo suma T6), `compra-avisos.alumna.ts` (T7b), `compra-entradas.alumna.ts` (T8). La escena la escribe solo T0 y los textos solo T1; si una tarea necesita otro dato o texto, lo pide a la sesión, que lo suma entre tandas. T2 suma a sus archivos `paquetes/elige.tsx`, `paquetes/planes-lista.tsx` (para reutilizarlos sin duplicar) y `reservar/lugar-panel.tsx` (R10); T8 los toca después, en la tanda 3.

**Menores.** `muestra_en_estudio` → `recargar` (la muestra no se ofrece en línea). `paquete_cambio` en N3, N4 y N5: lo mismo que en N2 (pregunta 6): en N3 el botón cambia su precio; en N4 y N5 va a Elige tu paquete con ese paquete marcado. Las ligas de los avisos (T7b) se comprueban contra la spec 3b §6.7 y, si dice otra, manda la spec. D1 tiene una excepción: la entrada «Pagos y recibos», «Tus recibos» y «Compraste» salen también con el cobro apagado si la alumna tiene recibos en línea (spec 3b §8); en la Red de hoy nadie tiene, así que no cambian fotos. T4 `pagada_con_reserva` en computadora: igual que `clase/[id]/hecha/page.tsx` (el horario detrás con `hidden lg:contents` y la ventana de `ReservaHecha`), con el renglón del recibo como `prop` nuevo de `ReservaHecha`.

**R13 · El PDF lo comparte el panel (acordado con la sesión «Compra del panel», 2026-12-20).** T6 deja el armado en `src/lib/compra/recibo-pdf.tsx` con esta firma, sin sesión ni base dentro (cada ruta carga sus datos y revisa su permiso): `export async function armarReciboPdf(d: { snapshot: ReciboSnapshot; vigenciaDias: number | null; devoluciones: ReciboSnapshot[]; reemplazaA: string | null }): Promise<Buffer>`. La ruta de la alumna (`GET /api/alumna/recibos/[venta]`) es de este plan; la del equipo (`GET /api/panel/recibos/[venta]`, `caja.ingresos`) es del plan del panel. Si la firma tiene que cambiar, se avisa a esa sesión antes. Este plan no toca `src/lib/compra/estado.ts` (el pago tardío de una compra cancelada lo coordina el panel cuando haya dibujo).

## Respuestas del usuario y aprobación (2026-12-20) · mandan sobre todo lo de arriba

**El usuario aprobó el plan el 2026-12-20**, con estas respuestas a §7:

1. **Lo que no tiene dibujo se aparta:** según el usuario, una sesión de Fable aparte lo está dibujando. No se programa en esta rama hasta que su dibujo esté aprobado (renglón con fecha y versión en su ELECCIONES). Se apartan: «Descargar» mientras arma el PDF y si falla (T5 Paso 4: el botón descarga sin estado propio de carga ni de error); el lugar apartado en la vista de semana y en Mis clases (T8 Paso 2); «Tus recibos» en Escríbenos y «Compraste» en Ver movimientos (T7b Paso 3 entero, y R7 y R8); «Comprar otra igual · $200» con una clase suelta (T8 Paso 3: con una clase suelta, N3 queda con solo «Ver paquetes»); la tarjeta «Comprar paquete» con lugar apartado (T8 Paso 4: sin lugar apartado sí va, está en `n-c-hor-1280`); el logo del correo y las ligas hacia Pago siguen al dibujo y a la plantilla vigente (no son pieza nueva). Si al programar aparece otra pieza sin dibujo, se aparta y se le dice al usuario en ese momento.
2. Sí: pieza de prueba del simulado dentro de Pago (T0 Paso 5 y T3 Paso 5).
3. Rechazo en los últimos 5,5 min: lo dibujado («No se abrió el pago» con «Intentar otra vez»; al vencer, «Esta compra se cerró»).
4. Correo del recibo con la plantilla vigente «El boleto», sin «¿Algo no cuadra?».
5. Sí: también «Reservaste» con la reserva al pagar.
6. `muchas_compras` con el texto de «muchos intentos» y «Escribir al estudio»; `algo_cambio` recarga sin texto; `paquete_cambio` pone el precio nuevo en tarjeta y botón, sin hoja.
7. Lugar tomado: el texto de la app, «Alguien tomó ese lugar. Elige otro.».
8. Volver del banco sin sesión: lo de hoy (Entrar la regresa a Pago), sin pantalla nueva.

## Cambios del 2026-12-20, en la ejecución (sesión 2) · mandan sobre lo de arriba

**R14 · Pago centrado en tableta y computadora** (decisión del usuario, `ELECCIONES-COMPRA.md`, «Respuesta a lo abierto (2026-12-20)»): de 600 a 1440, todos los estados de Pago con el criterio de «Pago listo» (etiqueta, título, renglón de apoyo, boleto, botones y ligas al centro de lado a lado; en computadora, al centro del área entre el menú y el riel «Tu compra»); celular igual. Con dibujo centrado: `r-pago-*` (versión `1797790293-4a3b`, `DIB\fuente\mas-3e-r.css`). Los demás, con el mismo criterio, y Fable los compara.

**R15 · El estado «Este pago sí se cobró» lo agrega esta rama** (el usuario lo confirmó en la sesión 2; cambia R13 solo en esto). Venta cancelada al empezar otra, con su pago cobrado y marcado de más (`excess`). Tarea **T12** (servidor y textos, dinero): el valor nuevo en `estado.ts`, su texto (parte r) y el estado «Cobrado de más» / «Te lo devolvemos.» de su renglón en Pagos y recibos. La marca `excess` de ese pago la escribe la rama del panel (`reservas-compra-panel` `a265222b`, sin subir); aquí solo se lee y se prueba con filas sembradas. T3 pinta `r-pago-*` y T5 el renglón.

## Decisiones del usuario en la sesión 3 (2026-12-20) · mandan sobre lo de arriba

**R16 · La firma del PDF suma tres campos opcionales** (cambia R13; se avisó a «Compra del panel, sesión 3» antes del commit): `emitido?: Date | null` (`receipt.issued_at`: «30 de noviembre de 2026, 9:12 AM»), `clases?: number | null` (`sale_line.classes` del primer renglón: «Paquete de 12 clases»; sin él, el nombre guardado) y `contacto?: { whatsapp: string | null; web: string | null }` (`loadStudioContact` y `SITE_HOST`: el pie). **El correo de la alumna no sale en el PDF** (el recibo no lo guarda; spec 3b §8, nunca datos de hoy).
**R17 · Cómo pagó, en una sola función de `compra-textos.ts`** para la pantalla y el PDF, con el patrón aprobado (ELECCIONES-COMPRA, renglón 152): «Efectivo», «Tarjeta terminada en 4242» (o «Tarjeta» sin últimos 4, terminal), «Transferencia». **Con más de una forma de pago en la venta, el renglón no sale** (en la pantalla ni en el PDF). `spei`, `traspaso`, `en_linea` y `pasarela` sin últimos 4: sin renglón.
**R18 · La ✕ de Pago** va a `/` si la compra tiene clase y a `/paquetes` si no (como está).
**R19 · Pago sin barra de abajo en celular** (manda el dibujo `o-pago-390` sobre lo que R2 decía de la barra).
**R20 · Asunto del correo con Ilimitado:** «Tu recibo de LÜMA». «Este recibo no es una factura» **no** va en el correo (sí en la pantalla y el PDF).
**R21 · «Reserva confirmada» siempre que la compra reserve la clase**, aunque se confirme a tiempo (cambia la regla de la spec §6.7 y G4 solo en esto): si se confirma en menos de 2 min y ella cerró la app, sabe que su clase quedó. «Tu pago quedó» sigue con su regla.
**R22 · Cómo pagó con varios pagos de la misma forma** (cambia R17 en esto): si todos los pagos son de la misma forma, sale esa forma («Efectivo», «Transferencia»); con tarjeta, «Tarjeta terminada en 4242» solo si todos son de la misma tarjeta, si no «Tarjeta». Con formas distintas, sin renglón.
**R23 · Todo aviso de la campana de la alumna sale también como aviso emergente** en el celular o la computadora (2026-12-20): `reserva_hecha`, `reserva_cambiada`, `meta`, `textos_cambiaron` y `regla_cambia` pasan a `app: true` (`src/lib/avisos/canales.ts`), sin correo. `textos_cambiaron` y `regla_cambia` entran sin entregar y salen por la entrega normal; valen los interruptores de la alumna y el permiso del aparato; un aviso viejo o de una reserva cancelada no sale tarde (`vigencia.ts`). La campana del panel del equipo no entra.

## Decisiones del usuario en la sesión 5 (2026-12-21) · mandan sobre lo de arriba

**R24 · Título de «Pago listo» con Ilimitado o una clase:** «Ya tienes tu plan ilimitado.» y «Ya tienes tu clase.», con la misma forma del título aprobado. «Tu pago sí pasó.» queda donde el dibujo lo trae (perdió el lugar) y donde no hay paquete en pie que nombrar.
**R25 · Compra vieja abierta desde un aviso:** si el paquete de esa compra ya se acabó o venció, la página lleva a su recibo (`/cuenta/pagos/<saleId>`), sin pantalla nueva.
**R26 · Pagó y el estudio canceló o movió su clase:** en «Pago listo», en el lugar del renglón de apoyo, «El estudio canceló esa clase.» o «Esa clase cambió de hora.».
**R27 · Salida en «Pagando…»:** a los 30 s vuelven «Regresar» y la ✕ (cambia la decisión 9 de DIBUJO-o en esto).
**R28 · «Sin internet.» a secas** donde no hay nada escrito; «Lo que escribiste sigue aquí.» solo con la pieza de la tarjeta a la vista.
**R29 · Para la 3b-2 (con Conekta), no en esta rama:** una consulta lenta (más de 10 s) mientras ella escribe su tarjeta y aún no toca «Pagar» no quita la pieza; se vuelve a preguntar por detrás.
**R30 · Textos de los avisos emergentes** (seguimiento de R23): meta «Tu siguiente meta: 25 clases.» (también la de la primera clase, que hoy llega sin cuerpo, con el número que siga); reserva cambiada «Ahora es el lun 23 nov · 6:00 PM con Cami, en el reformer 3.»; textos que cambiaron «Léelo en tu cuenta, en Tu salud. No tienes que hacer nada.»; regla de cancelar con fecha «Desde el 12 dic, hasta 24 horas antes de tu clase. Mientras, hasta 6 horas antes.» y sin cambio «Cancelar sin costo sigue igual.»; Políticas del panel «Les llega un aviso en su app.». Dos avisos seguidos («Reserva confirmada» con «Tu pago quedó» o «Te quedan pocas clases»): salen los dos.
**R31 · El reloj del lugar apartado junto a un título que ya dice «apartado»** (excepción a la respuesta 2 de ELECCIONES-COMPRA, solo en el horario): en computadora, en el aviso y en el renglón de la clase, solo el tiempo («Tu lugar está apartado · 6:12», «Tu lugar apartado · 6:12»); en celular, en la clase del horario, «Te quedan 6:12». El lector de pantalla lo sigue leyendo completo. En Elige tu paquete, Elegir lugar y Pago, «Apartado · te quedan 8:47».
**R32 · Renglón de N3 sin número de clases:** Ilimitado vencido «Tu plan ilimitado venció el 28 de noviembre.»; clase suelta vencida «Tu clase venció el 28 de noviembre.»; clase suelta ya tomada, sin renglón.
**R33 · Paquetes en computadora para quien nunca ha venido** abre con «Muestra» marcada (`n-c-paq-1280-nueva`), solo con el cobro en línea encendido.

## Decisiones del usuario tras la revisión de Fable (2026-12-21) · mandan sobre lo de arriba

**R34 · Los dos bloqueantes de dinero se arreglan en esta rama** (`empezar.ts`, `estado.ts`, `leer.ts`, del 3b-1): nunca se abre un segundo cobro ni se vence un pago que puede estar en el banco sin consultarlo antes.
**R35 · Mientras un pago anterior de la compra no tenga respuesta de la pasarela, «Confirmando»** (pantalla aprobada, sin «Pagar»), también con la venta abierta. Nunca «No se te cobró nada.» sin una consulta que lo diga.
**R36 · Dos textos:** `no_se_vende` al cambiar de reformer con su lugar apartado: «Este paquete ya no está a la venta. Elige otro.», donde van los otros errores; lugar «cedido» (el estudio lo movió para acomodar a otra alumna): «Tu lugar cambió: ahora es el Reformer 5.», en el renglón de «Tu lugar cambió». El de reformer fuera de uso no cambia.
**R37 · Aviso chico del horario en celular y tableta:** «Te quedan 6:12», como la clase (amplía R31).
**R38 · Dos textos más (2026-12-21):** en Pago, el lugar que el estudio cedió y ya no tuvo otro: «La clase se llenó. Puedes comprar tu paquete y elegir otra.»; en «Este pago sí se cobró.» con todo devuelto: «Ya tenías tu paquete con tu otra compra. Te devolvimos $2,100.». La lista de recibos se queda con «Te devolvimos $2,100.».
