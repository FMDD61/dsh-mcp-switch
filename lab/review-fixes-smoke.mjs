/**
 * 发布前审查的修复回归（2026-10-07）。
 *
 *   node lab/review-fixes-smoke.mjs
 *
 * 只测审查报告里点名的、**能直接测到**的几条。测不到的写在末尾（诚实的覆盖缺口）。
 */

import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { hostToolsSource, loadHostSemver, resolveHostTree } from '../scripts/host-tree.mjs';

const HOME = mkdtempSync(join(tmpdir(), 'mcp-switch-review-'));
process.env.DSH_HOME = HOME;

const { describeFailure } = await import('../lib/connection.js');
const { projectMcpContent } = await import('../lib/projection.js');

let failures = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log((ok ? '  ok   ' : '  FAIL ') + label + (ok ? '' : ' -> got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected)));
};
const truthy = (label, value) => check(label, Boolean(value), true);

// ───────────────── 1. S3：连接失败要把 cause 链带出来 ─────────────────
console.log('1. S3 连接失败的诊断（原先只报 "fetch failed"）');
{
  const bare = new Error('fetch failed');
  check('没有 cause 时保持原样', describeFailure(bare), 'fetch failed');

  const withCode = new Error('fetch failed');
  withCode.cause = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
  check('带 code 的 cause 被拼上', describeFailure(withCode), 'fetch failed (ECONNREFUSED)');

  const nested = new Error('fetch failed');
  const mid = Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' });
  mid.cause = Object.assign(new Error('dns lookup failed'), { code: 'EAI_AGAIN' });
  nested.cause = mid;
  const text = describeFailure(nested);
  truthy('多层 cause 都出来', text.includes('ENOTFOUND') && text.includes('EAI_AGAIN'));
  truthy('单行（不产生多行日志）', !text.includes(String.fromCharCode(10)));

  // 环形 cause 不能转死
  const loop = new Error('a');
  const other = new Error('b');
  loop.cause = other;
  other.cause = loop;
  truthy('环形 cause 不死循环', describeFailure(loop).length < 200);
}

// ───────────────── 2. S6：空 content 不能什么都不给 ─────────────────
console.log(String.fromCharCode(10) + '2. S6 空产出（原先模型看到一片空白）');
{
  const ctx = { logger: { warn: () => {}, error: () => {}, info: () => {} } };
  const exec = { agent: { session: { header: { id: 's1' } } }, signal: new AbortController().signal };

  const empty = await projectMcpContent(ctx, exec, []);
  check('空数组产出一条占位', empty.length, 1);
  check('占位是文本块', empty[0].type, 'text');
  truthy('占位文本说明了情况', /no model-visible content/i.test(empty[0].text));

  // 不认识的块类型本来就有占位；两者不能重复叠加
  const unknown = await projectMcpContent(ctx, exec, [{ type: 'nonsense' }]);
  check('不认识的块仍然一条', unknown.length, 1);

  // 正常文本不受影响
  const text = await projectMcpContent(ctx, exec, [{ type: 'text', text: 'hello' }]);
  check('正常文本原样', text, [{ type: 'text', text: 'hello' }]);
}

// ───────────────── 3. B2：peer 范围只认 rc 线（逐版本窗口）─────────────────
console.log(String.fromCharCode(10) + '3. B2 peer 范围');
{
  const semver = loadHostSemver();
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const ranges = Object.values(pkg.peerDependencies);
  check('三个 peer 包', ranges.length, 3);
  const accepted = ['0.2.0-rc.2', '0.2.1-rc.1', '0.2.1-rc.5', '0.2.2-rc.1', '0.2.2-rc.5', '0.3.0-rc.1', '0.3.0-rc.4', '0.3.0-rc.5', '0.3.0', '0.3.1', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.0', '0.4.1'];
  const refused = ['0.2.0-rc.1', '0.2.1-alpha.5', '0.2.2-alpha.2', '0.2.3-alpha.1', '0.2.3', '0.2.9', '0.3.0-0', '0.3.0-alpha.1', '0.4.0-0', '0.4.0-rc.0', '0.4.0-alpha.1', '0.4.0-alpha.2', '0.4.0-alpha.3', '0.5.0-0', '0.5.0'];
  for (const version of accepted) {
    check('范围认 ' + version, ranges.every((r) => semver.satisfies(version, r)), true);
  }
  for (const version of refused) {
    check('范围排除 ' + version, ranges.every((r) => !semver.satisfies(version, r)), true);
  }

  // **宿主门禁用的是 includePrerelease: true**，在该语义下 `0.2.3-rc.1` 小于 `0.2.3`、
  // 但大于 `0.2.3-0`，所以只有 `<0.2.3-0` 才真能排除下一条线；alpha 线同理，
  // 各窗口的地板写成 `-rc.N` 而不是 `-0`，才能排除同线的 alpha。
  for (const version of accepted) {
    check('门禁语义认 ' + version, ranges.every((r) => semver.satisfies(version, r, { includePrerelease: true })), true);
  }
  for (const version of refused) {
    check('门禁语义排除 ' + version, ranges.every((r) => !semver.satisfies(version, r, { includePrerelease: true })), true);
  }
}

// ───────────────── 4. 失效即响亮：预设隔离失败必须用 error 级 ─────────────────
console.log(String.fromCharCode(10) + '4. 预设隔离失败不能静默');
{
  const source = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8');
  truthy('restrict 失败走 logger.error', source.includes('preset isolation is NOT in effect'));
  truthy('不再用 warn 吞掉', !/cannot hide tools[\s\S]{0,120}logger\?\.warn/.test(source));
}

// ───────────────── 5. S8 canary：宿主契约（我们整个预设隔离就架在这两条上）─────────────────
console.log(String.fromCharCode(10) + '5. S8 canary —— dsh 的 tools.restrict 契约');
{
  // 真实机制已由**用户端到端验收**过（极简模式工具表干净、PTC 模式三个工具可用）。
  // 这里钉的是它赖以成立的两条宿主事实 —— dsh 一旦改动，这个测试要**响亮地失败**，
  // 而不是等用户在极简模式里重新看到三个工具。
  let hostTree;
  try {
    hostTree = resolveHostTree();
  } catch (error) {
    failures += 1;
    console.log('  FAIL 宿主树不可用，canary 必须运行而不是跳过: ' + (error instanceof Error ? error.message : String(error)));
  }
  if (hostTree !== undefined) {
    const hostToolsPkg = JSON.parse(readFileSync(join(dirname(hostToolsSource(hostTree)), '..', 'package.json'), 'utf8'));
    const hostVersion = hostToolsPkg.version;
    const semver = loadHostSemver();
    const text = readFileSync(hostToolsSource(hostTree), 'utf8');
    // 0.3.0 重写了工具注册表（Native/PTC 可组合根）：restrict() 的契约仍在，但实现换了。
    // 0.2.x 的收集点在 inherited 循环里；0.3.x+ 的 restrictable 由 names(scope) 从全局层 +
    // 祖先层算出，且 allow 校验未知继承名、deny 不做校验（任何名字可预先 deny）。
    // 0.4.0-rc.1 的 lib 输出保留同一组标记（rc.5→rc.1 只改内部 registered→getRegistration
    // 和 shared chunk hash），所以不需要单独的 0.4 分支；但版本判定必须带 includePrerelease，
    // 否则 plain semver 会把 0.4.0-rc.1 误判进 0.2.x 分支。
    const modernFor = (v) => semver.satisfies(v, '>=0.3.0-0', { includePrerelease: true });
    check('版本判定：0.2.2-rc.5 走旧分支', modernFor('0.2.2-rc.5'), false);
    check('版本判定：0.3.0-rc.4 走现代分支', modernFor('0.3.0-rc.4'), true);
    check('版本判定：0.4.0-rc.1 走现代分支', modernFor('0.4.0-rc.1'), true);
    const modern = modernFor(hostVersion);
    if (modern) {
      console.log('  host ' + hostVersion + ' (0.3.x+ tool registry)');
      truthy('restrict(filter) 仍在', /restrict\(filter\)\s*\{/.test(text));
      truthy('仍要求 scoped context', text.includes('requires a scoped context (agent.ctx)'));
      truthy('allow 仍对未知继承工具抛错', text.includes('names unknown inherited tool'));
      truthy('restrictable 来自全局层 + 祖先层',
        text.includes('const inheritedLayers = [this.layers.global,') &&
        text.includes('const restrictable = new Set(inheritedLayers.flatMap((layer) => layer.names()))'));
      truthy('deny 不做已知名校验（任何名字可预先 deny）',
        text.includes('const unknown = (allow ?? []).filter((name) => !known.has(name))') &&
        text.includes('deny: new Set(deny)'));
      truthy('restrict 仍拒绝 run_code', text.includes('cannot name reserved PTC program entry'));
    } else {
      console.log('  host ' + hostVersion + ' (0.2.x tool registry)');
      const collector = text.indexOf('const restrictableNames');
      const addSite = text.indexOf('restrictableNames.add(name)');
      const ownLoop = text.indexOf('if (own !== void 0) for (const [name] of own.tools.entries())');

      truthy('restrictableNames 仍在（名字没变）', collector >= 0);
      truthy('收集点仍存在', addSite >= 0);
      truthy('restrict() 仍对未知名字抛错', text.includes('names unknown global tool'));
      truthy('仍要求 scoped context', text.includes('requires a scoped context (agent.ctx)'));

      // **关键**：全局层的名字必须可限制。收集点必须落在 inherited 循环里，
      // 也就是**早于** own 循环 —— 落到 own 里就意味着「只有本 scope 注册的才可限制」，
      // 而我们是全局注册，届时 restrict 会抛 unknown global tool。
      truthy('收集点在 own 循环之前（全局名可限制）', collector >= 0 && addSite > collector && (ownLoop < 0 || addSite < ownLoop));
    }
  }
}

// ───────────────── 覆盖缺口（诚实记下来，没测到就是没测到）─────────────────
console.log(String.fromCharCode(10) + '覆盖缺口（本套件没测，别当成测过了）：');
console.log('  · S1/S2 的防御性拷贝：Read 端在 JSON 边界之后，观察不到别名，只能靠审读');
console.log('  · S8 的真实 tools.restrict：本套件只钉宿主契约（canary），不跑真作用域；' + String.fromCharCode(10) + '    真正的端到端已由用户在极简/PTC 两个模式实测过');
console.log('  · /mcp-switch/default 端点：仍未覆盖');

rmSync(HOME, { recursive: true, force: true });
console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
