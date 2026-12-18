const get=s=>document.querySelector(s), el=id=>document.getElementById(id)
const icons={
 calc:'M5 2h14v20H5z M8 6h8 M9 11h1m4 0h1M9 15h1m4 0h1M9 19h1m4 0h1',
 quote:'M5 21V3h10l4 4v7M14 3v5h5M8 11h5M8 15h2 M18 15a3 3 0 1 0 .01 6 3 3 0 1 0-.01-6M20 20l2 2',
 sale:'M4 3h16v18l-4-2-4 2-4-2-4 2zM8 8h8M8 12h8M8 16h3',
 menu:'M3 6h18M3 12h18M3 18h18',fold:'M3 4h18v16H3zM9 4v16m8-11-3 3 3 3',
 bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 3 4 0'}
const svg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
const pages={calc:'Calculadora',quote:'Recuperar cotizaciones',sale:'Recuperar ventas'}
const bar=get('.header-inner'),main=get('main'),recovery=get('.recovery-panel'),earn=get('.seller-earnings')
const sidebar=document.createElement('nav')
sidebar.id='rail'
sidebar.setAttribute('aria-label','Herramientas')
sidebar.innerHTML='<button id="fold" aria-label="Plegar menú">'+svg('fold')+'<span>Herramientas</span></button>'+Object.entries(pages).map(([key,label])=>'<button data-page="'+key+'" title="'+label+'" aria-label="'+label+'">'+svg(key)+'<span>'+label+'</span></button>').join('')
bar.closest('header').after(sidebar)
bar.insertAdjacentHTML('afterbegin','<button id="mobile-menu" aria-controls="rail" aria-expanded="false" aria-label="Menú">'+svg('menu')+'</button>')
bar.insertBefore(get('.seller-workbar'),get('.header-tools'))
bar.append(earn)
const heading=get('.page-heading')
heading.innerHTML='<h1></h1>'
const multi=el('open-multiple-sale')
multi.className='shipping-launch'
multi.title='Generar venta múltiple'
multi.setAttribute('aria-label',multi.title)
multi.setAttribute('aria-haspopup','dialog')
multi.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="14" height="14" rx="3"/><path d="M7 3h11a3 3 0 0 1 3 3v11M7 14h6m-3-3v6"/></svg><span>Múltiple</span>'
get('.quote-header-actions').append(multi)
get('.multi-entry').remove()
const dialog=get('.multi-dialog')
const choices=document.createElement('section')
choices.className='multi-choices'
const search=dialog.querySelector('[data-search]')
search.before(choices)
choices.append(search,dialog.querySelector(':scope > label'),dialog.querySelector('[data-list]'),dialog.querySelector('[data-more]'),dialog.querySelector('[data-totals]'))
dialog.querySelector('[data-fields]').insertAdjacentHTML('afterbegin','<h3>Pago y entrega</h3>')

main.prepend(heading)
heading.after(el('notice'))
const notify=el('presence-notifications')
notify.title=notify.textContent
notify.setAttribute('aria-label',notify.title)
notify.innerHTML=svg('bell')
function closeMenu(){document.body.classList.remove('menu-open');el('mobile-menu').setAttribute('aria-expanded','false')}
function show(key){
 closeMenu()
 const search=key==='sale'||key==='quote'
 get('.workspace').hidden=key!=='calc'

 el('notice').classList.toggle('search-notice',search)
 recovery.hidden=!search
 recovery.open=search
 get('.page-heading h1').textContent=key==='calc'?'Calculadora de repuestos':pages[key]
 if(search){el('recovery-type').value=key;el('recovery-type').dispatchEvent(new Event('change',{bubbles:true}))}
 for(const b of sidebar.querySelectorAll('[data-page]'))b.setAttribute('aria-current',b.dataset.page===key?'page':'false')
 window.scrollTo(0,0)
}
sidebar.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page))
el('fold').onclick=()=>{const folded=document.body.classList.toggle('folded');el('fold').setAttribute('aria-label',folded?'Expandir menú':'Plegar menú')}
el('mobile-menu').onclick=()=>el('mobile-menu').setAttribute('aria-expanded',String(document.body.classList.toggle('menu-open')))
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-open')){closeMenu();el('mobile-menu').focus()}})
document.addEventListener('click',e=>{if(!sidebar.contains(e.target)&&!el('mobile-menu').contains(e.target))closeMenu()})
new MutationObserver(()=>{if(!el('result-data').hidden&&!recovery.hidden)show('calc')}).observe(el('result-data'),{attributes:true,attributeFilter:['hidden']})
new MutationObserver(()=>{if(document.documentElement.classList.contains('calculator-locked'))show('calc')}).observe(document.documentElement,{attributes:true,attributeFilter:['class']})
show('calc')
document.body.classList.add('desk')
new ResizeObserver(()=>document.body.style.setProperty('--header-height',get('.header').offsetHeight+'px')).observe(get('.header'))
el('quote-results').addEventListener('click',e=>{if(e.target.closest('button')&&!el('result-data').hidden)show('calc')})

// Keep the existing seller field for calculations and presence.
const login=el('calculator-login'), seller=el('seller')
const badge=document.createElement('strong')
badge.id='signed-seller'
get('.seller-panel').append(badge)
function syncIdentity(){
 const actor=login.querySelector('select')
 if(!actor)return
 let saved=''
 try{saved=localStorage.getItem('calculatorAccess-actor')}catch{}
 if(saved&&Array.from(actor.options).some(o=>o.value===saved)){
   actor.value=saved
   actor.disabled=true
 }
 if(!login.hidden||!actor.value)return
 badge.textContent=actor.value
 try{localStorage.setItem('pitstop-seller',JSON.stringify({name:actor.value}))}catch{}
 if(seller.value!==actor.value&&Array.from(seller.options).some(o=>o.value===actor.value)){
   seller.value=actor.value
   seller.dispatchEvent(new Event('change',{bubbles:true}))
 }
}
new MutationObserver(syncIdentity).observe(login,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
new MutationObserver(syncIdentity).observe(seller,{childList:true})
syncIdentity()

const result=el('result-data')
function jumpTo(node){
 node.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
get('.result-top').insertAdjacentHTML('beforeend','<button type="button" id="edit-part" hidden>Editar datos ↑</button>')
el('edit-part').onclick=()=>jumpTo(get('.calculator'))
let visible=false
new MutationObserver(()=>{
 el('edit-part').hidden=result.hidden
 if(!result.hidden&&!visible)requestAnimationFrame(()=>{
   if(!result.hidden&&!get('.workspace').hidden&&el('new').getBoundingClientRect().bottom>innerHeight){
     const panel=get('.result')
     jumpTo(panel.offsetHeight>innerHeight-10?get('.discount-field'):panel)
   }
 })
 visible=!result.hidden
}).observe(result,{attributes:true,attributeFilter:['hidden']})
el('new').addEventListener('click',()=>jumpTo(get('.calculator')))
el('new').insertAdjacentHTML('beforebegin','<button type="button" id="return-part">Editar datos ↑</button>')
el('return-part').onclick=el('edit-part').onclick
