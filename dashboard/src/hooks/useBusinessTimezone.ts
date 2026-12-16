import { useQuery } from '@tanstack/react-query';
import { get } from '../services/api';
interface RuntimeSettings { business_timezone: string; }
export function useBusinessTimezone(): string {
  const settings = useQuery({ queryKey: ['runtime-settings'], queryFn: () => get<RuntimeSettings>('/settings') });
  return settings.data?.business_timezone ?? 'Africa/Cairo';
}
