// X account. Set NEXT_PUBLIC_X_HANDLE (e.g. "Quantware") in Vercel to point the nav/footer at it.
const handle = (process.env.NEXT_PUBLIC_X_HANDLE || "TryQuantWare").replace(/^@/, "");
export const X_URL = `https://x.com/${handle}`;
export const X_HANDLE = `@${handle}`;
