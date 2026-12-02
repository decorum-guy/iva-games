const leaf = (speaker, art, ru, en) => ({ speaker, art, ru, en });

const first = {
  intro: [
    leaf('lida', 'harbour',
      'С башни видно, как Илья вытаскивает последнюю лодку. Вода стекает с днища четырьмя тонкими струйками. Сейчас я дам отбой, на пристанях погасят огни, и мастер впишет в книгу моё имя. На новом языке колокола я уже его выбила. Буква «Л» вышла кривая, но с земли этого никто никогда не увидит. Внизу Илья поднимает руку. Я берусь за верёвку.',
      'From the tower I can see Ilya beaching the last boat. Water runs off the hull in four thin streams. I sound the all-clear, the lamps go out on the landing stages, and the master writes my name in his book. I’ve stamped it on the new clapper already. The L came out crooked. Nobody down there will ever see it. Ilya raises a hand. I take the rope.'),
    leaf('narrator', 'harbour',
      'Первый удар гулко проходит под подошвами. После второго гаснут огни. Лида выпускает верёвку. И тут с нижней пристани доносится тихий, совершенно домашний звук. Таким мама соскребала со дна кастрюли последнюю ложку каши. Звук повторяется. Кто-то на тёмном берегу колотит ложкой по перилам. Лида подхватывает ручной фонарь и бежит вниз. Из всех окон на берегу светится только одно, над прачечной.',
      'The first stroke travels through the soles of her boots. At the second, the lamps go out. Lida lets go of the rope. A small kitchen sound carries up from the landing, the scrape her mother used to make spooning the last porridge out of a pan. There it is again. Somebody down there is hitting the rail with a spoon. Lida takes a hand lamp and runs down. Only the laundry window is still lit.')
  ],
  outro: [
    leaf('dora', 'harbour',
      'Повыше свет, детка. Вот теперь я тебя вижу. Возьми мой фартук, в кармане ложка. Руки так закоченели, что обратно в карман уже не попаду. Ребятишек я в прачечную отправила. Ты с башни, верно? Скажи там, что у нас ещё люди на воде. Илья поднял ладонь ребром. Он тебе глубину показывал. На моей памяти никто его ладонь так высоко видеть не хотел.',
      'Lamp a little higher, love. There you are. Hold my apron a moment. Slip the spoon into the pocket for me, would you? My fingers won’t bend. I sent the children up to the laundry. You came from the tower? Tell them we’ve still got people out on the water. Ilya had his hand up edge-on. He was showing you the depth. Never known anybody wish to see that hand so high.'),
    leaf('lida', 'harbour',
      'Это я звонила. Сверху ладонь кажется совсем маленькой. Я увидела её и потянула, а куда смотрели пальцы, даже не заметила. Я могу забраться обратно и дать тревогу. Мне минута нужна, я знаю, какие ступени можно перескочить. Дора держит фонарь у самой воды. Теперь я тоже вижу под сваями белую наволочку. Внутри неё что-то шевелится. Нет, это рука. Человек машет нам рукавом.',
      'I rang it. From up there a hand looks so small. I saw it and pulled. I couldn’t even tell you which way his fingers pointed. I can run back up and sound the alarm. Give me a minute. I know which steps to skip. Dora holds the lamp low over the water. Now I can see the white pillowcase below the pilings too. Something moves inside it. A hand. Somebody’s waving a sleeve at us.')
  ]
};



const laundry = {
  intro: [
    leaf('ilya', 'harbour',
      'Рукав мой. Отстегнуть не могу, пуговицы костяные, в воде разбухли. Нет, за руку меня не тяните. У меня под локтем человек, и если я его выпущу, он вниз головой уйдёт. Видите тот мешок с синей завязкой? Это его ноги. Мужчина здесь на месте брюками за гвоздь зацепился и первым делом велел мне спасти брюки. Так я и понял, что жив.',
      'My sleeve. I can’t unbutton it. Bone buttons. They’ve swollen in the water. Don’t haul me up by the arm, there’s a fellow tucked under my elbow. Lose my hold on him and he goes in headfirst. See that sack with the blue string? Those are his feet. Tore his trousers on a nail just here. First thing he said was to save the trousers. That’s how I knew he was alive.'),
    leaf('dora', 'harbour',
      'Помнишь Карпа, Лида? Хлеб возит, ещё сдачу в бумажку заворачивает. Пошёл сегодня за бастрюком своим, собачонкой. Вот кого Илья за шиворот держит. А кто с Карпом был, я пока не знаю. Придётся спросить у него самого. Видишь сваебой? Когда молот падает, обледенелый канат хлещет вдоль настила. Смотри, куда лёг канат. Я поставлю фонарь туда, где мы сможем его обойти.',
      'Remember Karp? Delivers the bread, wraps your change in a twist of paper. Came down this evening looking for his wretched little dog. That’s who Ilya has by the collar. As for who came with Karp, we’ll ask him as soon as he can speak. See the pile driver? When that hammer drops, its frozen rope whips straight across the planks. Watch where the rope lies. I’ll hold the light while you find a way around.')
  ],
  outro: [
    leaf('narrator', 'harbour',
      'Когда Карпа втаскивают на доски, из-за пазухи у него выбирается белый пёсик. Ступает по лежащему хозяину, обнюхивает щёку, хорошенько встряхивается. Карп щурит глаза. Из прачечной выбегает девочка в огромных башмаках и забирает собаку. «Ни за какие деньги», — говорит ей Карп. «Я не просила!» — отвечает девочка. Только когда оба начинают смеяться, Лида замечает, что всё ещё держит старика за пуговицу.',
      'When they get Karp onto the planks, a little white dog comes scrambling out of his coat. It walks the length of him, sniffs his cheek and shakes itself thoroughly. Karp shuts his eyes. A girl in enormous boots comes out of the laundry to collect the dog. “Wouldn’t sell him at any price,” Karp tells her. “Didn’t ask!” says the girl. They start laughing. Lida finds she’s still got her fingers round the old man’s button.'),
    leaf('dora', 'harbour',
      'Карп говорит, на дальнем причале ещё трое. У нас белые простыни висят над чёрной водой. Когда складываешь одну треугольником, видно с косы, с которой самой башни не видать. Давно стоило тебе показать. Однажды прошу, одного дня прошу у мастера, дайте девчонке бельё со мной развесить! Он смеялся. Зря. Ты бы давно уже знала, как речка выглядит с земли.',
      'Karp says three more on the far landing. We hang white sheets over black water here. Fold one to a triangle and they can see it from the spit, where the tower itself is out of sight. I meant to show you. Asked the master once, give me the girl for a day, let her hang out washing with me. He laughed. Shame. You’d have learned long ago what this river looks like from the ground.')
  ]
};

