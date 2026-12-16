import { useQuery } from '@tanstack/react-query';
import { Moon, ShieldCheck, Sun, Clock3, Database, LockKeyhole, ExternalLink, type LucideIcon } from 'lucide-react';
import { Badge, Card, ErrorState, Loading, PageHeader } from '../components/ui';
import { get } from '../services/api';
import { useThemeMode } from '../hooks/useTheme';
interface RuntimeSettings { business_timezone: string; max_upload_bytes: number; proof_bucket: string; photo_access: string; audit_chain: string; }
interface SettingRow { label: string; value: string; icon: LucideIcon; }
export function SettingsPage() {
  const query = useQuery({ queryKey: ['runtime-settings'], queryFn: () => get<RuntimeSettings>('/settings') }); const { mode, toggle } = useThemeMode();
  const rows: SettingRow[] = query.data ? [
    { label: 'Business timezone', value: query.data.business_timezone, icon: Clock3 },
    { label: 'Private proof bucket', value: query.data.proof_bucket, icon: LockKeyhole },
    { label: 'Image size limit', value: `${(query.data.max_upload_bytes / 1024 / 1024).toFixed(0)} MB`, icon: Database },
    { label: 'Photo access', value: query.data.photo_access, icon: ShieldCheck },
    { label: 'Audit chain', value: query.data.audit_chain, icon: ShieldCheck },
  ] : [];
  return <><PageHeader eyebrow="PREFERENCES & SECURITY" title="Settings" description="Review runtime configuration and this administrator console's saved preferences." />
    <div className="grid gap-5 xl:grid-cols-2"><Card className="p-5"><div className="flex items-center gap-2"><Sun className="h-5 w-5 text-teal-700 dark:hidden" /><Moon className="hidden h-5 w-5 text-teal-300 dark:block" /><h2 className="font-bold">Appearance</h2></div><p className="mt-2 text-sm text-slate-500">Theme preference is saved in this browser and does not affect other users.</p><button onClick={toggle} className="mt-4 flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-700"><span>Current theme</span><Badge tone="teal">{mode === 'dark' ? 'Dark' : 'Light'}</Badge></button></Card>
      <Card className="p-5"><div className="flex items-center gap-2"><Database className="h-5 w-5 text-teal-700" /><h2 className="font-bold">API runtime configuration</h2></div>{query.isPending ? <Loading label="Loading runtime settings…" /> : query.isError ? <div className="mt-4"><ErrorState message={query.error.message} retry={() => void query.refetch()} /></div> : <dl className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">{rows.map(({ label, value, icon: Icon }) => <div key={label} className="flex items-start justify-between gap-4 py-3"><dt className="flex items-center gap-2 text-slate-500"><Icon className="h-4 w-4" />{label}</dt><dd className="max-w-[55%] break-words text-right font-medium">{value}</dd></div>)}</dl>}</Card>
      <Card className="p-5 xl:col-span-2"><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-teal-700" /><h2 className="font-bold">Security and operational notes</h2></div><ul className="mt-4 space-y-3 text-sm leading-6 text-slate-600 dark:text-slate-300"><li>Administrator privileges are read from the trusted `profiles.role` field after Supabase Auth verifies the access token. Public sign-up cannot grant administrator privileges.</li><li>Evidence is stored in a private Supabase Storage bucket. The API returns short-lived signed URLs only after checking the requesting user's authorization.</li><li>Audit events are chained using SHA-256 and written atomically with scan confirmation. The chain is tamper-evident for in-place edits and internal link breaks, not fully tamper-proof against privileged database access or tail truncation.</li><li>Schedule occurrences use the API's configured IANA business timezone. Device scan timestamps are retained as client-provided evidence and cannot be fully trusted.</li></ul><a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-300">Open Supabase dashboard <ExternalLink className="h-4 w-4" /></a></Card>
    </div>
  </>;
}
