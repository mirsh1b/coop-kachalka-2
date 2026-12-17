import type {Bonus, CoopActionState, EquipmentSlot, InventoryItem, PetConfig, Specialization, TalentConfig} from './types'
import {ZONES} from './catalog'

export const BONUSES:Record<Bonus,string> = {
  arms:'Сила рук',legs:'Сила ног',chest:'Грудь',back:'Спина',stamina:'Выносливость',speed:'Скорость',
  strength:'Рост мышц',xp:'Опыт',training:'Эффективность',energy:'Запас энергии',recovery:'Восстановление',economy:'Доход',
  luck:'Удача',critical:'Шанс крита',coop:'Сыгранность',power:'Мощь',jump:'Прыжок',tempo:'Темп',
  streak:'Комбо',discount:'Скидка',endurance:'Экономия сил',records:'Премия за рекорд',
  gym:'Доход зала',quest:'Награда за задание',rarity:'Ценные находки',critDamage:'Сила крита',fatigue:'Стойкость'
}
export const SLOTS:Record<EquipmentSlot,string> = {
  head:'Голова',shirt:'Майка',gloves:'Перчатки',belt:'Пояс',shorts:'Шорты',shoes:'Обувь',accessory:'Аксессуар',aura:'Аура',trail:'След'
}
export const RARITIES=['Обычная','Необычная','Редкая','Эпическая','Легендарная','Мифическая','Божественная','Секретная']
export const RARITY_COLORS=['#bcc7d6','#59dc97','#63afff','#b487fd','#ffd156','#ff6c73','#65f9fb','#ff91e2']
const slots:[EquipmentSlot,string,Bonus,number][] = [
  ['gloves','Перчатки','arms',1],['shoes','Кроссовки','speed',1.25],['head','Повязка','luck',1.4],
  ['belt','Пояс','back',1.15],['shirt','Майка','chest',1],['shorts','Шорты','legs',1.2],
  ['accessory','Часы','recovery',1.45],['aura','Аура','training',1.95],['trail','След','economy',1.65]
]
const sets:[string,string,number,string][] = [
  ['дяди Васи','#bd704b',0,'Собрано из старого инвентаря в подвале.'],
  ['районного чемпиона','#55b991',1,'Следы мела и запах дворового турника.'],
  ['настоящего качка','#3ba2de',2,'Достойно обложки клубного журнала.'],
  ['миллионера','#8654ed',3,'Свет в раздевалке включают при виде тебя.'],
  ['стадиона','#d74966',3,'Под гул трибун даже разминка звучит громко.'],
  ['Атланта','#f09635',4,'Закалено в цехе тяжёлого машиностроения.'],
  ['Гермеса','#63ddf2',4,'Поднимает настроение быстрее реактивной тяги.'],
  ['морского царя','#4584cf',5,'Не тонет. Проверено портовыми грузчиками.'],
  ['солнечного титана','#ffd454',5,'Оставляет блики на крышах домов.'],
  ['Олимпа','#fff2c0',6,'Личная рекомендация тренера с Олимпа.'],
  ['галактики','#ba8eff',6,'Работает даже на орбите.'],
  ['бога качалки','#fff78e',7,'Первая вещь, которой мала вся планета.']
]
export const GEAR:InventoryItem[]=sets.flatMap(([set,color,rarity,description],i)=>slots.map(([slot,label,bonus,k],j)=>{
  let name=label+' '+set
  if(slot==='head' && i>=9) name='Корона '+set
  if(slot==='shoes' && i===1) name='Тапки районного чемпиона'
  if(slot==='head' && i===3) name='Кепка миллионера'
  if(slot==='shorts' && i===0) name='Шорты дня ног'
  const value=(5+i*2+(j%3))*.01*(bonus==='luck'?.25:bonus==='training'?.65:1)
  return {id:slot+'-'+(i+1),name,slot,color,rarity,description,zone:i+1,level:Math.max(1,7*i),
    price:Math.round((1200+120*i)*ZONES[i].income*k),bonus,value,set}
}))
export const gearById=new Map(GEAR.map(item=>[item.id,item]))
export const SPECS:{id:Specialization;name:string;description:string;color:string;ability:string}[]=[
  {id:'builder',name:'Культурист',description:'+12% к росту мышц, дополнительная масса',color:'#f9a25d',ability:'Памп • +35% к силовой работе'},
  {id:'lifter',name:'Пауэрлифтер',description:'+10% к мощи, сильнее крит и становая тяга',color:'#e96875',ability:'Рывок • +25% к мощи'},
  {id:'athlete',name:'Атлет',description:'Быстрее бег, выше прыжок, выносливее ноги',color:'#5bdcd8',ability:'Разгон • быстрее тренировки'},
  {id:'runner',name:'Марафонец',description:'Меньше усталости, +18% восстановления, сильнее серии',color:'#b1ed73',ability:'Поток • без расхода энергии'},
  {id:'lucky',name:'Везунчик',description:'+16% к деньгам, выше шанс ценных находок',color:'#ffdc56',ability:'Джекпот • +75% денег'},
  {id:'coach',name:'Тренер',description:'Больше командного опыта и бонус напарнику',color:'#af97ff',ability:'Мотивация • усиливает обоих'}
]
const branches:[string,string,[string,Bonus,number][]][] = [
  ['Сила','💪',[
    ['Стальной хват','arms',.07],['Каменные бицепсы','arms',.09],['Широкая спина','back',.09],['Мощная грудь','chest',.09],
    ['Критическое повторение','critical',.025],['Тяжёлая атлетика','power',.045],['Титаническая мощь','strength',.06],['Сила Геракла','power',.075]]],
  ['Выносливость','🛡',[
    ['Дополнительная энергия','energy',.12],['Быстрое восстановление','recovery',.08],['Экономия энергии','endurance',.05],['Длинная серия','streak',.08],
    ['Сопротивление усталости','fatigue',.15],['Второе дыхание','recovery',.11],['Бесконечная тренировка','endurance',.09],['Неутомимость','fatigue',.22]]],
  ['Скорость','⚡',[
    ['Быстрый бег','speed',.06],['Сильные ноги','legs',.08],['Высокий прыжок','jump',.06],['Быстрые повторения','tempo',.035],
    ['Ускоренное обучение','xp',.09],['Ускорение после серии','streak',.08],['Реактивный спринт','speed',.08],['Сверхскорость','tempo',.05]]],
  ['Богатство','₽',[
    ['Дополнительная зарплата','economy',.07],['Скидки','discount',.045],['Бонус за рекорды','records',.2],['Дополнительные задания','quest',.15],
    ['Выгодные покупки','discount',.06],['Пассивный доход качалки','gym',.35],['Двойные награды','quest',.5],['Спортивный миллионер','economy',.13]]],
  ['Удача','🍀',[
    ['Редкие награды','rarity',.08],['Увеличение критического шанса','critical',.02],['Дополнительный опыт','xp',.07],['Удачное повторение','luck',.025],
    ['Улучшение редкости','rarity',.13],['Дополнительная награда','economy',.08],['Счастливый множитель','critDamage',.25],['Божественная удача','luck',.05]]]
]
export const TALENTS:TalentConfig[]=branches.flatMap(([branch,icon,items],b)=>items.map(([name,bonus,value],i)=>({
  id:'t'+b+'-'+i,branch,icon,name,bonus,value,cost:1+(i>=5?1:0),max:3,requires:i?'t'+b+'-'+(i-1):undefined
})))
const pets:[string,Bonus,number][]=[
  ['Хомяк-качок','arms',.1],['Кот в спортивной повязке','recovery',.15],['Пёс-тренер','coop',.12],
  ['Утка-культурист','strength',.09],['Капибара','energy',.2],['Обезьянка с гантелями','critical',.04],
  ['Панда','economy',.12],['Мини-горилла','back',.2],['Золотой хомяк','luck',.05],
  ['Облачный дракончик','xp',.15],['Космический кит','power',.08],['Маленький титан','training',.12]
]
export const PETS:PetConfig[]=pets.map(([name,bonus,value],i)=>{
  const zone=Math.max(3,i+1)
  return {id:'pet'+(i+1),name,bonus,value,zone,rarity:sets[i][2],price:Math.round((1050+i*120)*ZONES[zone-1].income)}
})
export const petLevel=(xp:number)=>Math.max(1,Math.min(10,1+Math.floor(Math.sqrt(Math.max(0,xp)/12))))
export const CONTESTS=['Максимальный вес','За минуту','Эстафета','Переноска','Толкание','Чемпионат'].map((name,i)=>({
  id:i+1,name,description:['Три самых тяжёлых подхода','Сколько повторов за минуту?','Передавайте эстафету по очереди','Пронесите груз по дорожке','Сдвиньте тяжёлую платформу','Сила, темп и синхронность'][i]
}))
export const LEAGUES=['Дворовая','Городская','Национальная','Международная','Титаническая','Божественная']
export const LEAGUE_TIERS=[5,6,7,9,10,12]
export const leagueIndex=(zone:number)=>Math.max(0,LEAGUE_TIERS.filter(tier=>zone>=tier).length-1)
const RIVALS=['Ваша пара','Стальные тапки','Банда блинов','Два Атланта']
export function standings(c:CoopActionState){
  return c.scores.map((score,i)=>({name:RIVALS[i],score,own:i===0}))
    .sort((a,b)=>b.score-a.score||Number(a.own)-Number(b.own))
    .map((row,i)=>({...row,place:i+1}))
}
export const EVENTS=['Двойные деньги','Двойной опыт','Золотая тренировка','День ног','День рук','Безграничная энергия',
  'Счастливая минута','Командный марафон','Антигравитация','Время рекордов','Скидки в магазине','Энергия титанов',
  'Фестиваль питомцев','Братская тренировка','Благословение богов'].map((name,i)=>({
    id:i+1,name,description:['Доход ×2','Опыт ×2','+30% к тренировкам','+50% к ногам','+50% к рукам','Повторы не расходуют энергию',
      'Выше шанс критического повтора','Больше опыта дружбы','Легче подъём предметов','Утроенная премия за рекорд',
      'Экипировка дешевле на 25%','Ускоренное восстановление','Опыт питомца ×3','Тренируйтесь рядом: ещё +20%',
      '+15% к общей мощи'][i]
  }))
export const FRIENDSHIP_REWARDS:[number,string][]=[
  [1,'Совместные тренировки'],[3,'+10% опыта рядом'],[5,'Улучшенная страховка'],[7,'Совместный спринт'],
  [10,'Второе дыхание'],[12,'Телепортация к другу'],[15,'+25% командных наград'],[18,'Передача силы'],
  [20,'Сила братства'],[22,'Шире окно синхронизации'],[25,'Золотая аура'],[28,'Больше командной мощи'],[30,'Божественное объединение']
]
export const GYM_UPGRADES=['Скамейка и гантели','Новый пол и плакаты','Свет и зеркала','Шкафчики','Кардиозона',
  'Зона отдыха','Полка трофеев','Золотые статуи','Неоновая вывеска','Панорамный зал']
