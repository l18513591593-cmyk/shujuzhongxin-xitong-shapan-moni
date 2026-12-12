/* ==================== 故障演练与评分 ====================
 * 在中压 10kV 沙盘上注入故障，由学员手动处置，系统按步骤完成情况、
 * 闭锁违规次数、提示使用次数和用时实时评分。
 * 本模块只观察既有状态与 operate() 的结果，不改变仿真与联锁逻辑。
 */
(function () {
  'use strict';

  var drill = null;          // 当前演练状态
  var timer = null;          // 轮询定时器
  var BEST_KEY = 'dcDrillBestV1';

  function feed(seg) { return seg === 'A' ? FEED_A : FEED_B; }
  function segName(seg) { return seg === 'A' ? 'Ⅰ' : 'Ⅱ'; }
  function allClosed(ids) { return ids.every(function (id) { return DEV[id].closed; }); }
  function allOpen(ids) { return ids.every(function (id) { return !DEV[id].closed; }); }
  function gensOn(seg) {
    return GENS.filter(function (g) { return g.seg === seg && GEN[g.id].state === 'on'; }).length;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 演练科目定义 ---------- */
  function makeDrills() {
    var seg = Math.random() < 0.5 ? 'A' : 'B';
    var other = seg === 'A' ? 'B' : 'A';
    var Qin = seg === 'A' ? 'Q1' : 'Q2';
    var Qgen = seg === 'A' ? 'Q3' : 'Q4';
    return [
      {
        id: 'single-loss',
        title: '单段市电失电 · 手动转供',
        level: '入门',
        targetSec: 180,
        brief: segName(seg) + ' 段市电突然失压，PLC 已退出。由你手动隔离故障段，并恢复该段母线与全部馈线供电（母联转供或柴发带载均可）。',
        setup: function () {
          ST.grid[seg].live = false;
          phase('故障注入 · ' + segName(seg) + ' 段失电', '进线 PT 0.00kV，请手动隔离并转供', 'bad');
          log('🚨 <b>演练故障注入</b>：' + segName(seg) + ' 段市电失压（0.00kV），' + Qin + ' 仍在合位，PLC 已退出，等待手动处置', 'err');
        },
        steps: [
          { label: '分闸失电段进线 ' + Qin + '，隔离故障电源', points: 20, required: true,
            hint: '单击 ' + Qin + ' 断路器分闸，先把失压的市电进线隔离开。',
            test: function () { return !DEV[Qin].closed; } },
          { label: '恢复供电前先分闸 ' + segName(seg) + ' 段全部馈线（阶梯送电准备）', points: 15, required: false,
            hint: '逐个单击 ' + segName(seg) + ' 段 6 路馈线断路器分闸，避免母线恢复瞬间负荷冲击。',
            test: function (d) { return !d.flags.busRestored && allOpen(feed(seg)); } },
          { label: '恢复 ' + segName(seg) + ' 段母线供电（合母联 Q5 或启柴发合 ' + Qgen + '）', points: 30, required: true,
            hint: '最快路径：确认 ' + Qin + ' 已分闸后合母联 Q5，由 ' + segName(other) + ' 段转供；或启动 ' + seg + ' 段柴发并机后合 ' + Qgen + '。',
            test: function (d) {
              var ok = ST.bus[seg].live && (DEV.Q5.closed || DEV[Qgen].closed);
              if (ok) d.flags.busRestored = true;
              return ok;
            } },
          { label: '恢复 ' + segName(seg) + ' 段全部 6 路馈线供电', points: 25, required: true,
            hint: '母线有压后，逐个合闸 ' + segName(seg) + ' 段馈线断路器，建议间隔几秒阶梯合闸。',
            test: function () { return ST.bus[seg].live && allClosed(feed(seg)); } }
        ]
      },
      {
        id: 'total-loss',
        title: '双路市电失电 · 柴发接管',
        level: '进阶',
        targetSec: 360,
        brief: '双路市电同时失压，母联无可转供电源。由你手动隔离两路进线，启动两段柴发并机，合油机进线并恢复全部馈线。',
        setup: function () {
          ST.grid.A.live = false;
          ST.grid.B.live = false;
          phase('故障注入 · 双路失电', '两段母线失压，请手动启柴发接管', 'bad');
          log('🚨 <b>演练故障注入</b>：双路市电同时失压，Q1 / Q2 仍在合位，PLC 已退出，等待手动处置', 'err');
        },
        steps: [
          { label: '分闸两路市电进线 Q1、Q2，隔离失压电源', points: 15, required: true,
            hint: '分别单击 Q1、Q2 分闸。双路都失压时合母联没有意义，不要先合 Q5。',
            test: function () { return !DEV.Q1.closed && !DEV.Q2.closed; } },
          { label: '恢复供电前分闸全部 12 路馈线（阶梯送电准备）', points: 10, required: false,
            hint: '把两段馈线先全部分闸，柴发送电后再阶梯合闸，避免带负荷冲击机组。',
            test: function (d) { return !d.flags.busRestored && allOpen(FEED_A.concat(FEED_B)); } },
          { label: '两段柴发并机建压（每段至少 2 台并入）', points: 25, required: true,
            hint: '单击柴发机组逐台启机，或用右下角「一键启机」；等机组状态变为并机、并机母线建压 10.5kV。',
            test: function () { return gensOn('A') >= 2 && gensOn('B') >= 2; } },
          { label: '合油机进线 Q3、Q4，两段母线恢复供电', points: 25, required: true,
            hint: '并机母线有压后合 Q3、Q4。注意 Q1、Q2 必须保持分位，柴发不得与市电并列。',
            test: function (d) {
              var ok = DEV.Q3.closed && DEV.Q4.closed && ST.bus.A.live && ST.bus.B.live;
              if (ok) d.flags.busRestored = true;
              return ok;
            } },
          { label: '恢复全部 12 路馈线供电', points: 15, required: true,
            hint: '两段母线有压后，逐个合闸全部馈线，建议阶梯送电。',
            test: function () { return ST.bus.A.live && ST.bus.B.live && allClosed(FEED_A.concat(FEED_B)); } }
        ]
      },
      {
        id: 'restore-grid',
        title: '市电恢复 · 柴发切回市电',
        level: '进阶',
        targetSec: 300,
        brief: 'Ⅰ 段正由柴发带载，现 1# 市电已恢复。由你按先断后通的倒闸顺序，把 Ⅰ 段切回市电供电并停柴发。',
        setup: function () {
          // 构造初始方式：Ⅰ 段柴发带载，1# 市电进线侧已恢复有压
          DEV.Q1.closed = false;
          DEV.Q3.closed = true;
          GENS.filter(function (g) { return g.seg === 'A'; }).forEach(function (g) {
            var s = GEN[g.id];
            s.state = 'on'; s.rpm = 1500; s.kv = 10.5; s.sync = 1;
            DEV[g.id + 'C'].closed = true;
          });
          ST.grid.A.live = true;
          updateGenBus();
          phase('演练开始 · 市电已恢复', 'Ⅰ 段柴发带载中，请倒闸切回 1# 市电', 'warn');
          log('🚨 <b>演练开始</b>：1# 市电恢复 10.50kV，Ⅰ 段仍由柴发经 Q3 带载。市电与柴发不同源，必须先断后通', 'warn');
        },
        steps: [
          { label: '分闸油机进线 Q3，柴发与 Ⅰ 段母线解列', points: 25, required: true,
            hint: '先单击 Q3 分闸。Q3 未分开时合 Q1 会被联锁闭锁，因为那是市电与柴发非同期并列。',
            test: function () { return !DEV.Q3.closed; } },
          { label: '合市电进线前先分闸 Ⅰ 段全部馈线', points: 15, required: false,
            hint: 'Q3 分闸后、Q1 合闸前，把 Ⅰ 段 6 路馈线分闸，合 Q1 后再阶梯恢复。',
            test: function (d) { return !DEV.Q3.closed && !d.flags.gridClosed && allOpen(FEED_A); } },
          { label: '合市电进线 Q1，Ⅰ 段母线由市电供电', points: 25, required: true,
            hint: '确认 Q3 已分闸、Ⅰ 段母线无压后，单击 Q1 合闸。',
            test: function (d) {
              var ok = DEV.Q1.closed && ST.bus.A.live;
              if (ok) d.flags.gridClosed = true;
              return ok;
            } },
          { label: '恢复 Ⅰ 段全部 6 路馈线供电', points: 15, required: true,
            hint: 'Q1 合闸后逐个合闸 Ⅰ 段馈线。',
            test: function () { return DEV.Q1.closed && allClosed(FEED_A); } },
          { label: '停运 A 段柴发机组（解列停机）', points: 10, required: true,
            hint: '市电已接管后，单击 A 段柴发机组停机，或用「一键停机」后确认 A 段机组全部停运。',
            test: function () {
              return GENS.filter(function (g) { return g.seg === 'A'; })
                .every(function (g) { return GEN[g.id].state === 'stop'; });
            } }
        ]
      },
      {
        id: 'power-cooling',
        title: '双路失电 · 电-冷联动处置',
        level: '综合',
        targetSec: 420,
        thermal: true,
        brief: '双路市电同时失压：冷机与冷却泵停转，二次泵由 UPS 保供，蓄冷罐自动放冷顶载，冷通道温度开始爬升。先在中压页手动启柴发恢复供电，再切到水冷页重启冷源，全程冷通道不得冲过 27℃ 红线。',
        setup: function () {
          ST.grid.A.live = false;
          ST.grid.B.live = false;
          if (typeof CHST !== 'undefined') {
            chSetMode('mech', true);
            chSetTank('discharge', true);
            CHST.chiller = false; CHST.cwp = false; CHST.tower = false;
            CHST.chwp = false; CHST.secp = true;
            CHST.auto = false;
            CHST.soc = 90; CHST.supply = 13.5; CHST.ret = 19;
            if (typeof chEnsureTick === 'function') chEnsureTick();
          }
          phase('故障注入 · 双路失电', '冷机停转，蓄冷罐放冷顶载，冷通道升温中', 'bad');
          log('🚨 <b>演练故障注入</b>：双路市电失压 → 冷机/冷却泵/冷却塔停转，蓄冷罐转入放冷（蓄冷 90%），二次泵 UPS 保供', 'err');
          log('🌡 冷通道当前 22.0℃，红线 27℃。先恢复供电，再切「水冷」重启冷源', 'warn');
        },
        steps: [
          { label: '分闸两路市电进线 Q1、Q2，隔离失压电源', points: 10, required: true,
            hint: '分别单击 Q1、Q2 分闸。双路失压时合母联没有意义。',
            test: function () { return !DEV.Q1.closed && !DEV.Q2.closed; } },
          { label: '两段柴发并机建压（每段至少 2 台并入）', points: 15, required: true,
            hint: '用右下角「一键启机」或逐台单击机组，等两段并机母线建压 10.5kV。',
            test: function () { return gensOn('A') >= 2 && gensOn('B') >= 2; } },
          { label: '合油机进线 Q3、Q4，两段母线恢复供电', points: 15, required: true,
            hint: '并机建压后合 Q3、Q4。Q1、Q2 保持分位，柴发不得与市电并列。',
            test: function () { return DEV.Q3.closed && DEV.Q4.closed && ST.bus.A.live && ST.bus.B.live; } },
          { label: '恢复全部 12 路馈线供电', points: 10, required: true,
            hint: '母线有压后逐个合闸全部馈线。注意冷通道温度还在爬升，动作要快。',
            test: function () { return ST.bus.A.live && ST.bus.B.live && allClosed(FEED_A.concat(FEED_B)); } },
          { label: '切到水冷页，重启冷机 / 冷却泵 / 一次泵 / 冷却塔', points: 20, required: true,
            hint: '点左上角图标切「水冷」，在底部设备启停区依次启动冷机、冷却塔、冷却泵、一次泵。供电未恢复时启动无效。',
            test: function (d) {
              var ok = typeof CHST !== 'undefined' && ST.bus.A.live && ST.bus.B.live &&
                CHST.chiller && CHST.cwp && CHST.chwp && CHST.tower && CHST.secp;
              if (ok) d.flags.coolingOn = true;
              return ok;
            } },
          { label: '蓄冷罐退出放冷（切在线或离线充冷）', points: 5, required: true,
            hint: '冷源恢复后在水冷页把蓄冷罐切到「在线」或「离线充冷」，停止放冷并开始回充。',
            test: function (d) {
              return d.flags.coolingOn && typeof CHST !== 'undefined' && CHST.tank !== 'discharge';
            } },
          { label: '冷通道温度回落到 24.5℃ 以下', points: 5, required: true,
            hint: '冷源重启后温度会逐步回落，保持冷机与泵组运行，等待冷通道降到 24.5℃ 以下。',
            test: function (d) { return d.flags.coolingOn && d.temp <= 24.5; } }
        ]
      }
    ];
  }

  /* ---------- 评分 ---------- */
  function scoreOf(d, finished) {
    var stepScore = d.steps.reduce(function (sum, s) { return sum + (s.done ? s.points : 0); }, 0);
    var safety = Math.max(0, 10 - d.violations * 5);
    var hintPenalty = d.hints * 3;
    var elapsed = (performance.now() - d.startAt) / 1000;
    var timeBonus = 0;
    if (finished) {
      // 目标时间内完成给满 0~5 分速度奖励，超时按每分钟扣 2 分（最多扣 10）
      if (elapsed <= d.def.targetSec) {
        timeBonus = Math.round(5 * (1 - elapsed / d.def.targetSec));
      } else {
        timeBonus = -Math.min(10, Math.ceil((elapsed - d.def.targetSec) / 60) * 2);
      }
    }
    var thermal = 0;
    if (d.def.thermal) {
      // 热安全分 10 分：峰值温度与超红线时长共同扣分
      thermal = 10;
      if (d.peakTemp > 27) thermal -= Math.min(6, Math.ceil((d.peakTemp - 27) * 2));
      thermal -= Math.min(4, Math.floor((d.exceedSec || 0) / 15));
      thermal = Math.max(0, thermal);
    }
    var total = stepScore + safety + thermal - hintPenalty + timeBonus;
    return {
      stepScore: stepScore, safety: safety, thermal: thermal, hintPenalty: hintPenalty,
      timeBonus: timeBonus, elapsed: elapsed,
      total: Math.max(0, Math.min(100, total))
    };
  }
  function gradeOf(total) {
    if (total >= 95) return 'S · 处置果断，顺序无可挑剔';
    if (total >= 85) return 'A · 处置规范，可以独立值守';
    if (total >= 70) return 'B · 基本完成，注意操作顺序';
    if (total >= 60) return 'C · 勉强完成，建议复盘后再练';
    return 'D · 未达标，建议先看操作说明再重试';
  }
  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveBest(id, total) {
    var best = loadBest();
    if (!best[id] || total > best[id]) {
      best[id] = total;
      try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) { /* 忽略 */ }
      return true;
    }
    return false;
  }

  /* ---------- 界面 ---------- */
  function ensureUi() {
    if ($('#drillMask')) return;
    var mask = document.createElement('div');
    mask.className = 'scn-mask';
    mask.id = 'drillMask';
    mask.innerHTML =
      '<div class="scn-dlg drill-dlg">' +
        '<div class="scn-hd"><h3>故障演练 · 手动处置评分</h3><span class="tag">DRILL</span>' +
        '<button class="scn-x" id="drillX" aria-label="关闭">✕</button></div>' +
        '<div class="drill-body" id="drillBody"></div>' +
      '</div>';
    document.body.appendChild(mask);

    var bar = document.createElement('div');
    bar.id = 'drillBar';
    bar.className = 'drill-bar';
    bar.style.display = 'none';
    document.body.appendChild(bar);

    $('#drillX').addEventListener('click', closePicker);
    mask.addEventListener('click', function (e) { if (e.target === mask) closePicker(); });
  }

  function openPicker() {
    ensureUi();
    if (drill && drill.active) { renderBar(); return; }
    var best = loadBest();
    var defs = makeDrills();
    $('#drillBody').innerHTML =
      '<p class="drill-intro">选择一个科目开始演练。故障注入后 PLC 自动退出，由你手动操作开关与柴发处置；' +
      '系统按步骤完成、闭锁违规、提示使用和用时评分。演练会先把沙盘复位到正常方式。</p>' +
      defs.map(function (def, i) {
        return '<div class="drill-card">' +
          '<div class="drill-card-hd"><b>' + esc(def.title) + '</b>' +
          '<span class="drill-level">' + esc(def.level) + '</span>' +
          (best[def.id] ? '<span class="drill-best">最佳 ' + best[def.id] + ' 分</span>' : '') +
          '</div><p>' + esc(def.brief) + '</p>' +
          '<button class="scn-go drill-start" data-i="' + i + '">开始演练</button></div>';
      }).join('');
    $$('#drillBody .drill-start').forEach(function (btn) {
      btn.addEventListener('click', function () { startDrill(defs[+btn.dataset.i]); });
    });
    $('#drillMask').classList.add('on');
  }
  function closePicker() {
    var m = $('#drillMask');
    if (m) m.classList.remove('on');
  }

  function renderBar() {
    var bar = $('#drillBar');
    if (!bar || !drill) return;
    var sc = scoreOf(drill, false);
    bar.style.display = 'flex';
    bar.innerHTML =
      '<div class="drill-bar-hd"><b>🎯 ' + esc(drill.def.title) + '</b>' +
      '<span class="drill-clock" id="drillClock">' + fmtTime(sc.elapsed) + '</span>' +
      '<span class="drill-score">当前 ' + sc.total + ' 分</span></div>' +
      (drill.def.thermal ? '<div class="drill-live" id="drillLive">' + liveInfo(drill) + '</div>' : '') +
      '<ul class="drill-steps">' +
      drill.steps.map(function (s) {
        return '<li class="' + (s.done ? 'done' : '') + '">' +
          '<span class="drill-check">' + (s.done ? '✓' : '○') + '</span>' +
          '<span>' + esc(s.label) + '</span><em>' + s.points + ' 分</em></li>';
      }).join('') +
      '</ul>' +
      '<div class="drill-bar-ft">' +
      '<span>闭锁违规 ' + drill.violations + ' 次 · 提示 ' + drill.hints + ' 次</span>' +
      '<button class="scn-btn" id="drillHint">提示（-3 分）</button>' +
      '<button class="scn-btn danger" id="drillAbort">放弃演练</button></div>';
    $('#drillHint').addEventListener('click', showHint);
    $('#drillAbort').addEventListener('click', function () { endDrill(false, '已放弃本次演练'); });
  }

  function showHint() {
    if (!drill || !drill.active) return;
    var next = drill.steps.filter(function (s) { return !s.done; })[0];
    if (!next) return;
    drill.hints += 1;
    log('💡 演练提示：' + next.hint, 'step');
    popup({
      kind: 'info', title: '演练提示（-3 分）',
      rows: [{ k: '当前步骤', v: next.label }],
      why: next.hint
    });
    renderBar();
  }

  /* ---------- 演练流程 ---------- */
  function resetCooling() {
    if (typeof CHST === 'undefined') return;
    chSetMode('mech', true);
    chSetTank('online', true);
    CHST.chiller = true; CHST.tower = true; CHST.cwp = true;
    CHST.chwp = true; CHST.secp = true;
    CHST.auto = true;
    CHST.soc = 62; CHST.supply = 12.0; CHST.ret = 18; CHST.wb = 16; CHST.cwr = 24;
  }
  function prepareSandbox() {
    if (typeof switchSys === 'function') switchSys('mv');
    seqReset();
    resetCooling();
    ST.mode = 'M2';
    ST.stat = 'off';   // PLC 退出，手动处置；电气五防联锁仍然生效
    var knob = $('#knob');
    if (knob) knob.className = 'knob m2';
    var lb = $('#knobLb');
    if (lb) lb.innerHTML = '优先母联带载<small>母联可自投</small>';
    $$('#statSeg button').forEach(function (x) {
      x.classList.toggle('on', x.dataset.st === 'off');
    });
    var hint = $('#statHint');
    if (hint) hint.textContent = '演练中：PLC 退出，就地手动操作';
    paint();
  }

  function startDrill(def) {
    closePicker();
    prepareSandbox();
    drill = {
      def: def,
      steps: def.steps.map(function (s) {
        return { label: s.label, points: s.points, required: s.required,
                 hint: s.hint, test: s.test, done: false, doneAt: null };
      }),
      flags: {},
      violations: 0,
      hints: 0,
      actions: 0,
      temp: 22.0,
      peakTemp: 22.0,
      exceedSec: 0,
      lastTickAt: performance.now(),
      active: true,
      startAt: performance.now()
    };
    def.setup();
    paint();
    log('🎯 <b>故障演练开始</b>：' + def.title + '（目标用时 ' + fmtTime(def.targetSec) + '）', 'step');
    renderBar();
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 400);
  }

  /* 电-冷联动热模型：冷源停转时冷通道升温，蓄冷放冷可减缓升温；
     供电与冷源都恢复后温度回落。速率为演示压缩值。 */
  function updateThermal(d) {
    var now = performance.now();
    var dt = Math.min(2, (now - d.lastTickAt) / 1000);
    d.lastTickAt = now;
    if (dt <= 0) return;
    var powerOn = ST.bus.A.live && ST.bus.B.live;
    var coolingOn = powerOn && typeof CHST !== 'undefined' &&
      CHST.chiller && CHST.cwp && CHST.chwp && CHST.secp;
    var tankHelping = typeof CHST !== 'undefined' &&
      CHST.tank === 'discharge' && CHST.soc > 1 && CHST.secp;
    var rate;
    if (coolingOn) rate = -0.10;                    // 冷源恢复，降温
    else if (tankHelping) rate = 0.022;             // 蓄冷顶载，缓慢升温
    else rate = 0.085;                              // 无冷源，快速升温
    if (typeof CHST !== 'undefined' && CHST.tank === 'discharge' && !coolingOn) {
      CHST.soc = Math.max(0, CHST.soc - dt * 0.45);
    }
    d.temp = Math.max(19, Math.min(38, d.temp + rate * dt));
    if (d.temp > d.peakTemp) d.peakTemp = d.temp;
    if (d.temp > 27) d.exceedSec += dt;
    if (typeof CHST !== 'undefined') {
      // 供水温度随冷源状态漂移，供水冷页图面显示
      var target = coolingOn ? 12.0 : (tankHelping ? 15.5 : 21);
      CHST.supply += (target - CHST.supply) * Math.min(1, dt * 0.08);
      CHST.ret = CHST.supply + 6;
      if (CUR === 'ch' && typeof SYS !== 'undefined' && SYS.ch) SYS.ch.paint();
    }
    var live = $('#drillLive');
    if (live) live.innerHTML = liveInfo(d);
    var sb = document.getElementById('sbColdT');
    if (sb) sb.textContent = d.temp.toFixed(1) + '℃';
  }
  function liveInfo(d) {
    var soc = (typeof CHST !== 'undefined') ? Math.round(CHST.soc) : 0;
    var cls = d.temp > 27 ? 'bad' : (d.temp > 25 ? 'warn' : 'ok');
    return '<span class="drill-temp ' + cls + '">🌡 冷通道 ' + d.temp.toFixed(1) + '℃' +
      (d.temp > 27 ? '（超红线）' : '') + '</span>' +
      '<span>蓄冷 ' + soc + '%</span>' +
      '<span>峰值 ' + d.peakTemp.toFixed(1) + '℃</span>';
  }

  function tick() {
    if (!drill || !drill.active) return;
    if (drill.def.thermal) updateThermal(drill);
    var changed = false;
    drill.steps.forEach(function (s) {
      if (!s.done && s.test(drill)) {
        s.done = true;
        s.doneAt = (performance.now() - drill.startAt) / 1000;
        changed = true;
        log('✅ 演练步骤完成（+' + s.points + ' 分）：' + s.label, 'ok');
      }
    });
    var clock = $('#drillClock');
    if (clock) clock.textContent = fmtTime((performance.now() - drill.startAt) / 1000);
    if (changed) renderBar();
    var requiredDone = drill.steps.every(function (s) { return !s.required || s.done; });
    if (requiredDone) endDrill(true);
  }

  function endDrill(completed, note) {
    if (!drill) return;
    drill.active = false;
    if (timer) { clearInterval(timer); timer = null; }
    var bar = $('#drillBar');
    if (bar) bar.style.display = 'none';
    if (!completed) {
      drill = null;
      // 放弃后恢复正常方式，避免故障注入状态和演练提示残留在图面上
      if (typeof switchSys === 'function') switchSys('mv');
      seqReset();
      resetCooling();
      ST.mode = 'M2';
      ST.stat = 'auto';
      paint();
      log('🎯 ' + (note || '演练结束') + '，沙盘已恢复正常方式', 'warn');
      return;
    }
    var sc = scoreOf(drill, true);
    var isBest = saveBest(drill.def.id, sc.total);
    log('🏁 <b>演练完成</b>：' + drill.def.title + '，得分 <b>' + sc.total + '</b>，用时 ' + fmtTime(sc.elapsed), 'ok');
    popup({
      kind: 'info',
      title: '演练完成 · ' + sc.total + ' 分' + (isBest ? '（新纪录）' : ''),
      rows: [
        { k: '科目', v: drill.def.title },
        { k: '评级', v: gradeOf(sc.total) },
        { k: '用时', v: fmtTime(sc.elapsed) + '（目标 ' + fmtTime(drill.def.targetSec) + '）' },
        { k: '步骤得分', v: sc.stepScore + ' 分' },
        { k: '安全分', v: sc.safety + ' / 10（闭锁违规 ' + drill.violations + ' 次）' }].concat(
        drill.def.thermal ? [{ k: '热安全分', v: sc.thermal + ' / 10（冷通道峰值 ' + drill.peakTemp.toFixed(1) + '℃，超 27℃ 共 ' + Math.round(drill.exceedSec) + ' 秒）' }] : []).concat([
        { k: '提示扣分', v: '-' + sc.hintPenalty + ' 分（使用提示 ' + drill.hints + ' 次）' },
        { k: '速度分', v: (sc.timeBonus >= 0 ? '+' : '') + sc.timeBonus + ' 分' }
      ]),
      why: drill.steps.map(function (s) {
        return (s.done ? '✓' : '✗') + ' ' + s.label +
          (s.done ? '（' + fmtTime(s.doneAt) + ' 完成）' : '（未完成）');
      }).join('<br>'),
      btns: [
        { t: '再练一次', cls: 'pri', fn: openPicker },
        { t: '关闭' }
      ]
    });
    drill = null;
  }

  /* ---------- 操作观察：统计闭锁违规 ---------- */
  if (typeof operate === 'function') {
    var origOperate = operate;
    operate = function (id, act, silent) {
      var blocked = false;
      if (drill && drill.active && !silent && typeof checkLock === 'function' && CUR === 'mv') {
        var r = checkLock(id, act);
        blocked = !r.ok && !r.quiet;
      }
      var ok = origOperate(id, act, silent);
      if (drill && drill.active && !silent) {
        drill.actions += 1;
        if (blocked && !ok) {
          drill.violations += 1;
          log('⚠ 演练扣分：闭锁违规操作（累计 ' + drill.violations + ' 次，安全分 -5）', 'err');
          renderBar();
        } else {
          tick();
        }
      }
      return ok;
    };
  }
  if (typeof seqReset === 'function') {
    var origReset = seqReset;
    seqReset = function () {
      if (drill && drill.active) {
        drill.active = false;
        if (timer) { clearInterval(timer); timer = null; }
        var bar = $('#drillBar');
        if (bar) bar.style.display = 'none';
        drill = null;
        log('🎯 系统复位，演练已取消', 'warn');
      }
      return origReset();
    };
  }

  /* ---------- 入口按钮 ---------- */
  function initDrill() {
    ensureUi();
    var hud = $('.hud-r');
    if (hud && !$('#drillBtn')) {
      var btn = document.createElement('button');
      btn.className = 'hud-btn drill-btn';
      btn.id = 'drillBtn';
      btn.setAttribute('aria-label', '故障演练');
      btn.textContent = '🎯 故障演练';
      hud.insertBefore(btn, hud.firstChild);
      btn.addEventListener('click', openPicker);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDrill);
  } else {
    initDrill();
  }
  // ui.js 的 init 在 DOMContentLoaded 后切换系统并重绘 HUD 区域外的内容，
  // 按钮挂在静态 HUD 上不受影响；这里再兜底确认一次。
  setTimeout(initDrill, 600);

  window.DCDrill = { open: openPicker };
})();
