/*
 * El Inicio de un puesto sin clases ni alumnas y el Inicio en blanco (spec del panel, parte 2, 5.3; dibujo `iniciop`).
 * Puro: lo usan el Inicio (servidor) y sus piezas (navegador). Sus círculos (Galería, Equipo y Estudio) están con los
 * demás, en `circulos.ts`.
 */

const VE_CLASES_O_ALUMNAS = ['clases.ver_todas', 'clases.ver_propias', 'alumnas.ver'] as const;
const CAMBIA_LA_PAGINA = ['estudio.editar', 'equipo.editar', 'galeria.editar'] as const;

/** La definición, la única (5.3): una cuenta con algún permiso que no ve clases ni alumnas. */
export const sinClasesNiAlumnas = (p: ReadonlySet<string>) => p.size > 0 && !VE_CLASES_O_ALUMNAS.some((k) => p.has(k));

/** Sin ningún permiso: «Sin puesto», o con todo apagado a mano. */
export const inicioEnBlanco = (p: ReadonlySet<string>) => p.size === 0;

/** «Hay N cambios por publicar» · «Los publica Gerencia»: cambia la página y no publica. */
export const avisaPorPublicar = (p: ReadonlySet<string>) => !p.has('web.publicar') && CAMBIA_LA_PAGINA.some((k) => p.has(k));

export const cambiosPorPublicar = (n: number) => `Hay ${n} ${n === 1 ? 'cambio' : 'cambios'} por publicar`;
export const LOS_PUBLICA = 'Los publica Gerencia';
export const TU_PANEL = 'Tu panel enseña lo que tu cuenta deja ver';
export const PIDESELO = 'Si te falta algo para tu trabajo, pídeselo a Gerencia.';
export const EN_BLANCO_TITULO = 'Por ahora, tu panel está en blanco';
export const EN_BLANCO_TEXTO = 'Tu cuenta todavía no tiene nada prendido. Pídele a Gerencia lo que necesites para tu trabajo.';
