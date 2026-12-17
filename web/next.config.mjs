import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const serverRequire = createRequire(new URL('../server/package.json', import.meta.url));
const root = fileURLToPath(new URL('..', import.meta.url));

export function apiRewrites(env) {
  const host = env.HOST || '127.0.0.1';
  const target = { '0.0.0.0': '127.0.0.1', '::': '::1' }[host] || host;
  const address = target.includes(':') ? `[${target}]` : target;
  const api = `http://${address}:${env.SERVER_PORT || 3001}`;
  return [
    { source: '/api/:path*', destination: `${api}/:path*` },
    { source: '/runtimeConfig', destination: `${api}/runtimeConfig` },
  ];
}

export default function configure(phase) {
  const dev = phase === 'phase-development-server';
  const pages = process.env.DEMO_PAGES_BUILD === '1';
  if (pages && readdirSync(new URL('.', import.meta.url)).some(name => /^\.env($|\.)/.test(name))) {
    throw new Error('Keep environment files outside web/ when building for IGA Pages.');
  }
  if (!dev && !pages) serverRequire('dotenv').config({ path: process.env.DEMO_ENV_FILE || root + '.env.local' });
  const env = pages ? {} : process.env;
  return {
    outputFileTracingRoot: root,
    outputFileTracingExcludes: { '*': ['../.env*'] },
    reactStrictMode: false,
    poweredByHeader: false,
    devIndicators: false,
    images: { disableStaticImages: true },
    webpack(config) {
      const lessLoader = fileURLToPath(new URL('./less-loader.cjs', import.meta.url));
      for (const { oneOf } of config.module.rules) {
        if (!oneOf) continue;
        const styles = oneOf.flatMap(rule => {
          const patterns = [rule.test].flat().filter(test => test instanceof RegExp);
          const global = patterns.some(test => test.test('style.css'));
          const module = patterns.some(test => test.test('style.module.css'));
          if (!global && !module) return [];
          if (!Array.isArray(rule.use) && typeof rule.use !== 'string') return [];
          return [{
            ...rule,
            test: global ? /(?<!\.module)\.less$/ : /\.module\.less$/,
            use: Array.isArray(rule.use) ? [...rule.use, lessLoader] : rule.use,
          }];
        });
        oneOf.unshift(...styles);
      }
      config.module.rules.push({ test: /\.(svg|png)$/i, type: 'asset/resource' });
      return config;
    },
    async rewrites() {
      return { beforeFiles: dev ? apiRewrites(env) : [] };
    },
    env: {
      DEMO_PAGES_BUILD: pages ? '1' : '0',
      REACT_APP_MODE: env.REACT_APP_MODE || 'flexible',
      REACT_APP_RTC_APP_ID: env.REACT_APP_RTC_APP_ID || env.RTC_APP_ID || '',
      REACT_APP_AIGC_PROXY_HOST: env.REACT_APP_AIGC_PROXY_HOST || '/api',
      REACT_APP_MODEL_ENDPOINT_ID: env.REACT_APP_MODEL_ENDPOINT_ID || env.BYTEPLUS_MODEL_ENDPOINT_ID || '',
      REACT_APP_MODEL_ENDPOINTS: env.REACT_APP_MODEL_ENDPOINTS || env.BYTEPLUS_MODEL_ENDPOINTS || '{}',
      REACT_APP_CUSTOM_LLM_URL: env.REACT_APP_CUSTOM_LLM_URL || env.CUSTOM_LLM_URL || '',
      REACT_APP_SESSION_DURATION_SECONDS: env.REACT_APP_SESSION_DURATION_SECONDS || env.SESSION_DURATION_SECONDS || '1800',
    },
  };
}
