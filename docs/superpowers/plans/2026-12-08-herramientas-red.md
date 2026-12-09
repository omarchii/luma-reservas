# Herramientas de la red (3f): plan

> **Para quien lo ejecute:** superpowers:subagent-driven-development o superpowers:executing-plans, tarea por tarea. Sonnet medium programa; cada tarea la revisa un agente aparte (Opus high). Worktree `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-red` (rama `reservas-red`, sale de `reservas-2` en `6ece967`), `E2E_PORT=3113`, rutas absolutas, sin `cd`.

**Meta:** la red de cada lado corre en filas fijas a la vez (un contenedor por fila, con su servidor y su base), `--solo` repite solo unas pruebas y `--aceptar` pasa a base la última corrida sin volver a correr.

**Cómo:** el reparto de pruebas en filas sale de un archivo fijo con el tiempo medido de cada pieza; `red.cjs` lanza un contenedor por fila (con `e2e-hora.cjs`), junta las capturas y compara como hoy. La app y las pruebas de Playwright no cambian.

**Piezas:** Node (CommonJS, sin TypeScript, como los scripts de hoy), Docker con la imagen `luma-e2e-hora`, Playwright, Vitest para la lógica pura.

**Fuente:** `RUTA-EJECUCION-2.md` (regla «La red y las pruebas largas») e informe `research\revisiones\pruebas-en-paralelo-2026-12-08.md` (opción b).

---

## Decisiones del plan (para el OK del usuario)

1. **El reparto y las filas a la vez son dos cosas.** El archivo de filas fija en cuántos **grupos** se parte cada lado (`grupos`, el N por omisión, se fija tras medir). `RED_FILAS` dice **cuántos contenedores corren a la vez** (1 a `grupos`); si es menor, los grupos esperan turno. Así las fotos salen iguales con `RED_FILAS=1` (otra sesión corriendo, Docker en 15,5 GB) que con 3: cada grupo siempre ve los mismos datos. Si se partiera distinto según `RED_FILAS`, una base sacada con 3 no serviría para comparar con 1. `RED_GRUPOS` cambia el reparto solo para medir (la base anota con qué reparto salió y avisa si no coincide).
2. **Reparto por tiempo medido:** cada pieza lleva sus minutos (de `red-alumna-2.log`, la tabla del informe) y se reparte con «la más larga al grupo más corto» (empates por nombre). Mismo archivo y mismo N, mismos grupos, siempre. Cada corrida guarda sus tiempos en `TIEMPOS.json`; `pnpm red <lado> --repartir` sugiere minutos nuevos, pero el archivo solo cambia a mano y con commit, y eso pide base nueva.
3. **Piezas: archivos de capturas**, con sus dos anchos juntos (celular antes que computadora, como hoy). El panel tiene un solo archivo (`capturas-panel.spec.ts`), así que por archivo queda en **1 grupo**: usa las mismas herramientas (`--solo`, `--aceptar`, la tabla por grupo), sin partirse. Partirlo por proyecto ahorraría menos de 1 min y cambiaría fotos (`telefono` ya no vería lo que deja `computadora`); por eso no va. Con 4 grupos la alumna casi no gana sobre 3: `capturas-2d` (8 min) no se parte y sigue siendo el grupo más largo. Lo medimos igual, como pediste.
4. **Archivo nuevo de capturas:** lo que no esté en la lista va a un grupo «resto» que corre al final, en su propio contenedor, y la corrida avisa que hay que darle sus minutos en el archivo de filas.
5. **`--solo <patrón>`:** primero pregunta en la máquina, con `playwright test --list --grep`, qué archivos tienen esas pruebas, y solo arranca sus grupos, cada uno con `--grep`. Las demás capturas de `fidelidad/despues` no se tocan; la comparación usa solo las capturas de esta corrida, contra las de la base con el mismo nombre. **Ojo:** una prueba que depende de otra anterior del mismo archivo (cancelar después de reservar) puede salir distinta sola. Lo dice el aviso al terminar; la corrida completa sigue siendo la que manda.
6. **`--aceptar`:** lee `test-results-hora/ULTIMA-<lado>.json` (lo escribe cada corrida: commit, cambios sin commit, reparto, modo, patrón, si las pruebas pasaron y qué capturas sacó). Se niega si la última corrida falló o no existe. Si la corrida fue completa, cambia la base entera; si fue `--solo`, cambia solo esas capturas. Escribe `COMMIT.txt` al día: commit, cambios sin commit y reparto, y en `--solo`, el renglón de lo que se aceptó encima. Nunca corre pruebas.
7. **Instalar una vez:** antes de los grupos, un contenedor solo instala (`SOLO_INSTALAR=1`); los grupos arrancan con `SIN_INSTALAR=1` y comparten el volumen de `node_modules` de la carpeta, sin pisarse.
8. **Ctrl+C (Windows):** `red.cjs` no mata a sus hijos (en Windows `kill` corta `e2e-hora.cjs` de golpe y deja suelto su `docker run`). El Ctrl+C de la consola ya llega a cada `docker run`, y de ahí al trap de `correr.sh`; `red.cjs` anota que se interrumpió, espera a todos, como respaldo hace `docker stop` por nombre, y ni junta ni compara.
9. **Memoria:** antes de lanzar, cuenta los contenedores `luma-e2e-hora-*` de **otras** carpetas y baja el tope a `RED_FILAS` menos esos (mínimo 1), y lo dice. Tras medir, cada contenedor lleva `--memory=<tope medido + margen>`: si uno se pasa, cae solo ese y no el de otra sesión.
10. **Restos de otra corrida:** `red.cjs` borra `test-results-hora/` entero antes de lanzar y junta solo los grupos que lanzó. `ULTIMA-<lado>.json` se escribe después y vive ahí. `TIEMPOS-<lado>.json` va en `fidelidad/tiempos/` (fuera de `despues` y de `base`) y solo se escribe en corridas completas, sin contar `alumna.setup.ts`.
11. **Fallos:** cada grupo escribe su registro en `test-results-hora/f<n>.log` y su salida en la pantalla, con `[f<n>]` delante. Al final sale una tabla por grupo (minutos, estado y pruebas falladas) y, si alguno falló, las últimas 40 líneas de su registro. Si dos grupos sacan la misma captura, la corrida falla.
12. **Base de partida:** este worktree no tiene base. Antes de cambiar nada, saco con la red de hoy `pnpm red alumna --base` y `pnpm red panel --base` en `6ece967`. Es la referencia «en fila»; no reemplaza la base de ninguna otra carpeta.

