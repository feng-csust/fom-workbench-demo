(() => {
  'use strict';

  // Standalone showcase mock API for the offline/static demo bundle ONLY.
  // Uses 100% synthetic textbook benchmark data — zero real research files, IPs, or solver code.
  window.__DEMO_MOCK__ = true;

  const TOKEN = 'demo-readonly-token';
  function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const DEMO_DATE = daysAgo(0);
  const PREV_DATE = daysAgo(2);
  const MID_DATE = daysAgo(3);
  const OLD_DATE = daysAgo(6);
  const GIB = 1024 ** 3;
  const MIB = 1024 ** 2;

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
      pairedArrays: false,
      description: '全阶有限元流固耦合主程序（演示占位入口，支持单自由度/双自由度/固定圆柱与统一折合流速序列扫描）。',
      path: 'demo://builtin/FOM_Solver',
      fields: []
    },
    {
      id: 'prog-fom-sweep-demo',
      version: 2,
      category: 'programs',
      name: 'FOM · 连续演化',
      mode: 'copy',
      event: 'FOM',
      solver: 'FOM',
      pairedArrays: true,
      description: '单工程连续折合流速演化（支持递增/递减分支迟滞研究、统一 [起点,终点;步长] 序列语法与独立 FOM 流场继承）。',
      path: 'demo://programs/FOM_Continuous_Sweep',
      fields: [
        {key: 'n', label: '幂律指数 n', var: 'power_n', file: 'src/parameters_2D.f90', line: 42, kind: 'real', default: '1.0', original: '1.0d0', min: '0.2', max: '1.5'},
        {key: 're', label: '雷诺数 Re', var: 'reynolds', file: 'src/parameters_2D.f90', line: 43, kind: 'real', default: '60', original: '60.0d0', min: '1', max: '200'},
        {key: 'cu', label: 'Carreau 数 Cu', var: 'carreau_cu', file: 'src/parameters_2D.f90', line: 44, kind: 'real', default: '0', original: '0.0d0', min: '0', max: '100'},
        {key: 'm', label: '质量比 m*', var: 'mass_ratio', file: 'src/parameters_2D.f90', line: 51, kind: 'real', default: '2', original: '2.0d0', min: '0.5'},
        {key: 'ur_list', label: '连续折合流速序列 Uᵣ', var: 'ur_values', file: 'src/parameters_2D.f90', line: 56, kind: 'array', default: '[5.0,7.0;0.5]', original: '(/5.0d0, 5.5d0, 6.0d0, 6.5d0, 7.0d0/)'},
        {key: 't_duration_list', label: '各段计算时长', var: 't_durations', file: 'src/parameters_2D.f90', line: 57, kind: 'array', default: '300, 300, 300, 300, 300', original: '(/300.0d0, 300.0d0, 300.0d0, 300.0d0, 300.0d0/)'},
        {key: 'dt', label: '时间步长 Δt', var: 'dt', file: 'src/parameters_2D.f90', line: 18, kind: 'real', default: '0.005', original: '0.005d0', advanced: true}
      ]
    },
    {
      id: 'prog-sfd-demo',
      version: 4,
      category: 'programs',
      name: 'SFD · 稳态基流',
      mode: 'copy',
      event: 'SFD',
      solver: 'SFD',
      pairedArrays: false,
      description: '选择性频率阻尼（Selective Frequency Damping）稳态基流求解接口，内置峰后残差窗口自动判敛。',
      path: 'demo://programs/SFD_BaseFlow',
      monitor: {
        file: 'Console1/outputs/sfd_error.txt',
        timeCol: 1,
        valueCol: 2,
        epsilon: '1e-6',
        op: '<=',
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
      pairedArrays: false,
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
      pairedArrays: false,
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

  // ---------- 2. Synthetic Hosts, Batches, Jobs (FOM + Continuous FOM + SFD + LSA) ----------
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
      protocol: 23,
      peerTransfer: true,
      autostart: 'login',
      saveIssue: null
    },
    {
      id: 'station2',
      name: '工位二（演示）',
      capacity: 8,
      occupied: 1,
      free: 7,
      connection: 'online',
      lastReport: DEMO_DATE + ' 17:45:00',
      note: '',
      receiverMode: 'login',
      protocol: 23,
      peerTransfer: true,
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
    tag: '基准对照',
    name: 'FOM · 静止初始演化 · 横向自由度 · 35K / 24L · n = 1 · Re = 60 · m = 2'
  };

  const SWEEP_STAGES = [
    {speed: '5', start: 0, end: 300, duration: 300},
    {speed: '5.5', start: 300, end: 600, duration: 300},
    {speed: '6', start: 600, end: 900, duration: 300},
    {speed: '6.5', start: 900, end: 1200, duration: 300},
    {speed: '7', start: 1200, end: 1500, duration: 300}
  ];

  const BATCH_FOM_SWEEP = {
    id: 'batch-fom-sweep-up-60',
    event: 'FOM',
    program: 'workbench-fem-v1',
    programName: 'FOM · 连续演化',
    programRef: {id: 'prog-fom-sweep-demo', version: 2},
    meshRef: {id: 'mesh-35k-24', version: 1},
    evolution: 'up',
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
    duration: '1500',
    release: '0',
    bin: '2000',
    plt: '4000',
    disp: '20',
    cdcl: '20',
    stages: SWEEP_STAGES,
    tag: '连续迟滞扫描',
    name: 'FOM · 连续演化-递增 · 横向自由度 · 35K / 24L · n = 1 · Re = 60 · m = 2'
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

  const BATCH_CLEANED_DEMO = {
    id: 'batch-cleaned-demo',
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

  const BATCHES = [
    BATCH_FOM_NEWTON,
    BATCH_FOM_SWEEP,
    BATCH_SFD_NEWTON,
    BATCH_LSA_NEWTON,
    BATCH_SFD_NN,
    BATCH_LSA_NN,
    BATCH_CLEANED_DEMO
  ];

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
    submission: 1,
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
    submitted: OLD_DATE + ' 09:10:0' + i,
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
      submission: 2,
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
      early: true,
      progress: 420,
      previewAt: 420,
      submitted: MID_DATE + ' 10:05:12',
      updated: PREV_DATE + ' 14:18:22',
      metrics: {Residual_Final: 4.18e-8, Residual_Mean: 4.55e-8}
    },
    {
      id: 'demo-lsa-newton-60',
      batch: BATCH_LSA_NEWTON.id,
      submission: 3,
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
      submitted: PREV_DATE + ' 15:20:08',
      updated: PREV_DATE + ' 19:05:11',
      metrics: {Growth_Rate: 0.014, Dominant_Frequency: 0.78}
    },
    {
      id: 'demo-lsa-nn-45',
      batch: BATCH_LSA_NN.id,
      submission: 4,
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
      submitted: PREV_DATE + ' 21:10:00',
      updated: DEMO_DATE + ' 11:32:04',
      metrics: {Growth_Rate: -0.018, Dominant_Frequency: 0.72}
    },
    {
      id: 'demo-fom-cleaned',
      batch: BATCH_CLEANED_DEMO.id,
      submission: 5,
      event: 'FOM',
      name: BATCH_CLEANED_DEMO.name,
      host: 'station2',
      speed: 4.5,
      execution: 1,
      status: '已清理',
      sync: '',
      syncNote: '',
      detail: '演示误提交后已撤销并清理释放工位空间',
      outcome: '已清理',
      progress: 45,
      previewAt: 0,
      submitted: PREV_DATE + ' 16:00:00',
      updated: PREV_DATE + ' 16:12:40'
    },
    {
      id: 'demo-sfd-nn-45',
      batch: BATCH_SFD_NN.id,
      submission: 6,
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
      submitted: DEMO_DATE + ' 09:30:00',
      updated: DEMO_DATE + ' 17:44:50'
    },
    {
      id: 'demo-fom-sweep-up',
      batch: BATCH_FOM_SWEEP.id,
      submission: 7,
      event: 'FOM',
      name: BATCH_FOM_SWEEP.name,
      host: 'station2',
      speed: '',
      execution: 1,
      status: '计算中',
      sync: '',
      syncNote: '',
      detail: 'Release|x64 · 连续演化第 4 段推进中（t = 960 / 1500 · 预览至 t = 900）',
      outcome: '',
      progress: 960,
      previewAt: 900,
      pausable: true,
      canFinish: false,
      submitted: DEMO_DATE + ' 10:15:00',
      updated: DEMO_DATE + ' 17:44:58'
    }
  ];

  // ---------- 3. Real ERA/ROM-LSA Eigenvalue Root-Locus Data (m = 2, 5, 10) ----------
  const ERA_UR_LIST = Array.from({length: 500}, (_, i) => +((i + 1) * 0.1).toFixed(1));
  const RAW_ERA = window.__DEMO_ERA_DATA__ || {
    m2: {bounds: [-0.1, 0.2, 0.4, 2.4], branches: [], points: [], assigned: []},
    m5: {bounds: [-0.1, 0.3, 0.4, 2.4], branches: [], points: [], assigned: []},
    m10: {bounds: [-0.1, 0.3, 0.4, 2.4], pending: [], points: [], assigned: []}
  };

  const ERA_DETAILS = {
    'demo-era-m2': {
      id: 'demo-era-m2',
      submitted: PREV_DATE + ' 20:12:30',
      completed: PREV_DATE + ' 20:12:44',
      name: 'ERA/ROM-LSA · 静止初始演化 · 横向自由度 · 35K / 54L · 非牛顿 · 剪切稀化 · n = 0.6 · Re = 30 · Cu = 30 · 扰动 = 0.00001 · m = 2',
      executionMode: 'serial',
      submission: 1,
      pool: 1,
      order: 1,
      poolKind: 'serial',
      labels: ['ERA/ROM-LSA', '静止初始演化', '横向自由度', '35K / 54L', '非牛顿 · 剪切稀化', 'n = 0.6 · Re = 30 · Cu = 30 · 扰动 = 0.00001'],
      m: 2,
      program: {id: 'prog-era-demo', version: 5},
      programName: 'ERA/ROM-LSA · 降阶稳定性',
      source: 'demo-lsa-nn-45',
      inputLabel: 'LSA · 静止初始演化 · 固定 · 35K / 54L · n = 0.6 · Re = 30 · Cu = 30 · amp = 0.00001',
      params: {aa: 0.005, q: 1, D: 1e-5, t_scope: 60, alm: 0.05, r: 350, s: 300, n_states: 25, nn: 8000, m_list: [2], zeta: 0, Ur_list: ERA_UR_LIST},
      values: {t_scope: '60', r: '350', s: '300', n_states: '25', nn: '8000', m_list: '2', Ur_list: '[0.1,50;0.1]', zeta: '0', aa: '0.005', D: '0.00001'},
      signal: {dt: 0.005, amp: 1e-5, stop: 12000, nr: 3500, nc: 3000},
      bounds: RAW_ERA.m2.bounds,
      status: '已识别',
      reason: '真实 ERA 特征根轨迹（WMI / WMII / SM 三分支已识别）',
      tag: '真实特征根',
      error: '',
      revision: 2,
      result: '演示结果-已识别',
      directory: 'demo://era/35K_54L_n0.6_Re30_Cu30/m=2',
      branches: RAW_ERA.m2.branches,
      pending: [],
      points: RAW_ERA.m2.points,
      assigned: RAW_ERA.m2.assigned,
      count: RAW_ERA.m2.points.length
    },
    'demo-era-m5': {
      id: 'demo-era-m5',
      submitted: DEMO_DATE + ' 13:40:10',
      completed: DEMO_DATE + ' 13:40:25',
      name: 'ERA/ROM-LSA · 静止初始演化 · 横向自由度 · 35K / 24L · 非牛顿 · 剪切稀化 · n = 0.6 · Re = 40 · Cu = 30 · 扰动 = 0.00001 · m = 5',
      executionMode: 'serial',
      submission: 2,
      pool: 2,
      order: 1,
      poolKind: 'serial',
      labels: ['ERA/ROM-LSA', '静止初始演化', '横向自由度', '35K / 24L', '非牛顿 · 剪切稀化', 'n = 0.6 · Re = 40 · Cu = 30 · 扰动 = 0.00001'],
      m: 5,
      program: {id: 'prog-era-demo', version: 5},
      programName: 'ERA/ROM-LSA · 降阶稳定性',
      source: 'demo-lsa-nn-45',
      inputLabel: 'LSA · 静止初始演化 · 固定 · 35K / 24L · n = 0.6 · Re = 40 · Cu = 30 · amp = 0.00001',
      params: {aa: 0.005, q: 1, D: 1e-5, t_scope: 60, alm: 0.05, r: 350, s: 300, n_states: 25, nn: 8000, m_list: [5], zeta: 0, Ur_list: ERA_UR_LIST},
      values: {t_scope: '60', r: '350', s: '300', n_states: '25', nn: '8000', m_list: '5', Ur_list: '[0.1,50;0.1]', zeta: '0', aa: '0.005', D: '0.00001'},
      signal: {dt: 0.005, amp: 1e-5, stop: 12000, nr: 3500, nc: 3000},
      bounds: RAW_ERA.m5.bounds,
      status: '已识别',
      reason: '真实 ERA 特征根轨迹（WMI / WSMI / WSMII 三分支已识别）',
      tag: '真实特征根',
      error: '',
      revision: 2,
      result: '演示结果-已识别',
      directory: 'demo://era/35K_24L_n0.6_Re40_Cu30/m=5',
      branches: RAW_ERA.m5.branches,
      pending: [],
      points: RAW_ERA.m5.points,
      assigned: RAW_ERA.m5.assigned,
      count: RAW_ERA.m5.points.length
    },
    'demo-era-m10': {
      id: 'demo-era-m10',
      submitted: PREV_DATE + ' 20:15:02',
      completed: PREV_DATE + ' 20:15:18',
      name: 'ERA/ROM-LSA · 静止初始演化 · 横向自由度 · 35K / 24L · 非牛顿 · 剪切稀化 · n = 0.6 · Re = 40 · Cu = 30 · 扰动 = 0.00001 · m = 10',
      executionMode: 'serial',
      submission: 1,
      pool: 1,
      order: 2,
      poolKind: 'serial',
      labels: ['ERA/ROM-LSA', '静止初始演化', '横向自由度', '35K / 24L', '非牛顿 · 剪切稀化', 'n = 0.6 · Re = 40 · Cu = 30 · 扰动 = 0.00001'],
      m: 10,
      program: {id: 'prog-era-demo', version: 5},
      programName: 'ERA/ROM-LSA · 降阶稳定性',
      source: 'demo-lsa-nn-45',
      inputLabel: 'LSA · 静止初始演化 · 固定 · 35K / 24L · n = 0.6 · Re = 40 · Cu = 30 · amp = 0.00001',
      params: {aa: 0.005, q: 1, D: 1e-5, t_scope: 60, alm: 0.05, r: 350, s: 300, n_states: 25, nn: 8000, m_list: [10], zeta: 0, Ur_list: ERA_UR_LIST},
      values: {t_scope: '60', r: '350', s: '300', n_states: '25', nn: '8000', m_list: '10', Ur_list: '[0.1,50;0.1]', zeta: '0', aa: '0.005', D: '0.00001'},
      signal: {dt: 0.005, amp: 1e-5, stop: 12000, nr: 3500, nc: 3000},
      bounds: RAW_ERA.m10.bounds,
      status: '待分支识别',
      reason: '真实 ERA 特征根轨迹，可在下方交互框选模态分支并一键模拟识别',
      tag: '可交互框选',
      error: '',
      revision: 1,
      result: '演示结果-待识别',
      directory: 'demo://era/35K_24L_n0.6_Re40_Cu30/m=10',
      branches: [],
      pending: RAW_ERA.m10.pending,
      points: RAW_ERA.m10.points,
      assigned: RAW_ERA.m10.assigned,
      count: RAW_ERA.m10.points.length
    }
  };

  function eraIndex() {
    return Object.values(ERA_DETAILS).map(({points, assigned, ...meta}) => meta);
  }

  // ---------- 4. Synthetic Events Timeline (powers Calendar + Unified Logs) ----------
  const EVENTS = [
    {date: DEMO_DATE, time: '17:44:58', kind: '计算中', name: BATCH_FOM_SWEEP.name, host: '工位二（演示）', text: 'Release|x64 · 连续演化推进至第 4 段（t = 960 / 1500）', event: 'FOM', jobId: 'demo-fom-sweep-up'},
    {date: DEMO_DATE, time: '17:40:12', kind: '计算中', name: BATCH_SFD_NN.name, host: '工位一（演示）', text: 'Release|x64 · 峰后残差监测中（t = 280 / 600）', event: 'SFD', jobId: 'demo-sfd-nn-45'},
    {date: DEMO_DATE, time: '13:40:25', kind: '分支识别完成', name: ERA_DETAILS['demo-era-m5'].name, host: '本机', text: '已识别 3 条模态分支（WMI / WSMI / WSMII）', event: 'ERA', jobId: 'demo-era-m5'},
    {date: DEMO_DATE, time: '11:32:04', kind: '计算完成', name: BATCH_LSA_NN.name, host: '工位二（演示）', text: '跨日完成（' + PREV_DATE.slice(5) + ' 提交）· disp.txt、cdcl.txt SHA-256 校验通过', event: 'LSA', jobId: 'demo-lsa-nn-45'},
    {date: DEMO_DATE, time: '10:15:40', kind: '监测恢复', name: '工位', host: '工位一（演示）', text: '已收到连续心跳（v23 会话序列递增）'},
    {date: DEMO_DATE, time: '10:15:18', kind: '监测中断', name: '工位', host: '工位一（演示）', text: '演示异常日志示例：短时网络抖动，15 秒后自动恢复'},
    {date: PREV_DATE, time: '20:15:18', kind: '计算完成', name: ERA_DETAILS['demo-era-m10'].name, host: '本机', text: '顺序 · 池 1 · 待分支识别（1134 个特征根）', event: 'ERA', jobId: 'demo-era-m10'},
    {date: PREV_DATE, time: '20:12:44', kind: '分支识别完成', name: ERA_DETAILS['demo-era-m2'].name, host: '本机', text: '已识别 3 条模态分支（WMI / WMII / SM）· SM 零点 Uᵣ = 3.6、8.5', event: 'ERA', jobId: 'demo-era-m2'},
    {date: PREV_DATE, time: '19:05:11', kind: '计算完成', name: BATCH_LSA_NEWTON.name, host: '工位一（演示）', text: '站内引用 SFD 基流（t = 420）· 脉冲响应同步完成', event: 'LSA', jobId: 'demo-lsa-newton-60'},
    {date: PREV_DATE, time: '14:18:22', kind: '计算完成', name: BATCH_SFD_NEWTON.name, host: '工位一（演示）', text: '峰后残差窗口判据通过（末次残差 4.18e-8 ≤ 1e-6）', event: 'SFD', jobId: 'demo-sfd-newton-60'},
    ...FOM_JOBS.map((j, i) => ({
      date: OLD_DATE,
      time: '18:20:0' + i,
      kind: '计算完成',
      name: BATCH_FOM_NEWTON.name,
      host: j.host === 'station1' ? '工位一（演示）' : '工位二（演示）',
      text: '完成 Uᵣ = ' + j.speed + ' 全阶计算与核心时程校验',
      event: 'FOM',
      jobId: j.id
    }))
  ];

  // ---------- 5. Synthetic Warehouse Disk Stats (/api/storage-stats) ----------
  function makeStorageStats() {
    const cases = [
      {
        id: 'demo-fom-sweep-up', kind: 'remote', host: 'station2', hostName: '工位二（演示）',
        name: BATCH_FOM_SWEEP.name, event: 'FOM', speed: '', execution: 1, status: '计算中', stages: 5,
        path: 'demo://station2/jobs/FOM_35K_24L_up_y_Re60_m2',
        totalBytes: Math.round(1.94 * GIB), binBytes: Math.round(1.12 * GIB), pltBytes: Math.round(0.79 * GIB), otherBytes: Math.round(31 * MIB),
        binCount: 162, pltCount: 81, fileCount: 256, localBytes: Math.round(4.2 * MIB), checkedAt: DEMO_DATE + ' 17:44:55', stale: false
      },
      {
        id: 'demo-sfd-newton-60', kind: 'remote', host: 'station1', hostName: '工位一（演示）',
        name: BATCH_SFD_NEWTON.name, event: 'SFD', speed: '', execution: 1, status: '待后处理', stages: 0,
        path: 'demo://station1/archive/SFD_35K_54L_Re60',
        totalBytes: Math.round(1.48 * GIB), binBytes: Math.round(0.64 * GIB), pltBytes: Math.round(0.81 * GIB), otherBytes: Math.round(28 * MIB),
        binCount: 84, pltCount: 42, fileCount: 138, localBytes: Math.round(7.4 * MIB), checkedAt: DEMO_DATE + ' 17:44:50', stale: false
      },
      {
        id: 'demo-sfd-nn-45', kind: 'remote', host: 'station1', hostName: '工位一（演示）',
        name: BATCH_SFD_NN.name, event: 'SFD', speed: '', execution: 1, status: '计算中', stages: 0,
        path: 'demo://station1/jobs/SFD_35K_54L_n0.85_Re45_Cu12',
        totalBytes: Math.round(1.06 * GIB), binBytes: Math.round(0.48 * GIB), pltBytes: Math.round(0.56 * GIB), otherBytes: Math.round(22 * MIB),
        binCount: 56, pltCount: 28, fileCount: 95, localBytes: Math.round(3.1 * MIB), checkedAt: DEMO_DATE + ' 17:44:50', stale: false
      },
      ...FOM_JOBS.map((j, idx) => {
        const binB = Math.round((380 + idx * 14) * MIB);
        const pltB = Math.round((460 + idx * 18) * MIB);
        const othB = Math.round(18 * MIB);
        return {
          id: j.id, kind: 'remote', host: j.host, hostName: j.host === 'station1' ? '工位一（演示）' : '工位二（演示）',
          name: j.name, event: 'FOM', speed: String(j.speed), execution: 1, status: '待后处理', stages: 0,
          path: 'demo://' + j.host + '/archive/FOM_35K_24L_Re60_m2_Ur' + j.speed,
          totalBytes: binB + pltB + othB, binBytes: binB, pltBytes: pltB, otherBytes: othB,
          binCount: 40, pltCount: 20, fileCount: 72, localBytes: Math.round(2.4 * MIB),
          checkedAt: DEMO_DATE + ' 17:44:48', stale: false
        };
      }),
      {
        id: 'demo-lsa-newton-60', kind: 'remote', host: 'station1', hostName: '工位一（演示）',
        name: BATCH_LSA_NEWTON.name, event: 'LSA', speed: '', execution: 1, status: '待后处理', stages: 0,
        path: 'demo://station1/archive/LSA_35K_54L_Re60',
        totalBytes: Math.round(312 * MIB), binBytes: Math.round(118 * MIB), pltBytes: Math.round(180 * MIB), otherBytes: Math.round(14 * MIB),
        binCount: 12, pltCount: 6, fileCount: 30, localBytes: Math.round(1.9 * MIB), checkedAt: DEMO_DATE + ' 17:44:48', stale: false
      },
      {
        id: 'demo-lsa-nn-45', kind: 'remote', host: 'station2', hostName: '工位二（演示）',
        name: BATCH_LSA_NN.name, event: 'LSA', speed: '', execution: 1, status: '待后处理', stages: 0,
        path: 'demo://station2/archive/LSA_35K_54L_n0.85_Re45_Cu12',
        totalBytes: Math.round(296 * MIB), binBytes: Math.round(112 * MIB), pltBytes: Math.round(170 * MIB), otherBytes: Math.round(14 * MIB),
        binCount: 12, pltCount: 6, fileCount: 30, localBytes: Math.round(1.8 * MIB), checkedAt: DEMO_DATE + ' 17:44:48', stale: false
      },
      ...Object.values(ERA_DETAILS).map((e, i) => ({
        id: e.id, kind: 'era', host: 'local', hostName: '本机 MATLAB',
        name: e.name, event: 'ERA', speed: 'm = ' + e.m, execution: 1, status: e.status, stages: 0,
        path: e.directory,
        totalBytes: Math.round((14.6 + i * 2.1) * MIB), binBytes: 0, pltBytes: 0, otherBytes: Math.round((14.6 + i * 2.1) * MIB),
        binCount: 0, pltCount: 0, fileCount: 12, localBytes: Math.round((14.6 + i * 2.1) * MIB),
        checkedAt: DEMO_DATE + ' 17:44:52', stale: false
      }))
    ].sort((a, b) => b.totalBytes - a.totalBytes);

    const sumHost = hid => cases.filter(c => c.host === hid).reduce((acc, c) => {
      acc.bytes += c.totalBytes; acc.bin += c.binBytes; acc.plt += c.pltBytes; acc.other += c.otherBytes; acc.count += 1;
      return acc;
    }, {bytes: 0, bin: 0, plt: 0, other: 0, count: 0});

    const loc = sumHost('local');
    const st1 = sumHost('station1');
    const st2 = sumHost('station2');

    return {
      disks: [
        {
          id: 'local', name: '本机（演示盘）', kind: 'local', location: 'demo://local/platform',
          online: true, stale: false,
          total: Math.round(450 * GIB), used: Math.round(252 * GIB), free: Math.round(198 * GIB), usedPct: 56.0,
          checkedAt: DEMO_DATE + ' 17:44:58',
          managedBytes: Math.round(640 * MIB), managedBinBytes: 0, managedPltBytes: 0, managedCount: loc.count,
          breakdown: {warehouseBytes: Math.round(418 * MIB), dataBytes: Math.round(210 * MIB), postBytes: Math.round(12 * MIB)}
        },
        {
          id: 'station1', name: '工位一（演示）', kind: 'station', location: 'demo://station1/FOM_Workbench',
          online: true, stale: false,
          total: Math.round(760 * GIB), used: Math.round(625 * GIB), free: Math.round(135 * GIB), usedPct: 82.2,
          checkedAt: DEMO_DATE + ' 17:44:58',
          managedBytes: st1.bytes, managedBinBytes: st1.bin, managedPltBytes: st1.plt, managedOtherBytes: st1.other, managedCount: st1.count
        },
        {
          id: 'station2', name: '工位二（演示）', kind: 'station', location: 'demo://station2/FOM_Workbench',
          online: true, stale: false,
          total: Math.round(480 * GIB), used: Math.round(228 * GIB), free: Math.round(252 * GIB), usedPct: 47.5,
          checkedAt: DEMO_DATE + ' 17:44:58',
          managedBytes: st2.bytes, managedBinBytes: st2.bin, managedPltBytes: st2.plt, managedOtherBytes: st2.other, managedCount: st2.count
        }
      ],
      cases,
      summary: {
        totalBytes: cases.reduce((s, c) => s + c.totalBytes, 0),
        binBytes: cases.reduce((s, c) => s + c.binBytes, 0),
        pltBytes: cases.reduce((s, c) => s + c.pltBytes, 0),
        otherBytes: cases.reduce((s, c) => s + c.otherBytes, 0),
        caseCount: cases.length
      },
      scanning: false,
      scanned: cases.length,
      totalScan: cases.length,
      updatedAt: DEMO_DATE + ' 17:44:58'
    };
  }

  function makeNetworkCheck() {
    return {
      checked: DEMO_DATE + ' 17:45:02',
      version: '1.106.6 (Demo)',
      rows: [
        {
          id: 'station1', name: '工位一（演示）', online: true, unsupported: false,
          mode: 'direct', pathMs: 12, tsmpMs: 14, port: 3389, rdpMs: 15, smbMs: 16, readMs: 74,
          age: 2.1, pulseAt: DEMO_DATE + ' 17:45:00', lastReport: DEMO_DATE + ' 17:45:00'
        },
        {
          id: 'station2', name: '工位二（演示）', online: true, unsupported: false,
          mode: 'direct', pathMs: 15, tsmpMs: 17, port: 3389, rdpMs: 18, smbMs: 19, readMs: 82,
          age: 1.8, pulseAt: DEMO_DATE + ' 17:45:00', lastReport: DEMO_DATE + ' 17:45:00'
        }
      ]
    };
  }

  // ---------- 6. Synthetic Analytical Waveforms (/api/traces & /api/sfd-preview) ----------
  function makeTraces(jobId, stageIndex = 0) {
    const job = JOBS.find(j => j.id === jobId);
    if (!job) return null;
    const disp = [];
    const cdcl = [];

    if (jobId === 'demo-fom-sweep-up') {
      // Multi-stage continuous FOM waveform across 3 reached stages (Ur = 5.0 -> 5.5 -> 6.0, t = 0..900)
      const params = [
        {ay: 0.34, acl: 0.42, acd: 1.72, fy: 0.168, phi: 0.84},
        {ay: 0.40, acl: 0.41, acd: 1.79, fy: 0.162, phi: 1.18},
        {ay: 0.44, acl: 0.37, acd: 1.83, fy: 0.155, phi: 1.62}
      ];
      const maxT = 900;
      const steps = 900;
      const st = stageIndex > 0 ? SWEEP_STAGES[stageIndex - 1] : null;
      for (let i = 0; i <= steps; i++) {
        const t = +(maxT * i / steps).toFixed(3);
        if (st && (t <= st.start || t > st.end)) continue;
        const idx = t <= 300 ? 0 : t <= 600 ? 1 : 2;
        const cur = params[idx];
        const prev = idx > 0 ? params[idx - 1] : null;
        const localT = t - idx * 300;
        const blend = prev ? (1 - Math.exp(-localT / 32)) : (1 - Math.exp(-t / 50));
        const ay = prev ? prev.ay + (cur.ay - prev.ay) * blend : cur.ay * blend;
        const acl = prev ? prev.acl + (cur.acl - prev.acl) * blend : cur.acl * blend;
        const acd = prev ? prev.acd + (cur.acd - prev.acd) * blend : cur.acd;
        const omega = 2 * Math.PI * cur.fy;
        const y = ay * Math.sin(omega * t);
        const x = 0.05 * ay * Math.sin(2 * omega * t + 0.3);
        const cl = acl * Math.sin(omega * t + cur.phi);
        const cd = acd + 0.15 * acl * Math.cos(2 * omega * t);
        disp.push([t, x, y]);
        cdcl.push([t, cd, cl]);
      }
      return {disp, cdcl};
    }

    if (job.event === 'LSA') {
      const isGrowing = jobId === 'demo-lsa-newton-60';
      const sigma = isGrowing ? 0.042 : -0.025;
      const omega = isGrowing ? 0.84 : 0.76;
      const baseCd = isGrowing ? 1.385 : 1.462;
      const amp0 = isGrowing ? 4.5e-8 : 5.2e-7;
      for (let i = 0; i <= 600; i++) {
        const t = +(i * 0.1).toFixed(3);
        const impulse = -0.65 * Math.exp(-t / 0.14);
        const wake = amp0 * Math.exp(sigma * t) * Math.sin(omega * t - 0.4);
        const cl = impulse + wake;
        const cd = baseCd - 0.012 * Math.exp(-t / 0.25) + 1.5e-7 * Math.exp(-t / 8) * Math.cos(1.6 * t);
        disp.push([t, 0, 0]);
        cdcl.push([t, cd, cl]);
      }
      return {disp, cdcl};
    }

    if (job.event === 'SFD') {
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
    const threshold = 1e-6;
    const trace = [];
    for (let i = 0; i <= 140; i++) {
      const t = +(endT * i / 140).toFixed(2);
      const mod = t % 50;
      const bump = 1 + 0.65 * Math.exp(-mod / 6);
      const base = isRunning
        ? 0.08 * Math.exp(-t / 27) + 2.4e-6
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
        ? 4.2e-6 * Math.exp(-0.55 * frac) + 4e-7 * Math.sin(i * 0.7) * 0.12
        : 8.8e-7 * Math.exp(-2.65 * frac) + 1.1e-8 * Math.cos(i * 0.5) * 0.15;
      tail.push([t, Math.max(3.5e-8, v)]);
    }
    const lastErr = tail.at(-1)[1];
    return {
      enabled: true,
      live: isRunning,
      stale: false,
      passed: !isRunning,
      peakMode: true,
      op: '<=',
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
      reason: isRunning ? '残差持续下降中，尚未跌破阈值 1.00e-6' : '峰后回弹已结束，残差连续 6.15 时间单位稳定低于阈值',
      saved: DEMO_DATE + (isRunning ? ' 17:44:50' : ' 14:18:22'),
      trace,
      tail
    };
  }

  // ---------- 7. Mock Response Helper & Fetch Interceptor ----------
  function jsonResponse(body, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(body), {
      status,
      headers: {'Content-Type': 'application/json; charset=utf-8'}
    }));
  }

  function readonlyError(actionText) {
    const isEn = typeof document !== 'undefined' && document.documentElement?.lang === 'en';
    return jsonResponse({
      error: isEn
        ? 'Read-only offline demo (synthetic/sample data). Action "' + actionText + '" is disabled.'
        : '当前为只读离线演示版（全部为脱敏合成示例数据），不支持执行「' + actionText + '」写入或实际提交。'
    }, 400);
  }

  function expandDemoSeq(raw) {
    const fn = window.ResearchOperations?.expandRange;
    if (typeof fn === 'function') {
      try {
        return fn(String(raw ?? ''), {ordered: true, allowDuplicates: true, allowNegative: false, allowZero: true});
      } catch {}
    }
    return String(raw ?? '').split(/[,，\s]+/).map(s => s.trim()).filter(Boolean);
  }

  function handleBenchPost(body) {
    const action = body?.action;
    const prog = RESOURCES.find(r => r.id === body?.id);
    if (action === 'run-options') {
      if (!prog) return jsonResponse({error: '未找到示例程序'}, 404);
      return jsonResponse({
        event: prog.event,
        duration: prog.pairedArrays ? '1500' : prog.event === 'LSA' ? '60' : '600',
        mass: '2',
        protocol: 23,
        records: JOBS.filter(j => j.event === prog.event && j.status === '待后处理').map(j => ({
          id: j.id,
          label: j.name + (j.speed ? ' · Uᵣ = ' + j.speed : '') + ' · t = ' + j.progress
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
    if (action === 'flow-choices') {
      const fomCases = FOM_JOBS.map(j => ({
        id: j.id,
        label: j.name + ' · Uᵣ = ' + j.speed + ' · 第 1 次 · ' + (j.host === 'station1' ? '工位一（演示）' : '工位二（演示）') + ' · t = ' + j.progress
      }));
      const bins = body?.initialFlow?.id
        ? [
            {step: 80000, time: 400, file: 'restart_0080000.bin'},
            {step: 76000, time: 380, file: 'restart_0076000.bin'},
            {step: 72000, time: 360, file: 'restart_0072000.bin'}
          ]
        : [];
      return jsonResponse({cases: fomCases, bins});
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
      let totalDuration = body?.duration || (prog?.event === 'LSA' ? '60' : '600');
      let initialFlow = null;
      if (prog?.pairedArrays) {
        const speeds = expandDemoSeq(vals.ur_list || '[5.0,7.0;0.5]');
        const durs = expandDemoSeq(vals.t_duration_list || '300,300,300,300,300');
        const sumD = durs.reduce((s, v) => s + (Number(v) || 0), 0);
        if (sumD > 0) totalDuration = String(sumD);
        if (body?.initialFlow && body.initialFlow.mode !== 'fresh') {
          const firstUr = speeds[0] || '5';
          initialFlow = {
            id: body.initialFlow.id || 'demo-fom-ur-5',
            file: 'restart_0080000.bin',
            time: 400,
            label: 'FOM · n = 1 · Re = 60 · m = 2 · Uᵣ = ' + firstUr + '（演示）',
            automatic: body.initialFlow.mode === 'auto'
          };
        }
      }
      return jsonResponse({
        name: (prog?.name || '示例工况') + ' · 演示参数校验',
        event: prog?.event || 'SFD',
        buildMode: body?.buildMode || 'Release',
        duration: totalDuration,
        dt: vals.dt || '0.005',
        count: 1,
        points: [0],
        runHash: 'demo-preview-hash',
        monitor: !!body?.monitorEnabled,
        edits,
        initialFlow,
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
      const params = new URLSearchParams(search);
      const actScope = params.get('activity') || '';
      const month = params.get('month') || '';
      const day = params.get('day') || '';
      let activity;
      if (actScope === 'recent') {
        activity = {cursor: EVENTS.length, rows: EVENTS.slice(0, 3)};
      } else if (actScope === 'calendar') {
        activity = {
          cursor: EVENTS.length,
          rows: EVENTS.filter(e => e.kind === '计算完成' && (!month || e.date.startsWith(month + '-')))
        };
      } else if (actScope === 'logs') {
        const countMap = new Map();
        const kindSet = new Set();
        for (const e of EVENTS) {
          if (e.kind) kindSet.add(e.kind);
          if (!month || e.date.startsWith(month + '-')) {
            const key = e.date + '\0' + e.kind;
            countMap.set(key, (countMap.get(key) || 0) + 1);
          }
        }
        const counts = Array.from(countMap.entries()).map(([k, c]) => {
          const [d, kind] = k.split('\0');
          return [d, kind, c];
        });
        activity = {
          cursor: EVENTS.length,
          append: false,
          counts,
          kinds: Array.from(kindSet),
          rows: EVENTS.filter(e => !day || e.date === day)
        };
      }
      return jsonResponse({
        token: TOKEN,
        epoch: 'demo-epoch-2',
        historyTag: 'demo-history-2',
        hosts: HOSTS,
        batches: BATCHES,
        jobs: JOBS,
        historyBatches: [],
        historyJobs: [],
        era: eraIndex(),
        events: EVENTS,
        ...(activity ? {activity} : {}),
        resultVersion: 2,
        fomMeshes: ['35K/24', '35K/54'],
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
    if (path === '/api/storage-stats' && (method === 'GET' || method === 'POST')) {
      return jsonResponse(makeStorageStats());
    }
    if (path === '/api/network-check' && method === 'POST') {
      return jsonResponse(makeNetworkCheck());
    }
    if (path.startsWith('/api/traces/') && method === 'GET') {
      const id = decodeURIComponent(path.slice('/api/traces/'.length));
      const stageParam = Number(new URLSearchParams(search).get('stage') || '0') || 0;
      const data = makeTraces(id, stageParam);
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
