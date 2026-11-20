# Propuesta 3 · "La luz del estudio"

Hecha desde cero. No se abrieron el panel de hoy ni las Propuestas 1 y 2. Punto de partida: la opción A del login, lumapilates.mx y el Instagram del estudio.

Cada archivo trae arriba la barra gris con **Color: LÜMA | Libre** y **Estado: …**. El color se recuerda entre pantallas (localStorage) y se puede forzar con `?color=libre` o `?color=luma`. Los estados también se abren con `#estado` (por ejemplo `11-publicar.html?color=libre#publicando`).

## Concepto

- El panel es **el estudio visto desde adentro**: papel marfil, fotos reales a todo color y sin velo (como en el login A), y los retratos de las coaches en **arco**, la forma de los espejos y los nichos.
- **Una luz cálida señala lo que pide atención**: late en "3 cambios sin publicar", enciende la tarjeta bajo el cursor, rodea la palomita de "¡Listo!" y llena el nicho de los estados vacíos. Es la luz ámbar de los nichos del Instagram convertida en lenguaje de interfaz.
- **Títulos editoriales con una sola palabra destacada** ("Tu página está *al día.*"), como "The greatest wealth is *health*" en la pared del estudio.
- **Todo gira alrededor de "tu página"**: cada pantalla de edición muestra al lado cómo se verá en lumapilates.mx, con los colores reales de la web, y nada sale hasta publicar.
- **Se habla como persona**: "Qué gusto verte", "Esta parte la llevan las dueñas", "Gaby puede proponer cambios a su perfil y editar la galería. Nada más."
- Pensado para mujeres de 20 a 60 sin perfil técnico, sin rosa por default ni diminutivos: letra de 16 px o más, botones de 48 px, un botón principal por pantalla, y casi todo se puede deshacer.
- En computadora, el menú vive sobre un marco y el contenido en una **hoja redondeada** (el mismo gesto del marco de la foto del login). En celular, una **barra flotante** con las secciones a la vista.

## Computadora frente a celular

| | Computadora (1440) | Celular (390) |
|---|---|---|
| Navegación | Menú lateral fijo con grupos ("Tu página", "Accesos", "Para ti"), migas de pan y buscador **Ctrl K** | Barra flotante inferior con 4 secciones y "Más"; flecha de regreso en las pantallas hijas |
| Publicar | Pastilla "3 cambios sin publicar · Publicar" siempre arriba a la derecha | La misma pastilla, compacta, arriba; el botón grande va fijo abajo solo en la pantalla de Publicar |
| Guardar | Barra flotante centrada abajo que aparece al cambiar algo | La barra de navegación **se transforma** en la barra de guardar (no se puede salir sin decidir) |
| Vista previa | Columna fija a la derecha, en vivo, mientras se escribe | Botón "Ver cómo se ve" que abre una hoja desde abajo |
| Inicio | Mosaico: portada con foto, "Por revisar", tres secciones, actividad y atajos | Una columna en el mismo orden de importancia |
| Equipo | Renglones con asa, número, flechas y etiqueta; a la derecha la solicitud y la tira "Así salen en tu página" que se reordena en vivo | Lista limpia; el orden se cambia en un modo aparte ("Cambiar el orden" / "Listo") con asa y flechas grandes |
| Galería | Las 3 fotos acomodadas como en la web (vertical a la izquierda, dos a la derecha) | Tres tarjetas apiladas |
| Usuarios | Tabla con columnas (rol, qué puede editar, último ingreso, estado), filtro y búsqueda | Renglones con foto, correo y estado |
| Solicitud | Antes y después lado a lado, con la decisión fija a la derecha | Selector "Hoy en tu página / Como quedaría" y barra de decisión fija abajo |
| Hojas | Entran por la derecha (480 px) y dejan ver la pantalla | Suben desde abajo, se arrastran para cerrar y siempre tienen botón de cerrar |
| Avisos emergentes | Abajo a la derecha | Abajo, sobre la barra |

## Sistema de movimiento

