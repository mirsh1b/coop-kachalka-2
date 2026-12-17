import {profiles,simulate,type Profile} from './sim'
import {sweep} from './sweep'

const seeds=process.argv.slice(2).map(Number).filter(x=>Number.isSafeInteger(x)&&x>0)
console.log('Численная модель двух игроков. Перемещения, чтение меню и реакции оценочные; не хронометраж прохождения.')
for(const seed of seeds.length?seeds:[2761]){
  if(process.argv.includes('--sweep')){sweep(seed);continue}
  for(const key of Object.keys(profiles) as Profile[]){
    const report=simulate(key,seed)
    console.log(JSON.stringify(report))
  }
}
