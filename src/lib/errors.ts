/** Error cuyo mensaje se puede mostrar tal cual en pantalla (español simple). */
export class UserFacingError extends Error {
  /** Campo del formulario al que se refiere el error, si lo hay (por ejemplo 'email'). */
  readonly field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
    this.name = 'UserFacingError';
  }
}
