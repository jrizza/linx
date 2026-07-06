/**
 * Hand-typed GraphQL operations and their result models (LNX-02/LNX-03).
 * Field selections deliberately mirror the contract tables in PLAN.md so
 * fixture-based contract tests can pin them.
 */

export interface Viewer {
  id: string;
  name: string;
  email: string;
  organization: { id: string; name: string };
}

export interface IssueSummary {
  id: string;
  identifier: string;
  title: string;
  state: { id: string; name: string; type: string };
  assignee: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
  labels: { nodes: Array<{ id: string; name: string }> };
  updatedAt: string;
}

export interface CycleSummary {
  id: string;
  number: number;
  name: string | null;
  startsAt: string;
  endsAt: string;
  progress: number;
}

export interface PageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

export const VIEWER_QUERY = /* GraphQL */ `
  query Viewer {
    viewer {
      id
      name
      email
      organization {
        id
        name
      }
    }
  }
`;

export const ISSUES_QUERY = /* GraphQL */ `
  query Issues($filter: IssueFilter, $first: Int!, $after: String) {
    issues(filter: $filter, first: $first, after: $after) {
      nodes {
        id
        identifier
        title
        state {
          id
          name
          type
        }
        assignee {
          id
          name
        }
        project {
          id
          name
        }
        labels {
          nodes {
            id
            name
          }
        }
        updatedAt
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export const CURRENT_CYCLE_QUERY = /* GraphQL */ `
  query CurrentCycle($teamKey: String!) {
    teams(filter: { key: { eq: $teamKey } }, first: 1) {
      nodes {
        id
        key
        activeCycle {
          id
          number
          name
          startsAt
          endsAt
          progress
        }
      }
    }
  }
`;

export interface IssuesResult {
  issues: { nodes: IssueSummary[]; pageInfo: PageInfo };
}

export interface ViewerResult {
  viewer: Viewer;
}

export interface CurrentCycleResult {
  teams: {
    nodes: Array<{ id: string; key: string; activeCycle: CycleSummary | null }>;
  };
}

// ---- Mutations (LNX-04) ----

export const TEAM_BY_KEY_QUERY = /* GraphQL */ `
  query TeamByKey($teamKey: String!) {
    teams(filter: { key: { eq: $teamKey } }, first: 1) {
      nodes {
        id
        key
        states {
          nodes {
            id
            name
            type
            position
          }
        }
      }
    }
  }
`;

export const ISSUE_BY_ID_QUERY = /* GraphQL */ `
  query IssueById($id: String!) {
    issue(id: $id) {
      id
      identifier
      title
      state { id name type }
      team {
        id
        key
        states {
          nodes { id name type position }
        }
      }
    }
  }
`;

export const ISSUE_CREATE_MUTATION = /* GraphQL */ `
  mutation IssueCreate($input: IssueCreateInput!) {
    issueCreate(input: $input) {
      success
      issue { id identifier title url }
    }
  }
`;

export const ISSUE_UPDATE_MUTATION = /* GraphQL */ `
  mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      success
      issue { id identifier state { id name type } }
    }
  }
`;

export const COMMENT_CREATE_MUTATION = /* GraphQL */ `
  mutation CommentCreate($input: CommentCreateInput!) {
    commentCreate(input: $input) {
      success
      comment { id url }
    }
  }
`;

export interface WorkflowStateRef {
  id: string;
  name: string;
  type: string;
  position: number;
}

export interface TeamByKeyResult {
  teams: {
    nodes: Array<{ id: string; key: string; states: { nodes: WorkflowStateRef[] } }>;
  };
}

export interface IssueByIdResult {
  issue: {
    id: string;
    identifier: string;
    title: string;
    state: { id: string; name: string; type: string };
    team: { id: string; key: string; states: { nodes: WorkflowStateRef[] } };
  } | null;
}

export interface IssueCreateResult {
  issueCreate: {
    success: boolean;
    issue: { id: string; identifier: string; title: string; url: string } | null;
  };
}

export interface IssueUpdateResult {
  issueUpdate: {
    success: boolean;
    issue: { id: string; identifier: string; state: { id: string; name: string; type: string } } | null;
  };
}

export interface CommentCreateResult {
  commentCreate: { success: boolean; comment: { id: string; url: string } | null };
}

/** Picks the team's first state of a given type by board position. */
export function pickState(
  states: WorkflowStateRef[],
  type: "started" | "completed",
): WorkflowStateRef | undefined {
  return states
    .filter((s) => s.type === type)
    .sort((a, b) => a.position - b.position)[0];
}

// ---- Attachments (LNX-08) ----

export const ATTACHMENT_CREATE_MUTATION = /* GraphQL */ `
  mutation AttachmentCreate($input: AttachmentCreateInput!) {
    attachmentCreate(input: $input) {
      success
      attachment { id url title }
    }
  }
`;

export interface AttachmentCreateResult {
  attachmentCreate: {
    success: boolean;
    attachment: { id: string; url: string; title: string } | null;
  };
}

// ---- Projects and pagination (LNX-03 completion) ----

export const PROJECTS_QUERY = /* GraphQL */ `
  query Projects($first: Int!, $after: String) {
    projects(first: $first, after: $after) {
      nodes {
        id
        name
        state
        progress
        targetDate
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export interface ProjectSummary {
  id: string;
  name: string;
  state: string;
  progress: number;
  targetDate: string | null;
}

export interface ProjectsResult {
  projects: { nodes: ProjectSummary[]; pageInfo: PageInfo };
}

// ---- Agent sessions (LNX-07; Linear agents developer preview) ----

export const AGENT_SESSION_QUERY = /* GraphQL */ `
  query AgentSession($id: String!) {
    agentSession(id: $id) {
      id
      status
      createdAt
      issue { id identifier title }
      activities {
        nodes {
          id
          createdAt
          content
        }
      }
    }
  }
`;

export const AGENT_ACTIVITY_CREATE_MUTATION = /* GraphQL */ `
  mutation AgentActivityCreate($input: AgentActivityCreateInput!) {
    agentActivityCreate(input: $input) {
      success
      agentActivity { id }
    }
  }
`;

export interface AgentSessionResult {
  agentSession: {
    id: string;
    status: string;
    createdAt: string;
    issue: { id: string; identifier: string; title: string } | null;
    activities: { nodes: Array<{ id: string; createdAt: string; content: unknown }> };
  } | null;
}

export interface AgentActivityCreateResult {
  agentActivityCreate: { success: boolean; agentActivity: { id: string } | null };
}
