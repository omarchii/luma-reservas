# El día del cambio: de Acuity a LÜMA

Esta guía es para quien corre la importación (el programador), la noche del 29 de diciembre. Sigue los pasos en orden. Cada paso dice qué hacer, qué mirar y cuándo detenerse.

En los ejemplos:

- el corte es el **2026-12-30** (el primer día en LÜMA);
- la carpeta de los datos es `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29`;
- los correos son inventados (`ana@ejemplo.mx`).

Cambia la fecha y la carpeta por las del día.

## Reglas que no se rompen

1. **Los datos de las alumnas nunca entran al repo.** Viven en `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\<fecha>\`. Los comandos se niegan a leer o escribir dentro del repo.
2. **Las llaves del API de Acuity van solo en la consola** (`ACUITY_USER_ID` y `ACUITY_API_KEY`), nunca en el `.env` del repo. Al cerrar la consola se borran.
3. **A producción solo se llega con `USAR_URL_PUBLICA=1`.** Nunca con un túnel que escuche en `localhost` (`railway connect`, un reenvío de puerto o parecido), y menos con `acuity:aplicar`: con un túnel así, los comandos creen que la base es local y ningún guardia lo distingue, así que `acuity:aplicar` no pide `--produccion` ni confirmar.
4. **Mientras corre `acuity:sacar`, nadie reserva en Acuity.** El comando lee primero los paquetes y después las citas. Una reserva hecha a media extracción contaría dos veces.
5. **No cierres la consola mientras corre `acuity:aplicar`.** Tarda de 10 a 15 minutos con unas 400 reservas.
6. **No se aplica con pendientes.** Si el seco dice «Pendientes: N», se resuelven antes.

## Cómo se escriben los comandos

Todo se corre en **PowerShell**, desde la carpeta del sistema de reservas (`C:\Users\OMARCHI\Documents\Developer\luma\reservas`), con la misma versión que está en producción. Para tenerla:

1. En Railway › app › Deployments, el despliegue activo dice su commit (por ejemplo, `1a2b3c4`).
2. En la consola, con ese commit:

   ```powershell
   git fetch origin
   git switch --detach 1a2b3c4
   npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm install --frozen-lockfile
   ```

Cada comando empieza igual:

```powershell
npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:seco --help
```

Los que tocan producción van además dentro de `railway run --service app --` (paso 4). Todos tienen `--help`: `acuity:sacar`, `acuity:seco`, `acuity:aplicar`, `acuity:cuadre` y `acuity:comparar`.

**Donde la guía dice `<algo>`, cambia todo, también los signos `<` y `>`.** PowerShell no acepta `<` en un comando. Por ejemplo, `--plan <código del plan>` se escribe `--plan 9f3c…` (el código completo).

## Antes del día (del 23 al 27)

1. **Ensayo general.** Una sesión de código corre todo con el export real sobre una copia de producción: seco, decisiones, aplicar, cuadre, y abrir la app con 3 cuentas importadas. Lo que salga ahí se corrige antes del 29.
2. **Lo que hay que confirmar con el primer `acuity:sacar` real.** Ver la sección del mismo nombre, al final.
3. **Las dueñas cierran, a más tardar el 27:**
   - `mapa-paquetes.csv`: qué es cada producto de Acuity en LÜMA;
   - `decisiones.csv`: los tipos de cita que son clases de grupo y el mapa de horas (paso 3);
   - el horario de enero en el panel.
4. **La versión con el importador ya está en producción.** Sin ella, faltan sus tablas y `acuity:aplicar` falla. Debe traer también «Entra con un código» (ya está en `main`), que es como entran las alumnas importadas. En tu computadora, la carpeta `reservas` tiene la misma versión y sus dependencias instaladas («Cómo se escriben los comandos»).
5. **La recuperación a un punto en el tiempo está encendida:** Railway › Postgres › Backups. Confírmalo con los ojos, no lo supongas. Si no lo está, el paso 8 pide un respaldo a mano antes de aplicar.
6. **La herramienta de Railway, instalada y ligada:**

   ```powershell
   npm i -g @railway/cli
   railway login
   railway link
   railway status
   ```

   En `railway link` escoge el proyecto de LÜMA y el ambiente de producción. `railway status` debe decir ese proyecto y ese ambiente. Vuelve a correr `railway status` el 29, antes del paso 4.

## Paso 1 · Congelar Acuity (dueñas, el 29 después de la última clase)

Esto es **T0**. Desde aquí, nada cambia en Acuity hasta que termine la importación.

1. En Acuity, apagar:
   - la venta de paquetes;
   - que las clientas reserven;
   - que las clientas cambien o cancelen.

   **Los botones exactos de Acuity se confirman con las dueñas** antes del 29, y se escriben aquí.
2. El estudio manda su mensaje a las alumnas en T0, la tarde del 29: «desde mañana reservas en la app». Los avisos de siempre del sistema (el paquete que vence, el recordatorio de la clase) se dejan salir esa noche.

## Paso 2 · Sacar los datos de Acuity

1. Crea la carpeta del día, vacía: `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29`. El comando no escribe en una carpeta que ya tiene estos archivos.
2. Pon las llaves en la consola. Salen de la sección del API en Acuity (las dueñas confirman dónde, junto con su plan). **No las escribas dentro del comando**: quedarían en el historial de PowerShell. Pídelas con `Read-Host`, que no las guarda (la llave, además, no se ve al escribirla):

   ```powershell
   $env:ACUITY_USER_ID = Read-Host 'Id de usuario de Acuity'
   $llave = Read-Host 'Llave del API de Acuity' -AsSecureString
   $env:ACUITY_API_KEY = [System.Net.NetworkCredential]::new('', $llave).Password
   Remove-Variable llave
   ```
3. Confirma que nadie reserva en Acuity (paso 1).
4. Corre:

   ```powershell
   npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:sacar --carpeta C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --corte 2026-12-30 --tipos-grupo "Clase Reformer|Reformer Principiantes" --ilimitados "Ilimitado"
   ```

   - `--tipos-grupo`: los tipos de cita de Acuity que son clases de grupo, separados por `|`. Los nombres son de ejemplo: van los de Acuity, tal cual.
   - `--ilimitados`: los productos de Acuity que son ilimitados, tal cual se llaman allá. Hoy se dicen a mano (ver «Lo que hay que confirmar»).
   - `--hasta`: no hace falta. Sin él, trae las citas hasta el corte más 365 días, para no dejar fuera las de febrero en adelante.
   - `--corte` (y `--hasta`, si lo pones) debe ser un día real escrito `2026-12-30`; `--hasta` no puede ser antes del corte. Si no, se niega antes de llamar a Acuity.
5. Al terminar dice: «Listo (2026-12-30 a 2027-12-30, …): N clientas, N códigos, N citas, N avisos». En la carpeta quedan `clientas.csv`, `paquetes.csv`, `reservas.csv`, `avisos.txt` y la carpeta `crudo` (lo que dio Acuity, tal cual). No escribe `mapa-paquetes.csv` ni `decisiones.csv`: se copian en el paso 3.
6. Lee `avisos.txt`. El más importante: «El código … tiene saldo en N tipos de grupo y se sumaron». **Cada aviso de bolsa compartida se cuadra contra la pantalla de ese paquete en Acuity**: si allá dice menos clases que la suma, es la misma bolsa: corrige a mano `restantes` de ese código en `paquetes.csv` con lo que dice Acuity antes de seguir. **Ábrelo con el Bloc de notas** (`notepad <carpeta del día>\paquetes.csv`), **nunca con Excel**: al guardar, Excel puede cambiar fechas, ceros a la izquierda y acentos.
7. Borra las llaves de la consola:

   ```powershell
   Remove-Item Env:ACUITY_API_KEY, Env:ACUITY_USER_ID
   ```

**Sin API (camino B):** se usan los CSV de Acuity y una hoja de saldos llenada a mano desde la pantalla de cada paquete, **después de T0**. Todavía no hay comando para armar los archivos de este camino (sería `acuity:normalizar`, la tarea T11b, y no existe): se hace solo si el estudio no tiene API, y eso hay que saberlo antes del 23.

## Paso 3 · Poner las decisiones en la carpeta

Copia a la misma carpeta los dos archivos de las dueñas: `mapa-paquetes.csv` y `decisiones.csv`. Sin ellos, el seco no arranca.

`decisiones.csv` lleva cuatro columnas: `caso, clave, decision, dato`. Los casos:

| caso | clave | decision | dato | Para qué |
|---|---|---|---|---|
| `tipo_grupo` | el tipo de cita de Acuity | (vacío) | (vacío) | Cuáles citas son clases de grupo. Los mismos de `--tipos-grupo`. Sin ninguno, el seco se niega. |
| `hora` | `lunes 07:00` | (vacío) | `08:00` | Una hora de Acuity que en LÜMA es otra. |
| `correo` | un código o un `id_acuity` | (vacío) | `ana@ejemplo.mx` | El correo de una clienta que no lo trae. |
| `par` | los dos correos (ver abajo) | `juntar` o `separadas` | con `juntar`, el correo que se queda | Dos cuentas que pueden ser la misma persona. |
| `codigo` | el código del paquete | `de_quien_reserva` o `de_quien_compro` | con `de_quien_reserva`, el correo de quien se queda el paquete (si lo usan dos) | Un paquete que usó otra persona. |
| `cuenta_existente` | el correo de la cuenta | `no_traer` | (vacío) | Una cuenta desactivada en LÜMA que no se trae. Para traerla, se reactiva antes en el panel. |

En `par`, la clave son los dos correos separados por una barra vertical, sin espacios ni barra invertida. Un renglón así:

```
par,ana@ejemplo.mx|ana.p@ejemplo.mx,juntar,ana@ejemplo.mx
```

## Paso 4 · Abrir el camino a producción

1. `railway status` debe decir el proyecto de LÜMA y el ambiente de producción.
2. En Railway › Postgres › Settings › Networking, enciende el acceso público (**Add Public Access**) solo por esta noche.
3. En la **app** de Railway, agrega la variable `DATABASE_PUBLIC_URL=${{Postgres.DATABASE_PUBLIC_URL}}`. Nunca en las variables de Postgres. Al guardar una variable, Railway vuelve a desplegar la app: espera a que el despliegue quede activo.
4. En la consola:

   ```powershell
   $env:USAR_URL_PUBLICA = '1'
   ```

No uses `railway connect` ni un túnel en `localhost` (regla 3).

Desde aquí, los comandos que tocan la base van así:

```powershell
railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:seco …
```

## Paso 5 · El seco

El seco **no escribe nada en la base**: solo lee y arma el plan.

```powershell
railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:seco --datos C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --corte 2026-12-30
```

Imprime la carpeta del informe (`informe-<hora>` dentro de la carpeta del día), los conteos, los pendientes y el **código del plan**.

Si sale una lista de errores (una columna que falta, una fecha que no existe, «El código … ya se trajo en la corrida del …»), corrige lo que dice y vuelve a correrlo. Nada se escribió.

## Paso 6 · Leer el informe

En la carpeta `informe-<hora>`:

1. **`resumen.md`, primero.** Mira:
   - alumnas nuevas y las que ya estaban;
   - paquetes y clases que se dan;
   - reservas que entran y las que no, con su motivo;
   - **«La clase ya pasó» arriba del resumen:** con el corte del 30 y la corrida la noche del 29, no debería haber ninguna. Si sale, detente y revisa la fecha del corte.
   - «Lo que no se trae» y los avisos.
2. **`pendientes.csv`**: columnas `tipo`, `quien_o_que` y `que_hacer`. Cada renglón se resuelve en `decisiones.csv` o en el panel:
   - «Sin correo»: un renglón `correo`;
   - «Posible misma persona»: un renglón `par`;
   - «Paquete usado por otra persona»: un renglón `codigo`;
   - «Cuenta desactivada en LÜMA»: reactivarla en el panel o un renglón `cuenta_existente` con `no_traer`;
   - «Correo con mayúsculas en LÜMA»: corregir su correo en el panel (Corregir datos);
   - «Producto sin equivalente en LÜMA»: completar `mapa-paquetes.csv`.
3. Los otros archivos, si hace falta: `alumnas.csv`, `paquetes.csv` (cuántas clases le quedaban en Acuity y cuántas se le dan en LÜMA), `reservas-entran.csv`, `reservas-no-entran.csv`, `reservas-otras.csv` (privadas y demás citas que no son de grupo), `paquetes-fuera.csv`. `plan.json` no se toca.

**Detente y no apliques** si los conteos no se parecen a lo que se ve en Acuity, o si hay algo que no entiendes. La importación puede esperar a mañana temprano: Acuity está congelado.

## Paso 7 · Las decisiones y el seco otra vez

1. Agrega a `decisiones.csv` lo que pidió `pendientes.csv`, y haz en el panel lo que toque.
2. Corre el seco otra vez (paso 5), hasta que diga **«Pendientes: ninguno.»**
3. Copia el **código del plan** de esa última corrida. Es el que pide `acuity:aplicar`.

## Paso 8 · Antes de aplicar: la hora del respaldo

1. Anota la hora exacta (por ejemplo, 22:40). Si algo sale mal antes de abrir, se restaura a ese minuto (ver «Si algo sale mal»).
2. Mira en Railway › Postgres › Backups que la recuperación a un punto en el tiempo esté **encendida**. Si no lo está, haz ahí un respaldo a mano antes de aplicar, espera a que termine y anota su hora: es al que se vuelve si algo sale mal.

## Paso 9 · Aplicar

```powershell
railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:aplicar --datos C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --corte 2026-12-30 --plan <código del plan> --produccion
```

1. Sin `--produccion`, se niega: «La base no es local: agrega --produccion si de verdad es la de producción.». Con él, antes de escribir, enseña el plan, el informe, los conteos y la base. Revisa que la base sea la de producción y que los conteos sean los del último seco.
2. Escribe `SI` (en mayúsculas, sin acento). Cualquier otra cosa: «No se aplicó nada.».
3. Espera de 10 a 15 minutos. **No cierres la consola.**
4. Al terminar dice: «Listo: se aplicó y cuadró. Corrida <id>.», los conteos, y «Resultado y lista de recepción: …», con la ruta de `aplicado-<hora>.md` (junto al `plan.json` del informe).
5. **Copia el id de la corrida.** Lo pide el cuadre.

### Si aplicar se detiene

Todo va en una sola transacción: **si se detiene, no se escribió nada.**

- **«El plan cambió desde el seco»**, o «se creó después del seco»: algo cambió en LÜMA entre el seco y la corrida. Corre el seco otra vez (paso 5) y aplica con el código nuevo.
- **«Hay N pendientes» o «El plan tiene N pendientes»**: resuélvelos (paso 7).
- **«No cuadra» por un aviso o una venta**: otra cosa le mandó un aviso o le vendió algo a una alumna importada mientras corría. Vuelve a correr la misma corrida (el mismo comando), una vez. **Si al repetir vuelve a salir, detente**: no la corras una tercera vez; mira qué alumna y qué aviso o venta dice.
- **«Esta corrida ya se aplicó el … a las … (hora de Cancún): corrida <id>.»**: ya entró antes. **No la vuelvas a correr.** El mensaje trae el id de la corrida, el nombre de su `aplicado-<hora>.md` y la carpeta donde buscarlo (dentro del `informe-…` con que se aplicó), y el comando del cuadre: sigue con el paso 10 con ese id.
- **«La corrida SÍ entró y cuadró (corrida …): no la vuelvas a correr.»**: la importación entró; lo que falló fue escribir `aplicado-<hora>.md`. **No la vuelvas a correr.** Usa el id de ese mensaje para el cuadre, y como lista de recepción, `reservas-no-entran.csv` del mismo informe.
- Cualquier otro mensaje: no lo intentes otra vez sin entender qué dice.

## Paso 10 · El cuadre

`acuity:aplicar` ya cuadra antes de confirmar. Este cuadre suelto es una segunda mirada, y **solo vale antes de abrir**: después, lo que hagan las alumnas cambia los saldos.

```powershell
railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:cuadre --corrida <id de la corrida>
```

Debe decir «Cuadra.». Si dice «No cuadra:», no abras: lee la lista y ve «Si algo sale mal».

**Por confirmar en el ensayo:** el paso 1 deja salir esa noche los avisos de siempre (el recordatorio de la clase, el paquete que vence). Si uno le llega a una importada después de aplicar, el cuadre suelto diría «Alumna …: recibió 1 aviso en la corrida» aunque nadie haya hecho nada. En el ensayo se mira si pasa y qué hacer entonces.

## Paso 11 · Mirar y la lista de recepción

1. Abre `aplicado-<hora>.md`. Arriba, el resultado. Abajo, la **lista de recepción**: cada reserva que no entró, con correo, nombre, celular, día, hora, por qué no entró y qué hacer.
2. Entra a la app con «Entra con un código», como dos alumnas importadas cuyo correo puedan abrir tú o las dueñas. Mira su saldo, sus paquetes y sus reservas contra Acuity. Si no hay ninguna así, revisa dos alumnas en el panel.
3. Deja la lista de recepción a mano para el 30 por la mañana.

## Paso 12 · Cerrar el camino a producción

1. En la **app** de Railway, quita la variable `DATABASE_PUBLIC_URL`. Quitarla también vuelve a desplegar la app: espera a que el despliegue quede activo.
2. En Railway › Postgres, apaga el acceso público.
3. Cierra la consola (se borra `USAR_URL_PUBLICA`).

Si vas a correr `acuity:comparar` el 30 (paso 13), lo vuelves a abrir ese día y lo cierras al terminar.

## Paso 13 · El 30 por la mañana: recepción

1. **Recepción llama** a las alumnas de la lista de recepción y hace lo que dice cada renglón.
2. **Si pasaron días entre el export y el corte, o si algo cambió en Acuity después de T0**, compara un export nuevo con el del corte:
   1. Saca un export nuevo en **otra carpeta** (paso 2), por ejemplo `…\respaldos\acuity\2026-12-30`, y copia ahí `mapa-paquetes.csv` y `decisiones.csv`.
   2. Abre el camino a producción (paso 4): el comando lee de la base los tipos de paquete y las reglas del estudio.
   3. Corre:

      ```powershell
      railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:comparar --antes C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --despues C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-30 --corte 2026-12-30 --ahora 2026-12-30T08:00:00-05:00
      ```

      `--ahora` es la hora en que recepción va a seguir la lista: con ella se decide qué se puede cancelar sin que la alumna pierda la clase. Va con su zona (`-05:00`, Cancún); un día solo (`2026-12-30`) o una hora sin zona se niegan. Sin `--ahora`, usa la hora en que lo corres.
   4. Deja `diferencias-<hora>.csv` en la carpeta de después. Cada renglón dice qué pasó, qué hacer y dónde:
      - **«En el panel»**: los casos simples (cancelar una reserva que ya no está, reservar una nueva, ajustar las clases que le quedan o el vencimiento), con los pasos del panel.
      - **«A mano»**: lo demás (cambio de dueña, Ilimitado, suelta movida, la misma clase cancelada y vuelta a reservar, clases del día). Lo resuelven tú y recepción con ella.
   5. Ajustar el saldo pide el permiso `saldo.ajustar` (Gerencia). Cancelar o reservar desde el panel le manda correo a la alumna.
   6. Cierra el camino a producción (paso 12).

## Paso 14 · Abrir

**Abrir** es el momento en que se manda el mensaje de abajo (punto 1). Pero una importada puede entrar desde que termina `acuity:aplicar`: su cuenta ya existe, y el mensaje de T0 ya le dijo que desde mañana reserva en la app. Por eso, «antes de abrir» se comprueba, no se supone (ver «Si algo sale mal»).

1. Mensaje a todas las alumnas: **«entra con tu correo y toca Entra con un código»**.
2. La web apunta a reservas.

## Si algo sale mal

- **Antes de abrir**, si lo importado está mal, se restaura la base a la hora anotada en el paso 8:
  1. **Antes de restaurar, revisa que ninguna importada haya reservado, cancelado o comprado.** Corre el cuadre (paso 10): una reserva hecha por ella le manda un aviso, así que salen renglones «Alumna …: recibió N avisos en la corrida», «tiene una venta nueva», «tiene un pago nuevo», un saldo distinto o una reserva que ya no está «reservada». Si sale alguno que no venga del error que te hizo restaurar, alguien ya usó la app: **no restaures** (se perdería lo que hizo) y corrige en el panel.
  2. En Railway › Postgres › Backups, restaura a la hora anotada (o al respaldo a mano del paso 8). **Restaurar crea un Postgres nuevo**, con otro nombre (por ejemplo, `Postgres-ab12`). El viejo se queda: no lo borres todavía.
  3. Si vas a volver al paso 5, enciende el acceso público del Postgres **nuevo** (Settings › Networking).
  4. En la **app**, apunta las dos variables al nuevo: `DATABASE_URL=${{Postgres-ab12.DATABASE_URL}}` y, mientras el camino esté abierto, `DATABASE_PUBLIC_URL=${{Postgres-ab12.DATABASE_PUBLIC_URL}}`. Despliega y espera a que quede activo. Sin esto, la app y los comandos siguen leyendo el Postgres viejo.
  5. Comprueba que el seco lee el nuevo: al terminar dice «no se escribió nada en la base <host:puerto/base>», y ese host debe ser el del Postgres nuevo (su Settings › Networking lo dice).
  6. Corrige lo que falló y repite desde el paso 5.
- **Después de abrir, no se restaura**: se perdería lo que hicieron las alumnas. Se corrige en el panel, alumna por alumna.

## La lista de espera

Al aplicar, cada reserva importada entra como una reserva cualquiera: se cierran las entradas de espera de esa alumna en esa clase, y el lugar que su oferta apartaba pasa a la siguiente de la lista. Por eso, **a alumnas de la lista que no se importan les puede llegar el aviso de un lugar libre**, como cuando reserva cualquiera.

## Por decidir: código vencido con reservas desde el corte

Un paquete que venció en Acuity antes del corte, pero con una clase que Acuity aceptó después, se trae: con tantas clases como esas reservas, y vence el día de su última clase (decidido el 2026-12-20).

Falta decidir qué pasa cuando **otra persona** reservó con ese código. Mientras se decide, **esas reservas salen en la lista de recepción**, para atenderlas a mano. Esta sección se completa cuando el usuario decida.

## Lo que hay que confirmar con el primer `acuity:sacar` real

Se mira en la carpeta `crudo` y en la pantalla de Acuity, y se anota aquí:

1. **Cómo marca Acuity un ilimitado.** Hoy se dice a mano con `--ilimitados`.
2. **Si las citas traen `datetimeCreated` y `canceled`**, y en qué forma viene `expiration` en los paquetes.
3. **Si existe `/orders/{id}`** (de ahí sale la fecha de compra).
4. **Si las claves de `remainingCounts` son ids de tipo de cita.**
5. **ABIERTO-4: si Acuity descuenta la clase al reservar.** Lo responde la prueba de las dueñas en su Acuity: ver los restantes de un paquete antes de reservar, después de reservar y después de cancelar. Si la respuesta es «no», se cambia `ACUITY_DESCUENTA_AL_RESERVAR` en el código antes del ensayo.