- **Tres curvas.** Resorte suave (`linear()` con un rebote mínimo) para lo que entra y se asienta: hojas, diálogos, interruptor, barra flotante, reordenar. Salida suave `cubic-bezier(.22,1,.36,1)` para entradas, tarjetas y fotos. Aceleración `cubic-bezier(.55,0,.8,.3)` para lo que se va.
- **Cinco duraciones.** 110 ms presión (escala .97), 180 ms color y foco, 280 ms tarjetas y avisos, 520 ms hojas y resortes, 800 ms entrada de pantalla y fotos.
- **Entrada escalonada**: las piezas suben 16 px con 70 ms entre una y otra.
- **Cambio de vista** con View Transitions del navegador: fundido corto entre estados y entre pantallas; el menú y la barra no se mueven. Si el navegador no lo soporta, el cambio es directo.
- **Momentos**: la luz que late en la pastilla de publicar; la luz que sigue al cursor en las tarjetas; la palomita que se dibuja con un halo; la foto que "se asienta" al entrar; el barrido de luz mientras se publica; los renglones que se acomodan solos al reordenar (FLIP); el destello ámbar en la vista previa justo donde cambió algo.
- **Reducir movimiento**: todo pasa a ser instantáneo; solo se conserva el indicador de "guardando".
- Demos en vivo en `00-kit.html#mov`.

## Las dos paletas

Las dos usan las mismas variables; solo cambian valores (y la tipografía de títulos en Libre). Contrastes calculados con la fórmula de WCAG; el kit los vuelve a calcular en vivo.

### LÜMA (la marca, tal cual)

Marfil `#f9f3e8` de fondo, papel `#fffdf8`, marco `#efe7d6`, carbón `#2c2c2c`, tierra profundo `#9c5449`. El carbón manda (botón principal, barra flotante), la tierra señala (enlaces, palabra destacada, contadores) y al pasar el cursor el botón se vuelve tierra, igual que en la web. Young Serif + Outfit.

| Par | Contraste |
|---|---|
| Texto carbón sobre marfil | 12.6 : 1 |
| Texto suave `#5b524a` sobre marfil / sobre tinte | 6.9 / 6.3 |
| Botón principal (marfil sobre carbón) / con cursor (sobre tierra) | 12.6 / 5.0 |
| Tierra profundo sobre marfil / sobre papel | 5.0 / 5.5 |
| Pastilla de acento `#7f4238` sobre `#f4e3da` | 6.2 |
| Contador (papel sobre tierra) | 5.5 |
| Bien / ámbar / error (texto sobre su tinte) | 6.3 / 7.6 / 8.1 |
| Menú lateral y texto suave del menú | 11.4 / 6.2 |
| Borde de campo `#7a705f` sobre papel | 4.8 (se pide 3) |

### Libre ("Jardín y miel")

La que yo habría elegido. Sale del propio Instagram: las plantas y el matcha (verde botella `#1b4a3e`, tinta `#15302a`), la luz ámbar de los nichos (miel `#f0b54a`) y la pared crema (`#f6f2e7`). El verde manda y la miel señala. El menú lateral y la barra flotante son verde botella, así que el panel se distingue de la web sin dejar de ser LÜMA: mismo papel cálido, mismas fotos, mismos arcos. Evita el terracota-rosa esperable en "apps para mujeres" y da más separación entre "marca" y "atención" (en LÜMA las dos cosas las hace la tierra).

Tipografía de títulos: **Fraunces** (variable, con itálica real) en lugar de Young Serif, porque Young Serif no tiene itálica y la palabra destacada en itálica es justo el gesto de la pared ("is *health*"). El texto sigue en Outfit.

| Par | Contraste |
|---|---|
| Tinta `#15302a` sobre crema | 12.6 : 1 |
| Texto suave `#40564d` sobre crema / sobre tinte | 7.1 / 6.5 |
| Botón principal (crema sobre verde) / con cursor | 9.3 / 13.5 |
| Enlace verde `#1f5c4c` sobre crema | 7.0 |
| Palabra destacada miel oscuro `#8f560a` sobre crema | 5.4 |
| Contador y barra activa (tinta sobre miel) | 7.7 |
| Bien / ámbar / error (texto sobre su tinte) | 6.2 / 7.3 / 8.0 |
| Menú lateral y texto suave del menú | 11.5 / 7.6 |
| Borde de campo `#5f7268` sobre papel | 5.1 (se pide 3) |

La miel nunca se usa como texto sobre claro; solo como relleno con tinta encima.

## Qué cambia de comportamiento frente a un panel típico

