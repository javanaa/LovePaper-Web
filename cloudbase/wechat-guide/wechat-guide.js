// LovePaper · 微信导出接入页：系统识别与一键复制校验值（纯前端，无数据上报）
(function () {
  'use strict';

  var detectBox = document.getElementById('detectBox');
  var detectTitle = document.getElementById('detectTitle');
  var detectText = document.getElementById('detectText');
  var cardWindows = document.getElementById('cardWindows');

  function setDetect(title, text, tone) {
    if (!detectBox) return;
    detectTitle.textContent = title;
    detectText.textContent = text;
    detectBox.classList.remove('is-warn', 'is-ok');
    if (tone === 'warn') detectBox.classList.add('is-warn');
    if (tone === 'ok') detectBox.classList.add('is-ok');
  }

  function quickDetect() {
    var ua = navigator.userAgent || '';
    var mobile = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua) || (navigator.userAgentData && navigator.userAgentData.mobile === true) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    var isMac = /Macintosh|Mac OS X/i.test(ua) && !mobile;
    var isWindows = /Windows NT/i.test(ua);
    var isLinux = /Linux/i.test(ua) && !mobile && !/Android/i.test(ua);

    if (mobile) {
      setDetect('检测到你在手机或平板上', '微信聊天导出需要在电脑上完成，请换一台 Windows 10 / 11（x64）电脑打开本页。', 'warn');
      return;
    }
    if (isWindows) {
      function windowsCompatibility(winName, hints) {
        var architecture = String(hints.architecture || '').toLowerCase();
        var bits = String(hints.bitness || '');
        var x64UA = /(?:Win64\s*;\s*x64|WOW64|amd64)/i.test(ua);
        if (architecture === 'arm' || architecture === 'arm64' || /Windows NT[^)]*ARM64/i.test(ua)) {
          setDetect('检测到 ' + winName + '（ARM）', '官方要求 x64 版 Windows；ARM 设备可能无法正常运行，请核对官方支持情况。', 'warn');
        } else if ((architecture === 'x86' && bits === '64') || hints.wow64 === true || x64UA) {
          setDetect('检测到 ' + winName + ' · x64', '推荐下载下方 Windows 安装版（v2.0.0，73.1 MiB）。如果双击打不开，先看第 2 条排障。', 'ok');
        } else if (architecture === 'x86' && bits === '32' && hints.wow64 === false) {
          setDetect('浏览器报告 32 位信息', '浏览器位数有时与系统不同。请在 Windows 设置 → 系统 → 系统信息，查看是否为 64 位、基于 x64 的处理器。Moect 需要 x64 Windows。', 'warn');
        } else {
          setDetect('检测到 ' + winName, '浏览器未提供足够的系统位数信息。请在 Windows 设置 → 系统 → 系统信息中确认 x64，再下载 Windows 安装版。', '');
        }
      }
      var nt = (ua.match(/Windows NT ([0-9.]+)/) || [])[1] || '';
      var unsupportedWin = nt && nt !== '10.0';
      if (unsupportedWin) {
        setDetect('检测到旧版 Windows（NT ' + nt + '）', 'Moect 要求 Windows 10 1809 及以上或 Windows 11（64 位）。当前系统可能不支持，请换一台符合条件的电脑。', 'warn');
        return;
      }
      if (cardWindows) cardWindows.classList.add('is-recommended');
      if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
        navigator.userAgentData.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'wow64']).then(function (h) {
          var pv = parseFloat(h.platformVersion || '0');
          var winName = pv >= 13 ? 'Windows 11' : 'Windows 10 / 11';
          windowsCompatibility(winName, h);
        }).catch(function () {
          windowsCompatibility('Windows', {});
        });
      } else {
        windowsCompatibility('Windows', {});
      }
      return;
    }
    if (isMac) {
      setDetect('检测到 macOS', 'Moect Mac 版目前是预览版：仅支持 macOS 14+ 和 M 系列芯片，只能打开本地备份，暂不支持直接连接微信。不符合条件请换 Windows 电脑。', 'warn');
      return;
    }
    if (isLinux) {
      setDetect('检测到 Linux', 'Moect 提供 Linux 版，可前往 GitHub Releases v2.0.0 选择 Linux 安装包；LovePaper 仍需导入导出的 JSON。', '');
      return;
    }
    setDetect('未识别到系统类型', 'Windows 10 1809+ / 11 x64 请下载安装版；macOS 用户请查看下方 Mac 预览版说明。', '');
  }

  var copyBtn = document.getElementById('copySha');
  var shaEl = document.getElementById('shaValue');
  if (copyBtn && shaEl) {
    copyBtn.addEventListener('click', function () {
      var text = shaEl.textContent.trim();
      var done = function () {
        copyBtn.textContent = '已复制';
        setTimeout(function () { copyBtn.textContent = '复制'; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          copyBtn.textContent = '请手动复制';
        });
      } else {
        var range = document.createRange();
        range.selectNodeContents(shaEl);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        try { done(); } catch (e) { copyBtn.textContent = '请手动复制'; }
      }
    });
  }

  quickDetect();
})();
