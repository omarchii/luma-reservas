# Borrar a una alumna que lo pide

La ley (LFPDPPP, art. 31) da 20 días para contestarle y 15 más para hacerlo. Lo corre el desarrollador desde su computadora.

## Antes

1. **Confirma que es ella:** que lo pida desde el correo de su cuenta. Se borra por correo, no por nombre.
2. **Clases pagadas sin usar:** o renuncia a ellas por escrito, o se le devuelve antes su dinero. Sin eso el comando se detiene.
3. **Anota, fuera de git, las referencias de sus pagos en Conekta** (`ord_…`): después ya no se ligan a su nombre.
4. **Respaldo** a mano en Railway, con su hora anotada.
5. Avisa a recepción que nadie tenga abierta su ficha mientras corre.

## Correrlo

Abre el camino a producción como en el paso 4 de `acuity-dia-del-cambio.md` y ciérralo al final como en el paso 12. **Nunca con `railway connect` ni un túnel en `localhost`.** Siempre con `railway run --service app`: la marca de la clase muestra usa la clave del servidor.

```powershell
$env:USAR_URL_PUBLICA = '1'
railway run --service app -- npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm alumna:borrar --correo <correo> --produccion
```

Es el seco: no borra nada. Lee el nombre, lo que se borra, las reservas que se cancelan, lo que lo detiene, la lista de textos escritos a mano (abajo, «Lo escrito a mano») y los avisos de dinero sin pago ligado. **Guarda lo que imprime:** después de borrarla ya no se puede volver a sacar.

Esos avisos (de una orden hecha en el panel de Conekta, por ejemplo) no la detienen, porque aquí no se sabe de quién son. Búscalos en Conekta por su id antes de borrarla: si alguno es suyo, se resuelve primero. Si está bien, repite lo mismo con `--aplicar --codigo <código>` y escribe `SI`. Si le quedan clases y ya renunció, agrega `--renuncia-a-clases` las dos veces.

Si dice que algo lo detiene (un pago pendiente, una devolución en curso, algo en «Por revisar»), se resuelve en el panel y se empieza otra vez por el seco. Si dice «No se sabe si se borró» (se cortó la conexión), corre el seco: si ya no la encuentra, sí se borró; si la encuentra, se empieza otra vez.

Al terminar, el comando comprueba por su cuenta que no quedó nada de su salud, la nota del equipo, sus sesiones, sus formas de entrar, sus aparatos ni sus avisos, y que su fila quedó vacía. Si dice «Sí se borró, pero no quedó limpio», enseña qué quedó y el id de su fila: hay que quitarlo antes de contestarle.

Si lo que quedó es «su correo», lo cambió en ese mismo momento y su fila tiene el nuevo. Se limpia así, con el id que imprimió:

```sql
update student set email = gen_random_uuid()::text || '@alumna-borrada.invalid', email_verified = false where id = '<id>';
```

## Lo escrito a mano

**Las notas de su dinero y de sus paquetes se borran enteras:** en su lugar queda «[borrado]», y no regresan. Son por qué se anuló una venta o un paquete, una devolución, un movimiento de caja ligado a su venta y «Ya lo revisé» (también su copia en la bitácora). El seco dice cuántas son. Si alguna hace falta para una aclaración, cópiala antes. Lo que escribe la app sola, como «Se devolvió desde Conekta.», se queda.

**La nota de cada clase suya, y por qué se canceló, se queda**, porque puede hablar de otra persona. De ahí solo se quitan su nombre (si va con mayúscula), su correo y su celular; un apodo no lo encuentra, y si en la clase hay otra persona que se llama igual, no se toca. Lo demás puede hablar de su salud: el comando no enseña el texto, dice qué es y de cuándo, para leerlo en el panel. Igual con la nota de «Ya lo revisé» del pago de otra persona que traía su correo. Si ese aviso no quedó ligado a ningún pago, se toma como suyo y su nota se borra.

**Los motivos del pago a coaches** (el sueldo de un periodo, un bono, una clase, una corrección, la nota de un pago y su copia en la bitácora) **se quedan sin su nombre**, también en periodos ya cerrados. Ninguna cantidad ni fecha cambia, y después no se pueden regresar. Antes de aplicar:

1. El seco dice cuántos cambian y dónde está cada uno, sin enseñar lo que dicen.
2. Para leerlos, corre otra vez el seco con `--ver-motivos`: enseña cómo está y cómo queda cada uno. **Puede salir algo de salud en la consola:** hazlo a solas y no guardes ni compartas esa parte. El código es el mismo.
3. Si alguno no habla de ella, no apliques: corrígelo en el panel, si su periodo sigue abierto, y empieza otra vez por el seco.
4. Aplica sin `--ver-motivos`; con él, el comando no aplica.

Si no es seguro que sea ella (otra persona con ese nombre, un lugar, una fecha o su nombre suelto, como «Clase de Ana»), no se toca, y el seco dice dónde está y si todavía se puede corregir en el panel. Un apodo o un nombre mal escrito no lo encuentra ni lo avisa.

La nota de una entrada o un retiro de la caja no está ligada a nadie, así que no se toca. Si trae su nombre completo, su correo o su celular, el comando lo dice al final.

## Después, a mano

1. **Lo que el comando mande leer:** los textos escritos a mano que pueden hablar de ella o de su salud.
2. **Conekta:** pide que borren sus datos (nombre, correo y celular), con las referencias que anotaste.
3. **Resend:** los correos que se le mandaron.
4. **Acuity:** bórrala en Acuity mismo, en la cuenta del estudio, y quítala de los CSV guardados en `respaldos\acuity`. Si sigue en Acuity, un archivo nuevo la traería otra vez al importarlo, con su nombre y su celular.
5. **Lista privada, fuera de git:** su correo y la fecha. Si algún día se restaura un respaldo de antes, se vuelve a borrar. Quítala de la lista cuando ya no exista ningún respaldo de esos (hasta 89 días).
6. Contéstale que ya se hizo, y que sus recibos se conservan con su nombre por obligación fiscal (falta confirmarlo con el contador).

## Lo que se queda, y lo que no cubre

- Ventas, pagos y asistencias, como «Alumna borrada». Los recibos conservan su nombre.
- Una marca sin su nombre, para que no repita la clase muestra. Solo reconoce su último correo y su último celular; con otros, no.
- De un aviso de Conekta que llegue después ya no se guardan el nombre, el correo ni el celular de quien pagó. Si Conekta los manda en otra parte del aviso (tarjetas guardadas, envío, facturación), ahí sí se quedarían: la app no le manda nada de eso, y no se sabe si Conekta lo agrega. Se revisa el día de las llaves.
- **Un pago que llega tarde.** Si dejó vencer una compra en línea, se borró, y días después Conekta confirma que ese cobro sí se pagó, el dinero queda anotado en su venta, a nombre de «Alumna borrada», y sale en «Por revisar». No se le entrega nada, no se le reserva y no se le manda ningún aviso ni recibo. Se busca el pago en Conekta con la referencia que anotaste (paso 3 de «Antes»), se devuelve desde allá y se cierra con «Ya lo revisé» (si pagó por SPEI, no se sabe cómo se devuelve en Conekta: se les pregunta). La liga «Ver su ficha» de esa tarjeta lleva a la lista de alumnas: su ficha ya no se abre.
- Puede volver a registrarse con el mismo correo: es una cuenta nueva, sin nada de lo anterior.
