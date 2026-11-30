/* Shared rendering options only. Data and formatters belong to each report. */
window.BakerzinViz = (() => {
  'use strict';
  const primary = '#5278C4', comparison = '#DCE3EE', secondary = '#45A58D';
  const category = [primary, secondary, '#9277C3', '#DDB35C', '#94A3B8', '#D66B70'];
  const outlets = 'BICP BIPIM BIPR BIPS BILK BISS BIPWB BIKK BIT3 BIMC BIQCS BILW'.split(' ');
  const visited = new WeakSet();
  function categoryColor(name) {
    const key = String(name).trim().toUpperCase();
    const outlet = outlets.indexOf(key === 'BITU' ? 'BIT3' : key);
    let hash = 0;
    for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    return category[(outlet >= 0 ? outlet : hash) % category.length];
  }
  function duration(element) {
    const initial = !visited.has(element);
    visited.add(element);
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : initial ? 360 : 180;
  }
  function apex(element, options) {
    const first = !visited.has(element);
    const speed = duration(element);
    const type = options.chart.type;
    if (!first && speed) element.animate?.([{opacity:.85},{opacity:1}],{duration:speed});
    options.chart.animations = { enabled: first && speed > 0, speed, animateGradually:{enabled:false}, dynamicAnimation:{enabled:true,speed:180} };
    if (type === 'bar') {
      const bar = options.plotOptions?.bar || {};
      options.plotOptions = {...options.plotOptions, bar:{columnWidth:'62%',barHeight:'68%',...bar,borderRadius:4,borderRadiusApplication:'end',borderRadiusWhenStacked:'last'}};
      options.fill = {type:'solid',opacity:1};
      options.stroke = {width:0};
      // Include zero, and retain negative values if the report has any.
      const axis = bar.horizontal ? 'xaxis' : 'yaxis';
      const hasNegative = options.series.some(series => series.data.some(value => value < 0));
      if (!hasNegative) options[axis] = {...options[axis], min:0};
    } else if (type === 'line' || type === 'area') {
      const stroke = options.stroke || {};
      options.stroke = {...stroke,curve:'monotoneCubic',width:2.25,
        dashArray:stroke.dashArray ?? options.series.map((_,index)=>index ? 5 : 0)};
      const selectable = !!options.chart.events?.markerClick;
      const sparse=options.series.some(series=>series.data.filter(value=>value != null).length===1);
      options.markers = {...options.markers,size:selectable || sparse ? 3 : 0,hover:{size:5}};
      options.fill = {...options.fill,gradient:{...options.fill?.gradient,type:'vertical',opacityFrom:.12,opacityTo:0,stops:[0,100]}};
    }
    if (options.dataLabels?.style) {
      const style = options.dataLabels.style;
      if (Array.isArray(style.colors)) style.colors = style.colors.map(color=>color===comparison?'#59677E':color);
    }
    if (speed && first && (type==='line' || type==='area')) {
      const events=options.chart.events || {};
      const mounted=events.mounted;
      options.chart.events={...events,mounted(...args) {
        mounted?.apply(this,args);
        element.querySelector('.apexcharts-area-series,.apexcharts-line-series')?.animate?.(
          [{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:speed,easing:'ease-out'});
      }};
    }
    return options;
  }
  function canvas(element, options) {
    const speed = duration(element.canvas || element);
    options.animation = speed ? {duration:speed,easing:'easeOutCubic'} : false;
    options.plugins ||= {};
    options.plugins.tooltip = {...options.plugins.tooltip,backgroundColor:'#fff',titleColor:'#18181B',bodyColor:'#41414A',borderColor:'#DCE3EE',borderWidth:1,padding:8,cornerRadius:6};
    return options;
  }
  const donutCenter = {
    id:'bakerzinParticipationTotal',
    afterDatasetsDraw(chart) {
      const arc = chart.getDatasetMeta(0).data[0];
      if (!arc || !arc.innerRadius) return;
      const total = chart.data.datasets[0].data.reduce((sum,v,i)=>sum+(chart.getDataVisibility(i)?Number(v):0),0);
      const ctx = chart.ctx, value = total.toLocaleString('id-ID');
      ctx.save();
      ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#18181B';
      let size=Math.min(24,Math.floor(arc.innerRadius*.58));
      ctx.font='600 '+size+'px Inter, sans-serif';
      if (ctx.measureText(value).width > arc.innerRadius*1.6) {
        size=Math.max(8,Math.floor(size*arc.innerRadius*1.6/ctx.measureText(value).width));
        ctx.font='600 '+size+'px Inter, sans-serif';
      }
      ctx.fillText(value,arc.x,arc.y-5);
      if(arc.innerRadius>25){ctx.font='11px Inter, sans-serif';ctx.fillStyle='#71717A';ctx.fillText('Peserta',arc.x,arc.y+12);}
      ctx.restore();
    }
  };
  function donutLabels(chart) {
    const items = Chart.overrides.doughnut.plugins.legend.labels.generateLabels(chart);
    const values = chart.data.datasets[0].data;
    const total = values.reduce((sum,v,i)=>sum+(chart.getDataVisibility(i)?Number(v):0),0);
    return items.map(item=>({...item,text:item.text+' · '+(total&&!item.hidden?(100*values[item.index]/total).toLocaleString('id-ID',{maximumFractionDigits:1}):'0')+'%'}));
  }
  function createCanvas(element, config) {
    const surface=element.canvas || element;
    const first=!visited.has(surface);
    config.options = canvas(element,config.options || {});
    if (!first && config.options.animation) {
      config.options.animation=false;
      surface.animate?.([{opacity:.85},{opacity:1}],{duration:180});
    }
    Chart.defaults.font.family='Inter, system-ui, sans-serif';
    if(config.type==='line' && first && config.options.animation) {
      surface.animate?.([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:360,easing:'ease-out'});
    }
    return new Chart(element,config);
  }
  return {primary,comparison,secondary,category,categoryColor,apex,createCanvas,donutCenter,donutLabels};
})();