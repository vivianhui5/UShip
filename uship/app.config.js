import 'dotenv/config';

export default {
  expo: {
    name: "BoxRides",
    slug: "boxrides", 
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/AppLogo.png",
    userInterfaceStyle: "light",
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#ffffff"
    },
    ios: {
      supportsTablet: true,
      infoPlist: {
        NSLocationWhenInUseUsageDescription: "BoxRides needs location access to provide live delivery tracking to customers.",
        NSLocationAlwaysAndWhenInUseUsageDescription: "BoxRides needs location access to provide live delivery tracking to customers even when the app is in the background.",
        NSLocationAlwaysUsageDescription: "BoxRides needs location access to provide live delivery tracking to customers even when the app is in the background.",
        NSCameraUsageDescription: "BoxRides may need camera access for payment method setup and document scanning.",
        UIBackgroundModes: [
          "location"
        ],
        ITSAppUsesNonExemptEncryption: false
      },
      bundleIdentifier: "com.vivianhui.boxrides",
      jsEngine: "hermes",
      config: {
      }
    },
    android: {
      package: "com.vivianhui.boxrides",
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#ffffff"
      },
      permissions: [
        "ACCESS_FINE_LOCATION",
        "ACCESS_COARSE_LOCATION", 
        "ACCESS_BACKGROUND_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.ACCESS_BACKGROUND_LOCATION"
      ]
    },
    web: {
      favicon: "./assets/favicon.png"
    },
    plugins: [
      "expo-dev-client",
      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission: "Allow BoxRides to use your location to provide live delivery tracking to customers.",
          locationAlwaysPermission: "Allow BoxRides to use your location to provide live delivery tracking to customers.",
          locationWhenInUsePermission: "Allow BoxRides to use your location to provide live delivery tracking to customers.",
          isIosBackgroundLocationEnabled: true,
          isAndroidBackgroundLocationEnabled: true
        }
      ],
      "expo-task-manager",
      [
        "@stripe/stripe-react-native",
        {
          enableGooglePay: false
        }
      ]
    ],
    extra: {
      eas: {
        projectId: "eac9f388-0982-48b6-9c98-db07de373812"
      },
      // Google Maps and Stripe secret keys live in Cloud Functions, not in the app
      stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    }
  }
};