# Pantallas de Reportes (R2): plan

> **Para quien lo ejecuta:** skill `superpowers:subagent-driven-development`, una tarea por agente, con la prueba primero. Pasos con `- [ ]`.

**Meta:** la portada de Reportes y sus tres partes (Clases, Alumnas, Paquetes), sus dos permisos, y lo que cambia en Permisos, Alumnas, Políticas y el menú.

**Cómo:** `src/lib/reportes/` ya cuenta todo; las pantallas solo lo leen por una puerta que pide `reportes.ver`. Cada pantalla es una vista pura (recibe el reporte y pinta) y una página que lee; el muestrario arma esa misma vista con los datos del dibujo para compararla.

**Con:** Next 16, TypeScript, Tailwind 4, Base UI, Vitest, Playwright.

**Aprobado por el usuario el 2026-12-28,** con las seis recomendaciones. R2 y R3 entran en el mismo lote.

**Mandan:** el dibujo aprobado (2026-12-28, versión 1, `1798453377-2968`) y la spec `2026-12-22-reportes-4b-design.md` §4 a §9, §11 y §15. Si no dicen lo mismo, esa parte se detiene y se pregunta.

## Reglas para todas las tareas

- Los valores (medidas, colores, letra, movimiento) salen del CSS del dibujo: `rep-b.css`, `rep-r.css` y `rep-comun.css`; el armazón, las hojas y los botones son los de la app.
- Nada se vuelve a contar en pantalla: ni sumas, ni quién entra a un grupo. Los porcentajes, con `ocupacion`, `reservado` y `faltasDeCien`.
- La comparación dice los dos valores, sin restar: «En febrero, 75 %», con su flecha. Sin anterior no sale nada.
- **Los botones de bajar no van:** son R3. Fable lo sabe al comparar.
- Un número sin de qué dividir (`pct` null) nunca se escribe «null %» ni «0 %».
- Node 22.23.4: `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm -C <worktree> exec vitest run <archivo>`. Rutas absolutas, sin `cd`. Navegador con `E2E_PORT=3195`, con tsc y lint en verde y 6 GB libres; todas las fotos de una tanda en una sola corrida.
- Comentarios y pruebas en español; nada real (el repo es público). Commit por tarea, sin mención a Claude. Sin subir ni unir.

## La vuelta chica de Fable: aprobada el 2026-12-29

`ELECCIONES-REP.md` §3, versión 1 (`1798524242-2d1e`), los nueve puntos; fuente `rep-v.js`, `rep-v-esc.js` y `rep-v.css`, encima de `rep-r*`. Ya nada está apartado. Quién lleva cada uno:

- **T4a (sin pantalla, antes de T4):** los textos de 5, 6 y 7 en `textos.ts` (el año, un solo día, una semana pasada, dos fechas que terminan después de hoy) y lo que falta leer: los meses con clases dadas, las coaches de cada hora y `primeraClase` en `ReportePaquetes`.
- **T4:** 1 (Clases), 3, 4, 5 («Otro mes»), 6 y 7 en la pantalla y su hoja.
- **T6:** 6 («ese día») y 9 (de 1024 a 1100 px).
- **T7:** 1, 2 y 8.

## Orden

| Tanda | Tareas | A la vez |
|---|---|---|
| A | T1 permisos · T2 filtro y política · T3 direcciones y textos | las tres |
| B | T4 piezas, periodo y Clases | sola: hace las piezas que usan las demás |
| C | T5 Alumnas · T6 Paquetes · T7 portada, menú y estados | las tres |
| D | T8 cierre | sola |

Cada tarea la construye Opus (high) y la revisa otro agente Opus (high) contra la spec. En las de pantalla, antes de esa revisión, fotos a 390 y 1280 junto al dibujo. Fable (medium) compara A (Alumnas, Permisos y Políticas), B y C al quedar lista cada una.

---

### T1 · Los dos permisos

**Archivos:** `src/lib/permissions/{catalog,describe,groups,reparto}.ts`, `src/lib/system-state.ts`, `scripts/release-pasos.ts`, `scripts/seed.ts`; el ícono del grupo donde se pintan los demás. Pruebas: `tests/permissions-reportes.test.ts` (nueva), `permissions-groups`, `permisos-reparto`.

- [ ] Prueba, que falla: el grupo `reportes` va entre `caja` y `ajustes`; la plantilla de Gerencia trae los dos y las de Recepción y Coach ninguno; el reparto les llega a las cuentas de Gerencia que ya existen, una sola vez; un puesto agregado no recibe nada.
- [ ] `reportes.ver` y `reportes.exportar` en el catálogo, con nombre y frase de la spec §8 (los mismos textos en el grupo, como el dibujo). `GRUPO_IDS` suma `'reportes'`.
- [ ] El lote, y su llamada en `release-pasos.ts` y `seed.ts` después del de Caja:

```ts
/** Los permisos de Reportes (spec 4b §8). */
export const LOTE_REPORTES: Lote = {
  key: 'permisos.reparto.reportes',
  keys: ['reportes.ver', 'reportes.exportar'],
};
```

- [ ] Pruebas en verde y commit.

