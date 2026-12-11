# Plan · Sacar de uso un reformer (dibujo vuelta 2, aprobado el 2026-12-11)

**Aprobado por el usuario el 2026-12-11** (ELECCIONES-P3, «Plan del reformer»). El nombre va con nombre e inicial («Renata M.»). Las dudas 1, 2, 4 y 5 (cargando, Ilimitado, choques y singulares) esperan el dibujo de Fable: no se programan sus textos ni su estado. Rama `reservas-ajustes-c`, después de C5 y C7.

## 1. En corto
- **Qué cambia:** la hoja «¿Sacar de uso…?» dice antes de confirmar cuántas reservas pasan a otro reformer y cuántas se cancelan, con la lista de las que no caben. El servidor lo calcula con la misma función que usa la acción. Al confirmar, compara una marca de lo visto dentro de la transacción. Si es el único en uso, sale una ventana con «Entendido». «Deshacer» solo si nada se movió.
- **Migración:** NO (la siguiente sigue siendo la 0025).
- **Regreso de clases:** NO se toca. Los renglones 113-118 de `reformer-fuera.ts` (cancelar, `packageOf`, `addMovement` con `NOTA_SIN_LUGAR`, aviso `reservaSinLugar`) y `acomodarFila` quedan igual y en el mismo orden. Solo cambia de lugar el cálculo de `destino` (66-98).
- **`lib/booking` y la alumna:** de `reformer-fuera.ts` sale `planReformerFuera`, y `sacarReformerEnTx` gana la opción `revisar`, que puede deshacer todo antes de escribir. Las reservas van a los mismos lugares y salen los mismos avisos: la alumna no ve nada distinto. Hoy a `reformer-fuera.ts` solo lo importan `lib/equipo/reformers.ts` y `logica.ts` (solo un tipo).
- **Choques con otras ramas:** ninguno. Desde la base común, ni la 4c (y sus `a4c-*`), ni Alumnas, `reservas-2` o `reservas-ajustes` tocaron estos archivos.
- **Avisos a la alumna (comprobado en el código):** si pasa a otro reformer, `notices.lugarCambiado`, «Cambiamos tu lugar» (en la app, con correo de respaldo). Si se cancela, `notices.reservaSinLugar`, «El estudio canceló tu reserva» (app y correo siempre; `canales.ts:30,34`). El texto de hoy («se le avisa para que elija otro lugar») es falso: se cambia por el del dibujo.

## 2. Diferencias con el dibujo y dudas (con recomendación)
1. **Cargando la vista previa** (el dibujo no lo tiene). Se recomienda: al tocar el interruptor, este espera (`aria-busy`, como hoy al volver a usarlo) y la hoja se abre ya con los números. Si no se pudo leer, el error va bajo su renglón (`errores[r.id]`, como hoy).
2. **Ilimitado:** a esas alumnas no se les regresa la clase (el movimiento es 0; su aviso dice «Puedes reservar otra clase ese día»), así que «se le regresa la clase» sería falso si todas las canceladas son Ilimitado. Se recomienda: en ese caso, «Le avisamos.» o «Les avisamos.»; si no, el texto del dibujo. La vista previa trae `ilimitadas`.
3. **El nombre (decidido):** nombre e inicial, «Renata M.»; si aun así no cabe, se corta con «…» (`.sr-ls li span`).
4. **Choques sin dibujar** (solo está «Entró otra reserva. Ahora se cancelan 2.»). Primera frase: «Entró otra reserva.» / «Entraron N reservas.» / «Hay una reserva menos.» / «Hay N reservas menos.» / «Cambiaron los lugares.». Segunda: «Ahora se cancela 1.» / «Ahora se cancelan N.» / «Ahora todas caben en otro reformer.» / «Ya no tiene reservas por venir.». Mismos números, otro reformer o en uso: «Alguien cambió esto mientras lo veías.». Si después del choque no se cancela ninguna: estado a con el renglón de error.
5. **Singulares sin dibujar:** «La pasamos a otro reformer y le avisamos.»; «Listo. La reserva pasó a otro reformer.»; «Listo. La reserva se canceló.» / «Listo. Las N reservas se cancelaron.»; «1 reserva pasó a otro reformer y 2 se cancelaron.». Los dos números se ven siempre, aunque uno sea 0 (como el estado c).
6. **«Deshacer» y la lista de espera:** se ofrece cuando `movidas === 0 && canceladas === 0`, aunque se hayan movido ofertas de la lista de espera (no dicen número; al volver a usarlo, el reloj las vuelve a ofrecer; prueba del renglón 181 de `equipo-reformers.test.ts`).
7. **Tableta (768):** el dibujo pide ventana al centro sin asa y el renglón «Cerca del ventanal.». Hoy `Sheet` sube desde abajo hasta 1024 y `bajoTituloSoloPc` esconde ese renglón por debajo de 1024. **Va al paquete de piezas compartidas**, con el tope de 85 %. Mientras tanto, a 768 se ve como en celular. Con «Más grande» el dibujo mide 83 % como máximo.
8. **Doble envío:** el segundo recibe «Alguien más ya lo sacó de uso.» aunque fue la misma persona; la pantalla ya lo evita con la bandera `guardando`. Se deja así.
- La lista va sin letrero (vuelta 2); el `<ul>` lleva `aria-label="No cabe en su clase"`.

