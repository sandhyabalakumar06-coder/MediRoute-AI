const ALLOWED_PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
]);

export function isTrustedPushEndpoint(
  value: unknown
): value is string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 2048
  ) {
    return false;
  }

  try {
    const url = new URL(value.trim());

    return (
      url.protocol === "https:" &&
      ALLOWED_PUSH_HOSTS.has(url.hostname.toLowerCase()) &&
      (url.port === "" || url.port === "443") &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}