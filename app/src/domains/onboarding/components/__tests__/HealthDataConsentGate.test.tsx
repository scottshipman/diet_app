import { render, screen, fireEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import HealthDataConsentGate from '../HealthDataConsentGate';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/healthDataConsent');

import { getHealthDataConsentStatus, grantHealthDataConsent } from '../../../../data/healthDataConsent';

const mockedGetStatus = getHealthDataConsentStatus as jest.Mock;
const mockedGrant = grantHealthDataConsent as jest.Mock;

describe('HealthDataConsentGate', () => {
  beforeEach(() => {
    mockedGetStatus.mockReset();
    mockedGrant.mockReset();
    mockedGrant.mockResolvedValue(undefined);
  });

  it('renders the consent form, not the children, when consent has not been granted', async () => {
    mockedGetStatus.mockResolvedValue({ granted: false, consentVersion: null, grantedAt: null });

    await render(
      <HealthDataConsentGate>
        <Text>Protected Conditions Screen</Text>
      </HealthDataConsentGate>
    );

    expect(await screen.findByText('Health Information Privacy')).toBeOnTheScreen();
    expect(screen.queryByText('Protected Conditions Screen')).toBeNull();
  });

  it('renders the children directly when consent is already granted', async () => {
    mockedGetStatus.mockResolvedValue({ granted: true, consentVersion: '1', grantedAt: new Date() });

    await render(
      <HealthDataConsentGate>
        <Text>Protected Conditions Screen</Text>
      </HealthDataConsentGate>
    );

    expect(await screen.findByText('Protected Conditions Screen')).toBeOnTheScreen();
    expect(screen.queryByText('Health Information Privacy')).toBeNull();
  });

  it('reveals the children only after the user explicitly taps "I Consent" — no bypass', async () => {
    mockedGetStatus.mockResolvedValueOnce({ granted: false, consentVersion: null, grantedAt: null });
    mockedGetStatus.mockResolvedValueOnce({ granted: true, consentVersion: '1', grantedAt: new Date() });

    await render(
      <HealthDataConsentGate>
        <Text>Protected Conditions Screen</Text>
      </HealthDataConsentGate>
    );

    await screen.findByText('Health Information Privacy');
    expect(screen.queryByText('Protected Conditions Screen')).toBeNull();

    await fireEvent.press(screen.getByText('I Consent'));

    expect(mockedGrant).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Protected Conditions Screen')).toBeOnTheScreen();
  });

  it('tapping "I Do Not Consent" does not grant or reveal the children', async () => {
    mockedGetStatus.mockResolvedValue({ granted: false, consentVersion: null, grantedAt: null });

    await render(
      <HealthDataConsentGate>
        <Text>Protected Conditions Screen</Text>
      </HealthDataConsentGate>
    );

    await screen.findByText('Health Information Privacy');
    await fireEvent.press(screen.getByText('I Do Not Consent'));

    expect(mockedGrant).not.toHaveBeenCalled();
    expect(screen.queryByText('Protected Conditions Screen')).toBeNull();
  });

  it('forwards onDecline through to the form, without granting or revealing the children', async () => {
    mockedGetStatus.mockResolvedValue({ granted: false, consentVersion: null, grantedAt: null });
    const onDecline = jest.fn();

    await render(
      <HealthDataConsentGate onDecline={onDecline}>
        <Text>Protected Conditions Screen</Text>
      </HealthDataConsentGate>
    );

    await screen.findByText('Health Information Privacy');
    await fireEvent.press(screen.getByText('I Do Not Consent'));

    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(mockedGrant).not.toHaveBeenCalled();
    expect(screen.queryByText('Protected Conditions Screen')).toBeNull();
  });
});