### T2 · El filtro «No han vuelto» y la regla «Renovación»

**Archivos:** `src/lib/equipo/{senas,filtros-datos,alumnas,politicas}.ts`, `src/lib/reportes/{alumnas,paquetes}.ts`, `src/lib/panel/alumnas/{direccion,lista}.ts`, `src/lib/panel/ajustes/politicas.ts`, `src/app/panel/alumnas/vista-lista.tsx` (ícono `user-round-x`). Pruebas: `equipo-senas`, `equipo-filtros`, `alumnas-lista`, `alumnas-direccion`, `reportes-alumnas`, `reportes-cuadre`, `equipo-politicas`, `ajustes-politicas-pantalla`.

- [ ] Prueba, que falla: `filtrosDe` da `no_han_vuelto` el día 30 y no el 29; dentro de ese filtro `senaDe` da «Sin clases»; el reporte, la cuenta del filtro y su lista dan las mismas alumnas.
- [ ] `FILTROS` y `FILTROS_DIRECCION` suman `'no_han_vuelto'` después de `'sin_venir'`; `ReglasFiltros` y `DiasDeFiltros`, `renuevaDias`. `DatosAlumna` suma el dato, y la regla de los días queda solo en `filtrosDe`:

```ts
  /** Su último paquete, si todos se le acabaron y alguno no era muestra ni suelta (4b §6); si no, null. */
  seLeAcabo: { paquete: string; fin: string } | null;
```

- [ ] `noHaVuelto` pierde el parámetro `renuevaDias` y pasa a `senas.ts`; `datosDeFiltros` lo llena con `leerPaquetesR`, que acepta las alumnas pedidas (la ficha evalúa a una sola). `reporteAlumnas` usa `filtros.includes('no_han_vuelto')` y deja de leer los paquetes por su cuenta.
- [ ] `no_han_vuelto` no entra en `ORDEN_SENAS`; `senaDe` con ese filtro usa la de «Todas».
- [ ] Frase del filtro: «Se les acabó hace 30 días o más», con el número de la regla. El Inicio no cambia.
- [ ] Política: tercer renglón de «Para seguimiento», «Renovación», «Hasta 30 días después»; hoja «¿Cuántos días tiene para renovar?», de 5 en 5, con la lupa y «Los meses pasados se vuelven a contar con este plazo.». Quitar `renuevaDias` de los excluidos de `tests/equipo-politicas.test.ts:57` y el caso de la línea 110; las reglas pasan de 18 a 19.
- [ ] Medir Alumnas e Inicio con `tests/pg/reportes-medida.pg.test.ts`: menos de un segundo. Pruebas en verde y commit.

### T3 · Direcciones, textos y la puerta

**Archivos nuevos:** `src/lib/panel/reportes/direccion.ts`, `src/lib/panel/reportes/textos.ts`, `src/lib/reportes/puerta.ts`. **Cambia:** `src/lib/reportes/{clases,columnas}.ts`. Pruebas: `tests/reportes-direccion.test.ts`, `reportes-textos.test.ts`, `reportes-puerta.test.ts`.

- [ ] La dirección: `?semana=2027-03-08`, `?mes=2027-02`, `?desde=2027-02-15&hasta=2027-03-05`. Sin nada, o si no se entiende (`periodoDe` da null), este mes.

```ts
export function leerPeriodo(sp: Record<string, string | string[] | undefined>, hoy: string): Periodo;
export function hrefReporte(parte: 'clases' | 'paquetes', s: Seleccion | null): string; // null: sin periodo, este mes
```

- [ ] Los textos del dibujo, puros y probados: nombre del periodo («Este mes», «Febrero», «15 feb a 5 mar»), su renglón («Del 1 al 12 de marzo, hasta hoy»), con qué se compara («En febrero», «La semana pasada», «Del 27 de enero al 14 de febrero»), `frase(pct)` y los renglones de cada alumna.
- [ ] `ReporteClases.aproximado: boolean` pasa a `aproximadas: number`: el dibujo dice cuántas clases («En 31 clases los lugares son aproximados.»). El Excel no cambia de texto.
- [ ] La puerta. Ninguna página llama a `reporteX` directo (lo comprueba una prueba que busca los imports):

```ts
export async function clasesDeReportes(db: Db, e: Equipo, p: Periodo, now: Date) {
  puede(e, 'reportes.ver');
  return reporteClases(db, e, p, now);
}
// Igual: alumnasDeReportes(db, e, now) y paquetesDeReportes(db, e, p, now).
```

- [ ] Prueba de permisos de cada una: sin `reportes.ver`, sin el del dato y con «Ver como». Commit.

### T4 · Las piezas, el periodo y Clases

**Archivos nuevos:** `src/components/panel/reportes/{aro,comparacion,rejilla,fila-alumna,lista-corta,escoger-periodo}.tsx`; `src/app/panel/reportes/clases/{page,loading,error,clases-vista}.tsx`; `src/app/panel/muestrario/reportes/{page.tsx,datos.ts}` con los números de `rep-datos.js` y `rep-r.js`. Pruebas: `tests/reportes-clases-vista.test.tsx`, `tests/e2e/reportes.spec.ts`, `tests/e2e/capturas-reportes.spec.ts`.