const crossing = {
  intro: [
    leaf('lida', 'harbour',
      'Я нашла на перилах книжку обходчика. В ней семь клеточек под отметки, все одной ширины. Башня, прачечная, сваебой, верфь, паром, ряж, мель. Мы сдали работу на семёрку, сказал вчера мастер, и сунул книжку мне. Я тогда ни за что не призналась бы, что не знаю слова «ряж». Теперь стою в воде по щиколотку, держу книжку над головой и могу наконец спросить у Ильи.',
      'I find the flood inspector’s book on the rail. Seven little boxes across it, all the same width. Tower, laundry, pile driver, yard, ferry, crib, shoal. Seven out of seven, said the master yesterday, and put the book in my hands. I’d have died before I admitted I didn’t know what a crib was. Now I’m ankle-deep, holding the book above my head, and there’s Ilya right here to ask.'),
    leaf('ilya', 'harbour',
      'Ряж — это вон та деревянная клеть с камнями. Держит напор льда, пока держат скобы. У моей лодки нос на ряж смотрит. А у башни ты что увидишь? Один фонарь. Отсюда различить можно два. Присмотрись — нижний в воде. Каждый раз, когда он распадается на полоски, под настилом двигается лёд. Ты по нему идёшь, так что посмотри на полоски, прежде чем оторвёшь ногу.',
      'The crib’s that wooden cage full of stones. Takes the weight of the moving ice as long as its iron dogs hold. My boat points her nose at it. What do you see from the tower? One lamp. Down here you can see two. Look closer. The bottom one’s in the water. Every time it breaks into strips, there’s ice shifting underneath the boards. You’re walking on those boards. Look before you lift a foot.'),
    leaf('narrator', 'harbour',
      'Откуда-то справа, совсем близко, слышится скрип лопнувшего дерева. Дора берёт карандаш за самый кончик и даёт Лиде другой конец, как если бы между ними тянулась верёвка. Сквозь листок проступает карандашный след с прошлой страницы. «Такое уже было?» — спрашивает Лида. «Это мой список покупок», — отвечает Дора. И Лиде впервые за весь вечер удаётся вдохнуть полной грудью. Впереди, на том берегу, снова мелькает рукав.',
      'Somewhere very close on the right, wood splits with a squeal. Dora takes a pencil by the point and offers Lida the other end, as if she were paying out a rope between them. A pencilled line shows through from the page before. “Has this happened before?” Lida asks. “That’s my shopping,” Dora says. For the first time all evening Lida gets a full breath. On the far bank a sleeve flashes again.')
  ],
  outro: [
    leaf('ilya', 'choice',
      'Трое тут, все на ногах. А видел кто, куда прачечный паром делся? Красный фонарь там низко, его течение тащит. На пароме мой отец. Когда руки у него заболели, я придумал ему дело — сидеть у печки, ставить чайник да греть рукавицы. Так ему и сказал, важное дело. Теперь с собой бы его на берег забрать. Он всё просил, а я же дело придумал.',
      'Three here, all on their feet. Anybody see where the laundry ferry got to? That low red light there, the current’s taking it. My father’s on the ferry. When his hands got bad, I found him a job. Sit by the stove, put the kettle on, warm our mittens. Important job, I told him. Wish I’d brought him ashore with me. He did ask. Only I’d found him this job, you see.'),
    leaf('lida', 'choice',
      'Через плечо Ильи я вижу, как красный огонь скользит мимо третьей сваи. Отсюда он такого же размера, как крошка мела у меня в кармане. Я кладу книжку на сухое место. Осталось две пустые клетки. На одной пишу «Ильин отец». На другой поставила точку и остановилась. Мы ещё не спросили, кто с ним. Бумага под карандашом мокнет, точка растёт сама.',
      'Over Ilya’s shoulder I see the red light glide past the third piling. From here it’s about the size of the chalk crumb in my pocket. I lay the book somewhere dry. Two boxes left. I write “Ilya’s father” in the first. In the other I make a dot and stop. We haven’t asked who’s with him. The paper under my pencil is getting wet. The dot grows by itself.')
  ]
};

