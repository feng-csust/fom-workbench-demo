(() => {
  'use strict';

  // Fixed demonstration points make it easy to repeat the same UI checks.
  const originalSpeeds = [
    ...Array.from({length: 21}, (_, index) => 2 + index * 0.5),
    3.6, 3.7, 3.8, 3.9, 7.6, 7.7, 7.8, 7.9, 8.1
  ].sort((left, right) => left - right);

  const shared = {event: 'FOM', mesh: '35K', length: 24};
  const shearThinning = {...shared, fluid: '非牛顿 · 剪切稀化', n: 0.85, re: 45, cu: 12};

  const evolutions = {rest:'静止初始演化', frozen:'冻结黏度场演化', up:'连续演化-递增', down:'连续演化-递减'};
  const dofs = {fixed:'固定', y:'横向自由度', xy:'双自由度'};
  const displayName = name => String(name ?? '').replace(' · 静止 · ', ' · 固定 · ');
  window.ResearchFom = {evolutions, dofs, displayName};

  function researchCaseLabel({event, evolution, dof, mesh, length, n, re, cu, m}) {
    if (event !== 'FOM') return event;
    const numeric = value => value === undefined || value === null || String(value).trim()==='' ? '—' : String(Number(value));
    const fields = ['FOM'];
    // Saved titles identify cases and retain the folder spelling.
    if (evolution || dof) fields.push(evolutions[evolution || 'rest'], dof==='fixed'?'静止':dofs[dof || 'y']);
    fields.push((String(mesh ?? '').trim().toUpperCase() || '—')+' / '+numeric(length)+'L',
      'n = '+numeric(n), 'Re = '+numeric(re));
    if (cu!=null && String(cu).trim()!=='') fields.push('Cu = '+numeric(cu));
    if (dof!=='fixed') fields.push('m = '+numeric(m));
    return fields.join(' · ');
  }

  window.researchCaseLabel = researchCaseLabel;
  window.ResearchArchiveCases = [
    {
      ...shearThinning, id: 'a', m: 2,
      speeds: originalSpeeds
    },
    {
      ...shared, id: 'b', fluid: '牛顿流体', n: 1, re: 108, cu: null, m: 2,
      speeds: [2.5, 3.5, 4, 4.5, 4.8, 5, 5.2, 5.5, 6.5, 8, 9.5, 11]
    },
    {
      ...shearThinning, id: 'c', cu: 40, m: 3,
      speeds: [2, 3, 3.5, 4, 4.2, 4.4, 4.5, 5, 6, 7.5, 9, 10.5, 12]
    },
    {
      ...shearThinning, id: 'd', m: 3,
      speeds: [2.5, 3.5, 4, 5, 5.5, 5.7, 5.8, 6, 6.5, 8, 10]
    },
    {
      ...shearThinning, id: 'e', length: 54, m: 2,
      speeds: [2, 3, 3.6, 3.8, 4, 4.5, 5.5, 7, 7.8, 8, 8.2, 9.5, 11, 12]
    },
    {
      ...shearThinning, id: 'f', m: 6,
      speeds: [3, 4.5, 5.5, 6, 6.2, 6.4, 7, 8.5, 10.5]
    },
    {
      ...shearThinning, id: 'g', m: 1,
      speeds: [2, 2.5, 2.8, 3, 3.2, 3.4, 3.5, 4, 4.5, 5.5, 7, 8.5, 10, 11.5, 12]
    },
    {
      ...shearThinning, id: 'h', m: 8,
      speeds: [3, 4.5, 5.5, 6.5, 7, 7.2, 7.5, 8, 9.5, 11]
    },
    {
      ...shearThinning, id: 'i', m: 10,
      speeds: [4, 5.5, 6.5, 7.5, 8, 8.3, 9.5, 11.5]
    }
  ].map(example => ({...example, name:researchCaseLabel(example)}));
})();
