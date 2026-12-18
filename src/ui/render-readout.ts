/** Reports the real 3D backing buffer without a WebGL query, GPU name lookup,
 * extra rendering or per-frame work. The HUD itself uses CSS pixels. */
export function renderReadout(canvas:HTMLCanvasElement,output:()=>HTMLElement|null,signal:AbortSignal):()=>void{
  const refresh=()=>{
    const el=output();
    if(!el)return;
    const size=`${canvas.width} × ${canvas.height}`;
    if(el.dataset.renderSize===size)return;
    el.dataset.renderSize=size;
    el.textContent=`Кадр 3D сейчас: ${size} пикс.`;
  };
  const observer=new MutationObserver(refresh);
  observer.observe(canvas,{attributes:true,attributeFilter:['width','height']});
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return refresh;
}
