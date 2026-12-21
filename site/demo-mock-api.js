(() => {
  'use strict';

  // Standalone showcase mock API for the offline/static demo bundle ONLY.
  // Uses 100% synthetic textbook benchmark data — zero real research files, IPs, or solver code.
  window.__DEMO_MOCK__ = true;

  const TOKEN = 'demo-readonly-token';
  const DEMO_DATE = '2026-12-18';
  const PREV_DATE = '2026-12-16';
  const OLD_DATE = '2026-12-12';

  // Deterministic pseudo-random helper for repeatable synthetic waveforms.
  function hash32(seed) {
    let h = 2166136261 >>> 0;
    const s = String(seed);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return () => {
      h += 0x6D2B79F5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- 1. Synthetic Workbench Resources (/api/bench) ----------
  const RESOURCES = [
    {
      id: 'fom',
      version: 1,
      category: 'programs',
      name: 'FOM · 圆柱绕流（内置）',
      mode: 'builtin',
      event: 'FOM',
      solver: 'FOM',
      description: '全阶有限元流固耦合主程序（演示占位入口，支持单自由度/双自由度/固定圆柱与连续演化扫描）。',
      path: 'demo://builtin/FOM_Solver',
      fields: []
    },
    {
      id: 'prog-sfd-demo',
      version: 4,
      category: 'programs',
      name: 'SFD · 稳态基流',
      mode: 'copy',
      event: 'SFD',
      solver: 'SFD',
      description: '选择性频率阻尼（Selective Frequency Damping）稳态基流求解接口，内置峰后残差窗口自动判敛。',
      path: 'demo://programs/SFD_BaseFlow',
      monitor: {
        file: 'Console1/outputs/sfd_error.txt',
        timeCol: 1,
        valueCol: 2,
        epsilon: '5e-7',
        op: '<',
        consecutive: 30,
        resetZero: true,
        settleWindow: '5'
      },
      fields: [
        {key: 'n', label: '幂律指数 n', var: 'power_n', file: 'src/parameters_2D.f90', line: 42, kind: 'real', default: '1.0', original: '1.0d0', min: '0.2', max: '1.5'},
        {key: 're', label: '雷诺数 Re', var: 'reynolds', file: 'src/parameters_2D.f90', line: 43, kind: 'real', default: '60', original: '60.0d0', min: '1', max: '200'},
        {key: 'cu', label: 'Carreau 数 Cu', var: 'carreau_cu', file: 'src/parameters_2D.f90', line: 44, kind: 'real', default: '0', original: '0.0d0', min: '0', max: '100'},
        {key: 'chi', label: '阻尼系数 χ', var: 'sfd_chi', file: 'src/parameters_2D.f90', line: 61, kind: 'real', default: '1', original: '1.0d0', min: '0.01'},
        {key: 'delta', label: '滤波宽度 Δ', var: 'sfd_delta', file: 'src/parameters_2D.f90', line: 62, kind: 'real', default: '2', original: '2.0d0', min: '0.1'},
        {key: 'dt', label: '时间步长 Δt', var: 'dt', file: 'src/parameters_2D.f90', line: 18, kind: 'real', default: '0.005', original: '0.005d0', advanced: true},
        {key: 'sfdReset', label: '重置步数间隔', var: 'ndt_sfd_reset', file: 'src/parameters_2D.f90', line: 64, kind: 'integer', default: '10000', original: '10000', advanced: true}
      ]
    },
    {
      id: 'prog-lsa-demo',
      version: 3,
      category: 'programs',
      name: 'LSA · 线性稳定性分析',
      mode: 'copy',
      event: 'LSA',
      solver: 'LSA',
      description: '以已收敛的 SFD 稳态基流 BIN 为初场，施加微小脉冲扰动并记录线性升阻力脉冲响应（供 ERA/ROM-LSA 建模）。',
      path: 'demo://programs/LSA_Impulse',
      fields: [
        {key: 'n', label: '幂律指数 n', var: 'power_n', file: 'src/parameters_2D.f90', line: 42, kind: 'real', default: '1.0', original: '1.0d0'},
        {key: 're', label: '雷诺数 Re', var: 'reynolds', file: 'src/parameters_2D.f90', line: 43, kind: 'real', default: '60', original: '60.0d0'},
        {key: 'cu', label: 'Carreau 数 Cu', var: 'carreau_cu', file: 'src/parameters_2D.f90', line: 44, kind: 'real', default: '0', original: '0.0d0'},
        {key: 'amp', label: '脉冲扰动幅值', var: 'amp_impulse', file: 'src/parameters_2D.f90', line: 70, kind: 'real', default: '0.00001', original: '1.0d-5'},
        {key: 'dt', label: '时间步长 Δt', var: 'dt', file: 'src/parameters_2D.f90', line: 18, kind: 'real', default: '0.005', original: '0.005d0', advanced: true}
      ]
    },
    {
      id: 'prog-era-demo',
      version: 5,
      category: 'programs',
      name: 'ERA/ROM-LSA · 降阶稳定性',
      mode: 'copy',
      event: 'ERA',
      solver: 'ERA',
      description: '基于特征系统实现算法（ERA）从 LSA 脉冲响应构建低阶流体状态空间，与圆柱结构方程耦合求解复平面特征根轨迹。',
      path: 'demo://programs/MATLAB_ERA_ROM',
      fields: [
        {key: 't_scope', label: '截断时长 t_scope', var: 't_scope', file: 'main_ERA.m', line: 12, kind: 'real', default: '60', original: '60'},
        {key: 'r', label: 'Hankel 行数 r', var: 'r', file: 'main_ERA.m', line: 14, kind: 'integer', default: '300', original: '300'},
        {key: 's', label: 'Hankel 列数 s', var: 's', file: 'main_ERA.m', line: 15, kind: 'integer', default: '260', original: '260'},
        {key: 'n_states', label: '降阶维数 n_states', var: 'n_states', file: 'main_ERA.m', line: 16, kind: 'integer', default: '24', original: '24'},
        {key: 'm_list', label: '质量比 m*', var: 'm_list', file: 'main_ERA.m', line: 20, kind: 'series', default: '2, 10', original: '[2, 10]'},
        {key: 'Ur_list', label: '折合流速扫描 Uᵣ', var: 'Ur_list', file: 'main_ERA.m', line: 21, kind: 'series', default: '[1.0,12.0;0.2]', original: '1.0:0.2:12.0'},
        {key: 'zeta', label: '结构阻尼比 ζ', var: 'zeta', file: 'main_ERA.m', line: 22, kind: 'real', default: '0', original: '0', advanced: true},
        {key: 'aa', label: '采样步长 aa', var: 'aa', file: 'main_ERA.m', line: 10, kind: 'real', default: '0.005', original: '0.005', sourceMode: 'link', sourceExpr: 'signal.dt', advanced: true},
        {key: 'D', label: '归一化幅值 D', var: 'D', file: 'main_ERA.m', line: 11, kind: 'real', default: '0.00001', original: '1e-5', sourceMode: 'link', sourceExpr: 'signal.amp', advanced: true}
      ]
    },
    {
      id: 'mesh-35k-24',
      version: 1,
      category: 'meshes',
      name: '35K 对称网格 · 24L（示例）',
      mode: 'builtin',
      description: '圆柱绕流与自由振动标准非结构三角形网格（24D 下游尾流长度）。',
      path: 'demo://meshes/35K_24L',
      grid: {family: '35K', length: '24', elements: 35640, nodes: 17938, bounds: [-15, 24, -15, 15], zones: 'shared'}
    },
    {
      id: 'mesh-35k-54',
      version: 1,
      category: 'meshes',
      name: '35K 对称网格 · 54L（示例）',
      mode: 'builtin',
      description: '用于 SFD 稳态基流与 LSA 远尾迹稳定性分析的加长计算域网格（54D 下游尾流长度）。',
      path: 'demo://meshes/35K_54L',
      grid: {family: '35K', length: '54', elements: 46820, nodes: 23472, bounds: [-15, 54, -15, 15], zones: 'local'}
    },
    {
      id: 'script-post-demo',
      version: 1,
      category: 'scripts',
      name: '时程指标与频谱批处理脚本',
      mode: 'copy',
      description: '用于从归置的 disp.txt / cdcl.txt 自动提取振幅极差、FFT 主频、PSD 能量谱与升力-位移相位。',
      path: 'demo://scripts/post_metrics.py',
      fields: []
    }
  ];

  // ---------- 2. Synthetic Hosts, Batches, Jobs (FOM + SFD + LSA) ----------
  const HOSTS = [
    {
      id: 'station1',
      name: '工位一（演示）',
      capacity: 8,
      occupied: 1,
      free: 7,
      connection: 'online',
      lastReport: DEMO_DATE + ' 17:45:00',
      note: '',
      receiverMode: 'login',
      protocol: 21,
      autostart: 'login',
      saveIssue: null
    },
    {
      id: 'station2',
      name: '工位二（演示）',
      capacity: 8,
      occupied: 0,
      free: 8,
      connection: 'online',
      lastReport: DEMO_DATE + ' 17:45:00',
      note: '',
      receiverMode: 'login',
      protocol: 21,
      autostart: 'login',
      saveIssue: null
    }
  ];

  const BATCH_FOM_NEWTON = {
    id: 'batch-fom-newton-60',
    event: 'FOM',
    program: 'fom',
    programName: 'FOM · 圆柱绕流',
    evolution: 'rest',
    dof: 'y',
    mesh: '35K',
    length: 24,
    fluid: '牛顿流体',
    n: '1',
    re: '60',
    cu: '',
    m: '2',
    beta: '0.0625',
    dt: '0.005',
    duration: '400',
    release: '0',
    bin: '2000',
    plt: '4000',
    disp: '20',
    cdcl: '20',
    name: 'FOM · 静止初始演化 · 横向自由度 · 35K / 24L · n = 1 · Re = 60 · m = 2'
  };

  const BATCH_SFD_NEWTON = {
    id: 'batch-sfd-newton-60',
    event: 'SFD',
    program: 'workbench-fem-v1',
    programName: 'SFD · 稳态基流',
    programRef: {id: 'prog-sfd-demo', version: 4},
    meshRef: {id: 'mesh-35k-54', version: 1},
    evolution: 'rest',
    dof: 'fixed',
    mesh: '35K',
    length: 54,
    fluid: '牛顿流体',
    n: '1',
    re: '60',
    cu: '',
    chi: '1',
    delta: '2',
    beta: '0.0625',
    dt: '0.005',
    duration: '600',
    release: '',
    bin: '2000',
    plt: '4000',
    disp: '20',
    cdcl: '20',
    name: 'SFD · 静止初始演化 · 静止 · 35K / 54L · n = 1 · Re = 60 · chi = 1 · delta = 2'
  };

  const BATCH_LSA_NEWTON = {
    id: 'batch-lsa-newton-60',
    event: 'LSA',
    program: 'workbench-fem-v1',
    programName: 'LSA · 线性稳定性分析',
    programRef: {id: 'prog-lsa-demo', version: 3},
    meshRef: {id: 'mesh-35k-54', version: 1},
    evolution: 'rest',
    dof: 'fixed',
    mesh: '35K',
    length: 54,
    fluid: '牛顿流体',
    n: '1',
    re: '60',
    cu: '',
    amp: '0.00001',
    beta: '0.0625',
    dt: '0.005',
    duration: '60',
    release: '',
    bin: '2000',
    plt: '4000',
    disp: '1',
    cdcl: '1',
    name: 'LSA · 静止初始演化 · 静止 · 35K / 54L · n = 1 · Re = 60 · amp = 0.00001'
  };

  const BATCH_SFD_NN = {
    id: 'batch-sfd-nn-45',
    event: 'SFD',
    program: 'workbench-fem-v1',
    programName: 'SFD · 稳态基流',
    programRef: {id: 'prog-sfd-demo', version: 4},
    meshRef: {id: 'mesh-35k-54', version: 1},
    evolution: 'rest',
    dof: 'fixed',
    mesh: '35K',
    length: 54,
    fluid: '非牛顿 · 剪切稀化',
    n: '0.85',
    re: '45',
    cu: '12',
    chi: '1',
    delta: '2',
    beta: '0.0625',
    dt: '0.005',
    duration: '600',
    release: '',
    bin: '2000',
    plt: '4000',
    disp: '20',
    cdcl: '20',
    name: 'SFD · 静止初始演化 · 静止 · 35K / 54L · n = 0.85 · Re = 45 · Cu = 12 · chi = 1 · delta = 2'
  };

  const BATCH_LSA_NN = {
    id: 'batch-lsa-nn-45',
    event: 'LSA',
    program: 'workbench-fem-v1',
    programName: 'LSA · 线性稳定性分析',
    programRef: {id: 'prog-lsa-demo', version: 3},
    meshRef: {id: 'mesh-35k-54', version: 1},
    evolution: 'rest',
    dof: 'fixed',
    mesh: '35K',
    length: 54,
    fluid: '非牛顿 · 剪切稀化',
    n: '0.85',
    re: '45',
    cu: '12',
    amp: '0.00001',
    beta: '0.0625',
    dt: '0.005',
    duration: '60',
    release: '',
    bin: '2000',
    plt: '4000',
    disp: '1',
    cdcl: '1',
    name: 'LSA · 静止初始演化 · 静止 · 35K / 54L · n = 0.85 · Re = 45 · Cu = 12 · amp = 0.00001'
  };

  const BATCHES = [BATCH_FOM_NEWTON, BATCH_SFD_NEWTON, BATCH_LSA_NEWTON, BATCH_SFD_NN, BATCH_LSA_NN];

  // Textbook synthetic VIV lock-in curve for FOM n=1, Re=60, m=2 across Ur=3..9
  const FOM_SPEED_TABLE = [
    {ur: 3.0, ay: 0.012, acl: 0.045, acd: 1.382, fy: 0.132, phi: 14.5},
    {ur: 4.0, ay: 0.048, acl: 0.118, acd: 1.415, fy: 0.136, phi: 26.2},
    {ur: 5.0, ay: 0.342, acl: 0.426, acd: 1.724, fy: 0.168, phi: 48.0},
    {ur: 6.0, ay: 0.418, acl: 0.382, acd: 1.812, fy: 0.156, phi: 92.4},
    {ur: 7.0, ay: 0.285, acl: 0.194, acd: 1.618, fy: 0.141, phi: 146.8},
    {ur: 8.0, ay: 0.094, acl: 0.088, acd: 1.448, fy: 0.135, phi: 168.2},
    {ur: 9.0, ay: 0.024, acl: 0.052, acd: 1.390, fy: 0.133, phi: 173.0}
  ];

  const FOM_JOBS = FOM_SPEED_TABLE.map((row, i) => ({
    id: 'demo-fom-ur-' + String(row.ur).replace('.', '_'),
    batch: BATCH_FOM_NEWTON.id,
    event: 'FOM',
    name: BATCH_FOM_NEWTON.name,
    host: i % 2 === 0 ? 'station1' : 'station2',
    speed: row.ur,
    execution: 1,
    status: '待后处理',
    sync: '已同步',
    syncNote: '',
    detail: '本机核心数据已校验 · 演示合成算例',
    outcome: '',
    progress: 400,
    previewAt: 400,
    updated: OLD_DATE + ' 18:20:0' + i,
    postState: 'done',
    metrics: {
      Ay_bar: 0.0,
      Ay_max1: row.ay,
      Ay_max2: row.ay,
      Ay_rms: +(row.ay * 0.707).toFixed(4),
      Acl_bar: 0.0,
      Acl_max1: row.acl,
      Acl_max2: row.acl,
      Acl_rms: +(row.acl * 0.707).toFixed(4),
      Acd_bar: row.acd,
      Acd_max1: +(row.acl * 0.18).toFixed(4),
      Acd_max2: +(row.acl * 0.18).toFixed(4),
      Acd_rms: +(row.acl * 0.12).toFixed(4),
      fy_fft: row.fy,
      fy_psd: row.fy,
      fcl_fft: row.fy,
      fcl_psd: row.fy,
      Phi_CLY: row.phi
    }
  }));

  const JOBS = [
    ...FOM_JOBS,
    {
      id: 'demo-sfd-newton-60',
      batch: BATCH_SFD_NEWTON.id,
      event: 'SFD',
      name: BATCH_SFD_NEWTON.name,
      host: 'station1',
      speed: 0,
      execution: 1,
      status: '待后处理',
      sync: '已同步',
      syncNote: '',
      detail: '达到峰后残差收敛判据自动结束 · 核心数据已校验',
      outcome: '自动判敛通过（峰后窗口 5.0）',
      progress: 420,
      previewAt: 420,
      updated: PREV_DATE + ' 14:18:22',
      metrics: {Residual_Final: 4.18e-8, Residual_Mean: 4.55e-8}
    },
    {
      id: 'demo-lsa-newton-60',
      batch: BATCH_LSA_NEWTON.id,
      event: 'LSA',
      name: BATCH_LSA_NEWTON.name,
      host: 'station1',
      speed: 0,
      execution: 1,
      status: '待后处理',
      sync: '已同步',
      syncNote: '',
      detail: '站内引用 SFD 基流（t = 420）· 核心数据已校验',
      outcome: '',
      progress: 60,
      previewAt: 60,
      updated: PREV_DATE + ' 19:05:11',
      metrics: {Growth_Rate: 0.014, Dominant_Frequency: 0.78}
    },
    {
      id: 'demo-sfd-nn-45',
      batch: BATCH_SFD_NN.id,
      event: 'SFD',
      name: BATCH_SFD_NN.name,
      host: 'station1',
      speed: 0,
      execution: 1,
      status: '计算中',
      sync: '',
      syncNote: '',
      detail: 'Release|x64 · 峰后残差监测中（t = 280 / 600）',
      outcome: '',
      progress: 280,
      previewAt: 280,
      pausable: true,
      canFinish: false,
      updated: DEMO_DATE + ' 17:44:50'
    },
    {
      id: 'demo-lsa-nn-45',
      batch: BATCH_LSA_NN.id,
      event: 'LSA',
      name: BATCH_LSA_NN.name,
      host: 'station2',
      speed: 0,
      execution: 1,
      status: '待后处理',
      sync: '已同步',
      syncNote: '',
      detail: '站内引用 SFD 基流（t = 380）· 核心数据已校验',
      outcome: '',
      progress: 60,
      previewAt: 60,
      updated: DEMO_DATE + ' 11:32:04',
      metrics: {Growth_Rate: -0.018, Dominant_Frequency: 0.72}
    }
  ];

  // ---------- 3. Synthetic ERA/ROM-LSA Eigenvalue Root-Locus Data ----------
  function buildEraPoints(mVal, variant) {
    // Synthetic textbook 2-branch coupled fluid-structure eigenvalue loci vs Ur:
    // Fluid Mode (FM) & Structure Mode (SM) in complex plane (sigma, omega).
    const urList = [];
    for (let k = 10; k <= 120; k += 2) urList.push(+(k / 10).toFixed(1));
    const points = [];
    const assigned = [];
    const rng = hash32('era-' + mVal + '-' + variant);
    const shift = variant === 'nn' ? -0.024 : 0.0;
    const peakCenter = mVal <= 3 ? 6.2 : mVal <= 6 ? 6.6 : 7.0;
    const peakAmp = mVal <= 3 ? 0.145 : mVal <= 6 ? 0.095 : 0.068;

    let idx = 1;
    for (const ur of urList) {
      // Branch 1: Structural Mode (SM) — crosses sigma=0 near lock-in onset & end
      const omegaStruct = +(2 * Math.PI / ur).toFixed(5);
      const detune = (ur - peakCenter) / (mVal <= 3 ? 2.15 : 1.75);
      const bell = Math.exp(-detune * detune);
      const sigmaSM = +(shift - 0.036 + peakAmp * bell + (rng() - 0.5) * 0.0012).toFixed(5);
      const omegaSM = +(omegaStruct * (1 - 0.06 * bell) + 0.08 * Math.exp(-Math.pow((ur - 5.2) / 1.8, 2))).toFixed(5);
      if (omegaSM >= 0.35 && omegaSM <= 2.35 && sigmaSM >= -0.14 && sigmaSM <= 0.24) {
        points.push([idx++, ur, sigmaSM, omegaSM]);
        assigned.push(1);
      }

      // Branch 2: Fluid Wake Mode (FM) — hovers near wake Strouhal frequency (~0.84 rad/s)
      const wakeOmega = variant === 'nn' ? 0.76 : 0.86;
      const repulse = 0.065 * Math.exp(-Math.pow((ur - (peakCenter - 0.4)) / 1.5, 2));
      const sigmaFM = +(shift + (variant === 'nn' ? -0.015 : 0.016) - 0.042 * bell + (rng() - 0.5) * 0.0012).toFixed(5);
      const omegaFM = +(wakeOmega + repulse * (ur < peakCenter ? 1 : -0.6)).toFixed(5);
      if (omegaFM >= 0.35 && omegaFM <= 2.35 && sigmaFM >= -0.14 && sigmaFM <= 0.24) {
        points.push([idx++, ur, sigmaFM, omegaFM]);
        assigned.push(2);
      }
    }
    return {urList, points, assigned};
  }

  const eraDataM2 = buildEraPoints(2, 'newton');
  const eraDataM10 = buildEraPoints(10, 'newton');
  const eraDataNN = buildEraPoints(5, 'nn');

  const ERA_DETAILS = {
    'demo-era-newton-m2': {
      id: 'demo-era-newton-m2',
      submitted: PREV_DATE + ' 20:12:30',
      completed: PREV_DATE + ' 20:12:44',
      name: 'ERA/ROM-LSA · 静止初始演化 · 横向自由度 · 35K / 54L · 牛顿流体 · n = 1 · Re = 60 · 扰动 = 0.00001 · m = 2',
      executionMode: 'serial',
      submission: 1,
      pool: 1,
      order: 1,
      poolKind: 'serial',
      labels: ['ERA/ROM-LSA', '静止初始演化', '横向自由度', '35K / 54L', '牛顿流体', 'n = 1 · Re = 60 · 扰动 = 0.00001'],
      m: 2,
      program: {id: 'prog-era-demo', version: 5},
      programName: 'ERA/ROM-LSA · 降阶稳定性',
      source: 'demo-lsa-newton-60',
      inputLabel: 'LSA · 静止初始演化 · 固定 · 35K / 54L · n = 1 · Re = 60 · amp = 0.00001（演示合成算例）',
      params: {aa: 0.005, D: 1e-5, t_scope: 60, r: 300, s: 260, n_states: 24, m_list: [2], zeta: 0, Ur_list: eraDataM2.urList},
      values: {t_scope: '60', r: '300', s: '260', n_states: '24', m_list: '2', Ur_list: '[1.0,12.0;0.2]', zeta: '0', aa: '0.005', D: '0.00001'},
      signal: {dt: 0.005, amp: 1e-5, stop: 12000, nr: 300, nc: 260},
      bounds: [-0.12, 0.20, 0.35, 2.4],
      status: '已识别',
      reason: '牛顿流体低质量比耦合模态锁频基准示例',
      tag: '示例算例',
      error: '',
      revision: 2,
      result: '演示结果-已识别',
      directory: 'demo://era/Newton_Re60_m2',
      branches: [
        {name: '结构模态 (SM)', boxes: [[-0.06, 0.16, 0.38, 2.30]]},
        {name: '流体尾涡模态 (FM)', boxes: []}
      ],
      pending: [],
      points: eraDataM2.points,
      assigned: eraDataM2.assigned,
      count: eraDataM2.points.length
    },
    'demo-era-newton-m10': {
      id: 'demo-era-newton-m10',
      submitted: PREV_DATE + ' 20:15:02',
      completed: PREV_DATE + ' 20:15:18',
      name: 'ERA/ROM-LSA · 静止初始演化 · 横向自由度 · 35K / 54L · 牛顿流体 · n = 1 · Re = 60 · 扰动 = 0.00001 · m = 10',
      executionMode: 'serial',
      submission: 1,
      pool: 1,
      order: 2,
      poolKind: 'serial',
      labels: ['ERA/ROM-LSA', '静止初始演化', '横向自由度', '35K / 54L', '牛顿流体', 'n = 1 · Re = 60 · 扰动 = 0.00001'],
      m: 10,
      program: {id: 'prog-era-demo', version: 5},
      programName: 'ERA/ROM-LSA · 降阶稳定性',
      source: 'demo-lsa-newton-60',
      inputLabel: 'LSA · 静止初始演化 · 固定 · 35K / 54L · n = 1 · Re = 60 · amp = 0.00001（演示合成算例）',
      params: {aa: 0.005, D: 1e-5, t_scope: 60, r: 300, s: 260, n_states: 24, m_list: [10], zeta: 0, Ur_list: eraDataM10.urList},
      values: {t_scope: '60', r: '300', s: '260', n_states: '24', m_list: '10', Ur_list: '[1.0,12.0;0.2]', zeta: '0', aa: '0.005', D: '0.00001'},
      signal: {dt: 0.005, amp: 1e-5, stop: 12000, nr: 300, nc: 260},
      bounds: [-0.12, 0.20, 0.35, 2.4],
      status: '待分支识别',
      reason: '可在下方复平面交互框选模态分支并演示一键识别',
      tag: '可交互框选',
      error: '',
      revision: 1,
      result: '演示结果-待识别',
      directory: 'demo://era/Newton_Re60_m10',
      branches: [],
      pending: [
        {name: '流体模态 (FM)', boxes: [[-0.08, 0.04, 0.78, 0.98]]},
        {name: '结构模态 (SM)', boxes: []}
      ],
      points: eraDataM10.points,
      assigned: eraDataM10.assigned,
      count: eraDataM10.points.length
    },
    'demo-era-nn-m5': {
      id: 'demo-era-nn-m5',
      submitted: DEMO_DATE + ' 13:40:10',
      completed: DEMO_DATE + ' 13:40:25',
      name: 'ERA/ROM-LSA · 静止初始演化 · 横向自由度 · 35K / 54L · 非牛顿 · 剪切稀化 · n = 0.85 · Re = 45 · Cu = 12 · 扰动 = 0.00001 · m = 5',
      executionMode: 'serial',
      submission: 2,
      pool: 2,
      order: 1,
      poolKind: 'serial',
      labels: ['ERA/ROM-LSA', '静止初始演化', '横向自由度', '35K / 54L', '非牛顿 · 剪切稀化', 'n = 0.85 · Re = 45 · Cu = 12 · 扰动 = 0.00001'],
      m: 5,
      program: {id: 'prog-era-demo', version: 5},
      programName: 'ERA/ROM-LSA · 降阶稳定性',
      source: 'demo-lsa-nn-45',
      inputLabel: 'LSA · 静止初始演化 · 固定 · 35K / 54L · n = 0.85 · Re = 45 · Cu = 12 · amp = 0.00001（演示合成算例）',
      params: {aa: 0.005, D: 1e-5, t_scope: 60, r: 300, s: 260, n_states: 24, m_list: [5], zeta: 0, Ur_list: eraDataNN.urList},
      values: {t_scope: '60', r: '300', s: '260', n_states: '24', m_list: '5', Ur_list: '[1.0,12.0;0.2]', zeta: '0', aa: '0.005', D: '0.00001'},
      signal: {dt: 0.005, amp: 1e-5, stop: 12000, nr: 300, nc: 260},
      bounds: [-0.14, 0.16, 0.35, 2.4],
      status: '已识别',
      reason: '非牛顿剪切稀化耦合稳定性示例（脱敏合成数据）',
      tag: '示例算例',
      error: '',
      revision: 2,
      result: '演示结果-已识别',
      directory: 'demo://era/ShearThinning_n085_Re45_m5',
      branches: [
        {name: '结构模态 (SM)', boxes: [[-0.08, 0.12, 0.38, 2.30]]},
        {name: '流体尾涡模态 (FM)', boxes: []}
      ],
      pending: [],
      points: eraDataNN.points,
      assigned: eraDataNN.assigned,
      count: eraDataNN.points.length
    }
  };

  function eraIndex() {
    return Object.values(ERA_DETAILS).map(({points, assigned, ...meta}) => meta);
  }

  // ---------- 4. Synthetic Events Timeline ----------
  const EVENTS = [
    {date: DEMO_DATE, time: '17:40:12', kind: '计算中', name: BATCH_SFD_NN.name, host: '工位一（演示）', text: 'Release|x64 · 峰后残差监测中（t = 280）', event: 'SFD', jobId: 'demo-sfd-nn-45'},
    {date: DEMO_DATE, time: '13:40:25', kind: '分支识别完成', name: ERA_DETAILS['demo-era-nn-m5'].name, host: '本机', text: '已识别 2 条模态分支（SM / FM）', event: 'ERA', jobId: 'demo-era-nn-m5'},
    {date: DEMO_DATE, time: '11:32:04', kind: '核心数据已同步', name: BATCH_LSA_NN.name, host: '工位二（演示）', text: 'disp.txt、cdcl.txt SHA-256 校验通过', event: 'LSA', jobId: 'demo-lsa-nn-45'},
    {date: DEMO_DATE, time: '10:15:40', kind: '监测恢复', name: '工位', host: '工位一（演示）', text: '已收到连续心跳（pulse.json 轻量摘要）'},
    {date: DEMO_DATE, time: '10:15:18', kind: '监测中断', name: '工位', host: '工位一（演示）', text: '演示异常日志示例：短时网络抖动，15 秒后自动恢复'},
    {date: PREV_DATE, time: '20:15:18', kind: '计算完成', name: ERA_DETAILS['demo-era-newton-m10'].name, host: '本机', text: '顺序 · 池 1 · 待分支识别', event: 'ERA', jobId: 'demo-era-newton-m10'},
    {date: PREV_DATE, time: '20:12:44', kind: '分支识别完成', name: ERA_DETAILS['demo-era-newton-m2'].name, host: '本机', text: '已识别 2 条模态分支 · 锁频区间过零点已提取', event: 'ERA', jobId: 'demo-era-newton-m2'},
    {date: PREV_DATE, time: '19:05:11', kind: '核心数据已同步', name: BATCH_LSA_NEWTON.name, host: '工位一（演示）', text: '站内引用 SFD 基流（t = 420）· 脉冲响应同步完成', event: 'LSA', jobId: 'demo-lsa-newton-60'},
    {date: PREV_DATE, time: '14:18:22', kind: '计算完成', name: BATCH_SFD_NEWTON.name, host: '工位一（演示）', text: '峰后残差窗口判据通过（末次残差 4.18e-8 < 5e-7）', event: 'SFD', jobId: 'demo-sfd-newton-60'},
    {date: OLD_DATE, time: '18:20:06', kind: '核心数据已同步', name: BATCH_FOM_NEWTON.name, host: '工位一（演示）', text: '完成 Uᵣ = 3.0～9.0 共 7 组全阶计算与后处理指标汇总', event: 'FOM', jobId: 'demo-fom-ur-6'}
  ];

  // ---------- 5. Synthetic Analytical Waveforms (/api/traces & /api/sfd-preview) ----------
  function makeTraces(jobId) {
    const job = JOBS.find(j => j.id === jobId);
    if (!job) return null;
    const disp = [];
    const cdcl = [];

    if (job.event === 'LSA') {
      // Synthetic linear impulse response CL(t) well inside ±7e-7, CD ~ steady base drag.
      const isGrowing = jobId === 'demo-lsa-newton-60';
      const sigma = isGrowing ? 0.014 : -0.018;
      const omega = isGrowing ? 0.78 : 0.72;
      const baseCd = isGrowing ? 1.385 : 1.462;
      const amp0 = isGrowing ? 1.8e-7 : 5.2e-7;
      for (let i = 0; i <= 600; i++) {
        const t = +(i * 0.1).toFixed(3);
        const env = amp0 * Math.exp(sigma * t) * (1 - Math.exp(-t / 1.8));
        const cl = env * Math.sin(omega * t + 0.35);
        const cd = baseCd + 1.2e-7 * Math.exp(-t / 6) * Math.cos(1.4 * t);
        disp.push([t, 0, 0]);
        cdcl.push([t, cd, cl]);
      }
      return {disp, cdcl};
    }

    if (job.event === 'SFD') {
      // Synthetic damped oscillation converging smoothly toward steady base flow.
      const endT = job.progress || 420;
      const baseCd = jobId === 'demo-sfd-newton-60' ? 1.385 : 1.462;
      const steps = 420;
      for (let i = 0; i <= steps; i++) {
        const t = +(endT * i / steps).toFixed(3);
        const decay = Math.exp(-t / 58);
        const cl = 0.28 * decay * Math.sin(0.84 * t);
        const cd = baseCd + 0.24 * Math.exp(-t / 35) + 0.04 * decay * Math.cos(1.68 * t);
        disp.push([t, 0, 0]);
        cdcl.push([t, cd, cl]);
      }
      return {disp, cdcl};
    }

    // FOM synthetic VIV response matching table metrics
    const row = FOM_SPEED_TABLE.find(r => r.ur === Number(job.speed)) || FOM_SPEED_TABLE[2];
    const endT = 400;
    const steps = 500;
    const omega = 2 * Math.PI * row.fy;
    const phaseRad = row.phi * Math.PI / 180;
    for (let i = 0; i <= steps; i++) {
      const t = +(endT * i / steps).toFixed(3);
      const ramp = 1 - Math.exp(-t / 55);
      const y = row.ay * ramp * Math.sin(omega * t);
      const x = 0.06 * row.ay * ramp * Math.sin(2 * omega * t + 0.4);
      const cl = row.acl * ramp * Math.sin(omega * t + phaseRad);
      const cd = row.acd + 0.16 * row.acl * ramp * Math.cos(2 * omega * t);
      disp.push([t, x, y]);
      cdcl.push([t, cd, cl]);
    }
    return {disp, cdcl};
  }

  function makeSfdPreview(jobId) {
    const isRunning = jobId === 'demo-sfd-nn-45';
    const endT = isRunning ? 280 : 420;
    const threshold = 5e-7;
    const trace = [];
    for (let i = 0; i <= 140; i++) {
      const t = +(endT * i / 140).toFixed(2);
      // Periodic gentle reset bumps every 50 time units + smooth exponential decay
      const mod = t % 50;
      const bump = 1 + 0.65 * Math.exp(-mod / 6);
      const base = isRunning
        ? 0.08 * Math.exp(-t / 27) + 1.8e-6
        : 0.08 * Math.exp(-t / 27) + 3.2e-8;
      const lo = Math.max(2e-8, base * 0.78 * bump);
      const hi = Math.max(lo * 1.08, base * 1.24 * bump);
      trace.push([t, lo, hi]);
    }
    const tail = [];
    const tailStart = endT - 12;
    for (let i = 0; i < 40; i++) {
      const t = +(tailStart + 12 * i / 39).toFixed(3);
      const frac = i / 39;
      const v = isRunning
        ? 3.8e-6 * Math.exp(-0.55 * frac) + 4e-7 * Math.sin(i * 0.7) * 0.12
        : 5.8e-7 * Math.exp(-2.65 * frac) + 1.1e-8 * Math.cos(i * 0.5) * 0.15;
      tail.push([t, Math.max(3.5e-8, v)]);
    }
    const lastErr = tail.at(-1)[1];
    return {
      enabled: true,
      live: isRunning,
      stale: false,
      passed: !isRunning,
      peakMode: true,
      op: '<',
      threshold,
      window: 5,
      minimum: 30,
      reset: 50,
      resets: Math.floor(endT / 50),
      progress: endT,
      time: endT,
      error: lastErr,
      count: isRunning ? 0 : 35,
      span: isRunning ? 0 : 6.15,
      reason: isRunning ? '残差持续下降中，尚未跌破阈值 5.00e-7' : '峰后回弹已结束，残差连续 6.15 时间单位稳定低于阈值',
      saved: DEMO_DATE + (isRunning ? ' 17:44:50' : ' 14:18:22'),
      trace,
      tail
    };
  }

  // ---------- 6. Mock Response Helper & Fetch Interceptor ----------
  function jsonResponse(body, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(body), {
      status,
      headers: {'Content-Type': 'application/json; charset=utf-8'}
    }));
  }

  function readonlyError(actionText) {
    return jsonResponse({
      error: '当前为只读离线演示版（全部为脱敏合成示例数据），不支持执行「' + actionText + '」写入或实际提交。'
    }, 400);
  }

  function handleBenchPost(body) {
    const action = body?.action;
    const prog = RESOURCES.find(r => r.id === body?.id);
    if (action === 'run-options') {
      if (!prog) return jsonResponse({error: '未找到示例程序'}, 404);
      return jsonResponse({
        event: prog.event,
        duration: prog.event === 'LSA' ? '60' : '600',
        mass: '2',
        protocol: 21,
        records: JOBS.filter(j => j.event === prog.event && j.status === '待后处理').map(j => ({
          id: j.id,
          label: j.name + ' · t = ' + j.progress
        }))
      });
    }
    if (action === 'base-choices') {
      const sfdCases = JOBS.filter(j => j.event === 'SFD' && j.status === '待后处理').map(j => ({
        id: j.id,
        label: j.name.replace(' · 静止 · ', ' · 固定 · ') + ' · 第 1 次 · 工位一（演示） · t = ' + j.progress
      }));
      const bins = body?.baseId
        ? [
            {step: 84000, time: 420, file: 'restart_0084000.bin'},
            {step: 80000, time: 400, file: 'restart_0080000.bin'},
            {step: 76000, time: 380, file: 'restart_0076000.bin'}
          ]
        : [];
      return jsonResponse({cases: sfdCases, bins});
    }
    if (action === 'run-plan' || action === 'preview') {
      const vals = body?.values || {};
      const edits = (prog?.fields || []).map(f => ({
        file: f.file,
        line: f.line,
        var: f.var,
        before: f.original,
        after: vals[f.key] != null ? String(vals[f.key]) : f.default
      }));
      return jsonResponse({
        name: (prog?.name || '示例工况') + ' · 演示参数校验',
        event: prog?.event || 'SFD',
        buildMode: body?.buildMode || 'Release',
        duration: body?.duration || (prog?.event === 'LSA' ? '60' : '600'),
        dt: vals.dt || '0.005',
        count: 1,
        points: [0],
        runHash: 'demo-preview-hash',
        monitor: !!body?.monitorEnabled,
        edits,
        base: prog?.event === 'LSA'
          ? {id: 'demo-sfd-newton-60', file: 'restart_0084000.bin', time: 420, label: 'SFD · n = 1 · Re = 60（演示）', automatic: true}
          : null
      });
    }
    if (action === 'reference-options') {
      return jsonResponse({records: JOBS.filter(j => j.status === '待后处理').map(j => ({id: j.id, label: j.name}))});
    }
    return readonlyError('修改工作台资源');
  }

  function handleEraPost(body) {
    const action = body?.action;
    if (action === 'options') {
      return jsonResponse({
        matlab: 'MATLAB R2024a（离线演示模拟）',
        capacity: 2,
        serialTarget: 1,
        sources: [
          {
            id: 'demo-lsa-newton-60',
            sourceHash: 'demo-src-newton',
            dt: 0.005,
            amp: 0.00001,
            label: 'LSA · 固定 · 35K / 54L · n = 1 · Re = 60 · amp = 0.00001（合成示例）'
          },
          {
            id: 'demo-lsa-nn-45',
            sourceHash: 'demo-src-nn',
            dt: 0.005,
            amp: 0.00001,
            label: 'LSA · 固定 · 35K / 54L · n = 0.85 · Re = 45 · Cu = 12 · amp = 0.00001（合成示例）'
          }
        ]
      });
    }
    if (action === 'detail') {
      const item = ERA_DETAILS[body?.id];
      return item ? jsonResponse(item) : jsonResponse({error: '未找到示例 ERA 记录'}, 404);
    }
    if (action === 'preview') {
      const vals = body?.values || {};
      return jsonResponse({
        params: {
          aa: 0.005,
          D: 0.00001,
          t_scope: Number(vals.t_scope || 60),
          r: Number(vals.r || 300),
          s: Number(vals.s || 260),
          n_states: Number(vals.n_states || 24),
          m_list: vals.m_list || '2, 10',
          Ur_list: vals.Ur_list || '[1.0,12.0;0.2]',
          zeta: Number(vals.zeta || 0)
        },
        signal: {nr: Number(vals.r || 300), nc: Number(vals.s || 260), stop: 12000}
      });
    }
    if (action === 'classify') {
      // Allow interactive in-memory branch classification inside the browser demo!
      const item = ERA_DETAILS[body?.id];
      if (!item) return jsonResponse({error: '未找到示例 ERA 记录'}, 404);
      const branches = Array.isArray(body?.branches) ? body.branches : [];
      const inBox = (x, y, b) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3];
      const restIdx = branches.findIndex(br => !br.boxes?.length);
      item.assigned = item.points.map(([, , x, y]) => {
        for (let i = 0; i < branches.length; i++) {
          if (branches[i].boxes?.some(b => inBox(x, y, b))) return i + 1;
        }
        return restIdx >= 0 ? restIdx + 1 : 0;
      });
      item.branches = branches;
      item.pending = [];
      item.status = '已识别';
      item.revision += 1;
      return jsonResponse({ok: true});
    }
    return readonlyError('ERA 队列写入/外部调用');
  }

  const realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function demoFetch(input, init) {
    const raw = typeof input === 'string' ? input : input?.url || '';
    let path = raw;
    let search = '';
    try {
      const u = new URL(raw, 'http://demo.local');
      path = u.pathname;
      search = u.search;
    } catch {
      const q = raw.indexOf('?');
      if (q >= 0) {
        path = raw.slice(0, q);
        search = raw.slice(q);
      }
    }
    const method = (init?.method || 'GET').toUpperCase();
    let body = null;
    if (init?.body && typeof init.body === 'string') {
      try { body = JSON.parse(init.body); } catch { body = null; }
    }

    if (path === '/api/state' && method === 'GET') {
      return jsonResponse({
        token: TOKEN,
        hosts: HOSTS,
        batches: BATCHES,
        jobs: JOBS,
        historyBatches: [],
        historyJobs: [],
        era: eraIndex(),
        events: EVENTS,
        resultVersion: 1,
        fomMeshes: ['35K'],
        fomModes: ['rest', 'frozen', 'up', 'down'],
        replacementSupport: true
      });
    }
    if (path === '/api/bench' && method === 'GET') {
      return jsonResponse({token: TOKEN, resources: RESOURCES, libraryError: ''});
    }
    if (path === '/api/bench' && method === 'POST') {
      return handleBenchPost(body);
    }
    if (path === '/api/bench-hosts' && method === 'GET') {
      return jsonResponse({hosts: HOSTS});
    }
    if (path.startsWith('/api/traces/') && method === 'GET') {
      const id = decodeURIComponent(path.slice('/api/traces/'.length));
      const data = makeTraces(id);
      return data ? jsonResponse(data) : jsonResponse({error: '暂无示例时程'}, 404);
    }
    if (path.startsWith('/api/sfd-preview/') && method === 'GET') {
      const id = decodeURIComponent(path.slice('/api/sfd-preview/'.length));
      return jsonResponse(makeSfdPreview(id));
    }
    if (path === '/api/era' && method === 'POST') {
      return handleEraPost(body);
    }
    if (path.startsWith('/api/')) {
      return readonlyError(path.replace('/api/', ''));
    }
    if (realFetch) return realFetch(input, init);
    return Promise.reject(new Error('Offline demo fetch unavailable: ' + raw));
  };
})();
