import React from 'react';
import Dialog from '../../../components/Dialog';
import { runsOnIos } from './useFullscreen';

export type HomeScreenPlatform = 'iosSafari' | 'iosOther' | 'android' | 'other';

// The browser the instructions fit (#1127). Every iOS browser other than Safari names itself in
// the user agent.
export function homeScreenPlatform(userAgent: string, maxTouchPoints = 0): HomeScreenPlatform {
  if (runsOnIos(userAgent, maxTouchPoints)) return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent) ? 'iosOther' : 'iosSafari';
  if (/Android/.test(userAgent)) return 'android';
  return 'other';
}

const STEPS: Record<HomeScreenPlatform, string[]> = {
  iosSafari: ['Tap the Share button in the Safari toolbar.', 'Tap “Add to Home Screen”.', 'Open Webula from the home screen.'],
  iosOther: [
    'Tap the Share button of the browser, or open this page in Safari and tap its Share button.',
    'Tap “Add to Home Screen”.',
    'Open Webula from the home screen.',
  ],
  android: ['Open the browser menu (⋮).', 'Tap “Add to Home screen” or “Install app”.', 'Open Webula from the home screen.'],
  other: ['Open the browser menu.', 'Choose “Install” or “Add to Home Screen”.', 'Open Webula from there.'],
};

// Shown by the fullscreen button where the browser has no Fullscreen API (#1127), such as iPhone
// Safari: an app on the home screen plays without the browser's bars. A tap on the backdrop, the
// Close button or Escape closes it, the same as the Controls panel.
export default function HomeScreenHelp({ onClose }: { onClose: () => void }) {
  const platform = homeScreenPlatform(navigator.userAgent, navigator.maxTouchPoints);

  return (
    <Dialog
      onClose={onClose}
      label="Add to Home Screen"
      backdropLabel="Close home screen instructions"
      title="Play without the browser bars"
      testId="home-screen-help"
      data={{ platform }}
      maxWidth="24rem"
      footer={
        <div className="mt-1 flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary">
            Close
          </button>
        </div>
      }
    >
      <p className="text-2xs text-text-secondary">
        This browser cannot show the table fullscreen. Add Webula to your home screen to play it as an app.
      </p>
      <ol className="mt-2 list-decimal pl-5 text-2xs text-text-secondary">
        {STEPS[platform].map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </Dialog>
  );
}
