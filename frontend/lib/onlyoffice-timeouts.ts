/**
 * How long to wait for ONLYOFFICE before reporting a failure.
 *
 * Opening even an empty file takes about 10 seconds against a local Document
 * Server, and well over 20 on a busy machine: the browser first downloads
 * several megabytes of editor code, then the server converts the document.
 * The two stages are timed separately, so a server that never answers is still
 * reported while a slow conversion is given time to finish.
 */
export const EDITOR_START_TIMEOUT_MS = 60_000;
export const DOCUMENT_LOAD_TIMEOUT_MS = 180_000;
