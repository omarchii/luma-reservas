import type { Metadata } from 'next';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { faltaCodigo } from '@/lib/alumna/contrasena-base';
import { alumnaSessionId, requireAlumna } from '@/lib/alumna/session';
import { loadTuSalud } from './cargar';
import { MisDatosVista } from './mis-datos-vista';

export const metadata: Metadata = { title: 'Mis datos' };

/** Mis datos (pantalla A del 2f). En computadora, la columna de 560 px al centro (I8), y Tu salud en una ventana encima (pantalla C). */
export default async function MisDatosPage() {
  const alumna = await requireAlumna();
  const [{ datos, salud }, sessionId] = await Promise.all([loadTuSalud(alumna), alumnaSessionId()]);
  // Entró con su contraseña y no ha probado un código: «Cambiar» el correo pide antes uno al de hoy (caso 15). Lo exige el
  // servidor; esto solo dice qué hoja abre.
  const pideCodigo = sessionId ? await faltaCodigo(db, sessionId, alumna.id) : false;
  return (
    <AppColumns>
      <MisDatosVista datos={datos} salud={salud} pideCodigo={pideCodigo} />
    </AppColumns>
  );
}
