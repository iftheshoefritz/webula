// Drive mimeTypes used to distinguish file kinds stored in the user's appDataFolder,
// so listing one kind (e.g. decks) doesn't pick up files of another kind (e.g. Reports).
export const DECK_MIME_TYPE = 'application/json';
export const REPORT_MIME_TYPE = 'application/vnd.webula.report+json';
export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

// The header of `GET /api/drive/<id>` that carries the file's Drive `modifiedTime` (#2255).
export const DRIVE_MODIFIED_TIME_HEADER = 'X-Drive-Modified-Time';
