import { fireEvent, render, screen } from '@testing-library/react-native';
import FaqScreen from '../FaqScreen';
import { FAQ_CATEGORIES } from '../../../../content/faq';

async function renderScreen() {
  return render(
    <FaqScreen route={{ key: 'Faq', name: 'Faq' } as never} navigation={{} as never} />,
  );
}

describe('FaqScreen', () => {
  it('renders every category title and question, with answers collapsed by default', async () => {
    await renderScreen();

    for (const category of FAQ_CATEGORIES) {
      expect(screen.getByText(category.title)).toBeOnTheScreen();
      for (const entry of category.entries) {
        expect(screen.getByText(entry.question)).toBeOnTheScreen();
        expect(screen.queryByText(entry.answer)).toBeNull();
      }
    }
  });

  it('expands an answer on tap, and collapses it again on a second tap', async () => {
    await renderScreen();
    const [firstEntry] = FAQ_CATEGORIES[0].entries;

    await fireEvent.press(screen.getByText(firstEntry.question));
    expect(screen.getByText(firstEntry.answer)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText(firstEntry.question));
    expect(screen.queryByText(firstEntry.answer)).toBeNull();
  });

  it('can have more than one entry expanded at once', async () => {
    await renderScreen();
    const [first, second] = FAQ_CATEGORIES[0].entries;

    await fireEvent.press(screen.getByText(first.question));
    await fireEvent.press(screen.getByText(second.question));

    expect(screen.getByText(first.answer)).toBeOnTheScreen();
    expect(screen.getByText(second.answer)).toBeOnTheScreen();
  });
});
