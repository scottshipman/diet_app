import { fireEvent, render, screen } from '@testing-library/react-native';
import SettingsScreen from '../SettingsScreen';

jest.mock('../../../../data', () => ({ database: {} }));

const mockExportLocalDataToFile = jest.fn();
jest.mock('../../../../data/exportToFile', () => ({
  exportLocalDataToFile: (...args: unknown[]) => mockExportLocalDataToFile(...args),
}));

const mockNavigate = jest.fn();

async function renderScreen() {
  return render(
    <SettingsScreen
      route={{ key: 'SettingsHome', name: 'SettingsHome' } as never}
      navigation={{ navigate: mockNavigate } as never}
    />,
  );
}

describe('SettingsScreen', () => {
  beforeEach(() => {
    mockExportLocalDataToFile.mockReset();
    mockNavigate.mockReset();
  });

  it('renders links to Conditions, Symptoms, Food preferences, Notifications, HSA/FSA letter, Help & FAQ, and Health data consent', async () => {
    await renderScreen();

    expect(screen.getByText('Conditions')).toBeOnTheScreen();
    expect(screen.getByText('Symptoms')).toBeOnTheScreen();
    expect(screen.getByText('Food preferences')).toBeOnTheScreen();
    expect(screen.getByText('Notifications')).toBeOnTheScreen();
    expect(screen.getByText('HSA/FSA letter')).toBeOnTheScreen();
    expect(screen.getByText('Help & FAQ')).toBeOnTheScreen();
    expect(screen.getByText('Health data consent')).toBeOnTheScreen();
  });

  it('navigates to the Health data consent screen', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByText('Health data consent'));

    expect(mockNavigate).toHaveBeenCalledWith('HealthDataConsent');
  });

  it('navigates to the HSA/FSA letter screen', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByText('HSA/FSA letter'));

    expect(mockNavigate).toHaveBeenCalledWith('HsaFsaLetter');
  });

  it('navigates to the Help & FAQ screen', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByText('Help & FAQ'));

    expect(mockNavigate).toHaveBeenCalledWith('Faq');
  });

  it('exports data and shows an "Exporting…" state while in flight', async () => {
    let resolveExport: () => void = () => {};
    mockExportLocalDataToFile.mockReturnValue(new Promise<void>((resolve) => (resolveExport = resolve)));
    await renderScreen();

    // Deliberately not awaited — the mocked export never resolves until we
    // call resolveExport() below, and `fireEvent.press` on an async
    // handler waits for the handler's own promise to settle.
    fireEvent.press(screen.getByText('Export my data'));

    expect(await screen.findByText('Exporting…')).toBeOnTheScreen();
    resolveExport();
    expect(await screen.findByText('Export my data')).toBeOnTheScreen();
  });

  it('shows an error message when export fails, without crashing', async () => {
    mockExportLocalDataToFile.mockRejectedValue(new Error('boom'));
    await renderScreen();

    await fireEvent.press(screen.getByText('Export my data'));

    expect(await screen.findByText('Export failed — please try again.')).toBeOnTheScreen();
  });
});
