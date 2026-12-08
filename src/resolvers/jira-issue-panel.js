import Resolver from '@forge/resolver';
import {
  evaluateSingleIssue,
  postChecklistComment,
  syncReadinessLabel,
} from '../lib/jiraService';

const resolver = new Resolver();

resolver.define('evaluateCurrentIssue', async (req) => {
  const issueKey = req.payload?.issueKey || req.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Issue key not found in context.');
  }
  return evaluateSingleIssue(issueKey);
});

resolver.define('postChecklistComment', async (req) => {
  const issueKey = req.payload?.issueKey || req.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Issue key not found in context.');
  }
  return postChecklistComment(issueKey);
});

resolver.define('syncReadinessLabel', async (req) => {
  const issueKey = req.payload?.issueKey || req.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Issue key not found in context.');
  }
  return syncReadinessLabel(issueKey);
});

export const handler = resolver.getDefinitions();
