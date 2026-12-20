# Traer a las alumnas de Acuity (mínimo): plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un importador que trae de Acuity a las alumnas con sus paquetes vigentes (clases restantes y vencimiento) y sus reservas desde el corte. Corre en seco con un informe antes de escribir nada, escribe todo en una sola transacción y cuadra cada clase.

**Architecture:** Cinco archivos en un formato propio (sección 4.1 de la spec) → una función pura `armarPlan(datos, foto, opciones)` → `plan` con su `plan_hash`. El seco solo lee y escribe el informe. `aplicar` vuelve a armar el plan dentro de la transacción y se niega si el hash cambió. Da los paquetes con `darPaqueteTx` y las reservas con `insertBooking` (`avisar: false`), cuadra y confirma. Cuatro tablas de agregar guardan el rastro.

**Tech Stack:** Next.js 16 / TypeScript, Drizzle sobre Postgres, zod 4, vitest con PGlite (`createTestDb`) y `test:pg` con `embedded-postgres`, `tsx` para los scripts.

**Spec:** `docs/superpowers/specs/2026-12-19-acuity-minimo-design.md`, con su **§16 (correcciones de la revisión)**, que manda. **Antes de cada tarea, lee el «Apéndice R» al final de este plan: manda sobre la tarea donde no coincida.** Este plan no repite sus porqués. Las marcas **[ABIERTO-n]** y **[PREGUNTA-n]** son las de la spec.

---

## Cómo se ejecuta

- **Abrir con: Opus, esfuerzo high** (migración y saldos; tabla «Modelos y esfuerzo» de `CLAUDE.md`). Antes de nada, la sesión dice con qué modelo y esfuerzo corre; si no coincide, se detiene.
- **Empieza con el plan aprobado por el usuario**: un renglón con fecha en `research/revisiones/acuity-estado.md`. No hace falta el export real para las tareas 1 a 10 y 12; la 11b y la 14 lo esperan.
- **Worktree `W` = `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acuity`**, rama `reservas-acuity`, que sale de `reservas-3a` (ramas apiladas, regla 4 de la ruta del 3). Al empezar, `git -C W merge reservas-3a` si el 3a avanzó. El worktree no tiene dependencias: `P install --frozen-lockfile` una vez.
- `P` = `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm --dir C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-acuity`. Rutas absolutas, sin `cd`.
- **Pruebas por tarea:** `P test tests/<archivo>`; `P exec tsc --noEmit -p .`; `P lint`. Con Postgres real: `P test:pg tests/pg/<archivo>` (en fila con cualquier otra corrida pesada; con menos de 6 GB libres, se espera). **No toca pantallas: no corre navegador ni Red.**
- Prueba que falla primero, luego el código, luego la prueba en verde (superpowers:test-driven-development).
- **Commits** en español, con el prefijo «Acuity:» y la tarea al final, entre paréntesis: «Acuity: … (T4)». **Ninguno lleva `Co-Authored-By` ni la palabra «claude»**. Antes de subir: `git -C W log --format=%B reservas-3a..HEAD | grep -ci claude` da 0.
- **Modelos:** cada tarea, Opus high. Cada tarea lleva revisión aparte, Opus high, contra la spec y este plan. La T13 (casos para romper) es **Fable xhigh en agente aparte** (migración). Leer registros largos de la CI: Haiku low. **Todo agente se lanza con `model` y esfuerzo explícitos**, y el estado anota el turno, el modelo y el esfuerzo de cada uno.
- **Hasta 3 agentes de código a la vez.** En fila: la migración (T2), los archivos que tocan dos tareas y Postgres real.
- **Datos reales:** nunca en el repo (`luma-reservas` es público). Viven en `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\<fecha>\`. Las pruebas usan nombres y correos inventados (`@ejemplo.mx`).
- **Producción:** ningún agente se conecta. El seco y la corrida real contra producción los corre el usuario (sección 13 de la spec). La T14 (ensayo) usa una copia que saca el usuario.
- **Pruebas y uniones** (las de `CLAUDE.md` y la ruta del 3). Toca base de datos y saldos: antes de unir espera la CI de su rama. La Red no se lee (regla 6 de la ruta: lote de servidor). Se une por lote, con su rama de unión: al cerrar, «Lista, espera el lote …». La migración entra **después** de la del 3a y la del 3b-1 (regla 9 de la ruta); la que se une segunda regenera la suya (T2, paso 6).
- **Estado:** `C:\Users\OMARCHI\Documents\Developer\luma\research\revisiones\acuity-estado.md`.

### Convenciones del código

- Días en `AAAA-MM-DD` de Cancún. Horas con `studioInstant(fecha, 'HH:mm')`, `studioDate` y `studioTime` (`src/lib/booking/time.ts`). Diferencia de días: `daysBetween`.
- Errores del importador: `class ErrorAcuity extends Error` con `lista: string[]` (`src/lib/acuity/errores.ts`), para enseñar todos juntos. Los scripts imprimen `lista.join('\n')` y salen con código 1. **No es `UserFacingError`**: nadie de la app lo ve.
- Los textos del informe son para el usuario y las dueñas: español llano, sin palabras técnicas.
- Ninguna función nueva escribe `audit_log` ni `student_notification` (spec §9 y §10.2).

## Archivos

| Archivo | Qué hace | Tarea |
|---|---|---|
| `src/lib/acuity/csv.ts` | Leer y escribir CSV (RFC 4180: comillas, comas y saltos dentro de comillas, BOM) | T1 |
| `src/lib/acuity/errores.ts` | `ErrorAcuity` | T1 |
| `src/lib/acuity/formato.ts` | Esquemas zod de los cinco archivos; `leerDatos(carpeta)` | T1 |
| `src/lib/acuity/rutas.ts` | `assertFueraDelRepo(ruta)` | T1 |
| `src/db/schema/acuity.ts`, `src/db/schema/index.ts` | Las cuatro tablas | T2 |
| `drizzle/<NNNN>_acuity-importacion.sql` | Su migración | T2 |
| `src/lib/booking/invariantes.ts` | Los invariantes 1 a 8, movidos de `tests/helpers/invariantes-reservas.ts` | T3 |
| `tests/helpers/invariantes-reservas.ts` | Queda como reexportación | T3 |
| `src/lib/acuity/cuentas.ts` | Juntar cuentas (regla 1 a 4) | T4 |
| `src/lib/acuity/paquetes.ts` | Qué paquete se trae y su cuenta | T5 |
| `src/lib/acuity/comparar.ts` | Diferencias entre dos exports | T6 |
| `src/lib/acuity/foto.ts` | Leer de la base lo que pide el plan (solo lectura) | T7 |
| `src/lib/acuity/plan.ts` | `armarPlan`, las reservas que entran y las que no, `hashDelPlan` | T7 |
| `src/lib/acuity/informe.ts` | Los archivos del informe | T8 |
| `src/lib/acuity/aplicar.ts` | La corrida real | T9 |
| `src/lib/acuity/cuadre.ts` | El cuadre | T9 |
| `scripts/acuity-seco.ts`, `acuity-aplicar.ts`, `acuity-cuadre.ts`, `acuity-comparar.ts` | Los comandos | T10 |
| `src/lib/acuity/desde-api.ts`, `scripts/acuity-sacar.ts` | Camino A | T11a |
| `src/lib/acuity/desde-csv.ts`, `scripts/acuity-normalizar.ts` | Camino B (espera al archivo real) | T11b |
| `docs/acuity-dia-del-cambio.md` | La guía del día del cambio, paso a paso | T12 |
| `package.json` | `acuity:sacar`, `acuity:normalizar`, `acuity:seco`, `acuity:aplicar`, `acuity:cuadre` y `acuity:comparar` | T10, T11 |

Pruebas: `tests/acuity-csv.test.ts`, `tests/acuity-formato.test.ts`, `tests/acuity-cuentas.test.ts`, `tests/acuity-paquetes.test.ts`, `tests/acuity-comparar.test.ts`, `tests/acuity-plan.test.ts`, `tests/acuity-informe.test.ts`, `tests/acuity-aplicar.test.ts` (PGlite), `tests/pg/acuity-aplicar.pg.test.ts` (Postgres real: candados y carrera) y `tests/acuity-desde-api.test.ts`. Ayudas: `tests/helpers/acuity.ts`.

## Nombres compartidos (el contrato entre tareas)

```ts
// src/lib/acuity/formato.ts
export type Clienta = { correo: string; nombre: string; apellido: string; telefono: string; fila: number };
export type PaqueteAcuity = {
  codigo: string; correo: string; nombreDeQuien: string; producto: string;
  restantes: number | 'ilimitado'; venceEl: string | null; compradoEl: string | null; tipos: string[]; fila: number;
};
export type ReservaAcuity = {
  idAcuity: string; correo: string; nombre: string; apellido: string; telefono: string;
  fecha: string; hora: string; // de `inicio`, hora de Cancún
  tipo: string; coach: string; codigo: string; pagada: boolean; pagadoEnLineaCents: number;
  reservadaEl: string; cancelada: boolean; fila: number;
};
export type MapaPaquete = { producto: string; tipoLuma: string | 'no_se_trae'; nombreEnLuma: string; motivo: string };
export type Decision =
  | { caso: 'correo'; clave: string; correo: string }         // clave: "nombre apellido|telefono" de Acuity
  | { caso: 'par'; clave: string; decision: 'juntar' | 'separadas'; queda: string | null } // clave: "correoA|correoB" en orden
  | { caso: 'hora'; weekday: number; de: string; a: string }   // 0 = lunes
  | { caso: 'cuenta_existente'; correo: string; decision: 'usar' | 'no_traer' };
