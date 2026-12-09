/* فحص جهازك — طبقة الكشف الحقيقية اللي المتصفح يقدر يعملها. بتتضاف فوق الموسوعة. */
(function () {
  var SEV = {
    bad:  {c:'#F87171'},
    warn: {c:'#FB923C'},
    info: {c:'#60A5FA'},
    ok:   {c:'#34D399'}
  };

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }

  function openKb(id){
    var q = document.getElementById('q');
    if (q){ q.value = ''; q.dispatchEvent(new Event('input', {bubbles:true})); }
    var card = document.querySelector('#list [data-id="' + id + '"]');
    if (card) card.click();
  }

  function battery(){
    return new Promise(function (res) {
      if (!navigator.getBattery) return res(null);
      var done = false;
      var to = setTimeout(function(){ if (!done){ done = true; res(null); } }, 1500);
      navigator.getBattery().then(function (b) {
        if (done) return; done = true; clearTimeout(to);
        res({level: Math.round(b.level * 100), charging: !!b.charging});
      }).catch(function(){ if (!done){ done = true; clearTimeout(to); res(null); } });
    });
  }

  function fps(){
    return new Promise(function (res) {
      var frames = 0, start = performance.now(), stop = false;
      var to = setTimeout(function(){ stop = true; res(null); }, 1800);
      function loop(t) {
        if (stop) return;
        frames++;
        if (t - start < 700) requestAnimationFrame(loop);
        else { clearTimeout(to); res(Math.round(frames * 1000 / (t - start))); }
      }
      requestAnimationFrame(loop);
    });
  }

  function storage() {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
    return navigator.storage.estimate().then(function (e) {
      if (!e || !e.quota) return null;
      return {usage: e.usage || 0, quota: e.quota, pct: Math.round((e.usage || 0) * 100 / e.quota)};
    }).catch(function(){ return null; });
  }

  function gb(n){ return (n / 1073741824).toFixed(1); }

  function collect() {
    return Promise.all([battery(), fps(), storage()]).then(function (r) {
      var bat = r[0], f = r[1], st = r[2];
      var out = [];
      var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

      if (!bat) {
        out.push({sev:'info', title:'المتصفح ده مش بيسمح بقراءة البطارية',
          ev:'مفيش قراءة لنسبة الشحن. بعض المتصفحات بتقفل الخاصية دي.',
          steps:['افتح الصفحة في Chrome على الأندرويد.','لو لسه مقفولة، ده قيد من المتصفح نفسه مش من الصفحة.'],
          kb:'bat-001'});
      } else {
        if (bat.level <= 20 && !bat.charging) {
          out.push({sev:'warn', title:'البطارية ' + bat.level + '% ومش على الشاحن',
            ev:'قراءة حقيقية من المتصفح دلوقتي: ' + bat.level + '% · مش بتشحن.',
            steps:['اشحن دلوقتي.','فعّل توفير الطاقة من إعدادات البطارية لحد ما توصل شاحن.','اقفل التطبيقات اللي في الخلفية.'],
            kb:'bat-001'});
        }
        if (bat.charging && bat.level >= 100) {
          out.push({sev:'info', title:'البطارية 100% ولسه على الشاحن',
            ev:'قراءة المتصفح: ' + bat.level + '% · بتشحن.',
            steps:['افصل الشاحن عند 85-90%.','فعّل «حماية الشحن» (85%) من إعدادات البطارية لو موجودة.'],
            kb:'chg-001'});
        }
        if (bat.level > 20 && bat.level < 85) {
          out.push({sev:'ok', title:'البطارية في نطاق كويس',
            ev:'قراءة المتصفح: ' + bat.level + '% · ' + (bat.charging ? 'بتشحن' : 'مش بتشحن') + '.',
            steps:[], kb:null});
        }
      }

      if (!navigator.onLine) {
        out.push({sev:'warn', title:'الجهاز مش متصل بالإنترنت دلوقتي',
          ev:'المتصفح بيقول offline.',
          steps:['اتأكد من الواي فاي أو بيانات الموبايل.','جرّب تفعيل/إلغاء وضع الطيران.'],
          kb:'net-001'});
      } else if (conn) {
        var et = conn.effectiveType || '';
        if (et === 'slow-2g' || et === '2g' || et === '3g' || (conn.downlink && conn.downlink < 1)) {
          out.push({sev:'warn', title:'شبكتك ضعيفة دلوقتي',
            ev:'نوع الشبكة الفعّال: ' + (et || 'غير معروف') + (conn.downlink ? ' · حوالي ' + conn.downlink + ' ميجا' : '') + (conn.rtt ? ' · تأخير ' + conn.rtt + 'ms' : '') + '.',
            steps:['قرّب من الراوتر أو غيّر مكانك.','لو الإشارة ضعيفة دايمًا، فعّل وضع الطيران في الأماكن الميتة عشان الموبايل ما يسحبش بطارية في البحث عن شبكة.'],
            kb:'net-001'});
        }
        if (conn.saveData) {
          out.push({sev:'info', title:'وضع توفير البيانات شغال',
            ev:'المتصفح بيقول إن توفير البيانات مفعّل.',
            steps:['ده بيقلل استهلاك النت، بس ممكن يخلي بعض الصفحات أبطأ.'],
            kb:'net-003'});
        }
      }

      if (st && st.pct >= 85) {
        out.push({sev:'warn', title:'مساحة تخزين الصفحة شبه خلصت',
          ev:'المستخدم ' + st.pct + '% من المساحة المتاحة للموقع (' + gb(st.usage) + ' جيجا من ' + gb(st.quota) + ' جيجا). على Chrome المساحة دي بتكبر لما مساحة الجهاز تقل.',
          steps:['امسح بيانات الموقع من إعدادات المتصفح لو مش محتاجها.','راجع مساحة جهازك من الإعدادات ← التخزين.'],
          kb:'sto-001'});
      }

      if (navigator.deviceMemory && navigator.deviceMemory <= 2) {
        out.push({sev:'warn', title:'الذاكرة (RAM) قليلة على الجهاز',
          ev:'المتصفح شايف حوالي ' + navigator.deviceMemory + ' جيجا رام متاحة.',
          steps:['اقفل التطبيقات اللي مش بتستخدمها.','اعمل ريستارت للجهاز من وقت للتاني.','شيل الودجات التقيلة من الشاشة الرئيسية.'],
          kb:'perf-001'});
      }

      if (f != null && f < 30) {
        out.push({sev:'warn', title:'الجهاز بيتهنج في المتصفح',
          ev:'قست رسم الصفحة: حوالي ' + f + ' إطار في الثانية (المعتاد 60).',
          steps:['اقفل التطبيقات التانية.','اقفل تبويبات المتصفح الزيادة.','لو بيسخن، سيبه يبرد قبل ما تكمل.'],
          kb:'perf-002'});
      } else if (f != null) {
        out.push({sev:'ok', title:'أداء المتصفح طبيعي',
          ev:'رسم الصفحة حوالي ' + f + ' إطار في الثانية.', steps:[], kb:null});
      }

      if (window.Notification && Notification.permission === 'denied') {
        out.push({sev:'info', title:'إشعارات الموقع مقفولة',
          ev:'المتصفح رافض إشعارات الموقع ده.',
          steps:['افتح إعدادات الموقع في المتصفح واسمح بالإشعارات لو عايز تنبيهات.'],
          kb:'sys-002'});
      }

      return out;
    });
  }

  var LIMITS = [
    'حرارة البطارية الحقيقية، صحة البطارية، عدد دورات الشحن، وقت الشاشة، واستهلاك كل تطبيق: المتصفح مقفول عليهم بالكامل.',
    'قراءة سجل الأعطال لكل التطبيقات أو إيقاف تطبيق تاني: محتاج صلاحيات نظام.',
    'تعديل إعدادات الجهاز (السطوع، وقت الشاشة، توفير الطاقة): المتصفح مش بيقدر يغيّرها.',
    'لو عايز القراءات دي فعلًا، نسخة الأندرويد من التطبيق بتقراها من النظام بعد إذنك.'
  ];

  function render(list) {
    var box = document.getElementById('scanBox');
    if (!box) return;
    var bad = list.filter(function (x) { return x.sev === 'warn'; }).length;
    var html = '<div class="jk-card">' +
      '<div class="jk-row between"><h2 style="font-size:1.05rem">افحص جهازك دلوقتي</h2>' +
      '<span class="scan-badge">' + (bad ? bad + ' حاجة' : 'مفيش مشاكل') + '</span></div>' +
      '<div class="muted" style="font-size:.82rem;margin:.35rem 0 .6rem">الفحص ده بيقرا اللي المتصفح مسموح له يقراه فعلًا من جهازك دلوقتي. كل حاجة تحت علامة <b style="color:#FBBF24">متكشف</b> قراءة حقيقية، والباقي من الموسوعة الموثقة تحت.</div>';

    if (!list.length) {
      html += '<div class="muted">مفيش قراءات متاحة من المتصفح ده.</div>';
    } else {
      html += list.map(function (x) {
        var s = SEV[x.sev] || SEV.info;
        return '<div class="scan-item" style="border-color:' + s.c + '55">' +
          '<div class="jk-row" style="gap:.4rem;align-items:center;flex-wrap:wrap">' +
          (x.sev === 'ok' ? '<span class="scan-badge ok">تمام</span>' : '<span class="scan-badge">متكشف</span>') +
          '<b style="font-size:.95rem">' + esc(x.title) + '</b></div>' +
          '<div class="muted" style="font-size:.8rem;margin:.35rem 0">' + esc(x.ev) + '</div>' +
          (x.steps && x.steps.length ? '<ol class="scan-steps">' + x.steps.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>' : '') +
          (x.kb ? '<button class="jk-btn ghost scan-open" data-kb="' + esc(x.kb) + '" style="padding:.35rem .8rem;font-size:.8rem;margin-top:.4rem">افتح الحل في الموسوعة</button>' : '') +
          '</div>';
      }).join('');
    }

    html += '<details style="margin-top:.6rem"><summary style="cursor:pointer;font-size:.85rem;color:var(--muted)">إيه اللي المتصفح مش قادر يشوفه؟</summary>' +
      '<ul style="padding-inline-start:1.1rem;margin-top:.4rem;font-size:.82rem;color:var(--muted)">' +
      LIMITS.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details>' +
      '<div class="jk-row" style="margin-top:.6rem;gap:.5rem">' +
      '<button class="jk-btn" id="scanAgain" style="flex:1">افحص تاني</button>' +
      '<button class="jk-btn ghost" id="scanShare" style="flex:0 0 auto">شارك</button></div>' +
      '</div>';
    box.innerHTML = html;

    var again = document.getElementById('scanAgain');
    if (again) again.addEventListener('click', function () { run(); });
    var share = document.getElementById('scanShare');
    if (share) share.addEventListener('click', function () {
      var txt = 'فحص جهازي — موسوعة حلول الموبايل\n\n' + list.map(function (x) { return '• ' + x.title + '\n' + x.ev; }).join('\n\n');
      if (navigator.share) navigator.share({title:'فحص جهازي', text: txt}).catch(function(){});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function(){ if (window.JK) JK.toast('اتنسخ التقرير'); });
    });
    box.querySelectorAll('[data-kb]').forEach(function (b) {
      b.addEventListener('click', function () { openKb(b.getAttribute('data-kb')); });
    });
  }

  function run() {
    var box = document.getElementById('scanBox');
    if (box) box.innerHTML = '<div class="jk-card"><div class="muted">بفحص جهازك…</div></div>';
    collect().then(render).catch(function () {
      if (box) box.innerHTML = '<div class="jk-card"><div class="muted">الفحص ما كملش. جرّب تاني.</div></div>';
    });
  }

  function boot() {
    var home = document.getElementById('home');
    if (!home) return;
    var style = document.createElement('style');
    style.textContent =
      '.scan-item{background:var(--surface2);border:1px solid;border-radius:14px;padding:.7rem .85rem;margin:.5rem 0}' +
      '.scan-badge{background:#FBBF24;color:#111;border-radius:999px;padding:.05rem .55rem;font-size:.7rem;font-weight:700}' +
      '.scan-badge.ok{background:#34D399}' +
      '.scan-steps{padding-inline-start:1.1rem;margin:.2rem 0 0;font-size:.84rem;line-height:1.7}';
    document.head.appendChild(style);
    var box = document.createElement('div');
    box.id = 'scanBox';
    home.insertBefore(box, home.firstChild);
    run();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
