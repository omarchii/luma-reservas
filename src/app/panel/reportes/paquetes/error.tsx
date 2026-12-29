'use client';

import { ErrorDeReporte } from '@/components/panel/reportes/error-de-reporte';

export default function ErrorDePaquetes({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  return <ErrorDeReporte titulo="Paquetes" retry={retry} reset={reset} />;
}
