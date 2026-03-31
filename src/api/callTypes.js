import { get } from "./client.js";
export async function listCallTypes() {
  return get("/api/call-types");
}