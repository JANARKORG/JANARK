export const civicPostTypes = [
  { label: "Issue", path: "/issues/new", purpose: "Raise a civic concern that needs collective attention.", guidance: "Explain who is affected, what has changed and which improvement would help." },
  { label: "Report", path: "/reports/new", purpose: "Document a specific incident or problem.", guidance: "Describe what you observed, when it happened and what your evidence shows." },
  { label: "Petition", path: "/petitions/new", purpose: "Gather support for a specific request.", guidance: "Name the authority that can act. State the request and why it matters." },
  { label: "Vote", path: "/vote/new", purpose: "Ask for opinions in an informal Janark poll.", guidance: "Ask a neutral question and give distinct options. This is not an official election." },
  { label: "Discussion", path: "/feed/new", purpose: "Start a civic conversation.", guidance: "Give readers context and invite other perspectives with an open question." },
  { label: "Notice", path: "/notice/new", purpose: "Share useful information with your community.", guidance: "Identify the source and explain who needs to know, where and when." },
] as const;

export const postTypes = [
  ...civicPostTypes,
  { label: "Share", path: "/share/new" },
  { label: "Meme", path: "/memes/new" },
] as const;
