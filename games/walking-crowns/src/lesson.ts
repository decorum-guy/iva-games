import { HZ, ROUND, SPACE, body, price, stop, type Control, type Family, type Point, type World } from './model';
import { add, crossing, dist, lerp, point, pos, sub, unit } from './geometry';
import { cloth, direction, street } from './procession';
import { createWorld, step } from './rules';
import { nearest } from './valley';
import { tr, type Language } from './emblems';

export type LessonStage = 1 | 2 | 3;
export type Lesson = {
  stage: LessonStage;
  attempt: number;
  phase: 'try' | 'chase' | 'return' | 'won' | 'miss' | 'done';
  w: World;
  lostAt: number;
  rescued: boolean;
  wide: boolean;
  until: number;
  active: number;
};

function set(w:World,seat:number,x:number,z:number,dx:number,dz:number,row:Family[]) {
  const pos=point(x,z);
  const ahead=point(dx,dz);
  const yaw=Math.atan2(dx,dz);
  const s=street({id:++w.serialHouse,family:row[0]},pos,yaw);
  for(let i=1;i<row.length;i++){
    s.row.push(body({id:++w.serialHouse,family:row[i]},add(pos,ahead,-i*SPACE),yaw));
    s.bends.push([]);
  }
  s.wake=[add(pos,ahead,-row.length*SPACE)];
  w.streets[seat]=s;
}

export function lesson(stage:LessonStage=1, attempt=0, active=0):Lesson {
  // The first trip uses the same valley as the entrance scene. A retry
  // reflects the lesson, including the gate and the interception angle.
  const w=createWorld(2,7,0);
  w.training=true;
  w.tick=4*HZ;
  w.phase='run';
  w.until=w.tick+ROUND;
  w.free=[];
  const mirror=attempt%2?-1:1;
  if(stage===1){
    set(w,0,-15*mirror,-6.29,mirror,0,[0]);
    w.free.push({id:++w.serialHouse,family:2,x:-10.82*mirror,z:-6.29});
  }else if(stage===2) {
    set(w,0,8*mirror,-5.57,mirror,0,[0,1]);
    set(w,1,6.99*mirror,-14.75,0,1,[2]);
  }else {
    set(w,0,-14.38*mirror,-6.27,-mirror,0,[0,2,1,2]);
  }
  return {stage,attempt,w,active,lostAt:-1,phase:stage===2?'chase':'try',until:0,rescued:false,wide:false};
}

function rival(l:Lesson): Control {
  const {w}=l;
  if(l.stage!==2)return stop;
  const me=w.streets[0], guest=w.streets[1];
  const p=guest.row[0];
  const sign=l.attempt%2?-1:1;
  if(l.lostAt>=0) {
    // The rival runs out its five seconds of protection, then offers the
    // other end of the same cloth to be taken back in a real crossing.
    const dest=point(sign*24.1,-6.71);
    if(Math.abs(p.x-dest.x)<.28) return stop;
    return direction(p,dest);
  }
  if(me.turnAt>w.tick)return point(0,1);
  const seam=cloth(me);
  if(seam.length<2)return stop;
  const target=lerp(seam[1],seam[2],.5);
  return direction(p,add(target,unit({x:target.x-p.x,z:target.z-p.z}),1.15));
}

export function coach(l:Lesson, input:Control) {
  const w=l.w;
  if(l.phase==='miss'||l.phase==='done')return;
  const waiting=l.phase==='won';
  const before=l.phase==='return'&&!l.wide?pos(w.streets[0].row[0]):undefined;
  step(w,[waiting?stop:input,waiting?stop:rival(l)]);
  if(waiting) {
    if(w.tick>=l.until) {
      if(l.stage===3)l.phase='done';
      else Object.assign(l,lesson(l.stage===1?2:3,0,l.active));
    }
    return;
  }
  l.active++;
  const me=w.streets[0];
  function win() {
    l.phase='won';
    l.until=w.tick+Math.round(HZ*(l.stage===3?4.1:1.75));
  }
  if(l.stage===2) {
    if(me.lost>0 && l.lostAt<0) {
      l.phase='return';
      l.lostAt=w.tick;
    }
    // The tutor stops before the lock expires. Recognise a miss through
    // either house only after the actual contact solver rejected the cut.
    const other=w.streets[1];
    if(before&&!me.taken&&w.tick>=other.safeUntil) {
      const strip=cloth(other);
      if(strip.length) {
        const axis=unit(sub(strip[3],strip[0]));
        const a=add(strip[0],axis,-1.05),b=add(strip[3],axis,1.05);
        if(Number.isFinite(crossing(before,me.row[0],a,b,a,b)))l.wide=true;
      }
    }
    if(me.taken>0)win();
    else if(!me.lost && (me.returns>0||(me.turnAt>w.tick && w.tick>6.5*HZ)||w.tick>=HZ*11)) {
      l.rescued=true;
      win();
    }
  } else if(me.returns>0) {
    if(l.stage===3 && me.score<6)l.phase='miss';
    else win();
  }
  if(l.active>=90*HZ && !waiting && w.streets[0].score<6)l.phase='miss';
}

