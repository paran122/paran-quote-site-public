/* 홈페이지 사례(2026-11-14): 인트라넷에서 고친 내용을 저장 즉시 보여 준다. 두 가지를 따로 관리한다.
   · 서비스별 사례(사진 위주) /api/store/cases?kind=cases → site_public_service_cases()
       서비스 상세 화면의 작업 사례 줄을 게시된 사례로 바꿈. 없거나 못 읽으면 빌드에 들어 있는 사례 그대로
   · 진행 사례(블로그)  ?kind=posts → 목록,  ?kind=post&slug= → 글 하나 (site_public_posts)
   (운영 사이트 Next.js 의 src/app/api/store/cases/route.ts. 초안 서버 함수 service-store.js 에도 ?action= 으로 같은 것이 있음)
       /work/ 목록 맨 앞에 글 카드, /work/p/<주소이름> 에 글 본문과 [이 구성으로 견적 담기]
       운영 사이트는 글 본문·머리 정보·구조화 데이터를 서버가 넣어 보냄(src/app/work/p/[slug]/route.ts, data-ssr).
       그때 이 스크립트는 견적 구성 칸([data-case-quote])만 채움. 예전 주소 /work/p/?c= 는 새 주소로 옮김
   글자는 모두 escape/textContent 로만 넣는다(HTML 실행 없음).
   다른 스크립트(service-detail·booklet-cases)는 window.paranCasesReady 가 끝난 뒤 사례 줄을 묶는다. */
