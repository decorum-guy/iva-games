const leaf = (speaker, art, ru, en) => ({ speaker, art, ru, en });

const ask = [
  leaf('narrator', 'choice',
    'Лида промокает разросшуюся точку рукавом. В конце книжки под клапаном находит листок. Мастер вкладывает по одному на смену: можно оторвать и передать тому, кто останется у воды. Сухая только середина, шириной в спичечный коробок. Дора вынимает из-за уха огрызок карандаша. Илья уже держит листок за краешек. «Вы мне скажите, что писать», — просит Лида. «Напишешь, как проверишь», — отвечает Дора и вкладывает карандаш ей в руку.',
    'Lida blots the spreading dot with her sleeve. Under a flap at the back of the book she finds a slip. The master puts one in for every watch. You can tear it out and leave it with the person who stays by the water. Only the middle is dry, about the size of a matchbox. Dora fishes a pencil stub from behind her ear. Ilya already has hold of one corner. “Tell me what to write.” Dora puts the pencil in Lida’s hand. “Try it first.”'),
  leaf('ilya', 'harbour',
    'Я бы зарисовал сваю с кольцом. Человек покажет, где вода, и вам наверху не придётся угадывать по ладони. Дора бы лучше вписала, как людей считать. Вон, говорит, спроси, сколько вернулось из прачечной: у одних трое, у других пятеро, а ведь все честные люди. Пока лебёдку готовят, успеем проверить один способ. На листке как раз столько места. Чью подсказку оставим тому, кто придёт к причалу после нас?',
    'I’d draw the piling with the iron ring. Someone could show where the water came to and you up above wouldn’t have to guess from a hand. Dora wants the room to write down how to count people. Ask how many came back from the laundry, she says. One person says three and another says five, and they’re both telling the truth as they see it. We can test one while they get the winch ready. There’s just enough room to leave one message for whoever gets here after us.')
];

const record = {
  count: [
    leaf('dora', 'harbour',
      'Вон мальчишка из пекарни тащит пустой ушат. За ним девочка в больших башмаках. Видишь ещё одного с хлебом? Теперь прикрой глаза. Хлеб нёс тот самый мальчишка с ушатом. Он поставил его за дверью, сунул под мышку буханку и вышел с другой стороны. Я сама его дважды посчитала. А девочку в чужих башмаках посчитала взрослой и чуть не дала ей тащить Карпа. Ступай спроси, как её звать.',
      'That boy from the bakery is bringing an empty tub. Behind him there’s a girl in big boots. See another boy with a loaf? Close your eyes a moment. That’s your boy with the tub. Set it down, tucked the bread under his arm and came out the other door. Counted him twice myself. And I took the girl in borrowed boots for a grown woman. Nearly asked her to help lift Karp. Go and ask her what her name is.'),
    leaf('lida', 'harbour',
      'У девочки под подбородком мокрый собачий нос. «А зачем тебе?» — спрашивает она и отдаёт пса Карпу, пока я подбираю слова. Я переворачиваю листок к ней сухим полем. «Чтобы в темноте тебя позвать. Как тебя дома зовут?» — «Тася. А его Жук. Только на воду он за мной больше не пойдёт». Я зову Тасю. Она отвечает из-за моей спины, под самым локтем. Я успела бы и её посчитать дважды.',
      'A wet dog’s nose pokes out under the girl’s chin. “What do you want it for?” she asks. She hands the dog to Karp while I think. I turn the dry patch of paper towards her. “So I can call to you in the dark. What do they call you at home?” “Tasya. He’s Beetle. Only he’s never going out on the water with me again.” I call her. She answers from behind my elbow. I could quite easily have counted her twice too.'),
    leaf('narrator', 'choice',
      'Тася диктует Лиде, что писать на листке: «Окликни. Дождись ответа». Дора предлагает испытать их сразу. Прячет Тасю за своей спиной, а сама отзывается тоненьким голоском. Тася от смеха упирается ей лбом в спину. Лида дописывает мелко: «Пусть ответит сам». Тася ныряет в открытую дверцу у Доры под локтем и кричит оттуда своим обыкновенным сердитым голосом. Лида отдаёт ей листок. Под сухим клапаном Тасиной варежки он как раз помещается.',
      'Tasya tells Lida what to put on the slip. “Call. Wait for an answer.” Dora proposes a trial. She hides Tasya behind her and answers for her in a thin little voice. Laughing, Tasya buries her forehead in Dora’s back. Lida squeezes in one more line. “Let them answer for themselves.” Tasya slips through the open hatch beside Dora and answers in her own perfectly ordinary, cross voice. Lida gives her the slip. There’s just enough room under the dry flap of Tasya’s mitten to keep it safe.')
  ],
  depth: [
    leaf('ilya', 'harbour',
      'Отметь карандашом, где вода кончается. Прямо на свае, нажимай покрепче. Выше торчит железное кольцо. Вот туда я когда-то привязывал лодку, а теперь до него пол-ладони. Отойди на ступеньку. Далеко вода от кольца? Уже на два пальца ближе, да? Это ты поднялась, а вода где была, там и есть. Я палец у кольца держу, не шевелю, ты со ступеньки не сходи. Видишь, вода накрыла чёрточку на дереве? Вот теперь и правда прибыло.',
      'Mark the waterline on the piling. Press hard with your pencil. Iron ring sticking out above it. Used to tie my boat there. Half a hand above water now. Go up one step. How far is the water from the ring? Looks two fingers closer already. That was you going up. Water hasn’t moved. I’ll hold my thumb still against the ring. You stay on that step. See the water cover your mark on the wood? Now it really has come up.'),
    leaf('lida', 'harbour',
      'Я рисую кольцо и чёрную полоску ниже. Илья забирается на тумбу, показывает раскрытую руку. Я качаю головой: без сваи всё равно не разберу. Тогда он опускает палец к кольцу и медленно проводит им по дереву до воды. Тут и девочка в больших башмаках замечает, как глубоко под водой оказалась черта на свае. «Хочешь, покажу с твоего роста?» Она забирается на тумбу раньше, чем я успеваю подать руку.',
      'I draw the ring and a black line below it. Ilya mounts a bollard and holds up an open hand. I shake my head. Without the piling I still can’t tell. He puts his finger to the ring and draws it slowly down the wood to the water. Now even the girl in the big boots can see how far under the water my pencil mark has gone. “Want me to show how it looks from up where you are?” She’s up on the bollard before I can offer her a hand.'),
    leaf('narrator', 'choice',
      'Девочка поворачивает рисунок вверх ногами. С этой стороны у Лиды вода прямо в небе. Девочка представляется Тасей и невозмутимо просит нарисовать наверху гвоздь, от которого свешивается кольцо. Лида дорисовывает гвоздь и на самом краю сухого места ставит точку. «Скажешь мне отсюда, когда вода подойдёт к кольцу?» Тася берёт листок, складывает пополам изображением внутрь. «Скажу. Только спроси, куда я смотрю, прежде чем звонить».',
      'The girl holds the sketch upside down. From here Lida’s water is up in the sky. The girl introduces herself as Tasya and calmly asks for the nail the ring hangs from, there at the top. Lida adds a nail, then a dot right at the edge of the dry patch. “Will you tell me when the water gets to the ring?” Tasya folds the drawing inwards. “I will. Just ask which way I’m looking before you ring any bells.”')
  ]
};

