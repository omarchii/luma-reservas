import './_env';
import { release, VariableMal } from './release-pasos';

// La entrada de `pnpm release`: siempre corre, sin guardas. Si algo falla, sale con 1 y el despliegue no sigue.
release().catch((error) => {
  if (error instanceof VariableMal) console.error(`[release] ${error.message}`);
  else console.error('[release] falló', error);
  process.exit(1);
});
