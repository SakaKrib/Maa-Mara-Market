// Cloudflare Turnstile ("humans only") helper.
// Inactive (resolves to "") when VITE_TURNSTILE_SITE_KEY is empty, so local
// development and builds without a key behave exactly as before.
const SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || "").trim();
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TIMEOUT_MS = 60000;

let scriptPromise = null;

export const turnstileEnabled = () => Boolean(SITE_KEY);

function loadScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile unavailable")));
      script.onerror = () => {
        scriptPromise = null; // allow a retry later
        reject(new Error("Could not load the security check"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

// A small "Quick security check" overlay. It stays hidden unless Cloudflare
// decides the visitor must interact (interaction-only appearance).
function createOverlay() {
  const overlay = document.createElement("div");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Quick security check");
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:100000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.45);padding:16px;";
  const card = document.createElement("div");
  card.style.cssText =
    "background:#fff;border-radius:16px;padding:20px 20px 16px;max-width:340px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.25);text-align:center;font-family:inherit;";
  const title = document.createElement("div");
  title.textContent = "Quick security check";
  title.style.cssText = "font-weight:700;font-size:16px;color:#111;margin-bottom:4px;";
  const hint = document.createElement("div");
  hint.textContent = "Please confirm you are human to continue.";
  hint.style.cssText = "font-size:13px;color:#666;margin-bottom:12px;";
  const holder = document.createElement("div");
  holder.style.cssText = "display:flex;justify-content:center;min-height:65px;";
  card.append(title, hint, holder);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  return { overlay, holder };
}

/**
 * Resolve a one-time Turnstile token bound to `action` (e.g. "signup").
 * Resolves "" when protection is off. Rejects if the check fails or times out.
 */
export async function getTurnstileToken(action, { visible = false } = {}) {
  if (!SITE_KEY) return "";
  const turnstile = await loadScript();
  const { overlay, holder } = createOverlay();
  // A check the server explicitly asked for is always shown, so people see what to do.
  if (visible) overlay.style.display = "flex";

  return new Promise((resolve, reject) => {
    let widgetId = null;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        if (widgetId !== null) turnstile.remove(widgetId);
      } catch { /* widget already gone */ }
      overlay.remove();
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error("Security check timed out")), TIMEOUT_MS);

    try {
      widgetId = turnstile.render(holder, {
        sitekey: SITE_KEY,
        action,
        appearance: visible ? "always" : "interaction-only",
        retry: "auto",
        callback: (token) => finish(resolve, token),
        "error-callback": () => finish(reject, new Error("Security check failed")),
        "timeout-callback": () => finish(reject, new Error("Security check expired")),
        "before-interactive-callback": () => { overlay.style.display = "flex"; },
        "after-interactive-callback": () => { overlay.style.display = "none"; },
      });
    } catch (error) {
      finish(reject, error);
    }
  });
}
