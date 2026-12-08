import api, { route } from '@forge/api';
import { buildChecklistCommentAdf, evaluateIssueReadiness } from './readiness';

const ISSUE_FIELDS = [
  'summary',
  'status',
  'priority',
  'assignee',
  'description',
  'issuelinks',
  'subtasks',
  'comment',
  'updated',
  'labels',
  'project',
  'issuetype',
].join(',');

async function jiraFetch(pathRoute, options = {}) {
  let res = await api.asUser().requestJira(pathRoute, options);
  if (res.status === 401 || res.status === 403) {
    res = await api.asApp().requestJira(pathRoute, options);
  }
  return res;
}

export async function fetchIssueFull(issueKey) {
  const res = await jiraFetch(
    route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch issue ${issueKey} (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function evaluateSingleIssue(issueKey) {
  const issue = await fetchIssueFull(issueKey);
  return evaluateIssueReadiness(issue);
}

export async function fetchProjects() {
  const res = await jiraFetch(route`/rest/api/3/project/search?maxResults=25`);
  if (!res.ok) {
    return [];
  }
  const data = await res.json();
  return (data.values || []).map((p) => ({
    key: p.key,
    name: p.name,
    projectTypeKey: p.projectTypeKey,
  }));
}

export async function fetchConfluenceSpaces() {
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=10`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((s) => ({
      id: s.id,
      key: s.key,
      name: s.name,
    }));
  } catch {
    return [];
  }
}

export async function fetchIssuesByJql(jql, maxResults = 30) {
  // Modern Jira Cloud v3 search/jql endpoint
  const res = await jiraFetch(
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=${maxResults}&fields=${ISSUE_FIELDS}`
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Jira search failed (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return Array.isArray(data.issues) ? data.issues : [];
}

export async function getPortfolioOverview(projectKey = '') {
  const jql = projectKey
    ? `project = "${projectKey}" ORDER BY updated DESC`
    : 'updated >= -365d ORDER BY updated DESC';

  const [projects, issues, spaces] = await Promise.all([
    fetchProjects(),
    fetchIssuesByJql(jql, 30),
    fetchConfluenceSpaces(),
  ]);

  const evaluations = issues.map(evaluateIssueReadiness);
  const total = evaluations.length;
  const readyCount = evaluations.filter((e) => e.tier === 'READY').length;
  const atRiskCount = evaluations.filter((e) => e.tier === 'AT_RISK').length;
  const blockedCount = evaluations.filter((e) => e.tier === 'BLOCKED').length;
  const blockerLinksCount = evaluations.reduce((sum, e) => sum + e.openBlockers.length, 0);
  const avgScore = total
    ? Math.round(evaluations.reduce((sum, e) => sum + e.score, 0) / total)
    : 0;

  return {
    projectKey: projectKey || 'ALL',
    projects,
    spaces,
    stats: {
      total,
      avgScore,
      readyCount,
      atRiskCount,
      blockedCount,
      blockerLinksCount,
    },
    evaluations,
  };
}

export async function postChecklistComment(issueKey) {
  const evaluation = await evaluateSingleIssue(issueKey);
  const payload = buildChecklistCommentAdf(evaluation);

  const res = await jiraFetch(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to post comment on ${issueKey} (${res.status}): ${errText}`);
  }

  const created = await res.json();
  return {
    ok: true,
    commentId: created.id,
    evaluation,
  };
}

export async function syncReadinessLabel(issueKey) {
  const issue = await fetchIssueFull(issueKey);
  const evaluation = evaluateIssueReadiness(issue);
  const targetLabel =
    evaluation.tier === 'READY'
      ? 'shipsense-ready'
      : evaluation.tier === 'AT_RISK'
      ? 'shipsense-risk'
      : 'shipsense-blocked';

  const existingLabels = Array.isArray(issue.fields?.labels) ? issue.fields.labels : [];
  const filtered = existingLabels.filter((l) => !l.startsWith('shipsense-'));
  const nextLabels = [...filtered, targetLabel];

  const res = await jiraFetch(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        labels: nextLabels,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update labels on ${issueKey} (${res.status}): ${errText}`);
  }

  return {
    ok: true,
    label: targetLabel,
    labels: nextLabels,
    evaluation,
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function publishConfluenceReport(spaceId, projectKey = '') {
  const overview = await getPortfolioOverview(projectKey);
  const { stats, evaluations } = overview;

  const rowsHtml = evaluations
    .map(
      (ev) =>
        `<tr><td><strong>${escapeHtml(ev.key)}</strong></td><td>${escapeHtml(ev.summary)}</td><td>${ev.score}/100</td><td>${escapeHtml(ev.tier)}</td><td>${escapeHtml(ev.assigneeName)}</td><td>${escapeHtml(ev.recommendations[0] || 'Ready to ship')}</td></tr>`
    )
    .join('');

  const bodyHtml = `
    <h2>ShipSense Release Readiness Report (${escapeHtml(overview.projectKey)})</h2>
    <p><strong>Generated:</strong> ${new Date().toISOString()}</p>
    <p><strong>Average Score:</strong> ${stats.avgScore}/100 | <strong>Ready:</strong> ${stats.readyCount} | <strong>At Risk:</strong> ${stats.atRiskCount} | <strong>Blocked:</strong> ${stats.blockedCount}</p>
    <table>
      <thead>
        <tr><th>Key</th><th>Summary</th><th>Score</th><th>Status</th><th>Owner</th><th>Top Action</th></tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  const title = `ShipSense Release Audit - ${overview.projectKey} (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`;

  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      spaceId,
      status: 'current',
      title,
      body: {
        representation: 'storage',
        value: bodyHtml,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Confluence page (${res.status}): ${errText}`);
  }

  const page = await res.json();
  return {
    ok: true,
    pageId: page.id,
    title: page.title,
    webLink: page._links?.webui || '',
  };
}