- [ ] Muestrario con los estados de los puntos 2 a 6 del dibujo, y prueba de la vista: los dos números siempre juntos, los avisos en cero no salen, las coaches por nombre, y «Quién repite» sin liga cuando `studentId` es null.
- [ ] Las piezas. La rejilla sirve de 6 a 7 días y con las horas que haya; se recorre con teclado y cada disco dice día, hora, porcentaje y sus dos números. Abre en la hora más llena; en computadora también se lee al pasar el cursor.
- [ ] Escoger el periodo: hoja en celular, ventana en tableta, desplegable en computadora. «Otras fechas» con las dos cajas de fecha del panel y el tope de 366 días. Escoger navega; Atrás regresa al anterior.
- [ ] Una coach se abre en su lugar, con solo sus horas (`porCoach[].horas`).
- [ ] Sin clases en el periodo, cargando y no se pudo cargar. Fotos a 390 y 1280 contra el dibujo, en los nueve anchos sin que nada se corte. Commit.

### T5 · Alumnas

**Archivos nuevos:** `src/app/panel/reportes/alumnas/{page,loading,error,alumnas-reporte-vista}.tsx`. Prueba: `tests/reportes-alumnas-vista.test.tsx`.

- [ ] Los tres números que se tocan (pestañas con teclado), la lista del elegido, ocho y «Ver las 12», «Ver en Alumnas» con `hrefDeFiltro`, llamar y WhatsApp con las piezas que ya existen, y el número escrito solo en computadora. Sin teléfono, la flecha. Grupo vacío: «Nadie por aquí». Fotos y commit.

### T6 · Paquetes

**Archivos nuevos:** `src/app/panel/reportes/paquetes/{page,loading,error,paquetes-reporte-vista}.tsx`. Prueba: `tests/reportes-paquetes-vista.test.tsx`.

- [ ] Las dos ruedas: con alguna a tiempo, «11 de 18» y el pedazo en tierra, sin porcentaje ni comparación; resueltas, «60 %» y «12 de 20». «Todavía a tiempo» es de hoy (`aTiempoHoy`); «No renovaron», del periodo. Cuenta desactivada: solo su nombre. Sin paquetes en esas fechas, su renglón. Fotos y commit.

### T7 · La portada, el menú y los estados

**Archivos nuevos:** `src/app/panel/reportes/{page,loading,error,portada-vista}.tsx`. **Cambian:** `src/components/shell/{nav-items,nav-icons}.ts`, `src/lib/panel/{donde-estas,buscador-destinos}.ts`. Pruebas: `tests/reportes-portada.test.tsx`, `nav`, `mas`, `rutas`, `buscador-destinos`.

- [ ] Una tarjeta por parte, cada una con su lectura y su error. Sin un permiso, solo salen las que sí ve; sin `reportes.ver` o sin ninguno de los dos datos, «Sin acceso».
- [ ] Estudio recién abierto (`ultimoMes` null): «3 paquetes todavía a tiempo» y «Enero se completa el 3 de marzo.». La fecha: último día del mes de la primera clase más `renuevaDias` + 1.
- [ ] El menú: `reportes` después de Alumnas, con `reportes.ver` **y** `clases.ver_todas` o `alumnas.ver`; en computadora, abajo con Ajustes. Se enciende (`existe: true`) en este commit, cuando ya hay pantalla.
- [ ] El buscador sigue al menú: Reportes con la frase «Cómo va el estudio», la del dibujo del bloque 5 (`BU5`). Solo ese destino.
- [ ] En computadora, «dónde estás» es el del panel («REPORTES › CLASES», D-55), no la liga «‹ Reportes» del dibujo.
- [ ] «Esta parte no cargó» va en las tarjetas de la portada, que se leen aparte; en Clases todo llega junto.
- [ ] La regla de la barra no cambia: con cuatro partes o menos, Reportes sale ahí y no en «Más». Fotos y commit.

### T8 · Cierre

**Lista, espera su lote (enero), 2026-12-29.** T1 a T7 y los tres primeros pasos de aquí, hechos sobre `a99656e0`; lo que diga la Red queda en el estado de Reportes.

- [x] Traer `reservas-2`. Si trajo migraciones, regenerar la 0034 con lo escrito a mano.
- [x] Revisión de toda la rama contra la spec (Opus, high, aparte) y la comparación final de Fable: cada estado de los puntos 1 a 8, 11 y 12 en todos los anchos, y zoom al 200 %.
- [ ] tsc y lint en cero; Vitest completo, navegador, CI y Red en GitHub, con una sola subida y el OK de la coordinación.
- [ ] Leer la lista de la Red. Se esperan muchas: el menú de computadora cambia en todas las pantallas de Gerencia, además de «Más», Permisos, Políticas y los filtros de Alumnas. Cualquier otra se investiga.
- [ ] «Lista, espera su lote», aquí y en la hoja de ruta. Al unir choca con la Caja (3c) en `nav-items`, `groups` y `reparto`.
