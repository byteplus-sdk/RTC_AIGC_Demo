/**
 * Copyright 2025 Beijing Volcano Engine Technology Co., Ltd. All Rights Reserved.
 * SPDX-license-identifier: BSD-3-Clause
 */

import { Provider } from 'react-redux';
import { ConfigProvider } from '@arco-design/web-react';
import enUS from '@arco-design/web-react/es/locale/en-US';
import MainPage from './pages/MainPage';
import store from './store';

export default function App() {
  return (
    <Provider store={store}>
      <ConfigProvider locale={enUS}>
        <MainPage />
      </ConfigProvider>
    </Provider>
  );
}
