#!/usr/bin/env node
'use strict';

/**
 * 云痕科技 Pages 更新检查器（GitHub Actions 用）
 * ------------------------------------------------------------------
 * 对比「仓库 main 分支最新提交」与「GitHub Pages 线上已部署提交」，
 * 判断是否已部署到最新版本，结果写入 js/update-status.json。
 *
 * 只依赖 Node.js 18+ 内置模块（fetch / fs），无需 npm install。
 * 参考 yhkj-nb/dm 仓库的 github-update-checker.js 思路改造。
 *
 * 输出 js/update-status.json 结构：
 * {
 *   "ok": true,
 *   "repo": "yhkj-nb/yhkj-nb.github.io",
 *   "checkedAt": "2026-...Z",
 *   "latest":  { sha, id, author, time, message, verified },
 *   "deployed":{ sha, id, time } | null,
 *   "upToDate": true/false,
 *   "hasUpdate": true/false
 * }
 */

const API = 'https://api.github.com';
const REPO = process.env.CHECK_REPO || 'yhkj-nb/yhkj-nb.github.io';
const BRANCH = process.env.CHECK_BRANCH || 'main';
const OUT_FILE = process.env.OUT_FILE || 'js/update-status.json';
const TOKEN = process.env.PAT_TOKEN || process.env.GITHUB_TOKEN || '';

const AUTHOR_DISPLAY = {
  'yhkj-nb': '云痕科技（yhkj-nb）',
  bot: '云痕科技（yhkj-nb）',
};

function headers() {
  const h = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'yh-update-checker',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function api(path) {
  const res = await fetch(`${API}${path}`, { headers: headers() });
  if (!res.ok) {
    let detail = '';
    try {
      const b = await res.json();
      detail = b && b.message ? `（${b.message}）` : '';
    } catch (_) {}
    throw new Error(`GitHub API ${path} 失败：HTTP ${res.status}${detail}`);
  }
  return res.json();
}

/** 从 branches 接口解析最新提交信息（兼容 author 为 null） */
function parseCommit(branchData) {
  const commit = branchData && branchData.commit;
  const sha = (commit && commit.sha) || '';
  if (!sha) throw new Error('分支数据缺少提交信息');

  const ghUser = commit.author;
  const raw = (commit.commit && commit.commit.author) || {};
  const login = ghUser && ghUser.login;
  const author =
    AUTHOR_DISPLAY[login || ''] ||
    login ||
    AUTHOR_DISPLAY[raw.name || ''] ||
    raw.name ||
    raw.email ||
    '云痕科技';

  const verification = commit.commit && commit.commit.verification;

  return {
    sha,
    id: sha.slice(0, 7),
    author,
    verified: !!(verification && verification.verified === true),
    time: raw.date || '',
    message: (commit.commit && commit.commit.message) || '',
  };
}

async function main() {
  const status = {
    ok: true,
    repo: REPO,
    branch: BRANCH,
    checkedAt: new Date().toISOString(),
    latest: null,
    deployed: null,
    upToDate: false,
    hasUpdate: false,
  };

  try {
    // 1) main 分支最新提交
    const branch = await api(`/repos/${REPO}/branches/${encodeURIComponent(BRANCH)}`);
    const latest = parseCommit(branch);
    status.latest = latest;

    // 2) Pages 线上已部署提交（取最近一次 github-pages 环境部署）
    try {
      const deployments = await api(`/repos/${REPO}/deployments?per_page=10&environment=github-pages`);
      const dep = Array.isArray(deployments)
        ? deployments.find((d) => d && d.environment === 'github-pages' && d.sha) || deployments[0]
        : null;
      if (dep && dep.sha) {
        status.deployed = {
          sha: dep.sha,
          id: dep.sha.slice(0, 7),
          time: dep.created_at || '',
        };
      }
    } catch (e) {
      // 拿不到部署记录不算失败，只是无法判断线上版本
      status.deployedError = e.message;
    }

    // 3) 对比
    if (status.deployed) {
      const up = status.deployed.sha === latest.sha;
      status.upToDate = up;
      status.hasUpdate = !up;
    } else {
      // 无部署记录：把 latest 视为待部署，标记为「有更新未部署」不确定，交由前端显示「未知」
      status.upToDate = false;
      status.hasUpdate = false;
    }

    const fs = require('fs');
    const path = require('path');
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(status, null, 2) + '\n', 'utf8');

    console.log(`[update-check] ${status.upToDate ? '已是最新版本' : '有更新未部署'} | latest=${latest.id} deployed=${status.deployed ? status.deployed.id : '-'}`);
    // 退出码：有更新=2（便于 CI 感知），成功=0
    process.exitCode = status.hasUpdate ? 2 : 0;
  } catch (e) {
    status.ok = false;
    status.error = e instanceof Error ? e.message : String(e);
    const fs = require('fs');
    const path = require('path');
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(status, null, 2) + '\n', 'utf8');
    console.error(`[update-check] 检查失败：${status.error}`);
    process.exitCode = 1;
  }
}

main();
