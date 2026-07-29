import { useState } from 'react';
import { Image, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import type { OnboardingStackScreenProps } from '../../../navigation/types';

type Props = OnboardingStackScreenProps<'Welcome'>;

/**
 * Value framing per the design guide §1.1, step 1 — no data entry here.
 * Background photo with the copy in a translucent dark card (rather than
 * bare white text on the scrim) — a uniform scrim alone isn't reliably AA
 * against a food photo's bright regions (e.g. a white plate), while the
 * card's fixed tone guarantees contrast regardless of what's behind it.
 *
 * Branded as "Convita" (owner-provided/licensed logo, adopted 2026-07-22
 * — see app.json's `name` and the app icon set for the rest of this
 * rebrand). `assets/wordmark.png` and its white recolor
 * `assets/wordmark-white.png` (2026-07-24: re-extracted from the owner's
 * original logo mockup with real padding on all sides — the prior export
 * had ~0px bottom padding, clipping straight through the descenders) are
 * a matte of the mockup's dark-green wordmark against its cream
 * background; the white version exists so it reads against this card's
 * dark translucent background. `assets/logo-mark.png` (the bowl/leaf/
 * heart graphic, trimmed to its alpha bounding box from
 * `assets/splash-icon.png`) sits above the wordmark, marked
 * `accessible={false}` since the wordmark image right below it already
 * carries the "Convita" label.
 *
 * `logo-mark.png`'s bowl/leaf outline is lightened from the source
 * mockup's near-black green (owner feedback, 2026-07-24 — the original
 * shade barely registered against this card) via a per-cluster HSL
 * lightness boost (+0.155 L, classified by nearest-color match against
 * the mockup's 3 fills: bowl/leaf outline, sage leaves, orange heart) —
 * only the outline shade moved; the sage leaves and orange heart are
 * untouched since they already read clearly on dark. Deliberately a
 * single adjusted palette rather than separate dark/light variants: it
 * was checked against both this dark card and a plain light/cream
 * background and reads clearly on either, so one asset covers both cases
 * without the upkeep of a second file.
 *
 * Two-step intro (owner request, 2026-07-24): the regulatory disclaimer
 * (step 1, "Continue") and a privacy reassurance (step 2, "Get started")
 * are two states of this same screen — a local `step` toggle, not a
 * second navigator route — so the background photo and brand block stay
 * put and only the card's body copy/button swap. `navigation.navigate`
 * to the onboarding flow's next screen only fires from step 2's button, as
 * before.
 *
 * Step 2's copy corrected 2026-07-29 (owner-caught inaccuracy): it used
 * to claim health data "never leaves your device...entirely offline," but
 * TrackerScreen.tsx automatically sends condition names + derived
 * nutrient facts to the real backend (RealExplanationProvider) any time a
 * user with an active condition views the Tracker, to generate the
 * plain-language recap — not an edge case, the normal path. Rewritten to
 * match the already-accurate framing on the public website
 * (website/index.html: "a minimal, de-identified set of facts...is sent
 * only when you view an AI-generated explanation"). See app/README.md
 * "Welcome screen accuracy notes" and HealthDataConsentForm.tsx's own doc
 * comment for the same fix applied to the actual MHMDA/SB 370 consent
 * disclosure.
 */
export default function WelcomeScreen({ navigation }: Props) {
  const [step, setStep] = useState<1 | 2>(1);

  return (
    <ImageBackground
      source={require('../../../../assets/welcome-background.jpeg')}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.scrim} />
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.brandBlock}>
            <Image
              source={require('../../../../assets/logo-mark.png')}
              style={styles.logoMark}
              resizeMode="contain"
              accessible={false}
            />
            <Image
              source={require('../../../../assets/wordmark-white.png')}
              style={styles.wordmark}
              resizeMode="contain"
              accessibilityRole="image"
              accessibilityLabel="Convita"
            />
            <Text style={styles.tagline}>MEAL PLAN. TRACK. THRIVE.</Text>
          </View>
          {step === 1 ? (
            <>
              <Text style={styles.body}>
                This app is a lifestyle support tool designed to align target nutrition with your unique biology,
                taste preferences, and wellness milestones. While it helps you track meals against your body’s
                signals, it is not a diagnosis or treatment tool, and it does not replace the personalized advice of
                a healthcare provider.
              </Text>
              <Pressable style={styles.button} onPress={() => setStep(2)}>
                <Text style={styles.buttonText}>Continue</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.body}>
                Your privacy is our absolute priority. This app requires no account, no email, and no personal
                details. Your health data stays on your device and is never sold—a minimal, de-identified set of
                facts is sent only when you view an AI-generated explanation, so the app can put your results into
                plain language. Complete the following short forms to unlock a nutrition experience tailored to
                your unique biology and taste preferences.
              </Text>
              <Pressable style={styles.button} onPress={() => navigation.navigate('Conditions')}>
                <Text style={styles.buttonText}>Get started</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(31, 41, 55, 0.25)' },
  container: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', padding: 24 },
  card: {
    width: '100%',
    backgroundColor: 'rgba(31, 41, 55, 0.78)',
    borderRadius: 24,
    padding: 24,
    gap: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  brandBlock: { alignItems: 'center', gap: 8 },
  logoMark: { width: 56, height: 63 },
  // New wordmark asset (2026-07-24) is 743x187 with real padding baked in
  // on all sides (unlike the old 710x130 export, which had ~0px bottom
  // padding) — width:height kept at that same ~3.97 ratio.
  wordmark: { width: 220, height: 55 },
  tagline: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5, color: '#FFFFFF', opacity: 0.85 },
  body: { fontSize: 16, textAlign: 'center', color: '#FFFFFF', opacity: 0.95, lineHeight: 24 },
  button: { paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12, backgroundColor: '#1B8A5A', width: '100%' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', textAlign: 'center' },
});
