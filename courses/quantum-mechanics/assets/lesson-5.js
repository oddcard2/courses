/* Lesson 5: constant-Hamiltonian spin evolution. Reuses Quantum.BlochSphere. */
(function () {
  'use strict';
  function rotate(r,n,a){
 const c=Math.cos(a),s=Math.sin(a),d=r.x*n.x+r.y*n.y+r.z*n.z;
 return {x:r.x*c+(n.y*r.z-n.z*r.y)*s+n.x*d*(1-c),y:r.y*c+(n.z*r.x-n.x*r.z)*s+n.y*d*(1-c),z:r.z*c+(n.x*r.y-n.y*r.x)*s+n.z*d*(1-c)};
}
  function rabi(omega,delta,t){
 const g=Math.hypot(omega,delta);
 const max=g===0?0:(omega/g)**2;
 return {g,max,p:max*Math.sin(g*t/2)**2,peak:omega===0?null:Math.PI/g};
}
  document.addEventListener('DOMContentLoaded', function () {
    const $ = id => document.getElementById(id);
    const value = id => Number($(id).value);
    const put = (id, text) => { $(id).textContent = text; };
    const fmt = x => Course.num(x, 3);
    const deg = Math.PI / 180;
    if (!window.Course || !window.Quantum || !Quantum.BlochSphere) {
      document.querySelectorAll('#labs .lab-body').forEach(body => {
        const message = document.createElement('p');
        message.textContent = 'The course widgets could not load. Reload to try again.';
        body.prepend(message);
      });
      return;
    }
    const sphere = Quantum.BlochSphere($('precession-sphere'), {
      states: [{id:'psi', theta:Math.PI/2, phi:0, label:'ψ', color:'amp', draggable:false}]
    });
    let frame = null, last = null, time = 0;
    function axis() {
      const theta = value('pre-theta') * deg, phi = value('pre-phi') * deg;
      return {x:Math.sin(theta)*Math.cos(phi), y:Math.sin(theta)*Math.sin(phi), z:Math.cos(theta)};
    }
    function initial(n) {
      return $('pre-initial').value === 'axis' ? n : $('pre-initial').value === 'z' ? {x:0,y:0,z:1} : {x:1,y:0,z:0};
    }
    function renderPre(updateAxis) {
      const n = axis(), omega = value('pre-omega');
      if (updateAxis) sphere.setMeasureAxis(n,{plus:'+n',minus:'−n',color:'basis'});
      const r = rotate(initial(n),n,omega*time);
      sphere.set('psi',r,{silent:true});
      $('pre-time').value = time;
      put('pre-time-out',time.toFixed(2));
      put('pre-vector','('+[r.x,r.y,r.z].map(fmt).join(', ')+')');
      put('pre-projection',fmt(r.x*n.x+r.y*n.y+r.z*n.z));
      put('pre-px',fmt(Math.max(0,Math.min(1,(1+r.x)/2))));
      put('pre-pz',fmt(Math.max(0,Math.min(1,(1+r.z)/2))));
      put('pre-theta-out',value('pre-theta')+'°');
      put('pre-phi-out',value('pre-phi')+'°');
      put('pre-omega-out',value('pre-omega').toFixed(1));
    }
    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null; last = null; $('pre-play').textContent = 'Play';
    }
    function tick(now) {
      if (last !== null) time = Math.min(12,time+Math.min(0.1,(now-last)/1000));
      last = now;
      renderPre(false);
      if (time >= 12) stop(); else frame = requestAnimationFrame(tick);
    }
    $('pre-play').addEventListener('click', () => {
      if (frame !== null) { stop(); return; }
      if (time >= 12) time=0;
      last=null; $('pre-play').textContent='Pause'; frame=requestAnimationFrame(tick);
    });
    $('pre-reset').addEventListener('click', () => { stop(); time=0; renderPre(false); });
    ['pre-theta','pre-phi','pre-omega','pre-initial'].forEach(id => {
      $(id).addEventListener('input', () => { stop(); time=0; renderPre(true); });
    });
    $('pre-time').addEventListener('input', () => { stop(); time=value('pre-time'); renderPre(false); });
    document.addEventListener('visibilitychange', () => { if(document.hidden) stop(); });
    renderPre(true);

    const px = t => 45+299*t/12, py = p => 188-170*p;
    function renderRabi() {
      const o=value('rabi-omega'), d=value('rabi-delta'), t=value('rabi-time');
      const v=rabi(o,d,t), points=[];
      for(let i=0;i<=480;i++) {
        const x=12*i/480;
        points.push(px(x).toFixed(2)+','+py(rabi(o,d,x).p).toFixed(2));
      }
      $('rabi-curve').setAttribute('points',points.join(' '));
      ['y1','y2'].forEach(a => $('rabi-max-line').setAttribute(a,py(v.max)));
      ['x1','x2'].forEach(a => $('rabi-cursor').setAttribute(a,px(t)));
      $('rabi-dot').setAttribute('cx',px(t)); $('rabi-dot').setAttribute('cy',py(v.p));
      put('rabi-omega-out',o.toFixed(1)); put('rabi-delta-out',d.toFixed(1)); put('rabi-time-out',t.toFixed(2));
      put('rabi-prob',fmt(v.p)); put('rabi-max',fmt(v.max)); put('rabi-freq',fmt(v.g));
      put('rabi-peak',v.peak===null?'No transfer':fmt(v.peak)+(v.peak>12?' (outside plot)':''));
      $('rabi-first').disabled=v.peak===null||v.peak>12;
      $('rabi-plot').setAttribute('aria-label','Rabi probability versus time. Maximum '+fmt(v.max)+'. At '+t.toFixed(2)+' seconds: '+fmt(v.p)+'.');
    }
    ['rabi-omega','rabi-delta','rabi-time'].forEach(id => $(id).addEventListener('input',renderRabi));
    $('rabi-resonance').addEventListener('click', () => { $('rabi-delta').value=0; renderRabi(); });
    $('rabi-first').addEventListener('click', () => {
      const peak=rabi(value('rabi-omega'),value('rabi-delta'),0).peak;
      if(peak!==null&&peak<=12){ $('rabi-time').value=peak; renderRabi(); }
    });
    renderRabi();
  });
})();
