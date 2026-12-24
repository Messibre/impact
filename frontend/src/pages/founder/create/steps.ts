import type { Draft } from "../../../lib/draft";

export interface StepProps {
  draft: Draft;
  change: (part: Partial<Draft>) => void;
}