## Archivos

- Crear `scripts/red-filas.cjs`: el archivo de filas. Trae los datos (archivos y minutos por lado, `grupos`) y la lógica pura: `repartir`, `argumentosDeGrupo`, `grupoResto`, `sugerirMinutos`.
- Crear `tests/red-filas.test.ts`: Vitest de la lógica pura. Es la única prueba nueva y no toca las de la app.
- Modificar `scripts/e2e-hora.cjs`: `RED_FILA` (nombre del contenedor con `-f<n>` y salida en `test-results-hora/f<n>`), salta su chequeo de «uno por carpeta» cuando lo lanza la red, y pasa `SOLO_INSTALAR`, `SIN_INSTALAR`, `PLAYWRIGHT_JSON_OUTPUT_FILE` y `RED_MEMORIA` (como `--memory`).
- Modificar `scripts/e2e-hora/correr.sh`: con `SOLO_INSTALAR=1` termina tras instalar; con `SIN_INSTALAR=1` se salta la instalación; borra solo su `/salida` (ya es por fila).
- Modificar `scripts/red.cjs`: grupos a la vez con tope `RED_FILAS`, juntar, comparar, `--solo`, `--aceptar`, `--repartir`, `ULTIMA.json`, `TIEMPOS.json` y el reparto en `COMMIT.txt`.
- README, «Pruebas a otra hora»: un párrafo con el uso nuevo.

## Tandas

- **Tanda A:** tarea 0, la base de partida, mientras se programa la tarea 1 (no se tocan).
- **Tanda B:** tarea 1 (`red-filas.cjs` y su prueba) y tarea 2 (`e2e-hora.cjs` y `correr.sh`), a la vez: archivos distintos.
- **En fila:** tarea 3 (`red.cjs`, usa las dos), 4 (medir), 5 (comprobar), 6 (`--solo`), 7 (`--aceptar`) y 8 (cierre). Las corridas de la red de este worktree van siempre en fila entre sí.

---

### Tarea 0: base de partida en fila