const brake = {
  intro: [
    leaf('dora', 'choice',
      'У парома два тормоза. Короткий конец здесь, под сапогом. Дальний там, у лебёдки. На первый можно просто наступить. Со вторым когда-то справлялась чугунная гиря. Зимой её уронили в прорубь. День искали багром, потом махнули рукой. Надавишь на плиту у лебёдки, посчитай до одного и ещё постой. У неё снизу пружина. Не дождёшься, пока сядет, — ударит в пятку.',
      'Ferry has two brakes. Short end here under my boot. Far end over by the winch. This one you can tread on. The other used to have an iron weight. Somebody dropped it down a fishing hole this winter. Dragged for it a whole day, then gave up. Get a boot on that plate over there and stay on it a beat. There’s a spring underneath. Step off too soon and it’ll kick your heel.'),
    leaf('lida', 'choice',
      'Я знаю, где взять гирю. Наверху у малого колокола язык посажен на вынимающийся палец. Я сама его подгоняла целый месяц. Трижды мне мастер возвращал отливку, и трижды приходилось опиливать заново. Вес до последнего золотника помню. Его хватит, чтобы держать тормоз, как только я сойду с плиты. Илья уже полез за ним с ключом, даже не спросил, откуда занозы у меня под ногтями.',
      'I know where to find a weight. The little bell up there has a removable clapper pin. I fitted it myself. Took me a month. Three times the master handed the casting back, three times I had to start filing again. I remember its weight down to the last grain. It’ll hold the brake when I step off the plate. Ilya’s already climbing up there with a spanner. Didn’t even ask how I got the splinters under my nails.'),
    leaf('narrator', 'choice',
      'У Лиды под ладонью висит ключ от башни. Такой дают на год, вместе с койкой при литейной и раз в неделю с чистым воротничком. Мать шутит, что ни одной работнице на реке воротничок ещё ни разу не понадобился. Лида всё равно по утрам крахмалит его и разглаживает ребром ложки. Сейчас мокрый воротник прилип к шее. Снимать его некогда. Она бежит к плите.',
      'The tower key hangs against Lida’s palm. They give it to you for a year, with a bed at the foundry and a fresh collar every week. Her mother says she’s yet to meet a woman working on this river who needed a collar. Lida starches hers every morning anyway, and smooths it with the back of a spoon. Now the wet collar’s stuck to her throat. She leaves it there and runs for the brake.')
  ],
  outro: [
    leaf('ilya', 'choice',
      'Вот твой красавец. Тяжёлый, скользкий, в проушину пролезет. Как отпустишь, уйдёт под воду, без водолаза не сыщешь. Видишь там отца? Он мне чайник показывает. Пустой — значит, топить печь уже нечем. Дора с простынёй может передать ему свет с косы, там наискось видно. Мне с шестом ближе перебраться через пролом. Обоим надо по человеку на тормозе. А язык у нас один.',
      'Here’s your handsome fellow. Heavy, slippery, just fits the eye. Let go of it and it goes underwater. Take a diver to get it back. See my father showing me the kettle? Empty. Means he’s run out of stove wood. Dora can get a light to him with her sheet. She has a slantwise view from the spit. I can pole myself over the gap. Each way needs someone on a brake. We have one weight between us.'),
    leaf('dora', 'choice',
      'Бери язык в обе руки, пока не прихватило пальцы. Решай, чью дорожку откроешь. Отдашь мне — я встану наискосок и подхвачу свет полотнищем. Отдашь Илье — он перескочит тёмный промежуток с шестом, у него длинные руки. Другой останется здесь держать тормоз. Никуда я после тебя с жалобой не пойду, Лида. Но если запишешь в книгу, будто никак иначе было нельзя, вот тогда пойду.',
      'Both hands on the clapper, before your fingers freeze. Pick the crossing. Give it to me, I’ll stand across the water at an angle and catch your light on my sheet. Give it to Ilya, he can vault that dark gap with his pole. Has the reach for it. The other one stays here on the brake. I won’t go making a complaint about you, Lida. Unless you write in that book we had no choice. Then I will.')
  ]
};

const withPartner = (route, cloth, pole) => route === 'pole' ? pole : cloth;

