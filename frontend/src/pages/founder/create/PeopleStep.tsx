import { useRef, useState } from "react";
import { ConsentChoice } from "../../../components/common/ConsentChoice";
import { StepFrame } from "../../../components/founder/steps";
import { Button } from "../../../components/ui/Button";
import { Field } from "../../../components/ui/Field";
import { Checkbox, Input } from "../../../components/ui/Input";
import { Notice } from "../../../components/ui/Notice";
import type { DraftPerson } from "../../../lib/draft";
import { MAX_NAME } from "../../../lib/storyRules";
import { listNames } from "../visitors";
import type { StepProps } from "./steps";

/** The server takes at most this many. */
const MAX_PEOPLE = 50;

export function PeopleStep({ draft, change }: StepProps) {
  const { people } = draft;
  const [removed, setRemoved] = useState<{ person: DraftPerson; index: number } | null>(null);
  const added = useRef<string | null>(null);
  const addButton = useRef<HTMLDivElement>(null);
  const privateOnes = people.filter((p) => p.consentPublic === false);

  const set = (key: string, part: Partial<DraftPerson>) => change({ people: people.map((p) => (p.key === key ? { ...p, ...part } : p)) });
  const add = () => {
    added.current = crypto.randomUUID();
    setRemoved(null);
    change({ nobodyRecognisable: false, people: [...people, { key: added.current, name: "", role: "", consentPublic: null }] });
  };
  const remove = (person: DraftPerson, index: number) => {
    change({ people: people.filter((p) => p.key !== person.key) });
    setRemoved({ person, index });
    addButton.current?.querySelector("button")?.focus();
  };
  const putBack = ({ person, index }: { person: DraftPerson; index: number }) => {
    change({ nobodyRecognisable: false, people: [...people.slice(0, index), person, ...people.slice(index)] });
    setRemoved(null);
  };

  return (
    <StepFrame
      title="Ask every person first"
      guide={
        <>
          <p>Add everybody who can be seen or heard. That includes you, if people can recognise your voice. Ask each person, for example:</p>
          <blockquote className="border-l-4 border-ink pl-4 font-serif text-xl leading-snug">
            “We want to put a short video on the internet. Everybody can watch it, and people can keep a copy. They see your face, hear your voice
            and read your name. Is that all right for you? You can say no. You can also change your mind later, but copies that others kept stay
            with them.”
          </blockquote>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Public</strong> means yes. Visitors read the name and the role.
            </li>
            <li>
              <strong>Private</strong> means no. One private person hides the whole video from everybody else. Visitors never see the name of a
              private person.
            </li>
          </ul>
        </>
      }
    >
      {people.length > 0 && (
        <ul className="mb-6 divide-y divide-line border-y border-line">
          {people.map((p, i) => (
            <li key={p.key} className="space-y-4 py-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="min-w-0 text-heading [overflow-wrap:anywhere]">{p.name.trim() || `Person ${i + 1}`}</h2>
                <Button variant="quiet" className="!px-2" onClick={() => remove(p, i)} aria-label={`Remove ${p.name.trim() || `person ${i + 1}`}`}>
                  Remove
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name">
                  <Input value={p.name} maxLength={MAX_NAME} autoComplete="off" autoFocus={added.current === p.key} onChange={(e) => set(p.key, { name: e.target.value })} />
                </Field>
                <Field label="Role (optional)">
                  <Input value={p.role} maxLength={MAX_NAME} autoComplete="off" onChange={(e) => set(p.key, { role: e.target.value })} />
                </Field>
              </div>
              <ConsentChoice personName={p.name} value={p.consentPublic} onChange={(consentPublic) => set(p.key, { consentPublic })} />
            </li>
          ))}
        </ul>
      )}
      <div ref={addButton} className="space-y-4">
        {people.length < MAX_PEOPLE ? (
          <Button variant="outline" size="lg" className="w-full sm:w-auto" onClick={add}>
            {people.length ? "Add another person" : "Add a person"}
          </Button>
        ) : (
          <p>You can add at most {MAX_PEOPLE} people.</p>
        )}
        {people.length === 0 && (
          <Checkbox checked={draft.nobodyRecognisable} onChange={(e) => change({ nobodyRecognisable: e.target.checked })}>
            Nobody can be recognised, not in the picture and not by the voice. Everybody can then watch the video.
          </Checkbox>
        )}
        {removed && (
          <Notice
            action={
              <Button variant="outline" onClick={() => putBack(removed)}>
                Put back
              </Button>
            }
          >
            {removed.person.name.trim() || "The empty person"} was removed from this list.
          </Notice>
        )}
        {privateOnes.length > 0 && (
          <Notice kind="care" title="The video will be hidden">
            {listNames(privateOnes.map((p) => p.name.trim() || "One person"))} {privateOnes.length === 1 ? "is" : "are"} private. You can still send
            the story, but the video can be watched only with your login.
          </Notice>
        )}
      </div>
    </StepFrame>
  );
}
