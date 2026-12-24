import { ReactNode } from "react";

const LOOK = {
  info: "border-ink bg-sheet",
  care: "border-care bg-care-soft",
  stop: "border-stop bg-stop-soft",
};

interface NoticeProps {
  /** info: good to know. care: read before you go on. stop: something went wrong. */
  kind?: keyof typeof LOOK;
  title?: string;
  children?: ReactNode;
  /** A button or link that helps. */
  action?: ReactNode;
  className?: string;
}

/** A message in the page. Wrong things are announced at once, others when the reader is free. */
export function Notice({ kind = "info", title, children, action, className = "" }: NoticeProps) {
  return (
    <div role={kind === "stop" ? "alert" : "status"} className={`border-l-4 px-4 py-3 text-ink ${LOOK[kind]} ${className}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div>{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
