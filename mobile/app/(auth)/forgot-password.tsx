import { Link } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { ScrollScreen } from '../../components/Screen';
import { requestPasswordReset } from '../../services/auth';
import { useTheme } from '../../hooks/ThemeContext';
export default function ForgotPasswordScreen() {
  const { colors } = useTheme(); const [email, setEmail] = useState(''); const [error, setError] = useState(''); const [success, setSuccess] = useState(false); const [busy, setBusy] = useState(false);
  const submit = async () => { if (!email.includes('@')) { setError('Enter the email address associated with your account.'); return; } setBusy(true); setError(''); try { await requestPasswordReset(email.trim()); setSuccess(true); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to request a reset email.'); } finally { setBusy(false); } };
  return <ScrollScreen contentContainerStyle={{ justifyContent: 'center', paddingHorizontal: 24 }}><View style={{ gap: 22 }}><View style={{ gap: 8 }}><Text style={{ color: colors.primary, fontWeight: '800', letterSpacing: 1 }}>ACCOUNT RECOVERY</Text><Text style={{ color: colors.text, fontSize: 29, fontWeight: '800' }}>Reset your password</Text><Text style={{ color: colors.muted, lineHeight: 22 }}>We'll send a secure link if an account exists for that address.</Text></View><Field label="Work email" value={email} onChangeText={setEmail} placeholder="you@company.com" keyboardType="email-address" />{error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}{success ? <Text style={{ color: colors.success, lineHeight: 21 }}>If the account exists, reset instructions are on the way. Open the link on this device to choose a new password.</Text> : null}<Button title="Send reset link" loading={busy} onPress={() => void submit()} /><Link href="/(auth)/login" style={{ color: colors.primary, fontWeight: '700', textAlign: 'center' }}>Back to sign in</Link></View></ScrollScreen>;
}