const use = {
  count: [
    leaf('narrator', 'ferry',
      'Тася с листком у тумбы. С верхних ступенек кто-то кричит, что все грузчики ушли с нижней площадки. Тася знает одного: мальчишку с хлебом. «Эй, с хлебом!» — зовёт его Тася. Из-за двери пекарни отзывается его мать. «Дайте мне его услышать!» — просит Тася. Никто не отвечает. Девочка ложится плашмя и глядит под настил. Мальчишка сидит внизу, ухватившись за ручку пустого ушата. На крик у него не хватает дыхания.',
      'Tasya has the slip by the bollard. Someone on the steps calls that all the carriers are off the lower platform. She knows one of them, the boy with the bread. “You with the bread!” she calls. His mother answers from the bakery door. “I want to hear him!” says Tasya. No answer. She lies flat and looks under the deck. There he is, hanging on to the handle of his empty tub. He hasn’t breath enough in him to shout.'),
    leaf('dora', 'harbour',
      'Ушат она вытащила первым. Доски так и бухнули, я даже здесь вздрогнула. Хорошо ещё, что пустой. Потом спустила его обратно ручками вниз, а матери велела держать за донышко. Мальчишка поставил сапог в одну ручку, в другую уцепился рукой. Когда на доски вылез, мать кинулась его обнимать. Тася всё стоит и ждёт, пока он сам скажет, как его зовут. Митя. Два раза за вечер я помогала ему и ни разу не спросила.',
      'She hauled the tub up first. The bang gave me a fright, even over here. Good thing it was empty. Then she let it down handles first and made his mother take the bottom. The boy got his boot into one handle and caught the other in his hand. When he came up on the boards his mother ran to hug him. Tasya stood her ground till he said his own name. Mitya. Twice tonight I’d helped him without ever thinking to ask.')
  ],
  depth: [
    leaf('narrator', 'ferry',
      'Тася с листком у тумбы. Булочница спускается с корзиной, собирается перебрести к нижней площадке. На ней высокие сапоги, с верхних ступенек ей уже махнули рукой. Тася бросает варежку женщине под ноги. Та останавливается, опускает глаза. Под водой с медленным скрипом поворачивается железное кольцо. Над водой торчит одна шляпка гвоздя. Женщина отступает. Варежку уносит под доски быстрее, чем обе успевают сосчитать до трёх.',
      'Tasya has the slip by the bollard. The baker comes down with a basket, meaning to wade to the lower platform. She has tall boots and someone up the steps has already waved her on. Tasya throws a mitten at her feet. The woman stops and looks. Underwater, the iron ring turns slowly with a creak. Only the head of the nail shows above the surface. She steps back. Before either of them can count to three the mitten is under the boards.'),
    leaf('ilya', 'harbour',
      'Вторая варежка у неё за поясом осталась. Вытащила. Я уж было крикнул ей отсюда: побереги, мол, немудрено без пальцев остаться. У девочки, думаю, кончатся варежки раньше, чем у нас найдётся доска перебросить корзину. А Тася её хотела надеть женщине на руку. Та держала в корзине яйца, и рука у неё так дрожала, что всю лестницу, пока поднимались, слышно было, как они стучат друг о дружку. Донесли целыми. Листок Тася застегнула за ворот.',
      'She had the other mitten tucked in her belt. Took it out. I nearly called over to her to hang on to it, for the sake of her poor fingers. Girl’s going to run out of mittens before we find a plank to get that basket over, I thought. Turns out she meant to put it on the woman’s hand. She had eggs in the basket. Her hand shook so much that all the way up those stairs you could hear the shells knocking together. Got them there whole. Tasya buttoned the slip inside her collar.')
  ]
};

