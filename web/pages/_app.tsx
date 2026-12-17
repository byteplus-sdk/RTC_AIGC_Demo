import type { AppProps } from 'next/app';
import '@arco-design/web-react/dist/css/arco.css';
import '@/index.less';

export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
