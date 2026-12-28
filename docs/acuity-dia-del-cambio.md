# El día del cambio: de Acuity a LÜMA

Esta guía es para quien corre la importación (el programador), la noche del 29 de diciembre. Sigue los pasos en orden. Cada paso dice qué hacer, qué mirar y cuándo detenerse.

En los ejemplos:

- el corte es el **2026-12-30** (el primer día en LÜMA);
- la carpeta de los datos es `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29`;
- los correos son inventados (`ana@ejemplo.mx`).

Cambia la fecha y la carpeta por las del día.

## Reglas que no se rompen

1. **Los datos de las alumnas nunca entran al repo.** Viven en `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\<fecha>\`. Los comandos se niegan a leer o escribir dentro del repo.
2. **Las llaves del API de Acuity (si algún día se usa: ver «Con API», al final) van solo en la consola** (`ACUITY_USER_ID` y `ACUITY_API_KEY`), nunca en el `.env` del repo. Al cerrar la consola se borran.
3. **A producción solo se llega con `USAR_URL_PUBLICA=1`.** Nunca con un túnel que escuche en `localhost` (`railway connect`, un reenvío de puerto o parecido), y menos con `acuity:aplicar`: con un túnel así, los comandos creen que la base es local y ningún guardia lo distingue, así que `acuity:aplicar` no pide `--produccion` ni confirmar.
4. **La lista, las citas y la hoja salen del mismo momento, con Acuity cerrado (T0).** Una reserva hecha entre un archivo y otro contaría dos veces, y nada lo detecta.
5. **No cierres la consola mientras corre `acuity:aplicar`.** Con pocas alumnas tarda un par de minutos; con unas 400 reservas, de 10 a 15. Si se cierra, ver «Si se cierra la consola» (paso 9).
6. **No se aplica con pendientes.** Si el seco dice «Pendientes: N», se resuelven antes.
7. **Ningún CSV de Acuity ni de la carpeta del día se abre con Excel**, ni para mirarlo: al guardar cambia fechas, códigos (`00123456`, `12E45678`) y acentos. Se abren con el Bloc de notas. Solo los del informe del seco (`informe-<hora>`) y `no-se-pasan.csv` están hechos para Excel.
8. **«Cuadra.» no dice que los datos estén bien.** Compara LÜMA contra los archivos, no contra Acuity: si un archivo trae un error, también cuadra. Por eso se leen los avisos y se coteja a todas (pasos 3 y 6).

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
2. **ABIERTO-4** ya se confirmó en el ensayo del 26: Acuity descuenta la clase al reservar. Lo demás de «Lo que hay que confirmar» (al final) es del camino con API.
3. **Las dueñas cierran, a más tardar el 27:**
   - su hoja de Excel, sin huecos: el paquete, las clases que le quedan y el vencimiento de cada clienta;
   - el mapa de horas, si alguna clase cambia de hora en LÜMA (paso 3, `hora`);
   - el horario de enero en el panel.
4. **La versión con el importador ya está en producción.** Sin ella, faltan sus tablas y `acuity:aplicar` falla. Debe traer también «Entra con un código» (ya está en `main`), que es como entran las alumnas importadas. En tu computadora, la carpeta `reservas` tiene la misma versión y sus dependencias instaladas («Cómo se escriben los comandos»).
5. **Los respaldos de Railway, revisados:** Railway › Postgres › Backups. El paso 8 hace **siempre** un respaldo a mano antes de aplicar; la recuperación a una hora exacta es un extra, si el plan la tiene. Los botones se confirman en el ensayo.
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
2. **Nadie invita a todas a la app en T0.** Si el estudio avisa algo la tarde del 29, solo dice que Acuity ya no recibe reservas, que les va a escribir para entrar a la app. La invitación va en tandas (paso 14): cada entrada por primera vez gasta al menos un correo con su código, y Resend gratis da 100 al día. Los avisos de siempre del sistema (el paquete que vence, el recordatorio de la clase) se dejan salir esa noche.

## Paso 2 · Juntar lo que mandan las dueñas (sin API)

1. Crea la carpeta del día y, adentro, `original`: `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29\original`. **No copies nada de la carpeta de un ensayo.**
2. Las dueñas mandan tres archivos, los tres de después de T0:
   - la lista de clientas de Acuity (`list.csv`);
   - las citas de Acuity (`schedule….csv`), con el rango **desde el 1 de septiembre de 2026 hasta fines de 2027** y sin las canceladas. Puede empezar antes: tiene que cubrir desde que se compró el paquete vivo más viejo. Sin las citas de antes, `arma.py` no puede contar cuántas clases usó cada paquete;
   - su hoja de Excel (`.xlsx`): por cada clienta, su paquete, las clases que le quedan y cuándo vence, llenada desde la pantalla de Acuity.
3. Guárdalos en `original`, tal como llegaron y **uno solo de cada uno**. Si mandan una versión nueva, la vieja se quita de ahí.
4. Las respuestas de las dueñas que falten en la hoja se escriben **en la hoja** (Excel sí, es su archivo). Lo que no se pueda, en `supuestos.json`, en la carpeta del día (no en `original`):

   ```json
   {
     "supuestos": { "ana@ejemplo.mx": { "producto": "12 clases", "restantes": 5, "vence": "2027-01-15" } },
     "correos": { "ana.trabajo@ejemplo.mx": "ana@ejemplo.mx", "bea@ejemplo": "" },
     "columnas_de_mas": ["Banned"]
   }
   ```

   - `supuestos`: por correo de la hoja, solo lo que la hoja no dice (`producto`, `restantes`, `vence`). Si la hoja ya lo dice y no es lo mismo, el paso 3 se detiene. Solo van respuestas de las dueñas, nunca algo que se supone.
   - `correos`: quien está en Acuity con un correo y en la hoja con otro. Primero el de Acuity, después el de la hoja. También arregla un correo mal escrito en Acuity; con `""`, esa clienta queda sin correo.
   - `columnas_de_mas`: las columnas nuevas de los CSV de Acuity que ya miraste y no cambian lo que dicen las demás. Si no hay, se quita. Si la columna dice cuáles citas están canceladas, primero quita esos renglones del CSV con el Bloc de notas: el importador las tomaría como reservas vivas.
   - Sin este archivo no hay supuestos. El de un ensayo no se usa.

## Paso 3 · Armar los archivos con `arma.py`

`arma.py` vive **fuera del repo**, en `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-26\herramientas`. Arma `clientas.csv`, `paquetes.csv`, `reservas.csv`, `mapa-paquetes.csv` y `decisiones.csv` en la carpeta del día.

1. Sus pruebas, con datos inventados. Debe terminar en «N de N», sin ningún «FALLA»:

   ```powershell
   python -I C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-26\herramientas\prueba_arma.py
   ```
2. Córrelo. Los cuatro datos son la carpeta `original`, la carpeta del día, el corte y la hora en que las dueñas sacaron los archivos, con su zona:

   ```powershell
   python -I C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-26\herramientas\arma.py C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29\original C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 2026-12-30 2026-12-29T22:00:00-05:00
   ```
3. **Si dice «SE DETIENE»** (o sale un error de Python), no escribió nada. Corrige lo que dice, cada cosa en su lugar, y córrelo otra vez:
   - lo que dice la hoja, en la hoja (con Excel, es su archivo; guárdala y ciérrala). Si dos renglones quedaron con el mismo código y uno ya venció, quita ese renglón;
   - un correo mal escrito en Acuity, en `correos` de `supuestos.json`; una columna de más, en `columnas_de_mas`;
   - una cita desde el corte con un dato que no se lee (si está pagada, el monto o el día en que se reservó), en el `schedule….csv`, **con el Bloc de notas**;
   - un archivo que está abierto: ciérralo en Excel;
   - si falta una columna o cambió el encabezado de la hoja, no muevas columnas a ojo: revisa qué trae ese archivo y pídelo otra vez.
4. El último renglón dice «la hoja trae X renglones: pasan Y, no pasan Z; N avisos». **X debe ser el número de clientas de la hoja.**
5. **Lee `avisos.txt` entero. No sigas con un aviso que no entiendas**: cada uno se busca en la pantalla de Acuity. Los que más importan:
   - «vence el …, a más de 45 días» y «venció el …»: el día y el mes al revés, o el año equivocado. «Venció el …» puede terminar en «; la hoja dice «Vencido»»: si la fecha ya pasó, las dos cosas coinciden y no hace falta buscarla en Acuity. Si dice otra cosa («Activo», «Vigencia especial») o no dice nada, sí se busca;
   - «le quedan 21 de un paquete de 12» y «… de 12 con 3 citas, la hoja dice 7»: la hoja no va con las citas;
   - «tiene varios códigos» y «sin código propio en las citas»: si propone otro correo y es ella, va en `correos`;
   - «pasa sin correo (la celda dice «…»)»: el seco la deja pendiente hasta que su correo se diga en `decisiones.csv`;
   - «NO SE PASAN N renglones de la hoja»: es la cuenta por motivo; cuáles son, en el punto 6;
   - «es «…», no «Pilates Reformer»» y «dicen la zona»: esa cita no entraría, o entraría a otra hora.
6. **Lee `no-se-pasan.csv` entero.** Son los renglones de la hoja que no llegan a LÜMA, con su motivo: producto que no se reconoce, sin clases, sin nombre o sin vencimiento que se pueda leer. Lo que tenga respuesta se corrige en la hoja; lo demás **es la lista de recepción para atender a mano**, y se guarda para el paso 11.
7. Se puede correr las veces que haga falta: vuelve a armar `clientas.csv`, `paquetes.csv` y `reservas.csv`, y **no toca `mapa-paquetes.csv` ni `decisiones.csv` si ya están**. No corrijas a mano los tres primeros: la siguiente corrida lo borra.

### Las decisiones

`decisiones.csv` sale de `arma.py` con el tipo de cita que es clase de grupo; lo demás se le agrega cuando el seco lo pida (paso 7). No copies el de un ensayo.

`decisiones.csv` lleva cuatro columnas: `caso, clave, decision, dato`. Los casos:

| caso | clave | decision | dato | Para qué |
|---|---|---|---|---|
| `tipo_grupo` | el tipo de cita de Acuity | (vacío) | (vacío) | Cuáles citas son clases de grupo. Lo escribe `arma.py`. Sin ninguno, el seco se niega. |
| `hora` | `lunes 07:00` | (vacío) | `08:00` | Una hora de Acuity que en LÜMA es otra. |
| `correo` | un código o un `id_acuity` | (vacío) | `ana@ejemplo.mx` | El correo de una clienta que no lo trae. |
| `par` | los dos correos (ver abajo) | `juntar` o `separadas` | con `juntar`, el correo que se queda | Dos cuentas que pueden ser la misma persona. |
| `codigo` | el código del paquete | `de_quien_reserva` o `de_quien_compro` | con `de_quien_reserva`, el correo de quien se queda el paquete (si lo usan dos) | Un paquete que usó otra persona. |
| `cuenta_existente` | el correo de la cuenta | `no_traer` | (vacío) | Una cuenta desactivada en LÜMA que no se trae. El panel no reactiva alumnas: para traerla, se reactiva antes en la base. |

En `par`, la clave son los dos correos separados por una barra vertical, sin espacios ni barra invertida. Un renglón así:

```
par,ana@ejemplo.mx|ana.p@ejemplo.mx,juntar,ana@ejemplo.mx
```

## Paso 4 · Abrir el camino a producción

1. `railway status` debe decir el proyecto de LÜMA y el ambiente de producción.
2. En Railway › Postgres › Settings › Networking, enciende el acceso público (**Add Public Access**) solo por esta noche.
3. En la **app** de Railway, agrega la variable `DATABASE_PUBLIC_URL=${{Postgres.DATABASE_PUBLIC_URL}}`. Nunca en las variables de Postgres. Al guardar, Railway deja el cambio pendiente: toca **Deploy** y espera a que quede activo (confírmalo en el ensayo). Si no se despliega, los comandos fallan con «Falta DATABASE_PUBLIC_URL».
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
   - «Lo que no se trae» y los avisos. «Cuenta en dos tipos de cita: revisar que no se duplique» sale en **todos** los paquetes que en Acuity valen para dos tipos, aunque estén bien: los que hay que cuadrar son los de `avisos.txt` (paso 3). Lee con calma los demás avisos («Se recorrió su vencimiento», «Era Ilimitado», «Dos filas con este correo»);
   - **«Paquetes que no se traen por vencidos o sin clases»:** si dice que alguno traía clases sin usar, búscalo en `paquetes-fuera.csv` y revisa en Acuity cuándo vence: puede ser un año mal escrito;
   - **las clases y el vencimiento, contra la pantalla de Acuity, no contra la hoja, y de todas:** abre `paquetes.csv` del informe y busca a cada alumna en Acuity. Las clases que se le dan son las que le quedan de verdad: las que ya apartó más las libres. El vencimiento es el mismo día. Si salen de más, es la fórmula de ABIERTO-4 (ver «Lo que hay que confirmar») y **ni el seco ni el cuadre lo avisan**.
2. **`pendientes.csv`**: columnas `tipo`, `quien_o_que` y `que_hacer`. Cada renglón se resuelve en `decisiones.csv`, en `mapa-paquetes.csv` o en el panel (dos casos raros, en la base o en la app de la alumna):
   - «Sin correo»: un renglón `correo`;
   - «Posible misma persona»: un renglón `par`;
   - «Paquete usado por otra persona»: un renglón `codigo`;
   - «Cuenta desactivada en LÜMA»: un renglón `cuenta_existente` con `no_traer`, y se atiende a mano. El panel no tiene botón para reactivar a una alumna (tampoco para desactivarla, así que no debería salir): si hay que traerla, se reactiva en la base antes del seco;
   - «Correo con mayúsculas en LÜMA»: en el panel, Alumnas › ella › Sus datos › «Corregir sus datos», escribir el mismo correo en minúsculas y guardar (no le llega aviso). Si el renglón dice que hay **dos cuentas con el mismo correo**, el panel contesta «Ese correo ya es de otra alumna.»: detente y revísalo en la base antes de seguir;
   - «Producto sin equivalente en LÜMA»: completar `mapa-paquetes.csv`;
   - «Espera lugar en LÜMA»: la alumna espera lugar (o tiene una oferta) en una clase del plan que la importación no le da. Si hay lugar, se le reserva desde el panel (con un paquete que ya tenga en LÜMA). Si la clase está llena, ella sale de la lista desde su app (Mis clases › «Salir»; si ya le ofrecieron el lugar, «No lo quiero»): el panel no saca a nadie de la lista.

   **Decide primero los pares.** Al juntar dos correos se va solo el «Paquete usado por otra persona» de esas dos cuentas.

   Después, el seco otra vez (paso 7).
3. Los otros archivos, si hace falta: `alumnas.csv`, `paquetes.csv` (cuántas clases le quedaban en Acuity y cuántas se le dan en LÜMA), `reservas-entran.csv`, `reservas-no-entran.csv`, `reservas-otras.csv` (privadas y demás citas que no son de grupo), `paquetes-fuera.csv`. `plan.json` no se toca.

**Detente y no apliques** si los conteos no se parecen a lo que se ve en Acuity, o si hay algo que no entiendes. La importación puede esperar a mañana temprano: Acuity está congelado.

## Paso 7 · Las decisiones y el seco otra vez

1. Agrega a `decisiones.csv` lo que pidió `pendientes.csv`, y haz en el panel lo que toque.
2. Corre el seco otra vez (paso 5), hasta que diga **«Pendientes: ninguno.»**
3. Copia el **código del plan** de esa última corrida. Es el que pide `acuity:aplicar`.

## Paso 8 · Antes de aplicar: la hora del respaldo

1. **Siempre**, haz un respaldo a mano en Railway › Postgres › Backups, espera a que termine y anota su hora (por ejemplo, 22:40). Si algo sale mal antes de abrir, se vuelve a él (ver «Si algo sale mal»).
2. Si el plan tiene recuperación a una hora exacta, es un extra: anota también la hora en que empiezas a aplicar.

## Paso 9 · Aplicar

```powershell
railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:aplicar --datos C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --corte 2026-12-30 --plan <código del plan> --produccion
```

1. Sin `--produccion`, se niega: «La base no es local: agrega --produccion si de verdad es la de producción.». Con él, antes de escribir, enseña el plan, el informe, los conteos y la base. Revisa que la base sea la de producción y que los conteos sean los del último seco.
2. Escribe `SI` (en mayúsculas, sin acento). Cualquier otra cosa: «No se aplicó nada.».
3. Espera, y **no cierres la consola**. Con pocas alumnas tarda un par de minutos; con unas 400 reservas, de 10 a 15. (En el ensayo del 2026-12-21, con 385 reservas y 143 paquetes, hizo unas 10,700 consultas: 18 segundos en la misma computadora. Contra Railway, cada consulta espera la ida y vuelta por internet: a 60 ms son unos 11 minutos; a 100 ms, unos 18.)
4. Al terminar dice: «Listo: se aplicó y cuadró. Corrida <id>.», los conteos, y «Resultado y lista de recepción: …», con la ruta de `aplicado-<hora>.md` (junto al `plan.json` del informe).
5. **Copia el id de la corrida.** Lo pide el cuadre.

### Si se cierra la consola

Si se cierra, se va la luz o se corta internet a media corrida: abre otra, pon otra vez `$env:USAR_URL_PUBLICA = '1'` (paso 4) y corre **el mismo** `acuity:aplicar`, con el mismo código del plan. No corras el seco antes. Hay dos salidas, y las dos están bien:

- **aplica:** la de antes se había deshecho entera;
- **dice «Esta corrida ya se aplicó…», con su id:** la de antes sí entró. Sigue con el paso 10 con ese id.

Puede tardar en contestar: si la de antes sigue viva en la base, espera a que termine.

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

Después de «Cuadra.» o de la lista puede salir **«Dato (no es falla):»** con renglones como «Alumna ana@ejemplo.mx: recibió 1 aviso del reloj (…); no cuenta como uso de la app». Son los avisos de siempre que el sistema manda solo (paso 1): el recordatorio de la clase, «Tu paquete vence», el de una oferta de lugar que se venció, la meta que llega al terminar su primera clase o el lugar que se libera en una lista de espera. No detienen nada.

También puede salir «Reserva A-1 (ana@ejemplo.mx): su clase ya pasó y quedó tomada; no cuenta como uso de la app» (o «… y quedó como falta; …»): el reloj cerró una clase importada que ya terminó y la reserva quedó tomada o como falta. Tampoco detiene nada.

## Paso 11 · Mirar y la lista de recepción

1. Abre `aplicado-<hora>.md`. Arriba, el resultado. Abajo, la **lista de recepción**: cada reserva que no entró, con correo, nombre, celular, día, hora, por qué no entró y qué hacer.
2. Revisa **en el panel** tres alumnas importadas: su saldo, sus paquetes y sus reservas contra Acuity. Para verlo en la app, entra con «Entra con un código» **solo con cuentas importadas tuyas o de las dueñas**: la primera vez, la app pide «Tus datos» (nombre, celular, fecha de nacimiento y aceptar los Términos) y su salud antes de enseñar nada, y eso lo contesta y lo acepta cada quien. No entres con la cuenta de una alumna.
3. Deja a mano para el 30 por la mañana las dos listas de recepción: esta y `no-se-pasan.csv` (paso 3).

## Paso 12 · Cerrar el camino a producción

1. En la **app** de Railway, quita la variable `DATABASE_PUBLIC_URL`. Al guardar, Railway deja el cambio pendiente: toca **Deploy** y espera a que quede activo (confírmalo en el ensayo).
2. En Railway › Postgres, apaga el acceso público. Si restauraste en un Postgres nuevo, apágalo en los dos.
3. Cierra la consola (se borra `USAR_URL_PUBLICA`).

Si vas a correr `acuity:comparar` el 30 (paso 13), lo vuelves a abrir ese día y lo cierras al terminar.

## Paso 13 · El 30 por la mañana: recepción

1. **Recepción llama** a las alumnas de la lista de recepción y hace lo que dice cada renglón. También a las de `no-se-pasan.csv`: su paquete no está en LÜMA.
2. **Si pasaron días entre el export y el corte, o si algo cambió en Acuity después de T0**, compara un export nuevo con el del corte:
   1. Pide los tres archivos otra vez y ármalos en **otra carpeta** (pasos 2 y 3), por ejemplo `…\respaldos\acuity\2026-12-30`. Antes de correr `arma.py`, copia ahí `mapa-paquetes.csv`, `decisiones.csv` y `supuestos.json` de la del 29, y usa el mismo corte.
   2. Abre el camino a producción (paso 4): el comando lee de la base los tipos de paquete y las reglas del estudio.
   3. Corre:

      ```powershell
      railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:comparar --antes C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --despues C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-30 --corte 2026-12-30 --ahora 2026-12-30T08:00:00-05:00
      ```

      `--ahora` es la hora en que recepción va a seguir la lista: con ella se decide qué se puede cancelar sin que la alumna pierda la clase. Va con su zona (`-05:00`, Cancún); un día solo (`2026-12-30`) o una hora sin zona se niegan. Sin `--ahora`, usa la hora en que lo corres.
   4. Deja `diferencias-<hora>.csv` en la carpeta de después. Cada renglón dice qué pasó, qué hacer y dónde:
      - **«En el panel»**: los casos simples (cancelar una reserva que ya no está, reservar una nueva, ajustar las clases que le quedan o el vencimiento), con los pasos del panel. Cada paso dice **«Antes, el panel debe decir…»**: al ajustar, cuántas clases le quedan y cuándo vence; al reservar, el paquete y cuántas le quedan, o «Ilimitado» si es un Ilimitado. **Si el panel no dice eso, o rechaza el paso** (clase llena, ya no está reservada…), ese paso y los que siguen de esa alumna van a mano.
      - **«A mano»**: lo demás (cambio de dueña, Ilimitado, suelta movida, la misma clase cancelada y vuelta a reservar, clases del día). Lo resuelven tú y recepción con ella.

      Si la dueña le cambió el nombre a un tipo de paquete en Ajustes después de importar, el panel sigue enseñando el nombre de antes: en los pasos de reservar de ese tipo, el «Antes, el panel debe decir…» no coincidirá y esos pasos van a mano. Los de ajustar no dependen del nombre.

      Con un Ilimitado vencido cuyas citas ya habían pasado al aplicar, el nombre que pide el paso («N clases») no coincidirá con el del panel: ese paso va a mano.
   5. Ajustar pide el permiso «Ajustar clases y vigencia» (`saldo.ajustar`), que de fábrica tiene Gerencia. Cancelar o reservar desde el panel le manda correo a la alumna.
   6. Cierra el camino a producción (paso 12).

## Paso 14 · Abrir

**Abrir** es el momento en que se manda el mensaje de abajo (punto 1). Pero una importada puede entrar desde que termina `acuity:aplicar`: su cuenta ya existe, y puede llegar a la app por la web o porque otra alumna le dijo. Por eso, «antes de abrir» se comprueba, no se supone (ver «Si algo sale mal»).

1. Mensaje a las alumnas, **en tandas de no más de 40 al día, contado de 7 PM a 7 PM de Cancún**, nunca a todas: **«entra con el correo con el que reservabas y toca Entra con un código»**. Una tanda a las 8 PM y otra a la mañana siguiente son del mismo día: entre las dos, 40.
   - **Orden:** por la fecha de su primera clase en `reservas-entran.csv`. El 30 van primero las que tienen clase el 30 y luego las del 31, hasta 40; las que no quepan, el 31 a primera hora. Después, las demás en el mismo orden, y al final las que no tienen reservas.
   - **Por qué:** la app manda al día hasta 60 códigos a correos sin cuenta (40 invitadas, a código y medio cada una) y 75 en total, y Resend gratis, 100 correos de todo tipo. Al llegar a los 75 códigos o a los 100 correos, la app avisa «Hoy los correos no están saliendo». Al llegar a los 60 no avisa: a quien no tiene cuenta no le llega el código, y a las importadas sí. En los dos casos el código no se manda solo después: hay que pedirlo otra vez. Los tres cupos se renuevan a las 7 PM de Cancún.
   - **Cada día, antes de las 7 PM:** mira en el tablero de Resend cuántos salieron. Si pasaron de 80, la tanda del día siguiente es más chica.
   - A quien pida entrar sin que le toque, se le ayuda: no hay nada que se lo impida.

   La primera vez, la app les pide sus datos: el celular que tenían en Acuity ya sale puesto, y lo pueden cambiar. Si Acuity no lo tenía o no se pudo leer («No se pudo leer su celular», en `alumnas.csv`), sale vacío y lo escriben.
2. La web apunta a reservas.

## Si algo sale mal

- **Antes de abrir**, si lo importado está mal, se restaura la base al respaldo del paso 8 (o a la hora anotada, si hay recuperación a una hora). **Desde que empieza el paso 13 ya no se restaura**, aunque no se haya abierto: recepción ya trabajó en el panel y se perdería. **Tampoco desde que empieza la primera clase del 30**, aunque el paso 13 no haya empezado: restaurar borra las marcas de asistencia de la coach.
  1. **Antes de restaurar, revisa que ninguna importada haya usado la app.** Usarla es reservar, cancelar, comprar o pagar, y también **entrar, aunque sea solo para ver**. Corre el cuadre (paso 10). Cuenta como uso cualquiera de estos renglones:
     - «Alumna …: recibió N avisos en la corrida» (un aviso que no es del reloj; los del reloj salen aparte, como dato, y no cuentan);
     - «Alumna …: tiene una venta nueva» o «tiene un pago nuevo»;
     - «Alumna …: tiene N movimientos de clases después de la corrida»;
     - «Alumna …: entró a la app después de la corrida», salvo las cuentas tuyas o de las dueñas con las que entraste en el paso 11 (punto 2): esas se esperan y no cuentan como uso;
     - «Paquete P-1 (…): saldo X, debía Y» (un movimiento de saldo nuevo).
     - «Reserva … (…): está …, debía estar reservada» (con `cancelada` o `cancelada_tarde`; `tomada` y `falta` de una clase ya terminada salen como dato), «Reserva … (…): su clase no está en pie» o «Reserva … (…): es de otro paquete»;
     - o cualquier otro renglón de la lista que no venga del error que te hizo restaurar.

     No cuentan como uso los renglones de «Dato (no es falla):» (paso 10): los avisos del reloj y «Reserva … (…): su clase ya pasó y quedó tomada; no cuenta como uso de la app» (o «… y quedó como falta; …»).

     Si sale alguno que no venga del error que te hizo restaurar, alguien ya usó la app: **no restaures** (se perdería lo que hizo) y corrige en el panel.
  2. En Railway › Postgres › Backups, restaura el respaldo **en su lugar**: Railway pone un volumen nuevo en el mismo servicio, con las mismas variables, y deja el cambio pendiente. Toca **Deploy** y espera a que quede activo. Los botones se confirman en el ensayo.
  3. **Solo si se restauró en un servicio nuevo** (por ejemplo, `Postgres-ab12`): enciende su acceso público (Settings › Networking) si vas a volver al paso 5, y en la **app** apunta las dos variables al nuevo, `DATABASE_URL=${{Postgres-ab12.DATABASE_URL}}` y, mientras el camino esté abierto, `DATABASE_PUBLIC_URL=${{Postgres-ab12.DATABASE_PUBLIC_URL}}`. Despliega y espera a que quede activo. El viejo se queda: no lo borres todavía.
  4. Comprueba con el seco (paso 5) que la importación ya no está: no sale «El código … ya se trajo en la corrida del …», y los conteos y el **código del plan** son los del último seco antes de aplicar (paso 7).
  5. Corrige lo que falló y repite desde el paso 5.
- **Después de abrir, no se restaura**: se perdería lo que hicieron las alumnas. Se corrige en el panel, alumna por alumna.

## Saber quién vino de Acuity

Queda guardado en la tabla `acuity_import_student`: un renglón por cada alumna que tocó la importación. No se edita ni se borra (la base no lo deja). Ninguna pantalla lo enseña; se ve con esta consulta, que solo lee:

```sql
select s.name || ' ' || s.last_name as nombre,
       i.email as correo_de_acuity,
       s.email as correo_de_hoy,
       i.created as cuenta_creada_en_la_importacion,
       r.applied_at at time zone 'America/Cancun' as fecha_de_la_corrida
