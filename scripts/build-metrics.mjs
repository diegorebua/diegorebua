import { mkdir, writeFile } from 'node:fs/promises';

const user = process.env.GITHUB_USER || 'diegorebua';
const token = process.env.GITHUB_TOKEN;
const output = process.env.OUTPUT_DIR || 'dist';
if (!token) throw new Error('GITHUB_TOKEN is required');

// Liquid Silver / Polished Titanium tokens aligned with diegorebua.com
const C = {
  bg: '#0A0A0A',
  surface: '#141518',
  border: '#EBF1F8',
  text: '#F5F5F3',
  muted: '#AAAAAA',
  subtle: '#8A909A',
  accent: '#D2DAE4',
  accentBright: '#F4F7FB',
};

const mono = "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
const sans = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const xml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fmt = value => new Intl.NumberFormat('pt-BR').format(value);

async function github(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'diego-profile-readme',
      'X-GitHub-Api-Version': '2022-11-28',
      ...options.headers,
    },
  });
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  return response.json();
}

const query = `query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false) { totalCount }
    contributionsCollection {
      contributionCalendar { totalContributions }
      totalCommitContributions
      totalPullRequestContributions
    }
  }
}`;

const [result, events] = await Promise.all([
  github('https://api.github.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: user } }),
  }),
  github(`https://api.github.com/users/${encodeURIComponent(user)}/events?per_page=100`),
]);

if (result.errors?.length || !result.data?.user) throw new Error(JSON.stringify(result.errors || 'User missing'));

const u = result.data.user;
const cc = u.contributionsCollection;
const stats = [
  ['CONTRIBUIÇÕES / ANO', cc.contributionCalendar.totalContributions],
  ['COMMITS / ANO', cc.totalCommitContributions],
  ['PULL REQUESTS / ANO', cc.totalPullRequestContributions],
  ['REPOSITÓRIOS', u.repositories.totalCount],
  ['SEGUIDORES', u.followers.totalCount],
];

function frame(w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${xml(title)}"><title>${xml(title)}</title><defs><linearGradient id="silver-bar" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#D2DAE4"/><stop offset="100%" stop-color="#7B8594"/></linearGradient><linearGradient id="glass-bg" x1="0%" y1="0%" x2="88%" y2="100%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.095"/><stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.022"/><stop offset="100%" stop-color="#D2DAE4" stop-opacity="0.075"/></linearGradient><linearGradient id="top-rim" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.44"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient><radialGradient id="ambient-tr" cx="82%" cy="10%" r="60%"><stop offset="0%" stop-color="#F4F7FB" stop-opacity="0.14"/><stop offset="45%" stop-color="#C3CDDB" stop-opacity="0.05"/><stop offset="100%" stop-color="#0A0A0A" stop-opacity="0"/></radialGradient></defs><clipPath id="frame-clip"><rect width="${w}" height="${h}" rx="24"/></clipPath><g clip-path="url(#frame-clip)"><rect width="${w}" height="${h}" fill="${C.bg}"/><rect width="${w}" height="${h}" fill="url(#ambient-tr)"/></g><rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="23.5" fill="none" stroke="${C.border}" stroke-opacity="0.16" stroke-width="1"/><line x1="24" y1="0.75" x2="${w - 24}" y2="0.75" stroke="url(#top-rim)" stroke-opacity="0.7" stroke-width="1"/>${body}</svg>`;
}

let numberBody = `<text x="40" y="46" font-family="${mono}" font-size="11" font-weight="500" letter-spacing="1.4" fill="${C.muted}">GITHUB EM NÚMEROS</text><line x1="40" y1="64" x2="1160" y2="64" stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1"/>`;
stats.forEach(([label, value], index) => {
  const x = 40 + index * 228;
  numberBody += `<rect x="${x}" y="86" width="208" height="106" rx="16" fill="url(#glass-bg)" stroke="${C.border}" stroke-opacity="0.16" stroke-width="1"/><line x1="${x + 16}" y1="86.7" x2="${x + 192}" y2="86.7" stroke="url(#top-rim)" stroke-opacity="0.6" stroke-width="0.9"/><text x="${x + 20}" y="142" font-family="${sans}" font-size="36" font-weight="600" letter-spacing="-1.5" fill="${index % 2 ? C.accent : C.text}">${fmt(value)}</text><text x="${x + 20}" y="170" font-family="${mono}" font-size="10" letter-spacing="0.8" fill="${C.muted}">${label}</text>`;
});
numberBody += `<text x="40" y="220" font-family="${mono}" font-size="10.5" fill="${C.subtle}">Dados do GitHub · atualização automática a cada 24 horas</text>`;

const hours = Array(24).fill(0);
for (const event of events) {
  if (event.type !== 'PushEvent') continue;
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(
      new Date(event.created_at),
    ),
  );
  if (Number.isInteger(hour) && hour >= 0 && hour < 24) hours[hour] += event.payload?.commits?.length ?? event.payload?.size ?? 1;
}

const peak = Math.max(...hours, 1);
const total = hours.reduce((sum, n) => sum + n, 0);
let hoursBody = `<text x="40" y="46" font-family="${mono}" font-size="11" font-weight="500" letter-spacing="1.4" fill="${C.muted}">QUANDO O CÓDIGO ACONTECE</text><line x1="40" y1="64" x2="1160" y2="64" stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1"/>`;
hours.forEach((value, hour) => {
  const x = 44 + hour * 47;
  const h = value ? Math.max(8, Math.round((value / peak) * 124)) : 4;
  hoursBody += `<rect x="${x}" y="${224 - h}" width="28" height="${h}" rx="5" fill="${value ? 'url(#silver-bar)' : '#FFFFFF'}" fill-opacity="${value ? '0.92' : '0.1'}"/><text x="${x + 14}" y="247" text-anchor="middle" font-family="${mono}" font-size="10" fill="${C.muted}">${String(hour).padStart(2, '0')}</text>`;
});
hoursBody += `<text x="40" y="278" font-family="${mono}" font-size="10.5" fill="${C.subtle}">${total ? `Horário de São Paulo · ${fmt(total)} commits nos eventos públicos recentes` : 'Sem pushes públicos nos eventos recentes'}</text>`;

await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(`${output}/numeros.svg`, frame(1200, 244, `Números do GitHub de ${user}`, numberBody)),
  writeFile(`${output}/horas.svg`, frame(1200, 300, `Horários dos commits públicos recentes de ${user}`, hoursBody)),
]);
console.log(`SVGs de ${user} escritos em ${output}`);
