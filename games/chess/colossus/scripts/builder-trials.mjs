// Fixed stress cases for free placement of the king and a fully spent army budget.
const shopOrders = {
  mixed: 'QRBNPPPPPP',
  'front-king': 'QRBNPPPPPP',
  rooks: 'RRQBNPPPPPP',
  bishops: 'BBBBQNPPPPPP',
  knights: 'NNQRBPPPPPP',
  pawns: 'PPPPPPQRBN',
};
const allSquares = Array.from({ length: 64 }, (_, square) => square);

function openingPressure(type, square, cells) {
  return Math.max(...cells.map(body => {
    const dx = Math.abs(body % 8 - square % 8), dy = Math.abs((body >> 3) - (square >> 3));
    const distance = Math.max(dx, dy), straight = dx === 0 || dy === 0, diagonal = dx === dy;
    const threatens = {
      K: distance === 1,
      Q: (straight || diagonal) && distance <= 3,
      R: straight && distance <= 3,
      B: diagonal && distance <= 4,
      N: dx * dy === 2,
      P: dx === 1 && (body >> 3) > (square >> 3) && dy <= 2,
    }[type];
    return (threatens ? 100 : 0) - 3 * distance + (square >> 3);
  }));
}

function placeArmy(engine, boss, difficulty, scenario, budget = engine.builderBudget(boss, difficulty)) {
  const cells = engine.bossCells(engine.BOSSES[boss]);
  const deployment = [{ type: 'K', square: 4 }];
  const forwardKing = scenario === 'front-king' || scenario === 'pawns';
  // Reserve the same third-rank square in both mixed samples so paid placements are identical.
  const forwardSquare = 16 + engine.BOSSES[boss].anchor % 8;
  const reserveSquare = forwardKing || scenario === 'mixed';
  let remaining = budget;
  for (const type of shopOrders[scenario]) {
    if (deployment.length === engine.BUILDER_MAX_PURCHASES + 1) break;
    const cost = engine.BUILDER_PRICES[type];
    if (cost > remaining || deployment.filter(piece => piece.type === type).length >= engine.BUILDER_CAPS[type]) continue;
    const ordered = allSquares.filter(square => (!reserveSquare || square !== forwardSquare)
      && engine.builderCanPlace(type, square, boss) && !deployment.some(piece => piece.square === square));
    ordered.sort((a, b) => openingPressure(type, b, cells) - openingPressure(type, a, cells) || a - b);
    const square = ordered[0];
    deployment.push({ type, square });
    remaining -= cost;
  }
  if (forwardKing) deployment[0] = { type: 'K', square: forwardSquare };
  return deployment;
}

export function builderTrials(engine, pulsarOnly = false) {
  const trials = [];
  for (const boss of pulsarOnly ? ['pulsar'] : engine.balanceBosses) for (const difficulty of engine.bossDifficulties(boss)) {
    const freeKing = [{ type: 'K', square: 16 + engine.BOSSES[boss].anchor % 8 }];
    trials.push({
      mode: 'builder', boss, difficulty, deployment: freeKing, scenario: 'king-only',
      bossCards: true, seed: 26011, nodeCap: 300, policy: 'sdk',
    });
    for (const scenario of Object.keys(shopOrders)) {
      const deployment = placeArmy(engine, boss, difficulty, scenario);
      const seeds = boss === 'pulsar' ? [26011, 72319, 99173, 32143] : [26011, 72319];
      for (const seed of seeds) trials.push({
        mode: 'builder', boss, difficulty, deployment, scenario, bossCards: true, seed, nodeCap: 300, policy: 'sdk',
      });
    }
  }
  return trials;
}

// Paired scenarios keep the same board, seed, deck and search budget for shadows on and off.
export function shadowTrials(engine) {
  const cases = [];
  const common = { bossCards: true, armyCards: true, nodeCap: 300, policy: 'sdk' };
  for (const boss of engine.balanceBosses) for (const difficulty of engine.bossDifficulties(boss)) {
    for (let i = 0; i < 6; i++) for (const shadowPawns of [false, true]) {
      cases.push({ ...common, mode: 'hunt', boss, difficulty, seed: 900901 + 223 * i, shadowPawns });
    }
    const scenarios = boss === 'pulsar' ? ['mixed', 'bishops', 'knights', 'rooks', 'pawns'] : ['mixed', 'knights', 'pawns'];
    const budgets = boss === 'pulsar' && difficulty === 'abyss' ? [12, engine.builderBudget(boss, difficulty)] : [engine.builderBudget(boss, difficulty)];
    for (const budget of budgets) for (const scenario of scenarios) {
      const deployment = placeArmy(engine, boss, difficulty, scenario, budget);
      for (let i = 0; i < 4; i++) for (const shadowPawns of (boss === 'pulsar' ? [false] : [false, true])) {
        cases.push({ ...common, mode: 'builder', boss, difficulty, budget, deployment, scenario, seed: 975443 + i * 191, shadowPawns });
      }
    }
  }
  return cases;
}
