import type { Evidence, State } from './rules';
export type Lang='ru'|'en';
export type Pair=readonly [string,string];
export const tr=(lang:Lang,p:Pair)=>p[lang==='ru'?0:1];
export const name:Pair=['Пробный оттиск','Proof of Life'];
export const chapterNames:Pair[]=[['Чужой палец','A stranger’s thumb'],['Два причала','Two landings'],['Право подписи','Under whose hand']];
export const evidence:Record<Evidence,Pair>={
  thumb:['Отпечаток Ады','Ada’s thumbprint'],laundry:['Прачечная','Washhouse'],foundry:['Литейная','Foundry'],
  seal:['Портовая печать','Harbour seal'],ada:['Подпись Ады','Ada’s signature'],ruta:['Подпись Руты','Ruta’s signature']
};
export const speakers={ruta:['Рута · наборщица','Ruta · compositor'],lev:['Лев · посыльный','Lev · courier'],pilot:['Из журнала катера','From the launch log']} as const;
interface Line {who:keyof typeof speakers; words:Pair; action:Pair}
export function line(s:State):Line {
  const laundry=s.edition.includes('laundry');
  const pages:Line[][]=[
    [{who:'lev',words:['Вы напечатали «Берег пуст». Моя сестра прочла. Велела спросить, кто тогда держал газету.','You printed “Shore evacuated.” My sister read it. She’d like to know who you think was holding the paper.'],action:['Посмотреть листок','Look at the slip']},
    {who:'ruta',words:['Большой палец в краске. И завиток цел. Дай сюда, Лев. Катер ещё у буя. Успеем напечатать поправку.','A thumb in printer’s ink. The whorl’s still sharp. Give it here, Lev. The launch hasn’t passed the buoy. There’s time for a correction.'],action:['Вставить оттиск в раму','Set the thumbprint']}],
    [{who:'lev',words:['Вот её палец. А куда плыть? Мне бы самому дали руль, я бы и в темноте Аду нашёл.','There’s her thumb. Where do they steer? Give me the wheel and I could find Ada in the dark.'],action:['Развернуть карту','Unfold the chart']},
    {who:'ruta',words:['У прачечной длинный сход. Катер постоит. У литейной сухая бумага под жестью. Бери свой конь, Лев. Один причал в строку.','The washhouse has a long slip. The boat can linger. The foundry keeps dry paper under tin. Take your knight, Lev. We can set one landing.'],action:['Набрать адрес','Set the address']}],
    [{who:'lev',words:laundry?['На сходнях горит фонарь. Они нас ждут. Но после вашей первой газеты капитан потребует подпись.','There’s a lamp on the slip. They’re waiting. After your first edition, though, the skipper will want a signature.']:['У литейной ещё сухо. Под жестью лежал последний лист. Капитан спросит, кто отвечает за поправку.','The foundry’s still dry. One good sheet under the tin. The skipper will ask who stands behind the correction.'],action:['Открыть кассу','Open the type case']},
    {who:'ruta',words:['Портовая печать у меня. С ней приказ уйдёт сразу. Или возьмём Адин росчерк и рядом поставим моё имя. Тогда спросят с меня.','I have the harbour seal. Stamp it and the order goes straight through. Or set Ada’s mark and my name beside it. Then they can come to me.'],action:['Собрать последнюю форму','Set the last form']}],
  ];
  return pages[s.chapter][s.page];
}
export function printed(s:State):Pair {
  if(s.chapter===0)return ['Ада жива. На большом пальце белый серп от старого пореза. Лев узнаёт его раньше, чем высохнет краска.','Ada is alive. An old cut leaves a white crescent across the whorl. Lev knows it before the ink dries.'];
  if(s.chapter===1)return s.found.includes('laundry')?['У прачечной спускают длинные сходни. Катер сможет подождать ещё три хода.','They lower the long slip at the washhouse. The launch can wait three more turns.']:['В литейной из-под жести достают сухой лист. В последней форме он примет ещё один удар.','At the foundry they pull a dry sheet from under the tin. It can take one more strike in the last form.'];
  return s.found.includes('seal')?['На полях отпечатался портовый якорь. Теперь это приказ. Лев сворачивает лист печатью наружу.','The harbour anchor bites into the margin. It’s an order now. Lev rolls the sheet with the seal facing out.']:['Под отпечатком стоят два имени. Лев сдувает с них бумажную пыль и берёт лист обеими руками.','Two names beneath the thumbprint. Lev blows the paper dust off them and takes the sheet in both hands.'];
}
export function goal(s:State):Pair {
  if(s.chapter===0 && !s.found.length)return ['Возьмите отпечаток на A4.','Take the thumbprint on A4.'];
  if(s.chapter===1 && !s.found.length)return ['Выберите причал. Прачечная B5 или литейная E3.','Choose a landing. Washhouse B5 or foundry E3.'];
  if(s.chapter===2 && !s.found.length)return ['Возьмите печать C5 или обе подписи A5 и E3.','Take the seal on C5 or both signatures on A5 and E3.'];
  if(s.chapter===2 && !s.found.includes('seal') && s.found.length===1)return s.found.includes('ada')?['Доберите подпись Руты на E3.','Get Ruta’s signature on E3.']:['Доберите подпись Ады на A5.','Get Ada’s signature on A5.'];
  return s.chapter===0?['Проведите фигуру к прессу на E4.','Move a piece to the press on E4.']:['Проведите любую фигуру к прессу на E5.','Move either piece to the press on E5.'];
}
