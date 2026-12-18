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
    var mobile = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua);
    var isMac = /Macintosh|Mac OS X/i.test(ua) && !mobile;
    var isWindows = /Windows NT/i.test(ua);
    var isLinux = /Linux/i.test(ua) && !mobile && !/Android/i.test(ua);

    if (mobile) {
      setDetect('检测到你在手机或平板上', '微信聊天导出需要在电脑上完成，请换一台 Windows 10 / 11（x64）电脑打开本页。', 'warn');
      return;
    }
    if (isWindows) {
      var nt = (ua.match(/Windows NT ([0-9.]+)/) || [])[1] || '';
      var unsupportedWin = nt && nt !== '10.0';
      if (unsupportedWin) {
        setDetect('检测到旧版 Windows（NT ' + nt + '）', 'Moect 要求 Windows 10 1809 及以上或 Windows 11（64 位）。当前系统可能不支持，请换一台符合条件的电脑。', 'warn');
        return;
      }
      if (cardWindows) cardWindows.classList.add('is-recommended');
      if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
        navigator.userAgentData.getHighEntropyValues(['platformVersion', 'architecture', 'bitness']).then(function (h) {
          var pv = parseFloat(h.platformVersion || '0');
          var winName = pv >= 13 ? 'Windows 11' : 'Windows 10 / 11';
          if (h.architecture === 'x86') {
            setDetect('检测到 ' + winName + '（32 位）', 'Moect Windows 版只提供 64 位（x64），32 位系统无法运行，请换一台 x64 电脑。', 'warn');
            return;
          }
          if (h.architecture === 'arm') {
            setDetect('检测到 ' + winName + '（ARM）', '官方要求 x64 版 Windows；ARM 设备可能无法正常运行，建议换一台 x64 电脑。', 'warn');
            return;
          }
          setDetect('检测到 ' + winName + ' · x64', '推荐下载下方的 Windows 安装版（v2.0.0，73.1 MB）。如果双击打不开，先看第 2 条排障。', 'ok');
        }).catch(function () {
          setDetect('检测到 Windows', '推荐下载下方的 Windows 安装版（v2.0.0，73.1 MB）；要求 Windows 10 1809+ / 11 x64。', 'ok');
        });
      } else {
        setDetect('检测到 Windows', '推荐下载下方的 Windows 安装版（v2.0.0，73.1 MB）；要求 Windows 10 1809+ / 11 x64。', 'ok');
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
