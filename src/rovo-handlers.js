import {
  evaluateSingleIssue,
  getPortfolioOverview,
  postChecklistComment,
} from './lib/jiraService';

export async function evaluateIssueAction(payload) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return {
      error: 'Please provide a valid Jira issueKey (for example, PROJ-1).',
    };
  }
  return evaluateSingleIssue(String(issueKey).trim().toUpperCase());
}

export async function auditProjectAction(payload) {
  const projectKey = payload?.projectKey
    ? String(payload.projectKey).trim().toUpperCase()
    : '';
  const overview = await getPortfolioOverview(projectKey);
  return {
    projectKey: overview.projectKey,
    stats: overview.stats,
    blockedIssues: overview.evaluations
      .filter((e) => e.tier === 'BLOCKED')
      .slice(0, 10)
      .map((e) => ({
        key: e.key,
        summary: e.summary,
        score: e.score,
        openBlockers: e.openBlockers,
        recommendations: e.recommendations,
      })),
    atRiskIssues: overview.evaluations
      .filter((e) => e.tier === 'AT_RISK')
      .slice(0, 10)
      .map((e) => ({
        key: e.key,
        summary: e.summary,
        score: e.score,
        recommendations: e.recommendations,
      })),
    readyIssues: overview.evaluations
      .filter((e) => e.tier === 'READY')
      .slice(0, 10)
      .map((e) => ({
        key: e.key,
        summary: e.summary,
        score: e.score,
      })),
  };
}

export async function postChecklistAction(payload) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return {
      error: 'Please provide a valid Jira issueKey (for example, PROJ-1).',
    };
  }
  return postChecklistComment(String(issueKey).trim().toUpperCase());
}
