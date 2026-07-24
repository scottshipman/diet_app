import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import ConditionPicker from '../ConditionPicker';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/userConditions');

import { getUserConditionSelections, saveUserConditionSelections } from '../../../../data/userConditions';

const mockedGet = getUserConditionSelections as jest.Mock;
const mockedSave = saveUserConditionSelections as jest.Mock;

/**
 * Selecting a condition opens the FDA SaMD educational-transparency
 * modal (ConditionEducationModal), which — in the real app — covers the
 * rest of the screen until dismissed. `fireEvent.press` bypasses real
 * touch occlusion, so most of the tests below would still "work"
 * mechanically without this, but pressing "Got it" between selections
 * keeps each test's interaction sequence one a real user could actually
 * perform.
 */
async function selectAndDismiss(text: string) {
  await fireEvent.press(screen.getByText(text));
  await fireEvent.press(await screen.findByText('Got it'));
}

describe('ConditionPicker', () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedSave.mockReset();
    mockedSave.mockResolvedValue(undefined);
  });

  it('loads existing selections and pre-populates them as selected', async () => {
    mockedGet.mockResolvedValue([{ conditionId: 'hypertension', notes: 'diagnosed 2020' }]);
    const onComplete = jest.fn();
    await render(<ConditionPicker onComplete={onComplete} submitLabel="Next" />);

    expect(await screen.findByText('Selected (1/5)')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('diagnosed 2020')).toBeOnTheScreen();
    // Selections restored from a prior save are not a fresh interactive
    // selection — no education modal on load.
    expect(screen.queryByText('Got it')).toBeNull();
  });

  it('selects up to 5 conditions by tapping chips', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await selectAndDismiss('Hypertension (High Blood Pressure)');
    await selectAndDismiss('Hyperlipidemia (High Cholesterol)');

    expect(await screen.findByText('Selected (2/5)')).toBeOnTheScreen();
  });

  it('triggers the deprioritize prompt on a 6th selection instead of silently dropping one', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await selectAndDismiss('Hypertension (High Blood Pressure)');
    await selectAndDismiss('Hyperlipidemia (High Cholesterol)');
    await selectAndDismiss('Type 2 Diabetes / Prediabetes');
    await selectAndDismiss('Obesity / Weight Management');
    await selectAndDismiss('Chronic Kidney Disease (CKD)');
    expect(await screen.findByText('Selected (5/5)')).toBeOnTheScreen();

    // 6th selection must not silently replace anything, and must not open
    // the education modal — nothing has actually been selected yet.
    await fireEvent.press(screen.getByText('Liver Disease (NAFLD / Fatty Liver)'));
    expect(
      await screen.findByText(/You have 5 conditions selected\. Tap one below to replace it with/)
    ).toBeOnTheScreen();
    expect(screen.getByText('Selected (5/5)')).toBeOnTheScreen();
    expect(screen.queryByText('Got it')).toBeNull();
  });

  it('swaps in the pending condition when an existing selection is tapped, and opens the education modal for the newly-selected one', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await selectAndDismiss('Hypertension (High Blood Pressure)');
    await selectAndDismiss('Hyperlipidemia (High Cholesterol)');
    await selectAndDismiss('Type 2 Diabetes / Prediabetes');
    await selectAndDismiss('Obesity / Weight Management');
    await selectAndDismiss('Chronic Kidney Disease (CKD)');
    await fireEvent.press(screen.getByText('Liver Disease (NAFLD / Fatty Liver)'));
    await screen.findByText(/Tap one below to replace it with/);

    // Tap one of the 5 existing selections to complete the swap. Once
    // selected, a condition's name appears twice (the "Selected" summary
    // row and the grid chip) — the grid chip is the one wired to
    // handleChipPress, and it renders after the summary section.
    const [, gridChip] = screen.getAllByText('Obesity / Weight Management');
    await fireEvent.press(gridChip);

    await waitFor(() => expect(screen.queryByText(/Tap one below to replace it with/)).toBeNull());
    expect(screen.getByText('Selected (5/5)')).toBeOnTheScreen();
    // The swapped-IN condition (Liver Disease / NAFLD) triggers the
    // education modal — it's the one that just became newly selected.
    expect(await screen.findByText('Liver Disease (NAFLD / Fatty Liver) Tracking Profile')).toBeOnTheScreen();
  });

  it('cancels the deprioritize prompt without changing the selection', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await selectAndDismiss('Hypertension (High Blood Pressure)');
    await selectAndDismiss('Hyperlipidemia (High Cholesterol)');
    await selectAndDismiss('Type 2 Diabetes / Prediabetes');
    await selectAndDismiss('Obesity / Weight Management');
    await selectAndDismiss('Chronic Kidney Disease (CKD)');
    await fireEvent.press(screen.getByText('Liver Disease (NAFLD / Fatty Liver)'));
    await screen.findByText(/Tap one below to replace it with/);

    await fireEvent.press(screen.getByText('Cancel'));

    await waitFor(() => expect(screen.queryByText(/Tap one below to replace it with/)).toBeNull());
    expect(screen.getByText('Selected (5/5)')).toBeOnTheScreen();
  });

  it('removes a selection via the Remove link without opening the education modal', async () => {
    mockedGet.mockResolvedValue([{ conditionId: 'hypertension' }]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Selected (1/5)');

    await fireEvent.press(screen.getByText('Remove'));

    await waitFor(() => expect(screen.queryByText(/Selected \(/)).toBeNull());
    expect(screen.queryByText('Got it')).toBeNull();
  });

  it('saves the current selections and calls onComplete', async () => {
    mockedGet.mockResolvedValue([]);
    const onComplete = jest.fn();
    await render(<ConditionPicker onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await selectAndDismiss('Hypertension (High Blood Pressure)');
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() => expect(mockedSave).toHaveBeenCalledWith({}, [{ conditionId: 'hypertension' }]));
    expect(onComplete).toHaveBeenCalled();
  });

  describe('FDA SaMD educational-transparency modal', () => {
    it('opens on selecting a condition, showing the real name, threshold, and source', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Conditions');

      await fireEvent.press(screen.getByText('Hypertension (High Blood Pressure)'));

      expect(await screen.findByText('Hypertension (High Blood Pressure) Tracking Profile')).toBeOnTheScreen();
      expect(screen.getByText(/Target Daily Sodium limit: 2,300 mg/)).toBeOnTheScreen();
      expect(screen.getByText(/Source: American Heart Association/)).toBeOnTheScreen();
    });

    it('does not open when deselecting an already-selected condition', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Conditions');

      await selectAndDismiss('Hypertension (High Blood Pressure)');
      // Re-tapping the now-selected chip deselects it — must not reopen
      // the modal. Once selected, the name appears twice (the "Selected"
      // summary row and the grid chip); the grid chip is the one wired to
      // handleChipPress.
      const [, gridChip] = screen.getAllByText('Hypertension (High Blood Pressure)');
      await fireEvent.press(gridChip);

      expect(screen.queryByText('Hypertension (High Blood Pressure) Tracking Profile')).toBeNull();
    });

    it('closes on "Got it" and can be reopened by selecting another condition', async () => {
      mockedGet.mockResolvedValue([]);
      await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
      await screen.findByText('Conditions');

      await selectAndDismiss('Hypertension (High Blood Pressure)');
      expect(screen.queryByText('Hypertension (High Blood Pressure) Tracking Profile')).toBeNull();

      await fireEvent.press(screen.getByText('Hyperlipidemia (High Cholesterol)'));
      expect(await screen.findByText('Hyperlipidemia (High Cholesterol) Tracking Profile')).toBeOnTheScreen();
    });
  });
});
