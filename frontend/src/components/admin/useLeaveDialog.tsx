import { useState } from "react";
import { useLeaveWarning } from "../../hooks/useLeaveWarning";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";

export interface LeaveWarning {
  title: string;
  text: string;
}

/** Asks before something is lost: closing the tab, a link to another page, or a button of this page that calls `leave`. */
export function useLeaveDialog(warning: LeaveWarning | null) {
  const blocker = useLeaveWarning(warning !== null);
  const [next, setNext] = useState<{ go: () => void } | null>(null);
  const stay = () => {
    setNext(null);
    blocker.reset?.();
  };
  return {
    leave: (go: () => void) => (warning ? setNext({ go }) : go()),
    dialog: warning && (
      <Dialog open={next !== null || blocker.state === "blocked"} onClose={stay} title={warning.title}>
        <p>{warning.text}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button onClick={stay}>Stay here</Button>
          <Button variant="outline" onClick={() => (next ? next.go() : blocker.proceed?.())}>
            Leave
          </Button>
        </div>
      </Dialog>
    ),
  };
}