1. **Deshacer en lugar de preguntar.** Reordenar, regresar un cambio, quitar un renglón, cambiar un permiso, retirar una propuesta: se hace al instante y aparece un aviso con "Deshacer" durante 7 segundos (se detiene mientras se mira). Solo se confirma con diálogo lo que no se arregla con un toque: desactivar la cuenta de alguien.
2. **Guardar y publicar son dos cosas distintas y siempre visibles.** Guardar es la barra de abajo (frecuente, al pulgar). Publicar es la pastilla de arriba (deliberado). Todo aviso de guardado lo repite: "Saldrá en tu página cuando publiques."
3. **La barra de navegación se convierte en la de guardar** mientras hay cambios sin guardar, en vez de un aviso de "¿segura que quieres salir?".
4. **Vista previa real y en vivo** con los colores de la web, y un destello donde cambió algo.
5. **Permisos en palabras.** Arriba de los interruptores, una frase que se reescribe sola: "Gaby puede proponer cambios a su perfil y editar la galería. Nada más." Lo que se sale del rol se marca "Extra para una coach" y hay un "Volver a lo normal".
6. **"Ver el panel como Gaby"** enmarcado y en solo lectura, con lo que sí ve y lo que tiene con candado.
7. **Publicar se revisa cambio por cambio**, con quién lo hizo, antes y después, y "Regresar a como está en la página" por renglón. Si falla: "no se perdió nada" y Reintentar. Al terminar, historial de publicaciones.
8. **El recorte enseña dónde va el nombre**: al acomodar la foto se ve la franja oscura de la tarjeta, para que la cara no quede tapada.
9. **Límite de texto amable**: el anillo se llena, dice "Te pasaste por 28" y muestra tachado lo que sobra, en vez de cortar o bloquear el campo.
10. **La coach ve el camino de su cambio** en tres pasos (Tú propones, Una dueña revisa, Sale en la página) y puede retirar su propuesta; si le piden un ajuste, lee el mensaje de la dueña con su foto.
11. **Rechazar es "pedirle un ajuste"**, con motivos de un toque que escriben el mensaje y el mensaje obligatorio, para que la coach sepa qué hacer.
12. **Sin acceso no es un error**: "Esta parte la llevan las dueñas", con a dónde ir.
13. **Descripción de foto opcional** (como en la web: sin descripción es decorativa), con sugerencia de un toque.
14. **Mi cuenta** incluye tamaño de letra (Normal, Grande, Más grande).

## Notas de alcance