export type DatosAcuity = {
  clientas: Clienta[]; paquetes: PaqueteAcuity[]; reservas: ReservaAcuity[];
  mapa: MapaPaquete[]; decisiones: Decision[];
};
export async function leerDatos(carpeta: string): Promise<DatosAcuity>; // lanza ErrorAcuity con todo junto

// src/lib/acuity/cuentas.ts
export const limpiarCorreo: (s: string) => string;      // trim + minúsculas; '' si vacío
export const gmailCanonico: (correo: string) => string; // sin puntos ni +algo en gmail.com/googlemail.com
export const nombreCanonico: (nombre: string, apellido: string) => string; // sin acentos, minúsculas, un espacio
export type AlumnaPlan = {
  correo: string; nombre: string; apellido: string; telefono: string | null; // telefono = normalizePhone(...).display
  existente: { id: string; active: boolean } | null;
  avisos: string[];
};
export type Par = { a: string; b: string; por: ('telefono' | 'nombre' | 'gmail')[] };
export type Pendiente = { tipo: 'sin_correo' | 'par' | 'cuenta_desactivada' | 'producto_sin_mapa'; clave: string; detalle: string };
export function juntarCuentas(
  datos: DatosAcuity,
  conAlgo: ReadonlySet<string>,                 // correos limpios con algo que traer (T5)
  existentes: ReadonlyMap<string, { id: string; active: boolean }>, // por correo limpio
): { alumnas: Map<string, AlumnaPlan>; pares: Par[]; pendientes: Pendiente[]; alias: Map<string, string> }; // alias: correo de Acuity → correo que queda

// src/lib/acuity/paquetes.ts
export const ACUITY_DESCUENTA_AL_RESERVAR = true; // [ABIERTO-4]; la T5 prueba los dos valores
export type TipoLuma = { id: string; key: string; name: string; classes: number | null; validityDays: number; isTrial: boolean };
export type PaquetePlan = {
  codigo: string; correo: string; tipo: TipoLuma; nombre: string;
  restantes: number | null;  // R; null = Ilimitado
  reservasDesdeCorte: number; // N
  clases: number | null;      // R + N (o R), null en Ilimitado
  startsOn: string; expiresOn: string; validityDays: number;
  venceAcuity: string | null; producto: string; avisos: string[];
};
export type PaqueteFuera = { codigo: string; correo: string; producto: string; restantes: string; motivo: string };
export function planearPaquetes(
  datos: DatosAcuity, alias: Map<string, string>, tipos: TipoLuma[], corte: string,
): { paquetes: PaquetePlan[]; fuera: PaqueteFuera[]; pendientes: Pendiente[]; conAlgo: Set<string> };

// src/lib/acuity/foto.ts
export type ClaseFoto = { key: string; classId: string | null; fecha: string; hora: string; startsAt: string; // ISO
  coach: string; programada: boolean; libres: number };
export type FotoBase = {
  ahora: string;          // ISO
  clasesHasta: string | null;
  tipos: TipoLuma[];
  reglas: BookingRules;
  existentes: Map<string, { id: string; active: boolean }>;
  clases: Map<string, ClaseFoto>; // key = startsAt ISO
  ocupadas: Map<string, Set<string>>; // correo limpio → keys de clases donde ya tiene lugar en LÜMA
  usadasDia: Map<string, Record<string, number>>; // correo → usedThatDay por fecha, para el Ilimitado
};
export async function fotoDeLaBase(db: DbOrTx, correos: string[], corte: string, hasta: string, now: Date): Promise<FotoBase>;

// src/lib/acuity/plan.ts
export type MotivoFuera = 'sin_clase' | 'llena' | 'regla_del_paquete' | 'ya_tiene_lugar' | 'ya_paso' | 'sin_pago' | 'codigo_ajeno';
export type ReservaPlan = {
  idAcuity: string; correo: string; codigo: string | null; // el paquete del plan; null si no entra por sin_pago
  claseKey: string; fecha: string; hora: string; horaLuma: string;
  entra: boolean; motivo: MotivoFuera | null; cercanas: string[]; avisos: string[];
};
export type Plan = {
  corte: string; exportHora: string | null;
  alumnas: AlumnaPlan[]; paquetes: PaquetePlan[]; reservas: ReservaPlan[];
  fuera: PaqueteFuera[]; pares: Par[]; pendientes: Pendiente[];
  clasesQueFaltan: { desde: string; hasta: string } | null;
  conteos: Record<string, number>;
  hash: string;
};
export function armarPlan(datos: DatosAcuity, foto: FotoBase, opciones: { corte: string; exportHora: string | null }): Plan;
export function hashDelPlan(p: Omit<Plan, 'hash'>): string; // sha256 hex de JSON canónico (llaves en orden) de alumnas, paquetes y reservas, sin avisos ni cercanas

// src/lib/acuity/aplicar.ts
export type ResultadoAplicar = { runId: string; creadas: number; existentes: number; paquetes: number; entraron: number; noEntraron: number };
export async function aplicarPlan(db: Db, datos: DatosAcuity, opciones: { corte: string; exportHora: string | null; planHash: string; planSeco: Plan }, now: Date): Promise<ResultadoAplicar>; // planSeco: el de plan.json, para decir qué cambió

// src/lib/acuity/cuadre.ts
export async function cuadrar(db: DbOrTx, runId: string): Promise<string[]>; // vacío = cuadra
```

Las llaves de `ClaseFoto.key` y `ReservaPlan.claseKey` son el `toISOString()` del inicio (`studioInstant(fecha, horaLuma)`). Una reserva sin paquete por `sin_pago` lleva `codigo = null`. La suelta que nace de una reserva pagada en línea (spec §7.3) lleva el código sintético `suelta:<idAcuity>` en `PaquetePlan.codigo` y en `acuity_import_package.code`.

## Tareas, dependencias y tandas

| Tanda | Tareas a la vez | Espera a |
|---|---|---|
| 1 | T1 · T2 · T3 | plan aprobado |
| 2 | T4 · T5 · T6 | T1 |
| 3 | T7 | T4, T5 (y T3 para su prueba con invariantes) |
| 4 | T8 · T9 | T7 (T9 también T2 y T3) |
| 5 | T10 · T11a · T12 | T8, T9 |
| 6 | T13 (Fable xhigh, casos) | T10 |
| 7 | T11b · T14 (ensayo) | export real y copia de producción |
| — | F1 cierre | T13 resuelta; T14 si ya hay export |

En fila: T2 con cualquier otra migración; T9 y T13 con Postgres real.

## Decisiones del plan

1. **El plan es puro y se arma dos veces.** El seco lo arma con una foto en lectura; `aplicar` lo vuelve a armar con la foto leída **dentro de la transacción, ya con los candados**. Si el `hash` no es el aprobado, no escribe. Así lo revisado es lo escrito (spec §10.2).
2. **Las clases que todavía no existen** salen, en la foto, de `horasPara(desde, hasta)`: clases virtuales `programada` con todos los reformers en uso libres y `classId = null`. En `aplicar` se crean antes de volver a tomar la foto (spec §7.5).
3. **El reformer no entra en el hash**: lo elige `reformerForStudent` al aplicar, como cuando reserva el equipo.
4. **La muestra:** un producto mapeado a `muestra` pasa por `darPaqueteTx`, que revisa la muestra por cuenta y por celular. Para que no truene a media corrida, el plan lo revisa antes (`muestraTomadaTx` y el celular, en la foto) y lo deja como `regla_del_paquete` en `fuera`, con el motivo «ya tomó su clase muestra».
5. **La lógica de invariantes pasa a `src/lib`** (T3) para que el cuadre la use sin importar de `tests/`. Es un movimiento sin cambio de lógica; la prueba del archivo viejo sigue pasando por la reexportación.
6. **Sin `audit_log` ni avisos.** La prueba de T9 cuenta las filas de `audit_log` y `student_notification` antes y después.

## Las tareas

### Tarea T1: CSV, formato y rutas

**Files:**
- Create: `src/lib/acuity/csv.ts`, `src/lib/acuity/errores.ts`, `src/lib/acuity/formato.ts`, `src/lib/acuity/rutas.ts`, `tests/helpers/acuity.ts`
- Test: `tests/acuity-csv.test.ts`, `tests/acuity-formato.test.ts`

- [ ] **Paso 1: las pruebas del CSV** (`tests/acuity-csv.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { escribirCsv, leerCsv } from '@/lib/acuity/csv';

describe('leerCsv', () => {
  it('lee comillas, comas y saltos dentro de comillas, y quita el BOM', () => {
    const txt = '\uFEFFcorreo,nombre\r\n"ana@ejemplo.mx","Ana, la de ""Cancún""\nsegunda"\r\nbea@ejemplo.mx,Bea\n';
    expect(leerCsv(txt)).toEqual({
      encabezado: ['correo', 'nombre'],
      filas: [
        { fila: 2, valores: { correo: 'ana@ejemplo.mx', nombre: 'Ana, la de "Cancún"\nsegunda' } },
        { fila: 3, valores: { correo: 'bea@ejemplo.mx', nombre: 'Bea' } },
      ],
    });
  });
  it('rechaza una fila con más o menos columnas que el encabezado', () => {
    expect(() => leerCsv('a,b\n1\n')).toThrow('renglón 2: trae 1 columnas y el encabezado 2');
  });
  it('escribirCsv y leerCsv son inversos', () => {
    const filas = [{ a: 'x,y', b: 'con "comillas"' }, { a: '', b: 'línea\nnueva' }];
    const txt = escribirCsv(['a', 'b'], filas);
    expect(leerCsv(txt).filas.map((f) => f.valores)).toEqual(filas);
  });
});
```

- [ ] **Paso 2: correr y ver que falla.** `P test tests/acuity-csv.test.ts` → FAIL (no existe el módulo).

- [ ] **Paso 3: `csv.ts`**

```ts
/** CSV de RFC 4180: coma, comillas dobles, "" dentro de comillas, saltos \n o \r\n. Quita el BOM. */
export type CsvLeido = { encabezado: string[]; filas: { fila: number; valores: Record<string, string> }[] };