const partner = {
  intro: route => [
    withPartner(route,
      leaf('dora', 'choice',
        'Слышала? Язык чиркнул по железу и сел. На моей простыне спал тот самый мастер, который тебя учил. Образцово по ночам чернила расплёскивает. Вон какая клякса. Давай её за ручку возьмём. Будешь знать, в каком углу мои пальцы, даже если меня целиком увидишь только с пуговицу. Выйди так, чтобы свет упал мне на полотно по диагонали. Ну как, кляксу видишь?',
        'Hear that? The clapper scraped along the iron and settled. Your own master once slept on this sheet. Very accomplished man when it comes to spilling ink in bed. Look at that blot. We’ll use it for a handle. Then you’ll know which corner my fingers are in, even when all of me looks the size of a button. Get where your light can reach me on the diagonal. Can you see my ink blot yet?'),
      leaf('ilya', 'choice',
        'Слышала? Язык чиркнул по железу и сел. Придержи шест. Знаешь, чем он хорош? Деды поперёк льда делали зазубрины: одна — считай ступня, две — колено, три — беги. И вот у тебя в руках мера, которую придумал человек, успевший добежать. Нашёл шест на чердаке, когда отец слёг. Теперь с ним перепрыгнем полынью крюком, как конь на доске. Дай фонарь, как только поравняешься со мной.',
        'Hear that? The clapper scraped along the iron and settled. Hold my pole. See those notches the old boys cut in it? One for a foot of water, two for a knee, three for run. That’s a measure made by somebody who lived to tell the tale. Found it in the loft when Father took ill. With this I can take a hooked jump across the gap, like a knight on a board. Bring the lamp within reach.')),
    leaf('lida', 'harbour',
      'В ладонях осталось что-то чёрное от моего колокола. Пробую стереть о юбку и передумываю. Неужели весь этот месяц уместился в таком маленьком пятнышке? Когда мы разойдёмся по сторонам, надо будет отдать огонь из моих рук. Мастер учил держать его возле груди. Если стекло треснет, сказал он, подолом загасишь. А как огонь отдают человеку, которому предстоит прыгнуть, он мне не показывал.',
      'There’s a black mark on my palms where I held my clapper. I start to wipe it on my skirt and think better of it. Did a whole month of work really fit in that little smudge? When we split up I’ll have to let the light out of my hands. The master taught me to hold it close against my chest. Smother it with your skirt if the glass goes, he said. He never showed me how to give it away.')
  ],
  outro: route => [
    withPartner(route,
      leaf('dora', 'harbour',
        'Вот он, тот берег! На самой верхушке полотна висит злющая ледяная сосулька. Смотри, куда она указывает. Там два человека держат лодку, один отвернулся, а второй смотрит сюда и машет обоими локтями. Всё, увидели, как миленькие! Я каждый день на бельё гляжу и только сейчас догадалась, отчего оно такое белое. Стирай сколько хочешь, всё равно ему ещё есть кого удивить.',
        'There’s the far bank! Vicious little icicle up at the very top of the sheet. See where it points? Two people holding a boat. One’s turned away. The other’s looking here and waving both elbows. Got their attention all right! I look at washing every day of my life. Never occurred to me quite what a very white thing it was. Launder it as often as you like and it can still give you a turn.'),
      leaf('ilya', 'harbour',
        'Добрался. Руки целы. Осталось только узнать, куда делся мой левый сапог. За шест не волнуйся: сел между двумя досками, когда я повернулся к тебе. Под берегом было по третью зазубрину. И знаешь, я по привычке посмотрел на башню. Первый раз в жизни искал хоть какой огонёк и увидел тебя на земле, с фонарём под курткой. Пока жив, буду сам над этим смеяться.',
        'Made it. Both hands present. All I need now is to find my left boot. Don’t worry about the pole. Wedged between two boards as I turned to you. Water was up to the third notch under that bank. Know what I did? Looked up at the tower out of habit. First time in my life I ever looked for a light up there and found you on the ground with a lantern under your coat. That’ll make me laugh for years.')),
    leaf('narrator', 'harbour',
      'На пароме наконец вспыхивает свеча. У борта на ящике сидит Ильин отец в шапке, нахлобученной на уши. Рядом стоят две женщины с корзинами. Старик сам подходит к перилам, держась за чужой рукав, и показывает Лиде три пальца. Потом соображает, что она подумает, будто это сигнал. И машет всеми десятью сразу. Ей делается смешно и так горько, что щиплет за носом.',
      'A candle comes on aboard the ferry at last. Ilya’s father sits on a box by the rail, his cap pulled over his ears. Two women with baskets stand beside him. He gets to the rail on his own feet, hanging on to somebody’s sleeve, and holds three fingers up to Lida. Then he realises she might take it for a signal and waves all ten at once. She wants to laugh. Her nose stings as if she might cry.')
  ]
};

