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
