# Pruebas sin fecha: barrido de la siembra y CI a fecha fija

Sesión «Pruebas sin fecha», 2026-12-19. Rama `reservas-pruebas-fecha`, salida de `reservas-2` 2e4bffb2. Propuestas 2 y 3 de
`luma-docs/research/revisiones/pruebas-causas-2026-12-19.md`: la CI sale roja porque `scripts/e2e-prepare.ts` arma los datos con
la fecha real y la CI corre a la hora real (unos 27 arreglos del 5 al 19 de diciembre).

## Lo medido antes de planear

- Una siembra (`tsx scripts/e2e-prepare.ts`) tarda 11 s en Linux (contenedor de `scripts/e2e-hora`, 4 núcleos) y 26 s en Windows;
  cuatro a la vez, 15 s. En las máquinas de GitHub (4 núcleos, más lentas) se calcula de 15 a 25 s cada una.
- Escribe todo relativo a la carpeta donde corre: `drizzle/` (migraciones, `src/db/migrate.ts`), `.pglite-e2e`, `.fotos-e2e`,
  `tests/e2e/fixtures` y `tests/e2e/.auth`. Para correr varias a la vez, cada una necesita su copia del repo; `node_modules`
  puede ser un enlace al de la raíz (probado).
- libfaketime: el paquete de Ubuntu noble `libfaketime_0.9.10-2.1_amd64.deb` (sha256
  `25fc8987f1f700c58603f68edd93ac03a1b7dea35da1e84509f29f444d5b11e9`, 43 KB) trae el mismo `libfaketime.so.1` que la imagen de
  `scripts/e2e-hora/Dockerfile`, byte por byte (sha256 `7ac8a1cd…`). La imagen de Playwright de la CI ya trae `curl`, `dpkg-deb`
  y la zona `America/Cancun`: la librería se baja dentro del contenedor, sin `apt-get` ni imagen nueva.
- La CI de hoy tarda unos 18 min y las 20 máquinas van llenas del minuto 1 al 12 (CI y Red juntas); del 13 en adelante sobran.
  Cualquier trabajo que entre a la fila antes que los cortos los retrasa.
- **Ya salió una falla**: la siembra se rompe el martes 2026-12-22 a las 20:30 (`scripts/e2e-inicio.ts:136-139` elige las 22:30
  para la clase cancelada de Andrea y otra parte de la siembra ya puso una clase a esa hora: `class_session_start_idx`).

## Parte 2: barrido de la siembra (Sonnet medium)

1. **`scripts/e2e-hora/libfaketime.sh <carpeta>`**: deja `<carpeta>/libfaketime.so.1`. Si ya está, no hace nada. Baja el `.deb` de
   `http://azure.archive.ubuntu.com/ubuntu/pool/universe/f/faketime/` (el espejo de las máquinas de GitHub) y, si falla,
   de `http://archive.ubuntu.com/ubuntu/pool/universe/f/faketime/` (`curl --fail --silent --show-error --retry 3 --max-time 30`),
   comprueba el sha256 de arriba (si no coincide, sale con error), lo abre con `dpkg-deb -x` en una carpeta temporal y copia
   `usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1`. Comentario: es el mismo paquete que la imagen, por qué http basta
   (el sha256 lo protege) y que al cambiar de versión se cambian nombre y sha256 juntos.
2. **`scripts/e2e-hora/a-la-hora.sh "<AAAA-MM-DD HH:MM[:SS]>" <comando…>`**: corre el comando a esa hora de Cancún con el reloj
   corriendo desde ahí, igual que `correr.sh`. Revisa la hora con la misma expresión que `e2e-hora.cjs`; calcula el desfase con
   `TZ=America/Cancun date -d "$HORA" +%s` menos `date +%s` justo antes de lanzar; exporta `TZ=America/Cancun`,
   `FAKETIME_DONT_FAKE_MONOTONIC=1`, `FAKETIME_FORCE_MONOTONIC_FIX=0`, `FAKETIME_DONT_RESET=1`, `NO_FAKE_STAT=1`,
   `FAKETIME=+N` o `-N` y `LD_PRELOAD=${LIBFAKETIME:-/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1}` (si el archivo no
   existe, error claro); luego `exec "$@"`. Comentario: los valores son los del `Dockerfile` y `correr.sh`; si cambian allá,
   cambian aquí. Sin tocar `correr.sh`, `Dockerfile` ni `e2e-hora.cjs`.
