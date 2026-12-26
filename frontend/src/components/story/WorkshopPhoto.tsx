import { useState } from "react";
import type { Check } from "./check";

export function WorkshopPhoto({ url, check: { state, proof } }: { url: string | null; check: Check }) {
  const [failed, setFailed] = useState(false);
  if (!url || proof?.differences.includes("photo")) return null;
  return (
    <figure className="bg-sheet p-2 shadow-sheet sm:flex sm:items-center">
      {failed ? (
        <p className="p-4 sm:w-1/2">The workshop photo could not be loaded.</p>
      ) : (
        <img
          src={url}
          alt="Strongly blurred workshop photo"
          loading="lazy"
          onError={() => setFailed(true)}
          className="aspect-[4/3] w-full bg-desk object-contain sm:w-1/2"
        />
      )}
      <figcaption className="px-3 py-4 text-base sm:flex-1 sm:px-5">
        <span className="font-semibold">Workshop photo from the organisation.</span> Our server blurred it on purpose, so that faces
        are hard to recognise.{" "}
        {proof?.record && state === "verified"
          ? "The certificate holds the fingerprint of a photo, and it is the one in our notes. We do not check the picture itself again here."
          : proof?.record && state === "revoked"
            ? "It was recorded with the certificate that was taken back."
            : "We have not checked that it is the photo that was recorded."}
      </figcaption>
    </figure>
  );
}