const landing = {
  intro: route => [
    leaf('narrator', 'harbour',
      'Старик бросает на берег куль. Пахнет горелым хлебом. В куле три пары рукавиц, только что с печки, а между ними бумажка. Лида разворачивает её подбородком. «Ехать можно?» Написано крупно, с завитком у вопросительного знака. Она берёт карандаш. Ещё час назад написала бы «можно». Лида пишет «ждите света с причала», поднимает записку к огню и ждёт, пока старик с того берега прочтёт по губам.',
      'The old man tosses a bundle ashore. It smells of burnt bread. Three pairs of mittens, warm from the stove, with a scrap of paper between them. Lida unfolds it with her chin. “Can we go?” Big letters and a flourish on the question mark. She takes her pencil. An hour ago she’d have written yes. She writes “Wait for a light from the landing,” holds it to the lamp and mouths it until he’s read her lips.'),
    withPartner(route,
      leaf('dora', 'harbour',
        'Мне эти рукавицы знакомы. Летом он ими горшки из печки доставал. Прибери одну для Ильи. Видала портовые крюки? Несло баржу, снесло перекладину, и теперь они качаются как хотят. Где висит крюк, видно хорошо. Куда прилетит, гляди по тени. Дай мне минуту поднять простыню, чтобы там, у лебёдки, тоже разглядели. От дальней лампы идём к следующей, по одной. Мне больше двух рук не дали.',
        'I know those mittens. He used them all summer to lift pots off the stove. Save a pair for Ilya. Seen the cargo hooks? A barge came through, knocked the crossbeam sideways. They swing where they like now. Easy to see where a hook hangs. Its shadow tells you where it’ll land. Give me room to raise my sheet so they can see down by the winch too. One lamp at a time. I’ve only the two hands.'),
      leaf('ilya', 'harbour',
        'Запах какой! Батя думает, что хлебу положено сперва пригореть, потом уже подсохнуть. У Доры там руки голые, прибереги для неё пару. А мы пойдём под портовыми крюками. Они когда-то смирно висели. Вода привела целую баржу и перекосила на них перекладину. Теперь меняют сторону, как конь на доске. Пока разглядываешь один у себя над головой, другой может накинуть крюк с краю. Пошли зажигать причал по порядку.',
        'That smell! Father thinks bread’s supposed to burn a little before it crisps. Dora’s back there with bare hands. Keep a pair for her. We’re going under the cargo hooks. Used to be a quiet bunch. Then the river sent a barge through and knocked the crossbeam sideways. Now they change sides like a knight on a board. Watch the one overhead and another can come at you from the edge. Let’s get those dock lamps lit in order.')),
    leaf('lida', 'harbour',
      'Из-под промасленной бумаги в обходной книжке выступили буквы. Сначала я прочитала «живы». Посмотрела ещё раз, там написано «живицы». Столько-то ложек на столько-то пеньки. Совсем обычный рецепт, и вдруг мне нестерпимо хочется дожить до дня, когда самой придётся спросить, сколько ложек класть. Я пересчитываю фитили в фонаре. Хватит до утра. Так просто оказалось узнать, на что можно рассчитывать.',
      'Letters have come through the oiled paper in the inspector’s book. At first I read “alive”. It says “rosin”. So many spoonfuls to so much hemp. Just an ordinary recipe. All at once I want desperately to live long enough to ask somebody how many spoonfuls it takes. I count the wicks in the lamp. Enough to last till morning. That, at least, was an easy thing to find out.')
  ],
  outro: [
    leaf('lida', 'tower',
      'С третьей тумбы я вижу свой свет в каждом окне. Раньше решила бы, что всё сделала правильно. Сейчас видно ещё кое-что. Паром боком идёт на ряж. Канат задубел от льда, а люди на берегу не слышат друг друга за скрежетом. В башне есть большая и малая береговые сирены. Малая просит остановиться, большая просит тянуть. Такие разные голоса я различила бы во сне.',
      'From the third bollard I can see our light in every window. Earlier I’d have taken that to mean I’d done everything right. I can see something else now. The ferry’s drifting broadside into the crib. The line’s stiff with ice. People on the banks can’t hear each other over the grinding. The tower has two shore horns. The little one calls a halt. The big one calls for a pull. I could tell those voices apart in my sleep.'),
    leaf('dora', 'tower',
      'Детка, ты всё мне обещала наверх за минуту добежать. А теперь я попрошу. Поди добеги. Человеку вообще-то надо давать возможность исполнить обещание, даже если его очень хочется в эту минуту обругать. Я тоже соврала тебе сегодня. Сказала, что детей в прачечную отправила. Старшая сама вывела младших, пока я высматривала Карпа. Всё тянет сказать, будто это я сама придумала. Иди, а то разболталась я.',
      'Love, you kept offering to run up that tower in a minute. I’d like you to do it now. A person ought to get a chance to keep a promise, however much you feel like giving her a piece of your mind. I told you a lie today too. Said I’d sent the children upstairs. The eldest got the little ones out while I was looking for Karp. I do like to tell it as if I thought of it myself. Off you go.')
  ]
};

