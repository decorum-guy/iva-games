import { crowned, tr, words, type Language } from './emblems';
import { rivalName } from './journal';
import type { Span } from './model';
import type { Snapshot } from './wire';

export function feature(lang:Language,n:number) {
  const t=tr(lang);
  return [
    t('Кто первым сдаст тройку, откроет мост для всех.','Deliver a set first to open a bridge for everyone.'),
    t('Через 10 секунд разольётся варенье. На мощёных путях ноги не вязнут.','Jam spills in 10 seconds. Stay on paving to keep your speed.'),
    t('Через 4 секунды подует ветер. Бегите по стрелкам, ловите лодки с моста.','Wind in 4 seconds. Follow the arrows and catch boats from a bridge.'),
    t('В середине ночи ветер сменится. К югу от реки появятся две тройки.','The wind turns halfway through. Two sets will appear south of the river.'),
    t('За минуту до финала откроются средние ворота. Цена та же.','The middle gate opens with one minute left. Prices stay the same.'),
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
  return t('С колоколом свита осталась ночевать на площади.','At the bell, followers stayed in town for the night.');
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
    [t('За королём','Follow the crown'),t(
      'Задайте направление стрелками или WASD. На тачпаде укажите, куда бежать от короля, и удерживайте нажатие. На экране потяните пальцем в любую сторону. Отпустите, чтобы остановиться.',
      'Use the arrow keys or WASD. On a trackpad, press and hold with the pointer ahead of your king. On a touchscreen, drag from anywhere. Release to stop.')],
    [t('Три разных за шесть','Three different houses pay six'),t(
      'Подбегите к свободному дому. За королём могут идти шесть домов. Пересеките золотую черту внутрь ворот. Каждый ведомый стоит 1. Пекарня, мельница и обсерватория вместе дают ещё 3. Две тройки стоят 12. Король остаётся с вами.',
      'Run up to a free house. Collect up to six followers. Cross the gold line into town. Each follower pays 1. A bakery, mill and observatory together pay 3 extra. Two sets pay 12. Keep your king.')],
    [t('Последний становится первым','The last becomes first'),t(
      'Пробел или кнопка короны разворачивает улицу. Старый король идёт в хвост. Сравните цены внизу. Новая лента защищена 1 с. Корона заряжается 9 с.',
      'Space or the crown button reverses your street. The old king goes to the tail. Compare prices at the bottom. The new ribbon locks for 1 s. The crown recharges in 9 s.')],
    [t('Охота за лентой','Cross the ribbon'),t(
      'Пересеките своей короной светлую ленту перед последним домом. Сам дом можно задеть без последствий. После перехвата обе ленты заперты на 5 с. В арке спокойно. Монеты приносят только доставки.',
      'Use your king to cross the bright ribbon just ahead of the last house. Touching a wall or a roof is safe. Both ribbons lock for 5 s after a theft. The arch is a safe zone. Only deliveries pay.')],
    [t('Дорогу строят все','Shared roads'),t(
      'Первая тройка за праздник у западных ворот открывает один мост, у восточных — другой. Через 3 с по нему могут бегать все до конца игры. На карте (M) пунктир ведёт к воротам. При равном касании очередь начинается с флага под картой. Он меняется каждые 4 с.',
      'The first set at each of the west and east gates opens a bridge every festival. After 3 s everyone can use it for the rest of the game. Press M or tap the map button. Dots lead to a gate. The flag below the map breaks ties and changes every 4 s.')],
    [t('Пять праздников','Five festivals'),t(
      'Каждый длится 4 мин 40 с. Опоздавшая свита ночует на площади без оплаты. В последнюю минуту парада открываются средние ворота с обычной ценой. Выигрывает богатейшая улица. При равенстве победа общая. В комнате время идёт и в меню. Вас подменяет бот.',
      'Each lasts 4 min 40 s. Unsold followers stay in town and earn nothing. The middle gate opens for the last minute of the parade at normal prices. The richest street wins. Tied players share victory. Online, a bot takes over in the menu and the clock keeps running.')],
  ];
}
