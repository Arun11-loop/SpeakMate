import { jsonResponse } from "@/lib/api/json-response";

export function GET(): Response {
  return jsonResponse({ status: "ok", service: "SpeakMate" });
}
