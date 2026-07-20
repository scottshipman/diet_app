import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import ConditionPicker from '../ConditionPicker';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/userConditions');

import { getUserConditionSelections, saveUserConditionSelections } from '../../../../data/userConditions';

const mockedGet = getUserConditionSelections as jest.Mock;
const mockedSave = saveUserConditionSelections as jest.Mock;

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
  });

  it('selects up to 5 conditions by tapping chips', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await fireEvent.press(screen.getByText('Hypertension (High Blood Pressure)'));
    await fireEvent.press(screen.getByText('Hyperlipidemia (High Cholesterol)'));

    expect(await screen.findByText('Selected (2/5)')).toBeOnTheScreen();
  });

  it('triggers the deprioritize prompt on a 6th selection instead of silently dropping one', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await fireEvent.press(screen.getByText('Hypertension (High Blood Pressure)'));
    await fireEvent.press(screen.getByText('Hyperlipidemia (High Cholesterol)'));
    await fireEvent.press(screen.getByText('Type 2 Diabetes / Prediabetes'));
    await fireEvent.press(screen.getByText('Obesity / Weight Management'));
    await fireEvent.press(screen.getByText('Chronic Kidney Disease (CKD)'));
    expect(await screen.findByText('Selected (5/5)')).toBeOnTheScreen();

    // 6th selection must not silently replace anything.
    await fireEvent.press(screen.getByText('Liver Disease (NAFLD / Fatty Liver)'));
    expect(
      await screen.findByText(/You have 5 conditions selected\. Tap one below to replace it with/)
    ).toBeOnTheScreen();
    expect(screen.getByText('Selected (5/5)')).toBeOnTheScreen();
  });

  it('swaps in the pending condition when an existing selection is tapped', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await fireEvent.press(screen.getByText('Hypertension (High Blood Pressure)'));
    await fireEvent.press(screen.getByText('Hyperlipidemia (High Cholesterol)'));
    await fireEvent.press(screen.getByText('Type 2 Diabetes / Prediabetes'));
    await fireEvent.press(screen.getByText('Obesity / Weight Management'));
    await fireEvent.press(screen.getByText('Chronic Kidney Disease (CKD)'));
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
  });

  it('cancels the deprioritize prompt without changing the selection', async () => {
    mockedGet.mockResolvedValue([]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await fireEvent.press(screen.getByText('Hypertension (High Blood Pressure)'));
    await fireEvent.press(screen.getByText('Hyperlipidemia (High Cholesterol)'));
    await fireEvent.press(screen.getByText('Type 2 Diabetes / Prediabetes'));
    await fireEvent.press(screen.getByText('Obesity / Weight Management'));
    await fireEvent.press(screen.getByText('Chronic Kidney Disease (CKD)'));
    await fireEvent.press(screen.getByText('Liver Disease (NAFLD / Fatty Liver)'));
    await screen.findByText(/Tap one below to replace it with/);

    await fireEvent.press(screen.getByText('Cancel'));

    await waitFor(() => expect(screen.queryByText(/Tap one below to replace it with/)).toBeNull());
    expect(screen.getByText('Selected (5/5)')).toBeOnTheScreen();
  });

  it('removes a selection via the Remove link', async () => {
    mockedGet.mockResolvedValue([{ conditionId: 'hypertension' }]);
    await render(<ConditionPicker onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Selected (1/5)');

    await fireEvent.press(screen.getByText('Remove'));

    await waitFor(() => expect(screen.queryByText(/Selected \(/)).toBeNull());
  });

  it('saves the current selections and calls onComplete', async () => {
    mockedGet.mockResolvedValue([]);
    const onComplete = jest.fn();
    await render(<ConditionPicker onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Conditions');

    await fireEvent.press(screen.getByText('Hypertension (High Blood Pressure)'));
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() => expect(mockedSave).toHaveBeenCalledWith({}, [{ conditionId: 'hypertension' }]));
    expect(onComplete).toHaveBeenCalled();
  });
});
