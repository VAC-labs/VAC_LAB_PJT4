
/* roadview.js */
(() => {
  const address = document.getElementById('address');
  const panel = document.getElementById('roadview-panel'), upload = document.getElementById('upload-panel');
  const container = document.getElementById('roadview'), status = document.getElementById('roadview-status');
  let sdk, view, geocoder, revision = 0, timer, selected, debounce;
  window.buildingRoadviewReady=false;
  const mode = () => document.querySelector('input[name="photo-mode"]:checked').value;
  window.ensureBuildingMapSdk=()=>loadSdk();
  function message(text) {
    if (!view) { container.replaceChildren(); const p = document.createElement('p'); p.textContent = text; p.className = 'roadview-message'; container.append(p); }
    status.textContent = view ? text : '';
  }
  function loadSdk() {
    if (sdk) return sdk;
    sdk = (async () => {
      const response = await fetch('/api/roadview-config', {cache:'no-store'});
      if (!response.ok) throw Error('로드뷰 연결 정보를 불러오지 못했습니다.');
      const {appKey} = await response.json();
      if (!appKey) throw Error('로드뷰 연결을 준비하고 있습니다. 업로드로 건물 사진을 첨부할 수 있습니다.');
      await new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = `https://dapi.kakao.com/v2/maps/sdk.js?${new URLSearchParams({appkey:appKey,autoload:'false',libraries:'services'})}`;
        const timeout = setTimeout(() => reject(Error('로드뷰 연결 시간이 초과되었습니다.')), 15000);
        script.onload = () => { if (!window.kakao?.maps?.load) { reject(Error('로드뷰 지도 연결 설정을 확인해야 합니다.')); return; } kakao.maps.load(() => {clearTimeout(timeout);resolve()}); };
        script.onerror = () => { clearTimeout(timeout); reject(Error('로드뷰 지도에 연결하지 못했습니다.')); };
        document.head.append(script);
      });
      geocoder = new kakao.maps.services.Geocoder();
    })().catch(error => { sdk = null; throw error; });
    return sdk;
  }
  async function show(query, item) {
    clearTimeout(timer); window.buildingRoadviewReady=false; container.classList.remove('roadview-active'); if(typeof resetAnalysis==='function')resetAnalysis(); const current = ++revision;
    if (mode() !== 'roadview' || !query.trim()) return;
    if (view) { view = null; container.replaceChildren(); }
    message('로드뷰를 조회하고 있습니다.');
    try {
      await loadSdk(); if (current !== revision || mode() !== 'roadview') return;
      let position;
      if (item && Number(item.x) > 124 && Number(item.y) > 33) position = new kakao.maps.LatLng(Number(item.y), Number(item.x));
      else {
        const results = await new Promise((resolve,reject) => geocoder.addressSearch(query, (results,code) => {
          if (code === kakao.maps.services.Status.OK && results.length) resolve(results);
          else reject(Error('로드뷰 위치를 찾지 못했습니다. 시·군·구를 포함한 주소를 입력해 주세요.'));
        }));
        if (current !== revision) return;
        if (results.length > 1) { message('주소가 여러 개 검색되었습니다. 상세 주소를 입력하거나 조회된 주소를 선택해 주세요.'); return; }
        position = new kakao.maps.LatLng(Number(results[0].y), Number(results[0].x));
      }
      if (current !== revision || mode() !== 'roadview') return;
      container.replaceChildren();
      const client = new kakao.maps.RoadviewClient();
      timer = setTimeout(() => { if (current === revision) { revision++; message('로드뷰 조회 시간이 초과되었습니다. 다시 조회해 주세요.'); } }, 12000);
      client.getNearestPanoId(position, 100, panoId => {
        if (current !== revision || mode() !== 'roadview') return;
        clearTimeout(timer);
        if (!panoId) { message('해당 주소 주변에 제공되는 로드뷰가 없습니다. 업로드로 사진을 첨부해 주세요.'); return; }
        view = new kakao.maps.Roadview(container);container.classList.add('roadview-active');
        const activeView=view;
        timer=setTimeout(()=>{if(current===revision&&!window.buildingRoadviewReady){view=null;container.classList.remove('roadview-active');message('로드뷰 사진을 불러오지 못했습니다. 사진을 업로드해 주세요.')}},15000);
        kakao.maps.event.addListener(activeView,'init',()=>{
          if(current!==revision||view!==activeView||mode()!=='roadview')return;
          clearTimeout(timer);window.buildingRoadviewReady=true;status.textContent='';
          const camera=activeView.getPosition();
          const dx=(position.getLng()-camera.getLng())*Math.cos(position.getLat()*Math.PI/180),dy=position.getLat()-camera.getLat();
          if(Math.abs(dx)+Math.abs(dy)>0.000001)activeView.setViewpoint({pan:(Math.atan2(dx,dy)*180/Math.PI+360)%360,tilt:0,zoom:0});
        });
        kakao.maps.event.addListener(activeView,'viewpoint_changed',()=>{if(current===revision&&window.buildingRoadviewReady&&typeof resetAnalysis==='function')resetAnalysis()});
        activeView.setPanoId(panoId, position);status.textContent='';
      });
    } catch(error) { if (current === revision) message(error.message); }
  }

  window.captureBuildingRoadview=async()=>{
    if(!window.buildingRoadviewReady||!view||mode()!=='roadview')return null;
    const current=revision,activeView=view;
    if(!container.querySelector('canvas,img'))throw Error('로드뷰 영상은 이 브라우저에서 사진으로 가져올 수 없습니다. 건물 사진을 업로드해 주세요.');
    try{
      const canvas=await html2canvas(container,{scale:2,useCORS:true,allowTaint:false,backgroundColor:null,logging:false});
      if(current!==revision||activeView!==view||mode()!=='roadview')return null;
      const probe=document.createElement('canvas');probe.width=32;probe.height=24;probe.getContext('2d').drawImage(canvas,0,0,32,24);
      const pixels=probe.getContext('2d').getImageData(0,0,32,24).data,tones=new Set();let opaque=0;
      for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>200){opaque++;tones.add([pixels[i]>>4,pixels[i+1]>>4,pixels[i+2]>>4].join(','))}}
      if(opaque<600||tones.size<40)throw Error('empty');
      const images=[canvas.toDataURL('image/jpeg',.92)];
      for(const [x,y,width,height] of [[.1,.08,.8,.65],[.15,.3,.7,.6]]){
        const detail=document.createElement('canvas');detail.width=Math.round(canvas.width*width*1.5);detail.height=Math.round(canvas.height*height*1.5);
        detail.getContext('2d').drawImage(canvas,canvas.width*x,canvas.height*y,canvas.width*width,canvas.height*height,0,0,detail.width,detail.height);
        images.push(detail.toDataURL('image/jpeg',.92));
      }
      return images;
    }catch(error){throw Error('로드뷰 사진을 분석용 이미지로 가져오지 못했습니다. 건물 사진을 업로드해 주세요.');}
  };
  document.querySelectorAll('input[name="photo-mode"]').forEach(radio => radio.addEventListener('change', () => {
    window.buildingRoadviewReady=false;revision++; clearTimeout(timer); panel.hidden = mode() !== 'roadview'; upload.hidden = mode() !== 'upload';
    if (typeof resetAnalysis === 'function') resetAnalysis();
    if (mode() === 'roadview' && address.value.trim()) show(address.value, selected);
  }));
  address.addEventListener('focus', () => address.placeholder = '');
  address.addEventListener('blur', () => address.placeholder = '건물 주소를 입력해주세요.');
  address.addEventListener('input', () => {
    window.buildingRoadviewReady=false;selected = null; revision++; clearTimeout(timer); clearTimeout(debounce);
    if (view) { view = null; container.replaceChildren(); }
    if (!address.value.trim()) message('건물 주소를 입력해 주세요.');
    else debounce = setTimeout(() => show(address.value), 800);
  });
  document.getElementById('address-form').addEventListener('submit', () => { clearTimeout(debounce); show(address.value, selected); });
  window.addEventListener('building-address-selected', event => { selected = event.detail; show(selected.parcel || selected.road || address.value, selected); });
})();

