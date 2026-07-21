import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SymptomChecklist from '../SymptomChecklist';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/userSymptoms');

import { getUserSymptomEntries, saveUserSymptomEntries } from '../../../../data/userSymptoms';

const mockedGet = getUserSymptomEntries as jest.Mock;
const mockedSave = saveUserSymptomEntries as jest.Mock;

describe('SymptomChecklist', () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedSave.mockReset();
    mockedSave.mockResolvedValue(undefined);
  });

  it('loads existing entries and shows their frequency control pre-selected', async () => {
    mockedGet.mockResolvedValue([{ symptomId: 'persistent-fatigue', frequency: 'persistent', notes: 'worse PM' }]);
    await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);

    expect((await screen.findAllByText('Persistent fatigue')).length).toBeGreaterThan(0);
    expect(screen.getByDisplayValue('worse PM')).toBeOnTheScreen();
  });

  it('selecting a symptom reveals its severity/frequency control, defaulting to Occasional', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Symptoms');

    await fireEvent.press(screen.getByText('Chronic constipation'));

    expect(await screen.findByText('Occasional')).toBeOnTheScreen();
    expect(screen.getByText('Frequent')).toBeOnTheScreen();
    expect(screen.getByText('Persistent')).toBeOnTheScreen();
  });

  it('deselecting a symptom hides its control again', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Symptoms');

    await fireEvent.press(screen.getByTestId('symptom-chip-chronic-constipation'));
    await screen.findByText('Occasional');

    await fireEvent.press(screen.getByTestId('symptom-chip-chronic-constipation'));
    await waitFor(() => expect(screen.queryByText('Occasional')).toBeNull());
  });

  it('saves selections with the chosen frequency and calls onComplete', async () => {
    mockedGet.mockResolvedValue([]);
    const onComplete = jest.fn();
    await render(<SymptomChecklist onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Symptoms');

    await fireEvent.press(screen.getByText('Chronic constipation'));
    await screen.findByText('Persistent');
    await fireEvent.press(screen.getByText('Persistent'));

    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith({}, [{ symptomId: 'chronic-constipation', frequency: 'persistent' }])
    );
    expect(onComplete).toHaveBeenCalled();
  });

  it('shows optional helper text when provided, for the skippable onboarding step', async () => {
    mockedGet.mockResolvedValue([]);
    await render(
      <SymptomChecklist onComplete={jest.fn()} submitLabel="Next" helperText="Optional and skippable — tap Next to skip." />
    );

    expect(await screen.findByText('Optional and skippable — tap Next to skip.')).toBeOnTheScreen();
  });
});