export function leerCsv(texto: string): CsvLeido {
  const t = texto.replace(/^\uFEFF/, '');
  const renglones: string[][] = [];
  let campo = '';
  let renglon: string[] = [];
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { renglon.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      renglon.push(campo); renglones.push(renglon); renglon = []; campo = '';
    } else campo += c;
  }
  if (comillas) throw new Error('El archivo termina con unas comillas sin cerrar.');
  if (campo !== '' || renglon.length > 0) { renglon.push(campo); renglones.push(renglon); }
  const [encabezado = [], ...resto] = renglones.filter((r) => !(r.length === 1 && r[0] === ''));
  const filas = resto.map((r, i) => {
    if (r.length !== encabezado.length) throw new Error(`renglón ${i + 2}: trae ${r.length} columnas y el encabezado ${encabezado.length}`);
    return { fila: i + 2, valores: Object.fromEntries(encabezado.map((h, j) => [h.trim(), r[j]])) };
  });
  return { encabezado: encabezado.map((h) => h.trim()), filas };
}

const celda = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
export function escribirCsv(encabezado: string[], filas: Record<string, string>[]): string {
  return [encabezado.map(celda).join(','), ...filas.map((f) => encabezado.map((h) => celda(f[h] ?? '')).join(','))].join('\n') + '\n';
}
```

Nota: el renglón de un campo con salto dentro cuenta como un solo renglón del archivo en `fila`; el mensaje dice «renglón» por el orden de registros, no por la línea física. Si el usuario necesita ubicarlo en Excel, basta.

- [ ] **Paso 4: correr; PASS.**

- [ ] **Paso 5: las pruebas del formato** (`tests/acuity-formato.test.ts`). Usan `escribirDatos(carpeta, parcial)` de `tests/helpers/acuity.ts`, que escribe los cinco archivos en `os.tmpdir()` con valores por omisión válidos (una clienta `ana@ejemplo.mx`, un paquete `P-1` de `8 clases` con 5 restantes que vence el 2027-01-31, una reserva `A-1` el 2027-01-04 a las 08:00 con `P-1`, el mapa `8 clases → 8` y sin decisiones). Casos:

  1. Lo de omisión se lee y da los tipos de `DatosAcuity` (fechas, `restantes` número, `pagada` booleano, `pagadoEnLineaCents` entero).
  2. `restantes = ilimitado` da `'ilimitado'`.
  3. Junta **todos** los errores. Dos errores en archivos distintos (una fecha `2027-02-30` en `paquetes.csv`, un `inicio` sin hora en `reservas.csv`) dan un solo `ErrorAcuity` con las dos frases: `paquetes.csv, renglón 2: «vence_el» no es un día (2027-02-30)` y `reservas.csv, renglón 2: «inicio» debe ser AAAA-MM-DD HH:mm (2027-01-04)`.
  4. Una columna de menos o de más da `clientas.csv: faltan las columnas telefono` / `sobran las columnas edad`.
  5. Un `codigo` repetido da `paquetes.csv: el código P-1 está en los renglones 2 y 3`, y lo mismo con `id_acuity`.
  6. `pagada = tal vez` da `«pagada» debe ser si o no`.
  7. Un `tipo_luma` que no es `no_se_trae` y viene vacío da error. **No** se valida aquí contra los tipos de la base: eso va en T5 (`producto_sin_mapa`).
  8. `decisiones.csv`: `caso=hora` con `clave=lunes 07:00` y `dato=08:00` da `{ caso: 'hora', weekday: 0, de: '07:00', a: '08:00' }`; un día que no existe da error. `caso=par` ordena la clave (`b|a` → `a|b`).

- [ ] **Paso 6: correr; FAIL.**

- [ ] **Paso 7: `errores.ts`, `formato.ts` y `rutas.ts`.**
  - `ErrorAcuity(lista: string[])`, con `message = lista.join('\n')`.
  - En `formato.ts`, un esquema zod por archivo, con `encabezado` exacto. Las columnas y los formatos son los de la spec §4.1. Los días con `isRealDate`. La hora con `/^([01]\d|2[0-3]):[0-5]\d$/`. Los días de la semana en español, sin acentos ni mayúsculas, como `lunes`…`domingo` → 0…6. `leerDatos` lee los cinco archivos con `fs.promises.readFile(…, 'utf8')`, junta los errores de todos y lanza uno.
  - `rutas.ts`: `assertFueraDelRepo(ruta)` resuelve la ruta (`path.resolve`) y lanza `ErrorAcuity` si está dentro de `path.resolve(__dirname, '../../..')` (la raíz del repo), con `Los datos de las alumnas no van dentro del repo: usa luma\respaldos\acuity\<fecha>.` Prueba: una ruta dentro y una en `os.tmpdir()`.

- [ ] **Paso 8: correr las dos pruebas, `tsc` y `lint`; PASS.**

- [ ] **Paso 9: commit.** `git -C W add src/lib/acuity tests/acuity-csv.test.ts tests/acuity-formato.test.ts tests/helpers/acuity.ts` y `git -C W commit -m "Acuity: el formato propio, su lector y que los datos no entren al repo (T1)"`.

### Tarea T2: las tablas de la importación y su migración

**Files:**
- Create: `src/db/schema/acuity.ts`
- Modify: `src/db/schema/index.ts` (exportar `./acuity`)
- Create (generado): `drizzle/<NNNN>_acuity-importacion.sql`, su `snapshot` y su renglón del diario
- Test: `tests/acuity-esquema.test.ts`

- [ ] **Paso 1: la prueba** (PGlite, `createTestDb`):
  1. Las cuatro tablas existen.
  2. `acuity_import_package.code` y `package_id` son únicos; `acuity_import_booking.acuity_id` es único; `acuity_import_run.plan_hash` es único (insertar dos veces da violación única, con `isUniqueViolation`).
  3. CHECK de `outcome`: `entro` exige `booking_id` no nulo y `reason` nulo; `no_entro` exige `booking_id` nulo y `reason` en la lista de `MotivoFuera`.
  4. Un `delete` o un `update` en cualquiera de las cuatro da `Lo importado de Acuity no se edita ni se borra`.

- [ ] **Paso 2: correr; FAIL.**

- [ ] **Paso 3: el esquema.**

```ts
import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { booking, student, studentPackage } from './booking';

const ts = (name: string) => timestamp(name, { withTimezone: true });
export const ACUITY_MOTIVOS = ['sin_clase', 'llena', 'regla_del_paquete', 'ya_tiene_lugar', 'ya_paso', 'sin_pago', 'codigo_ajeno'] as const;

/** Una corrida aplicada de la importación de Acuity (spec del 3g mínimo, §9). Solo de agregar. */
export const acuityImportRun = pgTable('acuity_import_run', {
  id: uuid('id').primaryKey().defaultRandom(),
  planHash: text('plan_hash').notNull().unique(),
  corte: date('corte').notNull(),
  exportAt: ts('export_at'),
  appliedAt: ts('applied_at').notNull(),
  conteos: jsonb('conteos').$type<Record<string, number>>().notNull(),
});

export const acuityImportStudent = pgTable(
  'acuity_import_student',
  {
    runId: uuid('run_id').notNull().references(() => acuityImportRun.id, { onDelete: 'restrict' }),
    studentId: text('student_id').notNull().references(() => student.id, { onDelete: 'restrict' }),
    email: text('email').notNull(),
    created: boolean('created').notNull(),
  },
  (t) => [index('acuity_import_student_run_idx').on(t.runId)],
);

