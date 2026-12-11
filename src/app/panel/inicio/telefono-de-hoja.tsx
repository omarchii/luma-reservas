import { Phone } from 'lucide-react';
import { TelefonoConLigas } from '@/components/panel/hoja-alumna-clase';
import { Pie } from '@/components/panel/hoja-d33';
import { ligasDeTelefono } from '@/lib/panel/telefono';

/**
 * Su teléfono dentro de una hoja del Inicio, en su tarjeta blanca, con llamar y WhatsApp (`.b4-tl`, p4-linea.css:30-34; en computadora, a 24 como toda tarjeta). La
 * usan «Para celebrar hoy» y «no se ha enterado». Sin un número que se pueda marcar, «No tenemos su celular.». Pinta lo que
 * recibe: quién puede verlo lo decide cada hoja, que sin permiso no la pone (vacío sería «no tiene», y no se sabe).
 */
export function TelefonoDeHoja({ telefono, nombre }: { telefono: string | null; /** A quién, para el lector: «Llamarle a Natalia». */ nombre: string }) {
  if (!telefono || !ligasDeTelefono(telefono)) return <Pie icono={<Phone aria-hidden />}>No tenemos su celular.</Pie>;
  return (
    // Aquí va solo en su tarjeta: sin la línea de arriba que lleva bajo los datos de la alumna (p4-linea.css:32).
    <div className="rounded-[1.5rem] bg-surface px-[1.125rem] py-3.5 shadow-card lg:p-6 [&>div]:border-t-0 [&>div]:pt-0">
      <TelefonoConLigas telefono={telefono} nombre={nombre} />
    </div>
  );
}
