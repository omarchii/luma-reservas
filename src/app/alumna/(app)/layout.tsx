import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { RefreshAlumnaSession } from '@/components/alumna/refresh-session';
import { SaldoCard } from '@/components/alumna/saldo-card';
import { AlumnaShell } from '@/components/alumna/shell';
import { db } from '@/db';
import { ALUMNA_PATH_HEADER } from '@/lib/alumna/host';
import { safeReturn } from '@/lib/alumna/safe-return';
import { loadSaldo, saldoTexto } from '@/lib/alumna/saldo';
import { getAlumna } from '@/lib/alumna/session';

/**
 * Las pantallas de la app, dentro del armazón. Sin cuenta no hay armazón: cada página decide (el horario sin cuenta
 * o mandar a Entrar). Con cuenta y un paso pendiente de la primera vez, primero ese paso.
 * Aquí se pasan los huecos del armazón: `pass` (el saldo, 2c) y `bell` (la campana, 2e).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (!alumna) return children;
  if (alumna.firstTime) {
    // Le falta un paso: a terminarlo, y de ahí de regreso a donde iba (safeReturn deja pasar solo rutas de la app).
    const volver = safeReturn((await headers()).get(ALUMNA_PATH_HEADER));
    redirect(volver === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(volver)}`);
  }
  const saldo = saldoTexto(await loadSaldo(db, alumna.id, new Date()));
  return (
    <>
      {/* Renueva la cookie de 90 días una vez por carga (getAlumna no puede: corre en el servidor sin escribir cookies). */}
      <RefreshAlumnaSession />
      <AlumnaShell alumna={{ name: alumna.name, lastName: alumna.lastName }} pass={<SaldoCard texto={saldo} />}>
        {children}
      </AlumnaShell>
    </>
  );
}
