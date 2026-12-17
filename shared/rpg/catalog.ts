import type { ExerciseConfig,LiftableConfig,Muscle,ZoneConfig } from './types'

/** Text IDs also index art variants. The final object in a zone is always its co-op gate. */
const maps: [string,number[],number[],string,number,number][] = [
  ['Подвал дяди Васи',[1,2,3,4,5,16],[1,2,4,5,6],'Перенесите старый диван вместе',180,1],
  ['Дворовая качалка',[6,7,8,9,10,11,15],[2,3,7,8,9,14,15],'Донесите холодильник через двор',1300,3],
  ['Городской фитнес-клуб',[12,13,14,17,18,19,22],[2,4,6,10,11,12,13,17],'Вдвоём поднимите малолитражку',1e4,8],
  ['Элитный спортзал',[20,21,23,24,25],[3,4,5,6,10,12,13,17],'Выполните серию подъёмов внедорожника',1e5,20],
  ['Стадион чемпионов',[26,27,28,30,29],[4,5,6,10,11,14,16,17],'Выиграйте чемпионат и поднимите автобус',1e6,48],
  ['Промышленная зона',[31,32,33,35,34],[2,5,6,8,13,15,16,18],'Перенесите железнодорожный вагон',2e7,100],
  ['Аэропорт силачей',[38,40,39],[3,4,6,10,12,14,16,18],'Поднимите пассажирский самолёт',5e8,210],
  ['Порт гигантов',[36,37,41],[4,5,6,7,8,11,15,18],'Поднимите круизный лайнер',2e10,440],
  ['Город титанов',[42,43,44,45,47,48,46],[2,4,5,8,9,10,16,18],'Вместе поднимите небоскрёб',2e12,900],
  ['Олимпийский храм',[50,51,52,49],[3,4,6,8,12,14,17,18],'Поднимите гору Олимп',1e15,1900],
  ['Космическая качалка',[53,54,55,56],[4,5,6,10,13,15,17,18],'Вдвоём поднимите Луну',1e18,4000],
  ['Зал богов',[57,58,59,60],[4,5,6,10,13,15,17,18],'Марс • синхронизация • Земля',1e22,8400]
]
export const ZONES:ZoneConfig[] = maps.map(([name,objects,exercises,goal,required,income],i)=>({
  id:i+1,name,objects,challenge:objects[objects.length-1],exercises,goal,required,income,
  multiplier:required/maps[0][4]
}))
export const HOME:ZoneConfig = { id:0,name:'Наша качалка',objects:[],exercises:[1,2,4,5,7,10,13,16],challenge:0,
  goal:'Развивайте общий зал',required:0,multiplier:1,income:1 }
export const zoneById = (id:number):ZoneConfig => id===0 ? HOME : ZONES[id-1]

export const MUSCLES:Muscle[] = ['arms','legs','chest','back','stamina','speed']
const groups:Record<string,Muscle[]> = {
  arm:['arms'], curl:['arms','back'], press:['chest','arms','back'], squat:['legs','back'],
  pull:['back','legs','arms'], body:['chest','arms','stamina'], bar:['back','arms'],
  run:['speed','stamina','legs'], cycle:['stamina','legs','speed'], legs:['legs'],
  jump:['legs','speed'], carry:['legs','back','stamina','speed'], push:['chest','legs','arms'],
  together:['arms','legs','back','chest'], balance:['legs','chest','back','arms','stamina','speed']
}
const stations:[string,string,ExerciseConfig['mechanic'],number,number][] = [
  ['Подъём бутылок воды','arm','hold',3,.5],
  ['Сгибание рук с гантелями','arm','timing',4,2],
  ['Молотковые подъёмы','curl','rhythm',4,6],
  ['Жим штанги лёжа','press','timing',5,10],
  ['Приседание со штангой','squat','rhythm',5,12],
  ['Становая тяга','pull','timing',5,15],
  ['Отжимания','body','hold',3,20],
  ['Подтягивания','bar','rhythm',4,42],
  ['Отжимания на брусьях','body','timing',4,32],
  ['Беговая дорожка','run','move',3,1],
  ['Велотренажёр','cycle','rhythm',3,1.5],
  ['Жим ногами','legs','hold',5,36],
  ['Тяга блока','bar','timing',4,22],
  ['Прыжки с утяжелением','jump','rhythm',4,6],
  ['Переноска тяжестей','carry','move',5,12],
  ['Толкание тяжёлой платформы','push','move',5,120],
  ['Совместный жим','press','sync',4,30],
  ['Совместный подъём гиганта','balance','sync',5,1000]
]
export const EXERCISES:ExerciseConfig[] = stations.map(([name,key,mechanic,energy,weight],i)=>({
  id:i+1,name,muscles:groups[key],mechanic,energy,weight,reward:3+energy,
  zone:ZONES.find(z=>z.exercises.includes(i+1))!.id
}))