- [ ] `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm -C <worktree> install --frozen-lockfile`
- [ ] Ver memoria y contenedores: `docker info --format "{{.MemTotal}}"` y `docker ps`. Anotar si otra sesión corre su red.
- [ ] `E2E_PORT=3113 pnpm -C <worktree> red alumna --base` y luego `... red panel --base`. Guardar la salida en el scratchpad (`red-alumna-fila.log`, `red-panel-fila.log`) y anotar la duración total.

### Tarea 1: archivo de filas y su lógica (con Vitest primero)

**Archivos:** crear `scripts/red-filas.cjs` y `tests/red-filas.test.ts`.

- [ ] Prueba primero (`tests/red-filas.test.ts`), y comprobar que falla:

```ts
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { repartir, argumentosDeGrupo, grupoResto, sugerirMinutos, LADOS } = require('../scripts/red-filas.cjs');

const piezas = [
  { nombre: 'a', minutos: 8 }, { nombre: 'b', minutos: 5 }, { nombre: 'c', minutos: 3 },
  { nombre: 'd', minutos: 3 }, { nombre: 'e', minutos: 1 },
];
describe('repartir', () => {
  it('la más larga al grupo más corto, siempre igual', () => {
    expect(repartir(piezas, 3)).toEqual([['a'], ['b', 'e'], ['c', 'd']]);
    expect(repartir(piezas, 3)).toEqual(repartir([...piezas].reverse(), 3));
  });
  it('con 1 grupo van todas; nunca más grupos que piezas', () => {
    expect(repartir(piezas, 1)).toEqual([['a', 'b', 'c', 'd', 'e']]);
    expect(repartir(piezas.slice(0, 2), 4)).toHaveLength(2);
  });
  it('empates por nombre', () => {
    expect(repartir([{ nombre: 'y', minutos: 2 }, { nombre: 'x', minutos: 2 }], 2)).toEqual([['x'], ['y']]);
  });
});
describe('argumentosDeGrupo', () => {
  it('alumna: sus proyectos y un filtro exacto por archivo', () => {
    expect(argumentosDeGrupo('alumna', ['capturas.alumna.ts', 'capturas-2c.alumna.ts'])).toEqual([
      '--project=alumna-preparar', '--project=alumna-telefono', '--project=alumna-computadora',
      'tests/e2e/capturas\\.alumna\\.ts$', 'tests/e2e/capturas-2c\\.alumna\\.ts$',
    ]);
  });
  it('panel: sus proyectos y su archivo', () => {
    expect(argumentosDeGrupo('panel', ['capturas-panel.spec.ts'])).toEqual([
      '--project=preparar', '--project=computadora', '--project=telefono', 'tests/e2e/capturas-panel\\.spec\\.ts$',
    ]);
  });
});
describe('grupoResto', () => {
  it('lo que no está en la lista', () => {
    expect(grupoResto('alumna', ['capturas-2d.alumna.ts', 'capturas-nueva.alumna.ts', 'capturas-comun.ts'])).toEqual(['capturas-nueva.alumna.ts']);
  });
});
describe('sugerirMinutos', () => {
  it('suma por pieza y redondea a décimas', () => {
    expect(sugerirMinutos('alumna', [
      { archivo: 'capturas-2d.alumna.ts', proyecto: 'alumna-telefono', ms: 240000 },
      { archivo: 'capturas-2d.alumna.ts', proyecto: 'alumna-computadora', ms: 246000 },
      { archivo: 'alumna.setup.ts', proyecto: 'alumna-preparar', ms: 72000 },
    ])).toEqual({ 'capturas-2d.alumna.ts': 8.1 });
  });
});
it('los datos de cada lado tienen grupos válidos', () => {
  for (const lado of Object.values(LADOS) as { grupos: number; piezas: unknown[] }[]) {
    expect(lado.grupos).toBeGreaterThanOrEqual(1);
    expect(lado.grupos).toBeLessThanOrEqual(lado.piezas.length);
  }
});
```

- [ ] `scripts/red-filas.cjs`:

