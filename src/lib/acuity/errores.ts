/**
 * Error del importador de Acuity: trae todos los problemas juntos (`lista`), para enseñarlos de una vez. Lo leen el
 * usuario y las dueñas en la consola de los scripts, que imprimen `lista.join('\n')` y salen con código 1. No es
 * `UserFacingError`: nadie de la app lo ve.
 */
export class ErrorAcuity extends Error {
  readonly lista: string[];

  constructor(lista: string[]) {
    super(lista.join('\n'));
    this.name = 'ErrorAcuity';
    this.lista = lista;
  }
}