/** Beyond the starter objects, weights are game values (kg), not real-world measurements. */
const objects:[string,number,string][] = [
  ['Бутылка воды 0,5 л',.5,'arm'],['Бутылка воды 1,5 л',1.5,'arm'],['Кирпич',3,'curl'],
  ['Маленькая гантель',4,'arm'],['Арбуз',8,'press'],['Ведро воды',11,'curl'],
  ['Гиря',16,'arm'],['Большая гантель',22,'arm'],['Мешок картошки',30,'carry'],
  ['Офисное кресло',34,'press'],['Велосипед',40,'pull'],['Штанга',75,'press'],
  ['Телевизор',80,'press'],['Стиральная машина',95,'pull'],['Холодильник',120,'carry'],
  ['Старый диван',62,'carry'],['Рояль',220,'pull'],['Банкомат',350,'press'],
  ['Торговый автомат',470,'squat'],['Мотоцикл',570,'curl'],['Квадроцикл',680,'pull'],
  ['Маленький автомобиль',820,'pull'],['Седан',1400,'pull'],['Спорткар',1670,'squat'],
  ['Внедорожник',2500,'pull'],['Фургон',3100,'push'],['Пикап',4300,'pull'],
  ['Грузовик',7200,'press'],['Автобус',15000,'together'],['Трактор',11000,'push'],
  ['Экскаватор',19000,'squat'],['Бульдозер',26000,'push'],['Морской контейнер',34000,'press'],
  ['Железнодорожный вагон',110000,'carry'],['Локомотив',88000,'pull'],['Катер',6e5,'pull'],
  ['Яхта',4e6,'push'],['Небольшой самолёт',135000,'press'],['Пассажирский самолёт',420000,'together'],
  ['Огромный транспортный самолёт',350000,'squat'],['Круизный лайнер',1e8,'together'],
  ['Частный дом',1.6e8,'press'],['Девятиэтажный дом',3.3e8,'pull'],['Торговый центр',6e8,'curl'],
  ['Футбольный стадион',1.2e9,'squat'],['Небоскрёб',1e10,'together'],['Телевизионная башня',2.2e9,'press'],
  ['Целый квартал',6e9,'push'],['Гора',6e14,'together'],['Вулкан',3e11,'squat'],
  ['Остров',5e12,'pull'],['Маленький континент',2e14,'carry'],['Метеорит',1e16,'curl'],
  ['Астероид',5e17,'press'],['Космическая станция',1.2e19,'push'],['Луна',7.35e22,'balance'],
  ['Карликовая планета',8.4e22,'pull'],['Меркурий',3.3e23,'press'],['Марс',6.42e23,'together'],
  ['Земля',5.972e24,'balance']
]
export const LIFTABLES:LiftableConfig[] = objects.map(([name,weight,group],i)=>{
  const id=i+1, z=ZONES.find(zone=>zone.objects.includes(id))!, n=z.objects.indexOf(id)
  const teamOnly=z.challenge===id
  const base=z.id===1?1:ZONES[z.id-2].required*.3
  const ratio=n/(z.objects.length-1)
  const required=teamOnly ? z.required : Math.ceil(base+(z.required*.34-base)*ratio**1.3)
  const reward=Math.round((8+10*ratio)*z.income)
  const giant=z.id>=7&&!teamOnly
  // Exaggerate the fictional loads, not the strength gate. Never move a former
  // sub-gate record above its team challenge or rewrite recognisable planet masses.
  const gateWeight=objects[z.challenge-1][1]
  const heavier=giant&&id!==58&&id!==59?Math.min(weight*Math.min(3,2+(z.id-7)*.5),gateWeight*.94):weight
  return {id,name,model:id,weight:heavier>weight?Math.round(heavier):weight,zone:z.id,muscles:groups[group],required,reward,firstBonus:reward*4,coop:true,teamOnly,giant}
})