const jam = {
  intro: [
    leaf('ilya', 'tower',
      'Что до башни, ходи здесь хоть каждый день, зимой она ни звука. А сегодня послушай. Слышишь что-то круглое в конце каждого треска? Сваи под башней стоят на старом колоколе. Ещё до отца, когда его везли через реку, у саней разошёлся лёд. На отмели осела бронзовая чаша. Годами торчало одно ушко. Теперь лёд подпёр его снизу. Вся пристань подпевает ему под ногами.',
      'I could walk past the tower every day in winter and never hear a thing. Listen tonight. Hear that round sound at the end of each crack? There’s an old bell under the tower pilings. Before Father’s time, a sledge tried to cross with it. Ice gave way. The bronze bowl settled on a shoal. For years just one ear stuck up. Now the ice has got under it. Whole landing’s singing along under your feet.'),
    leaf('narrator', 'tower',
      'У подножия башни разошлись доски. Лида видит кусочек неба далеко под собой. На самом деле это вода, в ней отражается свет из двери. Потухнет свет, и глубина пропадёт из виду. Дотянуться надо до двух сирен, с разных сторон: короткий голос удержит паром от поворота, длинный поднимет тех, кто тянет канат. Вместе они смогут прижать паром к стенке, откуда до перил всего один шаг.',
      'The planks at the foot of the tower have split. Lida can see a piece of sky a long way below her. It’s water catching the light from the open door. Lose that light and the depth will disappear. There are two shore horns to reach, on opposite sides. The short voice holds the ferry steady. The long one calls the hands to the line. Between them they can bring it alongside, within a single step of the rail.'),
    leaf('lida', 'tower',
      'В детстве я стояла здесь на маминых сапогах, носок к носку. Меня спросили, зачем мне ходить в башню. Сказала, что когда я ударю в колокол, меня услышат все. Взрослые посмеялись. Я до сегодняшнего дня была уверена, что они смеются над маленькой девочкой, которую никто не хочет слушать. Теперь вот не могу вспомнить, слушала ли я сама, что они мне ответили.',
      'When I was little I stood here on my mother’s boots, toe to toe with her. They asked what I wanted with the tower. I said when I struck the bell everybody would hear me. The grown-ups laughed. Up till today I thought they were laughing at a little girl nobody ever listened to. Funny thing. Standing here, I can’t remember if I listened to anything they said back to me.')
  ],
  outro: [
    leaf('narrator', 'tower',
      'Тонкий голос на миг зависает над толстым. С берега и с парома разом хватаются за канат. Скрипит мокрая пенька. Паром трётся о сваи, и две корзины переходят из рук в руки, потом женщина в платке перешагивает на берег. Вторая бережно поправляет ей платок сзади. Даже сейчас, на этой качающейся доске, у неё находится секунда, чтобы у подруги не мёрзла шея.',
      'For a moment the thin voice hangs above the deep one. Hands from both banks take the line all at once. Wet hemp creaks. The ferry rubs against the pilings. Two baskets pass from hand to hand, then a woman with a scarf steps ashore. The other reaches out and tucks in the scarf at the back. Even here, on this pitching deck, she’s found a second to keep her friend’s neck warm.'),
    leaf('ilya', 'tower',
      'Отец крайний. Он дожидается, пока его чайник вынесут, и делает вид, будто это мы его держим. Пускай. Самое трудное теперь — перекинуть огонь через башенный пролёт и снять людей с тормозов. Если ряж двинется, им с этим железом до утра стоять. Лида, я у тебя руку издали сколько раз видел? Сотню? Я каждый раз показывал воду. Ни разу не подумал, знаешь ли ты про это.',
      'Father’s last. Waiting for someone to get his kettle ashore and pretending it’s us holding him up. Let him. Hard bit now is getting the light across the tower span so the brake hands can come off. If that crib shifts, they’ll be on the iron till morning. Lida, how many times have I raised a hand to you from down here? A hundred? Always meant the depth. Never once asked if you knew that.')
  ]
};

