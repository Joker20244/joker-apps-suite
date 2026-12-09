/* خبير موبايلك — طبقة المساعد الذكي: موديل مجاني من غير مفتاح، وبديل على الجهاز لو النت قطع. */
(function () {
  var POLL = 'https://text.pollinations.ai/openai';
  var GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
  var KEY_STORE = 'expert:geminiKey';
  var OFFLINE_STORE = 'expert:offlineOnly';

  var chatEl, inputEl, statusEl, devEl;
  var history = [];
  var busy = false;
  var device = {};

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }

  function addMsg(text, who, src) {
    var d = document.createElement('div');
    d.className = 'msg ' + who;
    d.innerHTML = esc(text).replace(/\n/g, '<br>') + (src ? '<span class="src">' + esc(src) + '</span>' : '');
    chatEl.appendChild(d);
    chatEl.scrollTop = chatEl.scrollHeight;
    if (window.JK) JK.wrapLatin(d);
    return d;
  }

  function setStatus(t) { if (statusEl) statusEl.textContent = t; }

  function readDevice() {
    var d = {};
    var ua = navigator.userAgent;
    var m = ua.match(/Android ([\d.]+)/);
    if (m) d.os = 'أندرويد ' + m[1];
    d.browser = (ua.match(/Chrome\/(\d+)/) || [])[1] ? 'Chrome ' + (ua.match(/Chrome\/(\d+)/) || [])[1] : 'متصفح غير معروف';
    if (navigator.hardwareConcurrency) d.cores = navigator.hardwareConcurrency;
    if (navigator.deviceMemory) d.ram = navigator.deviceMemory + ' جيجا (تقريبي)';
    if (navigator.connection && navigator.connection.effectiveType) d.net = navigator.connection.effectiveType;
    d.screen = screen.width + '×' + screen.height;
    try {
      var raw = localStorage.getItem('jk:expert:device');
      if (raw) {
        var arr = JSON.parse(raw);
        if (arr && arr[0]) {
          if (arr[0].model) d.model = arr[0].model;
          if (arr[0].os) d.os = 'أندرويد ' + arr[0].os + ' (مكتوب بإيده)';
        }
      }
    } catch (e) {}
    return new Promise(function (res) {
      if (!navigator.getBattery) return res(d);
      navigator.getBattery().then(function (b) {
        d.level = Math.round(b.level * 100);
        d.charging = b.charging;
        res(d);
      }).catch(function () { res(d); });
    });
  }

  function systemPrompt() {
    var parts = [];
    parts.push('أنت «خبير موبايلك» جوه مجموعة تطبيقات جوكر. المستخدم اسمه جوكر، مصري، بيكلمك بالعامية المصرية.');
    parts.push('رد دايمًا بالعامية المصرية البسيطة، مختصر ومرتب، ولو الموضوع فيه خطوات نظّمها برقم.');
    parts.push('أنت خبير موبايلات وأندرويد: تشخيص مشاكل، حلول عملية، نصايح بطارية وسخونة وأداء وتخزين.');
    parts.push('لو السؤال مش عن موبايل، جاوب عادي زي أي مساعد ذكي مفيد.');
    var dev = [];
    if (device.model) dev.push('الموديل: ' + device.model);
    if (device.os) dev.push('النظام: ' + device.os);
    if (device.level != null) dev.push('البطارية: ' + device.level + '%' + (device.charging ? ' وبتشحن' : ''));
    if (device.ram) dev.push('الرام: ' + device.ram);
    if (device.cores) dev.push('أنوية المعالج المتاحة للمتصفح: ' + device.cores);
    if (device.net) dev.push('الشبكة: ' + device.net);
    if (dev.length) parts.push('معلومات الجهاز المتاحة للمتصفح دلوقتي: ' + dev.join(' · ') + '.');
    parts.push('مهم: المتصفح مش بيشوف حرارة البطارية ولا صحتها ولا دورات الشحن. لو سألك عنهم قول إن الصفحة مش شايفة القراءة دي، ومتخترعش أرقام.');
    parts.push('متقولش إنك موديل تبع شركة معينة ولا تذكر اسم موديل.');
    return parts.join(' ');
  }

  function offlineOnly() { return localStorage.getItem(OFFLINE_STORE) === 'on'; }
  function geminiKey() { return (localStorage.getItem(KEY_STORE) || '').trim(); }

  function postJson(url, body, headers) {
    return fetch(url, {
      method: 'POST',
      headers: Object.assign({'Content-Type': 'application/json'}, headers || {}),
      body: JSON.stringify(body)
    });
  }

  function callPollinations() {
    var msgs = [{role: 'system', content: systemPrompt()}];
    history.slice(-8).forEach(function (m) { msgs.push({role: m.role, content: m.content}); });
    return postJson(POLL, {model: 'openai', messages: msgs, referrer: 'joker-apps-suite'}).then(function (r) {
      if (r.ok) return r.json().then(function (j) {
        var t = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (!t) throw new Error('empty');
        return {text: t.trim(), src: 'موديل مجاني · Pollinations (من غير حساب ولا مفتاح)'};
      });
      if (r.status === 402 || r.status === 429) {
        return r.text().then(function (txt) {
          var sec = 45;
          var m = /Retry after (\d+)\s*s/i.exec(txt || '');
          if (m) sec = parseInt(m[1], 10);
          var h = r.headers.get('Retry-After');
          if (h && /^\d+$/.test(h.trim())) sec = parseInt(h.trim(), 10);
          throw {rate: sec};
        });
      }
      throw new Error('http ' + r.status);
    });
  }

  function callGemini() {
    var key = geminiKey();
    if (!key) return Promise.reject(new Error('no key'));
    var contents = history.slice(-8).map(function (m) {
      return {role: m.role === 'assistant' ? 'model' : 'user', parts: [{text: m.content}]};
    });
    return postJson(GEMINI + '?key=' + encodeURIComponent(key), {
      system_instruction: {parts: [{text: systemPrompt()}]},
      contents: contents,
      generationConfig: {temperature: 0.7, maxOutputTokens: 1200}
    }).then(function (r) {
      if (!r.ok) throw new Error('gemini http ' + r.status);
      return r.json().then(function (j) {
        var c = j && j.candidates && j.candidates[0];
        var t = c && c.content && c.content.parts && c.content.parts.map(function (p) { return p.text || ''; }).join('');
        if (!t) throw new Error('empty');
        return {text: t.trim(), src: 'موديل Gemini المجاني (بمفتاحك المحفوظ على جهازك)'};
      });
    });
  }

  function offlineAnswer(q) {
    var KB = window.KB_SRC || {};
    var intents = KB.intents || [];
    var best = null, bestScore = 0;
    intents.forEach(function (it) {
      var sc = 0;
      (it.keywords_ar || []).forEach(function (k) { if (q.indexOf(k) > -1) sc += k.length > 3 ? 2 : 1; });
      if (sc > bestScore) { bestScore = sc; best = it; }
    });
    if (!best) {
      return {text: 'مش قادر أوصل للموديل المجاني دلوقتي، ومفيش في قاعدة الحلول حاجة مطابقة لكلامك. جرّب تاني لما النت يرجع، أو افتح «موسوعة حلول الموبايل» وابحث بكلمة زي: بطارية، سخونة، نت، شاشة، تخزين.', src: 'قاعدة الحلول على جهازك'};
    }
    var t = (best.reply_template_ar || '').replace(/\{(\w+)\}/g, function (m, k) {
      if (device[k] !== undefined) return String(device[k]);
      if (k === 'battery_level' && device.level != null) return 'البطارية ' + device.level + '%';
      return 'غير متاحة من المتصفح';
    });
    if (best.caveat_ar) t += '\n\n⚠ ' + best.caveat_ar;
    return {text: t, src: 'قاعدة الحلول على جهازك (من غير نت)'};
  }

  function handle(q) {
    var text = (q || '').trim();
    if (!text || busy) return;
    inputEl.value = '';
    addMsg(text, 'user');
    history.push({role: 'user', content: text});
    busy = true;

    var think = addMsg('… بفكر', 'bot');
    setStatus(offlineOnly() ? 'وضع بدون إنترنت: هرد من قاعدة الحلول على جهازك' : 'بيبعت للموديل المجاني…');

    function finish(res) {
      think.remove();
      busy = false;
      history.push({role: 'assistant', content: res.text});
      addMsg(res.text, 'bot', res.src);
      setStatus(res.src);
    }

    if (offlineOnly()) { setTimeout(function () { finish(offlineAnswer(text)); }, 200); return; }

    callGemini().then(finish).catch(function () {
      return callPollinations().then(finish).catch(function (err) {
        if (err && err.rate) {
          var left = err.rate;
          think.remove();
          var cd = addMsg('الخدمة المجانية بتسمح برد واحد كل 45 ثانية. هستنى ' + left + ' ثانية وأبعت تاني لوحدي…', 'bot');
          var timer = setInterval(function () {
            left--;
            if (left > 0) { cd.innerHTML = esc('الخدمة المجانية بتسمح برد واحد كل 45 ثانية. باقي ' + left + ' ثانية…'); return; }
            clearInterval(timer);
            cd.remove();
            busy = false;
            history.pop();
            handle(text);
          }, 1000);
          setStatus('مستني دور الرد المجاني');
          return;
        }
        finish(offlineAnswer(text));
      });
    });
  }

  function buildSettings(anchor) {
    var wrap = document.createElement('details');
    wrap.style.cssText = 'margin-top:.6rem;font-size:.85rem';
    wrap.innerHTML = '<summary style="cursor:pointer;color:var(--muted)">إعدادات المساعد</summary>' +
      '<div style="margin-top:.5rem">' +
      '<label style="display:flex;gap:.5rem;align-items:center;font-size:.85rem"><input type="checkbox" id="offOnly" style="width:auto"> اشتغل من غير إنترنت بس (قاعدة الحلول على جهازك)</label>' +
      '<label style="margin-top:.6rem">مفتاح Gemini مجاني (اختياري، بيتحفظ على جهازك بس)</label>' +
      '<input id="gKey" placeholder="AIza… (اختياري)" autocomplete="off">' +
      '<div class="muted" style="font-size:.75rem;margin-top:.3rem">لو حطيت مفتاح من Google AI Studio، الأسئلة تروح لموديل Gemini المجاني بدل الخدمة التانية. المفتاح مش بيتبعت لأي مكان غير جوجل.</div>' +
      '</div>';
    anchor.appendChild(wrap);
    var off = wrap.querySelector('#offOnly');
    var key = wrap.querySelector('#gKey');
    off.checked = offlineOnly();
    key.value = geminiKey();
    off.addEventListener('change', function () {
      localStorage.setItem(OFFLINE_STORE, off.checked ? 'on' : 'off');
      setStatus(off.checked ? 'وضع بدون إنترنت: الردود من قاعدة الحلول على جهازك' : 'الموديل المجاني شغال');
    });
    key.addEventListener('change', function () {
      localStorage.setItem(KEY_STORE, key.value.trim());
      if (window.JK) JK.toast(key.value.trim() ? 'اتحفظ المفتاح على جهازك' : 'اتمسح المفتاح');
    });
  }

  function boot() {
    chatEl = document.getElementById('chat');
    inputEl = document.getElementById('ask');
    if (!chatEl || !inputEl) return;

    var host = inputEl.closest('.jk-card') || chatEl.parentNode;
    statusEl = document.createElement('div');
    statusEl.className = 'muted';
    statusEl.style.cssText = 'font-size:.78rem;margin-top:.5rem';
    statusEl.setAttribute('aria-live', 'polite');
    var bar = document.getElementById('send');
    if (bar && bar.parentNode) bar.parentNode.parentNode.insertBefore(statusEl, bar.parentNode.nextSibling);
    else host.appendChild(statusEl);
    buildSettings(statusEl);

    readDevice().then(function (d) { device = d; });

    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#send');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      handle(inputEl.value);
    }, true);

    document.addEventListener('keydown', function (e) {
      if (e.target && e.target.id === 'ask' && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        handle(inputEl.value);
      }
    }, true);

    Array.prototype.slice.call(chatEl.querySelectorAll('.msg.bot')).forEach(function (m) {
      if ((m.textContent || '').indexOf('أنا مساعدك على الجهاز') > -1) m.remove();
    });
    addMsg('أنا خبير موبايلك 👑 اسألني أي حاجة: مشكلة في جهازك، بطارية، سخونة، نت، تطبيقات، أو أي سؤال عام. '
      + 'لما النت متاح بجاوبك من موديل مجاني من غير أي حساب أو مفتاح، ولو النت قطع برد من قاعدة الحلول اللي جوه الصفحة.',
      'bot', 'موديل مجاني · Pollinations');
    setStatus(offlineOnly() ? 'وضع بدون إنترنت' : 'جاهز · موديل مجاني من غير مفتاح');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
