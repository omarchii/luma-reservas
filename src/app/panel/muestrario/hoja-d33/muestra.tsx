'use client';

import { Bell, CircleX, Clock, Users } from 'lucide-react';
import { useState } from 'react';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';

type Abierta = 'hoja' | 'hoja-error' | null;

/** La hoja D-33, el «Listo» y cargando con forma, para el navegador y las capturas. El boleto de mentira lo cambia A2. */
export function MuestraHoja({ abierta: alAbrir }: { abierta: Abierta }) {
  const [abierta, setAbierta] = useState(alAbrir !== null);
  // Aparte, y solo cambia al abrir: mientras la hoja baja sigue con lo que traía.
  const [conError, setConError] = useState(alAbrir === 'hoja-error');
  const abrir = (error: boolean) => {
    setConError(error);
    setAbierta(true);
  };
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">La hoja D-33</h1>
      <NumerosGrandes>
        <NumeroGrande valor={3} etiqueta="con lugar" icono={<Users aria-hidden />} />
        <NumeroGrande valor={1} etiqueta="en espera" icono={<Clock aria-hidden />} />
      </NumerosGrandes>
      <Forma />
      <div className="flex flex-wrap gap-2.5">
        <Button variant="outline" onClick={() => avisarListo('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.')}>
          Avisar «Listo»
        </Button>
        <Button variant="outline" onClick={() => avisarListo('Listo. Se agregó la clase de las 7:00 PM.', async () => ({ ok: true, data: undefined }))}>
          «Listo» con «Deshacer»
        </Button>
        <Button variant="outline" onClick={() => abrir(false)}>
          Abrir la hoja
        </Button>
        <Button variant="outline" onClick={() => abrir(true)}>
          Abrir la hoja con error
        </Button>
      </div>
      <HojaD33
        open={abierta}
        onOpenChange={setAbierta}
        icono={<CircleX />}
        titulo="¿Cancelar la clase de las 10:00 AM?"
        bajoTitulo="Les avisamos a las tres que tienen lugar."
        bajoTituloSoloPc
        boleto={<div className="rounded-[1.25rem] bg-surface p-4 shadow-card">Boleto (A2)</div>}
        apoyo={[
          <Pie key="a" icono={<Bell aria-hidden />}>
            Les llega en su app y por correo.
          </Pie>,
        ]}
        secundarias={<Button variant="link">Ver a quiénes</Button>}
        error={conError ? 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.' : null}
        botones={
          <BotonesHoja
            principal={<Button>Sí, cancelar la clase</Button>}
            secundario={
              <Button variant="outline" onClick={() => setAbierta(false)}>
                No, dejarla
              </Button>
            }
          />
        }
      >
        <NumerosGrandes>
          <NumeroGrande valor={3} etiqueta="con lugar" icono={<Users aria-hidden />} />
          <NumeroGrande valor={1} etiqueta="en espera" icono={<Clock aria-hidden />} />
        </NumerosGrandes>
      </HojaD33>
    </>
  );
}
