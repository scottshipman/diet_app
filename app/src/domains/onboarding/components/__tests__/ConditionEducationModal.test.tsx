import { render, screen, fireEvent } from '@testing-library/react-native';
import ConditionEducationModal from '../ConditionEducationModal';

describe('ConditionEducationModal', () => {
  it('shows the real condition name, the real threshold value/unit, and the real source (single-threshold condition)', async () => {
    await render(<ConditionEducationModal conditionId="hypertension" onDismiss={jest.fn()} />);

    expect(screen.getByText('Hypertension (High Blood Pressure) Tracking Profile')).toBeOnTheScreen();
    expect(screen.getByText(/Target Daily Sodium limit: 2,300 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/Source: American Heart Association/)).toBeOnTheScreen();
    expect(
      screen.getByText('This threshold is an educational baseline. It does not replace a physician’s prescription.')
    ).toBeOnTheScreen();
  });

  it('lists every ceiling/floor threshold with its own source for a multi-rule condition (CKD)', async () => {
    await render(<ConditionEducationModal conditionId="ckd" onDismiss={jest.fn()} />);

    expect(screen.getByText(/Target Daily Sodium limit: 2,000 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/Target Daily Potassium limit: 2,500 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/Target Daily Phosphorus limit: 1,000 mg/)).toBeOnTheScreen();
    expect(screen.getAllByText(/^Source: /).length).toBe(3);
    expect(
      screen.getByText('These thresholds are an educational baseline. They do not replace a physician’s prescription.')
    ).toBeOnTheScreen();
  });

  it('renders a floor rule as "target" rather than "limit" and shows the note caveat when present', async () => {
    await render(<ConditionEducationModal conditionId="hyperlipidemia" onDismiss={jest.fn()} />);

    expect(screen.getByText(/Target Daily Fiber target: 28 g/)).toBeOnTheScreen();
    expect(screen.getByText(/AHA guidance is 'as low as possible'/)).toBeOnTheScreen();
  });

  it('calls onDismiss when "Got it" is tapped', async () => {
    const onDismiss = jest.fn();
    await render(<ConditionEducationModal conditionId="hypertension" onDismiss={onDismiss} />);

    await fireEvent.press(screen.getByText('Got it'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('formats calories with the kcal unit and no thousands-separator surprises', async () => {
    await render(<ConditionEducationModal conditionId="obesity_weight_management" onDismiss={jest.fn()} />);
    expect(screen.getByText(/Target Daily Calories limit: 2,000 kcal/)).toBeOnTheScreen();
  });
});
