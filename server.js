const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const rooms = new Map();
const publicDir = path.resolve(__dirname, "public");
const CARD_DEFINITIONS = [
  { type: "ETUDE", name: "Études secondaires", smiles: 1, count: 2 },
  { type: "ETUDE", name: "Études supérieures", smiles: 2, count: 2 },
  { type: "ETUDE", name: "Formation spécialisée", smiles: 2, count: 2 },
  { type: "ETUDE", name: "Études longues", smiles: 3, count: 2 },
  { type: "METIER", name: "Serveur", smiles: 2, studiesReq: 0, maxSalary: 1000, status: "INTERIM", count: 1 },
  { type: "METIER", name: "Vendeur", smiles: 3, studiesReq: 0, maxSalary: 1500, status: "INTERIM", count: 1 },
  { type: "METIER", name: "Artisan", smiles: 4, studiesReq: 1, maxSalary: 2000, status: null, count: 1 },
  { type: "METIER", name: "Professeur", smiles: 5, studiesReq: 2, maxSalary: 3000, status: "FONCTIONNAIRE", count: 1 },
  { type: "METIER", name: "Médecin", smiles: 7, studiesReq: 3, maxSalary: 5000, status: null, count: 1 },
  { type: "METIER", name: "Entrepreneur", smiles: 6, studiesReq: 1, maxSalary: 4000, status: null, count: 1 },
  { type: "METIER", name: "Bibliothécaire", smiles: 5, studiesReq: 2, maxSalary: 2500, status: "FONCTIONNAIRE", count: 1 },
  { type: "METIER", name: "Journalier", smiles: 1, studiesReq: 0, maxSalary: 500, status: "INTERIM", count: 1 },
  { type: "SALAIRE", name: "Petit salaire", smiles: 1, salaryValue: 500, count: 3 },
  { type: "SALAIRE", name: "Salaire modeste", smiles: 2, salaryValue: 1000, count: 3 },
  { type: "SALAIRE", name: "Bon salaire", smiles: 3, salaryValue: 2000, count: 3 },
  { type: "SALAIRE", name: "Gros salaire", smiles: 4, salaryValue: 3000, count: 2 },
  { type: "SALAIRE", name: "Salaire exceptionnel", smiles: 5, salaryValue: 5000, count: 1 },
  { type: "ACQUISITION", name: "Vélo", smiles: 2, cost: 1000, count: 1 },
  { type: "ACQUISITION", name: "Télévision", smiles: 3, cost: 1500, count: 1 },
  { type: "ACQUISITION", name: "Voyage", smiles: 5, cost: 2500, count: 1 },
  { type: "ACQUISITION", name: "Voiture", smiles: 6, cost: 3000, count: 1 },
  { type: "ACQUISITION", name: "Maison", smiles: 10, cost: 5000, count: 1 },
  { type: "ACQUISITION", name: "Résidence secondaire", smiles: 8, cost: 4000, count: 1 },
  { type: "ACQUISITION", name: "Console de jeux", smiles: 3, cost: 2000, count: 1 },
  { type: "ACQUISITION", name: "Bateau", smiles: 7, cost: 4500, count: 1 },
  { type: "FLIRT", name: "Rencontre au café", smiles: 2, count: 2 },
  { type: "FLIRT", name: "Coup de cœur", smiles: 3, allowsChildOutsideMarriage: true, count: 1 },
  { type: "FLIRT", name: "Premier rendez-vous", smiles: 2, count: 2 },
  { type: "FLIRT", name: "Grande romance", smiles: 5, allowsChildOutsideMarriage: true, count: 1 },
  { type: "FLIRT", name: "Amour de vacances", smiles: 3, count: 2 },
  { type: "MARIAGE", name: "Mariage", smiles: 8, count: 2 },
  { type: "ENFANT", name: "Enfant", smiles: 5, count: 4 },
  { type: "ENFANT", name: "Jumeaux", smiles: 8, count: 2 },
  { type: "ADULTERE", name: "Adultère", smiles: -3, count: 2 },
  { type: "MALUS", name: "Licenciement", smiles: 0, effect: "FIRE", count: 2 },
  { type: "MALUS", name: "Divorce", smiles: 0, effect: "DIVORCE", count: 2 },
  { type: "MALUS", name: "Redoublement", smiles: 0, effect: "REMOVE_STUDY", count: 2 },
  { type: "MALUS", name: "Imprévu", smiles: 0, effect: "SKIP_TURN", count: 2 },
  { type: "MALUS", name: "Impôts", smiles: 0, effect: "LOSE_SALARY", count: 2 },
  { type: "SPECIALE", name: "Coup de pouce", smiles: 0, effect: "BONUS_TURN", count: 2 },
  { type: "SPECIALE", name: "Anniversaire", smiles: 0, effect: "STEAL_SALARY", count: 2 },
  { type: "SPECIALE", name: "Piston", smiles: 0, effect: "JOB_WITHOUT_STUDIES", count: 2 }
];

