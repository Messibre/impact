import type { FounderView } from "../../hooks/useFounder";
import type { Draft } from "../../lib/draft";
import { privateNamesIn } from "../../lib/storyRules";

export function listNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The same rules as videoIsPublic and sentenceIsPublic on the server, for a story that is not sent yet. */
export function draftForVisitors({ sentence, people }: Pick<Draft, "sentence" | "people">) {
  const visible = people.filter((p) => p.consentPublic === true);
  const hidden = people.filter((p) => p.consentPublic !== true);
  const sentencePublic = !(people.length > 0 && visible.length === 0) && privateNamesIn(sentence, people).length === 0;
  return {
    videoPublic: hidden.length === 0,
    sentence: sentencePublic ? sentence.trim() : "",
    people: visible
      .map((p) => ({ name: p.name.trim(), role: p.role.trim() || null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    hiddenNames: hidden.map((p) => p.name.trim()),
  };
}

type Story = NonNullable<FounderView["story"]>;

/** Can others watch the video right now, and why. */
export function visibility({ people, videoPublic, video }: Pick<Story, "people" | "videoPublic" | "video">): { title: string; why: string } {
  const hidden = people.filter((p) => !p.consentPublic).map((p) => p.name);
  const because = videoPublic
    ? people.length
      ? "because every person in it is public"
      : "because you said that nobody can be recognised"
    : `because ${listNames(hidden)} ${hidden.length === 1 ? "is" : "are"} private`;

  if (video.state === "failed") {
    return { title: "There is no video", why: `Visitors see no video, because the finished video is missing.${videoPublic ? "" : ` It also stays hidden, ${because}.`}` };
  }
  if (!videoPublic) {
    const now = video.state === "making" ? "It is still being made. After that only you can watch it here" : "Only you can watch it here";
    return { title: "Your video is hidden", why: `${now}, ${because}.` };
  }
  if (video.state === "making") return { title: "Your video is not ready yet", why: `Nobody can watch it now. When it is ready, everybody can watch it, ${because}.` };
  return { title: "Your video is public", why: `Everybody can watch it, ${because}.` };
}
