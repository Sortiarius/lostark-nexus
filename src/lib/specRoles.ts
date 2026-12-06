/** Minimal shape of a spec entry needed to decide whether DPS/Support labels apply. */
export interface RoleSpec {
  data: { support: boolean };
}

export type SpecRole = 'dps' | 'support';

/** Role labels only appear on a class when at least one of its specs is a support spec. */
export function classHasRoles(specs: RoleSpec[]): boolean {
  return specs.some((spec) => spec.data.support);
}

export function roleOf(spec: RoleSpec): SpecRole {
  return spec.data.support ? 'support' : 'dps';
}