const tower = {
  intro: route => [
    leaf('narrator', 'tower',
      'Лёд приподнимается на вдохе и долго не опускается. Под настилом загудел затопленный колокол. С каждым толчком от него расходятся прямые гребни. На стене сохранился рисунок мастера, сделанный угольком, когда Лида училась звонить: поперёк, вдоль, передышка. На этой передышке можно пройти. Два огонька у основания башни дадут знак тем, кто наверху. Когда загорится второй, там отпустят большой канат. Вода пойдёт другим ходом.',
      'The ice draws a breath and holds it. The drowned bell begins to hum under the decking. At each jolt, straight ridges spread out from it. The master’s charcoal marks are still on the wall from Lida’s first lesson. Across, lengthways, rest. There’s room to pass in the rest. Two lamps at the base of the tower signal the hands above. When the second one catches, they’ll pay out the big rope. The water will find a different way through.'),
    withPartner(route,
      leaf('dora', 'tower',
        'Тогда смотри себе за спину. Следующий толчок пойдёт по тому следу, который ты сама оставишь. Я держу полотнище у верхней лампы. Доберётся сюда свет, я её зажгу, люди увидят и сойдут со своих мест по очереди. Если придётся ударить в колокол снизу, его треснутый бок разойдётся. Все побегут разом, включая тебя. Мы с тобой знаем теперь, когда надо дать человеку выбрать, Лида.',
        'When that happens, look behind you. The next jolt will find the track you just left. I’ll have my sheet up by the upper lamp. Send light this way and we can get it lit. The hands will see it and come off their stations one by one. You could strike the bell down here. Its cracked flank would give, and we’d all have to run together, you included. You know enough now to make that call, Lida.'),
      leaf('ilya', 'tower',
        'Тогда гляди за плечо. Новый толчок подхватит воду по следу, который ты сама оставишь. У меня шест рядом с верхней лампой. Проведём к ней свет и сможем снять людей с тормозов по очереди. Надо будет ударить в колокол снизу — ударяй. Треснет его бок. Все побежим сразу. Я отведу отца и вернусь к пролому, мне рукой махать не придётся. Ты увидишь, куда лёг шест.',
        'Look over your shoulder after that. The next jolt will find the water in your own fresh track. I’ve got my pole up by the top lamp. Get a light to it and we can bring the brake hands off one at a time. If you have to strike the bell down here, do it. Its flank will split. We’ll all have to run together. I’ll get Father clear and come back. No hand signals. You’ll see where I lay my pole.')),
    leaf('lida', 'tower',
      'Я у дверей башни. Легко было бы снова залезть наверх, оттуда и правда очень далеко видно. Сын булочника стоит с корзиной, Дора с ведром, Илья, у которого в сапоге до сих пор хлюпает вода. Я могу спросить у каждого, где ему встать, и дождаться ответа. Прежде я взяла бы верёвку. Теперь я снимаю с неё обе руки, подбираю фонарь и иду к нижней лампе.',
      'I’m at the tower door. I could climb back up. You really can see a long way from up there. The baker’s son has a basket. Dora has a bucket. Water still squelches in Ilya’s boot. I can ask each of them where they want to stand and wait to hear what they say. I used to reach for the rope. Now I lift both hands from it, pick up the lantern and make for the lower lamp.')
  ],
  outro: (route, ending) => ending === 'strike' ? [
    leaf('lida', 'tower',
      'Бью в бронзовый шов внизу, почти у собственных ног. Лёд подо мной лопается прежде, чем я слышу звук. «Бегите!» — кричу я, и в этот раз вижу, кто услышал. Илья на бегу обхватывает отца поперёк живота, женщина ловит сползшую корзину, с тормоза спрыгивают двое. Кусок бронзы уходит под воду. У ряжа проседает угол настила, куда мы собирались поставить верхний свет.',
      'I strike the bronze seam down here, nearly at my own feet. The ice gives under me before I hear the note. “Run!” I shout, and this time I see who heard. Ilya scoops his father up around the middle. A woman catches her sliding basket. Two people leap off the brake. A piece of bronze goes under. The corner of the deck where we meant to set the upper light sags into the crib.'),
    leaf('dora', 'dawn',
      'Ещё утром ты бы дала этот отбой с башни и закрыла дверь. А сейчас научилась бегать вместе со всеми. Уже неплохо. За дальним настилом теперь вплавь ходить придётся, пока не сколотим новый. Запиши это, моя хорошая. Потом дадим людям решить, чем чинить. И вот ещё что запиши. Все, кто стоял на берегу, ушли отсюда сами. Это я тебе могу подтвердить. Я их видела.',
      'This morning you’d have rung that from the tower and shut the door. Now you’ve learned to run along with the rest of us. That’s a start. We’ll have to swim out to the far decking till we build it back. Put that down, love. People can choose how to mend it later. And put something else down too. Everyone who stood on this bank left it on their own feet. I’ll sign my name to that. I saw them.')
  ] : [
    leaf('narrator', 'tower',
      'Загорается верхняя лампа. Люди на тормозах смотрят друг на друга. Сначала отпускают руки двое у реки. Дожидаются, пока у воды погаснет огонь, и только тогда сходят с верхней плиты. Никому не приходится прыгать. Под водой гудит старая бронза, но по ней уже не идут человеческие следы. Лида дважды подносит ладонь ко рту, чтобы дать команду, и оба раза успевает увидеть, что всё идёт своим чередом.',
      'The upper lamp comes on. The people at the brakes look at each other. First the two down by the river let go. The ones on the upper plate wait for the lower light to go out, then step off. Nobody has to jump. Old bronze is still humming underwater, but the footsteps have left it. Twice Lida cups a hand to her mouth to call an order. Both times she sees in time that things are going along without one.'),
    withPartner(route,
      leaf('dora', 'dawn',
        'Подержи за угол, Лида. Вот так. Мы с тобой, кажется, впервые складываем эту простыню как полагается. Я ведь думала, ты так и останешься стоять на башне и дёргать за всех за ниточки. А ты мне на косе оставила свет и ушла, даже не обернулась. Долго мне придётся привыкать к тому, что про людей иногда ошибаюсь и я. Давай сюда вторую руку, будем складывать ещё пополам.',
        'Here, hold a corner, Lida. That’s it. Think this is the first time we’ve folded this sheet the proper way. I thought you’d stay up in that tower for good, pulling everybody’s strings. Then you left the light to me out on the spit and went on. Didn’t even look back. Give me a while to get used to having been wrong about somebody myself. Your other hand, love. Once more in half.'),
      leaf('ilya', 'dawn',
        'Прислони вот сюда шест. Я по нему утром найду, где обратный ход под настилом, и покажу тем, кто будет чинить. Сколько ж вас в башне учат замечать? Уговаривал тебя отец вчера в люди пойти, я слышал, а ты говорила, что место у тебя уже есть. Я на своём пароме уже много лет тоже думаю, будто знаю всё про другой берег. Пойдём утром вместе, покажешь мне вид с башни.',
        'Lean the pole here. In daylight it’ll show me where the backwash runs under the boards. I’ll point it out to the repair crew. What do they teach you to notice up there? Heard your father yesterday telling you to go out and meet people. You said you already had a place. I’ve spent years on my ferry thinking I know the other bank too. Take me up there in the morning. Show me what you see.'))
  ]
};

