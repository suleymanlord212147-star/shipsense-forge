/**
 * ShipSense Release Readiness Engine
 * Evaluates Jira issues across 7 engineering readiness dimensions and builds ADF reports.
 */

const RISK_KEYWORDS = [
  'blocked',
  'blocker',
  'failing',
  'failed',
  'regression',
  'hotfix',
  'revert',
  'broken',
  'outage',
  'critical bug',
  'cannot ship',
  'wait for',
];

const CRITERIA_KEYWORDS = [
  'acceptance',
  'criteria',
  'given',
  'when',
  'then',
  'expected',
  'verify',
  'test',
  'definition of done',
  'checklist',
  'requirement',
];

export function adfToPlainText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToPlainText).join(' ');
  let text = '';
  if (typeof node.text === 'string') {
    text += node.text;
  }
  if (Array.isArray(node.content)) {
    const childText = node.content.map(adfToPlainText).join(' ');
    text += (text ? ' ' : '') + childText;
  }
  return text.replace(/\s+/g, ' ').trim();
}

function isDoneStatus(statusObj) {
  const cat = statusObj?.statusCategory?.key?.toLowerCase();
  const name = statusObj?.name?.toLowerCase() || '';
  return cat === 'done' || name === 'done' || name === 'closed' || name === 'resolved';
}

