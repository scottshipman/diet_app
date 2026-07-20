import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import FoodPreferencesForm from '../FoodPreferencesForm';

jest.mock('../../../../data', () => ({ database: {} }));
jest.mock('../../../../data/foodPreferences');

import { getFoodPreferences, saveFoodPreferences } from '../../../../data/foodPreferences';

const mockedGet = getFoodPreferences as jest.Mock;
const mockedSave = saveFoodPreferences as jest.Mock;

describe('FoodPreferencesForm', () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedSave.mockReset();
    mockedSave.mockResolvedValue(undefined);
  });

  it('loads existing preferences and pre-selects them', async () => {
    mockedGet.mockResolvedValue({
      dietaryPattern: 'vegan',
      allergies: ['peanuts'],
      dislikedIngredients: ['cilantro'],
      cookingTimePreference: 'under_15',
      equipment: ['air_fryer'],
    });
    await render(<FoodPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);

    await screen.findByText('Food preferences');
    expect(screen.getByText('cilantro ✕')).toBeOnTheScreen();
  });

  it('can save with nothing selected — the whole step is skippable', async () => {
    mockedGet.mockResolvedValue(null);
    const onComplete = jest.fn();
    await render(<FoodPreferencesForm onComplete={onComplete} submitLabel="Next" />);
    await screen.findByText('Food preferences');

    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        {},
        {
          dietaryPattern: null,
          allergies: [],
          dislikedIngredients: [],
          cookingTimePreference: null,
          equipment: [],
        }
      )
    );
    expect(onComplete).toHaveBeenCalled();
  });

  it('toggles a single-select chip off when tapped again', async () => {
    mockedGet.mockResolvedValue(null);
    await render(<FoodPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Food preferences');

    await fireEvent.press(screen.getByText('Vegan'));
    await fireEvent.press(screen.getByText('Vegan'));
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ dietaryPattern: null })
      )
    );
  });

  it('multi-selects allergies and equipment independently', async () => {
    mockedGet.mockResolvedValue(null);
    await render(<FoodPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Food preferences');

    await fireEvent.press(screen.getByText('Peanuts'));
    await fireEvent.press(screen.getByText('Shellfish'));
    await fireEvent.press(screen.getByText('Oven'));
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          allergies: ['peanuts', 'shellfish'],
          equipment: ['oven'],
        })
      )
    );
  });

  it('adds and removes disliked ingredients via the tag input', async () => {
    mockedGet.mockResolvedValue(null);
    await render(<FoodPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Food preferences');

    const input = screen.getByLabelText('Disliked ingredient');
    await fireEvent.changeText(input, 'olives');
    await fireEvent.press(screen.getByText('Add'));

    expect(await screen.findByText('olives ✕')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('olives ✕'));
    await waitFor(() => expect(screen.queryByText('olives ✕')).toBeNull());
  });

  it('saves the full set of choices together', async () => {
    mockedGet.mockResolvedValue(null);
    await render(<FoodPreferencesForm onComplete={jest.fn()} submitLabel="Next" />);
    await screen.findByText('Food preferences');

    await fireEvent.press(screen.getByText('Pescatarian'));
    await fireEvent.press(screen.getByText('Milk'));
    const input = screen.getByLabelText('Disliked ingredient');
    await fireEvent.changeText(input, 'mushrooms');
    await fireEvent.press(screen.getByText('Add'));
    await fireEvent.press(screen.getByText('15–30 min'));
    await fireEvent.press(screen.getByText('Stovetop'));
    await fireEvent.press(screen.getByText('Next'));

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        {},
        {
          dietaryPattern: 'pescatarian',
          allergies: ['milk'],
          dislikedIngredients: ['mushrooms'],
          cookingTimePreference: '15_to_30',
          equipment: ['stovetop'],
        }
      )
    );
  });
});