(()=>{'use strict';
const API='/api/store/cases?kind=',WAIT=5000;
// 이 스크립트와 같은 판(?v=)의 CSS. 서비스 상세는 CSS 를 안 불러 두므로 필요할 때 붙임
const VER=((document.currentScript&&document.currentScript.src)||'').match(/\?v=[\w]+/)?.[0]||'';
const STORE='https://aiarnrhftmuffmcninyl.supabase.co/storage/v1/object/public/site-cases/';
const ROLE={design:'디자인',mock:'목업',site:'현장 사진'};
const ARROW='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// DB 경로는 늘 'svc/…' 또는 'post/…'(SQL CHECK). '/'·http 로 시작하는 값은 시험 데이터용으로 그대로 씀
const url=p=>/^(https?:)?\//.test(p)?p:STORE+String(p).split('/').map(encodeURIComponent).join('/');
// 목록·카드용 작은 사진(Supabase 이미지 변환, 자르지 않음)
const thumb=(p,w=640)=>/^(https?:)?\//.test(p)?p:STORE.replace('/object/','/render/image/')+String(p).split('/').map(encodeURIComponent).join('/')+`?width=${w}&resize=contain&quality=80`;
const local=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
// 로컬 미리보기(정적 서버)에는 함수가 없음. ?cases=<폴더 주소> 로 시험 데이터(cases.json, posts.json, post-<주소이름>.json)를 줄 수 있음
const test=new URLSearchParams(location.search).get('cases');
function get(kind,slug){
 const src=test?`${test.replace(/\/$/,'')}/${kind==='post'?'post-'+slug:kind}.json`:local?null:API+kind+(slug?'&slug='+encodeURIComponent(slug):'');
 if(!src)return Promise.resolve(null);
 const ctl='AbortController' in window?new AbortController():null,t=setTimeout(()=>ctl&&ctl.abort(),WAIT);
 return fetch(src,{signal:ctl?.signal,headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():null).then(d=>Array.isArray(d)?d:Array.isArray(d?.items)?d.items:null).catch(()=>null).finally(()=>clearTimeout(t));
}
const path=location.pathname,pageId=(path.match(/^\/services\/([a-z0-9-]+)\/?$/)||[])[1];
const onWork=/^\/work\/?$/.test(path),onPost=/^\/work\/p(\/[a-z0-9-]+)?\/?$/.test(path);
// 글 주소: 운영은 /work/p/<주소이름>(서버가 그림), 로컬 정적 미리보기는 /work/p/?c=<주소이름>
const postHref=slug=>local||test?'/work/p/?c='+encodeURIComponent(slug):'/work/p/'+encodeURIComponent(slug);
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn):fn();

// ---- 서비스 상세: 작업 사례 줄 바꾸기 (다른 스크립트가 묶기 전에) ----
window.paranCasesReady=(pageId?get('cases'):Promise.resolve(null)).then(list=>{
 const rows=(list||[]).filter(c=>c.service===pageId&&c.files?.length);if(!rows.length)return;
 if(pageId==='booklet')return booklet(rows);
 const root=document.querySelector('.sv-cases .sv-row');if(!root)return;
 const paper=root.querySelector('.sv-cover.is-paper')?' is-paper':'';
 root.innerHTML=rows.map((c,n)=>{
  const items=c.files.map(f=>({src:url(f.path),caption:paren([ROLE[f.role],f.caption]),alt:f.caption||c.title+' '+ROLE[f.role]}));
  const facts=[['발주',c.client],['연도',c.year?String(c.year):'']].filter(x=>x[1]);
  const payload={title:c.title,kind:c.note||'',facts,items};
  const count=items.length>1?`<span class="sv-count">사진 ${items.length}</span>`:'';
  return `<li><button type="button" class="sv-card" data-i="${n}" data-case='${esc(JSON.stringify(payload))}' aria-haspopup="dialog" aria-label="${esc(c.title)} 사진 크게 보기"><span class="sv-cover${paper}"><img src="${esc(items[0].src)}" alt="${esc(items[0].alt)}" width="640" height="480" loading="${n<3?'eager':'lazy'}" decoding="async">${count}<span class="sv-open" aria-hidden="true">크게 보기</span></span><span class="sv-meta"><strong>${esc(c.title)}</strong></span></button></li>`;
 }).join('');
 const prog=document.querySelector('.sv-cases .sv-prog');if(prog)prog.innerHTML='<i></i>'.repeat(rows.length);
}).catch(()=>{});

function booklet(rows){
 const row=document.querySelector('#booklet-cases .case-row');if(!row)return;
 const books=rows.map(c=>{const cover=c.files.find(f=>f.role==='mock')||c.files[0];
  const pages=[...c.files.filter(f=>f.role==='design'),...c.files.filter(f=>f.role!=='design')].filter(f=>f!==cover).map(f=>url(f.path));
  return {c,data:{title:c.title,kind:c.note||'',year:c.year?String(c.year):'',size:'',pages:'',cover:url(cover.path),inner:pages.slice(0,24),back:''}}});
 row.innerHTML=books.map((b,n)=>`<li><button type="button" class="case-card" data-case="${n}" data-book='${esc(JSON.stringify(b.data))}' aria-haspopup="dialog" aria-label="${esc(b.c.title)} 내지 보기"><span class="case-cover"><img src="${esc(b.data.cover)}" alt="" width="460" height="650" loading="lazy" decoding="async"><span class="case-open" aria-hidden="true">내지 보기</span></span><span class="case-meta"><strong>${esc(b.c.title)}</strong></span></button></li>`).join('');
 const prog=document.querySelector('#booklet-cases .case-prog');if(prog)prog.innerHTML='<i></i>'.repeat(books.length);
}

// ---- 진행 사례 목록 ----
function workList(list){
 const grid=document.querySelector('[data-cases-live]');if(!grid||!list?.length)return;
 // 운영 사이트는 서버(work-list)가 이미 카드를 넣어 보냄
 if(grid.hasAttribute('data-cases-ssr'))return;
 const key=s=>String(s||'').replace(/\s+/g,''),seen=new Set(list.map(c=>key(c.title)));
 const cards=[...grid.children],shown=list.filter(c=>c.cover);
 cards.forEach(a=>{const h=a.querySelector('h2,h3');if(h&&seen.has(key(h.textContent)))a.hidden=true});
 const tpl=cards[0],meta=c=>paren([c.client,c.date]);
 // 기본 틀(.case-card)이 아니면(테마 레이아웃) 첫 카드를 본으로 복사해 사진·글·주소만 바꿈
 if(!tpl||tpl.classList.contains('case-card')){grid.insertAdjacentHTML('afterbegin',shown.map(c=>`<article class="case-card is-live"><a href="${esc(postHref(c.slug))}"><img src="${esc(thumb(c.cover,800))}" alt="${esc(c.title)} 사례" width="700" height="460" loading="lazy" decoding="async"><span>${esc(meta(c))}</span><h3>${esc(c.title)} ${ARROW}</h3>${c.summary?`<p>${esc(c.summary)}</p>`:''}</a></article>`).join(''));return}
 shown.slice().reverse().forEach(c=>{const n=tpl.cloneNode(true);n.hidden=false;n.classList.add('is-live');const img=n.querySelector('img');if(img){img.src=thumb(c.cover,800);img.alt=c.title+' 사례';img.removeAttribute('srcset')}
  const h=n.querySelector('h2,h3');if(h)h.textContent=c.title;const s=n.querySelector('span:not(.text)');if(s)s.textContent=meta(c);
  const p=n.querySelector('p');if(p){if(c.summary)p.textContent=c.summary;else p.remove()}
  n.querySelectorAll('a').forEach(a=>{a.href=postHref(c.slug);a.removeAttribute('target');a.removeAttribute('rel')});grid.prepend(n)});
}

// ---- 진행 사례 글 ----
function b64(json){return btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
// 글 블록: 빈 줄은 문단, 줄바꿈은 <br>. 모두 escape 뒤에 만듦
const paras=t=>String(t||'').trim().split(/\n{2,}/).map(x=>`<p>${esc(x).replace(/\n/g,'<br>')}</p>`).join('');
// 사진 대체 문구: 사진마다 쓴 alt → 묶음 설명 → 제목 + 순번 (서버 casePosts.ts altOf 와 같게)
const altOf=(c,f,cap,n)=>String(f?.alt||'').trim()||String(cap||'').trim()||`${c.title} 사진 ${n}`;
// 견적 구성 계산(아래 큰 칸·옆 고정 칸·폰 아래 막대가 함께 씀). 카탈로그는 한 번만 받음
let CAT=null;
async function quoteData(c){
 CAT=CAT||fetch('/assets/catalog.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
 const cat=await CAT,P=id=>cat.find(p=>p.id===id),Q=window.ParanQuote;
 // 빠진 옵션은 장바구니와 같은 기본값으로 채워 계산(장바구니 금액과 같게)
 const lines=(c.quote||[]).filter(q=>P(q.serviceId)).map(q=>{const p=P(q.serviceId),options=Object.fromEntries(p.options.map(o=>[o.key,q.options?.[o.key]??o.defaultValue??o.values?.[0]??'']));let price=0;
  try{const e=Q?.estimate(p,options,q.design||1,q.qty||1);price=e?.total?Math.round(e.total):0}catch{}
  const picked=p.options.filter(o=>options[o.key]&&options[o.key]!=='해당 없음').slice(0,3);
  const spec=picked.map(o=>paren(String(options[o.key]).split(' · '))).join(', ');
  // 옆 칸용 짧은 사양: 크기·받는 방법은 빼고(사례 실제 크기와 다를 수 있어 오해), 의뢰 범위가 먼저
  const short=p.options.filter(o=>options[o.key]&&options[o.key]!=='해당 없음'&&!/size|크기|delivery|받는/i.test(o.key+' '+(o.label||''))).slice(0,3).map(o=>String(options[o.key]).split(' · ')[0]);const shortText=paren(short);
  return {p,q:{...q,options},price,spec,short:shortText}});
 if(!lines.length)return null;
 // 참고 금액은 글에서 켠 경우만(사례 규격이 홈페이지 선택지와 달라 금액이 실제와 다를 수 있음)
 const show=!!c.show_price,total=lines.reduce((a,l)=>a+l.price,0),unpriced=lines.some(l=>!l.price);
 const caseSpec=(c.overview||[]).find(r=>/^규격/.test(String(r?.k||'').trim()))?.v||'';
 const href='/cart/#add='+b64(JSON.stringify({from:c.slug,items:lines.map(l=>({serviceId:l.p.id,options:l.q.options,design:l.q.design||1,qty:l.q.qty||1}))}));
 return {lines,show,total,unpriced,caseSpec,href};
}
// 금액: 글에서 '참고 금액 보이기'를 켠 경우만 금액. 아니면 장바구니에서 바로 확인한다고 안내(장바구니는 홈페이지 기준 금액을 보여 줌)
const priceLine=d=>!d.show?'담으면 홈페이지 기준 금액이 바로 나옵니다. 사례와 다른 규격은 상담 때 조정합니다.':d.total?`참고 금액 <b>${d.total.toLocaleString('ko-KR')}원</b>${d.unpriced?' + 상담 항목':''} <small>(부가세 포함, 담으면 장바구니에서 바로 확인)</small>`:'담으면 홈페이지 기준 금액이 바로 나옵니다.';
// 담는 사양 한 줄: 홈페이지 선택지 사양 + 디자인 종류 수 + 제작 수량
// 가운뎃점으로 잇지 않는다: 앞의 것이 주된 말, 뒤의 것은 괄호 안 부연 (2026-12-09)
const paren=a=>{const[x,...r]=a.filter(Boolean);return x?(r.length?`${x} (${r.join(', ')})`:x):''};
const qtyText=l=>paren([(l.q.qty||1)>1?`${Number(l.q.qty).toLocaleString('ko-KR')}부`:'',(l.q.design||1)>1?`디자인 ${l.q.design}종`:'']);
const putText=l=>[l.spec,qtyText(l)].filter(Boolean).join(', ');
const CONSULT=`<a class="text-link case-consult-link" href="/request/?mode=consult">다른 사양으로 상담하기 ${ARROW}</a>`;
function quoteHtml(d){
 if(!d)return '';
 const {lines,show}=d,what=lines.length===1?`${lines[0].p.name} 구성을`:`${lines.length}가지 구성을`;
 return `<section class="wrap case-quote" aria-labelledby="case-quote-h"><div><h2 id="case-quote-h">이 사례 구성으로 견적 받기</h2><p>파란이 이 사례에서 맡은 ${esc(what)} 홈페이지 선택지 중 가장 가까운 사양으로 장바구니에 담습니다. 담은 뒤 수량·사양을 바꿀 수 있습니다.</p>
   <ul>${lines.map(l=>`<li><b>${esc(l.p.name)}</b>${l.q.label?` <span>${esc(l.q.label)}</span>`:''}<small>담는 사양: ${esc(putText(l))}</small>${show?`<em>${l.price?l.price.toLocaleString('ko-KR')+'원':'상담 후 확정'}</em>`:''}</li>`).join('')}</ul>
   ${d.caseSpec?`<p class="case-spec-note">실제 사례 규격은 <b>${esc(d.caseSpec)}</b>입니다. 같은 규격이 필요하면 담은 뒤 바꾸거나 상담 때 말씀해 주세요.</p>`:''}
   <p class="case-total">${priceLine(d)}</p></div>
   <div class="case-actions"><a class="button primary" data-case-cart href="${esc(d.href)}">담고 장바구니로 가기</a>${CONSULT}</div></section>`;
}
// 서비스 상세의 '견적 구성하기' 칸처럼 늘 보이는 견적 칸: PC는 오른쪽 고정, 폰은 화면 아래 막대.
// 글 끝 큰 견적 칸이 화면에 들어오거나 지나가면 둘 다 숨김(같은 버튼 두 번 X). 숨길 때는 inert 로 키보드 초점도 막음
function setOff(el,off){el.classList.toggle('is-off',off);if(off)el.setAttribute('inert','');else el.removeAttribute('inert')}
function mountRail(d){
 const box=document.querySelector('[data-case-view]')||document.body;
 // 글 맨 위(제목)부터 따라다니게 글 전체를 왼쪽 칸으로 감쌈
 const art=document.querySelector('[data-case-view] article.post');if(!d||!art)return;
 // 서버가 틀(.post-layout)과 빈 칸을 미리 보냈으면 그 칸을 채운다(나중에 끼워 넣으면 글이 밀림). 없으면 예전처럼 만든다
 let lay=document.querySelector('.post-layout'),aside=lay&&lay.querySelector('.case-rail[data-rail-empty]');
 if(lay&&!aside)return;
 if(!lay){lay=document.createElement('div');lay.className='post-layout';art.before(lay);lay.append(art)}
 if(aside){aside.removeAttribute('data-rail-empty');aside.removeAttribute('aria-hidden')}else aside=document.createElement('aside');
 aside.className='case-rail';aside.setAttribute('aria-labelledby','case-rail-h');
 // 짧게: 서비스·수량, 사양 한 줄, 버튼. 실제 사례 규격·긴 설명은 글 끝 큰 칸에
 aside.innerHTML=`<h2 class="case-rail-h" id="case-rail-h">이 사례 구성</h2><ul>${d.lines.map(l=>`<li><p class="case-rail-row"><b>${esc(l.p.name)}</b><span>${esc(qtyText(l))}</span></p><small>${esc(l.short)}</small></li>`).join('')}</ul><a class="button primary" href="${esc(d.href)}">담고 장바구니로 가기</a><p class="case-rail-note">${d.show&&d.total?`참고 금액 ${d.total.toLocaleString('ko-KR')}원`:'담은 뒤 금액이 바로 나옵니다.'}</p>${CONSULT}`;
 if(!aside.parentNode)lay.append(aside);
 const bar=document.createElement('aside');bar.className='case-bar';bar.setAttribute('aria-label','이 사례 구성 담기');
 const names=[...new Set(d.lines.map(l=>l.p.name))],sub=names.slice(0,3).join(', ')+(names.length>3?' 등':'');
 bar.innerHTML=`<span><b>이 사례 구성 ${d.lines.length}개</b><small>${esc(sub)}</small></span><a class="button primary" href="${esc(d.href)}">담고 장바구니로</a>`;
 // 사이트 버튼 모양이 .paran-content 안에서만 적용되므로 그 안에 붙임(position:fixed 라 위치는 화면 기준)
 (box.closest('.paran-content')||document.body).append(bar);document.body.classList.add('has-case-bar');
 const big=document.querySelector('[data-case-quote] .case-quote');
 if(big){let t=0;const check=()=>{t=0;const off=big.getBoundingClientRect().top<innerHeight*.8;if(bar.classList.contains('is-off')!==off){setOff(bar,off);setOff(aside,off)}};
  const on=()=>{if(!t)t=requestAnimationFrame(check)};addEventListener('scroll',on,{passive:true});addEventListener('resize',on);check()}
}
async function postView(){
 const box=document.querySelector('[data-case-view]');if(!box)return;
 const qs=new URLSearchParams(location.search).get('c')||'',seg=(path.match(/^\/work\/p\/([a-z0-9-]+)\/?$/)||[])[1]||'';
 // 예전 주소(/work/p/?c=)로 들어오면 새 주소로(운영만)
 if(!seg&&qs&&!local&&!test){location.replace(postHref(qs));return}
 const slug=seg||qs,ssr=box.dataset.ssr;
 if(ssr==='missing')return;
 // 서버가 넣어 둔 글 데이터(#case-data)가 있으면 그것으로 견적 칸만 그림(미리보기 초안 포함)
 if(ssr&&ssr===slug){let c=null;try{c=JSON.parse(document.getElementById('case-data')?.textContent||'null')}catch{}
  if(!c){const l=await get('post',slug);c=l?.[0]}
  if(c){const d=await quoteData(c),q=box.querySelector('[data-case-quote]');if(q)q.innerHTML=quoteHtml(d);mountRail(d)}return}
 const list=slug?await get('post',slug):null,c=list?.[0];
 if(!c){box.innerHTML=`<section class="page-intro wrap"><h1>사례를 찾을 수 없습니다.</h1><p>${list?'주소가 바뀌었거나 게시가 내려간 사례입니다.':'사례 정보를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'}</p><a class="button primary" href="/work/">진행 사례 전체 보기 ${ARROW}</a></section>`;return}
 document.title=c.title+' | 파란컴퍼니';
 const md=document.querySelector('meta[name="description"]');if(md&&c.summary)md.setAttribute('content',c.summary);
 const facts=[['발주',c.client],['일정',c.date],['장소',c.venue]].filter(x=>x[1]),qd=await quoteData(c);
 const F=c.files||{},img=id=>F[id];let n=0;const faqs=[];
 const body=(c.body||[]).map(b=>{
  if(b.t==='h')return b.text?`<h2>${esc(b.text)}</h2>`:'';
  if(b.t==='p')return paras(b.text);
  if(b.t==='faq'){if(String(b.q||'').trim()&&String(b.a||'').trim())faqs.push(`<div class="post-faq-item"><h3>${esc(b.q)}</h3>${paras(b.a)}</div>`);return ''}
  if(b.t==='img'){const fs=(b.files||[]).map(id=>({f:img(id),n:++n})).filter(x=>x.f);if(!fs.length)return '';
   return `<figure class="post-photos n${Math.min(fs.length,3)}">${fs.map(({f,n})=>`<a href="${esc(url(f.path))}" target="_blank" rel="noopener"><img src="${esc(url(f.path))}" alt="${esc(altOf(c,f,b.caption,n))}" ${f.w?`width="${f.w}" height="${f.h}"`:''} loading="lazy" decoding="async"></a>`).join('')}${b.caption?`<figcaption>${esc(b.caption)}</figcaption>`:''}</figure>`}
  return '';}).join('');
 box.innerHTML=`<article class="post">
  <header class="wrap post-head"><a class="text-link back" href="/work/">← 진행 사례</a><h1>${esc(c.title)}</h1>${c.summary?`<p class="post-lead">${esc(c.summary)}</p>`:''}
   ${facts.length?`<dl class="case-facts">${facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`:''}</header>
  ${c.cover?`<div class="wrap case-hero"><img src="${esc(url(c.cover))}" alt="${esc(String(c.cover_alt||'').trim()||c.title+' 대표 사진')}" width="1400" height="900" decoding="async"></div>`:''}
  <div class="wrap post-body">${body}${faqs.length?`<section class="post-faq" aria-labelledby="post-faq-h"><h2 id="post-faq-h">자주 묻는 질문</h2>${faqs.join('')}</section>`:''}</div></article>
  <div data-case-quote>${quoteHtml(qd)}</div>
  ${(c.quote||[]).length?'':`<section class="wrap"><div class="callout"><h2>비슷한 결과물이 필요하신가요?</h2><p>필요한 서비스만 골라 상담하세요. 사양과 수량을 정하면 견적을 안내합니다.</p><a class="button primary" href="/request/?mode=consult">상담 요청하기 ${ARROW}</a></div></section>`}`;
 mountRail(qd);
}

// ---- 서비스 상세: 이 서비스로 진행한 사례 글 (FAQ 앞) ----
function servicePosts(list){
 const rows=(list||[]).filter(c=>c.cover&&(c.services||[]).includes(pageId)).slice(0,6);if(!rows.length)return;
 const before=document.querySelector('[data-detail-kind="faq"]');if(!before||document.querySelector('.svc-posts'))return;
 if(!document.querySelector('link[href*="site-cases_1.0.css"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='/assets/site-cases_1.0.css'+VER;document.head.append(l)}
 const sec=document.createElement('section');sec.className='svc-posts';sec.setAttribute('aria-labelledby','svc-posts-h');
 sec.innerHTML=`<div class="svc-posts-in"><h2 id="svc-posts-h">이 서비스로 진행한 사례</h2><ul>${rows.map(c=>`<li><a href="${esc(postHref(c.slug))}"><span class="svc-post-img"><img src="${esc(thumb(c.cover))}" alt="${esc(String(c.cover_alt||'').trim()||c.title+' 사례')}" loading="lazy" decoding="async"></span><strong>${esc(c.title)}</strong>${c.summary?`<small>${esc(c.summary)}</small>`:''}</a></li>`).join('')}</ul><a class="svc-posts-all" href="/work/">진행 사례 전체 보기 ${ARROW}</a></div>`;
 before.before(sec);
}

if(onWork)get('posts').then(list=>ready(()=>workList(list)));
if(pageId)get('posts').then(list=>ready(()=>servicePosts(list)));
// ---- 사진 크게 보기: PhotoSwipe 5.4.4 (MIT, /assets/vendor) ----
// 처음 누를 때만 불러온다. 사진 크기를 미리 알 수 없어, 누른 사진은 재고 나머지는 작은 사진 비율로 잡았다가 불러온 뒤 바로잡는다.
const PSW={js:'/assets/vendor/photoswipe_5.4.4.umd.min.js',css:'/assets/vendor/photoswipe_5.4.4.css'};
const ZOOM={busy:false,ignorePop:false,open:zoomOpen};
let pswLoad=null;
function loadPsw(){return pswLoad||(pswLoad=new Promise((ok,no)=>{const l=document.createElement('link');l.rel='stylesheet';l.href=PSW.css;document.head.append(l);
 const st=document.createElement('style');st.textContent='.pswp{--pswp-bg:#0d0d10;font-family:inherit}.pswp img{max-width:none!important;max-height:none!important}.pswp__paran-cap{position:absolute;left:0;right:0;bottom:0;margin:0;padding:28px 16px calc(14px + env(safe-area-inset-bottom));text-align:center;font-size:14px;line-height:1.5;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.66));pointer-events:none;word-break:keep-all}.pswp__paran-cap[hidden]{display:none}.pswp__counter{font-variant-numeric:tabular-nums}';document.head.append(st);
 const s=document.createElement('script');s.src=PSW.js;s.onload=()=>window.PhotoSwipe?ok(window.PhotoSwipe):no(new Error('PhotoSwipe'));s.onerror=()=>{pswLoad=null;l.remove();st.remove();s.remove();no(new Error('load'))};document.head.append(s)}))}
function sizeOf(src){return new Promise(ok=>{const im=new Image();let done=false;const fin=v=>{if(!done){done=true;ok(v)}};im.onload=()=>fin(im.naturalWidth>1?[im.naturalWidth,im.naturalHeight]:null);im.onerror=()=>fin(null);setTimeout(()=>fin(null),2500);im.src=src})}
// items: [{src, alt, cap, el(같은 사진의 작은 img)}]. appendTo: 열려 있는 dialog 안에서 쓸 때 그 dialog. onClose(마지막 번호)
async function zoomOpen({items,index=0,appendTo,onClose}){
 if(ZOOM.busy||!items||!items.length)return null;ZOOM.busy=true;
 let PS,first;try{[PS,first]=await Promise.all([loadPsw(),sizeOf(items[index].src)])}catch(e){ZOOM.busy=false;throw e}
 const data=items.map(it=>{const e=it.el,r=e&&e.naturalWidth>1?e.naturalHeight/e.naturalWidth:.75;return {src:it.src,width:1600,height:Math.round(1600*r),alt:it.alt||'',cap:it.cap||''}});
 if(first){data[index].width=first[0];data[index].height=first[1];data[index].sized=true}
 const p=new PS({dataSource:data,index,appendToEl:appendTo||document.body,bgOpacity:.94,showHideAnimationType:'fade',wheelToZoom:true,loop:data.length>2,closeTitle:'닫기',zoomTitle:'확대',arrowPrevTitle:'이전 사진',arrowNextTitle:'다음 사진',errorMsg:'사진을 불러오지 못했습니다.',indexIndicatorSep:' / ',paddingFn:vp=>({top:60,bottom:vp.x<600?84:72,left:0,right:0})});
 p.on('uiRegister',()=>{p.ui.registerElement({name:'paran-cap',order:9,isButton:false,appendTo:'root',tagName:'p',onInit:(el,ps)=>{el.className='pswp__paran-cap';el.setAttribute('aria-live','polite');const up=()=>{const d=ps.currSlide&&ps.currSlide.data;el.textContent=d?(d.cap||d.alt||''):'';el.hidden=!el.textContent};ps.on('change',up);up()}})});
 p.on('loadComplete',({content})=>{const e=content.element,d=content.data;if(!e||!(e.naturalWidth>1)||d.sized)return;d.sized=true;if(Math.abs(d.width-e.naturalWidth)>2||Math.abs(d.height-e.naturalHeight)>2){d.width=e.naturalWidth;d.height=e.naturalHeight;p.refreshSlideContent(content.index)}});
 let popped=false;const onPop=()=>{popped=true;p.close()};addEventListener('popstate',onPop);
 p.on('close',()=>{removeEventListener('popstate',onPop);if(!popped){try{if(history.state&&history.state.paranZoom){ZOOM.ignorePop=true;addEventListener('popstate',()=>setTimeout(()=>{ZOOM.ignorePop=false},0),{once:true});history.back()}}catch{}}});
 p.on('destroy',()=>{const i=p.currIndex;ZOOM.busy=false;onClose&&onClose(i)});
 p.init();try{history.pushState({paranZoom:1},'')}catch{}
 return p}
window.ParanZoom=ZOOM;
function lightbox(){
 const items=()=>[...document.querySelectorAll('.post-photos a')].map(a=>{const img=a.querySelector('img'),fig=a.closest('figure');return{src:a.getAttribute('href'),alt:img?.alt||'',cap:fig?.querySelector('figcaption')?.textContent||'',el:img,a}});
 document.addEventListener('click',e=>{
  const a=e.target.closest('.post-photos a');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;
  e.preventDefault();const list=items(),i=Math.max(0,list.findIndex(x=>x.a===a));
  zoomOpen({items:list,index:i,onClose:n=>{(list[n]?.a||a).focus({preventScroll:true})}}).catch(()=>{location.href=a.href});
 });
}

if(onPost)ready(postView);
ready(()=>{if(onPost||document.querySelector('.post-photos'))lightbox()});
})();