from acuity_import_student i
join acuity_import_run r on r.id = i.run_id
join student s on s.id = i.student_id
order by r.applied_at, nombre;
```

- `cuenta_creada_en_la_importacion`: `true` si la cuenta nació en la importación; `false` si ya estaba en LÜMA: recibió lo suyo de Acuity, sin cambiarle el nombre ni el celular.
- `correo_de_acuity` es con el que se importó; si en `decisiones.csv` se corrigió o se unió con otro, es el que se decidió.
- **El celular de Acuity queda en `alumnas.csv`** (columna `telefono`, en la carpeta del informe con que se aplicó), aunque ella lo cambie después en la app. Si esa carpeta se borra, ese dato se pierde.

## La lista de espera

Al aplicar, cada reserva importada entra como una reserva cualquiera: se cierran las entradas de espera de esa alumna en esa clase, y el lugar que su oferta apartaba pasa a la siguiente de la lista. Por eso, **a alumnas de la lista que no se importan les puede llegar el aviso de un lugar libre**, como cuando reserva cualquiera.

## Código vencido con reservas desde el corte

Un paquete que venció en Acuity antes del corte, pero con clases que Acuity aceptó después (decidido el 2026-12-20, opción A):

- **Las reservas de su dueña entran solas.** El paquete se trae con tantas clases como sus reservas propias desde el corte, y vence el día de su última cita propia. Si todas ya pasaron, no se trae.
- **Las de otra persona con ese código salen en la lista de recepción**, sin darle la clase a nadie: «Usaba el paquete P-1 de ana@ejemplo.mx, que venció el 20 de diciembre en Acuity: la clase no se le da a nadie; venderle o reservarle con su propio paquete». Recepción decide si le vende o le reserva con su propio paquete.
- **Si la dueña no reservó con él desde el corte, el vencido no se trae.**
- **Un Ilimitado vencido se trae igual, solo con sus citas** (decidido el 2026-12-20): como un paquete de tantas clases como sus reservas propias desde el corte, sin el tope por día del Ilimitado, que vence el día de su última cita propia. Se llama por sus clases («1 clase», «3 clases»), no «Ilimitado». Así no se le regalan días sin límite hasta esa fecha. En el informe lleva el aviso «Era Ilimitado: se trae como paquete de clases, sin el tope por día».

## Con API (no se usa el 29)

Reemplaza los pasos 2 y 3 si algún día el estudio tiene API. El resto de la guía es igual.

1. Crea la carpeta del día, vacía: `C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29`. `acuity:sacar` no escribe en una carpeta que ya tiene estos archivos.
2. Pon las llaves en la consola. Salen de la sección del API en Acuity (las dueñas confirman dónde, junto con su plan). **No las escribas dentro del comando**: quedarían en el historial de PowerShell. Pídelas con `Read-Host`, que no las guarda (la llave, además, no se ve al escribirla):

   ```powershell
   $env:ACUITY_USER_ID = Read-Host 'Id de usuario de Acuity'
   $llave = Read-Host 'Llave del API de Acuity' -AsSecureString
   $env:ACUITY_API_KEY = [System.Net.NetworkCredential]::new('', $llave).Password
   Remove-Variable llave
   ```
3. Confirma que nadie reserva en Acuity (paso 1): el comando lee primero los paquetes y después las citas, y una reserva hecha a media extracción contaría dos veces.
4. Corre:

   ```powershell
   npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm acuity:sacar --carpeta C:\Users\OMARCHI\Documents\Developer\luma\respaldos\acuity\2026-12-29 --corte 2026-12-30 --tipos-grupo "Clase Reformer|Reformer Principiantes" --ilimitados "Ilimitado"
   ```

   - `--tipos-grupo`: los tipos de cita de Acuity que son clases de grupo, separados por `|`. Los nombres son de ejemplo: van los de Acuity, tal cual.
   - `--ilimitados`: los productos de Acuity que son ilimitados, tal cual se llaman allá. Hoy se dicen a mano (ver «Lo que hay que confirmar»).
   - `--hasta`: no hace falta. Sin él, trae las citas hasta el corte más 365 días, para no dejar fuera las de febrero en adelante.
   - `--corte` (y `--hasta`, si lo pones) debe ser un día real escrito `2026-12-30`; `--hasta` no puede ser antes del corte. Si no, se niega antes de llamar a Acuity.
5. Al terminar dice: «Listo (2026-12-30 a 2027-12-30, …): N clientas, N códigos, N citas, N avisos». En la carpeta quedan `clientas.csv`, `paquetes.csv`, `reservas.csv`, `avisos.txt` y la carpeta `crudo` (lo que dio Acuity, tal cual). No escribe `mapa-paquetes.csv` ni `decisiones.csv`: se copian a la misma carpeta, y sin ellos el seco no arranca.
6. Lee `avisos.txt`. El más importante: «El código … tiene saldo en N tipos de grupo y se sumaron». **Cada aviso de bolsa compartida se cuadra contra la pantalla de ese paquete en Acuity**: si allá dice menos clases que la suma, es la misma bolsa: corrige a mano `restantes` de ese código en `paquetes.csv` con lo que dice Acuity antes de seguir. **Ábrelo con el Bloc de notas** (`notepad <carpeta del día>\paquetes.csv`), **nunca con Excel**: al guardar, Excel puede cambiar fechas, ceros a la izquierda y acentos.
7. Borra las llaves de la consola:

   ```powershell
   Remove-Item Env:ACUITY_API_KEY, Env:ACUITY_USER_ID
   ```
8. Si después se compara con un export nuevo (paso 13), repite en su `paquetes.csv` las mismas correcciones a mano de las bolsas compartidas (punto 6): si no, salen como diferencias que no son.

## Lo que hay que confirmar con el primer `acuity:sacar` real

Se mira en la carpeta `crudo` y en la pantalla de Acuity, y se anota aquí:

1. **Cómo marca Acuity un ilimitado.** Hoy se dice a mano con `--ilimitados`.
2. **Si las citas traen `datetimeCreated` y `canceled`**, y en qué forma viene `expiration` en los paquetes.
3. **Si existe `/orders/{id}`** (de ahí sale la fecha de compra).
4. **Si las claves de `remainingCounts` son ids de tipo de cita.**
5. **ABIERTO-4: si Acuity descuenta la clase al reservar.** Lo responde la prueba de las dueñas en su Acuity: ver los restantes de un paquete antes de reservar, después de reservar y después de cancelar. Si la respuesta es «no», se cambia `ACUITY_DESCUENTA_AL_RESERVAR` (`src/lib/acuity/paquetes.ts`) en el código antes del ensayo con los datos reales, y esa versión se publica antes del 29. **Nada más lo detecta:** con la fórmula equivocada, el seco sale sin pendientes y el cuadre dice «Cuadra.», pero cada alumna recibe de más (o de menos) una clase por cada reserva que ya tenía. En el ensayo del 2026-12-21 fueron 1,012 clases en lugar de 652. Al revés (el código dice que no descuenta y Acuity sí), hay una seña: en «Lo que no se trae» salen paquetes con «Le quedan 0 y tiene N reservas».
6. **Cómo escribe Acuity los celulares.** Los del formato viejo de México («+52 1 998…» o «521998…») no se leen: esas alumnas se importan sin celular, con aviso en `alumnas.csv`, y lo escriben ellas en «Tus datos». Hay que contar cuántas son.
