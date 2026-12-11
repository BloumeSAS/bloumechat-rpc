/** Fixed BloumeChat HTTP API (v3 RPC). NOT user-configurable — see CLAUDE.md rule 2. */
const API_BASE = "https://bloumechat.com/api/v3/rpc";
const TIMEOUT_MS = 6000;

export type SensitiveCategory = "EMAIL" | "BANKING" | "HEALTH" | "ADULT";

export interface RpcSessionInfo {
    user: { publicId: string; name: string; tag: string | null; image: string | null };
    keywordsVersion: string;
}

export type SessionResult =
    | { kind: "ok"; session: RpcSessionInfo }
    | { kind: "invalid" }
    | { kind: "unreachable" };

async function request(path: string, token: string, init: RequestInit = {}): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        return await fetch(`${API_BASE}${path}`, {
            ...init,
            signal: controller.signal,
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
        });
    } finally {
        clearTimeout(timer);
    }
}

/** Validates the RPC token over HTTP (instant, unlike a refused socket handshake) and returns who it belongs to. */
export async function fetchSession(token: string): Promise<SessionResult> {
    try {
        const res = await request("/session", token);
        if (res.status === 401) return { kind: "invalid" };
        if (!res.ok) return { kind: "unreachable" };
        return { kind: "ok", session: (await res.json()) as RpcSessionInfo };
    } catch {
        return { kind: "unreachable" };
    }
}

/** Server-side sensitivity check (keywords, then AI). Fails open: any error means "allowed". */
export async function isActivityAllowed(
    token: string,
    input: { name: string; details?: string; categories: SensitiveCategory[] }
): Promise<boolean> {
    try {
        const res = await request("/evaluate", token, { method: "POST", body: JSON.stringify(input) });
        if (!res.ok) return true;
        return ((await res.json()) as { allowed: boolean }).allowed;
    } catch {
        return true;
    }
}
