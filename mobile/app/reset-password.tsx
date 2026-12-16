import * as Linking from 'expo-linking';
import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { z } from 'zod';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ScrollScreen } from '../components/Screen';
import { completePasswordReset } from '../services/auth';
import { useTheme } from '../hooks/ThemeContext';
const schema = z.object({ password: z.string().min(12, 'Use at least 12 characters.').max(128), confirm: z.string() }).refine((value) => value.password === value.confirm, { path: ['confirm'], message: 'Passwords do not match.' });
function resetParams(url: string): { accessToken: string; refreshToken: string; recovery: boolean } {
  const parsed = new URL(url);
  const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const params = parsed.searchParams;
  return { accessToken: fragment.get('access_token') ?? params.get('access_token') ?? '', refreshToken: fragment.get('refresh_token') ?? params.get('refresh_token') ?? '', recovery: (fragment.get('type') ?? params.get('type')) === 'recovery' };
}
export default function ResetPasswordScreen() {
  const { colors } = useTheme(); const router = useRouter(); const deepLink = Linking.useURL();
  const [accessToken, setAccessToken] = useState(''); const [refreshToken, setRefreshToken] = useState(''); const [invalid, setInvalid] = useState(false);
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [error, setError] = useState(''); const [success, setSuccess] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!deepLink) return; try { const data = resetParams(deepLink); setAccessToken(data.accessToken); setRefreshToken(data.refreshToken); setInvalid(!data.recovery || !data.accessToken || !data.refreshToken); } catch { setInvalid(true); } }, [deepLink]);
  const submit = async () => { const valid = schema.safeParse({ password, confirm }); if (!valid.success) { setError(valid.error.issues[0]?.message ?? 'Check your password.'); return; } if (!accessToken || !refreshToken || invalid) { setError('Open the password-reset link on this device.'); return; } setBusy(true); setError(''); try { await completePasswordReset(accessToken, refreshToken, password); setSuccess(true); } catch (reason) { setError(reason instanceof Error ? reason.message : 'The reset link could not be verified.'); } finally { setBusy(false); } };
  return <ScrollScreen contentContainerStyle={{ justifyContent: 'center', paddingHorizontal: 24 }}><View style={{ gap: 18 }}><Text style={{ color: colors.primary, fontWeight: '800', letterSpacing: 1 }}>SECURE RESET</Text><Text style={{ color: colors.text, fontSize: 29, fontWeight: '800' }}>Choose a new password</Text><Text style={{ color: colors.muted, lineHeight: 22 }}>The reset link is verified by Supabase Auth. Use 12 or more characters.</Text>{invalid && <Text style={{ color: colors.warning, lineHeight: 20 }}>Waiting for a valid recovery link. Open it from the email on this device.</Text>}<Field label="New password" value={password} onChangeText={setPassword} password placeholder="At least 12 characters" /><Field label="Confirm password" value={confirm} onChangeText={setConfirm} password placeholder="Repeat new password" />{error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}{success ? <Text style={{ color: colors.success }}>Password updated successfully.</Text> : null}<Button title={success ? 'Go to sign in' : 'Update password'} loading={busy} onPress={() => success ? router.replace('/(auth)/login') : void submit()} /><Link href="/(auth)/login" style={{ color: colors.primary, fontWeight: '700', textAlign: 'center' }}>Back to sign in</Link></View></ScrollScreen>;
}
