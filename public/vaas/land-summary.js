
/* land-summary.js */
(()=>{
 const buildingButton=document.getElementById('generate-building-summary');
 const button=document.createElement('button');button.id='generate-land-summary';button.type='button';button.className=buildingButton.className;button.textContent='토지요항표 생성';buildingButton.after(button);
 const template=document.querySelector('.building-summary-modal');
 const modal=template.cloneNode(true);modal.classList.add('land-summary-modal');modal.setAttribute('aria-labelledby','land-summary-title');modal.querySelector('h2').id='land-summary-title';modal.querySelector('h2').textContent='토지요항표';modal.querySelector('h1').textContent='( 토 지 ) 감정평가요항표';modal.querySelector('tbody').replaceChildren();document.body.append(modal);
 modal.querySelector('.summary-sources')?.remove();
 // 화면에서만 보이는 데이터 출처 (PDF 인쇄 제외). 상세(표준지·거리 등)는 조회 후 덧붙임
 const SOURCES=[
  ['위치','카카오 지도 장소검색 — 반경 20㎞ 안 가장 가까운 기준시설(공공기관·학교·은행·지하철역·기차역·다리), 직선거리'],
  ['주위환경','용도지역·이용상황이 같은 가장 가까운 표준지: 브이월드 표준지공시지가(위치·용도지역·이용상황) / 주위환경: 공공데이터포털 국토교통부_표준지공시지가'],
  ['교통상황','직선거리 500m 이내 — 버스정류장: 서울특별시 정류소정보조회(서울)·국토교통부 TAGO 버스정류소정보(그 외) / 지하철역: 카카오 지도 / 차량 진출입: 브이월드 토지특성 도로접면'],
  ['도시계획관계 및 공법상 제한상태','브이월드 토지이용계획 (토지이음과 같은 자료)'],
  ['형세 및 이용상황','브이월드 토지특성 — 이용상황·형상·지세'],
  ['도로상태','브이월드 연속지적도 — 본건과 맞닿은 지목 「도」 필지로 방위·노폭 추정 / 브이월드 토지특성 도로접면'],
  ['제시목록외의 물건','기본 문구'],['공부와의 차이','기본 문구'],['임대사항','기본 문구'],['기타사항','기본 문구']];
 const sources=document.createElement('section');sources.className='summary-sources';
 sources.innerHTML='<h3>데이터 출처</h3><p class="summary-sources-note">화면 확인용이며 PDF 인쇄에는 나오지 않습니다.</p><dl></dl>';
 const sourceDetails=SOURCES.map(([label,text])=>{const dt=document.createElement('dt'),dd=document.createElement('dd'),base=document.createElement('span'),detail=document.createElement('span');dt.textContent=label;base.textContent=text;detail.className='summary-source-detail';dd.append(base,detail);sources.querySelector('dl').append(dt,dd);return detail;});
 modal.querySelector('.summary-preview').append(sources);
 function renderSources(){fields.forEach((input,index)=>{const detail=sourceDetails[index];if(detail)detail.textContent=input.title?' · 조회 결과: '+input.title:'';});}
 const planningLink=document.createElement('a');planningLink.className='summary-eum-link';planningLink.textContent='토지이음 열람';planningLink.target='_blank';planningLink.rel='noopener noreferrer';planningLink.hidden=true;modal.querySelector('.summary-header').insertBefore(planningLink,modal.querySelector('.summary-close'));
 const notice=document.createElement('p');notice.className='land-summary-status';notice.setAttribute('role','status');modal.querySelector('.summary-header').after(notice);
 const definitions=[['위치','확인 필요'],['주위환경','확인 필요'],['교통상황','본건까지 차량 진출입 가능하며, 인근에 노선버스정류장 및 지하철역이 소재하여 교통상황은 양호함.'],['도시계획관계 및\n공법상 제한상태','확인 필요'],['형세 및 이용상황','확인 필요'],['도로상태','확인 필요'],['제시목록외의 물건','후첨 “지적 및 건물개황도” 참조'],['공부와의 차이','물적 동일성이 인정됨.'],['임대사항','임대 미상임.'],['기타사항','없음.']];
 const dirty=new Set();
 const fields=definitions.map(([title,text],index)=>{const tr=document.createElement('tr'),th=document.createElement('th'),td=document.createElement('td'),input=document.createElement('textarea'),printed=document.createElement('div');th.textContent=title;th.style.whiteSpace='pre-line';th.scope='row';input.value=text;input.setAttribute('aria-label',title+' 내역');input.spellcheck=false;printed.className='summary-print-text';td.append(input,printed);tr.append(th,td);modal.querySelector('tbody').append(tr);return input;});
 let revision=0,controller,previousTitle=null,sourcePnu='',busy=false;
 function center(input){input.style.paddingTop='4px';input.style.paddingBottom='4px';const measure=document.createElement('div'),style=getComputedStyle(input);Object.assign(measure.style,{position:'absolute',visibility:'hidden',width:Math.max(0,input.clientWidth-8)+'px',font:style.font,lineHeight:style.lineHeight,whiteSpace:'pre-wrap',overflowWrap:'break-word'});measure.textContent=input.value||' ';document.body.append(measure);const gap=Math.max(4,(input.clientHeight-measure.getBoundingClientRect().height)/2);measure.remove();input.style.paddingTop=gap+'px';input.style.paddingBottom=gap+'px';}
 fields.forEach((input,index)=>input.addEventListener('input',()=>{dirty.add(index);center(input);}));
 function put(index,text){if(!dirty.has(index)){fields[index].value=text||'확인 필요';center(fields[index]);}}
 function layout(){const top=modal.querySelector('.summary-rule').getBoundingClientRect(),bottom=modal.querySelector('.summary-bottom-rule').getBoundingClientRect(),space=bottom.top-top.bottom,table=modal.querySelector('table');modal.querySelector('.summary-rule').style.marginBottom=space*.05+'px';const height=space*.9;table.style.height=height+'px';const header=table.querySelector('thead').getBoundingClientRect().height,weights=[1.1,1.1,1.3,3.7,1.6,1.5,1,1,1,1],total=weights.reduce((a,b)=>a+b,0);fields.forEach((input,index)=>{const row=input.closest('tr'),style=getComputedStyle(input.parentElement),h=(height-header-4)*weights[index]/total;row.style.height=h+'px';input.style.height=Math.max(24,h-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-2)+'px';input.style.minHeight='0';center(input);});}
 function meters(a,b){const r=Math.PI/180,lat1=Number(a.y)*r,lat2=Number(b.y)*r,dlat=lat2-lat1,dlon=(Number(b.x)-Number(a.x))*r,h=Math.sin(dlat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)**2;return 6371008.8*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}
 function direction(from,to){const r=Math.PI/180,a=Number(from.y)*r,b=Number(to.y)*r,d=(Number(to.x)-Number(from.x))*r,angle=(Math.atan2(Math.sin(d)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d))/r+360)%360;return ['북','북동','동','남동','남','남서','서','북서'][Math.round(angle/45)%8];}
 function geocode(address){return new Promise((resolve,reject)=>new kakao.maps.services.Geocoder().addressSearch(address,(rows,status)=>status===kakao.maps.services.Status.OK&&rows[0]?resolve(rows[0]):reject(Error('주소 좌표를 확인하지 못했습니다.'))));}
 function places(point,code,radius=500){return new Promise((resolve,reject)=>{const service=new kakao.maps.services.Places();service.categorySearch(code,(rows,status)=>{if(status===kakao.maps.services.Status.ZERO_RESULT)return resolve([]);if(status!==kakao.maps.services.Status.OK)return reject(Error('주변시설 조회에 실패했습니다.'));resolve(rows.map(row=>({...row,distance:meters(point,row)})).sort((a,b)=>a.distance-b.distance));},{x:Number(point.x),y:Number(point.y),radius,sort:kakao.maps.services.SortBy.DISTANCE,size:15});});}
 function locationAddress(address){const text=address.parcel||address.road||'',parts=text.trim().split(/\s+/),index=parts.findIndex(part=>/[읍면동]$|\d가$/.test(part));return index>=0?parts.slice(0,index+1).join(' '):'소재 읍·면·동 확인 필요';}
 function landmarkKeyword(point,keyword,type){return new Promise((resolve,reject)=>new kakao.maps.services.Places().keywordSearch(keyword,(rows,status)=>{if(status===kakao.maps.services.Status.ZERO_RESULT)return resolve([]);if(status!==kakao.maps.services.Status.OK)return reject(Error(keyword+' 조회 실패'));resolve(rows.filter(row=>type==='bridge'?/교량|다리/.test(row.category_name||''):/철도역|기차역|지하철역|전철역/.test(row.category_name||'')).map(row=>({...row,distance:meters(point,row)})));},{x:Number(point.x),y:Number(point.y),radius:20000,sort:kakao.maps.services.SortBy.DISTANCE,size:15}));}
 async function nearestLandmark(point){const results=await Promise.allSettled([places(point,'PO3',20000),places(point,'SC4',20000),places(point,'BK9',20000),places(point,'SW8',20000),landmarkKeyword(point,'다리','bridge'),landmarkKeyword(point,'기차역','station')]);const rows=results.flatMap(result=>result.status==='fulfilled'?result.value:[]);rows.sort((a,b)=>a.distance-b.distance);return {place:rows[0]||null,partial:results.some(result=>result.status==='rejected')};}
 // 지하철역: 가장 가까운 역의 호선·역명 (예: 4·7호선 총신대입구역)
 function stationLabel(rows){if(!rows.length)return null;const parse=row=>{const m=String(row.place_name||'').match(/^(.*?역)\s*(.*)$/);return {name:m?m[1].trim():String(row.place_name||''),line:m?m[2].trim():''};};const first=parse(rows[0]);const lines=[...new Set(rows.map(parse).filter(r=>r.name===first.name&&r.line).map(r=>r.line))];const joined=lines.length>1&&lines.every(l=>/^\d+호선$/.test(l))?lines.map(l=>l.replace('호선','')).join('·')+'호선':lines.join('·');return {label:(joined?joined+' ':'')+first.name,distance:rows[0].distance};}
 // 받침 없거나 ㄹ 받침이면 '로', 그 외 '으로'
 function josaRo(word){const ch=[...String(word)].reverse().find(c=>/[가-힣]/.test(c));if(!ch)return '로';const jong=(ch.charCodeAt(0)-0xAC00)%28;return jong===0||jong===8?'로':'으로';}
 const SHAPE={'정방형':'정방형','가로장방':'가장형','세로장방':'세장형','사다리':'사다리형','삼각형':'삼각형','역삼각형':'역삼각형','부정형':'부정형','자루형':'자루형'};
 function useLabel(use){const u=String(use||'').trim();if(!u)return '';if(/^(단독|연립|다세대|아파트)$/.test(u))return '주거용('+u+')';if(u==='주거기타')return '주거용(기타)';if(/^(상업용|업무용|주상용|공업용)$/.test(u))return u;if(/^(상업|주상|공업)기타$/.test(u))return u.replace('기타','용(기타)');if(/나지$/.test(u))return u.replace('나지','용 나지').replace('주거용','주거용');return u;}
 function shapeText(land){const use=useLabel(land.ladUseSittnNm),shape=SHAPE[land.tpgrphFrmCodeNm]||land.tpgrphFrmCodeNm||'',level=land.tpgrphHgCodeNm||'';const body=[shape,level].filter(v=>v&&v!=='지정되지않음').join(' ');if(!use&&!body)return null;return (use?use+josaRo(use)+' 이용 중인 ':'')+(body||'토지')+'임.';}
 function transitText(vehicle,bus,station){const vehicleText=vehicle===false?'본건까지 차량 진출입이 어려우며, ':'본건까지 차량 진출입 가능하며, ';const parts=[bus?'노선버스정류장':'',station?'지하철역('+station.label+')':''].filter(Boolean);const rating=parts.length===2?'양호함':parts.length===1?'보통임':'불편시 됨';return vehicleText+(parts.length?'인근에 '+parts.join(' 및 ')+'이 소재하여 ':'인근에 노선버스정류장 및 지하철역이 소재하지 않아 ')+'교통상황은 '+rating+'.';}
 async function populate(address,token){
  const errors=[];let point=null,publicFacility=null,subway=null,subwayChecked=false;
  try{await window.ensureBuildingMapSdk();point=await geocode(address.parcel||address.road);const results=await Promise.allSettled([nearestLandmark(point),places(point,'SW8')]);if(results[0].status==='fulfilled'){publicFacility=results[0].value.place;if(results[0].value.partial)errors.push('일부 기준시설 조회 실패');}else errors.push(results[0].reason.message);if(results[1].status==='fulfilled'){subway=stationLabel(results[1].value.filter(place=>place.distance<500));subwayChecked=true;}else errors.push(results[1].reason.message);}catch(error){errors.push(error.message);}
  if(token!==revision||!modal.open)return;
  if(point&&publicFacility){const distance=publicFacility.distance,label=distance<500?'인근':distance<=1000?'근거리':'원거리';put(0,'본건은 '+locationAddress(address)+' 소재 “'+publicFacility.place_name+'” '+direction(publicFacility,point)+'측 '+label+'에 위치함.');fields[0].title='기준시설 직선거리 약 '+Math.round(distance)+'m';}else errors.push('위치: 반경 20㎞에서 기준시설(공공기관·학교·은행·다리·역)을 확인하지 못했습니다.');
  let data;
  try{const response=await fetch('/api/land-summary?'+new URLSearchParams({pnu:address.id,...(point?{lat:point.y,lon:point.x}:{})}),{signal:controller.signal,cache:'no-store'});data=await response.json();if(!response.ok)throw Error(data.error||'토지정보 조회 실패');}catch(error){if(error.name!=='AbortError')errors.push(error.message);}
  if(token!==revision||!modal.open)return;
  if(data){errors.push(...(data.errors||[]));const land=data.characteristics;
   if(data.environment){const env=data.environment;put(1,'본건의 주위환경은 '+env.text+'임.');fields[1].title=(env.similar?'※ 이용상황이 같은 표준지가 없어 같은 계열 표준지 사용 · ':'')+'표준지 '+[env.address,env.pnu].filter(Boolean).join(' ')+' · '+[env.year?env.year+'년':'',env.zone,env.usage,env.distance!=null?'직선거리 약 '+env.distance+'m':''].filter(Boolean).join(' · ');}else put(1,'확인 필요');
   put(3,data.planning?data.planning.replace(/\.+$/,''):'토지이음 열람자료 확인 필요');fields[3].title='출처 · 토지이음 열람자료';
   const road=(land&&land.roadSideCodeNm)||data.road?.roadSide||'';
   if(land){put(4,shapeText(land)||'확인 필요');}
   if(data.road?.text){put(5,data.road.text);fields[5].title='지적도상 접한 도로 필지 기준 노폭 추정'+(road?' · 도로접면 '+road:'');}else put(5,road?'본건의 도로접면은 '+road+'임.':'확인 필요');
   const vehicle=/맹지|세로\(?불/.test(road)?false:true;
   if(data.busChecked&&subwayChecked){const busNear=!!(data.bus&&data.bus.distance<=500);put(2,transitText(vehicle,busNear,subway));fields[2].title='직선거리 500m 이내 · '+[busNear?'버스정류장 '+data.bus.name+' 약 '+Math.round(data.bus.distance)+'m':'버스정류장 없음',subway?'지하철역 '+subway.label+' 약 '+Math.round(subway.distance)+'m':'지하철역 없음'].join(' · ');}
  }
  renderSources();
  busy=false;notice.textContent=errors.length?'확인 필요 · '+[...new Set(errors)].join(' / '):'주소별 정보 반영 완료';modal.querySelector('.summary-print').disabled=false;
 }
 button.addEventListener('click',()=>{const address=window.getSelectedLandAddress?.();revision++;controller?.abort();controller=new AbortController();if((address?.id||'')!==sourcePnu){dirty.clear();fields.forEach((input,index)=>{input.value=definitions[index][1];input.removeAttribute('title');});sourcePnu=address?.id||'';}if(address?.id){const url=new URL('https://www.eum.go.kr/web/ar/lu/luLandDet.jsp');url.search=new URLSearchParams({mode:'search',pnu:address.id,isNoScr:'script',chk:'0',selGbn:'umd'});planningLink.href=url.toString();planningLink.hidden=false;}else{planningLink.hidden=true;planningLink.removeAttribute('href');}modal.showModal();layout();renderSources();modal.querySelector('.summary-print').disabled=false;if(!address?.id){notice.textContent='첫 화면에서 주소를 검색한 뒤 지번을 선택해 주세요. 내역은 직접 수정할 수 있습니다.';return;}busy=true;notice.textContent='토지정보와 주변시설을 조회 중입니다.';modal.querySelector('.summary-print').disabled=true;populate(address,revision);});
 modal.querySelectorAll('.summary-close,.summary-cancel').forEach(close=>close.addEventListener('click',()=>modal.close()));modal.addEventListener('close',()=>{revision++;controller?.abort();busy=false;button.focus();});
 modal.querySelector('.summary-print').addEventListener('click',()=>{if(busy)return;fields.forEach(input=>{input.nextElementSibling.textContent=input.value;input.nextElementSibling.style.height=input.getBoundingClientRect().height+'px';});previousTitle=document.title;document.title='토지요항표';modal.classList.add('summary-print-active');document.body.classList.add('printing-building-summary');window.print();});
 window.addEventListener('afterprint',()=>{if(previousTitle!==null){document.title=previousTitle;previousTitle=null;modal.classList.remove('summary-print-active');document.body.classList.remove('printing-building-summary');}});
})();

