// Domain errors for metadata retrieval. Controllers map these to HTTP responses.

/** The platform says the video does not exist, is private, or was removed. */
export class VideoNotFoundError extends Error {
  constructor(message = 'This video is private, removed, or does not exist.') {
    super(message);
    this.name = 'VideoNotFoundError';
  }
}

/** Metadata could not be retrieved (API not configured, quota, outage, timeout). */
export class MetadataUnavailableError extends Error {
  constructor(reason = 'unavailable') {
    super('Video information is currently unavailable.');
    this.name = 'MetadataUnavailableError';
    this.reason = reason;
  }
}
