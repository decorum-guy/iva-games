// The race clock can start while a cold browser is still reconnecting.
// A key pressed during cover is intentionally discarded, never buffered.
export function canSteer(view) {
  const driver=view?.visitors[view.me];
  return view?.valley.phase==='run'&&driver?.connected===true&&!driver.relief&&!driver.bot;
}

// Keep the horizontal opening on either bank. A temporary driver in a
// duel can already have walked north towards the stall across the ford.
export function firstRoad(valley, seat) {
  const king=valley.streets[seat].row[0];
  const next=valley.free.filter(h=>Math.abs(h.z-king.z)<.01)
    .sort((a,b)=>Math.abs(a.x-king.x)-Math.abs(b.x-king.x))[0];
  if(next)return {x:Math.sign(next.x-king.x),z:0};
  const across=valley.free.filter(h=>Math.abs(h.x-king.x)<.01)
    .sort((a,b)=>Math.abs(a.z-king.z)-Math.abs(b.z-king.z))[0];
  if(!across)throw new Error('No stall on the first road');
  return {x:0,z:Math.sign(across.z-king.z)};
}
