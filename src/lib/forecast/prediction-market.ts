export interface PredictionContract {
  question: string;
  probability: number;
  resolvesTo: string;
}

const DIRECTION_RESOLUTION = "ticker closes higher on the first regular session after earnings";

export function directionProbabilityFromContract(contract: PredictionContract | null): number | null {
  if (!contract) return null;
  if (contract.resolvesTo.trim().toLowerCase() !== DIRECTION_RESOLUTION) return null;
  if (contract.probability < 0 || contract.probability > 1) return null;
  return contract.probability;
}

export { DIRECTION_RESOLUTION };
