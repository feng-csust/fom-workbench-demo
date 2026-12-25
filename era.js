(() => {
  'use strict';
  const tr = text => window.PlatformLanguage?.text(text) ?? text;
  async function request(token, action, data={}) {
    const response=await fetch('/api/era',{method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':token},
      body:JSON.stringify({...data,action})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'本机 MATLAB 服务不可用');
    return result;
  }
  function queueTable(app,jobs){
    const esc=app.escape;
    const rows=jobs.map(j=>'<tr><td><a href="#archive?era='+j.id+'">'+esc(j.name)+'</a>'+
      '<small class="muted ops-cell-note"><span data-i18n-keep>'+esc(j.programName)+'</span> · '+esc(j.submitted)+esc(window.ResearchOperations.poolLabel(j))+'</small></td>'+
      '<td><span class="era-node" data-status="'+esc(j.status)+'">'+esc(j.status)+'</span></td>'+
      '<td><a class="btn" href="#archive?era='+j.id+'">查看归置</a></td></tr>').join('');
    return '<div class="table-wrap"><table class="table"><thead><tr><th>工况</th><th>状态</th><th>操作</th></tr></thead><tbody>'+
      rows+'</tbody></table></div>';
  }
  function listing(app,jobs=[]){
    if(!jobs.length)return '';
    return '<section class="panel"><details><summary>ERA/ROM-LSA · 本机结果　'+jobs.length+' 项</summary>'+
      queueTable(app,jobs)+'</details></section>';
  }
  async function submission(ctx,p,bindEvent){
    const {root,token,app,resources}=ctx,esc=app.escape,program={id:p.id,version:p.version};
    const replace=app.params.get('replace');
    const {matlab,sources,capacity,serialTarget}=await request(token,'options',{program});
    const prev=replace?await request(token,'detail',{id:replace}):null;
    if(!root.isConnected)return;
    if(prev&&prev.program.id!==p.id)throw Error('请从原 ERA 工况进入重算');
    const manual=f=>!f.sourceMode||f.sourceMode==='input';
    const fields=advanced=>p.fields.filter(f=>!!f.advanced===advanced).map(f=>manual(f)?
      '<label class="field"><span>'+esc(f.label)+'</span><input data-era-field="'+esc(f.key)+'" value="'+
      esc(prev?.values[f.key]??f.default)+'" required><small class="muted">'+esc(f.var)+' · '+esc(f.original)+'</small></label>':
      '<label class="field"><span>'+esc(f.label)+'</span><input readonly data-resolved="'+esc(f.key)+'" value="'+
      esc(f.sourceMode==='original'?f.default:'预览时解析')+'"><small class="muted">'+esc(f.var)+' · '+
      esc(({original:'保留原值',link:'自动关联',formula:'公式计算'})[f.sourceMode]+' '+(f.sourceExpr||''))+'</small></label>').join('');
    const v=prev?.bounds??[-.1,.3,.4,2.4],hasInput=sources.length&&(!prev||sources.some(s=>s.id===prev.source));
    root.innerHTML='<header class="page-head"><div><div class="eyebrow">本机 MATLAB · ERA/ROM-LSA</div><h1>'+
     (prev?'重算工况':'提交工况')+'</h1></div><a class="btn" href="#bench?resource='+p.id+'">返回工作台</a></header>'+
     '<form class="stack panel wb-preview"><div class="grid cols-2"><label class="field">计算事件<select name="event"></select></label>'+
     '<div class="field">执行主机<span class="wb-readonly">本机 MATLAB</span></div></div>'+
     '<label class="field">'+(p.eraFrozen?'冻结黏度 ':'')+'LSA 响应 · cdcl.txt / Cₗ<select name="source" '+(prev?'disabled':'')+'>'+
     sources.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===prev?.source?'selected':'')+'>'+esc(s.label)+'</option>').join('')+'</select></label>'+
     '<small data-era-source class="muted"></small>'+
     (!matlab||!hasInput?'<p class="callout warning">'+(!matlab?'本机未找到 MATLAB。':'')+
     (!hasInput?'暂无匹配且已同步的 LSA 响应，请先确认 LSA 已完成并同步。':'')+'</p>':'')+
     '<h3>降阶与耦合扫描</h3><div class="grid cols-2">'+fields(false)+'</div>'+
     '<small class="muted">折合流速与质量比支持单值或 [起点,终点;步长]，逗号分隔。每个质量比单独归置，同一质量比下扫描全部折合流速。</small>'+
     '<details><summary>高级设置 · 调度模式与参数</summary><div class="grid cols-2">'+
     window.ResearchOperations.executionPicker(prev?.executionMode||'serial')+fields(true)+'</div>'+
     '<small class="muted">本机最多同时运行 '+capacity+' 个池。'+(serialTarget?'顺序提交预计接入池 '+serialTarget+'。':'')+'独立池会分别启动 MATLAB。</small></details>'+
     '<h3>复平面有效范围</h3><div class="grid cols-2">'+['实部 σ 下限','实部 σ 上限','虚部 ω 下限','虚部 ω 上限'].map((label,i)=>
      '<label class="field">'+label+'<input type="number" step="any" required data-bound value="'+v[i]+'"></label>').join('')+'</div>'+
     '<div class="grid cols-2"><label class="field">计算标签<input name="tag" maxlength="48" value="'+(prev?'重算工况':'新工况')+'" '+(prev?'readonly':'')+'></label>'+
     '<label class="field">计算缘由<input name="reason" maxlength="500"></label></div>'+
     '<small class="muted"><code>'+esc(matlab)+'</code> · <span>仅运行你信任的工程，原始脚本和 LSA 数据保持不变。</span></small>'+
     '<div data-write-preview hidden></div><div class="callout warning" data-warning role="alert" hidden></div><div class="wb-actions">'+
     '<button type="button" class="btn" data-check-write '+(!hasInput?'disabled':'')+'>预览参数写入</button>'+
     '<button type="submit" class="btn primary" '+(!matlab||!hasInput?'disabled':'')+'>提交至本机 MATLAB</button></div></form>';
    const form=root.querySelector('form'),inputs=form.elements;
    bindEvent(inputs.event,app,resources,p.id);
    const savedEra=!replace?app.state.eraDrafts?.[p.id]:null;
    if(savedEra){
      if(savedEra.source && [...inputs.source.options].some(o=>o.value===savedEra.source))inputs.source.value=savedEra.source;
      for(const [k,val] of Object.entries(savedEra.values||{})){
        const inp=form.querySelector('[data-era-field="'+k+'"]');
        if(inp)inp.value=val;
      }
      const boundEls=[...form.querySelectorAll('[data-bound]')];
      if(Array.isArray(savedEra.bounds) && savedEra.bounds.length===4)boundEls.forEach((el,i)=>{if(savedEra.bounds[i]!=='')el.value=savedEra.bounds[i];});
      const modeEl=form.querySelector('[data-execution-mode]');
      if(modeEl && savedEra.executionMode)modeEl.value=savedEra.executionMode;
      if(savedEra.tag)inputs.tag.value=savedEra.tag;
      if(savedEra.reason!==undefined)inputs.reason.value=savedEra.reason;
      const det=form.querySelector('details');
      if(det)det.open=!!savedEra.advancedOpen;
    }
    const saveEraDraft=()=>{
      if(replace || !form.isConnected)return;
      (app.state.eraDrafts ||= {})[p.id]={
        source:inputs.source.value,
        values:Object.fromEntries([...form.querySelectorAll('[data-era-field]')].map(i=>[i.dataset.eraField,i.value])),
        bounds:[...form.querySelectorAll('[data-bound]')].map(i=>i.value),
        executionMode:form.querySelector('[data-execution-mode]')?.value||'',
        tag:inputs.tag.value,
        reason:inputs.reason.value,
        advancedOpen:!!form.querySelector('details')?.open,
      };
    };
    const current=()=>sources.find(s=>s.id===inputs.source.value);
    inputs.source.onchange=()=>{
      const src=current();
      root.querySelector('[data-era-source]').textContent=src?'采样间隔 '+src.dt+'　扰动幅值 '+src.amp+'　网格与流变参数继承自所选工况':'';
      saveEraDraft();
    };
    inputs.source.onchange();
    const panel=form.querySelector('[data-write-preview]'),warning=form.querySelector('[data-warning]');
    let revision=0;
    form.oninput=()=>{
      revision++;panel.hidden=warning.hidden=true;
      for(const el of form.querySelectorAll('[data-resolved]'))el.value='预览时解析';
      saveEraDraft();
    };
    form.onchange=saveEraDraft;
    form.querySelector('details')?.addEventListener('toggle',saveEraDraft);
    async function check(send){
      const src=current(),btn=form.querySelector(send?'[type=submit]':'[data-check-write]'),stamp=revision;
      const values=Object.fromEntries([...form.querySelectorAll('[data-era-field]')].map(i=>[i.dataset.eraField,i.value]));
      const bounds=[...form.querySelectorAll('[data-bound]')].map(i=>i.valueAsNumber);
      if(!src||btn.disabled||!form.reportValidity())return;
      btn.disabled=true;warning.hidden=true;
      try{
        const payload={program,source:src.id,sourceHash:src.sourceHash,values,bounds,replace,
          executionMode:form.querySelector('[data-execution-mode]').value,tag:inputs.tag.value,reason:inputs.reason.value,revision:prev?.revision};
        const {params,signal}=await request(token,'preview',payload);
        if(stamp!==revision||!form.isConnected)return;
        for(const el of form.querySelectorAll('[data-resolved]'))el.value=params[el.dataset.resolved]??'保留源码';
        const note=Number(params.D)!==Number(src.amp)?'注意，D 与上游扰动幅值不同，将按所选 D 归一化。':'';
        panel.innerHTML='<h3>本次参数 · 未启动 MATLAB</h3><p>Hankel '+signal.nr+' × '+signal.nc+'　截止采样点 '+signal.stop+'</p>'+
          (note?'<p class="callout warning">'+note+'</p>':'')+
          '<div class="table-wrap"><table class="table"><thead><tr><th>变量</th><th>解析值</th></tr></thead><tbody>'+
          Object.entries(params).map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(Array.isArray(v)?v.join(', '):String(v))+'</td></tr>').join('')+'</tbody></table></div>';
        panel.hidden=false;
        if(!send||!confirm(tr('使用本机 MATLAB 运行「'+p.name+'」？')+'\naa = '+params.aa+'，D = '+params.D+'\n'+tr(note)+(prev?tr('重算成功后将更新归置，并需重新识别分支。'):'')))return;
        const {ids}=await request(token,'submit',payload);
        if(!replace)delete app.state.eraDrafts?.[p.id];
        await window.ResearchOperations.refresh(app,true);
        if(root.isConnected)app.navigate(ids.length===1?'archive?era='+ids[0]:'compute');
      }catch(err){warning.hidden=false;warning.textContent=err.message}
      finally{btn.disabled=false}
    };
    form.querySelector('[data-check-write]').onclick=()=>check(false);
    form.onsubmit=ev=>{ev.preventDefault();check(true)};
  }
  function clear(root){
    if(!root)return;
    root.observer?.disconnect();root.replaceChildren();root.hidden=true;delete root.dataset.key;
  }
  async function archive(app,root,id){
    const state=app.state.liveOperations,token=state.token,esc=app.escape,meta=state.era?.find(j=>j.id===id);
    const key=id+':'+meta?.revision;
    if(root.dataset.key===key)return;
    clear(root);root.hidden=false;root.dataset.key=key;
    root.innerHTML='<p class="muted">正在读取特征根…</p>';
    try{
      const j=await request(token,'detail',{id});
      if(root.dataset.key!==key)return;
      const busy=['待算','计算中','分支排队中','分支识别中'].includes(j.status);
      const locked=j.status==='无法计算';
      root.innerHTML='<section class="panel stack"><div class="row between"><h2>ERA/ROM-LSA</h2>'+
        '<span class="era-node" data-status="'+esc(j.status)+'">'+esc(j.status)+'</span></div>'+
        '<strong>'+esc(j.labels.slice(3).join(' · '))+' · m = '+esc(j.m)+'</strong>'+
        '<small class="muted"><span data-i18n-keep>'+esc(j.programName)+'</span> · '+esc(j.submitted)+' · 本机 MATLAB · '+esc(j.tag)+' <span data-i18n-keep>'+esc(j.reason)+'</span></small>'+
        '<details><summary>输入响应与计算参数</summary><p class="muted">'+esc(j.inputLabel)+'</p>'+
        '<div class="era-summary">'+Object.entries({...j.values,dt:j.signal.dt,D:j.signal.amp,Hankel:j.signal.nr+' × '+j.signal.nc}).map(([k,v])=>
          '<span>'+esc(k)+' = '+esc(v)+'</span>').join('')+'</div></details>'+
        (j.directory?'<code class="era-path">'+esc(j.directory)+'</code>':'')+
        (j.error||j.mark?'<p class="callout warning">'+esc(j.error||j.mark)+'</p>':'')+
        (busy?'<p class="callout">任务已进入本机队列，完成后自动更新。</p>':
        '<div class="row"><button class="btn" data-act="debug">MATLAB 调试 ↗</button>'+
        (j.result?'<button class="btn" data-act="open">打开结果目录</button>':'')+
        '<a class="btn" href="#submit?program='+j.program.id+'&replace='+j.id+'">登记重算</a>'+
        '<button class="btn" data-act="mark">'+(locked?'取消无法计算':'标记无法计算')+'</button>'+
        (j.canRestore?'<button class="btn" data-act="restore">恢复上次结果</button>':'')+
        '<button class="btn" data-act="delete">删除归置</button></div>')+
        '<div data-feedback role="status" hidden></div></section><div id="era-rev"></div>';
      const feedback=root.querySelector('[data-feedback]');
      async function perform(action,extra={}){
        feedback.hidden=false;feedback.textContent='正在处理…';
        try{
          const result=await request(token,action,{id,revision:j.revision,...extra});
          if(action==='open'||action==='debug'){
            feedback.textContent=action==='debug'?'已请求打开 MATLAB。draw.m 开头的 m_list = [] 跟随当前工况，改为 [1 2 3 6] 可联合绘图。按 F5 运行，修改会保留。':'已打开结果目录。';return;
          }
          await window.ResearchOperations.refresh(app,true);
          if(action==='delete')app.navigate('archive');
        }catch(err){feedback.textContent=err.message;throw err}
      }
      root.querySelectorAll('[data-act]').forEach(btn=>btn.onclick=async()=>{
        const action=btn.dataset.act;
        if(action==='delete'&&!confirm(tr('从归置、仓库列表和日历移除此记录？磁盘文件和日志保留。')))return;
        const reason=action==='mark'&&!locked?prompt(tr('无法计算原因（可留空）'),''):'';
        if(reason===null)return;
        btn.disabled=true;
        const branches=action==='debug'?root.querySelector('#era-rev')?.readBranches?.():undefined;
        try{await perform(action,{reason,branches})}catch{}finally{btn.disabled=false}
      });
      if(j.points&&!busy)root.observer=editor(root.querySelector('#era-rev'),j,perform,locked);
    }catch(err){
      if(root.dataset.key===key){root.textContent=err.message;delete root.dataset.key}
    }
  }
  window.PlatformEra={archive,clear,submission,listing,queueTable};

