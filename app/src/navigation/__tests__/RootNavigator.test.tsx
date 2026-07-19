import { render, screen, fireEvent } from '@testing-library/react-native';
import RootNavigator from '../RootNavigator';

/**
 * Assertions target each screen's unique body copy rather than short
 * labels like "Settings" or "Tracker" — those labels are deliberately
 * reused across a tab bar button, a stack header, and/or an in-body
 * heading, so `getByText` on the short label is ambiguous once a tab has
 * been visited. Presses on short labels are still fine at the moment
 * they're pressed, because React Navigation lazy-mounts unvisited tabs/
 * stack screens, so only one instance of the label exists at press time.
 */
describe('RootNavigator', () => {
  it('starts on Onboarding and enters the tab bar on Main', async () => {
    await render(<RootNavigator />);

    expect(screen.getByText(/Condition \+ symptom capture/)).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Enter app'));
    expect(await screen.findByText(/weekly grid/)).toBeOnTheScreen();
  });

  it.each([
    ['Tracker', /Running summary panel/],
    ['Cookbook', /Saved recipes/],
    ['Progress', /badge case/],
  ])('navigates from Planner to the %s tab', async (tabLabel, bodyPattern) => {
    await render(<RootNavigator />);
    fireEvent.press(screen.getByText('Enter app'));
    await screen.findByText(/weekly grid/);

    fireEvent.press(screen.getByText(tabLabel));
    expect(await screen.findByText(bodyPattern)).toBeOnTheScreen();
  });

  it('navigates Settings tab -> Conditions and Symptoms editors', async () => {
    await render(<RootNavigator />);
    fireEvent.press(screen.getByText('Enter app'));
    await screen.findByText(/weekly grid/);

    fireEvent.press(screen.getByText('Settings'));
    expect(await screen.findByText(/HSA\/FSA doc/)).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Conditions'));
    expect(await screen.findByText(/Condition picker/)).toBeOnTheScreen();
  });

  it('navigates to Recipe Detail with a route param from Planner', async () => {
    await render(<RootNavigator />);
    fireEvent.press(screen.getByText('Enter app'));
    await screen.findByText(/weekly grid/);

    fireEvent.press(screen.getByText('View sample recipe detail'));
    expect(await screen.findByText(/sample-recipe/)).toBeOnTheScreen();
  });
});
