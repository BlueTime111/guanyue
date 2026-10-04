import { createSplashHideController, SPLASH_HIDE_TIMEOUT_MS } from './splashHide';

describe('启动图只收起一次', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('onLoad 立刻 hide，超时和再次回调都不会再 hide', () => {
    const hideAsync = jest.fn();
    const gate = createSplashHideController(hideAsync);
    gate.armTimeout();
    gate.onLoad();
    expect(hideAsync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    gate.onLoad();
    gate.onError();
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });

  it('超时到了才 hide，之后 onLoad / onError 不再 hide', () => {
    const hideAsync = jest.fn();
    const gate = createSplashHideController(hideAsync);
    gate.armTimeout();
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS - 1);
    expect(hideAsync).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(hideAsync).toHaveBeenCalledTimes(1);
    gate.onLoad();
    gate.onError();
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });

  it('onError 立刻 hide，超时和 onLoad 都不会再 hide', () => {
    const hideAsync = jest.fn();
    const gate = createSplashHideController(hideAsync);
    gate.armTimeout();
    gate.onError();
    expect(hideAsync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    gate.onLoad();
    gate.onError();
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });

  it('主界面挂载立刻 hide，和 onLoad、超时叠加仍只一次', () => {
    const hideAsync = jest.fn();
    const gate = createSplashHideController(hideAsync);
    gate.armTimeout();
    gate.onContent();
    expect(hideAsync).toHaveBeenCalledTimes(1);
    gate.onLoad();
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    gate.onContent();
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });

  it('出错页挂载立刻 hide，和 onLoad、超时叠加仍只一次', () => {
    const hideAsync = jest.fn();
    const gate = createSplashHideController(hideAsync);
    gate.armTimeout();
    gate.onFailure();
    expect(hideAsync).toHaveBeenCalledTimes(1);
    gate.onLoad();
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    gate.onFailure();
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });

  it('清理只取消计时器，再次挂上后仍会 hide', () => {
    const hideAsync = jest.fn();
    const gate = createSplashHideController(hideAsync);
    gate.armTimeout();
    gate.disarm();
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    expect(hideAsync).not.toHaveBeenCalled();
    gate.armTimeout();
    jest.advanceTimersByTime(SPLASH_HIDE_TIMEOUT_MS);
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });
});
