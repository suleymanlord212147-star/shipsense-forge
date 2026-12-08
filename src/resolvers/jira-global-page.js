import Resolver from '@forge/resolver';
import {
  getPortfolioOverview,
  postChecklistComment,
  publishConfluenceReport,
  syncReadinessLabel,
} from '../lib/jiraService';

const resolver = new Resolver();

resolver.define('getPortfolioOverview', async (req) => {
  const projectKey = req.payload?.projectKey || '';
  return getPortfolioOverview(projectKey);
});

resolver.define('postIssueChecklist', async (req) => {
  const { issueKey } = req.payload || {};
  if (!issueKey) throw new Error('issueKey is required');
  return postChecklistComment(issueKey);
});

resolver.define('syncIssueLabel', async (req) => {
  const { issueKey } = req.payload || {};
  if (!issueKey) throw new Error('issueKey is required');
  return syncReadinessLabel(issueKey);
});

resolver.define('publishConfluenceReport', async (req) => {
  const { spaceId, projectKey } = req.payload || {};
  if (!spaceId) throw new Error('spaceId is required');
  return publishConfluenceReport(spaceId, projectKey || '');
});

export const handler = resolver.getDefinitions();
