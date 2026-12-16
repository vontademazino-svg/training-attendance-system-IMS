// Entry point of the Edge Function "ims-assistant". All logic is in assistant.ts.
import { handle } from "./assistant.ts";

const env = {
    url: Deno.env.get("SUPABASE_URL") ?? "",
    anon: Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    geminiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
    model: Deno.env.get("GEMINI_MODEL") ?? undefined,
    // TCMS Portal (same public values as Fernando's portal-bridge)
    portalUrl: "https://yvrrfedbaugqfgrvnmar.supabase.co",
    portalKey: "sb_publishable_HkGBBomCCo6byp1XYgYKyw_9ARjTTuy",
    origins: [
        "https://vontademazino-svg.github.io",
        "https://fernandocossa-bot.github.io",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
};

Deno.serve((req) => handle(req, env));
