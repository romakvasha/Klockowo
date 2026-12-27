import { describe, expect, it } from 'vitest';
import { SITE_NAME } from '../../speech/lines';
import { LOGO_LETTERS } from './logoLetters';

describe('логотип', () => {
  it('літери на кубиках складають назву гри', () => {
    expect(LOGO_LETTERS.map((l) => l.letter).join('')).toBe(SITE_NAME.toUpperCase());
  });

  it('кольори кубиків — ті, що вибрав власник', () => {
    expect(LOGO_LETTERS.map((l) => l.color)).toEqual(['red', 'yellow', 'green', 'blue', 'purple', 'orange']);
  });
});
