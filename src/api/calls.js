import { get, post, del } from "./client.js";
export async function listCalls() {
  return get("/api/calls");
}
export async function createCall(data) {
  return post("/api/calls", data);
}
export async function deleteCall(id) {
  return del(`/api/calls/${id}`);
}