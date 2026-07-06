/**
 * Local work orchestration planner (LNX-05).
 *
 * Pure: given an issue, produces the deterministic branch name and the
 * agent context file. The command layer applies it (git branch + file
 * write) without mutating any unrelated issue fields.
 */

export interface WorkIssue {
  id: string;
  identifier: string;
  title: string;
  description?: string | null;
  state: { name: string; type: string };
  url?: string;
}

export interface WorkPlan {
  branch: string;
  contextRelPath: string;
  contextContent: string;
}

export function slugify(text: string, maxLen = 40): string {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > maxLen ? slug.slice(0, maxLen).replace(/-+$/, "") : slug;
}

export function planWork(issue: WorkIssue): WorkPlan {
  const identifier = issue.identifier.toLowerCase();
  const branch = `${identifier}-${slugify(issue.title)}`;
  const contextContent = [
    `# ${issue.identifier}: ${issue.title}`,
    "",
    `- state: ${issue.state.name} (${issue.state.type})`,
    ...(issue.url ? [`- url: ${issue.url}`] : []),
    `- branch: ${branch}`,
    "",
    "## Description",
    "",
    issue.description?.trim() || "(no description)",
    "",
  ].join("\n");
  return {
    branch,
    contextRelPath: `.linx/${issue.identifier}.md`,
    contextContent,
  };
}
