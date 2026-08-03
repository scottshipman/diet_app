import { render, screen, fireEvent } from '@testing-library/react-native';
import HealthDataConsentForm from '../HealthDataConsentForm';

describe('HealthDataConsentForm', () => {
  it('shows both "I Consent" and "I Do Not Consent" with neither pre-selected', async () => {
    await render(<HealthDataConsentForm onGrant={jest.fn()} />);

    expect(screen.getByText('I Consent')).toBeOnTheScreen();
    expect(screen.getByText('I Do Not Consent')).toBeOnTheScreen();
    // No declined notice and no autoGrant call before any interaction —
    // neither option starts in a "chosen" state.
    expect(screen.queryByText(/Health data collection is required/)).toBeNull();
  });

  it('calls onGrant only when "I Consent" is tapped', async () => {
    const onGrant = jest.fn();
    await render(<HealthDataConsentForm onGrant={onGrant} />);

    await fireEvent.press(screen.getByText('I Consent'));
    expect(onGrant).toHaveBeenCalledTimes(1);
  });

  it('does not call onGrant when "I Do Not Consent" is tapped, and shows an acknowledgement instead', async () => {
    const onGrant = jest.fn();
    await render(<HealthDataConsentForm onGrant={onGrant} />);

    await fireEvent.press(screen.getByText('I Do Not Consent'));

    expect(onGrant).not.toHaveBeenCalled();
    expect(screen.getByText(/Health data collection is required/)).toBeOnTheScreen();
  });

  it('can still consent after initially declining', async () => {
    const onGrant = jest.fn();
    await render(<HealthDataConsentForm onGrant={onGrant} />);

    await fireEvent.press(screen.getByText('I Do Not Consent'));
    expect(await screen.findByText(/Health data collection is required/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('I Consent'));
    expect(onGrant).toHaveBeenCalledTimes(1);
  });

  it('calls onDecline when "I Do Not Consent" is tapped, and never calls it for "I Consent"', async () => {
    const onDecline = jest.fn();
    await render(<HealthDataConsentForm onGrant={jest.fn()} onDecline={onDecline} />);

    await fireEvent.press(screen.getByText('I Consent'));
    expect(onDecline).not.toHaveBeenCalled();
  });

  it('calls onDecline exactly once per tap of "I Do Not Consent"', async () => {
    const onDecline = jest.fn();
    await render(<HealthDataConsentForm onGrant={jest.fn()} onDecline={onDecline} />);

    await fireEvent.press(screen.getByText('I Do Not Consent'));
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it('does not throw when "I Do Not Consent" is tapped and onDecline was never provided', async () => {
    await render(<HealthDataConsentForm onGrant={jest.fn()} />);
    await fireEvent.press(screen.getByText('I Do Not Consent'));
    expect(screen.getByText(/Health data collection is required/)).toBeOnTheScreen();
  });

  it('shows the owner-specified privacy copy: title, collection/storage/sharing bullets, and the authorization line', async () => {
    await render(<HealthDataConsentForm onGrant={jest.fn()} />);

    expect(screen.getByText('Health Information Privacy')).toBeOnTheScreen();
    expect(screen.getByText(/select specific health profiles on the next screen/)).toBeOnTheScreen();
    expect(screen.getByText(/Your selected profile names\./)).toBeOnTheScreen();
    expect(screen.getByText(/Locked strictly on this device\./)).toBeOnTheScreen();
    expect(screen.getByText(/authorize Convita to locally process this health data/)).toBeOnTheScreen();
  });

  it('accurately discloses that the condition name is sent for AI-generated explanations, not "never transmitted" (regression, 2026-07-29 — TrackerScreen.tsx sends condition names + derived facts to the real backend any time a user with an active condition views the Tracker)', async () => {
    await render(<HealthDataConsentForm onGrant={jest.fn()} />);

    expect(
      screen.getByText(/Never your name or an account ID—Convita doesn't collect either\./)
    ).toBeOnTheScreen();
    expect(screen.queryByText(/We never transmit or sell it/)).toBeNull();
    expect(screen.queryByText(/de-identified summary/)).toBeNull();
  });
});
