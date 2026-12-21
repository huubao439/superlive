import { translate } from '..';

describe('translate', () => {
  it('shows English as written, Vietnamese from the dictionary', () => {
    expect(translate('en', 'Settings')).toBe('Settings');
    expect(translate('vi', 'Settings')).toBe('Cài đặt');
  });

  it('fills {placeholders} in both languages', () => {
    expect(translate('en', 'Delete {n} overlays?', { n: 3 })).toBe('Delete 3 overlays?');
    expect(translate('vi', 'Delete {n} overlays?', { n: 3 })).toBe('Xoá 3 overlay?');
  });

  it('falls back to the English text when there is no translation', () => {
    expect(translate('vi', 'OTSV FC')).toBe('OTSV FC');
  });

  it('leaves unknown placeholders and {{overlay variables}} alone', () => {
    expect(translate('en', 'Use {a} here', { a: '{{homeScore}}' })).toBe('Use {{homeScore}} here');
    expect(translate('en', 'Hi {who}', {})).toBe('Hi {who}');
  });
});
