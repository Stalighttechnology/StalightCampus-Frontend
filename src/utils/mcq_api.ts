import { API_BASE_URL } from "./config";
import { fetchWithTokenRefresh } from "./authService";

const API_BASE = `${API_BASE_URL}/api`;

const jsonHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${sessionStorage.getItem("access_token") || localStorage.getItem("access_token") || ""}`,
});

// ─── HOD MCQ APIs ─────────────────────────────────────────────────────────────

export const fetchHODMCQMetadata = (params?: { branch_id?: string | number; semester_id?: string | number }) => {
  const qs = new URLSearchParams();
  if (params?.branch_id) qs.set("branch_id", String(params.branch_id));
  if (params?.semester_id) qs.set("semester_id", String(params.semester_id));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/metadata/${suffix}`, { headers: jsonHeaders() }).then((r) => r.json());
};

export const fetchHODMCQTests = (params: Record<string, string | number>) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== "") qs.set(k, String(v));
  });
  return fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/?${qs.toString()}`, { headers: jsonHeaders() }).then((r) => r.json());
};

export const createHODMCQTest = (payload: any) =>
  fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/create/`, {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => r.json());

export const fetchHODMCQTestDetail = (testId: number) =>
  fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/${testId}/`, { headers: jsonHeaders() }).then((r) => r.json());

export const updateHODMCQTest = (testId: number, payload: any) =>
  fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/${testId}/`, {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => r.json());

export const updateHODMCQTestStatus = (testId: number, status: "draft" | "published" | "closed") =>
  fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/${testId}/`, {
    method: "PATCH",
    headers: jsonHeaders(),
    body: JSON.stringify({ status }),
  }).then((r) => r.json());

export const deleteHODMCQTest = (testId: number) =>
  fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/${testId}/`, {
    method: "DELETE",
    headers: jsonHeaders(),
  }).then((r) => r.json());

export const fetchHODMCQTestResults = (testId: number, params: Record<string, string | number>) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== "") qs.set(k, String(v));
  });
  return fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/${testId}/results/?${qs.toString()}`, { headers: jsonHeaders() }).then((r) => r.json());
};

export const fetchHODMCQAttemptDetail = (testId: number, attemptId: number) =>
  fetchWithTokenRefresh(`${API_BASE}/hod/mcq-tests/${testId}/results/${attemptId}/`, { headers: jsonHeaders() }).then((r) => r.json());

// ─── STUDENT MCQ APIs ─────────────────────────────────────────────────────────

export const fetchStudentMCQTests = (params: Record<string, string | number> = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== "") qs.set(k, String(v));
  });
  return fetchWithTokenRefresh(`${API_BASE}/student/mcq-tests/?${qs.toString()}`, { headers: jsonHeaders() }).then((r) => r.json());
};

export const startStudentMCQTest = (testId: number) =>
  fetchWithTokenRefresh(`${API_BASE}/student/mcq-tests/${testId}/start/`, {
    method: "POST",
    headers: jsonHeaders(),
  }).then((r) => r.json());

export const autosaveStudentMCQTest = (
  testId: number,
  payload: {
    answers?: Record<string, string>;
    marked_for_review?: number[];
    violation_type?: string;
    violation_detail?: string;
    violations?: Array<{ type: string; detail?: string; at?: string }>;
  }
) =>
  fetchWithTokenRefresh(`${API_BASE}/student/mcq-tests/${testId}/autosave/`, {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => r.json());

export const submitStudentMCQTest = (
  testId: number,
  payload: {
    answers: Record<string, string>;
    marked_for_review: number[];
    violations?: Array<{ type: string; detail?: string; at?: string }>;
  }
) =>
  fetchWithTokenRefresh(`${API_BASE}/student/mcq-tests/${testId}/submit/`, {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => r.json());

export const fetchStudentMCQResult = (testId: number) =>
  fetchWithTokenRefresh(`${API_BASE}/student/mcq-tests/${testId}/result/`, { headers: jsonHeaders() }).then((r) => r.json());
