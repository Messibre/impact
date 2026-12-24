import { useState } from "react";
import { onlineManager } from "@tanstack/react-query";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Notice } from "../../../components/ui/Notice";
import { FounderView, useDeleteStory } from "../../../hooks/useFounder";
import { toFailure } from "../../../lib/api";

interface DeleteStoryProps {
  id: string;
  reread: () => Promise<FounderView | null>;
  onDeleted: (result: { filesDeleted: boolean }) => void;
}

export function DeleteStory({ id, reread, onDeleted }: DeleteStoryProps) {
  const remove = useDeleteStory(id);
  const [confirming, setConfirming] = useState(false);
  const [offline, setOffline] = useState(false);
  const failure = remove.isError ? toFailure(remove.error) : null;
  const unclear = failure && (failure.status === null || failure.status >= 500);
  // After a lost answer the story may be gone. Reading it again shows the truth.
  const submit = () => {
    // Without internet the request would wait, and delete the story later although he changed his mind.
    setOffline(!onlineManager.isOnline());
    if (onlineManager.isOnline()) void remove.mutateAsync().then(onDeleted, () => void reread());
  };
  const close = () => {
    setConfirming(false);
    setOffline(false);
    if (!remove.isPending) remove.reset();
  };
  return (
    <section id="delete" aria-labelledby="delete-title">
      <h2 id="delete-title" className="text-heading">
        Delete
      </h2>
      <p className="mt-2">You can delete your story at any time. The certificate stays.</p>
      <Button variant="outline" className="mt-4 !border-stop !text-stop" onClick={() => setConfirming(true)}>
        Delete my story
      </Button>
      <Dialog open={confirming} onClose={close} title="Delete this story?">
        <h3 className="font-sans font-bold">This is deleted from our server</h3>
        <p>Your voice recording, your clip or photo, the finished video, the sentence and all names.</p>
        <h3 className="mt-3 font-sans font-bold">This stays</h3>
        <p>
          The certificate and its values in the public record: place, date, goal and coverage. Its public page stays too, without your story. If
          the organisation added a blurred photo of the workshop, that stays as well.
        </p>
        <p className="mt-3">Copies that others already saved cannot be taken back.</p>
        {failure && (
          <Notice kind="stop" title={unclear ? "We do not know if it was deleted" : "Not deleted"} className="mt-4">
            {failure.message}
          </Notice>
        )}
        {offline && (
          <Notice kind="stop" title="Not deleted" className="mt-4">
            You are offline. Please try again when you have internet.
          </Notice>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button variant="danger" disabled={remove.isPending} onClick={submit}>
            {remove.isPending ? "Deleting…" : "Delete story"}
          </Button>
          <Button variant="outline" disabled={remove.isPending} onClick={close}>
            Keep it
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