function createDeck() {
  const deck = [];
  for (const definition of CARD_DEFINITIONS) {
    for (let i = 0; i < definition.count; i += 1) {
      const { count, ...card } = definition;
      deck.push({
        ...card,
        id: crypto.randomUUID(),
        ...(card.type === "SALAIRE" ? { spent: false } : {})
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function createPlayer(id, name) {
  return { id, name, hand: [], played: [], skipNext: false };
}

function getRoom(code) {
  const key = (code || "").trim().toUpperCase();
  if (!key) return null;
  if (!rooms.has(key)) {
    rooms.set(key, {
      code: key,
      players: [],
      deck: [],
      turnIndex: 0,
      phase: "waiting",
      started: false,
      finished: false,
      winnerId: null,
      lastEvent: "Salon créé",
      clients: new Set()
    });
  }
  return rooms.get(key);
}

function findCard(player, cardId) {
  return player.hand.find((card) => card.id === cardId);
}

function getProfession(player) {
  return player.played.find((card) => card.type === "METIER") || null;
}

function isMarried(player) {
  return player.played.some((card) => card.type === "MARIAGE");
}

function getUnspentSalaries(player) {
  return player.played.filter((card) => card.type === "SALAIRE" && !card.spent);
}

function getAvailableSalary(player) {
  return getUnspentSalaries(player).reduce((sum, card) => sum + card.salaryValue, 0);
}

function getPurchaseSalaries(player, cost) {
  const salaries = getUnspentSalaries(player);
  let best = null;
  for (let mask = 1; mask < (1 << salaries.length); mask += 1) {
    const selected = salaries.filter((_, index) => mask & (1 << index));
    const total = selected.reduce((sum, card) => sum + card.salaryValue, 0);
    if (total < cost) continue;
    if (!best || total < best.total || (total === best.total && selected.length < best.cards.length)) {
      best = { total, cards: selected };
    }
  }
  return best;
}

function malusStatus(card, target) {
  if (card.effect === "FIRE") {
    const job = getProfession(target);
    if (!job) return "L'adversaire n'a pas de métier à licencier.";
    if (job.status === "FONCTIONNAIRE") return "Le métier de fonctionnaire ne peut pas être retiré.";
  } else if (card.effect === "DIVORCE") {
    if (!isMarried(target)) return "L'adversaire n'est pas marié.";
  } else if (card.effect === "REMOVE_STUDY") {
    if (!target.played.some((played) => played.type === "ETUDE")) return "L'adversaire n'a pas d'étude à retirer.";
  } else if (card.effect === "LOSE_SALARY") {
    if (getUnspentSalaries(target).length === 0) return "L'adversaire n'a pas de salaire disponible.";
  }
  return "";
}

function getCardAction(room, player, card) {
  const job = getProfession(player);
  const studies = player.played.filter((played) => played.type === "ETUDE").length;
  const married = isMarried(player);
  const hasAdultery = player.played.some((played) => played.type === "ADULTERE");
  let reason = "";
  let targetIds = [];

  switch (card.type) {
    case "ETUDE":
      if (job) reason = "Impossible de poser des études avec un métier actif.";
      break;
    case "METIER":
      if (job) reason = "Vous avez déjà un métier actif.";
      else if (studies < card.studiesReq) reason = `Il faut ${card.studiesReq} carte(s) Étude (vous en avez ${studies}).`;
      break;
    case "SALAIRE":
      if (!job) reason = "Il faut un métier actif pour poser un salaire.";
      else if (card.salaryValue > job.maxSalary) reason = `Ce salaire dépasse le plafond de ${job.maxSalary} € de votre métier.`;
      break;
    case "ACQUISITION":
      if (getAvailableSalary(player) < card.cost) reason = `Il faut ${card.cost} € de salaires disponibles.`;
      break;
    case "FLIRT":
      if (married && !hasAdultery) reason = "Après le mariage, il faut d'abord poser Adultère.";
      break;
    case "MARIAGE":
      if (married) reason = "Vous êtes déjà marié.";
      else if (!player.played.some((played) => played.type === "FLIRT")) reason = "Il faut avoir posé au moins un flirt.";
      break;
    case "ENFANT":
      if (!married && !player.played.some((played) => played.type === "FLIRT" && played.allowsChildOutsideMarriage)) {
        reason = "Il faut être marié ou avoir un flirt autorisant un enfant hors mariage.";
      }
      break;
    case "ADULTERE":
      if (!married) reason = "Adultère ne peut être posé que si vous êtes marié.";
      else if (hasAdultery) reason = "Vous avez déjà posé Adultère.";
      break;
    case "MALUS": {
      const target = room.players.find((other) => other.id !== player.id);
      if (!target) reason = "Un adversaire doit avoir rejoint le salon.";
      else reason = malusStatus(card, target);
      break;
    }
    case "SPECIALE":
      if (card.effect === "STEAL_SALARY") {
        const target = room.players.find((other) => other.id !== player.id);
        if (!target || getUnspentSalaries(target).length === 0) reason = "L'adversaire n'a pas de salaire disponible à voler.";
      } else if (card.effect === "JOB_WITHOUT_STUDIES") {
        if (job) reason = "Il faut d'abord ne plus avoir de métier actif.";
        targetIds = player.hand.filter((held) => held.type === "METIER").map((held) => held.id);
        if (!targetIds.length) reason = "Vous n'avez aucun métier en main à poser avec Piston.";
      }
      break;
    default:
      reason = "Type de carte inconnu.";
  }

  return {
    playable: !reason,
    reason,
    targetIds,
    action: card.type === "MALUS" ? "malus" : "play"
  };
}

function score(player) {
  return player.played.reduce((sum, card) => sum + card.smiles, 0);
}

function publicState(room, playerId) {
  const ownPlayer = room.players.find((player) => player.id === playerId);
  return {
    code: room.code,
    started: room.started,
    finished: room.finished,
    phase: room.phase,
    deckCount: room.deck.length,
    turnIndex: room.turnIndex,
    activePlayerId: room.players[room.turnIndex]?.id || null,
    winnerId: room.winnerId,
    lastEvent: room.lastEvent,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      handCount: player.hand.length,
      played: player.played,
      score: score(player)
    })),
    hand: ownPlayer
      ? ownPlayer.hand.map((card) => ({
          ...card,
          ...getCardAction(room, ownPlayer, card)
        }))
      : []
  };
}

function broadcast(room) {
  for (const client of room.clients) {
    client.res.write(`data: ${JSON.stringify(publicState(room, client.playerId))}\n\n`);
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error("Requête trop volumineuse"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error("JSON invalide"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function startGame(room) {
  room.deck = createDeck();
  room.players.forEach((player) => {
    player.hand = room.deck.splice(0, 5);
    player.played = [];
    player.skipNext = false;
  });
  room.turnIndex = 0;
  room.phase = "draw";
  room.started = true;
  room.finished = false;
  room.winnerId = null;
  room.lastEvent = "La partie commence : 5 cartes distribuées à chaque joueur.";
}

function getCurrentPlayer(room, playerId) {
  if (!room.started || room.finished) return { error: "La partie n'est pas en cours." };
  const current = room.players[room.turnIndex];
  if (!current || current.id !== playerId) return { error: "Ce n'est pas votre tour." };
  return { player: current };
}

function finishGame(room) {
  room.finished = true;
  room.phase = "finished";
  const [first, second] = room.players;
  const firstScore = score(first);
  const secondScore = score(second);
  room.winnerId = firstScore === secondScore ? null : firstScore > secondScore ? first.id : second.id;
  room.lastEvent = firstScore === secondScore
    ? `Partie terminée : égalité avec ${firstScore} Smiles chacun.`
    : `Partie terminée : ${room.players.find((player) => player.id === room.winnerId).name} gagne avec ${Math.max(firstScore, secondScore)} Smiles.`;
}

function advanceTurn(room) {
  room.phase = "draw";
  for (let step = 1; step <= room.players.length; step += 1) {
    const index = (room.turnIndex + step) % room.players.length;
    const next = room.players[index];
    if (!next.skipNext) {
      room.turnIndex = index;
      return;
    }
    next.skipNext = false;
    room.lastEvent += ` ${next.name} passe son tour à cause d'un imprévu.`;
  }
  room.turnIndex = (room.turnIndex + 1) % room.players.length;
}

function removeFromHand(player, card) {
  player.hand = player.hand.filter((held) => held.id !== card.id);
}

function handleMalus(room, actor, card, target) {
  if (card.effect === "FIRE") {
    target.played = target.played.filter((played) => played.type !== "METIER");
    room.lastEvent = `${actor.name} licencie ${target.name} : son métier est retiré.`;
  } else if (card.effect === "DIVORCE") {
    const hasAdultery = target.played.some((played) => played.type === "ADULTERE");
    target.played = target.played.filter((played) =>
      played.type !== "MARIAGE" &&
      !(hasAdultery && (played.type === "ADULTERE" || played.type === "ENFANT"))
    );
    room.lastEvent = `${actor.name} joue Divorce contre ${target.name}.`;
    if (hasAdultery) room.lastEvent += " Adultère et tous ses enfants sont également retirés.";
  } else if (card.effect === "REMOVE_STUDY") {
    const study = target.played.find((played) => played.type === "ETUDE");
    target.played = target.played.filter((played) => played.id !== study.id);
    room.lastEvent = `${actor.name} fait redoubler ${target.name} : une étude est retirée.`;
  } else if (card.effect === "SKIP_TURN") {
    target.skipNext = true;
    room.lastEvent = `${actor.name} joue Imprévu : ${target.name} passera son prochain tour.`;
  } else if (card.effect === "LOSE_SALARY") {
    const salary = getUnspentSalaries(target)[0];
    target.played = target.played.filter((played) => played.id !== salary.id);
    room.lastEvent = `${actor.name} joue Impôts : un salaire disponible de ${target.name} est défaussé.`;
  }
}

function handleSpecial(room, player, card, targetCardId) {
  if (card.effect === "BONUS_TURN") {
    room.lastEvent = `${player.name} joue Coup de pouce et obtient un tour bonus.`;
    return true;
  }
  if (card.effect === "STEAL_SALARY") {
    const target = room.players.find((other) => other.id !== player.id);
    const salary = getUnspentSalaries(target)[0];
    target.played = target.played.filter((played) => played.id !== salary.id);
    player.played.push(salary);
    room.lastEvent = `${player.name} vole un salaire disponible à ${target.name}.`;
    return false;
  }
  if (card.effect === "JOB_WITHOUT_STUDIES") {
    const job = findCard(player, targetCardId);
    removeFromHand(player, job);
    player.played.push(job);
    room.lastEvent = `${player.name} utilise Piston pour poser ${job.name} sans condition d'études.`;
    return false;
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "GET" && url.pathname === "/events") {
      const room = getRoom(url.searchParams.get("room"));
      const playerId = url.searchParams.get("playerId");
      if (!room || !playerId || !room.players.some((player) => player.id === playerId)) {
        return res.writeHead(400).end("Salon ou joueur invalide");
      }
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive"
      });
      res.write(`data: ${JSON.stringify(publicState(room, playerId))}\n\n`);
      const client = { res, playerId };
      room.clients.add(client);
      req.on("close", () => room.clients.delete(client));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/join") {
      const { room: code, name, playerId } = await readBody(req);
      const room = getRoom(code);
      if (!room) return sendJson(res, 400, { error: "Code de salon invalide." });

      let player = room.players.find((entry) => entry.id === playerId);
      if (!player) {
        if (room.started || room.players.length >= 2) {
          return sendJson(res, 409, { error: "Salon complet (2 joueurs maximum)." });
        }
        player = createPlayer(
          crypto.randomUUID(),
          String(name || `Joueur ${room.players.length + 1}`).trim().slice(0, 24) || `Joueur ${room.players.length + 1}`
        );
        room.players.push(player);
        room.lastEvent = `${player.name} a rejoint le salon.`;
        if (room.players.length === 2) startGame(room);
      }
      broadcast(room);
      return sendJson(res, 200, { playerId: player.id, state: publicState(room, player.id) });
    }

    if (req.method === "POST" && url.pathname === "/api/draw") {
      const { room: code, playerId } = await readBody(req);
      const room = getRoom(code);
      if (!room) return sendJson(res, 400, { error: "Code de salon invalide." });
      const { player, error } = getCurrentPlayer(room, playerId);
      if (error) return sendJson(res, 403, { error });
      if (room.phase !== "draw") return sendJson(res, 409, { error: "Vous avez déjà pioché pour ce tour." });
      if (room.deck.length === 0) {
        finishGame(room);
      } else {
        player.hand.push(room.deck.pop());
        room.phase = "action";
        room.lastEvent = `${player.name} pioche une carte.`;
        if (room.deck.length === 0) finishGame(room);
      }
      broadcast(room);
      return sendJson(res, 200, { state: publicState(room, player.id) });
    }

    if (req.method === "POST" && url.pathname === "/api/resign") {
      const { room: code, playerId } = await readBody(req);
      const room = getRoom(code);
      if (!room) return sendJson(res, 400, { error: "Code de salon invalide." });
      const { player, error } = getCurrentPlayer(room, playerId);
      if (error) return sendJson(res, 403, { error });
      if (room.phase !== "draw") return sendJson(res, 409, { error: "La démission est possible uniquement avant la pioche." });
      const job = getProfession(player);
      if (!job) return sendJson(res, 409, { error: "Vous n'avez pas de métier actif." });
      player.played = player.played.filter((card) => card.id !== job.id);
      if (job.status === "INTERIM") {
        room.lastEvent = `${player.name} démissionne d'un poste intérimaire et peut continuer son tour.`;
      } else {
        room.lastEvent = `${player.name} démissionne et passe son tour.`;
        advanceTurn(room);
      }
      broadcast(room);
      return sendJson(res, 200, { state: publicState(room, player.id) });
    }

    if (req.method === "POST" && url.pathname === "/api/action") {
      const { room: code, playerId, action: actionType, cardId, targetCardId } = await readBody(req);
      const room = getRoom(code);
      if (!room) return sendJson(res, 400, { error: "Code de salon invalide." });
      const { player, error } = getCurrentPlayer(room, playerId);
      if (error) return sendJson(res, 403, { error });
      if (room.phase !== "action") return sendJson(res, 409, { error: "Piochez d'abord une carte." });
      const card = findCard(player, cardId);
      if (!card) return sendJson(res, 404, { error: "Cette carte n'est pas dans votre main." });

      if (actionType === "discard") {
        removeFromHand(player, card);
        room.lastEvent = `${player.name} défausse ${card.name}.`;
        advanceTurn(room);
      } else if (actionType === "malus") {
        if (card.type !== "MALUS") return sendJson(res, 400, { error: "Cette carte n'est pas un malus." });
        const target = room.players.find((other) => other.id !== player.id);
        const reason = malusStatus(card, target);
        if (reason) return sendJson(res, 409, { error: reason });
        removeFromHand(player, card);
        handleMalus(room, player, card, target);
        advanceTurn(room);
      } else if (actionType === "play") {
        if (card.type === "MALUS") return sendJson(res, 400, { error: "Utilisez l'action Attaquer pour un malus." });
        const action = getCardAction(room, player, card);
        if (!action.playable) return sendJson(res, 409, { error: action.reason });
        if (card.effect === "JOB_WITHOUT_STUDIES" && !action.targetIds.includes(targetCardId)) {
          return sendJson(res, 400, { error: "Choisissez un métier de votre main pour utiliser Piston." });
        }
        if (card.type === "ACQUISITION") {
          const purchase = getPurchaseSalaries(player, card.cost);
          if (!purchase) return sendJson(res, 409, { error: "Salaires disponibles insuffisants." });
          purchase.cards.forEach((salary) => { salary.spent = true; });
        }

        removeFromHand(player, card);
        let bonusTurn = false;
        if (card.type === "SPECIALE") {
          bonusTurn = handleSpecial(room, player, card, targetCardId);
        } else {
          player.played.push(card);
          room.lastEvent = `${player.name} pose ${card.name}.`;
          if (card.type === "ACQUISITION") room.lastEvent += ` ${card.cost} € de salaires sont dépensés.`;
        }
        if (bonusTurn) {
          room.phase = "draw";
        } else {
          advanceTurn(room);
        }
      } else {
        return sendJson(res, 400, { error: "Action inconnue." });
      }
      broadcast(room);
      return sendJson(res, 200, { state: publicState(room, player.id) });
    }

    if (req.method === "POST" && url.pathname === "/api/new-game") {
      const { room: code, playerId } = await readBody(req);
      const room = getRoom(code);
      if (!room) return sendJson(res, 400, { error: "Code de salon invalide." });
      if (!room.players.some((player) => player.id === playerId)) {
        return sendJson(res, 403, { error: "Vous ne faites pas partie de ce salon." });
      }
      if (room.players.length !== 2) return sendJson(res, 409, { error: "Il faut deux joueurs pour commencer une partie." });
      startGame(room);
      broadcast(room);
      return sendJson(res, 200, { state: publicState(room, playerId) });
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
  } catch (error) {
    if (!res.headersSent) sendJson(res, 400, { error: error.message || "Requête invalide." });
    else res.end();
  }
});

server.listen(PORT, () => console.log(`Smile Life prêt sur le port ${PORT}`));
