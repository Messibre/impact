import { useEffect, useState } from "react";
import { mediaSeconds } from "../../lib/mediaSeconds";

/** Length of a recording, or null while unknown. */
export function useMediaSeconds(file: File | null): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    setSeconds(null);
    if (file && !file.type.startsWith("image/")) void mediaSeconds(file).then((found) => active && setSeconds(found));
    return () => void (active = false);
  }, [file]);
  return seconds;
}
