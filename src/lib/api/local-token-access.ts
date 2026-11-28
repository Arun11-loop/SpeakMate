import { timingSafeEqual } from "node:crypto";

const LOCAL_DEV_HOST = "127.0.0.1";
const NEXT_NORMALIZED_LOCAL_HOST = "localhost";

function permittedLocalHost(requestUrl: URL): string {
  return requestUrl.port ? `${LOCAL_DEV_HOST}:${requestUrl.port}` : LOCAL_DEV_HOST;
}

export function isLocalLoopbackRequest(request: Request): boolean {
  try {
    const requestUrl = new URL(request.url);
    const host = request.headers.get("host");

    // NextURL may normalize the internal URL to localhost. Validate the external
    // Host against the permitted loopback address and the normalized URL port.
    if (requestUrl.protocol !== "http:") return false;
    if (requestUrl.hostname !== LOCAL_DEV_HOST && requestUrl.hostname !== NEXT_NORMALIZED_LOCAL_HOST) return false;
    return host === permittedLocalHost(requestUrl);
  } catch {
    return false;
  }
}

export function isLocalSameOriginRequest(request: Request): boolean {
  try {
    if (!isLocalLoopbackRequest(request)) return false;

    const requestUrl = new URL(request.url);
    const originValue = request.headers.get("origin");
    if (!originValue) return false;

    const permittedOrigin = `http://${permittedLocalHost(requestUrl)}`;
    const origin = new URL(originValue);
    return originValue === origin.origin &&
      origin.origin === permittedOrigin &&
      origin.protocol === "http:" &&
      origin.hostname === LOCAL_DEV_HOST &&
      origin.port === requestUrl.port;
  } catch {
    return false;
  }
}

export function hasValidLocalBearer(request: Request, expectedSecret: string): boolean {
  const authorization = request.headers.get("authorization");
  if (!authorization) return false;

  try {
    const bearer = /^Bearer\s+([^\s]+)$/i.exec(authorization)?.[1];
    if (!bearer) return false;

    const expected = Buffer.from(expectedSecret, "utf8");
    const actual = Buffer.from(bearer, "utf8");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
