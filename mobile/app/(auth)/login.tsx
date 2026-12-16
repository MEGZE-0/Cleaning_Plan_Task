import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { z } from 'zod';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { ScrollScreen } from '../../components/Screen';
import { useAuth } from '../../hooks/AuthContext';
import { useTheme } from '../../hooks/ThemeContext';
const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
export default function LoginScreen() {
  const { signIn } = useAuth(); const { colors } = useTheme(); const router = useRouter();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    const valid = schema.safeParse({ email: email.trim(), password });
    if (!valid.success) { setError(valid.error.issues[0]?.message ?? 'Enter a valid email and password.'); return; }
    setError(''); setBusy(true);
    try { await signIn(valid.data.email, valid.data.password); router.replace('/(tabs)/rooms'); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Sign in failed. Please try again.'); }
    finally { setBusy(false); }
  };
  return <ScrollScreen contentContainerStyle={{ justifyContent: 'center', paddingHorizontal: 24 }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 24 }}>
      <View style={{ gap: 8 }}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1 }}>CLEANING PLAN</Text><Text style={{ color: colors.text, fontSize: 30, fontWeight: '800' }}>Welcome back</Text><Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>Sign in to view today's assigned rooms and cleaning schedule.</Text></View>
      <View style={{ gap: 16 }}><Field label="Work email" value={email} onChangeText={setEmail} placeholder="you@company.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" /><Field label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" password autoComplete="current-password" textContentType="password" />{error ? <Text accessibilityRole="alert" style={{ color: colors.danger, lineHeight: 20 }}>{error}</Text> : null}<Button title="Sign in" loading={busy} onPress={() => void submit()} /></View>
      <Link href="/(auth)/forgot-password" asChild><Text style={{ color: colors.primary, fontWeight: '700', textAlign: 'center', padding: 6 }}>Forgot password?</Text></Link>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}><Text style={{ color: colors.muted }}>New to the team?</Text><Link href="/(auth)/register" style={{ color: colors.primary, fontWeight: '700' }}>Create staff account</Link></View>
    </KeyboardAvoidingView>
  </ScrollScreen>;
}
