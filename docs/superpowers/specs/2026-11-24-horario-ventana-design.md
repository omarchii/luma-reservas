# Horario del estudio en ventana (2026-11-24)

Aprobado por el usuario en el artifact de ajustes del panel (vueltas 1 a 3): día por día, en ventana, la pregunta chica debajo del día.

## Qué hace

- En Datos del estudio queda el resumen y «Cambiar horario». La ventana es al centro en computadora; en el celular sube desde abajo y cada día se abre al tocarlo.
- Al cambiar un día sale «¿Igual en otros días?» debajo de él. Solo al tocarla salen los días (marcados los que tenían las mismas horas) y «Copiar», que se puede deshacer.
- Horas cada 30 minutos, hasta 2 turnos por día. «Guardar horario» guarda de una vez, sin pasar por la barra. Cerrar sin guardar ofrece Deshacer.
- El texto se arma solo, con mayúscula inicial en los días; «a» y «y» en minúscula.

## Cómo se guarda

- `horario.renglones` sigue igual (lo leen la web, la comparación y Regresar) y cada renglón lleva además `semana` (0 = lunes) y `turnos` (["06:00","11:00"]). El servidor arma el texto desde ahí; no acepta otro.
- No hay migración: `normalizeRows` corre en el esquema, al leer y al guardar. El horario de hoy se convierte solo y sale una vez por publicar («Lunes a Sábado»); ese cambio no se puede regresar, porque regresarlo daría lo mismo.
- Un renglón que no se entienda se queda como texto y la ventana lo avisa.
- La web usa `semana` y `turnos` para Google; si no vienen o vienen mal, lee el texto como antes. El formato público no sube de versión.

## Permisos

Ninguno nuevo: `estudio.ver` ve el resumen, `estudio.editar` abre la ventana.