export function taskPoint(l:Lesson): Point|undefined {
  const {w,stage,phase}=l;
  if(phase==='won'||phase==='done'||phase==='miss')return;
  if(stage===1&&w.free.length)return w.free[0];
  if(stage===2) {
    const target=phase==='chase'?w.streets[0]:w.streets[1];
    const seam=cloth(target);
    if(!seam.length)return target.row[0];
    const mid=lerp(seam[1],seam[2],.5);
    if(phase==='return'){
      const h=w.streets[0].row[0];
      if(target.safeUntil>w.tick && dist(h,mid)>3.25)return point(mid.x,mid.z+1.53);
      if(Math.abs(mid.x-h.x)>.58)return point(mid.x,mid.z+(h.z>=mid.z?1.62:-1.62));
      return point(mid.x,mid.z+(h.z>=mid.z?-1.42:1.42));
    }
    return mid;
  }
  return nearest(w,w.streets[0].row[0]).via;
}

export function lessonText(l:Lesson, lang:Language) {
  const t=tr(lang);
  const {w,stage,phase}=l;
  if(phase==='done')return t('Три разных дома принесли 6 монет. Теперь по мосту могут бегать все.', 'Three different houses earned 6 coins. Everyone can now use the bridge.');
  if(phase==='miss')return l.active>=90*HZ ? t('На урок было 90 секунд. Попробуем ещё раз?', 'You had 90 seconds. Try the lesson again?') :
    t('К воротам пришли две обсерватории и мельница. Пекарня была королём, поэтому за неё не заплатили.', 'You delivered two observatories and a mill. The bakery wore the crown, so it earned no coins.');
  if(phase==='won') {
    if(stage===1)return t('Первая монета! Король остаётся с вами.', 'First coin! You keep the king.');
    if(stage===2)return l.rescued?t('Мельница в безопасности!', 'Your mill is safe!'):
      t('Мельница снова ваша! За неё заплатят у ворот.', 'Your mill is back! Take it to the gate to earn a coin.');
    return t('Тройка! Через реку строят мост.', 'A full set! A new bridge is unfolding.');
  }
  if(stage===1)return w.free.length?t('Подбегите к дому с месяцем, и он пойдёт за вами.', 'Run up to the house with the moon. It’ll follow you.'):
    t('За монетой в ворота! Пересеките золотую черту.', 'Run through the gate. Cross the gold line for a coin!');
  if(stage===2){
    if(phase==='chase')return t('Бот идёт за мельницей! Уведите от него светлую ленту.', 'The bot wants your mill! Keep your ribbon out of reach.');
    const wait=Math.ceil((w.streets[1].safeUntil-w.tick)/HZ);
    if(wait>0)return t('Бот увёл мельницу! Его лента под защитой ещё ', 'The bot stole your mill! Its ribbon is safe for ')+wait+t(' с',' s');
    if(l.wide)return t('Чуть мимо! По стрелкам пересеките середину ленты.', 'Just wide! Follow the arrows across the middle of the ribbon.');
    if(w.tick-w.streets[1].safeUntil>HZ*4)return t('Зайдите сверху или снизу и пересеките ленту короной.', 'Approach from above or below. Cross the ribbon with your crown.');
    return t('Верните мельницу. Короной пересеките ленту бота.', 'Take back the mill. Cross the bot’s ribbon with your crown.');
  }
  return price(w.streets[0].row)===6 ?
    t('Теперь за воротами получите 6 монет. Бегите!', 'Run through the gate to collect 6 coins!'):
    t('Доставьте три разных дома. Нажмите пробел или корону.', 'Deliver three different houses. Switch kings with Space or the crown.');
}
