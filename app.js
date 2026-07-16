const form = document.getElementById("addressForm");
const addressInput = document.getElementById("addressInput");
const chatBox = document.getElementById("chatBox");
const apiUrlField = document.getElementById("apiUrlField");
const clearChatBtn = document.getElementById("clearChatBtn");
const confidenceLabel = document.getElementById("confidenceLabel");
const confidenceFill = document.getElementById("confidenceFill");
const confidenceMeta = document.getElementById("confidenceMeta");
const confidenceThresholdField = document.getElementById("confidenceThresholdField");
const countrySelect = document.getElementById("countrySelect");
const countryHint = document.getElementById("countryHint");
const appShell = document.querySelector(".app-shell");
const mobileTabs = document.querySelectorAll(".mobile-tab");
const resultTabBadge = document.getElementById("resultTabBadge");
const viewResultsCta = document.getElementById("viewResultsCta");
const backToChatBtn = document.getElementById("backToChatBtn");
const DEFAULT_API_URL = "https://app.pipe.cl/api/parse";
const MOBILE_BREAKPOINT = 1024;

const fieldMap = {
  region: document.getElementById("regionField"),
  comuna: document.getElementById("comunaField"),
  calle: document.getElementById("calleField"),
  numero: document.getElementById("numeroField"),
  unidad: document.getElementById("unidadField"),
};

const REGION_MAP = {
  rm: "Region Metropolitana",
  metropolitana: "Region Metropolitana",
  santiago: "Region Metropolitana",
  tarapaca: "Region de Tarapaca",
  arica: "Region de Arica y Parinacota",
  parinacota: "Region de Arica y Parinacota",
  antofagasta: "Region de Antofagasta",
  atacama: "Region de Atacama",
  coquimbo: "Region de Coquimbo",
  valparaiso: "Region de Valparaiso",
  nuble: "Region de Nuble",
  maule: "Region del Maule",
  biobio: "Region del Biobio",
  rios: "Region de Los Rios",
  losrios: "Region de Los Rios",
  lagos: "Region de Los Lagos",
  loslagos: "Region de Los Lagos",
  aysen: "Region de Aysen",
  magallanes: "Region de Magallanes y de la Antartica Chilena",
  antartica: "Region de Magallanes y de la Antartica Chilena",
  libertador: "Region de O Higgins",
  bernardo: "Region de O Higgins",
  "o higgins": "Region de O Higgins",
  ohiggins: "Region de O Higgins",
  araucania: "Region de La Araucania",
};

/** Tokens comunes -> departamento (campo region en el formulario). */
const PERU_DEP_MAP = {
  lima: "Lima",
  callao: "Callao",
  arequipa: "Arequipa",
  cusco: "Cusco",
  cuzco: "Cusco",
  trujillo: "La Libertad",
  libertad: "La Libertad",
  chiclayo: "Lambayeque",
  piura: "Piura",
  ica: "Ica",
  tacna: "Tacna",
  huancayo: "Junin",
  cajamarca: "Cajamarca",
  puno: "Puno",
  ayacucho: "Ayacucho",
  "san isidro": "Lima",
  miraflores: "Lima",
  barranco: "Lima",
  surco: "Lima",
  "jesus maria": "Lima",
  lince: "Lima",
  breña: "Lima",
};

const ABBREVIATION_PATTERNS = [
  [/\bav\.\b/gi, "avenida"],
  [/\bstgo\b/gi, "santiago"],
  [/\brm\b/gi, "region metropolitana"],
  [/\bdpto\b/gi, "depto"],
  [/\bof\.\b/gi, "oficina"],
];

const conversationMemory = [];
let pendingClarification = null;
let clarificationAttempts = 0;
let detectedWeather = "";
let hasGreeted = false;
let lastResult = {
  region: "",
  comuna: "",
  calle: "",
  numero: "",
  unidad: "",
  confidence: "low",
  missingFields: [],
};

apiUrlField.value = localStorage.getItem("entel_api_url") ?? DEFAULT_API_URL;
confidenceThresholdField.value =
  localStorage.getItem("entel_confidence_threshold") ?? "65";
countrySelect.value = localStorage.getItem("entel_country") ?? "cl";
updateCountryHint();
initMobileTabs();

apiUrlField.addEventListener("change", () => {
  localStorage.setItem("entel_api_url", apiUrlField.value.trim());
});
confidenceThresholdField.addEventListener("change", () => {
  const value = Number(confidenceThresholdField.value);
  const safe = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 65;
  confidenceThresholdField.value = String(safe);
  localStorage.setItem("entel_confidence_threshold", String(safe));
});

