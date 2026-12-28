/** Flashpoints and branches sleep until an admin sets this on the server. While it is off, nothing shows them and nothing can make one. */
export const branchesAwake = () => process.env.FEATURE_TIMELINE_BRANCHES === "true";