- Etiquetas en mayúsculas espaciadas y las de la barra flotante van a 13–14 px; todo el texto de lectura, ayudas y errores va a 16 px o más.
- El correo real del estudio es de Gmail; en las maquetas se usa `hola@lumapilates.mx`. Los correos de las coaches son `@ejemplo.mx`.
- "Recepción" y "Daniela" son cuentas de ejemplo. El nombre y texto que Andrea "propone" y el texto nuevo de Gaby son inventados para mostrar el flujo.
- Las transiciones entre archivos (`@view-transition`) son mejora progresiva: abriendo los HTML desde disco pueden no verse; entre estados sí.
- Los fuentes de trabajo (CSS y JS comunes, un módulo por pantalla y `build.mjs`) están en `scratchpad\_p3src\`.

## Fuentes

Abiertas y leídas en esta sesión:

1. Nielsen Norman Group, "Bottom Sheets: Definition and UX Guidelines". Botón de cerrar visible además del asa, no apilar hojas, no usarlas para tareas largas, y que "abajo" no siempre es lo más alcanzable (por eso Publicar va arriba). https://www.nngroup.com/articles/bottom-sheet/
2. Chrome for Developers, "What's new in view transitions (2025 update)". Soporte de transiciones de vista (Chrome y Edge 111, Safari 18, Firefox 144) y uso como mejora progresiva. https://developer.chrome.com/blog/view-transitions-in-2025
3. Chrome for Developers, "Smooth transitions with the View Transition API". Detección de `document.startViewTransition` y cambio directo si no existe. https://developer.chrome.com/docs/web-platform/view-transitions

Consultadas por resumen de búsqueda (guías de práctica y blogs, no estudios; sirven de orientación):

4. Visa Product Design System, "Panel". Paneles a la derecha en web y abajo en celular. https://design.visa.com/components/panel/usage/
5. Air France y KLM Design System, "Bottom sheet". No usar hoja inferior en computadora sin adaptarla a panel o diálogo. https://design.klm.com/latest/components/bottom-sheet/usage-BbiVuOqR
6. LogRocket, "UX reversible actions framework" y "Double-check user actions". Deshacer para lo recuperable, diálogo para lo que no lo es. https://blog.logrocket.com/ux-design/ux-reversible-actions-framework/ · https://blog.logrocket.com/ux-design/double-check-user-actions-confirmation-dialog
7. Smashing Magazine, "A Complete Guide To Live Validation UX". Validar al salir del campo y al guardar, no en cada tecla; quitar el error al corregir. https://smashingmagazine.com/2022/09/inline-validation-web-forms-ux/
8. Nielsen Norman Group, "Designing Empty States in Complex Applications". El vacío explica por qué y da el siguiente paso. https://nngroup.com/articles/empty-state-interface-design
9. AppMySite, "Bottom navigation bar in mobile apps" y UX Planet, "Tab Bars are the new Hamburger Menus". Secciones a la vista abajo y "Más" para el resto. https://blog.appmysite.com/bottom-navigation-bar-in-mobile-apps-heres-all-you-need-to-know/ · https://uxplanet.org/tab-bars-are-the-new-hamburger-menus-9138891e98f4
10. Wavespace, "8 UI Design Trends in 2026" y Lollypop, "Top UI trends 2026". Mosaicos tipo bento, microinteracciones como base, tipografía expresiva y variable, barras que cambian según la tarea. https://www.wavespace.agency/blog/ui-design-trends · https://lollypop.design/blog/2026/february/top-ui-trends-2026/
11. UX Collective, "Material 3 Expressive: building on the failures of flat design" y OrangeLoops, "Liquid Glass vs Material 3 Expressive". Resortes y énfasis claro en la acción principal; el vidrio translúcido se usa aquí solo sobre fotos, por legibilidad. https://uxdesign.cc/material-3-expressive-building-on-the-failures-of-flat-design-d7a9bb627298 · https://orangeloops.com/2025/12/liquid-glass-vs-material-3-expressive-next%e2%80%91gen-ui-design-compared/
12. Harvard Advanced Leadership Initiative, "Shrink It and Pink It" e Input, "What it means for an app to be 'for women'". Diseñar para ellas sin rosa por default ni tono infantil. https://sir.advancedleadership.harvard.edu/articles/shrink-it-and-pink-it-gender-bias-product-design · https://www.inputmag.com/culture/what-it-means-for-app-to-be-for-women
13. Flo Health, "How we evolved and enriched the main screen of the Flo app". Pantalla principal limpia, con lo importante primero. https://medium.com/flo-health/how-we-evolved-and-enriched-the-main-screen-of-the-flo-app-part-1-stories-cee6f4035e5
14. Blake Crosley, "Headspace: Designing for Calm" y Calm Technology (Amber Case). Formas redondeadas, calidez y pedir la menor atención posible. https://blakecrosley.com/guides/design/headspace · https://calmtech.com/
15. WebDesignHot, "Aesop design.md" y thoughtbot, "Design Inspiration: Glossier". Lienzo marfil, tinta grafito, un solo titular serif y mucha contención; la foto editorial primero. https://www.webdesignhot.com/design.md/aesop/ · https://thoughtbot.com/blog/design-inspiration-glossier
16. Interiors + Sources y Dezeen sobre color 2026 (Cloud Dancer, verdes ahumados, tonos profundos con neutros cálidos). Apoyo para la paleta Libre. https://iands.design/design-innovation/trends/blog/55338452/neutrals-and-jewel-tones-inspire-color-in-2026 · https://www.dezeen.com/2025/12/04/lofty-white-cloud-dancer-pantone-colour-of-the-year-2026/amp/
17. Glofox, "Pilates studio software comparison" y reseñas de Arketa en Capterra. Qué se le critica a los paneles del sector (interfaz confusa) y qué se valora (app de marca limpia). https://www.glofox.com/blog/pilates-studio-software-comparison/ · https://www.capterra.com/p/212718/Sutra-Fitness/reviews/

De conocimiento previo, sin abrir en esta sesión: WCAG 2.2 (contraste 1.4.3, tamaño de objetivo 2.5.8, autenticación accesible 3.3.8) y las fuentes del login A (`login\notas.md`).

No encontré material de primera mano sobre Mindbody, ClassPass, Momence, Bloom, Alo ni Equinox; no los cito como respaldo.