function updateCountryHint() {
  if (!countryHint) return;
  countryHint.textContent =
    countrySelect.value === "pe"
      ? "Peru: Region = departamento, Comuna = distrito o localidad urbana."
      : "Chile: Region y comuna oficiales.";
}

countrySelect.addEventListener("change", () => {
  localStorage.setItem("entel_country", countrySelect.value);
  updateCountryHint();
});

function isMobileViewport() {
  return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`).matches;
}

function setMobileTab(tabName, { clearBadge = false } = {}) {
  if (!appShell) return;
  appShell.dataset.mobileTab = tabName;

  mobileTabs.forEach((tab) => {
    const isActive = tab.dataset.tab === tabName;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  if (clearBadge || tabName === "result") {
    hideResultBadge();
  }

  if (tabName === "customer" && isMobileViewport()) {
    requestAnimationFrame(() => {
      chatBox.scrollTop = chatBox.scrollHeight;
    });
  }
}

function showResultBadge() {
  if (!resultTabBadge) return;
  resultTabBadge.hidden = false;
  if (viewResultsCta) viewResultsCta.hidden = false;
}

function hideResultBadge() {
  if (resultTabBadge) resultTabBadge.hidden = true;
  if (viewResultsCta) viewResultsCta.hidden = true;
}

function notifyResultsReady(parsed) {
  if (!isMobileViewport()) return;
  const hasAnyField =
    Boolean(parsed.region) ||
    Boolean(parsed.comuna) ||
    Boolean(parsed.calle) ||
    Boolean(parsed.numero) ||
    Boolean(parsed.unidad);
  if (!hasAnyField) return;

  const completeEnough =
    Boolean(parsed.calle) &&
    Boolean(parsed.numero) &&
    !parsed.missingFields?.length;

  showResultBadge();
  if (completeEnough) {
    setMobileTab("result", { clearBadge: true });
  }
}

function initMobileTabs() {
  mobileTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      setMobileTab(tab.dataset.tab || "customer", {
        clearBadge: tab.dataset.tab === "result",
      });
    });
  });

  viewResultsCta?.addEventListener("click", () => {
    setMobileTab("result", { clearBadge: true });
  });

  backToChatBtn?.addEventListener("click", () => {
    setMobileTab("customer");
  });

  window.addEventListener("resize", () => {
    if (!isMobileViewport() && appShell) {
      appShell.dataset.mobileTab = "customer";
      mobileTabs.forEach((tab) => {
        const isCustomer = tab.dataset.tab === "customer";
        tab.classList.toggle("is-active", isCustomer);
        tab.setAttribute("aria-selected", String(isCustomer));
      });
      hideResultBadge();
    }
  });
}

function addBubble(text, role = "assistant") {
  const bubble = document.createElement("div");
  bubble.className = `bubble ${role}`;
  bubble.textContent = text;
  chatBox.appendChild(bubble);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function getTimeMoment() {
  const hour = new Date().getHours();
  if (hour < 12) return "manana";
  if (hour < 19) return "tarde";
  return "noche";
}

function detectWeatherCue(text) {
  const normalized = normalizeText(text);
  if (normalized.includes("lluv")) return "lluvia";
  if (normalized.includes("sol")) return "sol";
  return "";
}

function personaPrefix() {
  const moment = getTimeMoment();
  const weather = detectedWeather ? ` y con ${detectedWeather}` : "";
  if (!hasGreeted) {
    hasGreeted = true;
    return `Soy Entelin. Buenas ${moment}${weather}. `;
  }
  return "";
}

function entelinMessage(baseText) {
  return `${personaPrefix()}${baseText}`;
}

function confidenceToScore(confidence) {
  if (typeof confidence === "number") return Math.min(100, Math.max(0, confidence));
  const normalized = String(confidence || "").toLowerCase();
  if (normalized === "high") return 88;
  if (normalized === "medium") return 64;
  if (normalized === "low") return 35;
  return 50;
}

function scoreToLevel(score) {
  if (score >= 80) return "Alta";
  if (score >= 55) return "Media";
  return "Baja";
}

function updateConfidenceUI(parsed) {
  const score = confidenceToScore(parsed.confidence);
  const level = scoreToLevel(score);
  const threshold = Number(confidenceThresholdField.value || 65);
  const missing = parsed.missingFields?.length
    ? `Faltan: ${parsed.missingFields.join(", ")}.`
    : "Sin campos faltantes.";

  confidenceLabel.textContent = `${level} (${score}%)`;
  confidenceFill.style.width = `${score}%`;
  confidenceFill.style.background =
    score >= 80
      ? "linear-gradient(90deg, #16c47f, #46e6a9)"
      : score >= 55
        ? "linear-gradient(90deg, #ffbf3c, #ffd36f)"
        : "linear-gradient(90deg, #ff5f6d, #ff8b95)";
  confidenceMeta.textContent =
    score < threshold
      ? `Bajo el umbral (${threshold}%). ${missing}`
      : `Sobre el umbral (${threshold}%). ${missing}`;
}

function setFields(result) {
  fieldMap.region.value = result.region || "";
  fieldMap.comuna.value = result.comuna || "";
  fieldMap.calle.value = result.calle || "";
  fieldMap.numero.value = result.numero || "";
  fieldMap.unidad.value = result.unidad || "";
}

function mergeResults(base, incoming) {
  return {
    ...base,
    ...incoming,
    region: incoming.region || base.region || "",
    comuna: incoming.comuna || base.comuna || "",
    calle: incoming.calle || base.calle || "",
    numero: incoming.numero || base.numero || "",
    unidad: incoming.unidad || base.unidad || "",
  };
}

function normalizeText(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function expandAbbreviations(text) {
  let expanded = text;
  for (const [pattern, replacement] of ABBREVIATION_PATTERNS) {
    expanded = expanded.replace(pattern, replacement);
  }
  return expanded;
}

function fallbackParse(address, context = "", country = "cl") {
  const raw = expandAbbreviations(address.trim());
  const rawWithContext = `${context} ${raw}`.trim();
  const normalized = normalizeText(raw);
  const chunks = raw.split(",").map((item) => item.trim()).filter(Boolean);
  const streetChunk = chunks[0] || raw;

  const numberMatch = streetChunk.match(/\b(\d{1,6}[a-zA-Z]?)\b/);
  const number = numberMatch ? numberMatch[1] : "";

  let calle = streetChunk;
  if (number) {
    calle = streetChunk.replace(number, "").replace(/\s{2,}/g, " ").trim();
  }

  const unitMatch = raw.match(
    /\b(depto|departamento|oficina|of|casa|dpto|dpto\.|int\.|interior)\s*([a-zA-Z0-9-]+)/i
  );
  const unidad = unitMatch ? `${unitMatch[1]} ${unitMatch[2]}` : "";

  if (country === "pe") {
    const regionTokenPe = Object.keys(PERU_DEP_MAP).find((r) =>
      normalizeText(rawWithContext).includes(r)
    );
    const region = regionTokenPe
      ? PERU_DEP_MAP[regionTokenPe]
      : chunks.length > 2
        ? chunks[chunks.length - 1]
        : "";

    let comuna = chunks.length > 1 ? chunks[chunks.length - 2] : "";
    if (!comuna && chunks.length === 1 && !numberMatch) {
      const tokenCount = raw.split(/\s+/).filter(Boolean).length;
      if (tokenCount <= 3) comuna = raw;
    }

    const confidence = calle && number ? "high" : calle ? "medium" : "low";
    const missingFields = [];
    if (!comuna) missingFields.push("comuna");
    if (!region) missingFields.push("region");

    return {
      region,
      comuna,
      calle,
      numero: number,
      unidad,
      confidence,
      missingFields,
    };
  }

  const regionToken = Object.keys(REGION_MAP).find((r) =>
    normalizeText(rawWithContext).includes(r)
  );
  const region = regionToken
    ? REGION_MAP[regionToken]
    : chunks.length > 2
      ? chunks[chunks.length - 1]
      : "";

  let comuna = chunks.length > 1 ? chunks[chunks.length - 2] : "";
  if (!comuna && chunks.length === 1 && !numberMatch) {
    const tokenCount = raw.split(/\s+/).filter(Boolean).length;
    if (tokenCount <= 3) comuna = raw;
  }

  const looksLikeOnlyRegion = Object.keys(REGION_MAP).some((key) =>
    normalizeText(raw).includes(key)
  );
  if (looksLikeOnlyRegion && !number && !calle.includes(" ")) {
    calle = "";
  }
  const confidence = calle && number ? "high" : calle ? "medium" : "low";
  const missingFields = [];
  if (!comuna) missingFields.push("comuna");
  if (!region) missingFields.push("region");

  return {
    region,
    comuna,
    calle,
    numero: number,
    unidad,
    confidence,
    missingFields,
  };
}

function getRecentContext() {
  return conversationMemory.slice(-4).join(" | ");
}

async function parseWithApi(address, endpoint) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      address,
      context: getRecentContext(),
      pendingClarification,
      country: countrySelect.value,
    }),
  });
  if (!response.ok) {
    throw new Error("No se pudo procesar con IA");
  }
  return response.json();
}

function buildFollowUpMessage(parsed) {
  if (clarificationAttempts >= 2) return "";
  if (parsed.followUpQuestion) return entelinMessage(parsed.followUpQuestion);
  if (parsed.missingFields?.includes("comuna") && parsed.missingFields?.includes("region")) {
    return entelinMessage("No estoy 100% seguro. Puedes indicar comuna y region para normalizar mejor?");
  }
  if (parsed.missingFields?.includes("comuna")) {
    return entelinMessage("Me falta la comuna para dejar la direccion completa. Cual comuna es?");
  }
  if (parsed.missingFields?.includes("region")) {
    return entelinMessage("Perfecto. Solo me falta la region. Cual corresponde?");
  }
  return "";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const address = addressInput.value.trim();
  if (!address) return;

  addBubble(address, "user");
  const weatherCue = detectWeatherCue(address);
  if (weatherCue) detectedWeather = weatherCue;
  conversationMemory.push(`Usuario: ${address}`);
  addressInput.value = "";

  const endpoint = apiUrlField.value.trim();
  const country = countrySelect.value;
  try {
    const parsedRaw = endpoint
      ? await parseWithApi(address, endpoint)
      : fallbackParse(address, getRecentContext(), country);
    const parsed = mergeResults(lastResult, parsedRaw);
    parsed.missingFields = [];
    if (!parsed.comuna) parsed.missingFields.push("comuna");
    if (!parsed.region) parsed.missingFields.push("region");
    setFields(parsed);
    updateConfidenceUI(parsed);
    lastResult = parsed;

    const followUp = buildFollowUpMessage(parsed);
    if (followUp) {
      pendingClarification = followUp;
      clarificationAttempts += 1;
      addBubble(followUp);
      conversationMemory.push(`Asistente: ${followUp}`);
      notifyResultsReady(parsed);
      return;
    }
    pendingClarification = null;
    clarificationAttempts = 0;
    const doneMessage =
      parsed.confidence === "low"
        ? entelinMessage(
            "Tome una mejor aproximacion, pero puede requerir un dato adicional para mayor precision."
          )
        : entelinMessage("Listo. Ya separe tu direccion en campos estructurados.");
    addBubble(doneMessage);
    conversationMemory.push(`Asistente: ${doneMessage}`);
    notifyResultsReady(parsed);
  } catch (error) {
    const parsedRaw = fallbackParse(address, getRecentContext(), country);
    const parsed = mergeResults(lastResult, parsedRaw);
    parsed.missingFields = [];
    if (!parsed.comuna) parsed.missingFields.push("comuna");
    if (!parsed.region) parsed.missingFields.push("region");
    setFields(parsed);
    updateConfidenceUI(parsed);
    lastResult = parsed;
    const followUp = buildFollowUpMessage(parsed);
    const fallbackMessage =
      followUp || entelinMessage("Use parser local porque la API IA no respondio.");
    if (followUp) {
      pendingClarification = followUp;
      clarificationAttempts += 1;
    } else {
      clarificationAttempts = 0;
      pendingClarification = null;
    }
    addBubble(fallbackMessage);
    conversationMemory.push(`Asistente: ${fallbackMessage}`);
    notifyResultsReady(parsed);
  }
});

clearChatBtn?.addEventListener("click", () => {
  conversationMemory.length = 0;
  pendingClarification = null;
  clarificationAttempts = 0;
  detectedWeather = "";
  hasGreeted = false;
  lastResult = {
    region: "",
    comuna: "",
    calle: "",
    numero: "",
    unidad: "",
    confidence: "low",
    missingFields: [],
  };
  chatBox.innerHTML = `<div class="bubble assistant">Hola, soy Entelin. Te ayudo con direcciones para completar el formulario de Entel.</div>`;
  setFields(lastResult);
  confidenceLabel.textContent = "-";
  confidenceFill.style.width = "0%";
  confidenceMeta.textContent = "Sin analisis todavia.";
  hideResultBadge();
  setMobileTab("customer");
  addressInput?.focus({ preventScroll: true });
});
