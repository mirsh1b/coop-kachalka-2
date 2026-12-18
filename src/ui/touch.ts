const arrows={
  forward:[0,-1,'↑','Вперёд'], left:[-1,0,'←','Влево'],
  back:[0,1,'↓','Назад'], right:[1,0,'→','Вправо'],
} as const;
type Direction=keyof typeof arrows;
type Held={x:number;z:number;button:HTMLButtonElement};
export const touchMovementHTML=()=>'<nav class="gu-touch" aria-label="Движение" hidden>'+
  Object.entries(arrows).map(([name,[,,icon,label]])=>
    '<button type="button" class="touch-arrow" data-move="'+name+'" aria-label="'+label+'">'+icon+'</button>').join('')
  +'</nav>';

/** The existing movement hook accepts continuous axes. No timer and no game-action tapping here. */
export class TouchMovement {
  private held=new Map<number,Held>();
  constructor(root:HTMLElement,private input:(x:number,z:number)=>void,private enabled:()=>boolean,signal:AbortSignal){
    root.addEventListener('pointerdown',this.down,{signal});
    for(const kind of ['pointerup','pointercancel','lostpointercapture'] as const)
      window.addEventListener(kind,this.up,{signal});
    window.addEventListener('blur',this.reset,{signal});
    document.addEventListener('visibilitychange',this.reset,{signal});
    signal.addEventListener('abort',this.reset,{once:true});
  }
  private down=(e:PointerEvent)=>{
    const button=e.target instanceof Element?e.target.closest<HTMLButtonElement>('.gu-touch button[data-move]'):null;
    if(!button||!this.enabled()||e.button!==0||this.held.has(e.pointerId))return;
    const dir=button.dataset.move as Direction,step=arrows[dir];
    if(!step)return;
    e.preventDefault();
    this.held.set(e.pointerId,{x:step[0],z:step[1],button});
    try{button.setPointerCapture(e.pointerId)}catch{/* window release is still observed */}
    button.classList.add('held');
    this.send();
  };
  private up=(e:PointerEvent)=>{
    const prev=this.held.get(e.pointerId);
    if(!prev)return;
    this.held.delete(e.pointerId);
    if(![...this.held.values()].some(v=>v.button===prev.button))prev.button.classList.remove('held');
    this.send();
  };
  private send(){
    let x=0,z=0;
    for(const item of this.held.values()){x+=item.x;z+=item.z}
    const length=Math.max(1,Math.hypot(x,z));
    this.input(x/length,z/length);
  }
  reset=()=>{
    if(!this.held.size)return;
    const previous=[...this.held];
    this.held.clear();
    for(const [id,state] of previous){
      state.button.classList.remove('held');
      if(state.button.hasPointerCapture(id))state.button.releasePointerCapture(id);
    }
    this.input(0,0);
  };
}
