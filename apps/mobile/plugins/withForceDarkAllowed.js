const { AndroidConfig, withAndroidStyles } = require('@expo/config-plugins');

const FORCE_DARK_OFF = {
  $: { name: 'android:forceDarkAllowed' },
  _: 'false',
};

/** 关掉厂商强制深色。AppTheme 管页面，Theme.App.SplashScreen 管启动图。 */
function withForceDarkAllowed(config) {
  return withAndroidStyles(config, (config) => {
    config.modResults = AndroidConfig.Styles.setStylesItem({
      xml: config.modResults,
      parent: { name: 'AppTheme' },
      item: FORCE_DARK_OFF,
    });
    config.modResults = AndroidConfig.Styles.setStylesItem({
      xml: config.modResults,
      parent: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' },
      item: FORCE_DARK_OFF,
    });
    return config;
  });
}

module.exports = withForceDarkAllowed;