## 3. Tareas en orden (TDD: primero la prueba que falla)

### T1 · `src/lib/booking/reformer-fuera.ts`: un solo cálculo
```ts
export type DestinoReserva = { booking: BookingRow; clase: ClassRow; destino: { id: string; number: number } | null };
export type PlanReformerFuera = { ids: string[]; porId: Map<string, ClassRow>; reservas: DestinoReserva[] };
/** A dónde iría cada reserva, sin escribir. Con `bloquear`, `for no key update` (lo usa sacarReformerEnTx tras sus candados). */
export async function planReformerFuera(db: DbOrTx, reformerId: string, now: Date, opts?: { bloquear?: boolean }): Promise<PlanReformerFuera>;
export async function sacarReformerEnTx(tx: Tx, actor: StudioActor, reformerId: string, now: Date,
  opts?: { revisar?: (plan: PlanReformerFuera) => Promise<void> }): Promise<ReformerFuera>;
```
Orden: candados → `planReformerFuera(tx, …, { bloquear: true })` → `revisar(plan)` → lo de hoy desde el renglón 100.
- Prueba (`tests/equipo-reformers.test.ts`, «la vista previa dice lo mismo que hace»). Casos: clase llena; oferta en pie que cede su lugar; oferta vencida; clase que empieza a esa hora; la misma alumna en dos clases llenas. En cada uno, el plan predice qué pasa y `sacarDeUso` hace exactamente eso. Las pruebas que ya hay siguen en verde sin cambiarlas.

### T2 · `src/lib/ajustes/marca.ts`
`constructor(readonly actual: unknown, mensaje: string = MIENTRAS_LO_VEIAS)`. Quien ya la usa no cambia nada.

### T3 · `src/lib/equipo/reformers.ts`: vista previa, marca de lo visto y nombres filtrados
```ts
export const YA_LO_SACARON = 'Alguien más ya lo sacó de uso.';
export type FilaNoCabe = { bookingId: string; cuando: string; alumna: string | null };
export type PreviaSacar =
  | { estado: 'fuera' } | { estado: 'unico' }
  | { estado: 'lista'; reservas: number; pasan: number; cancelan: number; ilimitadas: number;
      lugares: number; noCaben: FilaNoCabe[]; visto: string };
export async function previaSacar(db: DbOrTx, e: Equipo, reformerId: string, now: Date): Promise<PreviaSacar>;
export async function sacarDeUso(db: Db, e: Equipo, input: { reformerId: string; visto: string }, now: Date): Promise<ReformerFuera & { marca: string }>;
```
- La marca: las reservas que pasan cuentan solo por número; las que se cancelan, por reserva y por la hora de su clase (es lo que se vio en la lista). No lleva nombres.
- `cuando`: «Hoy · 7:00 PM» o «Sáb 12 dic · 9:00 AM», ordenadas por hora.
- Nombres: el `select` de `student` solo se hace si el equipo tiene `alumnas.ver`; si no, `alumna: null` y el nombre nunca sale de la base.
- `sacarDeUso`: candado → si ya está fuera, choque con `YA_LO_SACARON` → si es el único, choque con `ULTIMO_EN_USO` → `sacarReformerEnTx(…, { revisar })`. Si la marca cambió, `revisar` lanza el choque con la vista y la vista previa de ahora, y se deshace todo.
- Pruebas: a, b, bs (sin el nombre en el JSON), bm, c, d (también si sacaron los demás entre medias), h (nada escrito: saldo, avisos y bitácora intactos), h2, «un cambio que no se vio no choca», y la red de mensajes.

