/**
 * Deploy and push payloads are `Record<path, string>`. Binary files travel as
 * base64 behind a NUL marker, which no text file starts with.
 */
export const BINARY_MARKER = '\0base64:';

export function bytesToBase64(bytes: Uint8Array) {
  let binary = '';

  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }

  return btoa(binary);
}

export function base64ToBytes(base64: string) {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

export function encodeFileBytes(bytes: Uint8Array) {
  if (!bytes.includes(0)) {
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      // not UTF-8: fall through to base64
    }
  }

  return BINARY_MARKER + bytesToBase64(bytes);
}

export function isBinaryContent(content: string) {
  return content.startsWith(BINARY_MARKER);
}

/** The file's real bytes (binary) or its text, ready for an HTTP body or a hash. */
export function decodeFileContent(content: string): string | Uint8Array<ArrayBuffer> {
  return isBinaryContent(content) ? base64ToBytes(content.slice(BINARY_MARKER.length)) : content;
}

/** For APIs that take `{ content, encoding }`, such as GitHub, GitLab and Vercel. */
export function toBase64Content(content: string) {
  return isBinaryContent(content)
    ? content.slice(BINARY_MARKER.length)
    : bytesToBase64(new TextEncoder().encode(content));
}
