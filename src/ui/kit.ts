/** Small, composable pieces. User-generated text is inserted only with esc()/textContent. */
export const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[ch]!));
export const clamp = (x:number,max=1) => Number.isFinite(x) ? Math.min(max,Math.max(0,x)) : 0;
const fmt = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const kilograms=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
export const kg=(v:number)=>Number.isFinite(v)?kilograms.format(v):'0';
const units = ['','K','M','B','T','Qa','Qi','Sx','Sp'];
export const n = (v:number) => {
  if(!Number.isFinite(v)) return '0';
  let i=0;
  while(Math.abs(v)>=999.995 && i<units.length-1){v/=1000; i++}
  return fmt.format(v)+units[i];
}
/** An unmet strength requirement must not display a rounded 100%. */
export const strengthGoalPercent=(ratio:number,detailed=false)=>{
  const fraction=clamp(ratio),percent=fraction*100;
  const rounded=detailed?Math.round(percent*100)/100:Math.round(percent);
  return n(fraction<1&&rounded===100?Math.min(99.99,Math.round(percent*100)/100):rounded)+'%';
};
const paths:Record<string,string> = {
  add:'M12 5v14M5 12h14', right:'m5 12h14m-7-7 7 7-7 7', back:'M19 12H5m7-7-7 7 7 7', close:'M6 6l12 12M6 18 18 6',
  tick:'m4 12 5 5L20 6', play:'M6 4v16l14-8z', people:'M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M16 4q6 3 0 6M18 14q4 1 3 6',
  player:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21q0-7 8-7t8 7', key:'M21 7a5 5 0 1 1-9-3A5 5 0 0 1 21 7M12 10l-9 9v2h4v-3h3v-3l4-4',
  setting:'M4 6h7m4 0h5M4 18h3m4 0h9M4 12h11m4 0h1M11 4v4h4V4zM7 16v4h4v-4zM15 10v4h4v-4z',
  net:'M4 20v-3m5 3v-8m5 8V8m5 12V4', link:'M8 8 5 11a5 5 0 0 0 7 7l3-3M16 16l3-3a5 5 0 0 0-7-7L9 9m-1 7 8-8',
  copy:'M3 16V4q0-1 1-1h12M9 8h11v13H9z', coin:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7l3 5-3 5-3-5Z',
  power:'M14 2 4 14h7l-1 8 10-13h-7z', shop:'M4 8h16l-1 13H5ZM8 10V7a4 4 0 0 1 8 0v3', bag:'M4 20V10a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v10H4Zm4 0v-7h8v7M9 8h6',
  chart:'M4 20v-8h3v8zM11 20V4h3v16zM18 20V8h3v12z', star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15', quest:'M4 4h16v16H4zm4 8 3 3 5-6', trophy:'M6 3h12v6a6 6 0 1 1-12 0V3zm0 2H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-4 1h8',
  pet:'M6 18q-1-2 2-5l2-2q2-2 4 0l2 2q6 7-1 7l-3-1-3 1q-3 .5-3-2M3 9l1 2M8 4l1 2M16 4l-1 2m6 3-1 2',
  menu:'M3 6h18M3 12h18M3 18h18', lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  gym:'M1 12h22M4 8v8m3-11v14M20 8v8M17 5v14', book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14', exit:'M12 4H4v16h8m-2-8h12l-5-5m5 5-5 5',
  stop:'M5 5h14v14H5Z', info:'M3 12a9 9 0 0 0 18 0 9 9 0 0 0-18 0M12 11v5m0-9v.5', dice:'M3 3h18v18H3zM8 8v.4M16 16v.4M12 12v.4M8 16v.4M16 8v.4',
};
export const icon=(name:string)=>'<svg class="gi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.star)+'"/></svg>';
export const kbd=(v:string)=>'<kbd>'+esc(v)+'</kbd>';
export const btn=(act:string,label:string,ic='',cls='',disabled=false,key='')=>'<button type="button" class="gb '+cls+'" title="'+esc(label)+'" data-do="'+esc(act)+'" '+(disabled?'disabled ':'')+'>'+(ic?icon(ic):'')+'<span>'+esc(label)+'</span>'+(key?kbd(key):'')+'</button>';
export const meter=(v:number,cls='')=>{
  const fraction=clamp(v);
  return `<span class="meter ${cls}"><i style="width:${fraction*100}%;--fill:${fraction}"></i></span>`;
};
export const logo = `<h1 class="logo" aria-label="Качалка богов">
<svg viewBox="0 0 406 155" aria-hidden="true"><defs>
<linearGradient id="silver" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#d4e4ff"/></linearGradient>
<linearGradient id="gold" x2="0" y2="1"><stop stop-color="#fff79d"/><stop offset=".48" stop-color="#ffce47"/><stop offset="1" stop-color="#ff9217"/></linearGradient>
<path id="ka" d="M0 0h15v23h4L31 0h17L32 29l17 31H31L19 37h-4v23H0z"/>
<path id="aa" fill-rule="evenodd" d="M0 60 15 0h22l15 60H35l-2-10H18l-2 10zM21 37h10l-5-24z"/>
<path id="oo" fill-rule="evenodd" d="M0 10 9 0h41l9 10v54l-9 10H9L0 64zm20 6v42h19V16z"/>
</defs><g transform="translate(24,5) skewX(-8)" fill="url(#silver)">
<use href="#ka"/><use href="#aa" x="49"/><path d="M104 0h15v23h15V0h16v60h-16V37h-21l-9-9Z"/>
<use href="#aa" x="154"/><path d="M208 60V46h6l6-46h40v60h-15V14h-11l-6 46z"/>
<use href="#ka" x="265"/><use href="#aa" x="314"/></g>
<g transform="translate(14,72) skewX(-8) scale(1.17,1)" fill="url(#gold)" fill-rule="evenodd">
<path d="M0 0h55v16H19v10h29l10 10v28L48 74H0zm19 42v16h19V42z"/>
<use href="#oo" x="64"/><path d="M129 0h56v17h-36v57h-20z"/>
<use href="#oo" x="191"/><path d="M256 0h49l9 9v20l-7 7 9 9v19l-10 10h-50zm19 15v14h20V15zm0 29v15h21V44z"/>
</g></svg></h1>`;