### T4 · `src/app/panel/ajustes/actions.ts`
`previaSacarAction({ reformerId })` (`runEquipoRead`) y `sacarDeUsoAction({ reformerId, visto })`. Pruebas: sin `visto`, `BAD`; el choque llega con `conflict` y `actual: {vista, previa}`; Recepción, `BLOQUEADO`.

### T5 · `tests/pg/panel-ajustes.pg.test.ts` (Postgres de verdad)
Los casos 2 y 7 cambian de sentido: si una reserva entra antes de confirmar, sacar choca y, con el `visto` nuevo, termina. La regla de que nadie queda en un reformer fuera de uso se sigue revisando igual.

### T6 · `src/app/panel/ajustes/reformers/logica.ts` (puro)
`estadoHojaSacar`, `textoDelCambio` (duda 4), `textoListoFuera` (ga, gb, gc), `sePuedeDeshacer`. Salen `apoyoAlSacar` y `errorAlSacar`. Pruebas con cada texto exacto.

### T7 · La pantalla: `hojas-reformer.tsx`, `vista-reformers.tsx` y `lista-no-cabe.tsx` (nueva, local)
Sin tocar kit, ui, shell ni globals. `HojaD33` con `NumerosGrandes`, `ListaNoCabe` y `Pie`. d: título, renglón bajo el título también en celular y «Entendido». h2: el error y «Entendido». `useGuardar` gana `traducirChoque`. Cuando sale bien: `avisarListo`, con «Deshacer» solo si `sePuedeDeshacer`. e: «Guardando…»; f: `NO_SE_GUARDO` en lugar del renglón de apoyo.

### T8 · Navegador y capturas
`ajustes-reformers.spec.ts` (a o c, f, e, «No, dejarlo en uso»); `ajustes-reformers.flujo.ts` (b → gb; c → gc → Deshacer; h2 con dos páginas; d; h con una segunda página de Recepción, o solo en Vitest si resulta frágil). Para bs, un puesto con `horario.editar` y sin `alumnas.ver` bajo `CAPTURAS_AJUSTES`. Capturas `sacar-{a,b,bm,bs,c,d,e,f,h,h2,ga,gb,gc}` a 390 × 844, 768, 1024 (con «Más grande») y 1280, junto a `vuelta2.html`.

### Estado → texto del dibujo → prueba
| Estado | Texto | Prueba |
|---|---|---|
| a | «3 reservas por venir» · «4 lugares por clase» · «Las pasamos a otro reformer y les avisamos.» · «Sí, sacarlo de uso» / «No, dejarlo en uso» | T3, T6, spec |
| b | «2 pasan a otro reformer» · «1 se cancela» · «Hoy · 7:00 PM — Renata M.» · «Le avisamos y se le regresa la clase.» · «Sí, sacarlo y cancelar 1» | T3, T6, flujo, captura |
| bm | «4 pasan…» · «5 se cancelan» · 2 renglones + «y 3 más» · «Les avisamos y se les regresa la clase.» · «Sí, sacarlo y cancelar 5» | T3, T6, captura |
| bs | como b, el renglón sin nombre | T3, T6, captura |
| c | «0 reservas por venir» · «4 lugares por clase» · «Lo vuelves a poner cuando quieras.» | T3, T6, flujo |
| d | «El reformer 4 es el único en uso» · «Pon otro en uso primero.» · «Entendido» | T3, T6, flujo |
| e | como b, con «Guardando…» | spec, captura |
| f | como b + «No se pudo guardar. Revisa tu internet y vuelve a intentar.» | spec |
| h | «1 pasa…» · «2 se cancelan» · «Entró otra reserva. Ahora se cancelan 2.» · «Sí, sacarlo y cancelar 2» | T3, T6, flujo |
| h2 | «Alguien más ya lo sacó de uso.» · «Entendido» | T3, flujo |
| ga | «Listo. Las 3 reservas pasaron a otro reformer.» | T6, flujo |
| gb | «Listo. 2 reservas pasaron a otro reformer y 1 se canceló.» | T6, flujo |
| gc | «Listo. El reformer 4 quedó guardado.» + «Deshacer» | T6, flujo |

## 4. Lo que no entra
- `components/kit/sheet.tsx`: ventana al centro en tableta, tope de 85 %, la ✕, la regla de «Más grande» (paquete de piezas compartidas).
- Cómo se mueven o se cancelan las reservas, los avisos a la alumna y el regreso de la clase.
- Decir algo de las ofertas de la lista de espera (se siguen moviendo sin aviso, G18). Avisar a las coaches.