3. **`scripts/siembra-barrido.cjs`** (CommonJS como `red.cjs`, con su `eslint-disable` de `require`): corre la siembra en cada
   combinación y dice cuáles fallan.
   - Opciones: `--variante normal|abre30|sin-domingo` (repetible; sin ella, las tres), `--desde AAAA-MM-DD` (por omisión, hoy en
     Cancún), `--dias 7`, `--horas 08:30,13:00,20:30,23:40`, `--a-la-vez N` (por omisión `os.availableParallelism()`). Uso
     equivocado: mensaje y salida 2. Fuera de Linux: mensaje (libfaketime es de Linux; aquí se corre en el contenedor) y salida 2.
   - Variantes: `normal` sin variables; `abre30` con `E2E_ABRE_DIAS=30`; `sin-domingo` con `E2E_SIN_DOMINGO=1`. A cada corrida se
     le quitan del entorno heredado `E2E_ABRE_DIAS`, `E2E_SIN_DOMINGO` y toda `CAPTURAS*`, y se le pone solo lo de su variante.
   - Combinaciones: cada día de `--desde` a `--desde + dias - 1` por cada hora por cada variante (7 × 4 × 3 = 84 con todo).
   - Carpetas: `N` copias del repo en `os.tmpdir()/siembra-barrido-<pid>/c<k>` con `fs.cpSync` y un filtro que deja fuera, en la
     raíz, `node_modules`, `.git`, `.next`, `.pglite*`, `.fotos*`, `test-results*`, `playwright-report`, `fidelidad` y
     `.publicar-simulado*`; luego `node_modules` como enlace (`symlinkSync(..., 'dir')`) al de la raíz. Cada carpeta corre una
     combinación a la vez (la siembra borra y rehace su base). Al terminar se borra todo, también con Ctrl+C.
   - Cada corrida: `bash <raíz>/scripts/e2e-hora/a-la-hora.sh "<fecha> <hora>" <raíz>/node_modules/.bin/tsx scripts/e2e-prepare.ts`
     con `cwd` en su copia; salida y error a un registro por combinación; tope de 180 s (si se pasa, se mata y cuenta como falla).
   - Al final: cuántas pasaron y fallaron y cuánto tardó todo. Por cada falla: variante, fecha con su día en español, hora y la
     primera línea que explique (la primera con `Error` o, en un error de Postgres, su `detail:`), un `::error::` con eso y las
     últimas 60 líneas del registro dentro de `::group::…::endgroup::`. Con `GITHUB_STEP_SUMMARY`, una tabla en markdown con las
     fallas (o «84 de 84 pasaron»). Sale con 1 si alguna falló.
4. **`.github/workflows/ci.yml`**, trabajo nuevo `siembra` con nombre `siembra a otras horas (${{ matrix.variante }})`:
   `needs: [ya-probado, revisar]`, `if: ${{ !cancelled() && needs.ya-probado.outputs.corrida == '' }}`, `runs-on: ubuntu-latest`
   (en la máquina, sin contenedor), `timeout-minutes: 15`, matriz `variante: [normal, abre30, sin-domingo]` con `fail-fast: false`.
   Pasos: checkout, pnpm, setup-node con caché, `pnpm install --frozen-lockfile`, `bash scripts/e2e-hora/libfaketime.sh
   "$RUNNER_TEMP/faketime"`, y `node scripts/siembra-barrido.cjs --variante ${{ matrix.variante }}` con
   `LIBFAKETIME: ${{ runner.temp }}/faketime/libfaketime.so.1`. Comentario en el trabajo: qué prueba; que espera a «revisar»
   solo para entrar a la fila después de los cortos (así no les quita máquina y corre en el final, cuando sobran); que con
   `!cancelled()` corre aunque «revisar» falle; y que la ventana es de hoy a 6 días, así que un verde puede caducar.
5. **`README.md`**, en «Pruebas a otra hora», un párrafo corto: qué hace el barrido, que corre en la CI y cómo correrlo aquí en
   el contenedor (el comando de `docker run` con la imagen `luma-e2e-hora:<versión>`, `--entrypoint bash`, el código de solo
   lectura copiado a `/app` como en `correr.sh` y `node scripts/siembra-barrido.cjs …`).

Comprobar: `pnpm lint` y `pnpm exec tsc --noEmit` en verde; `bash -n` de los dos `.sh`; el YAML se lee bien (por ejemplo con
`node -e` y el paquete `yaml` si está en `node_modules`); un barrido chico en el contenedor (`--dias 1 --horas 08:30,20:30
--variante normal`) para ver que la tabla y el error salen. El barrido completo en Linux lo corre la sesión. Commits en español,
sin coautor, con `git add` de cada archivo por su nombre (la sesión tiene otros archivos abiertos en el mismo worktree).

## Parte 3: el navegador de la CI a fecha fija y la corrida de noche (Opus high, la sesión)

1. `ci.yml` acepta `workflow_call` con `hora` (texto; vacío: `RED_HORA` de `scripts/red.cjs`) y `noche` (booleano).
   - «imagen de Playwright» saca también la hora: `inputs.hora` o `RED_HORA` leída de `red.cjs` (si no la encuentra, error).
   - `navegador` y `navegador-corto` bajan libfaketime (`libfaketime.sh`), revisan que el certificado de Google Fonts valga a esa
     hora (si no, error que dice mover `RED_HORA`: con la letra de reemplazo fallan las pruebas que miden texto) y corren
     `playwright test` dentro de `a-la-hora.sh`. El resumen de cada trabajo dice la hora.
   - Con `noche`: no corren «revisar» ni «pruebas» (no cambian con la hora); la concurrencia va en otro grupo para no cancelar ni
     ser cancelada por la CI de la misma rama.
2. `hora.yml`: `schedule` diario (02:30 de Cancún) que despacha `hora.yml` en `reservas-2` con `noche=true`; el modo noche calcula
   la hora (el día de hoy en Cancún y una de las cuatro horas difíciles, que cambia cada 7 días: en 28 noches, cada día de la semana
   con cada hora) o toma `hora` si se da, y llama a `ci.yml`. Así los resultados quedan en el commit de `reservas-2`, no en el de
   `main`. **El `schedule` solo corre desde `main`**: queda anotado, no se pasa a `main` en esta sesión. Se prueba despachando a mano
   el modo noche en esta rama.

## Lo que se espera que cueste en la CI

- Parte 2: 3 máquinas de 3 a 5 min (unos 12 a 15 min de máquina), en el final de la corrida: no debería alargarla.
- Parte 3: bajar libfaketime y revisar el certificado, unos segundos por trabajo; el reloj corrido no se ha visto que alente a
  Chromium en la Red. Se mide contra la corrida 50466525866 (18,1 min).
