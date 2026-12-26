import { useEffect, useRef, useState } from "react";
import { deleteDraft, Draft, emptyDraft, loadDraft, saveDraft } from "../lib/draft";

/** The unfinished story, loaded from this phone and saved after every change. */
export function useDraft(certificateId: string) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  /** False when this browser cannot keep it. Then leaving the page loses the work. */
  const [kept, setKept] = useState(true);
  const untouched = useRef(true);
  const closed = useRef(false);

  useEffect(() => {
    let active = true;
    void loadDraft(certificateId).then((found) => {
      if (!active) return;
      setRestored(found !== null);
      setDraft(found ?? emptyDraft);
    });
    return () => void (active = false);
  }, [certificateId]);

  useEffect(() => {
    if (!draft || untouched.current || closed.current) return;
    const timer = setTimeout(() => void saveDraft(certificateId, draft).then(setKept), 200);
    return () => clearTimeout(timer);
  }, [certificateId, draft]);

  return {
    /** null while loading */
    draft,
    restored,
    kept,
    change(part: Partial<Draft>) {
      untouched.current = false;
      setDraft((now) => ({ ...(now ?? emptyDraft), ...part }));
    },
    async discard() {
      untouched.current = true;
      setRestored(false);
      setDraft(emptyDraft);
      await deleteDraft(certificateId);
    },
    /** After sending: stop saving, so a late save cannot bring the files back. */
    close() {
      closed.current = true;
    },
  };
}
