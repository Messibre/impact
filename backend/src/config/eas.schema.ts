// The exact schema string registered once via scripts/registerSchema.ts.
// Changing it means a NEW schema id, and every older certificate stops
// matching. Do not change it.
export const EAS_SCHEMA_DEFINITION =
  "string region,uint256 milestoneDate,string sdgIndicator,uint256 coverageAmount,bytes32 mediaHash,bytes32 imageHash";

export const EAS_SCHEMA_TYPES = EAS_SCHEMA_DEFINITION.split(",").map((field) => field.split(" ")[0]);
