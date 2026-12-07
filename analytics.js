'use strict';
(() => {
  const files = {population: 'population.json', traffic: 'heat-traffic.json'};
  const periodKeys = ['am', 'pm', 'offpeak'];
  const periodLabels = {am:'早峰', pm:'晚峰', offpeak:'日間離峰'};
  const fallbackPeriods = ['07:00–09:00', '17:00–19:00', '09:00–17:00'];
  const brackets = {
    people:[100, 250, 500, 1000, 2000],
    density:[25, 50, 100, 200, 400],
    traffic:[400, 800, 1200, 1800]
  };
  const populationColors = ['#d9e9ef','#b2d2e0','#83aecb','#5e83af','#405c91','#263765'];
  const trafficColors = ['#ffe2a4','#f5bb5f','#ef934b','#d45733','#9c2937'];
  const stepHeights = [18, 32, 52, 78, 110, 145];
  const noColor = '#adb3b8';
  const stored = {population:null, traffic:null};
  const phase = {population:'idle',traffic:'idle'};
  const requested = {population:false,traffic:false};
  const pending = {};
  const settings = {populationMetric:'people',populationMode:'plane',trafficPeriod:'am'};
  let ui, onChange;
  const fmt = new Intl.NumberFormat('zh-TW', {maximumFractionDigits:1});
  const bLabel = (limits, i) => i === 0 ? '< '+fmt.format(limits[0])
    : i === limits.length ? fmt.format(limits[i-1])+' 以上'
    : fmt.format(limits[i-1])+'–<'+fmt.format(limits[i]);
  const band = (limits,value) => {
    const i=limits.findIndex(limit=>value<limit);return i===-1?limits.length:i;
  };
  const observed = v => (typeof v==='number' && Number.isFinite(v) && v>=0) ? v : null;
  const unitFor = metric => metric === 'density' ? '人／公頃' : '人';
  const get = () => ({
    ...settings, showPopulation:requested.population && Boolean(stored.population),
    showTraffic:requested.traffic && Boolean(stored.traffic),
    population:stored.population,traffic:stored.traffic,phase:{...phase}
  });
  const periodText = i => stored.traffic?.vehicle?.periods?.[i] || fallbackPeriods[i];

  function stylePopulation(row, metric=settings.populationMetric, mode=settings.populationMode) {
    if (!(metric in brackets) || metric === 'traffic') metric=settings.populationMetric;
    const value=observed(row?.[metric==='density'?2:1]), unit=unitFor(metric);
    if (value === null) {
      return {color:noColor,index:-1,classIndex:-1,value:null,height:0,label:'未公布',unit,missing:true};
    }
    const limits=brackets[metric],i=band(limits,value);
    return {color:populationColors[i],index:i,classIndex:i,value,height:mode==='steps'?stepHeights[i]:0,
      label:bLabel(limits,i),valueLabel:fmt.format(value)+' '+unit,unit,missing:false};
  }

  function styleTraffic(section, period=settings.trafficPeriod) {
    const i = periodKeys.indexOf(period), j=i<0?periodKeys.indexOf(settings.trafficPeriod):i;
    const eastNorth=observed(section?.flowEorN?.[j]), westSouth=observed(section?.flowWorS?.[j]);
    const unit='輛次／小時';
    const common={height:0,unit,observedEorN:eastNorth,observedWorS:westSouth,period:periodKeys[j]};
    if (eastNorth===null || westSouth===null) {
      const single=eastNorth!==null||westSouth!==null;
      return {...common,color:noColor,index:-1,classIndex:-1,value:null,
        label:single?'僅有單向資料':'此時段無資料',missing:true,status:single?'singleDirection':'noData'};
    }
    const value=eastNorth+westSouth, k=band(brackets.traffic,value);
    return {...common,color:trafficColors[k],index:k,classIndex:k,value,label:bLabel(brackets.traffic,k),
      valueLabel:fmt.format(value)+' '+unit,missing:false,status:'twoDirections'};
  }
  function announce() {
    paint();
    if (typeof onChange==='function') onChange(get());
  }
  function load(key) {
    if (!Object.hasOwn(files,key)) return Promise.reject(new TypeError('Unknown analysis dataset'));
    if (stored[key]) return Promise.resolve(stored[key]);
    if (pending[key]) return pending[key];
    if (phase[key]==='unavailable') return Promise.resolve(null);
    phase[key]='loading';
    pending[key]=Promise.resolve()
      .then(() => fetch(files[key],{credentials:'same-origin'}))
      .then(async r => {
        if(r.status===404||r.status===410){phase[key]='unavailable';requested[key]=false;return null;}
        if(!r.ok)throw new Error('Dataset '+r.status);
        const d=await r.json();
        const rows=key==='population'?d?.rows:d?.vehicle?.sections;
        if (!Array.isArray(rows)) throw new Error('Unrecognized dataset format');
        if (!rows.length) {phase[key]='unavailable';requested[key]=false;return null;}
        stored[key]=d;phase[key]='ready';
        return d;
      })
      .catch(err => {
        phase[key]='error';requested[key]=false;
        console.warn('Could not load '+files[key],err);
        return null;
      })
      .finally(() => {delete pending[key];announce();});
    announce();
    return pending[key];
  }
  function set(patch={}) {
    const prev=get(), wait=[];
    if (patch.populationMetric==='people'||patch.populationMetric==='density') settings.populationMetric=patch.populationMetric;
    if (patch.populationMode==='plane'||patch.populationMode==='steps') settings.populationMode=patch.populationMode;
    if (periodKeys.includes(patch.trafficPeriod)) settings.trafficPeriod=patch.trafficPeriod;
    for(const [p,key] of [['showPopulation','population'],['showTraffic','traffic']]) {
      if(typeof patch[p]!=='boolean') continue;
      requested[key]=phase[key]==='unavailable'?false:patch[p];
      if(requested[key]&&!stored[key]&&!pending[key]) wait.push(key);
    }
    if (wait.length) {for(const key of wait) load(key);}
    else if (Object.entries(get()).some(([k,v])=>k!=='phase'&&prev[k]!==v)) announce();
    else paint();
    return get();
  }

  function make(tag, cls, content) {
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(content!==undefined)e.textContent=content;
    return e;
  }
  function link(text,uri) {
    if(typeof uri!=='string') return null;
    try{
      const u=new URL(uri);
      if(u.protocol!=='https:'&&u.protocol!=='http:')return null;
      const a=make('a','kh-analytic-source',text);
      a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;
    }catch{return null;}
  }
  function check(parent,text,handler) {
    const label=make('label','kh-analytic-check');
    const input=make('input');
    input.type='checkbox';
    input.addEventListener('change',() => handler(input.checked));
    label.append(input,make('span','',text));parent.append(label);return input;
  }
  function select(parent, title, values, handler) {
    const label=make('label','kh-analytic-select');
    const select=make('select');
    select.setAttribute('aria-label',title);
    for(const [value,text] of values) {
      const option=make('option','',text);option.value=value;select.append(option);
    }
    select.addEventListener('change',() => handler(select.value));
    label.append(select);parent.append(label);return select;
  }
  function status(parent){
    const line=make('div','kh-analytic-status');
    const text=make('span');
    text.setAttribute('role','status');
    const retry=make('button','kh-analytic-retry','重試');retry.type='button';retry.hidden=true;
    line.append(text,retry);parent.append(line);
    return {line,text,retry};
  }
  function setStatus(s,text,retry) {
    s.text.textContent=text;s.line.hidden=!text;s.retry.hidden=!retry;
  }
  function makeLegend(root, title, limits, colors) {
    const section=make('section','kh-analytic-legend-group');
    section.append(make('h3','kh-analytic-legend-heading',title));
    const sw=make('div','kh-analytic-swatches');
    colors.forEach((c,i) => {
      const item=make('span','kh-analytic-swatch');
      const dot=make('i');
      dot.style.backgroundColor=c;dot.setAttribute('aria-hidden','true');
      item.append(dot, make('span','',bLabel(limits,i)));sw.append(item);
    });
    section.append(sw);root.append(section);return section;
  }
  function paintLegend(state) {
    const root=ui?.legend;
    if(!root) return;
    root.replaceChildren();
    if (state.showPopulation) {
      const m=state.populationMetric, data=state.population, meta=data.meta||{};
      const date=meta.isoDate||meta.year||'';
      const title=(m==='density'?'戶籍人口密度（人／公頃）':'戶籍人口數（人）')+(date?' · '+date:'');
      const group=makeLegend(root,title,brackets[m],populationColors);
      let foot='最小統計區';
      if (state.populationMode==='steps') foot+='；高度表示級距';
      group.append(make('p','kh-analytic-detail',foot));
      const a=link('戶籍人口資料',meta.sourceUrl);
      if(a)group.append(a);
    }
    if (state.showTraffic) {
      const p=state.trafficPeriod, i=periodKeys.indexOf(p), veh=state.traffic.vehicle;
      const date=veh.month?.replace('-','.')||'';
      const group=makeLegend(root,'汽車流量（輛次／小時） · '+periodLabels[p]+' '+periodText(i),
        brackets.traffic,trafficColors);
      const counts=veh.sections.reduce((acc, sec) => {
        const {status}=styleTraffic(sec,p);
        acc[status]=(acc[status]||0)+1; return acc;
      },{});
      group.append(make('p','kh-analytic-detail',(date?date+' ':'')+'平日；'+(counts.twoDirections||0)+' 段雙向合計，不含機車'));
      const missing=[];
      if(counts.singleDirection)missing.push(counts.singleDirection+' 段僅測單向');
      if(counts.noData)missing.push(counts.noData+' 段此時段無量測');
      if(missing.length) {
        const m=make('p','kh-analytic-detail kh-analytic-missing',missing.join('、')+'，不列入級距');
        group.append(m);
      }
      const a=link('高雄市交通局原表',veh.source);
      if(a)group.append(a);
    }
    root.hidden=root.childElementCount===0;
  }
  function paint() {
    if(!ui||!ui.form) return;
    const s=get();
    ui.popGroup.hidden=!s.population;ui.pop.checked=s.showPopulation;ui.pop.disabled=!s.population;
    ui.car.checked=s.showTraffic||(requested.traffic&&phase.traffic==='loading');
    ui.car.disabled=phase.traffic==='unavailable';
    ui.metric.value=s.populationMetric;ui.mode.value=s.populationMode;ui.period.value=s.trafficPeriod;
    ui.popOptions.hidden=!s.showPopulation;
    ui.trafficOptions.hidden=!ui.car.checked;
    ui.period.disabled=phase.traffic==='loading';
    for(let i=0;i<periodKeys.length;i++){
      const o=ui.period.options[i];
      const t='平日'+periodLabels[periodKeys[i]]+' '+periodText(i);
      if(o.textContent!==t)o.textContent=t;
    }
    const popText=phase.population==='loading'?'讀取最小統計區人口…'
      :phase.population==='unavailable'?'小區人口資料未上架'
      :phase.population==='error'?'人口資料讀取失敗':'';
    const carText=phase.traffic==='loading'?'讀取汽車流量…'
      :phase.traffic==='unavailable'?'汽車流量未上架'
      :phase.traffic==='error'?'汽車流量讀取失敗':'';
    setStatus(ui.popStatus,popText,phase.population==='error');
    setStatus(ui.carStatus,carText,phase.traffic==='error');
    paintLegend(s);
  }

  function mount({onChange:callback}={}) {
    if(typeof callback==='function')onChange=callback;
    const panel=document.getElementById('analysis-panel');
    const form=document.getElementById('analysis-content');
    const legend=document.getElementById('measure-legend');
    if(!form||!panel) return get();
    if(ui?.form===form) {ui.legend=legend;paint();return get();}
    if(ui?.panel)ui.panel.removeEventListener('toggle',ui.toggle);
    ui={panel,form,legend};
    const wrap=make('div','kh-analytic-wrap');
    const popGroup=make('div','kh-analytic-control'), trafficGroup=make('div','kh-analytic-control');
    ui.popGroup=popGroup;popGroup.hidden=true;
    ui.pop=check(popGroup,'戶籍人口', value=>set({showPopulation:value}));
    ui.popOptions=make('div','kh-analytic-fields');
    ui.metric=select(ui.popOptions,'人口指標',[['people','人數'],['density','每公頃']],value=>set({populationMetric:value}));
    ui.mode=select(ui.popOptions,'人口表現',[['plane','色塊'],['steps','台階']],value=>set({populationMode:value}));
    popGroup.append(ui.popOptions);
    ui.popStatus=status(popGroup);
    ui.popStatus.retry.addEventListener('click',()=>load('population'));
    ui.car=check(trafficGroup,'汽車流量',value=>set({showTraffic:value}));
    ui.trafficOptions=make('div','kh-analytic-fields kh-analytic-period');
    ui.period=select(ui.trafficOptions,'車流時段',periodKeys.map((key,i)=>[key,'平日'+periodLabels[key]+' '+periodText(i)]),
      value=>set({trafficPeriod:value}));
    trafficGroup.append(ui.trafficOptions);
    ui.carStatus=status(trafficGroup);
    ui.carStatus.retry.addEventListener('click',()=>set({showTraffic:true}));
    wrap.append(popGroup,trafficGroup);
    form.replaceChildren(wrap);
    ui.toggle=()=>{if(panel.open&&phase.population==='idle') load('population');};
    panel.addEventListener('toggle',ui.toggle);
    if(!document.getElementById('kh-analytics-inner-style')){
      const style=make('style');style.id='kh-analytics-inner-style';
      style.textContent=
        '.kh-analytic-wrap{padding:0 9px 7px;min-width:0}'+
        '.kh-analytic-control:not([hidden])+.kh-analytic-control{border-top:1px solid var(--edge,#53626c)}'+
        '.kh-analytic-check{display:flex;align-items:center;gap:8px;cursor:pointer;font-size:.86rem;min-height:42px;}'+
        '.kh-analytic-check input{width:16px;height:16px;margin:0;flex:0 0 auto}'+
        '.kh-analytic-check input:disabled+span{opacity:.58}'+
        '.kh-analytic-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0 0 7px}'+
        '.kh-analytic-period{grid-template-columns:minmax(0,1fr)}'+
        '.kh-analytic-select{min-width:0;display:block}'+
        '.kh-analytic-select select{width:100%;font:inherit;font-size:.76rem;min-height:39px;border:1px solid var(--edge,#53626c);border-radius:4px;background:#263039;color:var(--text,#f1eee8);padding:0 .28rem}'+
        '.kh-analytic-select select:focus-visible,.kh-analytic-check input:focus-visible{outline:2px solid var(--accent,#eda970);outline-offset:2px}'+
        '.kh-analytic-status{display:flex;align-items:center;gap:3px;font-size:.72rem;color:#d6c6b4;margin:0 0 6px;overflow-wrap:anywhere}'+
        '.kh-analytic-retry{min-height:30px;min-width:0;font-size:.73rem;text-decoration:underline;padding:.25rem;color:inherit}'+
        '.kh-analytic-legend-group{padding:5px 2px;min-width:0}'+
        '.kh-analytic-legend-group+.kh-analytic-legend-group{border-top:1px solid var(--edge,#53626c)}'+
        '.kh-analytic-legend-heading{font:inherit;font-size:.78rem;font-weight:650;margin:0 0 5px}'+
        '.kh-analytic-swatches{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 7px;align-items:start}'+
        '.kh-analytic-swatch{display:flex;align-items:baseline;gap:4px;min-width:0;font-size:.71rem;font-variant-numeric:tabular-nums}'+
        '.kh-analytic-swatch i{display:inline-block;width:9px;height:8px;border-radius:1px;flex:none;outline:1px solid #ffffff26}'+
        '.kh-analytic-swatch span{overflow-wrap:anywhere}'+
        '.kh-analytic-detail{margin:5px 0 1px;color:#dad6d0;font-size:.69rem;line-height:1.25}'+
        '.kh-analytic-source{color:inherit;font-size:.69rem;text-decoration:underline;text-underline-offset:2px}';
      document.head.append(style);
    }
    paint();
    ui.toggle();
    return get();
  }
  window.KHAnalytics={mount,get,set,load,stylePopulation,styleTraffic};
})();
