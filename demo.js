(() => {
  'use strict';

  const groups = [
    {label: '', routes: ['home']},
    {label: '科研流程', routes: ['submit', 'compute', 'post', 'plot']},
    {label: '数据与资源', routes: ['archive', 'bench', 'storage', 'tools']},
    {label: '记录', routes: ['calendar', 'logs']}
  ];
  const pages = {
    home: {label: '工作台总览', icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'},
    submit: {label: '提交工况', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6m-8 3v7m-3.5-3.5h7"/>'},
    compute: {label: '计算', icon: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>'},
    post: {label: '后处理', icon: '<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="var(--paper)"/><circle cx="15" cy="12" r="2" fill="var(--paper)"/><circle cx="10" cy="18" r="2" fill="var(--paper)"/>'},
    plot: {label: '绘图', icon: '<path d="M4 4v16h16M8 16l4-5 4 2 4-6"/>'},
    archive: {label: '归置分类', icon: '<path d="M3 6h6l2 2h10v11H3z"/><path d="M7 13h10m-10 3h6"/>'},
    bench: {label: '工作台', icon: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11 0v2h4v-2"/>'},
    storage: {label: '仓库', icon: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'},
    tools: {label: '工具', icon: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.2m3.8 0h.2m3.8 0h.2M8 15h.2m3.8 0h.2M16 15v3M8 18h.2m3.8 0h.2"/>'},
    calendar: {label: '计算日历', icon: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2"/>'},
    logs: {label: '统一日志', icon: '<path d="M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5"/>'}
  };

  const get = id => document.getElementById(id);
  const {live, isArchivedJob, isArchiveVisible=isArchivedJob, betaFor} = window.ResearchOperations;
  const {displayName} = window.ResearchFom;
  const examplePages = new Set(['post','plot']);
  const liveView = get('view');
  const archiveFrame = get('archive-frame');
  const featuredCase = window.ResearchArchiveCases[0];
  let route = 'home';
  let archiveTarget = null;
  let archiveRun = null;
  let archiveExample = null;
  let archiveRef = '';
  let archiveSpeeds = [];
  let archivePoints = {};
  let archiveSweeps = [];
  const archiveMemoryKey = live ? 'research.archive.directory' : 'research.archive.demo.directory';
  const archiveTree = get('archive-tree');
  const archiveBrowser = get('archive-browser');
  let archiveMemory = {};
  let submitMemory = '';
  try { archiveMemory = JSON.parse(sessionStorage.getItem(archiveMemoryKey)) || {}; } catch {}
  const archiveBranches = new Map(Array.isArray(archiveMemory.branches) ? archiveMemory.branches : []);
  let directorySelection = archiveMemory.name ?? null;
  let directorySignature = '';
  let saveDirectoryTimer;
  let directoryScroll = Number.isFinite(archiveMemory.top) ? Math.max(0, archiveMemory.top) : 0;
  archiveBrowser.open = archiveMemory.browserOpen !== false;

  function saveDirectory() {
    clearTimeout(saveDirectoryTimer);
    try {
      sessionStorage.setItem(archiveMemoryKey, JSON.stringify({
        name: archiveMemory.name,
        query: archiveMemory.query,
        top: directoryScroll,
        browserOpen: archiveBrowser.open,
        branches: [...archiveBranches]
      }));
    } catch {}
  }

  function rememberArchive(name, params) {
    archiveMemory.name = name;
    archiveMemory.query = params.toString();
    saveDirectory();
  }

  function restoreArchiveQuery(query) {
    if (query || !archiveMemory.query || (live && !app.state.liveOperations?.token)) return query;
    const params = new URLSearchParams(archiveMemory.query);
    if (live) {
      const era = params.get('era');
      if (era && !app.state.liveOperations.era?.some(job => job.id === era)) return '';
      if (!era) {
        const records = archiveJobs(true).filter(job => job.name === params.get('case'));
        if (!records.length) return '';
        if (params.has('job') && !records.some(job => job.id === params.get('job'))) {
          params.delete('job');
          params.delete('event');
        }
        if (params.has('speed') && !records.some(job => Number(job.speed) === Number(params.get('speed')))) {
          params.delete('speed');
        }
      }
    }
    const restored = params.toString();
    if (restored) {
      try { history.replaceState(history.state, '', '#archive?' + restored); } catch {}
    }
    return restored;
  }
  let chartObserver;
  let mounted = false;

  const app = {
    state: {},
    archiveJobs,
    get route() { return route; },
    params: new URLSearchParams(),
    escape(value) {
      return String(value ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[c]);
    },
    navigate(next) {
      const hash = '#' + next.replace(/^#/, '');
      if (location.hash === hash) render();
      else location.hash = hash;
    },
    render,
    emit(kind, detail) {
      window.ResearchOperations?.addEvent?.(app, {
        kind,
        name: detail?.name || app.state.review?.name || featuredCase.name,
        text: typeof detail === 'string' ? detail : String(detail?.text ?? kind),
        speed: detail?.speed
      });
    }
  };

  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+pages[name].icon+'</svg>';
  }

  function buildNavigation() {
    get('nav').innerHTML = groups.map(group => (
      '<section class="nav-group">'+(group.label ? '<p class="nav-label">'+group.label+'</p>' : '')+
      group.routes.map(name => '<a class="nav-link" href="#'+name+'" data-route="'+name+'">'+icon(name)+pages[name].label+'</a>').join('')+
      '</section>'
    )).join('');
  }

  const flow = [
    ['submit', '核对参数、主程序和执行主机'],
    ['compute', '查看主机空位、进度与待算池'],
    ['post', '看过原始时程后，选定分析项目'],
    ['plot', '查看指标后，选数据和模板出图']
  ];
  const exampleEvents = [
    {kind:'计算完成', name:featuredCase.name, text:'Uᵣ = 3.8，待后处理', date:'示例'},
    {kind:'登记工况', name:featuredCase.name, text:'新工况', date:'示例'}
  ];

  function archiveJobs(includePending=false) {
    const state=live ? app.state.liveOperations : app.state.operations;
    const filter=live && includePending ? isArchiveVisible : isArchivedJob;
    return state ? [...(state.historyJobs ?? []), ...state.jobs].filter(filter) : [];
  }

  function featuredArchive() {
    if (!live) return featuredCase;
    const completed = archiveJobs();
    const latest = completed.at(-1);
    if (!latest) return null;
    const speeds = completed.filter(job => job.name === latest.name).map(job=>Number(job.speed));
    return {name:latest.name, fixed:latest.speed==='', speeds:[...new Set(speeds)].sort((a,b)=>a-b)};
  }

  function home() {
    const summary = window.ResearchOperations?.summary?.(app);
    const entry = featuredArchive();
    const [, first, ...params] = displayName(entry?.name).split(' · ');
    const domain = live && entry ? [first,params.shift(),params.shift()].join(' · ') : first;
    const pointCount = entry?.speeds.length ?? 0;
    const events = live || summary?.events?.length ? summary.events.slice(0,3) : exampleEvents;
    const nodes = summary?.hosts ?? [];
    return `
      <div class="page-head">
        <div><div class="eyebrow">科研平台</div><h1>工作台总览</h1><p class="muted">管理工况、查看计算进度和已归档结果。</p></div>
        <a class="btn" href="#calendar">${icon('calendar')} 计算日历</a>
      </div>
      <div class="dashboard">
        <section class="hero">
          <div><div class="eyebrow">归置分类 · ${live?'计算工况':'FOM 示例'}</div><h2>${app.escape(domain ?? '暂无已同步工况')}</h2>
          <p>${app.escape(params.join(' · '))}</p>
          <a class="btn" href="#archive${live && entry?'?'+new URLSearchParams({case:entry.name}):''}">${icon('archive')} 浏览归档工况</a></div>
          <div><div class="hero-caption"><span>${entry?.fixed?'固定工况':'折合流速覆盖'}</span><span>${pointCount} 个点</span></div>
          <canvas class="hero-chart" id="coverage" ${entry?.fixed?'hidden':''} role="img" aria-label="${pointCount} 个已归置的折合流速点"></canvas></div>
        </section>
        <section class="panel hosts">
          <div class="panel-head"><div><h2>计算资源</h2><p class="muted"><small>${live?'主机回报':'示例容量'}</small></p></div><a href="#compute" class="btn quiet">查看计算</a></div>
          ${live && !nodes.length ? '<p class="muted">等待读取主机状态…</p>' : ''}
          ${nodes.map(node => `<div class="host-row">
            <div class="row between"><span><i class="status ${node.connection==='online' ? '' : 'off'}"></i> ${app.escape(node.name)}</span><strong>${node.free == null ? '空位未知' : '可用 '+node.free+' / '+node.capacity}</strong></div>
            <div class="meter" role="meter" aria-label="${app.escape(node.name)}占用" aria-valuenow="${node.occupied}" aria-valuemin="0" aria-valuemax="${node.capacity}" ${node.free==null?'hidden':''}><span style="width:${node.occupied/node.capacity*100}%"></span></div>
          </div>`).join('')}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>科研流程</h2>${summary?.queued ? `<span class="pill">${summary.queued} 项待算</span>` : ''}</div>
          <div class="grid cols-4">${flow.map(([key,description])=>`<a class="flow-link" href="#${key}">${icon(key)}<strong>${pages[key].label}</strong><small class="muted">${description}</small></a>`).join('')}</div>
          <p class="decision">计算完成后，由你检查时程并决定是否后处理。出图前，再由你确认数据和画法。</p>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>近期动态</h2><a href="#logs" class="btn quiet">查看日志</a></div>
          <ul class="list">
            ${events.length ? '' : '<li class="muted">暂无任务记录</li>'}
            ${events.map(event=>`<li><span class="event-name">${app.escape(event.kind)} · ${app.escape(displayName(event.name))}</span><span class="activity-time" data-i18n-keep>${[event.date, event.time, event.text].filter(Boolean).map(app.escape).join(' · ')}</span></li>`).join('')}
          </ul>
        </section>
      </div>`;
  }

  function paintCoverage(canvas) {
    const {width,height} = canvas.getBoundingClientRect();
    if (width < 50 || height < 30) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width*dpr);
    canvas.height = Math.round(height*dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr,dpr);
    const start = 11, end = width-12, baseline = height-24;
    const speeds = (featuredArchive()?.speeds ?? []).map(speed=>speed*10);
    const low = Math.min(20,speeds[0] ?? 20);
    const high = Math.max(120,speeds.at(-1) ?? 120);
    const xAt = speed => start+(end-start)*(speed-low)/(high-low);
    ctx.strokeStyle = '#5e8d7f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(start,baseline); ctx.lineTo(end,baseline); ctx.stroke();
    ctx.font = '11px Consolas, monospace';
    ctx.textAlign = 'center';
    for (let i=0; i<=5; i++) {
      const tick=low+(high-low)*i/5;
      const x=xAt(tick);
      ctx.fillStyle='#c7dbd0';
      ctx.fillText(String(Number((tick/10).toPrecision(4))),x,baseline+16);
    }
    for (const [i,speed] of speeds.entries()) {
      const x=xAt(speed);
      const dense=(speed>=35 && speed<=40) || (speed>=75 && speed<=81);
      const y=baseline-13-(dense ? (i%3)*14 : 0);
      ctx.strokeStyle='#4c7b6f';
      ctx.beginPath(); ctx.moveTo(x,baseline); ctx.lineTo(x,y); ctx.stroke();
      ctx.fillStyle=dense ? '#c2eacb' : '#88bea9';
      ctx.beginPath(); ctx.arc(x,y,2.8,0,Math.PI*2); ctx.fill();
    }
  }

  function setMenu(open) {
    document.querySelector('.sidebar').classList.toggle('is-open',open);
    get('nav-toggle').setAttribute('aria-expanded', String(open));
  }

  function renderArchiveTree(activeName) {
    const operations = live ? app.state.liveOperations : app.state.operations;
    const entries = new Map(live ? [] : window.ResearchArchiveCases.map(example => [example.name, example]));
    const batches = new Map(operations?.batches.map(batch=>[batch.id,batch]));
    const pending = new Map();
    for (const job of archiveJobs(true)) {
      const batch = batches.get(job.batch);
      if (batch && !entries.has(job.name)) entries.set(job.name,batch);
      if (live && !job.unavailable && !isArchivedJob(job)) {
        const statuses=pending.get(job.name) ?? [];
        statuses.push(job.status==='待后处理'?'待同步':job.status);
        pending.set(job.name,statuses);
      }
    }
    const eras = operations?.era || [];
    const signature = JSON.stringify([activeName, [...entries.keys()],
      [...pending], eras.map(job => [job.id, job.labels, job.m, job.status, job.submitted])]);
    if (signature === directorySignature) return;
    directorySignature = signature;
    const newSelection = activeName !== null && activeName !== directorySelection;
    if (activeName !== null) directorySelection = activeName;
    const tree = new Map();
    for (const entry of entries.values()) {
      const fluid = entry.fluid || (Number(entry.n)===1?'牛顿流体':Number(entry.n)<1?'非牛顿 · 剪切稀化':'非牛顿 · 剪切增稠');
      const {evolutions,dofs}=window.ResearchFom;
      const rheology=['n = '+Number(entry.n),'Re = '+Number(entry.re)];
      if (entry.cu!=null && entry.cu!=='') rheology.push('Cu = '+Number(entry.cu));
      const domain=entry.mesh+' / '+(entry.length?entry.length+'L':'长度待核实');
      if(entry.event==='SFD')rheology.push('χ = '+entry.chi,'Δ = '+entry.delta);
      if(entry.event==='LSA')rheology.push('扰动 = '+entry.amp);
      const labels = [({SFD:'SFD · 稳态基流',LSA:'LSA · 线性稳定性分析'})[entry.event]||'FOM · 全阶计算',evolutions[entry.evolution||'rest'],dofs[entry.dof||'y'],domain,fluid];
      if (entry.dof!=='fixed') labels.push(rheology.join(' · '));
      let children = tree;
      for (const label of labels) {
        if (!children.has(label)) children.set(label,new Map());
        children = children.get(label);
      }
      children.set(entry.name,{...entry,leaf:entry.dof==='fixed'?rheology.join(' · '):'m = '+Number(entry.m)});
    }
    for(const j of eras){
      let children=tree;
      for(const label of j.labels){
        if(!children.has(label))children.set(label,new Map());
        children=children.get(label);
      }
      children.set(j.id,{...j,era:true,leaf:'m = '+j.m+' · '+j.status+' · '+j.submitted.slice(5,16)});
    }
    function makeBranches(nodes, ancestry = []) {
      const fragment = document.createDocumentFragment();
      const {evolutions}=window.ResearchFom;
      const order=[evolutions.rest,evolutions.frozen,evolutions.up,evolutions.down];
      const sorted = [...nodes].sort((a,b) => ancestry.length===1
        ? (order.includes(a[0])?order.indexOf(a[0]):order.length)-(order.includes(b[0])?order.indexOf(b[0]):order.length)
        : a[1] instanceof Map ? 0 : Number(a[1].m)-Number(b[1].m));
      for (const [label,node] of sorted) {
        if (!(node instanceof Map)) {
          const link = document.createElement('a');
          link.className = 'archive-case';
          link.href = '#archive?'+new URLSearchParams({case:node.name});
          link.textContent = node.leaf;
          if(node.era){
            link.href='#archive?era='+node.id;
            link.classList.add('era-node');
            link.dataset.status=node.status;
          }
          const statuses=pending.get(node.name);
          const status= !statuses ? '' : new Set(statuses).size===1
            ? ' · '+statuses[0]+(statuses.length>1?' × '+statuses.length:'')
            : ' · '+statuses.length+' 项未归档';
          if (status) link.append(document.createTextNode(status));
          link.setAttribute('aria-label',displayName(node.name)+status);
          if ((node.era?node.id:node.name)===activeName) link.setAttribute('aria-current','page');
          link.addEventListener('click',()=>{
            if (matchMedia('(max-width: 1120px)').matches) get('archive-browser').open=false;
          });
          fragment.append(link);
          continue;
        }
        const path = [...ancestry,label];
        const key = JSON.stringify(path);
        const branch = document.createElement('details');
        branch.className = 'archive-branch';
        branch.dataset.branch = key;
        const summary = document.createElement('summary');
        summary.textContent = label;
        const body = document.createElement('div');
        body.className = 'archive-children';
        body.append(makeBranches(node,path));
        branch.append(summary,body);
        const onSelectedPath = !!body.querySelector('[aria-current="page"]');
        if (onSelectedPath && newSelection && archiveBranches.get(key) === false) archiveBranches.delete(key);
        branch.open = archiveBranches.get(key) ?? onSelectedPath;
        let lastOpen = branch.open;
        branch.addEventListener('toggle', () => {
          if (!branch.isConnected || branch.open === lastOpen) return;
          lastOpen = branch.open;
          archiveBranches.set(key, lastOpen);
          saveDirectory();
        });
        fragment.append(branch);
      }
      return fragment;
    }
    get('archive-case-count').textContent = (entries.size+eras.length)+' 个工况';
    const focused = archiveTree.contains(document.activeElement) ? document.activeElement : null;
    const focusedKey = focused?.parentElement.dataset.branch;
    const focusedLink = focused?.getAttribute('href');
    archiveTree.replaceChildren(makeBranches(tree));
    archiveTree.scrollTop = directoryScroll;
    const active = archiveTree.querySelector('[aria-current="page"]');
    if (active && newSelection && archiveBrowser.open && active.getClientRects().length) {
      const container = archiveTree.getBoundingClientRect();
      const link = active.getBoundingClientRect();
      if (link.top < container.top) archiveTree.scrollTop += link.top - container.top;
      if (link.bottom > container.bottom) archiveTree.scrollTop += link.bottom - container.bottom;
      directoryScroll = archiveTree.scrollTop;
    }
    if (focusedKey) {
      const target = [...archiveTree.querySelectorAll('[data-branch]')].find(branch => branch.dataset.branch === focusedKey);
      target?.firstElementChild.focus({preventScroll:true});
    } else if (focusedLink) {
      const target = [...archiveTree.querySelectorAll('a')].find(link => link.getAttribute('href') === focusedLink);
      target?.focus({preventScroll:true});
    }
  }

  function findArchivedJob(name, speed) {
    return archiveJobs(true).findLast(job =>
      job.name === name && (speed === null || Number(job.speed) === speed));
  }

  function showMissingArchive(title) {
    archiveRef = '';
    archiveTarget = null;
    archiveRun = null;
    archiveExample = null;
    archiveSpeeds = [];
    archivePoints = {};
    archiveSweeps = [];
    archiveFrame.hidden = true;
    archiveFrame.removeAttribute('src');
    renderArchiveTree(null);
    get('archive-missing-title').textContent = title;
    get('archive-missing').querySelector('p').hidden = live && !archiveJobs(true).length;
    get('archive-missing').hidden = false;
  }

  function showArchive() {
    const {params} = app;
    const eraRoot=get('era-detail');
    const eraId=live && (params.get('era') || (!params.size && !archiveJobs(true).length && app.state.liveOperations?.era?.[0]?.id));
    if(eraId && app.state.liveOperations?.token){
      archiveRef='';archiveRun=archiveTarget=null;
      archiveFrame.hidden=true;
      archiveFrame.removeAttribute('src');
      get('archive-missing').hidden=true;
      renderArchiveTree(eraId);
      rememberArchive(eraId, new URLSearchParams({era:eraId}));
      eraRoot.hidden=false;
      window.PlatformEra.archive(app,eraRoot,eraId);
      return;
    }
    window.PlatformEra?.clear(eraRoot);
    const caseName = params.get('case');
    const exampleId = params.get('example');
    const jobId = params.get('job');
    const event = params.get('event');
    const examples = live ? [] : window.ResearchArchiveCases;
    const exampleById = examples.find(example => example.id === exampleId);
    const explicitRun = jobId ? window.ResearchOperations.lookup(app, jobId) : null;
    const useDefault = caseName === null && exampleId === null && jobId === null;
    if (live && !app.state.liveOperations?.token) {
      return showMissingArchive(app.state.liveOperations?.disconnected ? '本机服务连接中断' : '正在读取归置记录…');
    }
    const name = caseName ?? exampleById?.name ?? explicitRun?.job.name ??
      (useDefault ? (live ? archiveJobs(true).at(-1)?.name : featuredCase.name) : null);
    if (live && useDefault && !name) return showMissingArchive('暂无已提交的工况');
    if (!name || (event !== null && event !== (explicitRun?.batch.event||'FOM')) ||
        (exampleId !== null && exampleById?.name !== name) ||
        (jobId && (!explicitRun || !(live ? isArchiveVisible : isArchivedJob)(explicitRun.job) || explicitRun.batch.name !== name))) {
      return showMissingArchive('未找到该工况');
    }

    const speedText = explicitRun?.batch.stages ? null : explicitRun?.batch.dof==='fixed' ? '0' : params.get('speed');
    const speed = speedText === null ? null : Number(speedText);
    const example = examples.find(item => item.name === name);
    const matchingJob = findArchivedJob(name, speed) ?? (example ? null : findArchivedJob(name, null));
    const run = explicitRun ?? (matchingJob ? window.ResearchOperations.lookup(app, matchingJob.id) : null);
    if (!example && !run) return showMissingArchive('未找到该工况');

    const jobs = archiveJobs(true).filter(job => job.name === name);
    const batchById = new Map((app.state.liveOperations?.batches||[]).map(batch=>[batch.id,batch]));
    const computed = jobs.filter(job=>!batchById.get(job.batch)?.stages).map(job => Number(job.speed));
    const speeds = [...new Set([...(example?.speeds ?? []), ...computed])].sort((a,b)=>a-b);
    if (speed !== null && (!/^\d+(?:\.\d+)?$/.test(speedText) || !speeds.includes(speed) ||
        (explicitRun && Number(explicitRun.job.speed) !== speed))) {
      return showMissingArchive('未找到该折合流速');
    }

    // Keep one frame for all executions of a case. A new snapshot or a change of
    // the selected speed should not reset the trace window or the table filters.
    const ref = live && archiveRef && archiveRun?.batch.name===name
      ? archiveRef : run ? run.job.id : 'example-'+example.id;
    if (ref !== archiveRef) archiveFrame.hidden = true;
    archiveRun = run;
    archiveExample = example;
    archiveSpeeds = speeds;
    if (live) {
      const {batches,hosts} = app.state.liveOperations;
      const byBatch = new Map(batches.map(batch=>[batch.id,batch]));
      const byHost = new Map(hosts.map(host=>[host.id,host]));
      archivePoints = {};
      archiveSweeps = [];
      // The newest run is the default, but an older completed run is still usable.
      const runsBySpeed = new Map();
      for (const job of jobs) {
        const batch = byBatch.get(job.batch);
        if(batch.stages){
          archiveSweeps.push({id:job.id,host:byHost.get(job.host)?.name || job.host,execution:job.execution,
            status:job.status,progress:job.progress,previewAt:job.previewAt||0,archived:isArchivedJob(job),
            canReplace:!job.imported && isArchivedJob(job) && !!batch.programRef,
            programId:batch.programRef?.id,stages:batch.stages,dt:batch.dt,dof:batch.dof,duration:batch.duration});
          continue;
        }
        const {dt,duration,bin,plt,disp,cdcl,release,dof,evolution} = batch;
        const ur = Number(job.speed);
        if (!runsBySpeed.has(ur)) runsBySpeed.set(ur,[]);
        const host=byHost.get(job.host);
        runsBySpeed.get(ur).push({id:job.id,host:job.sourceMachine || host?.name || (job.host==='local'?'本机':job.host),
          status:job.status,archived:isArchivedJob(job),previewAt:job.previewAt || 0,
          event:job.event,retryLabel:job.retryLabel,syncNote:job.syncNote,detail:job.detail,
          canMarkUnavailable:!!job.canMarkUnavailable,unavailable:!!job.unavailable,
          unavailableReason:job.unavailableReason,
          canReplace:window.ResearchOperations.canReplace(app.state.liveOperations,batch),
          programId:batch.programRef?.id, outcome:job.outcome,
          early:!!job.early,progress:job.progress,pausable:!!job.pausable,
          canFinish:!!job.canFinish,previewNote:job.previewNote,
          online:!app.state.liveOperations.disconnected && host?.connection==='online',
          execution:job.execution,dt,beta:betaFor(batch),duration,bin,plt,disp,cdcl,release,dof,evolution,
          label:job.detail && job.historical ? job.label.replace(/^历史 \d+( · )?/,'') : '',
          historical:!!job.historical,resultsOnly:!!job.resultsOnly,metrics:job.metrics,
          postState:job.postState,canRefreshPost:!!job.canRefreshPost,
          postHistory:job.postHistory,canDeleteArchive:!!job.canDeleteArchive,
          parameterChanges:job.parameterChanges,parameterBasis:job.parameterBasis,origin:job.remotePath,
          resultPath:job.resultPath,resultError:job.resultError});
      }
      for (const [ur,runs] of runsBySpeed) {
        const active = runs.find(item=>item.id===jobId) ?? runs.at(-1);
        archivePoints[ur] = {...active,runs};
      }
    }
    archiveRef = ref;
    get('archive-missing').hidden = true;
    renderArchiveTree(name);
    rememberArchive(name, useDefault ? new URLSearchParams({case:name}) : params);
    archiveFrame.title = displayName(name)+' 的归置分类和折合流速详情';
    const query = new URLSearchParams({embedded:'1',ref:archiveRef});
    if (archiveRun) query.set('run',archiveRef);
    else if (archiveExample.id!=='a') query.set('example',archiveExample.id);
    const archiveHash = speed === null ? 'overview' : 'ur='+encodeURIComponent(speedText);
    const target = query.toString()+'#'+archiveHash;
    if (target !== archiveTarget) {
      const sameDocument=live && archiveTarget?.split('#')[0]===query.toString();
      archiveTarget = target;
      archiveFrame.src = '归置分类预览.html?'+target;
      // Fragment navigation does not reload the iframe. Send the selected
      // execution so a different run at this speed cannot keep stale actions.
      if (sameDocument) sendArchiveContext();
    } else {
      sendArchiveContext();
    }
  }

  function sendArchiveContext() {
    if (route !== 'archive' || !archiveRef) return;
    const batch = archiveRun?.batch;
    const name = batch?.name ?? archiveExample.name;
    archiveFrame.contentWindow.postMessage({
      type:'research-archive-context',
      ref:archiveRef,name:displayName(name),batch,speeds:archiveSpeeds,example:archiveExample,
      points:live ? archivePoints : null,
      sweeps:live ? archiveSweeps : [], requestedSweep:app.params.get('job'),
      results:live ? Object.fromEntries(Object.entries(archivePoints).map(([ur,point])=>[ur,point.metrics??{}]))
                   : window.ResearchViews?.archiveResults?.(app,name) ?? {},
      marks:live ? {} : app.state.archiveMarks?.[name] ?? {}
    },(live && location.protocol !== 'file:') ? location.origin : '*');
  }

  function archivePointQuery(speed) {
    const name = archiveRun?.batch.name ?? archiveExample.name;
    const query = new URLSearchParams({case:name});
    if (live) {
      if (speed !== null && archivePoints[speed]) {
        query.set('job',archivePoints[speed].id);
        if (archivePoints[speed].dof!=='fixed') query.set('speed',speed);
      }
      return query;
    }
    const activeJob = archiveRun?.job;
    const job = speed === null || Number(activeJob?.speed) === speed
      ? activeJob : findArchivedJob(name, speed);
    if (job) query.set('job', job.id);
    if (speed !== null) query.set('speed', speed);
    return query;
  }

  function render() {
    let [name, query = ''] = location.hash.slice(1).split('?');
    const next = Object.hasOwn(pages,name) ? name : 'home';
    const changed = !mounted || route !== next;
    if (route === 'archive' && next !== 'archive' && archiveTree.clientHeight > 0) {
      directoryScroll = archiveTree.scrollTop;
      saveDirectory();
    }
    if (next === 'submit') {
      const incoming = new URLSearchParams(query);
      if (incoming.has('program') || incoming.has('previewProgram')) {
        if (!incoming.has('action') && !incoming.has('replace')) submitMemory = query;
      } else if (!query && submitMemory) {
        query = submitMemory;
        try { history.replaceState(null, '', '#submit?' + query); } catch {}
      }
    }
    route = next;
    liveView.toggleAttribute('data-i18n-keep', !['home','submit','compute','tools','storage','calendar'].includes(route));
    app.params = new URLSearchParams(route === 'archive' ? restoreArchiveQuery(query) : query);
    app.setSubmitTarget = q => { submitMemory = q || ''; };
    const note = get('example-note');
    note.hidden = !live || !examplePages.has(route);
    note.hidden ||= route==='post';
    note.textContent = route==='plot' ? '绘图对象来自本机已同步的计算记录。图件仍为演示。'
      : '当前模块提供示例数据。真实任务请在计算调度中查看。';
    document.title = pages[route].label+' · 流体计算工作台';
    get('location').textContent = pages[route].label;
    for (const link of document.querySelectorAll('[data-route]')) {
      if (link.dataset.route===route) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    chartObserver?.disconnect();
    get('archive-view').hidden = route !== 'archive';
    liveView.hidden = route === 'archive';
    if (live && (route === 'bench' || (route === 'submit' && (app.params.has('previewProgram')||app.params.has('program'))))) {
      window.ResourceWorkbench.mount(app, liveView);
    } else if (route === 'archive') showArchive();
    else if (route === 'home') {
      liveView.innerHTML = home();
      const canvas=get('coverage');
      chartObserver = new ResizeObserver(()=>paintCoverage(canvas));
      chartObserver.observe(canvas);
    } else {
      const module = window.ResearchOperations?.[route] ? window.ResearchOperations : window.ResearchViews;
      if (module && typeof module[route] === 'function') {
        liveView.innerHTML = module[route](app);
        module.bind?.(app, route, liveView);
        if (live && route === 'submit') {
          window.ResourceWorkbench.addPrograms(app, liveView);
        }
      }
    }
    if (changed && mounted) {
      window.scrollTo(0,0);
      get('app-content').focus({preventScroll:true});
    }
    if (changed) setMenu(false);
    mounted=true;
  }

  function refreshArchivedPost(point) {
    const state=app.state.liveOperations;
    if (!state?.token || state.disconnected || document.querySelector('.ops-confirm[open]')) return;
    const dialog=document.createElement('dialog');
    dialog.className='ops-confirm';
    dialog.setAttribute('aria-labelledby','refresh-archive-post-title');
    dialog.innerHTML='<form class="stack"><h2 id="refresh-archive-post-title">按原项目刷新</h2>'+
      '<p>对当前计算记录重新运行上次的后处理项目。</p>'+
      '<label><input type="checkbox" name="retainOld" checked> 保留旧结果用于对比，最多两份</label>'+
      '<p role="status" class="muted" hidden></p><div class="row">'+
      '<button type="button" class="btn">返回</button><button type="submit" class="btn primary">开始刷新</button></div></form>';
    document.body.append(dialog);
    const form=dialog.querySelector('form');
    const status=dialog.querySelector('[role=status]');
    const [back,submit]=form.querySelectorAll('button');
    const keep=form.elements.retainOld;
    back.onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    dialog.oncancel=event=>{ if (submit.disabled) event.preventDefault(); };
    form.onsubmit=async event=>{
      event.preventDefault();
      if (submit.disabled) return;
      back.disabled=submit.disabled=keep.disabled=true;
      status.hidden=false;
      status.textContent='正在重新计算并写入 Excel…';
      try {
        const response=await fetch('/api/post-refresh',{
          method:'POST',headers:{'Content-Type':'application/json','X-Platform-Token':state.token},
          body:JSON.stringify({id:point.id,retainOld:keep.checked})
        });
        const result=await response.json();
        if (!response.ok || !result.ok) throw new Error(result.error || '后处理刷新失败');
        dialog.close();
        await window.ResearchOperations.refresh(app,true);
      } catch (error) {
        status.textContent=error.message;
      } finally {
        back.disabled=submit.disabled=keep.disabled=false;
      }
    };
    dialog.showModal();
  }

  window.addEventListener('message', event => {
    if (event.source !== archiveFrame.contentWindow || route !== 'archive' || !archiveRef ||
        (live && location.protocol !== 'file:' && event.origin !== location.origin)) return;
    const data = event.data;
    if (data?.ref!==archiveRef) return;
    if (data?.type === 'research-archive-height' && Number.isFinite(data.height)) {
      archiveFrame.style.height=Math.max(480,Math.min(Math.ceil(data.height),4000))+'px';
    } else if (data?.type === 'research-archive-route' &&
      (data.speed===null || Number.isFinite(data.speed))) {
      archiveFrame.hidden = false;
      const query = archivePointQuery(data.speed);
      if (!archiveRun && archiveExample.id===featuredCase.id && !query.has('job')) query.delete('case');
      const suffix=query.size?'?'+query.toString():'';
      const src=archiveTarget?.split('#')[0];
      if (src) archiveTarget=src+'#'+(data.speed===null?'overview':'ur='+data.speed);
      if (location.hash !== '#archive'+suffix) {
        try {history.replaceState(null,'','#archive'+suffix);}
        catch (error) {
          if (error.name!=='SecurityError') throw error;
        }
      }
      rememberArchive(archiveRun?.batch.name ?? archiveExample.name, query);
      if (data.reveal) window.scrollTo(0,0);
    } else if (live && data?.type==='research-archive-run' && Number.isFinite(data.speed)) {
      const runs=archivePoints[data.speed]?.runs;
      const active=runs?.find(item=>item.id===data.job);
      if (!active) return;
      archivePoints[data.speed]={...active,runs};
      sendArchiveContext();
    } else if (live && data?.type==='research-archive-retry' && Number.isFinite(data.speed)) {
      const point=archivePoints[data.speed];
      if(point?.retryLabel && point.online && point.id===data.jobId)window.ResearchOperations.retrySave(app,point.id);
    } else if (live && data?.type==='research-archive-command'  && Number.isFinite(data.speed)) {
      const point=archivePoints[data.speed];
      const selectedId=new URLSearchParams(location.hash.split('?')[1]).get('job');
      if (!point || point.id!==data.jobId || point.id!==selectedId || !point.online ||
          point.archived || point.historical || !point.pausable) return;
      const allowed=point.status==='计算中' ? ['pause'] : point.status==='已暂停' ? ['resume','finish'] : [];
      if (!allowed.includes(data.command) || (data.command==='finish' && !point.canFinish)) return;
      window.ResearchOperations.confirmCommand(app,{dataset:{jobId:point.id,command:data.command,scope:'point'}});
    } else if (data?.type === 'research-archive-post' && Number.isFinite(data.speed)) {
      const point=archivePoints[data.speed];
      if (live && (point?.id!==data.job || !point?.archived || point.resultsOnly || point.unavailable)) return;
      if (live && data.refresh===true) {
        if (!point.canRefreshPost) return;
        refreshArchivedPost(point);
        return;
      }
      const query = archivePointQuery(data.speed);
      app.navigate('post?'+query);
    } else if (data?.type === 'research-archive-submit' && Number.isFinite(data.speed) &&
      ['continue','restart'].includes(data.action)) {
      if (live) {
        const point=archivePoints[data.speed];
        if (!point?.archived || !point.canReplace || point.resultsOnly || point.id!==data.job) return;
      }
      const query = archivePointQuery(data.speed);
      query.set('action', data.action);
      if(live && archivePoints[data.speed]?.programId)query.set('program',archivePoints[data.speed].programId);
      app.navigate('submit?'+query);
    } else if (live && data?.type==='research-sweep-submit' && ['continue','restart'].includes(data.action)) {
      const run=archiveSweeps.find(item=>item.id===data.job && item.canReplace);
      if(run)app.navigate('submit?'+new URLSearchParams({program:run.programId,job:run.id,action:data.action}));
    } else if (live && data?.type==='research-archive-unavailable' && Number.isFinite(data.speed)) {
      const point=archivePoints[data.speed];
      if (point?.canMarkUnavailable && point.id===data.job) window.ResearchOperations.editUnavailable(app,point.id);
    } else if (live && data?.type==='research-archive-delete' && Number.isFinite(data.speed)) {
      const point=archivePoints[data.speed];
      if (point?.canDeleteArchive && point.id===data.job) {
        window.ResearchOperations.confirmArchiveDelete(app,point.id);
      }
    } else if (live) {
      return;
    } else if (data?.type === 'research-archive-mark' && Number.isFinite(data.speed) &&
      (typeof data.reason==='string' || data.reason===null)) {
      const marks = app.state.archiveMarks ??= {};
      const markKey = archiveRun?.batch.name ?? archiveExample.name;
      const points = marks[markKey] ??= {};
      if (data.reason===null) delete points[data.speed];
      else points[data.speed]=data.reason.slice(0,120);
      window.ResearchOperations.addEvent(app,{
        kind:data.reason===null?'撤销无法计算标记':'标记无法计算',
        name:archiveRun?.batch.name ?? archiveExample.name,
        speed:data.speed,
        text:data.reason || '人工更新工况标记（模拟）。'
      });
      sendArchiveContext();
    }
  });

  archiveFrame.addEventListener('load',sendArchiveContext);
  archiveTree.addEventListener('scroll', () => {
    if (route !== 'archive' || !archiveBrowser.open || !archiveTree.childElementCount) return;
    directoryScroll = archiveTree.scrollTop;
    clearTimeout(saveDirectoryTimer);
    saveDirectoryTimer = setTimeout(saveDirectory, 150);
  }, {passive:true});
  archiveBrowser.addEventListener('toggle', () => {
    if (archiveBrowser.open && route === 'archive') archiveTree.scrollTop = directoryScroll;
    saveDirectory();
  });
  window.addEventListener('pagehide', saveDirectory);
  if(live){
    get('archive-import').parentElement.hidden=false;
    get('archive-import').onclick=()=>window.ResourceWorkbench.importArchive(app);
  }
  get('nav-toggle').addEventListener('click', event => setMenu(event.currentTarget.getAttribute('aria-expanded')!=='true'));
  document.querySelector('.skip').addEventListener('click', event => {event.preventDefault(); get('app-content').focus();});
  window.addEventListener('hashchange',render);
  if (live) get('platform-mode').textContent = window.__DEMO_MOCK__ ? '全模块演示 · 合成数据' : '本机服务 · 有限元 / ERA';
  buildNavigation();
  render();
  window.ResearchOperations.watch(app);
})();
