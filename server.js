const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const rooms = new Map();
const publicDir = path.resolve(__dirname, "public");
const BOARD_TILES = [
  "Départ", "Job Café", "Bonus +200", "Imprévu -100", "Voyage",
  "Coup de cœur", "Facture -150", "Promotion +300", "Pause", "Jackpot +400"
];

function getRoom(code) {
  const key = (code || "").trim().toUpperCase();
  if (!key) return null;
  if (!rooms.has(key)) {
    rooms.set(key, {
      code: key,
      players: [],
      turnIndex: 0,
      lastEvent: "Salon créé",
      clients: new Set()
    });
  }
  return rooms.get(key);
}

function publicState(room) {
  return {
    code: room.code,
    turnIndex: room.turnIndex,
    activePlayerId: room.players[room.turnIndex]?.id || null,
    lastEvent: room.lastEvent,
    boardLength: BOARD_TILES.length,
    tiles: BOARD_TILES,
    players: room.players.map(({ id, name, pos, smile, cash }) => ({
      id, name, pos, smile, cash
    }))
  };
}

function broadcast(room) {
  const payload = `data: ${JSON.stringify(publicState(room))}\n\n`;
  for (const res of room.clients) {
    res.write(payload);
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; });
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "GET" && url.pathname === "/events") {
    const room = getRoom(url.searchParams.get("room"));
    if (!room) return res.writeHead(400).end("Missing room");
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
    });
    res.write(`data: ${JSON.stringify(publicState(room))}\n\n`);
    room.clients.add(res);
    req.on("close", () => room.clients.delete(res));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/join") {
    const { room: code, name, playerId } = await readBody(req);
    const room = getRoom(code);
    if (!room) return res.writeHead(400).end("Room invalide");

    let player = room.players.find((p) => p.id === playerId);
    if (!player) {
      if (room.players.length >= 2) {
        res.writeHead(409, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: "Salon complet (2 joueurs max)" }));
      }
      player = {
        id: crypto.randomUUID(),
        name: (name || `Joueur ${room.players.length + 1}`).slice(0, 16),
        pos: 0,
        smile: 50,
        cash: 1000
      };
      room.players.push(player);
      room.lastEvent = `${player.name} a rejoint le salon`;
      broadcast(room);
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ playerId: player.id, state: publicState(room) }));
  }

  if (req.method === "POST" && url.pathname === "/api/roll") {
    const { room: code, playerId } = await readBody(req);
    const room = getRoom(code);
    if (!room) return res.writeHead(400).end("Room invalide");

    const current = room.players[room.turnIndex];
    if (!current || current.id !== playerId) {
      res.writeHead(403, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "Ce n'est pas ton tour" }));
    }

    const dice = Math.floor(Math.random() * 3) + 1;
    current.pos = (current.pos + dice) % BOARD_TILES.length;
    const tile = BOARD_TILES[current.pos];

    if (tile.includes("+200")) { current.cash += 200; current.smile += 5; }
    else if (tile.includes("-100")) { current.cash -= 100; current.smile -= 5; }
    else if (tile.includes("-150")) { current.cash -= 150; current.smile -= 5; }
    else if (tile.includes("+300")) { current.cash += 300; current.smile += 10; }
    else if (tile.includes("+400")) { current.cash += 400; current.smile += 15; }
    else { current.smile += 2; }

    room.lastEvent = `${current.name} a fait ${dice} → ${tile}`;
    room.turnIndex = (room.turnIndex + 1) % room.players.length;
    broadcast(room);

    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true }));
  }

  let filePath;
  try {
    const requestPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    filePath = path.resolve(publicDir, `.${requestPath}`);
  } catch {
    return res.writeHead(400).end("Invalid path");
  }
  if (filePath !== publicDir && !filePath.startsWith(`${publicDir}${path.sep}`)) {
    return res.writeHead(403).end("Forbidden");
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    const type = ext === ".html" ? "text/html; charset=utf-8" : "text/plain; charset=utf-8";
    res.writeHead(200, { "Content-Type": type });
    return fs.createReadStream(filePath).pipe(res);
  }

  res.writeHead(404).end("Not found");
});

server.listen(PORT, () => console.log(`Smile Life MVP on ${PORT}`));