```js
// Las filas de la red (pnpm red): en qué grupos fijos se parte cada lado. Los minutos son los medidos (TIEMPOS.json
// de una corrida; pnpm red <lado> --repartir los sugiere). Cambiar minutos, piezas o grupos cambia qué datos ve cada
// foto: pide base nueva. RED_FILAS (en red.cjs) solo dice cuántos grupos corren a la vez; el reparto no cambia.
const LADOS = {
  alumna: {
    grupos: 3, // se fija con la medición de la tarea 4
    proyectos: ['alumna-preparar', 'alumna-telefono', 'alumna-computadora'],
    piezas: [ // minutos de red-alumna-2.log (2026-12-08), los dos anchos juntos
      { nombre: 'capturas-2d.alumna.ts', minutos: 8.0 },
      { nombre: 'capturas-2e.alumna.ts', minutos: 5.1 },
      { nombre: 'capturas-2e-avisos.alumna.ts', minutos: 3.2 },
      { nombre: 'capturas-2f.alumna.ts', minutos: 3.0 },
      { nombre: 'capturas-2c.alumna.ts', minutos: 2.4 },
      { nombre: 'capturas-tres-puntos.alumna.ts', minutos: 1.2 },
      { nombre: 'capturas-paginas.alumna.ts', minutos: 0.9 },
      { nombre: 'capturas.alumna.ts', minutos: 0.8 },
    ],
  },
  panel: {
    grupos: 1, // un solo archivo: no se parte
    proyectos: ['preparar', 'computadora', 'telefono'],
    piezas: [{ nombre: 'capturas-panel.spec.ts', minutos: 1.3 }],
  },
};

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const filtro = (archivo) => `tests/e2e/${escapar(archivo)}$`;

/** Reparte las piezas en n grupos: la más larga al grupo con menos minutos (empates por nombre y por número de grupo). */
function repartir(piezas, n) {
  const orden = [...piezas].sort((a, b) => b.minutos - a.minutos || a.nombre.localeCompare(b.nombre));
  const grupos = Array.from({ length: Math.max(1, Math.min(n, piezas.length)) }, () => ({ minutos: 0, nombres: [] }));
  for (const p of orden) {
    const g = grupos.reduce((menor, x) => (x.minutos < menor.minutos ? x : menor));
    g.minutos += p.minutos;
    g.nombres.push(p.nombre);
  }
  return grupos.map((g) => g.nombres.sort((a, b) => a.localeCompare(b)));
}

/** Los argumentos de `playwright test` para un grupo de un lado. */
function argumentosDeGrupo(lado, nombres) {
  return [...LADOS[lado].proyectos.map((p) => `--project=${p}`), ...nombres.map(filtro)];
}

const DE_CAPTURAS = { alumna: /^capturas.*\.alumna\.ts$/, panel: /^capturas.*\.spec\.ts$/ };

/** Archivos de capturas del lado que no están en la lista (van a un grupo «resto», al final). */
function grupoResto(lado, archivos) {
  const conocidas = new Set(LADOS[lado].piezas.map((p) => p.nombre));
  return archivos.filter((a) => DE_CAPTURAS[lado].test(a) && !conocidas.has(a)).sort();
}

/** Minutos por archivo de capturas a partir de las duraciones de una corrida ({archivo, proyecto, ms}); sin los de preparar. */
function sugerirMinutos(lado, duraciones) {
  const suma = {};
  for (const d of duraciones) {
    if (!DE_CAPTURAS[lado].test(d.archivo)) continue;
    suma[d.archivo] = (suma[d.archivo] ?? 0) + d.ms;
  }
  return Object.fromEntries(Object.entries(suma).map(([k, ms]) => [k, Math.round(ms / 6000) / 10]));
}

module.exports = { LADOS, DE_CAPTURAS, repartir, argumentosDeGrupo, grupoResto, sugerirMinutos };
```

- [ ] `pnpm vitest run tests/red-filas.test.ts`: pasa. `pnpm lint` y `pnpm tsc --noEmit`: limpios.
- [ ] Commit: «Red: archivo de filas con el reparto por tiempo medido».

### Tarea 2: `e2e-hora.cjs` y `correr.sh` por fila

**Archivos:** `scripts/e2e-hora.cjs`, `scripts/e2e-hora/correr.sh`.

