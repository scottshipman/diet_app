import { render, screen, fireEvent } from '@testing-library/react-native';
import HealthDataConsentScreen from '../HealthDataConsentScreen';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/healthDataConsent');

import {
  getHealthDataConsentStatus,
  grantHealthDataConsent,
  revokeHealthDataConsent,
} from '../../../../data/healthDataConsent';

const mockedGetStatus = getHealthDataConsentStatus as jest.Mock;
const mockedGrant = grantHealthDataConsent as jest.Mock;
const mockedRevoke = revokeHealthDataConsent as jest.Mock;

describe('HealthDataConsentScreen', () => {
  beforeEach(() => {
    mockedGetStatus.mockReset();
    mockedGrant.mockReset();
    mockedRevoke.mockReset();
    mockedGrant.mockResolvedValue(undefined);
    mockedRevoke.mockResolvedValue(undefined);
  });

  it('shows the consent form when not granted', async () => {
    mockedGetStatus.mockResolvedValue({ granted: false, consentVersion: null, grantedAt: null });
    await render(<HealthDataConsentScreen />);

    expect(await screen.findByText('Health Information Privacy')).toBeOnTheScreen();
    expect(screen.getByText('I Consent')).toBeOnTheScreen();
  });

  it('shows Granted status with a Revoke button when granted', async () => {
    mockedGetStatus.mockResolvedValue({
      granted: true,
      consentVersion: '1',
      grantedAt: new Date('2026-07-24T12:00:00Z'),
    });
    await render(<HealthDataConsentScreen />);

    expect(await screen.findByText('Granted')).toBeOnTheScreen();
    expect(screen.getByText('Revoke consent')).toBeOnTheScreen();
  });

  it('revoking calls revokeHealthDataConsent and re-renders the consent form', async () => {
    mockedGetStatus.mockResolvedValueOnce({ granted: true, consentVersion: '1', grantedAt: new Date() });
    mockedGetStatus.mockResolvedValueOnce({ granted: false, consentVersion: null, grantedAt: null });
    await render(<HealthDataConsentScreen />);

    await fireEvent.press(await screen.findByText('Revoke consent'));

    expect(mockedRevoke).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Health Information Privacy')).toBeOnTheScreen();
  });

  it('granting from the not-granted state calls grantHealthDataConsent', async () => {
    mockedGetStatus.mockResolvedValueOnce({ granted: false, consentVersion: null, grantedAt: null });
    mockedGetStatus.mockResolvedValueOnce({ granted: true, consentVersion: '1', grantedAt: new Date() });
    await render(<HealthDataConsentScreen />);

    await screen.findByText('Health Information Privacy');
    await fireEvent.press(screen.getByText('I Consent'));

    expect(mockedGrant).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Granted')).toBeOnTheScreen();
  });
});
