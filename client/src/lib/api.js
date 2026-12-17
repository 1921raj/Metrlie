function resolveApiBase() {
  const metaValue =
    typeof document !== "undefined"
      ? document
          .querySelector('meta[name="tokencut-api-base"]')
          ?.getAttribute("content") || ""
      : "";
  return (metaValue || import.meta.env.VITE_API_BASE_URL || "").replace(
    /\/$/,
    ""
  );
}

export function apiUrl(path) {
  return `${resolveApiBase()}${path}`;
}

export async function parsePlainEnglishIntake(description) {
  const response = await fetch(apiUrl("/api/intake"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description }),
  });
  const data = await response.json();
  return { status: response.status, ...data };
}

export async function createPublicReport(workloadLines) {
  const response = await fetch(apiUrl("/api/reports"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workloadLines }),
  });
  const data = await response.json();
  if (!response.ok || !data.ok) {
    throw new Error(data.message || "Failed to create shareable report.");
  }
  return data.report;
}

export async function fetchPublicReport(reportId) {
  const response = await fetch(
    apiUrl(`/api/reports/${encodeURIComponent(reportId)}`)
  );
  const data = await response.json();
  if (!response.ok || !data.ok) {
    throw new Error(data.message || "Report not found.");
  }
  return data.report;
}

export async function submitLeadCapture(payload) {
  const response = await fetch(apiUrl("/api/leads"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok || !data.ok) {
    throw new Error(data.message || "Failed to save report.");
  }
  return data;
}
