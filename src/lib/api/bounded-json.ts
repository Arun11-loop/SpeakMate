export const MAX_TOKEN_REQUEST_BYTES = 4_096;
export const MAX_FEEDBACK_REQUEST_BYTES = 32_768;

export class BoundedJsonError extends Error {
  constructor(readonly code: "BODY_TOO_LARGE" | "INVALID_JSON") {
    super(code);
    this.name = "BoundedJsonError";
  }
}

export async function readBoundedJson(
  request: Request,
  maxBytes: number = MAX_TOKEN_REQUEST_BYTES,
): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new BoundedJsonError("INVALID_JSON");
    }
    if (declaredLength > maxBytes) {
      throw new BoundedJsonError("BODY_TOO_LARGE");
    }
  }

  if (!request.body) throw new BoundedJsonError("INVALID_JSON");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      byteLength += value.byteLength;
      if (byteLength > maxBytes) {
        await reader.cancel();
        throw new BoundedJsonError("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(byteLength);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof BoundedJsonError) throw error;
    throw new BoundedJsonError("INVALID_JSON");
  }
}
