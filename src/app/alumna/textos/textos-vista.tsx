'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { aceptarTextosAction, textosPendientesAction } from '@/app/alumna/_acciones/textos';
import { dejarAviso } from '@/components/alumna/aviso-al-volver';
import type { StudioContact } from '@/lib/alumna/contacto';
import { AVISO_TEXTOS, MIENTRAS_LO_LEIAS, NO_SE_PUDO_GUARDAR, entrarDesdeTextos, graciasTextos } from '@/lib/alumna/textos-ruta';
import { SESSION_CLOSED } from '@/lib/messages';
import { HojaSalir, HojaTextoCompleto } from './hojas-textos';
import { TextosCuerpo, type LecturaPendientes } from './textos-cuerpo';

/**
 * Lee lo pendiente al llegar (así «cargando» y «no se pudo cargar» existen y se prueban) y acepta. Al aceptar deja el
 * «Gracias…» y regresa a donde iba. Si mientras leía cambió algo más, vuelve a leer y lo dice (`MIENTRAS_LO_LEIAS`).
 * Un error que no es de red (por ejemplo «Tu sesión se cerró…») sale con su texto en el lugar del error: dice qué pasó.
 */
export function TextosVista({ nombre, volver, contacto, escribenos }: { nombre: string; volver: string; contacto: StudioContact; escribenos: string | null }) {
  const router = useRouter();
  const [lectura, setLectura] = useState<LecturaPendientes>({ tipo: 'cargando' });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState<'terminos' | 'privacidad' | null>(null);
  const [saliendo, setSaliendo] = useState(false);
  const ocupado = useRef(false);

  /** Pone lo leído: la lista, «no se pudo cargar» o, sin nada pendiente (lo aceptó en otra pestaña), de regreso. */
  const aplicar = useCallback(
    (r: Awaited<ReturnType<typeof textosPendientesAction>> | null) => {
      // Sin sesión (se venció mientras leía): a Entrar, con a dónde iba. Carga completa: ya no hay sesión que conservar.
      if (r && !r.ok && r.message === SESSION_CLOSED) window.location.replace(entrarDesdeTextos(volver));
      else if (!r || !r.ok) setLectura({ tipo: 'nocarga' });
      else if (r.data.pendientes.length === 0) router.replace(volver);
      else setLectura({ tipo: 'lista', datos: r.data });
    },
    [router, volver],
  );
  const leer = async () => aplicar(await textosPendientesAction().catch(() => null));

  useEffect(() => {
    // Se lee una vez al llegar, ya en el navegador.
    let vivo = true;
    void textosPendientesAction()
      .catch(() => null)
      .then((r) => {
        if (vivo) aplicar(r);
      });
    return () => {
      vivo = false;
    };
  }, [aplicar]);

  async function aceptar() {
    if (ocupado.current || lectura.tipo !== 'lista') return;
    ocupado.current = true;
    setGuardando(true);
    setError(null);
    const { version, pendientes } = lectura.datos;
    const r = await aceptarTextosAction({ version, documentos: pendientes.map((p) => p.documento) }).catch(() => null);
    if (r?.ok) {
      dejarAviso(graciasTextos(nombre), AVISO_TEXTOS);
      // Se queda «Guardando…» hasta que llega la otra pantalla.
      router.replace(volver);
      return;
    }
    if (r && r.message === SESSION_CLOSED) {
      window.location.replace(entrarDesdeTextos(volver));
      return;
    }
    if (r && r.message === MIENTRAS_LO_LEIAS) await leer();
    setError(r ? r.message : NO_SE_PUDO_GUARDAR);
    setGuardando(false);
    ocupado.current = false;
  }

  const abierto = lectura.tipo === 'lista' ? (lectura.datos.pendientes.find((p) => p.documento === leyendo) ?? null) : null;
  return (
    <>
      <TextosCuerpo
        nombre={nombre}
        lectura={lectura}
        guardando={guardando}
        error={error}
        escribenos={escribenos}
        tapado={!!abierto || saliendo}
        alAceptar={() => void aceptar()}
        alLeer={setLeyendo}
        alSalir={() => setSaliendo(true)}
        alReintentar={() => {
          setLectura({ tipo: 'cargando' });
          void leer();
        }}
      />
      <HojaTextoCompleto texto={abierto} contacto={contacto} onClose={() => setLeyendo(null)} />
      <HojaSalir open={saliendo} onClose={() => setSaliendo(false)} />
    </>
  );
}
