import { useEffect, useState } from "react";
import QR from "qrcode";

export function QRCode({ url, size = 200, label }: { url: string; size?: number; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    void QR.toDataURL(url, { width: size * 3, margin: 2 }).then(setSrc);
  }, [url, size]);
  return src && <img src={src} width={size} height={size} alt={label} className="border border-hair bg-white" />;
}
