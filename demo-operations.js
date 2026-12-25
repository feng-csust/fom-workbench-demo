(() => {
  'use strict';

  const live = Boolean(window.__DEMO_MOCK__) || (location.protocol === 'http:' && ['127.0.0.1','localhost','[::1]'].includes(location.hostname));
  const fomProgram = 'fom-y-35k';
  const {evolutions, dofs} = window.ResearchFom;
  const fixed = draft => draft.event==='FOM' && draft.dof==='fixed';
  const hasSpeed = job => job.speed != null && job.speed !== '';
  const unavailableMode = draft => live && draft.event==='FOM' && draft.evolution!=='rest';
  const draftPoints = draft => draft.event!=='FOM' ? [null] : fixed(draft) ? [''] : expandSpeeds(draft.speeds);
  const presetTags = ['新工况','补算工况','重算工况','续算工况'];
  const downstreamLengths = ['24','54'];
  const speedHelp = '<p class="muted ops-small">区间写作 <code data-i18n-label>[起点,终点;步长]</code>。多个区间和单值可混填，重复值合并后按升序排列。</p>';
  const canReplace=(state,batch)=>!batch.imported && batch.evolution==='rest' && (batch.programRef
    ? !!state.replacementSupport && ['FOM','SFD','LSA'].includes(batch.event)
    : batch.event==='FOM' && !!state.fomMeshes?.includes(batch.mesh+'/'+batch.length));
  const events = {
    FOM: 'FOM · 全阶计算',
    SFD: 'SFD · 稳态基流计算',
    LSA: 'LSA · 线性稳定性分析'
  };
  const displayName = name => window.ResearchFom.displayName?.(name) ?? String(name ?? '').replace(/(^| · )静止(?= · |$)/g,'$1固定');
  function classificationPath(batch) {
    const number = value => value==null || value===''?'待核实':String(Number(value));
    const rheology=['n = '+number(batch.n),'Re = '+number(batch.re)];
    if (batch.cu!=null && batch.cu!=='') rheology.push('Cu = '+number(batch.cu));
    if(batch.event==='SFD')rheology.push('χ = '+batch.chi,'Δ = '+batch.delta);
    if(batch.event==='LSA')rheology.push('扰动 = '+batch.amp);
    const family=Number(batch.n)===1?'牛顿流体':Number(batch.n)<1?'非牛顿 · 剪切稀化':'非牛顿 · 剪切增稠';
    return [events[batch.event] || String(batch.event ?? 'FOM'),
      evolutions?.[batch.evolution || 'rest'] || '静止初始演化',
      batch.dof==='fixed'?'固定':dofs?.[batch.dof || 'y'] || '横向自由度',
      batch.mesh+' / '+(batch.length?number(batch.length)+'L':'长度待核实'),family,rheology.join(' · '),
      ...(batch.dof==='fixed'?[]:['m = '+number(batch.m)])];
  }
  const programs = {
    FOM: ['全阶模型 · 圆柱绕流'],
    SFD: ['SFD · 稳态基流主程序'],
    LSA: ['LSA · 线性稳定性主程序']
  };
  const physicalFields = [
    {key:'mesh', label:'网格单元', value:'35K'},
    {key:'length', label:'下游长度', value:downstreamLengths[0]},
    {key:'n', label:'幂律指数 n', value:'0.6', min:'0'},
    {key:'re', label:'雷诺数 Re', value:'30', min:'0.00000001'},
    {key:'cu', label:'Cu', value:'30', min:'0'},
    {key:'m', label:'质量比 m', value:'2', min:'0.00000001'},
    {key:'duration', label:'计算时长', value:'500', min:'0.00000001'},
    {key:'release', label:'释放时刻 t（无量纲）', value:'0', min:'0'}
  ];
  const outputFields = [
    {key:'dt', label:'时间步长 Δt', value:'0.005', min:'0.00000001'},
    {key:'beta', label:'黏度比 β（无限剪切 / 零剪切）', value:'0.0625', min:'0'},
    {key:'bin', label:'BIN 输出间隔（步）', value:'2500', min:'1', step:'1'},
    {key:'plt', label:'PLT 输出间隔（步）', value:'5000', min:'1', step:'1'},
    {key:'disp', label:'disp 输出间隔（步）', value:'20', min:'1', step:'1'},
    {key:'cdcl', label:'cdcl 输出间隔（步）', value:'20', min:'1', step:'1'}
  ];
  const dateFormat = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'});
  const timeFormat = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  const dateNow = () => dateFormat.format(new Date());
  const timeNow = () => timeFormat.format(new Date());
  const defaultCase = () => ({
    event:'FOM', evolution:'rest', dof:'y', buildMode:'Release', tag:'新工况', reason:'',
    speeds:live ? '3.8' : '[2,12;0.5],3.7,3.8,3.9', advanced:false,
    program:live ? fomProgram : programs.FOM[0],
    ...Object.fromEntries([...physicalFields, ...outputFields].map(({key, value}) => [key, value]))
  });
  function init(app) {
    // Keep live records independent of the offline examples.
    const key = live ? 'liveOperations' : 'operations';
    if (app.state[key]) return app.state[key];
    const today = dateNow();
    const example = window.ResearchArchiveCases[0];
    const state = {
      drafts:[defaultCase()], batches:[], jobs:[], historyJobs:[], sequence:1,
      selectedHost:live ? '' : 'station1', submitting:false, error:'',
      hosts:live ? [] : [
        {id:'station1', name:'工位一（Z）', capacity:8, occupied:6, connection:'online'},
        {id:'station2', name:'工位二（Y）', capacity:8, occupied:3, connection:'online'}
      ],
      events:live ? [] : [
        {id:2, date:today, time:'09:42', kind:'监测恢复', name:example.name, host:'工位二（Y）', text:'连接恢复，已接回原求解器进程。', sample:true},
        {id:1, date:today, time:'09:37', kind:'监测中断', name:example.name, host:'工位二（Y）', text:'保持最后一次已确认状态，暂停刷新。', sample:true},
        {id:0, date:today, time:'09:15', kind:'计算完成', name:example.name, host:'工位一（Z）', speed:'3.8', text:'正常结束，待后处理。', sample:true}
      ], month:today.slice(0,7), day:today, logDay:today, filter:''
    };
    app.state[key] = state;
    return state;
  }

  function addEvent(app, detail) {
    if (live) return;
    const state = init(app);
    state.events.unshift({
      id:state.events.length + 1, date:dateNow(), time:timeNow(), ...detail
    });
  }
  function unwrapRangeList(text) {
    if (text.startsWith('(/') && text.endsWith('/)')) return text.slice(2, -2).replaceAll('&', '').trim();
    if (!text.startsWith('[') || !text.endsWith(']')) return text;
    let depth = 0, hasTopSemi = false;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '[') depth++;
      else if (text[i] === ']') {
        depth--;
        if (depth === 0 && i !== text.length - 1) return text;
      } else if (text[i] === ';' && depth === 1) hasTopSemi = true;
    }
    return depth === 0 && !hasTopSemi ? text.slice(1, -1).trim() : text;
  }
  function expandRange(source, options={}) {
    const {
      ordered=false, allowDescending=false, allowZero=false,
      allowInitialZero=false, allowScientific=false, maxItems=10000, label='折合流速'
    } = options;
    let text = String(source ?? '').normalize('NFKC').replaceAll('【','[').replaceAll('】',']').replaceAll('、',',').trim();
    text = unwrapRangeList(text);
    if (!text) throw new Error('请填写至少一个'+label+'。');
    const plainNum = '(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
    const numPat = allowScientific ? '(?:[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[dDeE][+-]?\\d+)?)' : plainNum;
    const stepPat = allowScientific ? numPat : '(?:[+-]?'+plainNum+')';
    const item = new RegExp('\\s*(?:\\[\\s*('+numPat+')\\s*,\\s*('+numPat+')\\s*;\\s*('+stepPat+')\\s*\\]|('+numPat+'))\\s*','y');
    const parts = [];
    let position = 0;
    // A sticky expression consumes one whole item, including the comma within a range.
    while (position < text.length) {
      item.lastIndex = position;
      const match = item.exec(text);
      if (!match) throw new Error('请检查第 '+(position+1)+' 个字符附近的单值或区间。');
      const maxChars = allowScientific ? 48 : 24;
      if (match.slice(1).some(n=>n?.length>maxChars)) throw new Error('每个数值最多 '+maxChars+' 个字符。');
      parts.push(match[4] !== undefined ? [match[4]] : match.slice(1,4));
      position = item.lastIndex;
      if (position === text.length) break;
      if (text[position] !== ',' || position + 1 === text.length) {
        throw new Error('请用逗号分隔完整的区间或单值。');
      }
      position++;
    }
    const normParts = parts.map(p => p.map(v => {
      const s = v.trim().replace(/[dD]/g, 'e');
      if (!/[eE]/.test(s)) return s.replace(/^\+/, '');
      const n = Number(s);
      if (!Number.isFinite(n)) throw new Error('数值无效。');
      const sci = n.toPrecision(15).replace(/\.?0+(?=e|$)/, '');
      if (!/[eE]/.test(sci)) return sci;
      const [mant, expStr] = sci.toLowerCase().split('e');
      const exp = Number(expStr);
      if (Math.abs(exp) > 12) return sci;
      const sign = mant.startsWith('-') ? '-' : '';
      const [w, f=''] = mant.replace(/^[+-]/, '').split('.');
      const all = w + f;
      const pos = w.length + exp;
      if (pos <= 0) return sign + '0.' + '0'.repeat(-pos) + all;
      if (pos >= all.length) return sign + all + '0'.repeat(pos - all.length);
      return sign + all.slice(0, pos) + '.' + all.slice(pos);
    }));
    if (normParts.flat().some(s => /[eE]/.test(s))) {
      if (normParts.some(p => p.length > 1)) throw new Error('区间不支持极大或极小科学计数法。');
      const out = normParts.map(p => p[0]);
      if (out.some(s => !Number.isFinite(Number(s)) || Number(s) < 0)) throw new Error(label+'须为有效非负数。');
      return out;
    }
    const digits = normParts.flat().reduce((max, value) => Math.max(max, value.split('.')[1]?.length ?? 0), 0);
    const integer = value => {
      const neg = value.startsWith('-');
      const [whole, fraction=''] = (neg ? value.slice(1) : value).split('.');
      const mag = BigInt((whole || '0') + fraction.padEnd(digits, '0'));
      return neg ? -mag : mag;
    };
    const out = [];
    const seen = new Set();
    const push = val => {
      if (val < 0n) throw new Error(label+'不能为负数。');
      if (val === 0n && !allowZero) {
        const isFirst = ordered ? out.length === 0 : seen.size === 0;
        if (!(allowInitialZero && ordered && isFirst)) throw new Error(label+'须大于零。');
      }
      if (ordered) {
        out.push(val);
        if (out.length > maxItems) throw new Error('每个工况最多展开 '+maxItems+' 个'+label+'。');
      } else {
        seen.add(val);
        if (seen.size > maxItems) throw new Error('每个工况最多预览 '+maxItems+' 个'+label+'。');
      }
    };
    for (const part of normParts) {
      const [start, end, rawStep] = part.map(integer);
      if (end === undefined) {
        push(start);
      } else {
        if (rawStep === 0n) throw new Error('区间步长须大于零。');
        if (start <= end) {
          if (rawStep < 0n) throw new Error('区间步长须大于零，终点须大于或等于起点。');
          if ((end - start) / rawStep >= BigInt(maxItems)) throw new Error('单个区间最多展开 '+maxItems+' 个'+label+'。');
          for (let point = start; point <= end; point += rawStep) push(point);
        } else {
          if (!allowDescending) throw new Error('区间步长须大于零，终点须大于或等于起点。');
          const step = rawStep < 0n ? -rawStep : rawStep;
          if ((start - end) / step >= BigInt(maxItems)) throw new Error('单个区间最多展开 '+maxItems+' 个'+label+'。');
          for (let point = start; point >= end; point -= step) push(point);
        }
      }
    }
    const finalList = ordered ? out : [...seen].sort((a,b) => a < b ? -1 : a > b ? 1 : 0);
    return finalList.map(value => {
      const textValue = value.toString().padStart(digits + 1, '0');
      if (digits === 0) return textValue;
      const fraction = textValue.slice(-digits).replace(/0+$/, '');
      return textValue.slice(0,-digits) + (fraction ? '.' + fraction : '');
    });
  }
  function expandSpeeds(source) {
    return expandRange(source, {ordered:false, allowDescending:false, maxItems:10000, label:'折合流速'});
  }
  function speedPreview(text) {
    try {
      const points = expandSpeeds(text);
      return ['共 '+points.length+' 个流速', points.join('、')];
    } catch (error) {
      return [error.message, ''];
    }
  }
  function heading(title, description, action='') {
    return '<header class="page-head"><div><div class="eyebrow">流体计算工作台</div><h1>'+title+
      '</h1><p class="muted">'+description+'</p></div>'+action+'</header>';
  }
  function tag(app, caption, cls='') {
    return '<span class="pill '+cls+'">'+app.escape(caption)+'</span>';
  }
  function link(target, caption, primary=false) {
    return '<a class="btn '+(primary?'primary':'quiet')+'" href="#'+target+'">'+caption+'</a>';
  }
  function action(name, caption, primary=false, disabled=false) {
    return '<button type="button" class="btn '+(primary?'primary':'quiet')+'" data-op-action="'+name+'"'+
      (disabled?' disabled':'')+'>'+caption+'</button>';
  }
  function plainField(app, caption, key, value, attrs='') {
    return '<label class="field"><span>'+caption+'</span><input data-op-field="'+key+'" value="'+app.escape(value)+'" '+attrs+'></label>';
  }
  function choiceField(label, key, options, value) {
    return '<label class="field"><span>'+label+'</span><select data-op-field="'+key+'" required>'+
      Object.entries(options).map(([id,name])=>'<option value="'+id+'"'+(id===value?' selected':'')+'>'+name+'</option>').join('')+
      '</select></label>';
  }
  const executionLabels={parallel:'并行',serial:'顺序',mixed:'混合'};
  function executionPicker(mode='parallel') {
    return '<label class="field"><span>调度模式</span><select data-execution-mode>'+
      Object.entries(executionLabels).map(([value,label])=>'<option value="'+value+'" '+(value===mode?'selected':'')+'>'+label+'</option>').join('')+
      '</select><small class="muted">并行逐项独立。顺序优先接入同主机、同程序的顺序池，其次接入混合池。混合每批独立，批内顺序执行。</small></label>';
  }
  function poolLabel(job) {
    if(!job.pool)return '';
    const joined=job.executionMode==='serial'&&job.poolKind==='mixed';
    return ' · '+executionLabels[job.executionMode]+(joined?' → 混合':'')+' · 池 '+String(job.pool).slice(0,8);
  }
  function buildPicker(mode='Release') {
    return choiceField('VS 编译模式（x64）','buildMode',
      {Release:'Release · 优化（默认）',Debug:'Debug · 调试检查'},mode);
  }
  function splitTags(text) {
    return text.split(/[、,，]/).map(value=>value.trim()).filter(Boolean);
  }
  function modeOf(draft) {
    const tags=splitTags(draft.tag);
    return tags.includes('续算工况')?'continue':tags.includes('重算工况')?'restart':'';
  }
  function replacementFields(app,draft) {
    const mode=modeOf(draft);
    if (!live || !mode) return '';
    return '<section class="ops-replacement"><h3>'+(mode==='continue'?'续算起点与原记录':'重算对象')+'</h3>'+
      (mode==='continue'?
        plainField(app,'期望起算时刻 t（选填）','restartAt',draft.restartAt??'',
                   'type="number" min="0" step="any" placeholder="自动选择最近的有效 BIN"')+
        '<p class="muted ops-small">留空取原末时刻以内最新的有效 BIN。填入时刻后取最近的有效 BIN，距离相同取较早的。按实际起点保留旧时程，之后的部分重新计算。结束时刻填总时长。</p>':
        '<p class="muted ops-small">从头计算。新结果同步并校验后，替换所选计算记录。已有后处理标为待更新，待新计算完成后可刷新或重新选择项目。</p>')+
      '<div class="ops-sources" data-op-sources></div></section>';
  }
  function showSources(app,panel,draft) {
    const target=panel.querySelector('[data-op-sources]');
    if (!target) return;
    const state=init(app), name=window.researchCaseLabel(draft);
    let points;
    try { points=draftPoints(draft); }
    catch { target.textContent='请先核对折合流速。'; return; }
    if (!state.token) {target.textContent='正在读取归置记录…';return;}
    const byPoint=new Map();
    const batches=new Map(state.batches.map(b=>[b.id,b]));
    for (const j of [...state.historyJobs,...state.jobs]) {
      if (j.name!==name || j.resultsOnly || j.imported || !isArchivedJob(j) || batches.get(j.batch)?.programRef) continue;
      if (!byPoint.has(j.speed)) byPoint.set(j.speed,[]);
      byPoint.get(j.speed).push(j);
    }
    const old=draft.sources??{};
    const sources={};
    const fragment=document.createDocumentFragment();
    const missing=[];
    for (const speed of points) {
      const choices=byPoint.get(speed)??[];
      if (!choices.length) { missing.push(speed||'固定'); continue; }
      const label=document.createElement('label'), caption=document.createElement('span');
      label.className='field';
      caption.textContent=speed?'Uᵣ = '+speed:'固定工况';
      const select=document.createElement('select');
      select.dataset.opSource=speed;
      select.required=true;
      select.add(new Option('请选择要替换的记录',''));
      for (const job of choices) {
        const b=batches.get(job.batch);
        const text=[(job.historical?'历史 ':'计算 ')+(job.execution||1),
          hostFor(state,job.host)?.name??job.host,'末时刻 '+Number(Number(job.progress).toPrecision(11)),
          'Δt '+b.dt,'β '+b.beta,job.resultError?'结果表待核对':job.postState || (job.resultPath?'已有后处理':'未后处理')].join(' · ');
        select.add(new Option(text,job.id));
      }
      const prior=old[speed];
      select.value=prior ? (choices.some(j=>j.id===prior)?prior:'') : choices.length===1?choices[0].id:'';
      sources[speed]=select.value;
      select.onchange=()=>{ draft.sources[speed]=select.value;draft.changed=true; };
      label.append(caption,select);
      fragment.append(label);
    }
    if (missing.length) {
      const note=document.createElement('p');
      note.className='callout warning';
      note.textContent='没有匹配的已同步记录 · '+missing.slice(0,12).join('、')+
        (missing.length>12?' 等 '+missing.length+' 项':'')+'。请核对工况和流速，或从归置详情进入。';
      fragment.prepend(note);
    }
    draft.sources=sources;
    target.replaceChildren(fragment);
  }
  function tagFields(app,draft) {
    const selected = splitTags(draft.tag);
    const custom = selected.filter(value=>!presetTags.includes(value)).join('、');
    return '<fieldset class="ops-tags"><legend>计算标签 <span class="muted ops-small">可多选</span></legend>'+
      '<div class="row">'+presetTags.map(value=>'<label class="ops-tag"><input type="checkbox" data-op-tag value="'+value+'"'+
        (selected.includes(value)?' checked':'')+'>'+value+'</label>').join('')+
      '<input type="text" data-op-custom-tags aria-label="自定义标签" placeholder="自定义标签，多个用逗号分隔" maxlength="40" value="'+app.escape(custom)+'"></div>'+
      '<p class="muted ops-small">'+(live?'新工况和补算独立计算。重算、续算会替换选中的归置记录，提交前可逐点核对。自定义标签可附加。':'离线演示不会投递工程或修改真实结果。')+'</p></fieldset>';
  }
  function bindTags(app,panel,draft) {
    const custom = panel.querySelector('[data-op-custom-tags]');
    const choices = [...panel.querySelectorAll('[data-op-tag]')];
    const sync = () => {
      const checked = choices.filter(choice=>choice.checked).map(choice=>choice.value);
      // Preserve the single text field used by the calendar, log and older batches.
      draft.tag = [...new Set([...checked,...splitTags(custom.value)])].join('、');
      custom.setCustomValidity(splitTags(custom.value).some(t=>presetTags.includes(t))?'请直接勾选上方的预设标签。':
        [...draft.tag].length>40 ? '计算标签合计最多 40 个字符，含分隔符。' : '');
    };
    const change = () => { draft.changed=true; sync(); };
    choices.forEach((choice,index)=>choice.onchange=()=>{
      if (live && choice.checked) choices.forEach((other,i)=>{
        if (choice!==other && (index>=2 || i>=2)) other.checked=false;
      });
      const previous=modeOf(draft);
      change();
      if(live && previous!==modeOf(draft)){
        init(app).error='';
        app.render();
      }
    });
    custom.oninput=change;
    custom.onkeydown=event=>{
      if(event.key==='Enter' && !event.isComposing) { event.preventDefault(); custom.blur(); }
    };
    sync();
  }
  function valueFields(app, draft, fields) {
    return fields.map(({key, label, value:defaultValue, min, step='any'}) => {
      if (live && key==='mesh') return '<label class="field wb-grid-choice"><span>工作台网格</span>'+
        '<select data-mesh required><option value="">正在读取网格目录…</option></select></label>';
      if (live && key==='length') return '';
      if (key==='length') return '<label class="field"><span>'+label+'</span><select data-op-field="length" required>'+
        downstreamLengths.map(value=>'<option value="'+value+'"'+(String(draft.length)===value?' selected':'')+'>'+
          value+'L'+(value===defaultValue?'（默认）':'')+'</option>').join('')+
        '</select></label>';
      const required = key!=='cu' || Number(draft.n)!==1;
      const attrs = min === undefined ? 'required maxlength="32"' : 'type="number" '+(required?'required ':'')+'min="'+min+'" step="'+step+'"';
      const caption = key==='duration' && modeOf(draft)==='continue' ? (live?'续算结束时刻 t（总时长）':'追加计算时长') : label;
      return plainField(app, caption, key, draft[key], attrs);
    }).join('');
  }
  function draftPanel(app, draft, index) {
    const escape = app.escape;
    const fom = draft.event === 'FOM';
    const stationary = fixed(draft);
    const [hint, list] = fom && !stationary ? speedPreview(draft.speeds) : ['', ''];
    const fields = stationary ? physicalFields.filter(field=>!['m','release'].includes(field.key)) : physicalFields;
    return '<section class="panel ops-draft" data-op-draft="'+index+'"><div class="panel-head ops-head"><div><h2>'+
      escape(displayName(window.researchCaseLabel(draft)))+'</h2></div><div class="row">'+
      action('duplicate-'+index, '复制为草稿')+action('remove-'+index, '移除', false, init(app).drafts.length === 1)+
      '</div></div><div class="grid cols-2">'+
      choiceField('计算事件','event',live?{FOM:'FOM · 圆柱绕流'}:events,draft.event)+
      (fom ? choiceField('演化自由度','dof',dofs,draft.dof)+'</div>' : '')+
      plainField(app,'计算缘由','reason',draft.reason,'maxlength="150" placeholder="例如核验时间步长对结果的影响"')+(fom?'':'</div>')+
      tagFields(app,draft)+
      (fom ? '<div class="grid cols-4 ops-fields">'+valueFields(app,draft,fields)+'</div>'+
        (live ? '<div class="wb-mesh-info" data-mesh-info></div>' : '')+
        (stationary ? '<p class="ops-fields muted ops-small">圆柱全程保持静止，本组生成 1 项计算任务。</p>' :
        '<p class="ops-small muted">初始约束两个方向，到达释放时刻后'+(draft.dof==='y'?'仅释放横向自由度':'释放顺流和横向两个自由度')+'。填 0 时从第一步开始释放。</p>'+
        '<div class="ops-fields">'+plainField(app,'折合流速 Uᵣ','speeds',draft.speeds,'class="mono" required maxlength="6000"')+
        speedHelp+
        '<p class="ops-expansion" data-op-speed-count aria-live="polite">'+escape(hint)+'</p>'+
        '<p class="muted mono ops-speeds" data-op-speed-list>'+escape(list)+'</p></div>')+
        '<details data-op-advanced'+(draft.advanced?' open':'')+'><summary>高级设置 <span class="muted" data-op-summary>'+escape(runSettings(draft))+' · 输出间隔</span></summary>'+
        '<div class="grid cols-4 ops-fields">'+buildPicker(draft.buildMode)+valueFields(app,draft,outputFields)+'</div></details>'+replacementFields(app,draft)
      : draft.event==='LSA'
        ? '<label class="field ops-fields"><span>选用稳态基流</span><select data-op-field="baseFlow" required>'+
          '<option value="">选择已计算的基流</option><option'+(draft.baseFlow?' selected':'')+'>SFD · 稳态基流示例</option></select></label>'
        : '')+
      '</section>';
  }
  function submit(app) {
    const state = init(app);
    const input = app.params;
    const intent = input?.get('action');
    const key = input?.toString();
    if (['continue','restart'].includes(intent) && key!==state.lastPrefill) {
      const active=lookup(app,input.get('job'));
      if(live && !state.token) return heading('提交工况','正在读取原计算记录…');
      if(live && (!active || active.batch.programRef || !isArchivedJob(active.job) || active.job.resultsOnly ||
         !canReplace(state,active.batch))) {
        return heading('提交工况','原记录不可用，或当前主程序不支持该网格及演化方式。',link('submit','新建计算',true));
      }
      const name = input.get('case') || window.ResearchArchiveCases[0].name;
      const example = window.ResearchArchiveCases.find(item=>item.name===name);
      const origin = active?.batch ?? [...state.batches].reverse().find(batch=>batch.name===name) ??
        (example && {mesh:example.mesh,length:example.length,n:example.n,re:example.re,cu:example.cu ?? '',m:example.m});
      const draft = {...defaultCase(), ...origin, intent, changed:true};
      draft.tag = input.get('tag') || (intent==='continue'?'续算工况':'重算工况');
      draft.reason = '';
      draft.event = 'FOM';
      draft.speeds = input.get('speed') || draft.speeds;
      if(live){
        draft.speeds=active.job.speed;
        draft.program=fomProgram;
        draft.sources={[active.job.speed]:active.job.id};
        if (!state.selectedHost) state.selectedHost=active.job.host;
      }
      if(intent==='continue')draft.duration='';
      if(state.drafts.length===1 && !state.drafts[0].changed)state.drafts=[draft];
      else state.drafts.push(draft);
      state.lastPrefill=key;
    } else if (!intent) state.lastPrefill=null;
    const mesh=input?.get('mesh');
    if(live && mesh && !intent && state.newMesh!==mesh){
      const draft={...defaultCase(),requestedMesh:mesh,changed:true};
      if(state.drafts.length===1 && !state.drafts[0].changed)state.drafts=[draft];
      else state.drafts.push(draft);
      state.newMesh=mesh;
    } else if(!mesh)state.newMesh=null;
    if(live)state.meshLoading=true;
    const headingText = live ? '按工作台中的程序名称选择计算事件，核对参数和目标工位后提交。' : '选择计算事件，填写参数并选择工位后模拟运行。';
    return heading('提交工况', headingText, action('add','添加工况',false,state.submitting))+
      '<form data-op-form novalidate>'+
      state.drafts.map((draft,index)=>draftPanel(app,draft,index)).join('')+
      '<section class="panel ops-submit">'+
        '<details><summary>批次高级设置 · 调度模式 <span data-mode-label>'+executionLabels[state.executionMode||'parallel']+'</span></summary>'+
        executionPicker(state.executionMode)+'</details>'+
        '<div class="grid cols-2 ops-target">'+
          '<label class="field"><span>本批次执行主机</span><select data-op-control="host" required></select></label>'+
          '<div><strong data-op-total></strong><p class="muted ops-small" data-op-plan aria-live="polite"></p></div>'+
        '</div>'+
        '<div data-op-note class="muted ops-small" hidden></div>'+
        '<p data-op-error class="callout error" role="alert" hidden></p>'+
        '<div class="ops-footer"><p class="muted ops-small">提交后写入计算日历，超出空位的任务在所选主机排队。</p>'+
        '<button type="submit" class="btn primary" disabled></button></div>'+
      '</section></form>';
  }

  function countRunning(state, host) {
    return state.jobs.filter(job=>job.host===host.id && ['计算中','中断恢复'].includes(job.status)).length;
  }

  function hostSlots(state, host) {
    if (!host || state.disconnected || host.connection !== 'online') return null;
    return live ? host.free : Math.max(0,host.capacity-host.occupied-countRunning(state,host));
  }

  const hostFor = (state,id) => state.hosts.find(host=>host.id===id);
  const needsUpgrade = host => live && host?.connection==='online' && !(host.protocol>=5);
  // Older FOM submissions used the fixed viscosity ratio of this template.
  const betaFor = batch => batch?.beta ?? (batch?.historical ? '' : '0.0625');
  const runSettings = batch => (batch?.buildMode?batch.buildMode+' x64 · ':'')+'Δt = '+(batch?.dt || '—')+' · β = '+(betaFor(batch)===''?'—':betaFor(batch))+
    (batch?.release!=null && batch.release!=='' && !fixed(batch) ? ' · 释放 t = '+batch.release : '');
  const speedLabel = job => (hasSpeed(job) ? job.speed : '固定')+(job.execution>1 ? '（第 '+job.execution+' 次）' : '');
  const jobLabel = job => job.event!=='FOM' ? job.event+' 任务'
    : !hasSpeed(job) && / · 连续演化-/.test(job.name||'') ? '连续演化'
    : (hasSpeed(job)?'Uᵣ = ':'')+speedLabel(job);
  function jobHref(route, job) {
    if(job.event==='ERA')return 'archive?era='+encodeURIComponent(job.id);
    const fields={case:job.name,event:job.event,job:job.id};
    if(hasSpeed(job))fields.speed=job.speed;
    return route+'?'+new URLSearchParams(fields).toString().replaceAll('&','&amp;');
  }
  function useSlot(app, job, host) {
    job.status='计算中';
    addEvent(app,{kind:'启动计算',name:job.name,host:host.name,speed:job.speed,text:'开始模拟计算。'});
  }
  function fillSlots(app, host) {
    const state = init(app);
    const waiting = state.jobs.filter(job=>job.host===host.id && job.status==='待算池')
      .sort((a,b)=>a.queuingOrder-b.queuingOrder);
    for (const job of waiting.slice(0,hostSlots(state,host))) useSlot(app, job, host);
  }
  function simulateSubmission(app, state) {
    const host = hostFor(state,state.selectedHost);
    for (const draft of state.drafts) {
      const points = draftPoints(draft);
      const batch = {...draft, ...(fixed(draft)?{m:'',release:'',speeds:''}:{}),
        host:host.id, name:window.researchCaseLabel(draft), id:'batch-'+state.sequence++};
      state.batches.push(batch);
      for (const speed of points) {
        state.jobs.push({
          id:'job-'+state.sequence++, batch:batch.id, name:batch.name, event:batch.event, speed,
          host:host.id, program:batch.program, status:'待算池', queuingOrder:state.sequence++
        });
      }
      const text = [batch.program,points.length+' 项任务',draft.tag,draft.reason].filter(Boolean).join(' · ');
      addEvent(app,{kind:'登记',name:batch.name,host:host.name,text});
    }
    fillSlots(app,host);
  }

  function bindMeshes(app,form,resources,error=''){
    const state=init(app);
    const {fillMeshes,meshInfo}=window.ResourceWorkbench;
    state.meshLoading=false;
    state.meshError=error;
    for(const panel of form.querySelectorAll('[data-op-draft]')){
      const draft=state.drafts[Number(panel.dataset.opDraft)];
      const select=panel.querySelector('[data-mesh]');
      const active=fillMeshes(select,resources,draft);
      const summary=panel.querySelector('[data-mesh-info]');
      if(draft.requestedMesh)select.value=draft.requestedMesh;
      const apply=()=>{
        const item=active();
        summary.innerHTML=meshInfo(item);
        draft.meshMissing=!item || !item.grid.family;
        if(draft.meshMissing)return;
        summary.insertAdjacentHTML('beforeend','<span>网格弹簧参数 sp_beta = 0.0625</span>');
        delete draft.requestedMesh;
        draft.meshRef={id:item.id,version:item.version};
        draft.mesh=item.grid.family;
        draft.length=item.grid.length;
        panel.querySelector('h2').textContent=displayName(window.researchCaseLabel(draft));
        showSources(app,panel,draft);
      };
      apply();
      select.onchange=()=>{
        draft.changed=true;
        draft.meshCleared=!select.value;
        delete draft.requestedMesh;
        state.error='';
        apply();
        updateSubmit(state,form.parentElement);
      };
    }
    updateSubmit(state,form.parentElement);
  }

  function submitMessage(state) {
    if (state.disconnected) return '本机服务连接中断，已暂停下发。恢复连接后将自动更新空位。';
    if (live && !state.token) return '正在读取工位状态…';
    if (live && state.meshLoading) return '正在读取工作台网格…';
    if (live && state.meshError) return '无法加载网格，请刷新后重试。'+state.meshError;
    if (live && state.drafts.some(d=>d.meshMissing || !d.meshRef)) return '请为每个工况选择可用的工作台网格。';
    if (live && !state.fomModes) return '本机服务尚未加载自由度设置，请重启本机平台服务后提交。';
    if (live && state.drafts.some(modeOf) && !state.replacementSupport) return '本机服务尚未加载重算和续算功能，请更新服务。';
    if (state.drafts.some(unavailableMode)) return '本批包含暂未接入的演化方式，请核对后再提交。';
    const selected=hostFor(state,state.selectedHost);
    if(live && selected?.connection==='online'){
      const min=state.drafts.some(d=>d.buildMode==='Debug')?12:11;
      if(!(selected.protocol>=min))return '所选编译模式需要第 '+min+' 版或更新的工位接收器，请在该工位运行升级接收程序。';
    }
    if(live && state.drafts.some(d=>d.mesh!=='35K') &&
       (selected ? !(selected.protocol>=7) : !state.hosts.some(h=>h.protocol>=7))){
      return '当前工位接收器仅支持 35K 系列。其他网格需在工位升级到第 7 版接收程序。';
    }
    if (live && selected && selected.protocol<6 && state.drafts.some(d=>modeOf(d)==='continue')) {
      return '所选工位尚未支持 BIN 续算。请在该工位运行“升级接收程序.cmd”，收到新版回报后即可提交。';
    }
    if (needsUpgrade(selected) || (!selected && state.hosts.some(needsUpgrade) &&
        !state.hosts.some(host=>hostSlots(state,host)!==null && !needsUpgrade(host)))) {
      return '请在对应工位的 FOM_Workbench 目录运行“升级接收程序.cmd”，收到新版回报后即可提交。';
    }
    if (state.hosts.every(host=>hostSlots(state,host)===null)) return '暂无已连接工位，请检查计算看板中的主机回报。';
    return '';
  }

  function updateSubmit(state, root) {
    const form = root.querySelector('[data-op-form]');
    if (!form) return;
    const select = form.querySelector('[data-op-control="host"]');
    const options = [{id:'',text:'选择执行主机'}];
    for (const host of state.hosts) {
      const free = hostSlots(state,host);
      const text = host.name+' · '+(needsUpgrade(host)?'请升级接收程序':free == null ? '空位未知' : '可用 '+free+' / '+host.capacity);
      options.push({id:host.id, text, disabled:free==null || needsUpgrade(host)});
    }
    // Leave the form and the user's cursor in place on a heartbeat update.
    for (let i=0; i<options.length; i++) {
      const option = select.options[i] ?? select.appendChild(document.createElement('option'));
      option.value = options[i].id;
      if (option.textContent !== options[i].text) option.textContent = options[i].text;
      option.disabled = Boolean(options[i].disabled);
    }
    select.length = options.length;
    select.value = state.selectedHost;
    const host = hostFor(state,state.selectedHost);
    const slots = hostSlots(state,host);
    const count = state.drafts.length;
    let total = 0, invalid = 0;
    for (const draft of state.drafts) {
      try { total += draftPoints(draft).length; }
      catch { invalid++; }
    }
    form.querySelector('[data-op-total]').textContent = count+' 个工况 · '+(invalid ? '待检查 '+invalid+' 处流速输入' : '共 '+total+' 项计算任务');
    const plan = form.querySelector('[data-op-plan]');
    if (slots == null || needsUpgrade(host)) plan.textContent = host ? '该主机暂时无法下发任务。' : '请选择本批次执行主机。';
    else plan.textContent = invalid ? '' : state.executionMode && state.executionMode!=='parallel'
      ? executionLabels[state.executionMode]+' · '+total+' 项依次调度，同一池最多占用 1 个空位'
      : '预计立即启动 '+Math.min(total,slots)+' 项 · 待算 '+Math.max(0,total-slots)+' 项';
    const note = form.querySelector('[data-op-note]');
    const blocked = submitMessage(state);
    note.textContent = blocked || host?.note || '';
    note.hidden = !note.textContent;
    const error = form.querySelector('[data-op-error]');
    error.textContent = state.error;
    error.hidden = !state.error;
    form.inert = state.submitting;
    const button = form.querySelector('[type=submit]');
    button.disabled = state.submitting || slots == null || Boolean(invalid) || Boolean(blocked);
    button.textContent = state.submitting ? state.checking?'正在核对原记录…':'正在提交…' :
      live ? state.drafts.some(modeOf)?'核对并提交计算':'提交并启动计算' : '提交并启动（模拟）';
    root.querySelector('[data-op-action=add]').disabled = state.submitting;
  }

  let refreshId = 0;
  let refreshing = false;
  const isArchivedJob = job => (job?.event==='FOM' || live && ['SFD','LSA'].includes(job?.event)) &&
    (job.historical && job.resultsOnly || job.status==='待后处理' && (!live || job.sync==='已同步'));
  const visibleStates = new Set(['待投递','投递中','待算池','编译中','计算中','暂停中','已暂停','恢复中','提前结束中','待后处理','无法计算','计算异常','待核实']);
  const isArchiveVisible = job => isArchivedJob(job) ||
    (live && (job?.event==='FOM' || live && ['SFD','LSA'].includes(job?.event)) && (job.unavailable || visibleStates.has(job.status)));
  const recordViews = ['archive','storage','post','plot'];
  const monitoredViews = ['home','compute','calendar','logs',...recordViews];
  function activityQuery(route,state) {
    if (route==='home') return {activity:'recent'};
    if (route==='calendar') return {activity:'calendar',month:state.month};
    if (route==='logs') {
      const day=state.logDay ?? state.day ?? dateNow();
      return {activity:'logs',day,month:state.logMonth ?? day.slice(0,7)};
    }
    return {};
  }
  function visibleRecords(state, route) {
    const postSignature=j=>[j.postState,j.canRefreshPost,j.postHistory,j.canDeleteArchive];
    if (route==='archive') return [
      state.hosts.map(host=>[host.id,host.connection]),
      (state.historyJobs??[]).map(j=>[j.id,j.resultPath,j.resultError,j.canMarkUnavailable,j.unavailableReason,...postSignature(j)]),
      state.jobs.filter(isArchiveVisible).map(j=>[j.id,j.status,j.sync,j.syncNote,j.retryLabel,j.outcome,j.previewAt,j.previewNote,j.pausable,
        j.canFinish,j.early,j.resultPath,j.resultError,j.canMarkUnavailable,j.unavailableReason,...postSignature(j)])
    ];
    return [...(state.historyJobs ?? []), ...state.jobs.filter(route==='storage' ? job=>job.status==='待后处理' : isArchivedJob)];
  }
  async function refresh(app, force=false) {
    const state = init(app);
    if (!force && (refreshing || state.submitting || document.hidden)) return;
    const current = ++refreshId;
    refreshing = true;
    let changed = false, sourcesChanged=false;
    try {
      const activity=activityQuery(app.route,state);
      const activityKey=JSON.stringify(activity);
      const query=new URLSearchParams({scope:'live',epoch:state.epoch ?? '',history:state.historyTag ?? '',...activity});
      if (activityKey===state.activityKey) query.set('after',state.activityCursor);
      const response = await fetch('/api/state?'+query,{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (current !== refreshId) return;
      if (!data.token || ![data.hosts,data.batches,data.jobs].every(Array.isArray)) throw new Error();
      const newHistory=Array.isArray(data.historyJobs);
      let activityChanged=false;
      if (data.activity && activityKey===JSON.stringify(activityQuery(app.route,state))) {
        const snapshot=data.activity;
        const rows=snapshot.append && state.activityKey===activityKey && state.epoch===data.epoch
          ? [...snapshot.rows,...state.events] : snapshot.rows;
        activityChanged=state.activityKey!==activityKey || JSON.stringify(rows)!==JSON.stringify(state.events) ||
          JSON.stringify(snapshot.counts)!==JSON.stringify(state.logCounts) ||
          JSON.stringify(snapshot.kinds)!==JSON.stringify(state.logKinds);
        Object.assign(state,{activityKey,activityCursor:snapshot.cursor,events:rows,logCounts:snapshot.counts,logKinds:snapshot.kinds});
      }
      changed = state.disconnected || !state.token || state.fomModes!==data.fomModes;
      if (['compute','archive','storage','calendar'].includes(app.route))
        changed ||= JSON.stringify(data.era)!==JSON.stringify(state.era);
      if (app.route==='submit') {
        const ids=jobs=>jobs.filter(isArchivedJob).map(j=>[j.id,j.resultPath,j.resultError,j.postState]);
        sourcesChanged=!state.token || newHistory || JSON.stringify(ids(data.jobs))!==JSON.stringify(ids(state.jobs));
        changed ||= sourcesChanged || state.replacementSupport!==data.replacementSupport;
      }
      if (recordViews.includes(app.route)) {
        // A new heartbeat or progress on another run must not reset an open trace.
        changed ||= data.resultVersion!==state.resultVersion ||
          newHistory || JSON.stringify(visibleRecords({...data,historyJobs:[]},app.route))!==
            JSON.stringify(visibleRecords({...state,historyJobs:[]},app.route));
      } else {
        const fields = app.route==='logs' ? [] : ['hosts','batches','jobs'];
        changed ||= fields.some(key=>JSON.stringify(data[key])!==JSON.stringify(key==='batches'?state.liveBatches:state[key]));
      }
      changed ||= activityChanged;
      if (newHistory) {
        state.historyTag=data.historyTag;
        state.historicalBatches=data.historyBatches.map(batch=>({...batch,historical:true}));
      }
      const historicalBatches=state.historicalBatches ?? [];
      Object.assign(state,{era:data.era||[],hosts:data.hosts,liveBatches:data.batches,batches:[...data.batches,...historicalBatches],
        jobs:data.jobs,historyJobs:data.historyJobs ?? state.historyJobs ?? [],resultVersion:data.resultVersion,epoch:data.epoch,
        fomMeshes:data.fomMeshes,fomModes:data.fomModes,replacementSupport:data.replacementSupport,token:data.token,disconnected:false});
    } catch {
      if (current !== refreshId) return;
      changed = !state.disconnected;
      state.disconnected = true;
    } finally {
      if (current === refreshId) refreshing = false;
    }
    if (!changed) return;
    if (app.route === 'submit') {
      if ((app.params.has('previewProgram')||app.params.has('program'))) return;
      const root=document.getElementById('view');
      if (!root.querySelector('[data-op-form]') && state.token) { app.render();return; }
      if(sourcesChanged) root.querySelectorAll('[data-op-draft]').forEach(panel=>
        showSources(app,panel,state.drafts[Number(panel.dataset.opDraft)]));
      updateSubmit(state,root);
    }
    else if (monitoredViews.includes(app.route)) app.render();
  }

  function watch(app) {
    if (!live) return;
    const check = () => {
      if ((app.route==='submit' && !(app.params.has('previewProgram')||app.params.has('program'))) || monitoredViews.includes(app.route)) refresh(app);
    };
    check();
    if (!window.__DEMO_MOCK__) setInterval(check,4000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('hashchange',check);
  }

  function reviewReplacement(app,plan) {
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='ops-confirm';
      dialog.setAttribute('aria-labelledby','replacement-title');
      const rows=plan.items.map(item=>{
        const {job}=lookup(app,item.oldId);
        const record=(job.historical?'历史 ':'计算 ')+item.execution+' · Δt '+item.dt+' · β '+item.beta;
        const previous=Number(Number(item.previous).toPrecision(11));
        const action=item.mode==='continue'
          ? (item.requested?'期望 t = '+item.requested+' · ':'')+item.file+' · 实际从 t = '+item.at+' 续算至 '+item.end+
            (Number(item.at)<previous?'。替换 ('+item.at+', '+previous+'] 的旧时程':'。保留起点及之前的时程')+
            (item.hasResults?'。已有后处理标为待更新':'')
          : '从头重算至 '+item.end+(item.hasResults?'，已有后处理标为待更新':'');
        return '<li><strong>'+app.escape(displayName(item.name))+'</strong><p>'+app.escape((item.point?'Uᵣ = '+item.point:'固定')+
          ' · '+record+' · 原末时刻 '+previous)+'</p><p>'+app.escape(action)+'</p></li>';
      });
      dialog.innerHTML='<form method="dialog" class="stack"><h2 id="replacement-title">确认替换归置记录 · '+rows.length+' 项</h2>'+
        '<ul class="list ops-checklist">'+rows.join('')+'</ul><p class="callout warning">每个计算点在新结果通过校验后单独替换。撤销或计算失败时保留原记录。原工位工程保留。</p>'+
        '<div class="row"><button class="btn" value="back" autofocus>返回修改</button>'+
        '<button class="btn primary" value="confirm" data-confirm-replacement>确认并启动计算</button></div></form>';
      const leave=()=>dialog.close('back');
      window.addEventListener('hashchange',leave);
      dialog.onclose=()=>{
        window.removeEventListener('hashchange',leave);
        resolve(dialog.returnValue==='confirm');
        dialog.remove();
      };
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  async function register(app, root) {
    const state = init(app);
    if (state.submitting || submitMessage(state) || hostSlots(state,hostFor(state,state.selectedHost))==null) return;
    state.submitting = true;
    state.checking = live && state.drafts.some(modeOf);
    state.error = '';
    updateSubmit(state,root);
    try {
      if (live) {
        // A lost response may follow a successful enqueue. Retrying the same payload reuses its ID.
        refreshId++;
        refreshing = false;
        const drafts = state.drafts.map(draft=>{
          const {event,tag,reason,evolution,dof} = draft;
          const params = Object.fromEntries([...physicalFields,...outputFields].map(({key})=>[key,draft[key]]));
          if (fixed(draft)) Object.assign(params,{m:'',release:''});
          const replacement=modeOf(draft)?{sources:draft.sources,restartAt:draft.restartAt??''}:{};
          return {event,evolution,dof,tag,reason,executionMode:state.executionMode||'parallel',buildMode:draft.buildMode||"Release",meshRef:draft.meshRef,speeds:fixed(draft)?'':draft.speeds,points:draftPoints(draft),...params,...replacement};
        });
        const payload = {host:state.selectedHost,program:fomProgram,drafts};
        const signature = JSON.stringify(payload);
        if (state.request?.signature !== signature) state.request = {signature,id:crypto.randomUUID()};
        if (state.checking) {
          const check=await fetch('/api/replacement-plan',{
            method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
            body:signature,signal:AbortSignal.timeout(120000)
          });
          const plan=await check.json();
          if (!check.ok || !plan.ok) {
            state.error=plan.error||'无法核对原记录，尚未提交。';
            await refresh(app,true);
            return;
          }
          if (app.route!=='submit' || !await reviewReplacement(app,plan)) return;
          payload.confirmation=plan.confirmation;
          state.checking=false;
          updateSubmit(state,root);
        }
        const response = await fetch('/api/submit',{
          method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
          body:JSON.stringify({...payload,requestId:state.request.id}),signal:AbortSignal.timeout(30000)
        });
        const outcome = await response.json();
        if (!response.ok || !outcome.ok) {
          state.error = outcome.error || '提交失败，请核对工况和主机状态。';
          await refresh(app,true);
          return;
        }
        state.request = null;
        await refresh(app,true);
      } else simulateSubmission(app,state);
      state.drafts = [defaultCase()];
      state.lastPrefill = null;
      if (live) state.selectedHost = '';
      if (app.route === 'submit') app.navigate('compute');
    } catch {
      state.error = state.checking?'未能核对原记录或读取 BIN，尚未投递。请检查来源工位和共享盘。':
        '提交回执未收到。请先查看计算看板，原样重试将沿用本次提交编号。';
      if (live) await refresh(app,true);
    } finally {
      state.submitting = false;
      state.checking = false;
      if (app.route === 'submit') updateSubmit(state,root);
    }
  }

  function hostPanel(app, state, host) {
    const offline = state.disconnected || host.connection === 'offline';
    const interrupted = host.connection === 'recovery';
    const free = hostSlots(state,host);
    const count = live ? host.occupied : host.occupied + countRunning(state,host);
    const queue = state.jobs.filter(job=>job.host===host.id && job.status==='待算池').length;
    const label = offline ? '监测中断' : interrupted ? '待核实恢复' : host.connection==='unconfigured' ? '待配置' : '在线';
    const recent = host.lastReport || (live ? '暂无回报' : timeNow());
    const mode = {foreground:'前台接收',manual:'后台接收',boot:'后台接收 · 开机启动',
      timer:'后台接收 · 定时启动',login:'后台接收 · 登录启动'}[host.receiverMode];
    const controls = live ? (host.saveIssue?'<button class="btn" data-retry-host="'+app.escape(host.id)+'" '+(offline?'disabled':'')+'>重试保存状态</button>':'') : '<div class="row ops-host-actions">'+
      action('connection-'+host.id,offline?'恢复监测':interrupted?'核实并恢复':'模拟失联')+
      (host.connection==='online'?action('reboot-'+host.id,'模拟重启'):'')+'</div>';
    const occupancy = count == null || (live && free == null && !host.lastReport)
      ? '占用未知' : (free == null ? '上次占用 ' : '已占用 ')+count+' / '+host.capacity;
    return '<article class="panel ops-host"><div class="panel-head ops-head"><h3>'+app.escape(host.name)+'</h3>'+
      tag(app,label,free==null?'warning':'success')+'</div>'+
      '<div><strong class="ops-cap">'+(free??'未知')+'</strong> <span class="muted">可用名额</span></div>'+
      '<p class="muted">'+app.escape(occupancy)+' · 待算 '+queue+' · 最后回报 '+app.escape(recent)+'</p>'+
      (live && mode && !offline ? '<p class="ops-small muted ops-cell-note" data-receiver-mode>'+app.escape(mode)+'</p>' : '')+
      (live && !offline && host.autostart==='off' && host.receiverMode!=='foreground' ? '<p class="ops-small ops-pending">未检测到开机/登录自启，重启后不会自动恢复；请在该工位运行“安装后台自启.cmd”。</p>' : '')+
      (live && !offline && !(host.protocol>=2) ? '<p class="ops-small ops-pending">请在工位升级接收器，撤销和清理请求将排队等待。</p>' : '')+
      (needsUpgrade(host) ? '<p class="ops-small ops-pending">请在此工位运行“升级接收程序.cmd”，启用运行预览、暂停和提前结束后即可提交。</p>' : '')+
      (host.note?'<p class="ops-small muted ops-cell-note">'+app.escape(host.note)+'</p>':'')+controls+'</article>';
  }

  const submissionOf = job => job.submission || job.batch;
  const canCancel = job => !['撤销中','已撤销','清理中','已清理'].includes(job.status);
  const canClean = job => job.status==='已撤销';
  const runActions = {
    pause:['暂停计算','求解器将在完成当前一组时间步后暂停并刷新预览。暂停期间仍占一个计算名额，可继续计算或提前结束。'],
    resume:['继续计算','从暂停时刻继续推进，目标时长保持不变。'],
    finish:['提前结束并保留结果','保存当前时刻的 BIN 和计算结果，停止本次求解。工位确认结束后自动归档，后处理仍由你决定。']
  };

  function commandTargets(jobs, command) {
    if (Object.hasOwn(runActions,command)) return jobs.filter(j=>j.pausable &&
      (command==='pause' ? j.status==='计算中' : j.status==='已暂停' && (command!=='finish' || j.canFinish)));
    if (command==='cancel') return jobs.filter(canCancel);
    if (command!=='clean') return [];
    if (jobs.some(job=>!canClean(job) && job.status!=='已清理')) return [];
    return jobs.filter(canClean);
  }

  function commandButton(app,state,jobs,scope) {
    const command = jobs.some(canCancel) ? 'cancel' : 'clean';
    const targets = commandTargets(jobs,command);
    if (!targets.length) return '';
    const label = scope==='submission'
      ? (command==='cancel'?'整批撤销':'整批清理')+'（'+targets.length+' 点）'
      : command==='cancel'?'撤销此点':'清理文件';
    return '<button type="button" class="btn ops-command" data-command="'+command+'" data-scope="'+scope+
      '" data-job-id="'+app.escape(targets[0].id)+'"'+(state.disconnected || state.commandBusy?' disabled':'')+'>'+label+'</button>';
  }

  const runPageSize = 10;
  const activeRunStatuses = new Set([
    '待投递','投递中','待算池','编译中','计算中','暂停中','已暂停','恢复中','提前结束中','中断恢复',
    '待算','分支排队中','分支识别中',
  ]);
  const running = job => activeRunStatuses.has(job.status);
  const runFilters = {
    running:'正在计算',
    station:'工位任务',
    era:'本机任务',
    all:'所有任务',
    clean:'已清理记录',
  };
  function runView(state) {
    const view = state.runView ??= {filter:'running', pages:{}, folds:new Map(), positions:new Map()};
    if (!Object.hasOwn(runFilters, view.filter)) view.filter = 'running';
    view.pages ??= {};
    return view;
  }

  function runGroups(state) {
    const groups = new Map();
    function add(job,kind,id) {
      const key = kind+':'+id;
      if (!groups.has(key)) groups.set(key,{key,kind,jobs:[],submitted:job.submitted || '',active:false});
      const group = groups.get(key);
      group.jobs.push(job);
      group.active ||= running(job);
    }
    for (const job of state.jobs) add(job,job.status==='已清理'?'clean':'station',submissionOf(job) || job.id);
    // Legacy ERA entries have submission=0. They are unrelated individual runs.
    for (const job of state.era ?? []) add(job,'era',job.submission || job.id);
    return [...groups.values()].sort((a,b)=>Number(b.active)-Number(a.active) ||
      b.submitted.localeCompare(a.submitted));
  }

  function runTable(app,state,batches,group) {
    const {jobs,kind,key,active} = group;
    const action = kind!=='era' && jobs.length>1 ? commandButton(app,state,jobs,'submission') : '';
    const table = rows => kind==='era' ? window.PlatformEra.queueTable(app,rows) :
      '<div class="table-wrap"><table class="table ops-runs"><thead><tr><th>工况 / 任务</th>'+
      '<th>执行主机</th><th>状态</th><th>时刻 / 目标</th><th>任务详情</th><th>操作</th></tr></thead>'+
      '<tbody>'+rows.map(job=>jobRow(app,state,job,batches.get(job.batch))).join('')+'</tbody></table></div>';
    const rest=active ? jobs.filter(j=>!running(j)) : [];
    return (action ? '<div class="ops-batch-action">'+action+'</div>' : '')+
      table(rest.length ? jobs.filter(running) : jobs)+
      (rest.length ? '<details class="ops-run-rest"'+(runView(state).folds.get('rest:'+key)?' open':'')+'>'+
        '<summary><span>同批其他任务</span> · '+rest.length+'</summary>'+table(rest)+'</details>' : '');
  }

  function buildPageNumbers(cur, total) {
    if (total <= 7) return Array.from({length:total}, (_,i)=>i+1);
    const set = new Set([1, total, cur, Math.max(1, cur-1), Math.min(total, cur+1)]);
    const sorted = [...set].sort((a,b)=>a-b);
    const out = [];
    for (let i=0; i<sorted.length; i++) {
      if (i && sorted[i] - sorted[i-1] > 1) out.push('…');
      out.push(sorted[i]);
    }
    return out;
  }

  function liveJobs(app,state,batches,empty) {
    const view = runView(state);
    const groups = runGroups(state);
    const choices = {
      running: groups.filter(g=>g.kind!=='clean' && g.active),
      station: groups.filter(g=>g.kind==='station'),
      era: groups.filter(g=>g.kind==='era'),
      all: groups.filter(g=>g.kind!=='clean'),
      clean: groups.filter(g=>g.kind==='clean'),
    };
    const list = choices[view.filter];
    const isRunningTab = view.filter === 'running';
    const pageCount = isRunningTab ? 1 : Math.max(1, Math.ceil(list.length / runPageSize));
    const curPage = isRunningTab ? 1 : Math.min(pageCount, Math.max(1, Number(view.pages[view.filter]) || 1));
    if (!isRunningTab) view.pages[view.filter] = curPage;
    const start = isRunningTab ? 0 : (curPage - 1) * runPageSize;
    const page = isRunningTab ? list : list.slice(start, start + runPageSize);
    view.page = page;
    const filters = Object.entries(runFilters)
      .map(([key,title])=>'<button type="button" class="btn quiet" data-runs-filter="'+key+
        '" aria-pressed="'+(key===view.filter)+'"><span>'+title+'</span><b>'+choices[key].length+'</b></button>').join('');
    const sections = page.map((group,index)=>{
      const {key,kind,jobs,active,submitted}=group;
      const first=jobs[0];
      const counts=new Map();
      for(const job of jobs) counts.set(job.status,(counts.get(job.status)||0)+1);
      const badges=[...counts].map(([label,count])=>'<span class="ops-run-count"><span>'+app.escape(label)+
        '</span> <b>'+count+'</b></span>').join('');
      const source=kind==='era'?'本机 MATLAB 队列':(hostFor(state,first.host)?.name || first.host);
      const names=[...new Set(jobs.map(job=>displayName(job.name)))];
      // Collapsed by default; strictly preserve user's manual expand/collapse state across switches & polls.
      const open = view.folds.get(key) === true;
      return '<details class="ops-group'+(active?' is-running':'')+'" data-runs-group="'+index+'"'+(open?' open':'')+'>'+
        '<summary><span class="ops-run-title"><strong>'+app.escape(names[0])+'</strong>'+
        (names.length>1 ? '<b> +'+(names.length-1)+'</b>' : '')+'</span>'+
        '<span class="ops-run-meta"><span>'+app.escape(source)+'</span><time>'+app.escape(submitted)+'</time>'+
        '<span>'+jobs.length+' 项</span></span><span class="ops-run-badges">'+badges+'</span></summary>'+
        '<div class="ops-group-body">'+(open?runTable(app,state,batches,group):'')+'</div></details>';
    }).join('');
    const end = start + page.length;
    const rangeText = !list.length ? '' : isRunningTab
      ? '共 '+list.length+' 组进行中'
      : (start+1)+'–'+end+' / '+list.length;
    const pager = !isRunningTab && pageCount > 1
      ? '<nav class="ops-pager row between" aria-label="任务分页"><span class="muted">第 '+curPage+' / '+pageCount+' 页 · 共 '+list.length+' 组</span><div class="row">'+
        '<button type="button" class="btn" data-runs-page="1"'+(curPage===1?' disabled':'')+'>首页</button>'+
        '<button type="button" class="btn" data-runs-page="'+(curPage-1)+'"'+(curPage===1?' disabled':'')+'>上一页</button>'+
        buildPageNumbers(curPage, pageCount).map(item => item === '…'
          ? '<span class="muted ops-pager-gap">…</span>'
          : '<button type="button" class="btn quiet" data-runs-page="'+item+'" aria-pressed="'+(item===curPage)+'"'+(item===curPage?' aria-current="page"':'')+'>'+item+'</button>'
        ).join('')+
        '<button type="button" class="btn" data-runs-page="'+(curPage+1)+'"'+(curPage===pageCount?' disabled':'')+'>下一页</button>'+
        '<button type="button" class="btn" data-runs-page="'+pageCount+'"'+(curPage===pageCount?' disabled':'')+'>末页</button>'+
        '</div></nav>'
      : '';
    const emptyText = !groups.length ? empty
      : isRunningTab ? '<p class="empty muted">当前没有正在计算或排队的任务。</p>'
      : '<p class="empty muted">该分类下暂无任务记录。</p>';
    return '<div class="ops-run-nav"><div class="row">'+filters+'</div>'+
      (rangeText ? '<div class="row"><span class="muted ops-range">'+rangeText+'</span></div>' : '')+'</div>'+
      (sections || emptyText)+pager;
  }

  function bindRunGroups(app,state,root) {
    const view=runView(state);
    const panel=root.querySelector('.ops-run-panel');
    function navigate(pageNum,filter) {
      view.filter=filter;
      if (filter !== 'running' && Number.isFinite(pageNum)) view.pages[filter]=pageNum;
      const top=panel.getBoundingClientRect().top;
      app.render();
      if (top<0) root.querySelector('.ops-run-panel')?.scrollIntoView({block:'start'});
    }
    root.querySelectorAll('[data-runs-filter]').forEach(btn=>{
      btn.onclick=()=>navigate(view.pages[btn.dataset.runsFilter] || 1, btn.dataset.runsFilter);
    });
    root.querySelectorAll('[data-runs-page]').forEach(btn=>{
      btn.onclick=()=>navigate(Number(btn.dataset.runsPage),view.filter);
    });
    root.querySelectorAll('[data-runs-group]').forEach(details=>{
      const group=view.page[Number(details.dataset.runsGroup)];
      const body=details.querySelector('.ops-group-body');
      let lastOpen=details.open;
      function restoreScroll() {
        const rest=body.querySelector('.ops-run-rest');
        if (rest) rest.ontoggle=()=>{
          if (rest.isConnected) view.folds.set('rest:'+group.key,rest.open);
        };
        body.querySelectorAll('.table-wrap').forEach((box,i)=>{
          const key=(i?'rest:':'')+group.key;
          const pos=view.positions.get(key);
          if (pos) { box.scrollTop=pos.top; box.scrollLeft=pos.left; }
          box.onscroll=()=>{
            if (box.isConnected && details.open && (!i || rest.open))
              view.positions.set(key,{top:box.scrollTop,left:box.scrollLeft});
          };
        });
      }
      if (lastOpen) restoreScroll();
      details.ontoggle=()=>{
        if (!details.isConnected || lastOpen===details.open) return;
        lastOpen=details.open;
        view.folds.set(group.key,lastOpen);
        if (!lastOpen) return;
        if (!body.firstElementChild) {
          body.innerHTML=runTable(app,state,new Map(state.batches.map(b=>[b.id,b])),group);
          bindRunActions(app,state,body);
        }
        restoreScroll();
      };
    });
  }

  function commandSummary(app,state,targets) {
    const groups = new Map();
    for (const job of targets) {
      if (!groups.has(job.batch)) groups.set(job.batch,{job,speeds:[]});
      groups.get(job.batch).speeds.push(speedLabel(job));
    }
    return [...groups.values()].map(({job,speeds})=>{
      const host = hostFor(state,job.host);
      return '<li><strong>'+app.escape(displayName(job.name))+'</strong><p>'+app.escape(host?.name ?? job.host)+
        (hasSpeed(job)?' · Uᵣ = ':' · ')+app.escape(speeds.join('、'))+'</p></li>';
    }).join('');
  }

  function confirmCommand(app,button) {
    const state=init(app);
    const {jobId:id,command,scope}=button.dataset;
    const runAction=Object.hasOwn(runActions,command);
    const page=app.route;
    if (state.commandBusy || state.disconnected || document.querySelector('.ops-confirm[open]') ||
        (page!=='compute' && !(runAction && page==='archive')) || (runAction && scope!=='point')) return;
    const job=state.jobs.find(item=>item.id===id);
    if (!job || (runAction && hostFor(state,job.host)?.connection!=='online')) return;
    const selected = () => state.jobs.filter(item=>scope==='submission'
      ? submissionOf(item)===submissionOf(job) : item.id===id);
    const targets=commandTargets(selected(),command);
    if (!targets.length) return;
    const clean=command==='clean';
    const title=runAction ? runActions[command][0] : (clean?'清理':'撤销')+(scope==='point'?'此计算点':'本次提交')+' · '+targets.length+' 项计算任务';
    const notice = runAction ? runActions[command][1] : clean
      ? '将永久删除所列任务的远程工程、投递文件和本机仓库中的 disp.txt、cdcl.txt。操作记录保留。'
      : '工位将停止运行中的任务，移出排队任务。已完成结果一并作废，移出归置和仓库列表。文件保留至单独清理。';
    const dialog=document.createElement('dialog');
    dialog.className='ops-confirm';
    dialog.setAttribute('aria-labelledby','ops-confirm-title');
    dialog.innerHTML='<form class="stack"><h2 id="ops-confirm-title">'+title+'</h2>'+
      '<ul class="list ops-checklist">'+commandSummary(app,state,targets)+'</ul>'+
      '<p class="callout warning">'+notice+'</p>'+
      (command==='cancel'?'<label class="field">撤销原因<input name="reason" value="误提交" maxlength="120"></label>':'')+
      '<p role="alert" class="callout error" hidden></p><div class="row">'+
      '<button type="button" class="btn" data-back>返回</button>'+
      '<button type="submit" class="btn '+(runAction?'primary':'ops-destructive')+'" data-confirm-command>'+
        (runAction?'确认'+title:clean?'确认永久清理':'确认撤销')+'</button></div></form>';
    document.body.append(dialog);
    const form=dialog.querySelector('form');
    const error=dialog.querySelector('[role=alert]');
    const back=dialog.querySelector('[data-back]');
    const confirm=dialog.querySelector('[data-confirm-command]');
    const leave=()=>dialog.close();
    window.addEventListener('hashchange',leave);
    dialog.onclose=()=>{
      window.removeEventListener('hashchange',leave);
      dialog.remove();
    };
    dialog.oncancel=event=>{if(state.commandBusy)event.preventDefault();};
    back.onclick=()=>dialog.close();
    form.onsubmit=async event=>{
      event.preventDefault();
      if (state.commandBusy || app.route!==page) return;
      const latest=commandTargets(selected(),command);
      if (state.disconnected || latest.length!==targets.length || latest.some((j,i)=>j.id!==targets[i].id)) {
        error.textContent='任务状态已变化，请返回计算调度重新核对。';
        error.hidden=false;
        return;
      }
      const payload={id,scope};
      if (clean || command==='finish') payload.confirm=true;
      if (command==='cancel') payload.reason=form.elements.reason.value.trim() || '误提交';
      state.commandBusy=true;
      back.disabled=confirm.disabled=true;
      error.hidden=true;
      try {
        const response=await fetch('/api/'+command,{
          method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
          body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)
        });
        const outcome=await response.json();
        if (!response.ok || !outcome.ok) {
          error.textContent=outcome.error || '操作未受理，请核对工位与任务状态。';
          error.hidden=false;
        } else dialog.close();
      } catch {
        error.textContent='未收到回执，请返回计算调度核对最新状态。';
        error.hidden=false;
      } finally {
        state.commandBusy=false;
        back.disabled=confirm.disabled=false;
        await refresh(app,true);
        if (app.route==='compute') app.render();
      }
    };
    dialog.showModal();
    back.focus();
  }

  async function retrySave(app,id,host,merge=false) {
    const state=init(app);
    if (state.retryBusy) return;
    state.retryBusy=true;
    try {
      const response=await fetch(merge?'/api/continuation-merge':'/api/retry',{method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
        body:JSON.stringify(id?{id}:{host}),signal:AbortSignal.timeout(15000)});
      const body=await response.json();
      if(!response.ok || !body.ok) throw new Error(body.error||'未收到重试回执');
      await refresh(app,true);
    } catch(error) { window.alert(error.message||'请核对工位回报'); }
    finally {state.retryBusy=false;}
  }
  function editUnavailable(app,id) {
    const state=init(app);
    const {job,batch}=lookup(app,id) ?? {};
    if (!live || state.disconnected || !job?.canMarkUnavailable || document.querySelector('.ops-confirm[open]')) return;
    const editing=job.unavailable===true;
    const title=editing?'编辑无法计算标记':'标记为无法计算';
    const dialog=document.createElement('dialog');
    dialog.className='ops-confirm';
    dialog.setAttribute('aria-labelledby','unavailable-title');
    dialog.innerHTML='<form class="stack"><h2 id="unavailable-title">'+title+'</h2>'+
      '<p><strong>'+app.escape(displayName(job.name))+'</strong><br>'+app.escape(jobLabel(job)+' · '+
        (job.historical?'历史导入':'计算')+' · '+runSettings(batch))+'</p>'+
      '<label class="field"><span>原因（选填）</span><input name="reason" maxlength="120" placeholder="例如持续发散或超出当前模型适用范围"></label>'+
      '<p class="muted">标记后，这份记录会在归置中显示为红色，已有工程和时程保留。</p>'+
      '<p role="alert" class="callout error" hidden></p><div class="row">'+
      '<button type="button" class="btn" data-back>返回</button>'+
      (editing?'<button type="button" class="btn" data-unmark>撤销标记</button>':'')+
      '<button type="submit" class="btn '+(editing?'primary':'ops-destructive')+'">'+(editing?'保存原因':'确认标红')+'</button>'+
      '</div></form>';
    document.body.append(dialog);
    const form=dialog.querySelector('form');
    const error=dialog.querySelector('[role=alert]');
    const buttons=[...form.querySelectorAll('button')];
    form.elements.reason.value=job.unavailableReason ?? '';
    let busy=false;
    const close=()=>dialog.close();
    window.addEventListener('hashchange',close);
    dialog.onclose=()=>{
      window.removeEventListener('hashchange',close);
      dialog.remove();
    };
    dialog.oncancel=event=>{ if (busy) event.preventDefault(); };
    form.querySelector('[data-back]').onclick=close;
    async function save(reason) {
      if (busy) return;
      busy=true;
      buttons.forEach(button=>button.disabled=true);
      error.hidden=true;
      try {
        const response=await fetch('/api/mark-unavailable',{
          method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
          body:JSON.stringify({id,reason}),signal:AbortSignal.timeout(15000)
        });
        const outcome=await response.json();
        if (!response.ok || !outcome.ok) throw new Error(outcome.error || '标记保存失败');
        close();
        if (reason===null && job.status==='计算异常' && app.route==='archive') app.navigate('compute');
        await refresh(app,true);
      } catch (failure) {
        error.textContent=failure.message || '未收到保存回执，请核对该记录。';
        error.hidden=false;
      } finally {
        busy=false;
        buttons.forEach(button=>button.disabled=false);
      }
    }
    form.onsubmit=event=>{
      event.preventDefault();
      save(form.elements.reason.value.trim());
    };
    const undo=form.querySelector('[data-unmark]');
    if (undo) undo.onclick=()=>save(null);
    dialog.showModal();
    form.elements.reason.focus();
  }

  function confirmArchiveDelete(app,id) {
    const state=init(app);
    const job=lookup(app,id)?.job;
    if (!live || state.disconnected || !job?.canDeleteArchive || document.querySelector('.ops-confirm[open]')) return;
    const dialog=document.createElement('dialog');
    dialog.className='ops-confirm';
    dialog.setAttribute('aria-labelledby','archive-delete-title');
    dialog.innerHTML='<form class="stack"><h2 id="archive-delete-title">删除归置记录</h2>'+
      '<p><strong>'+app.escape(displayName(job.name))+'</strong> · '+app.escape(jobLabel(job))+'</p>'+
      '<p class="muted">将从平台归置和仓库目录移除这份记录。工位原始工程保留。</p>'+
      '<p role="alert" class="callout error" hidden></p><div class="row">'+
      '<button type="button" class="btn" data-back>返回</button>'+
      '<button type="submit" class="btn ops-destructive">确认删除</button></div></form>';
    document.body.append(dialog);
    const form=dialog.querySelector('form');
    const back=form.querySelector('[data-back]');
    const submit=form.querySelector('[type=submit]');
    const error=form.querySelector('[role=alert]');
    back.onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    dialog.oncancel=event=>{if(submit.disabled)event.preventDefault();};
    form.onsubmit=async event=>{
      event.preventDefault();
      if (submit.disabled) return;
      back.disabled=submit.disabled=true;
      error.hidden=true;
      try {
        const response=await fetch('/api/archive-delete',{
          method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
          body:JSON.stringify({id}),signal:AbortSignal.timeout(15000)
        });
        const outcome=await response.json();
        if (!response.ok || !outcome.ok) throw new Error(outcome.error || '归置记录删除失败');
        dialog.close();
        app.navigate('archive');
        await refresh(app,true);
      } catch (failure) {
        error.textContent=failure.message || '未收到回执，请核对归置记录。';
        error.hidden=false;
      } finally {
        back.disabled=submit.disabled=false;
      }
    };
    dialog.showModal();
    back.focus();
  }

  const storagePageSize=60;
  const storageRankPageSize=10;
  const storageThresholdKey='research.storage.thresholds.v1';
  const defaultStorageThresholds={warnFreeGb:80,critFreeGb:30,warnPct:80,critPct:90};
  const numericLabels=new Intl.Collator('zh-CN',{numeric:true});
  function formatBytes(bytes) {
    const n=Number(bytes);
    if (!Number.isFinite(n) || n<=0) return '0 B';
    const units=['B','KiB','MiB','GiB','TiB'];
    let value=n, idx=0;
    while (value>=1024 && idx<units.length-1) { value/=1024; idx++; }
    return (idx===0 ? String(Math.round(value)) : value>=100 ? value.toFixed(1) : value>=10 ? value.toFixed(1) : value.toFixed(2))+' '+units[idx];
  }
  function clampThreshold(value, fallback, min, max) {
    const n=Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n*10)/10));
  }
  function loadStorageThresholds() {
    try {
      const raw=window.localStorage?.getItem(storageThresholdKey);
      if (!raw) return {...defaultStorageThresholds};
      const parsed=JSON.parse(raw);
      return {
        warnFreeGb: clampThreshold(parsed.warnFreeGb, defaultStorageThresholds.warnFreeGb, 1, 10000),
        critFreeGb: clampThreshold(parsed.critFreeGb, defaultStorageThresholds.critFreeGb, 0, 10000),
        warnPct: clampThreshold(parsed.warnPct, defaultStorageThresholds.warnPct, 10, 99),
        critPct: clampThreshold(parsed.critPct, defaultStorageThresholds.critPct, 10, 100),
      };
    } catch {
      return {...defaultStorageThresholds};
    }
  }
  function saveStorageThresholds(value) {
    try { window.localStorage?.setItem(storageThresholdKey, JSON.stringify(value)); } catch {}
  }
  function storageMonitorState(app) {
    if (!app.state.storageMonitor) {
      app.state.storageMonitor = {
        data: null, loading: false, error: '', pollTimer: null, lastFetched: 0,
        thresholds: loadStorageThresholds(), settingsOpen: false,
        hostFilter: 'all', sortBy: 'total', page: 1,
      };
    }
    return app.state.storageMonitor;
  }
  function evaluateDiskAlert(disk, thresholds) {
    if (disk.total == null || disk.free == null) {
      return {level: 'muted', label: disk.online ? '等待读取' : '离线无缓存', reasons: []};
    }
    const freeGb = disk.free / (1024 ** 3);
    const pct = Number(disk.usedPct ?? (disk.total ? disk.used / disk.total * 100 : 0));
    const critReasons = [];
    if (freeGb <= thresholds.critFreeGb) critReasons.push('剩余 '+freeGb.toFixed(1)+' GiB ≤ 告急线 '+thresholds.critFreeGb+' GiB');
    if (pct >= thresholds.critPct) critReasons.push('占用 '+pct.toFixed(1)+'% ≥ 告急线 '+thresholds.critPct+'%');
    if (critReasons.length) return {level: 'danger', label: '空间告急', reasons: critReasons};
    const warnReasons = [];
    if (freeGb <= thresholds.warnFreeGb) warnReasons.push('剩余 '+freeGb.toFixed(1)+' GiB ≤ 预警线 '+thresholds.warnFreeGb+' GiB');
    if (pct >= thresholds.warnPct) warnReasons.push('占用 '+pct.toFixed(1)+'% ≥ 预警线 '+thresholds.warnPct+'%');
    if (warnReasons.length) return {level: 'warning', label: '空间预警', reasons: warnReasons};
    return {level: 'ok', label: '空间充足', reasons: []};
  }
  function fetchStorageStats(app, force=false) {
    if (!live || typeof fetch !== 'function') return;
    const state = init(app);
    const mon = storageMonitorState(app);
    if (mon.pollTimer) { clearTimeout(mon.pollTimer); mon.pollTimer = null; }
    if (mon.loading && !force) return;
    mon.loading = true;
    mon.error = '';
    if (force && app.route === 'storage') app.render();
    const usePost = force && Boolean(state.token);
    const req = usePost
      ? fetch('/api/storage-stats', {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'X-Platform-Token': state.token},
          body: JSON.stringify({force: true}),
        })
      : fetch('/api/storage-stats', {cache: 'no-store'});
    req.then(r => { if (!r.ok) throw Error('HTTP '+r.status); return r.json(); })
      .then(data => {
        mon.data = data;
        mon.lastFetched = Date.now();
        mon.error = '';
        mon.loading = false;
        if (app.route === 'storage') app.render();
        if (data.scanning && app.route === 'storage') {
          mon.pollTimer = setTimeout(() => {
            mon.pollTimer = null;
            if (app.route === 'storage') fetchStorageStats(app, false);
          }, 1500);
        }
      })
      .catch(() => {
        mon.loading = false;
        mon.error = '读取磁盘空间统计失败，请确认本机服务运行正常。';
        if (app.route === 'storage') app.render();
      });
  }
  function storageMonitorSection(app, state) {
    if (!live) return '';
    const mon = storageMonitorState(app);
    const data = mon.data;
    const t = mon.thresholds;
    const scanning = Boolean(data?.scanning);
    const statusText = mon.loading && !data ? '正在获取磁盘空间与占用统计…'
      : scanning ? '正在统计各工况占用（'+(data.scanned ?? 0)+' / '+(data.totalScan || '?')+'）…'
      : data?.updatedAt ? '上次统计 '+data.updatedAt : '就绪';
    const settingsPanel = mon.settingsOpen ?
      '<div class="ops-disk-settings"><div class="ops-disk-settings-grid">'+
      '<label class="field"><span>预警剩余低于（GiB）</span><input type="number" min="1" max="10000" step="5" data-storage-threshold="warnFreeGb" value="'+t.warnFreeGb+'"></label>'+
      '<label class="field"><span>告急剩余低于（GiB）</span><input type="number" min="0" max="10000" step="5" data-storage-threshold="critFreeGb" value="'+t.critFreeGb+'"></label>'+
      '<label class="field"><span>预警占用高于（%）</span><input type="number" min="10" max="99" step="1" data-storage-threshold="warnPct" value="'+t.warnPct+'"></label>'+
      '<label class="field"><span>告急占用高于（%）</span><input type="number" min="10" max="100" step="1" data-storage-threshold="critPct" value="'+t.critPct+'"></label>'+
      '</div><div class="row between ops-small muted"><span>任一条件达到即触发对应级别预警，设置自动保存在当前浏览器。</span>'+
      '<button type="button" class="btn" data-storage-threshold-reset>恢复默认</button></div></div>' : '';

    let alertsHtml = '';
    let cardsHtml = '';
    if (mon.error) {
      alertsHtml = '<p class="callout warning">'+app.escape(mon.error)+'</p>';
    }
    if (data && Array.isArray(data.disks)) {
      const triggered = [];
      cardsHtml = '<div class="ops-disk-grid">'+data.disks.map(disk => {
        const verdict = evaluateDiskAlert(disk, t);
        if (verdict.level === 'danger' || verdict.level === 'warning') {
          triggered.push({disk, verdict});
        }
        const pct = disk.usedPct != null ? Math.min(100, Math.max(0, Number(disk.usedPct))) : 0;
        const badgeClass = verdict.level === 'danger' ? 'danger' : verdict.level === 'warning' ? 'warning' : verdict.level === 'ok' ? 'success' : '';
        const bd = disk.kind === 'local'
          ? '本机仓库 '+formatBytes(disk.breakdown?.warehouseBytes ?? disk.managedBytes)+
            ' · 后处理 '+formatBytes(disk.breakdown?.postBytes ?? 0)+
            ' · 平台数据 '+formatBytes(disk.breakdown?.dataBytes ?? 0)
          : '平台受管工程 '+formatBytes(disk.managedBytes)+'（BIN '+formatBytes(disk.managedBinBytes)+
            ' · PLT '+formatBytes(disk.managedPltBytes)+' · '+(disk.managedCount ?? 0)+' 项）';
        return '<article class="ops-disk-card is-'+verdict.level+'">'+
          '<div class="row between"><strong>'+app.escape(disk.name)+'</strong>'+
          '<div class="row">'+tag(app, verdict.label, badgeClass)+(disk.stale ? tag(app, '离线缓存', 'warning') : '')+'</div></div>'+
          '<div class="ops-disk-bar" aria-hidden="true"><span class="ops-disk-fill is-'+verdict.level+'" style="width:'+pct+'%"></span></div>'+
          (disk.total != null
            ? '<div class="ops-disk-nums"><strong>剩余 '+formatBytes(disk.free)+'</strong>'+
              '<span class="muted">已用 '+formatBytes(disk.used)+' / '+formatBytes(disk.total)+'（'+pct.toFixed(1)+'%）</span></div>'
            : '<div class="ops-disk-nums"><span class="muted">暂无容量数据</span></div>')+
          '<p class="muted ops-small ops-disk-meta" data-i18n-keep>'+app.escape(disk.location || '')+'</p>'+
          '<p class="muted ops-small">'+app.escape(bd)+'</p>'+
          (verdict.reasons.length ? '<p class="ops-small ops-disk-reason is-'+verdict.level+'">'+app.escape(verdict.reasons.join('；'))+'</p>' : '')+
          '</article>';
      }).join('')+'</div>';
      if (triggered.length) {
        const hasDanger = triggered.some(x => x.verdict.level === 'danger');
        alertsHtml += '<div class="callout '+(hasDanger ? 'danger' : 'warning')+'" role="alert"><strong>'+
          (hasDanger ? '磁盘空间告急：' : '磁盘空间预警：')+'</strong>'+
          triggered.map(x => app.escape(x.disk.name)+'（'+app.escape(x.verdict.reasons.join('，'))+'）').join('；')+
          '</div>';
      }
    } else if (!mon.error) {
      cardsHtml = '<p class="muted ops-small">正在读取本机与工位磁盘空间…</p>';
    }

    const diskPanel = '<section class="panel ops-disk-panel"><div class="panel-head ops-head"><div><h2>磁盘空间与预警</h2>'+
      '<p class="muted ops-small">'+app.escape(statusText)+'</p></div><div class="row">'+
      '<button type="button" class="btn" data-storage-settings-toggle aria-pressed="'+mon.settingsOpen+'">预警设置</button>'+
      '<button type="button" class="btn" data-storage-refresh'+(scanning ? ' disabled' : '')+'>'+(scanning ? '扫描中…' : '刷新统计')+'</button>'+
      '</div></div>'+settingsPanel+alertsHtml+cardsHtml+'</section>';

    // Ranking panel
    let rankPanel = '';
    if (data) {
      const allCases = data.cases || [];
      const hostChoices = [
        {id: 'all', label: '全部位置', count: allCases.length},
        ...(data.disks || []).map(d => ({
          id: d.id, label: d.name,
          count: allCases.filter(c => c.host === d.id).length,
        })),
      ];
      const filtered = mon.hostFilter === 'all' ? allCases.slice() : allCases.filter(c => c.host === mon.hostFilter);
      const sortFns = {
        total: (a, b) => b.totalBytes - a.totalBytes || b.binBytes - a.binBytes,
        bin: (a, b) => b.binBytes - a.binBytes || b.totalBytes - a.totalBytes,
        plt: (a, b) => b.pltBytes - a.pltBytes || b.totalBytes - a.totalBytes,
        files: (a, b) => b.fileCount - a.fileCount || b.totalBytes - a.totalBytes,
      };
      filtered.sort(sortFns[mon.sortBy] || sortFns.total);
      const sumTotal = filtered.reduce((s, c) => s + c.totalBytes, 0);
      const sumBin = filtered.reduce((s, c) => s + c.binBytes, 0);
      const sumPlt = filtered.reduce((s, c) => s + c.pltBytes, 0);
      const maxBytes = filtered.length ? Math.max(1, filtered[0].totalBytes) : 1;
      const totalPages = Math.max(1, Math.ceil(filtered.length / storageRankPageSize));
      const page = Math.min(totalPages, Math.max(1, mon.page || 1));
      mon.page = page;
      const slice = filtered.slice((page - 1) * storageRankPageSize, page * storageRankPageSize);

      const filterBtns = hostChoices.map(opt =>
        '<button type="button" class="btn" data-storage-host="'+app.escape(opt.id)+'" aria-pressed="'+(mon.hostFilter===opt.id)+'">'+
        app.escape(opt.label)+'（'+opt.count+'）</button>'
      ).join('');
      const sortSelect = '<label class="ops-rank-sort"><span class="muted ops-small">排序</span><select data-storage-sort>'+
        [['total','按总占用降序'],['bin','按 BIN 占用降序'],['plt','按 PLT 占用降序'],['files','按文件数降序']]
          .map(([k, lbl]) => '<option value="'+k+'"'+(mon.sortBy===k?' selected':'')+'>'+lbl+'</option>').join('')+
        '</select></label>';

      const rowsHtml = slice.map((c, idx) => {
        const rank = (page - 1) * storageRankPageSize + idx + 1;
        const barPct = Math.max(2, Math.round(c.totalBytes / maxBytes * 100));
        const href = c.kind === 'era'
          ? '#archive?era='+encodeURIComponent(c.id)
          : '#'+jobHref('archive', {name: c.name, event: c.event, id: c.id, speed: c.speed || null});
        const subParts = [
          c.speed ? (c.kind === 'era' ? c.speed : 'Uᵣ = '+c.speed) : (c.stages ? c.stages+' 段连续' : ''),
          c.execution ? '第 '+c.execution+' 次' : '',
          c.fileCount ? c.fileCount+' 文件' : '',
        ].filter(Boolean).join(' · ');
        const statusCls = c.status === '计算中' ? 'info' : c.status === '计算异常' ? 'danger' : '';
        return '<tr><td class="mono muted">'+rank+'</td>'+
          '<td class="ops-object"><a href="'+href+'"><strong>'+app.escape(displayName(c.name))+'</strong></a>'+
          (subParts ? '<small class="muted ops-cell-note">'+app.escape(subParts)+'</small>' : '')+'</td>'+
          '<td>'+app.escape(c.hostName)+' '+tag(app, c.status, statusCls)+'</td>'+
          '<td class="mono ops-rank-size"><strong>'+formatBytes(c.totalBytes)+'</strong>'+
          '<span class="ops-mini-bar" aria-hidden="true"><i style="width:'+barPct+'%"></i></span></td>'+
          '<td class="mono">'+formatBytes(c.binBytes)+(c.binCount ? '<small class="muted ops-cell-note">'+c.binCount+' 个</small>' : '')+'</td>'+
          '<td class="mono">'+formatBytes(c.pltBytes)+(c.pltCount ? '<small class="muted ops-cell-note">'+c.pltCount+' 个</small>' : '')+'</td>'+
          '<td class="mono">'+formatBytes(c.otherBytes)+'</td></tr>';
      }).join('');

      let pagerHtml = '';
      if (totalPages > 1) {
        const nums = buildPageNumbers(page, totalPages).map(item =>
          item === '…'
            ? '<span class="muted ops-pager-gap">…</span>'
            : '<button type="button" class="btn" data-storage-page="'+item+'" aria-pressed="'+(item===page)+'">'+item+'</button>'
        ).join('');
        pagerHtml = '<div class="row between ops-pager"><span class="muted">第 '+page+' / '+totalPages+' 页 · 共 '+filtered.length+' 项</span>'+
          '<div class="row"><button type="button" class="btn" data-storage-page="1"'+(page===1?' disabled':'')+'>首页</button>'+
          '<button type="button" class="btn" data-storage-page="'+(page-1)+'"'+(page===1?' disabled':'')+'>上一页</button>'+nums+
          '<button type="button" class="btn" data-storage-page="'+(page+1)+'"'+(page===totalPages?' disabled':'')+'>下一页</button>'+
          '<button type="button" class="btn" data-storage-page="'+totalPages+'"'+(page===totalPages?' disabled':'')+'>末页</button></div></div>';
      }

      rankPanel = '<section class="panel ops-rank-panel"><div class="panel-head ops-head"><div><h2>各工况磁盘占用排行</h2>'+
        '<p class="muted ops-small">当前筛选 '+filtered.length+' 项 · 合计 '+formatBytes(sumTotal)+
        '（BIN '+formatBytes(sumBin)+' · PLT '+formatBytes(sumPlt)+'）</p></div>'+sortSelect+'</div>'+
        '<div class="row ops-run-filters" role="group" aria-label="按位置筛选占用排行">'+filterBtns+'</div>'+
        (slice.length
          ? '<div class="table-wrap"><table class="table ops-rank-table"><thead><tr><th>#</th><th>工况 / 记录</th><th>位置与状态</th><th>总占用</th><th>BIN 占用</th><th>PLT 占用</th><th>其他文件</th></tr></thead><tbody>'+rowsHtml+'</tbody></table></div>'+pagerHtml
          : '<p class="empty muted">'+(scanning ? '正在统计中，请稍候…' : '当前位置暂无已统计的工况目录。')+'</p>')+
        '</section>';
    }
    return diskPanel + rankPanel;
  }
  function bindStorageMonitor(app, state, root) {
    if (!live) return;
    const mon = storageMonitorState(app);
    const hasPanel = Boolean(root.querySelector('.ops-disk-panel'));
    if (!hasPanel) {
      if (mon.pollTimer) { clearTimeout(mon.pollTimer); mon.pollTimer = null; }
      return;
    }
    if (!mon.data && !mon.loading) {
      fetchStorageStats(app, false);
    } else if (Date.now() - mon.lastFetched > 45000 && !mon.loading) {
      fetchStorageStats(app, false);
    } else if (mon.data?.scanning && !mon.pollTimer) {
      mon.pollTimer = setTimeout(() => {
        mon.pollTimer = null;
        if (app.route === 'storage') fetchStorageStats(app, false);
      }, 1500);
    }
    const refreshBtn = root.querySelector('[data-storage-refresh]');
    if (refreshBtn) refreshBtn.onclick = () => fetchStorageStats(app, true);
    const toggleBtn = root.querySelector('[data-storage-settings-toggle]');
    if (toggleBtn) toggleBtn.onclick = () => { mon.settingsOpen = !mon.settingsOpen; app.render(); };
    root.querySelectorAll('[data-storage-threshold]').forEach(input => {
      input.onchange = () => {
        const key = input.dataset.storageThreshold;
        const isPct = key.endsWith('Pct');
        mon.thresholds[key] = clampThreshold(input.value, defaultStorageThresholds[key], isPct ? 10 : 0, isPct ? 100 : 10000);
        saveStorageThresholds(mon.thresholds);
        app.render();
      };
    });
    const resetBtn = root.querySelector('[data-storage-threshold-reset]');
    if (resetBtn) resetBtn.onclick = () => {
      mon.thresholds = {...defaultStorageThresholds};
      saveStorageThresholds(mon.thresholds);
      app.render();
    };
    root.querySelectorAll('[data-storage-host]').forEach(btn => {
      btn.onclick = () => { mon.hostFilter = btn.dataset.storageHost; mon.page = 1; app.render(); };
    });
    const sortSel = root.querySelector('[data-storage-sort]');
    if (sortSel) sortSel.onchange = () => { mon.sortBy = sortSel.value; mon.page = 1; app.render(); };
    root.querySelectorAll('[data-storage-page]').forEach(btn => {
      btn.onclick = () => { mon.page = Number(btn.dataset.storagePage) || 1; app.render(); };
    });
  }
  function storageRoute(path,extra={}) {
    const params=new URLSearchParams();
    if (path.length) params.set('path',JSON.stringify(path));
    for (const [key,value] of Object.entries(extra)) params.set(key,value);
    return 'storage'+(params.size?'?'+params.toString().replaceAll('&','&amp;'):'');
  }
  function storagePath(app) {
    try {
      const value=JSON.parse(app.params?.get('path') || '[]');
      return Array.isArray(value) && value.length<=7 && value.every(part=>typeof part==='string') ? value : [];
    } catch {
      return [];
    }
  }
  function storageSummary(records) {
    let synced=0,pending=0,resultsOnly=0;
    for(const {job} of records) {
      if (job.resultsOnly) resultsOnly++;
      else if (job.sync==='已同步') synced++;
      else pending++;
    }
    return [synced+' 个已同步',pending?pending+' 个待同步':'',resultsOnly?resultsOnly+' 个仅含后处理结果':'']
      .filter(Boolean).join(' · ');
  }
  function storageChildren(records,level) {
    const children=new Map();
    for (const record of records) {
      const label=record.path[level];
      if (label===undefined) continue;
      if (!children.has(label)) children.set(label,[]);
      children.get(label).push(record);
    }
    const modes=[evolutions?.rest,evolutions?.frozen,evolutions?.up,evolutions?.down];
    return [...children].sort(([a],[b])=>level===1 && modes.includes(a) && modes.includes(b)
      ? modes.indexOf(a)-modes.indexOf(b):numericLabels.compare(a,b));
  }
  function storageFolders(app,path,children) {
    return '<ul class="ops-storage-folders">'+children.map(([label,items])=>
      '<li><a href="#'+storageRoute([...path,label])+'"><strong>'+app.escape(label)+'</strong>'+
      '<small>'+items.length+' 份记录 · '+storageSummary(items)+'</small></a></li>').join('')+'</ul>';
  }
  function storageDetail(app,state,{job,batch}) {
    const host=hostFor(state,job.host);
    const ready=!job.resultsOnly && job.sync==='已同步';
    const paths='<dl class="ops-paths">'+
      (batch.programRef?'<dt>工作台接口</dt><dd>'+app.escape(batch.programName)+' · 提交版本 '+app.escape(String(batch.programRef.version))+
        (job.outcome?'<br>'+app.escape(job.outcome):'')+'</dd>':'')+
      (job.resultsOnly ? '' : '<dt>本机核心数据</dt><dd>'+
        (ready && job.localPath ? '<code>'+app.escape(job.localPath)+'</code><br>'+app.escape((job.coreFiles || ['disp.txt','cdcl.txt']).join(' · ')) : '等待同步')+'</dd>')+
      (job.sourceFiles ? '<dt>导入文件</dt><dd>'+job.sourceFiles.map(f=>'<code>'+app.escape(f)+'</code>').join('<br>')+'</dd>' : '')+
      (job.sourceMachine ? '<dt>原计算设备</dt><dd>'+app.escape(job.sourceMachine)+'</dd>' : '')+
      (job.resultPath ? '<dt>后处理结果</dt><dd><code>'+app.escape(job.resultPath)+'</code></dd>' : '')+
      '<dt>'+(job.imported?'来源工程或输出目录':job.historical?'工位原始位置':'工位完整工程')+'</dt><dd><code>'+
      app.escape(job.remotePath || (job.historical?'未记录':'等待工位归档'))+'</code></dd></dl>';
    return '<section class="panel ops-stored"><div class="row between"><h2>'+
      app.escape(displayName(job.name))+'</h2>'+(job.resultsOnly?link(jobHref('archive',job),'查看结果'):ready?link(jobHref('archive',job),'预览时程'):'')+
      '</div><div class="row"><strong class="mono">'+app.escape(jobLabel(job))+'</strong>'+
      tag(app,host?.name ?? job.host)+(job.historical?tag(app,'历史导入'):'')+
      (job.resultsOnly?tag(app,'仅有后处理结果'):tag(app,ready?'已同步':'待同步',ready?'success':'warning'))+
      (job.unavailable?tag(app,'无法计算','danger'):'')+
      (job.postState?tag(app,job.postState,'warning'):'')+
      '</div><p class="muted ops-small">'+app.escape(runSettings(batch))+'</p>'+
      (job.syncNote?'<p class="muted ops-small">'+app.escape(job.syncNote)+'</p>':'')+paths+'</section>';
  }
  function storage(app) {
    const state=init(app);
    const batches=new Map(state.batches.map(batch=>[batch.id,batch]));
    const all=visibleRecords(state,'storage').flatMap(job=>{
      const batch=batches.get(job.batch);
      return batch?[{job,batch,path:classificationPath(batch)}]:[];
    });
    let path=storagePath(app);
    const matches=(record,parts)=>parts.every((part,i)=>record.path[i]===part);
    // An old bookmark can reference a branch whose last execution was deleted.
    while(path.length && !all.some(record=>matches(record,path))) path=path.slice(0,-1);
    const records=all.filter(record=>matches(record,path));
    const selected=records.find(({job})=>job.id===app.params?.get('job'));
    const requestedPage=app.params?.get('page');
    const notice = state.disconnected ? '<p class="callout warning">本机服务连接中断，当前显示最近记录。</p>' : '';
    const crumbs=['目录',...path].map((label,i)=>{
      const last=i===path.length && !selected;
      const extra=selected && i===path.length && requestedPage?{page:requestedPage}:{};
      return '<li>'+(last?'<span aria-current="page">'+app.escape(label)+'</span>':
        '<a href="#'+storageRoute(path.slice(0,i),extra)+'">'+app.escape(label)+'</a>')+'</li>';
    }).join('');
    const base=heading('仓库','按归置分类查看计算记录、本机时程和工位工程。',
      '<div class="row">'+link('archive','归置分类')+'<button type="button" class="btn primary" data-archive-import>导入已完成工况</button></div>')+
      notice+'<nav class="ops-storage-crumbs" aria-label="仓库路径"><ol>'+crumbs+
      (selected?'<li aria-current="page">'+app.escape(jobLabel(selected.job))+'</li>':'')+'</ol></nav>';
    if (selected) return base+storageDetail(app,state,selected);
    const diskMonitor=path.length?'':storageMonitorSection(app,state);
    const eraStorage=path.length?'':window.PlatformEra?.listing(app,state.era)||'';
    if (!records.length) return base+diskMonitor+eraStorage+'<section class="panel"><p class="empty">'+
      (state.token?'暂无已完成的计算点。':'正在读取仓库…')+'</p></section>';
    const children=storageChildren(records,path.length);
    const title=path.at(-1) || '分类目录';
    const section='<section class="panel"><div class="panel-head ops-head"><h2>'+app.escape(title)+'</h2>'+
      '<p class="muted ops-small">'+records.length+' 份计算记录 · '+storageSummary(records)+'</p></div>';
    if (!path.length) {
      const directories=children.map(([label,items])=>
        '<section class="ops-storage-project"><div class="row between"><h3><a href="#'+storageRoute([label])+'">'+
        app.escape(label)+'</a></h3><small class="muted">'+items.length+' 份记录 · '+storageSummary(items)+'</small></div>'+
        storageFolders(app,[label],storageChildren(items,1))+'</section>').join('');
      return base+diskMonitor+eraStorage+section+directories+'</section>';
    }
    if (children.length) return base+section+storageFolders(app,path,children)+'</section>';
    records.sort((a,b)=>Number(a.job.speed)-Number(b.job.speed) ||
      Number(b.job.historical)-Number(a.job.historical) || (a.job.execution??0)-(b.job.execution??0) ||
      numericLabels.compare(a.job.id,b.job.id));
    const pageCount=Math.ceil(records.length/storagePageSize);
    const requested=Number(requestedPage ?? 1);
    const page=Number.isSafeInteger(requested)?Math.min(pageCount,Math.max(1,requested)):1;
    const rows=records.slice((page-1)*storagePageSize,page*storagePageSize).map(({job,batch})=>
      '<tr><td><strong>'+app.escape(jobLabel(job))+'</strong>'+(job.historical?'<small class="muted ops-cell-note">历史导入</small>':'')+'</td>'+
      '<td>'+app.escape(hostFor(state,job.host)?.name ?? job.host)+'</td><td>'+
      (job.resultsOnly?'仅有后处理结果':job.sync==='已同步'?'已同步':'待同步')+'</td><td>'+app.escape(runSettings(batch))+'</td>'+
      '<td>'+link(storageRoute(path,{job:job.id,...(page>1?{page}:{})}),'查看详情')+'</td></tr>').join('');
    const pager=pageCount>1?'<div class="row between ops-pagination"><span class="muted">第 '+page+' / '+pageCount+' 页</span><div class="row">'+
      (page>1?link(storageRoute(path,{page:page-1}),'上一页'):'')+
      (page<pageCount?link(storageRoute(path,{page:page+1}),'下一页'):'')+'</div></div>':'';
    return base+section+'<div class="table-wrap"><table class="table"><thead><tr><th>计算点</th><th>来源工位</th>'+
      '<th>状态</th><th>计算设置</th><th>操作</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+pager+'</section>';
  }

  const ALERT_FILTER = '__alerts__';
  const isAlertKind = kind => Boolean(kind) && /异常|失败|中断|受阻|未通过/.test(kind);

  function computeAlerts(state) {
    if (!live || !state.token || state.disconnected) return [];
    const items = [];
    for (const host of state.hosts) {
      if (host.connection === 'offline') items.push(host.name + ' 监测中断');
      else {
        if (host.saveIssue) items.push(host.name + ' 状态保存受阻');
        if (host.autostart === 'off' && host.receiverMode !== 'foreground') items.push(host.name + ' 未检测到开机/登录自启');
      }
    }
    const failedJobs = state.jobs.filter(job => (!job.unavailable && job.status === '计算异常') || job.status === '待核实' || /失败|未通过/.test(job.syncNote || '')).length;
    if (failedJobs) items.push(failedJobs + ' 项计算任务存在异常或待核实');
    const failedEra = (state.era || []).filter(job => job.status === '计算异常' || job.status === '分支识别异常').length;
    if (failedEra) items.push(failedEra + ' 项 ERA 任务异常');
    return items;
  }

  function compute(app) {
    const state = init(app);
    const batches = new Map(state.batches.map(batch=>[batch.id,batch]));
    const hosts = state.hosts.map(host=>hostPanel(app,state,host)).join('');
    const notice = state.disconnected
      ? '<p class="callout warning" role="alert">本机服务连接中断，当前显示上次收到的状态。</p>'
      : live && !state.token ? '<p class="callout">正在获取工位状态…</p>' : '';
    const alerts = computeAlerts(state);
    const alertBar = alerts.length
      ? '<div class="callout warning row between" role="alert"><span><strong>需关注异常：</strong>'+app.escape(alerts.join('；'))+'</span>'+
        '<button type="button" class="btn" data-open-alerts>查看断网与异常日志</button></div>' : '';
    const empty = live && !state.token ? '' : '<p class="empty muted">提交工况后，这里会显示各项任务的执行状态。</p>';
    const jobs = live ? liveJobs(app,state,batches,empty) : state.jobs.map(job=>jobRow(app,state,job,batches.get(job.batch))).join('');
    return heading('计算调度','查看两台主机资源、运行进度和待算任务。',link('submit','提交工况',true))+
      notice+alertBar+'<div class="grid cols-2 ops-hosts">'+hosts+'</div>'+
      '<section class="panel ops-run-panel"><div class="panel-head ops-head"><h2>运行任务与待算池</h2>'+link('logs','查看日志')+'</div>'+
      (live ? jobs : jobs ? '<div class="table-wrap"><table class="table"><thead><tr><th>工况 / 任务</th><th>执行主机</th><th>状态</th>'+
      '<th>操作</th></tr></thead><tbody>'+jobs+'</tbody></table></div>'
      : empty)+'</section>';
  }

  function jobRow(app,state,job,batch) {
    const host = hostFor(state,job.host);
    const monitoring = state.disconnected || host?.connection !== 'online';
    const statusClass = ['计算异常','待核实','撤销中','清理中'].includes(job.status) ? 'warning' : '';
    const paused = monitoring && ['计算中','编译中','投递中','待算池','暂停中','已暂停','恢复中','提前结束中','撤销中','清理中'].includes(job.status);
    const status = tag(app,job.status,statusClass)+(paused ? tag(app,'监测暂停','warning') : '')+
      (job.outcome?.includes('收敛待复核') && !job.unavailable ? tag(app,'收敛待复核','warning') : '')+
      (job.early && job.status==='待后处理' ? tag(app,'提前结束') : '')+
      (job.unavailable ? tag(app,'无法计算','danger') : '')+
      (job.resumed ? tag(app,'中断重新计算') : '');
    const object = '<td class="ops-object"><strong>'+app.escape(displayName(job.name))+'</strong><span class="muted ops-cell-note">'+
      app.escape(jobLabel(job)+(live?' · '+runSettings(batch):''))+
      (batch?.programRef?' · <span data-i18n-keep>'+app.escape(batch.programName+' v'+batch.programRef.version)+'</span>':'')+
      app.escape(poolLabel(job))+'</span></td>';
    const row = '<tr data-run-id="'+app.escape(job.id)+'">'+object+'<td>'+app.escape(host?.name ?? job.host)+'</td><td>'+status+'</td>';
    if (live) {
      const progress = job.progress == null ? '—' : String(Number(Number(job.progress).toPrecision(8)));
      const preview=(isArchiveVisible(job) ? link(jobHref('archive',job),job.previewAt || isArchivedJob(job)?'预览时程':'查看归置') : '')+
        (isArchivedJob(job) && !job.unavailable && !batch?.stages ? link(jobHref('post',job),'选择后处理') : '');
      const retry=job.retryLabel?'<button type="button" class="btn" data-retry-id="'+app.escape(job.id)+'" '+
        (monitoring?'disabled':'')+'>'+app.escape(job.retryLabel)+'</button>':'';
      const merge=job.canResumeMerge?'<button type="button" class="btn" data-merge-id="'+app.escape(job.id)+'" '+
        (monitoring?'disabled':'')+'>恢复文件归并</button>':'';
      const mark=job.status==='计算异常'  && job.canMarkUnavailable
        ? '<button type="button" class="btn" data-unavailable-id="'+app.escape(job.id)+'"'+
          (state.disconnected?' disabled':'')+'>'+(job.unavailable?'编辑无法计算标记':'标记为无法计算')+'</button>' : '';
      const actions=job.pausable && job.status==='计算中' ? ['pause'] :
        job.pausable && job.status==='已暂停' ? ['resume','finish'] : [];
      const controls=actions.map(command=>'<button type="button" class="btn" data-command="'+command+
        '" data-scope="point" data-job-id="'+app.escape(job.id)+'"'+
        (monitoring || state.commandBusy || (command==='finish' && !job.canFinish)?' disabled':'')+'>'+
        runActions[command][0]+'</button>').join('')+commandButton(app,state,[job],'point');
      return row+'<td class="mono">'+app.escape(progress)+' / '+app.escape(batch?.duration ?? '—')+'</td>'+
        '<td class="ops-detail">'+app.escape(job.detail)+(job.syncNote && job.syncNote!==job.detail?'<span class="ops-cell-note">'+app.escape(job.syncNote)+'</span>':'')+'<span class="ops-cell-note">'+app.escape(job.updated)+'</span></td>'+
        '<td class="ops-actions">'+preview+retry+merge+mark+controls+'</td></tr>';
    }
    let controls = '';
    if (job.status==='计算中') {
      controls = action('finish-'+job.id,'模拟完成',false,monitoring)+action('fail-'+job.id,'模拟报错',false,monitoring);
    }
    if (job.status==='计算异常') controls = link('logs','查看错误日志');
    if (job.status==='待后处理') {
      if(job.speed!==null) controls = link(jobHref('archive',job),'预览时程');
      controls += link(jobHref('post',job),'选择后处理');
    }
    return row+'<td><div class="row">'+controls+'</div></td></tr>';
  }
  function changeConnection(app, host, reboot) {
    const state = init(app);
    if (reboot) {
      host.connection='recovery';
      state.jobs.filter(job=>job.host===host.id&&job.status==='计算中').forEach(job=>{job.status='中断恢复';});
      addEvent(app,{kind:'主机异常',name:'主机',host:host.name,text:'模拟确认异常重启，原计算暂挂，等待核实 BIN 保存点。'});
    } else if (host.connection==='online') {
      host.lastReport=timeNow();
      host.connection='offline';
      addEvent(app,{kind:'监测中断',name:'主机',host:host.name,text:'连接失联，暂停更新。保留最后一次回报。'});
    } else {
      const interrupted = host.connection==='recovery';
      host.connection='online';
      host.lastReport=timeNow();
      state.jobs.filter(job=>job.host===host.id && job.status==='中断恢复').forEach(job=>{
        job.status='计算中';
        job.resumed=true;
        addEvent(app,{kind:'中断重新计算',name:job.name,host:host.name,speed:job.speed,text:'已核实示例 BIN 保存点，恢复原任务。'});
      });
      if (!interrupted) {
        addEvent(app,{kind:'监测恢复',name:'主机',host:host.name,text:'连接恢复，继续监测已有任务。'});
      }
      fillSlots(app,host);
    }
  }
  function finish(app, id) {
    const state = init(app);
    const job = state.jobs.find(item=>item.id===id);
    if (!job || job.status!=='计算中') return;
    const host = hostFor(state,job.host);
    if (host.connection!=='online') return;
    job.status='待后处理';
    app.state.review={id:job.id,batch:job.batch,name:job.name,event:job.event,speed:job.speed ?? undefined,status:'待后处理'};
    addEvent(app,{kind:'计算完成',name:job.name,host:host.name,speed:job.speed,event:job.event,jobId:job.id,text:'正常结束，待后处理。'});
    fillSlots(app,host);
  }
  function fail(app,id) {
    const state=init(app);
    const job=state.jobs.find(item=>item.id===id);
    if(!job || job.status!=='计算中')return;
    const host=hostFor(state,job.host);
    if(host.connection!=='online')return;
    job.status='计算异常';
    addEvent(app,{kind:'计算异常',name:job.name,host:host.name,speed:job.speed,text:'模拟求解器异常退出，等待查阅日志。'});
    fillSlots(app,host);
  }
  function parseUtcDate(text) {
    if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const [y, m, d] = text.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  function calendarSpan(startDate, endDate) {
    const s = parseUtcDate(startDate);
    const e = parseUtcDate(endDate);
    if (s == null || e == null || startDate === endDate) {
      return {sameDay:true, days:1, label:'当日完成'};
    }
    const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
    const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
    const range = sameYear ? startDate.slice(5) + ' → ' + endDate.slice(5) : startDate + ' → ' + endDate;
    return {sameDay:false, days, label:range + ' · 跨 ' + days + ' 天'};
  }
  function calendarRecords(state) {
    if (!live) return state.events.filter(e=>!e.sample && ['登记','计算完成'].includes(e.kind));
    // A submission or completion disappears with its last valid point. The log
    // itself stays untouched, even after the files have been removed.
    const batches = new Map(state.batches.map(batch=>[batch.id,batch]));
    const ends = new Map();
    const current=state.activityKey===JSON.stringify(activityQuery('calendar',state));
    for (const event of current || !state.epoch ? state.events : []) {
      if (event.kind==='计算完成' && event.jobId && !ends.has(event.jobId)) ends.set(event.jobId,event);
    }
    const groups = new Map();
    function include(job,kind,date,time) {
      if (!date || !time || !date.startsWith(state.month+'-')) return;
      const key = [date,job.batch,kind].join('/');
      if (!groups.has(key)) groups.set(key,{date,kind,name:job.name,batch:batches.get(job.batch),
        host:hostFor(state,job.host)?.name || job.host,points:[]});
      const [subDate='', subTime=''] = (job.submitted || '').split(' ');
      groups.get(key).points.push({job,time,submittedDate:subDate,submittedTime:subTime});
    }
    for (const job of state.jobs) {
      if (job.historical || ['撤销中','已撤销','清理中','已清理'].includes(job.status)) continue;
      const [date,time] = (job.submitted || '').split(' ');
      include(job,'登记',date,time);
      const end = ends.get(job.id);
      if (end && job.status==='待后处理') include(job,'计算完成',end.date,end.time);
    }
    for(const j of state.era||[]){
      const job={...j,event:'ERA',batch:j.id,host:'本机 MATLAB'};
      batches.set(j.id,j);
      include(job,'登记',...j.submitted.split(' '));
      if(j.completed)include(job,'计算完成',...j.completed.split(' '));
    }
    return [...groups.values()];
  }
  function calendarDay(app,entries) {
    const empty = '当天没有有效工况提交或计算结束记录。';
    if (!live) return eventTable(app,entries,empty);
    if (!entries.length) return '<p class="empty muted">'+empty+'</p>';
    const escape = app.escape;
    for (const entry of entries) {
      entry.points.sort((a,b)=>a.time.localeCompare(b.time) || Number(a.job.speed)-Number(b.job.speed));
    }
    const submittedList = entries.filter(e=>e.kind==='登记')
      .sort((a,b)=>a.points[0].time.localeCompare(b.points[0].time));
    const finishedList = entries.filter(e=>e.kind==='计算完成')
      .sort((a,b)=>a.points[0].time.localeCompare(b.points[0].time));
    const renderCards = (list, isSubmitted) => list.map(({date,name,batch,host,points})=>{
      const first=points[0], last=points.at(-1);
      const early=isSubmitted ? 0 : points.filter(p=>p.job.early).length;
      const clock=first.time+(isSubmitted || first.time===last.time?'':' – '+last.time);
      const meta=isSubmitted ? [clock, host, batch?.tag, batch?.reason] : [clock, host];
      const items=points.map(({job,time})=>
        '<a href="#'+jobHref('archive',job)+'">'+escape(jobLabel(job))+'</a>'+
        (isSubmitted || points.length===1?'':' · '+escape(time)+(job.early?' 提前结束':'')));
      const summary=points.length+' 个折合流速'+(early && early<points.length?' · 其中 '+early+' 个提前结束':'');
      const detail=points.length===1 ? items[0] :
        '<details class="ops-cal-points"><summary>'+summary+'</summary><div class="ops-cal-point-list">'+
        items.join(isSubmitted?'、':'<br>')+'</div></details>';
      let badges = '';
      if (!isSubmitted) {
        const startDates = points.map(p=>p.submittedDate).filter(Boolean).sort();
        const span = calendarSpan(startDates[0] || date, date);
        badges += '<span class="ops-cal-span '+(span.sameDay?'same-day':'multi-day')+'">'+escape(span.label)+'</span>';
        if (early === points.length) badges += '<span class="pill warning">提前结束</span>';
      }
      return '<article class="ops-cal-card '+(isSubmitted?'is-register':'is-complete')+'">'+
        '<div class="ops-cal-card-head"><strong class="ops-cal-title">'+escape(displayName(name))+'</strong>'+
        (badges?'<div class="ops-cal-badges">'+badges+'</div>':'')+'</div>'+
        '<div class="ops-cal-meta"><span class="mono">'+escape(meta[0])+'</span>'+
        meta.slice(1).filter(Boolean).map(v=>'<span>'+escape(v)+'</span>').join('')+'</div>'+
        '<div class="ops-cal-detail">'+detail+'</div></article>';
    }).join('');
    const parts = [];
    if (submittedList.length) {
      parts.push('<div class="ops-cal-section is-register"><div class="ops-cal-section-head">'+
        '<span class="ops-mark register">提交</span><h3>当日提交的组</h3><b class="muted">'+submittedList.length+' 组</b></div>'+
        '<div class="ops-cal-list">'+renderCards(submittedList, true)+'</div></div>');
    }
    if (finishedList.length) {
      parts.push('<div class="ops-cal-section is-complete"><div class="ops-cal-section-head">'+
        '<span class="ops-mark complete">结束</span><h3>当日结束的组</h3><b class="muted">'+finishedList.length+' 组</b></div>'+
        '<div class="ops-cal-list">'+renderCards(finishedList, false)+'</div></div>');
    }
    return '<div class="ops-cal-sections">'+parts.join('')+'</div>';
  }
  function calendar(app) {
    const state = init(app);
    const [year, month] = state.month.split('-').map(Number);
    const weekday = (new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
    const count = new Date(Date.UTC(year,month,0)).getUTCDate();
    const links = calendarRecords(state);
    const days = [];
    for(let i=0;i<Math.ceil((weekday+count)/7)*7;i++){
      const day = i-weekday+1;
      if(day<1||day>count){ days.push('<div class="ops-calendar-empty" aria-hidden="true"></div>'); continue; }
      const date = state.month+'-'+String(day).padStart(2,'0');
      const entries = links.filter(item=>item.date===date);
      days.push('<button class="ops-day" data-op-date="'+date+'" type="button" aria-pressed="'+(date===state.day)+'"><span>'+day+
        '</span>'+['登记','计算完成'].map(kind=>{
          const items=entries.filter(item=>item.kind===kind);
          if (!items.length) return '';
          const label=(kind==='登记'?'提交':'结束')+' · '+items.length+(live?' 组':' 条');
          const title=items.map(item=>displayName(item.name)).join('\n');
          return '<span class="ops-mark '+(kind==='登记'?'register':'complete')+'" title="'+app.escape(title)+'">'+label+'</span>';
        }).join('')+'</button>');
    }
    return heading('计算日历','按提交日期和实际结束日期查看有效工况。',link('submit','提交工况',true))+
      '<section class="panel"><div class="panel-head ops-head"><h2>'+year+' 年 '+month+' 月</h2><div class="row">'+
      action('previous-month','上个月')+action('today','今天')+action('next-month','下个月')+'</div></div>'+
      '<div class="ops-calendar">'+'一二三四五六日'.split('').map(day=>'<div class="ops-weekday">周'+day+'</div>').join('')+
      days.join('')+'</div><div class="row ops-calendar-legend"><span class="ops-mark register">提交</span><span class="ops-mark complete">结束</span></div>'+
      '</section><section class="panel"><div class="panel-head"><h2>'+state.day+' 的记录</h2></div>'+
      calendarDay(app,links.filter(item=>item.date===state.day))+'</section>';
  }
  const logPageSize=40;
  function logCalendar(app,month,day,counts) {
    const [year,m]=month.split('-').map(Number);
    const first=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7;
    const days=new Date(Date.UTC(year,m,0)).getUTCDate();
    const dates = Array.from({length:first+days},(_,i)=>{
      if (i<first) return '<span aria-hidden="true"></span>';
      const date=month+'-'+String(i-first+1).padStart(2,'0');
      const count=counts.get(date) ?? 0;
      return '<button type="button" data-log-day="'+date+'" aria-pressed="'+(date===day)+'" title="'+
        date+' · '+count+' 条记录">'+(i-first+1)+(count?'<i aria-hidden="true"></i>':'')+'</button>';
    }).join('');
    return '<aside class="panel ops-log-calendar"><label class="field"><span>查询日期</span>'+
      '<input type="date" data-log-date value="'+app.escape(day)+'"></label>'+
      '<div class="row between ops-log-month"><button type="button" class="btn" aria-label="上个月" data-log-month="-1">‹</button>'+
      '<strong>'+year+' 年 '+m+' 月</strong><button type="button" class="btn" aria-label="下个月" data-log-month="1">›</button></div>'+
      '<div class="ops-log-days" role="group" aria-label="按日查看日志">'+
      '一二三四五六日'.split('').map(mark=>'<span class="muted">'+mark+'</span>').join('')+dates+
      '</div><button type="button" class="btn" data-log-today>回到今天</button></aside>';
  }
  function logs(app) {
    const state=init(app);
    const day=state.logDay ?? state.day ?? dateNow();
    const month=state.logMonth ?? day.slice(0,7);
    const filter=state.filter;
    const counts=new Map();
    const events=[];
    const kinds=new Set(live ? state.logKinds ?? [] : []);
    const current=state.activityKey===JSON.stringify(activityQuery('logs',state));
    const accepted=kind=>filter===ALERT_FILTER ? isAlertKind(kind) : !filter || kind===filter;
    if (live && current) {
      for (const [date,kind,count] of state.logCounts ?? []) {
        if (accepted(kind)) counts.set(date,(counts.get(date) ?? 0)+count);
      }
    }
    for(const item of live && state.epoch && !current ? [] : state.events) {
      if (item.kind) kinds.add(item.kind);
      if (!accepted(item.kind)) continue;
      if (!live || !state.epoch) counts.set(item.date,(counts.get(item.date) ?? 0)+1);
      if (item.date===day) events.push(item);
    }
    events.sort((a,b)=>String(b.time ?? '').localeCompare(String(a.time ?? '')) || Number(b.id)-Number(a.id));
    const pageCount=Math.max(1,Math.ceil(events.length/logPageSize));
    const page=Math.min(pageCount,Math.max(1,state.logPage ?? 1));
    const shown=events.slice((page-1)*logPageSize,page*logPageSize);
    const pager=pageCount>1?'<div class="row between ops-pagination"><span class="muted">第 '+page+' / '+pageCount+' 页</span><div class="row">'+
      '<button type="button" class="btn" data-log-page="'+(page-1)+'"'+(page===1?' disabled':'')+'>上一页</button>'+
      '<button type="button" class="btn" data-log-page="'+(page+1)+'"'+(page===pageCount?' disabled':'')+'>下一页</button>'+
      '</div></div>':'';
    return heading('统一日志','按日期和事件类型查看运行记录。',link('compute','计算调度'))+
      '<div class="ops-logs-layout">'+logCalendar(app,month,day,counts)+
      '<section class="panel ops-log-results"><div class="panel-head ops-head"><div><h2>'+app.escape(day)+' 的记录</h2>'+
      '<p class="muted ops-small">'+events.length+' 条事件</p></div>'+
      '<label class="field ops-filter"><span>事件类型</span><select data-op-control="log-filter"><option value="">全部事件</option>'+
      '<option value="'+ALERT_FILTER+'"'+(filter===ALERT_FILTER?' selected':'')+'>仅看断网与异常</option>'+
      [...kinds].sort(numericLabels.compare).map(kind=>'<option'+(kind===filter?' selected':'')+'>'+app.escape(kind)+'</option>').join('')+
      '</select></label></div>'+eventTable(app,shown,'当天没有符合条件的记录。')+pager+'</section></div>';
  }
  function eventTable(app, records, emptyMessage) {
    const escape=app.escape;
    if (!records.length) return '<p class="empty muted">'+emptyMessage+'</p>';
    return '<div class="table-wrap"><table class="table"><thead><tr><th>时间</th><th>事件</th><th>对象</th><th>详情</th></tr></thead><tbody>'+
      records.map(item=>{
        const target = escape(displayName(item.name))+(hasSpeed(item)?' · Uᵣ '+escape(item.speed):'');
        const object = !live && item.kind==='计算完成' && item.speed!=null ?
          '<a href="#'+jobHref('archive',{name:item.name,event:item.event||'FOM',id:item.jobId||'',speed:item.speed})+'">'+target+'</a>' : target;
        return '<tr><td class="mono">'+escape(item.date)+' '+escape(item.time)+'</td><td>'+tag(app,item.kind,isAlertKind(item.kind)?'warning':'')+'</td>'+
          '<td class="ops-object">'+object+'</td><td>'+escape(item.text)+(item.host?' · '+escape(item.host):'')+(item.sample?' <span class="muted">（示例）</span>':'')+'</td></tr>';
      }).join('')+'</tbody></table></div>';
  }
  function monthStep(state, amount) {
    const [year,month]=state.month.split('-').map(Number);
    const value=new Date(Date.UTC(year,month-1+amount,1)).toISOString().slice(0,7);
    state.month=value; state.day=value+'-01';
  }
  function nextDraft(state, draft=null) {
    state.drafts.push({...(draft ?? defaultCase()),changed:true});
  }
  function onAction(app, name) {
    const state = init(app);
    const [operation, id] = name.split(/-(.*)/s);
    if (state.submitting && ['add','duplicate','remove'].includes(operation)) return;
    switch (operation) {
      case 'add': nextDraft(state); break;
      case 'duplicate': nextDraft(state,state.drafts[Number(id)]); break;
      case 'remove': if(state.drafts.length>1)state.drafts.splice(Number(id),1); break;
      case 'finish': finish(app,id); break;
      case 'fail': fail(app,id); break;
      case 'connection': changeConnection(app,hostFor(state,id),false); break;
      case 'reboot': changeConnection(app,hostFor(state,id),true); break;
      case 'previous': monthStep(state,-1); break;
      case 'next': monthStep(state,1); break;
      case 'today': state.day=dateNow(); state.month=state.day.slice(0,7); break;
      default: return;
    }
    app.render();
    if (live && app.route==='calendar') refresh(app,true);
  }
  function bindRunActions(app,state,root) {
      root.querySelectorAll('[data-retry-id],[data-retry-host]').forEach(button=>
        button.onclick=()=>retrySave(app,button.dataset.retryId,button.dataset.retryHost));
      root.querySelectorAll('[data-merge-id]').forEach(button=>button.onclick=()=>{
        const job=state.jobs.find(j=>j.id===button.dataset.mergeId);
        if(job?.canResumeMerge && window.confirm(displayName(job.name)+' · '+jobLabel(job)+
          '\n恢复续算文件归并？校验通过后将清理被替代的旧工程目录，保留计算记录。此操作不会启动求解。'))
          retrySave(app,job.id,null,true);
      });
      root.querySelectorAll('[data-command]').forEach(button=>button.onclick=()=>confirmCommand(app,button));
      root.querySelectorAll('[data-unavailable-id]').forEach(button=>
        button.onclick=()=>editUnavailable(app,button.dataset.unavailableId));
  }

  function bind(app,page,root) {
    if (!['submit','compute','calendar','logs','storage'].includes(page)) return;
    const state=init(app);
    if(live && page==='storage'){
      const importBtn=root.querySelector('[data-archive-import]');
      if(importBtn)importBtn.onclick=()=>window.ResourceWorkbench.importArchive(app);
      bindStorageMonitor(app,state,root);
    }
    if (live && page==='compute') {
      bindRunActions(app,state,root);
      bindRunGroups(app,state,root);
    }
    root.querySelectorAll('[data-op-action]').forEach(button=>button.onclick=()=>onAction(app,button.dataset.opAction));
    if(page==='submit' && root.querySelector('[data-op-form]')) {
      updateSubmit(state,root);
      root.querySelectorAll('[data-op-draft]').forEach(panel=>{
        const draft=state.drafts[Number(panel.dataset.opDraft)];
        bindTags(app,panel,draft);
        showSources(app,panel,draft);
        const advanced=panel.querySelector('[data-op-advanced]');
        if (advanced) advanced.ontoggle=()=>{draft.advanced=advanced.open;};
        panel.querySelectorAll('[data-op-field]').forEach(input=>{
          const key=input.dataset.opField;
          if(['event','dof'].includes(key)){
            input.onchange=()=>{
              draft[key]=input.value;
              if(key==='event')draft.program=live?fomProgram:programs[draft.event][0];
              draft.changed=true;
              state.error='';
              app.render();
              root.querySelector('[data-op-draft="'+panel.dataset.opDraft+'"] [data-op-field="'+key+'"]')?.focus();
            };
            return;
          }
          if (input.tagName==='SELECT') {
            input.onchange=()=>{
              draft[key]=input.value;
              draft.changed=true;
              if(key==='buildMode'){
                panel.querySelector('[data-op-summary]').textContent=runSettings(draft)+' · 输出间隔';
                state.error='';
                updateSubmit(state,root);
              }
              if(key==='length'){
                panel.querySelector('h2').textContent=displayName(window.researchCaseLabel(draft));
                showSources(app,panel,draft);
              }
            };
            return;
          }
          input.oninput=()=>{
            draft[key]=input.value;
            draft.changed=true;
            if(['dt','beta','release'].includes(key))panel.querySelector('[data-op-summary]').textContent=runSettings(draft)+' · 输出间隔';
            if(key==='release'||key==='duration')panel.querySelector('[data-op-field="release"]')?.setCustomValidity('');
            if(['mesh','n','re','cu','m'].includes(key)) panel.querySelector('h2').textContent=displayName(window.researchCaseLabel(draft));
            if(['mesh','n','re','cu','m','speeds'].includes(key))showSources(app,panel,draft);
            if(key==='n')panel.querySelector('[data-op-field="cu"]').required=Number(draft.n)!==1;
            if(key==='speeds'){
              const [hint,list]=speedPreview(input.value);
              panel.querySelector('[data-op-speed-count]').textContent=hint;
              panel.querySelector('[data-op-speed-list]').textContent=list;
              input.setCustomValidity('');
              updateSubmit(state,root);
            }
          };
        });
      });
      root.querySelector('[data-op-form]').onsubmit=event=>{
        event.preventDefault();
        if (state.submitting) return;
        for(const panel of root.querySelectorAll('[data-op-draft]')){
          const draft=state.drafts[Number(panel.dataset.opDraft)];
          if(draft.event==='FOM' && !fixed(draft)){
            const input=panel.querySelector('[data-op-field="speeds"]');
            try{ expandSpeeds(draft.speeds);input.setCustomValidity(''); }
            catch(error){ input.setCustomValidity(error.message); }
            const release=panel.querySelector('[data-op-field="release"]');
            release.setCustomValidity(Number(draft.release)>=Number(draft.duration)?'释放时刻须小于计算时长。':'');
          }
          for(const input of panel.querySelectorAll('input,select')){
            if(input.checkValidity())continue;
            const details=input.closest('details');
            if(details)details.open=true;
            input.reportValidity();return;
          }
        }
        register(app,root);
      };
    }
    const target = root.querySelector('[data-op-control="host"]');
    const mode = root.querySelector('[data-execution-mode]');
    if (mode && target) mode.onchange = () => {
      state.executionMode=mode.value;
      root.querySelector('[data-mode-label]').textContent=executionLabels[mode.value];
      updateSubmit(state,root);
    };
    if (target) target.onchange = () => {
      state.selectedHost = target.value;
      state.error = '';
      updateSubmit(state,root);
    };
    const filter = root.querySelector('[data-op-control="log-filter"]');
    if (filter) filter.onchange = () => {
      state.filter = filter.value;
      state.logPage=1;
      app.render();
    };
    const openAlerts = root.querySelector('[data-open-alerts]');
    if (openAlerts) openAlerts.onclick = () => {
      state.filter = ALERT_FILTER;
      state.logDay = dateNow();
      state.logMonth = state.logDay.slice(0,7);
      state.logPage = 1;
      app.navigate('logs');
    };
    if (page==='logs') {
      const selectDay=day=>{
        state.logDay=day;
        state.logMonth=day.slice(0,7);
        state.logPage=1;
        app.render();
        if (live) refresh(app,true);
      };
      const date=root.querySelector('[data-log-date]');
      date.onchange=()=>{if (/^\d{4}-\d{2}-\d{2}$/.test(date.value) && date.checkValidity()) selectDay(date.value);};
      root.querySelector('[data-log-today]').onclick=()=>selectDay(dateNow());
      root.querySelectorAll('[data-log-day]').forEach(button=>
        button.onclick=()=>selectDay(button.dataset.logDay));
      root.querySelectorAll('[data-log-month]').forEach(button=>button.onclick=()=>{
        const [year,month]=(state.logMonth ?? date.value.slice(0,7)).split('-').map(Number);
        state.logMonth=new Date(Date.UTC(year,month-1+Number(button.dataset.logMonth),1)).toISOString().slice(0,7);
        app.render();
        if (live) refresh(app,true);
      });
      root.querySelectorAll('[data-log-page]').forEach(button=>button.onclick=()=>{
        state.logPage=Number(button.dataset.logPage);
        app.render();
      });
    }
    root.querySelectorAll('[data-op-date]').forEach(button=>button.onclick=()=>{state.day=button.dataset.opDate;app.render();});
  }
  function summary(app) {
    const state=init(app);
    return {
      batches:(state.liveBatches ?? state.batches).length,
      running:state.jobs.filter(item=>item.status==='计算中').length,
      queued:state.jobs.filter(item=>item.status==='待算池').length,
      completed:state.jobs.filter(item=>item.status==='待后处理').length,
      online:state.hosts.filter(host=>host.connection==='online').length,
      hosts:state.hosts.map(host=>({
        name:host.name,capacity:host.capacity,occupied:live ? host.occupied : host.occupied+countRunning(state,host),
        free:hostSlots(state,host),connection:state.disconnected ? 'offline' : host.connection
      })),
      events:state.events
    };
  }
  function lookup(app,id){
    const state=init(app);
    const job=state.jobs.find(item=>item.id===id) ?? state.historyJobs.find(item=>item.id===id);
    if(!job)return null;
    const batch=state.batches.find(item=>item.id===job.batch);
    return {job:{...job},batch:{...batch}};
  }

  const styles = document.createElement('style');
  styles.textContent = [
    '.ops-replacement{margin-top:18px;padding:16px;border:1px solid #c8ddd4;background:#f4f9f6;border-radius:12px}.ops-replacement h3{margin:0 0 10px;font-size:15px}.ops-replacement>.field{max-width:340px}.ops-sources{margin-top:12px;max-height:260px;overflow:auto}.ops-sources .field{display:grid;grid-template-columns:minmax(72px,auto) minmax(0,1fr);align-items:center;gap:12px}.ops-sources select{min-width:0;width:100%}',
    '.ops-draft h2{overflow-wrap:anywhere}.table td.ops-object{white-space:normal;overflow-wrap:anywhere;min-width:10rem}',
    '.ops-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.ops-draft .field{margin-bottom:8px}.ops-fields{margin-top:12px}.ops-draft details{margin-top:16px;padding-top:8px;border-top:1px solid #dbe5dd}.ops-draft summary,.ops-params summary{cursor:pointer}.ops-small{font-size:12px}.ops-expansion{margin:8px 0 2px;font-weight:650}.ops-speeds{overflow-wrap:anywhere;max-height:96px;overflow:auto;font-size:13px}.ops-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px}.ops-footer p{margin:0}',
    '.ops-hosts .panel{margin-top:0}.ops-cap{font-size:28px;letter-spacing:-.04em}.ops-host-actions{margin-top:10px}.ops-picks{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}.ops-choice{display:inline-flex;align-items:center;gap:5px;background:#f1f6f1;border:1px solid #d8e4da;border-radius:6px;padding:5px 8px;font:13px/1.4 Consolas,monospace}.ops-choice input{margin:0}.ops-cell-note{display:block;font-size:12px}.ops-params{font-size:13px;color:#526c64}',
    '.ops-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.ops-weekday{font-size:12px;color:#527268;text-align:center}.ops-day,.ops-calendar-empty{min-width:0;min-height:78px;border-radius:6px;border:1px solid #dbe5dd;background:#f8faf7}.ops-day{display:flex;flex-direction:column;align-items:stretch;justify-content:start;gap:3px;text-align:left;padding:5px 7px;color:#254b43;font:inherit}.ops-day[aria-pressed="true"]{border-color:#478670;background:#e6f3e9;box-shadow:0 0 0 1px #478670 inset}.ops-calendar-empty{background:transparent;border-color:transparent}.ops-mark{padding:2px 4px;border-radius:3px;font-size:11px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}.ops-mark.register{background:#e9efe0;color:#516538}.ops-mark.complete{background:#dcefe8;color:#245d50}.ops-calendar-legend{margin-top:10px}.ops-filter{min-width:150px}@media(max-width:540px){.ops-day,.ops-calendar-empty{min-height:45px}.ops-day .ops-mark{font-size:0;min-height:5px}}'
  ].join('\n');
  document.head.append(styles);
  window.ResearchOperations = {retrySave,executionPicker,executionLabels,poolLabel,buildPicker,bindMeshes,canReplace,expandRange,expandSpeeds,speedPreview,speedHelp,formatBytes,evaluateDiskAlert,submit,compute,calendar,logs,bind,summary,addEvent,lookup,live,watch,refresh,isArchivedJob,isArchiveVisible,confirmCommand,editUnavailable,confirmArchiveDelete,betaFor,runSettings,classificationPath};
  if (live) window.ResearchOperations.storage=storage;
})();
