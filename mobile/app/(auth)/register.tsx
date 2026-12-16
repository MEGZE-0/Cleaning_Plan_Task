import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { z } from 'zod';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { ScrollScreen } from '../../components/Screen';
import { useAuth } from '../../hooks/AuthContext';
import { useTheme } from '../../hooks/ThemeContext';
const schema = z.object({ name: z.string().trim().min(1, 'Enter your name.').max(120), email: z.string().email('Enter a valid work email.'), password: z.string().min(12, 'Use at least 12 characters.').max(128) });
export default function RegisterScreen() {
  const { signUp } = useAuth(); const { colors } = useTheme(); const router = useRouter();
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => { const input = schema.safeParse({ name, email: email.trim(), password }); if (!input.success) { setError(input.error.issues[0]?.message ?? 'Check the form.'); return; } setError(''); setBusy(true); try { const result = await signUp(input.data.name, input.data.email, input.data.password); if (result.access_token) router.replace('/(tabs)/rooms'); else setNotice('Check your email to confirm your staff account, then sign in.'); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Registration failed.'); } finally { setBusy(false); } };
  return <ScrollScreen contentContainerStyle={{ justifyContent: 'center', paddingHorizontal: 24 }}><View style={{ gap: 22 }}><View style={{ gap: 8 }}><Text style={{ color: colors.primary, fontWeight: '800', letterSpacing: 1 }}>STAFF ACCESS</Text><Text style={{ color: colors.text, fontSize: 29, fontWeight: '800' }}>Create your account</Text><Text style={{ color: colors.muted, lineHeight: 22 }}>Public registration always creates a cleaning-staff account.</Text></View><View style={{ gap: 14 }}><Field label="Full name" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" /><Field label="Work email" value={email} onChangeText={setEmail} placeholder="you@company.com" keyboardType="email-address" /><Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 12 characters" password autoComplete="new-password" />{error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}{notice ? <Text style={{ color: colors.success, lineHeight: 20 }}>{notice}</Text> : null}<Button title="Create staff account" loading={busy} onPress={() => void submit()} /></View><Link href="/(auth)/login" style={{ color: colors.primary, fontWeight: '700', textAlign: 'center' }}>Back to sign in</Link></View></ScrollScreen>;
}
