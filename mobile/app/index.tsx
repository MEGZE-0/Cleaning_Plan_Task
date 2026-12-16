import { Redirect } from 'expo-router';
import { LoadingState } from '../components/LoadingState';
import { Screen } from '../components/Screen';
import { useAuth } from '../hooks/AuthContext';
export default function Index() { const { user, loading } = useAuth(); if (loading) return <Screen><LoadingState label="Restoring secure session…" /></Screen>; return <Redirect href={user ? '/(tabs)/rooms' : '/(auth)/login'} />; }
