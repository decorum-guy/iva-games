import { crowned, tr, words, type Language } from './emblems';
import { rivalName } from './journal';
import type { Span } from './model';
import type { Snapshot } from './wire';

export function feature(lang:Language,n:number) {
  const t=tr(lang);
  return [
    t('Ведите дома к воротам. Три разных дадут 6 монет и откроют первый мост.', 'Lead houses to the gate. A set of three earns 6 coins and opens a bridge.'),
    t('Через 10 секунд разольётся варенье. Бегите по мостовой, чтобы не увязнуть.', 'Jam spills in 10 seconds. Stick to the paving to keep your speed.'),
    t('Через 4 секунды подует ветер. Бегите по стрелкам и ловите с моста дома в лодках.', 'Wind in 4 seconds. Follow the arrows and pick up houses from boats as you cross a bridge.'),
    t('В середине ночи ветер сменится. К югу от реки появятся два набора по три дома.', 'The wind turns halfway through the night. Two sets of houses will appear south of the river.'),
    t('За минуту до конца откроются средние ворота. Там платят столько же.', 'The middle gate opens for the last minute. It pays the same as the others.'),
  ][n-1];
}

export function nameOf(shot:Snapshot,i:number,lang:Language) {
  const p=shot.visitors[i];
  return i===shot.me ? words(lang).me : rivalName(p,lang);
}
function driver(shot:Snapshot,i:number,lang:Language,relief?:boolean) {
  const who=i===shot.me ? words(lang).me : rivalName({...shot.visitors[i],relief:false},lang);
  return relief?tr(lang)('Бот на замене','Bot cover')+' · '+who:who;
}
export function souvenir(shot:Snapshot,lang:Language) {
  const t=tr(lang), event=shot.valley.highlight;
  const gate=(i:number)=>[t('запад','west'),t('восток','east'),t('центр','centre')][i];
  if(event) {
    const who=driver(shot,event.seat,lang,event.relief);
    const other=(i:number)=>driver(shot,i,lang,event.opponentRelief);
    if(event.kind==='deliver')return who+' · '+gate(event.gate)+'  +'+event.value+
      (event.span>=0?t(' и новый мост',' and a new bridge'):'');
    if(event.kind==='cut')return other(event.opponent)+'  +'+event.before+' → +'+event.after+
      ' · '+words(lang).names[event.house.family]+' → '+who;
    if(event.kind==='flip')return who+' · '+crowned(lang,event.to.family);
  }
  return t('Звонок! За дома, которые не успели к воротам, монет не дадут.', 'That’s the bell! Houses still in line earn no coins.');
}

export function actor(shot:Snapshot,lang:Language,event:NonNullable<Span['story']>) {
  return driver(shot,event.seat,lang,event.relief);
}

// The bridge keeps its number even when the crossing took place at
// a later festival. Use the same name on the monument and on film.
export function bridgeName(b:Span,lang:Language,brief=false) {
  const t=tr(lang);
  const side=b.gate===0?t('Запад','West'):t('Восток','East');
  const full=b.gate===0?t('Западный мост','West bridge'):t('Восточный мост','East bridge');
  return (brief?side:full)+t(' №',' ')+b.round;
}

export function story(shot:Snapshot,b:Span,lang:Language) {
  const t=tr(lang), event=b.story;
  const visitors=b.passages.reduce((a,n)=>a+(n||0),0);
  const title=bridgeName(b,lang)+' · '+words(lang).titles[b.round-1];
  const authors=b.authors.map(a=>driver(shot,a.seat,lang,a.relief)).join(' + ');
  let line=t('Переходов по мосту','Bridge crossings')+' · '+visitors;
  if(event) {
    const who=actor(shot,lang,event);
    const other=event.opponent<0?'':driver(shot,event.opponent,lang,event.opponentRelief);
    if(event.caught){
      const rescue=event.kind==='save'?t('Разворот и перехват','Flip and steal')+' · ':'';
      line=rescue+words(lang).names[event.caught.family]+' · '+other+' → '+who;
    }else if(event.kind==='save'){
      line=who+' · '+crowned(lang,event.king.family);
    }else {
      line=who+t(' · Цена на мосту ',' · Value on the bridge ')+'+'+event.value;
    }
    if(event.paid)line+=t(' · Ворота +',' · At gate +')+event.paid;
  }
  return {title,authors,line};
}

