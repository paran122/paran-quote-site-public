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
 // 같은 서비스끼리 붙여 놓는다(처음 나온 순서 유지). kinds = 서비스 가짓수(옆 칸·막대·글 끝 칸이 같은 수를 말하게)
 const first=new Map();lines.forEach((l,i)=>{if(!first.has(l.p.id))first.set(l.p.id,i)});lines.sort((a,b)=>first.get(a.p.id)-first.get(b.p.id));const kinds=first.size;
 // 참고 금액은 글에서 켠 경우만(사례 규격이 홈페이지 선택지와 달라 금액이 실제와 다를 수 있음)
 const show=!!c.show_price,total=lines.reduce((a,l)=>a+l.price,0),unpriced=lines.some(l=>!l.price);
 const caseSpec=(c.overview||[]).find(r=>/^규격/.test(String(r?.k||'').trim()))?.v||'';
 const href='/cart/#add='+b64(JSON.stringify({from:c.slug,items:lines.map(l=>({serviceId:l.p.id,options:l.q.options,design:l.q.design||1,qty:l.q.qty||1}))}));
 return {lines,kinds,show,total,unpriced,caseSpec,href};
}
// 금액: 글에서 '참고 금액 보이기'를 켠 경우만 금액. 아니면 장바구니에서 바로 확인한다고 안내(장바구니는 홈페이지 기준 금액을 보여 줌)
const priceLine=d=>!d.show?'담으면 홈페이지 기준 금액이 바로 나옵니다. 사례와 다른 규격은 상담 때 조정합니다.':d.total?`참고 금액 <b>${d.total.toLocaleString('ko-KR')}원</b>${d.unpriced?' + 상담 항목':''} <small>(부가세 포함, 담으면 장바구니에서 바로 확인)</small>`:'담으면 홈페이지 기준 금액이 바로 나옵니다.';
// 담는 사양 한 줄: 홈페이지 선택지 사양 + 디자인 종류 수 + 제작 수량
// 가운뎃점으로 잇지 않는다: 앞의 것이 주된 말, 뒤의 것은 괄호 안 부연 (2026-12-09)
const paren=a=>{const[x,...r]=a.filter(Boolean);return x?(r.length?`${x} (${r.join(', ')})`:x):''};
// 수량 단위는 카탈로그의 상품별 단위(개, 부, 종, 식…). 없거나 한글이 아니면 '개'. 1도 적는다(빈 칸과 섞이지 않게)
const unitOf=p=>/^[가-힣]{1,2}$/.test(p?.unit||'')?p.unit:'개';
const num=l=>Number(l.q.qty||1).toLocaleString('ko-KR');
const qtyText=l=>paren([num(l)+unitOf(l.p),(l.q.design||1)>1&&!(unitOf(l.p)==='종'&&Number(l.q.qty||1)===Number(l.q.design))?`디자인 ${l.q.design}종`:'']);
const putText=l=>[l.spec,qtyText(l)].filter(Boolean).join(', ');
const CONSULT=`<a class="text-link case-consult-link" href="/request/?mode=consult">다른 사양으로 상담하기 ${ARROW}</a>`;
// 실제 사례 규격 한 칸(쉼표로 이은 글)을 항목 목록으로: 괄호 밖 쉼표·줄바꿈에서 자르고, 치수 앞까지를 품목 이름(굵게)으로
function specItems(t){
 const out=[];let cur='',dep=0;
 for(const ch of String(t||'')){if('(（['.includes(ch))dep++;else if(')）]'.includes(ch))dep=Math.max(0,dep-1);
  if(!dep&&(ch===','||ch==='\n')){if(cur.trim())out.push(cur.trim());cur='';continue}cur+=ch}
 if(cur.trim())out.push(cur.trim());
 return out.map(s=>{const m=s.match(/^(.*?\S)\s+((?:(?:가로|세로|높이|폭|지름|약)\s*)*[A-Za-z]{0,2}\d.*)$/);return m&&!/^\d/.test(s)&&!/[×x*]$/.test(m[1])&&/×|mm|cm|px|\dm\b|[AB]\d/.test(m[2])?{k:m[1],v:m[2]}:{k:'',v:s}});
}
const phoneNow=()=>matchMedia('(max-width:760px)').matches;
function specHtml(t){
 const it=specItems(t);if(!it.length)return '';
 // 휴대폰은 4가지 넘으면 접어 둠(견적 목록까지 길게 밀지 않게), PC는 펼침
 return `<details class="case-spec"${phoneNow()&&it.length>3?'':' open'}><summary>실제 사례 규격 <span>${it.length}가지</span></summary><ul>${it.map(x=>`<li>${x.k?`<b>${esc(x.k)}</b> `:''}${esc(x.v)}</li>`).join('')}</ul><p>홈페이지 선택지와 규격이 다르면 담은 뒤 바꾸거나 상담 때 말씀해 주세요.</p></details>`;
}
function quoteHtml(d){
 if(!d)return '';
 const {lines,show}=d,what=lines.length===1?`${lines[0].p.name} 구성을`:d.kinds===lines.length?`${d.kinds}가지 구성을`:`${d.kinds}가지 서비스(장바구니 ${lines.length}줄)를`;
 const li=l=>`<li><p class="case-q-name"><b>${esc(l.p.name)}</b>${l.q.label?` <span>${esc(l.q.label)}</span>`:''}</p><small>담는 사양: ${esc(putText(l))}</small>${show?`<em>${l.price?l.price.toLocaleString('ko-KR')+'원':'상담 후 확정'}</em>`:''}</li>`;
 // 같은 서비스가 3줄 넘게 이어지면 한 묶음으로 접기(휴대폰은 접힌 채, PC는 펼친 채). 묶음 제목에 줄 수와 합계
 const groups=[];lines.forEach(l=>{let g=groups.find(x=>x.p.id===l.p.id);if(!g)groups.push(g={p:l.p,ls:[]});g.ls.push(l)});
 const fold=lines.length>8,phone=phoneNow();
 const list=fold?groups.map(g=>{if(g.ls.length<3)return g.ls.map(li).join('');const sum=g.ls.reduce((a,x)=>a+(Number(x.q.qty)||1),0);
   return `<li class="case-q-grp"><details${phone?'':' open'}><summary><b>${esc(g.p.name)}</b> <span>${g.ls.length}줄, 모두 ${sum.toLocaleString('ko-KR')}${unitOf(g.p)}</span></summary><ul>${g.ls.map(li).join('')}</ul></details></li>`}).join(''):lines.map(li).join('');
 return `<section class="wrap case-quote" aria-labelledby="case-quote-h"><div><h2 id="case-quote-h">이 사례 구성으로 견적 받기</h2><p>파란이 이 사례에서 맡은 ${esc(what)} 홈페이지 선택지 중 가장 가까운 사양으로 장바구니에 담습니다. 담으면 금액이 바로 나오고, 수량과 사양을 바꿀 수 있습니다.</p>
   ${d.caseSpec?specHtml(d.caseSpec):''}
   <ul class="case-q-list${fold?' is-fold':''}">${list}</ul>
   ${show?`<p class="case-total">${priceLine(d)}</p>`:''}</div>
   <div class="case-actions"><a class="button primary" data-case-cart href="${esc(d.href)}">담고 장바구니로 가기</a>${CONSULT}</div></section>`;
}
// 서비스 상세의 '견적 구성하기' 칸처럼 늘 보이는 견적 칸: PC는 오른쪽 고정, 폰은 화면 아래 막대.
// 글 끝 큰 견적 칸이 화면에 들어오거나 지나가면 둘 다 숨김(같은 버튼 두 번 X). 숨길 때는 inert 로 키보드 초점도 막음
function tidySvc(){const td=document.querySelector('.post-ov-svc td');if(!td)return;const a=[...td.querySelectorAll('a')];if(!a.length||td.textContent.split(',').length===a.length)return;td.textContent='';a.forEach((x,i)=>{if(i)td.append(', ');td.append(x)})}
// 휴대폰: 한눈에 보기 표가 8줄 넘으면 앞 5줄만 보이고 나머지는 [나머지 n줄 보기]로 펼침(본문까지 한참 내려가지 않게)
function foldOverview(){
 const tb=document.querySelector('[data-case-view] .post-overview tbody');if(!tb||!phoneNow()||tb.dataset.fold)return;
 const rows=[...tb.rows];if(rows.length<=8)return;tb.dataset.fold='1';
 const rest=rows.slice(5);rest.forEach(r=>r.hidden=true);
 const b=document.createElement('button');b.type='button';b.className='post-ov-more';b.setAttribute('aria-expanded','false');
 const names=rest.map(r=>r.cells[0]?.textContent.trim()).filter(Boolean).slice(0,4).join(', ');
 b.innerHTML=`나머지 ${rest.length}줄 보기 <small>${esc(names)}${rest.length>4?' 등':''}</small>`;
 b.addEventListener('click',()=>{const open=b.getAttribute('aria-expanded')!=='true';rest.forEach(r=>r.hidden=!open);b.setAttribute('aria-expanded',String(open));b.firstChild.nodeValue=open?'접기 ':`나머지 ${rest.length}줄 보기 `;b.querySelector('small').hidden=open});
 tb.closest('table').after(b);
}
// 장소 없는 글(디자인 납품)의 날짜 이름은 「작업 기간」(서버 casePosts.ts 와 같은 규칙). 예전 서버 HTML 이 남아 있어도 맞게
function factsLabel(){const f=document.querySelector('[data-case-view] .case-facts');if(!f||f.querySelector('.is-venue'))return;const dt=f.querySelector('.is-date dt');if(dt&&dt.textContent.trim()==='행사일')dt.textContent='작업 기간'}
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
 // 같은 서비스는 한 줄로 묶고(현수막 2종 → '현수막·X배너 4개' 아래에 용도별 수량), 제목에 전체 개수
 const groups=[];d.lines.forEach(l=>{let g=groups.find(x=>x.p.id===l.p.id);if(!g)groups.push(g={p:l.p,ls:[]});g.ls.push(l)});
 const row=g=>{const one=g.ls.length===1,l=g.ls[0],sum=g.ls.reduce((a,x)=>a+(Number(x.q.qty)||1),0);
  const parts=one?[l.q.label||l.short]:g.ls.map(x=>`${x.q.label||x.short||g.p.name} ${num(x)}${unitOf(g.p)}`),sub=parts.join(', ');
  const flat=x=>String(x||'').replace(/\s/g,''),echo=!sub||flat(g.p.name).includes(flat(sub));
  // 묶음 설명은 품목 단위로만 줄을 바꿈(「A4 / 안내판」처럼 이름 가운데서 끊기지 않게)
  const subHtml=one?esc(sub):parts.map(x=>`<span class="nb">${esc(x)}</span>`).join(', ');
  return `<li${one?'':' class="is-group"'}><p class="case-rail-row"><b>${esc(g.p.name)}</b><span>${esc(one?qtyText(l):sum.toLocaleString('ko-KR')+unitOf(g.p))}</span></p>${echo?'':`<small>${subHtml}</small>`}</li>`};
 const NOTE=`${d.show&&d.total?`참고 금액 ${d.total.toLocaleString('ko-KR')}원. `:''}홈페이지 선택지 중 가까운 사양으로 담깁니다. 담은 뒤 금액이 바로 나오고, 수량과 사양을 바꿀 수 있습니다.`;
 // 묶인 행 수와 담기는 줄 수가 다르면 글 끝 목록과 같은 숫자를 함께 적음
 const CNT=d.lines.length>groups.length?` <small class="case-cnt">장바구니 ${d.lines.length}줄</small>`:'';
 aside.classList.toggle('is-many',groups.length>=7);
 aside.innerHTML=`<h2 class="case-rail-h" id="case-rail-h">이 사례 구성 ${groups.length}가지${CNT}</h2><ul tabindex="0" aria-label="담기는 구성 목록">${groups.map(row).join('')}</ul><a class="button primary" href="${esc(d.href)}">담고 장바구니로 가기</a><p class="case-rail-note">${esc(NOTE)}</p>${CONSULT}<p class="case-rail-now" data-now hidden></p>`;
 // 목록이 길어 상자 안에서 넘치면 아래 끝을 흐리게(더 있다는 표시), 끝까지 내리면 풂
 const ul=aside.querySelector('ul'),fade=()=>ul.classList.toggle('is-more',ul.scrollHeight-ul.clientHeight-ul.scrollTop>4);
 // 목록이 상자 안에서 넘치면 줄을 촘촘하게 해 한 화면에 다 보이게 함(그래도 넘치면 아래 끝 흐림)
 // 그래도 넘치면(PC 900px 높이에 12가지 이상) 안내 문장을 한 줄로 줄이고 줄 간격을 더 좁혀 상자 안 스크롤이 생기지 않게
 const over=()=>ul.scrollHeight-ul.clientHeight>4;
 const fit=()=>{aside.classList.remove('is-tight','is-tighter');if(over()){aside.classList.add('is-tight');if(over())aside.classList.add('is-tighter')}fade()};
 ul.addEventListener('scroll',fade,{passive:true});addEventListener('resize',fit);requestAnimationFrame(fit);
 // 「읽는 중」 줄이 나타나거나 바뀌면 목록 자리가 줄어듦 → 다시 맞춤
 aside._fit=fit;
 // 글꼴·사진이 늦게 뜨면 줄 높이가 바뀜 → 다 뜬 뒤 다시 맞춤
 document.fonts?.ready?.then(fit);addEventListener('load',fit,{once:true});
 if(!aside.parentNode)lay.append(aside);
 const bar=document.createElement('aside');bar.className='case-bar';bar.setAttribute('aria-label','이 사례 구성 담기');
 const names=[...new Set(d.lines.map(l=>l.p.name))],sub=names.slice(0,3).join(', ')+(names.length>3?' 등':'');
 // 왼쪽은 글 끝 구성 목록으로 가는 링크(무엇이 담기는지 먼저 볼 수 있게), 오른쪽은 바로 담기
 bar.innerHTML=`<a class="case-bar-see" href="#case-quote-h" aria-label="이 사례 구성 ${groups.length}가지 목록 보기"><b>이 사례 구성 ${groups.length}가지</b><small>${esc(sub)}</small><em>구성 보기 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></em></a><a class="button primary" href="${esc(d.href)}">담고 장바구니로 가기</a>`;
 // 사이트 버튼 모양이 .paran-content 안에서만 적용되므로 그 안에 붙임(position:fixed 라 위치는 화면 기준)
 const host=box.closest('.paran-content')||document.body;host.append(bar);document.body.classList.add('has-case-bar');
 // 구성 보기 판: dialog 를 쓸 수 있으면 판으로, 아니면 링크 그대로 글 끝 목록으로 감
 const sheet=document.createElement('dialog');sheet.className='case-sheet';sheet.setAttribute('aria-labelledby','case-sheet-h');
 sheet.innerHTML=`<div class="case-sheet-in"><div class="case-sheet-top"><h2 id="case-sheet-h">이 사례 구성 ${groups.length}가지${CNT}</h2><button type="button" class="case-sheet-x">닫기</button></div><div class="case-sheet-list"><ul>${groups.map(row).join('')}</ul></div><p class="case-rail-note">${esc(NOTE)}</p><a class="button primary" href="${esc(d.href)}">담고 장바구니로 가기</a><div class="case-sheet-links">${CONSULT}<a class="text-link case-consult-link" href="#post-toc" data-sheet-close>차례 보기</a></div></div>`;
 host.append(sheet);
 if(typeof sheet.showModal==='function'){bar.querySelector('.case-bar-see').addEventListener('click',e=>{e.preventDefault();sheet.showModal()});
  sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('.case-sheet-x,[data-sheet-close]'))sheet.close()})}
 const big=document.querySelector('[data-case-quote] .case-quote .case-actions')||document.querySelector('[data-case-quote] .case-quote');
 if(big){let t=0;const check=()=>{t=0;const top=big.getBoundingClientRect().top,off=top<innerHeight-24,offRail=top<innerHeight*.6;if(bar.classList.contains('is-off')!==off){setOff(bar,off);document.body.classList.toggle('has-case-bar',!off)}if(aside.classList.contains('is-off')!==offRail)setOff(aside,offRail)};
  const on=()=>{if(!t)t=requestAnimationFrame(check)};addEventListener('scroll',on,{passive:true});addEventListener('resize',on);check()}
}
// 긴 글 건너뛰기: 소제목(h2)으로 차례 한 줄을 만들어 '한눈에 보기' 아래에 둔다. 소제목이 '구역: 설명' 꼴이면 구역만
function mountToc(){
 const body=document.querySelector('[data-case-view] .post-body');if(!body||body.querySelector('.post-toc'))return;
 const hs=[...body.querySelectorAll(':scope>h2,:scope>section>h2')].filter(h=>h.id!=='post-ov-h'&&h.textContent.trim());if(hs.length<3)return;
 const nav=document.createElement('nav');nav.className='post-toc';nav.id='post-toc';nav.setAttribute('aria-label','이 글의 차례');
 // 콜론 앞 구역 이름이 다른 소제목과 겹치면(「별관 1층: …」 두 개) 콜론 뒤까지 살려 서로 구분되게
 const head=t=>t.split(/[:：]/)[0].trim(),cnt={};hs.forEach(h=>{const k=head(h.textContent.trim());cnt[k]=(cnt[k]||0)+1});
 const cut=t=>t.length>26?t.slice(0,25).trim()+'…':t;
 nav.innerHTML='<b>차례</b><ol>'+hs.map((h,i)=>{if(!h.id)h.id='sec-'+(i+1);const t=h.textContent.trim(),k=head(t);const c1=t.split(',')[0].trim(),name=k.length>=2&&k!==t?(cnt[k]>1?cut(t.replace(/\s*[:：]\s*/,': ')):k):c1.length>=4&&c1!==t?c1:cut(t);return `<li><a href="#${esc(h.id)}"${name!==t?` title="${esc(t)}"`:''}>${esc(name)}</a></li>`}).join('')+'</ol>';
 const ov=body.querySelector('.post-overview'),phone=matchMedia('(max-width:760px)').matches;
 // 휴대폰은 표가 길어 차례를 표 위에(먼저 건너뛸 수 있게), PC는 표 아래
 if(ov&&!phone)ov.after(nav);else if(ov){ov.before(nav);nav.classList.add('is-top')}else body.prepend(nav);
 // 지금 읽는 구역: 옆 칸 아래 한 줄과 차례의 굵은 글씨
 const links=[...nav.querySelectorAll('a')];let t=0;
 const now=()=>{t=0;let i=-1;hs.forEach((h,n)=>{if(h.getBoundingClientRect().top<Math.max(160,innerHeight*.4))i=n});
  links.forEach((a,n)=>{if(n===i)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
  const el=document.querySelector('[data-now]');if(el){const was=el.hidden;el.hidden=i<0;if(i>=0)el.innerHTML=`읽는 중: <b>${esc(links[i].textContent)}</b> (${i+1}/${hs.length}) <a href="#post-toc">차례</a>`;if(was!==el.hidden)el.closest('.case-rail')?._fit?.()}};
 addEventListener('scroll',()=>{if(!t)t=requestAnimationFrame(now)},{passive:true});now();
}
// 글 끝: 다른 진행 사례 3건과 전체 보기(다 읽은 사람이 갈 곳)
async function mountMore(slug){
 const box=document.querySelector('[data-case-view]');if(!box||document.querySelector('.post-more'))return;
 const list=await get('posts'),rows=(list||[]).filter(c=>c.cover&&c.slug!==slug).slice(0,3);
 const sec=document.createElement('section');sec.className='wrap post-more';sec.setAttribute('aria-labelledby','post-more-h');
 sec.innerHTML=`<div class="post-more-top"><h2 id="post-more-h">다른 진행 사례</h2><a class="text-link" href="/work/">진행 사례 전체 보기 ${ARROW}</a></div>${rows.length?`<ul${rows.length<3?' class="is-few"':''}>${rows.map(c=>`<li><a href="${esc(postHref(c.slug))}"><span class="post-more-img"><img src="${esc(thumb(c.cover))}" alt="" loading="lazy" decoding="async"></span><strong>${esc(c.title)}</strong><small>${esc(paren([c.client,c.date]))}</small></a></li>`).join('')}</ul>`:''}`;
 const q=box.querySelector('[data-case-quote]');if(q)q.after(sec);else box.append(sec);
}
// 치수(7 × 4m)가 줄 끝에서 갈리지 않게 곱셈표 양옆을 줄바꿈 없는 공백으로
function keepDims(){
 const root=document.querySelector('[data-case-view]');if(!root)return;
 const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while((n=w.nextNode())){if(n.nodeValue.includes('×')&&!n.parentElement.closest('script,style'))n.nodeValue=n.nodeValue.replace(/(\d)\s*×\s*(\d)/g,'$1 × $2')}
}
// 사진 2~4장 묶음: 사진 비율대로 칸 너비를 나눠 한 줄의 높이를 맞춘다(회색 띠 없이). 4장은 2장씩 두 줄, 휴대폰은 3장을 1+2 또는 2+1
function justify(){
 document.querySelectorAll('[data-case-view] .post-photos.n2,[data-case-view] .post-photos.n3').forEach(fig=>{
  const as=[...fig.querySelectorAll(':scope>a')];if(as.length<2||fig.classList.contains('is-just'))return;
  const ars=as.map(a=>{const i=a.querySelector('img'),w=Number(i?.getAttribute('width')),h=Number(i?.getAttribute('height'));return w>0&&h>0?w/h:0});
  if(ars.some(r=>!r))return;
  as.forEach((a,i)=>a.style.setProperty('--ar',ars[i].toFixed(4)));
  // 2:1 넘는 넓은 사진이 끼면 휴대폰(600px 아래)에서는 한 줄에 하나씩 쌓음(나란히 두면 70px 높이로 납작)
  if(ars.some(r=>r>=2))fig.classList.add('has-wide');
  // 시안 모음 판 묶음도 휴대폰에서는 한 장씩(나란히 두면 판 속 이름표가 읽히지 않음)
  else if(as.length===2&&/시안|모음|목업/.test(fig.querySelector('figcaption')?.textContent||''))fig.classList.add('has-wide','is-boards');
  const brk=(after,cls)=>{const b=document.createElement('i');b.className='post-brk'+(cls?' '+cls:'');b.setAttribute('aria-hidden','true');after.after(b)};
  if(as.length===4)brk(as[1]);
  else if(as.length===3)brk(ars[0]>=1.2?as[0]:as[1],'is-m');
  else if(as.length>4)as.forEach((a,i)=>{if(i%3===2&&i<as.length-1)brk(a)});
  fig.classList.add('is-just');
 });
 // 한 장짜리 시안 모음 판(설명·대체 문구에 시안·모음·목업): 휴대폰에서 화면 끝까지 넓히고 「눌러서 크게」 글자 표시
 document.querySelectorAll('[data-case-view] .post-photos.n1').forEach(fig=>{const i=fig.querySelector('a img'),t=(fig.querySelector('figcaption')?.textContent||'')+' '+(i?.alt||'');if(/시안|모음|목업/.test(t))fig.classList.add('is-board')});
}
// 긴 글에서 얼마나 읽었는지: 휴대폰 아래 막대 위 가는 선, PC는 화면 맨 위 가는 선(--read 0~1)
function readLine(){
 if(!document.querySelector('.post-readline')){const d=document.createElement('div');d.className='post-readline';d.setAttribute('aria-hidden','true');document.body.append(d)}
 let t=0;const h=document.documentElement,up=()=>{t=0;h.style.setProperty('--read',Math.min(1,scrollY/Math.max(1,h.scrollHeight-innerHeight)).toFixed(3))};
 addEventListener('scroll',()=>{if(!t)t=requestAnimationFrame(up)},{passive:true});up();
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
  if(c){const d=await quoteData(c),q=box.querySelector('[data-case-quote]');if(q)q.innerHTML=quoteHtml(d);mountRail(d)}mountToc();tidySvc();factsLabel();foldOverview();keepDims();justify();readLine();mountMore(slug);return}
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
 mountRail(qd);mountToc();tidySvc();factsLabel();foldOverview();keepDims();justify();readLine();mountMore(slug);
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
