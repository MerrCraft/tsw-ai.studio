(function () {
  'use strict';
  if (window.__TSWPrivacyCloakInstalled) return;
  window.__TSWPrivacyCloakInstalled = true;

  var style = document.createElement('style');
  style.textContent = [
    '#np-privacy-cover{position:fixed;inset:0;z-index:2147483647;display:none;overflow:auto;background:#f4f5f7;color:#202936;font:14px/1.45 Arial,Helvetica,sans-serif;isolation:isolate}',
    '#np-privacy-cover.np-visible{display:block}#np-privacy-cover *{box-sizing:border-box}',
    '#np-privacy-cover .np-top{height:58px;background:#fff;border-bottom:1px solid #e2e5e9;display:flex;align-items:center;justify-content:space-between;padding:0 25px}',
    '#np-privacy-cover .np-brand{display:flex;align-items:center;gap:10px;font-size:18px;font-weight:700;color:#26354a;letter-spacing:-.4px}',
    '#np-privacy-cover .np-mark{width:29px;height:29px;background:#315e9e;color:#fff;border-radius:6px;display:grid;place-items:center;font-size:15px;font-weight:700}',
    '#np-privacy-cover .np-topright{display:flex;align-items:center;gap:15px;color:#697586;font-size:12px}',
    '#np-privacy-cover .np-avatar{width:31px;height:31px;border-radius:50%;background:#dce6f1;color:#36577c;display:grid;place-items:center;font-weight:700}',
    '#np-privacy-cover .np-wrap{display:grid;grid-template-columns:205px minmax(0,1fr);min-height:calc(100vh - 58px)}',
    '#np-privacy-cover .np-side{background:#fff;border-right:1px solid #e2e5e9;padding:22px 13px}',
    '#np-privacy-cover .np-side-label{font-size:10px;text-transform:uppercase;letter-spacing:.8px;color:#929ba8;font-weight:700;padding:8px 10px 9px}',
    '#np-privacy-cover .np-nav{display:flex;align-items:center;gap:11px;padding:10px;border-radius:5px;color:#596677;font-size:13px;margin:2px 0}',
    '#np-privacy-cover .np-nav.active{background:#edf2f8;color:#294f7c;font-weight:700}',
    '#np-privacy-cover .np-navicon{width:18px;text-align:center;font-size:15px;color:#78889c}',
    '#np-privacy-cover .np-side-note{margin:28px 7px 0;padding:12px;border:1px solid #e7e9ed;border-radius:6px;color:#788391;font-size:11px;line-height:1.55}',
    '#np-privacy-cover .np-main{width:min(1180px,100%);padding:29px clamp(18px,3vw,42px) 48px;margin:0 auto}',
    '#np-privacy-cover .np-crumb{font-size:11px;color:#8993a0;margin-bottom:14px}',
    '#np-privacy-cover h1{font-size:25px;line-height:1.2;font-weight:600;letter-spacing:-.55px;margin:0 0 5px;color:#273548}',
    '#np-privacy-cover h2{font-size:15px;font-weight:700;color:#334155;margin:0}',
    '#np-privacy-cover h3{font-size:13px;font-weight:700;color:#354256;margin:0}',
    '#np-privacy-cover .np-muted{color:#7c8795;font-size:12px}',
    '#np-privacy-cover .np-welcome{display:flex;justify-content:space-between;align-items:end;margin-bottom:23px;gap:15px}',
    '#np-privacy-cover .np-term{font-size:11px;color:#718096;border:1px solid #dfe4ea;background:#fff;padding:7px 10px;border-radius:4px;white-space:nowrap}',
    '#np-privacy-cover .np-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(245px,.85fr);gap:17px}',
    '#np-privacy-cover .np-card{background:#fff;border:1px solid #e1e5e9;border-radius:6px;padding:17px 18px;margin-bottom:16px}',
    '#np-privacy-cover .np-cardhead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}',
    '#np-privacy-cover .np-link{font-size:11px;color:#37689f}',
    '#np-privacy-cover .np-course{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #edf0f2}',
    '#np-privacy-cover .np-course:first-of-type{border-top:0}',
    '#np-privacy-cover .np-courseicon{width:38px;height:38px;border-radius:5px;display:grid;place-items:center;font-size:17px;flex:none;background:#edf2f8;color:#315e91}',
    '#np-privacy-cover .np-courseinfo{flex:1;min-width:0}',
    '#np-privacy-cover .np-courseinfo strong{display:block;font-size:12px;color:#354256;font-weight:700}',
    '#np-privacy-cover .np-courseinfo small{font-size:10px;color:#8a94a1}',
    '#np-privacy-cover .np-progress{height:5px;background:#edf0f3;border-radius:4px;margin-top:7px;overflow:hidden}',
    '#np-privacy-cover .np-progress span{display:block;height:100%;background:#7794b5;border-radius:4px}',
    '#np-privacy-cover .np-status{font-size:10px;color:#758395;white-space:nowrap}',
    '#np-privacy-cover .np-task{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #edf0f2}',
    '#np-privacy-cover .np-task:first-of-type{border-top:0}',
    '#np-privacy-cover .np-taskmark{width:18px;height:18px;border:1px solid #cbd4df;border-radius:3px;display:grid;place-items:center;color:#6683a5;font-size:11px;flex:none}',
    '#np-privacy-cover .np-task strong{display:block;font-size:11px;color:#3b485a;font-weight:600}',
    '#np-privacy-cover .np-task small{font-size:10px;color:#8993a0}',
    '#np-privacy-cover .np-grade{display:flex;align-items:center;justify-content:space-between;padding:9px 0;border-top:1px solid #edf0f2;font-size:11px;color:#647184}',
    '#np-privacy-cover .np-grade b{color:#354d6a;font-size:12px}',
    '#np-privacy-cover .np-week{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-top:13px}',
    '#np-privacy-cover .np-day{text-align:center;font-size:9px;color:#8b95a2}',
    '#np-privacy-cover .np-day i{display:grid;place-items:center;width:25px;height:25px;margin:5px auto 0;border-radius:50%;font-style:normal;color:#65758a;background:#f0f2f5;font-size:10px}',
    '#np-privacy-cover .np-day.done i{background:#e5edf5;color:#315e91}',
    '#np-privacy-cover .np-day.today i{background:#315e91;color:#fff}',
    '#np-privacy-cover .np-note{background:#f8f9fa;border-left:3px solid #a7b8ca;padding:11px 12px;color:#657184;font-size:11px;line-height:1.55}',
    '#np-privacy-cover .np-note strong{display:block;color:#46566b;margin-bottom:3px}',
    '#np-privacy-cover .np-footer{font-size:10px;color:#a0a8b2;text-align:center;padding:10px 0 0}',
    '@media(max-width:760px){#np-privacy-cover .np-wrap{grid-template-columns:1fr}#np-privacy-cover .np-side{display:none}#np-privacy-cover .np-grid{grid-template-columns:1fr}#np-privacy-cover .np-main{padding:22px 15px}#np-privacy-cover .np-welcome{align-items:start;flex-direction:column}#np-privacy-cover .np-term{display:none}}',
    '@media(max-width:420px){#np-privacy-cover .np-top{padding:0 14px}#np-privacy-cover .np-topright>span:first-child{display:none}#np-privacy-cover .np-card{padding:14px}}'
  ].join('\n');
  document.head.appendChild(style);

  var cover = document.createElement('div');
  cover.id = 'np-privacy-cover';
  cover.setAttribute('aria-hidden', 'true');
  cover.innerHTML = [
    '<header class="np-top"><div class="np-brand"><span class="np-mark">N</span>NumberPath</div><div class="np-topright"><span>Student workspace</span><span>Help</span><span class="np-avatar">JD</span></div></header>',
    '<div class="np-wrap">',
      '<aside class="np-side">',
        '<div class="np-side-label">Workspace</div>',
        '<div class="np-nav active"><span class="np-navicon">⌂</span>Overview</div>',
        '<div class="np-nav"><span class="np-navicon">▤</span>My courses</div>',
        '<div class="np-nav"><span class="np-navicon">✓</span>Assignments</div>',
        '<div class="np-nav"><span class="np-navicon">▥</span>Progress</div>',
        '<div class="np-nav"><span class="np-navicon">▦</span>Study planner</div>',
        '<div class="np-side-label" style="margin-top:22px">Resources</div>',
        '<div class="np-nav"><span class="np-navicon">▧</span>Lesson library</div>',
        '<div class="np-nav"><span class="np-navicon">?</span>Help center</div>',
        '<div class="np-side-note">Keep your work organized. Your latest lessons and assignments are shown here.</div>',
      '</aside>',
      '<main class="np-main">',
        '<div class="np-crumb">Home&nbsp; / &nbsp;Overview</div>',
        '<div class="np-welcome"><div><h1>Good afternoon, Jordan</h1><p class="np-muted">Here’s what’s happening with your learning this week.</p></div><div class="np-term">Fall term&nbsp; · &nbsp;Week 12</div></div>',
        '<div class="np-grid"><div>',
          '<section class="np-card"><div class="np-cardhead"><div><h2>Continue learning</h2><p class="np-muted">Pick up where you left off</p></div><span class="np-link">All courses&nbsp; →</span></div>',
            '<div class="np-course"><div class="np-courseicon">x²</div><div class="np-courseinfo"><strong>Algebra I</strong><small>Unit 4 · Solving linear equations</small><div class="np-progress"><span style="width:68%"></span></div></div><span class="np-status">68%</span></div>',
            '<div class="np-course"><div class="np-courseicon">△</div><div class="np-courseinfo"><strong>Geometry</strong><small>Unit 3 · Triangles and angles</small><div class="np-progress"><span style="width:42%"></span></div></div><span class="np-status">42%</span></div>',
            '<div class="np-course"><div class="np-courseicon">⅞</div><div class="np-courseinfo"><strong>Pre-algebra</strong><small>Unit 6 · Fractions and decimals</small><div class="np-progress"><span style="width:86%"></span></div></div><span class="np-status">86%</span></div>',
          '</section>',
          '<section class="np-card"><div class="np-cardhead"><div><h2>Upcoming assignments</h2><p class="np-muted">A quick look at what’s due</p></div><span class="np-link">See assignments</span></div>',
            '<div class="np-task"><span class="np-taskmark">•</span><div style="flex:1"><strong>Linear equations practice</strong><small>Algebra I · 12 questions</small></div><span class="np-status">Today</span></div>',
            '<div class="np-task"><span class="np-taskmark">•</span><div style="flex:1"><strong>Triangle properties worksheet</strong><small>Geometry · 2 pages</small></div><span class="np-status">Tomorrow</span></div>',
            '<div class="np-task"><span class="np-taskmark">✓</span><div style="flex:1"><strong>Fraction review</strong><small>Pre-algebra · Submitted</small></div><span class="np-status">Done</span></div>',
          '</section>',
        '</div><div>',
          '<section class="np-card"><div class="np-cardhead"><div><h2>Weekly activity</h2><p class="np-muted">Your study time</p></div></div><div style="display:flex;align-items:baseline;gap:7px"><strong style="font-size:27px;color:#344b67">3h 25m</strong><span class="np-muted">this week</span></div><div class="np-week">',
            '<div class="np-day done">M<i>1</i></div><div class="np-day done">T<i>2</i></div><div class="np-day">W<i>3</i></div><div class="np-day done">T<i>4</i></div><div class="np-day today">F<i>5</i></div><div class="np-day">S<i>6</i></div><div class="np-day">S<i>7</i></div>',
          '</div></section>',
          '<section class="np-card"><div class="np-cardhead"><div><h2>Recent results</h2><p class="np-muted">Latest completed work</p></div></div>',
            '<div class="np-grade"><span>Algebra · Equations quiz</span><b>88%</b></div><div class="np-grade"><span>Geometry · Angle review</span><b>92%</b></div><div class="np-grade"><span>Pre-algebra · Fractions</span><b>84%</b></div>',
          '</section>',
          '<section class="np-card"><div class="np-cardhead"><h2>Class note</h2><span class="np-muted">From your instructor</span></div><div class="np-note"><strong>Remember to show your steps</strong>For multi-step problems, write out each step so you can review your work later.</div></section>',
        '</div></div><div class="np-footer">NumberPath Learning · Student workspace</div>',
      '</main>',
    '</div>'
  ].join('');
  document.body.appendChild(cover);

  function readEnabled() {
    try {
      var raw = localStorage.getItem('tsw.numberpathCover');
      if (raw === null) return false;
      return JSON.parse(raw) === true;
    } catch (e) {
      return false;
    }
  }

  var enabled = readEnabled();

  function forceHideCover() {
    cover.classList.remove('np-visible');
    cover.setAttribute('aria-hidden', 'true');
  }

  function showCover() {
    if (!enabled) return;
    cover.classList.add('np-visible');
    cover.setAttribute('aria-hidden', 'false');
  }

  function hideCover() {
    if (!enabled) {
      forceHideCover();
      return;
    }
    if (document.visibilityState === 'hidden' || !document.hasFocus()) return;
    forceHideCover();
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) {
      forceHideCover();
    } else if (document.visibilityState === 'hidden' || !document.hasFocus()) {
      showCover();
    }
  }

  window.TSWSetNumberPathCover = setEnabled;
  window.TSWIsNumberPathCoverEnabled = function () { return enabled; };

  cover.addEventListener('pointerdown', forceHideCover);
  window.addEventListener('blur', showCover, true);
  window.addEventListener('focus', hideCover, true);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') showCover();
    else hideCover();
  });
  window.addEventListener('storage', function (ev) {
    if (ev && ev.key === 'tsw.numberpathCover') {
      setEnabled(readEnabled());
    }
  });

  if (enabled && (document.visibilityState === 'hidden' || !document.hasFocus())) showCover();
})();