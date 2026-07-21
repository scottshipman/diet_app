import { isRecipeSelectionGrounded } from '../recipeGroundingCheck';

describe('isRecipeSelectionGrounded', () => {
  it('returns true when every picked id is in the candidate list', () => {
    expect(isRecipeSelectionGrounded(['a', 'b'], ['a', 'b', 'c'])).toBe(true);
  });

  it('returns false when a picked id is outside the candidate list', () => {
    expect(isRecipeSelectionGrounded(['a', 'fabricated'], ['a', 'b', 'c'])).toBe(false);
  });

  it('returns true for an empty pick list', () => {
    expect(isRecipeSelectionGrounded([], ['a', 'b'])).toBe(true);
  });
});
