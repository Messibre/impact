import { useState } from "react";
import { ConsentChoice } from "../../../components/common/ConsentChoice";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Notice } from "../../../components/ui/Notice";
import { FounderPerson, FounderView, useConsent } from "../../../hooks/useFounder";
import { Failure } from "../../../lib/api";
import { listNames, visibility } from "../visitors";

type Story = NonNullable<FounderView["story"]>;
/** After a failed change we ask what the server really has, because its answer may only have got lost. */
type Result = "saved" | "asking" | "not-saved" | "unknown";

const word = (isPublic: boolean) => (isPublic ? "public" : "private");

export function PeopleConsent({ id, story, reread }: { id: string; story: Story; reread: () => Promise<FounderView | null> }) {
  const consent = useConsent(id);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [publishing, setPublishing] = useState<FounderPerson | null>(null);
  const settle = (personId: string, result: Result) => setResults((r) => ({ ...r, [personId]: result }));

  async function compare(personId: string, wanted: boolean) {
    settle(personId, "asking");
    const now = (await reread())?.story?.people.find((p) => p.id === personId);
    settle(personId, !now ? "unknown" : now.consentPublic === wanted ? "saved" : "not-saved");
  }
  async function save(personId: string, wanted: boolean) {
    if (await consent.setConsent(personId, wanted)) settle(personId, "saved");
    else await compare(personId, wanted);
  }
  function choose(person: FounderPerson, wanted: boolean) {
    if (person.id in consent.saving) return;
    if (wanted) setPublishing(person);
    else void save(person.id, false);
  }

  const others = publishing ? story.people.filter((p) => !p.consentPublic && p.id !== publishing.id).map((p) => p.name) : [];

  return (
    <section id="people" aria-labelledby="people-title">
      <h2 id="people-title" className="text-heading">
        Who is public?
      </h2>
      {story.people.length === 0 ? (
        <p className="mt-2">No person is entered in this story, so everybody can watch the video. If somebody can be recognised in it, delete the story and tell it again with that person.</p>
      ) : (
        <>
          <p className="mt-2">
            If a person says no, choose private. It works at once: nobody else can open the video from then on. A copy that somebody already saved,
            or a video that is playing at that moment, cannot be taken back.
          </p>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {story.people.map((p) => (
              <li key={p.id} className="space-y-3 py-5 [overflow-wrap:anywhere]">
                <h3 className="font-sans text-lg">
                  <span className="font-bold">{p.name}</span>
                  {p.role && <span className="font-normal text-ink-soft">, {p.role}</span>}
                </h3>
                <ConsentChoice personName={p.name} value={p.consentPublic} onChange={(wanted) => choose(p, wanted)} />
                <div role="status">
                  {p.id in consent.saving ? (
                    <p>
                      Saving. {p.name} is still {word(p.consentPublic)}.
                    </p>
                  ) : (
                    results[p.id] === "saved" && (
                      <p>
                        <strong>Saved.</strong> {p.name} is {word(p.consentPublic)} now. {visibility(story).title}.
                      </p>
                    )
                  )}
                </div>
                {!(p.id in consent.saving) && consent.failed[p.id] && results[p.id] !== "saved" && (
                  <NotSaved person={p} failure={consent.failed[p.id]} result={results[p.id]} onAsk={() => compare(p.id, !p.consentPublic)} />
                )}
              </li>
            ))}
          </ul>
          <p className="mt-4">Is somebody missing here? Then delete the story and tell it again with everybody in it.</p>
        </>
      )}
      <Dialog open={!!publishing} onClose={() => setPublishing(null)} title={`Did ${publishing?.name} say yes?`}>
        {publishing && (
          <>
            <p className="[overflow-wrap:anywhere]">
              Visitors will then read the name {publishing.name}.{" "}
              {others.length
                ? `The video stays hidden, because ${listNames(others)} ${others.length === 1 ? "is" : "are"} private.`
                : "Everybody can then watch the video and keep a copy."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                onClick={() => {
                  void save(publishing.id, true);
                  setPublishing(null);
                }}
              >
                Yes, make public
              </Button>
              <Button variant="outline" onClick={() => setPublishing(null)}>
                Keep private
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </section>
  );
}

function NotSaved({ person, failure, result, onAsk }: { person: FounderPerson; failure: Failure; result: Result | undefined; onAsk: () => void }) {
  const refused = failure.status !== null && failure.status < 500;
  if (refused || result === "not-saved") {
    return (
      <Notice kind="stop" title="Not saved">
        {person.name} is still {word(person.consentPublic)}. {failure.message}
      </Notice>
    );
  }
  if (result === "unknown") {
    return (
      <Notice kind="stop" title="We do not know if this was saved" action={<Button onClick={onAsk}>Look again</Button>}>
        The server does not answer. {person.name} was {word(person.consentPublic)} before. Look again when you have internet.
      </Notice>
    );
  }
  return (
    <Notice kind="care" title="No clear answer from the server">
      We are looking whether the change for {person.name} was saved. Without internet this waits until you are connected again.
    </Notice>
  );
}
