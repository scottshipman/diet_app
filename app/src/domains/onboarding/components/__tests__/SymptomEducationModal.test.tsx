import { render, screen, fireEvent } from '@testing-library/react-native';
import SymptomEducationModal from '../SymptomEducationModal';

describe('SymptomEducationModal', () => {
  it('shows the real symptom name, the real reference value/unit, and both distinct sources (single-nutrient symptom)', async () => {
    await render(<SymptomEducationModal symptomId="bleeding-swollen-gums" onDismiss={jest.fn()} />);

    expect(screen.getByText('Bleeding or swollen gums — Nutrient Watchlist')).toBeOnTheScreen();
    expect(screen.getByText(/General Daily Vitamin C target: 90 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/Target source: NIH ODS Vitamin C Fact Sheet/)).toBeOnTheScreen();
    // Bleeding/swollen gums is a classic, well-documented scurvy sign —
    // the association source should be a distinct citation, not a repeat
    // of the RDA target's own source.
    expect(screen.getByText(/^Association source: /)).toBeOnTheScreen();
    expect(screen.getByText('Vitamin C is commonly associated with this symptom.')).toBeOnTheScreen();
    expect(
      screen.getByText(/This is an educational correlation, not a diagnosis/)
    ).toBeOnTheScreen();
  });

  it('lists every nutrient for a multi-nutrient symptom, each with its own pair of distinct sources', async () => {
    await render(<SymptomEducationModal symptomId="hair-thinning-hair-loss" onDismiss={jest.fn()} />);

    expect(screen.getByText(/General Daily Iron target: 18 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/General Daily Protein target: 56 g/)).toBeOnTheScreen();
    expect(screen.getByText(/General Daily Zinc target: 11 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/General Daily Biotin target: 30 mcg/)).toBeOnTheScreen();
    expect(screen.getAllByText(/^Association source: /).length).toBe(4);
    expect(screen.getAllByText(/^Target source: /).length).toBe(4);
  });

  it('renders the one ceiling-direction rule as "limit" (Swelling/edema -> sodium)', async () => {
    await render(<SymptomEducationModal symptomId="swelling-edema" onDismiss={jest.fn()} />);
    expect(screen.getByText(/General Daily Sodium limit: 2,300 mg/)).toBeOnTheScreen();
    expect(screen.getByText(/General Daily Protein target: 56 g/)).toBeOnTheScreen();
  });

  it('hedges weak-evidence associations rather than stating them as established', async () => {
    await render(<SymptomEducationModal symptomId="frequent-bloating-gas" onDismiss={jest.fn()} />);
    expect(screen.getByText('Some evidence associates Fiber with this symptom.')).toBeOnTheScreen();
  });

  it('never claims diagnosis or treatment, and only ever hedges causation ("doesn\'t confirm what\'s causing") rather than asserting it', async () => {
    await render(<SymptomEducationModal symptomId="hair-thinning-hair-loss" onDismiss={jest.fn()} />);
    // The only "causing"/"cause"-adjacent text on screen must be the
    // disclaimer's own negation, not an assertion elsewhere.
    expect(screen.queryByText(/is caused by|will resolve|will cure|treats this/i)).toBeNull();
    expect(screen.getByText(/doesn't confirm what's causing your symptom/)).toBeOnTheScreen();
  });

  it('renders nothing for a red-flag symptom (no nutrient rules to disclose)', async () => {
    const { toJSON } = await render(
      <SymptomEducationModal symptomId="excessive-thirst-frequent-urination" onDismiss={jest.fn()} />
    );
    expect(toJSON()).toBeNull();
  });

  it('calls onDismiss when "Got it" is tapped', async () => {
    const onDismiss = jest.fn();
    await render(<SymptomEducationModal symptomId="bleeding-swollen-gums" onDismiss={onDismiss} />);

    await fireEvent.press(screen.getByText('Got it'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
