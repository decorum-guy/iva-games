// Run from games/chess/colossus. JSON lines on stdout, one per game.
import { createServer } from 'vite';
const server = await createServer({
  configFile: false,
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
  ssr: { noExternal: true },
});
try {
  const {
    HUNT_BOSSES,
    bossDifficulties,
    PRESETS,
    CARDS,
    CARD_LIST,
    presetDeck,
    createGame,
    applyAction,
    validateState,
  } = await server.ssrLoadModule('/src/core/index.ts');
  const { suggestAction } = await server.ssrLoadModule('/src/engine/search.ts');
  for (const boss of process.argv.includes('--royal') ? ['pulsar'] : HUNT_BOSSES)
    for (const difficulty of bossDifficulties(boss)) {
      const decks = Object.fromEntries(Object.keys(PRESETS).map((key) => [key, presetDeck(key, difficulty)]));
      decks.elite = CARD_LIST.filter((c) => ['legendary', 'epic'].includes(c.rarity)).map((c) => c.id);
      decks.sprint = decks.assault.slice(0, 7);
      decks.legacy = undefined;
      if (boss === 'pulsar')
        decks.firstRoyal = [
          ...decks.royal.slice(0, 5),
          'hospital',
          'focus',
          'stone-skin',
          'minor-vow',
          'marble-vow',
          'sharp-edge',
          'armor-tip',
        ].slice(0, difficulty === 'abyss' ? 10 : 12);
      for (let i = 0; i < Number(process.argv[2] || 3) * (boss === 'pulsar' ? 3 : 1); i++)
        for (const [name, deck] of Object.entries(decks)) {
          if (process.argv.includes('--royal') && !['royal', 'firstRoyal'].includes(name)) continue;
          const seed = Number(process.argv[3] || 26011) + i * 157;
          let g = createGame({ boss, difficulty, deck, budgetDeck: !!deck, seed });
          const exchange = g.hand.filter((id) => CARDS[id].cost > 3);
          if (g.canRedraw && exchange.length) g = applyAction(g, { type: 'redraw', cards: exchange });
          const played = [];
          let focus = 0;
          for (let j = 0; j < 400 && !g.outcome && g.round <= 60; j++) {
            const { action } = suggestAction(g, { maxDepth: 1, maxNodes: 500, maxTimeMs: 5000, temperature: 0 });
            if (!action) throw Error('Missing decision');
            if (action.type === 'card') {
              played.push(action.cardId);
              focus += CARDS[action.cardId].cost;
            }
            g = applyAction(g, action);
          }
          const errors = validateState(g);
          if (errors.length) throw Error(errors.join());
          console.log(
            JSON.stringify({
              boss,
              difficulty,
              seed,
              name,
              round: g.round,
              winner: g.outcome?.winner ?? 'unfinished',
              hp: g.units.find((u) => u.type === 'K').hp,
              focus,
              played,
            }),
          );
        }
    }
} finally {
  await server.close();
}