- [ ] `e2e-hora.cjs`: `const fila = process.env.RED_FILA ?? ''` (por ejemplo `f2` o `instalar`). Con `fila`:
  - la salida va a `test-results-hora/<fila>`;
  - el nombre es `luma-e2e-hora-<carpeta>-<fila>-<Date.now()>`;
  - no revisa «ya corre una de esta carpeta» (lo revisa `red.cjs` una vez, antes de lanzar);
  - no construye la imagen (la construye `red.cjs` una vez, con `RED_IMAGEN_LISTA=1`).
  
  Sin `fila`, todo queda como hoy. Pasa además `-e SOLO_INSTALAR -e SIN_INSTALAR -e PLAYWRIGHT_JSON_OUTPUT_FILE`, y `--memory=$RED_MEMORIA` si viene.
- [ ] `correr.sh`: tras `pnpm install`, `if [ "${SOLO_INSTALAR:-}" = 1 ]; then exit 0; fi`; el bloque de instalar va dentro de `if [ "${SIN_INSTALAR:-}" != 1 ]`.
- [ ] Comprobación a mano: `pnpm test:e2e:hora "2026-12-09 11:00" --project=preparar` (sin fila) sigue igual; con `RED_FILA=instalar SOLO_INSTALAR=1` instala y sale con 0.
- [ ] Commit: «Red: el contenedor de otra hora puede correr como fila».

### Tarea 3: `red.cjs` con grupos a la vez

**Archivo:** `scripts/red.cjs` (se reescribe; mismo uso de hoy más las banderas nuevas).

- [ ] Uso: `pnpm red panel|alumna [--base [--forzar]] [--solo <patrón>] [--aceptar] [--repartir]`. Entre sí se excluyen `--aceptar`, `--repartir` y una corrida, y `--solo` con `--base`.
- [ ] Reparto: `n = Number(process.env.RED_GRUPOS ?? LADOS[cual].grupos)`. Los grupos son `repartir(piezas, n)`, más uno «resto» si `grupoResto` devuelve algo (lista de `tests/e2e`). `idReparto` = texto de los grupos, por ejemplo `capturas-2d.alumna.ts | capturas-2c.alumna.ts+… | …`. Tope a la vez: `RED_FILAS` (3 por omisión, del 1 a los grupos), menos los contenedores `luma-e2e-hora-*` de otras carpetas (decisión 9). Antes de lanzar se borra `test-results-hora/` (decisión 10).
- [ ] Antes de lanzar: Docker responde; no hay contenedores `luma-e2e-hora-<carpeta>-*`; imagen construida una vez; un contenedor `RED_FILA=instalar SOLO_INSTALAR=1` que debe salir con 0.
- [ ] Lanzar con `spawn` (no `spawnSync`), hasta `RED_FILAS` a la vez. A cada uno se le pasa `RED_FILA=f<i>`, `RED_IMAGEN_LISTA=1`, `SIN_INSTALAR=1`, `CAPTURAS=1`, `TRES_PUNTOS=1`, sin `CAP_SALIDA`, y `--reporter=list,json` con `PLAYWRIGHT_JSON_OUTPUT_FILE=/salida/informe.json`. Su salida va a la pantalla con `[f<i>] ` delante y a `test-results-hora/f<i>.log`. Ctrl+C como dice la decisión 8.
- [ ] Al terminar todos: una tabla con grupo, archivos, minutos, estado y pruebas falladas (de su `informe.json`). Si alguno falló, `tail -40` de su registro y se sale con 1 sin comparar, pero `ULTIMA-<lado>.json` queda con `pruebasOk: false`.
- [ ] Juntar `test-results-hora/f*/fidelidad/` en `test-results-hora/fidelidad/`; si un nombre ya existe, falla y dice qué grupos chocan. Luego lo de hoy: copiar a `despues` (o a `base` con `--base`), `COMMIT.txt` con un tercer renglón `reparto: <n> grupos: <idReparto>`, y comparar con `TOLERANTE=0 MAX_PIXELES=0`. Si el reparto de `COMMIT.txt` de la base es distinto del de esta corrida, lo avisa antes de comparar.
- [ ] Escribir `test-results-hora/ULTIMA-<lado>.json` y, solo en corridas completas, `fidelidad/tiempos/TIEMPOS-<lado>.json` (duración por archivo y proyecto, del `informe.json` de cada grupo).
- [ ] `--repartir`: lee `TIEMPOS-<lado>.json`, imprime `sugerirMinutos` y el reparto que daría para 1 a 4 grupos. No escribe nada.
- [ ] Pruebas cortas de humo: `pnpm red panel` (1 grupo) corre, junta y compara; dos corridas seguidas no chocan con los restos; con `RED_GRUPOS=2`, la alumna lanza dos filas y lo dice en la tabla.
- [ ] Commit: «Red: cada lado en grupos fijos que corren a la vez».

