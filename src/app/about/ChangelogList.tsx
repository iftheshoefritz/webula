import { refLabel, refUrl, type ChangelogWeek } from '../../lib/changelog';

// The changelog of `/about` (#3163): one section per ISO week, newest first, headed by the week's
// Monday, and each line links to its issue, pull request or commit. `src/lib/changelog.ts` groups
// the entries; this renders them and nothing else, so a test can feed it fixture weeks.
export default function ChangelogList({ weeks }: { weeks: ChangelogWeek[] }) {
  return (
    <div data-testid="about-changelog">
      {weeks.map((week) => (
        <section key={week.monday} data-testid="about-changelog-week" className="mb-6">
          <h3 className="text-xs font-semibold mb-2 text-text-primary">Week of {week.monday}</h3>
          <ul className="list-disc pl-5 space-y-1">
            {week.entries.map((entry, i) => (
              <li key={`${entry.file}-${i}`} data-testid="about-changelog-entry">
                <span className="font-semibold text-text-primary">{entry.area}:</span> {entry.text}{' '}
                <span className="whitespace-nowrap">
                  (
                  {entry.refs.map((ref, j) => (
                    <span key={refLabel(ref)}>
                      {j > 0 && ', '}
                      <a href={refUrl(ref)} className="text-accent-light underline hover:text-text-primary">
                        {refLabel(ref)}
                      </a>
                    </span>
                  ))}
                  )
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
