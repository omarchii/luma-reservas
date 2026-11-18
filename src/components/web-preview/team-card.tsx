/* eslint-disable @next/next/no-img-element */

type Props = {
  name: string;
  role: string;
  certification: string;
  bio: string;
  photoUrl: string | null;
  /** Texto del pie. Sin él sale el aviso de "así se verá"; null = sin pie. */
  caption?: string | null;
  /** Descripción de la foto para lectores de pantalla. */
  photoAlt?: string;
};

/**
 * La tarjeta del equipo tal como se ve en lumapilates.mx (página Nosotras, ConoceAlEquipo.astro),
 * en su tamaño de computadora. Medidas en píxeles: el panel usa letra base de 18 px y la web de 16 px.
 * En la web la bio aparece al pasar el ratón o tocar la foto; aquí se deja siempre a la vista.
 */
export function WebTeamCard({ name, role, certification, bio, photoUrl, caption, photoAlt = '' }: Props) {
  const trimmedBio = bio.trim();
  return (
    <figure className="flex flex-col gap-4">
      <div className="rounded-[24px] bg-[#efefe5] p-4">
        <div className="w-[300px] max-w-full">
          <div className="relative mb-[12px] aspect-[3/4] overflow-hidden rounded-[24px] bg-[#e3dbc9]">
            {photoUrl ? (
              <img src={photoUrl} alt={photoAlt} className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-[16px] text-[#2c2c2c]">Sin foto</span>
            )}
            {trimmedBio && (
              <div className="absolute inset-0 flex items-end bg-[linear-gradient(to_top,rgba(44,44,44,0.9)_0%,rgba(44,44,44,0.7)_50%,transparent_100%)] p-[24px]">
                <p className="line-clamp-5 text-[14px] leading-[1.625] text-white/90">{trimmedBio}</p>
              </div>
            )}
          </div>
          <p className="mb-[2px] font-heading text-[24px] leading-[32px] text-[#2c2c2c]">{name.trim() || 'Su nombre'}</p>
          <p className="mb-[2px] text-[14px] leading-[20px] font-medium text-[#9c5449]">{role.trim()}</p>
          <p className="text-[12px] leading-[16px] tracking-wider text-[#2c2c2c]/75 uppercase">{certification.trim()}</p>
        </div>
      </div>
      {caption !== null && (
        <figcaption className="text-base text-muted-foreground">
          {caption ?? 'Así se verá en tu página. Allá la bio aparece sobre la foto al tocarla o al pasar el ratón.'}
        </figcaption>
      )}
    </figure>
  );
}
