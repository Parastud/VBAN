export default {
  expo: {
    name: 'VBAN',
    slug: 'VBAN',
    version: '1.0.2',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: 'vban',
    userInterfaceStyle: 'automatic',
    splash: {
      backgroundColor: '#000000',
      resizeMode: 'contain',
    },
    ios: {
      icon: './assets/images/icon.png',
    },
    android: {
      adaptiveIcon: {
        backgroundColor: '#000000',
        foregroundImage: './assets/images/icon.png',
      },
      predictiveBackGestureEnabled: false,
      permissions: [
        'android.permission.FOREGROUND_SERVICE',
        'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
        'android.permission.FOREGROUND_SERVICE_MICROPHONE',
        'android.permission.RECORD_AUDIO',
      ],
      package: 'com.parastud.vban',
      versionCode: 3,
    },
    web: {
      output: 'static',
    },
    plugins: ['expo-router', 'expo-splash-screen', './plugins/withVbanSigning', './plugins/withAppLinks',],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
  },
};
