import { Certificate } from "../../components/common/Certificate";
import { PublicStory } from "../../components/common/PublicStory";
import "./openCertificate.css";

/** Invented. The seal and the voice lines are drawn from this number. */
const EXAMPLE_ID = "0x7c3fa15e92d84b06e1c75a3d68f0249bb35d17ea604cf98221d6be7350ad8e4f";

const WIDTH = 640;
const HEIGHT = 200;

/** The fine lines of the seal, pulled out into the curve of a voice. */
function voiceLines(): string[] {
  const loudness = (EXAMPLE_ID.slice(2).match(/../g) ?? []).map((pair) => 0.25 + (0.75 * parseInt(pair, 16)) / 255);
  const at = (x: number) => {
    const place = (x / WIDTH) * (loudness.length - 1);
    const from = Math.floor(place);
    const mix = (1 - Math.cos((place - from) * Math.PI)) / 2;
    const between = loudness[from] * (1 - mix) + (loudness[from + 1] ?? loudness[from]) * mix;
    return between * Math.sin((Math.PI * x) / WIDTH);
  };
  return Array.from({ length: 9 }, (_, line) => {
    const height = ((line - 4) / 4) * 76;
    const points = Array.from({ length: 321 }, (_, step) => {
      const x = step * 2;
      return `${x} ${(HEIGHT / 2 + height * at(x) * Math.cos(x / 9)).toFixed(1)}`;
    });
    return `M${points.join("L")}`;
  });
}

function VideoPlace() {
  return (
    <div className="flex flex-1 flex-col justify-between bg-ink-deep px-5 pb-4 pt-6 sm:px-8">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden className="my-auto w-full text-stage-soft" fill="none" stroke="currentColor" strokeWidth="1.1">
        {voiceLines().map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      <p className="text-base text-stage-soft">The founder's video plays here, with sound.</p>
    </div>
  );
}

/**
 * One invented certificate and its story, joined like a folded sheet. The story
 * swings out from behind the certificate. Flat and complete without motion.
 */
export function OpenCertificate() {
  return (
    <div className="open-certificate grid md:grid-cols-2">
      <Certificate
        as="h3"
        id={EXAMPLE_ID}
        state="example"
        issuerName="Example Foundation"
        facts={{ region: "Example Valley", milestoneDate: "2026-06-05T00:00:00Z", sdgIndicator: "SDG 8: Decent work", coverageAmount: 24 }}
        className="relative z-10 flex flex-col !shadow-none [&>div>div]:h-full [&>div]:flex-1"
      />
      <PublicStory
        video={<VideoPlace />}
        sentence="24 people finished our first sewing course."
        people={[
          { name: "Example Trainer", role: null },
          { name: "Example Student", role: null },
        ]}
        className="open-certificate-story relative flex flex-col"
      >
        <p className="mt-4 text-stage-soft">This story is invented, like the certificate.</p>
      </PublicStory>
    </div>
  );
}
