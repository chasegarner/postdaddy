export type EffectiveStageName = "dev" | "beta" | "prod";
export type StageName = EffectiveStageName | "localstack";

export function getEffectiveStageName(
  stageName: StageName,
): EffectiveStageName {
  return stageName === "localstack" ? "dev" : stageName;
}
