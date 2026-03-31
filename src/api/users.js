import { get, api } from "./client.js";

export async function listUsers() {
  return get("/api/users");
}

export async function getUser(id) {
  return get(`/api/users/${id}`);
}

export async function updateMyDescription(id, description) {
  return api("PATCH", `/api/users/${id}`, { description });
}