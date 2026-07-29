import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SymptomChecklist from '../SymptomChecklist';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/userSymptoms');

import { getUserSymptomEntries, saveUserSymptomEntries } from '../../../../data/userSymptoms';

const mockedGet = getUserSymptomEntries as jest.Mock;
const mockedSave = saveUserSymptomEntries as jest.Mock;

/**
 * Selecting a symptom with a real nutrient-correlation mapping (e.g.
 * "Chronic constipation" -> fiber/magnesium) opens the FDA SaMD
 * educational-transparency modal (SymptomEducationModal), which — in the
 * real app — covers the rest of the screen until dismissed. See
 * ConditionPicker.test.tsx's identical helper/reasoning.
 */
async function selectAndDismiss(text: string) {
  await fireEvent.press(screen.getByText(text));
  await fireEvent.press(await screen.findByText('Got it'));
}

describe('SymptomChecklist', () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedSave.mockReset();
    mockedSave.mockResolvedValue(undefined);
  });

  it('loads existing entries and shows them pre-selected', async () => {
    mockedGet.mockResolvedValue([{ symptomId: 'persistent-fatigue' }]);
    await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);

    expect(await screen.findByText('Selected (1)')).toBeOnTheScreen();
    expect((await screen.findAllByText('Persistent fatigue')).length).toBeGreaterThan(0);
    // Entries restored from a prior save are not a fresh interactive
    // selection — no education modal on load.
    expect(screen.queryByText('Got it')).toBeNull();
  });

  it('selecting a symptom adds it to the Selected list', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Symptoms');

    await selectAndDismiss('Chronic constipation');

    expect(await screen.findByText('Selected (1)')).toBeOnTheScreen();
  });

  it('deselecting a symptom removes it from the Selected list, without reopening the education modal', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Symptoms');

    await selectAndDismiss('Chronic constipation');
    expect(await screen.findByText('Selected (1)')).toBeOnTheScreen();

    // Once selected, the name appears twice (the "Selected" summary row
    // and the grid chip); the grid chip is the one wired to toggleSymptom.
    await fireEvent.press(screen.getByTestId('symptom-chip-chronic-constipation'));
    await waitFor(() => expect(screen.queryByText('Selected (1)')).toBeNull());
    expect(screen.queryByText('Got it')).toBeNull();
  });

  it('saves the selected symptom ids and calls onComplete', async () => {
    mockedGet.mockResolvedValue([]);
    const onComplete = jest.fn();
    await render(<SymptomChecklist onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Symptoms');

    await selectAndDismiss('Chronic constipation');
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() => expect(mockedSave).toHaveBeenCalledWith({}, [{ symptomId: 'chronic-constipation' }]));
    expect(onComplete).toHaveBeenCalled();
  });

  it('shows optional helper text when provided, for the skippable onboarding step', async () => {
    mockedGet.mockResolvedValue([]);
    await render(
      <SymptomChecklist onComplete={jest.fn()} submitLabel="Next" helperText="Optional and skippable — tap Next to skip." />
    );

    expect(await screen.findByText('Optional and skippable — tap Next to skip.')).toBeOnTheScreen();
  });

  describe('FDA SaMD educational-transparency modal', () => {
    it('opens on selecting a symptom, showing the real symptom name, nutrient reference, and source', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Symptoms');

      await fireEvent.press(screen.getByText('Chronic constipation'));

      expect(await screen.findByText('Chronic constipation — Nutrient Watchlist')).toBeOnTheScreen();
      expect(screen.getByText(/General Daily Fiber target: 28 g/)).toBeOnTheScreen();
      expect(screen.getByText(/Target source: Dietary Guidelines for Americans/)).toBeOnTheScreen();
    });

    it('does not open when deselecting an already-selected symptom', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Symptoms');

      await selectAndDismiss('Chronic constipation');
      await fireEvent.press(screen.getByTestId('symptom-chip-chronic-constipation'));

      expect(screen.queryByText('Chronic constipation — Nutrient Watchlist')).toBeNull();
    });

    it('does not open for a red-flag symptom, since it carries no nutrient correlation by design', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Symptoms');

      await fireEvent.press(screen.getByText('Excessive thirst / frequent urination'));

      expect(screen.queryByText('Got it')).toBeNull();
      expect(screen.queryByText(/Nutrient Watchlist/)).toBeNull();
    });

    it('closes on "Got it" and can be reopened by selecting another symptom', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<SymptomChecklist onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Symptoms');

      await selectAndDismiss('Chronic constipation');
      expect(screen.queryByText('Chronic constipation — Nutrient Watchlist')).toBeNull();

      await fireEvent.press(screen.getByText('Persistent fatigue'));
      expect(await screen.findByText('Persistent fatigue — Nutrient Watchlist')).toBeOnTheScreen();
    });
  });
});
