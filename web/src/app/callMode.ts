export enum CALL_TYPE {
  REAL_TIME = 'realtime',
  VOICE_CHAT = 'voicechat',
}

export const getCallMode = (): CALL_TYPE => {
  const mode = sessionStorage.getItem('call_type') || import.meta.env.REACT_APP_MODE || import.meta.env.MODE;
  return mode === CALL_TYPE.REAL_TIME ? CALL_TYPE.REAL_TIME : CALL_TYPE.VOICE_CHAT;
};

export const setCallMode = (mode: CALL_TYPE) => sessionStorage.setItem('call_type', mode);

export const isRealTimeCallMode = () => getCallMode() === CALL_TYPE.REAL_TIME;
