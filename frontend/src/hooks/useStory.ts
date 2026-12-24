import { useQuery } from "@tanstack/react-query";
import { api, Envelope } from "../lib/api";
import { usePolling } from "./usePolling";

export interface StoryView {
  certificate: {
    id: string;
    region: string;
    milestoneDate: string;
    sdgIndicator: string;
    coverageAmount: number | null;
    txHash: string;
    chainNetwork: string;
    certificateImageUrl: string | null;
    issuerName: string | null;
  };
  story: {
    generatedClipUrl: string | null;
    /** Empty when there is none, or when it is not public. */
    milestoneText: string;
    visiblePeople: { name: string; role: string | null }[];
  };
  /** no_video: hidden or failed. The server does not say which, on purpose. */
  storyStatus: "not_started" | "generating" | "ready" | "no_video";
}

/** The public story, from our own server. Reads again every minute, so a withdrawn consent also reaches open pages. */
export function useStory(certificateId: string) {
  const polling = usePolling();
  const query = useQuery({
    queryKey: ["story", certificateId],
    queryFn: async () => (await api.get<Envelope<StoryView>>(`/story/${certificateId}`)).data.data,
    refetchInterval: (q) => polling.interval(q.state.data?.storyStatus === "generating") || 60_000,
    gcTime: 0,
  });
  return { ...query, stillWaiting: polling.gaveUp };
}

export interface Proof {
  status: "verified" | "revoked" | "not_found" | "not_ours" | "unavailable";
  checkedAt: string;
  /** What the blockchain says. null unless verified or revoked. */
  record: {
    region: string;
    milestoneDate: string;
    sdgIndicator: string;
    coverageAmount: number | null;
    recordedAt: string;
    signedBy: string;
  } | null;
  revokedAt: string | null;
  differences: ("region" | "milestoneDate" | "sdgIndicator" | "coverageAmount" | "photo")[];
}

/** The live check of the public record. Separate from the story, so a slow network delays only itself. */
export function useProof(certificateId: string) {
  return useQuery({
    queryKey: ["proof", certificateId],
    queryFn: async () => (await api.get<Envelope<Proof>>(`/story/${certificateId}/proof`)).data.data,
    staleTime: 30_000,
  });
}
