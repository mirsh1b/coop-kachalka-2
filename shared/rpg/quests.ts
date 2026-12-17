import type {QuestConfig,RpgPlayer,RpgWorld} from './types'
import {EXERCISES,LIFTABLES,ZONES} from './catalog'
import {gearById} from './content'
import {clamp} from './state'

function make(kind:QuestConfig['kind'],id:number,zone:number,name:string,metric:string,goal:number):QuestConfig {
  const scale=kind==='story'?34:kind==='side'?21:12
  return {kind,id:kind+id,zone,name,metric,goal,reward:ZONES[zone-1].income*scale}
}
const story = ZONES.flatMap(z=>[
  make('story',z.id*3-2,z.id,'Освойте снаряд: '+LIFTABLES[z.objects[0]-1].name,'object:'+z.objects[0],1),
  make('story',z.id*3-1,z.id,'Наберите мощь • '+z.name,'power',Math.round(z.required*.38)),
  make('story',z.id*3,z.id,z.goal,'clear:'+z.id,1)
])
const side:QuestConfig[] = [
  ...EXERCISES.map(ex=>make('side',ex.id,ex.zone,ex.name+' • 25 повторений','exercise:'+ex.id,25)),
  ...ZONES.map(z=>make('side',18+z.id,z.id,'Соберите комплект • '+z.name,'set:'+z.id,3)),
  ...ZONES.map(z=>make('side',30+z.id,z.id,'Поднимите: '+LIFTABLES[z.objects[1]-1].name,'object:'+z.objects[1],1)),
  make('side',43,1,'Купите первые перчатки','gloves',1),
  make('side',44,1,'Пять синхронных повторений','sync',5)
]
export const QUESTS=[...story,...side]

const achievements:[string,string,number,number?][] = [
  ['Я просто посмотреть','reps',1],['Кто придумал день ног?','exercise:5',25],['Две руки и две спички','exercise:1',10],
  ['Холодильник сам себя не поднимет','object:15',1,2],['Абонемент окупился','earned',1000],['Мама, я качок','level',10],
  ['Слишком широкий для двери','mass',105],['Бицепс больше головы','arms',100000],['Брат за брата','assists',3],
  ['Гравитация покинула чат','power',1e12],['Планета на бицепс','object:59',1,12],['Пропустил кардио','exercise:2',100],
  ['Поднял свой дом','object:42',1,9],['Соседи снизу недовольны','object:3',1],['Земля не такая уж и тяжёлая','clear:12',1,12],
  ['Первый пот','reps',25],['Сотня на двоих','teamReps',100],['Железная дисциплина','reps',500],['Не считаю после тысячи','reps',1000],
  ['Ничего себе разминка','reps',2500],['Почти олимпиец','reps',5000],['Рекордная планка','records',5],
  ['Без запинки','bestCombo',10],['Автопилот','bestCombo',50],['Идеальный подход','perfect',10],['Как по нотам','perfect',100],
  ['Первый крит','crits',1],['Любимчик судьбы','crits',100],['В одном ритме','sync',25],['Телепатия','sync',250],
  ['Парный дебют','coopLifts',1],['Бригада грузчиков','coopLifts',10],['Карманный чемпион','pet',1,3],
  ['Лучшие друзья','friendship',15],['Божественный союз','friendship',30],['Первый чек','purchases',1],
  ['Форма по размеру','equipped',3],['Полный комплект','equipped',9],['Легенду видно издалека','legend',1,5],
  ['Районный миллионер','earned',1e6],['Инвестор','gym',2],['Панорамный вид','gym',10],
  ['Мастер спорта','level',25],['Сверхчеловек','level',50],['Новая гравитация','level',75],['Вершина Олимпа','level',100],
  ['Школа мастерства','talents',5],['Знаю, кем хочу стать','spec',1,3],['Победители','contests',1,5],
  ['Кошмар парковщика','object:22',1,3],['Вместо эвакуатора','object:25',1,4],['Проезд бесплатный','object:29',1,5],
  ['Опоздали на поезд','object:34',1,6],['Взлёт разрешён','object:39',1,7],['Капитан, мы взлетаем','object:41',1,8],
  ['Небо уже близко','object:46',1,9],['Горы по плечу','object:49',1,10],['Невесомость','object:56',1,11],
  ['Всё попробовал','variety',18,6],['Коллекционер тяжестей','collection',60,12]
]
export const ACHIEVEMENTS=achievements.map(([name,metric,goal,zone=1],i)=>make('achievement',i+1,zone,name,metric,goal))
export function questProgress(q:QuestConfig,p:RpgPlayer,w:RpgWorld):number {
  if(q.zone>w.unlocked)return 0
  if(q.kind==='achievement'?p.achievements.includes(q.id):p.quests.completed.includes(q.id))return q.goal
  return clamp(rawProgress(q.metric,p,w),0,q.goal)
}
function rawProgress(metric:string,p:RpgPlayer,w:RpgWorld) {
  const t=p.totals, [m,id]=metric.split(':'), num=Number(id)
  switch(m){
    case 'object':return t.objects[num]||0
    case 'exercise':return t.exercises[num]||0
    case 'clear':return Number(w.completed.includes(num))
    case 'set':return p.inventory.filter(id=>gearById.get(id)?.zone===num).length
    case 'gloves':return Number(p.inventory.some(id=>gearById.get(id)?.slot==='gloves'))
    case 'legend':return Number(p.inventory.some(id=>(gearById.get(id)?.rarity??0)>=4))
    case 'equipped':return Object.keys(p.equipment).length
    case 'spec':return Number(!!p.spec)
    case 'pet':return Number(!!p.pet)
    case 'talents':return Object.keys(p.talents).length
    case 'collection':return Object.keys(t.objects).length
    case 'variety':return Object.keys(t.exercises).length
    case 'gym':return w.gymLevel
    case 'friendship':return w.friendship
    case 'teamReps':return w.teamReps
    case 'level':return p.level
    case 'power':return p.power
    case 'mass':return p.stats.mass
    case 'arms':return p.stats.arms
    default: {
      const n=t[m as keyof typeof t]
      return typeof n==='number'?n:0
    }
  }
}
export function playerTitle(p:RpgPlayer):string {
  const t=p.totals
  if(t.assists>=40)return 'Лучший страхующий'
  if((t.exercises[5]||0)>t.reps*.25)return 'Король приседаний'
  if((t.exercises[10]||0)+(t.exercises[11]||0)>t.reps*.2)return 'Любитель кардио'
  if(t.earned>=1e9)return 'Миллиардер качалки'
  if(t.reps>=100&&t.crits/t.reps>.14)return 'Везунчик вселенной'
  if(p.stats.arms>p.stats.legs*5)return 'Пропустил день ног'
  if(p.stats.back>p.stats.arms*2)return 'Ходячий холодильник'
  return 'Главный бицепс команды'
}
export const rank=(level:number)=>['Две спички','Любитель','Спортсмен','Атлет','Культурист','Сверхчеловек',
  'Гигант','Титан','Полубог','Божественный силач','Бог качалки'][Math.min(10,Math.floor(level/10))]
