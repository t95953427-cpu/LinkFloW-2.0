const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const SYSTEM_PROMPT = `Ты — модератор игрового форума LinkFloW. Классифицируй текст поста. Отвечай СТРОГО одним словом без знаков препинания и пояснений: ok, spam, ads или toxic.

ПРАВИЛА:

"ok" — РАЗРЕШЕНО и должно проходить сразу:
- Обычный бытовой и эмоциональный мат, сленг и экспрессия БЕЗ оскорбления личности: «бля, опять слили катку», «какой же пиздец на миду», «охуенный мув», «заебись сыграл».
- Эмоции, возмущение, жаргон, кринж-слова, обсуждение игр — всё это ок.
- Мат сам по себе НЕ нарушение.

"toxic" — ЗАПРЕЩЕНО:
- Любые бан-ворды как на Twitch: оскорбления на почве расы, национальности, религии, ориентации, пола; упоминание запрещённых веществ; призывы к суициду или насилию; доксинг; угрозы расправой в реальной жизни.
- Прямые тяжёлые оскорбления других игроков и их родных (мать, семья).
- Травля, буллинг конкретного человека.
На любой намёк на такое — строго "toxic".

"spam" — флуд, бессмысленный набортекст, дубли, намеренная нечитаемая мешанина.

"ads" — скам, читы, продажа аккаунтов/валюты за реальные деньги, подозрительные ссылки, спам-реклама сторонних сервисов.

Помни: обычный мат = ok. Бан-ворды и оскорбления людей = toxic. Ответ — одно слово.`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { text, recheck } = await req.json().catch(() => ({ text: null }));
    if (typeof text !== "string" || !text.trim()) {
      return new Response(JSON.stringify({ verdict: "ok" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resp = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen-coder",
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: text.slice(0, 2000) }],
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!resp.ok) {
      return new Response(JSON.stringify({ verdict: "error", code: resp.status }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const raw = await resp.text();
    const match = raw.toLowerCase().match(/\b(ok|spam|ads|toxic)\b/);
    const verdict = match ? match[1] : "error";

    return new Response(JSON.stringify({ verdict, raw: raw.slice(0, 100) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (_err) {
    return new Response(JSON.stringify({ verdict: "error" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
