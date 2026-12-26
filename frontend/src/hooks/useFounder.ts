import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, Envelope, Failure, toFailure } from "../lib/api";
import type { Draft } from "../lib/draft";
import { deleteDraft } from "../lib/draft";
import { publicRole, sentenceIsPublic, videoIsPublic } from "../lib/storyRules";
import { startSession, useSession } from "../lib/session";
import { usePolling } from "./usePolling";

export interface FounderPerson {
  id: string;
  name: string;
  role: string | null;
  /** What visitors read. Null when the role names a private person. */
  publicRole: string | null;
  consentPublic: boolean;
}

export interface FounderView {
  certificate: {
    id: string;
    workshopName: string;
    region: string;
    sdgIndicator: string;
    milestoneDate: string;
    coverageAmount: number | null;
  };
  story: {
    milestoneText: string;
    /** False: visitors do not see the sentence, because it names a private person or everybody is private. */
    sentencePublic: boolean;
    /** False: at least one person is private, so visitors do not get the video. */
    videoPublic: boolean;
    video: { state: "making" | "ready" | "failed"; reason: "FILES_MISSING" | "FAILED" | null };
    people: FounderPerson[];
  } | null;
}

const founderKey = (id: string) => ["founder", id];

export function useFounderLogin(certificateId: string) {
  return useMutation({
    gcTime: 0,
    mutationFn: async (password: string) =>
      (await api.post<Envelope<{ token: string }>>("/auth/founder-login", { certificateId, password })).data.data,
    onSuccess: ({ token }) => startSession(certificateId, token),
  });
}

/** Everything the founder manages. Never touches the blockchain. */
export function useFounderStory(certificateId: string) {
  const session = useSession(certificateId);
  const polling = usePolling();
  const query = useQuery({
    queryKey: founderKey(certificateId),
    enabled: session === "active",
    queryFn: async () => (await api.get<Envelope<FounderView>>(`/certificates/${certificateId}/story`)).data.data,
    refetchInterval: (q) => polling.interval(q.state.data?.story?.video.state === "making"),
  });
  return { ...query, stillWaiting: polling.gaveUp, askAgain: () => (polling.restart(), query.refetch()) };
}

type Story = NonNullable<FounderView["story"]>;

/** The story after one confirmed change, with everything that follows from it. */
function withConsent(story: Story, personId: string, consentPublic: boolean): Story {
  const people = story.people.map((p) => (p.id === personId ? { ...p, consentPublic } : p));
  return {
    ...story,
    videoPublic: videoIsPublic(people),
    sentencePublic: sentenceIsPublic(story.milestoneText, people),
    people: people.map((p) => ({ ...p, publicRole: publicRole(p.role, people) })),
  };
}

/**
 * One switch per person, each with its own saving and error state. The screen
 * changes only after the server confirmed, so it never claims somebody is
 * hidden who is not.
 */
export function useConsent(certificateId: string) {
  const queries = useQueryClient();
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<Record<string, Failure>>({});

  async function setConsent(personId: string, consentPublic: boolean): Promise<boolean> {
    setSaving((s) => ({ ...s, [personId]: consentPublic }));
    setFailed(({ [personId]: _old, ...rest }) => rest);
    try {
      await api.patch(`/certificates/${certificateId}/consent`, { people: [{ id: personId, consentPublic }] });
      // An older answer that is still on its way must not bring back the old choice.
      await queries.cancelQueries({ queryKey: founderKey(certificateId), exact: true });
      queries.setQueryData<FounderView>(founderKey(certificateId), (view) =>
        view?.story ? { ...view, story: withConsent(view.story, personId, consentPublic) } : view
      );
      queries.removeQueries({ queryKey: ["story", certificateId] });
      // The server has the last word. If it does not answer now, the page is still right.
      void queries.invalidateQueries({ queryKey: founderKey(certificateId) });
      return true;
    } catch (err) {
      setFailed((f) => ({ ...f, [personId]: toFailure(err) }));
      return false;
    } finally {
      setSaving(({ [personId]: _done, ...rest }) => rest);
    }
  }
  /** saving[id] is the value being saved. failed[id] is why the last change did not work. */
  return { setConsent, saving, failed };
}

export function useDeleteStory(certificateId: string) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.delete<Envelope<{ filesDeleted: boolean }>>(`/certificates/${certificateId}/story`)).data.data,
    onSuccess: async () => {
      queries.removeQueries({ queryKey: ["story", certificateId] });
      queries.setQueryData<FounderView>(founderKey(certificateId), (view) => view && { ...view, story: null });
      await deleteDraft(certificateId);
    },
  });
}

export function useRemakeVideo(certificateId: string) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async () => void (await api.post(`/certificates/${certificateId}/story/video`)),
    onSuccess: () => queries.invalidateQueries({ queryKey: founderKey(certificateId) }),
  });
}

/** Sends the story with real progress (0 to 1). */
export function useSendStory(certificateId: string) {
  const queries = useQueryClient();
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: async (draft: Draft) => {
      setProgress(0);
      // Ask first: an expired login, or a story that arrived although the last
      // answer got lost, must not cost another full upload on a slow line.
      const now = (await api.get<Envelope<FounderView>>(`/certificates/${certificateId}/story`)).data.data;
      if (now.story) return;
      const form = new FormData();
      form.append("milestoneText", draft.sentence.trim());
      form.append(
        "people",
        JSON.stringify(draft.people.map((p) => ({ name: p.name.trim(), role: p.role.trim() || null, consentPublic: p.consentPublic })))
      );
      form.append("nobodyRecognisable", String(draft.people.length === 0 && draft.nobodyRecognisable));
      form.append("voice", draft.voice!);
      form.append("clip", draft.clip!);
      await api.post(`/certificates/${certificateId}/story`, form, {
        onUploadProgress: (e) => setProgress(e.total ? e.loaded / e.total : 0),
      });
    },
    onSuccess: async () => {
      await deleteDraft(certificateId);
      await queries.invalidateQueries({ queryKey: founderKey(certificateId) });
    },
  });
  return { ...mutation, progress };
}

/**
 * The finished video for the founder, also when it is hidden from visitors.
 * Loaded with the login instead of a link, so no address exists that others
 * could open.
 */
export function useFounderVideo(certificateId: string, ready: boolean) {
  const session = useSession(certificateId);
  const query = useQuery({
    queryKey: [...founderKey(certificateId), "video"],
    enabled: ready && session === "active",
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => (await api.get<Blob>(`/certificates/${certificateId}/story/clip`, { responseType: "blob" })).data,
  });
  const url = useObjectUrl(query.data ?? null);
  return { ...query, url };
}

/** A temporary address for a file in memory. Released when no longer shown. */
export function useObjectUrl(file: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return url;
}
