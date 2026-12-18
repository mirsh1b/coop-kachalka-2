/** Preserve the real buttons while authoritative reads change around them.
 * Reattaching even the same DOM node can end a physical press. */
const keyedBranches=['work-action','work-body','weight-select','weight-controls','weight-coach','weight-coach-grid','weight-value','press-spot-note'];
const keyOf=(node:Node)=>node instanceof Element?
  node.getAttribute('data-do')??node.getAttribute('data-stable-work')??node.getAttribute('data-work-key')??
    keyedBranches.find(k=>node.classList.contains(k)):undefined;
const attrs=(current:Element,next:Element)=>{
  for(const a of Array.from(current.attributes))if(!next.hasAttribute(a.name))current.removeAttribute(a.name);
  for(const a of Array.from(next.attributes))if(current.getAttribute(a.name)!==a.value)current.setAttribute(a.name,a.value);
};

function place(current:Element,next:ParentNode){
  const old=new Map(Array.from(current.childNodes,e=>[keyOf(e),e] as const));
  const chosen=Array.from(next.childNodes,v=>{
    const key=keyOf(v),match=key?old.get(key):undefined;
    if(match instanceof Element&&v instanceof Element&&match.tagName===v.tagName){
      attrs(match,v);
      if(v.hasAttribute('data-do')){
        if(match.innerHTML!==v.innerHTML)match.innerHTML=v.innerHTML;
      }else place(match,v);
      return match;
    }
    return v;
  });
  const kept=new Set(chosen);
  for(const v of Array.from(current.childNodes))if(!kept.has(v))v.remove();
  let cursor:ChildNode|null=current.firstChild;
  for(const v of chosen){
    if(v===cursor)cursor=cursor.nextSibling;
    else current.insertBefore(v,cursor);
  }
}

export function keepWorkActions(view:HTMLElement,html:string):boolean {
  const find=(parent:ParentNode,which:string)=>Array.from(parent.children).find(el=>el.matches(which));
  const work=find(view,'.gu-work[data-work-key]');
  const invite=find(view,'.gu-invite[data-stable-work]');
  if(!work&&!invite)return false;
  const draft=document.createElement('template');
  draft.innerHTML=html;
  const next=draft.content;
  const same=(live:Element|undefined,which:string)=>live&&keyOf(find(next,which)??next)===keyOf(live);
  if(!same(work,'.gu-work[data-work-key]')&&!same(invite,'.gu-invite[data-stable-work]'))return false;
  place(view,next);
  return true;
}
