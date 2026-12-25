(() => {
  "use strict";

  const defaultCase = window.ResearchArchiveCases[0];
  const {live, runSettings} = window.ResearchOperations;
  const projects = [
    {id: "ay", name: "横向位移振幅", description: "均值、半极差与脉动均方根", key: "Ay_max1"},
    {id: "cl", name: "升力系数统计", description: "均值、半极差与去均值最大绝对幅值", key: "Acl_max1"},
    {id: "cd", name: "阻力系数统计", description: "均值、半极差与去均值最大绝对幅值", key: "Acd_bar"},
    {id: "fft", name: "FFT 主频", description: "位移及力系数的频率与振幅", key: "fy_fft"},
    {id: "psd", name: "PSD 频谱", description: "位移及力系数的功率谱密度", key: "fy_psd"},
    {id: "phase", name: "升力–位移相位", description: "包括主频分离时的两个同频相位", key: "Phi_CLY"},
  ];
  const streamwise = {id:"ax", name:"顺流位移振幅", description:"均值、半极差与脉动均方根", key:"Ax_max1"};
  function availableProjects(source) {
    if (source.dof==="fixed") return projects.filter(x=>x.id!=="ay" && x.id!=="phase");
    if (source.dof==="xy") return [streamwise,...projects];
    return otherProjects[source.event] ?? projects;
  }

  function excelOutcome(source) {
    const fields = Object.entries(source.metrics ?? {});
    if (!fields.length) return null;
    const values=fields.map(([key,value])=>{
      const field=availableProjects(source).find(item=>item.key===key);
      return {id:key,key,name:field?.name ?? key,value};
    });
    return {...source,values};
  }
  const otherProjects = {
    SFD: [{id: "residual", name: "基流收敛记录", description: "查看末段残差与收敛情况", key: "Residual_Final", value: "0.000002"},
      {id: "steady", name: "基流时程统计", description: "汇总末段时间窗与平均残差", key: "Residual_Mean", value: "0.000004"}],
    LSA: [{id: "growth", name: "扰动增长率", description: "在选定时间窗内拟合扰动响应", key: "Growth_Rate", value: "-0.016"},
      {id: "frequency", name: "扰动主频", description: "提取扰动响应的主频", key: "Dominant_Frequency", value: "0.142"}],
  };
  const templates = [
    {id: "origin", name: "振幅响应曲线", tool: "Origin", input: "后处理 · 振幅统计"},
    {id: "matlab", name: "主频响应曲线", tool: "MATLAB", input: "后处理 · 主频分析"},
    {id: "flow", name: "流场等值图", tool: "Tecplot → Visio", input: "仓库 · PLT 流场文件"},
  ];
  const categories = [
    {id: "programs", name: "计算主程序", route: "submit", action: "去提交工况"},
    {id: "templates", name: "可复用模板", route: "plot", action: "进入绘图"},
    {id: "scripts", name: "自动化与批处理脚本", route: "post", action: "进入后处理"},
    {id: "code", name: "其他可复用代码"},
  ];
  const assets = {
    programs: [
      {name: "FOM · 横向自由振动", tool: "Fortran / Visual Studio", description: "在提交页指定主机，本机复制工程并填参，工位接收后编译和运行。"},
      {name: "SFD · 稳态基流", tool: "Fortran", description: "计算稳态基流，产物可供 LSA 选用。"},
      {name: "LSA · 线性稳定性分析", tool: "Fortran", description: "选择所需稳态基流后配置线性稳定性计算。"},
    ],
    scripts: [
      {name: "FOM 批量准备与运行", tool: "fom.py / station.py", description: "按折合流速生成工程，传送至工位并监测求解器。", route: "submit", action: "去提交工况"},
      {name: "时程指标批处理", tool: "Python → MATLAB", description: "读取 disp 和 cdcl，提取振幅、主频及相位等结果。"},
      {name: "流场宏", tool: "Tecplot", description: "从仓库中的 PLT 文件制作等值图，供流场绘图模板调用。", route: "plot?template=flow", action: "打开流场模板"},
    ],
    code: [
      {name: "Fortran 参数格式化", tool: "Python", description: "将表单数值写成主程序所需的双精度格式。"},
      {name: "输出目录归类", tool: "Python", description: "按演化方式、自由度和工况参数生成归置路径，固定工况省略质量比。"},
    ],
  };
  const files = [
    {id: "plt-a", speed: "3.8", name: "PART_0010000.plt", type: "PLT · 流场", size: "186 MB", location: "local"},
    {id: "bin-a", speed: "3.8", name: "restart_0010000.bin", type: "BIN · 续算", size: "92 MB", location: "local"},
    {id: "plt-b", speed: "8.1", name: "PART_0010000.plt", type: "PLT · 流场", size: "192 MB", location: "cloud"},
    {id: "bin-b", speed: "8.1", name: "restart_0010000.bin", type: "BIN · 续算", size: "94 MB", location: "local"},
  ];
  const locationLabel = {local: "本地仓库", both: "本地和云端", cloud: "云端归档"};
  const sourceKey = (name, speed, event) => JSON.stringify([name, speed, event]);
  function describeSource({name, displayName, speed, event, run, settings, host}) {
    if (run) return `${speed===''?'固定':'Uᵣ = '+speed} · ${run} · ${settings} · ${displayName ?? name} · ${host}`;
    return name + (event === "FOM" ? " · Uᵣ = " + speed : "");
  }

  function sourceQuery({name, speed, event, jobId}) {
    const params = new URLSearchParams({case: name, event});
    if (event === "FOM" && speed!=='') params.set("speed", speed);
    if (jobId) params.set("job", jobId);
    return params.toString().replaceAll("&", "&amp;");
  }

  function data(app) {
    return app.state.research ??= {
      postSource: live ? null : sourceKey(defaultCase.name, "3.8", defaultCase.event),
      plotSource: live ? null : sourceKey(defaultCase.name, "3.8", defaultCase.event),
      selectedProjects: ["ay", "cl", "fft"],
      outcomes: {},
      template: "origin",
      plotResult: null,
      customTemplates: [],
      proposal: "",
      proposalTitle: "",
      category: "programs",
      assetIndex: 0,
      location: {},
      warehouseFilter: "all",
      warehouseNotice: "",
    };
  }

  function requestedSource(app) {
    const speed = app.params?.get("speed");
    const review = app.state.review;
    const label = app.params?.get("case");
    const legacyId = /^工况\s+([A-I])$/i.exec(label)?.[1].toLowerCase();
    const archive = window.ResearchArchiveCases.find(item => item.name === label || item.id === legacyId);
    const name = archive?.name ?? label ?? (review && Number(review.speed) === Number(speed) ? review.name : defaultCase.name);
    const event = app.params?.get("event") ?? "FOM";
    if (event !== "FOM" ? Object.hasOwn(otherProjects, event) : /^\d+(\.\d+)?$/.test(speed)) {
      return {name, speed, event, jobId: app.params.get("job")};
    }
    return null;
  }

  function dataSources(app) {
    const sources = new Map();
    if (live) {
      const state = app.state.liveOperations;
      if (!state?.token || state.disconnected) return sources;
      const batches = new Map(state.batches.map(batch => [batch.id, batch]));
      const hosts = new Map(state.hosts.map(host => [host.id, host.name]));
      // Only an archived execution may add a source. URL parameters and
      // simulated results can select an existing record, never create one.
      for (const job of app.archiveJobs().reverse()) {
        if (job.resultsOnly || job.unavailable || (app.route==="plot" && job.postState==="待更新")) continue;
        const batch = batches.get(job.batch);
          if (!batch || batch.stages) continue;
        sources.set(job.id, {
          name: job.name, displayName: window.ResearchFom.displayName?.(job.name) ?? job.name,
          speed: job.speed, event: job.event, jobId: job.id,
          run: job.label || (job.execution ? `第 ${job.execution} 次` : "早期记录"),
          dof:batch.dof,evolution:batch.evolution,metrics:job.metrics,resultPath:job.resultPath,resultError:job.resultError,
          settings: runSettings(batch), host: hosts.get(job.host) ?? job.host, batch,
          postState:job.postState, canRefreshPost:!!job.canRefreshPost
        });
      }
      return sources;
    }
    function add({name, speed, event = "FOM", jobId}) {
      if (!name || (event === "FOM" && !/^\d+(\.\d+)?$/.test(String(speed)))) return;
      if (event !== "FOM" && !Object.hasOwn(otherProjects, event)) return;
      const normalized = event === "FOM" ? String(Number(speed)) : null;
      const key = sourceKey(name, normalized, event);
      sources.set(key, {name, speed: normalized, event, jobId: jobId || sources.get(key)?.jobId});
    }
    for (const speed of ["3.8", "6", "8.1"]) add({name: defaultCase.name, speed, event: defaultCase.event});
    for (const outcome of Object.values(data(app).outcomes)) add(outcome);
    for (const job of app.state.operations?.jobs ?? []) {
      if (job.status === "待后处理") add({...job, jobId: job.id});
    }
    if (app.state.review) add(app.state.review);
    const requested = requestedSource(app);
    if (requested) add(requested);
    return sources;
  }

  function takeSpeedParam(app, page, sources) {
    const state = data(app);
    if (live) {
      const params = app.params;
      const field = page + "Source";
      const requested = ["case","job","speed","event"].some(key => params.has(key));
      if (!requested && !sources.size && !app.state.liveOperations?.disconnected) state[field] = null;
      const chosen = requested ? Array.from(sources.values()).find(item =>
        (!params.has("job") || params.get("job") === item.jobId) &&
        (!params.has("case") || params.get("case") === item.name) &&
        (!params.has("event") || params.get("event") === item.event) &&
        (!params.has("speed") || Number(params.get("speed")) === Number(item.speed))
      )?.jobId : state[field] ?? sources.keys().next().value;
      if (!sources.has(chosen)) return null;
      if (page === "plot" && chosen !== state[field]) state.plotResult = null;
      state[field] = chosen;
      return sources.get(chosen);
    }
    const request = requestedSource(app);
    const chosen = request ? sourceKey(request.name, request.event === "FOM" ? String(Number(request.speed)) : null, request.event) : null;
    if (chosen && state[page + "Param"] !== chosen && sources.has(chosen)) {
      state[page + "Source"] = chosen;
    }
    if (!sources.has(state[page + "Source"])) state[page + "Source"] = sources.keys().next().value;
    state[page + "Param"] = chosen;
    return sources.get(state[page + "Source"]);
  }

  function sourceField(app, label, sources, selected) {
    const current = sources.get(selected);
    const options = Array.from(sources, ([key, source]) =>
      `<option value="${app.escape(key)}" ${key === selected ? "selected" : ""}>${app.escape(describeSource(source))}</option>`).join("");
    const summary = live ? (current.displayName ?? current.name) + " · " + current.host : describeSource(current);
    return `<label class="field"><span>${label}</span><select name="source" title="${app.escape(describeSource(current))}">${options}</select></label>
      <p class="muted research-source-summary${live ? ' live-source' : ''}">${app.escape(summary)}</p>`;
  }

  function noSource(app, page, sources) {
    const state = app.state.liveOperations;
    const message = state?.disconnected ? "本机服务连接中断，正在重新连接。"
      : !state?.token ? "正在读取归置记录…"
      : sources.size ? "选定的计算记录已不可用，请重新选择。"
      : "暂无可用的计算记录。计算完成并同步 disp 和 cdcl 后，对象会自动出现在这里。";
    return `<header class="page-head"><h1>${page === "post" ? "后处理" : "绘图"}</h1></header>
      <section class="panel stack" role="status"><p>${message}</p>
      <div class="row">${live && page==="post"?'<a class="btn primary" href="#post">返回批量选择</a>':
        sources.size?'<button class="btn primary" data-choose-source>重新选择</button>':''}
      <a class="btn" href="#compute">查看计算调度</a><a class="btn" href="#storage">查看同步状态</a></div></section>`;
  }

  function changeSource(app, page, key) {
    const state = data(app);
    state[page + "Source"] = key;
    if (page === "plot") state.plotResult = null;
    if (live) {
      const params = new URLSearchParams({job:key});
      if (page === "plot" && app.params.has("template")) params.set("template",app.params.get("template"));
      history.replaceState(null, "", "#" + page + "?" + params);
    }
    app.render();
  }

  function post(app) {
    if (live) return livePost(app);
    const state = data(app);
    const sources = dataSources(app);
    const source = takeSpeedParam(app, "post", sources);
    if (!source) return noSource(app, "post", sources);
    const outcome = state.outcomes[state.postSource];
    const items = availableProjects(source);
    const showArchiveDetail = source.event === "FOM" &&
      (source.jobId || window.ResearchArchiveCases.some(example => example.name === source.name));
    return `
      <header class="page-head">
        <div><p class="eyebrow">分析结果</p><h1>后处理</h1><p class="muted">检查原始时程，确认计算结果符合预期，再选择本次要分析的项目。</p></div>
        <a class="btn quiet" href="#archive${showArchiveDetail ? "?" + sourceQuery(source) : ""}">${showArchiveDetail ? "查看原始时程" : "查看时程示例"} ↗</a>
      </header>
      <div class="grid cols-2">
        <form class="panel stack" id="post-form">
          <div class="panel-head"><h2>选择后处理项目</h2><span class="pill">由你提交</span></div>
          ${sourceField(app, "处理对象", sources, state.postSource)}
          <div class="list research-choices">
            ${items.map(project => `
              <label class="research-choice">
                <input type="checkbox" name="project" value="${project.id}" ${state.selectedProjects.includes(project.id) ? "checked" : ""}>
                <span><strong>${project.name}</strong><small class="muted">${project.description}</small></span>
              </label>`).join("")}
          </div>
          <div class="row"><button type="submit" class="btn primary">提交后处理（模拟）</button>
            <span class="muted" id="post-error" role="status"></span></div>
        </form>
        <section class="panel stack">
          <div class="panel-head"><h2>后处理结果</h2><span class="pill">${outcome ? live?"Excel · "+outcome.values.length+" 项":"示例已完成" : "等待提交"}</span></div>
          ${live && source.resultPath ? '<p class="muted" style="overflow-wrap:anywhere;font-size:13px">'+app.escape(source.resultPath)+'</p>' : ''}
          ${outcome ? `
            <p class="muted">${app.escape(describeSource(outcome))}${!live && outcome.event === "FOM" ? " · Python → MATLAB" : ""}</p>
            <div class="table-wrap"><table class="table">
              <thead><tr>${live?'':'<th>处理项目</th>'}<th>主要输出字段</th><th>${live?'数值':'示例数值'}</th></tr></thead>
              <tbody>${outcome.values.map(item => `<tr>${live?'':'<th scope="row">'+app.escape(item.name)+'</th>'}<td class="mono">${app.escape(item.key)}</td><td class="mono">${app.escape(item.value)}</td></tr>`).join("")}</tbody>
            </table></div>
            <div class="row"><a class="btn primary" href="#plot?${sourceQuery(outcome)}">选择数据与画法</a></div>`
            : `<div class="empty">提交后，可在这里查看已处理项目及其结果。</div>`}
        </section>
      </div>`;
  }

  function livePostState(app) {
    return data(app).livePost ??= {
      batch:{query:"", mode:"unprocessed", selected:new Set(), branches:new Map(), projects:new Set(["ay","cl","fft"]),
             start:"", end:"", retainOld:true},
      drafts:new Map(),
      run:null
    };
  }

  function singleDraft(state, source) {
    if (!state.drafts.has(source.jobId)) {
      state.drafts.set(source.jobId, {
        projects:new Set(["ay","cl","fft"]), start:"", end:"", retainOld:true
      });
    }
    return state.drafts.get(source.jobId);
  }

  const slot = source => source.speed==="" ? "固定" : "Uᵣ = "+source.speed;
  const isStale = source => source.postState==="待更新";
  const hasResults = source => source.resultPath || Object.keys(source.metrics ?? {}).length > 0;
  const isDirectPost = app => ["case","job","speed","event"].some(key=>app.params.has(key));

  function projectFields(draft, eligible) {
    return [streamwise,...projects].map(project=>{
      const disabled = !eligible.has(project.id);
      return `<label class="research-choice post-project ${disabled?'muted':''}">
        <input type="checkbox" name="project" value="${project.id}" ${disabled?'disabled':''}
          ${!disabled&&draft.projects.has(project.id)?'checked':''}>
        <span><strong>${project.name}</strong><small class="muted">${project.description}</small></span></label>`;
    }).join("");
  }

  function timeWindowFields(app,draft,single=null) {
    const defaults=single?.metrics?.Analysis_Time_Start!=null ? "原表时段" :
      single?.dof==="fixed" || ["up","down"].includes(single?.evolution) ? "完整时程" : single ? "后半段" : "每份记录的默认时段";
    return `<details ${draft.start||draft.end?'open':''}><summary>分析时段 · ${defaults}</summary>
      <div class="grid cols-2 post-time"><label class="field">起始时刻<input name="start" type="number" step="any" min="0" value="${app.escape(draft.start)}"></label>
      <label class="field">终止时刻<input name="end" type="number" step="any" min="0" value="${app.escape(draft.end)}"></label></div>
      <small class="muted">两项均留空时使用默认时段。批量填写的时段适用于所有选中的记录。</small></details>`;
  }

  const retainOldField = retainOld => `<label class="research-choice post-retain">
    <input type="checkbox" name="retainOld" ${retainOld?'checked':''}>
    <span><strong>保留旧结果用于对比</strong><small class="muted">每份工况最多保留两份旧结果。取消勾选会在新结果写入成功后覆盖旧结果。</small></span>
    </label>`;

  function postRunSummary(app, run) {
    if (!run) return "";
    if (run.busy) return `<p>正在处理第 ${Math.min(run.finished+1,run.count)} / ${run.count} 份记录</p>`;
    const details=run.errors.length ? `<details open><summary>查看失败原因</summary><ul class="post-errors">
      ${run.errors.map(error=>`<li><strong>${app.escape(error.label)}</strong><span>${app.escape(error.message)}</span></li>`).join("")}</ul></details>` : "";
    return `<p>本次处理完成 · ${run.finished-run.errors.length} 份已保存${run.errors.length ? " · "+run.errors.length+" 份失败" : ""}</p>${details}`;
  }

  function livePost(app) {
    const sources=dataSources(app);
    const platform=app.state.liveOperations;
    if (!platform?.token || platform.disconnected || isDirectPost(app) && !sources.size) return noSource(app,"post",sources);
    const state=livePostState(app);
    if (!isDirectPost(app)) return livePostBatch(app,state);
    const source=takeSpeedParam(app,"post",sources);
    return source ? livePostSingle(app,state,source) : noSource(app,"post",sources);
  }

  function livePostSingle(app,state,source) {
    const draft=singleDraft(state,source);
    const stale=isStale(source);
    const canRefresh=stale && source.canRefreshPost;
    const run=state.run?.id===source.jobId ? state.run : null;
    const preferred=canRefresh && app.params.get("refresh")==="1";
    const outcome=excelOutcome(source);
    const archive=`#archive?${sourceQuery(source)}`;
    return `<header class="page-head"><div><h1>后处理</h1><p class="muted">当前处理一份归置记录。</p></div>
      <a href="#post" class="btn">选择批量对象</a></header>
      <div class="grid cols-2 post-workspace">
        <form class="panel stack" id="post-form" data-post-single="${app.escape(source.jobId)}">
          <div class="panel-head"><h2>处理对象</h2>${stale?'<span class="pill warning">待更新</span>':''}</div>
          <div class="post-record"><strong>${app.escape(slot(source)+" · "+source.run)}</strong>
            <span>${app.escape(source.displayName)}</span>
            <small class="muted">${app.escape(source.settings+" · "+source.host)}</small>
            <a href="${archive}">查看归置详情与时程</a></div>
          <fieldset class="post-controls stack" ${state.run?.busy||source.resultError&&!stale?'disabled':''}>
            ${stale?retainOldField(draft.retainOld):''}
            ${canRefresh?`<div class="post-refresh">
              <p>沿用上次的处理项目和分析时段，用本次计算结果重新生成指标。</p>
              <button type="button" data-post-refresh class="btn ${preferred?'primary':''}">按上次项目刷新</button>
              </div>`:''}
            <details class="post-project-config" ${preferred?'':'open'}><summary>${stale?"重新规划后处理项目":"选择后处理项目"}</summary>
            <div class="stack">
              ${timeWindowFields(app,draft,source)}
              <div class="list research-choices">${projectFields(draft,new Set(availableProjects(source).map(item=>item.id)))}</div>
              <div class="row"><button type="submit" class="btn ${preferred?'':'primary'}">提交后处理</button></div>
            </div></details>
          </fieldset>
          <p class="muted" id="post-error" role="status">${app.escape(source.resultError||"")}</p>
          <div data-post-progress aria-live="polite">${postRunSummary(app,run)}</div>
        </form>
        <section class="panel stack">
          <div class="panel-head"><h2>${stale?"上次后处理结果":"后处理结果"}</h2>
            ${outcome?`<span class="pill ${stale?'warning':''}">${stale?"待更新 · 上次结果":outcome.values.length+" 项"}</span>`:''}</div>
          ${source.resultPath?`<small class="muted post-result-path">${app.escape(source.resultPath)}</small>`:''}
          ${outcome?`<div class="table-wrap"><table class="table"><thead><tr><th>输出字段</th><th>数值</th></tr></thead>
            <tbody>${outcome.values.map(item=>`<tr><td class="mono">${app.escape(item.key)}</td><td class="mono">${app.escape(item.value)}</td></tr>`).join("")}
            </tbody></table></div>
            ${stale?'':`<div class="row"><a class="btn" href="#plot?${sourceQuery(outcome)}">使用结果绘图</a></div>`}`
            :`<div class="empty">提交后可查看已处理项目和结果。</div>`}
        </section>
      </div>`;
  }

  function livePostBatch(app,state) {
    const batch=state.batch;
    const modes={unprocessed:"未处理",stale:"待更新",all:"全部"};
    return `<header class="page-head"><div><h1>后处理</h1><p class="muted">勾选分类或单份记录，然后统一提交所选项目。</p></div>
      <a href="#archive" class="btn quiet">打开归置分类</a></header>
      <form id="post-form" class="grid cols-2 post-workspace" data-post-batch>
        <section class="panel stack">
          <div class="panel-head"><h2>处理对象</h2></div>
          <fieldset class="post-controls" ${state.run?.busy?'disabled':''}>
            <div class="post-filters"><label class="field">处理状态<select name="mode">
              ${Object.entries(modes).map(([key,label])=>`<option value="${key}" ${key===batch.mode?'selected':''}>${label}</option>`).join("")}</select></label>
              <label class="field">筛选条件（选填）<input name="query" type="search" value="${app.escape(batch.query)}"
                placeholder="例如 35K m=3 7.8"></label></div>
            <div class="row post-selection"><span data-post-selection aria-live="polite"></span>
              <button type="button" class="btn quiet" data-post-clear>清空勾选</button></div>
            <div data-post-tree class="post-tree" aria-label="按分类勾选工况"></div>
          </fieldset>
        </section>
        <section class="panel stack">
          <div class="panel-head"><h2>批量处理项目</h2></div>
          <p class="muted">混合选择不同自由度时，可提交共有的处理项目。</p>
          <fieldset class="post-controls stack" ${state.run?.busy?'disabled':''}>
            ${timeWindowFields(app,batch)}
            <div class="list research-choices" data-post-projects></div>
            <div data-post-retain hidden>${retainOldField(batch.retainOld)}</div>
            <div class="row"><button type="submit" class="btn primary" disabled>提交后处理</button></div>
          </fieldset>
          <p class="muted" id="post-error" role="status"></p>
          <div data-post-progress aria-live="polite">${postRunSummary(app,state.run?.id==="batch"?state.run:null)}</div>
        </section>
      </form>`;
  }

  function buildPostTree(sources) {
    const makeNode=(label,path)=>({label,path:JSON.stringify(path),children:new Map(),leaves:[],ids:[]});
    const root=makeNode("全选当前匹配",[]);
    root.ids=sources.map(source=>source.jobId);
    for (const source of sources) {
      let parent=root;
      const labels=window.ResearchOperations.classificationPath(source.batch);
      const path=[];
      for (const label of labels) {
        path.push(label);
        if (!parent.children.has(label)) parent.children.set(label,makeNode(label,path));
        parent=parent.children.get(label);
        parent.ids.push(source.jobId);
      }
      parent.leaves.push(source);
    }
    return root;
  }

  function bindLivePost(app,root) {
    const form=root.querySelector("#post-form");
    if (!form) return;
    const state=livePostState(app);
    const sources=dataSources(app);
    const single=sources.get(form.dataset.postSingle);
    const draft=single ? singleDraft(state,single) : state.batch;
    const postError=form.querySelector("#post-error");
    form.addEventListener("input",event=>{
      const {name,value}=event.target;
      if (name==="start" || name==="end") draft[name]=value;
    });
    form.addEventListener("change",event=>{
      const {name,value,checked}=event.target;
      if (name==="project") {
        if (checked) draft.projects.add(value);
        else draft.projects.delete(value);
      } else if (name==="retainOld") draft.retainOld=checked;
    });
    const selected=single ? ()=>[single] : bindPostTree(app,form,sources,draft,state);
    function submit(refresh=false) {
      if (state.run?.busy) return;
      const objects=selected();
      const projectIds=new FormData(form).getAll("project");
      if (!objects.length || !refresh && !projectIds.length) {
        postError.textContent="请先勾选处理对象和至少一项处理项目。";
        return;
      }
      if (!refresh && (Boolean(draft.start)!==Boolean(draft.end) ||
          draft.start!=="" && Number(draft.end)<=Number(draft.start))) {
        postError.textContent="请同时填写起止时刻，并确保终止时刻晚于起始时刻。";
        return;
      }
      executePost(app,state,objects,draft,projectIds,refresh,single?.jobId ?? "batch");
    }
    form.addEventListener("submit",event=>{ event.preventDefault(); submit(); });
    form.querySelector("[data-post-refresh]")?.addEventListener("click",()=>submit(true));
  }

  function bindPostTree(app,form,sources,draft,state) {
    const container=form.querySelector("[data-post-tree]");
    let matches=[], tree;
    const nodes=new Map();
    const inputs=form.elements;
    const selected=()=>matches.filter(source=>draft.selected.has(source.jobId));

    function renderNode(node, depth=0) {
      nodes.set(node.path,node);
      const expanded=draft.branches.get(node.path) ?? (depth<2 || node.children.size===1);
      const prefix=depth===0?"":`<button type="button" class="post-fold" data-post-fold="${app.escape(node.path)}"
        aria-expanded="${expanded}" aria-label="${app.escape((expanded?"折叠":"展开")+" "+node.label)}">
        ${expanded?"▾":"▸"}</button>`;
      const row=`<div class="post-node">${prefix}
        <label><input type="checkbox" data-post-branch="${app.escape(node.path)}">
          <span>${app.escape(node.label)}</span><small>${node.ids.length}</small></label></div>`;
      if (!expanded) return row;
      const children=[...node.children.values()].sort((left,right)=>left.label.localeCompare(right.label,"zh-CN",{numeric:true}));
      const leaves=[...node.leaves].sort((left,right)=>Number(left.speed)-Number(right.speed) || left.run.localeCompare(right.run,"zh-CN",{numeric:true}));
      return row+`<ul class="post-children">${children.map(child=>`<li>${renderNode(child,depth+1)}</li>`).join("")}${
        leaves.map(source=>`<li class="post-node post-leaf"><label><input type="checkbox" data-post-leaf="${app.escape(source.jobId)}">
          <span><strong>${app.escape(slot(source))}</strong><small>${app.escape(source.run+" · "+source.settings+" · "+source.host)}</small></span></label>
          ${isStale(source)?'<span class="pill warning">待更新</span>':''}</li>`).join("")}</ul>`;
    }

    function updateSelection(rebuildProjects=true) {
      for (const input of container.querySelectorAll("[data-post-branch]")) {
        const {ids}=nodes.get(input.dataset.postBranch);
        const count=ids.reduce((sum,id)=>sum+Number(draft.selected.has(id)),0);
        input.checked=count===ids.length;
        input.indeterminate=count>0 && count<ids.length;
      }
      for (const input of container.querySelectorAll("[data-post-leaf]")) {
        input.checked=draft.selected.has(input.dataset.postLeaf);
      }
      const objects=selected();
      form.querySelector("[data-post-selection]").textContent=`已选 ${objects.length} 份 · 匹配 ${matches.length} 份`;
      form.querySelector("[data-post-clear]").disabled=!objects.length;
      if (rebuildProjects) {
        const eligible=new Set(objects.length?availableProjects(objects[0]).map(project=>project.id):[]);
        for (const source of objects.slice(1)) {
          const permitted=new Set(availableProjects(source).map(project=>project.id));
          for (const id of eligible) if (!permitted.has(id)) eligible.delete(id);
        }
        form.querySelector("[data-post-projects]").innerHTML=projectFields(draft,eligible);
      }
      form.querySelector("[data-post-retain]").hidden=!objects.some(isStale);
      form.querySelector("button[type=submit]").disabled=state.run?.busy || !objects.length ||
        !form.querySelector("input[name=project]:checked:not(:disabled)");
    }

    function draw() {
      nodes.clear();
      container.innerHTML=matches.length?renderNode(tree):
        '<p class="muted post-tree-empty">当前条件下没有可选的归置记录。</p>';
      updateSelection();
    }

    function applyFilter() {
      const terms=draft.query.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
      matches=[...sources.values()].filter(source=>{
        if (source.resultError && !isStale(source) || draft.mode==="stale" && !isStale(source) ||
            draft.mode==="unprocessed" && (hasResults(source) || isStale(source))) return false;
        const text=describeSource(source).normalize("NFKC").toLowerCase().replace(/\s/g,"");
        return terms.every(term=>text.includes(term));
      });
      const visible=new Set(matches.map(source=>source.jobId));
      for (const id of draft.selected) if (!visible.has(id)) draft.selected.delete(id);
      tree=buildPostTree(matches);
      draw();
    }
    inputs.query.addEventListener("input",()=>{ draft.query=inputs.query.value; applyFilter(); });
    inputs.mode.addEventListener("change",()=>{ draft.mode=inputs.mode.value; applyFilter(); });
    form.querySelector("[data-post-clear]").addEventListener("click",()=>{
      draft.selected.clear();
      updateSelection();
    });
    container.addEventListener("click",event=>{
      const button=event.target.closest("[data-post-fold]");
      if (!button) return;
      const path=button.dataset.postFold;
      draft.branches.set(path,button.getAttribute("aria-expanded")!=="true");
      draw();
      Array.from(container.querySelectorAll("[data-post-fold]")).find(item=>item.dataset.postFold===path)?.focus();
    });
    form.addEventListener("change",event=>{
      const {dataset,checked,name}=event.target;
      if (dataset.postLeaf) {
        if (checked) draft.selected.add(dataset.postLeaf);
        else draft.selected.delete(dataset.postLeaf);
        updateSelection();
      } else if (dataset.postBranch) {
        for (const id of nodes.get(dataset.postBranch).ids) {
          if (checked) draft.selected.add(id);
          else draft.selected.delete(id);
        }
        updateSelection();
      } else if (name==="project") updateSelection(false);
    });
    applyFilter();
    return selected;
  }

  async function executePost(app,state,sources,draft,projectsToRun,refresh, id) {
    const run=state.run={id,count:sources.length,finished:0,errors:[],busy:true};
    const options={retainOld:draft.retainOld};
    if (!refresh) Object.assign(options,{projects:projectsToRun,start:draft.start,end:draft.end});
    app.render();
    for (const source of sources) {
      try {
        const response=await fetch(refresh?"/api/post-refresh":"/api/post",{
          method:"POST",headers:{"Content-Type":"application/json","X-Platform-Token":app.state.liveOperations.token},
          body:JSON.stringify({id:source.jobId,...options})
        });
        const result=await response.json();
        if (!response.ok || !result.ok) throw new Error(result.error || "后处理未完成");
        state.batch.selected.delete(source.jobId);
      } catch (error) {
        run.errors.push({label:describeSource(source),message:error.message});
      } finally {
        run.finished++;
      }
      const mounted=document.querySelector("#post-form");
      const notice=mounted?.querySelector("[data-post-progress]");
      if (notice && (id==="batch"?mounted.hasAttribute("data-post-batch"):mounted.dataset.postSingle===id)) {
        notice.innerHTML=postRunSummary(app,run);
      }
    }
    await window.ResearchOperations.refresh(app,true);
    run.busy=false;
    if (app.route==="post") app.render();
  }

  function availableTemplates(state) { return [...templates, ...state.customTemplates]; }
  function plottingInputs(source, template, outcome) {
    if (template === "flow") return [{id: "plt", name: "PLT 流场示意切片"}];
    const fallback = otherProjects[source.event] ?? (template === "origin" ? projects.slice(0,3) : projects.slice(3));
    if (outcome?.values.length) return outcome.values;
    return fallback.map(item => ({...item, name: item.name + "（示例数据）"}));
  }

  function plot(app) {
    const state = data(app);
    const sources = dataSources(app);
    const source = takeSpeedParam(app, "plot", sources);
    if (!source) return noSource(app, "plot", sources);
    const inLink = app.params?.get("template");
    const available = availableTemplates(state);
    if (inLink && state.templateParam !== inLink && available.some(item => item.id === inLink)) state.template = inLink;
    state.templateParam = inLink;
    const item = available.find(option => option.id === state.template);
    const isProposal = state.template === "proposal";
    const result = state.plotResult;
    const inputs = plottingInputs(source, state.template, live ? excelOutcome(source) : state.outcomes[state.plotSource]);
    return `
      <header class="page-head">
        <div><p class="eyebrow">图件制作</p><h1>绘图</h1><p class="muted">选定数据与模板后再生成图件。探索新画法时，可先记下拟交给本地 AI 的要求。</p></div>
        <a href="#bench" class="btn quiet">打开工作台 ↗</a>
      </header>
      <div class="grid cols-2">
        <form class="panel stack" id="plot-form">
          <div class="panel-head"><h2>配置图件</h2></div>
          ${sourceField(app, "绘图对象", sources, state.plotSource)}
          <label class="field"><span>绘图模板</span>
            <select name="template">${available.map(option => `<option value="${app.escape(option.id)}" ${state.template === option.id ? "selected" : ""}>${app.escape(option.name)} · ${app.escape(option.tool)}</option>`).join("")}
            <option value="proposal" ${isProposal ? "selected" : ""}>新画法 · 本地 AI 协作</option></select>
          </label>
          ${isProposal ? `
            <label class="field"><span>方案名称</span><input name="title" value="${app.escape(state.proposalTitle)}" maxlength="48" placeholder="例如 升力与位移联合对比" required></label>
            <label class="field"><span>绘图要求</span><textarea name="proposal" rows="4" maxlength="500" placeholder="例如 使用同一时间窗口对比两条曲线" required>${app.escape(state.proposal)}</textarea></label>`
            : `
              <label class="field"><span>数据项目</span><select name="input">
                ${inputs.map(option => `<option value="${app.escape(option.id)}" ${option.id === state.plotInput ? "selected" : ""}>${app.escape(option.name)}</option>`).join("")}
              </select></label>
              <p class="muted">${app.escape(item?.input ?? "")}${item?.id === "flow" ? "，可在仓库查看本地可用性。" : ""}</p>`}
          <div class="row"><button type="submit" class="btn primary">${isProposal ? "保存方案草稿" : "生成示意图"}</button></div>
        </form>
        <section class="panel stack">
          <div class="panel-head"><h2>${result?.draft ? "方案草稿" : "预览图件"}</h2>${result ? '<span class="pill">示意</span>' : ""}</div>
          ${result?.draft ? `
            <div><h3>${app.escape(result.title)}</h3><p class="research-proposal">${app.escape(result.proposal)}</p></div>
            <div class="row"><button type="button" class="btn primary" id="save-template" ${result.saved ? "disabled" : ""}>${result.saved ? "已保存到工作台" : "保留为工作台模板（模拟）"}</button></div>`
            : result ? `
            <div><h3>${app.escape(result.title)}</h3><p class="muted">${app.escape(describeSource(result))} · ${app.escape(result.tool)} · ${app.escape(result.input)}</p></div>
            <canvas id="plot-sample" class="research-chart" role="img" aria-label="${app.escape(result.title)}的示意图"></canvas>
            <div class="row"><button class="btn quiet" type="button" id="export-plot" ${result.exported ? "disabled" : ""}>${result.exported ? "导出已记录" : "模拟导出"}</button>
              <span class="muted" role="status">${result.exported ? "图件导出已记入日志（模拟）" : ""}</span></div>`
            : `<div class="empty">选择模板生成示意图，或记录一份新的绘图方案。</div>`}
        </section>
      </div>`;
  }

  function bench(app) {
    const state = data(app);
    const category = categories.find(item => item.id === state.category);
    const available = state.category === "templates"
      ? availableTemplates(state).map(item => ({...item, description: item.input, route: "plot?template=" + item.id}))
      : assets[state.category];
    const selected = available[state.assetIndex] ?? available[0];
    const target = selected.route ?? category.route;
    return `
      <header class="page-head">
        <div><p class="eyebrow">资源管理</p><h1>工作台</h1><p class="muted">集中查看主程序、绘图模板、自动化脚本和常用代码。</p></div>
      </header>
      <div class="row research-tabs" role="group" aria-label="工作台资源类型">
        ${categories.map(item => `<button type="button" class="btn ${item.id === category.id ? "primary" : "quiet"}"
          data-bench-category="${item.id}" aria-pressed="${item.id === category.id}">${item.name}</button>`).join("")}
      </div>
      <div class="grid cols-2 research-modules">
        <section class="panel stack"><div class="panel-head"><h2>${category.name}</h2></div>
          <div class="list">${available.map((item, index) => `
            <button type="button" class="research-resource ${item === selected ? "selected" : ""}" data-asset-index="${index}" aria-pressed="${item === selected}">
              <strong>${app.escape(item.name)}</strong><span class="muted">${app.escape(item.tool)}</span>
            </button>`).join("")}</div>
        </section>
        <section class="panel stack">
          <div class="panel-head"><h2>${app.escape(selected.name)}</h2><span class="pill">${app.escape(selected.tool)}</span></div>
          <p class="muted research-proposal">${app.escape(selected.description)}</p>
          ${target ? `<div class="row"><a class="btn primary" href="#${app.escape(target)}">${app.escape(selected.action ?? category.action)} ↗</a></div>` : ""}
        </section>
      </div>`;
  }

  function storage(app) {
    const state = data(app);
    const rows = files.filter(file => state.warehouseFilter === "all" || state.warehouseFilter === file.speed);
    return `
      <header class="page-head">
        <div><p class="eyebrow">资源管理</p><h1>仓库</h1><p class="muted">沿用归置分类的路径查看 PLT 流场文件与 BIN 续算文件。</p></div>
        <a class="btn quiet" href="#archive">查看归置分类 ↗</a>
      </header>
      <div class="panel stack">
        <div class="panel-head"><h2>${app.escape(defaultCase.name)}</h2><span class="pill">文件位置演示</span></div>
        <p class="muted">${app.escape(defaultCase.fluid)}</p>
        <p class="muted">位移和力系数等主要数据保存在工况目录。长期存放的 PLT 和 BIN 可在确认云端归档后清理本地副本。</p>
        <label class="field research-filter"><span>折合流速</span><select id="warehouse-filter">
          ${[["all", "全部流速"], ["3.8", "Uᵣ = 3.8"], ["8.1", "Uᵣ = 8.1"]].map(([key, name]) => `<option value="${key}" ${state.warehouseFilter === key ? "selected" : ""}>${name}</option>`).join("")}
        </select></label>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>文件</th><th>折合流速</th><th>类别</th><th>占用</th><th>位置</th><th>模拟操作</th></tr></thead>
          <tbody>${rows.map(file => {
            const location = state.location[file.id] ?? file.location;
            const action = {local: "上传云端", both: "清理本地", cloud: "取回本地"}[location];
            return `<tr><th scope="row" class="mono">${file.name}</th><td>${file.speed}</td><td>${file.type}</td><td>${file.size}</td><td><span class="pill">${locationLabel[location]}</span></td>
              <td><button class="btn quiet" type="button" data-warehouse-file="${file.id}">${action}</button></td></tr>`;
          }).join("")}</tbody>
        </table></div>
        <p role="status" class="muted">${app.escape(state.warehouseNotice)}</p>
      </div>`;
  }

  function drawPlot(canvas, result) {
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const width = bounds.width;
    const height = bounds.height;
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    const context = canvas.getContext("2d");
    context.scale(density, density);
    context.fillStyle = "#f5faf7";
    context.fillRect(0, 0, width, height);
    if (result.id === "flow") {
      const step = 4;
      for (let x = 0; x < width; x += step) {
        for (let y = 0; y < height; y += step) {
          const trail = Math.max(0, x / width - .18);
          const band = y / height - .5 - .21 * Math.sin(trail * 18);
          const field = Math.exp(-band * band * 23) * Math.min(trail * 2.5, .9);
          context.fillStyle = `hsl(${170 - field * 118}, ${34 + field * 44}%, ${38 + field * 29}%)`;
          context.fillRect(x, y, step, step);
        }
      }
      context.fillStyle = "#f3f8f4";
      context.beginPath();
      context.arc(width * .2, height * .5, height * .095, 0, Math.PI * 2);
      context.fill();
      return;
    }
    const left = 52, right = width - 16, top = 20, bottom = height - 45;
    const isFrequency = result.id === "matlab";
    context.font = "12px system-ui";
    context.fillStyle = "#52665e";
    context.strokeStyle = "#cbdcd3";
    for (let index = 0; index <= 4; index++) {
      const y = bottom - (bottom - top) * index / 4;
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
      context.fillText((index * (isFrequency ? .05 : .1)).toFixed(2), 13, y + 4);
    }
    for (const speed of [2, 4, 6, 8, 10, 12]) {
      const x = left + (right - left) * (speed - 2) / 10;
      context.fillText(String(speed), x - 4, bottom + 19);
    }
    context.fillText("折合流速 Uᵣ", (left + right) / 2 - 28, bottom + 36);
    const sample = speed => isFrequency ? .5 + .32 / (1 + Math.exp(1.4 * (7.4 - speed)))
      : .14 + .68 * Math.exp(-((speed - 6.8) ** 2) / 5.7);
    const coordinate = speed => [left + (right - left) * (speed - 2) / 10, bottom - (bottom - top) * sample(speed)];
    context.strokeStyle = "#1a7b69";
    context.lineWidth = 2;
    context.beginPath();
    for (let index = 0; index <= 60; index++) {
      const [x, y] = coordinate(2 + index / 6);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    if (Number(result.speed) >= 2 && Number(result.speed) <= 12) {
      const [x, y] = coordinate(Number(result.speed));
      context.fillStyle = "#dc9650";
      context.beginPath();
      context.arc(x, y, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  const reynoldsFields = [
    ["re", "零剪切雷诺数", "Re₀", 30],
    ["cu", "Carreau 数", "Cu", 30, true],
    ["n", "幂律指数", "n", 0.6],
    ["beta", "黏度比", "β = μ∞ / μ₀", 0.0625, true],
    ["a", "Yasuda 参数", "a", 2]
  ];

  function characteristicReynolds({re, cu, n, beta, a}) {
    // Evaluate log(1 + Cu^a) without overflowing the intermediate power.
    const x = a * Math.log(cu);
    const logBase = Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
    const viscosity = n === 1 || beta === 1 || cu === 0 ? 1 :
      beta + (1 - beta) * Math.exp((n - 1) * (logBase / a));
    return {viscosity, reynolds: re / viscosity};
  }

  const surfaceColors = ["#4663ac", "#0b86a2", "#088061", "#8158a5", "#b14c65", "#8d7725"];
  const reText = (n, digits = 6) => String(Number(n.toPrecision(digits)));
  const limit = (n, min, max) => Math.min(max, Math.max(min, n));

  const sameModel = (p,q) => p.beta === q.beta && p.a === q.a;
  const samePoint = (p,q) => sameModel(p,q) && p.n === q.n && p.cu === q.cu && p.re === q.re;
  const signedRe = d => (d > 0 ? "+" : "") + reText(d);
  // Compare at identical n and Cu. Treat only floating-point roundoff as equality.
  function reComparison(p, reference) {
    if (!reference) return null;
    const raw = p.reynolds - reference;
    const delta = Math.abs(raw) <= 8 * Number.EPSILON * Math.max(reference,p.reynolds) ? 0 : raw;
    const side = delta > 0 ? "上方" : delta < 0 ? "下方" : "面上";
    const color = delta > 0 ? "#b54815" : delta < 0 ? "#2259a6" : "#087862";
    return {delta, side, color, re0:delta*p.viscosity, percent:delta/reference*100};
  }

  // Invert the same calculator at constant Re_char. Sample Cu more densely
  // around zero where the viscosity changes rapidly.
  function reynoldsSpace(p, levels, marked = []) {
    const pins = marked.filter(q => sameModel(p,q) && !samePoint(p,q));
    const n0 = Math.min(.2, p.n,...pins.map(q=>q.n)), n1 = Math.max(1, p.n,...pins.map(q=>q.n));
    const cuMax = Math.max(80, p.cu,...pins.map(q=>q.cu));
    const viscosity = (x, y) => characteristicReynolds({...p, n:n0 + x * (n1 - n0), cu:y * cuMax}).viscosity;
    const maxMu = Math.max(1, viscosity(0,1), viscosity(1,1));
    const minMu = Math.min(1, viscosity(0,1), viscosity(1,1));
    const peak = Math.max(p.re, ...pins.map(q=>q.re), ...levels.map(l => l.value * maxMu));
    const step = 10 ** Math.floor(Math.log10(peak / 4));
    const reMax = 4 * Math.ceil(peak / 4 / step) * step;
    if (!(minMu > 0 && reMax > 0 && Number.isFinite(reMax))) return null;
    const grid = Array.from({length:41}, (_, i) => Array.from({length:49}, (_, j) => {
      const x = i / 40, y = (j / 48) ** 2;
      return [x, y, viscosity(x, y)];
    }));
    const coords = q => [(q.n - n0) / (n1 - n0), q.cu / cuMax, q.re / reMax];
    return {n0, n1, cuMax, reMax, grid, levels, viscosity, params:p,
      current:coords(p), pins:pins.map(q => ({params:q, coords:coords(q)}))};
  }

  const toolKey = name => "research.tools." + (live ? "live." : "demo.") + name + ".v1";
  function readTool(name) {
    try { return JSON.parse(localStorage.getItem(toolKey(name))); }
    catch { return null; }
  }
  function writeTool(name, data) {
    try {
      localStorage.setItem(toolKey(name), JSON.stringify(data));
      return true;
    } catch { return false; }
  }

  const defaultCamera = {yaw:.62, pitch:.43, zoom:1};
  function restoreCalculator(state) {
    if (state.reynoldsMap) return;
    const saved = readTool("reynolds");
    if (!saved) return;
    state.reynolds = {};
    for (const [key] of reynoldsFields) {
      const v = saved.fields?.[key];
      if (typeof v === "string" && (v === "" || Number.isFinite(Number(v)))) state.reynolds[key] = v;
    }
    const map = saved.map;
    if (!Array.isArray(map?.levels) || map.levels.length > surfaceColors.length ||
        !map.levels.every(l => Number.isFinite(l?.value) && l.value > 0 && surfaceColors.includes(l.color))) return;
    const marked = [];
    for (const q of Array.isArray(map.marked) ? map.marked : []) {
      if (!reynoldsFields.every(([k,,,,zero]) => Number.isFinite(q?.[k]) && (zero ? q[k]>=0 : q[k]>0))) continue;
      const calculated = characteristicReynolds(q);
      if ([calculated.reynolds,calculated.viscosity].every(n => Number.isFinite(n) && n>0))
        marked.push({...q,...calculated});
    }
    state.reynoldsMap = {
      levels:map.levels, marked,
      reference:map.levels.some(l=>l.value===map.reference) ? map.reference : map.levels.at(-1)?.value,
      yaw:Number.isFinite(map.yaw) ? map.yaw : defaultCamera.yaw,
      pitch:Number.isFinite(map.pitch) ? limit(map.pitch,.075,1.5) : defaultCamera.pitch,
      zoom:Number.isFinite(map.zoom) ? limit(map.zoom,.55,3.5) : defaultCamera.zoom,
      target:typeof map.target === "string" ? map.target : ""
    };
  }

  function bindReynoldsMap(root, state, save) {
    const el = id => root.querySelector("#re-" + id);
    const canvas = el("space"), tip = el("tip"), input = el("target");
    const defaults = defaultCamera;
    const view = state.reynoldsMap ??= {...defaults, reference:110, marked:[],
      levels:[50,80,110].map((value,i) => ({value, color:surfaceColors[i]}))};
    const {levels,marked} = view;
    input.value = view.target ?? "";
    input.oninput = () => { view.target = input.value; save(); };
    const layer = document.createElement("canvas");
    let params, space, pick, frame;
    function schedule() {
      tip.hidden = true;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (canvas.isConnected && canvas.clientWidth && space) {
          pick = drawReynoldsSpace(canvas, layer, space, view);
        }
      });
    }
    function compare(p) {
      const ref = view.reference;
      const info = p && reComparison(p,ref);
      el("difference").hidden = !info;
      el("comparison").hidden = !marked.length;
      const saved = p && marked.some(q => samePoint(p,q));
      for (const id of ["pin","pin-top"]) {
        el(id).disabled = !p || saved;
        el(id).textContent = saved ? "已标注此工况" : "＋ 标注工况点";
      }
      if (info) {
        const {delta,side,color,percent,re0} = info;
        const size = Math.abs(delta) || ref*.01;
        const unit = 10**Math.floor(Math.log10(size));
        const span = [1,2,5,10,20].map(x => x*unit).find(x => x>=size*1.12) || size;
        el("difference").style.setProperty("--position", (50+delta/span*50)+"%");
        el("difference").style.setProperty("--tone", color);
        el("reference").textContent = "参考面 " + reText(ref,9);
        el("side").textContent = side + "  " + signedRe(percent) + "%";
        el("delta").textContent = "ΔRechar = " + signedRe(delta);
        el("delta0").textContent = "ΔRe₀ = " + signedRe(re0);
        el("minus").textContent = "−"+reText(span);
        el("plus").textContent = "+"+reText(span);
      }
      el("comparison-title").textContent = ref ? "相对等值面 " + reText(ref,9) + " 的差值" : "请先添加参考面";
      el("points").innerHTML = marked.map((q,i) => {
        const d = reComparison(q,ref);
        const active = p && samePoint(p,q), shown = p && sameModel(p,q);
        return `<tr class="${active ? "re-active" : ""}">
          <td><button type="button" data-load="${i}" class="btn quiet" ${active ? "disabled" : ""}>${active ? "当前" : "载入"}</button></td>
          <td>${q.n}</td><td>${q.cu}</td><td>${q.re}</td>
          <td>${q.beta} / ${q.a}</td><td title="${q.reynolds}">${reText(q.reynolds,10)}</td>
          <td style="color:${d?.color || "inherit"}">${d ? d.side+" "+signedRe(d.delta) : "—"}</td>
          <td>${d ? signedRe(d.re0) : "—"}</td><td>${shown ? "已显示" : "未显示"}</td>
          <td><button type="button" data-remove="${i}" class="btn quiet">移除</button></td></tr>`;
      }).join("");
    }
    function refresh(p) {
      params = p;
      save();
      pick = null;
      space = p && reynoldsSpace(p, levels, marked);
      compare(p);
      el("map-error").hidden = !!space;
      el("map-error").textContent = !p ? "请先检查上方工况参数。" :
        "当前参数超出可绘制范围，请调整参数或标注值。";
      el("fixed").textContent = p ? `β = ${p.beta} · a = ${p.a}` : "";
      el("coord").textContent = p ? "Re₀ = " + p.re : "";
      el("current").textContent = p ? reText(p.reynolds,12) : "—";
      el("use").disabled = !p || levels.some(l => l.value === p.reynolds);
      el("slice").textContent = p ? `固定 n = ${p.n}，Cu = ${p.cu}` : "等待有效参数";
      el("levels").innerHTML = levels.map(({color,value},i) => {
        const re = p && value * p.viscosity;
        return `<div class="re-key"><label title="设为参考面"><input type="radio" name="re-reference" value="${value}" ${value===view.reference?"checked":""} aria-label="参考面 ${value}"><i style="background:${color}"></i>${reText(value,8)}</label>
          <span title="${re ?? ""}">${re && Number.isFinite(re) ? reText(re,10) : "—"}</span>
          <button type="button" data-index="${i}" aria-label="移除标注 ${value}">×</button></div>`;
      }).join("");
      el("feedback").textContent = levels.length ? "" : "添加一个数值以显示对应的等值面。";
      schedule();
    }
    function add(value) {
      let error = "";
      if (!(value > 0 && Number.isFinite(value))) error = "请输入大于 0 的有限数值。";
      else if (levels.some(l => l.value === value)) error = "此数值已标注。";
      else if (levels.length >= surfaceColors.length) error = "最多同时显示 6 个等值面，请先移除一个。";
      if (error) {
        el("feedback").textContent = error;
        return;
      }
      levels.push({value, color:surfaceColors.find(c => !levels.some(l => l.color === c))});
      view.reference = value;
      levels.sort((a,b) => a.value - b.value);
      view.target = input.value = "";
      refresh(params);
    }
    el("add").onclick = () => add(input.valueAsNumber);
    input.onkeydown = e => { if (e.key === "Enter") add(input.valueAsNumber); };
    el("use").onclick = () => add(params.reynolds);
    el("pin").onclick = el("pin-top").onclick = () => {
      marked.push({...params});
      refresh(params);
    };
    el("points").onclick = e => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-load")) {
        const q = marked[Number(button.dataset.load)];
        const panel = el("inputs");
        for (const [key] of reynoldsFields) panel.querySelector('[name="'+key+'"]').value = q[key];
        panel.dispatchEvent(new Event("input"));
      } else {
        marked.splice(Number(button.dataset.remove),1);
        refresh(params);
      }
    };
    el("levels").onchange = e => {
      view.reference = Number(e.target.value);
      save();
      compare(params);
      schedule();
    };
    el("levels").onclick = e => {
      const button = e.target.closest("button");
      if (!button) return;
      const [removed] = levels.splice(Number(button.dataset.index),1);
      if (view.reference === removed.value) view.reference = levels.at(-1)?.value;
      refresh(params);
    };
    function adjust(dx, dy, factor = 1) {
      view.yaw += dx;
      view.pitch = limit(view.pitch + dy, .075, 1.5);
      view.zoom = limit(view.zoom * factor, .55, 3.5);
      save(true);
      schedule();
    }
    el("home").onclick = () => { Object.assign(view, defaults); save(); schedule(); };
    el("smaller").onclick = () => adjust(0,0,1/1.2);
    el("larger").onclick = () => adjust(0,0,1.2);
    canvas.onkeydown = e => {
      const keys = {ArrowLeft:[-.1,0], ArrowRight:[.1,0], ArrowUp:[0,.08], ArrowDown:[0,-.08],
        "+":[0,0,1.2], "=":[0,0,1.2], "-":[0,0,1/1.2]};
      if (e.key === "Home") el("home").click();
      else if (Object.hasOwn(keys,e.key)) adjust(...keys[e.key]);
      else return;
      e.preventDefault();
    };
    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      adjust(0,0,Math.exp(-limit(e.deltaY,-150,150)*.0016));
    }, {passive:false});
    const pointers = new Map();
    const distance = () => {
      const [a,b] = pointers.values();
      return Math.max(1,Math.hypot(a.x-b.x, a.y-b.y));
    };
    canvas.onpointerdown = e => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      tip.hidden = true;
    };
    canvas.onlostpointercapture = e => pointers.delete(e.pointerId);
    canvas.onpointerleave = () => { tip.hidden = true; };
    canvas.onpointermove = e => {
      const prev = pointers.get(e.pointerId);
      if (prev) {
        const old = pointers.size === 2 ? distance() : 0;
        pointers.set(e.pointerId,e);
        if (old) adjust(0,0,distance()/old);
        else adjust((e.x-prev.x)*.009, (e.y-prev.y)*.007);
      } else if (!pointers.size && pick && e.pointerType === "mouse") {
        const hit = pick(e.offsetX,e.offsetY);
        tip.hidden = !hit;
        if (!hit) return;
        tip.textContent = hit;
        tip.style.left = Math.max(0, Math.min(e.offsetX+14,canvas.clientWidth-tip.offsetWidth-6))+"px";
        tip.style.top = Math.max(0, e.offsetY-tip.offsetHeight-10)+"px";
      }
    };
    const observer = new ResizeObserver(() => {
      if (!canvas.isConnected) observer.disconnect();
      else schedule();
    });
    observer.observe(canvas);
    return refresh;
  }

  function drawReynoldsSpace(canvas, layer, space, view) {
    const {n0,n1,cuMax,reMax,grid,levels,current} = space;
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(window.devicePixelRatio || 1, 2);
    const [ctx, paint] = [canvas,layer].map(item => {
      if (item.width !== Math.round(w*ratio)) item.width = Math.round(w*ratio);
      if (item.height !== Math.round(h*ratio)) item.height = Math.round(h*ratio);
      const c = item.getContext("2d");
      c.setTransform(ratio,0,0,ratio,0,0);
      c.lineJoin = "round";
      c.clearRect(0,0,w,h);
      return c;
    });
    const c = Math.cos(view.yaw), s = Math.sin(view.yaw);
    const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const fx = s > 0 ? 1 : 0, fy = c > 0 ? 1 : 0;
    const narrow = w < 440;
    const scale = view.zoom * Math.min((w - (narrow ? 76 : 132))/1.57, (h-102)/(1.57*sp+.94*cp));
    function project(x,y,z) {
      x = 1.2 * (x-.5);
      y -= .5;
      z = .94 * (z-.5);
      const depth = x*s + y*c;
      return [w/2 + scale*(x*c-y*s), h/2-12 + scale*(depth*sp-z*cp), depth*cp+z*sp];
    }
    function path(context, pts, color, width = 1, fill = false) {
      context.beginPath();
      context.moveTo(pts[0][0],pts[0][1]);
      for (let i=1;i<pts.length;i++) context.lineTo(pts[i][0],pts[i][1]);
      if (fill) {
        context.closePath();
        context.fillStyle = fill;
        context.fill();
      }
      context.lineWidth = width;
      context.strokeStyle = color;
      context.stroke();
    }
    function dot([x,y], r, color) {
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    function label([x,y], str, dx,dy, bold=false) {
      ctx.font = (bold ? "bold 14px" : narrow ? "10px" : "12px") + " Segoe UI, sans-serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillStyle = bold ? "#183a38" : "#4a6763";
      ctx.fillText(str, x+dx,y+dy);
    }
    // Only draw the three walls behind the data as the camera turns.
    const ticks = narrow ? 2 : 4;
    for (let i=0;i<=ticks;i++) {
      const t = i/ticks, col = "#ccdcd7";
      path(ctx,[project(t,fy,0),project(t,1-fy,0),project(t,1-fy,1)],col);
      path(ctx,[project(fx,t,0),project(1-fx,t,0),project(1-fx,t,1)],col);
      path(ctx,[project(fx,1-fy,t),project(1-fx,1-fy,t),project(1-fx,fy,t)],col);
    }
    const xLeft = c > 0 ? 0 : 1, yLeft = s > 0 ? 1 : 0;
    const edge = "#6c8882";
    path(ctx,[project(xLeft,yLeft,1),project(xLeft,yLeft,0)],edge,1.4);
    path(ctx,[project(1-fx,fy,0),project(fx,fy,0),project(fx,1-fy,0)],edge,1.4);
    const sign = fx === fy ? 1 : -1;
    function axisTicks(length, show) {
      const count = length < 60 ? 1 : length < 140 ? 2 : ticks;
      for (let i=0;i<=count;i++) show(i/count);
    }
    const xSpan = scale*1.2*Math.hypot(c,s*sp), ySpan = scale*Math.hypot(s,c*sp);
    axisTicks(xSpan,t => label(project(t,fy,0),reText(n0+t*(n1-n0),4),-sign*16,13));
    axisTicks(ySpan,t => label(project(fx,t,0),reText(cuMax*t,4),sign*16,13));
    axisTicks(scale*.94*cp,t => {
      if (t) label(project(xLeft,yLeft,t),reText(reMax*t,4),-22,0);
    });
    label(project(xLeft,yLeft,1),"Re₀",0,-18,true);
    label(project(.5,fy,0),"n",-sign*(Math.abs(c)<.25 ? 39 : 22),31,true);
    label(project(fx,.5,0),"Cu",sign*(Math.abs(s)<.25 ? 39 : 22),31,true);

    const surfaces = [], tags = [];
    const lastRow = grid.length-1, lastCol = grid[0].length-1;
    for (const {value,color} of levels) {
      const points = grid.map(row => row.map(([x,y,mu]) => project(x,y,value*mu/reMax)));
      surfaces.push({points,value});
      // Composite each sheet once so overlapping strips do not darken the mesh.
      paint.clearRect(0,0,w,h);
      for (let k=0;k<points.length-1;k++) {
        const i = fx ? k : points.length-2-k;
        const band = points[i].concat(points[i+1].slice().reverse());
        const shade = paint.createLinearGradient(...points[i][0].slice(0,2),...points[i].at(-1).slice(0,2));
        shade.addColorStop(0,color);
        shade.addColorStop(1,"white");
        path(paint,band,shade,1,shade);
      }
      ctx.globalAlpha = value === view.reference ? .59 : .23;
      ctx.drawImage(layer,0,0,w,h);
      ctx.globalAlpha = 1;
      for (let i=0;i<points.length;i+=4) {
        const end = i===0 || i===points.length-1;
        path(ctx,points[i],end ? color : color+"77",end ? 1.5 : .8);
      }
      for (let j=0;j<points[0].length;j+=4) {
        const end = j===0 || j===points[0].length-1;
        path(ctx,points.map(row=>row[j]),end ? color : color+"88",end ? 1.5 : .8);
      }
      tags.push({point:points[lastRow*(1-xLeft)][lastCol*(1-yLeft)], color, text:reText(value,7)});
    }
    // Keep labels readable even if two requested levels almost coincide.
    const visible = tags.filter(({point:[x,y]}) => x>=0 && x<=w && y>=0 && y<=h-26);
    let last = h-48;
    for (const tag of visible) {
      tag.y = Math.min(last,tag.point[1]);
      last = tag.y-24;
    }
    last = 16;
    for (const {point,color,text,y} of visible.reverse()) {
      const top = Math.max(last,y);
      last = top+24;
      ctx.font = "bold 12px Segoe UI, sans-serif";
      const width = ctx.measureText(text).width+14;
      const left = Math.min(w-width-4,point[0]+15);
      path(ctx,[point,[left,top]],color,1.2);
      dot(point,2.6,color);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(left,top-10,width,20,5);
      ctx.fill();
      ctx.fillStyle = "white";
      ctx.fillText(text,left+width/2,top);
    }
    const pin = project(...current);
    const info = reComparison(space.params,view.reference);
    const tone = info?.color || "#d75c19";
    const otherPins = space.pins.map(q => ({...q, pos:project(...q.coords)}));
    for (const {pos,params} of otherPins) {
      const d = reComparison(params,view.reference);
      dot(pos,6.5,"white");
      dot(pos,4.8,d?.color || "#d75c19");
    }
    ctx.setLineDash([4,4]);
    path(ctx,[pin,project(current[0],current[1],0)],tone,1.5);
    ctx.setLineDash([]);
    if (info) {
      // Preserve the true vertical separation, even below one display pixel.
      const onSurface = project(current[0],current[1],view.reference*space.params.viscosity/reMax);
      path(ctx,[pin,onSurface],tone,2);
      dot(onSurface,4.5,tone);
      dot(onSurface,2.8,"white");
      if (pin[0]>=0 && pin[0]<=w && pin[1]>=0 && pin[1]<=h-25) {
        const text = info.side+"  "+signedRe(info.delta);
        ctx.font = "600 12px Segoe UI, Microsoft YaHei, sans-serif";
        const width = ctx.measureText(text).width+18;
        const x = narrow ? 8 : limit(pin[0]+width+28<w ? pin[0]+24 : pin[0]-width-24,4,w-width-4);
        const y = narrow ? 21 : limit(pin[1] + (info.delta<0 ? 34 : -34),16,h-46);
        if (!narrow) path(ctx,[pin,[x+width/2,y]],tone,1.3);
        ctx.beginPath();
        ctx.roundRect(x,y-12,width,24,6);
        ctx.fillStyle = tone;
        ctx.fill();
        ctx.fillStyle = "white";
        ctx.fillText(text,x+width/2,y);
      }
    }
    dot(pin,11,tone+"33");
    dot(pin,7,"white");
    dot(pin,5,tone);

    // Hit-test projected mesh triangles by camera depth. Re-evaluate the
    // analytic surface at the interpolated n, Cu for the displayed Re₀.
    return (x,y) => {
      const active = Math.hypot(x-pin[0],y-pin[1]) <= 8;
      const point = active ? space.params : otherPins.find(q=>Math.hypot(x-q.pos[0],y-q.pos[1])<=7)?.params;
      if (point) {
        const {n,cu,re,reynolds} = point, d = reComparison(point,view.reference);
        return (active ? "当前工况" : "已标注工况") + (d ? " · "+d.side+" "+signedRe(d.delta) : "") +
          `\nRechar  ${reText(reynolds,9)}\nn       ${n}\nCu      ${cu}\nRe₀     ${re}`;
      }
      let hit = "", depth = -Infinity;
      function triangle(a,b,d,pa,pb,pd,value) {
        if (x < Math.min(a[0],b[0],d[0]) || x > Math.max(a[0],b[0],d[0]) ||
            y < Math.min(a[1],b[1],d[1]) || y > Math.max(a[1],b[1],d[1])) return;
        const bx=b[0]-a[0], by=b[1]-a[1], dx=d[0]-a[0], dy=d[1]-a[1];
        const det = bx*dy-by*dx;
        if (Math.abs(det)<1e-9) return;
        const u=((x-a[0])*dy-(y-a[1])*dx)/det, v=((y-a[1])*bx-(x-a[0])*by)/det;
        if (u<0 || v<0 || u+v>1) return;
        const z = (1-u-v)*a[2]+u*b[2]+v*d[2];
        if (z<=depth) return;
        depth=z;
        const at = k => (1-u-v)*pa[k]+u*pb[k]+v*pd[k];
        const nx=at(0), cy=at(1);
        hit = `Rechar  ${reText(value)}\nn       ${reText(n0+nx*(n1-n0))}\nCu      ${reText(cy*cuMax)}\nRe₀     ${reText(value*space.viscosity(nx,cy))}`;
      }
      for (const {points,value} of surfaces) {
        for (let i=1;i<points.length;i++) for (let j=1;j<points[i].length;j++) {
          const a=points[i-1], b=points[i], p=grid[i-1], q=grid[i];
          triangle(a[j-1],a[j],b[j],p[j-1],p[j],q[j],value);
          triangle(a[j-1],b[j-1],b[j],p[j-1],q[j-1],q[j],value);
        }
      }
      return hit;
    };
  }

  function networkSummary(app, report) {
    const ms = v => v == null ? '<span class="net-bad">未响应</span>' : `${v} ms`;
    const metric = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const hint = r => {
      if (r.unsupported) return "请核对工位共享路径及端口配置。";
      if (r.tsmpMs == null && r.rdpMs == null && r.smbMs == null) return "数据隧道未响应。先检查两端网络和 Tailscale 服务。";
      if (r.smbMs == null) return "共享端口未响应。检查工位网络和 Windows 文件共享。";
      if (r.readMs == null) return "共享端口可达，心跳文件读取失败。检查访问权限、接收器及文件占用。";
      if (!r.online) return "文件可读，平台尚未确认新心跳。稍后复测并比较回报时间。";
      if (r.rdpMs == null) return "请核对工位的远程桌面服务和端口设置。";
      if (r.tsmpMs == null || r.pathMs == null) return "业务端口可达，Tailscale 探测结果不完整。";
      if (r.readMs >= 1000 || r.tsmpMs >= 300 || r.rdpMs >= 500 || r.smbMs >= 500)
        return "连接有延迟。建议再次检测，比较各项耗时。";
      if (r.mode === "relay") return "正在通过中继访问，远程桌面与共享盘均有响应。";
      return r.mode === "direct" ? "远程桌面与共享盘均有响应，平台在线。" : "业务端口可达，Tailscale 探测结果不完整。";
    };
    return `<div class="row between muted"><span>上次检测</span><time>${app.escape(report.checked)}</time>
      <span>Tailscale <b data-i18n-keep>${app.escape(report.version || '—')}</b></span></div>
      <div class="net-grid">${report.rows.map(r => {
        const mode = {direct:"直连",relay:"中继"}[r.mode] || "路径未知";
        return `<section class="net-station">
          <div class="row between"><h3>${app.escape(r.name)}</h3>
            <b class="${r.online ? 'net-ok':'net-bad'}">${r.online ? "平台在线":"平台离线"}</b></div>
          ${r.unsupported ? '' : `<dl>
            ${metric("连接路径",`<span>${mode}</span> ${r.pathMs == null ? '' : ms(r.pathMs)}`)}
            ${metric("数据隧道", ms(r.tsmpMs))}
            ${metric(`<span>远程桌面</span> · ${r.port}`,ms(r.rdpMs))}
            ${metric("SMB · 445",ms(r.smbMs))}
            ${metric("读取心跳文件",r.smbMs == null ? '—' : ms(r.readMs))}
            ${metric("距平台收到心跳",r.age == null ? '—' : `${r.age} s`)}
            ${metric("文件时间",app.escape(r.pulseAt || '—'))}
            ${metric("平台回报时间",app.escape(r.lastReport || '—'))}
          </dl>`}
          <p>${hint(r)}</p></section>`;
      }).join('')}</div>`;
  }

  function networkPanel(app) {
    const net = app.state.networkCheck ??= {};
    return `<details class="panel net-panel" ${net.open?'open':''}>
      <summary>工位网络诊断</summary>
      <div class="panel-head"><p class="muted">按需检测已配置的工位。只读检查，不登录桌面、不重启服务、不改变调度。</p>
        <button type="button" class="btn primary" id="net-start">检测工位连接</button></div>
      <div id="net-message" role="status"></div><div id="net-result"></div>
      <small class="muted">路径探测与业务可用性分开判断。读取耗时包含进程启动，时间戳来自各工位。结果为单次快照。</small>
    </details>`;
  }

  function bindNetwork(app, root) {
    const panel = root.querySelector(".net-panel");
    if (!panel) return;
    const net = app.state.networkCheck;
    panel.ontoggle = () => { net.open = panel.open; };
    const draw = () => {
      const current = root.querySelector(".net-panel");
      if (!current) return;
      current.querySelector("#net-start").disabled = !!net.busy;
      current.querySelector("#net-message").textContent = net.busy ? "正在检查连接和心跳…" : net.error || "";
      current.querySelector("#net-result").innerHTML = net.report ? networkSummary(app,net.report) : "";
    };
    panel.querySelector("#net-start").onclick = async () => {
      if (net.busy) return;
      net.busy = true;
      net.error = "";
      draw();
      try {
        // A direct #tools visit does not start the operations polling loop.
        let token = app.state.liveOperations?.token;
        if (!token) {
          const session = await fetch("/api/bench?scope=submit", {cache:"no-store",signal:AbortSignal.timeout(6000)});
          if (!session.ok) throw Error();
          token = (await session.json()).token;
        }
        if (!token) throw Error();
        const res = await fetch("/api/network-check", {method:"POST",body:"{}",signal:AbortSignal.timeout(18000),
          headers:{"Content-Type":"application/json","X-Platform-Token":token}});
        if (!res.ok) throw Error();
        net.report = await res.json();
      } catch {
        net.error = "本次检测未完成。请确认本机平台服务已启动并刷新页面。";
      } finally {
        net.busy = false;
        draw();
      }
    };
    draw();
  }

  function notesPanel() {
    return `<details class="panel tool-notes">
      <summary>临时数据表</summary>
      <div class="notes-toolbar row between">
        <div class="row">
          <button class="btn" type="button" data-note="rows">＋ 10 行</button>
          <button class="btn" type="button" data-note="cols">＋ 1 列</button>
          <button class="btn quiet" type="button" data-note="undo" disabled>撤销</button>
          <button class="btn quiet" type="button" data-note="clear">清空</button>
        </div>
        <div class="row">
          <small class="muted" role="status" id="notes-status"></small>
          <button class="btn primary" type="button" data-note="export">导出 CSV</button>
        </div>
      </div>
      <div class="notes-scroll" data-i18n-keep><table aria-label="临时数据表"></table></div>
      <div class="row between notes-help">
        <small class="muted">可直接粘贴 Excel 区域。Tab 横移，Enter 换行，按文本记录。</small>
        <small class="muted">仅保存在此浏览器，重要数据请导出备份。</small>
      </div>
    </details>`;
  }

  // Excel copies a tab-delimited grid. Quoted cells can contain newlines and tabs.
  function readGrid(text) {
    const rows = [[]];
    let value = "", quoted = false;
    text = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
    if (!/[\t\n]/.test(text)) return [[text]];
    for (let i=0;i<text.length;i++) {
      const ch = text[i];
      if (ch === '"' && quoted && text[i+1] === '"') { value += '"'; i++; }
      else if (ch === '"' && (quoted || value === "")) quoted = !quoted;
      else if (!quoted && (ch === "\t" || ch === "\n")) {
        rows.at(-1).push(value);
        value = "";
        if (ch === "\n") rows.push([]);
      } else value += ch;
    }
    rows.at(-1).push(value);
    return rows;
  }

  function bindNotes(app, root) {
    const panel = root.querySelector(".tool-notes");
    const table = panel.querySelector("table");
    const status = panel.querySelector("#notes-status");
    const button = key => panel.querySelector('[data-note="'+key+'"]');
    const maxRows = 500, maxCols = 26;
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const blank = () => ({rows:10,cols:6,cells:{}});
    const saved = readTool("notes");
    const valid = saved && Number.isInteger(saved.rows) && saved.rows>0 && saved.rows<=maxRows &&
      Number.isInteger(saved.cols) && saved.cols>0 && saved.cols<=maxCols &&
      saved.cells && typeof saved.cells === "object" && !Array.isArray(saved.cells);
    const notes = app.state.notes ??= {sheet:valid ? saved : blank(), undo:[],
      open:readTool("notes-open") === true, revision:saved?.revision};
    let sheet = notes.sheet;
    const setStatus = (text, error=false) => {
      status.textContent = text;
      status.classList.toggle("net-bad",error);
    };
    function save() {
      notes.sheet = sheet;
      if (readTool("notes")?.revision !== notes.revision) {
        notes.conflict = true;
        setStatus("其他页面已更新此表。请导出当前修改，再刷新。",true);
        return;
      }
      sheet.revision = Date.now().toString(36) + Math.random().toString(36).slice(2);
      const ok = writeTool("notes",sheet);
      if (ok) notes.revision = sheet.revision;
      notes.failed = !ok;
      setStatus(ok ? "已保存到当前浏览器" : "保存失败，请先导出备份", !ok);
    }
    const keyOf = (r,c) => letters[c] + (r+1);
    const get = (r,c) => {
      const value = sheet.cells[keyOf(r,c)];
      return typeof value === "string" ? value : "";
    };
    const put = (key,value) => {
      if (value === "") delete sheet.cells[key];
      else sheet.cells[key] = value;
    };
    function snapshot() {
      notes.undo.push(sheet);
      if (notes.undo.length>15) notes.undo.shift();
      sheet = {...sheet,cells:{...sheet.cells}};
      button("undo").disabled = false;
    }
    function render() {
      const cols = letters.slice(0,sheet.cols).split("");
      table.innerHTML = `<thead><tr><th></th>${cols.map(c=>'<th scope="col">'+c+'</th>').join("")}</tr></thead>
        <tbody>${Array.from({length:sheet.rows},(_,r)=>`<tr><th scope="row">${r+1}</th>${cols.map((_,c)=>
          `<td><textarea rows="1" wrap="off" spellcheck="false" aria-label="${keyOf(r,c)}" data-r="${r}" data-c="${c}"></textarea></td>`).join("")}</tr>`).join("")}</tbody>`;
      for (const field of table.querySelectorAll("textarea")) {
        field.value = get(+field.dataset.r,+field.dataset.c);
      }
      button("rows").disabled = sheet.rows >= maxRows;
      button("cols").disabled = sheet.cols >= maxCols;
      button("undo").disabled = !notes.undo.length;
    }
    function focus(r,c) {
      const field = table.rows[r+1]?.cells[c+1]?.firstElementChild;
      if (field) { field.focus(); field.select(); }
    }
    function commit() { render(); save(); }
    panel.open = notes.open;
    if (panel.open) render();
    if (notes.conflict) setStatus("其他页面已更新此表。请导出当前修改，再刷新。",true);
    else setStatus(notes.failed ? "保存失败，请先导出备份" : "本机自动保存",notes.failed);
    panel.ontoggle = () => {
      notes.open = panel.open;
      writeTool("notes-open",notes.open);
      if (panel.open && !table.rows.length) render();
    };
    table.onfocusin = e => {
      table.querySelector(".active-col")?.classList.remove("active-col");
      table.rows[0].cells[+e.target.dataset.c+1].classList.add("active-col");
    };
    table.oninput = e => {
      const cell = e.target;
      if (cell.tagName !== "TEXTAREA") return;
      if (!cell.dataset.edited) { snapshot(); cell.dataset.edited = "1"; }
      put(cell.getAttribute("aria-label"),cell.value);
      save();
    };
    table.onfocusout = e => {delete e.target.dataset.edited;};
    table.onkeydown = e => {
      if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      const field = e.target;
      const r = +field.dataset.r, c = +field.dataset.c;
      const step = e.shiftKey ? -1 : 1;
      if (e.key === "Enter" && r+step>=0 && r+step<maxRows) {
        e.preventDefault();
        if (r+step===sheet.rows) {snapshot(); sheet.rows++; commit();}
        focus(r+step,c);
      } else if (e.key==="Tab" && r*sheet.cols+c+step>=0 && r*sheet.cols+c+step<sheet.rows*sheet.cols) {
        e.preventDefault();
        const index = r*sheet.cols+c+step;
        focus(Math.floor(index/sheet.cols),index%sheet.cols);
      }
    };
    table.onpaste = e => {
      const text = e.clipboardData.getData("text/plain");
      if (!/[\n\t\r]/.test(text)) return;
      e.preventDefault();
      if (text.length>1000000) return setStatus("粘贴内容过大，请分批粘贴。",true);
      const r = +e.target.dataset.r, c = +e.target.dataset.c;
      const rows = readGrid(text);
      if (r+rows.length>maxRows || rows.some(row=>row.length+c>maxCols))
        return setStatus("超出 500 行或 26 列，未写入。",true);
      snapshot();
      sheet.rows = Math.max(sheet.rows, r+rows.length);
      for (const [i,row] of rows.entries()) {
        sheet.cols = Math.max(sheet.cols, c+row.length);
        row.forEach((v,j)=>put(keyOf(r+i,c+j),v));
      }
      commit();
      focus(r,c);
    };
    button("rows").onclick = () => {
      snapshot();
      const r = sheet.rows;
      sheet.rows = Math.min(maxRows,r+10);
      commit();
      focus(r,0);
    };
    button("cols").onclick = () => {
      snapshot(); sheet.cols++; commit(); focus(0,sheet.cols-1);
    };
    button("undo").onclick = () => {
      if (notes.undo.length) { sheet = notes.undo.pop(); commit(); }
    };
    button("clear").onclick = () => {
      if (!confirm(window.PlatformLanguage?.text("确认清空临时数据表？") || "确认清空临时数据表？")) return;
      snapshot(); sheet = blank(); commit();
    };
    button("export").onclick = () => {
      let h = 0, w = 0;
      for (let r=0;r<sheet.rows;r++) for(let c=0;c<sheet.cols;c++) {
        if (get(r,c)) { h=Math.max(h,r+1); w=Math.max(w,c+1); }
      }
      if (!h) return setStatus("暂无数据可导出。");
      const quote = cell => {
        // Avoid activating formulas when the text is opened in a spreadsheet.
        if (/^\s*[=+@-]/.test(cell) && !Number.isFinite(Number(cell))) cell = "'"+cell;
        return '"'+cell.replaceAll('"','""')+'"';
      };
      const csv = Array.from({length:h},(_,r)=>Array.from({length:w},(_,c)=>quote(get(r,c))).join(",")).join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
      a.download = "临时数据表-"+new Date().toISOString().slice(0,10)+".csv";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    };
  }

  function tools(app) {
    return `${live ? networkPanel(app) : ""}${notesPanel()}<div class="page-head"><div>
      <h1>特征雷诺数计算器</h1>
      <p class="muted">按 Carreau–Yasuda 模型换算，特征剪切速率取来流速度与圆柱直径之比 U∞ / D。</p>
    </div><small class="muted" id="re-saved" role="status">设置自动保存到当前浏览器</small></div>
    <div class="grid re-layout">
      <section class="panel" id="re-inputs">
        <div class="panel-head"><h2>工况参数</h2><button class="btn quiet" type="button" id="re-reset">恢复默认值</button></div>
        ${reynoldsFields.map(([key, label, symbol, value]) => `
          <label class="re-field"><span>${label} <span class="muted">${symbol}</span></span>
            <input type="number" min="0" step="any" required name="${key}" value="${value}" aria-describedby="re-error">
          </label>`).join("")}
        <p role="alert" id="re-error"></p>
      </section>
      <div class="stack">
        <section class="panel re-result" aria-live="polite" aria-atomic="true">
          <div class="row between"><h2>特征雷诺数 Re<sub>char</sub></h2>
            <button type="button" class="btn" id="re-pin-top">＋ 标注工况点</button>
          </div>
          <output id="re-value">—</output>
          <div class="row between"><span>相对黏度 μ<sub>char</sub> / μ₀</span><strong id="re-viscosity">—</strong></div>
        </section>
        <section class="panel re-method">
          <h2>换算公式</h2>
          <math display="block" aria-label="特征雷诺数等于零剪切雷诺数除以特征相对黏度">
            <msub><mi>Re</mi><mtext>char</mtext></msub><mo>=</mo>
            <mfrac><msub><mi>Re</mi><mn>0</mn></msub>
              <mrow><mi>β</mi><mo>+</mo><mrow><mo>(</mo><mn>1</mn><mo>−</mo><mi>β</mi><mo>)</mo></mrow>
                <msup><mrow><mo>(</mo><mn>1</mn><mo>+</mo><msup><mi>Cu</mi><mi>a</mi></msup><mo>)</mo></mrow>
                  <mrow><mo>(</mo><mi>n</mi><mo>−</mo><mn>1</mn><mo>)</mo><mo>/</mo><mi>a</mi></mrow>
                </msup>
              </mrow>
            </mfrac>
          </math>
          <p class="muted">做等特征雷诺数对照时，可将上方结果作为牛顿流体的雷诺数。</p>
        </section>
      </div>
    </div>
    <section class="panel re-map" aria-labelledby="re-map-title">
      <div class="panel-head">
        <div><h2 id="re-map-title">特征雷诺数等值面</h2>
          <p class="muted">Re<sub>char</sub> = f(n, Cu, Re₀) <span id="re-fixed"></span></p>
        </div>
        <div class="row">
          <button type="button" class="btn" id="re-smaller" aria-label="缩小">−</button>
          <button type="button" class="btn" id="re-larger" aria-label="放大">＋</button>
          <button type="button" class="btn" id="re-home">复原视角</button>
        </div>
      </div>
      <div class="re-map-body">
        <div class="re-figure">
          <canvas id="re-space" tabindex="0" role="img" aria-label="三维等值面，坐标轴为 n、Cu、Re₀。方向键旋转，加减键缩放，Home 复原。" aria-describedby="re-slice re-levels"></canvas>
          <output id="re-tip" hidden></output>
          <p id="re-map-error" role="status" hidden></p>
          <small class="muted">拖动旋转 · 滚轮或双指缩放 · 悬停读数</small>
        </div>
        <div class="re-guide">
         <div>
          <div class="re-now">
            <div>当前工况 <span id="re-coord"></span></div>
            <div>Re<sub>char</sub> = <strong id="re-current"></strong></div>
            <div class="row"><button type="button" class="btn quiet" id="re-pin">＋ 标注工况点</button>
              <button type="button" class="btn quiet" id="re-use">生成等值面</button></div>
          </div>
          <div id="re-difference" aria-live="polite">
            <div class="row between"><span id="re-reference"></span><b id="re-side"></b></div>
            <div class="re-ruler" aria-hidden="true"><i></i></div>
            <div class="re-scale"><span id="re-minus"></span><span>0</span><span id="re-plus"></span></div>
            <div id="re-delta"></div><div id="re-delta0"></div>
          </div>
         </div>
         <div>
          <label for="re-target">添加等值面</label>
          <div class="re-entry">
            <input id="re-target" type="number" step="any" min="0" placeholder="输入正数">
            <button class="btn primary" type="button" id="re-add">添加</button>
          </div>
          <small id="re-feedback" role="status"></small>
          <p class="muted" id="re-slice"></p>
          <div class="re-key muted"><span>选择参考面</span><span>所需 Re₀</span></div>
          <div id="re-levels" aria-live="polite"></div>
         </div>
        </div>
      </div>
      <section id="re-comparison" hidden>
        <div class="row between"><h3>已标注工况</h3><span class="muted" id="re-comparison-title"></span></div>
        <p class="muted">图中仅显示 β、a 与当前设置相同的点。载入可恢复该点的全部参数。标注随计算器设置保存。</p>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>工况</th><th>n</th><th>Cu</th><th>Re₀</th><th>β / a</th>
          <th>Re<sub>char</sub></th><th>位置与 ΔRe<sub>char</sub></th><th>ΔRe₀</th><th>图中状态</th><th>操作</th></tr></thead>
          <tbody id="re-points"></tbody>
        </table></div>
      </section>
    </section>`;
  }

  // Only keep a pagehide handler while a camera change is waiting to be saved.
  let pendingCameraSave;
  function flushCamera() { pendingCameraSave?.(); }
  window.addEventListener("pagehide", flushCamera);

  function bindReynolds(app, root) {
    flushCamera();
    restoreCalculator(app.state);
    const panel = root.querySelector("#re-inputs");
    const inputs = [...panel.querySelectorAll("input")];
    const draft = app.state.reynolds ??= {};
    const status = root.querySelector("#re-saved");
    let initializing = true, timer;
    function save(moving = false) {
      if (initializing) return;
      clearTimeout(timer);
      pendingCameraSave = null;
      if (moving) {
        pendingCameraSave = save;
        timer = setTimeout(save, 120);
        return;
      }
      const ok = writeTool("reynolds", {fields:draft, map:app.state.reynoldsMap});
      status.textContent = ok ? "设置已保存到当前浏览器" : "浏览器保存失败，关闭页面后可能丢失设置";
    }
    const map = bindReynoldsMap(root, app.state, save);
    for (const input of inputs) input.value = draft[input.name] ?? input.defaultValue;
    const format = value => Number(value.toPrecision(9)).toString();
    function update() {
      const params = {};
      let error = "";
      inputs.forEach((input, i) => {
        const [key, label, , , allowZero] = reynoldsFields[i];
        draft[key] = input.value;
        const value = input.valueAsNumber;
        const invalid = !Number.isFinite(value) || (allowZero ? value < 0 : value <= 0);
        input.setAttribute("aria-invalid", String(invalid));
        if (invalid) error ||= label + (allowZero ? "须大于或等于 0。" : "须大于 0。");
        params[key] = value;
      });
      const {viscosity, reynolds} = error ? {} : characteristicReynolds(params);
      if (![viscosity, reynolds].every(v => Number.isFinite(v) && v > 0)) {
        error ||= "相对黏度或雷诺数超出有效范围，请检查参数。";
      }
      panel.querySelector("#re-error").textContent = error;
      root.querySelector("#re-value").textContent = error ? "—" : reText(reynolds,12);
      root.querySelector("#re-viscosity").textContent = error ? "—" : format(viscosity);
      map(error ? null : {...params, viscosity, reynolds});
    }
    panel.addEventListener("input", update);
    panel.querySelector("#re-reset").onclick = () => {
      for (const input of inputs) input.value = input.defaultValue;
      update();
    };
    update();
    initializing = false;
  }

  function bind(app, page, root) {
    if (page === "tools") {
      // The existing calculator keeps its original scientific labels.
      for (const part of root.children) {
        if (!part.matches(".net-panel,.tool-notes")) part.setAttribute("data-i18n-keep", "");
      }
      bindNetwork(app, root);
      bindNotes(app, root);
      return bindReynolds(app, root);
    }
    const state = data(app);
    if ((page === "post" || page === "plot") && !root.querySelector("form")) {
      root.querySelector("[data-choose-source]")?.addEventListener("click", () => {
        state[page + "Source"] = null;
        app.navigate(page);
      });
      return;
    }
    if (page === "post" && live) {
      bindLivePost(app,root);
      return;
    }
    if (page === "post") {
      const form = root.querySelector("#post-form");
      form.addEventListener("change", event => {
        const values = new FormData(form);
        state.selectedProjects = values.getAll("project");
        if (event.target.name === "source") {
          state.selectedProjects = [];
          changeSource(app, page, values.get("source"));
        }
      });
      form.addEventListener("submit", async event => {
        event.preventDefault();
        const source = dataSources(app).get(state.postSource);
        if (!source) return app.render();
        const items = availableProjects(source);
        const input = new FormData(form);
        const selection = items.filter(project => input.getAll("project").includes(project.id));
        if (!selection.length) {
          root.querySelector("#post-error").textContent = "请至少选择一个后处理项目。";
          return;
        }
        const speed = Number(source.speed);
        const metrics = [0.12 + .22 * Math.exp(-((speed - 7) ** 2) / 7), .42 + .05 * Math.cos(speed),
          1.16 + .04 * Math.sin(speed), .147 + .006 * Math.cos(speed), .147 + .004 * Math.cos(speed), 20 * Math.sin(speed / 2)];
        const values = selection.map(project => ({...project, value: project.value ?? metrics[projects.indexOf(project)].toFixed(4)}));
        const previous = state.outcomes[state.postSource]?.values ?? [];
        const merged = new Map([...previous, ...values].map(value => [value.id, value]));
        state.outcomes[state.postSource] = {...source, values: [...merged.values()]};
        app.emit("后处理完成", {name: source.name, speed: source.speed, text: `${values.length} 个项目（模拟）`});
        app.render();
      });
    }
    if (page === "plot") {
      const form = root.querySelector("#plot-form");
      form.addEventListener("input", event => {
        if (event.target.name === "proposal") state.proposal = event.target.value;
        if (event.target.name === "title") state.proposalTitle = event.target.value;
      });
      form.addEventListener("change", event => {
        if (event.target.name === "input") state.plotInput = event.target.value;
        if (event.target.name === "source") {
          changeSource(app, page, event.target.value);
        }
        if (event.target.name === "template") {
          state.template = event.target.value;
          state.plotResult = null;
          app.render();
        }
      });
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (state.template === "proposal") {
          const title = state.proposalTitle.trim();
          const proposal = state.proposal.trim();
          if (!title || !proposal) return;
          state.plotResult = {draft: true, title, proposal};
        } else {
          const item = availableTemplates(state).find(option => option.id === state.template);
          const source = dataSources(app).get(state.plotSource);
          if (!source) return app.render();
          const chosen = new FormData(form).get("input");
          const options = plottingInputs(source, state.template, live ? excelOutcome(source) : state.outcomes[state.plotSource]);
          const input = options.find(option => option.id === chosen)?.name ?? "";
          state.plotResult = {id: item.id, title: item.name, tool: item.tool, input, ...source};
          app.emit("绘图完成", {name: source.name, speed: source.speed, text: `${item.name}（模拟）`});
        }
        app.render();
      });
      root.querySelector("#save-template")?.addEventListener("click", () => {
        const draft = state.plotResult;
        state.customTemplates.push({id: "custom-" + (state.customTemplates.length + 1),
          name: draft.title, tool: "自定义", input: draft.proposal});
        draft.saved = true;
        app.render();
      });
      root.querySelector("#export-plot")?.addEventListener("click", () => {
        const result = state.plotResult;
        result.exported = true;
        app.emit("图件导出", {name: result.name, speed: result.speed, text: `${result.title}（模拟）`});
        app.render();
      });
      if (state.plotResult && !state.plotResult.draft) {
        const canvas = root.querySelector("#plot-sample");
        drawPlot(canvas, state.plotResult);
      }
    }
    if (page === "bench") {
      for (const button of root.querySelectorAll("[data-bench-category]")) {
        button.addEventListener("click", () => {
          state.category = button.dataset.benchCategory;
          state.assetIndex = 0;
          app.render();
        });
      }
      for (const button of root.querySelectorAll("[data-asset-index]")) {
        button.addEventListener("click", () => {
          state.assetIndex = Number(button.dataset.assetIndex);
          app.render();
        });
      }
    }
    if (page === "storage") {
      root.querySelector("#warehouse-filter").addEventListener("change", event => {
        state.warehouseFilter = event.target.value;
        app.render();
      });
      for (const button of root.querySelectorAll("[data-warehouse-file]")) {
        button.addEventListener("click", () => {
          const file = files.find(item => item.id === button.dataset.warehouseFile);
          const current = state.location[file.id] ?? file.location;
          const next = {local: "both", both: "cloud", cloud: "both"}[current];
          state.location[file.id] = next;
          const text = `${file.name} 已更新为「${locationLabel[next]}」（模拟）`;
          state.warehouseNotice = `Uᵣ = ${file.speed} · ${text}`;
          app.emit("仓库", {name: defaultCase.name, speed: file.speed, text});
          app.render();
        });
      }
    }
  }

  const style = document.createElement("style");
  style.textContent = `
    .post-workspace {align-items:start}
    .post-controls {border:0;min-width:0;margin:0;padding:0}
    .post-filters {display:grid;grid-template-columns:minmax(108px,1fr) minmax(160px,2fr);gap:10px}
    .post-selection {justify-content:space-between;margin:12px 0;font-size:13px;color:var(--muted)}
    .post-tree {max-height:min(66vh,560px);min-height:64px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:6px 8px}
    .post-tree-empty {margin:11px 8px}
    .post-children {list-style:none;margin:0 0 0 12px;padding:0 0 0 8px;border-left:1px solid var(--border)}
    .post-node {display:flex;align-items:flex-start;gap:5px;margin:2px 0;min-width:0}
    .post-node label {display:flex;align-items:flex-start;gap:7px;padding:5px;flex:1;min-width:0}
    .post-node label span {overflow-wrap:anywhere}
    .post-node input {flex:none;margin:.27em 0 0}
    .post-node label small {color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
    .post-fold {flex:none;margin:2px 0 0;background:transparent;border:0;border-radius:4px;color:inherit;padding:4px;min-width:23px}
    .post-fold:hover,.post-node label:hover {background:#ecf4ee;border-radius:4px}
    .post-leaf {padding-left:22px}
    .post-leaf small {display:block;margin-top:1px}
    .post-leaf .pill {margin-top:4px}
    .post-record {display:grid;gap:4px;padding:12px 14px;background:#f2f7f3;border:1px solid var(--border);border-radius:8px;overflow-wrap:anywhere}
    .post-record a {justify-self:start;margin-top:3px;font-size:13px}
    .post-result-path,.post-errors {overflow-wrap:anywhere}
    .post-refresh {display:grid;gap:6px;justify-items:start}
    .post-project-config > .stack,.post-time {margin-top:10px}
    .post-project:has(input:disabled) {opacity:.65;cursor:default}
    .post-errors {margin:8px 0;max-height:240px;overflow:auto;padding-left:22px}
    .post-errors span {display:block;color:var(--muted);margin-bottom:8px}
    #post-error:empty,[data-post-progress]:empty {display:none}
    @media(max-width:580px) {.post-filters {grid-template-columns:minmax(0,1fr)} .post-leaf {padding-left:1px}}
    .research-choices{display:grid;gap:4px}
    .research-source-summary{display:none;overflow-wrap:anywhere;margin-top:-9px}
    .research-source-summary.live-source{display:block;font-size:13px}
    select[name=source]{min-width:0;text-overflow:ellipsis}
    @media (max-width:1280px){.research-source-summary{display:block}}
    .research-choice{display:flex;gap:10px;align-items:flex-start;padding:9px 0;cursor:pointer}
    .research-choice input{margin-top:.32em;width:auto}
    .research-choice small,.research-resource span{display:block}
    .research-proposal{white-space:pre-wrap;overflow-wrap:anywhere}
    .research-modules{margin-top:14px}
    .research-tabs .btn[aria-pressed="true"]{background:var(--base);color:#fff}
    .research-filter{max-width:240px}
    .research-chart{display:block;width:100%;height:220px;border-radius:8px}
    .research-resource{text-align:left;width:100%;display:block;padding:10px;margin:2px 0;border-radius:8px;border:1px solid transparent;background:transparent;color:inherit;font:inherit;cursor:pointer}
    .research-resource:hover,.research-resource.selected{border-color:#b7ccbf;background:#edf5ee}
  `;
  document.head.append(style);
  function archiveResults(app, name) {
    return Object.fromEntries(Object.values(data(app).outcomes)
      .filter(item => item.event === "FOM" && item.name === name)
      .map(item => [item.speed, Object.fromEntries(item.values.map(value => [value.key, value.value]))]));
  }

  window.ResearchViews = {post, plot, bench, storage, tools, bind, archiveResults};
})();
