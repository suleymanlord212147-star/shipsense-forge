import React, { useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function getTierAppearance(tier) {
  if (tier === 'READY') return 'success';
  if (tier === 'AT_RISK') return 'moved';
  return 'removed';
}

function getTierLabel(tier) {
  if (tier === 'READY') return 'READY';
  if (tier === 'AT_RISK') return 'AT RISK';
  return 'BLOCKED';
}

const GlobalPageApp = () => {
  const [overview, setOverview] = useState(null);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedSpace, setSelectedSpace] = useState('');
  const [loading, setLoading] = useState(true);
  const [postingKey, setPostingKey] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');

  const loadOverview = async (projectKey = selectedProject) => {
    setLoading(true);
    setError('');
    try {
      const data = await invoke('getPortfolioOverview', { projectKey });
      setOverview(data);
      if (!selectedSpace && data?.spaces?.length > 0) {
        setSelectedSpace(data.spaces[0].id);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load ShipSense portfolio overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview('');
  }, []);

  const projectOptions = useMemo(() => {
    const base = [{ label: 'All Projects', value: '' }];
    if (!overview?.projects) return base;
    return [
      ...base,
      ...overview.projects.map((p) => ({
        label: `${p.name} (${p.key})`,
        value: p.key,
      })),
    ];
  }, [overview]);

  const spaceOptions = useMemo(() => {
    if (!overview?.spaces) return [];
    return overview.spaces.map((s) => ({
      label: `${s.name} (${s.key})`,
      value: s.id,
    }));
  }, [overview]);

  const handleProjectChange = (option) => {
    const val = option?.value || '';
    setSelectedProject(val);
    loadOverview(val);
  };

  const handlePostChecklist = async (issueKey) => {
    setPostingKey(issueKey);
    setBanner(null);
    setError('');
    try {
      const res = await invoke('postIssueChecklist', { issueKey });
      setBanner({
        appearance: 'success',
        title: `Checklist posted to ${issueKey}`,
        text: `Comment #${res.commentId} added (Score: ${res.evaluation?.score}/100).`,
      });
    } catch (err) {
      setError(err?.message || `Failed to post checklist to ${issueKey}`);
    } finally {
      setPostingKey('');
    }
  };

  const handlePublishConfluence = async () => {
    if (!selectedSpace) {
      setError('Select a Confluence space first.');
      return;
    }
    setPublishing(true);
    setBanner(null);
    setError('');
    try {
      const res = await invoke('publishConfluenceReport', {
        spaceId: selectedSpace,
        projectKey: selectedProject,
      });
      setBanner({
        appearance: 'success',
        title: 'Confluence Release Report Published',
        text: `Created page "${res.title}" (Page ID: ${res.pageId}).`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to publish Confluence report.');
    } finally {
      setPublishing(false);
    }
  };

  const buildTableRows = (items) =>
    items.map((ev) => ({
      key: ev.key,
      cells: [
        { key: 'key', content: <Text>{ev.key}</Text> },
        { key: 'summary', content: <Text>{ev.summary}</Text> },
        { key: 'status', content: <Lozenge>{ev.statusName}</Lozenge> },
        {
          key: 'score',
          content: <Text>{ev.score}/100</Text>,
        },
        {
          key: 'tier',
          content: (
            <Lozenge appearance={getTierAppearance(ev.tier)} isBold>
              {getTierLabel(ev.tier)}
            </Lozenge>
          ),
        },
        { key: 'owner', content: <Text>{ev.assigneeName}</Text> },
        {
          key: 'action',
          content: (
            <Text>{ev.recommendations[0] || 'All release checks passed'}</Text>
          ),
        },
        {
          key: 'btn',
          content: (
            <Button
              appearance="subtle"
              isDisabled={postingKey === ev.key}
              onClick={() => handlePostChecklist(ev.key)}
            >
              {postingKey === ev.key ? 'Posting...' : 'Post Checklist'}
            </Button>
          ),
        },
      ],
    }));

  const tableHead = {
    cells: [
      { key: 'key', content: 'Key', isSortable: true },
      { key: 'summary', content: 'Summary' },
      { key: 'status', content: 'Jira Status' },
      { key: 'score', content: 'Score', isSortable: true },
      { key: 'tier', content: 'Readiness' },
      { key: 'owner', content: 'Owner' },
      { key: 'action', content: 'Top Recommendation' },
      { key: 'btn', content: 'Action' },
    ],
  };

  const allEvaluations = overview?.evaluations || [];
  const riskEvaluations = allEvaluations.filter((e) => e.tier !== 'READY');
  const stats = overview?.stats || {
    total: 0,
    avgScore: 0,
    readyCount: 0,
    atRiskCount: 0,
    blockedCount: 0,
    blockerLinksCount: 0,
  };

  return (
    <Box padding="space.300">
      <Stack space="space.250">
        <Inline spread="space-between" alignBlock="center">
          <Stack space="space.050">
            <Heading as="h1">ShipSense Release Readiness Hub</Heading>
            <Text>
              Live engineering release audit across Jira issues, blocker chains, Rovo AI, and Confluence reporting.
            </Text>
          </Stack>
          <Inline space="space.150" alignBlock="center">
            <Box>
              <Select
                options={projectOptions}
                value={projectOptions.find((o) => o.value === selectedProject) || projectOptions[0]}
                onChange={handleProjectChange}
                placeholder="Filter by project"
              />
            </Box>
            <Button appearance="primary" isDisabled={loading} onClick={() => loadOverview(selectedProject)}>
              {loading ? 'Refreshing...' : 'Refresh Audit'}
            </Button>
          </Inline>
        </Inline>

        {error ? (
          <SectionMessage appearance="error" title="Error">
            <Text>{error}</Text>
          </SectionMessage>
        ) : null}

        {banner ? (
          <SectionMessage appearance={banner.appearance} title={banner.title}>
            <Text>{banner.text}</Text>
          </SectionMessage>
        ) : null}

        {loading && !overview ? (
          <Inline space="space.100" alignBlock="center">
            <Spinner size="large" />
            <Text>Auditing Jira projects and dependency chains...</Text>
          </Inline>
        ) : (
          <>
            <Inline space="space.200" shouldWrap>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Portfolio Readiness</Text>
                  <Heading as="h2">{stats.avgScore}/100</Heading>
                  <ProgressBar
                    value={Math.max(0, Math.min(1, stats.avgScore / 100))}
                    appearance={stats.avgScore >= 80 ? 'success' : 'default'}
                    ariaLabel="Average portfolio score"
                  />
                </Stack>
              </Box>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Ready to Ship</Text>
                  <Heading as="h2">{stats.readyCount}</Heading>
                  <Lozenge appearance="success">READY (&ge;80)</Lozenge>
                </Stack>
              </Box>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>At Risk</Text>
                  <Heading as="h2">{stats.atRiskCount}</Heading>
                  <Lozenge appearance="moved">NEEDS FIXES</Lozenge>
                </Stack>
              </Box>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Blocked Issues</Text>
                  <Heading as="h2">{stats.blockedCount}</Heading>
                  <Lozenge appearance="removed">
                    {stats.blockerLinksCount} BLOCKER LINKS
                  </Lozenge>
                </Stack>
              </Box>
            </Inline>

            <Tabs id="shipsense-tabs">
              <TabList>
                <Tab>All Audited Issues ({allEvaluations.length})</Tab>
                <Tab>Blocked &amp; At Risk ({riskEvaluations.length})</Tab>
                <Tab>Confluence &amp; Rovo / MCP</Tab>
              </TabList>

              <TabPanel>
                <Box paddingBlockStart="space.200">
                  <DynamicTable
                    head={tableHead}
                    rows={buildTableRows(allEvaluations)}
                    rowsPerPage={10}
                    emptyView={<Text>No Jira issues found in this scope.</Text>}
                  />
                </Box>
              </TabPanel>

              <TabPanel>
                <Box paddingBlockStart="space.200">
                  <DynamicTable
                    head={tableHead}
                    rows={buildTableRows(riskEvaluations)}
                    rowsPerPage={10}
                    emptyView={<Text>Zero blocked or at-risk issues — ready to ship!</Text>}
                  />
                </Box>
              </TabPanel>

              <TabPanel>
                <Box paddingBlockStart="space.200">
                  <Stack space="space.200">
                    <Box padding="space.200" backgroundColor="color.background.neutral">
                      <Stack space="space.150">
                        <Heading as="h3">Publish Live Release Report to Confluence</Heading>
                        <Text>
                          Export the current readiness matrix, scores, and action items directly into a Confluence page.
                        </Text>
                        {spaceOptions.length > 0 ? (
                          <Inline space="space.150" alignBlock="center">
                            <Box>
                              <Select
                                options={spaceOptions}
                                value={spaceOptions.find((s) => s.value === selectedSpace) || spaceOptions[0]}
                                onChange={(opt) => setSelectedSpace(opt?.value || '')}
                                placeholder="Choose Confluence space"
                              />
                            </Box>
                            <Button
                              appearance="primary"
                              isDisabled={publishing}
                              onClick={handlePublishConfluence}
                            >
                              {publishing ? 'Publishing...' : 'Publish Release Report'}
                            </Button>
                          </Inline>
                        ) : (
                          <Text>No Confluence spaces detected yet on this site.</Text>
                        )}
                      </Stack>
                    </Box>

                    <SectionMessage appearance="information" title="Rovo Agent & Atlassian MCP Enabled">
                      <Text>
                        ShipSense registers the "ShipSense Release Guardian" Rovo Agent plus MCP tools (evaluate-issue-readiness, audit-project-readiness) so teams and external AI clients can query live release readiness.
                      </Text>
                    </SectionMessage>
                  </Stack>
                </Box>
              </TabPanel>
            </Tabs>
          </>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <GlobalPageApp />
  </React.StrictMode>
);
