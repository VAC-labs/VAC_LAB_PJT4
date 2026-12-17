
/* building-summary.js */
(()=>{
 const button=document.getElementById('generate-building-summary');
 const modal=document.createElement('dialog');
 modal.className='building-summary-modal';
 modal.setAttribute('aria-labelledby','building-summary-title');
 modal.innerHTML='<div class="summary-header"><h2 id="building-summary-title">건물요항표</h2><button type="button" class="summary-close" aria-label="닫기">×</button></div><div class="summary-preview"><article class="summary-paper"><h1>( 건 물 ) 감정평가요항표</h1><div class="summary-rule"></div><table class="summary-table"><colgroup><col style="width:21%"><col></colgroup><thead><tr><th>기 재 사 항</th><th>내 역</th></tr></thead><tbody></tbody></table><div class="summary-bottom-rule"></div></article></div><div class="summary-footer"><button type="button" class="summary-cancel">닫기</button><button type="button" class="summary-print">PDF 인쇄</button></div>';
 document.body.append(modal);
 // 화면에서만 보이는 데이터 출처 (PDF 인쇄 제외)
 const SOURCES=[
  ['건물의 구조','구조·지붕·층수: 국토교통부 건축HUB 건축물대장 표제부 / 외벽·창호: 건물 사진 AI 판독(Claude) — 「건물 주요 마감재」 판독 결과'],
  ['부합물 및 종물관계','기본 문구'],
  ['공부와의 차이','기본 문구'],
  ['이용상태','주용도: 건축물대장 표제부 / 층별 용도: 건축물대장 층별개요(기타용도 우선)'],
  ['부대설비','기본 문구'],
  ['임대사항','기본 문구'],
  ['기타사항','기본 문구']];
 const sources=document.createElement('section');sources.className='summary-sources';
 sources.innerHTML='<h3>데이터 출처</h3><p class="summary-sources-note">화면 확인용이며 PDF 인쇄에는 나오지 않습니다.</p><dl></dl>';
 SOURCES.forEach(([label,text])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=text;sources.querySelector('dl').append(dt,dd);});
 modal.querySelector('.summary-preview').append(sources);
 const rows=[['건물의 구조',''],['부합물 및 종물관계','후첨 “지적 및 건물개황도” 참조'],['공부와의 차이','물적 동일성이 인정됨.'],['이용상태',''],['부대설비','기본 전기설비, 위생 및 급배수설비, 냉난방설비, 화재탐지 및 소화설비, 승강기설비, 주차설비 등이 구비되어 있으며, 관리상태는 양호함.'],['임대사항','임대 미상임.'],['기타사항','없음.']];
 const fields=rows.map(([label,value])=>{
  const row=document.createElement('tr'),head=document.createElement('th'),cell=document.createElement('td'),input=document.createElement('textarea');
  head.scope='row';head.textContent=label;input.value=value;input.setAttribute('aria-label',label+' 내역');input.spellcheck=false;
  const printed=document.createElement('div');printed.className='summary-print-text';
  cell.append(input,printed);row.append(head,cell);modal.querySelector('tbody').append(row);return input;
 });
 const value=id=>document.getElementById(id)?.value?.trim()||'';
 const material=kind=>Array.from(document.querySelectorAll('[id^="material-'+kind+'-"]')).find(cell=>cell.classList.contains('material-read'))?.textContent?.trim()||'판독불가';
 const serial=index=>{const letters=['가','나','다','라','마','바','사','아','자','차','카','타','파','하'];let n=index+1,result='';while(n>0){n--;result=letters[n%letters.length]+result;n=Math.floor(n/letters.length);}return result;};
 // 받침 없거나 ㄹ 받침이면 '로', 그 외 '으로'
 const josaRo=word=>{const ch=[...String(word)].reverse().find(c=>/[가-힣]/.test(c));if(!ch)return '로';const jong=(ch.charCodeAt(0)-0xAC00)%28;return jong===0||jong===8?'로':'으로';};
 const centerField=input=>{
  const style=getComputedStyle(input),measure=document.createElement('div');
  Object.assign(measure.style,{position:'absolute',visibility:'hidden',width:(input.clientWidth-8)+'px',font:style.font,lineHeight:style.lineHeight,whiteSpace:'pre-wrap',overflowWrap:'break-word'});
  measure.textContent=(input.value||' ' )+'\n';document.body.append(measure);
  const gap=Math.max(4,(input.clientHeight-measure.getBoundingClientRect().height)/2);measure.remove();
  input.style.paddingTop=gap+'px';input.style.paddingBottom=gap+'px';
 };
 fields.forEach(input=>input.addEventListener('input',()=>centerField(input)));
 button.addEventListener('click',()=>{
  const records=window.getBuildingSummaryRecords?.()||[];
  const buildings=records.length?records.map((item,sourceIndex)=>({...item,sourceIndex})).sort((a,b)=>(Number(String(b.area||'').replace(/,/g,''))||0)-(Number(String(a.area||'').replace(/,/g,''))||0)):[{structure:value('structure'),roof:value('roof'),usage:value('usage'),floors:value('floors')}];
  const exterior=material('exterior'),windows=material('window');
  const selectedValue=document.getElementById('building-unit').value;
  const selected=selectedValue===''?-1:Number(selectedValue);
  const materialFor=(text,index)=>records.length>1&&index!==selected?'판독불가':text;
  fields[0].value=buildings.map((item,index)=>{
   const floors=item.floors?.replace(/(?:\s*\/\s*)?지하\s*0층/g,'').trim()||[item.ground!=null?'지상 '+item.ground+'층':'',Number(item.underground)>0?'지하 '+item.underground+'층':''].filter(Boolean).join(' / ');
   return [item.structure,item.roof,floors].filter(Boolean).join(' ')+' 건물로서,\n- 외벽 : '+exterior+'\n- 창호 : '+windows+' 등으로 마감하였음.';
  }).join('\n\n');
  fields[3].value=buildings.map(item=>{
   const usage=item.usage?item.usage+josaRo(item.usage)+' 이용 중임.':'건축물대장 조회 후 입력';
   const floorLines=(item.floorUses||[]).map(line=>'- '+line);
   return [usage,...floorLines].join('\n');
  }).join('\n\n');
  modal.showModal();
  const topRule=modal.querySelector('.summary-rule').getBoundingClientRect();
  const bottomRule=modal.querySelector('.summary-bottom-rule').getBoundingClientRect();
  const availableHeight=bottomRule.top-topRule.bottom;
  modal.querySelector('.summary-rule').style.marginBottom=(availableHeight*0.05)+'px';
  const table=modal.querySelector('.summary-table'),tableHeight=availableHeight*0.9;
  table.style.height=tableHeight+'px';
  const headerHeight=table.querySelector('thead').getBoundingClientRect().height;
  const lineCount=input=>input.value.split('\n').length,weights=[Math.max(2.5,lineCount(fields[0])*0.55),1,1,Math.max(1.5,lineCount(fields[3])*0.5),1.5,1,1],totalWeight=weights.reduce((sum,weight)=>sum+weight,0);
  fields.forEach((input,index)=>{
   const row=input.closest('tr'),cell=input.parentElement,style=getComputedStyle(cell);
   const rowHeight=(tableHeight-headerHeight-4)*weights[index]/totalWeight;
   row.style.height=rowHeight+'px';
   const padding=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
   input.style.height=Math.max(24,rowHeight-padding-2)+'px';
   input.style.minHeight='0px';
   centerField(input);
  });
 });
 modal.querySelectorAll('.summary-close,.summary-cancel').forEach(close=>close.addEventListener('click',()=>modal.close()));
 modal.addEventListener('click',event=>{if(event.target===modal){const rect=modal.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)modal.close();}});
 modal.addEventListener('close',()=>button.focus());
 let previousPrintTitle=null;
 modal.querySelector('.summary-print').addEventListener('click',()=>{
  fields.forEach(input=>{input.nextElementSibling.textContent=input.value;input.nextElementSibling.style.height=input.getBoundingClientRect().height+'px';});
  modal.classList.add('summary-print-active');
  document.body.classList.add('printing-building-summary');
  previousPrintTitle=document.title;
  document.title='건물요항표';
  window.print();
 });
 window.addEventListener('afterprint',()=>{modal.classList.remove('summary-print-active');document.body.classList.remove('printing-building-summary');if(previousPrintTitle!==null){document.title=previousPrintTitle;previousPrintTitle=null;}});
})();

