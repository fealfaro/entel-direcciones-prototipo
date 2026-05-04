const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

addEventListener("fetch", (event) => {
  event.respondWith(Promise.resolve(handleRequest(event.request)));
});

async function handleRequest(request) {
  try {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== "POST") {
      return json({ error: "Method Not Allowed" }, 405);
    }

    const { address } = await request.json();
    if (!address || typeof address !== "string") {
      return json({ error: "address requerido" }, 400);
    }

    return json({
      region: "",
      comuna: "",
      calle: "",
      numero: "",
      unidad: "",
    });
  } catch (err) {
    return json({ error: "error interno", detail: String(err) }, 500);
  }
}