function editor(root,job,perform,locked){
 root.innerHTML=`<div class="era-wrap">
 <div class="era-flex apart">
  <div class="era-flex"><h2>特征根轨迹</h2><span id="er-status" class="chip"></span></div>
 </div>
 <div class="era-sheet">
  <div class="era-flex apart">
   <div class="era-flex" id="er-key"></div>
   <div class="era-flex tools" id="er-tools">
    <button id="er-select" aria-pressed="true">框选</button><button id="er-pan" aria-pressed="false">平移</button>
    <button id="er-minus" aria-label="缩小">−</button><button id="er-plus" aria-label="放大">＋</button><button id="er-all">全范围</button>
   </div>
  </div>
  <svg id="er-graph" role="img" aria-label="特征根复平面，横轴实部 σ，纵轴虚部 ω"></svg>
  <div class="era-flex apart dim"><span id="er-window"></span><span id="er-read" class="readout"></span></div>
  <div class="era-flex apart foot" id="er-apply">
   <span id="er-choice" aria-live="polite"></span>
   <div class="era-flex tools"><button id="er-discard">取消框选</button><button id="er-commit">确认并追加区间</button></div>
  </div>
 </div>
 <div class="era-sheet" id="er-editor">
  <div class="era-flex apart"><strong>模态分支</strong><button id="er-add">＋ 添加分支</button></div>
  <div class="era-grid head"><span></span><span>分支名称</span><span>实部范围 σ</span><span>虚部范围 ω</span><span>点数</span><span></span></div>
  <div class="dim">点选一行后拖动框选，拖动四角调整范围。按序配对多段区间，单项留空不限，双空取补集。</div><div id="er-rows"></div>
  <div class="note" id="er-error" role="alert"></div>
  <div class="era-flex apart foot"><span id="er-summary" class="dim" aria-live="polite"></span><button class="main" id="er-finish">运行 MATLAB 分支识别</button></div>
 </div>
 <div id="er-final" class="era-sheet" hidden>
  <div class="era-flex apart"><strong>分支结果</strong><button id="er-return">返回调整分支</button></div>
  <p class="dim era-result-note" id="er-result-note">沿折合流速检查已识别分支的实部过零。每个零点取离它最近的已计算点，等距时取较小流速。缺点或无法唯一配对的区间会跳过。</p>
  <div class="table-wrap">
   <table class="table era-result-table" aria-label="模态分支结果" aria-describedby="er-result-note">
    <thead><tr><th scope="col">模态分支</th><th scope="col">点数</th>
    <th scope="col">零点对应的 Uᵣ</th><th scope="col">零点数</th>
    <th scope="col">实部范围 σ</th><th scope="col">虚部范围 ω</th></tr></thead>
    <tbody id="er-result"></tbody>
   </table>
  </div>
 </div>
</div>`;
const el=k=>root.querySelector('#er-'+k),svg=el('graph');
const base=job.bounds,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),fmt=v=>String(+v.toPrecision(9));
const cols=i=>i<0?'var(--sub)':'var(--c'+i%5+')', marks=['●','◆','▲','■','✚'];
const items=job.branches.length?job.branches:job.pending||[];
const saved=()=>items.length?items.map(row=>[row.name,...[0,2].map(k=>row.boxes.map(box=>'['+box[k]+','+box[k+1]+']').join(','))]):[['','','']];
const cache='ERA:'+job.id+':'+job.revision;
let s={r:saved(),a:0,v:base.slice(),done:!!job.branches.length},draft=null,drag=null,pan=false,frame,groups=[],message='',conflicts=0,tally=[];
const pts=job.points.map(([,u,x,y],i)=>({u,x,y,i,g:-1}));
const scanSpeeds=job.params?.Ur_list?.length?job.params.Ur_list:pts.map(p=>p.u);
const scanIndex=new Map([...new Set(scanSpeeds)].sort((a,b)=>a-b).map((speed,i)=>[speed,i]));
function save(){try{sessionStorage.setItem(cache,JSON.stringify(s))}catch{}}
try{
 const stored=JSON.parse(sessionStorage.getItem(cache));
 if(stored?.r?.length&&stored.r[stored.a]&&!stored.done&&!locked&&stored.v?.length===4&&stored.v.every(Number.isFinite))s=stored;
}catch{}
function parse(val,axis){
 const str=val.replace(/，/g,',').replace(/【/g,'[').replace(/】/g,']').trim();
 if(!str)return [];
 return str.split(/(?<=\])\s*,\s*(?=\[)/).map(part=>{
 const z=part.match(/^\[\s*([^,\]]+),([^,\]]+)\]$/);
 if(!z||z.slice(1).some(x=>!x.trim()||!Number.isFinite(Number(x))))throw Error('区间应写作 [下限,上限]，多段用逗号分隔');
 const a=+z[1],b=+z[2];
 if(a>b||a<base[axis]||b>base[axis+1])throw Error((axis?'虚部':'实部')+'范围需递增且在 ['+base[axis]+','+base[axis+1]+'] 内');
 return [a,b];
 });
}
function read(r){
 const x=parse(r[1],0),y=parse(r[2],2);
 if(x.length&&y.length&&x.length!==y.length)throw Error('实部与虚部的分段数不一致');
 return Array.from({length:Math.max(x.length,y.length)},(_,i)=>[...(x[i]||base.slice(0,2)),...(y[i]||base.slice(2))]);
}
const inBox=(p,b)=>p.x>=b[0]&&p.x<=b[1]&&p.y>=b[2]&&p.y<=b[3];
function classify(){
 let rest=-1;const names=new Set();message='';conflicts=0;tally=s.r.map(()=>0);
 groups=s.r.map((r,i)=>{
  try{
   const name=r[0].trim();if(!name||names.has(name))throw Error('请填写不重复的分支名称');names.add(name);
   const boxes=read(r);
   if(!boxes.length){if(rest!==-1)throw Error('仅允许一个双空补集分支');rest=i}
   return boxes;
  }catch(e){message=message||'第 '+(i+1)+' 行 · '+e.message;return []}
 });
 for(const p of pts){
  let hit=-1;
  for(let j=0;j<groups.length;j++)if(groups[j].some(b=>inBox(p,b))){if(hit>=0){conflicts++;break}hit=j}
  p.g=s.done?job.assigned[p.i]-1:(hit<0?rest:hit);if(p.g>=0)tally[p.g]++;
 }
}
function select(i){
 if(s.a!==i){s.a=i;draft=null;update();save()}
}
function renderRows(){
 el('rows').replaceChildren();
 s.r.forEach((r,i)=>{
  const row=document.createElement('div');row.className='era-grid';row.style.setProperty('--series',cols(i));
  const btn=document.createElement('button');btn.className='mark';btn.textContent=marks[i%5];btn.setAttribute('aria-label','选择第 '+(i+1)+' 行框选');btn.onclick=()=>select(i);row.append(btn);
  r.forEach((v,j)=>{
   const label=document.createElement('label'),tag=document.createElement('span'),inp=document.createElement('input');
   tag.textContent=['分支名称','实部范围 σ','虚部范围 ω'][j];inp.setAttribute('aria-label',tag.textContent+' '+(i+1));
   inp.value=v;inp.placeholder=j?'不限':'名称';inp.autocomplete='off';
   inp.onfocus=()=>select(i);inp.oninput=()=>{r[j]=inp.value;update();save()};
   label.append(tag,inp);row.append(label);
  });
  const count=document.createElement('span');count.className='dim';const rem=document.createElement('button');rem.textContent='×';rem.setAttribute('aria-label','移除第 '+(i+1)+' 行');rem.disabled=s.r.length===1;
  rem.onclick=()=>{s.r.splice(i,1);s.a=clamp(s.a-(i<s.a?1:0),0,s.r.length-1);draft=null;renderRows();update();save()};row.append(count,rem);el('rows').append(row);
 });
 root.querySelectorAll('button').forEach(b=>b.classList.add('cursor-interaction'));
}
function zeroSpeeds(pointsBySpeed){
 const speeds=[];
 let previous=null, hasAmbiguity=false;
 const samples=[...pointsBySpeed].sort(([left],[right])=>left-right);
 for(const [speed,point] of samples){
  if(point===null){
   hasAmbiguity=true;
   previous=null;
   continue;
  }
  if(point.x===0){
   speeds.push(speed);
  }else if(previous && previous.x!==0 && (previous.x<0)!==(point.x<0)){
   const before=scanIndex.get(previous.u), after=scanIndex.get(speed);
   if(after===before+1){
    speeds.push(Math.abs(previous.x)<=Math.abs(point.x)?previous.u:speed);
   }else{
    hasAmbiguity=true;
   }
  }
  previous=point;
 }
 return {speeds,hasAmbiguity};
}
function renderBranchResults(){
 const summaries=s.r.map(()=>({
  pointsBySpeed:new Map(),xmin:Infinity,xmax:-Infinity,ymin:Infinity,ymax:-Infinity
 }));
 for(const point of pts){
  const summary=summaries[point.g];
  if(!summary)continue;
  const existing=summary.pointsBySpeed.get(point.u);
  if(existing===undefined)summary.pointsBySpeed.set(point.u,point);
  else if(existing && (existing.x!==point.x || existing.y!==point.y))summary.pointsBySpeed.set(point.u,null);
  summary.xmin=Math.min(summary.xmin,point.x);
  summary.xmax=Math.max(summary.xmax,point.x);
  summary.ymin=Math.min(summary.ymin,point.y);
  summary.ymax=Math.max(summary.ymax,point.y);
 }
 const rows=summaries.map((summary,i)=>{
  const row=document.createElement('tr');
  const branch=document.createElement('th');
  branch.scope='row';
  branch.dataset.i18nKeep='';
  branch.textContent=s.r[i][0];
  branch.style.color=cols(i);
  row.append(branch);
  const hasPoints=summary.pointsBySpeed.size>0;
  const {speeds,hasAmbiguity}=zeroSpeeds(summary.pointsBySpeed);
  const speedLabel=speeds.length?speeds.map(fmt).join('、'):hasAmbiguity?'待核对':hasPoints?'无零点':'无命中点';
  const values=[tally[i],speedLabel,hasAmbiguity?speeds.length+'（部分区间待核对）':speeds.length,
   hasPoints?fmt(summary.xmin)+' ～ '+fmt(summary.xmax):'—',
   hasPoints?fmt(summary.ymin)+' ～ '+fmt(summary.ymax):'—'];
  for(const value of values)row.insertCell().textContent=value;
  return row;
 });
 el('result').replaceChildren(...rows);
}
function update(){
 classify();if(message)s.done=false;
 el('status').textContent=s.done?'已识别':'分支预览';
 for(const k of ['editor','tools','apply'])el(k).hidden=s.done;
 el('final').hidden=!s.done;svg.style.touchAction=s.done?'auto':'none';
 el('key').replaceChildren();
 function key(i,name,n,custom=false){
  const a=document.createElement('span'),b=document.createElement('b');a.className='key';b.style.color=cols(i);b.textContent=i<0?'○':marks[i%5];a.append(b,name+' · '+n);el('key').append(a);
  if(custom)a.dataset.i18nKeep='';
 }
 s.r.forEach((r,i)=>{
  const row=el('rows').children[i];row.classList.toggle('selected',s.a===i);row.children[0].setAttribute('aria-pressed',String(s.a===i));
  row.children[4].textContent=tally[i]+(!r[1].trim()&&!r[2].trim()?' 补集':'');
  key(i,r[0]||'未命名',tally[i],!!r[0]);
 });
 if(s.done)renderBranchResults();
 const missing=pts.filter(p=>p.g<0).length;if(missing)key(-1,'未归类',missing);
 el('error').textContent=message||(conflicts?conflicts+' 个点跨分支重叠，按靠前的非空规则归类。':'');
 el('summary').textContent='有效点 '+pts.length+'　未归类 '+missing+'　'+(draft?'有待确认选框':'');
 el('finish').disabled=locked||!!message||!!draft;el('return').disabled=locked;
 draw();
}
function draw(){
 const w=svg.clientWidth,h=svg.clientHeight;if(w<100||!h)return;
 const l=46,t=15,r=w-22,b=h-41,[x0,x1,y0,y1]=s.done?base:s.v;
 const X=x=>l+(x-x0)*(r-l)/(x1-x0),Y=y=>b-(y-y0)*(b-t)/(y1-y0);
 frame={l,t,r,b,X,Y,dx:(x1-x0)/(r-l),dy:(y1-y0)/(b-t)};
 let out='<defs><clipPath id="era-plane"><rect x="'+l+'" y="'+t+'" width="'+(r-l)+'" height="'+(b-t)+'"/></clipPath></defs>';
 const line=(a,d,c,e,z)=>'<line x1="'+a+'" x2="'+c+'" y1="'+d+'" y2="'+e+'" stroke="'+(z?'var(--sub)':'var(--rule)')+'" '+(z?'stroke-dasharray="4 4"':'')+'/>';
 const txt=(a,d,v)=>'<text x="'+a+'" y="'+d+'" fill="var(--sub)" text-anchor="middle" font-size="11.5">'+v+'</text>';
 const n=w<450?4:8;
 for(let i=0;i<=n;i++){const a=x0+(x1-x0)*i/n;out+=line(X(a),t,X(a),b)+txt(X(a),b+16,+a.toFixed(3))}
 for(let j=0;j<=5;j++){const a=y0+(y1-y0)*j/5;out+=line(l,Y(a),r,Y(a))+txt(23,Y(a)+4,+a.toFixed(3))}
 out+=txt((r+l)/2,h-3,'实部 σ')+'<text x="6" y="11" fill="var(--sub)" text-anchor="start" font-size="11.5">虚部 ω</text><g clip-path="url(#era-plane)">';
 if(x0<0&&x1>0)out+=line(X(0),t,X(0),b,true);
 function box(z,c,focus,temp){
  const a=X(z[0]),d=Y(z[3]),f=X(z[1]),g=Y(z[2]);
  out+='<rect x="'+a+'" y="'+d+'" width="'+(f-a)+'" height="'+(g-d)+'" fill="'+c+'" fill-opacity="'+(focus?.085:.025)+'" stroke="'+c+'" stroke-opacity="'+(focus?1:.47)+'" stroke-width="'+(focus?1.6:1)+'" stroke-dasharray="'+(temp?'none':'5 3')+'"/>';
  if(temp)for(const xx of [a,f])for(const yy of [d,g])out+='<rect x="'+(xx-4)+'" y="'+(yy-4)+'" width="8" height="8" fill="var(--paper)" stroke="'+c+'" stroke-width="2"/>';
 }
 if(!s.done)groups.forEach((group,i)=>group.forEach(z=>box(z,cols(i),i===s.a,false)));
 for(const p of pts){
  const c=cols(p.g),x=X(p.x),y=Y(p.y);
  if(x<l||x>r||y<t||y>b)continue;
  const d=['','M0 -3.3L3.3 0L0 3.3L-3.3 0Z','M0 -3.5L3.4 2.6H-3.4Z','M-2.6 -2.6H2.6V2.6H-2.6Z','M-1 -3H1V-1H3V1H1V3H-1V1H-3V-1H-1Z'][p.g%5];
  out+=d?'<path d="'+d+'" transform="translate('+x+' '+y+')" fill="'+c+'"/>':'<circle cx="'+x+'" cy="'+y+'" r="2.55" fill="'+(p.g<0?'var(--paper)':c)+'" stroke="'+c+'" stroke-width=".7"/>';
 }
 if(draft&&!s.done)box(draft,cols(s.a),true,true);svg.innerHTML=out+'</g>';
 el('window').textContent='σ ['+fmt(x0)+', '+fmt(x1)+']　ω ['+fmt(y0)+', '+fmt(y1)+']';
 el('read').textContent=s.done?'m = '+job.m+'　'+pts.length+' 个特征根':'';
 el('choice').textContent=(s.r[s.a][0]||'新分支')+'　'+(draft?'σ '+pair(draft,0)+'　ω '+pair(draft,2)+'　'+pts.filter(p=>inBox(p,draft)).length+' 点':'待框选');
 el('commit').disabled=el('discard').disabled=!draft;
 el('minus').disabled=el('all').disabled=x1-x0>=base[1]-base[0]-1e-10&&y1-y0>=base[3]-base[2]-1e-10;
 el('plus').disabled=x1-x0<=.100001&&y1-y0<=.100001;
 svg.style.cursor=s.done?'default':pan?'grab':'crosshair';
}
function pair(z,j){return '['+fmt(z[j])+','+fmt(z[j+1])+']'}
function bound(lo,span,j){const width=clamp(span,Math.min(.1,base[j+1]-base[j]),base[j+1]-base[j]);if(width>=base[j+1]-base[j]-1e-12)return base.slice(j,j+2);const a=clamp(lo,base[j],base[j+1]-width);return [a,Math.min(a+width,base[j+1])]}
function zoom(f,px=.5,py=.5){
 if(s.done||drag)return;
 s.v=[0,2].flatMap(j=>{const old=s.v[j+1]-s.v[j],v=clamp(old*f,Math.min(.1,base[j+1]-base[j]),base[j+1]-base[j]);return bound(s.v[j]+(old-v)*(j?py:px),v,j)});draw();save();
}
el('plus').onclick=()=>zoom(.65);el('minus').onclick=()=>zoom(1/.65);el('all').onclick=()=>{s.v=base.slice();draw();save()};
function mode(v){pan=v;el('select').setAttribute('aria-pressed',String(!v));el('pan').setAttribute('aria-pressed',String(v));draw()}
el('pan').onclick=()=>mode(true);el('select').onclick=()=>mode(false);
function xy(e){const box=svg.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top]}
svg.addEventListener('wheel',e=>{
 if(s.done||!frame)return;const [x,y]=xy(e),{l,r,b,t}=frame;
 if(x<l||x>r||y<t||y>b)return;e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.002,-.45,.45)),(x-l)/(r-l),(b-y)/(b-t));
},{passive:false});
svg.onpointerdown=e=>{
 if(s.done||!frame||drag||e.button!==0)return;
 const [x,y]=xy(e),{l,r,b,t,X,Y}=frame;if(x<l||x>r||y<t||y>b)return;
 let kind=pan?'pan':'new',ix,iy;
 if(draft&&!pan){
  ix=[0,1].find(i=>Math.abs(X(draft[i])-x)<11);iy=[2,3].find(i=>Math.abs(Y(draft[i])-y)<11);
  if(ix!=null&&iy!=null)kind='resize';
  else if(x>=X(draft[0])&&x<=X(draft[1])&&y>=Y(draft[3])&&y<=Y(draft[2]))kind='move';
 }
 drag={x,y,kind,ix,iy,old:draft?.slice(),v:s.v.slice(),id:e.pointerId};svg.setPointerCapture(e.pointerId);
};
svg.onpointermove=e=>{
 if(s.done||!frame)return;
 const [x,y]=xy(e),{l,t,r,b,dx,dy,X,Y}=frame;
 if(!drag){
  const p=pts.find(p=>Math.hypot(X(p.x)-x,Y(p.y)-y)<6);
  el('read').textContent=p?'Ur '+fmt(p.u)+'　σ '+fmt(p.x)+'　ω '+fmt(p.y):'';
  return;
 }
 if(drag.id!==e.pointerId)return;
 const {kind,old,v,ix,iy}=drag,ddx=(x-drag.x)*dx,ddy=(drag.y-y)*dy;
 if(kind==='pan'){s.v=[...bound(v[0]-ddx,v[1]-v[0],0),...bound(v[2]-ddy,v[3]-v[2],2)];draw();return}
 let a=clamp(v[0]+(x-l)*dx,v[0],v[1]),c=clamp(v[2]+(b-y)*dy,v[2],v[3]);
 if(kind==='move'){
  const tx=clamp(ddx,base[0]-old[0],base[1]-old[1]),ty=clamp(ddy,base[2]-old[2],base[3]-old[3]);draft=old.map((h,i)=>h+(i<2?tx:ty));
 }else{
  const ax=kind==='resize'?old[1-ix]:v[0]+(drag.x-l)*dx,cy=kind==='resize'?old[5-iy]:v[2]+(b-drag.y)*dy;
  if(Math.abs(a-ax)<dx*2||Math.abs(c-cy)<dy*2)return;
  draft=[Math.min(a,ax),Math.max(a,ax),Math.min(c,cy),Math.max(c,cy)];
 }
 el('finish').disabled=true;draw();
};
svg.onpointerleave=()=>{if(!s.done)el('read').textContent=''};
svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=e=>{if(drag?.id===e.pointerId){drag=null;update();save()}};
el('discard').onclick=()=>{draft=null;update()};
el('commit').onclick=()=>{
 if(!draft)return;
 const r=s.r[s.a];let boxes;
 try{boxes=read(r)}catch(e){el('error').textContent=e.message;return}
 boxes.push(draft);r[1]=boxes.map(z=>pair(z,0)).join(',');r[2]=boxes.map(z=>pair(z,2)).join(',');
 draft=null;renderRows();update();save();
};
el('add').onclick=()=>{
 s.r.push(['','','']);s.a=s.r.length-1;draft=null;renderRows();mode(false);update();el('rows').lastElementChild.querySelector('input').focus();save();
};
root.readBranches=()=>message?null:s.r.map((r,i)=>({name:r[0].trim(),boxes:groups[i]}));
el('finish').onclick=async()=>{
 if(message||draft||locked)return;
 const branches=root.readBranches();
 if(!confirm(tr('按当前范围调用本机 MATLAB 识别并保存分支结果？')+(conflicts?' '+tr('重叠点按行优先。'):'')))return;
 el('finish').disabled=true;
 try{await perform('classify',{branches});try{sessionStorage.removeItem(cache)}catch{}}
 catch(err){el('error').textContent=err.message;el('finish').disabled=false}
};
el('return').onclick=()=>{s.done=false;update();save()};
renderRows();update();
const observer=new ResizeObserver(draw);observer.observe(svg);return observer;
}
})();
