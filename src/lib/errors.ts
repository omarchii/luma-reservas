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

/** Otra persona guardó lo mismo después de que se abrió el formulario. */
export class ConflictError extends UserFacingError {
  readonly code = 'conflict' as const;
  constructor(message = 'Alguien más cambió esto hace un momento.') {
    super(message);
    this.name = 'ConflictError';
  }
}
