import type { ServiceWorkerUpdate } from '../app/decks/practice/useServiceWorker';

// The offer to reload once a new build has taken control of the page: in the practice table's game
// menu (#1104), on the splash of `/` and under its search box. The page never reloads on its own.
// With no `onDismiss` it has no dismiss button.
export default function UpdatePrompt({
  update,
  onDismiss,
  className = '',
}: {
  update: ServiceWorkerUpdate;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="status"
      data-testid="update-prompt"
      className={`flex items-center gap-2 rounded-sm border border-accent/50 bg-bg-secondary px-3 py-2 text-2xs text-text-primary ${className}`}
    >
      <span className="flex-1">A new version of Webula is available</span>
      <button
        type="button"
        onClick={update.reload}
        disabled={update.reloading}
        className="btn-primary inline-flex items-center gap-1.5 disabled:cursor-wait disabled:opacity-70"
      >
        {update.reloading ? (
          <>
            <span
              aria-hidden="true"
              data-testid="update-reload-spinner"
              className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
            Reloading…
          </>
        ) : (
          'Reload'
        )}
      </button>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          disabled={update.reloading}
          className="rounded-sm px-2 py-1.5 text-2xs text-text-secondary hover:text-text-primary disabled:cursor-wait disabled:opacity-50"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
