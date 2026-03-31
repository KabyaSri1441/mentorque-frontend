import { get, post, del } from "./client.js";

export async function getMyAvailability() {
  return get("/api/availability");
}

export async function getAvailabilityFor(params = {}) {
  const q = new URLSearchParams(params).toString();
  return get(`/api/availability${q ? `?${q}` : ""}`);
}

export async function addAvailability(data) {
  return post("/api/availability", data);
}

export async function deleteAvailability(id) {
  return del(`/api/availability/${id}`);
}