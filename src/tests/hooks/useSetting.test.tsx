import React, { act, useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen } from '@testing-library/react';
import useSetting from '../../hooks/useSetting';
import {
  SETTINGS,
  SETTING_IDS,
  readSetting,
  settingEnabled,
  settingInEffect,
  writeSetting,
  type SettingId,
  type SettingValues,
} from '../../lib/settings';

// Each setting: today's stored form of a value that is not the default, that value, and stored
// forms that are not valid (#3187). The stored forms are today's, so nobody's choice resets.
const CASES: { [Id in SettingId]: { stored: string; value: SettingValues[Id]; invalid: string[] } } = {
  searchView: { stored: JSON.stringify('image'), value: 'image', invalid: ['"grid"', 'image', 'true'] },
  startPage: { stored: 'decks', value: 'decks', invalid: ['elsewhere', '"decks"'] },
  analyticsConsent: { stored: 'false', value: false, invalid: ['yes', '"true"'] },
  resolveEvents: { stored: 'true', value: true, invalid: ['"yes"', '1', 'not json'] },
  checkRules: { stored: 'true', value: true, invalid: ['"yes"', '1', 'not json'] },
  pileCarousel: { stored: 'false', value: false, invalid: ['"no"', '0', 'not json'] },
  leanIn: { stored: 'true', value: true, invalid: ['"yes"', 'null', 'not json'] },
};

let setters: Partial<Record<SettingId, (value: never) => void>> = {};

function Reader({ id }: { id: SettingId }) {
  const [value, setValue] = useSetting(id);
  useEffect(() => {
    setters[id] = setValue as (value: never) => void;
  });
  return <span data-testid="value">{JSON.stringify(value)}</span>;
}

const shown = () => JSON.parse(screen.getByTestId('value').textContent ?? '');

beforeEach(() => {
  localStorage.clear();
  setters = {};
});

describe.each(SETTING_IDS)('the setting %s (#3187)', (id) => {
  const entry = SETTINGS[id];
  const { stored, value, invalid } = CASES[id];

  it('reads the value stored in today’s form', () => {
    localStorage.setItem(entry.key, stored);
    render(<Reader id={id} />);
    expect(shown()).toEqual(value);
    expect(readSetting(id)).toEqual(value);
  });

  it('writes today’s form', () => {
    render(<Reader id={id} />);
    act(() => setters[id]!(value as never));
    expect(localStorage.getItem(entry.key)).toBe(stored);
    expect(shown()).toEqual(value);
    localStorage.removeItem(entry.key);
    writeSetting(id, value);
    expect(localStorage.getItem(entry.key)).toBe(stored);
  });

  it.each(invalid)('reads an invalid stored %s as the default', (raw) => {
    localStorage.setItem(entry.key, raw);
    render(<Reader id={id} />);
    expect(shown()).toEqual(entry.defaultValue);
    expect(readSetting(id)).toEqual(entry.defaultValue);
  });

  it('draws the default on the server, whatever is stored (#1456)', () => {
    localStorage.setItem(entry.key, stored);
    const html = renderToString(<Reader id={id} />);
    expect(html).toContain(JSON.stringify(entry.defaultValue).replace(/"/g, '&quot;'));
  });
});

describe('the settings with no stored value', () => {
  it.each(['startPage', 'analyticsConsent'] as const)('%s removes its key for null', (id) => {
    localStorage.setItem(SETTINGS[id].key, CASES[id].stored);
    render(<Reader id={id} />);
    act(() => setters[id]!(null as never));
    expect(localStorage.getItem(SETTINGS[id].key)).toBeNull();
    expect(shown()).toBeNull();
    localStorage.setItem(SETTINGS[id].key, CASES[id].stored);
    writeSetting(id, null);
    expect(localStorage.getItem(SETTINGS[id].key)).toBeNull();
  });
});

describe('enabled when (#2250)', () => {
  it('keeps lean in off while the carousel is off, and leaves its stored value', () => {
    localStorage.setItem(SETTINGS.leanIn.key, 'true');
    localStorage.setItem(SETTINGS.pileCarousel.key, 'false');
    const values = { leanIn: readSetting('leanIn'), pileCarousel: readSetting('pileCarousel') };
    expect(settingEnabled('leanIn', values)).toBe(false);
    expect(settingInEffect('leanIn', values)).toBe(false);
    expect(localStorage.getItem(SETTINGS.leanIn.key)).toBe('true');
    expect(settingInEffect('leanIn', { ...values, pileCarousel: true })).toBe(true);
    expect(settingEnabled('pileCarousel', values)).toBe(true);
  });
});