export function evaluateIssueReadiness(issue) {
  const fields = issue?.fields || {};
  const key = issue?.key || 'UNKNOWN';
  const summary = fields.summary || 'Untitled Issue';
  const statusName = fields.status?.name || 'Unknown';
  const statusCategory = fields.status?.statusCategory?.key || 'new';
  const issueType = fields.issuetype?.name || 'Task';
  const projectKey = fields.project?.key || key.split('-')[0];
  const priorityName = fields.priority?.name || 'Unset';
  const assigneeName = fields.assignee?.displayName || null;
  const labels = Array.isArray(fields.labels) ? fields.labels : [];

  const descriptionText = adfToPlainText(fields.description);
  const descLower = descriptionText.toLowerCase();

  const checks = [];
  const recommendations = [];

  // 1. Ownership & Assignee (15 pts)
  const hasAssignee = Boolean(fields.assignee?.accountId || assigneeName);
  checks.push({
    id: 'ownership',
    label: 'Assignee & Ownership',
    passed: hasAssignee,
    points: hasAssignee ? 15 : 0,
    maxPoints: 15,
    detail: hasAssignee ? `Assigned to ${assigneeName}` : 'No assignee assigned',
  });
  if (!hasAssignee) {
    recommendations.push('Assign a responsible owner before release.');
  }

  // 2. Priority & Triage (10 pts)
  const hasPriority = Boolean(fields.priority?.name);
  checks.push({
    id: 'priority',
    label: 'Priority & Triage',
    passed: hasPriority,
    points: hasPriority ? 10 : 0,
    maxPoints: 10,
    detail: hasPriority ? `Priority: ${priorityName}` : 'Priority not triaged',
  });
  if (!hasPriority) {
    recommendations.push('Set an explicit Jira priority level.');
  }

  // 3. Description & Acceptance Criteria (20 pts)
  const hasRichDescription = descriptionText.length >= 40;
  const hasCriteria = CRITERIA_KEYWORDS.some((kw) => descLower.includes(kw));
  let descPoints = 0;
  if (hasRichDescription && hasCriteria) descPoints = 20;
  else if (hasRichDescription || hasCriteria) descPoints = 10;

  checks.push({
    id: 'spec',
    label: 'Spec & Acceptance Criteria',
    passed: descPoints === 20,
    points: descPoints,
    maxPoints: 20,
    detail:
      descPoints === 20
        ? `Detailed spec (${descriptionText.length} chars) with acceptance criteria`
        : hasRichDescription
        ? 'Description present, missing explicit acceptance/test criteria'
        : 'Description too brief or empty (< 40 chars)',
  });
  if (descPoints < 20) {
    recommendations.push('Add clear acceptance criteria or verification steps in the description.');
  }

  // 4. Blocker & Dependency Links (20 pts)
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const openBlockers = [];
  for (const link of links) {
    const typeName = (link.type?.name || '').toLowerCase();
    const inwardLabel = (link.type?.inward || '').toLowerCase();
    if (link.inwardIssue && (inwardLabel.includes('blocked by') || typeName.includes('block'))) {
      if (!isDoneStatus(link.inwardIssue.fields?.status)) {
        openBlockers.push({
          key: link.inwardIssue.key,
          summary: link.inwardIssue.fields?.summary || '',
          status: link.inwardIssue.fields?.status?.name || 'Open',
        });
      }
    }
  }
  const noBlockers = openBlockers.length === 0;
  checks.push({
    id: 'blockers',
    label: 'Blocker Dependencies',
    passed: noBlockers,
    points: noBlockers ? 20 : 0,
    maxPoints: 20,
    detail: noBlockers
      ? '0 unresolved upstream blockers'
      : `Blocked by ${openBlockers.map((b) => `${b.key} (${b.status})`).join(', ')}`,
  });
  if (!noBlockers) {
    recommendations.push(`Resolve upstream blocker(s): ${openBlockers.map((b) => b.key).join(', ')}.`);
  }

  // 5. Subtask Completion (15 pts)
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];
  const totalSubtasks = subtasks.length;
  const doneSubtasks = subtasks.filter((st) => isDoneStatus(st.fields?.status)).length;
  let subtaskPoints = 15;
  if (totalSubtasks > 0) {
    subtaskPoints = Math.round((doneSubtasks / totalSubtasks) * 15);
  }
  const subtasksPassed = totalSubtasks === 0 || doneSubtasks === totalSubtasks;
  checks.push({
    id: 'subtasks',
    label: 'Subtask Completion',
    passed: subtasksPassed,
    points: subtaskPoints,
    maxPoints: 15,
    detail:
      totalSubtasks === 0
        ? 'No subtasks required'
        : `${doneSubtasks}/${totalSubtasks} subtasks completed`,
  });
  if (!subtasksPassed) {
    recommendations.push(`Complete remaining ${totalSubtasks - doneSubtasks} subtask(s).`);
  }

  // 6. Comment Risk & Escalation Scan (10 pts)
  const comments = Array.isArray(fields.comment?.comments) ? fields.comment.comments : [];
  const riskHits = [];
  for (const c of comments.slice(-6)) {
    const cText = adfToPlainText(c.body).toLowerCase();
    const matched = RISK_KEYWORDS.filter((kw) => cText.includes(kw));
    if (matched.length > 0) {
      riskHits.push(...matched);
    }
  }
  const uniqueRiskHits = [...new Set(riskHits)];
  const noCommentRisk = uniqueRiskHits.length === 0;
  checks.push({
    id: 'comments',
    label: 'Comment Risk Scan',
    passed: noCommentRisk,
    points: noCommentRisk ? 10 : 0,
    maxPoints: 10,
    detail: noCommentRisk
      ? `Scanned ${comments.length} comment(s) — no escalation signals`
      : `Risk signals detected in comments: ${uniqueRiskHits.slice(0, 4).join(', ')}`,
  });
  if (!noCommentRisk) {
    recommendations.push(`Address comment risk signal(s): ${uniqueRiskHits.slice(0, 3).join(', ')}.`);
  }

  // 7. Freshness & Stale Check (10 pts)
  const updatedMs = fields.updated ? Date.parse(fields.updated) : Date.now();
  const ageDays = Math.max(0, Math.floor((Date.now() - updatedMs) / (1000 * 60 * 60 * 24)));
  const doneNow = isDoneStatus(fields.status);
  let freshPoints = 10;
  if (!doneNow && ageDays > 21) freshPoints = 0;
  else if (!doneNow && ageDays > 7) freshPoints = 5;

  checks.push({
    id: 'freshness',
    label: 'Activity Freshness',
    passed: freshPoints === 10,
    points: freshPoints,
    maxPoints: 10,
    detail: doneNow ? `Completed (${statusName})` : `Last updated ${ageDays} day(s) ago`,
  });
  if (freshPoints < 10) {
    recommendations.push('Post a fresh status update — issue has been inactive for > 7 days.');
  }

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  let tier = 'BLOCKED';
  if (openBlockers.length === 0 && score >= 80) {
    tier = 'READY';
  } else if (score >= 50 && openBlockers.length === 0) {
    tier = 'AT_RISK';
  }

  return {
    key,
    summary,
    projectKey,
    issueType,
    statusName,
    statusCategory,
    priorityName,
    assigneeName: assigneeName || 'Unassigned',
    labels,
    score,
    tier,
    openBlockers,
    totalSubtasks,
    doneSubtasks,
    commentCount: comments.length,
    ageDays,
    checks,
    recommendations,
    evaluatedAt: new Date().toISOString(),
  };
}

export function buildChecklistCommentAdf(evaluation) {
  const tierLabel =
    evaluation.tier === 'READY'
      ? 'READY TO SHIP'
      : evaluation.tier === 'AT_RISK'
      ? 'AT RISK'
      : 'BLOCKED';

  const bulletItems = evaluation.checks.map((c) => ({
    type: 'listItem',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `${c.passed ? '[PASS]' : '[FAIL]'} ${c.label} (${c.points}/${c.maxPoints}): `,
            marks: [{ type: 'strong' }],
          },
          { type: 'text', text: c.detail },
        ],
      },
    ],
  }));

  const content = [
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [
        {
          type: 'text',
          text: `ShipSense Readiness Audit — ${evaluation.score}/100 (${tierLabel})`,
        },
      ],
    },
    {
      type: 'bulletList',
      content: bulletItems,
    },
  ];

  if (evaluation.recommendations.length > 0) {
    content.push({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Recommended Actions: ',
          marks: [{ type: 'strong' }],
        },
        {
          type: 'text',
          text: evaluation.recommendations.join(' | '),
        },
      ],
    });
  }

  return {
    body: {
      type: 'doc',
      version: 1,
      content,
    },
  };
}
