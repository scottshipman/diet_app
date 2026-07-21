import { fireEvent, render, screen } from '@testing-library/react-native';
import HsaFsaLetterScreen from '../HsaFsaLetterScreen';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/activeConditions');

const mockWrite = jest.fn();
jest.mock('expo-file-system', () => ({
  File: function (_dir: unknown, name: string) {
    return { write: mockWrite, uri: `file:///mock-cache/${name}` };
  },
  Paths: { cache: 'mock-cache-dir' },
}));

const mockIsAvailableAsync = jest.fn();
const mockShareAsync = jest.fn();
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailableAsync(),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

import { getActiveConditionIds } from '../../../../data/activeConditions';

const mockedGetActiveConditionIds = getActiveConditionIds as jest.Mock;

async function renderScreen() {
  return render(
    <HsaFsaLetterScreen route={{ key: 'HsaFsaLetter', name: 'HsaFsaLetter' } as never} navigation={{} as never} />,
  );
}

describe('HsaFsaLetterScreen', () => {
  beforeEach(() => {
    mockedGetActiveConditionIds.mockReset();
    mockWrite.mockReset();
    mockIsAvailableAsync.mockReset();
    mockShareAsync.mockReset();
    mockIsAvailableAsync.mockResolvedValue(true);
    mockShareAsync.mockResolvedValue(undefined);
  });

  it('shows the disclaimer above the letter content', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen();

    expect(await screen.findByText(/This is a draft template, not legal, tax, or medical advice/)).toBeOnTheScreen();
  });

  it('lists the user’s real active condition names in the letter', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension', 'ckd']);
    await renderScreen();

    expect(await screen.findByText(/Hypertension \(High Blood Pressure\)/)).toBeOnTheScreen();
    expect(screen.getByText(/Chronic Kidney Disease \(CKD\)/)).toBeOnTheScreen();
  });

  it('prompts to add conditions first when none are active', async () => {
    mockedGetActiveConditionIds.mockResolvedValue([]);
    await renderScreen();

    expect(await screen.findByText(/No conditions are currently logged/)).toBeOnTheScreen();
  });

  it('shares the letter as a plain-text file when Share is pressed', async () => {
    mockedGetActiveConditionIds.mockResolvedValue(['hypertension']);
    await renderScreen();
    await screen.findByText(/Hypertension/);

    await fireEvent.press(screen.getByText('Share'));

    expect(mockWrite).toHaveBeenCalledWith(expect.stringContaining('LETTER OF MEDICAL NECESSITY'));
    expect(mockShareAsync).toHaveBeenCalledWith(
      expect.stringContaining('file:///mock-cache/'),
      expect.objectContaining({ mimeType: 'text/plain' }),
    );
  });
});
