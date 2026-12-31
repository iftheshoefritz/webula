'use client';

import Button from '../../components/Button';
import ChoiceOption from '../../components/ChoiceOption';
import useSetting, { storeSetting } from '../../hooks/useSetting';
import {
  SETTING_GROUPS,
  SETTINGS,
  settingEnabled,
  settingsInGroup,
  type BooleanSettingId,
  type SettingEntry,
  type SettingGroup,
} from '../../lib/settings';

// The page `/settings` (#3188, of #1463) lists every entry of `SETTINGS`, group by group in the
// order of `SETTING_GROUPS`, so a new entry shows here with no change to this file. The controls on
// each screen stay; this page and they read and write one store through `useSetting`, so a choice
// here reaches every open reader, in this tab and in others.
// - The server render and the hydrating render show the defaults, and the stored values follow
//   (#1456). Every control is in the first frame; only its selected state changes.
// - A setting with `options` is a row of `ChoiceOption`s; a boolean one with none is one row,
//   selected while it is on and in effect. A setting whose `enabledWhen` is off is disabled, with the
//   reason, and its stored value stays.
// - Reset to default writes each entry's default. The default of analytics consent is "not
//   answered", which keeps analytics anonymous and shows the consent banner again. `PostHogInit` of
//   `src/app/providers.tsx` switches the analytics mode on every change of the setting.

function resetGroup(group: SettingGroup) {
  for (const entry of settingsInGroup(group)) storeSetting(entry.id, entry.defaultValue as never);
}

function SettingControl({ entry }: { entry: SettingEntry<unknown> }) {
  const [value, setValue] = useSetting(entry.id) as [unknown, (value: unknown) => void];
  // The setting this one needs; its own id, read twice, when it needs none.
  const [needed] = useSetting(entry.enabledWhen ?? entry.id);
  const enabled = settingEnabled(entry.id, entry.enabledWhen ? { [entry.enabledWhen]: needed } : {});

  if (entry.options) {
    return (
      <div role="group" aria-label={entry.label} data-testid={`settings-${entry.id}`} className="flex flex-col gap-1">
        <h3 className="text-2xs font-semibold text-text-primary">{entry.label}</h3>
        <div className="flex flex-wrap gap-2">
          {entry.options.map((option) => (
            <ChoiceOption
              key={String(option.value)}
              variant="row"
              selected={value === option.value}
              disabled={!enabled}
              onClick={() => setValue(option.value)}
              data-testid={`settings-${entry.id}-${String(option.value)}`}
              className="pr-3"
            >
              {option.label}
            </ChoiceOption>
          ))}
        </div>
      </div>
    );
  }

  const on = value === true && enabled;
  return (
    <ChoiceOption
      variant="row"
      selected={on}
      disabled={!enabled}
      onClick={() => setValue(!value)}
      data-testid={`settings-${entry.id}`}
      className="w-full"
    >
      <span className="flex flex-col">
        <span>
          {entry.label}: {on ? 'On' : 'Off'}
        </span>
        {!enabled && entry.enabledWhen && (
          <span data-testid={`settings-${entry.id}-note`} className="text-3xs text-text-secondary">
            Needs {SETTINGS[entry.enabledWhen as BooleanSettingId].label}
          </span>
        )}
      </span>
    </ChoiceOption>
  );
}

export default function SettingsPage() {
  return (
    <div className="min-h-screen bg-gradient-page font-body text-text-primary">
      <div className="max-w-3xl mx-auto px-4 py-8 text-2xs">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <Button
            variant="danger"
            size="sm"
            data-testid="settings-reset-all"
            onClick={() => SETTING_GROUPS.forEach((group) => resetGroup(group.id))}
          >
            Reset all
          </Button>
        </div>
        <p className="mb-6 text-text-secondary">Settings are kept in this browser.</p>
        {SETTING_GROUPS.map((group) => (
          <section key={group.id} id={group.id} data-testid={`settings-group-${group.id}`} className="mb-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">{group.label}</h2>
              <Button variant="secondary" size="sm" data-testid={`settings-reset-${group.id}`} onClick={() => resetGroup(group.id)}>
                Reset to default
              </Button>
            </div>
            <div className="flex flex-col gap-3">
              {settingsInGroup(group.id).map((entry) => (
                <SettingControl key={entry.id} entry={entry} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
