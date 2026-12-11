require("dotenv").config();

const express = require("express");
const app = express();

const PORT = Number(process.env.PORT) || 10000;
const API_KEY = process.env.FORTNITE_API_KEY;
const CACHE_SECONDS = Math.max(0, Number(process.env.CACHE_SECONDS) || 90);
const API_BASE = "https://prod.api-fortnite.com";
const cache = new Map();

app.disable("x-powered-by");

function flattenStats(value, output = {}) {
  if (!value || typeof value !== "object") return output;

  if (Array.isArray(value)) {
    for (const item of value) flattenStats(item, output);
    return output;
  }

  for (const [key, item] of Object.entries(value)) {
    if (item && typeof item === "object") {
      flattenStats(item, output);
    } else if (item !== null && item !== undefined) {
      output[key.toLowerCase()] = item;
    }
  }
  return output;
}

function findNumber(flat, aliases) {
  for (const alias of aliases) {
    const key = alias.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(flat, key)) {
      const value = Number(flat[key]);
      if (Number.isFinite(value)) return value;
    }
  }

  // Algumas respostas podem prefixar a chave com o modo, por exemplo br_wins.
  for (const alias of aliases) {
    const suffix = alias.toLowerCase();
    const match = Object.entries(flat).find(([key]) => key.endsWith(`_${suffix}`));
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) return value;
    }
  }
  return null;
}

function formatInteger(value) {
  return value === null ? "N/D" : Math.round(value).toLocaleString("pt-BR");
}

function formatDecimal(value) {
  return value === null ? "N/D" : value.toFixed(2).replace(".", ",");
}

async function apiGet(path) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "x-api-key": API_KEY,
      "Accept": "application/json"
    },
    signal: AbortSignal.timeout(15000)
  });

  const bodyText = await response.text();
  let body;
  try {
    body = bodyText ? JSON.parse(bodyText) : {};
  } catch {
    body = { message: bodyText };
  }

  if (!response.ok) {
    const error = new Error(
      body?.message || body?.error || `A API Fortnite respondeu HTTP ${response.status}`
    );
    error.status = response.status;
    throw error;
  }
  return body;
}

function makeChatMessage(displayName, statsPayload) {
  const flat = flattenStats(statsPayload);

  const wins = findNumber(flat, [
    "br_wins", "br_wins_total", "wins", "totalwins", "victories"
  ]);
  const kills = findNumber(flat, [
    "br_kills", "br_kills_total", "kills", "totalkills", "eliminations"
  ]);
  const matches = findNumber(flat, [
    "br_matchesplayed", "br_matches_played", "matchesplayed",
    "matches_played", "matches", "totalmatches"
  ]);
  const deaths = findNumber(flat, [
    "br_deaths", "br_deaths_total", "deaths", "totaldeaths"
  ]);
  const apiKd = findNumber(flat, [
    "br_kd", "kd", "kdr", "killdeathratio"
  ]);
  const minutes = findNumber(flat, [
    "br_minutesplayed", "br_minutes_played", "minutesplayed",
    "minutes_played", "totalminutesplayed"
  ]);

  const kd = apiKd !== null
    ? apiKd
    : (kills !== null && deaths !== null && deaths > 0 ? kills / deaths : null);

  const winRate = wins !== null && matches !== null && matches > 0
    ? (wins / matches) * 100
    : null;

  const hours = minutes !== null ? Math.floor(minutes / 60) : null;

  return [
    `FORTNITE ${displayName}`,
    `Vitorias: ${formatInteger(wins)}`,
    `Kills: ${formatInteger(kills)}`,
    `K/D: ${formatDecimal(kd)}`,
    `Partidas: ${formatInteger(matches)}`,
    `Horas: ${formatInteger(hours)}`,
    `Win rate: ${winRate === null ? "N/D" : `${winRate.toFixed(1).replace(".", ",")}%`}`
  ].join(" | ");
}

app.get("/", (_req, res) => {
  res.type("text/plain").send("Fortnite Player Stats online.");
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/fortnite/player", async (req, res) => {
  const nickname = String(req.query.name || "").trim();

  if (!nickname || nickname.length > 64 || /[\\r\\n]/.test(nickname)) {
    return res.status(400).type("text/plain").send("Use: !player NICK");
  }

  if (!API_KEY) {
    return res.status(503).type("text/plain").send("API Fortnite nao configurada.");
  }

  const cacheKey = nickname.toLocaleLowerCase("pt-BR");
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < CACHE_SECONDS * 1000) {
    return res.type("text/plain").send(cached.message);
  }

  try {
    // Etapa 1: resolve o nome Epic para o ID da conta.
    const account = await apiGet(
      `/api/v1/account/displayName/${encodeURIComponent(nickname)}`
    );

    const accountId = account?.id || account?.accountId || account?.data?.id;
    if (!accountId) {
      return res.status(404).type("text/plain").send(`Jogador ${nickname} nao encontrado.`);
    }

    // Etapa 2: consulta as estatisticas agregadas disponíveis para a conta.
    const stats = await apiGet(`/api/v2/stats/${encodeURIComponent(accountId)}`);
    
    console.log("JSON STATS FORTNITE:");
    console.log(JSON.stringify(stats, null, 2));
    
    const message = makeChatMessage(nickname, stats);

    cache.set(cacheKey, { message, createdAt: Date.now() });
    return res.type("text/plain").send(message);
  } catch (error) {
    console.error("Falha na consulta Fortnite:", error.message);

    if (error.status === 404) {
      return res.status(404).type("text/plain").send(`Jogador ${nickname} nao encontrado ou sem dados publicos.`);
    }
    if (error.status === 401 || error.status === 403) {
      return res.status(502).type("text/plain").send("A API recusou a chave ou o plano nao permite esta consulta.");
    }
    if (error.status === 429) {
      return res.status(429).type("text/plain").send("Limite da API atingido. Tente novamente mais tarde.");
    }
    return res.status(502).type("text/plain").send("Erro ao consultar Fortnite. Tente novamente.");
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Fortnite Player Stats ouvindo na porta ${PORT}`);
});
