import dynamic from 'next/dynamic';
import Head from 'next/head';
import type { GetServerSideProps } from 'next';
import { authorizePages } from '../../server/pagesAccess';

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  if (process.env.DEMO_PAGES_BUILD === '1') authorizePages(req, res);
  return { props: {} };
};

const RtcDemo = dynamic(() => import('@/App'), { ssr: false });

export default function DemoPage() {
  return (
    <>
      <Head>
        <title>BytePlus RTC Real-time Conversational AI Experience Demo</title>
        <meta name="description" content="BytePlus RTC conversational AI demo" />
        <meta name="theme-color" content="#000000" />
        <link rel="icon" href="/favicon.svg" />
      </Head>
      <RtcDemo />
    </>
  );
}
