/**
 * API Client Service
 * Centralized API calls to the backend.
 */

const API_BASE = '/api';

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;

  const config = {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  };

  const response = await fetch(url, config);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(error.details || error.error || `API error: ${response.status}`);
  }

  return response.json();
}

// ─── Repositories ──────────────────────────────────

export async function ingestRepository(githubUrl) {
  return request('/repositories', {
    method: 'POST',
    body: JSON.stringify({ url: githubUrl }),
  });
}

export async function getRepositories() {
  return request('/repositories');
}

export async function getRepository(id) {
  return request(`/repositories/${id}`);
}

export async function getRepositoryStatus(id) {
  return request(`/repositories/${id}/status`);
}

export async function deleteRepository(id) {
  return request(`/repositories/${id}`, { method: 'DELETE' });
}

export async function getRepositoryFiles(id) {
  return request(`/repositories/${id}/files`);
}

export async function getRepositoryStats(id) {
  return request(`/repositories/${id}/stats`);
}

// ─── Questions ─────────────────────────────────────

export async function askQuestion(repoId, question) {
  return request(`/repositories/${repoId}/ask`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function getQuestionHistory(repoId) {
  return request(`/repositories/${repoId}/questions`);
}

export async function getSuggestedQuestions(repoId) {
  return request(`/repositories/${repoId}/suggestions`);
}

// ─── Analysis ──────────────────────────────────────

export async function getArchitecture(repoId) {
  return request(`/repositories/${repoId}/architecture`);
}

export async function getDependencies(repoId) {
  return request(`/repositories/${repoId}/dependencies`);
}

export async function getFileImpact(repoId, filePath) {
  return request(`/repositories/${repoId}/dependencies/impact?file=${encodeURIComponent(filePath)}`);
}

export async function getTechnologies(repoId) {
  return request(`/repositories/${repoId}/technologies`);
}

export async function generateDocumentation(repoId, type) {
  return request(`/repositories/${repoId}/documentation`, {
    method: 'POST',
    body: JSON.stringify({ type }),
  });
}
