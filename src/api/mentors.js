import { get, api } from "./client.js";

export async function listMentors() {
  return get("/api/mentors");
}

export async function getRecommendedMentors(userId, callTypeId) {
  return get(`/api/mentors/${userId}/recommend?callTypeId=${callTypeId}`);
}

export async function updateMentor(id, data) {
  return api("PATCH", `/api/mentors/${id}`, data);
}