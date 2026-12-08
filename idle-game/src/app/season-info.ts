import type { SeasonId } from '../meta'
export const seasonInfo:Record<SeasonId,{title:string;bonus:string;icon:string;color:string}>={
 aurora:{title:'Неделя Авроры',bonus:'+15% к статам героинь Авроры · SSR Авроры выпадают вдвое чаще',icon:'faction-aurora',color:'#a9dbff'},
 abyss:{title:'Неделя Бездны',bonus:'+15% к статам героинь Бездны · SSR Бездны выпадают вдвое чаще',icon:'faction-abyss',color:'#bc9dff'},
 forge:{title:'Неделя Кузни',bonus:'+15% к статам героинь Кузни · SSR Кузни выпадают вдвое чаще',icon:'faction-forge',color:'#ffad76'},
 nebula:{title:'Неделя Туманности',bonus:'+15% к статам героинь Туманности · SSR Туманности выпадают вдвое чаще',icon:'faction-nebula',color:'#b3b0ff'},
 treasure:{title:'Неделя сокровищ',bonus:'Шанс снаряжения на обычном этапе ×2 · AFK-вещь каждые 4 ч',icon:'afk-chest',color:'#f0cf7d'},
 rift:{title:'Неделя Разлома',bonus:'Валютные награды Башни ×1,5',icon:'nav-tower',color:'#c2a4ff'},
 mind:{title:'Неделя разума',bonus:'Потолок Нейросинхрона +5 п.п. · награды тренажёров ×1,5',icon:'training-complete',color:'#8ce7d7'},
 'new-year':{title:'Новый год на корабле',bonus:'Очки Сундука за идеальный сон ×2 · 1–14 января: AFK ×2, Башня ×1,5, вход 200 💎',icon:'season-tree',color:'#efd080'},
 none:{title:'',bonus:'',icon:'nav-hq',color:'#a9dbff'},
}
