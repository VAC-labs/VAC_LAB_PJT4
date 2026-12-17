
/* building-lookup.js */
(()=>{
 const by=id=>document.getElementById(id),address=by('address'),unit=by('building-unit'),button=by('address-confirm');let buildings=[],revision=0,controller,priceController;let selectedLandAddress=null;window.getSelectedLandAddress=()=>selectedLandAddress?{...selectedLandAddress}:null;
 by('address-results').hidden=true;
 function clear(){for(const id of ['structure','roof','usage','floors','height','approval','land-price'])by(id).value='';by('land-price-status').textContent='';by('usage').dispatchEvent(new Event('change'));by('land-price').dispatchEvent(new Event('change'));}
 window.getBuildingSummaryRecords=()=>buildings.map(item=>({...item}));
 function reset(text){buildings=[];unit.replaceChildren(new Option(text,''));unit.disabled=true;clear();}
 async function get(path,signal){const response=await fetch(path,{signal,cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.error||'조회 실패');return data;}
 async function show(index){clear();const item=buildings[index];if(!item)return;
 by('structure').value=item.structure||'정보 없음';by('roof').value=item.roof||'정보 없음';by('usage').value=item.usage||'정보 없음';by('floors').value=[item.ground!=null?'지상 '+item.ground+'층':'',item.underground!=null?'지하 '+item.underground+'층':''].filter(Boolean).join(' / ')||'정보 없음';by('height').value=item.height!=null?item.height+'m':'정보 없음';by('approval').value=item.approval||'정보 없음';by('usage').dispatchEvent(new Event('change'));by('approval').dispatchEvent(new Event('change'));
 window.dispatchEvent(new CustomEvent('building-address-selected',{detail:item.address}));
 priceController?.abort();priceController=new AbortController();const current=revision;const selected=String(index);
 try{const data=await get('/api/land-price?'+new URLSearchParams({id:item.address.id}),priceController.signal);if(current!==revision||unit.value!==selected)return;by('land-price').value=data.price?Number(data.price).toLocaleString('ko-KR')+'원/㎡':'';by('land-price-status').textContent=data.price?'':data.message||'공시지가 자료가 없습니다.';by('land-price').dispatchEvent(new Event('change'));}catch(error){if(error.name!=='AbortError'&&current===revision&&unit.value===selected)by('land-price-status').textContent=error.message;}
 }

 const suggestions=document.createElement('div');suggestions.id='address-suggestions';suggestions.className='address-suggestions';suggestions.hidden=true;suggestions.setAttribute('role','listbox');suggestions.setAttribute('aria-label','주소 검색 결과');document.querySelector('.address-search').append(suggestions);
 address.setAttribute('role','combobox');address.setAttribute('aria-autocomplete','list');address.setAttribute('aria-controls','address-suggestions');address.setAttribute('aria-expanded','false');let debounce;
 function closeSuggestions(){suggestions.hidden=true;address.setAttribute('aria-expanded','false');}
 async function choose(item){selectedLandAddress=item;closeSuggestions();address.value=item.parcel||item.road||item.title;controller?.abort();priceController?.abort();const current=++revision;controller=new AbortController();reset('건물 조회 중');button.disabled=true;button.textContent='조회 중';
 try{const data=await get('/api/buildings?'+new URLSearchParams({id:item.id}),controller.signal);if(current!==revision)return;buildings=(data.items||[]).map(building=>({...building,address:item}));if(!buildings.length){reset('해당 주소에 조회된 건물이 없습니다.');return;}
 unit.replaceChildren(new Option('동을 선택해 주세요',''));buildings.forEach((building,index)=>unit.add(new Option([building.name,building.classification,building.area?Number(building.area).toLocaleString('ko-KR')+'㎡':''].filter(Boolean).join(' · '),String(index))));unit.disabled=false;if(buildings.length===1){unit.value='0';show(0);}
 }catch(error){if(current===revision&&error.name!=='AbortError')reset(error.message);}finally{if(current===revision){button.disabled=false;button.textContent='조회';}}
 }
 function displaySuggestions(items){suggestions.replaceChildren();items.forEach(item=>{const option=document.createElement('button');option.type='button';option.setAttribute('role','option');option.setAttribute('aria-selected','false');const pin=document.createElement('span');pin.textContent='⌖';pin.className='address-pin';pin.setAttribute('aria-hidden','true');const text=document.createElement('span');text.textContent=item.parcel||item.road||item.title;option.append(pin,text);option.addEventListener('click',()=>choose(item));suggestions.append(option);});suggestions.hidden=false;address.setAttribute('aria-expanded','true');}
 async function search(explicit=false){const query=address.value.trim();if(query.length<2)return;controller?.abort();priceController?.abort();const current=++revision;controller=new AbortController();reset('주소 선택 후 건물 조회');button.disabled=true;button.textContent='조회 중';closeSuggestions();
 try{const data=await get('/api/addresses?'+new URLSearchParams({query}),controller.signal);if(current!==revision)return;const items=data.items||[];if(!items.length){reset('검색 결과가 없습니다. 상세 주소를 입력해주세요.');return;}if(explicit&&items.length===1){choose(items[0]);return;}displaySuggestions(items);
 }catch(error){if(current===revision&&error.name!=='AbortError')reset(error.message);}finally{if(current===revision){button.disabled=false;button.textContent='조회';}}
 }
 by('address-form').addEventListener('submit',event=>{event.preventDefault();clearTimeout(debounce);search(true);});
 address.addEventListener('input',()=>{selectedLandAddress=null;clearTimeout(debounce);revision++;controller?.abort();priceController?.abort();closeSuggestions();button.disabled=false;button.textContent='조회';reset('주소 입력 후 건물 선택');if(address.value.trim().length>=2)debounce=setTimeout(()=>search(false),450);});
 address.addEventListener('keydown',event=>{if(event.key==='Escape'){closeSuggestions();}else if(event.key==='ArrowDown'&&!suggestions.hidden){event.preventDefault();suggestions.querySelector('button')?.focus();}});
 suggestions.addEventListener('keydown',event=>{const options=Array.from(suggestions.querySelectorAll('button'));const index=options.indexOf(document.activeElement);if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();options[(index+(event.key==='ArrowDown'?1:options.length-1))%options.length]?.focus();}else if(event.key==='Escape'){closeSuggestions();address.focus();}});
 document.addEventListener('click',event=>{if(!document.querySelector('.address-search').contains(event.target))closeSuggestions();});
 unit.addEventListener('change',()=>{priceController?.abort();if(unit.value==='')clear();else show(Number(unit.value));});
})();

