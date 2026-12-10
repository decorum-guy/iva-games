const numbers = ['intro','choice','boss','finale'];
const names = {ru:['Последнее окно','Вес имени','Подо льдом','Другой берег'],en:['The Last Window','The Weight of a Name','Under the Ice','The Other Shore']};
const section = document.querySelector('#tracks');
numbers.forEach((slug,i)=>{
 const row=document.createElement('article'),header=document.createElement('header'),h=document.createElement('h2'),download=document.createElement('a'),player=document.createElement('audio');
 player.src='./assets/audio/'+slug+'.mp3';player.controls=true;player.preload='metadata';download.href=player.src;download.download='A Bell for Two - '+names.en[i]+'.mp3';
 player.addEventListener('play',()=>document.querySelectorAll('audio').forEach(other=>{if(other!==player)other.pause()}));header.append(h,download);row.append(header,player);section.append(row);
});
function show(lang){document.documentElement.lang=lang;const en=lang==='en';document.title=en?'Music · A Bell for Two':'Музыка · Колокол на двоих';document.querySelector('#game').textContent=en?'Back to the game':'К игре';document.querySelector('#title').textContent=en?'A Bell for Two':'Колокол на двоих';document.querySelector('#sub').textContent=en?'Original game soundtrack':'Оригинальная музыка из игры';const language=document.querySelector('#language');language.textContent=en?'Русский':'English';language.lang=en?'ru':'en';
 document.querySelectorAll('article').forEach((row,i)=>{const label=names[lang][i];row.querySelector('h2').textContent=label;row.querySelector('a').textContent=en?'Download MP3':'Скачать MP3';row.querySelector('a').setAttribute('aria-label',(en?'Download ':'Скачать «')+label+(en?'':'»'));row.querySelector('audio').setAttribute('aria-label',label)});}
show(new URLSearchParams(location.search).get('lang')==='en'?'en':'ru');document.querySelector('#language').onclick=()=>show(document.documentElement.lang==='ru'?'en':'ru');
