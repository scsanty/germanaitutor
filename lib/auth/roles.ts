// The three roles (spec: Accounts). One user can hold several; the Owner holds all three.
export const ROLES = ['owner', 'content_admin', 'student'] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