export const acuityImportPackage = pgTable(
  'acuity_import_package',
  {
    runId: uuid('run_id').notNull().references(() => acuityImportRun.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id').notNull().unique().references(() => studentPackage.id, { onDelete: 'restrict' }),
    code: text('code').notNull().unique(),
    product: text('product').notNull(),
    remaining: integer('remaining'),
    bookingsFromCut: integer('bookings_from_cut').notNull(),
    expectedBalance: integer('expected_balance').notNull(),
    acuityExpiresOn: date('acuity_expires_on'),
  },
  (t) => [index('acuity_import_package_run_idx').on(t.runId)],
);

export const acuityImportBooking = pgTable(
  'acuity_import_booking',
  {
    runId: uuid('run_id').notNull().references(() => acuityImportRun.id, { onDelete: 'restrict' }),
    acuityId: text('acuity_id').notNull().unique(),
    studentId: text('student_id').references(() => student.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id').references(() => studentPackage.id, { onDelete: 'restrict' }),
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    outcome: text('outcome', { enum: ['entro', 'no_entro'] }).notNull(),
    reason: text('reason', { enum: ACUITY_MOTIVOS }),
  },
  (t) => [
    index('acuity_import_booking_run_idx').on(t.runId),
    check(
      'acuity_import_booking_outcome_check',
      sql`(${t.outcome} = 'entro' and ${t.bookingId} is not null and ${t.reason} is null) or (${t.outcome} = 'no_entro' and ${t.bookingId} is null and ${t.reason} in ('sin_clase', 'llena', 'regla_del_paquete', 'ya_tiene_lugar', 'ya_paso', 'sin_pago', 'codigo_ajeno'))`,
    ),
  ],
);
```

`studentId` es nulo en `acuity_import_booking` solo si la reserva era de una clienta sin cuenta en el plan (`sin_pago` de alguien que no trae nada más). Esas sí se anotan, para que el cuadre las cuente (spec §10.3, punto 4).

- [ ] **Paso 4: generar la migración.** `P db:generate --name acuity-importacion`. Al final del `.sql`, a mano y con su `--> statement-breakpoint`, la función y los cuatro disparadores `BEFORE UPDATE OR DELETE` que lanzan `Lo importado de Acuity no se edita ni se borra` (el patrón de `package_sale_no_change` de la 0016). Un comando por trozo (PGlite usa el protocolo extendido).

- [ ] **Paso 5: correr la prueba y `P test tests/test-db.test.ts`** (el diario va en orden); PASS.

- [ ] **Paso 6: anotar cómo regenerar.** Si al unir entra antes otra migración (la del 3a, la 0028/0029 o la del 3b-1), la de Acuity **se regenera**:
  - Se borran su `.sql`, su `snapshot` y su renglón de `drizzle/meta/_journal.json`.
  - Se corre `P db:generate --name acuity-importacion` y se pega de nuevo el bloque de los disparadores.
  - **Nunca** se renombra ni se edita `idx`, `tag` o `when` a mano: drizzle se salta en silencio una migración con `when` más viejo.

  Se anota en el estado.

- [ ] **Paso 7: commit.** «Acuity: las cuatro tablas de la importación, solo de agregar (T2)».

### Tarea T3: los invariantes de reservas pasan a `src/lib`

**Files:**
- Create: `src/lib/booking/invariantes.ts` (el contenido de hoy de `tests/helpers/invariantes-reservas.ts`, con sus importaciones a `@/…`)
- Modify: `tests/helpers/invariantes-reservas.ts` → `export * from '@/lib/booking/invariantes';`

- [ ] **Paso 1:** mover el archivo tal cual. Su función es `invariantesReservas(db, studentId, now)`; su `db` pasa de `Db` a `DbOrTx` para que el cuadre la llame dentro de la transacción (sin otro cambio). Si importa algo de `tests/helpers`, ese algo se pasa como parámetro, sin cambiar la lógica, y el estado anota el cambio.
- [ ] **Paso 2:** `P test` de todos los archivos que usan `invariantes-reservas` (`git -C W grep -l invariantes-reservas tests`), `tsc` y `lint`: deben pasar sin tocar ninguna prueba. `tests/sin-copias.test.ts` también.
- [ ] **Paso 3: commit.** «Acuity: los invariantes de reservas pasan a src/lib para el cuadre, sin cambio de lógica (T3)».

### Tarea T4: juntar cuentas

**Files:** Create `src/lib/acuity/cuentas.ts`; Test `tests/acuity-cuentas.test.ts`.

- [ ] **Paso 1: las pruebas.** Cada caso arma `DatosAcuity` con `datosDePrueba(parcial)` de `tests/helpers/acuity.ts`:

| # | Entrada | Esperado |
|---|---|---|
| 1 | `limpiarCorreo('  Ana@Ejemplo.MX ')` | `ana@ejemplo.mx` |
| 2 | `gmailCanonico('A.n.a+pilates@GoogleMail.com')` | `ana@gmail.com`; `bea@ejemplo.mx` queda igual |
| 3 | `nombreCanonico('  María José ', 'Pérez  López')` | `maria jose perez lopez` |
| 4 | Dos clientas con `ANA@ejemplo.mx` y `ana@ejemplo.mx`, la segunda con reserva más reciente | Una alumna; nombre y teléfono de la segunda; aviso `Dos filas de Acuity con este correo y distinto nombre: …` si difieren |
| 5 | Clienta sin correo con algo que traer (su reserva trae `correo` vacío) | `pendientes`: `{ tipo: 'sin_correo', clave: 'ana lopez|+52 998 111 5530' }` |
| 6 | Lo mismo, con `decisiones` `caso=correo` para esa clave | Alumna con el correo decidido; sus paquetes y reservas pasan por `alias` |
| 7 | Clienta sin correo y sin nada que traer | No sale en alumnas ni en pendientes |
| 8 | `ana.p@gmail.com` y `anap@gmail.com`, los dos con algo | `pares`: `[{ a: 'ana.p@gmail.com', b: 'anap@gmail.com', por: ['gmail'] }]` y su pendiente `par` |
| 9 | Dos correos con el mismo teléfono y nombres distintos (mamá e hija) | Par con `por: ['telefono']`; la decisión `separadas` lo quita de pendientes y deja dos alumnas |
| 10 | Par con decisión `juntar`, `queda = b` | Una alumna `b`; `alias.get(a) === b` |
| 11 | Decisión `juntar` con un `queda` que no es ni `a` ni `b` | `ErrorAcuity`: `decisiones.csv: el par a|b dice que se queda c, que no es ninguno de los dos` |
| 12 | Correo que ya existe en LÜMA, activo | `existente = { id, active: true }`; no cambia nombre ni teléfono |
| 13 | Correo que ya existe en LÜMA, desactivado | Pendiente `cuenta_desactivada`; con `caso=cuenta_existente` y `no_traer`, sale del plan y su informe lo dice |
| 14 | Teléfono `998-111-55-30` | `+52 998 111 5530` (lo que da `normalizePhone`); `abc` da `null` y aviso `No se pudo leer su celular (abc)` |
| 15 | Un par por teléfono donde uno de los dos no tiene nada que traer | No es par (solo cuentan los correos de `conAlgo`) |

- [ ] **Paso 2: correr; FAIL.**

- [ ] **Paso 3: el código.** Orden fijo para que el resultado no dependa del orden del archivo:
  1. Limpiar correos de clientas, paquetes y reservas.
  2. Aplicar las decisiones `correo`: la clave es `nombreCanonico + '|' + teléfono normalizado`, o `nombreCanonico + '|'` sin teléfono.
  3. Agrupar por correo. La fila «más reciente» es la de mayor `reservadaEl` entre sus reservas, o, si no tiene, la de su último renglón en `clientas.csv`.
  4. Armar los pares entre correos de `conAlgo`, ordenados (`a < b`), por teléfono, nombre y Gmail.
  5. Aplicar las decisiones `par`. Con `juntar` puede haber cadenas (`a→b`, `b→c`): se resuelven hasta la raíz, y un ciclo es error.
  6. Marcar los existentes y las desactivadas.

  Devuelve los mapas ordenados por correo.

- [ ] **Paso 4: correr; PASS. `tsc`, `lint`.**
- [ ] **Paso 5: commit.** «Acuity: juntar cuentas por correo exacto, pares para decidir y pendientes (T4)».

### Tarea T5: qué paquete se trae y su cuenta

**Files:** Create `src/lib/acuity/paquetes.ts`; Test `tests/acuity-paquetes.test.ts`.

- [ ] **Paso 1: las pruebas.** Corte `2026-12-30`. Tipos de prueba: `suelta` (1 clase, 30 días), `8` (8, 30), `12` (12, 45), `ilimitado` (null, 30), `muestra` (1, 7, `isTrial`).

| # | Entrada | Esperado |
|---|---|---|
| 1 | `P-1`, `8 clases`, R=5, vence 2027-01-20, comprado 2026-12-21, 2 reservas desde C con `P-1` | `clases = 7`, `restantes = 5`, `reservasDesdeCorte = 2`, `startsOn = 2026-12-21`, `expiresOn = 2027-01-20`, `validityDays = 30` |
| 2 | Lo mismo con `ACUITY_DESCUENTA_AL_RESERVAR = false` (parámetro de prueba `descuentaAlReservar`) | `clases = 5` |
| 3 | R=0 y sin reservas desde C | No se trae; no está en `fuera`; su correo no entra a `conAlgo` |
| 4 | R=0 con 1 reserva desde C | `clases = 1` |
| 5 | Vence 2026-12-29 (antes del corte) | No se trae (vencido); no está en `conAlgo` |
| 6 | Vence el día del corte | Se trae; `expiresOn = 2026-12-30` [ABIERTO-5] |
| 7 | Sin `vence_el`, comprado 2026-11-01 | `expiresOn = C + 30 = 2027-01-29` [PREGUNTA-2]; aviso `Sin vencimiento en Acuity: se le dio la vigencia de su tipo desde el corte` |
| 8 | Sin `comprado_el` | `startsOn = C` |
| 9 | `comprado_el` después del corte (una compra entre T0 y el export) | `startsOn = C`; aviso |
| 10 | Una reserva con `P-1` el 2027-01-25 y `P-1` vence el 2027-01-20 | `expiresOn = 2027-01-25`; aviso `Se recorrió su vencimiento hasta su reserva del 25 de enero` |
| 11 | `ilimitado`, vence 2027-01-15 | `clases = null`, `restantes = null` |
| 12 | Producto `Regalo $500` con `no_se_trae` | En `fuera` con su motivo |
| 13 | Producto que no está en el mapa | Pendiente `producto_sin_mapa` |
| 14 | `tipo_luma = 20` (no existe en la base) | `ErrorAcuity`: `mapa-paquetes.csv: el tipo 20 no existe en LÜMA (hay: suelta, 8, 12, 16, ilimitado, muestra)` |
| 15 | `tipos = Reformer mañana|Reformer tarde` | Se trae con R tal cual y aviso `Cuenta en dos tipos de cita: revisar que no se duplique` [ABIERTO-6] |
| 16 | Reserva sin código, `pagado_en_linea = 25000`, el 2027-01-05 | `PaquetePlan` con `codigo = suelta:A-9`, tipo `suelta`, `clases = 1`, `startsOn = C`, `expiresOn = 2027-01-05` |
| 17 | Reserva sin código, sin pago | Ningún paquete; su correo sí entra a `conAlgo` (para que la lista de recepción la nombre) |
| 18 | Reserva cancelada con `P-1` | No cuenta en N |
| 19 | Reserva antes de C con `P-1` | No cuenta en N |
| 20 | `P-1` de `ana@…` y una reserva de `bea@…` con `P-1` | N de `P-1` cuenta esa reserva (Acuity se la descontó a la dueña); la reserva queda para `codigo_ajeno` en T7 |
| 21 | `nombre_en_luma` vacío | `nombre` = nombre del tipo |

- [ ] **Paso 2: correr; FAIL.**

- [ ] **Paso 3: el código.** `planearPaquetes(datos, alias, tipos, corte, opciones = { descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR })`. Las cuentas son las de la spec §7.2 y §7.3:
  - `expiresOn = max(venceEl ?? addDays(corte, tipo.validityDays), última reserva con ese código)`.
  - La suelta de una reserva pagada en línea vence el día de su reserva, o a C + su vigencia si la reserva no entra. Esa segunda parte la ajusta T7, que es quien sabe si entra (`PaquetePlan.expiresOn` se recalcula ahí con la misma función, `vencimientoDeSuelta(fechaReserva, entra, corte, tipo)`, exportada aquí).
  - `validityDays = daysBetween(startsOn, expiresOn)`.

  Ordena `paquetes` por correo y código.

- [ ] **Paso 4: correr; PASS. `tsc`, `lint`.**
- [ ] **Paso 5: commit.** «Acuity: qué paquete se trae, R + N, fechas y la suelta pagada en línea (T5)».

### Tarea T6: comparar dos exports

**Files:** Create `src/lib/acuity/comparar.ts`; Test `tests/acuity-comparar.test.ts`.

`compararExports(antes: DatosAcuity, despues: DatosAcuity, corte: string): Diferencia[]`, con `Diferencia = { tipo: 'restantes' | 'reserva_nueva' | 'reserva_cancelada' | 'reserva_movida' | 'paquete_nuevo'; correo: string; codigo: string | null; idAcuity: string | null; antes: string; despues: string; queHacer: string }`.

- [ ] **Paso 1: las pruebas.** Cinco casos, uno por tipo, cada uno con su `queHacer` exacto:
  - `restantes`: `Ajustar su paquete en el panel: Acuity dice 4 y se trajeron 5`.
  - `reserva_nueva`: `Reservarle en el panel la clase del 4 de enero a las 8:00`.
  - `reserva_cancelada`: `Cancelarle en el panel la clase del 4 de enero a las 8:00, sin cobrarle`.
  - `reserva_movida`: las dos frases, primero cancelar y luego reservar.
  - `paquete_nuevo`: `Darle en el panel su paquete «8 clases» (5 clases, vence el 20 de enero)`.

  Además: sin cambios da `[]`, y las reservas antes de C no cuentan. El día con `dayMonth` y la hora con `laHora` (`src/lib/booking/time.ts`).

- [ ] **Paso 2: correr; FAIL. Paso 3: el código. Paso 4: correr; PASS.**
- [ ] **Paso 5: commit.** «Acuity: comparar dos exports para corregir a mano lo que cambió después del corte (T6)».

### Tarea T7: la foto de la base y el plan

**Files:** Create `src/lib/acuity/foto.ts`, `src/lib/acuity/plan.ts`; Test `tests/acuity-plan.test.ts` (PGlite para la foto; el plan, puro).

- [ ] **Paso 1: las pruebas de la foto** (PGlite, con `makeStudio`, `makeSlots` y `generateSessions`):
  1. Clases dentro de `clases_hasta`: salen con su `classId`, `programada` y `libres` = `freeReformers(db, id).length`.
  2. Una cancelada sale con `programada = false`.
  3. Fechas después de `clases_hasta`: salen de `horasPara` con `classId = null` y `libres` = los reformers en uso.
  4. `existentes` encuentra `ANA@ejemplo.mx`, guardado en mayúsculas en una fila vieja, al buscar `ana@ejemplo.mx` (`lower(email)`).
  5. `ocupadas` trae las clases donde una existente ya tiene reserva en pie.
  6. **Solo lee:** la prueba envuelve la llamada en una transacción `read only` (`set transaction read only`) y no falla.

- [ ] **Paso 2: las pruebas del plan** (puras, con `fotoDePrueba(parcial)` de `tests/helpers/acuity.ts`):

| # | Caso | Esperado |
|---|---|---|
| 1 | Reserva el 2027-01-04 08:00 con `P-1`; hay clase a esa hora con lugar | `entra = true`, `claseKey` = ISO de `studioInstant('2027-01-04','08:00')` |
| 2 | No hay clase a las 07:00 | `sin_clase`; `cercanas` = las dos clases del mismo día con lugar más cercanas (`08:00`, `09:00`) |
| 3 | Lo mismo con decisión `hora` lunes 07:00 → 08:00 (el 2027-01-04 es lunes) | `entra = true`, `horaLuma = '08:00'`, aviso `Se pasó de las 7:00 a las 8:00 por el mapa de horas` |
| 4 | Clase con 1 lugar y dos reservas | Entra la de `reservadaEl` menor; la otra `llena` |
| 5 | Dos reservas el mismo día con Ilimitado e `ilimitadoPorDia = 1` | La primera entra; la segunda `regla_del_paquete` |
| 6 | Existente con lugar ya en esa clase (`ocupadas`) | `ya_tiene_lugar` |
| 7 | Clase que empieza antes de `foto.ahora` | `ya_paso` |
| 8 | Reserva sin código y sin pago | `sin_pago`, `codigo = null` |
| 9 | Reserva de `bea@…` con código de `ana@…` | `codigo_ajeno`; la clase queda en el saldo de `P-1` |
| 10 | Clase cancelada en LÜMA a esa hora | `sin_clase` |
| 11 | Coach distinta en LÜMA | Entra; aviso `En Acuity era con Cami; en LÜMA es con José` |
| 12 | La suelta pagada en línea cuya reserva no entra | Su `expiresOn = C + 30` (`vencimientoDeSuelta`) |
| 13 | Muestra ya tomada por esa cuenta o su celular (foto) | El paquete va a `fuera` con `ya tomó su clase muestra`; sus reservas, `regla_del_paquete` |
| 14 | `clasesQueFaltan` | Desde `clases_hasta + 1` hasta la fecha de la última reserva; `null` si todo está dentro |
| 15 | El mismo plan con las filas de los archivos en otro orden | El mismo `hash` |
| 16 | Cambia un `expiresOn` | Otro `hash` |
| 17 | Cambian solo los avisos o las cercanas | El mismo `hash` |
| 18 | Conteos | `alumnas_nuevas`, `alumnas_existentes`, `paquetes`, `clases_que_se_dan` (Σ clases), `reservas_entran`, `reservas_no_entran` y una por cada motivo |
| 19 | Con pendientes | El plan se arma igual; `pendientes` no vacío |

- [ ] **Paso 3: correr; FAIL.**

- [ ] **Paso 4: el código.**
  - `fotoDeLaBase` solo hace `select`. La foto de reglas sale de `getBookingRules`.
  - **La muestra** (decisión 4): por cada correo existente, si `muestraTomadaTx` da `true`. Por celular, con `muestraConMismoCelular` sobre las existentes. Para las nuevas, el celular normalizado contra las alumnas con muestra: una consulta por `student.phone` en la lista.
  - `armarPlan` sigue este orden: `planearPaquetes` → `juntarCuentas` → reservas desde C sin canceladas, ordenadas por `reservadaEl` y luego `idAcuity` → para cada una, la regla de la spec §7.4.
  - **El cupo** se lleva en un `Map<claseKey, libres>` que baja con cada reserva que entra. **El Ilimitado** con `pickPackage([vista], fecha, usados, reglas)`, donde `vista` es un `PackageView` armado del `PaquetePlan` (`balance` = clases menos las ya entradas, `pauses: []`, `followsId: null`) y `usados` suma `foto.usadasDia` y lo ya entrado en el plan.
  - Cercanas: clases `programada` del mismo día con `libres > 0`, por distancia en minutos, dos como máximo, en `laHora`.
  - `hashDelPlan`: `createHash('sha256')` de `JSON.stringify` canónico. Un `replacer` ordena las llaves, y se ordenan las listas: alumnas por correo, paquetes por código, reservas por `idAcuity`. Lleva solo los campos que se escriben: correo, existente id, nombre, apellido, teléfono; código, tipo key, nombre, clases, fechas, R, N; `idAcuity`, `claseKey`, código, `entra`, motivo.

- [ ] **Paso 5: correr; PASS. `tsc`, `lint`.**
- [ ] **Paso 6: commit.** «Acuity: la foto de la base en solo lectura y el plan con las reservas que entran y las que no (T7)».

### Tarea T8: el informe

**Files:** Create `src/lib/acuity/informe.ts`; Test `tests/acuity-informe.test.ts`.

`escribirInforme(carpeta: string, plan: Plan): Promise<string>` escribe en `<carpeta>/informe-<AAAAMMDD-HHmm>/` y devuelve esa ruta. Llama primero a `assertFueraDelRepo`.

- [ ] **Paso 1: las pruebas.** Con un plan de prueba de 3 alumnas (una nueva, una existente y una con par pendiente), comprobar:
  1. Que existan `resumen.md`, `alumnas.csv`, `paquetes.csv`, `reservas-entran.csv`, `reservas-no-entran.csv`, `paquetes-fuera.csv`, `pendientes.csv` y `plan.json`.
  2. Que `plan.json` traiga el `hash` y que `armarPlan` lo vuelva a dar.
  3. Que `resumen.md` empiece así (texto exacto):

```md
# Seco de Acuity: corte del 30 de diciembre

**No se escribió nada.** Este es el plan de lo que se haría.

- Alumnas: 3 (2 nuevas, 1 ya estaba en LÜMA)
- Paquetes: 3, con 14 clases en total
- Reservas desde el corte: 5 entran, 2 no entran
- **Pendientes: 1.** La corrida real no arranca hasta resolverlos (ver pendientes.csv).

Código del plan: `<hash>`
```

  4. Que las columnas de `reservas-no-entran.csv` sean `correo, nombre, telefono, dia, hora_acuity, motivo, que_hacer, cercana_1, cercana_2`, con `que_hacer` por motivo:
     - `sin_clase`: «Ofrecerle otra clase; la clase quedó en su saldo».
     - `llena`: «Ofrecerle otra clase; la clase quedó en su saldo».
     - `sin_pago`: «Venderle su clase en el estudio y reservarle desde el panel».
     - `codigo_ajeno`: «Usaba el paquete de <correo de la dueña>: venderle o reservarle con su propio paquete; la clase volvió al paquete de la dueña».
     - `regla_del_paquete`: «Su paquete no le alcanza ese día; revisar con ella».
     - `ya_tiene_lugar`: «Ya tenía esa clase en LÜMA: nada que hacer».
     - `ya_paso`: «La clase ya pasó: nada que hacer».
  5. Que con una carpeta dentro del repo lance el error de `rutas.ts`.

- [ ] **Paso 2: FAIL. Paso 3: el código** (con `escribirCsv`; las fechas con `dayMonth`). **Paso 4: PASS.**
- [ ] **Paso 5: commit.** «Acuity: el informe del seco para el usuario y recepción (T8)».

### Tarea T9: aplicar y cuadrar

**Files:** Create `src/lib/acuity/aplicar.ts`, `src/lib/acuity/cuadre.ts`; Test `tests/acuity-aplicar.test.ts` (PGlite), `tests/pg/acuity-aplicar.pg.test.ts`.

- [ ] **Paso 1: las pruebas de `aplicarPlan` (PGlite).** Escena de `tests/helpers/acuity.ts`, `escenaAcuity(db)`:
  - Horario de dos turnos y 4 reformers en uso.
  - Corte `2026-12-30`; `now` = 2026-12-29 22:00.
  - Datos con 4 alumnas: una nueva con `8 clases` (R=5) y 2 reservas en enero; una existente con Ilimitado y 1 reserva; una con una reserva a una hora que el horario nuevo quitó (`sin_clase`); una con una suelta pagada en línea.

  | # | Caso | Esperado |
  |---|---|---|
  | 1 | Aplicar con el `hash` del seco | Resultado con los conteos del plan; `cuadrar(db, runId)` da `[]`. La nueva tiene `P-1` con saldo 5 y dos reservas `reservada`; la de `sin_clase` tiene saldo R + 1. `invariantesReservas` (T3) da `[]` para cada una. |
  | 2 | Sin avisos | Las filas de `student_notification`, `audit_log`, `sale` y `payment` son las mismas antes y después |
  | 3 | Clases después de `clases_hasta` | Se crearon, y `reservas.clases_hasta` quedó en la fecha de la última reserva |
  | 4 | Volver a aplicar con el mismo `hash` | `ErrorAcuity`: `Esta corrida ya se aplicó el <fecha>.` Nada cambia |
  | 5 | Entre el seco y aplicar, otra alumna toma el último lugar de una clase del plan | `ErrorAcuity` que empieza `El plan cambió desde el seco:` y nombra la reserva que ya no entra. Nada se escribe (conteos de todas las tablas iguales) |
  | 6 | Con un pendiente | `ErrorAcuity`: `Hay 1 pendiente: resuélvelo en decisiones.csv y vuelve a correr el seco.` |
  | 7 | Un error a media corrida (prueba que hace fallar `insertBooking` en la tercera reserva con un `vi.spyOn`) | Nada queda escrito |
  | 8 | Un cuadre que falla (prueba que altera `expectedBalance` con un parámetro de prueba `_alterarCuadre`) | `ErrorAcuity`: `No cuadra: …`; nada queda escrito |
  | 9 | La alumna existente | Conserva su nombre y teléfono; `acuity_import_student.created = false` |
  | 10 | La nueva entra después con código (el mismo camino que `tests/alumna-auth.test.ts`) | Entra a la misma cuenta y ve su saldo (`loadPackages`) |
  | 11 | Historial de la nueva (`historialAlumna`, con una dueña de prueba) | `El estudio le dio 8 clases`, sin ningún texto nuevo |

- [ ] **Paso 2: la prueba con Postgres real** (`tests/pg/acuity-aplicar.pg.test.ts`): mientras `aplicarPlan` tiene sus candados, una alumna intenta `book` en una clase del plan. Debe esperar y luego dar `ClassFullError` o entrar, según quede lugar, sin abrazo mortal (40P01) y con el cuadre en `[]`. Es la prueba del orden clase → alumna (spec §10.2, paso 4).

- [ ] **Paso 3: correr; FAIL.**

- [ ] **Paso 4: `aplicar.ts`.** La transacción, en el orden de la spec §10.2:

```ts
export async function aplicarPlan(db: Db, datos: DatosAcuity, o: { corte: string; exportHora: string | null; planHash: string; planSeco: Plan }, now: Date): Promise<ResultadoAplicar> {
  return inBookingTx(db, async (tx) => {
    const [ya] = await tx.select().from(acuityImportRun).where(eq(acuityImportRun.planHash, o.planHash));
    if (ya) throw new ErrorAcuity([`Esta corrida ya se aplicó el ${studioDate(ya.appliedAt)}.`]);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    // 1. Clases que faltan, con una foto previa solo para saber hasta dónde.
    const correos = correosDelExport(datos);
    const previa = armarPlan(datos, await fotoDeLaBase(tx, correos, o.corte, ultimaFecha(datos), now), o);
    if (previa.clasesQueFaltan) {
      await generateSessions(tx, now, previa.clasesQueFaltan);
      const antes = await readState<string>(tx, 'reservas.clases_hasta');
      if (antes === null || antes < previa.clasesQueFaltan.hasta) await writeState(tx, 'reservas.clases_hasta', previa.clasesQueFaltan.hasta);
    }
    // 2. Candados: clases (de menor a mayor id), luego alumnas existentes; después, la foto que manda.
    const claves = [...new Set(previa.reservas.filter((r) => r.entra).map((r) => r.claseKey))];
    await lockClasses(tx, await idsDeClases(tx, claves));
    for (const id of previa.alumnas.flatMap((a) => (a.existente ? [a.existente.id] : [])).sort()) await lockStudent(tx, id);
    const plan = armarPlan(datos, await fotoDeLaBase(tx, correos, o.corte, ultimaFecha(datos), now), o);
    if (plan.pendientes.length > 0) throw new ErrorAcuity([`Hay ${plan.pendientes.length} ${plan.pendientes.length === 1 ? 'pendiente' : 'pendientes'}: resuélvelo en decisiones.csv y vuelve a correr el seco.`]);
    if (plan.hash !== o.planHash) throw new ErrorAcuity(['El plan cambió desde el seco:', ...diferenciaDePlanes(o.planSeco, plan)]);
    // 3. Escribir: corrida, alumnas, paquetes, reservas, rastro.
    // 4. Cuadre dentro de la transacción; si falla, se lanza y todo se deshace.
    // (código completo en los pasos 5 y 6)
  });
}
```

`diferenciaDePlanes` necesita el plan del seco: `aplicarPlan` recibe además `planSeco: Plan` (leído de `plan.json` por el script). Así el error nombra lo que cambió. Firma final: `aplicarPlan(db, datos, { corte, exportHora, planHash, planSeco }, now)`. (ya en el contrato de arriba).

**Dos detalles del paso 2:**
- `lockClasses` solo bloquea clases que ya existen; por eso las clases que faltan se crean antes (paso 1).
- Que la corrida bloquee a las alumnas existentes antes de la foto que manda evita que una reserva de ellas cambie la foto después de comparar.

**Las alumnas nuevas** no existen todavía: se crean en el paso 3. Si una cuenta con ese correo nace entre la foto y el `insert` (alguien entra por código justo entonces), el índice único lo rechaza y la transacción se deshace: se vuelve a correr el seco.

- [ ] **Paso 5: escribir (dentro del mismo `inBookingTx`).**
  1. `insert acuity_import_run` con `appliedAt: now` y `conteos: plan.conteos`.
  2. Por alumna (orden del plan):
     - Nueva: `insert student` con `id: nuevoIdAlumna()`, `name`, `lastName`, `email`, `phone`, `emailVerified: false`, `createdAt: now` y `updatedAt: now`. Luego `lockStudent`.
     - Existente: ya bloqueada.
     - En los dos casos, `insert acuity_import_student`.
  3. Por paquete: `darPaqueteTx(tx, { kind: 'sistema' }, { studentId, copia: { typeId, name, classes, validityDays, isTrial }, origin: 'script', startsOn }, now)`. Comprobar que el `expiresOn` que quedó sea el del plan; si no, `ErrorAcuity`. Luego `insert acuity_import_package` con `expectedBalance` = R + (reservas con ese código que no entran, sin contar `sin_pago`).
  4. Por reserva que entra (orden de hora):
     - `const cls = await lockClass(tx, classId)` (ya bloqueada: mismo candado).
     - `assertNotBooked`.
     - `const pkg = (await loadPackages(tx, studentId)).find((p) => p.id === packageId)`.
     - `pickPackage([pkg], cls.localDate, await usedThatDay(tx, studentId, cls.localDate, rules), rules)`. Si da `null`, `ErrorAcuity` (el plan dijo que entraba).
     - `const r = await reformerForStudent(tx, cls.id, studentId, undefined, now)`.
     - `insertBooking(tx, { kind: 'sistema' }, { studentId, cls, reformer: r, pkg, reason: 'reserva', rules, now, avisar: false })`.
     - `insert acuity_import_booking` con `outcome: 'entro'`.
  5. Por reserva que no entra: `insert acuity_import_booking` con `outcome: 'no_entro'` y su `reason`.

  `insertBooking` llama a `acomodarFila`; con los paquetes sin fila no mueve nada, y el cuadre lo revisa (invariante 4).

- [ ] **Paso 6: `cuadre.ts`.** `cuadrar(db, runId)` revisa los siete puntos de la spec §10.3 con consultas a las tablas de la sección 9 y a `credit_movement`, `booking` y `student_package`. Cada falla es una frase: `Paquete P-1 (ana@ejemplo.mx): saldo 4, debía 5`. Los puntos 6 y 7 (sin avisos ni ventas) comparan contra la hora de la corrida: no hay `student_notification` de esas alumnas ni `sale` con `created_at >= appliedAt` de esas alumnas. Para el punto 5 llama a `invariantesReservas` (T3) por alumna. `aplicarPlan` lo llama antes de salir y lanza `ErrorAcuity(['No cuadra:', ...fallas])` si no da vacío.

- [ ] **Paso 7: correr las dos pruebas; PASS. `tsc`, `lint`.**
- [ ] **Paso 8: commit.** «Acuity: aplicar el plan en una transacción, con candados en el orden de la app, y cuadrar antes de confirmar (T9)».

### Tarea T10: los comandos

**Files:** Create `scripts/acuity-seco.ts`, `scripts/acuity-aplicar.ts`, `scripts/acuity-cuadre.ts`, `scripts/acuity-comparar.ts`; Modify `package.json`.

Los cuatro siguen a `scripts/reservas-paquete.ts`: `import './_env'`, `parseArgs`, `closeDb` en `finally`, `ErrorAcuity` impreso como lista, salida 1.

- `acuity:seco --datos <carpeta> --corte <AAAA-MM-DD> [--export-hora <ISO>]`: `assertFueraDelRepo` → `leerDatos` → `fotoDeLaBase` (con `db`, solo `select`) → `armarPlan` → `escribirInforme`. Imprime la ruta del informe, los conteos y el `hash`.
- `acuity:aplicar --datos <carpeta> --corte <C> --plan <hash> [--produccion]`:
  - Lee `plan.json` del informe más reciente con ese `hash`.
  - Si `DATABASE_URL` no es `localhost` ni `127.0.0.1` y falta `--produccion`, se niega con `La base no es local: agrega --produccion si de verdad es la de producción.`
  - Con `--produccion`, imprime el `hash`, los conteos y la base (host sin contraseña) y pide escribir `SI` por la consola (`readline`) antes de llamar a `aplicarPlan`.
  - Al terminar, escribe `aplicado-<hora>.md` con el resultado y la lista de recepción (las `no_entro` de `reservas-no-entran.csv`).
- `acuity:cuadre --corrida <id>`: imprime `Cuadra.` o la lista de fallas.
- `acuity:comparar --antes <carpeta> --despues <carpeta> --corte <C>`: escribe `diferencias-<hora>.csv` en `--despues` e imprime cuántas hay.

- [ ] **Paso 1: la prueba de humo** (`tests/acuity-scripts.test.ts`): cada script corre con `--help` y sale 0. `acuity:aplicar` contra una URL no local, sin `--produccion`, sale 1 con el texto de arriba (`execa`/`spawnSync` con `tsx`, como `tests/scripts.test.ts` si existe; si no, con `node:child_process`).
- [ ] **Paso 2: FAIL. Paso 3: los scripts y `package.json`. Paso 4: PASS.**
- [ ] **Paso 5: un ensayo local de punta a punta** con la escena de T9 en una base local de desarrollo: `seco` → leer `resumen.md` → `aplicar` → `cuadre`. Copiar la salida al estado.
- [ ] **Paso 6: commit.** «Acuity: los comandos seco, aplicar, cuadre y comparar (T10)».

### Tarea T11a: sacar los datos por el API (camino A)

**Files:** Create `src/lib/acuity/desde-api.ts`, `scripts/acuity-sacar.ts`; Test `tests/acuity-desde-api.test.ts`.

- `sacarDelApi(cliente: { get(path: string, query: Record<string, string>): Promise<unknown> }, corte: string, hasta: string): Promise<{ clientas, paquetes, reservas }>` (los tres CSV del formato propio, como filas):
  - `/certificates` → `paquetes`. `restantes` = suma de `remainingCounts` de los tipos de clase de grupo, o `ilimitado` si el tipo de producto lo es. `vence_el` = `expiration` en día de Cancún. `tipos` = nombres de `/appointment-types` de esos ids. `producto` = nombre de `/products` por `productID`. `comprado_el` = `/orders` por `orderID` (`time`).
  - `/appointments?minDate=<corte>&maxDate=<hasta>&showall=true&max=…`, por semanas (paginación por fechas, porque `max` no tiene tope documentado), → `reservas`. `inicio` = `datetime` llevado a Cancún con `studioDate` y `studioTime`; `codigo` = `certificate`; `pagada` = `paid === 'yes'`; `pagado_en_linea` = `amountPaid` en centavos; `reservada_el` = `dateCreated`; `cancelada` = `canceled`.
  - `clientas` sale de los correos de paquetes y reservas (el API no documenta el correo en `/clients`).
- El cliente real: `fetch` con Basic (`ACUITY_USER_ID:ACUITY_API_KEY` de la consola), solo `GET`, a lo más 5 consultas por segundo y un reintento con espera si contesta 429.
- `scripts/acuity-sacar.ts --carpeta <ruta> --corte <C> --hasta <AAAA-MM-DD>`: `assertFueraDelRepo`; escribe los tres archivos y un `crudo/` con el JSON tal cual (para revisar a mano).
- **Pruebas** con respuestas de ejemplo (las formas de la referencia del API, datos inventados):
  - conversión de cada campo;
  - la hora con offset `-0500` y con `-0600`;
  - un 429 que se reintenta;
  - `remainingCounts` con dos tipos.
- [ ] Pasos TDD como en las tareas anteriores. Commit: «Acuity: sacar los datos por el API, solo lectura (T11a)».
- **Se cierra con el estudio:** [ABIERTO-3] (que haya API) y [ABIERTO-6] (qué tipos son de grupo). Hasta entonces, la lista de tipos de grupo es un parámetro `--tipos-grupo`.

### Tarea T11b: normalizar los CSV de Acuity (camino B) · espera al archivo real

**Files:** Create `src/lib/acuity/desde-csv.ts`, `scripts/acuity-normalizar.ts`; Test `tests/acuity-desde-csv.test.ts`.

**No se programa sin el export real** ([ABIERTO-1], [ABIERTO-2]). Con el archivo:
1. Copiar al estado **solo la fila de encabezados**, sin datos.
2. Escribir el mapa de columnas en `desde-csv.ts`.
3. Leer el formato de fecha y hora (con su zona) y cómo marca las canceladas.
4. Probar con un CSV inventado que copie esos encabezados.

La hoja de saldos (`saldos.csv`: `codigo, correo, restantes, vence_el`) la llena el estudio desde la pantalla de Acuity. El normalizador la cruza con las citas por el código. Si una cita usa un código que no está en la hoja, eso es un error: sin él no se sabe a qué paquete pertenece.

### Tarea T12: la guía del día del cambio

**Files:** Create `docs/acuity-dia-del-cambio.md`.

La tabla de la spec §13, convertida en pasos con sus comandos exactos (`P acuity:seco …` con la carpeta de `respaldos`), qué mirar en `resumen.md`, cuándo detenerse y cómo restaurar con el respaldo a un punto en el tiempo de Railway si algo sale mal antes de abrir. Incluye:
- cómo congelar Acuity (apagar venta de paquetes, reservas y cancelaciones de las clientas): los pasos de la interfaz se confirman con las dueñas;
- el mensaje para las alumnas: «entra con tu correo y toca Entra con un código».

Commit: «Acuity: la guía del día del cambio (T12)».

### Tarea T13: casos para romperlo (Fable xhigh, agente aparte)

Fable, en agente aparte, recibe la spec, el plan y el código de T1 a T10, **sin** las pruebas ya escritas, y escribe casos que intenten romper:
- el cuadre;
- el hash;
- juntar cuentas;
- las fechas (corte, vencimiento el mismo día, cambio de año, reserva a las 00:30);
- el cupo;
- el Ilimitado;
- la carrera con una alumna que reserva durante la corrida;
- datos sucios (correos con espacios internos, comillas, BOM, Excel que cambió las fechas a `04/01/2027`).

Un agente aparte (Opus high) mide cuáles valen la pena. Los que valen se programan como pruebas; lo que encuentren se corrige antes de F1. El estado anota cuántos casos, cuántos valieron y qué se corrigió.

### Tarea T14: ensayo general con el export real (ola 3)

Espera al export real y a una copia de producción que saca el usuario.
1. T11a o T11b con el export.
2. Seco contra la copia; el usuario y las dueñas leen el informe y llenan `decisiones.csv` y `mapa-paquetes.csv`.
3. Cerrar [ABIERTO-4] y [ABIERTO-5] con el caso real (spec §14).
4. Seco otra vez, aplicar y cuadre sobre la copia.
5. Abrir la app contra la copia con 3 cuentas importadas (una nueva, una existente y una con reservas que no entraron) y comprobar saldo, vencimiento y reservas a mano.

El estado anota los conteos, sin nombres ni correos.

### Tarea F1: cierre

1. Traer `reservas-3a` (o `reservas-2`, si el 3a ya se unió). Regenerar la migración si hace falta (T2, paso 6).
2. `P test` completo, `P test:pg tests/pg/acuity-aplicar.pg.test.ts`, `tsc` y `lint` en verde.
3. Revisión final contra la spec: Opus high en agente aparte.
4. `git -C W log --format=%B reservas-3a..HEAD | grep -ci claude` da 0. Subir la rama, sin esperar ni pedir OK.
5. CI en verde (sin Red: lote de servidor).
6. Estado: «Lista, espera el lote R3», con lo que quedó abierto. Correr `uso-por-modelo.py` desde el inicio del bloque y anotar el reparto.

## Apéndice R · cambios de la revisión aparte (2026-12-19), por tarea

Manda sobre las tareas de arriba. Los números R1 a R25 son los de la spec §16.

**Contrato:**

- `MotivoFuera` suma `codigo_no_traido` y `cuenta_no_traida` (R5). También van en `ACUITY_MOTIVOS` y en el CHECK de T2.
- `Decision` cambia así:
  - `{ caso: 'correo'; clave: string; correo: string }`: la clave es un código o un `id_acuity` (R10).
  - Nuevo `{ caso: 'codigo'; clave: string; decision: 'de_quien_reserva' | 'de_quien_compro'; correo: string | null }` (R2).
  - Nuevo `{ caso: 'tipo_grupo'; tipo: string }` (R7).
  - `cuenta_existente` solo admite `no_traer` (R12).
- `Pendiente.tipo` suma `codigo`, `correo_en_mayusculas` y `ya_importado` (R2, R11, R24).
- `FotoBase` suma:
  - `codigosImportados: Map<string, string>` (código → fecha de su corrida) y `idsImportados` (R24);
  - `parecidas: { id, email, phone, nombreCanonico, gmail }[]`, las cuentas de LÜMA que se parecen, para R11;
  - `muestras`: `{ correos: Set<string>, celulares: Set<string> }` con consulta propia, sin `muestraTomadaTx` (R13, R18);
  - `apartadas: Map<claseKey, Map<studentId, reformerId>>`: las ofertas propias en pie (R25).
- `PaquetePlan` suma `yaPaso: number` (R3); `clases = R + N − yaPaso`.

**Por tarea:**

- **T1:** `pagada`, `cancelada` y la hora del export (`exportado_el`, misma en `paquetes.csv` y `reservas.csv`; error si difieren, R1). Las decisiones nuevas en el lector.
- **T2:** los motivos nuevos en el CHECK; `student_id` nulo solo para `sin_pago` y `cuenta_no_traida`.
- **T4:**
  - Pares también contra `foto.parecidas` (R11). Pendiente `correo_en_mayusculas` cuando `lower(email) = correo` pero `email ≠ correo`.
  - Las de `sin_pago` no entran a `conAlgo` (R23); los correos de quien reserva con código ajeno, sí (R2).
  - Pruebas nuevas: un par contra una existente; mayúsculas; desactivada con `no_traer`.
- **T5:**
  - N cuenta solo las citas de los tipos `tipo_grupo` (R7).
  - Suelta también con `pagada=si` sin código (R6). Su vencimiento es `max(día, C + vigencia)` (R9), con R = 0 y N = 1 (R4).
  - `codigo` decidido (R2): `de_quien_reserva` pasa el paquete a ese correo antes de juntar cuentas.
  - Códigos de cuentas `no_traer` → `fuera`.
  - Pruebas nuevas, una por cada regla.
- **T7:**
  - Las citas que no son de grupo van a `reservas-otras` (R7).
  - Motivos `codigo_no_traido` y `cuenta_no_traida` (R5).
  - `ya_paso` resta de `clases` del paquete (R3).
  - La muestra entre filas del export (R13).
  - El tope del Ilimitado con todas sus clases del día (R21): `usados` suma todas sus reservas en pie de ese día en LÜMA y las ya entradas del plan, y `pickPackage` recibe todos sus paquetes. ~~Se exige que el elegido sea el del código~~: desde el 2026-12-20 (R21 = `false`), `pickPackage` va con `among` = {el del código} y solo se pide que ese paquete le alcance ese día; si no, `regla_del_paquete`.
  - Error del seco si un código o `id_acuity` ya está importado (R24).
  - Sin ningún `tipo_grupo`, el seco se niega (R7).
- **T8:** `que_hacer` de los motivos nuevos y de `ya_paso` («La clase ya pasó: verificar si vino»). Archivo `reservas-otras.csv`. Si el seco ve alguna `ya_paso`, el aviso va arriba del resumen.
- **T9:**
  - «Ya se aplicó» va **después** del candado del horario (R17).
  - El error de `lockStudent` se convierte en `ErrorAcuity` (R12).
  - `expectedBalance`: 0 en Ilimitado; en paquetes de clases, R + no entraron con su código (incluido `codigo_ajeno`) sin `ya_paso` (R3, R4, R14).
  - Al importar cada reserva, `closeOwnEntries` y luego `retryOffers` u `offerFreePlaces`, como `bookTx` (R25).
  - La prueba #7 usa el gancho `_fallarEn: number` de las opciones de prueba (R22).
  - La #11 espera el texto de `loQueSeLleva` con `classes = R + N`, por ejemplo 7 (R20).
  - Prueba nueva: un Ilimitado con una reserva que no entra cuadra en 0 (R4).
- **T10 y T12:**
  - Producción por `USAR_URL_PUBLICA=1` y `DATABASE_PUBLIC_URL` (`scripts/_env.ts`), según la respuesta a [PREGUNTA-8] (R15). `acuity:aplicar` reconoce que la base no es local por esa variable o por el host.
  - La guía dice que `acuity:cuadre` suelto vale antes de abrir (R24), que la hoja de saldos se llena después de T0 (R16) y lo de los avisos del reloj según [PREGUNTA-7] (R8).
- **T11a:** `--hasta` por omisión C + 365 días (R1).

**Decisiones del usuario del 2026-12-20** (spec §16, «Decisiones del usuario (2026-12-20)» y «Arreglos de la revisión del plan»):

- **T5 y T7, el código vencido antes del corte:** se trae con R = 0 y clases = N, vence el día de la última reserva **de su dueña** (decisión A: N y el vencimiento solo con las suyas). Las de otras con ese código: `codigo_ajeno`, `ya_paso` o `cuenta_no_traida` **sin paquete** (`codigo = null`), con su aviso; no cuentan en N ni en el saldo. Sin reservas propias desde el corte, o con todas ya pasadas, no se trae: a `fuera` con su motivo.
- **T5, T6 y T7, el Ilimitado vencido (decisión del usuario del 2026-12-20, «solo sus citas»):** como el vencido de clases, con R = 0 y clases = N (no nulas: sin el tope por día), y vence en su última reserva propia. Su `nombre` es `nombreDeClases(clases)` («1 clase», «3 clases»), no el del mapa ni el del tipo; `armarPlan` lo vuelve a poner al restar las `ya_paso`, para que nombre y clases digan lo mismo (`esIlimitadoVencido`: tipo Ilimitado con clases). Aviso «Era Ilimitado: se trae como paquete de clases, sin el tope por día». El saldo esperado y el cuadre lo tratan como paquete de clases. Comparar lo sigue como al vencido de clases: si su dueña cancela su única cita, se cancela y queda en 0.
- **T7, R21 = `false`:** `EXIGIR_QUE_SE_ELIJA_EL_DEL_CODIGO = false`; `pickPackage` con `among` = {el del código}.
- **Contrato:** `armarPlan(datos, foto, { corte, exportHora, descuentaAlReservar })`; `Pendiente.tipo` suma `lista_de_espera`; `FotoBase` suma `enEspera: Map<correo, Map<claseKey, 'esperando' | 'ofrecida'>>`.
- **T1:** el lector rechaza un `codigo` con «:».
- **T8:** `paquetes.csv` avisa «Falta decidir de quién es (ver pendientes.csv)» con un pendiente `codigo`; la reserva de otra con un código vencido dice «…: la clase no se le da a nadie; venderle o reservarle con su propio paquete».
