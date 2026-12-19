// La foto de la base (T7): lo que el plan necesita leer de LÜMA, solo con `select`.
import type { DbOrTx } from '@/db';
import type { BookingRules } from '@/lib/booking/rules';
import type { PackageView } from '@/lib/booking/decide';
import type { CuentaParecida, Existente } from './cuentas';
import type { TipoLuma } from './paquetes';

export type ClaseFoto = {
  key: string; // = startsAt
  classId: string | null;
  fecha: string;
  hora: string;
  startsAt: string; // toISOString() de studioInstant(fecha, hora)
  coach: string;
  programada: boolean;
  libres: number;
};

export type FotoBase = {
  ahora: string; // ISO de `now`
  clasesHasta: string | null; // hasta qué día existen clases creadas
  tipos: TipoLuma[]; // tipos de paquete de LÜMA
  reglas: BookingRules;
  existentes: Map<string, Existente>; // correo limpio → cuenta (lower(email)), de los correos pedidos
  parecidas: CuentaParecida[]; // R11: todas las cuentas de alumna de LÜMA, ordenadas por id
  clases: Map<string, ClaseFoto>; // de `corte` a `hasta`; las que no existen salen de horasPara con classId null
  ocupadas: Map<string, Set<string>>; // correo → keys de clases donde ya tiene lugar en pie
  usadasDia: Map<string, Map<string, Record<string, number>>>; // correo → fecha → usedThatDay por id de paquete
  paquetesLuma: Map<string, PackageView[]>; // R21: correo → sus paquetes en LÜMA (como loadPackages, sin anulados)
  muestras: { correos: Set<string>; celulares: Set<string> }; // R13, R18: quien ya tomó muestra (sin anulados)
  apartadas: Map<string, Map<string, string>>; // R25: key de clase → studentId → reformerId que su oferta en pie le aparta
  codigosImportados: Map<string, string>; // R24: código → día (AAAA-MM-DD, Cancún) de su corrida
  idsImportados: Map<string, string>; // R24: id_acuity → día de su corrida
};

export async function fotoDeLaBase(
  _db: DbOrTx,
  _correos: string[],
  _corte: string,
  _hasta: string,
  _now: Date,
): Promise<FotoBase> {
  throw new Error('falta');
}