### Tarea 4: medir y proponer N

- [ ] Por cada medición, en otra terminal: `docker stats --no-stream --format "{{.Name}};{{.MemUsage}};{{.CPUPerc}}"` cada 5 s a un archivo del scratchpad (un ciclo en Bash con `run_in_background`).
- [ ] `RED_GRUPOS=1 RED_FILAS=1`, `RED_GRUPOS=3 RED_FILAS=3` y `RED_GRUPOS=4 RED_FILAS=4`, una vez cada una, en la red de la alumna. Antes de cada una: `docker ps`. Si corre otra red de otra sesión, se dice y esa medición se repite.
- [ ] Tabla para el usuario: tiempo total, memoria máxima y procesador máximo y promedio de cada contenedor, más la memoria máxima sumada. Con eso propongo `grupos` de la alumna, `RED_FILAS` por omisión y el `--memory` de cada contenedor. **Se espera su OK** y luego se fija en `red-filas.cjs`, con commit.

### Tarea 5: ¿cambian las fotos?

- [ ] `pnpm red alumna` (grupos elegidos) contra la base en fila de la tarea 0. Si hay diferencias, se enseñan con su `-diff.png` y su porqué (qué dato dejaba otro archivo), y **no se saca base nueva sin el OK**. Con el OK: `pnpm red alumna --base --forzar`, o `--aceptar` cuando exista.
- [ ] Lo mismo con el panel.

### Tarea 6: `--solo`

- [ ] En `red.cjs`: `--solo <patrón>` corre en la máquina `playwright test --list --grep <patrón> --reporter=json` con los proyectos del lado (y `CAPTURAS=1`) y saca los archivos **de capturas** (`DE_CAPTURAS`) que tienen pruebas; los de preparar y las pruebas que no son de capturas se ignoran. Arranca solo los grupos que los tienen, con `--grep <patrón>` además de sus argumentos. Si ninguno coincide, sale con 2.
- [ ] Comparar solo lo de esta corrida: copia a una carpeta temporal las capturas de la base con el mismo nombre, compara esa carpeta contra lo capturado y pasa a `fidelidad/despues/<lado>` solo esos archivos. Las diferencias van a `fidelidad/despues-diff/<lado>-solo`. Al final, el aviso de la decisión 5.
- [ ] Prueba de humo: `pnpm red alumna --solo "Mis clases"` arranca solo los grupos con esas pruebas y compara solo sus capturas.
- [ ] Commit: «Red: --solo repite y compara solo unas pruebas».

### Tarea 7: `--aceptar`

- [ ] En `red.cjs`, como dice la decisión 6, sin lanzar Docker. Imprime cuántas capturas pasaron a base y el `COMMIT.txt` nuevo.
- [ ] Prueba de humo en una copia: `--aceptar` tras una corrida completa deja la base igual a `despues`; tras un `--solo`, solo cambian esas capturas; con `pruebasOk: false`, se niega.
- [ ] Commit: «Red: --aceptar pasa a base la última corrida».

### Tarea 8: comprobación y cierre

- [ ] Tres vueltas seguidas de `pnpm red alumna` (una de ellas con `RED_FILAS=1`, para comprobar la decisión 1) y tres de `pnpm red panel`: 0 diferencias en las seis.
- [ ] README, «Pruebas a otra hora»: grupos, `RED_FILAS`, `RED_GRUPOS`, `--solo`, `--aceptar`, `--repartir`, que una base sacada en fila no sirve para comparar por grupos, `MSYS_NO_PATHCONV=1` en Git Bash si el patrón empieza con `/`, y la forma de PowerShell (`$env:RED_FILAS=1`). Commit.
- [ ] `pnpm tsc --noEmit`, `pnpm lint`, `pnpm vitest run`: limpios.
- [ ] Revisión final de la rama (Opus high, agente aparte).
- [ ] `RUTA-EJECUCION-2.md`, regla «Herramientas de la red»: hecho, con el commit, el N y `RED_FILAS` elegidos, y el aviso de que cada sesión saca su base nueva por grupos al traer `reservas-2`. Pedir OK para unir.
