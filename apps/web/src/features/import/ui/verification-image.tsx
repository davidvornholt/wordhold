type VerificationImageProps = {
  readonly src: string;
  readonly alt: string;
};

// The photographed page as it was taken, a white sheet in both modes. On
// wide screens it is capped to the window's height, so the whole page stays
// in view beside its entries.
export const VerificationImage = ({ src, alt }: VerificationImageProps) => (
  <img
    alt={alt}
    className="h-auto w-full self-start bg-paper xl:max-h-[calc(100dvh-3rem)] xl:w-auto xl:max-w-full"
    src={src}
  />
);
