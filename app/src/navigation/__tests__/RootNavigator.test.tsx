import { render, screen, fireEvent } from '@testing-library/react-native';
import RootNavigator from '../RootNavigator';

describe('RootNavigator', () => {
  it('renders Home and navigates to every top-level screen', async () => {
    await render(<RootNavigator />);

    expect(screen.getByText('Home / Tracker')).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Onboarding'));
    expect(await screen.findByText('Onboarding')).toBeOnTheScreen();
    expect(screen.getByText(/Condition \+ symptom capture/)).toBeOnTheScreen();
  });

  it.each([
    ['Conditions', 'Condition picker'],
    ['Symptoms', 'Symptom checklist'],
    ['Recipes', 'Browse\\/search'],
    ['Settings', 'Condition\\/symptom edits'],
  ])('navigates from Home to %s', async (linkLabel, bodyPattern) => {
    await render(<RootNavigator />);

    fireEvent.press(screen.getByText(linkLabel));
    expect(await screen.findByText(new RegExp(bodyPattern))).toBeOnTheScreen();
  });

  it('navigates to Recipe Detail with a route param', async () => {
    await render(<RootNavigator />);

    fireEvent.press(screen.getByText('Recipe Detail (sample)'));
    expect(await screen.findByText(/sample-recipe/)).toBeOnTheScreen();
  });
});
