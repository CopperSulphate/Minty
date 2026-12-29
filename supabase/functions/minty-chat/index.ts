import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@^2/cors';

const GEMINI_MODEL = 'gemini-2.5-flash';

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json'
    }
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  // Verify the caller is a real signed-in Supabase user (not just an API key)
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing Authorization bearer token' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publishableKey =
    Deno.env.get('SUPABASE_ANON_KEY') ??
    (() => {
      try {
        const parsed = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
        return parsed.default as string | undefined;
      } catch {
        return undefined;
      }
    })();

  if (!supabaseUrl || !publishableKey) {
    return jsonResponse({ error: 'Supabase environment not configured' }, 500);
  }

  const supabase = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authHeader } }
  });

  const jwt = authHeader.replace(/^Bearer\s+/i, '');
  const { data: userData, error: userErr } = await supabase.auth.getUser(jwt);
  if (userErr || !userData?.user) {
    return jsonResponse({ error: 'Invalid or expired session' }, 401);
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiApiKey) {
    return jsonResponse({ error: 'GEMINI_API_KEY secret is not configured on Supabase' }, 503);
  }

  let body: {
    systemInstruction?: unknown;
    contents?: unknown;
    webSearch?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (!Array.isArray(body.contents) || body.contents.length === 0) {
    return jsonResponse({ error: 'Request contents array is required' }, 400);
  }

  const geminiPayload: Record<string, unknown> = {
    contents: body.contents.slice(-12)
  };
  if (body.systemInstruction) {
    geminiPayload.systemInstruction = body.systemInstruction;
  }
  if (body.webSearch) {
    geminiPayload.tools = [{ google_search: {} }];
  }

  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiPayload)
    }
  );

  if (!upstream.ok) {
    return jsonResponse({ error: `Gemini upstream returned ${upstream.status}` }, 502);
  }

  const data = await upstream.json();
  return jsonResponse(data, 200);
});
