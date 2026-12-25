(() => {
  'use strict';
  const categories = {programs:'程序', meshes:'网格', scripts:'脚本', templates:'模板', other:'其他'};
  const events = {SFD:'SFD · 稳态基流', LSA:'LSA · 线性稳定性分析', FOM:'FOM · 全阶模型'};
  const url = '/api/bench';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const option = (value, label, selected) => `<option value="${escape(value)}"${selected?' selected':''}>${escape(label)}</option>`;
  const options = (obj, current) => Object.entries(obj).map(([key,label])=>option(key,label,key===current)).join('');
  const modeName = {builtin:'平台内置',link:'关联路径',copy:'工作台副本'};
  const badge = item => item.library ? '只读副本' : item.mode==='builtin' ? '内置' : item.fields.length ? item.fields.length+' 个参数' : modeName[item.mode];
  const isPair = f => f.kind==='array';
  const isArray = f => isPair(f) || f.kind==='vector' || f.kind==='series';
  const kindName = f => f.kind==='bool'?'开关 · 1 开启 / 0 关闭':f.kind==='series'?'数值序列':f.role==='mass'?'质量比 · 数组元素':f.kind==='vector'?
    (f.element==='integer'?'整数':'实数')+'数组 · '+f.count+' 项':isPair(f)?'实数数组':f.kind==='integer'?'整数':'实数';
  const ready = item => item.category==='programs' && item.fields.length>0 &&
    (!item.pairedArrays || item.fields.filter(isPair).length===2);
  const countText = n => n.toLocaleString('en-US');
  const domain = grid => {
    const [x0,x1,y0,y1]=grid.bounds;
    return 'x ∈ ['+x0+', '+x1+']　y ∈ ['+y0+', '+y1+']';
  };
  const gridCode = g => g.family ? g.family+' / '+g.length+'L' : '未适配 FOM';
  const meshOptions = resources => resources.filter(r=>r.category==='meshes')
    .sort((a,b)=>a.grid.elements-b.grid.elements);
  function fillMeshes(select, resources, draft, preview=false) {
    const meshes=meshOptions(resources);
    const current=draft.meshCleared ? null : draft.meshRef ? meshes.find(r=>r.id===draft.meshRef.id && r.version===draft.meshRef.version)
      : meshes.find(r=>r.grid.family===draft.mesh && r.grid.length===String(draft.length));
    select.replaceChildren(new Option(draft.meshRef&&!current?'登记有变动，请重新选择':'请选择工作台网格',''));
    for(const r of meshes) {
      const unavailable=!preview && !r.grid.family;
      const label=r.name+(r.id==='mesh-35k-24'?'（默认）':'')+(unavailable?' · 仅预览':'');
      const opt=new Option(label,r.id);
      opt.disabled=unavailable;
      select.add(opt);
    }
    select.value=current?.id || '';
    return ()=>meshes.find(r=>r.id===select.value);
  }
  function meshInfo(item){
    if(!item)return '<a href="#bench?type=meshes">前往工作台核对网格 ↗</a>';
    const g=item.grid;
    return `<a href="#bench?resource=${item.id}">工作台网格 ↗</a>
      <span>${countText(g.elements)} 单元 · ${countText(g.nodes)} 节点</span>
      <span>${escape(domain(g))}</span><span>归置　${escape(gridCode(g))}</span>`;
  }
  function meshDetail(item){
    const g=item.grid;
    return `<section class="wb-grid-detail">
      <div class="wb-stats">${[['三角形单元',countText(g.elements)],['节点',countText(g.nodes)],['下游长度',g.length+'L']].map(
        ([label,value])=>`<div><small>${label}</small><strong>${escape(value)}</strong></div>`).join('')}</div>
      <dl><dt>计算域</dt><dd>${escape(domain(g))}</dd>
      <dt>归置标识</dt><dd>${escape(gridCode(g))}</dd>
      <dt>主网格</dt><dd>node.txt　element.txt</dd>
      <dt>内部分区</dt><dd>${g.zones==='local'?'当前目录':'共用 FOM 模板的 8 区分区'} · node_zone.txt　element_zone.txt</dd></dl>
      <p class="muted">${g.family?'提交时自动填写单元数、节点数和计算域边界。':'可在接口预览中选择。正式计算前需适配主程序和归置标识。'}</p>
      ${g.family?`<div class="wb-actions"><a class="btn primary" href="#submit?mesh=${item.id}">用此网格新建工况 ↗</a></div>`:''}
    </section>`;
  }
  const defaults = event => ({
    file:event==='SFD'?'Console1/outputs/sfd_error.txt':'outputs/residual.txt',
    timeCol:1,valueCol:2,epsilon:'1e-6',op:'<=',consecutive:10,resetZero:event==='SFD',...(event==='SFD'?{settleWindow:'5'}:{})
  });

  async function request(token, payload, submitOnly=false) {
    const init = payload ? {
      method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':token},
      body:JSON.stringify(payload)
    } : {cache:'no-store'};
    const res = await fetch(submitOnly && !payload ? url+'?scope=submit' : url,init);
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || '无法读取工作台');
    return result;
  }

  function message(root, text, error=false) {
    const note = root.querySelector('[data-notice]');
    note.textContent = text;
    note.hidden = !text;
    note.className = error ? 'callout error wb-msg' : 'wb-success wb-msg';
    if (error && note.getBoundingClientRect().top<0) note.scrollIntoView({block:'center'});
  }

  async function perform(root, button, run) {
    message(root,'');
    if(button) button.disabled=true;
    try { await run(); }
    catch(err){ message(root,err.message || '请求失败，请检查平台服务',true); }
    finally { if(button) button.disabled=false; }
  }

  function dialog(parent, title, content) {
    const dlg=document.createElement('dialog');
    dlg.className='wb-dialog';
    dlg.setAttribute('aria-label',title);
    dlg.innerHTML=`<form class="stack">
      <div class="row between"><h2>${escape(title)}</h2><button type="button" data-close aria-label="关闭" class="btn quiet">关闭</button></div>
      <div data-notice hidden role="alert"></div>${content}</form>`;
    parent.append(dlg);
    dlg.addEventListener('close',()=>dlg.remove());
    dlg.querySelector('[data-close]').onclick=()=>dlg.close();
    dlg.showModal();
    return dlg;
  }

  function editResource(ctx, item, initial={}) {
    const current = item || {name:'',category:ctx.category,event:'自定义',path:'',description:'',mode:'link',...initial};
    const fixedPath = !!item && item.mode==='copy';
    const dlg=dialog(ctx.root,item?'编辑资源':'添加资源',`
      <div class="grid cols-2">
        <label class="field"><span>资源类型</span><select name="category">${options(categories,current.category)}</select></label>
        <label class="field"><span data-name-label>名称</span><input name="name" maxlength="100" required value="${escape(current.name)}" placeholder="如 SFD · 稳态基流"></label>
      </div>
      <small class="muted" data-program-note>保存参数接口后，此名称就会出现在「提交工况」的计算事件列表中。平台根据主程序识别计算类型。</small>
      <label class="field" data-family hidden>FOM 归置标识（选填）
        <input name="family" maxlength="7" value="${escape(current.grid?.family)}" placeholder="例如 42K">
        <small class="muted">已适配的网格会自动匹配。全新网格留空可先预览。确认适用于单位直径圆柱后填入独立标识，检查通过即可用于 FOM。</small>
      </label>
      <label class="field">存放方式<select name="mode" ${item?'disabled':''}>
        ${option('link','关联原路径',current.mode==='link')}${option('copy','导入工作台 · 复制文件或整个目录（≤ 512 MB）',current.mode==='copy')}
      </select></label>
      <div class="stack wb-tight">
        <label class="field">文件或工程目录<input name="path" required spellcheck="false" ${fixedPath?'readonly':''} value="${escape(current.path)}" placeholder="粘贴路径，或从本机选取"></label>
        ${fixedPath?'':`<div class="row"><button class="btn" type="button" data-pick="folder">选择文件夹</button>
        <button class="btn" type="button" data-pick="file">选择文件</button></div>`}
        <small data-hint class="muted"></small>
      </div>
      <label class="field">用途说明<textarea rows="2" name="description" maxlength="500">${escape(current.description)}</textarea></label>
      <div class="wb-actions"><button class="btn primary" type="submit">${item?'保存修改':'添加到工作台'}</button></div>`);
    const form=dlg.querySelector('form');
    const controls=form.elements;
    function visibility(){
      const program=controls.category.value==='programs';
      const mesh=controls.category.value==='meshes';
      form.querySelector('[data-name-label]').textContent=program?'计算事件名称':'名称';
      form.querySelector('[data-program-note]').hidden=!program;
      form.querySelector('[data-family]').hidden=!mesh;
      controls.namedItem('name').placeholder=mesh?'如 42K · 对称 · 24L':'如 SFD · 稳态基流';
      const pickFile=form.querySelector('[data-pick=file]');
      if(pickFile)pickFile.hidden=mesh;
      form.querySelector('[data-hint]').textContent=mesh?'请选择含 node.txt 和 element.txt 的三角形网格目录。缺少两份分区文件时使用 FOM 的公共分区。':
        program?'Python、C、C++、JavaScript 和通用 MATLAB 请选择主文件。Fortran 选择含 src 的工程或源文件。ERA 选择含 draw.m 与 ERA.m 的目录。':'支持本机路径、已映射的目录及平台内相对路径。';
    }
    controls.category.onchange=visibility;
    visibility();
    for(const btn of dlg.querySelectorAll('[data-pick]')){
      btn.onclick=()=>perform(dlg,btn,async()=>{
        const {path}=await request(ctx.token,{action:'pick',folder:btn.dataset.pick==='folder'});
        if (!path) return;
        controls.path.value=path;
        if (!controls.namedItem('name').value) controls.namedItem('name').value=path.split(/[\\/]/).pop().replace(/\.[a-z0-9]{1,6}$/i,'').slice(0,100);
      });
    }
    form.onsubmit=event=>{
      event.preventDefault();
      perform(dlg,event.submitter,async()=>{
        const data=Object.fromEntries(new FormData(form));
        data.event=data.category==='programs'?(item?.path===data.path && item.event || '自定义'):'';
        if(item){
          Object.assign(data,{id:item.id,version:item.version,mode:item.mode});
          if((item.fields.length || item.monitor) && (item.path!==data.path || item.category!==data.category || item.event!==data.event)){
            if(!confirm('更换路径或分类会重置参数绑定和监测配置，继续吗？')) return;
            data.reset=true;
          }
        }
        const result=await request(ctx.token,{action:'register',...data});
        dlg.close();
        ctx.app.navigate('bench?resource='+result.selected);
      });
    };
  }

  function chooseFields(ctx, candidates, readOnly=[]) {
    const old=new Map(ctx.fields.map(f=>[f.key,f]));
    const keys=new Set(candidates.map(f=>f.key));
    const lost=ctx.fields.filter(f=>!keys.has(f.key));
    const chosen=new Set(ctx.fields.filter(f=>keys.has(f.key)).map(f=>f.key));
    const inventory=[...candidates,...readOnly].sort((a,b)=>a.file.localeCompare(b.file)||a.offset-b.offset);
    const files=[...new Set(inventory.map(f=>f.file))];
    const dlg=dialog(ctx.root,'绑定源码参数',`
      ${lost.length?`<div class="callout warning">以下绑定的源文件已变化，请重新选取。应用选择将移除失效项。<br>${lost.map(f=>escape(f.label)).join('、')}</div>`:''}
      <div class="grid cols-2">
        <label class="field">源文件<select name="file"><option value="">全部源文件</option>${files.map(file=>option(file,file)).join('')}</select></label>
        <label class="field">查找变量<input name="search" type="search" placeholder="变量名，如 ur_list、dt…"></label>
      </div>
      ${candidates.some(isPair)?'<small class="muted">勾选或取消任一序列时，ur_list 和 t_duration_list 会一起变更。阶段数和总时长自动计算。</small>':''}
      <div class="wb-scan-filters">
        <label>范围 <select name="scopeFilter"><option value="all">全部识别项</option>
          <option value="selectable">可绑定</option><option value="declared">声明初值与常量</option>
          <option value="array">数组与下标元素</option><option value="coefficient">表达式系数</option><option value="chosen">已勾选</option>
          <option value="locked">平台管理与表达式</option></select></label>
        <small class="muted">可绑定 ${candidates.length} 项 · 只读 ${readOnly.length} 项</small>
      </div>
      <small class="muted">按源码列出数值赋值，包括局部初值。请按文件、行号和作用域选择实际输入。</small>
      <div class="wb-candidates"></div>
      <div class="row between"><small aria-live="polite" class="muted" data-count></small>
        <button class="btn primary" type="submit">应用选择</button>
      </div>`);
    dlg.classList.add('wb-wide');
    const form=dlg.querySelector('form');
    const list=form.querySelector('.wb-candidates');
    let visibleCount=0;
    function count(){ form.querySelector('[data-count]').textContent='匹配 '+visibleCount+' 项 · 已选 '+chosen.size+' 项'; }
    function filter(){
      const query=form.elements.search.value.trim().toLowerCase();
      const file=form.elements.file.value;
      const scope=form.elements.scopeFilter.value;
      const found=inventory.filter(f=>{
        if(file && f.file!==file)return false;
        if(scope==='selectable' && f.reason)return false;
        if(scope==='declared' && !(isPair(f)||['常量声明','声明初值'].includes(f.origin)))return false;
        if(scope==='array' && !isArray(f) && !f.var.includes('('))return false;
        if(scope==='coefficient' && !f.expression)return false;
        if(scope==='chosen' && !chosen.has(f.key))return false;
        if(scope==='locked' && !f.reason)return false;
        return [f.var,f.declaration,f.label,f.scope,f.file,f.reason,f.expression].join(' ').toLowerCase().includes(query);
      });
      if(query)found.sort((a,b)=>Number(b.var===query)-Number(a.var===query));
      visibleCount=found.length;
      list.innerHTML=found.map(f=>`<label class="wb-candidate${f.reason?' wb-readonly-item':''}">
        <input type="checkbox" value="${f.key}" ${f.reason?'disabled':chosen.has(f.key)?'checked':''}>
        <span><strong>${escape(f.declaration||f.var)} = ${escape(f.original)}</strong>
          <small>${escape(f.file)} · 第 ${f.line} 行${f.scope?' · '+escape(f.scope):''}${f.origin?' · '+escape(f.origin):''}</small>
          ${f.expression?'<small>原表达式　'+escape(f.expression)+'</small>':''}
          ${f.sourceMode==='link'?'<small>默认关联 '+escape(f.sourceExpr)+'，可改为自主输入</small>':''}
          ${f.reason?'<small>'+escape(f.reason)+'</small>':''}</span>
        <small>${f.reason?(f.kind==='expression'?'源码关系':'平台管理'):kindName(f)}</small></label>`).join('') || '<p class="muted">没有符合条件的赋值。</p>';
      list.scrollTop=0;
      count();
    }
    form.elements.search.oninput=filter;
    form.elements.file.onchange=filter;
    form.elements.scopeFilter.onchange=filter;
    list.onchange=e=>{
      const box=e.target;
      const field=candidates.find(f=>f.key===box.value);
      if(!field)return;
      const group=isPair(field)?candidates.filter(f=>isPair(f)&&f.file===field.file):[field];
      for(const f of group){
        if(box.checked)chosen.add(f.key);else chosen.delete(f.key);
        const visible=list.querySelector('input[value="'+f.key+'"]');
        if(visible)visible.checked=box.checked;
      }
      if(form.elements.scopeFilter.value==='chosen')filter();else count();
    };
    filter();
    form.onsubmit=e=>{
      e.preventDefault();
      const byKey=new Map(candidates.map(f=>[f.key,f]));
      ctx.fields=[...chosen].map(key=>{
        const f=byKey.get(key),prior=old.get(key);
        return prior && (ctx.item.solver!=='ERA'||prior.original===f.original)?prior:{min:'',max:'',advanced:false,...f};
      });
      dlg.close();
      ctx.dirty=true;
      showPanel(ctx);
    };
    form.elements.search.focus();
  }

  const sourceNames={input:'自主输入',original:'保留原值',link:'自动关联',formula:'公式计算'};
  const sourceAlias=f=>f.var.replace(/[^a-zA-Z0-9_]+/g,'_').replace(/_+$/,'');
  const sourceLabel=f=>(sourceNames[f.sourceMode||'input']||'')+(['link','formula'].includes(f.sourceMode)?' · '+f.sourceExpr:'');
  const locked=f=>!!f.sourceMode && f.sourceMode!=='input';
  function sourcePicker(f,fields,era) {
    const env=era?{lsa_interval:'LSA 采样间隔',lsa_dt:'LSA 时间步长',lsa_cdcl:'LSA 输出间隔（步）',lsa_amp:'LSA 扰动幅值',lsa_re:'LSA 雷诺数',lsa_cu:'LSA Cu',lsa_n:'LSA n',lsa_beta:'LSA 黏度比'}:
      {grid_elements:'网格单元数',grid_nodes:'网格节点数',grid_xmin:'网格 x 最小值',grid_xmax:'网格 x 最大值',grid_ymin:'网格 y 最小值',grid_ymax:'网格 y 最大值'};
    if(!era)Object.assign(env,{case_re:'来源工况 · Re',case_n:'来源工况 · n',case_cu:'来源工况 · Cu',case_beta:'来源工况 · 黏度比',case_m:'来源工况 · 质量比',case_speed:'来源工况 · 折合流速',case_dt:'来源工况 · 时间步长',case_cdcl:'来源工况 · 输出间隔',case_duration:'来源工况 · 时长',case_amp:'来源工况 · 扰动',case_chi:'来源工况 · χ',case_delta:'来源工况 · Δ'});
    const links=Object.entries(env).concat(fields.filter(g=>g!==f).map(g=>[sourceAlias(g),g.label]));
    const mode=f.sourceMode||'input';
    return `<div class="wb-source">
      <label>参数来源 <select data-field="sourceMode" aria-label="${escape(f.var)} 参数来源">${options(sourceNames,mode)}</select></label>
      ${mode==='link'?`<select data-field="sourceExpr" aria-label="${escape(f.var)} 关联参数"><option value="">选择来源</option>${links.map(([k,v])=>option(k,v+' · '+k,k===f.sourceExpr)).join('')}</select>`:
        mode==='formula'?`<input data-field="sourceExpr" aria-label="${escape(f.var)} 公式" maxlength="180" placeholder="${era?'lsa_dt * lsa_cdcl':'re * 2'}" value="${escape(f.sourceExpr||'')}">`:
        `<small class="muted">${mode==='original'?'提交时沿用源码':'提交时可修改'} · 引用名 <code>${escape(sourceAlias(f))}</code></small>`}
      ${mode==='formula'?'<small class="muted">可用四则运算、括号、sum、length 及 '+escape(links.map(a=>a[0]).join('、'))+'</small>':''}
    </div>`;
  }
  function fieldsPanel(fields,era){
    return `<div class="row between">
      <div><h3>提交参数 <span class="wb-qty">${fields.length}</span></h3><small class="muted">勾选高级的参数将在提交表单中折叠。${era?'未绑定项沿用源程序默认值。':'固定基流和稳定性分析的质量比默认收在高级设置中。'}</small></div>
      <button type="button" class="btn" data-scan>＋ 绑定参数</button></div>
      ${fields.length?`<div class="wb-map">
       <div class="wb-field-head"><span>源码变量</span><span>显示名称</span><span>默认值</span><span>高级</span><span></span></div>
       ${fields.map((f,i)=>`<div data-index="${i}" class="wb-binding${isArray(f)?' wb-array':''}">
         <div class="wb-field-line">
           <button class="wb-var" type="button" data-extra aria-expanded="false"><strong>${escape(f.var)}</strong><small>${f.kind==='vector'?f.count+' 项 · ':''}${escape(f.file.split('/').pop())} · L${f.line}</small></button>
           <input data-field="label" aria-label="${escape(f.var)} 显示名称" maxlength="48" value="${escape(f.label)}">
           <input data-field="default" aria-label="${escape(f.var)} 默认值" maxlength="${isArray(f)?12000:48}" value="${escape(locked(f)?(f.sourceMode==='original'?f.sourceDefault:'提交时解析'):f.default)}" ${locked(f)?'disabled':''} spellcheck="false">
           <label class="wb-advanced"><input data-field="advanced" type="checkbox" aria-label="${escape(f.var)} 高级" ${f.advanced?'checked':''}><span>高级</span></label>
           <button type="button" data-unbind class="btn quiet" aria-label="解绑 ${escape(f.var)}"${isPair(f)?' title="同时解绑两组数组"':''}>解绑</button>
         </div>
         ${sourcePicker(f,fields,era)}
         <div class="wb-extra" hidden>
          <span><small>${escape(f.file)} · ${escape(f.scope)} · 第 ${f.line} 行</small>
          <code>${escape(f.declaration||f.var)} = ${escape(f.original)}</code></span>
          ${['min','max'].map((bound,j)=>`<label class="field">${j?'上限':'下限'}<input data-field="${bound}" placeholder="不限" maxlength="48" value="${escape(f[bound])}"></label>`).join('')}
         </div>
       </div>`).join('')}
       </div><small class="muted">点击变量名可核对原始赋值和上下限。${era?'质量比和折合流速可填写 [起点,终点;步长] 或多个单值。r、s 填写乘以 alm 前的系数。':'普通数组按原长度用逗号分隔，保留顺序和重复值。'}</small>`
       :'<div class="wb-blank">选择「绑定参数」，从源程序中选取可修改的数值。</div>'}`;
  }


  function monitorPanel(ctx) {
    const m=ctx.rule;
    const sfd=ctx.item.event==='SFD' || m.file?.toLowerCase().endsWith('sfd_error.txt');
    const field=(caption,key,type='text')=>`<label class="field">${caption}
      <input data-rule="${key}" type="${type}" ${type==='number'?'min="1" step="1"':''} value="${escape(m[key] ?? (key==='settleWindow'?'5':''))}"></label>`;
    return `<label class="wb-check"><input data-enable type="checkbox" ${ctx.enabled?'checked':''}>启用收敛判据</label>
      <section class="stack" data-settings ${ctx.enabled?'':'hidden'}>
        ${field('输出文件 · 相对工程路径','file')}
        <div class="grid cols-2">${field('时间列（从 1 开始）','timeCol','number')}${field('误差列','valueCol','number')}</div>
        <div class="grid cols-3">
          <label class="field">比较方式<select data-rule="op">${options({'<=':'≤ 小于等于','<':'< 小于'},m.op)}</select></label>
          ${field('容许误差 ε','epsilon')}${field('连续达标次数','consecutive','number')}
        </div>
        ${sfd?field('峰后连续达标时长','settleWindow'):''}
        <label class="wb-check"><input type="checkbox" data-rule="resetZero" ${m.file?.toLowerCase().endsWith('sfd_error.txt')?'checked disabled':m.resetZero?'checked':''}>跳过滤波重置的零值，重新计数</label>
        <div class="row between"><small class="muted">SFD 先确认回弹结束，再从跌破阈值累计达标时长，并检查残差整体下降。重置时重新判断。</small>
        <button class="btn" data-replay>回放已有输出</button></div>
        <div data-result aria-live="polite">${ctx.report?report(ctx.report):''}</div>
        <small class="muted">回放只读取现有文件。自动保存基流与退出需要求解器支持。</small>
      </section>`;
  }

  function tracePlot(r) {
    const start=r.trace[0][0], end=r.last.time;
    if(end<=start)return '';
    const levels=[r.threshold,...r.trace.flatMap(p=>p.slice(1))].filter(n=>n>0).map(Math.log10);
    const top=Math.ceil(Math.max(...levels));
    const bottom=Math.min(top-1,Math.floor(Math.min(...levels)));
    const x=t=>((t-start)*800/(end-start)).toFixed(2);
    const y=v=>(160*(top-(v>0?Math.log10(v):bottom))/(top-bottom)).toFixed(2);
    const line=col=>r.trace.map(p=>x(p[0])+','+y(p[col]));
    const upper=line(2);
    const band=upper.concat(line(1).reverse()).join(' ');
    const level=y(r.threshold);
    return `<div class="wb-chart" role="img" aria-label="残差随时间变化，对数纵轴，橙色虚线为判定阈值">
      <div class="row between"><small>误差范围 · 对数刻度</small><small class="wb-threshold">┄ ε = ${r.threshold.toExponential()}</small></div>
      <div class="wb-axis">
        <span>1e${top}</span><span>1e${bottom}</span>
        <svg viewBox="0 0 800 160" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="${band}" fill="#9dd4be" />
          <polyline points="${upper.join(' ')}" stroke="#087862" fill="none" stroke-width="1.35" vector-effect="non-scaling-stroke"/>
          <line x1="0" y1="${level}" x2="800" y2="${level}" stroke="#ac5613" stroke-dasharray="6 4" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
        </svg>
        <div class="row between"><span>${Number(start.toPrecision(8))}</span><span>时间 t</span><span>${Number(end.toPrecision(8))}</span></div>
      </div></div>`;
  }

  function report(r) {
    const t=p=>Number(p.time.toPrecision(10));
    return `<div class="wb-report">
       <div class="row between"><strong>${r.first?'首次达标　t = '+(r.first.stopTime ?? t(r.first)):'未满足收敛条件'}</strong>
       <span class="pill ${r.passed?'success':'warn'}">${r.passed?'末段达标':'末段未达标'}</span></div>
       <div>末时刻 ${t(r.last)}　误差 ${r.last.error.toExponential(5)}　连续达标 ${r.last.streak} 次</div>
       ${r.rebound?`<div class="wb-threshold">首次达标后，t = ${t(r.rebound)} 时误差再次超限。最后一次超限在 t = ${t(r.lastOver)}。</div>`:''}
       ${tracePlot(r)}
       <small class="muted">有效时间点 ${r.count.toLocaleString('zh-CN')} · 重复时刻 ${r.duplicates} · 过滤零值 ${r.resets} · 无效行 ${r.skipped}</small>
       <details><summary>查看最后 ${r.tail.length} 个时间点</summary>
        <table class="table"><thead><tr><th>时间</th><th>误差</th><th>连续次数</th></tr></thead><tbody>
        ${r.tail.map(s=>`<tr><td>${t(s)}</td><td>${s.error.toExponential(6)}</td><td>${s.streak}</td></tr>`).join('')}
        </tbody></table></details></div>`;
  }

  function arraySummary(fields){
    const arrays=fields.filter(isPair);
    if(arrays.length!==2)return '点「＋ 绑定参数」选择 ur_list 和 t_duration_list。阶段数和计算总时长由两组数组自动确定。';
    const expand=window.ResearchOperations?.expandRange;
    const read=name=>{
      const raw=arrays.find(f=>f.var===name).default.trim();
      if(expand)return expand(raw,{ordered:true,allowDescending:true,allowScientific:true,maxItems:200,label:name}).map(Number);
      return raw.replace(/^\(\/|\/\)$|^\[|\]$/g,'').replace(/&/g,'').split(/[,，、]/).map(v=>Number(v.trim().replace(/[dD]/,'e')));
    };
    let speeds,times;
    try{ speeds=read('ur_list'); times=read('t_duration_list'); }
    catch(err){ return err.message; }
    if(speeds.length!==times.length)return '两组数组长度不一致。流速 '+speeds.length+' 项，时长 '+times.length+' 项。';
    if(speeds.length<2||speeds.length>200||[...speeds,...times].some(n=>!Number.isFinite(n)||n<=0))
      return '请用逗号或 [起点,终点;步长] 提供 2 至 200 个正数。';
    const up=speeds.every((v,i)=>!i||v>=speeds[i-1]);
    if(!up&&!speeds.every((v,i)=>!i||v<=speeds[i-1]))return '请按递增或递减顺序填写流速。相邻流速可以相同。';
    const total=Number(times.reduce((a,b)=>a+b,0).toPrecision(14));
    return 'num_ur_steps = '+speeds.length+'　·　tmax_calc = '+total+'　·　'+(up?'递增':'递减')+
      '。支持逗号分隔单值或 [起点,终点;步长]，按位置配对，保留重复值。';
  }

  function showPanel(ctx) {
    const panel=ctx.root.querySelector('[data-editor]');
    const {item}=ctx;
    const era=item.solver==='ERA';
    panel.innerHTML=`
      <div class="wb-tabs">
        <button data-tab="fields" aria-pressed="${ctx.tab==='fields'}">参数接口</button>
        ${era||item.solver==='MATLAB'||item.scriptAdapter?'':`<button data-tab="monitor" aria-pressed="${ctx.tab==='monitor'}">收敛监测</button>`}
      </div>
      <div class="stack wb-tab-body">${ctx.tab==='fields'?
        (item.scriptAdapter?`<div class="callout">${escape(item.solver)} · 只读扫描主文件。保存后可在提交页预览并下载修改副本，不执行源程序。</div>`:'')+
        (item.pairedArrays?'<div class="callout" data-array-info aria-live="polite"></div>':'')+
        (era?`<div class="callout"><strong>MATLAB · ERA/ROM-LSA</strong>　读取 cdcl.txt 第三列。未绑定的 aa 和 D 默认关联 LSA，绑定后可自行选择参数来源。<br>
         <label><input type="checkbox" data-era-frozen ${ctx.eraFrozen?'checked':''}> 冻结黏度 ERA，仅匹配冻结黏度 LSA</label></div>`:'')+
        fieldsPanel(ctx.fields,era):monitorPanel(ctx)}</div>
      <div class="wb-footer">
        <small class="muted" data-save-status role="status"></small>
        <div class="row">
          <button class="btn" data-save>保存接口</button>
          <button class="btn primary" data-preview></button>
        </div>
      </div>`;
    const find=s=>panel.querySelector(s);
    function status(){
      find('[data-save-status]').textContent=ctx.dirty?'有未保存的修改':'已保存 · 版本 '+item.version;
      find('[data-save]').disabled=!ctx.dirty;
      find('[data-preview]').textContent=ctx.dirty?'保存并去提交 ↗':'前往提交工况 ↗';
      find('[data-preview]').disabled=!ready({...item,fields:ctx.fields});
      const info=find('[data-array-info]');
      if(info)info.textContent=arraySummary(ctx.fields);
    }
    status();
    if(era)find('[data-era-frozen]').onchange=e=>{ctx.eraFrozen=e.target.checked;ctx.dirty=true;status()};
    panel.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>{
      ctx.tab=btn.dataset.tab;
      message(ctx.root,'');
      showPanel(ctx);
    });
    panel.querySelectorAll('[data-index]').forEach(row=>{
      const i=Number(row.dataset.index);
      row.querySelector('[data-unbind]').onclick=()=>{
        if(isPair(ctx.fields[i]))ctx.fields=ctx.fields.filter(f=>!isPair(f));
        else ctx.fields.splice(i,1);
        ctx.dirty=true;
        showPanel(ctx);
      };
      row.querySelector('[data-extra]').onclick=e=>{
        const extra=row.querySelector('.wb-extra');
        extra.hidden=!extra.hidden;
        e.currentTarget.setAttribute('aria-expanded',String(!extra.hidden));
      };
    });
    panel.oninput=e=>{
      const input=e.target;
      if(input.hasAttribute('data-era-frozen'))return;
      const val=input.type==='checkbox'?input.checked:input.value;
      if(input.dataset.field) {
        const f=ctx.fields[Number(input.closest('[data-index]').dataset.index)];
        f[input.dataset.field]=val;
        if(input.dataset.field==='sourceMode'){
          f.sourceDefault??=f.original;
          if(val!=='formula')f.sourceExpr='';
          ctx.dirty=true;showPanel(ctx);return;
        }
      }
      else{
        if(input.hasAttribute('data-enable')){
          ctx.enabled=val;
          find('[data-settings]').hidden=!val;
        } else if(input.dataset.rule) ctx.rule[input.dataset.rule]=val;
        ctx.report=null;
        find('[data-result]').replaceChildren();
      }
      ctx.dirty=true;
      status();
    };
    const run=find('[data-replay]');
    if(run)run.onclick=()=>perform(ctx.root,run,async()=>{
      const rule=JSON.stringify(ctx.rule);
      run.textContent='回放中…';
      try{
        const data=await ctx.action('replay',{monitor:ctx.rule});
        if(rule!==JSON.stringify(ctx.rule) || !ctx.enabled || !run.isConnected)return;
        ctx.report=data;
        find('[data-result]').innerHTML=report(data);
      }finally{run.textContent='回放已有输出';}
    });
    const scan=find('[data-scan]');
    if(scan)scan.onclick=()=>perform(ctx.root,scan,async()=>{
      const {candidates,readOnly=[]}=await ctx.action('scan');
      if(!candidates.length && !readOnly.length)throw new Error('未识别到数值赋值，请核对选中的工程或源文件。');
      if(scan.isConnected)chooseFields(ctx,candidates,readOnly);
    });
    for(const button of [find('[data-save]'),find('[data-preview]')]){
      button.onclick=()=>perform(ctx.root,button,async()=>{
        const go=button.hasAttribute('data-preview');
        if(ctx.dirty){
          panel.inert=true;
          let result;
          try {result=await ctx.action('configure',{fields:ctx.fields,monitor:ctx.enabled?ctx.rule:null,eraFrozen:ctx.eraFrozen});}
          finally{panel.inert=false;}
          if(!panel.isConnected)return;
          ctx.resources=result.resources;
          ctx.dirty=false;
          if(!go){
            selectResource(ctx,item.id);
            return;
          }
        }
        ctx.app.navigate('submit?program='+item.id);
      });
    }
  }

  const libGroup = r => r.library?.group || (r.mode==='builtin'?'平台内置':'自主添加');
  const libLang = r => r.library?.language || ({py:'Python',m:'MATLAB',mcr:'Tecplot',js:'JavaScript'})[r.path.split('.').pop().toLowerCase()] || '其他';
  // One navigation entry per workflow. Each member retains its own source, path and deep link.
  function libraryEntries(resources, active) {
    const groups=new Map();
    for(const r of resources){
      const key=r.library?.bundle || r.id;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    return [...groups.values()].map(files=>{
      const selected=files.find(f=>f.id===active)||files[0];
      return files.length===1 ? selected : {...selected,files};
    });
  }
  const members=r=>r.files || [r];
  function libraryInfo(item) {
    const info=item.library;
    if(!info)return '';
    return `${item.files?`<label class="field">功能文件 · ${item.files.length} 项<select data-lib-file>${item.files.map(f=>option(f.id,f.library.file+' · '+f.name,f.id===item.id)).join('')}</select></label>`:''}
      <div class="wb-lib-tags"><span>${escape(info.group)}</span><span>${escape(info.language)}</span><code>${escape(info.file)}</code></div>
      <div class="wb-caption">工作台副本</div>`;
  }
  function libraryDetail(item) {
    const info=item.library;
    if(!info)return '';
    return `<section class="wb-library-detail">
      <details ${info.sources.length===1?'open':''}><summary>来源文件 · ${info.sources.length}</summary>
        ${info.sources.map((src,i)=>`<div class="wb-path"><code>${escape(src)}</code><button type="button" data-original="${i}" class="btn quiet">复制原路径</button></div>`).join('')}
      </details>
      <p class="muted">${info.group.startsWith('平台 ·')?'这是平台代码的留存副本，平台仍使用原文件。':'仅供查阅与复用。历史脚本可能包含固定路径、写入或清理操作，请先核对输入输出。'}</p>
      <details data-preview-code><summary>查看源码</summary><pre tabindex="0" aria-label="源码预览"></pre></details>
    </section>`;
  }
  function libraryRail(ctx,list,item) {
    const {root,app,category}=ctx;
    const box=root.querySelector('[data-lib-filter]');
    const filters=app.state.libraryFilters ||= {};
    const state=filters[category] ||= {q:'',group:'',language:''};
    const menu=(label,key,fn)=>`<select aria-label="${label}" data-filter="${key}"><option value="">${label}</option>${[...new Set(list.flatMap(members).map(fn))].map(s=>option(s,s,state[key]===s)).join('')}</select>`;
    box.innerHTML=`<input type="search" aria-label="搜索资源" placeholder="名称、文件名、用途…" data-filter="q">
      ${menu('全部用途','group',libGroup)}${menu('全部语言','language',libLang)}
      <div class="row between"><small class="muted" role="status"></small><button class="btn quiet" type="button">重置</button></div>`;
    const rows=[...root.querySelectorAll('.wb-library-list .wb-rsrc')];
    const controls=[...box.querySelectorAll('[data-filter]')];
    const search=controls[0];
    search.value=state.q;
    function filter() {
      for(const el of controls)state[el.dataset.filter]=el.value;
      const keywords=state.q.toLowerCase().trim().split(/\s+/);
      let count=0;
      list.forEach((r,i)=>{
        const matches=members(r).filter(f=>{
          const key=[f.library?.bundle,f.name,f.description,f.library?.file||f.path,libGroup(f),libLang(f)].join(' ').toLowerCase();
          return (!state.group || state.group===libGroup(f)) && (!state.language || state.language===libLang(f)) && keywords.every(w=>key.includes(w));
        });
        const exact=matches.find(f=>f.library?.file.toLowerCase()===state.q.trim().toLowerCase());
        const target=exact||matches.find(f=>f.id===r.id)||matches[0];
        rows[i].hidden=!target;
        rows[i].dataset.id=target?.id||r.id;
        rows[i].setAttribute('aria-pressed',String(target?.id===item.id));
        if(r.files && target)rows[i].querySelector('small').textContent=exact || matches.length===1?target.library.file:r.files.length+' 个文件 · '+[...new Set(r.files.map(libLang))].join(' / ');
        if(!rows[i].hidden)count++;
      });
      box.querySelector('small').textContent=`显示 ${count} / ${list.length} 项`;
      const activeRow=rows[list.indexOf(item)];
      const empty=activeRow.hidden || activeRow.dataset.id!==item.id;
      root.querySelector('.wb-right').hidden=empty;
      const hint=root.querySelector('[data-lib-hint]');
      hint.hidden=!empty;
      hint.textContent=count?'选择一项查看用途、路径与源码。':'没有匹配的资源，请调整筛选条件。';
    }
    function reset(){for(const el of controls)el.value='';filter();}
    box.querySelector('button').onclick=reset;
    for(const el of controls)el.oninput=filter;
    filter();
    const active=rows[list.indexOf(item)];
    if(active.hidden)reset();
    const rail=active.parentElement;
    rail.scrollTop=Math.max(0,active.offsetTop-rail.clientHeight/3);
    const files=root.querySelector('[data-lib-file]');
    if(files)files.onchange=()=>{reset();app.navigate('bench?resource='+files.value);};
    if(!item.library)return;
    root.querySelectorAll('[data-original]').forEach(btn=>btn.onclick=()=>perform(root,btn,async()=>{
      await navigator.clipboard.writeText(item.library.sources[Number(btn.dataset.original)]);
      btn.textContent='已复制';
      setTimeout(()=>btn.textContent='复制原路径',1600);
    }));
    const preview=root.querySelector('[data-preview-code]');
    preview.ontoggle=async()=>{
      if(!preview.open || preview.dataset.loaded)return;
      const pre=preview.querySelector('pre');
      preview.dataset.loaded='loading';
      pre.textContent='读取中…';
      try{
        pre.textContent=(await ctx.action('library-source')).source;
        preview.dataset.loaded='yes';
      }catch(err){delete preview.dataset.loaded;pre.textContent=err.message;}
    };
  }

  function selectResource(ctx, id) {
    const {resources,category,root}=ctx;
    const byCategory=key=>libraryEntries(resources.filter(r=>r.category===key),id);
    const list=category==='meshes'?meshOptions(resources):byCategory(category);
    const library=list.some(r=>r.library);
    if(library && !id && ctx.app.state.libraryFilters)delete ctx.app.state.libraryFilters[category];
    const item=list.find(r=>r.id===id)||(library && list.find(r=>r.library))||list[0];
    ctx.item=item;
    ctx.dirty=false;
    ctx.action=(action,props={})=>request(ctx.token,{action,id:item.id,version:item.version,...props});
    root.innerHTML=`<header class="page-head">
      <div><div class="eyebrow">数据与资源</div><h1>工作台</h1></div>
      <button class="btn primary" data-add>＋ 添加资源</button>
      </header>
      <div class="wb-categories" aria-label="资源类型">
        ${Object.entries(categories).map(([key,label])=>`<button data-cat="${key}" aria-pressed="${key===category}">${label}<span>${byCategory(key).length}</span></button>`).join('')}
      </div>
      <div data-notice role="status" hidden></div>
      ${!item?`<div class="panel wb-blank"><h2>还没有登记${categories[category]}</h2><button class="btn" data-add>＋ 添加${categories[category]}</button></div>`:`
      <div class="wb-columns${library?' wb-library':''}">
        <section class="panel wb-rail" aria-label="资源列表">
          <div class="wb-caption">${categories[category]}目录</div>
          ${library?'<div data-lib-filter></div><div class="wb-library-list">':''}
          ${list.map(r=>`<button class="wb-rsrc" data-id="${r.id}" aria-pressed="${r.id===item.id}">
            <strong>${escape(r.library?.bundle || r.name)}</strong><small>${r.library?escape(libLang(r)+' · '+r.library.file):r.grid?countText(r.grid.elements)+' 单元 · '+countText(r.grid.nodes)+' 节点':modeName[r.mode]}${r.category==='programs' && r.mode!=='builtin'?' · '+r.fields.length+' 个参数':''}</small></button>`).join('')}
          ${library?'</div>':''}
        </section>
        ${library?'<div class="panel wb-blank" data-lib-hint hidden></div>':''}
        <section class="panel wb-right">
          <header class="stack wb-tight">
            <div class="row between"><div class="row"><h2>${escape(item.name)}</h2>
              <span class="pill">${item.mode==='builtin'?badge(item):item.event?(ready(item)?'已绑定':'待绑定'):modeName[item.mode]}</span></div>
              ${item.mode==='builtin'?'':`<div class="row"><button class="btn quiet" data-edit>编辑</button><button class="btn quiet" data-remove>移除</button></div>`}
            </div>
            ${item.description?`<p class="muted">${escape(item.description)}</p>`:''}
            ${libraryInfo(item)}
            <div class="wb-path"><code>${escape(item.path)}</code><button type="button" data-copy class="btn quiet">复制路径</button></div>
          </header>
          ${libraryDetail(item)}
          ${category==='scripts'&&/\.(py|c|cpp|cc|cxx|h|hpp|[mc]?js|m)$/i.test(item.path)?'<div class="wb-actions"><button class="btn" data-bind-script>配置参数接口</button></div>':''}
          ${item.id==='fom'?'<div class="wb-actions"><a class="btn primary" href="#submit">提交 FOM 工况 ↗</a><button class="btn" data-custom-fom>配置 FOM 自定义接口</button></div><small class="muted">首次使用会登记同一套源码的独立接口，保留原提交表单。</small>':''}
          ${item.grid?meshDetail(item):''}
          <div data-editor></div>
        </section>
      </div>`}`;
    const mayLeave=()=>!ctx.dirty || confirm('当前接口的修改尚未保存。放弃修改并继续吗？');
    root.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{if(mayLeave())editResource(ctx);});
    root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{
      if(category!==b.dataset.cat && mayLeave())ctx.app.navigate('bench?type='+b.dataset.cat);
    });
    root.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{
      if(item.id!==b.dataset.id && mayLeave())ctx.app.navigate('bench?resource='+b.dataset.id);
    });
    if(!item)return;
    if(library)libraryRail(ctx,list,item);
    const bindScript=root.querySelector('[data-bind-script]');
    if(bindScript)bindScript.onclick=()=>{
      const existing=resources.find(r=>r.category==='programs'&&r.path===item.path);
      if(existing)ctx.app.navigate('bench?resource='+existing.id);
      else editResource(ctx,null,{category:'programs',path:item.path,name:item.name});
    };
    const copy=root.querySelector('[data-copy]');
    copy.onclick=()=>perform(root,copy,async()=>{
      await navigator.clipboard.writeText(item.path);
      copy.textContent='已复制';
      setTimeout(()=>copy.textContent='复制路径',1800);
    });
    if(item.id==='fom'){
      const customize=root.querySelector('[data-custom-fom]');
      customize.onclick=()=>perform(root,customize,async()=>{
        const result=await request(ctx.token,{id:item.id,version:item.version,action:'custom-interface'});
        ctx.app.navigate('bench?resource='+result.selected);
      });
    }
    if(item.mode==='builtin')return;
    root.querySelector('[data-edit]').onclick=()=>{if(mayLeave())editResource(ctx,item);};
    const remove=root.querySelector('[data-remove]');
    remove.onclick=()=>perform(root,remove,async()=>{
      if(!confirm('从工作台移除「'+item.name+'」的登记及接口配置？磁盘文件将保留。'))return;
      await ctx.action('remove');
      ctx.app.navigate('bench?type='+category);
    });
    if(category!=='programs')return;
    ctx.fields=structuredClone(item.fields);
    ctx.eraFrozen=!!item.eraFrozen;
    ctx.rule=structuredClone(item.monitor || defaults(item.solver||item.event));
    ctx.enabled=!!item.monitor;
    showPanel(ctx);
  }


  function hostPicker(form, ctx, protocol) {
    const select=form.querySelector('[data-host]');
    const slots=form.querySelector('[data-capacity]');
    const send=form.querySelector('[data-send]');
    let latest=[];
    const mode=form.querySelector('[data-op-field=buildMode]');
    const minProtocol=()=>Math.max(protocol,mode.value==='Debug'?12:11);
    const refresh=()=>{
      const host=latest.find(h=>h.id===select.value);
      const needsUpgrade=host?.connection==='online' && host.protocol<minProtocol();
      const valid=host?.connection==='online' && host.protocol>=8 && !needsUpgrade;
      send.disabled=!valid || form.hasAttribute('data-busy');
      slots.textContent=valid?(host.free>0?'当前可用 '+host.free+' / '+host.capacity+' 个空位':'暂无空位，提交后进入待算池'):
        latest.length?'请选择已连接的工位，超出空位的任务自动排队。':'暂未收到工位状态。';
      if(needsUpgrade)slots.textContent='该计算需要第 '+minProtocol()+' 版工位接收程序。';
      return valid?host:null;
    };
    async function poll(){
      if(!form.isConnected)return;
      try {
        const res=await fetch('/api/bench-hosts',{cache:'no-store',signal:AbortSignal.timeout(7000)});
        if(!res.ok)throw Error();
        latest=(await res.json()).hosts;
        const value=select.value;
        const choices=latest.map(h=>{
          const status=h.connection!=='online'?'未连接':!(h.protocol>=8)?'需升级至第 8 版':'可用 '+h.free+' / '+h.capacity;
          const opt=new Option(h.name+' · '+status,h.id);
          opt.disabled=h.connection!=='online'||!(h.protocol>=8);
          return opt;
        });
        if(choices.some((o,i)=>o.text!==select.options[i+1]?.text || o.value!==select.options[i+1]?.value)
            || choices.length+1!==select.options.length){
          select.replaceChildren(new Option('选择执行主机',''),...choices);
          select.value=value;
        }
      } catch { latest=[]; }
      if(!form.isConnected)return;
      refresh();
      setTimeout(poll,4000);
    }
    select.onchange=mode.onchange=refresh;
    poll();
    return refresh;
  }

  const replacementMode=tag=>tag==='续算工况'?'continue':tag==='重算工况'?'restart':'';
  const runPayload=(host,draft,plan)=>({host:host.id,program:'workbench-fem-v1',drafts:[{...draft,runHash:plan.runHash}]});
  async function reviewRuns(ctx,host,draft,plan){
    const response=await fetch('/api/replacement-plan',{method:'POST',
      headers:{'Content-Type':'application/json','X-Platform-Token':ctx.token},
      body:JSON.stringify(runPayload(host,draft,plan)),signal:AbortSignal.timeout(60000)});
    const result=await response.json();
    if(!response.ok || !result.ok)throw Error(result.error||'原记录校验失败');
    return result;
  }

  function replacementSummary(review,records){
    if(!review)return '';
    const byId=new Map(records.map(r=>[r.id,r]));
    const rows=review.items.map(item=>{
      const row=byId.get(item.oldId);
      const from=Number(Number(item.previous).toPrecision(11));
      const caption=[row.stages?'连续演化':item.point?'Uᵣ = '+item.point:'固定圆柱',row.hostName,'第 '+item.execution+' 次','原末时刻 '+from,
        'Δt = '+item.dt,'β = '+item.beta].join(' · ');
      const change=item.mode==='continue'?
        (item.requested?'期望 t = '+item.requested+' · ':'')+item.file+' · 从 t = '+item.at+' 续算至 '+item.end+
          (Number(item.at)<from?'，替换 ('+item.at+', '+from+'] 的原时程':'，保留起点及以前的时程'):
        '从头重算至 '+item.end;
      return '<li><strong>'+escape(caption)+'</strong><div>'+escape(change)+
        (item.hasResults?' · 原后处理将标为待更新':'')+'</div></li>';
    }).join('');
    return '<section class="wb-review"><h3>确认替换 '+review.items.length+' 份归置记录</h3><ul>'+rows+
      '</ul><small>新结果回传并通过校验后才替换原记录。撤销或计算失败时保留原结果。</small></section>';
  }

  function baseCaption(base) {
    if(!base)return '';
    return (base.automatic?'自动匹配':'手动选择')+' · '+base.file+' · t = '+Number(base.time.toPrecision(11))+' · '+base.label;
  }

  async function confirmRun(ctx, host, program, draft, plan, resource,review,summary) {
    const immediate=Math.min(plan.count,host.free);
    const dlg=dialog(ctx.root,'确认提交计算',`
      <p>${escape(window.ResearchFom.displayName(plan.name))}</p>
      <div class="wb-run-card">
        <strong>${escape(host.name)} · ${plan.count} 项计算任务 · ${escape(plan.buildMode)} x64</strong>
        <p>${window.ResearchOperations.executionLabels[draft.executionMode]} · ${draft.executionMode==='parallel'?'预计立即启动 '+immediate+' 项，待算 '+(plan.count-immediate)+' 项':'按池依次调度，同一池最多占用 1 个空位'}</p>
        <p>${escape(program.name)} · 版本 ${program.version}　${escape(resource.name)}</p>
        <p>${draft.tag==='续算工况'?'续算结束时刻':'计算时长'} ${escape(plan.duration)}　Δt = ${escape(plan.dt)}</p>
        ${plan.rangeInfo?`<p>${escape(plan.rangeInfo.map(row=>'Uᵣ '+row.speed+' · 时长 '+row.duration).join(' → '))}</p>`:plan.stages?`<p>${plan.stages.length} 个连续阶段 · ${escape(plan.stages.map(stage=>stage.speed).join(' → '))} · m = ${escape(draft.m)}</p>`:''}
        ${flowSummary(plan)}
        ${plan.event==='LSA'?'<p>'+escape(draft.tag==='续算工况'?'沿用 LSA 进度，不重复施加扰动':baseCaption(plan.base))+'</p>':''}
        ${draft.speeds?`<p>Uᵣ　${escape(draft.speeds)}　m = ${escape(draft.m)}</p>`:''}
        ${plan.event==='SFD'?`<p>${plan.monitor?'误差 '+escape(plan.monitor.op)+' '+escape(plan.monitor.epsilon)+'，连续 '+plan.monitor.consecutive+' 步，峰后连续达标 '+escape(plan.monitor.settleWindow??'5')+' 个时间单位，并确认整体下降':'未启用检测器，按时长结束'}</p>`:''}
        <p>${escape(draft.tag)}　${escape(draft.reason)}</p>
      </div>
      ${summary}
      <p class="muted">将复制工程并写入已核对的参数，发送至所选工位编译运行。工作台原程序保持不变。</p>
      <div class="wb-actions"><button class="btn" type="button" data-back>返回修改</button>
        <button type="submit" class="btn primary" data-confirm>确认并启动计算</button></div>`);
    const form=dlg.querySelector('form');
    const payload=runPayload(host,draft,plan);
    const signature=JSON.stringify(payload);
    if(ctx.app.state.interfaceRequest?.signature!==signature)
      ctx.app.state.interfaceRequest={signature,id:crypto.randomUUID()};
    payload.requestId=ctx.app.state.interfaceRequest.id;
    if(review)payload.confirmation=review.confirmation;
    let busy=false;
    dlg.oncancel=e=>{ if(busy)e.preventDefault(); };
    dlg.querySelector('[data-back]').onclick=()=>dlg.close();
    return new Promise(resolve=>{
      dlg.addEventListener('close',resolve,{once:true});
      form.onsubmit=async e=>{
        e.preventDefault();
        if(busy)return;
        busy=true;
        form.inert=true;
        const button=form.querySelector('[data-confirm]');
        button.textContent='正在提交…';
        try{
          const res=await fetch('/api/submit',{method:'POST',
            headers:{'Content-Type':'application/json','X-Platform-Token':ctx.token},
            body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});
          const result=await res.json();
          if(!res.ok || !result.ok){message(dlg,result.error||'提交失败，请核对工位。',true);return;}
          ctx.app.state.interfaceRequest=null;
          delete ctx.app.state.workbenchDrafts?.[program.id];
          dlg.close();
          ctx.app.navigate('compute');
          await window.ResearchOperations.refresh(ctx.app,true);
        } catch {
          message(dlg,'未收到回执，请先看计算看板。原样重试会复用本次提交编号。',true);
        } finally{
          form.inert=false;
          busy=false;
          button.textContent='确认并启动计算';
        }
      };
    });
  }

  function historyPicker(ctx, form, run, program, refreshHost) {
    const find=s=>form.querySelector(s);
    const tag=find('[data-tag]'), original=find('[data-original]'), at=find('[data-at]');
    const mesh=find('[data-mesh]'), dof=find('[data-dof]'), speeds=find('[data-speeds]');
    const base=find('[data-base]'), panel=find('[data-old-points]'), rule=find('[data-monitor-enabled]');
    const durationField=program.fields.find(f=>f.var==='tmax_calc');
    const end=durationField?find('[data-value="'+durationField.key+'"]'):find('[data-duration]');
    const ops=window.ResearchOperations;
    const records=run.records||[];
    const byId=new Map(records.map(r=>[r.id,r]));
    const caption=r=>[r.hostName,'第 '+r.execution+' 次','t = '+Number(Number(r.progress).toPrecision(11)),
      'Δt = '+r.dt,'β = '+r.beta,'接口 v'+r.version].join(' · ');
    original.add(new Option(records.length?'选择并载入原工况参数':'此程序暂无已同步的归置记录',''));
    for(const r of records){
      const title=window.ResearchFom.displayName(r.name)+(r.speed?' · Uᵣ = '+r.speed:'');
      original.add(new Option(title+' · '+caption(r),r.id));
    }
    let series=new Map();
    const updatePoints=()=>{
      const selected=byId.get(original.value);
      const previous=new Map([...panel.querySelectorAll('select')].map(s=>[s.dataset.point,s.value]));
      panel.replaceChildren();
      if(!selected || !selected.speed || !replacementMode(tag.value))return;
      let points;
      try {points=ops.expandSpeeds(speeds.value).map(String);}
      catch {return;}
      const missing=[];
      for(const point of points){
        const list=series.get(point);
        if(!list){missing.push(point);continue;}
        if(points.length===1 && point===selected.speed)continue;
        const label=document.createElement('label');
        label.className='field';
        label.textContent='Uᵣ = '+point;
        const select=document.createElement('select');
        select.dataset.point=point;
        if(list.length>1)select.add(new Option('请选择执行记录',''));
        for(const r of list)select.add(new Option(caption(r),r.id));
        const preferred=previous.get(point)||(point===selected.speed?selected.id:'');
        if(list.some(r=>r.id===preferred))select.value=preferred;
        label.append(select);
        panel.append(label);
      }
      if(missing.length){
        const warning=document.createElement('p');
        warning.className='callout error';
        warning.textContent='未找到同组已同步记录，Uᵣ = '+missing.slice(0,12).join('、')+(missing.length>12?'…':'');
        panel.prepend(warning);
      }
    };
    const load=()=>{
      const r=byId.get(original.value);
      const mode=replacementMode(tag.value);
      const resume=mode==='continue';
      find('[data-history]').hidden=!mode;
      find('[data-at-field]').hidden=!resume;
      if(end){
        const captionNode=end.closest('label').querySelector('span')||end.closest('label').firstChild;
        captionNode.textContent=resume?'续算结束时刻 t（总时长）':(durationField?.label||'计算时长上限');
        if(!resume)end.placeholder='';
      }
      if(base)base.closest('[data-base-panel]').hidden=resume;
      refreshHost();
      panel.replaceChildren();
      if(!mode)return;
      let hint=resume?(end?'填写续算结束时刻（总时长）。':'续算起点前的流速和时长须与原记录一致。')+'指定起点时选择最接近的有效 BIN，起点之后的旧时程将被替换。':
        '从头重新计算。新结果同步前会保留原记录。';
      if(run.event==='LSA')hint+=resume?' 使用原 LSA 的 BIN，保留步号和位移，不重新施加扰动。':' 需要选择已核实的 SFD 基流并重新施加扰动。';
      if(run.event==='SFD' && resume)hint+=' 保留滤波场和残差，收敛连续次数从续算起点重新累计。';
      if(r){
        series=new Map();
        for(const row of records.filter(o=>o.name===r.name)){
          if(!series.has(row.speed))series.set(row.speed,[]);
          series.get(row.speed).push(row);
        }
        mesh.value=r.meshRef.id;
        mesh.onchange();
        if(dof){
          dof.value=r.dof;
          find('[data-mass]').value=r.m||'2';
          if(speeds)speeds.value=r.speed||'';
          dof.onchange?.();
        }
        if(find('[data-reference]'))find('[data-reference]').value=r.referenceId||'';
        for(const f of program.fields){
          if(locked(f))continue;
          const previous=f.role==='mass'&&r.m?r.m:isPair(f)&&r.stages?r.stages.map(row=>f.var==='ur_list'?row.speed:row.duration).join(', '):f.default;
          find('[data-value="'+f.key+'"]').value=r.values[f.key]??previous;
        }
        if(rule){
          rule.checked=r.monitorEnabled;
          const windowField=find('[data-settle-window]');
          if(windowField && r.settleWindow)windowField.value=r.settleWindow;
          rule.dispatchEvent(new Event('change'));
        }
        if(base){base.dataset.previous=r.baseId||'';base.dispatchEvent(new Event('reset-base'));}
        if(r.version!==program.version)hint+=' 原接口 v'+r.version+'，当前 v'+program.version+'。请核对新绑定及默认值。';
        if(end){
          if(durationField && end.closest('details'))end.closest('details').open=true;
          end.value=resume?'':r.duration;
          end.placeholder=resume?'总时长，原末时刻 '+Number(Number(r.progress).toPrecision(11)):'';
        }
        at.value='';
        updatePoints();
      }
      find('[data-mode-note]').textContent=hint;
    };
    tag.onchange=original.onchange=load;
    speeds?.addEventListener('change',updatePoints);
    dof?.addEventListener('change',updatePoints);
    const action=ctx.app.params.get('action');
    if(action==='continue'||action==='restart'){
      tag.value=action==='continue'?'续算工况':'重算工况';
      original.value=ctx.app.params.get('job')||'';
      load();
      if(!original.value)message(ctx.root,'原记录已不可用或正在替换，请重新选择。',true);
    }
    return draft=>{
      const mode=replacementMode(tag.value);
      if(!mode)return;
      const record=byId.get(original.value);
      if(!record)throw Error('请先选择原归置记录。');
      if(draft.dof!==record.dof || draft.meshRef.id!==record.meshRef.id)
        throw Error('原记录的自由度或网格与当前选择不一致，请核对。');
      if(mode==='continue'){
        if(!at.checkValidity())throw Error('续算起点须为非负数，也可以留空。');
        draft.restartAt=at.value;
        delete draft.baseId;
      }
      if(end && !end.value.trim())throw Error('请填写计算结束时刻。');
      const points=!speeds || draft.dof==='fixed'?['']:ops.expandSpeeds(draft.speeds).map(String);
      updatePoints();
      const choices=new Map([...panel.querySelectorAll('select')].map(s=>[s.dataset.point,s.value]));
      draft.sources={};
      for(const p of points){
        const key=choices.has(p)?choices.get(p):(p===record.speed?record.id:'');
        if(!key)throw Error('请核对原记录'+(p?'，Uᵣ = '+p:'')+'。');
        draft.sources[p]=key;
      }
    };
  }

  function flowSummary(plan) {
    const f=plan.initialFlow;
    if(!f)return '';
    const [first,next]=plan.stages;
    return `<div class="callout"><strong>继承独立 FOM</strong> · Uᵣ = ${escape(f.speed)} · ${escape(f.hostName)} · #${escape(f.execution)}
      · ${escape(f.file)} · t = ${escape(f.time)}<br>
      <span>首阶段时长</span>　${escape(f.time)} + ${escape(f.extra)} = ${escape(first.end)} ·
      ${Number(f.extra)===0?'<span>直接进入下一阶段</span>':'<span>首阶段结束后切换</span>'} → Uᵣ = ${escape(next.speed)}
      <br><span>继承该时刻及之前的时程，原工况保持不变。</span></div>`;
  }

  function bindFlowPicker(ctx,form,currentDraft,program) {
    const panel=form.querySelector('[data-flow-panel]');
    if(!panel)return null;
    const tag=form.querySelector('[data-tag]');
    const find=key=>panel.querySelector('[data-flow-'+key+']');
    const mode=find('mode'), cases=find('case'), steps=find('step'), search=find('search');
    let revision=0;
    const resetBins=()=>steps.replaceChildren(new Option('请选择 BIN 文件',''));
    const reset=()=>{
      revision++;
      cases.replaceChildren(new Option('请先查找匹配工况',''));
      resetBins();
    };
    const sync=()=>{
      reset();
      panel.hidden=tag.value==='续算工况';
      if(panel.hidden)mode.value='fresh';
      find('options').hidden=mode.value!=='manual';
      find('hint').hidden=mode.value==='fresh';
      form.querySelector('[data-flow-extra]').hidden=mode.value==='fresh';
    };
    mode.onchange=sync;
    tag.addEventListener('change',sync);
    form.querySelector('[data-original]').addEventListener('change',sync);
    const timeKey=program.fields.find(f=>f.var==='t_duration_list')?.key;
    form.addEventListener('input',e=>{
      if(timeKey && e.target.dataset.value===timeKey)return;
      if(!panel.contains(e.target) && !e.target.matches('[data-host],[data-reason],[data-execution-mode],[data-op-field]'))reset();
    });
    sync();
    const query=async id=>{
      const token=++revision;
      const result=await request(ctx.token,{...currentDraft().draft,action:'flow-choices',initialFlow:{mode:'manual',id}});
      return token===revision && form.isConnected?result:null;
    };
    search.onclick=()=>perform(ctx.root,search,async()=>{
      reset();
      const result=await query('');
      if(!result)return;
      cases.replaceChildren(new Option(result.cases.length?'请选择独立 FOM 工况':'没有匹配工况',''));
      for(const r of result.cases)cases.add(new Option(r.label,r.id));
    });
    cases.onchange=()=>perform(ctx.root,null,async()=>{
      revision++;
      resetBins();
      if(!cases.value)return;
      steps.replaceChildren(new Option('正在读取 BIN 目录…',''));
      try{
        const result=await query(cases.value);
        if(!result)return;
        resetBins();
        if(!result.bins.length)steps.options[0].text='未找到可选 BIN';
        for(const b of result.bins)steps.add(new Option('t = '+b.time+' · '+b.file,String(b.step)));
      }catch(error){resetBins();throw error;}
    });
    return draft=>{
      if(panel.hidden || mode.value==='fresh')return;
      draft.initialFlow={mode:mode.value};
      if(mode.value==='manual'){
        if(!cases.value || !steps.value)throw Error('请指定独立 FOM 工况和 BIN 文件。');
        Object.assign(draft.initialFlow,{id:cases.value,step:Number(steps.value)});
      }
    };
  }

  function bindBasePicker(ctx,form,currentDraft) {
    const find=selector=>form.querySelector(selector);
    const manual=find('[data-base-manual]'), area=find('[data-base-options]'), cases=find('[data-base]');
    const steps=find('[data-base-step]'), summary=find('[data-base-summary]'), search=find('[data-base-search]');
    const defaultText='预览时按 n、Re、Cu、β 和网格匹配已完成的 SFD，选择最近的合格 BIN。';
    let requestId=0;
    const resetSteps=()=>steps.replaceChildren(new Option('在该工况内自动选取合格 BIN',''));
    const reset=()=>{
      requestId++;
      cases.replaceChildren(new Option('请先查找匹配工况',''));
      resetSteps();
      summary.textContent=defaultText;
    };
    manual.onchange=()=>{
      area.hidden=!manual.checked;
      if(!manual.checked)summary.textContent=defaultText;
    };
    cases.addEventListener('reset-base',reset);
    form.addEventListener('input',e=>{
      if(e.target===find('[data-mesh]') || e.target.matches('[data-value]'))reset();
      else if(e.target===cases || e.target===steps || e.target===manual)summary.textContent=defaultText;
    });
    const read=key=>request(ctx.token,{...currentDraft().draft,action:'base-choices',baseId:key});
    async function updateBins(key) {
      const serial=++requestId;
      resetSteps();
      if(!key)return;
      const data=await read(key);
      if(serial!==requestId || !form.isConnected || !manual.checked)return;
      for(const bin of data.bins)steps.add(new Option(bin.file+' · t = '+Number(bin.time.toPrecision(11)),String(bin.step)));
      if(!data.bins.length)summary.textContent='所选工况没有通过完整性校验的 BIN。';
    }
    search.onclick=()=>perform(ctx.root,search,async()=>{
      const serial=++requestId;
      const favorite=cases.value||cases.dataset.previous;
      const {cases:matches}=await read('');
      if(serial!==requestId || !form.isConnected || !manual.checked)return;
      cases.replaceChildren(new Option(matches.length?'选择匹配工况':'没有匹配的 SFD 工况',''));
      for(const row of matches)cases.add(new Option(row.label,row.id));
      resetSteps();
      if(matches.some(row=>row.id===favorite)){
        cases.value=favorite;
        await updateBins(favorite);
      }
    });
    cases.onchange=()=>perform(ctx.root,null,()=>updateBins(cases.value));
    return {
      attach(draft){
        if(draft.tag==='续算工况' || !manual.checked)return;
        if(!cases.value)throw Error('请选择 SFD 工况，或切回自动匹配。');
        draft.baseId=cases.value;
        if(steps.value)draft.baseStep=Number(steps.value);
      },
      show(base){summary.textContent=baseCaption(base);}
    };
  }

  function eventOptions(resources,selected) {
    return resources.filter(r=>r.id==='fom'||ready(r)).map(r=>option(r.id,r.name+
      (r.solver==='ERA'&&!r.name.includes('ERA/ROM-LSA')?' · ERA/ROM-LSA':''),r.id===selected)).join('');
  }
  function bindEvent(select,app,resources,selected,mesh){
    select.innerHTML=eventOptions(resources,selected);
    select.onchange=()=>{
      const id=select.value;
      select.value=selected;
      if(id===selected)return;
      if(id==='fom'){
        app.setSubmitTarget?.('');
        app.navigate('submit');
      } else app.navigate('submit?'+new URLSearchParams({program:id,...(mesh?.value?{mesh:mesh.value}:{})}));
    };
  }
  async function submission(ctx, id) {
    const program=ctx.resources.find(p=>p.id===id && ready(p));
    if(!program)throw new Error('未找到已绑定的程序，请返回工作台核对。');
    if(program.solver==='ERA')return window.PlatformEra.submission(ctx,program,bindEvent);
    const script=program.scriptAdapter||program.solver==='MATLAB';
    const needsGrid=!script||program.fields.some(f=>['formula','link'].includes(f.sourceMode)&&/\bgrid_\w+/.test(f.sourceExpr));
    const refs=program.fields.some(f=>['formula','link'].includes(f.sourceMode)&&/\bcase_\w+/.test(f.sourceExpr))?
      (await request(ctx.token,{action:'reference-options'})).records:null;
    const massBinding=program.fields.find(f=>f.role==='mass');
    const advancedField=f=>!!f.advanced || (f.role==='mass'&&!vibrating);
    function fields(advanced) {
      return program.fields.filter(f=>advancedField(f)===advanced).map(f=>`
        <label class="field${isArray(f)?' wb-array-value':''}">
          <span>${escape(f.label)}</span>
          ${run?.initialFlow && f.var==='t_duration_list'?'<small class="muted" data-flow-extra hidden>第一项填追加时长，填 0 直接切换到第二个流速。其余项仍填各段时长。</small>':''}
          <input data-value="${f.key}" ${f.role==='mass'?'data-mass':''} spellcheck="false" maxlength="${isArray(f)?12000:48}"
            ${locked(f)?'readonly':f.role==='mass'&&!vibrating?'':'required'} value="${escape(locked(f)&&f.sourceMode!=='original'?'预览时解析':f.default)}">
          <small class="muted">${escape(f.var)} · ${kindName(f)} · ${escape(sourceLabel(f))}${isPair(f)||f.kind==='series'?' · 支持单值或 [起点,终点;步长]':''}${f.min?'　≥ '+escape(f.min):''}${f.max?'　≤ '+escape(f.max):''}${f.role==='mass'&&!vibrating&&!locked(f)?' · 选填，留空沿用接口默认值':''}</small>
          ${isPair(f)||f.kind==='series'?`<small class="muted mono wb-seq-preview" data-seq-preview="${f.key}" aria-live="polite"></small>`:''}
        </label>`).join('');
    }
    const m=program.monitor;
    let run,block='';
    try{if(script)block=program.solver+' · 可预览并下载修改后的主文件。平台不会运行此文件。';else run=await request(ctx.token,{action:'run-options',id,version:program.version});}
    catch(err){block=err.message;}
    if(!ctx.root.isConnected)return;
    const vibrating=(run?.event||program.solver||program.event)==='FOM' || !!program.pairedArrays;
    const paired=program.pairedArrays;
    const ops=window.ResearchOperations;
    ctx.root.innerHTML=`<header class="page-head"><div><div class="eyebrow">工作台 · 程序接口</div>
      <h1>提交工况</h1></div><a class="btn" href="#bench?resource=${program.id}">返回工作台</a></header>
      <form class="panel stack wb-preview" novalidate>
        <div class="row between"><div class="row"><h2>${escape(program.name)}</h2><span class="pill">${run?escape(run.event)+' · 已接入工位':'接口预览'}</span></div>
        <small class="muted">接口版本 ${program.version}</small></div>
        <label class="field">计算事件<select data-event required></select></label>
        ${refs?`<label class="field">参数来源工况<select data-reference required><option value="">请选择已完成工况</option>${refs.map(r=>option(r.id,r.label,false)).join('')}</select><small class="muted">仅读取数值参数。LSA 基流及续算文件仍需单独校验。</small></label>`:''}
        <div class="grid cols-2">
          <label class="field" ${needsGrid?'':'hidden'}>工作台网格<select data-mesh ${needsGrid?'required':''}></select></label>
${vibrating?`<label class="field">演化自由度<select data-dof>${options(paired?{y:window.ResearchFom.dofs.y,xy:window.ResearchFom.dofs.xy}:window.ResearchFom.dofs,'y')}</select></label>`:
            script?'':'<div class="field">圆柱约束<span class="wb-readonly">固定</span></div>'}
        </div>
        <div class="wb-mesh-info" data-mesh-info ${needsGrid?'':'hidden'}></div>
        ${vibrating?`<div data-structure><div class="grid cols-2">
          ${massBinding?'':`<label class="field">质量比 m<input data-mass type="number" min="0.00000001" step="any" required value="${escape(run?.mass||2)}"></label>`}
          ${paired?'':`<label class="field">折合流速 Uᵣ<input data-speeds maxlength="6000" value="3.8" required></label>`}
          </div>${paired?'':ops.speedHelp+'<p class="ops-small" data-speed-hint aria-live="polite"></p>'}</div>`:''}
        ${run?`<div class="grid cols-3">
          ${paired || program.fields.some(f=>f.var==='tmax_calc')?'':`<label class="field">计算时长上限<input data-duration type="number" min="0.000001" step="any" required value="${escape(run.duration)}"></label>`}
          <label class="field">计算标签<select data-tag><option>新工况</option><option>补算工况</option><option>续算工况</option><option>重算工况</option></select></label>
          <label class="field">计算缘由<input data-reason maxlength="150" placeholder="选填"></label>
        </div>
        <section class="wb-history stack" data-history hidden>
          <div class="grid cols-2">
            <label class="field">原归置记录<select data-original></select></label>
            <label class="field" data-at-field>期望续算起点 t（选填）<input data-at type="number" min="0" step="any" placeholder="自动选取最近的有效 BIN"></label>
          </div>
          <p class="muted" data-mode-note></p>
          <div class="wb-points" data-old-points></div>
        </section>
        ${run.initialFlow?`
        <section class="wb-history stack" data-flow-panel>
          <label class="field">初始流场来源<select data-flow-mode>
            <option value="fresh">从头计算</option>
            <option value="auto">自动匹配独立 FOM 的最新有效 BIN</option>
            <option value="manual">手动选择独立 FOM 工况和 BIN</option>
          </select></label>
          <p class="muted" data-flow-hint hidden>按首个流速、物性、网格和时间设置匹配。首段填追加时长，预览时自动加上 BIN 时刻。原工况保留。</p>
          <div data-flow-options hidden>
            <div class="wb-actions"><button type="button" class="btn" data-flow-search>查找匹配的 FOM 工况</button></div>
            <div class="grid cols-2">
              <label class="field">独立 FOM 工况<select data-flow-case></select></label>
              <label class="field">BIN 文件<select data-flow-step></select></label>
            </div>
            <p class="muted">仅列出已计算时间内的非零档位，预览时复核所选文件和时程。</p>
          </div>
        </section>`:''}
        ${run.event==='LSA'?`
        <section class="wb-history stack" data-base-panel>
          <div class="row between"><h3>SFD 基流</h3>
            <label><input type="checkbox" data-base-manual> 手动选择工况和 BIN</label>
          </div>
          <p data-base-summary class="muted">预览时按物性和网格匹配已完成的 SFD，选择时刻最晚的合格 BIN。</p>
          <div data-base-options hidden>
            <div class="wb-actions"><button type="button" class="btn" data-base-search>查找匹配的 SFD 工况</button></div>
            <div class="grid cols-2">
              <label class="field">SFD 工况<select data-base><option value="">请先查找匹配工况</option></select></label>
              <label class="field">BIN 文件<select data-base-step><option value="">请先选择 SFD 工况</option></select></label>
            </div>
            <small class="muted">手动选档仍会校验物性、网格和 BIN。请自行核对残差是否适合作为基流。</small>
          </div>
        </section>`:''}`:''}
        <div class="grid cols-3">${fields(false)}</div>
        ${run||program.fields.some(advancedField)?`<details><summary>高级设置</summary><div class="grid cols-3">${run?ops.executionPicker()+ops.buildPicker():''}${fields(true)}</div></details>`:''}
        ${m?`<div class="wb-summary"><label><input type="checkbox" data-monitor-enabled> 启用收敛监测（可选）</label>
          <span class="muted">　${escape(m.file)} · 第 ${m.valueCol} 列 ${escape(m.op)} ${escape(m.epsilon)} · 连续 ${m.consecutive} 次</span>
          ${run?.event==='SFD'?'<label class="field">峰后连续达标时长<input data-settle-window type="number" min="0" step="any" required value="'+escape(m.settleWindow??'5')+'"></label>':''}</div>`:''}
        ${run?`<div class="wb-dispatch">
          <label class="field">执行主机<select data-host required><option value="">读取工位状态…</option></select></label>
          <small class="muted" data-capacity></small>
          <div class="wb-actions"><button type="submit" class="btn">校验并预览修改</button>
          <button type="button" class="btn primary" data-send disabled>提交并启动计算</button></div>
        </div>`:`<p class="callout warning">${escape(block)}</p><button class="btn" type="submit">校验并预览修改</button>`}
        <div data-notice hidden role="alert"></div>
        <div data-diff aria-live="polite"></div>
      </form>`;
    const form=ctx.root.querySelector('form');
    const diff=form.querySelector('[data-diff]');
    const settleWindow=form.querySelector('[data-settle-window]');
    const monitorToggle=form.querySelector('[data-monitor-enabled]');
    if(settleWindow){
      const sync=()=>{settleWindow.disabled=!monitorToggle.checked;};
      monitorToggle.addEventListener('change',sync);
      sync();
    }
    const mesh=form.querySelector('[data-mesh]');
    const selected=fillMeshes(mesh,ctx.resources,{mesh:'35K',length:'24'},true);
    if(ctx.app.params.has('mesh'))mesh.value=ctx.app.params.get('mesh');
    const updateGrid=()=>{ form.querySelector('[data-mesh-info]').innerHTML=meshInfo(selected()); };
    mesh.onchange=updateGrid;
    updateGrid();
    const dof=form.querySelector('[data-dof]');
    const speeds=form.querySelector('[data-speeds]');
    const mass=form.querySelector('[data-mass]');
    if(vibrating && !paired){
      const update=()=>{
        const fixed=dof.value==='fixed';
        form.querySelector('[data-structure]').hidden=fixed;
        mass.disabled=speeds.disabled=fixed;
        if(massBinding)mass.closest('label').hidden=fixed;
        form.querySelector('[data-speed-hint]').textContent=fixed?'':ops.speedPreview(speeds.value).join('　');
      };
      dof.onchange=speeds.oninput=update;
      update();
    }
    bindEvent(form.querySelector('[data-event]'),ctx.app,ctx.resources,id,mesh);
    let change=0;
    form.oninput=()=>{change++;diff.replaceChildren();message(ctx.root,'');};
    const chooseHost=run?hostPicker(form,ctx,run.protocol||8):null;
    const attachSources=run?historyPicker(ctx,form,run,program,chooseHost):null;
    function currentDraft() {
      const resource=needsGrid?selected():{name:program.name};
      if(!resource)throw Error('请从工作台选择网格。');
      const meshRef=needsGrid?{id:resource.id,version:resource.version}:null;
      const monitorEnabled=!!form.querySelector('[data-monitor-enabled]')?.checked;
      const physical={dof:dof?.value||'fixed'};
      if(physical.dof!=='fixed'){
        if(!mass.checkValidity()){
          const section=mass.closest('details');
          if(section)section.open=true;
          mass.reportValidity();
          throw Error('请核对质量比。');
        }
        physical.m=mass.value;
        if(speeds){
          ops.expandSpeeds(speeds.value);
          physical.speeds=speeds.value;
        }
      }
      const values={};
      for(const input of form.querySelectorAll('[data-value]:not(:disabled):not([readonly])'))values[input.dataset.value]=input.value;
      const draft={id,version:program.version,values:{...values},meshRef,monitorEnabled,...physical};
      if(monitorEnabled && settleWindow){
        if(!settleWindow.reportValidity() || !(Number(settleWindow.value)>0))throw Error('请填写大于零的峰后达标时长。');
        draft.settleWindow=settleWindow.value;
      }
      if(refs){
        draft.referenceId=form.querySelector('[data-reference]').value;
        if(!draft.referenceId)throw Error('请选择有效的参数来源工况。');
      }
      if(run)Object.assign(draft,{executionMode:form.querySelector('[data-execution-mode]').value,buildMode:form.querySelector('[data-op-field=buildMode]').value,duration:form.querySelector('[data-duration]')?.value,
        tag:form.querySelector('[data-tag]').value,reason:form.querySelector('[data-reason]').value});
      return {resource,draft,physical};
    }
    const basePicker=run?.event==='LSA'?bindBasePicker(ctx,form,currentDraft):null;
    const attachFlow=bindFlowPicker(ctx,form,currentDraft,program);
    const seqFields=program.fields.filter(f=>isPair(f)||f.kind==='series');
    function updateSeqPreviews(){
      if(!seqFields.length || !ops.expandRange)return;
      const flowActive=form.querySelector('[data-flow-mode]')?.value && form.querySelector('[data-flow-mode]').value!=='fresh';
      const parsed={};
      for(const f of seqFields){
        const inp=form.querySelector('[data-value="'+f.key+'"]');
        const out=form.querySelector('[data-seq-preview="'+f.key+'"]');
        if(!inp || !out)continue;
        try{
          const list=ops.expandRange(inp.value,{
            ordered:isPair(f),
            allowDescending:isPair(f),
            allowInitialZero:!!(flowActive && f.var==='t_duration_list'),
            allowScientific:true,
            maxItems:isPair(f)?200:10000,
            label:f.label||f.var,
          });
          parsed[f.var]=list;
          const preview=list.length>16?list.slice(0,12).join('、')+' … '+list.slice(-3).join('、'):list.join('、');
          out.textContent='共 '+list.length+' 项 · '+preview;
        }catch(err){
          out.textContent=err.message;
        }
      }
      if(paired && parsed.ur_list && parsed.t_duration_list){
        const out=form.querySelector('[data-seq-preview="'+seqFields.find(f=>f.var==='t_duration_list')?.key+'"]');
        if(out && parsed.ur_list.length!==parsed.t_duration_list.length){
          out.textContent+='（流速 '+parsed.ur_list.length+' 项，时长 '+parsed.t_duration_list.length+' 项，请逐项对应）';
        }
      }
    }
    const canKeepDraft=!ctx.app.params.has('action');
    const savedDraft=canKeepDraft?ctx.app.state.workbenchDrafts?.[id]:null;
    const saveDraft=()=>{
      if(!canKeepDraft || !form.isConnected)return;
      const values={};
      for(const inp of form.querySelectorAll('[data-value]:not([readonly])'))values[inp.dataset.value]=inp.value;
      (ctx.app.state.workbenchDrafts ||= {})[id]={
        mesh:mesh?.value||'',
        dof:dof?.value||'',
        mass:mass?.value||'',
        speeds:speeds?.value||'',
        duration:form.querySelector('[data-duration]')?.value||'',
        tag:form.querySelector('[data-tag]')?.value||'',
        reason:form.querySelector('[data-reason]')?.value||'',
        reference:form.querySelector('[data-reference]')?.value||'',
        executionMode:form.querySelector('[data-execution-mode]')?.value||'',
        buildMode:form.querySelector('[data-op-field="buildMode"]')?.value||'',
        monitorEnabled:!!monitorToggle?.checked,
        settleWindow:settleWindow?.value||'',
        host:form.querySelector('[data-host]')?.value||'',
        advancedOpen:!!form.querySelector('details')?.open,
        flowMode:form.querySelector('[data-flow-mode]')?.value||'',
        baseManual:!!form.querySelector('[data-base-manual]')?.checked,
        values,
      };
    };
    if(savedDraft){
      if(savedDraft.mesh && !ctx.app.params.has('mesh') && [...mesh.options].some(o=>o.value===savedDraft.mesh)){
        mesh.value=savedDraft.mesh;
        updateGrid();
      }
      if(dof && savedDraft.dof && [...dof.options].some(o=>o.value===savedDraft.dof))dof.value=savedDraft.dof;
      if(mass && savedDraft.mass!=='')mass.value=savedDraft.mass;
      if(speeds && savedDraft.speeds!=='')speeds.value=savedDraft.speeds;
      if(vibrating && !paired)dof?.dispatchEvent(new Event('change'));
      for(const [k,v] of Object.entries(savedDraft.values||{})){
        const inp=form.querySelector('[data-value="'+k+'"]:not([readonly])');
        if(inp)inp.value=v;
      }
      const setVal=(sel,val)=>{const el=form.querySelector(sel);if(el && val!=='' && val!==undefined)el.value=val;};
      setVal('[data-duration]',savedDraft.duration);
      setVal('[data-tag]',savedDraft.tag);
      form.querySelector('[data-tag]')?.dispatchEvent(new Event('change'));
      setVal('[data-reason]',savedDraft.reason);
      setVal('[data-reference]',savedDraft.reference);
      setVal('[data-execution-mode]',savedDraft.executionMode);
      setVal('[data-op-field="buildMode"]',savedDraft.buildMode);
      if(monitorToggle){
        monitorToggle.checked=!!savedDraft.monitorEnabled;
        monitorToggle.dispatchEvent(new Event('change'));
      }
      setVal('[data-settle-window]',savedDraft.settleWindow);
      const det=form.querySelector('details');
      if(det)det.open=!!savedDraft.advancedOpen;
      const flowMode=form.querySelector('[data-flow-mode]');
      if(flowMode && savedDraft.flowMode && [...flowMode.options].some(o=>o.value===savedDraft.flowMode)){
        flowMode.value=savedDraft.flowMode;
        flowMode.dispatchEvent(new Event('change'));
      }
      const baseManual=form.querySelector('[data-base-manual]');
      if(baseManual && savedDraft.baseManual){
        baseManual.checked=true;
        baseManual.dispatchEvent(new Event('change'));
      }
      const hostSel=form.querySelector('[data-host]');
      if(hostSel && savedDraft.host && [...hostSel.options].some(o=>o.value===savedDraft.host && !o.disabled)){
        hostSel.value=savedDraft.host;
        chooseHost?.();
      }
    }
    updateSeqPreviews();
    form.addEventListener('input',()=>{updateSeqPreviews();saveDraft();});
    form.addEventListener('change',()=>{updateSeqPreviews();saveDraft();});
    form.querySelector('details')?.addEventListener('toggle',saveDraft);
    const submit=async (button,send)=>{
      if(form.hasAttribute('data-busy'))return;
      const host=chooseHost?.();
      if(send && !host)return;
      const revision=change;
      form.setAttribute('data-busy','');
      try{
        await perform(ctx.root,button,async()=>{
          diff.replaceChildren();
          const {resource,draft,physical}=currentDraft();
          const duration=form.querySelector('[data-duration]');
          if(duration && !duration.reportValidity())return;
          basePicker?.attach(draft);
          attachFlow?.(draft);
          attachSources?.(draft);
          if(draft.sources && !host)throw Error('请先选择执行主机，平台会核对原记录及所选工位。');
          const runnable=run && resource.grid.family;
          if(send && !runnable)throw new Error('此网格尚未登记归置标识，当前仅支持预览。');
          const plan=await request(ctx.token,{action:runnable?'run-plan':'preview',...draft});
          if(change!==revision || !form.isConnected)return;
          const review=draft.sources?await reviewRuns(ctx,host,draft,plan):null;
          if(change!==revision || !form.isConnected)return;
          const summary=replacementSummary(review,run?.records);
          const {edits,monitor}=plan;
          const total=plan.count??plan.physical?.points?.length??1;
          const label=runnable?'已校验工程 · '+escape(plan.buildMode)+' x64 · 时长 '+escape(plan.duration)+' · Δt = '+escape(plan.dt):
            script?program.solver+' · 写入副本':plan.linked?'已联动网格参数':'未匹配圆柱网格变量';
          diff.innerHTML=`<h3>接口校验通过 · ${edits.filter(e=>e.before!==e.after).length} 处参数修改</h3>
            <p class="muted">${escape(resource.name)} · ${label}${m?(monitor?' · 已选收敛监测':' · 未启用收敛监测'):''}
            ${total>1?' · 共 '+total+' 项，展示首项 Uᵣ = '+escape(ops.expandSpeeds(physical.speeds)[0]):''}</p>
            <div class="table-wrap"><table class="table"><thead><tr><th>文件位置</th><th>变量</th><th>源值</th><th>副本预览</th></tr></thead>
            <tbody>${edits.map(edit=>`<tr><td>${escape(edit.file)} · L${edit.line}</td><td><code>${escape(edit.var)}</code></td>
              <td>${escape(edit.before)}</td><td class="${edit.before!==edit.after?'wb-new':''}">${escape(edit.after)}</td></tr>`).join('')}</tbody></table></div>`;
          if(plan.script||plan.scriptBytes){
            const download=document.createElement('button');
            download.type='button';download.className='btn';download.textContent='下载 '+program.solver+' 副本';
            download.onclick=()=>{
              const a=document.createElement('a');
              const content=plan.scriptBytes?Uint8Array.from(atob(plan.scriptBytes),c=>c.charCodeAt(0)):plan.script;
              a.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));
              a.download=plan.downloadName||'workbench_run.m';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
            };
            diff.append(download);
          }
          if(plan.rangeInfo){
            const note=document.createElement('p');
            note.className='callout';
            note.textContent='源码范围共 '+plan.rangeInfo.length+' 个流速点 · '+plan.rangeInfo.map(row=>
              'Uᵣ '+row.speed+'（'+(row.duration==='0'?'时长为 0，不演化':'时长 '+row.duration)+'）').join('，');
            diff.querySelector('.table-wrap').before(note);
          }
          if(plan.initialFlow)diff.insertAdjacentHTML('afterbegin',flowSummary(plan));
          if(summary)diff.insertAdjacentHTML('afterbegin',summary);
          if(plan.base)basePicker.show(plan.base);
          if(send)await confirmRun(ctx,host,program,draft,plan,resource,review,summary);
        });
      }finally{
        form.removeAttribute('data-busy');
        chooseHost?.();
      }
    };
    form.onsubmit=e=>{e.preventDefault();submit(e.submitter,false);};
    if(run){
      const send=form.querySelector('[data-send]');
      send.onclick=()=>submit(send,true);
    }
  }
  async function mount(app,view) {
    if(app.route==='bench' && app.state.liveOperations)app.state.liveOperations.newMesh=null;
    const root=document.createElement('div');
    root.className='wb';
    root.innerHTML='<p class="muted" role="status">正在读取本机工作台…</p>';
    view.replaceChildren(root);
    try {
      const {token,resources,libraryError}=await request(null,null,app.route==='submit');
      if(!root.isConnected)return;
      const active=app.params.get('resource');
      const category=resources.find(r=>r.id===active)?.category || app.params.get('type');
      const ctx={app,root,resources,token,category:Object.hasOwn(categories,category)?category:'programs',tab:'fields'};
      if(app.route==='submit')await submission(ctx,app.params.get('program')||app.params.get('previewProgram'));
      else {
        selectResource(ctx,active);
        if(libraryError)message(root,libraryError,true);
      }
    } catch(err){
      root.innerHTML=`<p class="callout error" role="alert">${escape(err.message)}</p><a class="btn" href="#bench">打开工作台</a>`;
    }
  }

  async function addPrograms(app,view) {
    const form=view.querySelector('[data-op-form]');
    if(!form)return;
    let resources;
    try{ ({resources}=await request(null,null,true)); }catch(err){
      if(form.isConnected)window.ResearchOperations.bindMeshes(app,form,[],err.message);
      return;
    }
    if(!form.isConnected)return;
    window.ResearchOperations.bindMeshes(app,form,resources);
    for(const select of form.querySelectorAll('[data-op-field="event"]')){
      const panel=select.closest('[data-op-draft]');
      bindEvent(select,app,resources,'fom',panel.querySelector('[data-mesh]'));
    }
  }
  async function importArchive(app) {
    const ops=window.ResearchOperations;
    const hostOptions=(app.state.liveOperations?.hosts||[]).map(h=>option(h.id,h.name,false)).join('');
    const fields=[['mesh','网格标识','如 35K'],['length','下游长度','如 24'],['n','幂律指数 n',''],
      ['re','雷诺数 Re',''],['cu','Carreau 数 Cu',''],['beta','黏度比 β',''],
      ['m','质量比 m',''],['ur','折合流速 Uᵣ',''],['chi','χ',''],['delta','Δ',''],['amp','扰动幅值','']];
    const extra=[['dt','时间步长'],['target','设定结束时刻'],['disp','disp 输出间隔'],
      ['cdcl','cdcl 输出间隔'],['bin','BIN 输出间隔'],['plt','PLT 输出间隔'],
      ['release','释放时刻'],['sfdReset','SFD 周期重置间隔（步）'],['yas','Yasuda 参数']];
    const controls=(entries)=>entries.map(([key,label,hint])=>'<label class="field" data-import-field="'+key+'"><span>'+label+
      '</span><input name="'+key+'" maxlength="48" placeholder="'+(hint||'')+'"></label>').join('');
    const dlg=dialog(document.body,'导入已完成工况',`
      <div class="row wb-import-modes" aria-label="导入方式">
        <button type="button" class="btn" data-mode="single" aria-pressed="true">单个导入</button>
        <button type="button" class="btn" data-mode="folders" aria-pressed="false">批量目录</button>
        <button type="button" class="btn" data-mode="files" aria-pressed="false">多选数据文件</button>
      </div>
      <div class="stack" data-single-import>
      <p class="muted">选择工程目录或输出目录。LSA 可仅含 cdcl.txt。只复制核心时程，保留来源文件。</p>
      <label class="field">工程或输出目录
        <input name="path" required maxlength="2048" placeholder="本机绝对路径、共享文件夹或映射盘路径"></label>
      <div class="row"><button type="button" class="btn quiet" data-pick-import>浏览目录…</button></div>
      <div class="grid cols-3">
        <label class="field">来源<select name="host"><option value="local">本机</option>${hostOptions}</select></label>
        <label class="field">计算事件<select name="event">${options({FOM:events.FOM,SFD:events.SFD,LSA:events.LSA},'FOM')}</select></label>
        <label class="field">演化方式<select name="evolution">${options(window.ResearchFom.evolutions,'rest')}</select></label>
      </div>
      <label class="field">自由度<select name="dof">${options(window.ResearchFom.dofs,'y')}</select></label>
      <details data-parameters><summary>参数补录</summary>
        <p class="muted">预览会读取源码和目录名。请补充缺项，源码中的值优先。</p>
        <div class="grid cols-3">${controls(fields)}</div>
        <details><summary>高级设置</summary><div class="grid cols-3">${controls(extra)}</div></details>
      </details>
      <label><input type="checkbox" name="reconcile"> 按后写的续算段整理重叠时程</label>
      <section data-import-review hidden class="wb-review"></section>
      <label data-confirm-source hidden><input type="checkbox" name="complete"> 我确认计算已经结束并核对过归置参数</label>
      <div class="wb-actions"><button type="submit" class="btn" data-preview-import>预览导入</button>
        <button type="button" class="btn primary" data-submit-import disabled>确认导入</button></div></div>
      <div data-batch-import class="stack" hidden></div>`);
    dlg.classList.add('wb-wide');
    const form=dlg.querySelector('form');
    const el=name=>form.elements.namedItem(name);
    const review=dlg.querySelector('[data-import-review]');
    const confirm=dlg.querySelector('[data-submit-import]');
    const complete=dlg.querySelector('[data-confirm-source]');
    let planned=null, revision=0, busy=false;
    const filled=new Map();
    function resetInferred(){
      for(const [name,current] of filled){
        if(el(name).value===current)el(name).value={event:'FOM',evolution:'rest',dof:'y'}[name]||'';
      }
      filled.clear();
    }
    function visibleFields() {
      el('dof').disabled=el('event').value!=='FOM';
      for(const name of ['ur','m','release','chi','delta','amp','sfdReset']){
        const relevant=['ur','m','release'].includes(name)?el('event').value==='FOM' && el('dof').value!=='fixed':
          name==='amp'?el('event').value==='LSA':el('event').value==='SFD';
        el(name).closest('label').hidden=!relevant;
      }
    }
    visibleFields();
    function invalidate(){
      revision++;
      planned=null;
      review.hidden=complete.hidden=confirm.disabled=true;
      el('complete').checked=false;
      visibleFields();
    }
    form.addEventListener('input',e=>{
      if(e.target!==el('complete')){
        if(e.target===el('path'))resetInferred();
        invalidate();
      }
      else confirm.disabled=!planned || !el('complete').checked;
    });
    const selected=()=>({...Object.fromEntries([...new FormData(form)].filter(([key])=>key!=='complete')),
      reconcile:el('reconcile').checked});
    const getToken=async()=> (await request(null,null,true)).token;
    async function api(token,payload) {
      const res=await fetch('/api/archive-import',{method:'POST',
        headers:{'Content-Type':'application/json','X-Platform-Token':token},body:JSON.stringify(payload)});
      const result=await res.json();
      if(payload.action==='scan' && result.error==='请选择预览或确认导入'){
        throw Error('本机后台仍是旧版，尚未加载批量导入。请重新启动科研平台服务后再扫描。');
      }
      if(!res.ok || !result.ok)throw Error(result.error||'导入失败');
      return result;
    }
    bindBatchImport(app,dlg,api,getToken,fields,extra,hostOptions);
    dlg.querySelector('[data-pick-import]').onclick=e=>perform(dlg,e.currentTarget,async()=>{
      const {path}=await request(await getToken(),{action:'pick',folder:true});
      if(path){el('path').value=path;resetInferred();invalidate();}
    });
    form.onsubmit=e=>{
      e.preventDefault();
      if(busy || dlg.querySelector('[data-single-import]').hidden || !el('path').reportValidity())return;
      const before=revision;
      const payload=selected();
      perform(dlg,e.submitter,async()=>{
        const info=await api(await getToken(),{...payload,action:'preview'});
        if(before!==revision || !dlg.open)return;
        for(const [name,value] of Object.entries(info.fields))if(el(name)){
          const parsed=value==null?'':String(value);
          if(info.fromSource.includes(name) || (!el(name).value && parsed))filled.set(name,parsed);
          el(name).value=parsed;
        }
        visibleFields();
        review.hidden=false;
        if(info.issue || info.conflict==='duplicate'){
          review.textContent=info.issue || '已登记相同时程，跳过重复导入。';
          return;
        }
        if(info.missing.length){
          dlg.querySelector('[data-parameters]').open=true;
          for(const key of info.missing){
            const more=el(key)?.closest('details');
            if(more)more.open=true;
          }
          review.textContent='请补充 '+info.missing.map(key=>el(key)?.closest('label').textContent.trim()||key).join('、');
          return;
        }
        planned={...payload,signature:info.signature};
        review.innerHTML='<h3>'+escape(window.ResearchFom.displayName(info.name))+'</h3><p>'+
          escape(info.params.stages?info.params.stages.length+' 个连续阶段':info.speed?'Uᵣ = '+info.speed:'固定圆柱')+
          ' · 末时刻 '+escape(Number(info.progress.toPrecision(11)))+
          (info.early?' · 提前结束':'')+'</p><p>'+
          info.traces.map(trace=>trace.file+' '+trace.rows+' 行'+
            (trace.discarded?'（替换旧记录 '+trace.discarded+' 行）':'')).join(' · ')+
          '</p><p class="muted">'+escape(info.outputs)+'</p>'+
          (info.conflict==='same'?'<p>已有同参数记录，本次将保留为另一次计算。</p>':'');
        complete.hidden=false;
      });
    };
    confirm.onclick=async()=>{
      if(busy || !planned || !el('complete').checked)return;
      busy=true;
      form.inert=true;
      dlg.oncancel=e=>e.preventDefault();
      try{
        await perform(dlg,null,async()=>{
          const job=await api(await getToken(),{...planned,action:'apply',complete:true});
          dlg.close();
          await ops.refresh(app,true);
          const details=new URLSearchParams({job:job.id});
          if(job.speed)details.set('speed',job.speed);
          app.navigate('archive?'+details);
        });
      }finally{
        busy=false;
        form.inert=false;
        dlg.oncancel=null;
      }
    };
  }


  function bindBatchImport(app,dlg,api,getToken,mainFields,extra,hostOptions) {
    const panel=dlg.querySelector('[data-batch-import]');
    const single=dlg.querySelector('[data-single-import]');
    const modes=dlg.querySelectorAll('[data-mode]');
    const fields=[...mainFields,...extra];
    const labels=Object.fromEntries(fields);
    const sourceOptions='<option value="local">本机</option>'+hostOptions;
    const selects={event:['计算事件',options(events,'')],host:['来源',sourceOptions],
      evolution:['演化方式',options(window.ResearchFom.evolutions,'')],dof:['自由度',options(window.ResearchFom.dofs,'')]};
    let mode='single', rows=[], busy=false, stop=false;
    const find=selector=>panel.querySelector(selector);
    const paths={folders:'',files:''};
    panel.innerHTML=`
      <p class="muted" data-hint></p>
      <div class="imp-source">
        <textarea rows="2" aria-label="导入路径" placeholder="粘贴绝对路径，每行一条，或点击右侧添加"></textarea>
        <div class="row"><button class="btn" type="button" data-browse></button>
          <button class="btn primary" type="button" data-scan>扫描并预览</button></div>
      </div>
      <div class="row between" data-running hidden>
        <span role="status"></span><button type="button" data-stop class="btn">停止后续处理</button>
      </div>
      <details class="callout warning" data-issues hidden><summary></summary><ul></ul></details>
      <div class="stack" data-preview hidden>
        <div class="row between"><strong data-count></strong>
          <div class="row"><button type="button" class="btn" data-ready>仅选可导入项</button>
          <button type="button" class="btn" data-common>批量补录</button></div>
        </div>
        <div class="table-wrap imp-table"><table class="table">
          <thead><tr><th><input type="checkbox" aria-label="全选未导入项" data-all></th>
          <th>来源 / 时程</th><th>归置参数</th><th>预览状态</th><th>操作</th></tr></thead>
          <tbody></tbody></table></div>
        <label data-separate hidden><input type="checkbox"> 已核对同参数的不同结果，分别保留为多次计算</label>
        <div class="wb-footer">
          <label><input type="checkbox" data-complete> 已确认勾选工况计算结束，归置参数无误</label>
          <button class="btn primary" type="button" data-apply disabled>确认导入</button>
        </div>
      </div>`;
    const input=find('textarea'), all=find('[data-all]'), apply=find('[data-apply]');
    const scan=find('[data-scan]');
    const enteredPaths=()=>input.value.split(/\r?\n/).map(path=>path.trim()).filter(Boolean);
    const complete=find('[data-complete]'), separate=find('[data-separate] input');
    const checkedRows=()=>rows.filter(r=>r.chosen);
    const ready=r=>r.info?.signature && !r.duplicate && !r.error && !r.done;
    function changeMode(next) {
      if(busy || mode===next)return;
      if(mode!=='single')paths[mode]=input.value;
      mode=next;
      for(const tab of modes)tab.setAttribute('aria-pressed',String(tab.dataset.mode===mode));
      single.hidden=mode!=='single';
      single.querySelector('[name=path]').required=!single.hidden;
      panel.hidden=!single.hidden;
      dlg.classList.toggle('imp-wide',single.hidden);
      message(dlg,'');
      clearPreview();
      if(panel.hidden)return;
      input.value=paths[mode];
      scan.disabled=!enteredPaths().length;
      find('[data-hint]').textContent=mode==='folders'?
        '递归查找工程和时程文件。可连续添加多个目录，扫描不会改动原文件。':
        '按住 Ctrl 或 Shift 多选。相同目录、相同参数后缀的 disp 和 cdcl 自动配对。LSA 可单选 cdcl。';
      find('[data-browse]').textContent=mode==='folders'?'添加目录…':'选择文件…';
    }
    function clearPreview(){
      rows=[];
      find('[data-preview]').hidden=find('[data-issues]').hidden=true;
      find('tbody').replaceChildren();
      complete.checked=separate.checked=false;
    }
    modes.forEach(tab=>tab.onclick=()=>changeMode(tab.dataset.mode));
    input.oninput=()=>{clearPreview();scan.disabled=!enteredPaths().length;message(dlg,'');};
    find('[data-browse]').onclick=e=>perform(dlg,e.currentTarget,async()=>{
      const current=mode;
      const result=await request(await getToken(),{action:'pick',folder:mode==='folders',multiple:mode==='files'});
      if(current==='files' && !Array.isArray(result.paths)){
        throw Error('本机后台仍是旧版，尚未加载文件多选。请重新启动科研平台服务后再选择文件。');
      }
      const additions=current==='folders'?[result.path]:result.paths;
      if(!additions?.length || !additions[0] || current!==mode || busy)return;
      input.value=[...new Set([...input.value.split(/\r?\n/),...additions].filter(Boolean))].join('\n');
      scan.disabled=!enteredPaths().length;
      clearPreview();
    });
    function totals(reset=false){
      if(reset)complete.checked=separate.checked=false;
      const active=rows.filter(r=>!r.done && !r.duplicate);
      const selected=checkedRows();
      const ok=selected.filter(ready).length;
      const hasSame=selected.some(r=>r.same);
      all.checked=!!active.length && active.length===selected.length;
      all.indeterminate=!!selected.length && !all.checked;
      all.disabled=!active.length;
      find('[data-common]').disabled=!selected.length;
      find('[data-separate]').hidden=!hasSame;
      find('[data-count]').textContent=`共 ${rows.length} 组 · 已选 ${selected.length} · 可导入 ${ok} · 重复 ${rows.filter(r=>r.duplicate).length} · 已导入 ${rows.filter(r=>r.done).length}`;
      apply.textContent='确认导入（'+ok+'）';
      apply.disabled=busy || !ok || ok!==selected.length || !complete.checked || (hasSame && !separate.checked);
    }
    function render(){
      const seen=new Map(), contents=new Set();
      for(const r of rows){
        const v=r.info;
        r.same=false;
        r.duplicate=v?.conflict==='duplicate';
        if(v?.signature && !r.done && !r.error && !r.duplicate){
          const key=JSON.stringify([v.name,v.speed]);
          const fingerprint=key+v.traces.map(t=>t.sha256).join(',');
          if(contents.has(fingerprint))r.duplicate=true;
          else {
            contents.add(fingerprint);
            r.same=v.conflict==='same' || seen.has(key);
            if(seen.has(key))seen.get(key).same=true;
            seen.set(key,r);
          }
        }
        if(r.duplicate || r.done)r.chosen=false;
        else if(r.chosen==null)r.chosen=!r.error;
      }
      find('[data-preview]').hidden=!rows.length;
      find('tbody').innerHTML=rows.map((r,i)=>{
        const v=r.info, f=v?.fields||r.form;
        const status=r.done?'已导入':r.error || v?.issue || (r.duplicate?'重复 · 跳过':
          v?.missing?.length?'缺少 '+v.missing.map(k=>labels[k]||k).join('、'):
          r.same?'同参数 · 待核对':v?.early?'提前结束':'可导入');
        const summary=[f.event,f.mesh,f.length && f.length+'L',...['n','re','cu','m','ur','amp'].filter(k=>f[k]).map(k=>k+'='+f[k])];
        const note=[f.beta && 'β='+f.beta,f.dt && 'Δt='+f.dt,v?.sourceMachine,v?.receipt?'已核对回执':v?.fromSource.length?'源码优先':'',
          v?.progress!=null?'末时刻 '+Number(v.progress.toPrecision(10)):'',v?.traces?.some(t=>t.discarded)?'已整理重叠':''];
        return `<tr data-index="${i}"><td><input type="checkbox" aria-label="选择第 ${i+1} 组" ${r.chosen?'checked':''} ${r.done || r.duplicate?'disabled':''}></td>
          <td><details><summary>${escape(r.form.path.split(/[\\/]/).pop())}</summary>${escape(r.form.path)}</details>
          <small>${escape(v?.traces?.map(t=>t.file+' '+t.rows+' 行').join(' · ')||'')}</small></td>
          <td>${escape(summary.filter(Boolean).join(' · '))}<small>${escape(note.filter(Boolean).join(' · '))}</small></td>
          <td class="${r.done || ready(r) && !r.same?'imp-ok':'imp-warn'}">${escape(status)}</td>
          <td>${r.done?'<a href="#archive?job='+encodeURIComponent(r.done)+'">查看</a>':'<button type="button" class="btn quiet">编辑</button>'}</td></tr>`;
      }).join('');
      totals(true);
    }
    function select(predicate){
      for(const r of rows)r.chosen=!r.duplicate && !r.done && predicate(r);
      find('tbody').querySelectorAll('input').forEach((el,i)=>el.checked=rows[i].chosen);
      totals(true);
    }
    all.onchange=()=>select(()=>all.checked);
    find('[data-ready]').onclick=()=>select(r=>!!ready(r) && !r.same);
    complete.onchange=separate.onchange=()=>totals();
    find('tbody').onchange=e=>{
      rows[e.target.closest('tr').dataset.index].chosen=e.target.checked;
      totals(true);
    };
    find('tbody').onclick=e=>{
      if(e.target.closest('a'))dlg.close();
      if(e.target.closest('button'))edit([rows[e.target.closest('tr').dataset.index]],false);
    };
    find('[data-common]').onclick=()=>edit(checkedRows(),true);
    function edit(targets,common){
      const row=targets[0], values=common?{}:{...row.form,...row.info?.fields};
      const locked=new Set(common?[]:row.info?.fromSource);
      const controls=Object.entries(selects).map(([key,[label,list]])=>
        `<label class="field">${label}<select name="${key}"><option value="">${common?'不修改':'自动识别'}</option>${list}</select></label>`)
        .concat(fields.map(([key,label,hint])=>`<label class="field">${label}<input name="${key}" maxlength="48" placeholder="${hint||''}"></label>`));
      const sub=dialog(document.body,common?'批量补录 · '+targets.length+' 组':'核对导入参数',`
        <p class="muted imp-path">${common?'空白项不修改。源码和已核验的回执参数优先。':escape(row.form.path)}</p>
        <div class="grid cols-3">${controls.slice(0,-extra.length).join('')}</div>
        <details ${row.info?.missing.some(k=>extra.some(([key])=>k===key))?'open':''}><summary>高级设置</summary><div class="grid cols-3">${controls.slice(-extra.length).join('')}</div></details>
        ${common?'<label><input type="checkbox" name="missingOnly" checked> 仅补充空缺参数</label>':''}
        <label><input type="checkbox" name="reconcile"> 按后写的续算段整理重叠时程</label>
        <div class="wb-actions"><button class="btn primary">更新预览</button></div>`);
      sub.classList.add('wb-wide');
      const form=sub.querySelector('form');
      for(const el of form.elements){
        if(!el.name)continue;
        if(el.name==='reconcile')el.checked=!!values.reconcile;
        else if(el.type!=='checkbox')el.value=values[el.name]??'';
        el.disabled=locked.has(el.name);
      }
      form.onsubmit=e=>{
        e.preventDefault();
        const data=new FormData(form);
        const updates=Object.fromEntries([...data].filter(([k,v])=>!['missingOnly','reconcile'].includes(k) && (!common || v)));
        sub.close();
        processRows(targets,false,r=>{
          for(const [k,v] of Object.entries(updates)){
            if(r.info?.fromSource.includes(k))continue;
            if(data.has('missingOnly') && (r.info?.fields[k] || r.form[k]))continue;
            r.form[k]=v;
          }
          if(!common || data.has('reconcile'))r.form.reconcile=data.has('reconcile');
        });
      };
    }
    find('[data-stop]').onclick=()=>{stop=true;};
    dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    async function processRows(targets,write,prepare){
      if(busy)return;
      busy=true;
      stop=false;
      message(dlg,'');
      const progress=find('[data-running]');
      const status=progress.querySelector('span');
      status.textContent='正在查找时程文件…';
      progress.hidden=false;
      const controls=[...modes,dlg.querySelector('[data-close]'),find('.imp-source'),find('[data-preview]')];
      controls.forEach(el=>el.inert=true);
      let count=0, errors=0;
      try {
        const token=await getToken();
        if(!targets){
          clearPreview();
          const paths=enteredPaths();
          const result=await api(token,{action:'scan',mode,paths});
          const issues=find('[data-issues]');
          issues.hidden=!result.issues.length;
          issues.querySelector('summary').textContent='未识别或无法读取 '+result.issues.length+' 项';
          issues.querySelector('ul').innerHTML=result.issues.map(s=>'<li>'+escape(s)+'</li>').join('');
          if(!result.rows.length)throw Error('没有找到可导入的 cdcl 时程，请检查路径与文件名。');
          targets=result.rows.map(form=>({form:{...form,host:'local',batchImport:true}}));
          if(stop)return;
        }
        for(const [i,r] of targets.entries()){
          if(stop)break;
          status.textContent=(write?'正在导入':'正在预览')+' '+(i+1)+' / '+targets.length;
          if(!rows.includes(r))rows.push(r);
          if(prepare)prepare(r);
          r.error='';
          try{
            if(write){
              const result=await api(token,{...r.form,action:'apply',complete:true,
                signature:r.info.signature,keepBoth:r.same && separate.checked});
              if(result.skipped)r.info.conflict='duplicate';
              else {r.done=result.id;count++;}
            }else{
              r.info=null;
              r.info=await api(token,{...r.form,action:'preview'});
            }
          }catch(err){
            r.error=err.message;
            r.chosen=false;
            errors++;
          }
        }
        if(write){
          await window.ResearchOperations.refresh(app,true);
          message(dlg,(stop?'已停止后续导入。':'')+'已导入 '+count+' 组，失败 '+errors+' 组。已导入项已同步至归置和仓库。',!!errors);
        }else if(stop)message(dlg,'已停止，当前只显示已预览的结果。');
      }catch(err){message(dlg,err.message,true);}
      finally{
        busy=false;
        progress.hidden=true;
        controls.forEach(el=>el.inert=false);
        render();
      }
    }
    scan.onclick=()=>processRows(null,false);
    apply.onclick=()=>{if(!apply.disabled)processRows(checkedRows(),true);};
  }

  window.ResourceWorkbench={mount,addPrograms,fillMeshes,meshInfo,importArchive};
})();
