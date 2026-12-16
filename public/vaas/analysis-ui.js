
/* analysis-ui.js */
function setCostLoading(active){const el=document.getElementById('cost-loading');el.hidden=!active;document.getElementById('cost-table').setAttribute('aria-busy',String(active));document.getElementById('cost-analysis').classList.toggle('recommendation-loading',active);}
function setMaterialLoading(active){const el=document.getElementById('material-loading');el.hidden=!active;document.getElementById('material-analysis').setAttribute('aria-busy',String(active));}
function syncCostHeight(){const graph=document.getElementById('cost-chart'),box=document.getElementById('cost-analysis');if(!graph||!box)return;const height=graph.getBoundingClientRect().height;if(height>0)box.style.height=Math.round(height)+'px';}
function createCostCopyButton(list){const button=document.createElement('button');button.type='button';button.className='copy-analysis';button.textContent='텍스트 복사';button.addEventListener('click',async()=>{const text=list.innerText;try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);else{const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();const copied=document.execCommand('copy');area.remove();if(!copied)throw Error();}button.textContent='복사 완료';}catch{button.textContent='복사 실패 · 내용을 선택해 복사해 주세요.';}setTimeout(()=>button.textContent='텍스트 복사',2000);});return button;}
new ResizeObserver(syncCostHeight).observe(document.getElementById('cost-chart'));
function resizeMaterialText(){const el=document.getElementById('material-analysis');el.style.height='auto';el.style.height=Math.max(68,el.scrollHeight+2)+'px';}
document.getElementById('material-analysis').addEventListener('input',resizeMaterialText);
const copyIcon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3" stroke="currentColor" stroke-width="1.7"/></svg>';
const originalCreateCopy=createCostCopyButton;
createCostCopyButton=function(list){const button=originalCreateCopy(list);button.innerHTML=copyIcon;button.title='분석 텍스트 복사';button.setAttribute('aria-label','분석 텍스트 복사');new MutationObserver(()=>{if(!button.querySelector('svg')){const label=button.textContent;button.title=label;button.setAttribute('aria-label',label);button.innerHTML=copyIcon;}}).observe(button,{childList:true});return button;};