export function chapters(lang:Language) {
  const t=tr(lang);
  return [
    [t('Как вести дома', 'Leading your houses'),t(
      'Бегите стрелками или WASD. На тачпаде зажмите кнопку и держите указатель впереди короля. На телефоне ведите пальцем по полю. Отпустите, чтобы остановиться.', 'Run with the arrows or WASD. On a trackpad, press and hold ahead of your king. On a phone, drag across the field. Release to stop.')],
    [t('Три разных дома за 6 монет', 'Three different houses earn 6 coins'),t(
      'Подбегите к дому, и он пойдёт за королём. Так можно собрать до 6 домов. Вбегите в ворота за золотую черту. За каждый дом позади короля дадут 1 монету. Соберите пекарню, мельницу и обсерваторию, чтобы получить ещё 3. Два таких набора принесут 12 монет. Король останется с вами.', 'Run up to a free house and it’ll follow your king. Collect up to 6. Cross the gold line into town to earn 1 coin per follower. A bakery, a mill and an observatory together earn 3 extra. Two full sets pay 12 coins. Your king stays with you.')],
    [t('Последний становится первым','The last becomes first'),t(
      'Нажмите пробел или кнопку с короной. Последний дом станет королём, прежний уйдёт в хвост. Сравните выплаты внизу экрана. После переворота лента защищена 1 секунду. Следующий переворот доступен через 9 секунд.', 'Press Space or tap the crown. The last house becomes king and the old king moves to the back. Compare the payouts below. Your ribbon is safe for 1 second. You can reverse again after 9 seconds.')],
    [t('Как увести чужой дом', 'How to steal a house'),t(
      'Пересеките короной светлую ленту перед последним домом соперника. Дом пойдёт за вами. Коснуться крыши мало. После кражи обе ленты защищены 5 секунд. Под аркой дома в безопасности. За добычу заплатят у ворот.', 'Cross the glowing ribbon just ahead of a rival’s last house with your crown. The house joins your line. Touching the roof won’t do it. Both ribbons are safe for 5 seconds after a steal. Houses are safe under the arch. Collect the coins at the gate.')],
    [t('Как открыть мост', 'Opening a bridge'),t(
      'На каждом празднике первая тройка у западных ворот открывает западный мост, у восточных — восточный. Через 3 секунды мостом могут пользоваться все до конца игры. Откройте карту кнопкой или клавишей M. Пунктир ведёт к воротам. Если двое одновременно коснулись дома, очередь начинается с флага под картой. Флаг меняется каждые 4 секунды.', 'Each festival, the first set delivered at each gate opens a bridge on that side. After 3 seconds everyone can use it for the rest of the game. Tap the map or press M. Follow the dotted line to a gate. If players reach a house together, priority starts with the flag under the map. It changes every 4 seconds.')],
    [t('Пять праздников','Five festivals'),t(
      'Каждый праздник длится 4 минуты 40 секунд. Дома, которые не успели к воротам, останутся в городе и не принесут денег. В последнюю минуту парада откроются средние ворота с обычной оплатой. Побеждает тот, у кого больше монет. При равенстве победа общая. В сетевой игре время идёт и в меню. Пока вы там, за вас играет бот.', 'Each festival lasts 4 minutes and 40 seconds. Houses still in line stay in town and earn nothing. The middle gate opens at the usual prices for the final minute of the parade. The player with the most coins wins. Tied leaders share the win. Online, the clock keeps running and a bot plays for you while you’re in the menu.')],
  ];
}