const returned = {
  count: [
    leaf('lida', 'dawn',
      'Мне возвращают листок за обедом. На обороте прилипла мучная ладошка. Митя плюёт на палец, хочет оттереть, а Тася отбирает бумагу. Под нашей записью чужим почерком выведено: «Можно и постучать». Митя показывает мне два ногтя. Когда висел под досками, говорит, мог ими царапать, только его никто об этом не попросил. Я протягиваю ему карандаш дописать имя. Он берёт его всей пятернёй и очень красиво подписывается.',
      'They bring my slip back at dinner. There’s a floury little handprint on the back. Mitya spits on a finger to rub it off. Tasya rescues the paper. Under our instructions a different hand has written, “A knock counts too.” Mitya shows me two fingernails. Hanging under the planks he could have scratched with them, he tells me, if anybody had asked. I hold out the pencil so he can add his name. He takes it in his whole fist and signs it beautifully.'),
    leaf('narrator', 'dawn',
      'Лида подворачивает испорченные водой края листка и примеряет его к клапану книжки. Входит как раз. На клапане виднеются семь зарубок, по одной на каждый пункт обхода. У девятилетней Таси глаза ещё слипаются, но она придерживает книжку, пока Лида вдевает листок, и требует, чтобы наружу торчал хотя бы уголок с мучным следом. Тогда, говорит, человек, который придёт после нас, догадается, что внутри что-то есть.',
      'Lida folds the water-ruined edges under and tries the slip against the flap in the book. An exact fit. The flap has seven nicks in it, one for each station on the round. Nine-year-old Tasya can barely keep her eyes open. She holds the book while Lida tucks the paper in and insists on leaving a corner of the floury mark sticking out. Then whoever gets here after us, she says, will have a chance of guessing there’s something inside.')
  ],
  depth: [
    leaf('lida', 'dawn',
      'Мне возвращают листок за обедом. На рисунке у сваи появилась стрелка. Я верчу бумагу то так, то этак. Тася забирает её, прислоняет к сахарнице, а пустую чашку опрокидывает рядом. «Вот ты на верхней ступеньке. А теперь нагнись и гляди отсюда, от чашки. Видишь кольцо? Снизу оно другое». На обороте она нарисовала вторую стрелку, с того места, где стояла женщина с корзиной. Я бы с башни этот ракурс так и не узнала.',
      'They bring my slip back at dinner. An arrow has appeared beside the piling. I turn the paper this way and that. Tasya props it against the sugar bowl and turns a cup upside down beside it. “You’re on the top step there. Now bend down and look from over here, beside the cup. See the ring? It looks different from below.” On the back she’s drawn a second arrow, from where the woman with the basket stood. I’d never have seen that angle from the tower.'),
    leaf('narrator', 'dawn',
      'Тася накрывает сахарницу и отодвигает её от края стола. Оставшаяся варежка сохнет у тёплого бока кружки, липкий от варенья карандаш лежит между двумя блюдцами. Лида держит листок на ладони: сквозь тонкую бумагу впервые видны обе стрелки сразу. Раньше она обвела бы карандаш чернилами. Теперь пишет у второй стрелки одно имя, «Тася», и оставляет место ещё для одного. Приходит сменщик. Лида просит его показать, на какой ступеньке он стоит во время обхода.',
      'Tasya puts the lid on the sugar bowl and moves it away from the table edge. Her one remaining mitten dries against a warm mug. The pencil, sticky with jam, lies between two saucers. On Lida’s palm the paper is thin enough to show both arrows at once. Once she’d have gone over the pencil in ink. Now she puts a single name beside the second arrow, Tasya, and leaves room for one more. The relief man comes in. Lida asks which step he stands on when he makes his rounds.')
  ]
};

export function ledgerPages(section, entry) {
  if (section === 'ask') return ask;
  const pages = { record, use, return: returned }[section];
  return pages?.[entry] ?? [];
}
