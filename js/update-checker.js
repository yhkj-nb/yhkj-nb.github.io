/**
 * update-checker.js —— 云痕科技 Pages 更新状态（F12 控制台输出）
 * ------------------------------------------------------------------
 * 读取同目录的 update-status.json（由 GitHub Actions 定时生成），
 * 在浏览器开发者控制台（F12）用分组 + 彩色样式打印：
 *   - 线上是否已是最新版本
 *   - 仓库 main 最新提交（哈希 / 作者 / 时间 / 说明 / 签名）
 *   - GitHub Pages 当前部署提交
 * 不携带任何密钥，纯静态读取，无任何外部依赖。
 *
 * 由 GitHub Actions 检查仓库更新后生成 js/update-status.json，
 * 本脚本只负责展示。数据不存在或读取失败时给出友好提示，不报错。
 */
(function () {
  'use strict';

  var JSON_URL = './js/update-status.json';

  // 控制台配色
  var C = {
    title: 'color:#fff;background:linear-gradient(90deg,#1a73e8,#00A651);padding:3px 10px;border-radius:4px;font-weight:bold;',
    ok: 'color:#00A651;font-weight:bold;',
    warn: 'color:#ff9800;font-weight:bold;',
    err: 'color:#d93025;font-weight:bold;',
    key: 'color:#1a73e8;font-weight:bold;',
    dim: 'color:#888;',
  };

  function fmtTime(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    try {
      return d.toLocaleString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' }) + ' (UTC+8)';
    } catch (e) {
      return iso;
    }
  }

  function firstLine(s) {
    return String(s || '').split('\n')[0];
  }

  function print(status) {
    console.group('%c☁ 云痕科技 · 更新检查', C.title);

    if (!status || status.ok === false) {
      console.log('%c✖ 检查失败：' + ((status && status.error) || '未知原因'), C.err);
      console.groupEnd();
      return;
    }

    if (status.upToDate) {
      console.log('%c✔ 已是最新版本（线上部署与仓库 main 一致）', C.ok);
    } else if (status.hasUpdate) {
      console.log('%c⚠ 有更新未部署：GitHub 有新提交，Pages 正在构建或构建失败', C.warn);
    } else {
      console.log('%c? 无法确认线上部署版本', C.dim);
    }

    var latest = status.latest || {};
    console.log('%c仓库      : %c' + status.repo + ' (' + status.branch + ')', C.key, 'inherit');
    console.log('%c最新提交  : %c' + (latest.id || '-') + '  %c' + (latest.verified ? '✔已签名' : '未签名'), C.key, 'inherit', C.dim);
    console.log('%c贡献者    : %c' + (latest.author || '-'), C.key, 'inherit');
    console.log('%c提交时间  : %c' + fmtTime(latest.time), C.key, 'inherit');
    console.log('%c更新说明  : %c' + firstLine(latest.message), C.key, 'inherit');

    var dep = status.deployed;
    if (dep) {
      console.log('%c线上部署  : %c' + dep.id + '  %c(' + fmtTime(dep.time) + ')', C.key, 'inherit', C.dim);
    } else {
      console.log('%c线上部署  : %c未知', C.key, C.dim);
    }
    console.log('%c检查时间  : %c' + fmtTime(status.checkedAt), C.key, 'inherit');
    console.groupEnd();
  }

  function load() {
    try {
      if (!window.fetch) {
        console.log('%c[更新检查] 当前浏览器不支持 fetch，跳过。', C.dim);
        return;
      }
      fetch(JSON_URL, { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(print)
        .catch(function (e) {
          console.log('%c[更新检查] 读取状态失败：' + e.message + '（首次运行时 Actions 可能尚未生成）', C.dim);
        });
    } catch (e) {
      console.log('%c[更新检查] 跳过：' + e.message, C.dim);
    }
  }

  load();
})();
