import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/** Better Auth de la alumna en el navegador. Misma dirección de la página, otra ruta que la del equipo. */
export const alumnaAuthClient = createAuthClient({ basePath: '/api/alumna/auth', plugins: [emailOTPClient()] });
