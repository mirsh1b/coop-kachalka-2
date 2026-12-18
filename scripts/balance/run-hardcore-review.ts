import {simulate,type Profile} from './sim'
const plans = [
  {name:'beginner-2.5',style:'beginner' as Profile,rates:[2.5,2.5] as const, skip:0, split:0},
  {name:'regular-3.5',style:'regular' as Profile,rates:[3.5,3.5] as const, skip:0, split:0},
  {name:'optimized-5',style:'optimizer' as Profile,rates:[5,5] as const, skip:0, split:0},
  {name:'uneven-3.5-2.5',style:'regular' as Profile,rates:[3.5,2.5] as const, skip:7, split:3},
]
for(const p of plans.filter(p=>!process.argv[2]||p.name.startsWith(process.argv[2]))){
  for(const seed of (process.env.R5_SWEEP==='1'?[111,2761,6283]:[2761])){
    try{
      const r=simulate(p.style,seed,{tapRates:p.rates,partnerSkipsEvery:p.skip,separateEverySet:p.split})
      const {minutes,byZone,taps,plannedTaps,hardSets,teamSets,restStops,reps,players,energyWaitSec,features,live,hardActiveSec,replans}=r
      console.log(JSON.stringify({profile:p.name,seed,minutes,byZone,taps,plannedTaps,hardSets,teamSets,restStops,reps,
        sharedStrength:players.every(x=>x.power===players[0].power),stations:players.map(x=>x.stations),
        energyWaitSec,features,live,hardActiveSec,replans}))
    }catch(e){console.error(JSON.stringify({profile:p.name,seed,error:e instanceof Error?e.message:String(e)}));process.exitCode=1}
  }
}
