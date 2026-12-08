import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function getTierAppearance(tier) {
  if (tier === 'READY') return 'success';
  if (tier === 'AT_RISK') return 'moved';
  return 'removed';
}

function getTierLabel(tier) {
  if (tier === 'READY') return 'READY TO SHIP';
  if (tier === 'AT_RISK') return 'AT RISK';
  return 'BLOCKED';
}

const IssuePanelApp = () => {
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');

  const loadEvaluation = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await invoke('evaluateCurrentIssue');
      setEvaluation(result);
    } catch (err) {
      setError(err?.message || 'Failed to evaluate issue readiness.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvaluation();
  }, []);

  const handlePostChecklist = async () => {
    setBusyAction('comment');
    setBanner(null);
    setError('');
    try {
      const res = await invoke('postChecklistComment');
      if (res?.evaluation) setEvaluation(res.evaluation);
      setBanner({
        appearance: 'success',
        title: 'Readiness checklist posted',
        text: `Added structured ShipSense audit comment (#${res.commentId}) to ${res.evaluation?.key || 'this issue'}.`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to post readiness checklist.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSyncLabel = async () => {
    setBusyAction('label');
    setBanner(null);
    setError('');
    try {
      const res = await invoke('syncReadinessLabel');
      if (res?.evaluation) setEvaluation(res.evaluation);
      setBanner({
        appearance: 'information',
        title: 'Readiness label synced',
        text: `Applied Jira label "${res.label}" to ${res.evaluation?.key || 'this issue'}.`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to sync readiness label.');
    } finally {
      setBusyAction('');
    }
  };

  if (loading && !evaluation) {
    return (
      <Box padding="space.200">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="medium" />
          <Text>Running ShipSense 7-point release readiness audit...</Text>
        </Inline>
      </Box>
    );
  }

  return (
    <Box padding="space.150">
      <Stack space="space.150">
        {error ? (
          <SectionMessage appearance="error" title="Audit Error">
            <Text>{error}</Text>
          </SectionMessage>
        ) : null}

        {banner ? (
          <SectionMessage appearance={banner.appearance} title={banner.title}>
            <Text>{banner.text}</Text>
          </SectionMessage>
        ) : null}

        {evaluation ? (
          <>
            <Inline spread="space-between" alignBlock="center">
              <Stack space="space.050">
                <Heading as="h3">
                  Ship Readiness Score: {evaluation.score}/100
                </Heading>
                <Text>
                  {evaluation.key} · {evaluation.statusName} · Owner: {evaluation.assigneeName}
                </Text>
              </Stack>
              <Lozenge appearance={getTierAppearance(evaluation.tier)} isBold>
                {getTierLabel(evaluation.tier)}
              </Lozenge>
            </Inline>

            <ProgressBar
              value={Math.max(0, Math.min(1, evaluation.score / 100))}
              appearance={evaluation.tier === 'READY' ? 'success' : 'default'}
              ariaLabel="Ship Readiness Score"
            />

            <Stack space="space.075">
              <Heading as="h4">7-Point Engineering Audit</Heading>
              {evaluation.checks.map((chk) => (
                <Box
                  key={chk.id}
                  padding="space.100"
                  backgroundColor="color.background.neutral"
                >
                  <Inline spread="space-between" alignBlock="center">
                    <Stack space="space.025">
                      <Text>{chk.label}</Text>
                      <Text>{chk.detail}</Text>
                    </Stack>
                    <Inline space="space.100" alignBlock="center">
                      <Text>
                        {chk.points}/{chk.maxPoints}
                      </Text>
                      <Lozenge appearance={chk.passed ? 'success' : 'removed'}>
                        {chk.passed ? 'PASS' : 'FAIL'}
                      </Lozenge>
                    </Inline>
                  </Inline>
                </Box>
              ))}
            </Stack>

            {evaluation.recommendations.length > 0 ? (
              <SectionMessage
                appearance={evaluation.tier === 'BLOCKED' ? 'error' : 'warning'}
                title="Actions Needed Before Shipping"
              >
                <Stack space="space.050">
                  {evaluation.recommendations.map((rec, idx) => (
                    <Text key={idx}>• {rec}</Text>
                  ))}
                </Stack>
              </SectionMessage>
            ) : (
              <SectionMessage
                appearance="success"
                title="All Release Checks Passed"
              >
                <Text>
                  This issue meets every ShipSense readiness requirement and has zero open blockers.
                </Text>
              </SectionMessage>
            )}

            <Inline space="space.100">
              <Button
                appearance="primary"
                isDisabled={Boolean(busyAction)}
                onClick={handlePostChecklist}
              >
                {busyAction === 'comment' ? 'Posting...' : 'Post Readiness Checklist'}
              </Button>
              <Button
                appearance="default"
                isDisabled={Boolean(busyAction)}
                onClick={handleSyncLabel}
              >
                {busyAction === 'label' ? 'Syncing...' : 'Sync Label'}
              </Button>
              <Button
                appearance="subtle"
                isDisabled={Boolean(busyAction) || loading}
                onClick={loadEvaluation}
              >
                Re-evaluate
              </Button>
            </Inline>
          </>
        ) : null}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanelApp />
  </React.StrictMode>
);
