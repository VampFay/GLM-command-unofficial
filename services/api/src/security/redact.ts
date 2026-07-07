/**
 * Secret redaction utilities.
 *
 * Used by the API to sanitize error messages and logs before they are
 * sent to clients or written to log files.
 *
 * Never logs:
 *   - Authorization header values
 *   - Bearer tokens
 *   - DATABASE_URL passwords
 *   - ZAI_API_KEY
 *   - BETA_API_TOKEN
 */

/** Redact a Bearer token from a string, replacing it with 'Bearer ***'. */
export function redactBearerToken(input: string): string {
  return input.replace(/[Bb]earer\s+[A-Za-z0-9_.-]+/gi, 'Bearer ***');
}

/** Redact a password from a postgres:// URL. */
export function redactUrlCredentials(input: string): string {
  return input.replace(
    /(postgres(?:ql)?:\/\/[^:]+:)([^@]+)(@)/gi,
    (_match, prefix, _password, suffix) => `${prefix}***${suffix}`,
  );
}

/** Redact any known secret value from a string. */
export function redactSecrets(input: string, secrets: string[]): string {
  let result = input;
  for (const secret of secrets) {
    if (secret && secret.length > 0) {
      result = result.split(secret).join('***');
    }
  }
  return result;
}

/** Sanitize an error message for client responses. */
export function sanitizeError(message: string): string {
  let result = redactBearerToken(message);
  result = redactUrlCredentials(result);
  return result;
}
