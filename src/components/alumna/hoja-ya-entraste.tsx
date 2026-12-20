'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { cerrarYaEntrasteAction, guardarContrasenaAction } from '@/app/alumna/_acciones/contrasena';
import { avisarAhora } from '@/components/alumna/aviso-al-volver';
import { HojaContrasena, aResultado } from '@/components/alumna/hoja-contrasena';
import { ASheet } from '@/components/alumna/sheet';
import { AVISO_CONTRASENA, LISTO_CAMBIADA, LISTO_CREADA, PASO_TIEMPO_CAMBIAR, PASO_TIEMPO_CREAR } from '@/lib/alumna/contrasena-textos';

/**
 * Al cerrar, el foco va al título de la página (nadie la abrió con un toque): el primero que está puesto en este ancho
 * (Paquetes trae uno para computadora, escondido en celular, y otro solo para el lector).
 */
function alTitulo(): HTMLElement | true {
  const titulo = [...document.querySelectorAll<HTMLElement>('main h1, main h2')].find((h) => h.getClientRects().length > 0);
  if (!titulo) return true;
  if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1');
  return titulo;
}

type Props = {
  /** Lo que manda el armazón (`hojaYaEntraste`): la hoja que le toca, o ninguna. */
  modo: 'crear' | 'cambiar' | null;
  /** Para el gestor de contraseñas: guarda la pareja correo y contraseña. */
  email: string;
};

/**
 * «Ya entraste» (`j-cre`, `j-ven` de la página 1 del acceso; plan del fondo, opción A, aprobado el 2026-12-16): tras entrar
 * con código, la hoja «Crea tu contraseña» o «Tu contraseña nueva» sube en la página a la que iba, ya con su sesión. La
 * abre el armazón de la app con la marca de esta sesión y se queda abierta aunque el armazón deje de mandarla (se puso al
 * día, guardó en otra pestaña): así el aviso del pase vencido sí sale. La hoja y sus textos son los de siempre
 * (`HojaContrasena`, la misma de Tu cuenta).
 *
 * La ✕ (y Esc, tocar fuera, deslizar) solo cierra: ya está donde iba. Quita la marca (recargar ya no la enseña) y vuelve a
 * leer la página: salen las hojas que esperaban («Se liberó tu lugar», la meta). Al guardar, la hoja baja y sale «Listo…»
 * en esta misma página, sin recargar. Nunca se cierra mientras guarda ni tras guardar.
 */
export function HojaYaEntraste({ modo: delArmazon, email: delCorreo }: Props) {
  const router = useRouter();
  // Lo de la primera vez: si la sesión se cierra en otro aparato, el armazón la manda sin modo ni correo.
  const [modo] = useState(delArmazon);
  const [email] = useState(delCorreo);
  // Se abre un cuadro después de hidratar, no desde el servidor: si la página a la que iba abre su propia hoja al llegar
  // (la clase en celular, Elegir tu lugar), la de la contraseña se abre después y queda encima, con el foco: va primero.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!modo) return;
    const cuadro = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(cuadro);
  }, [modo]);
  const [guardando, setGuardando] = useState(false);
  // `onGuardando(false)` llega igual tras guardar, así que `guardando` no basta.
  const yaGuardo = useRef(false);
  // El pase venció o se perdió (`j-ven`): la hoja se queda quieta con este aviso y la ✕ como salida.
  const [vencido, setVencido] = useState<string>();
  if (!modo) return null;

  function cerrar() {
    if (guardando || yaGuardo.current) return false;
    setOpen(false);
    void cerrarYaEntrasteAction()
      .catch(() => undefined)
      .then(() => router.refresh());
  }

  return (
    // Sube sobre el teclado del celular y lleva 12 px entre piezas, como Entrar (`.gj-cre .hoja{gap:12px}`).
    <ASheet open={open} onClose={cerrar} size="sm" teclado className="[--a-hueco:12px]" finalFocus={alTitulo}>
      <HojaContrasena
        rotulo="Ya entraste"
        modo={modo}
        email={email}
        onGuardar={(password) => guardarContrasenaAction({ password }).then(aResultado)}
        onGuardando={setGuardando}
        onListo={(creada) => {
          yaGuardo.current = true;
          setOpen(false);
          avisarAhora(creada ? LISTO_CREADA : LISTO_CAMBIADA, AVISO_CONTRASENA);
          // Guardar gastó el pase y con él se fue la marca: solo se vuelve a leer la página (Tu cuenta dice «Cambiarla»).
          router.refresh();
        }}
        onPaseVencido={() => setVencido(modo === 'crear' ? PASO_TIEMPO_CREAR : PASO_TIEMPO_CAMBIAR)}
        vencido={vencido}
      />
    </ASheet>
  );
}
