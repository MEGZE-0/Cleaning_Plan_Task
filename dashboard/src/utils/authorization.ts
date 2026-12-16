import type { UserProfile } from '../types';
export function isAdministrator(profile: Pick<UserProfile, 'role'> | null | undefined): boolean { return profile?.role === 'admin'; }
