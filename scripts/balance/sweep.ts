import {SPECS} from '../../shared/rpg'
import {simulate,type SimulationOptions} from './sim'

/** These are additional coverage cases, not changes to the three headline profiles. */
export function sweep(seed=2761) {
  const cases: {name:string;options:SimulationOptions}[]=[]
  for(let i=0;i<SPECS.length;i++)
    for(let j=i;j<SPECS.length;j++){
      const left=SPECS[i],right=SPECS[j]
      cases.push({name:left.id+' + '+right.id,options:{specs:[left.id,right.id]}})
    }
  cases.push(
    {name:'Асимметрия • партнёр пропускает каждое второе обычное повторение',options:{partnerSkipsEvery:2,separateEverySet:3,specs:['runner','lucky']}},
    {name:'Коллекционер • все предметы',options:{collectAll:true}},
    {name:'Без магазина, талантов и специализаций',options:{noUpgrades:true}}
  )
  for(const entry of cases){
    const r=simulate('regular',seed,entry.options)
    if(entry.options.collectAll&&!r.players.every(p=>p.objects===60))throw Error('Missing collectible')
    if(entry.options.partnerSkipsEvery&&!r.catchUpReps)throw Error('Catch-up never active')
    if(entry.options.specs&&!r.players.every((p,i)=>p.spec===entry.options.specs![i]))throw Error('Specialization mismatch')
    console.log(JSON.stringify({name:entry.name,minutes:r.minutes,objects:r.players.map(p=>p.objects),
      optionalMinutes:r.extraMinutes,quests:r.players.map(p=>p.quests),achievements:r.players.map(p=>p.achievements),skipped:r.skipped,catchUpReps:r.catchUpReps,peakCatchUp:Math.round(r.maxCatchUp*100)+'%'}))
  }
}
