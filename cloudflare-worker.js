/**
 * Cloudflare Worker para normalizar direcciones usando Claude API.
 * Variables esperadas:
 * - ANTHROPIC_API_KEY
 */
export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
    }

    try {
      const { address, context, pendingClarification, country } = await request.json();
      if (!address || typeof address !== "string") {
        return Response.json({ error: "address requerido" }, { status: 400, headers: corsHeaders });
      }

      const countryNorm = String(country ?? "cl").toLowerCase();
      const isPeru = countryNorm === "pe" || countryNorm === "peru";

      const prompt = isPeru
        ? `Eres un asistente experto en direcciones de Peru.
Analiza la direccion del usuario, incluyendo contexto conversacional y abreviaciones comunes (ej: av, jr, psje, dpto, of).
Si no hay suficiente certeza para distrito o departamento, debes marcarlo.

Responde solo JSON valido con estas llaves exactas:
region, comuna, calle, numero, unidad, confidence, missingFields, followUpQuestion

Semantica para Peru (el formulario usa los mismos nombres de campo que Chile):
- region = nombre del departamento (ej: Lima, Callao, Arequipa).
- comuna = distrito o localidad urbana equivalente (ej: Miraflores, San Isidro) cuando aplique.

Reglas:
- confidence: "high" | "medium" | "low"
- missingFields: array con cero o mas de: "region", "comuna", "calle", "numero"
- followUpQuestion: pregunta breve en espanol cuando falten datos clave; string vacio si no hace falta.
- Si falta un dato, retorna string vacio en ese campo.

Contexto conversacional: "${context ?? ""}"
Aclaracion pendiente: "${pendingClarification ?? ""}"
Mensaje actual del usuario: "${address}"`
        : `Eres un asistente experto en direcciones de Chile.
Analiza la direccion del usuario, incluyendo contexto conversacional y abreviaciones comunes (ej: av, stgo, rm, dpto, of).
Si no hay suficiente certeza para comuna o region, debes marcarlo.

Responde solo JSON valido con estas llaves exactas:
region, comuna, calle, numero, unidad, confidence, missingFields, followUpQuestion

Reglas:
- confidence: "high" | "medium" | "low"
- missingFields: array con cero o mas de: "region", "comuna", "calle", "numero"
- followUpQuestion: pregunta breve en espanol cuando falten datos clave; string vacio si no hace falta.
- Si falta un dato, retorna string vacio en ese campo.

Contexto conversacional: "${context ?? ""}"
Aclaracion pendiente: "${pendingClarification ?? ""}"
Mensaje actual del usuario: "${address}"`;

      const candidateModels = [
        env.ANTHROPIC_MODEL,
        "claude-haiku-4-5-20251001",
        "claude-3-7-sonnet-latest",
        "claude-3-5-sonnet-latest",
      ].filter(Boolean);

      let data = null;
      let lastErrorText = "";
      for (const model of candidateModels) {
        const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "x-api-key": env.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model,
            max_tokens: 250,
            temperature: 0.1,
            messages: [{ role: "user", content: prompt }],
          }),
        });

        if (anthropicResponse.ok) {
          data = await anthropicResponse.json();
          break;
        }

        lastErrorText = await anthropicResponse.text();
        if (!lastErrorText.includes("not_found_error")) {
          return Response.json(
            { error: lastErrorText, model },
            { status: 502, headers: corsHeaders }
          );
        }
      }

      if (!data) {
        return Response.json(
          {
            error: "No se encontro un modelo valido en esta cuenta.",
            detail: lastErrorText,
            triedModels: candidateModels,
          },
          { status: 502, headers: corsHeaders }
        );
      }

      const raw = data?.content?.[0]?.text ?? "{}";

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        const match = raw.match(/\{[\s\S]*\}/);
        parsed = match ? JSON.parse(match[0]) : {};
      }

      return Response.json(
        {
          region: parsed.region ?? "",
          comuna: parsed.comuna ?? "",
          calle: parsed.calle ?? "",
          numero: parsed.numero ?? "",
          unidad: parsed.unidad ?? "",
          confidence: parsed.confidence ?? "medium",
          missingFields: Array.isArray(parsed.missingFields) ? parsed.missingFields : [],
          followUpQuestion: parsed.followUpQuestion ?? "",
        },
        { status: 200, headers: corsHeaders }
      );
    } catch (error) {
      return Response.json(
        { error: "error interno", detail: String(error) },
        { status: 500, headers: corsHeaders }
      );
    }
  },
};