function epilogue(route, ending) {
  return [
    leaf('lida', 'dawn',
      'У мастера на столе стоит чернильница с отколотым носиком. Я кладу рядом башенный ключ. «Могла бы сказать, что голос у колокола сорвало льдом», — говорит он. Я открываю его книгу и диктую, пока он пишет. Отбой дала я. Язык велела снять я. Букву «Л» можно будет прочесть, если когда-нибудь поднимут его со дна. Мастер просит к вечеру освободить койку для нового ученика. Про воротничок ничего не говорит.',
      'The master’s inkwell has a chipped lip. I put the tower key beside it. “You could say the ice took the bell’s voice,” he says. I open his book and dictate while he writes. I sounded the all-clear. I gave the word to take the clapper down. If anyone ever lifts it from the riverbed, they’ll see the crooked L. He asks me to clear out my bunk for the next apprentice by evening. Says nothing about the collar.'),
    ending === 'strike' ?
      leaf('narrator', 'dawn',
        'К полудню к перилам привязывают доску с именами тех, кто берётся заново настелить дальний причал. Первая строка оставлена пустой. Лида могла бы вписать себя звонарём. Она пишет «разбираю мокрые доски». Потом ей приносят первую, с чёрной выемкой там, где лопнул колокол. Тяжесть такая, что приходится звать второго человека. И на этот раз Лида знает, как спросить: «С какого конца тебе удобнее взяться?»',
        'At noon they tie a plank to the rail for the names of people willing to rebuild the far landing. The first line’s empty. Lida could still put herself down as bellringer. She writes “I’ll take up wet boards.” Someone brings her the first one, with a black gouge where the bell split. It’s heavy enough to need a second pair of hands. This time Lida knows what to ask. “Which end would you rather take?”') :
      leaf('narrator', 'dawn',
        'К полудню дальний причал высох. На целых досках видны два тёмных прямоугольника, где стояли лампы. Крючковый гвоздь уцелел, и мальчишки уже вешают на него свои удочки. Лида срисовывает прямоугольники в обходную книжку. Между ними остаётся свободное место. Она оставляет его так, чтобы приходящий на смену сам сходил и посмотрел, куда именно падал свет. На обороте подписывается полным именем. Места хватает.',
        'By noon the far landing has dried. Two dark rectangles mark the sound boards where the lamps stood. Even the bent nail survived. Children have hung their fishing rods on it already. Lida copies the rectangles into the inspector’s book. There’s a space between them. She leaves it for whoever comes on watch to go down and see just where the light fell. On the back she signs her name in full. There is room.'),
    withPartner(route,
      leaf('dora', 'dawn',
        'В прачечной наверху койка свободная. Правда, по пятницам к нам приходят гладить чепцы, уснуть сможешь только под разговоры. Входи после обеда, я за дверью. Как узнать, я ли это? А вот, возьми ложку. Стучи два раза быстро, третий попозже. Это я придумала ещё маленькой, когда меня из-за стола отпускали петь, а я не умела. Погоди. Давай сейчас попробуем. Я пойду на тот берег, а ты побудь здесь.',
        'There’s a spare bunk above the laundry. Women come to iron caps on Fridays. You’ll have to learn to sleep through gossip. Come after dinner. I’ll be behind the door. How will you know it’s me? Here, take the spoon. Two quick taps and leave a little room before the third. Made that up as a girl when they sent me out to sing and I couldn’t. Wait. Let’s try it. I’ll take that bank. You stay on this one.'),
      leaf('ilya', 'dawn',
        'У отца место есть у печки, если ты чайник ему уступишь. Он уже хлеб режет, жди к вечеру горелых сухарей. Я хотел сказать ещё вчера: приходи на паром помощницей. Сперва промолчал, думал, бросишь башню из жалости ко мне. Теперь вижу, умеешь сама выбирать. Паром сам себя утром не отвяжет, так что решай до завтра. А слышишь, кто там в доску ложкой стучит? Я эту женщину даже по ложке узнаю.',
        'Father’s got room by the stove if you give him charge of the kettle. He’s slicing the bread, so expect burnt toast by evening. Meant to ask you yesterday to come work the ferry with me. Kept quiet in case you left the tower out of pity. I can see you’re able to choose for yourself. Ferry won’t untie itself tomorrow morning. Think on it till then. Hear that spoon knocking on wood? I’d know that woman even by her spoon.')),
    route === 'pole' ?
      leaf('lida', 'dawn',
        'Мы с Ильёй поднимаемся на открытую галерею. Хочу показать ему вид, как обещала. Над головой пустое крепление, на ладони след от бронзы. Внизу Дора колотит ложкой по перилам. Я стучу в ответ. Раз, два. Жду перед третьим. На том берегу лодочник ударяет шестом по борту. Илья здесь, подле меня. Там, внизу, кто-то другой тоже успел услышать. Я всё ещё жду. Мы сошлись на третьем ударе.',
        'I take Ilya up to the open gallery. I promised him the view. Empty fitting overhead, a bronze stain on my palm. Down below Dora taps the rail with her spoon. I tap back. One, two. A space before the third. On the far bank a boatman knocks a pole against a gunwale. Ilya’s here beside me. Somebody else down there heard us too. I’m still waiting. On the third tap we all come in together.') :
      leaf('lida', 'dawn',
        'Я остаюсь одна под пустым гнездом колокола. На другой стороне реки Дора развешивает бельё. Там у неё, на верёвке, мелькает моё вчерашнее крахмальное горлышко, которое я всё-таки отдала в стирку. В кармане лежит её ложка. Я стучу два раза по перилам, жду перед третьим и слышу, как на том берегу Дора отложила корзину. Третий удар мы делаем вместе. Получается громче, чем я думала.',
        'I stay under the empty bell fitting. Across the river Dora’s hanging out the washing. On her line goes yesterday’s starched collar. I did give it to her to wash after all. Her spoon’s in my pocket. I tap the rail twice, wait before the third, and hear her set the basket down on the far bank. We make the third tap together. It carries further than I thought.')
  ];
}

const credits = [leaf('narrator', 'dawn', 'Колокол на двоих. Сюжетная шахматная игра. Iva Games.', 'A Bell for Two. A story told in chess moves. Iva Games.')];

const chapters = [first, laundry, crossing, brake, partner, landing, jam, tower];

export function scene(chapter, part, route, ending) {
  if (part === 'epilogue') return epilogue(route, ending);
  if (part === 'credits') return credits;
  const section = chapters[chapter]?.[part];
  return typeof section === 'function' ? section(route, ending) : section ?? [];
}
