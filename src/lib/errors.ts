/** Error cuyo mensaje se puede mostrar tal cual en pantalla (español simple). */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}
