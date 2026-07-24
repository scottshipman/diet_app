import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { database } from '../../../data';
import { getHealthDataConsentStatus, grantHealthDataConsent } from '../../../data/healthDataConsent';
import HealthDataConsentForm from './HealthDataConsentForm';

export interface HealthDataConsentGateProps {
  children: ReactNode;
}

/**
 * Wraps ConditionPicker and SymptomChecklist wherever either is mounted
 * (OnboardingStack's first visit AND SettingsStack's edit screens — both
 * navigators reuse the same two components) so consent is re-checked at
 * every entry point, not just onboarding's first pass. Per the owner's
 * explicit decision: a user who hasn't consented yet (or has revoked
 * consent from Settings) sees the consent form in place of the real
 * screen, with no way to view or edit condition/symptom data until they
 * grant it — there is no "skip" or bypass path.
 */
export default function HealthDataConsentGate({ children }: HealthDataConsentGateProps) {
  const [loading, setLoading] = useState(true);
  const [granted, setGranted] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const status = await getHealthDataConsentStatus(database);
    setGranted(status.granted);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await getHealthDataConsentStatus(database);
      if (!cancelled) {
        setGranted(status.granted);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleGrant() {
    await grantHealthDataConsent(database);
    await refresh();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!granted) {
    return <HealthDataConsentForm onGrant={handleGrant} />;
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
});
