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

De las notas que escribió el equipo solo se quitan su nombre, su correo y su celular. **Lo demás se queda, y puede hablar de su salud.** El comando no enseña el texto: dice qué es, de cuándo y el folio o la clase, para leerlo en el panel. Son:

- las notas de su dinero y de sus paquetes: por qué se anuló una venta o un paquete, una devolución, un movimiento de caja y «Ya lo revisé» (que también está en la bitácora);
- la nota de cada clase suya, y por qué se canceló.

En las de su dinero, su nombre se quita también en minúsculas o con otros acentos (menos un mes o una palabra de dos letras: «el 3 de abril» no es Abril). Si su nombre es también una palabra común, como Luz, esa palabra se quita de esas notas. En las de sus clases, que pueden hablar de otra, solo si va con mayúscula; y si en la clase hay otra persona que se llama igual, no se toca. Un apodo no lo encuentra.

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
- **Un pago que llega tarde.** Si dejó vencer una compra en línea, se borró, y días después Conekta confirma que ese cobro sí se pagó, el paquete se le entrega a «Alumna borrada», no sale nada en «Por revisar» y la app intenta mandar el recibo a un correo que no existe. Está por decidirse; mientras tanto, si tuvo una compra vencida hace poco, míralo en el panel de Conekta antes y unos días después de borrarla.
- Puede volver a registrarse con el mismo correo: es una cuenta nueva, sin nada de lo anterior.
